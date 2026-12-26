'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { createMissionStartReadiness, projectStartReadiness } = require('./tracker-mission-start-readiness');
function fixture() {
  let at = 100000;
  const guard = createMissionStartReadiness({ now: () => at });
  const sample = (patch = {}) => guard.observe({ observedAt: at, simRunning: 1, simPaused: false, inMenuOrMap: false,
    slewActive: false, cameraState: 2, lat: 51.5, lon: 7, altFt: 600, onGround: true, gsKts: 0, ...patch });
  const tick = (ms = 500, patch = {}) => { at += ms; return sample(patch); };
  const ready = () => { sample(); for (let n=0;n<6;n++) tick(); return guard.snapshot(); };
  return { guard, sample, tick, ready, at: () => at, advance: ms => { at += ms; } };
}
test('foreign airport is ready only after three seconds of fresh stationary ground evidence', () => {
  const f=fixture(); assert.equal(f.guard.snapshot().ready,false); f.sample();
  for(let n=0;n<5;n++) assert.equal(f.tick().ready,false);
  assert.equal(f.tick().ready,true);
});
for(const patch of [{simRunning:0},{simRunning:null},{simPaused:true},{inMenuOrMap:true},{cameraState:9},{cameraState:10},
  {cameraState:11},{cameraState:13},{cameraState:27},{cameraState:null},{lat:0,lon:0},{lat:0,lon:90},
  {lat:null},{lat:NaN},{lat:95},{onGround:false},{onGround:null},{gsKts:0.6},{gsKts:2},{gsKts:null},{slewActive:true},{slewActive:null}])
 test(`menu/loading/airborne/moving/unknown data revoke readiness immediately: ${JSON.stringify(patch)}`,()=>{
   const f=fixture();assert.equal(f.ready().ready,true);assert.equal(f.tick(500,patch).ready,false);
   assert.equal(f.tick().ready,false);for(let n=0;n<4;n++)f.tick();assert.equal(f.tick().ready,false);assert.equal(f.tick().ready,true);
 });
test('external live views work, but DialogMode does not masquerade as main menu',()=>{
  const f=fixture();f.sample({cameraState:3,dialogMode:1});for(let n=0;n<6;n++)f.tick(500,{cameraState:3,dialogMode:1});assert.equal(f.guard.snapshot().ready,true);
});
test('telemetry silence, teleport, backward clock and detach never retain the start action',()=>{
  const f=fixture();f.ready();f.advance(6001);assert.equal(f.guard.snapshot().ready,false);
  assert.equal(f.sample().ready,false);f.ready();assert.equal(f.tick(500,{lat:52}).ready,false);
  f.ready();assert.equal(f.sample({observedAt:f.at()-500}).ready,false);f.guard.reset();assert.equal(f.guard.snapshot().ready,false);
});
test('projection hides every start action and expires even without new telemetry',()=>{
 const f=fixture();const control={phase:'planned',nextStep:'prepare_mission',allowedActions:['abort_mission','prepare_mission','start_boarding','confirm_load','start_mission']};
 const blocked=projectStartReadiness(control,f.guard.snapshot(),f.at());assert.deepEqual(blocked.allowedActions,['abort_mission']);assert.equal(blocked.nextStep,null);
 const ready=f.ready();assert.deepEqual(projectStartReadiness(control,ready,f.at()).allowedActions,control.allowedActions);
 assert.deepEqual(projectStartReadiness(control,ready,f.at()+3000).allowedActions,control.allowedActions,'late packet keeps start');
 assert.deepEqual(projectStartReadiness(control,ready,f.at()+6001).allowedActions,['abort_mission']);
 assert.equal(control.allowedActions.length,5);
});

test('late packets from a loaded simulator neither revoke readiness nor restart the stillness check',()=>{
  const f=fixture();f.sample();
  // 1 Hz packets with 3.5 s hiccups, aircraft parked: ready after 3 s of evidence, and stays ready.
  f.tick(1000);f.tick(3500);assert.equal(f.guard.snapshot().ready,true,'stillness counted across a late packet');
  f.advance(3500);assert.equal(f.guard.snapshot().ready,true,'no "waiting for data" between late packets');
  assert.equal(f.sample().ready,true);assert.equal(f.tick(1000).reason,'');
  // A real gap beyond the limit still drops and restarts the check.
  f.advance(6500);assert.equal(f.guard.snapshot().reason,'telemetry_stale');
  assert.equal(f.sample().reason,'ground_stabilizing');
  // Movement still restarts it.
  f.tick(1000);f.tick(1000);f.tick(1000);assert.equal(f.guard.snapshot().ready,true);
  assert.equal(f.tick(1000,{lat:51.5001}).ready,false);
});

