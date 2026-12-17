'use strict';
// Landschaftsfragen an den Pax (docs/Pax Conversation Plan.md, E3b).
// Erkennt Richtungs- und Landschaftswoerter in einer freien Frage, baut eine
// Overpass-Abfrage fuer den passenden Sektor und wertet die Treffer relativ zur
// Flugzeugnase aus. Liefert die Karte nichts, vermutet der Pax hoerbar unsicher
// (User-Entscheidung 2026-12-03); dieser Kern liefert nur die Fakten dafuer.

const OVERPASS_ENDPOINTS = Object.freeze([
  'https://overpass-api.de/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://z.overpass-api.de/api/interpreter'
]);
const RADIUS_M = 8000;
const BELOW_RADIUS_M = 1800;
// Ortspunkte liegen in der Ortsmitte: unter uns zaehlt eine Stadt bis 5 km.
const BELOW_PLACE_RADIUS_M = 5000;
function belowRadius(kind) { return kind === 'place' ? BELOW_PLACE_RADIUS_M : BELOW_RADIUS_M; }
const MAX_FEATURES = 5;
// Overpass liefert nicht nach Entfernung sortiert; eine Autobahn allein besteht
// aus vielen Abschnitten. Grenze grosszuegig, Geometrie bleibt per bbox gekappt.
const OUTPUT_LIMIT = 250;
const NM_PER_M = 1 / 1852;

// Richtung -> relativer Peilungsbereich in Grad (0 = Flugzeugnase, + = rechts).
const SECTORS = Object.freeze({
  ahead: [-35, 35],
  right: [30, 150],
  left: [-150, -30],
  behind: [140, 220],
  below: null
});
const DIRECTION_WORDS = Object.freeze([
  ['below', /\b(unter uns|unten|darunter|direkt unter|below( us)?|beneath)\b/i],
  ['left', /\b(links|linker hand|backbord|left)\b/i],
  ['right', /\b(rechts|rechter hand|steuerbord|right)\b/i],
  ['behind', /\b(hinter uns|hinten|behind( us)?)\b/i],
  ['ahead', /\b(vorne|vorn|voraus|vor uns|geradeaus|da vorne|ahead|in front)\b/i]
]);

// Art -> Erkennungswoerter + Overpass-Filter (nur benannte/nummerierte Objekte).
const KINDS = Object.freeze({
  road: { words: /\b(autobahn|bundesstra(ss|ß)e|schnellstra(ss|ß)e|stra(ss|ß)e|motorway|highway|road)\b/i,
    filters: ['way[highway~"^(motorway|trunk|primary)$"][~"^(ref|name)$"~"."]'], label: 'Strasse' },
  bridge: { words: /\b(br(ü|ue)cke|viadukt|bridge|viaduct)\b/i,
    filters: ['way[bridge~"^(yes|viaduct)$"][~"^(ref|name|bridge:name)$"~"."]'], label: 'Bruecke' },
  river: { words: /\b(fluss|bach|kanal|strom|river|stream|canal)\b/i,
    filters: ['way[waterway~"^(river|canal)$"][name]', 'relation[waterway=river][name]'], label: 'Gewaesser' },
  lake: { words: /\b(see|teich|stausee|talsperre|weiher|lake|reservoir|pond)\b/i,
    filters: ['way[natural=water][name]', 'relation[natural=water][name]'], label: 'See' },
  place: { words: /\b(stadt|dorf|ort|ortschaft|siedlung|city|town|village)\b/i,
    filters: ['node[place~"^(city|town|village)$"][name]'], label: 'Ort' },
  castle: { words: /\b(burg|schloss|ruine|festung|castle|palace|ruin)\b/i,
    filters: ['nwr[historic~"^(castle|ruins|fort|palace)$"][name]', 'nwr[castle_type][name]'], label: 'Burg/Schloss' },
  // Zusammengesetzte Woerter (Testflug 07.12.2026: „Kirchturm“ loeste keine Suche aus): Kirchturm, Kirchtuerme,
  // Klosterkirche, Muenster, Kathedrale. „Kirch-“ nur mit Turm, damit Ortsnamen wie Kirchheim kein Kirchen-Treffer werden.
  church: { words: /\b(\p{L}*kirche[n]?|kirchturm\p{L}*|kircht(ü|ue)rme?n?|kloster\p{L}*|dom|kapelle[n]?|m(ü|ue)nster|kathedrale[n]?|church\p{L}*|monastery|cathedral|chapel)\b/iu,
    filters: ['nwr[amenity=place_of_worship][name]', 'nwr[building~"^(church|cathedral|chapel)$"][name]'], label: 'Kirche' },
  // auch zusammengesetzt: Fernsehturm, Wasserturm, Aussichtsturm (Kirchturm zusaetzlich als Kirche).
  tower: { words: /\b(\p{L}*turm|\p{L}*t(ü|ue)rme|sendemast|mast|windrad|windr(ä|ae)der|windpark|tower|wind ?turbine)\b/iu,
    filters: ['nwr[man_made~"^(tower|mast|communications_tower)$"][name]', 'nwr[power=generator]["generator:source"=wind][name]'], label: 'Turm/Mast' },
  mountain: { words: /\b(berg|h(ü|ue)gel|gipfel|kuppe|mountain|hill|peak)\b/i,
    filters: ['node[natural=peak][name]'], label: 'Berg' },
  airfield: { words: /\b(flugplatz|flughafen|landeplatz|airfield|airport)\b/i,
    filters: ['nwr[aeroway=aerodrome][name]'], label: 'Flugplatz' }
});
const GENERIC_KINDS = Object.freeze(['place', 'road', 'river', 'castle', 'lake']);
const GENERIC_WORDS = /\b(was ist (das|da)|was (sieht|sehen) man|was f(ü|ue)r ein|kennst du (das|den|die)|schau mal|sieh mal|guck mal|what is that|look at)\b/i;

