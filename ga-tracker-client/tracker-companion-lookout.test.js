'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createLookout}=require('./tracker-companion-lookout');
const {createRelevance}=require('./tracker-companion-relevance');

const point=(x,y)=>({lat:48+y/111320,lon:8+x/(111320*Math.cos(48*Math.PI/180))});
const castle={tags:{historic:'castle',name:'Testburg'},...point(0,0)};
const frame=(sec,x,y)=>({...point(x,y),observedAt:1000*sec,onGround:false,gsKts:100});
function fixture(elements=[castle]) {
  const logs=[],signals=[];
  const lookout=createLookout({write:s=>logs.push(s),createCache:({signal})=>{
    signals.push(signal);
    return {update:async()=>{},readyElements:()=>({elements,partial:false})};
  }});
  return {logs,signals,lookout,tick:(s,x,y,session='a',topics=[])=>lookout.observe(frame(s,x,y),session,topics)};
}

test('straight pass never counts as orbit, even along a large bearing change',()=>{
  const {tick}=fixture();
  for(let i=0;i<=20;i+=2) {
    const row=tick(i,50*i-500,120);
    if (i) assert.equal(row.maneuver,0);
  }
});
for(const direction of [1,-1]) test('sustained turn around the POI boosts only this session '+direction,()=>{
  const {tick,signals,logs}=fixture();
  let row;
  for(let i=0;i<=20;i+=2) row=tick(i,500*Math.cos(i/10),direction*500*Math.sin(i/10),'a',['Geschichte']);
  assert.ok(row.score>40);
  assert.ok(row.maneuver>0.9);
  assert.equal(logs.length,1);
  assert.match(logs[0],/^COMPANION_LOOKOUT kind=castle score=\d+ maneuver=0.00 partial=false$/);
  assert.equal(tick(22,0,500,'b'),undefined);
  assert.equal(signals[0].aborted,true);
  assert.ok(tick(24,0,450,'b').score<2);
});
test('teleport, time gap and landing release the previous encounter',()=>{
  const {tick,signals,lookout}=fixture();
  tick(0,0,400);
  assert.ok(tick(2,0,500));
  assert.equal(tick(4,0,-500),undefined);
  assert.equal(tick(12,0,-510),undefined);
  lookout.observe({...frame(14,0,-500),onGround:true},'a',[]);
  assert.equal(signals.length,3);
  assert.ok(signals.every(s=>s.aborted));
});
test('river uses nearest segment and duplicate tiles do not double its rate',()=>{
  const river={tags:{waterway:'river',name:'Fluss'},members:[{geometry:[point(-8000,0),point(8000,0)]}]};
  const {tick}=fixture([river,river]);
  tick(0,0,1000);
  const row=tick(2,100,1000);
  assert.equal(row.kind,'river');
  assert.ok(Math.abs(row.score-1.6)<0.001);
});
test('incomplete tiles freeze a pilot reference briefly without keeping a targetable ghost',()=>{
  const scores=createRelevance({sessionId:'a'});
  const sample=(t,visible)=>scores.observe({session:'a',observedAt:t*1000,partial:true,
    objects:visible?[{id:'p',distanceM:200,radiusM:500}]:[]});
  sample(0,true);
  scores.pilotReference({session:'a',frameAt:0,ids:['p']});
  assert.deepEqual(sample(2,false),[]);
  assert.equal(scores.pilotReference({session:'a',frameAt:2000,ids:['p']}),null);
  assert.equal(sample(4,true)[0].pilotMentioned,true);
  sample(6,false); sample(8,false);
  assert.equal(sample(10,true)[0].pilotMentioned,false);
});

test('turning onto an approach has less weight than an orbit, turning away has none',()=>{
  const path=[[-1300,-300],[-1300,-200],[-1270,-110],[-1200,-40],[-1100,0],[-1000,0]];
  const run=points=>{
    const {tick}=fixture();
    return points.map(([x,y],i)=>tick(i*2,x,y)).at(-1).maneuver;
  };
  assert.equal(run(path),0.4);
  assert.equal(run(path.reverse()),0);
});

test('pilot question uses heading at capture, ignores ambiguous and obsolete matches',()=>{
  const other={...castle,...point(1800,0),tags:{historic:'castle',name:'Zweitburg'}};
  const {lookout}=fixture([castle,other]);
  function observe(sec,hdg) { return lookout.observe({...frame(sec,900,0),hdg},'a',[]); }
  observe(1,0); observe(3,180);
  assert.equal(lookout.reference('a',1200,'Was ist das für eine Burg?'),null);
  assert.equal(lookout.reference('b',1200,'Wie heißt die Burg links?'),null);
  assert.match(lookout.reference('a',1200,'Wie heißt die Burg links?').id,/Testburg/);
  assert.match(observe(3.5,180).id,/Zweitburg/);
  assert.match(observe(5,180).id,/Zweitburg/);
  assert.match(lookout.reference('a',3200,'Die Zweitburg gefällt mir.').id,/Zweitburg/);
  lookout.end();
  assert.equal(lookout.reference('a',3200,'Die Zweitburg gefällt mir.'),null);
});
test('partial coverage or a disappeared landmark cannot resolve a generic reference',()=>{
  const cache={partial:true,elements:[castle]};
  const lookout=createLookout({createCache:()=>({update:async()=>{},readyElements:()=>cache})});
  const observe=sec=>lookout.observe({...frame(sec,500,0),hdg:0},'a',[]);
  observe(1);
  assert.equal(lookout.reference('a',1000,'Schau mal die Burg links!'),null);
  cache.partial=false;
  observe(3);
  assert.equal(lookout.reference('a',3000,'Schau mal die Burg rechts!'),null);
  assert.equal(lookout.reference('a',3000,'Schau mal die Burg links!').kind,'castle');
  cache.elements=[];
  observe(5);
  assert.equal(lookout.reference('a',3000,'Schau mal die Burg links!'),null);
});

test('pilot mention removes a naturally saturated leader and preserves the runner-up score',()=>{
  const lake={tags:{natural:'water',name:'Testsee'},...point(5200,0)};
  const {tick,lookout}=fixture([castle,lake]);
  let leader;
  for(let i=0;i<=120;i+=2) leader=tick(i,200,0);
  assert.equal(leader.score,100);
  assert.equal(leader.kind,'castle');
  assert.match(lookout.reference('a',120000,'Die Testburg gefällt mir.').id,/Testburg/);
  const next=tick(121,200,0);
  assert.equal(next.kind,'lake');
  assert.ok(next.score>65 && next.score<66);
  assert.equal(tick(122,200,0).kind,'lake');
});

test('only tied relevant POIs prefer a shared landing, never an excluded topic',()=>{
  const field={tags:{aeroway:'aerodrome',name:'Testfeld'},...point(0,0)};
  const {lookout}=fixture([castle,field]);
  const places={airborne(){},see(){},rank:id=>id.includes('airfield')?2:0};
  const tick=(s,allow)=>lookout.observe(frame(s,0,0),'a',['Geschichte'],allow,places);
  for(let i=0;i<80;i+=2) tick(i);
  assert.equal(tick(80).kind,'castle');
  for(let i=82;i<=102;i+=2) tick(i);
  assert.equal(tick(103).kind,'airfield');
  assert.equal(tick(104,kind=>kind!=='airfield').kind,'castle');
  assert.equal(lookout.observe(frame(105,0,0),'a',['Geschichte']).kind,'castle');
});
