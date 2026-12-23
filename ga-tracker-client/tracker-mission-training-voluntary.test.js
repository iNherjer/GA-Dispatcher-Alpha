'use strict';
// Freiwillige Übungen (docs/Training Fluglehrer Plan.md §7b, §7c, §14), Flüge durch die echte Missionslaufzeit.
const test = require('node:test');
const assert = require('node:assert/strict');
const fixture = require('./tracker-mission-training-fixture.js');
const {seal, flight, context} = require('./tracker-mission-landing-fixture.js');
const poiVoice = require('../mission-poi-voice-core.js');
const approach = require('./tracker-mission-training-approach.js');

// Der Platz liegt auf 2000 ft, das Gebiet auf Meereshöhe: So gibt es keine Höhensprünge, die Ladung beschädigen.
const HOME = {lat: 48, lon: 8}, FIELD = {...HOME, altFt: 2000}, AREA = {lat: 48.3, lon: 8.5};
// 0 = Startplatz, 1 = Übungsgebiet (27 NM entfernt).
const at = share => ({lat: HOME.lat + (AREA.lat - HOME.lat) * share, lon: HOME.lon + (AREA.lon - HOME.lon) * share});
const LEVEL = {onGround: false, aglFt: 3000, altFt: 3000, gsKts: 90, iasKts: 90, hdg: 0, bankDeg: 0, vsFpm: 0, gForce: 1.05, slewActive: false};

async function fly(t, options = {}) {
  const b = fixture.bundle();
  if (options.required) b.executionPoiRecipe.trainingRecipe.requiredCount = options.required;
  b.executionEffectPlan.effects['voice.approach'].context = {...b.executionPoiRecipe.voiceContext,
    ...context({missionId: b.missionId}), passenger: b.executionPoiRecipe.voiceContext.passenger};
  const h = await flight(t, seal(b), {start: false, ...options});
  await h.run(1, {...FIELD, onGround: true, gsKts: 0});
  for (const [name, payload] of [['prepare_mission'], ['start_boarding'], ['set_manifest_item', {itemId: 'camera', action: 'load'}],
    ['sign_manifest'], ['confirm_load'], ['start_mission']]) await h.intent(name, payload);
  const state = () => h.manager.getExecutionSnapshot().state;
  const training = () => state().poiTask.trainingState;
  // Alles, was der Lehrer bisher sagen sollte, in Reihenfolge und ohne die Ansagen vor dem Start.
  const said = () => state().effects.filter(effect => effect.type === 'voice.poi' || effect.type === 'voice.flight')
    .map(effect => effect.payload?.resolvedRecipe?.fallbackText || '').filter(Boolean);
  const leg = async (from, to, steps = 12) => { for (let i = 1; i <= steps; i++) await h.run(1, {...LEVEL, ...at(from + (to - from) * i / steps)}); };
  async function turn(share, patch = {}, back = false) {
    const place = at(share), base = back ? 180 : 0;
    await h.run(5, {...LEVEL, ...place, hdg: base});
    await h.intent('training_ready');
    await h.run(1, {...LEVEL, ...place, hdg: base});
    for (let hdg = 10; hdg <= 180; hdg += 10) await h.run(1, {...LEVEL, ...place, hdg: (base + hdg) % 360, bankDeg: -30, ...patch});
    await h.run(4, {...LEVEL, ...place, hdg: (base + 180) % 360});
  }
  // Endteil aus 1000 ft mit 500 ft/min und gleichmäßiger Fahrt, dann Aufsetzen und Ausrollen.
  async function land(patch = {}, touchdownFpm = -180, {place = FIELD, bounce = false} = {}) {
    for (let agl = 1000; agl > 0; agl -= 25) await h.run(1, {...LEVEL, ...place, lon: place.lon + agl / 25 * 0.0005, aglFt: agl, altFt: 2000 + agl, gsKts: 70, iasKts: 70, vsFpm: -500, ...patch});
    // Ein kleiner Hüpfer darf die Bewertung des Endteils nicht löschen.
    if (bounce) { await h.run(1, {...place, onGround: true, gsKts: 60, touchdownFpm}); await h.run(1, {...LEVEL, ...place, altFt: 2004, aglFt: 4, gsKts: 58}); }
    await h.land(place, touchdownFpm, 6, 14);
  }
  async function finish() {
    const wait = async ready => { for (let i = 0; i < 200 && !ready(); i++) await new Promise(resolve => setTimeout(resolve, 5)); assert.ok(ready(), h.logs.slice(-4).join('\n')); };
    assert.equal(state().phase, 'end_unloading');
    await h.intent('set_manifest_item', {itemId: 'camera', action: 'unload'});
    await h.intent('sign_manifest'); await h.intent('confirm_unload');
    await wait(() => h.farewells.length > 0); await wait(() => !h.manager.getActiveRun());
    const final = h.manager.getPublicSnapshot().lastExecution, dynamic = h.farewells.at(-1).farewellDynamicContext;
    return {final, dynamic, farewell: poiVoice.renderFarewell(b.executionPoiRecipe.voiceContext, dynamic)};
  }
  return {...h, h, state, training, said, leg, turn, land, finish};
}
function succeeded(result) {
  assert.equal(result.dynamic.missionFailed, false);
  assert.equal(result.final.poiOutcome.failed, false);
  assert.deepEqual(result.final.poiOutcome.taskFailureReasons, []);
  assert.equal(result.final.flight.missionRecord.missionFailed, false);
  assert.doesNotMatch(result.farewell.prompt + result.farewell.fallbackText, /Pflicht|nicht abgeschlossen|fehlgeschlagen/);
}
const AREA_TEXT = /im Übungsgebiet/, LANDING_TEXT = /Bereite jetzt die Landung vor/;

