const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createCockpitTools } = require('./tracker-cockpit-tools');
const { createTrackerCockpitControl } = require('./tracker-cockpit-control-core');
const { buildRoute, selectStart } = require('../map-direct-to-core');

function fixture(extra = {}) {
  let run = null, time = 100000, connected = true;
  let flight = { lat: 48.36, lon: 7.83, alt: 500, capturedAt: time, flight: {gsKts: 80} };
  const tools = createCockpitTools({ now: () => time, getRun: () => run, getFlight: () => flight,
    isSimulatorConnected: () => connected, readPayload: async () => ({payloadWeightLbs: 240, stations:[{index:1,weightLbs:180}]}), openExternal: async () => {}, ...extra });
  return { tools, setRun: value => run = value, age: value => time += value, offline: () => connected = false };
}
const airport = { icao:'EDTO',name:'Offenburg',lat:48.45,lon:7.92 };
const direct = { intent:'airport_direct_to',expectedRevision:0,payload:{airport,forceGpsStart:true} };

test('Direct To uses the App route builder, persists navigation only and rejects active/stale/invalid requests', async t => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cockpit-tools-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const filename=path.join(dir,'route.json'), f=fixture({filename});
  const result=await f.tools.execute(direct);assert.equal(result.ok,true);
  const points=JSON.parse(fs.readFileSync(filename)).points;
  assert.deepEqual(points,buildRoute({lat:48.36,lng:7.83},airport,'Live GPS Position','GPS'));
  assert.equal(result.map.navigationOnly,true);assert.equal(result.map.missionId,'');assert.equal(result.map.runId,'');
  assert.equal(result.map.context.destinationIcao,'EDTO');assert.equal(result.map.route.waypoints.length,2);
  assert.equal(fixture({filename}).tools.snapshot().routeId,result.map.routeId);
  assert.equal((await f.tools.execute(direct)).error,'navigation_revision_conflict');
  f.setRun({missionId:'active'});assert.equal(f.tools.snapshot(),null);assert.equal((await f.tools.execute({...direct,expectedRevision:1})).error,'mission_authority_conflict');
  f.setRun(null);f.age(30001);assert.equal((await f.tools.execute({...direct,expectedRevision:1})).error,'live_position_required');
  assert.equal((await f.tools.execute({...direct,expectedRevision:1,payload:{airport,forceGpsStart:false}})).ok,true,'existing start remains usable offline');
  assert.equal((await f.tools.execute({...direct,payload:{airport:{...airport,lon:null}}})).error,'invalid_airport');
  f.tools.clear();assert.equal(f.tools.snapshot(),null);assert.equal(fs.existsSync(filename),false);
});
test('shared Direct To selection preserves existing start, GPS priority and no-position failure',()=>{
  const route=[{lat:1,lng:0},{lat:2,lon:3}],position={lat:4,lon:5};
  assert.deepEqual(selectStart({route,position,gpsLive:true}),{lat:1,lng:0,existing:true,elevationFt:undefined});
  assert.deepEqual(selectStart({route,position,gpsLive:true,forceGpsStart:true}),{lat:4,lng:5,existing:false});
  assert.equal(selectStart({route:[],gpsLive:false}),null);
});
test('payload reads coalesce, release after failure and never change mission state',async()=>{
  let calls=0,release;const f=fixture({readPayload:()=>{calls++;return new Promise(r=>release=r);}});f.setRun({missionId:'m'});
  const a=f.tools.execute({intent:'read_payload'}),b=f.tools.execute({intent:'read_payload'});await Promise.resolve();assert.equal(calls,1);
  release({stations:[],payloadWeightLbs:7});assert.deepEqual(await a,await b);assert.equal(f.tools.snapshot(),null);
  f.offline();assert.equal((await f.tools.execute({intent:'read_payload'})).error,'simulator_not_connected');
});
test('AIP external opening uses the original country routes and accepts no arbitrary URL',async()=>{
  const opened=[],f=fixture({openExternal:async url=>opened.push(url)});
  assert.equal((await f.tools.execute({intent:'open_airport_aip',payload:{icao:'EDTO'}})).ok,true);
  assert.deepEqual(opened,['https://aip.aero/de/en/vfr/?EDTO=']);
  assert.equal((await f.tools.execute({intent:'open_airport_aip',payload:{icao:'https://evil'}})).ok,false);
  assert.equal((await f.tools.execute({intent:'open_airport_aip',payload:{icao:'XXXX',country:'bad'}})).ok,false);
});
test('tool commands require a session, deduplicate inflight calls and stay out of mission intents',async()=>{
  let calls=0;const f=fixture();const control=createTrackerCockpitControl({executeTool:async request=>{calls++;return f.tools.execute(request);}});
  const request={...direct,commandId:'one'};
  assert.equal((await control.submitTool(request)).error,'cockpit_session_required');
  const auth=control.register({clientId:'efb',role:'efb'}),envelope={sessionId:auth.session.sessionId,sessionToken:auth.sessionToken};
  const [a,b]=await Promise.all([control.submitTool({...request,...envelope}),control.submitTool({...request,...envelope})]);
  assert.equal(a.ok,true);assert.deepEqual(a,b);assert.equal(calls,1);
  assert.equal((await control.submitTool({...request,...envelope,payload:{airport:{...airport,name:'changed'}}})).error,'command_id_conflict');
  assert.equal((await control.submitIntent({...request,...envelope})).error,'mission_intent_not_allowed');
  assert.equal((await control.submitTool({...request,...envelope,intent:'aircraft_payload_set'})).error,'cockpit_tool_not_allowed');
});

