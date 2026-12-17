'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const { createDesktopAutostart } = require('./tracker-desktop-autostart');
const { createDesktopBridgeServer } = require('./desktop/lib/desktop-bridge-server');

test('without the desktop bridge the tracker offers nothing', async () => {
  const bridge = createDesktopAutostart({ env: {} });
  assert.equal(bridge.available, false);
  assert.equal(bridge.wire(false), null);
  assert.equal((await bridge.launch({ commandId: 'x' })).code, 'desktop_unavailable');
});

test('tracker forwards remote starts to the desktop app only while the sim is not connected', async () => {
  const launches = [];
  let remoteAllowed = true;
  const server = createDesktopBridgeServer({
    autostartSummary: () => ({ available: true, remoteAllowed, enabled: true, hasSim: true, phase: 'idle', message: '' }),
    autostartLaunch: (request) => { launches.push(request.commandId); return remoteAllowed ? { ok: true, code: 'started', message: 'Autostart-Kette gestartet.' } : { ok: false, code: 'remote_not_allowed', message: 'Fernstart ist am PC nicht freigegeben.' }; }
  });
  const { port, token } = await server.start();
  const logs = [];
  try {
    const bridge = createDesktopAutostart({ env: { VFR_MULTITOOL_DESKTOP_BRIDGE_PORT: String(port), VFR_MULTITOOL_DESKTOP_BRIDGE_TOKEN: token }, log: (line) => logs.push(line) });
    assert.equal(bridge.available, true);
    await bridge.refresh();
    assert.deepEqual(bridge.wire(false), { protocol: 1, available: true, remoteAllowed: true, enabled: true, hasSim: true, phase: 'idle', message: '', simConnected: false });
    const blocked = await bridge.launch({ commandId: 'c1' }, { simConnected: true });
    assert.equal(blocked.code, 'sim_connected');
    assert.deepEqual(launches, []);
    const started = await bridge.launch({ commandId: 'c2' }, { simConnected: false });
    assert.equal(started.ok, true);
    remoteAllowed = false;
    const refused = await bridge.launch({ commandId: 'c3' });
    assert.equal(refused.code, 'remote_not_allowed');
    assert.equal(bridge.wire(false).remoteAllowed, false);
    assert.deepEqual(launches, ['c2', 'c3']);
    assert.ok(logs.includes('DESKTOP_AUTOSTART_REMOTE_REJECT command=c1 reason=sim_connected'));
  } finally {
    await server.close();
  }
});

test('a wrong token is refused by the desktop app', async () => {
  const server = createDesktopBridgeServer({ autostartSummary: () => ({}), autostartLaunch: () => { throw new Error('must not run'); } });
  const { port } = await server.start();
  try {
    const bridge = createDesktopAutostart({ env: { VFR_MULTITOOL_DESKTOP_BRIDGE_PORT: String(port), VFR_MULTITOOL_DESKTOP_BRIDGE_TOKEN: 'a'.repeat(64) } });
    const result = await bridge.launch({ commandId: 'c' });
    assert.equal(result.ok, false);
  } finally {
    await server.close();
  }
});
