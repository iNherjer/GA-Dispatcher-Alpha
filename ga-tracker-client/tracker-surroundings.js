'use strict';
// Umgebungsspeicher (User 07.12.2026): haelt im Hintergrund die benannten Objekte rund ums Flugzeug bereit,
// aus den OpenFreeMap-Kartenkacheln (dieselbe Quelle wie die Karte „VFR Vektor (OSM)“). Ersetzt fuer die
// Landschaftsfragen die chronisch ueberlastete Overpass-API (im Feld nie erfolgreich, 07.12.2026).
// - Nahring z14 (~4 km): Kirchen, Burgen und andere Landmarken gibt es erst in z14.
// - Fernring z12 (~15 km): Orte, Seen, Fluesse, Gipfel, Strassen, Flugplaetze.
// Im Speicher stehen nur ausgelesene Objekte (Name, Merkmale, Geometrie), keine Rohkacheln.
// Wird ein Bereich gerade geladen, wartet eine Abfrage auf genau diesen Abruf (gespeichert ist das Versprechen).
// Eigener Baustein, damit spaeter auch andere Systeme die Umgebung nutzen (Pax-Ausguck, Ueberflug-Hinweise,
// Rollwege), siehe docs/Pax Conversation Plan.md, „Such-Aktion“.

const { decodeTile, tileFor } = require('./tracker-vector-tile');
const landscapeCore = require('../mission-pax-landscape-core.js');

const TILEJSON_URL = 'https://tiles.openfreemap.org/planet';
const TILEJSON_TTL_MS = 6 * 60 * 60 * 1000;
const NEAR_ZOOM = 14, NEAR_RADIUS_M = 4000;
const FAR_ZOOM = 12, FAR_RADIUS_M = 15000;
const NEAR_LAYERS = ['poi', 'mountain_peak', 'water_name', 'aerodrome_label'];
const FAR_LAYERS = ['place', 'water_name', 'waterway', 'transportation_name', 'mountain_peak', 'aerodrome_label', 'boundary'];
// Landesgrenzen (admin_level 2, ohne Seegrenzen) als eigene Linien fuer die Erinnerung beim Ueberflug (Umbauplan §23.7).
// Sie tragen keinen Namen, nur die ISO-3-Codes der Laender links und rechts (adm0_l/adm0_r, oft nur einer).
function borderOf(feature) {
  const p = feature.props || {};
  if (feature.layer !== 'boundary' || Number(p.admin_level) !== 2 || Number(p.maritime) === 1 || feature.type !== 'line') return null;
  const codes = [p.adm0_l, p.adm0_r].map(code => String(code || '').trim().toUpperCase()).filter(code => /^[A-Z]{3}$/.test(code));
  return { codes, parts: feature.parts };
}
// Flächen für den Landschaftswechsel (Umbauplan §23.14), nur mit options.areas: je Fernkachel ein Raster aus
// AREA_GRID × AREA_GRID Feldern (rund 200 m) statt der Umrisse. Gemalt wird in dieser Reihenfolge, Späteres gilt:
// Ein Park im Wohngebiet zählt zur Stadt, ein See im Wald zum Wasser. Feuchtgebiete und Übriges bleiben unbelegt.
const AREA_LAYERS = ['landcover', 'landuse', 'water'];
const AREA_GRID = 32;
const AREA_NAME_M = 5000, AREA_TOWN_M = 2500, AREA_LAKE_M = 4000, AREA_LAKE_CORE_M = 700;
const AREA_NAMES = ['', 'wood', 'open', 'rock', 'city', 'water'];
const AREA_CLASSES = {
  landcover: { wood: 1, farmland: 2, grass: 2, rock: 3, ice: 3 },
  landuse: { residential: 4, industrial: 4, commercial: 4, retail: 4 }
};
// Länder links und rechts der Linie (in Zeichenrichtung); leer, wenn die Kachel die Seite nicht nennt.
const isoCode = value => (/^[A-Z]{3}$/.test(value || '') ? value : '');
const MAX_PARALLEL = 4;
const TILE_TIMEOUT_MS = 6000;
const UPDATE_MIN_MOVE_M = 700;
const UPDATE_MIN_INTERVAL_MS = 20000;
const FAILED_RETRY_MS = 60000;
const LOOKUP_WAIT_MS = 2500;
const MAX_TILES = 220;

