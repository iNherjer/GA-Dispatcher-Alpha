'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const table=require('./tracker-pax-answer-table.js');
const intentCore=require('../mission-pax-intent-core.js');

const ctx={baseContext:'Rolle: Monteurin auf dem Weg zur Baustelle.',toneHint:'',hasPassenger:true,isPoi:false};

test('prompt lists only available conversation questions and asks for JSON without example lines',()=>{
 const prompt=table.buildPrompt(ctx);
 for(const id of intentCore.CONVERSATION_INTENTS)assert.match(prompt,new RegExp(`"${id}"`));
 assert.match(prompt,/\{eta\}/);assert.match(prompt,/JSON/);
 assert.doesNotMatch(table.buildPrompt({...ctx,isPoi:true}),/pax_eta|pax_destination_plans/);
 assert.equal(table.buildPrompt({...ctx,baseContext:''}),'');
 assert.equal(table.buildPrompt({...ctx,hasPassenger:false}),'');
});

test('parse keeps valid short answers, demands {eta} for the ETA question, drops junk',()=>{
 const raw='```json\n'+JSON.stringify({pax_eta:['Noch {eta} bis {ziel}.','Bald da.'],pax_flight_mood:['Herrlich hier oben.','"Toll!"',{x:1}],
  pax_flight_review:['x'.repeat(300)],pax_destination_plans:['Ich {unbekannt} hier.'],extra:['nein']})+'\n```';
 const parsed=table.parse(raw,intentCore.CONVERSATION_INTENTS);
 assert.deepEqual(parsed,{pax_eta:['Noch {eta} bis {ziel}.'],pax_flight_mood:['Herrlich hier oben.','Toll!']});
 assert.equal(table.parse('kein json',['pax_eta']),null);
 assert.equal(table.parse('{"pax_eta":["ohne Platzhalter"]}',['pax_eta']),null);
});

test('fill needs a known ETA and names the destination',()=>{
 assert.equal(table.fill('Noch {eta} bis {ziel}.',{eta:'etwa 15 Minuten',ziel:'EDTQ'}),'Noch etwa 15 Minuten bis EDTQ.');
 assert.equal(table.fill('Noch {eta}.',{eta:''}),'');
});

test('one generation per run, variants rotate, failures fall back and retry later',async()=>{
 let calls=0,clock=0,reply={text:JSON.stringify({pax_eta:['A {eta}.','B {eta}.'],pax_flight_mood:['Schoen.']}),textModel:'m'};
 const service={generateText:async()=>{calls++;return reply;}};
 const t=table.createPaxAnswerTable({voiceService:service,now:()=>clock});
 assert.equal(t.pick('r1','pax_eta',{eta:'5 Minuten'}),'','nothing before the table is ready');
 await t.prepare('r1',ctx);t.prepare('r1',ctx);
 assert.equal(calls,1);
 assert.equal(t.pick('r1','pax_eta',{eta:'5 Minuten'}),'A 5 Minuten.');
 assert.equal(t.pick('r1','pax_eta',{eta:'4 Minuten'}),'B 4 Minuten.');
 assert.equal(t.pick('r1','pax_eta',{eta:'3 Minuten'}),'A 3 Minuten.');
 assert.equal(t.pick('r1','pax_eta',{eta:''}),'','unknown ETA keeps the live path');
 assert.equal(t.pick('r1','pax_flight_review',{}),'');
 assert.equal(t.pick('other','pax_flight_mood',{}),'','answers belong to their run');
 reply={text:'kaputt'};
 await t.prepare('r2',ctx);assert.equal(t.state().status,'failed');
 await t.prepare('r2',ctx);assert.equal(calls,2,'no immediate retry');
 clock+=5*60*1000;reply={text:'{"pax_flight_mood":["Gut."]}'};
 await t.prepare('r2',ctx);assert.equal(calls,3);assert.equal(t.pick('r2','pax_flight_mood'),'Gut.');
 assert.equal(table.createPaxAnswerTable({voiceService:{}}).prepare('r',ctx),null,'no text service, no table');
});

test('conversation cue carries answer key and slots for the tracker',()=>{
 const cue=intentCore.render('pax_eta',{...ctx,missionData:{dest:'EDTQ'}},{flightData:{gsKts:120},destination:{dArrivalNm:30}});
 assert.equal(cue.answerKey,'pax_eta');
 assert.deepEqual(cue.slots,{eta:'etwa 15 Minuten',ziel:'EDTQ'});
});

test('a rejected table result names its reason for the log (field test 13.12.2026)',()=>{
 const ids=['pax_eta','pax_flight_mood'];
 const reasons=['Gerne!','{"pax_eta": ["kaputt"','{"pax_eta": [kaputt]}','{"anderes":["x"]}','{"pax_eta":["ohne Platzhalter"]}',''].map(raw=>{const d={};table.parse(raw,ids,d);return d.reason;});
 assert.deepEqual(reasons,['no_json','unclosed','json_error','unknown_keys','filtered','empty']);
});

test('answer table requests structured output only for the available menu questions',async()=>{
 const {createTrackerVoiceService}=require('./tracker-voice-service');
 for(const provider of ['gemini','openai']){
  const requests=[];
  const text=JSON.stringify({pax_eta:['Noch {eta}.','In {eta}.']});
  const service=createTrackerVoiceService({provider,apiKey:'mock',audioCueDirectory:false,
   fetchRemote:async(url,init)=>{
    requests.push(JSON.parse(init.body));
    return {ok:true,status:200,json:async()=>provider==='gemini'
     ? {candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]}
     : {choices:[{message:{content:text}}]}};
   }});
  const answers=table.createPaxAnswerTable({voiceService:service});
  await answers.prepare('test-run',ctx);
  assert.equal(answers.pick('test-run','pax_eta',{eta:'5 Minuten'}),'Noch 5 Minuten.');
  assert.equal(requests.length,1);
  if(provider==='gemini'){
   const config=requests[0].generationConfig;
   assert.equal(config.response_mime_type,'application/json');
   assert.deepEqual(config.responseSchema.required,table.intentsFor(ctx));
   assert.deepEqual(Object.keys(config.responseSchema.properties),table.intentsFor(ctx));
   assert.deepEqual(config.responseSchema.properties.pax_eta,{type:'ARRAY',items:{type:'STRING'},minItems:2,maxItems:2});
  }else assert.equal(requests[0].response_format.type,'json_object');
  await service.generateText({prompt:'Test'});
  assert.equal(requests[1].generationConfig?.responseSchema,undefined);
  assert.equal(requests[1].response_format,undefined);
  if(provider==='gemini')assert.equal(requests[1].generationConfig.response_mime_type,'text/plain');
 }
});
