'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const speechCore=require('../mission-pax-speech-core.js');
const {createPaxSpeech,wavInfo,LATE_AFTER_MS}=require('./tracker-pax-speech.js');
const {createTrackerEfbHttpServer,createTrackerEfbHttpHello,TRACKER_PAX_SPEECH_PATH,TRACKER_PAX_SPEECH_TEST_PATH}=require('./tracker-efb-http-server.js');
const {createTrackerVoiceService}=require('./tracker-voice-service.js');

// Standard: leises Grundrauschen wie ein echtes Mikrofon (-54 dBFS); amp=0 = digitale Stille (totes Mikrofon).
function wav(ms,rate=16000,amp=64){
 const samples=Math.round(rate*ms/1000),data=Buffer.alloc(samples*2),head=Buffer.alloc(44);
 if(amp) for(let i=0;i<samples;i++) data.writeInt16LE(i%2?amp:-amp,i*2);
 head.write('RIFF',0);head.writeUInt32LE(36+data.length,4);head.write('WAVE',8);head.write('fmt ',12);
 head.writeUInt32LE(16,16);head.writeUInt16LE(1,20);head.writeUInt16LE(1,22);head.writeUInt32LE(rate,24);
 head.writeUInt32LE(rate*2,28);head.writeUInt16LE(2,32);head.writeUInt16LE(16,34);head.write('data',36);head.writeUInt32LE(data.length,40);
 return Buffer.concat([head,data]);
}
const menu=['pax_eta','pax_wellbeing','pax_cargo','pax_weather','pax_flight_mood','pax_destination_plans','training_repeat_instruction','fire_position','poi_report_found'];

test('with the free question everything goes to the passenger freely, only repeat stays fixed (Variante B, 06.12.2026)',()=>{
 const view={allowedActions:[...menu,'pax_watch_airspace'],freeQuestion:true};
 const match=text=>speechCore.match(text,view);
 for(const text of ['Wie lange noch?','Alles gut bei dir?','Ist die Ladung noch okay?','Was sagst du zum Wetter?','Halt bitte das Gepäck im Blick',
   'Beobachte mal den Luftraum','Meinst du, wir kommen unter den Wolken durch?','Warst du schon mal in Freiburg?']) {
  assert.equal(match(text).intent,'pax_free_question',text);
  assert.deepEqual(match(text).payload,{text,spoken:true},text);
 }
 assert.equal(match('Kannst du das nochmal wiederholen?').intent,'training_repeat_instruction');
 assert.equal(match('Was ist das für eine Autobahn links, wie lange noch?').matchedBy,'landscape');
 assert.equal(match('Wie geht es dir?').matchedBy,'free');
});

test('an instructor with tools hears every repeat request himself: exercise and instruction are different things',()=>{
 const view={allowedActions:menu,freeQuestion:true,tools:true,awaitingReply:true};
 for(const text of ['Übung wiederholen','Kannst du das nochmal wiederholen?','Los.']) assert.equal(speechCore.match(text,view).intent,'pax_free_question',text);
 // Ohne freie Frage bleibt der feste Befehl.
 assert.equal(speechCore.match('Bitte wiederholen',{...view,freeQuestion:false}).intent,'training_repeat_instruction');
});

test('without the free question short clear questions still reach the menu',()=>{
 const view={allowedActions:[...menu,'pax_watch_airspace'],freeQuestion:false};
 const id=text=>speechCore.match(text,view).intent;
 assert.equal(id('Wie lange noch?'),'pax_eta');
 assert.equal(id('Hey, wann sind wir da?'),'pax_eta');
 assert.equal(id('How long until we get there?'),'pax_eta');
 assert.equal(id('Wie geht es dir?'),'pax_wellbeing');
 assert.equal(id('Ist die Ladung noch okay?'),'pax_cargo');
 assert.equal(id('Was sagst du zum Wetter?'),'pax_weather');
 assert.equal(id('Gefällt dir der Flug?'),'pax_flight_mood');
 assert.equal(id('Was hast du am Ziel vor?'),'pax_destination_plans');
 assert.equal(id('Kannst du das nochmal wiederholen?'),'training_repeat_instruction');
 for(const text of ['Halt mal die Augen offen','Halte bitte Ausschau nach Verkehr','Schau mal nach anderen Flugzeugen',
   'Beobachte mal den Luftraum','Sag Bescheid, wenn du ein Flugzeug siehst','Keep an eye out for traffic','Watch for traffic'])
  assert.equal(id(text),'pax_watch_airspace',text);
 assert.equal(id('Warst du schon mal in Freiburg?'),null);
});

