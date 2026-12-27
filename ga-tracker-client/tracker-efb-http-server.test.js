const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const boardingVoiceCore = require('../mission-boarding-voice-core.js');
const {
  MAX_EFB_CLIENT_LOG_BYTES,
  TRACKER_MISSION_HARD_RESET_PATH,
  TRACKER_MAP_TILE_CACHE_CLEAR_PATH,
  TRACKER_MAP_TILE_CACHE_PATH,
  TRACKER_EFB_HTTP_CAPABILITIES,
  createTrackerEfbHttpHello,
  createTrackerEfbHttpServer
} = require('./tracker-efb-http-server');
const { createTrackerVoiceService } = require('./tracker-voice-service');
const { createTrackerCockpitControl } = require('./tracker-cockpit-control-core');
const { createVectorTileRenderer } = require('./desktop/lib/vector-tile-renderer');

const trackerSource = fs.readFileSync(path.join(__dirname, 'tracker.js'), 'utf8');

test('current tracker exits a duplicate instance when the fixed EFB port is already occupied', () => {
  const versionCode = trackerSource.match(/const TRACKER_VERSION_CODE = (\d+);/)?.[1];
  assert.ok(versionCode);
  assert.ok(trackerSource.includes("const TRACKER_VERSION = 'v" + versionCode + "';"));
  assert.match(trackerSource, /fetchTrackerEfbChecklistLibrary/);
  assert.match(trackerSource, /refreshChecklistLibraryFromCloud\('startup'\)/);
  assert.doesNotMatch(trackerSource, /refreshChecklistLibraryFromCloud\('interval'\)/);
  assert.match(trackerSource, /request\.intent === 'refresh_checklists'/);
  // Cloud mission: the app knocks over the relay; polling is only a 30 s / 5 s safety net.
  assert.match(trackerSource, /'mission\.cloud-knock\.v1'/);
  assert.match(trackerSource, /type === 'cloud_mission_changed'[\s\S]*?requestCloudMissionRefresh\('knock'\)/);
  assert.match(trackerSource, /requestCloudMissionRefresh\('relay-open'\)/);
  assert.match(trackerSource, /CLOUD_MISSION_POLL_RELAY_MS = 30000/);
  assert.match(trackerSource, /if \(cloudMissionPollDue\(\)\) refreshCloudMissionCandidate\('interval'\)/);
  const appSyncSource = fs.readFileSync(path.join(__dirname, '..', 'sync.js'), 'utf8');
  assert.match(appSyncSource, /const CLOUD_MISSION_KNOCK_CAPABILITY = 'mission\.cloud-knock\.v1'/);
  assert.equal((appSyncSource.match(/window\.gaKnockTrackerCloudMission\?\.\((payload|uploadPayload),/g) || []).length, 2);
  assert.match(trackerSource, /modelGroundClearanceFt: modelClearanceFt/);
  assert.match(trackerSource, /createTelemetryHibernateController/);
  assert.match(trackerSource, /telemetryMode: _telemetryHibernateState\.mode/);
  assert.match(trackerSource, /currentTelemetryHibernateState\.shouldSendTelemetry/);
  assert.match(trackerSource, /const EFB_HTTP_PORT_CONFLICT_EXIT_CODE = 12/);
  assert.match(trackerSource, /if \(error\?\.code === 'EADDRINUSE'\)[\s\S]*?process\.exit\(EFB_HTTP_PORT_CONFLICT_EXIT_CODE\)/);
  assert.match(trackerSource, /Diese zweite Tracker-Instanz wird beendet/);
});

test('every SimConnect reconnect retains the trusted cockpit intent controller', () => {
  // One reconnect path (single SimConnect chain), used after close and after a failed attempt.
  const reconnects = trackerSource.match(/if \(isCurrentChain\(\)\) connectSimConnect\([\s\S]*?missionExecutionRuntime, trackerCockpitControl, missionTransfer, getCloudAuthoritySnapshot, getHomebaseCloud\);\n    \}, 5000\);/g) || [];
  assert.equal(reconnects.length, 1);
  assert.equal((trackerSource.match(/\bscheduleSimReconnect\(\);/g) || []).length, 2);
  assert.doesNotMatch(trackerSource, /missionAuthorityManager, trackerMissionShadow, missionExecutionRuntime\), 5000\)/);
});

function request(address, pathname, options = {}) {
  if (typeof options === 'string') options = { method: options };
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1',
      port: address.port,
      path: pathname,
      method: options.method || 'GET',
      headers: options.headers || {}
    }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({
        statusCode: response.statusCode,
        headers: response.headers,
        rawBody: Buffer.concat(chunks),
        body: Buffer.concat(chunks).toString('utf8')
      }));
    });
    req.on('error', reject);
    req.end(options.body || undefined);
  });
}

test('local EFB hello advertises snapshots, web client and bounded client diagnostics', () => {
  const hello = createTrackerEfbHttpHello({
    trackerVersion: 'v330',
    trackerVersionCode: 330,
    runtimeChannel: 'alpha',
    id: 'hello-test',
    timestamp: 1
  });
  assert.deepEqual(hello.payload.capabilities, TRACKER_EFB_HTTP_CAPABILITIES);
  assert.equal(hello.payload.transport, 'http-loopback');
  assert.equal(hello.payload.runtimeChannel, 'alpha');
  assert.equal(hello.payload.capabilities.includes('efb.web-client.v1'), true);
  assert.equal(hello.payload.capabilities.includes('efb.client-diagnostics.v1'), true);
  assert.equal(hello.payload.capabilities.includes('map.context.v1'), true);
  assert.equal(hello.payload.capabilities.includes('checklist.library.v1'), true);
  assert.equal(hello.payload.capabilities.includes('mission.view.v1'), true);
  assert.equal(hello.payload.capabilities.includes('cockpit.session.v1'), true);
  assert.equal(hello.payload.capabilities.includes('mission.intent.v1'), false);
  assert.equal(hello.payload.capabilities.includes('voice.playback.v1'), true);
});

test('local EFB hello advertises mission intents only when explicitly added by the alpha runtime', () => {
  const hello = createTrackerEfbHttpHello({
    trackerVersion: 'v369',
    trackerVersionCode: 369,
    runtimeChannel: 'alpha',
    extraCapabilities: ['mission.intent.v1'],
    id: 'hello-execution-test',
    timestamp: 1
  });
  assert.equal(hello.payload.capabilities.includes('mission.intent.v1'), true);
});

