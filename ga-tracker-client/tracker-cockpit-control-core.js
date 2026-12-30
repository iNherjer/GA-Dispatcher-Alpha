'use strict';

const crypto = require('node:crypto');
const weatherPresetCore = require('../mission-weather-preset-core.js');
const { normalizeCapabilities } = require('./tracker-efb-protocol-core');

const DEFAULT_SESSION_TTL_MS = 45000;
const DEFAULT_COMMAND_TTL_MS = 10 * 60 * 1000;
const MAX_SESSIONS = 32;
const MAX_COMMAND_RESULTS = 256;
const MAX_INTENTS_PER_MINUTE = 60;
const COCKPIT_ROLES = new Set(['web', 'efb', 'toolbar']);
const MISSION_INTENTS = new Set([
  'close_debrief',
  'resume_mission',
  'resume_teleport',
  'activate_cloud_mission',
  'sar_action',
  'poi_status',
  'poi_orientation',
  'poi_tell_more',
  'prepare_mission',
  'start_boarding',
  'update_boarding_layout',
  'open_cargo_window',
  'close_cargo_window',
  'set_manifest_item',
  'set_boardbook_time',
  'replace_equipment',
  'sign_manifest',
  'clear_manifest_signature',
  'confirm_load',
  'start_mission',
  'confirm_pickup',
  'confirm_unload',
  'request_pax_interaction',
  'training_ready',
  'training_abort',
  'training_extra',
  'training_repeat_exercise',
  'training_choose_exercise',
  'training_repeat_instruction',
  'training_end',
  // Pax-Menue (mission-pax-intent-core.js): Fragen und Missionsmeldungen. Ob sie
  // gerade erlaubt sind, entscheidet der Missionsadapter.
  'pax_wellbeing',
  'pax_cargo',
  'pax_weather',
  'pax_eta',
  'pax_flight_mood',
  'pax_destination_plans',
  'pax_flight_review',
  'pax_watch_airspace',
  'pax_free_question',
  'pax_not_understood',
  'poi_report_found',
  'fire_position',
  'fire_no_smoke',
  'fire_smoke_visible',
  'submit_compliance_evidence',
  'debug_force_compliance',
  'request_close',
  'abort_mission'
]);

function cleanString(value, maxLength = 180) {
  return String(value || '').trim().slice(0, maxLength);
}

function safeObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function publicRun(value) {
  const run = safeObject(value);
  if (!cleanString(run.missionId) || !cleanString(run.runId, 220)) return null;
  return {
    missionId: cleanString(run.missionId),
    runId: cleanString(run.runId, 220),
    authority: cleanString(run.authority, 40) || 'tracker',
    executionAuthority: cleanString(run.executionAuthority, 40) || null,
    state: cleanString(run.state, 60) || null,
    phase: cleanString(run.phase, 100) || null,
    revision: Math.max(0, Math.round(Number(run.revision) || 0)),
    stateHash: cleanString(run.stateHash, 160) || null,
    updatedAt: Number(run.updatedAt || 0) || null
  };
}

function publicSession(session) {
  if (!session) return null;
  return {
    sessionId: session.sessionId,
    clientId: session.clientId,
    role: session.role,
    appVersion: session.appVersion || null,
    capabilities: session.capabilities.slice(),
    audioPlaybackEnabled: session.audioPlaybackEnabled === true,
    createdAt: session.createdAt,
    lastSeenAt: session.lastSeenAt,
    expiresAt: session.expiresAt
  };
}

function resultError(error, details = {}) {
  return { ok: false, status: 'error', error, ...details };
}

