#!/usr/bin/env node
'use strict';
// Paket M3 (Umbauplan §26.13), Live-Messung: Zeit bis zum ersten Ton einer Pax-Antwort am Stück und gestreamt, gleiche
// Sätze, gleiche Stimme. Harte Obergrenze 15 Abrufe über alle Läufe (Zähler in OUT). Gibt nie Schlüssel aus.
//   node tools/mission-intercom-m3-probe.cjs vergleich [satz,...]   je Satz ein Abruf am Stück und einer als Stream
//   node tools/mission-intercom-m3-probe.cjs stueck [satz,...]      nur am Stück
//   node tools/mission-intercom-m3-probe.cjs dienst [satz,...]      je Satz ein Abruf durch den echten Voice-Service samt Abspielen
const fs=require('fs'),path=require('path'),T='../ga-tracker-client/';
const {createTrackerVoiceService,wavDurationMs}=require(T+'tracker-voice-service.js');
const {streamSpeech}=require(T+'tracker-companion-speech-stream.js');
const OUT=path.join(__dirname,'../analysis/mission-intercom-m3-probe-20261223'),COUNT=path.join(OUT,'abrufe.txt'),LIMIT=15;
fs.mkdirSync(OUT,{recursive:true});
const apiKey=fs.readFileSync(path.join(__dirname,'../key.env.local'),'utf8').match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];
let used=fs.existsSync(COUNT)?Number(fs.readFileSync(COUNT,'utf8')):0;
let lastFetch=0; // Beginn des letzten Abrufs: Fester englischer Text wird vor der Sprache erst übersetzt (eigener Abruf).
const fetchRemote=(url,o)=>{ lastFetch=Date.now(); if (used>=LIMIT) throw Error('budget'); fs.writeFileSync(COUNT,String(++used)); return fetch(url,o); };
const speaker={name:'Karin',gender:'female',age:52,roleProfile:'photographer'};
const TEXTS={
  kurz:'Ja, alles gut hier hinten.',
  mittel:'Das müsste Wolfach sein, da unten rechts am Fluss. Sieht von hier oben richtig hübsch aus.',
  lang:'Wir haben den ersten Teil geschafft, jetzt fehlt noch der Überflug am Steinbruch. Die Ausrüstung liegt gut, da ist nichts verrutscht. Wenn du mich fragst, passt das mit dem Licht noch eine ganze Weile.',
  english:'That should be Wolfach down there on the right, next to the river. It looks lovely from up here.'
};
const lang=id=>id==='english'?'en':'de',sleep=ms=>new Promise(r=>setTimeout(r,ms));
const save=row=>{ fs.appendFileSync(path.join(OUT,'messung.jsonl'),JSON.stringify({at:new Date().toISOString(),...row})+'\n'); console.log(JSON.stringify(row)); };
const base=id=>({effectId:'probe:'+id,kind:'pax_query',text:TEXTS[id],language:lang(id),speaker,paxMenuRequest:true,synthesizeAudio:true});
async function whole(id) {
  const service=createTrackerVoiceService({provider:'gemini',apiKey,fetchRemote,audioCueDirectory:false,log:()=>{}}),t0=Date.now();
  service.request(base(id));
  const job=await service.wait('probe:'+id);
  save({art:'stueck',satz:id,status:job.status,voice:job.voiceName,firstMs:Date.now()-t0,nurSpracheMs:Date.now()-lastFetch,audioS:+((job.audioAvailable?wavDurationMs(service.getAudio('probe:'+id).body):0)/1000).toFixed(2)});
}
async function streamed(id) {
  const t0=Date.now(),parts=[];
  for (let part=await streamSpeech({fetchRemote,apiKey,text:TEXTS[id],speaker,voiceName:'',language:lang(id)}).first;part;part=await part.rest)
    parts.push({ms:Date.now()-t0,s:+(wavDurationMs(part.body)/1000).toFixed(2)});
  // Vorsprung: wie lange vor dem Ende des vorigen Teils der nächste bereitlag (negativ = Lücke).
  let end=parts[0]?.ms; const lead=parts.slice(1).map((p,i)=>{ end=Math.max(end,parts[i].ms)+parts[i].s*1000; return Math.round(end-p.ms); });
  save({art:'stream',satz:id,firstMs:parts[0]?.ms??null,parts,vorsprungMs:lead});
}
async function through(id) {
  const lines=[],service=createTrackerVoiceService({provider:'gemini',apiKey,fetchRemote,audioCueDirectory:false,streamSpeech,log:l=>lines.push(l)}),t0=Date.now();
  service.request({...base(id),streamAudio:true});
  const job=await service.wait('probe:'+id),firstMs=Date.now()-t0,done=service.waitForPlayback('probe:'+id,{timeoutMs:60000});
  let finished=null,ends=[]; done.then(r=>{finished=r;});
  while (!finished) {
    const next=service.getNextPlayback('probe-player');
    if (!next) { await sleep(20); continue; }
    if (!service.claimPlayback({effectId:next.effectId,clientId:'probe-player'}).claimed) { await sleep(20); continue; }
    const begin=Date.now(); await sleep(wavDurationMs(service.getAudio(next.effectId).body));
    ends.push({beginMs:begin-t0,endMs:Date.now()-t0});
    service.releasePlayback({effectId:next.effectId,clientId:'probe-player',completed:true});
    await sleep(0);
  }
  save({art:'dienst',satz:id,status:job.status,firstMs,ergebnis:finished.status,teile:ends,lueckenMs:ends.slice(1).map((e,i)=>e.beginMs-ends[i].endMs),log:lines.filter(l=>/TTS/.test(l))});
}
(async()=>{
  const [mode,pick]=process.argv.slice(2),ids=pick?pick.split(','):Object.keys(TEXTS);
  for (const id of ids) { if (mode==='vergleich') { await whole(id); await streamed(id); } else if (mode==='stueck') await whole(id);
    else if (mode==='dienst') await through(id); }
  console.log('Abrufe gesamt',used+'/'+LIMIT); process.exit(0);
})();
