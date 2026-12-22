'use strict';
// Zielvorrat des Freiflug-Passagiers (Umbauplan Etappe 6, G14a): Ausflugsziele bis 60 NM, im Hintergrund geladen.
// - Sehenswürdigkeiten aus einer Wikidata-Umkreisabfrage (eine Abfrage, ~5 s, ~100 KB CSV). Bedeutung = Zahl der
//   Wikipedia-Sprachversionen. Auswahl nur über feste Wikidata-Klassen (Merkmale), nie über Namen.
//   Die Wikipedia-Umkreissuche taugt dafür nicht: höchstens 10 km Radius (Messung 17.12.2026).
// - Flugplätze aus dem lokalen Katalog (airports.json). Gemischt (Feldtest v732): eine Sehenswürdigkeit, ein Flugplatz
//   (mit Einkehr in der Nähe bevorzugt, Kacheldaten) und ein geplanter Ausflug oder ein weiterer Ort.
// Rangfolge nach Persona (Umbauplan §23.11): Verlauf je Profil (tracker-companion-goal-history), Interessen und
// Abenteuerlust. Ohne Verlauf, ohne Interessen und mit Abenteuerlust 5 zählen nur Bedeutung und Strecke.
// Kein Modellaufruf, kein Dateiscan im Gesprächspfad. Die Liste steht nie im Prompt (G12: ungefragte Ideen).

const SPARQL_URL = 'https://query.wikidata.org/sparql';
const ENTITY_URL = 'https://www.wikidata.org/w/api.php';
const USER_AGENT = 'VFR-Multitool-Tracker/1.0 (https://github.com/iNherjer/GA-Dispatcher-Alpha)';
const RADIUS_NM = 60;
const MIN_NM = 5;
const REFRESH_MOVE_NM = 20;
const REFRESH_AGE_MS = 3 * 60 * 60 * 1000;
const RETRY_MS = 2 * 60 * 1000;
const QUERY_TIMEOUT_MS = 50000;
// Mittelpunkt auf ein Raster gerundet: gleiche Abfragen bedient Wikidata aus dem Zwischenspeicher (Sekundenbruchteil
// statt 3 bis 30 s, Messung 17.12.2026). Nach einem Fehlschlag fragt der nächste Versuch nur 60 NM ab (schneller).
const GRID_DEG = 0.25;
const LABEL_TIMEOUT_MS = 8000;
const MIN_LINKS = 4;
const LABELED = 150;
const WAIT_MS = 2500;
// Gemischter Vorschlag (Feldtest v732): je eine Sehenswürdigkeit, ein Flugplatz (mit Einkehr bevorzugt) und ein
// geplanter Ausflug oder ein weiterer Ort. Einkehr wird an so vielen der besten Plätze geprüft, kurz und parallel.
const DINING_CHECK = 3;
const DINING_WAIT_MS = 2000;

// Wikidata-Klasse -> Art. Nur direkte Klassen (P31); Unterklassen-Pfade sind zu langsam (Abfrage > 60 s).
const CLASSES = Object.freeze({
    Q23413: 'burg', Q17715832: 'burg', Q57821: 'burg',
    Q751876: 'schloss',
    Q23397: 'see', Q131681: 'see',
    Q8502: 'berg', Q54050: 'berg', Q133056: 'pass',
    Q44613: 'kloster', Q160742: 'kloster',
    Q2977: 'kirche', Q16970: 'kirche',
    Q34038: 'wasserfall',
    Q1440300: 'turm', Q11166728: 'turm', Q39715: 'leuchtturm',
    Q23442: 'insel',
    Q12323: 'staudamm',
    Q150784: 'schlucht', Q35509: 'hoehle',
    Q33506: 'museum', Q207694: 'museum', Q756102: 'museum',
    Q839954: 'ausgrabung'
});
const ARTS = Object.freeze([...new Set(Object.values(CLASSES)), 'flugplatz']);
// Hat ein Objekt mehrere Klassen, gewinnt die Bauart vor der Nutzung (Schweriner Schloss ist auch Museum).
const ART_ORDER = Object.freeze(['burg', 'schloss', 'kloster', 'kirche', 'wasserfall', 'see', 'berg', 'pass', 'turm', 'leuchtturm',
    'staudamm', 'schlucht', 'hoehle', 'insel', 'ausgrabung', 'museum']);
