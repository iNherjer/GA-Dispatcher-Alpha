'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createCompanionIntercom}=require('./tracker-companion-intercom');
const {createTrackerVoiceService,pcmToWav}=require('./tracker-voice-service');
const profiles=require('../pax-companion-profile-core');
const wav=pcmToWav(Buffer.alloc(32000,4),16000);
const maren=profiles.fromTemplate(), lena=profiles.fromTemplate('lena');

function fixture(transcribe=async()=>({ok:true,text:'Wie lange noch?'}),options={}) {
  const state={now:10000,run:null}, prompts=[], intents=[];
  const output=createTrackerVoiceService({});
  const router=createCompanionIntercom({pilotId:'a',now:()=>state.now,readRun:()=>state.run,output,...options,
    voice:{provider:'gemini',apiKey:'mock',fetchRemote:async(url,request)=>{
      const body=JSON.parse(request.body);
      const tts=body.generationConfig?.speechConfig;
      const stt=body.contents[0].parts.some(p=>p.inline_data);
      if (!tts && !stt) prompts.push(request.body);
      const part=tts ? {inlineData:{data:'AQIDBA==',mimeType:'audio/L16;rate=24000'}} :
        {text:stt?'Wer bist du?':'Hallo!'};
      return {ok:true,status:200,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[part]}}]})};
    }},
    missionSpeech:{getActiveRun:()=>state.run,getExecutionView:()=>({allowedActions:state.cargo?[]:['pax_eta']}),
      voiceService:{transcribe},submitIntent:async req=>{intents.push(req);return {ok:true};}}});
  const select=(profile,revision,owner='a')=>router.configure(owner,{revision,
    selection:{schema:'ga.companion-selection.v1',enabled:!!profile,profile}});
  const mission=(id,cargo=false)=>{
    state.cargo=cargo;state.run=id?{missionId:'flight',runId:id,revision:1}:null;
    router.refresh();
  };
  const sample=()=>router.observe({lat:48,lon:8,onGround:true,inMenuOrMap:false,simPaused:false,observedAt:state.now});
  const ask=(capturedAt=++state.now)=>router.handle(wav,{capturedAt});
  return {state,router,output,prompts,intents,select,mission,sample,ask};
}

test('free flight -> cargo -> free flight requires fresh telemetry and cancels claimed audio',async()=>{
  const {select,sample,ask,output,mission,intents,prompts,state}=fixture();
  select(maren,1); sample();
  assert.equal((await ask()).ok,true);
  const job=output.getNextPlayback();
  assert.equal(job.text,'');
  const claim={clientId:'desktop',effectId:job.effectId};
  assert.equal(output.claimPlayback(claim).claimed,true);
  mission('cargo',true);
  assert.equal(output.renewPlayback(claim).continued,false);
  assert.equal(output.getAudio(job.effectId),null);
  assert.equal((await ask()).error,'pax_not_available');
  const at=state.now;
  sample();mission(null);
  assert.equal((await ask()).error,'pax_not_available');
  sample();
  assert.equal((await ask(at)).error,'pax_recipient_changed');
  assert.equal((await ask()).ok,true);
  assert.equal(prompts.length,2);
  assert.deepEqual(intents,[]);
  select(null,2);
  assert.equal(output.getNextPlayback(),null);
});

test('same profile renewal keeps the recording, switching and even switching back rejects old audio',async()=>{
  const {select,sample,state,ask,router,prompts,mission}=fixture();
  assert.equal(select(maren,1,'b'),false);
  select(maren,1);sample();
  const first=++state.now;
  state.now++;select(maren,1);
  assert.equal((await ask(first)).ok,true);
  select(lena,2);
  assert.equal(select(maren,1),false);
  assert.equal((await ask(first)).error,'pax_recipient_changed');
  assert.equal((await router.handle(wav)).ok,false);
  assert.equal((await ask()).ok,true);
  assert.match(prompts[1],/Lena/);
  assert.doesNotMatch(prompts[1],/Maren/);
  select(maren,3);
  assert.equal((await ask(first)).ok,false);
  mission('a');select(null,4);mission(null);sample();
  assert.equal((await ask()).error,'pax_not_available');
  select(maren,5);state.now+=90001;sample();
  assert.equal((await ask()).error,'pax_not_available');
});

