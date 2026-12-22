#!/usr/bin/env node
'use strict';
// Live-Probe Etappe 6 „Flug gestalten“: echte Antwortzüge mit echtem Zielvorrat (Wikidata, kein Gemini-Budget)
// in der Luft bei Freiburg, Kurs 090. Karte (Ziel, Direct-To) nur aufgezeichnet, TTS als Platzhalter.
//   node tools/companion-goal-live-probe.cjs <budget> <A..S>   (I bis L: Etappe 7, M bis O: Ausflug planen §22,
//   P bis S: Flugarten §22.3 mit vorab gespeicherten Ausflügen, U bis W: Codex-Audit v728 §23.1, W mit echtem Gedächtnis,
//   X/Y: Eigeninitiative Mitte gegen 0 §23.2, Z1 bis Z3: fremder Beitrag auf offenen Vorschlag und Zurücknehmen §23.5,
//   D1 bis D4: Paket D §23.6, E1 bis E8: Paket E §23.7, F1 bis F5: Paket F §23.8, G1 bis G5: Paket G §23.10,
//   R1/R2: eigene Bemerkungen Paket I1 §23.13 mit gespeicherten Kacheln; „#remark N“ fliegt im Zeitraffer bis zu N Bemerkungen)
// „#alt N“ setzt die Höhe MSL (Gelände 500 ft) und beobachtet 6 s im Sekundentakt.
// Ein Zug „…“ wartet auf Marens Vorschlag des Suchers (Eigeninitiative, ein Abruf); „#briefing“ schließt die Planung ab.
// Gezählt werden nur Gemini-Textabrufe (Antwortzüge); jeder Versuch zählt, auch ein abgebrochener.
const fs = require('fs'), path = require('path');
const store = require('../pax-companion-store');
const {createCompanionCore} = require('../ga-tracker-client/tracker-companion-core');
const {createCompanionToolbox} = require('../ga-tracker-client/tracker-companion-toolbox');
const {normalizeRadioList} = require('../ga-tracker-client/tracker-pax-lookups');
const {catalog} = require('../ga-tracker-client/tracker-companion-destinations');
const apiKey = process.env.GEMINI_API_KEY || fs.readFileSync(path.join(__dirname, '..', 'key.env.local'), 'utf8')
    .match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];