test('speech never triggers mission commands and respects the offered menu',()=>{
 for(const text of ['Brandposition melden','Fund melden','Ich sehe Rauch','Übung abbrechen'])
  assert.notEqual(speechCore.match(text,{allowedActions:menu,freeQuestion:false}).intent,'fire_position',text);
 assert.equal(speechCore.match('Brandposition melden',{allowedActions:menu,freeQuestion:false}).intent,null);
 assert.equal(speechCore.match('Wie lange noch?',{allowedActions:['pax_wellbeing'],freeQuestion:false}).intent,null,'landed: no ETA');
 assert.equal(speechCore.match('Wie lange noch?',{allowedActions:['pax_wellbeing'],freeQuestion:true}).intent,'pax_free_question');
 assert.equal(speechCore.match('  ',{allowedActions:menu}).reason,'empty');
 assert.equal(speechCore.match('Hallo',{allowedActions:[],freeQuestion:false}).reason,'no_pax_menu');
});

test('wav check reads PCM duration and rejects other data',()=>{
 assert.equal(wavInfo(wav(1000)).durationMs,1000);
 assert.equal(wavInfo(Buffer.from('not a wav file at all, definitely not, really not.')),null);
});

test('pax speech transcribes, maps and submits like a button press',async()=>{
 const submitted=[],logs=[];let heardText='Wie lange noch?';
 let view={allowedActions:['pax_eta','pax_wellbeing'],paxFreeQuestion:true};
 const speech=createPaxSpeech({
  voiceService:{transcribe:async({audio,language})=>{assert.ok(audio.length>1000);assert.equal(language,'en');return {ok:true,text:heardText,model:'m'};}},
  getActiveRun:()=>({missionId:'m1',runId:'r1',revision:7}),getExecutionView:()=>view,getLanguage:()=>'en',
  submitIntent:async request=>{submitted.push(request);return {ok:true};},log:line=>logs.push(line)});
 const ok=await speech.handle(wav(1200));
 assert.deepEqual({ok:ok.ok,intent:ok.intent,transcript:ok.transcript},{ok:true,intent:'pax_free_question',transcript:'Wie lange noch?'});
 assert.equal(submitted[0].missionId,'m1');assert.equal(submitted[0].runId,'r1');assert.equal(submitted[0].expectedRevision,7);
 assert.match(submitted[0].commandId,/^pax-speech-/);
 assert.match(logs[0],/PAX_SPEECH status=ok intent=pax_free_question by=free/);
 view={allowedActions:['pax_eta','pax_wellbeing'],paxFreeQuestion:false};
 assert.equal((await speech.handle(wav(1200))).intent,'pax_eta','without the free question the menu still answers');
 view={allowedActions:['pax_eta','pax_wellbeing'],paxFreeQuestion:true};
 assert.doesNotMatch(logs.join('\n'),/Wie lange/,'the log never contains what the pilot said');
 heardText='Warst du schon mal hier?';
 assert.equal((await speech.handle(wav(1200))).intent,'pax_free_question');
 const {capturedAt,...said}=submitted[2].payload;
 assert.deepEqual(said,{text:'Warst du schon mal hier?',spoken:true});
 assert.ok(capturedAt<=Date.now()-1200,'start of the recording');
 heardText='';
 assert.equal((await speech.handle(wav(1200))).error,'nothing_heard');
 assert.equal((await speech.handle(wav(100))).error,'audio_too_short');
 assert.equal((await speech.handle(Buffer.from('x'.repeat(5000)))).error,'audio_invalid');
 view={allowedActions:[],paxFreeQuestion:false};
 assert.equal((await speech.handle(wav(1200))).error,'pax_not_available');
 assert.equal(submitted.length,3);
});

test('pax speech handles one recording at a time and reports rejected intents',async()=>{
 let release;const gate=new Promise(resolve=>{release=resolve;});
 const speech=createPaxSpeech({voiceService:{transcribe:async()=>{await gate;return {ok:true,text:'Wie geht es dir?'};}},
  getActiveRun:()=>({missionId:'m',runId:'r',revision:1}),getExecutionView:()=>({allowedActions:['pax_wellbeing']}),
  submitIntent:async()=>({ok:false,error:'mission_intent_not_allowed'})});
 const first=speech.handle(wav(800));
 assert.equal((await speech.handle(wav(800))).error,'pax_speech_busy');
 release();
 const result=await first;
 assert.equal(result.ok,false);assert.equal(result.error,'mission_intent_not_allowed');assert.equal(result.transcript,'Wie geht es dir?');
});

