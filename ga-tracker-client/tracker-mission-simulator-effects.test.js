'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  EFFECT_PLAN_SCHEMA,
  createTrackerMissionSimulatorEffects
} = require('./tracker-mission-simulator-effects.js');

function runWithPlan(overrides = {}) {
  return {
    missionId: 'mission-apt-1',
    runId: 'run-1',
    executionAuthority: 'tracker',
    resumeBundle: {
      executionEffectPlan: {
        schema: EFFECT_PLAN_SCHEMA,
        recipe: 'apt',
        missionId: 'mission-apt-1',
        sceneId: 'scene-mission-apt-1',
        cargoPlacement: { forwardM: 4, rightM: 5, altOffsetFt: 0.2 },
        effects: {
          'scene.prepare': {
            command: {
              type: 'mission_scene_spawn',
              sceneId: 'scene-mission-apt-1',
              lat: 1,
              lon: 2,
              altFt: 3,
              hdg: 4,
              items: [{ kind: 'person_boarder_1', objectTitle: 'Tarmac_Male' }]
            }
          },
          'scene.boarding': {
            command: {
              type: 'mission_scene_boarding',
              sceneId: 'scene-mission-apt-1',
              path: [
                { forwardM: 16, rightM: -8 },
                { forwardM: 4.5, rightM: 8.5 }
              ]
            }
          },
          'scene.deboarding': {
            command: {
              type: 'mission_scene_deboarding',
              sceneId: 'scene-mission-apt-1',
              path: [
                { forwardM: 4.5, rightM: 8.5 },
                { forwardM: 16, rightM: -8 }
              ]
            }
          },
          'scene.compliance_visit': {
            command: {
              type: 'mission_scene_ground_visit',
              sceneId: 'scene-mission-apt-1-authority-inspection',
              vehicleArrivalPath: [
                { forwardM: -24, rightM: 18 },
                { forwardM: 22, rightM: 12 }
              ],
              visitorPaths: [
                { id: 'one', path: [{ forwardM: 21, rightM: 11 }, { forwardM: 4.5, rightM: 8.5 }] },
                { id: 'two', path: [{ forwardM: 22, rightM: 13 }, { forwardM: 4.9, rightM: 4.5 }] }
              ]
            }
          }
        }
      }
    },
    ...overrides
  };
}

test('cargo transitions remove loaded objects and spawn unloaded objects through the tracker scene bridge', async () => {
  const activeRun = runWithPlan();
  const commands = [];
  const bridge = createTrackerMissionSimulatorEffects({
    authorityManager: { getActiveRun: () => activeRun },
    getLivePosition: () => ({ lat: 48.1, lon: 7.9, alt: 510, hdg: 90 }),
    dispatchCommand: command => {
      commands.push(command);
      return { ok: true, status: 'pending' };
    },
    acknowledgeEffect: () => ({ ok: true })
  });
  const item = {
    id: 'club-bag',
    itemType: 'cargo',
    sceneKind: 'cargo',
    label: 'Clubtasche',
    objectTitle: 'Cardboard',
    forwardM: 1,
    rightM: -2
  };
  const loaded = await bridge.dispatch({
    commandId: 'cargo-load-effect',
    missionId: activeRun.missionId,
    runId: activeRun.runId,
    effect: { type: 'scene.cargo_item_transition', payload: { action: 'load', itemId: item.id, manifestKey: 'manifest-a', item } }
  });
  assert.equal(loaded.status, 'pending');
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal(commands[0].type, 'mission_scene_object_remove');
  assert.equal(commands[0].allScenes, true);
  assert.equal(commands[0].itemIds[0], 'club-bag');
  bridge.handleAck({ type: 'mission_scene_object_remove_ack', commandId: 'cargo-load-effect', status: 'ok' });

  const unloaded = await bridge.dispatch({
    commandId: 'cargo-unload-effect',
    missionId: activeRun.missionId,
    runId: activeRun.runId,
    effect: { type: 'scene.cargo_item_transition', payload: { action: 'unload', itemId: item.id, manifestKey: 'manifest-a', item } }
  });
  assert.equal(unloaded.status, 'pending');
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal(commands[1].type, 'mission_scene_object_spawn');
  assert.equal(commands[1].sceneId, 'scene-mission-apt-1-cargo-unload');
  assert.equal(commands[1].items[0].forwardM, 5);
  assert.equal(commands[1].items[0].rightM, 3);
});

