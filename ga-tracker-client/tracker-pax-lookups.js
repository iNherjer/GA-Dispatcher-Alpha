'use strict';
// Daten fuer die gezielten Blicke des Pax (Katalog PAX_LOOKUPS in mission-pax-intent-core.js, v699).
// Hier entstehen nur Datenzeilen aus dem, was der Pilot selbst sieht (Missionsmenue, Radio-Menue);
// keine Anweisungen, keine Koordinaten, keine versteckten Missionsausgaenge.

const RADIO_LIST_SCHEMA = 'ga.radio-list.v1';
const RADIO_LIST_MAX_AGE_MS = 30 * 60 * 1000;

const text = (value, max = 80) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
const finite = value => (value === null || value === undefined || value === '' ? null : (Number.isFinite(Number(value)) ? Number(value) : null));

function cleanFreqs(rows, max = 6) {
  return (Array.isArray(rows) ? rows : []).map(row => ({ label: text(row && row.label, 40) || 'Freq', value: text(row && row.value, 30) }))
    .filter(row => row.value).slice(0, max);
}

function cleanAirport(apt) {
  if (!apt || typeof apt !== 'object' || !text(apt.icao, 8)) return null;
  const routeDistNm = finite(apt.routeDistNm);
  return { icao: text(apt.icao, 8).toUpperCase(), name: text(apt.name, 60), freqs: cleanFreqs(apt.freqs),
    ...(routeDistNm != null ? { routeDistNm: Math.max(0, Math.round(routeDistNm * 10) / 10) } : {}) };
}

function cleanCurrent(current) {
  if (!current || typeof current !== 'object' || !text(current.frequency, 30)) return null;
  return { kind: current.kind === 'airspace' ? 'airspace' : 'fis', frequency: text(current.frequency, 30), label: text(current.label, 20),
    station: text(current.station, 60), name: text(current.name, 80), approx: current.approx === true, at: finite(current.at) };
}

// Naechste Plaetze aus dem Tracker (v700); Lage bleibt nur im Speicher, ins Log kommt sie nie.
const NEAREST_MAX_AGE_MS = 5 * 60 * 1000;
function cleanNearest(nearest, now) {
  if (!nearest || typeof nearest !== 'object' || !Array.isArray(nearest.airports)) return null;
  const at = finite(nearest.at);
  if (at != null && now - at > NEAREST_MAX_AGE_MS) return null;
  const airports = nearest.airports.slice(0, 10).map(apt => ({
    icao: text(apt && apt.icao, 8), name: text(apt && apt.name, 60), kind: text(apt && apt.kind, 40),
    lat: finite(apt && apt.lat), lon: finite(apt && apt.lon),
    runways: (Array.isArray(apt && apt.runways) ? apt.runways : []).slice(0, 3).map(rwy => ({
      designator: text(rwy && rwy.designator, 20), meters: finite(rwy && rwy.meters), surface: text(rwy && rwy.surface, 20) })),
    frequency: apt && apt.frequency && text(apt.frequency.value, 30) ? { label: text(apt.frequency.label, 40), value: text(apt.frequency.value, 30) } : null
  })).filter(apt => apt.lat != null && apt.lon != null && (apt.icao || apt.name));
  return airports.length ? { at, airports } : null;
}

const toRad = deg => deg * Math.PI / 180;
function distanceBearing(from, to) {
  const dLat = toRad(to.lat - from.lat), dLon = toRad(to.lon - from.lon);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLon / 2) ** 2;
  const nm = 3440.065 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const y = Math.sin(dLon) * Math.cos(toRad(to.lat));
  const x = Math.cos(toRad(from.lat)) * Math.sin(toRad(to.lat)) - Math.sin(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.cos(dLon);
  return { nm, bearing: (Math.atan2(y, x) * 180 / Math.PI + 360) % 360 };
}
// Richtung relativ zur Flugrichtung, als Worte und als Uhrzeit (12 Uhr = voraus).
function relativeDirection(bearing, heading) {
  if (!Number.isFinite(heading)) return '';
  const rel = (bearing - heading + 360) % 360;
  const clock = Math.round(rel / 30) % 12 || 12;
  const words = rel < 22.5 || rel >= 337.5 ? 'vor euch' : rel < 67.5 ? 'rechts vorne' : rel < 112.5 ? 'rechts' : rel < 157.5 ? 'rechts hinten'
    : rel < 202.5 ? 'hinter euch' : rel < 247.5 ? 'links hinten' : rel < 292.5 ? 'links' : 'links vorne';
  return `${words} (etwa ${clock} Uhr)`;
}

