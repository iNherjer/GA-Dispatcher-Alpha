'use strict';
const { createMissionStartReadiness, createTaxiAutoStart, START_INTENTS } = require('./tracker-mission-start-readiness');
const {describeWeather} = require('./tracker-environment-diagnostics.js');
const bushNarrativeCore = require('../mission-bush-narrative-core.js');
const weatherPresetCore = require('../mission-weather-preset-core.js');

const aptTraining = require('./tracker-mission-apt-training.js');
const trainingCoaching = require('./tracker-mission-training-coaching.js');
const poiTaskCore = require('../mission-poi-task-core.js');

const continuationCore = require('../mission-charter-continuation-core.js');
const routeVoiceCore = require('../mission-route-voice-core.js');
const routeMapCore = require('./tracker-efb-map-snapshot-core.js');

const { createFlightMotionBuffer } = require('./tracker-flight-motion-buffer.js');
const { observeFlightVoice } = require('./tracker-flight-voice-core.js');
const distressVoiceCore = require('./tracker-mission-distress-voice-core.js');
const landingVoiceCore = require('./tracker-mission-landing-voice-core.js');
const trainingApproachCore = require('./tracker-mission-training-approach.js');
const prematureTaxiCore = require('./tracker-mission-premature-taxi-core.js');
const locationCore = require('../mission-location-core.js');
const farewellVoiceCore = require('../mission-farewell-voice-core.js');
const { createTrackerMissionExecutionAdapter } = require('./tracker-mission-execution-adapter.js');
const { createTrackerMissionEffectRunner } = require('./tracker-mission-effect-runner.js');
const { createTrackerMissionSimulatorEffects } = require('./tracker-mission-simulator-effects.js');
const poiRuntime = require('./tracker-mission-poi-runtime.js');
const bushPickupVoice = require('../mission-bush-pickup-voice-core.js');
const boardingVoiceCore = require('../mission-boarding-voice-core.js');
const { createMissionInterruptionController } = require('./tracker-mission-interruption-controller.js');
const { createCargoCheckpointRecovery } = require('./tracker-cargo-checkpoint-recovery.js');
const { missionRouteEnds } = require('./tracker-flightplan-export.js');
const boardingLayoutCore = require('./tracker-mission-boarding-layout-core.js');

