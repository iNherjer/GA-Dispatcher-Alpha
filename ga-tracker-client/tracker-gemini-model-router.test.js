'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createGeminiModelRouter,normalizeGeminiPlan,normalizeSttPin,FALLBACK_HOLD_MS}=require('./tracker-gemini-model-router.js');
const {createTrackerVoiceService}=require('./tracker-voice-service.js');

const PAX=['gemini-3.8-flash','gemini-3-flash-preview','gemini-3.6-flash','gemini-3.5-flash-lite'];

test('plan decides who goes first: paid keeps 3.8 Flash, paid_lite and free put Flash-Lite first for the intercom',()=>{
 assert.equal(normalizeGeminiPlan('FREE'),'free');assert.equal(normalizeGeminiPlan('x'),'paid');
 const router=createGeminiModelRouter({plan:'paid'});
 assert.deepEqual(router.order(PAX,'pax'),PAX);
 assert.deepEqual(router.order(PAX,'other'),PAX);
 router.setPlan('paid_lite');
 assert.deepEqual(router.order(PAX,'pax')[0],'gemini-3.5-flash-lite');
 assert.deepEqual(router.order(PAX,'other'),PAX,'boarding and stories keep their order');
 const stt=[{model:'gemini-3-flash-preview'},{model:'gemini-3.5-flash-lite'},{model:'gemini-3.8-flash'}];
 assert.equal(router.order(stt,'stt',e=>e.model)[0].model,'gemini-3-flash-preview','paid_lite keeps the fast recognition');
 router.setPlan('free');
 assert.equal(router.order(stt,'stt',e=>e.model)[0].model,'gemini-3.5-flash-lite');
});

test('a model that fails with 429, 5xx or a timeout stays at the back for the rest of the flight',()=>{
 let clock=0;const logs=[];
 const router=createGeminiModelRouter({plan:'paid',now:()=>clock,log:l=>logs.push(l)});
 router.report('gemini-3.8-flash','503',1200,'pax');
 assert.deepEqual(router.order(PAX,'pax'),['gemini-3-flash-preview','gemini-3.6-flash','gemini-3.5-flash-lite','gemini-3.8-flash']);
 assert.deepEqual(router.order(PAX,'other').slice(-1),['gemini-3.8-flash'],'shared with every use of the same model');
 router.report('gemini-3-flash-preview','400',100,'pax');
 assert.equal(router.order(PAX,'pax')[0],'gemini-3-flash-preview','a bad request is not a quota or capacity problem');
 router.report('gemini-3-flash-preview','timeout',10000,'pax');
 assert.equal(router.order(PAX,'pax')[0],'gemini-3.6-flash');
 assert.match(logs.join('\n'),/PAX_TEXT model=gemini-3.8-flash status=503 ms=1200/);
 assert.match(logs.join('\n'),/VOICE_MODEL_FALLBACK model=gemini-3.8-flash reason=503 plan=paid hold=session/);
 router.report('gemini-3.6-flash','200',900,'other');
 assert.doesNotMatch(logs.join('\n'),/VOICE_TEXT_ATTEMPT model=gemini-3.6-flash status=200/,'successful background texts stay quiet');
 clock+=FALLBACK_HOLD_MS+1;
 assert.deepEqual(router.order(PAX,'pax'),PAX,'after the hold the order is back to normal');
});

test('voice service: intercom answers give up on a hanging model after the attempt limit and remember it',async()=>{
 const calls=[],logs=[];
 const service=createTrackerVoiceService({provider:'gemini',apiKey:'k',audioCueDirectory:false,log:l=>logs.push(l),
  fetchRemote:async(url)=>{const model=url.match(/models\/([^:]+):/)[1];calls.push(model);
   if(model==='gemini-3.8-flash')return new Promise(()=>{});
   return {ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{text:'Alles bestens hier.'}]}}]})};}});
 assert.equal(service.geminiPlan(),'paid');
 assert.equal(service.setGeminiPlan('free'),'free');
 const result=await service.generateText({prompt:'Wie geht es dir?'});
 assert.equal(result.textModel,'gemini-3.5-flash-lite','free plan asks Flash-Lite first, nothing waits on 3.8 Flash');
 assert.deepEqual(calls,['gemini-3.5-flash-lite']);
 assert.match(logs.join('\n'),/VOICE_GEMINI_PLAN plan=free/);
 assert.match(logs.join('\n'),/PAX_TEXT model=gemini-3.5-flash-lite status=200/);
});

