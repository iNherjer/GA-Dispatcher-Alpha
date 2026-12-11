'use strict';
// Luftraum-Vorausschau fuer geplante Aufgaben des Pax (docs/Pax Tasks.md): „sag mir Bescheid, bevor wir in einen
// Luftraum fliegen“. Nur aktiv, solange eine solche Aufgabe offen ist (Luftraum-Infos nur auf Nachfrage).
// - Daten: derselbe Luftraum-Datensatz wie „Was ist hier?“ im EFB (gehosteter OpenAIP-Monats-Build).
// - Vorausschau: Kurs, Geschwindigkeit und Steig-/Sinkrate so weit voraus, wie die Aufgaben es brauchen (Vorlauf), mit
//   Ober- und Untergrenze. Wer unter einer Grenze durchfliegt, bekommt keine Meldung.
// - Laeuft im Missionsprozess; das Laden geschieht im Hintergrund, die Pruefung ist ein billiger Punkt-in-Polygon-Test.

const mapContext = require('./tracker-efb-map-context.js');
const taskEngine = require('../mission-pax-task-engine.js');

const RELOAD_DISTANCE_NM = 15;
const RELOAD_AGE_MS = 30 * 60 * 1000;
const RETRY_AFTER_ERROR_MS = 60 * 1000;
const STEP_S = 15;
// Region um die Position (Grad), gross genug fuer 10 Minuten Vorausschau bei Reisegeschwindigkeit.
const REGION_LAT_DEG = 0.5;

function distanceNm(a, b) {
  const rad = value => value * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 3440.065 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

function project(from, trackDeg, nm) {
  const rad = value => value * Math.PI / 180;
  const d = nm / 3440.065, brg = rad(trackDeg), lat1 = rad(from.lat), lon1 = rad(from.lon);
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brg));
  const lon2 = lon1 + Math.atan2(Math.sin(brg) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return { lat: lat2 * 180 / Math.PI, lon: ((lon2 * 180 / Math.PI + 540) % 360) - 180 };
}

function inBbox(bbox, point) {
  if (!Array.isArray(bbox) || bbox.length !== 4) return true;
  return point.lon >= bbox[0] && point.lat >= bbox[1] && point.lon <= bbox[2] && point.lat <= bbox[3];
}

