'use strict';
// Gemini-Kontingent (Testerbefund 28.12.2026: Der Pax verstummte ohne Hinweis). Sitzt vor allen Gemini-Abrufen des
// Trackers: zählt je Modell, erkennt am Fehlertext, ob das Limit für den Tag oder nur kurz gilt, und beantwortet
// weitere Abrufe an ein gesperrtes Modell selbst mit 429, statt Google mit derselben Frage zu bestürmen (vorher bis zu
// elf Stimmabrufe je stummer Antwort). Loggt nur Modell, Limit und Anzahl, nie Inhalte.

const MODEL = /^https:\/\/generativelanguage\.googleapis\.com\/[^/]+\/models\/([A-Za-z0-9.-]{1,60}):/;
const SHORT_HOLD_MIN_MS = 10000, SHORT_HOLD_MAX_MS = 60000;
// Tageslimit: alle zehn Minuten ein Versuch. So geht es nach einem Tarifwechsel oder Tageswechsel ohne Neustart weiter.
const DAY_HOLD_MS = 10 * 60 * 1000;
// So lange zählt ein Ergebnis zu dem Auftrag, der gerade scheitert.
const RECENT_MS = 60000;
const REPORT_MS = 10 * 60 * 1000;

// Fehlertext von Google: details[].violations[].quotaId wie GenerateRequestsPerDayPerProjectPerModel-FreeTier.
function readLimit(body) {
  let details = [];
  try { const parsed = JSON.parse(body); details = (Array.isArray(parsed) ? parsed[0] : parsed)?.error?.details || []; } catch (_) { /* unbekannt */ }
  if (!Array.isArray(details)) details = [];
  const violations = details.flatMap(item => (Array.isArray(item?.violations) ? item.violations : []));
  const violation = violations.find(item => /PerDay/i.test(item?.quotaId)) || violations.find(item => item?.quotaId);
  const quotaId = String(violation?.quotaId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 90);
  const seconds = Number.parseFloat(details.map(item => item?.retryDelay).find(Boolean));
  return { quotaId, day: /PerDay/i.test(quotaId), free: /FreeTier/i.test(quotaId),
    value: String(violation?.quotaValue ?? '').replace(/\D/g, '').slice(0, 9), retryMs: seconds > 0 ? seconds * 1000 : 0 };
}

function createGeminiQuota({ log = () => {}, now = Date.now } = {}) {
  const states = new Map(); // Modell -> { status, at, limit, until }
  let counts = new Map(), scope = '', since = 0;

  function tally(model, field) {
    if (counts.size && now() - since >= REPORT_MS) flush('interval');
    if (!counts.size) since = now();
    const row = counts.get(model) || { sent: 0, limited: 0, held: 0 };
    row[field] += 1;
    counts.set(model, row);
  }
  function flush(reason) {
    if (!counts.size) return;
    const rows = [...counts].sort((a, b) => a[0].localeCompare(b[0]));
    const sum = field => rows.reduce((total, [, row]) => total + row[field], 0);
    counts = new Map();
    log(`GEMINI_CALLS scope=${scope ? 'mission' : 'free'} reason=${reason} minutes=${Math.round((now() - since) / 60000)} sent=${sum('sent')} limited=${sum('limited')} held=${sum('held')} `
      + rows.map(([model, row]) => `${model}=${row.sent}${row.limited ? `/${row.limited}` : ''}`).join(' '));
  }
  // Neuer Missionslauf (oder keiner mehr): Zählung getrennt halten.
  function setScope(value) {
    const next = String(value || '');
    if (next === scope) return;
    flush('scope_change');
    scope = next;
  }

  const refused = body => ({ ok: false, status: 429, quotaHeld: true, body: null, headers: { get: () => null },
    text: async () => body || '', json: async () => { try { return JSON.parse(body); } catch (_) { return {}; } } });

  function wrap(fetchRemote) {
    if (typeof fetchRemote !== 'function') return fetchRemote;
    return async (url, options) => {
      const model = MODEL.exec(String(url || ''))?.[1];
      if (!model) return fetchRemote(url, options);
      const held = states.get(model);
      if (held?.until > now()) { held.at = now(); tally(model, 'held'); return refused(''); }
      tally(model, 'sent');
      const response = await fetchRemote(url, options);
      const status = Number(response?.status) || (response?.ok ? 200 : 0);
      if (status !== 429) { states.set(model, { status, at: now(), limit: null, until: 0 }); return response; }
      tally(model, 'limited');
      let body = '';
      try { body = typeof response.text === 'function' ? await response.text() : JSON.stringify(await response.json()); } catch (_) { /* ohne Fehlertext */ }
      const limit = readLimit(body);
      // Ohne genanntes Limit (Überlastung) keine Sperre: Der Aufrufer versucht es wie bisher noch einmal.
      const holdMs = limit.day ? DAY_HOLD_MS : limit.quotaId ? Math.min(SHORT_HOLD_MAX_MS, Math.max(SHORT_HOLD_MIN_MS, limit.retryMs)) : 0;
      states.set(model, { status, at: now(), limit, until: holdMs ? now() + holdMs : 0 });
      log(`GEMINI_LIMIT model=${model} kind=${limit.day ? 'day' : limit.quotaId ? 'short' : 'unknown'} quota=${limit.quotaId || '-'} value=${limit.value || '-'} holdS=${Math.round(holdMs / 1000)}`);
      return holdMs ? refused(body) : { ok: false, status: 429, body: null, headers: response.headers, text: async () => body, json: async () => JSON.parse(body) };
    };
  }

  // Woran ein gescheiterter Auftrag mit diesen Modellen lag: 'day' nur, wenn das Gratis-Tageslimit wirklich alles sperrt,
  // 'short' bei jeder anderen Beteiligung eines Limits, '' ohne Limit oder wenn eines der Modelle gerade noch antwortet.
  function failure(models = []) {
    const recent = models.map(model => states.get(model)).filter(state => state && now() - state.at <= RECENT_MS);
    if (!recent.some(state => state.status === 429) || recent.some(state => state.status >= 200 && state.status < 300)) return '';
    // Modelle, die es nicht (mehr) gibt, sagen nichts über das Kontingent.
    const usable = recent.filter(state => ![400, 404].includes(state.status));
    return usable.every(state => state.limit?.day && state.limit.free) ? 'day' : 'short';
  }

  return Object.freeze({ wrap, failure, setScope, flush });
}

module.exports = { createGeminiQuota, readLimit, DAY_HOLD_MS };
