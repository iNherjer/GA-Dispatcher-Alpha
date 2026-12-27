'use strict';

// Paket T1 (docs/Training Fluglehrer Plan.md §7, §7a): nachgestellte Fluege mit bekannten Fehlern.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const runtime = require('./tracker-mission-training-runtime.js');
const recorder = require('./tracker-mission-training-recorder.js');
const { bundle } = require('./tracker-mission-training-fixture.js');
const core = require('../mission-training-core.js').create({}, { now: () => 0 });

const GRADING = core.grading;
const mod = value => ((value % 360) + 360) % 360;

function harness(exercise, { mode = 'POI', extra = [] } = {}) {
  const recipe = structuredClone(bundle().executionPoiRecipe);
  recipe.missionMode = mode;
  recipe.trainingRecipe = core.normalizeRecipe({ schema: 'ga.trainingRecipe.v1', key: 'grading-test', requiredCount: 1 + extra.length,
    exercises: [{ id: 'first', ...exercise }, ...extra] });
  recipe.voiceContext.trainingRecipe = recipe.trainingRecipe;
  recipe.voiceContext.passenger.trainingRecipe = recipe.trainingRecipe;
  let state = runtime.createState(recipe), now = 10000;
  const said = [];
  const keep = result => {
    state = result.state;
    for (const voice of result.voices || []) if (voice.resolvedRecipe.fallbackText) said.push(voice.resolvedRecipe.fallbackText);
    return result;
  };
  const h = {
    recipe, said,
    observe(patch = {}, dt = 500) {
      now += dt;
      return keep(runtime.observe(recipe, state, { observedAt: now, lat: 48.3, lon: 8.5, altFt: 3000, aglFt: 3000, hdg: 90,
        bankDeg: 0, pitchDeg: -2, vsFpm: 0, iasKts: 90, gsKts: 90, gForce: 1.1, aoaDeg: 4, stallState: false, onGround: false, ...patch }));
    },
    action(intent) { return keep(runtime.action(recipe, state, intent, ++now)); },
    restore() { state = runtime.createState(recipe, structuredClone(state)); },
    start(patch = {}) { h.observe(patch, 9000); for (let i = 0; i < 8; i++) h.observe(patch); h.action('training_ready'); assert.ok(h.active, 'started'); },
    get state() { return state; }, get raw() { return state.checkpoint.procedureState.activeState; },
    get active() { return h.raw.active; }, get record() { return h.raw.exercises[0]; },
    get report() { return h.record.reports.at(-1); }, get now() { return now; }
  };
  return h;
}
const criterion = (report, id) => report.criteria.find(item => item.id === id);

// error(share 0..1) liefert Abweichungen; stopEarly: so viele Grad vor dem Zielkurs waagerecht.
function flyTurn(h, { target = 360, bank = 30, error = () => ({}), stopEarly = 0, base = {} } = {}) {
  h.start({ ...base });
  const alt = base.altFt ?? 3000, end = target - stopEarly;
  for (let arc = 1.5; arc <= end && h.active; arc += 1.5) {
    const { height = 0, bankDeg = 0, ...rest } = error(arc / target);
    h.observe({ ...base, hdg: mod(90 + arc), bankDeg: -(bank + bankDeg), altFt: alt + height, ...rest });
  }
  for (let i = 0; i < 120 && h.active; i++) h.observe({ ...base, hdg: mod(90 + end), altFt: alt });
  return h.report;
}
function flyStep(h, { hold = () => ({}), change = () => ({}), final = () => ({}), climbTo = 500, vs = 600 } = {}) {
  h.start();
  for (let i = 0; h.active?.phase === 'hold_initial' && i < 400; i++) h.observe(hold(i / 120));
  for (let gained = 0; h.active?.phase === 'altitude_change' && gained < climbTo; gained += vs / 120) h.observe({ altFt: 3000 + gained, vsFpm: vs, ...change() });
  for (let i = 0; h.active?.phase === 'altitude_change' && i < 400; i++) h.observe({ altFt: 3000 + climbTo });
  for (let i = 0; h.active?.phase === 'hold_final' && i < 400; i++) {
    const { height = 0, ...rest } = final(i / 120);
    h.observe({ altFt: 3500 + height, ...rest });
  }
  return h.report;
}
function flyStall(h, { decel = 1, approach = () => ({}), loss = 120, recoverySec = 4, before = 3000 } = {}) {
  h.start();
  for (let i = 0; h.active?.phase === 'stabilize' && i < 60; i++) h.observe();
  let ias = 90, i = 0;
  while (h.active?.phase === 'approach' && i < 1000) { ias = Math.max(60, ias - decel / 2); h.observe({ iasKts: ias, pitchDeg: -8, ...approach(i++) }); }
  if (h.active?.phase === 'hold_to_break') h.observe({ iasKts: ias, stallState: true, aoaDeg: 15, vsFpm: -800, altFt: before });
  if (h.active?.phase !== 'recovery') return h.report;
  const steps = recoverySec * 2;
  for (let k = 1; k <= steps; k++) h.observe({ iasKts: 70, altFt: before - loss * k / steps, vsFpm: -700, pitchDeg: 4, aoaDeg: 6 });
  for (let k = 0; k < 140 && h.active; k++) h.observe({ iasKts: 85, altFt: before - loss });
  return h.report;
}

