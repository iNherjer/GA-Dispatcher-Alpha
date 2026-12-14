'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {setTimeout:delay}=require('node:timers/promises');
const {createPlanner,createProcess}=require('./tracker-companion-planner');
const {createIdeaStore,createJobs}=require('./tracker-companion-ideas');
const profiles=require('../pax-companion-profile-core');
const maren=profiles.fromTemplate();
const pair={from:'EDTL',to:'EDNY',reason:'See'};
const job={status:'queued',gs:115};
function fixture(t) {
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'ga-planning-'));
  t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
  const ideas=createIdeaStore({pilotId:'a',directory});
  return {ideas,library:ideas.open(maren.id),directory};
}
async function waitFor(fn) {
  for(let i=0;i<500;i++){ if(fn()) return; await delay(10); }
  assert.fail('timed out');
}

test('real child resolves places, local field checks and estimates; crash leaves the parent usable',async t=>{
  let child;
  const backend=createProcess({fork:(...args)=>child=require('node:child_process').fork(...args)});
  t.after(backend.stop);
  const planner=createPlanner(backend,{});
  const first=planner.route({...pair,gs:115});
  child.kill();
  await assert.rejects(first);
  const {a,b}=await planner.resolve('EDTL','Friedrichshafen',{categories:['traffic','ga']});
  assert.equal(a.code,'EDTL');
  assert.equal(b.code,'EDNY');
  assert.equal((await planner.resolve('EDTL','EDNY',{categories:[]})).b,null);
  const index=await planner.trip(a.code,b.code);
  assert.equal(index.fieldAt(a),a.code);
  assert.equal(index.fieldAt(b),b.code);
  assert.equal(index.tripRegion(b.code,'Bodensee'),'Bodensee');
  assert.match((await planner.labels([b.code])).get(b.code),/Friedrichshafen/);
  const result=await planner.route({...pair,gs:115});
  assert.deepEqual([result.dist,result.minutes],[79.5,41]);
  assert.equal(await planner.story('No credentials'),null);
});

test('restore queued and interrupted work with no App, Sim or network and leave old ideas alone',async t=>{
  const {directory,library}=fixture(t);
  library.add(pair,undefined,job);
  library.add({...pair,from:'EDTF'},undefined,{...job,status:'planning'});
  library.add({...pair,from:'EDTW'});
  const sel=require('./tracker-companion-selection').createSelectionStore({pilotId:'a',directory});
  sel.save({revision:2,selection:{schema:'ga.companion-selection.v1',enabled:true,profile:maren},
    outing:{categories:['ga'],gs:144}},'on',0);
  assert.equal(sel.load().command.outing.gs,144);
  const backend=createProcess();
  t.after(backend.stop);
  const data=path.join(directory,'companion-ideas');
  fs.mkdirSync(data);
  for(const name of fs.readdirSync(directory).filter(name=>name.endsWith('.json') && !name.includes('selection')))
    fs.copyFileSync(path.join(directory,name),path.join(data,name));
  const live=createIdeaStore({pilotId:'a',directory:data}).open(maren.id);
  const voice={provider:'gemini',apiKey:'',fetchRemote:()=>assert.fail('provider')};
  require('./tracker-companion-intercom').createCompanionIntercom({pilotId:'a',selectionDirectory:directory,
    readRun:()=>null,output:require('./tracker-voice-service').createTrackerVoiceService({}),plannerProcess:backend,voice});
  await waitFor(()=>live.list().filter(row=>row.plan?.status==='partial').length===2);
  assert.equal(live.list()[0].plan,undefined);
  assert.deepEqual(live.list()[2].plan,{status:'partial',gs:115,dist:79.5,minutes:41});
});

test('a removed idea cannot be resurrected or overwrite an identical replacement',async t=>{
  const {ideas,library}=fixture(t);
  library.add(pair,undefined,job);
  let release;
  const jobs=createJobs(ideas,{route:async()=>({dist:79.5,gs:115,minutes:41}),story:()=>new Promise(r=>release=r)},{});
  jobs.select(maren);
  await waitFor(()=>release);
  library.remove(library.list()[0].id);
  library.add(pair);
  release('Wir beide gehen zusammen baden!');
  await delay(10);
  assert.equal(library.list().length,1);
  assert.equal(library.list()[0].story,undefined);
  assert.equal(library.list()[0].plan,undefined);
});

test('route failure retries once, skips AI and keeps the original itinerary',async t=>{
  const {ideas,library}=fixture(t);
  library.add(pair,undefined,job);
  let tries=0;
  createJobs(ideas,{route:async()=>{tries++;throw Error('offline');},story:()=>assert.fail()},{}).select(maren);
  await waitFor(()=>library.list()[0].plan?.status==='failed');
  assert.equal(tries,2);
  assert.equal(library.list()[0].reason,'See');
});

test('muting still permits offline calculation without a new model request',async t=>{
  const {ideas,library}=fixture(t);
  library.add(pair,undefined,job);
  let asked=false;
  createJobs(ideas,{route:async()=>({dist:79.5,gs:115,minutes:41}),story:()=>{asked=true;}},{},()=>false).select(maren);
  await waitFor(()=>library.list()[0].plan?.status==='partial');
  assert.equal(asked,false);
});

