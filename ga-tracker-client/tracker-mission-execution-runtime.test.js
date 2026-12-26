'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const executionCore = require('../mission-execution-core.js');
const farewellVoiceCore = require('../mission-farewell-voice-core.js');
const { createMissionAuthorityManager } = require('./mission-authority-core.js');
const { createTrackerMissionExecutionAdapter } = require('./tracker-mission-execution-adapter.js');
const { createTrackerMissionExecutionRuntime } = require('./tracker-mission-execution-runtime.js');
const { EFFECT_PLAN_SCHEMA } = require('./tracker-mission-simulator-effects.js');

function aptBundle() {
  const bundle = {
    version: 2,
    missionId: 'mission-runtime-apt',
    adapter: 'apt',
    descriptor: { primaryAdapter: 'apt' },
    missionState: {
      currentMissionData: {
        missionId: 'mission-runtime-apt',
        missionType: 'apt',
        start: 'EDTW',
        dest: 'EDTL',
        aptArrivalPlan: { lat: 48.3, lon: 8.5 }
      }
    },
    runtime: {
      missionId: 'mission-runtime-apt',
      startPhase: 'planned',
      lastLiveFlightData: { onGround: true, gsKts: 0, simPaused: false, inMenuOrMap: false },
      runtime: { missionId: 'mission-runtime-apt', phase: 'planned', active: false },
      cargoManifest: {
        version: 6,
        key: 'empty-manifest',
        dispatchSignature: { scope: 'departure' },
        items: []
      }
    },
    executionEffectPlan: {
      schema: EFFECT_PLAN_SCHEMA,
      recipe: 'apt',
      missionId: 'mission-runtime-apt',
      effects: {
        'scene.prepare': {
          command: {
            type: 'mission_scene_spawn',
            sceneId: 'scene-mission-runtime-apt',
            items: [{ kind: 'person_boarder_1', objectTitle: 'Tarmac_Male' }]
          }
        },
        'scene.boarding': {
          command: {
            type: 'mission_scene_boarding',
            sceneId: 'scene-mission-runtime-apt',
            path: [{ forwardM: 16, rightM: -8 }, { forwardM: 4.5, rightM: 8.5 }]
          }
        }
      }
    }
  };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, {
    sourceRevision: 1,
    legacyBundle: bundle
  });
  return bundle;
}

function committedManager(t, bundle = aptBundle(), storageFile = null) {
  const directory = storageFile ? path.dirname(storageFile) : fs.mkdtempSync(path.join(os.tmpdir(), 'ga-execution-runtime-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const manager = createMissionAuthorityManager({
    storageFile: storageFile || path.join(directory, 'authority.json'),
    idFactory: () => 'run-runtime-apt',
    executionAuthorityEnabled: true
  });
  const replay = executionCore.replay(bundle.executionReplay);
  const acquired = manager.acquire({
    missionId: bundle.missionId,
    clientId: 'web-owner',
    stateHash: 'web-state-runtime',
    resumeBundle: bundle
  });
  const prepared = manager.prepareExecutionAuthority({
    missionId: acquired.activeRun.missionId,
    runId: acquired.activeRun.runId,
    clientId: 'web-owner',
    expectedRevision: acquired.activeRun.revision,
    expectedStateHash: acquired.activeRun.stateHash,
    expectedExecutionStateHash: replay.stateHash
  });
  assert.equal(prepared.ok, true, JSON.stringify(prepared));
  const committed = manager.commitExecutionAuthority({
    missionId: prepared.activeRun.missionId,
    runId: prepared.activeRun.runId,
    clientId: 'web-owner',
    expectedRevision: prepared.activeRun.revision,
    expectedExecutionStateHash: prepared.activeRun.executionStateHash,
    handoffId: prepared.handoff.handoffId
  });
  assert.equal(committed.ok, true);
  return manager;
}

async function exerciseUnloadCompletion(t, restart = '', inspection = false, beforeDetach = []) {
  const bundle = aptBundle();
  if (inspection) {
    bundle.runtime.complianceInspection = { selected: null, forced: true, phase: 'none' };
    bundle.executionEffectPlan.effects['scene.compliance_visit'] = { command: {
      type: 'mission_scene_ground_visit', sceneId: 'inspection-runtime-visit',
      vehicleArrivalPath: [{ forwardM: -24, rightM: 18 }, { forwardM: 22, rightM: 12 }],
      visitorPaths: ['one', 'two'].map(id => ({ id, path: [{ forwardM: 22, rightM: 12 }, { forwardM: 4, rightM: 4 }] }))
    } };
  }
  const emptyArrival = restart === 'sim-end-empty';
  if (!emptyArrival) bundle.runtime.cargoManifest = {
    version: 6,
    key: 'arrival-manifest',
    items: [{
      id: 'medical-box',
      itemType: 'cargo',
      required: true,
      status: 'pending',
      deliverAtDestination: true
    }]
  };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, {
    sourceRevision: 1,
    legacyBundle: bundle
  });
  const storageFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ga-unload-recovery-')), 'authority.json');
  let manager = committedManager(t, bundle, storageFile);
  const farewellPrewarms = [];
  const farewellCalls = [];
  const farewellVoice = request => {
    farewellCalls.push(request.commandId);
    return {
      ok: true,
      status: 'completed',
      sideEffect: false,
      commandId: request.commandId
    };
  };
  farewellVoice.prepare = request => {
    farewellPrewarms.push(request);
    return { ok: true, status: 'pending', sideEffect: true };
  };
  const authorityChanges = [];
  let clock = 1000;
  const runtimeOptions = {
    now: () => clock,
    enabled: true,
    onAuthorityChanged: (reason, snapshot) => authorityChanges.push({
      reason,
      phase: snapshot?.state?.phase || null
    }),
    payloadSyncBeforeStart: () => ({ ok: true, status: 'completed', sideEffect: false }),
    playBoardingVoice: request => ({
      ok: true,
      status: 'completed',
      sideEffect: false,
      commandId: request.commandId,
      voiceOutcome: {
        schema: 'ga.mission-voice-outcome.v1',
        kind: 'boarding',
        status: 'ok',
        text: 'Die Fracht ist verladen, wir sind bereit.',
        playback: 'audio_disabled'
      }
    }),
    playFarewellVoice: farewellVoice
  };
  // Simulate interruption after MISSION_CLOSED was committed but before the
  // active run could be moved to lastRun/lastExecution.
  const runtimeAuthority = restart === 'after-close-ack' ? {
    ...manager,
    finalizeExecutionRun: () => ({ ok: false, status: 'interrupted' })
  } : manager;
  let runtime = createTrackerMissionExecutionRuntime({ ...runtimeOptions, authorityManager: runtimeAuthority });
  const dispatched = [];
  const simulator = {
    getLivePosition: () => ({ lat: 48.3, lon: 8.5, alt: 500, hdg: 90 }),
    dispatchCommand: command => { dispatched.push(command); return command.type === 'mission_scene_ground_visit'
      ? { ok: true, status: 'pending', sideEffect: true } : { ok: true, status: 'completed', sideEffect: false }; },
    syncPayloadManifestState: () => ({ ok: true, status: 'completed', sideEffect: false })
  };
  runtime.attachSimulator(simulator);

  let run = manager.getActiveRun();
  assert.equal((await runtime.executeIntent({
    commandId: 'prepare-arrival-runtime',
    intent: 'prepare_mission',
    missionId: run.missionId,
    runId: run.runId,
    expectedRevision: run.revision
  })).ok, true);
  run = manager.getActiveRun();
  assert.equal((await runtime.executeIntent({
    commandId: 'start-boarding-arrival-runtime',
    intent: 'start_boarding',
    missionId: run.missionId,
    runId: run.runId,
    expectedRevision: run.revision
  })).ok, true);
  run = manager.getActiveRun();
  if (!emptyArrival) assert.equal((await runtime.executeIntent({
    commandId: 'load-arrival-runtime',
    intent: 'set_manifest_item',
    missionId: run.missionId,
    runId: run.runId,
    expectedRevision: run.revision,
    payload: { itemId: 'medical-box', action: 'load' }
  })).ok, true);
  run = manager.getActiveRun();
  if (!emptyArrival) assert.equal((await runtime.executeIntent({
    commandId: 'sign-departure-runtime',
    intent: 'sign_manifest',
    missionId: run.missionId,
    runId: run.runId,
    expectedRevision: run.revision
  })).ok, true);
  run = manager.getActiveRun();
  assert.equal((await runtime.executeIntent({
    commandId: 'confirm-load-runtime',
    intent: 'confirm_load',
    missionId: run.missionId,
    runId: run.runId,
    expectedRevision: run.revision
  })).ok, true);
  run = manager.getActiveRun();
  assert.equal((await runtime.executeIntent({
    commandId: 'start-arrival-runtime',
    intent: 'start_mission',
    missionId: run.missionId,
    runId: run.runId,
    expectedRevision: run.revision
  })).ok, true);
  runtime.observeTelemetry({ observedAt: 10000, lat: 48.1, lon: 8.2, onGround: false, gsKts: 60 });
  runtime.observeTelemetry({ observedAt: 12000, lat: 48.1, lon: 8.2, onGround: false, gsKts: 65 });
  assert.equal(farewellPrewarms.length, 0);
  const touchdown = runtime.observeTelemetry({ observedAt: 13000, lat: 48.3, lon: 8.5, onGround: true, gsKts: 20 });
  assert.equal(touchdown.acceptedEvent?.type, 'TOUCHDOWN', JSON.stringify(touchdown));
  assert.equal(farewellPrewarms.length, 1, JSON.stringify(touchdown));
  assert.equal(farewellPrewarms[0].missionId, bundle.missionId);
  assert.equal(farewellPrewarms[0].farewellContext, null);
  assert.equal(typeof farewellPrewarms[0].farewellDynamicContext?.record, 'object');
  runtime.observeTelemetry({ observedAt: 14000, lat: 48.3, lon: 8.5, onGround: true, gsKts: 0 });
  clock = 17000;
  runtime.observeTelemetry({ observedAt: 17000, lat: 48.3, lon: 8.5, onGround: true, gsKts: 0 });
  const suspend = () => {
    for (const sample of beforeDetach) {
      clock = Math.max(clock, 18000) + 1000;
      runtime.observeTelemetry({ observedAt: clock, lat: 48.3, lon: 8.5, ...sample });
    }
    if (beforeDetach.length) assert.equal(manager.getExecutionSnapshot().state.flags.groundStill, false);
  };
  if (inspection) {
    assert.equal(await waitUntil(() => dispatched.some(command => command.type === 'mission_scene_ground_visit')), true,
      'landing must dispatch inspectors without a cargo action or another voice effect');
    const visits = dispatched.filter(command => command.type === 'mission_scene_ground_visit');
    assert.equal(visits.length, 1);
    assert.equal(visits[0].lat, 48.3);
    assert.equal(manager.getExecutionSnapshot().state.workflows.complianceInspection.phase, 'approach_started');
    runtime.observeTelemetry({ observedAt: 18000, lat: 48.3, lon: 8.5, onGround: true, gsKts: 0 });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(dispatched.filter(command => command.type === 'mission_scene_ground_visit').length, 1);
    suspend();
    runtime.detachSimulator();
    if (beforeDetach.length) assert.equal(manager.getExecutionInterruption()?.status, 'awaiting_decision');
    return;
  }

  if (emptyArrival) {
    assert.equal(manager.getExecutionSnapshot().state.phase, 'end_ready');
    suspend();
    runtime.detachSimulator();
    assert.equal(await waitUntil(() => manager.getActiveRun() === null), true);
    assert.deepEqual(manager.getLogbookOutbox().map(entry => entry.status), ['completed']);
    return;
  }
  if (restart === 'sim-end-loaded') {
    suspend();
    // Noch nicht ausgeladen: Sim-Ende bleibt eine Unterbrechung, die Mission laeuft weiter.
    runtime.detachSimulator();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(manager.getExecutionInterruption()?.status, 'awaiting_decision');
    assert.equal(manager.getExecutionSnapshot().state.phase, 'end_unloading');
    assert.equal(farewellCalls.length, 0);
    assert.equal(manager.getLogbookOutbox().length, 0);
    return;
  }
  run = manager.getActiveRun();
  assert.equal((await runtime.executeIntent({
    commandId: 'unload-arrival-runtime',
    intent: 'set_manifest_item',
    missionId: run.missionId,
    runId: run.runId,
    expectedRevision: run.revision,
    payload: { itemId: 'medical-box', action: 'unload' }
  })).ok, true);
  run = manager.getActiveRun();
  if (restart !== 'sim-end-unsigned') assert.equal((await runtime.executeIntent({
    commandId: 'sign-arrival-runtime',
    intent: 'sign_manifest',
    missionId: run.missionId,
    runId: run.runId,
    expectedRevision: run.revision
  })).ok, true);
  if (restart === 'sim-end-unloaded' || restart === 'sim-end-unsigned' || restart === 'sim-end-moved') {
    // Ausgeladen, dann Sim beendet: zaehlt wie „Mission beenden“ (Unterschrift/Bestaetigung holt der Tracker nach).
    assert.equal(await waitUntil(() => runtime.publicState().effects.pendingEffects.length === 0), true);
    suspend();
    runtime.detachSimulator();
    if (restart === 'sim-end-moved') {
      assert.equal(manager.getExecutionInterruption()?.status, 'awaiting_decision');
      assert.equal(manager.getLogbookOutbox().length, 0);
      return;
    }
    assert.equal(await waitUntil(() => manager.getActiveRun() === null), true, JSON.stringify(manager.getExecutionSnapshot()?.state?.phase));
    assert.equal(manager.getExecutionInterruption(), null);
    const closedRun = manager.getPublicSnapshot().lastExecution;
    assert.equal(closedRun.phase, 'closed');
    assert.equal(closedRun.flags.unloadConfirmed, true);
    assert.equal(farewellCalls.length, 1);
    assert.deepEqual(manager.getLogbookOutbox().map(entry => entry.status), ['completed']);
    return;
  }
  run = manager.getActiveRun();
  const confirmUnload = () => ({
    commandId: 'confirm-arrival-runtime',
    intent: 'confirm_unload',
    missionId: manager.getActiveRun().missionId,
    runId: manager.getActiveRun().runId,
    expectedRevision: manager.getActiveRun().revision
  });
  if (restart) {
    assert.equal(await waitUntil(() => runtime.publicState().effects.pendingEffects.length === 0), true);
    if (restart === 'after-close-ack') {
      assert.equal((await runtime.executeIntent(confirmUnload())).ok, true);
      assert.equal(await waitUntil(() => manager.getExecutionSnapshot()?.state.phase === 'closed'), true);
    }
    // Tracker-Neustart bei laufendem Sim: der alte Prozess endet ohne SimConnect-Trennung. Ein Sim-Ende
    // nach dem Ausladen wuerde die Mission abschliessen (eigene Tests 'sim-end-*').
    if (restart === 'after-close-ack') runtime.detachSimulator();
    if (restart === 'after-confirm') {
      // Crash window: the intent is durable, but the runtime has not yet run
      // its continuation or acknowledged the unload bookkeeping effect.
      const adapter = createTrackerMissionExecutionAdapter({ authorityManager: manager, now: () => clock });
      adapter.observeTelemetry({ observedAt: clock, lat: 48.3, lon: 8.5, onGround: true, gsKts: 0 });
      const confirmed = adapter.executeIntent(confirmUnload());
      assert.equal(confirmed.ok, true);
      assert.equal(manager.getExecutionSnapshot().state.flags.unloadConfirmed, true);
    }
    manager = createMissionAuthorityManager({ storageFile, executionAuthorityEnabled: true });
    runtime = createTrackerMissionExecutionRuntime({ ...runtimeOptions, authorityManager: manager });
    runtime.attachSimulator(simulator);
    if (restart === 'after-confirm') {
      // Tracker restart while the simulator kept running: the first plausible
      // sample ends the interruption and continues the durable confirmation.
      assert.equal(manager.getExecutionInterruption()?.status, 'awaiting_decision', 'the persisted interruption survives the restart');
      runtime.observeTelemetry({ observedAt: clock, lat: 48.3, lon: 8.5, onGround: true, gsKts: 0 });
      assert.equal(manager.getExecutionInterruption(), null);
    }
    if (restart === 'before-confirm') {
      runtime.observeTelemetry({ observedAt: clock, lat: 48.3, lon: 8.5, onGround: true, gsKts: 0 });
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(manager.getExecutionSnapshot().state.flags.unloadConfirmed, false);
      assert.equal(farewellCalls.length, 0, 'a restored signature alone cannot start Farewell');
      assert.equal((await runtime.executeIntent(confirmUnload())).ok, true);
    }
  } else {
    const confirmed = await runtime.executeIntent(confirmUnload());
    assert.equal(confirmed.ok, true);
    assert.equal(confirmed.effectDispatch.pendingCount, 1, 'the cargo object queue is still pending');
  }
  assert.equal(await waitUntil(() => manager.getActiveRun() === null), true);
  const completed = manager.getPublicSnapshot().lastExecution;
  assert.equal(completed.payload.status, 'ok');
  assert.equal(completed.flags.unloadConfirmed, true);
  assert.equal(manager.getActiveRun(), null);
  assert.equal(completed.phase, 'closed');
  assert.equal(authorityChanges.some(change => change.reason === 'intent:sign_manifest'), true);
  assert.equal(authorityChanges.some(change => change.reason.startsWith('payload-ack:')), true);
  assert.equal(authorityChanges.some(change => change.reason.startsWith('finalized:')), true);
  assert.equal(farewellCalls.length, 1);
  const completedSnapshot = JSON.stringify(completed);
  runtime.detachSimulator();
  runtime.attachSimulator(simulator);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(farewellCalls.length, 1, 'reconnect cannot replay a completed Farewell');
  assert.equal(JSON.stringify(manager.getPublicSnapshot().lastExecution), completedSnapshot);
}

test('runtime acknowledges unload bookkeeping before closing the tracker run', async t => {
  await exerciseUnloadCompletion(t);
});
test('restart resumes a durable unload confirmation and closes exactly once', async t => {
  await exerciseUnloadCompletion(t, 'after-confirm');
});
test('restart before unload confirmation still waits for the user', async t => {
  await exerciseUnloadCompletion(t, 'before-confirm');
});
test('restart after the final close ACK finalizes without replaying Farewell', async t => {
  await exerciseUnloadCompletion(t, 'after-close-ack');
});
test('closing the simulator after unloading counts as mission end and writes the logbook entry', async t => {
  await exerciseUnloadCompletion(t, 'sim-end-unloaded');
});
test('closing the simulator after unloading without a signature still ends the mission', async t => {
  await exerciseUnloadCompletion(t, 'sim-end-unsigned');
});
test('closing the simulator before unloading keeps the interruption decision', async t => {
  await exerciseUnloadCompletion(t, 'sim-end-loaded');
});

const pausedStop = { onGround: true, gsKts: 0, simPaused: true };
test('world map after parking with nothing to unload still closes end_ready', async t => {
  await exerciseUnloadCompletion(t, 'sim-end-empty', false, [{}, pausedStop, {}]);
});
test('pending inspection blocks simulator end even without cargo', async t => {
  await exerciseUnloadCompletion(t, 'sim-end-empty', true, [pausedStop]);
});

for (const [label, samples] of [
  ['missing ground data', [{}]], ['pause', [pausedStop]],
  ['world map after missing data', [{}, pausedStop, { inMenuOrMap: true }]]
]) test('parked arrival survives ' + label + ' at simulator disconnect', async t => {
  await exerciseUnloadCompletion(t, 'sim-end-unsigned', false, samples);
});
for (const sample of [{ onGround: true, gsKts: 7 }, { onGround: false, gsKts: 90 }]) {
  test('movement cancels parked arrival at ' + sample.gsKts + ' kt', async t => {
    await exerciseUnloadCompletion(t, 'sim-end-moved', false, [{}, sample, pausedStop]);
  });
}
test('pause never bypasses pending unload at simulator disconnect', async t => {
  await exerciseUnloadCompletion(t, 'sim-end-loaded', false, [pausedStop]);
});

