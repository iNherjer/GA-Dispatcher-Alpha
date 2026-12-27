'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const boardingVoiceCore = require('../mission-boarding-voice-core.js');
const { createTrackerVoiceService } = require('./tracker-voice-service');
const { createAudioControl } = require('./tracker-audio-control-core');

test('OpenAI voice jobs deduplicate by effect ID and never expose the API key', async () => {
  let calls = 0;
  let requestOptions = null;
  const service = createTrackerVoiceService({
    provider: 'openai',
    apiKey: 'sk-super-secret',
    fetchRemote: async (_url, options) => {
      calls += 1;
      requestOptions = options;
      return { ok: true, status: 200, arrayBuffer: async () => Buffer.from('mp3-audio') };
    }
  });

  const first = service.request({ effectId: 'run-42:boarding', text: 'Willkommen an Bord.', speaker: { gender: 'female' } });
  const duplicate = service.request({ effectId: 'run-42:boarding', text: 'Willkommen an Bord.', speaker: { gender: 'female' } });
  assert.equal(first.status, 'pending');
  assert.equal(duplicate.effectId, first.effectId);
  const ready = await service.wait(first.effectId);
  assert.equal(calls, 1);
  assert.equal(ready.status, 'ready');
  assert.equal(ready.contentType, 'audio/mpeg');
  assert.equal(ready.voiceName, boardingVoiceCore.voiceCandidates('openai', { gender: 'female' })[0]);
  assert.equal(requestOptions.headers.Authorization, 'Bearer sk-super-secret');
  assert.equal(JSON.stringify(ready).includes('sk-super-secret'), false);
  assert.equal(JSON.stringify(service.publicState()).includes('sk-super-secret'), false);
  assert.equal(service.getAudio(first.effectId).body.toString(), 'mp3-audio');
});

test('same effect ID with different content is rejected instead of consuming twice', async () => {
  const service = createTrackerVoiceService({
    provider: 'openai',
    apiKey: 'secret',
    fetchRemote: async () => ({ ok: true, arrayBuffer: async () => Buffer.from('audio') })
  });
  service.request({ effectId: 'run-1:greeting', text: 'Hallo.' });
  assert.throws(
    () => service.request({ effectId: 'run-1:greeting', text: 'Ein anderer Text.' }),
    (error) => error?.code === 'effect_id_conflict' && error?.statusCode === 409
  );
  await service.wait('run-1:greeting');
});

test('Gemini uses an API-key header and wraps raw PCM as browser-friendly WAV', async () => {
  let requestUrl = '';
  let requestOptions = null;
  const service = createTrackerVoiceService({
    provider: 'gemini',
    apiKey: 'gemini-secret',
    fetchRemote: async (url, options) => {
      requestUrl = url;
      requestOptions = options;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ inlineData: { data: Buffer.from([1, 2, 3, 4]).toString('base64'), mimeType: 'audio/L16;codec=pcm;rate=24000' } }] } }]
        })
      };
    }
  });
  service.request({ effectId: 'run-2:arrival', text: 'Wir sind da.', speaker: { gender: 'male' } });
  const ready = await service.wait('run-2:arrival');
  const audio = service.getAudio('run-2:arrival');
  assert.equal(requestUrl.includes('gemini-secret'), false);
  assert.equal(requestOptions.headers['x-goog-api-key'], 'gemini-secret');
  assert.equal(ready.voiceName, boardingVoiceCore.voiceCandidates('gemini', { gender: 'male' })[0]);
  assert.equal(audio.contentType, 'audio/wav');
  assert.equal(audio.body.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(audio.body.subarray(8, 12).toString('ascii'), 'WAVE');
});

test('a per-request delivery style (sick passenger) reaches Gemini and OpenAI TTS', async () => {
  const style = 'Sprich völlig fertig und elend.';
  const bodies = [];
  const gemini = createTrackerVoiceService({ provider: 'gemini', apiKey: 'k', ttsModels: ['gemini-3.8-flash-tts'],
    fetchRemote: async (_url, options) => { bodies.push(JSON.parse(options.body)); return { ok: true, status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { data: Buffer.from([1, 2, 3, 4]).toString('base64'), mimeType: 'audio/L16;codec=pcm;rate=24000' } }] } }] }) }; } });
  gemini.request({ effectId: 'run-3:sick', kind: 'pax_distress', text: 'Tüte, bitte.', ttsStyle: style, ttsModels: ['gemini-3.8-flash-tts'], speaker: { gender: 'male' } });
  await gemini.wait('run-3:sick');
  assert.equal(bodies[0].contents[0].parts[0].speech_metadata.style, style);
  const openAi = [];
  const openai = createTrackerVoiceService({ provider: 'openai', apiKey: 'k',
    fetchRemote: async (_url, options) => { openAi.push(JSON.parse(options.body)); return { ok: true, status: 200, arrayBuffer: async () => Buffer.from('audio') }; } });
  openai.request({ effectId: 'run-3:sick-openai', kind: 'pax_distress', text: 'Tüte, bitte.', ttsStyle: style, speaker: { gender: 'male' } });
  await openai.wait('run-3:sick-openai');
  assert.equal(openAi[0].instructions, style);
});

test('a mission answer may play during the radio pause, other announcements wait (27.12.2026)', async () => {
  const service = createTrackerVoiceService({ provider: 'openai', apiKey: 'secret',
    fetchRemote: async () => ({ ok: true, arrayBuffer: async () => Buffer.from('audio') }) });
  service.request({ effectId: 'run-9:story', text: 'Schau mal.' });
  await service.wait('run-9:story');
  assert.equal(service.getNextPlayback('pc', 'pc', true), null);
  service.request({ effectId: 'run-9:answer', text: 'Ja, gern.', reply: true });
  await service.wait('run-9:answer');
  assert.equal(service.getNextPlayback('pc', 'pc', true).effectId, 'run-9:answer');
});

test('only one cockpit client owns playback until release or lease expiry', async () => {
  let clock = 1000;
  const service = createTrackerVoiceService({
    provider: 'openai',
    apiKey: 'secret',
    now: () => clock,
    fetchRemote: async () => ({ ok: true, arrayBuffer: async () => Buffer.from('audio') })
  });
  service.request({ effectId: 'run-3:event', text: 'Test.' });
  await service.wait('run-3:event');
  assert.equal(service.getNextPlayback().effectId, 'run-3:event');
  assert.equal(service.claimPlayback({ effectId: 'run-3:event', clientId: 'efb-a', leaseMs: 5000 }).claimed, true);
  assert.equal(service.getNextPlayback(), null);
  assert.deepEqual(service.claimPlayback({ effectId: 'run-3:event', clientId: 'toolbar-b' }).reason, 'owned');
  clock += 5001;
  assert.equal(service.getNextPlayback().effectId, 'run-3:event');
  assert.equal(service.claimPlayback({ effectId: 'run-3:event', clientId: 'toolbar-b' }).claimed, true);
  assert.throws(
    () => service.releasePlayback({ effectId: 'run-3:event', clientId: 'efb-a', completed: true }),
    (error) => error?.code === 'playback_owner_mismatch'
  );
  const released = service.releasePlayback({ effectId: 'run-3:event', clientId: 'toolbar-b', completed: true });
  assert.equal(released.completed, true);
  assert.equal(service.getNextPlayback(), null);
  assert.equal(service.claimPlayback({ effectId: 'run-3:event', clientId: 'efb-a' }).reason, 'completed');
});

test('stale unplayed voice cannot block a newer mission job', async () => {
  let clock = 1000;
  const service = createTrackerVoiceService({
    provider: 'openai',
    apiKey: 'secret',
    now: () => clock,
    playbackJobTtlMs: 60000,
    fetchRemote: async () => ({ ok: true, arrayBuffer: async () => Buffer.from('audio') })
  });
  service.request({ effectId: 'old-run:boarding', text: 'Alt.' });
  await service.wait('old-run:boarding');
  clock += 60001;
  service.request({ effectId: 'new-run:boarding', text: 'Neu.' });
  await service.wait('new-run:boarding');
  assert.equal(service.getNextPlayback().effectId, 'new-run:boarding');
  assert.equal(service.get('old-run:boarding'), null);
});

test('deferred voice jobs stay hidden until their mission phase activates playback', async () => {
  const service = createTrackerVoiceService({
    provider: 'openai',
    apiKey: 'secret',
    fetchRemote: async () => ({ ok: true, arrayBuffer: async () => Buffer.from('audio') })
  });
  service.request({ effectId: 'run-landing:farewell', kind: 'farewell', text: 'Bis bald.', deferPlayback: true });
  const ready = await service.wait('run-landing:farewell');
  assert.equal(ready.status, 'ready');
  assert.equal(ready.playback.status, 'deferred');
  assert.equal(service.getNextPlayback(), null);
  assert.equal(service.claimPlayback({ effectId: 'run-landing:farewell', clientId: 'efb-a' }).reason, 'deferred');

  const activated = service.activatePlayback('run-landing:farewell');
  assert.equal(activated.activated, true);
  assert.equal(service.getNextPlayback().effectId, 'run-landing:farewell');
});

test('voice jobs stay unavailable when no protected key reached the tracker', () => {
  const service = createTrackerVoiceService({ provider: 'gemini', apiKey: '' });
  assert.equal(service.publicState().configured, false);
  assert.throws(
    () => service.request({ effectId: 'run-4:event', text: 'Test.' }),
    (error) => error?.code === 'voice_not_configured' && error?.statusCode === 503
  );
});

test('bounded provider queue still accepts a duplicate without starting another paid job', async () => {
  let releaseProvider;
  let calls = 0;
  const service = createTrackerVoiceService({
    provider: 'openai',
    apiKey: 'secret',
    maxPendingJobs: 1,
    fetchRemote: async () => {
      calls += 1;
      await new Promise((resolve) => { releaseProvider = resolve; });
      return { ok: true, arrayBuffer: async () => Buffer.from('audio') };
    }
  });
  service.request({ effectId: 'run-5:first', text: 'Erster Auftrag.' });
  service.request({ effectId: 'run-5:first', text: 'Erster Auftrag.' });
  assert.throws(
    () => service.request({ effectId: 'run-5:second', text: 'Zweiter Auftrag.' }),
    (error) => error?.code === 'voice_queue_full' && error?.statusCode === 429
  );
  await new Promise(setImmediate);
  assert.equal(calls, 1);
  releaseProvider();
  await service.wait('run-5:first');
});