for (const ok of [true,false]) test('late mission STT cannot send '+(ok?'an intent':'a fallback')+' to another run',async()=>{
  let resolve,begin;
  const waiting=new Promise(r=>{begin=r;});
  const {mission,ask,intents,select,sample}=fixture(()=>new Promise(r=>{resolve=r;begin();}));
  select(maren,1);sample();mission('a');
  const pending=ask();await waiting;
  mission(null);sample();mission('b');
  resolve(ok?{ok:true,text:'Wie lange noch?'}:{ok:false,error:'nothing_heard'});
  assert.equal((await pending).error,'pax_recipient_changed');
  assert.deepEqual(intents,[]);
});

test('normal mission keeps its own intent even with a companion selected',async()=>{
  const {mission,ask,intents,select,sample,prompts}=fixture();
  select(maren,1);sample();mission('a');
  assert.equal((await ask()).ok,true);
  assert.equal(intents[0].runId,'a');
  assert.deepEqual(prompts,[]);
});

test('companion clip stays out of persistent voice cache during concurrent writes',async t=>{
  const fs=require('node:fs/promises'),path=require('node:path');
  const dir=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'companion-test-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const storageFile=path.join(dir,'voice.json');
  const output=createTrackerVoiceService({storageFile,apiKey:'mock',fetchRemote:async()=>{throw Error('offline');}});
  const controller=new AbortController();
  t.after(()=>controller.abort());
  const effectId='companion:test';
  const playing=output.playCompanion({effectId,body:wav,contentType:'audio/wav'},controller.signal);
  const client={effectId,clientId:'desktop'};
  assert.equal(output.claimPlayback(client).claimed,true);
  output.request({effectId:'ordinary',text:'Test',synthesizeAudio:false});
  await output.wait('ordinary');
  await output.flushPersistence();
  assert.doesNotMatch(await fs.readFile(storageFile,'utf8'),/companion:test/);
  assert.deepEqual(await fs.readdir(storageFile+'.audio').catch(e=>{if(e.code==='ENOENT') return []; throw e;}),[]);
  output.releasePlayback({...client,completed:true});
  assert.equal(await playing,true);
  assert.equal(output.getAudio(effectId),null);
  await output.flushPersistence();
});

const {handleVoiceRelay}=require('./tracker-voice-relay-core');
const setMode=(router,mode,view=router.snapshot())=>handleVoiceRelay(null,{
  action:'companion_control',clientId:'map',mode,instance:view?.instance,version:view?.version
},null,null,router);

test('map mute revokes audio, survives renewal and missions without muting mission PAX',async()=>{
  const {router,output,sample,select,ask,mission,intents}=fixture();
  assert.equal(router.snapshot(),null);
  select(maren,1);sample();
  const start=router.snapshot();
  assert.deepEqual(Object.keys(start).sort(),['instance','mode','name','reason','version']);
  assert.equal(start.reason,'ready');
  assert.equal((await ask()).ok,true);
  assert.ok(output.getNextPlayback());
  assert.equal(setMode(router,'off').ok,true);
  assert.equal(output.getNextPlayback(),null);
  assert.equal(setMode(router,'on',start).ok,false);
  select(maren,1);
  assert.equal((await ask()).ok,false);
  mission('m');
  assert.equal(router.snapshot().reason,'mission');
  assert.equal(setMode(router,'on').ok,false);
  assert.equal((await ask()).ok,true);
  assert.equal(intents.length,1);
  mission(null);sample();
  assert.equal(router.snapshot().mode,'off');
  assert.equal(setMode(router,'on').companion.reason,'ready');
  assert.equal((await ask()).ok,true);
  select(null,2);
  assert.equal(router.snapshot(),null);
});

test('ten minutes quiet, then a fresh session without queued questions',async()=>{
  const {state,router,select,sample,ask}=fixture();
  select(maren,1);sample();
  const before=++state.now;
  assert.equal(setMode(router,'quiet').ok,true);
  for (let i=0;i<10;i++) {
    state.now+=59999;
    select(maren,1);sample();
    assert.equal(router.snapshot().mode,'quiet');
  }
  state.now+=10;sample();
  assert.equal(router.snapshot().reason,'ready');
  assert.equal((await ask(before)).ok,false);
  select(null,2);
});