function nearestUsable(list) {
  return Boolean(list && list.nearest && list.nearest.airports.length);
}

// Die naechsten Plaetze von der aktuellen Position aus (wie die Nearest-Liste im Menue), hoechstens 5.
function nearestText(list, position) {
  if (!nearestUsable(list) || !position || !Number.isFinite(Number(position.lat)) || !Number.isFinite(Number(position.lon))) return '';
  const here = { lat: Number(position.lat), lon: Number(position.lon) };
  const heading = Number(position.hdg);
  const rows = list.nearest.airports.map(apt => ({ apt, ...distanceBearing(here, apt) })).sort((a, b) => a.nm - b.nm).slice(0, 5);
  const lines = rows.map(({ apt, nm, bearing }) => {
    const runway = apt.runways[0];
    const runwayText = runway ? `, Piste ${runway.designator || '?'}${runway.meters ? ` ${runway.meters} m` : ''}${runway.surface ? ` ${runway.surface}` : ''}` : '';
    const direction = nm < 1 ? 'hier, ihr seid praktisch am Platz' : relativeDirection(bearing, heading);
    return `- ${apt.icao ? `${apt.icao} ` : ''}${apt.name}${apt.kind ? ` (${apt.kind})` : ''}: ${String(Math.round(nm * 10) / 10).replace('.', ',')} NM${direction ? `, ${direction}` : ''}${runwayText}${apt.frequency ? `, ${apt.frequency.label} ${apt.frequency.value.replace('.', ',')}` : ''}`;
  });
  return lines.length ? `Naechste Plaetze (Karte, von eurer Position aus, der naechste zuerst):\n${lines.join('\n')}` : '';
}

// Gesprochene Fassung der aktuell zustaendigen Stelle, z. B. „LANGEN INFORMATION 128,950 (FIS LANGEN)“.
function currentText(current) {
  if (!current) return '';
  const station = current.station || current.label || 'Frequenz';
  const where = current.name && current.name.toUpperCase() !== station.toUpperCase() ? ` (${current.name})` : '';
  return `${station} ${current.frequency.replace('.', ',')}${where}${current.approx ? ', geschaetzt: naechstgelegener FIS-Sektor' : ''}`;
}

// Liste aus dem Tracker (radio-frequency-core.js, frueher aus dem EFB) (checklists.js gaRadioListSnapshot); alles Unbekannte faellt weg.
function normalizeRadioList(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object' || raw.schema !== RADIO_LIST_SCHEMA) return null;
  const list = {
    schema: RADIO_LIST_SCHEMA,
    routeKey: text(raw.routeKey, 400),
    generatedAt: Math.min(now, finite(raw.generatedAt) || now),
    receivedAt: now,
    dep: cleanAirport(raw.dep),
    dest: cleanAirport(raw.dest),
    enroute: (Array.isArray(raw.enroute) ? raw.enroute : []).slice(0, 12)
      .map(row => ({ title: text(row && row.title, 80), meta: text(row && row.meta, 80), freqs: cleanFreqs(row && row.freqs) }))
      .filter(row => row.title && row.freqs.length),
    airports: (Array.isArray(raw.airports) ? raw.airports : []).slice(0, 10).map(cleanAirport).filter(Boolean),
    navaids: (Array.isArray(raw.navaids) ? raw.navaids : []).slice(0, 12).map(nav => ({
      type: text(nav && nav.type, 30) || 'Funkfeuer', ident: text(nav && nav.ident, 10), name: text(nav && nav.name, 60),
      freq: text(nav && nav.freq, 20), routeDistNm: finite(nav && nav.routeDistNm) })).filter(nav => nav.freq && (nav.ident || nav.name)),
    // Seit v700 rechnet der Tracker selbst: aktuell zustaendige Frequenz und Frequenz je Wegpunkt.
    // Aktuelle Frequenz nur, solange sie frisch ist (Telemetrie laeuft).
    current: (cur => (cur && (cur.at == null || now - cur.at <= 60000) ? cur : null))(cleanCurrent(raw.current)),
    waypoints: (Array.isArray(raw.waypoints) ? raw.waypoints : []).slice(0, 128).map(wp => ({
      lat: finite(wp && wp.lat), lon: finite(wp && wp.lon), name: text(wp && wp.name, 60),
      frequency: wp && wp.frequency && text(wp.frequency.value, 30)
        ? { label: text(wp.frequency.label, 40) || 'Freq', value: text(wp.frequency.value, 30), source: text(wp.frequency.source, 80) } : null }))
      .filter(wp => wp.lat != null && wp.lon != null),
    nearest: cleanNearest(raw.nearest, now),
    // Ohne Route (Freiflug, v716): Funkstellen der Luftraeume und Plaetze im Umkreis mit allen Frequenzen.
    nearby: cleanNearby(raw.nearby)
  };
  return list;
}

