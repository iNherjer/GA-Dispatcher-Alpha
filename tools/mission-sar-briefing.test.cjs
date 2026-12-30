'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const core=require('../mission-sar-briefing-core.js'),search=require('../mission-sar-search-core.js');
const c={id:'x',target:{name:'Suchraum',lat:48,lon:8},allowedIncidents:['road_vehicle'],targetFacts:[],environmentFacts:[{id:'sar-way/1',fact:'Straße A'}]};
const idea={targetId:'x',targetName:'Suchraum',incident:'road_vehicle',alarm:'Überfälliges Fahrzeug',lastContact:'Telefonat bei Straße A',uncertainty:'Aufenthalt unbekannt',searchFocus:'Fahrzeug suchen',person:{name:'Mia',role:'SAR-Beobachterin',gender:'female'},factIds:['sar-way/1']};
test('technical identities and factual references are validated without rewriting narrative',()=>{assert.deepEqual(core.validateIdea(idea,c),{...idea,person:{...idea.person,personality:'ruhig, klar, aufmerksam'}});assert.throws(()=>core.validateIdea({...idea,factIds:['unbekannt']},c));assert.throws(()=>core.validateIdea({...idea,targetId:'wrong'},c));assert.throws(()=>core.validateIdea({...idea,person:{...idea.person,gender:'weiblich'}},c));assert.match(core.ideaPrompt([c],[]),/MITFLIEGENDEN/);assert.match(core.voiceContext({schema:core.VERSION,idea}),/ausschließlich der Tracker/);});
test('no-contact composer emits no scene; unsuitable incident or road reference cannot silently place props',async()=>{const w={MissionSarBriefingCore:core,MissionSarSceneCore:require('../mission-sar-scene-core.js')};const env={window:w};vm.runInNewContext(fs.readFileSync(require.resolve('../mission-sar-briefing-browser.js'),'utf8'),env);const md={sarBriefing:{schema:core.VERSION,idea},sarScenario:{schema:'sar-search.v2',center:c.target,radiusNm:1.5,minSearchSec:180,maxSearchSec:600,truth:'no_contact',pending:true}};const geo={sarCandidates:[{incident:'road_vehicle'}],roads:[]};const result=await w.MissionSarBriefingBrowser.composeScene({missionData:md,missionContract:{},geometry:geo,compose:()=>{throw Error('No composer for no contact');}});assert.equal(result.targetScene.kind,'none');assert.equal(result.sarScenario.pending,false);assert.equal(search.validate(result.sarScenario),null);md.sarScenario.truth='incident';await assert.rejects(()=>w.MissionSarBriefingBrowser.composeScene({missionData:md,missionContract:{},geometry:geo}),/Straßenbezug/);});

test('accepted composer location, heading and elevation are retained exactly in the App scene command anchor',async()=>{
 const sc=require('../mission-sar-scene-core.js'),point={x:0,y:700},geo={origin:c.target,radiusM:2200,status:'mapped',shapes:[{type:'meadow',closed:true,blocked:false,points:[{x:-2000,y:-2000},{x:2000,y:-2000},{x:2000,y:2000},{x:-2000,y:2000},{x:-2000,y:-2000}]},{type:'road',closed:false,blocked:true,buffer:7,points:[{x:-2000,y:677},{x:2000,y:677}]}],roads:[{id:'way/1',name:'Straße A',widthM:10,points:[{x:-2000,y:677},{x:2000,y:677}]}],sarCandidates:[{...point,incident:'road_vehicle',roadId:'way/1'}]};
 const w={MissionSarBriefingCore:core,MissionSarSceneCore:sc},env={window:w};vm.runInNewContext(fs.readFileSync(require.resolve('../mission-sar-briefing-browser.js'),'utf8'),env);
 const result=await w.MissionSarBriefingBrowser.composeScene({missionData:{sarBriefing:{schema:core.VERSION,idea},sarScenario:{schema:'sar-search.v2',center:c.target,radiusNm:1.5,minSearchSec:180,maxSearchSec:600,truth:'incident',pending:true}},missionContract:{poiScenePlacementVersion:'poi-placement.v3'},geometry:geo,compose:async packet=>{assert.equal(packet.missionContract.poiScenePlacementVersion,undefined);assert.equal(packet.missionData.sarSearchScene.outputContract.primaryFeature,'road_vehicles');return {debug:{aiRaw:{targetScene:{kind:'road_incident',requirements:[{feature:'road_vehicles',count:1,forwardM:point.y,rightM:point.x}]}}}};},terrain:async()=>0});
 assert.equal(result.sarScenario.source.altFt,0);assert.equal(result.sarScenario.source.lon,c.target.lon);assert.equal(result.targetScene.heading,0);
 const {extractOriginalFunction}=await import('./extract-original-function.mjs');const environment=vm.createContext({currentMissionData:{sarScenario:{...result.sarScenario,scenePlan:result.targetScene},poiTerrainFt:1500}});vm.runInContext(extractOriginalFunction(fs.readFileSync(require.resolve('../sync.js'),'utf8'),'_missionTargetScenePoint'),environment);const anchor=environment._missionTargetScenePoint();assert.equal(anchor.altFt,0);assert.equal(anchor.hdg,0);assert.equal(anchor.lat,c.target.lat);
});