test('stale map commands cannot change another profile or reactivate after disconnect',()=>{
  const {state,router,select,sample}=fixture();
  select(maren,1);sample();
  const old=setMode(router,'off').companion;
  state.now+=91000;
  assert.equal(router.snapshot(),null);
  select(maren,1);sample();
  assert.equal(router.snapshot().mode,'off');
  assert.equal(setMode(router,'on',old).ok,false);
  select(lena,2);
  assert.equal(router.snapshot().mode,'on');
  assert.equal(setMode(router,'off',old).ok,false);
  assert.equal(setMode(router,'off',{...router.snapshot(),instance:'other'}).ok,false);
  assert.equal(setMode(router,'invalid').ok,false);
  assert.equal(router.snapshot().name,'Lena');
});

test('a same-name profile edit revokes stale controls, a heartbeat keeps them valid',()=>{
  const {router,select,sample}=fixture();
  select(maren,1);sample();
  const old=router.snapshot();
  select(maren,1);
  assert.equal(router.snapshot().version,old.version);
  select(profiles.update(maren,{knowsMultitool:false}),2);
  assert.equal(setMode(router,'off',old).ok,false);
  assert.equal(router.snapshot().mode,'on');
  const muted=setMode(router,'off').companion;
  select(maren,3);
  assert.equal(router.snapshot().mode,'off');
  assert.equal(setMode(router,'on',muted).ok,false);
});

const fs=require('node:fs'),path=require('node:path');
function desktop(t) {
  const selectionDirectory=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'companion-selection-'));
  t.after(()=>fs.rmSync(selectionDirectory,{force:true,recursive:true}));
  const restart=(options={})=>fixture(undefined,{selectionDirectory,...options});
  const file=()=>path.join(selectionDirectory,fs.readdirSync(selectionDirectory)[0]);
  return {restart,file,selectionDirectory};
}

test('standalone desktop starts at parking, no web renewal, mission preempts and requires fresh telemetry',async t=>{
  const {restart}=desktop(t);
  const old=restart();
  assert.ok(old.select(maren,7));
  const {router,sample,state,ask,mission,prompts,select}=restart();
  assert.equal(router.snapshot().reason,'no_flight');
  assert.equal(setMode(router,'off',old.router.snapshot()).ok,false);
  sample();
  state.now+=120000;
  sample();
  assert.equal((await ask()).ok,true);
  mission('cargo',true);
  assert.equal(router.snapshot().reason,'mission');
  mission(null);
  assert.equal(router.snapshot().reason,'no_flight');
  sample();
  assert.equal((await ask()).ok,true);
  assert.equal(prompts.length,2);
  assert.ok(select(null,8));
});

test('persistent off, per pilot isolation and a disabled revision block stale browser selection',t=>{
  const {restart,file}=desktop(t);
  const first=restart();
  first.select(maren,10);
  assert.ok(setMode(first.router,'off').ok);
  const second=restart();
  assert.ok(second.select(maren,10));
  assert.equal(second.router.snapshot().mode,'off');
  assert.equal(restart({pilotId:'b'}).router.snapshot(),null);
  assert.ok(second.select(lena,11));
  assert.equal(restart().router.snapshot().mode,'on');
  assert.ok(second.select(null,12));
  assert.doesNotMatch(fs.readFileSync(file(),'utf8'),/Maren|Lena|mock/);
  const third=restart();
  assert.equal(third.select(lena,11),false);
  assert.equal(third.select(maren,12),false);
  assert.equal(third.router.snapshot(),null);
  assert.ok(third.select(maren,13));
});

test('quiet remembers its deadline and a renewal never rewrites the file',t=>{
  const {restart,file}=desktop(t);
  const first=restart();
  first.select(maren,1);
  first.state.now+=1000;
  assert.ok(setMode(first.router,'quiet').ok);
  const second=restart();
  fs.utimesSync(file(),1,1);
  second.select(maren,1);
  assert.equal(fs.statSync(file()).mtimeMs,1000);
  second.state.now=610999;
  assert.equal(second.router.snapshot().mode,'quiet');
  second.state.now++;
  assert.equal(second.router.snapshot().mode,'on');
});

