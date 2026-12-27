'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const core = require('./tracker-pax-nausea-core.js');
const distress = require('./tracker-mission-distress-voice-core.js');

const MIN = 60 * 1000;
const summary = (pilotEvents = 0, pilotSevere = 0, weatherEvents = 0, weatherSevere = 0) => ({ pilotEvents, pilotSevere, weatherEvents, weatherSevere, comfortScore: 80 });
const run = (steps, tolerance = {}) => {
  let state = null;
  for (const step of steps) state = core.observe(state, { tolerance, onGround: false, ...step });
  return state;
};

test('first look starts at zero: earlier events do not count after an update mid-flight', () => {
  const state = core.observe(null, { now: 1000, summary: summary(4, 4), onGround: false });
  assert.equal(state.value, 0);
  assert.equal(state.lastPenalty, 76);
});

test('hard manoeuvres raise it, about 15 minutes later it is almost gone (User 09.12.2026)', () => {
  const t = 10 * MIN;
  const rough = run([{ now: t, summary: summary() }, { now: t + 1000, summary: summary(3, 0) }]);
  assert.equal(rough.value, 27);
  const peak = run([{ now: t, summary: summary() }, { now: t + 1000, summary: summary(3, 3) }]);
  assert.equal(peak.value, 57);
  assert.equal(peak.stage, 'deutlich');
  const later = core.observe(peak, { now: t + 1000 + 15 * MIN, summary: summary(3, 3), onGround: false });
  assert.ok(later.value < 3, String(later.value));
  assert.equal(later.stage, '');
});

test('sensitivity comes from the passenger tolerances of the mission', () => {
  assert.equal(core.sensitivity({ g: 'niedrig', bank: 'niedrig' }), 1.35);
  assert.equal(core.sensitivity({ g: 'hoch', bank: 'hoch' }), 0.75);
  assert.equal(core.sensitivity({}), 1);
  const steps = [{ now: MIN, summary: summary() }, { now: MIN + 1000, summary: summary(3, 3) }];
  assert.ok(run(steps, { g: 'niedrig', bank: 'niedrig' }).value > run(steps, { g: 'hoch', bank: 'hoch' }).value + 25);
});

test('lasting turbulence adds up in the air, not on the ground', () => {
  // Messung jede Sekunde, 5 min Turbulenz 55 %: steigt und klingt zugleich ab (~12).
  const steps = [{ now: MIN, summary: summary() }];
  for (let i = 1; i <= 300; i++) steps.push({ now: MIN + i * 1000, summary: summary(), turbulencePct: 55 });
  const air = run(steps);
  assert.ok(air.value > 10 && air.value < 14, String(air.value));
  // Lange Luecke ohne Messung (Pause, Menue): Turbulenz zaehlt nur fuer einen Messschritt, nicht 20 min auf einmal.
  const gap = run([{ now: MIN, summary: summary() }, { now: 21 * MIN, summary: summary(), turbulencePct: 55 }]);
  assert.ok(gap.value < 1, String(gap.value));
  const ground = run(steps.map(step => ({ ...step, onGround: true })));
  assert.equal(ground.value, 0);
});

test('stages 30/50/80 with hysteresis; a stage change leaves one nod, up and down', () => {
  assert.equal(core.stageFor(29), '');
  assert.equal(core.stageFor(30), 'leicht');
  assert.equal(core.stageFor(50), 'deutlich');
  assert.equal(core.stageFor(80), 'elend');
  assert.equal(core.stageFor(45, 'deutlich'), 'deutlich', 'drops only 8 below the threshold');
  assert.equal(core.stageFor(41, 'deutlich'), 'leicht');
  const peak = run([{ now: MIN, summary: summary() }, { now: MIN + 1000, summary: summary(3, 3) }]);
  assert.deepEqual(peak.nod, { direction: 'up', stage: 'deutlich', at: MIN + 1000, used: false });
  assert.match(core.nodLine(core.pendingNod(peak, MIN + 2000)), /etwas flau geworden: in dieser Antwort darf ein kurzer Nebensatz/);
  assert.equal(core.pendingNod(core.markNodUsed(peak), MIN + 2000), null, 'once');
  assert.equal(core.pendingNod(peak, MIN + 1000 + core.NOD_MAX_AGE_MS + 1), null, 'stale');
  const better = core.observe(peak, { now: MIN + 4 * MIN, summary: summary(3, 3), onGround: false });
  assert.equal(better.stage, 'leicht');
  assert.equal(better.nod.direction, 'down');
  assert.match(core.nodLine(core.pendingNod(better, MIN + 4 * MIN)), /langsam wieder besser/);
  const fine = core.observe(core.markNodUsed(better), { now: MIN + 12 * MIN, summary: summary(3, 3), onGround: false });
  assert.equal(fine.stage, '');
  assert.equal(core.pendingNod(fine, MIN + 12 * MIN), null, 'recovery is hinted only once');
});