test('boarding recipe generates text once, validates it and then synthesizes the shared audio', async () => {
  const requests = [];
  const service = createTrackerVoiceService({
    provider: 'gemini',
    apiKey: 'secret',
    fetchRemote: async (url, options) => {
      requests.push({ url, body: JSON.parse(options.body) });
      if (url.includes('gemini-3-flash-preview')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ candidates: [{ content: { parts: [{ text: 'Hallo — wir sind bereit...' }] } }] })
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ inlineData: { data: Buffer.from([1, 2]).toString('base64'), mimeType: 'audio/L16;rate=24000' } }] } }]
        })
      };
    }
  });
  service.request({
    effectId: 'run-6:boarding',
    kind: 'boarding',
    prompt: 'Boarding prompt',
    fallbackText: 'Fallback.',
    speaker: { name: 'Mara', gender: 'female' }
  });
  const ready = await service.wait('run-6:boarding');
  assert.equal(ready.status, 'ready');
  assert.equal(ready.text, 'Hallo, wir sind bereit.');
  assert.equal(ready.textModel, 'gemini-3-flash-preview');
  assert.equal(requests.length, 2);
  assert.match(requests[1].body.contents[0].parts[0].text, /Hallo, wir sind bereit\./);
});

test('boarding job exposes the deterministic App cue as a separate prelude stream', async () => {
  const cueDirectory = path.join(__dirname, '..', 'audio-cues');
  const variantSeed = boardingVoiceCore.boardingCueVariantSeed('boarding_pax', 'boarding:mission-cue');
  const service = createTrackerVoiceService({
    provider: 'openai',
    apiKey: 'secret',
    audioCueDirectory: cueDirectory,
    fetchRemote: async () => ({ ok: true, arrayBuffer: async () => Buffer.from('voice-audio') })
  });
  service.request({
    effectId: 'run-cue:boarding',
    kind: 'boarding',
    text: 'Willkommen.',
    cue: { id: 'boarding_pax', variantSeed, gain: 0.38 }
  });
  const ready = await service.wait('run-cue:boarding');
  assert.equal(ready.cue.id, 'boarding_pax');
  assert.equal(ready.cue.audioAvailable, true);
  assert.equal(ready.cue.gain, 0.38);
  const cue = service.getCueAudio('run-cue:boarding');
  assert.equal(cue.contentType, 'audio/mpeg');
  assert.ok(cue.body.length > 0);
});

test('bounded cue sequences resolve packaged assets, persist their plan, and retain indexed access', async t => {
  const cache = path.join(__dirname, '.voice-sequence-test.json');
  t.after(() => { try { fs.rmSync(cache, { force: true }); fs.rmSync(cache + '.audio', { recursive: true, force: true }); } catch (_) {} });
  const options = { storageFile: cache, audioCueDirectory: path.join(__dirname, '..', 'audio-cues') };
  const service = createTrackerVoiceService(options);
  service.request({ effectId: 'sequence:cue', kind: 'cargo', cueSequence: {
    before: [{ id: 'boarding_pax', variantSeed: 'pre', gain: 0.2, delayMs: 17 }],
    after: [{ id: 'cargo_load', variantSeed: 'post', gain: 0.4, delayMs: 23 }]
  } });
  const ready = await service.wait('sequence:cue');
  assert.equal(ready.cueSequence.before[0].audioAvailable, true);
  assert.equal(ready.cueSequence.before[0].delayMs, 17);
  assert.equal(ready.cueSequence.after[0].delayMs, 23);
  assert.ok(service.getCueAudio('sequence:cue', 0, 'before').body.length > 0);
  assert.ok(service.getCueAudio('sequence:cue', 0, 'after').body.length > 0);
  await service.flushPersistence();
  const restored = createTrackerVoiceService(options).get('sequence:cue');
  assert.equal(restored.cueSequence.before[0].delayMs, 17);
  assert.equal(restored.cueSequence.after[0].audioAvailable, true);
});

test('cue sequence rejects excess entries and never treats a path as an audio asset', async () => {
  const service = createTrackerVoiceService();
  assert.throws(() => service.request({ effectId: 'sequence:many', kind: 'cargo', cueSequence: {
    before: Array.from({ length: 6 }, () => ({ id: 'boarding_pax' }))
  } }), error => error.code === 'invalid_cue_sequence');
  service.request({ effectId: 'sequence:path', kind: 'cargo', cueSequence: { before: [{ id: '../../private-file.mp3' }] } });
  const pathCue = await service.wait('sequence:path');
  assert.equal(pathCue.cueSequence.before[0].audioAvailable, false);
  assert.equal(service.getCueAudio('sequence:path', 0, 'before'), null);
});

test('terminal post-sequence cursor survives a playback handoff without becoming a legacy cue', async () => {
  const service = createTrackerVoiceService({ audioCueDirectory: path.join(__dirname, '..', 'audio-cues') });
  service.request({ effectId: 'sequence:terminal', kind: 'cargo', cue: { id: 'cargo_load' } });
  await service.wait('sequence:terminal');
  assert.equal(service.claimPlayback({ effectId: 'sequence:terminal', clientId: 'first', leaseMs: 5000 }).claimed, true);
  service.releasePlayback({ effectId: 'sequence:terminal', clientId: 'first', retryable: true, deviceSwitch: true,
    position: { stage: 'after:done', offset: 0 } });
  const handoff = service.claimPlayback({ effectId: 'sequence:terminal', clientId: 'second', leaseMs: 5000 });
  assert.equal(handoff.claimed, true);
  assert.deepEqual(handoff.job.playback.position, { stage: 'after:done', offset: 0 });
});

test('server next and claim retain a POI cue sequence when only effects are enabled', async () => {
  const audioControl = createAudioControl();
  audioControl.update({ expectedRevision: 0, settings: { paxEnabled: false, effectsEnabled: true } });
  const service = createTrackerVoiceService({ audioControl, provider: 'openai', apiKey: 'test', audioCueDirectory: path.join(__dirname, '..', 'audio-cues'),
    fetchRemote: async () => ({ ok: true, arrayBuffer: async () => Buffer.from('voice') }) });
  service.request({ effectId: 'poi:effects', kind: 'poi', text: 'Befund.', cueSequence: { before: [{ id: 'boarding_pax' }], after: [{ id: 'cargo_load' }] } });
  await service.wait('poi:effects');
  const next = service.getNextPlayback('poi-client', 'pc');
  assert.equal(next.effectId, 'poi:effects');
  assert.equal(service.claimPlayback({ effectId: 'poi:effects', clientId: 'poi-client', deviceId: 'pc' }).claimed, true);
  audioControl.close();
});

test('farewell accepts the App prompt without inventing a fallback and preserves its cue kind', async () => {
  const service = createTrackerVoiceService({
    provider: 'openai',
    apiKey: 'secret',
    audioCueDirectory: path.join(__dirname, '..', 'audio-cues'),
    fetchRemote: async url => {
      assert.match(url, /chat\/completions$/);
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'Danke fuers Mitnehmen.' } }] }) };
    }
  });
  service.request({
    effectId: 'run-cue:farewell',
    kind: 'farewell',
    prompt: 'Verabschiede dich beim Piloten.',
    synthesizeAudio: false,
    cue: { id: 'deboarding_pax', variantSeed: 'farewell-seed', gain: 0.38 }
  });
  const ready = await service.wait('run-cue:farewell');
  assert.equal(ready.kind, 'farewell');
  assert.equal(ready.text, 'Danke fuers Mitnehmen.');
  assert.equal(ready.cue.id, 'deboarding_pax');
  assert.equal(ready.cue.audioAvailable, true);
});

test('cancelled Farewell jobs cannot surface as late playback after the mission-end lock', async () => {
  let releaseProvider;
  const service = createTrackerVoiceService({
    provider: 'openai',
    apiKey: 'secret',
    fetchRemote: async () => {
      await new Promise(resolve => { releaseProvider = resolve; });
      return { ok: true, arrayBuffer: async () => Buffer.from('late-audio') };
    }
  });
  service.request({ effectId: 'run-late:farewell', kind: 'farewell', text: 'Zu spaet.' });
  while (typeof releaseProvider !== 'function') await new Promise(resolve => setImmediate(resolve));
  assert.equal(service.cancel('run-late:farewell', 'farewell_voice_timeout').cancelled, true);
  releaseProvider();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(service.getNextPlayback(), null);
  assert.equal(service.get('run-late:farewell'), null);
});

test('ready audio and completed playback survive a tracker restart without another provider call', async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-voice-cache-'));
  const storageFile = path.join(directory, 'voice.json');
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  let calls = 0;
  const fetchRemote = async () => {
    calls += 1;
    return { ok: true, status: 200, arrayBuffer: async () => Buffer.from('audio') };
  };
  const first = createTrackerVoiceService({ provider: 'openai', apiKey: 'secret', storageFile, fetchRemote });
  first.request({ effectId: 'run-7:boarding', text: 'Hallo.', speaker: { gender: 'female' } });
  await first.wait('run-7:boarding');
  first.claimPlayback({ effectId: 'run-7:boarding', clientId: 'efb-a' });
  first.releasePlayback({ effectId: 'run-7:boarding', clientId: 'efb-a', completed: true });
  assert.equal(calls, 1);

  assert.equal(await first.flushPersistence(), true);
  const second = createTrackerVoiceService({ provider: 'openai', apiKey: 'secret', storageFile, fetchRemote });
  const restored = second.request({ effectId: 'run-7:boarding', text: 'Hallo.', speaker: { gender: 'female' } });
  assert.equal(restored.status, 'ready');
  assert.equal(restored.playback.status, 'completed');
  assert.equal(calls, 1);
  assert.equal(second.getAudio('run-7:boarding').body.toString(), 'audio');
});

test('playback waiter resolves on success and on a best-effort failed local playback', async () => {
  const service = createTrackerVoiceService({
    provider: 'openai',
    apiKey: 'secret',
    fetchRemote: async () => ({ ok: true, arrayBuffer: async () => Buffer.from('audio') })
  });
  service.request({ effectId: 'run-8:boarding', text: 'Hallo.' });
  await service.wait('run-8:boarding');
  service.claimPlayback({ effectId: 'run-8:boarding', clientId: 'efb-a' });
  const waiting = service.waitForPlayback('run-8:boarding', { timeoutMs: 5000 });
  service.releasePlayback({ effectId: 'run-8:boarding', clientId: 'efb-a', completed: false });
  assert.equal((await waiting).status, 'released');
});

