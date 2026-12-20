'use strict';
// Pax-Antworttabelle (docs/Pax Conversation Plan.md, E2).
// Einmal pro Missionslauf schreibt die KI aus der Rollenbeschreibung kurze
// Antworten fuer die festen Gespraechsfragen. Beim Knopfdruck wird dann nur
// noch vertont. Ohne Schluessel, bei Fehlern oder unbrauchbarer Antwort bleibt
// der bisherige Weg (Live-Prompt bzw. Rueckfalltext) unveraendert.

const paxIntentCore = require('../mission-pax-intent-core.js');

const SCHEMA = 'ga.pax-answer-table.v1';
const MAX_ANSWER_CHARS = 260;
const MAX_VARIANTS = 2;
const RETRY_AFTER_MS = 4 * 60 * 1000;

// Was die Frage meint; nur Lage, keine Beispielsaetze (Memory pax-prompt-no-example-sentences).
const INTENT_BRIEF = Object.freeze({
  pax_eta: 'Der Pilot fragt im Flug, wie lange es noch dauert. Die Antwort MUSS den Platzhalter {eta} enthalten (wird durch eine Zeitangabe wie „etwa 15 Minuten“ ersetzt) und darf {ziel} enthalten (Zielname). Keine eigene Zeitangabe erfinden.',
  pax_flight_mood: 'Der Pilot fragt im Flug, wie dir der Flug gefaellt. Antworte aus deiner Rolle und deinen Interessen, ohne konkrete Wetter-, Orts- oder Zahlenangaben.',
  pax_destination_plans: 'Der Pilot fragt, was du am Ziel vorhast. Antworte mit deinem Anliegen aus dem Kontext, ohne neue Auftraege zu erfinden.',
  pax_flight_review: 'Der Pilot fragt nach der Landung, wie der Flug fuer dich war. Kurzes, freundliches Fazit aus deiner Rolle, ohne Flugbewertung in Zahlen und ohne Details, die du nicht kennst.',
  pax_watch_airspace: 'Der Pilot bittet dich, mit nach anderen Flugzeugen Ausschau zu halten und sie ihm zu melden. Bestaetige kurz, dass du die Augen offen haeltst. Behaupte nicht, schon etwas zu sehen.'
});

function cleanString(value, max = 4000) {
  return String(value == null ? '' : value).trim().slice(0, max);
}

function intentsFor(context = {}) {
  return paxIntentCore.conversationAvailable(context).filter(id => INTENT_BRIEF[id]);
}

function buildPrompt(context = {}, intents = intentsFor(context)) {
  const base = cleanString(context.baseContext, 20000);
  if (!base || !intents.length) return '';
  const lines = intents.map(id => `- "${id}": ${INTENT_BRIEF[id]}`).join('\n');
  return `${base}

AUFGABE: Bereite deine Antworten auf Fragen vor, die der Pilot dir waehrend dieses Fluges per Knopf stellen kann.
Fuer jede Frage genau ${MAX_VARIANTS} unterschiedliche, kurze, natuerlich gesprochene Antworten (je hoechstens 2 Saetze), ganz in deiner Rolle und Stimmung.${cleanString(context.toneHint, 4000)}
Fragen:
${lines}

AUSGABE: Nur ein JSON-Objekt, kein Markdown. Schluessel sind die Frage-IDs, Werte sind Listen mit ${MAX_VARIANTS} Strings.`;
}

