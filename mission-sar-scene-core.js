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
// Der Code legt den Fundort fest, die Szenen-KI schlägt ihn nur vor: Ein geprüfter Vorschlag bleibt, ein daneben liegender
// rückt auf den nächsten geprüften Platz, ohne brauchbaren Vorschlag wählt der Code einen. Unpassendes Beiwerk fällt weg
// (completeGroup füllt auf). null gibt es nur ohne geprüften Platz.
function place(raw,idea,geo,candidates,{catalog=null,random=Math.random}={}){
 const def=definition(idea.incident),spots=candidates.filter(c=>c.incident===idea.incident&&!candidateError(c,idea.incident,geo));if(!def||!spots.length)return null;
 const proposed=raw?.targetScene||raw,spec=proposed?.kind===def.kind?proposed:{},wanted=(Array.isArray(spec.requirements)?spec.requirements:[]).filter(r=>r&&Number.isFinite(r.forwardM)&&Number.isFinite(r.rightM));
 const at=r=>({x:r.rightM,y:r.forwardM}),gap=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
 const clean=r=>{const {role,...rest}=r,f=catalog?.targetSceneFeatures?.[r.feature];return {...rest,...(role&&(!catalog||[...(f?.roles||[]),f?.primaryRole].includes(role))?{role}:{}),count:1};};
 const main=wanted.find(r=>r.feature===def.primary);let source,placedBy;
 if(main&&!candidateError(at(main),idea.incident,geo)){source=clean(main);placedBy='planner';}
 else if(main){const c=spots.reduce((best,c)=>gap(c,at(main))<gap(best,at(main))?c:best);source={...clean(main),forwardM:c.y,rightM:c.x};placedBy='snapped';}
 else{
  // Zufällige Reihenfolge; bevorzugt ein Platz, an dem auch die ganze Gruppe steht.
  const order=spots.map(c=>[random(),c]).sort((a,b)=>a[0]-b[0]).map(e=>({feature:def.primary,count:1,forwardM:e[1].y,rightM:e[1].x,hdgOffsetDeg:Math.floor(random()*360)}));
  source=order.find(r=>completeGroup({requirements:[r]},idea.incident,geo).requirements.length>(GROUP[idea.incident]||[]).length)||order[0];placedBy='code';
 }
 const requirements=[source];
 for(const r of wanted)if(r!==main&&requirements.length<4&&r.feature!==def.primary&&def.allowed.includes(r.feature)&&(!catalog||catalog.targetSceneFeatures?.[r.feature])
  &&gap(at(r),at(source))<=35&&requirements.every(o=>gap(at(o),at(r))>=8)&&!candidateError(at(r),idea.incident,geo))requirements.push(clean(r));
 return {placedBy,dropped:wanted.length-requirements.length+(main?0:1),scene:{...spec,kind:def.kind,requirements,heading:0,density:'sparse',features:[...new Set(requirements.map(r=>r.feature))]},source:{id:'sar-contact-1',lat:geo.origin.lat+source.forwardM/111320,lon:geo.origin.lon+source.rightM/(111320*Math.cos(geo.origin.lat*Math.PI/180)),label:def.label},reference:idea.incident==='road_vehicle'?geo.roads.find(r=>placement.edgeDistance(at(source),r.points)<=45)?.name:null};
}
// Bestätigte Grundausstattung des Sims, falls die eigentlichen Suchziel-Modelle auf dem Rechner fehlen.
const BASE_SIM_FALLBACK_TITLES={missing_person:['Tarmac_Male_Summer_Caucasian','Tarmac_Female_Summer_Caucasian','Tarmac_Male_Winter_Caucasian'],watercraft:['LifeRaft'],tent:['VFR Multitool Mission Camping Equipment Cargo','Pallet01_03','Cardboard']};
// Eigene Objekte und Figuren stehen vor den bisherigen Modellen. Fehlt das Paket auf dem Rechner, nimmt der Tracker das nächste Modell.
const OWN_EQUIPMENT={missing_person:['VFR Multitool Homebase Backpack','VFR Multitool Homebase Daypack'],road_vehicles:['VFR Multitool Homebase Hardcase Yellow Small','VFR Multitool Homebase Duffel Bag','VFR Multitool Homebase Travel Suitcase'],aircraft_wreck:['VFR Multitool Homebase Hardcase Red Pro','VFR Multitool Homebase Hardcase Yellow Small']};
const hash=text=>{let h=2166136261;for(const c of String(text))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
/** figures = MissionGroundVisualCore (Auswahl wie bei Patiententransporten) oder null, wenn eigene Figuren aus sind. */
function ownTitles(feature,{primary='',gender='',season='',seed='',figures=null}={}){
 if(feature==='small_equipment'){const own=OWN_EQUIPMENT[primary]||[],first=own.length?hash(seed+'|equipment')%own.length:0;return [...own.slice(first),...own.slice(0,first)];}
 if(feature!=='missing_person'||!figures?.resolveFigures)return [];
 const sought=['male','female'].includes(gender)?gender:hash(seed+'|gender')%2?'male':'female';
 const [pick]=figures.resolveFigures({figureSeed:seed+'|sought',passengers:[{id:'sought',gender:sought,look:primary==='missing_person'?'outdoor':'casual',lookSource:'composer',patient:true}]},{season});
 return [...new Set([pick?.title,...(pick?.candidates||[])].filter(Boolean))].slice(0,3);
}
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
return {missingOsmRelations,osmGeometry,geometry,candidateError,place,completeGroup,sparePlaces,ownTitles,OWN_EQUIPMENT,BASE_SIM_FALLBACK_TITLES,GROUP,composerInstructions,definition};
});
