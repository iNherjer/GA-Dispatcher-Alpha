'use strict';
// Gestreamte Missionsansagen (Umbauplan §26.13): ein Auftrag nach außen, mehrere Teile beim Abspielen, Störfälle.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createTrackerVoiceService, pcmToWav } = require('./tracker-voice-service.js');
const { streamSpeech } = require('./tracker-companion-speech-stream.js');
const { createTrackerMissionBoardingVoice } = require('./tracker-mission-boarding-voice.js');
const { createTrackerMissionFarewellVoice } = require('./tracker-mission-farewell-voice.js');
const { createTrackerMissionComplianceVoice } = require('./tracker-mission-compliance-voice.js');
const boardingVoiceCore = require('../mission-boarding-voice-core.js');
const farewellVoiceCore = require('../mission-farewell-voice-core.js');
const bushPickupVoiceCore = require('../mission-bush-pickup-voice-core.js');
const complianceCore = require('../mission-compliance-domain-core.js');
const paxIntentCore = require('../mission-pax-intent-core.js');

const services = [];
// Offene Wartezeiten eines absichtlich liegengelassenen Auftrags halten sonst den Testprozess fest.
test.afterEach(() => { for (const service of services.splice(0)) for (const id of ['answer', 'later', 'other', 'plain', 'mfx', 'boarding-preload:run-a', 'prewarm:run-a:farewell']) service.cancel(id); });
const settle = async (count = 20) => { for (let i = 0; i < count; i++) await new Promise(resolve => setImmediate(resolve)); };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const until = async ready => { for (let i = 0; i < 1000 && !ready(); i++) await sleep(2); };
const wav = tag => pcmToWav(Buffer.alloc(4800, tag), 24000);
const ANSWER = 'Da unten rechts liegt Wolfach. Sieht hübsch aus.';
const json = data => ({ ok: true, status: 200, json: async () => data });
const wholeSpeech = () => json({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;rate=24000', data: Buffer.alloc(4800, 9).toString('base64') } }] }, finishReason: 'STOP' }] });

/** Steuerbarer Stream: part(tag) liefert den nächsten Teil, end(ok) das Ende. */
function fakeStream() {
  const calls = [];
  const speech = options => {
    let resolveNext, finish;
    const first = new Promise(resolve => { resolveNext = resolve; });
    const ended = new Promise(resolve => { finish = resolve; });
    calls.push({ options, voiceName: 'v', get aborted() { return options.signal.aborted; },
      part(tag) { const resolve = resolveNext; const rest = new Promise(r => { resolveNext = r; }); resolve({ body: wav(tag), rest }); },
      end(ok = true) { resolveNext(null); finish({ ok, error: ok ? '' : 'http_500' }); } });
    return { first, ended, voiceName: 'v' };
  };
  return { speech, calls, get last() { return calls.at(-1); } };
}
function setup(options = {}) {
  const stream = fakeStream(), logs = [], speechCalls = [];
  const service = createTrackerVoiceService({ provider: 'gemini', apiKey: 'k', audioCueDirectory: false, streamSpeech: stream.speech, streamRestWaitMs: 60, log: line => logs.push(line),
    fetchRemote: async (url, init) => { if (JSON.parse(init.body).generationConfig?.responseModalities) { speechCalls.push(url); return wholeSpeech(); } return json({ candidates: [{ content: { parts: [{ text: ANSWER }] }, finishReason: 'STOP' }] }); }, ...options });
  services.push(service);
  const ask = (extra = {}) => service.request({ effectId: 'answer', kind: 'pax_query', paxMenuRequest: true, text: ANSWER, speaker: { name: 'Mara', gender: 'female' }, streamAudio: true, ...extra });
  const claim = (clientId = 'pc') => { const next = service.getNextPlayback(clientId); if (!next) return null; assert.equal(service.claimPlayback({ effectId: next.effectId, clientId }).claimed, true); return next; };
  const release = (job, extra = { completed: true }) => service.releasePlayback({ effectId: job.effectId, clientId: 'pc', ...extra });
  const ended = () => logs.filter(line => /^VOICE_TTS_STREAM effectId=answer result=/.test(line));
  const started = async () => { for (let i = 0; i < 200 && !stream.last; i++) await sleep(2); };
  return { stream, logs, speechCalls, service, ask, claim, release, ended, started };
}
const watch = promise => { const seen = []; promise.then(value => seen.push(value)); return seen; };

test('one order outside: first part at once, parts in order, exactly one completion after the last one', async () => {
  const h = setup(); h.ask(); await settle();
  assert.equal(h.service.get('answer').status, 'pending');
  h.stream.last.part(1); await settle();
  const job = await h.service.wait('answer');
  assert.equal(job.status, 'ready'); assert.equal(job.text, ANSWER); assert.equal(job.audioAvailable, true);
  const done = watch(h.service.waitForPlayback('answer'));
  const first = h.claim(); assert.equal(first.effectId, 'answer');
  h.stream.last.part(2); await settle();
  assert.equal(h.service.getNextPlayback('efb'), null, 'nothing beside the running part');
  h.release(first); await settle();
  assert.deepEqual(done, [], 'part 1 is not the end');
  assert.equal((await h.service.waitForPlaybackClaim('answer')).status, 'claimed');
  const second = h.claim();
  assert.match(second.effectId, /^pax-part:[0-9a-f-]+:2$/); assert.equal(second.text, '', 'no second subtitle');
  assert.deepEqual(h.service.getAudio(second.effectId).body, wav(2));
  h.stream.last.part(3); h.stream.last.end(); await settle();
  h.release(second); await settle(); assert.deepEqual(done, []);
  const third = h.claim(); h.release(third); await settle();
  assert.equal(done.length, 1); assert.equal(done[0].completed, true); assert.equal(done[0].job.effectId, 'answer');
  assert.equal(h.service.getNextPlayback('pc'), null);
  assert.equal(h.service.get(third.effectId), null, 'parts are gone');
  assert.equal(h.speechCalls.length, 0);
  assert.equal(h.ended().length, 1); assert.match(h.ended()[0], /result=done firstMs=\d+ claimMs=\d+ parts=3 played=3/);
  assert.ok(!h.logs.some(line => /TTS/.test(line) && line.includes('Wolfach')), 'no words in the stream lines');
});

test('no tone from the stream: the usual way speaks, once', async () => {
  const h = setup(); h.ask(); await settle(); h.stream.last.end(false);
  const job = await h.service.wait('answer');
  assert.equal(job.status, 'ready'); assert.equal(h.speechCalls.length, 1); assert.equal(job.streamed, undefined);
  assert.match(h.ended()[0], /result=fallback reason=http_500/);
  const done = watch(h.service.waitForPlayback('answer'));
  h.release(h.claim()); await settle(); assert.equal(done[0].completed, true); assert.equal(h.service.getNextPlayback('pc'), null);
});

test('a silent stream is cut off after its limit; a late part never plays beside the usual way', async () => {
  const h = setup({ streamFirstMs: 20 }); h.ask();
  const job = await h.service.wait('answer');
  assert.equal(job.audioAvailable, true); assert.equal(h.speechCalls.length, 1); assert.equal(h.stream.last.aborted, true);
  assert.match(h.ended()[0], /result=fallback reason=timeout/);
  h.stream.last.part(5); h.stream.last.end(); await settle();
  h.release(h.claim()); assert.equal(h.service.getNextPlayback('pc'), null);
});

test('a throwing stream module also falls back', async () => {
  const h = setup({ streamSpeech: () => { throw new Error('broken'); } }); h.ask();
  assert.equal((await h.service.wait('answer')).audioAvailable, true); assert.equal(h.speechCalls.length, 1);
});

for (const [name, finish] of [['breaks off', h => h.stream.last.end(false)], ['hangs', () => {}]])
  test(`after the first tone the stream ${name}: the answer ends there, no new request, one report`, async () => {
    const h = setup(); h.ask(); await settle(); h.stream.last.part(1); await settle();
    const done = watch(h.service.waitForPlayback('answer'));
    h.release(h.claim()); finish(h); await sleep(120);
    assert.equal(done.length, 1); assert.equal(done[0].status, 'released'); assert.equal(done[0].completed, false);
    assert.equal(h.speechCalls.length, 0); assert.equal(h.stream.calls.length, 1); assert.equal(h.stream.last.aborted, true);
    assert.match(h.ended()[0], /result=partial/);
    h.stream.last.part(7); await settle(); assert.equal(h.service.getNextPlayback('pc'), null, 'a late rest stays silent');
  });

test('a rest that comes a little late still plays', async () => {
  const h = setup({ streamRestWaitMs: 1000 }); h.ask(); await settle(); h.stream.last.part(1); await settle();
  const done = watch(h.service.waitForPlayback('answer'));
  h.release(h.claim()); await sleep(20); assert.equal(h.service.getNextPlayback('pc'), null);
  h.stream.last.part(2); h.stream.last.end(); await settle();
  h.release(h.claim()); await settle(); assert.equal(done[0].completed, true);
});

test('talk button: the running part returns with its position, the next one stays behind it', async () => {
  const h = setup(); h.ask(); await settle(); h.stream.last.part(1); h.stream.last.part(2); h.stream.last.end(); await settle();
  const first = h.claim();
  h.release(first, { completed: false, retryable: true, deviceSwitch: true, position: { stage: 'audio', offset: 0.7 } });
  const again = h.claim(); assert.equal(again.effectId, 'answer'); assert.equal(again.playback.position.offset, 0.7);
  h.release(again); const second = h.claim();
  h.release(second, { completed: false, retryable: true, deviceSwitch: true, position: { stage: 'audio', offset: 0.4 } });
  const resumed = h.claim(); assert.equal(resumed.effectId, second.effectId); assert.equal(resumed.playback.position.offset, 0.4);
});

test('cancelling: before the first tone, while a part plays and through a part', async () => {
  for (const step of ['before', 'playing', 'part']) {
    const h = setup(); h.ask(); await settle();
    const done = watch(h.service.waitForPlayback('answer'));
    let target = 'answer';
    if (step !== 'before') {
      h.stream.last.part(1); h.stream.last.part(2); await settle();
      const first = h.claim();
      if (step === 'part') { h.release(first); target = h.claim().effectId; }
    }
    h.service.cancel(target, 'mission_end'); await settle();
    assert.equal(done.length, 1, step); assert.equal(done[0].status, 'cancelled');
    assert.equal(h.stream.last.aborted, true); assert.equal(h.service.get('answer'), null);
    h.stream.last.part(3); await settle();
    assert.equal(h.service.getNextPlayback('pc'), null, step); assert.equal(h.speechCalls.length, 0);
    assert.equal(h.service.publicState().cachedAudioBytes, 0, step);
    assert.match(h.ended()[0], /result=cancelled/);
  }
});

test('mission change during the answer revokes the running part and drops the rest', async () => {
  let allowed = true;
  const h = setup({ isMissionPlaybackAllowed: () => allowed });
  h.ask({ missionScope: { missionId: 'm', runId: 'r', policy: 'flight' }, isPlaybackAllowed: () => allowed });
  await settle(); h.stream.last.part(1); h.stream.last.part(2); h.stream.last.part(3); await settle();
  const done = watch(h.service.waitForPlayback('answer'));
  h.release(h.claim()); const second = h.claim();
  allowed = false;
  assert.equal(h.service.renewPlayback({ effectId: second.effectId, clientId: 'pc' }).continued, false);
  await settle(); assert.equal(done[0].status, 'cancelled'); assert.equal(h.service.getNextPlayback('pc'), null);
});

test('voices switched off between two parts: released once', async () => {
  let on = true;
  const audioControl = { snapshot: () => ({ settings: { enabled: true, paxEnabled: on }, target: { deviceId: 'pc' } }), canPlay: () => on };
  const h = setup({ audioControl }); h.ask(); await settle(); h.stream.last.part(1); h.stream.last.part(2); await settle();
  const done = watch(h.service.waitForPlayback('answer'));
  const next = h.service.getNextPlayback('pc', 'pc'); h.service.claimPlayback({ effectId: next.effectId, clientId: 'pc', deviceId: 'pc' });
  on = false; h.release(next); assert.equal(h.service.getNextPlayback('pc', 'pc'), null); await settle();
  assert.equal(done.length, 1); assert.equal(done[0].status, 'released');
});

test('order with other voices: parts stay together before a later line, a warning keeps its place', async () => {
  let clock = 1000;
  const h = setup({ now: () => clock }); h.ask(); await settle(); h.stream.last.part(1); h.stream.last.part(2); h.stream.last.end(); await settle();
  clock += 10; h.service.request({ effectId: 'later', kind: 'poi', text: 'Später.', speaker: {} }); await h.service.wait('later');
  h.service.enqueueWarning({ effectId: 'warn', kind: 'terrain', clips: ['taws-whoop'], expiresAt: clock + 50000 });
  const order = []; for (let job = h.claim(); job; job = h.claim()) { order.push(job.effectId.replace(/:.*:/, ':')); h.release(job); }
  assert.deepEqual(order, ['answer', 'pax-part:2', 'later', 'warn']);
});

test('restart: unheard answers are made anew, heard ones never speak again', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-voice-stream-')); t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const storageFile = path.join(directory, 'voice.json');
  const before = setup({ storageFile }); before.ask(); await settle(); before.stream.last.part(1); before.stream.last.part(2); await settle();
  before.service.request({ effectId: 'other', kind: 'poi', text: 'Andere.', speaker: {} }); await before.service.wait('other'); await before.service.flushPersistence();
  const unheard = setup({ storageFile });
  assert.equal(unheard.service.get('answer'), null); assert.equal(unheard.service.get('other').audioAvailable, true);
  before.claim(); await before.service.flushPersistence();
  assert.doesNotMatch(fs.readFileSync(storageFile, 'utf8'), /pax-part/);
  const copy = path.join(directory, 'copy.json'); fs.copyFileSync(storageFile, copy); fs.cpSync(storageFile + '.audio', copy + '.audio', { recursive: true });
  const heard = setup({ storageFile: copy });
  const job = heard.ask();
  assert.equal(job.status, 'ready'); assert.equal(job.text, ANSWER); assert.equal(job.streamed, true); assert.equal(job.audioAvailable, false);
  assert.equal(heard.stream.calls.length, 0); assert.equal((await heard.service.waitForPlayback('answer')).status, 'released');
  heard.service.cancel('other'); assert.equal(heard.service.getNextPlayback('pc'), null);
  // Nach dem ganzen Ende bleibt „fertig“ gespeichert.
  before.release({ effectId: 'answer' }); before.release(before.claim()); before.stream.last.end(); await settle(); await before.service.flushPersistence();
  assert.equal((await setup({ storageFile }).service.waitForPlayback('answer')).completed, true);
});

test('counter-check: everything without the mark, OpenAI, another first model and no stream module use the usual way', async () => {
  const cases = [[{}, { streamAudio: undefined }], [{}, { streamAudio: false, missionScope: { missionId: 'm', runId: 'r', policy: 'run' }, isPlaybackAllowed: () => true }], [{ provider: 'openai' }, {}], [{}, { paxMenuRequest: false, ttsModels: ['gemini-3.1-flash-tts-preview', 'gemini-3.8-flash-tts'] }], [{ streamSpeech: undefined }, {}]];
  for (const [options, extra] of cases) {
    const h = setup({ ...options, ...(options.provider ? { fetchRemote: async () => ({ ok: true, status: 200, arrayBuffer: async () => Buffer.alloc(100, 1) }) } : {}) });
    h.ask(extra); const job = await h.service.wait('answer');
    assert.equal(job.audioAvailable, true, JSON.stringify([options, extra])); assert.equal(h.stream.calls.length, 0); assert.equal(job.streamed, undefined);
    assert.ok(!h.logs.some(line => /VOICE_TTS_STREAM/.test(line)));
  }
  const silent = setup(); silent.ask({ synthesizeAudio: false }); await silent.service.wait('answer'); assert.equal(silent.stream.calls.length, 0);
  // Das Kennzeichen ändert den Fingerabdruck nicht.
  const same = setup(); same.ask(); assert.doesNotThrow(() => same.ask({ streamAudio: undefined }));
});

test('English mission with the real stream module: voice, language and style reach Google as before', async () => {
  const bodies = [], audio = Buffer.alloc(24000);
  const h = setup({ streamSpeech, missionLanguage: () => 'en', fetchRemote: async (url, init) => {
    if (!JSON.parse(init.body).generationConfig.responseModalities) return json({ candidates: [{ content: { parts: [{ text: 'That is Wolfach.' }] }, finishReason: 'STOP' }] });
    bodies.push([url, JSON.parse(init.body)]);
    if (!url.includes('streamGenerateContent')) return wholeSpeech();
    return { ok: true, status: 200, body: (async function* () { yield Buffer.from('data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/l16; rate=24000', data: audio.toString('base64') } }] } }] }) + '\r\n\r\n'); })() };
  } });
  h.ask({ text: 'That is Wolfach.', nauseaStage: 'deutlich' }); const streamed = await h.service.wait('answer');
  h.service.request({ effectId: 'plain', kind: 'pax_query', paxMenuRequest: true, text: 'That is Wolfach.', speaker: { name: 'Mara', gender: 'female' }, nauseaStage: 'deutlich' });
  const plain = await h.service.wait('plain');
  assert.equal(streamed.voiceName, plain.voiceName); assert.equal(streamed.model, plain.model);
  assert.deepEqual(bodies[0][1], bodies[1][1]);
});

