import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { declaration } from './gemini-migration-harness.mjs';
const require = createRequire(import.meta.url);
const { open } = require('../mission-source-race-core.js');
const read = name => fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const src = (name, level, ms, value, extra = {}) => ({ name, level, delayMs: 5, run: async () => { await sleep(ms); return value; }, ...extra });

test('full answer wins at once and stops the rest', async () => {
  const race = open([src('a', 0, 5, 'A'), src('map', 1, 5, 'M', { delayMs: 50 })]);
  assert.equal(await race.need({ minAgeMs: 500 }), 'A');
  assert.equal(race.isDone(), true);
  assert.equal(race.trace[1].status, 'not-asked');
});

test('slow server is not given up: the substitute is used, the late full answer still arrives', async () => {
  const better = [];
  const race = open([src('a', 0, 120, 'A'), src('map', 1, 5, 'M')], { onBetter: v => better.push(v) });
  assert.equal(await race.need({ minAgeMs: 40 }), 'M');
  assert.deepEqual(better, []);
  assert.equal(await race.finished, 'A');
  assert.deepEqual(better, ['A']);
  assert.equal(race.trace[0].late, true);
});

test('a late answer within the waiting time is preferred over the substitute', async () => {
  const race = open([src('a', 0, 60, 'A'), src('map', 1, 1, 'M')]);
  assert.equal(await race.need({ minAgeMs: 300 }), 'A');
});

test('without any answer it waits for the slow one instead of returning nothing', async () => {
  const race = open([src('a', 0, 90, 'A'), src('map', 1, 1, null)]);
  assert.equal(await race.need({ minAgeMs: 10 }), 'A');
});

test('failures start the next source at once; all failed ends with null', async () => {
  const began = Date.now();
  const race = open([src('a', 0, 1, null), src('b', 0, 1, null, { delayMs: 5000 }), { name: 'map', level: 1, delayMs: 5000, run: () => { throw new Error('x'); } }]);
  assert.equal(await race.need({ minAgeMs: 9000 }), null);
  assert.ok(Date.now() - began < 1000);
});

const osm = JSON.parse(read('tools/fixtures/arrival-edtw-osm-20261021.json'));
const res = (status, body = '') => ({ ok: status === 200, status, json: async () => JSON.parse(body), text: async () => body });
function arrival(handler, { slow = 80 } = {}) {
  const storage = new Map(), calls = [], uploads = [], events = [];
  class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } }
  const c = vm.createContext({ CustomEvent, window: { dispatchEvent: e => events.push(e) }, console: { warn() {} }, Map, Set, AbortController, setTimeout, clearTimeout,
    sessionStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k), key: i => [...storage.keys()][i] ?? null, get length() { return storage.size; } },
    fetch: async (url, opts) => { const u = String(url);
      if (u.includes('airport-geo-v1')) { if (opts?.method === 'POST') uploads.push(JSON.parse(opts.body)); return res(200, JSON.stringify({ ok: true, found: false, result: 'stored' })); }
      calls.push(u); return handler(u, opts); } });
  // Short times, same order as in production.
  vm.runInContext(read('mission-source-race-core.js') + '\n' + read('mission-arrival-core.js')
    .replace('SECOND_SERVER_DELAY_MS = 4000', 'SECOND_SERVER_DELAY_MS = 10').replace('MAP_DELAY_MS = 6000', 'MAP_DELAY_MS = 15')
    .replace('FULL_ANSWER_AGE_MS = 9500', `FULL_ANSWER_AGE_MS = ${slow}`).replace('minWaitMs: 1500', 'minWaitMs: 5'), c);
  c.aptArrivalParseOsmMapXml = () => osm;
  c.normalizeAptArrivalRole = () => ({ role: 'charter_pickup', personRole: 'person.ground_crew', vehicleRole: 'vehicle.car' });
  c.normalizeMissionType = () => 'apt';
  const plan = c.buildAptArrivalPlan({ dest: { lat: 48.27917, lon: 8.42833, icao: 'EDTW' }, heading: 75 });
  return { c, plan, calls, uploads, events, storage };
}