test('a repeated packet with the same timestamp keeps the stillness check running',()=>{
  // Field test 15.11.: pause/system events re-emit the last packet and two packets
  // can land in one millisecond; this restarted the 3 s check again and again.
  const f=fixture();f.sample();f.tick(1000);f.tick(1000);
  assert.equal(f.sample().stableForMs,2000,'same timestamp does not restart');
  assert.equal(f.tick(1000).ready,true);
  assert.equal(f.sample().ready,true,'re-emitted packet keeps readiness');
  // A packet from the past still restarts it.
  assert.equal(f.sample({observedAt:f.at()-500}).ready,false);
});
const { createTaxiAutoStart } = require('./tracker-mission-start-readiness');
function taxiFixture(context = {}) {
  const f = fixture(); const taxi = createTaxiAutoStart({ now: f.at });
  const ctx = { runId: 'run-1', phase: 'boarded', startAllowed: true, ...context };
  const roll = (ms = 1000, patch = {}) => { const readiness = f.tick(ms, { gsKts: 6, ...patch });
    return taxi.observe({ observedAt: f.at(), onGround: true, gsKts: 6, ...patch }, readiness, ctx); };
  return { f, taxi, ctx, roll };
}
test('taxi auto-start counts three, two, one and is due after three seconds of continuous rolling', () => {
  const { f, taxi, roll } = taxiFixture(); f.ready();
  assert.equal(roll().snapshot.remainingS, 3); assert.equal(roll().snapshot.remainingS, 2);
  assert.equal(roll().snapshot.remainingS, 1); const due = roll();
  assert.equal(due.due, true); assert.equal(due.snapshot.status, 'starting');
  assert.equal(roll().due, false, 'one start command only');
  taxi.settle(true, 'run-1'); assert.equal(taxi.snapshot().status, 'started');
  f.advance(3001); assert.equal(taxi.snapshot(), null);
});
test('taxi auto-start never runs outside the boarded start state or with a paused/menu simulator', () => {
  for (const context of [{ phase: 'boarding' }, { phase: 'active' }, { startAllowed: false }, { runId: null }]) {
    const { f, roll } = taxiFixture(context); f.ready();
    for (let n = 0; n < 5; n++) assert.equal(roll().due, false, JSON.stringify(context));
  }
  for (const patch of [{ simPaused: true }, { inMenuOrMap: true }, { cameraState: 12 }, { gsKts: 0.8 }]) {
    const { f, roll } = taxiFixture(); f.ready(); roll(); roll();
    assert.equal(roll(1000, patch).snapshot, null, JSON.stringify(patch));
    assert.equal(roll().snapshot.remainingS, 3, 'countdown restarts');
  }
});
test('a failed taxi start returns to the countdown instead of retrying in the same second', () => {
  const { f, taxi, roll } = taxiFixture(); f.ready(); roll(); roll(); roll();
  assert.equal(roll().due, true); taxi.settle(false, 'run-1');
  assert.equal(taxi.snapshot(), null); assert.equal(roll().snapshot.remainingS, 3);
});
test('a packet stamped a few milliseconds ahead by the other process keeps readiness and the taxi countdown (26.12.2026)', () => {
  let at = 100000;
  const guard = createMissionStartReadiness({ now: () => at });
  const packet = (skew, gsKts) => { at += 1000; return { observedAt: at + skew, simRunning: 1, simPaused: false, inMenuOrMap: false,
    slewActive: false, cameraState: 2, lat: 51.5, lon: 7, altFt: 600, onGround: true, gsKts }; };
  for (const skew of [0, 3, 0, 15]) guard.observe(packet(skew, 0));
  assert.equal(guard.snapshot().ready, true);
  for (const skew of [12, 0, 15, 2]) { const p = packet(skew, 6); assert.equal(guard.observe(p).reason, 'ground_stop_required'); }
  assert.equal(guard.observe(packet(5000, 0)).reason, 'telemetry_stale', 'a clearly future stamp stays unusable');
});
test('a takeoff before the countdown ends still starts a run that was boarded on the ground, never one loaded in the air (26.12.2026)', () => {
  const run = first => {
    let at = 100000; const guard = createMissionStartReadiness({ now: () => at }), taxi = createTaxiAutoStart({ now: () => at });
    const step = (onGround, gsKts) => { at += 1000; const p = { observedAt: at, simRunning: 1, simPaused: false, inMenuOrMap: false,
      slewActive: false, cameraState: 2, lat: 51.5, lon: 7, altFt: 600, onGround, gsKts };
      return taxi.observe(p, guard.observe(p), { runId: 'r', phase: 'boarded', startAllowed: true }).due; };
    return [step(first, first ? 40 : 70), step(false, 70), step(false, 72), step(false, 75)];
  };
  assert.deepEqual(run(true), [false, false, false, true]);
  assert.deepEqual(run(false), [false, false, false, false]);
});