// ---- §7: jede Zeile der Tabelle ----
for (const [early, grade] of [[7, 'good'], [10, 'good'], [13, 'average']]) test(`§7 half turn rolled out ${early} degrees early gets its result at once`, () => {
  const h = harness({ type: 'turn_180' });
  h.start();
  for (let arc = 1; arc <= 180 - early; arc++) h.observe({ hdg: 90 + arc, bankDeg: -30 });
  let seconds = 0;
  while (h.active && seconds < 40) { h.observe({ hdg: 270 - early }, 1000); seconds++; }
  assert.ok(seconds <= 6, `result after ${seconds} s`);
  assert.equal(h.report.grade, grade);
  if (early > 10) assert.match(h.said.join(' '), /zu früh ausgeleitet/);
  assert.equal(h.record.status, 'complete');
});

test('§7 a slow deceleration into the stall does not run out of time', () => {
  const h = harness({ type: 'stall_recovery' });
  const report = flyStall(h, { decel: 0.2 }); // 15 kt in 75 s
  assert.ok(report.durationSec > 75);
  assert.equal(report.grade, 'good');
});
test('§7 a speed that stops falling ends the stall attempt with its reason', () => {
  const h = harness({ type: 'stall_recovery' });
  h.start();
  for (let i = 0; i < 300 && h.active; i++) h.observe({ iasKts: Math.max(82, 90 - i / 4) });
  assert.equal(h.report.incomplete, 'speed_not_falling');
  assert.match(h.said.at(-1), /Fahrt ging nicht weiter zurück/);
});
test('§7 stall at +120 ft: hint first, then time to correct', () => {
  const h = harness({ type: 'stall_recovery' });
  const report = flyStall(h, { decel: 1, approach: i => i >= 4 && i < 18 ? { altFt: 3120 } : {} }); // 7 s
  assert.equal(h.record.attempts, 1, 'no repeat after three seconds');
  assert.ok(h.said.some(text => /steigst aus der Höhe/.test(text)), h.said.join('|'));
  assert.equal(report.grade, 'good');
});
test('§7 one reading at +11 kt does not erase 54 s of holding', () => {
  const h = harness({ type: 'altitude_step_hold', holdSec: 60 });
  h.start();
  for (let i = 0; i < 108; i++) h.observe();
  h.observe({ iasKts: 101 });
  for (let i = 0; i < 12; i++) h.observe();
  assert.equal(h.active.phase, 'altitude_change');
});
test('§7 climbing at 78 kt after starting at 100 kt is not judged', () => {
  const h = harness({ type: 'altitude_step_hold', holdSec: 60 });
  h.start({ iasKts: 100 });
  while (h.active.phase === 'hold_initial') h.observe({ iasKts: 100 });
  for (let i = 1; i <= 100; i++) h.observe({ iasKts: 78, vsFpm: 600, altFt: 3000 + i * 5 });
  for (let i = 0; h.active && i < 300; i++) h.observe({ altFt: 3500, iasKts: Math.min(100, 78 + i / 2) });
  assert.equal(h.report.grade, 'good', JSON.stringify(h.report));
  assert.ok(!h.said.some(text => /Geschwindigkeit/.test(text)));
});
test('§7 minimum height: five feet warn, ten seconds or 100 ft end the attempt', () => {
  const deep = harness({ type: 'turn_180' });
  deep.start(); deep.observe({ hdg: 95, bankDeg: -30, aglFt: 1195 });
  assert.ok(deep.active); assert.match(deep.said.at(-1), /unter der Mindesthöhe/);
  deep.observe({ hdg: 96, bankDeg: -30, aglFt: 1101 }); assert.ok(deep.active);
  deep.observe({ hdg: 97, bankDeg: -30, aglFt: 1100 }); assert.equal(deep.active, null);
  assert.equal(deep.report.incomplete, 'safety_altitude');
  const back = harness({ type: 'turn_180' });
  back.start();
  for (let i = 0; i < 60; i++) back.observe({ hdg: 91 + i, bankDeg: -30, aglFt: i % 16 < 12 ? 1195 : 1210 });
  assert.ok(back.active, 'climbing back restarts the deadline');
});
test('§7 the stall keeps its strict safety height', () => {
  const h = harness({ type: 'stall_recovery' });
  h.start(); h.observe({ aglFt: 2500 }); assert.ok(h.active);
  h.observe({ aglFt: 2499 });
  assert.equal(h.active, null); assert.equal(h.report.incomplete, 'safety_altitude'); assert.equal(h.record.status, 'repeat');
});
test('§7 a deviation never cuts the attempt, the advice names its reason', () => {
  const h = harness({ type: 'constant_bank_360' });
  const report = flyTurn(h, { error: share => share > 0.3 ? { height: -350 } : {} });
  const advice = h.said.filter(text => /Brich den Versuch besser ab/.test(text));
  assert.deepEqual(advice, ['Du bist deutlich zu tief. Brich den Versuch besser ab und setz neu an, per Sprache oder Knopf.']);
  assert.ok(report.durationSec > 110, 'flown to the end of the manoeuvre');
  assert.equal(report.grade, 'invalid'); assert.equal(report.incomplete, null); assert.equal(h.record.status, 'repeat');
});

