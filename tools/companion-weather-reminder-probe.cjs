#!/usr/bin/env node
'use strict';
// Live-Probe zu Umbauplan §23.16: Trennt der Freiflug-Passagier Wetterbitte, Wetterfrage, Tank- und Höhenbitte?
// Echter Kern, Prompt und Werkzeugkasten; je Satz ein frischer Kern und nur der erste Abruf (der zweite wird verweigert,
// der letzte Schritt von runTurn bietet nie Werkzeuge an).   OFFLINE=1 zeigt ohne Netz nur das Angebot.
// Jeder Netzversuch zählt vorab in analysis/companion-weather-reminder-20261223/abrufe.txt, Obergrenze 15 insgesamt.
const fs = require('fs'), path = require('path'), T = '../ga-tracker-client/';
const store = require('../pax-companion-store');
const {createCompanionCore} = require(T + 'tracker-companion-core');
const {createCompanionToolbox} = require(T + 'tracker-companion-toolbox');
const OUT = path.join(__dirname, '../analysis/companion-weather-reminder-20261223'), COUNT = path.join(OUT, 'abrufe.txt'), LIMIT = 15;
fs.mkdirSync(OUT, {recursive: true});
let used = fs.existsSync(COUNT) ? Number(fs.readFileSync(COUNT, 'utf8')) : 0;
const offline = !!process.env.OFFLINE;
const apiKey = offline ? 'x' : fs.readFileSync(path.join(__dirname, '../key.env.local'), 'utf8').match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];
const TURNS = process.argv.length > 2 ? process.argv.slice(2) : [
    'Sag mir Bescheid, wenn es anfängt zu regnen.',
    'Gib mal Laut, falls der Wind auffrischt.',
    'Meld dich, wenn wir mehr als fünfundzwanzig Knoten Wind haben.',
    'Wenn die Sicht mies wird, will ich das wissen.',
    'Sag was, sobald wir in den Wolken hängen.',
    'Wie ist denn gerade das Wetter da draußen?',
    'Regnet es eigentlich?',
    'Sag mir Bescheid, wenn wir unter zehn Gallonen sind.',
    'Sag was, wenn wir unter dreitausend kommen.',
    'Warn mich bitte zehn Minuten bevor der Regen kommt.',
    'Sag Bescheid, wenn wir langsamer als achtzig Knoten werden.'];