test('feeling text for the ask-only line carries the direction', () => {
  const peak = run([{ now: MIN, summary: summary() }, { now: MIN + 1000, summary: summary(3, 3) }]);
  assert.equal(core.feelingText(peak, MIN + 1000), 'dir ist deutlich flau im Magen');
  assert.equal(core.feelingText(peak, MIN + 1000 + 3 * MIN), 'dir ist deutlich flau im Magen, es wird langsam besser');
  assert.equal(core.feelingText(run([{ now: MIN, summary: summary() }]), MIN), '');
  assert.equal(core.observe(null, { now: MIN, summary: { ...summary(), debugMotionProtection: true } }), null);
});

test('full recovery after strong nausea opens a new episode; distress may speak again then', () => {
  const peak = run([{ now: MIN, summary: summary() }, { now: MIN + 1000, summary: summary(3, 3) }]);
  const healed = core.observe(peak, { now: MIN + 20 * MIN, summary: summary(3, 3), onGround: false });
  assert.equal(healed.episode, 1);
  assert.equal(core.feelingText(healed, MIN + 20 * MIN), 'dir geht es wieder gut');
  const first = distress.observe(null, { now: 30000, speakerReady: true, airborne: true, nauseaPct: 57, episode: 0, committed: [] });
  assert.deepEqual(first.event, { kind: 'pax_distress', stage: 'queasy' });
  const again = distress.observe(first.state, { now: 60000, speakerReady: true, airborne: true, nauseaPct: 57, episode: 0,
    committed: [{ kind: 'pax_distress', stage: 'queasy', episode: 0 }] });
  assert.equal(again.event, null, 'once per episode');
  const next = distress.observe(again.state, { now: 120000, speakerReady: true, airborne: true, nauseaPct: 57, episode: 1,
    committed: [{ kind: 'pax_distress', stage: 'queasy', episode: 0 }] });
  assert.deepEqual(next.event, { kind: 'pax_distress', stage: 'queasy' });
  assert.deepEqual(distress.observe(null, { now: 30000, speakerReady: true, airborne: true, nauseaPct: 85, committed: [] }).event, { kind: 'pax_distress', stage: 'sick' });
  assert.equal(distress.observe(null, { now: 30000, speakerReady: true, airborne: true, nauseaPct: 45, comfortScore: 20, committed: [] }).event, null, 'nausea wins over the old comfort line');
});

test('tts direction per stage joins the role style and keeps the end marker once', () => {
  assert.equal(core.ttsStyle('', 'de'), '');
  const plain = core.ttsStyle('leicht', 'de');
  assert.match(plain, /^Sprich auf Deutsch natürlich wie im Gespräch im Cockpit\. Klinge hörbar leicht angeschlagen/);
  assert.match(plain, /Worte dürfen fröhlich oder sachlich sein/);
  assert.equal(plain.match(/Wortlaut beibehalten/g).length, 1);
  const role = core.ttsStyle('elend', 'de', 'Sprich auf Deutsch wie ein neugieriger Mitreisender. Wortlaut beibehalten; diese Regieanweisung nicht mitsprechen.');
  assert.match(role, /^Sprich auf Deutsch wie ein neugieriger Mitreisender\. Klinge elend und schwach/);
  assert.equal(role.match(/Wortlaut beibehalten/g).length, 1);
  assert.match(core.ttsStyle('deutlich', 'en'), /^Speak in English.*Sound clearly unwell.*Keep the wording exactly; do not speak this direction\.$/);
});

test('real sampling (every 0.5 s): decay goes all the way down, turbulence builds up (Durchsicht 09.12.2026)', () => {
  let state = run([{ now: MIN, summary: summary() }, { now: MIN + 500, summary: summary(3, 3) }]);
  assert.equal(state.stage, 'deutlich');
  const start = MIN + 500;
  for (let t = start + 500; t <= start + 20 * MIN; t += 500) state = core.observe(state, { now: t, summary: summary(3, 3), onGround: false });
  assert.ok(state.value < 3, String(state.value));
  assert.equal(state.stage, '');
  assert.equal(state.episode, 1);
  let turb = run([{ now: MIN, summary: summary() }]);
  for (let t = MIN + 500; t <= 11 * MIN; t += 500) turb = core.observe(turb, { now: t, summary: summary(), turbulencePct: 75, onGround: false });
  assert.ok(turb.value > 25 && turb.value < 40, String(turb.value));
});