test('voice service transcribes with Gemini inline audio and OpenAI transcription, never without a key',async()=>{
 const calls=[];
 const gemini=createTrackerVoiceService({provider:'gemini',apiKey:'k',audioCueDirectory:false,fetchRemote:async(url,init)=>{calls.push({url,body:JSON.parse(init.body)});
  return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:' „Wie lange noch?“ '}]}}]})};}});
 const g=await gemini.transcribe({audio:wav(1000),language:'de'});
 assert.deepEqual({ok:g.ok,text:g.text},{ok:true,text:'Wie lange noch?'});
 const part=calls[0].body.contents[0].parts[1].inline_data;
 assert.equal(part.mime_type,'audio/wav');assert.ok(part.data.length>1000);
 assert.match(calls[0].body.contents[0].parts[0].text,/woertlich auf Deutsch/);
 const openaiCalls=[];
 const openai=createTrackerVoiceService({provider:'openai',apiKey:'k',audioCueDirectory:false,fetchRemote:async(url,init)=>{openaiCalls.push({url,init});
  return openaiCalls.length===1?{ok:false,status:404}:{ok:true,json:async()=>({text:'How long?'})};}});
 const o=await openai.transcribe({audio:wav(1000),language:'en'});
 assert.equal(o.text,'How long?');assert.equal(o.model,'whisper-1');
 assert.match(openaiCalls[0].url,/audio\/transcriptions$/);
 assert.equal(openaiCalls[0].init.body.get('language'),'en');
 const off=createTrackerVoiceService({provider:'gemini',apiKey:'',audioCueDirectory:false,fetchRemote:async()=>{throw new Error('no');}});
 assert.equal((await off.transcribe({audio:wav(1000)})).error,'voice_key_missing');
 assert.equal((await gemini.transcribe({audio:Buffer.alloc(10)})).error,'audio_empty');
});

test('transcription tries fast models first, gives up per attempt and logs only model, status and time (Testerbefund 06.12.2026)',async()=>{
 const calls=[],logs=[];
 const service=createTrackerVoiceService({provider:'gemini',apiKey:'k',audioCueDirectory:false,log:line=>logs.push(line),
  transcribeAttemptMs:60,transcribeBudgetMs:1000,
  fetchRemote:async(url,init)=>{const model=url.match(/models\/([^:]+):/)[1];calls.push({model,body:JSON.parse(init.body)});
   if(model==='gemini-3-flash-preview')return new Promise(()=>{}); // haengt wie beim Gratis-Schluessel
   if(model==='gemini-3.5-flash-lite')return {ok:false,status:429};
   return {ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{text:'gedacht',thought:true},{text:'Ist dir warm genug?'}]}}]})};}});
 const result=await service.transcribe({audio:wav(1000),language:'de'});
 assert.deepEqual({ok:result.ok,text:result.text,model:result.model},{ok:true,text:'Ist dir warm genug?',model:'gemini-3.8-flash'});
 assert.deepEqual(calls.map(call=>call.model),['gemini-3-flash-preview','gemini-3.5-flash-lite','gemini-3.8-flash']);
 assert.deepEqual(calls[0].body.generationConfig.thinkingConfig,{thinkingLevel:'minimal'});
 assert.equal(calls[1].body.generationConfig.thinkingConfig,undefined);
 assert.equal(calls[0].body.generationConfig.temperature,0);
 const stt=logs.filter(line=>line.startsWith('PAX_STT'));
 assert.match(stt[0],/^PAX_STT model=gemini-3-flash-preview status=timeout ms=\d+$/);
 assert.match(stt[1],/^PAX_STT model=gemini-3.5-flash-lite status=429 ms=\d+$/);
 assert.match(stt[2],/^PAX_STT model=gemini-3.8-flash status=200 ms=\d+$/);
 assert.ok(logs.includes('VOICE_MODEL_FALLBACK model=gemini-3-flash-preview reason=timeout plan=paid hold=session'));
 // Rest des Fluges: die naechste Erkennung fragt die beiden ausgefallenen Modelle erst zuletzt.
 calls.length=0;
 await service.transcribe({audio:wav(1000),language:'de'});
 assert.equal(calls[0].model,'gemini-3.8-flash');
 assert.doesNotMatch(logs.join('\n'),/warm/,'the log never contains what the pilot said');
 const stuck=createTrackerVoiceService({provider:'gemini',apiKey:'k',audioCueDirectory:false,transcribeAttemptMs:50,transcribeBudgetMs:120,
  fetchRemote:()=>new Promise(()=>{})});
 const started=Date.now();
 assert.equal((await stuck.transcribe({audio:wav(1000)})).error,'transcription_failed');
 assert.ok(Date.now()-started<1000,'the whole budget bounds the wait');
});

test('a transcription that arrives after the desktop gave up is not submitted',async()=>{
 let clock=0;const submitted=[],logs=[];
 const speech=createPaxSpeech({voiceService:{transcribe:async()=>{clock+=LATE_AFTER_MS+1;return {ok:true,text:'Wie geht es dir?'};}},
  getActiveRun:()=>({missionId:'m',runId:'r',revision:1}),getExecutionView:()=>({allowedActions:['pax_wellbeing'],paxFreeQuestion:true}),
  submitIntent:async request=>{submitted.push(request);return {ok:true};},log:line=>logs.push(line),now:()=>clock});
 const result=await speech.handle(wav(800));
 assert.deepEqual({ok:result.ok,error:result.error},{ok:false,error:'transcription_failed'});
 assert.deepEqual(submitted.map(item=>[item.intent,item.payload.reason]),[['pax_not_understood','stt']],'the question itself is not submitted; the pax says she missed it (11.12.2026)');
 assert.match(logs[0],/status=transcription_failed late=1/);
});

