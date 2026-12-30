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
const { createIntercomV2, assertMissionTurn } = require('./tracker-mission-pax-turn-fixture.js');
const { createTrackerMissionProcess } = require('./tracker-mission-process.js');
const { buildCloudMissionCandidate } = require('./tracker-mission-cloud.js');
const {missionId,bundle} = require('./tracker-mission-sar-fixture.js');

const tick = () => new Promise(resolve => setImmediate(resolve));
const completed = () => ({ ok: true, status: 'completed', sideEffect: false });

async function harness(t, value = bundle(), { sarScene, ...runtimeOptions } = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'training-integration-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const b = value;
  // Test clock follows the telemetry timestamps (ground handling needs samples <= 5 s old).
  let clock = Date.now();
  const now = () => clock;
  const manager = createMissionAuthorityManager({ storageFile: path.join(directory, 'authority.json'), executionAuthorityEnabled: true,
    poiExecutionEnabled: true, poiLifecycleRequired: true, idFactory: () => 'training-run', now });
  const acquired = manager.acquire({ missionId, clientId: 'app', stateHash: 'app', resumeBundle: b });
  const prepared = manager.prepareExecutionAuthority({ missionId, runId: acquired.activeRun.runId, clientId: 'app',
    expectedRevision: acquired.activeRun.revision, expectedStateHash: acquired.activeRun.stateHash,
    expectedExecutionStateHash: execution.replay(b.executionReplay).stateHash });
  assert.equal(prepared.ok, true, JSON.stringify(prepared));
  assert.equal(manager.commitExecutionAuthority({ missionId, runId: prepared.activeRun.runId, clientId: 'app',
    expectedRevision: prepared.activeRun.revision, expectedExecutionStateHash: prepared.activeRun.executionStateHash,
    handoffId: prepared.handoff.handoffId }).ok, true);
  const commands = [], farewells = [], prewarms = [];
  const runtime = createTrackerMissionExecutionRuntime({ enabled: true, authorityManager: manager, now,
    payloadSyncBeforeStart: completed, playBoardingVoice: completed, playFarewellVoice: request => {farewells.push(request);return completed();},
    prepareFarewellVoice: request => { prewarms.push(request); return { ok: true, status: 'skipped', sideEffect: false }; }, ...runtimeOptions });
  const bridge = runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.3, lon: 8.5, altFt: 940, hdg: 0 }),
    dispatchCommand: command => {
      commands.push(command);
      if (!sarScene || !command.targetCheck) return completed();
      setImmediate(() => bridge.handleAck({ type: 'mission_scene_spawn_ack', commandId: command.commandId, status: 'ok', targetCheck: sarScene(command) }));
      return { ok: true, status: 'pending', sideEffect: true };
    }, syncPayloadManifestState: completed, cleanupMission: completed });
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
    const value = { observedAt: clock, lat: 48.3, lon: 8.5, altFt: 3000, aglFt: 3000,
      gsKts: 85, hdg: 0, onGround: false, ...patch };
    clock = Math.max(clock, value.observedAt);
    const result = runtime.observeTelemetry(value);
    assert.equal(result.ok, true, JSON.stringify(result));
    for (let i = 0; i < 5; i++) await tick();
    await runtime.flush();
  }
  // Unloading removes the cargo object through the shared cargo visual debounce
  // (MISSION_CARGO_OBJECT_ACTION_DEBOUNCE_MS, a real 180 ms timer). Only its ACK
  // lets the closed run finalize. Wait for that terminal state instead of counting
  // ticks: a fixed tick count raced the timer and failed under CPU load.
  async function finalized() {
    for (let i = 0; i < 500 && manager.getActiveRun(); i++) await delay(10);
    assert.equal(manager.getActiveRun(), null, 'closed run is finalized after the cargo ACK');
    const last = manager.getPublicSnapshot().lastRun;
    assert.equal(last.state, 'completed');
    assert.equal(last.phase, 'closed');
    return last;
  }
  return { b, manager, runtime, commands, farewells, prewarms, intent, sample, directory, finalized };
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


test('SAR fixed-wing cloud gate opens only with original report geometry; heli stays closed',()=>{
 const b=bundle();assert.equal(poi.validateBundle(b),null);
 const profile={activeMission:b.missionState,activeMissionTrackerSeed:{schema:'ga.tracker-cloud-mission-seed.v1',version:1,missionId,adapter:'poi',executionPoiRecipe:b.executionPoiRecipe,executionEffectPlan:b.executionEffectPlan}};
 assert.equal(buildCloudMissionCandidate(profile,{poiExecutionEnabled:true}).status,'ready');
 const heli=structuredClone(b);heli.executionPoiRecipe.sarHeli={};assert.ok(poi.validateBundle(heli));
 delete b.executionPoiRecipe.sarReport;assert.ok(poi.validateBundle(b));
});

