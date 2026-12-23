'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { observeFlightVoice } = require('./tracker-flight-voice-core.js');
const context = { supported: true, mode: 'passenger', baseContext: 'Passenger reference', toneHint: ' Tone.', passenger: {}, start: 'EDTW' };
const facts = { active: true, greetingDone: true, departureDistanceNm: 5, flightData: { onGround: false, windKts: 50, gForce: 1, bankDeg: 0, vsFpm: 0 } };
test('the detector functions remain verbatim copies of the standalone implementation', () => {
  const source = fs.readFileSync(path.join(__dirname, '../passenger-voice.js'), 'utf8');
  const central = fs.readFileSync(path.join(__dirname, 'tracker-flight-voice-core.js'), 'utf8');
  for (const [start, end] of [['function _normLevel3(', 'function _inspectionMissionMeta('],
    ['const _PAX_COMFORT_MOTION_WINDOW_MS', 'function _farewellPrompt('],
    ['function _wrongLocationPrompt(', 'function _offDestinationLandingPrompt(']]) {
    assert(central.includes(source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)))));
  }
});
test('confirmed comfort, cooldown, maximum and restart produce the same event sequence', () => {
  let state = {}, restored = {}, events = [], resumedEvents = [];
  for (let now = 100000; now <= 380000; now += 250) {
    const tick = { ...facts, now };
    const a = observeFlightVoice(context, state, tick);
    const b = observeFlightVoice(context, JSON.parse(JSON.stringify(restored)), tick);
    state = a.state; restored = b.state;
    events.push(...a.effects.map(effect => ({ ...effect, at: now })));
    resumedEvents.push(...b.effects.map(effect => ({ ...effect, at: now })));
  }
  assert.deepEqual(resumedEvents, events);
  assert.equal(events.length, 3);
  assert.deepEqual(events.map(event => event.at), [101000, 191000, 281000]);
  assert(events.every(event => event.delayMs === 300 && event.kind === 'comfort'));
  assert.match(events[0].prompt, /NICHT den Piloten/);
});
test('brief spikes, ground, protected motion, approach and pending speech do not generate comfort calls', () => {
  for (const guard of [{ flightData: { ...facts.flightData, onGround: true } }, { motionProtectionEnabled: true },
    { approachDone: true }, { comfortPending: true }, { ending: true }, { departureDistanceNm: 3.99 }, { greetingDone: false }]) {
    let state = {};
    for (let now = 100000; now < 105000; now += 250) {
      const result = observeFlightVoice(context, state, { ...facts, now, ...guard });
      state = result.state;
      assert.equal(result.effects.length, 0, JSON.stringify(guard));
    }
  }
  let state = observeFlightVoice(context, {}, { ...facts, now: 100000 }).state;
  state = observeFlightVoice(context, state, { ...facts, now: 101000 }).state; // gap resets confirmation
  assert.equal(state.count, 0);
});
test('wrong-start follow-up uses the original ground and altitude-or-speed gate once', () => {
  let state = {};
  const tick = flightData => {
    const result = observeFlightVoice(context, state, { ...facts, greetingDone: false, now: 100000, wrongStartActive: true, flightData });
    state = result.state; return result.effects;
  };
  assert.equal(tick({ onGround: true, aglFt: 500, gsKts: 80 }).length, 0);
  assert.equal(tick({ onGround: false, aglFt: 119, gsKts: 59 }).length, 0);
  const effects = tick({ onGround: false, aglFt: 120, gsKts: 0 });
  assert.equal(effects[0].kind, 'wrong_start');
  assert.equal(effects[0].delayMs, 300);
  assert.equal(tick({ onGround: false, aglFt: 500, gsKts: 80 }).length, 0);
});

test('off-destination, landing-roll and required-cargo comments keep the original waits and text', () => {
  const extra = { ...context, hasAptArrivalRuntimePoint: true, afterLandingHint: 'Zum Empfangspunkt rollen.' };
  const first = observeFlightVoice(extra, {}, { ...facts, greetingDone: false, now: 100000, touchdown: true, offDestinationLanding: true, destinationDistanceNm: 12, landingRoll: { landing: null } });
  assert.deepEqual(first.effects.map(effect => [effect.kind, effect.delayMs]), [['off_destination', 300], ['landing_roll', 1000]]);
  assert.match(first.effects.find(effect => effect.kind === 'off_destination').prompt, /12.0 NM/);
  assert.match(first.effects.find(effect => effect.kind === 'landing_roll').prompt, /Zum Empfangspunkt rollen/);
  // Der Aufsetzer allein löst die Ansage nicht mehr aus: Das entscheidet die Landungsbewertung (§26.14).
  assert.deepEqual(observeFlightVoice(extra, {}, { ...facts, now: 100000, touchdown: true, touchdownAtDestination: true }).effects, []);
  const next = observeFlightVoice(extra, first.state, { ...facts, greetingDone: false, now: 101000, touchdown: true, offDestinationLanding: true, destinationDistanceNm: 12 });
  assert.equal(next.effects.length, 0);
  const dropped = observeFlightVoice(extra, {}, { cargoEvent: { type: 'dropped_required', item: { storyName: 'Kühlbox', required: true } } });
  assert.equal(dropped.effects[0].kind, 'cargo_event');
  assert.equal(dropped.effects[0].delayMs, 0);
  assert.match(dropped.effects[0].prompt, /Kühlbox wurde im Flug abgeworfen/);
});

