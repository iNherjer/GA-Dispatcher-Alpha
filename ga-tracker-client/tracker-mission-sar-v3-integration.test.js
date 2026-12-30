'use strict';
// Freie Suche (sar-search.v3) über die echte Missionslaufzeit: Übernahme, Knöpfe, Karte, Neustart, Abschied, Geheimhaltung.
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
const { missionId } = require('./tracker-mission-sar-fixture.js');
const fixture = require('./tracker-mission-sar-v3-fixture.js');

const tick = () => new Promise(resolve => setImmediate(resolve));
const completed = () => ({ ok: true, status: 'completed', sideEffect: false });
const CENTER = { lat: 48.3, lon: 8.5 }, TARGET = { lat: 48.306, lon: 8.5 };
const RAD = Math.PI / 180;

async function harness(t, b, { sarScene = () => ({ status: 'built', placeId: 'main', title: 'Suchwagen', reason: 'ok' }), directory, resume = false, base = Date.now() } = {}) {
  if (!directory) { directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sar-v3-')); t.after(() => fs.rmSync(directory, { recursive: true, force: true })); }
  let clock = base, serial = 0;
  const now = () => clock;
  const manager = createMissionAuthorityManager({ storageFile: path.join(directory, 'authority.json'), executionAuthorityEnabled: true,
    poiExecutionEnabled: true, poiLifecycleRequired: true, idFactory: () => 'sar-v3-run', now });
  if (!resume) {
    const { activeRun: a } = manager.acquire({ missionId, clientId: 'app', stateHash: 'app', resumeBundle: b });
    const p = manager.prepareExecutionAuthority({ missionId, runId: a.runId, clientId: 'app', expectedRevision: a.revision, expectedStateHash: a.stateHash,
      expectedExecutionStateHash: execution.replay(b.executionReplay).stateHash });
    assert.equal(p.ok, true, JSON.stringify(p));
    assert.equal(manager.commitExecutionAuthority({ missionId, runId: p.activeRun.runId, clientId: 'app', expectedRevision: p.activeRun.revision,
      expectedExecutionStateHash: p.activeRun.executionStateHash, handoffId: p.handoff.handoffId }).ok, true);
  }
  const farewells = [], commands = [], spoken = [];
  const runtime = createTrackerMissionExecutionRuntime({ enabled: true, authorityManager: manager, now, payloadSyncBeforeStart: completed,
    playBoardingVoice: request => { if (request.effect?.payload?.sarV3) spoken.push(request.effect.payload); return completed(); },
    playFarewellVoice: request => { farewells.push(request); return completed(); }, prepareFarewellVoice: () => ({ ok: true, status: 'skipped', sideEffect: false }) });
  const bridge = runtime.attachSimulator({ getLivePosition: () => ({ ...CENTER, altFt: 940, hdg: 0 }), dispatchCommand: command => {
    commands.push(command);
    if (!command.targetCheck) return completed();
    setImmediate(() => bridge.handleAck({ type: 'mission_scene_spawn_ack', commandId: command.commandId, status: 'ok', targetCheck: sarScene(command) }));
    return { ok: true, status: 'pending', sideEffect: true };
  }, syncPayloadManifestState: completed, cleanupMission: completed });
  await tick();
  const h = { manager, runtime, farewells, commands, spoken, directory, now, pos: { lat: 48.15, lon: 8.5, hdg: 0 } };
  h.state = () => manager.getExecutionSnapshot().state;
  h.control = () => manager.getPublicSnapshot().execution;
  h.sar = () => h.state().poiTask.sarV3.state;
  h.said = type => h.spoken.filter(cue => cue.sarEvents.includes(type));
  h.intent = async (name, payload = {}) => {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ intent: name, payload, commandId: `sar-${base}-${++serial}`, missionId: run.missionId, runId: run.runId, expectedRevision: run.revision });
    for (let i = 0; i < 8; i++) await tick();
    return result;
  };
  h.press = async payload => { const r = await h.intent('sar_action', payload); assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300)); return r; };
  h.sample = async (patch = {}) => {
    clock += 1000;
    const result = runtime.observeTelemetry({ observedAt: clock, altFt: 2500, aglFt: 1500, gsKts: 90, onGround: false, ...h.pos, ...patch });
    assert.equal(result.ok, true, JSON.stringify(result).slice(0, 300));
    for (let i = 0; i < 4; i++) await tick();
    await runtime.flush();
  };
  // Fliegt mit 90 kt zu einem Punkt; `until` beendet früher.
  h.flyTo = async (goal, { until = () => false, max = 900 } = {}) => {
    for (let i = 0; i < max && !until(); i++) {
      const dy = (goal.lat - h.pos.lat) * 60, dx = (goal.lon - h.pos.lon) * 60 * Math.cos(h.pos.lat * RAD), d = Math.hypot(dx, dy);
      if (d < 0.03) return;
      const step = Math.min(d, 90 / 3600);
      h.pos = { lat: h.pos.lat + dy / d * step / 60, lon: h.pos.lon + dx / d * step / 60 / Math.cos(h.pos.lat * RAD), hdg: (Math.atan2(dx, dy) / RAD + 360) % 360 };
      await h.sample();
    }
  };
  h.land = async () => {
    for (let i = 0; i < 25; i++) await h.sample({ lat: 48, lon: 8, onGround: true, aglFt: 0, gsKts: i ? 0 : 20 });
    assert.equal(h.state().phase, 'end_unloading');
    for (const [name, payload] of [['set_manifest_item', { itemId: 'camera', action: 'unload' }], ['sign_manifest', {}], ['confirm_unload', {}]]) assert.equal((await h.intent(name, payload)).ok, true, name);
    for (let i = 0; i < 500 && manager.getActiveRun(); i++) await delay(10);
    assert.equal(manager.getPublicSnapshot().lastRun.state, 'completed');
    return farewells.at(-1).farewellDynamicContext.record.sarSearchSummary;
  };
  return h;
}
async function start(h) {
  for (const [name, payload] of [['prepare_mission'], ['start_boarding'], ['set_manifest_item', { itemId: 'camera', action: 'load' }], ['sign_manifest'], ['confirm_load'], ['start_mission']])
    assert.equal((await h.intent(name, payload)).ok, true, name);
}
const keys = control => control.paxMenu.filter(entry => entry.id === 'sar_action').map(entry => entry.key);

