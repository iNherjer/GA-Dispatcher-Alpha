'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/tracker-efb-kartentisch-host.js','utf8');
// Execute the actual banner/transfer handlers with a small DOM and controllable start ACK.
function harness() {
  const nodes={}, listeners={}, posted=[], logs=[], timers=new Map();let timer=0;
  function node(id) {return nodes[id] ||= {id,style:{},children:[],classList:{add(){},remove(){}},
    getAttribute(){return null;},setAttribute(){},querySelector(){return null;},appendChild(child){this.children.push(child);if(child.id)nodes[child.id]=child;}};}
  const banner=node('missionStartBanner');banner.parentNode={appendChild(child){nodes[child.id]=child;}};
  const parent={postMessage:value=>posted.push(value)};
  const context={Date,Math,Promise,Array,Object,JSON,String,Error,document:{createElement:()=>node('temporary-'+Math.random())},
    window:{parent,__gaEfbChannel:'channel',addEventListener:(name,handler)=>listeners[name]=handler},
    setInterval(){},setTimeout:fn=>{timers.set(++timer,fn);return timer;},clearTimeout:id=>timers.delete(id),
    byId:id=>nodes[id]||null,report:(...values)=>logs.push(values),
    requestSideDrawerRefresh(){},renderMissionActionBanner(){},openCargoManager(){},submitMissionIntent(){},
    missionSnapshot:{control:{missionId:'m',runId:'r'}},mapSnapshot:{missionId:'m',routeEdit:{revision:0}},
    missionIntentPending:false,missionIntentStatus:'',missionIntentTone:'',missionBannerDismissedKey:'',
    missionActionBannerModel:()=>banner._gaMissionActionModel,
    // Interruption helpers live outside the sliced banner source (see tracker-cloud-load.test.js).
    interruptionView:()=>null,scheduleInterruptionRecheck(){},resumedNoticeUntil:0,resumedNoticeKey:'',
    setText:(id,text)=>{node(id).textContent=text;},
    // Display translation helpers of the host (pass-through, German).
    _mT:value=>value,_mDom(){}};
  vm.createContext(context);
  const bridge=source.slice(source.indexOf('  var flightPlanBridgeReadyUntil'),source.indexOf('  var cargoManagerOpen'));
  const setup=source.slice(source.indexOf('  function setupMissionActionBanner()'),source.indexOf('  function missionToolbarProjection('));
  const render=source.slice(source.indexOf('  // Toolbar entry for a dismissed World-Map planning banner.'),source.indexOf('  function updateMissionLiveFields('));
  vm.runInContext(bridge+setup+render+'\nsetupMissionActionBanner();',context);
  banner._gaMissionActionModel={intent:'prepare_mission',kind:'intent',key:'m:planned',button:'Mission starten'};
  let resolveStart;
  const starts=[],exports=[];
  context.requestMissionIntent=intent=>{starts.push(intent);return new Promise(resolve=>{resolveStart=resolve;});};
  context.window.gaCockpitSessionClient={submitTool:async req=>{exports.push(req);return {ok:true,plan:{routeHash:'hash',navigationRevision:0}};}};
  function capability(data={}) {listeners.message({source:parent,data:{type:'ga-flightplan-capabilities',channel:'channel',host:'efb',ready:true,...data}});}
  return {context,banner,nodes,parent,listeners,posted,logs,starts,exports,capability,
    resolveStart:ok=>resolveStart(ok),flush:()=>new Promise(resolve=>setImmediate(resolve))};
}
test('extra buttons require a matching native parent/channel, expire and exist only on the first start banner',()=>{
  const h=harness();h.context.renderMissionActionBanner(h.context.missionSnapshot);
  assert.equal(h.nodes.gaFlightPlanStartActions.style.display,'none');
  h.listeners.message({source:{},data:{type:'ga-flightplan-capabilities',channel:'channel',host:'efb',ready:true}});
  assert.equal(h.nodes.gaFlightPlanStartActions.style.display,'none');
  h.capability({channel:'old'});assert.equal(h.nodes.gaFlightPlanStartActions.style.display,'none');
  h.listeners.message({source:null,origin:'https://evil.test',data:{type:'ga-flightplan-capabilities',channel:'channel',host:'efb',ready:true}});
  assert.equal(h.nodes.gaFlightPlanStartActions.style.display,'none');
  h.listeners.message({source:null,origin:'coui://html_ui',data:{type:'ga-flightplan-capabilities',channel:'channel',host:'toolbar',ready:true}});
  assert.equal(h.nodes.gaFlightPlanStartActions.style.display,'flex');
  h.capability();assert.equal(h.nodes.gaFlightPlanStartActions.style.display,'flex');
  h.banner._gaMissionActionModel.intent='start_mission';h.context.renderMissionActionBanner(h.context.missionSnapshot);
  assert.equal(h.nodes.gaFlightPlanStartActions.style.display,'none');
  h.banner._gaMissionActionModel.intent='prepare_mission';h.capability({ready:false});assert.equal(h.nodes.gaFlightPlanStartActions.style.display,'none');
});
test('plain start never exports; selected export waits for successful existing start without becoming a start gate',async()=>{
  const h=harness();h.capability();h.context.window.handleMissionStartBannerAction();
  assert.deepEqual(h.starts,['prepare_mission']);h.resolveStart(true);await h.flush();assert.equal(h.exports.length,0);
  h.context.window.handleMissionStartFlightPlanAction('avionics');assert.equal(h.exports.length,0);
  h.resolveStart(true);await h.flush();assert.equal(h.exports.length,1);
  assert.equal(h.exports[0].intent,'flightplan_export');assert.equal(h.posted[0].job.target,'avionics');
});
test('rejected start never exports and missing bridge after accepted start reports only an export error',async()=>{
  const h=harness();h.capability();h.context.window.handleMissionStartFlightPlanAction('msfs');h.resolveStart(false);await h.flush();assert.equal(h.exports.length,0);
  h.context.window.handleMissionStartFlightPlanAction('msfs');h.capability({ready:false});h.resolveStart(true);await h.flush();
  assert.equal(h.exports.length,0);assert.match(h.nodes.gaFlightPlanStatus.textContent,/unabhängig weiter/);
});
test('export failure is a status message and never replays start',async()=>{
  const h=harness();h.capability();h.context.window.gaCockpitSessionClient.submitTool=async()=>{throw new Error('offline');};
  h.context.window.handleMissionStartFlightPlanAction('msfs');h.resolveStart(true);await h.flush();
  assert.equal(h.starts.length,1);assert.match(h.nodes.gaFlightPlanStatus.textContent,/fehlgeschlagen/);
  assert.ok(h.logs.some(entry=>entry.includes('result')));
});
test('manual mission buttons use current route revision and never issue mission intents',async()=>{
  const h=harness();h.capability();h.context.mapSnapshot.routeEdit.revision=7;
  h.context.window.gaCockpitSessionClient.submitTool=async req=>{h.exports.push(req);return {ok:true,plan:{routeHash:'latest',navigationRevision:7}};};
  assert.match(h.context.flightPlanTransferMarkup(),/Flugplan an MSFS und Avionik senden/);
  await h.context.transferCurrentMissionFlightPlan('avionics');
  assert.equal(h.starts.length,0);assert.equal(h.exports[0].payload.navigationRevision,7);
  assert.equal(h.posted[0].job.plan.routeHash,'latest');assert.equal(h.posted[0].job.target,'avionics');
  assert.match(h.context.flightPlanTransferMarkup(),/disabled/);
  await h.context.transferCurrentMissionFlightPlan('msfs');assert.equal(h.exports.length,1);
});
test('manual actions disappear without a native bridge or active mission and closed missions cannot send',async()=>{
  const h=harness();assert.equal(h.context.flightPlanTransferMarkup(),'');
  h.capability();h.context.missionSnapshot.control.phase='closed';
  assert.equal(h.context.flightPlanTransferMarkup(),'');await h.context.transferCurrentMissionFlightPlan('msfs');assert.equal(h.exports.length,0);
  h.context.missionSnapshot.control.phase='active';h.context.missionSnapshot.cloudPending=true;
  assert.equal(h.context.flightPlanTransferMarkup(),'');
});
test('manual response for a changed route is rejected before simulator writes; failed export remains retryable',async()=>{
  const h=harness();h.capability();
  h.context.window.gaCockpitSessionClient.submitTool=async()=>{h.context.mapSnapshot.routeEdit.revision=1;return {ok:true,plan:{routeHash:'old',navigationRevision:0}};};
  assert.equal(await h.context.transferCurrentMissionFlightPlan('msfs'),false);assert.equal(h.posted.length,0);
  assert.match(h.nodes.gaFlightPlanStatus.textContent,/fehlgeschlagen/);assert.doesNotMatch(h.context.flightPlanTransferMarkup(),/disabled/);
  h.context.window.gaCockpitSessionClient.submitTool=async()=>{throw Error('offline');};
  assert.equal(await h.context.transferCurrentMissionFlightPlan('msfs'),false);assert.equal(h.starts.length,0);
});
function worldMapHarness() {
 const h=harness();h.context.missionSnapshot={missionId:'m',available:true,control:{executionAuthority:'tracker',missionId:'m',runId:'r',phase:'planned',startReadiness:{worldReady:false,ready:false,cameraState:12,observedAt:Date.now()}}};
 h.capability({atcReady:true});return h;
}
test('World Map menu offers pure ATC planning and never begins the mission',async()=>{
 const h=worldMapHarness();h.context.renderMissionActionBanner(h.context.missionSnapshot);
 assert.equal(h.banner._gaMissionActionModel.kind,'flightplan');assert.equal(h.nodes.gaFlightPlanStartActions.style.display,'none');
 await h.context.window.handleMissionStartBannerAction();assert.equal(h.starts.length,0);assert.equal(h.exports.length,1);assert.equal(h.posted[0].job.target,'atc');
});
test('planning action requires fresh menu state, verified ATC support, and the selected cloud mission',()=>{
 const h=worldMapHarness();assert.ok(h.context.preflightPlanningModel(h.context.missionSnapshot));
 h.capability({atcReady:false});assert.equal(h.context.preflightPlanningModel(h.context.missionSnapshot),null);h.capability({atcReady:true});
 for(const patch of [{worldReady:true},{cameraState:2},{observedAt:Date.now()-6000}]){
  const current=h.context.missionSnapshot.control.startReadiness;h.context.missionSnapshot.control.startReadiness={...current,...patch};
  assert.equal(h.context.preflightPlanningModel(h.context.missionSnapshot),null);h.context.missionSnapshot.control.startReadiness=current;
 }
 h.context.missionSnapshot.authoritySnapshot={cloudMissionControl:{status:'active',missionId:'other'}};
 assert.equal(h.context.preflightPlanningModel(h.context.missionSnapshot),null);
});
test('leaving World Map before export reply cannot submit ATC route',async()=>{
 const h=worldMapHarness();h.context.window.gaCockpitSessionClient.submitTool=async()=>{
  h.context.missionSnapshot.control.startReadiness={worldReady:true,ready:true,cameraState:2,observedAt:Date.now()};return{ok:true,plan:{routeHash:'hash',navigationRevision:0}};};
 assert.equal(await h.context.transferCurrentMissionFlightPlan('atc'),false);assert.equal(h.posted.length,0);assert.equal(h.starts.length,0);
});
test('ATC is never accepted as a combined mission-start/export action',()=>{
 const h=harness();h.capability({atcReady:true});h.context.window.handleMissionStartFlightPlanAction('atc');assert.equal(h.starts.length,0);assert.equal(h.exports.length,0);
});

