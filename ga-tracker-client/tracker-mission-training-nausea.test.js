'use strict';
// Übelkeit des Fluglehrers im echten Trainingsflug: Die angesagte Kurve zählt nicht, dieselbe Kurve danach schon.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {executionComfortContext} = require('./mission-authority-core.js');
const {sensitivity} = require('./tracker-pax-nausea-core.js');
const {fly, at, LEVEL} = require('./tracker-mission-training-flight-fixture.js');

test('the instructor role reaches the tracker from either place; other passengers keep their tolerance', () => {
  const context = voice => executionComfortContext({resumeBundle: {executionEffectPlan: {effects: {'voice.approach': {context: voice}}}}}).paxTolerance;
  const role = 'instructor_calm_precise_v1';
  assert.equal(sensitivity(context({passenger: {roleProfile: role}})), 0.4);
  assert.equal(sensitivity(context({passenger: {gTolerance: 'mittel'}, speaker: {roleProfile: role}})), 0.4, 'airport training');
  assert.equal(sensitivity(context({passenger: {gTolerance: 'niedrig', bankTolerance: 'niedrig'}, speaker: {roleProfile: 'general_passenger_v1'}})), 1.35);
});

test('training: the announced turn leaves the instructor well, a wild one outside counts a little', async t => {
  const h = await fly(t, {roleProfile: 'instructor_calm_precise_v1', exercises: [{id: 'turn', type: 'turn_180', targetBankDeg: 45, direction: 'either', maxG: 2.4}]});
  const nausea = () => {
    const {missionId, runId} = h.manager.getExecutionSnapshot();
    return h.manager.getExecutionRuntimeContext({missionId, runId})?.comfort?.nausea;
  };
  await h.leg(0, 1);
  await h.turn(1, {bankDeg: -45, gForce: 1.65});
  await h.run(20, {...LEVEL, ...at(1), hdg: 180}); // bis zum nächsten gespeicherten Stand
  assert.ok(h.training().checkpoint.procedureState.activeState.exercises[0].attempts > 0, 'exercise really ran');
  assert.equal(nausea()?.value, 0);
  await h.run(4, {...LEVEL, ...at(1), bankDeg: 55, gForce: 1.9});
  await h.run(20, {...LEVEL, ...at(1)});
  assert.ok(nausea().value > 5 && nausea().value < 10, String(nausea().value));
});