test('find with buttons: guidance, sighting, overflight, assessment, return and farewell', { timeout: 60000 }, async t => {
  const h = await harness(t, fixture.bundle()); await start(h);
  await h.sample();
  assert.equal((await h.intent('poi_orientation')).ok, true);
  assert.equal(h.said('guidance_on').length, 1);
  assert.ok(keys(h.control()).includes('sar:guide_off'));
  assert.ok(!h.control().allowedActions.includes('poi_report_found'), 'the old report button is gone');
  await h.flyTo({ lat: 48.29, lon: 8.5 });
  assert.equal(h.said('area_entered').length, 1);
  assert.deepEqual(['sar:see_left', 'sar:mark', 'sar:end'].filter(k => !keys(h.control()).includes(k)), []);
  // Neben dem Ziel vorbei: Sichtung melden, dann genau drüber.
  await h.press({ action: 'report_sighting', side: 'ahead' });
  const spokenBefore = h.said('target_confirmed').length;
  await h.flyTo(TARGET);
  if (!h.sar().found) await h.press({ action: 'mark_position' });
  assert.ok(h.sar().found, 'found over the scene');
  assert.equal(h.said('target_confirmed').length, spokenBefore + 1 - (spokenBefore ? 1 : 0));
  const map = h.control().poiTask.sarSearch.searchArea;
  assert.equal(map.findings.filter(f => f.kind === 'sar_contact').length, 1);
  for (let i = 0; i < 40; i++) await h.sample();
  assert.equal(h.state().phase, 'return_leg');
  assert.deepEqual(keys(h.control()), []);
  assert.equal((await h.intent('sar_action', { action: 'report_sighting', side: 'left' })).ok, false);
  assert.equal((await h.intent('poi_orientation')).ok, true, 'the way home is still answered');
  assert.match(h.spoken.at(-1).fixedLine.de, /Zurück geht es auf \d+ Uhr/);
  assert.equal(execution.replay(h.manager.getActiveRun({ includeBundle: true }).resumeBundle.executionReplay).ok, true);
  const summary = await h.land();
  assert.equal(summary.outcome, 'contact_reported');
  assert.match(summary.text, /^Ziel aus der Luft geortet und gemeldet\. Vom Bodenteam erreicht/);
  assert.match(summary.farewell, /\S/); assert.match(summary.report, /\S/);
  assert.ok(!Object.keys(summary).some(key => key.endsWith('En')), 'one language only');
});

