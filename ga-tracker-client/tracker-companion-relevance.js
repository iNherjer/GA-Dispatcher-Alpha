'use strict';

// One instance per free-flight session and profile.
// The caller supplies one complete frame of nearby POIs, with stable IDs.
// maneuver is evidence relative to this object (0..1), never bank alone.
const normalize=value=>typeof value==='string' ? value.normalize('NFC').trim().toLowerCase() : '';
const validId=id=>typeof id==='string' && !!id.trim();

function createRelevance({sessionId,interests=[]}) {
  if (!validId(sessionId)) throw new TypeError('Missing companion session');
  const topics=new Set(interests.map(normalize).filter(Boolean));
  let previous=new Map(), lastAt=null;
  function view(id,item) {
    return {id,score:item.score,pilotMentioned:item.pilotMentioned};
  }
  function observe({session,observedAt,objects,partial=false}) {
    if (session!==sessionId || !Number.isFinite(observedAt) ||
        (lastAt!==null && observedAt<=lastAt)) return [];
    const elapsed=lastAt===null ? 0 : (observedAt-lastAt)/1000;
    lastAt=observedAt;
    // Do not credit a pause, missing telemetry or a jump as time on site.
    if (elapsed>5) previous.clear();
    const next=new Map(), result=[];
    for (const object of Array.isArray(objects) ? objects : []) {
      if (!object || !validId(object.id) || next.has(object.id)) continue;
      const {id,distanceM,radiusM,maneuver=0}=object;
      if (!Number.isFinite(distanceM) || distanceM<0 ||
          !Number.isFinite(radiusM) || radiusM<=0) continue;
      const prior=previous.get(id);
      const old=prior && observedAt-prior.seen<=5000 ? prior : null;
      const near=Math.max(0,1-distanceM/radiusM);
      const interested=Array.isArray(object.topics) && object.topics.some(t=>topics.has(normalize(t)));
      const boost=Number.isFinite(maneuver) ? Math.min(1,Math.max(0,maneuver)) : 0;
      const rate=near*(1+boost)*(interested ? 2 : 1);
      // Integrate over time rather than counting telemetry packets.
      const change=old?.missing ? 0 : near>0 ? (rate+(old?.rate ?? 0))*elapsed/2 : -5*elapsed;
      const score=old ? Math.min(100,Math.max(0,old.score+change)) : 0;
      // Separate encounter memory from the interest score, including at score zero.
      // Preserve the former 20 s departure grace without manufacturing interest.
      const outside=near ? 0 : (old?.outside ?? 0)+(old && !old.missing ? elapsed : 0);
      const item={score,rate,outside,pilotMentioned:outside<20 && !!old?.pilotMentioned,seen:observedAt};
      next.set(id,item);
      if (near) result.push(view(id,item));
    }
    // Missing tiles provide neither evidence of dwell nor a target for a question.
    if (partial) for (const [id,item] of previous) {
      if (!next.has(id) && observedAt-item.seen<=5000) next.set(id,{...item,missing:true});
    }
    previous=next;
    return result;
  }

  // Both questions and statements count. Only an unambiguous, current
  // resolution may take over the encounter from spontaneous initiative.
  function pilotReference({session,frameAt,ids}) {
    if (session!==sessionId || frameAt!==lastAt || !Array.isArray(ids) || ids.length!==1) return null;
    const item=previous.get(ids[0]);
    if (!item || item.missing) return null;
    item.outside=0;
    item.pilotMentioned=true;
    return view(ids[0],item);
  }
  return {observe,pilotReference};
}
module.exports={createRelevance,initiativeThreshold:65};
