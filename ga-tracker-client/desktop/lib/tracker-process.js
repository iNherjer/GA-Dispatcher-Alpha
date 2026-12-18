const { EventEmitter } = require('node:events');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { createTrackerStatus, statusFromLine } = require('./status-parser');

const DEFAULT_EFB_HTTP_PORT = 49880;
const TRACKER_MISSION_HARD_RESET_PATH = '/api/v1/tracker/mission/hard-reset';
const TRACKER_SHUTDOWN_PATH = '/api/v1/tracker/shutdown';
const TRACKER_MAP_TILE_CACHE_CLEAR_PATH = '/api/v1/tracker/map-tile-cache/clear';
// The engine signs off (crew status offline, crew fleet aircraft left, logs) before it exits;
// a hard kill skips that (Windows has no SIGTERM), so it is only the fallback.
const GRACEFUL_STOP_MS = 4000;
// Sichert der Tracker vor dem Beenden noch das Gedächtnis des Freiflug-Passagiers, nennt er eine Wartezeit
// (graceMs, Umbauplan §23.6). Höchstens so lange wartet der Desktop, dann wird hart beendet.
const MAX_GRACE_MS = 25000;

function cleanLogLine(line) {
  return String(line || '')
    .replace(/\u001b\[[0-9;]*m/g, '')
    .replace(/[ \t]+$/g, '')
    .trim();
}

class TrackerProcess extends EventEmitter {
  constructor({ electronApp, dataDirectory, runtimeManager, getCredentials, getRuntimeChannel, getMediaEndpoint, getDesktopBridgeEndpoint, getVectorTileEndpoint, getUiLanguage, getPaxSttModel, getPaxActivity }) {
    super();
    this.app = electronApp;
    this.dataDirectory = dataDirectory;
    this.runtimeManager = runtimeManager;
    this.getMediaEndpoint = typeof getMediaEndpoint === 'function' ? getMediaEndpoint : () => null;
    this.getDesktopBridgeEndpoint = typeof getDesktopBridgeEndpoint === 'function' ? getDesktopBridgeEndpoint : () => null;
    this.getVectorTileEndpoint = typeof getVectorTileEndpoint === 'function' ? getVectorTileEndpoint : () => null;
    this.getCredentials = typeof getCredentials === 'function' ? getCredentials : () => null;
    this.getRuntimeChannel = typeof getRuntimeChannel === 'function' ? getRuntimeChannel : () => 'stable';
    this.getPaxActivity = getPaxActivity;
    this.activitySequence = 0;
    this.lastPaxPress = 0;
    this.getPaxSttModel = typeof getPaxSttModel === 'function' ? getPaxSttModel : () => '';
    this.getUiLanguage = typeof getUiLanguage === 'function' ? getUiLanguage : () => 'de';
    this.child = null;
    this.status = createTrackerStatus();
    this.logs = [];
    this.stopRequested = false;
    this.desktopControlToken = '';
    this.localControlPort = DEFAULT_EFB_HTTP_PORT;
  }

  ensureDesktopControlToken() {
    if (!this.desktopControlToken) this.desktopControlToken = crypto.randomBytes(32).toString('hex');
    return this.desktopControlToken;
  }

  publicState() {
    return {
      ...this.status,
      pid: this.child?.pid || null,
      logs: [...this.logs]
    };
  }

  executableSpec() {
    const credentials = this.getCredentials();
    const runtimeChannel = this.getRuntimeChannel() === 'alpha' ? 'alpha' : 'stable';
    const desktopControlToken = this.ensureDesktopControlToken();
    const sharedEnvironment = {
      ...process.env,
      VFR_MULTITOOL_TRACKER_DATA_DIR: this.dataDirectory,
      VFR_MULTITOOL_TRACKER_HEADLESS: '1',
      VFR_MULTITOOL_TRACKER_CHANNEL: runtimeChannel,
      // Missions run only under tracker authority; the former debug switch is gone.
      VFR_MULTITOOL_APT_EXECUTION: '1',
      VFR_MULTITOOL_MISSION_EXECUTION_DEBUG_DISABLED: '0',
      VFR_MULTITOOL_DESKTOP_AUDIO_PLAYER: '1',
      VFR_MULTITOOL_DESKTOP_PAX_CAPTURE_TIME: '1',
      VFR_MULTITOOL_DESKTOP_NAVIGATION_PLAYER: '1',
      VFR_MULTITOOL_DESKTOP_CONTROL_TOKEN: desktopControlToken,
      // Immer gesetzt: '' hebt eine per setx gesetzte, nicht mehr gewollte Testeinstellung auf.
      VFR_MULTITOOL_PAX_STT_MODEL: this.getPaxSttModel() === 'lite' ? 'lite' : '',
      // Start language for EFB and toolbar (tracker display setting ui.language).
      VFR_MULTITOOL_UI_LANGUAGE: this.getUiLanguage() === 'en' ? 'en' : 'de'
    };
    delete sharedEnvironment.VFR_MULTITOOL_MEDIA_PORT;
    delete sharedEnvironment.VFR_MULTITOOL_MEDIA_TOKEN;
    const media = this.getMediaEndpoint();
    if (media) { sharedEnvironment.VFR_MULTITOOL_MEDIA_PORT = String(media.port); sharedEnvironment.VFR_MULTITOOL_MEDIA_TOKEN = media.token; }
    // Fernstart der Autostart-Kette (lib/desktop-bridge-server.js).
    delete sharedEnvironment.VFR_MULTITOOL_DESKTOP_BRIDGE_PORT;
    delete sharedEnvironment.VFR_MULTITOOL_DESKTOP_BRIDGE_TOKEN;
    const desktopBridge = this.getDesktopBridgeEndpoint();
    if (desktopBridge) { sharedEnvironment.VFR_MULTITOOL_DESKTOP_BRIDGE_PORT = String(desktopBridge.port); sharedEnvironment.VFR_MULTITOOL_DESKTOP_BRIDGE_TOKEN = desktopBridge.token; }
    // Vector map tiles for the EFB, drawn by this app (lib/vector-tile-renderer.js).
    delete sharedEnvironment.VFR_MULTITOOL_MAP_RENDER_PORT;
    delete sharedEnvironment.VFR_MULTITOOL_MAP_RENDER_TOKEN;
    const vectorTiles = this.getVectorTileEndpoint();
    if (vectorTiles) { sharedEnvironment.VFR_MULTITOOL_MAP_RENDER_PORT = String(vectorTiles.port); sharedEnvironment.VFR_MULTITOOL_MAP_RENDER_TOKEN = vectorTiles.token; }
    if (this.app.isPackaged) {
      const executable = this.runtimeManager?.currentExecutablePath() || '';
      return { command: executable, args: [], cwd: path.dirname(executable), env: sharedEnvironment, credentials };
    }
    const trackerScript = path.resolve(__dirname, '..', '..', 'tracker.js');
    return {
      command: process.execPath,
      args: [trackerScript],
      cwd: path.dirname(trackerScript),
      env: { ...sharedEnvironment, ELECTRON_RUN_AS_NODE: '1' },
      credentials
    };
  }

  emitState() {
    this.emit('state', this.publicState());
  }

  addLog(rawLine, kind = 'info') {
    const line = cleanLogLine(rawLine);
    if (!line) return;
    const entry = { at: Date.now(), kind, line };
    this.logs.push(entry);
    if (this.logs.length > 160) this.logs.splice(0, this.logs.length - 160);
    this.status = statusFromLine(this.status, line);
    this.emit('log', entry);
    this.emitState();
  }

  consumeChunk(chunk, kind) {
    for (const line of String(chunk || '').split(/[\r\n]+/)) this.addLog(line, kind);
  }

  start() {
    if (this.child) return { ok: true, alreadyRunning: true };
    // Ein Reset-Token gilt nur für genau diesen Engine-Kindprozess.
    this.desktopControlToken = crypto.randomBytes(32).toString('hex');
    const spec = this.executableSpec();
    this.localControlPort = Number(spec.env?.VFR_MULTITOOL_EFB_PORT || DEFAULT_EFB_HTTP_PORT) || DEFAULT_EFB_HTTP_PORT;
    if (!this.getCredentials()) {
      const message = 'Pilot-ID und PIN fehlen.';
      this.status = { ...createTrackerStatus(), process: 'error', detail: message };
      this.addLog(message, 'error');
      return { ok: false, needsCredentials: true, message };
    }
    if (this.app.isPackaged && (!spec.command || !fs.existsSync(spec.command))) {
      const message = 'Tracker-Runtime fehlt oder wurde noch nicht vollständig geladen.';
      this.status = { ...createTrackerStatus(), process: 'error', detail: message };
      this.addLog(message, 'error');
      return { ok: false, message };
    }

    this.stopRequested = false;
    this.status = {
      ...createTrackerStatus(),
      process: 'starting',
      detail: 'Tracker wird gestartet …'
    };
    this.emitState();

    try {
      const child = spawn(spec.command, spec.args, {
        cwd: spec.cwd,
        env: spec.env,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe']
      });
      this.child = child;
      child.stdin?.end(`${JSON.stringify(spec.credentials || this.getCredentials())}\n`);
      child.stdout?.setEncoding('utf8');
      child.stderr?.setEncoding('utf8');
      child.stdout?.on('data', (chunk) => this.consumeChunk(chunk, 'info'));
      child.stderr?.on('data', (chunk) => this.consumeChunk(chunk, 'error'));
      child.on('error', (error) => {
        this.addLog(`Tracker konnte nicht gestartet werden: ${error.message}`, 'error');
        this.child = null;
        this.status = { ...createTrackerStatus(), process: 'error', detail: error.message };
        this.emitState();
      });
      child.on('exit', (code, signal) => {
        const expected = this.stopRequested;
        this.child = null;
        this.status = {
          ...createTrackerStatus(),
          process: expected ? 'stopped' : (code === 0 ? 'stopped' : 'error'),
          detail: expected
            ? 'Tracker wurde beendet.'
            : `Tracker wurde beendet${code == null ? '' : ` (Code ${code})`}${signal ? `, Signal ${signal}` : ''}.`
        };
        this.addLog(this.status.detail, expected ? 'info' : 'error');
        this.emit('exit', { code, signal, expected });
        this.emitState();
      });
      return { ok: true };
    } catch (error) {
      this.child = null;
      this.status = { ...createTrackerStatus(), process: 'error', detail: error.message };
      this.addLog(`Tracker konnte nicht gestartet werden: ${error.message}`, 'error');
      return { ok: false, message: error.message };
    }
  }

  stop() {
    if (!this.child) return { ok: true, alreadyStopped: true };
    if (this.stopRequested) return { ok: true, stopping: true };
    this.stopRequested = true;
    this.status = { ...this.status, process: 'stopping', detail: 'Tracker meldet sich ab …' };
    this.emitState();
    const child = this.child;
    const kill = () => {
      clearTimeout(timer);
      if (this.child !== child) return;
      try { child.kill(); } catch (error) { this.addLog(`Tracker konnte nicht beendet werden: ${error.message}`, 'error'); }
    };
    let timer = setTimeout(kill, GRACEFUL_STOP_MS);
    timer.unref?.();
    child.once('exit', () => clearTimeout(timer));
    this.requestShutdown().then(({ accepted, graceMs }) => {
      if (!accepted) { kill(); return; }
      if (!(graceMs > 0) || this.child !== child) return;
      const wait = Math.min(MAX_GRACE_MS, Math.max(GRACEFUL_STOP_MS, graceMs));
      clearTimeout(timer);
      timer = setTimeout(kill, wait);
      timer.unref?.();
      this.status = { ...this.status, process: 'stopping', detail: 'Gedächtnis wird gesichert …' };
      this.addLog('Gedächtnis wird gesichert …', 'info');
      this.emit('grace', { ms: wait });
      this.emitState();
    });
    return { ok: true };
  }

  // { accepted, graceMs }: graceMs > 0, wenn der Tracker vor dem Beenden noch sichert (ältere Tracker: 0).
  requestShutdown() {
    const token = String(this.desktopControlToken || '').trim();
    if (!token) return Promise.resolve({ accepted: false, graceMs: 0 });
    const body = JSON.stringify({ source: 'tracker-desktop' });
    return new Promise((resolve) => {
      const request = http.request({
        host: '127.0.0.1',
        port: this.localControlPort || DEFAULT_EFB_HTTP_PORT,
        path: TRACKER_SHUTDOWN_PATH,
        method: 'POST',
        timeout: 1500,
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), 'X-GA-Tracker-Desktop-Control': token }
      }, (response) => {
        const accepted = response.statusCode >= 200 && response.statusCode < 300;
        let raw = '';
        response.setEncoding('utf8');
        response.on('data', chunk => { if (raw.length < 16384) raw += chunk; });
        response.on('end', () => {
          let graceMs = 0;
          try { graceMs = Math.max(0, Number(JSON.parse(raw)?.message?.payload?.graceMs) || 0); } catch (_) { graceMs = 0; }
          resolve({ accepted, graceMs: accepted ? graceMs : 0 });
        });
        response.on('error', () => resolve({ accepted, graceMs: 0 }));
      });
      request.on('timeout', () => request.destroy());
      request.on('error', () => resolve({ accepted: false, graceMs: 0 }));
      request.end(body);
    });
  }

  // Live switch of the EFB/toolbar language. Older trackers reject the unknown key (400);
  // they then keep German until the next start, which is fine.
  setUiLanguage(language) {
    if (!this.child) return Promise.resolve(false);
    const body = JSON.stringify({ ui: { language: language === 'en' ? 'en' : 'de' } });
    return new Promise((resolve) => {
      const request = http.request({
        host: '127.0.0.1',
        port: this.localControlPort || DEFAULT_EFB_HTTP_PORT,
        path: '/api/v1/display/settings',
        method: 'POST',
        timeout: 3000,
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }
      }, (response) => {
        response.resume();
        resolve(response.statusCode >= 200 && response.statusCode < 300);
      });
      request.on('timeout', () => request.destroy());
      request.on('error', () => resolve(false));
      request.end(body);
    });
  }

  // A full snapshot also accompanies existing PC playback polls. A delayed
  // release can never override a later key press. No bindings or app names.
  activityHeaders() {
    try {
      const state = this.getPaxActivity?.();
      if (typeof state?.recording !== 'boolean' || typeof state.held !== 'boolean') return {};
      const at = Date.now();
      if (state.recording) this.lastPaxPress = at;
      return { 'X-GA-Pax-Activity': [++this.activitySequence, at, +state.recording, +state.held, this.lastPaxPress].join(',') };
    } catch { return {}; }
  }

  async notifyPaxActivity() {
    if (!this.child || !this.desktopControlToken) return false;
    try {
      const headers = this.activityHeaders();
      if (!headers['X-GA-Pax-Activity']) return false;
      return await new Promise(resolve => {
        const request = http.request({ host: '127.0.0.1', port: this.localControlPort || DEFAULT_EFB_HTTP_PORT,
          path: '/api/v1/pax/activity', method: 'POST', timeout: 1000,
          headers: { ...headers, 'Content-Length': 0, 'X-GA-Tracker-Desktop-Control': this.desktopControlToken }
        }, response => {
          response.resume();
          resolve(response.statusCode === 200);
        });
        request.on('timeout', () => request.destroy());
        request.on('error', () => resolve(false));
        request.end();
      });
    } catch { return false; }
  }

  audioRequest(kind, payload = {}) {
    if (!this.child || !this.desktopControlToken) return Promise.reject(new Error('Tracker ist nicht gestartet.'));
    const effectId = String(payload.effectId || '');
    let requestPath, body = null;
    if (kind === 'settings') requestPath = '/api/v1/audio/settings';
    else if (kind === 'playback') {
      requestPath = '/api/v1/audio/playback';
      body = JSON.stringify({ ...payload, deviceId: 'pc' });
      if (Buffer.byteLength(body) > 4096) return Promise.reject(new Error('Audio-Anfrage ist zu groß.'));
    } else if (kind === 'asset' && /^(?:audio-warnings\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:mp3|m4a)|taws-alert\.m4a)$/.test(payload.asset || '')) {
      requestPath = '/api/v1/audio/assets/' + encodeURIComponent(payload.asset);
    } else if (['audio', 'cue'].includes(kind) && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(effectId)) {
      requestPath = '/api/v1/voice/jobs/' + encodeURIComponent(effectId) + '/' + kind;
    } else return Promise.reject(new Error('Ungültige Audio-Anfrage.'));
    return new Promise((resolve, reject) => {
      const request = http.request({ host: '127.0.0.1', port: this.localControlPort || DEFAULT_EFB_HTTP_PORT,
        path: requestPath, method: body ? 'POST' : 'GET', headers: {
          ...(kind === 'playback' || kind === 'settings' ? this.activityHeaders() : {}),
          'Content-Type': 'application/json', 'X-GA-Tracker-Desktop-Control': this.desktopControlToken
        } }, response => {
        const chunks = []; let length = 0;
        response.on('error', reject);
        response.on('data', chunk => { length += chunk.length; if (length > 20 * 1024 * 1024) request.destroy(new Error('Audio-Antwort ist zu groß.')); else chunks.push(chunk); });
        response.on('end', () => {
          if (response.statusCode !== 200) { reject(new Error(response.statusCode === 503 ? 'Zentrale Audioausgabe benötigt den Alpha-Tracker mit APT-Ausführung.' : 'Audio-Anfrage fehlgeschlagen (' + response.statusCode + ').')); return; }
          const bytes = Buffer.concat(chunks);
          if (kind === 'audio' || kind === 'cue' || kind === 'asset') { resolve(new Uint8Array(bytes)); return; }
          try { resolve(JSON.parse(bytes.toString('utf8'))); } catch (_) { reject(new Error('Ungültige Audio-Antwort.')); }
        });
      });
      request.setTimeout(10000, () => request.destroy(new Error('Tracker antwortet nicht.')));
      request.on('error', reject); request.end(body);
    });
  }

  // Intercom (Pax-Gespraech E4): WAV an den Tracker, Antwort { ok, transcript, intent, error }.
  paxSpeech(audio, { test = false, mic = null } = {}) {
    if (!this.child || !this.desktopControlToken) return Promise.resolve({ ok: false, error: 'tracker_not_running' });
    const body = Buffer.isBuffer(audio) ? audio : audio instanceof Uint8Array ? Buffer.from(audio) : null;
    if (!body || !body.length) return Promise.resolve({ ok: false, error: 'audio_empty' });
    if (body.length > 640 * 1024) return Promise.resolve({ ok: false, error: 'audio_too_long' });
    return new Promise((resolve) => {
      const request = http.request({ host: '127.0.0.1', port: this.localControlPort || DEFAULT_EFB_HTTP_PORT,
        path: test ? '/api/v1/pax/speech-test' : '/api/v1/pax/speech', method: 'POST', headers: {
          'Content-Type': 'audio/wav', 'Content-Length': body.length, 'X-GA-Tracker-Desktop-Control': this.desktopControlToken,
          ...(Number.isSafeInteger(mic?.capturedAt) ? { 'X-GA-Pax-Captured': String(mic.capturedAt) } : {}),
          // Nur Messwerte der Aufnahme fuers Tracker-Log; aeltere Tracker ignorieren den Kopf.
          ...(mic && Number.isFinite(mic.waitMs) ? { 'X-GA-Pax-Mic': `wait=${Math.round(mic.waitMs)};cold=${mic.cold ? 1 : 0}` } : {})
        } }, response => {
        const chunks = []; let length = 0;
        response.on('data', chunk => { length += chunk.length; if (length <= 64 * 1024) chunks.push(chunk); });
        response.on('error', () => resolve({ ok: false, error: 'tracker_unreachable' }));
        response.on('end', () => {
          let parsed = null;
          try { parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (_) {}
          if (response.statusCode === 200 && parsed?.message?.payload) { resolve(parsed.message.payload); return; }
          resolve({ ok: false, error: parsed?.error || (response.statusCode === 404 ? 'tracker_too_old' : 'tracker_http_' + response.statusCode) });
        });
      });
      request.setTimeout(25000, () => request.destroy(new Error('timeout')));
      request.on('error', error => resolve({ ok: false, error: error?.message === 'timeout' ? 'tracker_timeout' : 'tracker_unreachable' }));
      request.end(body);
    });
  }

  // Gemini-Tarif live an den laufenden Tracker; ohne laufenden Tracker gilt er beim naechsten Start.
  // sttPin (optional): Testschalter Erkennung live ('lite' oder ''), ab Tracker v686.
  setVoicePlan(plan, sttPin) {
    if (!this.child || !this.desktopControlToken) return Promise.resolve({ ok: false, error: 'tracker_not_running' });
    const body = JSON.stringify(typeof sttPin === 'string' ? { plan: String(plan || ''), sttPin } : { plan: String(plan || '') });
    return new Promise((resolve) => {
      const request = http.request({ host: '127.0.0.1', port: this.localControlPort || DEFAULT_EFB_HTTP_PORT,
        path: '/api/v1/voice/plan', method: 'POST', headers: {
          'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), 'X-GA-Tracker-Desktop-Control': this.desktopControlToken
        } }, response => {
        const chunks = [];
        response.on('data', chunk => chunks.push(chunk));
        response.on('error', () => resolve({ ok: false, error: 'tracker_unreachable' }));
        response.on('end', () => {
          let parsed = null;
          try { parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (_) {}
          if (response.statusCode === 200 && parsed?.message?.payload) { resolve(parsed.message.payload); return; }
          resolve({ ok: false, error: parsed?.error || (response.statusCode === 404 ? 'tracker_too_old' : 'tracker_http_' + response.statusCode) });
        });
      });
      request.setTimeout(5000, () => request.destroy(new Error('timeout')));
      request.on('error', error => resolve({ ok: false, error: error?.message === 'timeout' ? 'tracker_timeout' : 'tracker_unreachable' }));
      request.end(body);
    });
  }

  hardResetMission() {
    if (!this.child) {
      return Promise.resolve({ ok: false, status: 'blocked', error: 'tracker_not_running', message: 'Der Tracker muss für den Missionsreset laufen.' });
    }
    const token = String(this.desktopControlToken || '').trim();
    if (!token) {
      return Promise.resolve({ ok: false, status: 'blocked', error: 'tracker_desktop_control_unavailable', message: 'Die lokale Tracker-Steuerung ist noch nicht bereit.' });
    }
    const body = JSON.stringify({ source: 'tracker-desktop' });
    return new Promise((resolve) => {
      let settled = false;
      const done = (result) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };
      const request = http.request({
        host: '127.0.0.1',
        port: this.localControlPort || DEFAULT_EFB_HTTP_PORT,
        path: TRACKER_MISSION_HARD_RESET_PATH,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          'X-GA-Tracker-Desktop-Control': token
        }
      }, (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          let envelope = null;
          try { envelope = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (_) {}
          const result = envelope?.message?.payload;
          if (result && typeof result === 'object') {
            done({
              ...result,
              message: result.ok === true
                ? 'Tracker-Mission wurde zurückgesetzt und der App-Stand wird neu geladen.'
                : 'Der Tracker konnte den Missionsreset noch nicht sicher ausführen.'
            });
            return;
          }
          done({
            ok: false,
            status: response.statusCode === 423 ? 'blocked' : 'error',
            error: envelope?.error || 'tracker_mission_reset_failed',
            message: response.statusCode === 503
              ? 'Die lokale Missionssteuerung ist noch nicht bereit.'
              : 'Der Tracker konnte den Missionsreset nicht sicher ausführen.'
          });
        });
      });
      request.setTimeout(20000, () => request.destroy(new Error('tracker_mission_reset_timeout')));
      request.on('error', (error) => {
        done({
          ok: false,
          status: 'error',
          error: error?.code || error?.message || 'tracker_mission_reset_transport_failed',
          message: 'Die lokale Tracker-Steuerung ist nicht erreichbar. Bitte Tracker und MSFS-Verbindung prüfen.'
        });
      });
      request.end(body);
    });
  }

  // Clears the tracker's map tile cache (memory and disk). Resolves with
  // ok:false when the tracker is not running or does not know the endpoint.
  clearMapTileCache() {
    const token = String(this.desktopControlToken || '').trim();
    if (!this.child || !token) return Promise.resolve({ ok: false, error: 'tracker_not_running' });
    return new Promise((resolve) => {
      const request = http.request({
        host: '127.0.0.1',
        port: this.localControlPort || DEFAULT_EFB_HTTP_PORT,
        path: TRACKER_MAP_TILE_CACHE_CLEAR_PATH,
        method: 'POST',
        headers: { 'Content-Length': 0, 'X-GA-Tracker-Desktop-Control': token }
      }, (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          let envelope = null;
          try { envelope = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (_) {}
          const payload = envelope?.message?.payload;
          resolve(response.statusCode === 200 && payload?.ok === true
            ? payload
            : { ok: false, error: envelope?.error || `tracker_http_${response.statusCode}` });
        });
      });
      request.setTimeout(15000, () => request.destroy(new Error('tracker_map_tile_cache_timeout')));
      request.on('error', (error) => resolve({ ok: false, error: error?.code || error?.message || 'tracker_unreachable' }));
      request.end();
    });
  }
}

module.exports = { DEFAULT_EFB_HTTP_PORT, TRACKER_MAP_TILE_CACHE_CLEAR_PATH, TRACKER_MISSION_HARD_RESET_PATH, TrackerProcess, cleanLogLine };