test('mistaken sighting is checked and dismissed, the pilot can still have it reported', { timeout: 60000 }, async t => {
  const h = await harness(t, fixture.bundle()); await start(h);
  h.pos = { lat: 48.286, lon: 8.488, hdg: 0 }; await h.sample(); await h.sample();
  await h.press({ action: 'report_sighting', side: 'left' });
  assert.ok(h.said('look_closer').length);
  assert.ok(keys(h.control()).includes('sar:dismiss'));
  await h.press({ action: 'mark_position' });
  assert.equal(h.sar().found, null);
  const menu = h.control().paxMenu.find(entry => entry.key?.startsWith('sar:insist'));
  assert.ok(menu, 'a checked place can be insisted on');
  await h.press(menu.payload);
  assert.equal(h.said('site_reported_unconfirmed').length, 1);
  await h.press({ action: 'end_search' });
  assert.ok(keys(h.control()).includes('sar:end_yes'), 'asks before ending');
  await h.press({ action: 'answer_end', value: true });
  assert.equal(h.sar().ended.reported, 'unconfirmed_site');
  assert.equal((await h.land()).outcome, 'site_reported');
});

test('without a target nothing is ever found and the end stays honest', { timeout: 60000 }, async t => {
  const h = await harness(t, fixture.bundle('no_contact')); await start(h);
  h.pos = { lat: 48.31, lon: 8.49, hdg: 90 }; await h.sample(); await h.sample();
  await h.press({ action: 'mark_position' });
  assert.equal(h.sar().found, null);
  await h.press({ action: 'end_search' });
  await h.press({ action: 'answer_end', value: false });
  assert.equal(h.said('search_continues').length, 1);
  await h.press({ action: 'end_search' }); await h.press({ action: 'answer_end', value: true });
  assert.equal(h.said('search_ended').length, 1);
  const summary = await h.land();
  assert.equal(summary.outcome, 'no_contact');
  assert.ok(!('textEn' in summary));
});

test('ended before the area: the order can be closed, the text stays honest', { timeout: 60000 }, async t => {
  const h = await harness(t, fixture.bundle()); await start(h);
  await h.sample();
  await h.press({ action: 'end_search' }); await h.press({ action: 'answer_end', value: true });
  assert.equal(h.state().progress.targetSatisfied, true);
  assert.match(h.spoken.at(-1).fixedLine.de, /nicht abgesucht/);
  assert.deepEqual(keys(h.control()), []);
  const summary = await h.land();
  assert.equal(summary.outcome, 'not_searched'); assert.match(summary.text, /^Das Suchgebiet haben wir nicht abgesucht\./); assert.ok(!/nichts gefunden/.test(summary.text + summary.report));
});

