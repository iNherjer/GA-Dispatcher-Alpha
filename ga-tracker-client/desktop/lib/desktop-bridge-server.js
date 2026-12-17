'use strict';
// Private loopback bridge from the tracker engine to this app (Fernstart der Autostart-Kette).
// Only the tracker child process receives the random token (VFR_MULTITOOL_DESKTOP_BRIDGE_*).
// Routes: POST /autostart/state  -> short autostart summary
//         POST /autostart/launch -> start the autostart chain if the PC allows remote starts
const http = require('node:http');
const crypto = require('node:crypto');

function tokenMatches(provided, expected) {
  const a = Buffer.from(String(provided || ''));
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function createDesktopBridgeServer({ autostartSummary, autostartLaunch }) {
  const token = crypto.randomBytes(32).toString('hex');
  let server = null;
  const routes = {
    '/autostart/state': () => ({ ok: true, autostart: autostartSummary() }),
    '/autostart/launch': (payload) => {
      const result = autostartLaunch({ commandId: String(payload?.commandId || '').slice(0, 120) });
      return { ...result, autostart: autostartSummary() };
    }
  };
  async function handle(request, response) {
    const respond = (status, value) => {
      response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(value));
    };
    const route = routes[request.url];
    if (request.method !== 'POST' || !route || !tokenMatches(request.headers['x-ga-desktop-token'], token)) {
      request.resume();
      respond(403, { ok: false, error: 'desktop_bridge_denied' });
      return;
    }
    try {
      let body = '';
      for await (const chunk of request) {
        body += chunk;
        if (Buffer.byteLength(body) > 4096) throw new Error('desktop_bridge_request_too_large');
      }
      respond(200, await route(body ? JSON.parse(body) : {}));
    } catch (error) {
      if (!response.writableEnded) respond(400, { ok: false, error: error.message });
    }
  }
  return {
    async start() {
      server = http.createServer((request, response) => { void handle(request, response); });
      await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
      return { port: server.address().port, token };
    },
    async close() {
      if (server) await new Promise((resolve) => { server.close(() => resolve()); server.closeAllConnections?.(); });
    }
  };
}

module.exports = { createDesktopBridgeServer };