test('voice service: a hanging 3.8 Flash costs one attempt limit once, later answers skip it',async()=>{
 const calls=[],logs=[];
 const router=createGeminiModelRouter({plan:'paid',paxAttemptMs:50,log:l=>logs.push(l)});
 const service=createTrackerVoiceService({provider:'gemini',apiKey:'k',audioCueDirectory:false,modelRouter:router,log:l=>logs.push(l),
  fetchRemote:async(url)=>{const model=url.match(/models\/([^:]+):/)[1];calls.push(model);
   if(model==='gemini-3.8-flash')return new Promise(()=>{});
   return {ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{text:'Alles bestens hier.'}]}}]})};}});
 // Antworttabelle hat ein eigenes, laengeres Limit; hier der Weg ueber die Sprechauftraege.
 const generate=()=>service.generateText({prompt:'Wie geht es dir?'});
 router.report('gemini-3.8-flash','timeout',50,'pax');
 const second=await generate();
 assert.equal(second.textModel,'gemini-3-flash-preview');
 assert.deepEqual(calls,['gemini-3-flash-preview'],'the remembered fallback is asked first, 3.8 Flash is not waited on again');
});

test('boarding and flight remarks get a time limit too, a silent model moves to the end',async()=>{
 const {OTHER_TEXT_ATTEMPT_MS,PAX_TEXT_ATTEMPT_MS}=require('./tracker-gemini-model-router.js');
 assert.equal(createGeminiModelRouter().attemptTimeoutMs('other'),OTHER_TEXT_ATTEMPT_MS);
 assert.equal(createGeminiModelRouter().attemptTimeoutMs('pax'),PAX_TEXT_ATTEMPT_MS);
 assert.equal(createGeminiModelRouter().attemptTimeoutMs('stt'),0);
 const logs=[];const router=createGeminiModelRouter({otherAttemptMs:40,log:l=>logs.push(l)});
 const asked=[];
 const service=createTrackerVoiceService({provider:'gemini',apiKey:'k',audioCueDirectory:false,modelRouter:router,
  fetchRemote:async(url,options)=>{const model=url.split('/models/')[1].split(':')[0];asked.push(model);
   if(asked.length===1)return new Promise((_r,reject)=>options.signal?.addEventListener?.('abort',()=>reject(Object.assign(new Error('a'),{name:'AbortError'}))));
   return {ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{text:'Schoener Blick hier oben.'}]}}]})};}});
 service.request({effectId:'run-o:remark',kind:'direct',prompt:'Bemerkung',synthesizeAudio:false,speaker:{gender:'female'}});
 const job=await service.wait('run-o:remark');
 assert.equal(job.text,'Schoener Blick hier oben.');
 assert.equal(asked.length,2);
 assert.ok(logs.some(l=>l.includes(`VOICE_MODEL_FALLBACK model=${asked[0]} reason=timeout`)),logs.join('\n'));
});

test('test switch pins recognition to Flash-Lite whatever the intercom model, even after a failure (07.12.2026)',()=>{
 const stt=[{model:'gemini-3-flash-preview'},{model:'gemini-3.5-flash-lite'},{model:'gemini-3.8-flash'}];
 assert.equal(normalizeSttPin(' LITE '),'lite');assert.equal(normalizeSttPin('preview'),'');assert.equal(normalizeSttPin(undefined),'');
 const router=createGeminiModelRouter({plan:'paid',sttPin:'lite'});
 assert.equal(router.sttPin(),'lite');
 assert.deepEqual(router.order(stt,'stt',e=>e.model).map(e=>e.model),['gemini-3.5-flash-lite','gemini-3-flash-preview','gemini-3.8-flash']);
 router.report('gemini-3.5-flash-lite','503',100,'stt');
 assert.equal(router.order(stt,'stt',e=>e.model)[0].model,'gemini-3.5-flash-lite','stays first for the comparison');
 assert.deepEqual(router.order(PAX,'pax'),PAX,'answers keep following the intercom model');
 assert.equal(createGeminiModelRouter({plan:'paid'}).order(stt,'stt',e=>e.model)[0].model,'gemini-3-flash-preview','without the switch nothing changes');
});

test('recognition test switch can change live from the desktop app (Desktop 1.7.14)',()=>{
 const stt=[{model:'gemini-3-flash-preview'},{model:'gemini-3.5-flash-lite'}];
 const logs=[];const router=createGeminiModelRouter({plan:'paid',log:line=>logs.push(line)});
 assert.equal(router.setSttPin('lite'),'lite');
 assert.equal(router.order(stt,'stt',e=>e.model)[0].model,'gemini-3.5-flash-lite');
 assert.equal(router.setSttPin(''),'');
 assert.equal(router.order(stt,'stt',e=>e.model)[0].model,'gemini-3-flash-preview');
 assert.deepEqual(logs,['VOICE_STT_PIN model=lite source=desktop','VOICE_STT_PIN model=auto source=desktop']);
});
