'use strict';

const {namedLake}=require('./tracker-companion-destinations');
const {createRelevance,initiativeThreshold}=require('./tracker-companion-relevance');
const {createSurroundings}=require('./tracker-surroundings');
const landscape=require('../mission-pax-landscape-core');

// Only fixed, named points can contribute to opt-in shared place memory.
const categories={
  castle:[3500,'Burgen','Geschichte','Architektur'],
  ruins:[3000,'Ruinen','Burgen','Geschichte'],
  church:[2000,'Kirchen','Architektur','Geschichte'],
  tower:[2500,'Türme','Technik','Architektur'],
  airfield:[6500,'Flugplätze','Luftfahrt','Flugzeugtechnik'],
  lake:[11000,'Seen','Natur','Landschaft','Fotografie'],
  river:[5000,'Flüsse','Natur','Landschaft','Geografie'],
  peak:[12000,'Berge','Natur','Landschaft','Fotografie']
};
const rad=Math.PI/180;
function offset(origin,p) {
  return {x:(p.lon-origin.lon)*111320*Math.cos(origin.lat*rad),y:(p.lat-origin.lat)*111320};
}
function angle(a,b) { return Math.atan2(a.x*b.y-a.y*b.x,a.x*b.x+a.y*b.y)/rad; }
function distance(v) { return Math.hypot(v.x,v.y); }

function nearest(origin,element) {
  if (Number.isFinite(element.lat) && Number.isFinite(element.lon)) return offset(origin,element);
  let best=Infinity, point=null;
  for (const part of element.members || []) {
    let a;
    for (const p of part.geometry) {
      const b=offset(origin,p);
      a ||= b;
      const dx=b.x-a.x,dy=b.y-a.y;
      const t=Math.max(0,Math.min(1,-(a.x*dx+a.y*dy)/(dx*dx+dy*dy || 1)));
      const v={x:a.x+t*dx,y:a.y+t*dy};
      const d=v.x*v.x+v.y*v.y;
      if (d<best) { best=d; point=v; }
      a=b;
    }
  }
  return point;
}

function candidates(position,elements) {
  const unique=new Map();
  for (const element of elements) {
    const t=element.tags;
    const kind=t.historic || (t.aeroway==='aerodrome' ? 'airfield' :
      t.amenity==='place_of_worship' ? 'church' : t.man_made==='tower' ? 'tower' :
      t.natural==='water' ? 'lake' : t.natural==='peak' ? 'peak' : t.waterway);
    if (!Object.hasOwn(categories,kind)) continue;
    const vector=nearest(position,element);
    if (!vector) continue;
    const distanceM=distance(vector);
    if (!(distanceM<=15000)) continue;
    const [radiusM,...topics]=categories[kind];
    const fixed=Number.isFinite(element.lat) && kind!=='river' && kind!=='lake';
    const id=JSON.stringify([kind,t.name || t.ref,...(fixed ? [element.lat.toFixed(3),element.lon.toFixed(3)] : [])]);
    if (unique.has(id) && unique.get(id).distanceM<=distanceM) continue;
    unique.set(id,{id,kind,vector,fixed,distanceM,radiusM,topics,name:t.name || t.ref,
      ...(kind==='church' && t.religion ? {religion:t.religion} : {}),
      ...(kind==='airfield' && fixed ? {field:{lat:element.lat,lon:element.lon}} : {})});
  }
  return [...unique.values()].sort((a,b)=>a.distanceM/a.radiusM-b.distanceM/b.radiusM);
}

