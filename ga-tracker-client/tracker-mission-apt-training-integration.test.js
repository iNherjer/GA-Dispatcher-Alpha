'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const execution = require('../mission-execution-core.js');
const poi = require('./tracker-mission-poi-runtime.js');
const { createMissionAuthorityManager } = require('./mission-authority-core.js');
const { createTrackerMissionExecutionRuntime } = require('./tracker-mission-execution-runtime.js');
const { createTrackerMissionProcess } = require('./tracker-mission-process.js');
const { buildCloudMissionCandidate } = require('./tracker-mission-cloud.js');
const { missionId, bundle } = require('./tracker-mission-apt-training-fixture.js');

const tick = () => new Promise(resolve => setImmediate(resolve));
const completed = () => ({ ok: true, status: 'completed', sideEffect: false });

async function harness(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'training-integration-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const b = bundle();
  const manager = createMissionAuthorityManager({ storageFile: path.join(directory, 'authority.json'), executionAuthorityEnabled: true,
    poiExecutionEnabled: true, poiLifecycleRequired: true, idFactory: () => 'training-run' });
  const acquired = manager.acquire({ missionId, clientId: 'app', stateHash: 'app', resumeBundle: b });
  const prepared = manager.prepareExecutionAuthority({ missionId, runId: acquired.activeRun.runId, clientId: 'app',
    expectedRevision: acquired.activeRun.revision, expectedStateHash: acquired.activeRun.stateHash,
    expectedExecutionStateHash: execution.replay(b.executionReplay).stateHash });
  assert.equal(prepared.ok, true, JSON.stringify(prepared));
  assert.equal(manager.commitExecutionAuthority({ missionId, runId: prepared.activeRun.runId, clientId: 'app',
    expectedRevision: prepared.activeRun.revision, expectedExecutionStateHash: prepared.activeRun.executionStateHash,
    handoffId: prepared.handoff.handoffId }).ok, true);
  const commands = [];
  const runtime = createTrackerMissionExecutionRuntime({ enabled: true, authorityManager: manager,
    payloadSyncBeforeStart: completed, playBoardingVoice: completed, playFarewellVoice: completed });
  runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.3, lon: 8.5, altFt: 940, hdg: 0 }),
    dispatchCommand: command => { commands.push(command); return completed(); }, syncPayloadManifestState: completed, cleanupMission: completed });
  await tick();
  let serial = 0;
  async function intent(name, payload = {}, fixedCommandId = '', options = {}) {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ intent: name, payload, commandId: fixedCommandId || `training-${++serial}`,
      missionId: run.missionId, runId: run.runId, expectedRevision: options.expectedRevision ?? run.revision });
    for (let i = 0; i < 8; i++) await tick();
    return result;
  }
  async function sample(patch = {}) {
    const result = runtime.observeTelemetry({ observedAt: Date.now(), lat: 48.3, lon: 8.5, altFt: 3000, aglFt: 3000,
      gsKts: 85, hdg: 0, onGround: false, ...patch });
    assert.equal(result.ok, true, JSON.stringify(result));
    for (let i = 0; i < 5; i++) await tick();
    await runtime.flush();
  }
  return { b, manager, runtime, commands, intent, sample, directory };
}

async function start(h) {
  assert.equal((await h.intent('prepare_mission')).ok, true);
  assert.equal((await h.intent('start_boarding')).ok, true);
  assert.equal((await h.intent('start_mission')).ok, false, 'real cargo gate remains active');
  assert.equal((await h.intent('set_manifest_item', { itemId: 'camera', action: 'load' })).ok, true);
  assert.equal((await h.intent('sign_manifest')).ok, true);
  assert.equal((await h.intent('confirm_load')).ok, true);
  assert.equal((await h.intent('start_mission')).ok, true);
}

