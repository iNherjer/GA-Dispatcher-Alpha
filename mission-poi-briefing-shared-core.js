// Reusable POI situation and weather logic. No mission profile or runtime decisions.
(function(root,factory){
 const node=typeof module==='object'&&module.exports;
 const api=factory(node?require('./mission-private-context-core.js'):root.MissionPrivateContextCore,node?require('./mission-private-episode-v6.js'):root.MissionPrivateEpisodeV6);
 if(node)module.exports=api;else root.MissionPoiBriefingSharedCore=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(geo,api){
'use strict';
const L=(de,en)=>((typeof globalThis!=='undefined'&&globalThis.MissionOutputLanguage)?globalThis.MissionOutputLanguage.text(de,en):de);
// English output (phase 4): language-specific wording of code-built POI text. German code paths
// below stay unchanged; German direction nouns remain the data keys.
const english=()=>!!(typeof globalThis!=='undefined'&&globalThis.MissionOutputLanguage&&globalThis.MissionOutputLanguage.language&&globalThis.MissionOutputLanguage.language()==='en');
const DIR_EN={Norden:'north',Nordosten:'northeast',Osten:'east',Südosten:'southeast',Süden:'south',Südwesten:'southwest',Westen:'west',Nordwesten:'northwest'};
const ENV_EN={Wald:'forest',Wohnbebauung:'housing',Industriegebiet:'an industrial area',Gewerbegebiet:'a commercial area',Wiesenfläche:'a meadow',Ackerfläche:'farmland',Wasserfläche:'a water surface',Industriefläche:'industrial land',Wiese:'meadow',Landbedeckung:'land cover'};
const KIND_EN={'kartierte Windkraftanlage':'mapped wind turbine','kartierter Schornstein':'mapped chimney','kartierter Leitungspunkt':'mapped power line point','kartierter Strommast':'mapped power pylon','kartierter Mast':'mapped mast','kartierter Wasserturm':'mapped water tower','kartierter Fernmeldeturm':'mapped telecom tower','kartierter Turm':'mapped tower','Eisenbahnbrücke':'railway bridge','Straßenbrücke':'road bridge','Fluss':'river','Berg':'mountain','Stadt':'town','Ort':'village','Bauwerksreferenzpunkt':'structure reference point'};
function relation(from, to) {
  const distanceKm = geo.distanceKm(from, to);
  if (!Number.isFinite(distanceKm)) throw Error('Invalid coordinates');
  const r = Math.PI / 180, dl = (to.lon - from.lon) * r;
  const bearingDeg = (Math.atan2(Math.sin(dl) * Math.cos(to.lat * r),
    Math.cos(from.lat * r) * Math.sin(to.lat * r) - Math.sin(from.lat * r) * Math.cos(to.lat * r) * Math.cos(dl)) / r + 360) % 360;
  return { distanceM: Math.round(distanceKm * 1000), bearingDeg: Math.round(bearingDeg) % 360,
    direction: ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'][Math.round(bearingDeg / 45) % 8] };
}

function tileKeys(point, radiusM) {
  // This bounded pilot covers central Europe only; do not silently reuse globally.
  if (!(point.lat >= 40 && point.lat <= 55 && point.lon >= 0 && point.lon <= 20 && radiusM > 0 && radiusM <= 10000)) throw Error('Outside pilot area/radius');
  const step = 25 / 60, dy = radiusM / 110000, dx = dy / Math.cos(point.lat * Math.PI / 180), keys = [];
  for (let i = Math.floor((point.lat - dy + 90) / step); i <= Math.floor((point.lat + dy + 90) / step); i++)
    for (let j = Math.floor((point.lon - dx + 180) / step); j <= Math.floor((point.lon + dx + 180) / step); j++) keys.push(`${i}/${j}`);
  return keys;
}

function uniquePoints(rows) {
  const seen = new Set();
  return rows.filter(x => {
    const key = x.osm_id ? `${x.osm_kind}:${x.osm_id}` : `${x.name || ''}:${x.type || x.man_made || x.natural || x.landuse || ''}:${x.lat}:${x.lon}`;
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
}

function approximateDistance(m) {
  if(english())return m<1000?`${Math.round(m/50)*50} m`:`${Math.round(m/100)/10} km`;
  return m<1000?`${Math.round(m/50)*50} m`:`${String(Math.round(m/100)/10).replace('.',',')} km`;
}
function referenceName(f) {
  const label=landmarkLabel(f),t=f.tags||f;
  if(english())return t.infra_type==='bridge'||t.man_made==='bridge'||t.type==='river'||t.waterway==='river'?'the '+label:label;
  return t.infra_type==='bridge'||t.man_made==='bridge'?'der '+label:t.type==='river'||t.waterway==='river'?'dem '+label:label;
}
function landmarkPriority(x) {
  if(['city','town','village'].includes(x.place||x.tags?.place))return 4;
  const t=x.tags||x;
  if(t.type==='river'||t.waterway==='river'||t.natural==='water')return 3;
  if(t.infra_type==='bridge'&&['trunk','primary'].includes(t.highway))return 3;
  if(['castle','fort'].includes(t.historic)||t.natural==='peak')return 3;
  return 1;
}
function landmarkLabel(f) {
  const t=f.tags||f, name=f.name||'';
  if(english()&&(t.infra_type==='bridge'||t.man_made==='bridge'))return (t.railway?'railway bridge':['path','footway','cycleway','steps','bridleway'].includes(t.highway)?'foot or cycle bridge':t.highway?'road bridge':'bridge')+' '+name.replace(/;/g,' / ');
  if(english()&&(t.type==='river'||t.waterway==='river'))return 'river '+name;
  if(t.infra_type==='bridge'||t.man_made==='bridge')return (t.railway?'Eisenbahnbrücke':['path','footway','cycleway','steps','bridleway'].includes(t.highway)?'Fuß- oder Radwegbrücke':t.highway?'Straßenbrücke':'Brücke')+' '+name.replace(/;/g,' / ');
  if(t.type==='river'||t.waterway==='river')return 'Fluss '+name;
  if(['city','town'].includes(t.place))return name;
  if(t.place==='village')return name;
  return name;
}
// Land cover comes exclusively from explicit OSM tags and complete geometry.
function environmentQuery(target) {
 const p=point(target),around=`(around:1852,${p.lat},${p.lon})`;
 return `[out:json][timeout:8];(way${around}["landuse"~"^(forest|residential|industrial|commercial|meadow|farmland)$"];way${around}["natural"~"^(wood|water)$"];relation${around}["type"="multipolygon"]["landuse"~"^(forest|residential|industrial|commercial|meadow|farmland)$"];relation${around}["type"="multipolygon"]["natural"~"^(wood|water)$"];)->.cover;(.cover;rel(bw.cover)["type"="multipolygon"];);out body geom;`;
}
function environmentFacts(target,payload) {
 point(target);
 if(payload?.remark||!Array.isArray(payload?.elements))return [];
 const nodes=new Map(payload.elements.filter(e=>e.type==='node').map(e=>[e.id,{lat:e.lat,lon:e.lon}]));
 const ways=new Map(payload.elements.filter(e=>e.type==='way').map(e=>[e.id,{...e,geometry:e.geometry||(e.nodes||[]).map(id=>nodes.get(id))}]));
 const rows=payload.elements.map(e=>e.type==='way'?ways.get(e.id):e.type==='relation'?{...e,members:(e.members||[]).map(m=>({...m,geometry:m.geometry||ways.get(m.ref)?.geometry}))}:e),memberWays=new Set(rows.filter(e=>e.type==='relation').flatMap(e=>(e.members||[]).filter(m=>m.type==='way').map(m=>m.ref)));
 const validRing=g=>Array.isArray(g)&&g.length>=4&&g.every(p=>Number.isFinite(p?.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p?.lon)&&Math.abs(p.lon)<=180)&&g[0].lat===g.at(-1).lat&&g[0].lon===g.at(-1).lon;
 const inside=g=>{let yes=false;for(let i=0,j=g.length-1;i<g.length;j=i++){
  const a=g[i],b=g[j];if((a.lat>target.lat)!==(b.lat>target.lat)&&target.lon<(b.lon-a.lon)*(target.lat-a.lat)/(b.lat-a.lat)+a.lon)yes=!yes;
 }return yes;};
 const nearest=g=>{let best=null;const sx=111320*Math.cos(target.lat*Math.PI/180),sy=111320;
  for(let i=1;i<g.length;i++) {const a=g[i-1],b=g[i],ax=(a.lon-target.lon)*sx,ay=(a.lat-target.lat)*sy,dx=(b.lon-a.lon)*sx,dy=(b.lat-a.lat)*sy;
   const f=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1))),distance=Math.hypot(ax+f*dx,ay+f*dy);
   if(!best||distance<best.distance)best={distance,lat:a.lat+f*(b.lat-a.lat),lon:a.lon+f*(b.lon-a.lon)};
  }return best;};
 const labels={forest:'Wald',wood:'Wald',residential:'Wohnbebauung',industrial:'Industriegebiet',commercial:'Gewerbegebiet',meadow:'Wiesenfläche',farmland:'Ackerfläche',water:'Wasserfläche'};
 const facts=[];
 for(const e of rows) {
  const t=e.tags||{},kind=labels[t.landuse] ? t.landuse : labels[t.natural] ? t.natural : null;
  if(!kind||!Number.isInteger(e.id))continue;
  let outer=[],inner=[];
  if(e.type==='way'&&!memberWays.has(e.id)&&validRing(e.geometry))outer=[e.geometry];
  else if(e.type==='relation'&&t.type==='multipolygon') {
   const members=e.members||[];
   // Fragmented rings need a dedicated geometry assembler; never fill their gaps.
   if(!members.length||members.some(m=>m.type!=='way'||!['outer','inner'].includes(m.role)||!validRing(m.geometry)))continue;
   outer=members.filter(m=>m.role==='outer').map(m=>m.geometry);inner=members.filter(m=>m.role==='inner').map(m=>m.geometry);
  }
  if(!outer.length)continue;
  const contains=outer.some(inside)&&!inner.some(inside),near=[...outer,...inner].map(nearest).sort((a,b)=>a.distance-b.distance)[0];
  if(!near||(!contains&&near.distance>1852))continue;
  const label=labels[kind],r=relation(target,near);
  const directions={Norden:'Nördlich',Nordosten:'Nordöstlich',Osten:'Östlich',Südosten:'Südöstlich',Süden:'Südlich',Südwesten:'Südwestlich',Westen:'Westlich',Nordwesten:'Nordwestlich'};
  const fact=contains&&near.distance>5?`An der Oberfläche am Zielpunkt ist ${label} kartiert.`:near.distance<75?`Direkt in Zielnähe ist ${label} kartiert.`:`${directions[r.direction]} vom Ziel ist ${label} kartiert, etwa ${approximateDistance(near.distance)} entfernt.`;
  facts.push({id:`environment-${e.type}-${e.id}`,fact,source:`https://www.openstreetmap.org/${e.type}/${e.id}`,scope:'target-environment',kind:label,containsTarget:contains,surfaceAtTarget:contains&&near.distance>5,direction:r.direction,distanceM:Math.round(contains?0:near.distance),evidence:'osm-tags-and-polygon'});
 }
 const seen=new Set();return facts.sort((a,b)=>a.distanceM-b.distanceM).filter(f=>{if(seen.has(f.kind))return false;seen.add(f.kind);return true;}).slice(0,4);
}

function environmentProseEnglish(facts=[]) {
 const nearby=new Map(),surface=[],legacy=[];
 const list=items=>items.length<2?items[0]||'':items.slice(0,-1).join(', ')+' and '+items.at(-1);
 for(const f of facts.slice(0,4)) {
  const noun=ENV_EN[f.kind];
  if(f.evidence!=='osm-tags-and-polygon'||!noun||!DIR_EN[f.direction]||!Number.isFinite(f.distanceM)) {if(f.fact)legacy.push(f.fact);continue;}
  if(f.surfaceAtTarget)surface.push(`At the marked target point the surface is ${noun}.`);
  else {
   const key=f.distanceM<75?'right next to the target':DIR_EN[f.direction];
   if(!nearby.has(key))nearby.set(key,[]);
   nearby.get(key).push(f.distanceM<75?noun:`${noun} about ${approximateDistance(f.distanceM)} away`);
  }
 }
 const adjacent=[...nearby].map(([direction,items])=>direction==='right next to the target'?`right next to the target ${items.length>1?'are':'is'} ${list(items)}`:`to the ${direction} of the target ${items.length>1?'are':'is'} ${list(items)}`).join('; ');
 return [adjacent?adjacent[0].toUpperCase()+adjacent.slice(1)+'.':'',...surface,...legacy].filter(Boolean).join(' ');
}

function environmentProse(facts=[]) {
 if(english())return environmentProseEnglish(facts);
 const directions={Norden:'nördlich',Nordosten:'nordöstlich',Osten:'östlich',Südosten:'südöstlich',Süden:'südlich',Südwesten:'südwestlich',Westen:'westlich',Nordwesten:'nordwestlich'};
 const nouns={Wald:'Wald',Wohnbebauung:'Wohnbebauung',Industriegebiet:'ein Industriegebiet',Gewerbegebiet:'ein Gewerbegebiet',Wiesenfläche:'eine Wiesenfläche',Ackerfläche:'eine Ackerfläche',Wasserfläche:'eine Wasserfläche'};
 const nearby=new Map(),surface=[],legacy=[];
 const list=items=>items.length<2?items[0]||'':items.slice(0,-1).join(', ')+' und '+items.at(-1);
 for(const f of facts.slice(0,4)) {
  const noun=nouns[f.kind];
  if(f.evidence!=='osm-tags-and-polygon'||!noun||!directions[f.direction]||!Number.isFinite(f.distanceM)) {if(f.fact)legacy.push(f.fact);continue;}
  if(f.surfaceAtTarget)surface.push(`Am markierten Zielpunkt liegt an der Oberfläche ${noun}.`);
  else {
   const key=f.distanceM<75?'direkt in Zielnähe':directions[f.direction];
   if(!nearby.has(key))nearby.set(key,[]);
   nearby.get(key).push(f.distanceM<75?noun:`${noun} in etwa ${approximateDistance(f.distanceM)} Entfernung`);
  }
 }
 const adjacent=[...nearby].map(([direction,items],i)=>`${direction}${i===0&&direction!=='direkt in Zielnähe'?' des Ziels':''} ${items.length>1?'liegen':'liegt'} ${list(items)}`).join('; ');
 return [adjacent?adjacent[0].toUpperCase()+adjacent.slice(1)+'.':'',...surface,...legacy].filter(Boolean).join(' ');
}

function selectFacts(target, rows, radiusM = 5556) {
  const nearby = uniquePoints(rows).filter(x => Number.isFinite(x.lat) && Number.isFinite(x.lon))
    .map(x => ({ ...x, relativeToTarget: relation(target, x), targetRelativeToFeature: relation(x, target) }))
    .filter(x => x.relativeToTarget.distanceM <= radiusM)
    .sort((a,b) => a.relativeToTarget.distanceM - b.relativeToTarget.distanceM);
  // Source tags only, no name/regex inference, no application classification changes.
  const obstacles = nearby.filter(x => ['wind','mast','power_tower'].includes(x.type)
    || ['tower','mast','chimney','communications_tower','water_tower'].includes(x.man_made)
    || ['tower','pole','line','minor_line'].includes(x.power) || x.type === 'powerline' || x.generator_source === 'wind');
  const landmarks = nearby.filter(x => x.relativeToTarget.distanceM > 50 && x.name && x.name !== target.name && (
    ['castle','fort'].includes(x.historic) || ['peak','ridge','water'].includes(x.natural)
    || ['city','town','village'].includes(x.place) || ['bridge','dam','water_tower','lighthouse'].includes(x.man_made)
    || ['dam','river'].includes(x.waterway) || x.type==='river' || x.infra_type === 'bridge'));
  const cover = nearby.filter(x => ['forest','residential','industrial','meadow','farmland'].includes(x.landuse) || x.natural === 'wood');
  const spread = (xs, count) => {
    const picked = [];
    for (const x of xs) {
      if (picked.some(y => x.name && x.name === y.name)) continue;
      if (picked.some(y => geo.distanceKm(x,y) < 0.15)) continue;
      picked.push(x); if (picked.length >= count) break;
    }
    return picked;
  };
  const selected = [...spread(landmarks.slice().sort((a,b)=>landmarkPriority(b)/(1+b.relativeToTarget.distanceM/1000)-landmarkPriority(a)/(1+a.relativeToTarget.distanceM/1000)||a.relativeToTarget.distanceM-b.relativeToTarget.distanceM), 8).map(x => ({ ...x, role:'orientation' })),
    ...spread(obstacles, 8).map(x => ({ ...x, role:'hazard' })),
    ...spread(cover, 4).map(x => ({ ...x, role:'cover-nearby-only' }))];
  return { counts: { nearby: nearby.length, obstacleRecords: obstacles.length, landmarkRecords: landmarks.length, coverRecords: cover.length },
    facts: selected.map((x,i) => ({ id:`f${i+1}`, name:x.name || '', role:x.role,
      lat:x.lat, lon:x.lon, relativeToTarget:x.relativeToTarget, targetRelativeToFeature:x.targetRelativeToFeature,
      tags:Object.fromEntries(['type','man_made','power','natural','landuse','historic','place','waterway','infra_type','highway','railway','ref','bridge','tunnel'].filter(k=>x[k]).map(k=>[k,x[k]])),
      source:x.source, generatedAt:x.generatedAt, geometry:'representative-point',
      heightFt:null, heightStatus:'not-verified', storedHeightFt:x.hFt ?? null })),
    limitations:['Repräsentative Punkte belegen keine Flächengrenzen oder Linienverläufe.',
      'Gespeicherte Hindernishöhen ohne Herkunftsnachweis werden nicht als bestätigte Höhen verwendet.',
      'Trefferliste ist eine begrenzte Auswahl; fehlende Treffer beweisen keine Hindernisfreiheit.',
      'Keine Prüfung der Sichtbarkeit in der MSFS-Szenerie; keine Freigabe eines Flugwegs.'] };
}

function bindings(context) {
  const result = { 'target.name':context.target.name, 'area.radius':`${context.radiusM} m` };
  if(english()) {
    for (const f of context.facts) {
      result[`${f.id}.name`] = (f.role==='orientation'?landmarkLabel(f):f.name) || Object.values(f.tags)[0] || 'object';
      result[`${f.id}.location`] = `about ${approximateDistance(f.relativeToTarget.distanceM)} ${DIR_EN[f.relativeToTarget.direction]} of the target`;
      result[`${f.id}.targetLocation`] = `about ${approximateDistance(f.targetRelativeToFeature.distanceM)} ${DIR_EN[f.targetRelativeToFeature.direction]} of ${referenceName(f)}`;
    }
    return result;
  }
  const directions = {Norden:'nördlich',Nordosten:'nordöstlich',Osten:'östlich',Südosten:'südöstlich',Süden:'südlich',Südwesten:'südwestlich',Westen:'westlich',Nordwesten:'nordwestlich'};
  for (const f of context.facts) {
    result[`${f.id}.name`] = (f.role==='orientation'?landmarkLabel(f):f.name) || Object.values(f.tags)[0] || 'Objekt';
    result[`${f.id}.location`] = `etwa ${approximateDistance(f.relativeToTarget.distanceM)} ${directions[f.relativeToTarget.direction]} des Ziels`;
    result[`${f.id}.targetLocation`] = `etwa ${approximateDistance(f.targetRelativeToFeature.distanceM)} ${directions[f.targetRelativeToFeature.direction]} von ${referenceName(f)}`;
  }
  return result;
}

// Compact writer projection; source records remain in the persisted report context.
function writerContext(context) {
  const landmarks = context.facts.filter(f=>f.role==='orientation'
    && f.relativeToTarget.distanceM>=100).slice(0,8);
  const hazards = context.facts.filter(f=>f.role==='hazard').slice(0,3);
  const facts = [...landmarks,...hazards];
  const map = bindings({...context,facts});
  const kind = f => f.tags.type==='wind'||f.tags.infra_type==='wind' ? 'kartierte Windkraftanlage'
    : f.tags.man_made==='chimney' ? 'kartierter Schornstein'
    : f.tags.type==='powerline'||['line','minor_line'].includes(f.tags.power) ? 'kartierter Leitungspunkt'
    : f.tags.power==='tower'||f.tags.power==='pole'||f.tags.type==='power_tower' ? 'kartierter Strommast'
    : f.tags.man_made==='mast'||f.tags.type==='mast' ? 'kartierter Mast'
    : f.tags.man_made==='water_tower' ? 'kartierter Wasserturm'
    : f.tags.man_made==='communications_tower' ? 'kartierter Fernmeldeturm'
    : f.tags.man_made==='tower' ? 'kartierter Turm'
    : f.tags.infra_type==='bridge' ? (f.tags.railway?'Eisenbahnbrücke':'Straßenbrücke')
    : f.tags.type==='river'||f.tags.waterway==='river' ? 'Fluss'
    : f.tags.natural==='peak' ? 'Berg'
    : f.tags.place ? (['city','town'].includes(f.tags.place)?'Stadt':'Ort')
    : 'Bauwerksreferenzpunkt';
  const terrain=context.terrain?.status==='sampled'?context.terrain:null;
  const terrainBindings=terrain&&english()?{
    'terrain.range':`${terrain.minSampleM} to ${terrain.maxSampleM} m`,
    'terrain.sampleCount':`${terrain.sampleCount}`,
    'terrain.highestPoint':`${terrain.highestSample.offsetM} m to the ${DIR_EN[terrain.highestSample.direction]||terrain.highestSample.direction} of the target point`,
  }:terrain?{
    'terrain.range':`${terrain.minSampleM} bis ${terrain.maxSampleM} m`,
    'terrain.sampleCount':`${terrain.sampleCount}`,
    'terrain.highestPoint':`${terrain.highestSample.offsetM} m im ${terrain.highestSample.direction} des Zielpunkts`,
  }:{};
  return {id:context.id,target:context.target.name,task:context.task,
    facts:facts.map(f=>({id:f.id,role:f.role,name:(f.role==='orientation'?landmarkLabel(f):f.name)||(english()?KIND_EN[kind(f)]||kind(f):kind(f)),kind:kind(f),
      evidence:'Repräsentativer Kartenpunkt; Sichtbarkeit, Ausdehnung und Höhenlage nicht geprüft.',
      positionReference:f.role==='orientation'?`[[${f.id}.targetLocation]]`:`[[${f.id}.location]]`,
      relationSubject:f.role==='orientation'?context.target.name:(f.name||kind(f))})),
    bindings:{...Object.fromEntries(facts.flatMap(f=>{
      const k=f.role==='orientation'?`${f.id}.targetLocation`:`${f.id}.location`;
      return [[k,map[k]],[`${f.id}.name`,map[`${f.id}.name`]]];
    })),...terrainBindings},
    regionalFacts:context.supplements.map(s=>({id:s.id,fact:s.fact,scope:s.scope})),
    terrain:terrain?{source:terrain.source,status:'sampled',subject:'Die abgefragten Höhenstichproben, nicht das gesamte Gelände',rangeReference:'[[terrain.range]]',sampleCountReference:'[[terrain.sampleCount]]',highestSamplePosition:'[[terrain.highestPoint]]',limitations:terrain.limitations}:null,
    missing:{terrainHeights:!terrain,slope:true,landcoverPolygons:true,obstacleHeights:true,weather:true},
    limitations:context.limitations};
}

// Finished positions for the target page, seen from the target. The story projection states the opposite
// (target seen from the landmark); models turned it around wrongly when they had to invert it themselves.
function pagePositions(context) {
  const map=bindings(context);
  return writerContext(context).facts.map(f=>({name:f.name,kind:f.kind,role:f.role,position:map[`${f.id}.location`]}));
}

// Factual wording is assembled from source records, never from model prose.
// The model may choose orientation references; source limitations remain in the report metadata.
function renderStructuredReport(selection, context) {
  const projection=writerContext(context), ids=selection?.orientationIds;
  const candidates=projection.facts.filter(f=>f.role==='orientation');
  if (!selection || Object.keys(selection).some(k=>!['orientationIds','orientationText'].includes(k)) || !Array.isArray(ids)
    || ids.length>(Math.min(2,candidates.length)) || (candidates.length && !ids.length)
    || new Set(ids).size!==ids.length || ids.some(id=>!candidates.some(f=>f.id===id))) throw Error('Invalid orientation selection');
  if(english())return renderStructuredReportEnglish(ids,context,projection);
  const adjectives={Norden:'nördlich',Nordosten:'nordöstlich',Osten:'östlich',Südosten:'südöstlich',Süden:'südlich',Südwesten:'südwestlich',Westen:'westlich',Nordwesten:'nordwestlich'};
  const references=ids.map((id,index)=>{
    const f=context.facts.find(f=>f.id===id), r=f.targetRelativeToFeature;
    const position=`etwa ${approximateDistance(r.distanceM)} ${adjectives[r.direction]} davon`;
    const tags=f.tags||{},label=(tags.infra_type==='bridge'||tags.man_made==='bridge'?'die ':tags.type==='river'||tags.waterway==='river'?'der ':'')+landmarkLabel(f);
    return index===0?`Zur Orientierung hilft dir ${label}: Das Ziel liegt ${position}.`:`Ein weiterer Bezugspunkt ist ${label}; das Ziel liegt ${position}.`;
  });
  const orientation=references.join(' ')||'Für dieses Ziel fehlen noch geeignete Orientierungspunkte.';
  const t=context.terrain?.status==='sampled'?context.terrain:null;
  const terrain=[...context.supplements.map(s=>s.fact), t
    ? `Der höchste erfasste Geländepunkt liegt auf ${t.maxSampleM} m MSL, ${t.highestSample.offsetM} m im ${t.highestSample.direction} des Ziels.`
    : 'Hier liegen keine Geländehöhen vor.'].join(' ');
  const hazards=projection.facts.filter(f=>f.role==='hazard');
  const objects=hazards.map(f=>{
    const noun=f.kind.replace(/^kartierte[r]? /,'');
    return `${noun}${f.name!==f.kind?` „${f.name}“`:''} ${projection.bindings[f.id+'.location']}`;
  });
  const obstacles=objects.length?`In Zielnähe sind in der Karte verzeichnet: ${objects.join('; ')}. Die Hindernishöhen sind nicht verifiziert; bei Leitungen fehlt der vollständige Verlauf.`:'Hier sind keine Hindernisse erfasst; das bedeutet nicht, dass die Umgebung hindernisfrei ist.';

  return {orientation,terrain,obstacles,dataQuality:'Die Karte kann unvollständig sein; weitere Hindernisse sind möglich. Ob alle Merkmale in der Szenerie sichtbar sind, ist nicht geprüft. Eine sichere Flughöhe oder Kreisbahn lässt sich daraus nicht ableiten.'};
}

function renderStructuredReportEnglish(ids,context,projection) {
  const references=ids.map((id,index)=>{
    const f=context.facts.find(f=>f.id===id), r=f.targetRelativeToFeature;
    const position=`about ${approximateDistance(r.distanceM)} ${DIR_EN[r.direction]} of it`;
    const tags=f.tags||{},label=(tags.infra_type==='bridge'||tags.man_made==='bridge'||tags.type==='river'||tags.waterway==='river'?'the ':'')+landmarkLabel(f);
    return index===0?`For orientation, use ${label}: the target lies ${position}.`:`Another reference point is ${label}; the target lies ${position}.`;
  });
  const orientation=references.join(' ')||'Suitable orientation points are still missing for this target.';
  const t=context.terrain?.status==='sampled'?context.terrain:null;
  const terrain=[...context.supplements.map(s=>s.fact), t
    ? `The highest sampled terrain point is at ${t.maxSampleM} m MSL, ${t.highestSample.offsetM} m to the ${DIR_EN[t.highestSample.direction]||t.highestSample.direction} of the target.`
    : 'No terrain heights are available here.'].join(' ');
  const hazards=projection.facts.filter(f=>f.role==='hazard');
  const objects=hazards.map(f=>{
    const kind=KIND_EN[f.kind]||f.kind;
    return `${kind}${f.name!==f.kind?` “${f.name}”`:''} ${projection.bindings[f.id+'.location']}`;
  });
  const obstacles=objects.length?`Mapped near the target: ${objects.join('; ')}. Obstacle heights are not verified; power lines lack their full course.`:'No obstacles are mapped here; this does not mean the area is free of obstacles.';
  return {orientation,terrain,obstacles,dataQuality:'The map may be incomplete; further obstacles are possible. Whether all features are visible in the scenery has not been checked. No safe altitude or orbit can be derived from it.'};
}

function point(p) {
 const name=p?.name||p?.n;
 if(typeof name!=='string'||!name.trim()||typeof p.lat!=='number'||typeof p.lon!=='number'||!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||Math.abs(p.lat)>90||Math.abs(p.lon)>180)throw Error('Ungültiges POI-Ziel.');
 return {name:name.trim(),lat:p.lat,lon:p.lon};
}
function samePoint(a,b) {try{a=point(a);b=point(b);return a.name===b.name&&Math.abs(a.lat-b.lat)<1e-6&&Math.abs(a.lon-b.lon)<1e-6;}catch{return false;}}

function buildReport(selection,c) {
 let report, reportStatus='accepted-selection';
 try { report=renderStructuredReport(selection,c); }
 catch {
  // A supplementary navigation choice must not destroy an accepted story.
  report=renderStructuredReport({orientationIds:writerContext(c).facts.filter(f=>f.role==='orientation').slice(0,2).map(f=>f.id)},c);
  reportStatus='source-selection-fallback';
 }
 // Existing runtime DEM envelope is a sample set, not a certified terrain maximum.
 const e=c.terrainEnvelope;
 if(e&&typeof e.centerFt==='number'&&Number.isFinite(e.centerFt)) {
  if(english()) {
   report.terrain=`The terrain at the target is at ${Math.round(e.centerFt)} ft MSL.`;
   if(e.source==='terrarium-area'&&typeof e.maxFt==='number'&&Number.isFinite(e.maxFt)&&e.sampleCount>1&&typeof e.radiusNm==='number'&&Number.isFinite(e.radiusNm))report.terrain+=` The highest sampled point within ${e.radiusNm} NM is at ${Math.round(e.maxFt)} ft MSL.`;
  } else {
  report.terrain=`Am Ziel liegt das Gelände auf ${Math.round(e.centerFt)} ft MSL.`;
  if(e.source==='terrarium-area'&&typeof e.maxFt==='number'&&Number.isFinite(e.maxFt)&&e.sampleCount>1&&typeof e.radiusNm==='number'&&Number.isFinite(e.radiusNm))report.terrain+=` Der höchste erfasste Punkt im Umkreis von ${e.radiusNm} NM liegt auf ${Math.round(e.maxFt)} ft MSL.`;

 }
  }
 report.environment=environmentProse(c.environmentFacts);
 const labels={forest:'Wald',wood:'Wald',residential:'Wohnbebauung',industrial:'Industriefläche',meadow:'Wiese',farmland:'Ackerfläche'};
 const cover=(c.environmentFacts?.length?[]:c.facts).filter(f=>f.role==='cover-nearby-only'&&!f.tags.man_made&&!f.tags.infra_type).slice(0,2);
 const facilities=c.facts.filter(f=>f.role==='cover-nearby-only'&&f.tags.man_made==='wastewater_plant'&&f.relativeToTarget.distanceM<=1500);
 if(english()) {
  if(facilities.length)report.environment+=' '+facilities.slice(0,1).map(f=>`Mapped sewage plant: ${bindings(c)[f.id+'.location']}.`).join(' ');
  if(cover.length)report.environment+=' '+cover.map(f=>`Mapped in the surroundings: ${ENV_EN[labels[f.tags.landuse||f.tags.natural]||'Landbedeckung']||'land cover'}, ${bindings(c)[f.id+'.location']}.`).join(' ');
 } else {
 if(facilities.length)report.environment+=' '+facilities.slice(0,1).map(f=>`Kartierte Kläranlage: ${bindings(c)[f.id+'.location']}.`).join(' ');
 if(cover.length)report.environment+=' '+cover.map(f=>`In der Umgebung ist ${labels[f.tags.landuse||f.tags.natural]||'Landbedeckung'} kartiert: ${bindings(c)[f.id+'.location']}.`).join(' ');
 }
 report.situation=[report.orientation,report.environment.trim()].filter(Boolean).join(' ');
 return {report,reportStatus};
}

const navigationInstructions=`NAVIGATION dient einem kurzen, informellen Orientierungstext: Wähle ein bis zwei tatsächlich hilfreiche Bezugspunkte aus den angebotenen orientation-IDs. Überlege, woran ein Pilot die Gegend erkennen kann: Ort, Fluss und markante Bauwerke geben einen räumlichen Zusammenhang; eine Straßennummer allein tut das nicht. Berücksichtige den belegten Objekttyp, etwa Straßenbrücke statt bloßem Straßennamen. Keine starre Pflichtkombination. Die Lagebezüge werden aus diesen gewählten Quellen als kurze Sätze ausgegeben. Eine genauere Lagebeschreibung, etwa eine belegte Hangseite, darf im Storytext ergänzen, wenn sie ausdrücklich in STORY_FACTS steht. Keine erfundene Sichtbarkeit, Flussquerung, Hangseite oder Tunnelportalposition. greetingSpeaker exakt übernehmen. usedFactIds nennt nur verwendete Storybelege.
HISTORY zeigt frühere generierte Entwürfe zum Vergleich, keine Textvorlagen oder tatsächlich erlebte Vergangenheit. Vergleiche auch writerMemory: Einstieg, Rhythmus und Schluss dürfen aus der neuen Situation entstehen. memory beschreibt kurz die tatsächlich geschriebene Erzählweise (maximal 600 Zeichen); keine zusätzliche Geschichte und kein weiterer Modellaufruf.`;
function weatherInstructions(flight) {return `Flug-/Wetterabsatz separat in flightBriefing (maximal 850 Zeichen), nach dem APT-Wertevertrag: nur FLUGDATEN und WERTE verwenden. Zahlen und Einheiten ausschließlich als [[Referenz]]; Vorhandene route.distance und Böenwerte müssen vorkommen; bei derselben Beobachtung genügt start.gust, sonst auch target.gust. Stationsbezug und Beobachtungszeit nennen. Kurz und alltagssprachlich, keine wiederholte Wiedergabe gleicher Messwerte. Ist sharedWeatherObservation wahr, genügt ein gemeinsamer Absatz für Start und Zielgebiet mit derselben Station und Meldung; start.gust deckt dann beide identischen Böenwerte ab. Sonst unterschiedliche Meldungen klar auseinanderhalten. freshness stale bedeutet ältere Meldung, unknown unbekannte Aktualität. Fehlende Böen sind unbekannt, nicht böenfrei. Wolkenhöhe ist über Grund; niedrigste Wolkenschicht und ceiling nicht gleichsetzen. Keine Wetterzusage für den Flug oder die Ankunft, keine Flugfreigabe. POI-Zielwetter beschreibt den Zielbereich, keinen Landeplatz. Bei fehlenden Meldungen genügt ein kurzer Hinweis. Operative Zahlen gehören nicht in story oder greeting.
Zulässige Flugreferenzen sind ausschließlich diese Schlüssel, nicht deren aufgelöste Werte: ${Object.keys(flight.bindings).map(k=>`[[${k}]]`).join(", ")}.`;}
function prepareFlight(contract={}) {
 const context=api.flightContext(contract);
 context.sharedWeatherObservation=api.sameWeatherObservation(context.weather[0],context.weather[1]);
 return {context,bindings:api.flightBindings(context)};
}
function resolveWeather(template,flightContext) {
 const written={};
 written.rawFlightBriefing=typeof template==='string'?template:'';
 written.flightBriefing=api.resolveFlightBriefing(template,flightContext)||'';
 written.flightBriefingStatus=written.flightBriefing?'accepted-bindings':'unavailable';
 // Same no-observation handling as APT charter. No fabricated station values
 // and no additional model request for a paragraph with no weather evidence.
 if(!flightContext.weather.some(w=>w.rawMetar||[w.windKts,w.gustKts,w.visibilityKm,w.ceilingFtAgl,w.cloudBaseFtAgl].some(v=>typeof v==='number'&&Number.isFinite(v)))) {
  written.flightBriefing=L('Für Start und Zielbereich liegen derzeit keine verwertbaren Wetterbeobachtungen vor.','No usable weather observations are currently available for departure and target area.');
  written.flightBriefingStatus='no-observations';
 } else if(flightContext.sharedWeatherObservation||!written.flightBriefing) {
  written.flightBriefing=api.weatherFallback(flightContext,{targetLabel:((typeof globalThis!=='undefined'&&globalThis.MissionOutputLanguage)?globalThis.MissionOutputLanguage.text('Zielgebiet','target area'):'Zielgebiet')});
  written.flightBriefingStatus=flightContext.sharedWeatherObservation?'shared-observation':'observations-fallback';
 }
 return written;
}

function formatReport(report) {
 if(english())return ['Situation and orientation',report.situation||report.orientation,'','Terrain heights',report.terrain,'','Obstacles',report.obstacles].join('\n');
 return ['Lage und Orientierung',report.situation||report.orientation,'','Geländehöhen',report.terrain,'','Hindernisse',report.obstacles].join('\n');
}
function sourceSnapshot(c) {
 return {target:c.target,radiusM:c.radiusM,facts:c.facts,targetFacts:c.targetFacts||[],coverage:c.coverage||[],terrainEnvelope:c.terrainEnvelope||null,environmentFacts:c.environmentFacts||[]};
}
return {navigationInstructions,weatherInstructions,environmentQuery,environmentFacts,environmentProse,point,samePoint,relation,tileKeys,selectFacts,writerContext,pagePositions,renderStructuredReport,buildReport,prepareFlight,resolveWeather,formatReport,sourceSnapshot};
});
