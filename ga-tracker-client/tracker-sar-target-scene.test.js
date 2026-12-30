'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { createSarTargetScene, evaluate } = require('./tracker-sar-target-scene.js');
const place = require('./tracker-sar-scene-place.js');
const { scenario } = require('./tracker-mission-sar-search-fixture.js');

const spare = [{ lat: 48.29, lon: 8.505, altFt: 1000 }, { lat: 48.295, lon: 8.49, altFt: 1100 }];
const recipe = (alternates = spare) => ({ sarScenario: { ...scenario(), alternates } });
const KIND = 'sar_road_vehicles_0';

// Kleiner Sim: `titles` nennt das Verhalten je Modell, `ground` die Geländehöhe je Platz.
function rig({ titles = {}, vars = {}, alternates = spare, sarScene = { status: 'requested' }, found = null, payload = {} } = {}) {
  const r = recipe(alternates), source = r.sarScenario.source, objects = new Map(), logs = [], removed = [];
  let id = 100;
  const command = { type: 'mission_scene_spawn', sceneId: 'sar-target', ...r.sarScenario.center, altFt: source.altFt, hdg: 0,
    items: [{ kind: KIND, titleCandidates: ['A', 'B', 'C'], forwardM: 0.006 * 111320, rightM: 0 }, { kind: 'sar_debris_1', titleCandidates: ['X'], forwardM: 0.006 * 111320 + 10, rightM: 4 }],
    targetCheck: place.targetCheck(r, { sarScene, poiTask: { sarSearchState: { found } } }, payload) };
  const buildScenePlan = c => c.items.map(item => ({ ...item, title: item.titleCandidates[0], altFt: c.altFt,
    lat: c.lat + item.forwardM / 111320, lon: c.lon + item.rightM / (111320 * Math.cos(c.lat * Math.PI / 180)) }));
  const scene = createSarTargetScene({ buildScenePlan, sleep: async () => {}, log: line => logs.push(line),
    spawn: async (plan, title) => {
      const behaviour = titles[title];
      if (behaviour === 'silent') throw Object.assign(new Error('keine Antwort'), { code: 'sim_no_response' });
      if (behaviour === 'exception') throw new Error('CREATE_OBJECT_FAILED');
      const object = { ...plan, title, objectId: ++id };
      objects.set(object.objectId, { lat: plan.lat, lon: plan.lon, altFt: plan.altFt + 2, aglFt: 2, onGround: true, ...(typeof behaviour === 'function' ? behaviour(plan) : {}) });
      if (behaviour === 'vanishes') objects.delete(object.objectId);
      return object;
    },
    read: async objectId => { if (vars.unreadable) throw new Error('timeout'); if (!objectId) return { lat: 48, lon: 8, altFt: 3000 }; if (!objects.has(objectId)) throw new Error('UNRECOGNIZED_ID'); return objects.get(objectId); },
    remove: object => { removed.push(object.title); objects.delete(object.objectId); } });
  return { command, scene, logs, objects, removed, recipe: r };
}

test('main target is read back; companions follow only after it stands', async () => {
  const f = rig(), result = await f.scene.build(f.command);
  assert.deepEqual([result.status, result.placeId, result.title, result.objects.length], ['built', 'main', 'A', 2]);
  assert.match(f.logs.join('\n'), /SAR_TARGET_CHECK .*place=main .*result=ok offM=0 altFt=942/);
  assert.match(f.logs.at(-1), /SAR_TARGET_BUILT .*companions=1\/1/);
});

test('a missing model falls back to the next one at the same place', async () => {
  const f = rig({ titles: { A: 'exception', B: 'vanishes' } }), result = await f.scene.build(f.command);
  assert.deepEqual([result.status, result.placeId, result.title], ['built', 'main', 'C']);
  assert.match(f.logs.join('\n'), /SAR_TARGET_MODEL_FAILED .*title="A"/);
  assert.match(f.logs.join('\n'), /title="B" result=unreadable/);
});

test('wrong height moves the whole group to the verified spare place with its own altitude', async () => {
  const high = plan => plan.altFt < 1000 ? { altFt: plan.altFt + 900 } : {};
  const f = rig({ titles: { A: high, B: high, C: high } }), result = await f.scene.build(f.command);
  assert.deepEqual([result.status, result.placeId], ['built', 'spare-1']);
  assert.ok(Math.abs(result.objects[0].lat - spare[0].lat) < 1e-6 && Math.abs(result.objects[0].lon - spare[0].lon) < 1e-5);
  assert.equal(result.objects[0].altFt, 1000);
  assert.ok(Math.abs((result.objects[1].lat - result.objects[0].lat) * 111320 - 10) < 0.1, 'companion keeps its offset');
  assert.deepEqual(f.removed, ['A', 'B', 'C']);
  assert.match(f.logs.join('\n'), /SAR_TARGET_PLACE_FAILED .*place=main reason=height/);
});

