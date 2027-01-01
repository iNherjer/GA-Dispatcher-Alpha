'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),core=require('../mission-fire-place-core.js');
const origin={lat:48.3,lon:8.5},at=(x,y)=>({lat:origin.lat+y/111320,lon:origin.lon+x/(111320*Math.cos(origin.lat*Math.PI/180))});
const box=(x0,y0,x1,y1)=>[at(x0,y0),at(x1,y0),at(x1,y1),at(x0,y1),at(x0,y0)];
const way=(id,tags,geometry)=>({type:'way',id,tags,geometry});
const field=way(1,{landuse:'meadow'},box(-2500,-2500,2500,2500));
const road=way(2,{highway:'tertiary',name:'Waldstraße'},[at(-2400,900),at(2400,900)]);
const lake=way(3,{natural:'water'},box(300,-2000,1400,600));
const geo=(...extra)=>core.geometry({elements:[field,...extra]},origin);
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const rng=seed=>()=>(seed=(seed*16807)%2147483647)/2147483647;

test('full plan: every place is checked, spaced and lies in reach',()=>{
 for(let seed=1;seed<=25;seed++){
  const g=geo(road,lake),p=core.plan(g,{count:1+seed%3,random:rng(seed)});
  assert.equal(p.sites.length,1+seed%3);
  const fire=[...p.sites,...p.spread];
  for(const s of fire)assert.equal(core.siteError(s,g),'');
  for(const [i,a] of fire.entries())for(const b of fire.slice(i+1))assert.ok(gap(a,b)>=core.SITE_GAP_M-1e-6);
  for(const s of p.spread)assert.ok(gap(s,p.sites[0])>=199&&gap(s,p.sites[0])<=601);
  assert.equal(core.vehicleError(p.vehicle,g),'');
  assert.ok(fire.every(s=>gap(s,p.vehicle)>=core.VEHICLE_SITE_GAP_M));
  assert.equal(p.vehicle.roadName,'Waldstraße');assert.ok(Math.abs(Math.abs(p.vehicle.y-900)-12)<0.1);
  assert.ok([90,270].includes(p.vehicle.hdg));
 }
});
test('on open land six spread places cover every wind direction within 60 degrees',()=>{
 const p=core.plan(geo(),{sites:[{x:800,y:800}]});
 assert.equal(p.spread.length,6);assert.equal(p.vehicle,null,'no road, no vehicle');
 for(let wind=0;wind<360;wind+=10)assert.ok(p.spread.some(s=>Math.abs((s.bearingDeg-wind+540)%360-180)<=60));
});
test('a lake reduces the reserve instead of getting places in it',()=>{
 const p=core.plan(geo(road,lake),{sites:[{x:150,y:-700}]});
 assert.ok(p.spread.length>0&&p.spread.length<6);
 assert.ok(p.spread.every(s=>s.x<=252));
});
test('proposed places stay when valid, otherwise the code chooses',()=>{
 const g=geo(road,lake);
 assert.deepEqual(core.plan(g,{sites:[{x:-800,y:0}]}).sites.map(s=>[s.x,s.y]),[[-800,0]]);
 const moved=core.plan(g,{sites:[{x:800,y:0}],random:rng(3)});
 assert.equal(core.siteError(moved.sites[0],g),'');assert.notEqual(moved.sites[0].x,800);
});
test('harmless places avoid the forest and have no spread; vehicle never stands in forest',()=>{
 const forest=way(4,{landuse:'forest'},box(-2400,-2400,0,2400)),g=core.geometry({elements:[forest,way(5,{landuse:'meadow'},box(1,-2400,2400,2400)),road]},origin);
 for(let seed=1;seed<15;seed++){const p=core.plan(g,{kind:'harmless',random:rng(seed)});assert.ok(p.sites[0].x>0);assert.deepEqual(p.spread,[]);}
 assert.ok(core.plan(g,{sites:[{x:-500,y:0}]}).vehicle.x>0);
});
test('tunnels, bridges and private roads give no vehicle place',()=>{
 for(const tags of [{tunnel:'yes'},{bridge:'yes'},{access:'private'}])assert.equal(core.plan(geo(way(2,{highway:'tertiary',...tags},road.geometry)),{sites:[{x:-800,y:0}]}).vehicle,null);
});
test('incomplete or unsuitable map data gives no plan',()=>{
 assert.equal(core.plan(core.geometry({remark:'timeout',elements:[field]},origin)),null);
 assert.equal(core.plan(core.geometry({elements:[lake]},origin)),null);
});
test('altitudes: missing reserve heights drop the place, a missing main height drops the plan',()=>{
 const p=core.plan(geo(road),{sites:[{x:-800,y:0}]}),points=core.altitudePoints(p),heights=points.map((_,i)=>1000+i);
 const full=core.withAltitudes(p,heights);
 assert.equal(full.sites[0].altFt,1000);assert.equal(full.vehicle.altFt,1000+points.length-1);
 heights[1]=null;heights[points.length-1]=undefined;
 const less=core.withAltitudes(p,heights);
 assert.equal(less.spread.length,p.spread.length-1);assert.equal(less.vehicle,null);
 assert.equal(core.withAltitudes(p,[null,...heights.slice(1)]),null);
});
