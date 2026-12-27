'use strict';

// Paket T5 Teil 1 (docs/Training Fluglehrer Plan.md §7c): Warnung vor der Grenze, Vergleich mit dem Versuch davor,
// Empfehlung zum Neustart. Alle Fluege sind nachgestellt, zwei Messwerte je Sekunde.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const runtime = require('./tracker-mission-training-runtime.js');
const speech = require('./tracker-mission-training-speech.js');
const tendency = require('./tracker-mission-training-tendency.js');
const adapter = require('./tracker-mission-training-task.js').createAdapter();
const { bundle } = require('./tracker-mission-training-fixture.js');
const core = require('../mission-training-core.js').create({}, { now: () => 0 });

const mod = value => ((value % 360) + 360) % 360;
const WARNINGS = Object.values(tendency.TEXTS).flatMap(sides => [...sides.plus, ...sides.minus]);
const CORRECTION = /Korrigiere sanft|Kurs halten|Querneigung\.$|Flügel waagerecht/;
const ADVICE = /Brich den Versuch besser ab und setz neu an, per Sprache oder Knopf\.$/;
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function harness(exercise, extra = []) {
  const recipe = structuredClone(bundle().executionPoiRecipe);
  recipe.trainingRecipe = core.normalizeRecipe({ schema: 'ga.trainingRecipe.v1', key: 'tendency-test', requiredCount: 1 + extra.length,
    exercises: [{ id: 'first', ...exercise }, ...extra] });
  recipe.voiceContext.trainingRecipe = recipe.trainingRecipe;
  recipe.voiceContext.passenger.trainingRecipe = recipe.trainingRecipe;
  let state = runtime.createState(recipe), now = 10000;
  const said = [];
  const keep = result => {
    state = result.state;
    for (const voice of result.voices || []) if (voice.resolvedRecipe.fallbackText) said.push({ at: now, text: voice.resolvedRecipe.fallbackText });
    return result;
  };
  const h = {
    recipe, said,
    observe(patch = {}, dt = 500) {
      now += dt;
      return keep(runtime.observe(recipe, state, { observedAt: now, lat: 48.3, lon: 8.5, altFt: 3000, aglFt: 3000, hdg: 90,
        bankDeg: 0, pitchDeg: -2, vsFpm: 0, iasKts: 90, gsKts: 90, gForce: 1.1, aoaDeg: 4, stallState: false, onGround: false, ...patch }));
    },
    action(intent, choice) { return keep(runtime.action(recipe, state, intent, ++now, choice)); },
    restore(change = value => value) { state = runtime.createState(recipe, change(structuredClone(state))); },
    start(patch = {}) { h.observe(patch, 9000); for (let i = 0; i < 8; i++) h.observe(patch); h.action('training_ready'); assert.ok(h.active, 'started'); h.startedAt = now; },
    find: pattern => said.filter(item => (typeof pattern === 'function' ? pattern(item.text) : pattern.test(item.text))),
    get warnings() { return h.find(text => WARNINGS.includes(text)); },
    get state() { return state; }, get raw() { return state.checkpoint.procedureState.activeState; },
    get active() { return h.raw.active; }, get record() { return h.raw.exercises[0]; },
    get report() { return h.record.reports.at(-1); }, get now() { return now; }
  };
  return h;
}
// error(Sekunden seit Kurvenbeginn, Anteil) liefert Abweichungen von einer sauberen Kurve mit 3 Grad je Sekunde.
function flyTurn(h, { target = 360, bank = 30, sign = 1, error = () => ({}), onStep = () => {} } = {}) {
  h.start();
  let sec = 0;
  for (let arc = 1.5; arc <= target && h.active; arc += 1.5) {
    sec += 0.5;
    const { height = 0, bankDeg = 0, ...rest } = error(sec, arc / target);
    h.observe({ hdg: mod(90 + sign * arc), bankDeg: -sign * (bank + bankDeg), altFt: 3000 + height, ...rest });
    onStep(sec, { height, bankDeg });
  }
  for (let i = 0; i < 120 && h.active; i++) h.observe({ hdg: mod(90 + sign * target) });
  return h.report;
}
/** Zeitpunkt, an dem die Abweichung ihre Grenze erreicht. */
function crossing(limit) {
  const log = { at: null };
  return { log, watch: (h, value) => { if (log.at === null && Math.abs(value) >= limit) log.at = h.now; } };
}
const hold = (h, seconds, make) => { for (let i = 1; i <= seconds * 2 && h.active; i++) h.observe(make(i / 2)); };

