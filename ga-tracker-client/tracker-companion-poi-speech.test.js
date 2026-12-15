'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const profiles=require('../pax-companion-profile-core');
const {createCompanionIntercom}=require('./tracker-companion-intercom');
const {createTrackerVoiceService,pcmToWav}=require('./tracker-voice-service');
const {createAudioControl}=require('./tracker-audio-control-core');
const {createLookout}=require('./tracker-companion-lookout');
const flush=()=>new Promise(resolve=>setImmediate(resolve));

function fixture(t,settings={},directory=null,selectionDirectory,plannerProcess) {
  const state={ms:10000,hold:false,send:true,run:null,visible:true,draw:0};
  const now=()=>state.ms;
  const audioControl=createAudioControl();
  const output=createTrackerVoiceService({audioControl});
  const prompts=[],logs=[],clips=[];
  const lookout=createLookout({createCache:()=>({update:async()=>{},
    groundFeatures:()=>({status:'ok',features:[{cls:'runway',type:'line',parts:[[{lat:48,lon:8},{lat:48,lon:8.01}]]}]}),
    readyElements:()=>({
    elements:state.lake?[{lat:47.67,lon:9.51,tags:{natural:'water',name:'Bodensee'}}]:state.visible?[{lat:48,lon:8,tags:{aeroway:'aerodrome',name:'SECRET-ICAO'}},...(state.extra || [])]:[]
  })})});
  const fetchRemote=async(url,{body,signal})=>{
    const req=JSON.parse(body);
    const tts=req.generationConfig?.speechConfig;
    const heard=req.contents[0].parts.some(p=>p.inline_data);
    if (tts) clips.push(body);
    else if (!heard) prompts.push(body);
    if ((state.stall || (state.stallAnswer && !heard)) && !tts) await new Promise(resolve=>{
      state.signal=signal;state.resume=resolve;signal.addEventListener('abort',resolve,{once:true});
    });
    const prompt=req.contents[0].parts[0]?.text || '';
    const text=prompt.startsWith('Fordert')?JSON.stringify({task:true}):
      prompt.startsWith('Extrahiere')?JSON.stringify({action:'draft',from:'',to:'Bodensee',reason:''}):heard?(state.heard || 'Ja, schon oft.'):req.generationConfig?.response_mime_type ?
      JSON.stringify({text:state.line ?? 'Kennst du den Flugplatz?',...state.edit}) : 'Verstehe.';
    const source=req.generationConfig?.responseSchema?.properties?.conversation?.properties.source.enum[0];
    const part=tts?{inlineData:{data:'AQIDBA==',mimeType:'audio/L16;rate=24000'}}:
      {text:source && state.conversation?JSON.stringify({text:'Okay.',changes:[],conversation:{source,...state.conversation}}):text};
    return {ok:true,status:200,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[part]}}]})};
  };
  const router=createCompanionIntercom({pilotId:'a',now,selectionDirectory,plannerProcess,readRun:()=>state.run,output,lookout,
    memory:settings.placeMemory ? require('./tracker-companion-memory').createCompanionMemory({pilotId:'a',directory,now}) : null,
    random:()=>state.draw,previewLog:s=>logs.push(s),voice:{audioControl,provider:'gemini',apiKey:'mock',fetchRemote}});
  const profile=profiles.update(profiles.fromTemplate(),settings);
  const selection={schema:'ga.companion-selection.v1',enabled:true,profile};
  let seq=0;
  function tick(patch={}) {
    if (!state.webClosed) router.configure('a',{revision:1,selection,outing:state.outing});
    if (state.send) router.activity.accept([++seq,now(),0,+state.hold,0].join(','));
    router.observe({lat:state.lake?47.67:48,lon:state.lake?9.51:8.005,hdg:0,observedAt:now(),onGround:false,inMenuOrMap:false,
      simPaused:false,aglFt:3100,gsKts:80,vsFpm:0,bankDeg:0,...patch});
  }
  async function fly(seconds) {
    for(let i=0;i<seconds;i++) { state.ms+=1000; tick(); }
    await flush();
  }
  function finish(privateAudio=true) {
    const job=output.getNextPlayback('desktop-audio','pc');
    assert.ok(job,JSON.stringify(logs));
    const claim={clientId:'desktop-audio',effectId:job.effectId,deviceId:'pc'};
    assert.ok(output.claimPlayback(claim).claimed);
    assert.equal(output.getAudio(job.effectId)===null,privateAudio);
    assert.ok(output.getAudio(job.effectId,true));
    output.releasePlayback({...claim,completed:true});
  }
  t.after(()=>router.disconnect());
  return {profile,state,router,output,fly,finish,logs,prompts,clips,tick};
}