// --- Mission: Auftrag voice.flight über den echten Dispatcher -------------------------------------------------
function mission(h, { playback = 1 } = {}) {
  const active = { missionId: 'mission-a', runId: 'run-a', executionAuthority: 'tracker', resumeBundle: { executionEffectPlan: { schema: 'ga.mission-apt-effect-plan.v1', effects: {
    'voice.approach': { context: { supported: true, mode: 'passenger', taskDomain: 'private_return', baseContext: 'Rolle: Monteurin.', speaker: { name: 'Mara', taskDomain: 'private_return' }, passenger: { name: 'Mara' }, audioEnabled: true } } } } } };
  const state = { flags: { active: true }, voice: {}, effects: [] };
  const handler = createTrackerMissionBoardingVoice({ authorityManager: { getActiveRun: () => active, getExecutionSnapshot: () => ({ runId: active.runId, missionId: active.missionId, recipe: 'apt', state }) },
    voiceService: h.service, paxAnswerTable: null, getAudioPlaybackCandidates: () => playback, log: line => h.logs.push(line) });
  const dispatch = (payload = {}) => handler.dispatch({ commandId: 'answer', missionId: 'mission-a', runId: 'run-a', effect: { effectId: 'answer', type: 'voice.flight',
    payload: { kind: 'pax_query', action: 'pax_free_question', prompt: 'Der Pilot fragt.', fallbackText: 'Hm.', question: 'Was ist das?', ...payload } } });
  return { state, dispatch };
}

