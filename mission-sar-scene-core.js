// SAR-only geometry adapter: reuse proven polygons; require incident-specific geography.
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./mission-fire-scene-core.js'):root.MissionFireSceneCore,typeof module==='object'&&module.exports?require('./mission-reporter-scene-core.js'):root.MissionReporterSceneCore);if(typeof module==='object'&&module.exports)module.exports=api;else root.MissionSarSceneCore=api;})(typeof globalThis!=='undefined'?globalThis:this,function(fire,placement){
'use strict';
const INCIDENTS={road_vehicle:{primary:'road_vehicles',kind:'road_incident',allowed:['road_vehicles','missing_person','small_equipment'],label:'ein Fahrzeug abseits der kartierten Straße'},missing_hiker:{primary:'missing_person',kind:'sar_land',allowed:['missing_person','small_equipment','tent'],label:'eine Person im Gelände'},missing_aircraft:{primary:'aircraft_wreck',kind:'debris_field',allowed:['aircraft_wreck','debris','small_equipment'],label:'ein luftfahrzeugähnliches Wrack im Gelände'},overdue_boat:{primary:'watercraft',kind:'sar_water',allowed:['watercraft','liferaft'],label:'ein kleines Boot auf der Wasserfläche'}};
const definition=incident=>INCIDENTS[incident]||null;

// map.json returns node references instead of Overpass's out geom. Do not omit
// incomplete exclusions or fabricate a ring: placement needs all supplied geometry.
function osmAreaRelation(e){return e.type==='relation'&&(e.tags?.landuse||e.tags?.natural||e.tags?.waterway&&e.tags?.type==='multipolygon');}
function missingOsmRelations(raw){
 if(raw?.remark||!Array.isArray(raw?.elements))throw Error('sar_geometry_payload_invalid');
 const ways=new Set(raw.elements.filter(e=>e.type==='way').map(e=>e.id));
 return raw.elements.filter(e=>osmAreaRelation(e)&&(e.members||[]).some(m=>m.type==='way'&&!m.geometry&&!ways.has(m.ref))).map(e=>e.id);
}
function osmGeometry(raw) {
 if(raw?.remark||!Array.isArray(raw?.elements))throw Error('sar_geometry_payload_invalid');
 const valid=p=>Number.isFinite(p?.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p?.lon)&&Math.abs(p.lon)<=180;
 const nodes=new Map(raw.elements.filter(e=>e.type==='node').map(e=>[e.id,{lat:e.lat,lon:e.lon}]));
 const ways=new Map(raw.elements.filter(e=>e.type==='way').map(e=>[e.id,{...e,geometry:e.geometry||(e.nodes||[]).map(id=>nodes.get(id))}]));
 const relevant=t=>t&&(t.natural||t.landuse||t.waterway||t.highway||t.building||t.railway||t.amenity==='parking');
 const checked=g=>{if(!Array.isArray(g)||g.length<2||!g.every(valid))throw Error('sar_geometry_incomplete');return g;};
 // Non-area waterway relations group long river courses; their local ways
 // already provide the exclusions. They must not be interpreted as polygons.
 const elements=raw.elements.filter(e=>!(e.type==='relation'&&e.tags?.waterway&&!osmAreaRelation(e))).map(e=>{
  if(e.type==='way'){const w=ways.get(e.id);if(relevant(e.tags))checked(w.geometry);return w;}
  if(osmAreaRelation(e))return {...e,members:(e.members||[]).map(m=>m.type==='way'?{...m,geometry:checked(m.geometry||ways.get(m.ref)?.geometry)}:m)};
  return e;
 });
 return {...raw,elements};
}