async function waitUntil(predicate, attempts = 40) {
  for (let index = 0; index < attempts; index += 1) {
    if (predicate()) return true;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  return false;
}

test('restored confirmed unload keeps the passenger loaded until voice, continuation and deboarding ACK finish', async (t) => {
  const bundle = aptBundle();
  bundle.runtime.lastLiveFlightData = { onGround: true, gsKts: 0, simPaused: false, inMenuOrMap: false };
  bundle.runtime.cargoManifest = {
    version: 6,
    key: 'farewell-manifest',
    dispatchSignature: { scope: 'arrival' },
    items: [{
      id: 'farewell-passenger',
      itemType: 'passenger',
      required: true,
      status: 'loaded',
      passengerCount: 1,
      deliverAtDestination: true
    }]
  };
  bundle.executionEffectPlan.effects['scene.deboarding'] = {
    command: {
      type: 'mission_scene_deboarding',
      sceneId: 'scene-mission-runtime-apt',
      path: [{ forwardM: 4.5, rightM: 8.5 }, { forwardM: 16, rightM: -8 }]
    }
  };
  const farewellContext = farewellVoiceCore.createContext({
    missionId: bundle.missionId,
    missionAudioKey: `farewell:${bundle.missionId}`,
    key: `farewell:${bundle.missionId}`,
    mode: 'passenger',
    baseContext: 'ROLLE: Mara (Passagier)\nAUSGABE: Nur gesprochener Text.',
    speaker: { name: 'Mara', role: 'Passagier', gender: 'female' },
    passenger: { role: 'Passagier' },
    flight: { depLabel: 'EDTW', arrLabel: 'EDTL' }
  });
  bundle.executionEffectPlan.effects['voice.farewell'] = {
    recipe: farewellVoiceCore.createRecipe({
      missionId: bundle.missionId,
      prompt: 'Veralteter Prompt aus dem Handoff.',
      speaker: farewellContext.speaker
    }),
    context: farewellContext
  };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, {
    sourceRevision: 1,
    legacyBundle: bundle
  });

  const manager = committedManager(t, bundle);
  const importedBundle = JSON.parse(JSON.stringify(bundle));
  importedBundle.runtime.startPhase = 'end_ready';
  importedBundle.runtime.runtime = {
    missionId: bundle.missionId,
    phase: 'end_ready',
    active: true,
    startedAt: 1000
  };
  importedBundle.runtime.flightRecorder = { hadAirbornePhase: true };
  const importedSnapshot = manager.getExecutionSnapshot();
  const imported = manager.applyExecutionEvent({
    missionId: importedSnapshot.missionId,
    runId: importedSnapshot.runId,
    expectedRevision: importedSnapshot.authorityRevision,
    expectedExecutionRevision: importedSnapshot.executionRevision,
    expectedExecutionStateHash: importedSnapshot.executionStateHash,
    commandId: 'farewell-import-end-ready',
    reason: 'test:farewell-end-ready',
    event: {
      eventId: 'farewell-import-end-ready',
      type: 'AUTHORITATIVE_SNAPSHOT_IMPORTED',
      sequence: importedSnapshot.executionRevision + 1,
      occurredAt: 2000,
      payload: { resumeBundle: importedBundle }
    }
  });
  assert.equal(imported.ok, true);
  assert.equal(manager.getExecutionSnapshot().state.phase, 'end_ready');
  const commands = [];
  let releaseFarewell;
  let farewellCalls = 0;
  let farewellRequest;
  const farewellGate = new Promise(resolve => { releaseFarewell = resolve; });
  const runtime = createTrackerMissionExecutionRuntime({
    authorityManager: manager,
    enabled: true,
    playFarewellVoice: async request => {
      farewellCalls += 1;
      farewellRequest = request;
      await farewellGate;
      return {
        ok: true,
        status: 'completed',
        sideEffect: true,
        commandId: request.commandId,
        voiceOutcome: {
          schema: 'ga.mission-voice-outcome.v1',
          kind: 'farewell',
          status: 'ok',
          text: 'Danke fuers Mitnehmen.',
          playback: 'completed'
        }
      };
    }
  });
  const bridge = runtime.attachSimulator({
    getLivePosition: () => ({ lat: 48.3, lon: 8.5, alt: 900, hdg: 180 }),
    dispatchCommand: command => {
      commands.push(command);
      return {
        ok: true,
        status: command.type === 'mission_scene_deboarding' ? 'pending' : 'completed',
        sideEffect: true
      };
    },
    syncPayloadManifestState: () => ({ ok: true, status: 'completed', sideEffect: false })
  });
  // The simulator is running: its first sample continues the restored run.
  runtime.observeTelemetry({ observedAt: Date.now(), lat: 48.3, lon: 8.5, onGround: true, gsKts: 0 });
  assert.equal(await waitUntil(() => commands.length === 1), true, 'restored confirmation starts the existing close sequence');
  assert.equal(commands[0].type, 'mission_scene_deboarding');
  assert.equal(commands[0].coordinateFarewell, true);
  assert.equal(manager.getExecutionSnapshot().state.manifest.items[0].status, 'loaded');
  assert.doesNotMatch(JSON.stringify(manager.getPublicSnapshot()), /Dynamischer App-Farewell/);

  assert.equal(bridge.handleAck({
    type: 'mission_scene_deboarding_stage',
    commandId: commands[0].commandId,
    stage: 'cue',
    status: 'ok'
  }), true);
  assert.equal(await waitUntil(() => farewellCalls === 1), true);
  assert.equal(farewellRequest.farewellRecipe, null, 'recovery uses tracker context without a new App prompt');
  assert.equal(farewellRequest.farewellContext?.schema, farewellVoiceCore.CONTEXT_SCHEMA);
  assert.equal(farewellRequest.farewellContext?.flight.depLabel, 'EDTW');
  assert.equal(typeof farewellRequest.farewellDynamicContext?.record, 'object');
  assert.equal(commands.length, 1, 'deboarding must not continue while Farewell is playing');
  assert.equal(manager.getExecutionSnapshot().state.manifest.items[0].status, 'loaded');

  releaseFarewell();
  assert.equal(await waitUntil(() => commands.some(command => command.type === 'mission_scene_deboarding_continue')), true);
  const continuation = commands.find(command => command.type === 'mission_scene_deboarding_continue');
  assert.equal(continuation.deboardingCommandId, commands[0].commandId);
  assert.equal(manager.getExecutionSnapshot().state.manifest.items[0].status, 'loaded');

  assert.equal(bridge.handleAck({
    type: 'mission_scene_deboarding_ack',
    commandId: commands[0].commandId,
    status: 'ok'
  }), true);
  assert.equal(await waitUntil(() => manager.getActiveRun() === null), true);
  assert.equal(manager.getPublicSnapshot().lastExecution.voice.farewell.text, 'Danke fuers Mitnehmen.');
  assert.equal(manager.getPublicSnapshot().lastExecution.phase, 'closed');
});

test('enabled runtime dispatches app-prepared APT scenes and advances only from simulator ACKs', async (t) => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'loaded', passengerCount: 1 }];
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const commands = [];
  const runtimeLogs = [];
  let payloadSyncs = 0;
  const runtime = createTrackerMissionExecutionRuntime({
    authorityManager: manager,
    enabled: true,
    playBoardingVoice: () => ({ ok: true, status: 'completed', sideEffect: false }),
    log: line => runtimeLogs.push(line)
  });
  const bridge = runtime.attachSimulator({
    getLivePosition: () => ({ lat: 48.01, lon: 8.02, alt: 1200, hdg: 180 }),
    syncPayloadBeforeStart: request => {
      payloadSyncs += 1;
      assert.equal(Array.isArray(request.manifest.items), true);
      return { ok: true, status: 'completed', sideEffect: false };
    },
    dispatchCommand: command => {
      commands.push(command);
      return { ok: true, status: 'pending', sideEffect: true };
    }
  });
  const run = manager.getActiveRun();
  const prepared = await runtime.executeIntent({
    commandId: 'intent-prepare',
    intent: 'prepare_mission',
    missionId: run.missionId,
    runId: run.runId,
    expectedRevision: run.revision
  });
  assert.equal(prepared.ok, true);
  assert.equal(commands.length, 1, JSON.stringify(prepared));
  assert.equal(commands[0].type, 'mission_scene_spawn');
  assert.equal(manager.getExecutionSnapshot().state.phase, 'prepare');

  bridge.handleAck({ type: 'mission_scene_spawn_ack', commandId: commands[0].commandId, status: 'ok' });
  assert.equal(
    await waitUntil(() => manager.getExecutionSnapshot().view.allowedActions.includes('start_boarding')),
    true,
    JSON.stringify({ commands, snapshot: manager.getExecutionSnapshot() })
  );
  const boardingStartRun = manager.getActiveRun();
  assert.equal((await runtime.executeIntent({
    commandId: 'intent-start-boarding',
    intent: 'start_boarding',
    missionId: boardingStartRun.missionId,
    runId: boardingStartRun.runId,
    expectedRevision: boardingStartRun.revision
  })).ok, true);
  assert.equal(await waitUntil(() => commands.length === 2), true);
  assert.equal(commands[1].type, 'mission_scene_boarding');
  assert.equal(manager.getExecutionSnapshot().state.phase, 'boarding');

  // App parity: payload finalization may complete while the independent
  // boarding animation still waits for its simulator ACK.
  const boardingRun = manager.getActiveRun();
  const loaded = await runtime.executeIntent({
    commandId: 'intent-confirm-load',
    intent: 'confirm_load',
    missionId: boardingRun.missionId,
    runId: boardingRun.runId,
    expectedRevision: boardingRun.revision
  });
  assert.equal(loaded.ok, true);
  assert.equal(payloadSyncs, 1);
  assert.equal(manager.getExecutionSnapshot().state.flags.loadConfirmed, true);
  assert.equal(manager.getExecutionSnapshot().state.phase, 'boarding');

  bridge.handleAck({ type: 'mission_scene_boarding_ack', commandId: commands[1].commandId, status: 'ok' });
  assert.equal(await waitUntil(() => manager.getExecutionSnapshot().state.effects.every(effect => effect.status === 'completed')), true);
  assert.equal(manager.getExecutionSnapshot().state.phase, 'boarded');
  assert.equal(manager.getExecutionSnapshot().state.effects.every(effect => effect.status === 'completed'), true);

  const startRun = manager.getActiveRun();
  assert.equal((await runtime.executeIntent({
    commandId: 'intent-start',
    intent: 'start_mission',
    missionId: startRun.missionId,
    runId: startRun.runId,
    expectedRevision: startRun.revision
  })).ok, true);
  runtime.observeTelemetry({ observedAt: 8000, lat: 48.1, lon: 8.2, onGround: true, gsKts: 0, simPaused: true, dialogMode: 1 });
  runtime.observeTelemetry({ observedAt: 8500, lat: 48.1, lon: 8.2, onGround: true, gsKts: 0, simPaused: true, dialogMode: 1 });
  assert.equal(runtimeLogs.filter(line => line.startsWith('MISSION_EXECUTION_TELEMETRY_IGNORED')).length, 1);
  assert.match(runtimeLogs.join('\n'), /reason=simulation_not_running .*paused=1 .*dialog=1/);
  runtime.observeTelemetry({ observedAt: 10000, lat: 48.1, lon: 8.2, onGround: false, gsKts: 60 });
  runtime.observeTelemetry({ observedAt: 12000, lat: 48.1, lon: 8.2, onGround: false, gsKts: 70 });
  runtime.observeTelemetry({ observedAt: 13000, lat: 48.3, lon: 8.5, onGround: true, gsKts: 20 });
  runtime.observeTelemetry({ observedAt: 14000, lat: 48.3, lon: 8.5, onGround: true, gsKts: 1 });
  runtime.observeTelemetry({ observedAt: 17000, lat: 48.3, lon: 8.5, onGround: true, gsKts: 0.5 });
  assert.equal(manager.getExecutionSnapshot().state.phase, 'end_ready');

  const closeRun = manager.getActiveRun();
  const closed = await runtime.executeIntent({
    commandId: 'intent-close',
    intent: 'request_close',
    missionId: closeRun.missionId,
    runId: closeRun.runId,
    expectedRevision: closeRun.revision
  });
  assert.equal(closed.ok, true);
  assert.equal(manager.getActiveRun(), null);
  assert.equal(manager.getPublicSnapshot().lastRun.state, 'completed');
  assert.equal(manager.getPublicSnapshot().lastRun.phase, 'closed');
});

test('simulator reconnect cancels payload work and immediately redrives persisted effects', async (t) => {
  const manager = committedManager(t);
  const runtime = createTrackerMissionExecutionRuntime({
    authorityManager: manager,
    enabled: true
  });
  let dispatches = 0;
  let cancellations = 0;
  const simulator = {
    getLivePosition: () => ({ lat: 48, lon: 8, alt: 1000, hdg: 90 }),
    dispatchCommand: () => {
      dispatches += 1;
      return { ok: true, status: 'pending', sideEffect: true };
    },
    cancelPayloadSync: () => {
      cancellations += 1;
      return { ok: true, status: 'cancelled' };
    }
  };
  const firstBridge = runtime.attachSimulator(simulator);
  let run = manager.getActiveRun();
  assert.equal((await runtime.executeIntent({
    commandId: 'prepare-before-reconnect',
    intent: 'prepare_mission',
    missionId: run.missionId,
    runId: run.runId,
    expectedRevision: run.revision
  })).ok, true);
  assert.equal(dispatches, 1);
  assert.equal(runtime.publicState().effects.awaitingAck.length, 1);
  assert.equal(runtime.detachSimulator(firstBridge), true);
  assert.equal(await waitUntil(() => cancellations === 1), true);
  assert.equal(runtime.publicState().effects.awaitingAck.length, 0);

  runtime.attachSimulator(simulator);
  // SimConnect reconnect while the simulator kept running.
  runtime.observeTelemetry({ observedAt: Date.now(), lat: 48, lon: 8, onGround: true, gsKts: 0 });
  assert.equal(await waitUntil(() => dispatches === 2
    && runtime.publicState().effects.awaitingAck.length === 1), true);
  assert.equal(manager.getExecutionSnapshot().state.effects.some(effect => effect.status === 'requested'), true);
});

test('tracker abort cleans simulator effects before atomically releasing the active run', async (t) => {
  const manager = committedManager(t);
  const cleanupCalls = [];
  const logs = [];
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true, log: line => logs.push(line) });
  runtime.attachSimulator({
    getLivePosition: () => null,
    dispatchCommand: () => ({ ok: true, status: 'noop', sideEffect: false }),
    cleanupMission: async request => {
      cleanupCalls.push(request);
      return { ok: true, status: 'ok', cleared: 3, sideEffect: true };
    }
  });
  const run = manager.getActiveRun();
  const aborted = await runtime.executeIntent({
    commandId: 'intent-abort',
    intent: 'abort_mission',
    missionId: run.missionId,
    runId: run.runId,
    expectedRevision: run.revision,
    payload: { reason: 'test-recovery' },
    controllerSession: { clientId: 'efb-test', role: 'efb' }
  });

  assert.equal(aborted.ok, true);
  assert.equal(aborted.outcome, 'aborted');
  assert.equal(cleanupCalls.length, 1);
  assert.equal(cleanupCalls[0].missionId, run.missionId);
  assert.equal(manager.getActiveRun(), null);
  assert.equal(manager.getPublicSnapshot().lastRun.state, 'aborted');
  assert.equal(manager.getPublicSnapshot().lastRun.phase, 'closed');
  assert.equal(manager.getPublicSnapshot().lastRun.lastCommandType, 'mission_execution_abort');
  assert.match(logs.join('\n'), /MISSION_EXECUTION_ABORTED .*cleared=3 .*source=efb/);
});

test('abort after the simulator was closed releases the run without touching the old simulator bridge', async (t) => {
  const manager = committedManager(t);
  const cleanupCalls = [];
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true, log: () => {} });
  const bridge = runtime.attachSimulator({
    getLivePosition: () => null,
    dispatchCommand: () => ({ ok: true, status: 'noop', sideEffect: false }),
    cleanupMission: async request => { cleanupCalls.push(request); return { ok: true, status: 'ok', cleared: 1, sideEffect: true }; }
  });
  assert.equal(runtime.detachSimulator(bridge), true);
  const run = manager.getActiveRun();
  const aborted = await runtime.executeIntent({
    commandId: 'intent-abort-after-sim-close',
    intent: 'abort_mission',
    missionId: run.missionId,
    runId: run.runId,
    expectedRevision: run.revision,
    payload: { reason: 'mission-reset-simulator-disconnected' },
    deferEffects: true,
    controllerSession: { clientId: 'web-relay', role: 'web' }
  });
  assert.equal(aborted.ok, true);
  assert.equal(aborted.cleanup.status, 'simulator_not_connected');
  assert.equal(cleanupCalls.length, 0, 'a closed simulator has nothing left to clean up');
  assert.equal(manager.getActiveRun(), null);
  assert.equal(manager.getPublicSnapshot().lastRun.state, 'aborted');
});

for (const role of ['efb', 'toolbar']) test(`${role}-only reset clears manifest and persists a fresh planned run without a browser`, async t => {
  const bundle = aptBundle();
  bundle.missionState.currentMissionData.mission = 'Retained order';
  bundle.runtime.cargoManifest.items = [
    { id: 'box', itemType: 'cargo', status: 'loaded', loadedAt: 50, healthPct: 45, log: { damaged: true } },
    { id: 'pax', itemType: 'passenger', status: 'loaded', handoffComplete: true, handedOffAt: 50 },
    { id: 'kit', itemType: 'equipment', status: 'loaded', persistentEquipment: true, persistentEquipmentInherited: true, loadedAt: 25 }
  ];
  bundle.runtime.cargoManifest.dispatchSignature = { by: 'Pilot', scope: 'departure', at: 50 };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { legacyBundle: bundle });
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-efb-reset-'));
  const storageFile = path.join(directory, 'authority.json');
  const manager = committedManager(t, bundle, storageFile);
  const calls = [];
  let cleanupSucceeds = false;
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true });
  runtime.attachSimulator({
    getLivePosition: () => null,
    dispatchCommand: () => { throw Error('reset must not spawn, board or load automatically'); },
    cleanupMission: async () => {
      calls.push('cleanup');
      assert.equal(manager.getExecutionSnapshot().state.manifest.dispatchSignature.by, 'Pilot');
      return cleanupSucceeds ? { ok: true, status: 'ok', cleared: 2 } : { ok: false, status: 'error', error: 'scene_cleanup_failed' };
    }
  });
  const previous = manager.getActiveRun();
  const rejected = await runtime.executeIntent({ commandId: 'efb-reset-failed', intent: 'abort_mission',
    missionId: previous.missionId, runId: previous.runId, expectedRevision: previous.revision,
    payload: { reason: 'map-toolbar-reset', resetToPlanned: true }, controllerSession: { clientId: 'efb-only', role } });
  assert.equal(rejected.ok, false);
  assert.equal(manager.getActiveRun().runId, previous.runId);
  assert.equal(manager.getExecutionSnapshot().state.manifest.dispatchSignature.by, 'Pilot');
  cleanupSucceeds = true;
  const result = await runtime.executeIntent({ commandId: 'efb-reset', intent: 'abort_mission',
    missionId: previous.missionId, runId: previous.runId, expectedRevision: previous.revision,
    payload: { reason: 'map-toolbar-reset', resetToPlanned: true }, controllerSession: { clientId: 'efb-only', role } });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.resetToPlanned, true);
  assert.deepEqual(calls, ['cleanup', 'cleanup']);
  const current = manager.getActiveRun({ includeBundle: true });
  assert.notEqual(current.runId, previous.runId);
  assert.equal(current.missionId, previous.missionId);
  assert.equal(current.phase, 'planned');
  assert.equal(current.resumeBundle.missionState.currentMissionData.mission, 'Retained order');
  for (const snapshot of [manager.getExecutionSnapshot(), createMissionAuthorityManager({
    storageFile, executionAuthorityEnabled: true
  }).getExecutionSnapshot()]) {
    assert.equal(snapshot.state.manifest.dispatchSignature, null);
    assert.deepEqual(snapshot.state.manifest.items.map(item => item.status), ['pending', 'pending', 'loaded']);
    assert.equal(snapshot.state.manifest.items[0].healthPct, 100);
    assert.deepEqual(snapshot.state.manifest.items[0].log, {});
    assert.equal(snapshot.state.manifest.items[1].handoffComplete, false);
    assert.equal(snapshot.state.flags.loadConfirmed, false);
    assert.deepEqual(snapshot.state.effects, []);
    assert.ok(snapshot.view.allowedActions.includes('prepare_mission'));
  }
  const view = require('./tracker-efb-mission-view-core.js').projectTrackerEfbMissionView(current, null, null, manager.getPublicSnapshot().execution);
  assert.ok(view.ui);
  assert.equal(view.manifest.dispatchSignature, null);
  assert.equal(view.manifest.items[0].status, 'pending');
  const stale = await runtime.executeIntent({ commandId: 'late-old-load', intent: 'set_manifest_item',
    missionId: previous.missionId, runId: previous.runId, expectedRevision: previous.revision,
    payload: { itemId: 'box', action: 'load' }, controllerSession: { clientId: 'old-client', role } });
  assert.equal(stale.ok, false);
  assert.equal(manager.getExecutionSnapshot().state.manifest.items[0].status, 'pending');
});

test('tracker abort retains authority when simulator cleanup fails', async (t) => {
  const manager = committedManager(t);
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true });
  runtime.attachSimulator({
    getLivePosition: () => null,
    dispatchCommand: () => ({ ok: true, status: 'noop', sideEffect: false }),
    cleanupMission: async () => ({ ok: false, status: 'error', error: 'sim_cleanup_failed', cleared: 0 })
  });
  const run = manager.getActiveRun();
  const aborted = await runtime.executeIntent({
    commandId: 'intent-abort-failed',
    intent: 'abort_mission',
    missionId: run.missionId,
    runId: run.runId,
    expectedRevision: run.revision
  });

  assert.equal(aborted.ok, false);
  assert.equal(aborted.error, 'sim_cleanup_failed');
  assert.equal(manager.getActiveRun().runId, run.runId);
});

test('tracker abort releases authority with a payload warning when simulator is disconnected', async (t) => {
  const manager = committedManager(t);
  const run = manager.getActiveRun();
  const recoveryCredentials = { missionId: run.missionId, runId: run.runId };
  assert.equal(manager.recordExecutionPayloadRecovery({
    ...recoveryCredentials,
    action: 'capture',
    baseline: {
      payloadAdapter: 'msfs_payload_stations',
      payloadStationCount: 2,
      sampledStationCount: 2,
      stations: [{ index: 1, weightLbs: 170 }, { index: 2, weightLbs: 0 }]
    }
  }).ok, true);
  assert.equal(manager.recordExecutionPayloadRecovery({ ...recoveryCredentials, action: 'write_attempted' }).ok, true);
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true });
  const blocked = await runtime.executeIntent({
    commandId: 'intent-abort-without-simulator',
    intent: 'abort_mission',
    missionId: run.missionId,
    runId: run.runId,
    expectedRevision: run.revision
  });
  assert.equal(blocked.ok, true);
  assert.equal(blocked.cleanup.payloadRestore.error, 'mission_payload_restore_simulator_not_connected');
  assert.equal(manager.getActiveRun(), null);
});

test('disabled runtime remains read-only and cannot attach simulator effects', () => {
  const manager = { getActiveRun: () => null };
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: false });
  assert.equal(runtime.executionAuthority, 'web');
  assert.equal(runtime.executeIntent, null);
  assert.equal(runtime.attachSimulator({}), null);
  assert.equal(runtime.observeTelemetry({}).error, 'mission_execution_runtime_disabled');
});