// Uhrzeit-Richtung („auf 3 Uhr“, „3 o'clock“). Grob aufgeloest: 3 Uhr sucht
// 2 bis 4 Uhr ab (±45°), damit der Pax nicht knapp am Ziel vorbeisucht
// (User-Entscheidung 2026-12-03).
const CLOCK_WORDS = Object.freeze({ ein: 1, eins: 1, zwei: 2, drei: 3, vier: 4, fuenf: 5, 'fünf': 5, sechs: 6, sieben: 7, acht: 8, neun: 9,
  zehn: 10, elf: 11, 'zwölf': 12, zwoelf: 12, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12 });
const CLOCK_PATTERN = new RegExp(`(?:^|[^\\p{L}\\d])(1[0-2]|[1-9]|${Object.keys(CLOCK_WORDS).join('|')})\\s*(?:uhr|o'?\\s?clock)(?![\\p{L}])`, 'iu');
const CLOCK_HALF_WIDTH = 45;
function clockOf(question) {
  const match = CLOCK_PATTERN.exec(question);
  if (!match) return null;
  const raw = match[1].toLowerCase();
  return CLOCK_WORDS[raw] || Number(raw) || null;
}
function clockCenter(hour) { return ((hour % 12) * 30 + 180) % 360 - 180; }

