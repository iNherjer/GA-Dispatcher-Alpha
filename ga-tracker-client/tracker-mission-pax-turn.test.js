'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const outputLanguage = require('../mission-output-language.js');
const { createMissionPaxTurn, missionIntercomCore, buildSystem, spokenWeight, FRONT, WATCH_STATE, OWN_TOOLS } = require('./tracker-mission-pax-turn.js');
const { createIntercomV2, aptMission, v2Mission, assertMissionTurn, call, say, tick, SAMPLE, RESERVE } = require('./tracker-mission-pax-turn-fixture.js');

test('core: Gemini with a key is always the answer turn; an old legacy switch is ignored and logged once', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-switch-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'mission-intercom.json');
  const read = (options = {}) => { const lines = []; return [missionIntercomCore({ provider: 'gemini', apiKey: 'geheim', directory, env: {}, log: line => lines.push(line), ...options }), lines]; };
  const V2 = 'MISSION_INTERCOM core=v2';
  assert.deepEqual(read(), ['v2', [V2]]);
  for (const content of ['{"core":"v2"}', '{"core":true}', 'kaputt', 'null', '', `{"core":"legacy","x":"${'x'.repeat(2000)}"}`]) { fs.writeFileSync(file, content); assert.deepEqual(read(), ['v2', [V2]], content.slice(0, 30)); }
  for (const content of ['{"core":"legacy"}', '\ufeff{"core":"legacy"}']) { fs.writeFileSync(file, content); assert.deepEqual(read(), ['v2', ['MISSION_INTERCOM switch=legacy source=file ignored=1', V2]]); }
  assert.deepEqual(read({ env: { GA_MISSION_INTERCOM: 'legacy' } }), ['v2', ['MISSION_INTERCOM switch=legacy source=env ignored=1', V2]]);
  assert.deepEqual(read({ env: { GA_MISSION_INTERCOM: 'v2' } }), ['v2', [V2]]);
  fs.rmSync(file); fs.mkdirSync(file); assert.deepEqual(read(), ['v2', [V2]], 'a directory of that name');
  const broken = () => { throw new Error('EACCES'); };
  assert.deepEqual(read({ io: { existsSync: broken, statSync: broken, readFileSync: broken } }), ['v2', [V2]]);
  for (const options of [{ provider: 'openai' }, { apiKey: '' }, { provider: '' }]) assert.deepEqual(read(options), ['legacy', ['MISSION_INTERCOM core=legacy reason=gemini_required']]);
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

test('without a key (also with an earlier OpenAI setting) the effect stores no actions and nothing is requested', async t => {
  for (const serviceOptions of [{ apiKey: '' }, { provider: 'openai' }]) {
    const v2 = createIntercomV2({ serviceOptions, plain: () => { throw new Error('no request'); } });
    const h = await aptMission(t, { runtimeOptions: { playBoardingVoice: v2.options.playBoardingVoice } });
    v2.attach(h);
    assert.equal((await h.intent('pax_free_question', { text: 'Wie weit noch?' })).ok, true);
    await v2.settled();
    const effect = v2.effects().at(-1);
    for (const key of ['paxTurn', 'paxActions', 'taskProbe']) assert.equal(effect.payload[key], undefined, key);
    assert.equal(v2.requests.length + v2.requestedPlain.length, 0);
    assert.equal(v2.answers().at(-1).answer, RESERVE.de);
  }
});