// ---- Warnung vor der Grenze ----
for (const [name, rate, expected] of [['sinking', -100 / 60, 'Du beginnst zu sinken.'], ['climbing', 200 / 60, 'Du beginnst zu steigen.'], ['sinking fast', -400 / 60, 'Du beginnst zu sinken.']]) {
  test(`turn: slowly ${name} is announced before the limit, the correction follows with a distance`, () => {
    const h = harness({ type: 'constant_bank_360' }), limit = crossing(100);
    flyTurn(h, { error: sec => ({ height: sec > 15 ? (sec - 15) * rate : 0 }), onStep: (sec, value) => limit.watch(h, value.height) });
    const [first] = h.warnings;
    assert.ok(first, h.said.map(item => item.text).join('|')); assert.equal(first.text, expected);
    const lead = (limit.log.at - first.at) / 1000;
    assert.ok(lead >= (Math.abs(rate) > 5 ? 3 : 10) && lead <= 20, `${lead} s before the limit`);
    const later = h.find(/Korrigiere sanft/);
    if (later.length) assert.ok(later[0].at - first.at >= 5000);
    assert.equal(h.warnings.length, 1, 'one hint per tendency');
  });
}
for (const [side, sign] of [['rechts', 1], ['links', -1]]) test(`altitude change: heading drift to ${side} is announced while holding and in the climb`, () => {
  const h = harness({ type: 'altitude_step_hold', holdSec: 60 }), limit = crossing(10);
  h.start(); h.said.length = 0;
  hold(h, 45, sec => { const off = sec > 10 ? (sec - 10) * 0.3 : 0; limit.watch(h, off); return { hdg: mod(90 + sign * Math.min(off, 9.9)) }; });
  assert.equal(h.warnings[0]?.text, `Du driftest nach ${side}.`);
  assert.ok(limit.log.at - h.warnings[0].at >= 8000, String(limit.log.at - h.warnings[0].at));
  const climb = harness({ type: 'altitude_step_hold', holdSec: 60 });
  climb.start(); hold(climb, 61, () => ({})); assert.equal(climb.active.phase, 'altitude_change'); climb.said.length = 0;
  hold(climb, 38, sec => ({ altFt: 3000 + sec * 10, vsFpm: 600, hdg: mod(90 + sign * Math.min(9.5, Math.max(0, sec - 8) * 0.35)) }));
  assert.deepEqual(climb.warnings.map(item => item.text), [`Du driftest nach ${side}.`]);
});
for (const [name, rate, text] of [['steeper', 0.4, 'Die Querneigung nimmt zu.'], ['shallower', -0.4, 'Die Querneigung nimmt ab.']]) for (const sign of [1, -1]) {
  test(`turn ${sign > 0 ? 'right' : 'left'}: bank getting ${name} is announced before the limit`, () => {
    const h = harness({ type: 'constant_bank_360' }), limit = crossing(10);
    flyTurn(h, { sign, error: sec => ({ bankDeg: sec > 15 ? Math.max(-18, Math.min(18, (sec - 15) * rate)) : 0 }), onStep: (sec, value) => limit.watch(h, value.bankDeg) });
    assert.equal(h.warnings[0]?.text, text);
    assert.ok(limit.log.at - h.warnings[0].at >= 6000, String(limit.log.at - h.warnings[0].at));
  });
}
test('stall approach: height, heading and a dropping wing are announced, the break itself is not', () => {
  for (const [make, text] of [[sec => ({ altFt: 3000 + sec * 3 }), 'Du beginnst zu steigen.'], [sec => ({ hdg: mod(90 - sec * 0.4) }), 'Du driftest nach links.'],
    [sec => ({ bankDeg: sec * 0.45 }), 'Die linke Fläche geht nach unten.']]) {
    const h = harness({ type: 'stall_recovery' });
    h.start(); while (h.active.phase === 'stabilize') h.observe();
    hold(h, 31, sec => ({ iasKts: 90 - sec * 0.4, ...make(sec) }));
    assert.equal(h.warnings[0]?.text, text);
  }
  const clean = harness({ type: 'stall_recovery' });
  clean.start(); while (clean.active.phase === 'stabilize') clean.observe();
  hold(clean, 34, sec => ({ iasKts: 90 - sec * 0.5, pitchDeg: -2 - sec / 5 }));
  assert.equal(clean.active.phase, 'hold_to_break');
  hold(clean, 12, sec => ({ iasKts: 70, altFt: 3000 - sec * 6, bankDeg: sec, vsFpm: -360 }));
  hold(clean, 6, sec => ({ iasKts: 65, altFt: 2920 - sec * 20, vsFpm: -1200, stallState: true, aoaDeg: 15 }));
  hold(clean, 20, () => ({ altFt: 2800 }));
  assert.deepEqual(clean.warnings, []);
});

