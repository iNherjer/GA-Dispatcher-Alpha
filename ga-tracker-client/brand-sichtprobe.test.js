'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { createProbe } = require('./brand-sichtprobe.js');

test('fire probe builds stages, records sightings, walks through the level change and cleans up', async () => {
  const objekte = new Map(), zeilen = []; let n = 0, eigen = { lat: 48, lon: 8, altFt: 1005, aglFt: 5, hdg: 0 };
  const sim = { lies: async id => id ? objekte.has(id) ? { ...objekte.get(id), aglFt: 0, boden: true } : { fehler: 'UNRECOGNIZED_ID' } : eigen,
    setze: async (titel, ort) => { if (titel.startsWith('tw-pod-')) return { fehler: 'CREATE_OBJECT_FAILED' }; objekte.set(++n, { titel, ...ort, altFt: 1400 }); return { id: n }; }, entferne: id => objekte.delete(id) };
  const probe = createProbe(sim, { sage: z => zeilen.push(z), pause: async () => {}, wind: async () => ({ aus: 200, kt: 9 }) });
  await probe.modelle(); assert.equal(objekte.size, 0);
  await probe.aufbau();
  assert.equal(objekte.size, 1 + 2 + 3 + 6 + 8, 'far ground height comes from the box, which is gone again');
  assert.equal(zeilen.filter(z => z.startsWith('STEHT')).length, 5);
  eigen = { ...eigen, lat: 48 + 3 / 60 };
  await probe.taste('2');
  assert.match(zeilen.join('\n'), /GESEHEN Stufe 2 aus 5\.0 NM/); assert.match(zeilen.join('\n'), /Rauch müsste nach 20 Grad ziehen/);
  for (const soll of [3, 6, 8, 6, 3, 0]) { await probe.taste('w'); assert.equal(objekte.size - 20, soll); }
  objekte.delete([...objekte.keys()].at(-1)); await probe.taste('p'); assert.equal(objekte.size, 20);
  assert.ok(!zeilen.some(z => z.startsWith('FEHLT')));
  assert.equal(await probe.taste('e'), 'ende'); assert.equal(objekte.size, 0);
});
