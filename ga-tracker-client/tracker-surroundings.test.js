'use strict';
// Umgebungsspeicher (v688): Kachel-Decoder, Zuordnung auf OSM-artige Merkmale, Warten auf laufende Abrufe.
const test = require('node:test');
const assert = require('node:assert/strict');
const { decodeTile, tileFor } = require('./tracker-vector-tile.js');
const { createSurroundings, toElement, NEAR_ZOOM } = require('./tracker-surroundings.js');
const landscapeCore = require('../mission-pax-landscape-core.js');

// Mini-Encoder fuer Testkacheln (Protobuf von Hand).
const varint = value => { const out = []; while (value > 127) { out.push((value & 127) | 128); value = Math.floor(value / 128); } out.push(value); return out; };
const key = (field, wire) => varint(field * 8 + wire);
const bytesField = (field, bytes) => [...key(field, 2), ...varint(bytes.length), ...bytes];
const str = text => [...Buffer.from(text, 'utf8')];
const zig = n => (n << 1) ^ (n >> 31);
function encodeTile(layerName, features, extent = 4096) {
  const keys = [], values = [];
  const index = (list, item) => { let i = list.indexOf(item); if (i < 0) { list.push(item); i = list.length - 1; } return i; };
  const encodedFeatures = features.map(({ type, props, points }) => {
    const tags = [];
    for (const [k, v] of Object.entries(props)) tags.push(index(keys, k), index(values, v));
    const geometry = [];
    let x = 0, y = 0;
    points.forEach(([px, py], i) => {
      if (i === 0) geometry.push(1 + (1 << 3));
      if (i === 1) geometry.push(2 + ((points.length - 1) << 3));
      geometry.push(zig(px - x), zig(py - y)); x = px; y = py;
    });
    const packed = list => list.flatMap(varint);
    return [...bytesField(2, packed(tags)), ...key(3, 0), ...varint(type), ...bytesField(4, packed(geometry))];
  });
  const layer = [...bytesField(1, str(layerName)), ...encodedFeatures.flatMap(f => bytesField(2, f)),
    ...keys.flatMap(k => bytesField(3, str(k))), ...values.flatMap(v => bytesField(4, bytesField(1, str(v)))),
    ...key(5, 0), ...varint(extent), ...key(15, 0), ...varint(2)];
  return Uint8Array.from(bytesField(3, layer));
}

test('vector tile decoder reads points and lines with properties and degree coordinates', () => {
  const tile = tileFor(48.0, 7.85, 14);
  const buffer = encodeTile('poi', [
    { type: 1, props: { class: 'place_of_worship', subclass: 'place_of_worship', name: 'Muenster' }, points: [[2048, 2048]] },
    { type: 2, props: { class: 'river' }, points: [[0, 0], [4096, 4096]] }
  ]);
  const features = decodeTile(buffer, 14, tile.x, tile.y);
  assert.equal(features.length, 2);
  assert.equal(features[0].type, 'point');
  assert.equal(features[0].props.name, 'Muenster');
  assert.ok(Math.abs(features[0].parts[0][0].lat - 48.0) < 0.02 && Math.abs(features[0].parts[0][0].lon - 7.85) < 0.03);
  assert.equal(features[1].type, 'line');
  assert.equal(features[1].parts[0].length, 2);
  assert.deepEqual(decodeTile(buffer, 14, tile.x, tile.y, ['water_name']), [], 'unwanted layers are skipped');
});

test('tile features map to OSM-like tags the landscape evaluation understands', () => {
  const at = [{ lat: 48, lon: 8 }];
  assert.equal(toElement({ layer: 'poi', type: 'point', props: { class: 'place_of_worship', name: 'St. Martin' }, parts: [at] }).tags.amenity, 'place_of_worship');
  assert.equal(toElement({ layer: 'place', type: 'point', props: { class: 'village', name: 'Merzhausen' }, parts: [at] }).tags.place, 'village');
  assert.equal(toElement({ layer: 'mountain_peak', type: 'point', props: { class: 'peak', name: 'Schauinsland' }, parts: [at] }).tags.natural, 'peak');
  assert.equal(toElement({ layer: 'poi', type: 'point', props: { class: 'shop' }, parts: [at] }), null, 'nothing without a name');
});

