'use strict';
// Testhilfe der freien Suche (sar-search.v3): echte Missionslaufzeit mit gestellter Uhr, Telemetrie und Szene.
// intercom: Attrappe aus tracker-mission-pax-turn-fixture.js; dann laufen Ansagen und Fragen über die echte Stimme.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const execution = require('../mission-execution-core.js');
const { createMissionAuthorityManager } = require('./mission-authority-core.js');
const { createTrackerMissionExecutionRuntime } = require('./tracker-mission-execution-runtime.js');
const { missionId } = require('./tracker-mission-sar-fixture.js');

const tick = () => new Promise(resolve => setImmediate(resolve));
const completed = () => ({ ok: true, status: 'completed', sideEffect: false });
const CENTER = { lat: 48.3, lon: 8.5 }, TARGET = { lat: 48.306, lon: 8.5 };
const RAD = Math.PI / 180;

async function harness(t, b, { sarScene = () => ({ status: 'built', placeId: 'main', title: 'Suchwagen', reason: 'ok' }), directory, resume = false, base = Date.now(), intercom = null } = {}) {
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
    ...(intercom ? { missionIntercom: 'v2' } : {}),
    playBoardingVoice: request => { if (request.effect?.payload?.sarV3) spoken.push(request.effect.payload); return intercom?.handler && (request.effect?.payload?.sarV3 || request.effect?.payload?.kind === 'pax_query') ? intercom.handler.dispatch(request) : completed(); },
    playFarewellVoice: request => { farewells.push(request); return completed(); }, prepareFarewellVoice: () => ({ ok: true, status: 'skipped', sideEffect: false }) });
  const bridge = runtime.attachSimulator({ getLivePosition: () => ({ ...CENTER, altFt: 940, hdg: 0 }), dispatchCommand: command => {
    commands.push(command);
    if (!command.targetCheck) return completed();
    setImmediate(() => bridge.handleAck({ type: 'mission_scene_spawn_ack', commandId: command.commandId, status: 'ok', targetCheck: sarScene(command) }));
    return { ok: true, status: 'pending', sideEffect: true };
  }, syncPayloadManifestState: completed, cleanupMission: completed });
  await tick();
  const h = { manager, runtime, farewells, commands, spoken, directory, now, pos: { lat: 48.15, lon: 8.5, hdg: 0 } };
  intercom?.attach({ manager, runtime });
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

module.exports = { harness, start, tick, completed, CENTER, TARGET, RAD };