// ---- §7a: Noten je Uebungsart ----
for (const [type, target] of [['constant_bank_360', 360], ['turn_180', 180]]) {
  for (const [grade, height] of [['good', 80], ['average', 160], ['poor', 260], ['invalid', 340]]) {
    test(`${type}: ${height} ft low in the second half only is ${grade}`, () => {
      const h = harness({ type });
      const report = flyTurn(h, { target, error: share => share > 0.55 && share < 0.9 ? { height: -height } : {} });
      assert.equal(report.grade, grade);
      const item = criterion(report, 'height');
      assert.equal(item.maxDeviation, height); assert.equal(item.direction, 'low'); assert.equal(item.unit, 'ft');
      if (grade !== 'good') { assert.equal(item.where, 'second_half'); assert.ok(item.durationSec >= target * 0.35 / 3 - 2); }
      assert.equal(h.record.status, grade === 'invalid' ? 'repeat' : 'complete');
      assert.equal(h.said.some(text => /In der zweiten Hälfte warst du zu tief/.test(text)), grade !== 'good');
    });
  }
}
test('turn: too much bank in the first half only', () => {
  const h = harness({ type: 'constant_bank_360' });
  const report = flyTurn(h, { error: share => share > 0.1 && share < 0.45 ? { bankDeg: 14 } : {} });
  assert.equal(report.grade, 'average'); assert.equal(report.reason, 'bank');
  assert.equal(criterion(report, 'bank').where, 'first_half'); assert.equal(criterion(report, 'bank').direction, 'steep');
  assert.match(h.said.join(' '), /Note durchschnittlich; du kannst zurückfliegen oder wiederholen\. In der ersten Hälfte war die Querneigung zu groß/);
});
for (const [grade, off] of [['good', 9], ['average', 14], ['poor', 19], ['invalid', 24]]) {
  test(`turn: bank ${off} degrees off is ${grade}`, () => {
    for (const sign of [1, -1]) {
      const report = flyTurn(harness({ type: 'constant_bank_360', targetBankDeg: 45 }), { bank: 45, error: share => share > 0.2 && share < 0.7 ? { bankDeg: sign * off } : {} });
      assert.equal(criterion(report, 'bank').grade, grade); assert.equal(report.grade, grade);
    }
  });
}
for (const [grade, early] of [['good', 9], ['average', 14], ['poor', 19], ['invalid', 24]]) {
  test(`turn: rolling out ${early} degrees early is ${grade}`, () => {
    const report = flyTurn(harness({ type: 'turn_180' }), { target: 180, stopEarly: early });
    assert.equal(criterion(report, 'rollout').grade, grade); assert.equal(report.grade, grade);
  });
}
test('stall: the stricter turn limits do not apply to the bank before the break', () => {
  assert.equal(GRADING.criterionLimitFactors.stall_recovery, undefined);
});
test('turn: a deviation over both halves is named as such, a short outlier is forgiven', () => {
  assert.equal(criterion(flyTurn(harness({ type: 'constant_bank_360' }), { error: () => ({ height: 150 }) }), 'height').where, 'throughout');
  const report = flyTurn(harness({ type: 'constant_bank_360' }), { error: share => share > 0.5 && share < 0.52 ? { height: 400 } : {} });
  assert.equal(report.grade, 'good'); assert.equal(criterion(report, 'height').maxDeviation, 400);
});
test('turn: too much G alone lowers the grade by one step at most', () => {
  const report = flyTurn(harness({ type: 'constant_bank_360' }), { error: share => share > 0.3 && share < 0.6 ? { gForce: 3.4 } : {} });
  assert.equal(criterion(report, 'g_load').grade, 'invalid');
  assert.equal(report.grade, 'average'); assert.equal(report.reason, 'g_load');
});
test('turn: flying on past the target heading is not finished', () => {
  const h = harness({ type: 'turn_180' });
  h.start();
  for (let arc = 1; arc < 260 && h.active; arc++) h.observe({ hdg: mod(90 + arc), bankDeg: -30 });
  assert.equal(h.report.incomplete, 'no_rollout');
});