test('weather fallback opens only the fixed METAR page for a validated airport',async()=>{
  const opened=[],f=fixture({openExternal:async url=>opened.push(url)});
  assert.equal((await f.tools.execute({intent:'open_airport_weather',payload:{icao:'edtl',url:'file:///bad'}})).ok,true);
  assert.deepEqual(opened,['https://metar-taf.com/de/EDTL']);
  assert.equal((await f.tools.execute({intent:'open_airport_weather',payload:{icao:'EDTL/../../bad'}})).ok,false);
  assert.equal(opened.length,1);
});

test('Direct To keeps known departure and destination elevations including sea level',()=>{
  const start=selectStart({route:[{lat:48,lng:8,elevationFt:0},{lat:49,lng:9}]});
  const route=buildRoute(start,{icao:'TEST',name:'Mountain',lat:49,lon:9,elevation:5432},'Start','ZERO');
  assert.equal(route[0].elevationFt,0);assert.equal(route[1].elevationFt,5432);
});

test('free navigation route is exported for EFB send and an imported simulator route replaces it', async () => {
  const f = fixture();
  assert.equal((await f.tools.execute({ intent: 'flightplan_export', payload: { free: true } })).error, 'flightplan_route_invalid');
  const adopted = await f.tools.execute({ intent: 'navigation_adopt', expectedRevision: 0, payload: { routeId: '',
    departureIcao: 'EDTL', destinationIcao: 'EDTO',
    points: [{ lat: 48.3693, lng: 7.8277, name: 'EDTL', icao: 'EDTL' }, { lat: 49, lng: 8.3, name: 'KRH' }, { lat: 48.45, lng: 7.92, name: 'EDTO', icao: 'EDTO' }] } });
  assert.equal(adopted.ok, true);
  const nav = adopted.navigation;
  const exported = await f.tools.execute({ intent: 'flightplan_export', payload: { free: true, routeId: nav.id, navigationRevision: nav.revision, cruiseAltitudeFt: 4500 } });
  assert.equal(exported.ok, true);
  assert.equal(exported.plan.schema, 'ga.flightplan-export.v1');
  assert.equal(exported.plan.free, true);
  assert.equal(exported.plan.missionId, '');
  assert.equal(exported.plan.departureIcao, 'EDTL');
  assert.equal(exported.plan.destinationIcao, 'EDTO');
  assert.equal(exported.plan.cruiseAltitudeFt, 4500);
  assert.deepEqual(exported.plan.points.map((point) => point.name), ['EDTL', 'KRH', 'EDTO']);
  assert.match(exported.plan.routeHash, /^[0-9a-f]{64}$/);
  assert.equal((await f.tools.execute({ intent: 'flightplan_export', payload: { free: true, routeId: nav.id, navigationRevision: nav.revision + 1 } })).error, 'flightplan_route_changed');
  f.setRun({ missionId: 'active', runId: 'r' });
  assert.equal((await f.tools.execute({ intent: 'flightplan_export', payload: { free: true } })).error, 'mission_authority_conflict');
});
test('companion goal: shown in navigation, gone with a mission; Direct-To to any point only in free flight from the live position', async () => {
  const f = fixture();
  const goal = { name: 'Rheinfall', lat: 47.677, lon: 8.615, art: 'wasserfall' };
  assert.equal(f.tools.navigation().companionGoal, null);
  assert.equal(f.tools.setCompanionGoal({ ...goal, lat: null }).error, 'invalid_goal');
  assert.equal(f.tools.setCompanionGoal(goal).ok, true);
  assert.equal(f.tools.navigation().companionGoal.name, 'Rheinfall');
  assert.equal(f.tools.navigation().points.length, 0, 'a goal is no route');
  const done = f.tools.directToPoint(goal);
  assert.equal(done.ok, true);
  assert.deepEqual(f.tools.navigation().points.map(p => p.name), ['Live GPS Position', 'Rheinfall']);
  assert.equal(f.tools.snapshot().route.waypoints.length, 2);
  f.setRun({ missionId: 'm', runId: 'r' });
  assert.equal(f.tools.directToPoint(goal).error, 'mission_active');
  assert.equal(f.tools.companionGoal(), null, 'a mission ends the free-flight goal');
  f.setRun(null);
  f.age(30001);
  assert.equal(f.tools.directToPoint(goal).error, 'live_position_required');
  f.tools.setCompanionGoal(goal);
  assert.equal(f.tools.clearCompanionGoal().ok, true);
  assert.equal(f.tools.companionGoal(), null);
});
test('companion trip route: from the start field with briefing, from the live position when away, explicit clear marker', () => {
  const f = fixture();
  const lahr = { icao:'EDTL', name:'Lahr', lat:48.3693, lon:7.8277 }, freiburg = { icao:'EDTF', name:'Freiburg', lat:48.0225, lon:7.8325 };
  const trip = { id:'trip-1', from:lahr, to:freiburg, briefing:{ title:'Ausflug mit Maren: Lahr → Freiburg', story:'Kaffee in der Altstadt.' } };
  const result = f.tools.companionRoute(trip);
  assert.equal(result.ok, true);
  const nav = f.tools.navigation();
  assert.deepEqual([nav.points[0].icao, nav.points[1].icao], ['EDTL', 'EDTF'], 'standing at Lahr: the route starts at the field');
  assert.deepEqual(nav.briefing, { title:'Ausflug mit Maren: Lahr → Freiburg', story:'Kaffee in der Altstadt.', companionTrip:'trip-1' });
  assert.equal(f.tools.snapshot().briefing.story, 'Kaffee in der Altstadt.', 'the EFB briefing card gets it');
  assert.equal(nav.companionCleared, undefined);
  const cleared = f.tools.clearCompanionRoute({ reason:'companion_trip', to:'EDTF' });
  assert.equal(cleared.ok, true);
  const empty = f.tools.navigation();
  assert.equal(empty.points.length, 0);
  assert.equal(empty.companionCleared.to, 'EDTF');
  assert.equal(empty.companionCleared.reason, 'companion_trip');
  // Weit weg vom Startplatz (Offenburg-Umgebung): Route ab der Live-Position; eine neue Route löscht die Markierung.
  const away = fixture({ getFlight: () => ({ lat:48.5, lon:7.95, capturedAt:100000 }) });
  away.tools.companionRoute(trip);
  assert.equal(away.tools.navigation().points[0].icao, 'GPS');
  f.tools.companionRoute(trip);
  assert.equal(f.tools.navigation().companionCleared, undefined);
  f.setRun({ missionId:'m1' });
  assert.equal(f.tools.companionRoute(trip).error, 'mission_active');
  assert.equal(f.tools.clearCompanionRoute({}).error, 'mission_active');
});

