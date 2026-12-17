'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const core=require('../mission-pax-landscape-core.js');
const intentCore=require('../mission-pax-intent-core.js');

// Flugzeug bei 49.0 N / 8.4 E, Kurs Nord.
const pos={lat:49.0,lon:8.4,hdg:0};
const east=(km)=>8.4+km/(111.32*Math.cos(49*Math.PI/180));
const north=(km)=>49.0+km/111.32;

test('detects direction and kind, ignores ordinary questions',()=>{
 assert.deepEqual(core.detect('Was ist das für eine Autobahn links von uns?'),{direction:'left',kinds:['road']});
 assert.deepEqual(core.detect('Schau mal die Brücke da vorne'),{direction:'ahead',kinds:['bridge']});
 assert.equal(core.detect('Was ist das unter uns?').direction,'below');
 assert.ok(core.detect('Was ist das unter uns?').kinds.includes('place'),'generic question looks for common landmarks');
 assert.equal(core.detect('Wie geht es dir?'),null);
 assert.equal(core.detect('Warst du schon mal hier?'),null);
});

test('query is a bounded read-only Overpass query',()=>{
 const query=core.buildQuery(49,8.4,{direction:'left',kinds:['road']});
 assert.match(query,/^\[out:json\]/);
 assert.match(query,/highway~"\^\(motorway\|trunk\|primary\)\$"/);
 assert.match(query,/around:8000,49\.00000,8\.40000/);
 assert.equal(core.buildQuery(null,8,{kinds:['road']}),'');
});

test('evaluate keeps named hits inside the asked sector, nearest point per object',()=>{
 const json={elements:[
  {type:'way',tags:{highway:'motorway',ref:'A 5'},geometry:[{lat:north(-3),lon:east(-3)},{lat:north(3),lon:east(-3)}]},
  {type:'way',tags:{highway:'motorway',ref:'A 8'},geometry:[{lat:north(2),lon:east(4)}]},
  {type:'way',tags:{highway:'primary'},geometry:[{lat:north(0),lon:east(-1)}]},
  {type:'node',lat:north(1),lon:east(-1),tags:{place:'village',name:'Hinterdorf'}}]};
 const left=core.evaluate(json,pos,{direction:'left',kinds:['road']});
 assert.equal(left.length,1);
 assert.equal(left[0].name,'Autobahn A 5');
 assert.equal(left[0].side,'links');
 assert.ok(left[0].distanceNm>1.5&&left[0].distanceNm<1.7);
 assert.equal(core.evaluate(json,pos,{direction:'right',kinds:['road']})[0].name,'Autobahn A 8');
 assert.deepEqual(core.evaluate({elements:[]},pos,{direction:'left',kinds:['road']}),[]);
});

test('describe: map facts vs. audible guess',()=>{
 const req={direction:'left',kinds:['road']};
 const ok=core.describe(req,[{name:'Autobahn A 5',label:'Strasse',distanceNm:1.6,side:'links'}],'ok');
 assert.equal(ok.ok,true);
 assert.match(ok.text,/links, ca\. 1,6 NM: Autobahn A 5/);
 const none=core.describe(req,[],'ok');
 assert.equal(none.ok,false);
 assert.match(none.text,/nichts Brauchbares/);
 assert.match(core.describe(req,[],'failed').text,/Abfrage fehlgeschlagen/);
});

test('free question prompt: map hit is named, no hit asks for a hesitant guess',()=>{
 const ctx={hasPassenger:true,baseContext:'Rolle: Monteurin.'};
 const hit=intentCore.renderFreeQuestion('Was ist das für eine Autobahn links?',ctx,{landscape:{ok:true,text:'UMGEBUNG laut Karte (links gefragt):\n- links, ca. 1,6 NM: Autobahn A 5 (Strasse)'},landscapeFeatures:[{name:'Autobahn A 5'}]},'enroute');
 assert.match(hit.prompt,/Autobahn A 5/);
 assert.match(hit.prompt,/kein Lexikon/);
 assert.doesNotMatch(hit.prompt,/Erfinde keine Fakten ueber Ort/);
 assert.match(hit.fallbackText,/Ich glaube, das ist Autobahn A 5.*nagel mich nicht fest/);
 const guess=intentCore.renderFreeQuestion('Was ist das für eine Autobahn links?',ctx,{landscape:{ok:false,text:'UMGEBUNG: Die Karte lieferte fuer links nichts Brauchbares.'}},'enroute');
 assert.match(guess.prompt,/hoerbar unsicher/);
 assert.match(guess.fallbackText,/nicht sicher/);
});

test('lookup falls back across endpoints and reports failure without throwing',async()=>{
 const calls=[];
 const result=await core.lookup(pos,{direction:'left',kinds:['road']},{timeoutMs:2000,fetchRemote:async url=>{calls.push(url);
  if(calls.length===1)return {ok:false,status:429};
  return {ok:true,json:async()=>({elements:[{type:'way',tags:{highway:'motorway',ref:'A 5'},geometry:[{lat:north(0),lon:east(-3)}]}]})};}});
 assert.equal(calls.length,2);
 assert.ok(calls[1].startsWith(core.OVERPASS_ENDPOINTS[1]));
 assert.equal(result.status,'ok');assert.equal(result.features[0].name,'Autobahn A 5');
 const failed=await core.lookup(pos,{direction:'left',kinds:['road']},{timeoutMs:600,fetchRemote:async()=>{throw new Error('offline');}});
 assert.deepEqual(failed,{status:'failed',features:[]});
 assert.equal((await core.lookup({},{kinds:['road']})).status,'no_position');
});

