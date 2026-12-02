const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
require('../mission-private-outing-core.js');
const v6 = require('../mission-private-episode-v6.js');

const app = fs.readFileSync(require.resolve('../app.js'), 'utf8');
const airport = fs.readFileSync(require.resolve('../airport-weather.js'), 'utf8');
const sample = { icaoId: 'EDDS', lat: 48.69, lon: 9.22, wdir: 240, wspd: 7, temp: 19,
  rawOb: 'METAR EDDS 141220Z 24007KT 9999 FEW030 19/12 Q1025' };

function harness() {
  let now = 1000000;
  let respond = () => new Response(JSON.stringify([sample]));
  let store = () => { throw new Error('store offline'); };
  const calls = [], storeCalls = [];
  const c = vm.createContext({ URL, AbortController, setTimeout, clearTimeout,
    Date: class extends Date { constructor(...args){super(...(args.length?args:[now]));} static now(){return now;} }, window: {},
    calcNav: (a, b, x, y) => ({ dist: Math.hypot(a - x, b - y) }),
    fetch: async url => {
      if (String(url).startsWith('https://ga-metar.einherjer.workers.dev/')) { storeCalls.push(new URL(url)); return store(new URL(url)); }
      const upstream = new URL(new URL(url).searchParams.get('src'));
      calls.push(upstream);
      // Model the real upstream's strict rejection, rather than silently accepting malformed URLs.
      if (upstream.searchParams.has('t')) return new Response('Unexpected query parameter provided', { status: 400 });
      return respond(upstream);
    }
  });
  vm.runInContext(app.slice(app.indexOf('const _missionWxCache ='), app.indexOf('const _dwdWbiStationCache =')), c);
  vm.runInContext("const METAR_STORE_URL = 'https://ga-metar.einherjer.workers.dev/metar'; const METAR_STORE_MAX_AGE_SEC = 1200;", c);
  for (const [source, names] of [[airport, ['_parseMetarPayloadToArray', '_fetchWithTimeout', '_fetchMetarStoreRows', '_fetchMetarArrayViaVariants']],
    [app, ['_looksLikeIcao', '_fetchMissionMetar', '_missionWxNoteFetch', '_fetchMissionDwdWeather', '_missionWxKey', '_missionWxCached', '_missionWxStore', 'fetchMissionWeatherSnapshot', '_missionWxAtPlace', 'refreshMissionWeather', '_summarizeMissionWeather', '_missionPipelineV3WeatherBundle']]]) {
    for (const name of names) {
      const start = source.search(new RegExp('(?:async )?function ' + name + '\\('));
      assert.ok(start >= 0);
      vm.runInContext(source.slice(start, source.indexOf('\n}\n', start) + 2), c);
    }
  }
  vm.runInContext('_fetchMetarArrayViaVariants = ((original) => (url, o) => original(url, { ...o, retryDelayMs: 0 }))(_fetchMetarArrayViaVariants)', c);
  return { c, calls, storeCalls, advance: ms => { now += ms; }, respond: fn => { respond = fn; }, store: fn => { store = fn; } };
}

test('airport without own METAR uses nearest regional station and reaches the V6 weather input', async () => {
  const h = harness();
  h.respond(url => url.searchParams.has('ids') ? new Response(null, { status: 204 })
    : new Response(JSON.stringify([{ ...sample, icaoId: 'DIST', lat: 47, lon: 7 }, sample])));
  const wx = await h.c.fetchMissionWeatherSnapshot('EDSD', 48.63843, 8.81749);
  assert.equal(h.calls.length, 1);
  assert.ok(h.calls[0].searchParams.has('bbox'));
  assert.equal(wx.station, 'EDDS');
  assert.equal(wx.windKts, 7);
  const weather = h.c._missionPipelineV3WeatherBundle({ dep: wx, dest: wx });
  const input = v6.frame({ route: { startIcao: 'EDTW', targetIcao: 'EDSD', distanceNm: 26.6 }, weather });
  assert.equal(input.flightContext.weather[1].station, 'EDDS');
  assert.equal(input.flightContext.weather[1].airportIcao, 'EDSD');
  assert.equal(input.flightContext.weather[1].windKts, 7);
  assert.equal(v6.flightBindings(input.flightContext)['target.wind'], '7 Knoten');
});

