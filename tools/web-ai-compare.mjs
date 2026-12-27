// Vorher-Nachher-Vergleich der KI-Wege in der Web-App: startet index.html eines Ordners im echten Browser, mit nachgestellter
// Gemini-Antwort, fester Uhr und festem Zufall, ohne Netz. Ausgabe: alle KI-Anfragen und Ergebnisse als JSON.
//   node tools/web-ai-compare.mjs <Ordner der App> <Ausgabe.json> [Fall,Fall]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.GA_PLAYWRIGHT_MODULE || os.homedir() + '/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = path.resolve(process.argv[2]), only = String(process.argv[4] || '').split(',').filter(Boolean);
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp', png: 'image/png', svg: 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.setHeader('Content-Type', types[file.split('.').pop()] || 'application/octet-stream');
  res.end(fs.readFileSync(file));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ executablePath: process.env.GA_CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const KEY = { ga_ai_provider: 'gemini', ga_gemini_key: 'gemini-test' };
const CASES = {
  gemini_auto: KEY, gemini_sparsam: { ...KEY, ga_ai_model_profile: 'economy' }, gemini_qualitaet: { ...KEY, ga_ai_model_profile: 'quality' },
  gemini_ohne_anbieterfeld: { ga_gemini_key: 'gemini-test' }, gemini_englisch: { ...KEY, ga_language: 'en' },
  ohne_schluessel: {}, ki_aus: { ...KEY, aus: '1' }, frueher_openai: { ga_ai_provider: 'openai', ga_openai_key: 'openai-test', ga_gemini_key: 'gemini-test' }
};
const MISSIONS = [['apt:cargo', 'EDTD'], ['apt:all+medical_transfer', ''], ['apt:private', 'EDTD'], ['apt:charter', 'EDTD'], ['poi:all+inspection_infra', ''], ['poi:bridge', ''], ['poi:all+sightseeing_tour', ''], ['bush:cargo', '']];
const story = { title: 'Testflug', story: 'Eine erfundene Geschichte fuer den Vergleich. '.repeat(4), greeting: 'Hallo!', summary: 'Test', plan: { targetLabel: 'Test' }, ideas: [] };
const out = {};
async function run(name) {
  const { aus, ...storage } = CASES[name], sent = [], errors = [], warnings = [];
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block' })).newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/ERR_FAILED|CORS/.test(m.text())) warnings.push(m.text().slice(0, 240)); });
  page.on('dialog', dialog => dialog.dismiss());
  await page.addInitScript(values => {
    const fixed = Date.parse('2026-12-27T10:00:00Z'), Real = Date;
    globalThis.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(fixed); } static now() { return fixed; } };
    // Zufall je aufrufender Funktion, damit Hintergrundtimer die Folge der Missionserzeugung nicht verschieben.
    globalThis.seedRandom = seed => { const count = new Map(); Math.random = () => {
      const limit = Error.stackTraceLimit; Error.stackTraceLimit = 5; const names = [...String(new Error().stack).matchAll(/at (?:async )?([\w.$<>]+) \(/g)].slice(1).join('|').replace(/\(.*?\|/g, '|'); Error.stackTraceLimit = limit;
      const n = (count.get(names) || 0) + 1; count.set(names, n);
      let h = 2166136261; for (const c of `${seed}#${names}#${n}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; }; };
    globalThis.seedRandom(4711);
    if (!sessionStorage.seeded) { sessionStorage.seeded = 1; for (const [k, v] of Object.entries(values)) localStorage.setItem(k, v); }
  }, { ga_setup_guide_seen: '1', ga_tutorial_seen: '1', ga_ai_key_startup_dismissed: 'true', ...storage });
  let answer = 'json';
  await page.route(url => url.hostname !== '127.0.0.1', route => {
    const request = route.request(), url = request.url();
    if (/openai\.com/.test(url)) { sent.push({ url: 'OPENAI' }); return route.abort(); }
    if (!url.includes('generativelanguage')) return route.abort();
    const reply = (status, body) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(body) });
    if (request.method() !== 'POST') return reply(200, { models: [] });
    const body = request.postDataJSON(); sent.push({ url, body });
    if (answer === 'fehler') return reply(404, { error: { status: 'NOT_FOUND', message: 'weg' } });
    const parts = body.generationConfig?.responseModalities ? [{ inlineData: { mimeType: 'audio/L16;rate=24000', data: 'AAAA' } }] : [{ text: body.generationConfig?.response_mime_type === 'text/plain' ? 'Schoener Flug.' : JSON.stringify(story) }];
    return reply(200, { candidates: [{ finishReason: 'STOP', content: { parts } }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 } });
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html?swBypass=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => typeof generateMission === 'function' && typeof airportsReady !== 'boolean', null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  const result = { schluessel: await page.evaluate(() => getSelectedAiApiKey()), missionen: [], direkt: [] };
  if (aus) await page.evaluate(() => { document.getElementById('aiToggle').checked = false; saveAiToggle(); });
  for (const reply of ['json', 'fehler']) for (const version of ['planner-v2', 'planner-v4-direct', 'planner-v4-compact-retry', 'mission-writer-v5', 'charter-v1', 'medical-v1']) {
    answer = reply;
    result.direkt.push([reply, version, await page.evaluate(v => fetchAiJsonWithFallback('Vergleich ' + v, { promptVersion: v }).then(r => JSON.parse(JSON.stringify(r, (k, x) => (/Ms$|At$/.test(k) ? undefined : x)))), version)]);
  }
  answer = 'json';
  result.stimme = await page.evaluate(async () => {
    const pax = { name: 'Mara', role: 'Kollegin', gender: 'female', taskDomain: 'passenger_flight' }, key = _getApiKey(), text = [];
    for (const paxMenuRequest of [false, true]) text.push(key ? await _generateSpokenText(key, 'Sag etwas Nettes.', { paxMenuRequest }) : 'kein Schluessel');
    const audio = await _requestTTSAudio('Hallo.', pax).catch(e => String(e.message));
    return { key, text, audio, modelle: _paxAiTextModels() };
  });
  // Ohne Schluessel den Dialog wie der Pilot mit "Ohne KI fortfahren" beantworten.
  await page.evaluate(() => setInterval(() => { const d = document.getElementById('dispatchApiKeyDialog'); if (d?.open) { window.dialoge = (window.dialoge || 0) + 1; document.getElementById('dispatchApiKeyLocal').click(); } }, 100));
  for (const [type, dest] of MISSIONS) {
    const from = sent.length;
    const mission = await page.evaluate(async ([type, dest]) => {
      seedRandom(99);
      const select = document.getElementById('targetType');
      if (![...select.options].some(x => x.value === type)) select.append(new Option(type, type));
      select.value = type;
      document.getElementById('startLoc').value = 'EDTW'; document.getElementById('destLoc').value = dest;
      let error = ''; await Promise.race([generateMission({ skipOverwriteConfirm: true }).catch(e => { error = String(e.stack).slice(0, 200); }), new Promise(r => setTimeout(r, 45000))]);
      const strip = (k, v) => (/Ms$|At$|^ms$|[pP]erf|^aiUsage$|^durationSec$/.test(k) ? undefined : v);
      return { type: select.value, dest, error, anzeige: document.getElementById('searchIndicator')?.innerText || '', mission: currentMissionData ? JSON.parse(JSON.stringify(currentMissionData, strip)) : null };
    }, [type, dest]);
    result.missionen.push({ ...mission, anfragen: sent.slice(from) });
  }
  result.dialoge = await page.evaluate(() => window.dialoge || 0);
  result.gespeichert = await page.evaluate(() => Object.fromEntries(['ga_ai_provider', 'ga_openai_key', 'ga_gemini_key'].map(k => [k, localStorage.getItem(k)])));
  result.anfragen = sent.length; result.openai = sent.filter(x => x.url === 'OPENAI').length;
  result.openaiSchluesselGesendet = sent.some(x => JSON.stringify(x).includes('openai-test'));
  result.vorspann = sent.slice(0, sent.length - result.missionen.reduce((n, m) => n + m.anfragen.length, 0)); result.fehler = errors; result.meldungen = [...new Set(warnings)].map(x => x.replace(/127\.0\.0\.1:\d+/g, 'HOST')).sort();
  out[name] = result;
  await page.context().close();
}
const names = Object.keys(CASES).filter(name => !only.length || only.includes(name));
try { while (names.length) await Promise.all(names.splice(0, 2).map(run)); fs.writeFileSync(process.argv[3], JSON.stringify(out, null, 1)); } finally { await browser.close(); server.close(); }
