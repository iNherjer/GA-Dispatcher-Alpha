'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createInitiative,limits}=require('./tracker-companion-initiative');
const {cruise,simulate,scenarios}=require('../tools/flight-companion-initiative.cjs');

function trace(draw=.5) {
  let ms=0,draws=0;
  const policy=createInitiative({now:()=>ms,random:()=>{draws++;return draw;}});
  function sample(patch={}) {
    return policy.observe({...cruise,initiative:7,observedAt:ms,...patch});
  }
  function advance(duration,patch={}) {
    const end=ms+duration;
    let row;
    while(ms<end) {
      ms=Math.min(end,ms+500);
      row=sample(patch);
    }
    return row;
  }
  sample();
  return {policy,sample,advance,draws:()=>draws,jump:n=>{ms+=n;}};
}

test('two full minutes, one decision and a single-use token',()=>{
  const {policy,advance,draws}=trace();
  assert.equal(advance(119999).reason,'settling');
  const {opportunity}=advance(1);
  assert.ok(policy.valid(opportunity));
  assert.equal(policy.valid({...opportunity}),false);
  assert.equal(policy.finish(opportunity),true);
  assert.equal(policy.finish(opportunity),false);
  advance(7200000);
  assert.equal(draws(),1);
});

test('low altitude, ground and short turns do not trigger extra draws',()=>{
  assert.deepEqual(simulate(scenarios.circuit,10),[]);
  assert.equal(simulate(scenarios.long,10).length,1);
  for (const patch of [{gsKts:0},{vsFpm:-251},{bankDeg:-11},{aglFt:null},{gsKts:NaN},
    {vsFpm:undefined},{bankDeg:Infinity},{onGround:null},{initiative:0},{initiative:11}]) {
    const {advance,draws}=trace();
    advance(180000,patch);
    assert.equal(draws(),0);
  }
});

test('each busy or unknown activity blocks the entire event without retries',()=>{
  for (const key of ['speaking','recording','radio','audioBusy','warning','confirmation']) {
    for (const value of [true,undefined]) {
      const {advance,draws}=trace();
      assert.equal(advance(120000,{[key]:value}).reason,key);
      advance(720000);
      assert.equal(draws(),0);
    }
  }
});

test('active or pending speech is abandoned on interruptions and never revived',()=>{
  for(const patch of [{sessionId:'b'},{freeFlight:false},{muted:true},{simPaused:true},
    {inMenuOrMap:true},{radio:true},{recording:true},{confirmation:true},{speaking:true},
    {warning:true},{audioBusy:true},{aglFt:400},{onGround:true},{bankDeg:25},
    {observedAt:0},{observedAt:150000},{initiative:0}]) {
    const {policy,advance}=trace();
    const {opportunity}=advance(120000);
    assert.equal(advance(500,patch).cancelled,true,JSON.stringify(patch));
    advance(500);
    assert.equal(policy.valid(opportunity),false);
  }
  const {policy,advance}=trace();
  const {opportunity}=advance(120000);
  policy.disconnect();
  assert.equal(policy.valid(opportunity),false);
});

test('no bridging a telemetry outage, expiry or clock reversal',()=>{
  const {advance,sample,jump,policy}=trace();
  advance(119500);jump(5001);
  assert.equal(sample().reason,'settling');
  const {opportunity}=advance(120000);
  jump(5001);
  assert.equal(policy.valid(opportunity),false);
  for(const delta of [-1,5001,limits.opportunityMs]) {
    const t=trace();
    const event=t.advance(120000);
    if(delta===limits.opportunityMs) t.advance(delta);
    else t.jump(delta);
    assert.equal(t.policy.valid(event.opportunity),false);
  }
});

test('conversation, switches and rolling hour budget survive changes in session',()=>{
  const {advance,sample}=trace();
  advance(20000,{recording:true});
  assert.equal(advance(100000).reason,'recent_talk');
  sample({freeFlight:false});sample();
  assert.equal(advance(120000).reason,'eligible');
  assert.deepEqual(simulate(scenarios.changing,10).map(e=>e.reason),['eligible','cooldown']);
  assert.deepEqual(simulate(scenarios.stages,7).map(e=>e.reason),
    ['eligible','eligible','hour_limit','hour_limit','eligible']);
});

test('cancelled attempts count, exact cooldown and window boundaries are inclusive for a new attempt',()=>{
  const {advance,sample}=trace();
  function next(ms) {
    sample({bankDeg:25});
    advance(ms-120000,{bankDeg:25});
    sample();
    return advance(120000).reason;
  }
  assert.equal(advance(120000).reason,'eligible');
  assert.equal(next(720000),'eligible');
  assert.equal(next(2700000),'hour_limit');
  assert.equal(next(180000),'eligible');
});

test('a decline is final, with initiative controlling exactly one probability draw',()=>{
  const {advance,draws}=trace(.7);
  assert.equal(advance(120000).reason,'silent');
  advance(3600000);
  assert.equal(draws(),1);
  for(const level of [0,2,7,9,10]) {
    const events=Array.from({length:10},(_,i)=>simulate([[121,{}]],level,i/10));
    assert.equal(events.filter(r=>r[0]?.reason==='eligible').length,level);
  }
});

test('pause or missing samples cannot reroll a declined cruise in the same session',()=>{
  const {draws,advance,jump}=trace(.9);
  advance(120000);
  advance(500,{simPaused:true});
  advance(150000);
  jump(10000);
  advance(150000);
  assert.equal(draws(),1);
});

