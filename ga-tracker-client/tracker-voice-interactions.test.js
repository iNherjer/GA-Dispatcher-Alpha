'use strict';
// Umbauplan §26.15: Antworten und kurze Reaktionen nehmen Marens Textmodelle; die übrigen Ansagen behalten ihres.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createTrackerVoiceService } = require('./tracker-voice-service.js');
const { createGeminiModelRouter, textPurpose, LEAD_ATTEMPT_MS, LEAD_RESERVE_ATTEMPT_MS, LEAD_TOTAL_MS } = require('./tracker-gemini-model-router.js');
const { MODELS } = require('./tracker-companion-turn.js');

const LITE = 'gemini-3.5-flash-lite', PREVIEW = 'gemini-3-flash-preview', STRONG = 'gemini-3.8-flash', THIRD = 'gemini-3.6-flash';
const ANSWERS = [['menu question', { kind: 'pax_query', paxMenuRequest: true }], ['POI answer', { kind: 'poi', paxMenuRequest: true }]];
const REACTIONS = ['comfort', 'wrong_start', 'off_destination', 'landing_roll', 'cargo_event', 'premature_taxi', 'weather_preset', 'time_shift', 'pax_distress'];
const UNCHANGED = ['boarding', 'farewell', 'approach', 'route_story', 'bush_story', 'poi', 'cargo_distress', 'private_return_departure'];

/** answer(model) → Text, HTTP-Status oder 'hang'. */
function setup({ plan = 'paid', answer = () => 'Alles gut hier.', provider = 'gemini', limits = {} } = {}) {
  const calls = [], logs = [], log = line => logs.push(line);
  const modelRouter = createGeminiModelRouter({ plan, log, ...limits });
  const service = createTrackerVoiceService({ provider, apiKey: 'k', audioCueDirectory: false, log, modelRouter,
    fetchRemote: async (url, init) => {
      const model = url.match(/models\/([^:]+):/)?.[1] || '', result = answer(model);
      calls.push({ model, config: JSON.parse(init.body).generationConfig });
      if (result === 'hang') return new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
      if (typeof result === 'number') return { ok: false, status: result, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: result }] }, finishReason: 'STOP' }] }) };
    } });
  let count = 0;
  const say = async (extra = {}) => { const effectId = `m7-${++count}`;
    service.request({ effectId, prompt: 'Sag etwas.', fallbackText: 'Ersatz.', synthesizeAudio: false, speaker: { gender: 'female' }, ...extra }); return service.wait(effectId); };
  return { service, say, calls, logs, modelRouter, models: () => calls.map(call => call.model) };
}

test('the lead models are the ones of the free-flight companion', () => {
  assert.deepEqual(MODELS.map(entry => entry.model || entry), [LITE, PREVIEW]);
});

for (const plan of ['paid', 'paid_lite', 'free']) {
  for (const [name, extra] of [...ANSWERS, ...REACTIONS.map(kind => [kind, { kind }])]) test(`${plan} ${name}: Flash-Lite first, then 3 Flash Preview with minimal thinking, then the models of the order`, async () => {
    const first = setup({ plan });
    assert.equal((await first.say(extra)).textModel, LITE);
    assert.deepEqual(first.calls, [{ model: LITE, config: { response_mime_type: 'text/plain' } }]);
    const h = setup({ plan, answer: model => [LITE, PREVIEW].includes(model) ? 503 : 'Reserve spricht.' }), job = await h.say(extra);
    const reserve = extra.paxMenuRequest ? STRONG : THIRD;
    assert.equal(job.text, 'Reserve spricht.');
    assert.deepEqual(h.models(), [LITE, PREVIEW, reserve]);
    assert.deepEqual(h.calls[1].config.thinkingConfig, { thinkingLevel: 'minimal' });
    assert.deepEqual(h.calls[2].config.thinkingConfig, reserve === STRONG ? { thinkingLevel: 'low' } : undefined);
  });
  for (const kind of UNCHANGED) test(`${plan} ${kind}: keeps its text model, setting and limit`, async () => {
    const h = setup({ plan }), purpose = textPurpose({ kind });
    assert.equal((await h.say({ kind })).textModel, PREVIEW);
    assert.deepEqual(h.calls, [{ model: PREVIEW, config: { response_mime_type: 'text/plain' } }]);
    assert.equal(purpose, 'other'); assert.equal(h.modelRouter.attemptTimeoutMs(purpose, PREVIEW), 25000); assert.equal(h.modelRouter.totalTimeoutMs(purpose), 0);
  });
}

