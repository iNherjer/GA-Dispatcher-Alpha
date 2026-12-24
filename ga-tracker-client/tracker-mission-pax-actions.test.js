'use strict';
// Missions-Intercom M2 (Umbauplan §26.17): Standby nur nach Rückfrage und Ja, Aufgaben mit festen Feldern, Ort und Überflug.
const test = require('node:test');
const assert = require('node:assert/strict');
const { v2Mission, call, say, tick, SAMPLE } = require('./tracker-mission-pax-turn-fixture.js');
const { buildPlan, runTask, TOOLS, STANDBY } = require('./tracker-mission-pax-tasks.js');
const { createPaxTasksRuntime } = require('./tracker-pax-tasks-runtime.js');
const { createRadioTools } = require('./tracker-companion-radio-tools.js');
const engineCore = require('../mission-pax-task-engine.js');
const prompts = require('../mission-pax-task-prompts.js');

const QUESTION = 'Soll ich dir Winzeln Information auf 122,105 ins Standby drehen?';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function talk(setup, text, ...steps) {
  setup.v2.script.push(...steps);
  const result = await setup.ask(text);
  assert.equal(result.ok, true, JSON.stringify(result));
  await setup.v2.settled();
  await wait(5);
  return setup.v2.answers().at(-1).answer;
}
// Die Rückfrage gilt ab 600 ms vor ihrem Ende als hörbar; ein gleich danach getipptes Ja zählt also.
const openId = v2 => /Offener Vorschlag (v\d+)/.exec(v2.system(v2.requests.length - 1))?.[1];
const confirm = v2 => (body => { const text = JSON.stringify(body); return v2.json([call('bestaetigen', { id: /Offener Vorschlag (v\d+)/.exec(text)?.[1] || 'v1' }), say('Ist drin.')]); });
const standby = (args = {}) => [call('standby_frequenz', { station: 'Ziel', ...args })];

test('standby: fixed question first, only the yes tunes, a second yes does nothing', async t => {
  const m = await v2Mission(t);
  assert.equal(await talk(m, 'Stell mir das Ziel ein', standby()), QUESTION);
  assert.equal(m.v2.tuned.length, 0);
  assert.equal(m.v2.turn.awaitingReply(), true);
  assert.equal(await talk(m, 'Ja', confirm(m.v2)), 'Ist drin.');
  assert.deepEqual(m.v2.tuned, [{ index: 1, value: '122.105' }]);
  assert.equal(m.v2.turn.awaitingReply(), false);
  await talk(m, 'Ja', confirm(m.v2), [say('Ist schon drin.')]);
  assert.equal(m.v2.tuned.length, 1);
  assert.equal(openId(m.v2), undefined);
});

test('standby: repeating the wish, another topic or a mixed answer never tunes', async t => {
  const m = await v2Mission(t);
  await talk(m, 'Stell mir das Ziel ein', standby());
  await talk(m, 'Das Ziel einstellen', standby(), [say('Sag einfach Ja.')]);
  assert.equal(m.v2.tuned.length, 0, 'same action again is not a yes');
  const mixed = await talk(m, 'Ja und erinner mich in zehn Minuten', [...standby().slice(0, 0), call('erinnern_zeit', { worum: 'Tank', minuten: 10 }), call('bestaetigen', { id: openId(m.v2) || 'v1' })]);
  assert.equal(m.v2.tuned.length, 0, 'a yes next to another wish waits');
  assert.equal(mixed, `Ist notiert, in 10 Minuten: Tank. ${QUESTION}`);
  await talk(m, 'Übrigens schönes Wetter', [say('Stimmt.')]);
  assert.equal(m.v2.turn.awaitingReply(), false, 'another topic closes the proposal');
  await talk(m, 'Ja', confirm(m.v2), [say('Was denn?')]);
  assert.equal(m.v2.tuned.length, 0);
});

