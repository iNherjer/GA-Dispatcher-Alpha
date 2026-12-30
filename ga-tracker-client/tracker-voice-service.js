'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const boardingVoiceCore = require('../mission-boarding-voice-core.js');
const { createGeminiModelRouter, textPurpose, LEAD_MODELS } = require('./tracker-gemini-model-router.js');
const { createGeminiQuota } = require('./tracker-gemini-quota.js');
const ANSWER_TABLE_ATTEMPT_MS = 25000;
const paxIntentCore = require('../mission-pax-intent-core.js');
const paxTaskPrompts = require('../mission-pax-task-prompts.js');
const nauseaCore = require('./tracker-pax-nausea-core.js');
const warningCore = require('../navigation-warning-core.js');
const { normalizeMissionVoiceScope } = require('./tracker-mission-voice-scope.js');
const outputLanguage = require('../mission-output-language.js');
const distressVoiceCore = require('./tracker-mission-distress-voice-core.js');
const prematureTaxiCore = require('./tracker-mission-premature-taxi-core.js');

const VOICE_PROVIDER = 'gemini';
// Textaktionen aus Auftraegen frueherer Versionen (Umbauplan §26.19). Sie loesen nichts mehr aus, zaehlen aber weiter
// zum Fingerabdruck und zur Reserve, damit offene Auftraege nach einem Update passen.
const LEGACY_PAX_ACTIONS = new Set(['watch_airspace', 'remember', 'check_manifest', 'check_fuel', 'check_mission_status', 'check_nearest', 'check_radio', 'task', 'look_outside']);
// Stand frueher als zweite Modellliste in jedem Auftrag. Bleibt fuer denselben Fingerabdruck, wird nie abgefragt.
const LEGACY_TEXT_MODELS = Object.freeze(['gpt-5.4', 'gpt-5.4-mini']);
const EFFECT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/;
const DEFAULT_MAX_ENTRIES = 64;
const DEFAULT_MAX_AUDIO_BYTES = 48 * 1024 * 1024;
const DEFAULT_PLAYBACK_LEASE_MS = 30000;
// Spielraum über die erwartete Dauer einer Companion-Antwort hinaus (Start, Netz, Gerät), plus 25 % der Dauer.
const COMPANION_PLAYBACK_GRACE_MS = 4000;
const DEFAULT_PLAYBACK_JOB_TTL_MS = 10 * 60 * 1000;
// Vorbereitete Ansagen (deferred): Die Frist oben zählt erst ab dem Abruf (activatePlayback). Nie abgerufene verfallen
// mit dem Missionslauf (reconcileMissionScopes), spätestens nach dieser Zeit (Umbauplan §26.15).
const PREPARED_JOB_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const DEFAULT_MAX_PENDING_JOBS = 16;
const DEFAULT_MAX_PROVIDER_CONCURRENCY = 2;
// Testerbefund 06.12.2026 (Tracker v681): ein TTS-Abruf ohne Antwort hielt einen der zwei
// Erzeugungsplaetze fuer den Rest der Sitzung, danach blieb jede Passagierstimme stumm.
// Jeder TTS-Versuch hat darum ein Zeitlimit, und kein Auftrag haelt einen Platz laenger als
// DEFAULT_JOB_SLOT_MAX_MS (Sicherheitsnetz auch fuer Uebersetzung und statische Clips).
const TTS_ATTEMPT_MS = 40000;
// Intercom-Antworten (Feldtest 11.12.2026, v706): ein TTS-Abruf hing still >75 s, die Antwort fiel weg. Normal sind
// 3-14 s. Darum kurzer Versuch und zuerst ein zweiter Versuch mit demselben Modell (Bibliotheksstimme bleibt).
const PAX_TTS_ATTEMPT_MS = 15000;
// Gestreamte Pax-Antwort (Umbauplan §26.13): So lange darf der Stream bis zum ersten Teil brauchen (gemessen rund 1 s),
// danach spricht der Weg am Stück. Kommt ein Folgeteil nach dem Ende des vorigen nicht binnen STREAM_REST_WAIT_MS,
// endet die Antwort dort (wie REST_WAIT_MS im Companion-Kern).
const STREAM_FIRST_MS = 8000;
const STREAM_REST_WAIT_MS = 3000;
const DEFAULT_JOB_SLOT_MAX_MS = 150000;
const DEFAULT_MAX_NEW_JOBS_PER_MINUTE = 60;
const STATIC_SURVEY_CLIP_KEYS = new Set(['scan_survey_area_entered', 'orbit_survey_area_entered',
  'line_complete', 'orbit_turn_complete', 'scan_survey_complete', 'orbit_survey_complete']);
const STATIC_TRAINING_TASK_DOMAINS = new Set(['training', 'club_training_basic', 'club_training_advanced']);
const STATIC_TRAINING_CLIP_KEY_PATTERN = /^(?:training|stall)_[a-z0-9_]{1,80}$/;
const CUE_SEQUENCE_LIMITS = Object.freeze({ before: 5, after: 2, delayMs: 60000 });

function voiceError(code, statusCode, message) {
  const error = new Error(message);
  error.code = code;
  error.statusCode = statusCode;
  return error;
}

// Leer heisst Gemini. Ein fremder Anbieter (frueher OpenAI) bleibt erkennbar, damit sein Schluessel nie zu Gemini geht.
function normalizeVoiceProvider(value) {
  return String(value || '').trim().toLowerCase().slice(0, 40) || VOICE_PROVIDER;
}

function normalizeEffectId(value) {
  const effectId = String(value || '').trim();
  if (!EFFECT_ID_PATTERN.test(effectId)) throw voiceError('invalid_effect_id', 400, 'Ungueltige Voice-Effekt-ID.');
  return effectId;
}

function normalizeVoiceRequest(value = {}) {
  const effectId = normalizeEffectId(value.effectId);
  const text = String(value.text || '').trim();
  const prompt = String(value.prompt || '').trim();
  const fallbackText = String(value.fallbackText || '').trim();
  if (text.length > 4000 || fallbackText.length > 4000 || prompt.length > 24000 || (!text && !fallbackText && !prompt && value.kind !== 'cargo')) {
    throw voiceError('invalid_voice_text', 400, 'Voice-Text fehlt oder ist zu lang.');
  }
  const speaker = value.speaker && typeof value.speaker === 'object' && !Array.isArray(value.speaker)
    ? value.speaker
    : {};
  const normalizedSpeaker = boardingVoiceCore.normalizeSpeaker(speaker);
  const voiceName = String(value.voiceName || '').trim().slice(0, 80);
  const normalizeModels = (raw, fallback, max = 8) => (Array.isArray(raw) ? raw : fallback)
    .map((entry) => String(Array.isArray(entry) ? entry[0] : entry || '').trim().slice(0, 100))
    .filter((entry, index, list) => /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(entry) && list.indexOf(entry) === index)
    .slice(0, max);
  const textModelSource = value.textModels && typeof value.textModels === 'object' && !Array.isArray(value.textModels)
    ? value.textModels
    : {};
  const paxMenuRequest = value.paxMenuRequest === true;
  const paxActions = (Array.isArray(value.paxActions) ? value.paxActions : [])
    .map(id => String(id || '').trim()).filter(id => LEGACY_PAX_ACTIONS.has(id)).slice(0, 12);
  const requestedKind = String(value.kind || '').trim().toLowerCase();
  const kind = ['poi', 'boarding', 'farewell', 'approach', 'cargo', 'comfort', 'wrong_start', 'off_destination', 'landing_roll', 'cargo_event', 'route_story', 'bush_story', 'weather_preset', 'time_shift', 'pax_distress', 'cargo_distress', 'premature_taxi'].includes(requestedKind) ? requestedKind : 'direct';
  const taskDomain = String(value.taskDomain || normalizedSpeaker.taskDomain || '').trim().toLowerCase().slice(0, 120);
  const cueSource = value.cue && typeof value.cue === 'object' && !Array.isArray(value.cue) ? value.cue : {};
  const requestedCueId = boardingVoiceCore.normalizeCueId(cueSource.id);
  const cueId = kind === 'boarding' || kind === 'farewell' || kind === 'cargo'
    ? requestedCueId
    // Mapping overrides are already normalized to an ID. Asset lookup remains
    // directory-local and only succeeds for a packaged cue filename.
    : (kind === 'poi' && taskDomain === 'mapping_survey' ? requestedCueId : 'none');
  const requestedStaticClipKey = String(value.staticClipKey || '').trim();
  const staticClipKey = kind === 'poi' && ((taskDomain === 'mapping_survey' && STATIC_SURVEY_CLIP_KEYS.has(requestedStaticClipKey))
    || (STATIC_TRAINING_TASK_DOMAINS.has(taskDomain) && STATIC_TRAINING_CLIP_KEY_PATTERN.test(requestedStaticClipKey)))
    ? requestedStaticClipKey : '';
  const normalizeCueSequence = (raw) => {
    const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const normalizeStage = (stage) => {
      const entries = source[stage] == null ? [] : source[stage];
      if (!Array.isArray(entries) || entries.length > CUE_SEQUENCE_LIMITS[stage]) {
        throw voiceError('invalid_cue_sequence', 400, 'Ungueltige Anzahl Audio-Cues.');
      }
      return entries.map((entry) => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw voiceError('invalid_cue_sequence', 400, 'Ungueltiger Audio-Cue.');
        const id = boardingVoiceCore.normalizeCueId(entry.id);
        const delayMs = Number(entry.delayMs || 0);
        if (id === 'none' || !Number.isSafeInteger(delayMs) || delayMs < 0 || delayMs > CUE_SEQUENCE_LIMITS.delayMs) {
          throw voiceError('invalid_cue_sequence', 400, 'Ungueltiger Audio-Cue.');
        }
        return {
          id,
          variantSeed: String(entry.variantSeed || '').trim().slice(0, 500),
          gain: Math.max(0, Math.min(1, Number(entry.gain) || 0.38)),
          delayMs
        };
      });
    };
    return { before: normalizeStage('before'), after: normalizeStage('after') };
  };
  return {
    effectId,
    text,
    prompt,
    fallbackText,
    kind,
    paxMenuRequest,
    paxActions,
    // Fester gespeicherter Satz statt KI-Text (paxIntentCore.PAX_FIXED_PHRASES), z. B. „nicht verstanden“.
    storedPhrase: typeof value.storedPhrase === 'string' && Object.hasOwn(paxIntentCore.PAX_FIXED_PHRASES, value.storedPhrase) ? value.storedPhrase : '',
    deferPlayback: value.deferPlayback === true,
    // Antwort auf den Piloten: darf am PC auch in der Wartezeit nach dem Funken spielen.
    reply: value.reply === true,
    synthesizeAudio: kind !== 'cargo' && value.synthesizeAudio !== false,
    taskDomain,
    staticClipKey,
    gender: normalizedSpeaker.gender,
    voiceName,
    speaker: normalizedSpeaker,
    // Per-request delivery (e.g. a visibly sick passenger); empty keeps the speaker style.
    ttsStyle: String(value.ttsStyle || '').trim().slice(0, 800),
    // Spoken language: 'en' only for English missions; everything else stays German.
    language: value.language === 'en' ? 'en' : 'de',
    cue: {
      id: cueId,
      variantSeed: cueId === 'none' ? '' : String(cueSource.variantSeed || '').trim().slice(0, 500),
      gain: cueId === 'none' ? 0 : Math.max(0, Math.min(1, Number(cueSource.gain) || 0.38))
    },
    cueSequence: normalizeCueSequence(value.cueSequence),
    textModels: {
      gemini: paxMenuRequest
        ? boardingVoiceCore.paxMenuModels(normalizeModels(textModelSource.gemini, boardingVoiceCore.GEMINI_TEXT_MODELS), 'text')
        : normalizeModels(textModelSource.gemini, boardingVoiceCore.GEMINI_TEXT_MODELS),
      // Nie abgefragt, nur fuer den Fingerabdruck (siehe LEGACY_TEXT_MODELS).
      openai: normalizeModels(textModelSource.openai, LEGACY_TEXT_MODELS)
    },
    ttsModels: paxMenuRequest
      ? boardingVoiceCore.paxMenuModels(normalizeModels(value.ttsModels, boardingVoiceCore.GEMINI_TTS_MODELS, 4), 'tts')
      : normalizeModels(value.ttsModels, boardingVoiceCore.GEMINI_TTS_MODELS, 4),
    ttsHedgeEnabled: !paxMenuRequest && value.ttsHedgeEnabled !== false,
    ttsHedgeDelayMs: Math.max(1000, Math.min(10000, Math.round(Number(value.ttsHedgeDelayMs) || 3000)))
  };
}

function writeAscii(buffer, offset, value) {
  buffer.write(String(value), offset, 'ascii');
}

// Spieldauer einer PCM-WAV-Datei in ms (fmt-/data-Kapitel), sonst 0. Für die Absicherung des Wiedergabe-Endes.
function wavDurationMs(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 44 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') return 0;
  let offset = 12, byteRate = 0;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4), size = buffer.readUInt32LE(offset + 4);
    if (id === 'fmt ' && offset + 16 <= buffer.length) byteRate = buffer.readUInt32LE(offset + 16);
    else if (id === 'data') return byteRate > 0 ? Math.round(Math.min(size, buffer.length - offset - 8) / byteRate * 1000) : 0;
    offset += 8 + size + (size % 2);
  }
  return 0;
}