test('invalid file or foreign owner never starts a companion or disables mission routing',async t=>{
  const {restart,file}=desktop(t);
  restart().select(maren,1);
  const data=JSON.parse(fs.readFileSync(file()));
  for (const raw of ['{',JSON.stringify({...data,owner:'foreign'}),JSON.stringify({...data,mode:'invalid'})]) {
    fs.writeFileSync(file(),raw);
    const {router,mission,ask}=restart();
    assert.equal(router.snapshot(),null);
    mission('normal');
    assert.equal((await ask()).ok,true);
  }
});

test('a disable received without voice credentials supersedes the last saved selection',t=>{
  const {restart}=desktop(t);
  restart().select(maren,1);
  assert.ok(restart({voice:null}).select(null,2));
  assert.equal(restart().router.snapshot(),null);
});

test('failed save mutes immediately, reports failure and retries without web renewal',t=>{
  const {restart,selectionDirectory}=desktop(t);
  const {router,select,state}=restart();
  select(maren,1);
  // Simulate an unavailable data directory without relying on permission bits.
  const backup=selectionDirectory+'-offline';
  fs.renameSync(selectionDirectory,backup);
  try {
    fs.writeFileSync(selectionDirectory,'blocked');
    assert.equal(setMode(router,'off').ok,false);
    assert.equal(router.snapshot().mode,'off');
  } finally {
    fs.unlinkSync(selectionDirectory);
    fs.renameSync(backup,selectionDirectory);
  }
  state.now+=30001;
  router.refresh();
  assert.equal(restart().router.snapshot().mode,'off');
});

test('lookout aborts active and queued tile loads on mission, pause, edit, mute and disconnect',async()=>{
  const {createLookout}=require('./tracker-companion-lookout');
  const requests=[];
  const lookout=createLookout({fetchRemote:async(url,{signal})=>{
    if (url.endsWith('/planet')) return {ok:true,json:async()=>({tiles:['https://tiles.openfreemap.org/planet/test/{z}/{x}/{y}.pbf']})};
    requests.push(signal);
    return new Promise(resolve=>signal.addEventListener('abort',()=>resolve(null),{once:true}));
  }});
  const {router,mission,sample,select,state,output,prompts}=fixture(undefined,{lookout});
  const tick=async(patch={})=>{
    router.observe({lat:48,lon:8,onGround:false,inMenuOrMap:false,simPaused:false,gsKts:80,observedAt:++state.now,...patch});
    await new Promise(resolve=>setImmediate(resolve));
  };
  select(maren,1); sample();
  await tick({onGround:true});
  assert.equal(requests.length,0);
  await tick();
  assert.equal(requests.length,4);
  mission('cargo',true);
  await tick();
  assert.ok(requests.every(s=>s.aborted));
  assert.equal(requests.length,4);
  mission(null);
  await tick();
  assert.equal(requests.length,8);
  await tick({simPaused:true});
  assert.ok(requests.every(s=>s.aborted));
  await tick();
  assert.equal(requests.length,12);
  select(lena,2);
  assert.ok(requests.every(s=>s.aborted));
  await tick();
  assert.equal(requests.length,16);
  setMode(router,'off');
  await tick();
  assert.equal(requests.length,16);
  assert.ok(requests.every(s=>s.aborted));
  setMode(router,'on');
  await tick();
  router.disconnect();
  assert.ok(requests.every(s=>s.aborted));
  select(profiles.update(lena,{traits:{initiative:0}}),3);
  await tick();
  assert.equal(requests.length,20);
  assert.equal(output.getNextPlayback(),null);
  assert.deepEqual(prompts,[]);
});

