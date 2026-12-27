'use strict';
// Folge zu Paket M6 (Umbauplan §26.14): Verabschiedung nach derselben Landungsstufe, Landungssatz im Flugplatz-Training.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const core = require('./tracker-mission-landing-voice-core.js');
const farewellCore = require('../mission-farewell-voice-core.js');
const poiVoice = require('../mission-poi-voice-core.js');
const {createTrackerMissionFarewellVoice} = require('./tracker-mission-farewell-voice.js');
const {createTrackerMissionBoardingVoice} = require('./tracker-mission-boarding-voice.js');
const {createTrackerVoiceService, pcmToWav} = require('./tracker-voice-service.js');
const {HOME, AWAY, FOREIGN, ARRIVAL, context, seal, apt, poiBundle, flight} = require('./tracker-mission-landing-fixture.js');

const SAID = /Dazu hast du schon etwas gesagt/, OPEN = /Wenn du sie erwähnst/, NEUTRAL = /Bewerte die Landung nicht\./;

// ---- Der Stand für die Verabschiedung, Regel allein ----
function rig(base = {}) {
  let state, now = 1e6;
  const facts = {aboard: true, voiceOn: true, lastVoiceId: '', ...base}, at = {lat: 48, lon: 8, touchdownFpm: -110}, asked = [];
  return {asked, facts, at, get state() { return state; }, hint: () => core.farewellHint(state), jump(ms) { now += ms; },
    restart(ms = 20000) { state = JSON.parse(JSON.stringify(state)); now += ms; },
    run(sec, sample) { for (let i = 0; i < sec * 2; i++) { now += 500; const out = core.observe(structuredClone(state), {...facts, now, sample: {...at, ...sample}}); state = out.state; if (out.request) asked.push(out.request.stage); } return this; },
    fly(sec = 40) { return this.run(sec, {onGround: false, gsKts: 90}); },
    land(fpm, sec = 10, gsKts = 30) { at.touchdownFpm = fpm; return this.run(sec, {onGround: true, gsKts}); }};
}

test('stage: a bounce counts until the comment, afterwards the farewell keeps the stage already spoken', () => {
  const before = rig().fly().land(-300, 1).fly(5).land(-560, 10);
  assert.deepEqual(before.asked, ['hard']); assert.match(before.hint(), /war hart\. Dazu hast du schon/);
  const after = rig().fly().land(-300, 5).fly(5).land(-560, 10);
  assert.deepEqual(after.asked, ['smooth']); assert.match(after.hint(), /war ordentlich, nichts Besonderes\. Dazu hast du schon/);
  const mute = rig({voiceOn: false}).fly().land(-300, 5).fly(5).land(-560, 10);
  assert.match(mute.hint(), /war hart\. Wenn du sie erwähnst/, 'counter-check: nothing was said, the harder contact counts');
});

test('no judgement without a safe value, under slew protection, after a slew or for another contact', () => {
  assert.equal(rig().hint(), ''); assert.equal(core.farewellHint(undefined), ''); assert.equal(core.farewellHint({said: true}), '', 'state of an older tracker');
  assert.equal(rig().fly().land(-110, 20).hint(), '', 'value of the previous contact');
  assert.equal(rig().fly().land(null, 20).hint(), '');
  assert.equal(rig({protectedMotion: true}).fly().land(-600, 20).hint(), '');
  const slew = rig().fly().land(-600, 10); assert.notEqual(slew.hint(), ''); slew.run(1, {onGround: true, gsKts: 0, slewActive: true}); assert.equal(slew.hint(), '');
  const moved = rig().fly().land(-600, 10); moved.at.lat = 49; assert.equal(moved.run(1, {onGround: true, gsKts: 0}).hint(), '');
  const hop = rig().fly().land(-600, 5).land(-600, 5, 5); assert.notEqual(hop.hint(), ''); hop.fly(10).land(-100, 10); assert.equal(hop.hint(), '', 'short hop after the rollout');
  const again = rig().fly().land(-600, 10).fly(31); assert.equal(again.hint(), '', 'airborne again'); assert.match(again.land(-100, 10).hint(), /sehr weich/);
});