test('standby: looking something up keeps it open, no drops it', async t => {
  const m = await v2Mission(t);
  await talk(m, 'Stell mir das Ziel ein', standby());
  await talk(m, 'Ist das der Turm?', [call('funkliste_ansehen')], [say('Nein, Information.')]);
  assert.equal(m.v2.turn.awaitingReply(), true);
  await talk(m, 'Nein, lass', body => m.v2.json([call('ablehnen', { id: /Offener Vorschlag (v\d+)/.exec(JSON.stringify(body))[1] }), say('Gut.')]));
  assert.equal(m.v2.turn.awaitingReply(), false);
  assert.equal(m.v2.tuned.length, 0);
});

test('a yes spoken before the question was heard does not count, the question comes again', async t => {
  const m = await v2Mission(t);
  await talk(m, 'Stell mir das Ziel ein', standby());
  const early = Date.now() - 5000;
  for (const payload of [{ text: 'Ja', spoken: true, capturedAt: early }, { text: 'Ja', spoken: true }]) {
    m.v2.script.push(confirm(m.v2));
    assert.equal((await m.h.intent('pax_free_question', payload)).ok, true);
    await m.v2.settled(); await wait(5);
    assert.equal(m.v2.answers().at(-1).answer, QUESTION);
    assert.equal(m.v2.tuned.length, 0);
  }
  m.v2.script.push(confirm(m.v2));
  await m.h.intent('pax_free_question', { text: 'Ja', spoken: true, capturedAt: Date.now() }); await m.v2.settled();
  assert.equal(m.v2.tuned.length, 1);
});

test('an unheard question, a mission end or a new run drops the proposal', async t => {
  const m = await v2Mission(t);
  await talk(m, 'Stell mir das Ziel ein', standby());
  const run = m.h.manager.getActiveRun(), base = { missionId: run.missionId, runId: run.runId, prompt: 'p', question: 'q', at: Date.now(), apiKey: 'k' };
  m.v2.turn.reset('farewell', run);
  assert.equal(m.v2.turn.awaitingReply(), false);
  assert.equal(await m.v2.turn.run({ ...base, effectId: 'late', fetchRemote: async () => null }), null);
  assert.equal(m.v2.tuned.length, 0);
  // Nicht gehört: played meldet heard=false.
  const n = await v2Mission(t, { runId: 'run-2' });
  const own = n.h.manager.getActiveRun();
  const result = await n.v2.turn.run({ missionId: own.missionId, runId: own.runId, prompt: 'p', question: 'q', at: Date.now(), capturedAt: Date.now(), apiKey: 'k', effectId: 'x1',
    fetchRemote: async () => n.v2.json(standby()) });
  assert.equal(result.text, QUESTION);
  assert.equal(n.v2.turn.awaitingReply(), false, 'not yet heard');
  n.v2.turn.played({ missionId: own.missionId, runId: own.runId, effectId: 'x1', heard: false });
  assert.equal(n.v2.turn.awaitingReply(), false);
});

test('standby: COM 2, spoken numbers and English', async t => {
  const logs = [];
  const radio = createRadioTools({ radioList: () => null, radioCatalog: () => [], tuneRadio: async () => ({ ok: true }), sample: {}, now: Date.now, log: line => logs.push(line) });
  assert.equal(radio.standbyProposal('Freiburg', '118,255').fehler, 'Funkliste gerade leer', 'unchanged for the free flight companion');
  assert.equal(radio.standbyProposal('Freiburg', '118,255', { said: 'Stell mal was ein' }).fehler, 'Funkliste gerade leer', 'never an invented number');
  assert.equal(radio.standbyProposal('Freiburg', '118,255', { said: 'Stell 118,255 ein' }).proposal.question, 'Soll ich dir die Frequenz auf 118,255 ins Standby drehen?');
  const m = await v2Mission(t, {}, { language: 'en' });
  assert.equal(await talk(m, 'Set up the destination on COM 2', standby({ com: 2 })), 'Shall I put Winzeln Information 122.105 into standby on COM 2 for you?');
  await talk(m, 'Yes', confirm(m.v2));
  assert.deepEqual(m.v2.tuned, [{ index: 2, value: '122.105' }]);
});

