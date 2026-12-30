'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { sichtprobe, modelle, ladeAssets } = require('./sar-sichtprobe.js');

test('Sichtprobe lists missing models and places each group ahead of the aircraft with the first available one', async () => {
  const fehlt = new Set(['mmh_HikerRescue', 'mmh_SkierRescue', 'mmh_ArcticRescue']), objekte = new Map(), zeilen = []; let n = 0;
  const sim = { lies: async id => id ? { ...objekte.get(id), aglFt: 0, boden: true } : { lat: 48, lon: 8, altFt: 1005, aglFt: 5, hdg: 0 },
    setze: async (titel, ort) => { if (fehlt.has(titel) || titel.startsWith('tw-pod-')) return { fehler: 'CREATE_OBJECT_FAILED' }; objekte.set(++n, { titel, ...ort }); return { id: n }; }, entferne: id => objekte.delete(id) };
  const { stehen } = await sichtprobe(sim, { ziele: ['fahrzeug', 'person'], sage: z => zeilen.push(z) });
  assert.equal(stehen.length, 6);assert.equal(objekte.size, 6);
  const person = [...objekte.values()].find(o => o.titel.startsWith('Tarmac_') && Math.abs((o.lat - 48) * 111320 - 2.5 * 1852) < 1);
  assert.ok(person, 'the person group falls back to a base-sim model');
  assert.match(zeilen.join('\n'), /nein missing_person\s+mmh_HikerRescue/);
  assert.match(zeilen.join('\n'), /nein missing_person\s+tw-pod-patient-m-01/);
});

test('every SAR target except the wreck has a confirmed base-sim model', () => {
  const liste = f => modelle(ladeAssets(), f);
  assert.ok(liste('road_vehicles').includes('Microsoft_Car_EUR_01'));
  assert.ok(liste('missing_person').some(t => t.startsWith('Tarmac_')));
  assert.ok(liste('watercraft').includes('LifeRaft'));
});
