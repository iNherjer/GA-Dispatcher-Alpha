#!/usr/bin/env node
'use strict';
// Vergleichswerte des Missions-Intercoms (Umbauplan §26.18): dieselben Fragen in jedem Betriebsfall, dazu alles, was
// an die KI geht, und alles, was in der Mission ankommt. Läuft gegen einen beliebigen Stand, ohne Netz.
//   node tools/mission-intercom-compare.cjs <wurzelordner> > stand.json   zwei Stände danach mit diff vergleichen
const path = require('node:path'), fs = require('node:fs'), os = require('node:os'), Module = require('node:module');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..')), T = path.join(root, 'ga-tracker-client');
const req = Module.createRequire(path.join(T, 'x.js'));
const { createIntercomV2, aptMission, call, say, SAMPLE } = req('./tracker-mission-pax-turn-fixture.js');
const lookups = req('./tracker-pax-lookups.js');
const { createTrackerVoiceService } = req('./tracker-voice-service.js');
const only = process.argv[3] || '';
const RADIO = () => lookups.normalizeRadioList({ schema: lookups.RADIO_LIST_SCHEMA, dest: { icao: 'EDTW', name: 'Winzeln', freqs: [{ label: 'INFO', value: '122.105' }] },
  nearest: { airports: [{ icao: 'EDTW', name: 'Winzeln', lat: 48.28, lon: 8.43, frequency: { label: 'INFO', value: '122.105' } }] }, current: { station: 'Langen Information', frequency: '128.950' } });
// Frage -> Antwort des alten Wegs (Textaktion) und Schritte des neuen Wegs.
const TURNS = [
  ['Wie weit ist es noch?', 'Nicht mehr weit.', () => [[call('position_bestimmen')], [say('Nicht mehr weit.')]]],
  ['Was ist das für eine Kirche da links?', 'Moment.\n[AKTION: look_outside]', () => [[say('Schöne Kirche.')]]],
  ['Merk dir bitte, dass ich in Winzeln Kuchen will.', 'Ist notiert.\n[AKTION: remember]', () => [[call('merken')]]],
  ['Erinner mich in fünf Minuten an den Tank.', 'Mach ich.\n[AKTION: task]', () => [[call('erinnern_zeit', { was: 'Tank', minuten: 5 })], [say('Mach ich.')]]],
  ['Sag Bescheid, wenn wir da sind.', 'Klar, mach ich.', () => [[say('Klar.')]]],
  ['Wie viel Sprit haben wir?', '[AKTION: check_fuel]', () => [[call('tank_ansehen')], [say('Reicht.')]]],
  ['Welche Frequenz hat Winzeln?', '[AKTION: check_radio]', () => [[call('funkliste_ansehen')], [say('Eins zwei zwei.')]]],
  ['Was haben wir geladen?', '[AKTION: check_manifest]', () => [[call('ladung_ansehen')], [say('Protokolle.')]]],
  ['Was steht noch an?', '[AKTION: check_mission_status]', () => [[call('auftrag_ansehen')], [say('Hinfliegen.')]]],
  ['Welcher Platz ist am nächsten?', '[AKTION: check_nearest]', () => [[call('naechste_plaetze')], [say('Winzeln.')]]],
  ['Schau mal nach anderen Fliegern.', 'Mach ich.\n[AKTION: watch_airspace]', () => [[call('verkehr_beobachten')]]],
  ['Stell Winzeln ein.', 'Mach ich.\n[AKTION: task]', () => [[call('standby_frequenz', { station: 'Winzeln' })]]],
  ['Fehlerfall.', null, () => [() => ({ ok: false, status: 400 })]],
  ['Du Idiot', 'Na hör mal.', () => [[say('x')]]]
];
const MENU = ['pax_wellbeing', 'pax_cargo', 'pax_weather', 'pax_watch_airspace', 'pax_task', 'pax_view', 'pax_smalltalk', 'pax_not_understood'];
const MODES = {
  openai: { provider: 'openai', key: true }, openai_en: { provider: 'openai', key: true, language: 'en' }, openai_ki_aus: { provider: 'openai', key: true, off: true },
  gemini_ohne_schluessel: { provider: 'gemini' }, openai_ohne_schluessel: { provider: 'openai' }, v2: { provider: 'gemini', key: true }, v2_ki_aus: { provider: 'gemini', key: true, off: true }
};
const seen = new Map();
const clean = value => JSON.parse(JSON.stringify(value === undefined ? null : value, (k, v) => (['startedAt', 'updatedAt', 'createdAt', 'ms'].includes(k) ? undefined
  : typeof v === 'number' && v > 1.6e12 ? '<zeit>' : typeof v === 'string' ? v.replace(/\b1[6-9]\d{11}\b/g, '<zeit>').replace(/\bms=\d+/g, 'ms=*').replace(/waitMs=\d+/g, 'waitMs=*') : v)));