test('a failed answer after the yes still says what was done', async t => {
  const m = await v2Mission(t);
  await talk(m, 'Stell mir das Ziel ein', standby());
  const down = () => ({ ok: false, status: 503, json: async () => ({}) });
  assert.equal(await talk(m, 'Ja', body => m.v2.json([call('bestaetigen', { id: /Offener Vorschlag (v\d+)/.exec(JSON.stringify(body))[1] })]), down, down), 'Ist im Standby.');
});

test('model down while the question is open: the same question again, never a promise from the old prompt; a failed radio is said', async t => {
  const m = await v2Mission(t, {}, { turnOptions: { tuneRadio: async () => ({ ok: false, error: 'x' }) } });
  const down = () => ({ ok: false, status: 503, json: async () => ({}) });
  await talk(m, 'Stell mir das Ziel ein', standby());
  assert.equal(await talk(m, 'Ja', down, down), QUESTION);
  assert.equal(m.v2.turn.awaitingReply(), true);
  m.v2.script.length = 0;
  assert.equal(await talk(m, 'Ja', body => m.v2.json([call('bestaetigen', { id: /Offener Vorschlag (v\d+)/.exec(JSON.stringify(body))[1] })]), down, down), 'Das Einstellen hat gerade nicht geklappt.');
  assert.equal(m.v2.turn.awaitingReply(), false);
});

test('tasks: fixed confirmation from the engine, change and cancel by number, honest refusals, nothing personal in the log', async t => {
  const m = await v2Mission(t);
  assert.equal(await talk(m, 'Erinner mich in zehn Minuten an den Tank', [call('erinnern_zeit', { minuten: 10, worum: 'Tank umschalten' }), say('Mach ich, in fünf Minuten!')]),
    'Ist notiert, in 10 Minuten: Tank umschalten.', 'the fixed sentence replaces a wrong promise');
  assert.equal(await talk(m, 'Lieber in fünf', [call('erinnern_zeit', { minuten: 5, aufgabe_nr: 1 })]), 'Geändert, in 5 Minuten: Tank umschalten.');
  assert.match(m.v2.system(m.v2.requests.length - 1), /DEINE AUFGABEN[\s\S]*1\. in 10 Min/);
  assert.equal(await talk(m, 'Vergiss das', [call('aufgabe_streichen', { nr: 1 })]), 'Gut, das ist gestrichen.');
  assert.match(await talk(m, 'Fahr die Klappen aus', [call('nicht_moeglich', { grund: 'cockpit' })]), /fass ich lieber nichts an/);
  assert.equal(m.h.logs.filter(line => /^PAX_TASK apply/.test(line)).length, 3);
  assert.ok(![...m.h.logs, ...m.v2.logs].some(line => /PAX_T(ASK|OOL|URN)/.test(line) && /Tank um|Klappen/.test(line)));
  assert.ok(!m.h.logs.some(line => /plan ms=/.test(line)), 'no planner request in the new way');
});