test('mission: the outcome with the full text comes after the last part only', async () => {
  const h = setup(), m = mission(h), result = watch(m.dispatch());
  await h.started(); h.stream.last.part(1); await settle();
  h.release(h.claim()); h.stream.last.part(2); h.stream.last.end(); await settle();
  assert.deepEqual(result, [], 'no acknowledge between the parts');
  h.release(h.claim()); await settle();
  assert.equal(result.length, 1); assert.equal(result[0].voiceOutcome.text, ANSWER); assert.equal(result[0].voiceOutcome.playback, 'completed'); assert.equal(result[0].voiceOutcome.status, 'ok');
});

test('mission: ending during the answer closes the order without a second voice', async () => {
  const h = setup(), m = mission(h), result = watch(m.dispatch());
  await h.started(); h.stream.last.part(1); h.stream.last.part(2); await settle();
  h.release(h.claim()); m.state.flags.closingPending = true; m.state.flags.active = false;
  assert.equal(h.service.getNextPlayback('pc'), null); await settle();
  assert.equal(result.length, 1); assert.equal(result[0].ok, true); assert.equal(h.stream.last.aborted, true);
});

test('mission: open order after a restart is closed with its text and stays silent', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-voice-stream-')); t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const storageFile = path.join(directory, 'voice.json');
  const first = setup({ storageFile }); mission(first).dispatch(); await first.started(); first.stream.last.part(1); await settle();
  first.claim(); await first.service.flushPersistence();
  const next = setup({ storageFile, isMissionPlaybackAllowed: () => true });
  const result = await mission(next).dispatch();
  assert.equal(next.stream.calls.length + next.speechCalls.length, 0);
  assert.equal(result.voiceOutcome.text, ANSWER); assert.equal(result.voiceOutcome.playback, 'released');
  assert.equal(next.service.getNextPlayback('pc'), null);
});

