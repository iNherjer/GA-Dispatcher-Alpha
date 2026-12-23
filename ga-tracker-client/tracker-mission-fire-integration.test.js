'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const execution = require('../mission-execution-core.js');
const shadowJournal = require('../mission-execution-shadow-journal.js');
const lifecycle = require('../mission-poi-lifecycle-core.js');
const voice = require('../mission-poi-voice-core.js');
const boarding = require('../mission-boarding-voice-core.js');
const poi = require('./tracker-mission-poi-runtime.js');
const { createMissionAuthorityManager } = require('./mission-authority-core.js');
const { createTrackerMissionExecutionRuntime } = require('./tracker-mission-execution-runtime.js');
const { createIntercomV2, assertMissionTurn } = require('./tracker-mission-pax-turn-fixture.js');
const { buildCloudMissionCandidate } = require('./tracker-mission-cloud.js');

const tick = () => new Promise(resolve => setImmediate(resolve));
const completed = () => ({ ok: true, status: 'completed', sideEffect: false });
const missionId = 'fire-watch-integration';

function scenario(truth = 'fire') {
  return {
    enabled: true, type: 'fire_watch', truth,
    target: { name: 'Waldkante Süd', lat: 48.3, lon: 8.5, altFt: 940 },
    targetAreaNm: 1.2, confirmRangeNm: 1.5, paxAwarenessRangeNm: 3,
    searchDwellSec: .001, assessmentDwellSec: .001,
    smoke: { objectTitle: 'Chimney_Smoke_V1', sites: [{ siteId: 'smoke-1', lat: 48.3, lon: 8.5, altFt: 940, count: 3, radiusM: 80 }] },
    fire: { enabled: true, objectTitle: 'VO_Fire_R1_40', sites: [{ siteId: 'fire-1', lat: 48.3002, lon: 8.5002, altFt: 942 }] }
  };
}

function bundle(truth = 'fire') {
  const fireScenario = scenario(truth);
  const passenger = { name: 'Mia', targetRadiusNm: 1.2, targetAltFt: 3000, targetDwellMin: 0 };
  const context = { schema: voice.CONTEXT_SCHEMA, version: 1, missionId, taskDomain: 'fire_watch', strict: true,
    audioEnabled: false, baseContext: 'Feuerwache im Zielgebiet.', passenger, speaker: passenger };
  const value = { version: 2, missionId, adapter: 'poi', descriptor: { primaryAdapter: 'poi' },
    executionPoiRecipe: { schema: poi.RECIPE_SCHEMA, version: 1, missionId, taskDomain: 'fire_watch',
      target: { lat: 48.3, lon: 8.5 }, home: { lat: 48, lon: 8 }, passenger, strict: true, trackingActive: true,
      fireScenario, lifecycle: { schema: lifecycle.SCHEMA }, voiceContext: context },
    missionState: { currentMissionData: { missionId, missionType: 'poi', taskDomain: 'fire_watch', fireScenario,
      poiName: 'Waldkante Süd', targetName: 'Waldkante Süd', start: 'HOME', startLat: 48, startLon: 8, dest: 'Waldkante Süd', passenger } },
    runtime: { missionId, startPhase: 'planned', lastLiveFlightData: { onGround: true, gsKts: 0 },
      runtime: { missionId, phase: 'planned', active: false }, cargoManifest: { version: 6, key: 'fire-manifest', items: [
        { id: 'camera', label: 'Kamera', itemType: 'cargo', required: true, status: 'pending', weightLbs: 2, healthPct: 100 }
      ] } },
    executionEffectPlan: { schema: 'ga.mission-poi-effect-plan.v1', recipe: 'poi', missionId, sceneId: 'fire-scene', effects: {
      'scene.prepare': { none: true }, 'scene.boarding': { none: true }, 'scene.deboarding': { none: true }, 'scene.target': { none: true },
      'voice.boarding': { recipe: boarding.createRecipe({ missionId, prompt: 'Bereit für die Feuerwache.', audioEnabled: false }) },
      'voice.approach': { context: { ...context, supported: true, mode: 'passenger', departure: { lat: 48, lon: 8 } } },
      'voice.farewell': { poiContextRef: true },
      ...(truth === 'fire' ? { 'smoke.spawn': { command: { type: 'mission_smoke_spawn', lat: 48.3, lon: 8.5, altFt: 940,
        objectTitle: fireScenario.smoke.objectTitle, fireObjectTitle: fireScenario.fire.objectTitle,
        sites: fireScenario.smoke.sites, fireSites: fireScenario.fire.sites } },
      'smoke.clear': { command: { type: 'mission_smoke_clear' } } } : {})
    } } };
  value.executionReplay = execution.createExecutionBundle(value);
  value.execution = execution.createReplayShadowEnvelope(value.executionReplay, { sourceRevision: 0, legacyBundle: value });
  return value;
}