// ---- Still bleiben ----
test('calm flight, normal wobble and turbulence stay silent', () => {
  for (const [height, bank, heading, turbulencePct] of [[25, 3, 2, 5], [45, 5, 4, 20], [80, 9, 8, 80]]) for (let seed = 1; seed <= 8; seed++) {
    const random = rng(seed * 7919), noise = size => (random() * 2 - 1) * size;
    // Boeen: Zufall plus schnelle Schwingung, im Mittel null.
    const gust = (sec, size, period) => Math.sin(sec / period * 2 * Math.PI + seed) * size * 0.75 + noise(size * 0.25);
    const turn = harness({ type: 'constant_bank_360' });
    flyTurn(turn, { error: sec => ({ height: gust(sec, height, 7), bankDeg: gust(sec, bank, 5), turbulencePct }) });
    assert.deepEqual(turn.warnings, [], `turn ${height} ft seed ${seed}`);
    const level = harness({ type: 'altitude_step_hold', holdSec: 60 });
    level.start(); hold(level, 58, sec => ({ altFt: 3000 + gust(sec, height, 7), hdg: 90 + gust(sec, heading, 6), turbulencePct }));
    assert.deepEqual(level.warnings, [], `hold ${height} ft seed ${seed}`);
  }
});
test('slowly swinging around the target without reaching the limit does not become chatter', () => {
  for (const [amplitude, period, most] of [[50, 15, 0], [50, 25, 0], [50, 40, 0], [70, 25, 2], [70, 40, 2], [90, 15, 2], [90, 40, 2]]) {
    const h = harness({ type: 'altitude_step_hold', holdSec: 180 });
    h.start(); h.said.length = 0;
    hold(h, 170, sec => ({ altFt: 3000 + amplitude * Math.sin(sec / period * 2 * Math.PI) }));
    assert.ok(h.warnings.length <= most, `${amplitude} ft in ${period} s: ${h.warnings.length}`);
    for (let i = 1; i < h.warnings.length; i++) assert.ok(h.warnings[i].at - h.warnings[i - 1].at >= 60000);
  }
});
test('real noise and other sample rates do not swallow the warning', () => {
  for (const dt of [125, 500, 1000]) for (let seed = 1; seed <= 6; seed++) {
    const random = rng(seed * 104729), h = harness({ type: 'altitude_step_hold', holdSec: 60 }), limit = crossing(100);
    h.start(); h.said.length = 0;
    for (let sec = dt / 1000; sec < 50; sec += dt / 1000) {
      const off = Math.max(0, sec - 10) * 3;
      limit.watch(h, off); h.observe({ altFt: 3000 - off + (random() - 0.5) * 12, hdg: 90 + (random() - 0.5) * 2 }, dt);
    }
    assert.equal(h.warnings[0]?.text, 'Du beginnst zu sinken.', `${dt} ms seed ${seed}`);
    assert.ok(limit.log.at - h.warnings[0].at >= 6000, `${dt} ms seed ${seed}: ${limit.log.at - h.warnings[0].at}`);
  }
});
test('a short excursion that is flown back stays silent', () => {
  const h = harness({ type: 'constant_bank_360' });
  flyTurn(h, { error: sec => ({ height: sec > 20 && sec < 26 ? -(3 - Math.abs(sec - 23)) * 25 : 0, bankDeg: sec > 50 && sec < 56 ? (3 - Math.abs(sec - 53)) * 2.8 : 0 }) });
  assert.deepEqual(h.warnings, []); assert.deepEqual(h.find(CORRECTION), []);
});
for (const direction of ['climb', 'descent']) test(`the wanted ${direction}, its level-off and rolling in and out are no tendency`, () => {
  const h = harness({ type: 'altitude_step_hold', holdSec: 60, direction }), dir = direction === 'climb' ? 1 : -1;
  h.start({ aglFt: 4000 }); hold(h, 61, () => ({})); assert.equal(h.active.phase, 'altitude_change');
  // Langsam auf die Zielhoehe auslaufen, 40 ft darueber hinaus und zurueck.
  hold(h, 49, sec => ({ altFt: 3000 + dir * sec * 10, vsFpm: dir * 600 }));
  hold(h, 70, sec => ({ altFt: 3000 + dir * (500 + 40 * Math.sin(Math.min(1, sec / 12) * Math.PI)) }));
  assert.equal(h.record.reports.length, 1); assert.equal(h.report.grade, 'good');
  assert.deepEqual(h.warnings, []);
  for (const bank of [30, 45]) for (const sign of [1, -1]) {
    const turn = harness({ type: 'turn_180', targetBankDeg: bank });
    turn.start();
    for (let i = 1; i <= 8; i++) turn.observe({ hdg: mod(90 + sign * i / 2), bankDeg: -sign * bank * i / 8 });
    for (let arc = 5; arc <= 150; arc += 1.5) turn.observe({ hdg: mod(90 + sign * arc), bankDeg: -sign * bank });
    for (let i = 1; i <= 20; i++) turn.observe({ hdg: mod(90 + sign * (150 + i * 1.5)), bankDeg: -sign * bank * (1 - i / 20) });
    for (let i = 0; i < 20 && turn.active; i++) turn.observe({ hdg: mod(90 + sign * 180) });
    assert.equal(turn.report.grade, 'good'); assert.deepEqual(turn.warnings, []); assert.deepEqual(turn.find(CORRECTION), []);
  }
});

