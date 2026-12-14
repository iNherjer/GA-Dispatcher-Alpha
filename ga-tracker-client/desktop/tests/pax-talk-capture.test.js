const assert = require('node:assert/strict');
const test = require('node:test');
const { createPaxTalkCapture, levelAudio, PREROLL_MS } = require('../ui/pax-talk-capture.js');

const block = (value, length = 4800) => new Float32Array(length).fill(value);

test('the hiss waits for the first real microphone sound and the wait is measured (07.12.2026)', () => {
  let clock = 1000; const ready = [];
  const capture = createPaxTalkCapture({ now: () => clock, onReady: info => ready.push(info) });
  capture.start(false);
  assert.equal(capture.ready, false, 'cold microphone: not ready on the key press');
  clock += 850;
  capture.feed(block(0.1), 48000);
  assert.deepEqual(ready, [{ micWaitMs: 850, cold: true }]);
  assert.equal(capture.ready, true);
  capture.feed(block(0.2), 48000);
  clock += 1000;
  const shot = capture.stop();
  assert.deepEqual({ ready: shot.ready, frames: shot.frames, heldMs: shot.heldMs, micWaitMs: shot.micWaitMs, cold: shot.cold },
    { ready: true, frames: 9600, heldMs: 1850, micWaitMs: 850, cold: true });
  assert.equal(shot.input[0], block(0.1)[0]);
});

test('an open microphone keeps a short lead-in, so the first word is not cut off', () => {
  const capture = createPaxTalkCapture({ now: () => 0 });
  for (let i = 0; i < 10; i++) capture.feed(block(i / 100), 48000); // 10 x 100 ms vor dem Druecken
  capture.start(true);
  capture.feed(block(0.5), 48000);
  const shot = capture.stop();
  assert.equal(PREROLL_MS, 300);
  assert.equal(shot.frames, 4 * 4800, 'about 300 ms before the press plus the first block');
  assert.ok(Math.abs(shot.input[0] - 0.07) < 1e-6, 'lead-in starts with the newest blocks only');
  assert.equal(shot.cold, false);
});

test('released before the microphone delivered anything: no recording, and a cold start uses no old lead-in', () => {
  const capture = createPaxTalkCapture({ now: () => 0 });
  capture.feed(block(0.3), 48000);
  capture.start(false);
  const shot = capture.stop();
  assert.equal(shot.ready, false);
  assert.equal(shot.frames, 0);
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

test('a dead microphone delivering only zeros never plays the hiss and is reported as silent (Desktop 1.7.15)', () => {
  let clock = 0; const ready = [];
  const capture = createPaxTalkCapture({ now: () => clock, onReady: info => ready.push(info) });
  capture.start(true);
  for (let i = 0; i < 20; i++) { clock += 100; capture.feed(block(0), 48000); }
  assert.equal(capture.ready, false);
  const shot = capture.stop();
  assert.deepEqual(ready, [], 'no hiss for digital silence');
  assert.equal(shot.ready, false);
  assert.ok(shot.frames > 0, 'blocks arrived: the stream runs but is dead');
  // Ein Block mit Grundrauschen genuegt.
  capture.start(true);
  capture.feed(block(0), 48000); capture.feed(block(0.0004), 48000);
  assert.equal(capture.ready, true);
});

test('recording starts at the earliest retained block even after a stalled warm microphone', () => {
  let clock=1000;
  const capture=createPaxTalkCapture({now:()=>clock});
  capture.feed(block(0.1),48000);
  clock=4000;
  assert.equal(capture.start(true),900);
  capture.reset();
  assert.equal(capture.start(false),4000);
});
