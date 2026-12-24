'use strict';
// Legt eine angenommene Passagiermission in den Datenordner, wie sie der Tracker nach der Übernahme aus der App vorfindet.
const path = require('node:path');
const execution = require('../../../mission-execution-core');
const boardingCore = require('../../../mission-boarding-voice-core'), farewellCore = require('../../../mission-farewell-voice-core');
const {createMissionAuthorityManager} = require('../../mission-authority-core');
const {apt, seal, ARRIVAL} = require('../../tracker-mission-landing-fixture');

function lege(ordner, {start, ziel, jetzt}) {
    const b = apt({...ARRIVAL, departure: start}), missionId = b.missionId;
    Object.assign(b.missionState.currentMissionData, {start: 'EDTF', dest: 'EDTL', aptArrivalPlan: ziel});
    b.missionState.routeWaypoints = [{lat: start.lat, lng: start.lon}, {lat: ziel.lat, lng: ziel.lon}];
    const grund = {missionId, baseContext: 'ROLLE.', audioEnabled: true, speaker: {name: 'Testgast', role: 'Gast', gender: 'female'}, missionAudioKey: `farewell:${missionId}`};
    Object.assign(b.executionEffectPlan, {sceneId: 'm6-scene'});
    for (const e of Object.values(b.executionEffectPlan.effects)) if (e.command) Object.assign(e.command, {missionId, lat: start.lat, lon: start.lon, altFt: 800, hdg: 0});
    b.executionEffectPlan.effects['voice.approach'].context.passenger = {name: 'Testgast', role: 'Gast', gender: 'female'};
    b.executionEffectPlan.effects['voice.boarding'] = {recipe: boardingCore.createRecipe({...grund, hasPassenger: true, prompt: 'ROLLE. Einsteigen.', playCue: false})};
    b.executionEffectPlan.effects['voice.farewell'] = {context: farewellCore.createContext({...grund, supported: true, mode: 'passenger', key: 'farewell', passenger: {name: 'Testgast', role: 'Gast'}, toneHint: 'TON.'})};
    seal(b);
    const m = createMissionAuthorityManager({storageFile: path.join(ordner, 'mission-authority-v1.json'), idFactory: () => 'probeflug-lauf', executionAuthorityEnabled: true, poiExecutionEnabled: true, now: () => jetzt});
    const pruefe = r => { if (r.ok !== true) throw new Error('mission_uebernahme ' + JSON.stringify(r).slice(0, 400)); return r; };
    const {activeRun: a} = pruefe(m.acquire({missionId, clientId: 'web', stateHash: 'web', resumeBundle: b}));
    const p = pruefe(m.prepareExecutionAuthority({missionId, runId: a.runId, clientId: 'web', expectedRevision: a.revision, expectedStateHash: a.stateHash, expectedExecutionStateHash: execution.replay(b.executionReplay).stateHash}));
    pruefe(m.commitExecutionAuthority({missionId, runId: a.runId, clientId: 'web', expectedRevision: p.activeRun.revision, expectedExecutionStateHash: p.activeRun.executionStateHash, handoffId: p.handoff.handoffId}));
}
module.exports = {lege};
