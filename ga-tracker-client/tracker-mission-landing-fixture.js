'use strict';
// Flug durch die echte Missionslaufzeit, für Landungskommentar und Verabschiedung (Umbauplan §26.14).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const execution = require('../mission-execution-core.js');
const {createMissionAuthorityManager} = require('./mission-authority-core.js');
const {createTrackerMissionExecutionRuntime} = require('./tracker-mission-execution-runtime.js');

const HOME = {lat: 48, lon: 8}, AWAY = {lat: 48.3, lon: 8.5}, FOREIGN = {lat: 48.6, lon: 9};
const context = (patch = {}) => ({supported: true, missionId: 'm6', mode: 'passenger', audioEnabled: true, baseContext: 'ROLLE.', toneHint: 'TON.',
  passenger: {name: 'Mia', role: 'Gast'}, departure: HOME, hasAptArrivalRuntimePoint: false, afterLandingHint: '', ...patch});
const SCENES = {'scene.prepare': {command: {type: 'mission_scene_spawn', sceneId: 'm6-scene', items: [{kind: 'person_boarder_1', objectTitle: 'Tarmac_Male'}]}},
  'scene.boarding': {command: {type: 'mission_scene_boarding', sceneId: 'm6-scene', path: [{forwardM: 16, rightM: -8}, {forwardM: 4, rightM: 8}]}},
  'scene.deboarding': {command: {type: 'mission_scene_deboarding', sceneId: 'm6-scene', path: [{forwardM: 4, rightM: 8}, {forwardM: 16, rightM: -8}]}}};
