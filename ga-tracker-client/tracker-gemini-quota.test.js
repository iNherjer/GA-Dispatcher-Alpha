'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { createGeminiQuota } = require('./tracker-gemini-quota.js');
const { createTrackerVoiceService, pcmToWav } = require('./tracker-voice-service.js');
const { streamSpeech } = require('./tracker-companion-speech-stream.js');
const url = model => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
const limited = (quotaId, retryDelay) => ({ ok: false, status: 429, text: async () => JSON.stringify({ error: { details: [
  ...(quotaId ? [{ violations: [{ quotaId, quotaValue: '20' }] }] : []), ...(retryDelay ? [{ retryDelay }] : [])] } }) });
const DAY = 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', MINUTE = 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier';
const text = value => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: value }] } }] }) });
const tick = () => new Promise(resolve => setTimeout(resolve, 20));

test('a named limit holds the model, an unnamed one does not, and the day hold probes again', async () => {
  let time = 1e6, reply = limited(DAY, '34s'), sent = 0;
  const lines = [], quota = createGeminiQuota({ now: () => time, log: line => lines.push(line) });
  const get = quota.wrap(async () => { sent++; return reply; });
  assert.equal((await get(url('a'))).status, 429);
  assert.equal((await get(url('a'))).quotaHeld, true);
  assert.equal(sent, 1);
  assert.equal(quota.failure(['a']), 'day');
  assert.match(lines[0], /^GEMINI_LIMIT model=a kind=day quota=GenerateRequestsPerDay\S+ value=20 holdS=600$/);
  time += 601000; reply = text('ok');
  assert.equal((await get(url('a'))).status, 200);
  assert.equal(quota.failure(['a']), '');
  reply = limited(MINUTE, '34s');
  await get(url('b')); time += 33000; await get(url('b')); assert.equal(sent, 3);
  assert.equal(quota.failure(['b']), 'short');
  time += 2000; await get(url('b')); assert.equal(sent, 4);
  reply = limited('');
  await get(url('c')); await get(url('c')); assert.equal(sent, 6);
  assert.equal(quota.failure(['c']), 'short');
});

test('"used up for today" only when the free daily limit is all there is', async () => {
  const replies = { day: limited(DAY), minute: limited(MINUTE), paid: limited('GenerateRequestsPerDayPerProjectPerModel'), gone: { ok: false, status: 404 }, down: { ok: false, status: 503 }, fine: text('x') };
  const quota = createGeminiQuota(), get = quota.wrap(async target => replies[/models\/(\w+)/.exec(target)[1]]);
  for (const name of Object.keys(replies)) await get(url(name));
  assert.equal(quota.failure(['day', 'gone']), 'day');
  assert.equal(quota.failure(['day', 'minute']), 'short');
  assert.equal(quota.failure(['day', 'down']), 'short');
  assert.equal(quota.failure(['paid']), 'short');
  assert.equal(quota.failure(['day', 'fine']), '');
  assert.equal(quota.failure(['down']), '');
  assert.equal(quota.failure([]), '');
});

test('counts calls per mission run without contents; other addresses pass through', async () => {
  const lines = [], quota = createGeminiQuota({ log: line => lines.push(line) });
  const get = quota.wrap(async () => text('x'));
  quota.setScope('run-1'); await get(url('m')); await get(url('m')); await get('https://example.org/');
  quota.setScope('run-1'); assert.equal(lines.length, 0);
  quota.setScope('');
  assert.deepEqual(lines, ['GEMINI_CALLS scope=mission reason=scope_change minutes=0 sent=2 limited=0 held=0 m=2']);
});

function voice(respond, extra = {}) {
  const calls = [], lines = [];
  const service = createTrackerVoiceService({ provider: 'gemini', apiKey: 'k', streamSpeech, log: line => lines.push(line), ...extra,
    fetchRemote: async target => { const model = /models\/([^:]+)/.exec(target)[1]; calls.push(model); return respond(model); } });
  const ask = (effectId, more = {}) => { service.request({ effectId, kind: 'direct', paxMenuRequest: true, speaker: { name: 'Lena', gender: 'female', age: 34 },
    prompt: 'Frage', fallbackText: 'Moment.', streamAudio: true, ...more }); return service.wait(effectId); };
  return { service, calls, lines, ask };
}
const pending = service => service.getNextPlayback('pc');
const clip = name => fs.readFileSync(path.join(__dirname, '../audio-pax/gemini-quota-v1', name + '.wav'));