test('lookup waits for tiles still loading, answers from memory afterwards and gives up after waitMs', async () => {
  const position = { lat: 48.0, lon: 7.85, hdg: 0 };
  const near = tileFor(48.0, 7.85, NEAR_ZOOM);
  const churchTile = encodeTile('poi', [{ type: 1, props: { class: 'place_of_worship', name: 'Muenster' }, points: [[2048, 1024]] }]);
  let release, tileCalls = 0, hold = true;
  const gate = new Promise(resolve => { release = resolve; });
  const fetchRemote = async url => {
    if (url === 'https://tiles.openfreemap.org/planet') return { ok: true, json: async () => ({ tiles: ['https://tiles.openfreemap.org/planet/test/{z}/{x}/{y}.pbf'] }) };
    tileCalls++;
    if (hold) await gate;
    const match = url.match(/\/(\d+)\/(\d+)\/(\d+)\.pbf$/);
    const bytes = Number(match[1]) === NEAR_ZOOM && Number(match[2]) === near.x && Number(match[3]) === near.y ? churchTile : new Uint8Array(0);
    return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) };
  };
  const logs = [];
  const store = createSurroundings({ fetchRemote, log: line => logs.push(line), nearRadiusM: 600, farRadiusM: 2000 });
  const request = landscapeCore.requestFor('Was ist das fuer eine Kirche?');
  const pending = store.lookup(position, request);
  setTimeout(release, 30);
  const found = await pending;
  assert.equal(found.status, 'ok');
  assert.ok(found.features.some(feature => /Muenster/.test(feature.name)), JSON.stringify(found.features));
  const calls = tileCalls;
  hold = false;
  const again = await store.lookup(position, request);
  assert.equal(tileCalls, calls, 'answered from memory');
  assert.ok(again.features.length);
  await store.update(position, true);
  assert.ok(store.publicState().objects >= 1);
  // Kalt und haengend: nach waitMs ohne Treffer zurueck, statt zu blockieren.
  const slow = createSurroundings({ fetchRemote: async url => url.endsWith('/planet') ? fetchRemote(url) : new Promise(() => {}), nearRadiusM: 600, farRadiusM: 2000 });
  const startedAt = Date.now();
  const timedOut = await slow.lookup(position, request, { waitMs: 50 });
  assert.equal(timedOut.status, 'timeout');
  assert.ok(Date.now() - startedAt < 1000);
});

test('silent read of loaded tiles never requests another tile or a remote lookup', async()=>{
  const position={lat:48,lon:8};
  const tile=tileFor(48,8,NEAR_ZOOM);
  const bytes=encodeTile('poi',[{type:1,props:{class:'castle',name:'Testburg'},points:[[2048,2048]]}]);
  let calls=0;
  const store=createSurroundings({nearRadiusM:600,farRadiusM:2000,fetchRemote:async url=>{
    calls++;
    if (url.endsWith('/planet')) return {ok:true,json:async()=>({tiles:['https://tiles.openfreemap.org/planet/test/{z}/{x}/{y}.pbf']})};
    if (!url.endsWith('/14/'+tile.x+'/'+tile.y+'.pbf')) return {status:204};
    return {ok:true,arrayBuffer:async()=>bytes.buffer};
  }});
  assert.deepEqual(store.readyElements(position),{partial:true,elements:[]});
  assert.equal(calls,0);
  await store.update(position);
  const before=calls;
  const view=store.readyElements(position);
  assert.equal(view.partial,false);
  assert.equal(view.elements[0].tags.historic,'castle');
  assert.equal(store.readyElements({lat:49,lon:8}).partial,true);
  assert.equal(calls,before);
});

test('Kartenfilter: Ausfahrten keine Straße, Religion und Gipfelhöhe mitgeben (17.12.2026)', () => {
  const point = { type: 'point', parts: [[{ lat: 48, lon: 8 }]] };
  assert.equal(toElement({ ...point, layer: 'transportation_name', props: { class: 'motorway', subclass: 'junction', ref: '439' } }), null);
  assert.equal(toElement({ ...point, layer: 'poi', props: { class: 'place_of_worship', subclass: 'muslim', name: 'Merkez' } }).tags.religion, 'muslim');
  assert.equal(toElement({ ...point, layer: 'mountain_peak', props: { class: 'peak', name: 'Matterhorn', ele: 4478 } }).tags.ele, '4478');
});

