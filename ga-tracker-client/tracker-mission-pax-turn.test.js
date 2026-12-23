'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const execution = require('../mission-execution-core.js');
const outputLanguage = require('../mission-output-language.js');
const { createMissionAuthorityManager } = require('./mission-authority-core.js');
const { createTrackerMissionExecutionRuntime } = require('./tracker-mission-execution-runtime.js');
const { createMissionPaxTurn, readMissionIntercomSwitch, buildSystem, spokenWeight, FRONT, WATCH_STATE, OWN_TOOLS } = require('./tracker-mission-pax-turn.js');
const { createIntercomV2, assertMissionTurn, call, say, tick, SAMPLE } = require('./tracker-mission-pax-turn-fixture.js');

const complete = () => ({ ok: true, status: 'completed' });
const CARGO = [{ id: 'protocols', label: 'Messprotokolle', status: 'loaded', required: false, weightLbs: 15 }, { id: 'case', label: 'Instrumentenkoffer', status: 'loaded', required: false, weightLbs: 22 }];

/** APT-Lauf bis in den Flug. runtimeOptions kommt aus createIntercomV2 (v2) oder ist leer (alter Weg). */
async function aptMission(t, { taskDomain = 'charter', passenger = true, runtimeOptions = {}, runId = 'run-v2', cargo = CARGO } = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-pax-turn-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const missionId = 'mission-pax-turn';
  const bundle = { version: 2, missionId, adapter: 'apt', descriptor: { primaryAdapter: 'apt' },
    missionState: { currentMissionData: { missionId, missionType: 'apt', start: 'EDTW', dest: 'EDTL', aptArrivalPlan: { lat: 48.6, lon: 8.9 } }, routeWaypoints: [{ lat: 48.1, lng: 8.2 }, { lat: 48.6, lng: 8.9 }] },
    runtime: { missionId, startPhase: 'planned', lastLiveFlightData: { onGround: true, gsKts: 0, simPaused: false, inMenuOrMap: false }, runtime: { missionId, phase: 'planned', active: false },
      cargoManifest: { version: 6, key: 'pax-turn', dispatchSignature: { scope: 'departure' },
        items: [...(passenger ? [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }] : []), ...cargo] } },
    executionEffectPlan: { schema: 'ga.mission-apt-effect-plan.v1', recipe: 'apt', missionId, effects: {
      'scene.prepare': { command: { type: 'mission_scene_spawn', sceneId: 'scene-pax-turn', items: [{ kind: 'person_boarder_1', objectTitle: 'Tarmac_Male' }] } },
      'scene.boarding': { command: { type: 'mission_scene_boarding', sceneId: 'scene-pax-turn', path: [{ forwardM: 16, rightM: -8 }, { forwardM: 4.5, rightM: 8.5 }] } },
      'voice.approach': { context: { supported: true, mode: passenger ? 'passenger' : 'solo', passenger: passenger ? { name: 'Mara' } : null, taskDomain, baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } }
    } } };
  bundle.executionReplay = execution.createExecutionBundle(bundle);
  bundle.execution = execution.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = createMissionAuthorityManager({ storageFile: path.join(directory, 'authority.json'), executionAuthorityEnabled: true, idFactory: () => runId });
  const acquired = manager.acquire({ missionId, clientId: 'app', stateHash: 'web', resumeBundle: bundle });
  const prepared = manager.prepareExecutionAuthority({ missionId, runId: acquired.activeRun.runId, clientId: 'app', expectedRevision: acquired.activeRun.revision,
    expectedStateHash: acquired.activeRun.stateHash, expectedExecutionStateHash: execution.replay(bundle.executionReplay).stateHash });
  assert.equal(prepared.ok, true, JSON.stringify(prepared));
  assert.equal(manager.commitExecutionAuthority({ missionId, runId: acquired.activeRun.runId, clientId: 'app', expectedRevision: prepared.activeRun.revision,
    expectedExecutionStateHash: prepared.activeRun.executionStateHash, handoffId: prepared.handoff.handoffId }).ok, true);
  const logs = [];
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true, random: () => 0, log: line => logs.push(String(line)), playBoardingVoice: complete, ...runtimeOptions });
  runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.1, lon: 8.2 }), dispatchCommand: complete, syncPayloadBeforeStart: complete, syncPayloadManifestState: complete, cleanupMission: complete });
  let seq = 0;
  async function intent(name, payload = {}) {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ missionId, runId: run.runId, expectedRevision: run.revision, commandId: `v2-${++seq}`, intent: name, payload });
    for (let i = 0; i < 8; i++) await tick();
    return result;
  }
  for (const name of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission'])
    if (manager.getExecutionSnapshot().view.allowedActions.includes(name)) assert.equal((await intent(name)).ok, true, name);
  assert.equal(manager.getExecutionSnapshot().state.flags.active, true);
  const epoch = Date.now();
  let offset = 0;
  const sample = async (patch = {}) => {
    runtime.observeTelemetry({ observedAt: epoch + (offset += 1000), lat: 48.2, lon: 8.3, hdg: 0, onGround: false, altFt: 3000, gsKts: 90, aglFt: 2000, gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 0, ...patch });
    for (let i = 0; i < 5; i++) await tick();
  };
  offset = 99000; await sample(); await sample();
  return { manager, runtime, intent, sample, logs, missionId, runId };
}
async function v2Mission(t, options = {}, intercom = {}) {
  const v2 = createIntercomV2(intercom);
  const h = await aptMission(t, { ...options, runtimeOptions: { ...v2.options, ...(options.runtimeOptions || {}) } });
  v2.attach(h);
  return { v2, h, ask: text => h.intent('pax_free_question', { text }) };
}

