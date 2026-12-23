import { extractOriginalFunction } from './extract-original-function.mjs';
import fs from 'node:fs';
const source = fs.readFileSync(new URL('../passenger-voice.js', import.meta.url), 'utf8');
export const promptNames = ['_poiEntryPrompt', '_poiInSightPrompt', '_poiAltComplaintPrompt',
  '_poiAltCorrectedPrompt', '_poiSatisfiedPrompt', '_poiAbortPrompt', '_poiMissingCargoAbortPrompt'];
export const helperNames = ['_poiMemoryCompact', '_capturePoiNarrativeMemory', '_poiNoRepeatHint',
  '_poiNarrativeMemoryText', '_poiMemoryHasCue', '_factKeywords', '_poiMemoryHasSimilarFact',
  '_getPoiInspectionOutcome', '_inspectionEntryHint', '_inspectionResultHint', '_professionalTaskHint',
  '_domainDriftGuard', '_targetFactHint', '_paxMemoryMentionsLandmark', '_paxApproachLandmarkCueLine',
  '_paxCardinalGerman', '_precipitationObservation', '_weatherContext', '_professionalLandingToneHint', '_getSarSearchOutcome', '_sarResultHint', '_poiManualReportSubject', '_poiManualFoundPrompt', '_poiManualNotFoundPrompt', '_poiManualFoundFallback', '_poiManualNotFoundFallback'];
export const knowledgeNames = ['_poiKnowledgeCleanFactText', '_poiKnowledgeContextIdentity', '_poiKnowledgeSyncContext', '_poiKnowledgeFactCandidates', '_poiKnowledgeFactKey', '_poiKnowledgeStageScore', '_poiKnowledgeStageMinIndex', '_poiKnowledgeFactHint', '_poiKnowledgeRichFactCount', '_poiKnowledgeFactSequenceHint', '_poiKnowledgeManualFactCandidates', '_poiKnowledgeTellMoreAvailable', '_poiKnowledgeFreshFactCount', '_poiKnowledgeManualFactClip', '_poiKnowledgeNextManualFact', '_poiKnowledgeTargetName'];
const actionNames = ['_missionActionContext', '_missionVectorText', '_missionOrientationFactLine', '_missionStatusFacts', '_paxNearLandmarkOrientationLine', '_poiMissionStatusAction', '_poiMissionOrientationAction'];
const surveyNames = ['_surveyPatternActiveSpec', '_surveyPatternSnapshot', '_surveyPatternProgressSummary',
  '_surveyPatternStatusText', '_surveyPatternOrientationText', '_surveyPatternStaticClipKey',
  '_surveyPatternVoiceText', '_surveyPatternEventKind'];