test('APT training uses common loading, ready intent, stale revision protection and abort in live authority', async t => {
  const h = await harness(t); await start(h);
  const base = Date.now();
  await h.sample({ observedAt: base, aglFt: 3000, bankDeg: 0, vsFpm: 0 });
  await h.sample({ observedAt: base + 3100, aglFt: 3000, bankDeg: 0, vsFpm: 0 });
  assert.ok(h.manager.getExecutionSnapshot().state.trainingTask.state.progress.startAvailable);
  assert.ok(h.manager.getExecutionSnapshot().view.allowedActions.includes('training_ready'));
  const beforeRepeat = structuredClone(h.manager.getExecutionSnapshot().state.trainingTask.state.checkpoint);
  assert.equal((await h.intent('training_repeat_instruction')).ok, true);
  assert.deepEqual(h.manager.getExecutionSnapshot().state.trainingTask.state.checkpoint, beforeRepeat);
  assert.ok(h.manager.getExecutionSnapshot().state.effects.some(e => e.payload.trainingScope && e.payload.action === 'training_repeat_instruction'));
  const staleRevision = h.manager.getActiveRun().revision;
  assert.equal((await h.intent('training_ready')).ok, true);
  const stale = await h.intent('training_abort', {}, 'training-stale-abort', { expectedRevision: staleRevision });
  assert.equal(stale.error, 'mission_revision_conflict', JSON.stringify(stale));
  await h.sample({ observedAt: base + 3200, aglFt: 3000, bankDeg: 0, vsFpm: 0 });
  assert.equal(h.manager.getExecutionSnapshot().state.trainingTask.state.progress.activeExercise.status, 'active');
  assert.equal((await h.intent('training_abort')).ok, true);
  assert.equal(h.manager.getExecutionSnapshot().state.trainingTask.state.progress.activeExercise.status, 'repeat');
  const snap = h.manager.getExecutionSnapshot();
  assert.ok(snap.state.effects.some(e => e.type === 'voice.poi' && e.payload.action === 'training_abort'));
});

async function until(predicate) {
  for (let index = 0; index < 300; index++) { if (predicate()) return; await delay(10); }
  assert.fail('condition did not become true');
}

test('APT training telemetry and intents run in the real mission child process', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'training-process-'));
  const host = await createTrackerMissionProcess({ enabled: true, pilotId: 'test', flightLogDirectory: directory,
    authority: { storageFile: path.join(directory, 'authority.json'), executionAuthorityEnabled: true, poiExecutionEnabled: true },
    playBoardingVoice: completed, playFarewellVoice: completed });
  t.after(async () => { await host.close(); fs.rmSync(directory, { recursive: true, force: true }); });
  assert.notEqual(host.runtime.publicState().processId, process.pid);
  const value = bundle();
  const acquired = await host.authorityManager.acquire({ missionId, clientId: 'owner', stateHash: 'web', resumeBundle: value });
  let run = acquired.activeRun;
  const prepared = await host.authorityManager.prepareExecutionAuthority({ missionId, runId: run.runId, clientId: 'owner',
    expectedRevision: run.revision, expectedStateHash: run.stateHash, expectedExecutionStateHash: execution.replay(value.executionReplay).stateHash });
  assert.equal(prepared.ok, true, JSON.stringify(prepared));
  const committed = await host.authorityManager.commitExecutionAuthority({ missionId, runId: run.runId, clientId: 'owner',
    expectedRevision: prepared.activeRun.revision, expectedExecutionStateHash: prepared.activeRun.executionStateHash,
    handoffId: prepared.handoff.handoffId });
  assert.equal(committed.ok, true, JSON.stringify(committed));
  host.runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.3, lon: 8.5, altFt: 3000, hdg: 0 }),
    dispatchCommand: () => completed(), syncPayloadBeforeStart: completed, syncPayloadManifestState: completed });
  await until(() => host.runtime.publicState().simulatorAttached);
  for (const [intent, payload] of [['prepare_mission', {}], ['start_boarding', {}], ['set_manifest_item', { itemId: 'camera', action: 'load' }],
    ['sign_manifest', {}], ['confirm_load', {}], ['start_mission', {}]]) {
    run = host.authorityManager.getActiveRun();
    const result = await host.runtime.executeIntent({ intent, payload, commandId: `training-process-${intent}`,
      missionId: run.missionId, runId: run.runId, expectedRevision: run.revision });
    assert.equal(result.ok, true, JSON.stringify(result));
    if (intent === 'set_manifest_item') {
      await until(() => host.authorityManager.getActiveRun()?.lastReason === 'effect:scene.cargo_item_transition:completed');
    }
    await until(() => host.runtime.publicState().effects.pendingEffects.length === 0);
  }
  await until(() => host.authorityManager.getExecutionSnapshot().state.flags.active);
  const telemetry = async (observedAt, patch = {}) => {
    host.runtime.observeTelemetry({ observedAt, lat: 48.3, lon: 8.5, altFt: 3000, aglFt: 3000, gsKts: 85, hdg: 0, bankDeg: 0,
      vsFpm: 0, onGround: false, ...patch });
    await until(() => !host.runtime.publicState().telemetry.inFlight && !host.runtime.publicState().telemetry.pending);
    await host.runtime.flush();
  };
  const base = Date.now();
  await telemetry(base);
  await telemetry(base + 3100);
  let snapshot = host.authorityManager.getExecutionSnapshot();
  assert.equal(snapshot.state.trainingTask.state.progress.startAvailable, true);
  assert.ok(snapshot.view.allowedActions.includes('training_ready'));
  run = host.authorityManager.getActiveRun();
  const ready = await host.runtime.executeIntent({ intent: 'training_ready', commandId: 'training-process-ready',
    missionId: run.missionId, runId: run.runId, expectedRevision: run.revision });
  assert.equal(ready.ok, true, JSON.stringify(ready));
  snapshot = host.authorityManager.getExecutionSnapshot();
  assert.equal(snapshot.state.trainingTask.state.progress.activeExercise.status, 'active', 'the click already starts the child-process procedure');
  assert.equal(snapshot.state.trainingTask.state.checkpoint.procedureState.activeState.active.startHeadingDeg, 0);
  await telemetry(base + 3200, {hdg:5,bankDeg: -25});
  snapshot = host.authorityManager.getExecutionSnapshot();
  assert.equal(snapshot.state.trainingTask.state.progress.activeExercise.phase, 'turning');
  run = host.authorityManager.getActiveRun();
  const abort = await host.runtime.executeIntent({ intent: 'training_abort', commandId: 'training-process-abort',
    missionId: run.missionId, runId: run.runId, expectedRevision: run.revision });
  assert.equal(abort.ok, true, JSON.stringify(abort));
  snapshot = host.authorityManager.getExecutionSnapshot();
  assert.equal(snapshot.state.trainingTask.state.progress.activeExercise.status, 'repeat');
});