test('SAR manual report commits success, narrative and return leg atomically; stale/duplicate actions cannot overwrite it',async t=>{
 const h=await harness(t);await start(h);
 await h.sample();
 let snap=h.manager.getExecutionSnapshot();
 assert.ok(snap.view.allowedActions.includes('poi_report_found'));
 const revision=h.manager.getActiveRun().revision;
 const result=await h.intent('poi_report_found');assert.equal(result.ok,true,JSON.stringify(result));
 snap=h.manager.getExecutionSnapshot();
 assert.equal(snap.state.poiTask.detector.manualConfirmed,true);
 assert.equal(snap.state.poiTask.detector.dwellSec,120);
 assert.equal(snap.state.phase,'return_leg');assert.equal(snap.state.voice.poiMemory.sarSearchOutcome,'found');
 assert.ok(snap.state.effects.some(e=>e.payload.action==='poi_report_found'));
 assert.equal((await h.intent('poi_report_found',{},'stale',{expectedRevision:revision})).error,'mission_revision_conflict');
 assert.equal((await h.intent('poi_report_found')).ok,false);
 assert.deepEqual(execution.normalizeState(JSON.parse(JSON.stringify(snap.state))).voice.poiMemory,snap.state.voice.poiMemory);
});

test('SAR far report gives feedback without success, and paused telemetry cannot confirm',async t=>{
 const h=await harness(t);await start(h);
 await h.sample({lat:48.31,lon:8.52});
 const before=h.manager.getExecutionSnapshot().state.poiTask.detector;
 const result=await h.intent('poi_report_found');assert.equal(result.ok,true,JSON.stringify(result));
 let snap=h.manager.getExecutionSnapshot();assert.deepEqual(snap.state.poiTask.detector,before);
 assert.ok(snap.state.effects.some(e=>e.payload.action==='poi_report_found' && e.payload.label==='Weiter suchen'));
 await h.sample({simPaused:true});
 assert.equal((await h.intent('poi_report_found')).ok,false);
});

test('SAR automatic search retains shared strict altitude, dwell and missing cargo decisions',()=>{
 const recipe=bundle().executionPoiRecipe;
 const sample=(at,alt=3000)=>({observedAt:at,lat:48.3,lon:8.5,altFt:alt,hdg:0,gsKts:90,onGround:false});
 let result=poi.observe(recipe,null,sample(1000),{active:true,trackingActive:true});
 assert.equal(result.state.detector.satisfied,false);
 for(let at=6000;at<=66000;at+=5000) result=poi.observe(recipe,result.state,sample(at),{active:true,trackingActive:true});
 assert.equal(result.state.detector.satisfied,true);
 const missing=poi.observe(recipe,null,sample(1000),{active:true,trackingActive:true,taskItemState:{blockingItems:['Kamera'],reason:'missing'}});
 assert.equal(missing.state.detector.aborted,true);
 const high=poi.observe(recipe,null,sample(1000,3400),{active:true,trackingActive:true});
 assert.equal(high.state.detector.dwellSec,0);
});

async function until(predicate) {
  for (let index = 0; index < 300; index++) { if (predicate()) return; await delay(10); }
  assert.fail('condition did not become true');
}

test('SAR telemetry and manual report run in the real mission child process', async t => {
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
  const telemetry = async observedAt => {
    host.runtime.observeTelemetry({ observedAt, lat: 48.3, lon: 8.5, altFt: 3000, aglFt: 3000, gsKts: 85, hdg: 0, bankDeg: 0,
      vsFpm: 0, onGround: false });
    await until(() => !host.runtime.publicState().telemetry.inFlight && !host.runtime.publicState().telemetry.pending);
    await host.runtime.flush();
  };
  const base = Date.now();
  await telemetry(base);
  let snapshot = host.authorityManager.getExecutionSnapshot();
  assert.ok(snapshot.view.allowedActions.includes('poi_report_found'));
  run = host.authorityManager.getActiveRun();
  const report = await host.runtime.executeIntent({intent:'poi_report_found',commandId:'sar-worker-report',
    missionId:run.missionId,runId:run.runId,expectedRevision:run.revision});
  assert.equal(report.ok,true,JSON.stringify(report));
  snapshot=host.authorityManager.getExecutionSnapshot();
  assert.equal(snapshot.state.poiTask.detector.manualConfirmed,true);
  assert.equal(snapshot.state.voice.poiMemory.sarSearchOutcome,'found');
  assert.equal(snapshot.state.phase,'return_leg');
});