test('exercises on the way out, return without the area, landing in the debrief', async t => {
  const f = await fly(t); await f.leg(0, 0.4); await f.turn(0.4);
  assert.equal(f.training().progress.requiredComplete, true);
  await f.leg(0.4, 0.05); await f.land({}, -180, {bounce: true});
  assert.equal(f.said().filter(text => LANDING_TEXT.test(text)).length, 1, f.said().join('\n'));
  assert.ok(!f.said().some(text => AREA_TEXT.test(text)));
  const result = await f.finish(); succeeded(result);
  assert.match(result.farewell.prompt, /Geflogene Übungen.*Note gut/);
  assert.match(result.farewell.prompt, /Trainingsdaten \(Übungsabschnitt\)/);
  assert.match(result.dynamic.record.landingHint, /Die Landung war .*Im Endteil war die Fahrt gleichmäßig, die Sinkrate passend und die Richtung stabil\./);
  assert.match(result.farewell.fallbackText, /Note gut.*Die Landung war .*Im Endteil/);
  assert.equal(result.dynamic.record.landingHint.match(/\d/), null);
});

test('start at the area: one proposal, exercise there, then home', async t => {
  const f = await fly(t); await f.leg(0, 0.95, 20);
  assert.equal(f.said().filter(text => /beginnen wir hier mit den Übungen/.test(text)).length, 1, f.said().join('\n'));
  await f.turn(1); await f.leg(1, 0.05, 20);
  assert.equal(f.said().filter(text => AREA_TEXT.test(text)).length, 1);
  await f.land(); succeeded(await f.finish());
});

test('mixed: one on the way, the area only asks for the rest', async t => {
  const f = await fly(t, {required: 2}); await f.leg(0, 0.4); await f.turn(0.4);
  assert.equal(f.training().progress.completedCount, 1); assert.equal(f.training().progress.requiredComplete, false);
  await f.leg(0.4, 0.95);
  const area = f.said().filter(text => AREA_TEXT.test(text));
  assert.equal(area.length, 1); assert.match(area[0], /noch den Rest/);
  await f.turn(1, {}, true); assert.equal(f.training().progress.requiredComplete, true);
  await f.leg(1, 0.05, 20); await f.land();
  const result = await f.finish(); succeeded(result);
  assert.equal(result.farewell.fallbackText.match(/Note gut/g).length, 2);
});

test('everything planned is flown before the area: the teacher stays silent about it', async t => {
  const f = await fly(t); await f.leg(0, 0.4); await f.turn(0.4); await f.leg(0.4, 1); await f.leg(1, 0.05, 20);
  assert.ok(!f.said().some(text => AREA_TEXT.test(text)), f.said().join('\n'));
  await f.land(); succeeded(await f.finish());
});

test('aborted exercise and straight home', async t => {
  const f = await fly(t); await f.leg(0, 0.4); await f.h.run(5, {...LEVEL, ...at(0.4)});
  await f.h.intent('training_ready'); await f.h.run(3, {...LEVEL, ...at(0.4), hdg: 20, bankDeg: -30}); await f.h.intent('training_abort');
  assert.equal(f.training().progress.completedCount, 0);
  await f.leg(0.4, 0.05); await f.land();
  const result = await f.finish(); succeeded(result);
  assert.match(result.farewell.prompt, /heute keine gewertet\. Das ist in Ordnung/);
  assert.match(result.farewell.fallbackText, /Übungen haben wir heute nicht gewertet, das ist in Ordnung/);
});