test('three minutes of quiet and twelve minutes between attempts, to the millisecond',()=>{
  for (const delta of [-1,0]) {
    const t=trace();
    t.sample({recording:true,onGround:true});
    t.advance(60000+delta,{onGround:true});
    t.sample();
    assert.equal(t.advance(120000).reason,delta?'recent_talk':'eligible');
    const u=trace();
    u.advance(120000);
    u.advance(600000+delta,{vsFpm:600});
    u.sample();
    assert.equal(u.advance(120000).reason,delta?'cooldown':'eligible');
  }
});

const {createFollowup}=require('./tracker-companion-followup');
const {createTrackerVoiceService,pcmToWav}=require('./tracker-voice-service');

test('offline voice queue releases exactly one question only after completed playback',async()=>{
  for (const stop of ['complete','failure','warning','recording','disconnect','cancel','mission','late']) {
    let ms=0;
    const now=()=>ms,followup=createFollowup(now);
    const policy=createInitiative({now,followup,random:()=>0});
    const sample=patch=>policy.observe({...cruise,observedAt:ms,initiative:7,...patch});
    for(;ms<120000;ms+=500) sample();
    const {opportunity:token}=sample();
    const output=createTrackerVoiceService({});
    const claim={clientId:'desktop',effectId:'companion:initiative'};
    const clip={effectId:claim.effectId,body:pcmToWav(Buffer.alloc(32000,4),16000),contentType:'audio/wav'};
    const question='Wann fliegst du am liebsten?';
    const pending=policy.play(token,question,signal=>output.playCompanion(clip,signal));
    assert.equal(output.claimPlayback(claim).claimed,true);
    assert.equal(followup.take('a',ms),'');
    assert.equal(await policy.play(token,question,async()=>true),false);
    assert.equal(policy.finish(token),false);
    ms+=500;
    if (stop==='disconnect') policy.disconnect();
    else if (stop==='cancel') policy.cancel(token);
    else if (stop==='mission') sample({freeFlight:false});
    else if (['warning','recording'].includes(stop)) sample({[stop]:true});
    else {
      output.releasePlayback({...claim,completed:stop!=='failure'});
      if (stop==='late') sample({radio:true});
    }
    assert.equal(await pending,stop==='complete',stop);
    assert.equal(output.getAudio(claim.effectId),null);
    assert.equal(token.signal.aborted,stop!=='complete');
    ms++;
    assert.equal(followup.take('a',ms),stop==='complete'?question:'');
    assert.equal(followup.take('a',ms),'');
  }
});

test('old cancellation cannot stop the next event or attach a question to a different session',async()=>{
  let t=0;
  const now=()=>t,followup=createFollowup(now);
  const policy=createInitiative({now,followup,random:()=>0});
  function start(sessionId){
    const sample=()=>policy.observe({...cruise,observedAt:t,initiative:7,sessionId});
    for(let i=0;i<240;i++){sample();t+=500;}
    return sample().opportunity;
  }
  const old=start('a');
  let done;
  const pending=policy.play(old,'Wie geht es dir?',()=>new Promise(resolve=>{done=resolve;}));
  policy.disconnect();
  t+=720000;
  const next=start('b');
  done(true);
  assert.equal(await pending,false);
  assert.equal(policy.cancel(old),false);
  assert.ok(policy.valid(next));
  assert.equal(followup.take('b',t),'');
  policy.disconnect();
});

test('a blocked audio adapter cannot keep the turn alive after cancellation', {timeout:1000},async()=>{
  const {policy,advance}=trace();
  const token=advance(120000).opportunity;
  const stuck=policy.play(token,'Was trinkst du am liebsten?',()=>new Promise(()=>{}));
  assert.equal(policy.cancel(token),true);
  assert.equal(await stuck,false);
  assert.equal(policy.valid(token),false);
});

test('Maren has five attempts in a rolling hour, never on a schedule or twice per category',()=>{
  const {traits}=require('../pax-companion-profile-core').fromTemplate('maren');
  assert.equal(traits.initiative,9);
  assert.equal(traits.talkativeness,9);
  let t=0;
  const policy=createInitiative({now:()=>t,random:()=>0.89});
  const sample=(poi,initiative=traits.initiative)=>policy.observe({...cruise,observedAt:t,initiative,poi});
  function at(ms,kind,level) {
    while(t+500<ms) {t+=500; sample(null,level);}
    t=ms;
    const row=sample({id:kind+ms,kind},level);
    if(row.opportunity) policy.finish(row.opportunity);
    return row.reason;
  }
  sample(null);
  const start=120000;
  assert.equal(at(start,'castle'),'eligible');
  assert.equal(at(start+419999,'lake'),'cooldown');
  assert.equal(at(start+420000,'castle'),'consumed');
  for(const [i,kind] of ['lake','airfield','peak','tower'].entries()) {
    assert.equal(at(start+(i+1)*420000,kind),'eligible');
  }
  assert.equal(at(start+5*420000,'river'),'hour_limit');
  assert.equal(at(start+3599999,'river'),'hour_limit');
  assert.equal(at(start+3600000,'river'),'eligible');
  assert.equal(at(start+3900000,'church',3),'hour_limit');
});

test('each initiative level respects its own rolling budget even at the best possible draw',()=>{
  const {initiativePacing}=require('../pax-companion-profile-core');
  for(let level=0;level<=10;level++) {
    const scenario=Array.from({length:12},()=>[[240,{}],[60,{bankDeg:25}]]).flat();
    const eligible=simulate(scenario,level,0).filter(e=>e.reason==='eligible');
    const pace=initiativePacing(level);
    assert.equal(eligible.length,pace.attempts,'level '+level);
    for(let i=1;i<eligible.length;i++) assert.ok(eligible[i].seconds-eligible[i-1].seconds>=pace.minutes*60);
  }
});