const ROAD_CLASSES = new Set(['motorway', 'trunk', 'primary']);
const GROUND_CLASSES = new Set(['runway', 'taxiway', 'apron']);
const PLACE_CLASSES = new Set(['city', 'town', 'village']);

function finite(value) { const number = Number(value); return value != null && value !== '' && Number.isFinite(number) ? number : null; }
function nameOf(props) { return String(props['name:de'] || props.name_de || props.name || '').trim(); }

// Kachel-Objekt -> Overpass-aehnliches Element mit OSM-Merkmalen, damit die bestehende Auswertung
// (mission-pax-landscape-core.evaluate: Richtung, Entfernung, Namen) unveraendert gilt.
function toElement(feature) {
  const p = feature.props || {}, name = nameOf(p), ref = String(p.ref || '').trim();
  const tags = {};
  if (feature.layer === 'poi') {
    if (p.class === 'place_of_worship') { tags.amenity = 'place_of_worship'; if (p.subclass) tags.religion = p.subclass; }
    else if (p.class === 'castle') tags.historic = p.subclass === 'ruins' ? 'ruins' : 'castle';
    else if (/^(tower|communications_tower|water_tower|lighthouse)$/.test(p.subclass || '')) tags.man_made = 'tower';
    else return null;
  } else if (feature.layer === 'place') {
    if (!PLACE_CLASSES.has(p.class)) return null;
    tags.place = p.class;
  } else if (feature.layer === 'water_name') {
    if (p.class !== 'lake') return null;
    tags.natural = 'water';
  } else if (feature.layer === 'waterway') {
    if (!/^(river|canal)$/.test(p.class || '') || p.brunnel === 'tunnel') return null;
    tags.waterway = p.class;
  } else if (feature.layer === 'transportation_name') {
    // Ausfahrten (subclass junction) tragen nur ihre Nummer als ref, keine Straße.
    if (!ROAD_CLASSES.has(p.class) || p.subclass === 'junction') return null;
    tags.highway = p.class;
    if (p.brunnel === 'bridge') tags.bridge = 'yes';
  } else if (feature.layer === 'mountain_peak') {
    if (p.class !== 'peak' && p.class !== 'volcano') return null;
    tags.natural = 'peak';
    if (finite(p.ele) != null) tags.ele = String(p.ele);
  } else if (feature.layer === 'aerodrome_label') {
    tags.aeroway = 'aerodrome';
  } else return null;
  if (!name && !ref) return null;
  if (name) tags.name = name;
  if (ref) tags.ref = ref;
  if (feature.type === 'point') {
    const point = feature.parts[0] && feature.parts[0][0];
    return point ? { tags, lat: point.lat, lon: point.lon } : null;
  }
  // Linien: alle Teile als Mitglieder (die Auswertung nimmt den naechsten Punkt).
  return { tags, members: feature.parts.map(part => ({ role: 'outer', geometry: part })) };
}