test('APT completion and optional exercises preserve destination lifecycle; telemetry gaps preserve completed work', async t => {
  const h = await harness(t); await start(h);
  let at = Date.now();
  const fly = async (hdg=0, bankDeg=0, dt=1000) => {at+=dt;await h.sample({observedAt:at,hdg,bankDeg,vsFpm:0,gForce:1.1,slewActive:true,slewTelemetryStatus:'error'});};
  await fly(); await fly(0,0,3100);
  assert.equal((await h.intent('training_ready')).ok,true);
  await fly();
  for(let hdg=10;hdg<=180;hdg+=10)await fly(hdg,-30);
  await fly(180);await fly(180);await fly(180);
  let state=h.manager.getExecutionSnapshot().state;
  assert.equal(state.trainingTask.state.progress.requiredComplete,true);
  assert.match(state.trainingTask.state.guidance.instruction, /Weiter zum Zielflugplatz/);
  assert.doesNotMatch(state.trainingTask.state.guidance.instruction, /Rückkehr frei/);
  assert.ok(state.effects.some(effect => /Weiter zum Zielflugplatz/.test(
    effect.payload?.resolvedRecipe?.fallbackText || '')), 'APT completion voice must keep the destination landing task');
  assert.equal(state.recipe,'apt');
  assert.equal(state.poiTask,undefined);
  assert.equal(state.flags.closingPending,false);
  assert.notEqual(state.flags.targetSatisfied,true);
  assert.equal((await h.intent('training_extra')).ok,true);
  for(let i=0;i<4;i++)await fly(180);
  assert.equal((await h.intent('training_ready')).ok,true);
  await fly(180);await fly(190,30,7000);
  state=h.manager.getExecutionSnapshot().state;
  assert.equal(state.trainingTask.state.progress.completedCount,1);
  assert.equal(state.trainingTask.state.progress.activeExercise.status,'repeat');
  assert.ok(state.trainingTask.state.guidance);
  assert.deepEqual(execution.normalizeState(JSON.parse(JSON.stringify(state))).trainingTask,state.trainingTask);
});


// Requested policy: a simulator mode flag must not veto otherwise valid training.
test('valid training can be released independently of Slew flags and status', async t => {
  for (const flags of [
    {slewActive:true}, {slewMode:true}, {isSlewActive:true},
    {slewActive:null,slewTelemetryStatus:'waiting'},
    {slewActive:null,slewTelemetryStatus:'error'},
    {slewActive:null,slewTelemetryStatus:'stale'}
  ]) await t.test(JSON.stringify(flags), async t => {
    const h=await harness(t); await start(h);
    const base=Date.now();
    await h.sample({observedAt:base,bankDeg: 0,vsFpm:0,...flags});
    await h.sample({observedAt:base+3100,bankDeg: 0,vsFpm:0,...flags});
    const snapshot=h.manager.getExecutionSnapshot();
    const task=snapshot.recipe==='apt'?snapshot.state.trainingTask.state:snapshot.state.poiTask.trainingState;
    assert.equal(task.coaching.suspended,false);
    assert.equal(task.guidance.canStart,true);
    assert.equal((await h.intent('training_ready')).ok,true);
  });
});


