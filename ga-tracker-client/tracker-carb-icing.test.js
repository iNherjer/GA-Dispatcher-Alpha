'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {assess, createCarbIcing, CARB_ICING_VARS} = require('./tracker-carb-icing.js');
const {createWeatherDiagnostics} = require('./tracker-weather-diagnostics.js');

const NOW = 1e12, HEAT = {engineType: 0, carbHeatAvailable: 1, antiIceOn: 0};
const metar = {tempC: 14, dewpC: 10, at: NOW - 20 * 60000, distNm: 8};
const wet = {extra: HEAT, tempC: 10, aglFt: 2000, inCloud: false, precipActive: false, metar, now: NOW};

test('icing weather needs a fitting temperature and rain, cloud or humid air', () => {
  assert.deepEqual(assess(wet), {heat: 'heat', cause: 'humid'});
  assert.equal(assess({...wet, precipActive: true}).cause, 'precipitation');
  assert.equal(assess({...wet, inCloud: true, metar: null}).cause, 'cloud');
  assert.equal(assess({...wet, metar: null}), null, 'without humidity there is no occasion');
  assert.equal(assess({...wet, metar: {...metar, dewpC: 2}}), null, 'dry air');
  for (const tempC of [-12, 31, null]) assert.equal(assess({...wet, tempC, precipActive: true}), null, String(tempC));
});

test('a METAR counts only while it is fresh, close and matches the simulator temperature', () => {
  assert.equal(assess({...wet, metar: {...metar, at: NOW - 2 * 3600000}}), null);
  assert.equal(assess({...wet, metar: {...metar, distNm: 45}}), null);
  assert.equal(assess({...wet, tempC: 22}), null, 'other weather preset in the simulator');
  assert.equal(assess({...wet, aglFt: null}), null);
});

test('only a piston aircraft with carburettor heat or without a known answer is reminded', () => {
  assert.equal(assess({...wet, extra: {...HEAT, engineType: 5}}), null, 'turboprop');
  assert.equal(assess({...wet, extra: {...HEAT, carbHeatAvailable: 0}}), null, 'injected engine');
  assert.equal(assess({...wet, extra: {...HEAT, antiIceOn: 1}}), null, 'already on');
  assert.equal(assess({...wet, extra: {engineType: 0, carbHeatAvailable: null, antiIceOn: null}}).heat, 'ask');
  assert.equal(assess({...wet, extra: {}}), null, 'nothing known about the engine');
});

test('the log shows every change once', () => {
  const logs = [], icing = createCarbIcing({log: line => logs.push(line)});
  icing.observe(wet); icing.observe({...wet, now: NOW + 1000}); icing.observe({...wet, precipActive: true, now: NOW + 20000});
  assert.equal(logs.length, 2); assert.match(logs[0], /^CARB_ICING heat=heat cause=humid .*spread=4$/); assert.match(logs[1], /cause=precipitation/);
  assert.equal(new Set(CARB_ICING_VARS.map(item => item.key)).size, 3);
});

test('the weather diagnostics hand out the nearest METAR with its distance', async () => {
  const rows = [{icaoId: 'EDTL', lat: 48.37, lon: 7.83, temp: 12, dewp: 9, obsTime: NOW / 1000 - 600}];
  const diagnostics = createWeatherDiagnostics({now: () => NOW, fetch: async () => ({ok: true, json: async () => ({rows, ageSec: 5}), text: async () => JSON.stringify(rows)})});
  assert.equal(diagnostics.metarNear({lat: 48.4, lon: 7.9}), null);
  diagnostics.observe({lat: 48.4, lon: 7.9, onGround: false, hasMission: true});
  await new Promise(resolve => setTimeout(resolve, 20));
  const near = diagnostics.metarNear({lat: 48.4, lon: 7.9});
  assert.equal(near.tempC, 12); assert.equal(near.dewpC, 9); assert.equal(near.at, NOW - 600000); assert.ok(near.distNm < 5);
});
