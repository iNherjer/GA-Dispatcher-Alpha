'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createOutings,retrospective}=require('./tracker-companion-outings');
const {catalog}=require('./tracker-companion-destinations');

test('only a flight with the right departure and final landing can complete the adopted trip',async()=>{
  const index=await catalog();
  function fly({from='EDTW',to='EDNY',end={},interrupted=false,overflight=false}={}) {
    const saved=[];
    const history=createOutings({recordOuting:r=>saved.push(r)},()=>60000);
    const trip={from:'EDTW',to:'EDNY',index,reason:'Bodensee - privat'};
    const tick=(observedAt,code,onGround,completedFlight)=>history.observe(trip,{
      ...index.lookup(code),observedAt,onGround,completedFlight});
    tick(1000,from,true);
    tick(1500,from,false);
    trip.airborne=true;
    if (interrupted) history.reset();
    tick(30000,to,false);
    tick(30500,to,!overflight);
    tick(60000,to,!overflight,{kind:'free',endReason:'landed',startTs:1000,endTs:60000,
      lastContactAt:30500,distanceNm:65,...end});
    return saved;
  }
  assert.deepEqual(fly(),[{from:'EDTW',to:'EDNY',region:'Bodensee',at:30500}]);
  for (const patch of [{from:'EDTF'},{to:'EDTZ'},{interrupted:true},{overflight:true},
    {end:{endReason:'reposition'}},{end:{kind:'mission'}},{end:{runwayCode:'EDTZ'}},
    {end:{lastContactAt:null}},{end:{lastContactAt:28000}},{end:{distanceNm:0}}])
    assert.deepEqual(fly(patch),[],JSON.stringify(patch));
});

test('a retrospective alone does not start planning, a future request can',()=>{
  for (const line of ['Weißt du noch, damals am Bodensee?', 'Ich denke gerne an unseren Ausflug nach Freiburg.',
    'Wie gern sind wir damals nach Friedrichshafen geflogen!', 'Wann war unser letzter gemeinsamer Ausflug?'])
    assert.ok(retrospective(line),line);
  for (const line of ['Nach Friedrichshafen könnten wir mal wieder.', 'Damals war es schön, lass uns wieder nach Freiburg fliegen.'])
    assert.equal(retrospective(line),false,line);
});

test('a visit in another year cannot confirm the requested flight',async()=>{
  const row=year=>({from:'EDTW',to:'EDNY',at:Date.UTC(year,7,10),region:'Bodensee'});
  const history=createOutings({outings:()=>[row(2026),row(2024)]},Date.now);
  assert.equal(await history.recall('Weißt du noch, unser Flug an den Bodensee 2025?'),null);
  const old=await history.recall('Wann waren wir 2024 in Friedrichshafen?');
  assert.equal(old.row.at,row(2024).at);
});