test('accepted research and a later personal story merge without reviving an obsolete idea',async t=>{
  const {ideas,library}=fixture(t);
  library.add(pair,undefined,job);
  let release;
  const jobs=createJobs(ideas,{route:async()=>({dist:79.5,gs:115,minutes:41}),story:()=>new Promise(r=>release=r)},{});
  jobs.select(maren);
  const [item]=library.list();
  await waitFor(()=>release);
  assert.equal(library.accept(item,'Ufergarten'),true);
  assert.equal(library.accept(item,'Ein anderer Ort'),false);
  release('Ich freue mich auf diesen Tag!');
  await waitFor(()=>library.list()[0].plan.status==='ready');
  assert.equal(library.list()[0].extra,'Ufergarten');
  assert.match(library.list()[0].story,/freue mich/);
  assert.equal(library.list()[0].reason,'See');
});

test('confirmed correction retires stale prose and rejects duplicate or superseded edits',t=>{
  const {library}=fixture(t);
  library.add({...pair,reason:'Wandern'},undefined,job);
  library.add(pair,'Ich freue mich auf den See.',{...job,status:'planning'});
  const old=library.list()[0];
  assert.equal(library.revise(old,'Wandern'),false);
  assert.equal(library.revise(old,'Baden'),true);
  assert.equal(library.revise(old,'Kaffee'),false);
  assert.equal(library.update(old,{status:'ready',gs:115,dist:115,minutes:60},'Der alte Anlass bleibt.'),null);
  const updated=library.list()[0];
  assert.equal(updated.story,undefined);
  assert.equal(updated.reason,'Baden');
  assert.equal(updated.id,old.id);
  assert.deepEqual(updated.plan,job);
});

test('one story request, local variety, no cross-profile text or prior copy in prompt',async t=>{
  const {ideas,library}=fixture(t);
  const old='Ich finde die Aussicht herrlich. Das ist wunderbar!';
  const fresh='Auf dem See fühle ich mich ganz leicht.';
  library.add({...pair,reason:'Ufer'},old);
  ideas.open('other').add(pair,fresh);
  library.add(pair,undefined,job);
  let count=0,prompt;
  createJobs(ideas,{route:async()=>({dist:79.5,gs:115,minutes:41}),story:async input=>{
    count++;prompt=input;return [old,fresh];
  }},{}).select(maren);
  await waitFor(()=>library.list()[0].plan.status==='ready');
  assert.equal(count,1);
  assert.match(prompt,/story und variante/);
  assert.doesNotMatch(prompt,/herrlich|Aussicht|ganz leicht|Ufer/);
  assert.equal(library.list()[0].story,fresh);
});

test('planner validates both texts independently and saves only the usable one',async t=>{
  const {ideas,library}=fixture(t);
  library.add(pair,undefined,job);
  const planner=createPlanner(null,{provider:'gemini',apiKey:'mock',fetchRemote:async()=>({
    ok:true,status:200,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[
      {text:JSON.stringify({story:'[ACTION: task]',variante:'Den See würde ich gern von oben sehen.'})}
    ]}}]})
  })});
  createJobs(ideas,{route:async()=>({dist:79.5,gs:115,minutes:41}),story:planner.story},{}).select(maren);
  await waitFor(()=>library.list()[0].plan.status!=='queued' && library.list()[0].plan.status!=='planning');
  assert.equal(library.list()[0].story,'Den See würde ich gern von oben sehen.');
});

for (const stage of ['startup','route','story','between samples']) test('mission pauses planner at '+stage+' and resumes after release',async t=>{
  const {ideas,library}=fixture(t);
  library.add(pair,undefined,job);
  let mission=stage==='startup',release,stories=0,stops=0;
  const backend={
    stop(){stops++;},
    async request(op) {
      if(op==='story') stories++;
      if(op===(stage==='between samples'?'route':stage) && !release) await new Promise(resolve=>release=resolve);
      return op==='story'?'Wir sehen uns den See an.':{dist:79.5,gs:115,minutes:41};
    }
  };
  const runtime=require('./tracker-companion-runtime').createCompanionRuntime({
    pilotId:'a',ideas,missionActive:()=>mission,plannerProcess:backend,
    voice:{provider:'gemini',apiKey:'mock',fetchRemote:async()=>assert.fail()},play:async()=>true
  });
  runtime.configure('a',{schema:'ga.companion-selection.v1',enabled:true,profile:maren});
  runtime.state();
  if (stage!=='startup') {
    await waitFor(()=>release);
    mission=true;
    if(stage!=='between samples') runtime.state();
    release();
  }
  await delay(20);
  assert.equal(library.list()[0].plan.status,stage==='startup'?'queued':'planning');
  assert.equal(stories,stage==='story'?1:0);
  assert.equal(stops,stage==='startup'?0:1);
  mission=false;
  runtime.state();
  await waitFor(()=>library.list()[0].plan.status==='ready');
  assert.equal(stories,stage==='story'?2:1);
});
