'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createTrackerRadioService } = require('./tracker-radio-service.js');
const lookups = require('./tracker-pax-lookups.js');

const box = (west, south, east, north) => ({ type: 'Polygon', coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]] });
const fis = { _id: 'f', name: 'FIS LANGEN', type: 33, geometry: box(7, 47, 10, 50), frequencies: [{ name: 'LANGEN INFORMATION', value: '128.950', primary: true }] };

test('tracker radio service builds the route list and the current frequency without any window (v700)', async () => {
  let clock = 1000000; const logs = []; let routeCalls = 0;
  const data = {
    aviation: { getPopupSnapshot: async request => { if (request.radiusNm === 30) routeCalls++; return { airspaces: [fis], airports: [
      { icaoCode: 'EDTF', name: 'Freiburg', type: 2, geometry: { coordinates: [7.83, 48.02] }, frequencies: [{ name: 'FREIBURG RADIO', value: '118.255' }],
        runways: [{ designator: '16', surface: { mainComposite: 2 }, dimension: { length: { value: 1062, unit: 0 } } },
          { designator: '34', surface: { mainComposite: 2 }, dimension: { length: { value: 1062, unit: 0 } } }] },
      { icaoCode: 'EDXH', name: 'Heli', type: 7, geometry: { coordinates: [8.0, 48.1] } }], navaids: [] }; } },
    airspaces: async () => [fis]
  };
  const route = { route: { waypoints: [{ lat: 48.02, lon: 7.83, name: 'EDTF' }, { lat: 48.3, lon: 8.6, name: 'Titisee' }] }, context: { departureIcao: 'EDTF' } };
  const service = createTrackerRadioService({ data, getRoute: () => route, log: line => logs.push(line), now: () => clock });
  assert.equal(service.snapshot(), null);
  service.observe({ lat: 48.1, lon: 8.0, alt: 3500, agl: 2500 });
  await new Promise(resolve => setImmediate(resolve)); await new Promise(resolve => setImmediate(resolve));
  clock += 6000; service.observe({ lat: 48.1, lon: 8.0, alt: 3500, agl: 2500 });
  const list = lookups.normalizeRadioList(service.snapshot(), clock);
  assert.equal(list.current.frequency, '128.950'); assert.equal(list.current.station, 'LANGEN INFORMATION');
  assert.equal(list.dep.icao, 'EDTF'); assert.deepEqual(list.waypoints.map(wp => wp.frequency && wp.frequency.value), ['118.255', '128.950']);
  assert.match(lookups.radioListText(list), /^Funk-Liste \(Radio-Menue\):\n- Jetzt zustaendig \(eure Position\): LANGEN INFORMATION 128,950 \(FIS LANGEN\)/);
  assert.ok(logs.some(line => /^RADIO_LIST source=tracker points=2 enroute=1/.test(line)));
  assert.ok(logs.some(line => line === 'RADIO_CURRENT kind=fis freq=128.950 space=FIS_LANGEN'));
  assert.ok(!logs.some(line => /48\.|7\.8|8\.6/.test(line)), 'no coordinates in the log');
  // Gleiche Route: kein neuer Abruf; veraltete aktuelle Frequenz faellt weg.
  service.observe({ lat: 48.1, lon: 8.0, alt: 3500, agl: 2500 });
  assert.equal(routeCalls, 1);
  assert.equal(lookups.normalizeRadioList(service.snapshot(), clock + 120000).current, null);
  // Naechste Plaetze fuer den Pax: Richtung von der Flugrichtung aus, Hubschrauberplatz nicht dabei, nichts davon im Log.
  assert.deepEqual(list.nearest.airports.map(apt => apt.icao), ['EDTF']);
  assert.equal(lookups.nearestText(list, { lat: 48.1, lon: 8.0, hdg: 90 }),
    'Naechste Plaetze (Karte, von eurer Position aus, der naechste zuerst):\n- EDTF Freiburg (Flugplatz): 8,3 NM, rechts hinten (etwa 5 Uhr), Piste 16/34 1062 m Gras, FREIBURG RADIO 118,255');
  assert.ok(logs.some(line => line === 'RADIO_NEAREST count=1 first=EDTF nm=8'));
  // EFB-Kartenpaket und Web-Statuspaket bekommen denselben Wert.
  assert.equal(service.wire().current.value, 'FIS 128.950');
  const map = service.mapContext({ route: { waypoints: route.route.waypoints },
    context: { frequency: 'alt', waypointLabels: [{ lat: 48.02, lon: 7.83, name: 'EDTF', frequency: '📻 118.255' }] } });
  assert.equal(map.context.frequency, 'FIS 128.950'); assert.equal(map.context.frequencySource, 'Offenes Gebiet');
  assert.equal(map.context.radioCurrent.station, 'LANGEN INFORMATION');
  assert.deepEqual(map.context.waypointLabels.map(label => label.frequency), ['📻 118.255', '🌐 FIS 128.950']);
  clock += 60000; assert.equal(service.wire(), null);
});

test('radio service: answers that arrive after a reset are dropped', async () => {
  const { createTrackerRadioService } = require('./tracker-radio-service.js');
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const airport = { icaoCode: 'EDTF', name: 'Freiburg', type: 2, geometry: { coordinates: [7.83, 48.02] } };
  const service = createTrackerRadioService({ data: { airspaces: async () => [],
    aviation: { getPopupSnapshot: async () => { await gate; return { airports: [airport], airspaces: [], navaids: [] }; } } } });
  service.observe({ lat: 48.1, lon: 8.0, alt: 3000, agl: 2000 });
  service.reset();
  release();
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(service.snapshot(), null);
});

test('a late route answer after the route was deleted or changed is dropped (finding 10.12.2026)', async () => {
  const logs = []; const pending = [];
  const data = {
    aviation: { getPopupSnapshot: request => request.radiusNm === 30 ? new Promise(resolve => pending.push(() => resolve({ airspaces: [fis],
      airports: [{ icaoCode: 'EDTF', name: 'Freiburg', type: 2, geometry: { coordinates: [7.83, 48.02] }, frequencies: [{ name: 'FREIBURG RADIO', value: '118.255' }] }], navaids: [] })))
      : Promise.resolve({ airspaces: [], airports: [], navaids: [] }) },
    airspaces: async () => [fis]
  };
  let route = { route: { waypoints: [{ lat: 48.02, lon: 7.83, name: 'EDTF' }, { lat: 48.3, lon: 8.6, name: 'Titisee' }] }, context: { departureIcao: 'EDTF' } };
  const service = createTrackerRadioService({ data, getRoute: () => route, log: line => logs.push(line), now: () => 1000000 });
  service.observe({ lat: 48.1, lon: 8.0, alt: 3500, agl: 2500 });
  assert.equal(pending.length, 1);
  route = null; // Route geloescht, Antwort steht noch aus
  service.observe({ lat: 48.1, lon: 8.0, alt: 3500, agl: 2500 });
  pending.shift()();
  for (let i = 0; i < 5; i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(service.routeList(), null, 'the deleted route does not come back');
  assert.ok(logs.some(line => /RADIO_LIST source=tracker status=dropped reason=route_changed/.test(line)), logs.join('\n'));
});
