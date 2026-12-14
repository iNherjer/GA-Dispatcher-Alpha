'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const profiles=require('../pax-companion-profile-core');
const {createCompanionMemory}=require('./tracker-companion-memory');
const {createCompanionRuntime}=require('./tracker-companion-runtime');
const maren=profiles.update(profiles.fromTemplate(),{fileMemory:true});
const sameName=profiles.update(profiles.duplicate(maren),{fileMemory:true});
const note=(text,scope='profile')=>({action:'remember',key:'drink',text,scope});
function fixture(t) {
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'ga-memory-'));
  t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
  const clock={now:1000};
  const store=(pilotId='pilot-a')=>createCompanionMemory({directory,pilotId,now:()=>clock.now});
  return {directory,store,clock,files:()=>fs.readdirSync(directory).map(f=>path.join(directory,f))};
}
function approve(session,change) {
  const result=session.propose(change);
  assert.equal(result.ok,true);
  assert.deepEqual(session.confirm(result.token,true),{ok:true});
}
const yes=()=>true;

test('stable identity survives restart and rename, duplicate names and pilots cannot share facts',t=>{
  const {store,files}=fixture(t);
  const a=store();
  const original=a.open(maren,yes);
  approve(original,{...note('Tee'),question:'never store this',answer:'invented reply'});
  assert.equal(a.open(sameName,yes).recall('drink').fact,null);
  assert.equal(original.list().error,'stale_session');
  assert.equal(store('pilot-b').open(maren,yes).recall('drink').fact,null);
  const renamed=store().open(profiles.update(maren,{name:'Mira'}),yes);
  assert.equal(renamed.recall('drink').fact.text,'Tee');
  assert.equal(files().length,1);
  assert.doesNotMatch(fs.readFileSync(files()[0],'utf8'),/never store|invented|pilot-a|Maren/);
});

test('confirmation binds exact preview and never accepts ambiguous, superseded or expired responses',t=>{
  const {store,clock,files}=fixture(t),s=store().open(maren,yes);
  for(const no of [false,null,undefined,'yes',1]) {
    const {token}=s.propose(note('private'));
    assert.equal(s.confirm(token,no).ok,false);
    assert.equal(s.confirm(token,true).ok,false);
  }
  const old=s.propose(note('old'));
  const next=s.propose(note('new'));
  assert.equal(s.confirm(old.token,true).ok,false);
  clock.now+=30000;
  assert.equal(s.confirm(next.token,true).ok,false);
  assert.deepEqual(files(),[]);
  const request=s.propose(note('original'));
  request.preview.text='changed';
  assert.equal(s.confirm(request.token,true).ok,true);
  assert.equal(s.recall('drink').fact.text,'original');
});

test('temporary overrides stay in RAM, correction and forgetting remove both layers, reset is scoped',t=>{
  const {store,files}=fixture(t);
  const a=store();
  let s=a.open(maren,yes);
  approve(s,note('Only here','session'));
  assert.deepEqual(files(),[]);
  approve(s,note('Tee'));
  approve(s,note('Wasser','session'));
  assert.equal(s.recall('drink').fact.text,'Wasser');
  assert.doesNotMatch(fs.readFileSync(files()[0],'utf8'),/Wasser/);
  s=a.open(maren,yes);
  assert.equal(s.recall('drink').fact.text,'Tee');
  approve(s,note('Kaffee'));
  approve(s,note('Saft','session'));
  approve(s,{action:'forget',key:'drink'});
  assert.equal(s.recall('drink').fact,null);
  assert.deepEqual(files(),[]);
  approve(s,note('A'));
  const b=a.open(sameName,yes);
  approve(b,note('B'));
  approve(b,{action:'reset'});
  assert.equal(b.recall('drink').fact,null);
  assert.equal(a.open(maren,yes).recall('drink').fact.text,'A');
});

