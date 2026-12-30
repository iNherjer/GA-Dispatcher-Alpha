'use strict';
const routeVoiceCore = require('../mission-route-voice-core.js');
const { createPaxAnswerTable } = require('./tracker-pax-answer-table.js');
const { missionVoiceScope, createMissionVoiceScopeGuard } = require('./tracker-mission-voice-scope.js');

const bushNarrativeCore = require('../mission-bush-narrative-core.js');
const boardingVoiceCore = require('../mission-boarding-voice-core.js');
const bushPickupVoiceCore = require('../mission-bush-pickup-voice-core.js');
const { observeFlightVoice } = require('./tracker-flight-voice-core.js');
const locationCore = require('../mission-location-core.js');
const { createTrackerMissionCargoAudio } = require('./tracker-mission-cargo-audio.js');
const prematureTaxiCore = require('./tracker-mission-premature-taxi-core.js');
const { buildApproachPrompt } = require('./tracker-mission-approach-voice.js');
const { recordGeneratedText } = require('./tracker-mission-poi-voice.js');
const paxIntentCore = require('../mission-pax-intent-core.js');
const { trainingContext } = require('./tracker-mission-landing-voice-core.js');
const nauseaCore = require('./tracker-pax-nausea-core.js');
const trainingPhrases = require('./tracker-mission-training-phrases.js');
const trainingSpeech = require('./tracker-mission-training-speech.js');
const COMFORT_SKIP_PROFILES = new Set(['instructor_calm_precise_v1']);

function cleanString(value, maxLength = 180) {
  return String(value || '').trim().slice(0, maxLength);
}

