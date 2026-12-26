const { handleVoiceRelay } = require('./tracker-voice-relay-core.js');
'use strict';

const crypto = require('node:crypto');
const http = require('node:http');
const {
  CAPABILITIES,
  createHello,
  createMessage,
  decodeMessage
} = require('./tracker-efb-protocol-core');
const {
  EFB_WEB_CLIENT_PATH,
  EFB_WEB_CLIENT_PROBE_PATH,
  createTrackerEfbProbePage,
  createTrackerEfbWebClientPage,
  getTrackerEfbWebClientAsset
} = require('./tracker-efb-web-client');
const {
  createTrackerEfbTileProxy,
  parseTrackerEfbTilePath
} = require('./tracker-efb-tile-proxy');
const {
  createTrackerEfbMapContextProvider,
  parseTrackerEfbMapContextQuery
} = require('./tracker-efb-map-context');

const DEFAULT_EFB_HTTP_HOST = '127.0.0.1';
const DEFAULT_EFB_HTTP_PORT = 49880;
const EFB_CLIENT_LOG_PATH = '/api/v1/client-log';
const EFB_VOICE_JOB_PATH = '/api/v1/voice/jobs';
const EFB_VOICE_PLAYBACK_CLAIM_PATH = '/api/v1/voice/playback/claim';
const EFB_VOICE_PLAYBACK_RELEASE_PATH = '/api/v1/voice/playback/release';
const EFB_VOICE_PLAYBACK_NEXT_PATH = '/api/v1/voice/playback/next';
const EFB_COCKPIT_SESSION_PATH = '/api/v1/cockpit/sessions';
const EFB_COCKPIT_SESSION_HEARTBEAT_PATH = '/api/v1/cockpit/sessions/heartbeat';
const EFB_COCKPIT_SESSION_RELEASE_PATH = '/api/v1/cockpit/sessions/release';
const EFB_MISSION_INTENT_PATH = '/api/v1/mission/intents';
const TRACKER_MISSION_HARD_RESET_PATH = '/api/v1/tracker/mission/hard-reset';
// Intercom der Desktop-App (Pax-Gespraech E4): WAV rein, erkannte Frage raus.
const TRACKER_PAX_SPEECH_PATH = '/api/v1/pax/speech';
// Desktop: Gemini-Tarif live umstellen (paid | paid_lite | free), ohne Trackerneustart.
const TRACKER_VOICE_PLAN_PATH = '/api/v1/voice/plan';
// Mikrofon-Test: nur erkennen, nie eine Frage stellen (eigener Pfad, alte Tracker antworten 404).
const TRACKER_PAX_SPEECH_TEST_PATH = '/api/v1/pax/speech-test';
const MAX_PAX_SPEECH_BYTES = 640 * 1024;
const TRACKER_MAP_TILE_CACHE_PATH = '/api/v1/tracker/map-tile-cache';
const TRACKER_MAP_RENDER_STATUS_PATH = '/api/v1/map-render/status';
const TRACKER_MAP_RENDER_VIEW_PATH = '/api/v1/map-render/view';
const TRACKER_MAP_TILE_CACHE_CLEAR_PATH = '/api/v1/tracker/map-tile-cache/clear';
const TRACKER_SHUTDOWN_PATH = '/api/v1/tracker/shutdown';
const MAX_EFB_CLIENT_LOG_BYTES = 8192;
const MAX_EFB_VOICE_REQUEST_BYTES = 16384;
const MAX_EFB_COCKPIT_REQUEST_BYTES = 16384;
const MAX_TRACKER_CONTROL_REQUEST_BYTES = 1024;
const MAX_EFB_CLIENT_LOGS_PER_MINUTE = 120;
const TRACKER_EFB_HTTP_CAPABILITIES = Object.freeze([
  CAPABILITIES.FLIGHT_SNAPSHOT,
  CAPABILITIES.MAP_CONTEXT,
  CAPABILITIES.MAP_SNAPSHOT,
  CAPABILITIES.MISSION_SNAPSHOT,
  CAPABILITIES.MISSION_SNAPSHOT_V2,
  CAPABILITIES.MISSION_VIEW,
  CAPABILITIES.CHECKLIST_LIBRARY,
  CAPABILITIES.TRACKER_STATUS,
  CAPABILITIES.EFB_WEB_CLIENT,
  CAPABILITIES.EFB_CLIENT_DIAGNOSTICS,
  CAPABILITIES.COCKPIT_SESSION,
  CAPABILITIES.VOICE_PLAYBACK
].sort());

function safeObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function isLoopbackAddress(value) {
  const address = String(value || '').toLowerCase();
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

function hasDesktopControlToken(request, expectedToken) {
  const expected = String(expectedToken || '').trim();
  const provided = String(request?.headers?.['x-ga-tracker-desktop-control'] || '').trim();
  if (!expected || !provided) return false;
  const expectedBuffer = Buffer.from(expected, 'utf8');
  const providedBuffer = Buffer.from(provided, 'utf8');
  return expectedBuffer.length === providedBuffer.length
    && crypto.timingSafeEqual(expectedBuffer, providedBuffer);
}

function isTrustedVoiceOrigin(request) {
  const origin = String(request?.headers?.origin || '').trim();
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname.toLowerCase())) return true;
    return parsed.protocol === 'https:' && parsed.hostname.toLowerCase() === 'inherjer.github.io';
  } catch (_) {
    return false;
  }
}

const isTrustedCockpitOrigin = isTrustedVoiceOrigin;

// Websites open in the pilot's browser may not read mission, position or
// sessions from the loopback server. Web origins (http/https and the opaque
// "null" of sandboxed frames) must be the tracker itself, localhost or the App;
// requests without Origin (EFB/Toolbar same-origin GETs, desktop, tools) and
// non-web schemes (coui:, file:, app:) keep working as before.
function isAllowedRequestOrigin(request) {
  const origin = String(request?.headers?.origin || '').trim();
  if (!origin) return true;
  if (origin.toLowerCase() === 'null') return false;
  let parsed = null;
  try { parsed = new URL(origin); } catch (_) { return false; }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return true;
  return isTrustedVoiceOrigin(request);
}

function createTrackerEfbHttpHello(options = {}) {
  const trackerVersion = String(options.trackerVersion || '').trim();
  const trackerVersionCode = Number(options.trackerVersionCode);
  if (!/^v[1-9][0-9]*$/.test(trackerVersion)) throw new Error('Ungueltige Tracker-Version fuer den lokalen EFB-Handshake.');
  if (!Number.isSafeInteger(trackerVersionCode) || trackerVersion !== `v${trackerVersionCode}`) {
    throw new Error('Tracker-Version und Versionscode passen beim lokalen EFB-Handshake nicht zusammen.');
  }
  const hello = createHello({
    role: 'tracker',
    clientId: String(options.clientId || 'ga-tracker-local').trim(),
    appVersion: trackerVersion,
    capabilities: TRACKER_EFB_HTTP_CAPABILITIES.concat(Array.isArray(options.extraCapabilities) ? options.extraCapabilities : []),
    id: options.id,
    timestamp: options.timestamp
  });
  hello.payload = {
    ...hello.payload,
    trackerVersionCode,
    runtimeChannel: String(options.runtimeChannel || '').trim().toLowerCase() === 'alpha' ? 'alpha' : 'stable',
    transport: 'http-loopback'
  };
  return hello;
}

