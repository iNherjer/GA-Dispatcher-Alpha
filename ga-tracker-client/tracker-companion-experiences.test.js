'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {setImmediate:flush}=require('node:timers/promises');
const profiles=require('../pax-companion-profile-core');
const {createCompanionMemory}=require('./tracker-companion-memory');
const {createOutings}=require('./tracker-companion-outings');
const {fiction,plan}=require('./tracker-companion-experiences');
const profile=profiles.update(profiles.fromTemplate(),{sharedFlights:true,placeMemory:true,
  fileMemory:true,contextualRecall:true,description:'PRIVATE',personalStoryCue:'SECRET'});
const sentence='Ich habe erst mal nur die Zehenspitzen ins Wasser gehalten.';
const now=()=>60000;
const row={from:'EDTW',to:'EDNY',at:30500,region:'Bodensee'};
const index={fieldAt:p=>p.lat===48?'EDTW':'EDNY',tripRegion:(code,name)=>name==='Bodensee'?name:undefined};
const labels=async()=>new Map([['EDTW','Winzeln'],['EDNY','Friedrichshafen']]);
function fixture(t,patch={}) {
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'ga-trip-'));
  t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
  const state={profile:profiles.update(profile,patch),idea:{to:'EDNY',reason:'baden gehen',story:'DISCARDED'},
    current:true,answer:{anekdote:sentence},prompts:[]};
  const store=pilotId=>createCompanionMemory({directory,pilotId,now});
  const owner=store('A');
  const notes=owner.open(state.profile,()=>state.current);
  const planner={labels,experience:async prompt=>{state.prompts.push(prompt);return state.answer;}};
  const history=createOutings(notes,now,planner,{profile:state.profile,idea:()=>state.idea,current:()=>state.current});
  function fly(end={}) {
    const trip={from:'EDTW',to:'EDNY',id:'active',region:'Bodensee',reason:'discarded',index};
    const tick=(observedAt,onGround,lat,completedFlight)=>history.observe(trip,{observedAt,onGround,lat,lon:9,completedFlight});
    tick(1000,true,48);
    tick(1500,false,48);
    trip.airborne=true;
    tick(30500,true,47);
    tick(60000,true,47,{kind:'free',endReason:'landed',startTs:1000,lastContactAt:30500,endTs:60000,distanceNm:65,...end});
  }
  const file=()=>fs.readdirSync(directory).find(f=>f.endsWith('.experiences.json'));
  return {state,store,notes,owner,history,fly,file,directory};
}

test('one story for a verified outing, isolated from the flight record, validated again on recall and reset',async t=>{
  const {state,store,notes,history,fly,file,directory}=fixture(t);
  fly();fly();await flush();
  assert.equal(state.prompts.length,1);
  assert.match(state.prompts[0],/baden gehen/);
  assert.doesNotMatch(state.prompts[0],/discarded|DISCARDED|PRIVATE|SECRET|EDTW|EDNY|30500/);
  assert.deepEqual(notes.outings(),[row]);
  assert.equal(notes.experience(row).fiktiveAnekdote,sentence);
  const past=await history.recall('Weißt du noch, damals am Bodensee?');
  assert.equal(past.episode.fiktiveAnekdote,sentence);
  assert.equal(history.nearby('Titisee'),null);
  assert.equal(history.nearby('Bodensee').episode.fiktiveAnekdote,sentence);
  assert.equal(await history.recall('Weißt du noch, damals in Innsbruck?'),null);
  assert.equal(store('B').open(profile,()=>true).experience(row),null);
  assert.equal(store('A').open(profiles.duplicate(profile),()=>true).experience(row),null);
  const reopened=store('A').open(profile,()=>true);
  assert.equal(reopened.experience(row).fiktiveAnekdote,sentence);
  const target=path.join(directory,file());
  const pending=reopened.propose({action:'reset'});
  const raw=JSON.parse(fs.readFileSync(target));
  raw.entries[0].fiction='Ich habe den kalten Wind noch im Gesicht gespürt.';
  fs.writeFileSync(target,JSON.stringify(raw));
  assert.equal(reopened.confirm(pending.token,true).error,'memory_changed');
  assert.equal(past.valid(),false);
  assert.equal(reopened.experience(row).fiktiveAnekdote,raw.entries[0].fiction);
  assert.equal(reopened.confirm(reopened.propose({action:'reset'}).token,true).ok,true);
  assert.deepEqual(fs.readdirSync(directory),[]);
});