test('place and river reminders: found place, honest miss, river by name, no coordinates in the log', async t => {
  const placeKnowledge = { lookup: async ({ name }) => (/Wolfach/.test(name) ? { status: 'ok', title: 'Wolfach', at: { lat: 48.2987, lon: 8.2213 } } : { status: 'none' }) };
  const cache = { lookup: async () => ({ features: [{ kind: 'river', name: 'Kinzig' }] }), borderNear: async () => ({ distanceM: 99999 }), publicState: () => ({}), update() {}, close() {} };
  const surroundings = { lookup: async () => ({ features: [{ kind: 'river', name: 'Kinzig' }] }), update() {} };
  const m = await v2Mission(t, { runtimeOptions: { surroundings } }, { turnOptions: { placeKnowledge, createSurroundings: () => cache } });
  assert.equal(await talk(m, 'Sag Bescheid über Wolfach', [call('erinnern_ort', { ort: 'Wolfach', worum: 'Foto', vorlauf: 'minuten_vorher', vorlauf_wert: 3 })]), 'Ist notiert, 3 Minuten vor Wolfach: Foto.');
  assert.match(await talk(m, 'Und bei Xyzstadt', [call('erinnern_ort', { ort: 'Xyzstadt', worum: 'Foto' })]), /^Xyzstadt finde ich gerade nicht sicher/);
  assert.equal(await talk(m, 'Und fünf Minuten vor der Kinzig', [call('erinnern_ort', { ort: 'Kinzig', worum: 'funken', vorlauf: 'minuten_vorher', vorlauf_wert: 5 })]),
    'Ist notiert, beim Überfliegen von Kinzig: funken. Vorher kann ich das nicht erkennen, erst wenn wir drüber sind.');
  assert.ok(![...m.h.logs, ...m.v2.logs].some(line => /48\.29|8\.22|Wolfach|Kinzig/.test(line) && !/^VOICE_TEXT /.test(line)));
  await m.h.sample();
  for (let i = 0; i < 20; i++) await tick();
  await m.h.sample();
  for (let i = 0; i < 40; i++) await tick();
  assert.equal(m.v2.effects('pax_task_due').length, 1, 'the river fires');
  assert.match(m.v2.effects('pax_task_due')[0].payload.prompt, /beim Ueberfliegen: Kinzig/);
});

test('due task with radio: nothing is tuned, the message ends with the fixed question, the yes tunes', async t => {
  const tunedInMission = [];
  const m = await v2Mission(t, { runtimeOptions: { tunePaxRadio: async request => { tunedInMission.push(request); return { ok: true }; } } }, { plain: 'Du wolltest den Funk vorbereiten.' });
  assert.match(await talk(m, 'In einer Minute 122,105 vorbereiten', [call('erinnern_zeit', { minuten: 1, worum: 'Funk', dann: ['funk_standby'], frequenz: '122,105' })]), /in einer Minute: Funk\. Bevor ich dann am Funk drehe, frag ich dich\.$/);
  for (let i = 0; i < 75 && !m.v2.effects('pax_task_due').length; i++) await m.h.sample();
  for (let i = 0; i < 100 && m.v2.effects('pax_task_due').some(effect => effect.status === 'requested'); i++) await wait(3);
  const due = m.v2.effects('pax_task_due').at(-1);
  assert.deepEqual(due.payload.paxOffer, { value: '122.105', station: '', com: 1 });
  assert.doesNotMatch(due.payload.prompt, /auf Standby gestellt/);
  assert.match(m.v2.logs.find(line => /VOICE_TEXT /.test(line) && /Funk vorbereiten/.test(line)) || '', /Du wolltest den Funk vorbereiten\. Soll ich dir .*122,105 ins Standby drehen\?/);
  assert.equal(tunedInMission.length + m.v2.tuned.length, 0);
  await talk(m, 'Ja', confirm(m.v2));
  assert.deepEqual(m.v2.tuned, [{ index: 1, value: '122.105' }]);
});

test('tools: no mission command, route or destination among them, every field map stays inside the engine', () => {
  const names = [...TOOLS, STANDBY].map(tool => tool.name);
  assert.equal(new Set(names).size, names.length);
  assert.ok(!names.some(name => /mission|start|abschluss|ziel_setzen|direct|route|auftrag/.test(name)));
  assert.equal(buildPlan('erinnern_flugwert', { wert: 'constructor', bedingung: 'toString', worum: 'x' }).value, undefined);
  assert.equal(buildPlan('erinnern_zeit', { minuten: 5, aufgabe_nr: 0, worum: 'x' }).op, 'create', 'a zero from the model is not a task number');
  assert.deepEqual(buildPlan('aufgabe_streichen', { nr: 2 }, [7]), { op: 'cancel', taskId: -1 });
});