test('successful snapshots expire after ten minutes; each airport has its own cache key', async () => {
  const h = harness();
  await h.c.fetchMissionWeatherSnapshot('EDDS', 48.69, 9.22);
  h.advance(599999);
  await h.c.fetchMissionWeatherSnapshot('EDDS', 48.69, 9.22);
  assert.equal(h.calls.length, 1);
  h.advance(1);
  h.respond(() => new Response(JSON.stringify([{ ...sample, wspd: 12 }])));
  assert.equal((await h.c.fetchMissionWeatherSnapshot('EDDS', 48.69, 9.22)).windKts, 12);
  assert.equal(h.calls.length, 2);
  await h.c.fetchMissionWeatherSnapshot('EDSB', 48.77, 8.08);
  assert.equal(h.calls.length, 3);
});

test('network errors and empty regions recover after a short backoff, without inventing weather', async () => {
  for (const fail of [() => { throw new Error('offline'); }, () => new Response('[]'),
    () => new Response(null, { status: 204 }), () => new Response('bad', { status: 400 })]) {
    const h = harness();
    h.respond(fail);
    assert.equal(await h.c.fetchMissionWeatherSnapshot('EDTW', 48.279, 8.428), null);
    const expectedCalls = h.calls.length;
    assert.ok(expectedCalls === 1 || expectedCalls === 2);
    h.respond(() => new Response(JSON.stringify([sample])));
    h.advance(29999);
    assert.equal(await h.c.fetchMissionWeatherSnapshot('EDTW', 48.279, 8.428), null);
    assert.equal(h.calls.length, expectedCalls);
    h.advance(1);
    assert.equal((await h.c.fetchMissionWeatherSnapshot('EDTW', 48.279, 8.428)).windKts, 7);
    assert.equal(h.calls.length, expectedCalls + 1);
  }
});

test('mission weather cache remains bounded over many different destinations', async () => {
  const h = harness();
  for (let i = 0; i < 140; i++) await h.c.fetchMissionWeatherSnapshot('EDDS', 48 + i / 1000, 9.22);
  assert.equal(vm.runInContext('_missionWxCache.size', h.c), 128);
  h.advance(600000);
  await h.c.fetchMissionWeatherSnapshot('EDDS', 48.69, 9.22);
  assert.equal(vm.runInContext('_missionWxCache.size', h.c), 1);
});