test('flight ideas via targeted relay require current owner, revision and free flight',t=>{
  const {restart,selectionDirectory}=desktop(t);
  const {router,mission,select}=restart();
  const {handleVoiceRelay}=require('./tracker-voice-relay-core');
  const list=(patch={})=>handleVoiceRelay(null,{clientId:'web',action:'companion_ideas',operation:'list',
    profileId:maren.id,revision:7,...patch},null,null,router);
  const store=require('./tracker-companion-ideas').createIdeaStore({pilotId:'a',directory:path.join(selectionDirectory,'companion-ideas')});
  store.open(maren.id).add({from:'EDTL',to:'EDNY',reason:'See',text:'PRIVATE'});
  assert.equal(list().ok,false);
  select(maren,7);
  const data=list();
  assert.equal(data.items.length,1);
  assert.doesNotMatch(JSON.stringify(data),/PRIVATE/);
  assert.equal(list({stamp:data.stamp}).items,undefined);
  assert.equal(list({revision:6}).ok,false);
  assert.equal(list({profileId:lena.id}).ok,false);
  mission('flight');
  assert.equal(list().ok,false);
  mission(null);
  assert.deepEqual(list({operation:'remove',ideaId:data.items[0].id}).items,[]);
  assert.deepEqual(list().items,[]);
});

test('an outing without simulator data expires, only real telemetry binds it',t=>{
  const {restart,selectionDirectory}=desktop(t);
  const {router,select,state,sample}=restart();
  select(maren,7);
  const library=require('./tracker-companion-ideas').createIdeaStore({pilotId:'a',directory:path.join(selectionDirectory,'companion-ideas')}).open(maren.id);
  library.add({from:'EDTW',to:'EDNY',reason:''});
  const request=(operation,token)=>router.flightIdeas({profileId:maren.id,revision:7,operation,token,
    ideaId:library.list()[0].id,from:'EDTW',to:'EDNY'});
  const pending=request('start');
  assert.equal(pending.bound,false);
  state.now+=121000;
  assert.equal(request('renew',pending.token).ok,false);
  const next=request('start');
  sample();
  assert.equal(request('renew',next.token).bound,true);
  router.disconnect();
  assert.equal(request('renew',next.token).ok,false);
});

test('a bound outing survives the sim menu and telemetry gaps, sim stop ends it',t=>{
  const {restart,selectionDirectory}=desktop(t);
  const {router,select,state,sample}=restart();
  select(maren,7);
  const library=require('./tracker-companion-ideas').createIdeaStore({pilotId:'a',directory:path.join(selectionDirectory,'companion-ideas')}).open(maren.id);
  library.add({from:'EDTW',to:'EDNY',reason:''});
  const request=(operation,token)=>router.flightIdeas({profileId:maren.id,revision:7,operation,token,
    ideaId:library.list()[0].id,from:'EDTW',to:'EDNY'});
  sample();
  const started=request('start');
  assert.equal(started.bound,true);
  // ESC menu: the tracker pauses the companion, a menu sample is invalid input.
  router.pause();
  router.observe({lat:48,lon:8,onGround:true,inMenuOrMap:true,simPaused:false,observedAt:state.now});
  state.now+=10*60000;
  assert.equal(router.snapshot().reason,'no_flight');
  assert.equal(request('renew',started.token).bound,true);
  sample();
  assert.equal(router.snapshot().reason,'ready');
  // A stutter longer than the sample gap.
  state.now+=8000;
  sample();
  assert.equal(request('renew',started.token).bound,true);
  router.disconnect();
  assert.equal(request('renew',started.token).ok,false);
});

test('unavailable mission status blocks trip commands without throwing out of the relay',t=>{
  const {restart}=desktop(t);
  let broken=false;
  const {router,select}=restart({readRun:()=>{if(broken) throw Error('unavailable');return null;}});
  select(maren,7);
  broken=true;
  const list=()=>router.flightIdeas({profileId:maren.id,revision:7,operation:'list'});
  assert.equal(list().ok,false);
  broken=false;
  assert.equal(list().ok,true);
});