const budget = Number(process.argv[2]);
const session = String(process.argv[3] || 'A').toUpperCase();
if (!Number.isInteger(budget) || budget < 1 || budget > 30) { console.error('Budget 1..30'); process.exit(1); }
// Testsätze für die Probe; sie gehören nicht in Prompts.
const SESSIONS = {
    A: ['Hast du eine Idee, wohin wir heute fliegen könnten?', 'Klingt gut, lass uns da hin.', 'Ja.',
        'Kannst du mir ein Direct-To dahin machen?', 'Nee, lass mal, ich flieg lieber nach Sicht.', 'Wie weit ist es noch bis dahin?'],
    B: ['Wohin könnten wir denn mal, irgendwas mit Wasser?', 'Hm, was anderes vielleicht?', 'Lass uns lieber nach Colmar fliegen.',
        'Ach nee, doch lieber nach Lahr.', 'Ja, genau.', 'Mach mir die Markierung wieder weg.'],
    C: ['Schönes Wetter heute, oder?', 'Wo warst du denn schon überall?', 'Ja.',
        'Ich würde gern irgendwann mal an den Bodensee.', 'Flieg mal direkt nach Freiburg.', 'Nein.'],
    D: ['Gibt es rechts von uns was Schönes, wo wir hinfliegen könnten?', 'Das erste klingt gut, nimm das.', 'Ja.',
        'Und jetzt bitte direkt dahin.', 'Ja, mach.', 'Lass uns danach noch nach Hinterwaldkopfhausen fliegen.'],
    // Feldtest v725: wörtliche Erkennungsfehler („Windeln“ statt Winzeln), Einkehr am Platz. Position bei Winzeln.
    E: ['Kann man in Windeln Schramberg gut was essen?', 'Und in Schramberg selbst, gibt es da ein Café?', 'Was weißt du über Jungfern in Schramberg?'],
    // Feldtest v725: ausdrückliches Merken über den Piloten muss dauerhaft werden, Flugnotizen nicht.
    // Ziel bestätigt → Direct-To-Frage folgt sofort; Nein lässt die Route (User 17.12.2026).
    H: ['Lass uns nach Lahr fliegen.', 'Ja.', 'Nein, lass mal, nur der Punkt reicht.'],
    G: ['Was gibt es in Schrammberg alles Tolles?', 'Was weißt du über Jungfern?'],
    F: ['Merk dir bitte, dass ich am liebsten Cappuccino trinke.', 'Und merk dir, dass wir in Lahr noch tanken müssen.', 'Was trinke ich denn am liebsten?'],
    // Etappe 7 „Späterer Ausflug“ (Umbauplan §21): am Boden in Lahr anlegen, Ja, Liste ansehen.
    I: ['Lass uns irgendwann mal zusammen nach Konstanz fliegen, Kaffee trinken am See.', 'Ja, halt das fest.', 'Was haben wir denn so an Ausflügen geplant?'],
    // Korrektur des Ziels, dann Nein: nichts gespeichert.
    J: ['Nächstes Wochenende könnten wir doch mal nach Friedrichshafen fliegen.', 'Ach nee, lieber nach Konstanz.', 'Nein, doch nicht.'],
    // Unbekannter Platz ehrlich, Rückblick ist kein Plan, „heute“ ist ein Ziel für diesen Flug.
    K: ['Irgendwann will ich mal nach Hinterwaldkopfhausen fliegen, halt das mal fest.', 'Ja.', 'Letztes Jahr waren wir doch am Bodensee, weißt du noch?', 'Lass uns heute noch nach Freiburg fliegen.'],
    // In der Luft nach Start in Freiburg: Startplatz vom Abheben, Smalltalk ohne Aktion.
    L: ['Schönes Wetter heute, oder?', 'Das sollten wir nächste Woche wiederholen, dann aber nach Colmar.', 'Ja.'],
    // Umbauplan §22 am Boden in Lahr: Ort nennen, festhalten, Zweck nachfragen, Vorschlag des Suchers annehmen.
    M: ['Wir könnten ja mal wieder nach Freiburg fliegen.', 'Ja.', 'Einfach in der Altstadt Kaffee trinken.', '…', 'Ja, gern.', '#briefing'],
    // Vorschlag ablehnen, später ergänzen ohne ganze Korrektur.
    N: ['Lass uns mal nach Konstanz fliegen, irgendwann im Frühling.', 'Ja, mach.', 'Kaffee trinken am See.', '…', 'Ach nee.', 'Ach, und bummeln und einkaufen wollen wir da auch.', '#briefing'],
    // Unentschieden: Vorschlag verwerfen, Briefing ohne Vorhaben.
    O: ['Wir sollten echt mal wieder nach Freiburg.', 'Ja.', '…', 'Hm, weiß nicht.', '#briefing'],
    // §22.3 Flugbeginn: Maren schlägt den geplanten Ausflug vor, Ja, dann weiß sie, was ansteht.
    P: ['…', 'Ja, gern.', 'Was machen wir da eigentlich nochmal?'],
    // Vorschlag ablehnen, „Wohin dann?“, spontanes Ziel.
    Q: ['…', 'Nee, heute nicht.', 'Lass uns lieber nach Offenburg.', 'Ja.'],
    // Angenommener Ausflug (in der App): Maren weiß es; zurückstellen, dann ohne Ziel.
    R: ['Wo fliegen wir heute eigentlich hin?', 'Ach, lass uns das verschieben, heute ist mir nicht danach.', 'Ja.', 'Wir fliegen einfach ein bisschen rum.'],
    // Eigener Wunsch: geplante ansehen, einen starten, dann doch spontan woanders hin.
    S: ['Was hatten wir eigentlich noch für Ausflüge geplant?', 'Lass uns heute den nach Konstanz machen.', 'Ja.', 'Ach nein, doch lieber direkt nach Offenburg.', 'Ja.'],
    // Spontanes Ziel ohne Flugplatz: Berg mit Aussichtsturm (User 17.12.2026), in der Luft östlich von Lahr.
    T: ['Ach, lass uns spontan zum Brandenkopf fliegen.', 'Ja.', 'Ja, mach.', 'Was ist da eigentlich genau, ein Turm?'],
    // Codex-Audit v728 (§23.1): Rückfrage zum offenen Funkvorschlag führt nichts aus, erst das Ja über bestaetigen.
    U: ['Dreh mir mal Freiburg Turm ins Standby.', 'War das wirklich die Frequenz von Freiburg?', 'Ja.'],
    // Ja ohne Bezug, dann Ja nach einer Zielfrage (mit Folgefrage Direct-To), Nein.
    V: ['Schöne Aussicht heute.', 'Ja.', 'Lass uns nach Lahr fliegen.', 'Ja.', 'Nein, nur der Punkt.'],
    // Vergessen nach Merken: dauerhaft gemerkt, vergessen, danach weder im Gedächtnis noch als Flugnotiz.
    W: ['Merk dir bitte, dass ich am liebsten Cappuccino trinke.', 'Vergiss das mit dem Cappuccino bitte wieder.', 'Ja.', 'Was trinke ich denn am liebsten?'],
    // Eigeninitiative §23.2 am Boden in Lahr mit gespeichertem Ausflug: X Mitte (heute), Y Stufe 0 (nur Bestelltes).
    X: ['…', 'Erinner mich in einer Minute an den Motorcheck.', '…', 'Was hatten wir eigentlich noch für Ausflüge geplant?'],
    Y: ['…', 'Erinner mich in einer Minute an den Motorcheck.', '…', 'Was hatten wir eigentlich noch für Ausflüge geplant?'],
    // §23.5 am Boden in Lahr mit gespeichertem Ausflug: fremder Beitrag auf den offenen Vorschlag, dann Ja mit Nachschauen.
    Z1: ['…', 'Erinner mich in einer Minute an den Motorcheck.', 'Ja, und wie ist das Wetter?'],
    // Ja und gleichzeitig etwas anderes, dann den Ausflugsstart zurücknehmen.
    Z2: ['…', 'Ja, und erinner mich in einer Minute an den Motorcheck.', 'Nimm den Ausflug bitte wieder zurück.', 'Ja.'],
    // In der Luft: Direct-To, schlichtes Ja, zurücknehmen.
    Z3: ['Lass uns direkt nach Lahr fliegen.', 'Ja.', 'Mach das bitte wieder rückgängig.', 'Ja.'],
    // Paket D §23.6 ab Winzeln (EDTW): Standby einer Station außerhalb der Funkliste (aus dem Verzeichnis).
    D1: ['Dreh mir mal Freiburg Turm ins Standby.', 'Ja.'],
    // Verhörter Name (Erkennung „Brantenkopf“), nachschlagen und als Ziel.
    D2: ['Was weißt du über den Brantenkopf?', 'Lass uns da mal hinfliegen.', 'Ja.'],
    // Ort mit gleichnamigem Flugplatz: Angebot des Platzes, dann ausdrücklich die Stadt.
    D3: ['Lass uns nach Freiburg fliegen.', 'Nein, ich meine die Stadt selbst, nicht den Flugplatz.', 'Ja.'],
    // Gedächtnis mit Belegen: Direct-To und Ausflug anlegen, danach Auszug und Rückblick (#ende).
    D4: ['Ich bin übrigens Tierarzt und fliege seit zwanzig Jahren.', 'Lass uns direkt nach Lahr fliegen.', 'Ja.',
        'Irgendwann im Frühling sollten wir mal nach Konstanz fliegen, Kaffee trinken am See.', 'Ja, halt das fest.', '#ende'],
    // Paket E §23.7 (Feldtest v732). E1: Direct-To ohne markiertes Ziel markiert erst das Ziel, dann die Folgefrage.
    E1: ['Mach mir mal ein Direct-To nach Lahr.', 'Ja.', 'Ja.'],
    // E2: Direct-To zum Ziel des angenommenen Ausflugs stellt ihn nicht zurück.
    E2: ['Mach mir mal ein Direct-To nach Freiburg.', 'Ja.', 'Ja.'],
    // E3: Ziel wechseln, dann zurücknehmen: rueckgaengig statt ziel_entfernen.
    E3: ['Lass uns nach Lahr fliegen.', 'Ja.', 'Nimm das bitte wieder zurück.', 'Ja.'],
    // E4: Ruhe mit offenem Vorschlag: fester Satz, Vorschlag bleibt, Ja führt ihn aus.
    E4: ['Dreh mir mal Freiburg Turm ins Standby.', 'Sei mal ein bisschen ruhig bitte.', 'Ja.'],
    // E5: Erinnerung am Rhein, Überflug simuliert (#move), dann Marens Erinnerung.
    E5: ['#move 48.370,7.800', 'Erinner mich bitte, wenn wir über den Rhein fliegen.', 'Ja.', '#move 48.370,7.735', '…'],
    // E6: Merken, vergessen (Zug nicht ausgewertet), einmaliger Plan, Rückblick ersetzt keine Vorliebe.
    E6: ['Merk dir bitte, dass ich am liebsten Cappuccino trinke.', 'Ich trinke übrigens am liebsten Tee, nicht Kaffee.',
        'Vergiss das mit dem Cappuccino bitte wieder.', 'Ja.', 'Heute in Lahr trinken wir mal einen Espresso.', '#ende'],
    // E7: Zielvorschläge gemischt, mit einem geplanten Ausflug in der Liste.
    E7: ['Hast du eine Idee, wohin wir heute fliegen könnten?'],
    // E8: kurz Funk, Ziel und Erinnerung im Gespräch (erster Release nach der Werkzeugkasten-Aufteilung).
    E8: ['Dreh mir mal Freiburg Turm ins Standby.', 'Ja.', 'Erinner mich in zehn Minuten an den Benzinhahn.', 'Lass uns nach Lahr fliegen.', 'Ja.'],
    // Paket F §23.8 (Sim-PC-Flug 18.12.2026). F1: Unterschreiten einer Höhe, Sinken simuliert, Marens Meldung.
    F1: ['Sag Bescheid, wenn wir unter 2400 Fuß sinken.', '#alt 2350', '…'],
    // F2: Höhe halten, Steigen und Sinken simuliert, dazwischen zurück ins Band.
    F2: ['Pass mal auf, dass ich die Höhe halte.', '#alt 3640', '…', '#alt 3500', '#alt 3370', '…'],
    // F3: Erinnerung und Flugnotiz, bei denen das Modell oft nichts sagt: fester Bestätigungssatz.
    F3: ['Erinner mich in zehn Minuten an den Benzinhahn.', 'Merk dir für diesen Flug, dass wir in Lahr tanken wollen.'],
    // F4: Fehlerfall am Boden: Höhe halten ohne Zahl geht erst in der Luft, Fehler muss hörbar sein.
    F4: ['Pass mal auf, dass ich die Höhe halte.', 'Wie ist das Wetter?'],
    // F5: Rückblick nach Höhenerinnerung und Direct-To: Flugbezogenes wird nicht „offen“ im Gedächtnis.
    F5: ['Sag Bescheid, wenn wir unter 3000 Fuß kommen.',
        'Lass uns direkt nach Lahr fliegen.', 'Ja.', '#ende'],
    // Paket G §23.10 (Tester: „wo sind wir gerade?“). G1: in der Luft zwischen Freiburg und Lahr, mit Nachfrage zum Buchstabieren.
    G1: ['Wo sind wir gerade?', 'Wie buchstabiere ich die Kennung im Funk?'],
    // G2: Positionsmeldung in funkgerechter Form.
    G2: ['Ich soll Langen Information unsere Position melden. Gib mir mal eine Positionsmeldung.'],
    // G3: am Boden in Lahr.
    G3: ['Wo sind wir gerade?'],
    // G4: kein Flugplatz in der Nähe bekannt (Nearest-Liste leer), nur Ort und Funk.
    G4: ['Wo sind wir eigentlich?'],
    // G5: Kennung des nächsten Platzes im Funkalphabet (Grundwissen des Modells, kein Code).
    G5: ['Buchstabier mir mal die Kennung vom nächsten Flugplatz.'],
    // Paket I1 §23.13. R1: Neugier 5, Rückfrage zum Objekt. R2: Neugier 10, Interesse Geschichte (mehr Fragen).
    R1: ['#remark 3', 'Was weißt du darüber?', '#remark 4'],
    R2: ['#remark 3', 'Ja, sieht schön aus. Weißt du mehr dazu?', '#remark 4']
};
const LAHR = {lat: 48.3693, lon: 7.8277, hdg: 30, ground: true};
const POSITIONS = {E: {lat: 48.30, lon: 8.36, hdg: 120}, G: {lat: 48.30, lon: 8.36, hdg: 120}, I: LAHR, J: LAHR, K: LAHR, M: LAHR, N: LAHR, O: LAHR,
    P: LAHR, Q: LAHR, R: LAHR, S: LAHR, X: LAHR, Y: LAHR, Z1: LAHR, Z2: LAHR, T: {lat: 48.36, lon: 7.95, hdg: 100},
    D1: {lat: 48.2792, lon: 8.4283, hdg: 270, ground: true}, D2: {lat: 48.2792, lon: 8.4283, hdg: 330}, D3: {lat: 48.2792, lon: 8.4283, hdg: 250},
    D4: {lat: 48.2792, lon: 8.4283, hdg: 270, ground: true},
    // E2: in der Luft bei Lahr Richtung Freiburg; E5: östlich des Rheins bei Lahr, Kurs West; E6: am Boden in Lahr.
    E2: {lat: 48.30, lon: 7.85, hdg: 190}, E5: {lat: 48.37, lon: 7.80, hdg: 270}, E6: LAHR, F4: LAHR,
    G1: {lat: 48.17, lon: 7.86, hdg: 20}, G5: {lat: 48.17, lon: 7.86, hdg: 20}, G2: {lat: 48.17, lon: 7.86, hdg: 20}, G3: LAHR, G4: {lat: 47.93, lon: 8.12, hdg: 90}};