for (const approachOnGround of [false, true]) {
test(`stalled voice does not block cargo; APT approach triggers once at 4 NM (onGround=${approachOnGround})`, async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [
    { id: 'pax', itemType: 'passenger', required: true, status: 'pending', passengerCount: 1, deliverAtDestination: true },
    { id: 'box', itemType: 'cargo', required: true, status: 'pending', deliverAtDestination: true }
  ];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger' } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const originalGetActiveRun = manager.getActiveRun;
  manager.getActiveRun = options => {
    assert.notEqual(options?.includeBundle, true, 'runtime must not copy the mission seed for telemetry or effect dispatch');
    return originalGetActiveRun(options);
  };
  let releaseBoarding;
  const calls = [];
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true,
    playBoardingVoice: request => {
      calls.push(request.effect.type);
      if (request.effect.type === 'voice.boarding') return new Promise(resolve => { releaseBoarding = resolve; });
      return { ok: true, status: 'completed', voiceOutcome: { schema: 'ga.mission-voice-outcome.v1', kind: 'approach', status: 'ok', text: 'Anflug.', playback: 'completed' } };
    }
  });
  runtime.attachSimulator({
    getLivePosition: () => ({ lat: 48.1, lon: 8.2, alt: 500, hdg: 90 }),
    dispatchCommand: () => ({ ok: true, status: 'completed', sideEffect: false }),
    syncPayloadBeforeStart: () => ({ ok: true, status: 'completed', sideEffect: false }),
    syncPayloadManifestState: () => ({ ok: true, status: 'completed', sideEffect: false })
  });
  let seq = 0;
  const intent = async (name, payload = {}) => {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision,
      commandId: `regression-${++seq}`, intent: name, payload });
    assert.equal(result.ok, true, JSON.stringify(result));
  };
  await intent('prepare_mission');
  await intent('start_boarding');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof releaseBoarding, 'function');
  await intent('set_manifest_item', { itemId: 'box', action: 'load' });
  assert.equal(manager.getExecutionSnapshot().state.cargo.items.find(item => item.id === 'box').status, 'loaded');
  releaseBoarding({ ok: true, status: 'completed' });
  await new Promise(resolve => setImmediate(resolve));
  await intent('sign_manifest');
  await intent('confirm_load');
  await intent('start_mission');
  runtime.observeTelemetry({ observedAt: 10000, lat: 48.1, lon: 8.2, onGround: false, gsKts: 60 });
  runtime.observeTelemetry({ observedAt: 12000, lat: 48.1, lon: 8.2, onGround: false, gsKts: 65 });
  assert.equal(manager.getExecutionSnapshot().state.phase, 'enroute');
  assert.equal(calls.filter(type => type === 'voice.approach').length, 0);
  runtime.observeTelemetry({ observedAt: 14000, lat: 48.28, lon: 8.48, onGround: approachOnGround, gsKts: 65, simPaused: true });
  assert.equal(manager.getExecutionSnapshot().state.effects.filter(effect => effect.type === 'voice.approach').length, 0);
  runtime.observeTelemetry({ observedAt: 16000, lat: 48.28, lon: 8.48, onGround: approachOnGround, gsKts: 65 });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.filter(type => type === 'voice.approach').length, 1);
  runtime.observeTelemetry({ observedAt: 18000, lat: 48.29, lon: 8.49, onGround: false, gsKts: 65 });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.filter(type => type === 'voice.approach').length, 1);
  assert.equal(manager.getExecutionSnapshot().state.voice.approach.text, 'Anflug.');
});

}

test('central comfort trigger persists its cooldown and does not repeat after runtime recreation', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {},
    baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const calls = [];
  const options = { authorityManager: manager, enabled: true, playBoardingVoice: request => {
    calls.push(request.effect.type);
    return { ok: true, status: 'completed', voiceOutcome: { kind: request.effect.payload.kind || 'boarding', text: 'Komforttest', status: 'ok' } };
  } };
  let runtime = createTrackerMissionExecutionRuntime(options);
  const simulator = { getLivePosition: () => ({ lat: 48.1, lon: 8.2 }),
    dispatchCommand: () => ({ ok: true, status: 'completed' }), syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }),
    syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) };
  runtime.attachSimulator(simulator);
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision,
      commandId: `flight-trigger-${++seq}`, intent });
    assert.equal(result.ok, true, JSON.stringify(result));
    await new Promise(resolve => setImmediate(resolve));
  }
  const tick = observedAt => runtime.observeTelemetry({ observedAt, lat: 48.2, lon: 8.3, onGround: false,
    gsKts: 70, aglFt: 2000, gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 50 });
  for (let now = 100000; now <= 101500; now += 250) { tick(now); await new Promise(resolve => setImmediate(resolve)); }
  assert.equal(calls.filter(type => type === 'voice.flight').length, 1);
  assert.equal(manager.getExecutionSnapshot().state.voice.flight.kind, 'comfort');
  const run = manager.getActiveRun();
  assert.equal(manager.getExecutionRuntimeContext({ missionId: run.missionId, runId: run.runId }).flightVoiceState.count, 1);
  runtime.detachSimulator();
  runtime = createTrackerMissionExecutionRuntime(options); runtime.attachSimulator(simulator);
  for (let now = 102000; now < 106000; now += 250) { tick(now); await new Promise(resolve => setImmediate(resolve)); }
  assert.equal(calls.filter(type => type === 'voice.flight').length, 1);
  const snapshot = manager.getExecutionSnapshot();
  assert.equal(manager.applyExecutionEvent({ missionId: snapshot.missionId, runId: snapshot.runId,
    expectedRevision: snapshot.authorityRevision, expectedExecutionRevision: snapshot.executionRevision,
    expectedExecutionStateHash: snapshot.executionStateHash, commandId: 'pending-approach',
    event: { eventId: 'pending-approach', type: 'APT_APPROACH_VOICE_REQUESTED',
      sequence: snapshot.executionRevision + 1, occurredAt: 190000, payload: {} }
  }).ok, true);
  for (let now = 200000; now < 204000; now += 250) tick(now);
  assert.equal(manager.getExecutionSnapshot().state.effects.filter(effect => effect.type === 'voice.flight' && effect.payload.kind === 'comfort').length, 1,
    'a requested approach already blocks comfort, before any voice ACK');
});

test('threshold remarks: nausea below 50/30 % comfort and broken cargo at 50/35 % condition, each once', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 },
    { id: 'box', itemType: 'cargo', label: 'Ersatzteilkiste', status: 'pending', required: true, weightLbs: 20, healthPct: 100 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {},
    baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const requests = [];
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true, playBoardingVoice: request => {
    requests.push(request.effect);
    return { ok: true, status: 'completed', voiceOutcome: { kind: request.effect.payload.kind || 'boarding', text: 'Test', status: 'ok' } };
  } });
  runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.1, lon: 8.2 }),
    dispatchCommand: () => ({ ok: true, status: 'completed' }), syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }),
    syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) });
  let seq = 0;
  for (const [intent, payload] of [['prepare_mission'], ['start_boarding'], ['set_manifest_item', { itemId: 'box', action: 'load' }],
    ['sign_manifest'], ['confirm_load'], ['start_mission']]) {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision,
      commandId: `distress-${++seq}`, intent, payload: payload || {} });
    assert.equal(result.ok, true, JSON.stringify(result));
    await new Promise(resolve => setImmediate(resolve));
  }
  // Hard pull-ups every 6 s: each one is a severe pilot event and raises the cargo stress peak.
  for (let now = 100000; now <= 400000; now += 1000) {
    const spike = (now / 1000) % 6 === 0;
    runtime.observeTelemetry({ observedAt: now, lat: 48.2, lon: 8.3, onGround: false, gsKts: 90, aglFt: 2000, altFt: 2500,
      gForce: spike ? Math.min(4.4, 2 + (now - 100000) / 60000) : 1, bankDeg: 0, vsFpm: 0, windKts: 5 });
    await new Promise(resolve => setImmediate(resolve));
  }
  const distress = requests.filter(effect => effect.type === 'voice.flight' && /_distress$/.test(effect.payload.kind))
    .map(effect => `${effect.payload.kind}:${effect.payload.stage}`);
  assert.deepEqual([...distress].sort(), ['cargo_distress:broken', 'cargo_distress:damaged', 'pax_distress:queasy', 'pax_distress:sick'], distress.join(','));
  const sick = requests.find(effect => effect.payload.kind === 'pax_distress' && effect.payload.stage === 'sick');
  assert.match(sick.payload.prompt, /Spucktüte/);
  assert.match(sick.payload.ttsStyle, /elend/);
  const broken = requests.find(effect => effect.payload.kind === 'cargo_distress' && effect.payload.stage === 'broken');
  assert.match(broken.payload.prompt, /Pflichtladung für diesen Auftrag \(Ersatzteilkiste\)/);
  const control = manager.getPublicSnapshot().execution;
  assert.ok(control.cargoLive.conditionPct <= 35, JSON.stringify(control.cargoLive));
  assert.deepEqual(control.cargoLive.requiredBroken, ['Ersatzteilkiste']);
  const { projectTrackerEfbMissionView } = require('./tracker-efb-mission-view-core.js');
  const { view } = projectTrackerEfbMissionView(manager.getPublicSnapshot({ includeBundle: true }).activeRun, {}, null, control);
  assert.equal(view.feedback.find(row => row.label === 'Ladung kaputt')?.tone, 'danger', JSON.stringify(view.feedback));
  assert.ok(view.cargo.conditionPct <= 35);
});

// Run the real Standalone landing-fallback branch against the same trace.
const vm = require('node:vm');
const standaloneSync = fs.readFileSync(path.join(__dirname, '../sync.js'), 'utf8');
const fallbackStart = standaloneSync.indexOf('    if (!r.armed || !r.hadAirbornePhase) return;');
const fallbackEnd = standaloneSync.indexOf('        if ((now - r.lowSpeedSince) >= 5000)', fallbackStart);
assert.ok(fallbackStart >= 0 && fallbackEnd > fallbackStart);
const standaloneFallback = standaloneSync.slice(fallbackStart, fallbackEnd)
  + '\n} else { r.lowSpeedSince = 0; }';
for (const scenario of [
  { name: 'first slow candidate inside 4.5 NM', steps: [{}], expected: 1 },
  { name: 'slow candidate before ground contact', steps: [{ onGround: false }], expected: 1 },
  { name: 'no previous flight', airborne: false, steps: [{}], expected: 0 },
  { name: '18 kt boundary', steps: [{ gsKts: 18 }], expected: 0 },
  { name: '140 ft boundary', steps: [{ aglFt: 140 }], expected: 0 },
  { name: 'outside 4.5 NM', steps: [{ distance: 4.51 }], expected: 0 },
  { name: 'just inside 4.5 NM', steps: [{ distance: 4.499 }], expected: 1 },
  { name: 'continuous low speed entering radius does not retrigger', steps: [{ distance: 4.6 }, {}], expected: 0 },
  { name: 'new low speed candidate after acceleration', steps: [{ distance: 4.6 }, { gsKts: 20 }, {}], expected: 1 },
  { name: 'paused candidate does not consume trigger', steps: [{ simPaused: true }, {}], expected: 1 },
  { name: 'menu candidate does not consume trigger', steps: [{ inMenuOrMap: true }, {}], expected: 1 },
  { name: 'fallback and normal approach remain once-only', steps: [{}, {}, { distance: 3.8 }], expected: 1 }
]) test(`Standalone landing approach parity: ${scenario.name}`, async t => {
  const bundle = aptBundle();
  bundle.missionState.routeWaypoints = [{ lat: 48.38, lng: 8.5 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger' } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true,
    playBoardingVoice: () => ({ ok: true, status: 'completed' }) });
  t.after(() => runtime.detachSimulator());
  runtime.attachSimulator({
    dispatchCommand: () => ({ ok: true, status: 'completed' }),
    syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }),
    getLivePosition: () => ({ lat: 48.38, lon: 8.5, alt: 1500, hdg: 180 })
  });
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'confirm_load', 'start_mission']) {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ missionId: run.missionId, runId: run.runId,
      expectedRevision: run.revision, commandId: `fallback-${++seq}`, intent });
    assert.equal(result.ok, true, JSON.stringify(result));
    await new Promise(resolve => setImmediate(resolve));
  }
  const airborne = scenario.airborne !== false;
  if (airborne) for (const observedAt of [10000, 14000, 18000]) runtime.observeTelemetry({
    observedAt, lat: 48.38, lon: 8.5, altFt: 2000, aglFt: 600, onGround: false, gsKts: 65
  });
  let expectedCalls = 0;
  const reference = { r: { armed: airborne, hadAirbornePhase: airborne, lowSpeedSince: 0 },
    missionRuntime: {}, smoothedVS: 0, lat: 0, lon: 0,
    _missionBushRequiresReturnHome: () => false,
    _distanceToMissionTargetNm: () => reference.distance,
    window: { lastLiveFlightData: {}, triggerPaxAtTarget() { expectedCalls = 1; } } };
  vm.createContext(reference);
  for (const [index, step] of scenario.steps.entries()) {
    const distance = step.distance ?? 4.4;
    const sample = { observedAt: 20000 + index * 1000, lon: 8.5,
      lat: 48.3 + distance / (6371 / 1.852 * Math.PI / 180),
      altFt: 1400, onGround: true, gsKts: 17, aglFt: 139, ...step };
    reference.now = sample.observedAt;
    reference.gs = sample.gsKts;
    reference.agl = sample.aglFt;
    reference.distance = distance;
    if (!sample.simPaused && !sample.inMenuOrMap) vm.runInContext(`(function(){${standaloneFallback}})()`, reference);
    runtime.observeTelemetry(sample);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(manager.getExecutionSnapshot().state.effects.filter(effect => effect.type === 'voice.approach').length,
      expectedCalls, `trace step ${index}`);
  }
  assert.equal(expectedCalls, scenario.expected);
});

test('off-destination cooldown can expire after GROUND_STILL, until the original recorder resets', async t => {
  const bundle = aptBundle();
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger',
    passenger: {}, departure: { lat: 48.1, lon: 8.2 }, baseContext: 'Passagier' } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const run = manager.getActiveRun();
  manager.recordExecutionRuntimeContext({ missionId: run.missionId, runId: run.runId,
    context: { flightVoiceState: { offDestLastAt: 104000 } } });
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true,
    playBoardingVoice: () => ({ ok: true, status: 'completed' }) });
  t.after(() => runtime.detachSimulator());
  runtime.attachSimulator({ dispatchCommand: () => ({ ok: true, status: 'completed' }),
    syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }),
    getLivePosition: () => ({ lat: 48.1, lon: 8.2 }) });
  for (const intent of ['prepare_mission', 'start_boarding', 'confirm_load', 'start_mission']) {
    const current = manager.getActiveRun();
    assert.equal((await runtime.executeIntent({ missionId: current.missionId, runId: current.runId,
      expectedRevision: current.revision, commandId: `offdest-${intent}`, intent })).ok, true);
    await new Promise(resolve => setImmediate(resolve));
  }
  const tick = (observedAt, ground) => runtime.observeTelemetry({ observedAt, lat: 48.1, lon: 8.2,
    onGround: ground, gsKts: ground ? 0 : 65, aglFt: ground ? 0 : 600, altFt: ground ? 1000 : 1600 });
  for (const at of [180000,184000,188000]) tick(at, false);
  tick(190000,true);tick(193000,true);
  const calls = () => manager.getExecutionSnapshot().state.effects.filter(effect => effect.type === 'voice.flight' && effect.payload.kind === 'off_destination');
  assert.equal(calls().length, 0);
  tick(194500,true);
  assert.equal(calls().length, 1, 'cooldown expired on a noop telemetry tick');
  tick(195001,true);tick(300000,true);
  assert.equal(calls().length, 1, 'stable landing reset does not invent repeated landing warnings');
});

test('long loading sessions checkpoint their journal and still confirm payload and restore', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = Array.from({ length: 35 }, (_, i) => ({
    id: `box-${i}`, itemType: 'cargo', required: true, status: 'loaded',
    label: `Equipment ${i} ${'description '.repeat(12)}`, weightLbs: 2, deliverAtDestination: true
  }));
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  for (let index = 0; index < 190; index++) {
    const snapshot = manager.getExecutionSnapshot();
    const result = manager.applyExecutionEvent({
      missionId: snapshot.missionId, runId: snapshot.runId,
      expectedRevision: snapshot.authorityRevision, expectedExecutionRevision: snapshot.executionRevision,
      expectedExecutionStateHash: snapshot.executionStateHash,
      event: { type: index === 0 ? 'PREPARE_REQUESTED' : index === 2 ? 'BOARDING_STARTED' : (index === 1 || index === 3) ? 'EFFECT_ACKNOWLEDGED' : 'CARGO_STATE_CHANGED', eventId: `many-loads-${index}`, sequence: snapshot.executionRevision + 1,
        occurredAt: 10000 + index, payload: (index === 1 || index === 3)
          ? { effectId: snapshot.state.effects.at(-1).effectId, status: 'completed' } : { manifest: snapshot.state.manifest } }
    });
    assert.equal(result.ok, true, `event ${index}: ${JSON.stringify(result)}`);
  }
  const runtime = createTrackerMissionExecutionRuntime({ enabled: true, authorityManager: manager,
    payloadSyncBeforeStart: () => ({ ok: true, status: 'completed' }) });
  // Runtime start on a started run: the first running-simulator sample continues it.
  runtime.attachSimulator({ getLivePosition: () => null, dispatchCommand: () => ({ ok: true, status: 'completed' }) });
  runtime.observeTelemetry({ observedAt: Date.now(), lat: 48, lon: 8, onGround: true, gsKts: 0 });
  assert.equal(manager.getExecutionInterruption(), null);
  const run = manager.getActiveRun();
  assert.equal((await runtime.executeIntent({ intent: 'confirm_load', commandId: 'confirm-after-many-loads',
    missionId: run.missionId, runId: run.runId, expectedRevision: run.revision })).ok, true);
  const snapshot = manager.getExecutionSnapshot();
  assert.equal(snapshot.state.flags.loadConfirmed, true);
  const replay = executionCore.replay(manager.getActiveRun({ includeBundle: true }).resumeBundle.executionReplay);
  assert.equal(replay.stateHash, snapshot.executionStateHash);
  assert.equal(replay.state.cargo.items.length, 35);
  const saved = manager.getActiveRun({ includeBundle: true }).resumeBundle;
  const receipt = saved.executionEventReceipts.at(-1);
  const index = Number(receipt.eventId.split('-').at(-1));
  const duplicate = manager.applyExecutionEvent({ missionId: run.missionId, runId: run.runId,
    event: { type: 'CARGO_STATE_CHANGED', eventId: receipt.eventId, sequence: receipt.sequence,
      occurredAt: 10000 + index, payload: { manifest: snapshot.state.manifest } } });
  assert.equal(duplicate.duplicate, true, JSON.stringify(duplicate));
  const changedDuplicate = manager.applyExecutionEvent({ missionId: run.missionId, runId: run.runId,
    event: { type: 'CARGO_STATE_CHANGED', eventId: receipt.eventId, sequence: receipt.sequence,
      occurredAt: 10000 + index, payload: { manifest: {} } } });
  assert.equal(changedDuplicate.error, 'mission_execution_event_id_conflict');
});

test('cargo close is a shared run event and changes no mission flags or manifest', async t => {
  const manager = committedManager(t);
  const runtime = createTrackerMissionExecutionRuntime({ enabled: true, authorityManager: manager });
  const before = manager.getExecutionSnapshot().state;
  const run = manager.getActiveRun();
  const result = await runtime.executeIntent({ intent: 'close_cargo_window', commandId: 'close-on-phone',
    missionId: run.missionId, runId: run.runId, expectedRevision: run.revision });
  assert.equal(result.ok, true);
  const after = manager.getExecutionSnapshot().state;
  assert.match(after.cargoWindowCloseId, /close-on-phone/);
  assert.deepEqual(after.flags, before.flags);
  assert.deepEqual(after.manifest, before.manifest);
  assert.equal(manager.getPublicSnapshot().execution.cargoWindowCloseId, after.cargoWindowCloseId);
});

test('prepare mission prewarms boarding without waiting for voice generation', async t => {
  const manager=committedManager(t);const calls=[];
  const runtime=createTrackerMissionExecutionRuntime({authorityManager:manager,enabled:true,
    prepareBoardingVoice:request=>{calls.push(request);return new Promise(()=>{});} });
  runtime.attachSimulator({getLivePosition:()=>({lat:48.3,lon:8.5,alt:500,hdg:90}),
    dispatchCommand:()=>({ok:true,status:'completed',sideEffect:false})});
  const run=manager.getActiveRun();
  const result=await runtime.executeIntent({commandId:'prepare-prewarm',intent:'prepare_mission',
    missionId:run.missionId,runId:run.runId,expectedRevision:run.revision,deferEffects:true});
  await Promise.resolve();
  assert.equal(result.ok,true);
  assert.equal(calls.length,1);
  assert.equal(calls[0].runId,run.runId);
  assert.equal(calls[0].livePosition.lat,48.3);
});

test('deferred intent resolves its ACK before starting simulator effects', async t => {
  const manager = committedManager(t);
  const calls = [];
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true });
  runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.3, lon: 8.5, alt: 500, hdg: 90 }),
    dispatchCommand: () => { calls.push('sim'); return { ok: true, status: 'completed', sideEffect: false }; } });
  const run = manager.getActiveRun();
  const result = await runtime.executeIntent({ commandId: 'deferred-prepare', intent: 'prepare_mission',
    missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, deferEffects: true });
  calls.push('ack');
  assert.equal(result.ok, true);
  assert.deepEqual(calls, ['ack']);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls[1], 'sim');
});