test('companion trip clear removes only its own route; a foreign route and its goal stay (audit v728)', () => {
  const f = fixture();
  const lahr = { icao:'EDTL', name:'Lahr', lat:48.3693, lon:7.8277 }, freiburg = { icao:'EDTF', name:'Freiburg', lat:48.0225, lon:7.8325 };
  f.tools.companionRoute({ id:'trip-1', from:lahr, to:freiburg, briefing:{ title:'Ausflug', story:'Kaffee.' } });
  const kept = f.tools.clearCompanionRoute({ reason:'companion_trip', to:'EDTF', trip:'trip-2' });
  assert.equal(kept.kept, true, 'route of another trip stays');
  assert.equal(f.tools.navigation().points.length, 2);
  assert.equal(f.tools.clearCompanionRoute({ reason:'companion_trip', to:'EDTF', trip:'trip-1' }).kept, undefined);
  assert.equal(f.tools.navigation().points.length, 0);
  // Direct-To des Piloten zu einem anderen Ziel: bleibt samt Zielmarke.
  f.tools.setCompanionGoal({ name:'Offenburg', lat:48.45, lon:7.92, icao:'EDTO' });
  assert.equal(f.tools.directToPoint({ name:'Offenburg', lat:48.45, lon:7.92, icao:'EDTO' }).ok, true);
  assert.equal(f.tools.clearCompanionRoute({ reason:'companion_trip', to:'EDTF', trip:'trip-1' }).kept, true);
  assert.equal(f.tools.navigation().points.length, 2);
  assert.equal(f.tools.navigation().companionGoal.name, 'Offenburg');
  // Route ohne Ausflugs-ID zum Ausflugsziel (App hat sie gelegt): gehört dazu.
  f.tools.directToPoint({ name:'Freiburg', lat:48.0225, lon:7.8325, icao:'EDTF' });
  assert.equal(f.tools.clearCompanionRoute({ reason:'companion_trip', to:'EDTF', trip:'trip-1' }).kept, undefined);
  assert.equal(f.tools.navigation().points.length, 0);
  // Ohne Ausflug (ohne Ziel weiter, Pilot hat Ja gesagt): wie bisher alles.
  f.tools.directToPoint({ name:'Offenburg', lat:48.45, lon:7.92, icao:'EDTO' });
  assert.equal(f.tools.clearCompanionRoute({ reason:'companion_free', to:'EDTO' }).ok, true);
  assert.equal(f.tools.navigation().points.length, 0);
});