test('a failed recognition says why: overloaded, key rejected or no connection (Testerbefund 07.12.2026)',async()=>{
 const make=status=>createTrackerVoiceService({provider:'gemini',apiKey:'k',audioCueDirectory:false,transcribeAttemptMs:50,transcribeBudgetMs:400,
  fetchRemote:async()=>{if(status==='throw')throw new Error('ENOTFOUND');if(status==='hang')return new Promise(()=>{});return {ok:false,status};}});
 const reason=async status=>{const r=await make(status).transcribe({audio:wav(1000)});assert.equal(r.error,'transcription_failed');return r.sttReason;};
 assert.equal(await reason(503),'busy');
 assert.equal(await reason(429),'busy');
 assert.equal(await reason('hang'),'busy');
 assert.equal(await reason(401),'auth');
 assert.equal(await reason(403),'auth');
 assert.equal(await reason('throw'),'network');
 assert.equal(await reason(404),undefined,'unknown cause: no guess');
 // Der Grund geht mit zum Desktop und ins Log; spaete Antworten zaehlen als ueberlastet.
 const logs=[];
 const speech=createPaxSpeech({voiceService:{transcribe:async()=>({ok:false,error:'transcription_failed',text:'',sttReason:'busy'})},
  getActiveRun:()=>({missionId:'m',runId:'r',revision:1}),getExecutionView:()=>({allowedActions:['pax_wellbeing'],paxFreeQuestion:true}),
  submitIntent:async()=>({ok:true}),log:line=>logs.push(line)});
 assert.deepEqual(await speech.handle(wav(800)),{ok:false,error:'transcription_failed',sttReason:'busy'});
 assert.match(logs[0],/status=transcription_failed stt=busy/);
 let clock=0;
 const late=createPaxSpeech({voiceService:{transcribe:async()=>{clock+=LATE_AFTER_MS+1;return {ok:true,text:'Wie geht es dir?'};}},
  getActiveRun:()=>({missionId:'m',runId:'r',revision:1}),getExecutionView:()=>({allowedActions:['pax_wellbeing'],paxFreeQuestion:true}),
  submitIntent:async()=>({ok:true}),now:()=>clock});
 assert.equal((await late.handle(wav(800))).sttReason,'busy');
});

test('a question while free questions are closed tells the desktop why (v691)',async()=>{
 const logs=[];
 const speech=createPaxSpeech({voiceService:{transcribe:async()=>({ok:true,text:'Wie geht es dir heute?'})},
  getActiveRun:()=>({missionId:'m',runId:'r',revision:1}),getExecutionView:()=>({allowedActions:['prepare_mission'],paxFreeQuestion:false}),
  submitIntent:async()=>({ok:true}),log:line=>logs.push(line)});
 const result=await speech.handle(wav(800));
 assert.equal(result.error,'no_match');assert.equal(result.freeClosed,true);
 assert.match(logs[0],/status=no_match .*free=closed|status=no_match free=closed/);
 const open=createPaxSpeech({voiceService:{transcribe:async()=>({ok:true,text:'x'})},
  getActiveRun:()=>({missionId:'m',runId:'r',revision:1}),getExecutionView:()=>({allowedActions:['pax_wellbeing'],paxFreeQuestion:true}),submitIntent:async()=>({ok:true})});
 assert.equal((await open.handle(wav(800))).freeClosed,undefined);
});

function post(address,path,body,headers={}){
 return new Promise((resolve,reject)=>{const req=http.request({host:'127.0.0.1',port:address.port,path,method:'POST',headers:{'Content-Type':'audio/wav',...headers}},res=>{
  const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>resolve({statusCode:res.statusCode,body:Buffer.concat(chunks).toString()}));});
  req.on('error',reject);req.end(body);});
}

test('speech endpoint needs the desktop control token and passes the raw recording on',async t=>{
 const received=[];
 const server=createTrackerEfbHttpServer({host:'127.0.0.1',port:0,hello:createTrackerEfbHttpHello({trackerVersion:'v671',trackerVersionCode:671,runtimeChannel:'alpha',id:'hello-speech-test',timestamp:1}),desktopControlToken:'speech-test-token',
  paxSpeech:async audio=>{received.push(audio);return {ok:true,intent:'pax_eta',transcript:'Wie lange noch?'};}});
 t.after(()=>server.stop());
 const address=await server.start();
 assert.equal((await post(address,TRACKER_PAX_SPEECH_PATH,wav(500))).statusCode,403);
 const ok=await post(address,TRACKER_PAX_SPEECH_PATH,wav(500),{'X-GA-Tracker-Desktop-Control':'speech-test-token'});
 assert.equal(ok.statusCode,200);
 assert.equal(JSON.parse(ok.body).message.payload.intent,'pax_eta');
 assert.equal(received[0].length,wav(500).length);
 const big=await post(address,TRACKER_PAX_SPEECH_PATH,Buffer.alloc(700*1024),{'X-GA-Tracker-Desktop-Control':'speech-test-token'});
 assert.equal(big.statusCode,413);
});

