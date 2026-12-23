'use strict';
// Paket M6 (Umbauplan §26.14): Landungskommentar in Missionen nach Rolle.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const core = require('./tracker-mission-landing-voice-core.js');
const {observeFlightVoice} = require('./tracker-flight-voice-core.js');
const execution = require('../mission-execution-core.js');
const {createMissionAuthorityManager} = require('./mission-authority-core.js');
const {createTrackerMissionExecutionRuntime} = require('./tracker-mission-execution-runtime.js');
const {createTrackerVoiceService} = require('./tracker-voice-service.js');
const {STAGES} = require('./tracker-companion-mood.js');

// ---- Die Regel allein, 2 Takte je Sekunde ----
function rig(base = {}) {
  let state, now = 1e6, asked = [], reasons = [], facts = {aboard: true, voiceOn: true, lastVoiceId: 'approach', ...base};
  const at = {lat: 48, lon: 8, touchdownFpm: -150};
  return {
    asked, reasons, set: patch => Object.assign(facts, patch), place: patch => Object.assign(at, patch),
    get state() { return state; },
    jump(ms) { now += ms; },
    paused(ms) { now += ms; facts.resumedAt = now; },
    restart() { state = JSON.parse(JSON.stringify(state)); },
    run(sec, sample = {}, once = {}) {
      for (let i = 0; i < sec * 2; i++) {
        now += 500;
        const out = core.observe(JSON.parse(JSON.stringify(state ?? null)), {...facts, ...(i ? {} : once), now, sample: {...at, ...sample}});
        state = out.state;
        if (out.request) asked.push(`${out.request.form}:${out.request.stage}`);
        else if (out.reason && out.reason !== reasons.at(-1)) reasons.push(out.reason);
      }
      return this;
    },
    fly(sec = 40) { return this.run(sec, {onGround: false, gsKts: 90}); },
    land(fpm, sec = 10, once = {}) { at.touchdownFpm = fpm; return this.run(sec, {onGround: true, gsKts: 30}, once); }
  };
}

test('same stages as the free-flight passenger, once per landing', () => {
  for (const [fpm, stage] of [[-199, 'soft'], [-200, 'smooth'], [-349, 'smooth'], [-350, 'firm'], [-500, 'firm'], [-501, 'hard']])
    assert.deepEqual(rig().fly().land(fpm, 60).asked, [`comment:${stage}`]);
});

test('stale, late, missing and implausible touchdown values', () => {
  assert.deepEqual(rig().fly().land(-150, 40).asked, [], 'value of the previous contact');
  const late = rig().fly(); late.run(3, {onGround: true, gsKts: 30}); assert.deepEqual(late.asked, []);
  assert.deepEqual(late.land(-420, 5).asked, ['comment:firm'], 'the value arrives a few packets later');
  assert.deepEqual(rig().fly().land(null, 40).asked, []);
  assert.deepEqual(rig().fly().land(-9000, 40).asked, []);
});

test('bounces are one landing, 30 s of flight make a new one', () => {
  const r = rig().fly().land(-300, 1).fly(6).land(-560, 20);
  assert.deepEqual(r.asked, ['comment:hard'], 'hardest contact of the bounce');
  r.fly(29).land(-120, 20); assert.equal(r.asked.length, 1, 'less than 30 s in the air');
  r.fly(31).land(-120.5, 20); assert.deepEqual(r.asked, ['comment:hard', 'comment:soft'], 'after a circuit');
  assert.deepEqual(rig().fly(20).land(-300, 40).asked, [], 'counter-check: only 20 s flown');
});

test('arrival: one common announcement, with a judgement only when it is known', () => {
  const arrival = {arrival: true};
  assert.deepEqual(rig().fly().land(-420, 40, arrival).asked, ['roll:firm']);
  const unknown = rig().fly(); unknown.land(-150, 7, arrival); assert.deepEqual(unknown.asked, []);
  unknown.land(-150, 40); assert.deepEqual(unknown.asked, ['roll:']);
  unknown.land(-420, 40); assert.deepEqual(unknown.asked, ['roll:'], 'a value after the announcement brings no second one');
  assert.deepEqual(rig({protectedMotion: true}).fly().land(-700, 40, arrival).asked, ['roll:']);
  assert.deepEqual(rig({voiceOn: false}).fly().land(-700, 40, arrival).asked, []);
  assert.deepEqual(rig().fly().land(-300, 1, arrival).fly(40).run(5, {onGround: true, gsKts: 30}).asked, [], 'touch and go drops the parking announcement');
  assert.deepEqual(rig().fly().run(20, {onGround: true, gsKts: 55}, arrival).asked, [], 'not above 40 kt');
});

