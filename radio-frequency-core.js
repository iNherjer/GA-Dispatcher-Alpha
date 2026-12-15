/* Gemeinsamer Funk-Kern (Tracker v700): Funk-Liste der Route und aktuell zustaendige Frequenz.
   Dieselben Regeln wie das Radio-Menue (checklists.js) und die Telemetrie-Anzeige der Web-App
   (sync.js getCurrentFrequencyInfo); kein DOM, kein Netz. Der Tracker rechnet damit zentral. */
(function(root, factory) {
    const node = typeof module === 'object' && module.exports;
    const api = factory(node ? require('./navigation-warning-core') : root && root.GANavigationWarnings,
        node ? require('./navigation-warning-presentation') : root && root.GANavigationWarningPresentation,
        node ? require('./radio-tuning-core') : root && root.GARadioTuningCore);
    if (node) module.exports = api;
    if (root) root.GARadioFrequency = api;
})(typeof window !== 'undefined' ? window : null, function(warnings, presentation, tuning) {
'use strict';

const RADIO_LIST_SCHEMA = 'ga.radio-list.v1';
const NAVAID_TYPES = { 0: 'DME', 1: 'TACAN', 2: 'NDB', 3: 'VOR', 4: 'VOR/DME', 5: 'VORTAC', 6: 'DVOR', 7: 'DVOR/DME', 8: 'DVORTAC' };
const AIRPORT_LABELS = {
    TWR: 'Turm', TOWER: 'Turm', GND: 'Rollkontrolle', GROUND: 'Rollkontrolle', ATIS: 'ATIS', INFO: 'Information',
    RADIO: 'Radio', CTAF: 'Radio', UNICOM: 'Radio', MULTICOM: 'Radio', APP: 'Anflug', APPROACH: 'Anflug',
    DEP: 'Abflug', DEPARTURE: 'Abflug', FIS: 'FIS', APRON: 'Vorfeld', AWOS: 'AWOS'
};

const finite = value => (value === null || value === undefined || value === '' ? null : (Number.isFinite(Number(value)) ? Number(value) : null));
const text = (value, max = 80) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);

function distanceNm(lat1, lon1, lat2, lon2) {
    if (warnings && typeof warnings.calcNav === 'function') return warnings.calcNav(lat1, lon1, lat2, lon2).dist;
    const rad = d => d * Math.PI / 180;
    const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
    return 3440.065 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function distanceToRouteNm(lat, lon, route) {
    if (!route.length) return Infinity;
    let best = Infinity;
    route.forEach(p => { best = Math.min(best, distanceNm(lat, lon, p.lat, p.lon)); });
    for (let i = 1; i < route.length; i++) {
        const a = route[i - 1], b = route[i];
        const cos = Math.cos((a.lat + b.lat) * Math.PI / 360);
        const dx = (b.lon - a.lon) * cos, dy = b.lat - a.lat;
        const lengthSquared = dx * dx + dy * dy;
        if (!lengthSquared) continue;
        const t = Math.max(0, Math.min(1, (((lon - a.lon) * cos) * dx + (lat - a.lat) * dy) / lengthSquared));
        best = Math.min(best, distanceNm(lat, lon, a.lat + t * (b.lat - a.lat), a.lon + t * (b.lon - a.lon)));
    }
    return best;
}

function routePoints(route) {
    return (Array.isArray(route) ? route : []).map(wp => ({ lat: Number(wp && wp.lat), lon: Number(wp && (wp.lon != null ? wp.lon : wp.lng)),
        name: text(wp && wp.name, 60), icao: text(wp && (wp.icao || wp.airportIcao), 8).toUpperCase() }))
        .filter(wp => Number.isFinite(wp.lat) && Number.isFinite(wp.lon));
}

// Abfragefenster fuer die Route: bis 1,5 Grad je Fenster, damit lange Strecken vollstaendig geladen werden.
function routeQueryBounds(route, padNm = 10, maxSpanDeg = 1.5) {
    const points = routePoints(route);
    if (!points.length) return [];
    const dense = [points[0]];
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b.lat - a.lat), Math.abs(b.lon - a.lon)) / (maxSpanDeg / 2)));
        for (let s = 1; s <= steps; s++) dense.push({ lat: a.lat + (b.lat - a.lat) * s / steps, lon: a.lon + (b.lon - a.lon) * s / steps });
    }
    const boxes = [];
    let box = null;
    const pad = p => {
        const padLat = padNm / 60, padLon = padNm / (60 * Math.max(0.25, Math.cos(p.lat * Math.PI / 180)));
        return { west: Math.max(-180, p.lon - padLon), east: Math.min(180, p.lon + padLon), south: Math.max(-89.5, p.lat - padLat), north: Math.min(89.5, p.lat + padLat) };
    };
    dense.forEach(p => {
        const b = pad(p);
        if (box) {
            const merged = { west: Math.min(box.west, b.west), east: Math.max(box.east, b.east), south: Math.min(box.south, b.south), north: Math.max(box.north, b.north) };
            if (merged.east - merged.west <= maxSpanDeg + 0.4 && merged.north - merged.south <= maxSpanDeg + 0.4) { box = merged; return; }
            boxes.push(box);
        }
        box = b;
    });
    if (box) boxes.push(box);
    return boxes;
}

