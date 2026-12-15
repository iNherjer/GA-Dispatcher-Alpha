'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const profiles=require('../pax-companion-profile-core');
const {createInitiative}=require('./tracker-companion-initiative');
const {createInitiativeContent}=require('./tracker-companion-content');
const {createFollowup}=require('./tracker-companion-followup');
const {createMemoryDialog}=require('./tracker-companion-memory-dialog');
const {createCompanionMemory}=require('./tracker-companion-memory');
const {cruise}=require('../tools/flight-companion-initiative.cjs');
const say=text=>JSON.stringify({text});
function fixture({name='maren',settings={},draw=.2,previewOnly=false}={}) {
  const state={ms:10000,raw:say('Jetzt kann ich die Schultern endlich wieder locker lassen.'),played:true};
  const now=()=>state.ms;
  const p=profiles.update(profiles.fromTemplate(name),{flightPreferences:true,contextualRecall:true,...settings});
  const followup=createFollowup(now);
  const policy=createInitiative({now,followup,previewOnly,random:()=>0});
  const notes=createCompanionMemory({pilotId:'private',directory:null,now}).open(p,()=>true);
  const dialog=createMemoryDialog(notes,now,p,'a');
  const prompts=[],spoken=[];
  const opts={profile:p,sessionId:'a',policy,dialog,random:()=>draw,
    generate:async({prompt})=>{prompts.push(prompt);return state.wait || state.raw;},
    playback:async item=>{spoken.push(item);return state.played;}};
  const engine=createInitiativeContent(opts);
  let count=0,time;
  const sample=patch=>policy.observe({...cruise,profileId:p.id,initiative:p.traits.initiative,observedAt:now(),simLocalTimeSeconds:time,...patch});
  function next(seconds=28800) {
    time=seconds;
    if(count++) {
      state.ms+=600000;
      for(let i=0;i<70;i++){sample({bankDeg:22});state.ms+=500;}
    }
    for(let i=0;i<240;i++){sample();state.ms+=500;}
    return sample().opportunity;
  }
  async function learn(text='Ich fliege am liebsten morgens.') {
    const decision=await dialog.begin(now())({text,current:()=>true,localAudio:true,
      service:{checkMemoryIntent:async()=>true}});
    decision?.played?.();
  }
  return {state,opts,engine,followup,policy,dialog,prompts,spoken,sample,next,learn};
}

test('persona and verified time only, no biography, product, transcript or invented scenery',async()=>{
  for(const name of ['maren','michael']) {
    const f=fixture({name});
    assert.equal(await f.engine.run(f.next()),'played');
    const [prompt]=f.prompts;
    assert.ok(prompt.includes(f.opts.profile.name));
    assert.doesNotMatch(prompt,/Schlagfertig/);
    assert.match(prompt,/morgens/);
    assert.doesNotMatch(prompt,/Multitool|Entwicklung|private|Tee|Kaffee|Berge|Koordinaten|EDDM/);
    assert.equal(prompt.includes('Warmherziger Humor'),name==='maren');
    assert.equal(f.spoken.length,1);
  }
});

test('one question per session at most and only the spoken question reaches the follow-up slot',async()=>{
  const f=fixture();
  f.state.raw=say('Wie bist du zum Fliegen gekommen?');
  assert.equal(await f.engine.run(f.next()),'played');
  f.state.ms++;
  assert.equal(f.followup.take('a',f.state.ms),'Wie bist du zum Fliegen gekommen?');
  f.state.raw=say('Was trinkst du am liebsten?');
  assert.equal(await f.engine.run(f.next()),'invalid');
  assert.match(f.prompts[1],/ohne Rückfrage/);
  assert.doesNotMatch(f.prompts[1],/zum Fliegen gekommen/);
  assert.equal(f.spoken.length,1);
});

test('silence, action syntax, unexpected fields and overlong or unsolicited questions consume one attempt',async()=>{
  for(const [raw,expected] of [
    [say(''),'silent'],['plain','invalid'],['{"text":"Hallo","action":"plan"}','invalid'],
    [say('[AKTION: plan]'),'invalid'],[say('a'.repeat(161)),'invalid'],
    [say('Du Idiot!'),'invalid'],[say('Welche Richtung?'),'invalid']
  ]) {
    const f=fixture({draw:.99});
    f.state.raw=raw;
    const token=f.next();
    assert.equal(await f.engine.run(token),expected);
    assert.equal(await f.engine.run(token),'stale');
    assert.equal(f.prompts.length,1);
    assert.equal(f.spoken.length,0);
  }
});

test('wording changes do not bypass recent repetition check, failed playback does not count',async()=>{
  for(const played of [true,false]){
    const f=fixture();
    f.state.played=played;
    assert.equal(await f.engine.run(f.next()),played?'played':'cancelled');
    f.state.played=true;
    f.state.raw=say('Endlich kann ich wieder die Schultern locker lassen!');
    assert.equal(await f.engine.run(f.next()),played?'repeated':'played');
  }
});

