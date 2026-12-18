const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { TrackerProcess } = require('../lib/tracker-process');

test('tracker process relays child output into UI status without a real simulator', async () => {
  const tracker = new TrackerProcess({
    electronApp: { isPackaged: false },
    dataDirectory: path.join(os.tmpdir(), 'vfr-tracker-process-test'),
    getCredentials: () => ({ pilotId: 'Test', pin: '1234' })
  });
  tracker.executableSpec = () => ({
    command: process.execPath,
    args: [
      '-e',
      [
        "console.log('Verbinde mit WebSocket-Server: wss://example.test');",
        "console.log('📡 Relay verbunden für Pilot-ID: Test');",
        "console.log('✈️ MSFS gefunden! Warte auf Positionsdaten...');",
        "console.log('GPS Lat 48.1504 | Lon 7.7099 | Alt 600ft');"
      ].join('')
    ],
    cwd: os.tmpdir(),
    env: process.env
  });

  const states = [];
  tracker.on('state', (state) => states.push(state));
  const exited = new Promise((resolve) => tracker.once('exit', resolve));
  assert.deepEqual(tracker.start(), { ok: true });
  await exited;

  assert.ok(states.some((state) => state.relay === 'connected'));
  assert.ok(states.some((state) => state.simulator === 'connected'));
  assert.ok(states.some((state) => state.telemetry === 'live'));
  assert.ok(tracker.publicState().logs.some((entry) => entry.line.includes('Relay verbunden')));
});

test('desktop credentials use stdin and are not copied into the child environment', () => {
  const tracker = new TrackerProcess({
    electronApp: { isPackaged: false },
    dataDirectory: path.join(os.tmpdir(), 'vfr-tracker-process-test'),
    getRuntimeChannel: () => 'alpha',
    getAptMissionExecutionEnabled: () => true,
    getCredentials: () => ({
      pilotId: 'Pipe-Pilot',
      pin: '1234',
      voice: { provider: 'openai', apiKey: 'sk-pipe-secret' }
    })
  });
  const spec = tracker.executableSpec();
  assert.deepEqual(spec.credentials, {
    pilotId: 'Pipe-Pilot',
    pin: '1234',
    voice: { provider: 'openai', apiKey: 'sk-pipe-secret' }
  });
  assert.equal(spec.env.VFR_MULTITOOL_TRACKER_SYNC_ID, undefined);
  assert.equal(spec.env.VFR_MULTITOOL_TRACKER_PIN, undefined);
  assert.equal(Object.values(spec.env).includes('sk-pipe-secret'), false);
  assert.equal(spec.env.VFR_MULTITOOL_TRACKER_HEADLESS, '1');
  assert.equal(spec.env.VFR_MULTITOOL_TRACKER_CHANNEL, 'alpha');
  assert.equal(spec.env.VFR_MULTITOOL_APT_EXECUTION, '1');
  assert.equal(spec.env.VFR_MULTITOOL_DESKTOP_AUDIO_PLAYER, '1');
  assert.equal(spec.env.VFR_MULTITOOL_DESKTOP_PAX_CAPTURE_TIME, '1');
  assert.equal(spec.env.VFR_MULTITOOL_DESKTOP_NAVIGATION_PLAYER, '1');
  assert.match(spec.env.VFR_MULTITOOL_DESKTOP_CONTROL_TOKEN, /^[a-f0-9]{64}$/);
  assert.equal(tracker.publicState().desktopControlToken, undefined);
});
test('the start language for EFB and toolbar goes to the engine as de or en', () => {
  const make = getUiLanguage => new TrackerProcess({ electronApp: { isPackaged: false }, dataDirectory: os.tmpdir(), getUiLanguage });
  assert.equal(make(() => 'en').executableSpec().env.VFR_MULTITOOL_UI_LANGUAGE, 'en');
  assert.equal(make(() => 'xx').executableSpec().env.VFR_MULTITOOL_UI_LANGUAGE, 'de');
  assert.equal(make(undefined).executableSpec().env.VFR_MULTITOOL_UI_LANGUAGE, 'de');
});
test('a live language switch is skipped while the engine is not running', async () => {
  const tracker = new TrackerProcess({ electronApp: { isPackaged: false }, dataDirectory: os.tmpdir() });
  assert.equal(await tracker.setUiLanguage('en'), false);
});
test('private media endpoint is inherited only by the child and the managed runtime is used', () => {
  const tracker=new TrackerProcess({electronApp:{isPackaged:true},dataDirectory:os.tmpdir(),
    runtimeManager:{currentExecutablePath:()=>'/normal/runtime.exe'},getCredentials:()=>({pilotId:'Pilot',pin:'1234'}),
    getMediaEndpoint:()=>({port:45678,token:'a'.repeat(64)})});
  const spec=tracker.executableSpec();
  assert.equal(spec.command,'/normal/runtime.exe');
  assert.equal(spec.env.VFR_MULTITOOL_MEDIA_PORT,'45678');
  assert.equal(spec.env.VFR_MULTITOOL_MEDIA_TOKEN,'a'.repeat(64));
  assert.equal(spec.args.length,0,'private media token must not be in process arguments');
});

