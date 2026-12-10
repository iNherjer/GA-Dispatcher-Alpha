'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createPilotWeightPreparation } = require('./tracker-pilot-weight');
const payloadCore = require('../mission-payload-core');

const aircraft = { title: 'Test Aircraft' };
function snapshot(extra = {}) {
  return {
    aircraft, payloadAdapter: 'msfs_payload_stations', pilotStationName: 'TT:MENU.PAYLOAD.PILOT',
    payloadStationCount: 2, onGround: true, groundSpeedKts: 0,
    stations: [{ index: 1, weightLbs: 170 }, { index: 2, weightLbs: 42 }],
    totalWeightLbs: 2200, payloadWeightLbs: 212,
    ...extra
  };
}

function fixture(before, options = {}) {
  const calls = [];
  let live = before;
  const prepare = createPilotWeightPreparation({
    readWeightKg: async () => Object.hasOwn(options, 'kg') ? options.kg : 80,
    readSnapshot: async () => structuredClone(live),
    writePilot: async (pilot, weight) => {
      calls.push({ character: pilot.character, weight });
      if (options.overridden) return;
      live = {
        ...live,
        totalWeightLbs: options.staleTotal ? live.totalWeightLbs : live.totalWeightLbs + weight - pilot.weightLbs,
        stations: [{ index: 1, weightLbs: weight }, ...live.stations.slice(1)]
      };
      if (live.pa24) live.pa24.characterWeights[pilot.character] = weight;
    },
    sleep: async () => {}
  });
  return { calls, prepare };
}

test('standard preflight sets only the confirmed pilot weight and uses actual W&B readback', async () => {
  const { calls, prepare } = fixture(snapshot());
  const result = await prepare(4);
  assert.deepEqual(calls, [{ character: null, weight: 176.4 }]);
  assert.equal(result.pilotWeightStatus, 'applied');
  assert.equal(result.stations[1].weightLbs, 42);
  assert.equal(result.totalWeightLbs, 2206.4);
  assert.equal(payloadCore.projectOutcome({ weightAndBalance: result }).presentation.summary.pilotWeightLbs, 176.4);
});

test('PA24 writes the live pilot character alone and rejects a shared character', async () => {
  const pa24 = { seats: { 1: 2, 2: 3 }, characterWeights: { 2: 170, 3: 42 } };
  const input = snapshot({ payloadAdapter: payloadCore.PA24_ADAPTER, pa24 });
  const verified = fixture(structuredClone(input));
  assert.equal((await verified.prepare(2)).pilotWeightStatus, 'applied');
  assert.deepEqual(verified.calls, [{ character: 2, weight: 176.4 }]);

  input.pa24.seats[2] = 2;
  const ambiguous = fixture(input);
  assert.equal((await ambiguous.prepare(2)).pilotWeightStatus, 'station_unconfirmed');
  assert.deepEqual(ambiguous.calls, []);
});

test('blank profile, unconfirmed station and airborne aircraft never write the pilot', async () => {
  const scenarios = [
    fixture(snapshot(), { kg: null }),
    fixture(snapshot({ pilotStationName: 'Cargo' })),
    fixture(snapshot({ onGround: false })),
    fixture(snapshot({ groundSpeedKts: 4 }))
  ];
  for (const { calls, prepare } of scenarios) {
    assert.equal((await prepare(2)).stations[0].weightLbs, 170);
    assert.deepEqual(calls, []);
  }
});

test('aircraft overrides or stale total weights leave an unverified outcome', async () => {
  for (const options of [{ overridden: true }, { staleTotal: true }]) {
    const { prepare } = fixture(snapshot(), options);
    const result = await prepare(2);
    assert.equal(result.pilotWeightStatus, 'unverified');
    assert.equal(result.totalWeightLbs, 2200);
  }
});

test('carryover replaces just the pilot contribution in an older aircraft baseline', () => {
  const baseline = snapshot({ pilotStationName: undefined });
  const live = snapshot({
    pilotWeightStatus: 'applied',
    stations: [{ index: 1, weightLbs: 180 }, { index: 2, weightLbs: 130 }]
  });
  const updated = payloadCore.carryPilotWeight(baseline, live);
  assert.deepEqual(updated.stations, [{ index: 1, weightLbs: 180 }, { index: 2, weightLbs: 42 }]);
  assert.equal(updated.totalWeightLbs, 2210);
  assert.equal(updated.payloadWeightLbs, 222);
  assert.equal(baseline.stations[0].weightLbs, 170);
});

test('PA24 replacement plans reserve a nondefault pilot character for the pilot', () => {
  const baseline = snapshot({
    payloadAdapter: payloadCore.PA24_ADAPTER, payloadStationCount: 5,
    stations: [170, 0, 0, 0, 0].map((weightLbs, i) => ({ index: i + 1, weightLbs })),
    pa24: { seats: { 1: 2 }, characterWeights: { 2: 170 }, grossWeightLbs: 3000 }
  });
  const plan = payloadCore.buildPlanFromManifest({
    items: [{ id: 'guest', itemType: 'passenger', status: 'loaded', weightLbs: 150 }]
  }, baseline, { replaceNonPilotPayload: true });
  assert.equal(plan.pa24State.pilotCharacter, 2);
  assert.notEqual(plan.pa24State.seats[2], 2);
  assert.equal(plan.pa24State.characterWeights[plan.pa24State.seats[2]], 150);
});

test('overlapping prepares share one pilot write', async () => {
  const { calls, prepare } = fixture(snapshot());
  const first = prepare(5);
  const second = prepare(5);
  assert.equal(first, second);
  assert.equal((await second).pilotWeightStatus, 'applied');
  assert.equal(calls.length, 1);
});