for (const [grade, height] of [['good', 80], ['average', 160], ['poor', 260], ['invalid', 340]]) {
  test(`altitude change: ${height} ft high while holding the new altitude is ${grade}`, () => {
    const h = harness({ type: 'altitude_step_hold', holdSec: 60 });
    const report = flyStep(h, { final: share => share > 0.4 && share < 0.8 ? { height } : {} });
    assert.equal(report.grade, grade, JSON.stringify(report));
    if (grade !== 'good') { assert.equal(report.reason, 'height'); assert.equal(criterion(report, 'height').where, 'hold_final'); }
  });
}
test('altitude change: heading off in the climb, wrong altitude captured, target never reached', () => {
  const heading = flyStep(harness({ type: 'altitude_step_hold', holdSec: 60 }), { change: () => ({ hdg: 75 }) });
  assert.equal(heading.grade, 'average'); assert.equal(heading.reason, 'heading');
  assert.equal(criterion(heading, 'heading').where, 'climb'); assert.equal(criterion(heading, 'heading').direction, 'left');
  const h = harness({ type: 'altitude_step_hold', holdSec: 60 });
  const target = flyStep(h, { climbTo: 320 });
  assert.equal(criterion(target, 'target_altitude').grade, 'average'); assert.equal(criterion(target, 'target_altitude').direction, 'low');
  const never = flyStep(harness({ type: 'altitude_step_hold', holdSec: 60 }), { climbTo: 100 });
  assert.equal(never.incomplete, 'target_not_reached'); assert.equal(never.grade, 'invalid');
});
test('altitude change: wrong speed while holding costs one step at most', () => {
  const report = flyStep(harness({ type: 'altitude_step_hold', holdSec: 60 }), { hold: () => ({}), final: () => ({ iasKts: 130 }) });
  assert.equal(criterion(report, 'speed').grade, 'invalid'); assert.equal(report.grade, 'average'); assert.equal(report.reason, 'speed');
});

for (const [grade, loss] of [['good', 200], ['average', 400], ['poor', 700], ['invalid', 900]]) {
  test(`stall: ${loss} ft height loss is ${grade}`, () => {
    const h = harness({ type: 'stall_recovery' });
    const report = flyStall(h, { loss });
    assert.equal(report.grade, grade, JSON.stringify(report));
    assert.equal(criterion(report, 'height_loss').maxDeviation, loss);
    if (grade !== 'good') assert.match(h.said.join(' '), /viel Höhe verloren/);
  });
}
test('stall: height before the break and a hanging wing are graded with their place', () => {
  const report = flyStall(harness({ type: 'stall_recovery' }), { decel: 0.5, approach: i => i > 10 && i < 40 ? { altFt: 3180, bankDeg: 25 } : {} });
  assert.equal(report.grade, 'average'); assert.equal(report.reason, 'height');
  assert.equal(criterion(report, 'height').where, 'approach');
  assert.equal(criterion(report, 'bank').grade, 'average'); assert.equal(criterion(report, 'bank').direction, 'left');
});

