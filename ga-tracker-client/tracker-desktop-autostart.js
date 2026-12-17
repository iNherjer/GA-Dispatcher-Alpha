'use strict';
// Fernstart der Autostart-Kette aus der Web-App (Relay-Befehl desktop_autostart_request).
// Der Tracker leitet nur weiter: entscheiden und starten tut die Desktop-App
// (desktop/lib/desktop-bridge-server.js, Freigabe "Fernstart aus der Web-App erlauben").
// Der Tracker prueft vorher nur, dass er unter der Desktop-App laeuft und SimConnect nicht verbunden ist.
const http = require('node:http');

const STATE_REFRESH_MS = 10000;

function createDesktopAutostart({ env = process.env, log = () => {}, requestImpl = http.request, now = Date.now } = {}) {
  const port = Number(env.VFR_MULTITOOL_DESKTOP_BRIDGE_PORT);
  const token = String(env.VFR_MULTITOOL_DESKTOP_BRIDGE_TOKEN || '');
  const available = Number.isInteger(port) && port > 0 && port < 65536 && /^[a-f0-9]{64}$/.test(token);
  let summary = null;
  let refreshedAt = 0;
  let refreshing = null;

  function post(path, body = {}) {
    if (!available) return Promise.resolve({ ok: false, error: 'desktop_unavailable' });
    return new Promise((resolve) => {
      const bytes = Buffer.from(JSON.stringify(body));
      const request = requestImpl({
        host: '127.0.0.1', port, path, method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': bytes.length, 'X-GA-Desktop-Token': token }
      }, (response) => {
        const chunks = [];
        let size = 0;
        response.on('data', (chunk) => { size += chunk.length; if (size > 65536) { response.destroy(); return; } chunks.push(chunk); });
        response.on('error', () => resolve({ ok: false, error: 'desktop_unavailable' }));
        response.on('end', () => {
          try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (_) { resolve({ ok: false, error: 'desktop_response_invalid' }); }
        });
      });
      request.setTimeout(5000, () => request.destroy());
      request.on('error', () => resolve({ ok: false, error: 'desktop_unavailable' }));
      request.end(bytes);
    });
  }

  function remember(next) {
    if (next && typeof next === 'object') {
      summary = {
        available: next.available === true,
        remoteAllowed: next.remoteAllowed === true,
        enabled: next.enabled === true,
        hasSim: next.hasSim === true,
        phase: String(next.phase || 'idle').slice(0, 20),
        message: String(next.message || '').slice(0, 200)
      };
      refreshedAt = now();
    }
  }

  function refresh() {
    if (!available || refreshing) return refreshing || Promise.resolve(summary);
    refreshing = post('/autostart/state').then((result) => {
      if (result?.ok) remember(result.autostart);
      else summary = null;
      return summary;
    }).finally(() => { refreshing = null; });
    return refreshing;
  }

  // Fuer den Tracker-Status an die Web-App (alle 5 s). Liest den Desktop-Stand hoechstens alle 10 s neu.
  function wire(simConnected) {
    if (!available) return null;
    if (now() - refreshedAt >= STATE_REFRESH_MS) void refresh();
    if (!summary) return null;
    return { protocol: 1, ...summary, simConnected: simConnected === true };
  }

  async function launch(command = {}, { simConnected = false } = {}) {
    const commandId = String(command.commandId || '').slice(0, 120);
    if (!available) return { ok: false, code: 'desktop_unavailable', message: 'Der Tracker läuft nicht unter der Desktop-App.' };
    if (simConnected) {
      log(`DESKTOP_AUTOSTART_REMOTE_REJECT command=${commandId || 'none'} reason=sim_connected`);
      return { ok: false, code: 'sim_connected', message: 'Der Sim läuft bereits.' };
    }
    const result = await post('/autostart/launch', { commandId });
    if (result?.autostart) remember(result.autostart);
    log(`DESKTOP_AUTOSTART_REMOTE command=${commandId || 'none'} ok=${result?.ok === true} code=${result?.code || result?.error || 'unknown'}`);
    if (result?.error) return { ok: false, code: result.error, message: 'Die Desktop-App hat nicht geantwortet.' };
    return {
      ok: result?.ok === true,
      code: String(result?.code || 'unknown').slice(0, 40),
      message: String(result?.message || '').slice(0, 200)
    };
  }

  return { available, refresh, wire, launch };
}

module.exports = { createDesktopAutostart };
