'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const profiles=require('../pax-companion-profile-core');
const {createCompanionIntercom}=require('./tracker-companion-intercom');
const {createTrackerVoiceService}=require('./tracker-voice-service');

function fixture({initiative=10,logFailure=false}={}) {
  const state={ms:10000,mission:false,renew:true,desktop:true,held:false,key:false,reads:0,requests:0};
  const now=()=>state.ms;
  const logs=[];
  const output=createTrackerVoiceService({now});
  const router=createCompanionIntercom({
    pilotId:'secret-pilot',now,readRun:()=>state.mission?{missionId:'cargo',runId:'other'}:null,
    output:{companionAudioState:()=>{state.reads++;return output.companionAudioState();},
      watchCompanionAudio:()=>assert.fail('preview must not subscribe'),
      playCompanion:()=>assert.fail('preview must not play')},
    voice:{provider:'gemini',apiKey:'mock',fetchRemote:async()=>{state.requests++;throw Error('offline');}},
    previewLog:line=>{logs.push(line);if(logFailure)throw Error('disk');}
  });
  const maren=profiles.update(profiles.fromTemplate(),{traits:{initiative}});
  let profile=maren,revision=1,seq=0;
  function select(next=profile) {
    if(next!==profile){revision++;profile=next;}
    assert.ok(router.configure('secret-pilot',{revision,selection:{schema:'ga.companion-selection.v1',enabled:true,profile}}));
  }
  select();
  function sample(patch={}) {
    if(state.renew && (now()-10000)%30000===0) select();
    if(state.desktop) {
      if(state.key) state.lastPress=now();
      router.activity.accept([++seq,now(),+state.key,+state.held,state.lastPress||0].join(','));
    }
    router.observe({lat:48.987654,lon:8.4321,observedAt:now(),simPaused:false,inMenuOrMap:false,
      onGround:false,bankDeg:3,vsFpm:20,gsKts:110,aglFt:3000,...patch});
  }
  function advance(seconds,patch) {
    for(let i=0;i<seconds*2;i++){state.ms+=500;sample(patch);}
  }
  sample();
  return {state,logs,output,router,select,maren,sample,advance};
}

test('real intercom path previews once, scans once, never sends, plays or identifies',()=>{
  const {advance,logs,state,router,output}=fixture();
  advance(119.5);
  assert.equal(state.reads,0);
  advance(0.5);
  advance(600);
  assert.deepEqual(logs,['COMPANION_PREVIEW elapsedSec=120 event=cruise reason=would_speak externalRadio=unknown']);
  assert.equal(state.reads,1);
  assert.equal(state.requests,0);
  assert.equal(output.getNextPlayback(),null);
  assert.doesNotMatch(JSON.stringify(router.publicStatus()),/preview|cruise/i);
});

test('missing telemetry, zero initiative, expired selection and mission suppress preview',()=>{
  for(const block of ['unknown','zero','expired','mission','muted']){
    const {state,advance,logs,router}=fixture({initiative:block==='zero'?0:10});
    if(block==='expired') state.renew=false;
    if(block==='mission') state.mission=true;
    if(block==='muted') router.control({...router.snapshot(),mode:'off'});
    advance(180,block==='unknown'?{bankDeg:null}:{});
    assert.deepEqual(logs,[],block);
    assert.equal(state.reads,0);
  }
});

test('mission and profile changes restart stability but preserve pilot cooldown',()=>{
  const {advance,state,logs,select,maren}=fixture();
  advance(115);
  state.mission=true;advance(12);state.mission=false;
  advance(120);
  assert.equal(logs.length,0);
  advance(.5);
  assert.match(logs[0],/would_speak/);
  select(profiles.duplicate(maren));
  advance(121);
  assert.match(logs[1],/cooldown/);
  assert.equal(logs.length,2);
});

test('a pause, mute or failed log cannot generate a second decision for the same phase',()=>{
  const {advance,logs,router}=fixture({logFailure:true});
  advance(121);advance(20,{simPaused:true});advance(130);
  router.control({...router.snapshot(),mode:'off'});advance(10);
  router.control({...router.snapshot(),mode:'on'});advance(130);
  assert.equal(logs.length,1);
  assert.equal(router.snapshot().reason,'ready');
});

test('blocked previews distinguish stale desktop, radio hold, recent speech and real warning',()=>{
  for(const reason of ['desktop_unknown','radioHold','recording','recent_talk','warning']){
    const {advance,state,logs,output}=fixture();
    advance(100);
    if(reason==='desktop_unknown') state.desktop=false;
    if(reason==='radioHold') state.held=true;
    if(reason==='warning') output.enqueueWarning({effectId:'terrain',kind:'terrain',clips:['taws-whoop']});
    state.key=reason==='recent_talk' || reason==='recording';
    advance(5);
    if(reason==='recent_talk') state.key=false;
    advance(30);
    assert.equal(logs.length,1);
    assert.ok(logs[0].includes('reason='+reason+' '),logs[0]);
    if(reason==='warning') assert.equal(output.getNextPlayback().effectId,'terrain');
  }
});

test('a pending note blocks the preview without consuming the next spoken confirmation',async()=>{
  const {createCompanionRuntime}=require('./tracker-companion-runtime');
  const {createCompanionMemory}=require('./tracker-companion-memory');
  const {createCompanionActivity}=require('./tracker-companion-activity');
  const {createInitiativePreview}=require('./tracker-companion-initiative');
  let ms=10000,seq=0;
  const now=()=>ms,logs=[],spoken=[];
  const desktop=createCompanionActivity({now,output:createTrackerVoiceService({now})});
  const preview=createInitiativePreview({now,desktop,write:line=>logs.push(line)});
  const memory=createCompanionMemory({directory:null,pilotId:'a',now});
  const voice={provider:'gemini',apiKey:'mock',fetchRemote:async(url,options)=>{
    const body=JSON.parse(options.body),prompt=body.contents[0].parts[0].text;
    const tts=body.generationConfig?.speechConfig;
    if(tts) spoken.push(prompt);
    const part=tts?{inlineData:{data:'AQIDBA==',mimeType:'audio/L16;rate=24000'}}:
      {text:JSON.stringify(prompt.startsWith('Fordert')?{task:true}:{action:'remember',key:'Getränk',text:'mein Getränk ist Tee'})};
    return {ok:true,status:200,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[part]}}]})};
  }};
  const rt=createCompanionRuntime({pilotId:'a',voice,preview,memory,now,missionActive:()=>false,play:async()=>true});
  rt.configure('a',{schema:'ga.companion-selection.v1',enabled:true,profile:profiles.fromTemplate()});
  const sample=()=>{
    desktop.accept([++seq,ms,0,0,0].join(','));
    rt.observe({observedAt:ms,lat:48,lon:8,onGround:false,inMenuOrMap:false,simPaused:false,
      aglFt:3000,vsFpm:0,bankDeg:0,gsKts:105});
  };
  for(;ms<=130000;ms+=500){
    sample();
    if(ms===120000) await rt.ask(rt.state().sessionId,'Merk dir, mein Getränk ist Tee.',null,ms);
  }
  assert.deepEqual(logs,['COMPANION_PREVIEW elapsedSec=120 event=cruise reason=confirmation externalRadio=unknown']);
  await rt.ask(rt.state().sessionId,'Ja.',null,ms);
  assert.match(spoken.at(-1),/für dieses Gespräch/);
  assert.equal(spoken.length,2);
});
