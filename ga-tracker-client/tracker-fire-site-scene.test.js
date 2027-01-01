'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { createFireSiteScene, MAX_VFX, TITLES } = require('./tracker-fire-site-scene.js');

const SMOKE = TITLES.smoke[0], FIRE = TITLES.fire[0];
// Kleiner Sim. titles: Verhalten je Modell ('exception', 'silent', Funktion(plan) → abweichende Werte); hook läuft vor jedem Aufbau.
function rig({ titles = {}, hook = null } = {}) {
  const objects = new Map(), logs = [], events = [], state = { id: 100, peak: 0, readable: true, late: [], removeFails: false, clock: 0, titles, hook };
  const vfx = () => [...objects.values()].filter(o => ['smoke', 'fire'].includes(o.role)).length;
  const scene = createFireSiteScene({ sleep: async () => {}, log: line => logs.push(line), now: () => state.clock,
    spawn: async (plan, title, onLate) => {
      await state.hook?.(plan, title);
      const behaviour = state.titles[title];
      if (behaviour === 'exception') throw new Error('CREATE_OBJECT_FAILED');
      if (behaviour === 'silent') { state.late.push({ plan, onLate }); throw Object.assign(new Error('keine Antwort'), { code: 'sim_no_response' }); }
      const objectId = ++state.id;
      objects.set(objectId, { site: plan.label.split(' ')[0], role: plan.role, title, lat: plan.lat, lon: plan.lon, altFt: plan.altFt + 2, aglFt: 2, onGround: true, ...(typeof behaviour === 'function' ? behaviour(plan) : {}) });
      events.push(`+${plan.role}`); state.peak = Math.max(state.peak, vfx());
      return { objectId };
    },
    read: async id => { if (!state.readable) throw new Error('timeout'); if (!id) return { lat: 48, lon: 8, altFt: 3000 }; if (!objects.has(id)) throw new Error('UNRECOGNIZED_ID'); return objects.get(id); },
    remove: object => { if (state.removeFails) return false; events.push(`-${object.role}`); objects.delete(object.objectId); return true; } });
  let n = 0;
  const set = (siteId, level, extra = {}) => scene.request({ requestId: `r${++n}`, siteId, kind: 'fire', lat: 48.3 + Number(siteId.replace(/\D/g, '')) * 0.005, lon: 8.5, altFt: 2000, level, ...extra }, { missionId: 'm1' });
  const count = (siteId, role) => [...objects.values()].filter(o => o.site === siteId && (!role || o.role === role)).length;
  return { scene, set, count, objects, logs, events, state, vfx };
}
const brief = a => [a.status, a.level, a.reason];

test('build reports the standing level after reading every object back', async () => {
  const f = rig(), answer = await f.set('s1', 1);
  assert.deepEqual(answer, { requestId: 'r1', siteId: 's1', level: 1, status: 'built', reason: 'ok' });
  assert.equal(f.count('s1', 'smoke'), 3);
  assert.equal(f.logs.filter(line => /^FIRE_SITE_CHECK .*result=ok/.test(line)).length, 3);
});

test('levels add first and remove afterwards; other sites stay untouched', async () => {
  const f = rig();
  await f.set('s1', 1); await f.set('s2', 2);
  const other = [...f.objects].filter(([, o]) => o.site === 's2').map(([id]) => id);
  f.events.length = 0;
  assert.deepEqual(brief(await f.set('s1', 3)), ['built', 3, 'ok']);
  assert.deepEqual([f.count('s1', 'smoke'), f.count('s1', 'fire')], [6, 2]);
  assert.ok(!f.events.some(e => e.startsWith('-')), 'growing removes nothing');
  assert.deepEqual(brief(await f.set('s1', 1)), ['built', 1, 'ok']);
  assert.equal(f.count('s1'), 3);
  assert.deepEqual(brief(await f.set('s1', 0)), ['built', 0, 'ok']);
  assert.equal(f.count('s1'), 0);
  assert.deepEqual([...f.objects.keys()], other);
});