const ENGLISH_SEE = /\b(you|we|i|can|could|to|do|did|will|would|let's|lets)\s+see\b/gi;

// Falsch-positive Treffer (User 07.12.2026): Ein Ortswort allein („Auf dem Weihnachtsmarkt will ich mir den
// grossen Kirchturm anschauen“, „Wir landen gleich am Flugplatz“) loeste eine Kartensuche aus. Gesucht wird nur,
// wenn der Satz auf etwas jetzt Sichtbares zeigt (Richtung, Uhrzeit oder Sicht-Hinweis) und nicht von Plaenen,
// spaeter oder frueher spricht. Was hier durchfaellt, soll spaeter die KI-Such-Aktion abfangen
// (docs/Pax Conversation Plan.md, „Such-Aktion“).
const SIGHT_WORDS = /\b(siehst|sieht man|seht ihr|sehe ich|sieh mal|siehe mal|schau mal|schau dir|guck mal|guck dir|erkennst|erkennt man|ist das|sind das|war das|da dr(ü|ue)ben|dr(ü|ue)ben|dort|da unten|da vorne?|da hinten|see that|see the|is that|are those|over there|down there|(gerade|grade|jetzt|schon) (ü|ue)ber|(ü|ue)berfliegen|flying over)\b/i;
const PLAN_WORDS = /\b(nachher|sp(ä|ae)ter|morgen|(ü|ue)bermorgen|heute abend|abends|nach der landung|wenn wir (gelandet|angekommen|da|dort|unten) sind|fr(ü|ue)her|gestern|besichtig\p{L}*|anschauen|ansehen|angucken|anzuschauen|anzusehen|besuchen|hingehen|later|tomorrow|tonight|after landing|visit)\b/iu;
function detect(text) {
  const question = String(text || '');
  if (PLAN_WORDS.test(question)) return null;
  const clock = clockOf(question);
  const direction = clock ? 'clock' : (DIRECTION_WORDS.find(([, pattern]) => pattern.test(question)) || [null])[0];
  const kinds = Object.keys(KINDS).filter(kind => KINDS[kind].words.test(kind === 'lake' ? question.replace(ENGLISH_SEE, ' ') : question));
  if (kinds.length && !direction && !SIGHT_WORDS.test(question)) return null;
  if (!kinds.length && !(direction && GENERIC_WORDS.test(question))) return null;
  const request = { direction, kinds: kinds.length ? kinds : GENERIC_KINDS.slice() };
  if (clock) request.clock = clock;
  return request;
}

function finite(value) {
  return value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
}

function buildQuery(lat, lon, request) {
  if (finite(lat) == null || finite(lon) == null || !request) return '';
  const radius = request.direction === 'below' ? Math.max(...request.kinds.map(belowRadius)) : RADIUS_M;
  const around = `(around:${radius},${Number(lat).toFixed(5)},${Number(lon).toFixed(5)})`;
  const parts = request.kinds.flatMap(kind => KINDS[kind].filters.map(filter => `${filter}${around};`));
  return `[out:json][timeout:8];(${parts.join('')});out tags geom(${(lat - 0.1).toFixed(3)},${(lon - 0.15).toFixed(3)},${(lat + 0.1).toFixed(3)},${(lon + 0.15).toFixed(3)}) ${OUTPUT_LIMIT};`;
}

function toRad(deg) { return deg * Math.PI / 180; }
function distanceM(lat1, lon1, lat2, lon2) {
  const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(a)));
}
function bearingDeg(lat1, lon1, lat2, lon2) {
  const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
  const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
function relative(bearing, heading) {
  return ((bearing - heading + 540) % 360) - 180;
}
function inSector(rel, direction, clock) {
  if (direction === 'clock') {
    const diff = Math.abs(((rel - clockCenter(clock) + 540) % 360) - 180);
    return diff <= CLOCK_HALF_WIDTH;
  }
  const sector = SECTORS[direction];
  if (!sector) return true;
  const [from, to] = sector;
  if (to > 180) return rel >= from || rel <= to - 360;
  return rel >= from && rel <= to;
}
function sideWord(rel) {
  const a = Math.abs(rel);
  if (a <= 30) return 'vorne';
  if (a >= 150) return 'hinten';
  const side = rel > 0 ? 'rechts' : 'links';
  return a < 60 ? `vorne ${side}` : a > 120 ? `hinten ${side}` : side;
}
function clockWord(rel) {
  const hour = Math.round(((rel + 360) % 360) / 30) % 12;
  return hour === 0 ? 12 : hour;
}
function kindOf(tags) {
  if (tags.bridge && tags.bridge !== 'no') return 'bridge';
  if (tags.highway) return 'road';
  if (tags.waterway) return 'river';
  if (tags.natural === 'water') return 'lake';
  if (tags.place) return 'place';
  if (tags.historic || tags.castle_type) return 'castle';
  if (tags.amenity === 'place_of_worship' || /church|cathedral|chapel/.test(tags.building || '')) return 'church';
  if (tags.man_made || tags.power) return 'tower';
  if (tags.natural === 'peak') return 'mountain';
  if (tags.aeroway) return 'airfield';
  return null;
}
// Gebetshaus nach Religion (OSM-Merkmal religion); ohne Angabe wie bisher Kirche.
const WORSHIP_LABELS = Object.freeze({ muslim: 'Moschee', jewish: 'Synagoge', buddhist: 'Tempel', hindu: 'Tempel', sikh: 'Tempel', shinto: 'Schrein' });
function worshipLabel(religion) {
  if (!religion || religion === 'christian') return KINDS.church.label;
  return WORSHIP_LABELS[religion] || 'Gebetshaus';
}
function nameOf(tags, kind) {
  const name = String(tags['bridge:name'] || tags.name || '').trim();
  const ref = String(tags.ref || '').trim().split(';')[0];
  if (kind === 'road') {
    const type = tags.highway === 'motorway' ? 'Autobahn' : tags.highway === 'trunk' ? 'Schnellstrasse' : 'Bundesstrasse';
    return ref ? `${type} ${ref}${name && !name.includes(ref) ? ` (${name})` : ''}` : (name ? `${type} ${name}` : '');
  }
  if (kind === 'bridge') return name ? `Bruecke ${name}` : (ref ? `Bruecke der ${ref}` : '');
  return name;
}
// Linien auf ~250 m verdichten, damit der naechste Punkt auf der Linie zaehlt,
// nicht nur ein entfernter Knickpunkt.
function densify(list) {
  const coords = list.filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon)).map(p => [p.lat, p.lon]);
  const out = [];
  for (let i = 0; i < coords.length; i++) {
    out.push(coords[i]);
    if (i + 1 >= coords.length) break;
    const [a, b] = [coords[i], coords[i + 1]];
    const steps = Math.min(80, Math.floor(distanceM(a[0], a[1], b[0], b[1]) / 250));
    for (let k = 1; k < steps; k++) out.push([a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps]);
    if (out.length > 4000) break;
  }
  return out;
}
// Liegt die Position in einer Wasserflaeche (geschlossener Weg oder
// Relation)? Even-odd ueber alle Kanten; Relationen koennen aus mehreren
// Teilstuecken bestehen, die zusammen den Ring bilden.
function ringEdges(list) {
  const coords = (Array.isArray(list) ? list : []).filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon));
  const edges = [];
  for (let i = 0; i + 1 < coords.length; i++) edges.push([coords[i], coords[i + 1]]);
  return edges;
}
function containsPosition(element, lat, lon) {
  let edges = [];
  if (Array.isArray(element.geometry)) {
    const g = element.geometry;
    if (g.length < 4 || g[0].lat !== g[g.length - 1].lat || g[0].lon !== g[g.length - 1].lon) return false;
    edges = ringEdges(g);
  } else if (Array.isArray(element.members)) {
    edges = element.members.filter(m => m && m.role !== 'inner').flatMap(m => ringEdges(m.geometry));
    const inner = element.members.filter(m => m && m.role === 'inner').flatMap(m => ringEdges(m.geometry));
    if (inner.length && countCrossings(inner, lat, lon) % 2 === 1) return false;
  }
  return edges.length >= 3 && countCrossings(edges, lat, lon) % 2 === 1;
}
function countCrossings(edges, lat, lon) {
  let crossings = 0;
  for (const [a, b] of edges) {
    if ((a.lat > lat) === (b.lat > lat)) continue;
    const x = a.lon + (lat - a.lat) / (b.lat - a.lat) * (b.lon - a.lon);
    if (x > lon) crossings++;
  }
  return crossings;
}
function points(element) {
  if (Number.isFinite(element.lat) && Number.isFinite(element.lon)) return [[element.lat, element.lon]];
  if (Array.isArray(element.geometry)) return densify(element.geometry);
  if (Array.isArray(element.members)) return element.members.flatMap(m => Array.isArray(m.geometry) ? densify(m.geometry) : []);
  if (element.center && Number.isFinite(element.center.lat)) return [[element.center.lat, element.center.lon]];
  return [];
}

