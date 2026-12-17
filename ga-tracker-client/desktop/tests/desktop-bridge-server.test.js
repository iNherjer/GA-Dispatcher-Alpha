'use strict';
const assert = require('node:assert/strict');
const http = require('node:http');
const test = require('node:test');
const { createDesktopBridgeServer } = require('../lib/desktop-bridge-server');

function post(port, path, token, body = {}) {
  return new Promise((resolve, reject) => {
    const bytes = Buffer.from(JSON.stringify(body));
    const request = http.request({ host: '127.0.0.1', port, path, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': bytes.length, ...(token ? { 'X-GA-Desktop-Token': token } : {}) } }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) }));
    });
    request.on('error', reject);
    request.end(bytes);
  });
}

test('bridge answers only with the token and forwards launch requests', async () => {
  const launches = [];
  const server = createDesktopBridgeServer({
    autostartSummary: () => ({ available: true, remoteAllowed: true, enabled: true, phase: 'idle' }),
    autostartLaunch: (request) => { launches.push(request); return { ok: true, code: 'started' }; }
  });
  const { port, token } = await server.start();
  try {
    assert.equal((await post(port, '/autostart/launch', '')).status, 403);
    assert.equal((await post(port, '/autostart/launch', 'x'.repeat(64))).status, 403);
    assert.equal((await post(port, '/other', token)).status, 403);
    assert.equal(launches.length, 0);
    const state = await post(port, '/autostart/state', token);
    assert.equal(state.body.autostart.remoteAllowed, true);
    const launch = await post(port, '/autostart/launch', token, { commandId: 'cmd-1' });
    assert.equal(launch.body.code, 'started');
    assert.deepEqual(launches, [{ commandId: 'cmd-1' }]);
  } finally {
    await server.close();
  }
});
