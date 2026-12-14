'use strict';

const {createHash}=require('node:crypto');
const limit=128;
const kinds=new Set(['airfield','castle','ruins','church','tower','peak']);
const timestamp=n=>Number.isSafeInteger(n) && n>0 && n<=8640000000000000;
const validName=name=>typeof name==='string' && name.trim() && name.length<=120 && !/\p{C}/u.test(name);
function validate(rows) {
  if (!Array.isArray(rows) || rows.length>limit) throw Error('invalid_places');
  const keys=new Set();
  for (const row of rows) {
    if (!row || typeof row.key!=='string' || !/^[a-f0-9]{64}$/.test(row.key) || keys.has(row.key)
        || !validName(row.name) || !kinds.has(row.kind) || !timestamp(row.start) || !timestamp(row.last)
        || row.last<row.start || !Number.isSafeInteger(row.flights) || row.flights<1
        || !Number.isSafeInteger(row.landings) || row.landings<0 || row.landings>row.flights
        || (row.landings ? row.kind!=='airfield' || !timestamp(row.landed) || row.landed>row.last : row.landed!==null)
        || Object.keys(row).some(k=>!['key','name','kind','start','last','flights','landings','landed'].includes(k))) {
      throw Error('invalid_place');
    }
    keys.add(row.key);
  }
  return rows;
}

// Only fixed, named landmarks have a location-bearing id. A river name alone
// cannot identify a reach. Never retain the underlying coordinates or track.
function createPlaces(notes,now) {
  let started=now();
  const key=id=>createHash('sha256').update(id).digest('hex');
  const encounters=new Map();
  let landing;
  function rank(id) { return notes.placeRank(key(id)); }
  function discard() {
    encounters.clear();
    landing=undefined;
    started=now();
  }
  function see(object,at,touchdown=false) {
    if (!object?.fixed || !kinds.has(object.kind) || !validName(object.name) || !timestamp(at)) return;
    if (!encounters.has(object.id) && encounters.size>=64 && !touchdown) return;
    encounters.set(object.id,{kind:object.kind,name:object.name,at});
    if (touchdown && object.kind==='airfield') landing={id:object.id,at};
  }
  function finish(entry) {
    try {
      if (entry?.kind!=='free' || entry.endReason!=='landed' || !timestamp(entry.startTs)
          || entry.startTs<started || !timestamp(entry.endTs) || entry.endTs<=entry.startTs
          || entry.endTs>now() || !Number.isFinite(entry.distanceNm) || entry.distanceNm<=0) return;
      // The map observes at 2 Hz. Use only a matching source contact for
      // the landing date. Older callers without source telemetry keep map evidence.
      const contact=entry.lastContactAt===undefined ? landing?.at : entry.lastContactAt;
      const confirmed=landing && landing.at>=entry.startTs && landing.at<=entry.endTs
        && timestamp(contact) && contact>=entry.startTs && contact<=entry.endTs
        && Math.abs(contact-landing.at)<=1000;
      const changes=[];
      for (const [id,{kind,name,at}] of encounters) {
        if (at<entry.startTs || at>entry.endTs) continue;
        const landed=confirmed && id===landing.id ? contact : null;
        const last=landed && at===landing.at ? landed : at;
        changes.push({key:key(id),kind,name,start:entry.startTs,last,landed});
      }
      if (changes.length) notes.recordPlaces(changes);
    } finally { discard(); }
  }
  function recall(id) {
    if (!id) return null;
    const row=notes.place(key(id));
    if (!row || row.last>now()) return null;
    // Only structured counts and dates can reach a model, never a file label.
    const day=at=>new Date(at).toISOString().slice(0,10);
    const date=day(row.landed || row.last);
    const visit=day(row.last);
    return {flights:row.flights,landings:row.landings,date,...(visit!==date ? {visit} : {})};
  }
  return {see,finish,recall,rank,discard,airborne(){landing=undefined;}};
}
function merge(rows,changes) {
  const byKey=new Map(rows.map(row=>[row.key,row]));
  for (const change of changes) {
    const prior=byKey.get(change.key);
    if (prior && prior.start>=change.start) continue;
    byKey.set(change.key,{...change,flights:(prior?.flights || 0)+1,
      landings:(prior?.landings || 0)+(change.landed ? 1 : 0),landed:change.landed || prior?.landed || null});
  }
  return validate([...byKey.values()].sort((a,b)=>b.last-a.last).slice(0,limit));
}
function hint(history) {
  return 'Gemeinsame Freiflüge in der Nähe laut Aufzeichnung: '+history.flights+'. '+
    (history.landings ? 'Gemeinsame Landungen dort: '+history.landings+'. Letzte Landung (UTC): '+history.date+'.'
      : 'Zuletzt in der Nähe (UTC): '+history.date+'. Eine Landung ist nicht belegt.')+
    (history.visit ? ' Zuletzt in der Nähe (UTC): '+history.visit+'.' : '');
}
module.exports={createPlaces,validate,merge,hint};
