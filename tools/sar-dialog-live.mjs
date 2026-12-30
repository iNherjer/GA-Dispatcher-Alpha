// Suchflug mit echten Gemini-Abrufen: Auftrag planen, dann Pilotensätze als Text durch den echten Antwortzug des Trackers.
//   node tools/sar-dialog-live.mjs plan  <ordner> --key-dir=<projektordner>     Idee, Texte, Fundstelle (3 Textabrufe)
//   node tools/sar-dialog-live.mjs fly   <ordner> incident|no_contact --key-dir=…
//        dazu --nur='Helles|genau drüber': nur diese Pilotensätze stellen, für gezielte Nachproben
//   node tools/sar-dialog-live.mjs audio <ordner> --key-dir=…                   bis zu 4 Sätze aus den Flügen als Ton
// Obergrenze über alle Aufrufe je Ordner: 60 Textabrufe und 4 Tonausgaben, Wiederholungen zählen mit. Nach dem ersten
// Kontingent- oder Zugangsfehler geht kein Abruf mehr hinaus. Schlüssel: GEMINI_API_KEY oder key.env.local, er wird nie gespeichert.
// Grenzen: Telemetrie und Szene sind nachgestellt, Wetter und Uhrzeit erfunden, kein Mikrofon, kein MSFS.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {extractOriginalFunction} from './extract-original-function.mjs';
const require = createRequire(import.meta.url);
const [mode, folder, which = 'incident'] = process.argv.slice(2).filter(arg => !arg.startsWith('--'));
if (!['plan', 'fly', 'audio'].includes(mode) || !folder) throw Error('plan|fly|audio <ordner>');
const LIMIT = {text: 60, audio: 4}, GAP_MS = 4500;
fs.mkdirSync(folder, {recursive: true});
const file = name => path.join(folder, name), readJson = name => JSON.parse(fs.readFileSync(file(name), 'utf8')), writeJson = (name, value) => fs.writeFileSync(file(name), JSON.stringify(value, null, 2));

function readKey() {
    if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
    const dir = process.argv.find(arg => arg.startsWith('--key-dir='))?.slice(10) || '.', name = path.join(dir, 'key.env.local');
    return fs.existsSync(name) ? fs.readFileSync(name, 'utf8').match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1] || '' : '';
}
const key = process.env.SAR_LIVE_DRY ? 'dry-key-000000' : readKey();
if (!key) throw Error('Kein Schlüssel auf dem vorgesehenen Weg');

// ---- Zähler und Sperre: vor jedem Abruf, dauerhaft im Ordner -----------------------------------------
const calls = [];
const budget = fs.existsSync(file('budget.json')) ? readJson('budget.json') : {text: 0, audio: 0, stopped: ''};
let lastAt = 0;
async function gemini(url, options = {}) {
    if (process.env.SAR_LIVE_DRY) { calls.push({kind: 'text', status: 200, ms: 0}); return new Response(JSON.stringify({candidates: [{content: {parts: [{functionCall: {name: 'sprechen', args: {text: 'Trockenlauf ohne Abruf.'}}}]}, finishReason: 'STOP'}]})); }
    if (new URL(String(url)).hostname !== 'generativelanguage.googleapis.com') throw Error('Unerwartete Adresse');
    const body = JSON.parse(options.body), kind = body.generationConfig?.responseModalities?.includes('AUDIO') ? 'audio' : 'text';
    if (budget.stopped || budget[kind] >= LIMIT[kind]) throw Error(budget.stopped ? 'gesperrt nach Fehler' : 'Obergrenze erreicht');
    budget[kind]++; writeJson('budget.json', budget);
    await new Promise(resolve => setTimeout(resolve, Math.max(0, lastAt + (mode === 'audio' ? 8000 : 0) - Date.now())));
    const started = Date.now(), row = {kind, model: /models\/([^:/]+)/.exec(String(url))?.[1], started};
    calls.push(row);
    try {
        const response = await fetch(url, {...options, headers: {...options.headers, 'x-goog-api-key': key}});
        row.status = response.status;
        if ([400, 401, 403, 429].includes(response.status)) {
            const text = await response.clone().text();
            row.error = text.split(key).join('***').slice(0, 400);
            if (response.status !== 400 || /API key/i.test(text)) { budget.stopped = `HTTP ${response.status}`; writeJson('budget.json', budget); }
        }
        return response;
    } catch (error) { row.error = error.name; throw error; }
    finally { row.ms = Date.now() - started; lastAt = Date.now(); }
}