test('Maren speaks about a matching place, then takes one reply after playback',async t=>{
  const {fly,logs,prompts,clips,finish,router,state}=fixture(t);
  await fly(120);
  assert.equal(prompts.length,0);
  await fly(1);
  assert.equal(prompts.length,1,JSON.stringify(logs));
  assert.match(prompts[0],/Maren/);
  assert.match(prompts[0],/Flugplatz/);
  assert.match(prompts[0],/persönlich/);
  assert.doesNotMatch(prompts[0],/SECRET-ICAO|8\.005/);
  assert.equal(clips.length,1);
  await fly(1);
  finish(); await flush();
  assert.ok(logs.includes('COMPANION_POI result=played'));
  state.ms+=100;
  const reply=await router.handle(pcmToWav(Buffer.alloc(32000,4),16000),{capturedAt:state.ms});
  assert.ok(reply.ok);
  assert.match(prompts[1],/Kennst du den Flugplatz/);
  finish(); await flush();
  await fly(10);
  assert.equal(prompts.length,2);
});
for (const block of [{hold:true},{send:false},{visible:false},{draw:0.99},{line:''}]) {
  test('no audio '+JSON.stringify(block),async t=>{
    const {state,fly,clips,prompts}=fixture(t);
    Object.assign(state,block);
    await fly(140);
    assert.equal(prompts.length,block.line===''?1:0);
    assert.equal(clips.length,0);
  });
}
for (const stop of ['mission','hold','left','ptt']) test('queued place clip is stopped by '+stop,async t=>{
  const {state,fly,router,output}=fixture(t);
  await fly(121);
  assert.ok(output.getNextPlayback('desktop-audio','pc'));
  if(stop==='mission') {state.run={missionId:'m',runId:'c'};router.refresh();}
  if(stop==='hold') state.hold=true;
  if(stop==='left') state.visible=false;
  if(stop==='ptt') router.activity.accept([500,state.ms,1,0,state.ms].join(','));
  await fly(2);
  assert.equal(output.getNextPlayback('desktop-audio','pc'),null);
});
test('a late answer for a disappeared place cannot trigger synthesis',async t=>{
  const {state,fly,clips}=fixture(t);
  state.stall=true;
  await fly(121);
  assert.equal(state.signal.aborted,false);
  state.visible=false;
  await fly(2);
  assert.equal(state.signal.aborted,true);
  assert.equal(clips.length,0);
});

test('direct pilot reference takes precedence and prevents a second unsolicited turn',async t=>{
  const {state,fly,finish,router,prompts}=fixture(t);
  state.heard='Schau mal den Flugplatz links!';
  await fly(10);
  const reply=await router.handle(pcmToWav(Buffer.alloc(32000,4),16000),{capturedAt:state.ms});
  assert.ok(reply.ok);
  assert.match(prompts[0],/Umgebungskarte: Flugplatz/);
  assert.doesNotMatch(prompts[0],/SECRET-ICAO/);
  finish(false); await flush();
  await fly(241);
  assert.equal(prompts.length,1);
});

const castle={lat:48,lon:8.019,tags:{historic:'castle',name:'Zweitburg'}};
test('a different topic waits for the full quiet period after the pilot speaks',async t=>{
  const {state,fly,finish,router,prompts}=fixture(t);
  state.extra=[castle];
  state.heard='Schau mal den Flugplatz links!';
  await fly(10);
  const reply=await router.handle(pcmToWav(Buffer.alloc(32000,4),16000),{capturedAt:state.ms});
  assert.ok(reply.ok);
  finish(false); await flush();
  await fly(179);
  assert.equal(prompts.length,1);
  await fly(1);
  assert.equal(prompts.length,2);
  assert.match(prompts[1],/Nähe: Burg/);
  assert.doesNotMatch(prompts[1],/Zweitburg|SECRET-ICAO/);
  finish(); await flush();
});
test('declining the leading topic does not reroll immediately or hide a later topic',async t=>{
  const {state,fly,finish,prompts}=fixture(t);
  state.extra=[castle];
  state.draw=0.99;
  await fly(121);
  state.draw=0;
  await fly(29);
  assert.equal(prompts.length,0);
  await fly(1);
  assert.equal(prompts.length,1);
  assert.match(prompts[0],/Nähe: Burg/);
  finish(); await flush();
});