// A fly-by can sweep many bearings. Require sustained track curvature in
// the same direction around a reasonably stable centre as well.
function maneuver(history,object) {
  if (!object.fixed || object.distanceM<100 || history.length<5) return 0;
  const last=history.at(-1),first=history[0];
  if (last.observedAt-first.observedAt<8000) return 0;
  let previous,track,turn=0,sweep=0,min=Infinity,max=0,initialError,finalError;
  for (const p of history) {
    const delta=offset(last,p);
    const v={x:object.vector.x-delta.x,y:object.vector.y-delta.y};
    const d=distance(v);
    min=Math.min(min,d); max=Math.max(max,d);
    if (previous) {
      const step={x:previous.x-v.x,y:previous.y-v.y};
      if (distance(step)<5) return 0;
      initialError ??= Math.abs(angle(step,previous));
      finalError=Math.abs(angle(step,v));
      if (track) turn+=angle(track,step);
      track=step;
      sweep+=angle(previous,v);
    }
    previous=v;
  }
  if (min<100) return 0;
  // A turn ending on an approach is weaker evidence than circling.
  if (initialError>=35 && finalError<=12 && Math.abs(turn)>=25 &&
      object.distanceM<0.9*max) return 0.4;
  if (max>1.45*min || turn*sweep<=0) return 0;
  return Math.min(1,Math.max(0,(Math.min(Math.abs(turn),Math.abs(sweep))-15)/45));
}

