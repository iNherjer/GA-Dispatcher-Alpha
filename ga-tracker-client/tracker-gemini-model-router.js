'use strict';
// Gemini-Modellwahl je Tarif und Merken ausgefallener Modelle (Testerbefund 06.12.2026).
// Gratis-Schluessel: 3.8/3.6/3 Flash haben nur ~20 Anfragen am Tag und werden bei Last zuerst
// abgewiesen (503) oder haengen; Flash-Lite hat ~500 am Tag. Ein Modell, das mit 429/5xx oder
// Zeitueberschreitung ausfaellt, rueckt fuer den Rest der Sitzung ans Ende der Kette, damit nicht
// jede Anfrage erst wieder an ihm wartet. Nie Inhalte loggen, nur Modell, Status und Dauer.

const LITE_MODEL = 'gemini-3.5-flash-lite';
// paid: Intercom mit 3.8 Flash (Standard); paid_lite: Intercom mit Flash-Lite; free: Gratis-Tarif.
const GEMINI_PLANS = Object.freeze(['paid', 'paid_lite', 'free']);
const PAX_TEXT_ATTEMPT_MS = 10000;
// Boarding, Flug-/Anflugbemerkungen, Geschichten: vorher ohne Limit. Ein haengender Abruf hielt
// einen der zwei Erzeugungsplaetze fest (Testerbefund 06.12.2026, alle Pax-Stimmen im Flug stumm).
const OTHER_TEXT_ATTEMPT_MS = 25000;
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

function createGeminiModelRouter(options = {}) {
  const log = typeof options.log === 'function' ? options.log : () => {};
  const now = typeof options.now === 'function' ? options.now : Date.now;
  let plan = normalizeGeminiPlan(options.plan);
  let sttPin = normalizeSttPin(options.sttPin);
  const paxAttemptMs = Number(options.paxAttemptMs) > 0 ? Number(options.paxAttemptMs) : PAX_TEXT_ATTEMPT_MS; // kuerzer nur in Tests
  const otherAttemptMs = Number(options.otherAttemptMs) > 0 ? Number(options.otherAttemptMs) : OTHER_TEXT_ATTEMPT_MS; // kuerzer nur in Tests
  const fallenBack = new Map();

  function isFallenBack(model) {
    const at = fallenBack.get(model);
    if (at == null) return false;
    if (now() - at > FALLBACK_HOLD_MS) { fallenBack.delete(model); return false; }
    return true;
  }

  // purpose: 'pax' (Intercom-/Menueantwort), 'stt' (Erkennung), 'other' (Boarding, Geschichten …).
  function order(list, purpose = 'other', keyOf = entry => entry) {
    let models = Array.isArray(list) ? list.slice() : [];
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

  function attemptTimeoutMs(purpose) {
    // 'stt' setzt sein Limit selbst (TRANSCRIBE_ATTEMPT_MS); hier nur Text.
    return purpose === 'pax' ? paxAttemptMs : purpose === 'other' ? otherAttemptMs : 0;
  }

  function report(log, model, status, ms, purpose = 'other') {
    const code = String(status || 'error');
    const tag = purpose === 'pax' ? 'PAX_TEXT' : purpose === 'stt' ? 'PAX_STT' : 'VOICE_TEXT_ATTEMPT';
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
  const view = target => Object.freeze({ order, attemptTimeoutMs, report: (...args) => report(target, ...args), withLog: view, setPlan, setSttPin, plan: () => plan, sttPin: () => sttPin,
    fallenBack: () => [...fallenBack.keys()].filter(isFallenBack) });
  return view(log);
}

module.exports = { createGeminiModelRouter, normalizeGeminiPlan, normalizeSttPin, GEMINI_PLANS, LITE_MODEL, PAX_TEXT_ATTEMPT_MS, OTHER_TEXT_ATTEMPT_MS, FALLBACK_HOLD_MS };