test('on the ground nothing rises: wind at the parked aircraft makes no pax queasy (field test 10.12.2026)', () => {
  const t = 10 * MIN;
  const parked = run([{ now: t, summary: summary(), onGround: true }, { now: t + 1000, summary: summary(0, 0, 83, 0), onGround: true }]);
  assert.equal(parked.value, 0);
  assert.equal(parked.stage, '');
  // In der Luft zaehlen neue Ereignisse wieder; die alten vom Boden nicht nachtraeglich.
  const air = core.observe(parked, { now: t + 2000, summary: summary(0, 0, 84, 0), onGround: false });
  assert.equal(air.value, 3);
});

test('steady turbulence is never described as getting better; calm air is, also with a state from an older version', () => {
  const none = { pilotEvents: 0, pilotSevere: 0, weatherEvents: 0, weatherSevere: 0 };
  let now = 1e9;
  let state = { value: 0, at: now, lastPenalty: 0, lastRiseAt: 0, stage: '', peakStage: '', episode: 0, nod: null };
  const fly = (minutes, turbulencePct, check) => { for (let i = 0; i < minutes * 120; i++) {
    now += 500;
    state = core.observe(state, { now, summary: none, onGround: false, turbulencePct });
    check?.();
  } };
  fly(20, 90, () => assert.doesNotMatch(core.feelingText(state, now), /besser/));
  assert.notEqual(core.voiceStage(state), '');
  fly(2.5, 0);
  assert.match(core.feelingText(state, now), /besser/);
});

// Echte Zählung der Flugbewertung, zwei Messungen je Sekunde. phases: [Sekunden, Messwerte, Übung].
const comfort = require('../mission-comfort-core.js');
const LEVEL = { gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 5, turbulencePct: 0 };
const WILD = [[4, { bankDeg: 50, gForce: 1.6 }], [3, { bankDeg: 52, gForce: 1.7, vsFpm: -2600 }], [2, { bankDeg: 20, gForce: 1.95 }]];
const fly = (phases, tolerance = {}, { restart = false } = {}) => {
  let score = null, state = null, now = 1e9, peak = 0;
  for (const [seconds, patch, exercise] of [[5, {}], ...phases]) for (let i = 0; i < seconds * 2; i++) {
    now += 500;
    const sample = { ...LEVEL, ...patch };
    const result = comfort.evaluate(score, sample, {}, now);
    score = result.state;
    state = core.observe(state, { now, summary: result.summary, onGround: false, tolerance, turbulencePct: sample.turbulencePct,
      exercise: core.exerciseLoad(exercise, sample) });
    if (restart) state = core.normalizeState(JSON.parse(JSON.stringify(state)));
    peak = Math.max(peak, state.value);
  }
  return Math.round(peak);
};
const INSTRUCTOR = { g: 'mittel', bank: 'mittel', roleProfile: 'instructor_calm_precise_v1' };
const times = (count, pause) => Array(count).fill([...WILD, [pause, {}]]).flat();

test('one manoeuvre counts once with its strongest value, not once per reading (User 27.12.2026)', () => {
  assert.equal(fly([[20, { bankDeg: 50 }]]), 19, 'steep turn alone as before');
  assert.equal(fly(times(1, 30)), 19, 'bank, g and sink together');
  assert.equal(fly(times(1, 30), {}, { restart: true }), 19, 'also across a tracker restart');
  assert.ok(fly(times(3, 30)) > 45, 'several wild manoeuvres still upset the stomach');
  assert.ok(fly(times(6, 30)) >= 80);
  assert.ok(fly(Array(4).fill([[4, { bankDeg: 50 }], [4, {}]]).flat()) > 60, 'turn after turn without a pause is not one manoeuvre');
});

test('an instructor takes far more, but not everything', () => {
  assert.ok(fly(times(1, 30), INSTRUCTOR) < 10);
  assert.ok(fly(times(6, 30), INSTRUCTOR) < 50);
  assert.ok(fly(times(12, 15), INSTRUCTOR) >= 50);
});

test('an announced exercise within its limits does not count, far beyond them it does', () => {
  const steep = { targetBankDeg: 45, maxG: 2.4 }, turn = { targetBankDeg: 30, maxG: 2 };
  assert.equal(fly([[30, { bankDeg: 48, gForce: 1.65 }, steep], [5, { bankDeg: 28 }], [20, {}]], INSTRUCTOR), 0);
  assert.equal(fly([[10, { vsFpm: -2600, gForce: 1.7 }, {}], [20, {}]], INSTRUCTOR), 0, 'stall and recovery');
  assert.equal(fly([[10, { bankDeg: 48 }, turn]], INSTRUCTOR), 8);
  assert.equal(fly([[10, { bankDeg: 48 }, steep], [5, { bankDeg: 65 }, steep]], INSTRUCTOR), 8, 'in the frame first, then beyond');
  assert.equal(fly([[10, { bankDeg: 48 }]], INSTRUCTOR), 8, 'without a running exercise');
});