test('loopback EFB server exposes versioned status, flight and mission snapshots read-only', async (t) => {
  const hello = createTrackerEfbHttpHello({
    trackerVersion: 'v324',
    trackerVersionCode: 324,
    runtimeChannel: 'alpha',
    id: 'hello-server-test',
    timestamp: 1
  });
  const logs = [];
  const server = createTrackerEfbHttpServer({
    host: '127.0.0.1',
    port: 0,
    hello,
    getStatus: () => ({ relayConnected: true, simulatorConnected: true }),
    getSnapshot: () => ({ capturedAt: 2, lat: 48.1, lon: 11.5, alt: 2500, hdg: 90 }),
    getRadioList: () => ({ schema: 'ga.radio-list.v1', routeKey: '48.1000,11.5000|48.2000,11.6000', enroute: [] }),
    getMapSnapshot: () => ({
      schema: 'ga.map-snapshot.v1',
      version: 1,
      missionId: 'mission-42',
      route: { waypoints: [{ lat: 48.1, lon: 11.5 }, { lat: 48.2, lon: 11.6 }] }
    }),
    getMissionSnapshot: () => ({
      version: 1,
      missionId: 'mission-42',
      state: 'active',
      active: true,
      phase: 'active',
      title: 'Überführungsflug',
      story: 'Öl prüfen und zur Küste fliegen.',
      route: { start: 'EDDS', destination: 'EDTF', target: '' },
      cargo: { total: 2, required: 2, loaded: 2, unloaded: 0, pending: 0 }
    }),
    getChecklistSnapshot: () => ({
      schema: 'ga.efb-checklist-library.v1', version: 1, revision: 3, updatedAt: 4,
      checklists: [{ id: 'custom-one', title: 'Eigene Liste', sections: [] }]
    }),
    mapContextProvider: {
      get: async request => ({
        schema: 'ga.map-context.v1',
        position: { lat: request.lat, lon: request.lon },
        terrainFt: 1337,
        airspaces: [],
        feature: null,
        weather: null
      })
    },
    log: (line) => logs.push(line)
  });
  t.after(() => server.stop());
  const address = await server.start();

  const status = await request(address, '/api/v1/status');
  assert.equal(status.statusCode, 200);
  assert.equal(status.headers['access-control-allow-origin'], '*');
  const statusBody = JSON.parse(status.body);
  assert.equal(statusBody.message.type, 'tracker.status');
  assert.equal(statusBody.message.payload.relayConnected, true);
  assert.deepEqual(statusBody.message.payload.voice, { configured: false });
  assert.deepEqual(statusBody.message.payload.cockpit, { activeCount: 0, missionIntentsEnabled: false });
  assert.equal(statusBody.hello.payload.trackerVersionCode, 324);

  const snapshot = JSON.parse((await request(address, '/api/v1/snapshot')).body);
  assert.equal(snapshot.message.type, 'flight.snapshot');
  assert.equal(snapshot.message.payload.available, true);
  assert.equal(snapshot.message.payload.lat, 48.1);

  const mission = JSON.parse((await request(address, '/api/v1/mission')).body);
  assert.equal(mission.message.type, 'mission.snapshot');
  assert.equal(mission.message.payload.available, true);
  assert.equal(mission.message.payload.missionId, 'mission-42');
  assert.equal(mission.message.payload.title, 'Überführungsflug');
  assert.equal(mission.message.payload.story, 'Öl prüfen und zur Küste fliegen.');
  assert.equal(mission.message.payload.route.destination, 'EDTF');
  assert.equal((await request(address, '/api/v1/mission')).headers['content-type'], 'application/json; charset=utf-8');

  const checklists = JSON.parse((await request(address, '/api/v1/checklists')).body);
  assert.equal(checklists.message.type, 'checklist.library');
  assert.equal(checklists.message.payload.available, true);
  assert.equal(checklists.message.payload.checklists[0].title, 'Eigene Liste');

  const radioList = JSON.parse((await request(address, '/api/v1/radio-list')).body);
  assert.equal(radioList.message.type, 'radio.list');
  assert.equal(radioList.message.payload.available, true);
  assert.equal(radioList.message.payload.routeKey, '48.1000,11.5000|48.2000,11.6000');

  const map = JSON.parse((await request(address, '/api/v1/map')).body);
  assert.equal(map.message.type, 'map.snapshot');
  assert.equal(map.message.payload.available, true);
  assert.equal(map.message.payload.schema, 'ga.map-snapshot.v1');
  assert.equal(map.message.payload.route.waypoints.length, 2);

  const mapContext = JSON.parse((await request(address, '/api/v1/map-context?lat=49.01303&lon=8.8385&radiusNm=3')).body);
  assert.equal(mapContext.message.type, 'map.context');
  assert.equal(mapContext.message.payload.available, true);
  assert.equal(mapContext.message.payload.position.lat, 49.01303);
  assert.equal(mapContext.message.payload.terrainFt, 1337);
  assert.equal((await request(address, '/api/v1/map-context?lat=999&lon=8')).statusCode, 400);

  const webClient = await request(address, '/efb/v1/');
  assert.equal(webClient.statusCode, 200);
  assert.match(webClient.headers['content-type'], /^text\/html/);
  assert.match(webClient.body, /data-efb-view-version="9"/);
  assert.match(webClient.body, /id="mapTableOverlay"/);

  const hostScript = await request(address, '/efb/v1/assets/host.js');
  assert.equal(hostScript.statusCode, 200);
  assert.match(hostScript.headers['content-type'], /^text\/javascript/);
  assert.match(hostScript.body, /ga-efb-kartentisch/);

  const e6b = await request(address, '/efb/v1/e6b/e6b-flight-computer.html');
  assert.equal(e6b.statusCode, 200);
  assert.match(e6b.body, /E6B Flight Computer/);

  const clientLog = await request(address, '/api/v1/client-log', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      level: 'error',
      event: 'host-init',
      stage: 'leaflet',
      sessionId: 'test-session',
      channel: 'test-channel',
      message: 'Zeile 1\nZeile 2',
      details: { reason: 'test' }
    })
  });
  assert.equal(clientLog.statusCode, 204);
  assert.equal(logs.some((line) => line.includes('EFB_CLIENT level=error event=host-init stage=leaflet')), true);
  assert.equal(logs.some((line) => line.includes('Zeile 1 Zeile 2')), true);
  assert.equal(logs.some((line) => line.includes('EFB_HTTP_PAGE')), true);
  assert.equal(logs.some((line) => line.includes('EFB_HTTP_ASSET path=/efb/v1/assets/host.js')), true);

  assert.equal((await request(address, '/api/v1/client-log', {
    method: 'POST', body: '{ungueltig'
  })).statusCode, 400);
  assert.equal((await request(address, '/api/v1/client-log', {
    method: 'POST', body: 'x'.repeat(MAX_EFB_CLIENT_LOG_BYTES + 1)
  })).statusCode, 413);

  const traversal = await request(address, '/efb/v1/e6b/%2e%2e/index.html');
  assert.equal(traversal.statusCode, 404);

  assert.equal((await request(address, '/api/v1/status', 'POST')).statusCode, 405);
  assert.equal((await request(address, '/unknown')).statusCode, 404);
});

test('map endpoint reports an unavailable snapshot without inventing route data', async (t) => {
  const hello = createTrackerEfbHttpHello({ trackerVersion: 'v326', trackerVersionCode: 326 });
  const server = createTrackerEfbHttpServer({ host: '127.0.0.1', port: 0, hello });
  t.after(() => server.stop());
  const address = await server.start();
  const map = JSON.parse((await request(address, '/api/v1/map')).body);
  assert.deepEqual(map.message.payload, { available: false });
});

test('map endpoint carries the companion goal even without a route', async (t) => {
  const hello = createTrackerEfbHttpHello({ trackerVersion: 'v726', trackerVersionCode: 726 });
  const goal = { id: 'g1', name: 'Rheinfall', lat: 47.677, lon: 8.615, art: 'wasserfall', setAt: 1 };
  const server = createTrackerEfbHttpServer({ host: '127.0.0.1', port: 0, hello, getCompanionGoal: () => goal });
  t.after(() => server.stop());
  const address = await server.start();
  const map = JSON.parse((await request(address, '/api/v1/map')).body);
  assert.deepEqual(map.message.payload, { available: false, companionGoal: goal });
});

test('mission endpoint reports an unavailable snapshot without inventing mission state', async (t) => {
  const hello = createTrackerEfbHttpHello({ trackerVersion: 'v324', trackerVersionCode: 324 });
  const server = createTrackerEfbHttpServer({ host: '127.0.0.1', port: 0, hello });
  t.after(() => server.stop());
  const address = await server.start();
  const mission = JSON.parse((await request(address, '/api/v1/mission')).body);
  assert.deepEqual(mission.message.payload, { available: false });
});

