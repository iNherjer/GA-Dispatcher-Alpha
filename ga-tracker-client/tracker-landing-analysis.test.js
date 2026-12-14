'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createLandingAnalysis, measureRunway } = require('./tracker-landing-analysis.js');
const { createRunwayLookup } = require('./tracker-landing-runways.js');

const point = (north, east = 0) => ({ lat: 48 + north / 111195, lon: 9 + east / (111195 * Math.cos(48 * Math.PI / 180)) });
const strip = { ...point(0), heading: 0, length: 1000, width: 30, icao: 'TEST' };
test('runway directions, width, intersection, extension and alignment', () => {
  const p = point(-300, 9);
  const a = measureRunway(p, 0, [strip]);
  assert.equal(a.offsetM, 9);
  assert.equal(a.fromStartM, 200);
  assert.equal(measureRunway(p, 180, [strip]).offsetM, -9);
  assert.equal(measureRunway(p, 180, [strip]).fromStartM, 800);
  assert.equal(measureRunway(p, 0, [{ ...strip, width: 15 }]), null);
  assert.equal(measureRunway(point(0), 0, [strip, { ...strip, heading: 90 }]), null);
  assert.equal(measureRunway(point(501), 0, [strip]), null);
  assert.equal(measureRunway(p, 80, [strip]), null);
  assert.equal(measureRunway(point(-5, 200), 90, [{ ...strip, heading: 90 }]).offsetM, 5);
});

const air = { observedAt: 1000, ...point(-10), onGround: false, touchdownLat: 0, touchdownLon: 0, touchdownFps: 0 };
const ground = { observedAt: 1300, ...point(0), onGround: true, touchdownLat: 48, touchdownLon: 9, touchdownFps: -8 };
test('delayed position, separate contacts and immutable finalization', () => {
  const a = createLandingAnalysis();
  a.observe(air);
  a.observe({ ...ground, touchdownLat: 0, touchdownLon: 0 });
  let reply;
  a.observe({ ...ground, observedAt: 1400 }, (_, done) => { reply = done; });
  const saved = a.summary();
  reply([strip]);
  assert.equal(saved.last.runway, undefined);
  a.observe({ ...ground, observedAt: 1500, onGround: false });
  a.observe({ ...ground, ...point(8), observedAt: 1800, touchdownLat: point(8).lat, touchdownFps: -2 });
  const { count, first, last } = a.summary();
  assert.equal(count, 2);
  assert.equal(first.normalFpm, -480);
  assert.equal(first.runway.offsetM, 0);
  assert.equal(last.normalFpm, -120);
  a.reset();
  assert.equal(a.summary(), null);
});
test('late SimVars cannot be assigned across two unresolved rapid contacts', () => {
  const a = createLandingAnalysis();
  a.observe(air);
  a.observe({ ...air, observedAt: 1100, onGround: true });
  a.observe({ ...air, observedAt: 1200 });
  a.observe(ground);
  assert.deepEqual(a.summary(), { version: 1, count: 2, first: { at: 1100 }, last: { at: 1300 } });
});
test('stale, invalid and interrupted telemetry never supplies a measurement', () => {
  for (const change of [{ simPaused: true }, { inMenuOrMap: true }, { slewActive: true }, { lat: 49 }, { observedAt: 3000 }]) {
    const a = createLandingAnalysis();
    a.observe(air);
    a.observe({ ...ground, ...change });
    assert.equal(a.summary(), null);
  }
  for (const change of [{ touchdownLat: 0, touchdownLon: 0 }, { touchdownLat: 49 }, { touchdownFps: 0 }, { touchdownFps: null }]) {
    const a = createLandingAnalysis();
    a.observe(air);
    a.observe({ ...ground, ...change, vsFpm: -500 });
    assert.equal(a.summary().last.normalFpm, undefined);
  }
});
test('SimConnect waits for every airport page and rejects incomplete runway data', () => {
  for (const complete of [true, false]) {
    let listId, request, result;
    const h = Object.assign(new EventEmitter(), {
      addToFacilityDefinition() {},
      requestFacilitiesListEx1(type, id) { listId = id; },
      requestFacilityData(def, id) { request = id; }
    });
    createRunwayLookup(h)(point(0), rows => { result = rows; });
    h.emit('airportList', { requestID: listId, entryNumber: 1, outOf: 2, arraySize: 1,
      airports: [{ icao: 'TEST', latitude: 48, longitude: 9 }] });
    assert.equal(request, undefined);
    h.emit('airportList', { requestID: listId, entryNumber: 0, outOf: 2, arraySize: 0, airports: [] });
    assert.ok(request);
    h.emit('facilityData', { userRequestId: request, type: 0, data: { readInt32: () => 1 } });
    const data = [48, 9, 0, 1000, 30];
    if (complete) h.emit('facilityData', { userRequestId: request, type: 1, listSize: 1, itemIndex: 0,
      data: { readFloat64: () => data.shift(), readFloat32: () => data.shift() } });
    h.emit('facilityDataEnd', { userRequestId: request });
    assert.deepEqual(result, complete ? [strip] : undefined);
  }
});
test('web logbook displays only measured values in free flights', () => {
  const element = () => ({ children: [], appendChild(el) { this.children.push(el); }, append() {},
    querySelector: () => null, querySelectorAll: () => [] });
  const body = element();
  const window = { showFlightDebrief() { body.children = []; } };
  const document = { getElementById: () => body, querySelector: () => null, createElement: element };
  require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../flight-logbook-view.js'), 'utf8'), { window, document });
  const landingAnalysis = { version: 1, count: 2, first: {}, last: { source: 'sim-touchdown', normalFpm: -180,
    runway: measureRunway(point(0, -3.2), 0, [strip]) } };
  const render = entry => {
    window.GAFlightLogbook.openEntry(entry);
    return body.children.find(s => s.className.includes('flight-landing-section'))?.children.map(c => c.textContent);
  };
  assert.equal(render({ kind: 'free' }), undefined);
  assert.equal(render({ kind: 'mission', landingAnalysis }), undefined);
  const lines = render({ kind: 'free', landingAnalysis });
  assert.match(lines[1], /keine gesicherten/);
  assert.match(lines[2], /180 ft.min.*3,2 m links.*500 m ab Bahnanfang/);
});