test('composer luggage pieces load and unload together with one object key per piece', async () => {
  const activeRun = runWithPlan();
  const commands = [];
  const bridge = createTrackerMissionSimulatorEffects({
    authorityManager: { getActiveRun: () => activeRun },
    getLivePosition: () => ({ lat: 48.1, lon: 7.9, alt: 510, hdg: 90 }),
    dispatchCommand: command => { commands.push(command); return { ok: true, status: 'pending' }; },
    acknowledgeEffect: () => ({ ok: true })
  });
  const item = {
    id: 'primary-cargo', itemType: 'cargo', sceneKind: 'cargo', label: 'Medienequipment', objectTitle: 'VFR Multitool Homebase Backpack',
    visualPieces: [
      { title: 'VFR Multitool Homebase Backpack', titleCandidates: ['VFR Multitool Homebase Backpack'], forwardM: 0, rightM: 0 },
      { title: 'VFR Multitool Homebase Hardcase Yellow Small', titleCandidates: ['VFR Multitool Homebase Hardcase Yellow Small'], forwardM: 0.7, rightM: 0.35 }
    ]
  };
  await bridge.dispatch({ commandId: 'group-load', missionId: activeRun.missionId, runId: activeRun.runId,
    effect: { type: 'scene.cargo_item_transition', payload: { action: 'load', itemId: item.id, manifestKey: 'manifest-a', item } } });
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal(commands[0].type, 'mission_scene_object_remove');
  assert.deepEqual(commands[0].objectKeys, ['mission-cargo:manifest-a:primary-cargo', 'mission-cargo:manifest-a:primary-cargo:p2']);
  bridge.handleAck({ type: 'mission_scene_object_remove_ack', commandId: 'group-load', status: 'ok' });

  await bridge.dispatch({ commandId: 'group-unload', missionId: activeRun.missionId, runId: activeRun.runId,
    effect: { type: 'scene.cargo_item_transition', payload: { action: 'unload', itemId: item.id, manifestKey: 'manifest-a', item } } });
  await new Promise(resolve => setTimeout(resolve, 200));
  const spawn = commands[1];
  assert.equal(spawn.type, 'mission_scene_object_spawn');
  assert.deepEqual(spawn.items.map(entry => [entry.objectKey, entry.objectTitle, entry.cargoItemId]), [
    ['mission-cargo:manifest-a:primary-cargo', 'VFR Multitool Homebase Backpack', 'primary-cargo'],
    ['mission-cargo:manifest-a:primary-cargo:p2', 'VFR Multitool Homebase Hardcase Yellow Small', 'primary-cargo']
  ]);
  assert.ok(Math.abs(spawn.items[1].forwardM - spawn.items[0].forwardM - 0.7) < 1e-9);
});

test('unloaded onboard equipment spawns with a random turn', async () => {
  const activeRun = runWithPlan();
  const commands = [];
  const bridge = createTrackerMissionSimulatorEffects({
    authorityManager: { getActiveRun: () => activeRun },
    getLivePosition: () => ({ lat: 48.1, lon: 7.9, alt: 510, hdg: 90 }),
    dispatchCommand: command => { commands.push(command); return { ok: true, status: 'pending' }; },
    acknowledgeEffect: () => ({ ok: true })
  });
  const item = { id: 'chocks', itemType: 'cargo', sceneKind: 'cargo.wheel_chocks', label: 'Radkeile', persistentEquipment: true, objectTitle: 'VFR Multitool Homebase Aircraft Wheel Chocks' };
  await bridge.dispatch({ commandId: 'chocks-unload', missionId: activeRun.missionId, runId: activeRun.runId,
    effect: { type: 'scene.cargo_item_transition', payload: { action: 'unload', itemId: item.id, manifestKey: 'manifest-a', aircraftSlot: 'PA-24', item } } });
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal(commands[0].type, 'mission_scene_object_spawn');
  assert.equal(commands[0].items.length, 1);
  assert.equal(commands[0].items[0].objectKey, 'aircraft-equipment:PA-24:chocks');
  assert.equal(commands[0].items[0].randomYawDeg, 180);
});

test('APT simulator effects reuse the prepared app command and force live tracker position plus stable IDs', async () => {
  let activeRun = runWithPlan();
  const commands = [];
  const acknowledgements = [];
  const bridge = createTrackerMissionSimulatorEffects({
    authorityManager: {
      getActiveRun: () => activeRun
    },
    getLivePosition: () => ({ lat: 48.123, lon: 11.456, alt: 1730, hdg: 271 }),
    dispatchCommand: command => {
      commands.push(command);
      return { ok: true, status: 'pending' };
    },
    acknowledgeEffect: request => {
      acknowledgements.push(request);
      return { ok: true };
    }
  });

  const dispatched = await bridge.dispatch({
    commandId: 'run-1:effect:prepare',
    missionId: activeRun.missionId,
    runId: activeRun.runId,
    effect: { type: 'scene.prepare' }
  });
  assert.equal(dispatched.status, 'pending');
  assert.equal(commands.length, 1);
  assert.deepEqual({
    type: commands[0].type,
    commandId: commands[0].commandId,
    missionId: commands[0].missionId,
    runId: commands[0].runId,
    lat: commands[0].lat,
    lon: commands[0].lon,
    altFt: commands[0].altFt,
    hdg: commands[0].hdg
  }, {
    type: 'mission_scene_spawn',
    commandId: 'run-1:effect:prepare',
    missionId: 'mission-apt-1',
    runId: 'run-1',
    lat: 48.123,
    lon: 11.456,
    altFt: 1730,
    hdg: 271
  });
  assert.equal(commands[0].items[0].kind, 'person_boarder_1');
  assert.equal(bridge.pendingCount(), 1);

  assert.equal(bridge.handleAck({
    type: 'mission_scene_spawn_ack',
    commandId: 'run-1:effect:prepare',
    status: 'ok'
  }), true);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(acknowledgements, [{
    effectId: 'run-1:effect:prepare',
    status: 'completed',
    simulatorAck: {
      type: 'mission_scene_spawn_ack',
      status: 'ok',
      error: null
    }
  }]);
  assert.equal(bridge.pendingCount(), 0);
});

