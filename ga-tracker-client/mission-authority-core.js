const precipitationCore = require('../mission-precipitation-core.js');
const bushCore = require('../mission-bush-execution-core.js');
const aptTraining = require('./tracker-mission-apt-training.js');
const poiVoiceAvailability = require('../mission-poi-voice-core.js');
const followupCore = require('./tracker-mission-followup.js');
const paxQueryCore = require('../mission-pax-query-core.js');
const paxIntentCore = require('../mission-pax-intent-core.js');
const poiLifecycleCore = require('../mission-poi-lifecycle-core.js');
const crypto = require('crypto');
const routeEditCore = require('../map-route-edit-core.js');
const boardingLayoutCore = require('./tracker-mission-boarding-layout-core.js');
const fs = require('fs');
const path = require('path');
const executionCore = require('../mission-execution-core.js');
const locationCore = require('../mission-location-core.js');
const payloadCore = require('../mission-payload-core.js');
const flightRecorderCore = require('../mission-flight-recorder-core.js');
const logbookRecordCore = require('../mission-logbook-record-core.js');
const { plannedResetBundle } = require('./tracker-mission-reset.js');

const checkpointBlobs = require('./tracker-mission-checkpoint-blobs.js');
const STATE_SCHEMA = 'ga.mission-authority.v1';
const STATE_VERSION = 1;
const MAX_EVENTS = 120;
const MAX_FOLLOWUP_RECAPS = 16;
const MAX_FOLLOWUP_RECAP_ATTEMPTS = 3;
const FOLLOWUP_RECAP_MAX_AGE_MS = 2 * 86400000;
const MAX_EFFECTS = 160;
const MAX_RESUME_BYTES = require('../mission-resume-adapters-core.js').MAX_RESUME_BYTES;
const MAX_EXECUTION_EVENTS = 160;
const EXECUTION_AUTHORITY_WEB = 'web';
const EXECUTION_AUTHORITY_TRACKER = 'tracker';
const EXECUTION_HANDOFF_RECIPE = 'apt';
const poiRuntime = require('./tracker-mission-poi-runtime.js');
const distressVoiceCore = require('./tracker-mission-distress-voice-core.js');
const resumeAdapters = require('../mission-resume-adapters-core.js');
const interruptionCore = require('./tracker-mission-interruption-core.js');
const EXECUTION_PAYLOAD_RECOVERY_SCHEMA = 'ga.mission-payload-recovery.v1';
const EXECUTION_RUNTIME_CONTEXT_SCHEMA = 'ga.mission-runtime-context.v1';

const TERMINAL_STATES = new Set(['ended', 'closed', 'reset', 'cleared', 'aborted', 'completed']);
const AUTHORITY_COMMANDS = new Set([
  'mission_authority_acquire',
  'mission_authority_takeover',
  'mission_authority_release',
  'mission_snapshot_request',
  'mission_snapshot_update',
  'mission_execution_authority_prepare',
  'mission_execution_authority_commit',
  'mission_execution_authority_rollback'
]);

function cleanString(value, maxLength = 180) {
  return String(value || '').trim().slice(0, maxLength);
}

function jsonClone(value) {
  if (value == null) return null;
  return JSON.parse(JSON.stringify(value));
}

// Internal bundles consist only of previously validated immutable data and new
// reducer output. Check the same wire-size limit without copying static mission
// data again. Public inputs and getters still cross a detached-copy boundary.
// Bundle parts are never edited after creation (see copyPublicationPart), so
// their serialized size is measured once per object. A new event then only
// measures the parts it replaced instead of the whole static mission.
const resumePartBytes = new WeakMap();
function jsonValueBytes(value) {
  if (value === null) return 4;
  if (typeof value !== 'object') {
    const text = JSON.stringify(value);
    return text === undefined ? -1 : Buffer.byteLength(text, 'utf8');
  }
  let bytes = resumePartBytes.get(value);
  if (bytes === undefined) {
    bytes = Buffer.byteLength(JSON.stringify(value), 'utf8');
    resumePartBytes.set(value, bytes);
  }
  return bytes;
}
function resumeBundleBytes(bundle) {
  if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle) || typeof bundle.toJSON === 'function') {
    return Buffer.byteLength(JSON.stringify(bundle) ?? '', 'utf8');
  }
  let bytes = 2, members = 0;
  for (const [key, value] of Object.entries(bundle)) {
    const valueBytes = jsonValueBytes(value);
    if (valueBytes < 0) continue;
    bytes += Buffer.byteLength(JSON.stringify(key), 'utf8') + 1 + valueBytes;
    members++;
  }
  return bytes + Math.max(0, members - 1);
}

function checkedInternalResumeBundle(value) {
  let bytes = resumeBundleBytes(value);
  // Close to the limit the exact full measurement decides, as before.
  if (bytes > MAX_RESUME_BYTES * 0.9) bytes = Buffer.byteLength(JSON.stringify(value), 'utf8');
  if (bytes > MAX_RESUME_BYTES) {
    const error = new Error(`resume_bundle_too_large:${bytes}`);
    error.code = 'resume_bundle_too_large';
    throw error;
  }
  return value;
}

function safeResumeBundle(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  let cloned;
  try {
    cloned = jsonClone(value);
  } catch (_) {
    return null;
  }
  const bytes = Buffer.byteLength(JSON.stringify(cloned), 'utf8');
  if (bytes > MAX_RESUME_BYTES) {
    const error = new Error(`resume_bundle_too_large:${bytes}`);
    error.code = 'resume_bundle_too_large';
    throw error;
  }
  return cloned;
}

function safeObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function normalizePayloadRecoveryBaseline(value) {
  const normalized = payloadCore.normalizeSnapshot(value);
  if (!normalized) return null;
  const aircraft = safeObject(normalized.aircraft);
  return {
    payloadAdapter: cleanString(normalized.payloadAdapter, 80) || 'msfs_payload_stations',
    aircraft: Object.keys(aircraft).length ? {
      title: cleanString(aircraft.title, 240) || null,
      model: cleanString(aircraft.model, 240) || null,
      type: cleanString(aircraft.type, 120) || null
    } : null,
    pa24: normalized.pa24 ? jsonClone(normalized.pa24) : null,
    ...(normalized.pilotStationName ? { pilotStationName: cleanString(normalized.pilotStationName, 240) } : {}),
    ...(normalized.pilotWeightStatus ? { pilotWeightStatus: cleanString(normalized.pilotWeightStatus, 60) } : {}),
    totalWeightLbs: Number.isFinite(Number(normalized.totalWeightLbs)) ? Number(normalized.totalWeightLbs) : null,
    emptyWeightLbs: Number.isFinite(Number(normalized.emptyWeightLbs)) ? Number(normalized.emptyWeightLbs) : null,
    fuelWeightLbs: Number.isFinite(Number(normalized.fuelWeightLbs)) ? Number(normalized.fuelWeightLbs) : null,
    payloadWeightLbs: Number.isFinite(Number(normalized.payloadWeightLbs)) ? Number(normalized.payloadWeightLbs) : null,
    payloadStationCount: normalized.payloadStationCount,
    sampledStationCount: normalized.sampledStationCount,
    stations: normalized.stations.map(row => ({ index: row.index, weightLbs: row.weightLbs }))
  };
}

function normalizeExecutionPayloadRecovery(value) {
  const source = safeObject(value);
  const baseline = normalizePayloadRecoveryBaseline(source.baseline);
  if (!baseline) return null;
  return {
    schema: EXECUTION_PAYLOAD_RECOVERY_SCHEMA,
    baseline,
    capturedAt: Number(source.capturedAt || 0) || null,
    writeAttempted: source.writeAttempted === true,
    writeAttemptedAt: Number(source.writeAttemptedAt || 0) || null,
    restoreAttempts: Math.max(0, Math.min(100, Math.round(Number(source.restoreAttempts) || 0))),
    lastRestoreAttemptAt: Number(source.lastRestoreAttemptAt || 0) || null,
    restored: source.restored === true,
    restoredAt: Number(source.restoredAt || 0) || null,
    detachedInheritedEquipmentIds: Array.from(new Set(
      (Array.isArray(source.detachedInheritedEquipmentIds) ? source.detachedInheritedEquipmentIds : [])
        .map(value => cleanString(value, 120))
        .filter(Boolean)
    )).slice(0, 80),
    lastError: cleanString(source.lastError, 240) || null
  };
}

function normalizeFlightRecord(value) {
  const source = safeObject(value);
  if (!Object.keys(source).length) return null;
  const numberOrNull = value => value == null || value === '' || !Number.isFinite(Number(value))
    ? null
    : Number(value);
  return {
    depLabel: cleanString(source.depLabel, 180) || 'START',
    arrLabel: cleanString(source.arrLabel, 180) || 'LANDUNG',
    startTs: numberOrNull(source.startTs),
    endTs: numberOrNull(source.endTs),
    createdAt: numberOrNull(source.createdAt),
    durationSec: numberOrNull(source.durationSec),
    distanceNm: numberOrNull(source.distanceNm),
    distanceSource: cleanString(source.distanceSource, 40) || 'unavailable',
    avgGs: numberOrNull(source.avgGs),
    maxGs: numberOrNull(source.maxGs),
    maxAltFt: numberOrNull(source.maxAltFt),
    touchdownVsFpm: numberOrNull(source.touchdownVsFpm),
    maxBankDeg: numberOrNull(source.maxBankDeg),
    maxGForce: numberOrNull(source.maxGForce),
    avgGForce: numberOrNull(source.avgGForce),
    maxClimbFpm: numberOrNull(source.maxClimbFpm),
    maxDescentFpm: numberOrNull(source.maxDescentFpm),
    minEnrouteAglFt: numberOrNull(source.minEnrouteAglFt),
    cruiseAltitudeMeanFt: numberOrNull(source.cruiseAltitudeMeanFt),
    cruiseAltitudeStdDevFt: numberOrNull(source.cruiseAltitudeStdDevFt),
    cruiseAltitudeRangeFt: numberOrNull(source.cruiseAltitudeRangeFt),
    telemetrySampleCount: numberOrNull(source.telemetrySampleCount),
    bankSampleCount: numberOrNull(source.bankSampleCount),
    gForceSampleCount: numberOrNull(source.gForceSampleCount),
    enrouteSampleCount: numberOrNull(source.enrouteSampleCount),
    aglSampleCount: numberOrNull(source.aglSampleCount),
    cruiseSampleCount: numberOrNull(source.cruiseSampleCount),
    cruiseDurationSec: numberOrNull(source.cruiseDurationSec),
    telemetryStatus: cleanString(source.telemetryStatus, 40) || 'unavailable',
    segmentCount: Math.max(1, Math.round(Number(source.segmentCount) || 1))
  };
}

function normalizeExecutionRuntimeContext(value) {
  const source = safeObject(value);
  if (source.schema !== EXECUTION_RUNTIME_CONTEXT_SCHEMA || Number(source.version) !== 1) return null;
  const latest = safeObject(source.latestTelemetry);
  const numberOrNull = value => value == null || value === '' || !Number.isFinite(Number(value))
    ? null
    : Number(value);
  const arrivalFlightRecord = normalizeFlightRecord(source.arrivalFlightRecord);
  const missionFlightRecord = normalizeFlightRecord(source.missionFlightRecord);
  const rawDestination = safeObject(source.latestDestination);
  return {
    schema: EXECUTION_RUNTIME_CONTEXT_SCHEMA,
    version: 1,
    missionId: cleanString(source.missionId, 180),
    runId: cleanString(source.runId, 220),
    flightRecorder: flightRecorderCore.createState(source.flightRecorder),
    flightVoiceState: jsonClone(safeObject(source.flightVoiceState)),
    comfort: source.comfort ? jsonClone(source.comfort) : null,
    cargoObjectRevision: Math.max(0, Number(source.cargoObjectRevision) || 0),
    arrivalFlightRecord,
    arrivalWeather: source.arrivalWeather ? Object.fromEntries(
      ['windKts', 'windDeg', 'windGustKts', 'tempC', 'visKm', 'turbulencePct'].map(key => [key, numberOrNull(source.arrivalWeather[key])])
      .concat(Object.entries(precipitationCore.observe(source.arrivalWeather)), [['inCloud', source.arrivalWeather.inCloud === true]])) : null,
    missionFlightRecord,
    lastFinalizedSegmentStartTs: Math.max(0, Math.round(Number(source.lastFinalizedSegmentStartTs) || 0)) || null,
    segmentDepartureLabel: cleanString(source.segmentDepartureLabel, 180) || null,
    recorderLowSpeedSince: Math.max(0, Math.round(Number(source.recorderLowSpeedSince) || 0)) || null,
    latestDestination: {
      atDestination: rawDestination.atDestination === true,
      hasAptArrival: rawDestination.hasAptArrival === true,
      dArrivalNm: numberOrNull(rawDestination.dArrivalNm),
      dMissionNm: numberOrNull(rawDestination.dMissionNm),
      reason: cleanString(rawDestination.reason, 80) || null
    },
    latestTelemetry: {
      observedAt: Math.max(0, Math.round(Number(latest.observedAt) || 0)),
      lat: numberOrNull(latest.lat),
      lon: numberOrNull(latest.lon),
      altFt: numberOrNull(latest.altFt),
      aglFt: numberOrNull(latest.aglFt),
      hdg: numberOrNull(latest.hdg),
      gsKts: numberOrNull(latest.gsKts),
      onGround: typeof latest.onGround === 'boolean' ? latest.onGround : null,
      bankDeg: numberOrNull(latest.bankDeg),
      gForce: numberOrNull(latest.gForce),
      vsFpm: numberOrNull(latest.vsFpm),
      touchdownFpm: numberOrNull(latest.touchdownFpm),
      windKts: numberOrNull(latest.windKts),
      windDeg: numberOrNull(latest.windDeg),
      windGustKts: numberOrNull(latest.windGustKts),
      tempC: numberOrNull(latest.tempC),
      visKm: numberOrNull(latest.visKm),
      ...precipitationCore.observe(latest),
      inCloud: latest.inCloud === true,
      turbulencePct: numberOrNull(latest.turbulencePct),
      weatherFacts: cleanString(latest.weatherFacts, 200),
      simPaused: latest.simPaused === true,
      inMenuOrMap: latest.inMenuOrMap === true,
      parkingBrake: typeof latest.parkingBrake === 'boolean' ? latest.parkingBrake : null
    },
    updatedAt: Math.max(0, Math.round(Number(source.updatedAt) || 0)) || null
  };
}

function executionLocationProjection(resumeBundle = null) {
  const bundle = safeObject(resumeBundle);
  if (bundle.executionBushRecipe && !bushCore.validateBundle(bundle)) return locationCore.normalizeAptLocation(bundle.executionBushRecipe.location);
  const missionState = safeObject(bundle.missionState);
  const missionData = safeObject(missionState.currentMissionData);
  const contract = safeObject(missionState.activeMissionContract);
  const arrivalCandidates = [missionData.aptArrivalPlan, contract.aptArrivalPlan];
  const arrivalPoint = arrivalCandidates
    .map(candidate => candidate?.snapStatus?.spawnAllowed === false ? null : locationCore.normalizePoint(candidate))
    .find(Boolean) || null;
  const routeCandidates = [
    missionData.routeWaypoints,
    missionData.missionRouteWaypoints,
    missionState.routeWaypoints,
    missionState.missionRouteWaypoints,
    contract.routeWaypoints,
    contract.missionRouteWaypoints
  ];
  let missionTarget = null;
  for (const route of routeCandidates) {
    if (!Array.isArray(route) || !route.length) continue;
    const points = route.map(point => locationCore.normalizePoint(point)).filter(Boolean);
    if (!points.length) continue;
    missionTarget = points[points.length - 1];
    break;
  }
  const policyCandidates = [missionData.executionLocationPolicy, contract.executionLocationPolicy];
  const policy = policyCandidates.find(candidate => safeObject(candidate).schema === locationCore.APT_POLICY_SCHEMA) || null;
  return locationCore.normalizeAptLocation({ arrivalPoint, missionTarget, policy });
}

function publicExecutionHandoff(value = null) {
  const handoff = safeObject(value);
  const handoffId = cleanString(handoff.handoffId, 220);
  if (!handoffId) return null;
  return {
    handoffId,
    status: cleanString(handoff.status, 40) || 'prepared',
    recipe: cleanString(handoff.recipe, 80) || null,
    phase: cleanString(handoff.phase, 100) || null,
    authorityRevision: Math.max(0, Math.round(Number(handoff.authorityRevision) || 0)),
    stateHash: cleanString(handoff.stateHash, 180) || null,
    executionStateHash: cleanString(handoff.executionStateHash, 180) || null,
    preparedAt: Number(handoff.preparedAt || 0) || null
  };
}