// Treffer im Sektor, naechster Punkt je Objekt, gleiche Namen zusammengefasst.
function evaluate(json, position = {}, request = {}) {
  const lat = finite(position.lat), lon = finite(position.lon), hdg = finite(position.hdg);
  if (lat == null || lon == null || !request) return [];
  const best = new Map();
  for (const element of Array.isArray(json?.elements) ? json.elements : []) {
    const tags = element && typeof element.tags === 'object' ? element.tags : {};
    const kind = kindOf(tags);
    if (!kind || !request.kinds?.includes(kind)) continue;
    const name = nameOf(tags, kind);
    if (!name) continue;
    let pick = null;
    // Ueber einer Wasserflaeche: der See ist „unter uns“, egal wie weit das Ufer ist.
    if (kind === 'lake' && containsPosition(element, lat, lon)) {
      if (request.direction === 'below' || !request.direction) pick = { dist: 0, rel: 0 };
    }
    for (const [plat, plon] of pick ? [] : points(element)) {
      const dist = distanceM(lat, lon, plat, plon);
      const rel = hdg == null ? 0 : relative(bearingDeg(lat, lon, plat, plon), hdg);
      if (request.direction === 'below' ? dist > belowRadius(kind) : (request.direction && hdg != null && !inSector(rel, request.direction, request.clock))) continue;
      if (dist > RADIUS_M) continue;
      if (!pick || dist < pick.dist) pick = { dist, rel, at: [plat, plon] };
    }
    if (!pick) continue;
    const key = `${kind}:${name}`;
    if (!best.has(key) || best.get(key).dist > pick.dist) best.set(key, { kind, name, dist: pick.dist, rel: pick.rel, at: pick.at, tags });
  }
  // Gipfel nach Höhe gewichtet: ein hoher Berg in 4 km ist auffälliger als ein Vorgipfel nebenan (Matterhorn, User-Freigabe 17.12.2026).
  const rank = entry => entry.kind === 'mountain' && finite(entry.tags.ele) ? entry.dist / Math.max(1, finite(entry.tags.ele) / 1000) ** 2 : entry.dist;
  const all = [...best.values()].sort((a, b) => rank(a) - rank(b));
  const perKind = all.reduce((acc, entry) => ({ ...acc, [entry.kind]: (acc[entry.kind] || 0) + 1 }), {});
  return all.slice(0, MAX_FEATURES).map(entry => ({
    kind: entry.kind,
    unique: perKind[entry.kind] === 1,
    label: entry.kind === 'church' ? worshipLabel(entry.tags.religion) : KINDS[entry.kind].label,
    name: entry.name,
    distanceNm: Math.round(entry.dist * NM_PER_M * 10) / 10,
    side: hdg == null ? null : (entry.dist < 900 ? 'fast unter uns'
      : request.direction === 'clock' ? `auf ${clockWord(entry.rel)} Uhr` : sideWord(entry.rel)),
    // Zusatz (Freiflug-Ortswissen, User-Freigabe 16.12.2026): nächster Punkt des Objekts, damit Nachschlagen
    // dasselbe Objekt meint. Missionen lesen das Feld nicht.
    ...(entry.at ? { at: { lat: entry.at[0], lon: entry.at[1] } } : {})
  }));
}