test('spreading adds one small site; ember without smoke stands as level 0', async () => {
  const f = rig();
  await f.set('s1', 2);
  assert.deepEqual(brief(await f.set('spread-2', 1)), ['built', 1, 'ok']);
  assert.deepEqual([f.count('s1'), f.count('spread-2')], [6, 3]);
  assert.deepEqual(brief(await f.set('e3', 0, { kind: 'ember' })), ['built', 0, 'ok']);
});

test('same request changes nothing, also while it is still running', async () => {
  const f = rig(), request = { requestId: 'x', siteId: 's1', kind: 'fire', lat: 48.3, lon: 8.5, altFt: 2000, level: 1 };
  const [a, b] = await Promise.all([f.scene.request(request), f.scene.request({ ...request })]);
  assert.deepEqual(a, b); assert.equal(f.objects.size, 3);
  const before = f.events.length;
  assert.deepEqual(await f.scene.request(request), a); assert.equal(f.events.length, before);
  assert.deepEqual(brief(await f.scene.request({ ...request, level: 2 })), ['failed', 1, 'request_conflict']);
});

test('a new request for the same level re-checks and replaces only what is gone', async () => {
  const f = rig(); await f.set('s1', 1);
  const ids = [...f.objects.keys()]; f.objects.delete(ids[1]);
  assert.deepEqual(brief(await f.set('s1', 1)), ['built', 1, 'ok']);
  assert.equal(f.objects.size, 3); assert.ok(f.objects.has(ids[0]) && f.objects.has(ids[2]));
});

test('failure and partial build are cleaned up; the previous level stays', async () => {
  const f = rig(); await f.set('s1', 1);
  f.state.titles = Object.fromEntries(TITLES.fire.map(t => [t, 'exception']));
  const ids = [...f.objects.keys()];
  assert.deepEqual(brief(await f.set('s1', 3)), ['failed', 1, 'no_model']);
  assert.deepEqual([...f.objects.keys()], ids, 'the three new smokes are gone again');
  let n = 0; f.state.titles = {}; f.state.hook = () => { if (++n === 3) throw Object.assign(new Error('still'), { code: 'sim_no_response' }); };
  assert.deepEqual(brief(await f.set('s2', 2)), ['failed', 0, 'sim_silent']);
  assert.equal(f.count('s2'), 0);
  f.state.hook = null;
  assert.deepEqual(brief(await f.set('s1', 3)), ['built', 3, 'ok'], 'a second attempt with a new id works');
});

test('wrong height, position or ground contact never counts as built', async () => {
  for (const [reason, wrong] of [['height', p => ({ altFt: p.altFt + 900 })], ['position', p => ({ lat: p.lat + 0.01 })], ['ground_contact', p => ({ altFt: p.altFt + 80, aglFt: 80, onGround: false })]]) {
    const f = rig({ titles: Object.fromEntries(TITLES.smoke.map(t => [t, wrong])) });
    assert.deepEqual(brief(await f.set('s1', 1)), ['failed', 0, reason]); assert.equal(f.objects.size, 0);
  }
});

test('missing or badly standing models fall back to the next one', async () => {
  const f = rig({ titles: { [SMOKE]: 'exception', [TITLES.smoke[1]]: p => ({ altFt: p.altFt + 900 }), [FIRE]: 'exception' } });
  assert.deepEqual(brief(await f.set('s1', 3)), ['built', 3, 'ok']);
  assert.deepEqual([...new Set([...f.objects.values()].map(o => o.title))].sort(), [TITLES.smoke[2], TITLES.fire[1]].sort());
});

test('disturbed reading confirms nothing and touches nothing that stands', async () => {
  const f = rig(); await f.set('s1', 1);
  const ids = [...f.objects.keys()]; f.state.readable = false;
  assert.deepEqual(brief(await f.set('s1', 2)), ['failed', 1, 'not_checkable']);
  assert.deepEqual(brief(await f.set('s2', 1)), ['failed', 0, 'not_checkable']);
  assert.deepEqual([...f.objects.keys()], ids);
});

