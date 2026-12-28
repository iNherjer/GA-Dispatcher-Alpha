'use strict';
// Intercom (docs/Pax Conversation Plan.md, E4): Die Desktop-App nimmt auf,
// der Tracker erkennt den Text mit dem Schluessel des Piloten, ordnet ihn einer
// Pax-Frage zu und reicht sie wie ein Knopfdruck ueber die Cockpit-Steuerung ein.
// Die Antwort laeuft danach den gewohnten Weg (Pax-Menue, Antworttabelle, Stimme).

const speechCore = require('../mission-pax-speech-core.js');

const MIN_WAV_BYTES = 44 + 16000 * 2 * 0.3; // 0,3 s bei 16 kHz mono
const MAX_WAV_BYTES = 44 + 16000 * 2 * 15;  // 15 s
// Knapp unter dem 25-s-Limit des Desktops (desktop/lib/tracker-process.js).
const LATE_AFTER_MS = 23000;
const SUBMIT_ATTEMPTS = 3;
const SUBMIT_RETRY_MS = 300;
// Verlorene Frage -> fester Satz des Pax (Grund fuer das Log und die Satzwahl).
const LOST_REASONS = Object.freeze({ mission_revision_conflict: 'conflict', transcription_failed: 'stt', pax_speech_failed: 'error', pax_answering: 'answering' });
const HINTS_WAIT_MS = 300;
// Pax antwortet noch (Feldtest 10.12.2026: unter Last kam die Abspiel-Bestaetigung bis zu 24 s spaet):
// die erkannte Frage so lange zurueckhalten, hoechstens bis kurz vor dem Desktop-Limit.
const ANSWERING_WAIT_STEP_MS = 250;
const ANSWERING_RESERVE_MS = 4000;

// Nur PCM-WAV, wie es die Desktop-App schreibt; liefert Dauer in ms oder null.
function wavInfo(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 44) return null;
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') return null;
  let offset = 12, format = null, dataBytes = 0;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4), size = buffer.readUInt32LE(offset + 4);
    if (id === 'fmt ' && offset + 24 <= buffer.length) {
      format = { audioFormat: buffer.readUInt16LE(offset + 8), channels: buffer.readUInt16LE(offset + 10),
        sampleRate: buffer.readUInt32LE(offset + 12), bits: buffer.readUInt16LE(offset + 22) };
    } else if (id === 'data') { dataBytes = Math.min(size, buffer.length - offset - 8); break; }
    offset += 8 + size + (size % 2);
  }
  if (!format || format.audioFormat !== 1 || !format.sampleRate || !format.channels || !format.bits) return null;
  return { ...format, durationMs: Math.round(dataBytes / (format.sampleRate * format.channels * format.bits / 8) * 1000) };
}

// Messwerte der Aufnahme fuers Log, nie Inhalte (Testflug 07.12.2026: abgeschnittene Anfaenge?):
// leadMs = Zeit bis zum ersten deutlichen Ton (nahe 0 = Satzanfang vermutlich abgeschnitten),
// peakDb = lautester Wert in dBFS (sehr leise = falsches/stummes Mikrofon).
const SILENT_PEAK_DB = -90;
function audioStats(buffer, info) {
  if (!info || info.bits !== 16 || !info.channels) return null;
  let offset = 12, start = -1, size = 0;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4), chunk = buffer.readUInt32LE(offset + 4);
    if (id === 'data') { start = offset + 8; size = Math.min(chunk, buffer.length - start); break; }
    offset += 8 + chunk + (chunk % 2);
  }
  if (start < 0) return null;
  const step = 2 * info.channels, samples = Math.floor(size / step), threshold = 0.05 * 32768;
  let peak = 0, first = -1;
  for (let i = 0; i < samples; i++) {
    const value = Math.abs(buffer.readInt16LE(start + i * step));
    if (value > peak) peak = value;
    if (first < 0 && value >= threshold) first = i;
  }
  return { leadMs: first < 0 ? null : Math.round(first / info.sampleRate * 1000),
    peakDb: peak ? Math.round(20 * Math.log10(peak / 32768)) : -96 };
}