async function harness(t, truth = 'fire', configure = null, runtimeOptions = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fire-watch-integration-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const b = bundle(truth);
  if (configure) { configure(b); b.executionReplay=execution.createExecutionBundle(b); b.execution=execution.createReplayShadowEnvelope(b.executionReplay,{sourceRevision:0,legacyBundle:b}); }
  const manager = createMissionAuthorityManager({ storageFile: path.join(directory, 'authority.json'), executionAuthorityEnabled: true,
    poiExecutionEnabled: true, poiLifecycleRequired: true, idFactory: () => 'fire-run' });
  const acquired = manager.acquire({ missionId, clientId: 'app', stateHash: 'app', resumeBundle: b });
  const prepared = manager.prepareExecutionAuthority({ missionId, runId: acquired.activeRun.runId, clientId: 'app',
    expectedRevision: acquired.activeRun.revision, expectedStateHash: acquired.activeRun.stateHash,
    expectedExecutionStateHash: execution.replay(b.executionReplay).stateHash });
  assert.equal(prepared.ok, true, JSON.stringify(prepared));
  assert.equal(manager.commitExecutionAuthority({ missionId, runId: prepared.activeRun.runId, clientId: 'app',
    expectedRevision: prepared.activeRun.revision, expectedExecutionStateHash: prepared.activeRun.executionStateHash,
    handoffId: prepared.handoff.handoffId }).ok, true);
  const commands = [], farewells=[];
  const runtime = createTrackerMissionExecutionRuntime({ enabled: true, authorityManager: manager,
    payloadSyncBeforeStart: completed, playBoardingVoice: completed, playFarewellVoice: request => { farewells.push(request); return completed(); }, ...runtimeOptions });
  runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.3, lon: 8.5, altFt: 940, hdg: 0 }),
    dispatchCommand: command => { commands.push(command); return completed(); }, syncPayloadManifestState: completed, cleanupMission: completed });
  await tick();
  let serial = 0;
  async function intent(name, payload = {}, fixedCommandId = '') {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ intent: name, payload, commandId: fixedCommandId || `fire-${++serial}`, missionId: run.missionId,
      runId: run.runId, expectedRevision: run.revision });
    for (let i = 0; i < 8; i++) await tick();
    return result;
  }
  async function sample(patch = {}) {
    const result = runtime.observeTelemetry({ observedAt: Date.now(), lat: 48.3, lon: 8.5, altFt: 3000, aglFt: 600,
      gsKts: 85, hdg: 0, onGround: false, ...patch });
    assert.equal(result.ok, true, JSON.stringify(result));
    for (let i = 0; i < 5; i++) await tick();
    await runtime.flush();
  }
  // Unloading removes the cargo object through the shared cargo visual debounce
  // (MISSION_CARGO_OBJECT_ACTION_DEBOUNCE_MS, a real 180 ms timer). Only its ACK
  // lets the closed run finalize. Wait for that terminal state instead of counting
  // ticks: a fixed tick count raced the timer and failed under CPU load.
  async function finalized() {
    for (let i = 0; i < 500 && manager.getActiveRun(); i++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(manager.getActiveRun(), null, 'closed run is finalized after the cargo ACK');
    const { lastRun, lastExecution } = manager.getPublicSnapshot();
    assert.equal(lastRun.state, 'completed');
    assert.equal(lastExecution.phase, 'closed');
    return lastExecution;
  }
  return { b, manager, runtime, commands, intent, sample, directory, farewells, finalized };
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

test('fire-watch crosses the cloud and authority gates without exposing truth in the control projection', async t => {
  const b = bundle();
  const profile = { activeMission: b.missionState, activeMissionTrackerSeed: { schema: 'ga.tracker-cloud-mission-seed.v1', version: 1,
    missionId, adapter: 'poi', executionPoiRecipe: b.executionPoiRecipe, executionEffectPlan: b.executionEffectPlan } };
  assert.equal(buildCloudMissionCandidate(profile, { poiExecutionEnabled: false }).code, 'cloud_mission_recipe_not_enabled');
  assert.equal(buildCloudMissionCandidate(profile, { poiExecutionEnabled: true }).status, 'ready');
  const h = await harness(t);
  await start(h); await h.sample();
  const control = h.manager.getPublicSnapshot().execution;
  assert.equal(control.poiTask.satisfied, false);
  assert.equal(JSON.stringify(control).includes('"truth"'), false);
  assert.equal(JSON.stringify(control).includes('smoke-1'), false);
});

test('cloud Fire Watch accepts its runtime scenario id but rejects unrelated or disabled scenarios', () => {
  const b = bundle();
  b.missionState.currentMissionData.missionId = 'mission-dispatch-original';
  b.missionState.currentMissionData.fireScenario.missionId = missionId;
  const profile = { activeMission: b.missionState, activeMissionTrackerSeed: {
    schema: 'ga.tracker-cloud-mission-seed.v1', version: 1, missionId, adapter: 'poi',
    executionPoiRecipe: b.executionPoiRecipe, executionEffectPlan: b.executionEffectPlan
  } };
  const candidate = buildCloudMissionCandidate(profile, { poiExecutionEnabled: true });
  assert.equal(candidate.status, 'ready', JSON.stringify(candidate));
  assert.equal(candidate.candidate.missionId, missionId);
  const manager = createMissionAuthorityManager({ executionAuthorityEnabled: true, poiExecutionEnabled: true,
    poiLifecycleRequired: true, idFactory: () => 'cloud-fire-recovery' });
  const acquired = manager.acquire({ missionId, clientId: 'app', stateHash: 'cloud', resumeBundle: candidate.candidate.bundle });
  const prepared = manager.prepareExecutionAuthority({ missionId, runId: acquired.activeRun.runId,
    clientId: 'app', expectedRevision: acquired.activeRun.revision, expectedStateHash: acquired.activeRun.stateHash,
    expectedExecutionStateHash: execution.replay(candidate.candidate.bundle.executionReplay).stateHash });
  assert.equal(prepared.ok, true, JSON.stringify(prepared));
  b.missionState.currentMissionData.fireScenario.missionId = 'fire-unrelated';
  assert.equal(buildCloudMissionCandidate(profile, { poiExecutionEnabled: true }).code, 'cloud_mission_identity_mismatch');
  b.missionState.currentMissionData.fireScenario.missionId = missionId;
  b.missionState.currentMissionData.fireScenario.enabled = false;
  assert.equal(buildCloudMissionCandidate(profile, { poiExecutionEnabled: true }).code, 'cloud_mission_identity_mismatch');
});

test('seven preflight cargo edits and late telemetry still permit Fire Watch authority handoff', () => {
  const b = bundle();
  delete b.runtime.lastLiveFlightData;
  let journal = shadowJournal.create(b);
  for (let index = 0; index < 7; index++) {
    b.runtime.cargoManifest.items[0].status = index % 2 ? 'pending' : 'loaded';
    journal = shadowJournal.advance(journal, b, { occurredAt: index + 1 }).journal;
  }
  assert.equal(journal.events.length, 7);
  b.runtime.lastLiveFlightData = { onGround: true, gsKts: 0 };
  const refreshed = shadowJournal.advance(journal, b);
  assert.deepEqual(refreshed.legacyDriftFields, []);
  assert.equal(refreshed.journal.events.length, 7);
  const checkpoint = shadowJournal.checkpointForHandoff(refreshed.journal, b);
  assert.ok(checkpoint);
  b.executionReplay = shadowJournal.executionBundle(checkpoint);
  const checkpointReplay = execution.replay(b.executionReplay);
  assert.equal(checkpointReplay.state.revision, 0);
  assert.equal(checkpointReplay.state.manifest.items[0].status, 'loaded');
  b.execution = execution.createReplayShadowEnvelope(b.executionReplay, { legacyBundle: b });
  const manager = createMissionAuthorityManager({ executionAuthorityEnabled: true, poiExecutionEnabled: true,
    poiLifecycleRequired: true, idFactory: () => 'late-telemetry-run' });
  const acquired = manager.acquire({ missionId, clientId: 'app', stateHash: 'app', resumeBundle: b });
  const prepared = manager.prepareExecutionAuthority({ missionId, runId: acquired.activeRun.runId,
    clientId: 'app', expectedRevision: acquired.activeRun.revision, expectedStateHash: acquired.activeRun.stateHash,
    expectedExecutionStateHash: checkpointReplay.stateHash });
  assert.equal(prepared.ok, true, JSON.stringify(prepared));
  const committed = manager.commitExecutionAuthority({ missionId, runId: prepared.activeRun.runId, clientId: 'app',
    expectedRevision: prepared.activeRun.revision, expectedExecutionStateHash: prepared.activeRun.executionStateHash,
    handoffId: prepared.handoff.handoffId });
  assert.equal(committed.ok, true, JSON.stringify(committed));
  assert.equal(committed.activeRun.executionAuthority, 'tracker');
});

test('confirmed fire reports use fresh in-range telemetry, serialize across reload and sequence smoke spawn', async t => {
  const h = await harness(t);
  await start(h);
  const stale = await h.intent('fire_position');
  assert.equal(stale.ok, false, 'actions cannot complete from missing/stale telemetry');
  await h.sample();
  const positioned = await h.intent('fire_position');
  assert.equal(positioned.ok, true, JSON.stringify(positioned));
  await new Promise(resolve => setTimeout(resolve, 15));
  await h.sample();
  const visible = await h.intent('fire_smoke_visible', {}, 'fire-visible');
  assert.equal(visible.ok, true, JSON.stringify(visible));
  await new Promise(resolve => setTimeout(resolve, 15));
  await h.sample();
  const state = h.manager.getExecutionSnapshot().state.poiTask;
  assert.equal(state.fireState.satisfied, true, JSON.stringify(state.fireState));
  assert.equal(h.commands.filter(command => command.type === 'mission_smoke_spawn').length, 1);
  for (let index = 0; index < 12; index++) await tick();
  const beforeReplay = execution.replay(h.manager.getActiveRun({ includeBundle: true }).resumeBundle.executionReplay);
  const beforeFire = h.manager.getExecutionSnapshot().state.poiTask.fireState;
  const beforeEffects = h.manager.getExecutionSnapshot().state.effects.map(effect => effect.effectId);
  const duplicate = await h.intent('fire_smoke_visible', {}, 'fire-visible');
  // A reused command id with a freshly evaluated payload is an authority
  // conflict, rather than a retry.  It must have no second state, voice, or
  // simulator effect.
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.error, 'mission_execution_event_id_conflict');
  assert.deepEqual(h.manager.getExecutionSnapshot().state.poiTask.fireState, beforeFire);
  assert.deepEqual(h.manager.getExecutionSnapshot().state.effects.map(effect => effect.effectId), beforeEffects);
  assert.equal(h.commands.filter(command => command.type === 'mission_smoke_spawn').length, 1);

  await h.sample({ lat: 48, lon: 8, onGround: true, aglFt: 0, gsKts: 20 });
  await h.sample({ lat: 48, lon: 8, onGround: true, aglFt: 0, gsKts: 0 });
  assert.equal(h.manager.getExecutionSnapshot().state.phase, 'end_unloading');
  assert.equal((await h.intent('set_manifest_item', { itemId: 'camera', action: 'unload' })).ok, true);
  assert.equal((await h.intent('sign_manifest')).ok, true);
  assert.equal((await h.intent('confirm_unload')).ok, true);
  await h.finalized();
  assert.equal(h.commands.filter(command => command.type === 'mission_smoke_clear').length, 1);
  assert.equal(beforeReplay.ok, true);
  const restored = createMissionAuthorityManager({ storageFile: path.join(h.directory, 'authority.json'), executionAuthorityEnabled: true,
    poiExecutionEnabled: true, poiLifecycleRequired: true });
  const reloaded = restored.getPublicSnapshot();
  assert.equal(reloaded.activeRun, null);
  // The finalized run is reloaded as lastRun; its public projection carries the fire result.
  assert.equal(reloaded.lastExecution.poiTask.satisfied, true);
  assert.equal(reloaded.lastExecution.poiTask.fireWatch.assessmentComplete, true);
  assert.equal(reloaded.lastExecution.phase, 'closed');
});

