'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Runs the real deboarding sequence from tracker.js on a virtual clock.
const source = fs.readFileSync(path.join(__dirname, 'tracker.js'), 'utf8');
const body = source.slice(source.indexOf('  const animateMissionSceneDeboarding = async'), source.indexOf('  const animateMissionSceneGroundVisit = async'));

function harness({ routeSent = true, farewellMs = 40000, gate = 'continue', clearAfterCancel = false } = {}) {
  let now = 0, nextId = 1;
  const timers = [], events = [], scenes = new Map();
  const at = (name, extra = '') => events.push({ name, at: now, extra });
  const later = (ms, fn) => timers.push({ due: now + ms, fn, order: timers.length });
  const sleep = ms => new Promise(resolve => later(ms, resolve));
  const context = {
    scenes, activeDeboardingScenes: new Set(), sleep, Date: { now: () => now }, setTimeout: (fn, ms) => later(ms, fn),
    MISSION_SCENE_VEHICLE_TITLE: 'Car', MISSION_SCENE_PERSON_TITLE: 'Person',
    debugLog: text => at('log', text), trackerLog() {}, sendAck: ack => at(ack.type === 'mission_scene_deboarding_ack' ? 'ack' : ack.stage, ack.status + ':' + (ack.error || '')),
    clampInt: (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v)))),
    resolveDoorProfile: () => ({}), commandBoardingPath: () => true,
    buildBoardingPath: () => [{ forwardM: 10, rightM: 5 }, { forwardM: 0, rightM: 0 }],
    normalizeGroupSequenceCommand: () => ({ enabled: false }), isPickupVehicleObject: () => false, isGroupPickupVehicleObject: () => false,
    vehicleParkPoint: () => ({ forwardM: 10, rightM: 5 }), defaultVehicleDeparturePath: () => [{ forwardM: 10, rightM: 5 }, { forwardM: 60, rightM: 5 }],
    buildRelativeSceneRoute: (c, r, route, fallback) => route || fallback, relativeScenePoint: (base, point) => point,
    sceneBaseFromCommand: () => ({ altFt: 0 }), buildTitleCandidates: title => [title], headingBetweenOffsets: () => 0,
    spawnSceneObjectFromPlan: async (scene, plan) => { at('spawn', plan.kind); return { objectId: nextId++, kind: plan.kind }; },
    sendWaypointRoute: () => routeSent || nextId > 2, pathDistanceM: () => 50, teleportObject: () => at('teleport'),
    holdVehicleAtPoint: () => at('parked'), setObjectParkingBrake() {},
    setUserAircraftDoor: async open => at(open ? 'door-open' : 'door-close'), startUserAircraftDoorOpenHold: () => () => {},
    waitForDeboardingContinuation: () => new Promise(resolve => later(farewellMs, () => { at('farewell-end'); resolve({ action: gate, reason: gate }); })),
    cancelDeboardingContinuationsForScene() {}, personWalkSpeedKts: (obj, kts) => kts, planPickupReception: () => [],
    evaluateGroupSequenceCompletion: () => ({ complete: true }), groupLateralOffsetM: () => 0, clearScene: async () => {},
    removeSceneObject: (rec, obj) => { at('remove', obj.kind); rec.objects = rec.objects.filter(entry => entry !== obj); }
  };
  vm.createContext(context);
  vm.runInContext(`${body}\nglobalThis.run = animateMissionSceneDeboarding;`, context);
  return {
    async play() {
      let done = false;
      const flush = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
      const finished = context.run({ sceneId: 's', commandId: 'c', missionId: 'm', openDoor: true, coordinateFarewell: true, passengerCount: 1 })
        .then(() => { done = true; if (clearAfterCancel) scenes.delete('s'); });
      await flush();
      while (timers.length) {
        timers.sort((a, b) => a.due - b.due || a.order - b.order);
        const timer = timers.shift(); now = timer.due; timer.fn(); await flush();
      }
      await finished; assert.equal(done, true);
      return { events, time: name => events.find(event => event.name === name)?.at, spawn: kind => events.find(event => event.name === 'spawn' && event.extra === kind)?.at };
    }
  };
}

test('farewell and door start at once while the vehicle is still driving up', async () => {
  const run = await harness().play();
  assert.equal(run.time('cue'), 0);
  assert.ok(run.time('door-open') < 1000);
  assert.ok(run.time('parked') > 10000);
  assert.ok(run.time('farewell-end') > run.time('parked'));
  assert.equal(run.spawn('person_deboard_1'), run.time('farewell-end'), 'no extra wait once the vehicle stands');
  assert.equal(run.events.find(event => event.name === 'ack').extra, 'ok:');
});

test('a short farewell still waits for the parked vehicle, with the door open', async () => {
  const run = await harness({ farewellMs: 3000 }).play();
  assert.ok(run.time('farewell-end') < run.time('parked'));
  assert.equal(run.spawn('person_deboard_1'), run.time('parked'));
  assert.ok(run.time('door-close') > run.spawn('person_deboard_1'));
});

test('a vehicle that takes no route is placed at the pickup point', async () => {
  const run = await harness({ routeSent: false, farewellMs: 3000 }).play();
  assert.equal(run.time('teleport'), 600);
  assert.equal(run.time('parked'), 600);
});

test('cancelling during the drive answers at once and never touches a cleared vehicle', async () => {
  const cleared = await harness({ farewellMs: 3000, gate: 'cancel', clearAfterCancel: true }).play();
  assert.equal(cleared.time('ack'), 3000);
  assert.equal(cleared.events.find(event => event.name === 'ack').extra, 'error:cancel');
  assert.equal(cleared.spawn('person_deboard_1'), undefined);
  assert.equal(cleared.time('parked'), undefined);
  const kept = await harness({ farewellMs: 3000, gate: 'cancel' }).play();
  assert.ok(kept.time('parked') > 10000, 'a remaining vehicle still parks');
});
