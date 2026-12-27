'use strict';
// Bemerkungen des Fluglehrers zwischen den Übungen (T9): je Situation löst sie aus, schweigt im normalen Flug und wiederholt sich nicht.
const test = require('node:test');
const assert = require('node:assert/strict');
const remarks = require('./tracker-mission-training-remarks.js');
const speech = require('./tracker-mission-training-speech.js');
const phrases = require('./tracker-mission-training-phrases.js');
const {fly, at, LEVEL} = require('./tracker-mission-training-flight-fixture.js');

const HOME = {lat: 48, lon: 8}, FAR = {lat: 48.2, lon: 8.3}, NEAR = {lat: 48.02, lon: 8};
const CALM = {...FAR, onGround: false, aglFt: 3000, altFt: 3000, vsFpm: 0, windKts: 8, windGustKts: null, tempC: 12, inCloud: false, visKm: 40, icePct: 0};
function lesson({homeward = false, exercise = {id: 'turn', type: 'turn_180'}} = {}) {
  const raw = {activeIndex: 0, exercises: [{id: 'turn'}], active: null};
  const recipe = {trainingRecipe: {exercises: [exercise]}, voiceContext: {routeWaypoints: [HOME, FAR, HOME]}};
  const state = {coaching: {speech: {}}, flight: {landingBriefDone: homeward}, checkpoint: {procedureState: {activeState: raw}}}, said = [];
  let now = 1e6;
  const run = (seconds, patch = {}, resting = false) => { for (let i = 0; i < seconds; i++) {
    now += 1000; const sample = {...CALM, ...(typeof patch === 'function' ? patch(i) : patch)};
    state.coaching.sample = sample;
    const text = remarks.next(recipe, state, sample, now, resting); if (text) said.push(text);
  } return said.length; };
  return {run, said, state, raw, skip: ms => { now += ms; }, facts: () => remarks.facts(state.coaching).join(' ')};
}