// ---- Keine doppelten Saetze ----
test('a pilot who corrects after the warning hears nothing more, even just past the limit', () => {
  // Sinkt mit 3 bzw. 5 ft/s, faengt nach der Warnung bei 85 bzw. knapp jenseits der Grenze bei 110 ft ab.
  for (const [peak, step] of [[85, 1.5], [110, 2.5]]) {
    const h = harness({ type: 'constant_bank_360' });
    let height = 0, back = false;
    flyTurn(h, { error: sec => {
      if (sec > 15) height = back ? Math.min(0, height + step) : height - step;
      if (height <= -peak && h.warnings.length) back = true;
      return { height };
    } });
    assert.equal(h.warnings.length, 1);
    assert.deepEqual(h.find(/Korrigiere|Passt wieder/), [], `peak ${peak}`);
  }
});
test('an ignored warning is followed by the correction before the roll-out cue, also in a quick turn and with noise', () => {
  for (const rate of [3, 6]) for (const noise of [0, 6]) {
    const random = rng(7), h = harness({ type: 'turn_180' }), limit = crossing(100);
    h.start();
    for (let sec = 0.5; sec * rate < 180 && h.active; sec += 0.5) {
      const height = sec > 6 ? -(sec - 6) * 9 : 0;
      limit.watch(h, height);
      h.observe({ hdg: mod(90 + sec * rate), bankDeg: -30, altFt: 3000 + height + (random() - 0.5) * noise });
    }
    const label = `${rate} deg/s, noise ${noise}: ${JSON.stringify(h.said)}`, [warning] = h.warnings, [correction] = h.find(/Korrigiere/), [cue] = h.find(/^Gleich ausleiten/);
    assert.ok(warning && correction && cue, label);
    assert.ok(warning.at < limit.log.at && correction.at - warning.at >= 5000 && correction.at - limit.log.at <= 6000, label);
    assert.ok(cue.at - correction.at >= 2500, label);
  }
});
test('warning and correction never follow each other directly, and a long bad flight does not become chatter', () => {
  const h = harness({ type: 'altitude_step_hold', holdSec: 180 });
  h.start(); h.said.length = 0;
  hold(h, 170, sec => ({ altFt: 3000 - Math.min(190, sec * 2), hdg: 90 + Math.min(18, Math.max(0, sec - 30) * 0.3) }));
  const spoken = h.said.filter(item => WARNINGS.includes(item.text) || CORRECTION.test(item.text) || ADVICE.test(item.text));
  const subject = text => (/Höhe|sink|steig/.test(text) ? 'height' : 'heading');
  for (let i = 1; i < spoken.length; i++) {
    assert.ok(spoken[i].at - spoken[i - 1].at >= 8000, JSON.stringify(spoken));
    if (subject(spoken[i].text) === subject(spoken[i - 1].text)) assert.ok(spoken[i].at - spoken[i - 1].at >= 15000, JSON.stringify(spoken));
  }
  assert.ok(spoken.length <= 7, JSON.stringify(spoken)); assert.ok(h.warnings.length >= 1);
});
test('a tendency is announced again only after it went back, also across a restart', () => {
  const h = harness({ type: 'altitude_step_hold', holdSec: 180 });
  h.start(); h.said.length = 0;
  const wave = sec => (sec < 40 ? Math.min(80, sec * 2) : sec < 80 ? 80 - (sec - 40) * 0.2 : sec < 110 ? Math.max(0, 72 - (sec - 80) * 6) : Math.min(80, (sec - 110) * 2));
  for (let i = 1; i <= 340; i++) { h.observe({ altFt: 3000 - wave(i / 2) }); if (i === 80 || i === 250) h.restore(); }
  assert.deepEqual(h.warnings.map(item => item.text), ['Du beginnst zu sinken.', 'Deine Höhe nimmt ab.']);
  assert.ok(h.warnings[1].at - h.warnings[0].at > 60000);
});
test('no warning gets in the way of rolling out', () => {
  const h = harness({ type: 'turn_180' });
  flyTurn(h, { target: 180, error: sec => ({ height: sec > 32 ? -(sec - 32) * 4 : 0 }) });
  const cue = h.find(/^Gleich ausleiten/)[0];
  assert.ok(cue);
  assert.ok(h.warnings.every(item => cue.at - item.at >= 7500 || item.at > cue.at), JSON.stringify(h.said));
  assert.ok(h.warnings.every(item => item.at < cue.at));
});
test('no correction right before the roll-out cue, whenever the height goes off', () => {
  let corrected = 0;
  for (let from = 6; from <= 34; from += 2) {
    const h = harness({ type: 'turn_180' });
    flyTurn(h, { target: 180, error: sec => ({ height: sec > from ? -Math.min(160, (sec - from) * 20) : 0 }) });
    const cues = h.find(/ausleiten\.$/), corrections = h.find(CORRECTION);
    assert.equal(cues.length, 2, `from ${from}`); corrected += corrections.length;
    for (const item of corrections) for (const cue of cues) assert.ok(item.at > cue.at || cue.at - item.at >= 5000, `from ${from}: ${cue.at - item.at} ms`);
  }
  assert.ok(corrected >= 5);
});