test('wrong file, corruption and concurrent correction fail closed without overwriting',t=>{
  const {store,files}=fixture(t);
  const a=store().open(maren,yes);
  approve(a,note('original'));
  const [file]=files();
  const before=a.propose(note('late'));
  approve(store().open(maren,yes),note('corrected'));
  assert.equal(a.confirm(before.token,true).error,'memory_changed');
  const b=store('pilot-b').open(maren,yes);
  approve(b,note('private'));
  fs.copyFileSync(files().find(f=>f!==file),file);
  assert.equal(a.recall('drink').error,'memory_unavailable');
  fs.writeFileSync(file,'broken');
  assert.equal(a.propose({action:'reset'}).ok,false);
  assert.equal(fs.readFileSync(file,'utf8'),'broken');
});

test('mission start blocks late approval even if Maren has already returned',t=>{
  const {store,files}=fixture(t);
  let mission=false;
  const rt=createCompanionRuntime({pilotId:'pilot-a',missionActive:()=>mission,
    voice:{provider:'gemini',fetchRemote:async()=>assert.fail('offline')},play:async()=>false});
  rt.configure('pilot-a',{schema:'ga.companion-selection.v1',enabled:true,profile:maren});
  const sample=()=>rt.observe({observedAt:Date.now(),lat:48,lon:8,onGround:true,inMenuOrMap:false,simPaused:false});
  sample();
  const id=rt.state().sessionId;
  assert.ok(id);
  const s=store().open(maren,()=>rt.state().sessionId===id);
  const before=s.propose(note('old'));
  mission=true;sample();
  mission=false;sample();
  assert.ok(rt.state().sessionId);
  assert.equal(s.confirm(before.token,true).error,'stale_session');
  assert.equal(s.recall('drink').ok,false);
  assert.deepEqual(files(),[]);
});

test('failed atomic write never acknowledges, leaves no temporary copy and preserves the last good record',t=>{
  const {store,files}=fixture(t);
  const a=store().open(maren,yes);
  approve(a,note('old'));
  const pending=a.propose(note('new'));
  const rename=t.mock.method(fs,'renameSync',()=>{throw Error('disk full');});
  try {
    assert.equal(a.confirm(pending.token,true).error,'memory_unavailable');
  } finally { rename.mock.restore(); }
  assert.equal(files().length,1);
  assert.equal(a.recall('drink').fact.text,'old');
  assert.equal(a.confirm(pending.token,true).error,'stale_change');
});

test('forget invalidates pending edits, malformed drafts cannot be confirmed and reads are detached',t=>{
  const {store,files}=fixture(t);
  const a=store().open(maren,yes);
  approve(a,note('old'));
  const stale=a.propose(note('later'));
  approve(a,{action:'forget',key:'drink'});
  assert.equal(a.confirm(stale.token,true).ok,false);
  assert.deepEqual(files(),[]);
  for(const input of [null,note(''),note('a'.repeat(321)),note('test','other'),note('test\nhello'),{action:'read'}]) {
    assert.equal(a.propose(input).ok,false);
  }
  approve(a,note('Wasser','session'));
  a.list().session[0].text='edited';
  assert.equal(a.recall('drink').fact.text,'Wasser');
  a.close();
  assert.equal(a.list().error,'stale_session');
});

test('file opt-in is revocable, preserves existing data and rejects manual edit conflicts',t=>{
  const {store,files}=fixture(t);
  const a=store();
  const s=a.open(maren,yes);
  approve(s,note('Tee'));
  const [file]=files();
  assert.ok(path.basename(file).startsWith(maren.id+'-'));
  const request=s.propose(note('late'));
  const data=JSON.parse(fs.readFileSync(file,'utf8'));
  data.facts[0].text='Grüner Tee';
  const edited='\uFEFF'+JSON.stringify(data,null,2);
  fs.writeFileSync(file,edited);
  assert.equal(s.confirm(request.token,true).error,'memory_changed');
  assert.equal(s.recall('drink').fact.text,'Grüner Tee');
  const off=a.open(profiles.update(maren,{fileMemory:false}),yes);
  assert.equal(off.recall('drink').fact,null);
  assert.equal(off.propose(note('disabled')).error,'persistence_disabled');
  assert.equal(fs.readFileSync(file,'utf8'),edited);
  const back=a.open(maren,yes);
  assert.equal(back.recall('drink').fact.text,'Grüner Tee');
  fs.unlinkSync(file);
  assert.equal(back.recall('drink').fact,null);
});