test('limits: 6 s for each of the companion models, 10 s for the third one, all inside 22 s', () => {
  const router = createGeminiModelRouter();
  for (const purpose of ['answer', 'reaction']) {
    assert.deepEqual([LITE, PREVIEW, STRONG, THIRD].map(model => router.attemptTimeoutMs(purpose, model)), [6000, 6000, 10000, 10000]);
    assert.equal(router.totalTimeoutMs(purpose), 22000);
  }
  assert.ok(2 * LEAD_ATTEMPT_MS + LEAD_RESERVE_ATTEMPT_MS <= LEAD_TOTAL_MS, 'the third model still gets its full time');
  assert.equal(router.attemptTimeoutMs('pax'), 10000, 'prepared menu answers and the old free-flight path keep their limit');
});

test('a hanging Flash-Lite costs one limit once, the reserve speaks and later reactions skip it', async () => {
  const h = setup({ limits: { leadAttemptMs: 30, leadReserveMs: 30 }, answer: model => model === LITE ? 'hang' : 'Reserve.' });
  assert.equal((await h.say({ kind: 'comfort' })).textModel, PREVIEW);
  assert.equal((await h.say({ kind: 'pax_query', paxMenuRequest: true })).textModel, PREVIEW);
  assert.deepEqual(h.models(), [LITE, PREVIEW, PREVIEW]);
  assert.match(h.logs.join('\n'), /VOICE_REACTION_TEXT model=gemini-3\.5-flash-lite status=timeout ms=\d+\n.*VOICE_MODEL_FALLBACK model=gemini-3\.5-flash-lite reason=timeout/);
  assert.match(h.logs.join('\n'), /PAX_TEXT model=gemini-3-flash-preview status=200/);
});

test('all models hang: the total limit ends the wait and the fixed text is used', async () => {
  const h = setup({ limits: { leadAttemptMs: 40, leadReserveMs: 40, leadTotalMs: 60 }, answer: () => 'hang' });
  assert.equal((await h.say({ kind: 'comfort' })).text, 'Ersatz.');
  assert.deepEqual(h.models(), [LITE, PREVIEW]);
});

test('fixed text needs no text model, and prepared menu answers keep the plan order', async () => {
  const h = setup();
  assert.equal((await h.say({ kind: 'comfort', prompt: '', text: 'Fester Satz.' })).text, 'Fester Satz.');
  assert.deepEqual(h.models(), []);
  assert.equal((await h.service.generateText({ prompt: 'Tabelle' })).textModel, STRONG);
  assert.equal((await setup({ plan: 'free' }).service.generateText({ prompt: 'Tabelle' })).textModel, LITE);
});

test('queue: preparations on stock wait behind whatever is to be spoken now; a requested one moves up', async () => {
  const order = [], open = [];
  const service = createTrackerVoiceService({ provider: 'gemini', apiKey: 'k', audioCueDirectory: false, maxProviderConcurrency: 1,
    fetchRemote: async (_url, init) => { order.push(['running', 'now-1', 'now-2', 'stock-1', 'stock-2'].find(text => init.body.includes(text))); await new Promise(resolve => open.push(resolve)); return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { data: 'AAA=', mimeType: 'audio/L16;rate=24000' } }] } }] }) }; } });
  const ask = (text, extra) => service.request({ effectId: text, text, ...extra }), stock = { deferPlayback: true, prewarm: true };
  ask('running'); ask('stock-1', stock); ask('stock-2', stock); ask('now-1'); service.activatePlayback('stock-2'); ask('now-2');
  for (let i = 0; i < 5; i++) { for (let n = 0; n < 200 && open.length <= i; n++) await new Promise(resolve => setImmediate(resolve)); open[i](); }
  await service.wait('stock-1');
  assert.deepEqual(order, ['running', 'now-1', 'stock-2', 'now-2', 'stock-1']);
});