test('switch: v2 is the default; only an explicit legacy brings the old way back', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-switch-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'mission-intercom.json'), read = env => readMissionIntercomSwitch(directory, { env: env || {} });
  assert.equal(read(), 'v2');
  for (const [content, expected] of [['{"core":"v2"}', 'v2'], ['\ufeff{"core":"v2"}', 'v2'], ['{"core":"legacy"}', 'legacy'], ['\ufeff{"core":"legacy"}', 'legacy'], ['{"core":true}', 'v2'], ['kaputt', 'v2'], ['null', 'v2'],
    [`{"core":"legacy","x":"${'x'.repeat(2000)}"}`, 'v2']]) { fs.writeFileSync(file, content); assert.equal(read(), expected, content.slice(0, 30)); }
  fs.writeFileSync(file, '{"core":"legacy"}');
  assert.equal(read({ GA_MISSION_INTERCOM: 'v2' }), 'v2');
  fs.writeFileSync(file, '{"core":"v2"}');
  assert.equal(read({ GA_MISSION_INTERCOM: 'legacy' }), 'legacy', 'the environment wins');
  assert.equal(readMissionIntercomSwitch(directory, { env: {}, io: { statSync() { throw new Error('EACCES'); }, readFileSync() { throw new Error('EACCES'); } } }), 'v2');
});