function polygonsOf(airspace) {
    const geometry = airspace && airspace.geometry;
    if (!geometry) return [];
    if (geometry.type === 'Polygon') return [geometry.coordinates];
    if (geometry.type === 'MultiPolygon') return geometry.coordinates;
    return [];
}

// Aus checklists.js (radioAirspaceRouteOrder): Position des ersten Eintritts entlang der Route (Leg + Anteil), sonst null.
function airspaceRouteOrder(airspace, route) {
    if (!Array.isArray(route) || route.length < 2) return null;
    const polygons = polygonsOf(airspace);
    const epsilon = 1e-10;
    const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
    const subtract = (a, b) => [a[0] - b[0], a[1] - b[1]];
    const onEdge = (point, a, b) => Math.abs(cross(subtract(point, a), subtract(b, a))) < epsilon
        && point[0] >= Math.min(a[0], b[0]) - epsilon && point[0] <= Math.max(a[0], b[0]) + epsilon
        && point[1] >= Math.min(a[1], b[1]) - epsilon && point[1] <= Math.max(a[1], b[1]) + epsilon;
    function inRing(point, ring) {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const a = ring[j], b = ring[i];
            if (onEdge(point, a, b)) return true;
            if ((a[1] > point[1]) !== (b[1] > point[1])
                && point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
        }
        return inside;
    }
    const inPolygon = (point, polygon) => inRing(point, polygon[0]) && !polygon.slice(1).some(ring => inRing(point, ring));
    for (let leg = 0; leg < route.length - 1; leg++) {
        const a = [Number(route[leg].lon != null ? route[leg].lon : route[leg].lng), Number(route[leg].lat)];
        const b = [Number(route[leg + 1].lon != null ? route[leg + 1].lon : route[leg + 1].lng), Number(route[leg + 1].lat)];
        if (![a[0], a[1], b[0], b[1]].every(Number.isFinite)) continue;
        const direction = subtract(b, a);
        let first = null;
        for (const polygon of polygons) {
            if (!Array.isArray(polygon) || !polygon.length || polygon.some(ring => !Array.isArray(ring)
                || ring.length < 3 || ring.some(point => !Array.isArray(point) || point.length < 2
                    || !Number.isFinite(point[0]) || !Number.isFinite(point[1])))) continue;
            if (inPolygon(a, polygon)) { first = 0; break; }
            const hits = [];
            for (const ring of polygon) {
                for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
                    const edge = subtract(ring[i], ring[j]);
                    const offset = subtract(ring[j], a);
                    const denominator = cross(direction, edge);
                    if (Math.abs(denominator) < epsilon) {
                        const lengthSquared = direction[0] ** 2 + direction[1] ** 2;
                        if (lengthSquared > epsilon && Math.abs(cross(offset, direction)) < epsilon) {
                            const ts = [ring[j], ring[i]].map(point => {
                                const v = subtract(point, a);
                                return (v[0] * direction[0] + v[1] * direction[1]) / lengthSquared;
                            });
                            if (Math.max(...ts) >= 0 && Math.min(...ts) <= 1) hits.push(Math.max(0, Math.min(...ts)));
                        }
                    } else {
                        const t = cross(offset, edge) / denominator;
                        const u = cross(offset, direction) / denominator;
                        if (t >= -epsilon && t <= 1 + epsilon && u >= -epsilon && u <= 1 + epsilon) hits.push(Math.max(0, Math.min(1, t)));
                    }
                }
            }
            if (hits.length) {
                const t = Math.min(...hits);
                if (first === null || t < first) first = t;
            }
        }
        if (first !== null) return leg + first;
    }
    return null;
}