test('false-alarm completion accepts no-smoke, but never creates a smoke scene', async t => {
  const h = await harness(t, 'false_alarm');
  await start(h); await h.sample();
  assert.equal((await h.intent('fire_position')).ok, true);
  await new Promise(resolve => setTimeout(resolve, 15));
  await h.sample();
  const noSmoke = await h.intent('fire_no_smoke');
  assert.equal(noSmoke.ok, true, JSON.stringify(noSmoke));
  await h.sample();
  assert.equal(h.manager.getExecutionSnapshot().state.poiTask.fireState.satisfied, true);
  assert.equal(h.commands.some(command => command.type === 'mission_smoke_spawn'), false);
});

test('reconnecting the simulator rebuilds fire objects without resetting task or replaying PAX speech', async t => {
  const h = await harness(t); await start(h); await h.sample();
  const before = h.manager.getExecutionSnapshot().state;
  h.runtime.detachSimulator();
  h.runtime.attachSimulator({getLivePosition:()=>({lat:48.3,lon:8.5,altFt:3000}),
    dispatchCommand:command=>{h.commands.push(command);return completed();},syncPayloadManifestState:completed,cleanupMission:completed});
  for(let n=0;n<5;n++) await tick();
  assert.equal(h.commands.filter(command=>command.type==='mission_smoke_spawn').length,1,'nothing is rebuilt before the simulator is confirmed running');
  // The simulator kept flying: the first plausible sample continues the run and rebuilds the fire.
  await h.sample();
  assert.equal(h.manager.getExecutionInterruption(),null);
  for(let n=0;n<20;n++) await tick();
  const after = h.manager.getExecutionSnapshot().state;
  assert.equal(h.commands.filter(command=>command.type==='mission_smoke_spawn').length,2);
  // The resuming sample is a normal observation: only its timing fields move on.
  const progress = task => JSON.parse(JSON.stringify(task, (key, value) =>
    ['lastTickTime', 'observedAt', 'sequence', 'targetAreaEnteredAt'].includes(key) ? undefined : value));
  assert.deepEqual(progress(after.poiTask),progress(before.poiTask));
  assert.deepEqual(after.effects.filter(effect=>effect.type==='voice.poi'),before.effects.filter(effect=>effect.type==='voice.poi'));
});