test('limit of 31 holds during every change and after refusals', async () => {
  const f = rig();
  for (const s of ['s1', 's2', 's3']) assert.equal((await f.set(s, 3)).status, 'built');
  assert.equal(f.vfx(), 24);
  assert.equal((await f.set('p4', 1)).status, 'built'); assert.equal((await f.set('p4', 2)).status, 'built');
  assert.deepEqual(brief(await f.set('p4', 3)), ['failed', 2, 'limit']);
  assert.equal((await f.set('v9', 1, { kind: 'vehicle' })).status, 'built', 'the vehicle does not count');
  assert.equal((await f.set('h5', 1, { kind: 'harmless' })).status, 'built');
  assert.deepEqual(brief(await f.set('p6', 1)), ['failed', 0, 'limit']);
  assert.equal((await f.set('s1', 1)).status, 'built'); assert.equal((await f.set('p6', 1)).status, 'built');
  assert.ok(f.state.peak <= MAX_VFX && f.scene.vfxCount() === f.vfx());
});

test('an unanswered request counts until it is settled and its late object is removed', async () => {
  const f = rig({ titles: { [SMOKE]: 'silent' } });
  assert.deepEqual(brief(await f.set('s1', 1)), ['failed', 0, 'sim_silent']);
  assert.equal(f.state.late.length, 1, 'no second try while the sim is silent'); assert.equal(f.scene.vfxCount(), 1);
  f.objects.set(999, { role: 'smoke' }); f.state.late[0].onLate({ objectId: 999, role: 'smoke' });
  assert.equal(f.objects.size, 0); assert.equal(f.scene.vfxCount(), 0);
  await f.set('s1', 1); assert.equal(f.scene.vfxCount(), 1); f.state.clock = 130000; assert.equal(f.scene.vfxCount(), 0);
});

test('harmless: one small smoke with companion, never more; vehicle stands with fallback', async () => {
  const f = rig();
  assert.equal((await f.set('h1', 1, { kind: 'harmless', companion: 'person' })).status, 'built');
  assert.deepEqual([f.count('h1', 'smoke'), f.count('h1', 'person'), f.count('h1')], [1, 1, 2]);
  assert.equal((await f.set('h2', 1, { kind: 'harmless', companion: 'vehicle' })).status, 'built'); assert.equal(f.count('h2', 'vehicle'), 1);
  assert.deepEqual(brief(await f.set('h1', 2, { kind: 'harmless', companion: 'person' })), ['failed', 1, 'invalid_request']);
  f.state.titles = Object.fromEntries(TITLES.person.map(t => [t, 'exception']));
  assert.deepEqual(brief(await f.set('h3', 1, { kind: 'harmless', companion: 'person' })), ['failed', 0, 'no_model']); assert.equal(f.count('h3'), 0);
  assert.deepEqual(brief(await f.set('v1', 1, { kind: 'vehicle' })), ['built', 1, 'ok']);
  assert.deepEqual(brief(await f.set('v1', 0, { kind: 'vehicle' })), ['built', 0, 'ok']);
  f.state.titles = Object.fromEntries(TITLES.fireVehicle.slice(0, 2).map(t => [t, 'exception']));
  assert.deepEqual(brief(await f.set('v1', 1, { kind: 'vehicle' })), ['built', 1, 'fallback_model']);
});