test('late value and tracker restart', () => {
  const late = rig().fly().land(-110, 3); assert.equal(late.hint(), ''); assert.equal(core.settled(late.state), false);
  late.land(-420, 1); assert.match(late.hint(), /etwas unsanft/); assert.equal(core.settled(late.state), true);
  const r = rig().fly().land(-600, 10); r.restart(); assert.match(r.land(-600, 10, 0).hint(), /war hart\. Dazu/);
  const changed = rig().fly().land(-600, 10); changed.restart(); assert.equal(changed.land(-108, 10, 0).hint(), '', 'flown while the tracker was off');
  const never = rig().fly().land(-110, 3).land(-110, 4, 10); assert.equal(core.settled(never.state), true, 'rolled out without a value: nothing left to wait for');
});

// ---- Durch die echte Missionslaufzeit bis zur Tür ----
const promptOf = request => { // die echte Verabschiedung aus dem, was die Laufzeit übergibt
  let prompt = '';
  createTrackerMissionFarewellVoice({authorityManager: {getActiveRun: () => ({...request.run, executionAuthority: 'tracker'}), getExecutionSnapshot: () => ({state: {}})},
    voiceService: {publicState: () => ({configured: true}), request: value => { prompt = value.prompt || value.text; return {status: 'ready'}; }}}).prepare(request);
  return prompt;
};
const withRun = b => ({onFarewell: request => { request.run = {missionId: b.missionId, runId: request.runId, resumeBundle: b, executionRecipe: b.adapter === 'poi' ? 'poi' : 'apt'}; return {ok: true, status: 'completed'}; }});
const aptFull = patch => {
  const b = apt({...ARRIVAL, ...patch});
  b.executionEffectPlan.effects['voice.farewell'] = {context: farewellCore.createContext({supported: true, mode: 'passenger', key: 'farewell', missionAudioKey: 'farewell:m', missionId: 'm6', baseContext: 'ROLLE.', passenger: {name: 'Mia', role: 'Gast'},
    speaker: {name: 'Mia'}, audioEnabled: true, ...patch})};
  return seal(b);
};

for (const [name, make, patch, fpm, expected] of [
  ['APT after the arrival announcement', aptFull, {}, -620, /war hart\. Dazu hast du schon/],
  ['APT without a safe value', aptFull, {}, -110, NEUTRAL],
  ['APT with slew protection', aptFull, {motionProtectionEnabled: true}, -620, NEUTRAL],
  ['POI after the comment', poiBundle, {}, -420, /war etwas unsanft\. Dazu hast du schon/]
]) test(`farewell at the door: ${name}`, async t => {
  const b = make(patch), h = await flight(t, b, withRun(b)); await h.fly(AWAY); await h.land(AWAY, fpm, 6, 8); await h.end();
  assert.equal(h.farewells.length, 1);
  const prompt = promptOf(h.farewells[0]);
  assert.match(prompt, expected); assert.doesNotMatch(prompt, /Landung mit|Kompliment|\b(620|420|110) ft/);
  assert.equal(h.farewells[0].farewellDynamicContext.record.touchdownVsFpm, fpm, 'logbook and evaluation keep the raw value');
});

test('muted passenger voice: nothing was said, so the farewell may mention the landing', async t => {
  const h = await flight(t, aptFull(), {settings: () => ({enabled: true, paxEnabled: false})}); await h.fly(AWAY); await h.land(AWAY, -620, 6, 8); await h.end();
  assert.equal(h.spoken.filter(effect => effect.payload.kind === 'landing_roll').length, 0); assert.match(h.hint(), OPEN);
});

test('restart at the stand keeps the stage up to the farewell', async t => {
  const h = await flight(t, aptFull()); await h.fly(AWAY); await h.land(AWAY, -620, 6, 6); await h.restart();
  await h.run(3, {...AWAY, onGround: true, gsKts: 0}); await h.end();
  assert.match(h.hint(), /war hart\. Dazu/);
});

test('preparation: starts with the stage, at most two seconds after a short landing, before the comment is through', async t => {
  const h = await flight(t, aptFull()); await h.fly(AWAY); const touchdown = h.now + 1000;
  await h.land(AWAY, -300, 3, 0);
  assert.equal(h.prepares.length, 1); assert.ok(h.prepares[0].at - touchdown <= 2000); assert.match(h.prepareHints()[0], SAID);
  await h.land(AWAY, -300, 0, 40); assert.equal(h.prepares.length, 1);
});