// --- Jede Ansageart durch ihren echten Dispatcher -------------------------------------------------------------
const MARA = { name: 'Mara', gender: 'female' };
function announcements(h, { context = {}, handlerOptions = {} } = {}) {
  const bush = { profileId: 'bush_pickup_strip', targetMode: 'strip_then_return', completionMode: 'return_home', requiresReturnHome: true, pickupKind: 'passenger', allowedEndLocations: ['home'] };
  const active = { missionId: 'mission-a', runId: 'run-a', executionAuthority: 'tracker', executionRecipe: 'apt', resumeBundle: {
    executionBushRecipe: { kind: 'pickup_return' }, executionEffectPlan: { schema: 'ga.mission-apt-effect-plan.v1',
      bushPickup: { voiceContext: { schema: bushPickupVoiceCore.SCHEMA, version: 1, missionId: 'mission-a', pickupKind: 'passenger', targetMode: 'strip_then_return',
        requiresReturnHome: true, bush, baseContext: 'Bush.', speaker: MARA, passenger: { name: 'Mara' } } },
      effects: {
        'voice.boarding': { recipe: boardingVoiceCore.createRecipe({ missionId: 'mission-a', hasPassenger: true, prompt: 'Begrüße kurz.', fallbackText: 'Hallo.', speaker: MARA }) },
        'voice.farewell': { recipe: farewellVoiceCore.createRecipe({ missionId: 'mission-a', prompt: 'Verabschiede dich.', speaker: MARA, cueId: 'deboarding_pax', missionAudioKey: 'farewell:mission-a' }) },
        'voice.approach': { context: { supported: true, missionId: 'mission-a', mode: 'passenger', baseContext: 'Rolle: Mara.', dest: 'Heimatplatz', speaker: MARA, passenger: { name: 'Mara' }, audioEnabled: true, ...context } } } } } };
  const state = { phase: 'enroute', flags: { active: true, closingPending: false, farewellStarted: false, farewellCompleted: false, unloadConfirmed: false }, voice: {}, bushTask: { kind: 'pickup_return' }, effects: [] };
  const authorityManager = { getActiveRun: () => active, supportsExecutionRecipe: () => true,
    getExecutionSnapshot: () => ({ missionId: 'mission-a', runId: 'run-a', recipe: active.executionRecipe, state }), recordGeneratedText: async () => ({ ok: true }) };
  const options = { authorityManager, voiceService: h.service, paxAnswerTable: null, getAudioPlaybackCandidates: () => 1, log: line => h.logs.push(line), ...handlerOptions };
  const voice = createTrackerMissionBoardingVoice(options), farewell = createTrackerMissionFarewellVoice(options), compliance = createTrackerMissionComplianceVoice(options);
  const base = { commandId: 'mfx', missionId: 'mission-a', runId: 'run-a' };
  const order = (type, payload = {}) => ({ ...base, effect: { effectId: 'mfx', type, payload } });
  return { active, state, voice, farewell, order, send(type, payload) {
    if (type === 'voice.poi') { active.executionRecipe = 'poi'; state.effects = [order(type, payload).effect]; }
    if (type === 'voice.farewell') return farewell.dispatch(order(type, payload));
    return (/compliance|inspect|fine/.test(type) ? compliance : voice).dispatch(order(type, payload));
  } };
}
const poi = (extra = {}) => ({ action: 'status', resolvedRecipe: { schema: 'ga.mission-poi-voice-recipe.v1', missionId: 'mission-a', kind: 'poi', enabled: true, audioEnabled: true, prompt: 'Lage?', fallbackText: '', speaker: MARA, ...extra } });
const KINDS = [
  ['boarding', 'voice.boarding'], ['farewell', 'voice.farewell'], ['approach', 'voice.approach'], ['poi', 'voice.poi', poi()],
  ['bush pickup', 'voice.bush', { stage: 'pickup_boarding', resolvedRecipe: boardingVoiceCore.createRecipe({ missionId: 'mission-a', hasPassenger: true, prompt: 'Abholung.', playCue: false, cue: { id: 'none' }, speaker: MARA }) }],
  ['compliance', complianceCore.COMPLIANCE_VOICE_EFFECT || 'compliance.voice', { text: ANSWER, speaker: complianceCore.INSPECTOR_SPEAKER }],
  ...['comfort', 'wrong_start', 'off_destination', 'landing_roll', 'route_story', 'private_return_departure', 'pax_query', 'weather_preset', 'time_shift', 'pax_distress', 'cargo_distress']
    .map(kind => [kind, 'voice.flight', { kind, prompt: 'Sag etwas.', fallbackText: 'Hm.' }]),
  ['due task', 'voice.flight', { kind: 'pax_query', action: 'pax_task_due', prompt: 'Sag Bescheid.', fallbackText: 'Hm.' }],
  ['fixed answer', 'voice.flight', { kind: 'pax_query', action: 'pax_feeling', prompt: '', fallbackText: ANSWER }]
];
const KIND_LOG = line => /^VOICE_TTS_STREAM effectId=\S+ result=/.test(line);