test('playback claim waiter distinguishes an available job from an actually listening cockpit', async () => {
  const service = createTrackerVoiceService({
    provider: 'openai',
    apiKey: 'secret',
    fetchRemote: async () => ({ ok: true, arrayBuffer: async () => Buffer.from('audio') })
  });
  service.request({ effectId: 'run-claim:boarding', text: 'Hallo.' });
  await service.wait('run-claim:boarding');
  const waiting = service.waitForPlaybackClaim('run-claim:boarding', { timeoutMs: 5000 });
  service.claimPlayback({ effectId: 'run-claim:boarding', clientId: 'efb-a' });
  const claimed = await waiting;
  assert.equal(claimed.status, 'claimed');
  assert.equal(claimed.claimed, true);
  assert.equal(claimed.job.playback.ownerClientId, 'efb-a');
});

test('a playback failure released before the mission waiter attaches is still observed immediately', async () => {
  const service = createTrackerVoiceService({
    provider: 'openai',
    apiKey: 'secret',
    fetchRemote: async () => ({ ok: true, arrayBuffer: async () => Buffer.from('audio') })
  });
  service.request({ effectId: 'run-release-race:boarding', text: 'Hallo.' });
  await service.wait('run-release-race:boarding');
  service.claimPlayback({ effectId: 'run-release-race:boarding', clientId: 'efb-a' });
  service.releasePlayback({ effectId: 'run-release-race:boarding', clientId: 'efb-a', completed: false });
  const claim = await service.waitForPlaybackClaim('run-release-race:boarding');
  const playback = await service.waitForPlayback('run-release-race:boarding');
  assert.equal(claim.status, 'released');
  assert.equal(claim.claimed, true);
  assert.equal(playback.status, 'released');
});

test('muted boarding still generates and persists the canonical text without a TTS call', async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-voice-text-cache-'));
  const storageFile = path.join(directory, 'voice.json');
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  let calls = 0;
  const fetchRemote = async (url) => {
    calls += 1;
    assert.match(url, /chat\/completions$/);
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'Wir sind bereit.' } }] }) };
  };
  const first = createTrackerVoiceService({ provider: 'openai', apiKey: 'secret', storageFile, fetchRemote });
  first.request({
    effectId: 'run-9:boarding',
    kind: 'boarding',
    prompt: 'Boarding prompt',
    fallbackText: 'Fallback.',
    synthesizeAudio: false
  });
  const ready = await first.wait('run-9:boarding');
  assert.equal(ready.status, 'ready');
  assert.equal(ready.text, 'Wir sind bereit.');
  assert.equal(ready.audioAvailable, false);
  assert.equal(calls, 1);

  assert.equal(await first.flushPersistence(), true);
  const second = createTrackerVoiceService({ provider: 'openai', apiKey: 'secret', storageFile, fetchRemote });
  assert.equal(second.request({
    effectId: 'run-9:boarding',
    kind: 'boarding',
    prompt: 'Boarding prompt',
    fallbackText: 'Fallback.',
    synthesizeAudio: false
  }).text, 'Wir sind bereit.');
  assert.equal(calls, 1);
});

test('failed playback is terminal for automatic selection and cannot starve the next clip', async () => {
  const service = createTrackerVoiceService({ provider: 'openai', apiKey: 'test',
    fetchRemote: async () => ({ ok: true, arrayBuffer: async () => Buffer.from('audio') }) });
  service.request({ effectId: 'first-failed', text: 'Erste Ansage' });
  service.request({ effectId: 'next-ready', text: 'Naechste Ansage' });
  await service.wait('first-failed'); await service.wait('next-ready');
  assert.equal(service.claimPlayback({ effectId: 'first-failed', clientId: 'efb' }).claimed, true);
  service.releasePlayback({ effectId: 'first-failed', clientId: 'efb', completed: false });
  assert.equal(service.getNextPlayback().effectId, 'next-ready');
  assert.equal(service.claimPlayback({ effectId: 'first-failed', clientId: 'efb' }).claimed, false);
});

test('cargo cues need no API key or speech request and keep exclusive playback across restart', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-cargo-cue-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  fs.writeFileSync(path.join(directory, 'cargo-load.mp3'), Buffer.from('test-cue'));
  let networkCalls = 0;
  const options = { audioCueDirectory: directory, storageFile: path.join(directory, 'voice.json'),
    fetchRemote: async () => { networkCalls++; throw new Error('No network expected'); } };
  const service = createTrackerVoiceService(options);
  service.request({ effectId: 'cargo:load:1', kind: 'cargo', cue: { id: 'cargo_load', gain: 0.62, variantSeed: 'fixture' } });
  const ready = await service.wait('cargo:load:1');
  assert.equal(ready.status, 'ready');
  assert.equal(ready.text, '');
  assert.equal(ready.audioAvailable, false);
  assert.equal(ready.cue.audioAvailable, true);
  assert.equal(service.getNextPlayback().effectId, ready.effectId);
  assert.equal(service.claimPlayback({ effectId: ready.effectId, clientId: 'efb' }).claimed, true);
  assert.equal(service.claimPlayback({ effectId: ready.effectId, clientId: 'phone' }).claimed, false);
  assert.equal(await service.flushPersistence(), true);
  const restored = createTrackerVoiceService(options);
  assert.equal(restored.get(ready.effectId).kind, 'cargo');
  assert.equal(networkCalls, 0);
});

test('different devices cannot play different jobs concurrently; late mission-end jobs are rejected', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-voice-order-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  fs.writeFileSync(path.join(directory, 'cargo-load.mp3'), 'cue');
  const service = createTrackerVoiceService({ audioCueDirectory: directory });
  let allowed = true;
  for (const effectId of ['first', 'second']) {
    service.request({ effectId, kind: 'cargo', cue: { id: 'cargo_load' },
      isPlaybackAllowed: () => allowed });
    await service.wait(effectId);
  }
  assert.equal(service.claimPlayback({ effectId: 'first', clientId: 'efb' }).claimed, true);
  assert.equal(service.getNextPlayback(), null);
  assert.equal(service.claimPlayback({ effectId: 'second', clientId: 'phone' }).reason, 'playback_busy');
  service.releasePlayback({ effectId: 'first', clientId: 'efb', completed: true });
  assert.equal(service.getNextPlayback().effectId, 'second');
  allowed = false;
  assert.equal(service.getNextPlayback(), null);
  assert.equal(service.get('second'), null);
});

test('a stalled EFB releases its lease for another device without replaying on the failed client', async () => {
  const service = createTrackerVoiceService({ provider: 'openai', apiKey: 'secret',
    fetchRemote: async () => ({ ok: true, arrayBuffer: async () => Buffer.from('audio') }) });
  service.request({ effectId: 'failover-boarding', text: 'Hallo.' });
  await service.wait('failover-boarding');
  assert.equal(service.claimPlayback({ effectId: 'failover-boarding', clientId: 'efb' }).claimed, true);
  service.releasePlayback({ effectId: 'failover-boarding', clientId: 'efb', completed: false, retryable: true });
  assert.equal(service.getNextPlayback('efb'), null);
  assert.equal(service.claimPlayback({ effectId: 'failover-boarding', clientId: 'efb' }).claimed, false);
  assert.equal(service.getNextPlayback('phone').effectId, 'failover-boarding');
  assert.equal(service.claimPlayback({ effectId: 'failover-boarding', clientId: 'phone' }).claimed, true);
  service.releasePlayback({ effectId: 'failover-boarding', clientId: 'phone', completed: true });
  assert.equal(service.getNextPlayback('efb'), null);
});

test('slow cache I/O never blocks playback completion; concurrent mutations are persisted afterward', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-voice-async-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const storageFile = path.join(directory, 'voice.json');
  let releaseWrite, enteredWrite;
  const writing = new Promise(resolve => { enteredWrite = resolve; });
  const blocked = new Promise(resolve => { releaseWrite = resolve; });
  let writes = 0;
  const io = { ...fs, writeFileSync: () => { throw new Error('synchronous voice write forbidden'); },
    promises: { ...fs.promises, open: async (...args) => {
      const handle = await fs.promises.open(...args);
      return { close: () => handle.close(), writeFile: async data => {
        if (writes++ === 0) { enteredWrite(); await blocked; }
        return handle.writeFile(data);
      } };
    } } };
  const service = createTrackerVoiceService({ provider: 'openai', apiKey: 'test', storageFile, io,
    fetchRemote: async () => ({ ok: true, arrayBuffer: async () => Buffer.alloc(1024 * 1024, 7) }) });
  service.request({ effectId: 'async-audio', text: 'Hallo' });
  await service.wait('async-audio');
  await writing;
  service.claimPlayback({ effectId: 'async-audio', clientId: 'phone' });
  const finished = service.waitForPlayback('async-audio');
  service.releasePlayback({ effectId: 'async-audio', clientId: 'phone', completed: true });
  assert.equal((await finished).completed, true, 'playback finishes while disk write is still blocked');
  assert.equal(writes, 1);
  releaseWrite();
  assert.equal(await service.flushPersistence(), true);
  const restored = createTrackerVoiceService({ storageFile });
  assert.equal(restored.get('async-audio').playback.status, 'completed');
  assert.equal(restored.getAudio('async-audio').body.length, 1024 * 1024);
});

test('failed async cache replacement preserves the previous file and can retry', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-voice-retry-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const storageFile = path.join(directory, 'voice.json');
  const original = '{"schema":"ga.tracker-voice-cache.v1","records":[]}';
  fs.writeFileSync(storageFile, original);
  let fail = true;
  const io = { ...fs, promises: { ...fs.promises, rename: async (...args) => {
    if (fail) { fail = false; throw new Error('disk temporarily unavailable'); }
    return fs.promises.rename(...args);
  } } };
  const service = createTrackerVoiceService({ storageFile, io });
  service.request({ effectId: 'retry-cue', kind: 'cargo', cue: { id: 'cargo_load' } });
  await service.wait('retry-cue');
  assert.equal(await service.flushPersistence(), false);
  assert.equal(fs.readFileSync(storageFile, 'utf8'), original);
  assert.equal(await service.flushPersistence(), true);
  assert.equal(JSON.parse(fs.readFileSync(storageFile, 'utf8')).records[0].effectId, 'retry-cue');
});

test('route story keeps its job kind through request normalization',()=>{
 const {normalizeVoiceRequest}=require('./tracker-voice-service');
 const normalized=normalizeVoiceRequest({effectId:'run:story-1',kind:'route_story',text:'Hallo.',speaker:{taskDomain:'club_utility'}});
 assert.equal(normalized.kind,'route_story');assert.equal(normalized.speaker.taskDomain,'club_utility');
});