function geometry(raw,center,radiusNm=1.5){const geo=fire.geometry(raw,center,Math.min(2200,radiusNm*1852)),roads=[];for(const e of raw.elements||[]){if(e.type==='way'&&['primary','secondary','tertiary','unclassified','residential','service'].includes(e.tags?.highway)&&e.tags.tunnel!=='yes'&&e.tags.bridge!=='yes'&&e.geometry?.length>=2)roads.push({id:'way/'+e.id,name:e.tags.name||e.tags.ref||'kartierte Straße',points:e.geometry.map(p=>({x:(p.lon-center.lon)*111320*Math.cos(center.lat*Math.PI/180),y:(p.lat-center.lat)*111320})),widthM:Math.max(3,Math.min(25,Number(e.tags.width)||10))});}geo.roads=roads;geo.waterHoles=[];for(const e of raw.elements||[]){if(e.type==='relation'&&(e.tags?.natural==='water'||e.tags?.waterway)){for(const ring of fire.relationRings((e.members||[]).filter(m=>m.type==='way'&&m.role==='inner'))||[])geo.waterHoles.push(ring.map(p=>({x:(p.lon-center.lon)*111320*Math.cos(center.lat*Math.PI/180),y:(p.lat-center.lat)*111320})));}}geo.sarCandidates=[];
 // Roadside slots are sampled along real segments, not around a representative node.
 for(const road of roads)for(let k=1;k<road.points.length;k++){const a=road.points[k-1],b=road.points[k],len=Math.hypot(b.x-a.x,b.y-a.y);for(let d=0;d<=len;d+=50)for(const side of [-1,1]){const t=d/(len||1),p={x:a.x+(b.x-a.x)*t+side*(b.y-a.y)/(len||1)*(road.widthM/2+18),y:a.y+(b.y-a.y)*t-side*(b.x-a.x)/(len||1)*(road.widthM/2+18)};if(!fire.surfaceError(p,8,geo))geo.sarCandidates.push({...p,incident:'road_vehicle',roadId:road.id,reference:road.name});}}
 for(let x=-geo.radiusM;x<=geo.radiusM;x+=100)for(let y=-geo.radiusM;y<=geo.radiusM;y+=100){const p={x,y};if(!candidateError(p,'missing_hiker',geo))geo.sarCandidates.push({...p,incident:'missing_hiker',reference:'kartierte offene Fläche, Waldrand oder Wegnähe'});}for(const p of geo.sarCandidates.filter(c=>c.incident==='road_vehicle'))if(!candidateError(p,'missing_hiker',geo))geo.sarCandidates.push({...p,incident:'missing_hiker',reference:'kartierter Weg-/Straßenrand'});
 for(const p of geo.candidates)if(!candidateError(p,'missing_aircraft',geo))geo.sarCandidates.push({...p,incident:'missing_aircraft',reference:'kartierte offene Landfläche'});
 for(let x=-geo.radiusM;x<=geo.radiusM;x+=150)for(let y=-geo.radiusM;y<=geo.radiusM;y+=150){const p={x,y};if(!candidateError(p,'overdue_boat',geo))geo.sarCandidates.push({...p,incident:'overdue_boat',reference:'kartierte Wasserfläche, abseits von Ufer und Inseln'});}
 geo.sarCandidates=Object.keys(INCIDENTS).flatMap(incident=>{const rows=geo.sarCandidates.filter(p=>p.incident===incident);return rows.filter((p,i)=>i%Math.max(1,Math.ceil(rows.length/60))===0);});return geo;}
function candidateError(p,incident,geo){if(!definition(incident))return 'sar_incident_invalid';if(incident==='overdue_boat'){if(Math.hypot(p.x,p.y)<350||Math.hypot(p.x,p.y)+10>geo.radiusM||placement.placementError(p,10,geo,'water')||(geo.waterHoles||[]).some(poly=>placement.inside(p,poly)||placement.edgeDistance(p,poly)<10))return 'sar_water_invalid';return '';}if(incident==='missing_hiker'&&geo.shapes.some(s=>s.type==='forest'&&s.closed&&placement.inside(p,s.points)&&placement.edgeDistance(p,s.points)>30)&&!geo.shapes.some(s=>s.type==='road'&&placement.edgeDistance(p,s.points)<35))return 'sar_hiker_visibility_invalid';if(incident==='missing_aircraft'&&(fire.surfaceError(p,15,geo)||geo.shapes.some(s=>s.type==='forest'&&s.closed&&placement.inside(p,s.points))))return 'sar_aircraft_surface_invalid';if(fire.surfaceError(p,8,geo))return 'sar_surface_invalid';if(incident==='road_vehicle'&&!geo.roads.some(r=>{const d=placement.edgeDistance(p,r.points);return d>=r.widthM/2+8&&d<=45;}))return 'sar_road_reference_missing';return '';}
function accept(raw,idea,geo,catalog=null){const spec=raw?.targetScene||raw;const def=definition(idea.incident);if(!def||!spec||spec.kind!==def.kind||!Array.isArray(spec.requirements))return null;const required=def.primary;const source=spec.requirements.find(r=>r.feature===required);if(!source||spec.requirements.filter(r=>r.feature===required).length!==1)return null;
 const allowed=def.allowed;
 if(catalog&&spec.requirements.some(r=>{const f=catalog.targetSceneFeatures?.[r.feature];return !f||r.role&&!([...(f.roles||[]),f.primaryRole].includes(r.role));}))return null;
 if(spec.requirements.length>4||spec.requirements.some(r=>!allowed.includes(r.feature)||r.count!==1||!Number.isFinite(r.forwardM)||!Number.isFinite(r.rightM)||candidateError({x:r.rightM,y:r.forwardM},idea.incident,geo)))return null;
 if(spec.requirements.some(r=>Math.hypot(r.forwardM-source.forwardM,r.rightM-source.rightM)>35))return null;
 const requirements=[source,...spec.requirements.filter(r=>r!==source)];
 if(requirements.some((a,i)=>requirements.some((b,j)=>j<i&&Math.hypot(a.forwardM-b.forwardM,a.rightM-b.rightM)<8)))return null;
 return {scene:{...spec,requirements,heading:0,density:'sparse',features:[...new Set(spec.requirements.map(r=>r.feature))]},source:{id:'sar-contact-1',lat:geo.origin.lat+source.forwardM/111320,lon:geo.origin.lon+source.rightM/(111320*Math.cos(geo.origin.lat*Math.PI/180)),label:def.label},reference:idea.incident==='road_vehicle'?geo.roads.find(r=>placement.edgeDistance({x:source.rightM,y:source.forwardM},r.points)<=45)?.name:null};}
