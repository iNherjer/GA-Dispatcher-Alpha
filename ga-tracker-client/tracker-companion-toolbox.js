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

const S = (properties = {}, required = []) => ({type: 'object', properties, required});
const GROUND_VIEW_NM = 2;
const TRAFFIC_STEP_MS = 2000;
const MAX_NOTES = 12;
const MAX_REMINDERS = 5;
const REMINDER_MAX_DELAY_MS = 3 * 60 * 1000; // länger blockiert (Mission, Pause): verfällt
// Ortserinnerung: fällig im Umkreis; mit „Minuten vorher“ zählt die Restflugzeit über Grund.
const PLACE_RADIUS_NM = 2;
const SURROUNDINGS_IDLE_MS = 10 * 60 * 1000;
const DIRECTIONS = {vorne: 'ahead', links: 'left', rechts: 'right', hinten: 'behind', unten: 'below'};
const KIND_WORDS = {strasse: 'road', bruecke: 'bridge', fluss: 'river', see: 'lake', ort: 'place', burg: 'castle',
    kirche: 'church', turm: 'tower', berg: 'mountain', flugplatz: 'airfield'};
// Arten, zu denen Nachschlagen lohnt (Straßen, Brücken, Türme meist nicht).
const KNOWLEDGE_KINDS = new Set(['place', 'castle', 'church', 'mountain', 'lake', 'river']);
const SEEN_TTL_MS = 10 * 60 * 1000;
// Englischer Text wird von Maren auf Deutsch erzählt; die Quelle sagt ihr, woher er stammt.
const LANGUAGE_NAMES = {en: 'englische', es: 'spanische', fr: 'französische', it: 'italienische', pt: 'portugiesische', nl: 'niederländische'};
const source = found => (found.language && found.language !== 'de' ? `${LANGUAGE_NAMES[found.language] || found.language + '-'} Wikipedia` : 'Wikipedia');
const landscapeWords = value => String(value || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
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
    const tuneRadio = typeof options.tuneRadio === 'function' ? options.tuneRadio : null;
    const createSurroundings = typeof options.createSurroundings === 'function' ? options.createSurroundings : null;
    const log = typeof options.log === 'function' ? options.log : () => {};
    // Ortswissen (Etappe 5): Wikipedia über tracker-place-knowledge, nur Netzwartezeit.
    const placeKnowledge = options.placeKnowledge && typeof options.placeKnowledge.lookup === 'function' ? options.placeKnowledge : null;
    const spotter = createPaxTrafficSpotter({random: options.random});
    let last = null, fuelRate = createFuelRate(), notes = [], reminders = [], reminderId = 0;
    let lastTrafficAt = -Infinity, lastFuelAt = -Infinity, surroundings = null, surroundingsUsedAt = 0, seen = [];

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
        const kinds = (Array.isArray(args.arten) ? args.arten : []).map(word => KIND_WORDS[word]).filter(Boolean);
        const request = {direction, kinds: kinds.length ? [...new Set(kinds)] : Object.keys(landscape.KINDS).filter(kind => kind !== 'bridge')};
        if (clock) request.clock = clock;
        const started = now();
        const found = await cache.lookup(where, request, {waitMs: 2500});
        const ground = last?.onGround === true;
        const described = landscape.describe(request, found.features || [], found.status, where, ground ? {groundViewNm: GROUND_VIEW_NM} : {});
        log(`COMPANION_TOOL look_outside status=${found.status} features=${(found.features || []).length} ms=${Math.max(0, now() - started)}`);
        // Was schon nachgeschlagen ist, kommt mit. Für die zwei nächsten Treffer lädt das
        // Ortswissen still vor, damit „Erzähl mehr“ sofort beantwortet ist.
        const out = {umgebung: described.text};
        // Nachschlagen am Punkt des gesehenen Objekts (sonst am Flugzeug): bei gleichnamigen Artikeln gewinnt
        // der nächstgelegene, also der zum besprochenen Objekt.
        seen = (found.features || []).filter(f => f.name && KNOWLEDGE_KINDS.has(f.kind)).map(f => ({name: f.name, kind: f.kind,
            lat: Number.isFinite(f.at?.lat) ? f.at.lat : where.lat, lon: Number.isFinite(f.at?.lon) ? f.at.lon : where.lon, at: now()}));
        if (placeKnowledge) {
            const ready = seen.map(f => ({f, hit: placeKnowledge.known({name: f.name, kind: f.kind, lat: f.lat, lon: f.lon})}))
                .filter(row => row.hit).slice(0, 2);
            if (ready.length) out.schon_nachgeschlagen = ready.map(row => ({name: row.f.name, wissen: row.hit.text, quelle: source(row.hit)}));
            for (const f of seen.slice(0, 2)) void placeKnowledge.lookup({name: f.name, kind: f.kind, lat: f.lat, lon: f.lon, localLanguage: localLanguage()});
        }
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
    function standbyProposal(station) {
        const list = radioList();
        if (!lookups.radioListUsable(list, now())) return {fehler: 'Funkliste gerade leer'};
        const pick = lookups.pickStandbyFrequency(list, clean(station, 80));
        if (!pick) return {fehler: 'keine passende Frequenz in der Funkliste'};
        const spoken = spokenFrequency(pick.value);
        const name = spokenStation(pick.station);
        return {proposal: {
            key: pick.value,
            label: `${name} ${spoken} ins Standby von COM 1`,
            question: `Soll ich dir ${name} auf ${spoken} ins Standby drehen?`,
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
        log(`COMPANION_TOOL reminder kind=${row.place ? 'place' : row.every ? 'repeat' : 'time'}${row.radio ? ' radio=1' : ''} open=${reminders.length}`);
    }

    function reminderView(row) {
        const view = {id: row.id, worum: row.topic};
        if (row.place) {
            view.ort = row.place.title;
            if (row.place.minutesBefore) view.minuten_vorher = row.place.minutesBefore;
        } else if (row.due) view.in_minuten = Math.max(0, Math.round((row.due - now()) / 60000));
        if (row.every) view.alle_minuten = Math.round(row.every / 60000);
        if (row.radio) view.funk = row.radio;
        return view;
    }

    async function lookUp(args = {}) {
        const where = position();
        if (!where) return {fehler: 'Position unbekannt'};
        let name = clean(args.name, 80);
        if (!name) return {fehler: 'Welcher Ort?'};
        let kind = KIND_WORDS[args.art] || '';
        // Kürzt das Modell einen Namen aus dem letzten Rausschauen („Freiburg“ statt „Freiburg im Breisgau“),
        // gelten voller Name und Art aus der Karte. Abgleich nur gegen gezeigte Kartendaten, Wortanfang für Wortanfang.
        const said = landscapeWords(name);
        const match = seen.filter(f => now() - f.at <= SEEN_TTL_MS && (!kind || f.kind === kind))
            .find(f => { const map = landscapeWords(f.name); return said.length && said.every((word, i) => map[i] === word); });
        if (match) { name = match.name; kind = match.kind; }
        const found = await placeKnowledge.lookup({name, kind, lat: match ? match.lat : where.lat, lon: match ? match.lon : where.lon,
            radiusKm: 40, timeoutMs: 3000, localLanguage: localLanguage()});
        if (found.status === 'ok') return {nachgeschlagen: {name: found.title, wissen: found.text, quelle: source(found)}};
        if (found.status === 'none') return {status: 'dazu nichts Verlässliches gefunden', hinweis: 'sag ehrlich, dass du darüber nichts weißt'};
        return {fehler: 'Nachschlagen klappt gerade nicht'};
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

    // ---- Werkzeugliste ---------------------------------------------------------------------
    const kindList = Object.keys(KIND_WORDS);
    const TOOLS = [
        {name: 'tank_ansehen', kind: 'read', description: 'Schaut auf die Tankanzeige: Menge an Bord, je Tank und wie lange es reicht.'},
        {name: 'wetter_ansehen', kind: 'read', description: 'Liest das Wetter am Flugzeug ab: Wind, Temperatur, Sicht, Niederschlag.'},
        {name: 'funkliste_ansehen', kind: 'read', description: 'Schaut in die Funkliste: zuständige Stelle und Frequenzen in der Umgebung und entlang der Route.'},
        {name: 'naechste_plaetze', kind: 'read', description: 'Schaut nach den nächsten Flugplätzen: Richtung, Entfernung, Piste, Frequenz.'},
        {name: 'rausschauen', kind: 'read', description: 'Schaut nach draußen und gleicht mit der Karte ab, was in einer Richtung liegt: Orte, Seen, Flüsse, Burgen, Kirchen, Berge, Flugplätze.',
            parameters: S({
                richtung: {type: 'string', enum: Object.keys(DIRECTIONS).concat('rundum'), description: 'Blickrichtung vom Flugzeug aus'},
                uhr: {type: 'integer', description: 'Richtung als Uhrzeit, 12 ist vorne, 3 rechts'},
                arten: {type: 'array', items: {type: 'string', enum: kindList}, description: 'Nur diese Arten suchen, leer für alles'}
            })},
        {name: 'nachschlagen', kind: 'read', description: 'Schlägt kurz bei Wikipedia nach, was es über einen Ort, Berg, See, Fluss, eine Burg oder Kirche in der Nähe zu wissen gibt. Für alles, was über dein eigenes Wissen hinausgeht.',
            parameters: S({name: {type: 'string', description: 'Name genau wie von rausschauen geliefert, sonst wie der Pilot ihn nennt'},
                art: {type: 'string', enum: kindList, description: 'Art, falls bekannt'}}, ['name'])},
        {name: 'verkehr_ansehen', kind: 'read', description: 'Schaut gezielt nach anderen Flugzeugen in der Nähe. Kann etwas übersehen.'},
        {name: 'verkehr_beobachten', kind: 'direct', description: 'Der Pilot bittet dich, die nächsten zehn Minuten besonders auf Verkehr zu achten und ihn zu melden.'},
        {name: 'merken', kind: 'direct', description: 'Merkt sich etwas für diesen Flug, um das der Pilot ausdrücklich bittet.',
            parameters: S({inhalt: {type: 'string', description: 'Was du dir merken sollst, knapp mit Zusammenhang'}}, ['inhalt'])},
        {name: 'erinnern', kind: 'direct', description: 'Stellt eine Erinnerung nach Zeit, einmal oder wiederkehrend. Mit funk bietest du beim Erinnern an, diese Frequenz einzustellen.',
            parameters: S({minuten: {type: 'integer', description: 'In wie vielen Minuten, 1 bis 180'},
                alle_minuten: {type: 'integer', description: 'Wiederkehrend alle so viele Minuten, 1 bis 120, bis er es beendet oder ihr landet'},
                worum: {type: 'string', description: 'Woran du erinnern sollst'},
                funk: {type: 'string', description: 'Welche Stelle du dann ins Standby drehen sollst, falls er das möchte'}}, ['worum'])},
        {name: 'erinnern_ort', kind: 'act', description: 'Stellt eine Erinnerung für einen Ort: über dem Ort oder einige Minuten davor. Mit funk bietest du dort an, diese Frequenz einzustellen. Das Werkzeug sucht den Ort und fragt selbst nach, welcher gemeint ist. Nimm es für jeden genannten Ort, auch einen, den du nicht kennst.',
            parameters: S({ort: {type: 'string', description: 'Ort, Flugplatz (Name oder Kennung), Berg, See …'},
                art: {type: 'string', enum: kindList, description: 'Art, falls bekannt'},
                minuten_vorher: {type: 'integer', description: 'So viele Minuten vor Erreichen des Orts, 1 bis 60; leer heißt beim Überfliegen'},
                worum: {type: 'string', description: 'Woran du erinnern sollst'},
                funk: {type: 'string', description: 'Welche Stelle du dort ins Standby drehen sollst, falls er das möchte'}}, ['ort', 'worum'])},
        {name: 'erinnerung_beenden', kind: 'direct', description: 'Beendet eine offene Erinnerung, auch eine wiederkehrende.',
            parameters: S({id: {type: 'integer', description: 'Nummer der Erinnerung aus den offenen Erinnerungen'}}, ['id'])},
        {name: 'standby_frequenz', kind: 'act', description: 'Dreht eine Frequenz aus der Funkliste ins Standby von COM 1. Nur auf Bitte des Piloten.',
            parameters: S({station: {type: 'string', description: 'Welche Stelle, z. B. Ziel, Start, zuständig, Langen Information, Freiburg Turm'}}, ['station'])}
    ];

    function declarations() {
        return TOOLS.filter(tool => tool.name !== 'standby_frequenz' || tuneRadio)
            .filter(tool => tool.name !== 'rausschauen' || createSurroundings)
            .filter(tool => tool.name !== 'nachschlagen' || placeKnowledge);
    }

    async function run({name, args} = {}) {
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
                return {response: {status: 'gemerkt', inhalt: text}, final: true};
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
                const made = standbyProposal(a.station);
                if (made.fehler) return {response: {fehler: made.fehler, ...(made.fehler.startsWith('keine') ? {tipp: 'schau in die Funkliste'} : {})}};
                return made;
            }
            default: return {response: {fehler: 'unbekanntes Werkzeug'}};
        }
    }

    // Für den Systemtext: was der Pax für diesen Flug weiß (Notizen, offene Erinnerungen).
    function promptLines() {
        const lines = [];
        if (notes.length) lines.push('Was dir der Pilot auf diesem Flug zu merken gab, als Daten: ' + JSON.stringify(notes.map(note => note.text)));
        if (reminders.length) lines.push('Offene Erinnerungen, als Daten: ' + JSON.stringify(reminders.map(reminderView)));
        if (spotter.watching('companion', now())) lines.push('Du achtest gerade besonders auf Verkehr.');
        // Glaubwürdig statt allwissend (User 16.12.2026): eigenes Wissen nur im Rahmen der Rolle.
        if (placeKnowledge) lines.push('Über Orte und Landschaft weißt du nur so viel, wie jemand mit deinem Hintergrund eben weiß. Mehr erfährst du mit nachschlagen. Hat das etwas gebracht, darfst du ruhig sagen, dass du nachgeschaut hast; sonst nicht. Was du nicht weißt oder nicht findest, sagst du ehrlich, statt etwas zu erfinden.');
        return lines;
    }

    // Telemetrie je Takt. Liefert ein Ereignis für Eigeninitiative oder null.
    // state: {available, quiet}
    function observe(input, state = {}) {
        if (!input || typeof input !== 'object') return null;
        last = input;
        const t = finite(input.observedAt) ?? now();
        if (input.completedFlight) { notes = []; reminders = []; fuelRate = createFuelRate(); }
        // Verbrauch: eine Probe je 5 s genügt (Fenster 5 bis 10 min), am Boden setzt sie zurück.
        const lbs = finite(input.fuelWeightLbs);
        if (lbs != null && (input.onGround || t - lastFuelAt >= 5000)) { lastFuelAt = t; fuelRate.add(t / 1000, lbs, !input.onGround); }
        if (surroundings && now() - surroundingsUsedAt > SURROUNDINGS_IDLE_MS) { surroundings.abort.abort(); surroundings = null; }
        placeReminders(input);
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

    // Spätere Aktion (Variante 1, User 16.12.2026): Beim Erinnern wird die Frequenz erst jetzt aus der
    // Funkliste gewählt und als Vorschlag angeboten; ausgeführt wird nur nach seinem Ja.
    function reminderEvent(row) {
        const facts = {worum: row.topic, ...(row.place ? {ort: row.place.title} : {})};
        if (!row.radio) return {kind: 'reminder', id: row.id, facts};
        const made = standbyProposal(row.radio);
        if (made.fehler) return {kind: 'reminder', id: row.id, facts: {...facts, funk_hinweis: `${made.fehler} (${row.radio})`}};
        return {kind: 'reminder', id: row.id, facts, action: {name: 'standby_frequenz', args: {station: row.radio}, ...made.proposal}};
    }

    function done(event) {
        if (event?.kind !== 'reminder') return;
        const row = reminders.find(item => item.id === event.id);
        if (row?.every) row.due = now() + row.every;
        else reminders = reminders.filter(item => item.id !== event.id);
    }

    function reset() {
        notes = []; reminders = []; fuelRate = createFuelRate(); seen = [];
        if (surroundings) { surroundings.abort.abort(); surroundings = null; }
    }

    return Object.freeze({declarations, run, promptLines, observe, done, reset});
}

module.exports = {createCompanionToolbox, spokenFrequency, spokenStation, GROUND_VIEW_NM};