test('planning banner stays disabled through stale telemetry and expired bridge leases without permitting writes',async()=>{
 const h=worldMapHarness();let at=Date.now();h.context.Date={now:()=>at};
 h.context.renderMissionActionBanner(h.context.missionSnapshot);assert.equal(h.banner.style.display,'flex');
 at+=6000;h.context.renderMissionActionBanner(h.context.missionSnapshot);
 assert.equal(h.banner.style.display,'flex');assert.equal(h.banner._gaMissionActionModel.kind,'wait');
 assert.equal(h.nodes.missionStartBannerBtn.disabled,true);
 assert.equal(await h.context.transferCurrentMissionFlightPlan('atc'),false);assert.equal(h.exports.length,0);
 h.capability({atcReady:false});h.context.renderMissionActionBanner(h.context.missionSnapshot);
 assert.equal(h.banner._gaMissionActionModel.kind,'wait');assert.equal(h.banner.style.display,'flex');
 h.context.missionSnapshot.control.startReadiness.observedAt=at;h.capability({atcReady:true});
 assert.equal(h.banner._gaMissionActionModel.kind,'flightplan');assert.equal(h.nodes.missionStartBannerBtn.disabled,false);
 h.context.missionSnapshot.authoritySnapshot={cloudMissionControl:{status:'active',missionId:'other'}};
 assert.equal(h.context.preflightPlanningModel(h.context.missionSnapshot,true),null);
 h.context.missionSnapshot.control.phase='closed';assert.equal(h.context.preflightPlanningModel(h.context.missionSnapshot,true),null);
});

