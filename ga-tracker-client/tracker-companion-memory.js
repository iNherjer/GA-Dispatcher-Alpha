'use strict';

// Local, single-writer companion facts. No dialogue, prompt, relay or model dependencies.
// The caller supplies the tracker pilot and validated profile, never a model-selected owner.
const fs=require('node:fs');
const path=require('node:path');
const {randomUUID,createHash}=require('node:crypto');
const profiles=require('../pax-companion-profile-core');

const trips=require('./tracker-companion-outings');
const placesCore=require('./tracker-companion-places');
const {canonical,enabled}=require('./tracker-companion-context');
const schema='ga.companion-facts.v1';
const maxFacts=64;
// Preserve the original allowance for notes and places even with a long trip history.
const baseBytes=128*1024;
const maxBytes=baseBytes+trips.maxBytes;
const fail=error=>({ok:false,error});
function valid(value,max) {
  return typeof value==='string' && value.trim()===value && value.length>0 && value.length<=max
    && !/[\u0000-\u001f\u007f-\u009f\ud800-\udfff]/u.test(value);
}
function fingerprint(raw) {
  return raw===null ? null : createHash('sha256').update(raw).digest('hex');
}
function decode(raw,owner) {
  if (raw===null) return {facts:new Map(),places:[],outings:[]};
  const data=JSON.parse(raw.replace(/^\uFEFF/u,''));
  if (!data || Object.keys(data).some(k=>!['schema','owner','facts','places','outings'].includes(k))) throw Error('invalid_memory');
  if (data?.schema!==schema || data.owner!==owner || !Array.isArray(data.facts)
      || data.facts.length>maxFacts) throw Error('invalid_memory');
  const facts=new Map();
  for (const fact of data.facts) {
    if (!valid(fact?.key,64) || !valid(fact.text,320) || !Number.isSafeInteger(fact.at)
        || !['pilot','automatic'].includes(fact.source) || facts.has(fact.key)
        || Object.keys(fact).some(k=>!['key','text','at','source'].includes(k))) throw Error('invalid_memory');
    facts.set(fact.key,{key:fact.key,text:fact.text,at:fact.at,source:fact.source==='automatic' && canonical(fact.key,fact.text) ? 'automatic' : 'pilot'});
  }
  return {facts,outings:trips.validate(data.outings===undefined?[]:data.outings),places:placesCore.validate(data.places===undefined ? [] : data.places)};
}