test('a normal flight with a normal approach stays silent', () => {
  const f = lesson();
  f.run(1800); f.run(60, {vsFpm: -500, aglFt: 1500});
  f.state.flight.landingBriefDone = true;
  f.run(120, i => ({...NEAR, aglFt: 1000 - i * 8, altFt: 1000 - i * 8, vsFpm: -480}));
  f.run(30, {...HOME, aglFt: 0, onGround: false});
  assert.deepEqual(f.said, []); assert.equal(f.facts(), '');
});
test('missing values never trigger a remark', () => {
  const f = lesson({homeward: true}), none = {aglFt: null, altFt: null, vsFpm: null, windKts: null, windGustKts: null, tempC: null, inCloud: null, visKm: null, icePct: null, carbIcing: null};
  f.run(60); f.run(300, none); f.run(60, {...none, lat: null, lon: null});
  assert.deepEqual(f.said, []);
});
test('ice on the aircraft is mentioned once after a while, traces and thawing ice are not', () => {
  const f = lesson();
  f.run(120, {icePct: 0.03, tempC: -4}); f.run(120, {icePct: 0.2, tempC: 6}); f.run(15, {icePct: 0.1, tempC: -4}); f.run(5);
  assert.equal(f.said.length, 0);
  f.run(400, {icePct: 0.1, tempC: -4}); f.run(60); f.run(100, {icePct: 0.1, tempC: -4});
  assert.equal(f.said.length, 1); assert.match(f.said[0], /Eis/); assert.match(f.facts(), /Flughandbuch/);
});
test('flying into cloud is mentioned once, also when the simulator reports excellent visibility', () => {
  const f = lesson();
  f.run(90); f.run(10, {inCloud: true, visKm: 138}); f.run(30);
  assert.equal(f.said.length, 0, 'a short cloud');
  f.run(100, {inCloud: true, visKm: 138}); f.run(120); f.run(100, {inCloud: true});
  assert.equal(f.said.length, 1); assert.match(f.said[0], /Wolken/); assert.match(f.facts(), /in Wolken geflogen/);
  const start = lesson(); start.run(300, {inCloud: true});
  assert.equal(start.said.length, 0, 'in cloud from the start: nothing got worse');
});
test('a clear drop in visibility is mentioned once, constant haze is not', () => {
  const f = lesson(); f.run(60); f.run(100, {visKm: 6}); f.run(60, {visKm: 0}); assert.equal(f.said.length, 0);
  f.run(200, {visKm: 3}); f.run(100, {visKm: 20}); f.run(100, {visKm: 3});
  assert.equal(f.said.length, 1); assert.match(f.said[0], /Sicht/);
  const haze = lesson(); haze.run(300, {visKm: 4}); assert.equal(haze.said.length, 0);
});
test('low level flight away from the fields is mentioned once', () => {
  const f = lesson(), low = {aglFt: 350, altFt: 1350};
  f.run(300, low); assert.equal(f.said.length, 0, 'not yet climbed out');
  f.run(10); f.run(40, low); f.run(10); assert.equal(f.said.length, 0, 'short');
  f.run(300, {...low, ...NEAR}); assert.equal(f.said.length, 0, 'near the field');
  f.run(120, i => ({aglFt: 500 - i * 4, altFt: 1500 - i * 6, vsFpm: -360})); assert.equal(f.said.length, 0, 'landing somewhere else');
  f.run(10);
  f.run(120, i => ({aglFt: 200 + i * 2, altFt: 1200 + i * 5, vsFpm: 300})); assert.equal(f.said.length, 0, 'climbing');
  f.run(10); f.run(300, low); f.run(10); f.run(100, low);
  assert.equal(f.said.length, 1); assert.match(f.said[0], /tief/);
});
test('the low remark does not repeat the request for more height before an exercise', () => {
  const f = lesson(); f.run(10);
  f.state.coaching.heightAsk = {key: '0:0', count: 1, at: 1e6 + 10000};
  f.run(280, {aglFt: 350, altFt: 1350}); assert.equal(f.said.length, 0);
  f.run(100, {aglFt: 350, altFt: 1350}); assert.equal(f.said.length, 1);
});
test('gusts before landing are mentioned once, without a number and only if the briefing did not', () => {
  const gusty = {...NEAR, aglFt: 1500, windKts: 14, windGustKts: 24}, calm = {...NEAR, aglFt: 1500};
  const f = lesson(); f.run(120, gusty); assert.equal(f.said.length, 0, 'not on the way home yet');
  f.state.flight.landingBriefDone = true;
  const g = lesson({homeward: true}); g.run(5, calm); g.run(15, gusty); g.run(5, calm); assert.equal(g.said.length, 0, 'one peak');
  g.run(200, {...gusty, windGustKts: 16}); assert.equal(g.said.length, 0, 'light');
  g.run(200, gusty); assert.equal(g.said.length, 1); assert.match(g.said[0], /böig/); assert.doesNotMatch(g.said[0], /\d/);
  const briefed = lesson({homeward: true}); briefed.run(200, gusty); assert.equal(briefed.said.length, 0);
});
test('a high sink rate is mentioned in time on final or not at all', () => {
  const steep = agl => ({...NEAR, aglFt: agl, altFt: agl, vsFpm: -1200});
  const f = lesson({homeward: true}); f.run(2, {...NEAR, aglFt: 900});
  f.run(10, i => steep(700 - i * 20));
  assert.equal(f.said.length, 0, 'still above the final segment');
  f.run(6, i => steep(490 - i * 20));
  assert.deepEqual(f.said, ['Sinkrate etwas reduzieren.']);
  assert.ok(phrases.known(f.said[0], 'de')); assert.deepEqual(speech.takeWatch(f.state), {kind: 'remark', key: 'sink'});
  assert.equal(speech.due({}, f.state, {kind: 'remark', key: 'sink'}, f.said[0]), true);
  f.state.coaching.sample = {...steep(300), vsFpm: -600}; assert.equal(speech.due({}, f.state, {kind: 'remark'}, ''), false, 'corrected');
  f.state.coaching.sample = steep(120); assert.equal(speech.due({}, f.state, {kind: 'remark'}, ''), false, 'too late');
  f.run(20, steep(300)); assert.equal(f.said.length, 1);
  const late = lesson({homeward: true}); late.run(2, {...NEAR, aglFt: 600}); late.run(12, i => steep(260 - i * 20)); assert.equal(late.said.length, 0, 'too late');
  const away = lesson({homeward: true}); away.run(20, {...steep(400), ...FAR}); assert.equal(away.said.length, 0, 'not at the field');
});
test('shared rules: silent in an exercise and right after speaking, one minute apart, most important first', () => {
  const both = {icePct: 0.1, tempC: -4, inCloud: true}, f = lesson(); f.run(90);
  f.raw.active = {phase: 'turn'}; f.run(200, both); f.raw.active = null;
  assert.equal(f.said.length, 0); f.run(14, both); assert.equal(f.said.length, 0, 'durations start again after the exercise');
  f.run(60, both, true); assert.equal(f.said.length, 0, 'speaking pause');
  f.run(1, both); assert.match(f.said[0], /Eis/); f.run(59, both); assert.equal(f.said.length, 1);
  f.run(1, both); assert.equal(f.said.length, 2); assert.match(f.said[1], /Wolken/);
  const g = lesson(); g.run(90); g.run(10, both); g.skip(600000); g.run(10, both); assert.equal(g.said.length, 0, 'a pause does not count');
});
test('every lesson has the sink rate sentence ready', () => {
  for (const type of ['turn_180', 'constant_bank_360', 'altitude_step_hold', 'stall_recovery'])
    assert.ok(phrases.forLesson({exercises: [{id: 'a', type, direction: 'climb'}]}).includes('Sinkrate etwas reduzieren.'));
  assert.deepEqual(phrases.forLesson({}), []);
});

