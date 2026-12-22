'use strict';
// Ortswissen und Sicht des Freiflug-Passagiers (Werkzeugkasten, Umbauplan §12/§15/§19/§20.1/§23.4):
// - rausschauen (read): Umgebungsspeicher (Kartenkacheln) plus weitere Sicht (tracker-companion-sights); jedes
//   gezeigte Objekt bekommt eine Nummer o1 … für nachschlagen.
// - nachschlagen (read): Wikipedia/Wikidata über tracker-place-knowledge, gemerkt unter allen Kennungen.
// - einkehr_suchen (read): OpenFreeMap-Einkehr (tracker-companion-dining) an einem Objekt, Ort, Ziel oder hier.
// - locate(): Ort für Erinnerungen und Ziele (Flugplätze der Nearest-Liste, dann Wikipedia mit Koordinaten).

const landscape = require('../mission-pax-landscape-core.js');
const {languageForIcao, norm: placeNorm} = require('./tracker-place-knowledge');
const {createSights} = require('./tracker-companion-sights');
const {S, finite, clean, KIND_WORDS, KIND_NAMES, KIND_LIST} = require('./tracker-companion-tool-base');

const GROUND_VIEW_NM = 2;
const DIRECTIONS = {vorne: 'ahead', links: 'left', rechts: 'right', hinten: 'behind', unten: 'below'};
// Weitere Sicht (tracker-companion-sights): Art -> Wort für Maren; Wikipedia-Funde nach Koordinatentyp.
const SIGHT_NAMES = {wind: 'windräder', industry: 'industrie', power: 'kraftwerk', quarry: 'steinbruch', solar: 'solarpark'};
const ARTICLE_NAMES = {city: 'ort', mountain: 'berg', river: 'fluss', waterbody: 'see'};
// Arten, zu denen Nachschlagen lohnt (Straßen, Brücken, Türme meist nicht).
const KNOWLEDGE_KINDS = new Set(['place', 'castle', 'church', 'mountain', 'lake', 'river']);
const SEEN_TTL_MS = 30 * 60 * 1000;
const SEEN_MAX = 20;
// Ein nur ähnlich benannter Artikel gilt für ein gesehenes Objekt nur, wenn er so nah an ihm liegt.
const SEEN_NEAR_KM = 2;
// Nachgeschlagenes bleibt für Rückfragen im Flug griffbereit, auch wenn das Flugzeug weiterfliegt.
const LOOKED_MAX = 12;
const LOOKUP_MS = 4000;
const PROMPT_SEEN = 8, PROMPT_LOOKED = 3;
// Verweise im Steckbrief: „Name (Q123)“.
const REF = /([^;]+?) \((Q\d+)\)/g;
// Englischer Text wird von Maren auf Deutsch erzählt; die Quelle sagt ihr, woher er stammt.
const LANGUAGE_NAMES = {en: 'englische', es: 'spanische', fr: 'französische', it: 'italienische', pt: 'portugiesische', nl: 'niederländische'};
const source = found => (found.language && found.language !== 'de' ? `${LANGUAGE_NAMES[found.language] || found.language + '-'} Wikipedia` : 'Wikipedia');