const DIRECTION_TEXT = Object.freeze({ ahead: 'vorne', left: 'links', right: 'rechts', behind: 'hinten', below: 'unter uns' });

const COMPASS = Object.freeze(['Nord', 'Nordost', 'Ost', 'Suedost', 'Sued', 'Suedwest', 'West', 'Nordwest']);

// Grober Ortsbezug als Rueckfall ohne Kartentreffer: auf 0,1° gerundete Lage
// (~10 km) und Kurs, damit der Pax aus Allgemeinwissen vermuten kann.
function roughLocation(position) {
  const lat = finite(position?.lat), lon = finite(position?.lon), hdg = finite(position?.hdg);
  if (lat == null || lon == null) return '';
  const fmt = (value, pos, neg) => `${Math.abs(value).toFixed(1).replace('.', ',')}° ${value >= 0 ? pos : neg}`;
  const course = hdg == null ? '' : `, Kurs ${COMPASS[Math.round((((hdg % 360) + 360) % 360) / 45) % 8]}`;
  return `Grobe Lage: etwa ${fmt(lat, 'N', 'S')} ${fmt(lon, 'O', 'W')}${course} (nur zum Einordnen, nie vorlesen).`;
}

// Zeilen fuer den Lagezettel; ok=false heisst: Pax soll hoerbar vermuten.
// Gibt es von einer Art genau einen Treffer im Sektor, ist er eindeutig und
// darf klar benannt werden; sonst bleibt die Antwort grob.
// options.groundViewNm (Tracker v693, Testflug 08.12.2026): Am Boden sieht der Pax nur Nahes. Weiter
// entfernte Treffer bleiben als „liegt in dieser Richtung, von hier unten nicht zu sehen“ (statt wegzufallen
// und den Pax raten zu lassen: „von hier oben sieht jedes Dorf gleich aus“).
function describe(request, features, status = 'ok', position = null, options = {}) {
  const where = request?.direction === 'clock' ? `auf ${request.clock} Uhr`
    : request?.direction ? DIRECTION_TEXT[request.direction] : 'in der Umgebung';
  const groundNm = finite(options?.groundViewNm);
  if (status === 'ok' && features.length) {
    const perKind = features.reduce((acc, f) => ({ ...acc, [f.kind]: (acc[f.kind] || 0) + 1 }), {});
    const isUnique = f => (typeof f.unique === 'boolean' ? f.unique : perKind[f.kind] === 1);
    const hidden = f => groundNm != null && Number(f.distanceNm) > groundNm;
    const side = f => (groundNm != null && f.side === 'fast unter uns' ? 'ganz nah' : f.side);
    return { ok: true, ground: groundNm != null, text: `UMGEBUNG laut Karte (${where} gefragt${groundNm != null ? '; ihr steht am Boden' : ''}):\n` + features.map(f =>
      `- ${side(f) ? `${side(f)}, ` : ''}ca. ${f.distanceNm < 0.5 ? 'unter 0,5' : String(f.distanceNm).replace('.', ',')} NM: ${f.name} (${f.label}${isUnique(f) ? ', einziger dieser Art dort: eindeutig' : ''}${hidden(f) ? ', liegt in dieser Richtung hinter dem Flugplatz, von hier unten nicht zu sehen' : ''})`).join('\n') };
  }
  const rough = roughLocation(position);
  return { ok: false, text: `UMGEBUNG: Die Karte lieferte fuer ${where} nichts Brauchbares${status === 'ok' ? '' : ' (Abfrage fehlgeschlagen)'}.${rough ? `\n${rough}` : ''}` };
}