function jsonResponse(response, statusCode, value) {
  const body = Buffer.from(`${JSON.stringify(value)}\n`, 'utf8');
  response.writeHead(statusCode, {
    'Access-Control-Allow-Headers': 'Accept, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
    'Content-Length': body.length,
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(body);
}

function emptyResponse(response, statusCode = 204) {
  response.writeHead(statusCode, {
    'Access-Control-Allow-Headers': 'Accept, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Private-Network': 'true',
    'Cache-Control': 'no-store',
    'Content-Length': 0,
    'X-Content-Type-Options': 'nosniff'
  });
  response.end();
}

function sanitizeLogField(value, limit = 240) {
  let text = '';
  if (typeof value === 'string') text = value;
  else if (value != null) {
    try { text = typeof value === 'object' ? JSON.stringify(value) : String(value); } catch (_) { text = String(value); }
  }
  return text.replace(/[\r\n\t]+/g, ' ').replace(/[\x00-\x1f\x7f]/g, '').slice(0, limit);
}

function readRawBody(request, maxBytes) {
  return new Promise((resolve, reject) => {
    const declaredLength = Number(request.headers['content-length']);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      request.resume();
      reject(Object.assign(new Error('payload_too_large'), { statusCode: 413 }));
      return;
    }
    const chunks = [];
    let length = 0;
    request.on('data', (chunk) => { length += chunk.length; if (length <= maxBytes) chunks.push(chunk); });
    request.on('end', () => {
      if (length > maxBytes) reject(Object.assign(new Error('payload_too_large'), { statusCode: 413 }));
      else resolve(Buffer.concat(chunks));
    });
    request.on('aborted', () => reject(Object.assign(new Error('request_aborted'), { statusCode: 400 })));
    request.on('error', reject);
  });
}

function readJsonBody(request, maxBytes = MAX_EFB_CLIENT_LOG_BYTES) {
  return new Promise((resolve, reject) => {
    const declaredLength = Number(request.headers['content-length']);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      request.resume();
      reject(Object.assign(new Error('payload_too_large'), { statusCode: 413 }));
      return;
    }
    const chunks = [];
    let length = 0;
    request.on('data', (chunk) => {
      length += chunk.length;
      if (length <= maxBytes) chunks.push(chunk);
    });
    request.on('end', () => {
      if (length > maxBytes) {
        reject(Object.assign(new Error('payload_too_large'), { statusCode: 413 }));
        return;
      }
      try {
        const value = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid_payload');
        resolve(value);
      } catch (error) {
        reject(Object.assign(error, { statusCode: 400 }));
      }
    });
    request.on('aborted', () => reject(Object.assign(new Error('request_aborted'), { statusCode: 400 })));
    request.on('error', (error) => reject(Object.assign(error, { statusCode: 400 })));
  });
}