const passengerItem = {id: 'pax', itemType: 'passenger', status: 'loaded', required: true, passengerCount: 1};
function seal(b) {
  b.executionReplay = execution.createExecutionBundle(b);
  b.execution = execution.createReplayShadowEnvelope(b.executionReplay, {sourceRevision: 1, legacyBundle: b});
  return b;
}
function apt(patch) {
  return seal({version: 2, missionId: 'm6', adapter: 'apt', descriptor: {primaryAdapter: 'apt'},
    missionState: {currentMissionData: {missionId: 'm6', missionType: 'apt', start: 'EDTW', dest: 'EDTL', aptArrivalPlan: AWAY},
      routeWaypoints: [{lat: 48, lng: 8}, {lat: 48.3, lng: 8.5}]},
    runtime: {missionId: 'm6', startPhase: 'planned', lastLiveFlightData: {onGround: true, gsKts: 0},
      runtime: {missionId: 'm6', phase: 'planned', active: false}, cargoManifest: {version: 6, key: 'm6', items: [{...passengerItem}]}},
    executionEffectPlan: {schema: 'ga.mission-apt-effect-plan.v1', recipe: 'apt', missionId: 'm6', effects: {...SCENES, 'voice.approach': {context: context(patch)}}}});
}
const ARRIVAL = {hasAptArrivalRuntimePoint: true, afterLandingHint: 'Zum Empfang rollen.'};
function poiBundle(patch) {
  const passenger = {name: 'Mia', role: 'Fotografin', targetRadiusNm: 1.5, targetAltFt: 3000, targetDwellMin: 0};
  const b = apt({...patch, passenger});
  const voice = {schema: require('../mission-poi-voice-core').CONTEXT_SCHEMA, version: 1, missionId: 'm6', taskDomain: 'media_photo', strict: true,
    audioEnabled: false, baseContext: 'ROLLE.', toneHint: 'TON.', passenger, speaker: passenger, briefingWeather: {}, missionAudioKey: 'farewell:m6',
    flight: {depLabel: 'HOME', arrLabel: 'HOME'}};
  Object.assign(b, {adapter: 'poi', descriptor: {primaryAdapter: 'poi'}, executionPoiRecipe: {schema: require('./tracker-mission-poi-runtime').RECIPE_SCHEMA,
    version: 1, missionId: 'm6', taskDomain: 'media_photo', target: AWAY, home: HOME, passenger, strict: true, trackingActive: true, voiceContext: voice,
    lifecycle: {schema: require('../mission-poi-lifecycle-core').SCHEMA}}});
  b.missionState = {currentMissionData: {missionId: 'm6', missionType: 'poi', poiName: 'Brücke', start: 'HOME', dest: 'POI', passenger,
    routeWaypoints: [{lat: 48, lng: 8}, {lat: 48.3, lng: 8.5, isPOI: true}]}};
  Object.assign(b.executionEffectPlan, {schema: 'ga.mission-poi-effect-plan.v1', recipe: 'poi', sceneId: 'm6-scene', cargoItemAssets: [], cargoPlacement: {}});
  Object.assign(b.executionEffectPlan.effects, { 'scene.target': {none: true}, 'voice.farewell': {poiContextRef: true},
    'voice.boarding': {recipe: require('../mission-boarding-voice-core').createRecipe({missionId: 'm6', prompt: 'Bereit.', audioEnabled: false})}});
  return seal(b);
}
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve)); };
async function flight(t, b, options = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'landing-voice-')); t.after(() => fs.rmSync(directory, {recursive: true, force: true}));
  let now = 1e6, touchdownFpm = -110, manager, runtime, bridge, n = 0;
  const spoken = [], logs = [], commands = [], farewells = [], prepares = [], done = () => ({ok: true, status: 'completed'});
  const open = () => { manager = createMissionAuthorityManager({storageFile: path.join(directory, 'authority.json'), idFactory: () => 'run-m6',
    executionAuthorityEnabled: true, poiExecutionEnabled: true, now: () => now}); };
  const connect = () => {
    runtime = createTrackerMissionExecutionRuntime({authorityManager: manager, enabled: true, now: () => now, log: line => logs.push(line),
      payloadSyncBeforeStart: done, ...(options.settings ? {getAudioSettings: options.settings} : {}),
      playBoardingVoice: request => { spoken.push(request.effect); return options.onVoice ? options.onVoice(request, manager) : done(); },
      playFarewellVoice: request => { farewells.push(request); return options.onFarewell ? options.onFarewell(request, manager) : done(); },
      prepareFarewellVoice: request => { prepares.push({at: now, ...request}); return options.onPrepare ? options.onPrepare(request, manager) : done(); },
      ...(options.runtime || {})});
    options.onRuntime?.({manager, runtime, now: () => now});
    bridge = runtime.attachSimulator({getLivePosition: () => ({...HOME, altFt: 500, hdg: 90}), dispatchCommand: command => { commands.push(command);
      if (command.type === 'mission_scene_deboarding') return {ok: true, status: 'pending'};
      return ['mission_scene_manual_pax', 'mission_scene_boarding'].includes(command.type) && options.pendingBoarding ? {ok: true, status: 'pending'} : done(); },
      syncPayloadBeforeStart: done, syncPayloadManifestState: done, cleanupMission: done});
  };
  open();
  const acquired = manager.acquire({missionId: b.missionId, clientId: 'web', stateHash: 'web', resumeBundle: b}), run = acquired.activeRun;
  assert.equal(acquired.ok, true, JSON.stringify(acquired));
  const prepared = manager.prepareExecutionAuthority({missionId: b.missionId, runId: run.runId, clientId: 'web', expectedRevision: run.revision,
    expectedStateHash: run.stateHash, expectedExecutionStateHash: execution.replay(b.executionReplay).stateHash});
  assert.equal(prepared.ok, true, JSON.stringify(prepared));
  assert.equal(manager.commitExecutionAuthority({missionId: b.missionId, runId: run.runId, clientId: 'web', expectedRevision: prepared.activeRun.revision,
    expectedExecutionStateHash: prepared.activeRun.executionStateHash, handoffId: prepared.handoff.handoffId}).ok, true);
  connect(); await settle();
  const h = {
    spoken, logs, commands, farewells, prepares, get now() { return now; }, get manager() { return manager; }, get bridge() { return bridge; },
    async intent(intent, payload = {}) {
      const active = manager.getActiveRun();
      const result = await runtime.executeIntent({missionId: active.missionId, runId: active.runId, expectedRevision: active.revision, commandId: `m6-${++n}`, intent, payload});
      assert.equal(result.ok, true, `${intent} ${JSON.stringify(result)}`); await settle();
    },
    async run(sec, sample) { for (let i = 0; i < sec; i++) { now += 1000; runtime.observeTelemetry({observedAt: now, altFt: 500, aglFt: 0, hdg: 90, vsFpm: 0, touchdownFpm, ...sample}); await settle(); } },
    fly: (place, sec = 40) => h.run(sec, {...place, onGround: false, gsKts: 90, aglFt: 2000}),
    async land(place, fpm, roll = 6, stop = 4) { touchdownFpm = fpm; await h.run(roll, {...place, onGround: true, gsKts: 30}); await h.run(stop, {...place, onGround: true, gsKts: 0}); },
    // Aussteigen bis zur Verabschiedung, wie im Sim: Tür offen, Ansage, Ausstieg fertig.
    async end() {
      await h.intent('sign_manifest'); await h.intent('confirm_unload');
      const wait = async ready => { for (let i = 0; i < 100 && !ready(); i++) await new Promise(resolve => setTimeout(resolve, 5)); assert.ok(ready(), logs.slice(-4).join('\n')); };
      await wait(() => commands.some(command => command.type === 'mission_scene_deboarding'));
      const {commandId} = commands.findLast(command => command.type === 'mission_scene_deboarding'), before = farewells.length;
      assert.equal(bridge.handleAck({type: 'mission_scene_deboarding_stage', commandId, stage: 'cue', status: 'ok'}), true);
      await wait(() => farewells.length > before);
      await wait(() => commands.some(command => command.type === 'mission_scene_deboarding_continue'));
      assert.equal(bridge.handleAck({type: 'mission_scene_deboarding_ack', commandId, status: 'ok'}), true);
      await wait(() => !manager.getActiveRun());
    },
    async restart() { await runtime.flush(); runtime.detachSimulator(); open(); connect(); await settle(); },
    hint: () => farewells.at(-1)?.farewellDynamicContext.record.landingHint, prepareHints: () => prepares.map(entry => entry.farewellDynamicContext.record.landingHint),
    voices: () => manager.getExecutionSnapshot().state.effects.filter(effect => effect.type === 'voice.flight')
      .map(effect => effect.payload.kind === 'landing_roll' ? `${effect.payload.landing.form}:${effect.payload.landing.stage}` : effect.payload.kind)
  };
  if (options.start !== false) {
    await h.run(1, {...HOME, onGround: true, gsKts: 0});
    for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) await h.intent(intent);
  }
  return h;
}
module.exports = {HOME, AWAY, FOREIGN, ARRIVAL, context, seal, apt, poiBundle, settle, flight};