test('rate may follow position, without duplicate queries or changing an already measured contact', () => {
  const a = createLandingAnalysis();
  let requests = 0;
  const lookup = (_, done) => { requests++; done([strip]); };
  a.observe(air);
  a.observe({ ...ground, touchdownFps: 0 }, lookup);
  a.observe({ ...ground, observedAt: 1450 }, lookup);
  a.observe({ ...ground, observedAt: 1600, touchdownFps: -1 }, lookup);
  assert.equal(requests, 1);
  assert.equal(a.summary().last.normalFpm, -480);
});

test('delayed rate from first contact must not attach to second position', () => {
  const a = createLandingAnalysis();
  a.observe(air);
  a.observe({ ...ground, touchdownFps: 0 });
  a.observe({ ...ground, observedAt: 1400, onGround: false, touchdownFps: 0 });
  a.observe({ ...ground, observedAt: 1550, ...point(7), touchdownLat: point(7).lat });
  assert.equal(a.summary().last.normalFpm, undefined);
});

test('a changing coordinate pair must not combine an old position and a new rate', () => {
  const a = createLandingAnalysis();
  a.observe(air);
  a.observe({ ...ground, touchdownFps: 0 });
  a.observe({ ...ground, observedAt: 1450, touchdownLat: point(2).lat });
  assert.equal(a.summary().last.normalFpm, undefined);
});

test('SimConnect disconnect cancels outstanding requests and detaches listeners', () => {
  const h = Object.assign(new EventEmitter(), {
    addToFacilityDefinition() {},
    requestFacilitiesListEx1() { this.requests = (this.requests || 0) + 1; }
  });
  const lookup = createRunwayLookup(h);
  lookup(point(0), assert.fail);
  lookup.dispose();
  lookup(point(0), assert.fail);
  assert.equal(h.requests, 1);
  assert.deepEqual(h.eventNames(), []);
});