test('V2 accepts matching composer sources and rejects different spawn or flame coordinates',()=>{
 const b=bundle(),fs=b.executionPoiRecipe.fireScenario;
 fs.search={schema:'fire-search.v2',sceneMode:'smoke',thermalCamera:true};
 Object.assign(fs.fire.sites[0],{smokeSiteId:fs.smoke.sites[0].siteId,lat:fs.smoke.sites[0].lat,lon:fs.smoke.sites[0].lon,altFt:fs.smoke.sites[0].altFt});
 assert.equal(poi.validateBundle(b),null);
 const bad=JSON.parse(JSON.stringify(b));bad.executionEffectPlan.effects['smoke.spawn'].command.sites[0].lat+=.01;
 assert.equal(poi.validateBundle(bad),'fire_watch_source_location_mismatch');
 fs.fire.sites[0].lon+=.01;assert.equal(poi.validateBundle(b),'fire_watch_source_location_mismatch');
});
test('thermal-only recipe carries private locations but never spawns smoke or flame objects',()=>{
 const b=bundle(),fs=b.executionPoiRecipe.fireScenario;
 fs.search={schema:'fire-search.v2',sceneMode:'thermal_only',thermalCamera:true};fs.fire={enabled:false,sites:[]};
 delete b.executionEffectPlan.effects['smoke.spawn'];delete b.executionEffectPlan.effects['smoke.clear'];
 assert.equal(poi.validateBundle(b),null);
 b.executionEffectPlan.effects['smoke.spawn']={command:{type:'mission_smoke_spawn',sites:fs.smoke.sites}};
 assert.equal(poi.validateBundle(b),'fire_watch_smoke_plan_invalid');
});