test('manual start commits the active exercise before immediate turn entry and keeps pause recovery', async t => {
  const h = await harness(t); await start(h);
  const base = Date.now();
  const task = () => { const snapshot = h.manager.getExecutionSnapshot(); return snapshot.state.trainingTask.state; };
  await h.sample({observedAt:base,hdg:140,bankDeg: 0,vsFpm:0,iasKts:90});
  await h.sample({observedAt:base+3100,hdg:140,bankDeg: 0,vsFpm:0,iasKts:90});
  assert.equal((await h.intent('training_ready')).ok,true);
  assert.equal(task().progress.activeExercise.status,'active');
  assert.equal(task().guidance.canAbort,true);
  assert.ok(h.manager.getExecutionSnapshot().view.allowedActions.includes('training_abort'));
  assert.equal(task().checkpoint.procedureState.activeState.active.startHeadingDeg,140);
  await h.sample({observedAt:base+4100,hdg:146,bankDeg: -25,vsFpm:0,iasKts:90});
  assert.equal(task().progress.activeExercise.phase,'turning');
  assert.equal(task().progress.activeExercise.attempts,1);
  assert.equal(task().checkpoint.procedureState.activeState.active.startHeadingDeg,140);
  await h.sample({observedAt:base+4200,simPaused:true,hdg:146,bankDeg: -25,vsFpm:0});
  assert.equal(task().checkpoint.procedureState.activeState.active,null);
  assert.equal(task().progress.activeExercise.status,'repeat');
  assert.equal(task().progress.completedCount,0);
  assert.ok(!h.manager.getExecutionSnapshot().view.allowedActions.includes('training_ready'));
  await h.sample({observedAt:base+9300,hdg:200,bankDeg: 0,vsFpm:0,iasKts:90});
  await h.sample({observedAt:base+12400,hdg:200,bankDeg: 0,vsFpm:0,iasKts:90});
  assert.equal((await h.intent('training_ready')).ok,true);
  assert.equal(task().progress.activeExercise.status,'active');
  assert.equal(task().checkpoint.procedureState.activeState.active.startHeadingDeg,200);
  assert.equal((await h.intent('training_abort')).ok,true);
  assert.equal(task().checkpoint.procedureState.activeState.active,null);
});


test('manual start uses the latest buffered preparation values', async t => {
  const h=await harness(t); await start(h);
  const base=Date.now();
  const task=()=>{const snapshot=h.manager.getExecutionSnapshot();return snapshot.state.trainingTask.state;};
  await h.sample({observedAt:base,hdg:140,bankDeg: 0,vsFpm:0,iasKts:90});
  await h.sample({observedAt:base+3100,hdg:140,bankDeg: 0,vsFpm:0,iasKts:90});
  assert.equal(task().guidance.canStart,true);
  const buffered=h.runtime.observeTelemetry({observedAt:base+3500,lat:48.3,lon:8.5,
    altFt:3120,aglFt:3000,hdg:155,bankDeg: 0,vsFpm:0,iasKts:95,gsKts:85,onGround:false});
  assert.equal(buffered.ok,true);
  assert.equal(task().coaching.reference.headingDeg,140,'the new measurement has not been checkpointed yet');
  assert.equal((await h.intent('training_ready')).ok,true);
  const active=task().checkpoint.procedureState.activeState.active;
  assert.equal(active.startHeadingDeg,155);
  assert.equal(active.startAltFt,3100,'fixed in 50 ft steps');
  await h.sample({observedAt:base+4500,hdg:160,altFt:3130,bankDeg: -25,vsFpm:0,iasKts:95});
  assert.equal(task().progress.activeExercise.phase,'turning');
  assert.equal(task().checkpoint.procedureState.activeState.active.startHeadingDeg,155);
});

test('a buffered unstable preparation sample prevents manual start', async t => {
  const h=await harness(t); await start(h);
  const base=Date.now();
  await h.sample({observedAt:base,bankDeg: 0,vsFpm:0});
  await h.sample({observedAt:base+3100,bankDeg: 0,vsFpm:0});
  assert.ok(h.manager.getExecutionSnapshot().view.allowedActions.includes('training_ready'));
  const buffered=h.runtime.observeTelemetry({observedAt:base+3500,lat:48.3,lon:8.5,
    altFt:3000,aglFt:3000,hdg:5,bankDeg: -25,vsFpm:0,gsKts:85,onGround:false});
  assert.equal(buffered.ok,true);
  const denied=await h.intent('training_ready');
  assert.equal(denied.ok,false);
  assert.equal(denied.error,'mission_intent_not_allowed_in_state',JSON.stringify(denied));
  const snapshot=h.manager.getExecutionSnapshot();
  assert.equal(snapshot.state.trainingTask.state.checkpoint.procedureState.activeState.active,null);
});