test('an open order saved by an older tracker (text actions, no turn mark) is answered by the reserve without doing anything', async t => {
  const v2 = createIntercomV2({ plain: 'Notiert.\n[AKTION: remember]' });
  // So stand die Frage bis v757 ohne Gemini im gespeicherten Auftrag.
  const old = { paxActions: ['watch_airspace', 'remember', 'task'], taskProbe: 'alt' };
  const h = await aptMission(t, { runtimeOptions: { playBoardingVoice: request => { Object.assign(request.effect.payload, old); return v2.options.playBoardingVoice(request); } } });
  v2.attach(h);
  await h.intent('pax_free_question', { text: 'Merk dir Freiburg 118,255' }); await v2.settled(); await h.sample();
  const effect = v2.effects().at(-1);
  assert.equal(v2.answers().at(-1).answer, effect.payload.fallbackText);
  assert.ok(!h.logs.some(line => /PAX_NOTES add/.test(line)));
  assert.equal(v2.requestedPlain.length, 0);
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

test('timeout: a model that never answers ends in the reserve sentence, with the real deadline logic', async t => {
  const { runTurn } = require('./tracker-companion-turn.js');
  const { v2, ask } = await v2Mission(t, {}, { turnOptions: { turn: options => runTurn({ ...options, attemptMs: 30, turnMs: 2500 }) } });
  const never = (body, url, options) => new Promise((resolve, reject) => options.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }));
  v2.script.push(never, never);
  await ask('Wie weit noch?'); await v2.settled(1000);
  assert.equal(v2.answers().at(-1).answer, RESERVE.de);
  assert.ok(v2.logs.some(line => /^MISSION_PAX_TURN api .*status=timeout/.test(line)), v2.logs.join('|'));
});

test('model failures: unreachable, rejected key and malformed answers end in the reserve sentence, without another request', async t => {
  const status = code => () => ({ ok: false, status: code, json: async () => ({}) });
  const { v2, ask } = await v2Mission(t);
  const cases = [['key', status(401)], ['network', () => { throw new Error('offline'); }], ['malformed', () => ({ ok: true, status: 200, json: async () => ({}) })]];
  for (const [name, step] of cases) {
    v2.script.length = 0; v2.script.push(step, step);
    await ask(`Wie weit noch (${name})?`); await v2.settled();
    assert.equal(v2.answers().at(-1).answer, RESERVE.de, name);
    assert.equal(v2.requestedPlain.length, 0, name);
  }
});