test('matching automatic flight time once only, with permission, never unrelated personal memories',async()=>{
  for(const [seconds,settings,expected] of [[28800,{},true],[68400,{},false],[null,{},false],
    [28800,{contextualRecall:false},false],[28800,{flightPreferences:false},false]]){
    const f=fixture({settings:{personalPreferences:true,...settings}});
    await f.learn();await f.learn('Ich trinke gern Tee.');
    assert.equal(await f.engine.run(f.next(seconds)),'played');
    assert.equal(f.prompts[0].includes('Du fliegst gern morgens.'),expected);
    assert.equal(f.spoken[0].privateAudio,expected);
    assert.doesNotMatch(f.prompts[0],/Tee/);
    await f.engine.run(f.next(seconds));
    assert.doesNotMatch(f.prompts[1],/Du fliegst gern/);
  }
});

test('in-flight memory correction prevents stale contribution and a duplicate generation',async()=>{
  const f=fixture();
  await f.learn();
  let resolve;
  f.state.wait=new Promise(done=>{resolve=done;});
  const token=f.next();
  const result=f.engine.run(token);
  assert.equal(await f.engine.run(token),'stale');
  await f.learn('Ich fliege nicht mehr gern morgens.');
  resolve(say('Schöner Moment.'));
  assert.equal(await result,'changed');
  assert.equal(f.prompts.length,1);
  assert.equal(f.spoken.length,0);
});

test('a different session, preview or foreign memory cannot supply material',async()=>{
  const f=fixture();
  await f.learn();
  const token=f.next();
  const other=createInitiativeContent({...f.opts,sessionId:'b'});
  assert.equal(await other.run(token),'stale');
  const sameName=createInitiativeContent({...f.opts,profile:profiles.duplicate(f.opts.profile)});
  assert.equal(await sameName.run(token),'stale');
  assert.equal(f.prompts.length,0);
  assert.equal(f.dialog.cruiseHint(f.opts.profile.id,'b','morgens'),null);
  assert.equal(f.dialog.cruiseHint(profiles.duplicate(f.opts.profile).id,'a','morgens'),null);
  const dry=fixture({previewOnly:true});
  assert.equal(await dry.engine.run(dry.next()),'stale');
  assert.equal(dry.prompts.length,0);
});

test('warning, time jump, mission and switch abort a hung generator',{timeout:1500},async()=>{
  for(const patch of [{warning:true},{simLocalTimeSeconds:68400},{freeFlight:false},{sessionId:'b'},{profileId:'changed'}]){
    const f=fixture();
    f.state.wait=new Promise(()=>{});
    const result=f.engine.run(f.next());
    f.sample(patch);
    assert.equal(await result,'cancelled');
    assert.deepEqual(f.spoken,[]);
  }
});

test('private hints cannot seed questions, manual facts cannot enter a spontaneous prompt',async()=>{
  const f=fixture();
  await f.learn();
  f.state.raw=say('Welches Ziel wäre dir morgens am liebsten?');
  assert.equal(await f.engine.run(f.next()),'invalid');
  assert.equal(f.spoken.length,0);
  assert.match(f.prompts[0],/ohne Rückfrage/);
  const decide=f.dialog.begin(f.state.ms);
  const request=await decide({text:'Merk dir, meine Flugzeit ist privat.',current:()=>true,localAudio:true,
    service:{checkMemoryIntent:async()=>true,generateText:async()=>({text:JSON.stringify({
      action:'remember',key:'Flugzeit',text:'meine Flugzeit ist privat'})})}});
  request.played();
  f.state.ms++;
  const accepted=await f.dialog.begin(f.state.ms)({text:'Ja.',current:()=>true,localAudio:true});
  assert.match(accepted.reply,/dieses Gespräch/);
  f.state.raw=say('Ich lehne mich mal zurück.');
  assert.equal(await f.engine.run(f.next()),'played');
  assert.doesNotMatch(f.prompts[1],/privat|Du fliegst gern/);
});

test('a provider error is final and a previously cancelled question can still be heard later',async()=>{
  const f=fixture();
  const fail=createInitiativeContent({...f.opts,generate:async()=>{throw Error('offline');}});
  const token=f.next();
  assert.equal(await fail.run(token),'failed');
  assert.equal(await f.engine.run(token),'stale');
  const g=fixture();
  g.state.raw=say('Was trinkst du am liebsten?');
  g.state.played=false;
  assert.equal(await g.engine.run(g.next()),'cancelled');
  g.state.ms++;
  assert.equal(g.followup.take('a',g.state.ms),'');
  g.state.played=true;
  assert.equal(await g.engine.run(g.next()),'played');
});