function executionProjection(resumeBundle = null) {
  const bundle = safeObject(resumeBundle);
  const replayBundle = safeObject(bundle.executionReplay);
  const browserEnvelope = safeObject(bundle.execution);
  if (replayBundle.schema !== executionCore.BUNDLE_SCHEMA) {
    return { ok: false, error: 'mission_execution_replay_required' };
  }
  if (browserEnvelope.schema !== executionCore.SHADOW_SCHEMA
      || Number(browserEnvelope.version) !== executionCore.CORE_VERSION) {
    return { ok: false, error: 'mission_execution_shadow_required' };
  }
  const replay = executionCore.replay(replayBundle);
  if (!replay.ok) return { ok: false, error: replay.error || 'mission_execution_replay_invalid' };
  const recipe = cleanString(replayBundle.recipe || replay.state?.recipe || bundle.adapter, 80).toLowerCase();
  const trackerEnvelope = executionCore.createReplayShadowEnvelope(replayBundle, {
    sourceRevision: Math.max(0, Math.round(Number(browserEnvelope.sourceRevision) || 0)),
    legacyBundle: bundle,
    legacyComparison: 'compared'
  });
  if (!trackerEnvelope) return { ok: false, error: 'mission_execution_projection_failed' };
  const parityMatches = cleanString(browserEnvelope.missionId) === cleanString(trackerEnvelope.missionId)
    && cleanString(browserEnvelope.stateHash, 180) === cleanString(trackerEnvelope.stateHash, 180)
    && cleanString(browserEnvelope.replaySemanticHash, 180) === cleanString(trackerEnvelope.replaySemanticHash, 180)
    && cleanString(browserEnvelope.legacyStateHash, 180) === cleanString(trackerEnvelope.legacyStateHash, 180)
    && executionCore.canonicalStringify(browserEnvelope.allowedActions) === executionCore.canonicalStringify(trackerEnvelope.allowedActions)
    && executionCore.canonicalStringify(browserEnvelope.blockingReasons) === executionCore.canonicalStringify(trackerEnvelope.blockingReasons)
    && executionCore.canonicalStringify(browserEnvelope.cargo) === executionCore.canonicalStringify(trackerEnvelope.cargo)
    && executionCore.canonicalStringify(browserEnvelope.workflows) === executionCore.canonicalStringify(trackerEnvelope.workflows)
    && executionCore.canonicalStringify(browserEnvelope.effects) === executionCore.canonicalStringify(trackerEnvelope.effects);
  const legacyDriftFields = Array.from(new Set([
    ...(Array.isArray(browserEnvelope.legacyDriftFields) ? browserEnvelope.legacyDriftFields : []),
    ...(Array.isArray(trackerEnvelope.legacyDriftFields) ? trackerEnvelope.legacyDriftFields : [])
  ].map(field => cleanString(field, 100)).filter(Boolean)));
  if (!parityMatches) return { ok: false, error: 'mission_execution_shadow_drift' };
  if (legacyDriftFields.length) {
    return { ok: false, error: 'mission_execution_legacy_drift', driftFields: legacyDriftFields };
  }
  return {
    ok: true,
    recipe,
    phase: cleanString(replay.state?.phase, 100).toLowerCase(),
    state: replay.state,
    stateHash: cleanString(replay.stateHash, 180),
    stateRevision: Math.max(0, Math.round(Number(replay.state?.revision) || 0)),
    allowedActions: Array.isArray(replay.view?.allowedActions) ? replay.view.allowedActions.slice() : [],
    blockingReasons: Array.isArray(replay.view?.blockingReasons) ? replay.view.blockingReasons.slice() : []
  };
}

function publicEffect(effect = {}) {
  return {
    commandId: cleanString(effect.commandId, 220),
    type: cleanString(effect.type, 120),
    sceneId: cleanString(effect.sceneId, 220) || null,
    status: cleanString(effect.status, 60) || 'requested',
    requestedAt: Number(effect.requestedAt || 0) || null,
    completedAt: Number(effect.completedAt || 0) || null,
    error: cleanString(effect.error, 240) || null
  };
}

function effectAckSummary(ack = {}) {
  if (!ack || typeof ack !== 'object' || Array.isArray(ack)) return null;
  const numberOrNull = value => Number.isFinite(Number(value)) ? Number(value) : null;
  return {
    type: cleanString(ack.type, 140),
    commandId: cleanString(ack.commandId, 220),
    sceneId: cleanString(ack.sceneId, 220) || null,
    missionId: cleanString(ack.missionId) || null,
    status: cleanString(ack.status, 60) || 'ok',
    error: cleanString(ack.error, 240) || null,
    action: cleanString(ack.action, 80) || null,
    stage: cleanString(ack.stage, 80) || null,
    spawned: numberOrNull(ack.spawned),
    cleared: numberOrNull(ack.cleared),
    boarded: numberOrNull(ack.boarded),
    deboarded: numberOrNull(ack.deboarded),
    removed: numberOrNull(ack.removed),
    cargoRemoved: numberOrNull(ack.cargoRemoved),
    routeSent: ack.routeSent === true || ack.routeSent === 1,
    routeSentCount: numberOrNull(ack.routeSentCount),
    vehicleDeparture: ack.vehicleDeparture === true || ack.vehicleDeparture === 1,
    durationMs: numberOrNull(ack.durationMs)
  };
}

function publicCloudActivation(control) {
  const epoch = cleanString(control?.epoch, 100);
  const revision = Number(control?.revision);
  return epoch && Number.isSafeInteger(revision) && revision > 0 ? { epoch, revision } : null;
}

function publicRun(run, options = {}) {
  if (!run?.missionId || !run?.runId) return null;
  const result = {
    missionId: cleanString(run.missionId),
    runId: cleanString(run.runId, 220),
    ownerClientId: cleanString(run.ownerClientId, 220) || 'unknown',
    authority: 'tracker',
    executionAuthority: run.executionAuthority === EXECUTION_AUTHORITY_TRACKER
      ? EXECUTION_AUTHORITY_TRACKER
      : EXECUTION_AUTHORITY_WEB,
    executionRecipe: cleanString(run.executionRecipe, 80) || null,
    executionRevision: Math.max(0, Math.round(Number(run.executionRevision) || 0)),
    executionStateHash: cleanString(run.executionStateHash, 180) || null,
    executionHandoff: publicExecutionHandoff(run.executionHandoff),
    state: cleanString(run.state, 60) || 'active',
    active: run.active !== false,
    phase: cleanString(run.phase, 100) || null,
    revision: Math.max(1, Math.round(Number(run.revision) || 1)),
    stateHash: cleanString(run.stateHash, 160) || null,
    acquiredAt: Number(run.acquiredAt || 0) || null,
    updatedAt: Number(run.updatedAt || 0) || null,
    debriefClosedAt: Number(run.debriefClosedAt || 0) || null,
    lastCommandType: cleanString(run.lastCommandType, 140) || null,
    lastReason: cleanString(run.lastReason, 240) || null,
    lastSnapshotSequence: Math.max(0, Math.round(Number(run.lastSnapshotSequence) || 0)),
    effectCount: Array.isArray(run.effects) ? run.effects.length : 0,
    lastEffect: Array.isArray(run.effects) && run.effects.length ? publicEffect(run.effects[run.effects.length - 1]) : null,
    // The cloud activation this run was loaded from; the app ties its remembered run to it.
    cloudActivation: publicCloudActivation(run.resumeBundle?.cloudMissionControl)
  };
  if (options.includeBundle === true) {
    result.resumeBundle = jsonClone(run.resumeBundle);
    result.navigationRoute = jsonClone(run.navigationRoute || null);
  }
  result.navigationRevision = Number(run.navigationRoute?.revision || 0);
  if (options.includeEffects === true) result.effects = (Array.isArray(run.effects) ? run.effects : []).slice(-40).map(publicEffect);
  return result;
}

// Reducer states are replaced, never edited in place. Cache the expensive
// normalization/view derivation by that immutable state identity. All public
// callers still receive detached copies, including after a restart/rollback.
const executionProjectionCache = new WeakMap();
const runtimeProjectionCache = new WeakMap();
function cachedExecutionProjection(source) {
  let cached = executionProjectionCache.get(source);
  if (!cached) {
    const state = executionCore.normalizeState(source);
    cached = { state, view: executionCore.deriveView(state) };
    executionProjectionCache.set(source, cached);
  }
  return cached;
}


function executionComfortContext(run) {
      const bundle = safeObject(run?.resumeBundle);
      const root = safeObject(bundle.missionState);
      const md = safeObject(root.currentMissionData || root);
      const contract = safeObject(root.activeMissionContract || md.missionContract);
      const effects = safeObject(bundle.executionEffectPlan?.effects);
      const voice = bundle.executionPoiRecipe?.voiceContext || effects['voice.approach']?.context || effects['voice.farewell']?.context || {};
      return jsonClone({ missionData: { cat: md.cat, missionContract: { category: md.missionContract?.category },
          ...(md.clubIdea ? { clubIdea: { schema: md.clubIdea.schema, delivery: md.clubIdea.delivery } } : {}) },
        taskDomain: voice.taskDomain || contract.taskDomain || md.taskDomain,
        cargoText: contract.cargoText || md.cargoText, paxText: contract.paxText || md.paxText,
        motionProtectionEnabled: voice.motionProtectionEnabled === true,
        hasPassenger: voice.mode === 'passenger' || !!voice.passenger?.name,
        // Empfindlichkeit fuer den Uebelkeitswert (tracker-pax-nausea-core.js), aus der Mission mitgebracht.
        paxTolerance: { g: voice.passenger?.gTolerance || '', bank: voice.passenger?.bankTolerance || '',
          roleProfile: voice.passenger?.roleProfile || voice.speaker?.roleProfile || '' } });
}
function executionPaxQueryContext(run) {
 const bundle=safeObject(run?.resumeBundle);
 const voice=bundle.executionPoiRecipe?.voiceContext || bundle.executionEffectPlan?.effects?.["voice.approach"]?.context || bundle.executionEffectPlan?.effects?.["voice.farewell"]?.context || {};
 const comfort=executionComfortContext(run);
 const root=safeObject(bundle.missionState);
 const md=safeObject(root.currentMissionData || root);
 return {...comfort, missionData:{...safeObject(comfort.missionData), dest:cleanString(md.dest || md.destination, 120) || undefined},
   baseContext:voice.baseContext, toneHint:voice.toneHint, isPoi:run?.executionRecipe==='poi'};
}

// Pax-Menue (docs/Pax Conversation Plan.md, E1): neue Gespraechsfragen teilen
// das Tor der bestehenden Pax-Fragen; alle Fragen passen zum Flugzustand.
function publicPaxActions(actions, run, state, runtime) {
  const context = executionPaxQueryContext(run);
  const flightState = paxIntentCore.flightState(state, runtime?.latestTelemetry || {}, runtime?.latestDestination || {});
  const withConversation = actions.includes('pax_weather')
    ? actions.concat(paxIntentCore.conversationAvailable(context).filter(action => !actions.includes(action)))
    : actions;
  return { flightState, allowedActions: withConversation.filter(action => paxIntentCore.fitsState(action, flightState)),
    freeQuestion: (actions.includes('pax_weather') || paxIntentCore.boardedTalkOpen(state)) && paxIntentCore.freeQuestionAvailable(context, flightState) };
}

function publicExecutionSnapshot(run) {
  if (!run?.missionId || !run?.runId || !run.executionState) return null;
  const { state, view } = cachedExecutionProjection(run.executionState);
  const runtimeSource = run.executionRuntimeContext;
  let runtime = runtimeSource && runtimeProjectionCache.get(runtimeSource);
  if (!runtime && runtimeSource) {
    runtime = normalizeExecutionRuntimeContext(runtimeSource);
    if (runtime) runtimeProjectionCache.set(runtimeSource, runtime);
  }
  const exposeCompletionRecord = /^(closing|closed)$/.test(state.phase);
  let missionFlightRecord = exposeCompletionRecord ? runtime?.missionFlightRecord || null : null;
  const currentSegmentRecord = exposeCompletionRecord && runtime?.flightRecorder?.active === true
    && Number(runtime.flightRecorder.startTs || 0) !== Number(runtime.lastFinalizedSegmentStartTs || 0)
    ? flightRecorderCore.buildRecord(runtime.flightRecorder, {
        now: runtime.latestTelemetry?.observedAt || runtime.updatedAt || Date.now(),
        depLabel: runtime.segmentDepartureLabel || missionFlightRecord?.arrLabel || 'START',
        arrLabel: runtime.latestDestination?.atDestination === true ? (runtime.arrivalFlightRecord?.arrLabel || 'LANDUNG') : 'ZWISCHENLANDUNG'
      })
    : null;
  if (currentSegmentRecord) {
    currentSegmentRecord.startTs = runtime.flightRecorder.startTs || null;
    currentSegmentRecord.endTs = runtime.latestTelemetry?.observedAt || runtime.updatedAt || null;
    currentSegmentRecord.createdAt = currentSegmentRecord.endTs;
    currentSegmentRecord.segmentCount = 1;
    missionFlightRecord = flightRecorderCore.mergeRecords([missionFlightRecord, currentSegmentRecord].filter(Boolean));
  }
  const poiRecipe = state.recipe === 'poi' ? run.resumeBundle?.executionPoiRecipe : null;
  const poiLifecycle = poiRecipe && poiRuntime.hasLifecycle(poiRecipe)
    ? poiLifecycleCore.evaluate(poiRecipe, { ...state.poiTask?.detector, ...(poiRecipe.trainingRecipe ? { trainingProcedure: poiRuntime.project(state.poiTask)?.trainingProcedure } : {}), ...(poiRecipe.poiChain ? { poiChain: poiRuntime.project(state.poiTask)?.poiChain } : {}) },
        { ...runtime?.flightRecorder, hadAirbornePhase: state.poiLifecycle?.flightEligible }, runtime?.latestTelemetry || {},
        flightRecorderCore.evaluateFarewellOutcome(state.manifest, runtime?.arrivalFlightRecord || {},
          { motionProtectionEnabled: poiRecipe.voiceContext?.motionProtectionEnabled === true })) : null;
  if (missionFlightRecord && poiLifecycle) missionFlightRecord = { ...missionFlightRecord,
    missionCargoOutcome: poiLifecycle.outcome, missionFailed: poiLifecycle.outcome?.failed === true,
    poiNeedsRideHome: state.poiLifecycle?.needsRideHome === true, poiEndedAtHome: state.poiLifecycle?.endedAtHome === true };
  const exposeFlight = runtime && /^(end_unloading|end_ready|closing|closed)$/.test(state.phase);
  // Only an active run can be interrupted; a terminal projection never carries one.
  const runOpen = run.active !== false && !TERMINAL_STATES.has(cleanString(run.state, 60).toLowerCase());
  const interruption = runOpen && interruptionCore.interruptible(state) ? interruptionCore.normalize(run.executionInterruption) : null;
  return {
    schema: 'ga.mission-execution-control.v1',
    version: 1,
    missionId: cleanString(run.missionId),
    runId: cleanString(run.runId, 220),
    executionAuthority: run.executionAuthority === EXECUTION_AUTHORITY_TRACKER
      ? EXECUTION_AUTHORITY_TRACKER
      : EXECUTION_AUTHORITY_WEB,
    recipe: cleanString(run.executionRecipe || state.recipe, 80).toLowerCase() || null,
    authorityRevision: Math.max(1, Math.round(Number(run.revision) || 1)),
    executionRevision: Math.max(0, Math.round(Number(run.executionRevision) || 0)),
    executionStateHash: cleanString(run.executionStateHash, 180) || null,
    updatedAt: Number(run.updatedAt || 0) || null,
    phase: state.phase,
    subphase: state.subphase,
    flags: jsonClone(state.flags),
    cargoWindowCloseId: state.cargoWindowCloseId || null,
    cargoWindowOpenId: state.cargoWindowOpenId || null,
    cargoWindowMode: state.cargoWindowMode || null,
    cargoObjectRevision: runtime?.cargoObjectRevision || 0,
    passengerInteraction: jsonClone(state.effects.filter(effect => effect.type === 'scene.manual_pax').slice(-1)[0] || null),
    progress: jsonClone(state.progress),
    ...(state.bushTask ? {bushProgress:jsonClone(state.bushTask.progress)} : {}),
    comfort: runtime?.comfort?.summary ? Object.fromEntries(['comfortScore', 'mood', 'pilotEvents', 'pilotSevere', 'weatherEvents', 'weatherSevere', 'debugMotionProtection'].map(key => [key, runtime.comfort.summary[key]])) : null,
    taskItems: poiRuntime.taskItemStateFromManifest(state.manifest),
    ...(state.poiTask ? { poiTask: poiRuntime.project(state.poiTask) } : {}),
    ...(state.trainingTask ? {trainingTask:aptTraining.project(state.trainingTask),trainingSpec:run.resumeBundle?.executionTrainingRecipe?.trainingRecipe} : {}),
    ...(poiRecipe?.taskDomain === 'infra_chain_recon' ? { chainSpec: poiRecipe.poiChain } : {}),
    ...(poiRecipe?.trainingRecipe ? {trainingSpec:poiRecipe.trainingRecipe} : {}),
    ...(poiRecipe?.taskDomain === 'mapping_survey' ? { surveySpec: poiRecipe.surveyPattern } : {}),
    ...(state.poiLifecycle ? { poiLifecycle: jsonClone(state.poiLifecycle) } : {}),
    ...(poiLifecycle ? { poiStatus: poiLifecycle.status, poiOutcome: exposeCompletionRecord ? poiLifecycle.outcome : null } : {}),
    // Live cargo condition from the current stress record (same formula as the arrival check).
    cargoLive: state.flags.active === true && !/^(closing|closed)$/.test(state.phase)
      ? distressVoiceCore.cargoCondition(state.manifest, distressVoiceCore.stressRecord(runtime?.flightRecorder, runtime?.arrivalFlightRecord,
        runtime?.latestTelemetry?.observedAt || runtime?.updatedAt || Date.now()), { motionProtectionEnabled: executionComfortContext(run).motionProtectionEnabled === true })
      : null,
    manifest: jsonClone(state.manifest),
    flightEvents: jsonClone(view.flightEvents),
    payload: jsonClone(view.payload),
    // Intercom-Verlauf (Worte des Piloten, bis 24 Zeilen) bleibt im Tracker: Web/EFB lesen ihn nicht, der Stand
    // geht aber alle 5 s ueber das Relay (Durchsicht 09.12.2026).
    voice: (({ paxConversation, ...voice }) => jsonClone(voice))(view.voice || {}),
    workflows: jsonClone(view.workflows),
    authoritySanction: jsonClone(
      [...state.effects].reverse().find(effect => effect.type === 'crewboard.authority_sanction')?.payload?.record || null
    ),
    flight: exposeFlight ? {
      missionRecord: exposeCompletionRecord ? jsonClone(missionFlightRecord) : null,
      arrivalRecord: exposeCompletionRecord ? jsonClone(runtime.arrivalFlightRecord) : null,
      segmentCount: exposeCompletionRecord ? Math.max(0, Number(missionFlightRecord?.segmentCount || 0)) : 0,
      destination: jsonClone(runtime.latestDestination)
    } : null,
    cargo: {
      signatureScope: state.cargo.signatureScope,
      summary: jsonClone(state.cargo.summary),
      items: state.cargo.items.map(item => ({
        id: item.id,
        itemType: item.itemType,
        status: item.status,
        required: item.required,
        pickup: item.pickup,
        delivery: item.delivery,
        passengerCount: item.passengerCount,
        weightLbs: item.weightLbs,
        healthPct: item.healthPct
      }))
    },
    interruption: interruptionCore.publicProjection(interruption, run.executionInterruptionHistory),
    ...(() => {
      const pax = publicPaxActions(interruptionCore.filterAllowedActions(view.allowedActions.filter(action => (action.startsWith('fire_') ? poiRecipe?.taskDomain === 'fire_watch' : true)
        && (action === 'poi_tell_more'
        ? poiVoiceAvailability.knowledgeAvailable(run.resumeBundle?.executionPoiRecipe?.voiceContext, state.voice?.poiMemory, state.flags.active)
        : !action.startsWith('pax_') || paxQueryCore.available(executionPaxQueryContext(run), runtime?.latestTelemetry || {}).includes(action))), interruption), run, state, runtime);
      // Feldtest 10.12.2026: Solange eine Pax-Antwort offen ist, bleibt die freie Frage zu; das Intercom wartet dann kurz.
      const paxAnswering = (Array.isArray(state.effects) ? state.effects : []).some(effect => effect && effect.type === 'voice.flight'
        && effect.status === 'requested' && effect.payload && effect.payload.kind === 'pax_query');
      return { allowedActions: pax.allowedActions, paxFlightState: pax.flightState, paxFreeQuestion: pax.freeQuestion, paxAnswering,
        paxMenu: paxIntentCore.menu(pax.allowedActions, pax.flightState, { sarSearch: !!state.poiTask?.sarSearchState,
          sarView: state.poiTask?.sarV3 ? poiRuntime.sarV3.project(state.poiTask.sarV3) : null,
          repeatable: (state.poiTask?.trainingState || state.trainingTask?.state)?.progress?.repeatable }) };
    })(),
    blockingReasons: view.blockingReasons.slice(),
    nextStep: view.nextStep
  };
}

