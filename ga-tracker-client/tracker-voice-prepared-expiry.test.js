'use strict';
// Umbauplan §26.15: Die Frist vorbereiteter Ansagen zählt ab dem Abruf (activatePlayback), nicht ab der Erzeugung.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createTrackerVoiceService, pcmToWav } = require('./tracker-voice-service.js');
const { createTrackerMissionFarewellVoice } = require('./tracker-mission-farewell-voice.js');
const farewellVoiceCore = require('../mission-farewell-voice-core.js');

const MIN = 60000, HOUR = 60 * MIN, FAREWELL = 'prewarm:run-a:farewell';
const speaker = { name: 'Mara', gender: 'female' };
const json = data => ({ ok: true, status: 200, json: async () => data });
const settle = async () => { for (let i = 0; i < 40; i++) await new Promise(resolve => setImmediate(resolve)); };

function setup(t, { streamSpeech } = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-voice-expiry-')), h = { clock: Date.now(), logs: [], texts: 0, run: { missionId: 'mission-a', runId: 'run-a' } };
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  h.start = () => {
    const service = h.service = createTrackerVoiceService({ provider: 'gemini', apiKey: 'k', audioCueDirectory: false, storageFile: path.join(directory, 'voice.json'), now: () => h.clock, log: line => h.logs.push(line),
      isMissionPlaybackAllowed: scope => scope.missionId === h.run.missionId && scope.runId === h.run.runId, ...(streamSpeech ? { streamSpeech } : {}),
      fetchRemote: async (_url, init) => {
        if (JSON.parse(init.body).generationConfig?.responseModalities) return json({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;rate=24000', data: Buffer.alloc(4800, 9).toString('base64') } }] }, finishReason: 'STOP' }] });
        h.texts++; return json({ candidates: [{ content: { parts: [{ text: 'Danke fürs Mitnehmen.' }] }, finishReason: 'STOP' }] });
      } });
    h.farewell = createTrackerMissionFarewellVoice({ voiceService: service, getAudioPlaybackCandidates: () => 1, log: line => h.logs.push(line), authorityManager: { getActiveRun: () => ({ ...h.run, executionAuthority: 'tracker', resumeBundle: {
      executionEffectPlan: { schema: 'ga.mission-apt-effect-plan.v1', effects: { 'voice.farewell': { recipe: farewellVoiceCore.createRecipe({ missionId: 'mission-a', prompt: 'Verabschiede dich.', speaker, cueId: 'none', missionAudioKey: 'farewell:mission-a' }) } } } } }) } });
    return service;
  };
  h.restart = async () => { await h.service.flushPersistence(); return h.start(); };
  h.wait = async minutes => { for (let i = 0; i < minutes; i++) { h.clock += MIN; assert.equal(h.service.getNextPlayback('pc'), null); } };
  h.play = () => { const next = h.service.getNextPlayback('pc'); if (!next) return ''; h.service.claimPlayback({ effectId: next.effectId, clientId: 'pc' }); h.service.releasePlayback({ effectId: next.effectId, clientId: 'pc', completed: true }); return next.effectId; };
  h.start();
  return h;
}
const scope = { missionId: 'mission-a', runId: 'run-a', policy: 'run' };

for (const restart of [false, true]) for (const minutes of [9, 11, 30]) test(`farewell prepared ${minutes} minutes before the engine stops is heard${restart ? ', also after a tracker restart' : ''}`, async t => {
  const h = setup(t);
  assert.equal(h.farewell.prepare({ missionId: 'mission-a', runId: 'run-a' }).sideEffect, true);
  await h.service.wait(FAREWELL);
  await h.wait(minutes);
  if (restart) await h.restart();
  const result = h.farewell.dispatch({ commandId: 'end', missionId: 'mission-a', runId: 'run-a', effect: { effectId: 'end', type: 'voice.farewell', payload: {} } });
  await settle();
  assert.equal(h.play(), FAREWELL);
  assert.equal((await result).ok, true);
  assert.equal(h.texts, 1, 'the prepared farewell is used, nothing is paid twice');
});

test('after the request the usual 10 minutes apply, also across a restart', async t => {
  for (const restart of [false, true]) {
    const h = setup(t);
    h.service.request({ effectId: 'prepared', text: 'Bereit.', deferPlayback: true, missionScope: scope, speaker }); await h.service.wait('prepared');
    await h.wait(30); h.service.activatePlayback('prepared');
    h.clock += 9 * MIN; if (restart) await h.restart();
    assert.equal(h.service.getNextPlayback('pc')?.effectId, 'prepared');
    h.clock += 2 * MIN; if (restart) await h.restart();
    assert.equal(h.service.getNextPlayback('pc'), null); assert.equal(h.service.get('prepared'), null);
  }
});

test('an ordinary announcement still expires 10 minutes after it was made', async t => {
  const h = setup(t);
  h.service.request({ effectId: 'plain', text: 'Schau mal.', missionScope: scope, speaker }); await h.service.wait('plain');
  h.service.activatePlayback('plain'); // Kein Aufschub: Sie war nie zurückgestellt.
  h.clock += 10 * MIN; assert.equal(h.service.getNextPlayback('pc').effectId, 'plain');
  h.clock += 1; assert.equal(h.service.getNextPlayback('pc'), null); assert.equal(h.service.get('plain'), null);
});

test('a preparation nobody asks for goes with its mission run, at the latest after six hours, also at start', async t => {
  const prepared = async h => { h.service.request({ effectId: 'prepared', text: 'Bereit.', deferPlayback: true, missionScope: scope, speaker }); await h.service.wait('prepared'); };
  const changed = setup(t); await prepared(changed);
  changed.run.runId = 'run-b'; changed.service.getNextPlayback('pc');
  assert.notEqual(changed.service.get('prepared')?.status, 'ready'); assert.equal(changed.service.activatePlayback('prepared').activated, false);
  const old = setup(t); await prepared(old);
  old.clock += 6 * HOUR; old.service.getNextPlayback('pc'); assert.equal(old.service.get('prepared').status, 'ready');
  old.clock += 1; old.service.getNextPlayback('pc'); assert.equal(old.service.get('prepared'), null);
  assert.match(old.logs.join('\n'), /VOICE_PLAYBACK_EXPIRED effectId=prepared reason=never_used/);
  const start = setup(t); await prepared(start);
  start.clock += 6 * HOUR + 1; assert.equal((await start.restart()).get('prepared'), null);
});

test('order of playback stays the order of creation', async t => {
  const h = setup(t);
  h.service.request({ effectId: 'prepared', text: 'Bereit.', deferPlayback: true, missionScope: scope, speaker }); await h.service.wait('prepared');
  h.clock += 11 * MIN;
  h.service.request({ effectId: 'later', text: 'Danach.', missionScope: scope, speaker }); await h.service.wait('later');
  h.service.activatePlayback('prepared');
  assert.deepEqual([h.play(), h.play(), h.play()], ['prepared', 'later', '']);
});

test('streamed preparation: every part is heard after 30 minutes and expires with its announcement', async t => {
  const wav = tag => pcmToWav(Buffer.alloc(4800, tag), 24000);
  const streamSpeech = () => ({ voiceName: 'v', first: Promise.resolve({ body: wav(1), rest: Promise.resolve({ body: wav(2), rest: Promise.resolve(null) }) }), ended: Promise.resolve({ ok: true, error: '' }) });
  const prepared = async () => { const h = setup(t, { streamSpeech }); h.service.request({ effectId: 'prepared', text: 'Bereit. Und los.', deferPlayback: true, missionScope: scope, speaker }); await h.service.wait('prepared'); await settle();
    await h.wait(30); assert.equal(h.service.get('prepared').status, 'ready'); h.service.activatePlayback('prepared'); return h; };
  const h = await prepared();
  assert.equal(h.play(), 'prepared');
  assert.match(h.play(), /^pax-part:/);
  assert.equal(h.service.get('prepared').playback.status, 'completed');
  const late = await prepared(); late.clock += 10 * MIN + 1;
  assert.equal(late.play(), ''); assert.match(late.logs.join('\n'), /VOICE_TTS_STREAM effectId=prepared result=expired/);
});