test('opening cargo is a shared presentation event; close and reopen retain mission truth', async t => {
  const manager = committedManager(t);
  const runtime = createTrackerMissionExecutionRuntime({ enabled: true, authorityManager: manager });
  const before = manager.getExecutionSnapshot().state;
  async function intent(name, commandId, payload) {
    const run = manager.getActiveRun();
    return runtime.executeIntent({ intent: name, commandId, payload, missionId: run.missionId, runId: run.runId, expectedRevision: run.revision });
  }
  assert.equal((await intent('open_cargo_window', 'open-phone', { mode: 'unload' })).ok, true);
  let control = manager.getPublicSnapshot().execution;
  assert.match(control.cargoWindowOpenId, /open-phone/); assert.equal(control.cargoWindowMode, 'unload');
  assert.equal((await intent('close_cargo_window', 'close-efb')).ok, true);
  assert.equal(manager.getPublicSnapshot().execution.cargoWindowOpenId, null);
  assert.equal((await intent('open_cargo_window', 'reopen-efb', { mode: 'load' })).ok, true);
  control = manager.getPublicSnapshot().execution;
  assert.equal(control.cargoWindowCloseId, null); assert.equal(control.cargoWindowMode, 'load');
  assert.deepEqual(manager.getExecutionSnapshot().state.manifest, before.manifest);
  assert.deepEqual(manager.getExecutionSnapshot().state.flags, before.flags);
});

for (const narrativeSchema of [null, 'charter-idea.v1']) test(`${narrativeSchema || 'generic'} route narrative triggers on tracker telemetry and survives runtime recreation without DOM`, async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {},
    narrativeEvents: [{atPercent: 20, intent: 'Gemeinsame Vorfreude'}], baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } };
  if (narrativeSchema) {
    bundle.missionState.currentMissionData.charterIdea = { schema: narrativeSchema };
    bundle.executionEffectPlan.effects['voice.approach'].context.speaker = { narrativeSchema };
  }
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const calls = [];
  const options = { authorityManager: manager, enabled: true, playBoardingVoice: request => {
    calls.push(request.effect.type);
    return { ok: true, status: 'completed', voiceOutcome: { kind: request.effect.payload.kind || 'boarding', text: 'Komforttest', status: 'ok' } };
  } };
  let runtime = createTrackerMissionExecutionRuntime(options);
  const simulator = { getLivePosition: () => ({ lat: 48.1, lon: 8.2 }),
    dispatchCommand: () => ({ ok: true, status: 'completed' }), syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }),
    syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) };
  runtime.attachSimulator(simulator);
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision,
      commandId: `flight-trigger-${++seq}`, intent });
    assert.equal(result.ok, true, JSON.stringify(result));
    await new Promise(resolve => setImmediate(resolve));
  }
  const tick = observedAt => runtime.observeTelemetry({ observedAt, lat: 48.2, lon: 8.3, onGround: false, slewActive: true, slewMode: true, isSlewActive: true, slewTelemetryStatus: 'error',
    gsKts: 70, aglFt: 2000, gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 0 });
  for (let now = 100000; now <= 101500; now += 250) { tick(now); await new Promise(resolve => setImmediate(resolve)); }
  assert.equal(calls.filter(type => type === 'voice.flight').length, 1);
  assert.equal(manager.getExecutionSnapshot().state.voice.flight.kind, 'route_story');
  const run = manager.getActiveRun();
  assert.equal(manager.getExecutionRuntimeContext({ missionId: run.missionId, runId: run.runId }).flightVoiceState.routeVoice.done.length, 1);
  runtime.detachSimulator();
  runtime = createTrackerMissionExecutionRuntime(options); runtime.attachSimulator(simulator);
  for (let now = 102000; now < 106000; now += 250) { tick(now); await new Promise(resolve => setImmediate(resolve)); }
  assert.equal(calls.filter(type => type === 'voice.flight').length, 1);
  const snapshot = manager.getExecutionSnapshot();
  assert.equal(manager.applyExecutionEvent({ missionId: snapshot.missionId, runId: snapshot.runId,
    expectedRevision: snapshot.authorityRevision, expectedExecutionRevision: snapshot.executionRevision,
    expectedExecutionStateHash: snapshot.executionStateHash, commandId: 'pending-approach',
    event: { eventId: 'pending-approach', type: 'APT_APPROACH_VOICE_REQUESTED',
      sequence: snapshot.executionRevision + 1, occurredAt: 190000, payload: {} }
  }).ok, true);
  for (let now = 200000; now < 204000; now += 250) tick(now);
  assert.equal(manager.getExecutionSnapshot().state.effects.filter(effect => effect.type === 'voice.flight' && effect.payload.kind === 'route_story').length, 1,
    'a requested approach already blocks comfort, before any voice ACK');
});

test('geo narrative triggers on tracker telemetry and survives runtime recreation without DOM', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {},
    narrativeEvents: [{geo: {lat:48.2,lon:8.3,radiusNm:1}, intent: 'Gemeinsame Vorfreude'}], baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const calls = [];
  const options = { authorityManager: manager, enabled: true, playBoardingVoice: request => {
    calls.push(request.effect.type);
    return { ok: true, status: 'completed', voiceOutcome: { kind: request.effect.payload.kind || 'boarding', text: 'Komforttest', status: 'ok' } };
  } };
  let runtime = createTrackerMissionExecutionRuntime(options);
  const simulator = { getLivePosition: () => ({ lat: 48.1, lon: 8.2 }),
    dispatchCommand: () => ({ ok: true, status: 'completed' }), syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }),
    syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) };
  runtime.attachSimulator(simulator);
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision,
      commandId: `flight-trigger-${++seq}`, intent });
    assert.equal(result.ok, true, JSON.stringify(result));
    await new Promise(resolve => setImmediate(resolve));
  }
  const tick = observedAt => runtime.observeTelemetry({ observedAt, lat: 48.2, lon: 8.3, onGround: false, slewActive: true, slewMode: true, isSlewActive: true, slewTelemetryStatus: 'error',
    gsKts: 70, aglFt: 2000, gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 0 });
  for (let now = 100000; now <= 101500; now += 250) { tick(now); await new Promise(resolve => setImmediate(resolve)); }
  assert.equal(calls.filter(type => type === 'voice.flight').length, 1);
  assert.equal(manager.getExecutionSnapshot().state.voice.flight.kind, 'route_story');
  const run = manager.getActiveRun();
  assert.equal(manager.getExecutionRuntimeContext({ missionId: run.missionId, runId: run.runId }).flightVoiceState.routeVoice.done.length, 1);
  runtime.detachSimulator();
  runtime = createTrackerMissionExecutionRuntime(options); runtime.attachSimulator(simulator);
  for (let now = 102000; now < 106000; now += 250) { tick(now); await new Promise(resolve => setImmediate(resolve)); }
  assert.equal(calls.filter(type => type === 'voice.flight').length, 1);
  const snapshot = manager.getExecutionSnapshot();
  assert.equal(manager.applyExecutionEvent({ missionId: snapshot.missionId, runId: snapshot.runId,
    expectedRevision: snapshot.authorityRevision, expectedExecutionRevision: snapshot.executionRevision,
    expectedExecutionStateHash: snapshot.executionStateHash, commandId: 'pending-approach',
    event: { eventId: 'pending-approach', type: 'APT_APPROACH_VOICE_REQUESTED',
      sequence: snapshot.executionRevision + 1, occurredAt: 190000, payload: {} }
  }).ok, true);
  for (let now = 200000; now < 204000; now += 250) tick(now);
  assert.equal(manager.getExecutionSnapshot().state.effects.filter(effect => effect.type === 'voice.flight' && effect.payload.kind === 'route_story').length, 1,
    'a requested approach already blocks comfort, before any voice ACK');
});

test('tracker audio can enable narration after muted handoff', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {},
    enabled:false, audioEnabled:false, narrativeEvents: [{atPercent: 20, intent: 'Gemeinsame Vorfreude'}], baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const calls = [];
  const options = { getAudioSettings: () => ({enabled:true,paxEnabled:true}), authorityManager: manager, enabled: true, playBoardingVoice: request => {
    calls.push(request.effect.type);
    return { ok: true, status: 'completed', voiceOutcome: { kind: request.effect.payload.kind || 'boarding', text: 'Komforttest', status: 'ok' } };
  } };
  let runtime = createTrackerMissionExecutionRuntime(options);
  const simulator = { getLivePosition: () => ({ lat: 48.1, lon: 8.2 }),
    dispatchCommand: () => ({ ok: true, status: 'completed' }), syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }),
    syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) };
  runtime.attachSimulator(simulator);
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision,
      commandId: `flight-trigger-${++seq}`, intent });
    assert.equal(result.ok, true, JSON.stringify(result));
    await new Promise(resolve => setImmediate(resolve));
  }
  const tick = observedAt => runtime.observeTelemetry({ observedAt, lat: 48.2, lon: 8.3, onGround: false,
    gsKts: 70, aglFt: 2000, gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 0 });
  for (let now = 100000; now <= 101500; now += 250) { tick(now); await new Promise(resolve => setImmediate(resolve)); }
  assert.equal(calls.filter(type => type === 'voice.flight').length, 1);
  assert.equal(manager.getExecutionSnapshot().state.voice.flight.kind, 'route_story');
  const run = manager.getActiveRun();
  assert.equal(manager.getExecutionRuntimeContext({ missionId: run.missionId, runId: run.runId }).flightVoiceState.routeVoice.done.length, 1);
  runtime.detachSimulator();
  runtime = createTrackerMissionExecutionRuntime(options); runtime.attachSimulator(simulator);
  for (let now = 102000; now < 106000; now += 250) { tick(now); await new Promise(resolve => setImmediate(resolve)); }
  assert.equal(calls.filter(type => type === 'voice.flight').length, 1);
  const snapshot = manager.getExecutionSnapshot();
  assert.equal(manager.applyExecutionEvent({ missionId: snapshot.missionId, runId: snapshot.runId,
    expectedRevision: snapshot.authorityRevision, expectedExecutionRevision: snapshot.executionRevision,
    expectedExecutionStateHash: snapshot.executionStateHash, commandId: 'pending-approach',
    event: { eventId: 'pending-approach', type: 'APT_APPROACH_VOICE_REQUESTED',
      sequence: snapshot.executionRevision + 1, occurredAt: 190000, payload: {} }
  }).ok, true);
  for (let now = 200000; now < 204000; now += 250) tick(now);
  assert.equal(manager.getExecutionSnapshot().state.effects.filter(effect => effect.type === 'voice.flight' && effect.payload.kind === 'route_story').length, 1,
    'a requested approach already blocks comfort, before any voice ACK');
});

test('Tracker preparation synchronizes initial manifest before boarding through the durable payload effect', async t => {
  const manager = committedManager(t);
  const payloadCalls = [];
  const runtime = createTrackerMissionExecutionRuntime({ enabled: true, authorityManager: manager, syncInitialPayload: true });
  runtime.attachSimulator({
    getLivePosition: () => ({ lat: 48.3, lon: 8.5, alt: 500, hdg: 90 }),
    syncPayloadManifestState: request => { payloadCalls.push(request); return { ok: true, status: 'completed', sideEffect: true }; },
    dispatchCommand: () => ({ ok: true, status: 'completed', sideEffect: false })
  });
  const run = manager.getActiveRun();
  const result = await runtime.executeIntent({ commandId: 'initial-payload', intent: 'prepare_mission',
    missionId: run.missionId, runId: run.runId, expectedRevision: run.revision });
  assert.equal(result.ok, true);
  await runtime.flush();
  assert.equal(payloadCalls.length, 1);
  assert.equal(manager.getExecutionSnapshot().state.flags.started, false);
  assert.equal(manager.getExecutionSnapshot().state.effects.find(e => e.type === 'payload.sync_manifest_state').status, 'completed');
  await runtime.flush();
  assert.equal(payloadCalls.length, 1, 'repeated pumping does not clear payload again');
});

test('private return and manual PAX use Tracker telemetry, pause handling and durable one-shot effects', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {},
    taskDomain:'private_return', privateReturn:{schema:'private-return.v1',phase:'return',visited:{name:'Besuchsplatz'},home:{name:'Heimatplatz'},outing:{occasion:'Ausstellung'}}, baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const calls = [];
  const options = { authorityManager: manager, enabled: true, playBoardingVoice: request => {
    calls.push(request.effect.type);
    const payload = request.effect.payload;
    // Such-Aktion (v690): Bei der Autobahn-Frage entscheidet die "KI" stumm look_outside (kein Text, nichts gespielt).
    const look = payload.action === 'pax_free_question' && (payload.paxActions || []).includes('look_outside') && /Autobahn/.test(payload.question || '');
    if (look) runtime.paxTextReady({ missionId: request.missionId, runId: request.runId, effectId: request.effect.effectId, text: '', actions: ['look_outside'] });
    return { ok: true, status: 'completed', voiceOutcome: { schema: 'ga.mission-voice-outcome.v1', kind: payload.kind || 'boarding',
      text: look ? '' : payload.action === 'pax_free_question' ? 'Ja, als Kind war ich oft am Platz.' : 'Komforttest', status: 'ok', playback: look ? 'skipped' : 'completed',
      ...(look ? { paxActions: ['look_outside'] } : {}) } };
  }, landscapeLookup: async (position, request) => ({ status: 'ok', features: request.direction === 'left'
    ? [{ kind: 'road', label: 'Strasse', name: 'Autobahn A 5', distanceNm: 1.6, side: 'links' }] : [] }) };
  let runtime = createTrackerMissionExecutionRuntime(options);
  const simulator = { getLivePosition: () => ({ lat: 48.1, lon: 8.2 }),
    dispatchCommand: () => ({ ok: true, status: 'completed' }), syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }),
    syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) };
  runtime.attachSimulator(simulator);
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision,
      commandId: `flight-trigger-${++seq}`, intent });
    assert.equal(result.ok, true, JSON.stringify(result));
    await new Promise(resolve => setImmediate(resolve));
  }
  const epoch=Date.now();
  const tick = (offset, extra={}) => runtime.observeTelemetry({ observedAt:epoch+offset, lat: 48.2, lon: 8.3, onGround: false,
    gsKts:70,aglFt:700,gForce:1,bankDeg:0,vsFpm:0,windKts:0,...extra });
  tick(100000); tick(130000,{simPaused:true}); tick(131000); tick(190999);
  assert.equal(manager.getExecutionSnapshot().state.effects.filter(e=>e.payload.kind==='private_return_departure').length,0);
  tick(191000); await new Promise(resolve=>setImmediate(resolve));
  assert.equal(manager.getExecutionSnapshot().state.effects.filter(e=>e.payload.kind==='private_return_departure').length,1);
  runtime.detachSimulator(); runtime=createTrackerMissionExecutionRuntime(options);runtime.attachSimulator(simulator);
  tick(260000); await new Promise(resolve=>setImmediate(resolve));
  assert.equal(manager.getExecutionSnapshot().state.effects.filter(e=>e.payload.kind==='private_return_departure').length,1);
  assert.ok(manager.getPublicSnapshot().execution.allowedActions.includes('pax_wellbeing'));
  assert.ok(manager.getPublicSnapshot().execution.allowedActions.includes('pax_weather'), 'calm weather is answerable too');
  let run=manager.getActiveRun();
  assert.equal((await runtime.executeIntent({missionId:run.missionId,runId:run.runId,expectedRevision:run.revision,commandId:'wellbeing-query',intent:'pax_wellbeing'})).ok,true);
  await new Promise(resolve=>setImmediate(resolve));
  const query=manager.getExecutionSnapshot().state.effects.find(e=>e.payload.kind==='pax_query');
  assert.match(query.payload.prompt,/Stimmung sehr zufrieden/);
  tick(266000,{windKts:30});
  assert.ok(manager.getPublicSnapshot().execution.allowedActions.includes('pax_weather'));
  // Pax-Menue (E1) und freie Frage (E3) im Flug.
  const execution=manager.getPublicSnapshot().execution;
  assert.equal(execution.paxFlightState,'enroute');
  assert.ok(execution.paxMenu.some(entry=>entry.id==='pax_flight_mood'));
  assert.ok(!execution.paxMenu.some(entry=>entry.id==='pax_flight_review'),'no review question in flight');
  assert.equal(execution.paxFreeQuestion,true);
  run=manager.getActiveRun();
  assert.equal((await runtime.executeIntent({missionId:run.missionId,runId:run.runId,expectedRevision:run.revision,commandId:'free-empty',intent:'pax_free_question',payload:{text:' '}})).error,'pax_question_empty');
  run=manager.getActiveRun();
  assert.equal((await runtime.executeIntent({missionId:run.missionId,runId:run.runId,expectedRevision:run.revision,commandId:'free-1',intent:'pax_free_question',payload:{text:'Warst du schon mal hier?'}})).ok,true);
  await new Promise(resolve=>setImmediate(resolve));
  const free=manager.getExecutionSnapshot().state.effects.filter(e=>e.payload.action==='pax_free_question').at(-1);
  assert.match(free.payload.fallbackText,/Gedanken/);
  if (free.payload.prompt) {
    assert.match(free.payload.prompt,/„Warst du schon mal hier\?“/);
    assert.match(free.payload.prompt,/Jetzt: Ihr seid in der Luft/);
  }
  // E6: Frage und tatsaechliche Antwort landen im Gespraechsverlauf und gehen in die naechste freie Frage.
  assert.equal(free.payload.question,'Warst du schon mal hier?');
  for (let i = 0; i < 20 && !manager.getExecutionSnapshot().state.voice.paxConversation; i++) await new Promise(resolve => setImmediate(resolve));
  const talk=manager.getExecutionSnapshot().state.voice.paxConversation;
  assert.equal(talk.at(-1).question,'Warst du schon mal hier?');
  assert.equal(talk.at(-1).answer,'Ja, als Kind war ich oft am Platz.');
  // E3b: Landschaftsfrage bekommt die Kartentreffer auf den Lagezettel.
  for (let i = 0; i < 20 && !manager.getPublicSnapshot().execution.allowedActions.includes('pax_weather'); i++) await new Promise(resolve => setImmediate(resolve));
  run=manager.getActiveRun();
  const landscapeResult=await runtime.executeIntent({missionId:run.missionId,runId:run.runId,expectedRevision:run.revision,commandId:'free-2',intent:'pax_free_question',payload:{text:'Was ist das für eine Autobahn links von uns?'}});
  assert.equal(landscapeResult.ok,true,JSON.stringify(landscapeResult));
  await new Promise(resolve=>setImmediate(resolve));
  // Such-Aktion (v688): Stufe 1 bietet look_outside an, ohne selbst zu suchen ...
  const autobahn=()=>manager.getExecutionSnapshot().state.effects.filter(e=>e.payload.action==='pax_free_question' && /Autobahn/.test(e.payload.question || ''));
  const lookFirst=autobahn()[0];
  assert.ok(lookFirst.payload.paxActions.includes('look_outside'));
  assert.doesNotMatch(lookFirst.payload.prompt || '',/Autobahn A 5/);
  if (lookFirst.payload.prompt) assert.match(lookFirst.payload.prompt,/\[AKTION: look_outside\]/);
  // ... die Antwort mit dem Kartentreffer folgt dem festen Fuellsatz der Entscheidung (v702).
  for (let i = 0; i < 40 && autobahn().length < 2; i++) { tick(270000 + i * 1000,{windKts:30}); await new Promise(resolve=>setImmediate(resolve)); }
  assert.equal(autobahn().length,2,'answer queued once after the decision');
  const landscapeCue=autobahn()[1];
  assert.equal(landscapeCue.payload.question,'Was ist das für eine Autobahn links von uns?');
  assert.equal(landscapeCue.payload.paxActions,undefined,'no action in the second answer');
  assert.match(landscapeCue.payload.fallbackText,/A 5/);
  if (landscapeCue.payload.prompt) assert.match(landscapeCue.payload.prompt,/links, ca\. 1,6 NM: Autobahn A 5/);
  assert.equal(landscapeCue.payload.afterEffectId,lookFirst.effectId,'plays after the filler of the decision (v702)');
  if (landscapeCue.payload.prompt) assert.match(landscapeCue.payload.prompt,/Du hast eben kurz hinausgeschaut\. Antworte ihm jetzt direkt auf seine Frage/);
  if (landscapeCue.payload.prompt) assert.doesNotMatch(landscapeCue.payload.prompt,/Du hast eben geantwortet/);
  if (landscapeCue.payload.prompt) assert.match(landscapeCue.payload.prompt,/Bisheriges Gespraech[\s\S]*Pilot: „Warst du schon mal hier\?“ \/ Du: „/);
  for (let i = 0; i < 40 && manager.getExecutionSnapshot().state.effects.some(e=>e.payload.action==='pax_free_question' && e.status!=='completed'); i++) {
    tick(310000 + i * 1000,{windKts:30}); await new Promise(resolve=>setImmediate(resolve)); }
  // E6: Beleidigung geht ohne Wortlaut raus, beim zweiten Mal schweigt der Pax (auch Menuefragen).
  const ask=async (id,text)=>{ for (let i = 0; i < 20 && !manager.getPublicSnapshot().execution.allowedActions.includes('pax_weather'); i++) await new Promise(resolve => setImmediate(resolve));
    run=manager.getActiveRun(); return runtime.executeIntent({missionId:run.missionId,runId:run.runId,expectedRevision:run.revision,commandId:id,intent:'pax_free_question',payload:{text}}); };
  { const r=await ask('rude-1','Du Idiot'); assert.equal(r.ok,true,JSON.stringify(r).slice(0,300)); }
  await new Promise(resolve=>setImmediate(resolve));
  const rude=manager.getExecutionSnapshot().state.effects.filter(e=>e.payload.action==='pax_free_question').at(-1);
  assert.equal(rude.payload.question,'[unfreundliche Bemerkung]');
  assert.doesNotMatch(JSON.stringify(rude.payload),/Idiot/);
  assert.equal((await ask('rude-2','Halt die Fresse')).ok,true);
  assert.equal((await ask('after-rude','Wie hoch sind wir?')).error,'pax_silent');
  run=manager.getActiveRun();
  assert.equal((await runtime.executeIntent({missionId:run.missionId,runId:run.runId,expectedRevision:run.revision,commandId:'after-rude-menu',intent:'pax_wellbeing'})).error,'pax_silent');
  runtime.detachSimulator();
});