function object(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function completed(request, details = {}) {
  return {
    ok: true,
    status: 'completed',
    sideEffect: details.sideEffect === true,
    commandId: cleanString(request?.commandId || request?.effect?.effectId, 220) || null,
    ...details
  };
}

function voiceOutcome(recipe, values = {}) {
  return {
    schema: 'ga.mission-voice-outcome.v1',
    kind: recipe?.kind || 'boarding',
    ...(recipe?.kind === 'bush_story' ? { label: recipe.label || 'Bush-Geschichte' } : {}),
    ...(recipe?.weatherMismatchUsed === true && values.text ? { weatherMismatchUsed: true } : {}),
    ...(recipe?.wrongStartActive === true ? { wrongStartActive: true } : {}),
    status: cleanString(values.status, 40) || 'ok',
    text: cleanString(values.text || recipe?.fallbackText, 4000),
    speaker: boardingVoiceCore.normalizeSpeaker(values.speaker || recipe?.speaker),
    provider: cleanString(values.provider, 40),
    textModel: cleanString(values.textModel, 100),
    model: cleanString(values.model, 100),
    voiceName: cleanString(values.voiceName, 80),
    playback: cleanString(values.playback, 80) || null,
    error: cleanString(values.error, 180) || null,
    ...(Array.isArray(values.paxActions) && values.paxActions.length ? { paxActions: values.paxActions.map(id => cleanString(id, 40)).filter(Boolean).slice(0, 12) } : {})
  };
}

function createTrackerMissionBoardingVoice(options = {}) {
  const authorityManager = options.authorityManager;
  const voiceService = options.voiceService;
  const getAudioSettings = typeof options.getAudioSettings === 'function' ? options.getAudioSettings : () => null;
  const getAudioPlaybackCandidates = typeof options.getAudioPlaybackCandidates === 'function'
    ? options.getAudioPlaybackCandidates
    : () => 0;
  const log = typeof options.log === 'function' ? options.log : () => {};
  // Antwortzug v2 der freien Frage (tracker-mission-pax-turn.js); ohne ihn gilt der Prompt des Auftrags.
  const paxTurn = options.paxTurn && typeof options.paxTurn.run === 'function' ? options.paxTurn : null;
  const paxAnswerTable = options.paxAnswerTable !== undefined ? options.paxAnswerTable
    : (typeof voiceService?.generateText === 'function' ? createPaxAnswerTable({ voiceService, log }) : null);
  const playbackClaimTimeoutMs = Math.max(250, Math.min(30000, Number(options.playbackClaimTimeoutMs) || 15000));
  // Die Funkpause am PC dauert nach dem Loslassen 30 s und beginnt mit jedem Funken neu; so lange darf eine
  // Antwort warten, statt zu verfallen (Feldtest 27.12.2026).
  const replyClaimTimeoutMs = Math.max(playbackClaimTimeoutMs, Number(options.replyClaimTimeoutMs) || 45000);
  const playbackTimeoutMs = Math.max(1000, Math.min(180000, Number(options.playbackTimeoutMs) || 90000));
  const generationTimeoutMs = Math.max(1000, Math.min(180000, Number(options.generationTimeoutMs) || 75000));
  if (!authorityManager || typeof authorityManager.getActiveRun !== 'function') {
    throw new TypeError('mission_boarding_voice_authority_manager_required');
  }

  const scopeAllowed = createMissionVoiceScopeGuard(authorityManager);
  const cargoAudio = createTrackerMissionCargoAudio({ authorityManager, voiceService, getAudioPlaybackCandidates, getAudioSettings, playbackClaimTimeoutMs, log });
  const commitGeneratedText = (request, text) => typeof authorityManager.recordGeneratedText === 'function'
    ? authorityManager.recordGeneratedText(request, text)
    : recordGeneratedText(authorityManager, request, text);
  // Antwortzug v2 (Umbauplan §26.17): Danach weiss er, ob seine Rueckfrage zu hoeren war; erst dann zaehlt ein Ja.
  const dispatch = async (request = {}) => {
    const spoken = { report: null, sar: null, heard: false };
    try { return await dispatchOnce(request, spoken); }
    finally { if (spoken.report) { try { paxTurn.played({ ...spoken.report, heard: spoken.heard, heardFrom: spoken.heardFrom }); } catch (_) {} }
      if (spoken.sar) { try { paxTurn?.announced?.({ ...spoken.sar, heard: spoken.heard, heardFrom: spoken.heardFrom }); } catch (_) {} } }
  };
  // Sofortansagen des Fluglehrers (T5): beim Einsteigen und beim Ansetzen einer Übung die Sätze nachholen, die in seiner Stimme fehlen.
  const trainingOf = state => state?.trainingTask?.state || state?.poiTask?.trainingState || null;
  const prepareTrainingLines = run => {
    const recipe = [run?.resumeBundle?.executionPoiRecipe, run?.resumeBundle?.executionTrainingRecipe].find(entry => entry?.trainingRecipe?.exercises?.length);
    const voice = recipe?.voiceContext, settings = getAudioSettings();
    if (!voice || typeof voiceService?.prepareLines !== 'function' || run.executionAuthority !== 'tracker'
        || (settings ? !(settings.enabled && settings.paxEnabled) : voice.audioEnabled !== true)) return;
    const snapshot = authorityManager.getExecutionSnapshot?.();
    const active = snapshot?.runId === run.runId ? trainingOf(snapshot.state)?.checkpoint?.procedureState?.activeState : null;
    try {
      voiceService.prepareLines({ lines: trainingPhrases.forLesson(recipe.trainingRecipe, active?.activeIndex ?? -1, active?.order || []).map(de => ({ de, en: trainingPhrases.english(de) })),
        speaker: voice.trainingSpeaker || voice.speaker, ttsModels: voice.ttsModels, taskDomain: recipe.taskDomain,
        missionScope: { missionId: run.missionId, runId: run.runId, policy: 'run' },
        isActive: () => authorityManager.getActiveRun()?.runId === run.runId });
    } catch (error) { log(`MISSION_TRAINING_LINES_ERROR reason=${error?.code || error?.message || error}`); }
  };
  const dispatchOnce = async (request, spoken) => {
    let effectId = cleanString(request?.effect?.effectId || request.commandId, 220);
    const run = authorityManager.getActiveRun({ includeBundle: true });
    if (!run?.missionId || !run?.runId) return completed(request, { voiceStatus: 'no_active_run' });
    if (run.executionAuthority !== 'tracker') return completed(request, { voiceStatus: 'web_authority' });
    if (cleanString(request.missionId) !== cleanString(run.missionId)
        || cleanString(request.runId, 220) !== cleanString(run.runId, 220)) {
      return { ok: false, status: 'blocked', error: 'mission_run_conflict', terminal: false, sideEffect: false, commandId: effectId };
    }
    const trainingScopeValid = current => {
      const expected=request.effect?.payload?.trainingScope;
      if (!expected) return true;
      const state=(current?.state?.trainingTask?.state || current?.state?.poiTask?.trainingState)?.checkpoint?.procedureState?.activeState;
      return !!state && `${state.activeIndex}:${state.exercises[state.activeIndex]?.attempts||0}:${state.active?.phase||'preparation'}`===expected;
    };
    if (request.effect?.type === 'voice.cargo') return cargoAudio(request);
    // Rang im Training: Die Ansagen des Lehrers bringen ihren mit, Antworten und Erinnerungen bekommen ihn hier.
    const cue = request.effect?.type === 'voice.poi' && request.effect.payload?.trainingScope ? request.effect.payload : null;
    const urgent = cue?.priority === 'urgent' && request.prepareOnly !== true;
    const outdated = () => urgent && Number(cue.expiresAt) > 0 && Date.now() > Number(cue.expiresAt);
    if (outdated()) return completed(request, { voiceStatus: 'training_outdated' });
    // Freie SAR-Suche: fester Satz mit eigenem Rang. Verfallen kann er nur, solange noch nichts davon zu hören war.
    const sarCue = request.effect?.type === 'voice.poi' && request.effect.payload?.sarV3 === true && request.prepareOnly !== true ? request.effect.payload : null;
    if (sarCue) spoken.sar = { missionId: run.missionId, runId: run.runId, events: sarCue.sarEvents };
    let sarHeard = false;
    const sarOutdated = () => {
      if (!sarCue || sarHeard) return false;
      sarHeard = ['claimed', 'released', 'completed'].includes(voiceService?.get?.(effectId)?.playback?.status);
      return !sarHeard && Date.now() > Number(sarCue.expiresAt || 0);
    };
    if (sarOutdated()) return completed(request, { voiceStatus: 'sar_outdated' });
    const plan = object(run.resumeBundle?.executionEffectPlan);
    // E2: Antworttabelle fuer Pax-Gespraechsfragen einmal pro Lauf vorbereiten.
    if (paxAnswerTable && ['voice.boarding', 'voice.poi', 'voice.flight'].includes(request.effect?.type)) {
      const voiceContext = object(run.resumeBundle?.executionPoiRecipe?.voiceContext || object(object(plan.effects)['voice.approach']).context
        || object(object(plan.effects)['voice.farewell']).context);
      paxAnswerTable.prepare(run.runId, { baseContext: voiceContext.baseContext, toneHint: voiceContext.toneHint,
        hasPassenger: voiceContext.mode === 'passenger' || !!voiceContext.passenger?.name, isPoi: run.executionRecipe === 'poi' });
    }
    let recipe = boardingVoiceCore.normalizeRecipe(object(object(plan.effects)['voice.boarding']).recipe);
    const flightContext = object(object(plan.effects)['voice.approach']).context
      || (request.effect?.payload?.kind === 'pax_query' ? object(object(plan.effects)['voice.farewell']).context : null);
    if (request.effect?.type === 'voice.poi') {
      const payload = object(request.effect.payload);
      const prepared = payload.resolvedRecipe;
      if (!(run.executionRecipe === 'poi' && authorityManager.supportsExecutionRecipe?.('poi')
          || run.executionRecipe === 'apt' && payload.aptTraining === true && authorityManager.getExecutionSnapshot?.()?.state?.trainingTask)
          || prepared?.schema !== 'ga.mission-poi-voice-recipe.v1' || prepared.missionId !== run.missionId)
        return { ok: false, status: 'blocked', error: 'poi_voice_recipe_missing', terminal: false, sideEffect: false };
      recipe = { ...prepared };
      if (sarCue && object(object(run.resumeBundle?.missionState).currentMissionData || run.resumeBundle?.missionState).outputLanguage === 'en')
        recipe.fallbackText = cleanString(sarCue.fixedLine?.en, 600) || recipe.fallbackText;
      await new Promise(resolve => setTimeout(resolve, Math.max(0, Math.min(2000, Number(payload.notBefore || 0) - Date.now()))));
      const current = authorityManager.getExecutionSnapshot?.();
      if (!trainingScopeValid(current)) return completed(request, {voiceStatus:'training_phase_superseded'});
      if (!current || current.runId !== run.runId || (!current.state.flags.active && !payload.action)
          || current.state.flags.closingPending || current.state.flags.farewellStarted)
        return completed(request, { voiceStatus: 'mission_end' });
    }
    if (request.effect?.type === 'voice.bush') {
      const payload = object(request.effect.payload);
      const bushPlan = object(plan.bushPickup);
      const context = bushPlan.voiceContext;
      const prepared = boardingVoiceCore.normalizeRecipe(payload.resolvedRecipe);
      const stages = context?.pickupKind === 'cargo'
        ? ['cargo_pickup_boarding', 'cargo_pickup_departure'] : ['pickup_boarding', 'pickup_departure'];
      if (run.executionRecipe !== 'apt' || run.resumeBundle?.executionBushRecipe?.kind !== 'pickup_return'
          || !context || bushPickupVoiceCore.validateContext(context, run.missionId)
          || !stages.includes(payload.stage) || !prepared || prepared.missionId !== run.missionId)
        return { ok: false, status: 'blocked', error: 'bush_voice_recipe_missing', terminal: false, sideEffect: false };
      recipe = { ...prepared };
      const current = authorityManager.getExecutionSnapshot?.();
      if (!current || current.runId !== run.runId || current.state.bushTask?.kind !== 'pickup_return'
          || !current.state.flags.active || current.state.flags.closingPending || current.state.flags.farewellStarted
          || current.state.flags.farewellCompleted || current.state.flags.unloadConfirmed)
        return completed(request, { voiceStatus: 'mission_end' });
    }
    if (request.effect?.type === 'voice.boarding' && flightContext?.supported && flightContext.departure) {
      const telemetry = request.livePosition || authorityManager.getExecutionRuntimeContext?.({ missionId: run.missionId, runId: run.runId })?.latestTelemetry;
      if (telemetry?.lat != null && telemetry?.lon != null) {
        const departure = flightContext.departure;
        const distance = locationCore.haversineNm(telemetry.lat, telemetry.lon, Number(departure.lat), Number(departure.lng ?? departure.lon));
        if (Number.isFinite(distance) && distance > 1) {
          const prompt = observeFlightVoice(flightContext, {}, { wrongLocationDistanceNm: distance }).wrongLocationPrompt;
          if (prompt) recipe = { ...recipe, prompt, fallbackText: '', wrongStartActive: true, playCue: false };
        }
      }
    }
    const prematureTaxi = request.effect?.type === 'voice.flight' && object(request.effect.payload).kind === 'premature_taxi';
    if (prematureTaxi) {
      // Warning before the start: passenger (still here) or dispatcher radio; phase must still be prepare/boarding.
      const payload = object(request.effect.payload);
      const current = authorityManager.getExecutionSnapshot?.();
      if (!payload.fallbackText || !current || current.runId !== run.runId || current.state.flags.active
          || !['prepare', 'boarding'].includes(current.state.phase)) return completed(request, { voiceStatus: 'premature_taxi_superseded' });
      const passenger = payload.speakerRole === 'passenger' && (recipe?.speaker || flightContext?.speaker || flightContext?.passenger);
      recipe = { missionId: run.missionId, enabled: true, kind: 'premature_taxi',
        prompt: passenger ? cleanString(payload.prompt, 24000) : '', fallbackText: cleanString(payload.fallbackText, 600),
        label: cleanString(payload.label, 120), playCue: false, taskDomain: passenger ? recipe?.taskDomain || '' : '',
        speaker: passenger || prematureTaxiCore.DISPATCHER_SPEAKER,
        ...(payload.ttsStyle ? { ttsStyle: String(payload.ttsStyle) } : {}) };
    }
    if (request.effect?.type === 'voice.flight' && !prematureTaxi) {
      let payload = object(request.effect.payload);
      // Flugplatz-Training hat keinen Flugkontext; nur der Landungssatz darf hier durch (Umbauplan §26.14).
      const landingContext = !flightContext && payload.kind === 'landing_roll'
        ? trainingContext(run.resumeBundle?.executionTrainingRecipe) : null;
      if (payload.kind === 'cargo_event' && flightContext?.supported) {
        payload = observeFlightVoice(flightContext, {}, { cargoEvent: { type: 'dropped_required', item: payload.item } }).effects[0] || {};
      }
      if ((!flightContext?.supported && !landingContext) || !['comfort', 'wrong_start', 'off_destination', 'landing_roll', 'cargo_event', 'route_story', 'private_return_departure', 'pax_query', 'bush_story', 'weather_preset', 'time_shift', 'pax_distress', 'cargo_distress'].includes(payload.kind) || (!payload.prompt && !payload.fallbackText)) return completed(request);
      await new Promise(resolve => setTimeout(resolve, Math.max(0, Number(payload.delayMs) || 0)));
      const current = authorityManager.getExecutionSnapshot?.();
      // Vor dem Start spricht der sitzende Pax nur auf freie Fragen und faellige Aufgaben (die Mission hat sie schon
      // geprueft, mission-execution-core). Bis v706 wurden sie hier still abgeschlossen (Review 11.12.2026).
      const seatedTalk = payload.kind === 'pax_query' && ['pax_free_question', 'pax_task_due'].includes(payload.action)
        && current?.state?.flags?.started !== true && ['boarding', 'boarded'].includes(current?.state?.phase);
      if (current && (current.runId !== run.runId || (!current.state.flags.active && !seatedTalk) || current.state.flags.closingPending || current.state.flags.farewellStarted)) return completed(request);
      if(payload.kind==='bush_story'){
        const bushPlan=bushNarrativeCore.normalizePlan(flightContext.bushNarrative);
        const event=bushPlan?.events.find(e=>e.id===payload.narrativeEventId);
        if(!event||event.text!==payload.fallbackText||(flightContext.speaker?.name||flightContext.passenger?.name)!==bushPlan.speakerName)return completed(request);
        const telemetry=authorityManager.getExecutionRuntimeContext?.({missionId:run.missionId,runId:run.runId})?.latestTelemetry;
        if(request.prepareOnly !== true && telemetry?.onGround!==false)return completed(request);
        if(request.prepareOnly !== true && event.kind==='geo'&&(!Number.isFinite(telemetry.lat)||!Number.isFinite(telemetry.lon)||locationCore.haversineNm(telemetry.lat,telemetry.lon,event.geo.lat,event.geo.lon)>event.geo.radiusNm))return completed(request);
        payload={...payload,prompt:'',fallbackText:event.text};
      }
      if (payload.kind === 'pax_query' && payload.answerKey && paxAnswerTable) {
        const answer = paxAnswerTable.pick(run.runId, cleanString(payload.answerKey, 80), object(payload.slots));
        if (answer) {
          log(`PAX_ANSWER_TABLE_USED run=${run.runId} intent=${cleanString(payload.answerKey, 80)}`);
          payload = { ...payload, prompt: '', fallbackText: answer };
        }
      }
      recipe = { ...recipe, ...(landingContext || flightContext), enabled: true, kind: payload.kind, ...(payload.kind === 'pax_query' ? { paxMenuRequest: true } : {}),
        ...(payload.kind === 'pax_query' && Array.isArray(payload.paxActions) && payload.paxActions.length ? { paxActions: payload.paxActions } : {}),
        ...(payload.kind === 'pax_query' && typeof payload.storedPhrase === 'string' && payload.storedPhrase ? { storedPhrase: payload.storedPhrase } : {}), prompt: payload.prompt, fallbackText: payload.fallbackText || '', label: payload.label, playCue: false,
        ...(['pax_distress', 'cargo_distress'].includes(payload.kind) && payload.ttsStyle ? { ttsStyle: String(payload.ttsStyle) } : {}) };
    }
    if (request.effect?.type === 'voice.approach') {
      const context = { ...object(object(object(plan.effects)['voice.approach']).context) };
      const snapshot = authorityManager.getExecutionSnapshot?.();
      if (snapshot?.missionId === run.missionId && snapshot?.runId === run.runId
          && snapshot.state?.bushTask?.kind === 'pickup_return') {
        context.bushContinuityHint = bushPickupVoiceCore.continuityHint(object(plan.bushPickup).voiceContext, snapshot.state.voice?.bushMemory || {}, 'arrival');
      }
      context.weatherMismatchAlreadyUsed ||= (snapshot?.state?.voice?.boarding?.weatherMismatchUsed === true || snapshot?.state?.voice?.bush?.weatherMismatchUsed === true);
      context.bushContinuityHint = (context.bushContinuityHint || '') + bushNarrativeCore.continuityHint(context.bushNarrative, snapshot?.state?.voice?.bushChapters);
      const prompt = buildApproachPrompt(context, object(request.effect?.payload?.flightData));
      if (!prompt) return completed(request, { voiceStatus: 'approach_context_missing' });
      // Standalone cancels this delay for mission end, not for touchdown itself.
      await new Promise(resolve => setTimeout(resolve, 2000));
      const current = authorityManager.getExecutionSnapshot?.();
      if (current && (current.runId !== run.runId || !current.state?.flags?.active
          || current.state?.phase === 'closing' || current.state?.flags?.closingPending
          || current.state?.flags?.farewellStarted
          || current.state?.flags?.farewellCompleted || current.state?.flags?.unloadConfirmed
          || current.state?.effects?.some(effect => effect.type === 'scene.deboarding'))) {
        return completed(request, { voiceStatus: 'approach_cancelled' });
      }
      recipe = { ...recipe, ...context, kind: 'approach', enabled: true, prompt, fallbackText: '', playCue: false };
    }
    if (!recipe || (recipe.missionId && recipe.missionId !== run.missionId)) {
      log(`MISSION_BOARDING_VOICE_FALLBACK effect=${effectId} reason=recipe_missing`);
      return completed(request, { voiceStatus: 'recipe_missing' });
    }
    // Ohne Auftrag an die KI (fester Text, z. B. aus der Pax-Antworttabelle) gibt es nichts anzuknuepfen:
    // der Verlauf allein wuerde sonst zu einem eigenen Erzaehlauftrag und ersetzt die vorbereitete Antwort.
    if (recipe.prompt && (recipe.taskDomain === 'club_utility' || recipe.speaker?.taskDomain === 'club_utility' || ['charter-idea.v1','sightseeing-idea.v1','apt-news-idea.v1'].includes(recipe.speaker?.narrativeSchema))) {
      recipe = { ...recipe, prompt: routeVoiceCore.conversationPrompt(recipe.prompt,
        authorityManager.getExecutionSnapshot?.()?.state?.voice?.clubHistory) };
    }
    if (recipe.prompt && (recipe.taskDomain === 'private_return' || recipe.speaker?.taskDomain === 'private_return')) {
      recipe = { ...recipe, prompt: routeVoiceCore.conversationPrompt(recipe.prompt,
        authorityManager.getExecutionSnapshot?.()?.state?.voice?.privateReturnHistory) };
    }
    // Befinden aus den Flugbewegungen im Anflug (User 09.12.2026): einmal pro Flug, wie beim Abschied. Ansagen
    // unterwegs bleiben ohne, sonst redet der Pax staendig vom Magen; Fluglehrer sprechen sachlich.
    if (recipe.prompt && request.prepareOnly !== true && request.effect?.type === 'voice.approach'
        && !COMFORT_SKIP_PROFILES.has(String(recipe.speaker?.roleProfile || '').toLowerCase())) {
      const comfort = authorityManager.getExecutionRuntimeContext?.({ missionId: run.missionId, runId: run.runId })?.comfort?.summary;
      const prompt = paxIntentCore.withComfort(recipe.prompt, comfort, 'moment');
      if (prompt !== recipe.prompt) recipe = { ...recipe, prompt };
    }
    if ((request.effect?.type === 'voice.boarding' || (request.effect?.type === 'voice.bush' && request.effect.payload.stage === 'pickup_boarding')) && request.prepareOnly !== true && recipe && !recipe.wrongStartActive) {
      const telemetry = authorityManager.getExecutionRuntimeContext?.({ missionId: run.missionId, runId: run.runId })?.latestTelemetry || request.livePosition;
      const reaction = boardingVoiceCore.boardingWeatherReaction(recipe.boardingWeather, telemetry);
      if (reaction) recipe = { ...recipe, weatherMismatchUsed: true,
        prompt: `${recipe.prompt}\nAktuelle Bedingungen am Boarding-Ort: ${reaction} Erwaehne diese Abweichung kurz mit einem Augenzwinkern; keine unbelegten Wetterdetails erfinden.`,
        fallbackText: `${recipe.fallbackText} ${reaction}`.trim() };
    }
    const audioSettings = getAudioSettings();
    if (audioSettings) recipe = { ...recipe, audioEnabled: audioSettings.enabled && audioSettings.paxEnabled, playCue: recipe.playCue && audioSettings.effectsEnabled };
    if (recipe.enabled !== true || (!recipe.prompt && !recipe.fallbackText)) {
      log(`MISSION_BOARDING_VOICE_SKIPPED effect=${effectId} reason=${recipe.skipReason || 'disabled'}`);
      return completed(request, {
        voiceStatus: recipe.skipReason || 'disabled',
        voiceOutcome: voiceOutcome(recipe, { status: 'skipped', playback: recipe.skipReason || 'disabled' })
      });
    }
    if (!voiceService || (voiceService.publicState?.().configured !== true && !voiceService.supportsStaticSurvey?.(recipe) && !voiceService.supportsStaticTraining?.(recipe))) {
      log(`MISSION_BOARDING_VOICE_BEST_EFFORT effect=${effectId} reason=voice_not_configured`);
      return completed(request, {
        voiceStatus: 'voice_not_configured',
        voiceOutcome: voiceOutcome(recipe, { status: 'warning', playback: 'not_played', error: 'voice_not_configured' })
      });
    }
    let job;
    // Antwort auf eine Frage des Piloten; eine faellige Erinnerung kommt vom Passagier selbst.
    const pilotReply = request.prepareOnly !== true && request.effect?.type === 'voice.flight'
      && request.effect.payload?.kind === 'pax_query' && request.effect.payload.action !== 'pax_task_due';
    const cancelAtMissionEnd = !(request.prepareOnly && request.effect?.payload?.sarSearchHint)
      && (request.effect?.type === 'voice.poi' || request.effect?.type === 'voice.bush' || request.effect?.type === 'voice.approach'
      || (request.effect?.type === 'voice.flight' && ['landing_roll', 'route_story', 'private_return_departure', 'pax_query', 'bush_story', 'weather_preset', 'time_shift', 'pax_distress', 'cargo_distress'].includes(request.effect?.payload?.kind)));
    const scope = missionVoiceScope(request, request.prepareOnly || prematureTaxi ? 'run'
      : request.effect?.type === 'voice.poi' ? 'poi' : request.effect?.type === 'voice.bush' ? 'bush'
        : ['voice.flight', 'voice.approach'].includes(request.effect?.type) ? 'flight' : 'run');
    // Uebelkeit im Ton (User 09.12.2026): nur der Pax unterwegs, nicht der Dispatcher, nicht beim Vorbereiten.
    const nauseaStage = request.prepareOnly !== true && !prematureTaxi
      && ['voice.flight', 'voice.approach', 'voice.poi', 'voice.bush'].includes(request.effect?.type)
      && !COMFORT_SKIP_PROFILES.has(String(recipe.speaker?.roleProfile || '').toLowerCase())
      ? nauseaCore.voiceStage(authorityManager.getExecutionRuntimeContext?.({ missionId: run.missionId, runId: run.runId })?.comfort?.nausea) : '';
    const isPlaybackAllowed = () => {
      if (!scopeAllowed(scope) || sarOutdated()) return false;
      if (request.prepareOnly === true || request.effect?.payload?.kind !== 'bush_story') return true;
      const live = authorityManager.getExecutionRuntimeContext?.({missionId:run.missionId,runId:run.runId})?.latestTelemetry;
      const geo = request.effect.payload.geo;
      return live?.onGround === false && live.simPaused !== true && live.paused !== true && live.isPaused !== true
        && live.inMenuOrMap !== true && live.simRunning !== 0 && live.slewActive !== true && live.isSlewActive !== true && (!geo || (Number.isFinite(live.lat) && Number.isFinite(live.lon)
        && locationCore.haversineNm(live.lat,live.lon,geo.lat,geo.lon) <= geo.radiusNm));
    };
    // Sofortansage zu einem Messwert: Hat der Pilot ihn inzwischen im Griff, bleibt sie still.
    const stillDue = () => {
      if (!cue?.watch) return true;
      const state = trainingOf(authorityManager.getExecutionSnapshot?.()?.state);
      const plan = state?.checkpoint?.procedureState?.activeState?.recipe;
      return !plan || trainingSpeech.due({ trainingRecipe: plan }, state, cue.watch, recipe.fallbackText);
    };
    const talk = request.prepareOnly !== true && request.effect?.type === 'voice.flight' && request.effect.payload?.kind === 'pax_query'
      && trainingOf(authorityManager.getExecutionSnapshot?.()?.state);
    const priority = cue ? cue.priority : sarCue ? sarCue.priority : talk ? pilotReply ? 'reply' : 'reminder' : '';
    try {
      const sarHint = request.effect?.payload?.sarSearchHint === true;
      const bushChapter = request.effect?.type === 'voice.flight' && request.effect.payload?.kind === 'bush_story';
      const preparedId = bushChapter ? `bush-story-preload:${run.runId}:${request.effect.payload.narrativeEventId}` : sarHint ? `sar-hint-preload:${run.runId}` : `boarding-preload:${run.runId}`;
      const prepared = request.effect?.type === 'voice.boarding' || sarHint || bushChapter ? voiceService.get?.(preparedId) : null;
      const usePrepared = request.prepareOnly === true || (prepared && ['pending', 'ready'].includes(prepared.status));
      const originalEffectId = effectId;
      if (usePrepared) effectId = preparedId;
      if (recipe.prompt && (flightContext?.bushSourceBasis || flightContext?.bushNarrative || plan.bushPickup)) {
        recipe = {...recipe, prompt:recipe.prompt + bushNarrativeCore.sourcePrompt({bushSourceBasis:flightContext?.bushSourceBasis})};
      }
      const turnMark = paxTurn && recipe.prompt && request.effect?.type === 'voice.flight' && request.effect.payload?.kind === 'pax_query'
        && request.effect.payload.paxTurn ? object(request.effect.payload.paxTurn) : null;
      const offerMark = paxTurn && request.prepareOnly !== true && request.effect?.type === 'voice.flight' && request.effect.payload?.action === 'pax_task_due'
        && request.effect.payload.paxOffer ? object(request.effect.payload.paxOffer) : null;
      if (turnMark || offerMark) spoken.report = { missionId: run.missionId, runId: run.runId, effectId: request.effect.effectId };
      const voiceRequest = {
        deferPlayback: request.prepareOnly === true || usePrepared || cancelAtMissionEnd,
        missionScope: scope, isPlaybackAllowed,
        ...(request.effect?.type === 'voice.poi' && !request.prepareOnly ? {
          resolvedText: authorityManager.getExecutionSnapshot()?.state.effects
            .find(effect => effect.effectId === request.effect.effectId)?.payload.resolvedText || '',
          confirmTextReady: text => isPlaybackAllowed()
            ? commitGeneratedText(request, text)
            : { ok: false, error: 'mission_end' }
        } : {}),
        effectId,
        kind: recipe.kind || 'boarding',
        ...(recipe.paxMenuRequest === true ? { paxMenuRequest: true } : {}),
        ...(Array.isArray(recipe.paxActions) && recipe.paxActions.length ? { paxActions: recipe.paxActions } : {}),
        ...(typeof recipe.storedPhrase === 'string' && recipe.storedPhrase ? { storedPhrase: recipe.storedPhrase } : {}),
        // Faellige Aufgabe mit Funk (Umbauplan §26.17): die feste Rueckfrage haengt der Antwortzug hinten an.
        ...(offerMark ? { closing: language => paxTurn.offer({ missionId: run.missionId, runId: run.runId, effectId: request.effect.effectId, offer: offerMark, language }) } : {}),
        ...(turnMark ? { paxTurn: turn => paxTurn.run({ ...turn, missionId: run.missionId, runId: run.runId, effectId: request.effect.effectId,
          prompt: recipe.prompt, question: cleanString(request.effect.payload.question, 600), at: turnMark.at, capturedAt: turnMark.capturedAt, watch: turnMark.watch === true, watching: turnMark.watching === true,
          taskIds: Array.isArray(turnMark.tasks) ? turnMark.tasks : [], isAllowed: isPlaybackAllowed }) } : {}),
        ...(pilotReply ? { reply: true } : {}),
        ...(priority ? { priority } : {}),
        ...(urgent ? { expiresAt: cue.expiresAt, stillDue, fixedLine: { de: recipe.fallbackText, en: trainingPhrases.english(recipe.fallbackText) } } : {}),
        ...(sarCue ? { fixedLine: sarCue.fixedLine } : {}),
        prompt: recipe.prompt,
        fallbackText: recipe.fallbackText,
        taskDomain: recipe.taskDomain,
        staticClipKey: recipe.staticClipKey,
        speaker: recipe.speaker,
        ...(recipe.ttsStyle ? { ttsStyle: recipe.ttsStyle } : {}),
        ...(nauseaStage ? { nauseaStage } : {}),
        cue: recipe.playCue === true ? recipe.cue : null,
        cueSequence: recipe.playCue === true ? recipe.cueSequence : null,
        textModels: recipe.textModels,
        ttsModels: recipe.ttsModels,
        ttsHedgeEnabled: recipe.ttsHedgeEnabled,
        ttsHedgeDelayMs: recipe.ttsHedgeDelayMs,
        ...(request.prepareOnly === true ? { prewarm: true } : {}),
        synthesizeAudio: recipe.audioEnabled === true
      };
      try {
        // Vorbereitete Ansage war vor einem Neustart schon zu hören: nicht noch einmal mit neuem Text beginnen.
        if (!(usePrepared && !request.prepareOnly && prepared?.streamed === true)) voiceService.request(voiceRequest);
      } catch (error) {
        if (!usePrepared || request.prepareOnly || error?.code !== 'effect_id_conflict') throw error;
        // A changed speaker, setting or departure context invalidates preloading.
        voiceService.cancel?.(preparedId, 'boarding_preload_stale');
        effectId = originalEffectId;
        voiceService.request({ ...voiceRequest, effectId, deferPlayback: false });
      }
      if (cue && !urgent) prepareTrainingLines(run);
      if (request.prepareOnly) {
        log(`MISSION_BOARDING_VOICE_PREWARM effect=${effectId}`);
        return completed(request, { voiceStatus: 'preparing', sideEffect: true });
      }
      if (sarHint && !isPlaybackAllowed()) {
        voiceService.cancel?.(effectId, 'sar_hint_stale');
        return completed(request, { voiceStatus: 'sar_hint_stale' });
      }
      if (usePrepared && effectId === preparedId) voiceService.activatePlayback?.(effectId);
      let generationTimer = null;
      let endMonitor = null;
      try {
        job = await Promise.race([
          voiceService.wait(effectId),
          ...(cancelAtMissionEnd ? [new Promise(resolve => {
            endMonitor = setInterval(() => {
              if (!isPlaybackAllowed()) {
                voiceService.cancel?.(effectId, 'mission_end');
                resolve({ status: 'cancelled', error: 'mission_end' });
              }
            }, 100);
          })] : []),
          new Promise(resolve => {
            generationTimer = setTimeout(() => resolve({ status: 'timeout', error: 'boarding_voice_timeout' }), generationTimeoutMs);
          })
        ]);
      } finally {
        if (generationTimer) clearTimeout(generationTimer);
        if (endMonitor) clearInterval(endMonitor);
      }
      if (job?.status === 'timeout') voiceService.cancel?.(effectId, 'boarding_voice_timeout');
    } catch (error) {
      log(`MISSION_BOARDING_VOICE_BEST_EFFORT effect=${effectId} reason=${error?.code || error?.message || error}`);
      return completed(request, {
        voiceStatus: error?.code || 'voice_request_failed',
        voiceOutcome: voiceOutcome(recipe, { status: 'warning', playback: 'not_played', error: error?.code || 'voice_request_failed' })
      });
    }
    if (urgent && job?.error === 'voice_outdated') return completed(request, { voiceStatus: 'training_outdated' });
    if (cancelAtMissionEnd) {
      if (!isPlaybackAllowed()) {
        voiceService.cancel?.(effectId, 'mission_end');
        return completed(request, { voiceStatus: 'mission_end' });
      }
      if (request.effect?.type === 'voice.poi' && job?.status === 'text_blocked') {
        log(`MISSION_POI_TEXT_PERSIST_ERROR effect=${effectId} error=${job.error}`);
        return { ok: false, status: 'pending', error: job.error, sideEffect: false };
      }
      if (request.effect?.type === 'voice.poi' && job?.status === 'ready' && job.text) {
        const recorded = await commitGeneratedText(request, job.text);
        if (!recorded.ok) {
          log(`MISSION_POI_TEXT_PERSIST_ERROR effect=${effectId} error=${recorded.error || recorded.status}`);
          // Playback stays deferred. Keep the effect pending so the same durable
          // VoiceService job can retry its text commit without regenerating it.
          return { ok: false, status: 'pending', error: recorded.error, sideEffect: false };
        }
      }
      voiceService.activatePlayback?.(effectId);
    }
    if (!isPlaybackAllowed()) {
      voiceService.cancel?.(effectId, 'mission_end');
      return completed(request, { voiceStatus: 'mission_end' });
    }
    if (job?.synthesizeAudio === false && job.audioAvailable !== true) recipe = { ...recipe, audioEnabled: false };
    // streamed ohne Ton: Vermerk nach einem Neustart, die Antwort war schon zu hören. Nicht neu sprechen, normal abschließen.
    if (!job || job.status !== 'ready' || (recipe.audioEnabled === true && job.audioAvailable !== true && job.streamed !== true)) {
      log(`MISSION_BOARDING_VOICE_BEST_EFFORT effect=${effectId} reason=${job?.error || job?.status || 'voice_generation_failed'}`);
      return completed(request, {
        voiceStatus: job?.error || job?.status || 'voice_generation_failed',
        voiceOutcome: voiceOutcome(recipe, { status: 'warning', playback: 'not_played', error: job?.error || 'voice_generation_failed',
          ...(request.effect?.type === 'voice.poi' || request.effect?.type === 'voice.bush' ? { text: job?.text || authorityManager.getExecutionSnapshot()?.state.effects
            .find(effect => effect.effectId === request.effect.effectId)?.payload.resolvedText || '' } : {}) })
      });
    }
    const sequenceAvailable = recipe.playCue === true && ['before', 'after'].some(stage => job.cueSequence?.[stage]?.some(cue => cue.audioAvailable));
    const environmentVoice = ['weather_preset','time_shift'].includes(recipe.kind);
    if (environmentVoice) log(`SIM_ENV_VOICE_TEXT data=${JSON.stringify({effectId,
      kind:recipe.kind,missionId:run.missionId,speaker:job.speaker?.name || recipe.speaker?.name || '',
      text:cleanString(job.text,4000),provider:job.provider,model:job.model})}`);
    const playbackEnabled = recipe.audioEnabled === true || sequenceAvailable;
    const candidates = playbackEnabled
      ? Math.max(0, Math.round(Number(getAudioPlaybackCandidates({ effects: sequenceAvailable })) || 0))
      : 0;
    let playback = { status: playbackEnabled ? (candidates > 0 ? 'pending' : 'no_audio_instance') : 'audio_disabled', completed: false };
    // Lange Texte (Feldtest 10.12.2026: Wetteransage mit 1804 Zeichen) sprechen laenger als die Grundzeit;
    // ein Abbruch nach 90 s schnitt die Ansage mitten im Satz ab. Rund 90 ms je Zeichen plus 20 s Puffer.
    const spokenChars = String(job.text || '').length;
    const effectivePlaybackTimeoutMs = Number(options.playbackTimeoutMs) > 0 ? playbackTimeoutMs
      : Math.min(300000, Math.max(playbackTimeoutMs, spokenChars * 90 + 20000));
    if (playbackEnabled && candidates > 0 && typeof voiceService.waitForPlayback === 'function') {
      if (typeof voiceService.waitForPlaybackClaim === 'function') {
        const claim = await voiceService.waitForPlaybackClaim(effectId, { timeoutMs: pilotReply ? replyClaimTimeoutMs : playbackClaimTimeoutMs });
        if (claim?.claimed === true) {
          // Abholen durch das Abspielgeraet plus Anlauf: spaetester Hoerbeginn.
          if (claim.status === 'claimed') spoken.heardFrom = Date.now() + 500;
          playback = claim.status === 'completed'
            ? { status: 'completed', completed: true, job: claim.job || null }
            : await voiceService.waitForPlayback(effectId, { timeoutMs: effectivePlaybackTimeoutMs });
          if (playback?.status === 'timeout') voiceService.cancel?.(effectId, 'boarding_voice_playback_timeout');
        } else {
          voiceService.cancel?.(effectId, 'boarding_voice_unclaimed');
          playback = { status: 'no_audio_claim', completed: false, job: claim?.job || null };
        }
      } else {
        playback = await voiceService.waitForPlayback(effectId, { timeoutMs: effectivePlaybackTimeoutMs });
      }
    }
    if (urgent && (playback.job?.error === 'voice_outdated' || playback.status === 'no_audio_claim' && outdated())) return completed(request, { voiceStatus: 'training_outdated' });
    // Von einer Sofortansage beendet: kein Fehler, aber auch nicht ganz gehört.
    if (playback.status === 'released' && playback.job?.interrupted === true) playback = { ...playback, status: 'interrupted' };
    if (environmentVoice) log(`SIM_ENV_VOICE_PLAYBACK data=${JSON.stringify({effectId,
      kind:recipe.kind,stage:'result',status:playback.status,candidates,
      clientId:playback.job?.playback?.ownerClientId || null})}`);
    // Ohne Ton steht die Antwort als Text da.
    spoken.heard = playback.status === 'completed' || playback.status === 'audio_disabled';
    log(`MISSION_BOARDING_VOICE_COMPLETE effect=${effectId} job=${job.status} playback=${playback.status} candidates=${candidates}`);
    return completed(request, {
      sideEffect: true,
      voiceStatus: playback.status,
      voiceOutcome: voiceOutcome(recipe, {
        status: ['timeout', 'no_audio_claim', 'released', 'failed', 'cancelled', 'expired'].includes(playback.status) ? 'warning' : 'ok',
        text: job.text,
        paxActions: job.paxActions,
        speaker: job.speaker,
        provider: job.provider,
        textModel: job.textModel,
        model: job.model,
        voiceName: job.voiceName,
        playback: playback.status,
        error: playback.status === 'timeout'
          ? 'voice_playback_timeout'
          : (playback.status === 'no_audio_claim' ? 'voice_playback_unclaimed'
            : (playback.status === 'released' ? 'voice_playback_failed' : null))
      }),
      voiceJob: {
        effectId: job.effectId,
        text: job.text,
        speaker: job.speaker,
        provider: job.provider,
        textModel: job.textModel,
        model: job.model,
        voiceName: job.voiceName,
        playback: playback.status
      }
    });
  };

  return Object.freeze({ dispatch, prepare: async request => {
    const result = await dispatch({ ...request, prepareOnly: true, effect: request.effect?.type === 'voice.flight' && request.effect.payload?.kind === 'bush_story' ? request.effect : { type: 'voice.boarding' } });
    const run = authorityManager.getActiveRun({ includeBundle: true });
    prepareTrainingLines(run);
    const poi = run?.resumeBundle?.executionPoiRecipe;
    if (poi?.sarScenario?.schema === 'sar-search.v2' && !poi.sarSearchV3 && poi.sarScenario.truth === 'incident') {
      const hint = require('../mission-sar-search-core.js').hint(poi.sarScenario);
      const cue = require('./tracker-mission-sar-search-task.js').voices(poi.voiceContext, [hint], Date.now())[0];
      await dispatch({ ...request, prepareOnly: true, effect: { type: 'voice.poi', payload: cue } });
    }
    return result;
  } });
}

module.exports = { createTrackerMissionBoardingVoice };
