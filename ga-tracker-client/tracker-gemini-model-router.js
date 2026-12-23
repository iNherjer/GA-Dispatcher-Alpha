'use strict';
// Gemini-Modellwahl je Tarif und Merken ausgefallener Modelle (Testerbefund 06.12.2026).
// Gratis-Schluessel: 3.8/3.6/3 Flash haben nur ~20 Anfragen am Tag und werden bei Last zuerst
// abgewiesen (503) oder haengen; Flash-Lite hat ~500 am Tag. Ein Modell, das mit 429/5xx oder
// Zeitueberschreitung ausfaellt, rueckt fuer den Rest der Sitzung ans Ende der Kette, damit nicht
// jede Anfrage erst wieder an ihm wartet. Nie Inhalte loggen, nur Modell, Status und Dauer.

const LITE_MODEL = 'gemini-3.5-flash-lite';
const PREVIEW_MODEL = 'gemini-3-flash-preview';
// Seit §26.15 gilt der Tarif nur noch fuer die vorbereiteten Menueantworten ('pax') und die Erkennung ('stt'):
// paid: 3.8 Flash zuerst; paid_lite: Flash-Lite zuerst, Erkennung wie paid; free: beides Flash-Lite zuerst.
const GEMINI_PLANS = Object.freeze(['paid', 'paid_lite', 'free']);
const PAX_TEXT_ATTEMPT_MS = 10000;
// Boarding, Flug-/Anflugbemerkungen, Geschichten: vorher ohne Limit. Ein haengender Abruf hielt
// einen der zwei Erzeugungsplaetze fest (Testerbefund 06.12.2026, alle Pax-Stimmen im Flug stumm).
const OTHER_TEXT_ATTEMPT_MS = 25000;
// Interaktionen der Missionen mit Marens Modellen (Umbauplan §26.15, Vergleich 23.12.2026: Flash-Lite 0,5-0,9 s statt
// 1,4-5,4 s): in jedem Tarif zuerst Flash-Lite, dann 3 Flash Preview mit wenig Denken, danach die Liste des Auftrags.
//   'answer'   = Antwort auf eine Frage des Piloten (Menue, POI, Rueckfallprompt des Intercoms)
//   'reaction' = kurze Bemerkung zu einem Ereignis
// cargo_distress fehlt mit Absicht: Dort war Flash-Lite im Vergleich zu lang und las den Zustand in Prozent vor.
const LEAD_MODELS = Object.freeze([LITE_MODEL, PREVIEW_MODEL]);
const REACTION_KINDS = new Set(['comfort', 'wrong_start', 'off_destination', 'landing_roll', 'cargo_event', 'premature_taxi',
  'weather_preset', 'time_shift', 'pax_distress']);
const LEAD_PURPOSES = new Set(['answer', 'reaction']);
// Limits wie bei Maren (6 s je Versuch); die dritte Stufe (3.8 bzw. 3.6 Flash) braucht laenger und muss noch hineinpassen.
const LEAD_ATTEMPT_MS = 6000;
const LEAD_RESERVE_ATTEMPT_MS = 10000;
const LEAD_TOTAL_MS = 22000;
// "Rest des Fluges": haelt fuer die laufende Trackersitzung, laengstens 6 Stunden.
const FALLBACK_HOLD_MS = 6 * 60 * 60 * 1000;
const FALLBACK_STATUSES = new Set(['429', '500', '502', '503', '504', 'timeout']);

function normalizeGeminiPlan(value) {
  const plan = String(value || '').trim().toLowerCase();
  return GEMINI_PLANS.includes(plan) ? plan : 'paid';
}

// Testschalter (User 07.12.2026): Erkennung unabhaengig vom Intercom-Modell immer zuerst mit
// Flash-Lite, auch wenn es in dieser Sitzung schon einmal ausgefallen ist. Nur zum Vergleichen;
// gesetzt ueber die Umgebungsvariable VFR_MULTITOOL_PAX_STT_MODEL=lite (tracker.js).
function normalizeSttPin(value) {
  return String(value || '').trim().toLowerCase() === 'lite' ? 'lite' : '';
}

function liteFirst(list, keyOf) {
  const index = list.findIndex(entry => keyOf(entry) === LITE_MODEL);
  return index > 0 ? [list[index], ...list.slice(0, index), ...list.slice(index + 1)] : list.slice();
}

// Textzweck eines Voice-Auftrags. Boarding, Verabschiedung, Anflug, Geschichten und alles Uebrige: 'other'.
function textPurpose(request = {}) {
  if (request.paxMenuRequest === true) return 'answer';
  return REACTION_KINDS.has(request.kind) ? 'reaction' : 'other';
}