test('nothing after slew, reload, data gap or without a passenger; a pause is no gap', () => {
  const slew = rig().fly(); slew.run(1, {onGround: false, slewActive: true}); assert.deepEqual(slew.land(-600, 40).asked, []);
  const gap = rig().fly(); gap.jump(9000); assert.deepEqual(gap.land(-600, 40).asked, []);
  const moved = rig().fly(); moved.place({lat: 49}); assert.deepEqual(moved.land(-600, 40).asked, []);
  const pause = rig().fly(); pause.paused(60000); assert.deepEqual(pause.land(-600, 40).asked, ['comment:hard']);
  assert.deepEqual(rig({aboard: false}).fly().land(-600, 40).asked, []);
  assert.deepEqual(rig({aboard: false}).fly().land(-600, 40, {arrival: true}).asked, []);
  assert.deepEqual(rig({protectedMotion: true}).fly().land(-600, 40).asked, []);
  assert.deepEqual(rig({ending: true}).fly().land(-600, 40).asked, []);
});

test('other voices go first: wait while busy, stay silent once something else was said', () => {
  const busy = rig({busy: true}).fly().land(-600, 12); assert.deepEqual(busy.asked, []);
  busy.set({busy: false}); assert.deepEqual(busy.land(-600, 5).asked, ['comment:hard']);
  const long = rig({busy: true}).fly().land(-600, 40); long.set({busy: false}); assert.deepEqual(long.land(-600, 20).asked, []);
  const other = rig().fly(); other.set({lastVoiceId: 'mission'}); assert.deepEqual(other.land(-600, 20).asked, []);
  assert.ok(other.reasons.includes('other_voice'));
  const before = rig().fly(); before.set({lastVoiceId: 'arrival-remark'}); before.fly(1);
  assert.deepEqual(before.land(-600, 20).asked, ['comment:hard'], 'counter-check: said before touchdown');
  assert.deepEqual(rig({offDestinationDue: true}).fly().land(-600, 40).asked, []);
});

test('restart on the rollout repeats nothing', () => {
  const r = rig().fly().land(-600, 5); r.restart(); r.jump(20000);
  assert.deepEqual(r.land(-600, 60).asked, ['comment:hard']);
  const pending = rig().fly().land(-600, 1, {arrival: true}); pending.restart(); pending.jump(20000);
  assert.deepEqual(pending.land(-600, 60).asked, ['roll:'], 'the parking announcement survives, without a judgement');
  assert.equal(pending.state.said, true);
});

test('prompts: fact in words, rules, own state; no raw rate and no judgement without a value', () => {
  const context = {supported: true, mode: 'passenger', baseContext: 'ROLLE.', toneHint: 'TON.', passenger: {role: 'Gast'}, afterLandingHint: 'Zum Empfang rollen.'};
  for (const stage of Object.keys(STAGES)) {
    const text = core.commentPrompt(context, stage);
    assert.ok(text.includes(`Die Landung war ${STAGES[stage].word}.`)); assert.match(text, /keine Vorwürfe/); assert.doesNotMatch(text, /\d|Befinden/);
    assert.ok(core.fallbackText(stage)); assert.match(core.fallbackText(stage, 'dir ist flau'), /geht es noch nicht so gut/);
  }
  assert.match(core.commentPrompt(context, 'soft', 'dir ist flau im Magen'), /dir ist flau im Magen\. Du bist froh.*nicht nach Scherzen/);
  assert.equal(core.commentPrompt(context, ''), null); assert.equal(core.fallbackText(''), '');
  const roll = (landing, motionProtectionEnabled = false) => observeFlightVoice(context, {}, {now: 1, motionProtectionEnabled,
    flightData: {touchdownFpm: -612, vsFpm: -90}, landingRoll: {landing}}).effects[0].prompt;
  const known = roll(core.rollFacts('hard'));
  assert.match(known, /Die Landung war hart\./); assert.match(known, /Zum Empfang rollen/); assert.match(known, /ein Satz zur Landung/);
  assert.doesNotMatch(known, /612|ft\/min|Positiv/);
  for (const text of [roll(core.rollFacts('')), roll(null)]) { assert.match(text, /sag dazu nichts/); assert.doesNotMatch(text, /612|ein Satz zur Landung/); }
  assert.match(roll(core.rollFacts('hard'), true), /Keine Aussage zur Landungsqualität/); assert.doesNotMatch(roll(core.rollFacts('hard'), true), /war hart/);
});