// MELDUNG=1 prüft statt der Werkzeugwahl die gesprochene Meldung (zwei Abrufe): Regen und Zunahme nach dem Steigen.
const REPORTS = [['regen', {}, {precipLabel: 'Regen', precipActive: true}], ['wind_zunahme', {windKts: 6, indicatedAltFt: 1500}, {windKts: 23, indicatedAltFt: 5000}]];
const json = data => ({ok: true, status: 200, json: async () => data});
async function reports() {
    for (const [ausloeser, before, after] of REPORTS) {
        const data = new Map([['ga_saved_id', 'probe']]), spoken = [];
        const library = store.open({getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v)}), maren = library.state.profiles[0];
        library.save(maren, {enabled: true});
        let t = Date.now(), facts = null;
        const box = createCompanionToolbox({now: () => t, radioList: () => null});
        const core = createCompanionCore({pilotId: 'probe', now: () => t, missionActive: () => false, report: () => {}, play: async () => true,
            toolbox: {...box, observe: (...a) => { const event = box.observe(...a); if (event?.kind === 'reminder') { facts = event.facts; return event; } return null; }},
            voice: {provider: 'gemini', apiKey, fetchRemote: async (url, o) => {
                const body = JSON.parse(o.body);
                if (body.generationConfig?.speechConfig) {
                    spoken.push(body.contents[0].parts[0].text);
                    return json({candidates: [{content: {parts: [{inlineData: {data: 'AQIDBA==', mimeType: 'audio/L16;rate=24000'}}]}}]});
                }
                if (offline) return json({candidates: [{content: {parts: [{text: ''}]}}]});
                if (used >= LIMIT) throw Error('budget');
                fs.writeFileSync(COUNT, String(++used));
                return fetch(url, o);
            }}});
        core.configure('probe', JSON.parse(JSON.stringify(library.selection())));
        const fly = extra => { t += 1000; core.observe({observedAt: t, lat: 48.30, lon: 8.22, hdg: 250, onGround: false, gsKts: 100, aglFt: 3100, altFt: 4500, simPaused: false, inMenuOrMap: false,
            windKts: 7, windDeg: 260, tempC: 9, visKm: 30, windGustKts: null, precipLabel: 'kein Niederschlag', precipActive: false, inCloud: false, ...extra}); };
        fly(before);
        await box.run({name: 'erinnern_wetter', args: {ausloeser}});
        for (let i = 0; i < 40 && !facts; i++) fly({...before, ...after});
        for (let i = 0; i < 100 && !spoken.length; i++) await new Promise(resolve => setTimeout(resolve, 200));
        if (!offline) fs.appendFileSync(path.join(OUT, 'maren.jsonl'), JSON.stringify({ausloeser, facts, spoken}) + '\n');
        console.log(`Meldung ${ausloeser}\n   Fakten: ${JSON.stringify(facts)}\n   gesprochen: ${JSON.stringify(spoken)}`);
    }
    console.log(`Abrufe gesamt ${used}/${LIMIT}`);
    process.exit(0);
}
(async () => {
    if (process.env.MELDUNG) return reports();
    for (const say of TURNS) {
        const data = new Map([['ga_saved_id', 'probe']]), spoken = [];
        const library = store.open({getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v)}), maren = library.state.profiles[0];
        library.save(maren, {enabled: true});
        let sent = 0, offered = [], parts = null;
        const box = createCompanionToolbox({radioList: () => null, tuneRadio: async () => ({ok: true}), fetchRemote: async () => { throw Error('gesperrt'); }, log: () => {}});
        const results = [];
        const toolbox = {...box, run: async call => { const out = await box.run(call); results.push(out.response); return out; }};
        const core = createCompanionCore({pilotId: 'probe', missionActive: () => false, report: () => {}, toolbox, play: async () => true,
            voice: {provider: 'gemini', apiKey, fetchRemote: async (url, o) => {
                const body = JSON.parse(o.body);
                if (body.generationConfig?.speechConfig) {
                    spoken.push(body.contents[0].parts[0].text);
                    return json({candidates: [{content: {parts: [{inlineData: {data: 'AQIDBA==', mimeType: 'audio/L16;rate=24000'}}]}}]});
                }
                if (!body.tools || sent++) throw Error('nur erster Schritt');
                offered = body.tools[0].functionDeclarations.map(d => d.name).filter(n => n !== 'sprechen');
                if (!offered.includes('erinnern_tank') || !offered.includes('erinnern_wetter') || !offered.includes('erinnern_hoehe')) throw Error('ohne Werkzeuge');
                if (offline) { parts = []; return json({candidates: [{content: {parts: [{functionCall: {name: 'sprechen', args: {text: 'Test.'}}}]}}]}); }
                if (used >= LIMIT) throw Error('budget');
                fs.writeFileSync(COUNT, String(++used));
                const response = await fetch(url, o), answer = await response.json();
                parts = answer.candidates?.[0]?.content?.parts || [];
                return {ok: response.ok, status: response.status, json: async () => answer};
            }}});
        core.configure('probe', JSON.parse(JSON.stringify(library.selection())));
        core.observe({observedAt: Date.now(), lat: 48.30, lon: 8.22, hdg: 250, onGround: false, gsKts: 100, aglFt: 3100, altFt: 4500, indicatedAltFt: 4500, simPaused: false, inMenuOrMap: false,
            fuelWeightLbs: 186, fuelTotalGallons: null, fuelDensityLbsPerGal: 6, fuelCapacityGal: 53, fuelLeftGal: 15.5, fuelRightGal: 15.5, fuelLeftCapacityGal: 26.5, fuelRightCapacityGal: 26.5,
            windKts: 7, windDeg: 260, tempC: 9, visKm: 30, windGustKts: null, precipLabel: 'kein Niederschlag', precipActive: false, inCloud: false, traffic: () => ({contacts: [], alerting: []})});
        await core.ask(core.state().sessionId, say, undefined, Date.now());
        const calls = (parts || []).filter(p => p.functionCall).map(p => `${p.functionCall.name}${JSON.stringify(p.functionCall.args || {})}`);
        if (!offline) fs.appendFileSync(path.join(OUT, 'maren.jsonl'), JSON.stringify({say, calls, results, spoken, offered: offered.length}) + '\n');
        console.log(`P: ${say}\n   ${calls.join(' | ') || (offline ? 'offline' : 'nichts')}\n   Ergebnis: ${JSON.stringify(results)}\n   gesprochen: ${JSON.stringify(spoken).slice(-260)}\n   Angebot ${offered.length}${offline ? ': ' + offered.join(' ') : ''}`);
    }
    console.log(`Abrufe gesamt ${used}/${LIMIT}`);
    process.exit(0);
})();