test('preparation: late value waits, no value ends the wait at rollout, at the latest after 30 s', async t => {
  const late = await flight(t, aptFull()); await late.fly(AWAY); await late.land(AWAY, -110, 4, 0); assert.equal(late.prepares.length, 0);
  await late.land(AWAY, -420, 1, 0); assert.match(late.prepareHints().join(), /etwas unsanft/);
  const none = await flight(t, aptFull()); await none.fly(AWAY); await none.land(AWAY, -110, 1, 5); assert.deepEqual(none.prepareHints(), ['']);
  const rolling = await flight(t, aptFull()); await rolling.fly(AWAY); const touchdown = rolling.now + 1000;
  await rolling.run(40, {...AWAY, onGround: true, gsKts: 55}); assert.deepEqual(rolling.prepares.map(entry => entry.at - touchdown), [30000]);
});

test('preparation: closing at once does not wait, a further landing is prepared again, a go-around is not', async t => {
  const quick = await flight(t, aptFull()); await quick.fly(AWAY); await quick.land(AWAY, -110, 0, 2); assert.equal(quick.prepares.length, 0);
  await quick.intent('sign_manifest'); await quick.intent('confirm_unload'); await quick.run(1, {...AWAY, onGround: true, gsKts: 0, observedAt: quick.now + 200});
  assert.equal(quick.prepares.length, 1, 'the preparation starts while the door opens');
  const more = await flight(t, aptFull()); await more.fly(AWAY); await more.land(AWAY, -620); await more.fly(AWAY); await more.land(AWAY, -100);
  assert.deepEqual(more.prepareHints().map(hint => /hart|sehr weich/.exec(hint)?.[0]), ['hart', 'sehr weich']);
  const around = await flight(t, aptFull()); await around.fly(AWAY); await around.run(2, {...AWAY, onGround: true, gsKts: 60}); await around.fly(AWAY, 60);
  assert.equal(around.prepares.length, 0);
});

test('mission without landing tracking prepares at touchdown as before and stays neutral', async t => {
  const b = aptFull(); delete b.executionEffectPlan.effects['voice.approach'];
  const h = await flight(t, seal(b), withRun(b)); await h.fly(AWAY); const touchdown = h.now + 1000; await h.land(AWAY, -620);
  assert.equal(h.prepares[0].at, touchdown); assert.deepEqual(h.voices(), []); await h.end(); assert.match(promptOf(h.farewells[0]), NEUTRAL);
});

