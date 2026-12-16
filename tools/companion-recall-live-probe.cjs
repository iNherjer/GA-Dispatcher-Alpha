#!/usr/bin/env node
'use strict';
// Live-Probe Gedächtnis (Umbauplan Etappe 4, Sitzungen): echter Kern, echter Auszug und Rückblick.
// TTS ist ein Platzhalter, die Wiedergabe gilt als vollständig. Alles läuft in einem Temp-Ordner.
//   node tools/companion-recall-live-probe.cjs <budget>
const fs=require('fs'),os=require('os'),path=require('path');
const store=require('../pax-companion-store');
const {createCompanionCore}=require('../ga-tracker-client/tracker-companion-core');
const {createCompanionRecall}=require('../ga-tracker-client/tracker-companion-recall');
const apiKey=process.env.GEMINI_API_KEY || fs.readFileSync(path.join(__dirname,'..','key.env.local'),'utf8')
  .match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];
const budget=Number(process.argv[2]);
if (!Number.isInteger(budget)||budget<1||budget>20) { console.error('Budget 1..20'); process.exit(1); }
let calls=0;
const fake=()=>({ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{inlineData:{data:'AQIDBA==',mimeType:'audio/L16;rate=24000'}}]}}]})});
const fetchRemote=async(url,o)=>{
  const body=JSON.parse(o.body);
  if (body.generationConfig?.speechConfig) { spoken.push(String(body.contents[0].parts[0].text||'').slice(0,400)); return fake(); }
  if (++calls>budget) throw Error('budget');
  return fetch(url,o);
};
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'recall-probe-'));
const data=new Map([['ga_saved_id','probe']]);
const library=store.open({getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)});
const maren={...library.state.profiles[0],fileMemory:true,personalPreferences:true,flightPreferences:true,sharedFlights:true};
library.save(maren,{enabled:true});
const lines=[],spoken=[];
let clock=Date.now();
const now=()=>clock;
function flight() {
  const recall=createCompanionRecall({pilotId:'probe',directory,fetchRemote,apiKey,now,log:l=>lines.push(l)});
  const core=createCompanionCore({pilotId:'probe',missionActive:()=>false,report:l=>lines.push(l),recall,now,
    voice:{provider:'gemini',apiKey,fetchRemote},play:async()=>true});
  core.configure('probe',JSON.parse(JSON.stringify(library.selection())));
  return {core,recall};
}
const observe=(core,extra={})=>core.observe({observedAt:clock,lat:48.28,lon:8.43,hdg:200,onGround:false,gsKts:100,aglFt:2500,simPaused:false,inMenuOrMap:false,...extra});
async function say(core,recall,text,extra={}) {
  // Telemetrie läuft weiter wie im Sim (Lücken über 5 s beenden die Sitzung).
  for (let step=/^Ja\b/.test(text)?2:30;step>0;step--) { clock+=4000; observe(core,extra); }
  const before=lines.length;
  const r=await core.ask(core.state().sessionId,text,undefined,clock);
  const t0=Date.now();
  await recall.idle();
  const extractMs=Date.now()-t0;
  const mine=lines.slice(before);
  const ready=(mine.find(l=>l.includes('event=reply_ready'))||'').replace(/.*reply_ready ms=\d+ core=2 /,'');
  console.log(`\nPILOT: ${text}\n  ${r.ok?'ok':r.error} ${ready} auszug=${extractMs}ms`);
  for (const l of mine.filter(l=>/COMPANION_MEMORY/.test(l))) console.log('  '+l);
  if (spoken.length) console.log('  MAREN: '+spoken.pop());
}
const show=(recall,label)=>{const s=recall.snapshot();console.log(`\n== ${label}\n  Sitzung: ${JSON.stringify(s.session.map(r=>`${r.id} ${r.art}: ${r.text}`))}\n  Lang: ${JSON.stringify(s.long.map(r=>`${r.id} ${r.art}: ${r.text}`))}\n  Beziehung: ${JSON.stringify(s.relation)}`);};
// A: nur am Boden geredet, dann Sim beendet. B: Tracker abgewürgt, Neustart holt nach. C: erinnern, vergessen.
const A=['Ich bin übrigens Tierarzt in Rottweil.','Nächstes Wochenende will ich mit dir an den Bodensee.'];
const B=['Meine Frau heißt Sabine und fliegt nicht gern mit.','Erzähl mir nächstes Mal was über den Feldberg.'];
const C=['Weißt du noch, was ich am Wochenende vorhabe?','Vergiss bitte, wie meine Frau heißt.'];
const ground={onGround:true,gsKts:0,aglFt:0};
if (process.env.PROBE_MINI) { A.splice(1); B.splice(0); C.splice(0,C.length,'Vergiss bitte, was ich beruflich mache.'); }
(async()=>{
  let {core,recall}=flight();
  await recall.loaded();
  console.log('\n### A: Boden, dann Sim beendet');
  for (const text of A) await say(core,recall,text,ground);
  core.disconnect();
  await recall.idle();
  show(recall,'Nach Sim-Ende');
  ({core,recall}=flight());
  await recall.loaded();
  console.log('\n### B: Gespräch, dann Tracker abgewürgt');
  for (const text of B) await say(core,recall,text,ground);
  show(recall,'Vor dem Abwürgen');
  ({core,recall}=flight());
  await recall.loaded();
  for (const l of lines.filter(l=>/event=(recap|load)/.test(l)).slice(-2)) console.log('  '+l);
  show(recall,'Nach Neustart');
  console.log('\n### C: erinnern und vergessen');
  for (const text of C) await say(core,recall,text,ground);
  show(recall,'Ende');
  console.log('\nAbrufe',calls+'/'+budget);
  fs.rmSync(directory,{recursive:true,force:true});
  process.exit(0);
})();
