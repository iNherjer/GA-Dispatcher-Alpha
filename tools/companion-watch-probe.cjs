#!/usr/bin/env node
'use strict';
// Gegenprobe zu Umbauplan §26.12: Löst der Freiflug-Passagier laufende Bitten (Ausschau, Tank, Höhe) wirklich aus?
// Echter Kern, echter Prompt und echter Werkzeugkasten in der Luft; je Satz ein frischer Kern und nur der erste Abruf.
// Teilt sich den Zähler und die Obergrenze mit mission-intercom-m1-probe.cjs.   OFFLINE=1 zeigt nur das Angebot.
const fs=require('fs'),path=require('path'),T='../ga-tracker-client/';
const store=require('../pax-companion-store');
const {createCompanionCore}=require(T+'tracker-companion-core');
const {createCompanionToolbox}=require(T+'tracker-companion-toolbox');
const OUT=path.join(__dirname,'../analysis/mission-intercom-m1b-probe-20261223'),COUNT=path.join(OUT,'abrufe.txt'),LIMIT=60;
fs.mkdirSync(OUT,{recursive:true});
let used=fs.existsSync(COUNT)?Number(fs.readFileSync(COUNT,'utf8')):0;
const apiKey=process.env.OFFLINE?'x':fs.readFileSync(path.join(__dirname,'../key.env.local'),'utf8').match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];
const TURNS=process.argv.length>2?process.argv.slice(2):['Halt mal die Augen offen nach anderen Fliegern.','Kannst du mit auf Verkehr achten?',
  'Meld dich, wenn du ein anderes Flugzeug siehst.','Sag mir Bescheid, wenn wir unter zehn Gallonen sind.','Pass mal auf, dass ich auf viereinhalbtausend Fuß bleibe.'];
const json=data=>({ok:true,status:200,json:async()=>data});
(async()=>{
  for (const say of TURNS) {
    const data=new Map([['ga_saved_id','probe']]),lines=[];
    const library=store.open({getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}),maren=library.state.profiles[0];
    library.save(maren,{enabled:true});
    let sent=0,offered=[],parts=null;
    const toolbox=createCompanionToolbox({radioList:()=>null,tuneRadio:async()=>({ok:true}),fetchRemote:async()=>{throw Error('gesperrt');},log:l=>lines.push(l)});
    const core=createCompanionCore({pilotId:'probe',missionActive:()=>false,report:l=>lines.push(l),toolbox,play:async()=>true,
      voice:{provider:'gemini',apiKey,fetchRemote:async(url,o)=>{
        const body=JSON.parse(o.body);
        if (body.generationConfig?.speechConfig) return json({candidates:[{content:{parts:[{inlineData:{data:'AQIDBA==',mimeType:'audio/L16;rate=24000'}}]}}]});
        if (sent++) throw Error('nur erster Schritt');
        offered=body.tools[0].functionDeclarations.map(d=>d.name).filter(n=>n!=='sprechen');
        if (offered.length<6) throw Error('ohne Werkzeuge');
        if (process.env.OFFLINE) { parts=[]; return json({candidates:[{content:{parts:[{functionCall:{name:'sprechen',args:{text:'Test.'}}}]}}]}); }
        if (used>=LIMIT) throw Error('budget');
        fs.writeFileSync(COUNT,String(++used));
        const response=await fetch(url,o),answer=await response.json();
        parts=answer.candidates?.[0]?.content?.parts||[];
        return {ok:response.ok,status:response.status,json:async()=>answer};
      }}});
    core.configure('probe',JSON.parse(JSON.stringify(library.selection())));
    core.observe({observedAt:Date.now(),lat:48.30,lon:8.22,hdg:250,onGround:false,gsKts:100,aglFt:3100,altFt:4500,indicatedAltFt:4500,simPaused:false,inMenuOrMap:false,
      fuelWeightLbs:186,fuelTotalGallons:31,fuelWeightPerGallonLbs:6,fuelCapacityGal:53,windKts:7,windDeg:260,tempC:9,visKm:30,traffic:()=>({contacts:[],alerting:[]})});
    const r=await core.ask(core.state().sessionId,say,undefined,Date.now());
    const calls=(parts||[]).filter(p=>p.functionCall).map(p=>`${p.functionCall.name}${JSON.stringify(p.functionCall.args||{})}`);
    if (!process.env.OFFLINE) fs.appendFileSync(path.join(OUT,'maren.jsonl'),JSON.stringify({say,calls,offered:offered.length})+'\n');
    console.log(`P: ${say}\n   ${calls.join(' | ')||(r.error||'offline')}   angebot=${offered.length}${process.env.OFFLINE?' '+offered.join(' '):''}`);
  }
  console.log('Abrufe gesamt',used+'/'+LIMIT); process.exit(0);
})();