const chainNames = ['_hashStable', '_paxSeededInt', '_poiChainActiveSpec', '_poiChainSnapshot', '_poiChainProgressSummary', '_poiChainStatusText', '_poiChainOrientationText', '_poiChainAudioKey', '_poiChainPickText', '_poiChainPointLabel', '_poiChainPointFindingText', '_poiChainNarrativeText', '_poiChainVoiceText', '_poiChainPhotoSoundOptions', '_poiChainEventSoundOptions', '_poiChainEventKind', '_handlePoiChainEvents'];
const farewellNames = ['_fireCompletionSummary','_trainingFlownExercises','_trainingProcedureDebriefLine','_trainingDebriefFallback','_farewellPrompt', '_failedMissionFarewellFallback', '_farewellPreparedContext'];
const bushReconNames = ['_activeBushReconOutcome', '_bushReconOutcomeHintLine'];
export function extract(name, text = source) { return extractOriginalFunction(text, name); }
const header = `// Generated from original passenger-voice.js functions by tools/generate-poi-voice-core.mjs.
// Do not hand-edit prompt text or rules; update the App source and verify parity.
(function(root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./mission-poi-task-core.js') : root.GAMissionPoiTaskCore);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GAMissionPoiVoiceCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function(taskCore) {
'use strict';
const CONTEXT_SCHEMA = 'ga.mission-poi-voice-context.v1';
const DOMAINS = Object.freeze(['media_photo', 'inspection_infra', 'news_coverage', 'science_bio', 'science_geo', 'science_general', 'sightseeing_tour', 'historian_guided_tour', 'poi_learning_guide', 'mapping_survey', 'infra_chain_recon', 'fire_watch', 'search_and_rescue', 'training', 'club_training_basic', 'club_training_advanced']);
const PROMPTS = Object.freeze(${JSON.stringify(promptNames)});
const clone = value => JSON.parse(JSON.stringify(value));
function normalizeMemory(value = {}) {
  return { pre: String(value?.pre || '').slice(0, 180), entry: String(value?.entry || '').slice(0, 180),
    done: String(value?.done || '').slice(0, 180), inspectionOutcome: String(value?.inspectionOutcome || '').slice(0, 40) || null,
    ...(['found', 'not_found'].includes(value?.sarSearchOutcome) ? {sarSearchOutcome:value.sarSearchOutcome} : {}),
    ...(Array.isArray(value?.knowledgeManual) && value.knowledgeManual.length ? { knowledgeManual: value.knowledgeManual.filter(x => typeof x === 'string').slice(-512) } : {}),
    ...(value?.knowledgeSpoken ? { knowledgeSpoken: String(value.knowledgeSpoken).slice(-4000) } : {}) };
}
function validateContext(context, missionId = context?.missionId) {
  if (context?.schema !== CONTEXT_SCHEMA || context.version !== 1 || !missionId || context.missionId !== missionId)
    return 'poi_voice_context_identity_invalid';
  if (!DOMAINS.includes(context.taskDomain) || typeof context.strict !== 'boolean'
      || !context.passenger || Array.isArray(context.passenger) || typeof context.baseContext !== 'string' || !context.baseContext.trim()
      || typeof context.audioEnabled !== 'boolean') return 'poi_voice_context_invalid';
  const bush = context.bush;
  const bushRecon = bush?.profileId === 'bush_recon_return'
      && bush.targetMode === 'area_then_return' && bush.completionMode === 'return_home'
      && bush.requiresReturnHome === true && context.taskDomain === 'inspection_infra';
  if ((bush && !bushRecon) || context.passenger.sarHeli
      || (context.passenger.bush && (!bushRecon || context.passenger.bush.profileId !== 'bush_recon_return')))
    return 'poi_voice_specialized_context_not_migrated';
  if (bushRecon && context.missionData?.bush && JSON.stringify(context.missionData.bush) !== JSON.stringify(bush))
    return 'poi_voice_bush_context_mismatch';
  if (context.bushReconOutcome && (!bushRecon || context.bushReconOutcome.schema !== 'ga.bushReconOutcome.v1'
      || !['all_clear','monitor_only','minor_service','technician_needed'].includes(context.bushReconOutcome.outcome)
      || context.bushReconOutcome.hiddenFromWriter !== true)) return 'poi_voice_bush_outcome_invalid';
  if (['trainingPlan','trainingProcedure','trainingRecipe'].some(key => context.passenger[key]) && !['training','club_training_basic','club_training_advanced'].includes(context.taskDomain)) return 'poi_voice_specialized_context_not_migrated';
  if (context.passenger.poiChain && context.taskDomain !== 'infra_chain_recon') return 'poi_voice_specialized_context_not_migrated';
  if (context.passenger.surveyPattern && context.taskDomain !== 'mapping_survey') return 'poi_voice_specialized_context_not_migrated';
  try {
    if (encodeURIComponent(JSON.stringify(context)).replace(/%[A-F0-9]{2}/g, 'x').length > 65536)
      return 'poi_voice_context_too_large';
  } catch (_) { return 'poi_voice_context_invalid'; }
  return null;
}
function original(context = {}, previous = {}, cue = {}, randomValue = 0.5) {
  const window = { activePassenger: context.passenger, lastLiveGpsPos: cue.sample || {}, lastLiveFlightData: cue.sample || cue.dynamic?.liveWeather,
    paxVoiceGetPoiMissionProgress: () => cue.dynamic?.poiProgress || {}, missionRuntimeIsActive: () => cue.active !== false,
    missionSurveyPattern: { getActiveSpec: () => context.surveySpec || null, snapshot: () => cue.detector?.surveyProgress || null } };
  const _paxDebugMotionProtectionEnabled = () => context.motionProtectionEnabled === true;
  const _consumeWeatherMismatchEasteregg = () => cue.dynamic?.weatherMismatchHint || '';
  const _bushPickupNarrativeHint = () => '';
  const _followUpDeboardingHintLine = () => context.followUpDeboardingHint || '';
  const _activeMissionStoryFrame = () => context.storyFrame || { focusSubject: context.storyFocusSubject };
  const _poiAborted = (cue.detector || cue.dynamic?.poiProgress)?.aborted === true;
  const _poiSatisfied = cue.detector?.satisfied === true;
  const _poiInRadius = cue.detector?.inRadius === true;
  const _activeMissionData = () => context.missionData || {};
  const _getDestCoords = () => cue.target || null;
  const _haversineNm = (...args) => taskCore.distanceNm(...args);
  const _bearingDeg = (...args) => taskCore.bearingDeg(...args);
  const _relativeClockPos = (...args) => taskCore.relativeClockPos(...args);
  window.missionPoiChainRuntime = { getActiveSpec: () => context.chainSpec || null, snapshot: () => cue.detector?.chainProgress || cue.dynamic?.poiProgress?.poiChain || null };
  const chainEvents = [];
  const _speakerSnapshotForMissionVoice = () => context.chainSpeaker || context.speaker;
  const _paxLog = () => {};
  const _paxMissionAudioCueId = (scope, kind, fallback) => context.chainAudioCueIds?.[kind] ?? fallback;
  let sequencePart = [];
  const _paxPlayAudioCue = (id, seed, options) => { sequencePart.push({ id, seed, options }); };
  const _paxPlayPhotoBurst = (seed, options) => _paxPlayAudioCue('photo', seed, options);
  const _speakPreparedText = (key, text, speaker, label, options) => {
    sequencePart = []; if (options.beforeAudio) options.beforeAudio(0); const before = sequencePart;
    sequencePart = []; if (options.afterAudio) options.afterAudio(0);
    chainEvents.push({ key, text, speaker, label, sounds: { before, after: sequencePart } });
  };
  const _paxCityDatasetAvailable = () => true;
  const _paxMapPlaceOrientationLine = () => context.mapPlaceOrientationLine || '';
  let actionResult = null;
  const _missionActionSpeak = (prompt, label, fallbackText) => { actionResult = { prompt: prompt || '', label, fallbackText }; };
  const _paxSpeakTextDirect = (text, label) => _missionActionSpeak('', label, text);
  const _missionHasPax = () => true;
  const _speakerSnapshotForActivePax = () => context.speaker;
  const _paxMissionAudioKey = kind => kind + ':' + context.missionId;
  const currentMissionData = { ...(context.missionData || {}), ...(context.chainBriefing ? {chainBriefing:context.chainBriefing} : {}), ...(context.bush ? { bush: context.bush } : {}),
    ...(context.bushReconOutcome ? { bushReconOutcome: context.bushReconOutcome } : {}) };
${bushReconNames.map(name => extract(name)).join('\n\n')}
  const document = { getElementById: id => id === 'wikiDestDescText' ? { innerText: context.wikiText || '' } : null };
  const Math = Object.create(globalThis.Math);
  Math.random = () => randomValue;
  const _baseContext = () => context.baseContext;
  const _toneHint = () => context.toneHint || '';
  const _activeTaskDomain = () => context.taskDomain;
  const _isPOIMission = () => cue.missionMode !== 'APT';
  const _activeAptTrainingPlan = () => context.trainingPlan || null;
  const _trainingEvalSummary = () => cue.dynamic?.trainingSummary || cue.dynamic?.poiProgress?.trainingSummary || null;
  window.missionTrainingProcedure = { snapshot: () => cue.dynamic?.trainingProcedureSummary || cue.dynamic?.poiProgress?.trainingProcedure || cue.detector?.trainingProgress || null };
  const _activePoiKnowledgeContext = () => {
    const knowledge = context.knowledgeContext;
    const status = String(knowledge?.status || '').toLowerCase();
    return knowledge && Array.isArray(knowledge.facts) && knowledge.facts.length && (!status || status === 'accept')
      ? knowledge : (context.captureKnowledge ? {} : null);
  };
  let _sarSearchOutcome = normalizeMemory(previous).sarSearchOutcome || (['found','not_found'].includes(context.sarSearchOutcome) ? context.sarSearchOutcome : null);
  const _inspectionMissionMeta = () => context.inspectionMeta || null;
  const _activeInfraInspectionOutcome = () => context.infraOutcome || null;
  const _professionalRoleMeta = () => context.professionalMeta || null;
  const _targetContextFactCandidates = () => context.targetFacts || [];
  const _paxApproachLandmarkPolicy = () => context.landmarkPolicy || null;
  const _paxConfirmedVisualLandmarks = () => context.visualLandmarks || [];
  const _paxTargetGeoContext = () => context.targetGeoContext || null;
  const _paxStrictMode = context.strict;
  const _poiDwellSec = Number(cue.detector?.dwellSec || 0);
  const _poiNarrativeMemory = normalizeMemory(previous);
  let _poiKnowledgeSpokenMemory = String(previous.knowledgeSpoken || '').slice(-4000);
  let _poiKnowledgeManualFactIndices = new Set(previous.knowledgeManual || []);
  const _refreshPoiKnowledgeGuideMenu = () => {};
  let _poiKnowledgeContextKey = _poiKnowledgeContextIdentity(_activePoiKnowledgeContext());
  let _poiInspectionOutcome = _poiNarrativeMemory.inspectionOutcome;
`;
const footer = `
  if (cue.sarReport) {
    const report = cue.sarReport.context || {};
    const accepted = report.nearEnough === true;
    if (accepted) _sarSearchOutcome = 'found';
    const prompt = accepted ? _poiManualFoundPrompt(report) : _poiManualNotFoundPrompt(report);
    const fallbackText = accepted ? _poiManualFoundFallback(report) : _poiManualNotFoundFallback(report);
    return { prompt, fallbackText, label: accepted ? 'Fund bestaetigt' : 'Weiter suchen',
      memory: normalizeMemory({ ..._poiNarrativeMemory, sarSearchOutcome: _sarSearchOutcome }) };
  }
  if (cue.availability) return _poiKnowledgeTellMoreAvailable();
  if (cue.chainEvent) {
    _handlePoiChainEvents(cue.chainEvent.events, cue.chainEvent.spec);
    return { chainEvents };
  }
  if (cue.surveyEvent) {
    const meaningful = (Array.isArray(cue.surveyEvent.events) ? cue.surveyEvent.events : []).map(_surveyPatternEventKind).filter(Boolean);
    const kind = meaningful.includes('survey_complete') ? 'survey_complete'
      : (meaningful.includes('survey_area_entered') ? 'survey_area_entered'
        : meaningful.find(value => /complete|reset/.test(value)));
    if (!kind) return { surveyEvent: null };
    const spec = cue.surveyEvent.spec || context.surveySpec || null;
    const text = _surveyPatternVoiceText(kind, spec);
    return { surveyEvent: text ? { kind, text, staticClipKey: _surveyPatternStaticClipKey(kind, spec) } : null };
  }
  if (cue.action) {
    if (cue.action === 'poi_tell_more') {
      if (!_poiKnowledgeTellMoreAvailable()) throw new TypeError('poi_knowledge_not_available');
      paxKnowledgeTellMore();
      return { ...actionResult, memory: normalizeMemory({ ...previous, knowledgeManual: [..._poiKnowledgeManualFactIndices] }) };
    }
    if (cue.action === 'poi_status') _poiMissionStatusAction(); else _poiMissionOrientationAction(true);
    return actionResult;
  }
  let prompt = null;
  if (cue.prompt) prompt = ({ ${promptNames.join(', ')} })[cue.prompt](...cue.args);
  if (cue.farewell) {
    const prepared = _farewellPreparedContext(cue.dynamic?.record);
    return { prompt: prepared?.prompt || '', text: prepared?.text || '', fallbackText: prepared?.fallbackText || '',
      memory: normalizeMemory({ ..._poiNarrativeMemory, sarSearchOutcome: _sarSearchOutcome }) };
  }
  if (cue.capture) _capturePoiNarrativeMemory(cue.capture.label, cue.capture.text);
  return { prompt, memory: normalizeMemory({ ..._poiNarrativeMemory, inspectionOutcome: _poiInspectionOutcome, sarSearchOutcome: _sarSearchOutcome, knowledgeSpoken: _poiKnowledgeSpokenMemory }) };
}
function render(context, cue, previous = {}, randomValue = 0.5) {
  const error = validateContext(context);
  if (error) throw new TypeError(error);
  if (!PROMPTS.includes(cue?.prompt) || !Array.isArray(cue.args) || cue.args.length > 5)
    throw new TypeError('poi_voice_cue_invalid');
  if (!Number.isFinite(randomValue) || randomValue < 0 || randomValue >= 1) throw new TypeError('poi_voice_random_invalid');
  const result = original(clone(context), clone(previous), clone(cue), randomValue);
  if (result.prompt && result.prompt.length > 24000) throw new TypeError('poi_voice_prompt_too_large');
  return result;
}
function captureMemory(previous, label, text, taskDomain = 'media_photo') {
  return original({ taskDomain, captureKnowledge: ['sightseeing_tour', 'poi_learning_guide'].includes(taskDomain) }, previous, { capture: { label, text } }).memory;
}
function renderFarewell(context, dynamic = {}, previous = {}) {
  const error = validateContext(context);
  if (error) throw new TypeError(error);
  const result = original(clone(context), clone(previous), { farewell: true, dynamic: clone(dynamic) });
  if (result.prompt && result.prompt.length > 24000) throw new TypeError('poi_voice_prompt_too_large');
  return result;
}
function validateTrainingFarewellContext(context, missionId = context?.missionId) {
  if (context?.schema !== 'ga.mission-training-authority-context.v1' || context?.version !== 1
      || context?.missionMode !== 'APT' || !missionId || context.missionId !== missionId) return 'training_farewell_context_identity_invalid';
  if (!DOMAINS.includes(context.taskDomain) || !['training', 'club_training_basic', 'club_training_advanced'].includes(context.taskDomain)
      || !context.passenger || Array.isArray(context.passenger) || typeof context.baseContext !== 'string' || !context.baseContext.trim()
      || typeof context.audioEnabled !== 'boolean' || !context.trainingPlan || typeof context.trainingPlan !== 'object') return 'training_farewell_context_invalid';
  return null;
}
function renderTrainingFarewell(context, dynamic = {}, previous = {}) {
  const error = validateTrainingFarewellContext(context);
  if (error) throw new TypeError(error);
  const result = original(clone(context), clone(previous), { farewell: true, missionMode: 'APT', dynamic: clone(dynamic) });
  if (result.prompt && result.prompt.length > 24000) throw new TypeError('training_farewell_prompt_too_large');
  return result;
}
function renderAction(context, action, detector, sample, target, previous = {}) {
  const error = validateContext(context);
  if (error) throw new TypeError(error);
  if (!['poi_status', 'poi_orientation', 'poi_tell_more'].includes(action)) throw new TypeError('poi_action_invalid');
  const result = original(clone(context), clone(previous), { action, detector: clone(detector || {}), sample: clone(sample || {}), target: clone(target) });
  if (result.prompt.length > 24000) throw new TypeError('poi_voice_prompt_too_large');
  return result;
}
function renderSarReport(context, reportContext, detector = {}, memory = {}, randomValue = 0.5) {
  const error = validateContext(context);
  if (error) throw new TypeError(error);
  if (context.taskDomain !== 'search_and_rescue') throw new TypeError('poi_sar_report_domain_invalid');
  if (!reportContext || typeof reportContext.nearEnough !== 'boolean') throw new TypeError('poi_sar_report_context_invalid');
  if (!Number.isFinite(randomValue) || randomValue < 0 || randomValue >= 1) throw new TypeError('poi_voice_random_invalid');
  const result = original(clone(context), clone(memory), { sarReport: { context: clone(reportContext), detector: clone(detector) } }, randomValue);
  if (result.prompt && result.prompt.length > 24000) throw new TypeError('poi_voice_prompt_too_large');
  return result;
}
function knowledgeAvailable(context, memory = {}, active = true) {
  return original(context || {}, memory || {}, { availability: true, active });
}
function surveyEvent(context, events = [], spec = context?.surveySpec || null) {
  const error = validateContext(context);
  if (error) throw new TypeError(error);
  if (context.taskDomain !== 'mapping_survey') throw new TypeError('poi_survey_domain_invalid');
  return original(clone(context), {}, { surveyEvent: { events: clone(Array.isArray(events) ? events : []), spec: clone(spec) } }).surveyEvent;
}
function chainEvents(context, events = [], spec = context?.chainSpec || null) {
  const error = validateContext(context);
  if (error) throw new TypeError(error);
  if (context.taskDomain !== 'infra_chain_recon' || !spec) throw new TypeError('poi_chain_voice_context_invalid');
  return original(clone(context), {}, { chainEvent: { events: clone(events), spec: clone(spec) } }).chainEvents;
}
return Object.freeze({ chainEvents, knowledgeAvailable, renderAction, renderFarewell, renderTrainingFarewell, renderSarReport, surveyEvent, CONTEXT_SCHEMA, DOMAINS, PROMPTS, validateContext, validateTrainingFarewellContext, normalizeMemory, render, captureMemory });
});
`;
const result = header + [...helperNames, ...knowledgeNames, ...promptNames, ...farewellNames, ...actionNames, ...surveyNames, ...chainNames].map(name => extract(name)).join('\n\n') + '\n' + extract('paxKnowledgeTellMore', source.replace('window.paxKnowledgeTellMore = function(', 'function paxKnowledgeTellMore(')).replace(/    if \(window\.gaTrackerExecutionHandlesMission.*\n/g, '') + footer;
const target = new URL('../mission-poi-voice-core.js', import.meta.url);
if (process.argv.includes('--check')) {
  if (fs.readFileSync(target, 'utf8') !== result) throw new Error('POI voice core drifted from App source');
} else fs.writeFileSync(target, result);