// ---- Messung und Note bleiben unberuehrt ----
test('warnings never touch the measurement: the detector alone gives the same state on the same flight', () => {
  const h = harness({ type: 'constant_bank_360' });
  h.start();
  const spec = { passenger: { ...h.recipe.voiceContext.passenger, taskDomain: h.recipe.taskDomain, trainingRecipe: h.recipe.trainingRecipe,
    trainingPlan: h.recipe.voiceContext.trainingPlan }, missionData: { missionId: h.recipe.missionId } };
  let alone = structuredClone(h.state.checkpoint);
  for (let i = 1; i <= 170; i++) {
    h.observe({ hdg: mod(90 + i * 1.5), bankDeg: -30 - Math.min(14, i / 10), altFt: 3000 - i });
    alone = adapter.observe(spec, alone, { ...h.state.coaching.sample, lat: 48.3, lon: 8.5, observedAt: h.now }).state;
    assert.deepEqual(h.active?.evaluation.criteria, alone.procedureState.activeState.active?.evaluation.criteria);
  }
  assert.ok(h.warnings.length);
});

// ---- Vergleich mit dem Versuch davor ----
const low = (height, from = 0.55, to = 0.9) => ({ error: (sec, share) => (share > from && share < to ? { height: -height } : {}) });
const again = h => h.action('training_repeat_exercise', { exerciseId: 'first' });
const results = h => h.find(/geplanten Übungen sind geflogen|Übung zählt|Diesmal Note|Versuch zählt nicht|Übung ist geschafft/).map(item => item.text);
test('the second attempt is compared with the one before, better and worse, the best grade stays', () => {
  const h = harness({ type: 'constant_bank_360' });
  flyTurn(h, low(260));
  assert.doesNotMatch(results(h).join(' '), /davor/, 'nothing to compare in the first attempt');
  again(h); flyTurn(h, low(150));
  assert.match(results(h).at(-1), /Note durchschnittlich.*zu tief; die Höhe war besser als im Versuch davor\.$/);
  h.restore();
  again(h); flyTurn(h, low(280));
  assert.equal(results(h).at(-1), 'Diesmal Note schlecht, deine Note durchschnittlich bleibt. In der zweiten Hälfte warst du zu tief; die Höhe war schlechter als im Versuch davor.');
  assert.equal(h.record.grade, 'average');
  again(h); flyTurn(h);
  assert.equal(results(h).at(-1), 'Gut gemacht, die Übung ist geschafft. Die Höhe war besser als im Versuch davor.');
  assert.equal(h.record.grade, 'good');
});
test('one thing better and another worse are both named', () => {
  const h = harness({ type: 'constant_bank_360' }, [{ id: 'second', type: 'turn_180' }]);
  flyTurn(h, low(260)); again(h);
  flyTurn(h, { error: (sec, share) => (share > 0.2 && share < 0.5 ? { bankDeg: 14 } : {}) });
  assert.match(results(h).at(-1), /war die Querneigung zu groß; die Höhe war besser als im Versuch davor, die Querneigung schlechter\.$/);
});
test('an attempt that does not count is compared too, as long as both were flown to the end', () => {
  const h = harness({ type: 'constant_bank_360' });
  flyTurn(h, low(480)); flyTurn(h, low(340));
  assert.equal(results(h).at(-1), 'Der Versuch zählt nicht. In der zweiten Hälfte warst du zu tief; die Höhe war besser als im Versuch davor.');
});
test('small differences, aborted, interrupted and unfinished attempts give no comparison', () => {
  const small = harness({ type: 'constant_bank_360' });
  flyTurn(small, low(105)); again(small); flyTurn(small, low(95));
  assert.equal(small.report.grade, 'good'); assert.doesNotMatch(results(small).join(' '), /davor/);
  for (const stop of [h => h.action('training_abort'), h => { h.state.lastSampleAt = h.now; h.observe({}, 9000); }]) {
    const h = harness({ type: 'constant_bank_360' });
    h.start(); for (let arc = 1; arc < 90; arc++) h.observe({ hdg: 90 + arc, bankDeg: -30, altFt: 2700 });
    stop(h); assert.ok(['aborted', 'interrupted'].includes(h.report.incomplete), h.report.incomplete);
    flyTurn(h, low(150)); assert.equal(h.report.grade, 'average'); assert.doesNotMatch(results(h).join(' '), /davor/);
  }
  const open = harness({ type: 'constant_bank_360' });
  flyTurn(open, low(260)); again(open); open.start();
  for (let arc = 1; arc < 120; arc++) open.observe({ hdg: 90 + arc, bankDeg: -30 });
  for (let i = 0; i < 60 && open.active; i++) open.observe({ hdg: 210 });
  assert.equal(open.report.incomplete, 'not_finished'); assert.doesNotMatch(results(open).join(' '), /davor/);
});
test('stored states from before this change load, with and without earlier reports', () => {
  for (const keepReports of [true, false]) {
    const h = harness({ type: 'constant_bank_360' });
    flyTurn(h, low(260));
    h.restore(saved => {
      for (const key of ['trend', 'advice', 'warnings', 'lastWarningAt']) delete saved.coaching.speech[key];
      if (!keepReports) for (const item of saved.checkpoint.procedureState.activeState.exercises) { delete item.reports; delete item.report; }
      return saved;
    });
    again(h); flyTurn(h, low(150));
    assert.equal(/davor/.test(results(h).at(-1)), keepReports, results(h).at(-1));
  }
  // Mitten im Versuch gespeichert, ohne die neuen Felder: Der Versuch laeuft weiter, die Warnung kommt trotzdem.
  const h = harness({ type: 'constant_bank_360' });
  flyTurn(h, { error: sec => ({ height: sec > 20 ? -(sec - 20) * 1.5 : 0 }), onStep: sec => { if (sec === 15) h.restore(saved => { delete saved.coaching.speech; return saved; }); } });
  assert.equal(h.warnings.length, 1); assert.equal(h.record.attempts, 1);
  const bare = { attempt: 2, grade: 'poor', reason: 'height' };
  assert.deepEqual(speech.comparison([{ attempt: 1, grade: 'good' }, bare], bare), []);
  assert.deepEqual(speech.comparison(undefined, bare), []);
});