test('pilot question with the voice quota used up: one call per voice model and the fixed notice as its own audio', async () => {
  const { service, calls, lines, ask } = voice(model => (/tts/.test(model) ? limited(DAY) : text('Alles gut.')));
  assert.equal((await ask('q1')).status, 'failed');
  assert.deepEqual(calls.filter(model => /tts/.test(model)), ['gemini-3.8-flash-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts']);
  const next = pending(service);
  assert.match(next.effectId, /^companion:quota-/);
  assert.deepEqual(service.getAudio(next.effectId).body, clip('quota-day-de'));
  assert.equal((await ask('q2')).status, 'failed');
  assert.equal(calls.filter(model => /tts/.test(model)).length, 3);
  assert.equal(lines.filter(line => line.startsWith('GEMINI_QUOTA_NOTICE kind')).length, 1);
  service.cancel(next.effectId);
});

test('English mission hears the English notice; a server error stays without one', async () => {
  const english = voice(model => (/tts/.test(model) ? limited(MINUTE, '20s') : text('Fine.')));
  await english.ask('e1', { language: 'en' });
  const next = pending(english.service);
  assert.deepEqual(english.service.getAudio(next.effectId).body, clip('quota-short-en'));
  english.service.cancel(next.effectId);
  const down = voice(model => (/tts/.test(model) ? { ok: false, status: 400 } : text('Gut.')));
  assert.equal((await down.ask('d1')).status, 'failed');
  assert.equal(pending(down.service), null);
});

test('answer models at the limit: the notice replaces the reserve once, afterwards the reserve speaks again', async () => {
  const wav = pcmToWav(Buffer.alloc(48000), 24000).toString('base64');
  const { service, ask } = voice(model => (/tts/.test(model)
    ? { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: wav } }] } }] }) } : limited(DAY)));
  const paxTurn = async ({ fetchRemote }) => { for (const model of ['gemini-3.5-flash-lite', 'gemini-3-flash-preview']) await fetchRemote(url(model)); return null; };
  assert.equal((await ask('t1', { paxTurn })).status, 'failed');
  const next = pending(service);
  assert.match(next.effectId, /^companion:quota-/);
  service.cancel(next.effectId);
  assert.equal((await ask('t2', { paxTurn })).status, 'ready');
});

test('recognition at the limit tells the desktop the reason and the pax does not add "not understood"', async () => {
  const { service } = voice(() => limited(DAY));
  const heard = await service.transcribe({ audio: pcmToWav(Buffer.alloc(32000), 16000), language: 'de' });
  assert.deepEqual(heard, { ok: false, error: 'transcription_failed', text: '', sttReason: 'busy', quota: 'day', quotaSpoken: true });
  await tick();
  assert.match(pending(service).effectId, /^companion:quota-/);
  service.cancel(pending(service)?.effectId || 'x');
  const intents = [], loud = Buffer.alloc(44 + 32000); pcmToWav(Buffer.from(Int16Array.from({ length: 16000 }, (_, i) => 8000 * Math.sin(i / 5)).buffer), 16000).copy(loud);
  const run = spoken => require('./tracker-pax-speech').createPaxSpeech({ voiceService: { transcribe: async () => ({ ...heard, quotaSpoken: spoken }) },
    getActiveRun: () => ({ missionId: 'm', runId: 'r', revision: 1 }), getExecutionView: () => ({ paxFreeQuestion: true }), submitIntent: async request => { intents.push(request.intent); return { ok: true }; } }).handle(loud);
  assert.equal((await run(true)).quota, 'day'); await tick();
  assert.deepEqual(intents, []);
  await run(false); await tick();
  assert.deepEqual(intents, ['pax_not_understood']);
});

test('free flight shares guard and notice with the main service', async () => {
  const { service, calls } = voice(() => limited(DAY));
  for (const model of ['gemini-3.8-flash-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts', 'gemini-3.8-flash-tts']) await service.geminiFetch(url(model));
  assert.equal(calls.length, 3);
  assert.deepEqual(service.quotaNotice({ part: 'speech' }), { reason: 'day', played: true });
  assert.deepEqual(service.quotaNotice({ part: 'text' }), { reason: '', played: false });
  service.cancel(pending(service).effectId);
});