test('an old start model becomes a disabled wait without retaining its intent',()=>{
 const h=harness();h.context.missionSnapshot.control.startReadiness={ready:true,observedAt:Date.now()-6500,cameraState:2};
 h.context.renderMissionActionBanner(h.context.missionSnapshot);
 assert.equal(h.banner.style.display,'flex');assert.equal(h.banner._gaMissionActionModel.kind,'wait');
 assert.equal(h.banner._gaMissionActionModel.intent,'');assert.equal(h.nodes.missionStartBannerBtn.disabled,true);
 h.context.window.handleMissionStartBannerAction();assert.equal(h.starts.length,0);
});
test('a route changed by the simulator ATC says so and recommends the avionics start for this run',()=>{
  const h=harness();h.capability({atcReady:true});
  h.context.flightPlanJobs.j1={timer:0,routeHash:'hash',missionId:'m',runId:'r',navigationRevision:0,trigger:'manual'};
  h.listeners.message({source:h.parent,data:{type:'ga-flightplan-result',channel:'channel',result:{jobId:'j1',routeHash:'hash',msfs:'confirmed',atc:'unconfirmed',avionics:'not_requested',error:'flightplan_atc_readback_mismatch',ok:false}}});
  assert.match(h.nodes.gaFlightPlanStatus.textContent,/Flugsicherung des Simulators hat die Route nicht vollständig übernommen/);
  assert.match(h.nodes.gaFlightPlanStatus.textContent,/Avionik senden/);
  assert.equal(h.context.atcRouteChangedRun,'r');
});
test('an airport the simulator ATC did not take over is named and the send stays available',()=>{
  const h=harness();h.capability({atcReady:true});
  h.context.flightPlanJobs.j1={timer:0,routeHash:'hash',missionId:'m',runId:'r',navigationRevision:0,trigger:'manual',planningKey:'k'};
  h.listeners.message({source:h.parent,data:{type:'ga-flightplan-result',channel:'channel',result:{jobId:'j1',routeHash:'hash',msfs:'confirmed',atc:'unconfirmed',avionics:'not_requested',
    error:'flightplan_atc_airports_mismatch',atcAirports:{missing:['destination'],departure:'EDTW',destination:'EDTO'},ok:false}}});
  assert.match(h.nodes.gaFlightPlanStatus.textContent,/Zielflugplatz EDTO/);
  assert.doesNotMatch(h.nodes.gaFlightPlanStatus.textContent,/Startplatz/);
  assert.notEqual(h.context.planningTransferredKey,'k');assert.equal(h.context.atcRouteChangedRun,'r');
});
test('own aircraft icon: mission manifest aircraft first, otherwise the main-menu preset',()=>{
  const h=harness();
  h.context.aircraftIconData={presets:{'PA-24':{name:'Comanche',icon:{custom:true,kind:'single'}},R44:{name:'Heli',icon:{custom:true,kind:'heli'}}},selected:'R44'};
  assert.equal(h.context.window.gaActivePlaneIconProfile().id,'R44');
  h.context.missionSnapshot={control:{missionId:'m',runId:'r',phase:'enroute'},mission:{manifest:{aircraftSlot:'PA-24'}}};
  assert.equal(h.context.window.gaActivePlaneIconProfile().icon.kind,'single');
  h.context.missionSnapshot.control.phase='closed';
  assert.equal(h.context.window.gaActivePlaneIconProfile().id,'R44');
  h.context.missionSnapshot={control:{missionId:'m',runId:'r',phase:'enroute'},mission:{manifest:{aircraftSlot:'UNKNOWN'}}};
  assert.equal(h.context.window.gaActivePlaneIconProfile().id,'R44','unknown mission aircraft falls back to the menu preset');
});
function freeHarness() {
  const h=harness();
  h.context.missionSnapshot={control:null};
  h.context.mapSnapshot={missionId:'',routeEdit:{id:'nav-1',revision:3},route:{waypoints:[{lat:48.36,lng:7.83,name:'EDTL'},{lat:48.45,lng:7.92,name:'EDTO'}]}};
  h.context.fetchJson=async()=>({});h.context.renderMapPayload=()=>{};h.context.safePayload=value=>value;
  const fetched=result=>h.listeners.message({source:h.parent,data:{type:'ga-flightplan-fetched',channel:'channel',result}});
  return {...h,fetched};
}
const importPlan={schema:'ga.flightplan-import.v1',source:'efb',departureIcao:'EDTL',destinationIcao:'EDTO',cruiseAltitudeFt:4500,
  points:[{lat:48.3693,lon:7.8277,name:'EDTL',icao:'EDTL'},{lat:49,lon:8.3,name:'KRH <b>',icao:''},{lat:48.45,lon:7.92,name:'EDTO',icao:'EDTO'}]};