// ---- Empfehlung zum Neustart ----
test('the restart is advised once per attempt, with a distance to warning and correction, also across a restart', () => {
  const h = harness({ type: 'constant_bank_360' });
  // Erst sinkend mit Warnung, dann zusaetzlich viel zu steil: zwei Gruende, eine Empfehlung.
  const report = flyTurn(h, { error: sec => ({ height: sec > 10 ? -Math.min(400, (sec - 10) * 10) : 0, bankDeg: sec > 60 ? 25 : 0 }), onStep: sec => { if (sec === 70) h.restore(); } });
  const advice = h.find(ADVICE);
  assert.equal(advice.length, 1, h.said.map(item => item.text).join('|')); assert.match(advice[0].text, /^Du bist deutlich zu tief\./);
  for (const item of [...h.warnings, ...h.find(CORRECTION)]) assert.ok(Math.abs(advice[0].at - item.at) >= 15000, `${item.text} ${advice[0].at - item.at}`);
  assert.equal(report.grade, 'invalid'); assert.equal(report.incomplete, null, 'never aborted by the instructor');
  assert.equal(h.state.guidance.visible, true);
  h.said.length = 0; flyTurn(h, { error: sec => ({ height: sec > 10 ? -400 : 0 }) });
  assert.equal(h.find(ADVICE).length, 1, 'the next attempt may be advised again');
});
test('no advice near the end, for a short excursion or once the pilot is back', () => {
  const end = harness({ type: 'constant_bank_360' });
  assert.equal(flyTurn(end, { error: (sec, share) => (share > 0.78 ? { height: -400 } : {}) }).grade, 'invalid');
  assert.deepEqual(end.find(ADVICE), []);
  const step = harness({ type: 'altitude_step_hold', holdSec: 60 });
  step.start(); hold(step, 61, () => ({})); hold(step, 50, sec => ({ altFt: 3000 + sec * 10, vsFpm: 600 })); hold(step, 6, () => ({ altFt: 3500 }));
  assert.equal(step.active.phase, 'hold_final');
  hold(step, 70, sec => ({ altFt: sec < 38 ? 3500 : 3900 }));
  assert.equal(step.report.grade, 'invalid'); assert.deepEqual(step.find(ADVICE), []);
  const short = harness({ type: 'constant_bank_360' });
  flyTurn(short, { error: sec => ({ height: sec > 30 && sec < 33 ? -400 : 0 }) });
  assert.deepEqual(short.find(ADVICE), []);
  const back = harness({ type: 'constant_bank_360' });
  assert.equal(flyTurn(back, { error: sec => ({ height: sec > 30 && sec < 38 ? -400 : 0 }) }).grade, 'invalid');
  assert.deepEqual(back.find(ADVICE), [], 'corrected before the advice was due');
});

