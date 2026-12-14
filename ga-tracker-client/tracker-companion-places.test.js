'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createPlaces,hint}=require('./tracker-companion-places');
const {createCompanionMemory}=require('./tracker-companion-memory');
const {createLookout}=require('./tracker-companion-lookout');
const core=require('../pax-companion-profile-core');

const maren=core.update(core.fromTemplate(),{placeMemory:true,fileMemory:true});
const field={kind:'airfield',name:'Testplatz',id:'sensitive-coordinate-key',fixed:true};
const epoch=Date.UTC(2026,11,12,23,59,40);
function setup(t) {
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'ga-places-'));
  t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
  const state={ms:epoch};
  const now=()=>state.ms;
  function open(profile=maren,pilotId='a') {
    const notes=createCompanionMemory({pilotId,directory,now}).open(profile,()=>true);
    return {notes,places:createPlaces(notes,now)};
  }
  return {open,state,read:()=>fs.readFileSync(path.join(directory,fs.readdirSync(directory)[0]),'utf8'),directory};
}
const completed={kind:'free',startTs:epoch+100,endTs:epoch+50000,distanceNm:12,endReason:'landed'};
test('one entry per flight, isolated per pilot and profile, touchdown date instead of taxi end',t=>{
  const {open,state,read}=setup(t);
  const {places,notes}=open();
  places.see(field,epoch+500);
  places.see(field,epoch+600);
  places.see(field,epoch+1000,true);
  assert.equal(places.recall(field.id),null);
  state.ms=completed.endTs;
  places.finish(completed);
  places.see(field,epoch+1000,true);
  places.finish(completed);
  const result={flights:1,landings:1,date:'2026-12-12'};
  assert.deepEqual(open().places.recall(field.id),result);
  assert.doesNotMatch(read(),/sensitive-coordinate-key/);
  assert.match(read(),/Testplatz/);
  assert.equal(open(maren,'b').places.recall(field.id),null);
  assert.equal(open(core.update(core.duplicate(maren),{fileMemory:true,placeMemory:true})).places.recall(field.id),null);
  assert.equal(open(core.update(maren,{placeMemory:false})).places.recall(field.id),null);
  const proposal=notes.propose({action:'remember',scope:'profile',key:'test',text:'test'});
  assert.ok(notes.confirm(proposal.token,true).ok);
  assert.deepEqual(places.recall(field.id),result);
  places.see(field,state.ms+200);
  const second={...completed,startTs:state.ms+100,endTs:state.ms+50000};
  state.ms=second.endTs;
  places.finish(second);
  assert.deepEqual(places.recall(field.id),{...result,flights:2,visit:'2026-12-13'});
  assert.match(hint(places.recall(field.id)),/Letzte Landung .*2026-12-12.*in der Nähe .*2026-12-13/);
  const reset=notes.propose({action:'reset'});
  assert.ok(notes.confirm(reset.token,true).ok);
  assert.equal(places.recall(field.id),null);
});
test('RAM only, no airport claim after touch-and-go, no memory for moving name labels',t=>{
  const {open,state,directory}=setup(t);
  const {places,notes}=open(core.update(maren,{fileMemory:false}));
  places.see(field,epoch+200,true);
  places.airborne();
  places.see({...field,kind:'lake',id:'lake',fixed:false},epoch+800);
  state.ms=completed.endTs;
  places.finish(completed);
  assert.equal(places.recall('lake'),null);
  assert.match(hint(places.recall(field.id)),/Landung ist nicht belegt/);
  assert.deepEqual(fs.readdirSync(directory),[]);
  notes.close();
  assert.equal(places.recall(field.id),null);
});
test('unshared, interrupted, disabled and stale flights never persist',t=>{
  const {open,state,directory}=setup(t);
  const {places,notes}=open();
  state.ms=completed.endTs;
  for(const patch of [{startTs:epoch-1},{kind:'mission'},{endReason:'reposition'},{endTs:state.ms+1}]) {
    places.see(field,epoch+1000,true);
    places.finish({...completed,...patch});
  }
  assert.equal(places.recall(field.id),null);
  notes.close();
  places.see(field,epoch+1000,true);
  places.finish(completed);
  assert.deepEqual(fs.readdirSync(directory),[]);
});
test('landing requires a runway and unique airport on a complete map',()=>{
  const airport={lat:48,lon:8,tags:{aeroway:'aerodrome',name:'Testfeld'}};
  const runway={cls:'runway',type:'line',parts:[[{lat:48,lon:7.99},{lat:48,lon:8.01}]]};
  for (const mode of ['unique','ambiguous','partial','taxiway','jump']) {
    const seen=[];
    const places={airborne(){},see(o,at,touchdown){if(touchdown)seen.push(o.name);}};
    const lookout=createLookout({createCache:()=>({update:async()=>{},readyElements:()=>({
      elements:mode==='ambiguous'?[airport,{...airport,lon:8.01}]:[airport],partial:mode==='partial'}),
      groundFeatures:()=>({status:'ok',features:mode==='taxiway'?[]:[runway]})})});
    const tick=(onGround,lon)=>lookout.observe({onGround,lat:48,lon,gsKts:60,observedAt:onGround?2000:1000},'s',[],null,places);
    tick(false,mode==='jump'?8.1:8.001);
    tick(true,8);
    assert.deepEqual(seen,mode==='unique'?['Testfeld']:[],mode);
  }
});
test('discarding an interrupted flight rejects its remaining segment',t=>{
  const {open,state,read,directory}=setup(t);
  const {places}=open();
  places.see(field,epoch+500);
  state.ms+=1000;
  places.discard();
  places.see(field,epoch+1500,true);
  state.ms=completed.endTs;
  places.finish(completed);
  assert.deepEqual(fs.readdirSync(directory),[]);
});
test('bad place data stays untouched, edited names cannot enter conversation hints',t=>{
  const {open,state,directory,read}=setup(t);
  const {places}=open();
  places.see(field,epoch+500);
  state.ms=completed.endTs;
  places.finish(completed);
  const file=path.join(directory,fs.readdirSync(directory)[0]);
  const data=JSON.parse(read());
  data.places[0].name='PrivateLabel';
  fs.writeFileSync(file,JSON.stringify(data));
  assert.doesNotMatch(hint(places.recall(field.id)),/PrivateLabel/);
  data.places[0].landings=23;
  fs.writeFileSync(file,JSON.stringify(data));
  assert.equal(places.recall(field.id),null);
  const prior=read();
  const next={...completed,startTs:state.ms+1,endTs:state.ms+50000};
  places.see(field,state.ms+500);
  state.ms=next.endTs;
  places.finish(next);
  assert.equal(read(),prior);
});

