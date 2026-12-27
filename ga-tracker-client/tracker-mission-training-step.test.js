'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const runtime = require('./tracker-mission-training-runtime.js');
const { side } = require('./tracker-mission-training-step.js');
const { bundle } = require('./tracker-mission-training-fixture.js');
const core = require('../mission-training-core.js').create({}, { now: () => 0 });

const box = { console }; box.window = box; box.globalThis = box; vm.createContext(box);
for (const file of ['../i18n-core.js', '../i18n/de.js', '../i18n/en.js', '../i18n/en-phrases.js', './mission-control-ui-core.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, file), 'utf8'), box);
box.GAI18n.setLanguage('en');
const english = Object.values(box).find(value => value && typeof value.displayText === 'function').displayText;

function harness(exercises) {
  const recipe = structuredClone(bundle().executionPoiRecipe);
  recipe.missionMode = 'POI';
  recipe.trainingRecipe = core.normalizeRecipe({ schema: 'ga.trainingRecipe.v1', key: 'step-test', requiredCount: 2, minDepartureDistanceNm: 5, exercises });
  recipe.voiceContext.trainingRecipe = recipe.voiceContext.passenger.trainingRecipe = recipe.trainingRecipe;
  let state = runtime.createState(recipe), now = 10000;
  const h = {
    observe(patch = {}, dt = 1000) {
      now += dt;
      state = runtime.observe(recipe, state, { observedAt: now, lat: 48.3, lon: 8.5, altFt: 4000, aglFt: 3000, hdg: 90, bankDeg: 0,
        vsFpm: 0, iasKts: 90, gsKts: 90, gForce: 1, onGround: false, ...patch }).state;
      return check(state.guidance);
    },
    action(intent) { state = runtime.action(recipe, state, intent, ++now).state; },
    start() { for (let i = 0; i < 30 && !state.guidance?.canStart; i++) h.observe(); assert.equal(h.guidance.step.action, 'Bereit zum Start'); h.action('training_ready'); return h.observe(); },
    get guidance() { return state.guidance; }, get running() { return !!state.checkpoint.procedureState.activeState.active; }
  };
  return h;
}
// Every text a pilot ever sees in the step: whole words for the side, and complete in English.
function check(guidance) {
  const step = guidance.step;
  if (!step) return guidance;
  const texts = [guidance.position, step.action, step.rest, ...step.values.flatMap(value => [value.name, value.now, value.target && 'Soll ' + value.target])].filter(Boolean);
  for (const text of texts) {
    assert.doesNotMatch(text, /-\d+°|undefined|NaN/, text);
    assert.doesNotMatch(english(text), /[äöüß]|\b(Soll|Noch|Kurs|mindestens|rechts|links|unter|aus|aktiv|halten|Wiederholung)\b/, text + ' -> ' + english(text));
  }
  assert.ok(step.values.length <= 2);
  return guidance;
}
const value = (guidance, name) => guidance.step.values.find(item => item.name === name);

test('side of the bank is a word, MSFS counts left as positive', () => {
  assert.deepEqual([side(24), side(-30.4), side(-0.2), side(null)], ['24° links', '30° rechts', '0°', '–']);
});

test('altitude change: action, target, actual value and what is left in every phase', () => {
  const h = harness([{ id: 'a', type: 'altitude_step_hold', label: 'Höhenwechsel', altitudeStepFt: 500, holdSec: 30 }, { id: 't', type: 'turn_180', label: 'Kurve', targetBankDeg: 30 }]);
  let g = h.observe({ aglFt: 900 });
  assert.equal(g.step.action, 'Höher steigen'); assert.equal(value(g, 'Höhe über Grund').ok, false); assert.equal(g.position, 'Übung 1 von 2');
  h.observe(); h.observe();
  assert.equal(h.observe({ bankDeg: 14 }).step.action, 'Flügel waagerecht halten');
  h.start();
  for (let i = 0; i < 8; i++) g = h.observe({ altFt: 3940 });
  assert.equal(g.step.action, 'Höhe halten'); assert.match(g.step.rest, /^Noch 2[12] s$/);
  assert.deepEqual(value(g, 'Höhe'), { name: 'Höhe', target: '4000 ft ±100', now: '3940 ft', ok: true });
  g = h.observe({ altFt: 3850 }); assert.equal(value(g, 'Höhe').ok, false);
  g = h.observe({ iasKts: 120 }); assert.equal(value(g, 'Fahrt').ok, false, 'the value that is off takes the second place');
  while (h.guidance.step.id === 'hold_initial') h.observe();
  g = h.observe({ altFt: 4200, vsFpm: 800 });
  assert.equal(g.step.action, 'Auf 4500 ft steigen'); assert.equal(g.step.rest, 'Noch 300 ft'); assert.equal(value(g, 'Höhe').ok, true, 'on the way the old altitude is no fault');
  while (h.running) h.observe({ altFt: 4500 });
  assert.deepEqual(h.guidance.grades.map(item => [item.id, item.label]), [['a', 'Höhenwechsel']]);
  assert.match(h.guidance.grades[0].grade, /^(gut|durchschnittlich|schlecht)$/);
  h.observe({}, 9000); assert.equal(h.start().position, 'Übung 2 von 2');
});

test('turn: direction, bank side and remaining degrees, then the rollout heading', () => {
  const h = harness([{ id: 't', type: 'constant_bank_360', label: 'Vollkreis', targetBankDeg: 30, direction: 'left' }]);
  h.observe(); let g = h.start();
  assert.equal(g.step.action, '360° nach links kurven');
  let heading = 90;
  for (let i = 0; i < 10; i++) g = h.observe({ hdg: ((heading -= 8) + 360) % 360, bankDeg: 29 });
  assert.equal(value(g, 'Schräglage').now, '29° links'); assert.equal(value(g, 'Schräglage').target, '30° links ±10°');
  assert.match(g.step.rest, /^Noch 2[78]\d°$/);
  g = h.observe({ hdg: ((heading -= 8) + 360) % 360, bankDeg: 29, gForce: 3 }); assert.equal(value(g, 'Belastung').ok, false);
  while (h.guidance.step.id === 'turn') h.observe({ hdg: ((heading -= 8) + 720) % 360, bankDeg: 29 });
  g = h.observe({ hdg: 91 });
  assert.equal(g.step.action, 'Ausleiten auf Kurs 090°'); assert.equal(value(g, 'Kurs').now, '091°'); assert.match(g.step.rest, /^Noch \d s$/);
});

test('stall: every phase says what to do next', () => {
  const h = harness([{ id: 's', type: 'stall_recovery', label: 'Stall' }]);
  h.observe(); h.start(); const seen = new Set();
  const note = g => { if (g.step) seen.add(g.step.id); };
  for (let i = 0; i < 6; i++) note(h.observe());
  for (let i = 0; i < 6; i++) note(h.observe({ iasKts: 70, pitchDeg: -8, aoaDeg: 8 }));
  for (let i = 0; i < 4; i++) note(h.observe({ iasKts: 50, pitchDeg: -14, aoaDeg: 15, stallState: true }));
  let g; for (let i = 0; i < 3; i++) note(g = h.observe({ iasKts: 55, pitchDeg: 8, aoaDeg: 14, stallState: true, vsFpm: -900, altFt: 3850 }));
  assert.ok(seen.has('stabilize') && seen.has('hold_to_break') && seen.has('recovery'), [...seen].join());
  assert.equal(value(g, 'Überziehwarnung').now, 'aktiv'); assert.equal(value(g, 'Sinken').now, '900 ft/min');
});