test('mapping Survey uses the packaged static clip without a provider', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-static-survey-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  fs.mkdirSync(path.join(directory, 'clips', 'Kore'), { recursive: true });
  fs.writeFileSync(path.join(directory, 'clips', 'Kore', 'scan_survey_area_entered-t01.wav'), 'static-wav');
  fs.writeFileSync(path.join(directory, 'catalog.json'), JSON.stringify({ clips: { scan_survey_area_entered: { takes: [{ voice: 'Kore', path: 'clips/Kore/scan_survey_area_entered-t01.wav', mimeType: 'audio/wav' }] } } }));
  const service = createTrackerVoiceService({ staticSurveyCatalogPath: path.join(directory, 'catalog.json') });
  service.request({ effectId: 'survey:static', kind: 'poi', taskDomain: 'mapping_survey', staticClipKey: 'scan_survey_area_entered', fallbackText: 'Start.', speaker: { gender: 'female' } });
  const ready = await service.wait('survey:static');
  assert.equal(ready.status, 'ready'); assert.equal(ready.model, 'static-survey');
  assert.equal(service.getAudio('survey:static').body.toString(), 'static-wav');
});

test('Survey static audio observes text checkpoint and audio setting', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-static-survey-block-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  fs.mkdirSync(path.join(directory, 'clips', 'Kore'), { recursive: true }); fs.writeFileSync(path.join(directory, 'clips', 'Kore', 'line_complete-t01.wav'), 'static-wav');
  fs.writeFileSync(path.join(directory, 'catalog.json'), JSON.stringify({ clips: { line_complete: { takes: [{ voice: 'Kore', path: 'clips/Kore/line_complete-t01.wav' }] } } }));
  const blocked = createTrackerVoiceService({ staticSurveyCatalogPath: path.join(directory, 'catalog.json') });
  blocked.request({ effectId: 'survey:blocked', kind: 'poi', taskDomain: 'mapping_survey', staticClipKey: 'line_complete', fallbackText: 'Gut.', speaker: { gender: 'female' }, confirmTextReady: () => ({ ok: false, error: 'commit_failed' }) });
  assert.equal((await blocked.wait('survey:blocked')).status, 'text_blocked'); assert.equal(blocked.getAudio('survey:blocked'), null);
  const textOnly = createTrackerVoiceService({ staticSurveyCatalogPath: path.join(directory, 'catalog.json') });
  textOnly.request({ effectId: 'survey:text-only', kind: 'poi', taskDomain: 'mapping_survey', staticClipKey: 'line_complete', fallbackText: 'Gut.', synthesizeAudio: false });
  assert.equal((await textOnly.wait('survey:text-only')).audioAvailable, false);
});

test('invalid static Survey requests cannot select a local path and fall back normally', async () => {
  const service = createTrackerVoiceService({ provider: 'openai', apiKey: 'test', staticSurveyCatalogPath: '/missing/catalog.json', fetchRemote: async () => ({ ok: true, arrayBuffer: async () => Buffer.from('tts') }) });
  service.request({ effectId: 'survey:fallback', kind: 'poi', taskDomain: 'mapping_survey', staticClipKey: 'line_complete', fallbackText: 'Gut.' });
  assert.equal((await service.wait('survey:fallback')).model, 'gpt-4o-mini-tts');
  assert.equal(service.supportsStaticSurvey({ kind: 'poi', taskDomain: 'media_photo', staticClipKey: 'line_complete' }), false);
  assert.equal(service.supportsStaticSurvey({ kind: 'poi', taskDomain: 'mapping_survey', staticClipKey: '../../secret' }), false);
});

test('supported training domains use the packaged Gemini training clip and voice candidate order without a provider', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-static-training-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const speaker = { gender: 'female', name: 'Instructor', roleProfile: 'instructor_calm_precise_v1', taskDomain: 'club_training_basic' };
  const candidates = boardingVoiceCore.voiceCandidates('gemini', speaker);
  const takes = candidates.map((voice, index) => {
    const rel = `clips/${voice}/training_complete-t01.wav`;
    fs.mkdirSync(path.dirname(path.join(directory, rel)), { recursive: true });
    fs.writeFileSync(path.join(directory, rel), `clip-${voice}`);
    return { voice, path: rel, mimeType: 'audio/wav', take: index + 1 };
  });
  fs.writeFileSync(path.join(directory, 'catalog.json'), JSON.stringify({ clips: { training_complete: { takes }, stall_break_detected: { takes } } }));
  const service = createTrackerVoiceService({ staticTrainingCatalogPath: path.join(directory, 'catalog.json') });
  const request = { effectId: 'training:static', kind: 'poi', taskDomain: 'club_training_basic', staticClipKey: 'training_complete', fallbackText: 'Training abgeschlossen.', speaker };
  assert.equal(service.supportsStaticTraining(request), true);
  service.request(request);
  const ready = await service.wait('training:static');
  assert.equal(ready.status, 'ready');
  assert.equal(ready.model, 'static-training');
  assert.equal(ready.voiceName, candidates[0]);
  assert.equal(service.getAudio('training:static').body.toString(), `clip-${candidates[0]}`);
  service.request({ ...request, effectId:'training:stall', staticClipKey:'stall_break_detected' });
  assert.equal((await service.wait('training:stall')).model, 'static-training');
  assert.equal(service.supportsStaticTraining({ ...request, taskDomain: 'mapping_survey' }), false);
  assert.equal(service.supportsStaticTraining({ ...request, staticClipKey: '../secret' }), false);
});

test('POI text checkpoint hooks cannot change the APT voice pipeline', async () => {
  let textCalls = 0;
  const service = createTrackerVoiceService({ provider: 'openai', apiKey: 'test-key', fetchRemote: async () => {
    textCalls++;
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'APT boarding text.' } }] }) };
  } });
  service.request({ effectId: 'apt-text-hook-isolation', kind: 'boarding', prompt: 'Boarding', synthesizeAudio: false,
    resolvedText: 'Unrelated POI recovery text.', confirmTextReady: () => assert.fail('APT must not invoke POI hooks') });
  const job = await service.wait('apt-text-hook-isolation');
  assert.equal(job.status, 'ready');
  assert.equal(job.text, 'APT boarding text.');
  assert.equal(textCalls, 1);
});

for (const outcome of ['committed', 'rejected', 'cancelled']) test(`POI voice waits for asynchronous text checkpoint: ${outcome}`, async () => {
  let confirm, requested = false, audioCalls = 0;
  const service = createTrackerVoiceService({ provider: 'openai', apiKey: 'test-key', fetchRemote: async url => {
    if (url.includes('/audio/')) { audioCalls++; return { ok: true, arrayBuffer: async () => Buffer.from('audio') }; }
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'Der Text bleibt erhalten.' } }] }) };
  } });
  service.request({ effectId: `poi-async-${outcome}`, kind: 'poi', prompt: 'Beschreibe das Ziel.', deferPlayback: true,
    confirmTextReady: () => { requested = true; return new Promise(resolve => { confirm = resolve; }); } });
  while (!requested) await new Promise(resolve => setImmediate(resolve));
  assert.equal(audioCalls, 0, 'audio must wait for durable mission text');
  if (outcome === 'cancelled') service.cancel(`poi-async-${outcome}`, 'mission_end');
  confirm(outcome === 'rejected' ? { ok: false, error: 'storage_failed' } : { ok: true });
  const job = await service.wait(`poi-async-${outcome}`);
  if (outcome === 'cancelled') { assert.equal(job, null); assert.equal(audioCalls, 0); return; }
  assert.equal(job.status, outcome === 'committed' ? 'ready' : outcome === 'rejected' ? 'text_blocked' : 'cancelled');
  assert.equal(audioCalls, outcome === 'committed' ? 1 : 0);
});


test('playback metadata changes never rewrite immutable audio blobs', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-voice-blobs-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const storageFile = path.join(directory, 'voice.json');
  let audioWrites = 0, audioBytes = 0;
  const io = { ...fs, promises: { ...fs.promises, writeFile: async (filename, data, options) => {
    if (filename.endsWith('.audio.tmp')) { audioWrites++; audioBytes += data.length; }
    return fs.promises.writeFile(filename, data, options);
  } } };
  const service = createTrackerVoiceService({ provider: 'openai', apiKey: 'test', storageFile, io,
    fetchRemote: async () => ({ ok: true, arrayBuffer: async () => Buffer.alloc(2 * 1024 * 1024, 7) }) });
  service.request({ effectId: 'blob-audio', text: 'Hallo' }); await service.wait('blob-audio');
  await service.flushPersistence();
  service.claimPlayback({ effectId: 'blob-audio', clientId: 'phone' }); await service.flushPersistence();
  service.releasePlayback({ effectId: 'blob-audio', clientId: 'phone', completed: true }); await service.flushPersistence();
  assert.equal(audioWrites, 1);
  assert.equal(audioBytes, 2 * 1024 * 1024);
  assert.ok(fs.statSync(storageFile).size < 4096);
  assert.equal(JSON.parse(fs.readFileSync(storageFile)).schema, 'ga.tracker-voice-cache.v2');
  const restored = createTrackerVoiceService({ storageFile });
  assert.equal(restored.get('blob-audio').playback.status, 'completed');
  assert.equal(restored.getAudio('blob-audio').body.length, audioBytes);
});

test('legacy inline audio migrates losslessly and corrupt v2 audio does not discard other records', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-voice-migrate-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const storageFile = path.join(directory, 'voice.json');
  fs.writeFileSync(storageFile, JSON.stringify({ schema: 'ga.tracker-voice-cache.v1', records: [
    { effectId: 'legacy-a', audioBase64: Buffer.from('first-audio').toString('base64'), createdAt: Date.now(), playback: { status: 'available' } },
    { effectId: 'legacy-b', audioBase64: Buffer.from('second-audio').toString('base64'), createdAt: Date.now(), playback: { status: 'completed' } }
  ] }));
  const service = createTrackerVoiceService({ storageFile });
  assert.equal(service.getAudio('legacy-a').body.toString(), 'first-audio');
  service.claimPlayback({ effectId: 'legacy-a', clientId: 'phone' });
  service.releasePlayback({ effectId: 'legacy-a', clientId: 'phone', completed: true });
  assert.equal(await service.flushPersistence(), true);
  const index = JSON.parse(fs.readFileSync(storageFile));
  assert.equal(index.schema, 'ga.tracker-voice-cache.v2');
  const migrated = createTrackerVoiceService({ storageFile });
  assert.equal(migrated.getAudio('legacy-b').body.toString(), 'second-audio');
  const hash = index.records.find(record => record.effectId === 'legacy-a').audioHash;
  fs.writeFileSync(path.join(storageFile + '.audio', hash + '.audio'), 'corrupt');
  const recovered = createTrackerVoiceService({ storageFile });
  assert.equal(recovered.get('legacy-a'), null);
  assert.equal(recovered.getAudio('legacy-b').body.toString(), 'second-audio');
});