test('sick passengers yes, instructors never', () => {
  const nausea = {stage: 'deutlich', value: 60, episode: 1};
  assert.ok(core.feelingOf({passenger: {}}, nausea, 1));
  assert.equal(core.feelingOf({passenger: {}}, {stage: '', value: 0, episode: 0}, 1), '');
  assert.equal(core.feelingOf({passenger: {roleProfile: 'instructor_calm_precise_v1'}}, nausea, 1), '');
  assert.equal(core.feelingOf({passenger: {taskDomain: 'club_training_basic'}}, nausea, 1), '');
});

// ---- Durch die echte Missionslaufzeit ----
const HOME = {lat: 48, lon: 8}, AWAY = {lat: 48.3, lon: 8.5}, FOREIGN = {lat: 48.6, lon: 9};
const context = (patch = {}) => ({supported: true, missionId: 'm6', mode: 'passenger', audioEnabled: true, baseContext: 'ROLLE.', toneHint: 'TON.',
  passenger: {name: 'Mia', role: 'Gast'}, departure: HOME, hasAptArrivalRuntimePoint: false, afterLandingHint: '', ...patch});
const SCENES = {'scene.prepare': {command: {type: 'mission_scene_spawn', sceneId: 'm6-scene', items: [{kind: 'person_boarder_1', objectTitle: 'Tarmac_Male'}]}},
  'scene.boarding': {command: {type: 'mission_scene_boarding', sceneId: 'm6-scene', path: [{forwardM: 16, rightM: -8}, {forwardM: 4, rightM: 8}]}}};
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
  Object.assign(b.executionEffectPlan.effects, {    'scene.deboarding': {none: true}, 'scene.target': {none: true}, 'voice.farewell': {poiContextRef: true},
    'voice.boarding': {recipe: require('../mission-boarding-voice-core').createRecipe({missionId: 'm6', prompt: 'Bereit.', audioEnabled: false})}});
  return seal(b);
}
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve)); };
async function flight(t, b, options = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'landing-voice-')); t.after(() => fs.rmSync(directory, {recursive: true, force: true}));
  let now = 1e6, manager, runtime, bridge, n = 0;
  const spoken = [], logs = [], commands = [], done = () => ({ok: true, status: 'completed'});
  const open = () => { manager = createMissionAuthorityManager({storageFile: path.join(directory, 'authority.json'), idFactory: () => 'run-m6',
    executionAuthorityEnabled: true, poiExecutionEnabled: true, now: () => now}); };
  const connect = () => {
    runtime = createTrackerMissionExecutionRuntime({authorityManager: manager, enabled: true, now: () => now, log: line => logs.push(line),
      payloadSyncBeforeStart: done, ...(options.settings ? {getAudioSettings: options.settings} : {}),
      playBoardingVoice: request => { spoken.push(request.effect); return done(); }, playFarewellVoice: done});
    bridge = runtime.attachSimulator({getLivePosition: () => ({...HOME, altFt: 500, hdg: 90}), dispatchCommand: command => { commands.push(command);
      return ['mission_scene_manual_pax', 'mission_scene_boarding'].includes(command.type) && options.pendingBoarding ? {ok: true, status: 'pending'} : done(); },
      syncPayloadBeforeStart: done, syncPayloadManifestState: done, cleanupMission: done});
  };
  open();
  const run = manager.acquire({missionId: b.missionId, clientId: 'web', stateHash: 'web', resumeBundle: b}).activeRun;
  const prepared = manager.prepareExecutionAuthority({missionId: b.missionId, runId: run.runId, clientId: 'web', expectedRevision: run.revision,
    expectedStateHash: run.stateHash, expectedExecutionStateHash: execution.replay(b.executionReplay).stateHash});
  assert.equal(prepared.ok, true, JSON.stringify(prepared));
  assert.equal(manager.commitExecutionAuthority({missionId: b.missionId, runId: run.runId, clientId: 'web', expectedRevision: prepared.activeRun.revision,
    expectedExecutionStateHash: prepared.activeRun.executionStateHash, handoffId: prepared.handoff.handoffId}).ok, true);
  connect(); await settle();
  let touchdownFpm = -150;
  const h = {
    spoken, logs, commands, get manager() { return manager; }, get bridge() { return bridge; },
    async intent(intent, payload = {}) {
      const active = manager.getActiveRun();
      const result = await runtime.executeIntent({missionId: active.missionId, runId: active.runId, expectedRevision: active.revision, commandId: `m6-${++n}`, intent, payload});
      assert.equal(result.ok, true, `${intent} ${JSON.stringify(result)}`); await settle();
    },
    async run(sec, sample) { for (let i = 0; i < sec; i++) { now += 1000; runtime.observeTelemetry({observedAt: now, altFt: 500, aglFt: 0, hdg: 90, vsFpm: 0, touchdownFpm, ...sample}); await settle(); } },
    fly: (place, sec = 40) => h.run(sec, {...place, onGround: false, gsKts: 90, altFt: 2500, aglFt: 2000}),
    async land(place, fpm, roll = 6, stop = 4) { touchdownFpm = fpm; await h.run(roll, {...place, onGround: true, gsKts: 30}); await h.run(stop, {...place, onGround: true, gsKts: 0}); },
    async restart() { await runtime.flush(); runtime.detachSimulator(); open(); connect(); await settle(); },
    voices: () => manager.getExecutionSnapshot().state.effects.filter(effect => effect.type === 'voice.flight')
      .map(effect => effect.payload.kind === 'landing_roll' ? `${effect.payload.landing.form}:${effect.payload.landing.stage}` : effect.payload.kind)
  };
  if (options.start !== false) {
    await h.run(1, {...HOME, onGround: true, gsKts: 0});
    for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) await h.intent(intent);
  }
  return h;
}