async function askPlace(f,text) {
  f.state.heard=text;
  f.state.ms+=100;
  const result=await f.router.handle(pcmToWav(Buffer.alloc(32000,4),16000),{capturedAt:f.state.ms});
  assert.ok(result.ok);
  return f.prompts.at(-1);
}

test('a played statement anchors a short question, unrelated speech consumes the anchor',async t=>{
  const f=fixture(t);
  f.state.line='Den Flugplatz finde ich interessant.';
  await f.fly(121);
  f.finish(); await flush();
  assert.match(await askPlace(f,'Und wie alt ist der?'),/Umgebungskarte: Flugplatz/);
  f.finish(false); await flush();
  assert.doesNotMatch(await askPlace(f,'Ich hätte gern Kaffee.'),/Umgebungskarte/);
  f.finish(false); await flush();
  assert.doesNotMatch(await askPlace(f,'Und wie alt ist der?'),/Umgebungskarte/);
  f.finish(false); await flush();
});
async function recordLanding(f,delay=150) {
  await f.fly(25);
  f.state.ms+=500;
  const lastContactAt=f.state.ms-delay;
  f.tick({onGround:true});
  for(let i=0;i<20;i++) {f.state.ms+=1000;f.tick({onGround:true,gsKts:0});}
  f.tick({onGround:true,gsKts:0,completedFlight:{kind:'free',lastContactAt,startTs:12000,endTs:f.state.ms,endReason:'landed',distanceNm:5}});
}
test('completed shared landing informs next fly-by only with contextual consent',async t=>{
  const f=fixture(t,{placeMemory:true,contextualRecall:true});
  await recordLanding(f);
  await f.fly(121);
  assert.match(f.prompts[0],/Gemeinsame Landungen dort: 1/);
  assert.doesNotMatch(f.prompts[0],/SECRET-ICAO|8\.005/);
  f.finish(); await flush();
  assert.match(await askPlace(f,'Wann war das nochmal?'),/Letzte Landung/);
  f.finish(); await flush();
});
test('expired statement context and interrupted clips cannot anchor a question',async t=>{
  for (const interrupted of [false,true]) {
    const f=fixture(t);
    f.state.line='Dieser Flugplatz interessiert mich.';
    await f.fly(121);
    if(interrupted) { f.state.hold=true; await f.fly(1); f.state.hold=false; }
    else { f.finish(); await flush(); await f.fly(61); }
    assert.doesNotMatch(await askPlace(f,'Wie alt ist der?'),/Umgebungskarte/);
    f.finish(false); await flush();
  }
});
test('without contextual recall only an explicit history question retrieves the landing',async t=>{
  const f=fixture(t,{placeMemory:true});
  await recordLanding(f);
  await f.fly(121);
  assert.doesNotMatch(f.prompts[0],/Gemeinsame Landungen dort/);
  f.finish(); await flush();
  assert.match(await askPlace(f,'Wann sind wir dort gelandet?'),/Gemeinsame Landungen dort: 1/);
  f.finish(); await flush();
});
test('removing the memory during generation prevents stale speech',async t=>{
  const fs=require('node:fs'),path=require('node:path');
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'companion-places-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const f=fixture(t,{placeMemory:true,fileMemory:true,contextualRecall:true},dir);
  await recordLanding(f);
  f.state.stall=true;
  await f.fly(121);
  assert.match(f.prompts[0],/Gemeinsame Landungen dort: 1/);
  fs.unlinkSync(path.join(dir,fs.readdirSync(dir)[0]));
  f.state.resume();
  await flush();
  assert.equal(f.clips.length,0);
  assert.equal(f.output.getNextPlayback('desktop-audio','pc'),null);
});