function createPaxAirspaceAhead(options = {}) {
  const loadAirspaces = typeof options.loadAirspaces === 'function' ? options.loadAirspaces : null;
  const log = typeof options.log === 'function' ? options.log : () => {};
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  let region = null; // { center, at, items }
  let loading = null;
  let failedAt = 0;

  function ensure(position) {
    if (!loadAirspaces || loading || !Number.isFinite(position?.lat) || !Number.isFinite(position?.lon)) return;
    const t = now();
    if (region && distanceNm(region.center, position) < RELOAD_DISTANCE_NM && t - region.at < RELOAD_AGE_MS) return;
    if (failedAt && t - failedAt < RETRY_AFTER_ERROR_MS) return;
    const cosLat = Math.max(0.25, Math.abs(Math.cos(position.lat * Math.PI / 180)));
    const lonDeg = Math.min(1.5, REGION_LAT_DEG / cosLat);
    const bounds = { west: position.lon - lonDeg, south: position.lat - REGION_LAT_DEG, east: position.lon + lonDeg, north: position.lat + REGION_LAT_DEG };
    const startedAt = t;
    loading = Promise.resolve(loadAirspaces({ lat: position.lat, lon: position.lon, radiusNm: 30, bounds }))
      .then(items => {
        const list = (Array.isArray(items) ? items : []).filter(item => taskEngine.airspaceKind(item));
        region = { center: { lat: position.lat, lon: position.lon }, at: now(), items: list };
        failedAt = 0;
        log(`PAX_AIRSPACE load ok=1 relevant=${list.length} ms=${now() - startedAt}`);
      })
      .catch(error => { failedAt = now(); log(`PAX_AIRSPACE load ok=0 error=${String(error?.message || error).slice(0, 120)}`); })
      .finally(() => { loading = null; });
  }

  function verticalInside(item, altFt, terrainFt) {
    const lower = mapContext.limitToFt(mapContext.normalizeLimit(item.lowerLimit), terrainFt);
    const upper = mapContext.limitToFt(mapContext.normalizeLimit(item.upperLimit), terrainFt);
    if (lower != null && altFt < lower) return false;
    if (upper != null && altFt > upper) return false;
    return true;
  }

  function inside(item, point, altFt, terrainFt) {
    return inBbox(item.bbox, point) && mapContext.pointInAirspace(item, point.lat, point.lon) && verticalInside(item, altFt, terrainFt);
  }

  // own: { lat, lon, altFt, aglFt, hdg, gsKts, vsFpm }; horizonS: wie weit voraus (s).
  // Liefert { status, inside: [id], ahead: [{ id, seconds, kind, ... }] }.
  function check(own = {}, kinds = ['alle'], horizonS = taskEngine.AIRSPACE_DEFAULT_LEAD_S) {
    const horizon = Math.max(STEP_S, Math.min(taskEngine.AIRSPACE_MAX_LEAD_S, Number(horizonS) || taskEngine.AIRSPACE_DEFAULT_LEAD_S));
    if (!region) return { status: loading ? 'loading' : 'unavailable', inside: [], ahead: [] };
    const lat = Number(own.lat), lon = Number(own.lon), altFt = Number(own.altFt);
    if (![lat, lon, altFt].every(Number.isFinite)) return { status: 'no_position', inside: [], ahead: [] };
    const terrainFt = Number.isFinite(Number(own.aglFt)) ? Math.max(0, altFt - Number(own.aglFt)) : 0;
    const gs = Math.max(0, Number(own.gsKts) || 0);
    const track = Number.isFinite(Number(own.hdg)) ? Number(own.hdg) : 0;
    const vs = Number.isFinite(Number(own.vsFpm)) ? Math.max(-2000, Math.min(2000, Number(own.vsFpm))) : 0;
    const here = { lat, lon };
    const candidates = region.items.filter(item => taskEngine.airspaceMatches(taskEngine.airspaceKind(item), kinds));
    const insideNow = candidates.filter(item => inside(item, here, altFt, terrainFt));
    const insideIds = new Set(insideNow.map(idOf));
    const ahead = [];
    for (let seconds = STEP_S; seconds <= horizon && gs >= 30; seconds += STEP_S) {
      const point = project(here, track, gs * seconds / 3600);
      const alt = Math.max(terrainFt, altFt + vs * seconds / 60);
      for (const item of candidates) {
        const id = idOf(item);
        if (insideIds.has(id) || ahead.some(entry => entry.id === id)) continue;
        if (inside(item, point, alt, terrainFt)) ahead.push(describe(item, seconds, terrainFt));
      }
    }
    return { status: 'ok', inside: [...insideIds], ahead, insideDescribed: insideNow.map(item => describe(item, 0, terrainFt)) };
  }

  function idOf(item) { return String(item?._id || item?.id || `${item?.name || ''}:${item?.type}`).slice(0, 140); }

  function describe(item, seconds, terrainFt) {
    const name = String(item.name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    return { id: idOf(item), seconds, kind: taskEngine.airspaceKind(item), descriptor: mapContext.airspaceDescriptor(item), name,
      lower: mapContext.formatLimit(mapContext.normalizeLimit(item.lowerLimit)), upper: mapContext.formatLimit(mapContext.normalizeLimit(item.upperLimit)),
      frequencies: mapContext.normalizeFrequencies(item.frequencies, 2), terrainFt };
  }

  return { ensure, check, get loaded() { return Boolean(region); } };
}

module.exports = { createPaxAirspaceAhead, project };