test('mission endpoint preserves a bounded completed-run marker while reporting no active mission', async (t) => {
  const hello = createTrackerEfbHttpHello({ trackerVersion: 'v369', trackerVersionCode: 369 });
  const server = createTrackerEfbHttpServer({
    host: '127.0.0.1',
    port: 0,
    hello,
    getMissionSnapshot: () => ({
      available: false,
      lastControl: {
        schema: 'ga.mission-execution-control.v1',
        missionId: 'mission-finished',
        runId: 'run-finished',
        executionAuthority: 'tracker',
        phase: 'closed',
        flags: { closed: true }
      }
    })
  });
  t.after(() => server.stop());
  const address = await server.start();
  const mission = JSON.parse((await request(address, '/api/v1/mission')).body);
  assert.equal(mission.message.payload.available, false);
  assert.equal(mission.message.payload.lastControl.phase, 'closed');
  assert.equal(mission.message.payload.lastControl.runId, 'run-finished');
});

test('desktop hard reset is a token-gated loopback recovery command', async (t) => {
  const hello = createTrackerEfbHttpHello({ trackerVersion: 'v381', trackerVersionCode: 381 });
  const calls = [];
  const server = createTrackerEfbHttpServer({
    host: '127.0.0.1',
    port: 0,
    hello,
    desktopControlToken: 'desktop-control-test-token',
    hardResetMission: async payload => {
      calls.push(payload);
      return { ok: true, status: 'ok', hardReset: true, cloudMissionAvailable: true };
    }
  });
  t.after(() => server.stop());
  const address = await server.start();

  const rejected = await request(address, TRACKER_MISSION_HARD_RESET_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source: 'desktop' })
  });
  assert.equal(rejected.statusCode, 403);
  assert.equal(calls.length, 0);

  const accepted = await request(address, TRACKER_MISSION_HARD_RESET_PATH, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-GA-Tracker-Desktop-Control': 'desktop-control-test-token'
    },
    body: JSON.stringify({ source: 'desktop' })
  });
  assert.equal(accepted.statusCode, 200);
  const body = JSON.parse(accepted.body);
  assert.equal(body.message.type, 'tracker.mission.hard-reset');
  assert.equal(body.message.payload.hardReset, true);
  assert.deepEqual(calls, [{ source: 'desktop' }]);
});

test('map tile disk cache reports its size and clears only with the desktop control token', async (t) => {
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-http-tile-cache-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const hello = createTrackerEfbHttpHello({ trackerVersion: 'v641', trackerVersionCode: 641 });
  const server = createTrackerEfbHttpServer({
    host: '127.0.0.1',
    port: 0,
    hello,
    tileCacheDir: dir,
    desktopControlToken: 'desktop-control-test-token',
    fetchRemote: async () => ({ ok: true, status: 200,
      headers: { get: (name) => (String(name).toLowerCase() === 'content-type' ? 'image/png' : null) },
      arrayBuffer: async () => Buffer.from('png-tile') })
  });
  t.after(() => server.stop());
  const address = await server.start();
  const tile = await request(address, '/api/v1/map-tile/topo/8/133/88.png');
  assert.equal(tile.statusCode, 200);
  assert.equal(tile.headers['x-efb-tile-cache'], 'miss');
  // The disk write runs after the response. Poll the stats until it is counted
  // instead of a fixed 80 ms (too short under CPU load).
  const readStats = async () => JSON.parse((await request(address, TRACKER_MAP_TILE_CACHE_PATH)).body).message.payload;
  let stats = await readStats();
  for (let i = 0; i < 300 && stats.files < 1; i++) { await new Promise((resolve) => setTimeout(resolve, 10)); stats = await readStats(); }
  assert.equal(stats.enabled, true);
  assert.equal(stats.files, 1);
  assert.equal(stats.bytes, 8);
  const rejected = await request(address, TRACKER_MAP_TILE_CACHE_CLEAR_PATH, { method: 'POST' });
  assert.equal(rejected.statusCode, 403);
  assert.equal(fs.existsSync(path.join(dir, 'topo', '8', '133', '88.tile')), true);
  const cleared = await request(address, TRACKER_MAP_TILE_CACHE_CLEAR_PATH, { method: 'POST',
    headers: { 'X-GA-Tracker-Desktop-Control': 'desktop-control-test-token' } });
  assert.equal(cleared.statusCode, 200);
  const result = JSON.parse(cleared.body).message.payload;
  assert.equal(result.ok, true);
  assert.equal(result.removedFiles, 1);
  assert.equal(result.bytes, 0);
  assert.equal(fs.existsSync(dir), false);
});

test('map tiles are fetched once through the bounded loopback proxy and then cached', async (t) => {
  const hello = createTrackerEfbHttpHello({ trackerVersion: 'v333', trackerVersionCode: 333 });
  const logs = [];
  const requests = [];
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const server = createTrackerEfbHttpServer({
    host: '127.0.0.1',
    port: 0,
    hello,
    fetchRemote: async (url) => {
      requests.push(url);
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'image/png' },
        arrayBuffer: async () => png
      };
    },
    log: (line) => logs.push(line)
  });
  t.after(() => server.stop());
  const address = await server.start();
  const first = await request(address, '/api/v1/map-tile/topo/8/133/88.png');
  const second = await request(address, '/api/v1/map-tile/topo/8/133/88.png');
  assert.equal(first.statusCode, 200);
  assert.equal(first.headers['content-type'], 'image/png');
  assert.equal(first.headers['x-efb-tile-cache'], 'miss');
  assert.equal(second.headers['x-efb-tile-cache'], 'hit');
  assert.deepEqual(first.rawBody, png);
  assert.equal(requests.length, 1);
  assert.match(requests[0], /^https:\/\/[abc]\.tile\.opentopomap\.org\/8\/133\/88\.png$/);
  assert.equal(logs.some((line) => line.includes('EFB_TILE_PROXY_READY layer=topo')), true);
  assert.equal((await request(address, '/api/v1/map-tile/unknown/8/133/88.png')).statusCode, 404);
});

test('EFB HTTP server rejects non-loopback bind addresses', () => {
  const hello = createTrackerEfbHttpHello({ trackerVersion: 'v324', trackerVersionCode: 324 });
  assert.throws(() => createTrackerEfbHttpServer({ host: '0.0.0.0', hello }), /Loopback/);
});

test('loopback voice API deduplicates synthesis, streams audio and leases playback to one client', async (t) => {
  const hello = createTrackerEfbHttpHello({ trackerVersion: 'v363', trackerVersionCode: 363 });
  let providerCalls = 0;
  const voiceService = createTrackerVoiceService({
    provider: 'gemini',
    apiKey: 'server-test-secret',
    fetchRemote: async () => {
      providerCalls += 1;
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { data: Buffer.from('shared-pcm').toString('base64'), mimeType: 'audio/L16;rate=24000' } }] } }] }) };
    }
  });
  const server = createTrackerEfbHttpServer({ host: '127.0.0.1', port: 0, hello, voiceService });
  t.after(() => server.stop());
  const address = await server.start();
  const jobBody = JSON.stringify({
    effectId: 'mission-1:boarding',
    kind: 'boarding',
    text: 'Willkommen an Bord.',
    speaker: { gender: 'female' },
    cue: {
      id: 'boarding_pax',
      variantSeed: boardingVoiceCore.boardingCueVariantSeed('boarding_pax', 'boarding:mission-1'),
      gain: 0.38
    }
  });

  const rejected = await request(address, '/api/v1/voice/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://malicious.example' },
    body: jobBody
  });
  assert.equal(rejected.statusCode, 403);

  const created = await request(address, '/api/v1/voice/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://inherjer.github.io' },
    body: jobBody
  });
  assert.equal(created.statusCode, 202);
  assert.equal(JSON.parse(created.body).message.type, 'voice.job');
  const duplicate = await request(address, '/api/v1/voice/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: `http://127.0.0.1:${address.port}` },
    body: jobBody
  });
  assert.ok([200, 202].includes(duplicate.statusCode));

  await voiceService.wait('mission-1:boarding');
  assert.equal(providerCalls, 1);
  const job = await request(address, '/api/v1/voice/jobs/mission-1%3Aboarding');
  assert.equal(JSON.parse(job.body).message.payload.status, 'ready');
  assert.equal(job.body.includes('server-test-secret'), false);
  const nextBeforeClaim = JSON.parse((await request(address, '/api/v1/voice/playback/next')).body).message.payload;
  assert.equal(nextBeforeClaim.available, true);
  assert.equal(nextBeforeClaim.job.effectId, 'mission-1:boarding');
  const audio = await request(address, '/api/v1/voice/jobs/mission-1%3Aboarding/audio');
  assert.equal(audio.statusCode, 200);
  assert.equal(audio.headers['content-type'], 'audio/wav');
  assert.equal(audio.rawBody.subarray(-10).toString(), 'shared-pcm');
  const cue = await request(address, '/api/v1/voice/jobs/mission-1%3Aboarding/cue');
  assert.equal(cue.statusCode, 200);
  assert.equal(cue.headers['content-type'], 'audio/mpeg');
  assert.ok(cue.rawBody.length > 0);

  const claimA = await request(address, '/api/v1/voice/playback/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ effectId: 'mission-1:boarding', clientId: 'efb-a' })
  });
  assert.equal(JSON.parse(claimA.body).message.payload.claimed, true);
  const claimB = await request(address, '/api/v1/voice/playback/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ effectId: 'mission-1:boarding', clientId: 'toolbar-b' })
  });
  assert.equal(JSON.parse(claimB.body).message.payload.reason, 'owned');
  const release = await request(address, '/api/v1/voice/playback/release', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ effectId: 'mission-1:boarding', clientId: 'efb-a', completed: true })
  });
  assert.equal(JSON.parse(release.body).message.payload.completed, true);
  assert.equal(JSON.parse((await request(address, '/api/v1/voice/playback/next')).body).message.payload.available, false);
});