// Paket F: Ausgangshöhe MSL je Sitzung (sonst 4000 ft).
const ALTITUDES = {F1: 2600, F2: 3500, F5: 3400, G1: 3500, G5: 3500, G2: 3500, G4: 5500};
// Start in Freiburg vor dem Flug (Sitzung L): ein Bodenpunkt, dann in der Luft.
const TAKEOFF = {L: {lat: 48.0225, lon: 7.8325}};
const TURNS = SESSIONS[session];
if (!TURNS) { console.error('Sitzung A bis Y, Z1 bis Z3, D1 bis D4, E1 bis E8, F1 bis F5, G1 bis G5, R1, R2'); process.exit(1); }
let pos = POSITIONS[session] || {lat: 48.03, lon: 7.80, hdg: 90};
let altNow = ALTITUDES[session] || 4000;
const kept = [];
// Ausflugsliste: echtes Cloud-Modul mit Speicher im RAM statt Worker.
const tripCloud = {revision: 1, value: null};
const trips = require('../ga-tracker-client/tracker-companion-trips').createTripCloud({client: {
    read: async () => ({migrated: true, revision: tripCloud.revision, profile: {companionTrips: tripCloud.value}}),
    write: async fields => { tripCloud.value = fields.companionTrips; tripCloud.revision++; return {revision: tripCloud.revision}; }
}, log: l => lines.push(l)});