test('pax lookout: watch request, then the pax reports traffic in his field of view once, in role', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {}, baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const logs = [];
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true, random: () => 0, log: line => logs.push(String(line)),
    playBoardingVoice: request => ({ ok: true, status: 'completed', voiceOutcome: { schema: 'ga.mission-voice-outcome.v1',
      kind: request.effect.payload.kind || 'boarding', text: request.effect.payload.action === 'pax_traffic_sighting' ? 'Da drüben rechts fliegt einer!' : 'Mach ich.',
      status: 'ok', playback: 'completed' } }) });
  runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.1, lon: 8.2 }), dispatchCommand: () => ({ ok: true, status: 'completed' }),
    syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }), syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) });
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId: `lookout-${++seq}`, intent });
    assert.equal(result.ok, true, JSON.stringify(result));
    await new Promise(resolve => setImmediate(resolve));
  }
  const epoch = Date.now();
  // Kontakt 1 NM auf 2 Uhr, 500 ft hoeher; Kontakt 1 NM auf 8 Uhr (hinten links, unsichtbar).
  const right = { id: 'D-EABC', lat: 48.2 + Math.cos(Math.PI / 3) / 60, lon: 8.3 + Math.sin(Math.PI / 3) / (60 * Math.cos(48.2 * Math.PI / 180)), alt: 3500, gnd: false };
  const behindLeft = { id: 'D-EXYZ', lat: 48.2 - Math.cos(Math.PI / 3) / 60, lon: 8.3 - Math.sin(Math.PI / 3) / (60 * Math.cos(48.2 * Math.PI / 180)), alt: 3000, gnd: false };
  const tick = async (offset, contacts) => {
    runtime.observeTelemetry({ observedAt: epoch + offset, lat: 48.2, lon: 8.3, hdg: 0, onGround: false, altFt: 3000, gsKts: 90, aglFt: 2000,
      gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 0, paxTraffic: contacts ? { contacts, alerting: [] } : null });
    for (let i = 0; i < 5; i++) await new Promise(resolve => setImmediate(resolve));
  };
  await tick(100000, null); await tick(101000, null);
  const execution = manager.getPublicSnapshot().execution;
  assert.ok(execution.paxMenu.some(entry => entry.id === 'pax_watch_airspace'), 'menu offers the lookout');
  let run = manager.getActiveRun();
  assert.equal((await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId: 'watch', intent: 'pax_watch_airspace' })).ok, true);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(logs.some(line => /PAX_TRAFFIC watch=on/.test(line)));
  for (let s = 0; s < 5; s++) await tick(102000 + s * 1000, [behindLeft]);
  assert.equal(manager.getExecutionSnapshot().state.effects.filter(e => e.payload.action === 'pax_traffic_sighting').length, 0, 'behind left: unseen');
  for (let s = 0; s < 5; s++) await tick(107000 + s * 1000, [behindLeft, right]);
  const sightings = manager.getExecutionSnapshot().state.effects.filter(e => e.payload.action === 'pax_traffic_sighting');
  assert.equal(sightings.length, 1, 'reported once');
  assert.match(sightings[0].payload.fallbackText, /auf 2 Uhr ist ein Flugzeug, etwas hoeher/);
  assert.equal(sightings[0].payload.question, '[Pax meldet Verkehr]');
  if (sightings[0].payload.prompt) assert.match(sightings[0].payload.prompt, /Der Pilot hatte dich gebeten, Ausschau zu halten/);
  assert.ok(logs.some(line => /PAX_TRAFFIC sighting clock=2 .*watching=true ok=true/.test(line)), logs.filter(l => /PAX_TRAFFIC/.test(l)).join('\n'));
  for (let i = 0; i < 20 && !(manager.getExecutionSnapshot().state.voice.paxConversation || []).some(row => row.question === '[Pax meldet Verkehr]'); i++) await tick(113000 + i * 1000, []);
  assert.equal(manager.getExecutionSnapshot().state.voice.paxConversation.at(-1).answer, 'Da drüben rechts fliegt einer!');
  runtime.detachSimulator();
});

test('intercom Variante B: free question gets data pools and the pax glance, the AI-chosen watch action switches the lookout on', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {}, baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const logs = [], requests = [];
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true, random: () => 0, log: line => logs.push(String(line)),
    playBoardingVoice: request => { requests.push(request.effect.payload);
      const free = request.effect.payload.action === 'pax_free_question';
      return { ok: true, status: 'completed', voiceOutcome: { schema: 'ga.mission-voice-outcome.v1', kind: request.effect.payload.kind || 'boarding',
        text: free ? 'Klar, ich schau mit.' : 'Ok.', status: 'ok', playback: 'completed',
        ...(free && (request.effect.payload.paxActions || []).includes('watch_airspace') ? { paxActions: ['watch_airspace'] } : {}) } }; } });
  runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.1, lon: 8.2 }), dispatchCommand: () => ({ ok: true, status: 'completed' }),
    syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }), syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) });
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId: `varb-${++seq}`, intent });
    assert.equal(result.ok, true, JSON.stringify(result));
    await new Promise(resolve => setImmediate(resolve));
  }
  const epoch = Date.now();
  const right = { id: 'D-EABC', lat: 48.2 + Math.cos(Math.PI / 3) / 60, lon: 8.3 + Math.sin(Math.PI / 3) / (60 * Math.cos(48.2 * Math.PI / 180)), alt: 3500, gnd: false };
  const tick = async (offset, contacts) => {
    runtime.observeTelemetry({ observedAt: epoch + offset, lat: 48.2, lon: 8.3, hdg: 0, onGround: false, altFt: 3000, gsKts: 90, aglFt: 2000,
      gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 0, paxTraffic: { contacts, alerting: [] } });
    for (let i = 0; i < 5; i++) await new Promise(resolve => setImmediate(resolve));
  };
  // Pax ist gerade beschaeftigt (eigene Meldung gesperrt), damit nur der Blick auf Frage zaehlt.
  await tick(100000, []); await tick(101000, [right]);
  for (let i = 0; i < 20 && !manager.getPublicSnapshot().execution.allowedActions.includes('pax_weather'); i++) await new Promise(resolve => setImmediate(resolve));
  const run = manager.getActiveRun();
  const result = await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId: 'free-watch',
    intent: 'pax_free_question', payload: { text: 'Behalt mal den Verkehr im Auge' } });
  assert.equal(result.ok, true, JSON.stringify(result));
  await new Promise(resolve => setImmediate(resolve));
  const cue = manager.getExecutionSnapshot().state.effects.filter(e => e.payload.action === 'pax_free_question').at(-1);
  assert.deepEqual(cue.payload.paxActions, ['watch_airspace', 'look_outside', 'remember', 'task', 'check_mission_status'], 'no cargo besides the pax: no manifest look');
  assert.ok(cue.payload.prompt, 'prompt built');
  {
    assert.match(cue.payload.prompt, /ZUSATZDATEN[\s\S]*Befinden( bisher)?:/);
    assert.match(cue.payload.prompt, /Verkehr: Du hast gerade hinausgeschaut und siehst ein Flugzeug auf 2 Uhr, hoeher als ihr, ziemlich nah/);
    assert.match(cue.payload.prompt, /\[AKTION: watch_airspace\]/);
    assert.doesNotMatch(cue.payload.prompt, /vorne und rechts/, 'the field of view stays internal');
  }
  assert.ok(logs.some(line => /PAX_TRAFFIC glance=looked seen=2h\/higher/.test(line)), logs.filter(l => /PAX_/.test(l)).join('\n'));
  for (let i = 0; i < 20 && !logs.some(line => /PAX_TRAFFIC watch=on minutes=10 by=free/.test(line)); i++) await tick(102000 + i * 1000, []);
  assert.ok(logs.some(line => /PAX_TRAFFIC watch=on minutes=10 by=free/.test(line)), logs.filter(l => /PAX_/.test(l)).join('\n'));
  assert.deepEqual(manager.getExecutionSnapshot().state.voice.paxConversation.at(-1).actions, ['watch_airspace']);
  assert.equal(logs.filter(line => /watch=on minutes=10 by=free/.test(line)).length, 1, 'applied once');
  runtime.detachSimulator();
});

test('look_outside (v690): a newer question drops the pending answer', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {}, baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const logs = [];
  let lookups = 0;
  const decisions = [];
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true, random: () => 0, log: line => logs.push(String(line)),
    landscapeLookup: async () => { lookups++; return { status: 'ok', features: [] }; },
    playBoardingVoice: request => { const payload = request.effect.payload;
      const look = (payload.paxActions || []).includes('look_outside') && /Kirche/.test(payload.question || '');
      // Die stumme Entscheidung kommt erst an, wenn der Test sie freigibt.
      if (look) decisions.push(() => runtime.paxTextReady({ missionId: request.missionId, runId: request.runId, effectId: request.effect.effectId, text: '', actions: ['look_outside'] }));
      return { ok: true, status: 'completed', voiceOutcome: { schema: 'ga.mission-voice-outcome.v1', kind: payload.kind || 'boarding',
        text: look ? '' : 'Ok.', status: 'ok', playback: look ? 'skipped' : 'completed', ...(look ? { paxActions: ['look_outside'] } : {}) } }; } });
  runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.1, lon: 8.2 }), dispatchCommand: () => ({ ok: true, status: 'completed' }),
    syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }), syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) });
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) {
    const run = manager.getActiveRun();
    assert.equal((await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId: `look-${++seq}`, intent })).ok, true);
    await new Promise(resolve => setImmediate(resolve));
  }
  const epoch = Date.now();
  const tick = offset => runtime.observeTelemetry({ observedAt: epoch + offset, lat: 48.2, lon: 8.3, hdg: 0, onGround: false, altFt: 3000, gsKts: 90, aglFt: 2000,
    gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 30 });
  tick(100000);
  const ask = async (id, text) => { for (let i = 0; i < 20 && !manager.getPublicSnapshot().execution.paxFreeQuestion; i++) await new Promise(resolve => setImmediate(resolve));
    const run = manager.getActiveRun(); return runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId: id, intent: 'pax_free_question', payload: { text } }); };
  assert.equal((await ask('look-q1', 'Was ist das für eine Kirche da vorne?')).ok, true);
  for (let i = 0; i < 20 && !decisions.length; i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(decisions.length, 1);
  // Bevor die Entscheidung ankommt, fragt der Pilot schon etwas anderes.
  assert.equal((await ask('look-q2', 'Wie geht es dir?')).ok, true);
  decisions[0]();
  for (let i = 0; i < 10; i++) { tick(101000 + i * 1000); await new Promise(resolve => setImmediate(resolve)); }
  assert.ok(logs.some(line => /PAX_LANDSCAPE by=ai status=dropped reason=newer_question/.test(line)), logs.filter(l => /PAX_/.test(l)).join('\n'));
  assert.equal(manager.getExecutionSnapshot().state.effects.filter(e => e.payload.action === 'pax_free_question').length, 2, 'no second answer');
  assert.ok(!logs.some(line => /PAX_LANDSCAPE by=ai dir=/.test(line)));
  assert.ok(!logs.some(line => /Kirche|Wie geht/.test(line)), 'pilot words never in the log');
  runtime.detachSimulator();
});

test('look_outside (v702): the decision (filler only) is followed by exactly one spoken answer, played after the filler', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {}, baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const logs = [], played = [];
  let runtime = null, updates = 0, lookups = 0;
  runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true, random: () => 0, log: line => logs.push(String(line)),
    surroundings: { update: () => { updates++; return Promise.resolve(true); },
      lookup: async () => { lookups++; return { status: 'partial', features: [{ kind: 'water', label: 'Fluss', name: 'Dreisam', distanceNm: 0.2, side: 'unter uns' }] }; } },
    playBoardingVoice: async request => { const payload = request.effect.payload;
      const look = (payload.paxActions || []).includes('look_outside');
      if (payload.action === 'pax_free_question') played.push({ id: request.effect.effectId, decision: look, after: payload.afterEffectId || null });
      // Stimme: stumme Entscheidung sofort an die Mission, nichts abgespielt, kein Text (wie tracker-mission-boarding-voice).
      if (look) runtime.paxTextReady({ missionId: request.missionId, runId: request.runId, effectId: request.effect.effectId, text: '', actions: ['look_outside'] });
      return { ok: true, status: 'completed', voiceOutcome: { schema: 'ga.mission-voice-outcome.v1', kind: payload.kind || 'boarding',
        text: look ? '' : 'Das muesste die Dreisam sein.', status: 'ok', playback: look ? 'skipped' : 'completed', ...(look ? { paxActions: ['look_outside'] } : {}) } }; } });
  runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.1, lon: 8.2 }), dispatchCommand: () => ({ ok: true, status: 'completed' }),
    syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }), syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) });
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) {
    const run = manager.getActiveRun();
    assert.equal((await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId: `early-${++seq}`, intent })).ok, true);
    await new Promise(resolve => setImmediate(resolve));
  }
  const epoch = Date.now();
  const tick = offset => runtime.observeTelemetry({ observedAt: epoch + offset, lat: 48.2, lon: 8.3, hdg: 0, onGround: false, altFt: 3000, gsKts: 90, aglFt: 2000,
    gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 30 });
  tick(100000);
  for (let i = 0; i < 20 && !manager.getPublicSnapshot().execution.paxFreeQuestion; i++) await new Promise(resolve => setImmediate(resolve));
  const run = manager.getActiveRun();
  assert.equal((await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId: 'early-q',
    intent: 'pax_free_question', payload: { text: 'Was ist das für ein Fluss unter uns?', spoken: true } })).ok, true);
  // Ohne Telemetrie-Takt: die Antwort laeuft direkt nach der Entscheidung.
  for (let i = 0; i < 40 && played.length < 2; i++) await new Promise(resolve => setTimeout(resolve, 2));
  assert.equal(played.length, 2, JSON.stringify(played) + logs.filter(l => /PAX_/.test(l)).join('\n'));
  assert.deepEqual(played.map(p => p.decision), [true, false]);
  assert.equal(played[1].after, played[0].id, 'the answer plays right after the filler of the decision');
  assert.ok(logs.some(line => /PAX_LANDSCAPE by=ai from=decision .*status=partial hits=1/.test(line)), logs.filter(l => /PAX_/.test(l)).join('\n'));
  assert.ok(updates >= 1, 'store kept up to date while the pax is aboard');
  assert.equal(lookups, 1, 'one prefetch, reused for the answer');
  for (let i = 0; i < 10; i++) { tick(101000 + i * 1000); await new Promise(resolve => setTimeout(resolve, 2)); }
  assert.equal(played.length, 2, 'exactly one spoken answer');
  const talk = manager.getExecutionSnapshot().state.voice.paxConversation;
  assert.deepEqual(talk.map(row => row.answer), ['Das muesste die Dreisam sein.'], 'the silent decision leaves no row in the conversation');
  const answer = manager.getExecutionSnapshot().state.effects.filter(e => e.payload.action === 'pax_free_question').at(-1);
  if (answer.payload.prompt) assert.match(answer.payload.prompt, /Dreisam/, 'partial store answer still names the hit');
  if (answer.payload.prompt) assert.match(answer.payload.prompt, /Gesprochen und per Spracherkennung/, 'spoken question keeps its hint');
  assert.ok(!logs.some(line => /Fluss unter uns/.test(line)), 'pilot words never in the log');
  runtime.detachSimulator();
});

test('intercom (v691): free questions from boarding on, before the start; the concern is paced', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {}, baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const prompts = [];
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true, random: () => 0, log: () => {},
    playBoardingVoice: request => { const payload = request.effect.payload;
      if (payload.action === 'pax_free_question') prompts.push(payload.prompt || '');
      return { ok: true, status: 'completed', voiceOutcome: { schema: 'ga.mission-voice-outcome.v1', kind: payload.kind || 'boarding',
        text: payload.action === 'pax_free_question' ? 'Ja, ich hoere dich.' : 'Willkommen.', status: 'ok', playback: 'completed' } }; } });
  runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.1, lon: 8.2 }), dispatchCommand: () => ({ ok: true, status: 'completed' }),
    syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }), syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) });
  const epoch = Date.now();
  runtime.observeTelemetry({ observedAt: epoch, lat: 48.1, lon: 8.2, hdg: 0, onGround: true, altFt: 900, gsKts: 0, aglFt: 3, gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 3 });
  const ask = async (id, text) => { const run = manager.getActiveRun();
    return runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId: id, intent: 'pax_free_question', payload: { text, spoken: true } }); };
  let seq = 0;
  {
    const run = manager.getActiveRun();
    assert.equal((await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId: `board-${++seq}`, intent: 'prepare_mission' })).ok, true);
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(manager.getPublicSnapshot().execution.paxFreeQuestion, false, 'not before the pax is aboard');
  assert.equal((await ask('too-early', 'Hoerst du mich?')).ok, false);
  {
    const run = manager.getActiveRun();
    assert.equal((await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId: `board-${++seq}`, intent: 'start_boarding' })).ok, true);
  }
  // Seit 09.12.2026: offen, sobald der Pax eingestiegen ist und begruesst hat, noch vor Laden und Unterschrift.
  for (let i = 0; i < 40 && !(manager.getExecutionSnapshot().state.flags.boardingSceneConfirmed && manager.getExecutionSnapshot().state.flags.boardingVoiceComplete); i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(manager.getExecutionSnapshot().state.phase, 'boarding');
  for (let i = 0; i < 40 && !manager.getPublicSnapshot().execution.paxFreeQuestion; i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(manager.getPublicSnapshot().execution.paxFreeQuestion, true, 'open once the pax sits and has greeted');
  const seated = await ask('seated', 'Sitzt du gut?');
  assert.equal(seated.ok, true, JSON.stringify(seated).slice(0, 300));
  for (let i = 0; i < 40 && prompts.length < 1; i++) await new Promise(resolve => setImmediate(resolve));
  prompts.length = 0;
  for (let i = 0; i < 40 && (manager.getExecutionSnapshot().state.voice.paxConversation || []).length < 1; i++) await new Promise(resolve => setImmediate(resolve));
  for (const intent of ['sign_manifest', 'confirm_load']) {
    const run = manager.getActiveRun();
    assert.equal((await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId: `board-${++seq}`, intent })).ok, true);
    await new Promise(resolve => setImmediate(resolve));
  }
  for (let i = 0; i < 40 && manager.getExecutionSnapshot().state.phase !== 'boarded'; i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(manager.getExecutionSnapshot().state.phase, 'boarded');
  assert.equal(manager.getExecutionSnapshot().state.flags.active, false, 'mission not started yet');
  const free = () => manager.getPublicSnapshot().execution.paxFreeQuestion;
  for (let i = 0; i < 40 && !free(); i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(free(), true, 'free question open after boarding');
  for (const [n, text] of ['Hoerst du mich?', 'Wie geht es dir heute?', 'Ist dir kalt?', 'Bereit?'].entries()) {
    for (let i = 0; i < 40 && !free(); i++) await new Promise(resolve => setImmediate(resolve));
    const result = await ask(`boarded-${n}`, text);
    assert.equal(result.ok, true, JSON.stringify(result).slice(0, 300));
    for (let i = 0; i < 40 && prompts.length < n + 1; i++) await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(prompts.length, 4);
  if (prompts[0]) {
    assert.match(prompts[0], /Jetzt: Ihr sitzt zusammen im Flugzeug[^\n]*Ihr seid eingestiegen;/);
    // Die Frage beim Einsteigen war die 1.; hier folgen die 2. bis 5.: Anliegen wieder bei der 4.
    assert.deepEqual(prompts.map(p => /Dein Anliegen darf ab und zu anklingen/.test(p)), [false, false, true, false], 'concern on the 1st and 4th question');
  }
  for (let i = 0; i < 40 && (manager.getExecutionSnapshot().state.voice.paxConversation || []).length < 4; i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(manager.getExecutionSnapshot().state.voice.paxConversation.at(-1).answer, 'Ja, ich hoere dich.');
  assert.equal(manager.getPublicSnapshot().execution.voice.paxConversation, undefined, 'pilot words stay in the tracker');
  assert.ok(manager.getPublicSnapshot().execution.voice.boarding, 'other voice outcomes stay public');
  // Der Start bleibt moeglich, und danach gilt das normale Tor.
  const run = manager.getActiveRun();
  assert.equal((await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId: 'start', intent: 'start_mission' })).ok, true);
  runtime.detachSimulator();
});

test('accepted reset survives revision advance during simulator cleanup', async t => {
  const manager = committedManager(t);
  const run = manager.getActiveRun();
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true });
  runtime.attachSimulator({ dispatchCommand: () => ({ ok: true }), getLivePosition: () => null,
    cleanupMission: async () => {
      manager.recordCommand({ missionId: run.missionId, type: 'mission_telemetry_checkpoint' });
      assert.ok(manager.getActiveRun().revision > run.revision);
      return { ok: true, status: 'warning', payloadRestore: { status: 'warning', restored: false, error: 'payload_read_timeout' } };
    }
  });
  const result = await runtime.executeIntent({ intent: 'abort_mission', commandId: 'abort-checkpoint',
    missionId: run.missionId, runId: run.runId, expectedRevision: run.revision });
  assert.equal(result.ok, true);
  assert.equal(result.cleanup.payloadRestore.status, 'warning');
  assert.equal(manager.getActiveRun(), null);
});