function createCompanionMemory({directory,pilotId,now=Date.now}) {
  // Explicit null is RAM-only. A missing or malformed directory is not a storage fallback.
  const hasDirectory=directory!==null;
  if (!valid(pilotId,256) || (hasDirectory && !path.isAbsolute(directory))) throw TypeError('invalid_memory_owner');
  let active;
  function open(profile,isCurrent) {
    active?.close();
    const {id,fileMemory,placeMemory,sharedFlights,contextualRecall}=profiles.restore(profile);
    const persistent=hasDirectory && fileMemory;
    if (typeof isCurrent!=='function') throw TypeError('missing_session_guard');
    const owner=createHash('sha256').update(JSON.stringify([schema,pilotId,id])).digest('hex');
    const file=persistent ? path.join(directory,id+'-'+owner+'.json') : null;
    const archive=persistent ? require('./tracker-companion-experiences').createArchive({
      file:file.slice(0,-5)+'.experiences.json',owner
    }) : null;
    const temporary=new Map();
    let pending=null, ramPlaces=[], ramOutings=[], ranks, refreshAt;
    function close() {
      if (active===session) active=null;
      temporary.clear();
      ranks=undefined;
      ramPlaces=[];
      ramOutings=[];
      pending=null;
    }
    function current() {
      if (active!==session) return false;
      try { if (isCurrent()===true && active===session) return true; } catch {}
      close();
      return false;
    }
    function read() {
      if (!persistent) return null;
      try {
        const stat=fs.lstatSync(file);
        if (!stat.isFile() || stat.size>maxBytes) throw Error('invalid_memory');
        return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(fs.readFileSync(file));
      } catch (error) {
        if (error.code==='ENOENT') return null;
        throw error;
      }
    }
    function write(facts,baseline,places,outings) {
      if (!persistent) return;
      if (!facts.size && !places.length && !outings.length) {
        if (read()!==baseline) throw Error('memory_changed');
        try { fs.unlinkSync(file); } catch (error) { if (error.code!=='ENOENT') throw error; }
        return;
      }
      const base={schema,owner,facts:[...facts.values()],...(places.length ? {places} : {})};
      if (Buffer.byteLength(JSON.stringify(base,null,2))+1>baseBytes) throw Error('memory_full');
      const payload=JSON.stringify(outings.length ? {...base,outings} : base,null,2)+'\n';
      if (Buffer.byteLength(payload)>maxBytes) throw Error('memory_full');
      fs.mkdirSync(directory,{recursive:true,mode:0o700});
      const tmp=file+'.'+randomUUID()+'.tmp';
      try {
        fs.writeFileSync(tmp,payload,{flag:'wx',mode:0o600});
        if (read()!==baseline) throw Error('memory_changed');
        fs.renameSync(tmp,file);
      } finally {
        try { fs.unlinkSync(tmp); } catch {}
      }
    }
    // Bind automatic changes to the exact file seen before the parallel check.
    function automatic(key,text) {
      if (!persistent || !current() || !valid(key,64) || !enabled(profile,key)
          || (text!==null && (!valid(text,320) || !canonical(key,text)))) return null;
      try {
        const raw=read();
        const {facts,places,outings}=decode(raw,owner);
        const old=facts.get(key);
        if (temporary.has(key) || (old && old.source!=='automatic') ||
            (!old && (text===null || facts.size>=maxFacts))) return null;
        return ()=>{
          if (!current() || temporary.has(key)) return false;
          try {
            if (text===null) facts.delete(key);
            else facts.set(key,{key,text,at:now(),source:'automatic'});
            write(facts,raw,places,outings);
            return true;
          } catch { return false; }
        };
      } catch { return null; }
    }
    function list() {
      if (!current()) return fail('stale_session');
      try {
        const {facts}=decode(read(),owner);
        return {ok:true,profile:[...facts.values()],session:Array.from(temporary.values(),row=>({...row}))};
      } catch { return fail('memory_unavailable'); }
    }
    function recall(key) {
      if (!current()) return fail('stale_session');
      if (!valid(key,64)) return fail('invalid_key');
      try {
        const fact=temporary.get(key) || decode(read(),owner).facts.get(key);
        if (fact?.source==='automatic' && !enabled(profile,key)) return {ok:true,fact:null};
        return {ok:true,fact:fact ? {...fact} : null};
      } catch { return fail('memory_unavailable'); }
    }
    // A fresh proposal supersedes the last one. Only the exact preview can be confirmed.
    function propose(input) {
      const {action,key,text,scope}=input || {};
      pending=null;
      if (!current()) return fail('stale_session');
      if (!['remember','forget','reset'].includes(action) || (action!=='reset' && !valid(key,64))
          || (action==='remember' && (!valid(text,320) || !['session','profile'].includes(scope)))) {
        return fail('invalid_change');
      }
      if (!persistent && scope==='profile') return fail('persistence_disabled');
      const preview={action,...(action==='reset'?{}:{key}),...(action==='remember'?{text,scope}:{})};
      try {
        const raw=read();
        decode(raw,owner);
        pending={preview,token:randomUUID(),until:now()+30000,baseline:fingerprint(raw),
          experiences:action==='reset'?archive?.snapshot():undefined};
        return {ok:true,token:pending.token,until:pending.until,preview:{...preview}};
      } catch { return fail('memory_unavailable'); }
    }
    function confirm(token,approved) {
      if (!current()) return fail('stale_session');
      if (!pending || token!==pending.token) return fail('stale_change');
      const change=pending;
      pending=null;
      if (approved!==true || now()>=change.until) return fail('not_confirmed');
      const {action,key,text,scope}=change.preview;
      try {
        const raw=read();
        if (fingerprint(raw)!==change.baseline ||
            (action==='reset' && archive?.snapshot()!==change.experiences)) return fail('memory_changed');
        const {facts,places,outings}=decode(raw,owner);
        if (action==='remember') {
          const target=scope==='session'?temporary:facts;
          if (!target.has(key) && target.size>=maxFacts) return fail('memory_full');
          target.set(key,{key,text,at:now(),source:'pilot'});
          if (scope==='session') return {ok:true};
        } else if (action==='forget') facts.delete(key);
        else facts.clear();
        write(facts,raw,action==='reset'?[]:places,action==='reset'?[]:outings);
        if (action==='reset') {
          try { archive?.clear(change.experiences); }
          catch (error) {
            // Restore the exact original without overwriting concurrent edits.
            if (raw!==null) fs.writeFileSync(file,raw,{flag:'wx',mode:0o600});
            throw error;
          }
          temporary.clear(); ramPlaces=[]; ramOutings=[]; ranks=undefined;
        }
        else temporary.delete(key);
        return {ok:true};
      } catch { return fail('memory_unavailable'); }
    }
    // Cache only ranks for ties. Speech still requires a fresh read of the
    // selected place. Reset, profile changes and new visits invalidate the cache.
    function placeRank(key) {
      if (!placeMemory || !contextualRecall || active!==session) return 0;
      const at=now();
      if (!ranks || at>=refreshAt) {
        if (!current()) return 0;
        ranks=new Map();
        refreshAt=at+30000;
        try {
          const rows=persistent ? decode(read(),owner).places : ramPlaces;
          for (const row of rows) if (row.last<=at) ranks.set(row.key,row.landings ? 2 : 1);
        } catch { /* Missing or edited data leaves the normal ordering intact. */ }
      }
      return ranks.get(key) || 0;
    }
    function place(key) {
      if (!placeMemory || !current()) return null;
      try {
        const rows=persistent ? decode(read(),owner).places : ramPlaces;
        const row=rows.find(item=>item.key===key);
        return row ? {...row} : null;
      } catch { return null; }
    }
    function recordPlaces(changes) {
      if (!placeMemory || !current()) return false;
      try {
        if (persistent) {
          const raw=read();
          const {facts,places,outings}=decode(raw,owner);
          write(facts,raw,placesCore.merge(places,changes),outings);
        } else ramPlaces=placesCore.merge(ramPlaces,changes);
        ranks=undefined;
        return true;
      } catch { return false; }
    }
    function outings() {
      if (!sharedFlights || !placeMemory || !current()) return [];
      try {
        const rows=persistent?decode(read(),owner).outings:ramOutings;
        return rows.filter(r=>r.at<=now()).map(r=>({...r}));
      } catch { return []; }
    }
    function recordOuting(row) {
      if (!sharedFlights || !placeMemory || !current()) return false;
      try {
        const raw=read();
        const data=decode(raw,owner);
        const rows=persistent?data.outings:ramOutings;
        if (row.at>now() || rows.some(r=>r.at===row.at)) return false;
        const updated=trips.validate([{...row},...rows]);
        if (persistent) write(data.facts,raw,data.places,updated);
        else ramOutings=updated;
        return true;
      } catch { return false; }
    }
    // Always check the source flight again, including after asynchronous work.
    const exists=row=>archive && contextualRecall && outings().some(r=>r.at===row.at &&
      r.from===row.from && r.to===row.to && r.region===row.region);
    function experience(row) { return exists(row) ? archive.lookup(row) : null; }
    function mentionedExperience(rows,text,standalone) {
      return archive && contextualRecall && sharedFlights && placeMemory && current()
        ? archive.mentioned(rows,text,standalone) : null;
    }
    function attachExperience(row,details,expected) {
      try {
        return !!exists(row) && archive.add({...details,from:row.from,to:row.to,at:row.at},expected);
      } catch { return false; }
    }
    const session=Object.freeze({outings,recordOuting,experience,mentionedExperience,attachExperience,place,placeRank,recordPlaces,list,recall,propose,confirm,close,persistent,automatic});
    active=session;
    return session;
  }
  return Object.freeze({open,belongsTo:owner=>owner===pilotId});
}
module.exports={createCompanionMemory};