test('out-of-sync contact keeps the shared visit without claiming a landing in the next conversation',async t=>{
  const f=fixture(t,{placeMemory:true,contextualRecall:true});
  await recordLanding(f,3200);
  await f.fly(121);
  assert.match(f.prompts[0],/Eine Landung ist nicht belegt/);
  assert.doesNotMatch(f.prompts[0],/Gemeinsame Landungen dort|SECRET-ICAO|lastContactAt/);
  f.finish(); await flush();
});

test('spontaneous lake wish gets a concrete readback before anything is saved',async t=>{
  const fs=require('node:fs');
  const dir=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'outing-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const f=fixture(t,{},null,dir);
  const items=()=>f.router.flightIdeas({profileId:f.profile.id,revision:1,operation:'list'}).items;
  f.state.outing={aircraftClass:'mep',categories:['traffic','ga']};
  f.tick({lat:48.27917,lon:8.42833,onGround:true,gsKts:0});
  f.state.lake=true;
  f.state.line='Ach der Bodensee, da würde ich auch mal gern hin.';
  await f.fly(122);
  assert.match(f.prompts[0],/Bodensee/);
  f.finish(); await flush();
  await askPlace(f,'Ja, das können wir gern mal machen.');
  assert.match(f.clips.at(-1),/zusammenstellen/);
  f.finish(); await flush();
  assert.deepEqual(items(),[]);
  await askPlace(f,'Ja.');
  assert.match(f.clips.at(-1),/EDTW.*EDTZ.*Bodensee/);
  f.finish(); await flush();
  assert.deepEqual(items(),[]);
  await askPlace(f,'Ja.');
  assert.equal(items()[0]?.reason,'Bodensee');
  f.finish(); await flush();
});

test('only an adopted outing informs related speech, never small talk or a later flight',async t=>{
  const fs=require('node:fs'),path=require('node:path');
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'outing-session-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const f=fixture(t,{},null,dir);
  f.tick({onGround:true});
  const store=require('./tracker-companion-ideas').createIdeaStore({pilotId:'a',directory:path.join(dir,'companion-ideas')});
  store.open(f.profile.id).add({from:'EDTW',to:'EDNY',reason:'Museum'});
  const request=(operation,patch={})=>f.router.flightIdeas({profileId:f.profile.id,revision:1,operation,...patch});
  const ideaId=request('list').items[0].id;
  const start=()=>request('start',{ideaId,from:'EDTF',to:'EDNY',reason:'INJECTED'});
  const ask=async (q,privateAudio=false)=>{
    const text=await askPlace(f,q);
    f.finish(privateAudio); await flush();
    return text;
  };
  assert.match(await ask('Wohin fliegen wir?'),/Ziel ist nicht bekannt/);
  assert.equal(request('start',{ideaId:'unknown',from:'EDTF',to:'EDNY'}).ok,false);
  const {token}=start();
  assert.ok(token);
  assert.doesNotMatch(await ask('Magst du Tee?'),/EDNY|Museum|Ausflug/);
  assert.match(await ask('Wohin fliegen wir?',true),/Freiburg.*EDTF.*Friedrichshafen.*EDNY.*Museum/);
  assert.doesNotMatch(f.prompts.at(-1),/INJECTED|EDTW|Ziel ist nicht bekannt/);
  f.router.pause();
  f.state.ms+=600000;
  f.tick();
  assert.match(await ask('Wohin fliegen wir?',true),/EDTF.*EDNY.*Museum/);
  f.state.ms+=8000;
  f.tick();
  assert.match(await ask('Freust du dich auf das Museum?',true),/EDNY.*Museum/);
  assert.ok(request('renew',{token}).ok);
  assert.equal(request('stop',{token:'old'}).ok,false);
  assert.ok(request('stop',{token}).ok);
  assert.doesNotMatch(await ask('Was ist unser Ziel?'),/EDNY|Museum/);
  assert.ok(start().ok);
  f.state.run={missionId:'m',runId:'r'};
  f.router.refresh();
  f.state.run=null;
  f.state.ms+=100;
  f.tick();
  assert.doesNotMatch(await ask('Wohin fliegen wir?'),/EDNY|Museum/);
  const changed=request('start',{ideaId,from:'EDTW',to:'EDTF'});
  assert.ok(changed.ok);
  assert.doesNotMatch(await ask('Was ist unser Ziel?',true),/EDNY|Museum/);
  assert.match(f.prompts.at(-1),/EDTW.*EDTF/);
  // A telemetry gap (sim menu, stutter) keeps the bound trip. Only sim stop ends it.
  f.state.ms+=121000;
  f.tick();
  assert.equal(request('renew',{token:changed.token}).bound,true);
  f.router.disconnect();
  f.tick();
  assert.equal(request('renew',{token:changed.token}).ok,false);
});