const byOrder = (a, b) => ART_ORDER.indexOf(a) - ART_ORDER.indexOf(b);
// Flächen wie ganze Inseln oder Länder sind kein Ausflugsziel (Messung Lake District: „Großbritannien“).
const MAX_AREA_M2 = 2e9;

// Art -> Themen, wie im alten Ausguck (tracker-companion-lookout). Ein Interesse zählt nur, wenn der ganze Eintrag gleich ist.
const TOPICS = Object.freeze({
    burg: ['Burgen', 'Ruinen', 'Geschichte', 'Architektur'],
    schloss: ['Schlösser', 'Geschichte', 'Architektur'],
    kloster: ['Klöster', 'Geschichte', 'Architektur'],
    kirche: ['Kirchen', 'Geschichte', 'Architektur'],
    wasserfall: ['Wasserfälle', 'Natur', 'Landschaft', 'Fotografie'],
    see: ['Seen', 'Natur', 'Landschaft', 'Fotografie'],
    berg: ['Berge', 'Natur', 'Landschaft', 'Fotografie'],
    pass: ['Berge', 'Natur', 'Landschaft', 'Fotografie'],
    turm: ['Türme', 'Technik', 'Architektur'],
    leuchtturm: ['Leuchttürme', 'Technik', 'Architektur'],
    insel: ['Inseln', 'Natur', 'Landschaft', 'Fotografie'],
    staudamm: ['Staudämme', 'Technik'],
    schlucht: ['Schluchten', 'Natur', 'Landschaft', 'Fotografie'],
    hoehle: ['Höhlen', 'Natur'],
    museum: ['Museen', 'Geschichte'],
    ausgrabung: ['Ausgrabungen', 'Archäologie', 'Geschichte'],
    flugplatz: ['Flugplätze', 'Luftfahrt', 'Flugzeugtechnik']
});
// Gewichte im Maß der Bedeutung (log der Sprachversionen, etwa 1,6 bis 5).
const HELD = 10;            // eben vorgeschlagen: hinter alles Frische
const INTEREST_BONUS = 0.6;
const ACCEPTED_BONUS = 0.3;
const ADVENTURE_FAME = 0.5; // volle Abenteuerlust halbiert das Gewicht der Bekanntheit, keine erhöht es um die Hälfte
const ADVENTURE_FAR = 0.8;  // Zuschlag (bzw. Abzug) bei 60 NM

const toRad = deg => deg * Math.PI / 180;
const norm = text => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const topicKey = text => String(text || '').normalize('NFC').trim().toLowerCase();
function distanceNm(a, b) {
    const h = Math.sin(toRad(b.lat - a.lat) / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(toRad(b.lon - a.lon) / 2) ** 2;
    return 3440.065 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}
function bearing(a, b) {
    const y = Math.sin(toRad(b.lon - a.lon)) * Math.cos(toRad(b.lat));
    const x = Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) - Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lon - a.lon));
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
const valid = p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;
// Uhrzeit relativ zum Kurs (12 vorne), ohne Kurs Himmelsrichtung.
const COMPASS = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];
function direction(from, to, hdg) {
    const brg = bearing(from, to);
    if (!Number.isFinite(hdg)) return {himmelsrichtung: COMPASS[Math.round(brg / 45) % 8]};
    const rel = (brg - hdg + 360) % 360;
    return {uhr: Math.round(rel / 30) % 12 || 12, rel};
}