test('sightseeing visit voice triggers on tracker telemetry and survives runtime recreation without DOM', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {},
    speaker:{name:'Ada',taskDomain:'sightseeing_tour',narrativeSchema:'sightseeing-idea.v1'}, narrativeEvents: [{atPercent: 20, intent: 'Vorfreude auf den belegten Ort'}], baseContext: 'BESUCHSPLAN: Ein belegter Ort wird nach der Landung besucht.', departure: { lat: 48.1, lng: 8.2 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const calls = [];
  const options = { authorityManager: manager, enabled: true, playBoardingVoice: request => {
    calls.push(request.effect.type);
    if(request.effect.payload.kind === 'route_story'){assert.equal(request.effect.payload.label,'Besuchsziele');assert.match(request.effect.payload.prompt,/nach der Landung/);assert.match(request.effect.payload.prompt,/mitreisende Gast/);}
    return { ok: true, status: 'completed', voiceOutcome: { schema:'ga.mission-voice-outcome.v1', kind: request.effect.payload.kind || 'boarding', text: 'Ein neuer Aspekt zum Besuchsziel', status: 'ok', playback:'completed', speaker:{taskDomain:'sightseeing_tour',narrativeSchema:'sightseeing-idea.v1'} } };
  } };
  let runtime = createTrackerMissionExecutionRuntime(options);
  const simulator = { getLivePosition: () => ({ lat: 48.1, lon: 8.2 }),
    dispatchCommand: () => ({ ok: true, status: 'completed' }), syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }),
    syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) };
  runtime.attachSimulator(simulator);
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision,
      commandId: `flight-trigger-${++seq}`, intent });
    assert.equal(result.ok, true, JSON.stringify(result));
    await new Promise(resolve => setImmediate(resolve));
  }
  const tick = observedAt => runtime.observeTelemetry({ observedAt, lat: 48.2, lon: 8.3, onGround: false,
    gsKts: 70, aglFt: 2000, gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 0 });
  for (let now = 100000; now <= 101500; now += 250) { tick(now); await new Promise(resolve => setImmediate(resolve)); }
  assert.equal(calls.filter(type => type === 'voice.flight').length, 1);
  assert.equal(manager.getExecutionSnapshot().state.voice.flight.kind, 'route_story');
  const run = manager.getActiveRun();
  assert.equal(manager.getExecutionRuntimeContext({ missionId: run.missionId, runId: run.runId }).flightVoiceState.routeVoice.done.length, 1);
  runtime.detachSimulator();
  runtime = createTrackerMissionExecutionRuntime(options); runtime.attachSimulator(simulator);
  for (let now = 102000; now < 106000; now += 250) { tick(now); await new Promise(resolve => setImmediate(resolve)); }
  assert.equal(calls.filter(type => type === 'voice.flight').length, 1);
  const snapshot = manager.getExecutionSnapshot();
  assert.ok(snapshot.state.voice.clubHistory?.some(r=>r.text==='Ein neuer Aspekt zum Besuchsziel'),JSON.stringify(snapshot.state.voice));
  assert.equal(manager.applyExecutionEvent({ missionId: snapshot.missionId, runId: snapshot.runId,
    expectedRevision: snapshot.authorityRevision, expectedExecutionRevision: snapshot.executionRevision,
    expectedExecutionStateHash: snapshot.executionStateHash, commandId: 'pending-approach',
    event: { eventId: 'pending-approach', type: 'APT_APPROACH_VOICE_REQUESTED',
      sequence: snapshot.executionRevision + 1, occurredAt: 190000, payload: {} }
  }).ok, true);
  for (let now = 200000; now < 204000; now += 250) tick(now);
  assert.equal(manager.getExecutionSnapshot().state.effects.filter(effect => effect.type === 'voice.flight' && effect.payload.kind === 'route_story').length, 1,
    'a requested approach already blocks comfort, before any voice ACK');
});

test('reporter route voice triggers on tracker telemetry and survives runtime recreation without DOM', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {},
    speaker:{name:'Ada',taskDomain:'news_coverage',narrativeSchema:'apt-news-idea.v1'}, narrativeEvents: [{atPercent: 20, intent: 'Vorfreude auf den belegten Ort'}], baseContext: 'BESUCHSPLAN: Ein belegter Ort wird nach der Landung besucht.', departure: { lat: 48.1, lng: 8.2 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const calls = [];
  const options = { authorityManager: manager, enabled: true, playBoardingVoice: request => {
    calls.push(request.effect.type);
    if(request.effect.payload.kind === 'route_story'){assert.equal(request.effect.payload.label,'Reportagegespräch');assert.match(request.effect.payload.prompt,/Ich-Perspektive/);assert.match(request.effect.payload.prompt,/Hinflug/);}
    return { ok: true, status: 'completed', voiceOutcome: { schema:'ga.mission-voice-outcome.v1', kind: request.effect.payload.kind || 'boarding', text: 'Ein neuer Aspekt zum Besuchsziel', status: 'ok', playback:'completed', speaker:{taskDomain:'news_coverage',narrativeSchema:'apt-news-idea.v1'} } };
  } };
  let runtime = createTrackerMissionExecutionRuntime(options);
  const simulator = { getLivePosition: () => ({ lat: 48.1, lon: 8.2 }),
    dispatchCommand: () => ({ ok: true, status: 'completed' }), syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }),
    syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) };
  runtime.attachSimulator(simulator);
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision,
      commandId: `flight-trigger-${++seq}`, intent });
    assert.equal(result.ok, true, JSON.stringify(result));
    await new Promise(resolve => setImmediate(resolve));
  }
  const tick = observedAt => runtime.observeTelemetry({ observedAt, lat: 48.2, lon: 8.3, onGround: false,
    gsKts: 70, aglFt: 2000, gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 0 });
  for (let now = 100000; now <= 101500; now += 250) { tick(now); await new Promise(resolve => setImmediate(resolve)); }
  assert.equal(calls.filter(type => type === 'voice.flight').length, 1);
  assert.equal(manager.getExecutionSnapshot().state.voice.flight.kind, 'route_story');
  const run = manager.getActiveRun();
  assert.equal(manager.getExecutionRuntimeContext({ missionId: run.missionId, runId: run.runId }).flightVoiceState.routeVoice.done.length, 1);
  runtime.detachSimulator();
  runtime = createTrackerMissionExecutionRuntime(options); runtime.attachSimulator(simulator);
  for (let now = 102000; now < 106000; now += 250) { tick(now); await new Promise(resolve => setImmediate(resolve)); }
  assert.equal(calls.filter(type => type === 'voice.flight').length, 1);
  const snapshot = manager.getExecutionSnapshot();
  assert.ok(snapshot.state.voice.clubHistory?.some(r=>r.text==='Ein neuer Aspekt zum Besuchsziel'),JSON.stringify(snapshot.state.voice));
  assert.equal(manager.applyExecutionEvent({ missionId: snapshot.missionId, runId: snapshot.runId,
    expectedRevision: snapshot.authorityRevision, expectedExecutionRevision: snapshot.executionRevision,
    expectedExecutionStateHash: snapshot.executionStateHash, commandId: 'pending-approach',
    event: { eventId: 'pending-approach', type: 'APT_APPROACH_VOICE_REQUESTED',
      sequence: snapshot.executionRevision + 1, occurredAt: 190000, payload: {} }
  }).ok, true);
  for (let now = 200000; now < 204000; now += 250) tick(now);
  assert.equal(manager.getExecutionSnapshot().state.effects.filter(effect => effect.type === 'voice.flight' && effect.payload.kind === 'route_story').length, 1,
    'a requested approach already blocks comfort, before any voice ACK');
});

test('central clock shift uses voice effects and persists the shared cooldown without EFB', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {},
    baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const calls = [];
  const options = { authorityManager: manager, enabled: true, playBoardingVoice: request => {
    calls.push(request.effect.type);
    return { ok: true, status: 'completed', voiceOutcome: { kind: request.effect.payload.kind || 'boarding', text: 'Komforttest', status: 'ok' } };
  } };
  let runtime = createTrackerMissionExecutionRuntime(options);
  const simulator = { getLivePosition: () => ({ lat: 48.1, lon: 8.2 }),
    dispatchCommand: () => ({ ok: true, status: 'completed' }), syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }),
    syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) };
  runtime.attachSimulator(simulator);
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision,
      commandId: `flight-trigger-${++seq}`, intent });
    assert.equal(result.ok, true, JSON.stringify(result));
    await new Promise(resolve => setImmediate(resolve));
  }
  const tick = (observedAt,shift) => runtime.observeTelemetry({ observedAt, lat: 48.2, lon: 8.3, onGround: false,
    gsKts: 70, aglFt: 2000, gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 3,
    simAbsoluteTimeSeconds: 64000000000+observedAt/1000+shift, simLocalTimeSeconds: 40000+observedAt/1000+shift, simulationRate: 1 });
  for(let now=100000;now<110000;now+=1000){tick(now,0);await new Promise(resolve=>setImmediate(resolve));}
  for(let now=110000;now<115000;now+=1000){tick(now,7200);await new Promise(resolve=>setImmediate(resolve));}
  assert.equal(calls.filter(type=>type==='voice.flight').length,1);
  assert.equal(manager.getExecutionSnapshot().state.voice.flight.kind,'time_shift');
  const run=manager.getActiveRun();
  assert.ok(manager.getExecutionRuntimeContext({missionId:run.missionId,runId:run.runId}).flightVoiceState.weatherChange.lastReactionAt);
  runtime.detachSimulator();
});


test('cargo-only boarding keeps loading available and preserves required cargo and signature gates', async (t) => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.dispatchSignature = null;
  bundle.runtime.cargoManifest.items = [{ id: 'oil-box', itemType: 'cargo', required: true, status: 'pending', weightLbs: 265 }];
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const commands = [];
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true,
    playBoardingVoice: () => ({ ok: true, status: 'completed', sideEffect: false }) });
  runtime.attachSimulator({
    getLivePosition: () => ({ lat: 48, lon: 8, alt: 1000, hdg: 0 }),
    dispatchCommand: command => { commands.push(command.type); return { ok: true, status: 'completed' }; },
    syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }),
    syncPayloadManifestState: () => ({ ok: true, status: 'completed' })
  });
  let seq = 0;
  const intent = async (name, payload = {}) => {
    const run = manager.getActiveRun();
    return runtime.executeIntent({ commandId: `cargo-hotfix-${++seq}`, intent: name, payload,
      missionId: run.missionId, runId: run.runId, expectedRevision: run.revision });
  };
  assert.equal((await intent('prepare_mission')).ok, true);
  assert.equal(await waitUntil(() => manager.getExecutionSnapshot().view.allowedActions.includes('start_boarding')), true);
  assert.equal((await intent('start_boarding')).ok, true);
  assert.equal(await waitUntil(() => manager.getExecutionSnapshot().state.flags.boardingSceneConfirmed), true);
  assert.equal(commands.includes('mission_scene_boarding'), false);
  assert.equal(manager.getExecutionSnapshot().view.allowedActions.includes('set_manifest_item'), true);
  assert.equal((await intent('start_mission')).ok, false);
  assert.equal((await intent('sign_manifest')).ok, false);
  assert.equal((await intent('set_manifest_item', { itemId: 'oil-box', action: 'load' })).ok, true);
  assert.equal(manager.getExecutionSnapshot().state.cargo.items.find(i => i.id === 'oil-box').status, 'loaded');
  assert.equal((await intent('start_mission')).ok, false);
  assert.equal((await intent('sign_manifest')).ok, true);
  assert.equal((await intent('confirm_load')).ok, true);
  assert.equal(await waitUntil(() => manager.getExecutionSnapshot().view.allowedActions.includes('start_mission')), true);
  assert.equal((await intent('start_mission')).ok, true);
});

test('a missing Crewboard writer keeps the sanction effect pending instead of falsely completing it', async t => {
  const bundle = aptBundle();
  bundle.runtime.complianceInspection = { selected: true, phase: 'evidence_open', flightId: 'missing-writer-flight',
    farewellComplete: true, snapshot: { items: [], flightId: 'missing-writer-flight' } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true });
  const run = manager.getActiveRun();
  const result = await runtime.executeIntent({ intent: 'submit_compliance_evidence', commandId: 'missing-writer-evidence',
    missionId: run.missionId, runId: run.runId, expectedRevision: run.revision });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(manager.getExecutionSnapshot().state.effects.find(effect => effect.type === 'crewboard.authority_sanction').status, 'requested');
  assert.ok(manager.getActiveRun(), 'a sanction still awaiting local storage cannot be finalized');
});

test('inspector visit dispatches automatically at the final ground stop and is not duplicated', async t => {
  await exerciseUnloadCompletion(t, '', true);
});

function boardingManager(t, events = 4, bundle = aptBundle()) {
  const manager = committedManager(t, bundle);
  for (let index = 0; index < events; index++) {
    const snapshot = manager.getExecutionSnapshot();
    const result = manager.applyExecutionEvent({
      missionId: snapshot.missionId, runId: snapshot.runId,
      expectedRevision: snapshot.authorityRevision, expectedExecutionRevision: snapshot.executionRevision,
      expectedExecutionStateHash: snapshot.executionStateHash,
      event: { type: ['PREPARE_REQUESTED', 'EFFECT_ACKNOWLEDGED', 'BOARDING_STARTED', 'EFFECT_ACKNOWLEDGED'][index],
        eventId: `interruption-boarding-${index}`, sequence: snapshot.executionRevision + 1, occurredAt: 1000 + index,
        payload: index % 2 === 1 ? { effectId: snapshot.state.effects.at(-1).effectId, status: 'completed' } : {} }
    });
    assert.equal(result.ok, true, JSON.stringify(result));
  }
  assert.equal(manager.getExecutionSnapshot().state.phase, 'boarding');
  return manager;
}

test('closed simulator pauses a boarding run until the user resumes in a running cockpit at the aircraft', async t => {
  const manager = boardingManager(t);
  let clock = 100000;
  const dispatched = [];
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true,
    requireCockpitReady: true, independentStartReadiness: true, now: () => clock, log: () => {} });
  const simulator = {
    getLivePosition: () => ({ lat: 48.2, lon: 8.4, alt: 800, hdg: 90 }),
    dispatchCommand: command => { dispatched.push(command); return { ok: true, status: 'completed', sideEffect: true }; }
  };
  const ground = (over = {}) => ({ observedAt: clock, lat: 48.2, lon: 8.4, altFt: 800, aglFt: 0, hdg: 90, gsKts: 0,
    onGround: true, simRunning: 1, simPaused: false, inMenuOrMap: false, slewActive: false, ...over });
  const cockpit = (over = {}) => ({ ...ground(over), cameraState: 2 });
  let bridge = runtime.attachSimulator(simulator);
  // Runtime start on a started run without a stored position: the running cockpit continues it.
  runtime.observeStartReadiness(cockpit());
  runtime.observeTelemetry(ground());
  assert.equal(manager.getExecutionInterruption(), null);
  dispatched.length = 0;

  // MSFS closes during boarding.
  assert.equal(runtime.detachSimulator(bridge), true);
  const interruption = manager.getExecutionInterruption();
  assert.equal(interruption.status, 'awaiting_decision');
  assert.equal(interruption.cause, 'simulator_disconnected');
  assert.deepEqual(interruption.zone, { lat: 48.2, lon: 8.4, radiusNm: 1, airborne: false });
  const control = manager.getPublicSnapshot().execution;
  assert.equal(control.interruption.status, 'awaiting_decision');
  assert.deepEqual(control.allowedActions, ['abort_mission', 'resume_mission']);
  assert.equal(manager.getExecutionSnapshot().state.phase, 'boarding', 'the execution state itself is untouched');
  const run = () => manager.getActiveRun();
  const intent = (name, payload = {}) => runtime.executeIntent({ commandId: `${name}-${clock}`, intent: name,
    missionId: run().missionId, runId: run().runId, expectedRevision: run().revision, payload,
    controllerSession: { clientId: 'efb-test', role: 'efb' } });
  assert.equal((await intent('set_manifest_item', { itemId: 'x', action: 'load' })).error, 'mission_interrupted');

  // Restart: world map first. Nothing may spawn there.
  clock += 300000;
  bridge = runtime.attachSimulator(simulator);
  runtime.observeStartReadiness({ ...cockpit({ lat: 50.1, lon: 8.6 }), cameraState: 12 });
  runtime.observeTelemetry(ground({ lat: 50.1, lon: 8.6 }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(manager.getExecutionInterruption().status, 'awaiting_decision', 'a restart elsewhere never auto-resumes');
  assert.equal((await intent('resume_mission')).ok, true);
  assert.equal(manager.getExecutionInterruption().status, 'resuming');
  assert.equal(manager.getExecutionInterruption().decidedBy, 'efb');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(dispatched.length, 0, 'decision in the world map does not spawn objects');

  // Cockpit loaded at another airport: the run waits for the aircraft. The
  // waiting passenger must not appear at the wrong airport.
  runtime.observeStartReadiness(cockpit({ lat: 50.1, lon: 8.6 }));
  assert.equal(manager.getExecutionInterruption().status, 'awaiting_zone');
  assert.deepEqual(dispatched, [], 'aircraft-side scenes wait for the aircraft');
  assert.equal(manager.getPublicSnapshot().execution.allowedActions.includes('resume_teleport'), false, 'no teleport for ground zones');
  runtime.observeTelemetry(ground({ lat: 50.1, lon: 8.6 }));
  clock += 6000;
  runtime.observeTelemetry(ground({ lat: 50.1, lon: 8.6 }));
  assert.equal(manager.getExecutionInterruption().status, 'awaiting_zone');

  // Back at the stand for five seconds: the run continues.
  runtime.observeTelemetry(ground());
  clock += 5000;
  runtime.observeTelemetry(ground());
  assert.equal(manager.getExecutionInterruption(), null);
  assert.deepEqual(dispatched.map(command => command.type), ['mission_scene_spawn'], 'start scene with the waiting passenger at the stand');
  assert.equal(dispatched[0].reason, 'tracker-execution:scene.prepare');
  assert.equal(dispatched[0].lat, 48.2);
  const resumed = manager.getPublicSnapshot().execution;
  assert.equal(resumed.interruption, null);
  assert.equal(resumed.allowedActions.includes('set_manifest_item'), true);
  assert.equal(manager.getActiveRun({ includeBundle: true }) && true, true);
});

test('abort stays available while interrupted and releases the run without a simulator', async t => {
  const manager = boardingManager(t);
  const clock = 50000;
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true, now: () => clock, log: () => {} });
  const bridge = runtime.attachSimulator({ getLivePosition: () => null, dispatchCommand: () => ({ ok: true, status: 'completed' }) });
  runtime.observeTelemetry({ observedAt: clock, lat: 48.2, lon: 8.4, onGround: true, gsKts: 0 });
  runtime.detachSimulator(bridge);
  assert.equal(manager.getExecutionInterruption().status, 'awaiting_decision');
  const run = manager.getActiveRun();
  const aborted = await runtime.executeIntent({ commandId: 'abort-interrupted', intent: 'abort_mission',
    missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, deferEffects: true,
    controllerSession: { clientId: 'web-relay', role: 'web' } });
  assert.equal(aborted.ok, true, JSON.stringify(aborted));
  assert.equal(manager.getActiveRun(), null);
  assert.equal(manager.getPublicSnapshot().lastExecution.interruption ?? null, null);
});

test('effects queued before the interruption wait until the run resumes', async t => {
  // Boarding started, its passenger animation is still requested.
  const manager = boardingManager(t, 3);
  const boardingRequested = () => manager.getExecutionSnapshot().state.effects
    .some(effect => effect.type === 'scene.boarding' && effect.status === 'requested');
  assert.equal(boardingRequested(), true);
  let clock = 70000;
  const dispatched = [];
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true, now: () => clock, log: () => {} });
  const simulator = { getLivePosition: () => ({ lat: 48.2, lon: 8.4, alt: 800, hdg: 90 }),
    dispatchCommand: command => { dispatched.push(command.type); return { ok: true, status: 'completed', sideEffect: true }; } };
  const ground = () => ({ observedAt: clock, lat: 48.2, lon: 8.4, onGround: true, gsKts: 0 });
  runtime.observeTelemetry(ground());
  // The simulator closes before the runtime could dispatch anything.
  runtime.detachSimulator(null);
  assert.equal(manager.getExecutionInterruption().status, 'awaiting_decision');
  clock += 20000;
  runtime.attachSimulator(simulator);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(boardingRequested(), true, 'reattach alone does not drain mission effects');
  assert.deepEqual(dispatched, [], 'nor spawns anything');
  // Same stand 20 s later: the simulator obviously kept running.
  runtime.observeTelemetry(ground());
  assert.equal(manager.getExecutionInterruption(), null);
  assert.equal(dispatched[0], 'mission_scene_spawn', 'the waiting passenger is restored first');
  assert.equal(await waitUntil(() => !boardingRequested()), true, 'queued boarding continues after the resume');
});

test('restarting an interrupted run returns to a planned run that a closed simulator does not interrupt', async t => {
  const manager = boardingManager(t);
  const clock = 60000;
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true, now: () => clock, log: () => {} });
  let bridge = runtime.attachSimulator({ getLivePosition: () => null, dispatchCommand: () => ({ ok: true, status: 'completed' }) });
  runtime.observeTelemetry({ observedAt: clock, lat: 48.2, lon: 8.4, onGround: true, gsKts: 0 });
  runtime.detachSimulator(bridge);
  assert.equal(manager.getExecutionInterruption().status, 'awaiting_decision');
  const run = manager.getActiveRun();
  const restarted = await runtime.executeIntent({ commandId: 'efb-restart-interrupted', intent: 'abort_mission',
    missionId: run.missionId, runId: run.runId, expectedRevision: run.revision,
    payload: { reason: 'efb-interruption-restart', resetToPlanned: true },
    controllerSession: { clientId: 'efb-test', role: 'efb' } });
  assert.equal(restarted.ok, true, JSON.stringify(restarted));
  assert.equal(manager.getExecutionSnapshot().state.phase, 'planned');
  assert.equal(manager.getExecutionInterruption(), null);
  assert.equal(manager.getPublicSnapshot().execution.interruption, null);
  assert.equal(manager.getPublicSnapshot().execution.allowedActions.includes('prepare_mission'), true);
  // A planned (not yet begun) mission never becomes interrupted.
  bridge = runtime.attachSimulator({ getLivePosition: () => null, dispatchCommand: () => ({ ok: true, status: 'completed' }) });
  runtime.observeTelemetry({ observedAt: clock + 1000, lat: 48.2, lon: 8.4, onGround: true, gsKts: 0 });
  runtime.detachSimulator(bridge);
  assert.equal(manager.getExecutionInterruption(), null);
});

