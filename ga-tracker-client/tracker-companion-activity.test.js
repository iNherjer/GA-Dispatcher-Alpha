'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createCompanionActivity}=require('./tracker-companion-activity');
const {createInitiative}=require('./tracker-companion-initiative');
const {createTrackerVoiceService,pcmToWav}=require('./tracker-voice-service');
const {cruise}=require('../tools/flight-companion-initiative.cjs');

test('strict snapshots expire and a late older packet cannot undo a rapid press',()=>{
  let t=10000;
  const desktop=createCompanionActivity({now:()=>t});
  assert.equal(desktop.snapshot().recording,undefined);
  for(const s of ['1,10000,1,1','1,10000,1,2,0','1,10001,0,0,0','1,2000,0,0,0','1,10000,1,1,10001','1,10000,1,1,0,extra'])
    assert.equal(desktop.accept(s),false);
  assert.equal(desktop.accept('1,10000,0,0,0'),true);
  assert.equal(desktop.snapshot().recording,false);
  let stopped=0;
  const off=desktop.watch('companion:a',()=>stopped++);
  t+=20;
  assert.equal(desktop.accept('3,10020,0,0,10010'),true);
  assert.equal(desktop.accept('2,10010,1,0,10010'),false);
  assert.equal(stopped,1);
  assert.equal(desktop.snapshot().recording,true);
  t+=3000;
  assert.equal(desktop.snapshot().recording,false);
  t+=2001;
  assert.equal(desktop.snapshot().radioHold,undefined);
  off();
});

function fixture(patch={}) {
  let ms=10000,seq=0;
  const now=()=>ms;
  const output=createTrackerVoiceService({now});
  const desktop=createCompanionActivity({now,output});
  const policy=createInitiative({now,random:()=>0,desktop});
  const notify=(key,held)=>desktop.accept([++seq,ms,key,held,key?ms:0].join(','));
  function sample() {
    return policy.observe({...cruise,observedAt:ms,initiative:7,...patch});
  }
  for(let i=0;i<240;i++){notify(0,0);sample();ms+=500;}
  return {output,desktop,notify,policy,sample,advance:delta=>{ms+=delta;}};
}

test('even a known desktop idle state cannot establish external radio silence',()=>{
  const {sample}=fixture({radio:undefined});
  assert.equal(sample().reason,'radio');
});

test('recording, radio hold, other audio and warnings revoke only spontaneous audio',async()=>{
  for(const event of ['press','hold','warning','other','complete']){
    const {output,desktop,notify,policy,sample}=fixture();
    const {opportunity:token}=sample();
    const body=pcmToWav(Buffer.alloc(32000,4),16000);
    const playback=(signal,effectId)=>output.playCompanion({effectId,body,contentType:'audio/wav'},signal);
    const pending=policy.play(token,'Alles gut?',playback);
    const claim={clientId:'desktop',effectId:token.effectId};
    assert.equal(output.claimPlayback(claim).claimed,true);
    assert.equal(desktop.snapshot().audioBusy,true);
    assert.equal(desktop.snapshot(token.effectId).audioBusy,false);
    assert.equal(sample().reason,'pending');
    const other=new AbortController();
    let competing;
    if(event==='press') notify(1,0);
    if(event==='hold') notify(0,1);
    if(event==='warning') output.enqueueWarning({effectId:'warn',kind:'terrain',clips:['taws-whoop']});
    if(event==='other') competing=playback(other.signal,'companion:ordinary');
    if(event==='complete') output.releasePlayback({...claim,completed:true});
    assert.equal(await pending,event==='complete',event);
    assert.equal(output.getAudio(token.effectId),null);
    if(event==='warning') {
      assert.equal(desktop.snapshot().warning,true);
      assert.equal(output.getNextPlayback().effectId,'warn');
    }
    if(event==='other') {
      assert.equal(output.getNextPlayback().effectId,'companion:ordinary');
      other.abort();await competing;
    }
  }
});

test('fresh telemetry cannot keep an opportunity alive without desktop reports',()=>{
  const {policy,sample,advance}=fixture();
  const {opportunity}=sample();
  advance(3000);
  assert.equal(sample().reason,'pending');
  advance(2000);
  assert.equal(sample().cancelled,true);
  assert.equal(opportunity.signal.aborted,true);
  assert.equal(policy.valid(opportunity),false);
});

test('queued warnings block an opportunity before any clip is generated',()=>{
  const {output,sample}=fixture();
  output.enqueueWarning({effectId:'warn-early',kind:'terrain',clips:['taws-whoop']});
  assert.equal(sample().reason,'warning');
  assert.equal(output.getNextPlayback().effectId,'warn-early');
  output.cancel('warn-early');
  assert.equal(sample().reason,'consumed');
});