// Fläche (m²) eines Ringes nach der Schuhbandformel, auf die Breite bezogen.
function ringAreaM2(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return 0;
  const k = Math.cos(ring[0].lat * Math.PI / 180) * 111320, sum = ring.reduce((acc, a, i) => {
    const b = ring[(i + 1) % ring.length];
    return acc + (a.lon * k) * (b.lat * 111320) - (b.lon * k) * (a.lat * 111320);
  }, 0);
  return Math.abs(sum) / 2;
}
function ringContains(ring, lat, lon) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.lat > lat) !== (b.lat > lat) && lon < (b.lon - a.lon) * (lat - a.lat) / (b.lat - a.lat) + a.lon) inside = !inside;
  }
  return inside;
}
// Ein Gewässername, dessen Wasserfläche kleiner als ein Platz ist, ist ein Brunnen oder Becken: aus der Luft kein See.
const MIN_WATER_M2 = 3000;
// Der Namenspunkt liegt oft knapp am Rand der Fläche, daher auch „bis 20 m daneben“. Kacheln führen Namenspunkte
// der Nachbarn mit (ohne deren Fläche): gezählt wird ein Namenspunkt nur in seiner eigenen Kachel.
function tinyWater(feature, water, entry) {
  if (feature.layer !== 'water_name' || feature.type !== 'point') return false;
  const point = feature.parts[0] && feature.parts[0][0];
  if (!point) return false;
  const own = tileFor(point.lat, point.lon, entry.z);
  if (own.x !== entry.x || own.y !== entry.y) return true;
  const ring = water.find(r => ringContains(r, point.lat, point.lon) || r.some(q => distanceM(q.lat, q.lon, point.lat, point.lon) <= 20));
  return !!ring && ringAreaM2(ring) < MIN_WATER_M2;
}

function tilesAround(lat, lon, zoom, radiusM) {
  const dLat = radiusM / 111320;
  const dLon = radiusM / (111320 * Math.max(0.2, Math.cos(lat * Math.PI / 180)));
  const a = tileFor(lat + dLat, lon - dLon, zoom), b = tileFor(lat - dLat, lon + dLon, zoom);
  const list = [];
  for (let x = a.x; x <= b.x; x++) for (let y = a.y; y <= b.y; y++) list.push({ z: zoom, x, y });
  return list;
}
function tileCenter({ z, x, y }) {
  const scale = Math.pow(2, z);
  const lon = (x + 0.5) / scale * 360 - 180;
  const n = Math.PI * (1 - 2 * (y + 0.5) / scale);
  return { lat: Math.atan(Math.sinh(n)) * 180 / Math.PI, lon };
}
function distanceM(lat1, lon1, lat2, lon2) {
  const r = 6371000, toRad = d => d * Math.PI / 180;
  const a = Math.sin(toRad(lat2 - lat1) / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lon2 - lon1) / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

// Passt eine Grenzlinie zum gewuenschten Nachbarland? Die Kacheln nennen oft nur ein Land oder keins (Probe
// 18.12.2026: DEU/FRA am Oberrhein nur FRA, DEU/AUT bei Kufstein ohne Code). Ohne Code gilt sie fuer jedes Land.
function borderMatches(codes, country) {
  return !country || !codes.length || codes.includes(country);
}
// Abstand eines Punkts zu einer Linie (Teilstuecke in einer lokalen Ebene), in Metern.
function distanceToLineM(lat, lon, line) {
  if (!Array.isArray(line) || !line.length) return Infinity;
  const kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 111320;
  let best = Infinity;
  for (let i = 0; i < line.length; i++) {
    const ax = (line[i].lon - lon) * kx, ay = (line[i].lat - lat) * ky;
    if (i === line.length - 1) { best = Math.min(best, Math.hypot(ax, ay)); break; }
    const bx = (line[i + 1].lon - lon) * kx, by = (line[i + 1].lat - lat) * ky;
    const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

function elementDistanceM(position, element) {
  return element.members ? Math.min(...element.members.map(row => distanceToLineM(position.lat, position.lon, row.geometry)))
    : distanceToLineM(position.lat, position.lon, [element, element]);
}
function areaCode(feature) {
  return feature.type !== 'polygon' ? 0 : feature.layer === 'water' ? 5 : AREA_CLASSES[feature.layer]?.[feature.props?.class] || 0;
}
// Flächen zeilenweise ins Raster malen: Feldmitte innen nach der Gerade-ungerade-Regel, Löcher bleiben frei.
function rasterize(features, tile) {
  const n = AREA_GRID, grid = new Uint8Array(n * n), scale = Math.pow(2, tile.z);
  const west = tile.x / scale * 360 - 180, width = 360 / scale;
  const lats = Array.from({ length: n }, (_, row) => Math.atan(Math.sinh(Math.PI * (1 - 2 * (tile.y + (row + 0.5) / n) / scale))) * 180 / Math.PI);
  const height = lats[0] - lats[n - 1];
  const painted = features.map(feature => ({ code: areaCode(feature), parts: feature.parts })).filter(row => row.code).sort((a, b) => a.code - b.code);
  for (const { code, parts } of painted) {
    const rows = Array.from({ length: n }, () => []);
    for (const ring of parts) for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1], b = ring[i];
      if (a.lat === b.lat) continue;
      const top = Math.max(a.lat, b.lat), low = Math.min(a.lat, b.lat);
      // Zeilen sind fast gleich hoch; die genaue Prüfung folgt je Zeile.
      const from = Math.max(0, Math.floor((lats[0] - top) / height * (n - 1)) - 1), to = Math.min(n - 1, Math.ceil((lats[0] - low) / height * (n - 1)) + 1);
      for (let row = from; row <= to; row++) {
        const lat = lats[row];
        if ((a.lat > lat) !== (b.lat > lat)) rows[row].push(((a.lon + (b.lon - a.lon) * (lat - a.lat) / (b.lat - a.lat)) - west) / width * n);
      }
    }
    rows.forEach((cuts, row) => {
      cuts.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i += 2) {
        for (let col = Math.max(0, Math.ceil(cuts[i] - 0.5)); col < n && col + 0.5 < cuts[i + 1]; col++) grid[row * n + col] = code;
      }
    });
  }
  return grid;
}