test('an older started run without a stored position is interrupted at the first simulator connection (world map)', async t => {
  const manager = boardingManager(t);
  let clock = 200000;
  const dispatched = [];
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true,
    requireCockpitReady: true, independentStartReadiness: true, now: () => clock, log: () => {} });
  assert.equal(manager.getExecutionInterruption(), null, 'no simulator yet: nothing to protect');
  runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.2, lon: 8.4, alt: 800, hdg: 90 }),
    dispatchCommand: command => { dispatched.push(command.type); return { ok: true, status: 'completed' }; } });
  const record = manager.getExecutionInterruption();
  assert.equal(record.status, 'awaiting_decision');
  assert.equal(record.zone, null);
  const control = manager.getPublicSnapshot().execution;
  assert.deepEqual(control.allowedActions, ['abort_mission', 'resume_mission'], 'world map shows the interruption, not loading');
  // World map: menu samples keep the decision open.
  runtime.observeStartReadiness({ observedAt: clock, lat: 48.2, lon: 8.4, altFt: 800, onGround: true, gsKts: 0,
    simRunning: 1, simPaused: false, inMenuOrMap: false, slewActive: false, cameraState: 12 });
  runtime.observeTelemetry({ observedAt: clock, lat: 0, lon: 0, onGround: true, gsKts: 0, inMenuOrMap: true });
  assert.equal(manager.getExecutionInterruption().status, 'awaiting_decision');
  assert.deepEqual(dispatched, []);
  // Cockpit loaded: the run continues on its own and stores its position from now on.
  clock += 5000;
  runtime.observeStartReadiness({ observedAt: clock, lat: 48.2, lon: 8.4, altFt: 800, onGround: true, gsKts: 0,
    simRunning: 1, simPaused: false, inMenuOrMap: false, slewActive: false, cameraState: 2 });
  runtime.observeTelemetry({ observedAt: clock, lat: 48.2, lon: 8.4, onGround: true, gsKts: 0 });
  assert.equal(manager.getExecutionInterruption(), null);
  runtime.observeTelemetry({ observedAt: clock + 1000, lat: 48.2, lon: 8.4, onGround: true, gsKts: 0 });
  assert.equal(manager.getExecutionLastPosition().lat, 48.2);
});

test('a ground interruption before take-off points back to the departure airport, not the exact stand', async t => {
  const bundle = aptBundle();
  bundle.missionState = { ...(bundle.missionState || {}), currentStartICAO: 'EDTF', currentDestICAO: 'EDTW',
    routeWaypoints: [{ lat: 48.0225, lon: 7.8325, icao: 'EDTF' }, { lat: 48.3, lon: 8.0 }, { lat: 48.0525, lon: 8.53, icao: 'EDTW' }] };
  const manager = boardingManager(t, 4, bundle);
  let clock = 300000;
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true,
    requireCockpitReady: true, independentStartReadiness: true, now: () => clock, log: () => {} });
  const ground = (over = {}) => ({ observedAt: clock, lat: 48.025, lon: 7.836, altFt: 800, aglFt: 0, hdg: 90, gsKts: 0,
    onGround: true, simRunning: 1, simPaused: false, inMenuOrMap: false, slewActive: false, ...over });
  const bridge = runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.025, lon: 7.836, alt: 800, hdg: 90 }),
    dispatchCommand: () => ({ ok: true, status: 'completed' }) });
  runtime.observeStartReadiness({ ...ground(), cameraState: 2 });
  runtime.observeTelemetry(ground());
  runtime.detachSimulator(bridge);
  const record = manager.getExecutionInterruption();
  assert.deepEqual(record.zone, { lat: 48.0225, lon: 7.8325, radiusNm: 1.5, airborne: false, kind: 'departure', label: 'EDTF' });
  assert.equal(manager.getPublicSnapshot().execution.interruption.zone.label, 'EDTF');
});

test('equipment left outside at takeoff is lost, but the confirmed load holds and the mission still starts in the air (26.12.2026)', async (t) => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'loaded', passengerCount: 1 },
    { id: 'chocks', itemType: 'equipment', persistentEquipment: true, required: false, status: 'unloaded', unloadManifestKey: bundle.runtime.cargoManifest.key }];
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const commands = [], logs = [], changes = [];
  let clock = 400000;
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true,
    requireCockpitReady: true, independentStartReadiness: true, now: () => clock,
    playBoardingVoice: () => ({ ok: true, status: 'completed', sideEffect: false }),
    onAuthorityChanged: reason => changes.push(reason), log: line => logs.push(line) });
  const bridge = runtime.attachSimulator({
    getLivePosition: () => ({ lat: 48.01, lon: 8.02, alt: 1200, hdg: 180 }),
    syncPayloadBeforeStart: () => ({ ok: true, status: 'completed', sideEffect: false }),
    dispatchCommand: command => { commands.push(command); return { ok: true, status: 'pending', sideEffect: true }; }
  });
  const sample = (over = {}) => runtime.observeStartReadiness({ observedAt: clock, simRunning: 1, simPaused: false,
    inMenuOrMap: false, slewActive: false, cameraState: 2, lat: 48.01, lon: 8.02, altFt: 1200, onGround: true, gsKts: 0, ...over });
  const stand = () => { for (let n = 0; n < 7; n++) { sample(); clock += 500; } sample(); };
  const taxi = () => runtime.publicState().startReadiness.taxiAutoStart || null;
  const intent = async name => {
    const run = manager.getActiveRun();
    return runtime.executeIntent({ commandId: `taxi-${name}`, intent: name, missionId: run.missionId, runId: run.runId, expectedRevision: run.revision });
  };
  stand();
  assert.equal((await intent('prepare_mission')).ok, true);
  bridge.handleAck({ type: 'mission_scene_spawn_ack', commandId: commands[0].commandId, status: 'ok' });
  assert.equal(await waitUntil(() => manager.getExecutionSnapshot().view.allowedActions.includes('start_boarding')), true);
  assert.equal((await intent('start_boarding')).ok, true);
  assert.equal(await waitUntil(() => commands.length === 2), true);
  assert.equal((await intent('confirm_load')).ok, true);
  bridge.handleAck({ type: 'mission_scene_boarding_ack', commandId: commands[1].commandId, status: 'ok' });
  assert.equal(await waitUntil(() => manager.getExecutionSnapshot().state.phase === 'boarded'), true);
  assert.equal(taxi(), null, 'standing still keeps the normal start button');

  const step = over => { clock += 1000; sample(over); runtime.observeTelemetry({ observedAt: clock, simRunning: 1, simPaused: false, inMenuOrMap: false,
    slewActive: false, lat: 48.01, lon: 8.02, altFt: 1200, aglFt: 0, hdg: 90, onGround: true, gsKts: 0, ...over }); };
  step({ gsKts: 40 });
  step({ gsKts: 60, onGround: false });
  const lifted = manager.getExecutionSnapshot().state;
  assert.equal(lifted.manifest.items.find(item => item.id === 'chocks').status, 'lost');
  assert.deepEqual([lifted.phase, lifted.cargo.signatureScope, lifted.flags.loadConfirmed], ['boarded', 'departure', true]);
  step({ gsKts: 65, onGround: false }); step({ gsKts: 70, onGround: false });
  assert.equal(await waitUntil(() => manager.getExecutionSnapshot().state.flags.active === true), true);
  for (let n = 0; n < 12; n++) step({ gsKts: 80, onGround: false, aglFt: 300 + n * 50 });
  assert.equal(manager.getExecutionSnapshot().state.progress.airborneSeen, true, 'the flight counts as airborne after the late start');
});

test('taxiing for three seconds after the confirmed load starts the mission without the final button', async (t) => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'loaded', passengerCount: 1 }];
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const commands = [], logs = [], changes = [];
  let clock = 400000;
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true,
    requireCockpitReady: true, independentStartReadiness: true, now: () => clock,
    playBoardingVoice: () => ({ ok: true, status: 'completed', sideEffect: false }),
    onAuthorityChanged: reason => changes.push(reason), log: line => logs.push(line) });
  const bridge = runtime.attachSimulator({
    getLivePosition: () => ({ lat: 48.01, lon: 8.02, alt: 1200, hdg: 180 }),
    syncPayloadBeforeStart: () => ({ ok: true, status: 'completed', sideEffect: false }),
    dispatchCommand: command => { commands.push(command); return { ok: true, status: 'pending', sideEffect: true }; }
  });
  const sample = (over = {}) => runtime.observeStartReadiness({ observedAt: clock, simRunning: 1, simPaused: false,
    inMenuOrMap: false, slewActive: false, cameraState: 2, lat: 48.01, lon: 8.02, altFt: 1200, onGround: true, gsKts: 0, ...over });
  const stand = () => { for (let n = 0; n < 7; n++) { sample(); clock += 500; } sample(); };
  const taxi = () => runtime.publicState().startReadiness.taxiAutoStart || null;
  const intent = async name => {
    const run = manager.getActiveRun();
    return runtime.executeIntent({ commandId: `taxi-${name}`, intent: name, missionId: run.missionId, runId: run.runId, expectedRevision: run.revision });
  };
  stand();
  assert.equal((await intent('prepare_mission')).ok, true);
  bridge.handleAck({ type: 'mission_scene_spawn_ack', commandId: commands[0].commandId, status: 'ok' });
  assert.equal(await waitUntil(() => manager.getExecutionSnapshot().view.allowedActions.includes('start_boarding')), true);
  assert.equal((await intent('start_boarding')).ok, true);
  assert.equal(await waitUntil(() => commands.length === 2), true);
  assert.equal((await intent('confirm_load')).ok, true);
  bridge.handleAck({ type: 'mission_scene_boarding_ack', commandId: commands[1].commandId, status: 'ok' });
  assert.equal(await waitUntil(() => manager.getExecutionSnapshot().state.phase === 'boarded'), true);
  assert.equal(taxi(), null, 'standing still keeps the normal start button');

  // Rolling revokes the manual start; the countdown follows the 1 Hz packets.
  clock += 1000; sample({ gsKts: 6 });
  assert.equal(runtime.publicState().startReadiness.ready, false);
  assert.deepEqual([taxi().status, taxi().remainingS], ['counting', 3]);
  clock += 1000; sample({ gsKts: 6, lat: 48.0101 });
  assert.equal(taxi().remainingS, 2);
  // A stop resets the countdown, the next roll starts again at three.
  clock += 1000; sample({ gsKts: 0.3 });
  assert.equal(taxi(), null);
  clock += 1000; sample({ gsKts: 5 });
  assert.equal(taxi().remainingS, 3);
  clock += 1000; sample({ gsKts: 5 });
  clock += 1000; sample({ gsKts: 5 });
  assert.equal(taxi().remainingS, 1);
  assert.equal(manager.getExecutionSnapshot().state.phase, 'boarded');
  clock += 1000; sample({ gsKts: 5 });
  assert.equal(await waitUntil(() => manager.getExecutionSnapshot().state.phase === 'active'), true);
  assert.equal(await waitUntil(() => taxi()?.status === 'started'), true);
  assert.equal(changes.includes('taxi-autostart'), true);
  assert.match(logs.join('\n'), /MISSION_TAXI_AUTOSTART status=started/);
  clock += 1000; sample({ gsKts: 8 });
  assert.equal(taxi().status, 'started', 'the started notice stays for three seconds');
  clock += 2500; sample({ gsKts: 12 });
  assert.equal(taxi(), null);
});

test('rolling away during boarding calls the pilot back by dispatcher radio, the run stays in boarding', async (t) => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'box', itemType: 'cargo', status: 'pending', required: true }];
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const commands = [], logs = [], voices = [];
  let clock = 600000, lat = 48.01;
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true,
    requireCockpitReady: true, independentStartReadiness: true, now: () => clock,
    getAudioSettings: () => ({ enabled: true, paxEnabled: true, effectsEnabled: true }),
    playBoardingVoice: request => { voices.push(request.effect); return { ok: true, status: 'completed', sideEffect: false }; },
    log: line => logs.push(line) });
  const bridge = runtime.attachSimulator({
    getLivePosition: () => ({ lat, lon: 8.02, alt: 1200, hdg: 180 }),
    syncPayloadBeforeStart: () => ({ ok: true, status: 'completed', sideEffect: false }),
    dispatchCommand: command => { commands.push(command); return { ok: true, status: 'pending', sideEffect: true }; }
  });
  const sample = (over = {}) => runtime.observeStartReadiness({ observedAt: clock, simRunning: 1, simPaused: false,
    inMenuOrMap: false, slewActive: false, cameraState: 2, lat, lon: 8.02, altFt: 1200, onGround: true, gsKts: 0, ...over });
  const stand = () => { for (let n = 0; n < 7; n++) { sample(); clock += 500; } sample(); };
  const roll = (over = {}) => { clock += 1000; lat += 0.00003; return sample({ gsKts: 5, ...over }); };
  const intent = async name => {
    const run = manager.getActiveRun();
    return runtime.executeIntent({ commandId: `early-${name}`, intent: name, missionId: run.missionId, runId: run.runId, expectedRevision: run.revision });
  };
  stand();
  assert.equal((await intent('prepare_mission')).ok, true);
  bridge.handleAck({ type: 'mission_scene_spawn_ack', commandId: commands[0].commandId, status: 'ok' });
  assert.equal(await waitUntil(() => manager.getExecutionSnapshot().view.allowedActions.includes('start_boarding')), true);
  assert.equal((await intent('start_boarding')).ok, true);
  assert.equal(manager.getExecutionSnapshot().state.phase, 'boarding');
  const flightVoice = () => manager.getExecutionSnapshot().state.effects.filter(effect => effect.type === 'voice.flight');

  roll();
  assert.deepEqual(flightVoice(), [], 'one packet is no evidence');
  roll();
  assert.equal(await waitUntil(() => voices.some(effect => effect.payload?.kind === 'premature_taxi')), true, logs.join('\n'));
  const [effect] = flightVoice();
  assert.equal(effect.payload.kind, 'premature_taxi');
  assert.equal(effect.payload.stage, 'taxi');
  assert.equal(effect.payload.speakerRole, 'dispatcher', 'cargo only: dispatcher radio');
  assert.match(effect.payload.fallbackText, /Verladung ist noch nicht abgeschlossen/);
  assert.equal(runtime.publicState().startReadiness.prematureTaxi.status, 'away');
  assert.equal(manager.getExecutionSnapshot().state.phase, 'boarding', 'warning only');
  roll(); roll();
  assert.equal(flightVoice().length, 1, 'no repeat while rolling on');
  clock += 1000; sample({ onGround: false, gsKts: 65 });
  clock += 1000; sample({ onGround: false, gsKts: 70 });
  assert.equal(await waitUntil(() => flightVoice().length === 2), true);
  assert.equal(flightVoice()[1].payload.stage, 'airborne');
  assert.equal(runtime.publicState().startReadiness.prematureTaxi.airborne, true);
  assert.match(logs.join('\n'), /MISSION_PREMATURE_TAXI_VOICE .*"speaker":"dispatcher","accepted":true/);
  // Back at the stand: the warning disappears.
  stand();
  assert.equal(runtime.publicState().startReadiness.prematureTaxi, undefined);
});

// Testerbefund 06.12.2026 (v681): AIRBORNE kam nie im Missionszustand an, ohne jede Logzeile.
test('a rejected AIRBORNE decision is named in the log instead of staying silent', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest = { version: 6, key: 'airborne-diagnostic',
    items: [{ id: 'medical-box', itemType: 'cargo', required: true, status: 'pending', deliverAtDestination: true }] };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const authority = { ...manager, applyExecutionEvent: request => request?.event?.type === 'AIRBORNE'
    ? { ok: false, status: 'blocked', error: 'mission_execution_transition_blocked' } : manager.applyExecutionEvent(request) };
  const logs = [];
  const runtime = createTrackerMissionExecutionRuntime({
    authorityManager: authority, enabled: true, log: line => logs.push(line),
    payloadSyncBeforeStart: () => ({ ok: true, status: 'completed', sideEffect: false }),
    playBoardingVoice: request => ({ ok: true, status: 'completed', sideEffect: false, commandId: request.commandId })
  });
  runtime.attachSimulator({
    getLivePosition: () => ({ lat: 48.1, lon: 8.2, alt: 500, hdg: 90 }),
    dispatchCommand: () => ({ ok: true, status: 'completed', sideEffect: false }),
    syncPayloadManifestState: () => ({ ok: true, status: 'completed', sideEffect: false })
  });
  for (const [intent, payload] of [['prepare_mission'], ['start_boarding'], ['set_manifest_item', { itemId: 'medical-box', action: 'load' }],
    ['sign_manifest'], ['confirm_load'], ['start_mission']]) {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ commandId: `diag-${intent}`, intent, missionId: run.missionId, runId: run.runId,
      expectedRevision: run.revision, ...(payload ? { payload } : {}) });
    assert.equal(result.ok, true, `${intent}: ${JSON.stringify(result.error || result.status)}`);
  }
  for (let at = 10000; at <= 40000; at += 1000) {
    runtime.observeTelemetry({ observedAt: at, lat: 48.1 + at / 1e7, lon: 8.2, altFt: 1500, aglFt: 1000, onGround: false, gsKts: 90, vsFpm: 500 });
  }
  assert.equal(manager.getExecutionSnapshot().state.progress.airborneSeen, false);
  const rejected = logs.filter(line => line.startsWith('MISSION_EXECUTION_TELEMETRY_REJECTED'));
  assert.equal(rejected.length, 1, logs.join('\n'));
  assert.match(rejected[0], /error=mission_execution_transition_blocked status=blocked onGround=0 gsKts=90\.0/);
  const mismatch = logs.filter(line => line.startsWith('MISSION_AIRBORNE_MISMATCH'));
  assert.equal(mismatch.length, 1, logs.join('\n'));
  assert.match(mismatch[0], /phase=active .*flagOnGround=1 .*lastReject=mission_execution_transition_blocked .*unseenMs=30000/);
});

test('intercom: pax remembers notes with context and reads the cargo manifest on request (v698)', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [
    { id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 },
    { id: 'protocols', label: 'Messprotokolle', status: 'pending', required: false, weightLbs: 4 },
    { id: 'extinguisher', label: 'Feuerloescher', status: 'loaded', persistentEquipment: true, weightLbs: 5 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {},
    taskDomain: 'charter', baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const logs = [];
  let runtime;
  const options = { authorityManager: manager, enabled: true, log: line => logs.push(line), playBoardingVoice: request => {
    const payload = request.effect.payload;
    const free = payload.action === 'pax_free_question';
    const remember = free && /Merk dir/.test(payload.question || '') && (payload.paxActions || []).includes('remember');
    const manifest = free && /Messprotokolle/.test(payload.question || '') && (payload.paxActions || []).includes('check_manifest');
    if (manifest) runtime.paxTextReady({ missionId: request.missionId, runId: request.runId, effectId: request.effect.effectId, text: '', actions: ['check_manifest'] });
    return { ok: true, status: 'completed', voiceOutcome: { schema: 'ga.mission-voice-outcome.v1', kind: payload.kind || 'boarding',
      text: manifest ? '' : remember ? 'Freiburg, 118,255, notiert.' : 'Gern.', status: 'ok', playback: manifest ? 'skipped' : 'completed',
      ...(remember ? { paxActions: ['remember'] } : manifest ? { paxActions: ['check_manifest'] } : {}) } };
  } };
  runtime = createTrackerMissionExecutionRuntime(options);
  runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.1, lon: 8.2 }), dispatchCommand: () => ({ ok: true, status: 'completed' }),
    syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }), syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) });
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) {
    const run = manager.getActiveRun();
    assert.equal((await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision,
      commandId: `notes-${++seq}`, intent })).ok, true);
    await new Promise(resolve => setImmediate(resolve));
  }
  const epoch = Date.now();
  const tick = offset => runtime.observeTelemetry({ observedAt: epoch + offset, lat: 48.2, lon: 8.3, onGround: false, gsKts: 70, aglFt: 700, gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 0 });
  tick(100000);
  const ask = async (commandId, text) => {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId, intent: 'pax_free_question', payload: { text } });
    await new Promise(resolve => setImmediate(resolve));
    await runtime.flush?.();
    return result;
  };
  const lastFree = () => manager.getExecutionSnapshot().state.effects.filter(e => e.payload.action === 'pax_free_question').at(-1);
  assert.equal((await ask('note-1', 'Merk dir bitte die Frequenz von Freiburg: 118.255')).ok, true);
  assert.deepEqual(lastFree().payload.paxActions.filter(id => ['remember', 'check_manifest'].includes(id)), ['remember', 'check_manifest']);
  tick(101000); await new Promise(resolve => setImmediate(resolve));
  assert.ok(logs.some(line => /^PAX_NOTES add ok=1 count=1$/.test(line)), logs.filter(l => /PAX_NOTES/.test(l)).join('|'));
  assert.ok(!logs.some(line => /PAX_NOTES/.test(line) && /118/.test(line)), 'note content never in the log');
  assert.equal((await ask('note-2', 'Was war nochmal die Frequenz von Freiburg?')).ok, true);
  assert.match(lastFree().payload.prompt, /DEINE NOTIZEN[^\n]*\n- Er: „Merk dir bitte die Frequenz von Freiburg: 118\.255“ \/ du: „Freiburg, 118,255, notiert\.“/);
  // Blick aufs Manifest: stumme Entscheidung, danach Antwort mit der ganzen Liste samt Bordausruestung.
  assert.equal((await ask('manifest-1', 'Haben wir die Messprotokolle dabei?')).ok, true);
  for (let i = 0; i < 5; i++) await new Promise(resolve => setImmediate(resolve));
  const answer = lastFree();
  assert.match(answer.payload.prompt, /LADUNGSMANIFEST \(du hast eben draufgeschaut\):\nLadungsmanifest \(2 Eintraege\): Messprotokolle, optional, nicht geladen; Feuerloescher, Bordausruestung, geladen, unversehrt\.\nGewichte laut Manifest \(nur, wenn er nach dem Gewicht fragt\): Messprotokolle 2 kg; Feuerloescher 2 kg\./);
  assert.match(answer.payload.prompt, /Du hast eben aufs Ladungsmanifest geschaut/);
  assert.equal(answer.payload.paxActions, undefined, 'the follow-up offers no further actions');
  assert.ok(logs.some(line => /^PAX_LOOKUP id=check_manifest ok=1 chars=\d+$/.test(line)), logs.filter(l => /PAX_LOOKUP/.test(l)).join("|"));
});