test('without a mission the free route can be sent; fetch buttons need a package with the fetch capability',async()=>{
  const h=freeHarness();h.capability({atcReady:true});
  let markup=h.context.flightPlanTransferMarkup();
  assert.match(markup,/Flugplan an MSFS senden/);assert.match(markup,/Flugplan an Flugsicherung senden/);assert.doesNotMatch(markup,/holen/);
  h.context.window.gaCockpitSessionClient.submitTool=async req=>{h.exports.push(req);return {ok:true,plan:{routeHash:'free',navigationRevision:3,free:true}};};
  assert.equal(await h.context.transferCurrentMissionFlightPlan('avionics'),true);
  assert.equal(JSON.stringify(h.exports[0].payload),JSON.stringify({free:true,routeId:'nav-1',navigationRevision:3}));assert.equal(h.starts.length,0);
  assert.equal(h.posted.at(-1).type,'ga-flightplan-send');assert.equal(h.posted.at(-1).job.target,'avionics');
  const jobId=h.posted.at(-1).job.jobId;
  h.listeners.message({source:h.parent,data:{type:'ga-flightplan-result',channel:'channel',result:{jobId,routeHash:'free',ok:true,msfs:'confirmed',avionics:'sent',atc:'not_requested'}}});
  assert.equal(h.nodes.gaFlightPlanStatus.textContent,'Flugplan an MSFS übertragen und an Avionik gesendet.');
  h.capability({fetch:true,avionicsFetch:true,atcReady:true});markup=h.context.flightPlanTransferMarkup();
  assert.match(markup,/Flugplan aus EFB-Planung holen/);assert.match(markup,/Flugplan von Flugsicherung holen/);assert.match(markup,/Flugplan aus Avionik holen/);
});
test('a free send survives banner renders without a mission and ends when a mission starts (28.12.2026)',async()=>{
  const h=freeHarness();h.capability({atcReady:true});
  h.context.window.gaCockpitSessionClient.submitTool=async()=>({ok:true,plan:{routeHash:'free',navigationRevision:3,free:true}});
  assert.equal(await h.context.transferCurrentMissionFlightPlan('msfs'),true);
  const jobId=h.posted.at(-1).job.jobId;
  h.context.renderMissionActionBanner(h.context.missionSnapshot);
  assert.ok(h.context.flightPlanJobs[jobId]);assert.equal(h.posted.some(m=>m.type==='ga-flightplan-cancel'),false);
  h.context.missionSnapshot={control:{missionId:'m',runId:'r',phase:'planned'}};
  h.context.renderMissionActionBanner(h.context.missionSnapshot);
  assert.equal(h.context.flightPlanJobs[jobId],undefined);assert.equal(h.posted.at(-1).type,'ga-flightplan-cancel');
});
test('a fetched route is previewed escaped and replaces the free route only after confirmation',async()=>{
  const h=freeHarness();h.capability({fetch:true});
  assert.equal(await h.context.fetchSimulatorFlightPlan('efb'),true);
  const request=h.posted.at(-1);assert.equal(request.type,'ga-flightplan-fetch');assert.equal(request.job.source,'efb');
  assert.equal(await h.context.fetchSimulatorFlightPlan('atc'),false,'one fetch at a time');
  h.fetched({jobId:request.job.jobId,source:'efb',ok:true,plan:importPlan,warnings:['procedure_skipped:STAR BADSO1A']});
  const markup=h.context.flightPlanTransferMarkup();
  assert.match(markup,/Route aus EFB-Planung/);assert.match(markup,/EDTL → EDTO, 3 Punkte, 4500 ft/);
  assert.match(markup,/KRH &lt;b&gt;/);assert.doesNotMatch(markup,/KRH <b>/);assert.match(markup,/Verfahren nicht übernommen: STAR BADSO1A/);
  h.context.window.gaCockpitSessionClient.submitTool=async req=>{h.exports.push(req);return {ok:true};};
  assert.equal(await h.context.decideFlightPlanImport('adopt'),true);
  const adopt=h.exports.at(-1);assert.equal(adopt.intent,'navigation_adopt');assert.equal(adopt.expectedRevision,3);
  assert.equal(adopt.payload.routeId,'nav-1');assert.equal(adopt.payload.points[1].lng,8.3);assert.equal(adopt.payload.points[0].icao,'EDTL');
  assert.match(h.nodes.gaFlightPlanStatus.textContent,/übernommen: 3 Punkte/);
  assert.doesNotMatch(h.context.flightPlanTransferMarkup(),/Route übernehmen/);
});
test('discarding keeps the route; errors and an active mission never touch the navigation route',async()=>{
  const h=freeHarness();h.capability({fetch:true});
  await h.context.fetchSimulatorFlightPlan('efb');
  h.fetched({jobId:h.posted.at(-1).job.jobId,source:'efb',ok:true,plan:importPlan,warnings:[]});
  assert.equal(await h.context.decideFlightPlanImport('discard'),true);assert.equal(h.exports.length,0);
  await h.context.fetchSimulatorFlightPlan('avionics');
  h.fetched({jobId:h.posted.at(-1).job.jobId,source:'avionics',ok:false,error:'flightplan_avionics_no_reply'});
  assert.equal(h.nodes.gaFlightPlanStatus.textContent,'Die Avionik dieses Flugzeugs gibt ihren Flugplan nicht heraus.');
  h.context.missionSnapshot={control:{missionId:'m',runId:'r',phase:'active'}};
  assert.equal(await h.context.fetchSimulatorFlightPlan('efb'),false);
  assert.match(h.nodes.gaFlightPlanStatus.textContent,/Während einer Mission/);
  assert.equal(h.exports.length,0);
});