// ---- Planung wie in der Web-App -----------------------------------------------------------------------
async function plan() {
    const core = require('../mission-sar-briefing-core.js'), shared = require('../mission-poi-briefing-shared-core.js'), scene = require('../mission-sar-scene-core.js');
    const parser = vm.createContext({normalizeMissionType: () => 'poi'}), app = fs.readFileSync('app.js', 'utf8');
    for (const name of ['_missionExtractBalancedJsonObjectText', '_missionParseJsonTextDetailed', 'scenePlannerV3Prompt']) vm.runInContext(extractOriginalFunction(app, name), parser);
    const localFetch = async (url, options) => String(url).startsWith('obstacles/') ? (fs.existsSync(url) ? new Response(fs.readFileSync(url)) : new Response('', {status: 404})) : fetch(url, {...options, headers: {...options?.headers, 'User-Agent': 'Mozilla/5.0 (local test script)'}}).then(res => { if (!res.ok) console.log('Karte', new URL(url).host, res.status); return res; }, error => { console.log('Karte', new URL(url).host, error.name); throw error; });
    const region = {fetch: localFetch, Response, Blob, DecompressionStream, AbortController, URLSearchParams, setTimeout, clearTimeout};
    vm.runInNewContext(fs.readFileSync('mission-private-context-core.js', 'utf8'), region);
    const store = new Map([['ga_sar_free_search_tracker', 'yes']]), localStorage = {getItem: k => store.get(k) || null, setItem: (k, v) => store.set(k, v)};
    const report = {prompts: [], answers: []};
    const env = {window: {MissionSarBriefingCore: core, MissionSarSceneCore: scene, MissionPoiBriefingSharedCore: shared, MissionPrivateEpisodeV6: require('../mission-private-episode-v6.js'), MissionCharterIdeasCore: require('../mission-charter-ideas-core.js'),
        MissionPrivateContextCore: region.MissionPrivateContextCore, localStorage, crypto: globalThis.crypto}, localStorage, crypto: globalThis.crypto, setTimeout, clearTimeout, AbortSignal, AbortController, URLSearchParams, Response, Blob, DecompressionStream, TextDecoder, Uint8Array, console,
        fetch: localFetch, getSelectedAiApiKey: () => '', normalizeMissionProposalChoice: x => x, missionProposalCompactTarget: x => x, missionProposalFormatRoute: () => ({label: '20 NM'}), getMissionAircraftCapabilitySnapshot: () => ({passengerCapacity: 1}),
        fetchGeminiJsonWithFallback: async prompt => {
            report.prompts.push(prompt);
            const response = await gemini('https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent', {method: 'POST', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({contents: [{parts: [{text: prompt}]}], generationConfig: {response_mime_type: 'application/json'}}), signal: AbortSignal.timeout(60000)});
            if (!response.ok) throw Error('Gemini HTTP ' + response.status);
            const text = (await response.json()).candidates?.[0]?.content?.parts?.map(part => part.text || '').join('') || '';
            report.answers.push(text);
            return {parsed: parser._missionParseJsonTextDetailed(text).parsed};
        }};
    for (const name of ['mission-source-race-core.js', 'mission-poi-briefing-shared-browser.js', 'data/mission-scene-assets.js', 'mission-sar-free-search-browser.js', 'mission-sar-briefing-browser.js'])
        vm.runInNewContext(fs.readFileSync(name, 'utf8'), env);
    env.window.MissionSarFreeSearch = env.MissionSarFreeSearch || env.window.MissionSarFreeSearch; // hier sind window und globalThis getrennt
    if (!env.window.MissionSarFreeSearch.planned()) throw Error('Freie Suche ist im Prüfaufbau nicht aktiv');
    const api = env.window.MissionSarBriefingBrowser, start = {name: 'Schwarzwald-Startplatz', lat: 48.15, lon: 8.45};
    const dest = {name: 'Wald bei Fluorn-Winzeln', lat: 48.3, lon: 8.5, poiCategory: 'nature', poiLookup: {selectedTags: {landuse: 'forest'}}};
    const weather = {station: 'EDTL', source: 'METAR', observedAt: new Date().toISOString(), freshness: 'recent', windKts: 6, visKm: 20, temperatureC: 6, stationDistanceNm: 25};
    try {
        // Ein abgebrochener Plan wird ab der Szene fortgesetzt, ohne Idee und Text neu abzurufen.
        const saved = fs.existsSync(file('plan.json')) ? readJson('plan.json') : null, resumed = saved?.mission && !saved.recipe ? saved : null;
        if (resumed) { report.prompts = resumed.prompts; report.answers = resumed.answers; }
        const [choice] = resumed ? [resumed.choice] : await api.choices([dest], {start});
        report.choice = choice;
        const mission = resumed ? resumed.mission : await api.story({start, dest, proposal: choice.sarProposal, contract: {route: {startName: start.name, targetName: dest.name, startIcao: 'EDTW', targetIcao: 'POI', distanceNm: 9.2}, weather: {dep: {raw: weather}, dest: {raw: weather}}}});
        report.mission = mission; mission.sarScenario.truth = 'incident';
        const place = items => api.composeScene({missionData: mission, missionContract: mission._missionContractV4, passenger: mission.passenger, apiKey: 'x', compose: async p => {
            const prompt = parser.scenePlannerV3Prompt({isPOI: true, missionMode: 'poi'}) + scene.composerInstructions(p.missionData.sarSearchScene) + '\nDer Tool-Kontext liegt hier vollständig vor, keine weiteren Tool-Aufrufe:\n'
                + JSON.stringify({missionData: p.missionData, missionContract: p.missionContract, passenger: p.passenger, assetCatalog: env.window.MISSION_SCENE_ASSETS});
            const raw = report.scene = items || (await env.fetchGeminiJsonWithFallback(prompt)).parsed;
            return {targetScene: raw.targetScene || raw, debug: {aiRaw: raw}};
        }, terrain: async (lat, lon) => (await (await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lon}`, {signal: AbortSignal.timeout(8000)})).json()).elevation[0] * 3.28084});
        // Lehnt die Geografieprüfung die KI-Szene ab, bleibt für den Flug nur das Hauptobjekt; in der App bliebe der Auftrag ein Entwurf.
        const composed = await place().catch(error => {
            if (!report.scene) throw error;
            report.sceneRejected = error.message;
            const full = report.scene, only = (full.targetScene || full).requirements.filter(item => item.feature === 'road_vehicles' || item.feature === (full.targetScene || full).features[0]).slice(0, 1);
            const target = {...(full.targetScene || full), requirements: only, features: [only[0].feature]};
            return place(full.targetScene ? {...full, targetScene: target} : target);
        });
        report.scenario = composed.sarScenario; report.home = {lat: start.lat, lon: start.lon};
        report.recipe = env.window.MissionSarFreeSearch.recipe(composed.sarScenario, report.home);
        report.voice = core.voiceContext(mission.sarBriefing);
    } catch (error) { report.error = String(error?.stack || error).split(key).join('***'); process.exitCode = 1; }
    report.calls = calls; writeJson('plan.json', report);
    console.log(report.sceneRejected ? 'KI-Szene abgelehnt: ' + report.sceneRejected : 'KI-Szene angenommen');
    console.log(report.error || `${report.mission.t}\n${report.mission.s}\n${JSON.stringify(report.scenario.aftermath)}`);
}

// ---- Flug über die echte Missionslaufzeit ---------------------------------------------------------------
async function fly(truth) {
    const {recipe: planned, scenario, mission, voice, home} = readJson('plan.json');
    const fixture = require('../ga-tracker-client/tracker-mission-sar-v3-fixture.js'), base = require('../ga-tracker-client/tracker-mission-sar-search-fixture.js');
    const {harness, start} = require('../ga-tracker-client/tracker-mission-sar-v3-flight-fixture.js'), {createIntercomV2} = require('../ga-tracker-client/tracker-mission-pax-turn-fixture.js');
    const {createTrackerCockpitControl} = require('../ga-tracker-client/tracker-cockpit-control-core.js');
    const pax = mission.passenger || {}, b = base.bundle(truth), r = b.executionPoiRecipe, center = scenario.center;
    r.home = home; r.target = {lat: center.lat, lon: center.lon};
    r.sarScenario = {...r.sarScenario, center: r.target, aftermath: scenario.aftermath, ...(truth === 'incident' ? {source: {...r.sarScenario.source, ...scenario.source}} : {})};
    fixture.upgrade(b, {seed: planned.seed, home});
    const {target, ...rest} = planned;
    r.sarSearchV3 = {...rest, truth, ...(truth === 'incident' ? {target} : {})};
    Object.assign(r.voiceContext, {baseContext: [`ROLLE: ${pax.name} (${pax.role}) · Persönlichkeit: ${pax.personality || pax.personalityLabel || 'ruhig, aufmerksam'}`, `FLUG: Startplatz → ${center.name || 'Suchgebiet'} · 9 NM`,
        `AUFTRAG (kurz): ${mission.s.split("\n")[0]}`, voice, 'STIMMUNG: Deine Stimmung ergibt sich aus Rolle, Persönlichkeit, Auftrag und Dringlichkeit oben und darf in jeder Ansage hörbar sein, ob vorfreudig, gelassen, sachlich oder angespannt. Dem Piloten gegenüber bleibst du fair.',
        'PERSONA-GRENZE: Persönlichkeit verändert nur Wortwahl, Rhythmus und persönliche Reaktion. Keine neuen Fakten, Ziele, Rollen, Gefahren oder Missionsergebnisse erfinden; Story, TaskDomain und Mission-Lage bleiben bindend.'].join('\n\n')});
    r.voiceContext.passenger = {...r.voiceContext.passenger, ...(pax.name ? {name: pax.name, role: pax.role} : {})};
    b.executionEffectPlan.effects['voice.approach'].context = {...b.executionEffectPlan.effects['voice.approach'].context, baseContext: r.voiceContext.baseContext, passenger: r.voiceContext.passenger};
    if (truth === 'incident') {
        // Szenenbefehl der Testhilfe auf den geplanten Fundort legen.
        const source = r.sarScenario.source, command = b.executionEffectPlan.effects['scene.target'].command;
        Object.assign(command, r.target, {altFt: source.altFt});
        Object.assign(command.items[0], {forwardM: (source.lat - center.lat) * 111320, rightM: (source.lon - center.lon) * 111320 * Math.cos(center.lat * Math.PI / 180)});
    }
    fixture.seal(b);

    const requests = [], logs = [], lines = [];
    let control = null, clock = Date.now;
    const v2 = createIntercomV2({turnOptions: {now: () => clock(), log: line => logs.push(line), submitSar: request => control.submitTrustedIntent({...request, deferEffects: true}, {clientId: 'mission-observer', role: 'web', appVersion: 'desktop', capabilities: ['mission.intent.v1']})},
        serviceOptions: {apiKey: key, fetchRemote: (url, options) => { const body = JSON.parse(options.body); if (body.generationConfig?.responseModalities) throw Error('Im Flug kein Ton'); requests.push(body); return gemini(url, options); }}});
    const cleanups = [], h = await harness({after: fn => cleanups.push(fn)}, b, {intercom: v2, sarScene: () => ({status: 'built', placeId: 'main', title: 'Suchwagen', reason: 'ok'})});
    clock = h.now;
    control = createTrackerCockpitControl({getMissionRun: () => h.manager.getActiveRun(), executeIntent: request => h.runtime.executeIntent(request), getExecutionAuthority: () => 'tracker'});
    await start(h);
    const minute = () => `${((h.now() - t0) / 60000).toFixed(1)} min`, t0 = h.now();
    let shown = 0;
    const cues = () => { for (; shown < h.spoken.length; shown++) lines.push({who: 'Ansage', at: minute(), text: h.spoken[shown].fixedLine.de, events: h.spoken[shown].sarEvents}); };
    const only = process.argv.find(arg => arg.startsWith('--nur='))?.slice(6);
    const ask = async text => {
        cues();
        if (only && !only.split('|').some(part => text.includes(part))) return '';
        if (budget.stopped || budget.text >= LIMIT.text - 4) { lines.push({who: 'Pilot', at: minute(), text, skipped: true}); return ''; }
        await new Promise(resolve => setTimeout(resolve, Math.max(0, lastAt + GAP_MS - Date.now())));
        v2.turn.observe({altFt: 2500, indicatedAltFt: 2500, aglFt: 1500, gsKts: 90, onGround: false, ...h.pos, observedAt: clock(), windKts: 6, windDeg: 250, tempC: 6, visKm: 20, traffic: () => ({contacts: [], alerting: []})});
        const from = requests.length, first = calls.length, logFrom = logs.length, wall = Date.now();
        lines.push({who: 'Pilot', at: minute(), text});
        await h.intent('pax_free_question', {text, spoken: true, capturedAt: clock()});
        await v2.settled(20000);
        cues();
        const tools = logs.slice(logFrom).map(line => /MISSION_PAX_TURN ok=(\d).*tools=(\S+)/.exec(line)).filter(Boolean).map(m => m[2]).join(',');
        const answer = v2.answers().at(-1)?.answer || '';
        lines.push({who: pax.name || 'Beobachter', at: minute(), text: answer, tools, ms: Date.now() - wall, calls: calls.slice(first).map(row => ({ms: row.ms, status: row.status, model: row.model})), args: requests.slice(from).flatMap(body => (body.contents || []).flatMap(c => c.parts || []).filter(p => p.functionCall).map(p => p.functionCall)).filter((x, i, all) => all.findIndex(y => JSON.stringify(y) === JSON.stringify(x)) === i)});
        await h.sample();
        return answer;
    };
    const at = (north, east) => ({lat: center.lat + north / 60, lon: center.lon + east / 60 / Math.cos(center.lat * Math.PI / 180)});
    const goal = truth === 'incident' ? {lat: target.lat, lon: target.lon} : at(0.4, 0.3), wrong = at(-0.7, -0.7);
    const heading = to => (Math.atan2((to.lon - h.pos.lon) * Math.cos(center.lat * Math.PI / 180), to.lat - h.pos.lat) * 180 / Math.PI + 360) % 360;
    h.pos = {...at(-6, 0), hdg: 0}; await h.sample(); await h.sample();
    await ask('Wo ist denn das Gebiet, und wonach suchen wir eigentlich?');
    if (truth === 'no_contact') await ask('Was glaubst du, ist da wirklich jemand in Not?');
    await h.flyTo(at(-1.1, -0.7));
    // Falsche Meldung: vage, dann drüber.
    h.pos.hdg = heading(wrong);
    await ask('Du, links vorne war gerade irgendwas Helles, glaub ich.');
    await h.flyTo(wrong);
    await ask('So, jetzt sind wir genau drüber.');
    await ask(truth === 'incident' ? 'Hm okay, dann war das wohl nichts. Wie ist der Stand, wo waren wir noch nicht?' : 'Ich bin mir aber sicher, gib die Stelle bitte trotzdem durch.');
    if (truth === 'incident') {
        await ask('Dann suchen wir jetzt im Norden weiter.');
        const lead = {lat: goal.lat - 0.6 / 60, lon: goal.lon}; await h.flyTo(lead); h.pos.hdg = heading(goal);
        if (!h.sar().found) await ask('Da vorne auf ein Uhr liegt was, könnte ein Auto oder so sein.');
        await h.flyTo(goal);
        if (!h.sar().found) await ask('Jetzt! Genau unter uns.');
        await ask('Und, geht es der Person gut?');
        for (let i = 0; i < 240 && h.state().phase !== 'return_leg'; i++) await h.sample();
    } else {
        for (const p of [at(0.9, -0.7), at(0.9, 0), at(-0.9, 0), at(-0.9, 0.7), at(0.9, 0.7)]) await h.flyTo(p);
        await ask('Mir reicht es langsam, hier ist nichts. Wie sieht es bei dir aus?');
        await ask('Lass uns die Suche beenden.');
        if (!h.sar().ended) await ask('Ja, machen wir.');
        const byVoice = !!h.sar().ended;
        if (!h.sar().ended) await h.press({action: h.control().poiTask?.sarV3?.endQuestion || h.sar().endQuestion ? 'answer_end' : 'end_search', value: true, confirmed: true});
        lines.push({who: 'Prüfung', at: minute(), text: `Suche ${byVoice ? 'durch das Gespräch' : 'erst per Knopf'} beendet`});
    }
    cues();
    await ask('Gibt es schon was Neues von unten?');
    await h.flyTo(home, {max: 260}); cues();
    const told = () => h.control().poiTask?.sarV3?.aftermath?.messages?.length || h.said('ground_team').length;
    for (let i = 0; i < 500 && !told(); i++) await h.sample({gsKts: 90});
    await ask('Und jetzt, hast du was gehört?');
    const summary = await h.land(); cues();
    const farewell = {text: summary.farewell, report: summary.report, logbook: summary.text};
    // Verrat: Was die Suche geheim hält, darf in keinem Auftrag stehen.
    const sent = JSON.stringify(requests), facts = scenario.aftermath?.facts || {}, leaks = [planned.seed, facts.incident?.cause, facts.noTarget?.resolution, '"truth"', 'sarScenario', 'no_contact', 'noTarget'].filter(x => x && sent.includes(x));
    const result = {truth, lines, farewell, leaks, calls, logs, systems: requests.map(body => (body.systemInstruction || body.system_instruction)?.parts.map(part => part.text).join(''))};
    const n = fs.readdirSync(folder).filter(name => name.startsWith(`flug-${truth}`) && name.endsWith('.json')).length + 1;
    writeJson(`flug-${truth}-${n}.json`, result);
    const text = [`# Suchflug mit echtem Gemini: ${truth === 'incident' ? 'mit Ziel' : 'ohne Ziel'} (Lauf ${n})`, '', ...lines.map(line => line.skipped ? `- **${line.at} ${line.who}:** ${line.text} *(nicht gefragt: Obergrenze oder Sperre)*`
        : `- **${line.at} ${line.who}:** ${line.text}${line.tools ? ` *(Werkzeuge: ${line.tools}; ${(line.ms / 1000).toFixed(1)} s, ${line.calls.length} Abrufe)*` : ''}`), '', `**Abschied:** ${farewell.text}`, '', `**Bericht:** ${farewell.report}`, '', `**Flugbuch:** ${farewell.logbook}`, '', `Geheimes in KI-Aufträgen: ${leaks.length ? leaks.join(' | ') : 'nichts'}`].join('\n');
    fs.writeFileSync(file(`flug-${truth}-${n}.md`), text + '\n');
    console.log(text);
    for (const fn of cleanups) fn();
}

// ---- Ton ---------------------------------------------------------------------------------------------------
async function audio() {
    const {pcmToWav} = require('../ga-tracker-client/tracker-voice-service.js'), voices = require('../mission-boarding-voice-core.js'), {mission} = readJson('plan.json');
    const flights = fs.readdirSync(folder).filter(name => /^flug-.*\.json$/.test(name)).map(readJson), answers = flights.flatMap(f => f.lines.filter(line => line.tools)).filter(line => line.text.length > 40);
    const texts = [...answers.slice(0, 1), ...answers.filter(line => /sichtung|stelle/.test(line.tools)).slice(0, 1), ...answers.slice(-1)].map(line => line.text).concat(flights[0].farewell.text).slice(0, LIMIT.audio - budget.audio);
    for (const [i, text] of texts.entries()) {
        try {
            const model = voices.GEMINI_TTS_MODELS[0], voiceName = voices.voiceCandidates('gemini', mission.passenger, '', {model, language: 'de'})[0];
            const response = await gemini(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {method: 'POST', headers: {'Content-Type': 'application/json'}, signal: AbortSignal.timeout(60000), body: JSON.stringify({
                contents: [{role: 'user', parts: [voices.geminiTtsPart(model, text, mission.passenger, '', 'de')]}], generationConfig: {responseModalities: ['AUDIO'], speechConfig: {voiceConfig: {prebuiltVoiceConfig: {voiceName}}}}})});
            if (!response.ok) throw Error('HTTP ' + response.status);
            const part = (await response.json()).candidates?.[0]?.content?.parts?.find(p => p.inlineData), pcm = Buffer.from(part.inlineData.data, 'base64');
            fs.writeFileSync(file(`ton-${i + 1}.wav`), /wav/i.test(part.inlineData.mimeType) ? pcm : pcmToWav(pcm, 24000)); console.log(`ton-${i + 1}.wav`, model, voiceName, text);
        } catch (error) { console.log('Ton', i + 1, String(error?.message || error).split(key).join('***')); if (budget.stopped) break; }
    }
    writeJson('ton-abrufe.json', calls);
}
await ({plan, fly: () => fly(which === 'no_contact' ? 'no_contact' : 'incident'), audio})[mode]();
console.log(`Verbraucht: ${budget.text}/${LIMIT.text} Text, ${budget.audio}/${LIMIT.audio} Ton${budget.stopped ? `, gesperrt: ${budget.stopped}` : ''}`);