test('restart rebuilds exactly the given directory and reports each site', async () => {
  const f = rig(), at = (siteId, level, extra = {}) => ({ siteId, kind: 'fire', lat: 48.3, lon: 8.5 + Number(siteId.slice(1)) * 0.01, altFt: 2000, level, ...extra });
  const directory = [at('s1', 2), at('s2', 0, { kind: 'ember' }), at('v3', 1, { kind: 'vehicle' }), { siteId: 'bad' }];
  const fresh = await f.scene.restore(directory, { missionId: 'm1' });
  assert.deepEqual(fresh.map(a => [a.siteId, a.status, a.level]), [['s1', 'built', 2], ['s2', 'built', 0], ['v3', 'built', 1], ['bad', 'failed', 0]]);
  assert.equal(f.objects.size, 7);
  const ids = [...f.objects.keys()];
  await f.scene.restore(directory, { missionId: 'm1' });
  assert.deepEqual([...f.objects.keys()], ids, 'standing objects are only checked');
  await f.scene.request({ requestId: 'n', ...at('s9', 1) }, { missionId: 'm1' });
  assert.deepEqual((await f.scene.restore([at('s1', 1)], { missionId: 'm1' })).map(brief), [['built', 1, 'ok']]);
  assert.equal(f.objects.size, 3, 'sites outside the directory are removed');
  f.state.titles = Object.fromEntries(TITLES.smoke.map(t => [t, 'exception']));
  assert.deepEqual((await f.scene.restore([at('s1', 2), at('s5', 1)], { missionId: 'm1' })).map(brief), [['failed', 1, 'no_model'], ['failed', 0, 'no_model']]);
});

test('clearing removes everything at once, also in the middle of a build', async () => {
  const f = rig(); await f.set('s1', 3);
  let release; const gate = new Promise(resolve => { release = resolve; }); let n = 0;
  f.state.hook = () => ++n === 3 ? gate : null;
  const running = f.set('s2', 2), waiting = f.set('s3', 1);
  while (n < 3) await new Promise(setImmediate);
  assert.equal(f.scene.clear('end', 'other-mission'), 0);
  assert.equal(f.scene.clear('end', 'm1'), 10);
  assert.equal(f.objects.size, 0);
  release();
  assert.deepEqual(brief(await running), ['failed', 0, 'cancelled']); assert.deepEqual(brief(await waiting), ['failed', 0, 'cancelled']);
  assert.equal(f.objects.size, 0); assert.deepEqual(f.scene.snapshot(), []); assert.equal(f.scene.vfxCount(), 0);
});

test('a new mission never inherits old sites; a moved site is refused', async () => {
  const f = rig(); await f.set('s1', 1);
  assert.deepEqual(brief(await f.set('s1', 2, { lat: 48.9 })), ['failed', 1, 'site_conflict']);
  await f.scene.request({ requestId: 'a', siteId: 's7', kind: 'fire', lat: 48, lon: 8, altFt: 100, level: 1 }, { missionId: 'm2' });
  assert.deepEqual(f.scene.snapshot().map(s => s.siteId), ['s7']);
});

test('invalid requests are refused without touching the sim', async () => {
  const f = rig();
  for (const extra of [{ level: 4 }, { level: 1.5 }, { altFt: null }, { kind: 'x' }, { kind: 'toString' }, { requestId: '' }, { kind: 'vehicle', level: 2 }])
    assert.deepEqual(brief(await f.set('s1', 1, extra)), ['failed', 0, 'invalid_request']);
  assert.equal(f.objects.size, 0);
});

test('a removal that cannot be sent is reported and repeated', async () => {
  const f = rig(); await f.set('s1', 2); f.state.removeFails = true;
  assert.deepEqual(brief(await f.set('s1', 1)), ['failed', 2, 'remove_failed']);
  f.state.removeFails = false;
  assert.deepEqual(brief(await f.set('s1', 1)), ['built', 1, 'ok']); assert.equal(f.objects.size, 3);
});

test('tracker wiring: cleanup paths, late objects and the private answer', () => {
  const source = fs.readFileSync(path.join(__dirname, 'tracker.js'), 'utf8');
  assert.match(source, /clearTrackedObjects = async \(reason = 'clear-all'\) => \{\s+fireSiteScene\.clear\(reason\);/);
  assert.match(source, /fireSiteScene\.clear\(reason, missionId\)/);
  assert.match(source, /typeof late\.onLate === 'function'\) \{ late\.onLate\(\{ \.\.\.plan, objectId \}\); return; \}/);
  assert.match(source, /type: 'mission_fire_site_ack', commandId, missionId, status: 'ok', targetCheck:/);
});