test('microphone test only recognises and previews the mapping, never submits, works without a mission',async()=>{
 const submitted=[];
 const speech=createPaxSpeech({voiceService:{transcribe:async()=>({ok:true,text:'Wie lange noch?'})},
  getActiveRun:()=>null,getExecutionView:()=>({allowedActions:[],paxFreeQuestion:false}),submitIntent:async r=>{submitted.push(r);return {ok:true};}});
 const result=await speech.handle(wav(1000),{test:true});
 assert.equal(result.ok,true);assert.equal(result.test,true);assert.equal(result.transcript,'Wie lange noch?');
 assert.equal(result.intent,'pax_free_question','without a mission the test previews where the question would go in flight');assert.equal(result.preview,true);
 assert.equal(submitted.length,0);
 const inFlight=createPaxSpeech({voiceService:{transcribe:async()=>({ok:true,text:'Wie lange noch?'})},
  getActiveRun:()=>({missionId:'m',runId:'r',revision:1}),getExecutionView:()=>({allowedActions:['pax_eta']}),submitIntent:async r=>{submitted.push(r);return {ok:true};}});
 const flightResult=await inFlight.handle(wav(1000),{test:true});
 assert.equal(flightResult.intent,'pax_eta');assert.equal(flightResult.preview,false);
 assert.equal(submitted.length,0,'the test never asks the passenger');
});

test('speech test endpoint passes the test flag',async t=>{
 const seen=[];
 const server=createTrackerEfbHttpServer({host:'127.0.0.1',port:0,hello:createTrackerEfbHttpHello({trackerVersion:'v672',trackerVersionCode:672,runtimeChannel:'alpha',id:'hello-speech-test-2',timestamp:1}),
  desktopControlToken:'speech-test-token',paxSpeech:async (audio,options)=>{seen.push(options);return {ok:true,test:options.test};}});
 t.after(()=>server.stop());
 const address=await server.start();
 assert.equal((await post(address,TRACKER_PAX_SPEECH_TEST_PATH,wav(500))).statusCode,403);
 await post(address,TRACKER_PAX_SPEECH_TEST_PATH,wav(500),{'X-GA-Tracker-Desktop-Control':'speech-test-token'});
 await post(address,TRACKER_PAX_SPEECH_PATH,wav(500),{'X-GA-Tracker-Desktop-Control':'speech-test-token'});
 assert.deepEqual(seen,[{test:true},{test:false}]);
});

test('desktop switches the Gemini plan live, only with its control token',async t=>{
 const {TRACKER_VOICE_PLAN_PATH}=require('./tracker-efb-http-server.js');
 const plans=[];
 const server=createTrackerEfbHttpServer({host:'127.0.0.1',port:0,hello:createTrackerEfbHttpHello({trackerVersion:'v683',trackerVersionCode:683,runtimeChannel:'alpha',id:'hello-plan-test',timestamp:1}),
  desktopControlToken:'plan-token',setVoicePlan:plan=>{plans.push(plan);return plan==='free'?'free':'paid';}});
 t.after(()=>server.stop());
 const address=await server.start();
 const json={'Content-Type':'application/json'};
 assert.equal((await post(address,TRACKER_VOICE_PLAN_PATH,JSON.stringify({plan:'free'}),json)).statusCode,403);
 const ok=await post(address,TRACKER_VOICE_PLAN_PATH,JSON.stringify({plan:'free'}),{...json,'X-GA-Tracker-Desktop-Control':'plan-token'});
 assert.equal(ok.statusCode,200);
 assert.deepEqual(JSON.parse(ok.body).message.payload,{ok:true,plan:'free'});
 assert.deepEqual(plans,['free']);
});