test('system text: tool rule first, output line and action rules gone, question only once, English directive last', () => {
  const prompt = 'Du bist Mara.\nDer Pilot sagt zu dir: „Wie weit noch?“\n(Gesprochen und erkannt.)\nAUSGABE: Nur gesprochener Text, sonst nichts.\nLage: Reiseflug.';
  const german = buildSystem({ prompt, question: 'Wie weit noch?', extra: '', language: 'de' });
  assert.ok(german.startsWith(FRONT));
  assert.doesNotMatch(german, /AUSGABE:|Wie weit noch\?|AKTION/);
  assert.match(german, /Was der Pilot sagt: \(Gesprochen und/);
  assert.match(german, /Du bist Mara\.[\s\S]*Lage: Reiseflug\./);
  assert.ok(!german.includes(outputLanguage.DIRECTIVE));
  assert.ok(buildSystem({ prompt, question: 'Wie weit noch?', extra: '', language: 'en' }).trim().endsWith(outputLanguage.DIRECTIVE.trim()));
  assert.equal(spokenWeight(15), '7 Kilogramm (15 Pfund)');
});

test('system text: the glance is left out when the look tool is offered, nothing else is touched', () => {
  const prompt = 'Du bist Mara.\n\nZUSATZDATEN (Hintergrund):\n- Befinden bisher: gut.\n- Verkehr: Du hast gerade hinausgeschaut und siehst kein anderes Flugzeug.\n\nNOTIZEN:\n- Verkehr: bleibt stehen.';
  assert.equal(buildSystem({ prompt }), `${FRONT}\n\n${prompt}`);
  assert.equal(buildSystem({ prompt, glance: false }), `${FRONT}\n\n${prompt.replace(/\n- Verkehr: Du hast.*/, '')}`);
});

test('the prompt states whether the lookout is on, taken from the real spotter; the fallback prompt keeps its glance', async t => {
  const { v2, h, ask } = await v2Mission(t);
  v2.script.push([call('verkehr_beobachten')], [say('Klar.')], [say('Bin ich.')]);
  const paxTraffic = { contacts: [], alerting: [] };
  await h.sample({ paxTraffic }); v2.turn.observe({ ...SAMPLE, observedAt: Date.now() });
  await ask('Achtest du mit auf Verkehr?'); await v2.settled();
  assert.ok(v2.system(0).includes(WATCH_STATE.off));
  assert.ok(!v2.system(0).includes('Du hast gerade hinausgeschaut'));
  assert.match(v2.effects().at(-1).payload.prompt, /Verkehr: Du hast gerade hinausgeschaut/);
  await h.sample({ paxTraffic }); // the mission applies the action on the next telemetry tick
  await ask('Bist du noch dabei?'); await v2.settled();
  assert.ok(v2.system(v2.requests.length - 1).includes(WATCH_STATE.on), v2.logs.join('|'));
  assert.ok(!v2.system(v2.requests.length - 1).includes(WATCH_STATE.off));
});

for (const taskDomain of ['charter', 'club_utility']) test(`APT ${taskDomain}: a question runs through the tools and lands in the conversation`, async t => {
  const { v2, h } = await v2Mission(t, { taskDomain });
  const { sent } = await assertMissionTurn(v2, h.intent);
  assert.match(sent, /Messprotokolle/); assert.match(sent, /7 Kilogramm \(15 Pfund\)/);
  assert.match(v2.system(), /ihr fliegt eine Mission|Mission/);
  assert.ok(v2.logs.some(line => /^MISSION_PAX_TURN ok=1 /.test(line)));
});

test('mission without passenger: no free question, no model request', async t => {
  const { v2, ask } = await v2Mission(t, { passenger: false, cargo: [] });
  assert.equal((await ask('Wie weit noch?')).ok, false);
  for (let i = 0; i < 20; i++) await tick();
  assert.equal(v2.requests.length + v2.requestedPlain.length, 0);
});

test('without the switch the effect keeps its actions and the voice never enters the new way', async t => {
  const v2 = createIntercomV2({ plain: 'Noch ein Stück.' });
  const h = await aptMission(t, { runtimeOptions: { playBoardingVoice: v2.options.playBoardingVoice } });
  v2.attach(h);
  assert.equal((await h.intent('pax_free_question', { text: 'Wie weit noch?' })).ok, true);
  await v2.settled();
  const effect = v2.effects().at(-1);
  assert.equal(effect.payload.paxTurn, undefined);
  assert.ok(effect.payload.paxActions.includes('remember'));
  assert.equal(v2.requests.length, 0);
  assert.equal(v2.answers().at(-1).answer, 'Noch ein Stück.');
});

test('only tools with data are offered; stale telemetry and empty lists remove them', async t => {
  let time = Date.now();
  const { v2, h, ask } = await v2Mission(t, { cargo: [] }, { turnOptions: { now: () => time, radioList: () => null } });
  time += 60000;
  v2.script.push([say('Bald.')]);
  await ask('Wie weit noch?'); await v2.settled();
  const offered = v2.offered();
  for (const name of ['tank_ansehen', 'wetter_ansehen', 'funkliste_ansehen', 'naechste_plaetze', 'position_bestimmen', 'rausschauen', 'nachschlagen', 'verkehr_ansehen', 'ladung_ansehen']) assert.ok(!offered.includes(name), name);
  assert.ok(offered.includes('auftrag_ansehen') && offered.includes('merken'));
  assert.ok(!OWN_TOOLS.some(tool => /start|closing|confirm|sign/.test(tool.name)), 'mission commands are never a tool');
  assert.equal(h.manager.getActiveRun().runId, h.runId);
});

test('notes and lookout go through the mission process as before; repeated effect does not run tools twice', async t => {
  const { v2, h, ask } = await v2Mission(t);
  v2.script.push([call('merken'), say('Hab ich mir notiert.')], [call('verkehr_beobachten')]);
  await ask('Merk dir Freiburg 118,255'); await v2.settled(); await h.sample();
  assert.ok(h.logs.some(line => /^PAX_NOTES add ok=1 count=1$/.test(line)), h.logs.filter(line => /PAX_/.test(line)).join('|'));
  await ask('Achte bitte auf andere Flugzeuge'); await v2.settled(); await h.sample();
  assert.equal(h.logs.filter(line => /PAX_TRAFFIC watch=on/.test(line)).length, 1, h.logs.filter(line => /PAX_/.test(line)).join('|'));
  assert.match(v2.answers().at(-1).answer, /./, 'fixed confirmation without a second request');
  assert.equal(v2.requests.length, 2);
  assert.match(v2.system(1), /118,255/, 'the note is in the next prompt');
  const effect = v2.effects().at(-1), run = h.manager.getActiveRun();
  const again = await v2.turn.run({ missionId: run.missionId, runId: run.runId, effectId: effect.effectId, prompt: 'x', question: 'y', at: Date.now(), apiKey: 'k', fetchRemote: async () => { throw new Error('no'); } });
  assert.equal(again, null);
  assert.ok(v2.logs.includes('MISSION_PAX_TURN skipped=repeated'));
});

test('aufgabe hands over to the planner: one promise, spoken by the mission, honest refusal stays its text', async t => {
  const planned = [];
  const planPaxTask = async request => { planned.push(request);
    return { ok: true, model: 'test', ms: 1, plan: /Klappen/.test(request.prompt)
      ? { op: 'create', feasible: false, reason: 'cockpit_control', repeatWords: '', repeat: false, steps: [], task: 'Klappen', spoken: 'Die Klappen bedienst du.' }
      : { op: 'create', feasible: true, reason: 'ok', trigger: 'time', minutes: 1, repeatWords: '', repeat: false, steps: [{ tool: 'remind' }], task: 'Tank wechseln', spoken: 'Mach ich, in einer Minute.' } }; };
  const { v2, h, ask } = await v2Mission(t, { runtimeOptions: { planPaxTask } }, { plain: body => { throw new Error('the fixed promise needs no plain text ' + !!body); } });
  for (const [text, promise] of [['Erinner mich in einer Minute an den Tank', 'Mach ich, in einer Minute.'], ['Fahr die Klappen aus', 'Die Klappen bedienst du.']]) {
    v2.script.push([call('aufgabe', { auftrag: text })]);
    await ask(text);
    for (let i = 0; i < 100 && v2.effects().at(-1).payload.fallbackText !== promise; i++) await new Promise(resolve => setTimeout(resolve, 3));
    await v2.settled();
    assert.equal(v2.effects().at(-1).payload.fallbackText, promise);
    assert.equal(v2.answers().at(-1).answer, promise);
  }
  assert.equal(planned.length, 2, 'planned once per question');
  assert.equal(v2.requests.length, 2);
  assert.ok(!h.logs.some(line => /PAX_TASK/.test(line) && /Klappen|Tank/.test(line)));
});

test('timeout: a model that never answers ends in the old prompt, with the real deadline logic', async t => {
  const { runTurn } = require('./tracker-companion-turn.js');
  const { v2, ask } = await v2Mission(t, {}, { turnOptions: { turn: options => runTurn({ ...options, attemptMs: 30, turnMs: 2500 }) } });
  const never = (body, url, options) => new Promise((resolve, reject) => options.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }));
  v2.script.push(never, never);
  await ask('Wie weit noch?'); await v2.settled(1000);
  assert.equal(v2.answers().at(-1).answer, 'Rückfallantwort ohne Werkzeuge.');
  assert.ok(v2.logs.some(line => /^MISSION_PAX_TURN api .*status=timeout/.test(line)), v2.logs.join('|'));
});

