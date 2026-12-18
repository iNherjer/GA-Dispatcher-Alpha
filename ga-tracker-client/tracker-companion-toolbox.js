'use strict';
// Werkzeugkasten des Freiflug-Passagiers (docs/Freiflug-Passagier Umbauplan.md, Etappe 3).
// Nutzt die Bausteine des Missions-Pax (Pax-Lookups, Umgebungsspeicher, Verkehrs-Spotter, Verbrauchsrechnung)
// und gibt dem Gesprächskern Werkzeuge mit festen Arten:
// - read:   liest Daten, Antwort formuliert das Modell (Tank, Funk, Plätze, Wetter, Rausschauen, Nachschlagen, Verkehr)
// - direct: folgenarm, wird sofort ausgeführt und ehrlich gemeldet (Merken, Erinnern, Verkehr beobachten)
// - act:    wirkt aufs Flugzeug, erst Vorschlag mit fester Rückfrage, dann Zustimmung (Standby-Frequenz)
// Eigeninitiative (Erinnerung fällig, Verkehr gesichtet) liefert observe() als Ereignis; sprechen tut der Kern.
// Mainloop: observe() rechnet nur Kleinigkeiten; Verkehr höchstens alle 2 s und nur in der Luft.
// Notizen und Erinnerungen enthalten Worte des Piloten: nie in Logs.

const lookups = require('./tracker-pax-lookups');
const landscape = require('../mission-pax-landscape-core.js');
const {createPaxTrafficSpotter} = require('./tracker-pax-traffic-spotter-core');
const {createFuelRate} = require('../mission-pax-task-engine.js');
const {languageForIcao, norm: placeNorm} = require('./tracker-place-knowledge');
const {createSights} = require('./tracker-companion-sights');
const goalStore = require('./tracker-companion-goals');

const S = (properties = {}, required = []) => ({type: 'object', properties, required});
const GROUND_VIEW_NM = 2;
const TRAFFIC_STEP_MS = 2000;
const MAX_NOTES = 12;
const MAX_REMINDERS = 5;
const REMINDER_MAX_DELAY_MS = 3 * 60 * 1000; // länger blockiert (Mission, Pause): verfällt
// Ortserinnerung: fällig im Umkreis; mit „Minuten vorher“ zählt die Restflugzeit über Grund.
const PLACE_RADIUS_NM = 2;
// Flüsse und Straßen sind Linien: Ihre Erinnerung prüft die Kartenkacheln unter dem Flugzeug (Umgebungsspeicher).
const LINE_KINDS = new Set(['river', 'road']);
const LINE_CHECK_MS = 15000;
const DESTINATION_DELAY_MS = 45000; // Frage „Wohin?“ frühestens so lange nach Sitzungsbeginn
// Scheitert die Wiedergabe der Frage (Bodentest v731: Ausgabe am PC noch nicht bereit), ein zweiter Versuch so viel später.
const DESTINATION_RETRY_MS = 30000;
const DESTINATION_TRIES = 2;
// Ort mit gleichnamigem Flugplatz (Umbauplan §23.6): Platz aus dem Katalog höchstens so weit vom Ort.
const SAME_NAME_AIRFIELD_KM = 15;
// Ein nur ähnlich benannter Artikel gilt für ein gesehenes Objekt nur, wenn er so nah an ihm liegt.
const SEEN_NEAR_KM = 2;
// Nachgeschlagenes bleibt für Rückfragen im Flug griffbereit, auch wenn das Flugzeug weiterfliegt.
const LOOKED_MAX = 12;
const LOOKUP_MS = 4000;
const PROMPT_SEEN = 8, PROMPT_LOOKED = 3;
// Verweise im Steckbrief: „Name (Q123)“.
const REF = /([^;]+?) \((Q\d+)\)/g;
const SURROUNDINGS_IDLE_MS = 10 * 60 * 1000;
const DIRECTIONS = {vorne: 'ahead', links: 'left', rechts: 'right', hinten: 'behind', unten: 'below'};
const KIND_WORDS = {strasse: 'road', bruecke: 'bridge', fluss: 'river', see: 'lake', ort: 'place', burg: 'castle',
    kirche: 'church', turm: 'tower', berg: 'mountain', flugplatz: 'airfield', windrad: 'wind', industrie: 'industry',
    kraftwerk: 'power', steinbruch: 'quarry'};
// Weitere Sicht (tracker-companion-sights): Art -> Wort für Maren; Wikipedia-Funde nach Koordinatentyp.
const SIGHT_NAMES = {wind: 'windräder', industry: 'industrie', power: 'kraftwerk', quarry: 'steinbruch', solar: 'solarpark'};
const ARTICLE_NAMES = {city: 'ort', mountain: 'berg', river: 'fluss', waterbody: 'see'};
const KIND_NAMES = Object.fromEntries(Object.entries(KIND_WORDS).map(([word, kind]) => [kind, word]));
// Arten, zu denen Nachschlagen lohnt (Straßen, Brücken, Türme meist nicht).
const KNOWLEDGE_KINDS = new Set(['place', 'castle', 'church', 'mountain', 'lake', 'river']);
const SEEN_TTL_MS = 30 * 60 * 1000;
const SEEN_MAX = 20;
// Englischer Text wird von Maren auf Deutsch erzählt; die Quelle sagt ihr, woher er stammt.
const LANGUAGE_NAMES = {en: 'englische', es: 'spanische', fr: 'französische', it: 'italienische', pt: 'portugiesische', nl: 'niederländische'};
const source = found => (found.language && found.language !== 'de' ? `${LANGUAGE_NAMES[found.language] || found.language + '-'} Wikipedia` : 'Wikipedia');
const RELATION = {higher: 'höher als wir', lower: 'tiefer als wir', level: 'etwa auf unserer Höhe', unknown: 'Höhe unklar'};

const finite = value => (value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));
const clean = (value, max) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
const decimal = value => String(value).replace('.', ',');
// 119.155 -> „119,155“, 118.500 -> „118,5“: so liest es die Stimme wie ein Pilot.
// Stationsname zum Vorlesen: ohne ICAO-Kennung, Kürzel der Funkliste als Wort („EDTF Freiburg TWR“ -> „Freiburg Turm“).
const LABEL_SPOKEN = [[/\bTWR\b/g, 'Turm'], [/\bGND\b/g, 'Rollkontrolle'], [/\bAPP\b/g, 'Anflug'], [/\b(?:INFO|AFIS)\b/g, 'Information']];
function spokenStation(station) {
    let out = String(station || '').replace(/\s*\[[^\]]*\]/g, '').replace(/^[A-Z]{4}\s+/, '')
        // Großgeschriebene Namen aus der Datenbank („LANGEN INFORMATION“) nicht buchstabieren lassen.
        .replace(/\b(\p{Lu})(\p{Lu}{4,})\b/gu, (_, first, rest) => first + rest.toLowerCase());
    for (const [pattern, word] of LABEL_SPOKEN) out = out.replace(pattern, word);
    return out.replace(/\b(\p{L}+)(\s+\1)+\b/giu, '$1').replace(/\s+/g, ' ').trim() || 'die Frequenz';
}
const spokenFrequency = value => decimal(Number(value).toFixed(3).replace(/0+$/, '').replace(/\.$/, '.0'));