// Aus app.js (pickPreferredAirspaceFrequency).
function preferredAirspaceFrequency(freqs, airspaceType) {
    if (!Array.isArray(freqs) || freqs.length === 0) return null;
    const list = freqs.filter(f => f && f.value);
    if (!list.length) return null;
    const wantsTowerLike = [4, 7, 26].includes(airspaceType) || airspaceType === 0;
    if (wantsTowerLike) {
        return list.find(f => /\b(TWR|TOWER|TURM)\b/i.test(f.name || ''))
            || list.find(f => /\b(APP|APPROACH|ANFLUG)\b/i.test(f.name || ''))
            || list.find(f => /\b(INFO|INFORMATION|RADIO)\b/i.test(f.name || ''))
            || list.find(f => f.primary)
            || list[0];
    }
    return list.find(f => f.primary) || list[0];
}

// Aus sync.js (currentAirspacePriority / compactCurrentFrequencyLabel).
function currentAirspacePriority(as) {
    const t = as && as.type;
    if (t === 4) return 0;
    if ((as && (as.icaoClass === 2 || as.icaoClass === 3)) || t === 0) return 1;
    if (t === 5 || t === 27) return 2;
    if (t === 6 || t === 28) return 3;
    if (t === 7 || t === 26) return 4;
    return 8;
}

function compactFrequencyLabel(rawName) {
    const raw = String(rawName || '').trim();
    const up = raw.toUpperCase();
    if (/XPDR|SQK|SQUAWK|TRANSP/.test(up)) return 'SQWK';
    if (/\b(TWR|TOWER|TURM)\b/.test(up)) return 'TWR';
    if (/\b(APP|APPROACH|ANFLUG)\b/.test(up)) return 'APP';
    if (/\b(ATIS)\b/.test(up)) return 'ATIS';
    if (/\b(RADIO|CTAF|UNICOM)\b/.test(up)) return 'RADIO';
    if (/\b(FIS|INFO|INFORMATION)\b/.test(up)) return 'INFO';
    return raw || 'INFO';
}

function displayName(as) {
    if (presentation && typeof presentation.displayName === 'function') return presentation.displayName(as);
    if (presentation && typeof presentation.getAirspaceDisplayName === 'function') return presentation.getAirspaceDisplayName(as);
    return (as && as.name) || 'Luftraum';
}

function insideAirspace(as, lat, lon) {
    return warnings && typeof warnings.isPointInsideAirspace === 'function' ? warnings.isPointInsideAirspace(as, lat, lon) : false;
}