test('prepared Bush, weather and time jobs preserve their kind across cache restore', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bush-voice-cache-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const options = { storageFile: path.join(directory, 'voices.json'),
    provider: 'openai', apiKey: 'fixture-key', fetchRemote: async () => ({ ok: true, arrayBuffer: async () => Buffer.from('fixture-audio') }) };
  const service = createTrackerVoiceService(options);
  for (const kind of ['bush_story', 'weather_preset', 'time_shift']) {
    service.request({ effectId: 'prepared:' + kind, kind, text: 'Eine Testansage.', deferPlayback: true });
    assert.equal((await service.wait('prepared:' + kind)).kind, kind);
  }
  await service.flushPersistence();
  const restored = createTrackerVoiceService(options);
  for (const kind of ['bush_story', 'weather_preset', 'time_shift']) {
    assert.equal(restored.get('prepared:' + kind).kind, kind);
    assert.equal(restored.get('prepared:' + kind).playback.status, 'deferred');
  }
});

test('generation disabled preserves boarding text without requesting paid speech', async () => {
  const { createAudioControl } = require('./tracker-audio-control-core');
  const audioControl = createAudioControl();
  audioControl.update({ expectedRevision: 0, settings: { paxEnabled: false } });
  const calls = [];
  const service = createTrackerVoiceService({ audioControl, provider: 'openai', apiKey: 'test', fetchRemote: async url => {
    calls.push(url); assert.match(url, /chat\/completions$/);
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'Wir sind bereit.' } }] }) };
  } });
  service.request({ effectId: 'gen-off:boarding', kind: 'boarding', prompt: 'Boarding', fallbackText: 'Bereit.' });
  const ready = await service.wait('gen-off:boarding');
  assert.equal(ready.status, 'ready'); assert.equal(ready.text, 'Wir sind bereit.');
  assert.equal(ready.audioAvailable, false); assert.equal(calls.length, 1);
  assert.equal(audioControl.snapshot().settings.paxEnabled, false);
  assert.equal(audioControl.canPlay('pc', 'direct'), false); audioControl.close();
});

test('queued synthesis checks generation again when the job starts', async () => {
  const { createAudioControl } = require('./tracker-audio-control-core');
  const audioControl = createAudioControl(); let release, calls = 0;
  const service = createTrackerVoiceService({ audioControl, provider: 'openai', apiKey: 'test', maxProviderConcurrency: 1,
    fetchRemote: async () => { calls++; await new Promise(resolve => { release = resolve; }); return { ok: true, arrayBuffer: async () => Buffer.from('audio') }; } });
  service.request({ effectId: 'gen-queue:first', kind: 'boarding', text: 'Erste Stimme.' });
  while (!release) await new Promise(resolve => setImmediate(resolve));
  service.request({ effectId: 'gen-queue:second', kind: 'boarding', text: 'Zweiter Text.' });
  audioControl.update({ expectedRevision: 0, settings: { paxEnabled: false } }); release();
  assert.equal((await service.wait('gen-queue:first')).audioAvailable, true);
  const second = await service.wait('gen-queue:second');
  assert.equal(second.status, 'ready'); assert.equal(second.text, 'Zweiter Text.');
  assert.equal(second.audioAvailable, false); assert.equal(calls, 1); audioControl.close();
});

for (const provider of ['openai', 'gemini']) test(provider + ' fallback sends no new request after generation is disabled', async () => {
  const { createAudioControl } = require('./tracker-audio-control-core');
  const audioControl = createAudioControl(); let calls = 0;
  const service = createTrackerVoiceService({ audioControl, provider, apiKey: 'test', fetchRemote: async () => {
    calls++; audioControl.update({ expectedRevision: 0, settings: { paxEnabled: false } });
    return { ok: false, status: 500 };
  } });
  service.request({ effectId: 'gen-fallback:' + provider, kind: 'boarding', text: 'Text bleibt sichtbar.', ttsHedgeEnabled: false });
  const ready = await service.wait('gen-fallback:' + provider);
  assert.equal(ready.status, 'ready'); assert.equal(ready.audioAvailable, false);
  assert.equal(ready.text, 'Text bleibt sichtbar.'); assert.equal(calls, 1); audioControl.close();
});

test('disabled existing voice flag persists through the existing text-only job format', async () => {
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'ga-voice-disabled-'));
 const storageFile=path.join(directory,'voice.json');
 const audioControl=createAudioControl();
 try {
  audioControl.update({expectedRevision:0,settings:{paxEnabled:false}});
  const options={storageFile,audioControl,provider:'openai',apiKey:'test',fetchRemote:async()=>assert.fail('No TTS request while voice disabled')};
  const service=createTrackerVoiceService(options);
  service.request({effectId:'disabled:cached',kind:'boarding',text:'Text bleibt.'});
  const job=await service.wait('disabled:cached');assert.equal(job.synthesizeAudio,false);
  assert.equal(await service.flushPersistence(),true);
  const restored=createTrackerVoiceService(options).get('disabled:cached');
  assert.equal(restored.status,'ready');assert.equal(restored.synthesizeAudio,false);assert.equal(restored.text,'Text bleibt.');
 } finally {audioControl.close();fs.rmSync(directory,{recursive:true,force:true});}
});

test('environment playback diagnostics identify client, selected device and completion without keys',async()=>{
 const rows=[];
 const service=createTrackerVoiceService({provider:'openai',apiKey:'secret-env-key',
   audioControl:createAudioControl(),log:x=>rows.push(x),
   fetchRemote:async()=>({ok:true,arrayBuffer:async()=>Buffer.from('audio')})});
 service.request({effectId:'env-weather',kind:'weather_preset',text:'Mir ist kalt.',speaker:{name:'Maren',gender:'female'}});
 await service.wait('env-weather');
 assert.equal(service.claimPlayback({effectId:'env-weather',clientId:'pc-audio',deviceId:'pc'}).claimed,true);
 service.releasePlayback({effectId:'env-weather',clientId:'pc-audio',completed:true});
 const diagnostics=rows.filter(x=>x.startsWith('SIM_ENV_VOICE_PLAYBACK')).map(x=>JSON.parse(x.split('data=')[1]));
 assert.equal(diagnostics.length,2);assert.equal(diagnostics[0].selectedDeviceId,'pc');
 assert.equal(diagnostics[0].clientId,'pc-audio');assert.equal(diagnostics[1].deviceId,'pc');
 assert.equal(diagnostics[1].completed,true);assert.ok(!rows.join('\n').includes('secret-env-key'));
});

test('generateText returns plain text for preparation work and stays off without a key', async () => {
  const requests = [];
  const service = createTrackerVoiceService({ provider: 'gemini', apiKey: 'test-key', audioCueDirectory: false,
    fetchRemote: async (url, init) => { requests.push({ url, body: JSON.parse(init.body) });
      return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: ' {"pax_eta":["Noch {eta}."]} ' }] } }] }) }; } });
  const result = await service.generateText({ prompt: 'Tabelle bitte' });
  assert.equal(result.text, '{"pax_eta":["Noch {eta}."]}');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].body.contents[0].parts[0].text, 'Tabelle bitte');
  assert.deepEqual(await service.generateText({ prompt: '' }), { text: '', textModel: '' });
  const off = createTrackerVoiceService({ provider: 'gemini', apiKey: '', audioCueDirectory: false, fetchRemote: async () => { throw new Error('no'); } });
  assert.deepEqual(await off.generateText({ prompt: 'x' }), { text: '', textModel: '' });
});

// Textaktionen und Füllsatz gibt es seit M4 (Umbauplan §26.18) nur noch mit OpenAI.
const openAiSpeech = () => ({ ok: true, status: 200, arrayBuffer: async () => Buffer.from([1, 2]) });
const openAiText = text => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: text } }] }) });

test('intercom Variante B: the action line is never spoken and only permitted actions come back', async () => {
  const spoken = [];
  const service = createTrackerVoiceService({
    provider: 'openai',
    apiKey: 'k',
    fetchRemote: async (url, options) => {
      const body = JSON.parse(options.body);
      if (/audio\/speech/.test(url)) {
        spoken.push(body.input);
        return openAiSpeech();
      }
      return openAiText('Klar, ich schau mit.\n[AKTION: watch_airspace]');
    }
  });
  const early = [];
  service.request({ effectId: 'run-9:free', kind: 'direct', paxMenuRequest: true, paxActions: ['watch_airspace', 'poi_report_found'],
    prompt: 'Frage', speaker: { gender: 'female' }, onTextReady: info => early.push({ ...info, spokenSoFar: spoken.length }) });
  const ready = await service.wait('run-9:free');
  // Text und Aktionen gehen vor der Sprachausgabe an die Mission.
  assert.deepEqual(early, [{ text: 'Klar, ich schau mit.', actions: ['watch_airspace'], spokenSoFar: 0 }]);
  assert.equal(ready.text, 'Klar, ich schau mit.');
  assert.deepEqual(ready.paxActions, ['watch_airspace']);
  assert.ok(spoken.length && spoken.every(text => !/AKTION/.test(text)), spoken.join('|'));

  service.request({ effectId: 'run-9:other', kind: 'direct', paxMenuRequest: true, prompt: 'Frage 2', speaker: { gender: 'female' } });
  const other = await service.wait('run-9:other');
  assert.equal(other.text, 'Klar, ich schau mit.', 'a stray line is removed even without permitted actions');
  assert.equal(other.paxActions, undefined);
});

// Testerbefund 06.12.2026 (v681): eine TTS-Anfrage ohne Antwort hielt einen der zwei Plaetze
// dauerhaft, danach blieb jede Passagierstimme stumm.
const geminiAudioResponse = () => ({ ok: true, status: 200, json: async () => ({
  candidates: [{ content: { parts: [{ inlineData: { data: Buffer.from([1, 2]).toString('base64'), mimeType: 'audio/L16;rate=24000' } }] } }] }) });