function htmlResponse(response, statusCode, value) {
  const body = Buffer.from(String(value || ''), 'utf8');
  response.writeHead(statusCode, {
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
    'Content-Length': body.length,
    'Content-Type': 'text/html; charset=utf-8',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(body);
}

function assetResponse(response, statusCode, asset) {
  const body = Buffer.isBuffer(asset?.body) ? asset.body : Buffer.from(asset?.body || '');
  response.writeHead(statusCode, {
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
    'Content-Length': body.length,
    'Content-Type': String(asset?.contentType || 'application/octet-stream'),
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(body);
}

function tileResponse(response, tile) {
  const body = Buffer.isBuffer(tile?.body) ? tile.body : Buffer.from(tile?.body || '');
  response.writeHead(200, {
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'public, max-age=86400',
    'Content-Length': body.length,
    'Content-Type': String(tile?.contentType || 'image/png'),
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-EFB-Tile-Cache': String(tile?.cache || 'miss')
  });
  response.end(body);
}

function audioResponse(response, audio) {
  const body = Buffer.isBuffer(audio?.body) ? audio.body : Buffer.from(audio?.body || '');
  response.writeHead(200, {
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
    'Content-Length': body.length,
    'Content-Type': String(audio?.contentType || 'application/octet-stream'),
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-GA-Voice-Effect': String(audio?.effectId || '')
  });
  response.end(body);
}

function parseVoiceJobPath(pathname) {
  const match = String(pathname || '').match(/^\/api\/v1\/voice\/jobs\/([^/]+?)(\/(?:audio|cue|before:[0-7]|after:[0-7]))?$/);
  if (!match) return null;
  try {
    return {
      effectId: decodeURIComponent(match[1]),
      audio: match[2] === '/audio',
      cue: match[2] === '/cue',
      sequence: /^\/(before|after):([0-7])$/.exec(match[2] || '')
    };
  } catch (_) {
    return null;
  }
}

function createTrackerEfbHttpServer(options = {}) {
  const host = String(options.host || DEFAULT_EFB_HTTP_HOST).trim();
  const port = Number(options.port ?? DEFAULT_EFB_HTTP_PORT);
  if (!['127.0.0.1', '::1'].includes(host)) throw new Error('Der EFB-HTTP-Server darf nur an Loopback gebunden werden.');
  if (!Number.isSafeInteger(port) || port < 0 || port > 65535) throw new Error('Ungueltiger lokaler EFB-HTTP-Port.');
  const hello = decodeMessage(options.hello);
  if (hello.type !== 'protocol.hello' || hello.payload?.role !== 'tracker') throw new Error('Der EFB-HTTP-Server benoetigt ein gueltiges Tracker-Hello.');
  const getStatus = typeof options.getStatus === 'function' ? options.getStatus : () => ({});
  // Local view lifetime only; never sent through a relay or stored in a mission.
  const viewSessionId = crypto.randomBytes(16).toString('hex');
  const getSnapshot = typeof options.getSnapshot === 'function' ? options.getSnapshot : () => null;
  const getMapSnapshot = typeof options.getMapSnapshot === 'function' ? options.getMapSnapshot : () => null;
  // Ziel des Freiflug-Passagiers: eigene Markierung, auch ohne Route (Etappe 6).
  const getCompanionGoal = typeof options.getCompanionGoal === 'function' ? options.getCompanionGoal : () => null;
  // Funk-Liste der Route aus dem Tracker (v702) fuer das Radio-Menue im EFB.
  const getRadioList = typeof options.getRadioList === 'function' ? options.getRadioList : () => null;
  const getMissionSnapshot = typeof options.getMissionSnapshot === 'function' ? options.getMissionSnapshot : () => null;
  const getChecklistSnapshot = typeof options.getChecklistSnapshot === 'function' ? options.getChecklistSnapshot : () => null;
  const voiceService = options.voiceService && typeof options.voiceService === 'object' ? options.voiceService : null;
  const audioControl = options.audioControl || null;
  const displayControl = options.displayControl || null;
  const navcomPreferences = options.navcomPreferences || null;
  const favoriteAirports = options.favoriteAirports || null;
  const aircraftIcons = options.aircraftIcons || null;
  const audioAssets = options.audioAssets || null;
  const cockpitControl = options.cockpitControl && typeof options.cockpitControl === 'object' ? options.cockpitControl : null;
  const desktopControlToken = String(options.desktopControlToken || '').trim();
  const hardResetMission = typeof options.hardResetMission === 'function' ? options.hardResetMission : null;
  const paxSpeech = typeof options.paxSpeech === 'function' ? options.paxSpeech : null;
  const setVoicePlan = typeof options.setVoicePlan === 'function' ? options.setVoicePlan : null;
  const setVoiceSttPin = typeof options.setVoiceSttPin === 'function' ? options.setVoiceSttPin : null;
  const shutdown = typeof options.shutdown === 'function' ? options.shutdown : null;
  const shutdownGraceMs = typeof options.shutdownGraceMs === 'function' ? options.shutdownGraceMs : () => 0;
  const log = typeof options.log === 'function' ? options.log : () => {};
  let server = null;
  const loggedAssets = new Set();
  // One outstanding local request per view. Wake on source data, not a poll
  // interval; slow views receive the latest snapshot instead of a frame queue.
  let flightRevision = 0;
  const flightWaiters = new Set();
  function waitForFlight(request, response, after) {
    if (after !== String(flightRevision) || flightWaiters.size >= 32) return Promise.resolve();
    return new Promise(resolve => {
      const finish = () => {
        clearTimeout(timer); flightWaiters.delete(finish);
        response.off('close', finish); resolve();
      };
      const timer = setTimeout(finish, 1500);
      flightWaiters.add(finish);
      response.once('close', finish);
    });
  }
  let clientLogWindowStartedAt = 0;
  let clientLogCount = 0;
  let clientLogRateLimitReported = false;
  const tileProxy = createTrackerEfbTileProxy({
    fetchRemote: options.fetchRemote,
    renderEndpoint: options.renderEndpoint,
    cacheDir: options.tileCacheDir || '',
    log
  });
  const vectorMapViews = new Map();
  let vectorMapInUse = null;
  const mapContextProvider = options.mapContextProvider || createTrackerEfbMapContextProvider({
    fetchRemote: options.fetchRemote,
    getCurrentAltitudeFt: () => safeObject(getSnapshot()).alt,
    log
  });

  const handler = async (request, response) => {
    if (!isLoopbackAddress(request.socket?.remoteAddress)) {
      jsonResponse(response, 403, { error: 'loopback_only' });
      return;
    }
    if (!isAllowedRequestOrigin(request)) {
      request.resume();
      log(`EFB_ORIGIN_REJECT origin=${sanitizeLogField(request.headers.origin, 120)} method=${sanitizeLogField(request.method, 10)}`);
      jsonResponse(response, 403, { error: 'origin_rejected' });
      return;
    }
    if (request.method === 'OPTIONS') {
      emptyResponse(response);
      return;
    }
    let pathname = '';
    let requestUrl = null;
    try { requestUrl = new URL(request.url || '/', `http://${host}`); pathname = requestUrl.pathname; } catch (_) {}
    if (pathname === '/api/v1/media/control') {
      const origin = String(request.headers.origin || '').trim();
      const localOrigin = !origin || /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(origin);
      if (!localOrigin || !options.mediaControl || !cockpitControl) {
        request.resume(); jsonResponse(response, localOrigin ? 503 : 403, { ok: false, error: localOrigin ? 'media_desktop_unavailable' : 'media_origin_rejected' }); return;
      }
      if (request.method !== 'POST') { request.resume(); jsonResponse(response, 405, { ok: false, error: 'method_not_allowed' }); return; }
      try {
        const command = await readJsonBody(request, 4096);
        const auth = cockpitControl.authenticate(command);
        if (!auth.ok || !['efb', 'toolbar'].includes(auth.session.role)) {
          jsonResponse(response, 401, { ok: false, error: 'cockpit_session_invalid' }); return;
        }
        // The authenticated view owns its duck lease and command namespace.
        const result = await options.mediaControl({ clientId: 'local:' + auth.session.sessionId, commandId: command.commandId, payload: command.payload });
        jsonResponse(response, 200, result);
      } catch (error) { jsonResponse(response, 400, { ok: false, error: error.code || error.message || 'media_command_invalid' }); }
      return;
    }
    if (pathname === '/api/v1/aircraft-icons') {
      // Read-only aircraft preset icons for the loopback-hosted EFB view.
      const origin = String(request.headers.origin || '').trim();
      const trusted = !origin || /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(origin);
      request.resume();
      if (!aircraftIcons || !trusted) { jsonResponse(response, trusted ? 503 : 403, { error: 'aircraft_icons_unavailable' }); return; }
      if (request.method !== 'GET') { jsonResponse(response, 405, { error: 'method_not_allowed' }); return; }
      void aircraftIcons.refresh();
      jsonResponse(response, 200, aircraftIcons.state());
      return;
    }
    if (pathname === '/api/v1/favorite-airports') {
      // Read-only presentation data for the loopback-hosted EFB view.
      const origin = String(request.headers.origin || '').trim();
      const trusted = !origin || /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(origin);
      request.resume();
      if (!favoriteAirports || !trusted) { jsonResponse(response, trusted ? 503 : 403, { error: 'favorite_airports_unavailable' }); return; }
      if (request.method !== 'GET') { jsonResponse(response, 405, { error: 'method_not_allowed' }); return; }
      void favoriteAirports.refresh();
      jsonResponse(response, 200, favoriteAirports.state());
      return;
    }
    if (pathname === '/api/v1/navcom/settings') {
      const origin = String(request.headers.origin || '').trim();
      const trusted = !origin || /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(origin);
      if (!navcomPreferences || !trusted) {
        request.resume(); jsonResponse(response, trusted ? 503 : 403, { error: 'navcom_settings_unavailable' }); return;
      }
      try {
        if (request.method === 'GET') {
          void navcomPreferences.refresh();
          jsonResponse(response, 200, navcomPreferences.state());
        }
        else if (request.method === 'POST') {
          const command = await readJsonBody(request, 256);
          const result = navcomPreferences.update(command?.mode);
          jsonResponse(response, result.ok ? 200 : 400, result);
        } else { request.resume(); jsonResponse(response, 405, { error: 'method_not_allowed' }); }
      } catch (_) { jsonResponse(response, 400, { error: 'invalid_navcom_settings' }); }
      return;
    }
    if (pathname === '/api/v1/display/settings') {
      // This endpoint is for the loopback-hosted view, never a remote website.
      const origin = String(request.headers.origin || '').trim();
      const trusted = !origin || /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(origin);
      if (!displayControl || !trusted) {
        request.resume(); jsonResponse(response, trusted ? 503 : 403, { error: 'display_settings_unavailable' }); return;
      }
      try {
        if (request.method === 'GET') jsonResponse(response, 200, { display: displayControl.snapshot() });
        else if (request.method === 'POST') {
          const command = await readJsonBody(request, 4096);
          const result = displayControl.update(command);
          const saved = command?.ui?.storage;
          if (saved && (saved.ga_weather_source || saved.ga_weather_render_mode) || !result.ok) {
            log(`EFB_DISPLAY_SAVE ok=${result.ok} error=${result.error || '-'} keys=${sanitizeLogField(Object.keys(command?.ui || command?.initializeUi || command || {}).join(','), 200)} weatherSource=${sanitizeLogField(saved?.ga_weather_source || '-', 32)} weatherStyle=${sanitizeLogField(saved?.ga_weather_render_mode || '-', 32)}`);
          }
          jsonResponse(response, result.ok ? 200 : result.error === 'display_settings_write_failed' ? 500 : 400, result);
        } else { request.resume(); jsonResponse(response, 405, { error: 'method_not_allowed' }); }
      } catch (_) { jsonResponse(response, 400, { error: 'invalid_display_settings' }); }
      return;
    }
    if (pathname === '/api/v1/pax/activity' && request.method === 'POST') {
      request.resume();
      if (!hasDesktopControlToken(request, desktopControlToken)) {
        jsonResponse(response, 403, { error: 'desktop_token_required' }); return;
      }
      const ok = options.companion?.activity?.accept(request.headers['x-ga-pax-activity']) === true;
      jsonResponse(response, ok ? 200 : 400, { ok });
      return;
    }
    if (pathname === '/api/v1/audio/playback' && request.method === 'POST') {
      if (!audioControl || !voiceService || !isTrustedVoiceOrigin(request)) {
        request.resume(); jsonResponse(response, 403, { error: 'audio_unavailable' }); return;
      }
      try {
        const command = await readJsonBody(request, 4096);
        if (command.deviceId === 'pc' && !hasDesktopControlToken(request, desktopControlToken)) {
          jsonResponse(response, 403, { error: 'desktop_token_required' }); return;
        }
        if (command.deviceId === 'pc' && request.headers['x-ga-pax-activity']) {
          options.companion?.activity?.accept(request.headers['x-ga-pax-activity']);
        }
        jsonResponse(response, 200, handleVoiceRelay(voiceService, command, audioControl, options.navigationWarnings, options.companion));
      } catch (error) { jsonResponse(response, 400, { error: error.code || error.message || 'invalid_audio_request' }); }
      return;
    }
    if (pathname === '/api/v1/audio/settings') {
      if (!audioControl || !isTrustedVoiceOrigin(request)) {
        request.resume(); jsonResponse(response, audioControl ? 403 : 503, { error: 'audio_control_unavailable' }); return;
      }
      try {
        // PC settings continue to poll while a radio hold suspends playback.
        if (request.method === 'GET' && request.headers['x-ga-pax-activity'] && hasDesktopControlToken(request, desktopControlToken)) {
          options.companion?.activity?.accept(request.headers['x-ga-pax-activity']);
        }
        if (request.method === 'GET') jsonResponse(response, 200, { audio: options.getAudioSnapshot ? options.getAudioSnapshot() : { ...audioControl.snapshot(), playback: voiceService?.publicState?.() || null } });
        else if (request.method === 'POST') {
          const result = audioControl.update(await readJsonBody(request, 4096));
          jsonResponse(response, result.ok ? 200 : result.error === 'audio_revision_conflict' ? 409 : 500, result);
        } else { request.resume(); jsonResponse(response, 405, { error: 'method_not_allowed' }); }
      } catch (_) { jsonResponse(response, 400, { error: 'invalid_audio_request' }); }
      return;
    }
    if (pathname.startsWith('/api/v1/audio/assets/')) {
      if (!audioAssets || request.method !== 'GET' || !isTrustedVoiceOrigin(request)) {
        request.resume(); jsonResponse(response, 403, { error: 'audio_asset_unavailable' }); return;
      }
      try {
        const asset = await audioAssets.read(decodeURIComponent(pathname.slice('/api/v1/audio/assets/'.length)));
        const extension = asset.path.split('.').pop();
        response.writeHead(200, { 'Content-Type': extension === 'wav' ? 'audio/wav' : extension === 'm4a' ? 'audio/mp4' : 'audio/mpeg',
          'Content-Length': asset.bytes.length, 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'private, max-age=3600' });
        response.end(asset.bytes);
      } catch (error) { jsonResponse(response, error.message === 'invalid_audio_asset' ? 400 : 502, { error: 'audio_asset_failed' }); }
      return;
    }
    if (request.method === 'POST' && pathname === EFB_CLIENT_LOG_PATH) {
      const now = Date.now();
      if (!clientLogWindowStartedAt || now - clientLogWindowStartedAt >= 60000) {
        clientLogWindowStartedAt = now;
        clientLogCount = 0;
        clientLogRateLimitReported = false;
      }
      clientLogCount += 1;
      if (clientLogCount > MAX_EFB_CLIENT_LOGS_PER_MINUTE) {
        request.resume();
        if (!clientLogRateLimitReported) {
          log(`EFB_CLIENT_RATE_LIMIT limit=${MAX_EFB_CLIENT_LOGS_PER_MINUTE}`);
          clientLogRateLimitReported = true;
        }
        jsonResponse(response, 429, { error: 'rate_limited' });
        return;
      }
      try {
        const entry = await readJsonBody(request);
        const level = sanitizeLogField(entry.level || 'info', 12).toLowerCase();
        const event = sanitizeLogField(entry.event || 'client', 48);
        const stage = sanitizeLogField(entry.stage, 80);
        const sessionId = sanitizeLogField(entry.sessionId, 80);
        const channel = sanitizeLogField(entry.channel, 120);
        const message = sanitizeLogField(entry.message, 320).replace(/"/g, "'");
        const details = sanitizeLogField(entry.details, 800).replace(/"/g, "'");
        log(`EFB_CLIENT level=${level} event=${event} stage=${stage} session=${sessionId} channel=${channel} message="${message}" details="${details}"`);
        emptyResponse(response);
      } catch (error) {
        const statusCode = Number(error?.statusCode) === 413 ? 413 : 400;
        log(`EFB_CLIENT_REJECT status=${statusCode} error=${sanitizeLogField(error?.message || error, 120)}`);
        jsonResponse(response, statusCode, { error: statusCode === 413 ? 'payload_too_large' : 'invalid_payload' });
      }
      return;
    }
    // Desktop app stops the engine: answer first, then sign off and exit.
    if (request.method === 'POST' && pathname === TRACKER_SHUTDOWN_PATH) {
      request.resume();
      if (!shutdown || !hasDesktopControlToken(request, desktopControlToken)) {
        jsonResponse(response, shutdown ? 403 : 503, { error: shutdown ? 'tracker_desktop_control_rejected' : 'tracker_shutdown_unavailable' });
        return;
      }
      // graceMs: der Tracker sichert vor dem Beenden noch etwas (Gedächtnis); ältere Desktops ignorieren es.
      let graceMs = 0;
      try { graceMs = Math.max(0, Math.min(30000, Math.round(Number(shutdownGraceMs()) || 0))); } catch (_) { graceMs = 0; }
      jsonResponse(response, 202, { hello, message: createMessage('tracker.shutdown', { accepted: true, ...(graceMs ? { graceMs } : {}) }) });
      setImmediate(() => { void shutdown(); });
      return;
    }
    // EFB layer menu: the desktop-rendered vector map is listed only when the
    // desktop app started this tracker with its renderer.
    if (request.method === 'GET' && pathname === TRACKER_MAP_RENDER_STATUS_PATH) {
      jsonResponse(response, 200, { hello, message: createMessage('tracker.map-render', { vfrVector: tileProxy.desktopRenderAvailable() }) });
      return;
    }
    if (request.method === 'POST' && pathname === TRACKER_MAP_RENDER_VIEW_PATH) {
      if (!cockpitControl || !isTrustedCockpitOrigin(request)) {
        request.resume();
        jsonResponse(response, 403, { error: 'cockpit_origin_rejected' });
        return;
      }
      try {
        const view = await readJsonBody(request, 1024);
        const auth = cockpitControl.authenticate(view);
        if (!auth.ok || !['efb', 'toolbar'].includes(auth.session.role)) {
          jsonResponse(response, 401, { error: 'cockpit_session_invalid' });
          return;
        }
        if (typeof view.active !== 'boolean' || !Number.isSafeInteger(view.revision) || view.revision < 1) {
          jsonResponse(response, 400, { error: 'invalid_map_view' });
          return;
        }
        const sessionId = auth.session.sessionId;
        if (view.revision > (vectorMapViews.get(sessionId)?.revision || 0)) {
          vectorMapViews.set(sessionId, { active: view.active, revision: view.revision });
        }
        const liveViews = cockpitControl.publicState().sessions
          .filter(session => session.role === 'efb' || session.role === 'toolbar');
        const liveIds = new Set(liveViews.map(session => session.sessionId));
        for (const id of vectorMapViews.keys()) {
          if (!liveIds.has(id)) vectorMapViews.delete(id);
        }
        // An EFB view that has registered but has not reported its layer may
        // already be loading the vector map. Defer to the normal idle timeout.
        const hasVectorView = liveViews.some(session => vectorMapViews.get(session.sessionId)?.active === true);
        const allViewsInactive = liveViews.every(session => vectorMapViews.get(session.sessionId)?.active === false);
        if ((vectorMapInUse !== true && hasVectorView) || (vectorMapInUse !== false && allViewsInactive)) {
          vectorMapInUse = hasVectorView;
          tileProxy.setDesktopRenderActive(vectorMapInUse);
        }
        jsonResponse(response, 200, { ok: true });
      } catch (error) {
        jsonResponse(response, Number(error?.statusCode) || 400, { error: error?.code || 'invalid_request' });
      }
      return;
    }
    // Local map tile cache: size for the desktop app, clearing only with its control token.
    if (request.method === 'GET' && pathname === TRACKER_MAP_TILE_CACHE_PATH) {
      jsonResponse(response, 200, { hello, message: createMessage('tracker.map-tile-cache', await tileProxy.stats()) });
      return;
    }
    if (request.method === 'POST' && pathname === TRACKER_MAP_TILE_CACHE_CLEAR_PATH) {
      request.resume();
      if (!hasDesktopControlToken(request, desktopControlToken)) {
        jsonResponse(response, 403, { error: 'tracker_desktop_control_rejected' });
        return;
      }
      try {
        const result = await tileProxy.clear();
        jsonResponse(response, 200, { hello, message: createMessage('tracker.map-tile-cache.clear', Object.assign(result, await tileProxy.stats())) });
      } catch (error) {
        log(`EFB_TILE_CACHE_CLEAR_ERROR error=${sanitizeLogField(error?.message || error, 120)}`);
        jsonResponse(response, 500, { error: 'map_tile_cache_clear_failed' });
      }
      return;
    }
    if (request.method === 'POST' && pathname === TRACKER_VOICE_PLAN_PATH) {
      if (!hasDesktopControlToken(request, desktopControlToken)) {
        request.resume();
        jsonResponse(response, 403, { error: 'tracker_desktop_control_rejected' });
        return;
      }
      if (!setVoicePlan) {
        request.resume();
        jsonResponse(response, 503, { error: 'voice_plan_unavailable' });
        return;
      }
      try {
        const payload = await readJsonBody(request, MAX_TRACKER_CONTROL_REQUEST_BYTES);
        const result = { ok: true, plan: setVoicePlan(payload?.plan) };
        // Optional: Testschalter Erkennung (sttPin 'lite' oder '') ohne Tracker-Neustart.
        if (typeof payload?.sttPin === 'string' && setVoiceSttPin) result.sttPin = setVoiceSttPin(payload.sttPin);
        jsonResponse(response, 200, { hello, message: createMessage('tracker.voice.plan', result) });
      } catch (error) {
        jsonResponse(response, error?.statusCode || 400, { error: 'voice_plan_invalid' });
      }
      return;
    }
    if (request.method === 'POST' && (pathname === TRACKER_PAX_SPEECH_PATH || pathname === TRACKER_PAX_SPEECH_TEST_PATH)) {
      if (!hasDesktopControlToken(request, desktopControlToken)) {
        request.resume();
        jsonResponse(response, 403, { error: 'tracker_desktop_control_rejected' });
        return;
      }
      if (!paxSpeech) {
        request.resume();
        jsonResponse(response, 503, { error: 'pax_speech_unavailable' });
        return;
      }
      try {
        const audio = await readRawBody(request, MAX_PAX_SPEECH_BYTES);
        // Desktop: Messwerte der Aufnahme (Wartezeit bis Mikrofonton, Kaltstart), nur Zahlen.
        const micHeader = /^wait=(\d{1,5});cold=([01])$/.exec(String(request.headers['x-ga-pax-mic'] || ''));
        const mic = micHeader ? { waitMs: Number(micHeader[1]), cold: micHeader[2] === '1' } : null;
        const captured = request.headers['x-ga-pax-captured'];
        const result = await paxSpeech(audio, { ...(captured !== undefined ? { capturedAt: Number(captured) } : {}), test: pathname === TRACKER_PAX_SPEECH_TEST_PATH, ...(mic ? { mic } : {}) });
        jsonResponse(response, 200, { hello, message: createMessage('tracker.pax.speech', result) });
      } catch (error) {
        log(`PAX_SPEECH_ERROR error=${sanitizeLogField(error?.message || error, 120)}`);
        jsonResponse(response, error?.statusCode || 500, { error: error?.statusCode === 413 ? 'audio_too_long' : 'pax_speech_failed' });
      }
      return;
    }
    if (request.method === 'POST' && pathname === TRACKER_MISSION_HARD_RESET_PATH) {
      if (!hardResetMission) {
        request.resume();
        jsonResponse(response, 503, { error: 'tracker_mission_reset_unavailable' });
        return;
      }
      if (!hasDesktopControlToken(request, desktopControlToken)) {
        request.resume();
        jsonResponse(response, 403, { error: 'tracker_desktop_control_rejected' });
        return;
      }
      try {
        const payload = await readJsonBody(request, MAX_TRACKER_CONTROL_REQUEST_BYTES);
        const result = await hardResetMission(payload);
        const statusCode = result?.status === 'conflict' ? 409
          : (result?.status === 'blocked' ? 423 : (result?.ok === false ? 400 : 200));
        jsonResponse(response, statusCode, {
          hello,
          message: createMessage('tracker.mission.hard-reset', result)
        });
      } catch (error) {
        const statusCode = Math.max(400, Math.min(599, Number(error?.statusCode) || 400));
        log(`TRACKER_MISSION_HARD_RESET_REJECT status=${statusCode} code=${sanitizeLogField(error?.code || 'invalid_request', 80)}`);
        jsonResponse(response, statusCode, { error: error?.code || 'invalid_request' });
      }
      return;
    }
    if (request.method === 'POST' && [
      EFB_COCKPIT_SESSION_PATH,
      EFB_COCKPIT_SESSION_HEARTBEAT_PATH,
      EFB_COCKPIT_SESSION_RELEASE_PATH,
      EFB_MISSION_INTENT_PATH,
      '/api/v1/cockpit/tools'
    ].includes(pathname)) {
      if (!cockpitControl || !isTrustedCockpitOrigin(request)) {
        request.resume();
        jsonResponse(response, cockpitControl ? 403 : 503, { error: cockpitControl ? 'cockpit_origin_rejected' : 'cockpit_sessions_unavailable' });
        return;
      }
      try {
        const payload = await readJsonBody(request, MAX_EFB_COCKPIT_REQUEST_BYTES);
        let result;
        let messageType = 'cockpit.session';
        if (pathname === EFB_COCKPIT_SESSION_PATH) result = cockpitControl.register(payload);
        else if (pathname === EFB_COCKPIT_SESSION_HEARTBEAT_PATH) result = cockpitControl.heartbeat(payload);
        else if (pathname === EFB_COCKPIT_SESSION_RELEASE_PATH) result = cockpitControl.release(payload);
        else if (pathname === '/api/v1/cockpit/tools') {
          messageType = 'cockpit.tool.ack';
          result = await cockpitControl.submitTool(payload);
        } else {
          messageType = 'mission.intent.ack';
          const startedAt = performance.now();
          log(`MISSION_INTENT_RECEIVED command=${sanitizeLogField(payload.commandId, 220)} intent=${sanitizeLogField(payload.intent, 80)}`);
          result = await cockpitControl.submitIntent({ ...payload, deferEffects: true });
          const committedAt = performance.now();
          // Local HTTP returns the presentation with the durable ACK. Do not
          // make clients queue a second request before releasing their intent.
          // Projection failure must never turn an accepted mutation into failure.
          if (result?.ok === true || ['mission_revision_conflict', 'mission_run_conflict', 'mission_intent_not_allowed_in_state'].includes(result?.error)) {
            try {
              const snapshot = getMissionSnapshot();
              result = { ...result, missionSnapshot: snapshot && typeof snapshot === 'object'
                ? { ...snapshot, available: snapshot.available !== false }
                : { available: false } };
            } catch (error) {
              log(`MISSION_INTENT_PROJECTION_ERROR command=${sanitizeLogField(payload.commandId, 220)} error=${sanitizeLogField(error?.message, 160)}`);
            }
          }
          log(`MISSION_INTENT_HTTP command=${sanitizeLogField(payload.commandId, 220)} intent=${sanitizeLogField(payload.intent, 80)} submitMs=${Math.round(committedAt - startedAt)} projectionMs=${Math.round(performance.now() - committedAt)} status=${sanitizeLogField(result?.status, 40)}`);
        }
        let statusCode = 200;
        if (result?.status === 'conflict') statusCode = 409;
        else if (result?.status === 'blocked') statusCode = 423;
        else if (result?.status === 'rate_limited') statusCode = 429;
        else if (result?.ok === false) statusCode = ['cockpit_session_required', 'cockpit_session_invalid'].includes(result?.error) ? 401 : 400;
        jsonResponse(response, statusCode, { hello, message: createMessage(messageType, result) });
      } catch (error) {
        const statusCode = Math.max(400, Math.min(599, Number(error?.statusCode) || 400));
        log(`EFB_COCKPIT_REJECT path=${sanitizeLogField(pathname, 120)} status=${statusCode} code=${sanitizeLogField(error?.code || 'invalid_request', 80)}`);
        jsonResponse(response, statusCode, { error: error?.code || 'invalid_request' });
      }
      return;
    }
    if (request.method === 'POST' && [
      EFB_VOICE_JOB_PATH,
      EFB_VOICE_PLAYBACK_CLAIM_PATH,
      EFB_VOICE_PLAYBACK_RELEASE_PATH
    ].includes(pathname)) {
      if (!voiceService || !isTrustedVoiceOrigin(request)) {
        request.resume();
        jsonResponse(response, voiceService ? 403 : 503, { error: voiceService ? 'voice_origin_rejected' : 'voice_unavailable' });
        return;
      }
      try {
        const payload = await readJsonBody(request, MAX_EFB_VOICE_REQUEST_BYTES);
        if (audioControl && payload.deviceId === 'pc' && !hasDesktopControlToken(request, desktopControlToken)) {
          jsonResponse(response, 403, { error: 'desktop_token_required' }); return;
        }
        let result;
        if (pathname === EFB_VOICE_JOB_PATH) result = voiceService.request(payload);
        else if (pathname === EFB_VOICE_PLAYBACK_CLAIM_PATH) result = voiceService.claimPlayback(payload);
        else result = voiceService.releasePlayback(payload);
        if (pathname === EFB_VOICE_PLAYBACK_CLAIM_PATH) {
          log(`EFB_VOICE_PLAYBACK_CLAIM effect=${sanitizeLogField(payload?.effectId || '', 220)} client=${sanitizeLogField(payload?.clientId || '', 160)} claimed=${result?.claimed === true ? 1 : 0} reason=${sanitizeLogField(result?.reason || 'none', 80)}`);
        } else if (pathname === EFB_VOICE_PLAYBACK_RELEASE_PATH) {
          log(`EFB_VOICE_PLAYBACK_RELEASE effect=${sanitizeLogField(payload?.effectId || '', 220)} client=${sanitizeLogField(payload?.clientId || '', 160)} completed=${result?.completed === true ? 1 : 0}`);
        }
        jsonResponse(response, pathname === EFB_VOICE_JOB_PATH && result?.status === 'pending' ? 202 : 200, {
          hello,
          message: createMessage(pathname === EFB_VOICE_JOB_PATH ? 'voice.job' : 'voice.playback', result)
        });
      } catch (error) {
        const statusCode = Math.max(400, Math.min(599, Number(error?.statusCode) || 400));
        log(`EFB_VOICE_REJECT path=${sanitizeLogField(pathname, 120)} status=${statusCode} code=${sanitizeLogField(error?.code || 'invalid_request', 80)}`);
        jsonResponse(response, statusCode, { error: error?.code || 'invalid_request' });
      }
      return;
    }
    if (request.method === 'POST' && pathname === '/api/v1/profile-data') {
      if (!options.profileData || !isTrustedVoiceOrigin(request)) {
        request.resume(); jsonResponse(response, 403, { error: 'profile_data_unavailable' }); return;
      }
      const controller = new AbortController();
      const onClose = () => { if (!response.writableEnded) controller.abort(); };
      response.once('close', onClose);
      try {
        const body = await readJsonBody(request, 256 * 1024);
        if (!['terrain', 'airspaces', 'airports', 'aviation', 'mapAviation', 'navpoints', 'resource'].includes(body.kind)) throw new Error('invalid_profile_operation');
        const value = await options.profileData[body.kind](body.kind === 'resource' ? body.url : body.points, { body: body.body, signal: controller.signal });
        jsonResponse(response, 200, value);
      } catch (error) {
        const upstream = /http_(4[0-9]{2}|5[0-9]{2})/.exec(error.message);
        if (!controller.signal.aborted) jsonResponse(response, /^invalid_profile/.test(error.message) ? 400 : upstream ? Number(upstream[1]) : 502, { error: error.message });
      } finally { response.removeListener('close', onClose); }
      return;
    }
    if (request.method !== 'GET') {
      log(`EFB_HTTP_REJECT method=${sanitizeLogField(request.method, 12)} path=${sanitizeLogField(pathname, 160)}`);
      jsonResponse(response, 405, { error: 'method_not_allowed' });
      return;
    }
    if (pathname === '/api/v1/hello') {
      jsonResponse(response, 200, hello);
      return;
    }
    if (pathname === '/api/v1/status') {
      jsonResponse(response, 200, {
        hello,
        message: createMessage('tracker.status', {
          ...safeObject(getStatus()),
          display: (displayControl?.publicState ? displayControl.publicState() : displayControl?.snapshot()) || null,
          audio: audioControl?.snapshot() || null,
          cockpit: cockpitControl?.publicState?.() || { activeCount: 0, missionIntentsEnabled: false },
          voice: voiceService?.publicState?.() || { configured: false }
        })
      });
      return;
    }
    if (pathname === EFB_VOICE_PLAYBACK_NEXT_PATH) {
      if (!voiceService) {
        jsonResponse(response, 503, { error: 'voice_unavailable' });
        return;
      }
      const job = voiceService.getNextPlayback?.(String(requestUrl?.searchParams.get('clientId') || '').slice(0, 160)) || null;
      jsonResponse(response, 200, {
        hello,
        message: createMessage('voice.playback.next', {
          available: Boolean(job),
          job
        })
      });
      return;
    }
    if (pathname === EFB_COCKPIT_SESSION_PATH) {
      jsonResponse(response, 200, {
        hello,
        message: createMessage('cockpit.sessions', cockpitControl?.publicState?.() || {
          activeCount: 0,
          missionIntentsEnabled: false,
          sessions: []
        })
      });
      return;
    }
    const voiceJobRequest = parseVoiceJobPath(pathname);
    if (voiceJobRequest) {
      if (!voiceService) {
        jsonResponse(response, 503, { error: 'voice_unavailable' });
        return;
      }
      try {
        if (voiceJobRequest.audio || voiceJobRequest.cue || voiceJobRequest.sequence) {
          const audio = voiceJobRequest.cue
            ? voiceService.getCueAudio?.(voiceJobRequest.effectId)
            : voiceJobRequest.sequence
              ? voiceService.getCueAudio?.(voiceJobRequest.effectId, Number(voiceJobRequest.sequence[2]), voiceJobRequest.sequence[1])
            : voiceService.getAudio(voiceJobRequest.effectId, hasDesktopControlToken(request, desktopControlToken));
          if (!audio) jsonResponse(response, 404, { error: 'voice_audio_not_ready' });
          else audioResponse(response, audio);
        } else {
          const job = voiceService.get(voiceJobRequest.effectId);
          if (!job) jsonResponse(response, 404, { error: 'voice_job_not_found' });
          else jsonResponse(response, 200, { hello, message: createMessage('voice.job', job) });
        }
      } catch (error) {
        jsonResponse(response, Number(error?.statusCode) || 400, { error: error?.code || 'invalid_voice_job' });
      }
      return;
    }
    if (pathname === '/api/v1/snapshot') {
      await waitForFlight(request, response, requestUrl.searchParams.get('after'));
      if (response.destroyed) return;
      const snapshot = getSnapshot();
      jsonResponse(response, 200, {
        hello,
        message: createMessage('flight.snapshot', snapshot && typeof snapshot === 'object'
          ? { ...snapshot, available: true, viewSessionId, localRevision: flightRevision }
          : { available: false, viewSessionId, localRevision: flightRevision })
      });
      return;
    }
    if (pathname === '/api/v1/mission') {
      const snapshot = getMissionSnapshot();
      jsonResponse(response, 200, {
        hello,
        message: createMessage('mission.snapshot', snapshot && typeof snapshot === 'object'
          ? { ...snapshot, available: snapshot.available !== false }
          : { available: false })
      });
      return;
    }
    if (pathname === '/api/v1/checklists') {
      const snapshot = getChecklistSnapshot();
      jsonResponse(response, 200, {
        hello,
        message: createMessage('checklist.library', snapshot && typeof snapshot === 'object'
          ? { ...snapshot, available: true }
          : { available: false })
      });
      return;
    }
    if (pathname === '/api/v1/map') {
      const snapshot = await getMapSnapshot();
      let companionGoal = null;
      try { companionGoal = getCompanionGoal() || null; } catch { companionGoal = null; }
      jsonResponse(response, 200, {
        hello,
        message: createMessage('map.snapshot', snapshot && typeof snapshot === 'object'
          ? { ...snapshot, available: true, ...(companionGoal ? { companionGoal } : {}) }
          : { available: false, ...(companionGoal ? { companionGoal } : {}) })
      });
      return;
    }
    if (pathname === '/api/v1/radio-list') {
      const list = await getRadioList();
      jsonResponse(response, 200, { hello, message: createMessage('radio.list', list && typeof list === 'object'
        ? { ...list, available: true } : { available: false }) });
      return;
    }
    if (pathname === '/api/v1/map-context') {
      const contextRequest = parseTrackerEfbMapContextQuery(requestUrl?.searchParams);
      if (!contextRequest) {
        jsonResponse(response, 400, { error: 'invalid_map_context_coordinates' });
        return;
      }
      const context = await mapContextProvider.get(contextRequest);
      jsonResponse(response, 200, {
        hello,
        message: createMessage('map.context', context && typeof context === 'object'
          ? { ...context, available: true }
          : { available: false })
      });
      return;
    }
    if (pathname.startsWith('/api/v1/weather-satellite/')) {
      const coords = /^\/api\/v1\/weather-satellite\/(clouds|infrared)\/(\d{1,2})\/(\d{1,3})\/(\d{1,3})\.png$/.exec(pathname);
      if (!coords) {
        jsonResponse(response, 400, { error: 'invalid_profile_satellite_tile' });
      } else if (!options.profileData?.satelliteTile) {
        jsonResponse(response, 503, { error: 'satellite_unavailable' });
      } else {
        try {
          const body = await options.profileData.satelliteTile(coords[1], requestUrl.searchParams.get('time'),
            ...coords.slice(2).map(Number));
          tileResponse(response, { body });
        } catch (error) {
          jsonResponse(response, error.message === 'invalid_profile_satellite_tile' ? 400 : 502, { error: 'satellite_tile_unavailable' });
        }
      }
      return;
    }
    if (pathname.startsWith('/api/v1/terrain-avoid-tiles/')) {
      // Fertig eingefärbt (Coherent kann kein getImageData). Höhen ganzzahlig in ft.
      const coords = /^\/api\/v1\/terrain-avoid-tiles\/(\d{1,2})\/(\d{1,6})\/(\d{1,6})\.png$/.exec(pathname);
      const int = name => {
        const raw = requestUrl ? requestUrl.searchParams.get(name) : null;
        return raw !== null && /^-?\d{1,5}$/.test(raw) ? Number(raw) : NaN;
      };
      const [z, x, y] = coords ? coords.slice(1).map(Number) : [];
      const values = [int('alt'), int('warn'), int('safe')];
      if (!coords || z > 18 || x >= 2 ** z || y >= 2 ** z || !values.every(Number.isInteger)) {
        jsonResponse(response, 400, { error: 'invalid_terrain_avoid_tile' });
      } else if (!options.profileData?.terrainAvoidTile) {
        jsonResponse(response, 503, { error: 'terrain_unavailable' });
      } else {
        try { tileResponse(response, { body: await options.profileData.terrainAvoidTile(z, x, y, ...values) }); }
        catch (error) {
          jsonResponse(response, error?.message === 'invalid_terrain_avoid_tile' ? 400 : 502, { error: 'terrain_avoid_tile_unavailable' });
        }
      }
      return;
    }
    if (pathname.startsWith('/api/v1/terrain-tiles/')) {
      const coords = /^\/api\/v1\/terrain-tiles\/(\d{1,2})\/(\d{1,4})\/(\d{1,4})\.png$/.exec(pathname);
      const [z, x, y] = coords ? coords.slice(1).map(Number) : [];
      if (!coords || z > 13 || x >= 2 ** z || y >= 2 ** z) {
        jsonResponse(response, 400, { error: 'invalid_terrain_tile_coordinates' });
      } else if (!options.profileData?.terrainTile) {
        jsonResponse(response, 503, { error: 'terrain_unavailable' });
      } else {
        try { tileResponse(response, { body: await options.profileData.terrainTile(z, x, y) }); }
        catch (_) { jsonResponse(response, 502, { error: 'terrain_tile_unavailable' }); }
      }
      return;
    }
    const tileRequest = parseTrackerEfbTilePath(pathname, requestUrl ? requestUrl.search : '');
    if (tileRequest) {
      try {
        tileResponse(response, await tileProxy.get(tileRequest));
      } catch (error) {
        jsonResponse(response, 502, { error: 'tile_upstream_unavailable' });
      }
      return;
    }
    if (pathname === EFB_WEB_CLIENT_PATH) {
      let storage = null;
      try { storage = displayControl ? displayControl.snapshot().ui?.storage || null : null; } catch (_) {}
      // The stored weather choice handed to the view: shows whether a reset was a lost save or a lost load.
      log(`EFB_HTTP_PAGE path=${pathname} channel=${sanitizeLogField(requestUrl?.searchParams?.get('channel'), 120)} weatherSource=${storage?.ga_weather_source || '-'} weatherStyle=${storage?.ga_weather_render_mode || '-'}`);
      htmlResponse(response, 200, createTrackerEfbWebClientPage({ storage }));
      return;
    }
    if (pathname === EFB_WEB_CLIENT_PROBE_PATH) {
      htmlResponse(response, 200, createTrackerEfbProbePage());
      return;
    }
    const asset = getTrackerEfbWebClientAsset(pathname);
    if (asset) {
      if (!loggedAssets.has(pathname)) {
        loggedAssets.add(pathname);
        log(`EFB_HTTP_ASSET path=${sanitizeLogField(pathname, 180)} bytes=${Buffer.isBuffer(asset.body) ? asset.body.length : Buffer.byteLength(String(asset.body || ''))}`);
      }
      assetResponse(response, 200, asset);
      return;
    }
    log(`EFB_HTTP_NOT_FOUND path=${sanitizeLogField(pathname, 180)}`);
    jsonResponse(response, 404, { error: 'not_found' });
  };

  return {
    get address() {
      const address = server?.address?.();
      return address && typeof address === 'object' ? { host: address.address, port: address.port } : null;
    },
    get hello() { return hello; },
    notifyFlight() {
      flightRevision += 1;
      for (const wake of Array.from(flightWaiters)) wake();
    },
    async start() {
      if (server) return this.address;
      server = http.createServer((request, response) => {
        handler(request, response).catch((error) => {
          log(`EFB_HTTP_ERROR method=${sanitizeLogField(request.method, 12)} path=${sanitizeLogField(request.url, 180)} error=${sanitizeLogField(error?.message || error, 240)}`);
          if (!response.headersSent) jsonResponse(response, 500, { error: 'internal_error' });
          else response.end();
        });
      });
      server.on('clientError', (error, socket) => {
        log(`EFB_HTTP_CLIENT_ERROR ${sanitizeLogField(error?.message || error, 240)}`);
        try { socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); } catch (_) {}
      });
      await new Promise((resolve, reject) => {
        const onError = (error) => {
          server?.off('listening', onListening);
          server = null;
          reject(error);
        };
        const onListening = () => {
          server?.off('error', onError);
          resolve();
        };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(port, host);
      });
      log(`EFB_HTTP_LISTEN host=${this.address?.host || host} port=${this.address?.port || port}`);
      return this.address;
    },
    async stop() {
      const current = server;
      server = null;
      if (!current) return;
      for (const wake of Array.from(flightWaiters)) wake();
      await new Promise((resolve) => current.close(() => resolve()));
    }
  };
}

module.exports = {
  DEFAULT_EFB_HTTP_HOST,
  DEFAULT_EFB_HTTP_PORT,
  EFB_CLIENT_LOG_PATH,
  EFB_COCKPIT_SESSION_PATH,
  EFB_COCKPIT_SESSION_HEARTBEAT_PATH,
  EFB_COCKPIT_SESSION_RELEASE_PATH,
  EFB_MISSION_INTENT_PATH,
  TRACKER_MISSION_HARD_RESET_PATH,
  TRACKER_PAX_SPEECH_PATH,
  TRACKER_VOICE_PLAN_PATH,
  TRACKER_PAX_SPEECH_TEST_PATH,
  TRACKER_MAP_TILE_CACHE_CLEAR_PATH,
  TRACKER_MAP_TILE_CACHE_PATH,
  EFB_VOICE_JOB_PATH,
  EFB_VOICE_PLAYBACK_CLAIM_PATH,
  EFB_VOICE_PLAYBACK_NEXT_PATH,
  EFB_VOICE_PLAYBACK_RELEASE_PATH,
  MAX_EFB_CLIENT_LOG_BYTES,
  MAX_EFB_COCKPIT_REQUEST_BYTES,
  MAX_TRACKER_CONTROL_REQUEST_BYTES,
  MAX_EFB_VOICE_REQUEST_BYTES,
  TRACKER_EFB_HTTP_CAPABILITIES,
  createTrackerEfbHttpHello,
  createTrackerEfbHttpServer,
  hasDesktopControlToken,
  isLoopbackAddress,
  isAllowedRequestOrigin,
  isTrustedCockpitOrigin,
  isTrustedVoiceOrigin,
  parseVoiceJobPath
};