test('boarding failures are terminal acknowledgements while unrelated ACKs remain untouched', async () => {
  const acknowledgements = [];
  const bridge = createTrackerMissionSimulatorEffects({
    authorityManager: { getActiveRun: () => runWithPlan() },
    getLivePosition: () => ({ lat: 48, lon: 11, altFt: 1500, hdg: 90 }),
    dispatchCommand: () => ({ ok: true, status: 'pending' }),
    acknowledgeEffect: request => acknowledgements.push(request)
  });
  await bridge.dispatch({
    commandId: 'effect-boarding',
    missionId: 'mission-apt-1',
    runId: 'run-1',
    effect: { type: 'scene.boarding' }
  });
  assert.equal(bridge.handleAck({ type: 'mission_scene_spawn_ack', commandId: 'effect-boarding', status: 'ok' }), false);
  assert.equal(bridge.pendingCount(), 1);
  assert.equal(bridge.handleAck({
    type: 'mission_scene_boarding_ack',
    commandId: 'effect-boarding',
    status: 'noop',
    error: 'no_scene'
  }), true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(acknowledgements[0].status, 'failed');
  assert.equal(acknowledgements[0].simulatorAck.error, 'no_scene');
});

test('deboarding uses the planned path with the current tracker position', async () => {
  const commands = [];
  const bridge = createTrackerMissionSimulatorEffects({
    authorityManager: { getActiveRun: () => runWithPlan() },
    getLivePosition: () => ({ lat: 48.3, lon: 8.5, altFt: 900, hdg: 180 }),
    dispatchCommand: command => {
      commands.push(command);
      return { ok: true, status: 'pending' };
    }
  });
  const result = await bridge.dispatch({
    commandId: 'effect-deboarding',
    missionId: 'mission-apt-1',
    runId: 'run-1',
    effect: { type: 'scene.deboarding' }
  });
  assert.equal(result.status, 'pending');
  assert.equal(commands.length, 1);
  assert.equal(commands[0].type, 'mission_scene_deboarding');
  assert.equal(commands[0].lat, 48.3);
  assert.equal(commands[0].lon, 8.5);
  assert.equal(commands[0].altFt, 900);
  assert.equal(commands[0].hdg, 180);
  assert.equal(commands[0].commandId, 'effect-deboarding');
});

test('coordinated deboarding forwards the cue stage and continues only with the original effect id', async () => {
  const commands = [];
  const stages = [];
  const bridge = createTrackerMissionSimulatorEffects({
    authorityManager: { getActiveRun: () => runWithPlan() },
    getLivePosition: () => ({ lat: 48.3, lon: 8.5, altFt: 900, hdg: 180 }),
    dispatchCommand: command => {
      commands.push(command);
      return { ok: true, status: command.type === 'mission_scene_deboarding' ? 'pending' : 'completed', sideEffect: true };
    },
    onStage: stage => stages.push(stage)
  });
  await bridge.dispatch({
    commandId: 'effect-deboarding-farewell',
    missionId: 'mission-apt-1',
    runId: 'run-1',
    effect: { type: 'scene.deboarding', payload: { coordinateFarewell: true } }
  });
  assert.equal(commands[0].coordinateFarewell, true);
  assert.equal(bridge.handleAck({
    type: 'mission_scene_deboarding_stage',
    commandId: 'effect-deboarding-farewell',
    stage: 'cue',
    status: 'ok'
  }), true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(stages.length, 1);
  assert.equal(stages[0].coordinateFarewell, true);
  assert.equal(stages[0].stage, 'cue');
  assert.equal(bridge.pendingCount(), 1);

  const continued = await bridge.dispatch({
    commandId: 'effect-farewell-continue',
    missionId: 'mission-apt-1',
    runId: 'run-1',
    effect: {
      type: 'scene.deboarding_continue',
      payload: { deboardingEffectId: 'effect-deboarding-farewell' }
    }
  });
  assert.equal(continued.status, 'completed');
  assert.equal(commands[1].type, 'mission_scene_deboarding_continue');
  assert.equal(commands[1].deboardingCommandId, 'effect-deboarding-farewell');
  assert.equal(commands[1].sceneId, 'scene-mission-apt-1');
});

test('compliance visit uses the App plan, forwards inspector arrival and releases the same visit', async () => {
  const commands = [];
  const stages = [];
  const acknowledgements = [];
  const bridge = createTrackerMissionSimulatorEffects({
    authorityManager: { getActiveRun: () => runWithPlan() },
    getLivePosition: () => ({ lat: 48.3, lon: 8.5, altFt: 900, hdg: 180 }),
    dispatchCommand: command => {
      commands.push(command);
      return { ok: true, status: command.type === 'mission_scene_ground_visit' ? 'pending' : 'completed', sideEffect: true };
    },
    onStage: stage => stages.push(stage),
    acknowledgeEffect: request => acknowledgements.push(request)
  });
  const visit = await bridge.dispatch({
    commandId: 'effect-compliance-visit',
    missionId: 'mission-apt-1',
    runId: 'run-1',
    effect: { type: 'scene.compliance_visit' }
  });
  assert.equal(visit.status, 'pending');
  assert.equal(commands[0].type, 'mission_scene_ground_visit');
  assert.equal(commands[0].lat, 48.3);
  assert.equal(commands[0].visitorPaths.length, 2);
  assert.equal(bridge.handleAck({
    type: 'mission_scene_ground_visit_stage',
    commandId: 'effect-compliance-visit',
    stage: 'visitors_at_aircraft',
    status: 'ok'
  }), true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(stages[0].stage, 'visitors_at_aircraft');
  assert.equal(acknowledgements.length, 0);

  const departure = await bridge.dispatch({
    commandId: 'effect-compliance-departure',
    missionId: 'mission-apt-1',
    runId: 'run-1',
    effect: { type: 'scene.compliance_departure' }
  });
  assert.equal(departure.status, 'completed');
  assert.equal(commands[1].type, 'mission_scene_ground_visit_release');
  assert.equal(commands[1].visitCommandId, 'effect-compliance-visit');
  assert.equal(commands[1].sceneId, 'scene-mission-apt-1-authority-inspection');

  assert.equal(bridge.handleAck({
    type: 'mission_scene_ground_visit_ack',
    commandId: 'effect-compliance-visit',
    status: 'ok'
  }), true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(acknowledgements[0].effectId, 'effect-compliance-visit');
  assert.equal(acknowledgements[0].status, 'completed');
});

test('unavailable compliance scene follows the App logical fallback instead of hard-locking', async () => {
  const activeRun = runWithPlan({ resumeBundle: {} });
  const bridge = createTrackerMissionSimulatorEffects({
    authorityManager: { getActiveRun: () => activeRun },
    getLivePosition: () => null
  });
  const result = await bridge.dispatch({
    commandId: 'effect-compliance-fallback',
    missionId: 'mission-apt-1',
    runId: 'run-1',
    effect: { type: 'scene.compliance_visit' }
  });
  assert.equal(result.ok, true);
  assert.equal(result.status, 'completed');
  assert.equal(result.logicalFallback, true);
});

test('invalid or missing effect plans never reach the simulator handler', async () => {
  let dispatchCount = 0;
  let activeRun = runWithPlan({ resumeBundle: {} });
  const bridge = createTrackerMissionSimulatorEffects({
    authorityManager: { getActiveRun: () => activeRun },
    getLivePosition: () => ({ lat: 48, lon: 11 }),
    dispatchCommand: () => {
      dispatchCount += 1;
      return { ok: true };
    }
  });
  const missing = await bridge.dispatch({
    commandId: 'effect-1',
    missionId: 'mission-apt-1',
    runId: 'run-1',
    effect: { type: 'scene.prepare' }
  });
  assert.equal(missing.error, 'mission_apt_effect_plan_missing');

  activeRun = runWithPlan();
  activeRun.resumeBundle.executionEffectPlan.effects['scene.prepare'].command.type = 'mission_scene_clear_all';
  const invalid = await bridge.dispatch({
    commandId: 'effect-2',
    missionId: 'mission-apt-1',
    runId: 'run-1',
    effect: { type: 'scene.prepare' }
  });
  assert.equal(invalid.error, 'mission_apt_effect_command_invalid');
  assert.equal(dispatchCount, 0);
});

test('close effect completes without a simulator scene command', async () => {
  const bridge = createTrackerMissionSimulatorEffects({
    authorityManager: { getActiveRun: () => runWithPlan() }
  });
  assert.deepEqual(await bridge.dispatch({
    commandId: 'effect-close',
    missionId: 'mission-apt-1',
    runId: 'run-1',
    effect: { type: 'mission.close_requested' }
  }), {
    ok: true,
    status: 'completed',
    sideEffect: false,
    commandId: 'effect-close'
  });
});

test('smoke effects retain a canonical fire payload and settle through their own ACKs', async () => {
  const run = runWithPlan();
  run.resumeBundle.executionEffectPlan.effects['smoke.spawn'] = { command: {
    type: 'mission_smoke_spawn', lat: 48.2, lon: 8.2, altFt: 940, hdg: 0,
    objectTitle: 'Chimney_Smoke_V1', fireObjectTitle: 'VO_Fire_R1_40',
    sites: [{ siteId: 'smoke-1', lat: 48.2, lon: 8.2, altFt: 940, count: 3 }],
    fireSites: [{ siteId: 'fire-1', lat: 48.2002, lon: 8.2002, altFt: 942 }]
  } };
  run.resumeBundle.executionEffectPlan.effects['smoke.clear'] = { command: { type: 'mission_smoke_clear' } };
  const commands = [], acknowledgements = [];
  const bridge = createTrackerMissionSimulatorEffects({ authorityManager: { getActiveRun: () => run },
    getLivePosition: () => ({ lat: 1, lon: 2, altFt: 3, hdg: 4 }),
    dispatchCommand: command => { commands.push(command); return { ok: true, status: 'pending' }; },
    acknowledgeEffect: ack => { acknowledgements.push(ack); return { ok: true }; } });
  assert.equal((await bridge.dispatch({ commandId: 'smoke-spawn', missionId: run.missionId, runId: run.runId,
    effect: { type: 'smoke.spawn' } })).status, 'pending');
  assert.equal(commands[0].type, 'mission_smoke_spawn');
  assert.deepEqual([commands[0].lat, commands[0].lon, commands[0].altFt], [48.2, 8.2, 940], 'target must not move to the live aircraft');
  assert.deepEqual(commands[0].sites, run.resumeBundle.executionEffectPlan.effects['smoke.spawn'].command.sites);
  bridge.handleAck({ type: 'mission_smoke_spawn_ack', commandId: 'smoke-spawn', status: 'ok' });
  assert.equal((await bridge.dispatch({ commandId: 'smoke-clear', missionId: run.missionId, runId: run.runId,
    effect: { type: 'smoke.clear' } })).status, 'pending');
  bridge.handleAck({ type: 'mission_smoke_clear_ack', commandId: 'smoke-clear', status: 'noop' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(acknowledgements.map(ack => [ack.effectId, ack.status]), [['smoke-spawn', 'completed'], ['smoke-clear', 'completed']]);
});

test('smoke template fails closed when a site has no altitude', () => {
  const plan = { effects: { 'smoke.spawn': { command: { type: 'mission_smoke_spawn', sites: [{ lat: 48.2, lon: 8.2 }] } } } };
  assert.equal(require('./tracker-mission-simulator-effects.js').smokeTemplateFor(plan, 'smoke.spawn'), null);
  plan.effects['smoke.spawn'].command.sites[0] = { lat: '48.2', lon: 8.2, altFt: 900 };
  assert.equal(require('./tracker-mission-simulator-effects.js').smokeTemplateFor(plan, 'smoke.spawn'), null);
});

test('cargo coalesces desired state for 180 ms per object, without blocking another object', async () => {
  const activeRun = runWithPlan();
  const timers = new Map(), commands = [], acks = [];
  let seq = 0;
  const bridge = createTrackerMissionSimulatorEffects({
    authorityManager: { getActiveRun: () => activeRun },
    getLivePosition: () => ({ lat: 48, lon: 8 }),
    setTimeout: (callback, delay) => { assert.equal(delay, 180); timers.set(++seq, callback); return seq; },
    clearTimeout: id => timers.delete(id),
    dispatchCommand: command => { commands.push(command); return { ok: true, status: 'pending' }; },
    acknowledgeEffect: ack => { acks.push(ack); return { ok: true }; }
  });
  const send = (commandId, itemId, action) => bridge.dispatch({ commandId, missionId: activeRun.missionId, runId: activeRun.runId,
    effect: { type: 'scene.cargo_item_transition', payload: { itemId, action, item: { id: itemId }, manifestKey: 'manifest' } } });
  await send('load-a', 'a', 'load');
  await send('unload-a', 'a', 'unload');
  await send('load-b', 'b', 'load');
  assert.equal(commands.length, 0);
  assert.equal(timers.size, 2);
  assert.equal(acks[0].effectId, 'load-a');
  assert.equal(acks[0].simulatorAck.status, 'superseded');
  for (const callback of [...timers.values()]) await callback();
  assert.deepEqual(commands.map(command => command.type), ['mission_scene_object_spawn', 'mission_scene_object_remove']);
  assert(commands[0].objectRevision < commands[1].objectRevision);
  assert.equal(commands[0].items[0].objectRevision, commands[0].objectRevision);
  bridge.cancelPending();
});

test('manual passenger command preserves recipe and waits 70 seconds before rollback ACK', async () => {
  const run = runWithPlan();
  run.resumeBundle.executionEffectPlan.manualPassengerCommands = [{ itemId: 'pax', operation: 'reload', command: {
    type: 'mission_scene_manual_pax', action: 'load', sceneId: 'scene-unloaded',
    doorOpenWaitMs: 2000, doorCloseWaitMs: 1000, boardingPoint: { forwardM: 4, rightM: 8 },
    personKind: 'unloaded_pax', personTitle: 'Tarmac_Female'
  } }];
  const commands = [], acks = []; let timeout;
  const bridge = createTrackerMissionSimulatorEffects({ authorityManager: { getActiveRun: () => run }, now: () => 100000,
    getLivePosition: () => ({ lat: 48, lon: 8, hdg: 90 }),
    setTimeout: (callback, delay) => { assert.equal(delay, 70000); timeout = callback; return 1; }, clearTimeout() {},
    dispatchCommand: command => { commands.push(command); return { ok: true, status: 'pending' }; },
    acknowledgeEffect: ack => { acks.push(ack); return { ok: true }; }
  });
  const request = { commandId: 'manual-pax', missionId: run.missionId, runId: run.runId,
    effect: { type: 'scene.manual_pax', payload: { itemId: 'pax', operation: 'reload', requestedAt: 100000 } } };
  assert.equal((await bridge.dispatch(request)).status, 'pending');
  await bridge.dispatch(request);
  assert.equal(commands.length, 1, 'duplicate dispatch cannot animate twice');
  assert.equal(commands[0].doorOpenWaitMs, 2000);
  assert.equal(commands[0].doorCloseWaitMs, 1000);
  timeout();
  assert.equal(acks[0].status, 'failed');
  assert.equal(acks[0].simulatorAck.error, 'manual_pax_timeout');
  assert.equal(bridge.handleAck({ type: 'mission_scene_manual_pax_ack', commandId: 'manual-pax', status: 'ok' }), false);
});

test('client-batched cargo dispatches without a second debounce and retains revision/supersession guards', async () => {
  const activeRun = runWithPlan();
  const timers = new Map(), commands = [], acks = [];
  let seq = 0;
  const bridge = createTrackerMissionSimulatorEffects({
    authorityManager: { getActiveRun: () => activeRun },
    getLivePosition: () => ({ lat: 48, lon: 8 }),
    setTimeout: (callback, delay) => { assert.equal(delay, 0); timers.set(++seq, callback); return seq; },
    clearTimeout: id => timers.delete(id),
    dispatchCommand: command => { commands.push(command); return { ok: true, status: 'pending' }; },
    acknowledgeEffect: ack => { acks.push(ack); return { ok: true }; }
  });
  const send = (commandId, itemId, action) => bridge.dispatch({ commandId, missionId: activeRun.missionId, runId: activeRun.runId,
    effect: { type: 'scene.cargo_item_transition', payload: { itemId, action, coalesced: true, item: { id: itemId }, manifestKey: 'manifest' } } });
  await send('load-a', 'a', 'load');
  await send('unload-a', 'a', 'unload');
  await send('load-b', 'b', 'load');
  assert.equal(commands.length, 0);
  assert.equal(timers.size, 2);
  assert.equal(acks[0].effectId, 'load-a');
  assert.equal(acks[0].simulatorAck.status, 'superseded');
  for (const callback of [...timers.values()]) await callback();
  assert.deepEqual(commands.map(command => command.type), ['mission_scene_object_spawn', 'mission_scene_object_remove']);
  assert(commands[0].objectRevision < commands[1].objectRevision);
  assert.equal(commands[0].items[0].objectRevision, commands[0].objectRevision);
  bridge.cancelPending();
});

test('arrival scene uses the planned destination, not the current aircraft position', async () => {
  const run = runWithPlan();
  run.resumeBundle.executionEffectPlan.effects['scene.arrival'] = { command: {
    type: 'mission_scene_spawn', sceneId: 'scene-arrival', targetSceneKind: 'apt_arrival',
    lat: 48.3, lon: 8.5, altFt: 600, hdg: 140,
    items: [{ kind: 'arrival_person_1', objectTitle: 'Tarmac_Male' }]
  } };
  const commands = [], acks = [];
  const bridge = createTrackerMissionSimulatorEffects({ authorityManager: { getActiveRun: () => run },
    getLivePosition: () => ({ lat: 40, lon: 5, alt: 9000, hdg: 1 }),
    dispatchCommand: command => { commands.push(command); return { ok: true }; },
    acknowledgeEffect: ack => { acks.push(ack); return { ok: true }; } });
  const result = await bridge.handlers['scene.arrival']({ missionId: run.missionId, runId: run.runId, commandId: 'arrival', effect: { type: 'scene.arrival' } });
  assert.equal(result.status, 'pending');
  assert.deepEqual([commands[0].lat, commands[0].lon, commands[0].altFt, commands[0].hdg], [48.3, 8.5, 600, 140]);
  await bridge.handleAck({ type: 'mission_scene_spawn_ack', commandId: 'arrival', missionId: run.missionId, runId: run.runId, status: 'ok', spawned: 1 });
  assert.equal(acks.length, 1);
});

test('an explicitly unavailable arrival scene completes without a simulator spawn or a phantom pickup vehicle', async () => {
  const run = runWithPlan();
  run.resumeBundle.executionEffectPlan.effects['scene.arrival'] = { none: true, reason: 'no_safe_arrival_placement' };
  const commands = [];
  const bridge = createTrackerMissionSimulatorEffects({
    authorityManager: { getActiveRun: () => run, getExecutionSnapshot: () => ({ state: { effects: [{ type: 'scene.arrival', status: 'completed' }] } }) },
    getLivePosition: () => ({ lat: 48.3, lon: 8.5, alt: 800, hdg: 0 }),
    dispatchCommand: command => { commands.push(command); return { ok: true }; }
  });
  const request = { missionId: run.missionId, runId: run.runId, commandId: 'safe-arrival', effect: { type: 'scene.arrival' } };
  const result = await bridge.handlers['scene.arrival'](request);
  assert.equal(result.ok, true); assert.equal(result.status, 'completed'); assert.equal(result.sideEffect, false);
  assert.equal(commands.length, 0);
  await bridge.handlers['scene.deboarding']({ ...request, commandId: 'normal-deboard', effect: { type: 'scene.deboarding' } });
  assert.equal(commands.length, 1); assert.equal(commands[0].deboardingPickupSceneId, undefined);
  bridge.cancelPending();
});

test('deboarding binds the confirmed nearby arrival scene and retains fallback away from it', async () => {
  const run = runWithPlan();
  run.resumeBundle.executionEffectPlan.effects['scene.arrival'] = { command: {
    type: 'mission_scene_spawn', sceneId: 'arrival-receiver', lat: 48.3, lon: 8.5, altFt: 500,
    items: [{ kind: 'arrival_vehicle', objectTitle: 'Car' }]
  } };
  let position = { lat: 48.3001, lon: 8.5001, alt: 500, hdg: 90 };
  let status = 'requested';
  const commands = [];
  const bridge = createTrackerMissionSimulatorEffects({
    authorityManager: { getActiveRun: () => run,
      getExecutionSnapshot: () => ({ state: { effects: [{ type: 'scene.arrival', status }] } }) },
    getLivePosition: () => position,
    dispatchCommand: command => { commands.push(command); return { ok: true }; }
  });
  const send = id => bridge.dispatch({ missionId: run.missionId, runId: run.runId,
    commandId: id, effect: { type: 'scene.deboarding', payload: { coordinateFarewell: true } } });
  await send('not-confirmed');
  assert.equal(commands.at(-1).deboardingPickupSceneId, undefined);
  status = 'completed';
  await send('at-receiver');
  assert.equal(commands.at(-1).deboardingPickupSceneId, 'arrival-receiver');
  assert.equal(commands.at(-1).vehicleArrival, false);
  assert.equal(commands.at(-1).vehicleReturn, false);
  assert.equal(commands.at(-1).coordinateFarewell, true);
  position = { ...position, lat: 48.4 };
  await send('off-destination');
  assert.equal(commands.at(-1).deboardingPickupSceneId, undefined);
  assert.equal(commands.at(-1).deboardingArrivalCleanupSceneId, 'arrival-receiver', 'nicht übernommene Empfangsszene wird nach dem Aussteigen aufgeräumt');
  position = { ...position, lat: 48.3001 }; status = 'failed';
  await send('failed-arrival');
  assert.equal(commands.at(-1).deboardingPickupSceneId, undefined);
});

test('lost cargo ACK can be retried after original queue has flushed', async () => {
  const run = runWithPlan(), commands = [];
  let timer;
  const bridge = createTrackerMissionSimulatorEffects({
    authorityManager: { getActiveRun: () => run },
    getLivePosition: () => ({ lat: 48, lon: 8 }),
    setTimeout: callback => { timer = callback; return 1; }, clearTimeout() {},
    dispatchCommand: command => { commands.push(command); return { ok: true, status: 'pending' }; }
  });
  const request = { commandId: 'retry', missionId: run.missionId, runId: run.runId,
    effect: { type: 'scene.cargo_item_transition', payload: { itemId: 'a', action: 'load', item: { id: 'a' } } } };
  await bridge.dispatch(request); timer(); await new Promise(resolve => setImmediate(resolve));
  await bridge.dispatch(request); timer(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(commands.length, 2);
  assert.equal(commands[0].objectRevision, commands[1].objectRevision, 'retry retains identity, simulator deduplicates');
  bridge.cancelPending();
});


test('departure boarding skips animation only with authoritative cargo proving no departure passengers', async () => {
  const run = runWithPlan();
  for (const [items, skips] of [
    [[], true],
    [[{ itemType: 'cargo', pickup: 'departure', status: 'pending' }], true],
    [[{ itemType: 'passenger', pickup: 'target', status: 'pending' }], true],
    [[{ itemType: 'passenger', pickup: 'departure', status: 'pending' }], false],
    [[{ itemType: 'passenger', pickup: 'departure', status: 'loaded' }], false],
    [undefined, false]
  ]) {
    const commands = [];
    const acknowledgements = [];
    const bridge = createTrackerMissionSimulatorEffects({
      authorityManager: { getActiveRun: () => run, getExecutionSnapshot: () => ({ state: { cargo: { items } } }) },
      getLivePosition: () => ({ lat: 48, lon: 8, alt: 1000, hdg: 0 }),
      dispatchCommand: command => { commands.push(command); return { ok: true, status: 'pending' }; },
      acknowledgeEffect: acknowledgement => acknowledgements.push(acknowledgement)
    });
    const result = await bridge.dispatch({ commandId: 'boarding', missionId: run.missionId, runId: run.runId,
      effect: { type: 'scene.boarding' } });
    assert.equal(result.status, skips ? 'completed' : 'pending');
    assert.equal(commands.length, skips ? 0 : 1);
    if (!skips) {
      bridge.handleAck({ type: 'mission_scene_boarding_ack', commandId: 'boarding', status: 'noop', error: 'no_passengers' });
      assert.equal(acknowledgements[0].status, 'failed');
    }
    const conflict = await bridge.dispatch({ commandId: 'wrong-run', missionId: run.missionId, runId: 'different-run',
      effect: { type: 'scene.boarding' } });
    assert.equal(conflict.ok, false);
  }
});

test('start scene adds open departure cargo that a stale plan left out (field test 13.12.2026)', async () => {
  const activeRun = runWithPlan();
  const manifest = { key: 'Mission APT 1', items: [
    { id: 'kamera-koffer', itemType: 'cargo', status: 'pending', sceneKind: 'cargo', storyName: 'Kamera-Koffer', objectTitle: 'Case', forwardOffsetM: 1 },
    { id: 'unterlagen', itemType: 'cargo', status: 'loaded', objectTitle: 'Box' },
    { id: 'zielpaket', itemType: 'cargo', status: 'pending', pickupLocation: 'target' },
    { id: 'headset', itemType: 'cargo', status: 'pending', persistentEquipment: true },
    { id: 'gast', itemType: 'passenger', status: 'pending' }
  ] };
  const commands = [];
  const logs = [];
  const bridge = createTrackerMissionSimulatorEffects({
    authorityManager: { getActiveRun: () => activeRun, getExecutionSnapshot: () => ({ state: { manifest } }) },
    getLivePosition: () => ({ lat: 48.1, lon: 11.4, alt: 1730, hdg: 270 }),
    dispatchCommand: command => { commands.push(command); return { ok: true, status: 'pending' }; },
    acknowledgeEffect: () => ({ ok: true }),
    log: line => logs.push(line)
  });
  await bridge.dispatch({ commandId: 'run-1:effect:prepare', missionId: activeRun.missionId, runId: activeRun.runId, effect: { type: 'scene.prepare' } });
  const cargo = commands[0].items.filter(item => item.cargoItemId);
  assert.deepEqual(cargo.map(item => item.cargoItemId), ['kamera-koffer']);
  assert.equal(cargo[0].objectKey, 'mission-cargo:mission-apt-1:kamera-koffer');
  assert.equal(cargo[0].forwardM, 5);
  assert.equal(cargo[0].rightM, 5);
  assert.equal(cargo[0].objectTitle, 'Case');
  assert.match(logs.join('\n'), /MISSION_SCENE_START_CARGO_RESTORED run=run-1 items=1/);

  // A plan that already shows the cargo stays as it is.
  commands.length = 0;
  activeRun.resumeBundle.executionEffectPlan.effects['scene.prepare'].command.items.push({ kind: 'cargo', cargoItemId: 'kamera-koffer', objectTitle: 'Case' });
  await bridge.dispatch({ commandId: 'run-1:effect:prepare-2', missionId: activeRun.missionId, runId: activeRun.runId, effect: { type: 'scene.prepare' } });
  assert.equal(commands[0].items.filter(item => item.cargoItemId).length, 1);
});