test('country borders from the boundary layer: admin level 2 only, no sea borders, ISO-3 codes; distance to the line', () => {
  const { borderOf, distanceToLineM } = require('./tracker-surroundings');
  const line = [{ lat: 48.0, lon: 7.6 }, { lat: 48.2, lon: 7.6 }];
  assert.deepEqual(borderOf({ layer: 'boundary', type: 'line', props: { admin_level: 2, maritime: 0, adm0_l: 'FRA' }, parts: [line] }),
    { codes: ['FRA'], parts: [line] });
  assert.equal(borderOf({ layer: 'boundary', type: 'line', props: { admin_level: 8, maritime: 0 }, parts: [line] }), null);
  assert.equal(borderOf({ layer: 'boundary', type: 'line', props: { admin_level: 2, maritime: 1, adm0_l: 'FRA' }, parts: [line] }), null);
  const d = distanceToLineM(48.1, 7.62, line);
  assert.ok(d > 1400 && d < 1550, String(d));
  assert.ok(distanceToLineM(48.3, 7.6, line) > 11000, 'beyond the end the end point counts');
});

test('a border matches the asked country when the tiles name it or name no country at all (DEU/AUT without code)', () => {
  const { borderMatches } = require('./tracker-surroundings');
  assert.equal(borderMatches(['FRA'], 'FRA'), true);
  assert.equal(borderMatches(['FRA'], 'CHE'), false);
  assert.equal(borderMatches([], 'AUT'), true);
  assert.equal(borderMatches(['CHE'], ''), true);
});

// ---- Flächen für den Landschaftswechsel (Umbauplan §23.14) ----------------------------------
const ring = (...points) => [...points, points[0]];
const box = (left, top, right, bottom) => ring([left, top], [right, top], [right, bottom], [left, bottom]);
const polygon = (cls, points) => ({ type: 3, props: { class: cls }, points });
const joined = (...parts) => Uint8Array.from(parts.flatMap(part => [...part]));
const FULL = box(0, 0, 4096, 4096);
const cellAt = (grid, col, row) => grid[row * 32 + col];

test('area raster: later classes win, unknown classes and holes stay free', () => {
  const { readTileAreas } = require('./tracker-surroundings');
  const tile = { z: 12, ...(({ x, y }) => ({ x, y }))(tileFor(48, 8, 12)) };
  const { grid, borders } = readTileAreas(joined(
    encodeTile('water', [polygon('lake', box(3072, 3072, 4096, 4096))]),
    encodeTile('landuse', [polygon('residential', box(0, 0, 2048, 1024)), polygon('suburb', FULL)]),
    encodeTile('landcover', [polygon('wetland', FULL), polygon('grass', box(0, 0, 1024, 2048)), polygon('wood', box(0, 0, 4096, 2048))])), tile);
  assert.equal(cellAt(grid, 2, 2), 4, 'a park in town counts as town');
  assert.equal(cellAt(grid, 2, 12), 2, 'grass over wood');
  assert.equal(cellAt(grid, 20, 12), 1);
  assert.equal(cellAt(grid, 28, 28), 5);
  assert.equal(cellAt(grid, 2, 28), 0, 'suburb and wetland are no class');
  assert.equal(grid.filter(code => code === 5).length, 64, 'exactly the quarter by quarter');
  assert.deepEqual(borders, []);
  // Aussen- und Innenring in einem Merkmal: über eine Brücke ohne Fläche verbunden.
  const hole = [[0, 0], [4096, 0], [4096, 4096], [0, 4096], [0, 0], [1024, 1024], [1024, 3072], [3072, 3072], [3072, 1024], [1024, 1024], [0, 0]];
  const holed = readTileAreas(encodeTile('landcover', [polygon('wood', hole)]), tile).grid;
  assert.equal(cellAt(holed, 16, 16), 0);
  assert.equal(cellAt(holed, 2, 16), 1);
});