test('switching the last cockpit view off vector closes the renderer and preserves cached tiles', { timeout: 10000 }, async (t) => {
  const rendered = { complete: true, tiles: Array(16).fill('AQID') };
  let finishBlock;
  let resolveDrawing;
  const drawing = new Promise(resolve => { resolveDrawing = resolve; });
  let resolveDestroyed;
  const destroyed = new Promise(resolve => { resolveDestroyed = resolve; });
  let starts = 0;
  class BrowserWindow {
    constructor() {
      starts++;
      this.webContents = {
        setFrameRate() {},
        setWindowOpenHandler() {},
        on() {},
        executeJavaScript(script) {
          if (!script.startsWith('window.gaVectorRenderBlock')) return Promise.resolve(true);
          if (script.includes('(10, 8,')) {
            return new Promise(resolve => {
              finishBlock = () => resolve(rendered);
              resolveDrawing();
            });
          }
          return Promise.resolve(rendered);
        }
      };
    }
    loadFile() {}
    isDestroyed() { return false; }
    destroy() { resolveDestroyed(); }
  }
  const renderer = createVectorTileRenderer({ BrowserWindow });
  const renderEndpoint = await renderer.start();
  t.after(() => renderer.close());
  const cockpitControl = createTrackerCockpitControl();
  const hello = createTrackerEfbHttpHello({ trackerVersion: 'v656', trackerVersionCode: 656 });
  const tracker = createTrackerEfbHttpServer({ host: '127.0.0.1', port: 0, hello, cockpitControl, renderEndpoint });
  const address = await tracker.start();
  t.after(() => tracker.stop());
  const efb = cockpitControl.register({ clientId: 'efb-map', role: 'efb' });
  const toolbar = cockpitControl.register({ clientId: 'toolbar-map', role: 'toolbar' });
  const report = (view, active, revision) => request(address, '/api/v1/map-render/view', {
    method: 'POST',
    body: JSON.stringify({ sessionId: view.session.sessionId, sessionToken: view.sessionToken, active, revision })
  });
  const tilePath = '/api/v1/map-tile/vfr-vector/10/4/4.png';
  assert.equal((await report(efb, true, 1)).statusCode, 200);
  assert.equal((await report(toolbar, true, 1)).statusCode, 200);
  assert.equal((await request(address, tilePath)).statusCode, 200);
  assert.equal(starts, 1);
  assert.equal((await report(efb, false, 2)).statusCode, 200);
  assert.equal(await Promise.race([destroyed.then(() => true), delay(850, false)]), false);

  const pendingTile = request(address, '/api/v1/map-tile/vfr-vector/10/8/4.png');
  await drawing;
  assert.equal((await report(toolbar, false, 2)).statusCode, 200);
  assert.equal((await report(toolbar, true, 1)).statusCode, 200);
  assert.equal(await Promise.race([destroyed.then(() => true), delay(850, false)]), false);
  finishBlock();
  assert.equal((await pendingTile).statusCode, 200);
  assert.equal(await Promise.race([destroyed.then(() => true), delay(3000, false, { ref: false })]), true);
  assert.equal((await request(address, tilePath)).statusCode, 200);
  assert.equal(starts, 1);
});

test('cockpit sessions synchronize device presence while mission intents remain revision-bound and read-only', async (t) => {
  const hello = createTrackerEfbHttpHello({ trackerVersion: 'v363', trackerVersionCode: 363 });
  const cockpitControl = createTrackerCockpitControl({
    idFactory: () => 'session-one',
    tokenFactory: () => 'protected-token',
    getMissionRun: () => ({
      missionId: 'mission-a',
      runId: 'run-a',
      authority: 'tracker',
      revision: 4,
      phase: 'boarding'
    })
  });
  const server = createTrackerEfbHttpServer({ host: '127.0.0.1', port: 0, hello, cockpitControl });
  t.after(() => server.stop());
  const address = await server.start();
  const trustedHeaders = { 'Content-Type': 'application/json', Origin: 'https://inherjer.github.io' };

  const registeredResponse = await request(address, '/api/v1/cockpit/sessions', {
    method: 'POST',
    headers: trustedHeaders,
    body: JSON.stringify({ clientId: 'toolbar-one', role: 'toolbar', audioPlaybackEnabled: true })
  });
  assert.equal(registeredResponse.statusCode, 200);
  const registered = JSON.parse(registeredResponse.body).message.payload;
  assert.equal(registered.session.role, 'toolbar');
  assert.equal(registered.sessionToken, 'protected-token');

  const publicSessions = JSON.parse((await request(address, '/api/v1/cockpit/sessions')).body).message.payload;
  assert.equal(publicSessions.activeCount, 1);
  assert.equal(publicSessions.audioPlaybackCandidates, 1);
  assert.doesNotMatch(JSON.stringify(publicSessions), /protected-token/);

  const envelope = { sessionId: registered.session.sessionId, sessionToken: registered.sessionToken };
  const heartbeat = await request(address, '/api/v1/cockpit/sessions/heartbeat', {
    method: 'POST',
    headers: trustedHeaders,
    body: JSON.stringify({ ...envelope, audioPlaybackEnabled: false })
  });
  assert.equal(heartbeat.statusCode, 200);
  assert.equal(JSON.parse(heartbeat.body).message.payload.session.audioPlaybackEnabled, false);

  const intentBody = {
    ...envelope,
    commandId: 'intent-one',
    intent: 'confirm_load',
    missionId: 'mission-a',
    runId: 'run-a',
    expectedRevision: 4,
    payload: { cargoId: 'cargo-one' }
  };
  const blocked = await request(address, '/api/v1/mission/intents', {
    method: 'POST',
    headers: trustedHeaders,
    body: JSON.stringify(intentBody)
  });
  assert.equal(blocked.statusCode, 423);
  assert.equal(JSON.parse(blocked.body).message.payload.error, 'mission_intents_read_only');
  const duplicate = await request(address, '/api/v1/mission/intents', {
    method: 'POST',
    headers: trustedHeaders,
    body: JSON.stringify(intentBody)
  });
  assert.equal(JSON.parse(duplicate.body).message.payload.duplicate, true);

  const stale = await request(address, '/api/v1/mission/intents', {
    method: 'POST',
    headers: trustedHeaders,
    body: JSON.stringify({ ...intentBody, commandId: 'intent-stale', expectedRevision: 3 })
  });
  assert.equal(stale.statusCode, 409);
  assert.equal(JSON.parse(stale.body).message.payload.error, 'mission_revision_conflict');

  const rejectedOrigin = await request(address, '/api/v1/cockpit/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://attacker.invalid' },
    body: JSON.stringify({ clientId: 'bad', role: 'web' })
  });
  assert.equal(rejectedOrigin.statusCode, 403);
});