let calls = 0;
const prompts = [];
const counted = async (url, o) => { if (++calls > budget) throw Error('budget'); return fetch(url, o); };
const fake = () => ({ok: true, status: 200, json: async () => ({candidates: [{content: {parts: [{inlineData: {data: 'AQIDBA==', mimeType: 'audio/L16;rate=24000'}}]}}]})});
const data = new Map([['ga_saved_id', 'probe']]);
const library = store.open({getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v)});
const withRecall = session === 'W' || session === 'D4' || session === 'E6' || session === 'F5';
const maren = withRecall ? {...library.state.profiles[0], fileMemory: true, personalPreferences: true, flightPreferences: true, sharedFlights: true}
    : session === 'Y' ? {...library.state.profiles[0], traits: {...library.state.profiles[0].traits, initiative: 0}}
    : /^R[12]$/.test(session) ? {...library.state.profiles[0], ...(session === 'R2' ? {interests: ['Geschichte']} : {}),
        traits: {...library.state.profiles[0].traits, initiative: 10, curiosity: session === 'R2' ? 10 : 5}}
    : library.state.profiles[0];
library.save(maren, {enabled: true});
// Sitzung W: echtes Gedächtnis in einem Wegwerfordner, Auszüge zählen mit.
let toolboxRef = null;
const recall = withRecall ? require('../ga-tracker-client/tracker-companion-recall').createCompanionRecall({pilotId: 'probe',
    directory: fs.mkdtempSync(path.join(require('os').tmpdir(), 'probe-recall-')), fetchRemote: (u, o) => counted(u, o), apiKey,
    log: l => lines.push(l), onForget: text => toolboxRef?.forgetNote(text)}) : null;