function commandType(command = {}) {
  return cleanString(command.type || command.command, 140).toLowerCase();
}

function isMissionCommand(command = {}) {
  const type = commandType(command);
  return type === 'mission_lifecycle' || /^mission_(scene|smoke)_/.test(type);
}

function isLegacyCleanupCommand(command = {}) {
  const type = commandType(command);
  const state = cleanString(command.state, 60).toLowerCase();
  if (type === 'mission_lifecycle' && TERMINAL_STATES.has(state)) return true;
  return type === 'mission_scene_clear' || type === 'mission_scene_clear_all' || type === 'mission_smoke_clear';
}

function newState() {
  return {
    schema: STATE_SCHEMA,
    version: STATE_VERSION,
    activeRun: null,
    lastRun: null,
    followupOutbox: [],
    followupRecapQueue: [],
    logbookOutbox: [],
    events: []
  };
}

function normalizeStoredRun(run) {
  if (!run?.missionId || !run?.runId) return null;
  return {
    ...publicRun(run, { includeBundle: true }),
    executionState: run.executionState ? executionCore.normalizeState(run.executionState) : null,
    executionWebStateHash: cleanString(run.executionWebStateHash, 180) || null,
    executionAppliedEvents: Math.max(0, Math.round(Number(run.executionAppliedEvents) || 0)),
    executionPayloadRecovery: normalizeExecutionPayloadRecovery(run.executionPayloadRecovery),
    executionInterruption: interruptionCore.normalize(run.executionInterruption),
    executionInterruptionHistory: interruptionCore.normalizeHistory(run.executionInterruptionHistory),
    executionLastPosition: interruptionCore.normalizePosition(run.executionLastPosition),
    executionRuntimeContext: normalizeExecutionRuntimeContext(run.executionRuntimeContext),
    effects: (Array.isArray(run.effects) ? run.effects : []).slice(-MAX_EFFECTS).map(effect => ({
      ...publicEffect(effect),
      managerSessionId: cleanString(effect.managerSessionId, 160),
      ack: effectAckSummary(effect.ack)
    }))
  };
}