test('audio configuration is shared locally, rejects stale writes and foreign origins', async t => {
  const { createAudioControl } = require('./tracker-audio-control-core');
  const audioControl = createAudioControl();
  const server = createTrackerEfbHttpServer({ port: 0,
    hello: createTrackerEfbHttpHello({ trackerVersion: 'v387', trackerVersionCode: 387 }), audioControl });
  t.after(() => server.stop());
  const address = await server.start();
  const current = await request(address, '/api/v1/audio/settings');
  assert.equal(JSON.parse(current.body).audio.target.mode, 'pc');
  const options = { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://inherjer.github.io' },
    body: JSON.stringify({ expectedRevision: 0, target: { mode: 'app', deviceId: 'phone' } }) };
  assert.equal((await request(address, '/api/v1/audio/settings', options)).statusCode, 200);
  assert.equal((await request(address, '/api/v1/audio/settings', options)).statusCode, 409);
  assert.equal((await request(address, '/api/v1/audio/settings', { ...options,
    headers: { ...options.headers, Origin: 'https://untrusted.example' } })).statusCode, 403);
  const status = JSON.parse((await request(address, '/api/v1/status')).body);
  assert.equal(status.message.payload.audio.target.deviceId, 'phone');
});

test('PC playback requires the Desktop token on both audio endpoints', async t => {
  const { createAudioControl } = require('./tracker-audio-control-core');
  const audioControl = createAudioControl();
  const voiceService = createTrackerVoiceService({ audioControl });
  voiceService.request({ effectId: 'cargo:pc-token', kind: 'cargo', cue: { id: 'cargo_load' } });
  const server = createTrackerEfbHttpServer({ port: 0,
    hello: createTrackerEfbHttpHello({ trackerVersion: 'v387', trackerVersionCode: 387 }),
    audioControl, voiceService, desktopControlToken: 'desktop-test-secret' });
  t.after(() => server.stop());
  const address = await server.start();
  const body = JSON.stringify({ action: 'claim', clientId: 'pc-player', deviceId: 'pc', effectId: 'cargo:pc-token' });
  const options = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body };
  assert.equal((await request(address, '/api/v1/audio/playback', options)).statusCode, 403);
  assert.equal((await request(address, '/api/v1/voice/playback/claim', options)).statusCode, 403);
  const result = await request(address, '/api/v1/audio/playback', { ...options,
    headers: { ...options.headers, 'X-GA-Tracker-Desktop-Control': 'desktop-test-secret' } });
  assert.equal(result.statusCode, 200);
  assert.equal(JSON.parse(result.body).claimed, true);
});

test('central PC audio works on Stable and requires enabled execution plus an updated Desktop parent', () => {
  const gateSource = trackerSource.slice(trackerSource.indexOf('const TRACKER_RUNTIME_CHANNEL ='), trackerSource.indexOf('const TRACKER_PROTOCOL_HELLO ='));
  const evaluate = new Function('process', 'missionExecutionCore', gateSource + ';return { enabled: TRACKER_AUDIO_OUTPUT_ENABLED, capabilities: TRACKER_EXECUTION_CAPABILITIES };');
  const ready = { TRACKER_AUTHORITY_READY: true };
  const current = { VFR_MULTITOOL_TRACKER_CHANNEL: 'alpha', VFR_MULTITOOL_APT_EXECUTION: '1', VFR_MULTITOOL_DESKTOP_CONTROL_TOKEN: 'token', VFR_MULTITOOL_DESKTOP_AUDIO_PLAYER: '1' };
  assert.equal(evaluate({ env: current }, ready).enabled, true);
  assert.equal(evaluate({ env: { ...current, VFR_MULTITOOL_TRACKER_CHANNEL: 'stable', VFR_MULTITOOL_APT_EXECUTION: '0' } }, ready).enabled, true);
  assert.ok(evaluate({ env: current }, ready).capabilities.includes('audio.output.v1'));
  assert.equal(evaluate({ env: current }, ready).capabilities.includes('navigation.warnings.v1'), false, 'old Desktop keeps local warnings');
  assert.ok(evaluate({ env: { ...current, VFR_MULTITOOL_DESKTOP_NAVIGATION_PLAYER: '1' } }, ready).capabilities.includes('navigation.warnings.v1'));
  for (const override of [{ VFR_MULTITOOL_MISSION_EXECUTION_DEBUG_DISABLED: '1' }, { VFR_MULTITOOL_DESKTOP_AUDIO_PLAYER: '' }, { VFR_MULTITOOL_DESKTOP_CONTROL_TOKEN: '' }]) {
    const state = evaluate({ env: { ...current, ...override } }, ready);
    assert.equal(state.enabled, false);
    assert.equal(state.capabilities.includes('audio.output.v1'), false);
  }
});

test('local profile data keeps status codes, cancellation and origin checks outside telemetry', async t => {
  let lastSignal;
  const server = createTrackerEfbHttpServer({ host: '127.0.0.1', port: 0, hello:createTrackerEfbHttpHello({trackerVersion:'v398',trackerVersionCode:398}),
    profileData: {
      terrain: async (points, options) => { lastSignal=options.signal; return points.map(p=>({...p,elevFt:100})); },
      navpoints: async () => [{lat:48,lng:7,name:'RPP Süd',rppAirportIcao:'EDTL'}],
      resource: async () => { throw new Error('navigation_data_http_429'); }
    }
  });
  const address=await server.start();t.after(()=>server.stop());
  const send=(body,origin)=>request(address,'/api/v1/profile-data',{method:'POST',headers:{'Content-Type':'application/json',...(origin?{Origin:origin}:{})},body:JSON.stringify(body)});
  const result=await send({kind:'terrain',points:[{lat:48,lon:7,distNM:0}]});
  assert.equal(result.statusCode,200);assert.equal(JSON.parse(result.body)[0].elevFt,100);assert.ok(lastSignal);
  assert.equal((await send({kind:'resource',url:'./airports.json'})).statusCode,429);
  const nav=await send({kind:'navpoints',points:[{lat:48,lon:7,distNM:0},{lat:49,lon:8,distNM:0}]});
  assert.equal(nav.statusCode,200);assert.equal(JSON.parse(nav.body)[0].rppAirportIcao,'EDTL');
  assert.equal((await send({kind:'navpoints',points:[]},'https://untrusted.example')).statusCode,403);
  assert.equal((await send({kind:'command'})).statusCode,400);
  assert.equal((await send({kind:'terrain',points:[]},'https://untrusted.example')).statusCode,403);
});

test('local breadcrumb session remains stable across polls and changes with the server lifetime', async t => {
  let snapshot = { lat:48,lon:7,alt:800 };
  const options = {port:0,hello:createTrackerEfbHttpHello({trackerVersion:'v398',trackerVersionCode:398}),getSnapshot:()=>snapshot};
  const first=createTrackerEfbHttpServer(options),second=createTrackerEfbHttpServer(options);
  t.after(async()=>{await first.stop();await second.stop();});
  const a=await first.start(),b=await second.start();
  const payload=async(address)=>JSON.parse((await request(address,'/api/v1/snapshot')).body).message.payload;
  const initial=await payload(a);assert.match(initial.viewSessionId,/^[a-f0-9]{32}$/);
  assert.equal((await payload(a)).viewSessionId,initial.viewSessionId);
  assert.notEqual((await payload(b)).viewSessionId,initial.viewSessionId);
  snapshot=null;const stopped=await payload(a);
  assert.equal(stopped.available,false);assert.equal(stopped.viewSessionId,initial.viewSessionId);
});