function pcmToWav(pcm, sampleRate = 24000, channels = 1, bitDepth = 16) {
  const source = Buffer.isBuffer(pcm) ? pcm : Buffer.from(pcm || '');
  const wav = Buffer.allocUnsafe(44 + source.length);
  const byteRate = sampleRate * channels * (bitDepth / 8);
  const blockAlign = channels * (bitDepth / 8);
  writeAscii(wav, 0, 'RIFF');
  wav.writeUInt32LE(36 + source.length, 4);
  writeAscii(wav, 8, 'WAVE');
  writeAscii(wav, 12, 'fmt ');
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(channels, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(byteRate, 28);
  wav.writeUInt16LE(blockAlign, 32);
  wav.writeUInt16LE(bitDepth, 34);
  writeAscii(wav, 36, 'data');
  wav.writeUInt32LE(source.length, 40);
  source.copy(wav, 44);
  return wav;
}

function normalizeGeminiAudio(buffer, mimeType) {
  const normalizedMime = String(mimeType || '').trim().toLowerCase();
  if (!normalizedMime || normalizedMime.includes('pcm') || normalizedMime.includes('l16')) {
    const sampleRateMatch = normalizedMime.match(/rate=(\d{4,6})/);
    const sampleRate = Number(sampleRateMatch?.[1]) || 24000;
    return { audio: pcmToWav(buffer, sampleRate, 1, 16), contentType: 'audio/wav' };
  }
  return { audio: Buffer.from(buffer), contentType: String(mimeType || 'application/octet-stream') };
}

// Textabbrueche (Testerbefund 08.12.2026): Gemini kann eine Antwort auf mehrere Teile verteilen; frueher
// galt nur der erste. Alle Textteile ohne Denk-Teile werden zusammengesetzt. Endet die Antwort nicht regulaer
// (finishReason ausser STOP, z. B. MAX_TOKENS/SAFETY), bleibt nur bis zum letzten ganzen Satz stehen.
function geminiCandidateText(data) {
  const candidate = data?.candidates?.[0] || {};
  const parts = Array.isArray(candidate.content?.parts) ? candidate.content.parts : [];
  const text = parts.filter(part => part && !part.thought && typeof part.text === 'string').map(part => part.text).join('').trim();
  return { text, finishReason: String(candidate.finishReason || '').trim().toUpperCase() };
}
function completeSentences(value) {
  const text = String(value || '').trim();
  if (!text || /[.!?…]["'“”»«)]*$/.test(text)) return text;
  let cut = -1;
  const pattern = /[.!?…]["'“”»«)]*(?=\s)/g;
  let match;
  while ((match = pattern.exec(text))) cut = match.index + match[0].length;
  return cut > 0 ? text.slice(0, cut).trim() : '';
}
function settleGeminiText({ text, finishReason }) {
  if (!text || !finishReason || finishReason === 'STOP') return { text, finishReason, trimmed: false };
  const complete = completeSentences(text);
  return { text: complete, finishReason, trimmed: complete !== text, originalChars: text.length };
}
// Log: lange Texte mit Anfang und Ende, damit ein Abbruch am Satzende sichtbar bleibt.
function logText(value, max = 300) {
  const text = String(value || '').replace(/\s+/g, ' ').replace(/"/g, "'");
  return text.length <= max ? text : `${text.slice(0, max - 80)} … ${text.slice(-70)}`;
}

// English mission: the German prompt gets the English output directive; German stays unchanged.
function voicePrompt(request, model = '') {
  // Intercom-Gedaechtnis je Modell: Flash-Lite bekommt den langen Verlauf, staerkere Modelle die kurze Fassung.
  const prompt = request.paxMenuRequest === true && model && !/flash-lite/.test(model) ? paxIntentCore.compactTalk(request.prompt) : request.prompt;
  return request.language === 'en' ? prompt + outputLanguage.DIRECTIVE : prompt;
}

const ENVIRONMENT_VOICE_KINDS = new Set(['weather_preset', 'time_shift']);
const ENVIRONMENT_MAX_CHARS = 1200;
const ENVIRONMENT_MAX_SENTENCES = 4;
// Hoechstens vier Saetze (kleine Wetter-Anekdote erlaubt, User 11.12.2026); deutlich zu lang heisst: Vorgabe nicht befolgt
// und die Sprachausgabe dauert zu lange -> fester Rueckfallsatz.
function limitEnvironmentText(text, fallbackText) {
  const value = String(text || '').trim();
  const fallback = String(fallbackText || '').trim();
  if (value.length > ENVIRONMENT_MAX_CHARS && fallback) return { text: fallback, reason: 'too_long' };
  const sentences = value.match(/[^.!?…]+(?:[.!?…]+["“”»«']?|$)/g) || [value];
  const kept = sentences.slice(0, ENVIRONMENT_MAX_SENTENCES).join('').trim();
  return kept && kept.length < value.length ? { text: kept, reason: 'sentences' } : { text: value, reason: 'ok' };
}

// router (tracker-gemini-model-router.js): Reihenfolge je Tarif, ausgefallene Modelle ans Ende,
// Intercom-/Menueantworten mit Zeitlimit je Versuch. Ohne router wie frueher.
// Antworten und kurze Reaktionen nehmen in jedem Tarif Marens Modelle (Umbauplan §26.15); purpose nur, wo das nicht gilt.
async function generateGeminiText({ apiKey, request, fetchRemote, router = null, now = Date.now, purpose = textPurpose(request), attemptTimeoutMs = null, json = false, responseSchema = null }) {
  const models = router ? router.order(request.textModels.gemini, purpose) : request.textModels.gemini;
  const totalMs = router?.totalTimeoutMs(purpose) || 0;
  const startedAt = now();
  for (const model of models) {
    const attemptAt = now();
    const left = totalMs ? totalMs - (attemptAt - startedAt) : Infinity;
    if (left <= 0) break;
    const limitMs = attemptTimeoutMs != null ? attemptTimeoutMs : (router ? router.attemptTimeoutMs(purpose, model) : 0);
    const timeoutMs = totalMs ? Math.min(limitMs, left) : limitMs;
    const thinkingLevel = router?.thinkingLevel(purpose, model) || '';
    let status = 'error';
    try {
      const run = async signal => {
        const response = await fetchRemote(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            contents: [{ parts: [{ text: voicePrompt(request, model) }] }],
            generationConfig: { ...boardingVoiceCore.geminiTextGenerationConfig(model, request.paxMenuRequest),
              ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
              ...(json ? {response_mime_type:'application/json'} : {}),
              ...(responseSchema ? {responseSchema} : {}) }
          }),
          ...(signal ? { signal } : {})
        });
        status = String(response?.status || (response?.ok ? 200 : 'error'));
        if (!response?.ok) return null;
        const data = await response.json();
        const settled = settleGeminiText(geminiCandidateText(data));
        const generatedText = settled.text;
        if (!generatedText) status = 'empty';
        return generatedText ? { generatedText, textModel: model,
          ...(settled.finishReason && settled.finishReason !== 'STOP' ? { finishReason: settled.finishReason } : {}),
          ...(settled.trimmed ? { trimmedFromChars: settled.originalChars } : {}) } : null;
      };
      const result = timeoutMs > 0 ? await timedAttempt(timeoutMs, run) : await run(null);
      if (result?.timedOut) status = 'timeout';
      router?.report(model, status, now() - attemptAt, purpose);
      if (result && !result.timedOut) return result;
    } catch (_) { router?.report(model, status, now() - attemptAt, purpose); }
  }
  return { generatedText: '', textModel: '' };
}

const PAX_TASK_DETECT_MS = 2000; // Mac ~0,4 s, Test-PC unter Last bis 1,4 s (Feldtest 11.12.2026: 4x Zeitgrenze bei 1,5 s)
// Kurzer Ja/Nein-Abruf, seit M4 nur noch fuer den alten Freiflug-Kern (checkMemoryIntent); null ohne Antwort.
async function detectPaxTaskGemini({ apiKey, prompt, fetchRemote, now = Date.now }) {
  const startedAt = now();
  try {
    const result = await timedAttempt(PAX_TASK_DETECT_MS, async signal => {
      const response = await fetchRemote('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', responseSchema: paxTaskPrompts.DETECT_SCHEMA, temperature: 0 } }),
        ...(signal ? { signal } : {})
      });
      if (!response?.ok) return { task: null, status: String(response?.status || 'error') };
      try { const parsed = JSON.parse(geminiCandidateText(await response.json()).text); return { task: typeof parsed?.task === 'boolean' ? parsed.task : null, status: '200' }; }
      catch (_) { return { task: null, status: 'json' }; }
    });
    return result?.timedOut ? { task: null, status: 'timeout', ms: now() - startedAt } : { ...result, ms: now() - startedAt };
  } catch (_) { return { task: null, status: 'error', ms: now() - startedAt }; }
}
// Pax-Gespraech E4: Spracherkennung fuers Intercom (docs/Pax Conversation Plan.md).
// Nur Transkription, keine Deutung; die Zuordnung macht mission-pax-speech-core.js.
// Eigene Reihenfolge fuer die Erkennung (Testerbefund 06.12.2026: mit Gratis-Schluessel brauchte
// 3.8 Flash 90-135 s, der Desktop gibt nach 25 s auf). Woertliches Abschreiben braucht kein
// Nachdenken: 3 Flash Preview ohne Denken, dann Flash-Lite, 3.8 Flash nur noch als Rueckfall.
// hints: false (gemessen 22.12.2026, Umbauplan §23.12): Mit Namensliste erfand 3 Flash Preview bei kurzen Antworten
// Funksprueche und machte aus fehlenden Orten Listennamen. Bekannte Orte erkannte es auch ohne Liste.
const GEMINI_TRANSCRIBE_MODELS = Object.freeze([
  Object.freeze({ model: 'gemini-3-flash-preview', thinkingLevel: 'minimal', hints: false }),
  Object.freeze({ model: 'gemini-3.5-flash-lite', thinkingLevel: '' }),
  Object.freeze({ model: 'gemini-3.8-flash', thinkingLevel: 'low' })
]);
const TRANSCRIBE_MAX_BYTES = 640 * 1024;
// Je Versuch hoechstens 7 s, alle zusammen hoechstens 20 s: bleibt unter dem 25-s-Limit des Desktops.
const TRANSCRIBE_ATTEMPT_MS = 7000;
const TRANSCRIBE_BUDGET_MS = 20000;
// hints: kurzer Flugkontext (mission-pax-speech-core.transcriptionHints), damit auch Flash-Lite Namen,
// Orte und Begriffe des Fluges richtig schreibt (Testerbefund 07.12.2026). Nur Schreibhilfe: die
// Erkennung soll nichts ergaenzen, was nicht zu hoeren ist.
function transcribePrompt(language, hints = '') {
  const context = String(hints || '').trim().slice(0, 900);
  if (language === 'en') {
    return context
      ? 'You are only a transcriber, not a conversation partner. Transcribe the recording word for word in English: a pilot talking to a passenger in a small aircraft. Never answer, continue or comment on what is said.\n'
        + `SPELLING AID (flight data, only to spell names and terms correctly; not part of the recording, do not answer it, never add words that are not spoken):\n${context}\n`
        + 'Output only the words actually spoken in the recording, no quotes, no comments. If nothing intelligible is said, output nothing.'
      : 'Transcribe this short recording word for word in English. A pilot is talking to a passenger in a small aircraft. Output only the spoken words, no quotes, no comments. If nothing intelligible is said, output nothing.';
  }
  return context
    ? 'Du bist nur Schreibkraft, kein Gespraechspartner. Schreib die Aufnahme woertlich auf Deutsch ab: Ein Pilot spricht im Kleinflugzeug mit seinem Passagier. Antworte nie darauf, fuehre nichts fort und kommentiere nichts.\n'
      + `SCHREIBHILFE (Flugdaten, nur damit du Namen und Begriffe richtig schreibst; nicht Teil der Aufnahme, nicht beantworten, ergaenze nie Worte, die nicht gesagt werden):\n${context}\n`
      + 'Gib nur die Worte aus, die in der Aufnahme wirklich gesprochen werden, ohne Anfuehrungszeichen und ohne Kommentar. Ist nichts Verstaendliches zu hoeren, gib nichts aus.'
    : 'Transkribiere diese kurze Aufnahme woertlich auf Deutsch. Ein Pilot spricht im Kleinflugzeug mit seinem Passagier. Gib nur die gesprochenen Worte aus, ohne Anfuehrungszeichen und ohne Kommentar. Ist nichts Verstaendliches zu hoeren, gib nichts aus.';
}
function cleanTranscript(value) {
  return String(value || '').replace(/[\u0000-\u001f]+/g, ' ').replace(/^["'„“”\s]+|["'„“”\s]+$/g, '').replace(/\s+/g, ' ').trim().slice(0, TRANSCRIPT_MAX_CHARS);
}
// Laengenpruefung (Testflug 07.12.2026): Preview schrieb nach dem echten Satz Text aus dem Flugkontext weiter
// (104-180 Zeichen je Sekunde Aufnahme, echte Sprache meist hoechstens 15; am 23.12.2026 fielen aber 26-28 bei allen drei Modellen durch). Zu viel Text fuer die Aufnahmedauer gilt
// als erfunden: verwerfen und das naechste Modell fragen. Gemessen wird das Tempo, nicht die Laenge, damit
// auch 15 s Dauerreden durchgeht.
const TRANSCRIPT_MAX_CHARS = 450;
const TRANSCRIPT_MAX_CHARS_PER_SECOND = 35;
const TRANSCRIPT_MIN_ALLOWED_CHARS = 40;
function wavSeconds(audio) {
  const bytes = Buffer.isBuffer(audio) ? audio : Buffer.from(audio || []);
  if (bytes.length <= 44) return 0;
  const riff = bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WAVE';
  const rate = riff ? bytes.readUInt32LE(24) : 16000;
  const channels = riff ? bytes.readUInt16LE(22) : 1;
  const bits = riff ? bytes.readUInt16LE(34) : 16;
  const perSecond = rate * channels * bits / 8;
  return perSecond > 0 ? (bytes.length - 44) / perSecond : 0;
}
function plausibleTranscript(text, audio) {
  const seconds = wavSeconds(audio);
  if (!seconds) return true;
  return String(text || '').length <= Math.max(TRANSCRIPT_MIN_ALLOWED_CHARS, TRANSCRIPT_MAX_CHARS_PER_SECOND * seconds);
}
// Ein Versuch mit hartem Zeitlimit: bricht die Anfrage ab und wartet auch dann nicht laenger,
// wenn fetch das Abbruchsignal nicht beachtet. Ergebnis: Antwort oder { timedOut: true }.
async function timedAttempt(timeoutMs, run) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  let timer = null;
  const timeout = new Promise(resolve => { timer = setTimeout(() => { try { controller?.abort(); } catch (_) {} resolve({ timedOut: true }); }, timeoutMs); });
  try {
    return await Promise.race([run(controller?.signal), timeout]);
  } finally { clearTimeout(timer); }
}
// Diagnose je Versuch ohne Inhalt (nie die Worte des Piloten): Modell, HTTP-Status, Dauer.
function attemptBudget(startedAt, now, limits = {}) {
  return Math.min(limits.attemptMs || TRANSCRIBE_ATTEMPT_MS, (limits.budgetMs || TRANSCRIBE_BUDGET_MS) - (now() - startedAt));
}
async function transcribeGemini({ apiKey, audio, language, hints = '', models = GEMINI_TRANSCRIBE_MODELS, fetchRemote, log = () => {}, now = Date.now, limits, router = null }) {
  const startedAt = now();
  const ordered = router ? router.order(models, 'stt', entry => entry.model) : models;
  const report = (model, status, ms) => (router ? router.report(model, status, ms, 'stt') : log(`PAX_STT model=${model} status=${status} ms=${ms}`));
  const statuses = [];
  for (const entry of ordered) {
    const model = entry.model;
    const budget = attemptBudget(startedAt, now, limits);
    if (budget < Math.min(500, limits?.attemptMs || 500)) { log(`PAX_STT model=${model} status=skipped_budget`); break; }
    const attemptAt = now();
    let status = 'error';
    try {
      const generationConfig = { response_mime_type: 'text/plain', temperature: 0 };
      if (entry.thinkingLevel) generationConfig.thinkingConfig = { thinkingLevel: entry.thinkingLevel };
      const result = await timedAttempt(budget, async signal => {
        const response = await fetchRemote(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            contents: [{ parts: [{ text: transcribePrompt(language, entry.hints === false ? '' : hints) }, { inline_data: { mime_type: 'audio/wav', data: Buffer.from(audio).toString('base64') } }] }],
            generationConfig
          }),
          signal
        });
        status = String(response?.status || (response?.ok ? 200 : 'error'));
        if (!response?.ok) return null;
        const data = await response.json();
        const parts = data?.candidates?.[0]?.content?.parts;
        return { text: cleanTranscript(Array.isArray(parts) ? parts.filter(part => !part?.thought).map(part => part?.text || '').join(' ') : ''), model };
      });
      if (result?.timedOut) status = 'timeout';
      if (result && !result.timedOut && !plausibleTranscript(result.text, audio)) {
        // Kein Modellwechsel fuer den Rest des Fluges: nur diese Antwort verwerfen, naechstes Modell fragen.
        log(`PAX_STT model=${model} status=implausible chars=${result.text.length} audioMs=${Math.round(wavSeconds(audio) * 1000)} ms=${now() - attemptAt}`);
        continue;
      }
      report(model, status, now() - attemptAt);
      if (result && !result.timedOut) return result;
      statuses.push(status);
    } catch (_) { report(model, status, now() - attemptAt); statuses.push(status); }
  }
  return { text: '', model: '', statuses };
}

// Testerbefund 07.12.2026: Bei ueberlasteten Google-Servern (503/429/Zeitlimit) hiess es „Schluessel oder
// Verbindung pruefen“. Grund fuer den Desktop: auth (Schluessel abgelehnt), busy (Anbieter ueberlastet/zu
// langsam), network (keine Antwort), sonst leer. Abgelehnte Erkennungstexte (implausible) zaehlen nicht.
function transcriptionFailureReason(statuses = []) {
  const list = (Array.isArray(statuses) ? statuses : []).map(String);
  if (!list.length) return '';
  if (list.some(status => ['400', '401', '403'].includes(status))) return 'auth';
  if (list.every(status => status === 'error')) return 'network';
  if (list.every(status => ['timeout', '429', '500', '502', '503', '504', 'error'].includes(status))) return 'busy';
  return '';
}

// English mission: a fixed German line (text, or the fallback when no prompt or the prompt failed)
// is translated right before it is spoken. Without an answer the German line stays.
async function translateFixedLine({ apiKey, request, fetchRemote, line, router = null }) {
  if (request.language !== 'en' || !line) return null;
  const translation = { ...request, language: 'de', prompt: 'Translate this spoken passenger or crew line into natural, idiomatic English. '
    + 'Keep names, place and airfield names, ICAO codes, numbers and units. Answer with the line only, no quotes.\n\n' + line };
  try {
    // Fester Satz: Modellwahl wie bisher, nicht die der Ansageart.
    const generated = await generateGeminiText({ apiKey, request: translation, fetchRemote, router, purpose: request.paxMenuRequest === true ? 'pax' : 'other' });
    const text = boardingVoiceCore.normalizeSpokenText(generated.generatedText);
    return text ? { text, textModel: generated.textModel } : null;
  } catch (_) { return null; }
}

// onTextLimit: Antwortmodelle am Kontingent; true, wenn der Pilot das gerade angesagt bekommt (dann keine Reserve).
async function resolveRequestText({ apiKey, request, fetchRemote, router = null, onTextLimit = null }) {
  if (request.text) {
    return await translateFixedLine({ apiKey, request, fetchRemote, line: request.text, router })
      || { text: request.text, textModel: '' };
  }
  let generated = { generatedText: '', textModel: '' };
  // Missions-Intercom v2 (Umbauplan §26): Antwortzug mit Werkzeugen. Liefert er nichts, gilt die Reserve.
  if (typeof request.paxTurn === 'function') {
    let turned = null;
    try { turned = await request.paxTurn({ apiKey, fetchRemote, language: request.language, signal: request.paxTurnSignal }); } catch (_) {}
    const actions = Array.isArray(turned?.actions) && turned.actions.length ? turned.actions.slice() : [];
    // Auch hier nie eine Steuerzeile vorlesen.
    const turnText = boardingVoiceCore.normalizeSpokenText(paxIntentCore.stripPaxActions(turned?.text));
    if (turnText) return { text: turnText, textModel: turned.model || '', ...(actions.length ? { paxActions: actions } : {}) };
    // Mission vorbei oder Auftrag abgebrochen: kein weiterer Abruf und nichts mehr sprechen.
    if (turned?.stopped === true || request.paxTurnSignal?.aborted) throw voiceError('voice_cancelled', 409, 'Antwort verworfen.');
    if (onTextLimit?.() === true) throw voiceError('voice_quota', 429, 'Gemini-Kontingent erschoepft.');
  }
  // Reserve (Umbauplan §26.18): Mit Gemini handelt nur der Antwortzug. Scheitert er, oder stammt der Auftrag noch aus
  // der Zeit der Textaktionen, gilt der feste Satz. Ein freier Text sagte hier Dinge zu („ist im Standby“), die
  // niemand tut, auch mit ausdruecklicher Regel (Live-Kontrolle 27.12.2026).
  if (request.fallbackText && (typeof request.paxTurn === 'function' || request.paxActions.length > 0)) {
    const { RESERVE_ANSWER } = paxIntentCore;
    const line = request.language === 'en' && request.fallbackText === RESERVE_ANSWER.de ? RESERVE_ANSWER.en : '';
    return line ? { text: line, textModel: '' }
      : await translateFixedLine({ apiKey, request, fetchRemote, line: request.fallbackText, router }) || { text: request.fallbackText, textModel: '' };
  }
  if (request.prompt) {
    try {
      generated = await generateGeminiText({ apiKey, request, fetchRemote, router });
    } catch (_) {}
  }
  // Eine Steuerzeile [AKTION: …] wird nie vorgelesen, auch nicht aus einem Prompt frueherer Versionen.
  if (generated.generatedText && /\[\s*(?:AKTION|ACTION)\s*:/i.test(generated.generatedText)) {
    generated = { ...generated, generatedText: paxIntentCore.stripPaxActions(generated.generatedText) };
  }
  const text = request.kind === 'boarding'
    ? boardingVoiceCore.finalizeBoardingText({
      generatedText: generated.generatedText,
      fallbackText: request.fallbackText,
      taskDomain: request.taskDomain
    })
    : (boardingVoiceCore.normalizeSpokenText(generated.generatedText) || request.text || request.fallbackText);
  if (!text) throw voiceError('voice_text_generation_empty', 502, 'Voice-Textgenerierung lieferte keinen verwendbaren Text.');
  // Text that is not the generated line is a German fallback.
  if (request.language === 'en' && text !== boardingVoiceCore.normalizeSpokenText(generated.generatedText)) {
    const translated = await translateFixedLine({ apiKey, request, fetchRemote, line: text, router });
    if (translated) return translated;
  }
  return { text, textModel: generated.textModel,
    ...(generated.finishReason ? { finishReason: generated.finishReason } : {}),
    ...(generated.trimmedFromChars ? { trimmedFromChars: generated.trimmedFromChars } : {}) };
}

// Kontingentansage: nach einer Frage höchstens alle fünf Minuten, bei Ansagen ohne Frage höchstens einmal je Stunde.
const QUOTA_NOTICE_GAP_MS = 5 * 60 * 1000;
const QUOTA_NOTICE_UNASKED_GAP_MS = 60 * 60 * 1000;
const LIBRARY_RETRY_DELAY_MS = 2500;

function waitMs(ms, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener?.('abort', () => { clearTimeout(timer); const e = new Error('aborted'); e.name = 'AbortError'; reject(e); }, { once: true });
  });
}

