'use strict';
// Injected adapters provide text and playback for one recipient session.
// A preview row cannot be converted into a speaking opportunity.
const profiles=require('../pax-companion-profile-core');
const {classify}=require('./tracker-pax-guard-core');
const {createHash}=require('node:crypto');
const used=new WeakSet();

function signature(text) {
  const words=text.normalize('NFKC').toLocaleLowerCase('de').match(/[\p{L}\p{N}]+/gu) || [];
  const hash=s=>createHash('sha256').update(s).digest('hex');
  return {line:hash(words.join(' ')),words:new Set(words.filter(w=>w.length>=4).map(hash))};
}
function similar(a,b) {
  if (a.line===b.line) return true;
  let common=0;
  for (const word of a.words) if (b.words.has(word)) common++;
  return common>=3 && common/Math.max(a.words.size,b.words.size)>=0.7;
}

const labels={castle:'Burg',ruins:'Ruine',church:'Gotteshaus',tower:'Turm',airfield:'Flugplatz',
  lake:'See',river:'Fluss',peak:'Berggipfel'};
function promptFor(persona,time,hint,allowQuestion,poi) {
  const lake=poi?.region && require('./tracker-companion-destinations').namedLake(poi.region);
  const location=lake ? 'See '+lake : labels[poi?.kind];
  return [
    persona.baseContext,
    ...(poi ? [
      'Freiflug. Laut Karte in der Nähe: '+location+(lake || poi.target ? '. Sichtkontakt und Geschichte sind offen.' : '. Sichtkontakt, Name und Geschichte sind offen.'),
      ...(poi.target ? ['Gemeinsamer Ausflug im Zielgebiet. Geplanter Zielplatz als Kartendatum: '+JSON.stringify(poi.target)+'.']
        : poi.memory ? [require('./tracker-companion-experiences').context(poi.memory.episode)]
        : lake && !poi.onTrip ? ['Ein eigener Reisewunsch ist ein möglicher persönlicher Bezug.'] : []),
      ...(poi.history ? [require('./tracker-companion-places').hint(poi.history)] : []),
      ...(poi.interested ? ['Das Thema liegt dir persönlich.'] : [])
    ] : ['Freiflug. Ihr seid gerade in einen stabilen Reiseflug übergegangen.']),
    ...(time?['Ortszeit im Simulator: '+time+'.']:[]),
    ...(hint?['Passende Vorliebe des Piloten als Hintergrund: '+JSON.stringify(hint)]:[]),
    'Ein kurzer spontaner Gedanke in deiner Rolle auf Deutsch. Ohne natürlichen Anlass bleibt der Text leer.',
    poi ? 'Bleibe bei deiner persönlichen Reaktion auf diesen einen Kartenhinweis. Die Flugführung liegt beim Piloten.' :
      'Nur die genannten Flugdaten sind bekannt. Keine Behauptungen über die Umgebung, gemeinsame Vergangenheit, Bedienung oder Aktionen.',
    ...(allowQuestion?[]:['Als Aussage ohne Rückfrage.']),
    'Nur ein JSON-Objekt mit dem einzigen Feld text als Zeichenkette, höchstens 160 Zeichen.'
  ].join('\n');
}
function parse(raw,allowQuestion) {
  if (typeof raw!=='string' || raw.length>600) return null;
  let item;
  try { item=JSON.parse(raw); } catch { return null; }
  if (typeof item?.text!=='string' || Object.keys(item).length!==1) return null;
  const line=item.text.trim();
  if (!line) return '';
  if (line.length>160 || !/\p{L}/u.test(line) || /[\p{C}\[\]{}<>:]/u.test(line) ||
      classify(line)!=='ok') return null;
  if (line.includes('?') && (!allowQuestion || line.indexOf('?')!==line.length-1)) return null;
  return line;
}

function createInitiativeContent({profile,sessionId,policy,dialog,generate,playback,random=Math.random}) {
  const p=profiles.restore(profile);
  if (!sessionId || typeof sessionId!=='string') throw TypeError('missing_session');
  const persona=profiles.intercom({...p,address:''},{companionChat:true});
  const recent=[];
  let asked=false,recalled=false;
  async function run(token,poi) {
    if (!policy.valid(token,sessionId,p.id) || used.has(token)) return 'stale';
    used.add(token);
    const valid=()=>policy.valid(token,sessionId,p.id);
    let cancel;
    const stopped=new Promise(resolve=>{cancel=()=>resolve(null);});
    token.signal.addEventListener('abort',cancel,{once:true});
    const watchdog=setInterval(valid,250);
    try {
      if (!persona.behavior.initiative || dialog?.awaitingConfirmation()) return 'blocked';
      if (token.poiId!==poi?.id || (poi && !Object.hasOwn(labels,poi.kind))) return 'stale';
      const memory=()=>!poi && !recalled && p.contextualRecall && p.flightPreferences &&
        dialog?.cruiseHint(p.id,sessionId,token.time);
      const note=memory();
      const allowQuestion=!note && !asked && random()<persona.behavior.curiosity/10;
      const prompt=promptFor(persona,token.time,note?.hint,allowQuestion,poi);
      if (!valid()) return 'stale';
      const raw=await Promise.race([generate({prompt,signal:token.signal}),stopped]);
      if (!valid()) return 'cancelled';
      const text=parse(raw,allowQuestion);
      if (text===null) return 'invalid';
      if (!text) return 'silent';
      const sig=signature(text);
      if (recent.some(row=>similar(row,sig))) return 'repeated';
      if (dialog?.awaitingConfirmation() || (note && memory()?.hint!==note.hint)) return 'changed';
      clearInterval(watchdog);
      const done=await policy.play(token,text,(signal,effectId)=>
        playback({text,signal,effectId,privateAudio:!!note,...(poi ? {place:poi} : {})}));
      if (!done) return 'cancelled';
      recent.push(sig);
      if (recent.length>6) recent.shift();
      if (text.endsWith('?')) asked=true;
      if (note) { recalled=true;note.played(); }
      return 'played';
    } catch { return token.signal.aborted?'cancelled':'failed'; }
    finally {
      clearInterval(watchdog);
      token.signal.removeEventListener('abort',cancel);
      policy.cancel(token);
    }
  }
  return Object.freeze({run});
}
module.exports={createInitiativeContent,placeLabels:Object.freeze(labels)};