test('acceptance persists the private scene in the contract while keeping ordinary scene previews undisclosed',async()=>{
 const {extractOriginalFunction}=await import('./extract-original-function.mjs');
 const scenario={schema:'sar-search.v2',pending:false,truth:'incident',source:{lat:48,lon:8}},scene={kind:'sar_land',requirements:[{feature:'missing_person',forwardM:500,rightM:0}]};
 const md={sarBriefing:{schema:core.VERSION},missionContract:{taskDomain:'search_and_rescue'},isPOI:true};
 const w={MissionSarBriefingCore:{owns:()=>true},activePassenger:{},gaMissionSceneDebugRecordAi:()=>{}};
 const noop=()=>{},env=vm.createContext({window:w,currentMissionData:md,localStorage:{setItem:noop,getItem:()=>null},enrichMissionTruthWithScene:x=>x,buildMissionTruth:()=>({}),sanitizeMissionSceneIntentSpec:x=>x,storeActiveMissionContractSafely:noop,saveMissionState:noop,updateMissionAcceptanceUi:noop,refreshMissionPoiChainOverlaySoon:noop});
 vm.runInContext(extractOriginalFunction(fs.readFileSync(require.resolve('../app.js'),'utf8'),'applyMissionTargetSceneComposition'),env);
 assert.equal(env.applyMissionTargetSceneComposition({sarScenario:scenario,targetScene:scene}),true);
 assert.equal(md.targetScene.kind,'none');assert.equal(md.missionContract.targetScene.kind,'none');assert.equal(md.missionContract.sarScenario,md.sarScenario);assert.equal(md.sarScenario.scenePlan,scene);assert.equal(w.activeMissionContract.sarScenario.pending,false);
});

test('writer receives separate identities for unnamed pilot, named observer and missing person',()=>{
 for(const gender of ['male','female']){const person={name:gender==='male'?'Lukas Weber':'Lea Weber',gender,role:'Einsatzbeobachter'};const prompt=core.writerPrompt({...c,facts:[],coverage:[],supplements:[],limitations:[]},{...idea,person},{context:{},bindings:{}},[]);const roles=JSON.parse(prompt.split('PERSONENROLLEN=')[1].split('\n')[0]);assert.equal(roles.pilot.name,null);assert.equal(roles.observer.name,person.name);assert.equal(roles.observer.gender,gender);assert.notEqual(roles.missingPerson.identity,roles.observer.name);assert.match(prompt,/story ist ein sachliches Einsatzbriefing ohne Begrüßungsformel/);}
});
test('observer age from the generator is kept for the voice choice; invalid values are dropped, never fatal',()=>{
 assert.equal(core.validateIdea({...idea,person:{...idea.person,age:47}},c).person.age,47);
 assert.equal(core.validateIdea({...idea,person:{...idea.person,age:'52'}},c).person.age,52);
 assert.equal('age' in core.validateIdea({...idea,person:{...idea.person,age:'alt'}},c).person,false);
 assert.equal('age' in core.validateIdea({...idea,person:{...idea.person,age:3}},c).person,false);
 assert.match(core.ideaPrompt([c],[]),/person:\{name,role,gender,age,personality\}/);
});

