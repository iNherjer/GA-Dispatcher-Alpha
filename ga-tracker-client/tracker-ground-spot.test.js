'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('./tracker-ground-spot');

// Kleiner Platz um 48.0/9.0: Piste Ost-West (Mittellinie), Rollweg A parallel 120 m noerdlich,
// Verbindung B nach Norden, Vorfeld noerdlich davon.
const M_LAT = 1 / 111195, M_LON = 1 / (111195 * Math.cos(48 * Math.PI / 180));
const at = (northM, eastM) => ({ lat: 48 + northM * M_LAT, lon: 9 + eastM * M_LON });
const features = [
  { cls: 'runway', ref: '09/27', type: 'line', parts: [[at(0, -600), at(0, 600)]] },
  { cls: 'taxiway', ref: 'A', type: 'line', parts: [[at(120, -500), at(120, 500)]] },
  { cls: 'taxiway', ref: '', type: 'line', parts: [[at(0, 300), at(120, 300)]] },
  { cls: 'taxiway', ref: 'B', type: 'line', parts: [[at(120, 0), at(250, 0)]] },
  { cls: 'apron', ref: '', type: 'polygon', outer: [true], parts: [[at(250, -100), at(250, 100), at(400, 100), at(400, -100), at(250, -100)]] }
];

test('classifies runway, named and unnamed taxiway, apron and open ground', () => {
  assert.deepEqual(pick(core.classify(features, at(5, -200))), { kind: 'runway', ref: '09/27' });
  assert.deepEqual(pick(core.classify(features, at(126, -300))), { kind: 'taxiway', ref: 'A' });
  assert.deepEqual(pick(core.classify(features, at(60, 305))), { kind: 'taxiway', ref: '' });
  assert.deepEqual(pick(core.classify(features, at(320, 40))), { kind: 'apron', ref: '' });
  assert.deepEqual(pick(core.classify(features, at(60, -300))), { kind: 'none', ref: '' });
  assert.equal(core.classify([], at(0, 0)).kind, 'none');
  assert.equal(core.classify(features, {}), null);
  const spot = core.classify(features, at(126, -300));
  assert.equal(spot.distM, 6);
  assert.equal(spot.runwayM, 126);
});

test('pickup point direction relative to heading', () => {
  const plane = at(0, 0);
  assert.deepEqual(core.relative(plane, 0, at(300, 0)), { distM: 300, clock: 12, side: 'vorn' });
  assert.deepEqual(core.relative(plane, 0, at(200, -200)), { distM: 283, clock: 11, side: 'links-vorn' });
  assert.deepEqual(core.relative(plane, 90, at(200, 0)), { distM: 200, clock: 9, side: 'links' });
  assert.deepEqual(core.relative(plane, 0, at(-100, 0)), { distM: 100, clock: 6, side: 'hinten' });
  assert.equal(core.relative(plane, null, at(10, 0)).clock, null);
});

test('pickup points from the arrival plan and spawned scene vehicles, never with labels', () => {
  const plan = { effects: { 'scene.arrival': { command: { lat: 48, lon: 9, hdg: 90, items: [
    { kind: 'arrival_person_1', label: 'Anna Beispiel', forwardM: 5, rightM: 0 },
    { kind: 'arrival_vehicle', role: 'vehicle.van', label: 'Transporter von Anna', forwardM: 100, rightM: 0 }] } } } };
  const [arrival] = core.pickupPoints({ plan });
  assert.equal(arrival.src, 'arrival_plan');
  assert.equal(arrival.kind, 'van');
  assert.equal(core.relative(at(0, 0), 90, arrival).distM, 100);
  assert.equal(JSON.stringify(arrival).includes('Anna'), false);
  // Aufgebaute Ankunftsszene ersetzt den Plananker; Personen zaehlen nicht.
  const spawned = core.pickupPoints({ plan, sceneObjects: [
    { kind: 'arrival_vehicle', role: 'vehicle.car', lat: 48.001, lon: 9.001, sceneKind: 'apt_arrival' },
    { kind: 'person_boarder_1', lat: 48.001, lon: 9.001, sceneKind: 'apt_arrival' }] });
  assert.deepEqual(spawned.map(point => `${point.src}:${point.kind}`), ['scene:car']);
  assert.deepEqual(core.pickupPoints({ sceneObjects: [{ kind: 'vehicle', lat: 48, lon: 9 }] }).map(point => point.kind), ['vehicle']);
});

function pick(spot) { return { kind: spot.kind, ref: spot.ref }; }