test('nothing flown at all still ends well; a real cargo problem still fails', async t => {
  const f = await fly(t); await f.leg(0, 0.3); await f.leg(0.3, 0.05); await f.land(); succeeded(await f.finish());
  const lifecycle = require('../mission-poi-lifecycle-core.js'), recipe = fixture.bundle().executionPoiRecipe;
  const damaged = lifecycle.evaluate(recipe, {trainingProcedure: {completedCount: 0, requiredCount: 1, exercises: []}}, {hadAirbornePhase: true},
    {...HOME, gsKts: 0, aglFt: 0, onGround: true}, {status: 'failed', failed: true, missingRequired: [], droppedRequired: [], damagedRequired: ['Kamera'], notDeliveredRequired: []});
  assert.equal(damaged.outcome.failed, true); assert.deepEqual(damaged.outcome.damagedRequired, ['Kamera']);
});

test('no landing preparation while climbing out near the field', async t => {
  const f = await fly(t); await f.leg(0, 0.14, 20); await f.leg(0.14, 0.13, 3);
  assert.ok(!f.said().some(text => LANDING_TEXT.test(text)), f.said().join('\n'));
  await f.leg(0.13, 0.4); assert.ok(!f.said().some(text => LANDING_TEXT.test(text)));
  await f.leg(0.4, 0.05); assert.equal(f.said().filter(text => LANDING_TEXT.test(text)).length, 1);
});

test('repeat as often as wanted: best attempt counts, also across a restart', async t => {
  const f = await fly(t); await f.leg(0, 0.4); await f.turn(0.4);
  const id = f.training().progress.repeatable?.[0]?.id || 'turn1';
  assert.ok(f.h.manager.getExecutionSnapshot().view.allowedActions.includes('training_repeat_exercise'));
  for (let round = 0; round < 3; round++) {
    await f.h.intent('training_repeat_exercise', {exerciseId: id});
    if (round === 1) await f.h.restart();
    await f.turn(0.4, round === 0 ? {altFt: 3170} : {}, true);
    const record = f.training().progress.exercises.find(ex => ex.id === id);
    assert.equal(record.grade, 'good', `Runde ${round}`); assert.equal(f.training().progress.requiredComplete, true);
  }
  assert.ok(f.said().some(text => /Deine|deine Note gut bleibt/.test(text)), f.said().join('\n'));
  await f.h.intent('training_repeat_exercise', {exerciseId: id}); await f.h.run(2, {...LEVEL, ...at(0.4)}); await f.h.intent('training_abort');
  assert.equal(f.training().progress.exercises.find(ex => ex.id === id).grade, 'good');
  await f.leg(0.4, 0.05); await f.land(); succeeded(await f.finish());
});

test('after both planned exercises: improve, worsen, abort, restart in the middle, at most three reports', async t => {
  const f = await fly(t, {required: 2}); await f.leg(0, 0.4);
  const record = id => f.training().checkpoint.procedureState.activeState.exercises.find(ex => ex.id === id);
  const banner = () => f.training().guidance;
  await f.turn(0.4, {altFt: 3170}); await f.turn(0.4, {}, true);
  const [first, second] = f.training().progress.exercises.map(ex => ex.id), weak = record(first).grade;
  assert.notEqual(weak, 'good'); assert.equal(f.training().progress.requiredComplete, true);
  assert.equal(banner().visible, true); assert.deepEqual(banner().repeatable.map(ex => ex.id), [first, second]);
  const again = async (id, patch, back) => { await f.h.intent('training_repeat_exercise', {exerciseId: id}); await f.turn(0.4, patch, back); };
  const planned = () => { assert.equal(f.training().progress.completedCount, 2); assert.equal(f.training().progress.requiredComplete, true); };
  await again(first, {}); assert.equal(record(first).grade, 'good', 'Verbesserung zählt'); planned();
  const best = record(first).bestAttempt;
  for (let i = 0; i < 3; i++) { await again(first, {altFt: 3170}, i % 2 === 0); assert.equal(record(first).grade, 'good'); planned(); }
  assert.equal(record(first).reports.length, 3); assert.equal(record(first).bestAttempt, best);
  assert.ok(record(first).reports.some(report => report.attempt === best && report.grade === 'good'));
  // Neustart mitten in der laufenden Wiederholung, danach Abbruch.
  await f.h.intent('training_repeat_exercise', {exerciseId: second});
  await f.h.run(5, {...LEVEL, ...at(0.4)}); await f.h.intent('training_ready');
  await f.h.run(3, {...LEVEL, ...at(0.4), hdg: 20, bankDeg: -30});
  assert.deepEqual(banner().repeatable || [], [], 'während einer Übung gibt es keinen Knopf');
  await f.h.restart(); await f.h.run(1, {...LEVEL, ...at(0.4), hdg: 30, bankDeg: -30});
  assert.equal(record(second).grade, 'good');
  assert.equal(f.training().progress.repeating, true, 'die Wiederholung übersteht den Neustart');
  await f.h.intent('training_abort'); assert.equal(f.training().progress.repeating, false);
  assert.equal(record(second).grade, 'good'); planned(); assert.equal(banner().repeatable.length, 2);
  await f.leg(0.4, 0.05); await f.land(); assert.equal(banner().visible, false, 'am Boden verschwindet das Banner');
  const result = await f.finish(); succeeded(result);
  assert.equal(result.farewell.fallbackText.match(/Note gut/g).length, 2);
});