// Real chain of the 26.12.2026 report: avionics reply -> bridge without facility database -> host.
const bridgeCore=require('./efb-app/flightplan-bridge-core');
const icaoOf=(ident,type='A')=>({__Type:'JS_ICAO',type:ident?type:'',region:'',airport:'',ident});
const latLonLeg=(lat,lon,name='')=>({fixIcao:icaoOf(''),hasLatLon:true,lat,lon,name});
const fixLeg=(ident,type='A')=>({fixIcao:icaoOf(ident,type),hasLatLon:false,lat:0,lon:0,name:''});
const avionicsRoute=(dep,dest,enroute)=>({__Type:'JS_FlightPlanRoute',departureAirport:icaoOf(dep),destinationAirport:icaoOf(dest),enroute,isVfr:true,cruiseAltitude:null});
const AIRPORTS={EDTL:{lat:48.3693,lon:7.8277},EDTO:{lat:48.4495,lon:7.924},EDTF:{lat:48.0226,lon:7.8336}};
async function fetchAvionics(route,{resolveFacility,airports=AIRPORTS}={}) {
  const bridge=bridgeCore.create({getManager:async()=>({readAvionicsRoute:async()=>({route,via:'sync'})}),resolveFacility});
  const h=freeHarness();h.capability({fetch:true,avionicsFetch:true});
  const asked=[];h.context.window.gaAirportsByIcao=async idents=>{asked.push(...idents);return Object.fromEntries(idents.filter(id=>airports[id]).map(id=>[id,airports[id]]));};
  await h.context.fetchSimulatorFlightPlan('avionics');
  const native=await bridge.fetchRoute({jobId:h.posted.at(-1).job.jobId,source:'avionics'});
  h.fetched(native);await new Promise(resolve=>setImmediate(resolve));
  return {h,native,asked,plan:h.context.flightPlanImport&&JSON.parse(JSON.stringify(h.context.flightPlanImport)),markup:h.context.flightPlanTransferMarkup()};
}
const names=plan=>plan.plan.points.map(point=>point.name);