test('mission execution is always on, even with a stored debug opt-out or inherited process state', () => {
  const inherited = { apt: process.env.VFR_MULTITOOL_APT_EXECUTION, debug: process.env.VFR_MULTITOOL_MISSION_EXECUTION_DEBUG_DISABLED };
  process.env.VFR_MULTITOOL_APT_EXECUTION = '0';
  process.env.VFR_MULTITOOL_MISSION_EXECUTION_DEBUG_DISABLED = '1';
  try {
    for (const channel of ['stable', 'alpha']) {
      const tracker = new TrackerProcess({
        electronApp: { isPackaged: false },
        dataDirectory: path.join(os.tmpdir(), `vfr-tracker-process-${channel}-test`),
        getRuntimeChannel: () => channel,
        getCredentials: () => ({ pilotId: 'Pilot', pin: '1234' })
      });
      assert.equal(tracker.executableSpec().env.VFR_MULTITOOL_APT_EXECUTION, '1');
      assert.equal(tracker.executableSpec().env.VFR_MULTITOOL_MISSION_EXECUTION_DEBUG_DISABLED, '0');
    }
  } finally {
    if (inherited.apt === undefined) delete process.env.VFR_MULTITOOL_APT_EXECUTION;
    else process.env.VFR_MULTITOOL_APT_EXECUTION = inherited.apt;
    if (inherited.debug === undefined) delete process.env.VFR_MULTITOOL_MISSION_EXECUTION_DEBUG_DISABLED;
    else process.env.VFR_MULTITOOL_MISSION_EXECUTION_DEBUG_DISABLED = inherited.debug;
  }
});

test('stop waits for the grace time the tracker names before it kills (plan 23.6)', async () => {
  const http = require('node:http');
  const server = http.createServer((request, response) => {
    response.writeHead(202, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ message: { type: 'tracker.shutdown', payload: { accepted: true, graceMs: 9000 } } }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const tracker = new TrackerProcess({
    electronApp: { isPackaged: false },
    dataDirectory: path.join(os.tmpdir(), 'vfr-tracker-process-test'),
    getCredentials: () => ({ pilotId: 'Test', pin: '1234' })
  });
  tracker.desktopControlToken = 'token';
  tracker.localControlPort = server.address().port;
  const answer = await tracker.requestShutdown();
  server.close();
  assert.deepEqual(answer, { accepted: true, graceMs: 9000 });
  const graces = [];
  let killed = 0;
  const child = new (require('node:events'))();
  child.kill = () => { killed += 1; };
  tracker.child = child;
  tracker.requestShutdown = async () => ({ accepted: true, graceMs: 9000 });
  tracker.on('grace', event => graces.push(event.ms));
  tracker.stop();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(graces, [9000]);
  assert.match(tracker.status.detail, /Gedächtnis .*wird gesichert …/);
  assert.equal(killed, 0);
  child.emit('exit');
});