test('recognition gets only the names it needs, never cargo, sights or aviation words (07.12.2026)',async()=>{
 const voice={passenger:{name:'Sophie',role:'Partnerin',start:'EDTW',dest:'EDTF',targetName:'Freiburg i. Br. Airport',
  missionTitle:'Vorweihnachtlicher Flug zum Mitsing-Konzert in Freiburg',privateOuting:{cargoVisual:{sourceLabel:'Rucksack mit warmer Kleidung'}},
  knowledgeContext:{facts:[{name:'Oh, ihr Chöre - Ein Chorkonzert zum Mitmachen'},{name:'Schlachtenkreuz'}]}},cargo:{cargoText:'wichtige Fracht'}};
 const hints=speechCore.transcriptionHints(voice,'de');
 assert.equal(hints,'Namen, die vorkommen koennen: Sophie, EDTW, EDTF, Freiburg i. Br.');
 // Testflug 07.12.2026: daraus dichtete Preview weiter.
 assert.doesNotMatch(hints,/Mitsing|wichtige Fracht|Rucksack|Chöre|Schlachtenkreuz|Tower|Headset|Intercom/);
 assert.equal(speechCore.transcriptionHints({},'en'),'','without a mission no hints at all');
 // the hints reach the recognition, also when they come late or fail
 const seen=[];
 const make=getTranscriptionHints=>createPaxSpeech({voiceService:{transcribe:async input=>{seen.push(input.hints);return {ok:true,text:'Wie geht es dir?'};}},
  getActiveRun:()=>({missionId:'m1',runId:'r1',revision:1}),getExecutionView:()=>({allowedActions:[],paxFreeQuestion:true}),
  getTranscriptionHints,submitIntent:async()=>({ok:true})});
 await make(async()=>'Passagier: Sophie').handle(wav(1200));
 await make(()=>{throw new Error('x');}).handle(wav(1200));
 await make(()=>new Promise(()=>{})).handle(wav(1200));
 assert.deepEqual(seen,['Passagier: Sophie','','']);
});
test('voice service puts the hints into the Flash-Lite and OpenAI prompt, never into 3 Flash Preview (plan §23.12)',async()=>{
 const calls=[];
 const gemini=createTrackerVoiceService({provider:'gemini',apiKey:'k',audioCueDirectory:false,fetchRemote:async(url,init)=>{calls.push({url,...JSON.parse(init.body)});
  return url.includes('gemini-3-flash-preview')?{ok:false,status:503}:{ok:true,json:async()=>({candidates:[{content:{parts:[{text:'Hallo Sophie'}]}}]})};}});
 await gemini.transcribe({audio:wav(1000),language:'de',hints:'Passagier: Sophie'});
 assert.match(calls[0].url,/gemini-3-flash-preview/);assert.doesNotMatch(calls[0].contents[0].parts[0].text,/SCHREIBHILFE|Sophie/);
 assert.match(calls[1].url,/gemini-3\.5-flash-lite/);
 assert.match(calls[1].contents[0].parts[0].text,/SCHREIBHILFE[^]*Passagier: Sophie\n/);
 await gemini.transcribe({audio:wav(1000),language:'de'});
 assert.doesNotMatch(calls.at(-1).contents[0].parts[0].text,/SCHREIBHILFE/);
 const forms=[];
 const openai=createTrackerVoiceService({provider:'openai',apiKey:'k',audioCueDirectory:false,fetchRemote:async(url,init)=>{forms.push(init.body);
  return {ok:true,json:async()=>({text:'Hi'})};}});
 await openai.transcribe({audio:wav(1000),language:'en',hints:'Passenger: Sophie'});
 assert.equal(forms[0].get('prompt'),'Passenger: Sophie');
});
test('the log shows how the recording looked: length, lead-in, level, microphone wait, never the words (07.12.2026)',async()=>{
 const logs=[];
 const speech=createPaxSpeech({voiceService:{transcribe:async()=>({ok:true,text:'Wie geht es dir?'})},
  getActiveRun:()=>({missionId:'m1',runId:'r1',revision:1}),getExecutionView:()=>({allowedActions:[],paxFreeQuestion:true}),
  submitIntent:async()=>({ok:true}),log:line=>logs.push(line)});
 const audio=wav(1000);
 for(let i=8000;i<12000;i++) audio.writeInt16LE(i%2?16000:-16000,44+i*2); // Ton ab 500 ms, -6 dBFS
 await speech.handle(audio,{mic:{waitMs:912,cold:true}});
 assert.match(logs[0],/ audioMs=1000 leadMs=500 peakDb=-6 micWaitMs=912 cold=1$/);
 await speech.handle(wav(1000,16000,0));
 assert.match(logs[1],/status=audio_silent .* audioMs=1000 leadMs=- peakDb=-96$/,'silence: no lead-in, lowest level, no desktop values, never transcribed');
 assert.doesNotMatch(logs.join('\n'),/Wie geht/);
});