test('floating or displaced target is rejected at every place, then no scene remains', async () => {
  for (const [reason, wrong] of [['ground_contact', p => ({ altFt: p.altFt + 80, aglFt: 80, onGround: false })], ['position', p => ({ lat: p.lat + 0.01 })]]) {
    const f = rig({ titles: { A: wrong, B: wrong, C: wrong } }), result = await f.scene.build(f.command);
    assert.deepEqual([result.status, result.reason, result.objects.length], ['unavailable', reason, 0]);
    assert.equal(f.objects.size, 0);
  }
});

test('no usable model ends the attempt; a silent sim starts no second target', async () => {
  const none = rig({ titles: { A: 'exception', B: 'exception', C: 'exception' } });
  assert.equal((await none.scene.build(none.command)).reason, 'no_model');
  assert.equal(none.logs.filter(line => line.startsWith('SAR_TARGET_MODEL_FAILED')).length, 3, 'same models are not retried at the spare places');
  const silent = rig({ titles: { A: 'silent' } });
  assert.equal((await silent.scene.build(silent.command)).reason, 'sim_silent');
  assert.equal(silent.objects.size, 0);
});

test('disturbed reading never throws away a standing target', async () => {
  const f = rig({ vars: { unreadable: true } }), result = await f.scene.build(f.command);
  assert.deepEqual([result.status, result.reason], ['built', 'not_checkable']);
});

test('implausible height above ground of simple objects does not count', () => {
  const plan = { lat: 48, lon: 8, altFt: 2000 };
  assert.equal(evaluate({ lat: 48, lon: 8, altFt: 2010, aglFt: 2010, onGround: false }, plan).ok, true);
  assert.equal(evaluate({ lat: 48, lon: 8, altFt: 1960, aglFt: -40, onGround: true }, plan).reason, 'ground_contact');
});

test('entry check keeps a good scene and reports a lost one', async () => {
  const f = rig({ sarScene: { status: 'built', placeId: 'spare-1', title: 'B' }, payload: { operation: 'target_check' } });
  assert.equal(f.command.targetCheck.mode, 'verify');
  assert.equal(await f.scene.verify(f.command, undefined), null);
  const built = await f.scene.build(f.command);
  assert.deepEqual([built.placeId, built.title], ['spare-1', 'B'], 'rebuild starts with the known place and model');
  assert.deepEqual(await f.scene.verify(f.command, built), { status: 'built', placeId: 'spare-1', title: 'B', reason: 'ok' });
  f.objects.delete(built.objects[0].objectId);
  assert.equal(await f.scene.verify(f.command, built), null);
});

test('request timing: 6 NM before the area, immediately when near, once on entry', () => {
  const r = recipe(), at = nm => ({ lat: 48.3 - nm / 60.04, lon: 8.5 }), state = (scene, extra = {}) => ({ sarScene: scene, flags: { active: true }, effects: [], ...extra });
  assert.equal(place.dueRequest(r, state({ status: 'waiting' }), at(8)), null);
  assert.equal(place.dueRequest(r, state({ status: 'waiting' }), at(7.4)), 'build');
  assert.equal(place.dueRequest(r, state({ status: 'waiting' }), at(0)), 'build');
  assert.equal(place.dueRequest(r, state({ status: 'built' }), at(3)), null);
  assert.equal(place.dueRequest(r, state({ status: 'built' }), at(1.4)), 'entry');
  assert.equal(place.dueRequest(r, state({ status: 'built', entryChecked: true }), at(1)), null);
  assert.equal(place.dueRequest(r, state({ status: 'waiting' }, { effects: [{ type: 'scene.target', status: 'requested' }] }), at(1)), null);
  assert.equal(place.dueRequest(r, state(undefined), at(1)), null, 'runs started before this version keep their scene');
  assert.equal(place.dueRequest(r, state({ status: 'waiting' }), { ...at(1), simPaused: true }), null);
});

test('search uses the built place, stays silent without one and keeps a reported contact', () => {
  const r = recipe(), truth = (scene, found) => { const s = place.effectiveRecipe(r, { sarScene: scene, poiTask: { sarSearchState: { found } } }).sarScenario; return [s.truth, s.source?.lat]; };
  assert.equal(place.effectiveRecipe(r, {}), r);
  assert.deepEqual(truth({ status: 'waiting' }), ['no_contact', undefined]);
  assert.deepEqual(truth({ status: 'built', placeId: 'spare-2' }), ['incident', spare[1].lat]);
  assert.deepEqual(truth({ status: 'unavailable' }), ['no_contact', undefined]);
  assert.deepEqual(truth({ status: 'unavailable' }, { lat: spare[0].lat, lon: spare[0].lon }), ['incident', spare[0].lat]);
  assert.deepEqual(place.places({ ...r.sarScenario, alternates: [{ lat: 48.5, lon: 8.5, altFt: 1 }, { lat: 48.29, lon: 8.5 }] }).map(p => p.id), ['main'], 'spare places outside the area or without altitude are ignored');
  assert.deepEqual(place.places(scenario()).map(p => p.id), ['main'], 'orders without spare places keep working');
});