test('live trip survives browser closure, links a nearby lake once and ends on the recorder signal',async t=>{
  const fs=require('node:fs'),path=require('node:path');
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'outing-flight-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const f=fixture(t,{},null,dir);
  f.tick({onGround:true});
  const store=require('./tracker-companion-ideas').createIdeaStore({pilotId:'a',directory:path.join(dir,'companion-ideas')});
  store.open(f.profile.id).add({from:'EDTW',to:'EDNY',reason:'PRIVATE'});
  const request=(operation,patch={})=>f.router.flightIdeas({profileId:f.profile.id,revision:1,operation,...patch});
  const ideaId=request('list').items[0].id;
  const start=()=>request('start',{ideaId,from:'EDTW',to:'EDNY'});
  assert.equal(start().bound,true);
  await require('./tracker-companion-destinations').catalog();
  f.state.webClosed=true;
  f.state.lake=true;
  f.state.line='Jetzt sind wir schon am See.';
  f.tick({onGround:true,freeFlightReset:true});
  await f.fly(122);
  assert.equal(f.prompts.length,1);
  assert.match(f.prompts[0],/Bodensee.*Zielgebiet.*EDNY/);
  assert.doesNotMatch(f.prompts[0],/PRIVATE|Reisewunsch|EDTW/);
  f.finish(); await flush();
  await f.fly(600);
  assert.equal(f.prompts.length,1);
  assert.match(await askPlace(f,'Wohin fliegen wir?'),/EDTW.*EDNY/);
  f.finish(); await flush();
  f.state.ms+=1000;
  f.tick({onGround:true,completedFlight:{kind:'free',endReason:'landed'}});
  assert.match(await askPlace(f,'Wohin fliegen wir?'),/Ziel ist nicht bekannt/);
  f.finish(false); await flush();
  const next=start();
  await f.fly(2);
  f.tick({onGround:true,freeFlightReset:true});
  assert.equal(request('renew',{token:next.token}).ok,false);
});

test('after a recorded flight another flight can use the same topic without bypassing the cooldown',async t=>{
  const f=fixture(t);
  await f.fly(121);
  f.finish(); await flush();
  assert.equal(f.clips.length,1);
  await recordLanding(f);
  f.state.line='Hier ist noch ein Flugplatz.';
  await f.fly(122);
  assert.equal(f.clips.length,1);
  for(let i=0;i<60 && f.clips.length===1;i++) await f.fly(10);
  assert.equal(f.clips.length,2);
  f.finish(); await flush();
});