function sarGroupEnv(candidates){
 const sc=require('../mission-sar-scene-core.js'),square=2100,geo={origin:c.target,radiusM:2200,status:'mapped',shapes:[{type:'meadow',closed:true,blocked:false,points:[{x:-square,y:-square},{x:square,y:-square},{x:square,y:square},{x:-square,y:square},{x:-square,y:-square}]},{type:'road',closed:false,blocked:true,buffer:7,points:[{x:-2000,y:677},{x:2000,y:677}]}],roads:[{id:'way/1',name:'Straße A',widthM:10,points:[{x:-2000,y:677},{x:2000,y:677}]}],sarCandidates:candidates.map(p=>({...p,incident:'road_vehicle',roadId:'way/1'}))};
 const w={MissionSarBriefingCore:core,MissionSarSceneCore:sc};vm.runInNewContext(fs.readFileSync(require.resolve('../mission-sar-briefing-browser.js'),'utf8'),{window:w});
 const run=terrain=>w.MissionSarBriefingBrowser.composeScene({missionData:{sarBriefing:{schema:core.VERSION,idea},sarScenario:{schema:'sar-search.v2',center:c.target,radiusNm:1.5,minSearchSec:180,maxSearchSec:600,truth:'incident',pending:true}},missionContract:{},geometry:geo,terrain,
  compose:async()=>({debug:{aiRaw:{targetScene:{kind:'road_incident',requirements:[{feature:'road_vehicles',count:1,forwardM:candidates[0].y,rightM:candidates[0].x}]}}}})});
 return {sc,geo,run};
}

test('SAR target gets a small checked group and up to two verified spare places with their own altitude',async()=>{
 const {sc,geo,run}=sarGroupEnv([{x:0,y:700},{x:100,y:700},{x:-700,y:700},{x:900,y:700},{x:1500,y:700}]);
 const result=await run(async(lat,lon)=>Math.round(1000+(lon-c.target.lon)*1e4)),items=result.targetScene.requirements,s=result.sarScenario;
 assert.deepEqual([...items.map(r=>r.feature)],['road_vehicles','missing_person','small_equipment']);
 for(const [i,r] of items.entries()){assert.equal(sc.candidateError({x:r.rightM,y:r.forwardM},'road_vehicle',geo),'');for(const o of items.slice(0,i)){const d=Math.hypot(r.forwardM-o.forwardM,r.rightM-o.rightM);assert.ok(d>=8&&d<=60);}}
 assert.equal(s.alternates.length,2);assert.equal(search.validate(s),null);
 const xs=[...s.alternates.map(p=>Math.round((p.lon-c.target.lon)*111320*Math.cos(c.target.lat*Math.PI/180)))];assert.deepEqual(xs,[-700,900],'100 m is too close to the main place');
 assert.notEqual(s.alternates[0].altFt,s.source.altFt);
});

test('spare places without altitude are dropped and never block the order',async()=>{
 let calls=0;const result=await sarGroupEnv([{x:0,y:700},{x:-700,y:700},{x:900,y:700}]).run(async()=>{if(++calls===1)return 900;if(calls===2)throw Error('offline');return null;});
 assert.equal(result.sarScenario.source.altFt,900);assert.equal(result.sarScenario.alternates,undefined);
});

test('a planned companion is kept, never doubled; the primary stays single',()=>{
 const sc=require('../mission-sar-scene-core.js'),{geo}=sarGroupEnv([{x:0,y:700}]);
 const group=sc.completeGroup({requirements:[{feature:'road_vehicles',count:1,forwardM:700,rightM:0},{feature:'missing_person',count:1,forwardM:700,rightM:15}]},'road_vehicle',geo).requirements.map(r=>r.feature);
 assert.deepEqual(group,['road_vehicles','missing_person','small_equipment']);
});

