'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createPaxTrafficSpotter, clockOf, directionFactor, searchSeconds } = require('./tracker-pax-traffic-spotter-core.js');

const OWN = { lat: 50, lon: 8, altFt: 3000, hdg: 0, onGround: false, inCloud: false, visKm: 30 };
// Kontakt in Entfernung nm und relativer Peilung rel (eigener Kurs 0).
function at(nm, rel, extra = {}) {
  const rad = rel * Math.PI / 180;
  return { id: extra.id || `c${nm}-${rel}`, lat: OWN.lat + nm * Math.cos(rad) / 60,
    lon: OWN.lon + nm * Math.sin(rad) / (60 * Math.cos(OWN.lat * Math.PI / 180)), alt: 3000, gnd: false, ...extra };
}
// Sekunden bis zur Entdeckung (oder null) bei festem Zufallswert.
function secondsUntilSighting(contacts, { random = () => 0.5, seconds = 600, own = OWN, watch = false, alerting = [] } = {}) {
  const spotter = createPaxTrafficSpotter({ random });
  if (watch) spotter.watch('run', 0);
  for (let s = 0; s <= seconds; s++) {
    const hit = spotter.observe({ runId: 'run', t: s * 1000, own, contacts, alerting, ready: true });
    if (hit) return { s, hit };
  }
  return null;
}
// Mittlere Entdeckungszeit ueber viele Durchlaeufe mit fester Zufallsfolge.
function meanSeconds(contact, options = {}) {
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let sum = 0, n = 0;
  for (let i = 0; i < 300; i++) {
    const r = secondsUntilSighting([contact], { ...options, random, seconds: 1200 });
    sum += r ? r.s : 1200; n++;
  }
  return sum / n;
}

test('clock and field of view: front and right, left only limited, never behind left', () => {
  assert.equal(clockOf(0), 12); assert.equal(clockOf(90), 3); assert.equal(clockOf(-60), 10); assert.equal(clockOf(120), 4);
  assert.equal(directionFactor(0), 1);
  assert.equal(directionFactor(100), 1);
  assert.ok(directionFactor(-45) > 0 && directionFactor(-45) < 1, 'left: limited');
  assert.equal(directionFactor(-90), 0, '9 o\'clock: no');
  assert.equal(directionFactor(150), 0, '5 o\'clock: no');
  assert.equal(directionFactor(-150), 0, 'behind left: no');
});

test('closer traffic is found sooner; watching makes it faster', () => {
  assert.ok(searchSeconds(0.5) < searchSeconds(2) && searchSeconds(2) < searchSeconds(5));
  const far = meanSeconds(at(4.5, 30, { id: 'far' }));
  const near = meanSeconds(at(1.5, 30, { id: 'near' }));
  const nearWatched = meanSeconds(at(1.5, 30, { id: 'near' }), { watch: true });
  assert.ok(near < far, `near ${near} < far ${far}`);
  assert.ok(nearWatched < near * 0.6, `watched ${nearWatched} < ${near}`);
  const left = meanSeconds(at(1.5, -40, { id: 'left' }));
  assert.ok(left > near * 1.8, `left ${left} slower than right ${near}`);
});

test('nothing outside 5 NM, behind left, in cloud, on the ground or beyond visibility', () => {
  const sure = { random: () => 0, seconds: 30 };
  assert.equal(secondsUntilSighting([at(5.5, 20)], sure), null, 'beyond 5 NM');
  assert.equal(secondsUntilSighting([at(1, -120)], sure), null, 'behind left');
  assert.equal(secondsUntilSighting([at(1, 20)], { ...sure, own: { ...OWN, inCloud: true } }), null, 'in cloud');
  assert.equal(secondsUntilSighting([at(1, 20)], { ...sure, own: { ...OWN, onGround: true } }), null, 'own ground');
  assert.equal(secondsUntilSighting([at(1, 20, { gnd: true })], sure), null, 'contact on ground');
  assert.equal(secondsUntilSighting([at(3, 20)], { ...sure, own: { ...OWN, visKm: 3 } }), null, 'beyond visibility');
  assert.ok(secondsUntilSighting([at(1, 20)], { ...sure, own: { ...OWN, visKm: 3 } }), 'within visibility');
});