// ---- Jede Aufgabenart: Werkzeugfelder -> Engine -> Bestätigung -> fällig -------------------------------------
const START = { onGround: false, gsKts: 100, altFt: 4500, vsFpm: 0, lat: 48, lon: 8, hdg: 0, simLocalTimeSeconds: 36000, fuelWeightLbs: 240, fuelTotalGallons: 40, fuelLeftGal: 20, fuelRightGal: 20, fuelCapacityGal: 50 };
const ROUTE = { plan: { waypoints: [{ name: 'Start' }, { name: 'Titisee' }, { name: 'Ziel' }], legs: [{ endDistanceNm: 14 }, { endDistanceNm: 40 }] }, facts: { nextIndex: 1, nextNm: 12, totalNm: 40, remainingNm: 38 } };
function engineSetup(overrides = {}) {
  const logs = [], submitted = [], fd = { ...START };
  const deps = { log: line => logs.push(line), now: () => 0, telemetry: () => fd, route: () => ({ plan: null, facts: null }), context: () => ({ baseContext: 'Passagier' }),
    flightState: () => 'enroute', situation: () => '', lookupData: () => 'Daten', radioList: () => null, pickFrequency: () => ({ value: '118.500', station: 'Turm' }), canSpeak: () => true,
    submit: (snapshot, cue) => { submitted.push(cue); return { ok: true }; }, speechQueued: () => {}, hadAirborne: () => true, offerStandby: true,
    airspaceAhead: { check: async () => [] }, ...overrides };
  return { runtime: createPaxTasksRuntime(deps), fd, logs, submitted, deps };
}
const snap = { runId: 'run-1' };
const CASES = [
  ['time', 'erinnern_zeit', { minuten: 1 }, 'Ist notiert, in einer Minute: Tank.', 'Got it, in one minute: Tank.', {}],
  ['clock', 'erinnern_zeit', { uhrzeit: '10:01' }, 'Ist notiert, um 10:01 Uhr: Tank.', 'Got it, at 10:01: Tank.', {}],
  ['landing', 'erinnern_strecke', { stelle_der_route: 'landung' }, 'Ist notiert, nach der Landung: Tank.', 'Got it, after landing: Tank.', { onGround: true, gsKts: 5 }],
  ['altitude', 'erinnern_flugwert', { wert: 'hoehe', bedingung: 'erreicht', grenze: 6000 }, 'Ist notiert, wenn die Höhe 6000 Fuß erreicht: Tank.', 'Got it, when our altitude reaches 6000 feet: Tank.', { altFt: 6010 }],
  ['speed', 'erinnern_flugwert', { wert: 'fahrt', bedingung: 'unter', grenze: 70 }, 'Ist notiert, wenn die Geschwindigkeit unter 70 Knoten geht: Tank.', 'Got it, when our speed goes below 70 knots: Tank.', { gsKts: 60 }],
  ['sink', 'erinnern_flugwert', { wert: 'steigrate', bedingung: 'unter', grenze: -1000 }, 'Ist notiert, wenn die Sinkrate 1000 Fuß pro Minute überschreitet: Tank.', 'Got it, when we go beyond 1000 feet per minute of descent: Tank.', { vsFpm: -1500 }],
  ['hold', 'erinnern_flugwert', { wert: 'hoehe', bedingung: 'halten', toleranz: 200 }, 'Ist notiert, wenn die Höhe mehr als 200 Fuß abweicht: Tank.', 'Got it, when our altitude is off by more than 200 feet: Tank.', { altFt: 4000 }],
  ['fuel', 'spritstand_ueberwachen', { grenze: 20, einheit: 'gallonen' }, 'Ist notiert, wenn der Sprit auf 20 Gallonen fällt: Tank.', 'Got it, when the fuel drops to 20 gallons: Tank.', { fuelWeightLbs: 110, fuelTotalGallons: 18 }],
  ['left tank', 'spritstand_ueberwachen', { grenze: 10, einheit: 'gallonen', tank: 'links' }, 'Ist notiert, wenn der linke Tank auf 10 Gallonen fällt: Tank.', 'Got it, when the left tank drops to 10 gallons: Tank.', { fuelLeftGal: 9 }],
  ['percent', 'spritstand_ueberwachen', { grenze: 50, einheit: 'prozent' }, 'Ist notiert, wenn der Sprit auf 50 Prozent fällt: Tank.', 'Got it, when the fuel drops to 50 percent: Tank.', { fuelTotalGallons: 24 }],
  ['imbalance', 'spritstand_ueberwachen', { grenze: 5, einheit: 'gallonen', tank: 'unterschied' }, 'Ist notiert, wenn die Tanks 5 Gallonen auseinander sind: Tank.', 'Got it, when the tanks are 5 gallons apart: Tank.', { fuelLeftGal: 14 }],
  ['weather', 'erinnern_wetter', { ausloeser: 'regen' }, 'Ist notiert, wenn es regnet: Tank.', 'Got it, when it starts raining: Tank.', { precipState: 4 }]
];
for (const [label, name, args, german, english, change] of CASES) test(`task ${label}: confirmed in both languages and due once`, async () => {
  const { runtime, fd, submitted } = engineSetup();
  const planned = buildPlan(name, { worum: 'Tank', ...args });
  assert.equal(runtime.apply({ runId: 'english' }, { plan: planned, question: 'x', language: 'en' }).text, english);
  let at = 1000;
  runtime.observe(snap, at);
  const made = runtime.apply(snap, { plan: planned, question: 'x', language: 'de' });
  assert.deepEqual([made.ok, made.status, made.text], [true, 'created', german]);
  for (let i = 0; i < 3; i++) runtime.observe(snap, at += 5000);
  await tick(); assert.equal(submitted.length, 0);
  Object.assign(fd, change);
  for (let i = 0; i < 14; i++) { fd.simLocalTimeSeconds += 5; runtime.observe(snap, at += 5000); }
  await tick(); assert.equal(submitted.length, 1);
  assert.match(submitted[0].prompt, /Worum es geht[^\n]*Tank/);
});