function createLookout({write,createCache=createSurroundings,fetchRemote=globalThis.fetch,now=Date.now}) {
  let flight;
  function end() {
    flight?.abort.abort();
    flight=null;
  }
  function start(session,interests,lat) {
    const abort=new AbortController();
    // Keep the number of Web Mercator tiles bounded at high latitudes.
    const scale=Math.min(1,2*Math.cos(lat*rad));
    const cache=createCache({now,fetchRemote,signal:abort.signal,nearRadiusM:4000*scale,farRadiusM:15000*scale});
    return {session,abort,cache,history:[],scores:createRelevance({sessionId:session,interests}),lastLog:-Infinity};
  }
  function observe(sample,session,interests,canConsider,places) {
    const {observedAt,lat,lon,gsKts}=sample;
    if (places && !sample.onGround) places.airborne();
    if (places && sample.onGround && flight?.session===session) {
      const last=flight.history.at(-1);
      if (last && observedAt>=last.observedAt && observedAt-last.observedAt<=3000 &&
          distance(offset(last,sample))<=350) {
        const ground=flight.cache.groundFeatures(sample);
        if (ground.status==='ok' && require('./tracker-ground-spot').classify(ground.features,sample)?.kind==='runway') {
          const {elements,partial}=flight.cache.readyElements(sample);
          const fields=candidates(sample,elements).filter(o=>o.kind==='airfield' && o.distanceM<=2500);
          if (!partial && fields.length===1 && fields[0].distanceM<=1500) places.see(fields[0],observedAt,true);
        }
      }
    }
    if (sample.onGround || !Number.isFinite(gsKts) || gsKts<15 || Math.abs(lat)>85) {
      end(); return;
    }
    if (flight && flight.session!==session) end();
    // When multiple objects reach the same score (often the 100 cap), avoid
    // letting tile order decide. A memory cannot lift a weak or spent topic.
    const select=()=>{
      let best;
      for (const row of flight.ranked || []) {
        if (best && row.score<best.score) break;
        if (canConsider && !canConsider(row.kind,row.id)) continue;
        if (!best) { best=row; continue; }
        if (row.score<initiativeThreshold) break;
        const history=places?.rank ? places.rank(row.id)-places.rank(best.id) : 0;
        const preference=history || row.maneuver-best.maneuver || Number(row.interested)-Number(best.interested);
        if (preference>0) best=row;
      }
      return best;
    };
    const last=flight?.history.at(-1);
    if (last) {
      const dt=(observedAt-last.observedAt)/1000;
      if (dt<2) return select();
      if (dt>5 || distance(offset(last,sample))>100+dt*Math.max(gsKts,last.gsKts)*1.1) {
        places?.discard();
        end();
      }
    }
    const f=flight ||= start(session,interests,lat);
    f.history.push({observedAt,lat,lon,gsKts});
    if (f.history.length>11) f.history.shift();
    if (!f.loading) {
      f.loading=true;
      f.cache.update({lat,lon}).catch(()=>{}).finally(()=>{f.loading=false;});
    }
    const {elements,partial}=f.cache.readyElements(sample);
    const nearby=candidates(sample,elements);
    const objects=nearby.slice(0,96);
    f.frames ||= [];
    f.frames.push({at:observedAt,hdg:sample.hdg,objects,incomplete:partial || nearby.length>objects.length});
    if (f.frames.length>11) f.frames.shift();
    for (const o of objects) o.maneuver=maneuver(f.history,o);
    const rows=f.scores.observe({objects,observedAt,session,partial});
    const byId=new Map(objects.map(o=>[o.id,o]));
    if (places) for (const row of rows) {
      const o=byId.get(row.id);
      if (row.score>=15 && o.distanceM<=1200) places.see(o,observedAt);
    }
    f.ranked=rows.filter(row=>row.score>0 && !row.pilotMentioned)
      .sort((a,b)=>b.score-a.score).map(row=>{
        const object=byId.get(row.id);
        const region=object.kind==='lake' && namedLake(object.name);
        return {kind:object.kind,score:row.score,maneuver:object.maneuver,id:row.id,...(region?{region}:{}),
          ...(object.field?{field:object.field}:{}),
          interested:object.topics.some(topic=>interests.some(
            value=>value.toLowerCase().trim()===topic.toLowerCase()))};
      });
    const result=select();
    if (!result) return;
    if (observedAt-f.lastLog>=30000) {
      f.lastLog=observedAt;
      write?.(`COMPANION_LOOKOUT kind=${result.kind} score=${Math.round(result.score)} maneuver=${result.maneuver.toFixed(2)} partial=${!!partial}`);
    }
    return result;
  }
  // Resolve directions against the aircraft at microphone start. A late
  // transcript can only raise an object still present in the same flight.
  function reference(session,at,text,prior) {
    const f=flight;
    if (!f || f.session!==session || !Number.isSafeInteger(at)) return null;
    const frame=f.frames?.slice().reverse().find(row=>row.at<=at && at-row.at<=2500);
    if (!frame) return null;
    const request=landscape.detect(text);
    const words=s=>' '+s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
    const line=words(text);
    const matches=frame.objects.filter(o=>{
      if (request?.direction==='below' && o.distanceM>1800) return false;
      if (request?.direction && request.direction!=='below') {
        if (!Number.isFinite(frame.hdg)) return false;
        const bearing=Math.atan2(o.vector.x,o.vector.y)/rad;
        if (!landscape.inSector(landscape.relative(bearing,frame.hdg),request.direction,request.clock)) return false;
      }
      const kind=o.kind==='peak'?'mountain':o.kind==='ruins'?'castle':o.kind;
      return !request || request.kinds.includes(kind);
    });
    const named=matches.filter(o=>typeof o.name==='string' && words(o.name).trim().length>=4 && line.includes(words(o.name)));
    let choices=named.length ? named : request && !frame.incomplete && request.kinds.length===1 ? matches : [];
    if (!request && !named.length && prior && !/\b(?:andere[rsnm]?|stattdessen|themenwechsel)\b/iu.test(text)
        && /^(?:und )?(?:wie (?:alt|groß|hoch|heißt)|wann |war(?:en|st) |sind wir |kennst du |weißt du |was weißt du |erzähl )/iu.test(text)
        && /\b(?:die|der|das|den|es|sie|er|dort|hier|da|darüber|davon|damals|nochmal)\b/iu.test(text)
        && !Object.values(landscape.KINDS).some(k=>k.words.test(text))) {
      choices=matches.filter(o=>o.id===prior.id);
    }
    if (!prior && !request && !named.length && !frame.incomplete &&
        /\b(?:hier|dort)\b.*\bgelandet\b/iu.test(text)) {
      choices=matches.filter(o=>o.kind==='airfield' && o.distanceM<=2500);
    }
    if (choices.length!==1) return null;
    const target=choices[0];
    const result=f.scores.pilotReference({session,frameAt:f.frames.at(-1).at,ids:[target.id]});
    if (!result) return null;
    f.ranked=f.ranked.filter(row=>row.id!==target.id);
    return {kind:target.kind,id:target.id};
  }
  return {observe,end,reference};
}
// candidates und maneuver nutzt auch der Bemerkungs-Baustein des neuen Kerns (tracker-companion-remarks).
module.exports={createLookout,candidates,maneuver};
