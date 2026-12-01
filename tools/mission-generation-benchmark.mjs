// Times one complete mission generation in the real app (headless Chrome, local files).
//   node tools/mission-generation-benchmark.mjs --case=poi-photo --live --out=analysis/x/a.json [--ref=<git sha>] [--thinking=low]
//   node tools/mission-generation-benchmark.mjs --case=poi-photo --replay=analysis/x/a.json --osm=slow --out=...
// --live asks Gemini with the key from key.env.local (budget per run, see MAX_GEMINI). --replay costs nothing:
// recorded answers come back after their recorded time. --osm: real | fast | slow | late | down (simulated servers).
// Cloud writes, sync, the shared airport store and all other POSTs are blocked. The key never reaches page or report.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.GA_PLAYWRIGHT_MODULE || os.homedir() + '/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = path.resolve(import.meta.dirname, '..');
const arg = (name, fallback = '') => process.argv.find(x => x.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const live = process.argv.includes('--live'), replayFile = arg('replay'), ref = arg('ref'), out = arg('out'), osm = arg('osm', 'real'), thinking = arg('thinking');
const MAX_GEMINI = Number(arg('max', '6'));
assert.ok(live !== !!replayFile, 'exactly one of --live or --replay');
if (live && out && fs.existsSync(out)) throw Error('Report exists; refusing repeated API usage');
const CASES = {
  'poi-photo': { picker: 'poi:all+media_photo', start: 'EDTW', poi: { n: 'Burg Hohenzollern', name: 'Burg Hohenzollern', lat: 48.323, lon: 8.9675, poiCategory: 'castle', poiSource: 'benchmark', icao: 'POI', tags: { historic: 'castle' } } },
  'poi-infra': { picker: 'poi:all+inspection_infra', start: 'EDTW', poi: { n: 'Neckartalbrücke', name: 'Neckartalbrücke', lat: 48.4196, lon: 8.6722, poiCategory: 'bridge', poiSource: 'benchmark', icao: 'POI', tags: { man_made: 'bridge' } } },
  'apt-charter': { picker: 'apt:charter', start: 'EDTW', dest: 'EDTQ', quietEvents: true },
  'apt-club': { picker: 'apt:club', start: 'EDTQ', dest: 'EDTW', quietEvents: true },
  'apt-cargo': { picker: 'apt:cargo', start: 'EDTW', dest: 'EDTQ' },
  'bush-pickup': { picker: 'bush:all+bush_pickup_strip', start: 'EDTW', dest: 'EDTQ' },
};
const spec = CASES[arg('case')];
assert.ok(spec, 'unknown case');
const apiKey = (() => {
  if (!live) return '';
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  const lines = fs.readFileSync(path.join(root, 'key.env.local'), 'utf8').split(/\r?\n/).map(x => x.trim()).filter(x => x && !x.startsWith('#'));
  const line = lines.find(x => /^GEMINI_API_KEY\s*=/.test(x));
  return line ? line.slice(line.indexOf('=') + 1).trim().replace(/^(['"])(.*)\1$/, '$2') : (lines.length === 1 && !lines[0].includes('=') ? lines[0] : '');
})();
assert.ok(!live || apiKey, 'no key');
const recorded = replayFile ? JSON.parse(fs.readFileSync(replayFile, 'utf8')).requests.filter(r => r.kind === 'gemini') : [];
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp', png: 'image/png', svg: 'image/svg+xml' };
// Only program code comes from the compared revision; data packs stay the same for every run.
const changed = new Set(ref ? execFileSync('git', ['ls-tree', '--name-only', ref], { cwd: root, encoding: 'utf8' }).split('\n').filter(f => /\.(js|html|css)$/.test(f)) : []);
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html').slice(1), file = path.join(root, name);
  if (!file.startsWith(root) || name.startsWith('key.') || name.startsWith('.')) { res.writeHead(404); res.end(); return; }
  res.setHeader('Content-Type', types[name.split('.').pop()] || 'application/octet-stream');
  try { res.end(changed.has(name) ? execFileSync('git', ['show', `${ref}:${name}`], { cwd: root, maxBuffer: 64e6 }) : fs.readFileSync(file)); } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ executablePath: process.env.GA_CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const report = { schema: 'mission-generation-benchmark.v1', case: arg('case'), at: new Date().toISOString(), ref: ref || 'working-tree', mode: live ? 'live' : 'replay', osm, thinking: thinking || 'app', profile: arg('profile', 'auto'), requests: [] };
let began = 0;
const now = () => Date.now() - began, sleep = ms => new Promise(r => setTimeout(r, ms));
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.accept(); });
  await page.addInitScript(PROFILE => {
    if (!sessionStorage.seeded) { sessionStorage.seeded = 1; for (const [k, v] of Object.entries({ ga_onboarding_seen_v1: '1', ga_ai_key_startup_dismissed: 'true', ga_gemini_key: 'BENCHMARK-PLACEHOLDER', ga_mission_proposal_mode_debug: '0', ga_ai_model_profile: PROFILE })) localStorage.setItem(k, v); }
    let s = 20261201; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }, arg('profile', 'auto'));
  const used = new Map();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await page.route(url => url.hostname !== '127.0.0.1', async route => {
    const req = route.request(), url = new URL(req.url()), host = url.hostname;
    const done = (status, body, type = 'application/json') => route.fulfill({ status, contentType: type, headers: cors, body }).catch(() => {});
    if (req.method() === 'OPTIONS') return done(200, '');
    if (host === 'generativelanguage.googleapis.com') {
      if (!url.pathname.includes(':generateContent')) return done(200, '{"models":[]}');
      const payload = req.postDataJSON(), prompt = payload.contents?.map(c => c.parts?.map(p => p.text || '').join('')).join('\n') || '', key = prompt.slice(0, 60);
      const row = { kind: 'gemini', key, model: url.pathname.match(/models\/([^:]+)/)?.[1], start: now(), promptChars: prompt.length, config: payload.generationConfig, prompt };
      report.requests.push(row);
      if (replayFile) {
        const n = used.get(key) || 0; used.set(key, n + 1);
        const hit = recorded.filter(r => r.key === key)[n];
        if (!hit) { row.ms = 0; row.status = 'no-recording'; return done(500, '{}'); }
        await sleep(hit.ms); row.ms = now() - row.start; row.status = hit.status; row.usage = hit.usage; row.response = hit.response;
        return done(hit.status, hit.response);
      }
      if (report.requests.filter(r => r.kind === 'gemini').length > MAX_GEMINI) { row.status = 'budget'; return done(429, '{}'); }
      if (thinking && String(row.model).startsWith('gemini-3')) payload.generationConfig = { ...payload.generationConfig, thinkingConfig: { thinkingLevel: thinking } };
      row.config = payload.generationConfig;
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com${url.pathname}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, body: JSON.stringify(payload), signal: AbortSignal.timeout(60000) });
        row.response = (await res.text()).replaceAll(apiKey, '[redacted]'); row.status = res.status; row.ms = now() - row.start;
        try { row.usage = JSON.parse(row.response).usageMetadata; } catch {}
        return done(res.status, row.response);
      } catch (e) { row.status = 'error'; row.ms = now() - row.start; row.error = String(e.message).replaceAll(apiKey, '[redacted]'); return route.abort().catch(() => {}); }
    }
    const row = { kind: 'net', host, path: url.pathname.slice(0, 80), method: req.method(), start: now() };
    report.requests.push(row);
    const end = (status, bytes = 0) => { row.ms = now() - row.start; row.status = status; row.bytes = bytes; };
    if (url.pathname.includes('/airport-geo-v1/')) { end('store-off'); return done(200, JSON.stringify({ ok: true, found: false })); }
    const overpass = /^overpass/.test(host), map = host === 'api.openstreetmap.org';
    // slow: Overpass never answers; late: Overpass answers after 20 s; the OSM map stays the real server.
    if (osm === 'down' && (overpass || map)) { end(503); return done(503, 'down'); }
    if (overpass && osm !== 'real') {
      await sleep({ fast: 600, late: 20000, slow: 60000 }[osm]);
      if (osm === 'slow') { end('hang'); return route.abort().catch(() => {}); }
      const body = spec.dest === 'EDTQ' ? fs.readFileSync(path.join(root, 'tools/fixtures/arrival-edtq-osm-20261021.json'), 'utf8') : JSON.stringify({ elements: [{ type: 'way', id: 1, tags: { natural: 'wood' }, geometry: [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, y]) => ({ lat: spec.poi.lat + y * .002, lon: spec.poi.lon + x * .002 })) }] });
      end(200, body.length); return done(200, body);
    }
    if (req.method() !== 'GET' && !overpass) { end('blocked'); return route.abort().catch(() => {}); }
    try {
      const res = await route.fetch({ timeout: 40000 }); const body = await res.body(); end(res.status(), body.length);
      await route.fulfill({ response: res, body, headers: { ...res.headers(), ...cors } });
    } catch (e) { end('error: ' + String(e.message).split('\n')[0].slice(0, 60)); route.abort().catch(() => {}); }
  });
  page.on('requestfailed', r => { const row = [...report.requests].reverse().find(x => x.kind === 'net' && x.ms === undefined && r.url().includes(x.host)); if (row) { row.ms = now() - row.start; row.status = 'aborted'; } });
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html?swBypass=1`);
  await page.waitForFunction(() => typeof generateMission === 'function' && document.readyState === 'complete' && window.MissionPoiBriefingSharedBrowser);
  await page.waitForTimeout(6000);
  await page.evaluate(s => {
    document.getElementById('aiToggle').checked = true;
    document.getElementById('startLoc').value = s.start; document.getElementById('destLoc').value = s.dest || '';
    const t = document.getElementById('targetType'); if (![...t.options].some(o => o.value === s.picker)) t.add(new Option(s.picker, s.picker)); t.value = s.picker;
    if (s.poi) { window.findTaggedTilePOI = async () => ({ ...s.poi }); window.findPoiChainDispatchTarget = async () => null; }
    if (s.quietEvents) { const api = window.MissionCharterEventsCore; if (api) api.search = async () => ({ events: [], queries: [] }); if (window.MissionClubEventsCore) window.MissionClubEventsCore.search = async () => ({ events: [] }); }
    // First moment the pilot can read the story.
    window.__t = { start: performance.now() };
    const story = document.getElementById('mStory');
    new MutationObserver(() => { if (!window.__t.story && story.innerText.length > 120) window.__t.story = Math.round(performance.now() - window.__t.start); }).observe(story, { childList: true, characterData: true, subtree: true });
  }, spec);
  began = Date.now(); for (const r of report.requests) r.before = true;
  report.requests = report.requests.filter(r => !r.before);
  await page.evaluate(() => { window.__t.start = performance.now(); window.__t.story = 0; window.__run = generateMission({ skipOverwriteConfirm: true }).then(r => { window.__t.returned = Math.round(performance.now() - window.__t.start); window.__t.ok = r !== false; }, e => { window.__t.error = String(e.message); }); });
  await page.waitForFunction(() => window.__t.error || (window.__t.returned && document.getElementById('missionGenerationProgress').matches('.is-complete, .is-error')), null, { timeout: 240000 });
  report.timing = await page.evaluate(() => ({ ...window.__t }));
  report.mainMs = now();
  await page.waitForTimeout(25000); // late answers
  report.result = await page.evaluate(() => { const m = currentMissionData || {}, plan = m.aptArrivalPlan, text = id => document.getElementById(id)?.innerText || '';
    return { title: text('mTitle'), story: text('mStory'), pay: text('mPay'), cargo: text('mWeight'), indicator: text('searchIndicator'), perf: m.dispatchPerf, aiUsage: m.aiUsage,
      flightBriefing: m.airportInformation?.flightBriefing, destinationInfo: m.airportInformation?.destinationInfo, departureInfo: m.departureAirportInformation?.departureInfo, poiInformation: m.poiInformation?.text,
      arrival: plan ? { snap: plan.snapStatus, lat: plan.lat, lon: plan.lon, geometrySource: plan.placementGeometry?.source, zones: plan.placementGeometry?.avoidZones?.length, parking: plan.placementGeometry?.parkingPositions?.length, aprons: plan.placementGeometry?.aprons?.length } : null,
      geo: m.targetGeoContext ? { source: m.targetGeoContext.source, radiusM: m.targetGeoContext.radiusM } : null,
      geoTrace: window.gaMissionGeoTrace || null }; });
  report.errors = errors.slice(0, 20);
} finally { await browser.close(); server.close(); }
const gem = report.requests.filter(r => r.kind === 'gemini');
if (out) { fs.mkdirSync(path.dirname(path.resolve(root, out)), { recursive: true }); fs.writeFileSync(out, JSON.stringify(report, null, 1)); }
assert.ok(!apiKey || !JSON.stringify(report).includes(apiKey), 'key leaked into report');
console.log(JSON.stringify({ case: report.case, ref: report.ref, osm, timing: report.timing, title: report.result?.title, indicator: report.result?.indicator, errors: report.errors,
  gemini: gem.map(g => [g.start, g.ms, g.status, g.usage?.candidatesTokenCount, g.usage?.thoughtsTokenCount || 0]),
  net: report.requests.filter(r => r.kind === 'net' && r.start < (report.mainMs || 1e9) && (r.ms === undefined || r.ms > 300)).map(r => `${r.start}+${r.ms ?? 'open'} ${r.host}${r.path.slice(0, 22)} ${r.status}`),
  arrival: report.result?.arrival?.snap?.source, parking: report.result?.arrival?.parking }, null, 1));
