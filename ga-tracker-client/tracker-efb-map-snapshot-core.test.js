'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { projectTrackerMapSnapshot } = require('./tracker-efb-map-snapshot-core');

function activeRun() {
  return {
    missionId: 'mission-route-1',
    runId: 'run-route-1',
    revision: 7,
    updatedAt: 1234,
    resumeBundle: {
      version: 2,
      mapProfile: {
        version: 2,
        terrainAvailable: true,
        totalDistanceNm: 38,
        context: {
          position: '0.2 NM SE EDTW',
          frequency: 'FIS 128.950',
          frequencySource: 'Offenes Gebiet'
        },
        obstacles: [
          { distanceNm: 12, heightFt: 450, type: 'mast' }
        ],
        airspaces: [
          { name: 'CTR Test', type: 'CTR', startDistanceNm: 8, endDistanceNm: 18, lowerFt: 2500, upperFt: 4500, color: '#4da6ff', frequencies: ['118.100'] }
        ],
        points: [
          { lat: 48.2792, lon: 8.4283, elevFt: 2201, distNM: 0 },
          { lat: 48.38, lon: 8.62, elevFt: 2860, distNM: 12 },
          { lat: 48.51, lon: 8.82, elevFt: 1720, distNM: 24 },
          { lat: 48.6899, lon: 9.2219, elevFt: 1276, distNM: 38 }
        ]
      },
      missionState: {
        currentMissionData: {
          missionTitle: 'Nicht im Kartenvertrag ausgeben',
          missionStory: 'Diese Geschichte ist nicht fuer das EFB-Kartenpayload bestimmt.',
          cruiseAltitudeFt: 4500,
          targetName: 'Zielgebiet',
          targetLat: 48.4,
          targetLon: 8.7,
          routeWaypoints: [
            { id: 'dep', name: 'EDTW', lat: 48.2792, lng: 8.4283, elevationFt: 2201 },
            { id: 'poi', name: 'Korridor', lat: 48.4, lon: 8.7, isPOI: true },
            { id: 'arr', name: 'EDDS', lat: 48.6899, lon: 9.2219, elevFt: 1276 }
          ],
          poiChain: {
            points: [
              { name: 'Punkt 1', lat: 48.35, lon: 8.55 },
              { name: 'Punkt 2', lat: 48.4, lon: 8.7 }
            ]
          }
        }
      }
    }
  };
}

test('map snapshot projects a bounded route and live navigation without narrative data', () => {
  const snapshot = projectTrackerMapSnapshot(activeRun(), { lat: 48.33, lon: 8.52, alt: 3100 });
  assert.equal(snapshot.schema, 'ga.map-snapshot.v1');
  assert.equal(snapshot.missionId, 'mission-route-1');
  assert.equal(snapshot.revision, 7);
  assert.equal(snapshot.route.waypoints.length, 3);
  assert.equal(snapshot.route.legs.length, 2);
  assert.ok(snapshot.route.totalDistanceNm > 30);
  assert.ok(snapshot.navigation.distanceToNextNm > 0);
  assert.ok(snapshot.navigation.progress >= 0 && snapshot.navigation.progress <= 1);
  assert.equal(snapshot.profile.cruiseAltitudeFt, 4500);
  assert.equal(snapshot.profile.terrainAvailable, true);
  assert.equal(snapshot.profile.mode, 'tracker-terrain');
  assert.equal(snapshot.profile.points.length, 4);
  assert.equal(snapshot.profile.points[0].name, 'EDTW');
  assert.equal(snapshot.profile.points[0].lat, 48.2792);
  assert.equal(snapshot.profile.points.at(-1).name, 'EDDS');
  assert.equal(snapshot.profile.obstacles.length, 1);
  assert.equal(snapshot.profile.obstacles[0].heightFt, 450);
  assert.equal(snapshot.profile.airspaces.length, 1);
  assert.equal(snapshot.profile.airspaces[0].name, 'CTR Test');
  assert.equal(snapshot.context.position, '0.2 NM SE EDTW');
  assert.equal(snapshot.context.frequency, 'FIS 128.950');
  assert.equal(snapshot.missionGeometry.poiChain.length, 2);
  assert.equal(JSON.stringify(snapshot).includes('Geschichte'), false);
  assert.equal(JSON.stringify(snapshot).includes('missionStory'), false);
});