function cleanNearby(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const stations = (Array.isArray(raw.stations) ? raw.stations : []).slice(0, 8).map(row => ({
    name: text(row && row.name, 80), inside: row && row.inside === true, distNm: finite(row && row.distNm),
    freqs: (Array.isArray(row && row.freqs) ? row.freqs : []).slice(0, 3).map(f => ({ label: text(f && f.label, 20) || 'Freq',
      value: text(f && f.value, 30), station: text(f && f.station, 60) })).filter(f => f.value) })).filter(row => row.name && row.freqs.length);
  const airports = (Array.isArray(raw.airports) ? raw.airports : []).slice(0, 14).map(apt => ({
    icao: text(apt && apt.icao, 8).toUpperCase(), name: text(apt && apt.name, 60), distNm: finite(apt && apt.distNm),
    freqs: cleanFreqs(apt && apt.freqs) })).filter(apt => (apt.icao || apt.name) && apt.freqs.length);
  return stations.length || airports.length ? { stations, airports } : null;
}

function frequencyCount(list) {
  if (!list) return 0;
  const airport = apt => (apt ? apt.freqs.length : 0);
  const nearby = list.nearby ? list.nearby.stations.reduce((sum, row) => sum + row.freqs.length, 0)
    + list.nearby.airports.reduce((sum, apt) => sum + apt.freqs.length, 0) : 0;
  return (list.current ? 1 : 0) + airport(list.dep) + airport(list.dest) + list.enroute.reduce((sum, row) => sum + row.freqs.length, 0)
    + list.airports.reduce((sum, apt) => sum + airport(apt), 0) + list.navaids.length + nearby;
}

function radioListUsable(list, now = Date.now()) {
  return Boolean(list && now - (list.receivedAt || 0) <= RADIO_LIST_MAX_AGE_MS && frequencyCount(list) > 0);
}

const freqText = freqs => freqs.map(row => `${row.label} ${row.value.replace('.', ',')}`).join(', ');
const nm = value => (value == null ? '' : ` (${String(value).replace('.', ',')} NM neben der Route)`);

function radioListText(list, extra = {}) {
  if (!list) return '';
  const lines = [];
  if (list.current) lines.push(`Jetzt zustaendig (eure Position): ${currentText(list.current)}`);
  const next = extra && extra.next;
  if (next && next.frequency && text(next.frequency.value, 30)) {
    const name = text(next.name, 60);
    lines.push(`Am naechsten Wegpunkt${name && !/^WP\s*\d+$/i.test(name) ? ` (${name})` : ''}: ${text(next.frequency.label, 40) || 'Frequenz'} ${text(next.frequency.value, 30).replace('.', ',')}`);
  }
  const airport = (label, apt) => {
    if (apt && apt.freqs.length) lines.push(`${label}: ${apt.icao}${apt.name ? ` ${apt.name}` : ''}: ${freqText(apt.freqs)}`);
  };
  airport('Start', list.dep);
  if (list.enroute.length) lines.push(`Enroute / FIS: ${list.enroute.map(row => `${row.title}${row.meta ? ` (${row.meta})` : ''}: ${freqText(row.freqs)}`).join('; ')}`);
  const airports = list.airports.filter(apt => apt.freqs.length);
  if (airports.length) lines.push(`Plaetze entlang der Route: ${airports.map(apt => `${apt.icao}${apt.name ? ` ${apt.name}` : ''}${nm(apt.routeDistNm)}: ${freqText(apt.freqs)}`).join('; ')}`);
  const pending = list.airports.filter(apt => !apt.freqs.length).map(apt => apt.icao);
  if (pending.length) lines.push(`Ohne Frequenz auf der Liste: ${pending.join(', ')}`);
  if (list.navaids.length) lines.push(`Funkfeuer: ${list.navaids.map(nav => `${nav.type} ${nav.ident}${nav.name ? ` ${nav.name}` : ''}${nm(nav.routeDistNm)}: ${nav.freq.replace('.', ',')}`).join('; ')}`);
  airport('Ziel', list.dest);
  if (list.nearby) {
    const where = row => (row.inside ? 'ihr seid drin' : row.distNm != null ? `${String(row.distNm).replace('.', ',')} NM` : '');
    if (list.nearby.stations.length) lines.push(`Luftraeume in der Umgebung: ${list.nearby.stations.map(row =>
      `${row.name}${where(row) ? ` (${where(row)})` : ''}: ${freqText(row.freqs)}`).join('; ')}`);
    if (list.nearby.airports.length) lines.push(`Plaetze in der Umgebung: ${list.nearby.airports.map(apt =>
      `${apt.icao}${apt.name ? ` ${apt.name}` : ''}${apt.distNm != null ? ` (${String(apt.distNm).replace('.', ',')} NM)` : ''}: ${freqText(apt.freqs)}`).join('; ')}`);
  }
  return lines.length ? `Funk-Liste (Radio-Menue):\n${lines.map(line => `- ${line}`).join('\n')}` : '';
}

