'use strict';
// Echter App-Code aus sync.js gegen die echte Routenverwaltung des Trackers.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createCockpitTools}=require('./tracker-cockpit-tools');
const {createFreeFlightPlanExport}=require('./tracker-flightplan-export');
const clientCore=require('../map-navigation-client');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const sync=read('sync.js');
const source=sync.slice(sync.indexOf('let navigationReadPromise = null;'),sync.indexOf('window.gaNavigationDirectTo = async function'));
const settle=async()=>{for(let i=0;i<40;i++) await new Promise(r=>setImmediate(r));};
const route=(lat=47.5)=>[{lat:48.02,lng:7.83,name:'Freiburg',icao:'EDTF'},{lat,lng:8.4,name:'Kartenpunkt',icao:'PUNKT'}];
function app({run=null,online=true}={}) {
  const tracker=createCockpitTools({getRun:()=>run,getFlight:()=>null,isSimulatorConnected:()=>false});
  const state={online,applied:[],alerts:[],calls:[],hook:null,timers:[]};
  const window={GAMapNavigationClient:clientCore,simModeActive:false,liveTrackerConnected:true,
    gaNavigationAvailable:()=>state.online,gaGetNavigationRoute:()=>ctx.routeWaypoints,
    gaApplyNavigationRoute:nav=>state.applied.push(nav)};
  const ctx=vm.createContext({window,console,Date,JSON,routeWaypoints:route(),currentMissionData:{freeflightOnly:true},
    currentStartICAO:'EDTF',currentDestICAO:'PUNKT',alert:t=>state.alerts.push(t),_syncUiPhrase:t=>t,
    _missionIsFreeflightOnly:md=>md?.freeflightOnly===true,_missionExecutionAuthorityIsTracker:()=>false,
    _activeMissionRuntimeId:()=>'',_missionAuthorityClientId:()=>'app',setTimeout:fn=>state.timers.push(fn),
    _sendMissionAuthorityRequest:async command=>{
      state.calls.push(command.intent);
      const early=await state.hook?.(command); if(early) return early;
      const {map,...result}=await tracker.execute(command); return JSON.parse(JSON.stringify(result));
    }});
  vm.runInContext(source,ctx);
  return {ctx,state,tracker,window};
}
test('direct-to to a free map point reaches the empty tracker and can be exported',async()=>{
  const {window,tracker,state}=app();
  assert.equal(await window.gaNavigationShareRoute(),true);
  const nav=tracker.navigation();
  assert.equal(nav.points.length,2); assert.equal(nav.points[1].lat,47.5);
  const plan=createFreeFlightPlanExport({...nav,departureIcao:nav.context.departureIcao,destinationIcao:nav.context.destinationIcao},
    {routeId:nav.id,navigationRevision:nav.revision});
  assert.equal(plan.departureIcao,'EDTF');
  assert.equal(plan.destinationIcao,'','a map point must never become an airport');
  assert.equal(plan.points[1].icao,'');
  assert.deepEqual(state.alerts,[]);
});
test('it replaces an older tracker route, which is not drawn over the new one meanwhile',async()=>{
  const {window,tracker,state}=app();
  await tracker.execute({intent:'navigation_adopt',expectedRevision:0,payload:{routeId:'',points:[{lat:50,lng:10,icao:'EDXA'},{lat:51,lng:11,icao:'EDXB'}],departureIcao:'EDXA',destinationIcao:'EDXB'}});
  const old=tracker.navigation();
  state.hook=async()=>{window.gaNavigationReceive(old);};
  assert.equal(await window.gaNavigationShareRoute(),true);
  assert.equal(tracker.navigation().points[0].lat,48.02);
  assert.ok(state.applied.length>0 && state.applied.every(nav=>nav.points[0].lat===48.02));
});
test('without a connection the route waits and goes out with the next contact',async()=>{
  const {ctx,window,tracker,state}=app({online:false});
  assert.equal(await window.gaNavigationShareRoute(),false);
  assert.equal(tracker.navigation().points.length,0);
  assert.equal(window.gaNavigationEdit({action:'remove',index:1}),false,'edits stay in the app');
  ctx.routeWaypoints=route(47.1); state.online=true;
  await ctx.navigationShareFlush();
  assert.equal(tracker.navigation().points[1].lat,47.1);
});
test('a running tracker mission and a cleared or replaced app route are left alone',async()=>{
  const {ctx,window,tracker,state}=app({online:false});
  await window.gaNavigationShareRoute();
  ctx.currentMissionData={missionId:'m1'}; state.online=true;
  assert.equal(await ctx.navigationShareFlush(),false);
  assert.deepEqual(state.calls,[]); assert.equal(tracker.navigation().points.length,0);
  const busy=app(); busy.state.hook=async()=>({ok:true,navigation:{id:'run',runId:'run',missionId:'x',revision:0,points:[]}});
  assert.equal(await busy.window.gaNavigationShareRoute(),false);
  assert.deepEqual(busy.state.calls,['navigation_get']); assert.deepEqual(busy.state.alerts,[]);
});
test('a route changed during the handover is sent again; repeated failure is reported once',async()=>{
  const {ctx,window,tracker,state}=app();
  state.hook=async c=>{if(c.intent==='navigation_adopt'){state.hook=null;ctx.routeWaypoints=route(47.2);}};
  await window.gaNavigationShareRoute();
  state.timers.shift()(); await settle();
  assert.equal(tracker.navigation().points[1].lat,47.2);
  const bad=app(); bad.state.hook=async()=>({ok:false,error:'authority_timeout'});
  await bad.window.gaNavigationShareRoute();
  while(bad.state.timers.length){bad.state.timers.shift()();await settle();}
  assert.equal(bad.state.alerts.length,1); assert.equal(bad.state.calls.length,3);
});
test('every private route path of the map hands over',()=>{
  const map=read('map.js');
  assert.equal(map.split('window.gaNavigationShareRoute?.()').length-1,3);
  assert.match(map,/if \(isMapPoint\) icao = 'PUNKT'/);
});