// ---- Regeln ----
test('all limits live in one place and "poor" counts as flown', () => {
  assert.deepEqual([...GRADING.countingGrades], ['good', 'average', 'poor']);
  assert.deepEqual([...GRADING.limitFactors], [1, 2, 3]);
  const original = GRADING.countingGrades.slice();
  try {
    // Die Laufzeit nutzt eigene Kern-Instanzen; hier reicht der direkte Kern.
    GRADING.countingGrades.splice(2, 1);
    const recipe = core.normalizeRecipe({ key: 'k', requiredCount: 1, exercises: [{ id: 'a', type: 'turn_180' }] });
    const state = core.createInitialState(recipe); state.ready = true; state.readyPrompted = true; state.departureGatePassed = true;
    let result;
    const tick = (t, hdg, bankDeg, altFt) => { result = core._test.tickState(recipe, state, { nowMs: t, headingDeg: hdg, bankDeg, altFt, aglFt: 3000, vsFpm: 0, gForce: 1, iasKts: 90, departureDistanceNm: 9 }); };
    tick(1000, 90, 0, 3000);
    for (let arc = 1; arc <= 180; arc++) tick(1000 + arc * 500, 90 + arc, -30, arc > 90 && arc < 150 ? 3250 : 3000);
    for (let i = 1; i < 12; i++) tick(91000 + i * 1000, 270, 0, 3000);
    assert.equal(result.state.exercises[0].grade, 'poor'); assert.equal(result.state.exercises[0].status, 'repeat');
  } finally { GRADING.countingGrades.splice(0, 9, ...original); }
});
test('the best attempt counts, turbulence is only a circumstance', () => {
  const h = harness({ type: 'turn_180' });
  flyTurn(h, { target: 180, error: share => share > 0.4 ? { height: 350 } : {} });
  assert.equal(h.record.status, 'repeat');
  const second = flyTurn(h, { target: 180, error: () => ({ turbulencePct: 80, windKts: 21 }) });
  assert.equal(second.attempt, 2); assert.equal(second.grade, 'good');
  assert.equal(second.conditions.turbulent, true); assert.equal(second.conditions.maxTurbulencePct, 80);
  assert.equal(h.record.grade, 'good'); assert.equal(h.record.bestAttempt, 2);
  assert.equal(h.state.progress.exercises[0].report.attempt, 2);
});
test('spoken results stay short and without numbers', () => {
  const h = harness({ type: 'constant_bank_360' }, { extra: [{ id: 'second', type: 'turn_180' }] });
  flyTurn(h, { error: share => share > 0.55 && share < 0.9 ? { height: -260 } : {} });
  const last = harness({ type: 'constant_bank_360' });
  flyTurn(last, { error: share => share > 0.55 && share < 0.9 ? { height: -160 } : {} });
  assert.equal(last.said.at(-1), 'Die geplanten Übungen sind geflogen, zuletzt mit Note durchschnittlich; du kannst zurückfliegen oder wiederholen. In der zweiten Hälfte warst du zu tief.');
  h.said.push(...last.said);
  assert.match(h.said.join(' '), /Die Übung zählt, Note schlecht\. In der zweiten Hälfte warst du zu tief\./);
  for (const text of h.said) { assert.ok(text.length <= 200, text); assert.doesNotMatch(text, /\d/); assert.ok(text.split(/[.!?]/).filter(part => part.trim()).length <= 2, text); }
  h.observe({}, 9000);
  assert.match(h.state.guidance.notice, /Letzter Versuch: Note schlecht\. In der zweiten Hälfte/);
  h.start(); assert.equal(h.state.guidance.notice, '');
});