// Aus sync.js (getRegionalFisFrequency): FIS-Sektor unter der Position, sonst der naechstgelegene (approx).
function regionalFis(airspaces, lat, lon) {
    const withFreq = (Array.isArray(airspaces) ? airspaces : []).filter(as => as && as.type === 33 && Array.isArray(as.frequencies) && as.frequencies.length > 0);
    if (!withFreq.length) return null;
    for (const as of withFreq) {
        if (!as.geometry) continue;
        if (insideAirspace(as, lat, lon)) {
            const primary = as.frequencies.find(f => f.primary) || as.frequencies[0];
            if (primary && primary.value) return { airspace: as, frequency: primary, approx: false };
        }
    }
    let best = null, bestNm = Infinity;
    for (const as of withFreq) {
        if (!as.geometry) continue;
        let ring = null;
        if (as.geometry.type === 'Polygon') ring = as.geometry.coordinates[0];
        else if (as.geometry.type === 'MultiPolygon' && as.geometry.coordinates[0]) ring = as.geometry.coordinates[0][0];
        if (!ring || ring.length < 3) continue;
        let sumLat = 0, sumLon = 0;
        ring.forEach(c => { sumLon += c[0]; sumLat += c[1]; });
        const d = distanceNm(lat, lon, sumLat / ring.length, sumLon / ring.length);
        if (d < bestNm) { bestNm = d; best = as; }
    }
    if (!best) return null;
    const primary = best.frequencies.find(f => f.primary) || best.frequencies[0];
    return primary && primary.value ? { airspace: best, frequency: primary, approx: true } : null;
}

// Aus sync.js (pickCurrentAirspaceFrequency + getCurrentFrequencyInfo): Kontrollzone vor C/D vor TMZ/RMZ vor TMA,
// jeweils mit Hoehenband (±200 ft); sonst FIS. altFt/terrainFt duerfen fehlen (dann ohne Hoehenpruefung).
function currentFrequency(input) {
    const options = input || {};
    const lat = finite(options.lat), lon = finite(options.lon);
    if (lat == null || lon == null) return null;
    const airspaces = Array.isArray(options.airspaces) ? options.airspaces : [];
    const alt = finite(options.altFt);
    const terrainFt = finite(options.terrainFt) || 0;
    const hits = [];
    for (const as of airspaces) {
        if (!as || !as.geometry || as.type === 33) continue;
        if (!Array.isArray(as.frequencies) || as.frequencies.length === 0) continue;
        if (!insideAirspace(as, lat, lon)) continue;
        if (alt != null && warnings && typeof warnings.getAirspaceVerticalBandFt === 'function') {
            const band = warnings.getAirspaceVerticalBandFt(as, terrainFt);
            if (!band) continue;
            if (alt < band.lowerFt - 200 || alt > band.upperFt + 200) continue;
        }
        const primary = preferredAirspaceFrequency(as.frequencies, as.type);
        if (!primary || !primary.value) continue;
        hits.push({ as, primary, priority: currentAirspacePriority(as) });
    }
    if (hits.length) {
        hits.sort((a, b) => a.priority - b.priority);
        const hit = hits[0];
        const label = compactFrequencyLabel(hit.primary.name);
        return { kind: 'airspace', value: `${label}: ${hit.primary.value}`, label, frequency: String(hit.primary.value),
            station: text(hit.primary.name, 60), source: displayName(hit.as), name: text(hit.as.name, 80), type: hit.as.type, icaoClass: hit.as.icaoClass, approx: false };
    }
    const fis = regionalFis(airspaces, lat, lon);
    if (!fis) return null;
    return { kind: 'fis', value: `FIS ${fis.frequency.value}`, label: 'FIS', frequency: String(fis.frequency.value),
        station: text(fis.frequency.name, 60), source: 'Offenes Gebiet', name: text(fis.airspace.name, 80), type: 33, approx: fis.approx };
}

// Platzfrequenzen wie fetchAirportFreq (airport-radio.js): ATIS nach Quelltyp, sonst feste Bezeichnungen.
function airportFrequencies(airport) {
    const freqs = Array.isArray(airport && airport.frequencies) ? airport.frequencies : [];
    return freqs.filter(f => f && f.value != null && f.value !== '').map(f => {
        const name = String(f.name || '').toUpperCase().trim();
        const label = Number(f.type) === 15 || /\bATIS\b/.test(name) ? 'ATIS' : (AIRPORT_LABELS[name] || f.name || 'Freq');
        return { label: text(label, 40), value: text(f.value, 30), name: text(f.name, 40) };
    });
}

