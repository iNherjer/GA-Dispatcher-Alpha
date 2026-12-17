'use strict';
// Sucher für Bodenziele eines geplanten Ausflugs (Umbauplan §22): sucht im Hintergrund am Zielplatz, was man dort
// unternehmen könnte (Mundenhof, Münster, Burgruine …). Quelle ist eine Wikidata-Umkreisabfrage (8 km) mit festen Klassen.
// Bedeutung = Zahl der Wikipedia-Sprachversionen. OpenFreeMap-POI taugen dafür nicht: jedes Tiergehege ist eine
// eigene „attraction“, ohne Bedeutungsmaß (Messung Freiburg 17.12.2026). Kein Modellabruf, keine Namenslisten.

const {distanceNm} = require('./tracker-companion-goals');
const SPARQL_URL = 'https://query.wikidata.org/sparql';
const USER_AGENT = 'VFR-Multitool-Tracker/1.0 (https://github.com/iNherjer/GA-Dispatcher-Alpha)';
const RADIUS_KM = 8;
const MIN_LINKS = 2;
const TIMEOUT_MS = 30000;
const CACHE_MAX = 8;

// Wikidata-Klasse (P31) -> gesprochene Art. Orte zum Hingehen am Boden, keine Ortsteile, Gemeinden oder Gebäude allgemein.
const CLASSES = Object.freeze({
    Q43501: 'Zoo', Q1631231: 'Tierpark', Q2088017: 'Wildpark', Q194195: 'Freizeitpark', Q2416723: 'Freizeitpark',
    Q22698: 'Park', Q167346: 'Botanischer Garten', Q676050: 'Altstadt',
    Q33506: 'Museum', Q207694: 'Kunstmuseum', Q3329412: 'Museum', Q588140: 'Museum', Q2772772: 'Museum',
    Q2977: 'Kathedrale', Q16970: 'Kirche', Q44613: 'Kloster',
    Q23413: 'Burg', Q109607: 'Ruine', Q17715832: 'Burgruine', Q751876: 'Schloss', Q82117: 'Stadttor',
    Q1440300: 'Aussichtsturm', Q11166728: 'Aussichtsturm', Q8502: 'Berg', Q23397: 'See', Q34038: 'Wasserfall',
    Q1076486: 'Sportstätte', Q24354: 'Theater', Q1060829: 'Konzerthaus', Q57660343: 'Bad', Q200023: 'Therme'
});
// Hat ein Objekt mehrere Klassen, gewinnt die erste dieser Liste (Mundenhof ist Park und Ortsteil).
const ORDER = Object.values(CLASSES);

function query(center) {
    const classes = Object.keys(CLASSES).map(q => 'wd:' + q).join(', ');
    return `SELECT ?item ?itemLabel ?links ?coord ?class WHERE {
  SERVICE wikibase:around { ?item wdt:P625 ?coord . bd:serviceParam wikibase:center "Point(${center.lon.toFixed(4)} ${center.lat.toFixed(4)})"^^geo:wktLiteral . bd:serviceParam wikibase:radius "${RADIUS_KM}" . }
  ?item wikibase:sitelinks ?links . FILTER(?links >= ${MIN_LINKS})
  ?item wdt:P31 ?class . FILTER(?class IN (${classes}))
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de,en". }
}`;
}

// JSON-Ergebnis -> [{qid, name, art, links, lat, lon, distanceKm}], bedeutendste zuerst.
function parse(json, center) {
    const items = new Map();
    for (const row of json?.results?.bindings || []) {
        const qid = /Q\d+$/.exec(row.item?.value || '')?.[0];
        const art = CLASSES[/Q\d+$/.exec(row.class?.value || '')?.[0]];
        const point = /Point\(([-\d.eE]+) ([-\d.eE]+)\)/.exec(row.coord?.value || '');
        const name = String(row.itemLabel?.value || '').trim();
        if (!qid || !art || !point || !name || /^Q\d+$/.test(name) || name.length > 60) continue;
        const known = items.get(qid);
        if (known) { if (ORDER.indexOf(art) < ORDER.indexOf(known.art)) known.art = art; continue; }
        const at = {lat: Number(point[2]), lon: Number(point[1])};
        if (!Number.isFinite(at.lat) || !Number.isFinite(at.lon)) continue;
        items.set(qid, {qid, name, art, links: Number(row.links?.value) || 0, ...at,
            distanceKm: Math.round(distanceNm(center, at) * 1.852 * 10) / 10});
    }
    return [...items.values()].sort((a, b) => b.links - a.links || a.distanceKm - b.distanceKm);
}

// Vorschlag: bedeutendster Ort, der noch nicht im Plan steht und noch nicht angeboten wurde.
function pick(list, {taken = [], offered = []} = {}) {
    const fold = s => String(s || '').toLocaleLowerCase('de').trim();
    const used = new Set([...taken, ...offered].map(fold));
    return list.find(item => !used.has(fold(item.name)) && !used.has(item.qid)) || null;
}

function createTripScout({fetchRemote = globalThis.fetch, now = Date.now, log = () => {}} = {}) {
    const cache = new Map(); // code -> promise
    const report = line => { try { log(line); } catch { /* Diagnose darf nichts stören. */ } };
    function around(code, center) {
        if (!code || !Number.isFinite(center?.lat) || !Number.isFinite(center?.lon)) return Promise.resolve([]);
        if (cache.has(code)) return cache.get(code);
        const started = now();
        const promise = (async () => {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
            try {
                const response = await fetchRemote(`${SPARQL_URL}?format=json&query=${encodeURIComponent(query(center))}`,
                    {headers: {Accept: 'application/sparql-results+json', 'User-Agent': USER_AGENT}, signal: controller.signal});
                if (!response?.ok) throw Error(`http_${response?.status}`);
                const list = parse(await response.json(), center);
                report(`COMPANION_TRIP_SCOUT loaded field=${code} items=${list.length} ms=${now() - started}`);
                return list;
            } finally { clearTimeout(timer); }
        })().catch(error => {
            cache.delete(code);
            report(`COMPANION_TRIP_SCOUT failed field=${code} error=${String(error?.message || error).slice(0, 40)}`);
            return [];
        });
        cache.set(code, promise);
        while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
        return promise;
    }
    return {around};
}

module.exports = {createTripScout, parse, pick, query, CLASSES, RADIUS_KM};