test('App seed preserves original SAR confirm anchor/range and target scene without enabling helicopter',async()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const {extractOriginalFunction}=await import('../tools/extract-original-function.mjs');
 const source=fs.readFileSync(path.join(__dirname,'../passenger-voice.js'),'utf8');
 const seedFn=extractOriginalFunction(fs.readFileSync(path.join(__dirname,'../sync.js'),'utf8'),'_buildMissionPoiExecutionSeed');
 const r=bundle().executionPoiRecipe;
 const sandbox={currentMissionData:{missionTruth:{mainTarget:{lat:48.301,lon:8.501,name:'Fundanker'},sceneAnchor:{lat:49,lon:9}}},
 window:{activePassenger:r.passenger,paxVoiceBuildPoiAuthorityContext:()=>r.voiceContext,paxVoiceGetPoiMissionProgress:()=>({trackingActive:true})},
 _getDestCoords:()=>r.target,_activeMissionRuntimeId:()=>r.missionId,_targetPointForMission:()=>r.target,_missionHomePointForRuntime:()=>r.home,
 _safeCloneJson:value=>JSON.parse(JSON.stringify(value)),_buildMissionAptExecutionEffectPlan:()=>({effects:{}}),_missionTargetSceneKind:()=> 'sar_land',_missionTargetSceneItems:()=>[{id:'person',objectTitle:'Tarmac_Male'}],_missionTargetScenePoint:()=>({lat:48.301,lon:8.501,altFt:500,hdg:0}),_missionTargetSceneId:()=> 'sar-target'};
 vm.createContext(sandbox);
 vm.runInContext(extractOriginalFunction(source,'_activePoiConfirmCoords')+'\n'+extractOriginalFunction(source,'_poiManualConfirmRangeNm'),sandbox);
 r.voiceContext.sarReport={schema:'ga.sar-report.v1',confirmCoords:sandbox._activePoiConfirmCoords(),confirmRangeNm:sandbox._poiManualConfirmRangeNm()};
 vm.runInContext(seedFn,sandbox);const seed=sandbox._buildMissionPoiExecutionSeed();
 assert.equal(poi.validateRecipe(seed.executionPoiRecipe),null);
 assert.equal(seed.executionPoiRecipe.sarReport.confirmCoords.name,'Fundanker');
 assert.equal(seed.executionPoiRecipe.sarReport.confirmCoords.lat,48.301);
 assert.equal(seed.executionPoiRecipe.sarReport.confirmRangeNm,0.8);
 assert.equal(seed.executionEffectPlan.effects['scene.target'].command.targetSceneKind,'sar_land');
 assert.equal(seed.executionEffectPlan.effects['scene.target'].command.lat,48.301);
 sandbox.currentMissionData.sarHeli={};assert.equal(sandbox._buildMissionPoiExecutionSeed(),null);
});


test('SAR V2 tracker authority alone finds, reports, returns and closes with truthful debriefing',async t=>{
 const b=require('./tracker-mission-sar-search-fixture.js').bundle();
 const h=await harness(t,b,{sarScene:()=>({status:'built',placeId:'main',title:'Microsoft_Car_EUR_01',reason:'ok'})});await start(h);
 const scenario=b.executionPoiRecipe.sarScenario,base=Date.now();
 for(let second=0;second<=190;second+=5)await h.sample({lat:scenario.source.lat,lon:scenario.source.lon,observedAt:base+second*1000});
 let snapshot=h.manager.getExecutionSnapshot();
 assert.equal(snapshot.state.poiTask.sarSearchState.complete,true);
 assert.equal(snapshot.state.phase,'return_leg');
 assert.equal(snapshot.state.poiTask.sarSearchState.found.id,scenario.source.id);
 assert.equal(snapshot.state.voice.poiMemory?.sarSearchOutcome,undefined,'legacy random search outcome is not used');
 assert.deepEqual(h.commands.filter(c=>c.sceneId==='sar-target').map(c=>c.targetCheck.mode),['build','verify'],'one build, one check on entering the area');
 const replay=execution.replay(h.manager.getActiveRun({includeBundle:true}).resumeBundle.executionReplay);assert.equal(replay.ok,true);
 await h.sample({lat:48,lon:8,onGround:true,aglFt:0,gsKts:20,observedAt:base+195000});
 await h.sample({lat:48,lon:8,onGround:true,aglFt:0,gsKts:0,observedAt:base+200000});
 assert.equal(h.manager.getExecutionSnapshot().state.phase,'end_unloading');
 for(const [name,payload]of [['set_manifest_item',{itemId:'camera',action:'unload'}],['sign_manifest',{}],['confirm_unload',{}]])assert.equal((await h.intent(name,payload)).ok,true);
 await h.finalized();
 assert.equal(h.farewells.at(-1).farewellDynamicContext.record.sarSearchSummary.outcome,'contact_reported');
 assert.match(h.farewells.at(-1).farewellDynamicContext.record.sarSearchSummary.text,/Identität, Zustand/);
 assert.ok(h.prewarms.length>=1,'touchdown still reaches the prewarm hook');
 assert.ok(h.prewarms.every(p=>p.farewellDynamicContext.summaryAtDeboarding===true&&!p.farewellDynamicContext.record.sarSearchSummary),'prewarm is told the summary comes later');
 assert.equal(h.farewells.at(-1).farewellDynamicContext.summaryAtDeboarding,undefined);
});