test('SAR items always end with confirmed base-sim models; the search model stays first choice',async()=>{
 const {extractOriginalFunction}=await import('./extract-original-function.mjs'),source=fs.readFileSync(require.resolve('../sync.js'),'utf8');
 const catalog={targetSceneFeatures:{missing_person:{label:'Person',primaryRole:'sar.person_target',roles:['sar.person_target']}}},merge=(roles,fallback=[])=>[...new Set([...(roles[0]==='sar.person_target'?['mmh_HikerRescue']:[]),...fallback])];
 const env=vm.createContext({window:{MISSION_SCENE_ASSETS:catalog,MissionSarSceneCore:require('../mission-sar-scene-core.js')},currentMissionData:{sarScenario:{schema:'sar-search.v2',pending:false,truth:'incident',scenePlan:{requirements:[{feature:'missing_person',forwardM:1,rightM:2}]}}},_sceneCatalogRoleMerge:merge,_scenePickTitle:pool=>pool[0],_missionTargetSceneItem:(kind,label,title,pool)=>({kind,title,pool})});
 vm.runInContext(extractOriginalFunction(source,'_missionTargetSceneItems'),env);
 const [item]=env._missionTargetSceneItems('sar_land');assert.equal(item.kind,'sar_missing_person_0');assert.equal(item.title,'mmh_HikerRescue');assert.ok(item.pool.includes('Tarmac_Male_Summer_Caucasian'));
});