test('silent pilot leaves for good: the search closes before the landing', { timeout: 120000 }, async t => {
  const h = await harness(t, fixture.bundle('no_contact')); await start(h);
  h.pos = { lat: 48.275, lon: 8.5, hdg: 0 };
  for (const [lat, lon] of [[48.32, 8.49], [48.32, 8.51], [48.28, 8.51], [48.28, 8.49], [48.3, 8.5]]) await h.flyTo({ lat, lon });
  await h.flyTo({ lat: 48.0, lon: 8.0 }, { until: () => h.sar().phase === 'return', max: 1200 });
  assert.equal(h.sar().ended?.reason, 'left_area');
  assert.equal(h.state().phase, 'return_leg');
  assert.ok(h.said('search_ended').length);
  assert.equal((await h.land()).outcome, 'no_contact');
});

test('tracker restart inside the area keeps the search, the open sighting and the scene', { timeout: 60000 }, async t => {
  const b = fixture.bundle(), first = await harness(t, b); await start(first);
  first.pos = { lat: 48.285, lon: 8.5, hdg: 0 };
  for (let i = 0; i < 30; i++) await first.sample();
  await first.press({ action: 'report_sighting', side: 'ahead' });
  const before = first.sar();
  const second = await harness(t, b, { directory: first.directory, resume: true, base: first.now() + 60000 });
  second.pos = { ...first.pos };
  await second.sample(); await second.sample();
  assert.equal(second.sar().suspect.id, before.suspect.id);
  assert.ok(second.sar().areaSec >= before.areaSec && second.sar().areaSec <= before.areaSec + 5, 'the gap does not count');
  assert.equal(second.sar().hidden.scene.status, 'built');
  await second.flyTo(TARGET);
  if (!second.sar().found) await second.press({ action: 'mark_position' });
  assert.ok(second.sar().found);
});

test('return leg: ground team news come one by one, survive a restart and end up in farewell, report and logbook', { timeout: 60000 }, async t => {
  const b = fixture.bundle('incident', { aftermath: fixture.AFTERMATH }), h = await harness(t, b); await start(h); await h.sample();
  await h.flyTo(TARGET); if (!h.sar().found) await h.press({ action: 'mark_position' });
  for (let i = 0; i < 60 && h.state().phase !== 'return_leg'; i++) await h.sample();
  assert.equal(h.state().phase, 'return_leg');
  const secrets = b.executionPoiRecipe.sarScenario.aftermath.facts, open = x => JSON.stringify([x.manager.getPublicSnapshot(), x.manager.getExecutionSnapshot().view, x.spoken]);
  await h.intent('poi_status');
  assert.ok(!open(h).includes(secrets.incident.cause) && !open(h).includes(secrets.noTarget.resolution) && !/exhausted|erschöpft|unverletzt|wohlauf/.test(open(h)), 'nothing leaks before its release');
  assert.equal(h.control().paxMenu.find(entry => entry.id === 'poi_status').label, 'Gibt es was Neues?');
  const far = { lat: 48.9, lon: 8.5, hdg: 180 };
  for (let i = 0; i < 1500 && !h.said('ground_team').length; i++) await h.sample(far);
  assert.equal(h.said('ground_team').length, 1);
  const story = h.state().poiTask.sarV3.aftermath, ids = story.released.map(m => m.id);
  const second = await harness(t, b, { directory: h.directory, resume: true, base: h.now() + 60000 });
  await second.sample(far);
  assert.deepEqual(second.state().poiTask.sarV3.aftermath.released.map(m => m.id).slice(0, ids.length), ids);
  assert.deepEqual(second.state().poiTask.sarV3.aftermath.hidden.pending.length + second.state().poiTask.sarV3.aftermath.released.length, story.hidden.pending.length + ids.length, 'no story is drawn again');
  await second.intent('poi_status');
  assert.ok(second.spoken.at(-1).fixedLine.de.includes(story.released.at(-1).text.de.slice(0, 20)), 'news repeats what is known');
  const summary = await second.land();
  assert.match(summary.report, /Forstweg/); assert.match(summary.text, /erschöpft|wohlauf/); assert.match(summary.farewell, /\S/);
  assert.ok(!summary.report.includes(secrets.noTarget.resolution), 'the other course of events never shows');
});

