'use strict';
// Isolated geometry study. Inputs in local east/north metres, axes referenced
// to true north. No production scoring or aircraft-specific limits.
const test=require('node:test');
const assert=require('node:assert/strict');
const {classify}=require('../ga-tracker-client/tracker-ground-spot');
const {createFreeFlightRecorder}=require('../ga-tracker-client/tracker-free-flight-recorder');

function measure({east,north,track},runways) {
  if (![east,north,track].every(Number.isFinite)) return null;
  const matches=[];
  for(const {x,y,heading,width,length} of runways) {
    if (![x,y,heading,width,length].every(Number.isFinite) || width<=0 || length<=0) return null;
    const h=heading*Math.PI/180;
    const along=(east-x)*Math.sin(h)+(north-y)*Math.cos(h);
    const across=(east-x)*Math.cos(h)-(north-y)*Math.sin(h);
    if(Math.abs(along)>length/2 || Math.abs(across)>width/2) continue;
    const alignment=Math.cos((track-heading)*Math.PI/180);
    // Conservative ambiguity screen for this synthetic experiment only.
    if(Math.abs(alignment)<Math.cos(Math.PI/6)) return null;
    matches.push({rightM:across*Math.sign(alignment),fraction:Math.abs(across)/(width/2)});
  }
  return matches.length===1 ? matches[0] : null;
}
const runway={x:0,y:0,heading:0,width:30,length:1000};
const contact={east:9,north:0,track:0};
test('same contact, opposite travel direction and different runway width',()=>{
  assert.deepEqual(measure(contact,[runway]),{rightM:9,fraction:0.6});
  assert.equal(measure({...contact,track:180},[runway]).rightM,-9);
  assert.equal(measure(contact,[{...runway,width:60}]).fraction,0.3);
  assert.equal(measure({east:0,north:9,track:90},[{...runway,heading:90}]).rightM,-9);
});
test('ambiguous, unknown or beyond pavement stays ungraded',()=>{
  for (const list of [[],[runway,{...runway,x:18}],[runway,{...runway,heading:90}],[{...runway,width:null}]])
    assert.equal(measure(contact,list),null);
  assert.equal(measure({...contact,north:501},[runway]),null);
  assert.equal(measure({...contact,track:null},[runway]),null);
});
test('existing ground classification reports containment, not centerline distance',()=>{
  const p=(x,y)=>({lat:48+y/111195,lon:8+x/74404});
  const pos=p(0,9);
  const line=classify([{cls:'runway',type:'line',parts:[[p(-500,0),p(500,0)]]}],pos);
  const area=classify([{cls:'runway',type:'polygon',parts:[[p(-500,-15),p(500,-15),p(500,15),p(-500,15),p(-500,-15)]]}],pos);
  assert.equal(line.runwayM,9);
  assert.equal(area.distM,0);
  assert.equal(area.runwayM,null);
});
function record(contacts) {
  const recorder=createFreeFlightRecorder();
  let i=0,entry;
  function sample(onGround,gsKts,touchdownFpm=null,vsFpm=0,gForce=1) {
    i++;
    const result=recorder.observe({observedAt:1700000000000+500*i,lat:48,lon:8+Math.min(i,120)*0.0002,
      altFt:onGround?1000:1600,aglFt:onGround?0:600,gsKts,onGround,vsFpm,touchdownFpm,bankDeg:0,gForce,
      simPaused:false,inMenuOrMap:false});
    if(result.entry) entry=result.entry;
  }
  for(let n=0;n<100;n++) sample(false,70,null,0,n===42?2.3:1);
  for(const value of contacts) { sample(false,60); sample(true,60,value,-20,1.15); }
  for(let n=0;n<60;n++) sample(true,0);
  return entry;
}
test('characterize current recorder, not a desired landing rating',()=>{
  const two=record([-480,-95]);
  assert.equal(two.touchdownVsFpm,-95);
  assert.equal(two.track.marks.touchdowns.length,2);
  assert.equal(two.maxGForce,2.3);
  assert.equal(record([null]).touchdownVsFpm,-20);
  assert.equal(record([0]).touchdownVsFpm,0);
});