const RADIO = {schema: 'ga.radio-list.v1', generatedAt: Date.now(), dep: null, dest: null, enroute: [], airports: [], navaids: [], waypoints: [],
    current: {kind: 'fis', frequency: '128.950', station: 'LANGEN INFORMATION', name: 'FIS LANGEN', at: Date.now()},
    nearby: {stations: [], airports: [{icao: 'EDTF', name: 'Freiburg', distNm: 2, freqs: [{label: 'Turm', value: '118.255'}]}]},
    nearest: {at: Date.now(), airports: [
        {icao: 'EDTF', name: 'Freiburg', kind: 'Verkehrslandeplatz', lat: 48.0225, lon: 7.8325, runways: [{designator: '16/34', meters: 1400, surface: 'Asphalt'}]},
        {icao: 'EDTL', name: 'Lahr', kind: 'Verkehrslandeplatz', lat: 48.369, lon: 7.828, runways: [{designator: '03/21', meters: 3000, surface: 'Asphalt'}]},
        {icao: 'LFGA', name: 'Colmar-Houssen', kind: 'Flugplatz', lat: 48.11, lon: 7.359, runways: [{designator: '01/19', meters: 1600, surface: 'Asphalt'}]}]}};
const map = [];
let goal = null, routeTo = '';
const flightGoal = {
    get: () => goal,
    set: async g => { map.push(`SET ${g.name}`); goal = {...g}; return {ok: true}; },
    clear: async () => { map.push('CLEAR'); goal = null; return {ok: true}; },
    directTo: async g => { map.push(`DIRECT ${g.name}`); goal = {...g}; routeTo = g.icao || 'MAP'; return {ok: true}; },
    routeActive: () => !!routeTo,
    startTrip: async t => { map.push(`AUSFLUG ${t.from.icao}→${t.to.icao} „${t.briefing.title}“`); routeTo = t.to.icao; goal = null; return {ok: true}; },
    clearRoute: async info => { map.push(`LEER (${info.reason})`); routeTo = ''; goal = null; return {ok: true}; },
    destination: () => routeTo,
    // Zurücknehmen §23.5: Stand nur im Speicher, aufgezeichnet wie die übrigen Kartenaktionen.
    save: () => ({goal: goal ? {...goal} : null, routeTo, stamp: `${routeTo}|${goal?.name || ''}`}),
    restore: async saved => { map.push(`ZURÜCK → Route ${saved.routeTo || 'leer'}, Ziel ${saved.goal?.name || 'keins'}`);
        goal = saved.goal ? {...saved.goal} : null; routeTo = saved.routeTo; return {ok: true}; }
};
const lines = [], spokenTexts = [];
// Paket I1: eigene Uhr für den Zeitraffer, Kacheln aus der Test-Fixture, Aktivität immer ruhig.
const REMARKS = /^R[12]$/.test(session);
let clock = Date.now();
const now = () => (REMARKS ? clock : Date.now());
const flight = REMARKS ? require('../ga-tracker-client/fixtures/companion-remark-flight').track() : [];
let leg = 0;
// Im Zeitraffer wartet die Uhr auf laufende Ortswissen-Abrufe.
let loadingNow = 0;
const knowledgeFetch = async (url, o) => { loadingNow++; try { return await fetch(url, o); } finally { loadingNow--; } };
// Paket D: ab Winzeln steht Freiburg nicht in der Funkliste, nur im Flugplatzverzeichnis des Nearest-Umkreises.
const WINZELN = session.startsWith('D');
// Paket G4: kein Platz in der Nähe bekannt.
if (session === 'G4') { RADIO.nearby.airports = []; RADIO.nearest.airports = []; }
if (WINZELN) { RADIO.nearby.airports = []; RADIO.nearest.airports = [{icao: 'EDTW', name: 'Winzeln-Schramberg', kind: 'Sonderlandeplatz', lat: 48.2792, lon: 8.4283, runways: []}]; }
const toolbox = createCompanionToolbox({
    radioList: () => normalizeRadioList(RADIO, Date.now()),
    radioCatalog: () => (WINZELN ? [{icao: 'EDTW', name: 'Winzeln-Schramberg', distNm: 0.2, freqs: [{label: 'INFO', value: '122.505'}]},
        {icao: 'EDTD', name: 'Donaueschingen-Villingen', distNm: 18, freqs: [{label: 'INFO', value: '124.330'}]},
        {icao: 'EDTF', name: 'Freiburg', distNm: 27.6, freqs: [{label: 'TWR', value: '118.255'}, {label: 'ATIS', value: '129.075'}]}] : []),
    tuneRadio: async () => ({ok: true}),
    placeKnowledge: require('../ga-tracker-client/tracker-place-knowledge').createPlaceKnowledge({fetchRemote: knowledgeFetch, log: l => lines.push(l)}),
    fetchRemote: globalThis.fetch,
    airports: catalog,
    flightGoal,
    trips,
    outing: () => ({gs: 105, categories: ['traffic', 'ga']}),
    // Echte Kartenkacheln (OpenFreeMap) für Linien-Erinnerungen, kein Gemini-Abruf.
    now,
    createSurroundings: () => REMARKS ? require('../ga-tracker-client/fixtures/companion-remark-surroundings').createStoredSurroundings()
        : require('../ga-tracker-client/tracker-surroundings').createSurroundings({fetchRemote: globalThis.fetch, log: l => lines.push(l)}),
    tripScout: require('../ga-tracker-client/tracker-companion-trip-scout').createTripScout({fetchRemote: globalThis.fetch, log: l => lines.push(l)}),
    tripBriefing: require('../ga-tracker-client/tracker-companion-trip-briefing').createTripBriefing({fetchRemote: counted, apiKey, log: l => lines.push(l)}),
    keep: async text => { kept.push(text); return recall ? recall.keep(text) : {status: 'dauerhaft gemerkt'}; },
    log: l => lines.push(l)
});
toolboxRef = toolbox;
const core = createCompanionCore({pilotId: 'probe', missionActive: () => false, report: l => lines.push(l), toolbox, recall, now,
    ...(REMARKS ? {activity: {snapshot: () => ({recording: false, radioHold: false, warning: false, audioBusy: false}), watch: () => () => {}}} : {}),
    voice: {provider: 'gemini', apiKey, fetchRemote: async (url, o) => {
        const body = JSON.parse(o.body);
        if (body.generationConfig?.speechConfig) { spokenTexts.push(JSON.stringify(body.contents[0].parts[0].text || '').slice(0, 400)); return fake(); }
        if (REMARKS) prompts.push(String(body.contents?.at(-1)?.parts?.[0]?.text || '').split('als Daten: ').at(-1).slice(0, 400) || '');
        return counted(url, o);
    }},
    play: async (audio, signal, queued, onHeard, onStarted) => { onStarted?.(); return true; }});