test('V2 partial search reaches home closure through authority and reveals missing sources only in landing context',async t=>{
 const h=await harness(t,'fire',b=>{
  const f=b.executionPoiRecipe.fireScenario;f.search={schema:'fire-search.v2',sceneMode:'smoke',maxSearchSec:.04};
  f.smoke.sites.push({siteId:'smoke-2',lat:48.315,lon:8.505,altFt:940,count:1,radiusM:50});
  Object.assign(f.fire.sites[0],{smokeSiteId:'smoke-1',lat:48.3,lon:8.5,altFt:940});
 });
 await start(h);await h.sample();
 assert.equal((await h.intent('fire_smoke_visible')).ok,true);
 assert.equal(h.manager.getExecutionSnapshot().state.poiTask.detector.satisfied,false);
 await new Promise(resolve=>setTimeout(resolve,55));await h.sample();
 assert.equal(h.manager.getExecutionSnapshot().state.poiTask.detector.satisfied,true);
 const publicState=h.manager.getPublicSnapshot().execution;
 assert.equal(JSON.stringify(publicState).includes('groundAdditional'),false);
 assert.equal(JSON.stringify(publicState).includes('48.315'),false);
 await h.sample({lat:48,lon:8,onGround:true,aglFt:0,gsKts:20});
 await h.sample({lat:48,lon:8,onGround:true,aglFt:0,gsKts:0});
 assert.equal((await h.intent('set_manifest_item',{itemId:'camera',action:'unload'})).ok,true);
 assert.equal((await h.intent('sign_manifest')).ok,true);assert.equal((await h.intent('confirm_unload')).ok,true);
 await h.finalized();
 assert.equal(h.farewells.length,1);
 const summary=h.farewells[0].farewellDynamicContext.record.fireWatchSummary;
 assert.equal(summary.outcome,'partial');assert.equal(summary.groundAdditional,1);assert.equal(summary.found,1);
});