test('endurance, waypoint, destination, half way and airspace: planned and spoken', () => {
  const s = { t: 0, clockS: 0, altFt: 4500, gsKt: 100, vsFpm: 0, onGround: false, waypoints: ['Start', 'Titisee', 'Ziel'], waypointsNm: [null, 14, 40], nextIndex: 1, destination: 'Ziel', destNm: 40,
    routeFraction: 0, airspacesAhead: [], weather: {}, linesHit: [], lat: 48, lon: 8, fuel: { lbs: 300, gal: 50, enduranceMin: 90 } };
  for (const [name, args, german, english, change] of [
    ['spritstand_ueberwachen', { grenze: 30, einheit: 'minuten' }, 'wenn der Sprit nur noch 30 Minuten reicht', 'when the fuel only lasts 30 minutes', { fuel: { lbs: 90, gal: 15, enduranceMin: 29 } }],
    ['erinnern_strecke', { stelle_der_route: 'ziel', vorlauf: 'minuten_vorher', vorlauf_wert: 10 }, '10 Minuten vor dem Ziel', '10 minutes before the destination', { destNm: 12 }],
    ['erinnern_strecke', { stelle_der_route: 'anteil', anteil_prozent: 50 }, 'nach 50 Prozent der Strecke', 'after 50 percent of the route', { routeFraction: 0.6 }],
    ['erinnern_luftraum', { arten: ['ctr', 'd'], vorlauf: 'minuten_vorher', vorlauf_wert: 2 }, '2 Minuten vor dem nächsten Einflug: Kontrollzone oder Luftraum Delta', '2 minutes before the next: control zone or class Delta airspace', null]
  ]) {
    const engine = engineCore.createEngine();
    const result = engine.apply({ ...buildPlan(name, { worum: 'x', ...args }), feasible: true }, 'x', s);
    assert.equal(result.kind, 'created', JSON.stringify(result));
    assert.equal(engineCore.spokenWhen(result.task), german);
    assert.equal(engineCore.spokenWhen(result.task, 'en'), english);
    engine.tick({ ...s, t: 1 });
    if (change) { let due = 0; for (let i = 2; i < 40; i++) due += engine.tick({ ...s, ...change, t: i }).length; assert.equal(due, 1, german); }
  }
});

