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
test('icing conditions: a warning about the danger, never a claim that ice is there', () => {
  for (const [patch, place] of [[{inCloud: true}, /in Wolken/], [{precipActive: true}, /im Niederschlag/]]) for (const icePct of [0, null, 0.3]) {
    const f = lesson(); f.run(120, {tempC: -5, icePct}); assert.equal(f.said.length, 0, 'cold and dry');
    // 0.3 von Anfang an: nie eisfrei gesehen, also kein Beleg
    f.run(400, {tempC: -5, icePct, ...patch}); assert.equal(f.said.length, 1); assert.match(f.said[0], /kann sich/); assert.match(f.said[0], place);
    assert.doesNotMatch(f.said[0], /setzt sich Eis an/); assert.match(f.facts(), /weißt du daraus nicht/);
  }
  for (const tempC of [5, -30, null]) { const f = lesson(); f.run(300, {tempC, precipActive: true}); assert.equal(f.said.length, 0, String(tempC)); }
  const unknown = lesson(); unknown.run(300, {tempC: -5, inCloud: null, precipActive: null, icePct: null}); assert.equal(unknown.said.length, 0);
  const real = lesson(); real.run(60, {tempC: -5}); real.run(60, {tempC: -5, inCloud: true, visKm: 3}); real.run(60, {tempC: -5, inCloud: true, visKm: 3, icePct: 0.1});
  assert.equal(real.said.length, 2); assert.match(real.said[1], /setzt sich Eis an/);
});
test('flying into cloud is mentioned once, also when the simulator reports excellent visibility', () => {
  const f = lesson();
  f.run(90); f.run(10, {inCloud: true, visKm: 138}); f.run(30);
  assert.equal(f.said.length, 0, 'a short cloud');
  f.run(100, {inCloud: true, visKm: 138}); f.run(120); f.run(100, {inCloud: true});
  assert.equal(f.said.length, 1); assert.match(f.said[0], /Ich glaube.*Wolken/, 'cloud and good visibility contradict each other'); assert.match(f.facts(), /sicher bist du dir nicht/);
  const clear = lesson(); clear.run(90); clear.run(100, {inCloud: true, visKm: 1}); assert.match(clear.said.join(), /^Wir sind in den Wolken/); assert.match(clear.facts(), /in Wolken geflogen/);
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
const LEVERS = {flaps: 'up', flapsProven: true, brakeProven: true, gearUp: false, autopilot: null}, GROUND = {...HOME, onGround: true, onRunway: false, aglFt: 0, gsKts: 0, hdg: 0, windDeg: 0, parkingBrake: false};
const FINAL = {...NEAR, aglFt: 500, altFt: 500, vsFpm: -500}, lev = patch => ({levers: {...LEVERS, ...patch}});
const flying = options => { const f = lesson(options); f.run(3, GROUND); return f; };
test('flaps still set on the way out are mentioned once, not close to the field, unproven or on the way back', () => {
  const out = {...FAR, ...lev({flaps: 'set'})};
  const f = flying(); f.run(100, {...NEAR, ...lev({flaps: 'set'})}); f.run(14, out); assert.equal(f.said.length, 0);
  f.run(200, out); assert.equal(f.said.length, 1); assert.match(f.said[0], /Klappen sind noch gesetzt/);
  for (const [patch, homeward] of [[lev({flaps: 'set', flapsProven: false})], [lev()], [{}], [lev({flaps: 'set'}), true]]) { const g = flying({homeward}); g.run(200, {...FAR, ...patch}); assert.equal(g.said.length, 0); }
  const back = flying(); back.run(5, {lat: 48.5, lon: 8}); back.run(100, i => ({...lev({flaps: 'set'}), lat: 48.3 - i * 0.001, lon: 8})); assert.equal(back.said.length, 0);
});
test('flaps on final: a question, more careful when the lever is not proven', () => {
  const f = lesson({homeward: true}); f.run(5, {...FINAL, aglFt: 900, ...lev()}); assert.equal(f.said.length, 0); f.run(100, {...FINAL, ...lev()});
  assert.deepEqual(f.said, ['Die Klappen sind noch eingefahren. Soll das so bleiben?']);
  const g = lesson({homeward: true}); g.run(100, {...FINAL, ...lev({flapsProven: false})}); assert.deepEqual(g.said, ['Hast du an die Klappen gedacht?']); assert.match(g.facts(), /nicht sicher/);
  const set = lesson({homeward: true}); set.run(100, {...FINAL, ...lev({flaps: 'set'})}); set.run(100, {...FINAL, ...lev({flaps: null})}); assert.equal(set.said.length, 0);
});
test('gear up on approach is called at once and a second time low down, never unknown or on departure', () => {
  const up = lev({gearUp: true, flaps: 'set'}), high = {...FINAL, aglFt: 900, ...up};
  const f = lesson({homeward: true}); f.run(100, high); assert.deepEqual(f.said, ['Das Fahrwerk ist noch eingefahren.']);
  assert.deepEqual(speech.takeWatch(f.state), {kind: 'remark', key: 'gear'}); const watch = {kind: 'remark', key: 'gear'};
  assert.equal(speech.due({}, f.state, watch, ''), true);
  f.run(100, {...high, aglFt: 450}); assert.equal(f.said.length, 2);
  f.state.coaching.sample = {...high, ...lev()}; assert.equal(speech.due({}, f.state, watch, ''), false);
  for (const gearUp of [false, null]) { const g = lesson({homeward: true}); g.run(100, {...FINAL, ...lev({gearUp, flaps: 'set'})}); assert.equal(g.said.length, 0); }
  const start = flying(); start.run(120, {...NEAR, aglFt: 800, vsFpm: 500, ...up}); assert.equal(start.said.length, 0);
  start.run(90, {...FAR, ...lev({gearUp: true})}); start.run(10, {...high, vsFpm: -400}); assert.equal(start.said.length, 1, 'short circuit without a landing brief');
});
test('the stall warning counts only shortly after takeoff', () => {
  const stall = {...NEAR, aglFt: 300, stallState: true};
  const f = flying(); f.run(20, {...stall, stallState: false}); f.run(1, stall); assert.equal(f.said.length, 0); f.run(5, stall); assert.deepEqual(f.said, ['Anstellwinkel reduzieren.']);
  const late = flying(); late.run(200); late.run(60, stall); assert.equal(late.said.length, 0);
  const air = lesson(); air.run(60, stall); assert.equal(air.said.length, 0, 'no takeoff seen');
});
test('a steep turn low on the approach is called, elsewhere not', () => {
  const steep = {...NEAR, aglFt: 500, bankDeg: -42};
  const f = lesson({homeward: true}); f.run(2, steep); f.run(1, {...steep, bankDeg: 30}); assert.equal(f.said.length, 0); f.run(10, steep); assert.deepEqual(f.said, ['Etwas weniger Querneigung.']);
  const g = lesson(); g.run(60, steep); const high = lesson({homeward: true}); high.run(60, {...steep, aglFt: 1500}); assert.equal(g.said.length + high.said.length, 0);
});
test('on the ground before takeoff: parking brake, taxi speed and wind; a normal departure stays silent', () => {
  const calm = lesson(); calm.run(30, {...GROUND, parkingBrake: true}); calm.run(200, {...GROUND, gsKts: 15}); calm.run(20, {...GROUND, onRunway: true, windKts: 10});
  calm.run(30, i => ({...GROUND, gsKts: i * 3})); assert.equal(calm.said.length, 0, 'even when the runway is not recognised');
  const stuck = lesson(); stuck.run(60, {...GROUND, gsKts: 8, parkingBrake: true}); assert.deepEqual(stuck.said, ['Ist die Parkbremse gelöst?']); assert.match(stuck.facts(), /nicht sicher/);
  const brake = lesson(); brake.run(60, {...GROUND, gsKts: 8, parkingBrake: true, ...lev()}); assert.deepEqual(brake.said, ['Die Parkbremse ist noch gesetzt.']);
  const fast = lesson(); fast.run(100, {...GROUND, gsKts: 30}); assert.equal(fast.said.length, 1); assert.match(fast.said[0], /schnell/);
  const wind = (windDeg, windKts) => { const f = lesson(); f.run(60, {...GROUND, onRunway: true, windDeg, windKts}); return f.said.join(); };
  assert.match(wind(180, 9), /Rückenwind/); assert.match(wind(90, 15), /Seite/); assert.equal(wind(0, 25) + wind(180, 5) + wind(90, 8), '');
  const landed = lesson(); landed.run(3, GROUND); landed.run(5, NEAR); landed.run(60, {...GROUND, gsKts: 30, parkingBrake: true}); assert.equal(landed.said.length, 0, 'after the landing');
});
test('steady flying by hand is praised once, not with the autopilot or when unknown', () => {
  const by = autopilot => ({hdg: 90, ...lev({autopilot})});
  const f = lesson(); f.run(235, by(false)); assert.equal(f.said.length, 0); f.run(600, by(false)); assert.equal(f.said.length, 1); assert.match(f.said[0], /Schön geflogen/);
  const g = lesson(); g.run(400, by(true)); g.run(400, by(null)); g.run(400, i => ({...by(false), altFt: 3000 + (i % 200)})); assert.equal(g.said.length, 0);
});
test('a gust remark does not hold back the sink rate call 20 seconds later', () => {
  const f = lesson({homeward: true}); f.run(5, {...NEAR, aglFt: 1500});
  for (let i = 0; i < 60 && !f.said.length; i++) f.run(1, {...NEAR, aglFt: 1000, windKts: 14, windGustKts: 24});
  assert.match(f.said.join(), /böig/);
  f.run(17, {...NEAR, aglFt: 700, vsFpm: -500}); f.run(5, i => ({...NEAR, aglFt: 480 - i * 20, vsFpm: -1200}));
  assert.equal(f.said.length, 2); assert.equal(f.said[1], 'Sinkrate etwas reduzieren.');
});
test('at most five remarks per flight, but gear and sink rate still come', () => {
  const f = lesson({homeward: true}); f.run(5, {...FINAL, aglFt: 900});
  f.state.coaching.remarks.said = {weather: {count: 1, cause: 'cloud'}, low: {count: 1}, brake: {count: 1}, taxi: {count: 1}, wind: {count: 1, cause: 'tail'}};
  f.run(100, {...FINAL, ...lev()}); assert.equal(f.said.length, 0);
  f.run(10, {...FINAL, ...lev({gearUp: true})}); assert.equal(f.said.length, 1);
  f.run(5, {...FINAL, aglFt: 400, vsFpm: -1200, ...lev()}); assert.equal(f.said.length, 2, 'without waiting a minute');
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
test('gear and taxi remarks reach the instructor through the mission runtime', async t => {
  const f = await fly(t, {required: 1}), count = pattern => f.said().filter(text => pattern.test(text)).length;
  await f.h.run(12, {...HOME, altFt: 2000, onGround: true, onRunway: false, gsKts: 30, hdg: 0}); assert.equal(count(/ziemlich schnell/), 1);
  await f.leg(0, 0.4); await f.turn(0.4); await f.leg(0.4, 0.05);
  await f.h.run(20, {...LEVEL, ...at(0.05), aglFt: 900, levers: {flaps: 'set', flapsProven: true, gearUp: true, autopilot: null}});
  assert.equal(count(/Fahrwerk ist noch/), 1);
});
test('the ice reading reaches the instructor through the mission runtime', async t => {
  const f = await fly(t, {required: 1});
  await f.leg(0, 0.4); await f.h.run(3, {...LEVEL, ...at(0.4), icePct: 0, tempC: -4}); await f.h.run(40, {...LEVEL, ...at(0.4), icePct: 0.1, tempC: -4});
  assert.equal(f.said().filter(text => /setzt sich Eis an/.test(text)).length, 1);
});
