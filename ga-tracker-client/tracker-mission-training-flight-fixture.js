'use strict';
// Trainingsflug durch die echte Missionslaufzeit: Start, Strecke, Kurven, Landung, Verabschiedung.
const assert = require('node:assert/strict');
const fixture = require('./tracker-mission-training-fixture.js');
const {seal, flight, context} = require('./tracker-mission-landing-fixture.js');
const trainingCore = require('../mission-training-core.js').create({}, {now: () => 0});
const poiVoice = require('../mission-poi-voice-core.js');

// Der Platz liegt auf 2000 ft, das Gebiet auf Meereshöhe: So gibt es keine Höhensprünge, die Ladung beschädigen.
const HOME = {lat: 48, lon: 8}, FIELD = {...HOME, altFt: 2000}, AREA = {lat: 48.3, lon: 8.5};
// 0 = Startplatz, 1 = Übungsgebiet (27 NM entfernt).
const at = share => ({lat: HOME.lat + (AREA.lat - HOME.lat) * share, lon: HOME.lon + (AREA.lon - HOME.lon) * share});
const LEVEL = {onGround: false, aglFt: 3000, altFt: 3000, gsKts: 90, iasKts: 90, hdg: 0, bankDeg: 0, vsFpm: 0, gForce: 1.05, slewActive: false};

async function fly(t, options = {}) {
  const b = fixture.bundle();
  if (options.required) b.executionPoiRecipe.trainingRecipe.requiredCount = options.required;
  if (options.roleProfile) b.executionPoiRecipe.voiceContext.passenger.roleProfile = options.roleProfile;
  if (options.exercises) b.executionPoiRecipe.trainingRecipe.exercises = options.exercises.map(item => trainingCore.normalizeExercise(item));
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
module.exports = {fly, at, HOME, FIELD, AREA, LEVEL};