// CSV der Abfrage: item,links,coord,class[,area in m²]. Ein Objekt kann mehrere Klassen haben.
function parseCsv(text) {
    const items = new Map();
    for (const line of String(text || '').split(/\r?\n/).slice(1)) {
        const m = /^https?:\/\/www\.wikidata\.org\/entity\/(Q\d+),(\d+),"?Point\(([-\d.eE]+) ([-\d.eE]+)\)"?,https?:\/\/www\.wikidata\.org\/entity\/(Q\d+),?([-\d.eE]*)$/.exec(line.trim());
        if (!m) continue;
        const [, qid, links, lon, lat, cls, area] = m;
        if (area && Number(area) > MAX_AREA_M2) { items.set(qid, {qid, drop: true}); continue; }
        const art = CLASSES[cls];
        if (!art) continue;
        const point = {lat: Number(lat), lon: Number(lon)};
        if (!valid(point)) continue;
        const known = items.get(qid);
        if (known) { if (!known.drop && !known.arts.includes(art)) known.arts.push(art); continue; }
        items.set(qid, {qid, links: Number(links), ...point, arts: [art]});
    }
    return [...items.values()].filter(item => !item.drop).map(item => ({...item, arts: item.arts.sort(byOrder)}));
}

function query(center, radiusKm) {
    const classes = Object.keys(CLASSES).map(q => 'wd:' + q).join(', ');
    return `SELECT ?item ?links ?coord ?class ?area WHERE {
  SERVICE wikibase:around { ?item wdt:P625 ?coord . bd:serviceParam wikibase:center "Point(${center.lon.toFixed(4)} ${center.lat.toFixed(4)})"^^geo:wktLiteral . bd:serviceParam wikibase:radius "${radiusKm}" . }
  ?item wikibase:sitelinks ?links . FILTER(?links >= ${MIN_LINKS})
  ?item wdt:P31 ?class . FILTER(?class IN (${classes}))
  OPTIONAL { ?item p:P2046/psn:P2046/wikibase:quantityAmount ?area . }
}`;
}

async function timed(fetchRemote, url, init, ms) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try { return await fetchRemote(url, {...init, signal: controller.signal}); }
    finally { clearTimeout(timer); }
}

/**
 * fetchRemote: fetch-artig. airports(): Promise<index mit nearby(center, radiusM)> oder null.
 * history: Verlauf der Vorschläge je Profil (tracker-companion-goal-history) oder null.
 */