// Hauptfrequenz eines Platzes: Turm vor Info vor Radio vor Anflug, ATIS zuletzt. Anders als fetchAirportFreq
// (dort nur exakte Namen wie „TWR“) auch fuer volle Namen wie „FREIBURG RADIO“, damit nie die ATIS gewinnt.
function airportPrimaryFrequency(freqs) {
    const score = f => {
        const name = `${f.name || ''} ${f.label || ''}`.toUpperCase();
        if (/\bATIS\b/.test(name)) return 9;
        if (/\b(TWR|TOWER|TURM)\b/.test(name)) return 1;
        if (/\b(INFO|INFORMATION)\b/.test(name)) return 2;
        if (/\b(RADIO|CTAF|UNICOM|MULTICOM)\b/.test(name)) return 3;
        if (/\b(APP|APPROACH|ANFLUG)\b/.test(name)) return 4;
        return 8;
    };
    let best = null, bestScore = 99;
    (Array.isArray(freqs) ? freqs : []).forEach(f => {
        const value = score(f);
        if (value < bestScore) { best = f; bestScore = value; }
    });
    return best;
}

function airportIcao(item) {
    return text(item && (item.icaoCode || item.icao || item.ident || item.code || item.designator), 8).toUpperCase();
}

function airportPoint(item) {
    const coords = item && item.geometry && item.geometry.coordinates;
    const lat = Number(item && (item.lat != null ? item.lat : (Array.isArray(coords) ? coords[1] : NaN)));
    const lon = Number(item && (item.lon != null ? item.lon : (item.lng != null ? item.lng : (Array.isArray(coords) ? coords[0] : NaN))));
    return { lat, lon };
}

// Luftraumzeilen wie checklists.js (airspaceFreqRows): entlang der Route sortiert, C/D-Sektoren gleichen Namens
// und gleicher Frequenz zusammengefasst; Kontrollzonen bekommen die ATIS ihres Platzes.
function airspaceRows(airspaces, route, airportsByIcao) {
    const rows = [], groups = new Map();
    (Array.isArray(airspaces) ? airspaces : []).forEach((as, idx) => {
        if (!as) return;
        const routeOrder = airspaceRouteOrder(as, route);
        if (routeOrder === null) return;
        const isCtr = Number(as.type) === 4 || /\bCTR\b/i.test(as.name || '');
        const freqs = Array.isArray(as.frequencies) ? as.frequencies.slice() : [];
        if (isCtr && warnings && typeof warnings.pickAirportForAirspaceFallback === 'function') {
            const pick = warnings.pickAirportForAirspaceFallback(as, airportsByIcao);
            const aptFreqs = pick && pick.apt ? airportFrequencies(pick.apt) : [];
            aptFreqs.filter(f => !(as.frequencies && as.frequencies.length) || /\bATIS\b/i.test(f.label)).forEach(f => {
                if (!freqs.some(existing => String(existing.value) === String(f.value))) freqs.push({ name: f.label, value: f.value });
            });
        }
        if (!freqs.length) return;
        const cls = Number(as.icaoClass);
        const groupable = !isCtr && [0, 7, 26].includes(Number(as.type)) && [2, 3].includes(cls);
        const frequencyKey = freqs.map(f => String(f.value).trim().replace(/\s*MHz$/i, '').trim().replace(',', '.')).sort().join('|');
        const name = as.name || 'Luftraum';
        const key = groupable ? `${name.trim().toUpperCase()}|${frequencyKey}` : `row:${idx}`;
        const existing = groups.get(key);
        if (existing) {
            existing.count++;
            if (routeOrder < existing.routeOrder) { existing.routeOrder = routeOrder; existing.idx = idx; }
            if (!existing.classes.includes(cls === 2 ? 'C' : 'D')) existing.classes.push(cls === 2 ? 'C' : 'D');
            return;
        }
        const row = { idx, routeOrder, title: name, type: Number(as.type), frequencies: freqs, count: 1, classes: groupable ? [cls === 2 ? 'C' : 'D'] : [],
            meta: `Enroute · ${Number(as.type) === 33 ? 'FIS' : (isCtr ? 'CTR' : 'Luftraum')}` };
        groups.set(key, row);
        rows.push(row);
    });
    return rows.sort((a, b) => a.routeOrder - b.routeOrder || a.idx - b.idx).map(row => Object.assign({}, row, {
        meta: row.classes.length ? `Enroute · ${row.classes.sort().join('/')} · ${row.count === 1 ? '1 Luftraum' : `${row.count} Luftraumsektoren`}` : row.meta
    }));
}