for(const outcome of ['yes','no','ambiguous','why','correction','replace','append','refuse','invented','follow','followYes','editAgain','only','more','delayed','deleted','during','mission','radio','late','interrupted','other']) test('researched place question '+outcome,async t=>{
  const fs=require('node:fs');
  const dir=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'visit-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  let release;
  const fetched=new Promise(r=>release=r);
  const calls=[];
  const backend={async request(op,input){
    calls.push(op);
    if(op==='resolve') return {a:{code:'EDTW'},b:{code:'EDNY',region:'Bodensee'}};
    if(op==='route') return {dist:60,minutes:36,gs:100,destination:'Friedrichshafen'};
    if(op==='story') return 'Ich freue mich auf den Ausflug!';
    if(op==='research') return fetched;
    if(op==='select') return {id:1,gedanke:'Ich hätte Lust auf ein bisschen Musik.'};
    throw Error(op);
  }};
  const f=fixture(t,{interests:['Jazzmusik']},null,dir,backend);
  f.state.visible=false;
  await f.fly(125);
  await askPlace(f,'Plane einen Flug an den Bodensee.');
  f.finish(); await flush();
  await askPlace(f,'Ja.');
  f.finish(); await flush();
  const request=(operation='list',ideaId)=>f.router.flightIdeas({profileId:f.profile.id,revision:1,operation,ideaId});
  const item=request().items[0];
  assert.ok(item);
  assert.equal(item.extra,undefined);
  assert.ok(calls.includes('research'));
  f.state.webClosed=true;
  if(outcome==='mission') {f.state.run={missionId:'m',runId:'r'};f.tick();f.state.run=null;}
  if(outcome==='radio') f.state.hold=true;
  release([['Jazzgarten','music',0.8]]);
  await flush();await f.fly(1);
  if(outcome==='mission') {assert.ok(!calls.includes('select'));return;}
  if(outcome==='radio') {
    assert.doesNotMatch(f.clips.at(-1),/Jazzgarten/);
    f.state.hold=false;await f.fly(1);
  }
  assert.match(f.clips.at(-1),/Jazzgarten/);
  if(outcome==='interrupted') {f.state.hold=true;f.tick();await flush();f.state.hold=false;await f.fly(1);}
  else { f.finish();await flush(); }
  if (['replace','append','refuse','invented','follow','followYes','editAgain','only','more','delayed'].includes(outcome)) {
    if (outcome.startsWith('follow')) {
      f.state.edit={bezug:'nachfrage'};
      await askPlace(f,'Warum gerade dort?');
      f.finish();await flush();
      if (outcome==='followYes') {
        await askPlace(f,'Ja.');
        assert.deepEqual(request().items[0],item);
        assert.match(f.clips.at(-1),/Jazzgarten.*aufnehmen/);
        f.finish();await flush();
        await askPlace(f,'Ja.');
        assert.equal(request().items[0].extra,'Jazzgarten');
        return;
      }
    }
    const activity=outcome==='invented'?'zum Segeln':'zum Baden';
    f.state.edit={bezug:outcome==='append'?'ergänzen':'ersetzen',aktivitaet:activity};
    if (outcome==='delayed') await f.fly(38);
    const prompt=await askPlace(f,outcome==='only'?'Lieber nur zum Baden.':'Oder lieber zum Baden?');
    assert.match(prompt,/Jazzgarten/);
    assert.deepEqual(request().items[0],item);
    f.finish();await flush();
    if (outcome==='more') {
      f.state.edit={bezug:'ergänzen',aktivitaet:'ein Picknick'};
      await askPlace(f,'Und dazu ein Picknick.');
      assert.match(f.clips.at(-1),/zum Baden - ein Picknick/);
      f.finish();await flush();
    }
    if (outcome==='editAgain') {
      f.state.edit.aktivitaet='zum Wandern';
      await askPlace(f,'Doch lieber zum Wandern.');
      f.finish();await flush();
    }
    if (outcome!=='invented') assert.match(f.clips.at(-1),/als Anlass/);
    f.state.edit=null;
    await askPlace(f,outcome==='refuse'?'Nein.':'Ja.');
    await flush();
    const saved=request().items[0];
    if (['refuse','invented'].includes(outcome)) assert.deepEqual(saved,item);
    else {
      assert.equal(saved.reason,outcome==='append'?'Bodensee - zum Baden':outcome==='editAgain'?'zum Wandern':outcome==='more'?'zum Baden - ein Picknick':'zum Baden');
      assert.equal(saved.id,item.id);
      assert.equal(saved.region,'Bodensee');
      assert.equal(saved.extra,undefined);
      assert.equal(calls.filter(c=>c==='story').length,2);
      assert.equal(calls.filter(c=>c==='research').length,1);
    }
    return;
  }
  if(outcome==='during') {
    const before=f.clips.length;
    f.state.heard='Warum gerade dort?';
    f.state.stallAnswer=true;
    f.state.ms+=100;
    const pending=f.router.handle(pcmToWav(Buffer.alloc(32000,4),16000),{capturedAt:f.state.ms});
    await flush();
    assert.match(f.prompts.at(-1),/Jazzgarten/);
    request('remove',item.id);
    f.state.resume();
    assert.equal((await pending).ok,false);
    assert.equal(f.clips.length,before);
    assert.deepEqual(request().items,[]);
    return;
  }
  if(outcome==='deleted') request('remove',item.id);
  if(outcome==='late') await f.fly(31);
  if(outcome==='other') {await askPlace(f,'Wie geht es dir?'); f.finish();await flush();}
  const vote=outcome==='yes'?'Oh ja, unbedingt!':outcome==='no'?'Nein.':outcome==='ambiguous'?'Ja, aber doch nicht.':'Ja.';
  const response=await askPlace(f,outcome==='why'?'Warum gerade dort?':outcome==='correction'?'Oder lieber am See spazieren gehen?':vote);
  if (['ambiguous','why','correction'].includes(outcome)) {
    assert.match(response,/Ich hätte Lust auf ein bisschen Musik.*Jazzgarten/);
    assert.doesNotMatch(response,/ausflugswunsch/);
    f.finish(); await flush();
    const later=await askPlace(f,'Ja.');
    assert.doesNotMatch(later,/Jazzgarten/);
  } else if (['deleted','late','interrupted','other'].includes(outcome)) {
    assert.doesNotMatch(response,/Jazzgarten/);
  }
  if(outcome==='deleted') assert.deepEqual(request().items,[]);
  else {
    const saved=request().items[0];
    assert.equal(saved.extra,['yes','radio'].includes(outcome)?'Jazzgarten':undefined);
    assert.equal(saved.reason,'Bodensee');
    assert.equal(saved.story,'Ich freue mich auf den Ausflug!');
  }
  assert.equal(calls.filter(c=>c==='research').length,1);
});