test('SimConnect binary facility response through the installed decoder', () => {
  const { RawBuffer } = require('node-simconnect/dist/RawBuffer');
  const { RecvAirportList } = require('node-simconnect/dist/recv/RecvAirportList');
  const { RecvFacilityData } = require('node-simconnect/dist/recv/RecvFacilityData');
  const { RecvFacilityDataEnd } = require('node-simconnect/dist/recv/RecvFacilityDataEnd');
  let listId, request, result;
  const h = Object.assign(new EventEmitter(), {
    addToFacilityDefinition() {},
    requestFacilitiesListEx1(type, id) { listId = id; },
    requestFacilityData(def, id, icao, region) { request = { id, icao, region }; }
  });
  const lookup = createRunwayLookup(h);
  lookup(point(0), rows => { result = rows; });
  const packet = (ints, size = 0) => {
    const b = Buffer.alloc(ints.length * 4 + size);
    ints.forEach((v, i) => b.writeInt32LE(v, 4 * i));
    return b;
  };
  const page = packet([listId, 1, 0, 1], 33);
  page.write('TEST', 16);
  page.write('ED', 22);
  page.writeDoubleLE(48, 25);
  page.writeDoubleLE(9, 33);
  h.emit('airportList', new RecvAirportList(new RawBuffer(page)));
  assert.equal(request.icao, 'TEST');
  assert.equal(request.region, 'ED');
  const id = request.id;
  const airport = packet([id, 1, 0, 0, 0, 0, 0, 1]);
  h.emit('facilityData', new RecvFacilityData(new RawBuffer(airport)));
  const runway = packet([id, 2, 1, 1, 1, 0, 1], 28);
  runway.writeDoubleLE(48, 28);
  runway.writeDoubleLE(9, 36);
  runway.writeFloatLE(0, 44);
  runway.writeFloatLE(1000, 48);
  runway.writeFloatLE(30, 52);
  h.emit('facilityData', new RecvFacilityData(new RawBuffer(runway)));
  h.emit('facilityDataEnd', new RecvFacilityDataEnd(new RawBuffer(packet([id]))));
  assert.deepEqual(result, [strip]);
  lookup.dispose();
});

test('local report joins delayed runway results to the right contact without identifiers', () => {
  const { landingReport } = require('../tools/landing-report.cjs');
  const log = [];
  const analysis = createLandingAnalysis(line => log.push('[2026-12-13] ' + line));
  let reply;
  analysis.observe(air);
  analysis.observe({ ...ground, touchdownFps: 0 }, (_, done) => { reply = done; });
  analysis.observe({ ...ground, observedAt: 1400 });
  analysis.observe({ ...ground, observedAt: 1600, onGround: false });
  analysis.observe({ ...ground, observedAt: 1800 });
  analysis.observe({ ...ground, observedAt: 2700 });
  reply([strip]);
  const rows = landingReport([...log, 'unrelated secret line', 'LANDING_SAMPLE {bad}'].join('\n'));
  assert.equal(rows.length, 2);
  assert.equal(rows[0].RateMs, 100);
  assert.equal(rows[0].ftMin, -480);
  assert.equal(rows[0].QuerM, 0);
  assert.equal(rows[0].Bahn, 'matched');
  assert.equal(rows[1].Fehlt, 'position/unchanged');
  assert.equal(rows[1].QuerM, null);
  assert.doesNotMatch(JSON.stringify({ log, rows }), /secret|TEST|latitude|longitude|icao/i);
});

test('diagnostic failure never prevents recording, missing facilities do not invent a centerline', () => {
  const a = createLandingAnalysis(() => { throw Error('disk'); });
  a.observe(air);
  a.observe(ground, (_, done) => done(undefined, 'timeout'));
  assert.equal(a.summary().last.normalFpm, -480);
  assert.equal(a.summary().last.runway, undefined);
});