test('map snapshot bounds profile decorations for relay capacity', () => {
  const run = activeRun();
  run.resumeBundle.mapProfile.obstacles = Array.from({ length: 100 }, (_, index) => ({
    distanceNm: index / 3,
    heightFt: 300 + index,
    type: 'mast'
  }));
  run.resumeBundle.mapProfile.airspaces = Array.from({ length: 80 }, (_, index) => ({
    name: 'Airspace ' + index,
    type: 'D',
    startDistanceNm: index / 4,
    endDistanceNm: index / 4 + 2,
    lowerFt: 1500,
    upperFt: 4500,
    color: '#4da6ff',
    frequencies: ['118.100', '119.200', '120.300', '121.400']
  }));
  const snapshot = projectTrackerMapSnapshot(run, { lat: 48.33, lon: 8.52, alt: 3100 });
  assert.equal(snapshot.profile.obstacles.length, 64);
  assert.equal(snapshot.profile.airspaces.length, 48);
  assert.equal(snapshot.profile.airspaces[0].frequencies.length, 3);
  assert.ok(Buffer.byteLength(JSON.stringify(snapshot), 'utf8') < 64 * 1024);
});

test('map snapshot keeps a planned profile when an older bundle has no terrain payload', () => {
  const run = activeRun();
  delete run.resumeBundle.mapProfile;
  const snapshot = projectTrackerMapSnapshot(run, { lat: 48.33, lon: 8.52, alt: 3100 });
  assert.equal(snapshot.profile.terrainAvailable, false);
  assert.equal(snapshot.profile.mode, 'planned-with-endpoint-elevation');
  assert.equal(snapshot.profile.points.length, 3);
});

test('map snapshot rejects runs without a persisted route bundle', () => {
  assert.equal(projectTrackerMapSnapshot(null), null);
  assert.equal(projectTrackerMapSnapshot({ missionId: 'm', runId: 'r', resumeBundle: {} }), null);
});

test('App theme and flight performance survive Tracker and EFB projection', () => {
  const run = activeRun();
  Object.assign(run.resumeBundle.mapProfile.context, { theme:'retro',tasKts:132,profileCruiseFt:4100,profileAltMinFt:1500,profileAltMaxFt:45000,profileClimbFpm:600,profileDescentFpm:700 });
  const tracker = projectTrackerMapSnapshot(run);
  const efb = require('./efb-app/map-shell-core').normalizeTrackerMapSnapshot(tracker);
  assert.equal(efb.context.theme,'retro');
  assert.equal(efb.context.tasKts,132);
  assert.equal(efb.context.profileCruiseFt,4100);
  assert.equal(efb.context.profileAltMaxFt,45000);
  assert.equal(efb.context.profileClimbFpm,600);
  assert.equal(efb.context.profileDescentFpm,700);
});

test('sidebar airport identifiers survive named route endpoints without inference', () => {
  const run = activeRun();
  run.resumeBundle.mapProfile.context.departureIcao = 'EDTW';
  run.resumeBundle.mapProfile.context.destinationIcao = 'EDDS';
  run.resumeBundle.missionState.currentMissionData.routeWaypoints[0].name = 'Winzeln-Schramberg';
  const projected = projectTrackerMapSnapshot(run);
  const shell = require('./efb-app/map-shell-core').normalizeTrackerMapSnapshot(projected);
  assert.equal(shell.context.departureIcao, 'EDTW');
  assert.equal(shell.context.destinationIcao, 'EDDS');
  delete run.resumeBundle.mapProfile.context.departureIcao;
  assert.equal(projectTrackerMapSnapshot(run).context.departureIcao, '');
});

test('map snapshot carries the reception point of the arrival scene, never a blocked one', () => {
  const run = activeRun();
  const md = run.resumeBundle.missionState.currentMissionData || (run.resumeBundle.missionState.currentMissionData = {});
  md.aptArrivalPlan = { lat: 48.357, lon: 7.825, roleLabel: 'Charter-Abholung', snapStatus: { spawnAllowed: true } };
  run.resumeBundle.executionEffectPlan = { effects: { 'scene.arrival': { command: { type: 'mission_scene_spawn', sceneId: 'a', lat: 48.3572, lon: 7.8255 } } } };
  let snapshot = projectTrackerMapSnapshot(run, null);
  assert.deepEqual(snapshot.missionGeometry.arrival, { id: 'mission-arrival', name: 'Charter-Abholung', lat: 48.3572, lon: 7.8255 });
  run.resumeBundle.executionEffectPlan.effects['scene.arrival'] = { none: true, reason: 'no_safe_arrival_placement' };
  snapshot = projectTrackerMapSnapshot(run, null);
  assert.equal(snapshot.missionGeometry.arrival, null);
  delete run.resumeBundle.executionEffectPlan;
  md.aptArrivalPlan.snapStatus.spawnAllowed = false;
  assert.equal(projectTrackerMapSnapshot(run, null).missionGeometry.arrival, null);
});
