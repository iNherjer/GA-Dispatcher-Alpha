'use strict';

// Only mission audio carries this scope. Navigation warnings remain independent.
function normalizeMissionVoiceScope(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const missionId = String(raw.missionId || '').trim();
  const runId = String(raw.runId || '').trim();
  if (!missionId || missionId.length > 180 || !runId || runId.length > 220
      || !['run', 'flight', 'poi', 'bush'].includes(raw.policy)) return null;
  return { missionId, runId, policy: raw.policy,
    ...(raw.allowInactive === true ? { allowInactive: true } : {}),
    ...(raw.aptTraining === true ? { aptTraining: true } : {}),
    ...(raw.trainingScope ? { trainingScope: String(raw.trainingScope).slice(0, 100) } : {}),
    ...(raw.fireSearchHint === true ? { fireSearchHint: true } : {}),
    ...(raw.sarSearchHint === true ? { sarSearchHint: true } : {}),
    ...(raw.sarV3 === true ? { sarV3: true } : {}),
    ...(Number.isFinite(Number(raw.expiresAt)) && Number(raw.expiresAt) > 0 ? { expiresAt: Number(raw.expiresAt) } : {}) };
}

function missionVoiceScope(request, policy = 'run') {
  const payload = request.effect?.payload || {};
  return normalizeMissionVoiceScope({ missionId: request.missionId, runId: request.runId, policy,
    // Sitzender Pax vor dem Start: freie Frage und faellige Aufgabe (v706).
    allowInactive: (policy === 'poi' && !!payload.action)
      || (policy === 'flight' && payload.kind === 'pax_query' && ['pax_free_question', 'pax_task_due'].includes(payload.action)),
    aptTraining: payload.aptTraining,
    trainingScope: payload.trainingScope, fireSearchHint: payload.fireSearchHint,
    sarSearchHint: payload.sarSearchHint, sarV3: payload.sarV3, expiresAt: payload.expiresAt });
}

const SAR_SPEAKING_MS = 60000;
function createMissionVoiceScopeGuard(authorityManager) {
  return scope => {
    const run = authorityManager.getActiveRun();
    if (!scope || !run || run.executionAuthority !== 'tracker'
        || run.missionId !== scope.missionId || run.runId !== scope.runId) return false;
    // Boarding, cargo and compliance can speak before takeoff; Farewell can
    // speak during closing. Their lifetime is the owning run, not flags.active.
    if (scope.policy === 'run') return true;
    const current = authorityManager.getExecutionSnapshot?.();
    if (!current || current.runId !== scope.runId) return false;
    if (scope.policy === 'poi' && !(current.recipe === 'poi' && authorityManager.supportsExecutionRecipe?.('poi')
        || current.recipe === 'apt' && scope.aptTraining && current.state.trainingTask)) return false;
    if (scope.policy === 'bush' && (current.recipe !== 'apt' || current.state.bushTask?.kind !== 'pickup_return')) return false;
    if (scope.trainingScope) {
      const state = (current.state.trainingTask?.state || current.state.poiTask?.trainingState)?.checkpoint?.procedureState?.activeState;
      if (!state || `${state.activeIndex}:${state.exercises[state.activeIndex]?.attempts || 0}:${state.active?.phase || 'preparation'}` !== scope.trainingScope) return false;
    }
    if ((scope.fireSearchHint || scope.sarSearchHint) && Date.now() > Number(scope.expiresAt || 0)) return false;
    // Den Verfall vor dem ersten Ton prüft der Dispatcher. Hier endet nur, was nach einem Neustart weit zu spät käme.
    if (scope.sarV3 && Date.now() > Number(scope.expiresAt || 0) + SAR_SPEAKING_MS) return false;
    if (scope.fireSearchHint && ['smoke_confirmed', 'assessment_complete', 'false_alarm_rtb'].includes(current.state.poiTask?.fireState?.scenario?.state)) return false;
    if (scope.sarSearchHint && (current.state.poiTask?.sarSearchState?.found || current.state.poiTask?.sarSearchState?.complete)) return false;
    return (current.state.flags.active === true || scope.allowInactive === true)
      && !current.state.flags.closingPending && !current.state.flags.farewellStarted
      && !current.state.flags.farewellCompleted && !current.state.flags.unloadConfirmed
      && current.state.phase !== 'closing';
  };
}

// Spoken language of the active mission: 'en' only when the Web wrote it in English
// (currentMissionData.outputLanguage); a line for another run or no mission stays German.
function createMissionVoiceLanguage(authorityManager) {
  return scope => {
    const read = authorityManager.getActiveRunView || authorityManager.getActiveRun;
    const run = typeof read === 'function' ? read.call(authorityManager, { includeBundle: true }) : null;
    if (!run || (scope && scope.missionId !== run.missionId)) return 'de';
    const state = run.resumeBundle?.missionState || {};
    return (state.currentMissionData || state).outputLanguage === 'en' ? 'en' : 'de';
  };
}

module.exports = { normalizeMissionVoiceScope, missionVoiceScope, createMissionVoiceScopeGuard, createMissionVoiceLanguage };
