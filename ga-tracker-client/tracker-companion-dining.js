'use strict';
// Einkehr in der Nähe eines Ortes (Feldtest v725, 17.12.2026: „Kann man in Winzeln-Schramberg was essen?“).
// Quelle: OpenFreeMap-Kacheln z14, Schicht poi (dieselbe Quelle wie der Umgebungsspeicher), um einen genannten Punkt,
// nicht ums Flugzeug. Wikipedia und Wikidata führen Platzgaststätten praktisch nie (geprüft: Artikel Flugplatz
// Winzeln-Schramberg hat keinen Satz dazu, die Kachel führt die „Fliegerklause Ristorante-Pizzeria“).
// Nur Klassen aus den Kacheldaten, keine Namens- oder Wortregeln.

const { decodeTile, tileFor } = require('./tracker-vector-tile');

const TILEJSON_URL = 'https://tiles.openfreemap.org/planet';
const TEMPLATE_TTL_MS = 6 * 60 * 60 * 1000;
const ZOOM = 14;
const RADIUS_M = 1500;
const TILE_TIMEOUT_MS = 6000;
const CACHE_MAX = 12, CACHE_TTL_MS = 60 * 60 * 1000;
// Kachelklassen (OpenMapTiles poi.class) → gesprochene Art.
const KINDS = Object.freeze({restaurant: 'Restaurant', fast_food: 'Imbiss', cafe: 'Café', beer: 'Biergarten oder Kneipe',
    bar: 'Bar', ice_cream: 'Eisdiele', bakery: 'Bäckerei'});
const SUBCLASS = Object.freeze({biergarten: 'Biergarten', pub: 'Kneipe'});

function distanceM(a, b) {
    const r = 6371000, rad = d => d * Math.PI / 180;
    const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
    return 2 * r * Math.asin(Math.sqrt(h));
}
function tilesAround(center, radiusM) {
    const dLat = radiusM / 111320, dLon = radiusM / (111320 * Math.max(0.2, Math.cos(center.lat * Math.PI / 180)));
    const a = tileFor(center.lat + dLat, center.lon - dLon, ZOOM), b = tileFor(center.lat - dLat, center.lon + dLon, ZOOM);
    const list = [];
    for (let x = a.x; x <= b.x; x++) for (let y = a.y; y <= b.y; y++) list.push({x, y});
    return list;
}

// features: decodeTile-Ergebnis (Schicht poi). Ergebnis: Einkehr im Radius, nächste zuerst, ohne Dubletten.
function pickDining(features, center, {radiusM = RADIUS_M, limit = 6} = {}) {
    const out = [];
    for (const f of features) {
        const p = f.props || {};
        const art = SUBCLASS[p.subclass] || KINDS[p.class];
        const name = typeof p.name_de === 'string' && p.name_de.trim() ? p.name_de.trim() : typeof p.name === 'string' ? p.name.trim() : '';
        const at = f.parts?.[0]?.[0];
        if (!art || !name || !at) continue;
        const meters = distanceM(center, at);
        if (meters > radiusM || out.some(row => row.name === name)) continue;
        out.push({name, art, entfernung_m: Math.round(meters / 50) * 50, lat: at.lat, lon: at.lon});
    }
    return out.sort((a, b) => a.entfernung_m - b.entfernung_m).slice(0, limit);
}

function createDining({fetchRemote = globalThis.fetch, now = Date.now, log = () => {}} = {}) {
    let template = null, templateAt = 0;
    const cache = new Map(); // "lat,lon" -> {at, promise}
    const report = line => { try { log(line); } catch { /* Diagnose darf nichts stören. */ } };

    async function getJson(url) {
        const response = await fetchRemote(url, {signal: AbortSignal.timeout(TILE_TIMEOUT_MS)});
        if (!response?.ok) throw Error(`http_${response?.status}`);
        return response.json();
    }
    async function tileTemplate() {
        if (template && now() - templateAt < TEMPLATE_TTL_MS) return template;
        const json = await getJson(TILEJSON_URL);
        const url = Array.isArray(json?.tiles) ? json.tiles[0] : '';
        if (!/^https:\/\/tiles\.openfreemap\.org\/.+\{z\}\/\{x\}\/\{y\}/.test(url)) throw Error('tilejson');
        template = url; templateAt = now();
        return template;
    }
    async function load(center) {
        const started = now();
        const url = await tileTemplate();
        const features = [];
        const results = await Promise.allSettled(tilesAround(center, RADIUS_M).map(async ({x, y}) => {
            const response = await fetchRemote(url.replace('{z}', ZOOM).replace('{x}', x).replace('{y}', y), {signal: AbortSignal.timeout(TILE_TIMEOUT_MS)});
            if (!response?.ok) throw Error(`http_${response?.status}`);
            for (const f of decodeTile(Buffer.from(await response.arrayBuffer()), ZOOM, x, y, ['poi'])) features.push(f);
        }));
        const failed = results.filter(r => r.status === 'rejected').length;
        if (failed === results.length) throw Error('tiles');
        const list = pickDining(features, center);
        report(`COMPANION_DINING loaded items=${list.length} tiles=${results.length} failed=${failed} ms=${now() - started}`);
        return list;
    }
    function near(center) {
        if (!Number.isFinite(center?.lat) || !Number.isFinite(center?.lon)) return Promise.resolve({status: 'keine_position'});
        const key = `${center.lat.toFixed(3)},${center.lon.toFixed(3)}`;
        const hit = cache.get(key);
        if (hit && now() - hit.at < CACHE_TTL_MS) return hit.promise;
        const promise = load(center).then(list => ({status: list.length ? 'ok' : 'leer', list}), error => {
            cache.delete(key);
            report(`COMPANION_DINING failed error=${String(error?.message || error).slice(0, 40)}`);
            return {status: 'fehler'};
        });
        cache.set(key, {at: now(), promise});
        while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
        return promise;
    }
    return {near};
}

module.exports = {createDining, pickDining, KINDS, RADIUS_M};