for (const [name, type, payload] of KINDS) test(`${name}: streams, and whoever waits for the announcement waits for its last part`, async () => {
  const h = setup(), m = announcements(h), result = watch(m.send(type, payload));
  for (let i = 0; i < 1500 && !h.stream.last && !result.length; i++) await sleep(2);
  assert.equal(h.stream.calls.length, 1, JSON.stringify(result));
  h.stream.last.part(1); await settle(); h.release(h.claim());
  h.stream.last.part(2); h.stream.last.end(); await settle();
  assert.deepEqual(result, [], 'the mission step waits');
  h.release(h.claim()); await until(() => result.length); await settle();
  assert.equal(result.length, 1); assert.equal(result[0].voiceOutcome.playback, 'completed'); assert.equal(result[0].voiceOutcome.text, ANSWER);
  assert.equal(h.speechCalls.length, 0); assert.equal(h.stream.calls.length, 1); assert.equal(h.logs.filter(KIND_LOG).length, 1);
});

test('the stored short phrase is still taken from the disk, not streamed', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-voice-stream-')); t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const h = setup({ fillerDirectory: directory }), m = announcements(h);
  m.send('voice.flight', { kind: 'pax_query', prompt: 'x', fallbackText: 'Hm.', storedPhrase: Object.keys(paxIntentCore.PAX_FIXED_PHRASES)[0] }); await until(() => h.service.get('mfx'));
  assert.equal((await h.service.wait('mfx')).audioAvailable, true); assert.equal(h.stream.calls.length, 0);
});