test('clock directions search one hour either side, side names the clock position',()=>{
 const req=core.detect('Was ist das für ein See auf 3 Uhr?');
 assert.deepEqual(req,{direction:'clock',kinds:['lake'],clock:3});
 assert.equal(core.detect('Schau mal, die Burg bei 11 Uhr').clock,11);
 assert.equal(core.detect('Wann landen wir um 3 Uhr?'),null,'time questions without a landmark stay normal');
 // 3 Uhr = 90° rechts; 2 und 4 Uhr (60°/120°) zaehlen, 1 Uhr (30°) und 5 Uhr (150°) nicht.
 assert.equal(core.inSector(60,'clock',3),true);assert.equal(core.inSector(120,'clock',3),true);
 assert.equal(core.inSector(30,'clock',3),false);assert.equal(core.inSector(150,'clock',3),false);
 assert.equal(core.inSector(-170,'clock',12),false);assert.equal(core.inSector(170,'clock',6),true);
 const json={elements:[{type:'way',tags:{natural:'water',name:'Baggersee'},geometry:[{lat:north(1.5),lon:east(3)}]},
  {type:'way',tags:{natural:'water',name:'Vordersee'},geometry:[{lat:north(4),lon:east(0)}]}]};
 const hits=core.evaluate(json,pos,req);
 assert.deepEqual(hits.map(h=>h.name),['Baggersee']);
 assert.equal(hits[0].side,'auf 2 Uhr');
});

test('single hit of a kind is marked unambiguous, several stay coarse; no hit gives a rough location',()=>{
 const one=core.describe({direction:'left',kinds:['lake']},[{kind:'lake',name:'Rheinsee',label:'See',distanceNm:2,side:'links'}],'ok');
 assert.match(one.text,/eindeutig/);
 const two=core.describe({direction:'left',kinds:['road']},[{kind:'road',name:'A 5',label:'Strasse',distanceNm:2,side:'links'},{kind:'road',name:'B 3',label:'Strasse',distanceNm:3,side:'links'}],'ok');
 assert.doesNotMatch(two.text,/eindeutig/);
 const none=core.describe({direction:'clock',clock:3,kinds:['road']},[],'failed',{lat:49.0123,lon:8.4567,hdg:92});
 assert.match(none.text,/auf 3 Uhr nichts Brauchbares/);
 assert.match(none.text,/etwa 49,0° N 8,5° O, Kurs Ost/);
 assert.doesNotMatch(none.text,/49\.01|8\.45/);
 assert.equal(core.roughLocation({}),'');
});

test('review fixes: clock number words, English see, uniqueness before truncation, generous output limit',()=>{
 assert.equal(core.detect('Was ist das für ein Dorf auf drei Uhr?').clock,3);
 assert.equal(core.detect('Schau mal, die Kirche auf zwölf Uhr').clock,12);
 assert.equal(core.detect('Look at that town at ten o\'clock').clock,10);
 assert.equal(core.detect('Die A3 Uhrzeit Brücke')?.clock,undefined,'no clock inside other words');
 assert.deepEqual(core.detect('Can you see the bridge ahead?').kinds,['bridge']);
 assert.deepEqual(core.detect('Is that a lake on the left?').kinds,['lake']);
 assert.match(core.buildQuery(49,8.4,{direction:'left',kinds:['road']}),/ 250;$/);
 // Fuenf nahe Orte verdraengen einen zweiten See: der verbleibende See ist trotzdem nicht eindeutig.
 const elements=[1,2,3,4,5].map(i=>({type:'node',lat:north(0.2*i),lon:east(-0.5),tags:{place:'village',name:'Dorf'+i}}))
  .concat([{type:'node',lat:north(0),lon:east(-4),tags:{natural:'water',name:'Nahsee'}},{type:'node',lat:north(0),lon:east(-6),tags:{natural:'water',name:'Fernsee'}}]);
 const all=core.evaluate({elements},pos,{direction:'left',kinds:['place','lake']});
 assert.equal(all.length,5);
 const lakes=core.evaluate({elements},pos,{direction:'left',kinds:['lake']});
 assert.equal(lakes[0].unique,false);
 const one=core.evaluate({elements:elements.slice(0,6)},pos,{direction:'left',kinds:['lake']});
 assert.equal(one[0].unique,true);
 assert.match(core.describe({direction:'left',kinds:['lake']},one,'ok').text,/eindeutig/);
});