test('areasAround: shares and border sides from loaded far tiles only; without the switch nothing changes', async () => {
  const position = { lat: 48, lon: 8 };
  const far = joined(encodeTile('landcover', [polygon('wood', FULL)]),
    encodeTile('boundary', [{ type: 2, props: { admin_level: '2', maritime: '0', adm0_l: 'FRA', adm0_r: 'de' }, points: [[2048, 4096], [2048, 0]] }]));
  const open = areas => {
    const calls = [];
    let status = 200;
    const store = createSurroundings({ areas, nearRadiusM: 600, farRadiusM: 5000, fetchRemote: async url => {
      if (url.endsWith('/planet')) return { ok: true, json: async () => ({ tiles: ['https://tiles.openfreemap.org/planet/test/{z}/{x}/{y}.pbf'] }) };
      calls.push(url);
      return url.includes('/12/') && status === 200 ? { ok: true, status, arrayBuffer: async () => far.buffer } : { status: url.includes('/12/') ? status : 204 };
    } });
    return { store, calls, set: value => { status = value; } };
  };
  const { store, calls } = open(true);
  assert.equal(store.areasAround(position), null, 'not loaded: unknown');
  assert.equal(calls.length, 0);
  await store.loadAreas(position);
  assert.ok(calls.length && calls.every(url => url.includes('/12/')), 'only far tiles');
  const before = calls.length, around = store.areasAround(position);
  assert.ok(around.shares.wood > 0.999 && around.shares.city === 0, JSON.stringify(around.shares));
  assert.deepEqual([around.borders[0].left, around.borders[0].right], ['FRA', ''], 'only proper codes');
  assert.equal(calls.length, before);
  assert.equal(store.areasAround({ lat: 49, lon: 8 }), null);
  assert.equal(store.areasAround({}), null);

  const blank = open(true); blank.set(204);
  await blank.store.loadAreas(position);
  const empty = blank.store.areasAround(position);
  assert.deepEqual([empty.shares, empty.borders], [{ wood: 0, open: 0, rock: 0, city: 0, water: 0 }, []], 'an empty tile is known');
  assert.equal(empty.nameFor('city'), '');
  const failed = open(true); failed.set(500);
  await failed.store.loadAreas(position);
  assert.equal(failed.store.areasAround(position), null, 'a failed tile is unknown');

  const plain = open(false), full = open(true);
  await Promise.all([plain.store.update(position), full.store.update(position)]);
  assert.equal(plain.store.areasAround(position), null);
  assert.equal(await plain.store.loadAreas(position), false);
  assert.deepEqual(plain.store.readyElements(position), full.store.readyElements(position));
  assert.deepEqual(await plain.store.borderNear(position), await full.store.borderNear(position));
});

test('nameFor: a city or lake only when the map leaves no doubt', async () => {
  const position = { lat: 48, lon: 8 }, tile = tileFor(position.lat, position.lon, 12);
  const n = 2 ** 12, px = (lat, lon) => [Math.round(((lon + 180) / 360 * n - tile.x) * 4096),
    Math.round(((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n - tile.y) * 4096)];
  const place = (cls, name, north) => ({ type: 1, props: { class: cls, name }, points: [px(48 + north / 111320, 8)] });
  const ask = async (kind, places, lakes = [], water = false) => {
    const body = joined(encodeTile('place', places), encodeTile('water_name', lakes), ...(water ? [encodeTile('water', [polygon('lake', FULL)])] : []));
    const store = createSurroundings({ areas: true, fetchRemote: async url => {
      if (url.endsWith('/planet')) return { ok: true, json: async () => ({ tiles: ['https://tiles.openfreemap.org/planet/test/{z}/{x}/{y}.pbf'] }) };
      const main = url.includes(`/12/${tile.x}/${tile.y}.pbf`);
      if (!main && !water) return { ok: false, status: 404 };
      const bytes = main ? body : encodeTile('water', [polygon('lake', FULL)]);
      return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer };
    } });
    await store.loadAreas(position);
    return store.areasAround(position).nameFor(kind);
  };
  assert.equal(await ask('city', [place('city', 'Großstadt', 2000), place('town', 'Vorort', 100)]), 'Großstadt');
  assert.equal(await ask('city', [place('city', 'A', 2000), place('city', 'B', -2000), place('town', 'Vorort', 100)]), '', 'two cities: no name');
  assert.equal(await ask('city', [place('town', 'Städtchen', 1000)]), 'Städtchen');
  assert.equal(await ask('city', [place('town', 'Städtchen', 4000), place('village', 'Dorf', 100)]), '', 'too far, and a village is no city');
  assert.equal(await ask('water', [], [place('lake', 'Großer See', 1000)], true), 'Großer See');
  assert.equal(await ask('water', [], [place('lake', 'Weiher', 1000)]), '', 'a pond with land around does not name the water');
  assert.equal(await ask('water', [], [place('lake', 'Nordsee-Teil', 1000), place('lake', 'Südteil', -1000)], true), '');
});
