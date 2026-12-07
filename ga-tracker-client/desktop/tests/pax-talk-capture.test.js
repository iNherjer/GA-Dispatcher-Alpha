const assert = require('node:assert/strict');
const test = require('node:test');
const { createPaxTalkCapture, PREROLL_MS } = require('../ui/pax-talk-capture.js');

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