function createGoalStore({fetchRemote, airports = null, history = null, now = Date.now, log = () => {}, language = 'de'} = {}) {
    let data = null;      // {center, at, items:[{qid, name, links, lat, lon, arts}]}
    let loading = null;   // Promise
    let failedAt = -Infinity, failures = 0;
    let offered = new Map(); // id -> Ziel (für ziel_setzen), Nummern z1, z2 … je Flug
    let offeredId = 0;
    const said = new Set(); // in diesem Flug schon vorgeschlagene Kennungen (Abwechslung)
    let topics = new Set(), adventure = 0; // Persona: Interessen und Abenteuerlust (-1 bis 1, 0 = Mittelwert)
    const keyOf = goal => goal.qid || goal.icao;
    // Geplante Ausflüge haben keinen Verlauf über den Flug hinaus.
    const heldOf = goal => said.has(keyOf(goal)) ? 1 : goal.art === 'ausflug' ? 0 : history?.held(keyOf(goal)) || 0;

    function setProfile(profile) {
        topics = new Set((Array.isArray(profile?.interests) ? profile.interests : []).map(topicKey));
        const level = profile?.traits?.adventure;
        adventure = Number.isFinite(level) ? Math.min(1, Math.max(-1, (level - 5) / 5)) : 0;
        history?.setProfile(profile);
    }

    function stale(position) {
        if (!data) return true;
        // Der kleinere Notfall-Umkreis trägt nur kurz: nach halber Strecke neu laden.
        const move = data.radiusNm > RADIUS_NM + 1 ? REFRESH_MOVE_NM : REFRESH_MOVE_NM / 2;
        return distanceNm(data.center, position) > move + GRID_DEG * 30 || now() - data.at > REFRESH_AGE_MS;
    }

    async function labels(qids) {
        const names = new Map();
        for (let i = 0; i < qids.length; i += 50) {
            const params = new URLSearchParams({action: 'wbgetentities', ids: qids.slice(i, i + 50).join('|'), props: 'labels',
                languages: [language, 'en', 'fr', 'it', 'nl'].filter((v, k, all) => all.indexOf(v) === k).join('|'), format: 'json'});
            const response = await timed(fetchRemote, `${ENTITY_URL}?${params}`, {headers: {'User-Agent': USER_AGENT}}, LABEL_TIMEOUT_MS);
            if (!response?.ok) throw new Error('labels_' + (response?.status || 'failed'));
            const body = await response.json();
            for (const [qid, entity] of Object.entries(body?.entities || {})) {
                const all = entity?.labels || {};
                const pick = all[language] || all.en || Object.values(all)[0];
                if (pick?.value) names.set(qid, String(pick.value).slice(0, 80));
            }
        }
        return names;
    }

    async function load(position) {
        const started = now();
        const center = {lat: Math.round(position.lat / GRID_DEG) * GRID_DEG, lon: Math.round(position.lon / GRID_DEG) * GRID_DEG};
        const radiusKm = Math.round((failures ? RADIUS_NM : RADIUS_NM + REFRESH_MOVE_NM) * 1.852);
        const response = await timed(fetchRemote, `${SPARQL_URL}?${new URLSearchParams({query: query(center, radiusKm)})}`,
            {headers: {Accept: 'text/csv', 'User-Agent': USER_AGENT}}, QUERY_TIMEOUT_MS);
        if (!response?.ok) throw new Error('query_' + (response?.status || 'failed'));
        const all = parseCsv(await response.text()).sort((a, b) => b.links - a.links);
        const top = all.slice(0, LABELED);
        const names = await labels(top.map(item => item.qid));
        const items = top.filter(item => names.has(item.qid)).map(item => ({...item, name: names.get(item.qid)}));
        data = {center, at: now(), items, radiusNm: radiusKm / 1.852};
        failures = 0;
        log(`COMPANION_GOALS loaded items=${items.length} raw=${all.length} radius_km=${radiusKm} ms=${Math.max(0, now() - started)}`);
    }

    // Hintergrund: nie im Gesprächspfad gestartet und abgewartet, außer kurz in suggest().
    function refresh(position) {
        if (!valid(position) || typeof fetchRemote !== 'function') return null;
        if (loading) return loading;
        if (!stale(position) || now() - failedAt < RETRY_MS) return null;
        loading = load(position).catch(error => {
            failedAt = now();
            failures++;
            log(`COMPANION_GOALS failed error=${String(error?.message || error).replace(/\s+/g, '_').slice(0, 60)}`);
        }).finally(() => { loading = null; });
        return loading;
    }

    function observe(input) {
        if (input && valid(input)) refresh(input);
    }

    function view(goal, from, hdg) {
        const nm = distanceNm(from, goal);
        const {rel, ...where} = direction(from, goal, hdg);
        return {nummer: goal.id, name: goal.name, art: goal.art, entfernung_nm: Math.round(nm), ...where, ...(goal.icao ? {kennung: goal.icao} : {}), ...(goal.qid ? {kennung_wikidata: goal.qid} : {}),
            ...(goal.einkehr ? {einkehr: goal.einkehr} : {})};
    }

    function remember(goal) {
        const existing = [...offered.values()].find(row => (goal.qid && row.qid === goal.qid) || (goal.icao && row.icao === goal.icao));
        if (existing) return existing;
        const row = {...goal, id: `z${++offeredId}`};
        offered.set(row.id, row);
        while (offered.size > 30) offered.delete(offered.keys().next().value);
        return row;
    }

    // Richtung des Wunsches: voraus/links/rechts/hinten relativ zum Kurs; egal = alle.
    function inDirection(rel, wish) {
        if (!Number.isFinite(rel) || !wish || wish === 'egal') return true;
        if (wish === 'voraus') return rel <= 60 || rel >= 300;
        if (wish === 'rechts') return rel >= 30 && rel <= 150;
        if (wish === 'links') return rel >= 210 && rel <= 330;
        if (wish === 'hinten') return rel >= 120 && rel <= 240;
        return true;
    }

    async function airportGoals(from) {
        if (typeof airports !== 'function') return [];
        let index = null;
        try { index = await airports(); } catch { index = null; }
        if (!index?.nearby) return [];
        return index.nearby(from, RADIUS_NM * 1852)
            // Kein PPR/privat, keine internationalen und militärischen Plätze (OpenAIP-Typ 3 und 5).
            .filter(row => ['ga', 'traffic'].includes(row.category) && !row.limited && ![3, 5].includes(row.aipType))
            // Plätze mit ICAO-Kennung zuerst (sonst kamen UL-, Paramotor- und Fallschirmgelände, Messung 17.12.2026).
            .map(row => ({icao: row.code, name: row.label, lat: row.lat, lon: row.lon, art: 'flugplatz', links: /^[A-Z]{4}$/.test(row.code) ? 1 : 0}));
    }

    /**
     * Höchstens limit Ziele. art: eine aus ARTS (nur diese Art) oder leer (gemischt: eine Sehenswürdigkeit, ein
     * Flugplatz, ein geplanter Ausflug oder ein weiterer Ort). planned: geplante Ausflüge [{icao, name, lat, lon}];
     * dining: Einkehrquelle ({near(place)}) für den Flugplatz im gemischten Vorschlag.
     * Liefert {ziele:[…]} oder {status:'lädt'|'leer'|'keine_position'}.
     */
    async function suggest(position, {art = '', richtung = '', limit = 3, waitMs = WAIT_MS, planned = [], dining = null} = {}) {
        if (!valid(position)) return {status: 'keine_position'};
        const from = {lat: position.lat, lon: position.lon};
        const hdg = Number.isFinite(position.hdg) ? position.hdg : null;
        const wanted = ARTS.includes(art) ? art : '';
        const sights = async () => {
            const pendingLoad = refresh(from) || loading;
            if (!data && pendingLoad) await Promise.race([pendingLoad, new Promise(resolve => setTimeout(resolve, waitMs))]);
            if (!data) return null;
            return data.items.map(item => ({...item, art: wanted && item.arts.includes(wanted) ? wanted : item.arts[0]}))
                .filter(item => !wanted || item.arts.includes(wanted));
        };
        await history?.ready();
        const likedArts = history?.acceptedArts() || new Set();
        // Bedeutung zählt, weite Strecke kostet etwas, schon Gesagtes rückt nach hinten. Persona verschiebt nur Gewichte.
        const rank = pool => {
            const scored = [];
            for (const goal of pool) {
                const nm = distanceNm(from, goal);
                if (nm < MIN_NM || nm > RADIUS_NM) continue;
                const d = direction(from, goal, hdg);
                if (!inDirection(d.rel, richtung)) continue;
                const planned = goal.art === 'ausflug';
                const lust = planned ? 0 : adventure;
                const fame = goal.art === 'flugplatz' ? 1 + 2 * goal.links : planned ? 1 : Math.log(1 + goal.links);
                const persona = planned ? 0 : lust * ADVENTURE_FAR * nm / RADIUS_NM
                    + (TOPICS[goal.art]?.some(topic => topics.has(topicKey(topic))) ? INTEREST_BONUS : 0)
                    + (likedArts.has(goal.art) ? ACCEPTED_BONUS : 0);
                const score = fame * (1 - ADVENTURE_FAME * lust) * (nm > 40 ? 0.8 + 0.2 * lust : 1)
                    - HELD * heldOf(goal) - (goal.art === 'flugplatz' ? nm / 100 : 0) + persona;
                scored.push({goal, score});
            }
            return scored.sort((a, b) => b.score - a.score).map(row => row.goal);
        };
        let picked = [];
        if (wanted === 'flugplatz') picked = rank(await airportGoals(from)).slice(0, limit);
        else if (wanted) {
            const pool = await sights();
            if (!pool) return {status: loading ? 'lädt' : 'nicht_verfügbar'};
            picked = rank(pool).slice(0, limit);
        } else {
            const [pool, fields] = await Promise.all([sights(), airportGoals(from)]);
            const sightList = rank(pool || []);
            const fieldList = rank(fields);
            const trips = rank((Array.isArray(planned) ? planned : []).filter(row => row && typeof row.icao === 'string'
                && Number.isFinite(row.lat) && Number.isFinite(row.lon)).map(row => ({icao: row.icao, name: row.name || row.icao, lat: row.lat, lon: row.lon, art: 'ausflug', links: 0})));
            if (!pool && !fieldList.length && !trips.length) return {status: loading ? 'lädt' : 'nicht_verfügbar'};
            const field = await withDining(fieldList, dining);
            const sight = sightList[0] || null;
            const third = trips.find(row => row.icao !== field?.icao)
                || sightList.find(row => row !== sight && row.art !== sight?.art)
                || fieldList.find(row => row !== field && row.icao !== field?.icao) || null;
            picked = [sight, field, third].filter(Boolean).slice(0, limit);
        }
        if (!picked.length) return {status: 'leer'};
        for (const goal of picked) said.add(keyOf(goal));
        history?.offered(picked.filter(goal => goal.art !== 'ausflug').map(goal => ({key: keyOf(goal), art: goal.art})));
        // Einkehr gilt für diesen Vorschlag; ein schon gemerkter Platz bekommt sie hier mit.
        return {ziele: picked.map(goal => view({...remember(goal), ...(goal.einkehr ? {einkehr: goal.einkehr} : {})}, from, hdg))};
    }

    // Unter den besten Plätzen den ersten mit Einkehr in der Nähe nehmen; ohne Antwort in kurzer Zeit den besten.
    async function withDining(list, dining) {
        if (!list.length) return null;
        if (typeof dining?.near !== 'function') return list[0];
        // Einkehr holt keinen zurückgestellten Platz vor einen frischen.
        const fresh = list.filter(goal => !heldOf(goal));
        const candidates = (fresh.length ? fresh : list).slice(0, DINING_CHECK);
        const timeout = new Promise(resolve => { const timer = setTimeout(() => resolve(null), DINING_WAIT_MS); timer.unref?.(); });
        const results = await Promise.all(candidates.map(goal => Promise.race([
            Promise.resolve().then(() => dining.near({name: goal.name, lat: goal.lat, lon: goal.lon})).catch(() => null), timeout])));
        const index = results.findIndex(found => found?.status === 'ok' && found.list?.length);
        log(`COMPANION_TOOL goals_mix dining_checked=${candidates.length} dining_hit=${index >= 0 ? index + 1 : 0}`);
        if (index < 0) return list[0];
        const near = results[index].list[0];
        return {...candidates[index], einkehr: `${near.name} (${near.art}, ${near.entfernung_m} m)`};
    }

    // Namen der zuletzt angebotenen Ziele, neueste zuerst (Schreibhilfe der Spracherkennung).
    function offeredNames() { return [...offered.values()].reverse().map(row => row.name); }
    function get(id) { return offered.get(String(id || '').trim()) || null; }
    // Ein eben vorgeschlagenes Ziel, mit genau seinem Namen genannt (Live-Probe 17.12.2026: „das erste“ kam als Name).
    // Gleichheit des ganzen Namens, kein Wortvergleich.
    function offeredNamed(name) {
        const key = norm(name);
        if (!key) return null;
        const hits = [...offered.values()].filter(row => norm(row.name) === key);
        return hits.length === 1 ? hits[0] : null;
    }

    // Der Pilot hat ein Ziel angenommen: zählt nur, wenn es in diesem Flug ein Vorschlag war (kein geplanter Ausflug).
    function accepted(goal) {
        const key = goal && keyOf(goal);
        if (key && [...offered.values()].some(row => keyOf(row) === key && row.art !== 'ausflug')) history?.accepted(key);
    }

    function reset() {
        offered = new Map();
        offeredId = 0;
        said.clear();
    }

    return {observe, refresh, suggest, get, offeredNamed, offeredNames, accepted, setProfile, reset, ready: () => !!data};
}

module.exports = {createGoalStore, parseCsv, ARTS, TOPICS, CLASSES, distanceNm, bearing, RADIUS_NM};