test('arrival: prefetch runs during the texts, placement uses the running request without a second one', async () => {
  const { c, plan, calls, events } = arrival(async () => { await sleep(60); return res(200, JSON.stringify(osm)); }, { slow: 500 });
  c.prefetchAptArrivalGeoContext({ lat: 48.27917, lon: 8.42833, icao: 'EDTW' });
  await sleep(20);
  const before = calls.length;
  const resolved = await c.resolveAptArrivalPlanPlacement(plan);
  assert.equal(resolved.snapStatus.status, 'resolved');
  assert.ok(calls.length - before <= 1 && calls.filter(u => u.includes('overpass-api')).length === 1);
  assert.equal(events.filter(e => e.type === 'ga-apt-arrival-geo-status').length, 0);
});

test('arrival: map used first, late Overpass answer replaces it in cache and store and tells the app', async () => {
  const { c, plan, uploads, events, storage } = arrival(async u => {
    if (u.includes('/map?')) return res(200, '<osm/>');
    await sleep(250); return res(200, JSON.stringify(osm));
  });
  const resolved = await c.resolveAptArrivalPlanPlacement(plan);
  assert.equal(resolved.placementGeometry.source, 'osm-map');
  assert.equal(uploads.length, 0, 'the substitute is not uploaded while the full answer is pending');
  await sleep(350);
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0].context.source, 'overpass');
  const better = events.find(e => e.type === 'ga-apt-arrival-geo-better');
  assert.equal(better.detail.airportLat, 48.27917);
  assert.equal(JSON.parse([...storage.values()][0]).source, 'overpass');
});

test('arrival: a failed prefetch does not use up the real attempt', async () => {
  let down = true;
  const { c, plan } = arrival(async () => (down ? res(502) : res(200, JSON.stringify(osm))));
  c.prefetchAptArrivalGeoContext({ lat: 48.27917, lon: 8.42833, icao: 'EDTW' });
  await sleep(30); down = false;
  assert.equal((await c.resolveAptArrivalPlanPlacement(plan)).snapStatus.status, 'resolved');
});

test('late arrival geometry is adopted only into the untouched draft of the same place', async () => {
  const setup = () => {
    const c = vm.createContext({ updateMissionAcceptanceUi() {}, attachAptArrivalPlanToMissionTruth: (t, p) => ({ p }),
      resolveAptArrivalPlanPlacement: async p => ({ ...p, snapStatus: { spawnAllowed: true }, placementGeometry: { source: 'overpass' } }) });
    c.window = c; c.gaMissionDraftActive = () => true; c.gaMissionDraftPhase = () => 'ready';
    vm.runInContext('var currentMissionData=null;' + declaration(read('app.js'), 'adoptLateMissionArrivalGeo'), c);
    const plan = { airportLat: 48, airportLon: 8, placementGeometry: { source: 'osm-map' } };
    c.currentMissionData = { aptArrivalPlan: plan, missionContract: { aptArrivalPlan: plan }, sceneAccepted: false, sceneCompositionStatus: 'draft' };
    return c;
  };
  const at = { airportLat: 48, airportLon: 8 };
  let c = setup(); assert.equal(await c.adoptLateMissionArrivalGeo(at), true);
  assert.equal(c.currentMissionData.missionContract.aptArrivalPlan.placementGeometry.source, 'overpass');
  c = setup(); assert.equal(await c.adoptLateMissionArrivalGeo({ airportLat: 49, airportLon: 8 }), false);
  for (const change of [m => { m.sceneAccepted = true; }, m => { m.sceneCompositionStatus = 'composing'; }]) { c = setup(); change(c.currentMissionData); assert.equal(await c.adoptLateMissionArrivalGeo(at), false); }
  c = setup(); c.gaMissionDraftPhase = () => 'committing'; assert.equal(await c.adoptLateMissionArrivalGeo(at), false);
  c = setup(); c.resolveAptArrivalPlanPlacement = async p => ({ ...p, snapStatus: { spawnAllowed: false } }); assert.equal(await c.adoptLateMissionArrivalGeo(at), false);
});

