const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createPaxTalkCapture, levelAudio, PREROLL_MS } = require('../ui/pax-talk-capture.js');

const block = (value, length = 4800) => new Float32Array(length).fill(value);

// Ein Mikrofon mit Audiouhr: Wert = laufende Nummer, damit jeder Ton in der Aufnahme wiederzufinden ist.
const RATE = 48000, BLOCK = 2048, BLOCK_MS = BLOCK * 1000 / RATE;
function rig() {
  const h = { clock: 0, ready: [], waiting: [], frame: 0, stalled: false };
  h.capture = createPaxTalkCapture({ now: () => h.clock, onReady: info => h.ready.push(info) });
  h.flush = () => { for (const b of h.waiting.splice(0)) h.capture.feed(b.data, RATE, b.at, b.frame); };
  h.run = until => {
    while ((h.frame + BLOCK) * 1000 / RATE <= until) {
      const first = h.frame; h.frame += BLOCK;
      h.waiting.push({ data: Float32Array.from({ length: BLOCK }, (_, i) => (first + i + 1) / 8388608), frame: first, at: h.frame * 1000 / RATE });
      if (!h.stalled) { h.clock = h.waiting[0].at; h.flush(); }
    }
    h.clock = until;
  };
  return h;
}
const span = shot => [Math.round((shot.input[0] * 8388608 - 1) * 1000 / RATE), Math.round(shot.input.at(-1) * 8388608 * 1000 / RATE)];
const unbroken = shot => shot.input.every((v, i) => i === 0 || Math.round((v - shot.input[i - 1]) * 8388608) === 1);

test('the hiss waits for the first real microphone sound and the wait is measured (07.12.2026)', async () => {
  let clock = 1000; const ready = [];
  const capture = createPaxTalkCapture({ now: () => clock, onReady: info => ready.push(info) });
  capture.start(false);
  assert.equal(capture.ready, false, 'cold microphone: not ready on the key press');
  clock += 850;
  capture.feed(block(0.1), 48000);
  assert.deepEqual(ready, [{ micWaitMs: 850, cold: true }]);
  assert.equal(capture.ready, true);
  clock += 100;
  capture.feed(block(0.2), 48000);
  const shot = await capture.stop();
  assert.deepEqual({ ready: shot.ready, frames: shot.frames, heldMs: shot.heldMs, micWaitMs: shot.micWaitMs, cold: shot.cold },
    { ready: true, frames: 9600, heldMs: 950, micWaitMs: 850, cold: true });
  assert.equal(shot.input[0], block(0.1)[0]);
});

test('an open microphone keeps a 300 ms lead-in and the last block is awaited', async () => {
  const h = rig();
  h.run(5000);
  assert.equal(h.capture.start(true), 4700);
  h.run(6010);
  const stopped = h.capture.stop();
  h.run(6100);
  const shot = await stopped;
  assert.equal(PREROLL_MS, 300);
  assert.deepEqual(span(shot), [4700, 6010], 'exactly lead-in to release, on the audio clock');
  assert.ok(unbroken(shot));
  assert.deepEqual({ held: shot.heldMs, at: shot.capturedAt, cold: shot.cold }, { held: 1010, at: 4700, cold: false });
  assert.deepEqual(shot.quality, { repeatMs: 0, missingMs: 0, clockMs: 0, stallMs: 0 });
});

test('press and release inside a stall still cut the right piece, and the stall is measured (plan §23.12)', async () => {
  const h = rig();
  h.run(5000); h.stalled = true; h.run(5700);
  h.capture.start(true, 5100);                 // beides kommt erst nach dem Haenger an
  const stopped = h.capture.stop(5600);
  h.stalled = false; h.flush();
  const shot = await stopped;
  assert.deepEqual(span(shot), [4800, 5600]);
  assert.ok(unbroken(shot));
  assert.equal(shot.heldMs, 500);
  assert.ok(Math.abs(shot.micWaitMs) <= BLOCK_MS + 1, 'waiting for the microphone is not the stall');
  assert.ok(shot.quality.stallMs > 600 && shot.quality.stallMs <= 700, String(shot.quality.stallMs));
  assert.equal(shot.quality.repeatMs + shot.quality.missingMs, 0);
});

test('two quick recordings share no sound, even when all blocks arrive after the second press', async () => {
  const h = rig();
  h.run(3000); h.capture.start(true); h.run(3500); h.stalled = true; h.run(4400);
  const first = h.capture.stop(3600);
  h.capture.start(true, 3700);
  const second = h.capture.stop(4300);
  h.stalled = false; h.flush();
  assert.deepEqual(span(await first), [2700, 3600]);
  assert.deepEqual(span(await second), [3600, 4300], 'the lead-in stops where the previous recording ended');
});

test('missing and repeated sound are counted per recording; the length limit uses sound, not arrival', async () => {
  const h = rig(), noise = n => Float32Array.from({ length: BLOCK }, (_, i) => Math.sin(n * 7919 + i * 1.37) * 0.3);
  const again = noise(3);
  h.capture.start(false, 0);
  [noise(1), again, noise(4), again].forEach((data, i) => { const frame = (i + (i > 2 ? 1 : 0)) * BLOCK; h.clock = (frame + BLOCK) * 1000 / RATE; h.capture.feed(data, RATE, h.clock, frame); });
  assert.equal(h.capture.limit(1000), null);
  assert.equal(h.capture.limit(100), 100);
  const { quality } = await h.capture.stop();
  assert.deepEqual({ repeatMs: quality.repeatMs, missingMs: quality.missingMs }, { repeatMs: 43, missingMs: 43 });
});