test('in a real mission the instructor speaks these remarks and the sink rate call is immediate', async t => {
  const f = await fly(t, {required: 1}), cues = () => f.state().effects.filter(effect => effect.type === 'voice.poi').map(effect => effect.payload);
  await f.leg(0, 0.4); await f.turn(0.4);
  await f.h.run(70, {...LEVEL, ...at(0.4), inCloud: false, visKm: 40});
  await f.h.run(40, {...LEVEL, ...at(0.4), inCloud: true});
  assert.equal(f.said().filter(text => /Wolken/.test(text)).length, 1);
  const cloud = cues().find(cue => /Wolken/.test(cue.resolvedRecipe?.fallbackText)); assert.equal(cloud.priority, 'hint');
  await f.leg(0.4, 0.05);
  for (let i = 0; i < 40; i++) await f.h.run(1, {...LEVEL, ...at(0.05), aglFt: 900});
  for (let agl = 480; agl > 260; agl -= 20) await f.h.run(1, {...LEVEL, ...at(0.03), aglFt: agl, altFt: agl + 2000, vsFpm: -1200});
  const sink = cues().filter(cue => cue.resolvedRecipe?.fallbackText === 'Sinkrate etwas reduzieren.');
  assert.equal(sink.length, 1); assert.equal(sink[0].priority, 'urgent'); assert.deepEqual(sink[0].watch, {kind: 'remark', key: 'sink'});
});
test('the ice reading reaches the instructor through the mission runtime', async t => {
  const f = await fly(t, {required: 1});
  await f.leg(0, 0.4); await f.h.run(40, {...LEVEL, ...at(0.4), icePct: 0.1, tempC: -4});
  assert.equal(f.said().filter(text => /setzt sich Eis an/.test(text)).length, 1);
});