test('bush pickup: the farewell knows the landing with the picked-up passenger, not the one before', async t => {
  const b = require('./tracker-mission-bush-return-fixture.js').bundle('bush_pickup_strip');
  Object.assign(b.executionEffectPlan.effects['voice.approach'].context, context({missionId: b.missionId}));
  const h = await flight(t, seal(b), {start: false, pendingBoarding: true}); await h.run(1, {...HOME, onGround: true, gsKts: 0});
  for (const intent of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission']) await h.intent(intent);
  await h.fly(AWAY); await h.land(AWAY, -620, 6, 6); await h.intent('request_pax_interaction', {action: 'load', itemId: 'pickup-person'});
  h.bridge.handleAck({type: 'mission_scene_boarding_ack', commandId: h.commands.findLast(entry => entry.type === 'mission_scene_boarding').commandId, status: 'ok'}); await settle();
  await h.intent('set_manifest_item', {itemId: 'pickup-cargo', action: 'load'}); await h.intent('sign_manifest'); await h.intent('confirm_pickup');
  await h.fly(HOME); await h.land(HOME, -105);
  assert.match(h.prepareHints().at(-1), /sehr weich\. Dazu/);
});

// ---- Je Missionsart derselbe Baustein ----
const landing = {stage: 'firm', said: false, value: -420}, flightRecord = {durationSec: 1800, distanceNm: 40, maxAltFt: 3000, maxBankDeg: 20, maxGForce: 1.2, touchdownVsFpm: -900};
test('every farewell path: stage only from the hint, never from the raw rate', () => {
  const hint = core.farewellHint({last: landing}), standard = domain => (record, patch = {}) => farewellCore.createRecipeFromContext(farewellCore.createContext({supported: true, mode: 'passenger', key: 'farewell', missionAudioKey: 'farewell:m',
    missionId: 'm', taskDomain: domain, baseContext: 'ROLLE.', passenger: {name: 'Mia', role: 'Gast', taskDomain: domain}, speaker: {name: 'Mia'}, ...patch}), {record}).prompt;
  const poi = domain => (record, patch = {}) => poiVoice.renderFarewell({schema: poiVoice.CONTEXT_SCHEMA, version: 1, missionId: 'm', taskDomain: domain, strict: true, audioEnabled: true,
    baseContext: 'ROLLE.', toneHint: '', passenger: {name: 'Mia', role: 'Gast', taskDomain: domain}, speaker: {name: 'Mia'}, briefingWeather: {}, missionAudioKey: 'k', flight: {}, ...patch}, {record}).prompt;
  const paths = {...Object.fromEntries(['', 'charter', 'club_utility', 'sightseeing_tour', 'private_return', 'bush_charter', 'inspection_infra'].map(domain => [`standard:${domain}`, standard(domain)])),
    ...Object.fromEntries(poiVoice.DOMAINS.map(domain => [`poi:${domain}`, poi(domain)]))};
  for (const [name, render] of Object.entries(paths)) {
    const known = render({...flightRecord, landingHint: hint});
    assert.ok(known.includes(hint), name); assert.doesNotMatch(known, NEUTRAL, name); assert.doesNotMatch(known, /900 ft|holprig|Kompliment!/, name);
    for (const neutral of [render(flightRecord), render({...flightRecord, landingHint: hint}, {motionProtectionEnabled: true}), render({...flightRecord, simulated: true, landingHint: hint})]) {
      assert.match(neutral, NEUTRAL, name); assert.doesNotMatch(neutral, /Die Landung war|holprig|900 ft/, name);
    }
  }
});

test('failed mission: the fixed text says nothing about the landing', () => {
  const recipe = farewellCore.createRecipeFromContext(farewellCore.createContext({supported: true, mode: 'passenger', key: 'farewell', missionAudioKey: 'farewell:m', missionId: 'm', baseContext: 'ROLLE.', passenger: {name: 'Mia', role: 'Gast'}, speaker: {}}),
    {missionFailed: true, cargoOutcome: {status: 'failed', failed: true, notDeliveredRequired: ['Koffer']}, record: {...flightRecord, landingHint: core.farewellHint({last: landing})}});
  assert.ok(recipe.text); assert.doesNotMatch(recipe.text, /Landung war|unsanft/);
});

// ---- Vorbereiten, erneuern, einmal sprechen: mit dem echten Sprachdienst ----
const settle = async () => { for (let i = 0; i < 40; i++) await new Promise(resolve => setImmediate(resolve)); };
function voiceRig(t, {stream = false} = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'landing-farewell-')); t.after(() => fs.rmSync(directory, {recursive: true, force: true}));
  const plan = {effects: {'voice.farewell': {context: farewellCore.createContext({supported: true, mode: 'passenger', key: 'farewell', missionAudioKey: 'farewell:m', missionId: 'm', baseContext: 'ROLLE.', passenger: {name: 'Mia', role: 'Gast'}, speaker: {name: 'Mia', gender: 'female'}, audioEnabled: true, farewellCueId: 'none'})}}};
  const h = {clock: Date.now(), prompts: [], heard: [], logs: []}, run = {missionId: 'm', runId: 'r', executionAuthority: 'tracker', executionRecipe: 'apt', resumeBundle: {executionEffectPlan: plan}};
  const json = data => ({ok: true, status: 200, json: async () => data});
  const wav = tag => pcmToWav(Buffer.alloc(4800, tag), 24000);
  h.start = () => {
    h.service = createTrackerVoiceService({provider: 'gemini', apiKey: 'k', audioCueDirectory: false, storageFile: path.join(directory, 'voice.json'), now: () => h.clock, log: line => h.logs.push(line), isMissionPlaybackAllowed: () => true,
      ...(stream ? {streamSpeech: () => ({voiceName: 'v', first: Promise.resolve({body: wav(1), rest: Promise.resolve({body: wav(2), rest: Promise.resolve(null)})}), ended: Promise.resolve({ok: true, error: ''})})} : {}),
      fetchRemote: async (_url, init) => {
        const body = JSON.parse(init.body);
        if (body.generationConfig?.responseModalities) return json({candidates: [{content: {parts: [{inlineData: {mimeType: 'audio/L16;rate=24000', data: Buffer.alloc(4800, 9).toString('base64')}}]}, finishReason: 'STOP'}]});
        h.prompts.push(JSON.stringify(body)); return json({candidates: [{content: {parts: [{text: `Danke Nummer ${h.prompts.length}.`}]}, finishReason: 'STOP'}]});
      }});
    h.voice = createTrackerMissionFarewellVoice({voiceService: h.service, getAudioPlaybackCandidates: () => 1, log: line => h.logs.push(line), authorityManager: {getActiveRun: () => run, getExecutionSnapshot: () => ({state: {}})}});
  };
  const request = (state, windKts = 5) => ({missionId: 'm', runId: 'r', farewellDynamicContext: {record: {...flightRecord, landingHint: core.farewellHint(state), landingStage: state?.last?.stage || ''}, liveWeather: {windKts, windDeg: 200, visKm: 20}}});
  h.prepare = async (...args) => { const out = h.voice.prepare(request(...args)); await settle(); return out; };
  h.open = (...args) => h.voice.dispatch({...request(...args), commandId: 'door', effect: {effectId: 'door', type: 'voice.farewell', payload: {}}});
  h.play = async () => { for (let i = 0; i < 10; i++) { await settle(); const next = h.service.getNextPlayback('pc'); if (!next) return h.heard; h.service.claimPlayback({effectId: next.effectId, clientId: 'pc'}); h.service.releasePlayback({effectId: next.effectId, clientId: 'pc', completed: true}); h.heard.push(next.effectId); } return h.heard; };
  h.restart = async () => { await h.service.flushPersistence(); h.start(); };
  h.start(); return h;
}
const state = (stage, said, more = {}) => ({last: {stage, said, value: -1}, ...more});
const PREPARED = 'prewarm:r:farewell';