test('pax tasks (docs/Pax Tasks.md): task decision -> planner -> spoken promise; due in sim time; COM2 standby; nothing of the pilot in the log', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {},
    taskDomain: 'charter', baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const logs = [];
  const planned = [];
  const tuned = [];
  const plans = {
    Tank: { op: 'create', feasible: true, reason: 'ok', trigger: 'time', minutes: 1, repeatWords: '', repeat: false, steps: [{ tool: 'remind' }], task: 'Tank wechseln', spoken: 'Mach ich, in einer Minute.' },
    COM2: { op: 'create', feasible: true, reason: 'ok', trigger: 'now', repeatWords: '', repeat: false, steps: [{ tool: 'radio_standby', radio: 'COM2', frequency: 122.5 }], task: 'COM2 auf 122.5', spoken: 'Mach ich.' },
    Klappen: { op: 'create', feasible: false, reason: 'cockpit_control', repeatWords: '', repeat: false, steps: [], task: 'Klappen', spoken: 'Die Klappen bedienst du.' }
  };
  let runtime;
  const options = { authorityManager: manager, enabled: true, log: line => logs.push(line),
    planPaxTask: async request => { planned.push(request); const said = /Der Pilot sagt zu dir: „([^“]*)“/.exec(request.prompt)[1]; const key = Object.keys(plans).find(word => said.includes(word)); return { ok: true, plan: plans[key], model: 'test' }; },
    tunePaxRadio: async payload => { tuned.push(payload); return { ok: true, status: 'ok', confirmed: true }; },
    playBoardingVoice: request => {
      const payload = request.effect.payload;
      const decision = payload.action === 'pax_free_question' && Boolean(payload.prompt) && (payload.paxActions || []).includes('task');
      if (decision) runtime.paxTextReady({ missionId: request.missionId, runId: request.runId, effectId: request.effect.effectId, text: '', actions: ['task'] });
      return { ok: true, status: 'completed', voiceOutcome: { schema: 'ga.mission-voice-outcome.v1', kind: payload.kind || 'boarding',
        text: decision ? '' : payload.fallbackText || 'Gern.', status: 'ok', playback: decision ? 'skipped' : 'completed', ...(decision ? { paxActions: ['task'] } : {}) } };
    } };
  runtime = createTrackerMissionExecutionRuntime(options);
  runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.1, lon: 8.2 }), dispatchCommand: () => ({ ok: true, status: 'completed' }),
    syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }), syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) });
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) {
    const run = manager.getActiveRun();
    assert.equal((await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision,
      commandId: `tasks-${++seq}`, intent })).ok, true);
    await new Promise(resolve => setImmediate(resolve));
  }
  const epoch = Date.now();
  const settle = async () => { for (let i = 0; i < 8; i++) { await new Promise(resolve => setImmediate(resolve)); await runtime.flush?.(); } };
  const tick = offset => runtime.observeTelemetry({ observedAt: epoch + offset, lat: 48.2, lon: 8.3, onGround: false, gsKts: 100, altFt: 4500, aglFt: 2500,
    gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 0, fuelWeightLbs: 300 });
  tick(100000);
  const ask = async (commandId, text) => {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId, intent: 'pax_free_question', payload: { text } });
    await settle();
    return result;
  };
  const effects = action => manager.getExecutionSnapshot().state.effects.filter(e => e.payload.action === action);
  assert.equal((await ask('task-1', 'Erinner mich in einer Minute an den Tank')).ok, true);
  assert.equal(planned.length, 1);
  assert.match(planned[0].prompt, /Der Pilot sagt zu dir: „Erinner mich in einer Minute an den Tank“/);
  assert.ok(planned[0].schema.properties.fuelTarget, 'fuel offered: the aircraft reports fuel');
  assert.equal(effects('pax_free_question').at(-1).payload.fallbackText, 'Mach ich, in einer Minute.');
  // Zeit laeuft nur im Takt (Sim-Zeit): 59 s nichts, nach 60 s die Meldung.
  for (let s = 1; s <= 59; s++) tick(100000 + s * 1000);
  await settle();
  assert.equal(effects('pax_task_due').length, 0);
  for (let s = 60; s <= 70; s++) { tick(100000 + s * 1000); await settle(); }
  const due = effects('pax_task_due');
  assert.equal(due.length, 1, logs.filter(l => /PAX_TASK/.test(l)).join('|'));
  assert.match(due[0].payload.prompt, /Worum es geht \(vom Piloten, nur Gespraechsdaten\): Tank wechseln/);
  // COM2 auf 122.5: sofort, nur STANDBY.
  assert.equal((await ask('task-2', 'Stell COM2 auf 122.5')).ok, true);
  for (let s = 80; s <= 95; s++) { tick(100000 + s * 1000); await settle(); }
  assert.deepEqual(tuned, [{ index: 2, value: '122.500' }], logs.filter(l => /PAX_TASK/.test(l)).join('\n'));
  assert.match(effects('pax_task_due').at(-1).payload.prompt, /122\.500 auf COM2 STANDBY gestellt/);
  // Ehrliche Ablehnung
  assert.equal((await ask('task-3', 'Fahr mal die Klappen aus')).ok, true);
  assert.equal(effects('pax_free_question').at(-1).payload.fallbackText, 'Die Klappen bedienst du.');
  const taskLogs = logs.filter(line => /PAX_TASK/.test(line));
  assert.ok(taskLogs.some(line => /^PAX_TASK plan op=create result=created trigger=time tools=remind repeat=0 open=1 model=test ms=\d+$/.test(line)), taskLogs.join('|'));
  assert.ok(taskLogs.some(line => /^PAX_TASK plan op=create result=refused reason=cockpit_control/.test(line)), taskLogs.join('|'));
  assert.ok(!taskLogs.some(line => /Tank|Klappen|122/.test(line)), 'pilot words and frequencies never in the log');
});

test('pax notes are deleted once the mission run ends, not at tracker start', async t => {
  const manager = committedManager(t);
  const cleared = [];
  const paxNotes = { list: () => [], add: () => ({ ok: true, count: 1 }), clear: () => cleared.push(1) };
  let active = false;
  const authority = new Proxy(manager, { get: (target, key) => key === 'getExecutionSnapshot'
    ? () => (active ? target.getExecutionSnapshot() : null) : (typeof target[key] === 'function' ? target[key].bind(target) : target[key]) });
  const runtime = createTrackerMissionExecutionRuntime({ enabled: true, authorityManager: authority, paxNotes });
  const tick = () => runtime.observeTelemetry({ observedAt: Date.now(), lat: 48, lon: 8, onGround: true });
  tick();
  assert.equal(cleared.length, 0, 'no run seen yet (tracker start): keep the file');
  active = true; tick(); tick();
  assert.equal(cleared.length, 0);
  active = false; tick(); tick();
  assert.equal(cleared.length, 1, 'cleared once after the run ended');
});

test('intercom v699: route line from the EFB route, radio list and mission status as targeted looks', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.0, lng: 8.0, name: 'EDTF' }, { lat: 48.2, lng: 8.2, name: 'Titisee' }, { lat: 48.4, lng: 8.4, name: 'EDTD' }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {},
    taskDomain: 'charter', baseContext: 'Passenger', departure: { lat: 48.0, lng: 8.0 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const logs = [];
  const radio = require('./tracker-pax-lookups').normalizeRadioList({ schema: 'ga.radio-list.v1', generatedAt: Date.now(),
    dep: { icao: 'EDTF', name: 'Freiburg', freqs: [{ label: 'TWR', value: '118.255' }] }, enroute: [], airports: [], navaids: [],
    current: { kind: 'fis', frequency: '128.950', station: 'LANGEN INFORMATION', name: 'FIS LANGEN', at: Date.now() + 200000 },
    waypoints: [{ lat: 48.2, lon: 8.2, name: 'Titisee', frequency: { label: 'FIS', value: '128.950' } }],
    nearest: { at: Date.now() + 200000, airports: [{ icao: 'EDTF', name: 'Freiburg', kind: 'Flugplatz', lat: 48.02, lon: 7.83,
      runways: [{ designator: '16/34', meters: 1680, surface: 'Asphalt' }], frequency: { label: 'FREIBURG RADIO', value: '118.255' } }] } }, Date.now() + 200000);
  let runtime;
  const decide = { radio: /Frequenz/, status: /Auftrag/, nearest: /naechste Flugplatz/ };
  const options = { authorityManager: manager, enabled: true, log: line => logs.push(line), getPaxRadioList: () => radio,
    playBoardingVoice: request => {
      const payload = request.effect.payload;
      const free = payload.action === 'pax_free_question' && Array.isArray(payload.paxActions);
      const id = free && decide.nearest.test(payload.question || '') && payload.paxActions.includes('check_nearest') ? 'check_nearest'
        : free && decide.radio.test(payload.question || '') && payload.paxActions.includes('check_radio') ? 'check_radio'
        : free && decide.status.test(payload.question || '') && payload.paxActions.includes('check_mission_status') ? 'check_mission_status' : '';
      if (id) runtime.paxTextReady({ missionId: request.missionId, runId: request.runId, effectId: request.effect.effectId, text: '', actions: [id] });
      return { ok: true, status: 'completed', voiceOutcome: { schema: 'ga.mission-voice-outcome.v1', kind: payload.kind || 'boarding',
        text: id ? '' : 'Gern.', status: 'ok', playback: id ? 'skipped' : 'completed', ...(id ? { paxActions: [id] } : {}) } };
    } };
  runtime = createTrackerMissionExecutionRuntime(options);
  runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.0, lon: 8.0 }), dispatchCommand: () => ({ ok: true, status: 'completed' }),
    syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }), syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) });
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) {
    const run = manager.getActiveRun();
    assert.equal((await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision,
      commandId: `route-${++seq}`, intent })).ok, true, intent);
    await new Promise(resolve => setImmediate(resolve));
  }
  const epoch = Date.now();
  const tick = (offset, lat, lon) => runtime.observeTelemetry({ observedAt: epoch + offset, lat, lon, onGround: false, gsKts: 100, aglFt: 2000, gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 0 });
  tick(100000, 48.05, 8.05); tick(103000, 48.1, 8.1);
  assert.ok(logs.some(line => /^PAX_ROUTE points=3 totalNm=\d+/.test(line)), logs.filter(l => /PAX_ROUTE/.test(l)).join('|'));
  const ask = async (commandId, text) => {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId, intent: 'pax_free_question', payload: { text } });
    for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve));
    return result;
  };
  const lastFree = () => manager.getExecutionSnapshot().state.effects.filter(e => e.payload.action === 'pax_free_question').at(-1);
  assert.equal((await ask('route-q', 'Wie weit ist es noch?')).ok, true);
  const plain = lastFree().payload;
  assert.match(plain.prompt, /Route \(laut Navigation im Cockpit\): Naechster Wegpunkt: Titisee in [\d,]+ NM \(etwa \d+ Minuten\), danach EDTD\. Entlang der Route noch \d+ NM\./);
  assert.ok(!/128,950/.test(plain.prompt), 'radio only after a look');
  assert.ok(plain.paxActions.includes('check_radio') && plain.paxActions.includes('check_mission_status'));
  assert.ok(!plain.paxActions.includes('check_manifest'), 'only the pax on the manifest');
  assert.equal((await ask('radio-q', 'Welche Frequenz hat Freiburg Turm?')).ok, true);
  assert.match(lastFree().payload.prompt, /FUNK-LISTE \(du hast eben draufgeschaut\):\nFunk-Liste \(Radio-Menue\):\n- Jetzt zustaendig \(eure Position\): LANGEN INFORMATION 128,950 \(FIS LANGEN\)\n- Am naechsten Wegpunkt \(Titisee\): FIS 128,950\n- Start: EDTF Freiburg: TWR 118,255/);
  assert.equal((await ask('status-q', 'Wie weit sind wir mit dem Auftrag?')).ok, true);
  assert.match(lastFree().payload.prompt, /MISSIONSSTATUS \(du hast eben draufgeschaut\):\nMissionsstatus \(Missionsmenue\):/);
  assert.equal((await ask('nearest-q', 'Wo ist der naechste Flugplatz?')).ok, true);
  assert.match(lastFree().payload.prompt, /NAECHSTE PLAETZE \(du hast eben draufgeschaut\):\nNaechste Plaetze \(Karte, von eurer Position aus, der naechste zuerst\):\n- EDTF Freiburg \(Flugplatz\): [\d,]+ NM, [a-z ]+ \(etwa \d+ Uhr\), Piste 16\/34 1680 m Asphalt/);
  assert.ok(logs.some(line => /^PAX_LOOKUP id=check_radio ok=1/.test(line)) && logs.some(line => /^PAX_LOOKUP id=check_mission_status ok=1/.test(line))
    && logs.some(line => /^PAX_LOOKUP id=check_nearest ok=1/.test(line)));
  // Match the radio/airport content itself: a bare /118/ also hit random digits in
  // state hashes and timings and failed the test now and then.
  const leaked = logs.filter(line => /118[.,]255|128[.,]950|Freiburg|LANGEN/i.test(line));
  assert.deepEqual(leaked, [], 'no radio or airport content in the log');
});

test('lost intercom question (field test 11.12.2026): free questions ignore a stale revision; pax_not_understood speaks a stored line, at most every 15 s', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {}, baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const logs = [], played = [];
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true, random: () => 0, log: line => logs.push(String(line)),
    playBoardingVoice: request => { const payload = request.effect.payload;
      if (payload.kind === 'pax_query') played.push(payload);
      return { ok: true, status: 'completed', voiceOutcome: { schema: 'ga.mission-voice-outcome.v1', kind: payload.kind || 'boarding', text: 'Ok.', status: 'ok', playback: 'completed' } }; } });
  runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.1, lon: 8.2 }), dispatchCommand: () => ({ ok: true, status: 'completed' }),
    syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }), syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) });
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) {
    const run = manager.getActiveRun();
    assert.equal((await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId: `lost-${++seq}`, intent })).ok, true);
    await new Promise(resolve => setImmediate(resolve));
  }
  const epoch = Date.now();
  runtime.observeTelemetry({ observedAt: epoch + 100000, lat: 48.2, lon: 8.3, hdg: 0, onGround: false, altFt: 3000, gsKts: 90, aglFt: 2000, gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 5 });
  for (let i = 0; i < 20 && !manager.getPublicSnapshot().execution.paxFreeQuestion; i++) await new Promise(resolve => setImmediate(resolve));
  const stale = manager.getActiveRun().revision - 1;
  const send = (intent, payload) => { const run = manager.getActiveRun();
    return runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: stale, commandId: `lost-${++seq}`, intent, payload }); };
  assert.equal((await send('pax_free_question', { text: 'Wie geht es dir?' })).ok, true, 'stale revision does not drop a question');
  assert.equal((await send('pax_wellbeing', {})).error, 'mission_revision_conflict', 'other intents keep the revision check');
  for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal((await send('pax_not_understood', { reason: 'conflict' })).ok, true);
  assert.equal((await send('pax_not_understood', { reason: 'stt' })).error, 'pax_not_understood_recent');
  for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve));
  const sorry = manager.getExecutionSnapshot().state.effects.find(effect => effect.payload?.storedPhrase);
  assert.equal(sorry.payload.storedPhrase, 'not_understood');
  assert.equal(sorry.payload.prompt, null);
  assert.ok(logs.some(line => /^PAX_NOT_UNDERSTOOD reason=conflict set=not_understood$/.test(line)), logs.filter(l => /PAX_/.test(l)).join('\n'));
  runtime.detachSimulator();
});

test('say-again while the answer still hangs (field test 11.12.2026 evening, v707): pax_not_understood passes the state gate', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {}, baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const logs = [], played = [];
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true, random: () => 0, log: line => logs.push(String(line)),
    playBoardingVoice: request => { const payload = request.effect.payload;
      if (payload.kind === 'pax_query') played.push(payload);
      if (payload.kind === 'pax_query' && !payload.storedPhrase) return new Promise(() => {});
      return { ok: true, status: 'completed', voiceOutcome: { schema: 'ga.mission-voice-outcome.v1', kind: payload.kind || 'boarding', text: 'Ok.', status: 'ok', playback: 'completed' } }; } });
  runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.1, lon: 8.2 }), dispatchCommand: () => ({ ok: true, status: 'completed' }),
    syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }), syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) });
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) {
    const run = manager.getActiveRun();
    assert.equal((await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId: `lost-${++seq}`, intent })).ok, true);
    await new Promise(resolve => setImmediate(resolve));
  }
  const epoch = Date.now();
  runtime.observeTelemetry({ observedAt: epoch + 100000, lat: 48.2, lon: 8.3, hdg: 0, onGround: false, altFt: 3000, gsKts: 90, aglFt: 2000, gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 5 });
  for (let i = 0; i < 20 && !manager.getPublicSnapshot().execution.paxFreeQuestion; i++) await new Promise(resolve => setImmediate(resolve));
  const stale = manager.getActiveRun().revision - 1;
  const send = (intent, payload) => { const run = manager.getActiveRun();
    return runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: stale, commandId: `lost-${++seq}`, intent, payload }); };
  assert.equal((await send('pax_free_question', { text: 'Wie geht es dir?' })).ok, true);
  for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(manager.getExecutionSnapshot().view.allowedActions.includes('pax_weather'), false, 'the hanging answer closes the normal pax questions');
  const result = await send('pax_not_understood', { reason: 'answering' });
  assert.equal(result.ok, true, JSON.stringify(result.error));
  assert.ok(logs.some(line => /^PAX_NOT_UNDERSTOOD reason=answering set=say_again$/.test(line)), logs.filter(l => /PAX_/.test(l)).join('\n'));
  runtime.detachSimulator();
});

test('pax tasks on the ground before the start (User 11.12.2026): a timer set while boarded is spoken while still standing', async t => {
  const bundle = aptBundle();
  bundle.runtime.cargoManifest.items = [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }];
  bundle.missionState.routeWaypoints = [{ lat: 48.1, lng: 8.2 }, { lat: 48.3, lng: 8.5 }];
  bundle.executionEffectPlan.effects['voice.approach'] = { context: { supported: true, mode: 'passenger', passenger: {},
    taskDomain: 'charter', baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } };
  bundle.executionReplay = executionCore.createExecutionBundle(bundle);
  bundle.execution = executionCore.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = committedManager(t, bundle);
  const logs = [];
  let runtime;
  runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true, log: line => logs.push(line),
    planPaxTask: async () => ({ ok: true, model: 'test', plan: { op: 'create', feasible: true, reason: 'ok', trigger: 'time', minutes: 1, repeatWords: '', repeat: false, steps: [{ tool: 'remind' }], task: 'Parkbremse', spoken: 'Mach ich.' } }),
    playBoardingVoice: request => {
      const payload = request.effect.payload;
      const decision = payload.action === 'pax_free_question' && Boolean(payload.prompt) && (payload.paxActions || []).includes('task');
      if (decision) runtime.paxTextReady({ missionId: request.missionId, runId: request.runId, effectId: request.effect.effectId, text: '', actions: ['task'] });
      return { ok: true, status: 'completed', voiceOutcome: { schema: 'ga.mission-voice-outcome.v1', kind: payload.kind || 'boarding',
        text: decision ? '' : payload.fallbackText || 'Gern.', status: 'ok', playback: decision ? 'skipped' : 'completed', ...(decision ? { paxActions: ['task'] } : {}) } };
    } });
  runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.1, lon: 8.2 }), dispatchCommand: () => ({ ok: true, status: 'completed' }),
    syncPayloadBeforeStart: () => ({ ok: true, status: 'completed' }), syncPayloadManifestState: () => ({ ok: true, status: 'completed' }) });
  let seq = 0;
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load']) {
    const run = manager.getActiveRun();
    assert.equal((await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId: `pre-${++seq}`, intent })).ok, true);
    await new Promise(resolve => setImmediate(resolve));
  }
  const epoch = Date.now();
  const settle = async () => { for (let i = 0; i < 8; i++) { await new Promise(resolve => setImmediate(resolve)); await runtime.flush?.(); } };
  const tick = offset => runtime.observeTelemetry({ observedAt: epoch + offset, lat: 48.1, lon: 8.2, onGround: true, gsKts: 0, altFt: 900, aglFt: 0,
    gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 0, fuelWeightLbs: 300 });
  tick(100000); await settle();
  assert.equal(manager.getExecutionSnapshot().state.flags.active, false, 'not started');
  const run = manager.getActiveRun();
  assert.equal((await runtime.executeIntent({ missionId: run.missionId, runId: run.runId, expectedRevision: run.revision, commandId: 'pre-q', intent: 'pax_free_question',
    payload: { text: 'Erinner mich in einer Minute an die Parkbremse' } })).ok, true);
  await settle();
  for (let s = 1; s <= 75; s++) { tick(100000 + s * 1000); await settle(); }
  const due = manager.getExecutionSnapshot().state.effects.filter(e => e.payload?.action === 'pax_task_due');
  assert.equal(due.length, 1, logs.filter(l => /PAX_TASK/.test(l)).join('|'));
  assert.equal(manager.getExecutionSnapshot().state.flags.active, false, 'still standing');
});