test('automatic writes respect external edits, invalid data and stale handles',t=>{
  const {store,files}=fixture(t);
  const a=store(),p=profiles.update(maren,{personalPreferences:true});
  const s=a.open(p,yes);
  const put=()=>s.automatic('getränk','Du trinkst gern Tee.');
  assert.equal(put()(),true);
  const [file]=files();
  const stale=put();
  const data=JSON.parse(fs.readFileSync(file,'utf8'));
  data.facts[0].text='Nur Kräutertee';
  fs.writeFileSync(file,JSON.stringify(data));
  assert.equal(stale(),false);
  assert.equal(put(),null);
  assert.equal(s.recall('getränk').fact.source,'pilot');
  fs.writeFileSync(file,Buffer.from([255,254]));
  assert.equal(put(),null);
  assert.equal(s.recall('getränk').error,'memory_unavailable');
  fs.unlinkSync(file);
  const pending=put();
  a.open(sameName,yes);
  assert.equal(pending(),false);
  assert.deepEqual(files(),[]);
});

test('completed trips require both permissions, survive other writes, and obey isolation and reset',t=>{
  const {store,files}=fixture(t);
  const memory=store();
  const enabled=profiles.update(maren,{sharedFlights:true,placeMemory:true});
  const trip={from:'EDTW',to:'EDNY',at:997,region:'Bodensee'};
  for (const disabled of [{placeMemory:false},{sharedFlights:false}]) {
    const s=memory.open(profiles.update(enabled,disabled),()=>true);
    assert.equal(s.recordOuting(trip),false);
  }
  assert.deepEqual(files(),[]);
  const a=memory.open(enabled,()=>true);
  assert.ok(a.recordOuting(trip));
  assert.equal(a.recordOuting(trip),false);
  assert.equal(a.recordOuting({...trip,at:999,reason:'PRIVATE'}),false);
  approve(a,note('Tea'));
  a.automatic('freiflug','Wir sind zuletzt gemeinsam rund 30 nautische Meilen geflogen.')();
  assert.ok(a.recordPlaces([]));
  assert.deepEqual(a.outings(),[trip]);
  assert.deepEqual(store('pilot-b').open(enabled,()=>true).outings(),[]);
  assert.deepEqual(memory.open(profiles.update(sameName,{sharedFlights:true,placeMemory:true}),()=>true).outings(),[]);
  assert.deepEqual(memory.open(profiles.update(enabled,{placeMemory:false}),()=>true).outings(),[]);
  const b=memory.open(enabled,()=>true);
  assert.deepEqual(b.outings(),[trip]);
  approve(b,{action:'reset'});
  assert.deepEqual(b.outings(),[]);
  assert.deepEqual(files(),[]);
});

test('the 25th outing preserves the first and extra history cannot displace notes',t=>{
  const {store,files}=fixture(t);
  const p=profiles.update(maren,{sharedFlights:true,placeMemory:true});
  const m=store().open(p,yes);
  const first={from:'EDTW',to:'EDNY',at:1,region:'Bodensee'};
  for(let at=1;at<=40;at++) assert.ok(m.recordOuting({...first,at}));
  approve(m,note('Tea'));
  const session=store().open(p,yes);
  assert.equal(session.outings().length,40);
  assert.deepEqual(session.outings().at(-1),first);
  assert.equal(session.recall('drink').fact.text,'Tea');
  const {validate}=require('./tracker-companion-outings');
  assert.throws(()=>validate(Array(5000).fill(first)),/invalid_outings/);
  assert.equal(files().length,1);
});