test('below: over a large lake the lake counts, a town counts up to 5 km from its centre',()=>{
 const ring=[[-6,-6],[-6,6],[6,6],[6,-6],[-6,-6]].map(([n,e])=>({lat:north(n),lon:east(e)}));
 const lake={type:'way',tags:{natural:'water',name:'Grosser See'},geometry:ring};
 const below=core.evaluate({elements:[lake]},pos,{direction:'below',kinds:['lake']});
 assert.equal(below[0].name,'Grosser See');assert.equal(below[0].side,'fast unter uns');
 const rel={type:'relation',tags:{natural:'water',name:'Relationssee'},members:[
  {role:'outer',geometry:ring.slice(0,3)},{role:'outer',geometry:ring.slice(2)},
  {role:'inner',geometry:[[-3,-3],[-3,3],[3,3],[3,-3],[-3,-3]].map(([n,e])=>({lat:north(n),lon:east(e)}))}]};
 assert.deepEqual(core.evaluate({elements:[rel]},pos,{direction:'below',kinds:['lake']}),[],'over an island the lake is not below us');
 const town={type:'node',lat:north(3.5),lon:east(0),tags:{place:'town',name:'Mittelstadt'}};
 assert.equal(core.evaluate({elements:[town]},pos,{direction:'below',kinds:['place']})[0].name,'Mittelstadt');
 assert.deepEqual(core.evaluate({elements:[town]},pos,{direction:'below',kinds:['castle','place']}).length,1);
 assert.match(core.buildQuery(49,8.4,{direction:'below',kinds:['place','road']}),/around:5000/);
 assert.match(core.buildQuery(49,8.4,{direction:'below',kinds:['road']}),/around:1800/);
});

test('compound words trigger the landscape search, place names do not (Testflug 07.12.2026)',()=>{
 const core=require('../mission-pax-landscape-core.js');
 assert.deepEqual(core.detect('Siehst du da vorne links den Kirchturm?'),{direction:'left',kinds:['church','tower']});
 assert.deepEqual(core.detect('Ist das da vorne das Freiburger Münster?').kinds,['church']);
 assert.deepEqual(core.detect('Was ist das für ein Fernsehturm rechts?').kinds,['tower']);
 assert.deepEqual(core.detect('Siehst du die Klosterkirche?').kinds,['church']);
 assert.equal(core.detect('Sind wir schon über Kirchheim?'),null);
 assert.equal(core.detect('Wann sollten wir ungefähr da sein?'),null);
});

test('a place word alone does not search: only what is visible now, not plans (User 07.12.2026)',()=>{
 const core=require('../mission-pax-landscape-core.js');
 for(const text of ['Siehst du da vorne links den Kirchturm?','Schau mal, da unten der See!','Kennst du die Burg da drüben?','Siehst du den Fluss?','Welcher Berg ist das auf zwei Uhr?','Ist das die Autobahn unter uns?','Sind wir schon über dem See?','Is that the river down there?'])
  assert.ok(core.detect(text),text);
 for(const text of ['Auf dem Weihnachtsmarkt möchte ich mir den großen Kirchturm anschauen.','Sollen wir nachher noch in die Kirche gehen?','Morgen wollen wir an den See fahren.','Das Konzert ist im Münster, oder?','Ich war früher oft auf der Burg.','Wir landen gleich am Flugplatz.','Wie weit ist es noch bis zum Flughafen?','Nach der Landung schauen wir uns den Dom an.','Hast du die Straße zum Hotel schon rausgesucht?','Wollen wir später auf den Turm steigen?','Fährt vom Flugplatz ein Bus in die Stadt?','Wie heißt nochmal das Dorf, in dem deine Oma wohnt?','We will visit the cathedral later.'])
  assert.equal(core.detect(text),null,text);
});

test('requestFor (v688): direction, clock and kinds from the sentence, all kinds when none is named', () => {
 assert.deepEqual(core.requestFor('Was ist das für eine Kirche links?'),{direction:'left',kinds:['church']});
 const clock=core.requestFor('Was ist da auf 2 Uhr?');
 assert.equal(clock.direction,'clock'); assert.equal(clock.clock,2);
 assert.ok(clock.kinds.length>5,'no kind named: all kinds');
 assert.ok(!clock.kinds.includes('bridge'));
 assert.equal(core.requestFor('Schau mal raus').direction,null);
});

test('Gebetshaus nach Religion, Gipfel nach Höhe gewichtet (17.12.2026)', () => {
  const json = { elements: [
    { tags: { amenity: 'place_of_worship', religion: 'muslim', name: 'Merkez' }, lat: north(0.3), lon: 8.4 },
    { tags: { amenity: 'place_of_worship', name: 'St. Peter' }, lat: north(0.4), lon: 8.4 },
    { tags: { natural: 'peak', name: 'Vorgipfel', ele: '2800' }, lat: north(1.5), lon: 8.4 },
    { tags: { natural: 'peak', name: 'Hauptgipfel', ele: '4400' }, lat: north(3), lon: 8.4 }
  ] };
  const found = core.evaluate(json, pos, { kinds: ['church', 'mountain'], direction: 'ahead' });
  assert.deepEqual(found.filter(f => f.kind === 'church').map(f => f.label), ['Moschee', 'Kirche']);
  assert.deepEqual(found.filter(f => f.kind === 'mountain').map(f => f.name), ['Hauptgipfel', 'Vorgipfel']);
});