function createTrackerMissionExecutionRuntime(options = {}) {
  const authorityManager = options.authorityManager;
  const enabled = options.enabled === true;
  const log = typeof options.log === 'function' ? options.log : () => {};
  const onAuthorityChanged = typeof options.onAuthorityChanged === 'function'
    ? options.onAuthorityChanged
    : () => {};
  if (!authorityManager || typeof authorityManager.getActiveRun !== 'function') {
    throw new TypeError('mission_execution_runtime_authority_manager_required');
  }
  if (!enabled) {
    return Object.freeze({
      enabled: false,
      executionAuthority: 'web',
      executeIntent: null,
      attachSimulator: () => null,
      detachSimulator: () => false,
      flush: () => ({ ok: true, status: 'ignored', sideEffect: false }),
      observeTelemetry: () => ({ ok: false, status: 'blocked', error: 'mission_execution_runtime_disabled', sideEffect: false }),
      paxTaskApply: () => ({ ok: false, status: 'ignored' }),
      observeStartReadiness: () => null,
      publicState: () => ({ enabled: false, executionAuthority: 'web', simulatorAttached: false })
    });
  }

  const startReadiness = options.requireCockpitReady === true ? createMissionStartReadiness({ now: options.now }) : null;
  const taxiAutoStart = startReadiness && options.taxiAutoStart !== false ? createTaxiAutoStart({ now: options.now }) : null;
  const prematureTaxi = startReadiness && options.prematureTaxiWarning !== false ? prematureTaxiCore.createPrematureTaxiWatch() : null;
  if (typeof options.trainingAttemptsDirectory === 'string') {
    require('./tracker-mission-training-recorder.js').configure({ directory: options.trainingAttemptsDirectory, log });
    require('./tracker-mission-training-history.js').configure({ directory: options.trainingAttemptsDirectory, log });
  }
  const adapter = createTrackerMissionExecutionAdapter({
    log,
    ...(options.surroundings ? { surroundings: options.surroundings } : {}),
    ...(options.missionIntercom === 'v2' ? { missionIntercom: 'v2' } : {}),
    ...(typeof options.getSceneObjects === 'function' ? { getSceneObjects: options.getSceneObjects } : {}),
    ...(typeof options.getPaxRadioList === 'function' ? { getPaxRadioList: options.getPaxRadioList } : {}),
    ...(typeof options.paxNotesDirectory === 'string' ? { paxNotesDirectory: options.paxNotesDirectory } : {}),
    ...(options.paxNotes ? { paxNotes: options.paxNotes } : {}),
    // Geplante Aufgaben (docs/Pax Tasks.md): Ablage, Funk-Standby aus dem Hauptprozess, Luftraum-Vorausschau.
    ...(typeof options.paxTasksDirectory === 'string' ? { paxTasksDirectory: options.paxTasksDirectory } : {}),
    ...(options.paxTasks ? { paxTasks: options.paxTasks } : {}),
    ...(typeof options.tunePaxRadio === 'function' ? { tunePaxRadio: options.tunePaxRadio } : {}),
    ...(options.airspaceAhead ? { airspaceAhead: options.airspaceAhead } : {}),
    // Such-Aktion (v688): zweite Antwort sofort abarbeiten, nicht erst beim naechsten Telemetrie-Takt.
    onPaxSpeechQueued: () => { if (effectRunner) effectRunner.drain().catch(error => log(`MISSION_PAX_LOOK_ERROR error=${error?.message || error}`)); },
    now: options.now,
    random: options.random,
    syncInitialPayload: options.syncInitialPayload === true,
    allowIntentRevisionRebase: options.allowIntentRevisionRebase === true,
    getPilotId: options.getPilotId,
    authorityManager,
    flightLog: options.flightLog
  });
  const poiDriver = poiRuntime.createAuthorityDriver({
    authorityManager,
    applySystemEvent: request => adapter.applySystemEvent(request)
  });
  const trainingDriver = aptTraining.createDriver({authorityManager,applySystemEvent:request=>adapter.applySystemEvent(request)});
  let simulatorEffects = null;
  let simulatorPayloadSyncBeforeStart = null;
  let simulatorPayloadSyncManifestState = null;
  let cancelSimulatorPayloadSync = null;
  let cleanupExecutionRun = null;
  let simulatorSetAircraftPosition = null;
  let recoveryDrain = Promise.resolve();
  let cargoCheckpointRecovery = options.recoverCargoCheckpoint === true
    ? createCargoCheckpointRecovery(authorityManager, log) : null;
  // Every recovery keeps its ACK ownership after a newer one replaced it.
  const cargoRecoveries = cargoCheckpointRecovery ? [cargoCheckpointRecovery] : [];
  const sceneRecoveryPrefix = `interruption-scene-${Date.now().toString(36)}-`;
  let sceneRecoverySequence = 0;
  let simulatorDispatchCommand = null;
  let boardingMarkerSequence = 0;
  let boardingMarkersRunId = '';
  let boardingMarkersClearing = false;
  // Last telemetry sample on the ground without movement (same limit as GROUND_STILL).
  let aircraftStationary = false;
  let interruption = null;
  const reconcileCargoCheckpoint = () => {
    if (interruption?.blocksRebuild()) return;
    cargoCheckpointRecovery?.reconcile(simulatorEffects, getSimulatorPosition(), simulatorPayloadSyncManifestState);
  };
  let effectRunner = null;
  let bushDeparturePending = null;
  let autoClosePromise = null;
  // Sim beendet nach dem Ausladen (User-Entscheidung 09.12.2026): zaehlt wie „Mission beenden“.
  // Gesetzt nur fuer den Lauf, der beim Trennen schon ausgeladen am Ziel stand.
  let simulatorEndedRunId = '';
  const executionEffectPlan = () => typeof authorityManager.getExecutionEffectPlan === 'function'
    ? authorityManager.getExecutionEffectPlan()
    : authorityManager.getActiveRun({ includeBundle: true })?.resumeBundle?.executionEffectPlan;
  let narrativeRouteCache = { key: '', points: [] };
  let lastTelemetryDiagnosticKey = '';
  let lastTelemetryDiagnosticAt = 0;
  // Testerbefund 06.12.2026: AIRBORNE kam nie an, abgelehnte Telemetrie-Ergebnisse waren stumm.
  let lastTelemetryRejectKey = '';
  let lastTelemetryRejectAt = 0;
  let lastTelemetryRejectError = '';
  let lastAirborneMismatchAt = null;
  let airborneUnseenSince = null;
  let lastFinalizationRetryAt = 0;
  let poiPaused = false;
  let trainingGateDiagnostic = { runId: null, signature: '', loggedAt: 0 };
  const motionBuffer = createFlightMotionBuffer();
  const RESUME_STRESS_GRACE_MS = 20000;
  let motionGraceUntil = 0;
  const clockNow = typeof options.now === 'function' ? options.now : () => Date.now();
  let motionInputConnected = false;
  const dispatchSimulatorEffect = request => {
    if (!simulatorEffects && simulatorEndedRunId && request?.runId === simulatorEndedRunId) {
      // Der Sim ist zu: es gibt keine Szene mehr aufzuraeumen oder zu zeigen.
      log(`MISSION_SIM_END_EFFECT effect=${request.effect?.effectId || request.commandId || ''} type=${request.effect?.type || ''} status=completed_without_simulator`);
      return completeLocalEffect(request);
    }
    if (!simulatorEffects) {
      return { ok: false, status: 'blocked', error: 'mission_simulator_not_connected', sideEffect: false };
    }
    return simulatorEffects.dispatch(request);
  };
  const completeLocalEffect = request => ({
    ok: true,
    status: 'completed',
    sideEffect: false,
    commandId: request?.commandId || null
  });
  const bushWeatherText = bushPickupVoice.weatherContext;
  const missingEffectHandler = type => request => ({
    ok: false,
    status: 'blocked',
    error: `${type}_handler_missing`,
    terminal: false,
    sideEffect: false,
    commandId: request?.commandId || null
  });
  const fallbackPayloadOutcome = (result = {}, error = null) => ({
    schema: 'ga.mission-payload-outcome.v1',
    status: error || result?.ok !== true ? 'warning' : 'ok',
    override: Boolean(error || result?.ok !== true),
    adapter: null,
    error: error
      ? String(error?.code || error?.message || error).trim().slice(0, 180)
      : (result?.ok !== true ? String(result?.error || 'payload_sync_failed').trim().slice(0, 180) : null),
    plan: null,
    verification: null,
    updatedAt: null
  });
  const configuredPayloadSyncBeforeStart = typeof options.payloadSyncBeforeStart === 'function'
    ? options.payloadSyncBeforeStart
    : null;
  const payloadSyncBeforeStart = request => {
    const handler = simulatorPayloadSyncBeforeStart || configuredPayloadSyncBeforeStart;
    if (!handler) return missingEffectHandler('mission_payload_sync')(request);
    const snapshot = authorityManager.getExecutionSnapshot?.() || null;
    return handler({
      ...request,
      manifest: snapshot?.manifest || snapshot?.state?.manifest || null,
      payloadContext: request?.effect?.payload?.payloadContext || null
    });
  };
  const payloadSyncManifestState = request => {
    const handler = simulatorPayloadSyncManifestState;
    if (!handler) return missingEffectHandler('mission_payload_manifest_sync')(request);
    const snapshot = authorityManager.getExecutionSnapshot?.() || null;
    const scheduled = Promise.resolve(handler({
      ...request,
      manifest: snapshot?.manifest || snapshot?.state?.manifest || null,
      payloadContext: request?.effect?.payload?.payloadContext || null
    }));
    scheduled.then(async result => {
      const status = String(result?.status || '').trim().toLowerCase();
      if (status === 'cancelled') return;
      const acknowledged = await effectRunner.acknowledge({
        effectId: request.effect?.effectId || request.commandId,
        status: 'completed',
        ...(status !== 'superseded'
          ? { result: result?.payloadOutcome || fallbackPayloadOutcome(result) }
          : {})
      });
      if (!acknowledged.ok) {
        log(`MISSION_PAYLOAD_EFFECT_ACK_ERROR effect=${request.effect?.effectId || request.commandId || ''} error=${acknowledged.error || acknowledged.status || 'unknown'}`);
        return;
      }
      await settleEffects(`payload-ack:${status || 'completed'}`, request.effect?.effectId || request.commandId || 'payload');
    }).catch(async error => {
      const effectId = request.effect?.effectId || request.commandId;
      log(`MISSION_PAYLOAD_EFFECT_ERROR effect=${effectId || ''} error=${error?.code || error?.message || error}`);
      const acknowledged = await effectRunner.acknowledge({
        effectId,
        status: 'completed',
        result: fallbackPayloadOutcome({}, error)
      });
      if (acknowledged.ok) {
        await settleEffects('payload-ack:error', effectId || 'payload');
      }
    });
    return {
      ok: true,
      status: 'pending',
      sideEffect: false,
      commandId: request.commandId || request.effect?.effectId || null
    };
  };
  let getSimulatorPosition = () => null;
  const playBoardingVoice = typeof options.playBoardingVoice === 'function'
    ? request => options.playBoardingVoice({ ...request, livePosition: getSimulatorPosition() })
    : missingEffectHandler('mission_boarding_voice');
  const requestBushVoice = (stage, triggerAt, flightData = null) => {
    const snapshot = authorityManager.getExecutionSnapshot?.();
    const bushPlan = executionEffectPlan()?.bushPickup;
    const context = bushPlan?.voiceContext;
    if (!snapshot || !context || typeof options.playBoardingVoice !== 'function') return false;
    const cargo = context.pickupKind === 'cargo';
    const boardingStage = cargo ? 'cargo_pickup_boarding' : 'pickup_boarding';
    const departureStage = cargo ? 'cargo_pickup_departure' : 'pickup_departure';
    if (![boardingStage, departureStage].includes(stage)) return false;
    if (snapshot.state.effects.some(effect => effect.type === 'voice.bush' && effect.payload?.stage === stage)) return true;
    const memory = bushPickupVoice.normalizeMemory(snapshot.state.voice?.bushMemory || {});
    let rendered;
    const latestTelemetry = flightData || authorityManager.getExecutionRuntimeContext?.({ missionId: snapshot.missionId, runId: snapshot.runId })?.latestTelemetry;
    try { rendered = bushPickupVoice.render(context, { stage, previous: memory, weatherText: bushWeatherText(latestTelemetry) || context.weatherText }); }
    catch (error) { log(`MISSION_BUSH_VOICE_RENDER_ERROR stage=${stage} error=${error?.message || error}`); return false; }
    const template = executionEffectPlan()?.effects?.['voice.boarding']?.recipe || {};
    const resolvedRecipe = boardingVoiceCore.createRecipe({
      ...template, missionId: snapshot.missionId, hasPassenger: true, kind: 'boarding',
      prompt: rendered.prompt, fallbackText: '', playCue: false, cue: { id: 'none' },
      taskDomain: 'bush_pickup', speaker: rendered.speaker || context.speaker,
      boardingWeather: template.boardingWeather,
      audioEnabled: context.audioEnabled !== false, textModels: context.textModels, ttsModels: context.ttsModels,
      ttsHedgeEnabled: context.ttsHedgeEnabled, ttsHedgeDelayMs: context.ttsHedgeDelayMs
    });
    const result = adapter.applySystemEvent({ missionId: snapshot.missionId, runId: snapshot.runId,
      type: 'BUSH_VOICE_REQUESTED', eventId: `${snapshot.runId}:bush-voice:${stage}`,
      payload: { kind: stage, stage, resolvedRecipe, bushMemory: memory, triggerAt: Number(triggerAt) || Date.now() } });
    if (result?.ok) {
      effectRunner.drain().catch(error => log(`MISSION_BUSH_VOICE_ERROR stage=${stage} error=${error?.message || error}`));
      return true;
    }
    return false;
  };
  const configuredFarewellVoice = typeof options.playFarewellVoice === 'function'
    ? options.playFarewellVoice
    : completeLocalEffect;
  const playFarewellVoice = request => configuredFarewellVoice({
    ...request,
    farewellRecipe: adapter.getFarewellVoiceRecipe?.() || null,
    farewellContext: adapter.getFarewellAuthorityContext?.() || null,
    farewellDynamicContext: adapter.getFarewellDynamicContext?.() || null
  });
  const playBushVoice = request => playBoardingVoice({
    ...request,
    resolvedRecipe: request.effect?.payload?.resolvedRecipe || null,
    recipe: request.effect?.payload?.resolvedRecipe || null,
    bushVoice: true
  });
  const suppressBushOutboundVoice = type => {
    const snapshot = authorityManager.getExecutionSnapshot?.();
    return !!snapshot?.state?.bushTask && snapshot.state.bushTask.kind === 'pickup_return'
      && snapshot.state.progress?.returnLeg !== true && type !== 'voice.boarding';
  };
  const configuredPrepareFarewellVoice = typeof options.prepareFarewellVoice === 'function'
    ? options.prepareFarewellVoice
    : (typeof options.playFarewellVoice?.prepare === 'function' ? options.playFarewellVoice.prepare : null);
  const prepareFarewellVoice = request => configuredPrepareFarewellVoice?.({
    ...request,
    farewellRecipe: adapter.getFarewellVoiceRecipe?.() || null,
    farewellContext: adapter.getFarewellAuthorityContext?.() || null,
    farewellDynamicContext: adapter.getFarewellDynamicContext?.({ anticipateDelivery: true }) || null
  });
  const playComplianceVoice = typeof options.playComplianceVoice === 'function'
    ? options.playComplianceVoice
    : completeLocalEffect;
  const recordAuthoritySanction = typeof options.recordAuthoritySanction === 'function'
    ? options.recordAuthoritySanction
    : missingEffectHandler('crewboard.authority_sanction');
  const releaseComplianceLogically = async request => {
    const delayMs = Math.max(0, Math.min(5000, Number(request?.effect?.payload?.delayMs) || 900));
    if (delayMs > 0) await new Promise(resolve => setTimeout(resolve, delayMs));
    return completeLocalEffect(request);
  };
  // Voice rendering/playback has its own persistent ACK gate. It must not hold
  // the effect pump while independent manifest/payload changes are waiting.
  const voiceOperations = new Map();
  let voiceLane = Promise.resolve();
  let bushPrewarmRun = '';
  // Landungskommentar: letzter Takt einer Pause (eine Pause ist keine Datenlücke) und zuletzt geloggter Wartegrund.
  let landingPausedAt = null, landingReason = '';
  const trainingFinal = trainingApproachCore.createApproach();
  const bushPrewarmClaims = new Set();
  // Ein Takt der Landungserkennung, dazu höchstens eine Ansage (Umbauplan §26.14).
  const observeLandingVoice = ({ context, previous, sample, triggerAt, arrival, offDestinationDue }) => {
    const fresh = authorityManager.getExecutionSnapshot();
    const flags = fresh.state.flags;
    const settings = options.getAudioSettings?.();
    const paxItems = fresh.state.manifest.items.filter(item => item.itemType === 'passenger');
    const pickup = fresh.state.bushTask?.kind === 'pickup_return';
    const returnLeg = fresh.state.progress.returnLeg === true || fresh.state.bushTask?.progress?.returnLeg === true;
    const voices = fresh.state.effects.filter(effect => effect.type.startsWith('voice.'));
    const observed = landingVoiceCore.observe(previous, {
      now: triggerAt, resumedAt: landingPausedAt, sample, lastVoiceId: voices.at(-1)?.effectId, arrival, offDestinationDue,
      calm: landingVoiceCore.training(context),
      aboard: flags.active && flags.boardingConfirmed && !!context.passenger && (!pickup || returnLeg)
        && (!paxItems.length || paxItems.some(item => item.status === 'loaded')),
      voiceOn: settings ? settings.enabled === true && settings.paxEnabled === true : context.audioEnabled !== false,
      protectedMotion: context.motionProtectionEnabled === true,
      ending: flags.closingPending || flags.farewellStarted || flags.farewellCompleted || flags.unloadConfirmed,
      busy: voiceOperations.size > 0 || voices.some(effect => effect.status === 'requested')
    });
    // Flugtraining: Der Endteil gehört zur Bewertung der Landung. Er wird beim Aufsetzen festgehalten.
    if (landingVoiceCore.training(context)) {
      const approach = trainingFinal.observe({ ...sample, observedAt: triggerAt });
      if (approach && context.motionProtectionEnabled !== true) {
        observed.state.approach = approach;
        log(`TRAINING_APPROACH speed=${approach.speed || 'unknown'} sink=${approach.sink || 'unknown'} direction=${approach.direction || 'unknown'}`);
      } else if (sample.onGround === false && Number(sample.aglFt) > 300) observed.state.approach = null; // neuer Anflug, kein Hüpfer
    }
    const approach = observed.state.approach || null;
    let triggered = false;
    if (observed.request) {
      const { form, stage, touch, at } = observed.request;
      const feeling = landingVoiceCore.feelingOf(context, adapter.getDistressInputs?.()?.nausea, triggerAt);
      const text = form === 'comment' ? { kind: 'landing_roll', label: 'Nach der Landung', prompt: landingVoiceCore.commentPrompt(context, stage, feeling, touch, approach) }
        : observeFlightVoice(context, {}, { now: triggerAt, flightData: sample, motionProtectionEnabled: context.motionProtectionEnabled,
          landingRoll: { landing: landingVoiceCore.rollFacts(stage, feeling, touch) } }).effects[0];
      const accepted = text?.prompt ? adapter.applySystemEvent({ missionId: fresh.missionId, runId: fresh.runId, type: 'APT_FLIGHT_VOICE_REQUESTED',
        eventId: `landing:${fresh.runId}:${form}:${at}`, payload: { ...text, delayMs: 0, landing: { form, stage },
          fallbackText: landingVoiceCore.fallbackText(stage, feeling, context, touch, approach), triggerAt } }) : null;
      triggered = accepted?.ok === true;
      if (!triggered && observed.state.last) observed.state.last = { ...observed.state.last, said: false };
      log(`MISSION_LANDING_VOICE form=${form} stage=${stage || 'unknown'} queasy=${!!feeling} hop=${touch?.hop ? 1 : 0} off=${touch?.off ? (touch.off.far ? 'far' : 'some') : 'none'} accepted=${triggered}`);
    } else if (observed.reason && observed.reason !== landingReason) log(`MISSION_LANDING_VOICE reason=${observed.reason}`);
    landingReason = observed.request ? '' : observed.reason;
    return { state: observed.state, triggered, form: observed.request?.form || '' };
  };
  // Flugplatz-Training: nur dieser Baustein, ohne Flugkontext und ohne die übrigen Flugansagen.
  let trainingLanding = { runId: '', context: null };
  const observeTrainingLanding = (snapshot, sample) => {
    if (trainingLanding.runId !== snapshot.runId) trainingLanding = { runId: snapshot.runId,
      context: landingVoiceCore.trainingContext(authorityManager.getExecutionTrainingRecipe?.()) };
    if (!trainingLanding.context) return;
    const previous = adapter.getFlightVoiceState();
    const landing = observeLandingVoice({ context: trainingLanding.context, previous: previous?.landing, sample,
      triggerAt: Number(sample.observedAt) || Date.now(), arrival: false, offDestinationDue: false });
    adapter.setFlightVoiceState({ ...previous, landing: landing.state }, landing.triggered);
    if (landing.triggered) effectRunner.drain().catch(error => log(`MISSION_LANDING_VOICE_ERROR ${error?.message || error}`));
  };
  // Die Verabschiedung wird nach dem Aufsetzen vorbereitet, sobald die Stufe feststeht; sonst wäre sie beim Aussteigen veraltet.
  let farewellPrewarm = null;
  const prewarmFarewell = sample => {
    if (!farewellPrewarm) return;
    const run = authorityManager.getActiveRun();
    const flags = authorityManager.getExecutionSnapshot?.()?.state?.flags || {};
    const waited = (Number(sample.observedAt) || Date.now()) - farewellPrewarm.at;
    if (run?.runId !== farewellPrewarm.runId || flags.farewellStarted || flags.farewellCompleted
        || sample.onGround === false && waited > landingVoiceCore.WAIT_MS) { farewellPrewarm = null; return; }
    if (sample.onGround !== true || waited < landingVoiceCore.WAIT_MS && !flags.unloadConfirmed && !flags.closingPending && !landingVoiceCore.settled(adapter.getFlightVoiceState?.()?.landing)) return;
    farewellPrewarm = null;
    try {
      const prepared = prepareFarewellVoice({ missionId: run.missionId, runId: run.runId });
      if (prepared && typeof prepared.catch === 'function') {
        prepared.catch(error => log(`MISSION_FAREWELL_VOICE_PREWARM_ERROR reason=${error?.code || error?.message || error}`));
      }
    } catch (error) {
      log(`MISSION_FAREWELL_VOICE_PREWARM_ERROR reason=${error?.code || error?.message || error}`);
    }
  };
  const backgroundVoice = handler => request => {
    const id = request.effect.effectId;
    if (!voiceOperations.has(id)) {
      // Training: Eine Sofortansage wartet auf keine andere, ein Ergebnis nicht auf eine Antwort davor. Wer zuerst zu
      // hören ist, entscheidet dann der Sprachdienst.
      const priority = request.effect.payload?.trainingScope ? request.effect.payload.priority : '';
      const ahead = priority === 'urgent' || priority === 'result';
      const operation = (ahead ? Promise.resolve() : voiceLane).then(() => {
        const run=authorityManager.getActiveRun();
        if(run?.runId!==request.runId||run?.missionId!==request.missionId)return {ok:true,status:'completed'};
        return handler(request);
      }).catch(error => ({
        ok: true, status: 'completed', voiceOutcome: { schema: 'ga.mission-voice-outcome.v1', status: 'warning',
          kind: request.effect.type.replace('voice.', ''), playback: 'failed', error: error?.message || 'voice_effect_failed' }
      }));
      if (priority !== 'urgent') voiceLane = Promise.all([voiceLane, operation]).then(() => undefined, () => undefined);
      voiceOperations.set(id, operation);
      operation.then(async result => {
        const current = authorityManager.getExecutionSnapshot?.();
        if (current?.runId !== request.runId || current?.missionId !== request.missionId || result?.status === 'pending') return;
        await effectRunner.acknowledge({ effectId: id, status: result?.ok === true ? 'completed' : 'failed', result: result?.voiceOutcome });
        if (options.fairEffectScheduling === true) scheduleVoiceSettlement();
        else await settleEffects('voice-ack', id);
      }).catch(error => {
        log(`MISSION_VOICE_EFFECT_ERROR effect=${id} error=${error?.message || error}`);
      }).then(() => { voiceOperations.delete(id); });
    }
    return { ok: true, status: 'pending', sideEffect: true, commandId: id };
  };
  effectRunner = createTrackerMissionEffectRunner({
    fairScheduling: options.fairEffectScheduling === true,
    canDispatchEffect: effect => !interruption?.blocksEffects() && (!startReadiness
      || !['scene.prepare', 'scene.boarding', 'payload.sync_before_start'].includes(effect.type)
      || (Boolean(simulatorEffects) && startReadiness.snapshot().ready)),
    log,
    authorityManager,
    applySystemEvent: request => adapter.applySystemEvent(request),
    handlers: {
      'scene.prepare': dispatchSimulatorEffect,
      'scene.arrival': dispatchSimulatorEffect,
      'scene.target': dispatchSimulatorEffect,
      'smoke.spawn': dispatchSimulatorEffect,
      'smoke.clear': dispatchSimulatorEffect,
      'scene.boarding': dispatchSimulatorEffect,
      'voice.boarding': request => {
        const snapshot = authorityManager.getExecutionSnapshot?.();
        return snapshot?.state?.bushTask?.kind === 'pickup_return' && snapshot.state.progress?.returnLeg !== true
          ? completeLocalEffect(request) : backgroundVoice(playBoardingVoice)(request);
      },
      'voice.cargo': backgroundVoice(request => executionEffectPlan()?.cargoAudio
        ? playBoardingVoice(request) : completeLocalEffect(request)),
      'voice.flight': request => suppressBushOutboundVoice('voice.flight') ? completeLocalEffect(request) : backgroundVoice(playBoardingVoice)(request),
      'voice.bush': request => !request.effect?.payload?.resolvedRecipe || typeof options.playBoardingVoice !== 'function'
        ? missingEffectHandler('mission_bush_voice')(request) : backgroundVoice(playBushVoice)(request),
      'voice.poi': request => !request.effect?.payload?.resolvedRecipe || typeof options.playBoardingVoice !== 'function'
        ? missingEffectHandler('mission_poi_voice')(request)
        : backgroundVoice(playBoardingVoice)(request),
      'voice.approach': request => suppressBushOutboundVoice('voice.approach') ? completeLocalEffect(request) : backgroundVoice(playBoardingVoice)(request),
      'voice.farewell': backgroundVoice(playFarewellVoice),
      'voice.compliance_request': backgroundVoice(playComplianceVoice),
      'voice.compliance_result': backgroundVoice(playComplianceVoice),
      'payload.sync_before_start': payloadSyncBeforeStart,
      'payload.sync_manifest_state': payloadSyncManifestState,
      'scene.cargo_item_transition': dispatchSimulatorEffect,
      'scene.manual_pax': dispatchSimulatorEffect,
      'scene.bush_pickup_clear': dispatchSimulatorEffect,
      'scene.deboarding': dispatchSimulatorEffect,
      'scene.deboarding_continue': dispatchSimulatorEffect,
      'scene.compliance_visit': dispatchSimulatorEffect,
      'scene.compliance_departure': dispatchSimulatorEffect,
      'compliance.logical_release': releaseComplianceLogically,
      'crewboard.authority_sanction': recordAuthoritySanction,
      'cargo.pickup_confirmed': completeLocalEffect,
      'cargo.unload_confirmed': completeLocalEffect,
      'mission.close_requested': dispatchSimulatorEffect
    }
  });

  const logCheckpoint = (reason = 'runtime') => {
    const snapshot = authorityManager.getExecutionSnapshot?.();
    if (!snapshot) return false;
    const effects = Array.isArray(snapshot.state?.effects) ? snapshot.state.effects : [];
    log([
      'MISSION_EXECUTION_CHECKPOINT',
      `mission=${snapshot.missionId || 'none'}`,
      `run=${snapshot.runId || 'none'}`,
      `reason=${String(reason || 'runtime').replace(/\s+/g, '_').slice(0, 100)}`,
      `authorityRevision=${Number(snapshot.authorityRevision) || 0}`,
      `executionRevision=${Number(snapshot.executionRevision) || 0}`,
      `phase=${snapshot.state?.phase || 'unknown'}`,
      `stateHash=${snapshot.executionStateHash || 'none'}`,
      `effectsRequested=${effects.filter(effect => effect.status === 'requested').length}`,
      `effectsCompleted=${effects.filter(effect => effect.status === 'completed').length}`,
      `effectsFailed=${effects.filter(effect => effect.status === 'failed').length}`
    ].join(' '));
    try {
      onAuthorityChanged(reason, snapshot);
    } catch (error) {
      log(`MISSION_EXECUTION_NOTIFY_ERROR reason=${String(reason || 'runtime').replace(/\s+/g, '_').slice(0, 100)} error=${error?.message || error}`);
    }
    return true;
  };

  const finalizeIfClosed = (effectId = 'runtime') => {
    const snapshot = authorityManager.getExecutionSnapshot?.();
    if (snapshot?.state?.phase !== 'closed'
        || snapshot.state.effects.some(effect => effect.status === 'requested')
        || typeof authorityManager.finalizeExecutionRun !== 'function') return null;
    const flightRecord = adapter.finalizeFlightLog?.({ status: 'completed' }) || null;
    if (snapshot.recipe === 'poi' && flightRecord?.ok === false) {
      log(`MISSION_EXECUTION_FINALIZE_ERROR error=${flightRecord.error}`);
      return flightRecord;
    }
    const finalized = authorityManager.finalizeExecutionRun({
      commandId: `${effectId}:finalize`,
      pilotId: options.getPilotId?.(),
      reason: 'tracker-execution-close-ack'
    });
    if (!finalized.ok) log(`MISSION_EXECUTION_FINALIZE_ERROR error=${finalized.error || finalized.status || 'unknown'}`);
    else {
      log(`MISSION_EXECUTION_FINALIZED mission=${finalized.releasedRun?.missionId || ''} run=${finalized.releasedRun?.runId || ''} segments=${Math.max(0, Number(flightRecord?.segmentCount || 0))}`);
      try {
        onAuthorityChanged(`finalized:${effectId}`, null);
      } catch (error) {
        log(`MISSION_EXECUTION_NOTIFY_ERROR reason=finalized error=${error?.message || error}`);
      }
    }
    return finalized;
  };

  const maybeAutoCloseConfirmedUnload = async (reason = 'arrival-effects') => {
    if (autoClosePromise) return autoClosePromise;
    autoClosePromise = (async () => {
      const snapshot = authorityManager.getExecutionSnapshot?.();
      // The accepted unload confirmation is durable. Reuse it after a restart
      // instead of requiring a second click or a process-local continuation flag.
      if (snapshot?.executionAuthority !== 'tracker' || (snapshot.recipe !== 'apt' && !poiRuntime.hasLifecycle(authorityManager.getExecutionPoiRecipe?.()))
          || !snapshot.state?.flags?.unloadConfirmed) {
        return { ok: true, status: 'noop' };
      }
      if (!Array.isArray(snapshot.view?.allowedActions)
          || !snapshot.view.allowedActions.includes('request_close')) {
        return { ok: true, status: 'pending' };
      }
      const closed = adapter.executeIntent({
        commandId: `${snapshot.runId}:auto-close-after-unload`,
        intent: 'request_close',
        missionId: snapshot.missionId,
        runId: snapshot.runId,
        expectedRevision: snapshot.authorityRevision,
        reason: `auto-close:${reason}`
      });
      if (!closed.ok) return closed;
      await effectRunner.drain();
      logCheckpoint(`auto-close:${reason}`);
      finalizeIfClosed(`${snapshot.runId}:auto-close-after-unload`);
      return closed;
    })();
    try {
      return await autoClosePromise;
    } finally {
      autoClosePromise = null;
    }
  };

  // internal is only set by the tracker itself (taxi auto-start), never from a request.
  const runIntent = async (request = {}, internal = null) => {
    await recoveryDrain;
    const interrupted = await interruption.handleIntent(request);
    if (interrupted) return { ...interrupted, activeRun: authorityManager.getActiveRun() };
    const taxiStart = internal?.taxiAutoStart === true && String(request.intent || '').trim().toLowerCase() === 'start_mission';
    if (startReadiness && !taxiStart && START_INTENTS.has(String(request.intent || request.action || '').trim().toLowerCase())) {
      const readiness = startReadiness.snapshot();
      if (!simulatorEffects || !readiness.ready) return { ok: false, status: 'blocked', error: 'mission_cockpit_not_ready', startReadiness: readiness, sideEffect: false };
    }
    if (String(request.intent || request.action || '').trim().toLowerCase() === 'close_debrief') {
      const result = await authorityManager.closeExecutionDebrief(request);
      if (result.ok) {
        try { onAuthorityChanged('debrief-closed', request); }
        catch (error) { log(`MISSION_EXECUTION_NOTIFY_ERROR reason=debrief-closed error=${error.message}`); }
      }
      return result;
    }
    if (String(request.intent || request.action || '').trim().toLowerCase() === 'update_boarding_layout') {
      return updateBoardingLayout(request);
    }
    reconcileCargoCheckpoint();
    const recipe = authorityManager.getActiveRun()?.executionRecipe;
    const trainingIntent = ['training_ready', 'training_abort', 'training_extra', 'training_repeat_exercise', 'training_choose_exercise', 'training_repeat_instruction', 'training_end']
      .includes(String(request.intent || request.action || '').trim().toLowerCase());
    if (recipe === 'poi' || (recipe === 'apt' && trainingIntent)) {
      // Training clicks must capture the latest buffered preparation values.
      // Validate the controller's original revision before the private flush.
      // Only our own synchronous checkpoint may rebase that accepted request.
      const validated = adapter.validateIntent(request, internal);
      if (!validated.ok) return validated;
      const flushed = flushPoiCheckpoint('intent');
      if (!flushed.ok) return flushed;
      request = { ...request, expectedRevision: flushed.activeRun?.revision ?? validated.snapshot.authorityRevision };
    }
    if (String(request.intent || request.action || '').trim().toLowerCase() === 'abort_mission') {
      const validated = adapter.validateIntent(request);
      if (!validated.ok) return validated;
      let cleanup = { ok: true, status: 'simulator_not_connected', cleared: 0, sideEffect: false };
      if (cleanupExecutionRun) {
        try {
          cleanup = await cleanupExecutionRun({
            missionId: validated.snapshot.missionId,
            runId: validated.snapshot.runId,
            commandId: request.commandId,
            reason: String(request.payload?.reason || request.reason || 'mission-execution-abort')
          });
        } catch (error) {
          cleanup = { ok: false, status: 'error', error: error?.code || error?.message || String(error), cleared: 0, sideEffect: false };
        }
        if (!cleanup || cleanup.ok !== true) {
          return {
            ok: false,
            status: cleanup?.status || 'error',
            error: cleanup?.error || 'mission_execution_cleanup_failed',
            sideEffect: cleanup?.sideEffect === true,
            cleanup,
            activeRun: authorityManager.getActiveRun(),
            view: validated.snapshot.view
          };
        }
      } else if (typeof authorityManager.getExecutionPayloadRecovery === 'function') {
        const recovery = authorityManager.getExecutionPayloadRecovery({
          missionId: validated.snapshot.missionId,
          runId: validated.snapshot.runId
        });
        if (recovery?.writeAttempted === true && recovery?.restored !== true) {
          cleanup = {
            ok: true, status: 'warning', cleared: 0, sideEffect: false,
            payloadRestore: { status: 'warning', restored: false,
              error: 'mission_payload_restore_simulator_not_connected' }
          };
        }
      }
      const abortedRecord = adapter.finalizeFlightLog?.({ status: 'aborted' });
      if (validated.snapshot.recipe === 'poi' && abortedRecord?.ok === false) return abortedRecord;
      const aborted = authorityManager.abortExecutionRun({
        missionId: validated.snapshot.missionId,
        runId: validated.snapshot.runId,
        // The accepted abort already owns cleanup for this run. Telemetry may
        // advance its revision while SimConnect is awaited; run identity is
        // still checked atomically by abortExecutionRun.
        expectedRevision: authorityManager.getActiveRun()?.revision ?? validated.snapshot.authorityRevision,
        commandId: request.commandId,
        clientId: request.controllerSession?.clientId || 'tracker-execution-runtime',
        reason: String(request.payload?.reason || request.reason || 'mission-execution-abort'),
        resetToPlanned: request.payload?.resetToPlanned === true
          && ['efb', 'toolbar'].includes(request.controllerSession?.role)
      });
      if (aborted.ok) {
        log([
          'MISSION_EXECUTION_ABORTED',
          `mission=${aborted.releasedRun?.missionId || validated.snapshot.missionId}`,
          `run=${aborted.releasedRun?.runId || validated.snapshot.runId}`,
          `cleared=${Math.max(0, Number(cleanup?.cleared) || 0)}`,
          `cleanup=${String(cleanup?.status || 'ok').replace(/\s+/g, '_').slice(0, 80)}`,
          `payloadRestore=${String(cleanup?.payloadRestore?.status || 'noop').replace(/\s+/g, '_').slice(0, 80)}`,
          `source=${String(request.controllerSession?.role || 'unknown').replace(/\s+/g, '_').slice(0, 40)}`
        ].join(' '));
      }
      return { ...aborted, sideEffect: cleanup?.sideEffect === true, cleanup };
    }
    if (['poi_status', 'poi_orientation'].includes(request.intent)) request = { ...request, livePosition: getSimulatorPosition() };
    const cargoStartedAt = Date.now();
    // Pax-Landschaftsfragen (E3b) warten auf eine Kartenabfrage; alles andere bleibt synchron.
    const result = await adapter.executeIntent(request, internal);
    const cargoCommittedAt = Date.now();
    if (!result.ok) return result;
    if (request.intent === 'start_boarding' && boardingMarkersRunId) {
      const run = authorityManager.getActiveRun();
      if (run) dispatchBoardingMarkers(run, false).catch(() => null);
    }
    // Standalone ordering: commit the item, immediately queue its visual target,
    // then handle voice/payload and presentation independently. No global drain
    // or older unrelated effect may delay a new cargo target.
    if (request.intent === 'set_manifest_item') {
      effectRunner.startCargoEffects(result.effectsPending || result.effects || []).catch(error => {
        log(`MISSION_CARGO_DIRECT_ERROR command=${request.commandId || ''} error=${error?.message || error}`);
      });
      log(`MISSION_CARGO_DIRECT command=${request.commandId || ''} commitMs=${cargoCommittedAt - cargoStartedAt} startMs=${Date.now() - cargoCommittedAt}`);
    }
    if (request.intent === 'prepare_mission' && typeof options.prepareBoardingVoice === 'function') {
      // Preparation is best-effort and must never delay the intent ACK.
      Promise.resolve().then(() => options.prepareBoardingVoice({
        missionId: request.missionId, runId: request.runId, livePosition: getSimulatorPosition()
      })).catch(error => log(`MISSION_BOARDING_PREWARM_ERROR error=${error?.message || error}`));
    }
    const drainEffects = () => settleEffects(`intent:${request.intent || 'unknown'}`, request.commandId || 'intent');
    if (request.deferEffects === true) {
      // Yield beyond promise continuations so the durable intent ACK is sent first.
      new Promise(resolve => setImmediate(resolve)).then(drainEffects).catch(error => {
        log(`MISSION_EFFECT_DEFERRED_ERROR intent=${request.intent || 'unknown'} error=${error?.code || error?.message || error}`);
      });
      return {
        ...result,
        activeRun: authorityManager.getActiveRun(),
        effectDispatch: {
          status: 'scheduled',
          pendingCount: effectRunner.publicState().pendingEffects.length
        }
      };
    }
    const effects = await drainEffects();
    return {
      ...result,
      activeRun: authorityManager.getActiveRun(),
      effectDispatch: {
        status: effects.status,
        pendingCount: effects.pendingCount
      }
    };
  };
  const executeIntent = request => runIntent(request, null);

  // All completed asynchronous work follows the same gate/notification order.
  let voiceSettlementScheduled = false, voiceSettlementRunning = false, voiceSettlementDirty = false;
  const scheduleVoiceSettlement = () => {
    voiceSettlementDirty = true;
    if (voiceSettlementScheduled || voiceSettlementRunning) return;
    voiceSettlementScheduled = true;
    setImmediate(async () => {
      voiceSettlementScheduled = false;
      voiceSettlementDirty = false;
      voiceSettlementRunning = true;
      try { await settleEffects('voice-acks', 'voice-acks'); }
      catch (error) { log(`MISSION_VOICE_SETTLEMENT_ERROR error=${error?.message || error}`); }
      finally {
        voiceSettlementRunning = false;
        if (voiceSettlementDirty) scheduleVoiceSettlement();
      }
    });
  };

  const settleEffects = async (reason, effectId) => {
    const effects = await effectRunner.drain();
    logCheckpoint(reason);
    await maybeAutoCloseConfirmedUnload(reason);
    finalizeIfClosed(effectId);
    return effects;
  };

  const requestFireSceneRecovery = () => {
    const recoveringFire = authorityManager.getExecutionSnapshot();
    if (recoveringFire?.state.flags.active && authorityManager.getExecutionPoiRecipe?.()?.taskDomain === 'fire_watch'
        && recoveringFire.state.effects.some(effect => effect.type === 'smoke.spawn')
        && !recoveringFire.state.effects.some(effect => effect.type === 'smoke.spawn' && effect.status === 'requested')) {
      // SimConnect/parent restart loses object ownership. Recreate only the fire
      // scene, using the original replace-before-spawn path; no task/voice replay.
      adapter.applySystemEvent({ type: 'FIRE_SCENE_RECOVERY_REQUESTED', missionId: recoveringFire.missionId,
        runId: recoveringFire.runId, eventId: `${recoveringFire.runId}:fire-scene-recovery:${recoveringFire.executionRevision + 1}` });
    }
  };

  // Start scene rebuilt after the pilot moved the boarding points; same path as
  // the interruption recovery, so no effect is added to the execution state.
  const respawnPrepareScene = (reason) => {
    const snapshot = authorityManager.getExecutionSnapshot();
    if (!snapshot || !simulatorEffects) return 'simulator_not_connected';
    const effects = snapshot.state.effects || [];
    if (effects.some(effect => effect.type === 'scene.prepare' && effect.status === 'requested')) return 'prepare_pending';
    const prepare = effects.filter(effect => effect.type === 'scene.prepare' && effect.status === 'completed').at(-1);
    if (!prepare) return 'not_spawned_yet';
    const effectId = `${sceneRecoveryPrefix}${++sceneRecoverySequence}`;
    Promise.resolve(simulatorEffects.dispatch({
      missionId: snapshot.missionId, runId: snapshot.runId, commandId: effectId,
      effect: { effectId, type: prepare.type, payload: prepare.payload || {} }
    })).catch(error => log(`MISSION_BOARDING_LAYOUT_RESPAWN_ERROR error=${error?.message || error}`));
    log(`MISSION_BOARDING_LAYOUT_RESPAWN run=${snapshot.runId} reason=${reason}`);
    return 'respawned';
  };

  const livePositionCommandFields = () => {
    const raw = getSimulatorPosition() || {};
    const lat = Number(raw.lat), lon = Number(raw.lon ?? raw.lng);
    const altFt = Number(raw.altFt ?? raw.alt), hdg = Number(raw.hdg ?? raw.heading);
    if (![lat, lon, hdg].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    return { lat, lon, altFt: Number.isFinite(altFt) ? altFt : 0, hdg };
  };

  // Cones at the boarding points: a preview owned by the run, cleared with it.
  const dispatchBoardingMarkers = async (run, spawn, labels = null) => {
    if (!simulatorDispatchCommand) return 'simulator_not_connected';
    const plan = executionEffectPlan();
    const sceneId = boardingLayoutCore.markerSceneId(plan);
    if (!sceneId) return 'not_supported';
    if (!spawn && boardingMarkersRunId !== run.runId) return 'unchanged';
    const position = livePositionCommandFields();
    const items = spawn ? boardingLayoutCore.buildMarkerItems(plan, labels) : [];
    if (spawn && (!position || items.length < 2)) return 'position_missing';
    const commandId = `${run.runId}:boarding-markers:${++boardingMarkerSequence}-${Date.now().toString(36)}`;
    const command = spawn
      ? { type: 'mission_scene_spawn', commandId, missionId: run.missionId, runId: run.runId, sceneId,
        reason: 'boarding-layout-markers', ...position, items }
      : { type: 'mission_scene_clear', commandId, missionId: run.missionId, runId: run.runId, sceneId,
        reason: 'boarding-layout-markers-clear' };
    try {
      const result = await simulatorDispatchCommand(command);
      if (result?.ok === false) return result.error || 'dispatch_failed';
    } catch (error) {
      log(`MISSION_BOARDING_MARKERS_ERROR error=${error?.message || error}`);
      return 'dispatch_failed';
    }
    boardingMarkersRunId = spawn ? run.runId : '';
    return spawn ? 'spawned' : 'cleared';
  };

  // Cones belong to the parked aircraft: they go as soon as it moves.
  const observeStationary = sample => {
    // Paused and menu samples carry no movement data; the last real state stays.
    if (typeof sample?.onGround !== 'boolean') return;
    aircraftStationary = sample.onGround === true && typeof sample.gsKts === 'number' && sample.gsKts >= 0 && sample.gsKts <= 2;
    const moving = sample.onGround === false || (typeof sample.gsKts === 'number' && sample.gsKts > 2);
    if (!moving || !boardingMarkersRunId || boardingMarkersClearing) return;
    const run = authorityManager.getActiveRun();
    if (!run || run.runId !== boardingMarkersRunId) return;
    boardingMarkersClearing = true;
    dispatchBoardingMarkers(run, false)
      .then(markers => log(`MISSION_BOARDING_MARKERS_MOVING run=${run.runId} markers=${markers}`))
      .catch(() => null).then(() => { boardingMarkersClearing = false; });
  };

  const updateBoardingLayout = async (request = {}) => {
    const run = authorityManager.getActiveRun();
    if (!run || run.executionAuthority !== 'tracker') return { ok: false, status: 'blocked', error: 'mission_execution_authority_web', sideEffect: false };
    if (String(request.missionId || '') !== run.missionId || String(request.runId || '') !== run.runId) {
      return { ok: false, status: 'conflict', error: 'mission_run_conflict', sideEffect: false, activeRun: run };
    }
    const payload = request.payload && typeof request.payload === 'object' ? request.payload : {};
    const markersOff = payload.markers === false ? await dispatchBoardingMarkers(run, false) : null;
    const updated = await authorityManager.updateExecutionBoardingLayout({
      missionId: run.missionId, runId: run.runId, commandId: request.commandId, layout: payload.layout,
      stationary: aircraftStationary
    });
    // After boarding began cones are only placed beside a standing aircraft.
    const markersAllowed = updated?.late !== true || aircraftStationary;
    if (!updated?.ok) {
      const slots = updated?.aircraft ? ` mission=${updated.aircraft.missionSlot || '-'} requested=${updated.aircraft.requestedSlot || '-'}` : '';
      // Refused edit: the cones still show the points the mission really uses.
      const markers = markersOff || (payload.markers === true && markersAllowed && ['boarding_layout_aircraft_mismatch', 'boarding_layout_cargo_moved', 'boarding_layout_locked'].includes(updated?.error)
        ? await dispatchBoardingMarkers(run, true) : 'unchanged');
      log(`MISSION_BOARDING_LAYOUT_REJECTED run=${run.runId} error=${updated?.error || 'unknown'}${slots} markers=${markers}`);
      return { ...updated, boardingLayout: { markers, ...(updated?.aircraft ? { aircraft: updated.aircraft } : {}) }, activeRun: authorityManager.getActiveRun() };
    }
    // Late edit: boarded passengers and loaded cargo must not reappear outside.
    const sceneWanted = updated.changed === true || payload.respawn === true;
    const scene = sceneWanted && updated.late === true ? 'kept' : sceneWanted
      ? respawnPrepareScene(updated.changed ? 'layout-changed' : 'respawn-requested') : 'unchanged';
    const markers = markersOff
      || (payload.markers === true || (boardingMarkersRunId === run.runId && updated.changed === true)
        ? !markersAllowed ? 'not_stationary' : await dispatchBoardingMarkers(run, true, Array.isArray(payload.markerLabels) ? payload.markerLabels : null)
        : 'unchanged');
    log(`MISSION_BOARDING_LAYOUT run=${run.runId} changed=${updated.changed ? 1 : 0} revision=${updated.layoutRevision || 0} scene=${scene} markers=${markers}${updated.aircraftChanged ? ` aircraft=${updated.aircraft.missionSlot}->${updated.aircraft.requestedSlot}` : ''}`);
    const acted = updated.changed === true || scene === 'respawned' || ['spawned', 'cleared'].includes(markers);
    return { ok: true, status: acted ? 'ok' : 'noop', sideEffect: scene === 'respawned' || ['spawned', 'cleared'].includes(markers),
      boardingLayout: { changed: updated.changed === true, aircraftChanged: updated.aircraftChanged === true, layoutRevision: updated.layoutRevision || null, scene, markers },
      activeRun: authorityManager.getActiveRun() };
  };

  // Scenes the simulator lost with its restart. Recreate the desired state of
  // the current phase from already completed effects; never replay voice,
  // tasks or phase transitions, and never add effects to the execution state.
  // `aircraftRelative` scenes stand at the aircraft, the others at planned points.
  const restoreInterruptedScenes = (aircraftRelative) => {
    const snapshot = authorityManager.getExecutionSnapshot();
    if (!snapshot || !simulatorEffects) return 0;
    const { state } = snapshot;
    const lastCompleted = type => state.effects.filter(effect => effect.type === type && effect.status === 'completed').at(-1) || null;
    const restore = [];
    if (aircraftRelative) {
      if (['prepare', 'boarding'].includes(state.phase) && !state.flags.boardingSceneConfirmed) {
        const prepare = lastCompleted('scene.prepare');
        if (prepare) restore.push(prepare);
      }
    } else {
      const target = lastCompleted('scene.target');
      if (target) restore.push(target);
      const pickupCleared = state.effects.some(effect => effect.type === 'scene.bush_pickup_clear' && effect.status === 'completed');
      const arrival = lastCompleted('scene.arrival');
      if (arrival && !pickupCleared && !state.flags.deboardingCompleted) restore.push(arrival);
    }
    for (const effect of restore) {
      const effectId = `${sceneRecoveryPrefix}${++sceneRecoverySequence}`;
      Promise.resolve(simulatorEffects.dispatch({
        missionId: snapshot.missionId,
        runId: snapshot.runId,
        commandId: effectId,
        effect: { effectId, type: effect.type, payload: effect.payload || {} }
      })).catch(error => log(`MISSION_SCENE_RECOVERY_ERROR type=${effect.type} error=${error?.message || error}`));
    }
    log(`MISSION_SCENE_RECOVERY run=${snapshot.runId} phase=${state.phase} scope=${aircraftRelative ? 'aircraft' : 'planned'} scenes=${restore.map(effect => effect.type).join(',') || 'none'}`);
    return restore.length;
  };

  const syncInterruptedPayload = () => {
    const snapshot = authorityManager.getExecutionSnapshot();
    if (!snapshot || !simulatorPayloadSyncManifestState) return;
    Promise.resolve(simulatorPayloadSyncManifestState({ missionId: snapshot.missionId, runId: snapshot.runId,
      commandId: `${sceneRecoveryPrefix}payload-${++sceneRecoverySequence}`, manifest: snapshot.state.manifest, reason: 'interruption-recovery' }))
      .catch(error => log(`MISSION_INTERRUPTION_PAYLOAD_ERROR error=${error?.message || error}`));
  };

  // Cargo objects and the waiting passenger stand at the aircraft.
  const restoreAircraftRelative = () => {
    if (options.recoverCargoCheckpoint === true) {
      // Fresh projection of the saved cargo/payload desired state for this resume.
      cargoCheckpointRecovery = createCargoCheckpointRecovery(authorityManager, log);
      cargoRecoveries.push(cargoCheckpointRecovery);
      cargoCheckpointRecovery.reconcile(simulatorEffects, getSimulatorPosition(), simulatorPayloadSyncManifestState);
    } else {
      syncInterruptedPayload();
    }
    restoreInterruptedScenes(true);
  };

  const rebuildAfterInterruption = (current) => {
    if (!simulatorEffects) return { ok: false, error: 'mission_simulator_not_connected' };
    // After a restart elsewhere on the ground the aircraft is not yet back at
    // its stand: write the payload now, place aircraft-side objects on arrival.
    const groundZonePending = current?.zone && !current.zone.airborne && current.decidedBy !== 'auto';
    if (groundZonePending) syncInterruptedPayload();
    else restoreAircraftRelative();
    restoreInterruptedScenes(false);
    requestFireSceneRecovery();
    return { ok: true };
  };

  interruption = createMissionInterruptionController({
    authorityManager,
    log,
    now: options.now,
    onChanged: reason => {
      try { onAuthorityChanged(reason, authorityManager.getExecutionSnapshot?.()); }
      catch (error) { log(`MISSION_EXECUTION_NOTIFY_ERROR reason=${reason} error=${error.message}`); }
    },
    simulatorAttached: () => Boolean(simulatorEffects),
    worldReady: () => startReadiness ? startReadiness.snapshot().worldReady === true : Boolean(simulatorEffects),
    rebuild: rebuildAfterInterruption,
    anchorFor: (snapshot, position) => {
      if (position && position.onGround === false) return null;
      const ends = missionRouteEnds(authorityManager.getActiveRun({ includeBundle: true }));
      if (!ends) return null;
      // Not yet airborne: the departure airport; landed and handling the arrival: the destination.
      if (snapshot.state.progress?.airborneSeen !== true) return ends.departure ? { kind: 'departure', ...ends.departure } : null;
      if (['end_unloading', 'end_ready'].includes(snapshot.state.phase)) return ends.destination ? { kind: 'destination', ...ends.destination } : null;
      return null;
    },
    setAircraftPosition: target => simulatorSetAircraftPosition ? simulatorSetAircraftPosition(target) : { ok: false, error: 'mission_simulator_not_connected' },
    onResumed: (mode, record) => {
      if (mode === 'ground' && record?.zone && !record.zone.airborne) restoreAircraftRelative();
      // Comfort and cargo stress pause while the aircraft settles after the
      // resume (teleport/air start/reload); flying continues to count.
      motionGraceUntil = clockNow() + RESUME_STRESS_GRACE_MS;
      motionBuffer.clear();
      const marked = adapter.markTelemetryDiscontinuity({ stressGraceMs: RESUME_STRESS_GRACE_MS });
      if (marked?.ok === false) log(`MISSION_INTERRUPTION_DISCONTINUITY_ERROR error=${marked.error || 'unknown'}`);
      // A drain started while the run was still interrupted may be running;
      // join it, then drain again with the effects released.
      effectRunner.drain().then(() => effectRunner.drain())
        .catch(error => log(`MISSION_INTERRUPTION_DRAIN_ERROR error=${error?.message || error}`));
    }
  });
  // A started run found at tracker start was interrupted by the tracker itself.
  // It resumes on its own if the simulator obviously kept flying.
  interruption.begin('tracker_restart', 'tracker-start', { requirePosition: true });

  const attachSimulator = (simulator = {}) => {
    simulatorEndedRunId = '';
    startReadiness?.reset();
    taxiAutoStart?.reset();
    prematureTaxi?.reset();
    getSimulatorPosition = typeof simulator.getLivePosition === 'function' ? simulator.getLivePosition : () => null;
    simulatorPayloadSyncBeforeStart = typeof simulator.syncPayloadBeforeStart === 'function'
      ? simulator.syncPayloadBeforeStart
      : null;
    simulatorPayloadSyncManifestState = typeof simulator.syncPayloadManifestState === 'function'
      ? simulator.syncPayloadManifestState
      : null;
    cancelSimulatorPayloadSync = typeof simulator.cancelPayloadSync === 'function'
      ? simulator.cancelPayloadSync
      : null;
    const bridge = createTrackerMissionSimulatorEffects({
      now: options.now,
      getCargoRevision: adapter.getCargoRevision, onCargoRevision: adapter.setCargoRevision,
      authorityManager,
      getLivePosition: simulator.getLivePosition,
      dispatchCommand: simulator.dispatchCommand,
      acknowledgeEffect: async request => {
        if (cargoRecoveries.some(recovery => recovery.ownsAck(request.effectId))) {
          log(`MISSION_CARGO_RECOVERY_ACK status=${request.status}`);
          return { ok: true };
        }
        // Vor der Bestätigung festhalten, wo die SAR-Fundstelle wirklich steht (auch nach einem Wiederaufbau).
        const targetCheck = request.simulatorAck?.targetCheck;
        if (targetCheck) {
          const resolved = adapter.applySystemEvent({ type: 'SAR_TARGET_SCENE_RESOLVED', eventId: `${request.effectId}:sar-scene`, payload: targetCheck });
          log(`SAR_TARGET_SCENE_RESOLVED status=${targetCheck.status} place=${targetCheck.placeId || '-'} reason=${targetCheck.reason || '-'} accepted=${resolved.ok ? 1 : 0}${resolved.ok ? '' : ` error=${resolved.error || resolved.status}`}`);
        }
        if (String(request.effectId || '').startsWith(sceneRecoveryPrefix)) {
          log(`MISSION_SCENE_RECOVERY_ACK effect=${request.effectId} status=${request.status}`);
          return { ok: true };
        }
        const beforeAck = authorityManager.getExecutionSnapshot?.();
        const acknowledgedEffect = beforeAck?.state?.effects?.find(effect => effect.effectId === request.effectId);
        const acknowledged = await effectRunner.acknowledge(request);
        if (acknowledged.ok) {
          const afterAck = authorityManager.getExecutionSnapshot?.();
          const completedEffect = afterAck?.state?.effects?.find(effect => effect.effectId === request.effectId);
          if (request.status === 'completed' && acknowledgedEffect?.type === 'scene.manual_pax'
              && acknowledgedEffect.payload?.bushPickup === true && completedEffect?.status === 'completed') {
            requestBushVoice('pickup_boarding', Date.now());
          }
          await settleEffects(`effect-ack:${request.status || 'unknown'}`, request.effectId);
        }
        return acknowledged;
      },
      onStage: async stage => {
        if (stage?.effectType === 'scene.compliance_visit'
            && stage?.stage === 'visitors_at_aircraft') {
          const waiting = adapter.applySystemEvent({
            type: 'COMPLIANCE_INSPECTORS_WAITING',
            eventId: `${stage.effectId}:visitors-at-aircraft`,
            missionId: stage.missionId,
            runId: stage.runId,
            payload: {
              sceneFallback: ['fallback', 'error'].includes(String(stage.simulatorAck?.status || '').toLowerCase())
            }
          });
          if (!waiting.ok) {
            if (waiting.status === 'noop') return true;
            log(`MISSION_COMPLIANCE_STAGE_ERROR effect=${stage.effectId || ''} error=${waiting.error || waiting.status || 'unknown'}`);
            return false;
          }
          await effectRunner.drain();
          logCheckpoint('compliance-stage:visitors-at-aircraft');
          return true;
        }
        if (stage?.effectType !== 'scene.deboarding'
            || stage?.coordinateFarewell !== true
            || stage?.stage !== 'cue') return false;
        const started = adapter.applySystemEvent({
          type: 'FAREWELL_STARTED',
          eventId: `${stage.effectId}:farewell-cue`,
          missionId: stage.missionId,
          runId: stage.runId
        });
        if (!started.ok) {
          if (started.status === 'noop') return true;
          log(`MISSION_FAREWELL_STAGE_ERROR effect=${stage.effectId || ''} error=${started.error || started.status || 'unknown'}`);
          return false;
        }
        await effectRunner.drain();
        logCheckpoint('deboarding-stage:farewell-cue');
        return true;
      },
      log
    });
    simulatorEffects = bridge;
    simulatorDispatchCommand = typeof simulator.dispatchCommand === 'function' ? simulator.dispatchCommand : null;
    simulatorSetAircraftPosition = typeof simulator.setAircraftPosition === 'function' ? simulator.setAircraftPosition : null;
    reconcileCargoCheckpoint();
    cleanupExecutionRun = typeof simulator.cleanupMission === 'function' ? simulator.cleanupMission : null;
    interruption?.attached();
    // An interrupted run rebuilds its fire scene with the other scenes after the decision.
    if (!interruption?.record()) requestFireSceneRecovery();
    recoveryDrain = effectRunner.drain().then(async (result) => {
      if (!result.ok && !['mission_execution_authority_web', 'no_active_run'].includes(result.error)) {
        log(`MISSION_EFFECT_RECOVERY status=${result.status || 'error'} error=${result.error || ''}`);
      }
      const closed = await maybeAutoCloseConfirmedUnload('effect-recovery');
      finalizeIfClosed('effect-recovery');
      return closed;
    }).catch(error => log(`MISSION_EFFECT_RECOVERY_ERROR error=${error?.message || error}`));
    return bridge;
  };

  // Ausgeladen am Ziel (oder schon beim Abschied): Sim-Ende schliesst die Mission wie „Mission beenden“.
  // Noch nicht ausgeladen oder Kontrolle offen: Unterbrechung wie bisher.
  const SIM_END_CLOSE_INTENTS = Object.freeze(['sign_manifest', 'confirm_unload', 'request_close']);
  const simulatorEndCloseReady = snapshot => {
    const state = snapshot?.state;
    if (snapshot?.executionAuthority !== 'tracker' || !snapshot.runId || !state || state.flags?.closed) return false;
    if (state.phase === 'closing') return true;
    const compliance = state.workflows?.complianceInspection || {};
    return ['end_unloading', 'end_ready'].includes(state.phase)
      && Number(state.cargo?.summary?.destinationRemaining || 0) === 0
      && !(compliance.selected === true && compliance.released !== true);
  };
  const closeAfterSimulatorEnd = async runId => {
    for (const intent of SIM_END_CLOSE_INTENTS) {
      const snapshot = authorityManager.getExecutionSnapshot?.();
      if (snapshot?.runId !== runId || simulatorEndedRunId !== runId || !['end_unloading', 'end_ready'].includes(snapshot.state.phase)) break;
      if (!snapshot.view?.allowedActions?.includes(intent)) continue;
      const result = await runIntent({ commandId: `${runId}:sim-end:${intent}`, intent, missionId: snapshot.missionId,
        runId, expectedRevision: snapshot.authorityRevision, reason: 'simulator-ended' }, { simulatorEnded: true });
      log(`MISSION_SIM_END_CLOSE intent=${intent} status=${result?.ok ? (result.status || 'ok') : 'error'}${result?.ok ? '' : ` error=${result?.error || 'unknown'}`}`);
      if (!result?.ok) break;
    }
    const after = authorityManager.getExecutionSnapshot?.();
    if (after?.runId !== runId || simulatorEndedRunId !== runId) return;
    if (!['closing', 'closed'].includes(after.state.phase)) {
      // Abschluss nicht moeglich: wie bisher auf die Entscheidung des Piloten warten.
      simulatorEndedRunId = '';
      log(`MISSION_SIM_END_CLOSE status=fallback phase=${after.state.phase}`);
      interruption.begin('simulator_disconnected', 'simulator-detached');
      return;
    }
    await settleEffects('sim-end-close', `${runId}:sim-end`);
  };

  const detachSimulator = (bridge = null) => {
    motionBuffer.clear();
    poiPaused = false;
    if (bridge && simulatorEffects !== bridge) return false;
    let endedRun = authorityManager.getExecutionSnapshot?.();
    if (simulatorEndCloseReady(endedRun) && endedRun.state.phase !== 'closing'
        && !endedRun.state.flags.groundStill && !interruption.record()
        && adapter.restoreParkedAtSimulatorEnd(endedRun)) {
      log(`MISSION_SIM_END_CLOSE status=restored_stop run=${endedRun.runId}`);
      endedRun = authorityManager.getExecutionSnapshot();
    }
    const closeAfterEnd = simulatorEndCloseReady(endedRun)
      && (endedRun.state.phase === 'closing' || endedRun.state.flags.groundStill === true);
    if (closeAfterEnd) {
      simulatorEndedRunId = endedRun.runId;
      log(`MISSION_SIM_END_CLOSE status=start run=${endedRun.runId} phase=${endedRun.state.phase}`);
    } else interruption.begin('simulator_disconnected', 'simulator-detached');
    reportPoiCheckpoint(trainingDriver.disconnect(), 'training-disconnect');
    const disconnected = poiDriver.disconnect();
    reportPoiCheckpoint(disconnected, 'disconnect');
    const recorderFlush = adapter.flushRuntimeContext(true);
    if (!recorderFlush.ok) log(`MISSION_POI_RECORDER_FLUSH_ERROR error=${recorderFlush.error}`);
    getSimulatorPosition = () => null;
    simulatorEffects?.cancelPending?.({ preserveManual: true });
    simulatorEffects = null;
    simulatorDispatchCommand = null;
    boardingMarkersRunId = '';
    aircraftStationary = false;
    simulatorSetAircraftPosition = null;
    startReadiness?.reset();
    taxiAutoStart?.reset();
    prematureTaxi?.reset();
    simulatorPayloadSyncBeforeStart = null;
    simulatorPayloadSyncManifestState = null;
    if (cancelSimulatorPayloadSync) {
      Promise.resolve(cancelSimulatorPayloadSync('simulator-detached')).catch(error => {
        log(`MISSION_PAYLOAD_CANCEL_ERROR error=${error?.code || error?.message || error}`);
      });
    }
    cancelSimulatorPayloadSync = null;
    effectRunner.releasePending();
    cleanupExecutionRun = null;
    if (closeAfterEnd) closeAfterSimulatorEnd(endedRun.runId).catch(error => {
      log(`MISSION_SIM_END_CLOSE status=error error=${error?.message || error}`);
    });
    return true;
  };

  const reportPoiCheckpoint = (result, reason) => {
    if (!result.ok) log(`MISSION_POI_CHECKPOINT_ERROR reason=${reason} error=${result.error || result.status || 'unknown'}`);
    else if (result.acceptedEvent) {
      logCheckpoint(`poi:${reason}`);
    }
    if (result.ok && result.status !== 'ignored' && (result.acceptedEvent || reason === 'telemetry')
        && typeof options.playBoardingVoice === 'function') effectRunner.drain()
      .catch(error => log(`MISSION_POI_VOICE_ERROR error=${error?.message || error}`));
    return result;
  };
  const logTrainingGateDiagnostic = (sample, result) => {
    if (!result?.ok || !result.acceptedEvent) return;
    const snapshot = authorityManager.getExecutionSnapshot?.();
    if (!snapshot || snapshot.executionAuthority !== 'tracker' || snapshot.state?.flags?.active !== true) return;
    const aptRecipe = authorityManager.getExecutionTrainingRecipe?.();
    const poiRecipe = authorityManager.getExecutionPoiRecipe?.();
    const recipe = snapshot.recipe === 'apt' ? aptRecipe : snapshot.recipe === 'poi' ? poiRecipe : null;
    const taskDomain = String(recipe?.taskDomain || '').trim();
    if (!recipe?.trainingRecipe || !/^(training|club_training_basic|club_training_advanced)$/.test(taskDomain)) return;

    const aptTask = snapshot.state.trainingTask || null;
    const poiState = snapshot.state.poiTask?.trainingState || null;
    const task = aptTask || poiState;
    const procedure = task?.state?.checkpoint?.procedureState?.activeState
      || task?.checkpoint?.procedureState?.activeState || null;
    const progress = task?.state?.progress || poiState?.progress || null;
    const active = progress?.activeExercise?.status === 'active' || !!procedure?.active;
    const readyPrompted = progress?.readyPrompted === true || procedure?.readyPrompted === true;
    const startAvailable = progress?.startAvailable === true || procedure?.startAvailable === true;
    const ready = progress?.ready === true || procedure?.ready === true;
    const requiredComplete = progress?.requiredComplete === true || procedure?.requiredComplete === true;
    const suspended = aptTask?.suspended === true || task?.coaching?.suspended === true
      || snapshot.state.poiTask?.suspendedAt != null;
    const voice = recipe.voiceContext || {};
    const departure = voice.departure || recipe.home || null;
    const lat = sample?.lat, lon = sample?.lon;
    const departureLat = departure?.lat;
    const departureLon = departure?.lon ?? departure?.lng;
    const departureDistanceNm = Number.isFinite(lat) && Number.isFinite(lon)
      && typeof departureLat === 'number' && Number.isFinite(departureLat)
      && typeof departureLon === 'number' && Number.isFinite(departureLon)
      ? poiTaskCore.distanceNm(lat, lon, departureLat, departureLon) : null;
    const minDepartureDistanceNm = Number(recipe.trainingRecipe.minDepartureDistanceNm ?? 5);
    const exercises = Array.isArray(recipe.trainingRecipe.exercises) ? recipe.trainingRecipe.exercises : [];
    const currentExercise = exercises[Number(progress?.activeIndex || procedure?.activeIndex || 0)] || null;
    const requiredAglFt = Math.max(trainingCoaching.minimum(recipe, currentExercise, !active),
      !ready && !requiredComplete ? trainingCoaching.readyMinimum(recipe) : 0);
    const aglFt = typeof sample?.aglFt === 'number' && Number.isFinite(sample.aglFt) ? sample.aglFt : null;
    const missingTelemetry = ['lat', 'lon', 'altFt', 'hdg', 'bankDeg', 'vsFpm', 'aglFt']
      .filter(key => typeof sample?.[key] !== 'number' || !Number.isFinite(sample[key]));
    const distanceGate = progress?.departureGatePassed === true || minDepartureDistanceNm <= 0
      ? true : departureDistanceNm === null ? null : departureDistanceNm >= minDepartureDistanceNm;
    const altitudeGate = aglFt === null ? null : aglFt >= requiredAglFt;
    const gateRows = (task?.state?.guidance || task?.guidance)?.rows;
    const guidance = Array.isArray(gateRows)
      ? gateRows.filter(row => ['distance', 'altitude', 'heading', 'ready'].includes(row?.id))
        .map(row => ({ id: String(row.id), label: String(row.label || '').slice(0, 120),
          status: String(row.status || 'pending'), detail: String(row.detail || '').slice(0, 160) }))
      : [];
    const blocked = !requiredComplete && !active && !ready && !startAvailable;
    const gateState = {
      domain: taskDomain,
      distanceGate,
      altitudeGate,
      telemetryComplete: missingTelemetry.length === 0,
      suspended,
      readyPrompted,
      startAvailable,
      ready,
      active,
      requiredComplete
    };
    const signature = JSON.stringify(gateState);
    const at = Number(sample?.observedAt) || Date.now();
    const sameRun = trainingGateDiagnostic.runId === snapshot.runId;
    const stateChanged = !sameRun || signature !== trainingGateDiagnostic.signature;
    const periodicBlocked = sameRun && blocked && at - trainingGateDiagnostic.loggedAt >= 30000;
    if (!stateChanged && !periodicBlocked) return;
    const round = (value, digits = 1) => Number.isFinite(value) ? Number(value.toFixed(digits)) : null;
    log(`MISSION_TRAINING_GATE_DIAGNOSTIC data=${JSON.stringify({
      missionId: snapshot.missionId,
      runId: snapshot.runId,
      domain: taskDomain,
      distanceNm: round(departureDistanceNm),
      minDistanceNm: round(minDepartureDistanceNm),
      distanceGate,
      aglFt: round(aglFt, 0),
      requiredAglFt: round(requiredAglFt, 0),
      altitudeGate,
      missingTelemetry,
      observationReason: result.reason || null,
      simPaused: sample?.simPaused === true,
      inMenuOrMap: sample?.inMenuOrMap === true,
      onGround: typeof sample?.onGround === 'boolean' ? sample.onGround : null,
      slewActive: sample?.slewActive === true || sample?.slewMode === true || sample?.isSlewActive === true,
      gsKts: round(sample?.gsKts),
      pauseFlags: Number.isFinite(sample?.pauseFlags) ? sample.pauseFlags : null,
      suspended,
      readyPrompted,
      startAvailable,
      ready,
      active,
      requiredComplete,
      guidance
    })}`);
    trainingGateDiagnostic = { runId: snapshot.runId, signature, loggedAt: at };
  };
  const flushPoiCheckpoint = reason => {
    const training=reportPoiCheckpoint(trainingDriver.flush(), reason);
    if (!training.ok) return training;
    const poi = reportPoiCheckpoint(poiDriver.flush(), reason);
    // APT has no POI checkpoint. Keep its own training revision without
    // absorbing authority changes caused by notification callbacks.
    return !poi.ok || poi.activeRun ? poi : training;
  };

  // Taxiing out of the boarded state starts the mission after the countdown.
  const observeTaxiAutoStart = (sample, readiness) => {
    if (!taxiAutoStart || !readiness) return;
    const snapshot = authorityManager.getExecutionSnapshot?.() || null;
    const tracker = snapshot && snapshot.executionAuthority === 'tracker' && !interruption.record() && Boolean(simulatorEffects);
    const before = taxiAutoStart.snapshot()?.status || 'idle';
    const { due } = taxiAutoStart.observe(sample, readiness, {
      runId: tracker ? snapshot.runId : null,
      phase: tracker ? snapshot.state?.phase : null,
      startAllowed: tracker && Array.isArray(snapshot.view?.allowedActions) && snapshot.view.allowedActions.includes('start_mission')
    });
    const after = taxiAutoStart.snapshot()?.status || 'idle';
    if (before !== after && after !== 'starting') log(`MISSION_TAXI_AUTOSTART status=${after} run=${snapshot?.runId || ''} gsKts=${Number.isFinite(Number(sample?.gsKts)) ? Number(sample.gsKts).toFixed(1) : 'n/a'}`);
    if (!due) return;
    const commandId = `taxi-autostart:${snapshot.runId}:${Math.round(Number(sample.observedAt) || clockNow())}`;
    log(`MISSION_TAXI_AUTOSTART status=starting run=${snapshot.runId} command=${commandId}`);
    // No expectedRevision: telemetry may advance the revision meanwhile; run
    // identity and the boarded allowedActions are checked at execution time.
    runIntent({ intent: 'start_mission', commandId, missionId: snapshot.missionId, runId: snapshot.runId, deferEffects: true,
      controllerSession: { clientId: 'tracker-taxi-autostart', role: 'tracker' } }, { taxiAutoStart: true })
      .then(result => {
        taxiAutoStart.settle(result?.ok === true, snapshot.runId);
        log(`MISSION_TAXI_AUTOSTART status=${result?.ok === true ? 'started' : 'failed'} run=${snapshot.runId} error=${result?.ok === true ? '' : (result?.error || result?.status || 'unknown')}`);
        try { onAuthorityChanged('taxi-autostart', authorityManager.getExecutionSnapshot?.()); }
        catch (error) { log(`MISSION_EXECUTION_NOTIFY_ERROR reason=taxi-autostart error=${error.message}`); }
      })
      .catch(error => {
        taxiAutoStart.settle(false, snapshot.runId);
        log(`MISSION_TAXI_AUTOSTART status=failed run=${snapshot.runId} error=${error?.code || error?.message || error}`);
      });
  };
  // Rolling away in prepare/boarding: passenger or dispatcher calls the pilot back.
  const observePrematureTaxi = (sample, readiness) => {
    if (!prematureTaxi || !readiness) return;
    const snapshot = authorityManager.getExecutionSnapshot?.() || null;
    const tracker = snapshot && snapshot.executionAuthority === 'tracker' && !interruption.record() && Boolean(simulatorEffects);
    const done = tracker ? snapshot.state.effects.filter(effect => effect.type === 'voice.flight' && effect.payload?.kind === 'premature_taxi')
      .map(effect => effect.payload.stage) : [];
    const before = prematureTaxi.snapshot()?.status || 'idle';
    const flags = snapshot?.state?.flags || {};
    // Load confirmed and passenger aboard: only the greeting is still running, the start
    // follows by itself (taxi auto-start). Prepare before the scene exists: it spawns
    // where the aircraft stops, so nobody is waiting yet.
    const suppressed = !tracker ? false
      : snapshot.state.phase === 'boarding' ? flags.loadConfirmed === true && flags.boardingSceneConfirmed === true
      : snapshot.state.phase === 'prepare' ? !snapshot.state.effects.some(effect => effect.type === 'scene.prepare' && effect.status === 'completed')
      : false;
    prematureTaxi.observe(sample, readiness, { runId: tracker ? snapshot.runId : null, phase: tracker ? snapshot.state.phase : null, done, suppressed });
    const after = prematureTaxi.snapshot()?.status || 'idle';
    if (before !== after) log(`MISSION_PREMATURE_TAXI status=${after} run=${snapshot?.runId || ''} phase=${snapshot?.state?.phase || ''} gsKts=${Number.isFinite(Number(sample?.gsKts)) ? Number(sample.gsKts).toFixed(1) : 'n/a'} onGround=${sample?.onGround === false ? 0 : 1}`);
    const due = prematureTaxi.due();
    if (!due || !tracker) return;
    const settings = options.getAudioSettings?.();
    const context = executionEffectPlan()?.effects?.['voice.approach']?.context || null;
    let role = prematureTaxiCore.speakerRole(snapshot.state.manifest, context);
    if (settings && role === 'passenger' && settings.paxEnabled !== true) role = 'dispatcher';
    if (settings && settings.enabled !== true) return;
    const payload = prematureTaxiCore.effectPayload({ stage: due.stage, phase: due.phase, role, context });
    if (!payload) { prematureTaxi.settle(due.stage, false); return; }
    const triggerAt = Number(sample?.observedAt) || clockNow();
    const accepted = adapter.applySystemEvent({ missionId: snapshot.missionId, runId: snapshot.runId, type: 'APT_FLIGHT_VOICE_REQUESTED',
      eventId: `premature-taxi:${snapshot.runId}:${due.stage}`, payload: { ...payload, triggerAt } });
    // A rejected event (e.g. duplicate or phase just changed) is not retried every second.
    prematureTaxi.settle(due.stage, true);
    log(`MISSION_PREMATURE_TAXI_VOICE data=${JSON.stringify({ missionId: snapshot.missionId, stage: due.stage, phase: payload.phase,
      speaker: payload.speakerRole, accepted: accepted?.ok === true, error: accepted?.ok === true ? undefined : accepted?.error })}`);
    if (accepted?.ok === true) {
      effectRunner.drain().catch(error => log(`MISSION_PREMATURE_TAXI_ERROR error=${error?.message || error}`));
      try { onAuthorityChanged('premature-taxi', authorityManager.getExecutionSnapshot?.()); }
      catch (error) { log(`MISSION_EXECUTION_NOTIFY_ERROR reason=premature-taxi error=${error.message}`); }
    }
  };
  const readinessState = () => {
    if (!startReadiness) return null;
    const readiness = startReadiness.snapshot();
    const taxi = taxiAutoStart?.snapshot();
    const away = prematureTaxi?.snapshot();
    return taxi || away ? { ...readiness, ...(taxi ? { taxiAutoStart: taxi } : {}), ...(away ? { prematureTaxi: away } : {}) } : readiness;
  };
  const observeStartReadiness = sample => {
    observeStationary(sample);
    const wasReady = startReadiness?.snapshot().ready;
    const readiness = startReadiness?.observe(sample);
    if (readiness?.ready && !wasReady) effectRunner.drain().catch(error => log(`MISSION_PREFLIGHT_RESUME_ERROR error=${error.message}`));
    if (readiness?.worldReady) interruption.maybeRebuild('cockpit-ready').catch(error => log(`MISSION_INTERRUPTION_REBUILD_ERROR error=${error?.message || error}`));
    observeTaxiAutoStart(sample, readiness);
    observePrematureTaxi(sample, readiness);
    return readinessState();
  };
  return Object.freeze({
    enabled: true,
    executionAuthority: 'tracker',
    observeStartReadiness,
    executeIntent,
    attachSimulator,
    detachSimulator,
    flush: () => {
      const task = flushPoiCheckpoint('flush');
      const recorder = adapter.flushRuntimeContext();
      return !task.ok ? task : !recorder.ok ? recorder : task;
    },
    paxTaskApply: info => adapter.paxTaskApply(info),
    observeMotionTelemetry: sample => {
      motionInputConnected = true;
      if (interruption.record() || clockNow() < motionGraceUntil) return;
      motionBuffer.observe(sample, authorityManager.getActiveRun()?.runId);
    },
    observeTelemetry: sample => {
      // Pax-Notizen nach dem Missionsende loeschen (vor allen Abbruechen ohne aktiven Lauf).
      try { adapter.clearPaxNotesAfterMission?.(); } catch (_) {}
      if (options.independentStartReadiness !== true) observeStartReadiness(sample);
      else observeStationary(sample);
      // A simulator interruption pauses all mission logic, scoring and voice.
      if (authorityManager.getActiveRun()?.executionAuthority === 'tracker' && interruption.observe(sample)) {
        if (!interruption.blocksRebuild()) reconcileCargoCheckpoint();
        return { ok: true, status: 'ignored', reason: 'mission_interrupted', sideEffect: false };
      }
      // Simulator readiness must be observable before replacing an old Web run.
      // That does not grant its legacy execution any telemetry-driven authority.
      if (startReadiness && authorityManager.getActiveRun()?.executionAuthority !== 'tracker') {
        return { ok: true, status: 'ignored', reason: 'awaiting_tracker_authority', sideEffect: false };
      }
      reconcileCargoCheckpoint();
      // The normal runtime rejects paused/menu samples. Preserve the optional
      // weather/clock baseline here so a change in that menu is observable later.
      if (sample && (sample.simPaused === true || sample.paused === true || sample.isPaused === true
          || sample.inMenuOrMap === true || sample.simRunning === 0 || sample.slewActive === true
          || sample.slewMode === true || sample.isSlewActive === true)) {
        const previous = adapter.getFlightVoiceState();
        if (previous?.weatherChange) {
          const flags = authorityManager.getExecutionSnapshot()?.state?.flags || {};
          const suspended = weatherPresetCore.observe(previous.weatherChange, sample, {
            now: Number(sample.observedAt) || Date.now(), active: flags.active === true,
            onboard: flags.boardingConfirmed === true, ending: flags.closingPending || flags.farewellStarted,
            busy: true
          }).state;
          if (JSON.stringify(suspended) !== JSON.stringify(previous.weatherChange)) {
            adapter.setFlightVoiceState({ ...previous, weatherChange: suspended }, true);
          }
        }
      }
      if (sample && (sample.simPaused === true || sample.paused === true || sample.isPaused === true || sample.inMenuOrMap === true || sample.simRunning === 0)) {
        landingPausedAt = Number(sample.observedAt) || null;
        const previous = adapter.getFlightVoiceState();
        const suspended = { ...previous };
        let changed = false;
        if (previous?.privateReturnDeparture && !previous.privateReturnDeparture.done && previous.privateReturnDeparture.airborneSince != null) {
          suspended.privateReturnDeparture = { ...previous.privateReturnDeparture, airborneSince: null };
          changed = true;
        }
        if (previous?.bushNarrative?.sampleAt != null) {
          suspended.bushNarrative = { ...previous.bushNarrative, sampleAt: null };
          changed = true;
        }
        if (changed) adapter.setFlightVoiceState(suspended, true);
      }
      const training=reportPoiCheckpoint(trainingDriver.observeTelemetry(sample),'telemetry');
      logTrainingGateDiagnostic(sample, training);
      if(!training.ok)return training;
      const isPoi = authorityManager.getActiveRun()?.executionRecipe === 'poi';
      if (!sample?.simPaused && !sample?.inMenuOrMap) poiPaused = false;
      if (isPoi && (sample?.simPaused === true || sample?.inMenuOrMap === true)) {
        const task = reportPoiCheckpoint(poiDriver.observeTelemetry(sample), 'suspend');
        logTrainingGateDiagnostic(sample, task);
        if (!task.ok) return task;
        const recorder = poiPaused ? { ok: true } : adapter.flushRuntimeContext(true);
        poiPaused = recorder?.ok === true;
        if (!recorder?.ok) return recorder;
        return { ...task, status: 'ignored', reason: 'simulation_not_running' };
      }
      if (authorityManager.getExecutionSnapshot()?.state?.phase === 'closed') {
        // A transient recorder/authority write failure must not require a new
        // user action. Retry the durable close, never its already-ACKed effects.
        const at = Date.now();
        if (at - lastFinalizationRetryAt >= 5000) {
          lastFinalizationRetryAt = at;
          if (authorityManager.getExecutionSnapshot()?.state?.effects?.some(effect => effect.status === 'requested')) {
            settleEffects('poi-close-retry', 'poi-close-retry')
              .catch(error => log(`MISSION_EXECUTION_FINALIZE_ERROR error=${error?.message || error}`));
          }
          const finalized = finalizeIfClosed('poi-close-retry');
          if (finalized?.ok) return finalized;
        }
        return { ok: true, status: 'pending', reason: 'poi_close_checkpoint_pending' };
      }
      if (isPoi && !poiRuntime.hasLifecycle(authorityManager.getExecutionPoiRecipe?.())) {
        // A POI target is an airborne work area. Never run APT destination,
        // approach, landing or auto-close decisions against that target.
        const task = reportPoiCheckpoint(poiDriver.observeTelemetry(sample), 'telemetry');
        logTrainingGateDiagnostic(sample, task);
        return task;
      }
      const result = adapter.observeTelemetry(sample);
      if (adapter.takePaxTrafficSighting?.()) effectRunner.drain().catch(error => log(`MISSION_PAX_TRAFFIC_ERROR error=${error?.message || error}`));
      const bushEffects = authorityManager.getExecutionSnapshot?.();
      if (result?.acceptedEvent?.type === 'GROUND_STILL'
          && bushEffects?.state.effects.some(effect => effect.type === 'scene.compliance_visit' && effect.status === 'requested')) {
        // Arrival can create this effect without a following cargo/voice intent.
        effectRunner.drain().catch(error => log(`MISSION_COMPLIANCE_SCENE_ERROR error=${error?.message || error}`));
      }
      if (bushEffects?.state.bushTask?.kind === 'pickup_return' && bushEffects.state.effects.some(effect => effect.type === 'scene.arrival' && effect.status === 'requested')) {
        effectRunner.drain().catch(error => log(`MISSION_BUSH_SCENE_ERROR error=${error?.message || error}`));
      }
      if (result?.ok && result.status !== 'ignored' && sample?.simPaused !== true && sample?.paused !== true
          && sample?.isPaused !== true && sample?.inMenuOrMap !== true && sample?.simRunning !== 0) {
        const snapshot = authorityManager.getExecutionSnapshot?.();
        if (snapshot?.state?.bushTask?.kind === 'pickup_return') {
          const context = executionEffectPlan()?.bushPickup?.voiceContext;
          const cargo = context?.pickupKind === 'cargo';
          if (!cargo && !snapshot.state.effects.some(effect => effect.type === 'voice.bush' && effect.payload?.stage === 'pickup_boarding')
              && snapshot.state.effects.some(effect => effect.type === 'scene.manual_pax' && effect.status === 'completed'
                && effect.payload?.bushPickup === true)) {
            requestBushVoice('pickup_boarding', Number(sample?.observedAt) || Date.now(), sample);
          }
          if (cargo && snapshot.state.progress?.returnLeg === true
              && !snapshot.state.effects.some(effect => effect.type === 'voice.bush' && effect.payload?.stage === 'cargo_pickup_boarding')) {
            requestBushVoice('cargo_pickup_boarding', Number(sample?.observedAt) || Date.now());
          }
          const boardingStage = cargo ? 'cargo_pickup_boarding' : 'pickup_boarding';
          const departureStage = cargo ? 'cargo_pickup_departure' : 'pickup_departure';
          const alreadyDeparted = snapshot.state.effects.some(effect => effect.type === 'voice.bush' && effect.payload?.stage === departureStage);
          const boardingEffect = snapshot.state.effects.find(effect => effect.type === 'voice.bush'
            && effect.payload?.stage === boardingStage && effect.status === 'completed');
          if (!alreadyDeparted && boardingEffect) {
            bushDeparturePending = { kind: cargo ? 'cargo' : 'passenger', armedAt: Number(boardingEffect.payload?.triggerAt) || Date.now() };
            const departure = bushPickupVoice.evaluateDeparture(bushDeparturePending, sample || {}, Number(sample?.observedAt) || Date.now(), cargo ? 'cargo' : 'passenger');
            bushDeparturePending = departure.pending;
            if (departure.triggered) requestBushVoice(departureStage, Number(sample?.observedAt) || Date.now(), sample);
          }
        } else bushDeparturePending = null;
      }
      // Mapping must see missing samples to sever its geometric segment. The
      // common recorder rejects these, but bridging across them could fabricate
      // Survey coverage. Training must likewise suspend on missing position/height.
      // Stale samples remain no-ops inside the task driver.
      const taskDiscontinuity = result?.reason === 'poi_telemetry_invalid_or_stale'
        && (['mapping_survey', 'infra_chain_recon'].includes(authorityManager.getExecutionPoiRecipe?.()?.taskDomain)
          || poiRuntime.isTrainingRecipe(authorityManager.getExecutionPoiRecipe?.()));
      if (isPoi && result?.ok && (result.status !== 'ignored' || taskDiscontinuity)) {
        const taskResult = reportPoiCheckpoint(poiDriver.observeTelemetry(sample), 'telemetry');
        logTrainingGateDiagnostic(sample, taskResult);
        if (!taskResult.ok) return taskResult;
      }
      let observationSnapshot;
      const snapshotForObservation = () => observationSnapshot ??= authorityManager.getExecutionSnapshot?.();
      let approachContext;
      const approachContextForObservation = () => approachContext ??= executionEffectPlan()?.effects?.['voice.approach']?.context;
      if (result?.ok && result.status !== 'ignored') {
        const snapshot = snapshotForObservation();
        const context = approachContextForObservation();
        if (snapshot?.state.flags.started && context?.supported && context.mode === 'passenger') {
          const previous = { ...adapter.getFlightVoiceState() };
          previous.lastAt = Math.max(Number(previous.lastAt) || 0, 0);
          previous.offDestLastAt = Math.max(Number(previous.offDestLastAt) || 0, 0);
          let comfortCount = 0;
          let comfortPending = false;
          let approachRequested = false;
          for (const effect of snapshot.state.effects) {
            if (effect.type === 'voice.approach') approachRequested = true;
            if (effect.type !== 'voice.flight') continue;
            const payload = effect.payload;
            if (payload.kind === 'comfort') {
              comfortCount += 1;
              comfortPending ||= effect.status === 'requested';
              previous.lastAt = Math.max(Number(previous.lastAt) || 0, Number(payload.triggerAt) || 0);
            } else if (payload.kind === 'off_destination') {
              if ((Number(payload.triggerAt) || 0) >= (Number(previous.offDestLastAt) || 0)
                  && Number.isFinite(Number(payload.lat)) && Number.isFinite(Number(payload.lon))) {
                previous.offDestLastPos = { lat: Number(payload.lat), lon: Number(payload.lon) };
              }
              previous.offDestLastAt = Math.max(Number(previous.offDestLastAt) || 0, Number(payload.triggerAt) || 0);
            } else if (payload.kind === 'landing_roll') { if (payload.landing?.form !== 'comment') previous.landingRollTriggered = true; }
            else if (payload.kind === 'wrong_start') previous.wrongStartContinueDone = true;
            else if (payload.kind === 'private_return_departure') previous.privateReturnDeparture = { ...previous.privateReturnDeparture, done: true };
          }
          previous.count = Math.max(Number(previous.count) || 0, comfortCount);
          const departure = context.departure;
          const departureDistanceNm = departure ? locationCore.haversineNm(Number(sample.lat), Number(sample.lon), Number(departure.lat), Number(departure.lng ?? departure.lon)) : null;
          const triggerAt = Number(sample.observedAt) || Date.now();
          const weatherChange = weatherPresetCore.observe(previous.weatherChange, sample, {
            now: triggerAt, active: snapshot.state.flags.active, onboard: snapshot.state.flags.boardingConfirmed,
            ending: snapshot.state.flags.closingPending || snapshot.state.flags.farewellStarted,
            busy: voiceOperations.size > 0 || (options.getAudioSettings ? !(options.getAudioSettings()?.enabled === true && options.getAudioSettings()?.paxEnabled === true) : context.audioEnabled === false) || comfortPending || snapshot.state.effects.some(effect => effect.type.startsWith('voice.') && effect.status === 'requested')
          });
          const destinationNms = [result.destination?.dArrivalNm, result.destination?.dMissionNm].filter(nm => nm != null && Number.isFinite(Number(nm)));
          const nearDestination = result.destination?.atDestination === true || destinationNms.some(nm => Number(nm) <= 1.2);
          const touchdownAtDestination = result.acceptedEvent?.type !== 'TOUCHDOWN' || isPoi || authorityManager.getExecutionTrainingRecipe?.() ? null
            : result.destination?.atDestination === true
              || (Number.isFinite(Number(result.destination?.dArrivalNm)) && Number(result.destination.dArrivalNm) <= 1.2)
              || (Number.isFinite(Number(result.destination?.dMissionNm)) && Number(result.destination.dMissionNm) <= 1.2);
          const detected = observeFlightVoice(context, previous, {
            now: triggerAt, missionId: snapshot.missionId, active: snapshot.state.flags.active,
            audioEnabled: options.getAudioSettings ? (options.getAudioSettings()?.enabled === true && options.getAudioSettings()?.paxEnabled === true) : context.audioEnabled !== false,
            ending: snapshot.state.flags.closingPending || snapshot.state.flags.farewellStarted || snapshot.state.flags.farewellCompleted || snapshot.state.flags.unloadConfirmed,
            greetingDone: snapshot.state.flags.boardingConfirmed,
            approachDone: isPoi ? snapshot.state.progress.atTargetDone === true : !!snapshot.state.voice.approach || approachRequested
              || (!isPoi && result.destination?.dMissionNm != null && Number(result.destination.dMissionNm) <= 4)
              || (!isPoi && result.destination?.dMissionNm != null && Number(result.destination.dMissionNm) <= 4.5 && adapter.hasNewLandingApproachCandidate()),
            wrongStartActive: snapshot.state.voice.boarding?.wrongStartActive,
            motionProtectionEnabled: context.motionProtectionEnabled,
            comfortPending,
            ...(motionInputConnected ? { motionSamples: motionBuffer.read(triggerAt, snapshot.runId) } : {}),
            touchdown: result.acceptedEvent?.type === 'TOUCHDOWN',
            // APT arrival: did this touchdown happen at the destination? Touch-and-go elsewhere
            // gets the off-destination remark instead of the landing-roll call (field test 09.11.2026).
            // POI and training missions keep the previous behaviour (null).
            touchdownAtDestination,
            // Je Landung nur eine Ansage: Nach Kommentar oder Ankunftsansage folgt dieser Hinweis nicht mehr.
            offDestinationLanding: previous.landing?.said !== true && sample.onGround === true && Number(sample.gsKts) <= 3
              && snapshot.state.flags.groundStill && result.destination?.atDestination !== true
              && (!isPoi || snapshot.state.poiLifecycle?.canEndHere !== true)
              && adapter.hasRecordedAirbornePhase(),
            destinationDistanceNm: result.destination?.dArrivalNm ?? result.destination?.dMissionNm,
            departureDistanceNm, lat: sample.lat, lon: sample.lon, flightData: sample
          });
          // Independent observation is diagnostic only: never enqueue its reaction.
          const diagnosticWeather = weatherPresetCore.observe(previous.environmentObserver, sample, {now:triggerAt,active:true,onboard:true});
          detected.state.environmentObserver = diagnosticWeather.state;
          const pendingEnvironment = diagnosticWeather.state?.time?.pending || diagnosticWeather.state?.pending;
          const diagnosticEvent = diagnosticWeather.reaction;
          const previousEnvironmentPending = previous.environmentObserver?.time?.pending || previous.environmentObserver?.pending;
          const environmentValues = describeWeather(diagnosticWeather.state?.pending?.before || previous.environmentObserver?.pending?.before, sample);
          const environmentFinished = !pendingEnvironment && !diagnosticEvent && previousEnvironmentPending;

          const environmentDecision = weatherChange.reaction ? 'requested' : !snapshot.state.flags.active ? 'mission_inactive'
            : !snapshot.state.flags.boardingConfirmed ? 'pax_not_onboard' : snapshot.state.flags.closingPending || snapshot.state.flags.farewellStarted ? 'mission_ending'
            : options.getAudioSettings && !(options.getAudioSettings()?.enabled === true && options.getAudioSettings()?.paxEnabled === true) ? 'voice_disabled'
            : voiceOperations.size > 0 || comfortPending || snapshot.state.effects.some(effect => effect.type.startsWith('voice.') && effect.status === 'requested') ? 'voice_busy'
            : previous.weatherChange?.lastReactionAt && triggerAt-previous.weatherChange.lastReactionAt<weatherPresetCore.COOLDOWN_MS ? 'cooldown'
            : environmentFinished ? (triggerAt-previousEnvironmentPending.startedAt>40000?'window_expired':'reset_without_reaction')
            : diagnosticWeather.state?.time?.pending ? 'time_stabilizing'
            : environmentValues.measurement === 'threshold_met' ? 'weather_stabilizing' : environmentValues.measurement;
          const environmentDiagnosticKey = weatherChange.reaction || diagnosticEvent ? `${(weatherChange.reaction || diagnosticEvent).kind}:${triggerAt}` : pendingEnvironment ? `${pendingEnvironment.startedAt}:${environmentDecision}` : environmentFinished ? `${previousEnvironmentPending.startedAt}:finished:${environmentDecision}` : null;
          if (environmentDiagnosticKey && environmentDiagnosticKey !== previous.environmentDiagnosticKey)
            log(`SIM_ENV_VOICE data=${JSON.stringify({missionId:snapshot.missionId,kind:weatherChange.reaction?.kind || diagnosticEvent?.kind || ((diagnosticWeather.state?.time?.pending || previous.environmentObserver?.time?.pending)?'time_shift':'weather_preset'),decision:environmentDecision,
              ...environmentValues,
              stabilityMs:diagnosticWeather.state?.pending?.changedAt ? triggerAt-diagnosticWeather.state.pending.changedAt : 0,
              stableSamples:diagnosticWeather.state?.pending?.signatures || 0,
              pendingAgeMs:pendingEnvironment ? triggerAt-pendingEnvironment.startedAt : null,
              absoluteSeconds:sample.simAbsoluteTimeSeconds ?? null,localSeconds:sample.simLocalTimeSeconds ?? null,
              shiftSeconds:diagnosticWeather.state?.time?.pending?.shift ?? previous.environmentObserver?.time?.pending?.shift ?? null,
              active:snapshot.state.flags.active,onboard:snapshot.state.flags.boardingConfirmed})}`);
          detected.state.environmentDiagnosticKey = environmentDiagnosticKey;
          detected.state.weatherChange = weatherChange.state;
          if (weatherChange.reaction) detected.effects.push({ kind: weatherChange.reaction.kind, prompt: `${context.baseContext}\n${weatherChange.reaction.prompt} ${context.toneHint || ''}`, label: weatherChange.reaction.label, delayMs: 0 });
          for (const effect of detected.effects) adapter.applySystemEvent({ missionId: snapshot.missionId, runId: snapshot.runId,
            type: 'APT_FLIGHT_VOICE_REQUESTED', eventId: `flight-voice:${effect.kind}:${triggerAt}`, payload: { ...effect, triggerAt } });
          if (detected.effects.length) observationSnapshot = undefined;
          // Threshold remarks: nausea below 50/30 % comfort, broken cargo at 50/35 % condition.
          let distressTriggered = false;
          {
            const fresh = authorityManager.getExecutionSnapshot();
            const inputs = adapter.getDistressInputs?.();
            const settings = options.getAudioSettings?.();
            const paxVoiceOn = settings ? settings.enabled === true && settings.paxEnabled === true : context.audioEnabled !== false;
            const paxItems = fresh.state.manifest.items.filter(item => item.itemType === 'passenger');
            const aboard = fresh.state.flags.boardingConfirmed && (!paxItems.length || paxItems.some(item => item.status === 'loaded'));
            const committed = fresh.state.effects.filter(e => e.type === 'voice.flight' && ['pax_distress', 'cargo_distress'].includes(e.payload.kind))
              .map(e => ({ kind: e.payload.kind, stage: e.payload.stage, episode: e.payload.episode || 0 }));
            // Uebelkeit seit 09.12.2026 am abklingenden Wert; ohne ihn (Debug-Slew, kein Pax) wie bisher die Flugbewertung.
            const nausea = inputs?.nausea || null;
            const episode = nausea?.episode || 0;
            const observed = distressVoiceCore.observe(previous.distress, {
              now: triggerAt, committed, comfortScore: inputs?.comfort?.comfortScore, cargo: inputs?.cargo,
              ...(nausea ? { nauseaPct: nausea.value, episode } : {}),
              airborne: sample.onGround === false && !fresh.state.voice.approach && !fresh.state.effects.some(e => e.type === 'voice.approach'),
              speakerReady: !!inputs && aboard && paxVoiceOn && fresh.state.flags.active && !context.motionProtectionEnabled
                && !fresh.state.flags.closingPending && !fresh.state.flags.farewellStarted && !fresh.state.flags.unloadConfirmed
                && sample.simPaused !== true && sample.inMenuOrMap !== true
                && !voiceOperations.size && !comfortPending && !detected.effects.length
                && !fresh.state.effects.some(e => e.type.startsWith('voice.') && e.status === 'requested')
            });
            detected.state.distress = observed.state;
            const built = distressVoiceCore.effectPayload(context, observed.event, inputs?.comfort, inputs?.cargo);
            const payload = built && built.kind === 'pax_distress' && episode ? { ...built, episode } : built;
            if (payload) {
              const accepted = adapter.applySystemEvent({ missionId: fresh.missionId, runId: fresh.runId, type: 'APT_FLIGHT_VOICE_REQUESTED',
                eventId: `distress:${fresh.runId}:${payload.kind}:${payload.stage}${payload.episode ? `:${payload.episode}` : ''}`, payload: { ...payload, triggerAt } });
              log(`MISSION_DISTRESS_VOICE data=${JSON.stringify({ missionId: fresh.missionId, kind: payload.kind, stage: payload.stage,
                comfortScore: inputs?.comfort?.comfortScore ?? null, nausea: nausea ? Math.round(nausea.value) : null, episode, cargoPct: inputs?.cargo?.conditionPct ?? null, accepted: accepted?.ok === true })}`);
              if (accepted?.ok) { distressTriggered = true; observationSnapshot = undefined; }
              else detected.state.distress = previous.distress;
            }
          }
          // Landungskommentar nach Rolle (Umbauplan §26.14); nach allen Ansagen, die Vorrang haben.
          const remark = detected.state.offDestLastPos;
          const newPlace = !remark || locationCore.haversineNm(Number(remark.lat), Number(remark.lon), Number(sample.lat), Number(sample.lon)) >= 10;
          const landing = observeLandingVoice({ context, previous: previous.landing, sample, triggerAt,
            arrival: result.acceptedEvent?.type === 'TOUCHDOWN' && nearDestination && !!context.hasAptArrivalRuntimePoint
              && !!context.afterLandingHint && !detected.state.landingRollTriggered,
            // POI-Missionen dürfen überall enden: Dort gibt es den Hinweis „falscher Platz“ nicht.
            offDestinationDue: !isPoi && destinationNms.length > 0 && !nearDestination && newPlace });
          detected.state.landing = landing.state;
          if (landing.form === 'roll') detected.state.landingRollTriggered = true;
          const landingTriggered = landing.triggered;
          if (landingTriggered) observationSnapshot = undefined;
          // Bush chapters share the same central voice lane and persistent claim state.
          const bushPlan = bushNarrativeCore.normalizePlan(context.bushNarrative);
          let bushState = previous.bushNarrative || {};
          let bushTriggered = false;
          if(bushPlan){
            const fresh=authorityManager.getExecutionSnapshot();
            const pickup=fresh.state.bushTask?.kind==='pickup_return';
            const returnLeg=fresh.state.progress.returnLeg===true || fresh.state.bushTask?.progress?.returnLeg===true;
            const introduced=!pickup || fresh.state.effects.some(e=>e.type==='voice.bush'&&e.payload.stage==='pickup_departure'&&e.status==='completed');
            const committed=fresh.state.effects.filter(e=>e.type==='voice.flight'&&e.payload.kind==='bush_story');
            bushState={...bushState,done:[...new Set([...(bushState.done||[]),...committed.map(e=>e.payload.narrativeEventId)])].filter(Boolean)};
            const settings=options.getAudioSettings?.();
            const audioEnabled=settings?settings.enabled===true&&settings.paxEnabled===true:context.audioEnabled!==false;
            if(bushPrewarmRun!==fresh.runId){bushPrewarmRun=fresh.runId;bushPrewarmClaims.clear();}
            if(audioEnabled&&introduced&&fresh.state.flags.boardingConfirmed&&!voiceOperations.size
                && typeof options.prepareBoardingVoice==='function'&&!fresh.state.flags.closingPending&&!fresh.state.flags.farewellStarted){
              const pending=bushPlan.events.filter(e=>!(bushState.done||[]).includes(e.id));
              const nextFixed=pending.filter(e=>e.kind==='fixed').sort((a,b)=>a.atAirborneSeconds-b.atAirborneSeconds)[0];
              const nextGeo=pending.filter(e=>e.kind==='geo'&&locationCore.haversineNm(sample.lat,sample.lon,e.geo.lat,e.geo.lon)<=4)
                .sort((a,b)=>locationCore.haversineNm(sample.lat,sample.lon,a.geo.lat,a.geo.lon)-locationCore.haversineNm(sample.lat,sample.lon,b.geo.lat,b.geo.lon))[0];
              for(const event of [nextFixed,nextGeo].filter(Boolean))if(!bushPrewarmClaims.has(event.id)){
                bushPrewarmClaims.add(event.id);
                Promise.resolve().then(()=>options.prepareBoardingVoice({missionId:fresh.missionId,runId:fresh.runId,
                  commandId:`bush-story-preload:${fresh.runId}:${event.id}`,effect:{type:'voice.flight',payload:{kind:'bush_story',
                    narrativeEventId:event.id,narrativeKind:event.kind,geo:event.geo||null,label:event.kind==='geo'?'Bush-Ortsgeschichte':'Bush-Geschichte',fallbackText:event.text,prompt:''}}}))
                  .catch(error=>log(`MISSION_BUSH_PREWARM_ERROR ${error?.message||error}`));
              }
            }
            const observed=bushNarrativeCore.observe(bushPlan,bushState,{
              now:triggerAt,lat:sample.lat,lon:sample.lon,onGround:sample.onGround,active:fresh.state.flags.active,
              ending:fresh.state.flags.closingPending||fresh.state.flags.farewellStarted||fresh.state.flags.unloadConfirmed,
              paused:sample.simPaused===true||sample.inMenuOrMap===true||sample.simRunning===0,
              slew:sample.slewActive===true||sample.isSlewActive===true,
              returnLeg,passengerOnboard:fresh.state.flags.boardingConfirmed&&introduced,
              speakerName:context.speaker?.name||context.passenger?.name,
              enabled:settings?settings.enabled===true&&settings.paxEnabled===true:context.audioEnabled!==false,
              busy:voiceOperations.size>0||fresh.state.effects.some(e=>e.type.startsWith('voice.')&&e.status==='requested')
            });
            if(observed.event){
              const event=observed.event;
              const accepted=adapter.applySystemEvent({missionId:fresh.missionId,runId:fresh.runId,
                type:'APT_FLIGHT_VOICE_REQUESTED',eventId:`bush-story:${fresh.runId}:${event.id}`,
                payload:{kind:'bush_story',narrativeEventId:event.id,narrativeKind:event.kind,geo:event.geo||null,
                  label:event.kind==='geo'?'Bush-Ortsgeschichte':'Bush-Geschichte',fallbackText:event.text,prompt:'',triggerAt}});
              if(accepted?.ok){bushState=observed.state;bushTriggered=true;observationSnapshot=undefined;effectRunner.drain().catch(error=>log(`MISSION_BUSH_STORY_ERROR ${error?.message||error}`));}
            }else bushState=observed.state;
          }
          detected.state.bushNarrative=bushState;
          // Route events use the confirmed tracker route and persistent effect IDs.
          const narrativePlan = context.narrativeEvents || [];
          let routeState = previous.routeVoice || {};
          let routeTriggered = false;
          if (narrativePlan.length) {
            const routeRun = authorityManager.getActiveRun();
            const routeKey = `${routeRun?.runId}:${routeRun?.navigationRevision || 0}`;
            if (narrativeRouteCache.key !== routeKey) {
              const run = authorityManager.getActiveRun({ includeBundle: true });
              const missionState = run?.resumeBundle?.missionState || {};
              const mission = missionState.currentMissionData || {};
              narrativeRouteCache = { key: routeKey, continuationIdea: mission.aptNewsIdea || mission.charterIdea, points: routeMapCore.normalizeRoute({ state: missionState, mission,
                contract: mission.missionContract || missionState.activeMissionContract || {}, navigationRoute: run?.navigationRoute }) };
            }
            let route = narrativeRouteCache.points;
            const fresh = authorityManager.getExecutionSnapshot();
            if(narrativeRouteCache.continuationIdea?.continuation?.pickupRequired){
              const leg=continuationCore.voiceLeg(narrativeRouteCache.continuationIdea,route,fresh.state.bushTask?.progress || {},fresh.state.bushTask?.progress?.pickupConfirmed===true);
              route=leg.ready?leg.route:[];
            }
            const committed = fresh.state.effects.filter(e => e.type === 'voice.flight' && e.payload.kind === 'route_story');
            routeState = { ...routeState, done: [...new Set([...(routeState.done || []), ...committed.map(e => e.payload.narrativeEventId)])].filter(Boolean) };
            const audioSettings = options.getAudioSettings?.();
            const observed = routeVoiceCore.observe(narrativePlan, route, routeState, {
              now: triggerAt, lat: sample.lat, lon: sample.lon, onGround: sample.onGround,
              active: fresh.state.flags.active && fresh.state.flags.boardingConfirmed,
              ending: fresh.state.flags.closingPending || fresh.state.flags.farewellStarted || fresh.state.flags.unloadConfirmed,
              paused: sample.simPaused === true || sample.paused === true || sample.isPaused === true || sample.inMenuOrMap === true || sample.simRunning === 0,
              enabled: audioSettings ? audioSettings.enabled === true && audioSettings.paxEnabled === true : context.enabled !== false && context.audioEnabled !== false,
              busy: fresh.state.effects.some(e => e.type.startsWith('voice.') && e.status === 'requested')
            });
            if (observed.event) {
              const event = observed.event;
              const accepted = adapter.applySystemEvent({ missionId: fresh.missionId, runId: fresh.runId,
                type: 'APT_FLIGHT_VOICE_REQUESTED', eventId: `route-story:${fresh.runId}:${event.id}`,
                payload: { kind: 'route_story', narrativeEventId: event.id, intent: event.intent,
                  label: context.speaker?.narrativeSchema === 'apt-news-idea.v1' ? 'Reportagegespräch' : context.speaker?.narrativeSchema === 'sightseeing-idea.v1' ? 'Besuchsziele' : context.speaker?.narrativeSchema === 'charter-idea.v1' ? 'Reisegespräch' : 'Vereinsgeschichte', triggerAt,
                  prompt: routeVoiceCore.prompt(context.baseContext, event, committed.map(e => e.payload.intent), context.speaker?.narrativeSchema) } });
              if (accepted?.ok) {
                routeState = observed.state;
                routeTriggered = true;
                observationSnapshot = undefined;
                effectRunner.drain().catch(error => log(`MISSION_ROUTE_VOICE_ERROR ${error?.message || error}`));
              }
            } else routeState = observed.state;
          }
          adapter.setFlightVoiceState({ ...detected.state, routeVoice: routeState }, detected.effects.length > 0 || routeTriggered || bushTriggered || distressTriggered || landingTriggered);
          if (detected.effects.length || distressTriggered || landingTriggered) effectRunner.drain().catch(error => log(`MISSION_FLIGHT_VOICE_ERROR ${error?.message || error}`));
        } else if (snapshot?.state.flags.started && !isPoi) observeTrainingLanding(snapshot, sample);
      }
      const distance = result?.destination?.dMissionNm;
      if (!isPoi && !authorityManager.getExecutionTrainingRecipe?.() && result?.ok && result.status !== 'ignored'
          && distance != null && Number.isFinite(Number(distance))
          && (Number(distance) <= 4
            || (Number(distance) <= 4.5 && adapter.hasNewLandingApproachCandidate()))) {
        const snapshot = snapshotForObservation();
        if (snapshot?.state?.flags?.active && snapshot.state.phase !== 'closing'
            && !snapshot.state.flags.closingPending
            && !snapshot.state.flags.farewellStarted && !snapshot.state.flags.farewellCompleted
            && !snapshot.state.flags.unloadConfirmed
            && !snapshot.state.effects.some(effect => effect.type === 'scene.deboarding') && !snapshot.state.voice?.approach
            && !snapshot.state.effects.some(effect => effect.type === 'voice.approach')) {
          const context = approachContextForObservation();
          if (context?.supported && context.mode === 'passenger' && !suppressBushOutboundVoice('voice.approach')) {
            const flightData = {};
            for (const key of ['gForce', 'bankDeg', 'windKts', 'windDeg', 'windGustKts', 'tempC', 'visKm', 'precipState', 'turbulencePct']) {
              if (sample[key] != null && Number.isFinite(Number(sample[key]))) flightData[key] = Number(sample[key]);
            }
            for (const key of ['precipActive', 'inCloud']) if (typeof sample[key] === 'boolean') flightData[key] = sample[key];
            const approach = adapter.applySystemEvent({ missionId: snapshot.missionId, runId: snapshot.runId,
              type: 'APT_APPROACH_VOICE_REQUESTED', eventId: 'apt-approach', payload: { flightData, weatherMismatchUsed: !!farewellVoiceCore.weatherMismatchHint({ ...context, briefingWeather: context.briefingWeather || {} }, flightData) } });
            if (approach?.ok) {
              logCheckpoint('telemetry:APT_APPROACH_VOICE_REQUESTED');
              effectRunner.drain().catch(error => log(`MISSION_APPROACH_VOICE_ERROR error=${error?.message || error}`));
            }
          }
        }
      }
      if (result?.acceptedEvent) {
        lastTelemetryDiagnosticKey = '';
        lastTelemetryDiagnosticAt = 0;
        logCheckpoint(`telemetry:${result.acceptedEvent.type || 'event'}`);
        const nearFarewellTarget = isPoi || result.destination?.atDestination === true
          || (Number.isFinite(Number(result.destination?.dArrivalNm)) && Number(result.destination.dArrivalNm) <= 1.2)
          || (Number.isFinite(Number(result.destination?.dMissionNm)) && Number(result.destination.dMissionNm) <= 1.2);
        if (result.acceptedEvent.type === 'TOUCHDOWN'
            && nearFarewellTarget
            && configuredPrepareFarewellVoice) {
          farewellPrewarm = { runId: authorityManager.getActiveRun()?.runId, at: Number(sample.observedAt) || Date.now() };
        }
      } else if (result?.status === 'ignored') {
        const snapshot = snapshotForObservation();
        const reason = String(result.reason || result.error || 'ignored');
        const diagnosticKey = [
          snapshot?.runId || '',
          snapshot?.state?.phase || '',
          reason,
          sample.simPaused === true ? 'paused' : 'running',
          sample.inMenuOrMap === true ? 'menu' : 'world',
          Number(sample.dialogMode) === 1 ? 'dialog' : 'no-dialog'
        ].join(':');
        const observedAt = Number(sample.observedAt) || Date.now();
        if (diagnosticKey !== lastTelemetryDiagnosticKey || observedAt - lastTelemetryDiagnosticAt >= 15000) {
          lastTelemetryDiagnosticKey = diagnosticKey;
          lastTelemetryDiagnosticAt = observedAt;
          log([
            'MISSION_EXECUTION_TELEMETRY_IGNORED',
            `mission=${snapshot?.missionId || 'none'}`,
            `run=${snapshot?.runId || 'none'}`,
            `phase=${snapshot?.state?.phase || 'unknown'}`,
            `reason=${reason.replace(/\s+/g, '_').slice(0, 80)}`,
            `onGround=${sample.onGround === true ? 1 : 0}`,
            `gsKts=${Number.isFinite(Number(sample.gsKts)) ? Number(sample.gsKts).toFixed(1) : 'n/a'}`,
            `paused=${sample.simPaused === true ? 1 : 0}`,
            `pauseA=${Number.isFinite(Number(sample.simPausedA)) ? Number(sample.simPausedA).toFixed(0) : 'n/a'}`,
            `pauseB=${Number.isFinite(Number(sample.simPausedB)) ? Number(sample.simPausedB).toFixed(0) : 'n/a'}`,
            `pauseFlags=${Math.max(0, Math.round(Number(sample.pauseFlags) || 0))}`,
            `menu=${sample.inMenuOrMap === true ? 1 : 0}`,
            `dialog=${Number(sample.dialogMode) === 1 ? 1 : 0}`
          ].join(' '));
        }
      } else if (result && result.ok === false
          && !['no_active_run', 'mission_execution_authority_web'].includes(String(result.error || ''))) {
        // Rejected telemetry decisions (revision/event conflicts, blocked transitions) were silent.
        const snapshot = snapshotForObservation();
        const error = String(result.error || result.status || 'unknown').replace(/\s+/g, '_').slice(0, 80);
        const key = `${snapshot?.runId || ''}:${snapshot?.state?.phase || ''}:${error}`;
        lastTelemetryRejectError = error;
        const at = Number(sample?.observedAt) || Date.now();
        if (key !== lastTelemetryRejectKey || at - lastTelemetryRejectAt >= 30000) {
          lastTelemetryRejectKey = key;
          lastTelemetryRejectAt = at;
          log([
            'MISSION_EXECUTION_TELEMETRY_REJECTED',
            `mission=${snapshot?.missionId || 'none'}`,
            `run=${snapshot?.runId || 'none'}`,
            `phase=${snapshot?.state?.phase || 'unknown'}`,
            `error=${error}`,
            `status=${String(result.status || '').slice(0, 40) || 'none'}`,
            `onGround=${sample?.onGround === true ? 1 : sample?.onGround === false ? 0 : 'n/a'}`,
            `gsKts=${Number.isFinite(Number(sample?.gsKts)) ? Number(sample.gsKts).toFixed(1) : 'n/a'}`
          ].join(' '));
        }
      }
      if (sample) prewarmFarewell(sample);
      // Off the ground for 30 s, yet the mission state never saw AIRBORNE: name what the
      // telemetry decision returned instead (once a minute while it lasts).
      {
        const snapshot = sample?.onGround === false && !isPoi && sample.simPaused !== true && sample.inMenuOrMap !== true
          ? snapshotForObservation() : null;
        const at = Number(sample?.observedAt) || Date.now();
        const unseen = Boolean(snapshot?.state?.flags?.started && !snapshot.state.flags.closed
          && snapshot.state.progress?.airborneSeen !== true);
        if (!unseen) airborneUnseenSince = null;
        else if (airborneUnseenSince == null || at < airborneUnseenSince) airborneUnseenSince = at;
        if (unseen && at - airborneUnseenSince >= 30000
            && (lastAirborneMismatchAt == null || at - lastAirborneMismatchAt >= 60000)) {
          lastAirborneMismatchAt = at;
          log([
            'MISSION_AIRBORNE_MISMATCH',
            `run=${snapshot.runId || 'none'}`,
            `phase=${snapshot.state.phase || 'unknown'}`,
            `rev=${snapshot.executionRevision ?? 'n/a'}`,
            `flagOnGround=${snapshot.state.flags.onGround === true ? 1 : snapshot.state.flags.onGround === false ? 0 : 'n/a'}`,
            `groundStill=${snapshot.state.flags.groundStill === true ? 1 : 0}`,
            `ok=${result?.ok === true ? 1 : 0}`,
            `status=${String(result?.status || 'none').slice(0, 40)}`,
            `reason=${String(result?.reason || result?.error || 'none').replace(/\s+/g, '_').slice(0, 80)}`,
            `event=${result?.acceptedEvent?.type || 'none'}`,
            `lastReject=${lastTelemetryRejectError || 'none'}`,
            `recorderAirborne=${adapter.hasRecordedAirbornePhase?.() === true ? 1 : 0}`,
            `unseenMs=${at - airborneUnseenSince}`,
            `gsKts=${Number.isFinite(Number(sample.gsKts)) ? Number(sample.gsKts).toFixed(1) : 'n/a'}`
          ].join(' '));
        }
      }
      return result;
    },
    publicState: () => ({
      enabled: true,
      executionAuthority: authorityManager.getActiveRun()?.executionAuthority || 'web',
      simulatorAttached: Boolean(simulatorEffects),
      interruption: interruption.record()?.status || null,
      startReadinessSource: options.independentStartReadiness === true ? 'independent-simconnect' : 'mission-telemetry',
      startReadiness: readinessState(),
      effects: effectRunner.publicState()
    })
  });
}

module.exports = {
  createTrackerMissionExecutionRuntime
};