test('companion undo (plan §23.5): the saved route, goal and trip briefing come back as a new revision; an empty map is cleared explicitly', () => {
  const f = fixture();
  const lahr = { icao:'EDTL', name:'Lahr', lat:48.3693, lon:7.8277 }, freiburg = { icao:'EDTF', name:'Freiburg', lat:48.0225, lon:7.8325 };
  const empty = f.tools.companionState();
  assert.equal(empty.route, null);
  f.tools.companionRoute({ id:'trip-1', from:lahr, to:freiburg, briefing:{ title:'Ausflug', story:'Kaffee.' } });
  const withTrip = f.tools.companionState();
  assert.notEqual(withTrip.stamp, empty.stamp);
  const revision = f.tools.navigation().revision;
  // Direct-To ersetzt die Ausflugsroute; zurück kommt sie samt Briefing, mit höherer Revision.
  f.tools.setCompanionGoal({ name:'Offenburg', lat:48.45, lon:7.92, icao:'EDTO' });
  f.tools.directToPoint({ name:'Offenburg', lat:48.45, lon:7.92, icao:'EDTO' });
  assert.equal(f.tools.restoreCompanionState(withTrip).ok, true);
  const nav = f.tools.navigation();
  assert.equal(nav.briefing.companionTrip, 'trip-1');
  assert.equal(nav.context.destinationIcao, 'EDTF');
  assert.ok(nav.revision > revision);
  assert.equal(f.tools.companionGoal(), null);
  assert.equal(f.tools.companionState().stamp, withTrip.stamp);
  // Vorher war die Karte leer: die Route geht, die App bekommt das Abräum-Signal.
  assert.equal(f.tools.restoreCompanionState(empty).ok, true);
  assert.equal(f.tools.navigation().points.length, 0);
  assert.equal(f.tools.navigation().companionCleared.reason, 'companion_undo');
  f.setRun({ missionId:'m1' });
  assert.equal(f.tools.restoreCompanionState(withTrip).error, 'mission_active');
});

test('cloud CLEAR removes any free-flight route with its goal, also from the saved file, never during a mission', t => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cockpit-tools-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const filename=path.join(dir,'route.json'), f=fixture({filename});
  const lahr = { icao:'EDTL', name:'Lahr', lat:48.3693, lon:7.8277 }, fdh = { icao:'EDNY', name:'Friedrichshafen', lat:47.6713, lon:9.5115 };
  f.tools.companionRoute({ id:'trip-1', from:lahr, to:fdh, briefing:{ title:'Ausflug', story:'Zeppelin.' } });
  f.tools.setCompanionGoal({ name:'Friedrichshafen', lat:47.6713, lon:9.5115, icao:'EDNY' });
  assert.equal(f.tools.navigation().points.length, 2);
  f.setRun({ missionId:'m1' });
  assert.equal(f.tools.clearFreeflight().error, 'mission_active');
  f.setRun(null);
  assert.deepEqual(f.tools.clearFreeflight(), { ok:true, changed:true });
  assert.equal(f.tools.navigation().points.length, 0);
  assert.equal(f.tools.companionGoal(), null);
  // Neustart am Abend: Die gespeicherte Route kommt nicht zurück.
  const restarted = fixture({filename});
  assert.equal(restarted.tools.navigation().points.length, 0);
  assert.deepEqual(f.tools.clearFreeflight(), { ok:true, changed:false });
});