// ---- §5: abgelesene Werte ----
test('indicated altitude and magnetic heading are used and fixed in 50 ft and 5 degree steps', () => {
  const h = harness({ type: 'turn_180' });
  h.start({ altFt: 3310, indicatedAltFt: 3020, hdg: 90, hdgMagDeg: 87.2 });
  assert.equal(h.active.startAltFt, 3000); assert.equal(h.active.startHeadingDeg, 85); assert.equal(h.active.targetHeadingDeg, 265);
  assert.match(h.state.guidance.rows.find(row => row.id === 'altitude').detail, /3020 ft/);
  h.observe({ altFt: 3310, hdg: 92 });
  assert.equal(h.active, null, 'a missing source interrupts instead of jumping to the true value');
  assert.equal(h.report.incomplete, 'interrupted');
  const plain = harness({ type: 'turn_180' });
  plain.start({ altFt: 3310, indicatedAltFt: null, hdg: 92, hdgMagDeg: null });
  assert.equal(plain.active.startAltFt, 3300); assert.equal(plain.active.startHeadingDeg, 90);
  const wrap = harness({ type: 'turn_180' });
  wrap.start({ hdg: 358 }); assert.equal(wrap.active.startHeadingDeg, 0);
});
test('height above ground stays true height', () => {
  const h = harness({ type: 'turn_180' });
  h.start({ indicatedAltFt: 9000, hdgMagDeg: 90 });
  h.observe({ indicatedAltFt: 9000, hdgMagDeg: 95, bankDeg: -30, aglFt: 1000 });
  assert.equal(h.report.incomplete, 'safety_altitude');
});

// ---- Alte Staende und Checkpoint ----
test('an attempt saved before the grades is prepared again once, completed work survives', () => {
  const h = harness({ type: 'turn_180' });
  h.start(); h.observe({ hdg: 100, bankDeg: -30 });
  delete h.active.evaluation;
  for (const item of h.raw.exercises) { delete item.reports; delete item.grade; delete item.bestAttempt; }
  h.restore();
  assert.equal(h.active, null); assert.equal(h.record.status, 'repeat');
  assert.match(h.state.coaching.notice, /Trainingsauswertung aktualisiert/);
  assert.equal(flyTurn(h, { target: 180 }).grade, 'good');
});
test('restoring in the middle of an attempt keeps its grade basis, and the checkpoint stays small', () => {
  const h = harness({ type: 'constant_bank_360' });
  let restored = false;
  const report = flyTurn(h, { error: share => { if (share > 0.7 && !restored) { restored = true; h.restore(); } return share > 0.55 && share < 0.65 ? { height: 160 } : {}; } });
  assert.equal(report.grade, 'average'); assert.equal(criterion(report, 'height').where, 'second_half');
  assert.ok(JSON.stringify(h.record).length < 4000, String(JSON.stringify(h.record).length));
  assert.ok(JSON.stringify(h.state).length < 40000, String(JSON.stringify(h.state).length));
  assert.doesNotMatch(JSON.stringify([h.state.checkpoint, h.state.coaching]), /"samples"/);
});

// ---- Aufzeichnung ----
test('each attempt is recorded twice per second in its own bounded file outside the checkpoint', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'training-attempts-'));
  try {
    fs.writeFileSync(path.join(directory, 'notes.txt'), 'keep');
    for (let i = 0; i < recorder.MAX_FILES + 3; i++) fs.writeFileSync(path.join(directory, `attempt-${String(i).padStart(13, '0')}-old-1.json`), '{}');
    recorder.configure({ directory });
    const h = harness({ type: 'turn_180' });
    h.start();
    for (let i = 1; i <= 100; i++) h.observe({ hdg: 90 + i / 2, bankDeg: -30, windKts: 12, windDeg: 250, turbulencePct: 10 }, 125);
    h.action('training_abort');
    await recorder.flush();
    const names = fs.readdirSync(directory).filter(name => name.startsWith('attempt-')).sort();
    assert.equal(names.length, recorder.MAX_FILES); assert.ok(fs.existsSync(path.join(directory, 'notes.txt')));
    const saved = JSON.parse(fs.readFileSync(path.join(directory, names.at(-1)), 'utf8'));
    assert.equal(saved.report.incomplete, 'aborted'); assert.equal(saved.attempt, 1);
    assert.ok(saved.samples.length >= 24 && saved.samples.length <= 27, `${saved.samples.length} samples in 12.5 s`);
    const last = Object.fromEntries(saved.fields.map((name, i) => [name, saved.samples.at(-1)[i]]));
    assert.equal(last.lat, 48.3); assert.equal(last.bankDeg, -30); assert.equal(last.windKts, 12); assert.equal(last.stall, 0); assert.equal(last.phase, 'turning');
  } finally { recorder.configure({}); fs.rmSync(directory, { recursive: true, force: true }); }
});
test('a full or missing disk never disturbs the measurement', async () => {
  const file = path.join(os.tmpdir(), `training-not-a-directory-${process.pid}`), logs = [];
  fs.writeFileSync(file, '');
  try {
    recorder.configure({ directory: path.join(file, 'x'), log: line => logs.push(line) });
    assert.equal(flyTurn(harness({ type: 'turn_180' }), { target: 180 }).grade, 'good');
    await recorder.flush();
    assert.equal(logs.length, 1); assert.match(logs[0], /TRAINING_ATTEMPT_WRITE_FAILED/); assert.doesNotMatch(logs[0], /tmp|var/);
  } finally { recorder.configure({}); fs.rmSync(file, { force: true }); }
});