// Stimme stabil halten (Bibliotheksstimmen gibt es nur bei 3.8 Flash TTS): Ist die Stimme der Person eine
// Bibliotheksstimme, versucht 3.8 nur diese (bei 429/5xx einmal nach kurzer Pause erneut) statt im selben
// Modell auf eine Standardstimme zu springen. Erst wenn 3.8 ganz ausfaellt, spricht ein aelteres Modell mit
// Standardstimme. Lehnt 3.8 die Stimme selbst ab (4xx ausser 429), gelten wie bisher die Standardstimmen.
async function synthesizeGeminiModel({ apiKey, request, fetchRemote, model, signal = null }) {
  let lastStatus = 0;
  const wanted = boardingVoiceCore.voiceCandidates('gemini', request.speaker, request.voiceName, { model, language: request.language });
  // Vorrat: ein einziger Abruf in genau dieser Stimme; bei einem Abruflimit wartet er, statt andere Stimmen zu probieren.
  const candidates = request.singleAttempt === true ? wanted.slice(0, 1) : wanted;
  const holdLibrary = boardingVoiceCore.isLibraryVoice(candidates[0]);
  let retried = request.singleAttempt === true;
  for (let index = 0; index < candidates.length; index += 1) {
    const voiceName = candidates[index];
    try {
      const response = await fetchRemote(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [boardingVoiceCore.geminiTtsPart(model, request.text, request.speaker, request.ttsStyle, request.language)] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } }
          }
        }),
        ...(signal ? { signal } : {})
      });
      lastStatus = Number(response?.status) || 0;
      if (!response?.ok) {
        // Kontingent leer: Eine andere Stimme oder ein zweiter Versuch ändert daran nichts.
        if (response?.quotaHeld === true) break;
        const transient = lastStatus === 429 || lastStatus >= 500;
        if (holdLibrary && index === 0 && transient) {
          if (!retried) { retried = true; await waitMs(LIBRARY_RETRY_DELAY_MS, signal); index -= 1; continue; }
          break;
        }
        if (lastStatus === 429) break;
        continue;
      }
      const data = await response.json();
      // Alle Audioteile gleichen Formats hintereinander (frueher nur das erste Stueck: Ansage brach ab).
      const audioParts = (Array.isArray(data?.candidates?.[0]?.content?.parts) ? data.candidates[0].content.parts : [])
        .map(part => part?.inlineData || part?.inline_data).filter(inline => inline?.data);
      const mimeType = audioParts[0]?.mimeType || audioParts[0]?.mime_type;
      const audio = Buffer.concat(audioParts.filter(inline => (inline.mimeType || inline.mime_type) === mimeType)
        .map(inline => Buffer.from(String(inline.data), 'base64')));
      const finishReason = String(data?.candidates?.[0]?.finishReason || '').trim().toUpperCase();
      if (audio.length) return { ...normalizeGeminiAudio(audio, mimeType), model, voiceName,
        ...(audioParts.length > 1 ? { audioParts: audioParts.length } : {}),
        ...(finishReason && finishReason !== 'STOP' ? { finishReason } : {}) };
    } catch (error) {
      if (error?.name === 'AbortError' || error?.code === 'voice_generation_disabled') throw error;
    }
  }
  throw voiceError('voice_provider_error', 502, `Gemini TTS ${model} antwortete ohne Audio${lastStatus ? ` (HTTP ${lastStatus})` : ''}.`);
}

async function synthesizeGemini({ apiKey, request, fetchRemote, attemptMs = TTS_ATTEMPT_MS, log = () => {} }) {
  const baseModels = request.ttsModels.length ? request.ttsModels : boardingVoiceCore.GEMINI_TTS_MODELS;
  const intercom = request.paxMenuRequest === true;
  const models = intercom ? [baseModels[0], ...baseModels] : baseModels;
  if (intercom) attemptMs = Math.min(attemptMs, PAX_TTS_ATTEMPT_MS);
  // Kein Wettlauf, wenn die Person eine Bibliotheksstimme hat: das schnellere Ersatzmodell spraeche sonst
  // mit einer anderen Stimme.
  const libraryFirst = models[0] === boardingVoiceCore.LIBRARY_TTS_MODEL
    && Boolean(boardingVoiceCore.libraryVoice(request.speaker, request.language));
  if (request.ttsHedgeEnabled !== true || models.length < 2 || libraryFirst) {
    let lastError = null;
    for (const model of models) {
      try {
        const result = await timedAttempt(attemptMs, signal => synthesizeGeminiModel({ apiKey, request, fetchRemote, model, signal }));
        if (result?.timedOut) {
          log(`VOICE_TTS_ATTEMPT model=${model} status=timeout ms=${attemptMs}${intercom ? ' intercom=1' : ''}`);
          lastError = voiceError('voice_provider_timeout', 504, `Gemini TTS ${model} antwortete nicht rechtzeitig.`);
          continue;
        }
        return result;
      } catch (error) {
        if (error?.code === 'voice_generation_disabled') throw error;
        lastError = error;
      }
    }
    throw lastError || voiceError('voice_provider_error', 502, 'Gemini TTS antwortete ohne Audio.');
  }
  const canAbort = typeof AbortController === 'function';
  const primaryController = canAbort ? new AbortController() : null;
  const fallbackController = canAbort ? new AbortController() : null;
  return new Promise((resolve, reject) => {
    let settled = false;
    let primaryDone = false;
    let fallbackStarted = false;
    let fallbackDone = false;
    let lastError = null;
    let timer = null;
    let deadline = null;
    const finish = (result, source) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(deadline);
      try {
        if (source === 'primary') fallbackController?.abort();
        else primaryController?.abort();
      } catch (_) {}
      resolve(result);
    };
    const maybeReject = () => {
      if (!settled && primaryDone && fallbackDone) {
        settled = true;
        clearTimeout(timer);
        clearTimeout(deadline);
        reject(lastError || voiceError('voice_provider_error', 502, 'Gemini TTS antwortete ohne Audio.'));
      }
    };
    const startFallback = () => {
      if (settled || fallbackStarted) return;
      fallbackStarted = true;
      synthesizeGeminiModel({ apiKey, request, fetchRemote, model: models[1], signal: fallbackController?.signal })
        .then((result) => finish(result, 'fallback'))
        .catch((error) => { if (error?.name !== 'AbortError') lastError = error; })
        .finally(() => { fallbackDone = true; maybeReject(); });
    };
    synthesizeGeminiModel({ apiKey, request, fetchRemote, model: models[0], signal: primaryController?.signal })
      .then((result) => finish(result, 'primary'))
      .catch((error) => {
        if (error?.name !== 'AbortError') lastError = error;
        startFallback();
      })
      .finally(() => { primaryDone = true; maybeReject(); });
    timer = setTimeout(startFallback, request.ttsHedgeDelayMs);
    // Both models silent: abort both instead of holding the generation slot forever.
    deadline = setTimeout(() => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { primaryController?.abort(); fallbackController?.abort(); } catch (_) {}
      reject(voiceError('voice_provider_timeout', 504, 'Gemini TTS antwortete nicht rechtzeitig.'));
    }, Math.max(0, Number(request.ttsHedgeDelayMs) || 0) + attemptMs);
  });
}