const TOOLS = [
    {name: 'rausschauen', kind: 'read', description: 'Schaut nach draußen und gleicht mit Karte und Wikipedia ab, was in einer Richtung liegt: Orte, Seen, Flüsse, Burgen, Kirchen, Berge, Türme, Masten, Windräder, Industrie, Kraftwerke, Flugplätze. Jedes Objekt hat eine Nummer; steht etwas nicht in der Liste, siehst du es nicht sicher.',
        parameters: S({
            richtung: {type: 'string', enum: Object.keys(DIRECTIONS).concat('rundum'), description: 'Blickrichtung vom Flugzeug aus'},
            uhr: {type: 'integer', description: 'Richtung als Uhrzeit, 12 ist vorne, 3 rechts'},
            arten: {type: 'array', items: {type: 'string', enum: KIND_LIST}, description: 'Nur diese Arten suchen, leer für alles'}
        })},
    {name: 'nachschlagen', kind: 'read', description: 'Schlägt bei Wikipedia und Wikidata nach: Kurzfassung, Steckbrief mit Zahlen und Personen, Liste der Abschnitte. Mit abschnitt kommt dessen Text. Für Rückfragen dasselbe Ziel wieder nehmen. Erzähl daraus, was zur Frage passt; steht es nicht drin, sag das.',
        parameters: S({ziel: {type: 'string', description: 'Nummer eines Objekts aus rausschauen (o3) oder Kennung aus einem Steckbrief (Q98778); sonst der Name'},
            art: {type: 'string', enum: KIND_LIST, description: 'Art, nur bei einem Namen'},
            abschnitt: {type: 'string', description: 'Ein Abschnitt aus der Liste abschnitte, genau so geschrieben'}}, ['ziel'])},
    {name: 'einkehr_suchen', kind: 'read', description: 'Sucht in den Kartendaten, wo man an einem Ort oder Flugplatz essen oder einkehren kann (Restaurant, Café, Biergarten, Imbiss). Ohne Angaben: am markierten Ziel, sonst hier.',
        parameters: S({nummer: {type: 'string', description: 'Nummer eines gesehenen Objekts (o3) oder Ziels (z2)'},
            ort: {type: 'string', description: 'Sonst der genannte Ort oder Flugplatz (Name oder Kennung)'},
            art: {type: 'string', enum: KIND_LIST, description: 'Art, falls bekannt'}})}
];

/**
 * sample: createFlightSample; surroundings: createSurroundingsLease; radioList(): Funkliste (Landessprache, Flugplätze);
 * placeKnowledge: tracker-place-knowledge (ohne sie kein nachschlagen); fetchRemote: für Sicht und Einkehr;
 * dining: Einkehrquelle (sonst aus fetchRemote); resolveGoal(args), currentGoal(): Ziel und Navigation (einkehr_suchen).
 */
