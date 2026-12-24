'use strict';
const { projectStartReadiness, START_READINESS_MAX_AGE_MS } = require('./tracker-mission-start-readiness');
const { createMissionIpc, difference, missionRequestTimeout } = require('./tracker-mission-ipc.js');
const { recordGeneratedText } = require('./tracker-mission-poi-voice.js');
const { createMissionAuthorityManager } = require('./mission-authority-core.js');
const { createTrackerMissionExecutionRuntime } = require('./tracker-mission-execution-runtime.js');
const { createTrackerFlightLogStore } = require('./tracker-flight-log-store.js');

// Diese Fehler entstehen, bevor der Hauptprozess den Simulator-Aufruf ausfuehrt.
const UNDELIVERED_DISPATCH_ERRORS = new Set([
  'mission_simulator_connection_changed',
  'mission_simulator_not_connected',
  'mission_process_unavailable',
  'mission_process_busy'
]);

function runMissionWorker() {
  let authority, runtime, bridge, flightLog, published = null, publishScheduled = false;
  let cachedAuthority = null, cachedVersion = -1, readPublication;
  const publishMetrics = { calls: 0, builds: 0, buildMs: 0, diffMs: 0, sends: 0 };
  let livePosition = null, readinessPosition = null, audioSettings = null, simulatorGeneration = 0;
  let motionDiagnostics = { samples:0, paused:0, menu:0, gSamples:0, bankSamples:0, maxG:null, maxBank:null, minVs:null };
  function recordMotionDiagnostic(sample) {
    if (!sample) return;
    const d = motionDiagnostics; d.samples++;
    if (sample.simPaused) d.paused++; if (sample.inMenuOrMap) d.menu++;
    if (typeof sample.gForce === 'number' && Number.isFinite(sample.gForce)) { d.gSamples++; d.maxG = Math.max(d.maxG ?? sample.gForce, sample.gForce); }
    if (typeof sample.bankDeg === 'number' && Number.isFinite(sample.bankDeg)) { d.bankSamples++; d.maxBank = Math.max(d.maxBank ?? 0, Math.abs(sample.bankDeg)); }
    if (typeof sample.vsFpm === 'number' && Number.isFinite(sample.vsFpm)) d.minVs = Math.min(d.minVs ?? sample.vsFpm, sample.vsFpm);
  }
  const log = line => ipc.event('log', line);
  // One line per change of the start gate, so a flickering start can be traced
  // to its reason, the packet gap and the hand-over delay into this process.
  let lastReadinessKey = null;
  const logReadinessChange = (readiness, sample, previousSample) => {
    if (!readiness) return;
    const key = `${readiness.ready === true}:${readiness.reason || ''}`;
    const handoverMs = sample && Number.isFinite(sample.observedAt) ? Date.now() - sample.observedAt : null;
    if (handoverMs !== null && handoverMs > 1000) log(`MISSION_START_READINESS_HANDOVER_DELAY delayMs=${handoverMs}`);
    if (key === lastReadinessKey) return;
    lastReadinessKey = key;
    const gapMs = sample && previousSample && Number.isFinite(sample.observedAt) && Number.isFinite(previousSample.observedAt)
      ? sample.observedAt - previousSample.observedAt : null;
    const gs = sample && Number.isFinite(sample.gsKts) ? Math.round(sample.gsKts * 100) / 100 : 'n/a';
    log(`MISSION_START_READINESS ready=${readiness.ready === true ? 1 : 0} reason=${readiness.reason || 'none'} stableForMs=${Math.round(readiness.stableForMs || 0)} gapMs=${gapMs ?? 'n/a'} gsKts=${gs} camera=${sample?.cameraState ?? 'n/a'}`);
  };
  const publish = () => {
    if (!authority) return;
    publishScheduled = false;
    publishMetrics.calls++;
    const version = authority.getPublicationVersion();
    if (version !== cachedVersion) {
      const started = process.hrtime.bigint();
      cachedAuthority = readPublication();
      cachedVersion = version;
      publishMetrics.builds++;
      publishMetrics.buildMs += Number(process.hrtime.bigint() - started) / 1e6;
    }
    const readiness = runtime?.publicState()?.startReadiness;
    const projectedAuthority = readiness ? { ...cachedAuthority,
      public: { ...cachedAuthority.public, execution: projectStartReadiness(cachedAuthority.public?.execution, readiness) },
      execution: cachedAuthority.execution ? { ...cachedAuthority.execution, view: projectStartReadiness(cachedAuthority.execution.view, readiness) } : null
    } : cachedAuthority;
    const next = { ...projectedAuthority, flightLog: flightLog?.publicState(), runtime: runtime?.publicState() || null };
    const started = process.hrtime.bigint();
    const changes = difference(published, next);
    publishMetrics.diffMs += Number(process.hrtime.bigint() - started) / 1e6;
    if (changes.length) { publishMetrics.sends++; ipc.event('state', changes); }
    published = next;
  };
  const schedulePublish = () => {
    if (publishScheduled) return;
    publishScheduled = true;
    setImmediate(() => { if (publishScheduled) publish(); });
  };
  const invokeParent = (name, ...args) => { publish(); return ipc.request('callback', name, args); };
  let sceneObjects = [], sceneObjectsAt = 0;
  let radioList = null, radioListAt = 0;
  const handlers = {
    initialize(options) {
      if (authority) throw Error('mission_process_already_initialized');
      const manager = createMissionAuthorityManager({ ...options.authority, periodicCheckpoint: true, log, onPublicationReader: reader => { readPublication = reader; } });
      authority = {};
      for (const [name, method] of Object.entries(manager)) {
        authority[name] = typeof method === 'function' ? (...args) => {
          const result = method(...args);
          if (!/^(get|supports|can)/.test(name)) schedulePublish();
          return result;
        } : method;
      }
      flightLog = createTrackerFlightLogStore({ directory: options.flightLogDirectory, log });
      runtime = createTrackerMissionExecutionRuntime({
        authorityManager: authority, enabled: options.enabled, requireCockpitReady: options.requireCockpitReady,
        independentStartReadiness: options.independentStartReadiness === true,
        syncInitialPayload: true, allowIntentRevisionRebase: true, recoverCargoCheckpoint: true, fairEffectScheduling: true,
        getPilotId: () => options.pilotId, getAudioSettings: () => audioSettings,
        // Umgebungsspeicher fuer Landschaftsfragen (OpenFreeMap-Kacheln statt Overpass, v688).
        surroundings: require('./tracker-surroundings.js').createSurroundings({ log }),
        // Missions-Intercom v2 (Umbauplan §26): Antwortzug mit Werkzeugen im Hauptprozess.
        ...(options.missionIntercom === 'v2' ? { missionIntercom: 'v2' } : {}),
        // Szenenobjekte leben im Hauptprozess: hoechstens alle 5 s nachfragen, dazwischen den letzten Stand liefern.
        getSceneObjects: () => {
          const at = Date.now();
          if (at - sceneObjectsAt > 5000) {
            sceneObjectsAt = at;
            ipc.request('callback', 'getSceneObjects', []).then(list => { sceneObjects = Array.isArray(list) ? list : []; }, () => {});
          }
          return sceneObjects;
        },
        // Funk-Liste aus dem EFB (v699) lebt im Hauptprozess; gleiche Drosselung, der Adapter fragt im Takt nach.
        getPaxRadioList: () => {
          const at = Date.now();
          if (at - radioListAt > 5000) {
            radioListAt = at;
            ipc.request('callback', 'getPaxRadioList', []).then(list => { radioList = list && typeof list === 'object' ? list : null; }, () => {});
          }
          return radioList;
        },
        flightLog,
        // Pax-Notizen (v698) neben den Flugbuch-Dateien, lokal im Tracker-Datenordner.
        ...(options.flightLogDirectory ? { paxNotesDirectory: require('path').join(require('path').dirname(options.flightLogDirectory), 'pax-notes') } : {}),
        // Geplante Aufgaben (docs/Pax Tasks.md): Ablage neben den Notizen; Planer und Funk im Hauptprozess;
        // Luftraeume aus dem gehosteten Datensatz wie „Was ist hier?“ (nur bei offener Luftraum-Aufgabe geladen).
        ...(options.flightLogDirectory ? { paxTasksDirectory: require('path').join(require('path').dirname(options.flightLogDirectory), 'pax-notes') } : {}),
        // Rohverlauf der Flugschul-Versuche, ebenfalls neben den Flugbuch-Dateien.
        ...(options.flightLogDirectory ? { trainingAttemptsDirectory: require('path').join(require('path').dirname(options.flightLogDirectory), 'training-attempts') } : {}),
        planPaxTask: request => invokeParent('planPaxTask', request),
        tunePaxRadio: request => invokeParent('tunePaxRadio', request),
        airspaceAhead: (() => {
          let provider = null;
          return require('./tracker-pax-airspace-ahead.js').createPaxAirspaceAhead({ log, loadAirspaces: request => {
            if (!provider) provider = require('./tracker-efb-map-context.js').createTrackerEfbMapContextProvider({ log });
            return provider.getAirspaces(request);
          } });
        })(),
        playBoardingVoice: request => invokeParent('playBoardingVoice', request),
        prepareBoardingVoice: request => invokeParent('prepareBoardingVoice', request),
        playFarewellVoice: request => invokeParent('playFarewellVoice', request),
        prepareFarewellVoice: request => invokeParent('prepareFarewellVoice', request),
        playComplianceVoice: request => invokeParent('playComplianceVoice', request),
        recordAuthoritySanction: request => invokeParent('recordAuthoritySanction', request),
        onAuthorityChanged(reason, snapshot) {
          publish(); ipc.event('authorityChanged', { reason, phase: snapshot?.state?.phase });
        }, log
      });
      publish();
      return { pid: process.pid, methods: Object.keys(manager).filter(key => typeof manager[key] === 'function') };
    },
    async authority(name, args) {
      if (!authority || !Object.hasOwn(authority, name) || typeof authority[name] !== 'function') throw Error('mission_authority_method_unknown');
      const result = await authority[name](...args);
      publish(); return result;
    },
    paxTextReady(info) {
      const result = runtime ? runtime.paxTextReady(info) : { ok: false, status: 'not_initialized' };
      publish(); return result;
    },
    paxTaskApply(info) {
      const result = runtime ? runtime.paxTaskApply(info) : { ok: false, status: 'not_initialized' };
      publish(); return result;
    },
    recordGeneratedText(request, text) {
      // Read revisions and commit on the authority's loop, never against the
      // possibly older presentation snapshot held by the voice process.
      const result = recordGeneratedText(authority, request, text);
      publish(); return result;
    },
    async intent(request, context) {
      const started = Date.now();
      audioSettings = context?.audioSettings || null;
      const result = await runtime.executeIntent(request);
      publish();
      log(`MISSION_PROCESS_WORK intent=${request.intent || ''} commandId=${request.commandId || ''} durationMs=${Date.now() - started}`);
      return result;
    },
    readiness(sample, generation) {
      if (generation !== simulatorGeneration) return false;
      const previousSample = readinessPosition;
      readinessPosition = sample ? {...sample, alt:sample.altFt} : null;
      const result = runtime.observeStartReadiness(sample);
      logReadinessChange(result, sample, previousSample);
      publish(); return result;
    },
    telemetry(sample, motion, context) {
      livePosition = context?.livePosition || sample || livePosition;
      audioSettings = context?.audioSettings || null;
      for (const point of motion || []) { recordMotionDiagnostic(point); runtime.observeMotionTelemetry?.(point); }
      recordMotionDiagnostic(sample);
      const result = sample ? runtime.observeTelemetry(sample) : null;
      if (result?.acceptedEvent) log(`MISSION_EXECUTION_TELEMETRY event=${result.acceptedEvent.type || ''} sequence=${result.acceptedEvent.sequence || 0} phase=${result.activeRun?.phase || ''}`);
      if (sample) publish(); return result;
    },
    attach(position, generation) {
      simulatorGeneration = generation;
      livePosition = position;
      const simulatorCall = (name, ...args) => { publish(); return ipc.request('callback', name, args, generation); };
      bridge = runtime.attachSimulator({
        getLivePosition: () => readinessPosition && runtime.publicState().startReadiness?.worldReady
          && Date.now()-readinessPosition.observedAt >= 0 && Date.now()-readinessPosition.observedAt <= START_READINESS_MAX_AGE_MS
          ? readinessPosition : livePosition,
        // Freigabe (Journal-Eintrag) direkt im Worker statt per Rueckfrage aus
        // dem Hauptprozess: spart pro Effekt eine komplette Prozess-Runde.
        dispatchCommand: async request => {
          const lease = authority.beginExecutionEffectDispatch(request);
          if (!lease?.ok || lease.status === 'completed') return lease;
          if (lease.status === 'pending' && lease.duplicate === true) return { ...lease, ok: true, status: 'pending', sideEffect: false };
          try {
            return await simulatorCall('dispatchCommand', request, { workerLease: true });
          } catch (error) {
            if (UNDELIVERED_DISPATCH_ERRORS.has(String(error?.message || ''))) {
              authority.abandonExecutionEffectDispatch({ commandId: request?.commandId, reason: error.message });
            }
            throw error;
          }
        },
        syncPayloadBeforeStart: request => simulatorCall('syncPayloadBeforeStart', request),
        syncPayloadManifestState: request => simulatorCall('syncPayloadManifestState', request),
        // The parent cancels its adapter before retiring the connection. Calling
        // back from detach would target an already invalid generation.
        cancelPayloadSync: () => true,
        cleanupMission: request => simulatorCall('cleanupMission', request),
        setAircraftPosition: request => simulatorCall('setAircraftPosition', request)
      });
      publish(); return true;
    },
    async ack(ack, generation) { if (generation !== simulatorGeneration) return false; const result = await bridge?.handleAck(ack); publish(); return result; },
    detach() { simulatorGeneration++; readinessPosition = null; const result = runtime.detachSimulator(bridge); bridge = null; publish(); return result; },
    diagnostics() { return { publication: { ...publishMetrics }, persistence: authority.getPersistenceMetrics() }; },
    async flush() {
      const result = await runtime.flush();
      const saved = await authority.flushPersistence();
      publish();
      if (!saved) throw Error('mission_checkpoint_failed');
      return result;
    }
  };
  const ipc = createMissionIpc(process, handlers, { timeoutForRequest: missionRequestTimeout });
  let lastLoopAt = Date.now(), lastLoopLog = 0;
  const loopTimer = setInterval(() => {
    const now = Date.now(), lagMs = Math.max(0, now - lastLoopAt - 1000);
    lastLoopAt = now;
    if (lagMs >= 500 && now - lastLoopLog >= 10000) {
      lastLoopLog = now; log(`MISSION_PROCESS_LOOP lagMs=${lagMs}`);
    }
  }, 1000);
  loopTimer.unref();
  const metricsTimer = setInterval(() => {
    if (authority && motionDiagnostics.samples) log(`MISSION_MOTION_DIAGNOSTIC data=${JSON.stringify({ scope: 'process-total', ...motionDiagnostics, runId: authority.getActiveRun()?.runId || null, motionProtectionEnabled: authority.getExecutionComfortContext()?.motionProtectionEnabled === true })}`);
    if (authority) log(`MISSION_PROCESS_COST totals=${JSON.stringify({ publication: publishMetrics, persistence: authority.getPersistenceMetrics() })}`);
  }, 10000);
  metricsTimer.unref();
  process.once('disconnect', async () => {
    const deadline = setTimeout(() => process.exit(1), 4000);
    try { await runtime?.flush(); await authority?.flushPersistence(); }
    finally { clearTimeout(deadline); authority?.stopPersistence(); process.exit(0); }
  });
}
module.exports = { runMissionWorker };
if (require.main === module) runMissionWorker();