test('report carries clock and relation; each contact once, cooldown between reports, warned traffic skipped', () => {
  const spotter = createPaxTrafficSpotter({ random: () => 0 });
  const a = at(1, 90, { id: 'a', alt: 3800 }), b = at(1.2, 60, { id: 'b', alt: 2000 }), c = at(1, 30, { id: 'c' });
  const tick = (s, contacts, alerting = []) => spotter.observe({ runId: 'r', t: s * 1000, own: OWN, contacts, alerting, ready: true });
  tick(0, [a, b, c], ['c']);
  const first = tick(1, [a, b, c], ['c']);
  assert.equal(first.id, 'a'); assert.equal(first.clock, 3); assert.equal(first.relation, 'higher');
  for (let s = 2; s < 61; s++) assert.equal(tick(s, [a, b, c]), null, `cooldown ${s}`);
  const second = tick(61, [a, b, c]);
  assert.equal(second.id, 'b'); assert.equal(second.clock, 2); assert.equal(second.relation, 'lower');
  for (let s = 62; s < 200; s++) assert.equal(tick(s, [a, b, c]), null, 'c was warned, a and b already reported');
});

test('not ready (pax busy or silent) means no roll and no report; a new run starts fresh', () => {
  const spotter = createPaxTrafficSpotter({ random: () => 0 });
  const a = at(1, 10, { id: 'a' });
  spotter.observe({ runId: 'r', t: 0, own: OWN, contacts: [a], ready: false });
  assert.equal(spotter.observe({ runId: 'r', t: 1000, own: OWN, contacts: [a], ready: false }), null);
  assert.equal(spotter.observe({ runId: 'r', t: 2000, own: OWN, contacts: [a], ready: true }).id, 'a');
  spotter.observe({ runId: 'r2', t: 3000, own: OWN, contacts: [a], ready: true });
  assert.equal(spotter.observe({ runId: 'r2', t: 4000, own: OWN, contacts: [a], ready: true }).id, 'a', 'new run');
  spotter.watch('r2', 4000);
  assert.equal(spotter.watching('r2', 5000), true);
  assert.equal(spotter.watching('r2', 4000 + 11 * 60 * 1000), false);
});

test('glance on request: near traffic usually seen, far traffic often missed, reported traffic always known', () => {
  let seed = 11;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const rate = (contact) => {
    let hits = 0;
    for (let i = 0; i < 400; i++) {
      const spotter = createPaxTrafficSpotter({ random });
      if (spotter.glance({ runId: 'r', own: OWN, contacts: [contact] }).seen.length) hits++;
    }
    return hits / 400;
  };
  const near = rate(at(0.8, 20, { id: 'n' })), far = rate(at(4.5, 20, { id: 'f' })), leftNear = rate(at(0.8, -40, { id: 'l' }));
  assert.ok(near > 0.75, `near ${near}`);
  assert.ok(far > 0.05 && far < 0.4, `far ${far}`);
  assert.ok(leftNear < near, `left ${leftNear} < ${near}`);

  const spotter = createPaxTrafficSpotter({ random: () => 0.999999 });
  const a = at(1, 60, { id: 'a', alt: 3800 });
  assert.deepEqual(spotter.glance({ runId: 'r', own: OWN, contacts: [a] }).seen, [], 'unlucky: missed');
  const g = createPaxTrafficSpotter({ random: () => 0.999999 });
  g.observe({ runId: 'r', t: 0, own: OWN, contacts: [a], alerting: ['a'], ready: true });
  assert.deepEqual(g.glance({ runId: 'r', own: OWN, contacts: [a] }).seen, [{ clock: 2, relation: 'higher', distNm: 1 }], 'warned traffic is known');
  assert.equal(g.glance({ runId: 'r', own: { ...OWN, inCloud: true }, contacts: [a] }).status, 'cloud');
  assert.equal(g.glance({ runId: 'r', own: { ...OWN, onGround: true }, contacts: [a] }).status, 'ground');
  assert.deepEqual(g.glance({ runId: 'r', own: OWN, contacts: [at(1, -120, { id: 'b' })] }).seen, [], 'behind left: never');
});

test('a glance changes nothing for later reports', () => {
  const spotter = createPaxTrafficSpotter({ random: () => 0 });
  const a = at(1, 30, { id: 'a' });
  assert.equal(spotter.glance({ runId: 'r', own: OWN, contacts: [a] }).seen.length, 1);
  spotter.observe({ runId: 'r', t: 0, own: OWN, contacts: [a], ready: true });
  assert.equal(spotter.observe({ runId: 'r', t: 1000, own: OWN, contacts: [a], ready: true }).id, 'a');
});