test('released before the microphone delivered anything: no recording, and a cold start uses no old lead-in', async () => {
  const capture = createPaxTalkCapture({ now: () => 0 });
  capture.feed(block(0.3), 48000);
  capture.start(false);
  const shot = await capture.stop();
  assert.equal(shot.ready, false);
  assert.equal(shot.frames, 0);
});

test('a microphone that stops delivering never leaves a recording hanging', async () => {
  const h = rig();
  h.run(1000); h.capture.start(true); h.run(1500);
  const late = h.capture.stop(1600);           // der Block bis 1600 kommt nie
  assert.ok((await late).frames > 0);
  h.capture.start(true, 1700);
  const closed = h.capture.stop(2500);
  h.capture.reset();
  assert.equal((await closed).ready, false);
});

test('worklet: numbered blocks, clock at the block end, a jump of the audio clock stays visible', () => {
  const sent = [], scope = { currentFrame: 0, Float32Array, Date: { now: () => 1000 + scope.currentFrame },
    AudioWorkletProcessor: class { constructor() { this.port = { postMessage: message => sent.push(message) }; } }, registerProcessor: (name, type) => { scope.name = name; scope.type = type; } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/pax-talk-worklet.js'), 'utf8'), scope);
  assert.equal(scope.name, 'pax-talk-recorder');
  const recorder = new scope.type();
  const step = connected => { recorder.process(connected ? [[new Float32Array(128).fill(scope.currentFrame + 1)]] : [[]]); scope.currentFrame += 128; };
  for (let i = 0; i < 16; i++) step(true);
  assert.deepEqual([sent[0].frame, sent[0].data.length, sent[0].data[0], sent[0].data[2047], sent[0].at], [0, 2048, 1, 1921, 2920]);
  step(true); scope.currentFrame += 1280; step(false);
  assert.deepEqual([sent[1].frame, sent[1].data.length], [2048, 128], 'the piece before the jump is sent on its own');
  for (let i = 0; i < 15; i++) step(true);
  assert.deepEqual([sent[2].frame, sent[2].data[0]], [3456, 0], 'no input counts as silence');
});

const tone = (peak, length = 4800) => Float32Array.from({ length }, (_, i) => peak * Math.sin(i / 7));

test('automatic level lifts quiet recordings and tames loud ones to about -3 dBFS (07.12.2026)', () => {
  const quiet = levelAudio(tone(0.1), {});           // -20 dB wie die erste Frage nach dem Start
  assert.deepEqual({ gainDb: quiet.gainDb, rawPeakDb: quiet.rawPeakDb, peakDb: quiet.peakDb, verdict: quiet.verdict }, { gainDb: 17, rawPeakDb: -20, peakDb: -3, verdict: 'ok' });
  const loud = levelAudio(tone(0.99), {});
  assert.equal(loud.verdict, 'clipped', 'already at the limit at the microphone');
  assert.equal(loud.peakDb, -3);
  const whisper = levelAudio(tone(0.001), {});
  assert.equal(whisper.gainDb, 26, 'never more than +26 dB');
  assert.equal(whisper.verdict, 'quiet');
});

test('manual gain is fixed, peaks are limited softly and the test tells too loud from good', () => {
  const ok = levelAudio(tone(0.1), { mode: 'manual', gainDb: 10 });
  assert.deepEqual({ gainDb: ok.gainDb, peakDb: ok.peakDb, verdict: ok.verdict }, { gainDb: 10, peakDb: -10, verdict: 'ok' });
  const hot = levelAudio(tone(0.5), { mode: 'manual', gainDb: 24 });
  assert.equal(hot.verdict, 'loud');
  assert.ok(hot.output.every(value => Math.abs(value) <= 1), 'never beyond full scale');
  assert.equal(levelAudio(tone(0.1), { mode: 'manual', gainDb: 99 }).gainDb, 24);
});

test('a dead microphone delivering only zeros never plays the hiss and is reported as silent (Desktop 1.7.15)', async () => {
  let clock = 0; const ready = [];
  const capture = createPaxTalkCapture({ now: () => clock, onReady: info => ready.push(info) });
  capture.start(true);
  for (let i = 0; i < 20; i++) { clock += 100; capture.feed(block(0), 48000); }
  assert.equal(capture.ready, false);
  const shot = await capture.stop();
  assert.deepEqual(ready, [], 'no hiss for digital silence');
  assert.equal(shot.ready, false);
  assert.ok(shot.frames > 0, 'blocks arrived: the stream runs but is dead');
  // Ein Block mit Grundrauschen genuegt.
  capture.start(true);
  clock += 100; capture.feed(block(0), 48000); clock += 100; capture.feed(block(0.0004), 48000);
  assert.equal(capture.ready, true);
});

test('the reported start is the lead-in before the press, and the press itself on a cold microphone', () => {
  const capture = createPaxTalkCapture({ now: () => 4000 });
  assert.equal(capture.start(true), 3700);
  capture.reset(true);
  assert.equal(capture.start(false), 4000);
});

test('a press right after the length limit keeps a whole-millisecond capture time', async () => {
  const start = 1700000000000, rate = 44100, talk = createPaxTalkCapture({ now: () => start });
  talk.start(false, start);
  let frame = 0, end = null;
  while (end === null) { talk.feed(new Float32Array(2048).fill(0.1), rate, start + 7 + Math.floor((frame + 2048) * 1000 / rate), frame); frame += 2048; end = talk.limit(1000); }
  assert.ok(Number.isSafeInteger(end));
  await talk.stop(end);
  assert.ok(Number.isSafeInteger(talk.start(true, end + 100)));
  talk.reset(true);
});