function poi({ overpassMs, mapMs, overpassStatus = 200 }) {
  const shared = require('../mission-poi-briefing-shared-core.js'), ring = d => [[-d, -d], [d, -d], [d, d], [-d, d], [-d, -d]].map(([x, y]) => ({ lat: 48.5 + y, lon: 8.5 + x }));
  const body = tag => JSON.stringify({ elements: [{ type: 'way', id: tag === 'wood' ? 1 : 2, tags: tag === 'wood' ? { natural: 'wood' } : { landuse: 'meadow' }, geometry: ring(.002) }] });
  const calls = { overpass: 0, map: 0, wiki: 0, region: 0 };
  const env = { window: { MissionPoiBriefingSharedCore: shared, MissionPrivateContextCore: { resolveBrowser: async () => { calls.region++; await sleep(40); return { places: [] }; } } },
    localStorage: { getItem: () => null, setItem() {} }, AbortSignal, AbortController, Response, Blob, TextDecoder, setTimeout, clearTimeout, Promise,
    _fetchWikiExtractByTitle: async () => { calls.wiki++; await sleep(40); return null; },
    fetch: async url => { const u = String(url);
      if (u.includes('interpreter')) { calls.overpass++; await sleep(overpassMs); return new Response(body('wood'), { status: overpassStatus }); }
      if (u.includes('map.json')) { calls.map++; await sleep(mapMs); return new Response(body('meadow')); }
      throw Error('offline'); } };
  vm.runInNewContext(read('mission-source-race-core.js') + '\n' + read('mission-poi-briefing-shared-browser.js').replace('delayMs:4000', 'delayMs:10').replace('minAgeMs:10000,minWaitMs:1500', 'minAgeMs:60,minWaitMs:5'), env);
  return { api: env.window.MissionPoiBriefingSharedBrowser, calls, dest: { name: 'Ziel', lat: 48.5, lon: 8.5 } };
}

test('POI: prefetch plus two callers cause one research run; sources run side by side', async () => {
  const { api, calls, dest } = poi({ overpassMs: 5, mapMs: 5 });
  const began = Date.now();
  api.prefetch(dest);
  const a = await api.context(dest, { centerFt: 1 }), b = await api.context(dest, null);
  assert.deepEqual([calls.wiki, calls.region], [1, 1]);
  assert.ok(Date.now() - began < 75, 'region and Wikipedia in parallel');
  assert.equal(a.terrainEnvelope.centerFt, 1); assert.equal(b.terrainEnvelope, null);
  a.targetFacts.push('x'); assert.ok(!b.targetFacts.includes('x'));
  await api.enrichSelected(a); assert.equal(calls.overpass, 1);
});

test('POI: idea works with the OSM extract, the writer gets the late full Overpass answer and keeps cited facts', async () => {
  const { api, dest } = poi({ overpassMs: 160, mapMs: 5 });
  api.prefetch(dest);
  const idea = await api.enrichSelected(await api.context(dest));
  assert.deepEqual([...idea.environmentFacts].map(f => f.kind), ['Wiesenfläche']);
  await sleep(160);
  const writer = await api.enrichSelected(idea);
  assert.deepEqual([...writer.environmentFacts].map(f => f.kind), ['Wald', 'Wiesenfläche']);
  assert.equal(writer.targetFacts.length, 2);
});

test('POI: an answer that arrives while the writer works still reaches the report context', async () => {
  const { api, dest } = poi({ overpassMs: 160, mapMs: 5 });
  api.prefetch(dest);
  const c = await api.enrichSelected(await api.context(dest));
  assert.equal(api.adoptLate(c), false);
  await sleep(160);
  assert.equal(api.adoptLate(c), true);
  assert.deepEqual([...c.environmentFacts].map(f => f.kind), ['Wiesenfläche', 'Wald']);
  assert.equal(api.adoptLate(c), false);
  assert.equal(api.adoptLate(null), false);
});