test('Fire Watch with passenger: intercom answer gets cargo and wellbeing, and fire or false alarm reads the same (field test 10.12.2026)', async t => {
  const prompts = {};
  for (const truth of ['fire', 'false_alarm']) {
    const h = await harness(t, truth);
    await start(h);
    await h.sample({ lat: 48.05, lon: 8.1 });
    const asked = await h.intent('pax_free_question', { text: 'Was haben wir dabei und wie geht es dir?' });
    assert.equal(asked.ok, true, JSON.stringify(asked));
    const prompt = h.manager.getExecutionSnapshot().state.effects.filter(e => e.payload.action === 'pax_free_question').at(-1).payload.prompt;
    assert.match(prompt, /Ladung: [^\n]*Kamera/);
    assert.match(prompt, /Befinden( bisher)?:/);
    for (const secret of ['false_alarm', 'Fehlalarm', 'truth', 'Chimney', 'VO_Fire', 'smoke-1', 'fire-1']) assert.ok(!prompt.includes(secret), `fire truth leaked: ${secret}`);
    prompts[truth] = prompt.split('\n').filter(line => /^(Ladung|Befinden)/.test(line.replace(/^- /, ''))).join('\n');
  }
  assert.match(prompts.fire, /Ladung[\s\S]*Befinden|Befinden[\s\S]*Ladung/, 'both blocks compared');
  assert.equal(prompts.fire, prompts.false_alarm, 'cargo and wellbeing blocks do not depend on the hidden truth');
});

test('Fire Watch, intercom v2: tools answer without giving away the outcome', async t => {
  for (const truth of ['fire', 'false_alarm']) {
    const v2 = createIntercomV2(), h = await harness(t, truth, null, v2.options);
    await start(h);
    await h.sample({ lat: 48.05, lon: 8.1 });
    v2.attach(h);
    await assertMissionTurn(v2, h.intent, { secrets: ['false_alarm', 'Fehlalarm', 'Chimney', 'VO_Fire', 'smoke-1', 'fire-1'] });
  }
});