test('muted companion cannot bind a new trip to an expired telemetry sample',t=>{
  const {restart,selectionDirectory}=desktop(t);
  const {router,select,state,sample}=restart();
  select(maren,7);
  sample();
  assert.ok(setMode(router,'off').ok);
  state.now+=6000;
  const library=require('./tracker-companion-ideas').createIdeaStore({pilotId:'a',directory:path.join(selectionDirectory,'companion-ideas')}).open(maren.id);
  library.add({from:'EDTW',to:'EDNY',reason:''});
  const owner={profileId:maren.id,revision:7};
  const started=router.flightIdeas({...owner,operation:'start',ideaId:library.list()[0].id,from:'EDTW',to:'EDNY'});
  assert.equal(started.bound,false);
  assert.ok(setMode(router,'on').ok);
  sample();
  assert.equal(router.flightIdeas({...owner,operation:'renew',token:started.token}).bound,true);
});

test('C17 desktop acknowledgement precedes playback and a mission abort cannot retain a turn',async()=>{
  for (const interrupt of [false,true]) {
    const lines=[];
    const {select,sample,ask,output,mission}=fixture(undefined,{previewLog:line=>lines.push(line)});
    select(maren,1); sample();
    assert.equal((await ask()).ok,true);
    const events=()=>lines.filter(line=>line.startsWith('COMPANION_TURN')).map(line=>line.match(/event=(\w+)/)[1]);
    assert.deepEqual(events(),['received','transcribing','recognized','generating','reply_ready','audio_ready','queued']);
    const claim={clientId:'desktop',effectId:output.getNextPlayback().effectId};
    assert.ok(output.claimPlayback(claim).claimed);
    if (interrupt) mission('cargo',true);
    else output.releasePlayback({...claim,completed:true});
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(events().slice(7),interrupt?['aborted']:['completed','followup']);
    assert.match(lines.filter(line=>line.startsWith('COMPANION_TURN')).at(-1),interrupt?/after=queued reason=stale_turn/:/stored=yes/);
    assert.doesNotMatch(lines.join(' '),/Maren|Hallo|Wer bist|mock|companion:/i);
  }
});

test('new core through the router: a recording during the answer is acknowledged and held, the shared model router is passed on (plan §23.12)',async()=>{
  let shared=0;
  const real=createTrackerVoiceService({});
  const output={...real,modelRouter:()=>{shared++;return real.modelRouter();}};
  const {select,sample,ask,state}=fixture(undefined,{core:'v2',output});
  select(maren,1); sample();
  assert.equal((await ask()).ok,true);
  assert.ok(shared>0);
  const job=output.getNextPlayback(),claim={clientId:'desktop',effectId:job.effectId};
  assert.equal(output.claimPlayback(claim).claimed,true);
  state.now+=1000; sample();
  const held=await ask();
  assert.equal(held.ok,true); assert.equal(held.held,true); assert.equal(held.companion,true);
  output.releasePlayback({...claim,completed:true});
  let next=null;
  for (let i=0;i<200 && !next;i++) { await new Promise(resolve=>setTimeout(resolve,5)); next=output.getNextPlayback(); }
  assert.notEqual(next?.effectId,job.effectId,'the held recording is answered');
  assert.ok(next);
  select(null,2);
});