test('APT: arrival announcement with the honest stage, no second one after a restart', async t => {
  const h = await flight(t, apt(ARRIVAL)); await h.fly(AWAY); await h.land(AWAY, -620);
  assert.deepEqual(h.voices(), ['roll:hard']);
  const {payload} = h.spoken.find(effect => effect.payload.kind === 'landing_roll');
  assert.match(payload.prompt, /Die Landung war hart\./); assert.match(payload.prompt, /Zum Empfang rollen/); assert.doesNotMatch(payload.prompt, /620/);
  assert.equal(payload.fallbackText, STAGES.hard.fixed);
  await h.restart(); await h.land(AWAY, -620, 1, 15);
  assert.deepEqual(h.voices(), ['roll:hard']);
  await h.fly(AWAY, 45); await h.land(AWAY, -120);
  assert.deepEqual(h.voices(), ['roll:hard', 'comment:soft'], 'a further landing gets one sentence, not the parking announcement again');
});

test('APT: a foreign field keeps its own remark, at most one announcement', async t => {
  const h = await flight(t, apt(ARRIVAL)); await h.fly(FOREIGN); await h.land(FOREIGN, -620, 6, 20);
  assert.deepEqual(h.voices(), ['off_destination']);
  await h.fly(FOREIGN); await h.land(FOREIGN, -300);
  assert.deepEqual(h.voices(), ['off_destination', 'comment:smooth'], 'second landing at the same field: no remark due, so the landing counts');
  await h.fly(AWAY); await h.land(AWAY, -400);
  assert.deepEqual(h.voices(), ['off_destination', 'comment:smooth', 'roll:firm']);
});

test('APT: on the field but off the arrival point, the remark does not follow the announcement', async t => {
  const runway = {lat: 48.31, lon: 8.5}; // etwa 0,6 NM
  const h = await flight(t, apt(ARRIVAL)); await h.fly(runway); await h.land(runway, -300, 6, 30);
  assert.deepEqual(h.voices(), ['roll:smooth']);
});

test('APT: an arrival announcement from an older tracker counts, only a comment may follow', async t => {
  const h = await flight(t, apt(ARRIVAL)); await h.fly(AWAY);
  const snapshot = h.manager.getExecutionSnapshot();
  const old = h.manager.applyExecutionEvent({missionId: snapshot.missionId, runId: snapshot.runId, expectedRevision: snapshot.authorityRevision,
    expectedExecutionRevision: snapshot.executionRevision, expectedExecutionStateHash: snapshot.executionStateHash,
    event: {type: 'APT_FLIGHT_VOICE_REQUESTED', eventId: 'old-roll', sequence: snapshot.executionRevision + 1, occurredAt: 1000, payload: {kind: 'landing_roll', label: 'Nach der Landung', prompt: 'Alt.', delayMs: 0}}});
  assert.equal(old.ok, true, JSON.stringify(old));
  await h.run(3, {...AWAY, onGround: false, gsKts: 90, altFt: 2500, aglFt: 2000}); await h.land(AWAY, -400);
  assert.equal(h.manager.getExecutionSnapshot().state.effects.filter(effect => effect.payload.landing?.form === 'roll').length, 0);
});