function createGeminiModelRouter(options = {}) {
  const log = typeof options.log === 'function' ? options.log : () => {};
  const now = typeof options.now === 'function' ? options.now : Date.now;
  let plan = normalizeGeminiPlan(options.plan);
  let sttPin = normalizeSttPin(options.sttPin);
  const paxAttemptMs = Number(options.paxAttemptMs) > 0 ? Number(options.paxAttemptMs) : PAX_TEXT_ATTEMPT_MS; // kuerzer nur in Tests
  const otherAttemptMs = Number(options.otherAttemptMs) > 0 ? Number(options.otherAttemptMs) : OTHER_TEXT_ATTEMPT_MS; // kuerzer nur in Tests
  const leadAttemptMs = Number(options.leadAttemptMs) > 0 ? Number(options.leadAttemptMs) : LEAD_ATTEMPT_MS; // kuerzer nur in Tests
  const leadReserveMs = Number(options.leadReserveMs) > 0 ? Number(options.leadReserveMs) : LEAD_RESERVE_ATTEMPT_MS;
  const leadTotalMs = Number(options.leadTotalMs) > 0 ? Number(options.leadTotalMs) : LEAD_TOTAL_MS;
  const fallenBack = new Map();

  function isFallenBack(model) {
    const at = fallenBack.get(model);
    if (at == null) return false;
    if (now() - at > FALLBACK_HOLD_MS) { fallenBack.delete(model); return false; }
    return true;
  }

  // purpose: 'answer' und 'reaction' (siehe LEAD_MODELS), 'pax' (vorbereitete Menueantworten, fester Text, alter
  // Freiflug-Weg), 'stt' (Erkennung), 'other' (Boarding, Geschichten …).
  function order(list, purpose = 'other', keyOf = entry => entry) {
    let models = Array.isArray(list) ? list.slice() : [];
    if (LEAD_PURPOSES.has(purpose)) models = [...LEAD_MODELS, ...models.filter(entry => !LEAD_MODELS.includes(entry))];
    if (purpose === 'pax' && plan !== 'paid') models = liteFirst(models, keyOf);
    if (purpose === 'stt' && sttPin === 'lite') {
      models = liteFirst(models, keyOf);
      const lite = models.filter(entry => keyOf(entry) === LITE_MODEL);
      const rest = models.filter(entry => keyOf(entry) !== LITE_MODEL);
      return lite.concat(rest.filter(entry => !isFallenBack(keyOf(entry))), rest.filter(entry => isFallenBack(keyOf(entry))));
    }
    if (purpose === 'stt' && plan === 'free') models = liteFirst(models, keyOf);
    const healthy = models.filter(entry => !isFallenBack(keyOf(entry)));
    return healthy.concat(models.filter(entry => isFallenBack(keyOf(entry))));
  }

  function attemptTimeoutMs(purpose, model = '') {
    if (LEAD_PURPOSES.has(purpose)) return LEAD_MODELS.includes(model) ? leadAttemptMs : Math.max(leadAttemptMs, leadReserveMs);
    // 'stt' setzt sein Limit selbst (TRANSCRIBE_ATTEMPT_MS); hier nur Text.
    return purpose === 'pax' ? paxAttemptMs : purpose === 'other' ? otherAttemptMs : 0;
  }

  // Obergrenze fuer alle Versuche eines Textes zusammen; 0 = keine.
  function totalTimeoutMs(purpose) { return LEAD_PURPOSES.has(purpose) ? leadTotalMs : 0; }
  function thinkingLevel(purpose, model) { return LEAD_PURPOSES.has(purpose) && model === PREVIEW_MODEL ? 'minimal' : ''; }

  function report(log, model, status, ms, purpose = 'other') {
    const code = String(status || 'error');
    const tag = purpose === 'pax' || purpose === 'answer' ? 'PAX_TEXT' : purpose === 'reaction' ? 'VOICE_REACTION_TEXT' : purpose === 'stt' ? 'PAX_STT' : 'VOICE_TEXT_ATTEMPT';
    if (purpose !== 'other' || code !== '200') log(`${tag} model=${model} status=${code} ms=${Math.max(0, Math.round(Number(ms) || 0))}`);
    if (FALLBACK_STATUSES.has(code) && !isFallenBack(model)) {
      fallenBack.set(model, now());
      log(`VOICE_MODEL_FALLBACK model=${model} reason=${code} plan=${plan} hold=session`);
    }
  }

  function setPlan(value) {
    const next = normalizeGeminiPlan(value);
    if (next !== plan) log(`VOICE_GEMINI_PLAN plan=${next}`);
    plan = next;
    return plan;
  }

  // Testschalter Erkennung live (Desktop 1.7.14); vorher nur ueber die Umgebungsvariable beim Start.
  function setSttPin(value) {
    const next = normalizeSttPin(value);
    if (next !== sttPin) log(`VOICE_STT_PIN model=${next || 'auto'} source=desktop`);
    sttPin = next;
    return sttPin;
  }

  // Gleicher Zustand (Tarif, Testschalter, gemerkte Ausfaelle), eigenes Log: so nutzt der Freiflug-Kern
  // denselben Router wie die Missionen (Umbauplan §23.12).
  const view = target => Object.freeze({ order, attemptTimeoutMs, totalTimeoutMs, thinkingLevel, report: (...args) => report(target, ...args), withLog: view, setPlan, setSttPin, plan: () => plan, sttPin: () => sttPin,
    fallenBack: () => [...fallenBack.keys()].filter(isFallenBack) });
  return view(log);
}

module.exports = { createGeminiModelRouter, textPurpose, LEAD_MODELS, LEAD_ATTEMPT_MS, LEAD_RESERVE_ATTEMPT_MS, LEAD_TOTAL_MS, normalizeGeminiPlan, normalizeSttPin, GEMINI_PLANS, LITE_MODEL, PAX_TEXT_ATTEMPT_MS, OTHER_TEXT_ATTEMPT_MS, FALLBACK_HOLD_MS };
