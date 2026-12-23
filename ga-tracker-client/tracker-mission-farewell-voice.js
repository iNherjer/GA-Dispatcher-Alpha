'use strict';

const bushNarrativeCore = require('../mission-bush-narrative-core.js');
const paxIntentCore = require('../mission-pax-intent-core.js');
const nauseaCore = require('./tracker-pax-nausea-core.js');
const routeVoiceCore = require('../mission-route-voice-core.js');
const { missionVoiceScope, createMissionVoiceScopeGuard } = require('./tracker-mission-voice-scope.js');
const farewellVoiceCore = require('../mission-farewell-voice-core.js');
const poiVoiceCore = require('../mission-poi-voice-core.js');
const training = require('./tracker-mission-training-runtime.js');
const { farewellHintFor } = require('./tracker-mission-landing-voice-core.js');

function cleanString(value, maxLength = 180) {
  return String(value || '').trim().slice(0, maxLength);
}

function preloadEffectId(runId) {
  const safeRunId = cleanString(runId, 130).replace(/[^A-Za-z0-9._:-]+/g, '-');
  return `prewarm:${safeRunId || 'run'}:farewell`;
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
    kind: 'farewell',
    status: cleanString(values.status, 40) || 'ok',
    text: cleanString(values.text || recipe?.text || recipe?.fallbackText, 4000),
    speaker: farewellVoiceCore.normalizeSpeaker(values.speaker || recipe?.speaker),
    provider: cleanString(values.provider, 40),
    textModel: cleanString(values.textModel, 100),
    model: cleanString(values.model, 100),
    voiceName: cleanString(values.voiceName, 80),
    playback: cleanString(values.playback, 80) || null,
    error: cleanString(values.error, 180) || null
  };
}

// What a touchdown-prewarmed APT passenger farewell must still agree with at deboarding. Exact
// numbers, live weather and speech that finished during taxi are not material; outcome, landing
// band, motion highlights, speaker and audio are. null = compare the full prompt (training, POI).
function farewellMaterialKey(run, request, recipe, landingHint) {
  const effectPlan = object(object(object(run?.resumeBundle?.executionEffectPlan).effects)['voice.farewell']);
  if (run?.executionRecipe !== 'apt' || effectPlan.trainingContextRef === true || effectPlan.poiContextRef === true || !recipe) return null;
  const dynamic = object(request?.farewellDynamicContext);
  const record = object(dynamic.record);
  const cargo = object(dynamic.cargoOutcome);
  return JSON.stringify({
    failed: dynamic.missionFailed === true || cargo.failed === true || record.missionFailed === true,
    fixedText: !!recipe.text && !recipe.prompt,
    audio: recipe.audioEnabled === true,
    cue: recipe.playCue === true,
    speaker: cleanString(recipe.speaker?.name, 80),
    landing: cleanString(landingHint ?? record.landingHint, 300),
    highG: Number(record.maxGForce || 1) > 1.6,
    steepBank: Math.abs(Number(record.maxBankDeg || 0)) > 34,
    steepDescent: Number(record.maxDescentFpm || 0) <= -1500,
    simulated: record.simulated === true
  });
}