function normalizeAnswer(text) {
  return cleanString(text, 600).replace(/^["'„“]+|["'“”]+$/g, '').replace(/\s+/g, ' ').trim();
}

// diag (optional): Grund fuer ein verworfenes Ergebnis fuers Log (Feldtest 13.12.2026: 3x failed ohne Grund).
function parse(raw, intents, diag = {}) {
  const text = cleanString(raw, 20000).replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  diag.chars = text.length;
  if (start < 0 || end <= start) { diag.reason = !text ? 'empty' : start >= 0 ? 'unclosed' : 'no_json'; return null; }
  let data;
  try { data = JSON.parse(text.slice(start, end + 1)); } catch (_) { diag.reason = 'json_error'; return null; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) { diag.reason = 'not_object'; return null; }
  diag.keys = Object.keys(data).length;
  const answers = {};
  for (const id of intents) {
    const list = (Array.isArray(data[id]) ? data[id] : [data[id]])
      .map(normalizeAnswer)
      .filter(answer => answer && answer.length <= MAX_ANSWER_CHARS && !/[{}]/.test(answer.replace(/\{(eta|ziel)\}/g, '')))
      .filter(answer => id !== 'pax_eta' || answer.includes('{eta}'))
      .slice(0, MAX_VARIANTS);
    if (list.length) answers[id] = list;
  }
  if (!Object.keys(answers).length) diag.reason = intents.some(id => id in data) ? 'filtered' : 'unknown_keys';
  return Object.keys(answers).length ? answers : null;
}

function fill(answer, slots = {}) {
  if (/\{eta\}/.test(answer) && !cleanString(slots.eta)) return '';
  const ziel = cleanString(slots.ziel, 120) || 'zum Ziel';
  return answer.replace(/\{eta\}/g, cleanString(slots.eta, 120)).replace(/\{ziel\}/g, ziel).replace(/\s+/g, ' ').trim();
}

function createPaxAnswerTable(options = {}) {
  const voiceService = options.voiceService || null;
  const log = typeof options.log === 'function' ? options.log : () => {};
  const now = typeof options.now === 'function' ? options.now : Date.now;
  let entry = null; // { runId, status, answers, used, failedAt, promise }

  const prepare = (runId, context = {}) => {
    runId = cleanString(runId, 220);
    if (!runId || typeof voiceService?.generateText !== 'function') return null;
    if (entry?.runId === runId && (entry.status !== 'failed' || now() - entry.failedAt < RETRY_AFTER_MS)) return entry.promise;
    const intents = intentsFor(context);
    const prompt = buildPrompt(context, intents);
    if (!prompt) { entry = { runId, status: 'failed', answers: null, used: {}, failedAt: now(), promise: null }; return null; }
    const current = { runId, status: 'pending', answers: null, used: {}, failedAt: 0, promise: null };
    entry = current;
    const startedAt = now();
    current.promise = Promise.resolve()
      .then(() => voiceService.generateText({ prompt, responseSchema: {
        type: 'OBJECT', required: intents,
        properties: Object.fromEntries(intents.map(id => [id, {
          type: 'ARRAY', items: { type: 'STRING' }, minItems: MAX_VARIANTS, maxItems: MAX_VARIANTS
        }]))
      } }))
      .then(result => {
        const diag = {};
        const answers = parse(result?.text, intents, diag);
        if (entry !== current) return null;
        current.status = answers ? 'ready' : 'failed';
        current.answers = answers;
        if (!answers) current.failedAt = now();
        log(`PAX_ANSWER_TABLE run=${runId} status=${current.status} intents=${answers ? Object.keys(answers).join(',') : '-'} model=${result?.textModel || '-'} ms=${now() - startedAt}${answers ? '' : ` reason=${diag.reason || '-'} chars=${diag.chars || 0} keys=${diag.keys ?? '-'}`}`);
        return answers;
      })
      .catch(error => {
        if (entry === current) { current.status = 'failed'; current.failedAt = now(); }
        log(`PAX_ANSWER_TABLE run=${runId} status=failed error=${cleanString(error?.message || error, 160)}`);
        return null;
      });
    return current.promise;
  };

  // Naechste noch nicht gesprochene Variante; danach wieder von vorn.
  const pick = (runId, intent, slots = {}) => {
    if (!entry || entry.runId !== cleanString(runId, 220) || entry.status !== 'ready') return '';
    const list = entry.answers?.[intent];
    if (!Array.isArray(list) || !list.length) return '';
    const index = (entry.used[intent] || 0) % list.length;
    entry.used[intent] = index + 1;
    return fill(list[index], slots);
  };

  const state = () => entry ? { runId: entry.runId, status: entry.status, intents: entry.answers ? Object.keys(entry.answers) : [] } : null;

  return Object.freeze({ prepare, pick, state });
}

module.exports = { SCHEMA, INTENT_BRIEF, intentsFor, buildPrompt, parse, fill, createPaxAnswerTable };