/** Vorbereitung und Abruf für Boarding und Abschied; textGate hält die Texterzeugung an, speechGate die Sprache am Stück. */
function prewarmed(kind) {
  const gate = () => { let open; const passed = new Promise(resolve => { open = resolve; }); return { open, passed }; };
  const text = gate(), speech = gate(), speechCalls = [], textCalls = [];
  const h = setup({ fetchRemote: async (url, init) => {
    if (JSON.parse(init.body).generationConfig?.responseModalities) { speechCalls.push(url); await speech.passed; return wholeSpeech(); }
    textCalls.push(url); await text.passed; return json({ candidates: [{ content: { parts: [{ text: ANSWER }] }, finishReason: 'STOP' }] });
  } });
  const m = announcements(h), type = 'voice.' + kind;
  return { h, m, text, speech, speechCalls, textCalls, id: kind === 'boarding' ? 'boarding-preload:run-a' : 'prewarm:run-a:farewell',
    prepare: () => kind === 'boarding' ? m.voice.dispatch({ ...m.order(type), prepareOnly: true }) : m.farewell.prepare(m.order(type)), send: () => watch(m.send(type)) };
}
for (const kind of ['boarding', 'farewell']) {
  test(`prepared ${kind}: finished sound plays as before, without a stream`, async () => {
    const p = prewarmed(kind); p.text.open(); p.speech.open(); await p.prepare();
    assert.equal((await p.h.service.wait(p.id)).audioAvailable, true); assert.equal(p.h.service.getNextPlayback('pc'), null, 'silent until called');
    const result = p.send(); await settle(); p.h.release(p.h.claim()); await settle();
    assert.equal(result[0].voiceOutcome.playback, 'completed'); assert.equal(p.h.stream.calls.length, 0); assert.equal(p.speechCalls.length, 1); assert.equal(p.textCalls.length, 1);
  });
  test(`prepared ${kind}: called while the sound is being made waits for it, nothing is made twice`, async () => {
    const p = prewarmed(kind); p.text.open(); await p.prepare();
    for (let i = 0; i < 200 && !p.speechCalls.length; i++) await sleep(2);
    const result = p.send(); await settle(); p.speech.open(); await p.h.service.wait(p.id); await settle(); p.h.release(p.h.claim()); await settle();
    assert.equal(result[0].voiceOutcome.playback, 'completed'); assert.equal(p.h.stream.calls.length, 0); assert.equal(p.speechCalls.length, 1); assert.equal(p.textCalls.length, 1);
  });
  test(`prepared ${kind}: called while the text is being written streams, with one text request`, async () => {
    const p = prewarmed(kind); await p.prepare(); await settle();
    const result = p.send(); await settle(); p.text.open(); await p.h.started();
    p.h.stream.last.part(1); p.h.stream.last.part(2); p.h.stream.last.end(); await settle();
    p.h.release(p.h.claim()); p.h.release(p.h.claim()); await settle();
    assert.equal(result[0].voiceOutcome.playback, 'completed'); assert.equal(p.h.stream.calls.length, 1); assert.equal(p.speechCalls.length, 0); assert.equal(p.textCalls.length, 1);
  });
}