test('local Terrain Avoid endpoint serves images and rejects out-of-range or arbitrary resource paths', async t => {
  const calls = [];
  const server = createTrackerEfbHttpServer({ port:0,hello:createTrackerEfbHttpHello({trackerVersion:'v398',trackerVersionCode:398}),
    profileData:{terrainTile:async(...coords)=>{calls.push(coords);if(coords[0]===0)throw Error('offline');return Buffer.from('fixture png');}}
  });
  t.after(()=>server.stop());const address=await server.start();
  const image=await request(address,'/api/v1/terrain-tiles/13/4321/2850.png');
  assert.equal(image.statusCode,200);assert.equal(image.headers['content-type'],'image/png');
  assert.equal(image.body,'fixture png');assert.deepEqual(calls,[[13,4321,2850]]);
  for(const path of ['14/0/0.png','2/4/0.png','2/0/4.png','-1/0/0.png','https://example.org']) {
    assert.equal((await request(address,'/api/v1/terrain-tiles/'+path)).statusCode,400);
  }
  assert.equal(calls.length,1);
  assert.equal((await request(address,'/api/v1/terrain-tiles/0/0/0.png')).statusCode,502);
  assert.equal((await request(address,'/api/v1/snapshot')).statusCode,200);
});

test('cockpit tools use the authenticated local endpoint, outside mission authority', async t => {
  const calls=[];
  const cockpitControl=createTrackerCockpitControl({executeTool:async request=>{calls.push(request);return {ok:true,status:'ok',snapshot:{payloadWeightLbs:42}};}});
  const server=createTrackerEfbHttpServer({host:'127.0.0.1',port:0,hello:createTrackerEfbHttpHello({trackerVersion:'v400',trackerVersionCode:400,runtimeChannel:'alpha'}),cockpitControl});t.after(()=>server.stop());
  const address=await server.start(),headers={'Content-Type':'application/json',Origin:'https://inherjer.github.io'};
  const post=body=>request(address,'/api/v1/cockpit/tools',{method:'POST',headers,body:JSON.stringify(body)});
  assert.equal((await post({intent:'read_payload',commandId:'p'})).statusCode,401);
  const registration=cockpitControl.register({role:'efb',clientId:'tools'});
  const body={sessionId:registration.session.sessionId,sessionToken:registration.sessionToken,intent:'read_payload',commandId:'p'};
  const result=await post(body);assert.equal(result.statusCode,200);assert.equal(JSON.parse(result.body).message.payload.snapshot.payloadWeightLbs,42);
  await post(body);assert.equal(calls.length,1);
  assert.equal((await request(address,'/api/v1/cockpit/tools',{method:'POST',headers:{...headers,Origin:'https://untrusted.example'},body:JSON.stringify(body)})).statusCode,403);
  assert.equal(calls.length,1);
});

test('local flight requests wake on source samples, coalesce slow views and leave other endpoints responsive', async t => {
  let snapshot = {lat:48,lon:8,alt:900,capturedAt:1};
  const server=createTrackerEfbHttpServer({port:0,
    hello:createTrackerEfbHttpHello({trackerVersion:'v398',trackerVersionCode:398}),getSnapshot:()=>snapshot});
  t.after(()=>server.stop());const address=await server.start();
  const initial=JSON.parse((await request(address,'/api/v1/snapshot')).body).message.payload;
  assert.equal(initial.localRevision,0);
  let received=false;
  const pending=request(address,'/api/v1/snapshot?after=0').then(value=>{received=true;return value;});
  await new Promise(resolve=>setTimeout(resolve,25));assert.equal(received,false,'unchanged source must not busy-poll');
  assert.equal((await request(address,'/api/v1/status')).statusCode,200);
  const before=Date.now();snapshot={...snapshot,lat:48.01,capturedAt:2};server.notifyFlight();
  const next=JSON.parse((await pending).body).message.payload;
  assert.equal(next.lat,48.01);assert.equal(next.localRevision,1);
  assert.ok(Date.now()-before<500,'source update does not wait another 500ms');
  // A view that missed frames receives just the newest one.
  for(let i=0;i<10;i++){snapshot={...snapshot,capturedAt:3+i};server.notifyFlight();}
  const latest=JSON.parse((await request(address,'/api/v1/snapshot?after=1')).body).message.payload;
  assert.equal(latest.capturedAt,12);assert.equal(latest.localRevision,11);
  const offline=request(address,'/api/v1/snapshot?after=11');
  await new Promise(resolve=>setTimeout(resolve,10));snapshot=null;server.notifyFlight();
  assert.equal(JSON.parse((await offline).body).message.payload.available,false);
});

test('intent ACK includes current presentation; projection errors cannot revoke a committed action', async t => {
  let revision = 1, broken = false;
  const logs = [];
  const server = createTrackerEfbHttpServer({ host: '127.0.0.1', port: 0,
    hello: createTrackerEfbHttpHello({ trackerVersion: 'v421', trackerVersionCode: 421 }),
    log: value => logs.push(value),
    cockpitControl: { submitIntent: async request => {
      assert.equal(request.deferEffects, true);
      revision++;
      return { ok: true, status: 'ok', activeRun: { revision } };
    } },
    getMissionSnapshot: () => {
      if (broken) throw new Error('projection test');
      return { control: { authorityRevision: revision }, view: { cargo: { state: 'loaded' } } };
    }
  });
  t.after(() => server.stop());
  const address = await server.start();
  const send = () => request(address, '/api/v1/mission/intents', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://inherjer.github.io' },
    body: JSON.stringify({ commandId: 'cargo-test', intent: 'set_manifest_item' }) });
  const first = JSON.parse((await send()).body).message.payload;
  assert.equal(first.ok, true);
  assert.equal(first.missionSnapshot.available, true);
  assert.equal(first.missionSnapshot.control.authorityRevision, 2);
  broken = true;
  const second = JSON.parse((await send()).body).message.payload;
  assert.equal(second.ok, true);
  assert.equal(second.activeRun.revision, 3);
  assert.equal(second.missionSnapshot, undefined);
  assert.ok(logs.some(line => line.includes('MISSION_INTENT_PROJECTION_ERROR')));
  assert.ok(logs.some(line => /MISSION_INTENT_HTTP.*submitMs=\d+ projectionMs=\d+/.test(line)));
});


test('rejected stale intent includes authoritative snapshot in its conflict response', async t => {
  const server = createTrackerEfbHttpServer({ host: '127.0.0.1', port: 0,
    hello: createTrackerEfbHttpHello({ trackerVersion: 'v423', trackerVersionCode: 423 }),
    cockpitControl: { submitIntent: async () => ({ ok: false, status: 'conflict', error: 'mission_revision_conflict' }) },
    getMissionSnapshot: () => ({ control: { authorityRevision: 42 } })
  });
  t.after(() => server.stop());
  const address = await server.start();
  const reply = await request(address, '/api/v1/mission/intents', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://inherjer.github.io' },
    body: JSON.stringify({ commandId: 'reset', intent: 'abort_mission' }) });
  assert.equal(reply.statusCode, 409);
  assert.equal(JSON.parse(reply.body).message.payload.missionSnapshot.control.authorityRevision, 42);
});

