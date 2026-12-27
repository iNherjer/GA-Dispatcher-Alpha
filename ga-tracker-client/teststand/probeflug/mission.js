'use strict';
// Legt eine angenommene Passagiermission in den Datenordner, wie sie der Tracker nach der Übernahme aus der App vorfindet.
const path = require('node:path');
const execution = require('../../../mission-execution-core');
const boardingCore = require('../../../mission-boarding-voice-core'), farewellCore = require('../../../mission-farewell-voice-core');
const {createMissionAuthorityManager} = require('../../mission-authority-core');
const {apt, seal, ARRIVAL} = require('../../tracker-mission-landing-fixture');

// Übungsflug mit Fluglehrer und Ton: Kursumkehr nahe am Platz, Landung am Startplatz.
function training({start, uebungen}) {
    const b = require('../../tracker-mission-training-fixture').bundle(), r = b.executionPoiRecipe;
    const kern = require('../../../mission-training-core').create({}, {now: () => 0});
    const sprecher = {...r.passenger, name: 'Testlehrer', role: 'Fluglehrer', gender: 'male'}, ziel = {lat: start.lat + 0.1, lon: start.lon};
    r.trainingRecipe = kern.normalizeRecipe({...r.trainingRecipe, requiredCount: uebungen.length, minDepartureDistanceNm: 0, exercises: uebungen});
    sprecher.trainingRecipe = r.trainingRecipe;
    Object.assign(r, {passenger: sprecher, target: ziel, home: start});
    Object.assign(r.voiceContext, {audioEnabled: true, passenger: sprecher, speaker: sprecher, trainingRecipe: r.trainingRecipe, departure: start,
        routeWaypoints: [start, ziel, start]});
    Object.assign(b.missionState.currentMissionData, {trainingRecipe: r.trainingRecipe, passenger: sprecher, startLat: start.lat, startLon: start.lon});
    const e = b.executionEffectPlan.effects;
    e['voice.boarding'] = {recipe: boardingCore.createRecipe({missionId: b.missionId, prompt: 'ROLLE. Einsteigen.', audioEnabled: true, speaker: sprecher})};
    e['voice.approach'].context = {...r.voiceContext, supported: true, mode: 'passenger'};
    return b;
}

function passagier({start, ziel}) {
    const b = apt({...ARRIVAL, departure: start}), missionId = b.missionId;
    Object.assign(b.missionState.currentMissionData, {start: 'EDTF', dest: 'EDTL', aptArrivalPlan: ziel});
    b.missionState.routeWaypoints = [{lat: start.lat, lng: start.lon}, {lat: ziel.lat, lng: ziel.lon}];
    const grund = {missionId, baseContext: 'ROLLE.', audioEnabled: true, speaker: {name: 'Testgast', role: 'Gast', gender: 'female'}, missionAudioKey: `farewell:${missionId}`};
    Object.assign(b.executionEffectPlan, {sceneId: 'm6-scene'});
    for (const e of Object.values(b.executionEffectPlan.effects)) if (e.command) Object.assign(e.command, {missionId, lat: start.lat, lon: start.lon, altFt: 800, hdg: 0});
    b.executionEffectPlan.effects['voice.approach'].context.passenger = {name: 'Testgast', role: 'Gast', gender: 'female'};
    b.executionEffectPlan.effects['voice.boarding'] = {recipe: boardingCore.createRecipe({...grund, hasPassenger: true, prompt: 'ROLLE. Einsteigen.', playCue: false})};
    b.executionEffectPlan.effects['voice.farewell'] = {context: farewellCore.createContext({...grund, supported: true, mode: 'passenger', key: 'farewell', passenger: {name: 'Testgast', role: 'Gast'}, toneHint: 'TON.'})};
    return b;
}

function lege(ordner, {jetzt, ...mission}) {
    const b = mission.training ? training(mission) : passagier(mission), missionId = b.missionId;
    seal(b);
    const m = createMissionAuthorityManager({storageFile: path.join(ordner, 'mission-authority-v1.json'), idFactory: () => 'probeflug-lauf', executionAuthorityEnabled: true, poiExecutionEnabled: true, now: () => jetzt});
    const pruefe = r => { if (r.ok !== true) throw new Error('mission_uebernahme ' + JSON.stringify(r).slice(0, 400)); return r; };
    const {activeRun: a} = pruefe(m.acquire({missionId, clientId: 'web', stateHash: 'web', resumeBundle: b}));
    const p = pruefe(m.prepareExecutionAuthority({missionId, runId: a.runId, clientId: 'web', expectedRevision: a.revision, expectedStateHash: a.stateHash, expectedExecutionStateHash: execution.replay(b.executionReplay).stateHash}));
    pruefe(m.commitExecutionAuthority({missionId, runId: a.runId, clientId: 'web', expectedRevision: p.activeRun.revision, expectedExecutionStateHash: p.activeRun.executionStateHash, handoffId: p.handoff.handoffId}));
}
module.exports = {lege};