async function mission(name) {
  const mode = MODES[name], v2 = mode.provider === 'gemini' && mode.key, after = [], t = { after: fn => after.push(fn) }, sent = [], fragen = [];
  const answer = body => TURNS.find(([q]) => JSON.stringify(body).includes(q));
  const plain = (body, url) => {
    sent.push({ url: String(url), body });
    const hit = [...TURNS].reverse().find(([q]) => { const p = JSON.stringify(body); const at = p.lastIndexOf('Der Pilot sagt zu dir: '); return at >= 0 && p.slice(at).includes(q); }) || answer(body);
    const text = hit ? hit[1] : 'Schön hier oben.';
    if (text === null) return { ok: false, status: 400, json: async () => ({}) };
    return mode.provider === 'openai' ? { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: text } }] }) }
      : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] }) };
  };
  const audioControl = mode.off ? { snapshot: () => ({ settings: { enabled: false, paxEnabled: false, effectsEnabled: false } }) } : null;
  const c = createIntercomV2({ language: mode.language || 'de', plain, serviceOptions: { provider: mode.provider, apiKey: mode.key ? 'test-key' : '', audioControl }, boardingOptions: v2 ? {} : { paxTurn: null } });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-compare-')); after.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  // Aufgaben aus einer älteren Tracker-Version, bereits gespeichert.
  const runId = `run-${name}`, tuned = [];
  const h = await aptMission(t, { runId, runtimeOptions: { ...c.options, missionIntercom: v2 ? 'v2' : undefined, paxTasksDirectory: dir, paxNotesDirectory: dir, getPaxRadioList: RADIO,
    landscapeLookup: async () => ({ status: 'ok', features: [{ kind: 'church', name: 'St. Martin', distanceNm: 1.2, relDeg: 270, bearing: 270 }] }),
    planPaxTask: async request => (typeof c.service?.planPaxTask === 'function' ? c.service.planPaxTask(request) : { ok: false, error: 'planner_unavailable' }), tunePaxRadio: async r => { tuned.push(r); return { ok: true }; } } });
  c.attach(h);
  const settle = async () => { for (let i = 0; i < 6; i++) { await c.settled(); await h.sample({ ...SAMPLE, traffic: undefined }); } await c.settled(); };
  for (const [question, , steps] of TURNS) {
    if (v2) c.script = steps(); // Rest eines Falls gehört nicht zum nächsten
    const asked = await h.intent('pax_free_question', { text: question, spoken: true, capturedAt: Date.now() });
    fragen.push({ frage: question, ok: asked.ok, fehler: asked.error || '' });
    await settle();
  }
  for (const id of MENU) { const asked = await h.intent(id, {}); fragen.push({ menue: id, ok: asked.ok, fehler: asked.error || '' }); await settle(); }
  const state = h.manager.getExecutionSnapshot().state;
  const out = { fragen, gesendet: sent, neuerWeg: c.requests, auftraege: state.effects.filter(e => e.type === 'voice.flight').map(e => ({ id: e.effectId, status: e.status, payload: e.payload, result: e.result })),
    verlauf: state.voice.paxConversation, gedreht: tuned, protokoll: c.logs.concat(h.logs).filter(l => /PAX_|VOICE_TEXT|VOICE_PAX|FILLER|INTERCOM/.test(l)),
    ablage: fs.readdirSync(dir).sort().map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')]) };
  try { h.runtime.detachSimulator?.(); } catch {}
  after.reverse().forEach(fn => fn());
  return clean(out);
}
// Sprachdienst allein, mit Ton: Textaktionen, Füllsatz, Entscheidung.
async function voice(provider, key) {
  const sent = [], logs = [], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-compare-v-')), out = [];
  const texts = { look: '[AKTION: look_outside]', task: 'Mach ich. [AKTION: task]', note: 'Notiert. [AKTION: remember]', fremd: 'Hallo. [AKTION: check_fuel]', ohne: 'Einfach so.' };
  const service = createTrackerVoiceService({ provider, apiKey: key ? 'test-key' : '', audioCueDirectory: false, fillerDirectory: dir, random: () => 0, log: l => logs.push(l), missionLanguage: () => 'de',
    fetchRemote: async (url, o) => { sent.push({ url: String(url), body: JSON.parse(o.body) }); if (/speech/.test(url)) return { ok: true, status: 200, headers: { get: () => 'audio/mpeg' }, arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer };
      const id = Object.keys(texts).find(k => o.body.includes(`Fall ${k}`)); return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: texts[id] || 'x' } }] }) }; } });
  for (const id of Object.keys(texts)) {
    const got = []; let job;
    try { service.request({ effectId: `v:${id}`, kind: 'pax_query', paxMenuRequest: true, prompt: `Fall ${id}`, fallbackText: 'Rückfall.', paxActions: ['look_outside', 'task', 'remember'], taskProbe: 'Probe', speaker: { name: 'Mara' }, onTextReady: x => got.push(x) });
      for (let i = 0; i < 100; i++) { job = service.get(`v:${id}`); if (job && job.status !== 'pending') break; await new Promise(r => setTimeout(r, 5)); } } catch (error) { job = { fehler: error.code || error.message }; }
    out.push({ id, got, job });
  }
  fs.rmSync(dir, { recursive: true, force: true });
  return clean({ sent, out, logs: logs.filter(l => /VOICE|PAX/.test(l)) });
}
(async () => {
  const result = {};
  for (const name of Object.keys(MODES)) if (!only || only === name) result[name] = await mission(name);
  if (!only) { result.sprachdienst_openai = await voice('openai', true); result.sprachdienst_openai_ohne = await voice('openai', false); }
  process.stdout.write(JSON.stringify(result, null, 1) + '\n', () => process.exit(0));
})().catch(error => { console.error(error); process.exit(1); });