test('UI visibility survives the local API and reaches the existing status stream', async t => {
  const {createDisplaySettingsControl}=require('./tracker-efb-display-settings');
  let config={};
  const displayControl=createDisplaySettingsControl({readConfig:()=>config,writeConfig(next){config=next;return true;}});
  const server=createTrackerEfbHttpServer({port:0,displayControl,hello:createTrackerEfbHttpHello({trackerVersion:'v488',trackerVersionCode:488})});
  t.after(()=>server.stop());const address=await server.start();
  const saved=await request(address,'/api/v1/display/settings',{method:'POST',body:JSON.stringify({ui:{telemetry:false,currentInfo:false,profileMode:'ROUTE'}})});
  assert.equal(saved.statusCode,200);
  const status=JSON.parse((await request(address,'/api/v1/status')).body).message.payload;
  assert.equal(status.display.ui.telemetry,false);assert.equal(status.display.ui.currentInfo,false);assert.equal(status.display.ui.profileMode,'ROUTE');
  assert.equal(status.display.uiRevision,JSON.parse(saved.body).display.uiRevision);
});

test('NAVCOM settings use bounded loopback-only commands and return before cloud work', async t => {
  let mode = 'off';
  const navcomPreferences = {state:()=>({mode,pending:false}),refresh:()=>new Promise(()=>{}),update:value=>{
    if (!['off','direct','select'].includes(value)) return {ok:false,error:'invalid_navcom_mode'};
    mode=value;return {ok:true,mode,pending:true};
  }};
  const server=createTrackerEfbHttpServer({port:0,navcomPreferences,hello:createTrackerEfbHttpHello({trackerVersion:'v558',trackerVersionCode:558})});
  t.after(()=>server.stop());const address=await server.start();
  const send=(value,origin)=>request(address,'/api/v1/navcom/settings',{method:'POST',headers:{Origin:origin||'http://127.0.0.1'},body:JSON.stringify({mode:value})});
  assert.equal((await send('direct')).statusCode,200);
  assert.equal(JSON.parse((await request(address,'/api/v1/navcom/settings')).body).mode,'direct');
  assert.equal((await send('select','https://untrusted.example')).statusCode,403);
  assert.equal((await send('invalid')).statusCode,400);
  assert.equal(mode,'direct');
});

test('desktop shutdown is token-gated, answers first and then signs off', async (t) => {
  const hello = createTrackerEfbHttpHello({ trackerVersion: 'v610', trackerVersionCode: 610 });
  let calls = 0;
  const server = createTrackerEfbHttpServer({
    host: '127.0.0.1', port: 0, hello,
    desktopControlToken: 'desktop-control-test-token',
    shutdown: async () => { calls += 1; }
  });
  t.after(() => server.stop());
  const address = await server.start();
  const rejected = await request(address, '/api/v1/tracker/shutdown', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(rejected.statusCode, 403);
  const accepted = await request(address, '/api/v1/tracker/shutdown', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GA-Tracker-Desktop-Control': 'desktop-control-test-token' }, body: '{}'
  });
  assert.equal(accepted.statusCode, 202);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 1);
});

test('foreign websites cannot read mission, position or sessions from the loopback server', async t => {
  const { isAllowedRequestOrigin } = require('./tracker-efb-http-server');
  const server = createTrackerEfbHttpServer({
    host: '127.0.0.1', port: 0,
    hello: createTrackerEfbHttpHello({ trackerVersion: 'v642', trackerVersionCode: 642 }),
    getStatus: () => ({ relayConnected: true }),
    getSnapshot: () => ({ capturedAt: 2, lat: 48.1, lon: 11.5 }),
    getMissionSnapshot: () => ({ version: 1, missionId: 'm', state: 'active', active: true })
  });
  t.after(() => server.stop());
  const address = await server.start();
  const read = origin => request(address, '/api/v1/mission', origin ? { headers: { Origin: origin } } : {});
  assert.equal((await read()).statusCode, 200, 'EFB/Toolbar same-origin GETs carry no Origin');
  assert.equal((await read('http://127.0.0.1:47123')).statusCode, 200);
  assert.equal((await read('https://inherjer.github.io')).statusCode, 200, 'the App keeps reading');
  for (const origin of ['https://evil.example', 'http://192.168.1.5', 'null']) {
    const result = await read(origin);
    assert.equal(result.statusCode, 403, origin);
    assert.doesNotMatch(result.body, /missionId/);
  }
  assert.equal((await request(address, '/api/v1/snapshot', { headers: { Origin: 'https://evil.example' } })).statusCode, 403);
  assert.equal(isAllowedRequestOrigin({ headers: { origin: 'coui://html_ui' } }), true, 'sim panels keep working');
  assert.equal(isAllowedRequestOrigin({ headers: { origin: 'file://' } }), true);
});

test('intercom recording passes only the desktop microphone measurements on to the tracker (07.12.2026)', async (t) => {
  const hello = createTrackerEfbHttpHello({ trackerVersion: 'v685', trackerVersionCode: 685 });
  const calls = [];
  const server = createTrackerEfbHttpServer({ host: '127.0.0.1', port: 0, hello, desktopControlToken: 'desktop-control-test-token',
    paxSpeech: async (audio, options) => { calls.push({ bytes: audio.length, options }); return { ok: true }; } });
  t.after(() => server.stop());
  const address = await server.start();
  const send = (mic, captured) => request(address, '/api/v1/pax/speech', { method: 'POST',
    headers: { 'Content-Type': 'audio/wav', 'X-GA-Tracker-Desktop-Control': 'desktop-control-test-token', ...(mic ? { 'X-GA-Pax-Mic': mic } : {}), ...(captured ? { 'X-GA-Pax-Captured': captured } : {}) },
    body: Buffer.alloc(2000) });
  assert.equal((await send('wait=840;cold=1')).statusCode, 200);
  assert.deepEqual(calls[0].options, { test: false, mic: { waitMs: 840, cold: true } });
  await send('wait=abc;cold=1');
  await send(null);
  assert.deepEqual(calls[1].options, { test: false }, 'anything but plain numbers is ignored');
  assert.deepEqual(calls[2].options, { test: false }, 'older desktop apps send nothing');
  await send(null,'1234567890123');
  assert.deepEqual(calls[3].options, { test:false, capturedAt:1234567890123 });
});

test('EFB companion control uses trusted audio origin and does not change audio settings',async t=>{
  const audioControl=require('./tracker-audio-control-core').createAudioControl();
  const calls=[];
  const companion={control(command){ calls.push(command);return {ok:true,companion:{mode:'off'}}; }};
  const server=createTrackerEfbHttpServer({port:0,hello:createTrackerEfbHttpHello({trackerVersion:'v706',trackerVersionCode:706}),
    audioControl,voiceService:{},companion});
  t.after(()=>server.stop());
  const address=await server.start();
  const command={action:'companion_control',mode:'off',version:2,instance:'example',clientId:'efb',deviceId:'tablet'};
  const send=Origin=>request(address,'/api/v1/audio/playback',{method:'POST',
    headers:{Origin,'Content-Type':'application/json'},body:JSON.stringify(command)});
  assert.equal((await send('https://untrusted.example')).statusCode,403);
  const result=await send('https://inherjer.github.io');
  assert.equal(result.statusCode,200);
  assert.equal(JSON.parse(result.body).companion.mode,'off');
  assert.deepEqual(calls,[command]);
  assert.equal(audioControl.snapshot().revision,0);
});

test('companion memory audio requires desktop credentials and cannot follow an output switch',async t=>{
  const audioControl=require('./tracker-audio-control-core').createAudioControl();
  const voiceService=require('./tracker-voice-service').createTrackerVoiceService({audioControl});
  const server=createTrackerEfbHttpServer({port:0,hello:createTrackerEfbHttpHello({trackerVersion:'v706',trackerVersionCode:706}),
    audioControl,voiceService,desktopControlToken:'test-pc-token'});
  t.after(()=>server.stop());
  const address=await server.start();
  const controller=new AbortController();
  t.after(()=>controller.abort());
  const effectId='companion:private';
  const playing=voiceService.playCompanion({effectId,privateAudio:true,body:Buffer.from('test'),contentType:'audio/wav'},controller.signal);
  const url='/api/v1/voice/jobs/'+encodeURIComponent(effectId)+'/audio';
  const desktop={headers:{'X-GA-Tracker-Desktop-Control':'test-pc-token'}};
  assert.equal((await request(address,url)).statusCode,404);
  assert.equal((await request(address,url,desktop)).statusCode,200);
  assert.equal(voiceService.getAudio(effectId),null);
  audioControl.update({expectedRevision:0,target:{mode:'app',deviceId:'phone'}});
  assert.equal((await request(address,url,desktop)).statusCode,404);
  assert.equal(await playing,false);
});

