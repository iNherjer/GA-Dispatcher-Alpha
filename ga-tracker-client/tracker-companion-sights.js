'use strict';
// Weitere Sicht für „rausschauen“ des Freiflug-Passagiers (User 17.12.2026): Die OpenFreeMap-Kacheln zeigen
// nur Orte, Gipfel, Gewässer, Kirchen, Burgen. Was sonst draußen steht, kommt aus zwei getaggten Quellen:
// - die eigenen Infra- und Hinderniskacheln der Tile-Workbench (Windräder mit Betreiber und Höhe,
//   Industrieareale mit Namen und Ausdehnung, Türme und Masten, Kraftwerke, Steinbrüche),
// - die Wikipedia-Umkreissuche (alles mit Artikel und Koordinaten: Sender, Aussichtstürme, Burgen, Museen).
// Ausgewählt wird über die Typen der Quellen (infra_type, Koordinatentyp), nie über Namen oder Wörter.
// Ergebnis: Liste mit Art, Name, Merkmalen, Richtung und Entfernung; Wikipedia-Funde tragen ihre Kennung.

const zlib = require('zlib');
const landscape = require('../mission-pax-landscape-core.js');

const OBSTACLE_BASE = 'https://inherjer.github.io/GA-Dispatcher-Alpha/obstacles/';
const TILE_DEG = 25 / 60;
const TILE_TTL_MS = 6 * 60 * 60 * 1000;
const TILE_MAX = 12;
const RADIUS_M = 6000;
// Wikipedia weiter (aus 3000 ft sieht man Alcatraz in 5 km); Fernes zählt über die Bedeutung, nicht über die Nähe.
const WIKI_RADIUS_M = 10000;
const BELOW_M = 1800;
const MAX_ITEMS = 10;
const WIND_GROUP_M = 2500;
const USER_AGENT = 'VFR-Multitool-Tracker/1.0 (https://github.com/iNherjer/GA-Dispatcher-Alpha)';
// Infra-Typ -> Art. Nur was man aus der Luft als eigenes Objekt erkennt.
const INFRA_KINDS = Object.freeze({wind: 'wind', industrial: 'industry', quarry: 'quarry', power_station: 'power',
    hydro: 'power', energy_plant: 'power', solar: 'solar', telecom: 'tower'});
// Koordinatentypen der Wikipedia, die eine Fläche meinen (Landkreis, Staat), keinen Punkt draußen.
const AREA_TYPES = /^(adm\d*\w*|country|state|region|continent|ocean)$/; // Inseln (isle) sieht man
const toRad = deg => deg * Math.PI / 180;
function distanceM(a, b) {
    const x = Math.sin(toRad(b.lat - a.lat) / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(toRad(b.lon - a.lon) / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(x)));
}
function bearing(a, b) {
    const y = Math.sin(toRad(b.lon - a.lon)) * Math.cos(toRad(b.lat));
    const x = Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) - Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lon - a.lon));
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
function sideWord(rel) {
    const a = Math.abs(rel);
    if (a <= 30) return 'vorne';
    if (a >= 150) return 'hinten';
    const side = rel > 0 ? 'rechts' : 'links';
    return a < 60 ? `vorne ${side}` : a > 120 ? `hinten ${side}` : side;
}
const nm = m => Math.round(m / 1852 * 10) / 10;

// Infra-Zeile -> Objekt oder null. Bündel („Industrieareal: Sägewerk Streit“) tragen den Namen des
// größten Mitglieds hinter dem festen Präfix der Workbench.
function infraItem(row) {
    const kind = INFRA_KINDS[row.infra_type];
    if (!kind || !Number.isFinite(row.lat) || !Number.isFinite(row.lon)) return null;
    let name = String(row.name || '').trim();
    if (row.osm_kind === 'cluster') name = name.includes(': ') ? name.slice(name.indexOf(': ') + 2) : '';
    if (kind === 'tower' && !/^(tower|mast|communications_tower)$/.test(row.man_made || '')) return null;
    // Kraftwerk nur, was als Anlage oder Generator getaggt ist (Umspannwerke, Schaltanlagen, Wehre nicht).
    if (kind === 'power' && !/^(plant|generator)$/.test(row.power || '')) return null;
    if (/^\d+$/.test(name)) name = ''; // Leitungs- oder Funkmastnummern sind keine Namen
    // Namenlose Flächen ohne Ausdehnung (einzelne Hallen) sind aus der Luft kein eigenes Objekt.
    if (!name && kind !== 'tower' && kind !== 'wind' && row.osm_kind !== 'cluster') return null;
    const merkmale = {};
    if (row.operator) merkmale.betreiber = String(row.operator).slice(0, 60);
    if (Number(row.cluster_radius_nm) > 0) merkmale.ausdehnung_m = Math.round(Number(row.cluster_radius_nm) * 1852 * 2);
    if (kind === 'tower') merkmale.bauart = row.man_made === 'mast' ? 'Mast' : row.man_made === 'communications_tower' ? 'Fernmeldeturm' : 'Turm';
    if (row.plant_source) merkmale.energie = String(row.plant_source);
    return {kind, name, lat: row.lat, lon: row.lon, merkmale, cluster: row.osm_kind === 'cluster', ...(row.osm_id ? {osmId: String(row.osm_id)} : {})};
}

