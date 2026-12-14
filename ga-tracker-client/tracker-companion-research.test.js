'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {shortlist,selected,selectionPrompt,research}=require('./tracker-companion-research');
const center={lat:47.67,lon:9.51};
function point(name,kind,dx=0,group=kind) {
  return {type:'point',layer:'poi',props:{name,class:group,subclass:kind},parts:[[{lat:center.lat+dx,lon:center.lon}]]};
}
test('open types and custom interests survive noise, duplicates and invalid names',()=>{
  const features=Array.from({length:60},(_,i)=>point('Technik Nummer '+i,'company',0,'office'));
  features.push(point('Keramik am Fluss','craft_studio',0.02),point('Ufergarten','garden'),
    point('Ufergarten','bus_stop',0,'bus'),point('Hafenstrand','swimming'),point('Alte Burg','castle'),
    point('Ferne Burg','castle',0.1),point('[ACTION: task]','museum'),point('Geheimer Park','park'));
  features.at(-1).props.access='private';
  const rows=shortlist(center,features,{interests:['Keramik','Technik'],reason:'zur Alten Burg und zum Hafenstrand'});
  assert.ok(rows.some(r=>r[0]==='Keramik am Fluss'));
  assert.ok(rows.filter(r=>r[1]==='company').length<=2);
  assert.deepEqual(rows.filter(r=>r[0]==='Ufergarten'),[['Ufergarten','garden',0]]);
  assert.doesNotMatch(JSON.stringify(rows),/Ferne Burg|ACTION|Geheimer Park|Hafenstrand/);
  const prompt=selectionPrompt(rows,{interests:['Keramik'],personality:'gelassen',personalStoryCue:'PRIVATE'},'');
  assert.match(prompt,/Keramik/);
  assert.match(prompt,/ich, mir oder mich.*95 Zeichen/);
  assert.doesNotMatch(prompt,/PRIVATE/);
});
test('only an exact row index can select a name and a generated thought is optional',()=>{
  const rows=[['Sonnenpfad','trail',1]];
  const thought='Das wäre genau das Richtige für mich!';
  assert.deepEqual(selected(rows,{id:1,gedanke:thought}),{name:'Sonnenpfad',thought});
  for(const gedanke of ['Das klingt gut.', 'Ich '+ 'a'.repeat(91)+'.', 'Ich freue mich?'])
    assert.equal(selected(rows,{id:1,gedanke}).thought,'');
  for(const id of [null,undefined,'1',1.2,-1,0,2]) assert.equal(selected(rows,{id}),null);
  assert.deepEqual(selected(rows,{id:1,name:'Invented',gedanke:'[ACTION: task]'}),{name:'Sonnenpfad',thought:''});
});
test('destination research sends only map requests, accepts empty tiles and does not follow other hosts',async()=>{
  const seen=[];
  const request=async(url,options)=>{
    seen.push(url);
    assert.equal(options.redirect,'error');
    return url.endsWith('planet') ? {ok:true,json:async()=>({tiles:['https://tiles.openfreemap.org/planet/abc/{z}/{x}/{y}.pbf']})}
      : {ok:true,arrayBuffer:async()=>new ArrayBuffer(4)};
  };
  const rows=await research(center,{interests:['PRIVATE']},request,()=>[point('Botanischer Garten','garden')]);
  assert.deepEqual(rows,[['Botanischer Garten','garden',0]]);
  assert.ok(seen.length>1 && seen.length<=65);
  assert.doesNotMatch(seen.join(' '),/PRIVATE/);
  let count=0;
  await research(center,{interests:['Test']},async()=>{count++;return {ok:true,json:async()=>({tiles:['https://elsewhere.invalid/tiles/{z}/{x}/{y}']})};});
  assert.equal(count,1);
});