// ---- Texte ----
test('all new sentences are short, without numbers, and have an English banner text', () => {
  const vm = require('node:vm');
  const box = { console }; box.window = box; box.globalThis = box; vm.createContext(box);
  for (const file of ['../i18n-core.js', '../i18n/de.js', '../i18n/en.js', '../i18n/en-phrases.js', './mission-control-ui-core.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, file), 'utf8'), box);
  box.GAI18n.setLanguage('en');
  const ui = Object.values(box).find(value => value && typeof value.displayText === 'function');
  const german = /[äöüß]|\b(?:der|die|das|du|war|warst|bist|hast|Note|zählt|nicht|Versuch|davor|Kurs|Dein|Deine)\b/;
  const check = text => {
    assert.ok(text.split(/[.!?]/).filter(part => part.trim()).length <= 2, text); assert.doesNotMatch(text, /\d/); assert.doesNotMatch(ui.displayText(text), german, `${text} -> ${ui.displayText(text)}`);
  };
  WARNINGS.forEach(check);
  const make = (attempt, grade, id, items) => ({ attempt, grade, reason: id, criteria: items });
  const item = (id, grade, share, direction = 'high') => ({ id, grade, direction, where: 'second_half', maxDeviation: share * 10, limit: 10, durationSec: 20 });
  for (const id of ['height', 'target_altitude', 'heading', 'bank', 'speed', 'rollout', 'height_loss', 'recovery']) for (const other of ['height', 'bank']) {
    const direction = { heading: 'left', bank: 'steep', speed: 'fast', rollout: 'late', recovery: 'slow' };
    const list = (first, second) => [item(id, ...first, direction[id]), ...(other === id ? [] : [item(other, ...second, direction[other])])];
    for (const [before, after] of [[make(1, 'poor', id, list(['poor', 2.5], ['good', 0.5])), make(2, 'average', other, list(['good', 0.4], ['average', 1.6]))],
      [make(1, 'average', other, list(['good', 0.3], ['average', 1.5])), make(2, 'poor', id, list(['poor', 2.8], ['good', 0.4]))],
      [make(1, 'poor', id, list(['poor', 2.5], ['good', 0.5])), make(2, 'good', '', list(['good', 0.4], ['good', 0.6]))]]) {
      const clauses = speech.comparison([before, after], after);
      for (const text of [speech.result(after, true), speech.result(after, false), speech.result(after, true, { repeated: true, bestGrade: 'average' }),
        ...(after.grade === 'good' ? ['Gut gemacht, die geplanten Übungen sind geflogen. Du kannst zurückfliegen oder eine Übung wiederholen.',
          'Gut gemacht, die geplanten Übungen sind geflogen. Weiter zum Zielflugplatz und dort gemäß Flugplan landen.'] : [speech.completed(after, true), speech.completed(after, false)])]) {
        const full = speech.compared(text, clauses, after);
        check(full); assert.ok(full.length <= 240, `${full.length} ${full}`);
        if (clauses.length) assert.match(ui.displayText(full), /than in the attempt before/);
      }
    }
  }
});
