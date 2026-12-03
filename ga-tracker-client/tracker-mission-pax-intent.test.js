'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const core=require('../mission-pax-intent-core.js');

const active={phase:'active',flags:{active:true},progress:{airborneSeen:true}};

test('flight state follows the existing phases and flags',()=>{
 assert.equal(core.flightState({phase:'boarding',flags:{},progress:{}}),'boarding');
 assert.equal(core.flightState({phase:'active',flags:{active:true},progress:{}}),'taxi_out');
 assert.equal(core.flightState(active,{onGround:false},{dArrivalNm:40}),'enroute');
 assert.equal(core.flightState(active,{onGround:false},{dArrivalNm:5}),'approach');
 assert.equal(core.flightState(active,{onGround:true},{dArrivalNm:0}),'landed');
 assert.equal(core.flightState({...active,flags:{active:true,farewellStarted:true}},{onGround:true}),'farewell');
});

test('questions fit the flight state, commands never get filtered',()=>{
 const allowed=['pax_eta','pax_wellbeing','pax_flight_review','training_repeat_instruction','fire_position'];
 const ids=state=>core.menu(allowed,state).map(entry=>entry.id);
 assert.deepEqual(ids('enroute'),['pax_eta','pax_wellbeing','fire_position','training_repeat_instruction']);
 assert.deepEqual(ids('landed'),['pax_wellbeing','pax_flight_review','fire_position','training_repeat_instruction']);
 assert.equal(core.fitsState('pax_eta','landed'),false);
 assert.equal(core.menu(['poi_report_found'],'enroute',{sarSearch:true})[0].label,'Sichtmeldung prüfen');
 assert.equal(core.menu(['fire_position'],'enroute')[0].kind,'command');
});

test('conversation questions need a passenger; POI skips destination questions',()=>{
 assert.deepEqual(core.conversationAvailable({hasPassenger:false}),[]);
 assert.deepEqual(core.conversationAvailable({hasPassenger:true}),core.CONVERSATION_INTENTS.slice());
 assert.deepEqual(core.conversationAvailable({hasPassenger:true,isPoi:true}),['pax_flight_mood','pax_flight_review']);
});

test('ETA answer uses remaining distance and ground speed, never invents a time',()=>{
 const ctx={hasPassenger:true,baseContext:'Rolle: Monteurin.',missionData:{dest:'EDTQ'}};
 const cue=core.render('pax_eta',ctx,{flightData:{gsKts:120},destination:{dArrivalNm:30}});
 assert.equal(cue.kind,'pax_query');
 assert.match(cue.prompt,/Restflugstrecke 30 NM, voraussichtlich etwa 15 Minuten/);
 assert.match(cue.fallbackText,/etwa 15 Minuten bis EDTQ/);
 const unknown=core.render('pax_eta',{hasPassenger:true},{flightData:{},destination:{}});
 assert.equal(unknown.prompt,null);
 assert.match(unknown.fallbackText,/nicht abschaetzen/);
 assert.equal(core.render('pax_wellbeing',ctx,{}),null,'existing questions stay in mission-pax-query-core');
});