test('all web METAR request builders omit the rejected cache-busting query parameter', () => {
  for (const path of ['app.js', 'airport-weather.js', 'profile.js', 'checklists.js']) {
    const source = fs.readFileSync(require.resolve('../' + path), 'utf8');
    const urls = source.match(/https:\/\/aviationweather\.gov\/api\/data\/metar\?[^`\n]+/g);
    assert.ok(urls?.length, path);
    for (const url of urls) assert.ok(!url.includes('&t='), path + ': ' + url);
  }
});

test('snapshot carries gusts, layers, ceiling, station scope and stale observation without inventing null values', async()=>{
 const h=harness();
 h.respond(()=>new Response(JSON.stringify([{...sample,obsTime:100,wgst:18,wdir:null,wspd:null,temp:null,clouds:[{cover:'FEW',base:1200},{cover:'BKN',base:3500}]}])));
 h.advance(6*3600000);
 const wx=await h.c.fetchMissionWeatherSnapshot('EDDS',48.69,9.22);
 assert.equal(wx.gustKts,18);assert.equal(wx.windKts,null);assert.equal(wx.windDeg,null);
 assert.equal(wx.cloudBaseFtAgl,1200);assert.equal(wx.ceilingFtAgl,3500);
 assert.equal(wx.observedAt,'1970-01-01T00:01:40.000Z');assert.equal(wx.freshness,'stale');assert.equal(wx.stationDistanceNm,0);
 const context=v6.flightContext({weather:h.c._missionPipelineV3WeatherBundle({dep:wx})});
 assert.equal(context.weather[0].freshness,'stale');assert.equal(context.weather[0].ceilingFtAgl,3500);
 assert.equal(v6.flightBindings(context)['start.gust'],'18 Knoten');
});

test('server failures retry once while rate limits do not retry',async()=>{
 for(const status of [503,429]){
  const h=harness();h.respond(()=>new Response('unavailable',{status}));
  assert.equal(await h.c.fetchMissionWeatherSnapshot('EDDS',48.69,9.22),null);
  assert.equal(h.calls.length,status===503?2:1);
 }
});

const dwdRow = { wspd: 4.4, wdir: 113, ceilingMslM: 612, modelTerrainMslM: 268, cloudTotalPct: 84, temp2mC: 4.8, contourValidAt: Date.UTC(2026, 11, 1, 13) };
function shortTimes(h) { h.c.setTimeout = (fn, ms) => setTimeout(fn, ms / 100); }
const never = signalled => new Promise(resolve => { signalled.resolve = resolve; });
test('DWD steps in when the report fails, as a model value without visibility or gusts', async () => {
  const h = harness(); h.respond(() => new Response('[]')); let asked = 0;
  h.c.window.fetchStaticDwdWeatherPoints = async (points, o) => { asked++; assert.equal(o.includePressure, true); return [dwdRow]; };
  const wx = await h.c.fetchMissionWeatherSnapshot('EDTQ', 48.864, 9.225);
  assert.equal(asked, 1); assert.equal(wx.model, 'DWD ICON-EU'); assert.equal(wx.windKts, 4); assert.equal(wx.windDeg, 110);
  assert.equal(wx.ceilingFtAgl, 1100); assert.equal(wx.visKm, null); assert.equal(wx.gustKts, null); assert.equal(wx.station, null);
  assert.match(h.c._summarizeMissionWeather(wx), /keine Stationsmeldung/);
  const f = v6.flightContext({ route: { startName: 'Pattonville', targetName: 'Winzeln', distanceNm: 47.3 }, weather: { dep: { raw: wx }, dest: { raw: { station: 'EDTL', windKts: 3 } } } });
  assert.equal(Object.keys(v6.flightBindings(f)).some(k => k.startsWith('start.')), false);
  const text = v6.resolveFlightBriefing('Wir starten bei ruhigem Wetter über [[route.distance]]. Am Ziel weht [[target.wind]].', f);
  assert.equal(text, 'Die Strecke ist 47,3 NM lang. Der DWD erwartet gegen 13:00 UTC am Start Wind mit 4 kt aus 110°, eine Hauptwolkenuntergrenze um 1100 ft über Grund und 85 % Bedeckung. Zu Böen und Sicht liegen keine Angaben vor. Am Ziel weht 3 Knoten.');
});
test('a report arriving in time wins without asking DWD', async () => {
  const h = harness(); h.c.window.fetchStaticDwdWeatherPoints = async () => { throw Error('not needed'); };
  assert.equal((await h.c.fetchMissionWeatherSnapshot('EDDS', 48.69, 9.22)).station, 'EDDS');
});
test('a hanging report: DWD decides, the late report replaces it; parallel callers share one request', async () => {
  const h = harness(), gate = {}; h.respond(() => never(gate)); 
  h.c.AbortController = class { constructor() { this.signal = {}; } abort() {} };
  h.c.window.fetchStaticDwdWeatherPoints = async () => [dwdRow]; shortTimes(h);
  const both = await Promise.all([1, 2].map(() => h.c.fetchMissionWeatherSnapshot('EDTQ', 48.864, 9.225)));
  assert.equal(h.calls.length, 1); assert.equal(both[0].model, 'DWD ICON-EU'); assert.equal(both[1], both[0]);
  const weather = { dep: both[0], dest: null }, places = { dep: { icao: 'EDTQ', lat: 48.864, lon: 9.225 } };
  assert.equal(h.c.refreshMissionWeather(weather, places).dep.model, 'DWD ICON-EU');
  gate.resolve(new Response(JSON.stringify([sample]))); await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(h.c.refreshMissionWeather(weather, { dep: { ...places.dep, elevFt: 919 } }).dep.station, 'EDDS');
  // The place elevation stays with the mission, never with the cached report; 0 and null are unknown.
  assert.equal(weather.dep.placeElevFt, 919);
  for (const elevFt of [0, null, undefined]) { const next = { dep: null }; h.c.refreshMissionWeather(next, { dep: { ...places.dep, elevFt } }); assert.equal(next.dep.placeElevFt, undefined); }
});
test('neither report nor DWD: no weather, nothing invented, an error of DWD stays silent', async () => {
  for (const dwd of [undefined, async () => [null], async () => { throw Error('down'); }]) {
    const h = harness(); h.respond(() => new Response('[]')); h.c.window.fetchStaticDwdWeatherPoints = dwd;
    assert.equal(await h.c.fetchMissionWeatherSnapshot('EDTQ', 48.864, 9.225), null);
  }
});
test('weak model wind has no direction; both places from DWD: app text only', () => {
  const f = v6.flightContext({ route: { distanceNm: 20 }, weather: Object.fromEntries(['dep', 'dest'].map(k => [k, { raw: { model: 'DWD ICON-EU', windKts: 2, windDeg: null } }])) });
  const text = v6.resolveFlightBriefing('Herrlich ruhig über [[route.distance]].', f);
  assert.doesNotMatch(text, /Herrlich|Stationsbeobachtungen/); assert.equal(text.split('schwachen Wind unter 3 kt').length, 3);
});
test('both places from DWD become one short sentence', () => {
  const raw = { model: 'DWD ICON-EU', windKts: 2, ceilingFtAgl: 1900, cloudCoverPercent: 90, validAt: '2026-12-01T19:00:00.000Z' };
  const f = v6.flightContext({ route: { distanceNm: 47.3 }, weather: { dep: { raw }, dest: { raw: { ...raw, ceilingFtAgl: 1400, cloudCoverPercent: 65 } } } });
  assert.equal(v6.weatherFallback(f), 'Der DWD erwartet gegen 19:00 UTC am Start schwachen Wind unter 3 kt, eine Hauptwolkenuntergrenze um 1900 ft über Grund und 90 % Bedeckung; am Ziel schwachen Wind unter 3 kt, eine Hauptwolkenuntergrenze um 1400 ft über Grund und 65 % Bedeckung. Zu Böen und Sicht liegen keine Angaben vor.');
  assert.match(v6.weatherFallback(f, { targetLabel: 'Zielgebiet' }), /; im Zielgebiet schwachen/);
});

test('the own METAR store answers first; the direct way stays the fallback', async () => {
  const h = harness();
  h.store(() => new Response(JSON.stringify({ ageSec: 120, rows: [{ ...sample, icaoId: 'DIST', lat: 47, lon: 7 }, { ...sample, wspd: 9 }] })));
  const wx = await h.c.fetchMissionWeatherSnapshot('EDSD', 48.63843, 8.81749);
  assert.equal(h.storeCalls.length, 1); assert.equal(h.calls.length, 0);
  assert.ok(h.storeCalls[0].searchParams.has('bbox'));
  assert.equal(wx.station, 'EDDS'); assert.equal(wx.windKts, 9); assert.equal(wx.via, 'store');
  const note = h.c.window.gaMissionWeatherFetches.at(-1);
  assert.equal(note.via, 'METAR-Vorrat'); assert.equal(note.station, 'EDDS');
  for (const fail of [() => new Response(JSON.stringify({ ageSec: 1500, rows: [sample] })),
    () => new Response(JSON.stringify({ ageSec: 60, rows: [] })), () => new Response('down', { status: 503 })]) {
    const g = harness(); g.store(fail);
    const direct = await g.c.fetchMissionWeatherSnapshot('EDDS', 48.69, 9.22);
    assert.equal(g.storeCalls.length, 1); assert.equal(g.calls.length, 1);
    assert.equal(direct.windKts, 7); assert.equal(direct.via, 'direct');
    assert.equal(g.c.window.gaMissionWeatherFetches.at(-1).via, 'METAR direkt');
  }
});

test('a store that hangs is left after its own short limit, not the long METAR limit', async () => {
  const h = harness(); shortTimes(h);
  h.store(url => new Promise(() => {}));
  const realFetch = h.c.fetch;
  h.c.fetch = (url, o) => String(url).includes('ga-metar') ? new Promise((_, reject) => o.signal.addEventListener('abort', () => reject(new Error('aborted')))) : realFetch(url, o);
  const started = Date.now();
  const wx = await h.c.fetchMissionWeatherSnapshot('EDDS', 48.69, 9.22);
  assert.equal(wx.via, 'direct'); assert.ok(Date.now() - started < 1000);
});