for (const stream of [false, true]) {
  test(`prepared farewell is used at once, also when the pending comment was dropped${stream ? ' (streamed)' : ''}`, async t => {
    for (const [prepared, door] of [[state('hard', false, {waiting: true}), state('hard', true)], [state('hard', false, {waiting: true}), state('hard', false)], [state('hard', false), state('hard', false)]]) {
      const h = voiceRig(t, {stream}); await h.prepare(prepared); const result = h.open(door, 12);
      assert.deepEqual((await h.play()).filter(id => !id.startsWith('pax-part:')), [PREPARED]); assert.equal((await result).voiceStatus, 'completed'); assert.equal(h.prompts.length, 1);
    }
  });
  test(`stale preparation is replaced, spoken once and never lost, also 30 minutes later${stream ? ' (streamed)' : ''}`, async t => {
    for (const [prepared, door] of [[state('smooth', false), state('hard', true)], [undefined, state('firm', true)], [state('hard', true), undefined], [state('hard', false), state('hard', true)]]) {
      const h = voiceRig(t, {stream}); await h.prepare(prepared);
      for (let i = 0; i < 30; i++) { h.clock += 60000; assert.equal(h.service.getNextPlayback('pc'), null, 'nothing before the door'); }
      const result = h.open(door); assert.deepEqual((await h.play()).filter(id => !id.startsWith('pax-part:')), ['door']);
      if (stream) assert.equal(h.heard.length, 2, 'every part is heard');
      assert.equal((await result).voiceStatus, 'completed'); assert.equal(h.prompts.length, 2); assert.equal(h.service.get(PREPARED), null);
      h.clock += 60000; assert.equal((await h.play()).length, stream ? 2 : 1, 'no second farewell');
    }
  });
  test(`restart after the replacement was spoken: not a second time${stream ? ' (streamed)' : ''}`, async t => {
    const h = voiceRig(t, {stream}); await h.prepare(state('smooth', false)); const first = h.open(state('hard', true)); await h.play(); await first;
    const count = h.heard.length; await h.restart(); const again = h.open(state('hard', true), 14); await h.play();
    assert.equal(h.heard.length, count); assert.equal((await again).ok, true);
  });
}