test('own remark from map to speaker: own audio is no disturbance, heard at the claim, a held radio key stops it (plan §23.13)',async()=>{
  const lines=[], place=(tags,name)=>({tags:{...tags,name},lat:48,lon:8});
  const elements=[place({historic:'castle'},'Testburg'),place({aeroway:'aerodrome'},'Testfeld')];
  const {select,state,router,output}=fixture(undefined,{core:'v2',previewLog:line=>lines.push(line),tools:{log:line=>lines.push(line),
    createSurroundings:()=>({update:async()=>true,readyElements:()=>({elements,partial:false}),lookup:async()=>({status:'ok',features:[]})})}});
  let seq=0,s=0;
  const profile={...maren,interests:[],traits:{...maren.traits,initiative:10,curiosity:0}};
  select(profile,1);
  const keys=(radio=0)=>assert.equal(router.activity.accept([++seq,state.now,0,radio,0].join(',')),true);
  // Kreis um das Objekt, damit es in Reichweite bleibt.
  const second=(report=true)=>{
    state.now+=1000; s++;
    if (s%30===0) select(profile,1); // die App erneuert die Auswahl laufend
    if (report) keys();
    const a=s*45/1200;
    router.observe({lat:48+1200*Math.sin(a)/111320,lon:8+1200*Math.cos(a)/(111320*Math.cos(48*Math.PI/180)),hdg:((360-a*180/Math.PI)%360+360)%360,
      onGround:false,gsKts:90,aglFt:2500,altFt:3000,bankDeg:5,vsFpm:0,inMenuOrMap:false,simPaused:false,observedAt:state.now});
  };
  const fly=async(seconds,report)=>{
    for (let i=0;i<seconds;i++) {
      second(report); await new Promise(setImmediate);
      const job=output.getNextPlayback();
      if (job) return job;
    }
    for (let i=0;i<40;i++) { await new Promise(resolve=>setTimeout(resolve,5)); const job=output.getNextPlayback(); if (job) return job; }
    return null;
  };
  const finish=async job=>{ const claim={clientId:'desktop',effectId:job.effectId}; assert.equal(output.claimPlayback(claim).claimed,true);
    second(); output.releasePlayback({...claim,completed:true}); await new Promise(resolve=>setTimeout(resolve,20)); };
  const steps=()=>lines.filter(line=>/kind=remark event=/.test(line)).map(line=>line.match(/event=(\w+)/)[1]);
  await fly(240,false);
  for (let job;(job=output.getNextPlayback());) await finish(job);
  await fly(200,false);
  assert.deepEqual(steps(),[],'no desktop report: silent');
  const first=await fly(200);
  assert.ok(first,lines.join('\n'));
  await finish(first);
  assert.deepEqual(steps(),['started','completed']);
  const next=await fly(420);
  assert.equal(output.claimPlayback({clientId:'desktop',effectId:next.effectId}).claimed,true);
  state.now+=1000; keys(1);
  assert.equal(output.getAudio(next.effectId),null,'radio key: silent at once');
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.deepEqual(steps(),['started','completed','started','aborted']);
  assert.doesNotMatch(lines.filter(line=>/REMARK|INITIATIVE/.test(line)).join('\n'),/Testburg|Testfeld/);
  select(null,2);
});

test('stomach value beside the profile: missing or late values are accepted, kept per profile and survive a restart',()=>{
  const directory=require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'companion-stomach-'));
  try {
    const {router}=fixture(undefined,{selectionDirectory:directory});
    const {createSelectionStore}=require('./tracker-companion-selection');
    const saved=()=>createSelectionStore({directory,pilotId:'a'}).load().command.selection;
    const send=(revision,stomach,profile=maren)=>router.configure('a',{revision,
      selection:{schema:'ga.companion-selection.v1',enabled:true,profile,...(stomach===undefined?{}:{stomach})}});
    assert.equal(send(1),true);
    assert.equal('stomach' in saved(),false);
    assert.equal(send(1,8),true,'same revision, value arrives later');
    assert.equal(saved().stomach,8);
    assert.equal(send(2),true,'older web version');
    assert.equal(saved().stomach,8);
    assert.equal(send(3,99),true,'an invalid value never costs the profile');
    assert.equal(saved().stomach,8);
    const other=require('../pax-companion-profile-core').fromTemplate('lena');
    assert.equal(send(4,undefined,other),true);
    assert.equal('stomach' in saved(),false);
    assert.equal(send(5),true);
    assert.equal(saved().stomach,8);
    const next=fixture(undefined,{selectionDirectory:directory}).router;
    next.configure('a',{revision:6,selection:{schema:'ga.companion-selection.v1',enabled:true,profile:maren}});
    assert.equal(saved().stomach,8);
  } finally { require('node:fs').rmSync(directory,{recursive:true,force:true}); }
});

test('Gesprächsanfang: der Router reicht das Gedächtnis an den Werkzeugkasten weiter (Umbauplan §23.14)', () => {
  const module=require('./tracker-companion-toolbox'), original=module.createCompanionToolbox;
  let given;
  module.createCompanionToolbox=options=>{ given=options; return original(options); };
  try { fixture(undefined,{core:'v2',tools:{log(){}}}); } finally { module.createCompanionToolbox=original; }
  assert.deepEqual(Object.keys(given.memory).sort(),['holds','opener','take','told']);
});