test('look_outside (v702): the decision speaks only a fixed filler, stored per voice on the PC; no AI text, no fallback', async () => {
  const calls = [];
  const logs = [];
  const answers = ['Puh, keine Ahnung, ich schau mal.\n[AKTION: look_outside]', '[AKTION: look_outside]'];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-filler-'));
  const options = {
    provider: 'openai', apiKey: 'k', log: line => logs.push(String(line)), random: () => 0,
    storageFile: path.join(dir, 'voice-cache.json'),
    fetchRemote: async (url, options) => {
      calls.push(url);
      if (/audio\/speech/.test(url)) return openAiSpeech();
      return openAiText(answers.shift());
    }
  };
  const service = createTrackerVoiceService(options);
  const fillers = { de: 'Moment, ich schau kurz nach.', en: 'One moment, let me check.' };
  for (const [id, language] of [['run-9:look-de', 'de'], ['run-9:look-en', 'en']]) {
    const early = [];
    const before = calls.length;
    service.request({ effectId: id, kind: 'direct', paxMenuRequest: true, paxActions: ['look_outside'], language,
      prompt: 'Frage', fallbackText: 'Entschuldige, da war ich gerade in Gedanken.', speaker: { gender: 'female' }, onTextReady: info => early.push(info) });
    const ready = await service.wait(id);
    assert.deepEqual(early, [{ text: '', actions: ['look_outside'] }]);
    assert.equal(ready.status, 'ready');
    assert.equal(ready.text, fillers[language], 'only the fixed filler, never the discarded AI text or the fallback');
    assert.equal(ready.decisionOnly, true);
    assert.equal(ready.filler, true);
    assert.equal(ready.audioAvailable, true);
    assert.deepEqual(ready.paxActions, ['look_outside']);
    assert.equal(calls.length - before, 3, `one text call plus the filler TTS and the stored not-understood line (11.12.2026), no translation (${language})`);
  }
  assert.ok(logs.some(line => /VOICE_FILLER(_PREPARED| hit=0) .*lang=de/.test(line)), logs.join('\n'));
  // Dieselbe Stimme spaeter (auch nach Neustart): Fuellsatz vom PC, kein TTS-Abruf.
  const again = createTrackerVoiceService(options);
  answers.push('[AKTION: look_outside]');
  const before = calls.length;
  again.request({ effectId: 'run-10:look-de', kind: 'direct', paxMenuRequest: true, paxActions: ['look_outside'], language: 'de',
    prompt: 'Frage', speaker: { gender: 'female' }, onTextReady: () => {} });
  const cached = await again.wait('run-10:look-de');
  assert.equal(cached.text, fillers.de);
  assert.equal(cached.audioAvailable, true);
  assert.equal(calls.length - before, 1, 'only the text call; the filler came from the PC');
  assert.ok(logs.some(line => /VOICE_FILLER hit=1 .*lang=de/.test(line)), logs.join('\n'));
  // Stimmen aus: weiterhin stumm, ohne Fuellsatz.
  answers.push('[AKTION: look_outside]');
  const mute = createTrackerVoiceService({ ...options, storageFile: path.join(dir, 'mute.json') });
  mute.request({ effectId: 'run-11:look', kind: 'direct', paxMenuRequest: true, paxActions: ['look_outside'], synthesizeAudio: false,
    prompt: 'Frage', speaker: { gender: 'female' }, onTextReady: () => {} });
  const silent = await mute.wait('run-11:look');
  assert.equal(silent.text, '');
  assert.equal(silent.audioAvailable, false);
  fs.rmSync(dir, { recursive: true, force: true });
  assert.ok(logs.some(line => /VOICE_PAX_DECISION effectId=run-9:look-de actions=look_outside discardedChars=\d+ text="Puh/.test(line)), logs.join('\n'));
  assert.ok(logs.some(line => /VOICE_PAX_DECISION effectId=run-9:look-en actions=look_outside discardedChars=0$/.test(line)), logs.join('\n'));
  // Ohne Abnehmer (kein onTextReady) bleibt es eine normale, gesprochene Antwort.
  answers.push('Moment.\n[AKTION: look_outside]');
  service.request({ effectId: 'run-9:look-plain', kind: 'direct', paxMenuRequest: true, paxActions: ['look_outside'], prompt: 'Frage', speaker: { gender: 'female' } });
  const plain = await service.wait('run-9:look-plain');
  assert.equal(plain.text, 'Moment.');
  assert.equal(plain.decisionOnly, undefined);
  assert.equal(plain.audioAvailable, true);
});

const neverAnswers = (options) => new Promise((_resolve, reject) => {
  options?.signal?.addEventListener?.('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
});

test('a silent TTS request times out and frees its slot for the next passenger line', async () => {
  const service = createTrackerVoiceService({
    provider: 'gemini', apiKey: 'k', audioCueDirectory: false, maxProviderConcurrency: 1, ttsAttemptMs: 60,
    fetchRemote: async (_url, options) => JSON.stringify(JSON.parse(options.body).contents).includes('Haenger')
      ? neverAnswers(options) : geminiAudioResponse()
  });
  service.request({ effectId: 'run-h:stuck', text: 'Haenger', speaker: { gender: 'female' } });
  service.request({ effectId: 'run-h:next', text: 'Naechste Zeile', speaker: { gender: 'female' } });
  const stuck = await service.wait('run-h:stuck');
  assert.equal(stuck.status, 'failed');
  assert.equal(stuck.error, 'voice_provider_timeout');
  const next = await service.wait('run-h:next');
  assert.equal(next.status, 'ready');
});

test('hedged Gemini TTS gives up when both models stay silent', async () => {
  const service = createTrackerVoiceService({
    provider: 'gemini', apiKey: 'k', audioCueDirectory: false, ttsAttemptMs: 60,
    fetchRemote: async (_url, options) => neverAnswers(options)
  });
  service.request({ effectId: 'run-h:hedge', text: 'Hallo', speaker: { gender: 'male' },
    ttsModels: ['tts-a', 'tts-b'], ttsHedgeEnabled: true, ttsHedgeDelayMs: 20 });
  const job = await service.wait('run-h:hedge');
  assert.equal(job.status, 'failed');
  assert.equal(job.error, 'voice_provider_timeout');
});

test('the job deadline frees a slot even when the provider ignores the abort signal', async () => {
  const logs = [];
  let calls = 0;
  const service = createTrackerVoiceService({
    provider: 'openai', apiKey: 'k', audioCueDirectory: false, maxProviderConcurrency: 1,
    ttsAttemptMs: 100000, jobSlotMaxMs: 80, log: line => logs.push(line),
    fetchRemote: async () => {
      calls += 1;
      return calls === 1 ? new Promise(() => {}) : { ok: true, status: 200, arrayBuffer: async () => Buffer.from('mp3') };
    }
  });
  service.request({ effectId: 'run-d:stuck', text: 'Eins.' });
  service.request({ effectId: 'run-d:next', text: 'Zwei.' });
  const stuck = await service.wait('run-d:stuck');
  assert.equal(stuck.status, 'failed');
  assert.equal(stuck.error, 'voice_generation_timeout');
  assert.ok(logs.some(line => line.startsWith('VOICE_SLOT_RELEASED effectId=run-d:stuck')), logs.join('\n'));
  assert.equal((await service.wait('run-d:next')).status, 'ready');
});

test('a job cancelled while queued never starts its provider work', async () => {
  let release;
  const urls = [];
  const service = createTrackerVoiceService({
    provider: 'openai', apiKey: 'k', audioCueDirectory: false, maxProviderConcurrency: 1,
    fetchRemote: async (_url, options) => {
      urls.push(JSON.parse(options.body).input);
      if (urls.length === 1) await new Promise(resolve => { release = resolve; });
      return { ok: true, status: 200, arrayBuffer: async () => Buffer.from('mp3') };
    }
  });
  service.request({ effectId: 'run-c:first', text: 'Erste.' });
  service.request({ effectId: 'run-c:late', text: 'Spaete.' });
  await new Promise(resolve => setImmediate(resolve));
  service.cancel('run-c:late', 'boarding_voice_timeout');
  release();
  await service.wait('run-c:first');
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(urls, ['Erste.']);
});

test('Gemini text and TTS answers split into several parts are read completely; a cut answer keeps whole sentences', async () => {
  const logs = [];
  const requests = [];
  const service = createTrackerVoiceService({
    provider: 'gemini',
    apiKey: 'secret',
    log: line => logs.push(line),
    fetchRemote: async (url, options) => {
      requests.push({ url, body: JSON.parse(options.body) });
      if (!url.includes('tts')) {
        return { ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [
          { text: 'nachdenken', thought: true }, { text: 'Schau mal, da vorn ist schon der Platz. ' }, { text: 'Gleich geht es rein in d' }] } }] }) };
      }
      return { ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [
        { inlineData: { data: Buffer.from([1, 2]).toString('base64'), mimeType: 'audio/L16;rate=24000' } },
        { inlineData: { data: Buffer.from([3, 4]).toString('base64'), mimeType: 'audio/L16;rate=24000' } }] } }] }) };
    }
  });
  service.request({ effectId: 'run-7:approach', kind: 'approach', prompt: 'Approach prompt', fallbackText: 'Gleich da.', speaker: { name: 'Mara', gender: 'female' } });
  const ready = await service.wait('run-7:approach');
  assert.equal(ready.status, 'ready');
  assert.equal(ready.text, 'Schau mal, da vorn ist schon der Platz.');
  const wav = service.getAudio('run-7:approach').body;
  assert.deepEqual([...wav.subarray(44)], [1, 2, 3, 4], 'both audio parts are played');
  assert.ok(logs.some(line => /VOICE_TEXT .*finish=MAX_TOKENS trimmedFrom=64/.test(line)), logs.join('\n'));
  assert.ok(logs.some(line => /VOICE_TTS_READY .*parts=2/.test(line)), logs.join('\n'));
});

test('voice log keeps the end of long texts visible', () => {
  const { logText, completeSentences } = require('./tracker-voice-service');
  const text = 'A'.repeat(350) + ' Ende des Satzes.';
  const logged = logText(text);
  assert.ok(logged.length <= 300);
  assert.ok(logged.endsWith('Ende des Satzes.'));
  assert.equal(completeSentences('Erster Satz. Zweiter ohne Ende'), 'Erster Satz.');
  assert.equal(completeSentences('Nur ein halber'), '');
  assert.equal(completeSentences('Fertig!'), 'Fertig!');
});