test('a transcription far too long for the recording is discarded and the next model asked (Testflug 07.12.2026)',async()=>{
 const calls=[],logs=[];
 const invented='Siehst du da vorne links den Kirchturm? Das ist das Freiburger Muenster. Wir fliegen jetzt direkt ueber die Universitaet, Sophie, hast du deinen Rucksack mit warmer Kleidung dabei? Es koennte spaeter kuehler werden.';
 const service=createTrackerVoiceService({provider:'gemini',apiKey:'k',audioCueDirectory:false,log:line=>logs.push(line),
  fetchRemote:async(url)=>{const model=url.match(/models\/([^:]+):/)[1];calls.push(model);
   const text=model==='gemini-3-flash-preview'?invented:'Siehst du da vorne links den Kirchturm?';
   return {ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{text}]}}]})};}});
 const result=await service.transcribe({audio:wav(2800),language:'de'});
 assert.equal(result.text,'Siehst du da vorne links den Kirchturm?');
 assert.deepEqual(calls,['gemini-3-flash-preview','gemini-3.5-flash-lite']);
 assert.ok(logs.some(line=>/^PAX_STT model=gemini-3-flash-preview status=implausible chars=\d+ audioMs=2800 ms=\d+$/.test(line)));
 assert.ok(!logs.some(line=>line.startsWith('VOICE_MODEL_FALLBACK')),'one invented answer does not switch the model for the flight');
 // 15 s Dauerreden (~16 Zeichen/s) bleibt erlaubt.
 const long='Also wir fliegen jetzt erst mal ueber den Schwarzwald, dann am Feldberg vorbei, und wenn das Wetter haelt, sehen wir bald den Rhein und dahinter die Vogesen, das wird richtig schoen heute, und danach gehen wir noch ins Konzert und essen vorher etwas Warmes.';
 const ok=createTrackerVoiceService({provider:'gemini',apiKey:'k',audioCueDirectory:false,
  fetchRemote:async()=>({ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{text:long}]}}]})})});
 assert.equal((await ok.transcribe({audio:wav(15000),language:'de'})).text,long);
 // Schnell gesprochen (Feldtest 23.12.2026): 105 Zeichen in 3751 ms lieferten alle drei Modelle, das ist echt.
 const quick='x'.repeat(105);
 const fast=createTrackerVoiceService({provider:'gemini',apiKey:'k',audioCueDirectory:false,
  fetchRemote:async()=>({ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{text:quick}]}}]})})});
 assert.equal((await fast.transcribe({audio:wav(3751),language:'de'})).text,quick);
 // v688: Verwerfen alle Modelle den Text, gibt es keine Frage (also auch keine Such-Aktion).
 const none=createTrackerVoiceService({provider:'gemini',apiKey:'k',audioCueDirectory:false,
  fetchRemote:async()=>({ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{text:invented}]}}]})})});
 assert.equal((await none.transcribe({audio:wav(2800),language:'de'})).text,'');
});

test('digital silence from a dead microphone never reaches the recognition (Testflug 07.12.2026, v689)',async()=>{
 const logs=[];let asked=0,submitted=0;
 const speech=createPaxSpeech({voiceService:{transcribe:async()=>{asked++;return {ok:true,text:'Luftraum frei'};}},
  getActiveRun:()=>({missionId:'m',runId:'r'}),getExecutionView:()=>({allowedActions:['pax_eta'],paxFreeQuestion:true}),
  submitIntent:async()=>{submitted++;return {ok:true};},log:line=>logs.push(line)});
 const result=await speech.handle(wav(2500,16000,0),{mic:{waitMs:93,cold:false}});
 assert.equal(result.error,'audio_silent');
 assert.equal(asked,0); assert.equal(submitted,0);
 assert.match(logs[0],/^PAX_SPEECH status=audio_silent .*peakDb=-96 micWaitMs=93 cold=0$/);
 // Ein Bit Rauschen ist noch Stille; echtes Grundrauschen geht durch.
 assert.equal((await speech.handle(wav(1000,16000,1))).error,'audio_silent');
 assert.equal((await speech.handle(wav(1000,16000,64))).ok,true);
 assert.equal(asked,1);
});

test('pax speech resubmits once with the fresh revision after a revision conflict (field test 10.12.2026)',async()=>{
 const submitted=[];let revision=4;
 const speech=createPaxSpeech({voiceService:{transcribe:async()=>({ok:true,text:'Wie geht es dir?'})},
  getActiveRun:()=>({missionId:'m',runId:'r',revision}),getExecutionView:()=>({allowedActions:['pax_wellbeing'],paxFreeQuestion:true}),
  submitIntent:async request=>{submitted.push(request);if(submitted.length===1){revision=5;return {ok:false,error:'mission_revision_conflict'};}return {ok:true};}});
 const result=await speech.handle(wav(1200));
 assert.equal(result.ok,true);
 assert.deepEqual(submitted.map(item=>item.expectedRevision),[4,5]);
 assert.match(submitted[1].commandId,/-r1$/);
});