function createTrackerVoiceService(options = {}) {
  const audioControl = options.audioControl || null;
  const provider = normalizeVoiceProvider(options.provider);
  const apiKey = provider === VOICE_PROVIDER ? String(options.apiKey || '').trim() : '';
  const canGenerateVoice = () => {
    if (!audioControl) return true;
    const settings = audioControl.snapshot().settings;
    return settings.enabled !== false && settings.paxEnabled !== false;
  };
  const fetchSpeech = (...args) => {
    if (!canGenerateVoice()) throw voiceError('voice_generation_disabled', 409, 'Passagierstimmen-Generierung deaktiviert.');
    return fetchRemote(...args);
  };
  const log = typeof options.log === 'function' ? options.log : () => {};
  const now = typeof options.now === 'function' ? options.now : Date.now;
  // Kontingentwächter vor jedem Gemini-Abruf. quota: false, wenn fetchRemote schon durch einen läuft (Freiflug-Kern).
  const quota = options.quota === false ? null : createGeminiQuota({ log, now });
  const plainFetch = typeof options.fetchRemote === 'function' ? options.fetchRemote : globalThis.fetch;
  const fetchRemote = quota ? quota.wrap(plainFetch) : plainFetch;
  const companionGraceMs = Number.isFinite(options.companionPlaybackGraceMs) ? Math.max(0, options.companionPlaybackGraceMs) : COMPANION_PLAYBACK_GRACE_MS;
  // Nur fuer Tests kuerzer; im Betrieb gelten TRANSCRIBE_ATTEMPT_MS / TRANSCRIBE_BUDGET_MS.
  const transcribeLimits = { attemptMs: Number(options.transcribeAttemptMs) || 0, budgetMs: Number(options.transcribeBudgetMs) || 0 };
  // Tarif (Desktop: Gemini-Tarif) und fuer den Rest der Sitzung gemerkte Ausfaelle je Modell.
  const modelRouter = options.modelRouter || createGeminiModelRouter({ log, now, plan: options.geminiPlan, sttPin: options.sttPin });
  const maxEntries = Math.max(4, Math.min(256, Number(options.maxEntries) || DEFAULT_MAX_ENTRIES));
  const maxAudioBytes = Math.max(1024 * 1024, Number(options.maxAudioBytes) || DEFAULT_MAX_AUDIO_BYTES);
  const maxPendingJobs = Math.max(1, Math.min(64, Number(options.maxPendingJobs) || DEFAULT_MAX_PENDING_JOBS));
  const maxProviderConcurrency = Math.max(1, Math.min(4, Number(options.maxProviderConcurrency) || DEFAULT_MAX_PROVIDER_CONCURRENCY));
  // Kuerzer nur in Tests.
  const ttsAttemptMs = Number(options.ttsAttemptMs) > 0 ? Number(options.ttsAttemptMs) : TTS_ATTEMPT_MS;
  // streamSpeech aus tracker-companion-speech-stream.js (vom Aufrufer übergeben, sonst Ringimport); ohne sie kein Stream.
  const streamSpeech = typeof options.streamSpeech === 'function' ? options.streamSpeech : null;
  const streamFirstMs = Number(options.streamFirstMs) > 0 ? Number(options.streamFirstMs) : STREAM_FIRST_MS;
  const streamRestWaitMs = Number(options.streamRestWaitMs) > 0 ? Number(options.streamRestWaitMs) : STREAM_REST_WAIT_MS;
  const jobSlotMaxMs = Number(options.jobSlotMaxMs) > 0 ? Number(options.jobSlotMaxMs) : DEFAULT_JOB_SLOT_MAX_MS;
  const playbackJobTtlMs = Math.max(60000, Math.min(24 * 60 * 60 * 1000,
    Number(options.playbackJobTtlMs) || DEFAULT_PLAYBACK_JOB_TTL_MS));
  const storageFile = String(options.storageFile || '').trim();
  const audioCueDirectory = options.audioCueDirectory === false
    ? ''
    : path.resolve(String(options.audioCueDirectory || path.join(__dirname, '..', 'audio-cues')));
  const io = options.io && typeof options.io === 'object' ? options.io : fs;
  const staticSurveyCatalogPath = path.resolve(String(options.staticSurveyCatalogPath || path.join(__dirname, '..', 'audio-pax', 'gemini-survey-v1', 'catalog.json')));
  const staticTrainingCatalogPath = path.resolve(String(options.staticTrainingCatalogPath || path.join(__dirname, '..', 'audio-pax', 'gemini-training-v1', 'catalog.json')));
  const records = new Map();
  // Rangfolge im Training (T5): Nur Ansagen mit priority nehmen daran teil, ohne sie gilt überall die alte Reihenfolge.
  const PRIORITIES = ['urgent', 'result', 'reply', 'reminder', 'hint'];
  const mainOf = record => record.stream?.main || record;
  const priorityOf = record => mainOf(record).priority || '';
  // Funkt der Pilot oder spricht er gerade ins Intercom?
  const pilotTalking = () => { try { return options.pilotTalking?.() === true; } catch (_) { return false; } };
  // Sofortansage, die noch niemand hört: abgelaufen oder von der Lage überholt? Dann weg damit statt zu spät.
  function urgentDue(record) {
    if (record.priority !== 'urgent' || record.startedAt) return true;
    let due = !(now() > record.validUntil);
    if (due && record.stillDue) { try { due = record.stillDue() !== false; } catch (_) {} }
    if (due) return true;
    log(`VOICE_URGENT_DROPPED effectId=${record.effectId} reason=${now() > record.validUntil ? 'late' : 'corrected'} status=${record.status}`);
    cancel(record.effectId, 'voice_outdated');
    return false;
  }
  function urgentWaiting() {
    const waiting = [...records.values()].filter(record => record.priority === 'urgent' && record.status === 'ready' && record.playback?.status === 'available');
    return waiting.length > 0 && !pilotTalking() && waiting.some(record => urgentDue(record) && checkPlaybackGuard(record.effectId));
  }
  // Einer Sofortansage weichen Antwort, Bemerkung und Erinnerung; die Erinnerung spricht danach weiter. Missionsansagen nie.
  const yieldsToUrgent = record => ['reply', 'reminder', 'hint'].includes(priorityOf(record));
  function finishInterrupted(record) {
    const main = mainOf(record);
    main.preempted = false;
    main.interrupted = true;
    if (streamOpen(main)) { closeStream(main.stream, 'released', 'urgent'); return; }
    main.playback = { status: 'released', ownerClientId: '', leaseUntil: 0, completedAt: 0 };
    main.updatedAt = now();
    playbackGuards.delete(main.effectId);
    persist();
    settlePlaybackWaiters(main.effectId, { status: 'released', completed: false, job: publicRecord(main) });
  }
  // Read-only occupancy for voluntary speech. Never claim jobs or mutate
  // playback order while checking. Only the exact clip being played is exempt.
  const companionListeners=new Set();
  // ownId: eigener Clip, oder eine Prüffunktion, wenn eine Ansage aus mehreren Teilen besteht.
  const ownClip=(record,ownId)=>record.transient && (typeof ownId==='function' ? ownId(record.effectId)===true : record.effectId===ownId);
  function watchCompanionAudio(ownId,stop) {
    const entry={ownId,stop};
    companionListeners.add(entry);
    return ()=>companionListeners.delete(entry);
  }
  function notifyCompetingAudio(record) {
    if (!companionListeners.size || record.playback?.status!=='available') return;
    for (const entry of [...companionListeners]) {
      if (ownClip(record,entry.ownId)) continue;
      try { entry.stop(); } catch { /* Optional speech cannot block other jobs. */ }
    }
  }
  function companionAudioState(ownId) {
    const timestamp=now();
    let warning=false,audioBusy=false;
    for (const record of records.values()) {
      if (ownClip(record,ownId)) continue;
      const state=record.playback?.status;
      if (state!=='available' && state!=='claimed') continue;
      if (record.clips) {
        if (record.expiresAt>=timestamp || (state==='claimed' && record.playback.leaseUntil>timestamp)) warning=true;
      } else if (record.status==='pending' || (record.status==='ready' &&
          (Buffer.isBuffer(record.audio) || record.cue?.filePath || record.cueSequence?.before?.length || record.cueSequence?.after?.length))) {
        audioBusy=true;
      }
    }
    return {warning,audioBusy};
  }
  const playbackClients = new Map();
  const playbackGuards = new Map();
  const isMissionPlaybackAllowed = typeof options.isMissionPlaybackAllowed === 'function' ? options.isMissionPlaybackAllowed : null;
  // Language of the mission the line belongs to ('en' | 'de'); the request may also carry it.
  const missionLanguage = typeof options.missionLanguage === 'function' ? options.missionLanguage : null;
  function checkPlaybackGuard(effectId) {
    const record = records.get(effectId);
    if (!record) { playbackGuards.delete(effectId); return true; }
    if (record.playback?.status === 'completed') return true;
    if (record.requiresScopeBinding) return false;
    const guard = playbackGuards.get(effectId);
    // Scoped recovery waits for the authority callback or a dispatcher rebind.
    // Never infer ownership from an opaque effect ID or from a speaker name.
    if (record.missionScope && !isMissionPlaybackAllowed && !guard) return false;
    if (record.missionScope && isMissionPlaybackAllowed && !isMissionPlaybackAllowed(record.missionScope)
        || guard && !guard()) { cancel(effectId, 'mission_end'); return false; }
    return true;
  }
  function reconcileMissionScopes() {
    for (const record of records.values()) checkPlaybackGuard(record.effectId);
  }
  // Laufende Antwortzuege (prozesslokal, nie gespeichert): Abbruch des Auftrags beendet auch seine Abrufe.
  const paxTurnAborts = new WeakMap();
  const streamAborts = new WeakMap();
  const providerQueue = [];
  const newJobTimestamps = [];
  const playbackWaiters = new Map();
  const playbackClaimWaiters = new Map();
  let totalAudioBytes = 0;
  let activeProviderJobs = 0;

  const configured = Boolean(apiKey && typeof fetchRemote === 'function');
  const supportsStaticSurvey = request => request?.kind === 'poi' && request?.taskDomain === 'mapping_survey'
    && STATIC_SURVEY_CLIP_KEYS.has(String(request?.staticClipKey || ''));
  const supportsStaticTraining = request => request?.kind === 'poi' && STATIC_TRAINING_TASK_DOMAINS.has(request?.taskDomain)
    && STATIC_TRAINING_CLIP_KEY_PATTERN.test(String(request?.staticClipKey || ''));

  async function resolveStaticCatalogAudio(request, catalogPath, modelName, supportsRequest) {
    if (!supportsRequest(request) || request.synthesizeAudio === false) return null;
    try {
      const catalog = JSON.parse(await (io.promises?.readFile || fs.promises.readFile)(catalogPath, 'utf8'));
      const takes = Array.isArray(catalog?.clips?.[request.staticClipKey]?.takes) ? catalog.clips[request.staticClipKey].takes : [];
      const candidates = boardingVoiceCore.voiceCandidates('gemini', request.speaker, request.voiceName, { language: request.language });
      const take = candidates.map(voice => takes.find(entry => String(entry?.voice || '').toLowerCase() === String(voice).toLowerCase()))
        .find(Boolean);
      const rel = String(take?.path || '').replace(/\\/g, '/');
      if (!take || !/^clips\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.wav$/.test(rel)) return null;
      const filePath = path.resolve(path.dirname(catalogPath), rel);
      if (!filePath.startsWith(path.dirname(catalogPath) + path.sep)) return null;
      const audio = Buffer.from(await (io.promises?.readFile || fs.promises.readFile)(filePath));
      return audio.length ? { audio, contentType: String(take.mimeType || 'audio/wav'), voiceName: String(take.voice || ''), model: modelName } : null;
    } catch (_) { return null; }
  }

  // Feste Ansage bei erschöpftem Kontingent (User 28.12.2026), liegt dem Tracker bei und braucht keinen Abruf. Eigener Ton
  // statt Ersatz für die Antwort: Was nie zu hören war, gilt auch nicht als gehört. asked: Der Pilot wartet auf eine Antwort.
  // Liefert, ob die Ansage kommt; reason ist der Grund für die Anzeige.
  let quotaNoticeAt = -Infinity, quotaNoticeKind = '';
  function quotaNotice({ models = [], asked = true, language = 'de' } = {}) {
    const reason = quota?.failure(models) || '';
    if (!reason || !canGenerateVoice()) return { reason, played: false };
    const gap = asked ? QUOTA_NOTICE_GAP_MS : QUOTA_NOTICE_UNASKED_GAP_MS;
    if (now() - quotaNoticeAt < gap && quotaNoticeKind === reason) return { reason, played: false };
    let body;
    try { body = fs.readFileSync(path.join(__dirname, '..', 'audio-pax', 'gemini-quota-v1', `quota-${reason}-${language === 'en' ? 'en' : 'de'}.wav`)); }
    catch (_) { log('GEMINI_QUOTA_NOTICE result=clip_missing'); return { reason, played: false }; }
    quotaNoticeAt = now(); quotaNoticeKind = reason;
    log(`GEMINI_QUOTA_NOTICE kind=${reason} asked=${asked ? 1 : 0}`);
    playCompanion({ effectId: 'companion:quota-' + crypto.randomUUID(), body, contentType: 'audio/wav', reply: asked }, new AbortController().signal)
      .then(done => log(`GEMINI_QUOTA_NOTICE result=${done ? 'played' : 'not_played'}`)).catch(() => {});
    return { reason, played: true };
  }
  const speechModels = request => (request?.ttsModels?.length ? request.ttsModels : boardingVoiceCore.GEMINI_TTS_MODELS);

  const resolveStaticSurveyAudio = request => resolveStaticCatalogAudio(request, staticSurveyCatalogPath, 'static-survey', supportsStaticSurvey);
  const resolveStaticTrainingAudio = request => resolveStaticCatalogAudio(request, staticTrainingCatalogPath, 'static-training', supportsStaticTraining);

  function resolveAudioCue(cue) {
    const source = cue && typeof cue === 'object' && !Array.isArray(cue) ? cue : {};
    const id = boardingVoiceCore.normalizeCueId(source.id);
    if (!audioCueDirectory || id === 'none') return null;
    try {
      const availableNames = io.readdirSync(audioCueDirectory, { withFileTypes: true })
        .filter((entry) => entry?.isFile?.() && /\.mp3$/i.test(entry.name))
        .map((entry) => entry.name);
      const assetName = boardingVoiceCore.selectAudioCueAsset({
        id,
        variantSeed: String(source.variantSeed || '').trim().slice(0, 500)
      }, availableNames);
      if (!assetName) return null;
      return {
        id,
        variantSeed: String(source.variantSeed || '').trim().slice(0, 500),
        gain: Math.max(0, Math.min(1, Number(source.gain) || 0.38)),
        assetName,
        filePath: path.join(audioCueDirectory, assetName)
      };
    } catch (_) {
      return null;
    }
  }

  function publicRecord(record) {
    if (!record) return null;
    const playback = record.playback || {};
    return {
      effectId: record.effectId,
      kind: record.kind || 'direct',
      ...(record.clips ? { clips: [...record.clips], expiresAt: record.expiresAt } : {}),
      synthesizeAudio: record.synthesizeAudio !== false,
      status: record.status,
      provider: record.provider,
      model: record.model || '',
      textModel: record.textModel || '',
      voiceName: record.voiceName || '',
      text: record.text || '',
      ...(Array.isArray(record.paxActions) && record.paxActions.length ? { paxActions: [...record.paxActions] } : {}),
      ...(record.reply === true ? { reply: true } : {}),
      ...(record.streamed === true ? { streamed: true } : {}),
      ...(record.interrupted === true ? { interrupted: true } : {}),
      speaker: { ...record.speaker },
      cue: {
        id: record.cue?.id || 'none',
        assetName: record.cue?.assetName || '',
        audioAvailable: Boolean(record.cue?.filePath),
        gain: Number(record.cue?.gain) || 0
      },
      cueSequence: {
        before: (record.cueSequence?.before || []).map(cue => ({ id: cue.id, assetName: cue.assetName || '', audioAvailable: Boolean(cue.filePath), gain: Number(cue.gain) || 0, delayMs: Number(cue.delayMs) || 0 })),
        after: (record.cueSequence?.after || []).map(cue => ({ id: cue.id, assetName: cue.assetName || '', audioAvailable: Boolean(cue.filePath), gain: Number(cue.gain) || 0, delayMs: Number(cue.delayMs) || 0 }))
      },
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      audioAvailable: record.status === 'ready' && Buffer.isBuffer(record.audio),
      contentType: record.contentType || '',
      byteLength: Number(record.audio?.length) || 0,
      error: record.error || '',
      playback: {
        status: playback.status || 'available',
        ownerClientId: playback.ownerClientId || '',
        position: playback.position ? { ...playback.position } : { stage: 'cue', offset: 0 },
        leaseUntil: Number(playback.leaseUntil) || null,
        completedAt: Number(playback.completedAt) || null
      }
    };
  }

  // --- Gestreamte Missionsansagen (Umbauplan §26.13) -----------------------------------------------------------
  // Der Auftrag (effectId) trägt den ganzen Text und den ersten Teil. Jeder Folgeteil ist ein eigener, nie
  // gespeicherter Wiedergabeauftrag ohne Text und wird erst freigegeben, wenn der vorige ausgesprochen ist. Nach außen
  // bleibt es ein Auftrag: Beendet, abgebrochen oder gescheitert meldet waitForPlayback(effectId) genau einmal.
  function streamOpen(record) { return !!record?.stream && !record.stream.result; }
  // Was von einer gestreamten Ansage gespeichert wird. Ist der Stream ganz da: der ganze Ton mit der erreichten Stelle,
  // nach einem Neustart geht es dort weiter wie bei einer Ansage am Stück. Sonst vor dem ersten Ton nichts (wird neu
  // erzeugt) und danach nur ein Vermerk ohne Ton (wird nie neu gesprochen).
  function streamSnapshot(record) {
    const { stream } = record;
    if (!stream) return { audio: null, note: true, playback: record.playback };
    if (stream.result) return { audio: null, note: true, playback: record.playback };
    if (!stream.ended?.ok) return stream.heardAt ? { audio: null, note: true, playback: { status: 'released' } } : null;
    stream.whole ||= pcmToWav(Buffer.concat(stream.bodies.map(body => body.subarray(44))), 24000);
    const cueSequence = { before: record.cueSequence?.before || [], after: stream.after };
    if (!stream.played) return { audio: stream.whole, cueSequence, playback: record.playback };
    const current = stream.parts[stream.played - 1]?.playback.position;
    const before = stream.bodies.slice(0, stream.played).reduce((sum, body) => sum + wavDurationMs(body), 0) / 1000;
    const position = stream.played >= stream.bodies.length
      ? (/^after:/.test(current?.stage || '') ? current : { stage: 'after:0', offset: 0 })
      : { stage: 'audio', offset: before + (current?.stage === 'audio' ? current.offset : 0) };
    return { audio: stream.whole, cueSequence, playback: { status: 'available', position } };
  }

  // Beendet den Stream und verwirft alle Folgeteile. result: done | partial | released | cancelled | expired
  function closeStream(stream, result, reason = '') {
    if (stream.result) return;
    stream.result = result;
    clearTimeout(stream.restTimer);
    stream.controller.abort();
    for (const part of stream.parts) {
      if (records.get(part.effectId) !== part) continue;
      records.delete(part.effectId);
      playbackGuards.delete(part.effectId);
      totalAudioBytes = Math.max(0, totalAudioBytes - (part.audio?.length || 0));
    }
    stream.bodies = []; stream.whole = null;
    const { main } = stream, completed = result === 'done';
    log(`VOICE_TTS_STREAM effectId=${main.effectId} result=${result}${reason ? ` reason=${reason}` : ''} firstMs=${stream.firstMs} claimMs=${stream.heardAt ? stream.heardAt - stream.startedAt : '-'} parts=${stream.parts.length + 1} played=${stream.played}`);
    if (result === 'cancelled') return; // cancel() meldet selbst.
    const timestamp = now();
    main.playback = completed
      ? { status: 'completed', ownerClientId: main.playback.ownerClientId || '', leaseUntil: 0, completedAt: timestamp }
      : { status: 'released', ownerClientId: '', leaseUntil: 0, completedAt: 0 };
    main.updatedAt = timestamp;
    playbackGuards.delete(main.effectId);
    persist();
    const status = completed ? 'completed' : result === 'expired' ? 'expired' : 'released';
    settlePlaybackWaiters(main.effectId, { status, completed, job: publicRecord(main) });
    settlePlaybackClaimWaiters(main.effectId, { status, claimed: stream.heardAt > 0, job: publicRecord(main) });
  }

  // Der zuletzt freigegebene Teil ist ausgesprochen: nächsten freigeben, auf ihn warten oder abschließen.
  function advanceStream(stream) {
    if (stream.result) return;
    const next = stream.parts[stream.played - 1];
    if (next) {
      clearTimeout(stream.restTimer);
      stream.restTimer = null;
      next.playback.status = 'available';
      next.updatedAt = now();
      notifyCompetingAudio(next);
      if (stream.ended?.ok) persist();
    } else if (stream.ended) closeStream(stream, stream.ended.ok ? 'done' : 'partial', stream.ended.ok ? '' : 'stream_broken');
    else if (!stream.restTimer) stream.restTimer = setTimeout(() => closeStream(stream, 'partial', 'rest_late'), streamRestWaitMs);
  }

  // body null: Schlussteil nur mit den Tönen, die nach der Ansage kommen (cueSequence.after).
  function addStreamPart(stream, body) {
    if (stream.result) return;
    const { main } = stream, timestamp = now();
    const waiting = stream.played === stream.parts.length + 1;
    // createdAt des Auftrags: Die Teile bleiben in der Reihenfolge zusammen vor später bestellten Ansagen.
    const part = { effectId: `${stream.id}:${stream.parts.length + 2}`, kind: main.kind, transient: true, stream, status: 'ready', ...(main.reply === true ? { reply: true } : {}),
      provider: main.provider, model: main.model, voiceName: main.voiceName, speaker: main.speaker, text: '',
      audio: body, contentType: body ? 'audio/wav' : '', ...(body ? {} : { cueSequence: { before: [], after: stream.after } }), missionScope: main.missionScope, createdAt: main.createdAt, updatedAt: timestamp,
      playback: { status: 'deferred', ownerClientId: '', leaseUntil: 0, completedAt: 0 } };
    stream.parts.push(part);
    records.set(part.effectId, part);
    if (stream.guard) playbackGuards.set(part.effectId, stream.guard);
    if (body) { stream.bodies.push(body); totalAudioBytes += body.length; }
    evict();
    if (waiting && checkPlaybackGuard(part.effectId)) advanceStream(stream);
  }

  // Liefert true, sobald der erste Teil bereitliegt; false = kein Ton, der Aufrufer spricht am Stück.
  async function streamAnswer(record, request) {
    const controller = new AbortController();
    const startedAt = now();
    streamAborts.set(record, controller);
    let timer = null, timedOut = false, head = null, source = null;
    try {
      source = streamSpeech({ fetchRemote: fetchSpeech, apiKey, text: request.text, speaker: request.speaker, voiceName: request.voiceName,
        language: request.language, ttsStyle: request.ttsStyle, signal: controller.signal });
      head = await Promise.race([source.first, new Promise(resolve => { timer = setTimeout(() => { timedOut = true; resolve(null); }, streamFirstMs);
        controller.signal.addEventListener('abort', () => resolve(null), { once: true }); })]);
    } catch (_) { head = null; } finally { clearTimeout(timer); streamAborts.delete(record); }
    if (record.cancelled === true) {
      controller.abort();
      log(`VOICE_TTS_STREAM effectId=${record.effectId} result=cancelled ms=${now() - startedAt} parts=0`);
      return true;
    }
    if (!head) {
      controller.abort();
      const failure = timedOut ? 'timeout' : (await source?.ended)?.error || 'error';
      log(`VOICE_TTS_STREAM effectId=${record.effectId} result=fallback reason=${failure} ms=${now() - startedAt}`);
      return false;
    }
    const stream = { id: 'pax-part:' + crypto.randomUUID(), main: record, controller, startedAt, firstMs: now() - startedAt, heardAt: 0, played: 0,
      parts: [], bodies: [head.body], whole: null, after: record.cueSequence?.after || [], ended: null, restTimer: null, result: '', guard: playbackGuards.get(record.effectId) || null };
    record.stream = stream;
    record.streamed = true;
    // Töne nach der Ansage gehören ans Ende des letzten Teils, nicht hinter den ersten.
    if (stream.after.length) record.cueSequence = { ...record.cueSequence, after: [] };
    record.audio = head.body;
    record.contentType = 'audio/wav';
    record.model = boardingVoiceCore.LIBRARY_TTS_MODEL;
    record.voiceName = source.voiceName;
    (async () => {
      for (let part = await head.rest; part && !stream.result; part = await part.rest) addStreamPart(stream, part.body);
      if (stream.result) return;
      const ended = await source.ended;
      if (stream.result) return;
      if (ended.ok && stream.after.some(cue => cue.filePath)) addStreamPart(stream, null);
      stream.ended = ended;
      if (ended.ok && request.fixedLine) storeLine(request, { audio: pcmToWav(Buffer.concat(stream.bodies.map(body => body.subarray(44))), 24000),
        contentType: 'audio/wav', model: record.model, voiceName: record.voiceName });
      if (ended.ok) persist();
      if (stream.played > stream.parts.length) advanceStream(stream);
    })();
    return true;
  }

  // Abgelaufen? Folgeteile eines Streams richten sich nach ihrem Auftrag, wartende Teile verfallen nicht für sich.
  function playbackExpired(record, timestamp) {
    if (record.clips) return timestamp > record.expiresAt;
    const main = record.stream?.main || record;
    if (record.playback?.status === 'deferred') return main === record && timestamp - record.createdAt > PREPARED_JOB_MAX_AGE_MS;
    return timestamp - Number(main.activatedAt || record.createdAt || timestamp) > playbackJobTtlMs;
  }

  function evict() {
    if (records.size <= maxEntries && totalAudioBytes <= maxAudioBytes) return;
    const candidates = [...records.values()]
      .filter((record) => !streamOpen(record) && !['pending', 'text_blocked'].includes(record.status) && record.playback?.status !== 'claimed')
      .sort((left, right) => left.updatedAt - right.updatedAt);
    for (const record of candidates) {
      if (records.size <= maxEntries && totalAudioBytes <= maxAudioBytes) break;
      records.delete(record.effectId);
      totalAudioBytes -= Number(record.audio?.length) || 0;
    }
  }

  // Immutable audio blobs are written once; small metadata is replaced atomically.
  // Legacy v1 inline-audio files are still readable and migrate on the next save.
  const audioDirectory = storageFile + '.audio';
  const audioHashes = new WeakMap();
  const writtenAudio = new Set();
  let cacheDirectoryReady = false, prunedAudioSignature = null;
  let persistenceDirty = false;
  let persistencePromise = null;
  async function writeCache() {
    const temporaryFile = `${storageFile}.tmp`;
    let file;
    try {
      const rows = [...records.values()]
        .filter(record => !record.transient && !record.clips && record.priority !== 'urgent' && record.status === 'ready' && (Buffer.isBuffer(record.audio) || record.synthesizeAudio === false || record.streamed))
        .map(record => ({ record, saved: record.streamed ? streamSnapshot(record) : { audio: record.audio, playback: record.playback } }))
        .filter(({ saved }) => saved)
        .map(({ record, saved }) => {
          const { audio } = saved;
          if (Buffer.isBuffer(audio) && !audioHashes.has(audio)) {
            audioHashes.set(audio, crypto.createHash('sha256').update(audio).digest('hex'));
          }
          const metadata = {
            effectId: record.effectId,
            fingerprint: record.fingerprint,
            kind: record.kind || 'direct',
            // Missing metadata stays unknown across rewrites; null explicitly
            // marks new non-mission audio and may be restored independently.
            ...(record.requiresScopeBinding ? {} : { missionScope: record.missionScope || null }),
            synthesizeAudio: record.synthesizeAudio !== false,
            provider: record.provider,
            speaker: record.speaker,
            cue: record.cue ? {
              id: record.cue.id,
              variantSeed: record.cue.variantSeed,
              gain: record.cue.gain,
              assetName: record.cue.assetName
            } : null,
            cueSequence: Object.fromEntries(['before', 'after'].map(stage => [stage, ((saved.cueSequence || record.cueSequence)?.[stage] || []).map(cue => ({
              id: cue.id, variantSeed: cue.variantSeed, gain: cue.gain, delayMs: cue.delayMs, assetName: cue.assetName
            }))])),
            status: 'ready',
            createdAt: record.createdAt,
            ...(record.activatedAt ? { activatedAt: record.activatedAt } : {}),
            updatedAt: record.updatedAt,
            text: record.text || '',
            textModel: record.textModel || '',
            contentType: record.contentType || '',
            model: record.model || '',
            voiceName: record.voiceName || '',
            ...(saved.note ? { streamed: true } : {}),
            playback: saved.playback
          };
          return { metadata: JSON.parse(JSON.stringify(metadata)), audio, audioHash: audio ? audioHashes.get(audio) : null };
        });
      if (!cacheDirectoryReady) {
        await io.promises.mkdir(audioDirectory, { recursive: true });
        cacheDirectoryReady = true;
      }
      for (const row of rows) {
        if (!row.audioHash || writtenAudio.has(row.audioHash)) continue;
        const filename = path.join(audioDirectory, row.audioHash + '.audio');
        await io.promises.writeFile(filename + '.tmp', row.audio, { mode: 0o600 });
        await io.promises.rename(filename + '.tmp', filename);
        writtenAudio.add(row.audioHash);
      }
      file = await io.promises.open(temporaryFile, 'w', 0o600);
      await file.writeFile(JSON.stringify({ schema: 'ga.tracker-voice-cache.v2',
        records: rows.map(row => ({ ...row.metadata, audioHash: row.audioHash })) }));
      await file.close();
      file = null;
      await io.promises.rename(temporaryFile, storageFile);
      // Only prune after the new index is committed. Failed index writes must
      // preserve all blobs referenced by the previous recovery state.
      const retained = new Set(rows.map(row => row.audioHash).filter(Boolean));
      const audioSignature = [...retained].sort().join(',');
      try {
        if (audioSignature !== prunedAudioSignature) for (const name of await io.promises.readdir(audioDirectory)) {
          if (!/^[a-f0-9]{64}\.audio$/.test(name) || retained.has(name.slice(0, -6))) continue;
          await io.promises.unlink(path.join(audioDirectory, name));
          writtenAudio.delete(name.slice(0, -6));
        }
        prunedAudioSignature = audioSignature;
      } catch (error) { log(`VOICE_CACHE_PRUNE_ERROR code=${error?.code || error?.message || error}`); }
      return true;
    } catch (error) {
      cacheDirectoryReady = false;
      if (error?.code === 'ENOENT') writtenAudio.clear();
      log(`VOICE_CACHE_WRITE_ERROR code=${error?.code || error?.message || error}`);
      return false;
    } finally {
      if (file) await file.close().catch(() => {});
    }
  }

  function persist() {
    if (!storageFile) return true;
    persistenceDirty = true;
    if (!persistencePromise) {
      persistencePromise = new Promise(resolve => setImmediate(resolve)).then(async () => {
        while (persistenceDirty) {
          persistenceDirty = false;
          if (!await writeCache()) {
            persistenceDirty = true; // A later mutation/flush may retry; no busy loop.
            return false;
          }
        }
        return true;
      }).finally(() => { persistencePromise = null; });
    }
    return true;
  }

  async function flushPersistence() {
    if (persistenceDirty && !persistencePromise) persist();
    return persistencePromise ? await persistencePromise : true;
  }

  function loadPersisted() {
    if (!storageFile || !io.existsSync(storageFile)) return;
    try {
      const parsed = JSON.parse(io.readFileSync(storageFile, 'utf8'));
      if (!['ga.tracker-voice-cache.v1', 'ga.tracker-voice-cache.v2'].includes(parsed?.schema) || !Array.isArray(parsed.records)) return;
      for (const source of parsed.records.slice(-maxEntries)) {
        const effectId = normalizeEffectId(source?.effectId);
        let audio;
        if (parsed.schema === 'ga.tracker-voice-cache.v2') {
          const hash = String(source?.audioHash || '');
          if (hash && !/^[a-f0-9]{64}$/.test(hash)) { log('VOICE_CACHE_AUDIO_INVALID_HASH'); continue; }
          try {
            audio = hash ? io.readFileSync(path.join(audioDirectory, hash + '.audio')) : Buffer.alloc(0);
            if (hash && crypto.createHash('sha256').update(audio).digest('hex') !== hash) throw Error('audio_hash_mismatch');
            if (hash) { audioHashes.set(audio, hash); writtenAudio.add(hash); }
          } catch (error) { log(`VOICE_CACHE_AUDIO_READ_ERROR code=${error?.code || error?.message || error}`); continue; }
        } else audio = Buffer.from(String(source?.audioBase64 || ''), 'base64');
        const synthesizeAudio = source?.synthesizeAudio !== false;
        // Vermerk einer schon angesprochenen gestreamten Ansage: ohne Ton, wird nie neu gesprochen.
        const streamed = source?.streamed === true;
        if ((synthesizeAudio && !audio.length && !streamed) || totalAudioBytes + audio.length > maxAudioBytes) continue;
        const timestamp = Math.max(0, Number(source.updatedAt) || Number(source.createdAt) || now());
        const playback = source.playback && typeof source.playback === 'object' ? source.playback : {};
        const createdAt = Math.max(0, Number(source.createdAt) || timestamp);
        const activatedAt = Math.max(0, Number(source.activatedAt) || 0);
        if (!streamed && playback.status !== 'completed' && playbackExpired({ createdAt, activatedAt, playback }, now())) continue;
        const cue = resolveAudioCue(source.cue);
        const cueSequence = Object.fromEntries(['before', 'after'].map(stage => [stage,
          (Array.isArray(source.cueSequence?.[stage]) ? source.cueSequence[stage].slice(0, CUE_SEQUENCE_LIMITS[stage]) : [])
            .map(entry => ({ ...entry, ...resolveAudioCue(entry), delayMs: Math.max(0, Math.min(CUE_SEQUENCE_LIMITS.delayMs, Number(entry?.delayMs) || 0)) }))
        ]));
        const record = {
          effectId,
          fingerprint: String(source.fingerprint || ''),
          kind: ['poi', 'boarding', 'farewell', 'approach', 'cargo', 'comfort', 'wrong_start', 'off_destination', 'landing_roll', 'cargo_event', 'route_story', 'bush_story', 'weather_preset', 'time_shift', 'pax_distress', 'cargo_distress', 'premature_taxi'].includes(String(source.kind || '').trim().toLowerCase())
            ? String(source.kind || '').trim().toLowerCase()
            : 'direct',
          missionScope: normalizeMissionVoiceScope(source.missionScope),
          requiresScopeBinding: !!isMissionPlaybackAllowed && source.missionScope !== null && !normalizeMissionVoiceScope(source.missionScope) && playback.status !== 'completed',
          synthesizeAudio,
          ...(streamed ? { streamed: true } : {}),
          provider: normalizeVoiceProvider(source.provider),
          speaker: boardingVoiceCore.normalizeSpeaker(source.speaker),
          cue,
          cueSequence,
          status: 'ready',
          createdAt,
          ...(activatedAt ? { activatedAt } : {}),
          updatedAt: timestamp,
          text: String(source.text || '').trim().slice(0, 4000),
          textModel: String(source.textModel || '').trim().slice(0, 100),
          audio: audio.length ? audio : null,
          contentType: String(source.contentType || 'application/octet-stream').slice(0, 120),
          model: String(source.model || '').slice(0, 100),
          voiceName: String(source.voiceName || '').slice(0, 80),
          error: '',
          playback: playback.status === 'completed'
            ? { status: 'completed', ownerClientId: String(playback.ownerClientId || '').slice(0, 160), leaseUntil: 0, completedAt: Number(playback.completedAt) || timestamp }
            : (playback.status === 'deferred'
              ? { status: 'deferred', ownerClientId: '', leaseUntil: 0, completedAt: 0 }
              : { status: playback.status === 'released' ? 'released' : 'available', ownerClientId: '', leaseUntil: 0, completedAt: 0, position: normalizePlaybackPosition(playback.position) }),
          promise: null
        };
        records.set(effectId, record);
        totalAudioBytes += audio.length;
      }
      log(`VOICE_CACHE_LOADED jobs=${records.size} bytes=${totalAudioBytes}`);
    } catch (error) {
      log(`VOICE_CACHE_READ_ERROR code=${error?.code || error?.message || error}`);
    }
  }

  function settlePlaybackWaiters(effectId, result) {
    const waiters = playbackWaiters.get(effectId) || [];
    playbackWaiters.delete(effectId);
    for (const waiter of waiters) {
      clearTimeout(waiter.timer);
      waiter.resolve(result);
    }
  }

  function settlePlaybackClaimWaiters(effectId, result) {
    const waiters = playbackClaimWaiters.get(effectId) || [];
    playbackClaimWaiters.delete(effectId);
    for (const waiter of waiters) {
      clearTimeout(waiter.timer);
      waiter.resolve(result);
    }
  }

  loadPersisted();

  // Fuellsaetze je Stimme (v702, User 10.12.2026): einmal erzeugt, dann auf dem PC gespeichert und bei derselben
  // Stimme sofort wieder abgespielt. Eigener Ordner, damit die Bereinigung des Sprachspeichers sie nicht loescht.
  const fillerDirectory = options.fillerDirectory || (storageFile ? storageFile + '.fillers' : '');
  const FILLER_MAX_FILES = 300;
  // Sofortansagen des Fluglehrers liegen im selben Ordner mit eigener Vorsilbe und eigener Grenze: Rund 20 Sätze je
  // Übung verdrängen so nie die Sätze der Passagiere. Weichen muss, was am längsten nicht gebraucht wurde.
  const LINE_PREFIX = 'line-', LINE_MAX_FILES = Number(options.lineMaxFiles) || 600;
  // Laenger wartet niemand auf einen neuen Fuellsatz; er wird dann fuers naechste Mal fertig erzeugt.
  const fillerRandom = typeof options.random === 'function' ? options.random : Math.random;
  // line: genau dieser Satz statt einer Auswahl aus PAX_FIXED_PHRASES.
  function fillerTools(request, set, line = '') {
    const language = request.language === 'en' ? 'en' : 'de';
    const phrases = line ? [line] : paxIntentCore.PAX_FIXED_PHRASES[set][language];
    const text = phrases[Math.min(phrases.length - 1, Math.floor(Math.max(0, Number(fillerRandom()) || 0) * phrases.length))];
    const firstModel = request.ttsModels.length ? request.ttsModels[0] : boardingVoiceCore.GEMINI_TTS_MODELS[0];
    const voice = String(boardingVoiceCore.voiceCandidates('gemini', request.speaker, request.voiceName, { model: firstModel, language })[0] || '');
    const keyOf = phrase => (line ? LINE_PREFIX : '') + crypto.createHash('sha256').update(JSON.stringify([provider, voice, language, phrase, firstModel])).digest('hex');
    const startedAt = now();
    const readStored = phrase => {
      if (!fillerDirectory) return null;
      try {
        const key = keyOf(phrase);
        const meta = JSON.parse(io.readFileSync(path.join(fillerDirectory, key + '.json'), 'utf8'));
        const audio = io.readFileSync(path.join(fillerDirectory, key + '.audio'));
        // Letzte Nutzung merken: Danach richtet sich, was an der Grenze weicht.
        try { io.utimesSync(path.join(fillerDirectory, key + '.json'), new Date(), new Date()); } catch (_) {}
        return audio.length ? { text: phrase, audio, contentType: meta.contentType || 'audio/wav', model: meta.model || '', voiceName: meta.voiceName || voice } : null;
      } catch (_) { return null; }
    };
    const store = (phrase, result) => {
      // Nur in der gewuenschten Stimme speichern: eine Ersatzstimme (Ausfall) klaenge sonst bei jedem Blick fremd.
      const sameVoice = !voice || String(result.voiceName || '') === voice;
      if (fillerDirectory && result.audio.length && sameVoice) {
        try {
          const key = keyOf(phrase);
          io.mkdirSync(fillerDirectory, { recursive: true });
          io.writeFileSync(path.join(fillerDirectory, key + '.audio'), result.audio);
          io.writeFileSync(path.join(fillerDirectory, key + '.json'), JSON.stringify({ contentType: result.contentType, model: result.model,
            voiceName: result.voiceName, language, createdAt: now() }));
          const limit = line ? LINE_MAX_FILES : FILLER_MAX_FILES;
          const files = io.readdirSync(fillerDirectory).filter(name => name.endsWith('.json') && name.startsWith(LINE_PREFIX) === !!line);
          if (files.length > limit) {
            files.map(name => ({ name, at: io.statSync(path.join(fillerDirectory, name)).mtimeMs })).sort((a, b) => a.at - b.at)
              .slice(0, files.length - limit).forEach(({ name }) => {
                const base = name.slice(0, -5);
                try { io.unlinkSync(path.join(fillerDirectory, base + '.json')); io.unlinkSync(path.join(fillerDirectory, base + '.audio')); } catch (_) {}
              });
          }
        } catch (error) { log(`VOICE_FILLER_WRITE_ERROR code=${error?.code || error?.message || error}`); }
      }
    };
    const synthesize = async phrase => {
      const fillerRequest = { ...request, text: phrase, ttsHedgeEnabled: false, ...(line ? { ttsModels: [firstModel], singleAttempt: true } : {}) };
      const result = await synthesizeGemini({ apiKey, request: fillerRequest, fetchRemote: fetchSpeech, attemptMs: ttsAttemptMs });
      store(phrase, result);
      return { text: phrase, audio: result.audio, contentType: result.contentType, model: result.model, voiceName: result.voiceName };
    };
    return { language, phrases, text, voice, startedAt, keyOf, readStored, store, synthesize };
  }
  // Fester Satz in der Sprache der Mission; ohne englische Fassung bleibt es beim bisherigen Weg.
  const lineFor = (request, line, max = 300) => String((request.language === 'en' ? line?.en : line?.de) || '').trim().slice(0, max);
  function storeLine(request, result) {
    // Mit eigener Regie im Ton (z. B. Übelkeit) taugt der Ton nicht für später.
    if (request.ttsStyle || request.keepLine === false || !Buffer.isBuffer(result.audio)) return;
    try { fillerTools(request, '', request.fixedLine).store(request.fixedLine, result); } catch (_) {}
  }
  // Vorrat an Sofortansagen: einer nach dem anderen und nur, solange keine echte Ansage auf Ton wartet. Fehler (auch
  // Abruflimits) verlängern die Pause; nach mehreren in Folge ruht der Vorrat bis zur nächsten Anforderung.
  const LINE_GAP_MS = Number.isFinite(options.lineGapMs) ? options.lineGapMs : 8000;
  const LINE_RETRY_MS = Number.isFinite(options.lineRetryMs) ? options.lineRetryMs : 60000;
  const LINE_MAX_ERRORS = 4;
  const lineQueue = new Map(), linePreparing = new Map();
  let lineTimer = null, lineErrors = 0, lineReadyAt = 0;
  function scheduleLines(delayMs) {
    if (lineTimer || linePreparing.size || !lineQueue.size) return;
    lineTimer = setTimeout(() => { lineTimer = null; prepareNextLine(); }, delayMs);
    lineTimer.unref?.();
  }
  function prepareNextLine() {
    if (!canGenerateVoice()) { lineQueue.clear(); return; }
    if (activeProviderJobs > 0 || providerQueue.length || now() < lineReadyAt) { scheduleLines(Math.max(Math.min(1000, LINE_GAP_MS), lineReadyAt - now())); return; }
    const [key, item] = lineQueue.entries().next().value || [];
    if (!item) return;
    lineQueue.delete(key);
    if (item.isActive() === false || item.tools.readStored(item.text)) { scheduleLines(0); return; }
    const startedAt = now();
    const job = item.tools.synthesize(item.text).then(result => {
      lineErrors = 0;
      log(`VOICE_LINE_PREPARED voice=${item.tools.voice.slice(0, 40) || '-'} lang=${item.tools.language} ms=${now() - startedAt} bytes=${result.audio.length} open=${lineQueue.size}`);
    }).catch(error => {
      lineErrors += 1;
      log(`VOICE_LINE_ERROR code=${error?.code || error?.message || error} errors=${lineErrors}`);
      if (lineErrors >= LINE_MAX_ERRORS) lineQueue.clear();
      else lineQueue.set(key, item);
      lineReadyAt = now() + LINE_RETRY_MS * 2 ** (lineErrors - 1);
    }).then(() => { linePreparing.delete(key); lineReadyAt = Math.max(lineReadyAt, now() + LINE_GAP_MS); scheduleLines(LINE_GAP_MS); });
    linePreparing.set(key, job);
  }
  /** Fehlende feste Sätze dieser Stimme im Hintergrund erzeugen. lines: [{de,en}]; Rückgabe: Zahl der neu angeforderten. */
  function prepareLines({ lines = [], speaker, voiceName, ttsModels, taskDomain, missionScope, isActive } = {}) {
    if (!configured || !fillerDirectory || !lines.length || !canGenerateVoice()) return 0;
    let request;
    try {
      const scope = normalizeMissionVoiceScope(missionScope);
      request = normalizeVoiceRequest({ effectId: 'voice-lines', text: '-', kind: 'poi', speaker, voiceName, ttsModels, taskDomain,
        language: missionLanguage && missionLanguage(scope) === 'en' ? 'en' : 'de' });
    } catch (_) { return 0; }
    if (lineErrors >= LINE_MAX_ERRORS) lineErrors = 0;
    let added = 0;
    for (const line of lines) {
      const text = lineFor(request, line);
      if (!text) continue;
      const tools = fillerTools(request, '', text), key = tools.keyOf(text);
      if (lineQueue.has(key) || linePreparing.has(key) || tools.readStored(text)) continue;
      lineQueue.set(key, { text, tools, isActive: typeof isActive === 'function' ? isActive : () => true });
      added += 1;
    }
    if (added) log(`VOICE_LINES_PLANNED lines=${lines.length} missing=${added}`);
    scheduleLines(LINE_GAP_MS);
    return added;
  }
  // Beim Einsteigen (User 10.12.2026): Hat die Stimme noch keinen gespeicherten „nicht verstanden“-Satz, entsteht einer
  // im Hintergrund, damit er spaeter sofort kommt.
  const fillerPreparing = new Map();
  const fillerKnown = new Set();
  function prepareFiller(request) {
    if (!fillerDirectory || request.synthesizeAudio === false || !canGenerateVoice()) return;
    let tools;
    try { tools = fillerTools(request, 'not_understood'); } catch (_) { return; }
    const { language, phrases, text, voice, readStored, synthesize } = tools;
    const id = `${voice}|${language}`;
    if (fillerKnown.has(id) || fillerPreparing.has(id)) return;
    if (phrases.some(phrase => readStored(phrase))) { fillerKnown.add(id); return; }
    const startedAt = now();
    const job = synthesize(text)
      .then(result => { fillerKnown.add(id); log(`VOICE_FILLER_PREPARED voice=${voice.slice(0, 40) || '-'} lang=${language} ms=${now() - startedAt} bytes=${result.audio.length}`); })
      .catch(error => log(`VOICE_FILLER_ERROR prepare=1 code=${error?.code || error?.message || error}`))
      .finally(() => fillerPreparing.delete(id));
    fillerPreparing.set(id, job);
  }

  // Fester Satz (nicht verstanden): gespeichert sofort, sonst einmal erzeugen und fuers naechste Mal ablegen.
  async function storedPhraseAudio(request) {
    const { language, phrases, text, voice, startedAt, readStored, synthesize } = fillerTools(request, request.storedPhrase);
    const stored = readStored(text) || phrases.map(readStored).find(Boolean);
    log(`VOICE_PHRASE set=${request.storedPhrase} hit=${stored ? 1 : 0} voice=${voice.slice(0, 40) || '-'} lang=${language} ms=${now() - startedAt}`);
    return stored || synthesize(text);
  }

  async function produce(record, request) {
    try {
      let phrase = null;
      if (request.storedPhrase && request.synthesizeAudio !== false && canGenerateVoice()) {
        try { phrase = await storedPhraseAudio(request); } catch (error) { log(`VOICE_PHRASE_ERROR effectId=${record.effectId} code=${error?.code || error?.message || error}`); }
      }
      // Ohne Audio (Fehler, Stimmen aus): normaler Weg mit dem Rueckfall-Text.
      if (phrase) {
        if (record.cancelled === true) return publicRecord(record);
        record.text = phrase.text; record.audio = phrase.audio; record.contentType = phrase.contentType;
        record.model = phrase.model; record.voiceName = phrase.voiceName;
        totalAudioBytes += phrase.audio.length;
        record.status = 'ready';
        record.updatedAt = now();
        persist();
        return publicRecord(record);
      }
      let resolvedText = request.fixedLine ? { text: request.fixedLine, textModel: '' }
        : request.kind === 'poi' && record.textReady
        ? { text: record.text, textModel: record.textModel }
        : request.kind === 'cargo' ? { text: '', textModel: '' }
        : await resolveRequestText({ apiKey, request, fetchRemote, router: modelRouter,
          onTextLimit: () => request.synthesizeAudio !== false && quotaNotice({ models: LEAD_MODELS, language: request.language }).played });
      if (record.cancelled === true) return publicRecord(record);
      // Fester Schlusssatz (Rueckfrage zu einer faelligen Aufgabe, Umbauplan §26.17): steht wortgleich hinter dem Text.
      if (typeof request.closing === 'function' && resolvedText.text) {
        let closing = '';
        try { closing = String(request.closing(request.language) || '').trim(); } catch (_) {}
        if (closing) resolvedText = { ...resolvedText, text: `${resolvedText.text} ${closing}` };
      }
      // Wetterwechsel/Zeitsprung: Das Modell lieferte 899 und 1675 Zeichen (Feldtests 05./11.12.2026, einmal das
      // Missionsthema statt des Wetters, ~65 s Intercom blockiert): hoechstens vier Saetze, ueber 1200 Zeichen Rueckfall.
      const environmentText = ENVIRONMENT_VOICE_KINDS.has(request.kind) ? limitEnvironmentText(resolvedText.text, request.fallbackText) : null;
      if (environmentText && environmentText.text !== resolvedText.text) {
        log(`VOICE_TEXT_LIMITED effectId=${record.effectId} kind=${request.kind} chars=${String(resolvedText.text || '').length} to=${environmentText.text.length} reason=${environmentText.reason}`);
        resolvedText = { ...resolvedText, text: environmentText.text };
      }
      request = { ...request, text: resolvedText.text };
      record.text = resolvedText.text;
      record.textModel = resolvedText.textModel;
      if (Array.isArray(resolvedText.paxActions) && resolvedText.paxActions.length) record.paxActions = resolvedText.paxActions;
      // Spoken text in the log (shortened), so passenger remarks can be checked against
      // SIM_WEATHER lines of the same minute (diagnostics, 26.11.2026).
      if (record.text) log(`VOICE_TEXT effectId=${record.effectId} kind=${request.kind || '-'} chars=${String(record.text).length}${resolvedText.finishReason ? ` finish=${resolvedText.finishReason}` : ''}${resolvedText.trimmedFromChars ? ` trimmedFrom=${resolvedText.trimmedFromChars}` : ''} text="${logText(record.text)}"`);
      if (request.kind === 'poi' && typeof request.confirmTextReady === 'function') {
        // The mission owns this durable text checkpoint, before any audio work.
        // A failed commit retains the exact generated text for a later retry.
        record.textReady = true;
        let confirmation;
        try { confirmation = await request.confirmTextReady(record.text); }
        catch (error) { confirmation = { ok: false, error: error?.message || 'poi_text_commit_failed' }; }
        if (confirmation?.ok !== true) {
          record.status = 'text_blocked';
          record.error = confirmation?.error || 'poi_text_commit_failed';
          record.updatedAt = now();
          return publicRecord(record);
        }
        if (record.cancelled === true) return publicRecord(record);
        record.error = '';
      }
      if (!canGenerateVoice()) record.synthesizeAudio = request.synthesizeAudio = false;
      if (request.synthesizeAudio === false) {
        record.status = 'ready';
        record.updatedAt = now();
        log(`VOICE_TEXT_READY effectId=${record.effectId} provider=${provider} model=${record.textModel || 'fallback'}`);
        persist();
        return publicRecord(record);
      }
      if (request.fixedLine && !request.storedAudio) {
        // Entsteht genau dieser Satz gerade für den Vorrat, wird er abgewartet statt doppelt bestellt.
        const tools = fillerTools(request, '', request.fixedLine), preparing = linePreparing.get(tools.keyOf(request.fixedLine));
        if (preparing) { await preparing; request.storedAudio = tools.readStored(request.fixedLine); }
        if (record.cancelled === true) return publicRecord(record);
      }
      if (request.storedAudio) {
        record.audio = request.storedAudio.audio; record.contentType = request.storedAudio.contentType;
        record.model = request.storedAudio.model; record.voiceName = request.storedAudio.voiceName;
        record.status = 'ready'; record.updatedAt = now(); totalAudioBytes += record.audio.length;
        log(`VOICE_LINE_STORED effectId=${record.effectId} voice=${String(record.voiceName).slice(0, 40)} ms=${now() - record.createdAt}`);
        evict(); persist();
        return publicRecord(record);
      }
      const staticAudio = await resolveStaticSurveyAudio(request) || await resolveStaticTrainingAudio(request);
      if (staticAudio) {
        record.audio = staticAudio.audio; record.contentType = staticAudio.contentType;
        record.model = staticAudio.model; record.voiceName = staticAudio.voiceName;
        record.status = 'ready'; record.updatedAt = now(); totalAudioBytes += staticAudio.audio.length;
        log(`VOICE_STATIC_READY effectId=${record.effectId} model=${staticAudio.model} clip=${request.staticClipKey}`); evict(); persist();
        return publicRecord(record);
      }
      // Vorbereitung ohne Abruf: am Stück erzeugen und liegen lassen. Wird sie vorher abgerufen, streamt auch sie.
      if (request.streamAudio === true && record.prewarm !== true && await streamAnswer(record, request)) {
        if (record.cancelled === true) return publicRecord(record);
        record.status = 'ready';
        record.updatedAt = now();
        totalAudioBytes += record.audio.length;
        log(`VOICE_TTS_READY effectId=${record.effectId} provider=${provider} model=${record.model} voice=${String(record.voiceName || '?').slice(0, 40)} age=${record.speaker?.age || '-'} kind=${record.kind || '?'} bytes=${record.audio.length} stream=1 firstMs=${record.stream.firstMs}`);
        if (record.kind === 'boarding') prepareFiller(request);
        evict();
        persist();
        return publicRecord(record);
      }
      if (record.cancelled === true) return publicRecord(record);
      const result = await synthesizeGemini({ apiKey, request, fetchRemote: fetchSpeech, attemptMs: ttsAttemptMs, log });
      if (record.cancelled === true) return publicRecord(record);
      record.audio = result.audio;
      record.contentType = result.contentType;
      record.model = result.model;
      record.voiceName = result.voiceName;
      record.status = 'ready';
      record.updatedAt = now();
      totalAudioBytes += result.audio.length;
      if (request.fixedLine) storeLine(request, result);
      log(`VOICE_TTS_READY effectId=${record.effectId} provider=${provider} model=${result.model} voice=${String(result.voiceName || '?').slice(0, 40)} age=${record.speaker?.age || '-'} kind=${record.kind || '?'} bytes=${result.audio.length}${result.audioParts ? ` parts=${result.audioParts}` : ''}${result.finishReason ? ` finish=${result.finishReason}` : ''}`);
      if (record.kind === 'boarding') prepareFiller(request);
      evict();
      persist();
      return publicRecord(record);
    } catch (error) {
      if (error?.code === 'voice_generation_disabled') {
        record.synthesizeAudio = request.synthesizeAudio = false;
        record.status = 'ready'; record.updatedAt = now(); persist(); return publicRecord(record);
      }
      record.status = 'failed';
      record.error = error?.code || 'voice_generation_failed';
      record.updatedAt = now();
      log(`VOICE_TTS_ERROR effectId=${record.effectId} provider=${provider} code=${record.error}`);
      if (record.cancelled !== true && record.prewarm !== true && record.error !== 'voice_quota' && request.synthesizeAudio !== false) {
        quotaNotice({ models: speechModels(request), asked: request.paxMenuRequest === true, language: request.language });
      }
      settlePlaybackWaiters(record.effectId, { status: 'failed', completed: false, job: publicRecord(record) });
      settlePlaybackClaimWaiters(record.effectId, { status: 'failed', claimed: false, job: publicRecord(record) });
      return publicRecord(record);
    } finally {
      record.promise = null;
    }
  }

  function drainProviderQueue() {
    while (activeProviderJobs < maxProviderConcurrency && providerQueue.length) {
      const queued = providerQueue.shift();
      // Already cancelled while waiting (e.g. the 75-s boarding limit ran out): never
      // start its provider work late, that would only hold a slot for nothing.
      if (queued.record.cancelled === true) { queued.resolve(publicRecord(queued.record)); continue; }
      activeProviderJobs += 1;
      const startedAt = now();
      let released = false;
      let guard = null;
      const release = () => {
        if (released) return;
        released = true;
        clearTimeout(guard);
        activeProviderJobs -= 1;
        drainProviderQueue();
      };
      guard = setTimeout(() => {
        const record = queued.record;
        log(`VOICE_SLOT_RELEASED effectId=${record.effectId} reason=job_deadline status=${record.status} ms=${now() - startedAt}`);
        if (record.status === 'pending') {
          record.cancelled = true;
          record.status = 'failed';
          record.error = 'voice_generation_timeout';
          record.updatedAt = now();
          settlePlaybackWaiters(record.effectId, { status: 'failed', completed: false, job: publicRecord(record) });
          settlePlaybackClaimWaiters(record.effectId, { status: 'failed', claimed: false, job: publicRecord(record) });
          persist();
        }
        queued.resolve(publicRecord(record));
        release();
      }, jobSlotMaxMs);
      guard.unref?.();
      produce(queued.record, queued.request)
        .then(queued.resolve)
        .finally(release);
    }
  }

  function schedule(record, request) {
    // Vorbereitungen auf Vorrat warten hinter allem, was gleich gesprochen werden soll.
    const firstPrewarm = record.prewarm === true ? -1 : providerQueue.findIndex(queued => queued.record.prewarm === true);
    record.promise = new Promise((resolve) => providerQueue.splice(firstPrewarm < 0 ? providerQueue.length : firstPrewarm, 0, { record, request, resolve }));
    drainProviderQueue();
  }

  function request(rawRequest) {
    const request = normalizeVoiceRequest(rawRequest);
    const missionScope = normalizeMissionVoiceScope(rawRequest.missionScope);
    if (missionScope) quota?.setScope(missionScope.runId);
    if (rawRequest.language == null && missionLanguage) {
      try { request.language = missionLanguage(missionScope) === 'en' ? 'en' : 'de'; } catch (_) { request.language = 'de'; }
    }
    if (request.language === 'en') {
      // Prerecorded clips are German: an English line is spoken live instead.
      request.staticClipKey = '';
      request.ttsStyle = prematureTaxiCore.ttsStyleForLanguage(distressVoiceCore.ttsStyleForLanguage(request.ttsStyle, 'en'), 'en');
    }
    // Uebelkeit hoerbar im Ton, ohne Worte (User 09.12.2026): Stufe aus tracker-pax-nausea-core, verbunden mit dem
    // Sprechstil der Rolle. Eigene Regie (Uebelkeits-Ansage, Losroll-Ruf) geht vor; feste Clips bleiben, wie sie sind.
    // Erst nach dem Fingerabdruck gesetzt: die Stufe aendert sich laufend, ein wiederholter Auftrag (POI-Textsicherung,
    // Neustart, Vorbereitung) bleibt derselbe Inhalt und nutzt den schon erzeugten Ton (Durchsicht 09.12.2026).
    const nauseaTtsStyle = !request.ttsStyle && nauseaCore.STAGE_STYLE[rawRequest.nauseaStage]
      ? nauseaCore.ttsStyle(rawRequest.nauseaStage, request.language,
        boardingVoiceCore.conversationalTtsStyle(request.speaker, '', request.language)).slice(0, 800) : '';
    if (rawRequest.missionScope != null && !missionScope) throw voiceError('invalid_mission_voice_scope', 400, 'Ungueltige Missionszuordnung fuer Voice.');
    const bindScope = record => {
      if (record.missionScope && (!missionScope || record.missionScope.missionId !== missionScope.missionId || record.missionScope.runId !== missionScope.runId))
        throw voiceError('effect_id_conflict', 409, 'Voice-Effekt gehoert zu einem anderen Missionslauf.');
      record.missionScope = missionScope;
      record.requiresScopeBinding = false;
      if (PRIORITIES.includes(rawRequest.priority)) record.priority = rawRequest.priority;
      if (typeof rawRequest.isPlaybackAllowed === 'function') playbackGuards.set(request.effectId, rawRequest.isPlaybackAllowed);
      if (missionScope) persist();
    };
    // Process-local authority hooks and already committed recovery text do not
    // alter the immutable prompt fingerprint. Only the POI dispatcher uses them.
    if (typeof rawRequest.paxTurn === 'function') request.paxTurn = rawRequest.paxTurn;
    if (typeof rawRequest.closing === 'function') request.closing = rawRequest.closing;
    // Alle Ansagen einer Mission streamen, wo der Weg am Stück dasselbe Modell nähme. Aufträge ohne Mission holen den
    // Ton teils selbst ab und bleiben ganz. Töne danach brauchen als eigener Schlussteil die zentrale Audiosteuerung.
    request.streamAudio = (rawRequest.streamAudio ?? !!missionScope) === true && !!streamSpeech
      && (!request.cueSequence.after.length || !!audioControl)
      && (request.ttsModels.length ? request.ttsModels : boardingVoiceCore.GEMINI_TTS_MODELS)[0] === boardingVoiceCore.LIBRARY_TTS_MODEL;
    if (request.kind === 'poi' && typeof rawRequest.confirmTextReady === 'function') {
      request.confirmTextReady = rawRequest.confirmTextReady;
      request.resolvedText = String(rawRequest.resolvedText || '').trim().slice(0, 4000);
    }
    const fingerprint = crypto.createHash('sha256')
      .update(JSON.stringify({
        provider,
        text: request.text,
        prompt: request.prompt,
        fallbackText: request.fallbackText,
        kind: request.kind,
        ...(request.paxMenuRequest ? { paxMenuRequest: true } : {}),
        ...(request.paxActions.length ? { paxActions: request.paxActions } : {}),
        synthesizeAudio: request.synthesizeAudio,
        taskDomain: request.taskDomain,
        staticClipKey: request.staticClipKey,
        speaker: request.speaker,
        ...(request.ttsStyle ? { ttsStyle: request.ttsStyle } : {}),
        ...(request.language === 'en' ? { language: 'en' } : {}),
        cue: request.cue,
        ...((request.cueSequence.before.length || request.cueSequence.after.length) ? { cueSequence: request.cueSequence } : {}),
        voiceName: request.voiceName,
        textModels: request.textModels,
        ttsModels: request.ttsModels,
        ttsHedgeEnabled: request.ttsHedgeEnabled,
        ttsHedgeDelayMs: request.ttsHedgeDelayMs
      }))
      .digest('hex');
    if (nauseaTtsStyle) request.ttsStyle = nauseaTtsStyle;
    // Sofortansage: fester Satz, möglichst fertig vom PC. Erst nach dem Fingerabdruck, der Inhalt bleibt derselbe.
    // Feste Sätze der freien SAR-Suche gehen denselben Weg ohne den Vorrang; Zahlen und Richtungen kommen nicht in den Vorrat.
    if (rawRequest.priority === 'urgent' || rawRequest.fixedLine) {
      request.fixedLine = lineFor(request, rawRequest.fixedLine, rawRequest.priority === 'urgent' ? 300 : 900);
      request.keepLine = rawRequest.fixedLine?.keep !== false;
      if (request.fixedLine && configured && request.synthesizeAudio && canGenerateVoice())
        request.storedAudio = fillerTools(request, '', request.fixedLine).readStored(request.fixedLine);
    }
    const existing = records.get(request.effectId);
    if (existing) {
      if (existing.fingerprint !== fingerprint) {
        throw voiceError('effect_id_conflict', 409, 'Diese Voice-Effekt-ID gehoert bereits zu einem anderen Inhalt.');
      }
      bindScope(existing);
      // Begruessung aus dem Speicher (Feldtest v703: kein VOICE_FILLER_PREPARED): Fuellsatz trotzdem vorbereiten.
      if (existing.kind === 'boarding' && existing.status === 'ready' && Buffer.isBuffer(existing.audio)) prepareFiller(request);
      if (existing.status === 'text_blocked' && !existing.promise && request.confirmTextReady) {
        existing.status = 'pending';
        schedule(existing, request);
      }
      return publicRecord(existing);
    }
    if (!configured && request.kind !== 'cargo' && !supportsStaticSurvey(request) && !supportsStaticTraining(request)) throw voiceError('voice_not_configured', 503, 'Zentrale Voice-Ausgabe ist im Tracker nicht konfiguriert.');
    const timestamp = now();
    while (newJobTimestamps.length && timestamp - newJobTimestamps[0] >= 60000) newJobTimestamps.shift();
    if (!request.storedAudio && newJobTimestamps.length >= DEFAULT_MAX_NEW_JOBS_PER_MINUTE) {
      throw voiceError('voice_rate_limited', 429, 'Zu viele neue Voice-Auftraege in kurzer Zeit.');
    }
    const pendingJobs = [...records.values()].filter((record) => ['pending', 'text_blocked'].includes(record.status)).length;
    if (!request.storedAudio && pendingJobs >= maxPendingJobs) throw voiceError('voice_queue_full', 429, 'Die Voice-Warteschlange ist voll.');
    if (!request.storedAudio) newJobTimestamps.push(timestamp);
    const record = {
      effectId: request.effectId,
      fingerprint,
      kind: request.kind,
      synthesizeAudio: request.synthesizeAudio,
      provider,
      speaker: request.speaker,
      cue: resolveAudioCue(request.cue),
      cueSequence: Object.fromEntries(['before', 'after'].map(stage => [stage, request.cueSequence[stage].map(entry => ({ ...entry, ...resolveAudioCue(entry), delayMs: entry.delayMs }))])),
      status: 'pending',
      createdAt: timestamp,
      updatedAt: timestamp,
      text: request.resolvedText || request.text,
      textReady: Boolean(request.resolvedText),
      ...(rawRequest.prewarm === true ? { prewarm: true } : {}),
      ...(request.reply ? { reply: true } : {}),
      textModel: '',
      audio: null,
      contentType: '',
      model: '',
      voiceName: request.voiceName,
      error: '',
      playback: { status: request.deferPlayback ? 'deferred' : 'available', ownerClientId: '', leaseUntil: 0, completedAt: 0 },
      promise: null
    };
    if (request.paxTurn) {
      const controller = new AbortController();
      paxTurnAborts.set(record, controller);
      request.paxTurnSignal = controller.signal;
    }
    bindScope(record);
    records.set(record.effectId, record);
    notifyCompetingAudio(record);
    if (record.priority === 'urgent') {
      record.validUntil = Number(rawRequest.expiresAt) > 0 ? Number(rawRequest.expiresAt) : timestamp + 15000;
      if (typeof rawRequest.stillDue === 'function') record.stillDue = rawRequest.stillDue;
      const timer = setTimeout(() => { if (records.get(record.effectId) === record && record.playback.status !== 'completed') urgentDue(record); },
        Math.max(0, Math.min(60000, record.validUntil - timestamp)) + 50);
      timer.unref?.();
    }
    // Fertiger Ton braucht keinen Platz in der Warteschlange der Abrufe.
    if (request.storedAudio) record.promise = Promise.resolve().then(() => produce(record, request));
    else schedule(record, request);
    // Erste Intercom-Frage ohne vorbereiteten Fuellsatz (z. B. Begruessung vor einem Tracker-Neustart): jetzt im
    // Hintergrund nachholen, damit spaetestens der naechste Blick ihn hat.
    if (request.kind === 'direct' && request.paxMenuRequest === true) prepareFiller(request);
    evict();
    return publicRecord(record);
  }

  function get(effectId) {
    return publicRecord(records.get(normalizeEffectId(effectId)));
  }

  function cancel(effectId, reason = 'voice_cancelled') {
    const normalizedEffectId = normalizeEffectId(effectId);
    const record = records.get(normalizedEffectId);
    if (!record) return { cancelled: false, reason: 'missing', job: null };
    // Ein Teil einer gestreamten Antwort steht für die ganze Antwort.
    if (record.stream && record.stream.main !== record) return cancel(record.stream.main.effectId, reason);
    if (record.stream) closeStream(record.stream, 'cancelled', String(reason || '').replace(/\W+/g, '_').slice(0, 40));
    streamAborts.get(record)?.abort();
    records.delete(normalizedEffectId);
    playbackGuards.delete(normalizedEffectId);
    if (Buffer.isBuffer(record.audio)) totalAudioBytes = Math.max(0, totalAudioBytes - record.audio.length);
    record.cancelled = true;
    paxTurnAborts.get(record)?.abort();
    record.status = 'cancelled';
    record.error = String(reason || 'voice_cancelled').trim().slice(0, 180);
    record.updatedAt = now();
    settlePlaybackWaiters(normalizedEffectId, { status: 'cancelled', completed: false, job: publicRecord(record) });
    settlePlaybackClaimWaiters(normalizedEffectId, { status: 'cancelled', claimed: false, job: publicRecord(record) });
    if (!record.clips) persist();
    return { cancelled: true, reason: record.error, job: publicRecord(record) };
  }

  function getAudio(effectId, desktopAuthorized = false) {
    const record = records.get(normalizeEffectId(effectId));
    if (record?.privateAudio && desktopAuthorized !== true) return null;
    if (!record || !checkPlaybackGuard(record.effectId) || record.status !== 'ready' || !Buffer.isBuffer(record.audio)) return null;
    return { body: record.audio, contentType: record.contentType, effectId: record.effectId };
  }

  function getCueAudio(effectId, index = null, stage = '') {
    const record = records.get(normalizeEffectId(effectId));
    if (record && !checkPlaybackGuard(record.effectId)) return null;
    const sequenceStage = stage === 'before' || stage === 'after' ? stage : '';
    const cue = sequenceStage && Number.isSafeInteger(Number(index))
      ? record?.cueSequence?.[sequenceStage]?.[Number(index)]
      : record?.cue;
    if (!record || record.status !== 'ready' || !cue?.filePath) return null;
    try {
      return {
        body: io.readFileSync(cue.filePath),
        contentType: 'audio/mpeg',
        effectId: record.effectId
      };
    } catch (_) {
      return null;
    }
  }

  // onHeard(startedBy): spätester Zeitpunkt, zu dem der Ton hörbar begonnen hatte. Nur bei gemeldetem Ende,
  // belegt aus Ende minus Dauer; ein angenommenes Ende (VOICE_PLAYBACK_END_ASSUMED) belegt nichts (Umbauplan §23.12).
  // Only ready audio crosses the session boundary. Never persist companion clips or text.
  async function playCompanion({effectId,body,contentType,privateAudio,reply},signal,onQueued,onHeard,onStarted) {
    const localOutput=()=>audioControl?.snapshot().target?.deviceId==='pc';
    if (privateAudio && !localOutput()) return false;
    if (signal.aborted || !effectId.startsWith('companion:') || records.has(effectId)
        || !Buffer.isBuffer(body) || !body.length || body.length>maxAudioBytes) return false;
    normalizeEffectId(effectId);
    const timestamp=now();
    const stop=()=>cancel(effectId);
    records.set(effectId,{effectId,kind:'direct',status:'ready',provider,speaker:{},transient:true,privateAudio:privateAudio===true,reply:reply===true,
      audio:body,contentType,createdAt:timestamp,updatedAt:timestamp,
      playback:{status:'available',ownerClientId:'',leaseUntil:0,completedAt:0}});
    if (privateAudio) playbackGuards.set(effectId,localOutput);
    totalAudioBytes+=body.length;
    signal.addEventListener('abort',stop,{once:true});
    try {
      notifyCompetingAudio(records.get(effectId));
      if (signal.aborted) return false;
      onQueued?.();
      const finished=waitForPlayback(effectId,{timeoutMs:60000});
      // Absicherung des Wiedergabe-Endes (Umbauplan §23.8, Sim-PC 18.12.2026 Zug 63: Ton nach 2,8 s bereit,
      // Ende erst nach 28 s gemeldet, der nächste Beitrag fiel als busy weg): Ab dem Abholen durch das
      // Abspielgerät gilt die Wiedergabe spätestens nach erwarteter Dauer plus Spielraum als beendet.
      const expectedMs=wavDurationMs(body);
      if (!expectedMs) return (await finished).completed;
      const claimed=await Promise.race([waitForPlaybackClaim(effectId,{timeoutMs:30000}),finished.then(()=>null)]);
      if (!claimed?.claimed || claimed.status!=='claimed' || signal.aborted) return (await finished).completed;
      onStarted?.();
      const claimedAt=now();
      const graceMs=companionGraceMs+Math.round(expectedMs*0.25);
      let timer=null;
      const assumed=new Promise(resolve=>{timer=setTimeout(()=>resolve('assumed'),expectedMs+graceMs);});
      try {
        const outcome=await Promise.race([finished,assumed]);
        if (outcome!=='assumed') {
          if (outcome.completed===true) onHeard?.(now()-expectedMs);
          return outcome.completed;
        }
        log(`VOICE_PLAYBACK_END_ASSUMED effectId=${effectId} expectedMs=${expectedMs} waitedMs=${now()-claimedAt}`);
        return true;
      } finally { clearTimeout(timer); }
    } finally {
      signal.removeEventListener('abort',stop);
      stop();
    }
  }

  function enqueueWarning(value) {
    const effectId = normalizeEffectId(value.effectId);
    if (!['airspace', 'airspaceVertical', 'terrain', 'waypoint', 'traffic'].includes(value.kind) || !Array.isArray(value.clips)
        || !value.clips.length || value.clips.length > 64) throw new Error('invalid_navigation_warning');
    for (const key of value.clips) if (key !== 'taws-whoop') warningCore.assetPath(key);
    if (records.has(effectId)) return publicRecord(records.get(effectId));
    const timestamp = now();
    const record = { effectId, kind: value.kind, clips: [...value.clips], text: String(value.text || '').slice(0, 240),
      status: 'ready', synthesizeAudio: false, provider: 'static', speaker: {}, createdAt: timestamp, updatedAt: timestamp,
      expiresAt: Math.min(timestamp + 120000, Number(value.expiresAt) || timestamp + 60000),
      playback: { status: 'available', ownerClientId: '', leaseUntil: 0, position: { stage: 'warning:0', offset: 0 } } };
    records.set(effectId, record); notifyCompetingAudio(record); evict();
    return publicRecord(record);
  }
  // repliesOnly: Funkpause am PC, nur die Antwort auf eine eigene Frage des Piloten darf durch.
  function getNextPlayback(clientId = '', deviceId = '', repliesOnly = false) {
    if (audioControl && audioControl.snapshot().target.deviceId !== deviceId) return null;
    reconcileAudioSettings();
    const timestamp = now();
    for (const [id, seenAt] of playbackClients) if (timestamp - seenAt > 6000) playbackClients.delete(id);
    if (clientId) playbackClients.set(String(clientId).slice(0, 160), timestamp);
    if (playbackClients.size > 32) playbackClients.delete(playbackClients.keys().next().value);
    reconcileMissionScopes();
    if ([...records.values()].some(record => record.playback?.status === 'claimed' && record.playback.leaseUntil > timestamp)) return null;
    // Unterbrochen, aber das Abspielgerät hat sich nicht mehr gemeldet: trotzdem beenden, nicht noch einmal sprechen.
    for (const record of [...records.values()]) if (record.playback?.status === 'claimed' && mainOf(record).preempted) finishInterrupted(record);
    const urgentAllowed = urgentWaiting();
    let pruned = false;
    for (const candidate of records.values()) {
      const playbackStatus = String(candidate.playback?.status || 'available');
      if (candidate.status !== 'ready' || playbackStatus === 'completed' || !playbackExpired(candidate, timestamp)) continue;
      if (candidate.stream) {
        closeStream(candidate.stream, 'expired');
        if (candidate.stream.main !== candidate) continue;
      }
      records.delete(candidate.effectId);
      totalAudioBytes = Math.max(0, totalAudioBytes - (Number(candidate.audio?.length) || 0));
      settlePlaybackWaiters(candidate.effectId, { status: 'expired', completed: false, job: publicRecord(candidate) });
      settlePlaybackClaimWaiters(candidate.effectId, { status: 'expired', claimed: false, job: publicRecord(candidate) });
      log(`VOICE_PLAYBACK_EXPIRED effectId=${candidate.effectId}${playbackStatus === 'deferred' ? ' reason=never_used' : ''}`);
      if (!candidate.clips) pruned = true;
    }
    if (pruned) persist();
    // Im Training: Warnungen des Trackers, Sofortansage, begonnene Ansage zu Ende, Ergebnis und Missionsansagen, Antwort, Erinnerung, Hinweis.
    const rank = candidate => candidate.clips ? 0 : candidate.priority === 'urgent' ? 1 : candidate.stream && candidate !== mainOf(candidate) ? 2
      : { reply: 4, reminder: 5, hint: 6 }[priorityOf(candidate)] || 3;
    const candidates = [...records.values()]
      .filter((candidate) => candidate.status === 'ready' && (candidate.clips || Buffer.isBuffer(candidate.audio) || ((audioControl || candidate.kind === 'cargo') && (candidate.cue?.filePath || candidate.cueSequence?.before?.some(cue => cue.filePath) || candidate.cueSequence?.after?.some(cue => cue.filePath)))))
      .filter((candidate) => !clientId || !(candidate.failedPlaybackClients || []).includes(clientId))
      .filter((candidate) => !candidate.requiresScopeBinding && (!candidate.missionScope || isMissionPlaybackAllowed || playbackGuards.has(candidate.effectId)))
      .filter((candidate) => !repliesOnly || candidate.reply === true)
      .filter((candidate) => candidate.priority !== 'urgent' || urgentAllowed || !!candidate.startedAt)
      .filter((candidate) => candidate.playback?.status !== 'deferred')
      .filter((candidate) => candidate.playback?.status !== 'completed' && candidate.playback?.status !== 'released')
      .filter((candidate) => candidate.playback?.status !== 'claimed' || Number(candidate.playback?.leaseUntil || 0) <= timestamp)
      .filter((candidate) => candidate.priority !== 'urgent' || records.get(candidate.effectId) === candidate);
    const ranked = candidates.some(priorityOf);
    return publicRecord(candidates.sort((left, right) => (ranked ? rank(left) - rank(right) : Number(!!left.clips) - Number(!!right.clips)) || left.createdAt - right.createdAt)[0]);
  }

  function activatePlayback(effectId) {
    const normalizedEffectId = normalizeEffectId(effectId);
    if (!checkPlaybackGuard(normalizedEffectId)) return { activated: false, reason: 'mission_end', job: null };
    const record = records.get(normalizedEffectId);
    if (!record) return { activated: false, reason: 'missing', job: null };
    if (record.prewarm === true) {
      record.prewarm = false;
      // Noch in der Warteschlange: jetzt vor die übrigen Vorbereitungen auf Vorrat.
      const queued = providerQueue.findIndex(entry => entry.record === record);
      const first = providerQueue.findIndex(entry => entry.record.prewarm === true);
      if (first >= 0 && queued > first) providerQueue.splice(first, 0, ...providerQueue.splice(queued, 1));
    }
    if (record.playback?.status === 'deferred') {
      record.playback = { status: 'available', ownerClientId: '', leaseUntil: 0, completedAt: 0 };
      notifyCompetingAudio(record);
      record.updatedAt = record.activatedAt = now();
      persist();
    }
    return { activated: true, reason: '', job: publicRecord(record) };
  }

  async function wait(effectId) {
    const record = records.get(normalizeEffectId(effectId));
    if (!record) return null;
    if (record.promise) await record.promise;
    return publicRecord(record);
  }

  function waitForPlayback(effectId, options = {}) {
    const normalizedEffectId = normalizeEffectId(effectId);
    const record = records.get(normalizedEffectId);
    if (!record) return Promise.resolve({ status: 'missing', completed: false, job: null });
    if (record.status === 'failed') return Promise.resolve({ status: 'failed', completed: false, job: publicRecord(record) });
    if (record.playback?.status === 'completed' && !streamOpen(record)) {
      return Promise.resolve({ status: 'completed', completed: true, job: publicRecord(record) });
    }
    if (record.playback?.status === 'released') {
      return Promise.resolve({ status: 'released', completed: false, job: publicRecord(record) });
    }
    const timeoutMs = Math.max(1000, Math.min(180000, Number(options.timeoutMs) || 120000));
    return new Promise((resolve) => {
      const waiter = {
        resolve,
        timer: setTimeout(() => {
          const current = playbackWaiters.get(normalizedEffectId) || [];
          playbackWaiters.set(normalizedEffectId, current.filter((candidate) => candidate !== waiter));
          resolve({ status: 'timeout', completed: false, job: publicRecord(records.get(normalizedEffectId)) });
        }, timeoutMs)
      };
      const current = playbackWaiters.get(normalizedEffectId) || [];
      current.push(waiter);
      playbackWaiters.set(normalizedEffectId, current);
    });
  }

  function waitForPlaybackClaim(effectId, options = {}) {
    const normalizedEffectId = normalizeEffectId(effectId);
    const record = records.get(normalizedEffectId);
    if (!record) return Promise.resolve({ status: 'missing', claimed: false, job: null });
    if (record.status === 'failed') return Promise.resolve({ status: 'failed', claimed: false, job: publicRecord(record) });
    if (record.playback?.status === 'completed') {
      return Promise.resolve({ status: streamOpen(record) ? 'claimed' : 'completed', claimed: true, job: publicRecord(record) });
    }
    if (record.playback?.status === 'released') {
      return Promise.resolve({ status: 'released', claimed: true, job: publicRecord(record) });
    }
    if (record.playback?.status === 'claimed' && Number(record.playback?.leaseUntil || 0) > now()) {
      return Promise.resolve({ status: 'claimed', claimed: true, job: publicRecord(record) });
    }
    const timeoutMs = Math.max(250, Math.min(60000, Number(options.timeoutMs) || 5000));
    const startedWaitingAt = now();
    return new Promise((resolve) => {
      const waiter = {
        resolve,
        timer: null
      };
      const expire = () => {
          // Waiting behind another player is not an unclaimed-audio failure.
          if (now() - startedWaitingAt < 180000 && [...records.values()].some(other => other.effectId !== normalizedEffectId
              && other.playback?.status === 'claimed' && other.playback.leaseUntil > now())) {
            waiter.timer = setTimeout(expire, timeoutMs);
            return;
          }
          const current = playbackClaimWaiters.get(normalizedEffectId) || [];
          playbackClaimWaiters.set(normalizedEffectId, current.filter((candidate) => candidate !== waiter));
          resolve({ status: 'timeout', claimed: false, job: publicRecord(records.get(normalizedEffectId)) });
      };
      waiter.timer = setTimeout(expire, timeoutMs);
      const current = playbackClaimWaiters.get(normalizedEffectId) || [];
      current.push(waiter);
      playbackClaimWaiters.set(normalizedEffectId, current);
    });
  }

  function claimPlayback(value = {}) {
    const effectId = normalizeEffectId(value.effectId);
    if (!checkPlaybackGuard(effectId)) return { claimed: false, reason: 'mission_end', job: null };
    const clientId = String(value.clientId || '').trim().slice(0, 160);
    if (!clientId) throw voiceError('invalid_client_id', 400, 'Playback-Client-ID fehlt.');
    const record = records.get(effectId);
    if (!record) throw voiceError('voice_job_not_found', 404, 'Voice-Effekt wurde nicht gefunden.');
    if (audioControl && !audioControl.canPlay(String(value.deviceId || ''), record)) return { claimed: false, reason: 'audio_device_not_selected', job: null };
    if ((record.failedPlaybackClients || []).includes(clientId)) return { claimed: false, reason: 'client_playback_failed', job: publicRecord(record) };
    if (record.clips && record.expiresAt < now()) return { claimed: false, reason: 'expired', job: null };
    if (record.status !== 'ready') return { claimed: false, reason: record.status, job: publicRecord(record) };
    const timestamp = now();
    if ([...records.values()].some(other => other.effectId !== effectId && other.playback?.status === 'claimed' && other.playback.leaseUntil > timestamp)) {
      return { claimed: false, reason: 'playback_busy', job: publicRecord(record) };
    }
    if (record.playback.status === 'deferred') return { claimed: false, reason: 'deferred', job: publicRecord(record) };
    if (record.playback.status === 'completed' || record.playback.status === 'released') return { claimed: false, reason: record.playback.status, job: publicRecord(record) };
    if (record.playback.status === 'claimed' && record.playback.leaseUntil > timestamp && record.playback.ownerClientId !== clientId) {
      return { claimed: false, reason: 'owned', job: publicRecord(record) };
    }
    if (record.priority === 'urgent' && !record.startedAt) {
      if (!urgentDue(record)) return { claimed: false, reason: 'expired', job: null };
      if (pilotTalking()) return { claimed: false, reason: 'pilot_talking', job: publicRecord(record) };
      record.startedAt = timestamp;
      log(`VOICE_URGENT_START effectId=${effectId} waitedMs=${timestamp - record.createdAt}`);
      // Eine schon begonnene Antwort in Teilen wird nach der Sofortansage nicht fortgesetzt.
      for (const other of [...records.values()]) if (streamOpen(other) && other.stream.main === other && other.stream.heardAt
        && yieldsToUrgent(other) && priorityOf(other) !== 'reminder') finishInterrupted(other);
    }
    const requestedLease = Number(value.leaseMs) || DEFAULT_PLAYBACK_LEASE_MS;
    const leaseMs = Math.max(5000, Math.min(120000, requestedLease));
    record.playback = { status: 'claimed', ownerClientId: clientId, deviceId: String(value.deviceId || ''),
      position: record.playback.position || { stage: 'cue', offset: 0 }, leaseUntil: timestamp + leaseMs, completedAt: 0 };
    record.updatedAt = timestamp;
    if (record.stream && !record.stream.heardAt) { record.stream.heardAt = timestamp; persist(); }
    if (['weather_preset','time_shift'].includes(record.kind)) {
      const target = audioControl?.snapshot?.()?.target;
      log(`SIM_ENV_VOICE_PLAYBACK data=${JSON.stringify({effectId,kind:record.kind,stage:'claimed',
        clientId,deviceId:record.playback.deviceId,targetMode:target?.mode || null,
        selectedDeviceId:target?.deviceId || null})}`);
    }
    const result = { claimed: true, reason: '', job: publicRecord(record) };
    settlePlaybackClaimWaiters(effectId, { status: 'claimed', claimed: true, job: result.job });
    return result;
  }

  function releasePlayback(value = {}) {
    const effectId = normalizeEffectId(value.effectId);
    const clientId = String(value.clientId || '').trim().slice(0, 160);
    const record = records.get(effectId);
    if (!record) throw voiceError('voice_job_not_found', 404, 'Voice-Effekt wurde nicht gefunden.');
    if (!clientId || record.playback?.ownerClientId !== clientId) {
      throw voiceError('playback_owner_mismatch', 409, 'Dieser Client besitzt die Playback-Lease nicht.');
    }
    const timestamp = now();
    const completed = value.completed === true;
    const preempted = mainOf(record).preempted === true;
    if (preempted) {
      mainOf(record).preempted = false;
      if (priorityOf(record) !== 'reminder' && !completed) mainOf(record).interrupted = true;
      if (completed && streamOpen(record) && priorityOf(record) !== 'reminder') {
        record.playback = { status: 'completed', ownerClientId: clientId, leaseUntil: 0, completedAt: timestamp };
        record.stream.played += 1;
        // War das der letzte Teil, ist sie ganz zu hören gewesen; sonst endet sie hier.
        if (record.stream.ended && record.stream.played > record.stream.parts.length) advanceStream(record.stream);
        else finishInterrupted(record);
        return { released: true, completed, job: publicRecord(record) };
      }
    }
    const retryable = !completed && value.retryable === true && !(preempted && priorityOf(record) !== 'reminder');
    if (!completed && value.error) log(`VOICE_PLAYBACK_FAILED effectId=${effectId} reason=${String(value.error).replace(/[\r\n]/g, ' ').slice(0, 160)}`);
    if (retryable && value.deviceSwitch !== true) record.failedPlaybackClients = [...new Set([...(record.failedPlaybackClients || []), clientId])].slice(-32);
    if (!retryable) playbackGuards.delete(effectId);
    if (['weather_preset','time_shift'].includes(record.kind))
      log(`SIM_ENV_VOICE_PLAYBACK data=${JSON.stringify({effectId,kind:record.kind,stage:'released',
        clientId,deviceId:record.playback.deviceId || null,completed,retryable})}`);
    const position = normalizePlaybackPosition(value.position || record.playback.position);
    record.playback = completed
      ? { status: 'completed', ownerClientId: clientId, leaseUntil: 0, completedAt: timestamp }
      : { status: retryable ? 'available' : 'released', ownerClientId: '', leaseUntil: 0, completedAt: 0, position };
    record.updatedAt = timestamp;
    const result = { released: true, completed, job: publicRecord(record) };
    if (streamOpen(record)) {
      if (completed) { record.stream.played += 1; advanceStream(record.stream); }
      else if (!retryable) closeStream(record.stream, 'released');
      return result;
    }
    if (!record.clips) persist();
    if (!retryable) settlePlaybackWaiters(effectId, { status: completed ? 'completed' : 'released', completed, job: result.job });
    if (completed) settlePlaybackClaimWaiters(effectId, { status: 'completed', claimed: true, job: result.job });
    return result;
  }

  function normalizePlaybackPosition(value = {}) {
    const sequence = /^(before|after):([0-7])$/.exec(String(value.stage || ''));
    const stage = /^warning:(?:[0-9]|[1-5][0-9]|6[0-3])$/.test(value.stage) ? value.stage
      : value.stage === 'audio' || value.stage === 'after:done' ? value.stage
        : sequence ? `${sequence[1]}:${sequence[2]}` : 'cue';
    return { stage, offset: Math.max(0, Math.min(180, Number(value.offset) || 0)) };
  }

  function renewPlayback(value = {}) {
    const record = records.get(String(value.effectId || ''));
    if (!record || !checkPlaybackGuard(record.effectId) || record.playback?.status !== 'claimed'
        || record.playback.ownerClientId !== value.clientId || record.playback.leaseUntil <= now()) return { continued: false, reason: 'lease_lost' };
    if (audioControl && !audioControl.canPlay(String(value.deviceId || ''), record)) return { continued: false, reason: 'device_changed' };
    record.playback.position = normalizePlaybackPosition(value.position);
    // Eine Sofortansage wartet: Der Player hält an und meldet sich mit release.
    if (yieldsToUrgent(record) && urgentWaiting()) {
      mainOf(record).preempted = true;
      log(`VOICE_INTERRUPTED effectId=${mainOf(record).effectId} by=urgent`);
      return { continued: false, reason: 'preempted' };
    }
    record.playback.leaseUntil = now() + 5000;
    return { continued: true, leaseUntil: record.playback.leaseUntil };
  }

  function reconcileAudioSettings() {
    if (!audioControl) return;
    const target = audioControl.snapshot().target.deviceId;
    for (const record of records.values()) {
      if (record.status !== 'ready' || !['available'].includes(record.playback?.status)
          || audioControl.canPlay(target, record)) continue;
      if (streamOpen(record)) { closeStream(record.stream, 'released', 'audio_settings'); continue; }
      record.playback.status = 'released';
      settlePlaybackWaiters(record.effectId, { status: 'released', completed: false, job: publicRecord(record) });
      settlePlaybackClaimWaiters(record.effectId, { status: 'released', claimed: false, job: publicRecord(record) });
    }
  }

  function publicState() {
    reconcileMissionScopes();
    reconcileAudioSettings();
    const jobs = [...records.values()].filter(record => !record.requiresScopeBinding && (!record.missionScope || isMissionPlaybackAllowed || playbackGuards.has(record.effectId)));
    const playing = jobs.find(record => record.playback?.status === 'claimed' && record.playback.leaseUntil > now());
    const open = record => record.status === 'ready' && ['available', 'claimed'].includes(record.playback?.status);
    // Der Player fragt nur bei Änderungen nach. Solange eine Sofortansage wartet und nichts läuft, ändert sich die Meldung laufend.
    const nudge = !playing && jobs.some(record => record.priority === 'urgent' && open(record)) ? `|urgent:${Math.floor(now() / 250)}` : '';
    return {
      nowPlaying: playing ? { effectId: playing.effectId, kind: playing.kind, text: playing.text, speaker: { ...playing.speaker }, provider: playing.provider, model: playing.model, voiceName: playing.voiceName } : null,
      configured,
      priorityAvailable: !jobs.some(record => priorityOf(record) && open(record)) && jobs.some(record => !record.clips && record.status === 'ready'
        && (Buffer.isBuffer(record.audio) || record.cue?.filePath || record.cueSequence?.before?.some(cue => cue.filePath) || record.cueSequence?.after?.some(cue => cue.filePath))
        && ['available', 'claimed'].includes(record.playback?.status)),
      playbackAvailable: jobs.some(record => record.status === 'ready' && ['available', 'claimed'].includes(record.playback?.status)),
      notification: crypto.createHash('sha256').update(jobs.map(record => record.effectId + ':' + record.status + ':' + (record.playback?.status === 'claimed' && record.playback.leaseUntil <= now() ? 'expired' : record.playback?.status)).join('|') + nudge).digest('hex').slice(0, 20),
      provider,
      pending: jobs.filter((record) => record.status === 'pending').length,
      activeProviderJobs,
      queuedProviderJobs: providerQueue.length,
      ready: jobs.filter((record) => record.status === 'ready').length,
      failed: jobs.filter((record) => record.status === 'failed').length,
      audioPlaybackCandidates: Math.max(
        [...playbackClients.values()].filter(seenAt => now() - seenAt <= 6000).length,
        jobs.filter(record => record.playback?.status === 'claimed' && record.playback.leaseUntil > now()).length),
      cachedAudioBytes: totalAudioBytes
    };
  }

  // Bounded yes/no request of the old free-flight core. A missing verdict
  // is never approval. Only the private companion service calls this method.
  async function checkMemoryIntent(prompt) {
    if (!apiKey || !canGenerateVoice() || typeof prompt !== 'string' || !prompt || prompt.length>2000) return null;
    return (await detectPaxTaskGemini({apiKey,prompt,fetchRemote,now})).task;
  }

  // Plain text for preparation work (Pax answer table), no TTS and no job record.
  async function generateText(input = {}) {
    if (!apiKey || !canGenerateVoice() || !String(input.prompt || '').trim()) return { text: '', textModel: '' };
    const request = normalizeVoiceRequest({ effectId: 'pax-answer-table', prompt: String(input.prompt || ''), kind: 'direct', paxMenuRequest: true, language: 'de' });
    if (!request.prompt) return { text: '', textModel: '' };
    const json = input.memoryDraft === true || !!input.responseSchema;
    // Antworttabelle: mehrere Antworten in einem Abruf, darum laengeres Zeitlimit je Versuch.
    const generated = await generateGeminiText({ apiKey, request, fetchRemote, json, responseSchema: input.responseSchema,
          router: modelRouter, now, purpose: 'pax', attemptTimeoutMs: ANSWER_TABLE_ATTEMPT_MS });
    return { text: String(generated.generatedText || '').trim(), textModel: generated.textModel || '' };
  }

  // Private Gemini companion dialogue only. Use the user's Pax model order.
  // Reserve the second attempt for plain speech without any write permissions.
  async function companionAnswer({prompt,schema,plainPrompt,awaitingChoice,valid}) {
    if(!apiKey || !canGenerateVoice() || !valid()) return null;
    const request=normalizeVoiceRequest({effectId:'companion-answer',prompt:plainPrompt,kind:'direct',paxMenuRequest:true,language:'de'});
    const [model,backup]=modelRouter.order(request.textModels.gemini,'pax');
    const budget=modelRouter.attemptTimeoutMs('pax');
    if(!model || !schema || !prompt || prompt.length>24000) return null;
    async function attempt(name,structured) {
      const config=boardingVoiceCore.geminiTextGenerationConfig(name,true);
      const generationConfig=structured ? {
        responseMimeType:'application/json',responseSchema:schema,temperature:0.2,
        ...(config.thinkingConfig?{thinkingConfig:config.thinkingConfig}:{})
      } : config;
      const started=now();
      let status='error';
      try {
        const result=await timedAttempt(structured?budget:Math.min(budget,5000),async signal=>{
          const response=await fetchRemote('https://generativelanguage.googleapis.com/v1beta/models/'+name+':generateContent',{
            method:'POST',signal,headers:{'Content-Type':'application/json','x-goog-api-key':apiKey},
            body:JSON.stringify({contents:[{parts:[{text:structured?prompt:request.prompt}]}],generationConfig})
          });
          status=String(response.status || (response.ok?200:'error'));
          if(!response.ok)return response.status===401 || response.status===403 ? {blocked:true} : null;
          const data=await response.json();
          const candidate=geminiCandidateText(data);
          if(data.promptFeedback?.blockReason || !['','STOP','MAX_TOKENS'].includes(candidate.finishReason))return {blocked:true};
          if(!structured)return {plain:settleGeminiText(candidate).text};
          status='json';
          const plan=JSON.parse(candidate.text);
          if(typeof plan?.text!=='string' || !plan.text.trim())return null;
          status='200';
          return {plan};
        });
        if(!result?.timedOut)return result;
        status='timeout';
      } catch { /* No provider content in diagnostics. */ }
      finally { modelRouter.report(name,status,now()-started,'pax'); }
      return null;
    }
    const result=await attempt(model,true);
    if(!valid() || result?.blocked)return null;
    if(result?.plan)return result;
    // A plain answer cannot resolve a single-use choice. Let the caller clarify locally.
    if(awaitingChoice)return {unresolved:true};
    const fallback=backup && await attempt(backup,false);
    return valid() && fallback?.plain ? fallback : null;
  }

  // Intercom (E4): WAV -> Text mit dem Schluessel des Piloten. Kein Job, kein TTS.
  async function transcribe(input = {}) {
    const audio = Buffer.isBuffer(input.audio) ? input.audio : input.audio instanceof Uint8Array ? Buffer.from(input.audio) : null;
    if (!apiKey) return { ok: false, error: 'voice_key_missing', text: '' };
    if (!audio || audio.length < 1000) return { ok: false, error: 'audio_empty', text: '' };
    if (audio.length > TRANSCRIBE_MAX_BYTES) return { ok: false, error: 'audio_too_large', text: '' };
    const language = input.language === 'en' ? 'en' : 'de';
    const hints = typeof input.hints === 'string' ? input.hints : '';
    const result = await transcribeGemini({ apiKey, audio, language, hints, fetchRemote, log, now, limits: transcribeLimits, router: modelRouter });
    if (!result.model) {
      const reason = transcriptionFailureReason(result.statuses);
      const limit = quotaNotice({ models: GEMINI_TRANSCRIBE_MODELS.map(entry => entry.model), language });
      return { ok: false, error: 'transcription_failed', text: '', ...(reason ? { sttReason: reason } : {}),
        ...(limit.reason ? { quota: limit.reason, quotaSpoken: limit.played } : {}) };
    }
    return { ok: true, text: result.text, model: result.model, provider };
  }

  return Object.freeze({
    playCompanion,
    companionAudioState,
    watchCompanionAudio,
    enqueueWarning,
    generateText,
    checkMemoryIntent,
    companionAnswer,
    setGeminiPlan: plan => modelRouter.setPlan(plan),
    setSttPin: value => (typeof modelRouter.setSttPin === 'function' ? modelRouter.setSttPin(value) : ''),
    geminiPlan: () => modelRouter.plan(),
    modelRouter: () => modelRouter,
    sttPin: () => (typeof modelRouter.sttPin === 'function' ? modelRouter.sttPin() : ''),
    transcribe,
    // Abrufe des Freiflug-Passagiers laufen durch denselben Kontingentwächter und zählen als Freiflug.
    geminiFetch: (...args) => { quota?.setScope(''); return fetchRemote(...args); },
    flushCallCount: reason => quota?.flush(reason),
    quotaNotice: ({ part = 'speech', ...rest } = {}) => quotaNotice({ ...rest, models: part === 'text' ? [...LEAD_MODELS] : speechModels() }),
    activatePlayback,
    cancel,
    claimPlayback,
    get,
    getAudio,
    getCueAudio,
    getNextPlayback,
    flushPersistence,
    prepareLines,
    publicState,
    releasePlayback,
    renewPlayback,
    request,
    supportsStaticSurvey,
    supportsStaticTraining,
    wait,
    waitForPlayback,
    waitForPlaybackClaim
  });
}

module.exports = {
  limitEnvironmentText,
  DEFAULT_MAX_NEW_JOBS_PER_MINUTE,
  DEFAULT_MAX_PENDING_JOBS,
  DEFAULT_MAX_PROVIDER_CONCURRENCY,
  DEFAULT_PLAYBACK_LEASE_MS,
  DEFAULT_PLAYBACK_JOB_TTL_MS,
  GEMINI_TRANSCRIBE_MODELS,
  TRANSCRIBE_ATTEMPT_MS,
  TRANSCRIBE_BUDGET_MS,
  createTrackerVoiceService,
  normalizeVoiceProvider,
  normalizeVoiceRequest,
  pcmToWav,
  wavDurationMs,
  geminiCandidateText,
  completeSentences,
  settleGeminiText,
  logText
};