// Windräder in der Nähe zueinander werden eine Gruppe: Anzahl, Betreiber, Höhe (aus den Hinderniskacheln).
function groupWind(items, heights) {
    const groups = [];
    for (const item of items) {
        const height = heights.find(h => distanceM(h, item) <= 60);
        const group = groups.find(g => g.merkmale.betreiber === item.merkmale.betreiber && g.members.some(m => distanceM(m, item) <= WIND_GROUP_M));
        if (group) group.members.push({...item, height});
        else groups.push({...item, members: [{...item, height}]});
    }
    return groups.map(group => {
        const tallest = Math.max(0, ...group.members.map(m => m.height?.hFt || 0));
        const names = group.members.map(m => m.name).filter(Boolean);
        return {kind: 'wind', name: group.members.length === 1 ? names[0] || '' : '', lat: group.lat, lon: group.lon, members: group.members,
            merkmale: {...group.merkmale, anzahl: group.members.length, ...(tallest ? {hoehe_m: Math.round(tallest * 0.3048)} : {}),
                ...(group.members.length > 1 && names.length ? {kennzeichen: names.slice(0, 4).join(', ')} : {})}};
    });
}

function createSights({fetchRemote, placeKnowledge = null, now = Date.now, log = () => {}} = {}) {
    if (typeof fetchRemote !== 'function') throw new TypeError('fetchRemote required');
    const tiles = new Map(); // layer/key -> {at, promise}

    function tile(layer, key) {
        const id = `${layer}/${key}`;
        const hit = tiles.get(id);
        if (hit && now() - hit.at < TILE_TTL_MS) return hit.promise;
        const promise = (async () => {
            const response = await fetchRemote(`${OBSTACLE_BASE}${layer}/${key}.json.gz`, {headers: {'User-Agent': USER_AGENT}});
            if (!response?.ok) throw new Error(`http ${response?.status}`);
            let bytes = Buffer.from(await response.arrayBuffer());
            if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = await new Promise((resolve, reject) => zlib.gunzip(bytes, (error, out) => (error ? reject(error) : resolve(out))));
            const data = JSON.parse(bytes.toString('utf8'));
            // Nur das Nötige behalten.
            // Hindernisse mit Höhe (Windräder, Masten, Türme); Leitungen nicht.
            if (layer === 'core-tiles') return (data.core?.obs || []).filter(o => o.type !== 'powerline' && Number.isFinite(o.lat) && Number(o.hFt) > 0)
                .map(o => ({lat: o.lat, lon: o.lon, hFt: o.hFt}));
            return [...(data.infra?.poi || []), ...(data.infra?.clusters || [])].map(infraItem).filter(Boolean);
        })();
        tiles.set(id, {at: now(), promise});
        promise.catch(() => tiles.delete(id));
        while (tiles.size > TILE_MAX) tiles.delete(tiles.keys().next().value);
        return promise;
    }
    function keysAround(where, radiusM) {
        const dLat = radiusM / 111320, dLon = radiusM / (111320 * Math.max(0.2, Math.cos(toRad(where.lat))));
        const keys = new Set();
        for (const lat of [where.lat - dLat, where.lat + dLat]) for (const lon of [where.lon - dLon, where.lon + dLon]) {
            keys.add(`${Math.floor((lat + 90) / TILE_DEG)}/${Math.floor((lon + 180) / TILE_DEG)}`);
        }
        return [...keys];
    }

    async function infraAround(where, radiusM) {
        const keys = keysAround(where, radiusM);
        const [infra, core] = await Promise.all([
            Promise.allSettled(keys.map(key => tile('infra-tiles', key))),
            Promise.allSettled(keys.map(key => tile('core-tiles', key)))]);
        const ids = new Set();
        const items = infra.flatMap(r => (r.status === 'fulfilled' ? r.value : [])).filter(item => distanceM(where, item) <= radiusM)
            .filter(item => !item.osmId || (!ids.has(item.osmId) && ids.add(item.osmId)));
        const heights = core.flatMap(r => (r.status === 'fulfilled' ? r.value : []));
        // Gleich benannte Bündel derselben Anlage (Industrieareal und Gebäudebereich) nur einmal.
        const unique = items.filter((item, index) => item.kind === 'wind' || !items.slice(0, index).some(other =>
            other.kind === item.kind && distanceM(other, item) <= 300 && (other.name === item.name || !item.name)));
        // Höhe für Türme und Masten aus den Hinderniskacheln: jedes Hindernis nur für den nächsten Turm
        // im Umkreis von 60 m (Brandenkopfturm und Sender stehen 30 m auseinander).
        const towers = unique.filter(item => item.kind === 'tower');
        for (const height of heights) {
            let best = null, bestM = 60;
            for (const item of towers) { const m = distanceM(height, item); if (m <= bestM) { best = item; bestM = m; } }
            if (best && !(best.merkmale.hoehe_m >= Math.round(height.hFt * 0.3048))) best.merkmale = {...best.merkmale, hoehe_m: Math.round(height.hFt * 0.3048)};
        }
        return {items: [...groupWind(unique.filter(i => i.kind === 'wind'), heights), ...unique.filter(i => i.kind !== 'wind')],
            complete: infra.every(r => r.status === 'fulfilled')};
    }

    // {status, items:[{kind, name, lat, lon, distanceNm, side, merkmale, qid?, beschreibung?}]}
    // kinds: null = alles, sonst Set der Arten ('wind','industry','tower','power','quarry','solar','article').
    async function around({lat, lon, heading = 0, direction = null, clock = null, kinds = null, timeoutMs = 3000} = {}) {
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return {status: 'no_position', items: []};
        const where = {lat, lon};
        const started = now();
        const radiusM = direction === 'below' ? BELOW_M : RADIUS_M;
        const wantInfra = !kinds || [...kinds].some(kind => kind !== 'article');
        const timeout = new Promise(resolve => { const timer = setTimeout(() => resolve(null), timeoutMs); timer.unref?.(); });
        const [infra, wiki] = await Promise.all([
            wantInfra ? Promise.race([infraAround(where, radiusM).catch(() => null), timeout]) : null,
            (!kinds || kinds.has('article')) && placeKnowledge?.nearby
                ? Promise.race([placeKnowledge.nearby({lat, lon, radiusM: direction === 'below' ? BELOW_M : WIKI_RADIUS_M, timeoutMs}).catch(() => null), timeout]) : null]);
        const articles = (wiki?.pages || []).filter(page => !AREA_TYPES.test(page.type || '')).map(page => ({kind: 'article', name: page.title,
            lat: page.lat, lon: page.lon, qid: page.qid, beschreibung: page.description || '', type: page.type || '', length: page.length || 0,
            // Bekanntheit aus der Artikellänge: hilft bei „die riesige Kirche“ zwischen Dom und Kapelle.
            merkmale: page.length >= 60000 ? {bekanntheit: 'sehr hoch'} : page.length >= 20000 ? {bekanntheit: 'hoch'} : {}}));
        // Dasselbe Objekt aus beiden Quellen (gleicher Name, unter 400 m) einmal, mit Kennung und Beschreibung.
        const infraItems = (infra?.items || []).filter(item => !kinds || kinds.has(item.kind));
        const merged = articles.filter(article => {
            const twin = infraItems.find(item => item.name && item.name === article.name && distanceM(item, article) <= 400);
            if (twin) Object.assign(twin, {qid: article.qid, beschreibung: article.beschreibung});
            return !twin;
        });
        const all = [...infraItems, ...merged].map(item => {
            const meters = distanceM(where, item);
            const rel = landscape.relative(bearing(where, item), heading);
            return {...item, meters, rel, distanceNm: nm(meters), side: meters < 300 ? 'fast unter uns' : sideWord(rel)};
        // In einer gefragten Richtung nur, was dort liegt (sonst stünde in der Stadt immer das direkt Darunterliegende vorn).
        }).filter(item => direction === 'below' ? item.meters <= BELOW_M : landscape.inSector(item.rel, direction, clock) || (!direction && item.meters < 300));
        // Benanntes zuerst (namenlose Masten und Flächen zählen dreifach so weit weg; Windradgruppen wie benannt).
        // Bei gefragten Arten kommen diese vor den Wikipedia-Funden, die nur auffüllen.
        // Wikipedia-Funde: Bedeutung aus der Artikellänge (Eiffelturm 214k zählt näher als eine Straße mit 3k).
        const prominence = item => (item.kind === 'article' ? Math.min(5, Math.max(0.3, Math.sqrt((item.length || 0) / 10000))) : 1);
        const weight = item => (item.name || item.merkmale.anzahl > 1 ? 1 : 3) * (kinds && item.kind === 'article' && kinds.size > 1 ? 100 : 1) / prominence(item);
        // Ab 800 m zählt die Entfernung voll; darunter ist alles gleich nah (aus der Luft liegt das ohnehin beisammen).
        const score = item => Math.max(item.meters, 800) * weight(item);
        all.sort((a, b) => score(a) - score(b) || a.meters - b.meters);
        // In einer Richtung ist der Ausschnitt kleiner: dort ein paar Einträge mehr.
        const items = all.slice(0, direction ? MAX_ITEMS + 4 : MAX_ITEMS).map(({meters, rel, members, cluster, osmId, length, ...item}) => item);
        const status = infra || wiki ? 'ok' : 'unavailable';
        log(`COMPANION_SIGHTS status=${status} infra=${infra ? infra.items.length : 'none'} wiki=${wiki ? (wiki.pages || []).length : 'none'} items=${items.length} ms=${Math.max(0, now() - started)}`);
        return {status, items};
    }

    return Object.freeze({around});
}

module.exports = {createSights, infraItem, groupWind};