core.configure('probe', JSON.parse(JSON.stringify(library.selection())));
const sample = (at = pos, ground = pos.ground === true) => ({observedAt: now(), lat: at.lat, lon: at.lon, hdg: pos.hdg, onGround: ground,
    gsKts: ground ? 0 : 100, aglFt: ground ? 0 : altNow - 500, altFt: ground ? 500 : altNow,
    // Paket G: Höhenmesser nach QNH etwas über der wahren Höhe.
    ...(session.startsWith('G') && !ground ? {indicatedAltFt: altNow + 30} : {}),
    simPaused: false, inMenuOrMap: false, fuelWeightLbs: 228, fuelCapacityGal: 53, fuelLeftGal: 19, fuelRightGal: 19,
    fuelLeftCapacityGal: 26.5, fuelRightCapacityGal: 26.5, windKts: 7, windDeg: 252, tempC: 9.6, visKm: 30, precipLabel: 'kein Niederschlag'});
// Vorab gespeicherte Ausflüge (§22.3), Profil Maren.
const tripRow = (id, to, extra) => ({id, profileId: maren.id, at: Date.now() - 86400000, updatedAt: Date.now() - 86400000, status: 'ready',
    from: 'EDTL', to, gs: 105, ...extra});
const FREIBURG = tripRow('probe-trip-0001', 'EDTF', {activities: ['in der Altstadt Kaffee trinken'], places: [{name: 'Freiburger Münster', art: 'Kirche', lat: 47.9955, lon: 7.8529}],
    dist: 21, minutes: 12, briefing: 'Wir fliegen von Lahr nach Freiburg, trinken in der Altstadt Kaffee und schauen uns das Münster an.'});