function createPlaceTools({sample, surroundings, radioList = () => null, placeKnowledge = null, fetchRemote = null, dining = null,
    resolveGoal = async () => null, currentGoal = () => null, now = Date.now, log = () => {}} = {}) {
    const sights = placeKnowledge && typeof fetchRemote === 'function' ? createSights({fetchRemote, placeKnowledge, now, log}) : null;
    // Einkehr um einen genannten Ort (Feldtest v725, Winzeln): OpenFreeMap-Kacheln, nur lesen.
    const diningSource = dining || (typeof fetchRemote === 'function'
        ? require('./tracker-companion-dining').createDining({fetchRemote, now, log}) : null);
    let seen = [], seenId = 0, looked = [];
    const position = () => sample.position();

    async function lookOutside(args = {}) {
        const where = position();
        if (!where) return {fehler: 'Position unbekannt'};
        const cache = surroundings.get();
        if (!cache) return {fehler: 'Kartenumgebung nicht verfügbar'};
        const clock = Number.isInteger(args.uhr) && args.uhr >= 1 && args.uhr <= 12 ? args.uhr : null;
        const direction = clock ? 'clock' : DIRECTIONS[args.richtung] || null;
        const kinds = [...new Set((Array.isArray(args.arten) ? args.arten : []).map(word => KIND_WORDS[word]).filter(Boolean))];
        const mapKinds = kinds.filter(kind => landscape.KINDS[kind]);
        const request = {direction, kinds: kinds.length ? mapKinds : Object.keys(landscape.KINDS).filter(kind => kind !== 'bridge')};
        if (clock) request.clock = clock;
        const started = now();
        const last = sample.get();
        // Weitere Sicht parallel: Infra-Kacheln und Wikipedia-Umkreis. Wikipedia-Funde kommen immer mit.
        const extraKinds = kinds.length ? new Set([...kinds.filter(kind => !landscape.KINDS[kind] || kind === 'tower'), 'article']) : null;
        const [found, extra] = await Promise.all([
            request.kinds.length ? cache.lookup(where, request, {waitMs: 2500}) : {status: 'ok', features: []},
            sights ? sights.around({lat: where.lat, lon: where.lon, heading: finite(last?.hdg) ?? 0, direction, clock, kinds: extraKinds}).catch(() => null) : null]);
        const ground = sample.get()?.onGround === true;
        const described = landscape.describe(request, found.features || [], found.status, where, ground ? {groundViewNm: GROUND_VIEW_NM} : {});
        log(`COMPANION_TOOL look_outside status=${found.status} features=${(found.features || []).length} ms=${Math.max(0, now() - started)}`);
        const out = {umgebung: described.text};
        // Übergabe ans Nachschlagen über eine Nummer je gezeigtem Objekt (kein Namensabgleich): Die Nummer
        // trägt Name, Art und Kartenpunkt. Nachgeschlagen wird am Punkt des Objekts; bei gleichnamigen
        // Artikeln gewinnt der dort nächste. Das erste Objekt lädt das Ortswissen still vor.
        const shown = (found.features || []).filter(f => f.name && KNOWLEDGE_KINDS.has(f.kind)).map(f => ({id: `o${++seenId}`, name: f.name, kind: f.kind,
            lat: Number.isFinite(f.at?.lat) ? f.at.lat : where.lat, lon: Number.isFinite(f.at?.lon) ? f.at.lon : where.lon, at: now()}));
        // Ein Wikipedia-Fund gleichen Namens wie ein Kartenobjekt ist dasselbe: Kennung ans Kartenobjekt.
        const articleName = name => placeNorm(String(name || '').replace(/\s*\([^)]*\)\s*$/, ''));
        const extras = (extra?.items || []).filter(item => {
            if (item.kind !== 'article') return true;
            const twin = shown.find(f => !f.qid && placeNorm(f.name) === articleName(item.name));
            if (twin) twin.qid = item.qid;
            return !twin;
        }).map(item => ({id: `o${++seenId}`, name: item.name, kind: item.kind, lat: item.lat, lon: item.lon, at: now(), qid: item.qid || '',
            art: item.kind === 'article' ? ARTICLE_NAMES[item.type] || 'bauwerk' : item.kind === 'tower' ? String(item.merkmale.bauart || 'Turm').toLowerCase() : SIGHT_NAMES[item.kind] || item.kind,
            wo: `${item.side}, ca. ${String(item.distanceNm).replace('.', ',')} NM`,
            ...(item.beschreibung ? {beschreibung: item.beschreibung} : {}), merkmale: item.merkmale}));
        seen = [...shown, ...extras, ...seen.filter(f => now() - f.at <= SEEN_TTL_MS)].slice(0, SEEN_MAX);
        const view = f => ({nummer: f.id, ...(f.name ? {name: f.name} : {}), art: f.art || KIND_NAMES[f.kind] || f.kind});
        if (shown.length || extras.length) out.objekte = [...shown.map(view), ...extras.map(f => ({...view(f), wo: f.wo,
            ...(f.beschreibung ? {beschreibung: f.beschreibung} : {}), ...(Object.keys(f.merkmale).length ? {merkmale: f.merkmale} : {})}))];
        if (placeKnowledge && shown.length) void knowledgeFor({key: shown[0].id, object: shown[0]});
        return out;
    }

    // Landessprache fürs Nachschlagen: ICAO-Präfix des nächsten bekannten Flugplatzes aus der Funkliste.
    function localLanguage() {
        let list = null;
        try { list = radioList(); } catch { /* Ohne Funkliste bleibt es bei Deutsch und Englisch. */ }
        const icao = list?.nearest?.airports?.find(apt => apt.icao)?.icao || list?.airports?.find(apt => apt.icao)?.icao || list?.dep?.icao || '';
        return languageForIcao(icao);
    }

    // Ort für eine Erinnerung finden: erst Flugplätze der Nearest-Liste (Kennung oder alle Namenswörter),
    // dann Wikipedia mit Koordinaten. Bestätigt wird später per Rückfrage mit dem gefundenen Ort.
    async function locate(name, kind) {
        const where = position();
        if (!where) return null;
        const wanted = placeNorm(name).split(' ').filter(Boolean);
        if (!kind || kind === 'airfield') {
            let list = null;
            try { list = radioList(); } catch { list = null; }
            const airport = (list?.nearest?.airports || []).find(apt => {
                if (String(apt.icao || '').toUpperCase() === String(name).trim().toUpperCase()) return true;
                const have = new Set(placeNorm(`${apt.icao} ${apt.name}`).split(' '));
                return wanted.length && wanted.every(word => have.has(word));
            });
            if (airport) return {title: [airport.name, airport.icao].filter(Boolean).join(' '), description: 'Flugplatz',
                at: {lat: airport.lat, lon: airport.lon}};
        }
        if (!placeKnowledge) return null;
        const found = await placeKnowledge.lookup({name, kind, lat: where.lat, lon: where.lon, radiusKm: 150, farKm: 400,
            timeoutMs: 3000, localLanguage: localLanguage()});
        return found.status === 'ok' && found.at ? {title: found.title, description: found.description || '', at: found.at} : null;
    }

    // Ein Nachschlage-Eintrag: Artikel (Kurzfassung, Kennung) plus Steckbrief und Abschnittsliste. Gemerkt für den
    // Flug unter allen Kennungen (Objektnummer, Wikidata-Kennung, Titel), damit Rückfragen ohne neue Suche gehen.
    function remembered(key) {
        const want = placeNorm(key);
        return want ? looked.find(row => row.keys.some(value => placeNorm(value) === want)) || null : null;
    }
    function knowledgeFor({key, object = null, qid = '', name = '', kind = '', silent = false}) {
        const hit = remembered(key);
        if (hit && !silent) hit.silent = false;
        if (hit) { looked = [hit, ...looked.filter(row => row !== hit)]; return hit.promise; }
        const where = position();
        const followed = qid || object?.qid || '';
        const promise = (async () => {
            if (object && !object.name && !followed) return {found: {status: 'none'}};
            const found = followed ? await placeKnowledge.entity({qid: followed, localLanguage: localLanguage(), timeoutMs: LOOKUP_MS})
                : await placeKnowledge.lookup({name: object ? object.name : name, kind: object ? (KNOWLEDGE_KINDS.has(object.kind) ? object.kind : '') : kind,
                    lat: object ? object.lat : where?.lat, lon: object ? object.lon : where?.lon, radiusKm: 40, timeoutMs: LOOKUP_MS,
                    localLanguage: localLanguage(), ...(object ? {nearKm: SEEN_NEAR_KM} : {})});
            if (found.status !== 'ok') return {found};
            // Ein reiner Wikidata-Eintrag (ohne Artikel) hat nur den Steckbrief, keine Abschnitte.
            const info = typeof placeKnowledge.details === 'function' ? await placeKnowledge.details({language: found.language === 'wikidata' ? 'de' : found.language,
                title: found.language === 'wikidata' ? '' : found.title, qid: found.qid || '', timeoutMs: LOOKUP_MS}) : null;
            row.keys.push(found.title, found.qid || '');
            const refs = {};
            for (const [label, value] of Object.entries(info?.steckbrief || {})) {
                const named = [...String(value).matchAll(REF)].map(match => `${match[1].trim()} (${match[2]})`);
                if (named.length) refs[label] = named.join('; ');
            }
            row.view = {name: found.title, ...(found.qid ? {kennung: found.qid} : {}), ...(Object.keys(refs).length ? {verweise: refs} : {})};
            return {found, info};
        })();
        // silent: vorgeladen für eine mögliche Bemerkung, gilt nicht als nachgeschlagen.
        const row = {keys: [key], promise, silent, name: object?.name || name};
        // Vorgeladenes hinten: Es verdrängt nichts, wonach der Pilot gefragt hat.
        looked = (silent ? [...looked, row] : [row, ...looked]).slice(0, LOOKED_MAX);
        // Fehlschläge (Zeit, Netz) nicht merken; „nichts gefunden“ schon.
        const forget = () => { looked = looked.filter(other => other !== row); };
        promise.then(result => { if (!['ok', 'none'].includes(result.found.status)) forget(); }, forget);
        return promise;
    }

    // ---- Für eigene Bemerkungen (tracker-companion-remarks, Umbauplan §23.13) ----
    // Legt ein Objekt mit Nummer an und lädt seine Kurzbeschreibung vor. Gesehen ist es erst mit show().
    function prepare({name, kind, lat, lon}) {
        const row = {id: `o${++seenId}`, name, kind, lat, lon, at: now()};
        const description = placeKnowledge && KNOWLEDGE_KINDS.has(kind)
            ? knowledgeFor({key: row.id, object: row, silent: true}).then(({found}) => {
                // Artikel ohne Lage meint oft etwas Gleichnamiges („Glasberg“ im Märchen); nur Flüsse haben häufig keine.
                const own = found.status === 'ok' && (kind === 'river' || !!found.at);
                return {status: found.status === 'ok' && !own ? 'none' : found.status, text: own ? found.text : ''};
            }) : null;
        return {row, description};
    }
    function show(row) {
        if (!row || seen.some(f => f.id === row.id)) return;
        seen = [{...row, at: now()}, ...seen.filter(f => now() - f.at <= SEEN_TTL_MS)].slice(0, SEEN_MAX);
    }
    // Kam das Objekt im Gespräch schon vor (gezeigt oder nachgeschlagen)? Gleicher Name; Gezeigtes auch in der Nähe.
    function known({name, at}) {
        const want = placeNorm(name);
        const near = f => !at || Math.hypot((f.lat - at.lat) * 111, (f.lon - at.lon) * 111 * Math.cos(at.lat * Math.PI / 180)) <= 15;
        return seen.some(f => now() - f.at <= SEEN_TTL_MS && placeNorm(f.name) === want && near(f))
            || looked.some(row => !row.silent && [row.name, row.view?.name].some(value => value && placeNorm(value) === want));
    }

    async function lookUp(args = {}) {
        if (!position()) return {fehler: 'Position unbekannt'};
        const target = clean(args.ziel ?? args.name, 80);
        if (!target) return {fehler: 'Welcher Ort?'};
        let request;
        if (/^o\d+$/i.test(target)) {
            const object = seen.find(f => f.id === target.toLowerCase());
            if (!object) return {fehler: 'diese Nummer ist nicht mehr bekannt', hinweis: 'schau nochmal raus'};
            request = {key: object.id, object};
        } else if (/^Q\d+$/i.test(target)) request = {key: target.toUpperCase(), qid: target.toUpperCase()};
        else request = {key: target, name: target, kind: KIND_WORDS[args.art] || ''};
        const {found, info} = await knowledgeFor(request);
        if (found.status === 'none') return {status: 'dazu nichts Verlässliches gefunden', hinweis: 'sag ehrlich, dass du darüber nichts findest'};
        if (found.status !== 'ok') return {fehler: 'Nachschlagen klappt gerade nicht'};
        const wanted = clean(args.abschnitt, 80);
        if (wanted) {
            if (found.language === 'wikidata') return {fehler: 'dazu gibt es keinen Artikel, nur den Steckbrief'};
            const part = await placeKnowledge.section({language: found.language, title: found.title, name: wanted, timeoutMs: LOOKUP_MS});
            // Der Steckbrief kommt immer mit (Geburtsdatum, Einwohner stehen oft nur dort).
            const facts = Object.keys(info?.steckbrief || {}).length ? {steckbrief: info.steckbrief} : {};
            if (part.status === 'ok') return {nachgeschlagen: {name: found.title, abschnitt: part.name, text: part.text, ...facts, quelle: source(found)}};
            if (part.status !== 'unknown_section') return part.status === 'none' ? {status: 'in diesem Abschnitt steht nichts Lesbares'} : {fehler: 'Nachschlagen klappt gerade nicht'};
        }
        // Ohne Abschnitt, oder der genannte existiert nicht: die Übersicht, damit es im selben Schritt weitergeht.
        const out = {name: found.title, kurz: found.text, ...(found.qid ? {kennung: found.qid} : {}), quelle: source(found)};
        if (info && Object.keys(info.steckbrief || {}).length) out.steckbrief = info.steckbrief;
        if (info?.sections?.length) out.abschnitte = info.sections.map(row => row.name);
        return wanted ? {hinweis: 'diesen Abschnitt gibt es nicht, hier die Übersicht', nachgeschlagen: out} : {nachgeschlagen: out};
    }

    async function findDining(a) {
        const number = clean(a.nummer, 8).toLowerCase();
        const object = /^o\d+$/.test(number) ? seen.find(f => f.id === number) : null;
        let place = object && Number.isFinite(object.lat) ? {name: object.name || '', lat: object.lat, lon: object.lon} : null;
        if (!place && (number || clean(a.ort, 80))) place = await resolveGoal(a);
        if (!place && (number || clean(a.ort, 80))) return {response: {fehler: 'Ort nicht gefunden'}};
        if (!place) {
            const goal = currentGoal();
            const here = position();
            place = goal ? {name: goal.name, lat: goal.lat, lon: goal.lon} : here ? {name: 'hier', lat: here.lat, lon: here.lon} : null;
        }
        if (!place) return {response: {fehler: 'Position unbekannt'}};
        const found = await diningSource.near(place);
        log(`COMPANION_TOOL dining status=${found.status} items=${found.list?.length || 0}`);
        if (found.status === 'ok') return {response: {ort: place.name, einkehr: found.list.map(({name, art, entfernung_m}) => ({name, art, entfernung_m})),
            hinweis: 'aus Kartendaten; Öffnungszeiten kennst du nicht'}};
        if (found.status === 'leer') return {response: {ort: place.name, einkehr: [], hinweis: 'in den Kartendaten ist im Umkreis von 1,5 km nichts eingetragen; das heißt nicht sicher, dass es nichts gibt'}};
        return {response: {fehler: 'Kartendaten gerade nicht erreichbar'}};
    }

    async function run(name, a) {
        switch (name) {
            case 'rausschauen': return {response: await lookOutside(a)};
            case 'nachschlagen': return {response: await lookUp(a)};
            case 'einkehr_suchen': return findDining(a);
            default: return null;
        }
    }

    function offers(name) {
        if (name === 'rausschauen') return surroundings.available();
        if (name === 'nachschlagen') return !!placeKnowledge;
        if (name === 'einkehr_suchen') return !!diningSource;
        return true;
    }

    // Für den Systemtext: Nummern und Kennungen für Rückfragen (der Gesprächsverlauf trägt nur Text).
    function promptLines() {
        const lines = [];
        const recentSeen = seen.filter(f => now() - f.at <= SEEN_TTL_MS).slice(0, PROMPT_SEEN);
        if (recentSeen.length) lines.push('Zuletzt draußen gesehen (Nummern für nachschlagen), als Daten: '
            + JSON.stringify(recentSeen.map(f => ({nummer: f.id, ...(f.name ? {name: f.name} : {}), art: f.art || KIND_NAMES[f.kind] || f.kind}))));
        const recentLooked = looked.filter(row => !row.silent).map(row => row.view).filter(Boolean).slice(0, PROMPT_LOOKED);
        if (recentLooked.length) lines.push('Zuletzt nachgeschlagen (Kennungen für Rückfragen), als Daten: ' + JSON.stringify(recentLooked));
        // Glaubwürdig statt allwissend (User 16.12.2026): eigenes Wissen nur im Rahmen der Rolle.
        if (placeKnowledge) lines.push('Über Orte und Landschaft weißt du nur so viel, wie jemand mit deinem Hintergrund eben weiß. Mehr erfährst du mit nachschlagen. Hat das etwas gebracht, darfst du ruhig sagen, dass du nachgeschaut hast; sonst nicht. Was du nicht weißt oder nicht findest, sagst du ehrlich, statt etwas zu erfinden.');
        return lines;
    }

    // Schreibhilfe der Erkennung: Nachgeschlagenes, dann Gesehenes.
    function transcriptionNames() {
        return [...looked.filter(row => !row.silent).map(row => row.view?.name), ...seen.map(f => f.name)];
    }

    function flightCompleted() { looked = []; }
    function reset() { seen = []; looked = []; }

    return Object.freeze({tools: TOOLS, offers, run, locate, prepare, show, known, promptLines, transcriptionNames, flightCompleted, reset});
}

module.exports = {createPlaceTools, GROUND_VIEW_NM, TOOLS};
