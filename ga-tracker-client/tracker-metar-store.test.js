'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { fetchMetarStoreRows } = require('./tracker-metar-store');
const { createProfileData } = require('./tracker-profile-data');
const { createWeatherDiagnostics } = require('./tracker-weather-diagnostics');
const row = { icaoId: 'EDDS', lat: 48.69, lon: 9.22, temp: 2, dewp: 0, rawOb: 'METAR EDDS 020720Z 20003KT 9999 OVC008 02/M00 Q1029' };
const reply = body => ({ ok: true, json: async () => body });

test('only AviationWeather METAR requests go to the store; old, empty or failed answers mean the direct way', async () => {
  const urls = [];
  const fetchImpl = async url => { urls.push(url); return reply({ ageSec: 60, rows: [row] }); };
  assert.deepEqual(await fetchMetarStoreRows('https://aviationweather.gov/api/data/metar?format=json&ids=EDDS', { fetchImpl }), [row]);
  assert.equal(urls[0], 'https://ga-metar.einherjer.workers.dev/metar?ids=EDDS');
  assert.equal(await fetchMetarStoreRows('https://example.com/api/data/metar?ids=EDDS', { fetchImpl }), null);
  assert.equal(await fetchMetarStoreRows('https://aviationweather.gov/api/data/taf?ids=EDDS', { fetchImpl }), null);
  assert.equal(urls.length, 1);
  for (const answer of [reply({ ageSec: 1500, rows: [row] }), reply({ ageSec: 10, rows: [] }), { ok: false }]) {
    assert.equal(await fetchMetarStoreRows('https://aviationweather.gov/api/data/metar?bbox=48,8,49,10', { fetchImpl: async () => answer }), null);
  }
  assert.equal(await fetchMetarStoreRows('https://aviationweather.gov/api/data/metar?bbox=48,8,49,10',
    { fetchImpl: (_url, o) => new Promise((_, reject) => o.signal.addEventListener('abort', () => reject(new Error('aborted')))), timeoutMs: 20 }), null);
});

test('EFB METAR requests through the tracker take the store, the cached direct request stays the fallback', async () => {
  let cached = 0, store = reply({ ageSec: 60, rows: [row] });
  const profile = createProfileData({ fetch: async () => store,
    cache: { get: async (_url, o) => { cached++; const bytes = Buffer.from(JSON.stringify([{ ...row, icaoId: 'DIRECT' }])); o.validate(bytes); return bytes; } } });
  const url = 'https://ga-proxy.einherjer.workers.dev/api/metar?src=' + encodeURIComponent('https://aviationweather.gov/api/data/metar?format=json&bbox=48,8,49,10');
  assert.equal((await profile.resource(url))[0].icaoId, 'EDDS'); assert.equal(cached, 0);
  store = { ok: false };
  assert.equal((await profile.resource(url))[0].icaoId, 'DIRECT'); assert.equal(cached, 1);
});

test('weather diagnostics log the stored report and say where it came from', async () => {
  const logs = [];
  const diag = createWeatherDiagnostics({ now: () => 1000, log: line => logs.push(line), fetch: async () => reply({ ageSec: 60, rows: [row] }) });
  diag.observe({ lat: 48.7, lon: 9.2, onGround: false, hasMission: true, visMeters: 10000 });
  await new Promise(resolve => setImmediate(resolve)); await new Promise(resolve => setImmediate(resolve));
  assert.match(logs.find(l => l.startsWith('SIM_WEATHER_METAR')), /station=EDDS .* src=store$/);
});