// Bestätigte Grundausstattung des Sims, falls die eigentlichen Suchziel-Modelle auf dem Rechner fehlen.
const BASE_SIM_FALLBACK_TITLES={missing_person:['Tarmac_Male_Summer_Caucasian','Tarmac_Female_Summer_Caucasian','Tarmac_Male_Winter_Caucasian'],watercraft:['LifeRaft'],tent:['Pallet01_03','Cardboard']};
// Kleine erkennbare Gruppe um das Hauptziel: Der Code ergänzt, was der Szenenplaner weggelassen hat.
const GROUP={road_vehicle:['missing_person','small_equipment'],missing_hiker:['tent','small_equipment'],missing_aircraft:['debris','debris'],overdue_boat:['liferaft']};
const GROUP_RINGS_M=[12,18,26],SPARE_MIN_DISTANCE_M=300,SPARE_MIN_CENTER_M=350,MAX_SPARES=2;
function completeGroup(scene,incident,geo){
 const requirements=[...scene.requirements],source=requirements[0],present=requirements.map(r=>r.feature);
 for(const feature of GROUP[incident]||[]){
  const known=present.indexOf(feature);if(known>=0){present.splice(known,1);continue;}
  if(requirements.length>=4)break;
  const spot=GROUP_RINGS_M.flatMap(r=>Array.from({length:8},(_,k)=>({forwardM:Math.round(source.forwardM+r*Math.cos((k*3%8)*Math.PI/4)),rightM:Math.round(source.rightM+r*Math.sin((k*3%8)*Math.PI/4))})))
   .find(p=>!candidateError({x:p.rightM,y:p.forwardM},incident,geo)&&requirements.every(r=>Math.hypot(r.forwardM-p.forwardM,r.rightM-p.rightM)>=10));
  if(spot)requirements.push({feature,count:1,...spot,hdgOffsetDeg:requirements.length*70%360});
 }
 return {...scene,requirements,features:[...new Set(requirements.map(r=>r.feature))]};
}
// Ersatzplätze: geprüfte Kandidaten derselben Einsatzlage, an denen auch die ganze Gruppe Platz hat; die nächstgelegenen zuerst.
function sparePlaces(scene,incident,geo,candidates){
 const source=scene.requirements[0],offsets=scene.requirements.map(r=>({x:r.rightM-source.rightM,y:r.forwardM-source.forwardM})),picked=[{x:source.rightM,y:source.forwardM}];
 const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 for(const c of candidates.filter(c=>c.incident===incident).sort((a,b)=>gap(a,picked[0])-gap(b,picked[0]))){
  if(picked.length>MAX_SPARES)break;
  if(Math.hypot(c.x,c.y)<SPARE_MIN_CENTER_M||picked.some(p=>gap(p,c)<SPARE_MIN_DISTANCE_M))continue;
  if(offsets.every(o=>!candidateError({x:c.x+o.x,y:c.y+o.y},incident,geo)))picked.push(c);
 }
 return picked.slice(1).map(p=>({lat:geo.origin.lat+p.y/111320,lon:geo.origin.lon+p.x/(111320*Math.cos(geo.origin.lat*Math.PI/180))}));
}
function composerInstructions(packet){return '\nVERBINDLICHER SAR-SUCHSZENENVERTRAG (ersetzt allgemeine APT-/Reporter-Ausgaberegeln): '+JSON.stringify(packet.outputContract)+'\nNimm den Suchanlass und die Straßenbezüge aus sarSearchScene.story. Für das Primärobjekt wähle eine der exakt vorgeprüften sarSearchScene.candidates-Koordinaten. Die candidates.reference benennt den belegten Straßenbezug. Erfinde keinen neuen Standort. Plane zuerst NUR das eine Primärobjekt; höchstens ein zusätzliches Objekt auf derselben passenden Oberfläche (Boot/Rettungsfloß auf Wasser, Landobjekte auf Land), wenn der Alarm es trägt, count immer genau 1 und mindestens 8m, höchstens 35m Abstand. Keine Gruppen oder verlorene Ladung ohne Einsatzbeleg. Output ausschließlich {targetScene:{kind,heading:0,density:"sparse",features:[],requirements:[{feature,count:1,forwardM,rightM,hdgOffsetDeg,notes}]}}. Keine aptArrivalPlan, keine Rettungsfahrzeuge, keine erfundenen Rollen. Die Szene ist privat: Standort oder Befund nicht ins öffentliche Briefing übernehmen.';}
return {missingOsmRelations,osmGeometry,geometry,candidateError,accept,completeGroup,sparePlaces,BASE_SIM_FALLBACK_TITLES,GROUP,composerInstructions,definition};
});