test('intercom memory per model: Flash-Lite sees the long talk, 3.8 Flash the compact one (User 09.12.2026)', async () => {
  const { createTrackerVoiceService: create } = require('./tracker-voice-service.js');
  const core = require('../mission-pax-intent-core.js');
  const now = Date.now();
  const conversation = Array.from({ length: 8 }, (_, i) => ({ question: `F${i + 1}`, answer: `A${i + 1}`, at: now - 60e3 * (8 - i) }));
  const prompt = `KONTEXT\n${core.situation({}, { now, conversation }, 'enroute')}\nFrage?`;
  const seen = [];
  const service = create({ provider: 'gemini', apiKey: 'test', audioCueDirectory: false, log: () => {}, geminiPlan: 'paid',
    fetchRemote: async (url, init) => { const model = url.match(/models\/([^:]+):/)[1]; seen.push({ model, text: JSON.parse(init.body).contents[0].parts[0].text });
      if (model !== 'gemini-3.8-flash') return { ok: false, status: 503, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'Klar.' }] } }] }) }; } });
  service.request({ effectId: 'mem', kind: 'direct', paxMenuRequest: true, prompt, fallbackText: '-', speaker: { gender: 'female' }, synthesizeAudio: false });
  await service.wait('mem');
  const strong = seen.find(entry => entry.model === 'gemini-3.8-flash');
  const lite = seen.find(entry => /flash-lite/.test(entry.model));
  assert.ok(strong && lite, JSON.stringify(seen.map(entry => entry.model)));
  assert.doesNotMatch(strong.text, /\(frueher\)/);
  assert.match(strong.text, /gefragt: „F1“;.*„F5“\./);
  assert.match(lite.text, /- \(frueher\) Pilot: „F1“ \/ Du: „A1“/);
});

test('nausea stage colours the voice without words; own directions (distress) stay first (User 09.12.2026)', async () => {
  const { createTrackerVoiceService: create } = require('./tracker-voice-service.js');
  const bodies = [];
  const gemini = create({ provider: 'gemini', apiKey: 'k', ttsModels: ['gemini-3.8-flash-tts'], audioCueDirectory: false,
    fetchRemote: async (_url, options) => { bodies.push(JSON.parse(options.body)); return { ok: true, status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { data: Buffer.from([1, 2, 3, 4]).toString('base64'), mimeType: 'audio/L16;codec=pcm;rate=24000' } }] } }] }) }; } });
  gemini.request({ effectId: 'run-4:approach', kind: 'approach', text: 'Ich freu mich aufs Singen.', nauseaStage: 'deutlich', ttsModels: ['gemini-3.8-flash-tts'], speaker: { gender: 'female' } });
  await gemini.wait('run-4:approach');
  assert.match(bodies[0].contents[0].parts[0].speech_metadata.style, /Klinge deutlich angeschlagen.*Worte dürfen fröhlich/);
  gemini.request({ effectId: 'run-4:sick', kind: 'pax_distress', text: 'Tüte!', ttsStyle: 'Eigene Regie.', nauseaStage: 'elend', ttsModels: ['gemini-3.8-flash-tts'], speaker: { gender: 'female' } });
  await gemini.wait('run-4:sick');
  assert.equal(bodies[1].contents[0].parts[0].speech_metadata.style, 'Eigene Regie.');
  gemini.request({ effectId: 'run-4:fine', kind: 'approach', text: 'Schön hier.', ttsModels: ['gemini-3.8-flash-tts'], speaker: { gender: 'female' } });
  await gemini.wait('run-4:fine');
  assert.equal(bodies[2].contents[0].parts[0].speech_metadata, undefined);
  // Wiederholter Auftrag mit inzwischen anderer Stufe: derselbe Inhalt, kein effect_id_conflict, kein neuer Abruf.
  const again = gemini.request({ effectId: 'run-4:approach', kind: 'approach', text: 'Ich freu mich aufs Singen.', nauseaStage: 'leicht', ttsModels: ['gemini-3.8-flash-tts'], speaker: { gender: 'female' } });
  assert.equal(again.status, 'ready');
  assert.equal(bodies.length, 3);
});

test('library voice stays: 3.8 retries once on 429 instead of switching voice, older model only after that', async () => {
  const calls = [];
  const audio = { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: Buffer.from('pcm').toString('base64') } }] } }] };
  let first = true;
  const service = createTrackerVoiceService({
    provider: 'gemini', apiKey: 'k', audioCueDirectory: false,
    fetchRemote: async (url, options) => {
      const voice = JSON.parse(options.body).generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName;
      calls.push(`${url.split('/models/')[1].split(':')[0]}|${voice}`);
      if (first) { first = false; return { ok: false, status: 429, json: async () => ({}) }; }
      return { ok: true, status: 200, json: async () => audio };
    }
  });
  const speaker = { name: 'Mara', role: 'Fotografin', gender: 'female', taskDomain: 'reporter' };
  const library = boardingVoiceCore.libraryVoice(speaker);
  service.request({ effectId: 'run-l:one', text: 'Hallo', speaker, ttsModels: ['gemini-3.8-flash-tts', 'gemini-3.1-flash-tts-preview'],
    ttsHedgeEnabled: true, ttsHedgeDelayMs: 10 });
  const job = await service.wait('run-l:one');
  assert.equal(job.status, 'ready');
  assert.equal(job.voiceName, library);
  assert.deepEqual(calls, [`gemini-3.8-flash-tts|${library}`, `gemini-3.8-flash-tts|${library}`]);
});

test('lookup filler (v702): a slow first TTS never holds the answer; it is stored for the next time', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-filler-slow-'));
  const logs = [];
  let ttsDelay = 200;
  const options = {
    provider: 'openai', apiKey: 'k', log: line => logs.push(String(line)), random: () => 0, fillerFirstWaitMs: 40,
    storageFile: path.join(dir, 'voice-cache.json'),
    fetchRemote: async url => {
      if (/audio\/speech/.test(url)) { await new Promise(resolve => setTimeout(resolve, ttsDelay)); return openAiSpeech(); }
      return openAiText('[AKTION: check_radio]');
    }
  };
  const service = createTrackerVoiceService(options);
  const ask = (svc, id) => { svc.request({ effectId: id, kind: 'direct', paxMenuRequest: true, paxActions: ['check_radio'], language: 'de',
    prompt: 'Frage', speaker: { gender: 'female' }, onTextReady: () => {} }); return svc.wait(id); };
  const first = await ask(service, 'run-1:slow');
  assert.equal(first.filler, undefined, 'no filler when the first TTS is slow');
  assert.equal(first.audioAvailable, false);
  assert.ok(logs.some(line => /VOICE_FILLER hit=0 .*late=1/.test(line)), logs.join('\n'));
  await new Promise(resolve => setTimeout(resolve, 300));
  ttsDelay = 0;
  const second = await ask(createTrackerVoiceService(options), 'run-2:fast');
  assert.equal(second.filler, true);
  assert.ok(logs.some(line => /VOICE_FILLER hit=1 /.test(line)), 'stored in the background for the next time');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('lookup filler (v702): the boarding greeting prepares the first filler of that voice in the background', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-filler-prep-'));
  const logs = [], tts = [];
  const service = createTrackerVoiceService({
    provider: 'openai', apiKey: 'k', log: line => logs.push(String(line)), random: () => 0,
    storageFile: path.join(dir, 'voice-cache.json'),
    fetchRemote: async (url, options) => {
      if (/audio\/speech/.test(url)) { tts.push(JSON.stringify(JSON.parse(options.body).contents)); return openAiSpeech(); }
      return openAiText('[AKTION: check_radio]');
    }
  });
  service.request({ effectId: 'run-1:board', kind: 'boarding', language: 'de', text: 'Hallo, ich bin Mara.', speaker: { gender: 'female' } });
  await service.wait('run-1:board');
  for (let i = 0; i < 20 && !logs.some(line => /VOICE_FILLER_PREPARED/.test(line)); i++) await new Promise(resolve => setTimeout(resolve, 5));
  assert.ok(logs.some(line => /VOICE_FILLER_PREPARED .*lang=de/.test(line)), logs.join('\n'));
  assert.equal(tts.length, 3, 'greeting plus one filler plus the not-understood line (11.12.2026)');
  // Zweite Begruessung derselben Stimme: nichts Neues.
  service.request({ effectId: 'run-2:board', kind: 'boarding', language: 'de', text: 'Hallo nochmal.', speaker: { gender: 'female' } });
  await service.wait('run-2:board');
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(tts.length, 4, 'only the greeting');
  service.request({ effectId: 'run-2:look', kind: 'direct', paxMenuRequest: true, paxActions: ['check_radio'], language: 'de',
    prompt: 'Frage', speaker: { gender: 'female' }, onTextReady: () => {} });
  const look = await service.wait('run-2:look');
  assert.equal(look.filler, true);
  assert.equal(tts.length, 4, 'the first look already finds its filler on the PC');
  fs.rmSync(dir, { recursive: true, force: true });
});

// ---- Reserve mit Gemini (Umbauplan §26.18): ohne Aktionen, ohne Zusage --------------------------------------------
const reserveAsk = async ({ answer, provider = 'gemini', ...request }) => {
  const prompts = [], decisions = [], logs = [];
  const service = createTrackerVoiceService({ provider, apiKey: 'k', log: line => logs.push(String(line)), fetchRemote: async (url, options) => {
    const body = JSON.parse(options.body);
    prompts.push(provider === 'openai' ? body.messages.at(-1).content : body.contents[0].parts[0].text);
    return provider === 'openai' ? openAiText(answer) : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: answer }] } }] }) };
  } });
  service.request({ effectId: 'run-r:1', kind: 'direct', paxMenuRequest: true, synthesizeAudio: false, prompt: 'Frage', fallbackText: 'Sag das bitte gleich noch einmal.',
    speaker: { gender: 'female' }, onTextReady: info => decisions.push(info), ...request });
  return { ready: await service.wait('run-r:1'), prompts, decisions, logs };
};

test('reserve with Gemini: a failed turn or an order from the time of the text actions gets the fixed sentence, no request, no action', async () => {
  const old = { paxActions: ['remember', 'task', 'look_outside', 'watch_airspace'], taskProbe: 'alt' };
  for (const extra of [{ paxTurn: async () => null }, { paxTurn: async () => { throw new Error('offline'); } }, old]) {
    const { ready, prompts, decisions } = await reserveAsk({ ...extra, answer: 'Ist im Standby.\n[AKTION: task]' });
    assert.equal(prompts.length, 0);
    assert.equal(ready.text, 'Sag das bitte gleich noch einmal.');
    assert.equal(ready.paxActions, undefined);
    assert.notEqual(ready.decisionOnly, true);
    assert.ok(decisions.every(info => !info.actions?.length), JSON.stringify(decisions));
  }
  const { RESERVE_ANSWER } = require('../mission-pax-intent-core.js');
  const english = await reserveAsk({ paxTurn: async () => null, language: 'en', fallbackText: RESERVE_ANSWER.de, answer: 'x' });
  assert.deepEqual([english.ready.text, english.prompts.length], [RESERVE_ANSWER.en, 0]);
});