// Abfrage mit festen Endpunkten, kurzer Zeitgrenze und Endpunkt-Wechsel.
async function lookup(position, request, options = {}) {
  const query = buildQuery(finite(position?.lat), finite(position?.lon), request);
  if (!query) return { status: 'no_position', features: [] };
  const fetchRemote = typeof options.fetchRemote === 'function' ? options.fetchRemote : globalThis.fetch;
  const timeoutMs = Math.max(500, Math.min(6000, Number(options.timeoutMs) || 3000));
  const deadline = Date.now() + timeoutMs;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    const remaining = deadline - Date.now();
    if (remaining < 300) break;
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), remaining) : null;
    try {
      const response = await fetchRemote(`${endpoint}?data=${encodeURIComponent(query)}`, {
        method: 'GET', headers: { Accept: 'application/json', 'User-Agent': 'VFR-Multitool-Tracker' }, signal: controller?.signal });
      if (!response?.ok) continue;
      const json = await response.json();
      return { status: 'ok', features: evaluate(json, position, request) };
    } catch (_) {
    } finally { if (timer) clearTimeout(timer); }
  }
  return { status: 'failed', features: [] };
}

// Such-Aktion (v688): Die KI hat schon entschieden, dass nach draussen gefragt ist. Hier nur Richtung/Uhrzeit
// und Arten aus dem Satz; ohne erkannte Art alle Arten (die KI waehlt im zweiten Schritt, was passt).
function requestFor(text) {
  const question = String(text || '');
  const clock = clockOf(question);
  const direction = clock ? 'clock' : (DIRECTION_WORDS.find(([, pattern]) => pattern.test(question)) || [null])[0];
  const kinds = Object.keys(KINDS).filter(kind => KINDS[kind].words.test(kind === 'lake' ? question.replace(ENGLISH_SEE, ' ') : question));
  const request = { direction, kinds: kinds.length ? kinds : Object.keys(KINDS).filter(kind => kind !== 'bridge') };
  if (clock) request.clock = clock;
  return request;
}

module.exports = { OVERPASS_ENDPOINTS, KINDS, CLOCK_HALF_WIDTH, detect, requestFor, roughLocation, buildQuery, evaluate, describe, lookup, relative, inSector };