test('desktop sends press before WAV, only authorized PC polls refresh the activity state',async t=>{
  const {TrackerProcess}=require('./desktop/lib/tracker-process');
  const audioControl=require('./tracker-audio-control-core').createAudioControl();
  const voiceService=createTrackerVoiceService({audioControl});
  const companion=require('./tracker-companion-intercom').createCompanionIntercom({
    pilotId:'synthetic',readRun:()=>null,output:voiceService
  });
  const token='desktop-control-test-token';
  const server=createTrackerEfbHttpServer({host:'127.0.0.1',port:0,
    hello:createTrackerEfbHttpHello({trackerVersion:'v708',trackerVersionCode:708}),
    desktopControlToken:token,audioControl,voiceService,companion});
  t.after(()=>server.stop());
  const address=await server.start();
  const state={recording:true,held:false,programs:['private']};
  const tracker=new TrackerProcess({electronApp:{},getPaxActivity:()=>state});
  tracker.localControlPort=address.port;
  tracker.child={};
  tracker.desktopControlToken=token;
  assert.equal((await request(address,'/api/v1/pax/activity',{method:'POST',
    headers:{'X-GA-Pax-Activity':tracker.activityHeaders()['X-GA-Pax-Activity']}})).statusCode,403);
  assert.equal(companion.activity.snapshot().recording,undefined);
  assert.equal(await tracker.notifyPaxActivity(),true);
  assert.equal(companion.activity.snapshot().recording,true);
  assert.equal(companion.activity.snapshot().radioHold,false);
  state.recording=false;state.held=true;
  const result=await tracker.audioRequest('playback',{action:'next',clientId:'desktop'});
  assert.equal(result.available,false);
  assert.equal(companion.activity.snapshot().radioHold,true);
  assert.doesNotMatch(JSON.stringify(tracker.activityHeaders()),/private/);
  state.held=false;
  tracker.desktopControlToken='wrong';
  await tracker.audioRequest('settings');
  assert.equal(companion.activity.snapshot().radioHold,true);
  assert.equal(await tracker.notifyPaxActivity(),false);
  assert.equal(companion.activity.snapshot().radioHold,true);
  tracker.desktopControlToken=token;
  await tracker.audioRequest('settings');
  assert.equal(companion.activity.snapshot().radioHold,false);
  state.held=true;
  await tracker.audioRequest('settings');
  assert.equal(companion.activity.snapshot().radioHold,true);
  state.held=false;
  assert.equal(await tracker.notifyPaxActivity(),true);
  assert.equal(companion.activity.snapshot().radioHold,false);
});

test('desktop mission speech still reaches the EFB HTTP server after companion startup throws', async t=>{
  const source=fs.readFileSync(require.resolve('./tracker.js'),'utf8');
  const start=source.indexOf('const missionSpeechOptions = {');
  const end=source.indexOf('_efbHttpServer = createTrackerEfbHttpServer(',start);
  assert.ok(start>0 && end>start);
  const logs=[],submitted=[];
  // Run the production setup with a failing constructor. Use real HTTP and
  // mission speech routing, with synthetic transcription and mission authority.
  const setup={
    trackerCompanion:null,missionPaxTurn:null,syncId:'pilot',TRACKER_COMPANION_SUPPORTED:true,
    voiceCredentials:null,TRACKER_DATA_DIR:'unused',TRACKER_APT_EXECUTION_ENABLED:true,
    writeDebugLog:()=>{},debugLog:line=>logs.push(line),createMissionVoiceLanguage:()=>()=>'de',
    trackerVoiceService:{transcribe:async()=>({ok:true,text:'Wie lange noch?'})},
    missionAuthorityManager:{
      getActiveRun:()=>({missionId:'flight',runId:'test',revision:7}),
      getPublicSnapshot:()=>({execution:{allowedActions:['pax_eta']}})
    },
    trackerCockpitControl:{submitTrustedIntent:async command=>{submitted.push(command);return {ok:true};}},
    require:name=>name==='./tracker-companion-intercom'
      ? {createCompanionIntercom(){throw Error('fixture_failure');}} : require(name)
  };
  const handler=require('node:vm').runInNewContext(source.slice(start,end)+'\npaxSpeechHandler',setup);
  assert.ok(logs.some(line=>line.includes('COMPANION_START_ERROR error=fixture_failure')));
  assert.equal(setup.trackerCompanion,null);
  const server=createTrackerEfbHttpServer({host:'127.0.0.1',port:0,
    hello:createTrackerEfbHttpHello({trackerVersion:'v706',trackerVersionCode:706}),
    desktopControlToken:'desktop-control-test-token',paxSpeech:handler,companion:setup.trackerCompanion});
  t.after(()=>server.stop());
  const address=await server.start();
  const response=await request(address,'/api/v1/pax/speech',{method:'POST',
    headers:{'Content-Type':'audio/wav','X-GA-Tracker-Desktop-Control':'desktop-control-test-token'},
    body:require('./tracker-voice-service').pcmToWav(Buffer.alloc(32000,4),16000)});
  assert.equal(response.statusCode,200);
  assert.equal(submitted.length,1);
  assert.equal(submitted[0].intent,'pax_eta');
  assert.equal(submitted[0].runId,'test');
});

test('colored Terrain Avoid tiles: integer altitude parameters only, rendered by the tracker', async t => {
  const calls = [];
  const server = createTrackerEfbHttpServer({ port:0,hello:createTrackerEfbHttpHello({trackerVersion:'v398',trackerVersionCode:398}),
    profileData:{terrainAvoidTile:async(...args)=>{calls.push(args);return Buffer.from('colored png');}}
  });
  t.after(()=>server.stop());const address=await server.start();
  const image=await request(address,'/api/v1/terrain-avoid-tiles/15/17000/11400.png?alt=4500&warn=500&safe=1000');
  assert.equal(image.statusCode,200);assert.equal(image.headers['content-type'],'image/png');assert.equal(image.body,'colored png');
  assert.deepEqual(calls,[[15,17000,11400,4500,500,1000]]);
  for(const path of ['19/0/0.png?alt=1&warn=1&safe=1','2/4/0.png?alt=1&warn=1&safe=1','2/0/0.png?alt=x&warn=1&safe=1','2/0/0.png?alt=1&warn=1','2/0/0.png?alt=1.5&warn=1&safe=1']) {
    assert.equal((await request(address,'/api/v1/terrain-avoid-tiles/'+path)).statusCode,400,path);
  }
  assert.equal(calls.length,1);
});

test('desktop shutdown names a grace time while the tracker still saves the companion memory (plan 23.6)', async (t) => {
  const hello = createTrackerEfbHttpHello({ trackerVersion: 'v732', trackerVersionCode: 732 });
  let grace = 20000;
  const server = createTrackerEfbHttpServer({
    host: '127.0.0.1', port: 0, hello, desktopControlToken: 'desktop-control-test-token',
    shutdown: async () => {}, shutdownGraceMs: () => grace
  });
  t.after(() => server.stop());
  const address = await server.start();
  const ask = () => request(address, '/api/v1/tracker/shutdown', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GA-Tracker-Desktop-Control': 'desktop-control-test-token' }, body: '{}' });
  const saving = await ask();
  assert.equal(saving.statusCode, 202);
  assert.equal(JSON.parse(saving.body).message.payload.graceMs, 20000);
  grace = 0;
  assert.equal(JSON.parse((await ask()).body).message.payload.graceMs, undefined);
});