test('no voice, slew protection, unloaded passenger: silence or no judgement', async t => {
  const muted = await flight(t, apt(ARRIVAL), {settings: () => ({enabled: true, paxEnabled: false})}); await muted.fly(AWAY); await muted.land(AWAY, -620, 6, 12);
  assert.deepEqual(muted.voices(), []);
  const slew = await flight(t, apt({...ARRIVAL, motionProtectionEnabled: true})); await slew.fly(AWAY); await slew.land(AWAY, -620);
  assert.deepEqual(slew.voices(), ['roll:']); assert.equal(slew.spoken.find(effect => effect.payload.kind === 'landing_roll').payload.fallbackText, '');
  const empty = apt(ARRIVAL); empty.executionEffectPlan.effects['voice.approach'].context.passenger = null;
  const nobody = await flight(t, seal(empty)); await nobody.fly(AWAY); await nobody.land(AWAY, -620, 6, 12);
  assert.deepEqual(nobody.voices(), []);
});

test('POI: one sentence per landing, at home, elsewhere and on a touch and go', async t => {
  const h = await flight(t, poiBundle()); await h.fly(HOME); await h.land(HOME, -400);
  assert.deepEqual(h.voices(), ['comment:firm']);
  const away = await flight(t, poiBundle()); await away.fly(FOREIGN); await away.land(FOREIGN, -620, 5, 0);
  assert.deepEqual(away.voices(), ['comment:hard'], 'while still rolling');
  await away.land(FOREIGN, -620, 1, 20); assert.deepEqual(away.voices(), ['comment:hard']);
});

test('bush pickup: silent before the pickup, one sentence with the picked-up passenger', async t => {
  const b = require('./tracker-mission-bush-return-fixture.js').bundle('bush_pickup_strip');
  Object.assign(b.executionEffectPlan.effects['voice.approach'].context, context({missionId: b.missionId}));
  const h = await flight(t, seal(b), {start: false, pendingBoarding: true}); await h.run(1, {...HOME, onGround: true, gsKts: 0});
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) await h.intent(intent);
  await h.fly(AWAY); await h.land(AWAY, -620, 6, 6);
  assert.deepEqual(h.voices(), []);
  await h.intent('request_pax_interaction', {action: 'load', itemId: 'pickup-person'});
  const command = h.commands.findLast(entry => entry.type === 'mission_scene_boarding');
  h.bridge.handleAck({type: 'mission_scene_boarding_ack', commandId: command.commandId, status: 'ok'}); await settle();
  await h.intent('set_manifest_item', {itemId: 'pickup-cargo', action: 'load'}); await h.intent('sign_manifest'); await h.intent('confirm_pickup');
  await h.fly(HOME); await h.land(HOME, -180);
  assert.deepEqual(h.voices().filter(kind => /:/.test(kind)), ['comment:soft']);
});

test('AI without an answer speaks the fixed sentence, English missions translate it', async () => {
  const spoken = [];
  for (const [language, answer] of [['de', ''], ['en', 'That was a hard landing.']]) {
    const service = createTrackerVoiceService({provider: 'gemini', apiKey: 'x', audioCueDirectory: false, log: () => {}, fetchRemote: async (url, request) => {
      const body = String(request.body);
      if (/Translate this spoken/.test(body)) return {ok: true, status: 200, json: async () => ({candidates: [{content: {parts: [{text: answer}]}, finishReason: 'STOP'}]})};
      return {ok: false, status: 400, json: async () => ({}), text: async () => ''};
    }});
    service.request({effectId: language, kind: 'landing_roll', language, prompt: 'Sag etwas.', fallbackText: core.fallbackText('hard'), synthesizeAudio: false, speaker: {name: 'Mia'}});
    spoken.push((await service.wait(language)).text);
  }
  assert.deepEqual(spoken, [STAGES.hard.fixed, 'That was a hard landing.']);
});
