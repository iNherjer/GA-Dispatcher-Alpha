'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { createDesktopLog, runShutdownSteps } = require('../lib/desktop-log');
const { createMediaServer } = require('../lib/media-server');

test('desktop log buffers lines until the path is known', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'desktop-log-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const log = createDesktopLog();
  log.write('early line');
  log.setPath(path.join(dir, 'desktop-log.txt'));
  log.write('later\nline');
  const content = fs.readFileSync(path.join(dir, 'desktop-log.txt'), 'utf8');
  assert.match(content, /early line\n.*later line\n$/s);
});

test('shutdown steps finish normally and log each step', async () => {
  const lines = [];
  const result = await runShutdownSteps([
    { name: 'a', run: async () => ({ ok: true }) },
    { name: 'b', run: async () => ({ ok: false }) },
    { name: 'c', run: async () => { throw new Error('boom'); } },
    { name: 'd', run: () => undefined }
  ], { limitMs: 1000, log: line => lines.push(line) });
  assert.deepEqual(result, { forced: false, pending: [] });
  assert.ok(lines.some(line => /^QUIT_STEP a ok/.test(line)));
  assert.ok(lines.some(line => /^QUIT_STEP b failed/.test(line)));
  assert.ok(lines.some(line => /^QUIT_STEP c error:boom/.test(line)));
  assert.match(lines.at(-1), /^QUIT_STEPS_DONE/);
});

test('a hanging shutdown step no longer blocks quitting', async () => {
  const lines = [];
  const result = await runShutdownSteps([
    { name: 'fast', run: async () => ({ ok: true }) },
    { name: 'hangs', run: () => new Promise(() => {}) }
  ], { limitMs: 50, log: line => lines.push(line) });
  assert.equal(result.forced, true);
  assert.deepEqual(result.pending, ['hangs']);
  assert.ok(lines.some(line => /^QUIT_FORCED .*pending=hangs/.test(line)));
});

test('media server closes even while a client holds a connection open', async () => {
  const server = createMediaServer({ request: async () => ({ ok: true }) });
  const endpoint = await server.start();
  // Keep-alive connection that stays open after its request.
  const agent = new http.Agent({ keepAlive: true });
  await new Promise((resolve) => {
    const request = http.request({ host: '127.0.0.1', port: endpoint.port, path: '/x', method: 'GET', agent }, (response) => { response.resume(); response.on('end', resolve); });
    request.end();
  });
  // A second request that never finishes sending its body.
  const open = http.request({ host: '127.0.0.1', port: endpoint.port, path: '/media', method: 'POST', headers: { 'x-ga-media-token': endpoint.token, 'content-length': 100 } });
  open.on('error', () => {});
  open.write('{');
  await new Promise(resolve => setTimeout(resolve, 50));
  const closed = await Promise.race([server.close().then(() => 'closed'), new Promise(resolve => setTimeout(() => resolve('hung'), 2000))]);
  agent.destroy();
  assert.equal(closed, 'closed');
});
