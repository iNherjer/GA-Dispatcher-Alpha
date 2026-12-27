'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {LEVER_VARS, createAircraftLevers} = require('./tracker-aircraft-levers.js');
const ALL = {flapsAvailable: 1, flapsHandle: 0, gearRetractable: 1, gearFloats: 0, gearHandle: 1, autopilot: 0};
function rig() { let now = 0; const logs = [], levers = createAircraftLevers({log: line => logs.push(line)});
  return {logs, see: (extra = {}, rest = {}) => levers.observe({extra: {...ALL, ...extra}, onGround: false, surfaceType: 4, now: now += 3000, ...rest})}; }

test('the gear counts only after it was seen down, and only for a retractable gear on wheels', () => {
  const f = rig(); assert.equal(f.see({gearHandle: 0}).gearUp, null, 'never moved');
  assert.equal(f.see().gearUp, false); assert.equal(f.see({gearHandle: 0}).gearUp, true); assert.equal(f.see({gearHandle: 0.5}).gearUp, false);
  for (const extra of [{gearRetractable: 0}, {gearRetractable: null}, {gearFloats: 1}, {gearFloats: null}, {gearHandle: null}, {gearHandle: 100}])
    { const g = rig(); g.see({...extra, gearHandle: 1}); assert.equal(g.see({gearHandle: 0, ...extra}).gearUp, null, JSON.stringify(extra)); }
});
test('over water or after a start from water the gear stays silent', () => {
  const f = rig(); f.see(); assert.equal(f.see({gearHandle: 0}, {surfaceType: 2}).gearUp, null); assert.equal(f.see({gearHandle: 0}, {surfaceType: null}).gearUp, null);
  assert.equal(f.see({gearHandle: 0}).gearUp, true);
  f.see({}, {onGround: true, surfaceType: 2}); assert.equal(f.see({gearHandle: 0}).gearUp, null);
});
test('flaps: proven by movement, unknown without a plausible value, forgotten with another aircraft', () => {
  const f = rig(); assert.deepEqual([f.see().flaps, f.see().flapsProven], ['up', false]);
  const set = f.see({flapsHandle: 0.33}); assert.deepEqual([set.flaps, set.flapsProven], ['set', true]);
  assert.equal(f.see({flapsHandle: null}).flapsProven, true); assert.equal(f.see({flapsHandle: 0}).flapsProven, true);
  assert.equal(f.see({gearRetractable: 0}).flapsProven, false);
  assert.equal(f.see({flapsAvailable: 0}).flaps, null); assert.equal(f.see({flapsHandle: 40}).flaps, null); assert.equal(f.see({autopilot: null}).autopilot, null);
});
test('the parking brake is proven only after it changed', () => {
  const f = rig(), see = parkingBrake => f.see({}, {parkingBrake}).brakeProven;
  assert.deepEqual([see(true), see(null), see(true), see(false), see(true)], [false, false, false, true, true]);
});
test('one log line at the start and at every change', () => {
  const f = rig(); f.see(); f.see(); f.see({gearHandle: 0}); f.see({gearHandle: 0});
  assert.equal(f.logs.length, 2); assert.match(f.logs[0], /^AIRCRAFT_LEVERS flapsAvailable=1 flaps=0 retractable=1 floats=0 gear=1 autopilot=0 surface=4$/);
  assert.equal(new Set(LEVER_VARS.map(item => item.key)).size, 6);
});