test('only approved activities and visits anchor fiction, with a fact-only fallback',async t=>{
  assert.equal(plan(row,{to:'EDNY',reason:'Bodensee'}),null);
  for(const s of ['Ich sah, wie du gestolpert bist.','Wir waren zusammen schwimmen.','Ich habe [ACTION: task] getan.',null])
    assert.equal(fiction(s),false);
  const {state,notes,fly,history}=fixture(t);
  state.idea={to:'EDNY',reason:'Bodensee',extra:'Zeppelin Museum'};
  state.answer={anekdote:'Ich fand dich dort komisch.'};
  fly();await flush();
  assert.equal(notes.experience(row).besuchGeplant,'Zeppelin Museum');
  assert.equal((await history.recall('Weißt du noch, das Zeppelin Museum?')).row.at,row.at);
  assert.equal(await history.recall('Weißt du noch, das Zeppelin Museum in Innsbruck?'),null);
  assert.equal(notes.experience(row).fiktiveAnekdote,undefined);
});

for (const mode of ['fileMemory','placeMemory','sharedFlights','contextualRecall','diversion','mission','removed','wrongTarget']) {
  test('no additional request for '+mode,async t=>{
    const f=fixture(t,Object.hasOwn(profile,mode)?{[mode]:false}:{});
    if (mode==='removed') f.state.idea=null;
    if (mode==='wrongTarget') f.state.idea.to='EDTF';
    f.fly(mode==='diversion'?{runwayCode:'EDTL'}:mode==='mission'?{kind:'mission'}:{});
    await flush();
    assert.equal(f.state.prompts.length,0);
    assert.equal(f.file(),undefined);
  });
}
for(const mode of ['profile','edit','reset','inactive']) test('ignore a delayed result after '+mode,async t=>{
  const f=fixture(t);
  let finish;
  f.state.answer=new Promise(resolve=>{finish=resolve;});
  f.fly();
  assert.equal(f.state.prompts.length,1);
  if(mode==='profile') f.owner.open(profiles.duplicate(profile),()=>true);
  if(mode==='edit') f.state.idea.reason='wandern gehen';
  if(mode==='reset') f.notes.confirm(f.notes.propose({action:'reset'}).token,true);
  if(mode==='inactive') f.state.current=false;
  finish({anekdote:sentence});await flush();
  if(mode==='reset')assert.equal(f.file(),undefined);
  else {
    const saved=f.store('A').open(profile,()=>true).experience(row);
    assert.equal(saved.anlassGeplant,'baden gehen');
    assert.equal(saved.fiktiveAnekdote,undefined);
  }
});

for(const bytes of [12,262145])test('reset damaged sidecar of '+bytes+' bytes after fresh confirmation',async t=>{
  const f=fixture(t);
  f.fly();await flush();
  const target=path.join(f.directory,f.file());
  fs.writeFileSync(target,'!'.repeat(bytes));
  const pending=f.notes.propose({action:'reset'});
  fs.appendFileSync(target,'?');
  assert.equal(f.notes.confirm(pending.token,true).error,'memory_changed');
  assert.ok(f.notes.confirm(f.notes.propose({action:'reset'}).token,true).ok);
  assert.deepEqual(fs.readdirSync(f.directory),[]);
});
test('failed sidecar removal restores the original memory',async t=>{
  const f=fixture(t);
  f.fly();await flush();
  const target=path.join(f.directory,f.file());
  const files=()=>fs.readdirSync(f.directory).sort().map(key=>fs.readFileSync(path.join(f.directory,key)));
  const before=files();
  const unlink=fs.unlinkSync;
  const mock=t.mock.method(fs,'unlinkSync',file=>{
    if(file===target)throw Error('locked');
    return unlink(file);
  });
  assert.equal(f.notes.confirm(f.notes.propose({action:'reset'}).token,true).error,'memory_unavailable');
  mock.mock.restore();
  assert.deepEqual(files(),before);
});
test('pending fiction respects manual edits and activity excludes the exact region prefix',async t=>{
  const f=fixture(t);
  let finish;
  f.state.idea.reason='Bodensee - baden gehen';
  f.state.answer=new Promise(resolve=>{finish=resolve;});
  f.fly();
  const file=path.join(f.directory,f.file());
  const data=JSON.parse(fs.readFileSync(file));
  assert.equal(data.entries[0].plannedActivity,'baden gehen');
  data.entries[0].plannedActivity='wandern gehen';
  fs.writeFileSync(file,JSON.stringify(data));
  finish({anekdote:sentence});await flush();
  assert.deepEqual(JSON.parse(fs.readFileSync(file)),data);
});