test('SAR V2 no contact waits through search time, returns and closes without invented rescue',async t=>{
 const b=require('./tracker-mission-sar-search-fixture.js').bundle();const sc=b.executionPoiRecipe.sarScenario;sc.truth='no_contact';delete sc.source;delete sc.scenePlan;delete sc.scenePrimaryFeature;b.executionEffectPlan.effects['scene.target']={none:true};
 const h=await harness(t,b);await start(h);const base=Date.now();
 for(let second=0;second<=610;second+=5)await h.sample({lat:sc.center.lat,lon:sc.center.lon,observedAt:base+second*1000});
 let snapshot=h.manager.getExecutionSnapshot();assert.equal(snapshot.state.poiTask.sarSearchState.complete,true);assert.equal(snapshot.state.poiTask.sarSearchState.found,null);assert.equal(snapshot.state.phase,'return_leg');
 await h.sample({lat:48,lon:8,onGround:true,aglFt:0,gsKts:20,observedAt:base+615000});await h.sample({lat:48,lon:8,onGround:true,aglFt:0,gsKts:0,observedAt:base+620000});
 for(const [name,payload]of [['set_manifest_item',{itemId:'camera',action:'unload'}],['sign_manifest',{}],['confirm_unload',{}]])assert.equal((await h.intent(name,payload)).ok,true);
 await h.finalized();assert.equal(h.farewells.at(-1).farewellDynamicContext.record.sarSearchSummary.outcome,'no_contact');assert.match(h.farewells.at(-1).farewellDynamicContext.record.sarSearchSummary.text,/keinen belastbaren Sichtkontakt/);
});

test('SAR with passenger: intercom answer gets cargo and wellbeing but no search anchor (field test 10.12.2026)',async t=>{
 const h=await harness(t);await start(h);
 await h.sample({observedAt:Date.now()+1000,lat:48.1,lon:8.5});
 const asked=await h.intent('pax_free_question',{text:'Was haben wir dabei und wie geht es dir?'});
 assert.equal(asked.ok,true,JSON.stringify(asked));
 const prompt=h.manager.getExecutionSnapshot().state.effects.filter(e=>e.payload.action==='pax_free_question').at(-1).payload.prompt;
 assert.match(prompt,/Ladung: /);assert.match(prompt,/Befinden( bisher)?:/);
 for(const secret of ['Suchanker','48.3','48,3','confirmCoords','8.5'])assert.ok(!prompt.includes(secret),`search anchor leaked: ${secret}`);
});

test('SAR, intercom v2: tools answer without the search anchor',async t=>{
 const v2=createIntercomV2(),h=await harness(t,undefined,v2.options);await start(h);
 await h.sample({observedAt:Date.now()+1000,lat:48.1,lon:8.5});v2.attach(h);
 await assertMissionTurn(v2,h.intent,{secrets:['Suchanker','confirmCoords']});
});

const sarBundle=()=>{const b=require('./tracker-mission-sar-search-fixture.js').bundle();b.executionPoiRecipe.sarScenario.alternates=[{lat:48.294,lon:8.5,altFt:1000}];return b;};
const sceneCommands=h=>h.commands.filter(c=>c.sceneId==='sar-target');
const sarState=h=>h.manager.getExecutionSnapshot().state;

