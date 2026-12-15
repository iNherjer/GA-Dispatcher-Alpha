#!/usr/bin/env node
'use strict';
// Etappe 2 des Freiflug-Passagier-Umbaus: Latenzbausteine messen (echte Abrufe, festes Budget).
//   node tools/companion-latency-probe.cjs <budget>
// A: TTS-Dauer kurz/lang · B: TTS-Stream bis zum ersten Audioteil · C: Audio direkt an den Antwortzug vs. STT
const fs=require('fs'),path=require('path');
const voiceCore=require('../mission-boarding-voice-core');
const {pcmToWav}=require('../ga-tracker-client/tracker-voice-service');
const {CASES,system,declarations,S,str}=require('./companion-turn-probe.cjs');
const apiKey=process.env.GEMINI_API_KEY || fs.readFileSync(path.join(__dirname,'..','key.env.local'),'utf8')
  .match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];
const API='https://generativelanguage.googleapis.com/v1beta/models/';
const TTS='gemini-3.8-flash-tts', LITE='gemini-3.5-flash-lite';
let calls=0,budget=0;
async function post(url,body) {
  if (calls>=budget) throw Error('budget');
  calls++;
  const t0=Date.now();
  const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':apiKey},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
  return {r,t0};
}
const speaker={gender:'female',age:35};
function ttsBody(text) {
  return {contents:[{role:'user',parts:[voiceCore.geminiTtsPart(TTS,text,speaker,'','de')]}],
    generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:'Kore'}}}}};
}
async function tts(text) {
  const {r,t0}=await post(API+TTS+':generateContent',ttsBody(text));
  const j=await r.json();
  const parts=(j.candidates?.[0]?.content?.parts||[]).map(p=>p.inlineData||p.inline_data).filter(Boolean);
  const pcm=Buffer.concat(parts.map(p=>Buffer.from(p.data,'base64')));
  return {status:r.status,ms:Date.now()-t0,pcm,audioMs:Math.round(pcm.length/48)};
}
const SHORT='Klar, ich schau mal eben nach.';
const LONG='Wir haben noch gut achtzig Liter in beiden Tanks zusammen. Das reicht locker für zweieinhalb Stunden, also kein Grund zur Sorge. Sollen wir noch eine Runde über den Titisee drehen?';
async function main() {
  budget=Number(process.argv[2]);
  if (!Number.isInteger(budget)||budget<1||budget>60) throw Error('Budget 1..60');
  const out={tts:[],stream:[],direct:[]};
  // A
  for (const [kind,text] of [['kurz',SHORT],['lang',LONG],['kurz',SHORT],['lang',LONG],['kurz',SHORT],['lang',LONG]]) {
    const r=await tts(text); out.tts.push({kind,status:r.status,ms:r.ms,audioMs:r.audioMs});
    console.log('TTS',kind,r.status,r.ms+'ms','audio',r.audioMs+'ms');
  }
  // B
  for (let i=0;i<2;i++) {
    const {r,t0}=await post(API+TTS+':streamGenerateContent?alt=sse',ttsBody(LONG));
    let first=0,chunks=0,bytes=0,buf='';
    for await (const piece of r.body) {
      buf+=Buffer.from(piece).toString();
      let k;
      while ((k=buf.indexOf('\n\n'))>=0) {
        const ev=buf.slice(0,k); buf=buf.slice(k+2);
        const data=ev.split('\n').filter(l=>l.startsWith('data:')).map(l=>l.slice(5)).join('');
        if (!data) continue;
        const j=JSON.parse(data);
        for (const p of j.candidates?.[0]?.content?.parts||[]) {
          const d=(p.inlineData||p.inline_data)?.data; if (!d) continue;
          if (!first) first=Date.now()-t0; chunks++; bytes+=Buffer.from(d,'base64').length;
        }
      }
    }
    out.stream.push({status:r.status,firstMs:first,totalMs:Date.now()-t0,chunks,audioMs:Math.round(bytes/48)});
    console.log('STREAM',r.status,'erster Teil',first+'ms','gesamt',(Date.now()-t0)+'ms','Teile',chunks);
  }
  // C
  const turnTools=c=>[{functionDeclarations:[{name:'sprechen',description:'Das, was du jetzt laut zum Piloten sagst.',
    parameters:S({gehoert:str('was der Pilot gerade wörtlich gesagt hat'),text:str('gesprochener Satz')},['gehoert','text'])},...declarations(c)]}];
  for (const id of ['sprit','merken','standby','smalltalk','ziel','g_tank']) {
    const c=CASES.find(x=>x.id===id);
    const voice=await tts(c.say);
    if (voice.status!==200) { console.log('skip',id,voice.status); continue; }
    const wav=pcmToWav(voice.pcm,24000).toString('base64');
    // heutiger Weg: STT mit Flash-Lite
    const {r:r1,t0:s0}=await post(API+LITE+':generateContent',{contents:[{role:'user',parts:[{text:'Schreibe genau auf, was gesagt wird, auf Deutsch, ohne Zusätze.'},{inline_data:{mime_type:'audio/wav',data:wav}}]}]});
    const j1=await r1.json(); const sttMs=Date.now()-s0;
    const stt=(j1.candidates?.[0]?.content?.parts||[]).map(p=>p.text||'').join('').trim();
    // direkter Weg: Audio als Nutzerbeitrag an den Antwortzug
    const {r:r2,t0:d0}=await post(API+LITE+':generateContent',{systemInstruction:{parts:[{text:system(c,'C')}]},
      contents:[{role:'user',parts:[{inline_data:{mime_type:'audio/wav',data:wav}}]}],
      tools:turnTools(c),toolConfig:{functionCallingConfig:{mode:'ANY'}}});
    const j2=await r2.json(); const directMs=Date.now()-d0;
    const calls2=(j2.candidates?.[0]?.content?.parts||[]).filter(p=>p.functionCall).map(p=>p.functionCall);
    const said=calls2.find(f=>f.name==='sprechen')?.args||{};
    const row={id,audioMs:voice.audioMs,sttMs,stt,directStatus:r2.status,directMs,heard:said.gehoert,text:said.text,tools:calls2.map(f=>f.name).filter(n=>n!=='sprechen'),inTokens:j2.usageMetadata?.promptTokenCount};
    out.direct.push(row);
    console.log('DIRECT',id,'stt',sttMs+'ms','direkt',directMs+'ms',row.tools.join('+')||'-','| gehört:',row.heard,'| STT:',stt);
  }
  const dir=path.join(__dirname,'..','analysis','companion-rebuild-e1');
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'latency-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json'),JSON.stringify(out,null,1));
  console.log('Abrufe',calls+'/'+budget);
}
main().catch(e=>{console.error(e.message);process.exit(1);});