// Raster und Grenzlinien einer gelesenen Fernkachel.
function tileAreas(features, tile) {
  return { grid: rasterize(features, tile), borders: features.filter(borderOf)
    .map(feature => ({ left: isoCode(feature.props.adm0_l), right: isoCode(feature.props.adm0_r), parts: feature.parts })) };
}
// Dasselbe aus den Rohdaten einer Kachel, für die Test-Fixture (tools/companion-remark-tiles.cjs).
const readTileAreas = (bytes, tile) => tileAreas(decodeTile(bytes, tile.z, tile.x, tile.y, FAR_LAYERS.concat(AREA_LAYERS)), tile);

// areasOf(tile): {grid, borders} der Kachel, null für eine leere Kachel, undefined wenn sie fehlt (dann null als Ergebnis).
// shares: Anteil je Klasse an allen Feldern im Umkreis (wood, open, rock, city, water), der Rest ist unbelegt.
function areasFrom(areasOf, { lat, lon }, radiusM) {
  const counts = new Array(AREA_NAMES.length).fill(0), borders = [];
  const kx = 111320 * Math.cos(lat * Math.PI / 180), n = AREA_GRID;
  let total = 0;
  for (const tile of tilesAround(lat, lon, FAR_ZOOM, radiusM)) {
    const areas = areasOf(tile);
    if (areas === undefined) return null;
    const top = tileCenter({ ...tile, y: tile.y - 0.5 }).lat, bottom = tileCenter({ ...tile, y: tile.y + 0.5 }).lat;
    const stepX = 360 / Math.pow(2, tile.z) / n, stepY = (top - bottom) / n, west = tile.x * stepX * n - 180;
    for (let row = 0; row < n; row++) {
      const dy = (top - (row + 0.5) * stepY - lat) * 111320, reach = radiusM * radiusM - dy * dy;
      if (reach <= 0) continue;
      const half = Math.sqrt(reach) / kx;
      const from = Math.max(0, Math.ceil((lon - half - west) / stepX - 0.5)), to = Math.min(n - 1, Math.floor((lon + half - west) / stepX - 0.5));
      for (let col = from; col <= to; col++) { counts[areas ? areas.grid[row * n + col] : 0]++; total++; }
    }
    if (areas) borders.push(...areas.borders);
  }
  return { shares: Object.fromEntries(AREA_NAMES.slice(1).map((name, i) => [name, total ? counts[i + 1] / total : 0])), borders };
}