test('an avionics plan keeps start, airports on the way and destination without a facility database',async()=>{
  const route=avionicsRoute('EDTL','EDTF',[fixLeg('EDTO'),latLonLeg(48.3,7.9),latLonLeg(48.2,7.95)]);
  const r=await fetchAvionics(route);
  assert.deepEqual(r.native.plan.points.map(p=>p.name),['WP2','WP3'],'the bridge alone loses every airport');
  assert.deepEqual(names(r.plan),['EDTL','EDTO','WP2','WP3','EDTF']);
  assert.equal(r.plan.plan.departureIcao,'EDTL');assert.equal(r.plan.plan.points[0].icao,'EDTL');assert.deepEqual(r.plan.warnings,[]);
  assert.match(r.markup,/EDTL → EDTF, 5 Punkte/);assert.doesNotMatch(r.markup,/nicht gefunden|nicht verfügbar/);
});
test('a training circuit starts and ends at the same airfield',async()=>{
  const r=await fetchAvionics(avionicsRoute('EDTL','EDTL',[latLonLeg(48.3,7.9),latLonLeg(48.2,7.95)]));
  assert.deepEqual(names(r.plan),['EDTL','WP1','WP2','EDTL']);
});
test('a plan of airports only is no longer rejected as unresolvable',async()=>{
  const r=await fetchAvionics(avionicsRoute('EDTL','EDTF',[]));
  assert.equal(r.native.ok,false);assert.deepEqual(names(r.plan),['EDTL','EDTF']);
});
test('unknown fixes and own user waypoints stay a warning and are never placed by guess',async()=>{
  const r=await fetchAvionics(avionicsRoute('EDTL','EDXX',[fixLeg('KRH','V'),fixLeg('WP01','U'),latLonLeg(48.2,7.95)]),{airports:{...AIRPORTS,WP01:{lat:1,lon:1}}});
  assert.deepEqual(names(r.plan),['EDTL','WP3']);assert.ok(!r.asked.includes('WP01'));
  assert.match(r.markup,/Punkt nicht gefunden: KRH/);assert.match(r.markup,/Flugplatz nicht gefunden: EDXX/);
});
test('a plan without a start says so; a resolved plan and a failed lookup stay as read',async()=>{
  const missing=await fetchAvionics(avionicsRoute('','EDTF',[latLonLeg(48.3,7.9),latLonLeg(48.2,7.95)]));
  assert.deepEqual(names(missing.plan),['WP1','WP2','EDTF']);assert.match(missing.markup,/Kein Startplatz im geholten Flugplan/);
  const known=await fetchAvionics(avionicsRoute('EDTL','EDTF',[latLonLeg(48.3,7.9)]),{resolveFacility:async icao=>AIRPORTS[icao.ident]});
  assert.deepEqual(names(known.plan),['EDTL','WP1','EDTF']);assert.deepEqual(known.asked,[]);
  const none=await fetchAvionics(avionicsRoute('EDTL','EDTF',[latLonLeg(48.3,7.9),latLonLeg(48.2,7.95)]),{airports:{}});
  assert.deepEqual(names(none.plan),['WP1','WP2']);assert.match(none.markup,/Flugplatz nicht gefunden: EDTL/);
});
test('routes with more than 16 legs still get start and destination back',async()=>{
  const legs=Array.from({length:20},(_,i)=>latLonLeg(48+i/100,8));
  const r=await fetchAvionics(avionicsRoute('EDTL','EDTF',legs));
  assert.equal(r.plan.plan.points.length,22);assert.equal(names(r.plan)[0],'EDTL');assert.equal(names(r.plan).at(-1),'EDTF');
});