for(const erase of [false,true]) test('lake recall stays private and rechecks the local anecdote, erased='+erase,async t=>{
  const fs=require('node:fs'),path=require('node:path');
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'companion-episode-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const f=fixture(t,{placeMemory:true,fileMemory:true,sharedFlights:true,contextualRecall:true},dir);
  const memory=require('./tracker-companion-memory').createCompanionMemory({pilotId:'a',directory:dir,now:()=>f.state.ms});
  const notes=memory.open(f.profile,()=>true);
  const row={from:'EDTW',to:'EDNY',at:997,region:'Bodensee'};
  assert.ok(notes.recordOuting(row));
  assert.ok(notes.attachExperience(row,{plannedActivity:'baden gehen',fiction:'Ich habe kurz die Zehen ins Wasser gehalten.'}));
  notes.close();
  f.state.lake=true;
  f.state.stall=erase;
  f.state.line='Ich habe damals nur die Zehen ins Wasser gehalten.';
  await f.fly(122);
  assert.match(f.prompts[0],/fiktiveAnekdote.*Zehen/);
  assert.doesNotMatch(f.prompts[0],/Reisewunsch/);
  assert.doesNotMatch(f.logs.join(' '),/Zehen/);
  if (erase) {
    fs.unlinkSync(path.join(dir,fs.readdirSync(dir).find(n=>n.endsWith('.experiences.json'))));
    f.state.resume();
    await flush();
    assert.equal(f.clips.length,0);
  } else {
    f.finish(true);
    await flush();
    assert.ok(f.logs.includes('COMPANION_POI result=played'));
  }
});

test('G8 private playback pauses POI speech, direct answers still work, resume reopens opportunities',async t=>{
  const {state,fly,finish,router,clips,prompts}=fixture(t,{contextualRecall:true});
  state.visible=false;
  await fly(3);
  async function talk(heard,mode,value){
    state.heard=heard;
    state.conversation={mode,value};
    state.ms+=100;
    const result=await router.handle(pcmToWav(Buffer.alloc(32000,4),16000),{capturedAt:state.ms});
    assert.ok(result.ok,JSON.stringify(result));
    finish();await flush();
  }
  await talk('Ich möchte Ruhe.','pause','Ruhe');
  state.visible=true;
  await fly(300);
  assert.equal(clips.length,1);
  await talk('Wie geht es dir?','keep','');
  assert.match(prompts.at(-1),/derzeit pausiert/);
  await fly(200);
  assert.equal(clips.length,2);
  await talk('Lass uns wieder plaudern.','resume','plaudern');
  assert.match(prompts.at(-1),/derzeit pausiert/);
  await fly(190);
  assert.equal(clips.length,4);
  assert.match(prompts.at(-1),/Flugplatz/);
  finish();
});
