'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('./radio-frequency-core.js');

const box = (west, south, east, north) => ({ type: 'Polygon', coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]] });
const limit = (value, unit = 1, referenceDatum = 1) => ({ value, unit, referenceDatum });
const fisWest = { _id: 'fw', name: 'FIS LANGEN', type: 33, geometry: box(7, 47, 9, 50), frequencies: [{ name: 'LANGEN INFORMATION', value: '128.950', primary: true }] };
const fisEast = { _id: 'fe', name: 'FIS MUENCHEN', type: 33, geometry: box(9, 47, 12, 50), frequencies: [{ name: 'MUENCHEN INFORMATION', value: '126.950', primary: true }] };
const ctr = { _id: 'c1', name: 'CTR STUTTGART', type: 4, icaoClass: 3, geometry: box(9.1, 48.6, 9.3, 48.8),
  lowerLimit: limit(0, 1, 0), upperLimit: limit(3500), frequencies: [{ name: 'STUTTGART TOWER', value: '118.800' }] };
const tmz = { _id: 't1', name: 'TMZ STUTTGART', type: 5, geometry: box(8.9, 48.5, 9.5, 48.9),
  lowerLimit: limit(2500), upperLimit: limit(5000), frequencies: [{ name: 'LANGEN RADAR', value: '119.200' }] };

test('current frequency: control zone before FIS, altitude band respected, FIS outside', () => {
  const spaces = [fisWest, fisEast, ctr, tmz];
  const inCtr = core.currentFrequency({ airspaces: spaces, lat: 48.7, lon: 9.2, altFt: 2000, terrainFt: 1200 });
  assert.equal(inCtr.kind, 'airspace'); assert.equal(inCtr.frequency, '118.800'); assert.equal(inCtr.station, 'STUTTGART TOWER');
  // Ueber der Kontrollzone, in der TMZ
  const above = core.currentFrequency({ airspaces: spaces, lat: 48.7, lon: 9.2, altFt: 4500, terrainFt: 1200 });
  assert.equal(above.frequency, '119.200');
  const open = core.currentFrequency({ airspaces: spaces, lat: 48.2, lon: 8.2, altFt: 3500, terrainFt: 1000 });
  assert.deepEqual([open.kind, open.frequency, open.station, open.name, open.approx], ['fis', '128.950', 'LANGEN INFORMATION', 'FIS LANGEN', false]);
  assert.equal(core.currentFrequency({ airspaces: spaces, lat: 48.2, lon: 10.5, altFt: 3500 }).frequency, '126.950');
  // Ausserhalb aller Sektoren: naechstgelegener, als Schaetzung markiert
  assert.equal(core.currentFrequency({ airspaces: spaces, lat: 51, lon: 8, altFt: 3500 }).approx, true);
});

test('radio list for a route: FIS sectors in route order, airports near the route, waypoint frequencies', () => {
  const route = [{ lat: 48.02, lon: 7.83, name: 'EDTF', icao: 'EDTF' }, { lat: 48.3, lon: 8.6, name: 'Titisee' }, { lat: 48.4, lon: 10.5, name: 'EDTX', icao: 'EDTX' }];
  const airports = [
    { icaoCode: 'EDTF', name: 'Freiburg', geometry: { coordinates: [7.83, 48.02] }, frequencies: [{ name: 'FREIBURG RADIO', value: '118.255' }, { name: 'ATIS', type: 15, value: '122.705' }] },
    { icaoCode: 'EDTX', name: 'Ziel', geometry: { coordinates: [10.5, 48.4] }, frequencies: [{ name: 'INFO', value: '123.000' }] },
    { icaoCode: 'EDNEAR', name: 'Nah', geometry: { coordinates: [9.0, 48.36] }, frequencies: [{ name: 'INFO', value: '122.500' }] },
    { icaoCode: 'EDFAR', name: 'Weit', geometry: { coordinates: [9.0, 49.5] }, frequencies: [{ name: 'INFO', value: '122.600' }] }
  ];
  const list = core.buildRadioList({ route, aviation: { airspaces: [fisEast, fisWest], airports, navaids: [
    { identifier: 'SUL', name: 'Sulz', type: 4, frequency: { value: '116.100' }, geometry: { coordinates: [8.7, 48.3] } }] } });
  assert.equal(list.schema, 'ga.radio-list.v1');
  assert.deepEqual(list.enroute.map(row => row.title), ['FIS LANGEN', 'FIS MUENCHEN']);
  assert.deepEqual(list.dep.freqs.map(f => f.label), ['FREIBURG RADIO', 'ATIS']);
  assert.deepEqual(list.airports.map(a => a.icao), ['EDNEAR']);
  assert.deepEqual(list.navaids.map(n => n.ident), ['SUL']);
  // Radio-Menue im EFB (v702) braucht Lage und Art, um Plaetze/Funkfeuer wie bisher anzuzeigen.
  assert.ok(Number.isFinite(list.airports[0].lat) && Number.isFinite(list.navaids[0].lon) && Number.isFinite(list.dep.lat));
  assert.equal(list.navaids[0].kind, 'NAV');
  assert.deepEqual(list.enroute.map(row => row.count), [1, 1]);
  assert.deepEqual(list.waypoints.map(wp => wp.frequency && wp.frequency.value), ['118.255', '128.950', '123.000']);
});

test('query windows cover long routes in pieces', () => {
  const boxes = core.routeQueryBounds([{ lat: 48, lon: 7 }, { lat: 53, lon: 13 }]);
  assert.ok(boxes.length > 3);
  boxes.forEach(b => { assert.ok(b.east - b.west <= 2); assert.ok(b.north - b.south <= 2); });
});

test('nearest airports: like the nearest menu, without heliports and closed fields, runways summarised', () => {
  const rwy = (designator, value, surface) => ({ designator, surface: { mainComposite: surface }, dimension: { length: { value, unit: 0 } } });
  const items = [
    { icaoCode: 'EDTF', name: 'Freiburg', type: 2, geometry: { coordinates: [7.83, 48.02] }, runways: [rwy('16', 1680, 0), rwy('34', 1680, 0), rwy('16G', 700, 2)] },
    { icaoCode: 'EDXH', name: 'Heli', type: 7, geometry: { coordinates: [7.9, 48.0] } },
    { icaoCode: 'EDZZ', name: 'Zu', type: 8, geometry: { coordinates: [7.9, 48.0] } },
    { icaoCode: 'EDFAR', name: 'Fern', type: 2, geometry: { coordinates: [12, 48] } }
  ];
  const list = core.nearestAirports(items, { lat: 48.0, lon: 7.9 });
  assert.deepEqual(list.map(apt => apt.icao), ['EDTF']);
  assert.deepEqual(list[0].runways, [{ designator: '16/34', meters: 1680, surface: 'Asphalt' }, { designator: '16G', meters: 700, surface: 'Gras' }]);
});

test('nearest airports: unknown runway surface is not called unpaved', () => {
  const items = [{ icaoCode: 'EDTF', name: 'Freiburg', type: 2, geometry: { coordinates: [7.83, 48.02] },
    runways: [{ designator: '16', surface: { mainComposite: 22 }, dimension: { length: { value: 1000, unit: 0 } } }] }];
  assert.equal(core.nearestAirports(items, { lat: 48.0, lon: 7.9 })[0].runways[0].surface, '');
});