const rowFreqs = freqs => freqs.slice(0, 6).map(f => ({ label: text(f.name || f.label || 'INFO', 40), value: text(f.value, 30) }));

// Frequenz an einem Wegpunkt wie sync.js (getWpFrequencyText): letzter Punkt = Zielplatz, Startpunkt = Startplatz,
// sonst der FIS-Sektor dort.
function waypointFrequency(index, route, airspaces, dep, dest) {
    const last = route.length - 1;
    const airport = index === last ? dest : (index === 0 ? dep : null);
    if (airport && airport.freqs && airport.freqs.length) {
        const primary = airportPrimaryFrequency(airport.freqs) || airport.freqs[0];
        return { label: primary.label, value: primary.value, source: airport.icao };
    }
    const wp = route[index];
    const fis = wp ? regionalFis(airspaces, wp.lat, wp.lon) : null;
    return fis && !fis.approx ? { label: 'FIS', value: String(fis.frequency.value), source: text(fis.airspace.name, 80) } : null;
}

// Funk-Liste der Route (Schema wie das Radio-Menue). aviation: Rohdaten { airspaces, airports, navaids } aus der
// Luftfahrt-Datenbank; die Lufträume werden hier wie im Radio-Menue vorbereitet.
function buildRadioList(input) {
    const options = input || {};
    const route = routePoints(options.route);
    const aviation = options.aviation || {};
    const rawAirports = Array.isArray(aviation.airports) ? aviation.airports : [];
    const byIcao = {};
    rawAirports.forEach(item => {
        const icao = airportIcao(item), point = airportPoint(item);
        if (icao && Number.isFinite(point.lat) && Number.isFinite(point.lon) && !byIcao[icao]) {
            byIcao[icao] = Object.assign({}, item, { icao, name: text(item.name, 60), city: item.city || '', lat: point.lat, lon: point.lon });
        }
    });
    const airportRow = (icao, fallbackName) => {
        const code = text(icao, 8).toUpperCase();
        if (!code) return null;
        const item = byIcao[code];
        return { icao: code, name: text(item ? item.name : fallbackName, 60), freqs: item ? airportFrequencies(item) : [],
            lat: item ? item.lat : null, lon: item ? item.lon : null };
    };
    const depIcao = options.depIcao || (route[0] && route[0].icao);
    const destIcao = options.destIcao || (route.length > 1 && route[route.length - 1].icao);
    const dep = airportRow(depIcao, route[0] && route[0].name);
    const dest = airportRow(destIcao, route.length > 1 ? route[route.length - 1].name : '');
    const prepared = warnings && typeof warnings.prepareAirspaces === 'function' && Array.isArray(aviation.airspaces)
        ? warnings.prepareAirspaces(aviation.airspaces.filter(as => airspaceRouteOrder(as, route) !== null)) : [];
    const enroute = route.length >= 2 ? airspaceRows(prepared, route, byIcao).slice(0, 12)
        .map(row => ({ title: text(row.title, 80), meta: text(row.meta, 80), type: row.type, freqs: rowFreqs(row.frequencies),
            classes: Array.isArray(row.classes) ? row.classes.slice() : [], count: Number(row.count) || 1 })) : [];
    const airports = route.length >= 2 ? Object.keys(byIcao).map(icao => byIcao[icao])
        .filter(a => a.icao !== (dep && dep.icao) && a.icao !== (dest && dest.icao))
        .map(a => ({ icao: a.icao, name: a.name, lat: a.lat, lon: a.lon, freqs: airportFrequencies(a), routeDistNm: distanceToRouteNm(a.lat, a.lon, route) }))
        .filter(a => a.routeDistNm <= 8).sort((a, b) => a.routeDistNm - b.routeDistNm).slice(0, 10)
        .map(a => Object.assign(a, { routeDistNm: Math.round(a.routeDistNm * 10) / 10 })) : [];
    const navaids = route.length >= 2 ? (Array.isArray(aviation.navaids) ? aviation.navaids : [])
        .filter(n => n && n.geometry && n.geometry.coordinates)
        .map(n => {
            const lat = Number(n.geometry.coordinates[1]), lon = Number(n.geometry.coordinates[0]);
            const freq = (n.frequency && n.frequency.value) || n.frequency || (n.frequencies && n.frequencies[0] && n.frequencies[0].value) || '';
            const type = NAVAID_TYPES[n.type] || 'Funkfeuer';
            const kind = tuning && typeof tuning.navaidKind === 'function' ? tuning.navaidKind(type) : 'NAV';
            return { type, ident: text(n.identifier || n.designator, 10), name: text(n.name || n.identifier || 'Funkfeuer', 60), freq: text(freq, 20), kind, lat, lon,
                routeDistNm: distanceToRouteNm(lat, lon, route) };
        })
        .filter(n => n.kind && n.freq && Number.isFinite(n.lat) && Number.isFinite(n.lon) && n.routeDistNm <= 12)
        .sort((a, b) => a.routeDistNm - b.routeDistNm).slice(0, 12)
        .map(n => ({ type: n.type, ident: n.ident, name: n.name, freq: n.freq, kind: n.kind, lat: n.lat, lon: n.lon,
            routeDistNm: Math.round(n.routeDistNm * 10) / 10 })) : [];
    const waypoints = route.map((wp, index) => ({ lat: wp.lat, lon: wp.lon, name: wp.name,
        frequency: waypointFrequency(index, route, prepared, dep, dest) }));
    return { schema: RADIO_LIST_SCHEMA, routeKey: route.map(p => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`).join('|').slice(0, 400),
        generatedAt: Number(options.now) || Date.now(), source: 'tracker', dep, dest, enroute, airports, navaids, waypoints };
}

// Naechste Plaetze (v700) wie das Nearest-Menue (checklists.js ensureNearestTool: 50 NM, nach Entfernung), fuer den
// Pax ohne Hubschrauberlandeplaetze, geschlossene und Wasserflugplaetze. Pisten je Laenge/Belag zusammengefasst.
const AIRPORT_TYPES = { 0: 'Flughafen', 1: 'Segelfluggelaende', 2: 'Flugplatz', 3: 'Internationaler Flughafen', 5: 'Militaerflugplatz',
    6: 'UL-Gelaende', 9: 'Flugplatz', 11: 'Landestreifen', 12: 'Agrarpiste', 13: 'Altiport' };
const SURFACES = { 0: 'Asphalt', 1: 'Beton', 2: 'Gras', 3: 'Sand', 5: 'Asphalt', 12: 'Schotter', 13: 'Erde', 16: 'Asphalt' };
function runwaySummary(runways) {
    const groups = new Map();
    (Array.isArray(runways) ? runways : []).forEach(rwy => {
        const length = rwy && rwy.dimension && rwy.dimension.length;
        const meters = length && Number.isFinite(Number(length.value)) ? Math.round(Number(length.value) * (Number(length.unit) === 1 ? 0.3048 : 1)) : null;
        const surface = SURFACES[rwy && rwy.surface && rwy.surface.mainComposite] || '';
        const key = `${meters}|${surface}`;
        const group = groups.get(key) || { designators: [], meters, surface };
        const designator = text(rwy && rwy.designator, 4);
        if (designator && group.designators.length < 4) group.designators.push(designator);
        groups.set(key, group);
    });
    return [...groups.values()].sort((a, b) => (b.meters || 0) - (a.meters || 0)).slice(0, 3)
        .map(group => ({ designator: group.designators.join('/'), meters: group.meters, surface: group.surface }));
}
function nearestAirports(items, origin, options) {
    const opts = options || {};
    const radiusNm = Number(opts.radiusNm) || 50, limit = Number(opts.limit) || 10;
    const lat = finite(origin && origin.lat), lon = finite(origin && origin.lon);
    if (lat == null || lon == null) return [];
    const seen = new Set();
    return (Array.isArray(items) ? items : []).map(item => {
        const point = airportPoint(item);
        const type = Number(item && item.type);
        if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon) || !AIRPORT_TYPES[type]) return null;
        const icao = airportIcao(item);
        const id = icao || text(item.name, 60);
        if (!id || seen.has(id)) return null;
        seen.add(id);
        const freqs = airportFrequencies(item);
        const primary = airportPrimaryFrequency(freqs);
        return { icao, name: text(item.name, 60), kind: AIRPORT_TYPES[type], lat: point.lat, lon: point.lon,
            distNm: distanceNm(lat, lon, point.lat, point.lon), runways: runwaySummary(item.runways),
            frequency: primary ? { label: primary.label, value: primary.value } : null,
            // Alle Platzfrequenzen fuer die Funk-Liste ohne Route (Freiflug-Passagier, Tracker v716).
            freqs: freqs.slice(0, 6).map(f => ({ label: f.label, value: f.value })) };
    }).filter(apt => apt && apt.distNm <= radiusNm).sort((a, b) => a.distNm - b.distNm).slice(0, limit);
}

// Funkstellen der Lufträume rund um eine Position, fuer die Funk-Liste ohne Route (Tracker v716): Lufträume,
// in denen man ist, zuerst; sonst nach Abstand zum Mittelpunkt. FIS-Sektoren sind gross (bis 60 NM),
// Kontrollzonen, TMZ/RMZ und aehnliche bis 20 NM.
function nearbyAirspaceStations(airspaces, lat, lon, options) {
    const opts = options || {};
    const la = finite(lat), lo = finite(lon);
    if (la == null || lo == null) return [];
    const rows = [], seen = new Set();
    for (const as of Array.isArray(airspaces) ? airspaces : []) {
        if (!as || !as.geometry || !Array.isArray(as.frequencies) || !as.frequencies.length) continue;
        let ring = null;
        if (as.geometry.type === 'Polygon') ring = as.geometry.coordinates[0];
        else if (as.geometry.type === 'MultiPolygon' && as.geometry.coordinates[0]) ring = as.geometry.coordinates[0][0];
        if (!ring || ring.length < 3) continue;
        const inside = insideAirspace(as, la, lo);
        let sumLat = 0, sumLon = 0;
        ring.forEach(c => { sumLon += c[0]; sumLat += c[1]; });
        const dist = inside ? 0 : distanceNm(la, lo, sumLat / ring.length, sumLon / ring.length);
        const fis = as.type === 33;
        if (dist > (fis ? (Number(opts.fisNm) || 60) : (Number(opts.otherNm) || 20))) continue;
        const freqs = as.frequencies.filter(f => f && f.value).slice(0, 3)
            .map(f => ({ label: compactFrequencyLabel(f.name), value: text(f.value, 30), station: text(f.name, 60) }));
        const key = freqs.map(f => f.value).join('|');
        if (!freqs.length || seen.has(key)) continue;
        seen.add(key);
        rows.push({ name: text(displayName(as), 80), fis, inside, distNm: Math.round(dist * 10) / 10, freqs });
    }
    return rows.sort((a, b) => (b.inside - a.inside) || (a.distNm - b.distNm)).slice(0, Number(opts.limit) || 8);
}

return { nearestAirports, nearbyAirspaceStations, runwaySummary, RADIO_LIST_SCHEMA, routeQueryBounds, airspaceRouteOrder, preferredAirspaceFrequency, currentAirspacePriority,
    compactFrequencyLabel, regionalFis, currentFrequency, airportFrequencies, airportPrimaryFrequency, airspaceRows,
    waypointFrequency, buildRadioList, distanceToRouteNm };
});