for (const type of ['voice.boarding', 'voice.farewell', 'voice.poi']) {
  const payload = type === 'voice.poi' ? poi() : {};
  const store = t => { const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-voice-stream-')); t.after(() => fs.rmSync(directory, { recursive: true, force: true })); return path.join(directory, 'voice.json'); };
  test(`${type} restart in the middle: with the whole stream there it goes on at the reached place, nothing is made anew`, async t => {
    const storageFile = store(t), first = setup({ storageFile }); announcements(first).send(type, payload); await first.started();
    first.stream.last.part(1); first.stream.last.part(2); first.stream.last.part(3); first.stream.last.end(); await settle();
    first.release(first.claim()); first.claim(); await first.service.flushPersistence();
    const next = setup({ storageFile, isMissionPlaybackAllowed: () => true }), result = watch(announcements(next).send(type, payload)); await settle();
    const job = next.claim();
    assert.equal(job.playback.position.stage, 'audio'); assert.ok(Math.abs(job.playback.position.offset - 0.1) < 0.002, 'after part 1 (0.1 s)');
    assert.deepEqual(next.service.getAudio(job.effectId).body, pcmToWav(Buffer.concat([1, 2, 3].map(tag => Buffer.alloc(4800, tag))), 24000));
    next.release(job); await until(() => result.length);
    assert.equal(result[0].voiceOutcome.playback, 'completed'); assert.equal(result[0].voiceOutcome.text, ANSWER);
    assert.equal(next.stream.calls.length + next.speechCalls.length, 0); assert.equal(next.service.getNextPlayback('pc'), null);
  });
  test(`${type} restart in the middle of an unfinished stream: closed with its text, silent`, async t => {
    const storageFile = store(t), first = setup({ storageFile }); announcements(first).send(type, payload); await first.started();
    first.stream.last.part(1); first.stream.last.part(2); await settle(); first.release(first.claim()); first.claim(); await first.service.flushPersistence();
    const next = setup({ storageFile, isMissionPlaybackAllowed: () => true }), result = await announcements(next).send(type, payload);
    assert.equal(result.ok, true); assert.equal(result.voiceOutcome.playback, 'released'); assert.equal(result.voiceOutcome.text, ANSWER);
    assert.equal(next.stream.calls.length + next.speechCalls.length, 0); assert.equal(next.service.getNextPlayback('pc'), null);
  });
  test(`${type} cancelled between two parts: one report, no rest`, async () => {
    const h = setup(), result = watch(announcements(h).send(type, payload)); await h.started();
    h.stream.last.part(1); h.stream.last.part(2); await settle(); h.release(h.claim());
    const part = h.claim(); await settle(); h.service.cancel('mfx', 'mission_end'); h.service.cancel('prewarm:run-a:farewell', 'mission_end'); await until(() => result.length); await settle();
    assert.equal(h.service.get(part.effectId), null); assert.equal(h.stream.last.aborted, true); assert.equal(h.service.getNextPlayback('pc'), null);
    assert.equal(result.length, 1); assert.equal(result[0].voiceOutcome?.playback, 'cancelled'); assert.equal(h.logs.filter(KIND_LOG).length, 1);
  });
}

test('prepared farewell or boarding heard before a restart is not begun again with a new text', async t => {
  for (const kind of ['boarding', 'farewell']) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-voice-stream-')); t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const storageFile = path.join(directory, 'voice.json'), id = kind === 'boarding' ? 'boarding-preload:run-a' : 'prewarm:run-a:farewell';
    const first = setup({ storageFile });
    const scope = { missionId: 'mission-a', runId: 'run-a', policy: 'run' };
    first.service.request({ effectId: id, kind, text: ANSWER, speaker: MARA, missionScope: scope, isPlaybackAllowed: () => true }); await first.started();
    first.stream.last.part(1); await settle(); first.claim(); await first.service.flushPersistence();
    const next = setup({ storageFile, isMissionPlaybackAllowed: () => true }), result = await announcements(next).send('voice.' + kind);
    assert.equal(next.stream.calls.length + next.speechCalls.length, 0, kind); assert.equal(result.voiceOutcome.playback, 'released', kind); assert.equal(result.voiceOutcome.text, ANSWER);
  }
});

