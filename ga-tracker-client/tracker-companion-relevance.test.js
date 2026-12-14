'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createRelevance}=require('./tracker-companion-relevance');
const castle={id:'a',topics:['Geschichte','Architektur'],radiusM:4000,distanceM:2000};
const lake={...castle,id:'b',topics:['Natur']};
function setup(interests=[],session='s') {
  const r=createRelevance({sessionId:session,interests});
  return {
    frame:(t,objects=[castle,lake])=>r.observe({session,observedAt:t*1000,objects}),
    mention:(t,ids=['a'],owner=session)=>r.pilotReference({session:owner,frameAt:t*1000,ids})
  };
}
test('interest multiplies only the matching rate, once and independently of tick frequency',()=>{
  for (const step of [0.25,1,5]) {
    const {frame}=setup([' geschichte ','Architektur']);
    assert.equal(frame(0)[0].score,0);
    for(let i=step;i<20;i+=step) frame(i);
    assert.deepEqual(frame(20).map(x=>x.score),[20,10]);
  }
});
test('closer and object-specific maneuver increase rate, bounded at 100',()=>{
  const {frame}=setup();
  const objects=[castle,{...lake,distanceM:1000},{...castle,id:'c',maneuver:1}];
  frame(0,objects);
  assert.deepEqual(frame(4,objects).map(x=>x.score),[2,3,4]);
  for(let i=5;i<=120;i++) frame(i,objects);
  assert.deepEqual(frame(121,objects)[2],{id:'c',score:100,pilotMentioned:false});
});
test('only the resolved object belongs to the pilot conversation, isolated by session',()=>{
  const {frame,mention}=setup(), other=setup([],'other');
  frame(0); other.frame(0);
  for (const ids of [[],['a','b'],['unknown']]) assert.equal(mention(0,ids),null);
  assert.equal(mention(0,['a'],'other'),null);
  frame(1);
  assert.equal(mention(0),null);
  assert.deepEqual(mention(1),{id:'a',score:0.5,pilotMentioned:true});
  assert.deepEqual(frame(2).map(x=>[x.score,x.pilotMentioned]),[[1,true],[1,false]]);
  assert.equal(other.frame(2)[0].score,1);
});
test('outside loses relevance, no stale references or time credit across gaps',()=>{
  const {frame,mention}=setup();
  frame(0); mention(0);
  assert.deepEqual(frame(1,[{...castle,distanceM:5000}]),[]);
  assert.equal(mention(1,["missing"]),null);
  assert.ok(frame(2)[0].score<100);
  assert.deepEqual(frame(1),[]);
  assert.equal(frame(10)[0].score,0);
  assert.equal(frame(10.5)[0].pilotMentioned,false);
  frame(11,[]);
  assert.equal(frame(12)[0].score,0);
});
test('pilot can discuss a distant POI without adding any interest',()=>{
  const {frame,mention}=setup();
  const far=[{...castle,distanceM:6000}];
  assert.deepEqual(frame(0,far),[]);
  assert.deepEqual(mention(0),{id:'a',score:0,pilotMentioned:true});
  for(let t=1;t<=21;t++) assert.deepEqual(frame(t,far),[]);
  assert.equal(frame(22)[0].pilotMentioned,false);
});
