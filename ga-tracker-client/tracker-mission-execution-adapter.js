const bushPickupVoiceCore = require('../mission-bush-pickup-voice-core.js');
const bushTaskCore = require('../mission-bush-task-core.js');
const paxQueryCore = require('../mission-pax-query-core.js');
const paxDataPoolsCore = require('../mission-pax-data-pools-core.js');
const paxIntentCore = require('../mission-pax-intent-core.js');
const groundSpotCore = require('./tracker-ground-spot.js');
const mapSnapshotCore = require('./tracker-efb-map-snapshot-core.js');
const mapGeometry = require('../map-navigation-geometry.js');
const { createPaxNotesStore } = require('./tracker-pax-notes-store.js');
const paxLookups = require('./tracker-pax-lookups.js');
const missionViewCore = require('./tracker-efb-mission-view-core.js');
const nauseaCore = require('./tracker-pax-nausea-core.js');
const paxLandscapeCore = require('../mission-pax-landscape-core.js');
const { createPaxGuard } = require('./tracker-pax-guard-core.js');
const { createPaxTrafficSpotter } = require('./tracker-pax-traffic-spotter-core.js');
const { prepareAction: preparePoiAction } = require('./tracker-mission-poi-voice.js');
'use strict';

const aptTraining = require('./tracker-mission-apt-training.js');

const comfortCore = require('../mission-comfort-core.js');
const precipitationCore = require('../mission-precipitation-core.js');

const executionCore = require('../mission-execution-core.js');
const locationCore = require('../mission-location-core.js');
const manifestCore = require('../mission-manifest-core.js');
const complianceCore = require('../mission-compliance-domain-core.js');
const farewellVoiceCore = require('../mission-farewell-voice-core.js');
const boardingVoiceCore = require('../mission-boarding-voice-core.js');
const flightRecorderCore = require('../mission-flight-recorder-core.js');
const distressVoiceCore = require('./tracker-mission-distress-voice-core.js');
const landingVoiceCore = require('./tracker-mission-landing-voice-core.js');
const poiLifecycleCore = require('../mission-poi-lifecycle-core.js');
const poiRuntime = require('./tracker-mission-poi-runtime.js');
const sarSearchCore=require('../mission-sar-search-core.js');
const fireWatchCore = require('../mission-fire-watch-core.js');
const { createPaxTasksRuntime } = require('./tracker-pax-tasks-runtime.js');
const paxTaskPrompts = require('../mission-pax-task-prompts.js');
const { createPaxTasksStore } = require('./tracker-pax-tasks-store.js');
const TRAINING_INTENTS = ['training_ready', 'training_abort', 'training_extra', 'training_repeat_exercise', 'training_repeat_instruction', 'training_end'];

const AIRBORNE_EVIDENCE_MS = 2000;
const GROUND_STILL_EVIDENCE_MS = 0;
const GROUND_STILL_MAX_GS_KTS = 2;
// App parity: mission-cargo-core.js uses 200 m for reloading an item at the
// place where it was unloaded.
const RELOAD_MAX_DISTANCE_M = 200;
const RUNTIME_CONTEXT_PERSIST_INTERVAL_MS = 5000;
const COMPLIANCE_REQUESTED_ITEM_IDS = new Set(['bordbuch', 'fire-extinguisher', 'first-aid']);
const SYSTEM_EVENT_TYPES = new Set([
  'BUSH_VOICE_REQUESTED', 'BUSH_PICKUP_SCENE_REQUESTED', 'BUSH_TASK_OBSERVED', 'FIRE_SCENE_RECOVERY_REQUESTED',
  'POI_TASK_OBSERVED', 'APT_TRAINING_OBSERVED', 'APT_FLIGHT_VOICE_REQUESTED', 'APT_APPROACH_VOICE_REQUESTED',
  'BOARDING_STARTED',
  'BOARDING_SCENE_CONFIRMED',
  'BOARDING_CONFIRMED',
  'LOAD_CONFIRMED',
  'PAX_DEBOARDING_CONFIRMED',
  'FAREWELL_STARTED',
  'FAREWELL_COMPLETED',
  'COMPLIANCE_INSPECTORS_WAITING',
  'COMPLIANCE_REQUEST_COMPLETED',
  'COMPLIANCE_RESULT_COMPLETED',
  'COMPLIANCE_RELEASED',
  'MISSION_CLOSED'
]);
const INTENT_EVENT_TYPES = Object.freeze({
  open_cargo_window: 'CARGO_WINDOW_OPENED',
  close_cargo_window: 'CARGO_WINDOW_CLOSED',
  prepare_mission: 'PREPARE_REQUESTED',
  start_boarding: 'BOARDING_STARTED',
  confirm_load: 'LOAD_CONFIRMATION_REQUESTED',
  start_mission: 'MISSION_STARTED',
  confirm_pickup: 'PICKUP_CONFIRMED',
  confirm_unload: 'UNLOAD_CONFIRMED',
  request_close: 'CLOSE_REQUESTED'
});
const DEFERRED_INTENTS = new Set([
  'abort_mission'
]);

function cleanString(value, maxLength = 180) {
  return String(value || '').trim().slice(0, maxLength);
}

function safeObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function finite(value, fallback = null) {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function formatLogTime(timestamp) {
  return new Date(Number(timestamp) || Date.now()).toLocaleString('de-DE', {
    day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit'
  });
}

function seededInt(min, max, seed = '') {
  let hash = 2166136261;
  for (const character of String(seed)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return min + ((hash >>> 0) % (max - min + 1));
}

function replacementExpiryDate(seed, issuedAt) {
  const date = new Date(Number(issuedAt) || Date.now());
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + seededInt(21, 42, seed));
  return date.toISOString().slice(0, 10);
}

// Trainingsübung, die gerade geflogen wird: Der Fluglehrer hat sie angesagt, ihr Manöver überrascht ihn nicht.
function runningExercise(snapshot, poiRecipe, aptRecipe) {
  const state = (snapshot.state.poiTask?.trainingState || snapshot.state.trainingTask?.state)?.checkpoint?.procedureState?.activeState;
  if (!state?.active) return null;
  return (poiRecipe?.trainingRecipe || aptRecipe?.()?.trainingRecipe)?.exercises?.[state.activeIndex] || null;
}

function errorResult(error, details = {}) {
  return { ok: false, status: 'blocked', error, sideEffect: false, ...details };
}

function noopResult(authorityManager, snapshot, details = {}) {
  return {
    ok: true,
    status: 'noop',
    sideEffect: false,
    executionAuthority: 'tracker',
    activeRun: authorityManager.getActiveRun(),
    view: snapshot.view,
    ...details
  };
}

function createTrackerMissionExecutionAdapter(options = {}) {
  const authorityManager = options.authorityManager;
  if (!authorityManager || typeof authorityManager.getExecutionSnapshot !== 'function'
      || typeof authorityManager.applyExecutionEvent !== 'function') {
    throw new TypeError('mission_execution_authority_manager_required');
  }
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const random = typeof options.random === 'function' ? options.random : () => Math.random();
  const flightLog = options.flightLog && typeof options.flightLog === 'object' ? options.flightLog : null;
  // Umbauplan §26 (M1): v2 = freie Fragen beantwortet der Antwortzug im Hauptprozess.
  const missionIntercomV2 = options.missionIntercom === 'v2';
  // E3b: Kartenabfrage fuer Landschaftsfragen (Tests ersetzen sie). Seit v688 aus dem Umgebungsspeicher
  // (OpenFreeMap-Kacheln, tracker-surroundings.js); Overpass nur noch ohne Speicher.
  const surroundings = options.surroundings && typeof options.surroundings.lookup === 'function' ? options.surroundings : null;
  // Notizen des Pax (Aktion remember, v698): lokale Datei je Missionslauf, nie im Log.
  const paxNotes = options.paxNotes && typeof options.paxNotes.list === 'function' ? options.paxNotes
    : createPaxNotesStore({ directory: options.paxNotesDirectory });
  // Aufgebaute Szenenobjekte mit Weltposition beim Aufbau (tracker.js), fuer die Abholpunkt-Diagnose.
  const getSceneObjects = typeof options.getSceneObjects === 'function' ? options.getSceneObjects : () => [];
  // Routenlage fuer den Pax (v699): dieselbe Route und Wegpunktwahl wie das EFB. Die Wegpunkte werden nur bei
  // neuem Lauf oder geaenderter Route (navigationRevision) neu gelesen; die Wegpunktfolge laeuft stetig mit.
  const ROUTE_INTERVAL_MS = 2000;
  const paxRouteFacts = () => (observations.paxRoute && !observations.paxRoute.unavailable
    && observations.paxRoute.runId === authorityManager.getExecutionSnapshot?.()?.runId ? observations.paxRoute : null);
  const routeState = { key: '', at: 0, plan: null, nav: {}, logKey: '' };
  function observeRoute(snapshot, telemetry, observedAt) {
    if (observedAt - routeState.at < ROUTE_INTERVAL_MS && observations.paxRoute?.runId === snapshot.runId) return;
    routeState.at = observedAt;
    const run = authorityManager.getActiveRun?.();
    if (!run || run.runId !== snapshot.runId) { observations.paxRoute = null; return; }
    const key = `${run.runId}|${Number(run.navigationRevision) || 0}`;
    if (key !== routeState.key) {
      routeState.key = key; routeState.nav = {}; routeState.logKey = '';
      let plan = null;
      try { plan = mapSnapshotCore.projectTrackerRouteWaypoints(authorityManager.getActiveRun({ includeBundle: true })); } catch (_) {}
      routeState.plan = plan;
      log(`PAX_ROUTE points=${plan?.waypoints.length || 0} totalNm=${plan ? Math.round(plan.legs.at(-1)?.endDistanceNm || 0) : 0} tas=${plan?.tasKts ?? '-'} nav=${Number(run.navigationRevision) || 0}`);
    }
    const plan = routeState.plan;
    const nav = plan ? mapGeometry.buildNavigation({ lat: telemetry.lat, lon: telemetry.lon, capturedAt: observedAt }, plan.waypoints, plan.legs, routeState.nav) : null;
    if (!nav) { observations.paxRoute = plan ? { runId: snapshot.runId, unavailable: true } : null; return; }
    const index = nav.selectedWaypointIndex;
    const next = plan.waypoints[index] || {};
    const after = plan.waypoints[index + 1] || null;
    // Frequenz am naechsten Wegpunkt aus der Funk-Lage des Trackers (gleiche Route, Abgleich ueber die Lage).
    const radioWaypoints = Array.isArray(observations.paxRadioList?.waypoints) ? observations.paxRadioList.waypoints : [];
    const nextRadio = radioWaypoints.find(wp => Math.abs(wp.lat - Number(next.lat)) < 0.002 && Math.abs(wp.lon - Number(next.lon)) < 0.002);
    observations.paxRoute = { runId: snapshot.runId, nextName: next.name || '', nextIndex: index, lastIndex: plan.waypoints.length - 1,
      nextFreq: nextRadio?.frequency || null,
      nextNm: nav.distanceToNextNm, afterName: after?.name || '', remainingNm: nav.remainingDistanceNm,
      crossTrackNm: Math.abs(Number(nav.crossTrackNm) || 0), totalNm: plan.legs.at(-1)?.endDistanceNm || 0,
      tasKts: Number(plan.tasKts) > 0 ? Number(plan.tasKts) : null, at: observedAt };
    const logKey = `${index}|${Math.abs(Number(nav.crossTrackNm) || 0) > paxIntentCore.ROUTE_OFF_NM ? 'off' : 'on'}`;
    if (logKey !== routeState.logKey) {
      routeState.logKey = logKey;
      log(`PAX_ROUTE next=${index}/${plan.waypoints.length - 1} nm=${Math.round(nav.distanceToNextNm * 10) / 10} rest=${Math.round(nav.remainingDistanceNm)} xte=${Math.round(Math.abs(Number(nav.crossTrackNm) || 0) * 10) / 10}`);
    }
  }
  const GROUND_SPOT_INTERVAL_MS = 2000;
  const groundSpotState = { at: 0, key: '', pickupKey: '' };
  // Platz-Orientierung Stufe 1 (nur Log, docs/Pax Persona Roadmap.md): Struktur unter dem Flugzeug und Lage
  // des Abholpunkts. Schreibt nur bei Aenderung; keine Koordinaten, keine Personennamen.
  function observeGroundSpot(telemetry, observedAt) {
    if (!surroundings || typeof surroundings.groundFeatures !== 'function') return;
    if (telemetry.onGround !== true) { groundSpotState.key = ''; groundSpotState.pickupKey = ''; return; }
    if (observedAt - groundSpotState.at < GROUND_SPOT_INTERVAL_MS) return;
    groundSpotState.at = observedAt;
    const ground = surroundings.groundFeatures(telemetry);
    const spot = groundSpotCore.classify(ground.features, telemetry);
    if (!spot) return;
    const gs = telemetry.gsKts == null ? null : Math.round(telemetry.gsKts);
    const moving = gs != null && gs >= 3 ? 'roll' : 'stand';
    const key = `${ground.status}|${spot.kind}|${spot.ref}|${moving}|${telemetry.onRunway}`;
    if (key !== groundSpotState.key) {
      groundSpotState.key = key;
      log(`GROUND_SPOT kind=${spot.kind} ref=${spot.ref || '-'} dist=${spot.distM ?? '-'} rwy=${spot.runwayM ?? '-'} tw=${spot.taxiwayM ?? '-'}`
        + ` apron=${spot.apron ? 1 : 0} simRunway=${telemetry.onRunway === true ? 1 : telemetry.onRunway === false ? 0 : '-'}`
        + ` gs=${gs ?? '-'} tiles=${ground.status} features=${spot.features}`);
    }
    let points = [];
    try { points = groundSpotCore.pickupPoints({ plan: executionEffectPlan(), sceneObjects: getSceneObjects() }); } catch (_) {}
    const parts = points.slice(0, 3).map(point => {
      const rel = groundSpotCore.relative(telemetry, telemetry.hdg, point);
      if (!rel) return '';
      const at = groundSpotCore.classify(ground.features, point);
      return `${point.src}:${point.kind} dist=${rel.distM} clock=${rel.clock ?? '-'} side=${rel.side || '-'} at=${at ? at.kind : '-'}`;
    }).filter(Boolean);
    // Neue Zeile bei anderer Quelle/Struktur, anderer Uhrzeit oder spuerbarer Entfernungsaenderung
    // (unter 1 km je 100 m, darueber je 500 m), damit langes Rollen das Log nicht flutet.
    const pickupKey = parts.map(text => text.replace(/dist=(\d+)/, (m, d) => `dist=${d < 1000 ? Math.round(d / 100) : `k${Math.round(d / 500)}`}`)).join('|');
    if (pickupKey !== groundSpotState.pickupKey) {
      groundSpotState.pickupKey = pickupKey;
      if (parts.length) log(`GROUND_PICKUP ${parts.join(' ; ')}`);
    }
  }
  const landscapeLookup = typeof options.landscapeLookup === 'function' ? options.landscapeLookup
    : surroundings ? (position, request) => surroundings.lookup(position, request) : paxLandscapeCore.lookup;
  // E6: lokaler Vorfilter + Schweigen nach wiederholten Beleidigungen (nur Speicher, kein Wortlaut im Log).
  const paxGuard = createPaxGuard({ now: () => now() });
  // Pax-Ausguck: der Pax meldet von sich aus Verkehr in seinem Sichtfeld (User 05.12.2026).
  const trafficSpotter = createPaxTrafficSpotter({ random: () => random() });
  const log = typeof options.log === 'function' ? options.log : () => {};
  const observations = {
    runKey: null,
    parkedBeforeSuspend: false,
    bushTelemetry: null,
    airborneCandidateAt: null,
    groundStillCandidateAt: null,
    lastPosition: null,
    farewellVoiceRecipe: null,
    flightRecorder: flightRecorderCore.createState(),
    arrivalFlightRecord: null,
    arrivalWeather: null,
    missionFlightRecord: null,
    lastFinalizedSegmentStartTs: null,
    segmentDepartureLabel: null,
    recorderLowSpeedSince: null,
    latestTelemetry: null,
    latestDestination: null,
    flightVoiceState: {},
    comfort: null,
    cargoObjectRevision: 0,
    lastGpsTick: null,
    smoothedVsFpm: 0,
    runtimeContextPersistedAt: 0
  };

  const current = () => authorityManager.getExecutionSnapshot();
  const executionEffectPlan = () => typeof authorityManager.getExecutionEffectPlan === 'function'
    ? authorityManager.getExecutionEffectPlan()
    : authorityManager.getActiveRun?.({ includeBundle: true })?.resumeBundle?.executionEffectPlan;


  const farewellAuthorityContext = () => {
    const plan = safeObject(executionEffectPlan());
    const entry = safeObject(safeObject(plan.effects)['voice.farewell']);
    const context = current()?.recipe === 'poi' && entry.poiContextRef
      ? authorityManager.getExecutionPoiRecipe?.()?.voiceContext
      : farewellVoiceCore.normalizeContext(entry.context);
    if (context && plan.bushPickup?.voiceContext) {
      const hint = bushPickupVoiceCore.continuityHint(plan.bushPickup.voiceContext,current()?.state?.voice?.bushMemory,'farewell');
      if (context.mode === 'cargo') context.cargo.narrativeHint = hint;
      else context.professionalLandingHint = [context.professionalLandingHint,hint].filter(Boolean).join('\n');
    }
    if (context && current()?.state?.effects.some(effect => effect.type === 'voice.approach' && effect.payload?.weatherMismatchUsed)) {
      context.weatherMismatchAlreadyUsed = true;
    }
    return context;
  };

  const missionFlightLabels = () => {
    const flight = safeObject(farewellAuthorityContext()?.flight);
    let mission = {};
    if (!flight.depLabel || !flight.arrLabel) {
      if (typeof authorityManager.getExecutionMissionEndpoints === 'function') {
        mission = authorityManager.getExecutionMissionEndpoints();
      } else {
        const missionState = safeObject(authorityManager.getActiveRun?.({ includeBundle: true })?.resumeBundle?.missionState);
        mission = safeObject(missionState.currentMissionData || missionState);
      }
    }
    return {
      depLabel: cleanString(flight.depLabel || mission.start, 180) || 'START',
      arrLabel: cleanString(flight.arrLabel || mission.dest, 180) || 'LANDUNG'
    };
  };

  const boardBookEndpointLabel = field => {
    const labels = missionFlightLabels();
    return field === 'landing' ? labels.arrLabel : labels.depLabel;
  };

  const segmentLabels = destination => {
    const flight = missionFlightLabels();
    return {
      depLabel: cleanString(observations.segmentDepartureLabel || flight.depLabel, 180) || 'START',
      arrLabel: destination?.atDestination === true
        ? (cleanString(flight.arrLabel, 180) || 'LANDUNG')
        : 'ZWISCHENLANDUNG'
    };
  };

  const buildSegmentRecord = (state, observedAt, destination = observations.latestDestination) => {
    const recorder = flightRecorderCore.createState(state);
    const labels = segmentLabels(destination);
    const record = flightRecorderCore.buildRecord(recorder, {
      now: observedAt,
      depLabel: labels.depLabel,
      arrLabel: labels.arrLabel
    });
    if (!record) return null;
    return {
      ...record,
      startTs: recorder.startTs || null,
      endTs: observedAt || null,
      createdAt: observedAt || null,
      segmentCount: 1
    };
  };

  const finalizeSegment = (snapshot, record, reason = 'stable-landing') => {
    if (!record?.startTs || Number(record.startTs) === Number(observations.lastFinalizedSegmentStartTs || 0)) return null;
    observations.missionFlightRecord = flightRecorderCore.mergeRecords([
      observations.missionFlightRecord,
      record
    ].filter(Boolean));
    if (observations.latestTelemetry?.onGround===true && observations.latestDestination?.atDestination===true && snapshot.state.poiTask?.fireState) {
      record.fireWatchSummary=fireWatchCore.completionSummary(snapshot.state.poiTask.fireState.scenario);
      observations.missionFlightRecord.fireWatchSummary=record.fireWatchSummary;
    }
    if(observations.latestTelemetry?.onGround===true&&observations.latestDestination?.atDestination===true&&snapshot.state.poiTask?.sarSearchState){record.sarSearchSummary=sarSearchCore.summary(snapshot.state.poiTask.sarSearchState);observations.missionFlightRecord.sarSearchSummary=record.sarSearchSummary;}
    observations.lastFinalizedSegmentStartTs = Number(record.startTs);
    observations.segmentDepartureLabel = cleanString(record.arrLabel, 180) || observations.segmentDepartureLabel;
    try {
      flightLog?.recordSegment?.({
        missionId: snapshot.missionId,
        runId: snapshot.runId,
        reason,
        record,
        missionRecord: observations.missionFlightRecord
      });
    } catch (_) {}
    return record;
  };

  const missionRecord = (snapshot = current(), observedAt = null) => {
    if (!snapshot) return observations.missionFlightRecord;
    const at = Math.max(0, Math.round(Number(observedAt || observations.latestTelemetry?.observedAt || now()) || 0));
    const currentSegment = Number(observations.flightRecorder?.startTs || 0) !== Number(observations.lastFinalizedSegmentStartTs || 0)
      ? buildSegmentRecord(observations.flightRecorder, at)
      : null;
    return flightRecorderCore.mergeRecords([
      observations.missionFlightRecord,
      currentSegment
    ].filter(Boolean));
  };

  // Uebelkeit fuers Intercom: Zustand in Worten (nur auf Nachfrage), Stufe (kuerzere Antworten) und die
  // einmalige Andeutung nach einem Stufenwechsel; takeNod verbraucht sie (getaktet im Code, Probe 09.12.2026).
  const nauseaFacts = (takeNod = false) => {
    const state = observations.comfort?.nausea || null;
    if (!state) return {};
    const at = now();
    const nod = takeNod ? nauseaCore.pendingNod(state, at) : null;
    if (nod) { observations.comfort.nausea = nauseaCore.markNodUsed(state); log(`PAX_NAUSEA nod=${nod.direction} stage=${nod.stage || 'ok'}`); }
    return { nauseaFeeling: nauseaCore.feelingText(state, at), nauseaStage: nauseaCore.voiceStage(state), nauseaNod: nauseaCore.nodLine(nod) };
  };

  const persistRuntimeContext = (snapshot, force = false) => {
    if (typeof authorityManager.recordExecutionRuntimeContext !== 'function') return { ok: true, status: 'unavailable' };
    const observedAt = Math.max(0, Math.round(Number(observations.latestTelemetry?.observedAt || now()) || 0));
    if (!force && observations.runtimeContextPersistedAt > 0
        && observedAt - observations.runtimeContextPersistedAt < RUNTIME_CONTEXT_PERSIST_INTERVAL_MS) {
      return { ok: true, status: 'deferred' };
    }
    const result = authorityManager.recordExecutionRuntimeContext({
      missionId: snapshot.missionId,
      runId: snapshot.runId,
      context: {
        flightRecorder: observations.flightRecorder,
        arrivalFlightRecord: observations.arrivalFlightRecord,
        arrivalWeather: observations.arrivalWeather,
        missionFlightRecord: observations.missionFlightRecord,
        lastFinalizedSegmentStartTs: observations.lastFinalizedSegmentStartTs,
        segmentDepartureLabel: observations.segmentDepartureLabel,
        recorderLowSpeedSince: observations.recorderLowSpeedSince,
        latestTelemetry: observations.latestTelemetry,
        flightVoiceState: observations.flightVoiceState,
        comfort: observations.comfort,
        cargoObjectRevision: observations.cargoObjectRevision,
        latestDestination: observations.latestDestination
      }
    });
    if (result?.ok) observations.runtimeContextPersistedAt = observedAt;
    return result;
  };

  const getFarewellDynamicContext = (options = {}) => {
    const snapshot = current();
    if (!snapshot) return null;
    resetObservationIfNeeded(snapshot);
    const persisted = persistRuntimeContext(snapshot, true);
    if (snapshot.recipe === 'poi' && persisted?.ok === false) return { error: persisted.error || 'mission_runtime_context_persist_failed' };
    const authorityContext = farewellAuthorityContext();
    const flight = missionFlightLabels();
    const currentAt = Math.max(0, Math.round(Number(observations.latestTelemetry?.observedAt || now()) || 0));
    const currentRecord = flightRecorderCore.buildRecord(observations.flightRecorder, {
      now: currentAt,
      depLabel: cleanString(observations.segmentDepartureLabel || flight.depLabel, 180) || 'START',
      arrLabel: cleanString(flight.arrLabel, 180) || 'LANDUNG'
    }) || {};
    if (Object.keys(currentRecord).length) {
      currentRecord.startTs = observations.flightRecorder.startTs || null;
      currentRecord.endTs = currentAt;
      currentRecord.createdAt = currentAt;
      currentRecord.segmentCount = 1;
    }
    const record = { ...(observations.arrivalFlightRecord || currentRecord) };
    const latest = safeObject(observations.latestTelemetry);
    const stressRecord = {
      ...record,
      maxGForce: Math.max(Number(record.maxGForce || 1), Number(latest.gForce || 1)),
      maxBankDeg: Math.max(Math.abs(Number(record.maxBankDeg || 0)), Math.abs(Number(latest.bankDeg || 0))),
      maxDescentFpm: Math.min(Number(record.maxDescentFpm || 0), Number(latest.vsFpm || 0)),
      touchdownVsFpm: record.touchdownVsFpm != null ? record.touchdownVsFpm : latest.touchdownFpm
    };
    // Prewarm only predicts the routine handoff of cargo already aboard. It
    // never changes the manifest; dispatch evaluates the actual delivery again.
    const stressedManifest = options.anticipateDelivery === true
      ? flightRecorderCore.applyStress(snapshot.state.manifest, stressRecord,
        { motionProtectionEnabled: authorityContext?.motionProtectionEnabled === true })
      : snapshot.state.manifest;
    const manifest = options.anticipateDelivery === true ? {
      ...stressedManifest,
      items: stressedManifest.items.map(item => item.status === 'loaded'
        && (item.deliverAtDestination !== false || snapshot.bushRecipe?.kind === 'pickup_return' && item.deliverAtHome === true) && item.itemType !== 'passenger'
        ? { ...item, status: 'unloaded' } : item)
    } : snapshot.state.manifest;
    let cargoOutcome = flightRecorderCore.evaluateFarewellOutcome(
      snapshot.bushRecipe?.kind === 'pickup_return' ? {...manifest,items:manifest.items.map(item=>item.deliverAtHome===true?{...item,deliverAtDestination:true}:item)} : manifest,
      stressRecord,
      { motionProtectionEnabled: authorityContext?.motionProtectionEnabled === true }
    );
    let poiProgress = null;
    if (snapshot.recipe === 'poi' && poiRuntime.hasLifecycle(authorityManager.getExecutionPoiRecipe?.())) {
      poiProgress = { ...snapshot.state.poiTask?.detector, ...poiRuntime.project(snapshot.state.poiTask) };
      const lifecycle = poiLifecycleCore.evaluate(authorityManager.getExecutionPoiRecipe(), poiProgress,
        { ...observations.flightRecorder, hadAirbornePhase: snapshot.state.poiLifecycle?.flightEligible }, latest, cargoOutcome);
      cargoOutcome = lifecycle.outcome;
      record.poiEndedAtHome = snapshot.state.poiLifecycle?.endedAtHome === true;
      record.poiNeedsRideHome = snapshot.state.poiLifecycle?.needsRideHome === true;
      record.poiAborted = poiProgress.aborted === true;
    }
    if(latest.onGround===true&&options.anticipateDelivery!==true&&snapshot.state.poiTask?.sarSearchState) record.sarSearchSummary=sarSearchCore.summary(snapshot.state.poiTask.sarSearchState);
    if (latest.onGround===true && options.anticipateDelivery!==true && snapshot.state.poiTask?.fireState) record.fireWatchSummary=fireWatchCore.completionSummary(snapshot.state.poiTask.fireState.scenario);
    record.missionCargoOutcome = cargoOutcome;
    record.missionFailed = cargoOutcome.failed === true;
    // Dieselbe Stufe wie der Landungskommentar, nie die rohe Aufsetzrate (Umbauplan §26.14).
    // Im Flugtraining gehören Endteil und Landung zur Nachbesprechung.
    record.landingHint = snapshot.state.poiTask?.trainingState || snapshot.state.trainingTask
      ? landingVoiceCore.trainingHint(observations.flightVoiceState?.landing)
      : landingVoiceCore.farewellHint(observations.flightVoiceState?.landing);
    record.landingStage = observations.flightVoiceState?.landing?.last?.stage || '';
    // SAR search / fire watch summaries only exist after deboarding: a touchdown prewarm could never match.
    const summaryAtDeboarding = options.anticipateDelivery === true
      && !!(snapshot.state.poiTask?.sarSearchState || snapshot.state.poiTask?.fireState);
    return {
      ...(summaryAtDeboarding ? { summaryAtDeboarding: true } : {}),
      record,
      poiProgress,
      cargoOutcome,
      missionFailed: cargoOutcome.failed === true,
      liveWeather: observations.arrivalWeather || observations.latestTelemetry || null
    };
  };

  const validateSnapshot = (request = {}) => {
    const snapshot = current();
    if (!snapshot) return errorResult('no_active_run', { activeRun: null });
    if (snapshot.executionAuthority !== 'tracker') {
      return errorResult('mission_execution_authority_web', { activeRun: authorityManager.getActiveRun() });
    }
    if (snapshot.recipe !== 'apt' && !authorityManager.supportsExecutionRecipe?.(snapshot.recipe)) {
      return errorResult('mission_execution_recipe_not_enabled', { activeRun: authorityManager.getActiveRun() });
    }
    const missionId = cleanString(request.missionId);
    const runId = cleanString(request.runId, 220);
    if ((missionId && missionId !== snapshot.missionId) || (runId && runId !== snapshot.runId)) {
      return errorResult('mission_run_conflict', { activeRun: authorityManager.getActiveRun() });
    }
    // Freie Frage und „nicht verstanden“ haengen nicht am Missionsstand (Feldtest 11.12.2026: unter Last gingen
    // Fragen mit mission_revision_conflict verloren); Mission und Lauf muessen trotzdem stimmen (oben geprueft).
    const conversationOnly = [paxIntentCore.FREE_QUESTION, paxIntentCore.NOT_UNDERSTOOD].includes(cleanString(request.intent || request.action, 80).toLowerCase())
      && Boolean(missionId) && Boolean(runId);
    if (Object.hasOwn(request, 'expectedRevision') && !conversationOnly
        && Number(request.expectedRevision) !== snapshot.authorityRevision
        && !(options.allowIntentRevisionRebase === true && authorityManager.canRebaseIntentRevision?.(request) === true)) {
      return {
        ok: false,
        status: 'conflict',
        error: 'mission_revision_conflict',
        sideEffect: false,
        activeRun: authorityManager.getActiveRun()
      };
    }
    return { ok: true, snapshot };
  };

  // internal: tracker-own options (taxi auto-start), never part of a client request.
  const validateIntent = (request = {}, internal = null) => {
    const commandId = cleanString(request.commandId, 220);
    const intent = cleanString(request.intent || request.action, 80).toLowerCase();
    if (!commandId) return errorResult('command_id_required');
    const validated = validateSnapshot(request);
    if (!validated.ok) return validated;
    resetObservationIfNeeded(validated.snapshot);
    // Sim beendet nach dem Ausladen: nur der Tracker selbst, nur die Abschlussschritte; der Lauf stand
    // beim Trennen still am Ziel, frische Telemetrie gibt es dann nicht mehr.
    const simulatorEnded = internal?.simulatorEnded === true && ['sign_manifest', 'confirm_unload', 'request_close'].includes(intent)
      && ['end_unloading', 'end_ready'].includes(validated.snapshot.state.phase) && validated.snapshot.state.flags.groundStill === true;
    if (!simulatorEnded && !validated.snapshot.bushRecipe && ['set_manifest_item', 'set_manifest_items', 'request_pax_interaction', 'submit_compliance_evidence',
        'replace_equipment', 'confirm_unload', 'confirm_pickup', 'confirm_load'].includes(intent)) {
      const sample = observations.groundTelemetry;
      const airborneDrop = ['set_manifest_item', 'set_manifest_items'].includes(intent)
        && request.payload?.action === 'unload' && validated.snapshot.state.flags.onGround === false;
      if (!sample && validated.snapshot.state.flags.started) return errorResult('manifest_ground_handling_required');
      if (sample && (!Number.isFinite(sample.observedAt) || sample.simPaused === true || sample.inMenuOrMap === true
          || now() - sample.observedAt < 0 || now() - sample.observedAt > 5000
          || (!airborneDrop && !(sample.onGround === true && typeof sample.gsKts === 'number'
            && Number.isFinite(sample.gsKts) && sample.gsKts >= 0 && sample.gsKts <= 2)))) {
        return errorResult('manifest_ground_handling_required');
      }
    }
    if (!simulatorEnded && validated.snapshot.bushRecipe && ['prepare_mission','start_boarding','confirm_load','start_mission','set_manifest_item','set_manifest_items','request_pax_interaction','sign_manifest','confirm_pickup','confirm_unload','request_close','replace_equipment','submit_compliance_evidence'].includes(intent)) {
      const sample=observations.bushTelemetry;
      if (!sample || !sample.valid || sample.simPaused || sample.inMenuOrMap
          || now()-sample.observedAt<0 || now()-sample.observedAt>5000) return errorResult('bush_fresh_telemetry_required');
      const airborneCargo=['set_manifest_item','set_manifest_items'].includes(intent) && sample.onGround===false;
      const taxiStart = internal?.taxiAutoStart === true && intent === 'start_mission' && sample.onGround === true;
      if (!airborneCargo && !taxiStart && !(sample.onGround===true && (Number.isFinite(sample.gsKts) && sample.gsKts>=0 && sample.gsKts<=2))) return errorResult('bush_ground_stop_required');
      const pickupAction=validated.snapshot.bushRecipe.kind==='pickup_return' && !validated.snapshot.state.progress.returnLeg
        && (intent==='confirm_pickup' || (validated.snapshot.state.phase==='on_task' && ['sign_manifest','set_manifest_item','set_manifest_items','request_pax_interaction'].includes(intent)));
      if(pickupAction && !locationCore.resolveAptDestination(validated.snapshot.bushRecipe.location,sample).atDestination)return errorResult('bush_pickup_target_required');
      const unloadingAtArrival = ['end_unloading','end_ready'].includes(validated.snapshot.state.phase)
        && ['set_manifest_item','set_manifest_items','request_pax_interaction'].includes(intent) && request.payload?.action==='unload';
      if ((['confirm_unload','request_close'].includes(intent) || unloadingAtArrival)
          && !locationCore.resolveAptDestination(validated.snapshot.location,sample).atDestination) return errorResult('bush_target_required');
    }
    // Neue Pax-Gespraechsfragen teilen das Tor der bestehenden Pax-Fragen.
    const freeLike = intent === paxIntentCore.FREE_QUESTION || intent === paxIntentCore.NOT_UNDERSTOOD;
    // „Nicht verstanden“/„Moment, ich rede noch“ gerade dann, wenn eine Antwort noch aussteht (Feldtest 11.12.2026,
    // v707: die haengende Antwort sperrte pax_weather, der Hinweis fiel mit mission_intent_not_allowed_in_state weg).
    const st = validated.snapshot.state;
    const lostOpen = intent === paxIntentCore.NOT_UNDERSTOOD && st.flags.active && !st.flags.closingPending
      && !st.flags.farewellStarted && !st.flags.farewellCompleted && st.phase !== 'closing';
    const paxConversation = ((paxIntentCore.isConversationIntent(intent) || freeLike)
      && validated.snapshot.view.allowedActions.includes('pax_weather'))
      || (freeLike && paxIntentCore.boardedTalkOpen(validated.snapshot.state)) || lostOpen;
    if (!(['close_cargo_window', 'open_cargo_window'].includes(intent) && !validated.snapshot.state.flags.closed)
        && !paxConversation
        && !validated.snapshot.view.allowedActions.includes(intent)) {
      return errorResult('mission_intent_not_allowed_in_state', {
        activeRun: authorityManager.getActiveRun(),
        view: validated.snapshot.view
      });
    }
    return { ok: true, intent, snapshot: validated.snapshot };
  };

  const submitEvent = (snapshot, type, payload, eventId, reason) => {
    const result = authorityManager.applyExecutionEvent({
      missionId: snapshot.missionId,
      runId: snapshot.runId,
      expectedRevision: snapshot.authorityRevision,
      expectedExecutionRevision: snapshot.executionRevision,
      expectedExecutionStateHash: snapshot.executionStateHash,
      clientId: 'tracker-execution-adapter',
      commandId: cleanString(eventId, 220),
      reason: cleanString(reason || type, 240),
      event: {
        eventId: cleanString(eventId, 220),
        type,
        sequence: snapshot.executionRevision + 1,
        occurredAt: Math.max(0, Math.round(Number(now()) || 0)),
        payload: safeObject(payload)
      }
    });
    return {
      ...result,
      executionAuthority: 'tracker',
      sideEffect: false,
      effectsPending: Array.isArray(result.effects) ? result.effects : []
    };
  };

  const complianceAllowsItem = (snapshot, itemId) => {
    const compliance = safeObject(snapshot.state.workflows?.complianceInspection);
    if (compliance.selected !== true || compliance.released === true) return true;
    if (!COMPLIANCE_REQUESTED_ITEM_IDS.has(String(itemId || ''))) return true;
    return !['result_playing', 'departing'].includes(String(compliance.phase || ''));
  };

  const reloadFacts = item => {
    const position = safeObject(observations.lastPosition);
    const itemLat = finite(item?.unloadLat);
    const itemLon = finite(item?.unloadLon);
    const currentLat = finite(position.lat);
    const currentLon = finite(position.lon);
    // App parity: an old/unpositioned unload remains reloadable. Once the
    // unload has coordinates, however, a current tracker position is required.
    if (itemLat == null || itemLon == null || (itemLat === 0 && itemLon === 0)) {
      return { reloadAllowed: true, reloadDistanceM: null, reloadAllowedDistanceM: RELOAD_MAX_DISTANCE_M };
    }
    if (currentLat == null || currentLon == null) {
      return { reloadAllowed: false, reloadDistanceM: null, reloadAllowedDistanceM: RELOAD_MAX_DISTANCE_M };
    }
    const distanceM = locationCore.haversineNm(currentLat, currentLon, itemLat, itemLon) * 1852;
    return {
      reloadAllowed: Number.isFinite(distanceM) && distanceM <= RELOAD_MAX_DISTANCE_M,
      reloadDistanceM: distanceM,
      reloadAllowedDistanceM: RELOAD_MAX_DISTANCE_M
    };
  };

  const setManifestItem = (snapshot, request, manualPassenger = false, planOnly = false) => {
    const payload = safeObject(request.payload);
    const itemId = cleanString(payload.itemId || payload.id, 120);
    const action = cleanString(payload.action || payload.status, 30).toLowerCase();
    if (!itemId) return errorResult('mission_manifest_item_id_required');
    if (!['load', 'loaded', 'unload', 'unloaded'].includes(action)) {
      return errorResult('mission_manifest_item_action_invalid');
    }
    const manifest = executionCore.normalizeManifest(snapshot.state.manifest);
    const item = manifest.items.find(candidate => candidate.id === itemId);
    if (!item) return errorResult('mission_manifest_item_not_found');
    if (item.itemType === 'passenger' && !manualPassenger) return errorResult('mission_manifest_item_scene_required');
    if (manualPassenger && item.itemType !== 'passenger') return errorResult('mission_passenger_item_required');
    const previousItem = manualPassenger ? JSON.parse(JSON.stringify(item)) : null;
    if (manualPassenger && (snapshot.state.flags.farewellStarted || snapshot.state.flags.unloadConfirmed
        || snapshot.state.effects.some(effect => effect.status === 'requested'
          && (effect.type === 'scene.manual_pax' || (effect.type === 'scene.boarding' && !snapshot.state.flags.boardingSceneConfirmed)
            || (effect.type === 'scene.deboarding' && !snapshot.state.flags.deboardingCompleted))))) {
      return errorResult('mission_passenger_animation_pending');
    }

    const load = action === 'load' || action === 'loaded';
    const detachedInheritedEquipment = !load
      && item.persistentEquipment === true
      && item.persistentEquipmentInherited === true
      ? {
          id: item.id,
          weightLbs: Math.max(0, Number(item.weightLbs || 0)),
          label: cleanString(item.label, 180) || null,
          storyName: cleanString(item.storyName, 180) || null,
          objectTitle: cleanString(item.objectTitle, 180) || null,
          itemType: item.itemType || 'cargo',
          persistentEquipment: true,
          persistentEquipmentInherited: true
        }
      : null;
    const departurePhase = ['prepare', 'boarding', 'boarded'].includes(snapshot.state.phase);
    const arrivalPhase = ['end_unloading', 'end_ready'].includes(snapshot.state.phase)
      && snapshot.state.flags.groundStill;
    const pickupPhase = snapshot.state.phase === 'on_task' && snapshot.state.flags.groundStill;
    const departureItem = item.pickupLocation !== 'target';
    const arrivalItem = item.deliverAtDestination !== false || snapshot.bushRecipe?.kind === 'pickup_return' && item.deliverAtHome === true;
    const equipmentItem = item.persistentEquipment === true;
    // Delivery flags describe success requirements, not whether an optional
    // onboard item may be handled at the authorized arrival station.
    const optionalArrivalItem = item.required !== true && item.itemType !== 'passenger'
      && item.deliverAtHome !== true && item.pickupLocation !== 'target';
    const airborneDrop = !load
      && snapshot.state.flags.active === true
      && snapshot.state.flags.onGround === false
      && (['active', 'enroute', 'return_leg'].includes(snapshot.state.phase) || (snapshot.recipe === 'poi' && snapshot.state.phase === 'on_task'))
      && item.status === 'loaded'
      && item.itemType !== 'passenger';
    const mutableHere = (departurePhase && departureItem)
      || (pickupPhase && item.pickupLocation === 'target')
      || (arrivalPhase && (arrivalItem || equipmentItem || optionalArrivalItem))
      || airborneDrop
      || (manualPassenger && snapshot.state.flags.groundStill && snapshot.state.flags.active);
    if (!mutableHere) {
      return errorResult(load ? 'mission_manifest_load_not_allowed' : 'mission_manifest_unload_not_allowed');
    }
    const transitionContext = {
      now: now(),
      groundHandlingAllowed: snapshot.state.flags.groundStill === true,
      complianceAllowed: complianceAllowsItem(snapshot, itemId),
      missionActive: snapshot.state.flags.active === true,
      missionStarted: snapshot.state.flags.started === true,
      beforeDeparture: departurePhase,
      airborne: airborneDrop,
      atHome: snapshot.bushRecipe?.spec?.requiresReturnHome===true && locationCore.haversineNm(observations.lastPosition?.lat,observations.lastPosition?.lon,snapshot.bushRecipe.spec.homeRef.lat,snapshot.bushRecipe.spec.homeRef.lon)<=0.35,
      atTarget: snapshot.state.phase === 'on_task' && snapshot.state.flags.groundStill === true,
      position: observations.lastPosition,
      ...reloadFacts(item),
      ...(manualPassenger ? { skipPassengerEffect: true, effectAcknowledged: load ? 'passenger.board' : 'passenger.deboard' } : {})
    };
    if (item.status === 'lost') {
      // Replacement is a preflight equipment load, never recovery of mission cargo.
      transitionContext.complianceAllowed = snapshot.state.workflows?.complianceInspection?.selected !== true
        || snapshot.state.workflows.complianceInspection.released === true;
      const seed = `${snapshot.runId}|${itemId}|lost-replacement|${transitionContext.now}`;
      transitionContext.serialId = `${itemId.toUpperCase()}-${transitionContext.now.toString(36).toUpperCase()}-${seededInt(1000, 9999, seed)}`;
      transitionContext.expiresAt = replacementExpiryDate(seed, transitionContext.now);
    }
    const plan = manifestCore.planItemTransition(manifest, {
      action: load ? 'load' : 'unload',
      itemId
    }, transitionContext);
    if (plan?.ok !== true) {
      if (plan?.error === 'manifest_item_already_loaded' || plan?.error === 'manifest_item_not_loaded') {
        return planOnly ? { ok: true, manifest, payloadTransition: null } : noopResult(authorityManager, snapshot);
      }
      return errorResult(plan?.error || 'mission_manifest_item_state_conflict', { transition: plan || null });
    }
    if (plan.requiresEffect) return errorResult('mission_manifest_item_scene_required', { requiresEffect: plan.requiresEffect });
    const committed = manifestCore.commitItemTransition(manifest, plan);
    if (committed?.ok !== true) return errorResult(committed?.error || 'mission_manifest_item_state_conflict');
    const change = {
        manifest,
        payloadTransition: {
          action: committed.action === 'drop'
            ? 'drop'
            : (load ? (committed.previousStatus === 'unloaded' ? 'reload' : 'load') : 'unload'),
          itemId,
          detachedInheritedEquipment,
          position: observations.lastPosition,
          ...(manualPassenger ? { manualPassenger: true, previousItem, requestedAt: transitionContext.now } : {})
        }
      };
    if (planOnly) return { ok: true, ...change };
    return submitEvent(snapshot, 'CARGO_STATE_CHANGED', change,
      `${snapshot.runId}:intent:${cleanString(request.commandId, 120)}`,
      `intent:set_manifest_item:${load ? 'load' : 'unload'}`);
  };

  // One revision and one durable event for a short sequence of ground cargo clicks.
  // Plan against a private manifest first: any invalid item rejects the whole batch.
  const setManifestItems = (snapshot, request) => {
    const items = safeObject(request.payload).items;
    if (!Array.isArray(items) || !items.length || items.length > 32
        || new Set(items.map(item => item?.itemId)).size !== items.length) {
      return errorResult('mission_manifest_batch_invalid');
    }
    if (snapshot.state.flags.onGround === false) return errorResult('mission_manifest_batch_requires_ground');
    let manifest = snapshot.state.manifest;
    const payloadTransitions = [];
    for (const payload of items) {
      const planned = setManifestItem({ ...snapshot, state: { ...snapshot.state, manifest } },
        { ...request, payload }, false, true);
      if (!planned.ok) return planned;
      manifest = planned.manifest;
      if (planned.payloadTransition) payloadTransitions.push(planned.payloadTransition);
    }
    if (!payloadTransitions.length) return noopResult(authorityManager, snapshot);
    return submitEvent(snapshot, 'CARGO_STATE_CHANGED', { manifest, payloadTransitions },
      `${snapshot.runId}:intent:${cleanString(request.commandId, 120)}`, 'intent:set_manifest_item:batch');
  };

  const clearManifestSignature = (snapshot, request) => {
    const manifest = executionCore.normalizeManifest(snapshot.state.manifest);
    const scope = manifest.dispatchSignature?.scope || null;
    if (!scope) return noopResult(authorityManager, snapshot);
    const allowedScope = (['prepare', 'boarding', 'boarded'].includes(snapshot.state.phase) && scope === 'departure')
      || (snapshot.state.phase === 'on_task' && snapshot.state.flags.groundStill && scope === 'pickup')
      || (['end_unloading', 'end_ready'].includes(snapshot.state.phase)
        && snapshot.state.flags.groundStill
        && scope === 'arrival');
    if (!allowedScope) return errorResult('mission_manifest_signature_clear_not_allowed');
    const mode = scope === 'arrival' ? 'unload' : (scope === 'pickup' ? 'pickup' : 'load');
    const plan = manifestCore.planSignatureTransition(manifest, { action: 'clear', mode });
    if (plan?.ok !== true) return errorResult(plan?.error || 'mission_manifest_signature_clear_not_allowed');
    const committed = manifestCore.commitSignatureTransition(manifest, plan);
    if (committed?.ok !== true) return errorResult(committed?.error || 'mission_manifest_signature_clear_failed');
    return submitEvent(
      snapshot,
      'CARGO_STATE_CHANGED',
      { manifest },
      `${snapshot.runId}:intent:${cleanString(request.commandId, 120)}`,
      `intent:clear_manifest_signature:${scope}`
    );
  };

  const signManifest = (snapshot, request) => {
    let scope = null;
    if (['prepare', 'boarding'].includes(snapshot.state.phase)) {
      if (snapshot.state.cargo.summary.departureTotal === 0 && snapshot.bushRecipe?.kind!=='pickup_return') {
        return errorResult('mission_manifest_signature_not_required');
      }
      if (!snapshot.state.cargo.summary.departureReady) {
        return errorResult('mission_manifest_departure_incomplete');
      }
      scope = 'departure';
    } else if (snapshot.state.phase === 'on_task' && snapshot.state.flags.groundStill) {
      if (snapshot.state.cargo.summary.pickupTotal === 0) {
        return errorResult('mission_manifest_signature_not_required');
      }
      if (!snapshot.state.cargo.summary.pickupReady) {
        return errorResult('mission_manifest_pickup_incomplete');
      }
      scope = 'pickup';
    } else if (['end_unloading', 'end_ready'].includes(snapshot.state.phase)
        && snapshot.state.flags.groundStill) {
      if (snapshot.state.cargo.summary.destinationTotal === 0) {
        return errorResult('mission_manifest_signature_not_required');
      }
      if (snapshot.state.cargo.summary.destinationRemaining > 0) {
        return errorResult('mission_manifest_destination_incomplete');
      }
      scope = 'arrival';
    } else {
      return errorResult('mission_manifest_signature_not_allowed');
    }
    const manifest = executionCore.normalizeManifest(snapshot.state.manifest);
    const mode = scope === 'arrival' ? 'unload' : (scope === 'pickup' ? 'pickup' : 'load');
    if (manifestCore.signatureMatchesMode(manifest.dispatchSignature, mode)) {
      return {
        ok: true,
        status: 'noop',
        sideEffect: false,
        executionAuthority: 'tracker',
        activeRun: authorityManager.getActiveRun(),
        view: snapshot.view
      };
    }
    const signature = safeObject(request.payload).signature;
    const plan = manifestCore.planSignatureTransition(manifest, {
      action: 'sign',
      mode,
      signature: {
        by: cleanString(options.getPilotId?.(), 180) || cleanString(manifest.pilotId, 180) || cleanString(signature?.by, 180) || 'Tracker',
        at: now(),
        aircraft: cleanString(manifest.aircraftLabel, 180) || cleanString(signature?.aircraft, 180),
        note: cleanString(signature?.note, 500)
      }
    }, { atHome: false });
    if (plan?.ok !== true) return errorResult(plan?.error || 'mission_manifest_signature_failed');
    const committed = manifestCore.commitSignatureTransition(manifest, plan);
    if (committed?.ok !== true) return errorResult(committed?.error || 'mission_manifest_signature_failed');
    return submitEvent(
      snapshot,
      'CARGO_STATE_CHANGED',
      { manifest },
      `${snapshot.runId}:intent:${cleanString(request.commandId, 120)}`,
      `intent:sign_manifest:${scope}`
    );
  };

  const setBoardBookTime = (snapshot, request) => {
    const payload = safeObject(request.payload);
    const itemId = cleanString(payload.itemId || 'bordbuch', 120);
    const field = cleanString(payload.field || payload.action, 20).toLowerCase() === 'landing' ? 'landing' : 'start';
    const manifest = executionCore.normalizeManifest(snapshot.state.manifest);
    const compliance = safeObject(snapshot.state.workflows?.complianceInspection);
    const runtimeFlightEvents = safeObject(snapshot.state.flightEvents);
    const currentFlightId = cleanString(runtimeFlightEvents.flightId || manifest.flightEvents?.flightId, 220)
      || `${cleanString(manifest.key, 180) || snapshot.missionId}|flight`;
    const initial = manifestCore.boardBookActionState(
      manifest.items.find(item => item.id === itemId),
      manifest,
      { currentFlightId, missionAvailable: true }
    );
    // Standalone landing reminders can record landing even if the pilot
    // dismissed the start reminder. Cargo buttons still suggest the next field.
    if (initial.field !== field && payload.source !== 'banner') return errorResult('manifest_boardbook_field_not_current');
    if (payload.source === 'banner' && !Number(runtimeFlightEvents[`${field}At`] || manifest.flightEvents?.[`${field}At`])) {
      return errorResult('manifest_boardbook_timestamp_required');
    }
    const complianceAllowed = compliance.selected !== true || compliance.released === true
      || !['request_playing', 'evidence_open', 'result_playing', 'departing'].includes(String(compliance.phase || ''))
      || (compliance.phase === 'evidence_open'
        && compliance.remediationRequired === true
        && Array.isArray(compliance.missingFields)
        && compliance.missingFields.includes(field));
    const timestamp = Number(runtimeFlightEvents[`${field}At`] || manifest.flightEvents?.[`${field}At`] || 0) || now();
    const plan = manifestCore.planBoardBookEntry(manifest, {
      itemId,
      field,
      source: payload.source === 'banner' ? 'banner' : 'tracker'
    }, {
      currentFlightId,
      timestamp,
      formattedTime: formatLogTime(timestamp),
      endpointLabel: boardBookEndpointLabel(field),
      loggedAt: now(),
      complianceAllowed
    });
    if (plan?.ok !== true) return errorResult(plan?.error || 'manifest_boardbook_write_failed');
    const committed = manifestCore.commitMetadataTransition(manifest, plan);
    if (committed?.ok !== true) return errorResult(committed?.error || 'manifest_boardbook_write_failed');
    return submitEvent(
      snapshot,
      'CARGO_STATE_CHANGED',
      { manifest },
      `${snapshot.runId}:intent:${cleanString(request.commandId, 120)}`,
      `intent:set_boardbook_time:${field}`
    );
  };

  const replaceEquipment = (snapshot, request) => {
    const itemId = cleanString(safeObject(request.payload).itemId, 120);
    const manifest = executionCore.normalizeManifest(snapshot.state.manifest);
    const timestamp = now();
    const seed = `${snapshot.runId}|${itemId}|${timestamp}`;
    const serialId = `${itemId.replace(/[^a-z0-9]+/gi, '-').toUpperCase()}-${Math.round(timestamp).toString(36).toUpperCase()}-${seededInt(1000, 9999, seed)}`;
    const compliance = safeObject(snapshot.state.workflows?.complianceInspection);
    const plan = manifestCore.planEquipmentReplacement(manifest, { itemId }, {
      now: timestamp,
      thresholdDays: manifestCore.EQUIPMENT_REPLACE_THRESHOLD_DAYS,
      complianceAllowed: compliance.selected !== true || compliance.released === true,
      offboardInventoryAvailable: false,
      serialId,
      expiresAt: replacementExpiryDate(seed, timestamp)
    });
    if (plan?.ok !== true) return errorResult(plan?.error || 'manifest_equipment_replace_failed');
    const committed = manifestCore.commitMetadataTransition(manifest, plan);
    if (committed?.ok !== true) return errorResult(committed?.error || 'manifest_equipment_replace_failed');
    return submitEvent(
      snapshot,
      'CARGO_STATE_CHANGED',
      { manifest },
      `${snapshot.runId}:intent:${cleanString(request.commandId, 120)}`,
      `intent:replace_equipment:${itemId}`
    );
  };

  const submitComplianceEvidence = (snapshot, request) => {
    const compliance = complianceCore.normalizeState(snapshot.state.workflows?.complianceInspection, {
      missionKey: snapshot.missionId,
      flightId: snapshot.state.flightEvents?.flightId
    });
    if (compliance.selected !== true || compliance.phase !== 'evidence_open') {
      return errorResult('mission_compliance_evidence_not_open');
    }
    const manifest = executionCore.normalizeManifest(snapshot.state.manifest);
    let result = complianceCore.evaluateEvidence(compliance, manifest, { now: now() });
    if (result.blockingUnload?.length) {
      return errorResult('mission_compliance_items_still_loaded', {
        blockingUnload: result.blockingUnload,
        message: `Fuer die Kontrolle noch ausladen: ${result.blockingUnload.join(', ')}.`
      });
    }
    if (result.missingLogFields?.length) {
      const nextCompliance = {
        ...compliance,
        remediation: { required: true, missingFields: result.missingLogFields },
        revision: compliance.revision + 1
      };
      const applied = submitEvent(
        snapshot,
        'COMPLIANCE_EVENT',
        { state: nextCompliance, action: 'log_remediation_required' },
        `${snapshot.runId}:intent:${cleanString(request.commandId, 120)}`,
        'intent:submit_compliance_evidence:remediation'
      );
      return {
        ...applied,
        status: applied.ok ? 'remediation_required' : applied.status,
        missingLogFields: result.missingLogFields,
        message: `Bordbuch nachtragen: ${result.missingLogFields.includes('start') ? 'Startzeit' : ''}${result.missingLogFields.length > 1 ? ' und ' : ''}${result.missingLogFields.includes('landing') ? 'Landezeit' : ''}.`
      };
    }
    result = complianceCore.completeEvidenceResult(result, now());
    const nextCompliance = {
      ...compliance,
      phase: 'result_playing',
      phaseAt: now(),
      revision: compliance.revision + 1,
      remediation: { required: false, missingFields: [] },
      result,
      resultText: complianceCore.resultVoiceText(result)
    };
    return submitEvent(
      snapshot,
      'COMPLIANCE_EVENT',
      {
        state: nextCompliance,
        action: 'evidence_complete',
        sanction: complianceCore.createSanctionRecord(nextCompliance, result, now())
      },
      `${snapshot.runId}:intent:${cleanString(request.commandId, 120)}`,
      'intent:submit_compliance_evidence:complete'
    );
  };

  const executeIntent = (request = {}, internal = null) => {
    const validated = validateIntent(request, internal);
    if (!validated.ok) return validated;
    const commandId = cleanString(request.commandId, 220);
    const intent = validated.intent;
    const snapshot = validated.snapshot;
    resetObservationIfNeeded(snapshot);
    if (DEFERRED_INTENTS.has(intent)) {
      return errorResult('mission_intent_not_migrated', {
        activeRun: authorityManager.getActiveRun(),
        view: snapshot.view
      });
    }
    if (intent === paxIntentCore.NOT_UNDERSTOOD) {
      // Hoechstens alle 15 s, nie bei schweigendem Pax (Abwehr); Satz fest und gespeichert (tracker-voice-service.js).
      const context = authorityManager.getExecutionPaxQueryContext?.() || {};
      const flightState = paxIntentCore.flightState(snapshot.state, observations.latestTelemetry || {}, observations.latestDestination || {});
      if (paxGuard.silent(snapshot.runId)) return errorResult('pax_silent');
      const last = observations.paxNotUnderstood?.runId === snapshot.runId ? observations.paxNotUnderstood.at : -Infinity;
      if (now() - last < 15000) return errorResult('pax_not_understood_recent');
      const set = safeObject(request.payload).reason === 'answering' ? 'say_again' : 'not_understood';
      const cue = paxIntentCore.renderNotUnderstood(context, flightState, set);
      if (!cue) return errorResult('pax_query_not_available');
      observations.paxNotUnderstood = { runId: snapshot.runId, at: now() };
      log(`PAX_NOT_UNDERSTOOD reason=${cleanString(safeObject(request.payload).reason, 40) || '-'} set=${set}`);
      return submitEvent(snapshot, 'APT_FLIGHT_VOICE_REQUESTED', cue, `${snapshot.runId}:intent:${commandId}`, `intent:${intent}`);
    }
    if (intent === paxIntentCore.FREE_QUESTION) return (async () => {
      const context = authorityManager.getExecutionPaxQueryContext?.() || {};
      const telemetry = observations.latestTelemetry || {};
      const flightState = paxIntentCore.flightState(snapshot.state, telemetry, observations.latestDestination || {});
      if (!paxIntentCore.freeQuestionAvailable(context, flightState)) return errorResult('pax_query_not_available');
      const question = paxIntentCore.cleanQuestion(safeObject(request.payload).text);
      if (!question) return errorResult('pax_question_empty');
      // Jede neue Frage macht eine noch offene Such-Antwort hinfaellig.
      const questionSeq = observations.paxQuestionSeq = (observations.paxQuestionSeq || 0) + 1;
      if (paxGuard.silent(snapshot.runId)) { log('PAX_GUARD status=silent'); return errorResult('pax_silent'); }
      const guard = paxGuard.check(snapshot.runId, question);
      if (guard.verdict !== 'ok') log(`PAX_GUARD verdict=${guard.verdict} strikes=${guard.strikes} silentFrom=${guard.silentFrom}`);
      if (guard.verdict === 'hard') {
        const deflection = paxIntentCore.renderGuardedDeflection(context, flightState);
        if (!deflection) return errorResult('pax_query_not_available');
        return submitEvent(snapshot, 'APT_FLIGHT_VOICE_REQUESTED', deflection, `${snapshot.runId}:intent:${commandId}`, `intent:${intent}`);
      }
      const recent = observations.paxQuestions?.runId === snapshot.runId ? observations.paxQuestions.list : [];
      // Such-Aktion (v688, User 07.12.2026): Ob nach draussen gefragt ist, entscheidet nur die KI (look_outside).
      // Mit Position laeuft die Kartensuche schon jetzt im Hintergrund an; die zweite Antwort wartet darauf.
      const hasPosition = Number.isFinite(Number(telemetry.lat)) && Number.isFinite(Number(telemetry.lon));
      const offerLook = guard.verdict === 'ok' && hasPosition && !missionIntercomV2;
      const current = authorityManager.getExecutionSnapshot();
      if (!current || current.runId !== snapshot.runId) return errorResult('mission_run_conflict');
      // Intercom Variante B: alle Datenpakete und der Blick des Pax; die KI waehlt, was passt.
      const manifestItems = current.state?.manifest?.items || [];
      const traffic = observations.paxTrafficLatest?.runId === snapshot.runId && now() - observations.paxTrafficLatest.at <= 10000
        ? observations.paxTrafficLatest : null;
      const glance = traffic ? trafficSpotter.glance({ runId: snapshot.runId, contacts: traffic.contacts,
        own: { lat: telemetry.lat, lon: telemetry.lon, altFt: telemetry.altFt, hdg: telemetry.hdg, onGround: telemetry.onGround,
          inCloud: telemetry.inCloud, visKm: telemetry.visKm } }) : null;
      let pools = [];
      try {
        pools = paxDataPoolsCore.build({ context, flightData: telemetry, comfortState: observations.comfort?.state, manifestItems, glance, state: flightState,
          feeling: nauseaCore.feelingText(observations.comfort?.nausea, now()),
          missingRequired: manifestItems.filter(item => item.required && !['loaded', 'unloaded', 'dropped'].includes(item.status)).map(item => item.storyName || item.label || item.id) });
      } catch (error) { log(`PAX_POOLS error=${cleanString(error?.message, 120)}`); }
      const concernTurn = observations.paxConcernTurn?.runId === snapshot.runId ? observations.paxConcernTurn.count : 0;
      observations.paxConcernTurn = { runId: snapshot.runId, count: concernTurn + 1 };
      // Gezielte Blicke (Katalog, v699) nur anbieten, wenn es Daten dafuer gibt.
      const lookupIds = guard.verdict === 'ok' && !missionIntercomV2 ? Object.keys(paxIntentCore.PAX_LOOKUPS).filter(id => paxLookupData(id, current)) : [];
      // Missions-Intercom v2 (Umbauplan §26, M1): der Hauptprozess antwortet mit Werkzeugen (tracker-mission-pax-turn.js).
      // Die Frage traegt dann keine Aktionsregeln; ihr Prompt ist die Grundlage des Zugs. Textaktionen gibt es nur noch ohne Gemini (§26.18).
      const turnV2 = missionIntercomV2 && guard.verdict === 'ok';
      const canWatch = paxIntentCore.fitsState('pax_watch_airspace', flightState);
      const paxActions = missionIntercomV2 ? [] : (canWatch ? ['watch_airspace'] : []).concat(offerLook ? ['look_outside'] : [])
        .concat(guard.verdict === 'ok' ? ['remember', 'task'] : []).concat(lookupIds);
      const notes = paxNotes.list(snapshot.runId);
      const paxTaskLines = guard.verdict === 'ok' ? paxTasks.listLines(current) : [];
      const cue = paxIntentCore.renderFreeQuestion(question, context, { flightData: telemetry, destination: observations.latestDestination || {}, route: paxRouteFacts(),
        comfortSummary: observations.comfort?.summary || null, recentQuestions: recent, ...nauseaFacts(true),
        now: now(), conversation: current.state?.voice?.paxConversation || [], guard: guard.verdict, pools, paxActions, notes,
        paxTasks: paxTaskLines,
        // Anliegen im Takt (v691): bei der 1., 4., 7. … freien Frage des Laufs darf es anklingen.
        concernAllowed: concernTurn % 3 === 0,
        spoken: safeObject(request.payload).spoken === true }, flightState);
      if (glance) log(`PAX_TRAFFIC glance=${glance.status} seen=${glance.seen.map(item => `${item.clock}h/${item.relation}/${item.distNm}`).join(',') || '-'}`);
      if (!cue) return errorResult('pax_query_not_available');
      // Nur die Kennung des Zugs, keine Missionsdaten (Checkpoint): at trennt Auftraege von vor einem Neustart.
      // capturedAt: ab wann er gesprochen oder getippt hat (ein Ja zaehlt nur nach der Rueckfrage, Umbauplan §26.17).
      if (turnV2 && cue.prompt) {
        const at = now(), captured = Number(safeObject(request.payload).capturedAt);
        cue.paxTurn = { at, watch: canWatch === true, watching: trafficSpotter.watching(snapshot.runId, at), tasks: paxTasks.taskIds(current),
          capturedAt: safeObject(request.payload).spoken !== true ? at : captured > 0 && captured <= at ? captured : null };
      }
      // Wird nicht mehr abgefragt; steht nur noch im Auftrag, damit er bei OpenAI bleibt wie er war (§26.18).
      if (paxActions.includes('task')) cue.taskProbe = paxTaskPrompts.detectPrompt({ question, tasks: paxTaskLines });
      const result = submitEvent(current, 'APT_FLIGHT_VOICE_REQUESTED', cue, `${snapshot.runId}:intent:${commandId}`, `intent:${intent}`);
      if (result?.ok && guard.verdict === 'ok') observations.paxQuestions = { runId: snapshot.runId, list: recent.concat(question).slice(-3) };
      if (result?.ok) {
        // Nur die juengste Frage darf eine Such-Antwort bekommen; eine neuere Frage verwirft die alte Suche.
        const lookRequest = offerLook ? paxLandscapeCore.requestFor(question) : null;
        observations.paxLook = offerLook ? { runId: snapshot.runId, seq: questionSeq, question: cue.question, at: now(), request: lookRequest,
          spoken: safeObject(request.payload).spoken === true,
          // Vorab nur aus dem Umgebungsspeicher (billig); ohne ihn erst, wenn die KI wirklich hinausschaut.
          prefetch: surroundings ? startLookup({ lat: telemetry.lat, lon: telemetry.lon, hdg: telemetry.hdg }, lookRequest) : null } : null;
        observations.paxLookup = guard.verdict === 'ok' ? { runId: snapshot.runId, seq: questionSeq, question: cue.question, at: now(),
          spoken: safeObject(request.payload).spoken === true } : null;
      }
      return result;
    })();
    if ((paxIntentCore.isConversationIntent(intent) || ['pax_wellbeing', 'pax_cargo', 'pax_weather'].includes(intent))
        && paxGuard.silent(snapshot.runId)) { log('PAX_GUARD status=silent'); return errorResult('pax_silent'); }
    if (paxIntentCore.isConversationIntent(intent)) {
      const context = authorityManager.getExecutionPaxQueryContext?.() || {};
      const telemetry = observations.latestTelemetry || {};
      const flightState = paxIntentCore.flightState(snapshot.state, telemetry, observations.latestDestination || {});
      if (!paxIntentCore.fitsState(intent, flightState)) return errorResult('pax_query_not_available');
      const cue = paxIntentCore.render(intent, context, { flightData: telemetry, destination: observations.latestDestination || {}, route: paxRouteFacts(),
        comfortSummary: observations.comfort?.summary || null }, flightState);
      if (!cue) return errorResult('pax_query_not_available');
      const result = submitEvent(snapshot, 'APT_FLIGHT_VOICE_REQUESTED', cue, `${snapshot.runId}:intent:${commandId}`, `intent:${intent}`);
      if (result?.ok && intent === 'pax_watch_airspace') { trafficSpotter.watch(snapshot.runId, now()); log('PAX_TRAFFIC watch=on minutes=10'); }
      return result;
    }
    if (['pax_wellbeing', 'pax_cargo', 'pax_weather'].includes(intent)) {
      const context = authorityManager.getExecutionPaxQueryContext?.() || {};
      const cue = paxQueryCore.render(intent, context, { flightData: observations.latestTelemetry || {},
        comfortState: observations.comfort?.state, manifestItems: snapshot.state.manifest?.items || [], missingRequired: snapshot.state.manifest?.items?.filter(item => item.required && !['loaded','unloaded','dropped'].includes(item.status)).map(item => item.storyName || item.label || item.id) || [] });
      if (!cue) return errorResult('pax_query_not_available');
      // Lagesatz „Jetzt“ auch fuer Wohlbefinden/Ladung/Wetter (generierter Kern, darum hier davorgesetzt).
      if (context.hasPassenger === true) {
        const telemetry = observations.latestTelemetry || {};
        cue.prompt = paxIntentCore.withNow(cue.prompt, context, { flightData: telemetry, destination: observations.latestDestination || {}, route: paxRouteFacts() },
          paxIntentCore.flightState(snapshot.state, telemetry, observations.latestDestination || {}));
      }
      return submitEvent(snapshot, 'APT_FLIGHT_VOICE_REQUESTED', cue, `${snapshot.runId}:intent:${commandId}`, `intent:${intent}`);
    }
    // Nochmal fliegen: die Uebung steht in der Nutzlast, ohne Angabe die zuletzt geflogene.
    const trainingChoice = { exerciseId: String(safeObject(request.payload).exerciseId || '').slice(0, 120), restart: safeObject(request.payload).restart === true,
      spoken: safeObject(request.payload).spoken === true };
    // Der feste Satz und der Grund einer Absage gehen an den Aufrufer (Sprachbefehl des Fluglehrers).
    const submitTraining = (type, { outcome, ...payload }) => {
      const result = submitEvent(snapshot, type, { ...payload, action: intent }, `${snapshot.runId}:intent:${commandId}`, `intent:${intent}`);
      return result?.ok ? { ...result, training: outcome } : result;
    };
    if (snapshot.recipe==='apt' && TRAINING_INTENTS.includes(intent)) {
      const recipe=authorityManager.getExecutionTrainingRecipe?.();
      if(!recipe || !snapshot.state.trainingTask)return errorResult('training_not_active');
      const sample=observations.latestTelemetry;
      if(!['training_repeat_instruction','training_end'].includes(intent) && (snapshot.state.trainingTask.suspended || !sample || now()-sample.observedAt>5000
          || sample.simPaused || sample.inMenuOrMap || sample.onGround)) return errorResult('training_suspended');
      return submitTraining('APT_TRAINING_ACTION_OBSERVED', aptTraining.action(recipe,snapshot.state.trainingTask,intent,now(),trainingChoice));
    }
    if (TRAINING_INTENTS.includes(intent) || (intent==='poi_status' && snapshot.state.poiTask?.trainingState)) {
      if (!snapshot.state.flags.active || !snapshot.state.poiTask?.trainingState) return errorResult('training_not_active');
      const sample = observations.latestTelemetry;
      if (!['training_repeat_instruction','training_end','poi_status'].includes(intent) && (snapshot.state.poiTask.suspendedAt !== null || !sample || !Number.isFinite(sample.observedAt)
          || now() - sample.observedAt > 5000 || sample.simPaused || sample.inMenuOrMap || sample.onGround)) return errorResult('training_suspended');
      return submitTraining('TRAINING_ACTION_OBSERVED', poiRuntime.trainingAction(authorityManager.getExecutionPoiRecipe(), snapshot.state.poiTask, intent, now(), trainingChoice));
    }
    if (intent === 'poi_report_found') {
      const recipe=authorityManager.getExecutionPoiRecipe?.();
      if(recipe?.taskDomain !== 'search_and_rescue' || !snapshot.state.flags.active || !snapshot.state.poiTask?.sarReport) return errorResult('sar_report_not_available');
      let payload;
      try { payload=poiRuntime.sarAction(recipe,snapshot.state.poiTask,observations.latestTelemetry,now(),snapshot.state.voice?.poiMemory || {}); }
      catch(error) { return errorResult(error.message || 'sar_report_invalid'); }
      return submitEvent(snapshot,'SAR_REPORT_OBSERVED',payload,`${snapshot.runId}:intent:${commandId}`,`intent:${intent}`);
    }
    const fireRecipe = authorityManager.getExecutionPoiRecipe?.();
    if (fireRecipe?.taskDomain === 'fire_watch' && ['fire_position', 'fire_no_smoke', 'fire_smoke_visible', 'poi_status', 'poi_orientation'].includes(intent)) {
      if (!snapshot.state.flags.active || !snapshot.state.poiTask?.fireState) return errorResult('fire_watch_not_active');
      const action = intent.startsWith('fire_') ? intent : 'fire_position';
      const live = observations.latestTelemetry;
      if (snapshot.state.poiTask.suspendedAt !== null || live?.simPaused || live?.inMenuOrMap) return errorResult('fire_watch_suspended');
      const sample = live && Number.isFinite(live.observedAt) && now() - live.observedAt <= 10000
        ? { ...live, ...safeObject(request.livePosition) } : {};
      const payload = poiRuntime.fireAction(fireRecipe, snapshot.state.poiTask, action, sample, now());
      return submitEvent(snapshot, 'FIRE_ACTION_OBSERVED', { ...payload, action }, `${snapshot.runId}:intent:${commandId}`, `intent:${intent}`);
    }
    if (authorityManager.getExecutionPoiRecipe?.()?.sarScenario?.schema==='sar-search.v2' && ['poi_status','poi_orientation'].includes(intent)) {
      const recipe=authorityManager.getExecutionPoiRecipe();
      const cue=require('./tracker-mission-sar-search-task.js').statusCue(recipe,snapshot.state.poiTask,intent,now());
      return submitEvent(snapshot,'POI_ACTION_VOICE_REQUESTED',cue,`${snapshot.runId}:intent:${commandId}`,`intent:${intent}`);
    }
    if (['poi_status', 'poi_orientation', 'poi_tell_more'].includes(intent)) {
      const recipe = authorityManager.getExecutionPoiRecipe?.();
      if (snapshot.recipe !== 'poi' || !poiRuntime.hasLifecycle(recipe)) return errorResult('poi_lifecycle_required');
      if (intent === 'poi_tell_more' && !snapshot.state.flags.active) return errorResult('poi_knowledge_not_available');
      const position = safeObject(request.livePosition);
      const sample = { ...observations.latestTelemetry, ...position };
      if (Number.isFinite(position.altFt ?? position.alt)) sample.altFt = position.altFt ?? position.alt;
      let cue;
      try { cue = preparePoiAction(recipe.voiceContext, intent, { ...snapshot.state.poiTask?.detector, surveyProgress: poiRuntime.project(snapshot.state.poiTask)?.surveyPattern, chainProgress: poiRuntime.project(snapshot.state.poiTask)?.poiChain, trainingProgress:poiRuntime.project(snapshot.state.poiTask)?.trainingProcedure }, sample, recipe.target, snapshot.state.voice?.poiMemory); }
      catch (error) { return errorResult(error.message || 'poi_action_context_invalid'); }
      return submitEvent(snapshot, 'POI_ACTION_VOICE_REQUESTED', cue, `${snapshot.runId}:intent:${commandId}`, `intent:${intent}`);
    }
    if (intent === 'set_manifest_item') return Object.hasOwn(safeObject(request.payload), 'items')
      ? setManifestItems(snapshot, request) : setManifestItem(snapshot, request);
    if (intent === 'sign_manifest') return signManifest(snapshot, request);
    if (intent === 'clear_manifest_signature') return clearManifestSignature(snapshot, request);
    if (intent === 'set_boardbook_time') return setBoardBookTime(snapshot, request);
    if (intent === 'replace_equipment') return replaceEquipment(snapshot, request);
    if (intent === 'submit_compliance_evidence') return submitComplianceEvidence(snapshot, request);
    if (intent === 'debug_force_compliance') {
      if (snapshot.state.workflows.complianceInspection.selected === true) return noopResult(authorityManager, snapshot);
      if (['end_unloading', 'end_ready'].includes(snapshot.state.phase)) {
        const sample = observations.groundTelemetry;
        if (!sample || !Number.isFinite(sample.observedAt) || now() - sample.observedAt < 0
            || now() - sample.observedAt > 5000 || sample.simPaused === true || sample.inMenuOrMap === true
            || sample.onGround !== true || !Number.isFinite(sample.gsKts) || sample.gsKts < 0 || sample.gsKts > 2) {
          return errorResult('manifest_ground_handling_required');
        }
      }
      return submitEvent(snapshot, 'COMPLIANCE_DEBUG_FORCED', {},
        `${snapshot.runId}:intent:${commandId}`, 'intent:debug_force_compliance');
    }
    if (intent === 'request_pax_interaction') {
      const action = cleanString(safeObject(request.payload).action, 40).toLowerCase();
      if(action==='load' && snapshot.bushRecipe?.kind==='pickup_return' && snapshot.state.manifest.items.some(i=>i.id===request.payload?.itemId && i.pickupLocation==='target' && i.itemType==='passenger')) {
        return submitEvent(snapshot,'BUSH_PICKUP_BOARDING_REQUESTED',{itemId:request.payload.itemId,position:observations.lastPosition},`${snapshot.runId}:intent:${commandId}`,'intent:bush_pickup_boarding');
      }
      if (action === 'load' || action === 'unload') return setManifestItem(snapshot, request, true);
      if (action !== 'deboard') return errorResult('mission_pax_interaction_not_migrated', { view: snapshot.view });
      const deboardingPending = snapshot.state.effects.some(effect => (
        effect.type === 'scene.deboarding' && effect.status === 'requested'
      ));
      if (deboardingPending) return noopResult(authorityManager, snapshot, { pending: true });
      return submitEvent(
        snapshot,
        'PAX_DEBOARDING_REQUESTED',
        { position: observations.lastPosition },
        `${snapshot.runId}:intent:${commandId}`,
        'intent:request_pax_interaction:deboard'
      );
    }
    const eventType = INTENT_EVENT_TYPES[intent];
    if (!eventType) return errorResult('mission_intent_not_supported');
    if (eventType === 'UNLOAD_CONFIRMED' && snapshot.state.flags.unloadConfirmed) {
      return noopResult(authorityManager, snapshot, { confirmed: true });
    }
    if (eventType === 'CLOSE_REQUESTED' && snapshot.state.phase === 'closing') {
      return noopResult(authorityManager, snapshot, { closing: true });
    }
    const intentPayload = safeObject(request.payload);
    if (eventType === 'CLOSE_REQUESTED') {
      const farewellVoiceRecipe = farewellVoiceCore.normalizeRecipe(intentPayload.farewellVoiceRecipe);
      if (farewellVoiceRecipe && (!farewellVoiceRecipe.missionId || farewellVoiceRecipe.missionId === snapshot.missionId)) {
        observations.farewellVoiceRecipe = farewellVoiceRecipe;
      }
    }
    const rawPayloadContext = safeObject(intentPayload.payloadContext);
    const payloadContext = eventType === 'LOAD_CONFIRMATION_REQUESTED' && (
      Number.isFinite(Number(rawPayloadContext.fallbackPaxCount))
      || Number.isFinite(Number(rawPayloadContext.fallbackPaxWeightLbs))
    ) ? {
        fallbackPaxCount: Math.max(0, Math.min(6, Math.round(Number(rawPayloadContext.fallbackPaxCount) || 0))),
        fallbackPaxWeightLbs: Math.max(1, Math.round(Number(rawPayloadContext.fallbackPaxWeightLbs) || 180))
      } : null;
    const eventPayload = ['LOAD_CONFIRMATION_REQUESTED', 'PICKUP_CONFIRMED', 'UNLOAD_CONFIRMED'].includes(eventType)
      ? {
          manifest: snapshot.state.manifest,
          ...(payloadContext ? { payloadContext } : {})
        }
      : (eventType === 'CARGO_WINDOW_OPENED' ? { mode: ['load', 'unload', 'pickup', 'equipment'].includes(intentPayload.mode) ? intentPayload.mode : 'load' }
        : eventType === 'PREPARE_REQUESTED' ? { syncInitialPayload: options.syncInitialPayload === true }
        : eventType === 'CLOSE_REQUESTED' ? { position: observations.lastPosition }
        : (eventType === 'MISSION_STARTED' ? {
            arrivalScene: snapshot.bushRecipe?.kind!=='pickup_return' && !!executionEffectPlan()?.effects?.['scene.arrival'],
            ...(snapshot.recipe === 'poi' ? { targetScene: !!executionEffectPlan()?.effects?.['scene.target']?.command, smokeScene: !!executionEffectPlan()?.effects?.['smoke.spawn']?.command } : {})
          } : {}));
    return submitEvent(
      snapshot,
      eventType,
      eventPayload,
      `${snapshot.runId}:intent:${commandId}`,
      `intent:${intent}`
    );
  };

  const applySystemEvent = (request = {}) => {
    const type = cleanString(request.type, 100).toUpperCase().replace(/[\s.-]+/g, '_');
    const sourceEventId = cleanString(request.eventId || request.id, 160);
    if (!SYSTEM_EVENT_TYPES.has(type)) return errorResult('mission_system_event_not_allowed');
    if (!sourceEventId) return errorResult('mission_system_event_id_required');
    const validated = validateSnapshot(request);
    if (!validated.ok) return validated;
    const snapshot = validated.snapshot;
    const normalizedEventId = `${snapshot.runId}:system:${sourceEventId}`;
    if (snapshot.state.processedEventIds.includes(normalizedEventId)) {
      return {
        ok: true,
        status: 'noop',
        duplicate: true,
        sideEffect: false,
        executionAuthority: 'tracker',
        activeRun: authorityManager.getActiveRun(),
        view: snapshot.view
      };
    }
    if (['BOARDING_SCENE_CONFIRMED', 'BOARDING_CONFIRMED'].includes(type) && snapshot.state.phase !== 'boarding') {
      return errorResult('mission_boarding_not_started', { view: snapshot.view });
    }
    const requiredEffectType = {
      BOARDING_SCENE_CONFIRMED: 'scene.boarding',
      BOARDING_CONFIRMED: 'voice.boarding',
      LOAD_CONFIRMED: 'payload.sync_before_start',
      PAX_DEBOARDING_CONFIRMED: 'scene.deboarding',
      FAREWELL_STARTED: 'scene.deboarding',
      FAREWELL_COMPLETED: 'voice.farewell',
      COMPLIANCE_INSPECTORS_WAITING: 'scene.compliance_visit',
      COMPLIANCE_REQUEST_COMPLETED: 'voice.compliance_request',
      COMPLIANCE_RESULT_COMPLETED: 'voice.compliance_result'
    }[type];
    if (requiredEffectType && !snapshot.state.effects.some(effect => (
      effect.type === requiredEffectType && effect.status === 'requested'
    ))) {
      return errorResult('mission_system_effect_not_pending', { requiredEffectType, view: snapshot.view });
    }
    if (type === 'COMPLIANCE_RELEASED' && !snapshot.state.effects.some(effect => (
      (effect.type === 'scene.compliance_visit' || effect.type === 'compliance.logical_release'
        || effect.type === 'scene.compliance_departure')
      && effect.status === 'requested'
    ))) {
      return errorResult('mission_system_effect_not_pending', {
        requiredEffectType: 'scene.compliance_visit|compliance.logical_release|scene.compliance_departure',
        view: snapshot.view
      });
    }
    if (type === 'MISSION_CLOSED' && snapshot.state.phase !== 'closing') {
      return errorResult('mission_close_not_requested', { view: snapshot.view });
    }
    const payload = type === 'APT_TRAINING_OBSERVED'
      ? {trainingTask:safeObject(request.payload?.trainingTask),voiceEffects:Array.isArray(request.payload?.voiceEffects)?request.payload.voiceEffects.slice(0,8):[]}
      : type === 'POI_TASK_OBSERVED'
      ? { poiTask: safeObject(request.payload?.poiTask), voiceEffects: Array.isArray(request.payload?.voiceEffects) ? request.payload.voiceEffects.slice(0, 8) : [] }
      : type === 'BUSH_VOICE_REQUESTED'
      ? { kind: cleanString(request.payload?.kind, 40), stage: cleanString(request.payload?.stage, 40),
          resolvedRecipe: boardingVoiceCore.normalizeRecipe(request.payload?.resolvedRecipe),
          bushMemory: bushPickupVoiceCore.normalizeMemory(request.payload?.bushMemory),
          triggerAt: Math.max(0, Number(request.payload?.triggerAt) || 0) }
      : ['BOARDING_SCENE_CONFIRMED', 'BOARDING_CONFIRMED', 'LOAD_CONFIRMED', 'PAX_DEBOARDING_CONFIRMED'].includes(type)
      ? { manifest: snapshot.state.manifest }
      : (type === 'COMPLIANCE_INSPECTORS_WAITING'
        ? { sceneFallback: safeObject(request.payload).sceneFallback === true }
        : (type === 'APT_FLIGHT_VOICE_REQUESTED'
          ? { ...(request.payload?.kind === 'bush_story' ? {
                narrativeKind: ['fixed','geo'].includes(request.payload.narrativeKind) ? request.payload.narrativeKind : '',
                fallbackText: cleanString(request.payload.fallbackText, 1200),
                geo: request.payload.narrativeKind === 'geo' ? safeObject(request.payload.geo) : null
              } : {}), ...(['pax_distress', 'cargo_distress'].includes(request.payload?.kind) ? {
                stage: ['queasy', 'sick', 'damaged', 'broken'].includes(request.payload.stage) ? request.payload.stage : '',
                ...(cleanString(request.payload.ttsStyle, 800) ? { ttsStyle: cleanString(request.payload.ttsStyle, 800) } : {})
              } : {}), ...(request.payload?.kind === 'landing_roll' ? {
                landing: { form: request.payload.landing?.form === 'comment' ? 'comment' : 'roll',
                  stage: ['soft', 'smooth', 'firm', 'hard'].includes(request.payload.landing?.stage) ? request.payload.landing.stage : '' },
                fallbackText: cleanString(request.payload.fallbackText, 600)
              } : {}), ...(request.payload?.kind === 'premature_taxi' ? {
                stage: ['taxi', 'taxi_again', 'airborne'].includes(request.payload.stage) ? request.payload.stage : '',
                phase: request.payload.phase === 'prepare' ? 'prepare' : 'boarding',
                speakerRole: request.payload.speakerRole === 'passenger' ? 'passenger' : 'dispatcher',
                fallbackText: cleanString(request.payload.fallbackText, 600),
                ...(cleanString(request.payload.ttsStyle, 800) ? { ttsStyle: cleanString(request.payload.ttsStyle, 800) } : {})
              } : {}), narrativeEventId: cleanString(request.payload?.narrativeEventId, 80), intent: cleanString(request.payload?.intent, 600), kind: cleanString(request.payload?.kind, 40), prompt: cleanString(request.payload?.prompt, 24000),
              label: cleanString(request.payload?.label, 120), debugDetail: cleanString(request.payload?.debugDetail, 1800),
              delayMs: Math.max(0, Math.min(2000, Number(request.payload?.delayMs) || 0)),
              triggerAt: Math.max(0, Number(request.payload?.triggerAt) || 0) }
          : (type === 'APT_APPROACH_VOICE_REQUESTED'
            ? { flightData: safeObject(request.payload?.flightData), weatherMismatchUsed: request.payload?.weatherMismatchUsed === true }
            : {})));
    return submitEvent(
      snapshot,
      type,
      payload,
      normalizedEventId,
      `system:${type.toLowerCase()}`
    );
  };

  const resetObservationIfNeeded = snapshot => {
    const runKey = `${snapshot.missionId}:${snapshot.runId}`;
    if (observations.runKey === runKey) return;
    observations.runKey = runKey;
    observations.parkedBeforeSuspend = false;
    observations.preflightObservedAt = -1;
    observations.paxPreflightTelemetry = null;
    observations.bushTelemetry = null;
    observations.groundTelemetry = null;
    observations.airborneCandidateAt = null;
    observations.groundStillCandidateAt = null;
    const persisted = typeof authorityManager.getExecutionRuntimeContext === 'function'
      ? authorityManager.getExecutionRuntimeContext({ missionId: snapshot.missionId, runId: snapshot.runId })
      : null;
    observations.flightRecorder = flightRecorderCore.createState(persisted?.flightRecorder);
    observations.arrivalFlightRecord = persisted?.arrivalFlightRecord || null;
    observations.arrivalWeather = persisted?.arrivalWeather || null;
    observations.missionFlightRecord = persisted?.missionFlightRecord || null;
    observations.lastFinalizedSegmentStartTs = Math.max(0, Number(persisted?.lastFinalizedSegmentStartTs || 0)) || null;
    observations.segmentDepartureLabel = cleanString(persisted?.segmentDepartureLabel, 180) || null;
    observations.recorderLowSpeedSince = Math.max(0, Number(persisted?.recorderLowSpeedSince || 0)) || null;
    observations.flightVoiceState = persisted?.flightVoiceState || {};
    observations.comfort = persisted?.comfort || null;
    observations.comfortContext = authorityManager.getExecutionComfortContext?.() || {};
    observations.cargoObjectRevision = Number(persisted?.cargoObjectRevision) || 0;
    observations.latestTelemetry = persisted?.latestTelemetry || null;
    observations.latestDestination = persisted?.latestDestination || null;
    observations.lastPosition = observations.latestTelemetry
      && finite(observations.latestTelemetry.lat) != null
      && finite(observations.latestTelemetry.lon) != null
      ? {
          lat: finite(observations.latestTelemetry.lat),
          lon: finite(observations.latestTelemetry.lon),
          altFt: finite(observations.latestTelemetry.altFt),
          hdg: finite(observations.latestTelemetry.hdg)
        }
      : null;
    observations.farewellVoiceRecipe = null;
    observations.lastGpsTick = null;
    observations.smoothedVsFpm = 0;
    observations.runtimeContextPersistedAt = Math.max(0, Number((snapshot.recipe === 'poi' ? persisted?.latestTelemetry?.observedAt : persisted?.updatedAt) || 0));
    if (snapshot.recipe === 'poi' && persisted) {
      observations.flightRecorder.pauseActive = true;
      observations.flightRecorder.startCandidateSince = 0;
      observations.recorderLowSpeedSince = null;
    }
  };

  const updateAppTelemetrySmoothing = sample => {
    const observedAt = Math.max(0, Math.round(finite(sample.observedAt, now())));
    const lat = finite(sample.lat);
    const lon = finite(sample.lon != null ? sample.lon : sample.lng);
    const altFt = finite(sample.altFt);
    if (lat == null || lon == null || altFt == null) return observations.smoothedVsFpm;
    const previous = observations.lastGpsTick;
    if (!previous) {
      observations.lastGpsTick = { observedAt, lat, lon, altFt };
      return observations.smoothedVsFpm;
    }
    const dtSec = (observedAt - previous.observedAt) / 1000;
    if (dtSec > 1) {
      const verticalSpeed = ((altFt - previous.altFt) / dtSec) * 60;
      observations.smoothedVsFpm = observations.smoothedVsFpm === 0
        ? verticalSpeed
        : observations.smoothedVsFpm * 0.7 + verticalSpeed * 0.3;
      observations.lastGpsTick = { observedAt, lat, lon, altFt };
    }
    return observations.smoothedVsFpm;
  };

  // Pax-Ausguck: Verkehr kommt mit der Telemetrie (sample.paxTraffic, vom Tracker vorgefiltert
  // und auf jetzt hochgerechnet). Gemeldet wird nur im Flug, mit Pax, wenn er gerade reden darf
  // und keine andere Flugansage wartet.
  let paxTrafficSpeechPending = false;
  const observePaxTraffic = (snapshot, sample, observedAt) => {
    try {
      const traffic = sample.paxTraffic;
      if (!traffic || typeof traffic !== 'object' || !snapshot) return;
      observations.paxTrafficLatest = { runId: snapshot.runId, at: observedAt, contacts: Array.isArray(traffic.contacts) ? traffic.contacts : [] };
      const telemetry = observations.latestTelemetry || {};
      const flightState = paxIntentCore.flightState(snapshot.state, telemetry, observations.latestDestination || {});
      if (observations.paxTrafficContext?.runId !== snapshot.runId) {
        const context = authorityManager.getExecutionPaxQueryContext?.() || {};
        observations.paxTrafficContext = { runId: snapshot.runId, hasPassenger: context.hasPassenger === true };
      }
      const ready = observations.paxTrafficContext.hasPassenger
        && (flightState === 'enroute' || flightState === 'approach')
        && telemetry.simPaused !== true && telemetry.inMenuOrMap !== true
        && snapshot.view.allowedActions.includes('pax_weather')
        && !snapshot.state.effects.some(effect => effect.type === 'voice.flight' && effect.status === 'requested')
        && !paxGuard.silent(snapshot.runId);
      const sighting = trafficSpotter.observe({ runId: snapshot.runId, t: observedAt, ready,
        own: { lat: telemetry.lat, lon: telemetry.lon, altFt: telemetry.altFt, hdg: telemetry.hdg, onGround: telemetry.onGround,
          inCloud: telemetry.inCloud, visKm: telemetry.visKm },
        contacts: Array.isArray(traffic.contacts) ? traffic.contacts : [], alerting: Array.isArray(traffic.alerting) ? traffic.alerting : [] });
      if (!sighting) return;
      const context = authorityManager.getExecutionPaxQueryContext?.() || {};
      const cue = paxIntentCore.renderTrafficSighting(sighting, context, { flightData: telemetry, destination: observations.latestDestination || {}, route: paxRouteFacts(),
        comfortSummary: observations.comfort?.summary || null, ...nauseaFacts(false), now: now(), conversation: snapshot.state?.voice?.paxConversation || [] }, flightState);
      if (!cue) return;
      const result = submitEvent(snapshot, 'APT_FLIGHT_VOICE_REQUESTED', cue, `${snapshot.runId}:pax-traffic:${sighting.id}:${Math.round(observedAt)}`, 'telemetry:pax_traffic_sighting');
      if (result?.ok) paxTrafficSpeechPending = true;
      log(`PAX_TRAFFIC sighting clock=${sighting.clock} rel=${sighting.relDeg} nm=${sighting.distNm} alt=${sighting.relation} watching=${sighting.watching} ok=${result?.ok === true}`);
    } catch (error) {
      log(`PAX_TRAFFIC error=${cleanString(error?.message, 120)}`);
    }
  };

  // Such-Aktion: Kartensuche starten (Umgebungsspeicher wartet auf laufende Kachel-Abrufe), nie werfen.
  const startLookup = (position, request) => {
    const startedAt = now();
    return Promise.resolve().then(() => landscapeLookup(position, request))
      .catch(() => null)
      .then(found => ({ request, found: found && typeof found === 'object' ? found : { status: 'failed', features: [] }, ms: now() - startedAt }));
  };
  const LOOK_MAX_AGE_MS = 30000;
  const GROUND_VIEW_NM = 2;
  // Antwort der Such-Aktion (v690): Die KI hat nur entschieden hinauszuschauen (stumm, kein Fuellsatz);
  // jetzt beantwortet der Pax die Frage mit den Kartentreffern - als einzige gesprochene Antwort.
  const answerLookOutside = (snapshot, row, source) => {
    if (observations.paxLookAnswered?.runId !== snapshot.runId) observations.paxLookAnswered = { runId: snapshot.runId, ids: new Set() };
    if (observations.paxLookAnswered.ids.has(row.effectId)) return;
    observations.paxLookAnswered.ids.add(row.effectId);
    const pending = observations.paxLook;
    const stale = () => !pending || pending.runId !== snapshot.runId || pending.seq !== observations.paxQuestionSeq;
    if (stale() || pending.question !== row.question) { log('PAX_LANDSCAPE by=ai status=dropped reason=newer_question'); return; }
    observations.paxLook = null;
    if (now() - pending.at > LOOK_MAX_AGE_MS) { log('PAX_LANDSCAPE by=ai status=dropped reason=too_old'); return; }
    const sample = observations.latestTelemetry || {};
    (pending.prefetch || startLookup({ lat: sample.lat, lon: sample.lon, hdg: sample.hdg }, pending.request)).then(({ request, found, ms }) => {
      const current = authorityManager.getExecutionSnapshot();
      if (!current || current.runId !== snapshot.runId) return;
      if (pending.seq !== observations.paxQuestionSeq) { log('PAX_LANDSCAPE by=ai status=dropped reason=newer_question'); return; }
      const telemetry = observations.latestTelemetry || {};
      const position = { lat: telemetry.lat, lon: telemetry.lon, hdg: telemetry.hdg };
      const features = Array.isArray(found.features) ? found.features : [];
      // Am Boden (Testflug 07./08.12.2026: „von hier oben …“ bei 0 kt) sieht der Pax nur, was nah ist; weiter
      // Entferntes nennt die Beschreibung als „hinter dem Flugplatz, von hier unten nicht zu sehen“.
      const onGround = telemetry.onGround === true;
      const nearCount = features.filter(f => !(Number(f?.distanceNm) > GROUND_VIEW_NM)).length;
      // partial: einige Kacheln fehlen noch, die vorhandenen Treffer zaehlen trotzdem.
      const status = found.status === 'ok' || (found.status === 'partial' && features.length) ? 'ok' : 'failed';
      const landscape = paxLandscapeCore.describe(request, features, status, position, onGround ? { groundViewNm: GROUND_VIEW_NM } : {});
      log(`PAX_LANDSCAPE by=ai from=${source} dir=${request.direction || '-'}${request.clock || ''} kinds=${request.kinds.length} status=${found.status} hits=${features.length}${onGround ? ` near=${nearCount}` : ''} ms=${ms}`);
      const context = authorityManager.getExecutionPaxQueryContext?.() || {};
      const flightState = paxIntentCore.flightState(current.state, telemetry, observations.latestDestination || {});
      const cue = paxIntentCore.renderFreeQuestion(row.question, context, { flightData: telemetry, destination: observations.latestDestination || {}, route: paxRouteFacts(),
        comfortSummary: observations.comfort?.summary || null, ...nauseaFacts(false), landscape, landscapeFeatures: features,
        now: now(), conversation: current.state?.voice?.paxConversation || [], lookFollowUp: true, spoken: pending.spoken === true,
        notes: paxNotes.list(snapshot.runId) }, flightState);
      if (!cue) { log('PAX_LANDSCAPE by=ai status=dropped reason=not_available'); return; }
      const result = submitEvent(current, 'APT_FLIGHT_VOICE_REQUESTED', { ...cue, afterEffectId: row.effectId }, `${snapshot.runId}:look:${row.effectId}`, 'intent:pax_look_outside');
      if (result?.ok) {
        if (typeof options.onPaxSpeechQueued === 'function') options.onPaxSpeechQueued();
        else paxTrafficSpeechPending = true; // Rueckfall: naechster Telemetrie-Takt (takePaxTrafficSighting)
      }
    }).catch(error => log(`PAX_LANDSCAPE by=ai error=${cleanString(error?.message, 120)}`));
  };

  // Gezielte Blicke in unsere Daten (Katalog PAX_LOOKUPS, v698/v699): Die KI hat nur entschieden nachzusehen
  // (stumm); jetzt antwortet der Pax mit den Daten als einzige gesprochene Antwort. Daten nur aus dem, was der
  // Pilot selbst sieht: Manifest, Missionsmenue (EFB-Ansicht), Funk-Liste aus dem Radio-Menue des EFB.
  // Feldtest 11.12.2026: unter Last kam die Entscheidung 64 s nach der Frage; der Fuellsatz lief, die Antwort wurde
  // verworfen. Bis 2 min nach der Frage wird deshalb noch geantwortet (neuere Fragen verdraengen weiter sofort).
  const LOOKUP_MAX_AGE_MS = 120000;
  const getPaxRadioList = typeof options.getPaxRadioList === 'function' ? options.getPaxRadioList : () => null;
  function paxLookupData(id, current) {
    try {
      if (id === 'check_manifest') {
        const items = Array.isArray(current?.state?.manifest?.items) ? current.state.manifest.items : [];
        return items.some(item => String(item?.itemType || '').toLowerCase() !== 'passenger') ? paxDataPoolsCore.manifestPool(items) : '';
      }
      if (id === 'check_mission_status') {
        const run = authorityManager.getActiveRun?.({ includeBundle: true });
        if (!run || run.runId !== current?.runId) return '';
        const control = authorityManager.getPublicSnapshot?.()?.execution || null;
        return paxLookups.missionStatusText(missionViewCore.projectTrackerEfbMissionView(run, null, null, control));
      }
      if (id === 'check_fuel') return paxTasks.fuelText(current);
      if (id === 'check_nearest') {
        // Richtung und Entfernung von der aktuellen Position und Flugrichtung aus (Lage nur im Speicher).
        return paxLookups.nearestText(observations.paxRadioList, observations.latestTelemetry || {});
      }
      if (id === 'check_radio') {
        const list = observations.paxRadioList;
        // Frequenz am naechsten Wegpunkt steht mit dabei, wenn die Route bekannt ist (v700).
        const route = paxRouteFacts();
        const next = route && route.nextFreq && Number(route.crossTrackNm) <= paxIntentCore.ROUTE_OFF_NM
          ? { name: route.nextName, frequency: route.nextFreq } : null;
        return paxLookups.radioListUsable(list, now()) ? paxLookups.radioListText(list, { next }) : '';
      }
    } catch (error) { log(`PAX_LOOKUP id=${id} error=${cleanString(error?.message, 120)}`); }
    return '';
  }
  const answerLookup = (snapshot, row, id) => {
    if (observations.paxLookupAnswered?.runId !== snapshot.runId) observations.paxLookupAnswered = { runId: snapshot.runId, ids: new Set() };
    if (observations.paxLookupAnswered.ids.has(row.effectId)) return;
    observations.paxLookupAnswered.ids.add(row.effectId);
    const pending = observations.paxLookup;
    if (!pending || pending.runId !== snapshot.runId || pending.seq !== observations.paxQuestionSeq || pending.question !== row.question) {
      log(`PAX_LOOKUP id=${id} status=dropped reason=newer_question`); return;
    }
    observations.paxLookup = null;
    if (now() - pending.at > LOOKUP_MAX_AGE_MS) { log(`PAX_LOOKUP id=${id} status=dropped reason=too_old`); return; }
    const current = authorityManager.getExecutionSnapshot();
    if (!current || current.runId !== snapshot.runId) return;
    const data = paxLookupData(id, current);
    const telemetry = observations.latestTelemetry || {};
    const context = authorityManager.getExecutionPaxQueryContext?.() || {};
    const flightState = paxIntentCore.flightState(current.state, telemetry, observations.latestDestination || {});
    // Ohne Daten (inzwischen weg) antwortet der Pax ehrlich, dass dort nichts steht.
    const cue = paxIntentCore.renderFreeQuestion(row.question, context, { flightData: telemetry, destination: observations.latestDestination || {}, route: paxRouteFacts(),
      comfortSummary: observations.comfort?.summary || null, ...nauseaFacts(false),
      lookup: { id, data: data || 'Dort steht dazu gerade nichts.' },
      now: now(), conversation: current.state?.voice?.paxConversation || [], spoken: pending.spoken === true,
      notes: paxNotes.list(snapshot.runId) }, flightState);
    log(`PAX_LOOKUP id=${id} ok=${cue ? 1 : 0} chars=${data.length}`);
    if (!cue) return;
    // Abgespielt nach dem Fuellsatz der Entscheidung (v702).
    const result = submitEvent(current, 'APT_FLIGHT_VOICE_REQUESTED', { ...cue, afterEffectId: row.effectId }, `${snapshot.runId}:lookup:${row.effectId}`, `intent:pax_${id}`);
    if (result?.ok) {
      if (typeof options.onPaxSpeechQueued === 'function') options.onPaxSpeechQueued();
      else paxTrafficSpeechPending = true;
    }
  };

  // Intercom Variante B: Aktionen aus freien Antworten (state.voice.paxConversation[].actions) einmal anwenden.
  const applyPaxConversationActions = (snapshot) => {
    try {
      if (!snapshot?.runId) return;
      const rows = Array.isArray(snapshot.state?.voice?.paxConversation) ? snapshot.state.voice.paxConversation : [];
      if (observations.paxActionsHandled?.runId !== snapshot.runId) {
        // Beim ersten Blick auf einen Lauf (auch nach Neustart) gelten alte Antworten als erledigt.
        observations.paxActionsHandled = { runId: snapshot.runId, ids: new Set(rows.map(row => row.effectId)) };
        return;
      }
      for (const row of rows) {
        if (!row?.effectId || observations.paxActionsHandled.ids.has(row.effectId)) continue;
        observations.paxActionsHandled.ids.add(row.effectId);
        const actions = Array.isArray(row.actions) ? row.actions : [];
        if (actions.includes('watch_airspace')) { trafficSpotter.watch(snapshot.runId, now()); log('PAX_TRAFFIC watch=on minutes=10 by=free'); }
        if (actions.includes('remember')) {
          const added = paxNotes.add(snapshot.runId, { question: row.question, answer: row.answer, at: row.at });
          log(`PAX_NOTES add ok=${added.ok ? 1 : 0} count=${added.count}`);
        }
      }
    } catch (error) {
      log(`PAX_ACTIONS error=${cleanString(error?.message, 120)}`);
    }
  };

  // Geplante Aufgaben (docs/Pax Tasks.md): Engine und Takt hier; Ablage lokal, nie im Log.
  const paxTasks = createPaxTasksRuntime({
    log, now,
    store: options.paxTasks && typeof options.paxTasks.load === 'function' ? options.paxTasks
      : createPaxTasksStore({ directory: options.paxTasksDirectory || options.paxNotesDirectory }),
    tunePaxRadio: typeof options.tunePaxRadio === 'function' ? options.tunePaxRadio : null,
    surroundings, offerStandby: missionIntercomV2,
    airspaceAhead: options.airspaceAhead && typeof options.airspaceAhead.check === 'function' ? options.airspaceAhead : null,
    // Vor dem Start (Pax sitzt, Mission noch nicht gestartet) laufen Timer und Tankanzeige mit der Bodentelemetrie
    // (User 11.12.2026); der Flugschreiber bekommt sie weiterhin nicht.
    telemetry: () => observations.latestTelemetry || observations.paxPreflightTelemetry || {},
    route: () => ({ plan: routeState.plan, facts: paxRouteFacts() }),
    destination: () => observations.latestDestination || {},
    context: () => authorityManager.getExecutionPaxQueryContext?.() || {},
    flightState: snapshot => paxIntentCore.flightState(snapshot.state, observations.latestTelemetry || {}, observations.latestDestination || {}),
    situation: (snapshot, flightState) => paxIntentCore.situation(authorityManager.getExecutionPaxQueryContext?.() || {}, { flightData: observations.latestTelemetry || {},
      destination: observations.latestDestination || {}, route: paxRouteFacts(), comfortSummary: observations.comfort?.summary || null, ...nauseaFacts(false), now: now(),
      conversation: snapshot.state?.voice?.paxConversation || [] }, flightState, { withRoute: true }),
    lookupData: (id, snapshot) => paxLookupData(id, snapshot) || '',
    radioList: () => (paxLookups.radioListUsable(observations.paxRadioList, now()) ? observations.paxRadioList : null),
    pickFrequency: (list, station) => {
      const route = paxRouteFacts();
      return paxLookups.pickStandbyFrequency(list, station, { next: route && route.nextFreq ? { name: route.nextName, frequency: route.nextFreq } : null });
    },
    canSpeak: snapshot => {
      const telemetry = observations.latestTelemetry || observations.paxPreflightTelemetry || {};
      const open = (snapshot.state.flags?.active === true && snapshot.view.allowedActions.includes('pax_weather'))
        || paxIntentCore.boardedTalkOpen(snapshot.state);
      return (authorityManager.getExecutionPaxQueryContext?.() || {}).hasPassenger === true
        && telemetry.simPaused !== true && telemetry.inMenuOrMap !== true && open
        && !snapshot.state.effects.some(effect => effect.type === 'voice.flight' && effect.status === 'requested')
        && !paxGuard.silent(snapshot.runId);
    },
    submit: (snapshot, cue, eventId, reason) => {
      const fresh = authorityManager.getExecutionSnapshot();
      return fresh && fresh.runId === snapshot.runId ? submitEvent(fresh, 'APT_FLIGHT_VOICE_REQUESTED', cue, eventId, reason) : { ok: false };
    },
    speechQueued: () => { if (typeof options.onPaxSpeechQueued === 'function') options.onPaxSpeechQueued(); else paxTrafficSpeechPending = true; },
    hadAirborne: () => observations.flightRecorder?.hadAirbornePhase === true
  });

  let landingApproachCandidate = false;
  // Pax-Notizen am Missionsende loeschen: nur beim Wechsel von „Lauf aktiv“ zu „kein Lauf“ in diesem Prozess,
  // nie beim Start (ein Tracker-Neustart mitten im Flug stellt den Lauf erst wieder her).
  let paxNotesRunSeen = false;
  const clearPaxNotesAfterMission = () => {
    let active = false;
    try { active = Boolean(authorityManager.getExecutionSnapshot()?.runId); } catch (_) {}
    if (active) { paxNotesRunSeen = true; return; }
    if (!paxNotesRunSeen) return;
    paxNotesRunSeen = false;
    paxNotes.clear();
    paxTasks.clear();
    log('PAX_NOTES cleared reason=mission_end');
  };

  const observeTelemetry = (sample = {}) => {
    landingApproachCandidate = false;
    const validated = validateSnapshot(sample);
    if (!validated.ok) return validated;
    let snapshot = validated.snapshot;
    resetObservationIfNeeded(snapshot);
    // Keep evidence for simulator disconnect only. Ordinary ground actions still
    // lose their authorization as soon as the live ground sample is invalid.
    const paused = sample.simPaused === true || sample.inMenuOrMap === true;
    const missing = !Number.isFinite(sample.observedAt) || typeof sample.onGround !== 'boolean'
      || !Number.isFinite(sample.gsKts);
    const moving = sample.onGround === false || sample.gsKts > GROUND_STILL_MAX_GS_KTS
      || sample.gsKts < 0 || sample.slewActive || sample.slewMode || sample.isSlewActive;
    if (moving || (!paused && !missing)) observations.parkedBeforeSuspend = false;
    else if (snapshot.state.flags.groundStill && ['end_ready', 'end_unloading'].includes(snapshot.state.phase)) {
      observations.parkedBeforeSuspend = snapshot.state.bushTask ? snapshot.state.bushTask.canEndHere === true
        : snapshot.state.poiLifecycle ? snapshot.state.poiLifecycle.canEndHere === true
        : observations.latestDestination?.atDestination === true;
    }
    if (typeof sample.observedAt !== 'number' || !Number.isFinite(sample.observedAt)) {
      observations.groundTelemetry = { observedAt: NaN };
      observations.bushTelemetry = null;
      if (snapshot.state.flags.started && snapshot.state.flags.groundStill) {
        return submitEvent(snapshot, 'GROUND_HANDLING_INVALIDATED', {},
          `${snapshot.runId}:ground-invalid:${snapshot.executionRevision + 1}`, 'telemetry:ground_handling_invalid');
      }
      return { ok: true, status: 'ignored', reason: 'ground_telemetry_invalid', sideEffect: false };
    }
    const previousGroundSample = observations.groundTelemetry;
    if (Number.isFinite(previousGroundSample?.observedAt)
        && sample.observedAt <= previousGroundSample.observedAt) {
      return { ok: true, status: 'ignored', reason: 'ground_telemetry_stale', sideEffect: false };
    }
    if (typeof sample.observedAt === 'number' && Number.isFinite(sample.observedAt)
        && (!Number.isFinite(previousGroundSample?.observedAt) || sample.observedAt > previousGroundSample.observedAt)) {
      observations.groundTelemetry = { ...sample };
      const safeGround = sample.onGround === true && typeof sample.gsKts === 'number'
        && Number.isFinite(sample.gsKts) && sample.gsKts >= 0 && sample.gsKts <= 2
        && sample.simPaused !== true && sample.inMenuOrMap !== true;
      if (snapshot.state.flags.started && snapshot.state.flags.groundStill && !safeGround) {
        const invalidated = submitEvent(snapshot, 'GROUND_HANDLING_INVALIDATED', {},
          `${snapshot.runId}:ground-invalid:${snapshot.executionRevision + 1}`, 'telemetry:ground_handling_invalidated');
        if (!invalidated.ok) return invalidated;
        snapshot = current();
      }
      const manifest = executionCore.normalizeManifest(snapshot.state.manifest);
      const changed = manifestCore.reconcileOffboardEquipment(manifest, {
        now: now(), departed: sample.onGround === false && now() - sample.observedAt >= 0 && now() - sample.observedAt <= 5000,
        beforeDeparture: !snapshot.state.flags.started && now() - sample.observedAt >= 0 && now() - sample.observedAt <= 5000,
        loadConfirmed: snapshot.state.phase === 'boarded' && snapshot.state.flags.loadConfirmed === true,
        position: { lat: sample.lat, lon: sample.lon },
        simPaused: sample.simPaused, inMenuOrMap: sample.inMenuOrMap
      });
      if (changed.length) {
        const applied = submitEvent(snapshot, 'CARGO_STATE_CHANGED', { manifest },
          `${snapshot.runId}:equipment-lost:${snapshot.executionRevision + 1}`, 'telemetry:equipment_left_behind');
        if (!applied.ok) return applied;
        snapshot = current();
      }
    }
    if (snapshot.bushRecipe) {
      const prior=observations.bushTelemetry;
      if (prior && Number.isFinite(sample.observedAt) && sample.observedAt<=prior.observedAt) return {ok:true,status:'ignored',reason:'bush_telemetry_stale'};
      const valid=['observedAt','lat','lon','gsKts'].every(k=>typeof sample[k]==='number' && Number.isFinite(sample[k]))
        && Math.abs(sample.lat)<=90 && Math.abs(sample.lon)<=180 && typeof sample.onGround==='boolean' && sample.gsKts>=0;
      observations.bushTelemetry={...sample,valid,parkingBrake:sample.parkingBrake===true || sample.parkingBrake===1};
      if (!valid) {
        observations.airborneCandidateAt=null;observations.groundStillCandidateAt=null;
        return {ok:true,status:'ignored',reason:'bush_telemetry_invalid'};
      }
    }
    if (!snapshot.state.flags.started && !snapshot.state.flags.closed) {
      // Cloud seeds deliberately contain no live flight data. Observe ground
      // safety before start without feeding the flight recorder or task logic.
      const at = typeof sample.observedAt === 'number' ? sample.observedAt : NaN;
      if (!Number.isFinite(at) || at <= (observations.preflightObservedAt || -1)) {
        return { ok: true, status: 'ignored', reason: 'preflight_telemetry_stale', sideEffect: false };
      }
      observations.preflightObservedAt = at;
      observations.lastPosition = typeof sample.lat === 'number' && typeof sample.lon === 'number'
        && Number.isFinite(sample.lat) && Number.isFinite(sample.lon)
        && Math.abs(sample.lat) <= 90 && Math.abs(sample.lon) <= 180
        ? { lat: sample.lat, lon: sample.lon, altFt: finite(sample.altFt), hdg: finite(sample.hdg) } : null;
      const onGround = typeof sample.onGround === 'boolean' ? sample.onGround : null;
      // Nur fuer Pax-Aufgaben und Tankanzeige vor dem Start (keine Flugdaten, kein Recorder).
      observations.paxPreflightTelemetry = { observedAt: at, onGround, gsKts: finite(sample.gsKts), altFt: finite(sample.altFt),
        lat: finite(sample.lat), lon: finite(sample.lon), simPaused: sample.simPaused === true, inMenuOrMap: sample.inMenuOrMap === true,
        simLocalTimeSeconds: finite(sample.simLocalTimeSeconds), fuelWeightLbs: finite(sample.fuelWeightLbs), fuelTotalGallons: finite(sample.fuelTotalGallons),
        fuelWeightPerGallonLbs: finite(sample.fuelWeightPerGallonLbs), fuelDensityLbsPerGal: finite(sample.fuelDensityLbsPerGal),
        fuelCapacityGal: finite(sample.fuelCapacityGal), fuelLeftGal: finite(sample.fuelLeftGal), fuelRightGal: finite(sample.fuelRightGal),
        fuelLeftCapacityGal: finite(sample.fuelLeftCapacityGal), fuelRightCapacityGal: finite(sample.fuelRightCapacityGal) };
      paxTasks.observe(snapshot, at);
      const groundStill = onGround === true && typeof sample.gsKts === 'number'
        && Number.isFinite(sample.gsKts) && sample.gsKts >= 0 && sample.gsKts <= GROUND_STILL_MAX_GS_KTS
        && sample.simPaused !== true && sample.inMenuOrMap !== true;
      if (snapshot.state.flags.onGround === onGround && snapshot.state.flags.groundStill === groundStill) {
        return { ok: true, status: 'noop', sideEffect: false };
      }
      return submitEvent(snapshot, 'PREFLIGHT_GROUND_OBSERVED', { onGround, groundStill },
        `${snapshot.runId}:preflight-ground:${snapshot.executionRevision + 1}`, 'telemetry:preflight_ground');
    }
    const poiRecipe = snapshot.recipe === 'poi' ? authorityManager.getExecutionPoiRecipe?.() : null;
    const fullPoi = poiRuntime.hasLifecycle(poiRecipe);
    // Ground speed is optional for airborne training; it remains required for
    // ground actions and every other POI family. Never substitute IAS for GS.
    const requiredPoiFields = poiRuntime.isTrainingRecipe(poiRecipe) && sample.onGround === false
      ? ['observedAt', 'lat', 'lon', 'altFt'] : ['observedAt', 'lat', 'lon', 'altFt', 'gsKts'];
    if (fullPoi && sample.simPaused !== true && sample.inMenuOrMap !== true
        && (!requiredPoiFields.every(key => typeof sample[key] === 'number' && Number.isFinite(sample[key]))
            || Math.abs(sample.lat) > 90 || Math.abs(sample.lon) > 180
            || (observations.latestTelemetry && sample.observedAt <= observations.latestTelemetry.observedAt))) {
      return { ok: true, status: 'ignored', reason: 'poi_telemetry_invalid_or_stale', sideEffect: false };
    }
    const smoothedVsFpm = updateAppTelemetrySmoothing(sample);
    if (!snapshot.state.flags.started || snapshot.state.flags.closed) {
      return errorResult('mission_telemetry_not_active', { view: snapshot.view });
    }
    const observedAt = Math.max(0, Math.round(finite(sample.observedAt, now())));
    const onGround = typeof sample.onGround === 'boolean' ? sample.onGround : null;
    const gsKts = Math.max(0, finite(sample.gsKts, Number.POSITIVE_INFINITY));
    let destination = locationCore.resolveAptDestination(fullPoi ? { missionTarget: poiRecipe.home } : snapshot.location, {
      lat: sample.lat,
      lon: sample.lon != null ? sample.lon : sample.lng
    });
    if (onGround == null) return errorResult('mission_telemetry_on_ground_required', { view: snapshot.view });
    // After a resumed interruption (teleport, air start, reload) the aircraft
    // settles for a moment: no comfort or cargo stress from that ride.
    const stressGrace = observedAt < (observations.stressGraceUntil || 0);
    const stressSample = stressGrace ? { ...sample, bankDeg: null, gForce: null, touchdownFpm: null } : sample;
    // Persist with the existing runtime checkpoint; do not create per-sample events.
    if (!stressGrace && sample.simPaused !== true && sample.inMenuOrMap !== true
        && !snapshot.state.flags.closingPending && !snapshot.state.flags.farewellStarted
        && observedAt > (observations.comfort?.observedAt || 0)) {
      const context = observations.comfortContext;
      const hasPassenger = context.hasPassenger || snapshot.state.manifest.items.some(item => item.itemType === 'passenger');
      const cargoOnly = comfortCore.evaluate(null, null, context, observedAt).cargoFocus;
      if (hasPassenger || cargoOnly) {
        const previousNausea = observations.comfort?.nausea || null;
        observations.comfort = { ...comfortCore.evaluate(
          observations.comfort?.state, { ...sample, vsFpm: smoothedVsFpm }, context, observedAt), observedAt };
        // Uebelkeit (User 09.12.2026): eigener, abklingender Wert neben der Flugbewertung; nur mit Pax an Bord.
        if (hasPassenger) {
          const nausea = nauseaCore.observe(previousNausea, { now: observedAt, summary: observations.comfort.summary,
            turbulencePct: sample.turbulencePct, onGround: sample.onGround, tolerance: context.paxTolerance,
            exercise: nauseaCore.exerciseLoad(runningExercise(snapshot, poiRecipe, authorityManager.getExecutionTrainingRecipe), sample),
            motionProtectionEnabled: context.motionProtectionEnabled === true });
          if (nausea) observations.comfort.nausea = nausea;
          if (nausea && nausea.stage !== (previousNausea?.stage || '')) log(`PAX_NAUSEA stage=${nausea.stage || 'ok'} value=${Math.round(nausea.value)} episode=${nausea.episode}`);
        }
      }
    }
    const recorderBefore = observations.flightRecorder;
    const recorded = flightRecorderCore.observe(recorderBefore, {
      ...stressSample,
      gsKts: finite(sample.gsKts, 0),
      vsFpm: stressGrace ? 0 : smoothedVsFpm,
      distanceToTargetNm: destination.hasAptArrival ? destination.dArrivalNm : destination.dMissionNm
    });
    observations.flightRecorder = recorded.state;
    if (snapshot.bushRecipe && sample.simPaused !== true && sample.inMenuOrMap !== true) {
      const groundStill=onGround===true && Number.isFinite(gsKts) && gsKts>=0 && gsKts<=2;
      const targetDestination=locationCore.resolveAptDestination(snapshot.bushRecipe.location,sample);
      const atHome=locationCore.haversineNm(sample.lat,sample.lon,snapshot.bushRecipe.spec.homeRef.lat,snapshot.bushRecipe.spec.homeRef.lon)<=0.35;
      const result=bushTaskCore.evaluate({atHome,atArrivalPoint:targetDestination.dArrivalNm!=null && targetDestination.dArrivalNm<=0.16,poiProgress:snapshot.state.poiTask?{...snapshot.state.poiTask.detector,trackingActive:true}:null,spec:snapshot.bushRecipe.spec,progress:snapshot.state.bushTask?.progress || {status:'enroute'},
        manifest:snapshot.state.manifest,position:sample,now:observedAt,
        endReady:{...targetDestination,atTarget:targetDestination.atDestination,groundStill,onGround,gs:gsKts,agl:sample.aglFt,parkingBrakeSet:sample.parkingBrake===true || sample.parkingBrake===1},
        endEligibleFlightPhase:snapshot.state.progress.airborneSeen===true || recorded.state.hadAirbornePhase===true});
      const bushTask={schema:'ga.tracker-bush-task.v1',missionId:snapshot.missionId,profileId:snapshot.bushRecipe.spec.profileId,
        kind:snapshot.bushRecipe.kind,progress:result.progress,canEndHere:result.canEndHere,pickupReady:result.pickupReady};
      if (executionCore.canonicalStringify(bushTask)!==executionCore.canonicalStringify(snapshot.state.bushTask)) {
        const applied=submitEvent(snapshot,'BUSH_TASK_OBSERVED',{bushTask},`${snapshot.runId}:bush:${snapshot.executionRevision+1}`,'telemetry:bush');
        if(!applied.ok)return applied;snapshot=current();
      }
    }
    if(snapshot.bushRecipe?.kind==='pickup_return' && !snapshot.state.progress.returnLeg
        && !sample.simPaused && !sample.inMenuOrMap && locationCore.haversineNm(sample.lat,sample.lon,snapshot.bushRecipe.spec.targetRef.lat,snapshot.bushRecipe.spec.targetRef.lon)<=5
        && !snapshot.state.effects.some(e=>e.type==='scene.arrival')){
      const spawned=submitEvent(snapshot,'BUSH_PICKUP_SCENE_REQUESTED',{},`${snapshot.runId}:bush-pickup-scene`,'bush:prestage');
      if(!spawned.ok)return spawned;snapshot=current();
    }
    let poiLifecycleChanged = false;
    if (fullPoi && sample.simPaused !== true && sample.inMenuOrMap !== true) {
      const lifecycle = poiLifecycleCore.evaluate(poiRecipe, { ...snapshot.state.poiTask?.detector, ...(poiRecipe.trainingRecipe ? { trainingProcedure: poiRuntime.project(snapshot.state.poiTask)?.trainingProcedure } : {}), ...(poiRecipe.poiChain ? { poiChain: poiRuntime.project(snapshot.state.poiTask)?.poiChain } : {}) },
        { ...recorded.state, hadAirbornePhase: recorded.state.hadAirbornePhase || snapshot.state.poiLifecycle?.flightEligible }, sample);
      if (snapshot.bushRecipe?.kind === 'recon_return') { lifecycle.canEndHere = snapshot.state.bushTask?.canEndHere === true; lifecycle.endedAtHome = lifecycle.canEndHere; lifecycle.needsRideHome = !lifecycle.endedAtHome; }
      const poiLifecycle = Object.fromEntries(['flightEligible', 'canEndHere', 'endedAtHome', 'needsRideHome'].map(key => [key, lifecycle[key]]));
      if (Object.keys(poiLifecycle).some(key => snapshot.state.poiLifecycle?.[key] !== poiLifecycle[key])) {
        poiLifecycleChanged = true;
        const result = submitEvent(snapshot, 'POI_LIFECYCLE_OBSERVED', { poiLifecycle },
          `${snapshot.runId}:poi-lifecycle:${snapshot.executionRevision + 1}`, 'telemetry:poi_lifecycle');
        if (!result.ok) return result;
        snapshot = current();
      }
      // Arrival geometry is the home anchor; permission to finish comes from the
      // original POI policy and may also permit an intermediate/away landing.
      destination = { ...destination, poiCanEndHere: lifecycle.canEndHere };
      const stressed = poiLifecycleCore.applyStress(snapshot.state.manifest, recorded.state, stressSample, null,
        poiRecipe.voiceContext?.motionProtectionEnabled === true);
      if (executionCore.hashValue(stressed) !== executionCore.hashValue(snapshot.state.manifest)) {
        const result = submitEvent(snapshot, 'CARGO_STATE_CHANGED', { manifest: stressed },
          `${snapshot.runId}:poi-stress:${snapshot.executionRevision + 1}`, 'telemetry:poi_stress');
        if (!result.ok) return result;
        snapshot = current();
      }
    }
    observations.latestTelemetry = {
      ...(poiRecipe?.taskDomain === 'search_and_rescue' ? {slewActive:sample.slewActive===true || sample.slewMode===true || sample.isSlewActive===true} : {}),
      observedAt,
      lat: finite(sample.lat),
      lon: finite(sample.lon != null ? sample.lon : sample.lng),
      altFt: finite(sample.altFt),
      aglFt: finite(sample.aglFt),
      hdg: finite(sample.hdg),
      gsKts: finite(sample.gsKts),
      engRpm: finite(sample.engRpm),
      onGround,
      onRunway: typeof sample.onRunway === 'boolean' ? sample.onRunway : null,
      bankDeg: finite(stressSample.bankDeg),
      gForce: finite(stressSample.gForce),
      vsFpm: stressGrace ? 0 : finite(sample.vsFpm != null ? sample.vsFpm : sample.vs),
      touchdownFpm: finite(stressSample.touchdownFpm),
      windKts: finite(sample.windKts),
      windDeg: finite(sample.windDeg),
      windGustKts: finite(sample.windGustKts),
      tempC: finite(sample.tempC),
      visKm: finite(sample.visKm),
      ...precipitationCore.observe(sample),
      inCloud: sample.inCloud === true,
      turbulencePct: finite(sample.turbulencePct),
      weatherFacts: typeof sample.weatherFacts === 'string' ? sample.weatherFacts.slice(0, 200) : '',
      // Geplante Aufgaben (docs/Pax Tasks.md): Uhrzeit-Ausloeser und Kraftstoff.
      simLocalTimeSeconds: finite(sample.simLocalTimeSeconds),
      fuelWeightLbs: finite(sample.fuelWeightLbs),
      fuelTotalGallons: finite(sample.fuelTotalGallons),
      fuelWeightPerGallonLbs: finite(sample.fuelWeightPerGallonLbs),
      fuelDensityLbsPerGal: finite(sample.fuelDensityLbsPerGal),
      fuelCapacityGal: finite(sample.fuelCapacityGal),
      fuelLeftGal: finite(sample.fuelLeftGal),
      fuelRightGal: finite(sample.fuelRightGal),
      fuelLeftCapacityGal: finite(sample.fuelLeftCapacityGal),
      fuelRightCapacityGal: finite(sample.fuelRightCapacityGal),
      simPaused: sample.simPaused === true,
      inMenuOrMap: sample.inMenuOrMap === true,
      parkingBrake: typeof sample.parkingBrake === 'boolean' ? sample.parkingBrake : (fullPoi && sample.parkingBrake === 1 ? true : null)
    };
    // Umgebungsspeicher im Hintergrund fuellen, solange ein Pax an Bord ist (drosselt selbst: 700 m / 20 s).
    // Pax an Bord einmal je Lauf ermitteln (der Kontext ist gross; wie paxTrafficContext), nicht bei jedem Takt.
    // Mit dem Missions-Intercom v2 schaut der Hauptprozess hinaus: nur dort Kacheln laden.
    if (surroundings && !missionIntercomV2 && observations.latestTelemetry.lat != null && observations.latestTelemetry.lon != null) {
      if (observations.surroundingsPax?.runId !== snapshot.runId) {
        let paxAboard = false;
        try { paxAboard = authorityManager.getExecutionPaxQueryContext?.()?.hasPassenger === true; } catch (_) {}
        observations.surroundingsPax = { runId: snapshot.runId, aboard: paxAboard };
      }
      if (observations.surroundingsPax.aboard) {
        surroundings.update(observations.latestTelemetry).catch(() => {});
        try { observeGroundSpot(observations.latestTelemetry, observedAt); } catch (_) {}
      }
    }
    if (observations.latestTelemetry.lat != null && observations.latestTelemetry.lon != null) {
      try { observeRoute(snapshot, observations.latestTelemetry, observedAt); } catch (error) { log(`PAX_ROUTE error=${cleanString(error?.message, 120)}`); }
    }
    // Funk-Liste im Takt abholen, damit sie bei der Frage schon da ist (Worker fragt gedrosselt im Hauptprozess).
    try { observations.paxRadioList = getPaxRadioList() || observations.paxRadioList || null; } catch (_) {}
    observations.latestDestination = {
      atDestination: destination.atDestination === true,
      hasAptArrival: destination.hasAptArrival === true,
      dArrivalNm: finite(destination.dArrivalNm),
      dMissionNm: finite(destination.dMissionNm),
      reason: cleanString(destination.reason, 80) || null
    };
    try {
      flightLog?.recordSample?.({
        missionId: snapshot.missionId,
        runId: snapshot.runId,
        sample: observations.latestTelemetry,
        destination: observations.latestDestination,
        phase: snapshot.state.phase
      });
    } catch (_) {}
    applyPaxConversationActions(snapshot);
    observePaxTraffic(snapshot, sample, observedAt);
    paxTasks.observe(snapshot, observedAt);
    if (recorded.status === 'reposition_reset') {
      const repositionRecord = buildSegmentRecord(recorderBefore, observedAt, observations.latestDestination);
      if (repositionRecord) finalizeSegment(snapshot, repositionRecord, 'ground-reposition');
    }
    const touchdownObserved = recorderBefore?.wasOnGround === false && onGround === true;
    if (touchdownObserved) {
      const arrivalRecord = buildSegmentRecord(observations.flightRecorder, observedAt, observations.latestDestination);
      if (arrivalRecord) {
        observations.arrivalFlightRecord = arrivalRecord;
        observations.arrivalWeather = { ...observations.latestTelemetry };
      }
    }
    const aglFt = Math.max(0, finite(sample.aglFt, 0));
    const landingCandidate = observations.flightRecorder.hadAirbornePhase === true
      && gsKts < 18
      && aglFt < 140;
    const simulationRunning = sample.simPaused !== true && sample.inMenuOrMap !== true;
    // Standalone asks for fallback approach speech only on entry into its
    // low-speed landing candidate, before the recorder's 5-second finalization.
    landingApproachCandidate = simulationRunning && observations.flightRecorder.active === true
      && landingCandidate && observations.recorderLowSpeedSince == null;
    if (simulationRunning && landingCandidate) {
      if (observations.recorderLowSpeedSince == null) observations.recorderLowSpeedSince = observedAt;
      if (observedAt - observations.recorderLowSpeedSince >= 5000) {
        const segment = observations.arrivalFlightRecord
          && Number(observations.arrivalFlightRecord.startTs || 0) === Number(observations.flightRecorder.startTs || 0)
          ? observations.arrivalFlightRecord
          : buildSegmentRecord(observations.flightRecorder, observedAt, observations.latestDestination);
        if (segment) finalizeSegment(snapshot, segment, 'stable-landing');
        observations.flightRecorder = flightRecorderCore.createState();
        observations.recorderLowSpeedSince = null;
      }
    } else if (simulationRunning) {
      observations.recorderLowSpeedSince = null;
    }
    persistRuntimeContext(snapshot, poiLifecycleChanged || recorded.status === 'started'
      || recorded.status === 'reposition_reset'
      || touchdownObserved
      || (landingCandidate && observations.flightRecorder.active !== true));
    if (finite(sample.lat) != null && finite(sample.lon != null ? sample.lon : sample.lng) != null) {
      observations.lastPosition = {
          lat: finite(sample.lat),
          lon: finite(sample.lon != null ? sample.lon : sample.lng),
          altFt: finite(sample.altFt),
          hdg: finite(sample.hdg)
        };
    }
    if (sample.simPaused === true || sample.inMenuOrMap === true) {
      observations.airborneCandidateAt = null;
      observations.groundStillCandidateAt = null;
      return { ok: true, status: 'ignored', reason: 'simulation_not_running', sideEffect: false, destination, view: snapshot.view };
    }

    // Start erst nach dem Abheben (26.12.2026): onGround steht dann schon auf false, der Flug ist aber noch nicht erfasst.
    const lateStart = snapshot.state.phase === 'active' && snapshot.state.progress.airborneSeen !== true;
    if (onGround === false && (snapshot.state.flags.onGround !== false || lateStart)) {
      observations.groundStillCandidateAt = null;
      if (observations.airborneCandidateAt == null) {
        observations.airborneCandidateAt = observedAt;
        return { ok: true, status: 'pending', reason: 'airborne_evidence', sideEffect: false, destination, view: snapshot.view };
      }
      if (observedAt - observations.airborneCandidateAt >= AIRBORNE_EVIDENCE_MS) {
        observations.airborneCandidateAt = null;
        return submitEvent(
          snapshot,
          'AIRBORNE',
          {},
          `${snapshot.runId}:telemetry:airborne:${snapshot.executionRevision + 1}`,
          'telemetry:airborne'
        );
      }
      return { ok: true, status: 'pending', reason: 'airborne_evidence', sideEffect: false, destination, view: snapshot.view };
    }
    observations.airborneCandidateAt = null;

    const groundReady = onGround === true && Number.isFinite(gsKts) && gsKts >= 0 && gsKts <= GROUND_STILL_MAX_GS_KTS;
    if (onGround === true && snapshot.state.flags.onGround === false) {
      observations.groundStillCandidateAt = groundReady ? observedAt : null;
      const applied = submitEvent(
        snapshot,
        'TOUCHDOWN',
        {
          atDestination: destination.atDestination === true,
          recordLandingEvent: (
            Number.isFinite(Number(destination.dArrivalNm)) && Number(destination.dArrivalNm) <= 1.2
          ) || (
            Number.isFinite(Number(destination.dMissionNm)) && Number(destination.dMissionNm) <= 1.2
          )
        },
        `${snapshot.runId}:telemetry:touchdown:${snapshot.executionRevision + 1}`,
        'telemetry:touchdown'
      );
      return { ...applied, destination };
    }

    if (groundReady && !snapshot.state.flags.groundStill) {
      if (observations.groundStillCandidateAt == null) {
        observations.groundStillCandidateAt = observedAt;
      }
      if (observedAt - observations.groundStillCandidateAt >= GROUND_STILL_EVIDENCE_MS) {
        observations.groundStillCandidateAt = null;
        const applied = submitEvent(
          snapshot,
          'GROUND_STILL',
          {
            atDestination: destination.atDestination === true,
            ...(destination.atDestination === true ? { complianceRoll: random() } : {})
          },
          `${snapshot.runId}:telemetry:ground-still:${snapshot.executionRevision + 1}`,
          'telemetry:ground_still'
        );
        return { ...applied, destination };
      }
      return { ok: true, status: 'pending', reason: 'ground_still_evidence', sideEffect: false, destination, view: snapshot.view };
    }
    if (groundReady && snapshot.state.flags.groundStill
        && (snapshot.state.bushTask ? snapshot.state.bushTask.canEndHere : fullPoi ? destination.poiCanEndHere === true : destination.atDestination === true && snapshot.state.progress.airborneSeen === true)
        && !['end_unloading', 'end_ready', 'closing', 'closed'].includes(snapshot.state.phase)) {
      const applied = submitEvent(
        snapshot,
        'GROUND_STILL',
        { atDestination: true, complianceRoll: random() },
        `${snapshot.runId}:telemetry:destination-confirmed:${snapshot.executionRevision + 1}`,
        'telemetry:destination_confirmed'
      );
      return { ...applied, destination };
    }
    observations.groundStillCandidateAt = null;
    return { ok: true, status: 'noop', reason: 'no_telemetry_transition', sideEffect: false, destination, view: snapshot.view };
  };

  return Object.freeze({
    applySystemEvent,
    restoreParkedAtSimulatorEnd(snapshot) {
      resetObservationIfNeeded(snapshot);
      if (!observations.parkedBeforeSuspend || snapshot.state.flags.onGround !== true
          || !['end_ready', 'end_unloading'].includes(snapshot.state.phase)) return false;
      observations.parkedBeforeSuspend = false;
      return submitEvent(snapshot, 'GROUND_STILL', { atDestination: true },
        `${snapshot.runId}:sim-end:parked:${snapshot.executionRevision + 1}`, 'sim-end:confirmed-stop').ok;
    },
    executeIntent,
    getFarewellAuthorityContext: farewellAuthorityContext,
    flushRuntimeContext(suspend = false) {
      if (suspend) {
        observations.bushTelemetry = null;
        observations.groundTelemetry = { observedAt: NaN };
      }
      const snapshot = current();
      if (!snapshot || snapshot.recipe !== 'poi' || !poiRuntime.hasLifecycle(authorityManager.getExecutionPoiRecipe?.())) return { ok: true, status: 'ignored' };
      resetObservationIfNeeded(snapshot);
      if (suspend) {
        observations.flightRecorder.pauseActive = true;
        observations.flightRecorder.startCandidateSince = 0;
        observations.recorderLowSpeedSince = null;
        observations.lastGpsTick = null;
        observations.smoothedVsFpm = 0;
      }
      return persistRuntimeContext(snapshot, true);
    },
    // A resumed simulator interruption must not count the gap, the restart
    // position jump or ground time as flown time, distance or a landing.
    markTelemetryDiscontinuity(options = {}) {
      observations.parkedBeforeSuspend = false;
      const snapshot = current();
      if (!snapshot) return { ok: true, status: 'ignored' };
      resetObservationIfNeeded(snapshot);
      const graceMs = Math.max(0, Math.min(120000, finite(options.stressGraceMs, 0)));
      observations.stressGraceUntil = graceMs > 0 ? now() + graceMs : 0;
      observations.bushTelemetry = null;
      observations.groundTelemetry = { observedAt: NaN };
      observations.airborneCandidateAt = null;
      observations.groundStillCandidateAt = null;
      observations.flightRecorder.pauseActive = true;
      observations.flightRecorder.startCandidateSince = 0;
      observations.flightRecorder.lastPosition = null;
      observations.recorderLowSpeedSince = null;
      observations.lastGpsTick = null;
      observations.smoothedVsFpm = 0;
      return persistRuntimeContext(snapshot, true);
    },
    getFarewellDynamicContext,
    getFarewellVoiceRecipe: () => observations.farewellVoiceRecipe,
    getMissionFlightRecord: () => missionRecord(),
    finalizeFlightLog: (details = {}) => {
      const snapshot = current();
      if (!snapshot) return null;
      // Closing can resume before the first telemetry tick. Restore the durable
      // POI recorder before finalization writes its checkpoint back to disk.
      if (snapshot.recipe === 'poi') resetObservationIfNeeded(snapshot);
      const at = Math.max(0, Math.round(Number(observations.latestTelemetry?.observedAt || now()) || 0));
      const pending = Number(observations.flightRecorder?.startTs || 0) !== Number(observations.lastFinalizedSegmentStartTs || 0)
        ? buildSegmentRecord(observations.flightRecorder, at, observations.latestDestination)
        : null;
      if (pending) finalizeSegment(snapshot, pending, details.status === 'aborted' ? 'mission-aborted' : 'mission-complete');
      const persisted = persistRuntimeContext(snapshot, true);
      if (snapshot.recipe === 'poi' && persisted?.ok === false) return {
        ok: false, status: 'pending', error: persisted.error || 'mission_runtime_context_persist_failed'
      };
      const record = observations.missionFlightRecord;
      try {
        flightLog?.finalize?.({
          missionId: snapshot.missionId,
          runId: snapshot.runId,
          status: cleanString(details.status, 40) || 'completed',
          endedAt: at,
          record
        });
      } catch (_) {}
      return record;
    },
    getCargoRevision() { const snapshot = current(); if (snapshot) resetObservationIfNeeded(snapshot); return observations.cargoObjectRevision; },
    setCargoRevision(value) { const snapshot = current(); if (snapshot) { resetObservationIfNeeded(snapshot); observations.cargoObjectRevision = Math.max(observations.cargoObjectRevision, value); persistRuntimeContext(snapshot, true); } },
    getFlightVoiceState: () => observations.flightVoiceState,
    // Live comfort and cargo condition for the threshold remarks; read only.
    getDistressInputs() {
      const snapshot = current();
      if (!snapshot) return null;
      const observedAt = Number(observations.latestTelemetry?.observedAt) || now();
      return {
        comfort: observations.comfort?.summary || null,
        nausea: observations.comfort?.nausea || null,
        cargo: distressVoiceCore.cargoCondition(snapshot.state.manifest,
          distressVoiceCore.stressRecord(observations.flightRecorder, observations.arrivalFlightRecord, observedAt),
          { motionProtectionEnabled: observations.comfortContext?.motionProtectionEnabled === true })
      };
    },
    hasNewLandingApproachCandidate: () => landingApproachCandidate,
    // Pax-Ausguck: true einmal nach einer neuen Verkehrsmeldung (die Laufzeit spielt sie dann ab).
    // Such-Aktion (v690): Die Stimme meldet die stumme KI-Entscheidung look_outside sofort.
    // Antwortzug v2 (Umbauplan §26.17): Aufgabe mit festen Feldern zu genau dieser offenen Frage; Ergebnis mit festem Satz.
    paxTaskApply: (info = {}) => {
      try {
        const snapshot = authorityManager.getExecutionSnapshot();
        const effect = (snapshot?.state?.effects || []).find(item => item.effectId === info.effectId);
        if (!missionIntercomV2 || !snapshot || snapshot.runId !== info.runId || effect?.status !== 'requested' || !effect.payload?.question
          || effect.payload.action !== paxIntentCore.FREE_QUESTION) return { ok: false, status: 'ignored' };
        return paxTasks.apply(snapshot, { plan: safeObject(info.plan), question: effect.payload.question, language: info.language });
      } catch (error) {
        log(`PAX_TASK error=${cleanString(error?.message, 120)}`);
        return { ok: false, status: 'error' };
      }
    },
    paxTextReady: (info = {}) => {
      try {
        const snapshot = authorityManager.getExecutionSnapshot();
        const actions = Array.isArray(info.actions) ? info.actions : [];
        const look = actions.includes('look_outside');
        const lookupId = actions.find(id => paxIntentCore.PAX_LOOKUPS[id]);
        const task = actions.includes('task');
        if (!snapshot || snapshot.runId !== info.runId || (!look && !lookupId && !task)) return { ok: false, status: 'ignored' };
        const effect = (snapshot.state?.effects || []).find(item => item.effectId === info.effectId);
        const question = effect?.payload?.question;
        if (!question || effect.payload.action !== paxIntentCore.FREE_QUESTION) return { ok: false, status: 'ignored' };
        // Geplante Aufgabe hat Vorrang (z. B. „kurz vor Neustadt schau mal raus“ ist eine Aufgabe fuer spaeter).
        if (task) {
          const pending = observations.paxLookup && observations.paxLookup.runId === snapshot.runId ? observations.paxLookup : null;
          paxTasks.decide(snapshot, { effectId: info.effectId, question, cueQuestion: question, action: paxIntentCore.FREE_QUESTION, spoken: pending?.spoken === true })
            .catch(error => log(`PAX_TASK error=${cleanString(error?.message, 120)}`));
          return { ok: true, status: 'accepted' };
        }
        // Beides gleichzeitig: der Blick hinaus hat Vorrang (die Frage gilt dann meist draussen).
        if (look) answerLookOutside(snapshot, { effectId: info.effectId, question }, 'decision');
        else answerLookup(snapshot, { effectId: info.effectId, question }, lookupId);
        return { ok: true, status: 'accepted' };
      } catch (error) {
        log(`PAX_LANDSCAPE by=ai error=${cleanString(error?.message, 120)}`);
        return { ok: false, status: 'error' };
      }
    },
    clearPaxNotesAfterMission,
    takePaxTrafficSighting: () => { const pending = paxTrafficSpeechPending; paxTrafficSpeechPending = false; return pending; },
    hasRecordedAirbornePhase: () => observations.flightRecorder.hadAirbornePhase === true,
    setFlightVoiceState(value, force = false) {
      observations.flightVoiceState = value;
      const snapshot = current();
      if (snapshot) persistRuntimeContext(snapshot, force);
    },
    validateIntent,
    observeTelemetry
  });
}

module.exports = {
  AIRBORNE_EVIDENCE_MS,
  GROUND_STILL_EVIDENCE_MS,
  GROUND_STILL_MAX_GS_KTS,
  RUNTIME_CONTEXT_PERSIST_INTERVAL_MS,
  SYSTEM_EVENT_TYPES,
  createTrackerMissionExecutionAdapter
};