// Fundort-Festlegung: Ein unpassender Vorschlag, eine ausgefallene KI oder eine fehlende Karte darf den Auftrag nicht aufhalten.
function placeCase({raw,compose,terrain=async()=>1000,reserve,geometry,truth='incident'}={}){
 const {sc,geo}=sarGroupEnv([{x:0,y:700},{x:-700,y:700},{x:900,y:700}]),w={MissionSarBriefingCore:core,MissionSarSceneCore:sc,MissionPoiBriefingSharedCore:{point:p=>p}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../mission-sar-briefing-browser.js'),'utf8'),{window:w,setTimeout,AbortSignal,fetch:async()=>{throw Error('offline');}});
 return {geo,run:()=>w.MissionSarBriefingBrowser.composeScene({missionData:{sarBriefing:{schema:core.VERSION,idea},sarScenario:{schema:'sar-search.v2',center:c.target,radiusNm:1.5,minSearchSec:180,maxSearchSec:600,truth,pending:true,...(reserve?{reserve}:{})}},missionContract:{},geometry:geometry===null?undefined:geo,terrain,compose:compose||(async()=>({debug:{aiRaw:raw}}))})};
}
const isCandidate=(geo,r)=>geo.sarCandidates.some(p=>p.x===r.rightM&&p.y===r.forwardM);
test('an item too close to the road is dropped and replaced; the planned place stays (rejected order of 30.12.2026)',async()=>{
 const {geo,run}=placeCase({raw:{targetScene:{kind:'road_incident',requirements:[{feature:'road_vehicles',role:'vehicle.van',count:1,forwardM:700,rightM:-700},{feature:'small_equipment',role:'cargo.small_box',count:1,forwardM:688,rightM:-700}]}}});
 const r=await run(),items=r.targetScene.requirements;assert.equal(r.debug.placedBy,'planner');assert.equal(r.debug.droppedItems,1);assert.equal(items[0].rightM,-700);assert.equal(items[0].role,'vehicle.van');
 assert.deepEqual([...items.map(i=>i.feature)],['road_vehicles','missing_person','small_equipment']);for(const i of items)assert.equal(require('../mission-sar-scene-core.js').candidateError({x:i.rightM,y:i.forwardM},'road_vehicle',geo),'');
});
test('a proposal beside the checked places snaps to the nearest one; unusable answers and a failing scene AI use a checked place',async()=>{
 const near=placeCase({raw:{targetScene:{kind:'road_incident',requirements:[{feature:'road_vehicles',count:3,forwardM:677,rightM:-650}]}}}),snapped=await near.run();
 assert.equal(snapped.debug.placedBy,'snapped');assert.equal(snapped.targetScene.requirements[0].rightM,-700);assert.equal(snapped.targetScene.requirements[0].count,1);
 for(const option of [{raw:null},{raw:{targetScene:{kind:'none',requirements:[]}}},{raw:{targetScene:{kind:'road_incident',requirements:[null,{feature:'tent',forwardM:'x'}]}}},{compose:async()=>{throw Error('timeout');}},{compose:async()=>({targetScene:{kind:'none'},debug:{error:'no key'}})}]){
  const {geo,run}=placeCase(option),r=await run();assert.equal(r.debug.placedBy,'code');assert.ok(isCandidate(geo,r.targetScene.requirements[0]));assert.equal(search.validate(r.sarScenario),null);
 }
});
test('a place without altitude gives way to another checked place',async()=>{
 const {run}=placeCase({raw:{targetScene:{kind:'road_incident',requirements:[{feature:'road_vehicles',count:1,forwardM:700,rightM:0}]}},terrain:async(lat,lon)=>Math.abs(lon-c.target.lon)<1e-6?null:900});
 const r=await run();assert.equal(r.sarScenario.source.altFt,900);assert.notEqual(r.targetScene.requirements[0].rightM,0);
});
test('without map or altitude service the reserve made with the order carries it; it never stays in the finished order',async()=>{
 const reserve={scene:{kind:'road_incident',requirements:[{feature:'road_vehicles',count:1,forwardM:700,rightM:0}],heading:0},source:{id:'sar-contact-1',lat:48.0063,lon:8,label:'x',altFt:777},alternates:[],reference:'Straße A',placedBy:'reserve',dropped:0,roads:[{name:'Straße A',points:[{x:0,y:677}]}]};
 for(const option of [{geometry:null},{terrain:async()=>null}]){const r=await placeCase({...option,reserve}).run();assert.equal(r.sarScenario.source.altFt,777);assert.equal(r.debug.placedBy,'reserve');assert.equal('reserve' in r.sarScenario,false);assert.equal(search.validate(r.sarScenario),null);}
 const none=await placeCase({geometry:null,reserve,truth:'no_contact'}).run();assert.equal(none.targetScene.kind,'none');assert.equal('reserve' in none.sarScenario,false);
 await assert.rejects(()=>placeCase({geometry:null}).run(),/nicht vollständig abrufbar/);await assert.rejects(()=>placeCase({terrain:async()=>null}).run(),/höhe fehlt/i);
});
test('missing people use our own figures, the patient included; other models stay behind them',()=>{
 const sc=require('../mission-sar-scene-core.js'),w={};
 for(const f of ['data/mission-person-assets.js','mission-person-figure-core.js','mission-ground-visual-core.js'])vm.runInNewContext(fs.readFileSync(require.resolve('../'+f),'utf8'),{window:w});
 const figures=w.MissionGroundVisualCore,pick=(gender,seed,primary='missing_person',season='summer')=>sc.ownTitles('missing_person',{primary,gender,season,seed,figures}),known=new Map(w.MISSION_PERSON_ASSETS.figures.map(f=>[f.title,f]));
 const men=new Set(),women=new Set();for(let i=0;i<40;i++){men.add(pick('male','s'+i)[0]);women.add(pick('female','s'+i,'missing_person',i%2?'winter':'summer')[0]);}
 assert.ok([...men].some(t=>known.get(t).uses.includes('patient')));assert.ok([...men].some(t=>known.get(t).look==='outdoor'&&!known.get(t).uses.includes('patient')));
 for(const t of women)assert.equal(known.get(t).gender,'female');assert.ok([...women].every(t=>known.get(t).look==='outdoor'));
 assert.deepEqual(pick('male','x'),pick('male','x'));assert.equal(sc.ownTitles('missing_person',{figures:null}).length,0);assert.equal(sc.ownTitles('road_vehicles',{figures}).length,0);
 const catalog=JSON.parse(fs.readFileSync(require.resolve('../homebase/assets/catalog.json'),'utf8')),text=JSON.stringify(catalog);
 for(const t of [...Object.values(sc.OWN_EQUIPMENT).flat(),sc.BASE_SIM_FALLBACK_TITLES.tent[0]])assert.ok(text.includes('"'+t+'"'),t);
});
test('every new order, with or without a target, carries a checked reserve; a slow map never blocks the briefing',async()=>{
 const {geo}=sarGroupEnv([{x:0,y:700},{x:-700,y:700},{x:900,y:700}]),sc={...require('../mission-sar-scene-core.js'),geometry:()=>geo};
 const make=async({fetch,random})=>{const math=Object.create(Math);math.random=random;const w={MissionSarBriefingCore:{...core,writerPrompt:()=>'',history:()=>[],mission:()=>({}),validateIdea:i=>i},MissionSarSceneCore:sc,MissionPoiBriefingSharedCore:{point:p=>p,samePoint:()=>true,prepareFlight:()=>({context:{},bindings:{}}),writerContext:()=>({bindings:{}}),resolveWeather:()=>({})},MissionCharterIdeasCore:{resolveReferences:x=>x}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../mission-sar-briefing-browser.js'),'utf8'),{window:w,Math:math,AbortSignal:{timeout:()=>null},setTimeout:(f,ms)=>setTimeout(f,Math.min(ms,20)),fetch,localStorage:{},getSelectedAiApiKey:()=>'',fetchGeminiJsonWithFallback:async()=>({parsed:{}}),fetchPoiTerrainElevationFt:async()=>1200});
  return (await w.MissionSarBriefingBrowser.story({start:{},dest:{},proposal:{schema:'sar-proposal.v2',start:{},context:c,idea}})).sarScenario;};
 const map=async()=>({ok:true,status:200,json:async()=>({elements:[]})});
 for(const [random,truth] of [[()=>0.1,'incident'],[()=>0.9,'no_contact']]){const s=await make({fetch:map,random});assert.equal(s.truth,truth);assert.equal(s.pending,true);assert.equal(s.source,undefined);assert.equal(s.reserve.source.altFt,1200);assert.equal(s.reserve.scene.requirements.length,3);assert.equal(s.reserve.alternates.length,2);}
 const slow=await make({fetch:()=>new Promise(()=>{}),random:()=>0.1});assert.equal(slow.pending,true);assert.equal('reserve' in slow,false);
});
test('the real scene list puts our figure and equipment first and keeps the previous models as fallback',async()=>{
 const {extractOriginalFunction}=await import('./extract-original-function.mjs'),source=fs.readFileSync(require.resolve('../sync.js'),'utf8'),w={};
 for(const f of ['data/mission-scene-assets.js','data/mission-person-assets.js','mission-person-figure-core.js','mission-ground-visual-core.js'])vm.runInNewContext(fs.readFileSync(require.resolve('../'+f),'utf8'),{window:w});
 w.MissionSarSceneCore=require('../mission-sar-scene-core.js');
 const items=on=>{const env=vm.createContext({window:w,MISSION_SCENE_ASSET_CATALOG:w.MISSION_SCENE_ASSETS.roles,currentMissionData:{sarBriefing:{idea:{soughtGender:'male'}},sarScenario:{schema:'sar-search.v2',pending:false,truth:'incident',scenePrimaryFeature:'missing_person',source:{lat:48,lon:8},search:{seed:'a'},scenePlan:{requirements:['missing_person','tent','small_equipment'].map((feature,i)=>({feature,forwardM:i*12,rightM:0}))}}},_missionPersonFiguresEnabled:()=>on,_missionScenePassengerSeason:()=>'winter',_scenePickTitle:pool=>pool[0],_missionTargetSceneItem:(kind,label,title,pool)=>({kind,title,pool})});
  for(const n of ['_sceneUniqueTitles','_sceneCatalogRoleMerge','_missionTargetSceneItems'])vm.runInContext(extractOriginalFunction(source,n),env);return env._missionTargetSceneItems('sar_land');};
 const [person,tent,gear]=items(true);assert.match(person.title,/^tw-pod-(patient|hiker)-m-/);assert.ok(person.pool.includes('mmh_HikerRescue')&&person.pool.includes('Tarmac_Male_Summer_Caucasian'));
 assert.match(tent.title,/Tent/);assert.match(gear.title,/Backpack|Daypack/);assert.ok(gear.pool.includes('Cardboard'));assert.equal(items(false)[0].title,'mmh_HikerRescue');
});