test('another landing after the preparation renews it in advance, weather alone does not', async t => {
  const h = voiceRig(t); await h.prepare(state('hard', true)); await h.prepare(state('hard', true), 15); assert.equal(h.prompts.length, 1);
  await h.prepare(state('soft', true)); assert.equal(h.prompts.length, 2);
  const result = h.open(state('soft', true)); assert.deepEqual(await h.play(), [PREPARED]); await result;
  assert.equal(h.prompts.length, 2, 'nothing to wait for at the door'); assert.match(h.prompts[1], /sehr weich/); assert.match(h.service.get(PREPARED).text, /2/);
});

test('door opened before any preparation: the farewell is generated once', async t => {
  const h = voiceRig(t), result = h.open(state('firm', true)); await settle(); await h.play(); await result;
  assert.equal(h.heard.length, 1); assert.equal(h.prompts.length, 1);
});

// ---- Flugplatz-Training durch die echte Laufzeit und den echten Sprecher ----
const trainingBundle = (patch = {}) => {
  const b = require('./tracker-mission-apt-training-fixture.js').bundle();
  delete b.executionEffectPlan.effects['voice.approach']; // so baut sie die App: kein Flugkontext
  Object.assign(b.executionTrainingRecipe.voiceContext, {audioEnabled: true, trainingSpeaker: {name: 'Lehrkraft'}}, patch);
  return seal(b);
};
async function trainingFlight(t, b = trainingBundle(), options = {}) {
  const requests = [];
  const h = await flight(t, b, {start: false, onVoice: (request, manager) => createTrackerMissionBoardingVoice({authorityManager: manager, voiceService: {publicState: () => ({configured: true}), get: () => null,
    request: value => { requests.push(value); return {status: 'ready'}; }, wait: async () => ({status: 'ready', text: 'x', audioAvailable: false}), activatePlayback() {}, cancel() {}}}).dispatch(request), ...options});
  await h.run(1, {...HOME, onGround: true, gsKts: 0});
  for (const [intent, payload] of [['prepare_mission'], ['start_boarding'], ['set_manifest_item', {itemId: 'camera', action: 'load'}], ['sign_manifest'], ['confirm_load'], ['start_mission']]) await h.intent(intent, payload);
  requests.length = 0;
  return Object.assign(h, {requests});
}

test('APT training: one factual sentence after the rollout, spoken by the training voice', async t => {
  const h = await trainingFlight(t); await h.fly(FOREIGN); await h.land(FOREIGN, -420, 6, 4); assert.deepEqual(h.voices(), []);
  await h.land(FOREIGN, -420, 0, 6); assert.deepEqual(h.voices(), ['comment:firm']);
  const spoken = h.requests.filter(value => value.kind === 'landing_roll'); assert.equal(spoken.length, 1);
  assert.match(spoken[0].prompt, /etwas unsanft.*\n.*sachlich wie im Unterricht/); assert.doesNotMatch(spoken[0].prompt, /\d/);
  assert.equal(spoken[0].fallbackText, 'Die Landung war etwas unsanft.'); assert.equal(spoken[0].speaker.name, 'Lehrkraft');
});

test('APT training: nothing else is unlocked, counter-check with a flight context', async t => {
  const provoke = async h => {
    await h.fly(HOME, 40);
    // Mehrere wilde Manöver: Ein einzelnes macht seit 27.12.2026 niemandem mehr übel.
    for (let i = 0; i < 4; i++) { await h.run(5, {...HOME, onGround: false, gsKts: 90, aglFt: 2000, bankDeg: 65, gForce: 2.4, windKts: 40, visKm: 1, precipState: 4, turbulencePct: 90}); await h.run(2, {...HOME, onGround: false, gsKts: 90, aglFt: 2000, bankDeg: 0, gForce: 1}); }
    for (const nm of [12, 6, 3, 1]) await h.run(5, {lat: 48.6 - nm / 60, lon: 9, onGround: false, gsKts: 90, aglFt: 1500});
    await h.fly(AWAY, 40); await h.land(AWAY, -420, 6, 25);
  };
  // Boarding, Übungen und der Ladungston gehören schon heute dazu.
  const kinds = h => h.manager.getExecutionSnapshot().state.effects.filter(effect => effect.type.startsWith('voice.') && !['voice.boarding', 'voice.poi', 'voice.cargo'].includes(effect.type)).map(effect => effect.payload.kind || effect.type);
  const h = await trainingFlight(t); await provoke(h); assert.deepEqual(kinds(h), ['landing_roll']);
  const opened = trainingBundle(); opened.executionEffectPlan.effects['voice.approach'] = {context: context({missionId: opened.missionId})};
  const other = await trainingFlight(t, seal(opened)); await provoke(other); assert.ok(kinds(other).some(kind => kind !== 'landing_roll'), 'the same flight would trigger more');
});