// ---- Englisch: jeder neue Banner- und Verlaufssatz hat eine Entsprechung ----
test('grade, reason and advice sentences are translated for the English banner', () => {
  const vm = require('node:vm');
  const box = { console }; box.window = box; box.globalThis = box; vm.createContext(box);
  for (const file of ['../i18n-core.js', '../i18n/de.js', '../i18n/en.js', '../i18n/en-phrases.js', './mission-control-ui-core.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, file), 'utf8'), box);
  }
  box.GAI18n.setLanguage('en');
  const ui = Object.values(box).find(value => value && typeof value.displayText === 'function');
  const speech = require('./tracker-mission-training-speech.js');
  const german = /[äöüß]|\b(?:der|die|das|du|war|warst|bist|hast|Note|zählt|nicht|Versuch)\b/;
  const check = text => { assert.ok(text); assert.doesNotMatch(ui.displayText(text), german, text); };
  const reports = [];
  const sides = { height: ['high', 'low'], target_altitude: ['high', 'low'], heading: ['left', 'right'], bank: ['steep', 'shallow', 'left', 'right'],
    speed: ['fast', 'slow'], g_load: ['high'], rollout: ['late', 'early'], height_loss: ['high'], recovery: ['slow'] };
  const places = ['entry', 'first_half', 'second_half', 'rollout', 'throughout', 'hold_initial', 'climb', 'descent', 'level_off', 'hold_final', 'approach', 'hold_to_break', 'recovery'];
  for (const id of Object.keys(sides)) for (const direction of sides[id]) for (const where of places) for (const grade of GRADING.grades) {
    reports.push({ grade, reason: id, criteria: [{ id, direction, where }] });
  }
  for (const incomplete of ['not_started', 'not_finished', 'no_rollout', 'target_not_reached', 'not_stable', 'speed_not_falling', 'not_recovered', 'safety_altitude']) {
    reports.push({ grade: 'invalid', incomplete, reason: incomplete, criteria: [] });
  }
  for (const report of reports) {
    const passed = report.grade !== 'invalid';
    check(speech.banner(report)); check(speech.result(report, passed));
    if (passed && report.grade !== 'good') { check(speech.completed(report, true)); check(speech.completed(report, false)); }
  }
  for (const criterion of ['height', 'target_altitude', 'heading', 'bank', 'other']) for (const direction of sides[criterion] || ['x']) check(speech.advice({ criterion, direction }));
  check('Du bist unter der Mindesthöhe. Bitte gleich wieder steigen.');
  check('Trainingsauswertung aktualisiert. Aktuellen Durchgang neu stabilisieren und starten; abgeschlossene Übungen bleiben erhalten.');
});
test('banner rows of every exercise type are translated', () => {
  const vm = require('node:vm');
  const box = { console }; box.window = box; box.globalThis = box; vm.createContext(box);
  for (const file of ['../i18n-core.js', '../i18n/de.js', '../i18n/en.js', '../i18n/en-phrases.js', './mission-control-ui-core.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, file), 'utf8'), box);
  box.GAI18n.setLanguage('en');
  const ui = Object.values(box).find(value => value && typeof value.displayText === 'function');
  for (const type of ['turn_180', 'altitude_step_hold', 'stall_recovery']) {
    const h = harness({ type }); h.start();
    for (const row of h.state.guidance.rows) assert.doesNotMatch(ui.displayText(row.label), /Abweichung|Note|zählen|Höhe|Kurs\b/, row.label);
  }
});