test('SAR scene waits for the approach, is checked again on entry and stays private',async t=>{
 const h=await harness(t,sarBundle(),{sarScene:()=>({status:'built',placeId:'spare-1',title:'Microsoft_Van_EUR',reason:'ok'})});await start(h);
 const base=Date.now();
 await h.sample({lat:48.1,lon:8.5,observedAt:base});assert.equal(sceneCommands(h).length,0,'12 NM away');
 await h.sample({lat:48.18,lon:8.5,observedAt:base+5000});assert.equal(sceneCommands(h).length,1,'about 5.7 NM before the area');
 assert.deepEqual(sceneCommands(h)[0].targetCheck.places.map(p=>p.id),['main','spare-1']);
 assert.equal(sarState(h).sarScene.placeId,'spare-1');
 await h.sample({lat:48.2,lon:8.5,observedAt:base+10000});assert.equal(sceneCommands(h).length,1);
 for(let s=0;s<=60;s+=5)await h.sample({lat:48.306,lon:8.5,observedAt:base+15000+s*1000});
 assert.equal(sceneCommands(h).length,2);assert.equal(sceneCommands(h)[1].targetCheck.mode,'verify');
 assert.equal(sarState(h).poiTask.sarSearchState.found,null,'the planned place is empty, the scene stands at the spare place');
 for(let s=0;s<=60;s+=5)await h.sample({lat:48.294,lon:8.5,observedAt:base+80000+s*1000});
 assert.equal(sarState(h).poiTask.sarSearchState.found.lat,48.294);
 const open=JSON.stringify([h.manager.getPublicSnapshot(),h.manager.getExecutionSnapshot().view]);
 for(const secret of ['sarScene','spare-1','Microsoft_Van_EUR'])assert.ok(!open.includes(secret),secret);
});

test('SAR without any buildable place ends as a quiet search without contact',async t=>{
 const h=await harness(t,sarBundle(),{sarScene:()=>({status:'unavailable',placeId:null,title:null,reason:'height'})});await start(h);
 const base=Date.now();for(let s=0;s<=610;s+=5)await h.sample({lat:48.306,lon:8.5,observedAt:base+s*1000});
 const search=sarState(h).poiTask.sarSearchState;assert.equal(search.complete,true);assert.equal(search.found,null);assert.equal(search.outcome,'no_contact');
 assert.equal(sceneCommands(h).length,2,'near target: built at once, tried again on entry');
 assert.ok(!sarState(h).effects.some(e=>/unbestätigten Hinweis/.test(e.payload?.resolvedRecipe?.fallbackText||'')),'no hint towards a missing target');
});

test('SAR restart inside the area rebuilds at the built place and goes on searching',async t=>{
 const first=await harness(t,sarBundle(),{sarScene:()=>({status:'built',placeId:'spare-1',title:'Microsoft_Van_EUR',reason:'ok'})});await start(first);
 let at=Date.now();for(let s=0;s<20;s+=5)await first.sample({lat:48.31,lon:8.5,observedAt:at+=5000});
 assert.equal(sceneCommands(first).length,2);first.manager.flushPersistence?.();
 const manager=createMissionAuthorityManager({storageFile:path.join(first.directory,'authority.json'),executionAuthorityEnabled:true,poiExecutionEnabled:true,poiLifecycleRequired:true,idFactory:()=>'training-run',now:()=>at});
 assert.equal(manager.getExecutionSnapshot().state.sarScene.placeId,'spare-1');
 const commands=[],runtime=createTrackerMissionExecutionRuntime({enabled:true,authorityManager:manager,now:()=>at,payloadSyncBeforeStart:completed,playBoardingVoice:completed,playFarewellVoice:completed});
 const bridge=runtime.attachSimulator({getLivePosition:()=>({lat:48.31,lon:8.5,altFt:3000,hdg:0,onGround:false}),syncPayloadManifestState:completed,cleanupMission:completed,
  dispatchCommand:c=>{commands.push(c);if(!c.targetCheck)return completed();setImmediate(()=>bridge.handleAck({type:'mission_scene_spawn_ack',commandId:c.commandId,status:'ok',targetCheck:{status:'built',placeId:c.targetCheck.places[0].id,title:c.targetCheck.title,reason:'ok'}}));return {ok:true,status:'pending',sideEffect:true};}});
 for(let i=0;i<30&&!manager.getExecutionSnapshot().state.poiTask?.sarSearchState?.found;i++){runtime.observeTelemetry({observedAt:at+=5000,lat:48.294,lon:8.5,altFt:3000,aglFt:3000,gsKts:85,hdg:0,onGround:false});for(let k=0;k<5;k++)await tick();await runtime.flush();}
 const target=commands.filter(c=>c.sceneId==='sar-target');
 assert.equal(target.length,1);assert.equal(target[0].targetCheck.places[0].id,'spare-1');assert.equal(target[0].targetCheck.title,'Microsoft_Van_EUR');
 assert.equal(manager.getExecutionSnapshot().state.poiTask.sarSearchState.found.lat,48.294);
});