function createTrackerCockpitControl(options = {}) {
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const sessionTtlMs = Math.max(15000, Math.min(5 * 60 * 1000, Number(options.sessionTtlMs) || DEFAULT_SESSION_TTL_MS));
  const commandTtlMs = Math.max(sessionTtlMs, Number(options.commandTtlMs) || DEFAULT_COMMAND_TTL_MS);
  const idFactory = typeof options.idFactory === 'function'
    ? options.idFactory
    : prefix => `${prefix}-${crypto.randomBytes(18).toString('base64url')}`;
  const tokenFactory = typeof options.tokenFactory === 'function'
    ? options.tokenFactory
    : () => crypto.randomBytes(32).toString('base64url');
  const getMissionRun = typeof options.getMissionRun === 'function' ? options.getMissionRun : () => null;
  const executeIntent = typeof options.executeIntent === 'function' ? options.executeIntent : null;
  const activateMission = typeof options.activateMission === 'function' ? options.activateMission : null;
  const configuredExecutionAuthority = cleanString(options.executionAuthority, 40) || (executeIntent ? 'tracker' : 'web');
  const getExecutionAuthority = typeof options.getExecutionAuthority === 'function'
    ? options.getExecutionAuthority
    : () => configuredExecutionAuthority;
  const executionAuthority = () => cleanString(getExecutionAuthority(), 40) || configuredExecutionAuthority;
  const sessions = new Map();
  const commandResults = new Map();

  const cleanup = () => {
    const timestamp = now();
    for (const [sessionId, session] of sessions) {
      if (session.expiresAt <= timestamp) sessions.delete(sessionId);
    }
    for (const [key, record] of commandResults) {
      if (record.expiresAt <= timestamp) commandResults.delete(key);
    }
    while (commandResults.size > MAX_COMMAND_RESULTS) commandResults.delete(commandResults.keys().next().value);
  };

  const authenticate = (request = {}) => {
    cleanup();
    const sessionId = cleanString(request.sessionId, 220);
    const token = cleanString(request.sessionToken, 320);
    const session = sessions.get(sessionId);
    if (!session || !token) return resultError('cockpit_session_required');
    const left = Buffer.from(session.token);
    const right = Buffer.from(token);
    if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return resultError('cockpit_session_invalid');
    session.lastSeenAt = now();
    session.expiresAt = session.lastSeenAt + sessionTtlMs;
    return { ok: true, session };
  };

  const register = (request = {}) => {
    cleanup();
    const clientId = cleanString(request.clientId, 220);
    const role = cleanString(request.role, 24).toLowerCase();
    if (!clientId) return resultError('client_id_required');
    if (!COCKPIT_ROLES.has(role)) return resultError('cockpit_role_invalid');
    for (const [sessionId, session] of sessions) {
      if (session.clientId === clientId) sessions.delete(sessionId);
    }
    if (sessions.size >= MAX_SESSIONS) return resultError('cockpit_session_limit');
    const timestamp = now();
    const session = {
      sessionId: cleanString(idFactory('cockpit'), 220),
      token: cleanString(tokenFactory(), 320),
      clientId,
      role,
      appVersion: cleanString(request.appVersion, 80),
      capabilities: normalizeCapabilities(request.capabilities).slice(0, 32),
      audioPlaybackEnabled: request.audioPlaybackEnabled === true,
      intentTimestamps: [],
      createdAt: timestamp,
      lastSeenAt: timestamp,
      expiresAt: timestamp + sessionTtlMs
    };
    if (!session.sessionId || !session.token) return resultError('cockpit_session_generation_failed');
    sessions.set(session.sessionId, session);
    return {
      ok: true,
      status: 'ok',
      session: publicSession(session),
      sessionToken: session.token,
      heartbeatAfterMs: Math.max(5000, Math.floor(sessionTtlMs / 3))
    };
  };

  const heartbeat = (request = {}) => {
    const auth = authenticate(request);
    if (!auth.ok) return auth;
    if (typeof request.audioPlaybackEnabled === 'boolean') {
      auth.session.audioPlaybackEnabled = request.audioPlaybackEnabled;
    }
    if (auth.session.role === 'efb' && auth.session.capabilities.includes('sim.weather-preset.v1') && Object.hasOwn(request, 'weatherPreset')) {
      const preset = weatherPresetCore.normalize(request.weatherPreset);
      auth.session.weatherPreset = preset ? { ...preset, source: auth.session.sessionId, receivedAt: now() } : null;
    }
    return { ok: true, status: 'ok', session: publicSession(auth.session) };
  };

  const release = (request = {}) => {
    const auth = authenticate(request);
    if (!auth.ok) return auth;
    sessions.delete(auth.session.sessionId);
    return { ok: true, status: 'ok', releasedSessionId: auth.session.sessionId };
  };

  const submitIntent = async (request = {}) => {
    const auth = authenticate(request);
    if (!auth.ok) return auth;
    const commandId = cleanString(request.commandId, 220);
    const intent = cleanString(request.intent || request.action, 80).toLowerCase();
    if (!commandId) return resultError('command_id_required');
    if (!MISSION_INTENTS.has(intent)) return resultError('mission_intent_not_allowed');
    if (!Object.hasOwn(request, 'expectedRevision') || !Number.isSafeInteger(Number(request.expectedRevision)) || Number(request.expectedRevision) < 0) {
      return resultError('expected_revision_required');
    }
    const commandKey = `${auth.session.sessionId}:${commandId}`;
    const fingerprint = JSON.stringify({
      intent,
      missionId: cleanString(request.missionId),
      runId: cleanString(request.runId, 220),
      expectedRevision: Number(request.expectedRevision),
      payload: safeObject(request.payload)
    });
    const previous = commandResults.get(commandKey);
    if (previous) {
      if (previous.fingerprint !== fingerprint) return resultError('command_id_conflict');
      return { ...previous.result, duplicate: true };
    }
    const timestamp = now();
    auth.session.intentTimestamps = auth.session.intentTimestamps.filter(at => timestamp - at < 60000);
    if (auth.session.intentTimestamps.length >= MAX_INTENTS_PER_MINUTE) {
      return { ok: false, status: 'rate_limited', error: 'mission_intent_rate_limited', sideEffect: false };
    }
    auth.session.intentTimestamps.push(timestamp);
    const activeRun = publicRun(getMissionRun());
    let result;
    if (intent === 'activate_cloud_mission') {
      if (!activateMission) {
        result = { ok: false, status: 'blocked', error: 'cloud_mission_activation_unavailable', sideEffect: false, activeRun };
      } else {
        try {
          const activated = safeObject(await activateMission({
            commandId,
            intent,
            missionId: cleanString(request.missionId),
            runId: cleanString(request.runId, 220),
            expectedRevision: Number(request.expectedRevision),
            payload: safeObject(request.payload),
            controllerSession: publicSession(auth.session)
          }));
          result = { ...activated, activeRun: publicRun(activated.activeRun || getMissionRun()) };
        } catch (error) {
          result = { ok: false, status: 'error', error: cleanString(error?.code || error?.message || error, 160) || 'cloud_mission_activation_failed', activeRun: publicRun(getMissionRun()) };
        }
      }
    } else if (intent === 'close_debrief' && !activeRun && executeIntent) {
      try {
        result = safeObject(await executeIntent({ commandId, intent,
          missionId: cleanString(request.missionId), runId: cleanString(request.runId, 220),
          expectedRevision: Number(request.expectedRevision), controllerSession: publicSession(auth.session) }));
      } catch (error) {
        result = resultError(cleanString(error?.message || error, 160));
      }
    } else if (intent === 'close_debrief') {
      result = { ok: false, status: 'conflict', error: 'mission_authority_conflict', sideEffect: false };
    } else if (!activeRun) {
      result = { ok: false, status: 'conflict', error: 'no_active_run', sideEffect: false, activeRun: null };
    } else if (cleanString(request.missionId) !== activeRun.missionId || cleanString(request.runId, 220) !== activeRun.runId) {
      result = { ok: false, status: 'conflict', error: 'mission_run_conflict', sideEffect: false, activeRun };
    } else if (options.validateIntentInExecutor !== true && Number(request.expectedRevision) !== activeRun.revision
        && !(typeof options.canRebaseIntentRevision === 'function'
          && await options.canRebaseIntentRevision({ ...request, intent }) === true)) {
      result = { ok: false, status: 'conflict', error: 'mission_revision_conflict', sideEffect: false, activeRun };
    } else if (!executeIntent) {
      result = {
        ok: false,
        status: 'blocked',
        error: 'mission_intents_read_only',
        executionAuthority: executionAuthority(),
        sideEffect: false,
        activeRun
      };
    } else {
      try {
        const executed = safeObject(await executeIntent({
          commandId,
          intent,
          missionId: activeRun.missionId,
          runId: activeRun.runId,
          expectedRevision: options.validateIntentInExecutor === true ? Number(request.expectedRevision) : activeRun.revision,
          payload: safeObject(request.payload),
          deferEffects: request.deferEffects === true,
          controllerSession: publicSession(auth.session)
        }));
        result = { ...executed, activeRun: publicRun(executed.activeRun || getMissionRun()) };
      } catch (error) {
        result = { ok: false, status: 'error', error: cleanString(error?.code || error?.message || error, 160) || 'mission_intent_failed', activeRun: publicRun(getMissionRun()) };
      }
    }
    commandResults.set(commandKey, { fingerprint, result, expiresAt: now() + commandTtlMs });
    cleanup();
    return result;
  };

  const submitTrustedIntent = async (request = {}, controller = {}) => {
    cleanup();
    const clientId = cleanString(controller.clientId || request.clientId, 220);
    const role = cleanString(controller.role || request.role || 'web', 24).toLowerCase();
    if (!clientId) return resultError('client_id_required');
    if (!COCKPIT_ROLES.has(role)) return resultError('cockpit_role_invalid');
    let session = Array.from(sessions.values()).find(candidate => (
      candidate.clientId === clientId && candidate.role === role
    ));
    if (!session) {
      const registered = register({
        clientId,
        role,
        appVersion: cleanString(controller.appVersion || request.appVersion, 80),
        capabilities: Array.isArray(controller.capabilities) ? controller.capabilities : [],
        audioPlaybackEnabled: controller.audioPlaybackEnabled === true
      });
      if (!registered.ok) return registered;
      session = sessions.get(registered.session.sessionId);
    }
    return submitIntent({
      ...request,
      sessionId: session.sessionId,
      sessionToken: session.token
    });
  };

  const submitTool = async (request = {}) => {
    const auth = authenticate(request);
    if (!auth.ok) return auth;
    const intent = cleanString(request.intent, 80);
    if (intent === 'flightplan_export' && !['efb', 'toolbar'].includes(auth.session.role)) return resultError('flightplan_host_required');
    if (!['radio_tune', 'flightplan_export', 'airport_direct_to', 'read_payload', 'open_airport_aip', 'open_airport_weather', 'navigation_get', 'navigation_edit', 'navigation_adopt', 'refresh_checklists'].includes(intent) || !options.executeTool) return resultError('cockpit_tool_not_allowed');
    const commandId = cleanString(request.commandId, 220);
    if (!commandId) return resultError('command_id_required');
    const key = `${auth.session.sessionId}:tool:${commandId}`;
    const fingerprint = JSON.stringify({ intent, payload: safeObject(request.payload), expectedRevision: request.expectedRevision });
    const previous = commandResults.get(key);
    if (previous) return previous.fingerprint === fingerprint ? previous.result : resultError('command_id_conflict');
    auth.session.intentTimestamps = auth.session.intentTimestamps.filter(at => now() - at < 60000);
    if (auth.session.intentTimestamps.length >= MAX_INTENTS_PER_MINUTE) return { ok: false, status: 'rate_limited', error: 'cockpit_tool_rate_limited' };
    auth.session.intentTimestamps.push(now());
    const pending = Promise.resolve().then(() => options.executeTool({ intent, payload: safeObject(request.payload), expectedRevision: request.expectedRevision }))
      .catch(error => resultError(cleanString(error?.message || error, 160)));
    commandResults.set(key, { fingerprint, result: pending, expiresAt: now() + commandTtlMs });
    return pending;
  };

  const publicState = () => {
    cleanup();
    const activeSessions = Array.from(sessions.values()).map(publicSession);
    return {
      schema: 'ga.cockpit-sessions.v1',
      executionAuthority: executionAuthority(),
      missionIntentsEnabled: Boolean(executeIntent || activateMission),
      activeCount: activeSessions.length,
      audioPlaybackCandidates: activeSessions.filter(session => session.audioPlaybackEnabled).length,
      roles: Object.fromEntries(Array.from(COCKPIT_ROLES).map(role => [role, activeSessions.filter(session => session.role === role).length])),
      sessions: activeSessions
    };
  };

  return Object.freeze({
    authenticate,
    cleanup,
    weatherPreset: () => {
      cleanup();
      const rows = [...sessions.values()].map(row => row.weatherPreset).filter(row => row && now() - row.receivedAt <= 15000);
      if (!rows.length || rows.some(row => row.index !== rows[0].index)) return null;
      return rows.sort((a, b) => b.receivedAt - a.receivedAt)[0];
    },
    heartbeat,
    publicState,
    register,
    release,
    submitIntent,
    submitTool,
    submitTrustedIntent
  });
}

module.exports = {
  COCKPIT_ROLES,
  DEFAULT_SESSION_TTL_MS,
  MAX_SESSIONS,
  MAX_INTENTS_PER_MINUTE,
  MISSION_INTENTS,
  createTrackerCockpitControl
};
