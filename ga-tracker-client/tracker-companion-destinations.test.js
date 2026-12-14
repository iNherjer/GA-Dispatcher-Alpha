'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {catalog,makeCatalog,namedLake}=require('./tracker-companion-destinations');
const twin={aircraftClass:'mep',categories:['ga','traffic']};
test('real airport catalog separates hospital pads, town names and regional alternatives',async()=>{
  const index=await catalog();
  for(const [name,code] of [['Friedrichshafen','EDNY'],['Freiburg','EDTF'],['Winzeln','EDTW'],['Bodensee','EDTZ']]) {
    assert.equal(index.lookup(name,twin)?.code,code,name);
  }
  assert.equal(index.lookup('',twin,{lat:48.27917,lon:8.42833}).code,'EDTW');
  assert.equal(index.lookup('',twin,{lat:49,lon:0}),null);
  assert.equal(index.lookup('Bodensee',{aircraftClass:'sep'}).code,'EDTZ');
  assert.equal(index.lookup('EDNY',{aircraftClass:'mep',categories:['ultralight']}),null);
  assert.equal(namedLake('Bodensee'),'Bodensee');
  assert.equal(namedLake('Bodensee. Instruction'),undefined);
});
test('UL and closed strips, unknown regions, ambiguous airports and the departure are excluded',async()=>{
  const make=(name,type,lon)=>({name,type,lat:47.705,lon});
  const index=await makeCatalog({UL01:make('UL','ultralight',9.195),CLOS:make('Closed','closed',9.196),
    AP01:make('See','ga',9.2),AP02:make('See','traffic',9.21)},[],{classify:r=>r.type});
  assert.equal(index.lookup('Bodensee',twin,null,'AP01').code,'AP02');
  assert.equal(index.lookup('UL01',twin),null);
  assert.equal(index.lookup('Bodensee',{...twin,categories:['ultralight']}).code,'UL01');
  assert.equal(index.lookup('AP01',{categories:['traffic']}),null);
  assert.equal(index.lookup('See',twin),null);
  assert.equal(index.lookup('Unknown',twin),null);
});

test('target prompt requires a known nearby lake or an unambiguous destination field',async()=>{
  const index=await catalog();
  const field=index.lookup('EDNY',twin);
  const airport={kind:'airfield',field};
  assert.match(index.outingTarget('EDNY',field,airport),/EDNY/);
  assert.equal(index.outingTarget('EDNY',field,{kind:'airfield',field:index.lookup('EDTZ',twin)}),'');
  assert.equal(index.outingTarget('EDNY',field,{kind:'castle'}),'');
  assert.equal(index.outingTarget('EDNY',field,{kind:'lake',region:'unknown'}),'');
  assert.equal(index.outingTarget('EDNY',index.lookup('EDTF',twin),{kind:'lake',region:'Bodensee'}),'');
  assert.match(index.outingTarget('EDNY',field,{kind:'lake',region:'Bodensee'}),/EDNY/);
});