function createPaxSpeech(options = {}) {
  const voiceService = options.voiceService || null;
  const getActiveRun = typeof options.getActiveRun === 'function' ? options.getActiveRun : () => null;
  const getExecutionView = typeof options.getExecutionView === 'function' ? options.getExecutionView : () => null;
  // Schreibhilfe fuer die Erkennung (Flugkontext als kurzer Text); Fehler duerfen nie die Erkennung kosten.
  const getTranscriptionHints = typeof options.getTranscriptionHints === 'function' ? options.getTranscriptionHints : () => '';
  const getLanguage = typeof options.getLanguage === 'function' ? options.getLanguage : () => 'de';
  const awaitingReply = typeof options.awaitingReply === 'function' ? options.awaitingReply : () => false;
  const submitIntent = typeof options.submitIntent === 'function' ? options.submitIntent : null;
  const log = typeof options.log === 'function' ? options.log : () => {};
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const wait = typeof options.wait === 'function' ? options.wait : ms => new Promise(resolve => setTimeout(resolve, ms));
  let busy = false, counter = 0;

  // Frage ging verloren (Feldtest 11.12.2026: der Pax schwieg): der Pax sagt es mit einem festen, gespeicherten Satz.
  // Nicht bei Stille, Rauschen, geschlossener Frage oder fehlendem Pax; der Missionsadapter drosselt und prueft das Tor.
  function tellNotUnderstood(reason) {
    const run = getActiveRun();
    if (!submitIntent || !run?.missionId || !run?.runId) return;
    counter += 1;
    Promise.resolve(submitIntent({ commandId: `pax-speech-lost-${now()}-${counter}`, intent: 'pax_not_understood', payload: { reason },
      missionId: run.missionId, runId: run.runId, expectedRevision: Number.isFinite(run.revision) ? run.revision : run.authorityRevision }))
      .then(result => log(`PAX_SPEECH_NOT_UNDERSTOOD reason=${reason} ok=${result?.ok === true ? 1 : 0}${result?.ok ? '' : ` error=${result?.error || '-'}`}`))
      .catch(() => {});
  }

  // options.test: nur erkennen und zeigen, wohin die Frage ginge; nie einreichen (Mikrofon-Test).
  async function handle(audio, options = {}) {
    const test = options.test === true;
    const startedAt = now();
    const buffer = Buffer.isBuffer(audio) ? audio : audio instanceof Uint8Array ? Buffer.from(audio) : null;
    const mic = options.mic && Number.isFinite(options.mic.waitMs) ? options.mic : null;
    let stats = '';
    const done = (result) => {
      if (!test && !result.ok && LOST_REASONS[result.error] && !result.quotaSpoken) tellNotUnderstood(LOST_REASONS[result.error]);
      log(`PAX_SPEECH${test ? '_TEST' : ''} status=${result.ok ? 'ok' : result.error}${result.late ? ' late=1' : ''}${result.sttReason ? ` stt=${result.sttReason}` : ''}${result.freeClosed ? ' free=closed' : ''}${result.answeringWaitMs ? ` answeringWaitMs=${result.answeringWaitMs}` : ''} intent=${result.intent || '-'} by=${result.matchedBy || '-'} chars=${(result.transcript || '').length} ms=${now() - startedAt}${stats}`);
      return result;
    };
    if (!submitIntent || typeof voiceService?.transcribe !== 'function') return done({ ok: false, error: 'pax_speech_unavailable' });
    const info = wavInfo(buffer);
    if (!info) return done({ ok: false, error: 'audio_invalid' });
    const measured = audioStats(buffer, info);
    stats = ` audioMs=${info.durationMs}${measured ? ` leadMs=${measured.leadMs == null ? '-' : measured.leadMs} peakDb=${measured.peakDb}` : ''}`
      + (mic ? ` micWaitMs=${Math.round(mic.waitMs)} cold=${mic.cold ? 1 : 0}` : '');
    if (buffer.length < MIN_WAV_BYTES || info.durationMs < 300) return done({ ok: false, error: 'audio_too_short' });
    if (buffer.length > MAX_WAV_BYTES) return done({ ok: false, error: 'audio_too_long' });
    // Testflug 07.12.2026 (v688): Das Mikrofon lieferte nur Nullen, Flash-Lite erfand dazu Saetze
    // („Luftraum frei“). Stille (hoechstens 1 Bit) geht nie an die Erkennung.
    if (measured && measured.peakDb <= SILENT_PEAK_DB) return done({ ok: false, error: 'audio_silent' });
    const run = getActiveRun();
    const view = getExecutionView() || {};
    const allowedActions = Array.isArray(view.allowedActions) ? view.allowedActions : [];
    if (!test && (!run?.missionId || !run?.runId || (!allowedActions.length && view.paxFreeQuestion !== true && view.paxAnswering !== true))) {
      return done({ ok: false, error: 'pax_not_available' });
    }
    if (busy) return done({ ok: false, error: 'pax_speech_busy' });
    busy = true;
    try {
      const language = getLanguage() === 'en' ? 'en' : 'de';
      // Im Missionsprozess kommt der Kontext per IPC (Promise); hoechstens HINTS_WAIT_MS darauf warten.
      let hints = '';
      try {
        let timer = null;
        const value = await Promise.race([Promise.resolve(getTranscriptionHints(language)),
          new Promise(resolve => { timer = setTimeout(() => resolve(''), HINTS_WAIT_MS); })]).finally(() => clearTimeout(timer));
        hints = typeof value === 'string' ? value : '';
      } catch (_) { hints = ''; }
      const heard = await voiceService.transcribe({ audio: buffer, language, hints });
      // Der Desktop wartet 25 s; ein spaeteres Ergebnis kaeme ohne Bezug zur Frage an (Testerbefund
      // 06.12.2026: Antwort zwei Minuten spaeter). Dann nichts einreichen.
      if (!test && now() - startedAt > LATE_AFTER_MS) return done({ ok: false, error: 'transcription_failed', late: true, sttReason: 'busy' });
      if (!heard?.ok) return done({ ok: false, error: heard?.error || 'transcription_failed', ...(heard?.sttReason ? { sttReason: heard.sttReason } : {}),
        ...(heard?.quota ? { quota: heard.quota, quotaSpoken: heard.quotaSpoken === true } : {}) });
      const transcript = String(heard.text || '').trim();
      if (!transcript) return done({ ok: false, error: 'nothing_heard', transcript: '' });
      // Nach der Erkennung frisch lesen: Flugzustand und Menue koennen sich geaendert haben.
      let fresh = getExecutionView() || view;
      let current = getActiveRun() || run;
      // Mikrofontest ohne laufende Mission: zeigen, wohin die Frage im Flug ginge (alle Menuefragen + freie Frage).
      const preview = test && !(current?.missionId && current?.runId);
      const matchFresh = () => speechCore.match(transcript, preview
        ? { allowedActions: speechCore.RULES.map(([intent]) => intent), freeQuestion: true }
        : { allowedActions: fresh.allowedActions, freeQuestion: fresh.paxFreeQuestion === true, awaitingReply: awaitingReply() === true, tools: fresh.tools === true });
      let matched = matchFresh();
      let answeringWaitMs = 0;
      if (!test && !matched.intent && fresh.paxAnswering === true) {
        const waitStarted = now();
        while (fresh.paxAnswering === true && now() - startedAt < LATE_AFTER_MS - ANSWERING_RESERVE_MS) {
          await wait(ANSWERING_WAIT_STEP_MS);
          fresh = getExecutionView() || fresh;
        }
        answeringWaitMs = now() - waitStarted;
        // Nach dem Warten mit frischer Revision einreichen, gleiche Mission vorausgesetzt.
        const after = getActiveRun();
        if (after?.missionId === current?.missionId && after?.runId === current?.runId) current = after;
        matched = matchFresh();
        if (!matched.intent && fresh.paxAnswering === true) {
          return done({ ok: false, error: 'pax_answering', transcript, answeringWaitMs });
        }
      }
      if (test) return done({ ok: true, test: true, preview, transcript, intent: matched.intent || null, matchedBy: matched.matchedBy, reason: matched.reason, durationMs: info.durationMs,
        ...(!preview && fresh.paxFreeQuestion !== true ? { freeClosed: true } : {}) });
      // Freie Frage gerade zu (vor dem Einsteigen, Abschied): Der Desktop sagt dann, warum.
      if (!matched.intent) return done({ ok: false, error: matched.reason || 'no_match', transcript, ...(fresh.paxFreeQuestion !== true ? { freeClosed: true } : {}) });
      counter += 1;
      const submit = (run, suffix = '') => submitIntent({
        commandId: `pax-speech-${startedAt}-${counter}${suffix}`,
        intent: matched.intent,
        // Beginn der Aufnahme (Desktop); aeltere Desktops nennen ihn nicht, dann Empfang minus Laenge der Aufnahme.
        payload: matched.payload?.spoken === true ? { ...matched.payload, capturedAt: Number(options.capturedAt) || startedAt - info.durationMs } : matched.payload,
        missionId: run.missionId,
        runId: run.runId,
        expectedRevision: Number.isFinite(run.revision) ? run.revision : run.authorityRevision
      });
      let result = await submit(current);
      // Feldtest 10.12.2026: Ein Checkpoint hob die Revision genau waehrend der Erkennung an, die Frage ging
      // verloren. Die Frage gehoert dem Piloten, nicht dem Missionsstand: einmal mit frischer Revision nachreichen.
      // Feldtest 11.12.2026: unter Last reichte ein Versuch nicht; bis zu drei, jeweils mit frischer Revision.
      for (let attempt = 1; attempt < SUBMIT_ATTEMPTS && result?.error === 'mission_revision_conflict'; attempt++) {
        await wait(SUBMIT_RETRY_MS);
        const again = getActiveRun();
        if (again?.missionId !== current.missionId || again?.runId !== current.runId) break;
        result = await submit(again, `-r${attempt}`);
      }
      if (!result?.ok) return done({ ok: false, error: result?.error || 'intent_rejected', transcript, intent: matched.intent, matchedBy: matched.matchedBy, answeringWaitMs });
      return done({ ok: true, transcript, intent: matched.intent, matchedBy: matched.matchedBy, answeringWaitMs });
    } catch (error) {
      return done({ ok: false, error: 'pax_speech_failed', detail: String(error?.message || error).slice(0, 160) });
    } finally {
      busy = false;
    }
  }

  return Object.freeze({ handle });
}

module.exports = { createPaxSpeech, wavInfo, audioStats, MIN_WAV_BYTES, MAX_WAV_BYTES, LATE_AFTER_MS };