test('POI: Overpass error keeps the extract', async () => {
  const { api, dest } = poi({ overpassMs: 5, mapMs: 5, overpassStatus: 504 });
  assert.equal((await api.enrichSelected(await api.context(dest))).environmentFacts[0].kind, 'Wiesenfläche');
});

test('thinking test switch: off leaves the request alone, works per prompt version and only for Gemini 3', () => {
  let stored = null;
  const c = vm.createContext({ localStorage: { getItem: () => stored } });
  vm.runInContext(declaration(read('app.js'), 'missionThinkingTestLevel'), c);
  assert.equal(c.missionThinkingTestLevel('charter-v1', 'gemini-3-flash-preview'), '');
  stored = 'low'; assert.equal(c.missionThinkingTestLevel('charter-v1', 'gemini-3.5-flash'), 'low');
  assert.equal(c.missionThinkingTestLevel('charter-v1', 'gemini-2.5-flash'), '');
  stored = 'charter:low,planner-v4:medium';
  assert.equal(c.missionThinkingTestLevel('charter-v1', 'gemini-3-flash-preview'), 'low');
  assert.equal(c.missionThinkingTestLevel('planner-v4-direct', 'gemini-3-flash-preview'), 'medium');
  assert.equal(c.missionThinkingTestLevel('cargo-v1', 'gemini-3-flash-preview'), '');
  stored = 'minimal'; assert.equal(c.missionThinkingTestLevel('charter-v1', 'gemini-3-flash-preview'), '');
});

test('AI usage: Gemini tokens survive recording and summary, thinking counts as output', () => {
  const c = vm.createContext({});
  vm.runInContext(declaration(read('app.js'), 'normalizeAiUsageTokens') + ';' + declaration(read('app.js'), 'summarizeAiUsageEvents'), c);
  const usage = c.normalizeAiUsageTokens({ promptTokenCount: 100, candidatesTokenCount: 20, thoughtsTokenCount: 30, totalTokenCount: 150 });
  const sum = c.summarizeAiUsageEvents([{ provider: 'gemini', model: 'm', promptVersion: 'p', status: 'ok', durationMs: 1200, usage }]);
  assert.deepEqual([sum.promptTokens, sum.completionTokens, sum.totalTokens, sum.reasoningTokens, sum.events[0].durationMs], [100, 50, 150, 30, 1200]);
});

test('a named anchor supplies its own coordinates; an unknown one stays rejected (charter, club, sightseeing share this)', () => {
  const voice = require('../mission-route-voice-core.js'), anchors = [{ id: 'destination', lat: 47.6712989807, lon: 9.5114898682 }];
  const e = geo => [{ intent: 'x', geo: { radiusNm: 5, ...geo } }];
  const [hit] = voice.events(e({ anchorId: 'destination', lat: 47.6333, lon: 9.3666 }), anchors);
  assert.deepEqual([hit.geo.lat, hit.geo.lon, hit.geo.radiusNm], [47.6712989807, 9.5114898682, 5]);
  assert.equal(voice.events(e({ anchorId: 'destination' }), anchors)[0].geo.lat, 47.6712989807);
  assert.equal(voice.events(e({ anchorId: 'fremd', lat: 1, lon: 2 }), anchors)[0].geo.lat, 1);
  assert.equal(voice.events(e({ anchorId: 'fremd' }), anchors), null);
  assert.equal(voice.events(e({ anchorId: 'destination', lat: 47.6333, lon: 9.3666 }))[0].geo.lat, 47.6333, 'runtime replay without anchors unchanged');
});