test('lead: asked for when the number is missing; miles work for places too', async () => {
  const ctx = { sample: { position: () => ({ lat: 48, lon: 8 }) }, surroundings: { get: () => null }, places: { locate: async () => ({ title: 'Wolfach', at: { lat: 48.3, lon: 8 } }) } };
  const plans = [], go = args => runTask('erinnern_ort', { ort: 'Wolfach', art: 'unbekannt', worum: 'sinken', ...args }, { ctx, applyTask: async info => { plans.push(info.plan); return { ok: true, status: 'created', text: 'ok' }; }, run: {}, taskIds: [], language: 'de' });
  assert.match((await go({ vorlauf: 'meilen_vorher' })).speak, /^Wie viele Minuten oder Meilen vorher/);
  assert.equal(plans.length, 0);
  await go({ vorlauf: 'meilen_vorher', vorlauf_wert: 3 }); await go({ vorlauf: 'dort', vorlauf_wert: 0 });
  assert.deepEqual(plans.map(plan => [plan.trigger, plan.leadNm, plan.leadMinutes]), [['place', 3, undefined], ['place', undefined, undefined]]);
});

test('changing the lead replaces the old one, also back to none', () => {
  const { runtime } = engineSetup();
  const go = (args, ids = []) => runtime.apply(snap, { plan: buildPlan('erinnern_ort', { worum: 'Foto', ...args }, ids), question: 'x' }).text;
  const place = { trigger: 'place', place: { name: 'Wolfach', lat: 48.5, lon: 8 } };
  runtime.apply(snap, { plan: { ...buildPlan('erinnern_ort', { worum: 'Foto', vorlauf: 'meilen_vorher', vorlauf_wert: 3 }), ...place }, question: 'x' });
  const ids = runtime.taskIds(snap);
  assert.equal(go({ aufgabe_nr: 1, vorlauf: 'minuten_vorher', vorlauf_wert: 5 }, ids), 'Geändert, 5 Minuten vor Wolfach: Foto.');
  assert.equal(go({ aufgabe_nr: 1, vorlauf: 'dort' }, ids), 'Geändert, über Wolfach: Foto.');
  assert.equal(runtime.taskIds(snap).length, 1);
});

test('waypoint by name, next waypoint, unknown name and nothing planned', () => {
  const setup = engineSetup({ route: () => ROUTE });
  const plan = wegpunkt => buildPlan('erinnern_strecke', { stelle_der_route: 'wegpunkt', wegpunkt, worum: 'funken', vorlauf: 'meilen_vorher', vorlauf_wert: 3 });
  const named = setup.runtime.apply(snap, { plan: plan('titisee'), question: 'x' });
  assert.equal(named.text, 'Ist notiert, 3 Meilen vor Titisee: funken.', setup.logs.join('|'));
  assert.equal(setup.runtime.apply(snap, { plan: plan(''), question: 'x' }).text, 'Ist notiert, 3 Meilen vor Titisee: funken.');
  assert.equal(setup.runtime.apply(snap, { plan: plan('Hamburg'), question: 'x' }).ok, false);
  assert.equal(engineSetup().runtime.apply(snap, { plan: plan('Titisee'), question: 'x' }).ok, false);
});

test('repeating needs his own words; steps look things up only when due', async () => {
  const { runtime, submitted } = engineSetup({ radioList: () => [{}] });
  const plan = buildPlan('erinnern_zeit', { minuten: 1, worum: 'Höhe', dauerhaft_worte: 'jede Minute', dann: ['ladung_ansehen', 'auftrag_ansehen', 'naechste_plaetze', 'funk_nachsehen'], stelle: 'Turm' });
  assert.equal(runtime.apply({ runId: 'once' }, { plan, question: 'Sag mir gleich die Höhe' }).text, 'Ist notiert, in einer Minute: Höhe.');
  assert.equal(runtime.apply(snap, { plan, question: 'Sag mir jede Minute die Höhe' }).text, 'Ist notiert, jede Minute: Höhe.');
  let at = 1000; runtime.observe(snap, at);
  for (let i = 0; i < 26; i++) { runtime.observe(snap, at += 5000); await tick(); }
  assert.equal(submitted.length, 2);
  assert.match(submitted[0].prompt, /118\.500/);
});