test('model failures: unreachable, rejected key and malformed answers fall back to the old prompt without actions', async t => {
  const status = code => () => ({ ok: false, status: code, json: async () => ({}) });
  const { v2, ask } = await v2Mission(t);
  const cases = [['key', status(401)], ['network', () => { throw new Error('offline'); }], ['malformed', () => ({ ok: true, status: 200, json: async () => ({}) })]];
  for (const [name, step] of cases) {
    v2.script.length = 0; v2.script.push(step, step);
    const plainBefore = v2.requestedPlain.length;
    await ask(`Wie weit noch (${name})?`); await v2.settled();
    assert.equal(v2.answers().at(-1).answer, 'Rückfallantwort ohne Werkzeuge.', name);
    assert.ok(v2.requestedPlain.length > plainBefore, name);
    assert.doesNotMatch(JSON.stringify(v2.requestedPlain.at(-1)), /\[AKTION:/, name);
  }
});

test('everything down, also the old prompt: the fallback sentence is spoken and the mission goes on', async t => {
  const down = () => ({ ok: false, status: 503, headers: { get: () => null }, json: async () => ({}), text: async () => '' });
  const { v2, h, ask } = await v2Mission(t, {}, { plain: down });
  v2.script.push(down, down);
  await ask('Wie weit noch?'); await v2.settled(2000);
  const effect = v2.effects().at(-1);
  assert.equal(effect.status, 'completed');
  assert.equal(v2.answers().at(-1).answer, effect.payload.fallbackText);
  assert.equal(h.manager.getActiveRun().runId, h.runId);
});

test('an accepted note survives a failed answer as a fixed confirmation', async () => {
  const authorityManager = { getActiveRun: () => ({ missionId: 'm', runId: 'r' }), getExecutionSnapshot: () => null, getPublicSnapshot: () => null };
  const turn = createMissionPaxTurn({ authorityManager, turn: async ({ tools }) => { await tools.run(call('merken').functionCall, []); return { ok: false, error: 'unavailable', calls: [], steps: 1 }; } });
  for (const language of ['de', 'en']) {
    const result = await turn.run({ missionId: 'm', runId: 'r', effectId: language, prompt: 'p', question: 'q', at: Date.now(), language, apiKey: 'k', fetchRemote: async () => null });
    assert.deepEqual(result.actions, ['remember']); assert.ok(result.text);
  }
});

const blockedStep = v2 => { let release; const gate = new Promise(resolve => { release = resolve; });
  let started; const running = new Promise(resolve => { started = resolve; });
  v2.script.push((body, url, options) => new Promise((resolve, reject) => { started(); options.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    gate.then(() => resolve(v2.json([call('merken'), say('Notiert.')]))); }));
  return { release, running }; };

test('mission abort during the turn: nothing is executed, spoken or remembered', async t => {
  const { v2, h, ask } = await v2Mission(t);
  const step = blockedStep(v2);
  const asking = ask('Merk dir das bitte'); await step.running;
  await h.intent('abort_mission'); step.release(); await asking;
  for (let i = 0; i < 30; i++) await tick();
  assert.equal(h.manager.getActiveRun(), null);
  assert.ok(!h.logs.some(line => /PAX_NOTES add/.test(line)));
  assert.equal(v2.requestedPlain.length, 0, 'no second request for a finished mission');
  assert.equal(v2.service.getNextPlayback('device'), null);
  v2.turn.observe({ ...SAMPLE });
});

test('run change inside a turn, farewell and restart', async () => {
  let run = { missionId: 'm', runId: 'r1' }, time = 1000, executed = 0;
  const logs = [];
  const authorityManager = { getActiveRun: () => run, getExecutionSnapshot: () => null, getPublicSnapshot: () => null };
  let during = null;
  const turn = createMissionPaxTurn({ authorityManager, now: () => time, log: line => logs.push(line), turn: async ({ tools }) => {
    during?.(); const outcome = await tools.run(call('merken').functionCall, []); if (!outcome.response.fehler) executed++; return { ok: true, text: 'Ja.', calls: [], steps: 1, model: 'x' }; } });
  const go = (effectId, extra = {}) => turn.run({ missionId: 'm', runId: 'r1', effectId, prompt: 'p', question: 'q', at: time, apiKey: 'k', fetchRemote: async () => null, ...extra });
  assert.deepEqual((await go('a')).actions, ['remember']);
  during = () => { run = { missionId: 'm2', runId: 'r2' }; time += 5000; turn.observe({ ...SAMPLE }); };
  assert.deepEqual(await go('b'), { stopped: true });
  assert.equal(executed, 1);
  during = null;
  assert.deepEqual(await go('c'), { stopped: true }, 'an old run never gets an answer');
  run = { missionId: 'm', runId: 'r1' };
  assert.equal(await go('d', { at: 500 }), null, 'order from before the start of this process: answer without tools');
  assert.ok(logs.includes('MISSION_PAX_TURN skipped=restart'));
  turn.reset('farewell', run);
  assert.equal(await go('e'), null);
  assert.notEqual(turn.state().key, 'm|r1');
  const stopped = new AbortController(); stopped.abort();
  run = { missionId: 'm', runId: 'r3' };
  assert.deepEqual(await go('f', { runId: 'r3', signal: stopped.signal }), { stopped: true });
});

test('restart with an open order: the new process answers from the stored prompt without tools', async t => {
  const { v2, ask } = await v2Mission(t, {}, { turnOptions: { now: () => Date.now() + 3600000 } });
  await ask('Merk dir Freiburg'); await v2.settled();
  assert.ok(v2.logs.includes('MISSION_PAX_TURN skipped=restart'));
  assert.equal(v2.requests.length, 0);
  assert.equal(v2.answers().at(-1).answer, 'Rückfallantwort ohne Werkzeuge.');
});

test('cancelling the voice request aborts the running model request', async t => {
  const { v2, ask } = await v2Mission(t);
  const step = blockedStep(v2);
  const asking = ask('Wie weit noch?'); await step.running;
  v2.service.cancel(v2.effects().at(-1).effectId, 'pilot_speaks');
  await asking; for (let i = 0; i < 30; i++) await tick();
  assert.equal(v2.requestedPlain.length, 0);
  assert.ok(v2.logs.some(line => /^MISSION_PAX_TURN ok=0 .*stale=1/.test(line)), v2.logs.join('|'));
});

test('a second question while the first one is answered is held back by the same gate as before', async t => {
  const { v2, ask } = await v2Mission(t);
  const step = blockedStep(v2);
  const first = ask('Merk dir das'); await step.running;
  v2.script.push([say('Zweite Antwort.')]);
  const second = ask('Und wie weit noch?');
  step.release();
  const results = [await first, await second];
  await v2.settled();
  assert.equal(results[0].ok, true);
  const rows = v2.answers().map(row => row.answer);
  assert.equal(new Set(v2.effects().map(effect => effect.effectId)).size, v2.effects().length);
  assert.ok(rows.includes('Notiert.'), rows.join('|'));
  assert.equal(results[1].error, 'mission_intent_not_allowed_in_state');
  v2.script.length = 0; v2.script.push([say('Zweite Antwort.')]);
  assert.equal((await ask('Und wie weit noch?')).ok, true); await v2.settled();
  assert.equal(v2.answers().at(-1).answer, 'Zweite Antwort.');
});

test('English mission: directive on every step although the tool data is German', async t => {
  const { v2, ask } = await v2Mission(t, {}, { language: 'en' });
  v2.script.push([call('ladung_ansehen')], [say('Two cases, all loaded.')]);
  await ask('What are we carrying?'); await v2.settled();
  assert.equal(v2.answers().at(-1).answer, 'Two cases, all loaded.');
  for (const index of [0, 1]) assert.ok(v2.system(index).trim().endsWith(outputLanguage.DIRECTIVE.trim()));
  assert.match(JSON.stringify(v2.requests[1]), /Messprotokolle/);
});

test('OpenAI never enters the turn; the hook does not change the voice fingerprint', async () => {
  const { createTrackerVoiceService } = require('./tracker-voice-service.js');
  let turns = 0;
  const service = createTrackerVoiceService({ provider: 'openai', apiKey: 'k', audioCueDirectory: false, fetchRemote: async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'Antwort.' } }] }) }) });
  const request = { effectId: 'same', kind: 'direct', paxMenuRequest: true, prompt: 'Frage', synthesizeAudio: false };
  service.request({ ...request, paxTurn: async () => { turns++; return { text: 'nie' }; } });
  assert.equal((await service.wait('same')).text, 'Antwort.');
  assert.equal(turns, 0);
  assert.doesNotThrow(() => service.request(request));
});

test('a broken telemetry value never throws into the telemetry loop', () => {
  const run = { missionId: 'm', runId: 'r' }, logs = [];
  const turn = createMissionPaxTurn({ authorityManager: { getActiveRun: () => run }, log: line => logs.push(line),
    createSurroundings: () => { throw new Error('no'); } });
  for (const input of [null, 'x', {}, { ...SAMPLE, get fuelWeightLbs() { throw new TypeError('kaputt'); } }, { ...SAMPLE }]) assert.doesNotThrow(() => turn.observe(input));
});
