'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createPaxTasksRuntime } = require('./tracker-pax-tasks-runtime');

function setup(overrides = {}) {
  const logs = []; const submitted = [];
  const fd = { onGround: false, gsKts: 100, altFt: 4500, lat: 48, lon: 8, fuelWeightLbs: 240 };
  let speak = true; let airborne = true;
  let plan = { op: 'create', feasible: true, reason: 'ok', trigger: 'landing', repeatWords: '', repeat: false, steps: [{ tool: 'remind' }], task: 'Kamerakoffer', spoken: 'Mach ich.' };
  const deps = {
    log: line => logs.push(line), now: () => 0,
    planPaxTask: async () => ({ ok: true, plan, model: 'm' }),
    telemetry: () => fd, route: () => ({ plan: null, facts: null }), context: () => ({ baseContext: '' }),
    flightState: () => 'enroute', situation: () => '', lookupData: () => '', radioList: () => null, pickFrequency: () => null,
    canSpeak: () => speak, submit: (snapshot, cue, eventId) => { submitted.push({ cue, eventId }); return { ok: true }; },
    speechQueued: () => {}, hadAirborne: () => airborne, ...overrides
  };
  const runtime = createPaxTasksRuntime(deps);
  return { runtime, fd, logs, submitted, setSpeak: v => { speak = v; }, setPlan: p => { plan = p; } };
}
const snap = { runId: 'run-1' };

test('landing reminder fires after the rollout (<30 kt), before the full stop at parking', async () => {
  const { runtime, fd, submitted } = setup();
  await runtime.decide(snap, { effectId: 'e1', question: 'Nach der Landung an die Kamerakoffer erinnern' });
  submitted.length = 0;
  runtime.observe(snap, 1000);
  Object.assign(fd, { onGround: true, gsKts: 60 });
  runtime.observe(snap, 2000);
  assert.equal(submitted.length, 0, 'still rolling out fast');
  fd.gsKts = 20;
  runtime.observe(snap, 12000);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(submitted.length, 1);
  assert.equal(submitted[0].cue.action, 'pax_task_due');
});

test('a due message that cannot be spoken for 3 minutes of run time is dropped, not spoken late', async () => {
  const { runtime, fd, logs, submitted, setSpeak } = setup();
  await runtime.decide(snap, { effectId: 'e1', question: 'x' });
  submitted.length = 0;
  setSpeak(false);
  Object.assign(fd, { onGround: true, gsKts: 10 });
  let at = 1000;
  runtime.observe(snap, at);
  for (let i = 0; i < 20; i++) runtime.observe(snap, at += 10000); // 200 s Laufzeit
  setSpeak(true);
  runtime.observe(snap, at += 10000);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(submitted.length, 0);
  assert.ok(logs.some(line => /^PAX_TASK dropped trigger=landing reason=too_old ageS=\d+$/.test(line)), logs.join('|'));
});

test('a mission that ends while the planner runs gets no task and no file', async () => {
  let release;
  const saved = [];
  const { runtime, submitted } = setup({
    planPaxTask: () => new Promise(resolve => { release = resolve; }),
    store: { load: () => ({ t: 0, engine: { tasks: [], nextId: 1 } }), save: (...args) => saved.push(args), clear: () => {} }
  });
  const pending = runtime.decide(snap, { effectId: 'e1', question: 'x' });
  runtime.clear();
  release({ ok: true, plan: { op: 'create', feasible: true, reason: 'ok', trigger: 'now', steps: [{ tool: 'remind' }], task: 'x', spoken: 'Mach ich.' } });
  assert.deepEqual(await pending, { ok: false, status: 'stale' });
  assert.equal(saved.length, 0);
  assert.equal(submitted.length, 0);
});

test('fuel gauge lookup: amount always, endurance only once measured in flight', () => {
  const { runtime, fd } = setup();
  Object.assign(fd, { fuelWeightLbs: 240, fuelTotalGallons: 40, onGround: true, gsKts: 0 });
  runtime.observe(snap, 1000);
  assert.match(runtime.fuelText(snap), /^Tankanzeige: 40 Gallonen \(151 Liter, 240 Pfund\) an Bord\. Wie lange das reicht, laesst sich erst nach einigen Minuten im Flug/);
  Object.assign(fd, { onGround: false, gsKts: 100 });
  let at = 1000; let lbs = 240;
  for (let i = 0; i < 40; i++) { fd.fuelWeightLbs = lbs -= 0.5; runtime.observe(snap, at += 10000); } // 3 lbs/min
  assert.match(runtime.fuelText(snap), /reicht das noch etwa 7\d Minuten\./);
  Object.assign(fd, { fuelTotalGallons: null, fuelWeightLbs: 120 });
  assert.match(runtime.fuelText(snap), /^Tankanzeige: 20 Gallonen \(76 Liter, 120 Pfund\)/, 'weight only: gallons via AvGas density');
  fd.fuelWeightLbs = 0;
  assert.equal(runtime.fuelText(snap), '');
});

test('weather tasks: every state from the telemetry, missing values count as no', async () => {
  for (const [weather, on, off] of [['rain', { precipState: 4 }, { precipState: 8 }], ['rain', { precipState: 12 }, { precipState: null }],
    ['snow', { precipState: 8 }, { precipState: 2 }], ['cloud', { inCloud: true }, { inCloud: null }],
    ['poor_visibility', { visKm: 4.9 }, { visKm: null }], ['strong_wind', { windKts: 20 }, { windKts: null }], ['strong_wind', { windKts: 5, windGustKts: 25 }, { windKts: 19 }]]) {
    const { runtime, fd, submitted, setPlan } = setup();
    setPlan({ op: 'create', feasible: true, reason: 'ok', trigger: 'weather', weather, repeatWords: '', repeat: false, steps: [{ tool: 'remind' }], task: 'x', spoken: 'Mach ich.' });
    Object.assign(fd, off);
    await runtime.decide(snap, { effectId: 'e1', question: 'x' });
    submitted.length = 0;
    let at = 1000;
    for (let i = 0; i < 3; i++) runtime.observe(snap, at += 10000);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(submitted.length, 0, `${weather} off`);
    Object.assign(fd, on);
    for (let i = 0; i < 3; i++) runtime.observe(snap, at += 10000);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(submitted.length, 1, `${weather} on`);
  }
});