test('hard landing after an unsteady final is named, missing values are not', async t => {
  const f = await fly(t); await f.leg(0, 0.3); await f.leg(0.3, 0.05);
  let n = 0;
  for (let agl = 1000; agl > 0; agl -= 25) await f.h.run(1, {...LEVEL, ...HOME, aglFt: agl, altFt: 2000 + agl, gsKts: 70, iasKts: 60 + (n++ % 2) * 25, vsFpm: -1300});
  await f.h.land(FIELD, -620, 6, 14);
  const hint = (await f.finish()).dynamic.record.landingHint;
  assert.match(hint, /Die Landung war (sehr )?hart/); assert.match(hint, /Fahrt/); assert.match(hint, /Sinkrate/);

  const blind = await fly(t); await blind.leg(0, 0.3); await blind.leg(0.3, 0.05);
  await blind.land({iasKts: null, vsFpm: null, hdg: null}, null);
  const result = await blind.finish(); succeeded(result);
  assert.doesNotMatch(result.dynamic.record.landingHint || '', /Fahrt|Sinkrate/);
});

test('an APT training from storage stays flyable without a single exercise', async t => {
  const DEST = {lat: 48.6, lon: 9, altFt: 2000}, b = require('./tracker-mission-apt-training-fixture.js').bundle();
  b.missionState.currentMissionData.aptArrivalPlan = {lat: DEST.lat, lon: DEST.lon};
  const h = await flight(t, seal(b), {start: false});
  await h.run(1, {...FIELD, onGround: true, gsKts: 0});
  for (const [name, payload] of [['prepare_mission'], ['start_boarding'], ['set_manifest_item', {itemId: 'camera', action: 'load'}],
    ['sign_manifest'], ['confirm_load'], ['start_mission']]) await h.intent(name, payload);
  for (let i = 1; i <= 30; i++) await h.run(1, {...LEVEL, lat: 48 + 0.6 * i / 30, lon: 8 + i / 30});
  for (let agl = 1000; agl > 0; agl -= 50) await h.run(1, {...LEVEL, ...DEST, aglFt: agl, altFt: 2000 + agl, gsKts: 70, iasKts: 70, vsFpm: -500});
  await h.land(DEST, -180, 6, 14);
  assert.equal(h.manager.getExecutionSnapshot().state.recipe, 'apt');
  assert.equal(h.manager.getExecutionSnapshot().state.phase, 'end_unloading');
  await h.intent('set_manifest_item', {itemId: 'camera', action: 'unload'});
  await h.intent('sign_manifest'); await h.intent('confirm_unload');
  for (let i = 0; i < 200 && h.manager.getActiveRun(); i++) await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(h.manager.getActiveRun(), null, h.logs.slice(-4).join('\n'));
  const last = h.manager.getPublicSnapshot().lastExecution;
  assert.equal(last.phase, 'closed'); assert.equal(last.flight.destination.atDestination, true);
  assert.notEqual(last.flight.missionRecord.missionFailed, true); assert.equal(last.progress.taskAborted, false);
});

test('approach: too few samples or missing values give no judgement, a bounce keeps it', () => {
  assert.equal(approach.sentence(null), '');
  const short = approach.createApproach();
  for (let i = 0; i < 3; i++) short.observe({observedAt: 1000 * (i + 1), onGround: false, aglFt: 200 - i * 20, iasKts: 70, vsFpm: -500, hdg: 90});
  assert.equal(approach.sentence(short.observe({observedAt: 5000, onGround: true, aglFt: 0})), '');
});