test('private return original departure: 60 seconds, 500 ft AGL, pause reset, once across restore', () => {
  const privateReturn = {schema:'private-return.v1',phase:'return',visited:{name:'Besuchsplatz'},home:{name:'Heimatplatz'},outing:{occasion:'Ausstellung'},experienceRecap:{summary:'Farben'}};
  const c = {...context,privateReturn};
  let state = {};
  const tick = (now,fd={},extra={}) => {
    const r=observeFlightVoice(c,JSON.parse(JSON.stringify(state)),{active:true,greetingDone:true,missionId:'return',now,flightData:{onGround:false,aglFt:600,...fd},...extra});
    state=r.state;return r.effects;
  };
  assert.equal(tick(1000).length,0);
  assert.equal(tick(61000,{aglFt:499}).length,0);
  assert.equal(tick(62000,{simPaused:true}).length,0);
  assert.equal(tick(63000).length,0);
  assert.equal(tick(122999).length,0);
  const effects=tick(123000);
  assert.equal(effects.length,1);assert.equal(effects[0].kind,'private_return_departure');
  assert.match(effects[0].prompt,/PRIVATE HEIMREISE/);assert.match(effects[0].prompt,/zwei bis vier lockeren Sätzen/);
  assert.equal(tick(190000).length,0);
  for(const guard of [{audioEnabled:false},{approachDone:true},{ending:true},{active:false}]) {
    state={};tick(1000,{},guard);assert.equal(tick(61000,{},guard).length,0);
  }
  state={};tick(1000);tick(50000,{onGround:true});tick(51000);
  assert.equal(tick(110000).length,0);assert.equal(tick(111000).length,1);
  state={};tick(1000,{aglFt:undefined});assert.equal(tick(70000,{aglFt:undefined}).length,0);
  assert.equal(observeFlightVoice(context,{}, {active:true,greetingDone:true,now:1000,flightData:{onGround:false,aglFt:600}}).effects.length,0);
});

test('touch-and-go away from the destination gets the off-destination remark and keeps the landing-roll call for the destination', () => {
  const extra = { ...context, hasAptArrivalRuntimePoint: true, afterLandingHint: 'Zum Empfangspunkt rollen.' };
  const away = observeFlightVoice(extra, {}, { ...facts, now: 100000, touchdown: true, touchdownAtDestination: false, destinationDistanceNm: 28 });
  assert.deepEqual(away.effects.map(effect => effect.kind), ['off_destination']);
  assert.match(away.effects[0].prompt, /28.0 NM/);
  assert.equal(away.state.landingRollTriggered, false);
  const home = observeFlightVoice(extra, away.state, { ...facts, now: 900000, touchdown: true, touchdownAtDestination: true, destinationDistanceNm: 0.3, landingRoll: { landing: null } });
  assert.deepEqual(home.effects.map(effect => effect.kind), ['landing_roll']);
  assert.match(home.effects[0].prompt, /Zum Empfangspunkt rollen/);
});

test('off-destination remark once per foreign airport; a new one only 10 NM or more away, also after restore', () => {
  const extra = { ...context, hasAptArrivalRuntimePoint: true, afterLandingHint: 'Zum Empfangspunkt rollen.' };
  const at = (lat, lon) => ({ lat, lon, flightData: { ...facts.flightData, onGround: true, gsKts: 0 } });
  let state = {};
  const step = (now, extraFacts) => {
    const result = observeFlightVoice(extra, JSON.parse(JSON.stringify(state)), { ...facts, now, destinationDistanceNm: 30, ...extraFacts });
    state = result.state;
    return result.effects.map(effect => effect.kind);
  };
  // Touch-and-go at A, then full stop at A for five minutes: one remark.
  assert.deepEqual(step(100000, { ...at(48.0, 8.0), touchdown: true, touchdownAtDestination: false }), ['off_destination']);
  for (let now = 110000; now <= 400000; now += 10000) assert.deepEqual(step(now, { ...at(48.001, 8.001), offDestinationLanding: true }), []);
  // C is only about 6 NM from A: still the same place for the remark.
  assert.deepEqual(step(500000, { ...at(48.1, 8.0), touchdown: true, touchdownAtDestination: false }), []);
  // B is about 15 NM from A: new remark.
  assert.deepEqual(step(600000, { ...at(48.25, 8.0), touchdown: true, touchdownAtDestination: false }), ['off_destination']);
  assert.equal(state.offDestLastPos.lat, 48.25);
});