test('no program code asks for the models switched off on 01.12.2026', () => {
  for (const f of ['app.js', 'passenger-voice.js', 'checklists.js', 'mission-boarding-voice-core.js']) assert.doesNotMatch(read(f), /['"]gemini-(?:2\.5-(?:flash|pro)(?:-lite)?|3\.5-flash)['"]/, f);
});

test('profiles: thinking per profile, saved High Quality becomes Quality, voice keeps its own fast models', () => {
  const app = read('app.js'), c = vm.createContext({ getSelectedAiProvider: () => 'gemini', getSelectedAiModelProfile: () => 'auto', window: {} });
  vm.runInContext(app.slice(app.indexOf('const AI_TEXT_MODEL_PROFILES'), app.indexOf('const AI_COST_ESTIMATE_COPY')) + app.match(/const AI_LOW_THINKING_PROMPTS = .*/)[0]
    + ['normalizeAiProvider', 'normalizeAiModelProfile', 'getAiTextModelCandidates', 'getAiVoiceTextModelCandidates', 'missionProfileThinkingLevel'].map(n => declaration(app, n)).join(';'), c);
  const level = c.missionProfileThinkingLevel, flash = 'gemini-3-flash-preview';
  assert.equal(level('auto', 'charter-v1', flash), '', 'Auto request stays unchanged');
  assert.equal(level('economy', 'charter-v1', flash), 'low');
  assert.equal(level('economy', 'bush-narrative-v1', flash), 'low');
  for (const p of ['planner-v4-direct', 'mission-writer-v5', 'poi-photo-apt-v1.6', 'medical-v1', 'sar-briefing-v2', '']) assert.equal(level('economy', p, flash), 'medium', p);
  assert.equal(level('economy', 'charter-v1', 'gemini-3.6-flash'), '', 'fallback models keep their default');
  assert.equal(level('quality', 'x', 'gemini-3.8-flash'), 'medium');
  assert.equal(c.normalizeAiModelProfile('high_quality'), 'quality');
  assert.equal(c.getAiTextModelCandidates('gemini', 'high_quality')[0][0], 'gemini-3.8-flash');
  assert.equal(c.getAiVoiceTextModelCandidates('gemini', 'quality')[0][0], flash);
  assert.equal(c.getAiVoiceTextModelCandidates('gemini', 'economy')[0][0], 'gemini-3.5-flash-lite');
  assert.equal(JSON.stringify(c.getAiVoiceTextModelCandidates('gemini', 'auto')), JSON.stringify(c.getAiTextModelCandidates('gemini', 'auto')));
});

test('weather of the surroundings: rounded coordinates, nearest station wins (field test 01.12.2026)', async () => {
  const urls = [], c = vm.createContext({ Map, Date, calcNav: (a, b, x, y) => ({ dist: Math.hypot((a - x) * 60, (b - y) * 40) }), _looksLikeIcao: () => true,
    _missionWxCache: new Map(), MISSION_WX_CACHE_TTL_MS: 1000, MISSION_WX_EMPTY_CACHE_TTL_MS: 1000, MISSION_WX_CACHE_MAX_ENTRIES: 9, MISSION_WX_METAR_TIMEOUT_MS: 1000, MISSION_WX_DWD_START_MS: 100, MISSION_WX_DECIDE_MS: 200, MISSION_WX_DWD_LIMIT_MS: 100, _missionWxPending: new Map(), setTimeout, clearTimeout, window: {},
    _fetchMissionMetarStore: async () => null, _missionWxNoteFetch: () => {},
    _fetchMetarArrayViaVariants: async url => { urls.push(url); return url.includes('bbox=') ? [{ icaoId: 'EDTL', lat: 48.37, lon: 7.83, rawOb: 'METAR EDTL 011050Z 01003KT 6000 BKN007 04/03 Q1029', wdir: 10, wspd: 3, clouds: [{ cover: 'BKN', base: 700 }] }, { icaoId: 'WEIT', lat: 50, lon: 9, rawOb: 'X' }] : null; } });
  for (const name of ['_fetchMissionMetar', '_fetchMissionDwdWeather', '_missionWxKey', '_missionWxCached', '_missionWxStore', 'fetchMissionWeatherSnapshot']) vm.runInContext(declaration(read('app.js'), name), c);
  const wx = await c.fetchMissionWeatherSnapshot('EDTW', 48.2791671753, 8.4283332825);
  const bbox = new URL(urls[0]).searchParams.get('bbox').split(',');
  assert.equal(bbox.length, 4); assert.ok(bbox.every(v => /^-?\d+\.\d{5}$/.test(v)), bbox.join());
  assert.equal(wx.station, 'EDTL'); assert.equal(wx.ceilingFtAgl, 700); assert.equal(wx.visKm, 6);
});

test('AI times stay in the report after accepting', () => {
  const app = read('app.js'), i = app.indexOf("restoreSource: String(options.source || '')"), snapshot = app.slice(i, i + 4500);
  assert.match(snapshot, /aiUsage: md\.aiUsage \|\| null/);
});

test('weather paragraph: values of the two airfields are never swapped; one shared METAR stays allowed', () => {
  require('../mission-private-outing-core.js');
  const api = require('../mission-private-episode-v6.js');
  const raw = (station, o) => ({ raw: 'METAR ' + station, station, observedAt: '2026-12-01T10:50:00.000Z', freshness: 'recent', source: 'METAR', stationDistanceNm: 5, visKm: 6, ceilingFtAgl: 700, ...o });
  const flight = (a, b) => api.flightContext({ route: { startName: 'A', targetName: 'B', distanceNm: 47.3 }, weather: { dep: { raw: a }, dest: { raw: b } } });
  const two = flight(raw('EDTL', { windDeg: 10, windKts: 3 }), raw('EDDS', { windDeg: 240, windKts: 25 }));
  const ok = t => api.resolveFlightBriefing(t, two);
  const head = 'Von [[route.start]] nach [[route.target]], [[route.distance]]. ';
  assert.match(ok(head + 'Wind [[start.wind]] aus [[start.direction]]. Am Ziel [[target.wind]] aus [[target.direction]].'), /25 Knoten aus 240/);
  assert.equal(ok(head + 'Wind [[start.wind]] aus [[start.direction]]. Am Ziel [[start.wind]] aus [[target.direction]].'), '', 'live case');
  assert.equal(ok(head + 'Am Ziel weht [[start.wind]] aus [[target.direction]].'), '', 'single mix inside one sentence');
  assert.equal(ok(head + 'Am Start [[target.wind]]. Am Ziel [[target.wind]].'), '');
  assert.ok(ok(head + 'Am Start [[start.wind]] aus [[start.direction]], am Ziel [[target.wind]] aus [[target.direction]].'), 'both in one sentence');
  assert.ok(ok(head + 'Am Ziel [[target.wind]] aus [[target.direction]], dort bleibt es bei [[target.wind]], am Start [[start.wind]].'), 'repeating is fine when both are told');
  const same = flight(raw('EDTL', { windDeg: 10, windKts: 3 }), raw('EDTL', { windDeg: 10, windKts: 3, stationDistanceNm: 9 }));
  assert.ok(api.sameWeatherObservation(same.weather[0], same.weather[1]));
  assert.ok(api.resolveFlightBriefing(head + 'Am Start [[start.wind]] aus [[start.direction]], am Ziel ebenfalls [[start.wind]] aus [[target.direction]].', same), 'one shared METAR');
  assert.ok(api.resolveFlightBriefing(head + 'Für beide Plätze meldet [[start.station]] Wind [[start.wind]].', same));
  const equal = flight(raw('EDTL', { windDeg: 10, windKts: 3 }), raw('EDDS', { windDeg: 10, windKts: 3 }));
  assert.ok(api.resolveFlightBriefing(head + 'Wind [[start.wind]] aus [[start.direction]], am Ziel [[start.wind]].', equal), 'equal values cannot mislead');
});