test('source contact and map must agree, source time decides the UTC date',t=>{
  for (const [at,expected] of [[epoch+19900,1],[epoch+10500,0],[null,0],[epoch-1,0]]) {
    const {open,state,read}=setup(t);
    const {places}=open();
    places.see(field,epoch+20100,true);
    state.ms=completed.endTs;
    places.finish({...completed,lastContactAt:at});
    const result=open().places.recall(field.id);
    assert.equal(result.landings,expected);
    assert.equal(result.visit,undefined);
    assert.equal(result.date,expected?'2026-12-12':'2026-12-13');
    assert.doesNotMatch(read(),/normalFpm|offsetM|sensitive-coordinate-key/);
  }
});

test('ranking shared visits requires contextual consent and stays within the owner',t=>{
  const {open,state}=setup(t);
  const opted=core.update(maren,{contextualRecall:true});
  const {places,notes}=open(opted);
  places.see(field,epoch+500,true);
  state.ms=completed.endTs;
  places.finish(completed);
  assert.equal(places.rank(field.id),2);
  const reset=notes.propose({action:'reset'});
  assert.ok(notes.confirm(reset.token,true).ok);
  assert.equal(places.rank(field.id),0);
  places.see(field,state.ms+200,true);
  const next={...completed,startTs:state.ms+100,endTs:state.ms+50000};
  state.ms=next.endTs;
  places.finish(next);
  assert.equal(places.rank(field.id),2);
  notes.close();
  assert.equal(places.rank(field.id),0);
  assert.equal(open(maren).places.rank(field.id),0);
  assert.equal(open(opted,'b').places.rank(field.id),0);
  assert.equal(open(core.update(core.duplicate(opted),{placeMemory:true,contextualRecall:true,fileMemory:true})).places.rank(field.id),0);
});