test('place: due on the way there, not on the ground, not when flying away; survives a restart', async () => {
  let saved = null;
  const store = { load: () => (saved ? JSON.parse(JSON.stringify(saved)) : { t: 0, engine: { tasks: [], nextId: 1 } }), save: (runId, state) => { saved = JSON.parse(JSON.stringify(state)); }, clear: () => {} };
  const plan = { ...buildPlan('erinnern_ort', { ort: 'x', worum: 'Foto', vorlauf: 'minuten_vorher', vorlauf_wert: 3 }), trigger: 'place', place: { name: 'Wolfach', lat: 48.5, lon: 8 } };
  const first = engineSetup({ store });
  first.fd.onGround = true; first.fd.lat = 48.5;
  first.runtime.apply(snap, { plan, question: 'x' });
  first.runtime.observe(snap, 1000); await tick();
  assert.equal(first.submitted.length, 0, 'never on the ground');
  first.fd.onGround = false; first.fd.lat = 48.44;
  assert.ok(saved, 'stored');
  const second = engineSetup({ store }); // Neustart
  second.fd.lat = 48.56; second.runtime.observe(snap, 1000); second.fd.lat = 48.58; second.runtime.observe(snap, 6000); await tick();
  assert.equal(second.submitted.length, 0, 'flying away');
  second.fd.lat = 48.2; second.runtime.observe(snap, 11000); second.fd.lat = 48.4; second.runtime.observe(snap, 16000); second.fd.lat = 48.42; second.runtime.observe(snap, 21000); await tick();
  assert.equal(second.submitted.length, 1, 'three minutes before');
  assert.match(second.submitted[0].prompt, /3 Min vor Wolfach/);
});

test('line: river and border from the map tiles, at most every 15 s, refused without tiles', async () => {
  let near = false, calls = 0;
  const surroundings = { lookup: async () => { calls++; return { features: near ? [{ kind: 'river', name: 'Alter Rhein' }] : [] }; }, borderNear: async (here, { country }) => ({ distanceM: near && country === 'FRA' ? 500 : 9000 }) };
  const { runtime, submitted, logs } = engineSetup({ surroundings });
  const line = (kind, extra) => ({ op: 'create', task: 'funken', trigger: 'line', line: { name: 'Rhein', kind, words: ['rhein'], country: '', ...extra } });
  assert.equal(runtime.apply(snap, { plan: line('river'), question: 'x', language: 'en' }).text, 'Got it, when we cross Rhein: funken.');
  assert.equal(runtime.apply(snap, { plan: line('border', { country: 'FRA' }), question: 'x' }).text, 'Ist notiert, wenn wir die Grenze überfliegen: funken.');
  let at = 1000;
  for (let i = 0; i < 6; i++) { runtime.observe(snap, at += 5000); await tick(); }
  assert.equal(calls, 2); assert.equal(submitted.length, 0);
  near = true;
  for (let i = 0; i < 12; i++) { runtime.observe(snap, at += 5000); await tick(); }
  assert.equal(submitted.length, 2, logs.join('|'));
  assert.equal(engineSetup().runtime.apply(snap, { plan: line('river'), question: 'x' }).ok, false);
});

test('due facts: an offered frequency is never told as set', () => {
  const facts = prompts.dueFacts({ task: { trigger: 'time', intervalS: 60, dueS: 0, steps: [{ tool: 'radio_standby' }] } }, { tools: [{ tool: 'radio_standby', ok: false, offer: { value: '118.500' }, text: 'x' }] });
  assert.match(facts, /gleich nach deiner Meldung gefragt/); assert.match(facts, /nichts verstellt/);
});
