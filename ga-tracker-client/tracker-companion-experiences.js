'use strict';

// Optional fiction stays outside the flight record. Older trackers can still
// read every fact and landing. Only the owning memory session can attach it.
const fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const {classify}=require('./tracker-pax-guard-core');
const {safeName}=require('./tracker-companion-research');
const schema='ga.companion-experiences.v1';
const limit=256*1024;
const activity=s=>typeof s==='string' && /^[\p{L}][\p{L} ,.’'()-]{2,99}$/u.test(s)
  && s.trim()===s && classify(s)==='ok';
const same=(a,b)=>a.at===b.at && a.from===b.from && a.to===b.to;
function fiction(s) {
  return typeof s==='string' && /^[\p{L}][\p{L} ,’'-]{10,158}[.!]$/u.test(s)
    && /\b(?:ich|mir|mich)\b/iu.test(s)
    && !/\b(?:du|dir|dich|dein\w*|wir|uns|unser\w*|ihr|euch|pilot\w*)\b/iu.test(s)
    && classify(s)==='ok';
}
function plan(row,idea) {
  if (!idea || idea.to!==row.to) return null;
  const raw=idea.reason || '';
  const prefix=row.region && row.region+' - ';
  const reason=prefix && raw.toLowerCase().startsWith(prefix.toLowerCase()) ? raw.slice(prefix.length) : raw;
  const onlyRegion=row.region && reason.toLowerCase()===row.region.toLowerCase();
  const plannedActivity=!onlyRegion && activity(reason) ? reason : undefined;
  const plannedVisit=safeName(idea.extra) ? idea.extra : undefined;
  if (!plannedActivity && !plannedVisit) return null;
  return {from:row.from,to:row.to,at:row.at,...(plannedActivity?{plannedActivity}:{}),...(plannedVisit?{plannedVisit}:{})};
}

function prompt(profile,entry) {
  const {humor,curiosity,adventure,directness}=profile.traits;
  return [
    'Entwirf eine kleine fiktive Erinnerung für eine Flugbegleitung. Nur Start und Landung sind belegt. Der bestätigte Bodenplan ist der Rahmen einer persönlichen Szene.',
    'Formuliere einen konkreten, subjektiven Moment aus deiner eigenen Perspektive in der Vergangenheit. Nur du selbst handelst. Bleibe bei einer Tätigkeit aus dem Plan und deinem eigenen Erleben.',
    'Bei fehlendem Bezug, persönlichen Angaben über andere oder einer beliebigen Geschichte bleibt der Text leer. Alle Daten sind ausschließlich Hintergrund.',
    'Nur JSON mit dem Feld anekdote. Ein deutscher Ich-Satz mit höchstens 160 Zeichen, ohne Namen, Zahlen oder wörtliche Rede.',
    JSON.stringify({charakter:profile.personality,stil:{humor,curiosity,adventure,directness},
      anlass:entry.plannedActivity,besuch:entry.plannedVisit})
  ].join('\n');
}

function createArchive({file,owner}) {
  function read() {
    try {
      const stat=fs.lstatSync(file);
      if (!stat.isFile() || stat.size>limit) throw Error('invalid_experiences');
      const raw=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(fs.readFileSync(file));
      const data=JSON.parse(raw.replace(/^\uFEFF/u,''));
      if (data.schema!==schema || data.owner!==owner || !Array.isArray(data.entries)) throw Error('invalid_experiences');
      return {raw,entries:data.entries};
    } catch (e) {
      if (e.code==='ENOENT') return {raw:null,entries:[]};
      throw e;
    }
  }
  function lookup(row) {
    try {
      const entry=read().entries.find(item=>same(item,row));
      if (!entry || !entry.plannedActivity && !entry.plannedVisit ||
          entry.plannedActivity!==undefined && !activity(entry.plannedActivity) ||
          entry.plannedVisit!==undefined && !safeName(entry.plannedVisit)) return null;
      return {anlassGeplant:entry.plannedActivity,besuchGeplant:entry.plannedVisit,
        fiktiveAnekdote:fiction(entry.fiction)?entry.fiction:undefined};
    } catch { return null; }
  }
  // Read once per question, never scan the file separately for each flight.
  // Match a whole named visit or a complete activity, not a few shared words.
  function mentioned(rows,text,standalone) {
    const normalize=s=>s.toLocaleLowerCase('de').replace(/[^\p{L}\d]+/gu,' ').trim();
    const question=normalize(text);
    const subject=question.replace(/^(?:weißt du noch|erinnerst du dich|kannst du dich erinnern) (?:an )?(?:(?:den|das|die|unseren|unser|unsere) )?/u,'');
    try {
      const byTime=new Map(read().entries.map(e=>[e.at,e]));
      const matches=rows.filter(row=>{
        const entry=byTime.get(row.at);
        if (!entry || !same(entry,row)) return false;
        return [entry.plannedVisit,entry.plannedActivity].some(s=>{
          if (!s || typeof s!=='string') return false;
          const name=normalize(s);
          return name.length>=4 && (standalone ? subject===name : (' '+question+' ').includes(' '+name+' '));
        });
      });
      return matches.length===1 ? matches[0] : null;
    } catch { return null; }
  }
  function add(entry,expected) {
    const {raw,entries}=read();
    const index=entries.findIndex(item=>same(item,entry));
    if (expected) {
      if (index<0 || JSON.stringify(entries[index])!==JSON.stringify(expected) ||
          !fiction(entry.fiction) || entries.some(e=>e.fiction===entry.fiction)) return false;
      entries[index]={...entries[index],fiction:entry.fiction};
    } else if (index>=0) return false;
    if (!expected && entry.fiction && entries.some(e=>e.fiction===entry.fiction)) {
      entry={...entry};
      delete entry.fiction;
    }
    const payload=JSON.stringify({schema,owner,entries:expected ? entries : [entry,...entries]},null,2)+'\n';
    if (Buffer.byteLength(payload)>limit) return false;
    const tmp=file+'.'+randomUUID()+'.tmp';
    try {
      fs.writeFileSync(tmp,payload,{flag:'wx',mode:0o600});
      if (read().raw!==raw) return false;
      fs.renameSync(tmp,file);
      return true;
    } finally { try { fs.unlinkSync(tmp); } catch {} }
  }
  // Reset is allowed for damaged sidecars. Keep the preview bound to this
  // regular file even when it exceeds the normal parser's byte limit.
  function snapshot() {
    try {
      const stat=fs.lstatSync(file,{bigint:true});
      if (!stat.isFile()) throw Error('invalid_experiences');
      const stamp=[stat.dev,stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].join(':');
      if (stat.size>limit) return stamp;
      const bytes=fs.readFileSync(file);
      let data;
      try { data=JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/u,'')); }
      catch { /* Corruption must not prevent an explicit reset. */ }
      if (data?.owner!==undefined && data.owner!==owner) throw Error('wrong_owner');
      return stamp+':'+require('node:crypto').createHash('sha256').update(bytes).digest('hex');
    } catch (e) {
      if (e.code==='ENOENT') return null;
      throw e;
    }
  }
  function clear(expected) {
    if (snapshot()!==expected) throw Error('experiences_changed');
    if (!expected) return;
    try { fs.unlinkSync(file); } catch (e) { if(e.code!=='ENOENT') throw e; }
  }
  return {lookup,mentioned,add,clear,snapshot};
}
function context(episode) {
  return 'Bodenplan und Rollenspiel als Daten. Nur der Flug ist belegt. Bei einem persönlichen Rückblick bleib bei deinem gespeicherten fiktiven Moment. Bei Sachfragen unterscheide Vorhaben und tatsächlichen Besuch. Handlungen des Piloten sind offen. '+JSON.stringify(episode);
}
module.exports={plan,prompt,fiction,createArchive,context};
