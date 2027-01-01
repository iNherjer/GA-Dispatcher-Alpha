// Geprüfte Plätze der Brandwache v3: Hauptstellen, Ausbreitungsplätze rund um den Brand, Fahrzeugplatz an der nächsten Straße.
// Reine Funktionen ohne Netz. Grundlage ist die Kartenprüfung aus mission-fire-scene-core.js. Noch nicht an das Annehmen angeschlossen.
(function(root,factory){const node=typeof module==='object'&&module.exports;const api=factory(node?require('./mission-fire-scene-core.js'):root.MissionFireSceneCore,node?require('./mission-reporter-scene-core.js'):root.MissionReporterSceneCore);if(node)module.exports=api;else root.MissionFirePlaceCore=api;})(typeof globalThis!=='undefined'?globalThis:this,function(fire,placement){
'use strict';
const SITE_RADIUS_M=40,SITE_GAP_M=150,MAX_SITES=3,MAX_SPREAD=6,SPREAD_MIN_M=200,SPREAD_MAX_M=600;
const VEHICLE_RADIUS_M=4,VEHICLE_SITE_GAP_M=120,ROAD_MAX_M=30;
const ROAD_TYPES=new Set(['primary','secondary','tertiary','unclassified','residential','service']);
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const bearing=(a,b)=>(Math.atan2(b.x-a.x,b.y-a.y)*180/Math.PI+360)%360;
const toWorld=(p,o)=>({lat:o.lat+p.y/111320,lon:o.lon+p.x/(111320*Math.cos(o.lat*Math.PI/180))});

// Kartendaten der vorhandenen Abfrage → geprüfte Geometrie samt befahrbarer Straßen.
function geometry(raw,origin,radiusM=2200){
 const geo=fire.geometry(raw,origin,radiusM);geo.roads=[];
 for(const e of raw?.elements||[])if(e.type==='way'&&ROAD_TYPES.has(e.tags?.highway)&&e.tags.tunnel!=='yes'&&e.tags.bridge!=='yes'&&!['no','private'].includes(e.tags.access)&&e.geometry?.length>=2)
  geo.roads.push({id:'way/'+e.id,name:e.tags.name||e.tags.ref||'',widthM:Math.max(3,Math.min(25,Number(e.tags.width)||7)),points:e.geometry.map(p=>placement.local(p,origin))});
 return geo;
}
// Leerer Text = Platz passt. Gilt auch für vorgeschlagene Stellen.
const siteError=(p,geo)=>fire.surfaceError(p,SITE_RADIUS_M,geo);
// Im Wald stünde die Person oder das Fahrzeug an der harmlosen Stelle unter Bäumen.
const inForest=(p,geo)=>geo.shapes.some(s=>s.type==='forest'&&s.closed&&placement.inside(p,s.points));
function vehicleError(p,geo){
 if(geo?.status!=='mapped'||Math.hypot(p.x,p.y)+VEHICLE_RADIUS_M>geo.radiusM)return 'Keine geprüfte Fläche im Suchgebiet';
 const surface=placement.placementError(p,VEHICLE_RADIUS_M,{...geo,targetSurfaceIds:[]});if(surface)return surface;
 if((geo.exclusions||[]).some(s=>s.closed&&placement.inside(p,s.points)||placement.edgeDistance(p,s.points)<VEHICLE_RADIUS_M))return 'Ausgenommene Fläche';
 return (geo.roads||[]).some(r=>placement.edgeDistance(p,r.points)<=ROAD_MAX_M)?'':'Keine Straße daneben';
}
// Weitere Stellen liegen möglichst nah bei der ersten, damit es eine zusammenhängende Lage bleibt.
function mainSites(geo,{count=1,kind='fire',random=Math.random}={}){
 if(geo?.status!=='mapped'||!(count>=1))return null;
 const wanted=Math.min(MAX_SITES,Math.floor(count)),spots=(geo.candidates||[]).filter(p=>!siteError(p,geo)&&(kind!=='harmless'||!inForest(p,geo)));
 const order=spots.map(p=>[random(),p]).sort((a,b)=>a[0]-b[0]).map(e=>e[1]);
 for(const first of order.slice(0,20)){
  const sites=[first];
  for(const p of order.slice().sort((a,b)=>gap(a,first)-gap(b,first)))if(sites.length<wanted&&sites.every(s=>gap(s,p)>=SITE_GAP_M))sites.push(p);
  if(sites.length===wanted)return sites.map((p,i)=>({id:`site-${i+1}`,x:p.x,y:p.y}));
 }
 return null;
}
// Je 60-Grad-Sektor der nächste geprüfte Platz, so passt bei fast jedem Wind einer in die Zugrichtung.
function spreadPlaces(sites,geo){
 if(geo?.status!=='mapped'||!sites?.length)return [];
 const from=sites[0],places=[];
 for(let sector=0;sector<MAX_SPREAD;sector++){
  let found=null;
  for(let d=SPREAD_MIN_M;d<=SPREAD_MAX_M&&!found;d+=50)for(const turn of [0,15,-15,-30]){
   const deg=(sector*60+turn+360)%360,p={x:from.x+d*Math.sin(deg*Math.PI/180),y:from.y+d*Math.cos(deg*Math.PI/180)};
   if([...sites,...places].every(s=>gap(s,p)>=SITE_GAP_M)&&!siteError(p,geo)){found={...p,bearingDeg:Math.round(deg),distanceM:d};break;}
  }
  if(found)places.push({id:`spread-${places.length+1}`,fromSiteId:from.id,...found});
 }
 return places;
}
// Nächster geprüfter Stellplatz neben einer Straße, mit Abstand zu allen möglichen Brandstellen. Die Nase zeigt entlang der Straße.
function vehiclePlace(sites,geo,avoid=[]){
 if(geo?.status!=='mapped'||!sites?.length)return null;
 const from=sites[0],slots=[];
 for(const road of geo.roads||[])for(let k=1;k<road.points.length;k++){
  const a=road.points[k-1],b=road.points[k],len=gap(a,b);if(!len)continue;
  const side=Math.max(12,road.widthM/2+6);
  for(let d=Math.min(10,len/2);d<=len;d+=25)for(const s of [-1,1])slots.push({x:a.x+(b.x-a.x)*d/len+s*(b.y-a.y)/len*side,y:a.y+(b.y-a.y)*d/len-s*(b.x-a.x)/len*side,hdg:Math.round(bearing(a,b))%360,road});
 }
 slots.sort((a,b)=>gap(a,from)-gap(b,from));
 const p=slots.find(p=>[...sites,...avoid].every(s=>gap(s,p)>=VEHICLE_SITE_GAP_M)&&!vehicleError(p,geo));
 return p?{id:'vehicle-1',x:p.x,y:p.y,hdg:p.hdg,roadId:p.road.id,roadName:p.road.name,distanceM:Math.round(gap(p,from)),bearingToFireDeg:Math.round(bearing(p,from))%360}:null;
}
// Alles zusammen; null nur ohne geprüfte Hauptstelle. `sites` (x/y) übernimmt vorgeschlagene Stellen, wenn alle passen.
function plan(geo,{count=1,kind='fire',sites=null,random=Math.random}={}){
 const usable=sites?.length&&sites.length<=MAX_SITES&&sites.every((p,i)=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&!siteError(p,geo)&&sites.every((q,j)=>i===j||gap(p,q)>=SITE_GAP_M));
 const mains=usable?sites.map((p,i)=>({id:`site-${i+1}`,x:p.x,y:p.y})):mainSites(geo,{count,kind,random});
 if(!mains)return null;
 const spread=kind==='fire'?spreadPlaces(mains,geo):[],vehicle=vehiclePlace(mains,geo,spread),world=p=>({...p,...toWorld(p,geo.origin)});
 return {schema:'fire-places.v1',origin:{lat:geo.origin.lat,lon:geo.origin.lon},sites:mains.map(world),spread:spread.map(world),vehicle:vehicle?world(vehicle):null};
}
// Reihenfolge der Punkte für den Höhendienst; dieselbe Reihenfolge erwartet withAltitudes.
const altitudePoints=p=>[...p.sites,...p.spread,...(p.vehicle?[p.vehicle]:[])].map(({id,lat,lon})=>({id,lat,lon}));
// Ohne Höhe entfällt ein Ausbreitungs- oder Fahrzeugplatz; fehlt sie an einer Hauptstelle, gibt es keinen Plan.
function withAltitudes(p,altitudesFt){
 const height=new Map(altitudePoints(p).map((point,i)=>[point.id,altitudesFt?.[i]])),add=q=>({...q,altFt:height.get(q.id)}),ok=q=>Number.isFinite(q.altFt);
 const sites=p.sites.map(add);if(!sites.every(ok))return null;
 const vehicle=p.vehicle&&add(p.vehicle);
 return {...p,sites,spread:p.spread.map(add).filter(ok),vehicle:vehicle&&ok(vehicle)?vehicle:null};
}
return {geometry,siteError,vehicleError,mainSites,spreadPlaces,vehiclePlace,plan,altitudePoints,withAltitudes,SITE_GAP_M,MAX_SPREAD,SPREAD_MIN_M,SPREAD_MAX_M,VEHICLE_SITE_GAP_M};
});