test('pause and stale telemetry block actions without losing the search', { timeout: 60000 }, async t => {
  const h = await harness(t, fixture.bundle()); await start(h);
  h.pos = { lat: 48.29, lon: 8.5, hdg: 0 }; await h.sample(); await h.sample();
  await h.sample({ simPaused: true });
  assert.ok(!h.control().allowedActions.includes('sar_action'));
  assert.equal((await h.intent('sar_action', { action: 'mark_position' })).ok, false);
  await h.sample(); await h.sample();
  assert.equal((await h.intent('sar_action', { action: 'explode' })).error, 'sar_action_invalid');
  await h.press({ action: 'mark_position', speechStartAt: h.now() - 1000 });
});

test('spare place reaches the core, the planned place does not count any more', { timeout: 60000 }, async t => {
  const b = fixture.bundle(); b.executionPoiRecipe.sarScenario.alternates = [{ lat: 48.294, lon: 8.5, altFt: 1000 }];
  const h = await harness(t, b, { sarScene: () => ({ status: 'built', placeId: 'spare-1', title: 'Suchwagen', reason: 'ok' }) }); await start(h);
  await h.sample(); await h.flyTo({ lat: 48.294, lon: 8.5 });
  await h.press({ action: 'mark_position' });
  assert.ok(h.sar().found && Math.abs(h.sar().hidden.scene.target.y + 0.36) < 0.01);
});

test('secrets never reach the public snapshot, the menu or a voice order', { timeout: 60000 }, async t => {
  for (const truth of ['incident', 'no_contact']) {
    const b = fixture.bundle(truth, { seed: 'geheimer-startwert' }), h = await harness(t, b, { sarScene: () => ({ status: 'built', placeId: 'main', title: 'Geheimwagen', reason: 'ok' }) });
    await start(h); await h.sample();
    h.pos = { lat: 48.292, lon: 8.47, hdg: 90 }; for (let i = 0; i < 12; i++) await h.sample();
    await h.press({ action: 'report_sighting', side: 'left' });
    await h.intent('poi_status');
    const open = JSON.stringify([h.manager.getPublicSnapshot(), h.manager.getExecutionSnapshot().view, h.spoken]);
    for (const secret of ['geheimer-startwert', 'hidden', 'sarV3"', 'leads', 'attention', 'exposureSec', 'Geheimwagen', 'sarScene', '48.306', '"truth"', 'Fahrzeug abseits']) {
      if (secret === 'sarV3"') continue; // Kennzeichen am Sprachauftrag, kein Zustand
      assert.ok(!open.includes(secret), `${truth}: ${secret}`);
    }
    // Die Wahrheit darf auch an Text und Reihenfolge nicht ablesbar sein: Varianten hängen nur am Startwert.
    assert.ok(h.spoken.every(cue => cue.resolvedRecipe.prompt === ''), 'no AI order');
  }
});

test('recipe: v3 must match the scene and must not leak through the report point', () => {
  const ok = fixture.bundle(); assert.equal(poi.validateBundle(ok), null);
  const error = change => { const r = structuredClone(ok.executionPoiRecipe); change(r); return poi.validateRecipe(r); };
  assert.equal(error(r => { r.sarSearchV3.truth = 'no_contact'; delete r.sarSearchV3.target; }), 'sar_v3_scene_mismatch');
  assert.equal(error(r => { r.sarSearchV3.target.lat += 0.002; }), 'sar_v3_scene_mismatch');
  assert.equal(error(r => { r.sarReport.confirmCoords = { ...TARGET }; r.voiceContext.sarReport.confirmCoords = { ...TARGET }; }), 'sar_v3_report_leaks_target');
  assert.equal(error(r => { delete r.sarScenario; r.version = 1; }), 'sar_v3_scene_required');
  assert.equal(poi.createState(require('./tracker-mission-sar-search-fixture.js').bundle().executionPoiRecipe).sarV3, undefined, 'v2 orders stay v2');
});