test('APT training: touch and go and taxiing back stay silent until the full stop', async t => {
  const h = await trainingFlight(t); await h.fly(FOREIGN);
  for (let i = 0; i < 3; i++) { await h.run(0, {}); await h.land(FOREIGN, -300 - i, 4, 0); await h.fly(FOREIGN, 45); }
  assert.deepEqual(h.voices(), []); await h.land(FOREIGN, -115, 6, 8); assert.deepEqual(h.voices(), ['comment:soft']);
  const poi = await flight(t, poiBundle()); await poi.fly(FOREIGN); await poi.land(FOREIGN, -300, 4, 0); assert.deepEqual(poi.voices(), ['comment:smooth'], 'counter-check: other missions speak while rolling');
});

test('APT training: an exercise announcement has precedence', async t => {
  const h = await trainingFlight(t); await h.fly(FOREIGN); await h.land(FOREIGN, -420, 3, 0);
  await h.intent('training_repeat_instruction'); await h.land(FOREIGN, -420, 0, 20);
  assert.deepEqual(h.voices(), []); assert.ok(h.logs.some(line => /MISSION_LANDING_VOICE reason=other_voice/.test(line)));
});

test('APT training: slew protection, muted voice, old mission without the new field, restart', async t => {
  const slew = await trainingFlight(t, trainingBundle({landingProtectionEnabled: true})); await slew.fly(FOREIGN); await slew.land(FOREIGN, -620, 6, 12); assert.deepEqual(slew.voices(), []); assert.deepEqual(slew.prepareHints(), ['']);
  const muted = await trainingFlight(t, trainingBundle(), {settings: () => ({enabled: false, paxEnabled: true})}); await muted.fly(FOREIGN); await muted.land(FOREIGN, -620, 6, 12); assert.deepEqual(muted.voices(), []);
  const h = await trainingFlight(t); await h.fly(FOREIGN); await h.land(FOREIGN, -620, 6, 8); await h.restart(); await h.land(FOREIGN, -620, 0, 20); assert.deepEqual(h.voices(), ['comment:hard']);
  // Der Lehrer fasst die Landung in der Nachbesprechung zusammen, auch wenn er schon etwas dazu gesagt hat.
  assert.match(h.prepareHints()[0], /^Die Landung war hart\. AUFGABE: .*Nachbesprechung/);
});

test('POI training: same calm and factual sentence, touch and go silent', async t => {
  const b = require('./tracker-mission-training-fixture.js').bundle();
  b.executionEffectPlan.effects['voice.approach'].context = {...b.executionPoiRecipe.voiceContext, ...context({missionId: b.missionId}), passenger: b.executionPoiRecipe.voiceContext.passenger};
  const h = await trainingFlight(t, seal(b)); await h.fly(HOME); await h.land(HOME, -300, 4, 0); await h.fly(HOME, 45); assert.deepEqual(h.voices(), []);
  await h.land(HOME, -420, 6, 8); assert.deepEqual(h.voices(), ['comment:firm']);
  assert.match(h.requests.find(value => value.kind === 'landing_roll').prompt, /sachlich wie im Unterricht/);
});

test('ordinary missions without a flight context (cargo, SAR helicopter) stay silent', async t => {
  const b = apt(ARRIVAL); delete b.executionEffectPlan.effects['voice.approach'];
  const h = await flight(t, seal(b)); await h.fly(AWAY); await h.land(AWAY, -620, 6, 12); assert.deepEqual(h.voices(), []); assert.equal(h.manager.getActiveRun() !== null, true);
});