const KONSTANZ = tripRow('probe-trip-0002', 'EDTZ', {activities: ['Kaffee am See'], dist: 62, minutes: 35, updatedAt: Date.now() - 3600000,
    briefing: 'Ab an den Bodensee: Kaffee am See in Konstanz.'});
const SEEDS = {P: [FREIBURG], Q: [FREIBURG], R: [{...FREIBURG, startedAt: Date.now() - 60000}], S: [FREIBURG, KONSTANZ], X: [FREIBURG], Y: [FREIBURG],
    Z1: [FREIBURG], Z2: [FREIBURG], E2: [{...FREIBURG, startedAt: Date.now() - 60000}], E7: [KONSTANZ]};
if (SEEDS[session]) { tripCloud.value = {schema: 'ga.companion-trips.v1', items: SEEDS[session]}; trips.accept(tripCloud.value); }
(async () => {
    if (TAKEOFF[session]) { core.observe(sample(TAKEOFF[session], true)); core.observe(sample(TAKEOFF[session], false)); }
    core.observe(sample());
    // Vorrat vorab laden (wie im Flug im Hintergrund), damit „lädt“ nicht den Korpus verfälscht.
    for (let i = 0; i < 60 && !lines.some(l => l.startsWith('COMPANION_GOALS')); i++) await new Promise(r => setTimeout(r, 500));
    console.log(lines.filter(l => l.startsWith('COMPANION_GOALS')).join('\n'));
    const show = (from, label) => {
        for (const l of lines.slice(from).filter(l => /COMPANION_TOOL|CORE_TURN|COMPANION_TRIP|CORE_INITIATIVE|COMPANION_INITIATIVE/.test(l))) console.log('  ' + l);
        if (spokenTexts.length) console.log(`  ${label}: ` + spokenTexts.splice(0).join(' | '));
    };
    for (const text of TURNS) {
        if (text === '…') {
            const before = lines.length, spoken = spokenTexts.length, t0 = Date.now();
            for (let i = 0; i < 140 && spokenTexts.length === spoken; i++) { core.observe(sample()); await new Promise(r => setTimeout(r, 500)); }
            await new Promise(r => setTimeout(r, 1500));
            console.log(`\n(warten auf Marens Eigeninitiative) ${Date.now() - t0}ms state=${core.dialogState()}`);
            show(before, 'MAREN VON SICH AUS');
            continue;
        }
        if (text.startsWith('#move ')) {
            // Überflug simulieren: neue Position, ein paar Takte beobachten (Kacheln laden ohne Gemini-Abruf).
            const [lat, lon] = text.slice(6).split(',').map(Number);
            pos = {...pos, lat, lon};
            for (let i = 0; i < 12; i++) { core.observe(sample()); await new Promise(r => setTimeout(r, 500)); }
            console.log(`\n(Position ${lat}, ${lon})`);
            continue;
        }
        if (text.startsWith('#remark ')) {
            // Zeitraffer: Sekundentakt der Uhr ohne Warten; angehalten wird nur, solange sie formuliert oder nachgeladen wird.
            const before = lines.length;
            let events = 0, seenAt = before;
            const count = pattern => lines.slice(seenAt).filter(l => pattern.test(l)).length;
            while (events < Number(text.slice(8)) && leg < flight.length && calls < budget) {
                clock += 1000;
                pos = {...pos, ...flight[leg++], ground: false};
                core.observe({...sample(), bankDeg: 0, vsFpm: 0});
                do await new Promise(r => setTimeout(r, loadingNow ? 10 : 0)); while (loadingNow);
                if (!count(/kind=remark event=started/)) continue;
                for (let i = 0; i < 80 && !count(/kind=remark event=(completed|aborted|failed)/); i++) await new Promise(r => setTimeout(r, 250));
                console.log(`\n(Minute ${(leg / 60).toFixed(1)}) ${prompts.splice(0).join('')}`);
                show(seenAt, 'MAREN VON SICH AUS');
                seenAt = lines.length;
                events++;
            }
            continue;
        }
        if (text.startsWith('#alt ')) {
            altNow = Number(text.slice(5));
            const before = lines.length;
            for (let i = 0; i < 6; i++) { core.observe(sample()); await new Promise(r => setTimeout(r, 1000)); }
            console.log(`\n(Höhe ${altNow} ft MSL)`);
            show(before, 'MAREN VON SICH AUS');
            continue;
        }
        if (text === '#ende') {
            console.log(`\nSitzungsnotizen: ${JSON.stringify(recall.snapshot().session.map(r => `${r.art}: ${r.text}`))}`);
            const before = lines.length;
            await recall.sessionEnd('sim');
            for (const l of lines.slice(before).filter(l => /COMPANION_MEMORY/.test(l))) console.log('  ' + l);
            continue;
        }
        if (text === '#briefing') {
            const before = lines.length;
            toolbox.flush();
            for (let i = 0; i < 60 && !(tripCloud.value?.items || []).every(row => row.status === 'ready'); i++) await new Promise(r => setTimeout(r, 500));
            console.log('\n(Planung abgeschlossen)');
            show(before, 'MAREN');
            continue;
        }
        // Paket G: kurz vorher ein Punkt 0,1 NM zurück, damit der Kurs über Grund bekannt ist.
        if (session.startsWith('G') && !pos.ground) core.observe(sample({lat: pos.lat - 0.1 / 60 * Math.cos(pos.hdg * Math.PI / 180),
            lon: pos.lon - 0.1 / 60 * Math.sin(pos.hdg * Math.PI / 180) / Math.cos(pos.lat * Math.PI / 180)}));
        core.observe(sample());
        const before = lines.length, t0 = Date.now(), mapBefore = map.length, callsBefore = calls;
        const r = await core.ask(core.state().sessionId, text, undefined, now());
        const mine = lines.slice(before);
        console.log(`\nPILOT: ${text}\n  ${r.ok ? 'ok' : r.error} ${Date.now() - t0}ms state=${core.dialogState()} abrufe=${calls - callsBefore}`);
        if (recall) await recall.idle();
        for (const l of lines.slice(before).filter(l => /COMPANION_TOOL|CORE_TURN|COMPANION_DINING|COMPANION_TRIPS|COMPANION_MEMORY|event=(recognized|reply_ready|held|completed|notice|fallback)/.test(l))) console.log('  ' + l);
        if (map.length > mapBefore) console.log('  KARTE: ' + map.slice(mapBefore).join(', '));
        if (spokenTexts.length) console.log('  MAREN: ' + spokenTexts.pop());
        if (calls >= budget) break;
    }
    if (recall) console.log(`Gedächtnis: ${JSON.stringify(recall.snapshot().long.map(r => r.text))}  Flugnotizen im Prompt: ${toolbox.promptLines().filter(l => /zu merken gab/.test(l)).join(' ') || '-'}`);
    console.log(`\nKarte gesamt: ${JSON.stringify(map)}  dauerhaft: ${JSON.stringify(kept)}  Abrufe ${calls}/${budget}`);
    for (const row of tripCloud.value?.items || []) console.log(`Ausflug: ${JSON.stringify({von: row.from, nach: row.to, status: row.status,
        angenommen: !!row.startedAt, zurueckgestellt: row.postponements || 0, vorhaben: row.activities,
        bodenziele: row.places?.map(p => p.name), gedanke: row.story, minuten: row.minutes, briefing: row.briefing})}`);
    process.exit(0);
})();