function createTrackerMissionFarewellVoice(options = {}) {
  const authorityManager = options.authorityManager;
  const voiceService = options.voiceService;
  const getAudioSettings = typeof options.getAudioSettings === 'function' ? options.getAudioSettings : () => null;
  const getAudioPlaybackCandidates = typeof options.getAudioPlaybackCandidates === 'function'
    ? options.getAudioPlaybackCandidates
    : () => 0;
  const log = typeof options.log === 'function' ? options.log : () => {};
  // Logbook: the passenger's actual farewell words (flight-logbook note next to the track).
  const onSpoken = typeof options.onSpoken === 'function' ? options.onSpoken : () => {};
  const playbackClaimTimeoutMs = Math.max(250, Math.min(30000, Number(options.playbackClaimTimeoutMs) || 15000));
  const playbackTimeoutMs = Math.max(1000, Math.min(180000, Number(options.playbackTimeoutMs) || 90000));
  const generationTimeoutMs = Math.max(1000, Math.min(180000, Number(options.generationTimeoutMs) || 75000));
  if (!authorityManager || typeof authorityManager.getActiveRun !== 'function') {
    throw new TypeError('mission_farewell_voice_authority_manager_required');
  }

  const resolveRecipeSource = (request, run) => {
    const plan = object(run.resumeBundle?.executionEffectPlan);
    const effectPlan = object(object(plan.effects)['voice.farewell']);
    const trainingContext = effectPlan.trainingContextRef === true ? run.resumeBundle?.executionTrainingRecipe?.voiceContext : null;
    const poiContext = effectPlan.poiContextRef === true ? run.resumeBundle?.executionPoiRecipe?.voiceContext : null;
    if (trainingContext) {
      const dynamic = object(request.farewellDynamicContext);
      const trainingState = authorityManager.getExecutionSnapshot?.()?.state?.trainingTask?.state;
      const rendered = poiVoiceCore.renderTrainingFarewell(trainingContext, {
        ...dynamic,
        trainingSummary: dynamic.trainingSummary || training.summary(trainingState?.flight),
        trainingProcedureSummary: dynamic.trainingProcedureSummary || trainingState?.progress
      });
      return farewellVoiceCore.createRecipe({ ...trainingContext, ...rendered, enabled: true,
        speaker: trainingContext.trainingSpeaker || trainingContext.speaker,
        playCue: trainingContext.farewellCueId !== 'none', cueId: trainingContext.farewellCueId || 'deboarding_pax' });
    }
    if (run.executionRecipe === 'poi' && poiContext && !poiVoiceCore.validateContext(poiContext, run.missionId)) {
      const dynamic = request.farewellDynamicContext || {};
      const rendered = poiVoiceCore.renderFarewell(poiContext, { ...dynamic,
        weatherMismatchHint: farewellVoiceCore.weatherMismatchHint({ ...poiContext, briefingWeather: poiContext.briefingWeather || {} }, dynamic.liveWeather) },
        authorityManager.getExecutionSnapshot?.()?.state?.voice?.poiMemory);
      return farewellVoiceCore.createRecipe({ ...poiContext, ...rendered, enabled: true,
        playCue: poiContext.farewellCueId !== 'none', cueId: poiContext.farewellCueId || 'deboarding_pax' });
    }
    const chapterHint=bushNarrativeCore.continuityHint(object(object(plan.effects)['voice.approach']).context?.bushNarrative,authorityManager.getExecutionSnapshot?.()?.state?.voice?.bushChapters);
    const authorityContext = farewellVoiceCore.normalizeContext(request.farewellContext)
      || farewellVoiceCore.normalizeContext(effectPlan.context);
    if(authorityContext&&chapterHint)authorityContext.baseContext += chapterHint;
    const bushSourceBasis=object(object(plan.effects)['voice.approach']).context?.bushSourceBasis;
    if(authorityContext&&bushSourceBasis?.schema==='bush-source-basis.v1')authorityContext.baseContext += bushNarrativeCore.sourcePrompt({bushSourceBasis});
    return (authorityContext
        ? farewellVoiceCore.createRecipeFromContext({ ...authorityContext, weatherMismatchAlreadyUsed: authorityContext.weatherMismatchAlreadyUsed || (authorityManager.getExecutionSnapshot?.()?.state?.voice?.boarding?.weatherMismatchUsed === true || authorityManager.getExecutionSnapshot?.()?.state?.voice?.bush?.weatherMismatchUsed === true) }, request.farewellDynamicContext)
        : null)
      || farewellVoiceCore.normalizeRecipe(request.farewellRecipe)
      || farewellVoiceCore.normalizeRecipe(effectPlan.recipe);
  };

  const resolveRecipe = (request, run) => {
    let recipe = resolveRecipeSource(request, run);
    const settings = getAudioSettings();
    if (recipe && (recipe.taskDomain === 'club_utility' || recipe.speaker?.taskDomain === 'club_utility' || ['charter-idea.v1','sightseeing-idea.v1','apt-news-idea.v1'].includes(recipe.speaker?.narrativeSchema))) recipe = {
      ...recipe, prompt: routeVoiceCore.conversationPrompt(recipe.prompt,
        authorityManager.getExecutionSnapshot?.()?.state?.voice?.clubHistory)
    };
    if (recipe && (recipe.taskDomain === 'private_return' || recipe.speaker?.taskDomain === 'private_return')) recipe = {
      ...recipe, prompt: routeVoiceCore.conversationPrompt(recipe.prompt,
        authorityManager.getExecutionSnapshot?.()?.state?.voice?.privateReturnHistory)
    };
    // Befinden aus den Flugbewegungen (User 09.12.2026): beim Abschied klingt durch, wie der Flug sich angefuehlt hat.
    if (recipe?.prompt && String(recipe.speaker?.roleProfile || '').toLowerCase() !== 'instructor_calm_precise_v1') {
      const comfort = authorityManager.getExecutionRuntimeContext?.({ missionId: run?.missionId, runId: run?.runId })?.comfort?.summary;
      const prompt = paxIntentCore.withComfort(recipe.prompt, comfort, 'moment');
      if (prompt !== recipe.prompt) recipe = { ...recipe, prompt };
      const nauseaStage = nauseaCore.voiceStage(authorityManager.getExecutionRuntimeContext?.({ missionId: run?.missionId, runId: run?.runId })?.comfort?.nausea);
      if (nauseaStage) recipe = { ...recipe, nauseaStage };
    }
    return recipe && settings ? { ...recipe, audioEnabled: settings.enabled && settings.paxEnabled, playCue: recipe.playCue && settings.effectsEnabled } : recipe;
  };

  const prewarmKeys = new Map();
  const scopeAllowed = createMissionVoiceScopeGuard(authorityManager);
  const voiceRequest = (effectId, recipe, deferPlayback = false, scope = null, prewarm = false) => ({
    missionScope: scope, isPlaybackAllowed: () => scopeAllowed(scope),
    effectId,
    kind: 'farewell',
    text: recipe.text,
    prompt: recipe.prompt,
    fallbackText: recipe.fallbackText,
    taskDomain: recipe.taskDomain,
    speaker: recipe.speaker,
    ...(recipe.nauseaStage ? { nauseaStage: recipe.nauseaStage } : {}),
    cue: recipe.playCue === true ? recipe.cue : null,
    textModels: recipe.textModels,
    ttsModels: recipe.ttsModels,
    ttsHedgeEnabled: recipe.ttsHedgeEnabled,
    ttsHedgeDelayMs: recipe.ttsHedgeDelayMs,
    synthesizeAudio: recipe.audioEnabled === true,
    deferPlayback, ...(prewarm ? { prewarm: true } : {})
  });

  const prepare = (request = {}) => {
    const run = authorityManager.getActiveRun({ includeBundle: true });
    if (!run?.missionId || !run?.runId || run.executionAuthority !== 'tracker') {
      return { ok: false, status: 'blocked', error: 'mission_execution_authority_web', sideEffect: false };
    }
    if (cleanString(request.missionId) !== cleanString(run.missionId)
        || cleanString(request.runId, 220) !== cleanString(run.runId, 220)) {
      return { ok: false, status: 'blocked', error: 'mission_run_conflict', sideEffect: false };
    }
    if (request.farewellDynamicContext?.error) return { ok: true, status: 'pending', sideEffect: false, error: request.farewellDynamicContext.error };
    // SAR/fire watch: the end summary joins the prompt only at deboarding; prewarming would be paid twice.
    if (request.farewellDynamicContext?.summaryAtDeboarding === true) {
      log(`MISSION_FAREWELL_VOICE_PREWARM_SKIPPED run=${run.runId} reason=summary_at_deboarding`);
      return { ok: true, status: 'skipped', sideEffect: false, reason: 'summary_at_deboarding' };
    }
    const recipe = resolveRecipe(request, run);
    if (!recipe || recipe.missionId && recipe.missionId !== run.missionId || recipe.enabled !== true
        || (!recipe.prompt && !recipe.text && !recipe.fallbackText)) {
      return { ok: true, status: 'skipped', sideEffect: false };
    }
    if (!voiceService || voiceService.publicState?.().configured !== true) {
      return { ok: true, status: 'voice_not_configured', sideEffect: false };
    }
    const effectId = preloadEffectId(run.runId);
    const materialKey = farewellMaterialKey(run, request, recipe);
    const prepareJob = () => voiceService.request(voiceRequest(effectId, recipe, true, missionVoiceScope(request), true));
    try {
      let job;
      try { job = prepareJob(); } catch (error) {
        if (error?.code !== 'effect_id_conflict') throw error;
        // Noch eine Landung nach der Vorbereitung: Gilt sie nicht mehr, jetzt erneuern statt erst beim Aussteigen.
        if (materialKey && prewarmKeys.get(run.runId) === materialKey) return { ok: true, status: 'kept', sideEffect: false, effectId };
        voiceService.cancel?.(effectId, 'farewell_preload_stale');
        job = prepareJob();
      }
      if (materialKey) prewarmKeys.set(run.runId, materialKey); else prewarmKeys.delete(run.runId);
      log(`MISSION_FAREWELL_VOICE_PREWARM effect=${effectId} status=${job?.status || 'pending'}`);
      return { ok: true, status: job?.status || 'pending', sideEffect: true, effectId };
    } catch (error) {
      log(`MISSION_FAREWELL_VOICE_PREWARM_ERROR effect=${effectId} reason=${error?.code || error?.message || error}`);
      return { ok: true, status: error?.code || 'voice_request_failed', sideEffect: false };
    }
  };

  const dispatch = async (request = {}) => {
    const effectId = cleanString(request?.effect?.effectId || request.commandId, 220);
    const run = authorityManager.getActiveRun({ includeBundle: true });
    if (!run?.missionId || !run?.runId) return completed(request, { voiceStatus: 'no_active_run' });
    if (run.executionAuthority !== 'tracker') return completed(request, { voiceStatus: 'web_authority' });
    if (cleanString(request.missionId) !== cleanString(run.missionId)
        || cleanString(request.runId, 220) !== cleanString(run.runId, 220)) {
      return { ok: false, status: 'blocked', error: 'mission_run_conflict', terminal: false, sideEffect: false, commandId: effectId };
    }
    if (request.farewellDynamicContext?.error) return { ok: true, status: 'pending', sideEffect: false, error: request.farewellDynamicContext.error };
    let recipe = resolveRecipe(request, run);
    if (!recipe || (recipe.missionId && recipe.missionId !== run.missionId)) {
      log(`MISSION_FAREWELL_VOICE_FALLBACK effect=${effectId} reason=recipe_missing`);
      return completed(request, {
        voiceStatus: 'recipe_missing',
        voiceOutcome: voiceOutcome(null, { status: 'warning', playback: 'not_played', error: 'farewell_recipe_missing' })
      });
    }
    if (recipe.enabled !== true || (!recipe.prompt && !recipe.text && !recipe.fallbackText)) {
      log(`MISSION_FAREWELL_VOICE_SKIPPED effect=${effectId} reason=${recipe.skipReason || 'disabled'}`);
      return completed(request, {
        voiceStatus: recipe.skipReason || 'disabled',
        voiceOutcome: voiceOutcome(recipe, { status: 'skipped', playback: recipe.skipReason || 'disabled' })
      });
    }
    if (!voiceService || voiceService.publicState?.().configured !== true) {
      log(`MISSION_FAREWELL_VOICE_BEST_EFFORT effect=${effectId} reason=voice_not_configured`);
      return completed(request, {
        voiceStatus: 'voice_not_configured',
        voiceOutcome: voiceOutcome(recipe, { status: 'warning', playback: 'not_played', error: 'voice_not_configured' })
      });
    }
    let job;
    let voiceEffectId = effectId;
    try {
      const preparedEffectId = preloadEffectId(run.runId);
      // Schon vor einem Neustart neu erzeugt: dieselbe Ansage fortsetzen, nicht noch einmal sprechen.
      const earlier = voiceService.get?.(effectId);
      if (earlier && ['pending', 'ready'].includes(earlier.status) && (!recipe.audioEnabled || earlier.audioAvailable || earlier.streamed === true)) {
        log(`MISSION_FAREWELL_VOICE_RESUMED effect=${effectId} status=${earlier.status}`);
      } else try {
        const prepared = voiceService.get?.(preparedEffectId);
        // streamed ohne Ton: Der Abschied war vor einem Neustart schon zu hören. Nicht neu sprechen, normal abschließen.
        const heard = prepared?.status === 'ready' && prepared.streamed === true;
        const needsAudio = prepared?.status === 'ready' && recipe.audioEnabled && !prepared.audioAvailable && !heard;
        // Vorbereitet, als der Landungskommentar noch anstand: gilt auch, wenn er dann ausfiel, denn sie urteilt nicht.
        const stage = object(object(request.farewellDynamicContext).record).landingStage;
        const materialKeys = [undefined, ...(stage ? [farewellHintFor(stage, true)] : [])].map(hint => farewellMaterialKey(run, request, recipe, hint)).filter(Boolean);
        if (heard || materialKeys.includes(prewarmKeys.get(run.runId)) && !needsAudio
            && ['pending', 'ready'].includes(prepared?.status)) {
          // Same outcome and landing as at touchdown: play the prepared farewell without regenerating.
          log(`MISSION_FAREWELL_VOICE_PREWARM_REUSED effect=${preparedEffectId} status=${prepared.status}`);
        } else {
          // Re-request with the current recipe: the service deduplicates identical
          // content, but rejects a stale preload after cargo/outcome changes.
          if (needsAudio) voiceService.cancel?.(preparedEffectId, 'audio_enabled_after_preload');
          if (prepared && !['pending', 'ready'].includes(prepared.status)) {
            throw Object.assign(new Error('farewell_preload_unavailable'), { code: 'effect_id_conflict' });
          }
          voiceService.request(voiceRequest(preparedEffectId, recipe, true, missionVoiceScope(request)));
        }
        prewarmKeys.delete(run.runId);
        voiceEffectId = preparedEffectId;
        voiceService.activatePlayback?.(voiceEffectId);
      } catch (preloadError) {
        log(`MISSION_FAREWELL_VOICE_PREWARM_MISS effect=${preparedEffectId} reason=${preloadError?.code || preloadError?.message}`);
        if (preloadError?.code === 'effect_id_conflict') voiceService.cancel?.(preparedEffectId, 'farewell_preload_stale');
        voiceEffectId = effectId;
        voiceService.request(voiceRequest(effectId, recipe, false, missionVoiceScope(request)));
      }
      let generationTimer = null;
      try {
        job = await Promise.race([
          voiceService.wait(voiceEffectId),
          new Promise(resolve => {
            generationTimer = setTimeout(() => resolve({ status: 'timeout', error: 'farewell_voice_timeout' }), generationTimeoutMs);
          })
        ]);
      } finally {
        if (generationTimer) clearTimeout(generationTimer);
      }
      if (job?.status === 'timeout') voiceService.cancel?.(voiceEffectId, 'farewell_voice_timeout');
    } catch (error) {
      log(`MISSION_FAREWELL_VOICE_BEST_EFFORT effect=${effectId} reason=${error?.code || error?.message || error}`);
      return completed(request, {
        voiceStatus: error?.code || 'voice_request_failed',
        voiceOutcome: voiceOutcome(recipe, { status: 'warning', playback: 'not_played', error: error?.code || 'voice_request_failed' })
      });
    }
    if (!scopeAllowed(missionVoiceScope(request))) {
      voiceService.cancel?.(voiceEffectId, 'mission_end');
      return completed(request, { voiceStatus: 'mission_end' });
    }
    if (job?.synthesizeAudio === false && job.audioAvailable !== true) recipe = { ...recipe, audioEnabled: false };
    if (!job || job.status !== 'ready' || (recipe.audioEnabled === true && job.audioAvailable !== true && job.streamed !== true)) {
      log(`MISSION_FAREWELL_VOICE_BEST_EFFORT effect=${effectId} reason=${job?.error || job?.status || 'voice_generation_failed'}`);
      return completed(request, {
        voiceStatus: job?.error || job?.status || 'voice_generation_failed',
        voiceOutcome: voiceOutcome(recipe, { status: 'warning', playback: 'not_played', error: job?.error || 'voice_generation_failed' })
      });
    }
    const candidates = recipe.audioEnabled === true
      ? Math.max(0, Math.round(Number(getAudioPlaybackCandidates()) || 0))
      : 0;
    let playback = { status: recipe.audioEnabled === true ? (candidates > 0 ? 'pending' : 'no_audio_instance') : 'audio_disabled', completed: false };
    if (recipe.audioEnabled === true && candidates > 0 && typeof voiceService.waitForPlayback === 'function') {
      if (typeof voiceService.waitForPlaybackClaim === 'function') {
        const claim = await voiceService.waitForPlaybackClaim(voiceEffectId, { timeoutMs: playbackClaimTimeoutMs });
        if (claim?.claimed === true) {
          playback = claim.status === 'completed'
            ? { status: 'completed', completed: true, job: claim.job || null }
            : await voiceService.waitForPlayback(voiceEffectId, { timeoutMs: playbackTimeoutMs });
          if (playback?.status === 'timeout') voiceService.cancel?.(voiceEffectId, 'farewell_voice_playback_timeout');
        } else {
          voiceService.cancel?.(voiceEffectId, 'farewell_voice_unclaimed');
          playback = { status: 'no_audio_claim', completed: false, job: claim?.job || null };
        }
      } else {
        playback = await voiceService.waitForPlayback(voiceEffectId, { timeoutMs: playbackTimeoutMs });
      }
    }
    log(`MISSION_FAREWELL_VOICE_COMPLETE effect=${effectId} job=${job.status} playback=${playback.status} candidates=${candidates}`);
    if (cleanString(job.text, 4000)) {
      try {
        onSpoken({ missionId: run.missionId, runId: run.runId, text: cleanString(job.text, 2000),
          speaker: cleanString(farewellVoiceCore.normalizeSpeaker(job.speaker || recipe.speaker).name, 120),
          role: cleanString(farewellVoiceCore.normalizeSpeaker(job.speaker || recipe.speaker).role, 160),
          playback: cleanString(playback.status, 40) });
      } catch (error) { log(`MISSION_FAREWELL_NOTE_ERROR error=${error?.message || error}`); }
    }
    return completed(request, {
      sideEffect: true,
      voiceStatus: playback.status,
      voiceOutcome: voiceOutcome(recipe, {
        status: ['timeout', 'no_audio_claim', 'released', 'failed', 'cancelled', 'expired'].includes(playback.status) ? 'warning' : 'ok',
        text: job.text,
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
      })
    });
  };

  dispatch.prepare = prepare;
  return Object.freeze({ dispatch, prepare });
}

module.exports = { createTrackerMissionFarewellVoice, farewellMaterialKey };
