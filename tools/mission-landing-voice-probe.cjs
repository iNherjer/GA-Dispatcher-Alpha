#!/usr/bin/env node
'use strict';
// Paket M6 (Umbauplan §26.14), Live-Probe: Landungskommentar je Rolle und Stufe, nur Text. Rollenkontext aus der echten
// passenger-voice.js. Harte Obergrenze 15 Abrufe über alle Läufe (Zähler in OUT). Gibt nie Schlüssel aus.
//   node tools/mission-landing-voice-probe.cjs zeigen [fall,...]             nur den Auftrag zeigen, kein Abruf
//   node tools/mission-landing-voice-probe.cjs lite|preview fall[,fall...]   je Fall ein Abruf
const fs=require('fs'),path=require('path'),vm=require('vm');
const core=require('../ga-tracker-client/tracker-mission-landing-voice-core.js');
const nauseaCore=require('../ga-tracker-client/tracker-pax-nausea-core.js');
const {observeFlightVoice}=require('../ga-tracker-client/tracker-flight-voice-core.js');
const boarding=require('../mission-boarding-voice-core.js');
const OUT=path.join(__dirname,'../analysis/mission-landing-voice-probe-20261223'),COUNT=path.join(OUT,'abrufe.txt'),LIMIT=15;
const MODELS={lite:'gemini-3.5-flash-lite',preview:'gemini-3-flash-preview'};
const pax=(name,role,roleProfile,taskDomain,personality)=>({name,role,roleProfile,taskDomain,personality,personalityLabel:personality});
const ROLES={
  pruefer:{pax:pax('Dr. Helga Brandt','Brückenprüferin','technical_inspector_v1','infrastructure_inspection','sachlich, genau'),start:'EDTW',dest:'Kinzigtalbrücke',story:'Sichtprüfung der Kinzigtalbrücke nach einem Hangrutsch.'},
  verein:{pax:pax('Uwe Lang','Vereinskollege','club_utility_v1','club_utility','trocken, gesellig'),start:'EDTW',dest:'EDTF',story:'Gemeinsamer Ausflug zum Sommerfest des Nachbarvereins.'},
  charter:{pax:pax('Dr. Sabine Vogt','Architektin','charter_professional_neutral_v1','charter_passenger','ruhig, verbindlich'),start:'EDTW',dest:'EDTL',story:'Flug zu einem Termin auf der Baustelle des neuen Museums.'},
  privat:{pax:pax('Mia Kern','Freundin','general_passenger_v1','private_outing','lebhaft, herzlich'),start:'EDTW',dest:'EDTL',story:'Ausflug zu einer Ausstellung und danach Kaffee am Platz.'},
  bush:{pax:pax('Tom Ried','Ranger','bush_pickup_guest_v1','bush_adventure','bodenständig, wortkarg'),start:'Waldstrip',dest:'EDTW',story:'Rückflug nach einer Woche an der Messstation im Wald.'}
};
const HINT='Nach der Landung: Sag, dass wir zum Vorfeld am Terminal rollen sollen; dort wartet ein Fahrer. Keine Verabschiedung, keine Flugzusammenfassung, keine detaillierte Objektliste.';
const CASES={
  pruefer_hart:['pruefer','hard'],pruefer_weich:['pruefer','soft'],verein_unsanft:['verein','firm'],verein_weich:['verein','soft'],verein_hart:['verein','hard'],
  charter_hart:['charter','hard'],charter_ordentlich:['charter','smooth',{roll:true}],privat_hart:['privat','hard',{roll:true}],privat_unbekannt:['privat','',{roll:true}],
  bush_uebel:['bush','soft',{sick:true}],bush_ordentlich:['bush','smooth'],verein_uebel:['verein','hard',{sick:true}]
};
// Ganze Web-Datei in einer Attrappe laden und nur _baseContext/_toneHint benutzen.
function contextOf(role) {
  const el=()=>new Proxy(function(){},{get:(_,k)=>k==='innerText'||k==='textContent'||k==='value'?'':k===Symbol.toPrimitive?()=>'':k==='length'?0:el(),apply:()=>null,set:()=>true});
  const mission={start:role.start,dest:role.dest,dist:42,story:role.story},store={getItem:()=>null,setItem(){},removeItem(){}};
  const w={addEventListener(){},removeEventListener(){},dispatchEvent(){},localStorage:store,sessionStorage:store,location:{search:'',href:'',hostname:''},navigator:{userAgent:'',language:'de'},
    document:{getElementById:id=>id==='mStory'?{innerText:role.story}:null,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},createElement:()=>el(),body:el(),head:el(),documentElement:el()},
    console:{log(){},warn(){},error(){},info(){},debug(){}},requestAnimationFrame:()=>0,MutationObserver:function(){return el();},setTimeout:()=>0,setInterval:()=>0,clearTimeout(){},clearInterval(){},fetch:()=>Promise.reject(Error('aus')),
    URL,URLSearchParams,AbortController,Audio:function(){return el();},currentMissionData:mission,CustomEvent:function(){},Event:function(){}};
  w.window=w; w.self=w; w.globalThis=w;
  vm.createContext(w); vm.runInContext(fs.readFileSync(path.join(__dirname,'../passenger-voice.js'),'utf8'),w,{filename:'passenger-voice.js'});
  w.activePassenger=role.pax; w.currentMissionData=mission;
  const base=vm.runInContext('_baseContext()',w),tone=vm.runInContext('_toneHint(true)',w);
  if (!base || !base.includes(role.pax.name)) throw Error('kein Rollenkontext');
  return {supported:true,mode:'passenger',baseContext:base,toneHint:tone,passenger:role.pax,hasAptArrivalRuntimePoint:true,afterLandingHint:HINT};
}
function promptOf(id) {
  const [who,stage,opt={}]=CASES[id],context=contextOf(ROLES[who]);
  const feeling=opt.sick?nauseaCore.feelingText({stage:'deutlich',value:60,episode:1},Date.now()):'';
  return opt.roll?observeFlightVoice(context,{},{now:1,flightData:{},landingRoll:{landing:core.rollFacts(stage,feeling)}}).effects[0].prompt:core.commentPrompt(context,stage,feeling);
}
(async()=>{
  const [mode,pick]=process.argv.slice(2),ids=pick?pick.split(','):Object.keys(CASES);
  if (mode==='zeigen') { for (const id of ids) console.log(`### ${id}\n${promptOf(id)}\n`); process.exit(0); }
  const model=MODELS[mode]; if (!model || !pick) throw Error('Aufruf: zeigen | lite|preview fall,...');
  fs.mkdirSync(OUT,{recursive:true});
  const apiKey=fs.readFileSync(path.join(__dirname,'../key.env.local'),'utf8').match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];
  let used=fs.existsSync(COUNT)?Number(fs.readFileSync(COUNT,'utf8')):0;
  if (used+ids.length>LIMIT) throw Error('budget');
  used+=ids.length; fs.writeFileSync(COUNT,String(used));
  await Promise.all(ids.map(async id=>{
    const prompt=promptOf(id),t0=Date.now(); let status='fehler',text='';
    try {
      const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{method:'POST',signal:AbortSignal.timeout(30000),headers:{'Content-Type':'application/json','x-goog-api-key':apiKey},
        body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:boarding.geminiTextGenerationConfig(model,false)})});
      status=r.status; text=((await r.json()).candidates?.[0]?.content?.parts||[]).map(p=>p.text||'').join('').trim();
    } catch(e) { status=e.name; }
    const row={fall:id,model,status,ms:Date.now()-t0,text};
    fs.appendFileSync(path.join(OUT,'antworten.jsonl'),JSON.stringify({at:new Date().toISOString(),...row,prompt})+'\n'); console.log(JSON.stringify(row));
  }));
  console.log('Abrufe gesamt',used+'/'+LIMIT); process.exit(0);
})().catch(e=>{ console.error(String(e.message)); process.exit(1); });