function createSurroundings(options = {}) {
  const fetchRemote = typeof options.fetchRemote === 'function' ? options.fetchRemote : globalThis.fetch;
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const log = typeof options.log === 'function' ? options.log : () => {};
  const nearRadius = finite(options.nearRadiusM) || NEAR_RADIUS_M;
  const farRadius = finite(options.farRadiusM) || FAR_RADIUS_M;
  const tiles = new Map(); // key -> { key, z, x, y, promise, elements, status, at }
  let template = null, templateAt = 0, templatePromise = null;
  let lastUpdate = null;
  let active = 0;
  const queue = [];
  const stop = options.signal;
  const withAreas = options.areas === true;

  async function tileTemplate() {
    if (template && now() - templateAt < TILEJSON_TTL_MS) return template;
    if (templatePromise) return templatePromise;
    templatePromise = (async () => {
      const controller = stop ? new AbortController() : null;
      const cancel = () => controller?.abort();
      const timer = stop ? setTimeout(cancel, TILE_TIMEOUT_MS) : null;
      stop?.addEventListener('abort',cancel,{once:true});
      try {
        const response = await fetchRemote(TILEJSON_URL, { ...(controller ? {signal:controller.signal} : {}), headers: { Accept: 'application/json', 'User-Agent': 'VFR-Multitool-Tracker' } });
        const json = response?.ok ? await response.json() : null;
        const url = Array.isArray(json?.tiles) ? String(json.tiles[0] || '') : '';
        if (/^https:\/\/tiles\.openfreemap\.org\/.+\{z\}\/\{x\}\/\{y\}/.test(url)) { template = url; templateAt = now(); }
      } catch (_) {}
      finally {
        if (timer) clearTimeout(timer);
        stop?.removeEventListener('abort',cancel);
      }
      templatePromise = null;
      return template;
    })();
    return templatePromise;
  }

  function slot(run) {
    return new Promise(resolve => {
      const start = () => { active++; run().then(resolve, () => resolve(null)).finally(() => { active--; const next = queue.shift(); if (next) next(); }); };
      if (active < MAX_PARALLEL) start(); else queue.push(start);
    });
  }

  async function fetchTile(entry) {
    const url = await tileTemplate();
    if (!url) return { status: 'failed', elements: [] };
    return slot(async () => {
      if (stop?.aborted) return null;
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const cancel = () => controller?.abort();
      stop?.addEventListener('abort',cancel,{once:true});
      const timer = controller ? setTimeout(() => controller.abort(), TILE_TIMEOUT_MS) : null;
      try {
        const response = await fetchRemote(url.replace('{z}', entry.z).replace('{x}', entry.x).replace('{y}', entry.y),
          { headers: { 'User-Agent': 'VFR-Multitool-Tracker' }, signal: controller?.signal });
        if (response?.status === 204 || response?.status === 404) return { status: 'ok', elements: [] };
        if (!response?.ok) return { status: 'failed', elements: [] };
        const bytes = new Uint8Array(await response.arrayBuffer());
        const near = entry.z >= NEAR_ZOOM;
        const decoded = decodeTile(bytes, entry.z, entry.x, entry.y, near ? NEAR_LAYERS.concat('aeroway', 'water') : withAreas ? FAR_LAYERS.concat(AREA_LAYERS) : FAR_LAYERS);
        const water = near ? decoded.filter(feature => feature.layer === 'water' && feature.type === 'polygon').flatMap(feature => feature.parts.filter((part, i) => !feature.outer || feature.outer[i])) : [];
        const elements = decoded.filter(feature => feature.layer !== 'aeroway' && feature.layer !== 'water' && !(near && tinyWater(feature, water, entry)))
          .map(toElement).filter(Boolean);
        // Rollfeld (Piste, Rollweg, Vorfeld) mit Geometrie fuer die Platz-Orientierung (tracker-ground-spot.js).
        const ground = near ? decoded.filter(feature => feature.layer === 'aeroway' && GROUND_CLASSES.has(feature.props?.class))
          .map(feature => ({ cls: feature.props.class, ref: String(feature.props.ref || ''), type: feature.type,
            parts: feature.parts, outer: feature.outer })) : [];
        const borders = near ? [] : decoded.map(borderOf).filter(Boolean);
        const areas = withAreas && !near ? tileAreas(decoded, entry) : null;
        return { status: 'ok', elements, ground, borders, areas, bytes: bytes.length };
      } catch (_) {
        return { status: 'failed', elements: [] };
      } finally {
        if (timer) clearTimeout(timer);
        stop?.removeEventListener('abort',cancel);
      }
    }).then(result => result || { status: 'failed', elements: [] });
  }

  function ensure(list) {
    return list.map(({ z, x, y }) => {
      const key = `${z}/${x}/${y}`;
      const existing = tiles.get(key);
      if (existing && (existing.status !== 'failed' || now() - existing.at < FAILED_RETRY_MS)) return existing;
      const entry = { key, z, x, y, status: 'loading', elements: [], ground: [], at: now() };
      entry.promise = fetchTile(entry).then(result => {
        entry.status = result.status; entry.elements = result.elements; entry.ground = result.ground || []; entry.borders = result.borders || []; entry.areas = result.areas || null; entry.at = now();
        return entry;
      });
      tiles.set(key, entry);
      return entry;
    });
  }

  function wanted(lat, lon) {
    return tilesAround(lat, lon, NEAR_ZOOM, nearRadius).concat(tilesAround(lat, lon, FAR_ZOOM, farRadius));
  }

  function evict(lat, lon) {
    for (const [key, entry] of tiles) {
      const center = tileCenter(entry);
      const limit = (entry.z >= NEAR_ZOOM ? nearRadius : farRadius) * 2 + 3000;
      if (entry.status !== 'loading' && distanceM(lat, lon, center.lat, center.lon) > limit) tiles.delete(key);
    }
    if (tiles.size > MAX_TILES) {
      const old = [...tiles.values()].filter(entry => entry.status !== 'loading').sort((a, b) => a.at - b.at);
      for (const entry of old.slice(0, tiles.size - MAX_TILES)) tiles.delete(entry.key);
    }
  }

  // Hintergrund: bei Bewegung (> 700 m) oder alle 20 s die Ringe ergaenzen. Gibt das Versprechen zurueck.
  function update(position = {}, force = false) {
    const lat = finite(position.lat), lon = finite(position.lon);
    if (lat == null || lon == null) return Promise.resolve(false);
    const moved = lastUpdate ? distanceM(lat, lon, lastUpdate.lat, lastUpdate.lon) : Infinity;
    if (!force && lastUpdate && moved < UPDATE_MIN_MOVE_M && now() - lastUpdate.at < UPDATE_MIN_INTERVAL_MS) return lastUpdate.promise;
    evict(lat, lon);
    const before = tiles.size;
    const entries = ensure(wanted(lat, lon));
    const added = tiles.size - before;
    const startedAt = now();
    const promise = Promise.all(entries.map(entry => entry.promise)).then(done => {
      if (added > 0) {
        const failed = done.filter(entry => entry.status === 'failed').length;
        log(`SURROUNDINGS update tiles=${done.length} new=${added} failed=${failed} objects=${objectCount()} ms=${now() - startedAt}`);
      }
      return true;
    });
    lastUpdate = { lat, lon, at: now(), promise };
    return promise;
  }

  function objectCount() { let count = 0; for (const entry of tiles.values()) count += entry.elements.length; return count; }

  // Abfrage wie mission-pax-landscape-core.lookup: wartet hoechstens waitMs auf noch ladende Kacheln.
  async function lookup(position = {}, request = {}, lookupOptions = {}) {
    const lat = finite(position.lat), lon = finite(position.lon);
    if (lat == null || lon == null || !request) return { status: 'no_position', features: [] };
    const entries = ensure(wanted(lat, lon));
    const waitMs = finite(lookupOptions.waitMs) || LOOKUP_WAIT_MS;
    let timer = null;
    const timeout = new Promise(resolve => { timer = setTimeout(resolve, waitMs); });
    try { await Promise.race([Promise.all(entries.map(entry => entry.promise)), timeout]); }
    finally { clearTimeout(timer); }
    const ready = entries.filter(entry => entry.status === 'ok');
    if (!ready.length) return { status: entries.some(entry => entry.status === 'loading') ? 'timeout' : 'failed', features: [] };
    const elements = ready.flatMap(entry => entry.elements);
    const status = ready.length === entries.length ? 'ok' : 'partial';
    return { status, features: landscapeCore.evaluate({ elements }, { lat, lon, hdg: finite(position.hdg) }, request) };
  }

  // Rollfeld-Objekte der fertig geladenen Nahkacheln um die Position (ohne Abruf; den macht update()).
  // status: 'ok' | 'loading' (Kachel unter dem Flugzeug noch nicht da) | 'none' (keine Nahkachel)
  function groundFeatures(position = {}, radiusM = 2500) {
    const lat = finite(position.lat), lon = finite(position.lon);
    if (lat == null || lon == null) return { status: 'none', features: [] };
    const own = tileFor(lat, lon, NEAR_ZOOM), ownEntry = tiles.get(`${NEAR_ZOOM}/${own.x}/${own.y}`);
    const features = [];
    for (const entry of tiles.values()) {
      if (entry.z !== NEAR_ZOOM || entry.status !== 'ok' || !entry.ground?.length) continue;
      const center = tileCenter(entry);
      if (distanceM(lat, lon, center.lat, center.lon) <= radiusM + 2500) features.push(...entry.ground);
    }
    const status = ownEntry?.status === 'ok' ? 'ok' : ownEntry?.status === 'loading' ? 'loading' : ownEntry ? 'failed' : 'none';
    return { status, features };
  }

  // Naechste Landesgrenze um die Position (Fernring, wartet hoechstens waitMs auf ladende Kacheln).
  // country: ISO-3-Code; leer heisst jede Landesgrenze. Liefert { status, distanceM, codes } oder distanceM null.
  async function borderNear(position = {}, request = {}, lookupOptions = {}) {
    const lat = finite(position.lat), lon = finite(position.lon);
    if (lat == null || lon == null) return { status: 'no_position', distanceM: null, codes: [] };
    const entries = ensure(tilesAround(lat, lon, FAR_ZOOM, farRadius));
    const waitMs = finite(lookupOptions.waitMs) || LOOKUP_WAIT_MS;
    let timer = null;
    const timeout = new Promise(resolve => { timer = setTimeout(resolve, waitMs); });
    try { await Promise.race([Promise.all(entries.map(entry => entry.promise)), timeout]); }
    finally { clearTimeout(timer); }
    const ready = entries.filter(entry => entry.status === 'ok');
    if (!ready.length) return { status: 'failed', distanceM: null, codes: [] };
    const country = String(request.country || '').trim().toUpperCase();
    let best = null;
    for (const entry of ready) {
      for (const border of entry.borders || []) {
        if (!borderMatches(border.codes, country)) continue;
        for (const part of border.parts) {
          const dist = distanceToLineM(lat, lon, part);
          if (best === null || dist < best.distanceM) best = { distanceM: dist, codes: border.codes };
        }
      }
    }
    return { status: ready.length === entries.length ? 'ok' : 'partial', distanceM: best ? Math.round(best.distanceM) : null, codes: best ? best.codes : [] };
  }

  function publicState() {
    let loading = 0, failed = 0;
    for (const entry of tiles.values()) { if (entry.status === 'loading') loading++; else if (entry.status === 'failed') failed++; }
    return { tiles: tiles.size, loading, failed, objects: objectCount() };
  }

  // Synchronous, read-only view. Never start a lookup from the telemetry path.
  function readyElements(position) {
    const result = [];
    let partial = false;
    for (const {z,x,y} of wanted(position.lat,position.lon)) {
      const entry = tiles.get(`${z}/${x}/${y}`);
      if (entry?.status === 'ok') {
        for (const element of entry.elements) result.push(element);
      } else partial = true;
    }
    return {elements:result,partial};
  }

  // Flächenanteile und Landesgrenzen um die Position aus fertigen Fernkacheln, ohne Abruf. null: eine Kachel fehlt.
  function areasAround(position = {}, radiusM = 3000) {
    if (!withAreas || finite(position.lat) == null || finite(position.lon) == null) return null;
    const areas = areasFrom(readyAreas, position, radiusM);
    return areas && { ...areas, nameFor: kind => areaName(kind, position) };
  }
  function readyAreas(tile) {
    const entry = tiles.get(`${tile.z}/${tile.x}/${tile.y}`);
    return entry?.status === 'ok' ? entry.areas : undefined;
  }
  // Name der Stadt oder des Sees unter der Position, nur wenn er eindeutig ist, sonst ''. Stadt: genau eine Großstadt
  // im Umkreis, ohne Großstadt genau eine Stadt in der Nähe. See: genau ein Name, um den herum fast nur Wasser liegt
  // (ein Weiher neben dem Fluss gibt der Wasserfläche nicht seinen Namen).
  function areaName(kind, position) {
    const near = tilesAround(position.lat, position.lon, FAR_ZOOM, AREA_NAME_M);
    if (near.some(tile => readyAreas(tile) === undefined)) return '';
    const rows = near.flatMap(tile => tiles.get(`${tile.z}/${tile.x}/${tile.y}`).elements).filter(element => element.tags.name);
    const only = (radiusM, fits) => {
      const names = new Set(rows.filter(element => fits(element) && elementDistanceM(position, element) <= radiusM && (kind !== 'water' || lakeAt(element))).map(element => element.tags.name));
      return names.size > 1 ? null : [...names][0] || '';
    };
    if (kind === 'city') {
      const city = only(AREA_NAME_M, ({ tags }) => tags.place === 'city');
      return city === '' ? only(AREA_TOWN_M, ({ tags }) => tags.place === 'town') || '' : city || '';
    }
    return only(AREA_LAKE_M, ({ tags }) => tags.natural === 'water') || '';
  }
  function lakeAt(element) {
    const points = element.members ? element.members.map(row => row.geometry[row.geometry.length >> 1]) : [element];
    return points.some(point => (areasFrom(readyAreas, point, AREA_LAKE_CORE_M)?.shares.water || 0) >= 0.7);
  }
  // Lädt nur die Fernkacheln für areasAround (während die Pause noch keine Objekte braucht).
  function loadAreas(position = {}, radiusM = 5000) {
    const lat = finite(position.lat), lon = finite(position.lon);
    if (!withAreas || lat == null || lon == null) return Promise.resolve(false);
    evict(lat, lon);
    return Promise.all(ensure(tilesAround(lat, lon, FAR_ZOOM, radiusM)).map(entry => entry.promise)).then(() => true);
  }
  return { update, lookup, borderNear, groundFeatures, publicState, readyElements, areasAround, loadAreas };
}

module.exports = { createSurroundings, toElement, borderOf, borderMatches, distanceToLineM, tilesAround, areasFrom, readTileAreas, NEAR_ZOOM, FAR_ZOOM };
