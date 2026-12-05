'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createTurbulenceGustTracker } = require('./tracker-turbulence-gust-core.js');

function feed(tracker, seconds, fn, hz = 15) {
  let result = null;
  for (let i = 0; i <= seconds * hz; i++) { const t = 1000 + i * 1000 / hz; result = tracker.observe({ t, ...fn(t / 1000, i) }); }
  return result;
}

test('calm air gives no turbulence and no gust', () => {
  const r = feed(createTurbulenceGustTracker(), 20, () => ({ gForce: 1, windYKts: 0.2, windKts: 12, onGround: false, bankDeg: 5 }));
  assert.equal(r.turbulencePct, 0);
  assert.equal(r.windGustKts, null);
});

test('fast G chop is felt: light, moderate and strong match the motion analysis steps', () => {
  const chop = amp => (s, i) => ({ gForce: 1 + (i % 2 ? amp : -amp) / 2, windKts: 10, onGround: false, bankDeg: 0 });
  const light = feed(createTurbulenceGustTracker(), 6, chop(0.08)).turbulencePct;
  const moderate = feed(createTurbulenceGustTracker(), 6, chop(0.2)).turbulencePct;
  const strong = feed(createTurbulenceGustTracker(), 6, chop(0.34)).turbulencePct;
  assert.ok(light > 0 && light < 55, `light ${light}`);
  assert.ok(moderate >= 55 && moderate < 80, `moderate ${moderate}`);
  assert.ok(strong >= 80, `strong ${strong}`);
});

test('a smooth pull-up or a steep turn is a manoeuvre, not turbulence', () => {
  const pull = feed(createTurbulenceGustTracker(), 6, s => ({ gForce: 1 + Math.min(1, s / 4) * 0.8, windKts: 10, bankDeg: 0 }));
  assert.ok(pull.turbulencePct < 20, `pull ${pull.turbulencePct}`);
  const turn = feed(createTurbulenceGustTracker(), 6, (s, i) => ({ gForce: 1.4 + (i % 2 ? 0.2 : -0.2), windKts: 10, bankDeg: 60 }));
  assert.equal(turn.turbulencePct, null, 'steep turn without vertical wind: unknown');
});

test('vertical wind gusts count even without G data', () => {
  const r = feed(createTurbulenceGustTracker(), 6, (s, i) => ({ windYKts: i % 2 ? 4 : -4, windKts: 10 }));
  assert.ok(r.turbulencePct >= 60, `windY ${r.turbulencePct}`);
});

test('on the ground there is no turbulence; gusts are reported like a METAR', () => {
  const r = feed(createTurbulenceGustTracker(), 20, (s, i) => ({ gForce: 1 + (i % 2 ? 0.2 : -0.2), onGround: true,
    windKts: (Math.floor(s) % 6 === 0) ? 22 : 12 }));
  assert.equal(r.turbulencePct, 0);
  assert.equal(r.windGustKts, 22);
});

test('pause and time jumps start the window fresh', () => {
  const tracker = createTurbulenceGustTracker();
  feed(tracker, 6, (s, i) => ({ gForce: 1 + (i % 2 ? 0.2 : -0.2), windKts: 10 }));
  const paused = tracker.observe({ t: 7100, paused: true });
  assert.equal(paused.turbulencePct, null);
  const jumped = tracker.observe({ t: 60000, gForce: 1, windKts: 10 });
  assert.equal(jumped.turbulencePct, null);
});

test('a step in the base wind is not a gust (field test 05.12.2026: 10 -> 3 kt after loading)', () => {
  const down = feed(createTurbulenceGustTracker(), 12, s => ({ windKts: s < 6 ? 10 : 3, onGround: true }));
  assert.equal(down.windGustKts, null, 'step down');
  const up = feed(createTurbulenceGustTracker(), 12, s => ({ windKts: s < 6 ? 3 : 9, onGround: false }));
  assert.equal(up.windGustKts, null, 'step up');
  const gust = feed(createTurbulenceGustTracker(), 12, s => ({ windKts: s > 5 && s < 7 ? 16 : 8, onGround: false }));
  assert.equal(gust.windGustKts, 16, 'short peak over a steady base');
});