function createCompanionToolbox(options = {}) {
    const now = typeof options.now === 'function' ? options.now : Date.now;
    const radioList = typeof options.radioList === 'function' ? options.radioList : () => null;
    // Plätze mit Frequenzen im Nearest-Umkreis (tracker-radio-service airportCatalog), nächster zuerst.
    const radioCatalog = typeof options.radioCatalog === 'function' ? options.radioCatalog : () => [];
    const tuneRadio = typeof options.tuneRadio === 'function' ? options.tuneRadio : null;
    const createSurroundings = typeof options.createSurroundings === 'function' ? options.createSurroundings : null;
    const log = typeof options.log === 'function' ? options.log : () => {};
    // Langzeitgedächtnis für ausdrückliches „merk dir“ über den Piloten (tracker-companion-recall keep).
    const keep = typeof options.keep === 'function' ? options.keep : null;
    // Ortswissen (Etappe 5): Wikipedia über tracker-place-knowledge, nur Netzwartezeit.
    const placeKnowledge = options.placeKnowledge && typeof options.placeKnowledge.lookup === 'function' ? options.placeKnowledge : null;
    const spotter = createPaxTrafficSpotter({random: options.random});
    const sights = placeKnowledge && typeof options.fetchRemote === 'function' ? createSights({fetchRemote: options.fetchRemote, placeKnowledge, now, log}) : null;
    let last = null, fuelRate = createFuelRate(), notes = [], reminders = [], reminderId = 0;
    let lastTrafficAt = -Infinity, lastFuelAt = -Infinity, surroundings = null, surroundingsUsedAt = 0, seen = [], seenId = 0, looked = [];
    // Flug gestalten (Etappe 6): Zielvorrat im Hintergrund, Ziel und Direct-To über die Navigation des Trackers.
    // flightGoal: {get(), set(goal), clear(), directTo(goal), routeActive()}; set/directTo liefern {ok, error}.
    const flightGoal = options.flightGoal && typeof options.flightGoal.set === 'function' ? options.flightGoal : null;
    const goals = options.goals || (flightGoal && typeof options.fetchRemote === 'function'
        ? goalStore.createGoalStore({fetchRemote: options.fetchRemote, airports: options.airports, now, log}) : null);
    // Einkehr um einen genannten Ort (Feldtest v725, Winzeln): OpenFreeMap-Kacheln, nur lesen.
    const dining = options.dining || (typeof options.fetchRemote === 'function'
        ? require('./tracker-companion-dining').createDining({fetchRemote: options.fetchRemote, now, log}) : null);
    // Späterer Ausflug (Etappe 7, Umbauplan §21/§22): eigener Baustein, Cloud-Feld companionTrips.
    const tripPlanning = options.trips && typeof options.trips.add === 'function' && typeof options.airports === 'function'
        ? require('./tracker-companion-trip-planning').createTripPlanning({trips: options.trips, airports: options.airports, route: flightGoal,
            outing: typeof options.outing === 'function' ? options.outing : () => null,
            scout: options.tripScout || (typeof options.fetchRemote === 'function'
                ? require('./tracker-companion-trip-scout').createTripScout({fetchRemote: options.fetchRemote, now, log}) : null),
            briefing: options.tripBriefing || null,
            onFlown: typeof options.onTripFlown === 'function' ? options.onTripFlown : () => {},
            onPostponed: typeof options.onTripPostponed === 'function' ? options.onTripPostponed : () => {},
            sample: () => last, now, log}) : null;

    function position() {
        return last && finite(last.lat) != null && finite(last.lon) != null
            ? {lat: last.lat, lon: last.lon, hdg: finite(last.hdg)} : null;
    }
    function own() {
        return last ? {lat: last.lat, lon: last.lon, altFt: finite(last.altFt), hdg: finite(last.hdg), onGround: last.onGround === true,
            inCloud: last.inCloud === true, visKm: finite(last.visKm)} : {};
    }
    // Verkehr nur auf Abruf: der Tracker legt eine Abfragefunktion in die Telemetrie (keine Rechnung je Takt).
    function contacts() {
        if (typeof last?.traffic !== 'function') return null;
        try { return last.traffic(); } catch { return null; }
    }

    // ---- Lesende Werkzeuge -------------------------------------------------------------------
    function fuelText() {
        if (!last) return '';
        const lbs = finite(last.fuelWeightLbs);
        if (lbs == null || lbs <= 0) return '';
        const perGal = finite(last.fuelWeightPerGallonLbs) || finite(last.fuelDensityLbsPerGal) || 6;
        const gal = finite(last.fuelTotalGallons) ?? lbs / perGal;
        const pct = (value, cap) => (value != null && cap > 0 ? `, etwa ${Math.round(value / cap * 100)} % voll` : '');
        const left = finite(last.fuelLeftGal), right = finite(last.fuelRightGal);
        const sides = left != null && right != null
            ? ` Linker Tank ${Math.round(left)} Gallonen${pct(left, finite(last.fuelLeftCapacityGal))}, rechter Tank ${Math.round(right)} Gallonen${pct(right, finite(last.fuelRightCapacityGal))}.` : '';
        const endurance = last.onGround ? null : fuelRate.enduranceMin(lbs);
        const rest = endurance != null ? ` Beim jetzigen Verbrauch reicht das noch etwa ${Math.round(endurance)} Minuten.`
            : ' Wie lange das reicht, lässt sich erst nach einigen Minuten im Flug am Verbrauch ablesen.';
        return `Tankanzeige: ${Math.round(gal)} Gallonen (${Math.round(gal * 3.785)} Liter)${pct(gal, finite(last.fuelCapacityGal))} an Bord.${sides}${rest}`;
    }

    function weatherText() {
        if (!last) return '';
        const parts = [];
        const wind = finite(last.windKts), dir = finite(last.windDeg), gust = finite(last.windGustKts);
        if (wind != null) parts.push(wind < 2 ? 'Wind: fast still'
            : `Wind: aus ${dir != null ? `${Math.round(dir / 10) * 10} Grad` : 'unbekannter Richtung'} mit ${Math.round(wind)} Knoten${gust != null && gust > wind + 3 ? `, Böen bis ${Math.round(gust)}` : ''}`);
        const temp = finite(last.tempC);
        if (temp != null) parts.push(`Temperatur draußen: ${Math.round(temp)} °C`);
        const vis = finite(last.visKm);
        if (vis != null) parts.push(`Sicht: ${vis >= 10 ? 'über 10 km' : `etwa ${decimal(Math.round(vis * 10) / 10)} km`}`);
        if (typeof last.precipLabel === 'string' && last.precipLabel) parts.push(`Niederschlag: ${last.precipLabel}`);
        if (last.inCloud === true) parts.push('Ihr seid gerade in einer Wolke');
        if (typeof last.weatherFacts === 'string' && last.weatherFacts) parts.push(clean(last.weatherFacts, 200));
        return parts.length ? `Wetter jetzt am Flugzeug (Simulator):\n${parts.map(line => `- ${line}`).join('\n')}` : '';
    }

    function surroundingsFor() {
        if (!createSurroundings) return null;
        surroundingsUsedAt = now();
        if (!surroundings) {
            const abort = new AbortController();
            surroundings = {abort, cache: createSurroundings({signal: abort.signal})};
        }
        return surroundings.cache;
    }

    async function lookOutside(args = {}) {
        const where = position();
        if (!where) return {fehler: 'Position unbekannt'};
        const cache = surroundingsFor();
        if (!cache) return {fehler: 'Kartenumgebung nicht verfügbar'};
        const clock = Number.isInteger(args.uhr) && args.uhr >= 1 && args.uhr <= 12 ? args.uhr : null;
        const direction = clock ? 'clock' : DIRECTIONS[args.richtung] || null;
        const kinds = [...new Set((Array.isArray(args.arten) ? args.arten : []).map(word => KIND_WORDS[word]).filter(Boolean))];
        const mapKinds = kinds.filter(kind => landscape.KINDS[kind]);
        const request = {direction, kinds: kinds.length ? mapKinds : Object.keys(landscape.KINDS).filter(kind => kind !== 'bridge')};
        if (clock) request.clock = clock;
        const started = now();
        // Weitere Sicht parallel: Infra-Kacheln und Wikipedia-Umkreis. Wikipedia-Funde kommen immer mit.
        const extraKinds = kinds.length ? new Set([...kinds.filter(kind => !landscape.KINDS[kind] || kind === 'tower'), 'article']) : null;
        const [found, extra] = await Promise.all([
            request.kinds.length ? cache.lookup(where, request, {waitMs: 2500}) : {status: 'ok', features: []},
            sights ? sights.around({lat: where.lat, lon: where.lon, heading: finite(last?.hdg) ?? 0, direction, clock, kinds: extraKinds}).catch(() => null) : null]);
        const ground = last?.onGround === true;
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

    function distanceNm(a, b) {
        const dLat = (b.lat - a.lat) * 60, dLon = (b.lon - a.lon) * 60 * Math.cos(a.lat * Math.PI / 180);
        return Math.hypot(dLat, dLon);
    }

    // Frequenz aus der Funkliste als Vorschlag (sofort per Werkzeug oder später aus einer Erinnerung).
    // Eine genannte Frequenz gilt nur, wenn sie in der Funkliste steht; die Station kommt dann aus der Liste.
    // So kann der Pax zwischen zwei Frequenzen desselben Platzes wählen („Radio“ statt „Segelflug“).
    function listedFrequency(list, value, station) {
        const number = Number(String(value || '').replace(',', '.'));
        if (!(number >= 118 && number <= 136.99)) return null;
        const rows = [];
        const add = (name, freqs) => (Array.isArray(freqs) ? freqs : []).forEach(f => rows.push({name, label: clean(f?.label, 40), value: f?.value}));
        for (const apt of [list.dep, list.dest, ...(list.airports || []), ...(list.nearby?.airports || [])]) {
            if (apt) add([apt.icao, apt.name].filter(Boolean).join(' '), apt.freqs);
        }
        for (const row of list.enroute || []) add(row.title, row.freqs);
        for (const row of list.nearby?.stations || []) add(String(row.name || '').replace(/\s*\[[^\]]*\]/g, ''), row.freqs);
        if (list.current?.frequency) rows.push({name: list.current.station || list.current.name || '', label: '', value: list.current.frequency});
        const hits = rows.filter(row => Math.abs(Number(String(row.value || '').replace(',', '.')) - number) < 0.003);
        if (!hits.length) return null;
        const wanted = placeNorm(station).split(' ').filter(word => word.length > 3);
        const hit = hits.find(row => wanted.some(word => placeNorm(row.name).split(' ').includes(word))) || hits[0];
        const first = String(hit.label).split(/\s+/)[0].toLowerCase();
        const named = first.length > 3 && String(hit.name).toLowerCase().includes(first);
        return {station: named ? hit.label : [hit.name, hit.label].filter(Boolean).join(' '), value: number.toFixed(3)};
    }

    // Station, die nicht in der Funkliste steht (Bodentest v731: Freiburg ab Winzeln): im Flugplatzkatalog des
    // Nearest-Umkreises über die Kennung oder ein Wort des Platznamens, der nächste zuerst. Datensuche, keine Absicht.
    function catalogStation(station, value) {
        let rows = [];
        try { rows = radioCatalog() || []; } catch { rows = []; }
        const said = String(station || '');
        const codes = new Set((said.toUpperCase().match(/\b[A-Z0-9]{4}\b/g) || []));
        const words = placeNorm(said).split(' ').filter(word => word.length > 3);
        const apt = rows.find(row => row?.icao && codes.has(String(row.icao).toUpperCase()))
            || (words.length ? rows.find(row => placeNorm(row?.name).split(' ').some(word => words.includes(word))) : null);
        if (!apt) return null;
        const pick = clean(value, 20) ? listedFrequency({airports: [apt]}, value, station)
            : lookups.pickStandbyFrequency({dest: apt}, `ziel ${clean(station, 80)}`);
        return pick ? {pick, icao: apt.icao || '', nm: Number.isFinite(apt.distNm) ? Math.max(1, Math.round(apt.distNm)) : null} : null;
    }

    function standbyProposal(station, value = '') {
        const list = radioList();
        const usable = lookups.radioListUsable(list, now());
        let pick = null;
        if (usable) pick = clean(value, 20) ? listedFrequency(list, value, station) : lookups.pickStandbyFrequency(list, clean(station, 80));
        const far = !pick && clean(station, 80) ? catalogStation(station, value) : null;
        if (far) {
            pick = far.pick;
            log(`COMPANION_TOOL standby_catalog icao=${clean(far.icao, 8) || '-'} nm=${far.nm ?? '-'}`);
        }
        if (!pick) return {fehler: !usable ? 'Funkliste gerade leer' : clean(value, 20) ? 'diese Frequenz steht nicht in der Funkliste' : 'keine passende Frequenz in der Funkliste'};
        const spoken = spokenFrequency(pick.value);
        const name = spokenStation(pick.station);
        const lead = far ? `Laut Flugplatzverzeichnis${far.nm ? `, ${far.nm === 1 ? 'eine Meile' : `${far.nm} Meilen`} entfernt` : ''}: ` : '';
        return {proposal: {
            key: pick.value,
            label: `${name} ${spoken} ins Standby von COM 1`,
            question: `${lead}Soll ich dir ${name} auf ${spoken} ins Standby drehen?`,
            apply: async () => {
                const tuned = await tuneRadio({index: 1, value: pick.value});
                log(`COMPANION_TOOL standby ok=${tuned?.ok === true}${tuned?.ok ? '' : ` error=${clean(tuned?.error, 40) || 'failed'}`}`);
                if (tuned?.ok !== true) throw new Error('tune_failed');
                return {frequenz: spoken, station: name};
            }
        }};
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

    function addReminder(row) {
        reminders.push({id: ++reminderId, ...row});
        log(`COMPANION_TOOL reminder kind=${row.line ? 'line' : row.place ? 'place' : row.every ? 'repeat' : 'time'}${row.radio ? ' radio=1' : ''} open=${reminders.length}`);
    }

    function reminderView(row) {
        const view = {id: row.id, worum: row.topic};
        if (row.line) view.ort = row.line.name;
        else if (row.place) {
            view.ort = row.place.title;
            if (row.place.minutesBefore) view.minuten_vorher = row.place.minutesBefore;
        } else if (row.due) view.in_minuten = Math.max(0, Math.round((row.due - now()) / 60000));
        if (row.every) view.alle_minuten = Math.round(row.every / 60000);
        if (row.radio) view.funk = row.radio;
        return view;
    }

    // Ein Nachschlage-Eintrag: Artikel (Kurzfassung, Kennung) plus Steckbrief und Abschnittsliste. Gemerkt für den
    // Flug unter allen Kennungen (Objektnummer, Wikidata-Kennung, Titel), damit Rückfragen ohne neue Suche gehen.
    function remembered(key) {
        const want = placeNorm(key);
        return want ? looked.find(row => row.keys.some(value => placeNorm(value) === want)) || null : null;
    }
    function knowledgeFor({key, object = null, qid = '', name = '', kind = ''}) {
        const hit = remembered(key);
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
        const row = {keys: [key], promise};
        looked = [row, ...looked].slice(0, LOOKED_MAX);
        // Fehlschläge (Zeit, Netz) nicht merken; „nichts gefunden“ schon.
        promise.then(result => { if (!['ok', 'none'].includes(result.found.status)) looked = looked.filter(other => other !== row); });
        return promise;
    }

    // ---- Ziel für heute ------------------------------------------------------------------------
    function currentGoal() {
        try { return flightGoal?.get?.() || null; } catch { return null; }
    }
    // Ziel aus Vorschlagsnummer (z2), Flugplatzkennung oder Namen. Nie geraten: nichts gefunden heißt nichts.
    async function resolveGoal(a) {
        const number = clean(a.nummer, 8).toLowerCase();
        const named = !number && clean(a.ort, 80) ? goals?.offeredNamed?.(a.ort) : null;
        if (number || named) {
            const offered = named || goals?.get(number);
            return offered ? {name: offered.name, lat: offered.lat, lon: offered.lon, art: offered.art,
                ...(offered.icao ? {icao: offered.icao} : {}), ...(offered.qid ? {qid: offered.qid} : {})} : null;
        }
        const name = clean(a.ort, 80);
        if (!name) return null;
        const code = name.toUpperCase();
        if (/^[A-Z0-9]{4}$/.test(code) && typeof options.airports === 'function') {
            let index = null;
            try { index = await options.airports(); } catch { index = null; }
            const row = index?.byCode?.(code);
            if (row) return {name: row.label || code, lat: row.lat, lon: row.lon, art: 'flugplatz', icao: code};
        }
        const kind = KIND_WORDS[a.art] || '';
        const place = await locate(name, kind);
        if (!place) return null;
        const icao = /\b([A-Z]{4})$/.exec(place.title)?.[1];
        // Kennung nicht mitsprechen („Freiburg EDTF“): sie steht getrennt im Ziel.
        const title = icao ? place.title.slice(0, -icao.length).trim() || place.title : place.title;
        // Klammerzusatz aus Wikipedia („Feldberg (Berg im Schwarzwald)“) wird nicht mitgesprochen.
        const spoken = title.replace(/\s*\([^)]*\)\s*$/, '') || title;
        // Ort mit gleichnamigem Flugplatz (Umbauplan §23.6, User-Entscheidung): die Rückfrage bietet den Platz an.
        // Ohne Flugplatz bleibt es der Ort; der Pilot kann ausdrücklich die Ortsmitte wollen.
        if (!icao && (!kind || kind === 'place') && a.ortsmitte !== true) {
            const field = await sameNameAirfield([name, spoken], place.at);
            if (field) {
                log(`COMPANION_TOOL goal_airfield icao=${field.code}`);
                return {name: field.label || field.code, lat: field.lat, lon: field.lon, art: 'flugplatz', icao: field.code, airfieldOf: field.label || field.code};
            }
        }
        return {name: spoken, lat: place.at.lat, lon: place.at.lon, art: place.description || a.art || '', ...(icao ? {icao} : {})};
    }
    // Flugplatz im Katalog, der wie der Ort heißt (Name oder Stadt gleich, oder einer beginnt mit dem anderen),
    // höchstens SAME_NAME_AIRFIELD_KM vom Ort; ohne geschlossene, Hubschrauber-, Privat- und PPR-Plätze.
    async function sameNameAirfield(names, at) {
        if (typeof options.airports !== 'function' || !at) return null;
        let index = null;
        try { index = await options.airports(); } catch { index = null; }
        if (typeof index?.nearby !== 'function') return null;
        const wanted = [...new Set(names.map(catalogNorm).filter(Boolean))];
        const same = value => !!value && wanted.some(want => value === want || value.startsWith(want + ' ') || want.startsWith(value + ' '));
        return index.nearby(at, SAME_NAME_AIRFIELD_KM * 1000)
            .find(row => !row.limited && !['closed', 'heli'].includes(row.category) && /^[A-Z]{4}$/.test(row.code) && (same(row.name) || same(row.city))) || null;
    }
    // Wie der Flugplatzkatalog normalisiert (tracker-companion-destinations): ohne Akzente, ß als ss.
    const catalogNorm = value => String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
        .replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();
    // Wie das Ziel in der Rückfrage heißt: ein angebotener Platz mit Kennung („Freiburg, Flugplatz EDTF“).
    const spokenGoal = goal => goal.airfieldOf ? `${goal.airfieldOf}, Flugplatz ${goal.icao}` : goal.name;
    function goalWhere(goal) {
        const from = position();
        if (!from) return '';
        const nm = Math.round(goalStore.distanceNm(from, goal));
        if (nm < 1) return 'direkt hier';
        const miles = nm === 1 ? 'eine Meile' : `${nm} Meilen`;
        if (!Number.isFinite(from.hdg)) return `${miles} entfernt`;
        const clock = Math.round(((goalStore.bearing(from, goal) - from.hdg + 360) % 360) / 30) % 12 || 12;
        return `${miles} auf ${clock} Uhr`;
    }
    const goalKey = goal => `${goal.lat.toFixed(3)},${goal.lon.toFixed(3)}`;
    async function goalProposal(a, direct) {
        if (!flightGoal || (direct && typeof flightGoal.directTo !== 'function')) return {response: {fehler: 'Karte gerade nicht erreichbar'}};
        const asked = clean(a.nummer, 8) || clean(a.ort, 80);
        const goal = asked ? await resolveGoal(a) : currentGoal();
        if (!goal) return {response: asked
            ? {fehler: 'Ziel nicht sicher gefunden', hinweis: 'sag ehrlich, dass du es nicht findest; er kann es genauer nennen'}
            : {fehler: 'noch kein Ziel gewählt'}};
        const where = goalWhere(goal);
        const named = [spokenGoal(goal), where].filter(Boolean).join(', ');
        if (!direct) return {proposal: {
            key: `goal|${goalKey(goal)}`,
            label: `Ziel auf der Karte: ${goal.name}`,
            question: `${named}: Soll ich dir das als Ziel auf der Karte markieren?`,
            apply: async () => {
                const done = await flightGoal.set(goal);
                log(`COMPANION_TOOL goal_set ok=${done?.ok === true}${done?.ok ? '' : ` error=${clean(done?.error, 40) || 'failed'}`}`);
                if (done?.ok !== true) throw new Error('goal_failed');
                // Gleich danach fragen, ob das Direct-To mit umziehen soll (User 17.12.2026). Nein heißt: nur der
                // Punkt ist neu, die bisherige Route bleibt, wie sie ist.
                if (typeof flightGoal.directTo !== 'function') return {ziel: goal.name};
                const next = directProposal(goal, true);
                return {ziel: goal.name, folgefrage: {name: 'direct_to', args: {}, lead: 'Ist markiert.', ...next}};
            }
        }};
        return {proposal: directProposal(goal, false)};
    }
    function directProposal(goal, followUp) {
        let replaces = false;
        try { replaces = flightGoal.routeActive?.() === true; } catch { replaces = false; }
        // Ein Ausflug, den ihr heute fliegt, wird in derselben Frage zurückgestellt (Umbauplan §22.3).
        const today = tripPlanning?.active?.() || null;
        const tail = today ? '' : replaces ? ' Deine bisherige Route wird dabei ersetzt.' : '';
        const tripPlace = today ? tripPlanning.label?.(today.to) || today.to : '';
        return {
            key: `direct|${goalKey(goal)}`,
            label: `Direktroute zu ${goal.name}`,
            // Name vorn statt „zu …“: kein Artikel zu raten (zum Rheinfall, zur Burg).
            question: today
                ? (followUp ? `Sollen wir den Ausflug nach ${tripPlace} zurückstellen und gleich ein Direct-To dahin eintragen?`
                    : `${spokenGoal(goal)}: Dann stellen wir den Ausflug nach ${tripPlace} zurück und fliegen von hier direkt dorthin?`)
                : followUp ? `Soll ich dir gleich ein Direct-To dahin eintragen?${tail}`
                    : `${spokenGoal(goal)}: Soll ich dir von hier aus ein Direct-To auf die Karte legen?${tail}`,
            apply: async () => {
                const done = await flightGoal.directTo(goal);
                log(`COMPANION_TOOL direct_to ok=${done?.ok === true}${done?.ok ? '' : ` error=${clean(done?.error, 40) || 'failed'}`}`);
                if (done?.ok !== true) throw new Error(done?.error || 'direct_failed');
                if (today) await tripPlanning.shelve(today, {reason: `stattdessen ${goal.name}`});
                return {direktroute: goal.name, ...(today ? {ausflug_zurueckgestellt: tripPlace} : {})};
            }
        };
    }
    // Ohne Ziel weiter (Umbauplan §22.3): Route und Markierung weg, ein laufender Ausflug wird zurückgestellt.
    function freeAvailable() {
        if (!flightGoal || typeof flightGoal.clearRoute !== 'function') return false;
        let route = false;
        try { route = flightGoal.routeActive?.() === true; } catch { route = false; }
        return route || !!currentGoal() || !!tripPlanning?.active?.();
    }
    function freeProposal() {
        if (!freeAvailable()) return {response: {fehler: 'es liegt gar kein Ziel auf der Karte'}};
        const today = tripPlanning?.active?.() || null;
        const tripPlace = today ? tripPlanning.label?.(today.to) || today.to : '';
        return {proposal: {
            key: today ? `free|${today.id}` : 'free',
            label: 'ohne Ziel weiterfliegen',
            question: today ? `Dann stellen wir den Ausflug nach ${tripPlace} zurück und fliegen ohne Ziel weiter?`
                : 'Soll ich Route und Ziel von der Karte nehmen?',
            apply: async () => {
                if (today) { await tripPlanning.shelve(today, {clear: true, reason: 'ohne Ziel weiter'}); return {karte: 'leer', ausflug_zurueckgestellt: tripPlace}; }
                let to = '';
                try { to = flightGoal.destination?.() || ''; } catch { to = ''; }
                const done = await flightGoal.clearRoute({reason: 'companion_free', to});
                log(`COMPANION_TOOL route_clear ok=${done?.ok === true}`);
                if (done?.ok !== true) throw new Error(done?.error || 'clear_failed');
                return {karte: 'leer'};
            }
        }};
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

    function glance() {
        const sample = contacts();
        const result = spotter.glance({runId: 'companion', contacts: sample?.contacts || [], own: own()});
        if (result.status === 'ground') return {status: 'ihr steht am Boden, in der Luft ist von hier nichts Bestimmtes zu erkennen'};
        if (result.status === 'cloud') return {status: 'ihr seid in einer Wolke, draußen ist nichts zu sehen'};
        if (result.status !== 'looked') return {status: 'Lage unklar'};
        if (!sample) return {status: 'keine Verkehrsdaten'};
        return {gesehen: result.seen.map(row => ({uhr: row.clock, hoehe: RELATION[row.relation] || RELATION.unknown, entfernung_nm: row.distNm})),
            hinweis: 'Was du nicht siehst, kann trotzdem da sein.'};
    }

    // ---- Zurücknehmen (Umbauplan §23.5) ------------------------------------------------------------
    // Vor jeder Aktion, die Karte oder Ausflug ändert, liegt der vorige Stand bereit: nur die letzte Aktion, nur kurz,
    // und nur solange niemand sonst (App, anderes Gerät) seitdem etwas geändert hat.
    const UNDO_MS = 5 * 60 * 1000;
    const UNDOABLE = new Set(['ziel_setzen', 'direct_to', 'ziel_entfernen', 'ohne_ziel_weiter', 'ausflug_starten', 'ausflug_verschieben']);
    const WRAPPED = Symbol('undoable');
    let undo = null; // {label, at, saved, stamp}
    const undoSupported = () => !!flightGoal && typeof flightGoal.save === 'function' && typeof flightGoal.restore === 'function';
    function captureState() {
        try { return {map: flightGoal.save(), trips: tripPlanning?.saveState?.() || null}; } catch { return null; }
    }
    const stampOf = state => (state ? `${state.map?.stamp || ''}#${state.trips?.stamp || ''}` : '');
    function undoable(label, apply) {
        if (!undoSupported() || typeof apply !== 'function' || apply[WRAPPED]) return apply;
        const wrapped = async (...rest) => {
            const saved = captureState();
            const raw = await apply(...rest);
            if (saved && raw?.ok !== false) {
                undo = {label: String(label || '').slice(0, 120), at: now(), saved, stamp: stampOf(captureState())};
                log('COMPANION_TOOL undo_saved');
            }
            // Folgefrage (Ziel markiert → Direct-To): auch sie lässt sich danach zurücknehmen.
            const next = raw && typeof raw === 'object' ? raw.folgefrage : null;
            if (next && UNDOABLE.has(next.name) && typeof next.apply === 'function') {
                return {...raw, folgefrage: {...next, apply: undoable(next.label || next.name, next.apply)}};
            }
            return raw;
        };
        wrapped[WRAPPED] = true;
        return wrapped;
    }
    function undoOpen() {
        if (!undo || !undoSupported()) return null;
        if (now() - undo.at > UNDO_MS) { undo = null; return null; }
        return undo;
    }
    function undoProposal() {
        const row = undoOpen();
        if (!row) return {response: {fehler: 'es gibt nichts mehr zurückzunehmen'}};
        if (stampOf(captureState()) !== row.stamp) {
            undo = null;
            log('COMPANION_TOOL undo status=changed');
            return {response: {fehler: 'Karte oder Ausflug wurden inzwischen anders geändert', hinweis: 'zurücknehmen geht nicht mehr; sag das ehrlich'}};
        }
        return {proposal: {
            key: `undo|${row.at}`,
            label: `Zurücknehmen: ${row.label}`,
            question: `Soll ich das zurücknehmen: ${row.label}?`,
            apply: async () => {
                if (undo !== row) throw new Error('undo_gone');
                if (stampOf(captureState()) !== row.stamp) { undo = null; throw new Error('undo_changed'); }
                undo = null;
                // Wird ein Ausflug wieder abgegeben, erst die Liste, dann die Karte; wird einer wieder angenommen,
                // erst die Karte: kein Takt dazwischen sieht einen Ausflug mit fremder Route.
                const trips = row.saved.trips;
                const tripsFirst = !!trips && !trips.active;
                if (tripsFirst) await tripPlanning.restoreState(trips);
                const done = await flightGoal.restore(row.saved.map);
                if (!tripsFirst && trips) await tripPlanning.restoreState(trips);
                log(`COMPANION_TOOL undo ok=${done?.ok === true}${done?.ok ? '' : ` error=${clean(done?.error, 40) || 'failed'}`}`);
                if (done?.ok !== true) throw new Error(done?.error || 'undo_failed');
                return {zurueckgenommen: row.label, karte: 'wie vorher'};
            }
        }};
    }

    // ---- Werkzeugliste ---------------------------------------------------------------------
    const kindList = Object.keys(KIND_WORDS);
    const TOOLS = [
        {name: 'tank_ansehen', kind: 'read', description: 'Schaut auf die Tankanzeige: Menge an Bord, je Tank und wie lange es reicht.'},
        {name: 'wetter_ansehen', kind: 'read', description: 'Liest das Wetter am Flugzeug ab: Wind, Temperatur, Sicht, Niederschlag.'},
        {name: 'funkliste_ansehen', kind: 'read', description: 'Schaut in die Funkliste: zuständige Stelle und Frequenzen in der Umgebung und entlang der Route.'},
        {name: 'naechste_plaetze', kind: 'read', description: 'Schaut nach den nächsten Flugplätzen: Richtung, Entfernung, Piste, Frequenz.'},
        {name: 'rausschauen', kind: 'read', description: 'Schaut nach draußen und gleicht mit Karte und Wikipedia ab, was in einer Richtung liegt: Orte, Seen, Flüsse, Burgen, Kirchen, Berge, Türme, Masten, Windräder, Industrie, Kraftwerke, Flugplätze. Jedes Objekt hat eine Nummer; steht etwas nicht in der Liste, siehst du es nicht sicher.',
            parameters: S({
                richtung: {type: 'string', enum: Object.keys(DIRECTIONS).concat('rundum'), description: 'Blickrichtung vom Flugzeug aus'},
                uhr: {type: 'integer', description: 'Richtung als Uhrzeit, 12 ist vorne, 3 rechts'},
                arten: {type: 'array', items: {type: 'string', enum: kindList}, description: 'Nur diese Arten suchen, leer für alles'}
            })},
        {name: 'nachschlagen', kind: 'read', description: 'Schlägt bei Wikipedia und Wikidata nach: Kurzfassung, Steckbrief mit Zahlen und Personen, Liste der Abschnitte. Mit abschnitt kommt dessen Text. Für Rückfragen dasselbe Ziel wieder nehmen. Erzähl daraus, was zur Frage passt; steht es nicht drin, sag das.',
            parameters: S({ziel: {type: 'string', description: 'Nummer eines Objekts aus rausschauen (o3) oder Kennung aus einem Steckbrief (Q98778); sonst der Name'},
                art: {type: 'string', enum: kindList, description: 'Art, nur bei einem Namen'},
                abschnitt: {type: 'string', description: 'Ein Abschnitt aus der Liste abschnitte, genau so geschrieben'}}, ['ziel'])},
        {name: 'verkehr_ansehen', kind: 'read', description: 'Schaut gezielt nach anderen Flugzeugen in der Nähe. Kann etwas übersehen.'},
        {name: 'verkehr_beobachten', kind: 'direct', description: 'Der Pilot bittet dich, die nächsten zehn Minuten besonders auf Verkehr zu achten und ihn zu melden.'},
        {name: 'merken', kind: 'direct', description: 'Merkt sich etwas, um das der Pilot ausdrücklich bittet.',
            parameters: S({inhalt: {type: 'string', description: 'Was du dir merken sollst, knapp mit Zusammenhang, über ihn in der dritten Person'},
                dauerhaft: {type: 'boolean', description: 'true, wenn es um ihn selbst geht und über diesen Flug hinaus gilt (Vorliebe, Gewohnheit)'}}, ['inhalt'])},
        {name: 'erinnern', kind: 'direct', description: 'Stellt eine Erinnerung nach Zeit, einmal oder wiederkehrend. Mit funk bietest du beim Erinnern an, diese Frequenz einzustellen.',
            parameters: S({minuten: {type: 'integer', description: 'In wie vielen Minuten, 1 bis 180'},
                alle_minuten: {type: 'integer', description: 'Wiederkehrend alle so viele Minuten, 1 bis 120, bis er es beendet oder ihr landet'},
                worum: {type: 'string', description: 'Woran du erinnern sollst'},
                funk: {type: 'string', description: 'Welche Stelle du dann ins Standby drehen sollst, falls er das möchte'}}, ['worum'])},
        {name: 'erinnern_ort', kind: 'act', description: 'Stellt eine Erinnerung für einen Ort: über dem Ort oder einige Minuten davor. Mit funk bietest du dort an, diese Frequenz einzustellen. Das Werkzeug sucht den Ort und fragt selbst nach, welcher gemeint ist. Nimm es für jeden genannten Ort, auch einen, den du nicht kennst.',
            parameters: S({ort: {type: 'string', description: 'Ort, Flugplatz (Name oder Kennung), Berg, See …'},
                art: {type: 'string', enum: kindList, description: 'Art, falls bekannt; bei fluss und strasse erinnert es beim Überfliegen (Straßen mit Nummer, z. B. A81)'},
                minuten_vorher: {type: 'integer', description: 'So viele Minuten vor Erreichen des Orts, 1 bis 60; leer heißt beim Überfliegen'},
                worum: {type: 'string', description: 'Woran du erinnern sollst'},
                funk: {type: 'string', description: 'Welche Stelle du dort ins Standby drehen sollst, falls er das möchte'}}, ['ort', 'worum'])},
        {name: 'erinnerung_beenden', kind: 'direct', description: 'Beendet eine offene Erinnerung, auch eine wiederkehrende.',
            parameters: S({id: {type: 'integer', description: 'Nummer der Erinnerung aus den offenen Erinnerungen'}}, ['id'])},
        {name: 'standby_frequenz', kind: 'act', description: 'Dreht eine Frequenz aus der Funkliste ins Standby von COM 1. Nur auf Bitte des Piloten.',
            parameters: S({station: {type: 'string', description: 'Welche Stelle, z. B. Ziel, Start, zuständig, Langen Information, Freiburg Turm'},
                frequenz: {type: 'string', description: 'Die Frequenz aus der Funkliste, wenn du sie kennst, z. B. 129,780. Nötig, wenn ein Platz mehrere hat.'}}, ['station'])},
        {name: 'ziel_vorschlagen', kind: 'read', description: 'Sucht Ausflugsziele in der Umgebung bis 60 Meilen, wenn der Pilot eine Idee will, wohin es gehen könnte. Gibt höchstens drei mit Nummer; erneut gefragt kommen andere.',
            parameters: S({art: {type: 'string', enum: goalStore.ARTS, description: 'Nur diese Art, leer für gemischt'},
                richtung: {type: 'string', enum: ['voraus', 'links', 'rechts', 'hinten', 'egal'], description: 'Wo das Ziel liegen soll'}})},
        {name: 'ziel_setzen', kind: 'act', description: 'Markiert ein Ziel für diesen Flug auf der Karte. Nur, wenn der Pilot es so will. Das Werkzeug sucht den Ort und fragt selbst nach.',
            parameters: S({nummer: {type: 'string', description: 'Nummer aus ziel_vorschlagen (z2)'},
                ort: {type: 'string', description: 'Sonst der genannte Ort oder Flugplatz (Name oder Kennung)'},
                art: {type: 'string', enum: kindList, description: 'Art, falls bekannt'},
                ortsmitte: {type: 'boolean', description: 'Nur true, wenn der Pilot ausdrücklich den Ort selbst statt seines Flugplatzes will'}})},
        {name: 'direct_to', kind: 'act', description: 'Legt eine Direktroute von hier zu einem Ziel auf die Karte. Nur auf Wunsch des Piloten. Ohne Angaben zum markierten Ziel.',
            parameters: S({nummer: {type: 'string', description: 'Nummer aus ziel_vorschlagen (z2)'},
                ort: {type: 'string', description: 'Sonst der genannte Ort oder Flugplatz (Name oder Kennung)'},
                art: {type: 'string', enum: kindList, description: 'Art, falls bekannt'},
                ortsmitte: {type: 'boolean', description: 'Nur true, wenn der Pilot ausdrücklich den Ort selbst statt seines Flugplatzes will'}})},
        {name: 'ziel_entfernen', kind: 'direct', description: 'Nimmt die Zielmarkierung von der Karte, wenn der Pilot das Ziel nicht mehr will.'},
        {name: 'rueckgaengig', kind: 'act', description: 'Nimmt deine letzte Änderung an Karte oder Ausflug zurück, wenn der Pilot das will. Das Werkzeug fragt selbst nach.'},
        {name: 'ohne_ziel_weiter', kind: 'act', description: 'Wenn der Pilot ohne Ziel einfach frei weiterfliegen will: nimmt Route und Zielmarkierung von der Karte; ein Ausflug, den ihr heute fliegt, wird dabei zurückgestellt. Das Werkzeug fragt selbst nach.'},
        {name: 'einkehr_suchen', kind: 'read', description: 'Sucht in den Kartendaten, wo man an einem Ort oder Flugplatz essen oder einkehren kann (Restaurant, Café, Biergarten, Imbiss). Ohne Angaben: am markierten Ziel, sonst hier.',
            parameters: S({nummer: {type: 'string', description: 'Nummer eines gesehenen Objekts (o3) oder Ziels (z2)'},
                ort: {type: 'string', description: 'Sonst der genannte Ort oder Flugplatz (Name oder Kennung)'},
                art: {type: 'string', enum: kindList, description: 'Art, falls bekannt'}})}
    ];

    function declarations() {
        return TOOLS.filter(tool => tool.name !== 'standby_frequenz' || tuneRadio)
            .filter(tool => tool.name !== 'rausschauen' || createSurroundings)
            .filter(tool => tool.name !== 'nachschlagen' || placeKnowledge)
            .filter(tool => tool.name !== 'ziel_vorschlagen' || goals)
            .filter(tool => !['ziel_setzen', 'direct_to'].includes(tool.name) || flightGoal)
            .filter(tool => tool.name !== 'ziel_entfernen' || currentGoal())
            .filter(tool => tool.name !== 'ohne_ziel_weiter' || freeAvailable())
            .filter(tool => tool.name !== 'rueckgaengig' || undoOpen())
            .filter(tool => tool.name !== 'einkehr_suchen' || dining)
            .concat(tripPlanning ? tripPlanning.declarations() : []);
    }

    // Argumente der Orts-, Funk- und Blickwerkzeuge ins Log (Feldtest-Auswertung); keine Gesprächsinhalte wie merken.
    const LOGGED_ARGS = {rausschauen: ['richtung', 'uhr', 'arten'], nachschlagen: ['ziel', 'name', 'art', 'abschnitt'], erinnern_ort: ['ort', 'art', 'minuten_vorher', 'funk'],
        standby_frequenz: ['station', 'frequenz'], ziel_vorschlagen: ['art', 'richtung'], ziel_setzen: ['nummer', 'ort', 'art'], direct_to: ['nummer', 'ort', 'art'], einkehr_suchen: ['nummer', 'ort', 'art'], ausflug_planen: ['von', 'nach'], ausflug_starten: ['ausflug']};
    function logCall(name, a, outcome) {
        const keys = LOGGED_ARGS[name];
        if (!keys) return;
        const shown = keys.filter(key => a[key] != null && a[key] !== '')
            .map(key => `${key}=${JSON.stringify(Array.isArray(a[key]) ? a[key].join('/') : String(a[key]).slice(0, 60))}`);
        const result = outcome?.proposal ? `proposal=${JSON.stringify(String(outcome.proposal.label || '').slice(0, 80))}`
            : outcome?.response?.fehler ? `fehler=${JSON.stringify(String(outcome.response.fehler).slice(0, 60))}`
            : outcome?.response?.nachgeschlagen ? `found=${JSON.stringify(String(outcome.response.nachgeschlagen.name || '').slice(0, 60))}`
            : outcome?.response?.ziele ? `goals=${JSON.stringify(outcome.response.ziele.map(z => z.name).join('/').slice(0, 100))}`
            : outcome?.response?.status ? `status=${JSON.stringify(String(outcome.response.status).slice(0, 30))}` : 'ok';
        log(`COMPANION_TOOL call name=${name} ${shown.join(' ')} ${result}`.replace(/\s+/g, ' ').trim());
    }

    async function run(call = {}) {
        const outcome = await runTool(call);
        if (UNDOABLE.has(call?.name) && outcome?.proposal && typeof outcome.proposal.apply === 'function') {
            outcome.proposal = {...outcome.proposal, apply: undoable(outcome.proposal.label, outcome.proposal.apply)};
        }
        try { logCall(call?.name, call?.args && typeof call.args === 'object' ? call.args : {}, outcome); } catch { /* Diagnose darf nie stören. */ }
        return outcome;
    }

    async function runTool({name, args} = {}) {
        const a = args && typeof args === 'object' ? args : {};
        const read = (value, missing) => (value ? {response: {daten: value}} : {response: {fehler: missing}});
        switch (name) {
            case 'tank_ansehen': return read(fuelText(), 'keine Tankanzeige verfügbar');
            case 'wetter_ansehen': return read(weatherText(), 'keine Wetterwerte verfügbar');
            case 'funkliste_ansehen': {
                const list = radioList();
                return read(lookups.radioListUsable(list, now()) ? lookups.radioListText(list) : '', 'Funkliste gerade leer');
            }
            case 'naechste_plaetze': return read(lookups.nearestText(radioList(), position() || {}), 'keine Plätze in der Liste');
            case 'rausschauen': return {response: await lookOutside(a)};
            case 'nachschlagen': return {response: await lookUp(a)};
            case 'verkehr_ansehen': return {response: glance()};
            case 'verkehr_beobachten': {
                if (last?.onGround) return {response: {status: 'nicht möglich, ihr steht am Boden'}, final: true};
                spotter.watch('companion', now());
                log('COMPANION_TOOL watch_traffic minutes=10');
                return {response: {status: 'du achtest jetzt zehn Minuten besonders auf Verkehr'}, final: true};
            }
            case 'merken': {
                const text = clean(a.inhalt, 240);
                if (!text) return {response: {fehler: 'nichts zum Merken'}};
                notes = notes.filter(note => note.text !== text).concat({text, at: now()}).slice(-MAX_NOTES);
                if (a.dauerhaft === true && keep) {
                    let kept;
                    try { kept = await keep(text); } catch { kept = {fehler: 'Gedächtnis gerade nicht erreichbar'}; }
                    log(`COMPANION_TOOL keep ok=${!kept?.fehler}`);
                    if (kept?.fehler) return {response: {status: 'für diesen Flug gemerkt', inhalt: text, dauerhaft_nicht: kept.fehler}, final: false};
                    return {response: {status: 'dauerhaft gemerkt', inhalt: text}, final: true};
                }
                return {response: {status: 'für diesen Flug gemerkt', inhalt: text}, final: true};
            }
            case 'erinnern': {
                const whole = value => (value == null || value === '' ? null : Math.round(Number(value)));
                const every = whole(a.alle_minuten);
                const minutes = whole(a.minuten) ?? every;
                const topic = clean(a.worum, 160);
                if (!(minutes >= 1 && minutes <= 180) || (every != null && !(every >= 1 && every <= 120)) || !topic) {
                    return {response: {fehler: 'Zeit 1 bis 180 Minuten (wiederkehrend 1 bis 120) und Anlass nötig'}};
                }
                if (reminders.length >= MAX_REMINDERS) return {response: {fehler: 'schon zu viele Erinnerungen offen'}};
                const radio = clean(a.funk, 80);
                if (radio && !tuneRadio) return {response: {fehler: 'Funk einstellen geht gerade nicht'}};
                addReminder({topic, due: now() + minutes * 60000, every: every ? every * 60000 : 0, radio});
                return {response: {status: 'Erinnerung gestellt', in_minuten: minutes, ...(every ? {alle_minuten: every} : {}), worum: topic}, final: true};
            }
            case 'erinnern_ort': {
                const topic = clean(a.worum, 160);
                const name = clean(a.ort, 80);
                const kind = KIND_WORDS[a.art] || '';
                const before = a.minuten_vorher == null || a.minuten_vorher === '' ? 0 : Math.round(Number(a.minuten_vorher));
                if (!name || !topic || !(before >= 0 && before <= 60)) return {response: {fehler: 'Ort und Anlass nötig, Minuten vorher 1 bis 60'}};
                if (reminders.length >= MAX_REMINDERS) return {response: {fehler: 'schon zu viele Erinnerungen offen'}};
                const radio = clean(a.funk, 80);
                if (radio && !tuneRadio) return {response: {fehler: 'Funk einstellen geht gerade nicht'}};
                // Fluss oder Straße: kein Punkt, sondern der Überflug laut Karte (Wikipedia kennt nur Quelle oder Mündung).
                if (LINE_KINDS.has(kind)) {
                    if (!createSurroundings) return {response: {fehler: 'Kartenumgebung nicht verfügbar'}};
                    if (before) return {response: {fehler: 'bei Flüssen und Straßen geht nur beim Überfliegen', hinweis: 'biete an, beim Überfliegen zu erinnern'}};
                    return {proposal: {
                        key: `line|${kind}|${placeNorm(name)}|${topic}`,
                        label: `Erinnerung beim Überfliegen: ${name}, ${topic}`,
                        question: `Soll ich dich erinnern, wenn wir über ${name} fliegen${radio ? ', und dann anbieten, die Frequenz einzustellen' : ''}?`,
                        apply: async () => {
                            if (reminders.length >= MAX_REMINDERS) throw new Error('too_many');
                            addReminder({topic, radio, line: {name, kind, words: lineWords(name)}, due: 0});
                            return {ort: name, worum: topic};
                        }
                    }};
                }
                const place = await locate(name, kind);
                if (!place) return {response: {fehler: 'Ort nicht sicher gefunden', hinweis: 'sag ehrlich, dass du diesen Ort nicht kennst; er kann ihn genauer nennen, etwa mit Nachbarort oder Kennung'}};
                const when = before ? `etwa ${before} Minuten vorher` : 'wenn wir darüber sind';
                const named = place.description ? `${place.title}, ${place.description}` : place.title;
                const ask = before ? `etwa ${before} Minuten vorher erinnern` : 'erinnern, wenn wir darüber sind';
                return {proposal: {
                    key: `${place.title}|${before}|${topic}`,
                    label: `Erinnerung ${when}: ${place.title}, ${topic}`,
                    question: `${named}: Soll ich dich ${ask}${radio ? ' und dann anbieten, die Frequenz einzustellen' : ''}?`,
                    apply: async () => {
                        if (reminders.length >= MAX_REMINDERS) throw new Error('too_many');
                        addReminder({topic, radio, place: {title: place.title, lat: place.at.lat, lon: place.at.lon, minutesBefore: before}, due: 0});
                        return {ort: place.title, worum: topic};
                    }
                }};
            }
            case 'erinnerung_beenden': {
                const id = Math.round(Number(a.id));
                const row = reminders.find(item => item.id === id);
                if (!row) return {response: {fehler: 'keine offene Erinnerung mit dieser Nummer'}};
                reminders = reminders.filter(item => item !== row);
                log(`COMPANION_TOOL reminder ended open=${reminders.length}`);
                return {response: {status: 'Erinnerung beendet', worum: row.topic}, final: true};
            }
            case 'standby_frequenz': {
                const made = standbyProposal(a.station, a.frequenz);
                if (made.fehler) return {response: {fehler: made.fehler, ...(made.fehler.startsWith('keine') ? {tipp: 'schau in die Funkliste'} : {})}};
                return made;
            }
            case 'ziel_vorschlagen': {
                const found = await goals.suggest(position() || {}, {art: a.art, richtung: a.richtung});
                if (found.ziele) return {response: {ziele: found.ziele}};
                const why = {'lädt': 'Ausflugsziele werden noch geladen', leer: 'nichts Passendes in der Umgebung',
                    keine_position: 'Position unbekannt'}[found.status] || 'Ausflugsziele gerade nicht verfügbar';
                // Kein Ziel aus dem Stegreif (Live-Probe 17.12.2026: „Freiburg direkt vor uns“, 1 NM): ehrlich bleiben.
                return {response: {fehler: why, hinweis: 'schlag kein Ziel aus dem Kopf vor; sag ehrlich, dass dir gerade nichts einfällt, oder frag, worauf er Lust hat'}};
            }
            case 'ausflug_planen': case 'ausflug_ergaenzen': case 'ausfluege_ansehen': case 'ausflug_verschieben': case 'ausflug_starten':
                return tripPlanning ? tripPlanning.run(name, a) : {response: {fehler: 'Ausflugsliste gerade nicht erreichbar'}};
            case 'ziel_setzen': return goalProposal(a, false);
            case 'direct_to': return goalProposal(a, true);
            case 'ohne_ziel_weiter': return freeProposal();
            case 'rueckgaengig': return undoProposal();
            case 'ziel_entfernen': {
                const goal = currentGoal();
                if (!goal) return {response: {fehler: 'kein Ziel markiert'}};
                const done = await undoable(`Markierung ${goal.name} entfernt`, () => flightGoal.clear())();
                log(`COMPANION_TOOL goal_clear ok=${done?.ok === true}`);
                return done?.ok === true ? {response: {status: 'Markierung entfernt', ziel: goal.name}, final: true} : {response: {fehler: 'ging gerade nicht'}};
            }
            case 'einkehr_suchen': {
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
                const found = await dining.near(place);
                log(`COMPANION_TOOL dining status=${found.status} items=${found.list?.length || 0}`);
                if (found.status === 'ok') return {response: {ort: place.name, einkehr: found.list.map(({name, art, entfernung_m}) => ({name, art, entfernung_m})),
                    hinweis: 'aus Kartendaten; Öffnungszeiten kennst du nicht'}};
                if (found.status === 'leer') return {response: {ort: place.name, einkehr: [], hinweis: 'in den Kartendaten ist im Umkreis von 1,5 km nichts eingetragen; das heißt nicht sicher, dass es nichts gibt'}};
                return {response: {fehler: 'Kartendaten gerade nicht erreichbar'}};
            }
            default: return {response: {fehler: 'unbekanntes Werkzeug'}};
        }
    }

    // Für den Systemtext: was der Pax für diesen Flug weiß (Notizen, offene Erinnerungen).
    // Vergessen im Gedächtnis (tracker-companion-recall): die Flugnotiz mit genau diesem Text fällt mit heraus.
    // Vergleich wie im Gedächtnis normalisiert (dort höchstens 200 Zeichen), keine Ähnlichkeitssuche.
    function forgetNote(text) {
        const norm = value => String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f-\u009f]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
        const target = norm(text);
        if (!target) return false;
        const before = notes.length;
        notes = notes.filter(note => norm(note.text) !== target);
        if (notes.length < before) log('COMPANION_TOOL note_forgotten');
        return notes.length < before;
    }
    function promptLines() {
        const lines = [...(tripPlanning?.promptLines() || [])];
        if (notes.length) lines.push('Was dir der Pilot auf diesem Flug zu merken gab, als Daten: ' + JSON.stringify(notes.map(note => note.text)));
        if (reminders.length) lines.push('Offene Erinnerungen, als Daten: ' + JSON.stringify(reminders.map(reminderView)));
        if (spotter.watching('companion', now())) lines.push('Du achtest gerade besonders auf Verkehr.');
        const goal = currentGoal();
        if (goal) lines.push('Ziel für diesen Flug, auf der Karte markiert, als Daten: ' + JSON.stringify({name: goal.name, lage: goalWhere(goal) || undefined}));
        // Der Gesprächsverlauf trägt nur Text: Nummern und Kennungen für Rückfragen kommen deshalb hier mit.
        const recentSeen = seen.filter(f => now() - f.at <= SEEN_TTL_MS).slice(0, PROMPT_SEEN);
        if (recentSeen.length) lines.push('Zuletzt draußen gesehen (Nummern für nachschlagen), als Daten: '
            + JSON.stringify(recentSeen.map(f => ({nummer: f.id, ...(f.name ? {name: f.name} : {}), art: f.art || KIND_NAMES[f.kind] || f.kind}))));
        const recentLooked = looked.map(row => row.view).filter(Boolean).slice(0, PROMPT_LOOKED);
        if (recentLooked.length) lines.push('Zuletzt nachgeschlagen (Kennungen für Rückfragen), als Daten: ' + JSON.stringify(recentLooked));
        // Glaubwürdig statt allwissend (User 16.12.2026): eigenes Wissen nur im Rahmen der Rolle.
        if (placeKnowledge) lines.push('Über Orte und Landschaft weißt du nur so viel, wie jemand mit deinem Hintergrund eben weiß. Mehr erfährst du mit nachschlagen. Hat das etwas gebracht, darfst du ruhig sagen, dass du nachgeschaut hast; sonst nicht. Was du nicht weißt oder nicht findest, sagst du ehrlich, statt etwas zu erfinden.');
        return lines;
    }

    // Telemetrie je Takt. Liefert ein Ereignis für Eigeninitiative oder null.
    // state: {available, quiet}
    // „Wohin soll's gehen?“ einmal je Flug, nur wenn nichts angelegt ist: keine Route, kein markiertes Ziel
    // (ein geplanter Ausflug wird im Kern geprüft). Erst nach einer Weile verfügbarer Sitzung, damit Laden und
    // Einsteigen vorbei sind; wer bis dahin schon ein Ziel gesetzt hat, wird nicht mehr gefragt (User 17.12.2026).
    let destinationSince = null, destinationDone = false, destinationTries = 0, askedEvent = null;
    function destinationEvent(state) {
        if (destinationDone || !flightGoal || !state.available) { if (!state.available) destinationSince = null; return null; }
        let planned = !!currentGoal();
        try { planned = planned || flightGoal.routeActive?.() === true; } catch { /* Route unbekannt: nicht fragen. */ planned = true; }
        if (planned) { destinationDone = true; return null; }
        if (destinationSince === null) destinationSince = now();
        if (now() - destinationSince < DESTINATION_DELAY_MS) return null;
        // Eigeninitiative 0: nicht nach dem Wohin fragen und keinen Ausflug vorschlagen (Umbauplan §23.2).
        if (state.reserved) return null;
        // Ein Versuch je Flug; nur wenn die Frage gar nicht zu hören war, ein zweiter (failed, Umbauplan §23.6).
        destinationDone = true;
        if (state.quiet) return null;
        destinationTries++;
        // Geplante Ausflüge in der Liste: Maren schlägt einen vor; ein Nein führt zum Wohin (Umbauplan §22.3).
        let offer = null;
        try { offer = tripPlanning?.offerEvent?.() || null; } catch { offer = null; }
        if (offer) return (askedEvent = offer);
        log(`COMPANION_TOOL destination_ask${destinationTries > 1 ? ' try=2' : ''}`);
        return (askedEvent = {kind: 'destination', facts: {}});
    }
    // Die Frage zu Flugbeginn kam nicht an (Wiedergabe gescheitert, Pax war beschäftigt): später noch einmal.
    function failed(event) {
        if (!event || event !== askedEvent || !destinationDone || destinationTries >= DESTINATION_TRIES) return;
        askedEvent = null;
        destinationDone = false;
        destinationSince = now() - DESTINATION_DELAY_MS + DESTINATION_RETRY_MS;
        log(`COMPANION_TOOL destination_retry kind=${event.kind}`);
    }

    // Eigeninitiative mit Aktion (Ausflug vorschlagen, zurückstellen): auch sie lässt sich zurücknehmen.
    // Das Ereignis bleibt dasselbe Objekt (done vergleicht es), nur die Aktion wird einmal eingewickelt.
    function observe(input, state = {}) {
        const event = observeEvents(input, state);
        const action = event?.action;
        if (action && UNDOABLE.has(action.name) && typeof action.apply === 'function') action.apply = undoable(action.label, action.apply);
        return event;
    }
    function observeEvents(input, state = {}) {
        if (!input || typeof input !== 'object') return null;
        const before = last;
        last = input;
        const t = finite(input.observedAt) ?? now();
        // Ausflug: Startplatz, Landung, ruhende Planung, Vorschlag des Suchers (eigener Baustein).
        let tripEvent = null;
        try { tripEvent = tripPlanning?.observe(input, before, state) || null; } catch { tripEvent = null; }
        if (input.completedFlight) { notes = []; reminders = []; looked = []; fuelRate = createFuelRate(); goals?.reset?.(); destinationDone = false; destinationSince = null; destinationTries = 0; }
        // Verbrauch: eine Probe je 5 s genügt (Fenster 5 bis 10 min), am Boden setzt sie zurück.
        const lbs = finite(input.fuelWeightLbs);
        if (lbs != null && (input.onGround || t - lastFuelAt >= 5000)) { lastFuelAt = t; fuelRate.add(t / 1000, lbs, !input.onGround); }
        if (surroundings && now() - surroundingsUsedAt > SURROUNDINGS_IDLE_MS) { surroundings.abort.abort(); surroundings = null; }
        // Zielvorrat lädt im Hintergrund nach (Flugbeginn, 20 NM weiter); kostet je Takt nur eine Abstandsrechnung.
        try { goals?.observe?.(input); } catch { /* Vorrat darf die Telemetrie nie stören. */ }
        placeReminders(input);
        lineReminders(input);
        // Fällige Erinnerung: zu lange blockiert verfällt sie, statt viel später zu stören. Wiederkehrende
        // springen dann auf den nächsten Termin. Mit der Landung wird ohnehin alles zurückgesetzt.
        reminders = reminders.filter(row => {
            if (!row.due || now() - row.due <= REMINDER_MAX_DELAY_MS) return true;
            if (row.every) { row.due = now() + row.every; return true; }
            log('COMPANION_TOOL reminder expired');
            return false;
        });
        const due = reminders.find(row => row.due && row.due <= now());
        if (due && state.available) return reminderEvent(due);
        const ask = destinationEvent(state);
        if (ask) return ask;
        if (tripEvent) return tripEvent;
        if (typeof input.traffic !== 'function' || input.onGround || t - lastTrafficAt < TRAFFIC_STEP_MS) return null;
        lastTrafficAt = t;
        const sample = contacts();
        if (!sample) return null;
        const sighting = spotter.observe({runId: 'companion', t, ready: state.available === true, own: own(),
            contacts: sample.contacts, alerting: sample.alerting});
        if (!sighting) return null;
        // Ruhe: nur melden, wenn der Pilot ausdrücklich um Beobachtung gebeten hat.
        if (state.quiet && !sighting.watching) return null;
        return {kind: 'traffic', facts: {uhr: sighting.clock, entfernung_nm: sighting.distNm,
            hoehe: RELATION[sighting.relation] || RELATION.unknown, beobachtet: sighting.watching}};
    }

    // Ortserinnerung wird fällig im Umkreis oder, mit „Minuten vorher“, bei passender Restflugzeit im Anflug.
    function placeReminders(input) {
        const here = position();
        if (!here) return;
        const gs = finite(input.gsKts);
        for (const row of reminders) {
            if (!row.place || row.due) continue;
            const dist = distanceNm(here, row.place);
            const closing = row.place.lastNm != null && dist < row.place.lastNm;
            row.place.lastNm = dist;
            const eta = !input.onGround && gs >= 40 && closing ? dist / gs * 60 : null;
            if (dist <= PLACE_RADIUS_NM || (row.place.minutesBefore && eta != null && eta <= row.place.minutesBefore)) row.due = now();
        }
    }

    // Fluss- und Straßenerinnerung: höchstens alle 15 s in der Luft die Kacheln unter dem Flugzeug ansehen
    // (Umkreis „unter uns“ der Landschaftsauswertung). Fällig wird sie beim nächsten Takt nach dem Treffer.
    let lineCheckAt = 0, lineChecking = false;
    // Straßennummern ohne Leerzeichen vergleichen: „A 81“ = „A81“, „I 95“ = „I-95“, „M25“; „A8“ bleibt nicht „A81“.
    const lineWords = value => placeNorm(value).replace(/\b([a-z]{1,3}) (\d+[a-z]?)\b/g, '$1$2').split(' ').filter(Boolean);
    function lineReminders(input) {
        const open = reminders.filter(row => row.line && !row.due);
        if (!open.length || input.onGround || lineChecking || now() - lineCheckAt < LINE_CHECK_MS) return;
        const here = position();
        const cache = here && surroundingsFor();
        if (!cache) return;
        lineCheckAt = now();
        lineChecking = true;
        const kinds = [...new Set(open.map(row => row.line.kind))];
        Promise.resolve(cache.lookup(here, {direction: 'below', kinds}, {waitMs: 4000})).then(found => {
            for (const feature of found?.features || []) {
                // Gleich, wenn alle Wörter des einen Namens im anderen stehen („den Rhein“ / „Rhein“ / „Alter Rhein“).
                const map = lineWords(feature.name);
                for (const row of open) {
                    const said = row.line.words;
                    if (!row.due && reminders.includes(row) && row.line.kind === feature.kind && said.length && map.length
                        && (said.every(word => map.includes(word)) || map.every(word => said.includes(word)))) row.due = now();
                }
            }
        }, () => {}).finally(() => { lineChecking = false; });
    }

    // Spätere Aktion (Variante 1, User 16.12.2026): Beim Erinnern wird die Frequenz erst jetzt aus der
    // Funkliste gewählt und als Vorschlag angeboten; ausgeführt wird nur nach seinem Ja.
    function reminderEvent(row) {
        const facts = {worum: row.topic, ...(row.place ? {ort: row.place.title} : row.line ? {ort: row.line.name} : {})};
        if (!row.radio) return {kind: 'reminder', id: row.id, facts};
        const made = standbyProposal(row.radio);
        if (made.fehler) return {kind: 'reminder', id: row.id, facts: {...facts, funk_hinweis: `${made.fehler} (${row.radio})`}};
        return {kind: 'reminder', id: row.id, facts, action: {name: 'standby_frequenz', args: {station: row.radio}, ...made.proposal}};
    }

    function done(event) {
        if (event?.kind === 'destination') { destinationDone = true; return; }
        if (tripPlanning?.done(event)) return;
        if (event?.kind !== 'reminder') return;
        const row = reminders.find(item => item.id === event.id);
        if (row?.every) row.due = now() + row.every;
        else reminders = reminders.filter(item => item.id !== event.id);
    }

    function reset() {
        notes = []; reminders = []; fuelRate = createFuelRate(); seen = []; looked = []; goals?.reset?.();
        destinationDone = false; destinationSince = null; destinationTries = 0; undo = null;
        tripPlanning?.reset();
        if (surroundings) { surroundings.abort.abort(); surroundings = null; }
    }

    // Schreibhilfe für die Spracherkennung (Feldtest v725: „Jungfern“ für Junghans, „Windeln“ für Winzeln):
    // Namen, die im Flug gerade vorkommen, aus belegten Quellen, neueste zuerst. Keine Wortliste.
    function transcriptionNames(max = 24) {
        const names = [];
        const add = value => {
            const text = String(value == null ? '' : value).replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+/g, ' ').trim();
            if (text.length >= 3 && text.length <= 40 && text.split(' ').length <= 4 && !names.includes(text)) names.push(text);
        };
        const goal = currentGoal();
        if (goal) add(goal.name);
        for (const name of tripPlanning?.transcriptionNames() || []) add(name);
        for (const row of looked) add(row.view?.name);
        for (const f of seen) add(f.name);
        for (const name of goals?.offeredNames?.() || []) add(name);
        try {
            const list = radioList();
            for (const apt of [list?.dep, list?.dest, ...(list?.nearby?.airports || [])]) if (apt) add(apt.name);
            for (const row of list?.nearby?.stations || []) add(String(row.name || '').replace(/\s*\[[^\]]*\]/g, ''));
        } catch { /* Funkliste ist nur Zugabe. */ }
        return names.slice(0, max);
    }

    // Gleiches Profil mit anderem Reglerwert: das Zurücknehmen bleibt (Umbauplan §23.6).
    let profileId = null;
    function setProfile(value) {
        const id = value?.id ?? null;
        if (id !== profileId) undo = null;
        profileId = id;
        tripPlanning?.setProfile(value);
    }
    function flush() { tripPlanning?.flush(); }
    return Object.freeze({declarations, run, promptLines, observe, done, failed, reset, transcriptionNames, setProfile, flush, forgetNote});
}

module.exports = {createCompanionToolbox, spokenFrequency, spokenStation, GROUND_VIEW_NM};