test('plain Gemini answers still ask the model; OpenAI keeps its actions and asks nothing extra', async () => {
  const plain = await reserveAsk({ answer: 'Schöner Flug.' });
  assert.deepEqual([plain.ready.text, plain.prompts.length], ['Schöner Flug.', 1]);
  const openai = await reserveAsk({ provider: 'openai', paxActions: ['remember', 'task'], taskProbe: 'Ist das ein Auftrag?', answer: 'Notiert.\n[AKTION: remember]' });
  assert.equal(openai.prompts.length, 1);
  assert.equal(openai.ready.text, 'Notiert.');
  assert.deepEqual(openai.ready.paxActions, ['remember']);
  const task = await reserveAsk({ provider: 'openai', paxActions: ['remember', 'task'], answer: '[AKTION: task]' });
  assert.deepEqual(task.decisions, [{ text: '', actions: ['task'] }]);
});

test('Gemini prepares only the not-understood line of a voice, no lookup filler', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-filler-gemini-'));
  const logs = [], tts = [];
  const service = createTrackerVoiceService({ provider: 'gemini', apiKey: 'k', log: line => logs.push(String(line)), random: () => 0, storageFile: path.join(dir, 'voice-cache.json'),
    fetchRemote: async (url, options) => { assert.match(url, /tts/); tts.push(options.body); return geminiAudioResponse(); } });
  service.request({ effectId: 'run-1:board', kind: 'boarding', language: 'de', text: 'Hallo, ich bin Mara.', speaker: { gender: 'female' } });
  await service.wait('run-1:board');
  for (let i = 0; i < 40 && !logs.some(line => /VOICE_FILLER_PREPARED/.test(line)); i++) await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(tts.length, 2, 'greeting plus the not-understood line');
  const intent = require('../mission-pax-intent-core.js');
  assert.ok(intent.PAX_FIXED_PHRASES.not_understood.de.some(phrase => tts[1].includes(phrase)), tts[1]);
  assert.ok(!intent.PAX_LOOKUP_FILLERS.de.some(phrase => tts.join('').includes(phrase)));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('pax tasks: a silent task decision plays no "let me check" filler', async () => {
  const calls = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-filler-task-'));
  const service = createTrackerVoiceService({ provider: 'openai', apiKey: 'k', random: () => 0, storageFile: path.join(dir, 'voice-cache.json'),
    fetchRemote: async url => {
      calls.push(url);
      if (/audio\/speech/.test(url)) return openAiSpeech();
      return openAiText('[AKTION: task]');
    } });
  service.request({ effectId: 'run-11:task', kind: 'direct', paxMenuRequest: true, paxActions: ['task'], language: 'de',
    prompt: 'Frage', speaker: { gender: 'female' }, onTextReady: () => {} });
  const ready = await service.wait('run-11:task');
  assert.equal(ready.decisionOnly, true);
  assert.notEqual(ready.filler, true);
  assert.equal(ready.text, '');
  assert.equal(ready.audioAvailable, false, 'nothing is played; the filler may only be prepared in the background for later questions');
});

test('not understood (11.12.2026): a stored fixed line of the pax voice, synthesized once, then from the PC without any AI call', async () => {
  const calls = [], logs = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-phrase-'));
  const options = { provider: 'gemini', apiKey: 'k', random: () => 0, storageFile: path.join(dir, 'voice-cache.json'), log: line => logs.push(String(line)),
    fetchRemote: async url => { calls.push(url); if (/tts/.test(url)) return geminiAudioResponse(); throw new Error('no text call expected'); } };
  const request = id => ({ effectId: id, kind: 'direct', paxMenuRequest: true, language: 'de', prompt: null, fallbackText: 'Entschuldige, das hab ich gerade nicht mitbekommen.',
    storedPhrase: 'not_understood', speaker: { gender: 'female' } });
  let service = createTrackerVoiceService(options);
  service.request(request('run-12:sorry-1'));
  const first = await service.wait('run-12:sorry-1');
  assert.equal(first.status, 'ready');
  assert.equal(first.text, 'Entschuldige, das hab ich gerade nicht mitbekommen.');
  assert.equal(first.audioAvailable, true);
  service = createTrackerVoiceService(options);
  const before = calls.length;
  service.request(request('run-12:sorry-2'));
  const again = await service.wait('run-12:sorry-2');
  assert.equal(again.audioAvailable, true);
  assert.equal(calls.length - before, 0, 'from the PC');
  assert.ok(logs.some(line => /^VOICE_PHRASE set=not_understood hit=1 /.test(line)), logs.join('\n'));
});

test('weather change / time shift voice (field tests 05./11.12.2026): at most four sentences; far too long means the fallback line', () => {
  const { limitEnvironmentText } = require('./tracker-voice-service.js');
  const fallback = 'Hoppla, das Wetter hat sich gerade deutlich verändert.';
  assert.deepEqual(limitEnvironmentText('Mensch, schau mal raus! Eben war es noch diesig. Jetzt sieht man bis zum Nordpol. Wie damals am Meer. Wahnsinn.', fallback),
    { text: 'Mensch, schau mal raus! Eben war es noch diesig. Jetzt sieht man bis zum Nordpol. Wie damals am Meer.', reason: 'sentences' });
  assert.deepEqual(limitEnvironmentText('Huch, jetzt wird es windig.', fallback), { text: 'Huch, jetzt wird es windig.', reason: 'ok' });
  assert.deepEqual(limitEnvironmentText('Wir müssen uns den Standort genau ansehen. '.repeat(40), fallback), { text: fallback, reason: 'too_long' });
  assert.equal(limitEnvironmentText('„Oh!“ Das war schnell. Eins. Zwei. Drei.', fallback).text, '„Oh!“ Das war schnell. Eins. Zwei.');
});

test('intercom TTS (field test 11.12.2026, v706): a silent attempt is retried with the same model, so the library voice stays', async () => {
  const logs = [], models = [];
  let calls = 0;
  const service = createTrackerVoiceService({
    provider: 'gemini', apiKey: 'k', audioCueDirectory: false, ttsAttemptMs: 60, log: line => logs.push(String(line)),
    fetchRemote: async (url, options) => { models.push(/models\/([^:]+):/.exec(url)[1]); calls++; return calls === 1 ? neverAnswers(options) : geminiAudioResponse(); }
  });
  service.request({ effectId: 'run-i:answer', kind: 'direct', paxMenuRequest: true, text: 'Die Kamera ist an Bord.', speaker: { gender: 'male' },
    ttsModels: ['tts-a', 'tts-b'] });
  const job = await service.wait('run-i:answer');
  assert.equal(job.status, 'ready');
  assert.equal(models.length, 2);
  assert.equal(models[1], models[0], 'same model again');
  assert.ok(logs.some(line => line === `VOICE_TTS_ATTEMPT model=${models[0]} status=timeout ms=60 intercom=1`), logs.join('\n'));
});

test('wavDurationMs reads the playing time of a PCM WAV and ignores other audio', () => {
  const { pcmToWav, wavDurationMs } = require('./tracker-voice-service');
  assert.equal(wavDurationMs(pcmToWav(Buffer.alloc(48000))), 1000);
  assert.equal(wavDurationMs(pcmToWav(Buffer.alloc(4800))), 100);
  assert.equal(wavDurationMs(Buffer.from('mp3-audio-without-header-0123456789-0123456789')), 0);
  assert.equal(wavDurationMs(null), 0);
});

test('companion playback counts as finished after the expected WAV time once claimed, even without a completion (Paket F)', async () => {
  const { pcmToWav } = require('./tracker-voice-service');
  const logs = [];
  const service = createTrackerVoiceService({ companionPlaybackGraceMs: 30, log: line => logs.push(String(line)) });
  const controller = new AbortController();
  const body = pcmToWav(Buffer.alloc(4800)); // 100 ms
  let claimedAt = 0;
  const playing = service.playCompanion({ effectId: 'companion:lost-end', body, contentType: 'audio/wav' }, controller.signal);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(service.claimPlayback({ effectId: 'companion:lost-end', clientId: 'efb' }).claimed, true);
  claimedAt = Date.now();
  assert.equal(await playing, true);
  const waited = Date.now() - claimedAt;
  assert.ok(waited >= 100 && waited < 2000, `waited ${waited} ms`);
  assert.ok(logs.some(line => /VOICE_PLAYBACK_END_ASSUMED effectId=companion:lost-end expectedMs=100/.test(line)));
  // Ein unabgeholter Beitrag wird nicht vorzeitig als gespielt gewertet.
  const waiting = service.playCompanion({ effectId: 'companion:unclaimed', body, contentType: 'audio/wav' }, controller.signal);
  const early = await Promise.race([waiting, new Promise(resolve => setTimeout(() => resolve('open'), 300))]);
  assert.equal(early, 'open');
  controller.abort();
  assert.equal(await waiting, false);
});

test('companion playback proves its audible start only from a reported end, never from an assumed one (plan §23.12)', async () => {
  const { pcmToWav } = require('./tracker-voice-service');
  const body = pcmToWav(Buffer.alloc(4800)); // 100 ms
  for (const reported of [true, false]) {
    const service = createTrackerVoiceService({ companionPlaybackGraceMs: 30 });
    const effectId = 'companion:heard-' + reported, starts = [];
    const playing = service.playCompanion({ effectId, body, contentType: 'audio/wav' }, new AbortController().signal, null, at => starts.push(at));
    const claim = { effectId, clientId: 'desktop' };
    assert.equal(service.claimPlayback(claim).claimed, true);
    const claimedAt = Date.now();
    await new Promise(resolve => setTimeout(resolve, 105));
    if (reported) service.releasePlayback({ ...claim, completed: true });
    assert.equal(await playing, true);
    assert.equal(starts.length, reported ? 1 : 0);
    if (reported) assert.ok(starts[0] >= claimedAt && starts[0] <= Date.now() - 100, `${starts[0] - claimedAt} ms after the claim`);
  }
});