function createMissionAuthorityManager(options = {}) {
  const storageFile = cleanString(options.storageFile, 2000);
  const io = options.fs || fs;
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const idFactory = typeof options.idFactory === 'function'
    ? options.idFactory
    : () => `run-${Date.now().toString(36)}-${crypto.randomBytes(7).toString('hex')}`;
  const managerSessionId = `tracker-${Date.now().toString(36)}-${crypto.randomBytes(5).toString('hex')}`;
  const log = typeof options.log === 'function' ? options.log : () => {};
  const executionAuthorityEnabled = options.executionAuthorityEnabled === true;
  // Internal integration gate. The production entrypoint deliberately does not
  // advertise POI until the complete scene/voice/UI contract has passed parity.
  const supportsExecutionRecipe = (recipe, bundle) => (recipe === EXECUTION_HANDOFF_RECIPE && bundle?.executionBushRecipe?.kind !== 'recon_return' && !aptTraining.validateBundle(bundle) && !bushCore.validateBundle(bundle) && (!bundle?.executionBushRecipe || options.poiExecutionEnabled === true))
    || (options.poiExecutionEnabled === true && recipe === 'poi'
      && bundle?.missionId === bundle?.executionPoiRecipe?.missionId
      && (resumeAdapters.detectPrimaryAdapter(bundle?.runtime, bundle?.missionState) === 'poi'
        || (resumeAdapters.detectPrimaryAdapter(bundle?.runtime, bundle?.missionState) === 'bush_pickup' && bundle.executionBushRecipe?.kind==='recon_return' && !bushCore.validateBundle(bundle))
        || (resumeAdapters.detectPrimaryAdapter(bundle?.runtime, bundle?.missionState) === 'poi_chain' && bundle.executionPoiRecipe?.taskDomain === 'infra_chain_recon')
        || (resumeAdapters.detectPrimaryAdapter(bundle?.runtime, bundle?.missionState) === 'survey_pattern' && bundle.executionPoiRecipe?.taskDomain === 'mapping_survey'))
      && !poiRuntime.validateBundle(bundle)
      && (options.poiLifecycleRequired !== true || poiRuntime.hasLifecycle(bundle.executionPoiRecipe)));
  let state = newState();

  const addEvent = (kind, payload = {}) => {
    state.events.push({
      at: now(),
      kind: cleanString(kind, 100),
      missionId: cleanString(payload.missionId),
      runId: cleanString(payload.runId, 220),
      clientId: cleanString(payload.clientId, 220),
      commandId: cleanString(payload.commandId, 220),
      reason: cleanString(payload.reason, 240)
    });
    state.events = state.events.slice(-MAX_EVENTS);
  };

  let lastSlowPersistLogAt = 0;
  let publicationVersion = 0;
  const persistenceMetrics = { attempts: 0, bytes: 0, serializeMs: 0, writeMs: 0, directoryMs: 0, errors: 0 };
  const checkpoint = storageFile && options.periodicCheckpoint === true
    ? require('./tracker-mission-checkpoint.js').createMissionCheckpoint({
      filename: storageFile, getState: () => state, log,
      io: options.checkpointIo, intervalMs: options.checkpointIntervalMs,
      blobs: options.checkpointBlobs !== false, minBlobBytes: options.checkpointMinBlobBytes,
      blobAuditIntervalMs: options.checkpointBlobAuditIntervalMs
    }) : null;
  const persist = () => {
    publicationVersion++;
    if (checkpoint) return checkpoint.markDirty();
    if (!storageFile) return true;
    persistenceMetrics.attempts++;
    try {
      const directoryStarted = process.hrtime.bigint();
      const directory = path.dirname(storageFile);
      const temporaryFile = `${storageFile}.tmp`;
      io.mkdirSync(directory, { recursive: true });
      const started = process.hrtime.bigint();
      persistenceMetrics.directoryMs += Number(started - directoryStarted) / 1e6;
      const serialized = `${JSON.stringify(state)}\n`;
      const encoded = process.hrtime.bigint();
      io.writeFileSync(temporaryFile, serialized, 'utf8');
      io.renameSync(temporaryFile, storageFile);
      const finished = process.hrtime.bigint();
      persistenceMetrics.bytes += Buffer.byteLength(serialized);
      persistenceMetrics.serializeMs += Number(encoded - started) / 1e6;
      persistenceMetrics.writeMs += Number(finished - encoded) / 1e6;
      const serializeMs = Math.round(Number(encoded - started) / 1e6);
      const writeMs = Math.round(Number(finished - encoded) / 1e6);
      if (serializeMs + writeMs >= 100 && Date.now() - lastSlowPersistLogAt >= 10000) {
        lastSlowPersistLogAt = Date.now();
        log(`MISSION_AUTHORITY_PERSIST_SLOW serializeMs=${serializeMs} writeMs=${writeMs} bytes=${Buffer.byteLength(serialized)}`);
      }
      return true;
    } catch (error) {
      persistenceMetrics.errors++;
      log(`MISSION_AUTHORITY_PERSIST_ERROR ${error?.message || error}`);
      return false;
    }
  };

  const load = () => {
    if (!storageFile || !io.existsSync(storageFile)) return;
    try {
      const raw = JSON.parse(io.readFileSync(storageFile, 'utf8'));
      if (raw?.schema !== STATE_SCHEMA) return;
      if (Number(raw?.version) !== STATE_VERSION && Number(raw?.version) !== checkpointBlobs.STORAGE_VERSION) return;
      const resolved = checkpointBlobs.resolveStoredState(raw, {
        filename: storageFile, readFileSync: (file, encoding) => io.readFileSync(file, encoding)
      });
      for (const dropped of resolved.droppedRuns) {
        log(`MISSION_AUTHORITY_BLOB_MISSING run=${dropped.run} mission=${dropped.missionId} runId=${dropped.runId} error=${dropped.error}`);
      }
      const parsed = resolved.state;
      state = {
        schema: STATE_SCHEMA,
        version: STATE_VERSION,
        activeRun: normalizeStoredRun(parsed.activeRun),
        lastRun: normalizeStoredRun(parsed.lastRun),
        followupOutbox: Array.isArray(parsed.followupOutbox) ? parsed.followupOutbox : [],
        followupRecapQueue: Array.isArray(parsed.followupRecapQueue) ? parsed.followupRecapQueue.slice(-MAX_FOLLOWUP_RECAPS) : [],
        logbookOutbox: Array.isArray(parsed.logbookOutbox) ? parsed.logbookOutbox : [],
        events: Array.isArray(parsed.events) ? parsed.events.slice(-MAX_EVENTS) : []
      };
      // Loaded parts are already on disk: reference them from the first checkpoint on.
      for (const part of resolved.loadedParts) {
        const value = state[part.run]?.resumeBundle?.[part.part];
        if (value && typeof value === 'object') checkpoint?.registerLoadedPart(value, part.hash, part.bytes);
      }
      log(`MISSION_AUTHORITY_LOADED active=${state.activeRun?.missionId || 'none'} run=${state.activeRun?.runId || 'none'} format=${Number(raw.version) === checkpointBlobs.STORAGE_VERSION ? 'blob-refs' : 'inline'} blobParts=${resolved.loadedParts.length}`);
    } catch (error) {
      log(`MISSION_AUTHORITY_LOAD_ERROR ${error?.message || error}`);
      state = newState();
    }
  };

  const activeMatches = (command = {}, options = {}) => {
    const active = state.activeRun;
    if (!active) return { ok: false, error: 'no_active_run' };
    const missionId = cleanString(command.missionId);
    const runId = cleanString(command.runId, 220);
    const clientId = cleanString(command.clientId, 220);
    if (missionId && missionId !== active.missionId) return { ok: false, error: 'mission_authority_conflict' };
    if (runId && runId !== active.runId) return { ok: false, error: 'mission_run_conflict' };
    if (options.requireOwner === true) {
      if (!runId || !clientId) return { ok: false, error: 'mission_authority_credentials_required' };
      if (clientId !== active.ownerClientId) return { ok: false, error: 'mission_authority_owner_mismatch' };
    }
    return { ok: true, activeRun: active };
  };

  const acquire = (request = {}) => {
    const missionId = cleanString(request.missionId);
    const clientId = cleanString(request.clientId, 220) || 'unknown-client';
    if (!missionId) return { ok: false, status: 'error', error: 'mission_id_required', activeRun: publicRun(state.activeRun) };
    if (state.activeRun) {
      const requestedRunId = cleanString(request.runId, 220);
      const sameRun = state.activeRun.missionId === missionId
        && (!requestedRunId || requestedRunId === state.activeRun.runId);
      const sameOwner = state.activeRun.ownerClientId === clientId;
      if (sameRun && sameOwner) {
        state.activeRun.updatedAt = now();
        addEvent('acquire_resume', { missionId, runId: state.activeRun.runId, clientId, commandId: request.commandId });
        persist();
        return {
          ok: true,
          status: 'ok',
          resumed: true,
          activeRun: publicRun(state.activeRun)
        };
      }
      addEvent('acquire_conflict', { missionId, runId: requestedRunId, clientId, commandId: request.commandId });
      persist();
      return { ok: false, status: 'conflict', error: 'mission_authority_conflict', activeRun: publicRun(state.activeRun) };
    }
    const timestamp = now();
    const runId = cleanString(request.runId, 220) || idFactory();
    const initialResumeBundle = safeResumeBundle(request.resumeBundle);
    const initialExecution = executionProjection(initialResumeBundle);
    state.activeRun = {
      missionId,
      runId,
      ownerClientId: clientId,
      authority: 'tracker',
      executionAuthority: EXECUTION_AUTHORITY_WEB,
      executionRecipe: initialExecution.ok
        ? initialExecution.recipe
        : cleanString(initialResumeBundle?.adapter || initialResumeBundle?.descriptor?.primaryAdapter, 80).toLowerCase() || null,
      executionRevision: initialExecution.ok ? initialExecution.stateRevision : 0,
      executionStateHash: initialExecution.ok ? initialExecution.stateHash : null,
      executionState: initialExecution.ok ? initialExecution.state : null,
      executionWebStateHash: null,
      executionAppliedEvents: 0,
      executionPayloadRecovery: null,
      executionInterruption: null,
      executionInterruptionHistory: [],
      executionRuntimeContext: null,
      executionHandoff: null,
      state: cleanString(request.state, 60).toLowerCase() || 'active',
      active: true,
      phase: cleanString(request.phase || request.missionPhase, 100).toLowerCase() || 'planned',
      revision: 1,
      stateHash: cleanString(request.stateHash, 160) || null,
      acquiredAt: timestamp,
      updatedAt: timestamp,
      lastCommandType: 'mission_authority_acquire',
      lastReason: cleanString(request.reason, 240) || 'mission-start',
      lastSnapshotSequence: 0,
      resumeBundle: initialResumeBundle,
      effects: []
    };
    addEvent('acquired', { missionId, runId, clientId, commandId: request.commandId, reason: request.reason });
    persist();
    return {
      ok: true,
      status: 'ok',
      resumed: false,
      activeRun: publicRun(state.activeRun)
    };
  };

  const takeover = (request = {}) => {
    const active = state.activeRun;
    if (!active) return { ok: false, status: 'error', error: 'no_active_run', activeRun: null };
    const missionId = cleanString(request.missionId);
    const runId = cleanString(request.runId, 220);
    const clientId = cleanString(request.clientId, 220);
    const expectedRevision = Math.max(0, Math.round(Number(request.expectedRevision) || 0));
    if (!clientId) return { ok: false, status: 'error', error: 'client_id_required', activeRun: publicRun(active) };
    if (missionId !== active.missionId || runId !== active.runId) {
      return { ok: false, status: 'conflict', error: 'mission_run_conflict', activeRun: publicRun(active) };
    }
    if (expectedRevision && expectedRevision !== active.revision) {
      return { ok: false, status: 'conflict', error: 'mission_revision_conflict', activeRun: publicRun(active) };
    }
    if (active.executionAuthority === EXECUTION_AUTHORITY_TRACKER) {
      return { ok: false, status: 'conflict', error: 'mission_execution_authority_tracker', activeRun: publicRun(active) };
    }
    const previousOwner = active.ownerClientId;
    active.ownerClientId = clientId;
    active.revision += 1;
    active.updatedAt = now();
    active.lastCommandType = 'mission_authority_takeover';
    active.lastReason = cleanString(request.reason, 240) || 'device-handoff';
    active.executionHandoff = null;
    addEvent('takeover', { missionId, runId, clientId, commandId: request.commandId, reason: `from:${previousOwner}` });
    persist();
    return {
      ok: true,
      status: 'ok',
      previousOwnerClientId: previousOwner,
      activeRun: publicRun(active)
    };
  };

  const validate = (command = {}) => {
    const type = commandType(command);
    if (AUTHORITY_COMMANDS.has(type)) return { ok: true, protocol: true, activeRun: publicRun(state.activeRun) };
    if (!isMissionCommand(command)) return { ok: true, missionScoped: false, activeRun: publicRun(state.activeRun) };
    if (!state.activeRun) {
      if (isLegacyCleanupCommand(command)) return { ok: true, legacyCleanup: true, activeRun: null };
      if (command.runId) return { ok: false, status: 'conflict', error: 'no_active_run', activeRun: null };
      const implicit = acquire({
        missionId: command.missionId,
        clientId: cleanString(command.clientId, 220) || 'legacy-client',
        state: command.state || 'active',
        phase: command.missionPhase || 'prepare',
        commandId: command.commandId,
        reason: 'legacy-implicit-acquire'
      });
      return implicit.ok
        ? { ok: true, legacyImplicit: true, activeRun: implicit.activeRun }
        : { ok: false, status: implicit.status, error: implicit.error, activeRun: implicit.activeRun };
    }
    const missionId = cleanString(command.missionId);
    if (!missionId || missionId !== state.activeRun.missionId) {
      return { ok: false, status: 'conflict', error: 'mission_authority_conflict', activeRun: publicRun(state.activeRun) };
    }
    if (state.activeRun.executionAuthority === EXECUTION_AUTHORITY_TRACKER && !isLegacyCleanupCommand(command)) {
      return {
        ok: false,
        status: 'blocked',
        error: 'mission_execution_authority_tracker',
        sideEffect: false,
        activeRun: publicRun(state.activeRun)
      };
    }
    const hasAuthorityEnvelope = Boolean(command.runId || command.clientId);
    if (!hasAuthorityEnvelope) {
      if (state.activeRun.ownerClientId === 'legacy-client') {
        return { ok: true, legacy: true, activeRun: publicRun(state.activeRun) };
      }
      return { ok: false, status: 'conflict', error: 'mission_authority_owned_by_versioned_client', activeRun: publicRun(state.activeRun) };
    }
    if (!command.runId && cleanString(command.clientId, 220) === state.activeRun.ownerClientId) {
      return { ok: true, ownerRebind: true, activeRun: publicRun(state.activeRun) };
    }
    const match = activeMatches(command, { requireOwner: true });
    if (!match.ok) return { ok: false, status: 'conflict', error: match.error, activeRun: publicRun(state.activeRun) };
    const commandId = cleanString(command.commandId, 220);
    const duplicateEffect = commandId && /^mission_(scene|smoke)_/.test(type)
      ? match.activeRun.effects.find(effect => effect.commandId === commandId)
      : null;
    if (duplicateEffect) {
      if (!duplicateEffect.completedAt && duplicateEffect.managerSessionId !== managerSessionId) {
        return { ok: true, effectRetry: true, activeRun: publicRun(match.activeRun) };
      }
      return {
        ok: false,
        status: cleanString(duplicateEffect.ack?.status || duplicateEffect.status, 60) || 'noop',
        error: cleanString(duplicateEffect.ack?.error || duplicateEffect.error, 240),
        duplicate: true,
        effect: publicEffect(duplicateEffect),
        replayAck: effectAckSummary(duplicateEffect.ack),
        activeRun: publicRun(match.activeRun)
      };
    }
    return { ok: true, activeRun: publicRun(match.activeRun) };
  };

  // Navigational detours have their own revision: cargo/voice events must not
  // invalidate a drag. Mission anchors and execution state stay untouched.
  const editNavigationRoute = (request = {}) => {
    const active = state.activeRun;
    if (!active || active.runId !== request.routeId || active.executionAuthority !== 'tracker'
        || !supportsExecutionRecipe(active.executionRecipe, active.resumeBundle)) return { ok: false, error: 'navigation_mission_locked' };
    const compliance = active.executionState?.workflows?.complianceInspection;
    if (compliance?.selected && !['released', 'not_selected'].includes(compliance.phase)) return { ok: false, error: 'navigation_compliance_locked' };
    const revision = Number(active.navigationRoute?.revision || 0);
    if (request.expectedRevision !== revision) return { ok: false, error: 'navigation_revision_conflict' };
    const projected = require('./tracker-efb-map-snapshot-core').projectTrackerMapSnapshot(publicRun(active, { includeBundle: true }));
    let points;
    try {
      points = request.edit?.action === 'reset'
        ? routeEditCore.normalize(require('./tracker-efb-map-snapshot-core').projectTrackerMapSnapshot({ ...publicRun(active, { includeBundle: true }), navigationRoute: null })?.route?.waypoints)
        : routeEditCore.apply(projected?.route?.waypoints, request.edit);
    }
    catch (error) { return { ok: false, error: error.message }; }
    const previous = active.navigationRoute;
    active.navigationRoute = { points, revision: revision + 1 };
    if (!persist()) { active.navigationRoute = previous; return { ok: false, error: 'navigation_persist_failed' }; }
    return { ok: true, status: 'ok' };
  };

  // The pilot moved spawn, cargo or boarding points of the aircraft preset after
  // the start scene was built. The new layout replaces positions in the frozen
  // effect plan; nothing else changes. Once boarding began or cargo is on board
  // (`late`), the points only count for the next steps: the caller must confirm
  // that the aircraft stands still, and the start scene is not rebuilt.
  const updateExecutionBoardingLayout = (request = {}) => {
    const active = state.activeRun;
    if (!active || active.executionAuthority !== EXECUTION_AUTHORITY_TRACKER) {
      return { ok: false, status: 'blocked', error: 'mission_execution_authority_web', sideEffect: false };
    }
    if (cleanString(request.missionId) !== active.missionId || cleanString(request.runId, 220) !== active.runId) {
      return { ok: false, status: 'conflict', error: 'mission_run_conflict', sideEffect: false };
    }
    const execution = safeObject(active.executionState);
    const flags = safeObject(execution.flags);
    const boardingBegun = flags.boardingSceneConfirmed === true || flags.started === true
      || (Array.isArray(execution.effects) && execution.effects.some(effect => effect?.type === 'scene.boarding'))
      || !['planned', 'prepare'].includes(cleanString(execution.phase, 60));
    // A rebuilt start scene would bring back cargo that is already on board.
    const manifestItems = Array.isArray(safeObject(execution.manifest).items) ? execution.manifest.items : [];
    const cargoMoved = manifestItems.some(item => item?.persistentEquipment !== true
      && ['loaded', 'unloaded', 'dropped'].includes(cleanString(item?.status, 40)));
    const late = boardingBegun || cargoMoved;
    const bundle = safeObject(active.resumeBundle);
    const applied = boardingLayoutCore.applyLayout(bundle.executionEffectPlan, request.layout);
    if (!applied.ok) return { ok: false, status: 'blocked', error: applied.error, late, sideEffect: false,
      ...(applied.aircraft ? { aircraft: applied.aircraft } : {}) };
    if (!applied.changed) return { ok: true, status: 'noop', changed: false, late, sideEffect: false,
      layoutRevision: applied.plan.boardingLayoutRevision || 0, activeRun: publicRun(active) };
    // Another aircraft would also change doors and slot of steps already running.
    if (late && applied.aircraftChanged) return { ok: false, status: 'blocked', late, sideEffect: false,
      error: boardingBegun ? 'boarding_layout_locked' : 'boarding_layout_cargo_moved' };
    if (late && request.stationary !== true) return { ok: false, status: 'blocked', error: 'boarding_layout_not_stationary', late, sideEffect: false };
    let nextBundle;
    try { nextBundle = checkedInternalResumeBundle({ ...bundle, executionEffectPlan: applied.plan }); }
    catch (error) { return { ok: false, status: 'error', error: error.code || error.message, sideEffect: false }; }
    const previous = { resumeBundle: active.resumeBundle, revision: active.revision, updatedAt: active.updatedAt,
      lastCommandType: active.lastCommandType, lastReason: active.lastReason };
    active.resumeBundle = nextBundle;
    active.revision += 1;
    active.updatedAt = now();
    active.lastCommandType = 'mission_boarding_layout';
    active.lastReason = 'boarding-layout-update';
    if (!persist()) {
      Object.assign(active, previous);
      return { ok: false, status: 'error', error: 'boarding_layout_persist_failed', sideEffect: false };
    }
    addEvent('boarding_layout', { missionId: active.missionId, runId: active.runId, commandId: request.commandId,
      reason: `layout-revision:${applied.plan.boardingLayoutRevision}` });
    return { ok: true, status: 'ok', changed: true, late, sideEffect: false,
      ...(applied.aircraftChanged ? { aircraftChanged: true, aircraft: applied.aircraft } : {}),
      layoutRevision: applied.plan.boardingLayoutRevision, activeRun: publicRun(active) };
  };

  const updateSnapshot = (request = {}) => {
    const match = activeMatches(request, { requireOwner: true });
    if (!match.ok) return { ok: false, status: 'conflict', error: match.error, activeRun: publicRun(state.activeRun) };
    const active = match.activeRun;
    if (active.executionAuthority === EXECUTION_AUTHORITY_TRACKER) {
      return { ok: false, status: 'conflict', error: 'mission_execution_authority_tracker', activeRun: publicRun(active) };
    }
    const snapshotSequence = Math.max(0, Math.round(Number(request.snapshotSequence) || 0));
    if (snapshotSequence && snapshotSequence <= active.lastSnapshotSequence) {
      return { ok: true, status: 'noop', reason: 'stale_snapshot', activeRun: publicRun(active) };
    }
    let resumeBundle;
    try {
      resumeBundle = safeResumeBundle(request.resumeBundle);
    } catch (error) {
      return { ok: false, status: 'error', error: error.code || error.message, activeRun: publicRun(active) };
    }
    if (resumeBundle) {
      active.resumeBundle = resumeBundle;
      const projected = executionProjection(resumeBundle);
      active.executionRecipe = projected.ok
        ? projected.recipe
        : cleanString(resumeBundle.adapter || resumeBundle.descriptor?.primaryAdapter, 80).toLowerCase() || active.executionRecipe;
      active.executionRevision = projected.ok ? projected.stateRevision : 0;
      active.executionStateHash = projected.ok ? projected.stateHash : null;
      active.executionState = projected.ok ? projected.state : null;
    }
    active.executionHandoff = null;
    if (snapshotSequence) active.lastSnapshotSequence = snapshotSequence;
    active.state = cleanString(request.state, 60).toLowerCase() || active.state;
    active.phase = cleanString(request.phase || request.missionPhase, 100).toLowerCase() || active.phase;
    active.stateHash = cleanString(request.stateHash, 160) || active.stateHash;
    active.revision += 1;
    active.updatedAt = now();
    active.lastCommandType = 'mission_snapshot_update';
    active.lastReason = cleanString(request.reason, 240) || 'runtime-snapshot';
    addEvent('snapshot', { missionId: active.missionId, runId: active.runId, clientId: active.ownerClientId, commandId: request.commandId });
    persist();
    return { ok: true, status: 'ok', activeRun: publicRun(active) };
  };

  const prepareExecutionAuthority = (request = {}) => {
    const match = activeMatches(request, { requireOwner: true });
    if (!match.ok) return { ok: false, status: 'conflict', error: match.error, activeRun: publicRun(state.activeRun) };
    const active = match.activeRun;
    if (active.executionAuthority !== EXECUTION_AUTHORITY_WEB) {
      return { ok: false, status: 'noop', error: 'mission_execution_authority_already_tracker', activeRun: publicRun(active) };
    }
    if (!Object.hasOwn(request, 'expectedRevision') || !Number.isSafeInteger(Number(request.expectedRevision))) {
      return { ok: false, status: 'error', error: 'expected_revision_required', activeRun: publicRun(active) };
    }
    if (Number(request.expectedRevision) !== active.revision) {
      return { ok: false, status: 'conflict', error: 'mission_revision_conflict', activeRun: publicRun(active) };
    }
    const expectedStateHash = cleanString(request.expectedStateHash, 180);
    if (!expectedStateHash) return { ok: false, status: 'error', error: 'expected_state_hash_required', activeRun: publicRun(active) };
    if (!active.stateHash || expectedStateHash !== active.stateHash) {
      return { ok: false, status: 'conflict', error: 'mission_state_hash_conflict', activeRun: publicRun(active) };
    }
    const projected = executionProjection(active.resumeBundle);
    if (!projected.ok) {
      return {
        ok: false,
        status: 'blocked',
        error: projected.error,
        driftFields: projected.driftFields || [],
        activeRun: publicRun(active)
      };
    }
    if (!supportsExecutionRecipe(projected.recipe, active.resumeBundle)) {
      return { ok: false, status: 'blocked', error: 'mission_execution_recipe_not_enabled', activeRun: publicRun(active) };
    }
    if (projected.phase !== 'planned' || projected.stateRevision !== 0 || projected.state.effects.length !== 0) {
      return { ok: false, status: 'blocked', error: 'mission_execution_handoff_phase_not_safe', activeRun: publicRun(active) };
    }
    const expectedExecutionStateHash = cleanString(request.expectedExecutionStateHash, 180);
    if (!expectedExecutionStateHash) {
      return { ok: false, status: 'error', error: 'expected_execution_state_hash_required', activeRun: publicRun(active) };
    }
    if (expectedExecutionStateHash !== projected.stateHash) {
      return { ok: false, status: 'conflict', error: 'mission_execution_state_hash_conflict', activeRun: publicRun(active) };
    }
    const previousState = jsonClone(state);
    const handoffId = `execution-handoff-${crypto.randomBytes(12).toString('hex')}`;
    active.executionRecipe = projected.recipe;
    active.executionRevision = projected.stateRevision;
    active.executionStateHash = projected.stateHash;
    active.executionState = projected.state;
    active.executionHandoff = {
      handoffId,
      status: 'prepared',
      recipe: projected.recipe,
      phase: projected.phase,
      authorityRevision: active.revision,
      stateHash: active.stateHash,
      executionStateHash: projected.stateHash,
      preparedAt: now()
    };
    active.revision += 1;
    active.updatedAt = now();
    active.lastCommandType = 'mission_execution_authority_prepare';
    active.lastReason = cleanString(request.reason, 240) || 'execution-authority-prepare';
    addEvent('execution_authority_prepared', {
      missionId: active.missionId,
      runId: active.runId,
      clientId: active.ownerClientId,
      commandId: request.commandId,
      reason: projected.recipe
    });
    if (!persist()) {
      state = previousState;
      return {
        ok: false,
        status: 'error',
        error: 'mission_execution_persist_failed',
        sideEffect: false,
        activeRun: publicRun(state.activeRun)
      };
    }
    return {
      ok: true,
      status: 'ok',
      executionAuthority: EXECUTION_AUTHORITY_WEB,
      sideEffect: false,
      handoff: publicExecutionHandoff(active.executionHandoff),
      activeRun: publicRun(active)
    };
  };

  const commitExecutionAuthority = (request = {}) => {
    const match = activeMatches(request, { requireOwner: true });
    if (!match.ok) return { ok: false, status: 'conflict', error: match.error, activeRun: publicRun(state.activeRun) };
    const active = match.activeRun;
    if (!executionAuthorityEnabled) {
      return {
        ok: false,
        status: 'blocked',
        error: 'mission_execution_authority_not_enabled',
        sideEffect: false,
        activeRun: publicRun(active)
      };
    }
    if (active.executionAuthority !== EXECUTION_AUTHORITY_WEB) {
      return {
        ok: true,
        status: 'noop',
        executionAuthority: EXECUTION_AUTHORITY_TRACKER,
        sideEffect: false,
        activeRun: publicRun(active)
      };
    }
    const handoff = safeObject(active.executionHandoff);
    if (!cleanString(handoff.handoffId, 220) || cleanString(request.handoffId, 220) !== handoff.handoffId) {
      return { ok: false, status: 'conflict', error: 'mission_execution_handoff_conflict', activeRun: publicRun(active) };
    }
    if (!Object.hasOwn(request, 'expectedRevision')
        || !Number.isSafeInteger(Number(request.expectedRevision))
        || Number(request.expectedRevision) !== active.revision) {
      return { ok: false, status: 'conflict', error: 'mission_revision_conflict', activeRun: publicRun(active) };
    }
    const projected = executionProjection(active.resumeBundle);
    if (!projected.ok || !supportsExecutionRecipe(projected.recipe, active.resumeBundle)) {
      return {
        ok: false,
        status: 'blocked',
        error: projected.error || 'mission_execution_recipe_not_enabled',
        activeRun: publicRun(active)
      };
    }
    if (cleanString(request.expectedExecutionStateHash, 180) !== projected.stateHash
        || handoff.executionStateHash !== projected.stateHash
        || handoff.stateHash !== active.stateHash) {
      return { ok: false, status: 'conflict', error: 'mission_execution_state_hash_conflict', activeRun: publicRun(active) };
    }
    const previousState = jsonClone(state);
    active.executionAuthority = EXECUTION_AUTHORITY_TRACKER;
    active.executionRecipe = projected.recipe;
    active.executionRevision = projected.stateRevision;
    active.executionStateHash = projected.stateHash;
    active.executionState = projected.state;
    active.executionWebStateHash = active.stateHash;
    active.executionAppliedEvents = 0;
    active.executionRuntimeContext = null;
    active.executionHandoff = null;
    active.phase = projected.phase;
    active.stateHash = projected.stateHash;
    active.revision += 1;
    active.updatedAt = now();
    active.lastCommandType = 'mission_execution_authority_commit';
    active.lastReason = cleanString(request.reason, 240) || 'execution-authority-commit';
    addEvent('execution_authority_committed', {
      missionId: active.missionId,
      runId: active.runId,
      clientId: active.ownerClientId,
      commandId: request.commandId,
      reason: projected.recipe
    });
    if (!persist()) {
      state = previousState;
      return {
        ok: false,
        status: 'error',
        error: 'mission_execution_persist_failed',
        sideEffect: false,
        activeRun: publicRun(state.activeRun)
      };
    }
    return {
      ok: true,
      status: 'ok',
      executionAuthority: EXECUTION_AUTHORITY_TRACKER,
      sideEffect: false,
      activeRun: publicRun(active)
    };
  };

  const rollbackExecutionAuthority = (request = {}) => {
    const match = activeMatches(request, { requireOwner: true });
    if (!match.ok) return { ok: false, status: 'conflict', error: match.error, activeRun: publicRun(state.activeRun) };
    const active = match.activeRun;
    if (active.executionAuthority !== EXECUTION_AUTHORITY_TRACKER) {
      return {
        ok: true,
        status: 'noop',
        executionAuthority: EXECUTION_AUTHORITY_WEB,
        sideEffect: false,
        activeRun: publicRun(active)
      };
    }
    if (!Object.hasOwn(request, 'expectedRevision')
        || !Number.isSafeInteger(Number(request.expectedRevision))
        || Number(request.expectedRevision) !== active.revision) {
      return { ok: false, status: 'conflict', error: 'mission_revision_conflict', activeRun: publicRun(active) };
    }
    if (cleanString(request.expectedStateHash, 180) !== active.stateHash) {
      return { ok: false, status: 'conflict', error: 'mission_state_hash_conflict', activeRun: publicRun(active) };
    }
    if (Math.max(0, Math.round(Number(active.executionAppliedEvents) || 0)) !== 0 || !active.executionWebStateHash) {
      return { ok: false, status: 'blocked', error: 'mission_execution_rollback_not_safe', activeRun: publicRun(active) };
    }
    const previousState = jsonClone(state);
    active.executionAuthority = EXECUTION_AUTHORITY_WEB;
    active.stateHash = active.executionWebStateHash;
    active.executionWebStateHash = null;
    active.executionHandoff = null;
    active.executionRuntimeContext = null;
    active.revision += 1;
    active.updatedAt = now();
    active.lastCommandType = 'mission_execution_authority_rollback';
    active.lastReason = cleanString(request.reason, 240) || 'execution-authority-rollback';
    addEvent('execution_authority_rolled_back', {
      missionId: active.missionId,
      runId: active.runId,
      clientId: active.ownerClientId,
      commandId: request.commandId
    });
    if (!persist()) {
      state = previousState;
      return {
        ok: false,
        status: 'error',
        error: 'mission_execution_persist_failed',
        sideEffect: false,
        activeRun: publicRun(state.activeRun)
      };
    }
    return {
      ok: true,
      status: 'ok',
      executionAuthority: EXECUTION_AUTHORITY_WEB,
      sideEffect: false,
      activeRun: publicRun(active)
    };
  };

  const applyExecutionEvent = (request = {}) => {
    const active = state.activeRun;
    if (!active) return { ok: false, status: 'conflict', error: 'no_active_run', activeRun: null };
    if (cleanString(request.missionId) !== active.missionId || cleanString(request.runId, 220) !== active.runId) {
      return { ok: false, status: 'conflict', error: 'mission_run_conflict', activeRun: publicRun(active) };
    }
    if (active.executionAuthority !== EXECUTION_AUTHORITY_TRACKER) {
      return { ok: false, status: 'blocked', error: 'mission_execution_authority_web', activeRun: publicRun(active) };
    }
    if (!supportsExecutionRecipe(active.executionRecipe, active.resumeBundle)) {
      return { ok: false, status: 'blocked', error: 'mission_execution_recipe_not_enabled', activeRun: publicRun(active) };
    }
    const rawEvent = safeObject(request.event);
    const eventId = cleanString(rawEvent.eventId || rawEvent.id, 220);
    if (!eventId) return { ok: false, status: 'error', error: 'mission_execution_event_id_required', activeRun: publicRun(active) };
    const currentState = executionCore.normalizeState(active.executionState);
    if (currentState.processedEventIds.includes(eventId)) {
      const priorEvent = (Array.isArray(safeObject(active.resumeBundle).executionReplay?.events)
        ? active.resumeBundle.executionReplay.events
        : []).find(item => cleanString(item?.eventId || item?.id, 220) === eventId);
      const receipt = (Array.isArray(active.resumeBundle?.executionEventReceipts)
        ? active.resumeBundle.executionEventReceipts : []).find(item => item.eventId === eventId);
      const duplicateEvent = executionCore.normalizeEvent(rawEvent, Number(priorEvent?.sequence || receipt?.sequence) || 0);
      const identical = duplicateEvent && (priorEvent
        ? executionCore.canonicalStringify(priorEvent) === executionCore.canonicalStringify(duplicateEvent)
        : receipt && receipt.eventHash === executionCore.hashValue(duplicateEvent));
      if (!identical) {
        return { ok: false, status: 'conflict', error: 'mission_execution_event_id_conflict', activeRun: publicRun(active) };
      }
      return {
        ok: true,
        status: 'noop',
        duplicate: true,
        stateChanged: false,
        externalSideEffect: false,
        activeRun: publicRun(active),
        view: executionCore.deriveView(currentState)
      };
    }
    if (!Object.hasOwn(request, 'expectedRevision')
        || !Number.isSafeInteger(Number(request.expectedRevision))
        || Number(request.expectedRevision) !== active.revision) {
      return { ok: false, status: 'conflict', error: 'mission_revision_conflict', activeRun: publicRun(active) };
    }
    if (!Object.hasOwn(request, 'expectedExecutionRevision')
        || !Number.isSafeInteger(Number(request.expectedExecutionRevision))
        || Number(request.expectedExecutionRevision) !== active.executionRevision) {
      return { ok: false, status: 'conflict', error: 'mission_execution_revision_conflict', activeRun: publicRun(active) };
    }
    if (cleanString(request.expectedExecutionStateHash, 180) !== active.executionStateHash) {
      return { ok: false, status: 'conflict', error: 'mission_execution_state_hash_conflict', activeRun: publicRun(active) };
    }
    const event = executionCore.normalizeEvent(rawEvent, active.executionRevision + 1);
    if (!event) return { ok: false, status: 'error', error: 'mission_execution_event_invalid', activeRun: publicRun(active) };
    if (event.sequence !== active.executionRevision + 1) {
      return { ok: false, status: 'conflict', error: 'mission_execution_event_sequence_conflict', activeRun: publicRun(active) };
    }
    const nextState = executionCore.reduce(currentState, event);
    const currentHash = executionCore.stateHash(currentState);
    const nextHash = executionCore.stateHash(nextState);
    if (nextHash === currentHash) {
      return { ok: false, status: 'blocked', error: 'mission_execution_transition_blocked', activeRun: publicRun(active) };
    }
    const currentReplay = executionCore.normalizeBundle(safeObject(active.resumeBundle).executionReplay);
    if (!currentReplay) {
      return { ok: false, status: 'blocked', error: 'mission_execution_replay_required', activeRun: publicRun(active) };
    }
    // Bound the replay journal without bounding the length of a mission.
    // The checkpoint retains the complete authoritative state and pending effects.
    let nextReplay = executionCore.normalizeBundle(currentReplay.events.length >= MAX_EXECUTION_EVENTS
      ? { ...currentReplay, initialState: currentState, events: [event] }
      : { ...currentReplay, events: currentReplay.events.concat(event) });
    if (!nextReplay) return { ok: false, status: 'error', error: 'mission_execution_replay_invalid', activeRun: publicRun(active) };
    const nextResumeBundle = { ...active.resumeBundle };
    const saveCheckpointReceipts = () => {
      const receipts = new Map((Array.isArray(nextResumeBundle.executionEventReceipts)
        ? nextResumeBundle.executionEventReceipts : []).map(item => [item.eventId, item]));
      for (const prior of currentReplay.events) receipts.set(prior.eventId, {
        eventId: prior.eventId, sequence: prior.sequence, eventHash: executionCore.hashValue(prior)
      });
      nextResumeBundle.executionEventReceipts = [...receipts.values()].slice(-MAX_EXECUTION_EVENTS);
    };
    if (currentReplay.events.length >= MAX_EXECUTION_EVENTS) saveCheckpointReceipts();
    nextResumeBundle.executionReplay = nextReplay;
    const envelopeForAppliedEvent = checkpoint => executionCore.createStateShadowEnvelope(nextState, {
      sourceRevision: active.revision + 1,
      legacyComparison: 'tracker_authority',
      eventTrace: (checkpoint ? [] : (active.resumeBundle.execution?.eventTrace || [])).concat({
        type: event.type, traceId: executionCore.hashValue(event.eventId), sequence: event.sequence
      })
    });
    nextResumeBundle.execution = envelopeForAppliedEvent(currentReplay.events.length >= MAX_EXECUTION_EVENTS);
    let persistedResumeBundle;
    try {
      persistedResumeBundle = checkedInternalResumeBundle(nextResumeBundle);
    } catch (error) {
      if (error.code !== 'resume_bundle_too_large') {
        return { ok: false, status: 'error', error: error.code || error.message, activeRun: publicRun(active) };
      }
      nextReplay = executionCore.normalizeBundle({ ...currentReplay, initialState: currentState, events: [event] });
      saveCheckpointReceipts();
      nextResumeBundle.executionReplay = nextReplay;
      nextResumeBundle.execution = envelopeForAppliedEvent(true);
      try { persistedResumeBundle = checkedInternalResumeBundle(nextResumeBundle); }
      catch (checkpointError) {
        log(`MISSION_EXECUTION_PERSIST_REJECTED event=${event.type} error=${checkpointError.code || checkpointError.message}`);
        return { ok: false, status: 'error', error: checkpointError.code || checkpointError.message, activeRun: publicRun(active) };
      }
      log(`MISSION_EXECUTION_JOURNAL_CHECKPOINT revision=${currentState.revision} events=${currentReplay.events.length}`);
    }
    const previousState = checkpoint ? null : jsonClone(state);
    const previousEffectIds = new Set(currentState.effects.map(effect => effect.effectId));
    active.resumeBundle = persistedResumeBundle;
    active.executionState = nextState;
    active.executionRevision = nextState.revision;
    active.executionStateHash = nextHash;
    active.executionAppliedEvents = Math.max(0, Math.round(Number(active.executionAppliedEvents) || 0)) + 1;
    active.phase = nextState.phase;
    active.stateHash = nextHash;
    active.revision += 1;
    active.updatedAt = now();
    active.lastCommandType = 'mission_execution_event';
    active.lastReason = cleanString(request.reason || event.type, 240) || 'mission-execution-event';
    addEvent('execution_event', {
      missionId: active.missionId,
      runId: active.runId,
      clientId: cleanString(request.clientId, 220) || 'tracker-core',
      commandId: request.commandId,
      reason: event.type
    });
    if (!persist()) {
      state = previousState;
      return {
        ok: false,
        status: 'error',
        error: 'mission_execution_persist_failed',
        stateChanged: false,
        externalSideEffect: false,
        activeRun: publicRun(state.activeRun)
      };
    }
    return {
      ok: true,
      status: 'ok',
      stateChanged: true,
      externalSideEffect: false,
      acceptedEvent: { eventId: event.eventId, type: event.type, sequence: event.sequence },
      effects: nextState.effects.filter(effect => !previousEffectIds.has(effect.effectId)),
      view: executionCore.deriveView(nextState),
      activeRun: publicRun(active)
    };
  };

  const requestSnapshot = (request = {}) => {
    const active = state.activeRun;
    if (!active) return { ok: false, status: 'noop', error: 'no_active_run', activeRun: null, resumeBundle: null };
    const missionId = cleanString(request.missionId);
    const runId = cleanString(request.runId, 220);
    if ((missionId && missionId !== active.missionId) || (runId && runId !== active.runId)) {
      return { ok: false, status: 'conflict', error: 'mission_run_conflict', activeRun: publicRun(active), resumeBundle: null };
    }
    return { ok: true, status: active.resumeBundle ? 'ok' : 'noop', activeRun: publicRun(active), resumeBundle: jsonClone(active.resumeBundle) };
  };

  // A transport ACK can advance the authority revision without changing what
  // the operator is editing. Retain only guards for snapshots actually read,
  // and accept a stale revision only when the complete control inputs match.
  const intentRevisionGuards = new Map();
  const rebasableIntents = new Set(['set_manifest_item', 'set_boardbook_time',
    'sign_manifest', 'clear_manifest_signature', 'confirm_unload', 'open_cargo_window', 'close_cargo_window']);
  const intentGuard = active => {
    const { state: execution, view } = cachedExecutionProjection(active.executionState);
    const control = { phase: execution.phase, flags: execution.flags,
      progress: execution.progress, workflows: execution.workflows,
      flightEvents: view.flightEvents, allowedActions: view.allowedActions };
    return {
      full: JSON.stringify({ ...control, manifest: execution.manifest }),
      cargo: JSON.stringify({ ...control, allowedActions: view.allowedActions.filter(action => action === 'set_manifest_item'),
        manifestKey: execution.manifest.key,
        signature: execution.manifest.dispatchSignature }),
      items: new Map(execution.manifest.items.map(item => [item.id, JSON.stringify(item)]))
    };
  };
  const rememberIntentRevision = active => {
    if (!active?.executionState || active.executionAuthority !== EXECUTION_AUTHORITY_TRACKER) return;
    const key = `${active.runId}:${active.revision}`;
    if (!intentRevisionGuards.has(key)) intentRevisionGuards.set(key, intentGuard(active));
    while (intentRevisionGuards.size > 128) intentRevisionGuards.delete(intentRevisionGuards.keys().next().value);
  };
  const canRebaseIntentRevision = request => {
    const active = state.activeRun;
    if (!active?.executionState || active.executionAuthority !== EXECUTION_AUTHORITY_TRACKER
        || request.missionId !== active.missionId || request.runId !== active.runId
        || !rebasableIntents.has(request.intent)
        || !Number.isSafeInteger(Number(request.expectedRevision))
        || Number(request.expectedRevision) >= active.revision) return false;
    const guard = intentRevisionGuards.get(`${active.runId}:${request.expectedRevision}`);
    if (!guard) return false;
    const current = intentGuard(active);
    if (guard.full === current.full) return true;
    if (request.intent !== 'set_manifest_item' || guard.cargo !== current.cargo) return false;
    const payload = safeObject(request.payload);
    const items = Array.isArray(payload.items) ? payload.items : [payload];
    // Independent cargo edits may follow one another without a round trip for
    // each new revision. Changed target items and signatures remain conflicts;
    // the adapter still validates the whole batch against the current state.
    return items.length > 0 && items.length <= 32 && items.every(item =>
      guard.items.has(item?.itemId) && guard.items.get(item.itemId) === current.items.get(item.itemId));
  };

  const buildExecutionSnapshot = (copy = jsonClone) => {
    const active = state.activeRun;
    if (!active?.missionId || !active?.runId || !active.executionState) return null;
    rememberIntentRevision(active);
    const { state: executionState, view } = cachedExecutionProjection(active.executionState);
    return {
      schema: 'ga.mission-execution-authority-snapshot.v1',
      missionId: active.missionId,
      runId: active.runId,
      executionAuthority: active.executionAuthority === EXECUTION_AUTHORITY_TRACKER
        ? EXECUTION_AUTHORITY_TRACKER
        : EXECUTION_AUTHORITY_WEB,
      recipe: cleanString(active.executionRecipe || executionState.recipe, 80).toLowerCase() || null,
      authorityRevision: Math.max(1, Math.round(Number(active.revision) || 1)),
      executionRevision: Math.max(0, Math.round(Number(active.executionRevision) || 0)),
      executionStateHash: cleanString(active.executionStateHash, 180) || null,
      updatedAt: Number(active.updatedAt || 0) || null,
      location: active.resumeBundle?.executionBushRecipe?.spec?.requiresReturnHome && executionState.progress.returnLeg
        ? locationCore.normalizeAptLocation({missionTarget:active.resumeBundle.executionBushRecipe.spec.homeRef,policy:{schema:'ga.mission-location-policy.apt.v1',arrivalRadiusNm:0.16,airportFallbackRadiusNm:0.35,missionTargetRadiusNm:0.35}})
        : executionLocationProjection(active.resumeBundle),
      bushRecipe: copy(active.resumeBundle?.executionBushRecipe || null),
      state: copy(executionState),
      view: copy(view)
    };
  };

  const getExecutionSnapshot = () => buildExecutionSnapshot();

  // A provisional retrospective of this run that did not become an offer is dropped at once.
  const dropProvisionalRecaps = missionId => {
    state.followupRecapQueue = (state.followupRecapQueue || []).filter(item => !(item.provisional === true
      && cleanString(item.request?.sourceMissionId, 180) === cleanString(missionId, 180)));
  };

  const finalizeExecutionRun = (request = {}) => {
    const active = state.activeRun;
    if (!active) return { ok: true, status: 'noop', activeRun: null, releasedRun: publicRun(state.lastRun) };
    if (active.executionAuthority !== EXECUTION_AUTHORITY_TRACKER) {
      return { ok: false, status: 'blocked', error: 'mission_execution_authority_web', activeRun: publicRun(active) };
    }
    const executionState = executionCore.normalizeState(active.executionState);
    if (executionState.phase !== 'closed' || executionState.flags.closed !== true) {
      return { ok: false, status: 'blocked', error: 'mission_execution_not_closed', activeRun: publicRun(active) };
    }
    if (executionState.effects.some(effect => effect.status === 'requested')) {
      return { ok: false, status: 'blocked', error: 'mission_execution_effects_pending', activeRun: publicRun(active) };
    }
    const previousState = jsonClone(state);
    try {
      const followup = followupCore.createForCompletedRun(active, publicExecutionSnapshot(active), now());
      if (followup.requests.length) {
        const pilotId = cleanString(request.pilotId || active.executionState?.manifest?.pilotId, 180);
        if (!pilotId) return { ok: false, error: 'followup_pilot_required' };
        if (state.followupOutbox.length >= 64) return { ok: false, error: 'followup_outbox_full' };
        // The stay retrospective never delays the offer. A draft prewritten while deboarding is
        // attached directly; one still being written finishes later as an outbox addendum.
        // Only with a configured writer (voice key); stale entries never stay in the hot state file.
        if (options.followupRecapEnabled === true) {
          const fresh = state.followupRecapQueue.filter(item => now() - Number(item.createdAt || 0) < FOLLOWUP_RECAP_MAX_AGE_MS);
          followup.requests = followup.requests.map(req => {
            if (!followupCore.needsRecap(req)) return req;
            const queued = fresh.find(item => item.id === req.id);
            if (queued?.draft) {
              fresh.splice(fresh.indexOf(queued), 1);
              return { ...req, charterContinuation: { ...req.charterContinuation, experience: queued.draft, experienceCreatedAt: queued.draftAt } };
            }
            if (queued?.gaveUp) fresh.splice(fresh.indexOf(queued), 1);
            else if (queued) fresh.splice(fresh.indexOf(queued), 1, { ...queued, provisional: false, request: req });
            else fresh.push({ id: req.id, pilotId, createdAt: now(), attempts: 0, nextAt: 0, request: req });
            return req;
          });
          state.followupRecapQueue = fresh.slice(-MAX_FOLLOWUP_RECAPS);
        }
        state.followupOutbox.push({ id: active.runId, pilotId, createdAt: now(), requests: followup.requests });
      }
      dropProvisionalRecaps(active.missionId);
    } catch (error) { state = previousState; return { ok: false, error: 'followup_prepare_failed', detail: error.message }; }
    queueLogbookRecord(active, 'completed');
    active.active = false;
    active.state = 'completed';
    active.phase = 'closed';
    active.revision += 1;
    active.updatedAt = now();
    active.lastCommandType = 'mission_execution_finalize';
    active.lastReason = cleanString(request.reason, 240) || 'tracker-execution-closed';
    state.lastRun = normalizeStoredRun(active);
    state.activeRun = null;
    addEvent('execution_finalized', {
      missionId: active.missionId,
      runId: active.runId,
      clientId: cleanString(request.clientId, 220) || 'tracker-execution-runtime',
      commandId: request.commandId,
      reason: active.lastReason
    });
    if (!persist()) {
      state = previousState;
      return {
        ok: false,
        status: 'error',
        error: 'mission_execution_persist_failed',
        activeRun: publicRun(state.activeRun)
      };
    }
    return { ok: true, status: 'ok', outcome: 'completed', releasedRun: publicRun(state.lastRun), activeRun: null };
  };

  const pendingDebriefCloses = new Map();

  // Presentation acknowledgement only: retain the terminal run and payload baseline.
  const closeExecutionDebrief = (request = {}) => {
    const run = state.lastRun;
    if (state.activeRun) return { ok: false, status: 'conflict', error: 'mission_authority_conflict', sideEffect: false };
    if (!run || run.executionAuthority !== EXECUTION_AUTHORITY_TRACKER
        || run.phase !== 'closed' || run.executionState?.flags?.closed !== true) {
      return { ok: false, status: 'blocked', error: 'mission_debrief_unavailable', sideEffect: false };
    }
    if (request.missionId !== run.missionId || request.runId !== run.runId) {
      return { ok: false, status: 'conflict', error: 'mission_run_conflict', sideEffect: false };
    }
    if (Number(request.expectedRevision) !== run.revision) {
      return { ok: false, status: 'conflict', error: 'mission_revision_conflict', sideEffect: false };
    }
    if (pendingDebriefCloses.has(run.runId)) return pendingDebriefCloses.get(run.runId);
    if (run.debriefClosedAt) return { ok: true, status: 'noop', sideEffect: false };
    const previousState = jsonClone(state);
    run.debriefClosedAt = now();
    addEvent('debrief_closed', request);
    if (!persist()) {
      state = previousState;
      return { ok: false, status: 'error', error: 'mission_debrief_persist_failed', sideEffect: false };
    }
    if (checkpoint) {
      // The worker normally checkpoints periodically. Hold this presentation
      // ACK until its marker is written, without reverting concurrent missions.
      const pending = checkpoint.flush().then(saved => {
        pendingDebriefCloses.delete(run.runId);
        publicationVersion++;
        if (!saved) {
          run.debriefClosedAt = null;
          state.events = state.events.filter(event => !(event.kind === 'debrief_closed'
            && event.runId === request.runId && event.commandId === request.commandId));
          checkpoint.markDirty();
          return { ok: false, status: 'error', error: 'mission_debrief_persist_failed', sideEffect: false };
        }
        return { ok: true, status: 'ok', sideEffect: false };
      });
      pendingDebriefCloses.set(run.runId, pending);
      return pending;
    }
    return { ok: true, status: 'ok', sideEffect: false };
  };

  const debriefProjection = () => {
    const run = state.lastRun;
    if (state.activeRun || run?.executionAuthority !== EXECUTION_AUTHORITY_TRACKER || run.phase !== 'closed') return null;
    const control = publicExecutionSnapshot(run);
    if (!control?.flags?.closed) return null;
    const missionState = safeObject(run.resumeBundle?.missionState);
    const mission = safeObject(missionState.currentMissionData || missionState);
    const flight = control.flight?.missionRecord || {};
    const outcome = control.poiOutcome || flight.missionCargoOutcome
      || flightRecorderCore.evaluateFarewellOutcome(control.manifest, {}, { motionProtectionEnabled: false });
    const endedAt = Number(flight.createdAt || flight.endTs || run.updatedAt);
    const cargoItems = (control.manifest?.items || []).filter(item => !/passenger|pax/i.test(item.itemType || item.type || ''));
    return {
      missionId: run.missionId, runId: run.runId, revision: run.revision,
      closedAt: pendingDebriefCloses.has(run.runId) ? null : run.debriefClosedAt || null,
      record: {
        ...jsonClone(flight), schemaVersion: 2, missionId: run.missionId, runId: run.runId,
        completionId: `${run.missionId}-${Math.round(endedAt)}`, createdAt: endedAt,
        depLabel: flight.depLabel || mission.start || 'START',
        arrLabel: flight.arrLabel || mission.dest || 'LANDUNG',
        missionTitle: mission.mission || mission.title || mission.missionTitle || 'Mission',
        failed: outcome?.failed === true || flight.missionFailed === true,
        cargo: cargoItems.length ? jsonClone(outcome) : null,
        comfort: jsonClone(flight.comfort || null)
      }
    };
  };

  // Flight logbook: the tracker writes the entry for every finished or aborted run
  // (shared record builder with the web app). Uploaded by tracker-flight-logbook-cloud.js.
  const MAX_LOGBOOK_OUTBOX = 64;
  const logbookRecordFor = (run, status) => {
    const control = publicExecutionSnapshot(run) || {};
    const missionState = safeObject(run.resumeBundle?.missionState);
    const mission = safeObject(missionState.currentMissionData || missionState);
    const flight = safeObject(control.flight?.missionRecord || run.executionRuntimeContext?.missionFlightRecord);
    if (status === 'aborted' && !(Number(flight.durationSec) > 0)) return null; // aborted before flying: no entry
    const items = Array.isArray(control.manifest?.items) ? control.manifest.items : [];
    const isPassenger = item => /passenger|pax/i.test(item?.itemType || item?.type || '');
    const outcome = control.poiOutcome || flight.missionCargoOutcome
      || flightRecorderCore.evaluateFarewellOutcome(control.manifest, {}, { motionProtectionEnabled: false });
    return logbookRecordCore.buildRecord({
      mission, missionId: run.missionId, runId: run.runId, flight, outcome,
      comfort: items.some(isPassenger) ? safeObject(run.executionRuntimeContext?.comfort?.summary) : null,
      hasCargo: items.some(item => !isPassenger(item)),
      status, now: now()
    });
  };
  const queueLogbookRecord = (run, status) => {
    let record = null;
    try { record = logbookRecordFor(run, status); } catch (error) { log(`MISSION_LOGBOOK_RECORD_ERROR run=${run?.runId || ''} error=${error?.message || error}`); }
    if (!record) return false;
    state.logbookOutbox = (state.logbookOutbox || []).filter(entry => entry.id !== run.runId)
      .concat({ id: run.runId, createdAt: now(), status, record }).slice(-MAX_LOGBOOK_OUTBOX);
    return true;
  };

  const abortExecutionRun = (request = {}) => {
    const active = state.activeRun;
    if (!active) return { ok: true, status: 'noop', outcome: 'aborted', activeRun: null, releasedRun: publicRun(state.lastRun) };
    if (active.executionAuthority !== EXECUTION_AUTHORITY_TRACKER) {
      return { ok: false, status: 'blocked', error: 'mission_execution_authority_web', activeRun: publicRun(active) };
    }
    const missionId = cleanString(request.missionId);
    const runId = cleanString(request.runId, 220);
    if (missionId !== active.missionId || runId !== active.runId) {
      return { ok: false, status: 'conflict', error: 'mission_run_conflict', activeRun: publicRun(active) };
    }
    if (!Object.hasOwn(request, 'expectedRevision')
        || !Number.isSafeInteger(Number(request.expectedRevision))
        || Number(request.expectedRevision) < 0) {
      return { ok: false, status: 'error', error: 'expected_revision_required', activeRun: publicRun(active) };
    }
    if (Number(request.expectedRevision) !== Number(active.revision)) {
      return { ok: false, status: 'conflict', error: 'mission_revision_conflict', activeRun: publicRun(active) };
    }
    const executionState = executionCore.normalizeState(active.executionState);
    if (!executionCore.deriveView(executionState).allowedActions.includes('abort_mission')) {
      return { ok: false, status: 'blocked', error: 'mission_intent_not_allowed_in_state', activeRun: publicRun(active) };
    }
    let resetBundle = null, resetProjection = null;
    if (request.resetToPlanned === true) {
      resetBundle = safeResumeBundle(plannedResetBundle(active));
      resetProjection = executionProjection(resetBundle);
      if (!resetProjection.ok || resetProjection.phase !== 'planned' || !supportsExecutionRecipe(resetProjection.recipe, resetBundle)) {
        return { ok: false, status: 'error', error: resetProjection.error || 'mission_reset_seed_invalid', activeRun: publicRun(active) };
      }
    }
    const previousState = jsonClone(state);
    queueLogbookRecord(active, 'aborted');
    dropProvisionalRecaps(active.missionId);
    active.active = false;
    active.state = 'aborted';
    active.phase = 'closed';
    active.revision += 1;
    active.updatedAt = now();
    active.lastCommandType = 'mission_execution_abort';
    active.lastReason = cleanString(request.reason, 240) || 'tracker-execution-aborted';
    state.lastRun = normalizeStoredRun(active);
    state.activeRun = null;
    if (resetBundle) {
      const candidateId = idFactory();
      state.activeRun = {
        ...jsonClone(active),
        runId: candidateId !== active.runId ? candidateId : `mission-reset-${crypto.randomBytes(12).toString('hex')}`,
        active: true, state: 'active', phase: 'planned', revision: 1,
        acquiredAt: now(), updatedAt: now(), lastSnapshotSequence: 0,
        lastCommandType: 'mission_execution_reset', lastReason: active.lastReason,
        stateHash: resetProjection.stateHash,
        executionRecipe: resetProjection.recipe,
        executionRevision: 0, executionAppliedEvents: 0,
        executionStateHash: resetProjection.stateHash,
        executionWebStateHash: null,
        executionState: resetProjection.state,
        executionPayloadRecovery: null, executionInterruption: null, executionInterruptionHistory: [],
        executionRuntimeContext: null, executionHandoff: null,
        resumeBundle: resetBundle, effects: []
      };
    }
    addEvent('execution_aborted', {
      missionId: active.missionId,
      runId: active.runId,
      clientId: cleanString(request.clientId, 220) || 'tracker-execution-runtime',
      commandId: request.commandId,
      reason: active.lastReason
    });
    if (!persist()) {
      state = previousState;
      return {
        ok: false,
        status: 'error',
        error: 'mission_execution_persist_failed',
        activeRun: publicRun(state.activeRun)
      };
    }
    return { ok: true, status: 'ok', outcome: 'aborted', resetToPlanned: Boolean(resetBundle), releasedRun: publicRun(state.lastRun), activeRun: publicRun(state.activeRun) };
  };

  const release = (request = {}) => {
    const match = activeMatches(request, { requireOwner: true });
    if (!match.ok) return { ok: false, status: 'conflict', error: match.error, activeRun: publicRun(state.activeRun) };
    const active = match.activeRun;
    let resumeBundle;
    try {
      resumeBundle = safeResumeBundle(request.resumeBundle);
    } catch (error) {
      return { ok: false, status: 'error', error: error.code || error.message, activeRun: publicRun(state.activeRun) };
    }
    if (resumeBundle) active.resumeBundle = resumeBundle;
    const outcome = cleanString(request.outcome || request.state, 60).toLowerCase() || 'aborted';
    active.active = false;
    active.state = outcome === 'completed' ? 'completed' : 'ended';
    active.phase = 'closed';
    active.revision += 1;
    active.updatedAt = now();
    active.lastCommandType = 'mission_authority_release';
    active.lastReason = cleanString(request.reason, 240) || outcome;
    state.lastRun = normalizeStoredRun(active);
    state.activeRun = null;
    addEvent('released', { missionId: active.missionId, runId: active.runId, clientId: active.ownerClientId, commandId: request.commandId, reason: outcome });
    persist();
    return { ok: true, status: 'ok', outcome, releasedRun: publicRun(state.lastRun), activeRun: null };
  };

  const releaseLegacy = (request = {}) => {
    const active = state.activeRun;
    const missionId = cleanString(request.missionId);
    if (!active) return { ok: true, status: 'noop', outcome: 'ended', activeRun: null };
    if (!missionId || missionId !== active.missionId) {
      return { ok: false, status: 'conflict', error: 'mission_authority_conflict', activeRun: publicRun(active) };
    }
    active.active = false;
    active.state = 'ended';
    active.phase = 'closed';
    active.revision += 1;
    active.updatedAt = now();
    active.lastCommandType = 'mission_lifecycle';
    active.lastReason = cleanString(request.reason, 240) || 'legacy-terminal-lifecycle';
    state.lastRun = normalizeStoredRun(active);
    state.activeRun = null;
    addEvent('released_legacy', { missionId, runId: active.runId, clientId: active.ownerClientId, commandId: request.commandId, reason: request.state });
    persist();
    return { ok: true, status: 'ok', outcome: cleanString(request.state, 60) || 'ended', releasedRun: publicRun(state.lastRun), activeRun: null };
  };

  const recordCommand = (command = {}) => {
    const active = state.activeRun;
    if (!active || cleanString(command.missionId) !== active.missionId) return publicRun(active);
    const type = commandType(command);
    const stateValue = cleanString(command.state, 60).toLowerCase();
    const phase = cleanString(command.missionPhase, 100).toLowerCase();
    if (stateValue && !TERMINAL_STATES.has(stateValue)) active.state = stateValue;
    if (phase) active.phase = phase;
    active.lastCommandType = type || active.lastCommandType;
    active.lastReason = cleanString(command.reason, 240) || active.lastReason;
    active.revision += 1;
    active.updatedAt = now();
    const commandId = cleanString(command.commandId, 220);
    if (commandId && /^mission_(scene|smoke)_/.test(type)) {
      const exists = active.effects.some(effect => effect.commandId === commandId);
      if (!exists) {
        active.effects.push({
          commandId,
          type,
          sceneId: cleanString(command.sceneId, 220) || null,
          status: 'requested',
          requestedAt: now(),
          completedAt: null,
          error: null,
          managerSessionId,
          ack: null
        });
        active.effects = active.effects.slice(-MAX_EFFECTS);
      } else {
        const existing = active.effects.find(effect => effect.commandId === commandId);
        if (existing && !existing.completedAt && existing.managerSessionId !== managerSessionId) {
          existing.status = 'requested';
          existing.requestedAt = now();
          existing.completedAt = null;
          existing.error = null;
          existing.managerSessionId = managerSessionId;
          existing.ack = null;
        }
      }
    }
    persist();
    return publicRun(active);
  };

  const recordEffectAck = (ack = {}) => {
    const active = state.activeRun;
    const commandId = cleanString(ack.commandId, 220);
    if (!active || !commandId) return false;
    const effect = active.effects.find(item => item.commandId === commandId);
    if (!effect) return false;
    const expectedAckType = effect.type === 'mission_scene_clear_all'
      ? 'mission_scene_clear_ack'
      : `${effect.type}_ack`;
    if (cleanString(ack.type, 140).toLowerCase() !== expectedAckType) return false;
    effect.status = cleanString(ack.status, 60) || 'ok';
    effect.error = cleanString(ack.error, 240) || null;
    effect.completedAt = now();
    effect.ack = effectAckSummary(ack);
    active.updatedAt = now();
    persist();
    return true;
  };

  const beginExecutionEffectDispatch = (command = {}) => {
    const active = state.activeRun;
    const commandId = cleanString(command.commandId, 220);
    const type = commandType(command);
    if (!active || !commandId) {
      return { ok: false, status: 'blocked', error: !active ? 'no_active_run' : 'mission_effect_command_id_required', sideEffect: false };
    }
    if (active.executionAuthority !== EXECUTION_AUTHORITY_TRACKER) {
      return { ok: false, status: 'blocked', error: 'mission_execution_authority_web', sideEffect: false };
    }
    if (cleanString(command.missionId) !== active.missionId || cleanString(command.runId, 220) !== active.runId) {
      return { ok: false, status: 'conflict', error: 'mission_run_conflict', sideEffect: false };
    }
    if (!/^mission_(scene|smoke)_/.test(type)) {
      return { ok: false, status: 'blocked', error: 'mission_effect_command_not_allowed', sideEffect: false };
    }
    const existing = active.effects.find(effect => effect.commandId === commandId) || null;
    if (existing?.completedAt) {
      return {
        ok: true,
        status: 'completed',
        duplicate: true,
        sideEffect: false,
        effect: publicEffect(existing),
        replayAck: effectAckSummary(existing.ack)
      };
    }
    if (existing && existing.managerSessionId !== managerSessionId) {
      return {
        ok: false,
        status: 'blocked',
        error: 'mission_effect_recovery_confirmation_required',
        recoveryRequired: true,
        sideEffect: false,
        effect: publicEffect(existing)
      };
    }
    if (existing) {
      return { ok: true, status: 'pending', duplicate: true, sideEffect: false, effect: publicEffect(existing) };
    }
    recordCommand(command);
    const recorded = active.effects.find(effect => effect.commandId === commandId) || null;
    return { ok: true, status: 'ok', sideEffect: false, effect: publicEffect(recorded) };
  };

  // Nur fuer den Worker: Die Freigabe wurde angelegt, der Aufruf an den
  // Simulator aber nachweislich nie zugestellt (Verbindung gewechselt, Prozess
  // weg). Dann darf die naechste Wiederholung wieder senden.
  const abandonExecutionEffectDispatch = (command = {}) => {
    const active = state.activeRun;
    const commandId = cleanString(command.commandId, 220);
    if (!active || !commandId) return { ok: false, status: 'noop' };
    const index = active.effects.findIndex(effect => effect.commandId === commandId);
    if (index < 0) return { ok: true, status: 'noop' };
    const effect = active.effects[index];
    if (effect.completedAt || effect.ack || effect.managerSessionId !== managerSessionId) {
      return { ok: false, status: 'blocked', error: 'mission_effect_dispatch_not_abandonable' };
    }
    active.effects.splice(index, 1);
    active.updatedAt = now();
    persist();
    log(`MISSION_EFFECT_DISPATCH_ABANDONED command=${commandId} reason=${cleanString(command.reason, 80) || 'not_delivered'}`);
    return { ok: true, status: 'ok' };
  };

  const getExecutionPayloadRecovery = (request = {}) => {
    const active = state.activeRun;
    if (!active?.missionId || !active?.runId) return null;
    const missionId = cleanString(request.missionId);
    const runId = cleanString(request.runId, 220);
    if ((missionId && missionId !== active.missionId) || (runId && runId !== active.runId)) return null;
    return jsonClone(normalizeExecutionPayloadRecovery(active.executionPayloadRecovery));
  };

  // A terminal run is retained locally so that the first payload write of a
  // replacement run can use its original baseline instead of treating a
  // stranded mission load as the new aircraft baseline.
  const getLastExecutionPayloadRecovery = (request = {}) => {
    const previous = state.lastRun;
    if (!previous?.missionId || !previous?.runId) return null;
    const missionId = cleanString(request.missionId);
    const runId = cleanString(request.runId, 220);
    if (missionId === previous.missionId && runId === previous.runId) return null;
    const recovery = normalizeExecutionPayloadRecovery(previous.executionPayloadRecovery);
    if (!recovery) return null;
    return {
      missionId: previous.missionId,
      runId: previous.runId,
      recovery: jsonClone(recovery)
    };
  };

  const recordExecutionPayloadRecovery = (request = {}) => {
    const match = activeMatches(request);
    if (!match.ok) return { ok: false, status: 'conflict', error: match.error, recovery: null };
    const active = match.activeRun;
    if (!cleanString(request.missionId) || !cleanString(request.runId, 220)) {
      return { ok: false, status: 'error', error: 'mission_payload_recovery_credentials_required', recovery: null };
    }
    if (active.executionAuthority !== EXECUTION_AUTHORITY_TRACKER) {
      return { ok: false, status: 'blocked', error: 'mission_execution_authority_web', recovery: null };
    }
    const action = cleanString(request.action, 60).toLowerCase();
    const current = normalizeExecutionPayloadRecovery(active.executionPayloadRecovery);
    const timestamp = now();
    let next = current;
    let changed = false;
    if (action === 'capture') {
      if (current) {
        return { ok: true, status: 'noop', recovery: jsonClone(current) };
      }
      const baseline = normalizePayloadRecoveryBaseline(request.baseline);
      if (!baseline) return { ok: false, status: 'error', error: 'mission_payload_baseline_required', recovery: null };
      next = normalizeExecutionPayloadRecovery({
        baseline,
        capturedAt: timestamp,
        writeAttempted: false,
        restoreAttempts: 0,
        detachedInheritedEquipmentIds: [],
        restored: false
      });
      changed = true;
    } else {
      if (!current) return { ok: false, status: 'error', error: 'mission_payload_baseline_missing', recovery: null };
      if (action === 'write_attempted') {
        if (!current.writeAttempted || current.restored) {
          next = { ...current, writeAttempted: true, writeAttemptedAt: timestamp, restored: false, restoredAt: null, lastError: null };
          changed = true;
        }
      } else if (action === 'restore_attempt') {
        next = {
          ...current,
          restoreAttempts: Math.min(100, current.restoreAttempts + 1),
          lastRestoreAttemptAt: timestamp,
          lastError: null
        };
        changed = true;
      } else if (action === 'restored') {
        if (!current.restored || current.lastError) {
          next = { ...current, restored: true, restoredAt: timestamp, lastError: null };
          changed = true;
        }
      } else if (action === 'restore_failed') {
        next = { ...current, restored: false, restoredAt: null, lastError: cleanString(request.error, 240) || 'mission_payload_restore_failed' };
        changed = true;
      } else if (action === 'detach_inherited') {
        const item = safeObject(request.item);
        const itemId = cleanString(item.id, 120);
        if (!itemId) return { ok: false, status: 'error', error: 'mission_payload_equipment_id_required', recovery: jsonClone(current) };
        if (current.detachedInheritedEquipmentIds.includes(itemId)) {
          return { ok: true, status: 'noop', recovery: jsonClone(current) };
        }
        const detached = payloadCore.detachInheritedEquipmentFromBaseline({
          ...item,
          id: itemId,
          persistentEquipment: true,
          persistentEquipmentInherited: true
        }, current.baseline);
        if (!detached?.baseline) {
          return { ok: false, status: 'error', error: 'mission_payload_equipment_baseline_adjust_failed', recovery: jsonClone(current) };
        }
        next = {
          ...current,
          baseline: detached.baseline,
          detachedInheritedEquipmentIds: current.detachedInheritedEquipmentIds.concat(itemId).slice(-80)
        };
        changed = true;
      } else {
        return { ok: false, status: 'error', error: 'mission_payload_recovery_action_invalid', recovery: jsonClone(current) };
      }
    }
    if (!changed) return { ok: true, status: 'noop', recovery: jsonClone(current) };
    const previousRecovery = active.executionPayloadRecovery;
    active.executionPayloadRecovery = normalizeExecutionPayloadRecovery(next);
    if (!persist()) {
      active.executionPayloadRecovery = previousRecovery;
      return {
        ok: false,
        status: 'error',
        error: 'mission_payload_recovery_persist_failed',
        recovery: jsonClone(normalizeExecutionPayloadRecovery(previousRecovery))
      };
    }
    log(`MISSION_PAYLOAD_RECOVERY action=${action} mission=${active.missionId} run=${active.runId}`);
    return { ok: true, status: 'ok', recovery: jsonClone(active.executionPayloadRecovery) };
  };

  const getExecutionInterruption = (request = {}) => {
    const active = state.activeRun;
    if (!active?.missionId || !active?.runId) return null;
    const missionId = cleanString(request.missionId);
    const runId = cleanString(request.runId, 220);
    if ((missionId && missionId !== active.missionId) || (runId && runId !== active.runId)) return null;
    return jsonClone(interruptionCore.normalize(active.executionInterruption));
  };

  // Private, persisted record beside the deterministic execution state. It never
  // changes the execution revision or state hash; the public control projection
  // carries it to App, EFB and toolbar.
  const updateExecutionInterruption = (request = {}) => {
    const match = activeMatches(request);
    if (!match.ok) return { ok: false, status: 'conflict', error: match.error, interruption: null };
    const active = match.activeRun;
    if (!cleanString(request.missionId) || !cleanString(request.runId, 220)) {
      return { ok: false, status: 'error', error: 'mission_interruption_credentials_required', interruption: null };
    }
    if (active.executionAuthority !== EXECUTION_AUTHORITY_TRACKER) {
      return { ok: false, status: 'blocked', error: 'mission_execution_authority_web', interruption: null };
    }
    const next = request.record === null ? null : interruptionCore.normalize(request.record);
    if (request.record !== null && !next) return { ok: false, status: 'error', error: 'mission_interruption_invalid', interruption: null };
    const previous = active.executionInterruption || null;
    const previousHistory = active.executionInterruptionHistory || [];
    if (executionCore.canonicalStringify(interruptionCore.normalize(previous)) === executionCore.canonicalStringify(next)
        && !request.historyEntry) {
      return { ok: true, status: 'noop', interruption: jsonClone(next) };
    }
    active.executionInterruption = next;
    if (request.historyEntry) {
      active.executionInterruptionHistory = interruptionCore.normalizeHistory([...previousHistory, request.historyEntry]);
    }
    if (!persist()) {
      active.executionInterruption = previous;
      active.executionInterruptionHistory = previousHistory;
      return { ok: false, status: 'error', error: 'mission_interruption_persist_failed', interruption: jsonClone(interruptionCore.normalize(previous)) };
    }
    log(`MISSION_INTERRUPTION status=${next?.status || 'cleared'} reason=${cleanString(request.reason, 80) || 'update'} mission=${active.missionId} run=${active.runId}`);
    return { ok: true, status: 'ok', interruption: jsonClone(next) };
  };

  // Last valid simulator position of the run, also before the mission start
  // (the execution runtime context only records flight telemetry after it).
  const recordExecutionLastPosition = (request = {}) => {
    const match = activeMatches(request);
    if (!match.ok) return { ok: false, status: 'conflict', error: match.error };
    const position = interruptionCore.normalizePosition(request.position);
    if (!position) return { ok: false, status: 'error', error: 'mission_position_invalid' };
    const active = match.activeRun;
    const previous = active.executionLastPosition || null;
    active.executionLastPosition = position;
    if (!persist()) {
      active.executionLastPosition = previous;
      return { ok: false, status: 'error', error: 'mission_position_persist_failed' };
    }
    return { ok: true, status: 'ok' };
  };
  const getExecutionLastPosition = (request = {}) => {
    const active = state.activeRun;
    if (!active?.missionId || !active?.runId) return null;
    if ((request.runId && cleanString(request.runId, 220) !== active.runId)) return null;
    return jsonClone(interruptionCore.normalizePosition(active.executionLastPosition));
  };

  const getExecutionRuntimeContext = (request = {}) => {
    const active = state.activeRun;
    if (!active?.missionId || !active?.runId) return null;
    const missionId = cleanString(request.missionId);
    const runId = cleanString(request.runId, 220);
    if ((missionId && missionId !== active.missionId) || (runId && runId !== active.runId)) return null;
    return jsonClone(normalizeExecutionRuntimeContext(active.executionRuntimeContext));
  };

  const recordExecutionRuntimeContext = (request = {}) => {
    const match = activeMatches(request);
    if (!match.ok) return { ok: false, status: 'conflict', error: match.error, context: null };
    const active = match.activeRun;
    if (!cleanString(request.missionId) || !cleanString(request.runId, 220)) {
      return { ok: false, status: 'error', error: 'mission_runtime_context_credentials_required', context: null };
    }
    if (active.executionAuthority !== EXECUTION_AUTHORITY_TRACKER) {
      return { ok: false, status: 'blocked', error: 'mission_execution_authority_web', context: null };
    }
    const normalized = normalizeExecutionRuntimeContext({
      ...safeObject(request.context),
      schema: EXECUTION_RUNTIME_CONTEXT_SCHEMA,
      version: 1,
      missionId: active.missionId,
      runId: active.runId,
      updatedAt: now()
    });
    if (!normalized) return { ok: false, status: 'error', error: 'mission_runtime_context_invalid', context: null };
    const previous = active.executionRuntimeContext;
    if (executionCore.canonicalStringify(previous) === executionCore.canonicalStringify(normalized)) {
      return { ok: true, status: 'noop', context: jsonClone(normalized) };
    }
    active.executionRuntimeContext = normalized;
    if (!persist()) {
      active.executionRuntimeContext = previous;
      return {
        ok: false,
        status: 'error',
        error: 'mission_runtime_context_persist_failed',
        context: jsonClone(normalizeExecutionRuntimeContext(previous))
      };
    }
    return { ok: true, status: 'ok', context: jsonClone(normalized) };
  };

  // Ausschliesslich fuer den lokal bestaetigten Desktop-Recoverypfad. Ein
  // aktiver Run muss vorher durch den normalen Abort inklusive Payload- und
  // Szenen-Cleanup beendet sein; dadurch kann dieser Schritt keine Simulator-
  // Effekte stillschweigend ueberspringen.
  const clearMissionRecoveryState = (request = {}) => {
    if (state.activeRun) {
      return {
        ok: false,
        status: 'blocked',
        error: 'mission_execution_abort_required',
        activeRun: publicRun(state.activeRun)
      };
    }
    const hadLastRun = Boolean(state.lastRun);
    const clearedEvents = Array.isArray(state.events) ? state.events.length : 0;
    if (!hadLastRun && !clearedEvents) {
      return { ok: true, status: 'noop', clearedLastRun: false, clearedEvents: 0, activeRun: null };
    }
    const previousState = jsonClone(state);
    state.lastRun = null;
    state.events = [];
    if (!persist()) {
      state = previousState;
      return { ok: false, status: 'error', error: 'mission_execution_recovery_clear_persist_failed', activeRun: null };
    }
    log(`MISSION_EXECUTION_RECOVERY_CLEARED command=${cleanString(request.commandId, 220) || 'desktop-hard-reset'} reason=${cleanString(request.reason, 240) || 'desktop-hard-reset'} lastRun=${hadLastRun ? 1 : 0} events=${clearedEvents}`);
    return {
      ok: true,
      status: 'ok',
      clearedLastRun: hadLastRun,
      clearedEvents,
      activeRun: null
    };
  };

  // Private publication reader: only the worker receives this callback. Normal
  // getters continue returning detached copies. Reducer/bundle/context sources
  // are immutable; mutable run headers and transport journals are rebuilt.
  const publicationParts = new WeakMap();
  const publicBodies = new WeakMap();
  const copyPublicationPart = value => {
    if (!value || typeof value !== 'object') return value;
    if (!publicationParts.has(value)) publicationParts.set(value, jsonClone(value));
    return publicationParts.get(value);
  };
  const publicationBundle = bundle => bundle ? Object.fromEntries(
    Object.entries(bundle).map(([key, value]) => [key, copyPublicationPart(value)])) : null;
  const publicationControl = run => {
    if (!run?.executionState) return null;
    let cached = publicBodies.get(run);
    const sources = [run.executionState, run.executionRuntimeContext, run.resumeBundle?.executionPoiRecipe, run.resumeBundle?.executionTrainingRecipe,
      run.executionAuthority, run.executionRecipe, run.missionId, run.runId, run.executionInterruption];
    if (!cached || sources.some((source, index) => source !== cached.sources[index])) {
      cached = { sources, body: publicExecutionSnapshot(run) };
      publicBodies.set(run, cached);
    }
    return { ...cached.body, authorityRevision: Math.max(1, Math.round(Number(run.revision) || 1)),
      executionRevision: Math.max(0, Math.round(Number(run.executionRevision) || 0)),
      executionStateHash: cleanString(run.executionStateHash, 180) || null, updatedAt: Number(run.updatedAt || 0) || null };
  };
  options.onPublicationReader?.(() => {
    const run = state.activeRun;
    rememberIntentRevision(run);
    const summary = publicRun(run);
    return {
      active: run ? { ...publicRun(run, { includeEffects: true }),
        resumeBundle: publicationBundle(run.resumeBundle), navigationRoute: copyPublicationPart(run.navigationRoute || null) } : null,
      public: { schema: STATE_SCHEMA, version: STATE_VERSION, activeRun: summary,
        execution: publicationControl(run), lastRun: publicRun(state.lastRun), lastExecution: publicationControl(state.lastRun),
        debrief: debriefProjection(),
        updatedAt: Number(run?.updatedAt || state.lastRun?.updatedAt || 0) || null },
      execution: buildExecutionSnapshot(copyPublicationPart),
      context: run ? { latestTelemetry: copyPublicationPart(run.executionRuntimeContext?.latestTelemetry) } : null,
      supportsPoi: supportsExecutionRecipe('poi', run?.resumeBundle)
    };
  });

  load();

  return {
    acquire,
    applyExecutionEvent,
    commitExecutionAuthority,
    takeover,
    validate,
    updateSnapshot,
    editNavigationRoute,
    updateExecutionBoardingLayout,
    prepareExecutionAuthority,
    requestSnapshot,
    rollbackExecutionAuthority,
    release,
    releaseLegacy,
    beginExecutionEffectDispatch,
    abandonExecutionEffectDispatch,
    recordCommand,
    recordEffectAck,
    getExecutionPayloadRecovery,
    getLastExecutionPayloadRecovery,
    getExecutionInterruption,
    updateExecutionInterruption,
    recordExecutionLastPosition,
    getExecutionLastPosition,
    recordExecutionPayloadRecovery,
    getExecutionRuntimeContext,
    recordExecutionRuntimeContext,
    clearMissionRecoveryState,
    getExecutionSnapshot,
    supportsExecutionRecipe(recipe) { return supportsExecutionRecipe(recipe, state.activeRun?.resumeBundle); },
    getExecutionTrainingRecipe() { return jsonClone(state.activeRun?.resumeBundle?.executionTrainingRecipe || null); },
    getExecutionPoiRecipe() { return jsonClone(state.activeRun?.resumeBundle?.executionPoiRecipe || null); },
    canRebaseIntentRevision,
    abortExecutionRun,
    finalizeExecutionRun,
    closeExecutionDebrief,
    getPublicationVersion: () => publicationVersion,
    getPersistenceMetrics: () => checkpoint ? checkpoint.metrics() : ({ ...persistenceMetrics, mode: 'synchronous' }),
    flushPersistence: () => checkpoint ? checkpoint.flush() : Promise.resolve(true),
    stopPersistence: () => checkpoint?.stop(),
    getPublicSnapshot(options = {}) {
      rememberIntentRevision(state.activeRun);
      return {
        schema: STATE_SCHEMA,
        version: STATE_VERSION,
        activeRun: publicRun(state.activeRun, { includeBundle: options.includeBundle === true }),
        execution: publicExecutionSnapshot(state.activeRun),
        lastRun: publicRun(state.lastRun, { includeBundle: options.includeBundle === true }),
        lastExecution: publicExecutionSnapshot(state.lastRun),
        debrief: debriefProjection(),
        updatedAt: Number(state.activeRun?.updatedAt || state.lastRun?.updatedAt || 0) || null
      };
    },
    getLogbookOutbox() { return jsonClone(state.logbookOutbox || []); },
    acknowledgeLogbookOutbox(id) {
      const previous = state.logbookOutbox || [];
      state.logbookOutbox = previous.filter(entry => entry.id !== id);
      if (state.logbookOutbox.length === previous.length) return true;
      if (persist()) return true;
      state.logbookOutbox = previous; return false;
    },
    getFollowupOutbox(pilotId) { return jsonClone(state.followupOutbox.filter(entry => entry.pilotId === pilotId)); },
    acknowledgeFollowupOutbox(id, pilotId) {
      const previous = state.followupOutbox;
      state.followupOutbox = previous.filter(entry => entry.id !== id || entry.pilotId !== pilotId);
      if (state.followupOutbox.length === previous.length) return true;
      if (persist()) return true;
      state.followupOutbox = previous; return false;
    },
    // Queues a provisional job: on touchdown near the target (with the prewarmed farewell, if ready),
    // otherwise by the writer's poll once the plane stands at the target.
    prepareFollowupRecap(pilotId, hint = {}) {
      const active = state.activeRun;
      if (options.followupRecapEnabled !== true || !pilotId || !active || active.executionAuthority !== EXECUTION_AUTHORITY_TRACKER) return false;
      const fresh = state.followupRecapQueue.filter(item => now() - Number(item.createdAt || 0) < FOLLOWUP_RECAP_MAX_AGE_MS);
      // Polled every few seconds: skip snapshot and mission clone for other missions and queued jobs.
      const candidateId = followupCore.recapCandidateId(active);
      if (!candidateId || fresh.some(item => item.id === candidateId)) return false;
      let req = null;
      try { req = followupCore.previewRecapRequest(active, publicExecutionSnapshot(active), now(), {
        touchdown: safeObject(hint).touchdown === true, farewellText: cleanString(safeObject(hint).farewellText, 600) }); } catch (_) { return false; }
      if (!req || fresh.some(item => item.id === req.id)) return false;
      const previous = state.followupRecapQueue;
      state.followupRecapQueue = [...fresh, { id: req.id, pilotId, createdAt: now(), attempts: 0, nextAt: 0, request: req, provisional: true }].slice(-MAX_FOLLOWUP_RECAPS);
      if (persist()) return true;
      state.followupRecapQueue = previous; return false;
    },
    nextFollowupRecap(pilotId) {
      const at = now();
      const item = state.followupRecapQueue.find(entry => entry.pilotId === pilotId && !entry.draft && entry.gaveUp !== true
        && Number(entry.nextAt || 0) <= at);
      return item ? jsonClone(item) : null;
    },
    completeFollowupRecap(id, pilotId, experience) {
      const item = state.followupRecapQueue.find(entry => entry.id === id && entry.pilotId === pilotId && !entry.draft && entry.gaveUp !== true);
      if (!item) return false;
      const previous = { queue: state.followupRecapQueue, outbox: state.followupOutbox };
      if (item.provisional) {
        // Offer not created yet (still deboarding): keep the draft until finalizeExecutionRun.
        state.followupRecapQueue = previous.queue.map(entry => entry === item ? { ...entry, draft: experience, draftAt: now() } : entry);
        if (persist()) return true;
        state.followupRecapQueue = previous.queue; return false;
      }
      if (previous.outbox.length >= 64) return false;
      const c = item.request.charterContinuation;
      state.followupRecapQueue = previous.queue.filter(entry => entry !== item);
      // Same request id: the cloud merge keeps the stored stay on the pending offer.
      state.followupOutbox = [...previous.outbox.filter(entry => entry.id !== `recap:${id}`), { id: `recap:${id}`, pilotId, createdAt: now(),
        requests: [{ ...item.request, charterContinuation: { ...c, experience, experienceCreatedAt: now() } }] }];
      if (persist()) return true;
      state.followupRecapQueue = previous.queue; state.followupOutbox = previous.outbox; return false;
    },
    failFollowupRecap(id, pilotId, error = '') {
      const previous = state.followupRecapQueue;
      const item = previous.find(entry => entry.id === id && entry.pilotId === pilotId);
      if (!item) return false;
      const attempts = Number(item.attempts || 0) + 1;
      const expired = Number(item.request?.expiresAt || 0) > 0 && now() > Number(item.request.expiresAt);
      // A provisional job that gave up stays as a marker until close, so the deboarding poll does not
      // queue it again; the offer then goes out without a stay and the App writes it once.
      state.followupRecapQueue = attempts >= MAX_FOLLOWUP_RECAP_ATTEMPTS || expired
        ? (item.provisional === true && !expired
          ? previous.map(entry => entry === item ? { ...entry, attempts, gaveUp: true, nextAt: 0, lastError: cleanString(error, 120) } : entry)
          : previous.filter(entry => entry !== item))
        : previous.map(entry => entry === item ? { ...entry, attempts, nextAt: now() + 60000 * 2 ** attempts, lastError: cleanString(error, 120) } : entry);
      if (persist()) return true;
      state.followupRecapQueue = previous; return false;
    },
    getExecutionComfortContext() {
      return executionComfortContext(state.activeRun);
    },
    getExecutionPaxQueryContext() { return jsonClone(executionPaxQueryContext(state.activeRun)); },
    // Intercom: Schreibhilfe fuer die Spracherkennung (mission-pax-speech-core.transcriptionHints).
    getExecutionPaxSpeechContext() {
      const bundle = safeObject(state.activeRun?.resumeBundle);
      const effects = safeObject(bundle.executionEffectPlan?.effects);
      const voice = bundle.executionPoiRecipe?.voiceContext || effects['voice.approach']?.context || effects['voice.farewell']?.context || {};
      const pax = safeObject(voice.passenger);
      const facts = Array.isArray(pax.knowledgeContext?.facts) ? pax.knowledgeContext.facts.slice(0, 3).map(fact => ({ name: fact?.name })) : [];
      return jsonClone({ voice: { dest: voice.dest || null, departure: voice.departure ? { icao: voice.departure.icao } : null,
        cargo: voice.cargo ? { cargoText: voice.cargo.cargoText } : null,
        passenger: { name: pax.name, start: pax.start, dest: pax.dest, targetName: pax.targetName,
          privateOuting: { cargoVisual: { sourceLabel: pax.privateOuting?.cargoVisual?.sourceLabel } }, knowledgeContext: { facts } } } });
    },
    getExecutionMissionEndpoints() {
      const missionState = safeObject(state.activeRun?.resumeBundle?.missionState);
      const mission = safeObject(missionState.currentMissionData || missionState);
      return { start: cleanString(mission.start, 180), dest: cleanString(mission.dest, 180) };
    },
    getExecutionEffectPlan() {
      return jsonClone(state.activeRun?.resumeBundle?.executionEffectPlan || null);
    },
    getActiveRun(options = {}) {
      return publicRun(state.activeRun, {
        includeBundle: options.includeBundle === true,
        includeEffects: options.includeEffects === true
      });
    },
    // In-process callers get the same detached copy; the worker mirror
    // (tracker-mission-process.js) serves a cached read-only view instead.
    getActiveRunView(options = {}) {
      return publicRun(state.activeRun, {
        includeBundle: options.includeBundle === true,
        includeEffects: options.includeEffects === true
      });
    },
    isAuthorityCommand(command = {}) {
      return AUTHORITY_COMMANDS.has(commandType(command));
    }
  };
}

module.exports = {
  EXECUTION_AUTHORITY_TRACKER,
  EXECUTION_AUTHORITY_WEB,
  EXECUTION_PAYLOAD_RECOVERY_SCHEMA,
  EXECUTION_RUNTIME_CONTEXT_SCHEMA,
  STATE_SCHEMA,
  STATE_VERSION,
  createMissionAuthorityManager,
  executionComfortContext,
  isMissionCommand,
  resumeBundleBytes
};