// Missionsstatus wie im Missionsmenue des EFB (tracker-efb-mission-view-core.js, view): Status, aktuelle
// Aufgabe, Fortschritt, Anforderungen, Hinweise. Ohne Prozentwerte; versteckte Ausgaenge stehen nicht in der Ansicht.
function missionStatusText(projected) {
  const view = projected && typeof projected === 'object' ? (projected.view || projected) : null;
  if (!view || typeof view !== 'object') return '';
  const rows = list => (Array.isArray(list) ? list : []).slice(0, 8)
    .map(row => [text(row && row.label, 60), text(row && row.detail, 160)].filter(Boolean).join(': ')).filter(Boolean);
  const lines = [];
  if (text(view.status, 80)) lines.push(`Status: ${text(view.status, 80)}`);
  if (text(view.currentTask, 200)) lines.push(`Aktuelle Aufgabe: ${text(view.currentTask, 200)}`);
  const progress = rows(view.progress);
  if (progress.length) lines.push(`Fortschritt: ${progress.join('; ')}`);
  const requirements = rows(view.requirements);
  if (requirements.length) lines.push(`Anforderungen: ${requirements.join('; ')}`);
  const feedback = rows(view.feedback);
  if (feedback.length) lines.push(`Hinweise: ${feedback.join('; ')}`);
  return lines.length ? `Missionsstatus (Missionsmenue):\n${lines.map(line => `- ${line}`).join('\n')}` : '';
}

// Geplante Aufgaben (docs/Pax Tasks.md): Frequenz fuer „auf Standby stellen“ aus der Funk-Liste waehlen.
// station: was der Planer nennt („Ziel“, „Langen Information“, „Freiburg Turm“). Nur COM-Frequenzen; ohne
// eindeutigen Treffer null (dann stellt der Pax nichts ein und sagt das).
const LABEL_WORDS = [[/turm|tower|twr/i, /TWR|TOWER|TURM/i], [/info|information/i, /INFO|AFIS|INFORMATION/i], [/ground|rollkontrolle|gnd/i, /GND|GROUND|ROLL/i],
  [/atis/i, /ATIS/i], [/approach|anflug|app\b|radar/i, /APP|APPROACH|RADAR|ANFLUG/i], [/fis|langen|muenchen|münchen|bremen/i, /FIS|INFO|INFORMATION/i]];