test('everything down in an English mission: the reserve sentence is English without a request, the mission goes on', async t => {
  const down = () => ({ ok: false, status: 503, headers: { get: () => null }, json: async () => ({}), text: async () => '' });
  const { v2, h, ask } = await v2Mission(t, {}, { plain: down, language: 'en' });
  v2.script.push(down, down);
  await ask('Wie weit noch?'); await v2.settled(2000);
  const effect = v2.effects().at(-1);
  assert.equal(effect.status, 'completed');
  assert.equal(effect.payload.fallbackText, RESERVE.de);
  assert.equal(v2.answers().at(-1).answer, RESERVE.en);
  assert.equal(v2.requestedPlain.length, 0);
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

test('reserve in a mission: whatever it is asked for, nothing is executed, noted or planned', async t => {
  const down = () => ({ ok: false, status: 503, json: async () => ({}) });
  const { v2, h, ask } = await v2Mission(t, {}, { plain: 'Ist erledigt.\n[AKTION: remember]\n[AKTION: task]' });
  for (const text of ['Merk dir Freiburg 118,255', 'Erinner mich in zehn Minuten an den Tank', 'Stell mir das Ziel ein', 'Schau mal raus', 'Achte auf Verkehr']) {
    v2.script.length = 0; v2.script.push(down, down);
    await ask(text); await v2.settled(1000); await h.sample();
    const effect = v2.effects().at(-1);
    assert.equal(v2.answers().at(-1).answer, effect.payload.fallbackText, text);
    assert.equal(v2.answers().at(-1).actions, undefined, text);
  }
  assert.equal(v2.tuned.length, 0);
  assert.equal(v2.effects('pax_task_due').length, 0);
  assert.ok(!h.logs.some(line => /PAX_NOTES add|PAX_TASK|PAX_TRAFFIC watch=on|PAX_LOOKUP|PAX_LANDSCAPE by=ai/.test(line)), h.logs.filter(line => /PAX_/.test(line)).join('|'));
});

test('turn answer and reserve are both marked as reply, so the radio pause keeps them (v756)', async t => {
  const down = () => ({ ok: false, status: 503, json: async () => ({}) });
  const m = await v2Mission(t), { v2, ask } = m, seen = [];
  const voiceService = { ...v2.service, request: value => { seen.push(value.reply); return v2.service.request(value); } };
  const { createTrackerMissionBoardingVoice } = require('./tracker-mission-boarding-voice.js');
  v2.handler = createTrackerMissionBoardingVoice({ authorityManager: m.h.manager, voiceService, paxTurn: v2.turn, paxAnswerTable: null,
    getAudioSettings: () => ({ enabled: false, paxEnabled: false, effectsEnabled: false }) });
  v2.script.push([say('Bald.')]); await ask('Wie weit noch?'); await v2.settled();
  v2.script.push(down, down); await ask('Wie weit noch?'); await v2.settled(1000);
  assert.equal(v2.answers().at(-1).answer, RESERVE.de);
  assert.deepEqual(seen, [true, true]);
});

test('failure before an action goes to the reserve, after it the fixed sentence says what was done', async t => {
  const down = () => ({ ok: false, status: 503, json: async () => ({}) });
  const { v2, h, ask } = await v2Mission(t);
  v2.script.push(down, down);
  await ask('Merk dir Freiburg 118,255'); await v2.settled(1000); await h.sample();
  assert.equal(v2.answers().at(-1).answer, RESERVE.de);
  assert.equal(h.logs.filter(line => /^PAX_NOTES add/.test(line)).length, 0);
  v2.script.length = 0; v2.script.push([call('merken')], down, down);
  await ask('Merk dir Freiburg 118,255'); await v2.settled(1000); await h.sample();
  assert.equal(v2.requestedPlain.length, 0);
  assert.equal(h.logs.filter(line => /^PAX_NOTES add ok=1/.test(line)).length, 1);
  assert.notEqual(v2.answers().at(-1).answer, RESERVE.de);
  v2.script.length = 0; v2.script.push([call('erinnern_zeit', { minuten: 10, worum: 'Tank' })], down, down);
  await ask('Erinner mich in zehn Minuten an den Tank'); await v2.settled(1000);
  assert.equal(v2.answers().at(-1).answer, 'Ist notiert, in 10 Minuten: Tank.');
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

test('restart with an open order: the new process answers with the reserve sentence, without tools', async t => {
  const { v2, ask } = await v2Mission(t, {}, { turnOptions: { now: () => Date.now() + 3600000 } });
  await ask('Merk dir Freiburg'); await v2.settled();
  assert.ok(v2.logs.includes('MISSION_PAX_TURN skipped=restart'));
  assert.equal(v2.requests.length, 0);
  assert.equal(v2.answers().at(-1).answer, RESERVE.de);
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

test('an earlier OpenAI key is never used; the hook does not change the voice fingerprint', async () => {
  const { createTrackerVoiceService } = require('./tracker-voice-service.js');
  let turns = 0;
  const service = createTrackerVoiceService({ provider: 'openai', apiKey: 'k', audioCueDirectory: false, fetchRemote: async () => { throw new Error('no request'); } });
  const request = { effectId: 'same', kind: 'direct', paxMenuRequest: true, prompt: 'Frage', synthesizeAudio: false };
  const withTurn = { ...request, paxTurn: async () => { turns++; return { text: 'Antwort.' }; } };
  assert.throws(() => service.request(withTurn), error => error?.code === 'voice_not_configured');
  assert.equal(turns, 0);
  const gemini = createTrackerVoiceService({ provider: 'gemini', apiKey: 'k', audioCueDirectory: false, fetchRemote: async () => { throw new Error('no request'); } });
  gemini.request(withTurn);
  assert.equal((await gemini.wait('same')).text, 'Antwort.');
  assert.doesNotThrow(() => gemini.request(request));
});

test('a broken telemetry value never throws into the telemetry loop', () => {
  const run = { missionId: 'm', runId: 'r' }, logs = [];
  const turn = createMissionPaxTurn({ authorityManager: { getActiveRun: () => run }, log: line => logs.push(line),
    createSurroundings: () => { throw new Error('no'); } });
  for (const input of [null, 'x', {}, { ...SAMPLE, get fuelWeightLbs() { throw new TypeError('kaputt'); } }, { ...SAMPLE }]) assert.doesNotThrow(() => turn.observe(input));
});