test('sounds around an announcement: before it with part one, after it only behind the last part, also after a restart', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-voice-stream-')); t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const storageFile = path.join(directory, 'voice.json');
  const audioControl = { snapshot: () => ({ settings: { enabled: true, paxEnabled: true, effectsEnabled: true }, target: { deviceId: 'pc' } }), canPlay: () => true };
  const options = { storageFile, audioControl, audioCueDirectory: path.join(__dirname, '../audio-cues'), isMissionPlaybackAllowed: () => true };
  const h = setup(options), photo = { id: 'photo', variantSeed: 's', gain: 0.4, delayMs: 0 };
  const payload = poi({ prompt: '', fallbackText: ANSWER, playCue: true, cueSequence: { before: [photo], after: [photo, photo] } });
  const result = watch(announcements(h).send('voice.poi', payload)); await h.started();
  h.stream.last.part(1); h.stream.last.part(2); h.stream.last.end(); await settle();
  const claim = service => { const next = service.getNextPlayback('pc', 'pc'); assert.equal(service.claimPlayback({ effectId: next.effectId, clientId: 'pc', deviceId: 'pc' }).claimed, true); return next; };
  const one = claim(h.service); assert.equal(one.cueSequence.before.length, 1); assert.equal(one.cueSequence.after.length, 0); h.release(one);
  const two = claim(h.service); assert.equal(two.audioAvailable, true); assert.equal(two.cueSequence.after.length, 0);
  await h.service.flushPersistence();
  const restored = setup(options).service.get('mfx'); assert.equal(restored.cueSequence.after.length, 2); assert.equal(restored.playback.position.stage, 'audio');
  h.release(two); await settle(); assert.deepEqual(result, []);
  const tail = claim(h.service); assert.equal(tail.audioAvailable, false); assert.equal(tail.cueSequence.after.length, 2); assert.ok(tail.cueSequence.after.every(cue => cue.audioAvailable));
  assert.ok(h.service.getCueAudio(tail.effectId, 1, 'after').body.length > 0);
  await h.service.flushPersistence(); assert.equal(setup(options).service.get('mfx').playback.position.stage, 'after:0');
  h.release(tail); await settle(); assert.equal(result[0].voiceOutcome.playback, 'completed');
});

test('counter-check: OpenAI and switched-off voices leave every announcement as it was', async () => {
  const openai = setup({ provider: 'openai', fetchRemote: async url => url.includes('speech') ? { ok: true, status: 200, arrayBuffer: async () => Buffer.alloc(100, 1) } : json({ choices: [{ message: { content: ANSWER } }] }) });
  announcements(openai).send('voice.boarding'); assert.equal((await openai.service.wait('mfx')).audioAvailable, true); assert.equal(openai.stream.calls.length, 0);
  const off = setup(), quiet = announcements(off, { handlerOptions: { getAudioSettings: () => ({ enabled: false, paxEnabled: false, effectsEnabled: false }) } });
  assert.equal((await quiet.send('voice.boarding')).ok, true); assert.equal(off.stream.calls.length + off.speechCalls.length, 0);
});