test('a question while the pax is still answering is held until the answer is done, then asked with the fresh revision (field test 10.12.2026, v704)',async()=>{
 let clock=1000,checks=0,revision=7;const submitted=[],logs=[];
 const speech=createPaxSpeech({voiceService:{transcribe:async()=>({ok:true,text:'Welche Frequenz hat unser Startplatz?'})},
  getActiveRun:()=>({missionId:'m',runId:'r',revision}),
  getExecutionView:()=>{checks++;return checks<5?{allowedActions:[],paxFreeQuestion:false,paxAnswering:true}:{allowedActions:['pax_wellbeing','pax_weather'],paxFreeQuestion:true,paxAnswering:false};},
  submitIntent:async request=>{submitted.push(request);return {ok:true};},now:()=>clock,wait:async ms=>{clock+=ms;if(checks===3)revision=9;},log:line=>logs.push(line)});
 const result=await speech.handle(wav(1200));
 assert.equal(result.ok,true);assert.equal(result.intent,'pax_free_question');
 assert.equal(submitted.length,1);assert.equal(submitted[0].expectedRevision,9);
 assert.ok(result.answeringWaitMs>0);assert.match(logs.at(-1),/answeringWaitMs=\d+/);
});

test('a question while the pax keeps answering reports pax_answering before the desktop gives up (v704)',async()=>{
 let clock=1000;const submitted=[];
 const speech=createPaxSpeech({voiceService:{transcribe:async()=>({ok:true,text:'Wie geht es dir?'})},
  getActiveRun:()=>({missionId:'m',runId:'r',revision:1}),getExecutionView:()=>({allowedActions:[],paxFreeQuestion:false,paxAnswering:true}),
  submitIntent:async request=>{submitted.push(request);return {ok:true};},now:()=>clock,wait:async ms=>{clock+=ms;}});
 const result=await speech.handle(wav(1200));
 assert.equal(result.error,'pax_answering');
 assert.deepEqual(submitted.map(item=>[item.intent,item.payload.reason]),[['pax_not_understood','answering']],'only the say-again line (11.12.2026)');
 assert.ok(clock-1000<LATE_AFTER_MS);
});

test('a lost question makes the pax say she did not catch it; noise, silence and closed questions stay quiet (field test 11.12.2026)',async()=>{
 const submitted=[],logs=[];let revision=4;
 const make=(transcribe,view={allowedActions:['pax_weather'],paxFreeQuestion:true})=>createPaxSpeech({voiceService:{transcribe},
  getActiveRun:()=>({missionId:'m',runId:'r',revision}),getExecutionView:()=>view,wait:async()=>{},log:line=>logs.push(line),
  submitIntent:async request=>{submitted.push(request);if(request.intent==='pax_not_understood')return {ok:true};revision++;return {ok:false,error:'mission_revision_conflict'};}});
 const lost=await make(async()=>({ok:true,text:'Wie geht es dir?'})).handle(wav(1200));
 assert.equal(lost.error,'mission_revision_conflict');
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(submitted.map(item=>item.intent),['pax_free_question','pax_free_question','pax_free_question','pax_not_understood'],'three attempts, then the apology');
 assert.deepEqual(submitted[3].payload,{reason:'conflict'});
 assert.ok(logs.some(line=>/^PAX_SPEECH_NOT_UNDERSTOOD reason=conflict ok=1$/.test(line)));
 submitted.length=0;
 await make(async()=>({ok:false,error:'transcription_failed',sttReason:'timeout'})).handle(wav(1200));
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(submitted.map(item=>[item.intent,item.payload.reason]),[['pax_not_understood','stt']]);
 submitted.length=0;
 await make(async()=>({ok:true,text:''})).handle(wav(1200));
 await make(async()=>({ok:true,text:'Hallo'}),{allowedActions:[],paxFreeQuestion:false}).handle(wav(1200));
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(submitted.filter(item=>item.intent==='pax_not_understood').length,0,'nothing heard / closed: quiet');
});

test('a short yes counts while the passenger waits for an answer, with the start of the recording (Umbauplan §26.17)',async()=>{
 const view={allowedActions:menu,freeQuestion:true};
 for(const text of ['Ja','Ok','Okay.','Yes']) {
  assert.deepEqual(speechCore.match(text,{...view,awaitingReply:true}).payload,{text,spoken:true},text);
  if(text.length<4) assert.equal(speechCore.match(text,view).intent,null,text);
 }
 assert.equal(speechCore.match('Ja',{allowedActions:menu,freeQuestion:false,awaitingReply:true}).intent,null);
 const sent=[];
 const speech=createPaxSpeech({voiceService:{transcribe:async()=>({ok:true,text:'Ja'})},now:()=>50000,awaitingReply:()=>true,
  getActiveRun:()=>({missionId:'m',runId:'r',revision:1}),getExecutionView:()=>({allowedActions:[],paxFreeQuestion:true}),submitIntent:async request=>{sent.push(request);return {ok:true};}});
 assert.equal((await speech.handle(wav(800),{capturedAt:48000})).ok,true);
 assert.equal((await speech.handle(wav(800))).ok,true);
 assert.deepEqual(sent.map(request=>request.payload.capturedAt),[48000,49200]);
});
