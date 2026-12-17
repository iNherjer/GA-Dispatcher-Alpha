#!/usr/bin/env node
'use strict';
// Live-Probe Etappe 6 „Flug gestalten“: echte Antwortzüge mit echtem Zielvorrat (Wikidata, kein Gemini-Budget)
// in der Luft bei Freiburg, Kurs 090. Karte (Ziel, Direct-To) nur aufgezeichnet, TTS als Platzhalter.
//   node tools/companion-goal-live-probe.cjs <budget> <A..F>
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
    F: ['Merk dir bitte, dass ich am liebsten Cappuccino trinke.', 'Und merk dir, dass wir in Lahr noch tanken müssen.', 'Was trinke ich denn am liebsten?']
};
const POSITIONS = {E: {lat: 48.30, lon: 8.36, hdg: 120}, G: {lat: 48.30, lon: 8.36, hdg: 120}};
const TURNS = SESSIONS[session];
if (!TURNS) { console.error('Sitzung A bis F'); process.exit(1); }
const pos = POSITIONS[session] || {lat: 48.03, lon: 7.80, hdg: 90};
const kept = [];

let calls = 0;
const fake = () => ({ok: true, status: 200, json: async () => ({candidates: [{content: {parts: [{inlineData: {data: 'AQIDBA==', mimeType: 'audio/L16;rate=24000'}}]}}]})});
const data = new Map([['ga_saved_id', 'probe']]);
const library = store.open({getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v)});
const maren = library.state.profiles[0];
library.save(maren, {enabled: true});
const RADIO = {schema: 'ga.radio-list.v1', generatedAt: Date.now(), dep: null, dest: null, enroute: [], airports: [], navaids: [], waypoints: [],
    current: {kind: 'fis', frequency: '128.950', station: 'LANGEN INFORMATION', name: 'FIS LANGEN', at: Date.now()},
    nearby: {stations: [], airports: [{icao: 'EDTF', name: 'Freiburg', distNm: 2, freqs: [{label: 'Turm', value: '118.255'}]}]},
    nearest: {at: Date.now(), airports: [
        {icao: 'EDTF', name: 'Freiburg', kind: 'Verkehrslandeplatz', lat: 48.0225, lon: 7.8325, runways: [{designator: '16/34', meters: 1400, surface: 'Asphalt'}]},
        {icao: 'EDTL', name: 'Lahr', kind: 'Verkehrslandeplatz', lat: 48.369, lon: 7.828, runways: [{designator: '03/21', meters: 3000, surface: 'Asphalt'}]},
        {icao: 'LFGA', name: 'Colmar-Houssen', kind: 'Flugplatz', lat: 48.11, lon: 7.359, runways: [{designator: '01/19', meters: 1600, surface: 'Asphalt'}]}]}};
const map = [];
let goal = null;
const flightGoal = {
    get: () => goal,
    set: async g => { map.push(`SET ${g.name}`); goal = {...g}; return {ok: true}; },
    clear: async () => { map.push('CLEAR'); goal = null; return {ok: true}; },
    directTo: async g => { map.push(`DIRECT ${g.name}`); goal = {...g}; return {ok: true}; },
    routeActive: () => false
};
const lines = [], spokenTexts = [];
const toolbox = createCompanionToolbox({
    radioList: () => normalizeRadioList(RADIO, Date.now()),
    tuneRadio: async () => ({ok: true}),
    placeKnowledge: require('../ga-tracker-client/tracker-place-knowledge').createPlaceKnowledge({fetchRemote: globalThis.fetch, log: l => lines.push(l)}),
    fetchRemote: globalThis.fetch,
    airports: catalog,
    flightGoal,
    keep: text => { kept.push(text); return {status: 'dauerhaft gemerkt'}; },
    log: l => lines.push(l)
});
const core = createCompanionCore({pilotId: 'probe', missionActive: () => false, report: l => lines.push(l), toolbox,
    voice: {provider: 'gemini', apiKey, fetchRemote: async (url, o) => {
        const body = JSON.parse(o.body);
        if (body.generationConfig?.speechConfig) { spokenTexts.push(JSON.stringify(body.contents[0].parts[0].text || '').slice(0, 400)); return fake(); }
        if (++calls > budget) throw Error('budget');
        return fetch(url, o);
    }},
    play: async () => true});
core.configure('probe', JSON.parse(JSON.stringify(library.selection())));
const sample = () => ({observedAt: Date.now(), lat: pos.lat, lon: pos.lon, hdg: pos.hdg, onGround: false, gsKts: 100, aglFt: 3000, altFt: 4000,
    simPaused: false, inMenuOrMap: false, fuelWeightLbs: 228, fuelCapacityGal: 53, fuelLeftGal: 19, fuelRightGal: 19,
    fuelLeftCapacityGal: 26.5, fuelRightCapacityGal: 26.5, windKts: 7, windDeg: 252, tempC: 9.6, visKm: 30, precipLabel: 'kein Niederschlag'});
(async () => {
    core.observe(sample());
    // Vorrat vorab laden (wie im Flug im Hintergrund), damit „lädt“ nicht den Korpus verfälscht.
    for (let i = 0; i < 60 && !lines.some(l => l.startsWith('COMPANION_GOALS')); i++) await new Promise(r => setTimeout(r, 500));
    console.log(lines.filter(l => l.startsWith('COMPANION_GOALS')).join('\n'));
    for (const text of TURNS) {
        core.observe(sample());
        const before = lines.length, t0 = Date.now(), mapBefore = map.length, callsBefore = calls;
        const r = await core.ask(core.state().sessionId, text, undefined, Date.now());
        const mine = lines.slice(before);
        console.log(`\nPILOT: ${text}\n  ${r.ok ? 'ok' : r.error} ${Date.now() - t0}ms state=${core.dialogState()} abrufe=${calls - callsBefore}`);
        for (const l of mine.filter(l => /COMPANION_TOOL|CORE_TURN|COMPANION_DINING/.test(l))) console.log('  ' + l);
        if (map.length > mapBefore) console.log('  KARTE: ' + map.slice(mapBefore).join(', '));
        if (spokenTexts.length) console.log('  MAREN: ' + spokenTexts.pop());
        if (calls >= budget) break;
    }
    console.log(`\nKarte gesamt: ${JSON.stringify(map)}  dauerhaft: ${JSON.stringify(kept)}  Abrufe ${calls}/${budget}`);
    process.exit(0);
})();