function pickStandbyFrequency(list, station, extra = {}) {
  if (!list) return null;
  const want = String(station || '').toLowerCase();
  const words = value => String(value || '').toLowerCase().normalize('NFC').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const wantWords = new Set(words(want));
  const labelAsked = label => { const list = words(label); return list.length > 0 && list.every(word => wantWords.has(word)); };
  const com = value => { const v = Number(String(value || '').replace(',', '.')); return v >= 118 && v <= 136.99 ? v.toFixed(3) : null; };
  const pickIn = (freqs, name) => {
    const rows = (Array.isArray(freqs) ? freqs : []).map(row => ({ label: text(row && row.label, 40), value: com(row && row.value) })).filter(row => row.value);
    if (!rows.length) return null;
    // Die Kategorie steht als Label in der Liste („Radio“, „Turm“, „Segelflug“, „BIGGIN HILL APPROACH“): Stehen alle
    // Wörter eines Labels in der Anfrage, ist diese Frequenz gemeint, das längste Label zuerst. Sonst die Kurzformen.
    const asked = rows.filter(item => labelAsked(item.label)).sort((a, b) => b.label.length - a.label.length)[0];
    const byLabel = LABEL_WORDS.find(([asked]) => asked.test(want));
    const row = asked || (byLabel && rows.find(item => byLabel[1].test(item.label))) || rows.find(item => !/ATIS/i.test(item.label)) || rows[0];
    // Traegt die Frequenz schon den Stationsnamen („DONAUESCHINGEN INFORMATION“), reicht dieser.
    const first = String(row.label || '').split(/\s+/)[0].toLowerCase();
    const named = first.length > 3 && String(name || '').toLowerCase().includes(first);
    return { station: named ? row.label : [name, row.label].filter(Boolean).join(' '), value: row.value };
  };
  const airportName = apt => [apt.icao, apt.name].filter(Boolean).join(' ');
  if (/ziel|destination|zielplatz/.test(want) && list.dest) return pickIn(list.dest.freqs, airportName(list.dest));
  if (/\bstart\b|abflug|departure/.test(want) && list.dep) return pickIn(list.dep.freqs, airportName(list.dep));
  if (/zustaendig|zuständig|aktuell|current/.test(want) && list.current) {
    const value = com(list.current.frequency);
    return value ? { station: text(list.current.station || list.current.name, 60) || 'aktuell zustaendig', value } : null;
  }
  // Wörter, die in der Liste als Kategorie-Label stehen („Radio“, „Segelflug“), sind kein Ortsname.
  const labelWords = new Set([list.dest, list.dep, ...(list.airports || []), ...((list.nearby && list.nearby.airports) || []), ...(list.enroute || [])]
    .filter(Boolean).flatMap(row => (row.freqs || []).flatMap(f => words(f && f.label))));
  const tokens = want.split(/[^a-z0-9äöüß]+/i).filter(token => token.length > 3 && !labelWords.has(token)
    && !/^(turm|tower|info|information|ground|frequenz|approach|anflug|radar)$/.test(token));
  const hit = hay => tokens.length && tokens.some(token => String(hay || '').toLowerCase().includes(token));
  const airports = [list.dest, list.dep, ...(Array.isArray(list.airports) ? list.airports : [])].filter(Boolean);
  const airport = airports.find(apt => hit(`${apt.icao} ${apt.name}`));
  if (airport) return pickIn(airport.freqs, airportName(airport));
  const enroute = (Array.isArray(list.enroute) ? list.enroute : []).find(row => hit(`${row.title} ${row.meta}`) || (!tokens.length && /fis|info/.test(want)));
  if (enroute) return pickIn(enroute.freqs, enroute.title);
  if (/wegpunkt|waypoint/.test(want) && extra.next && extra.next.frequency) {
    const value = com(extra.next.frequency.value);
    return value ? { station: text(extra.next.frequency.label, 40) || 'naechster Wegpunkt', value } : null;
  }
  // Ohne Route (v716): zustaendige Stelle, Luftraeume und Plaetze der Umgebung, gleiche Namensregel.
  if (list.current && hit(`${list.current.station} ${list.current.name}`)) {
    const value = com(list.current.frequency);
    if (value) return { station: text(list.current.station || list.current.name, 60), value };
  }
  const nearby = list.nearby || { stations: [], airports: [] };
  // Platz vor Luftraum: „Freiburg Turm“ meint den Platz, auch wenn die Kontrollzone gleich heisst.
  const near = nearby.airports.find(apt => hit(`${apt.icao} ${apt.name}`));
  if (near) return pickIn(near.freqs, airportName(near));
  const space = nearby.stations.find(row => hit(`${row.name} ${row.freqs.map(f => f.station).join(' ')}`));
  if (space) return pickIn(space.freqs, space.name.replace(/\s*\[[^\]]*\]/g, ''));
  // Nur eine Art genannt („den Turm“): der naechste Platz der Umgebung, der sie hat, hoechstens 10 NM entfernt.
  const byLabel = !tokens.length && LABEL_WORDS.find(([asked]) => asked.test(want));
  const close = !tokens.length && nearby.airports.find(apt => (apt.distNm == null || apt.distNm <= 10)
    && apt.freqs.some(f => labelAsked(f.label) || (byLabel && byLabel[1].test(f.label))));
  if (close) return pickIn(close.freqs, airportName(close));
  return null;
}

module.exports = { distanceBearing, pickStandbyFrequency, nearestText, nearestUsable, relativeDirection, currentText, RADIO_LIST_SCHEMA, RADIO_LIST_MAX_AGE_MS, normalizeRadioList, radioListUsable, radioListText, frequencyCount, missionStatusText };
