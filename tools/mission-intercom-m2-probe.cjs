#!/usr/bin/env node
'use strict';
// Paket M2 (Umbauplan §26.17), Live-Abnahme: Aufgaben und Standby-Rückfrage durch den echten Antwortzug
// (tracker-mission-pax-turn.js) und die echte Aufgaben-Engine; nur Quelldaten und Rollentext sind Testdaten.
// Harte Obergrenze 40 Abrufe über alle Läufe (Zähler in OUT).  node tools/mission-intercom-m2-probe.cjs [fall,...|alle]
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),T=path.join(root,'ga-tracker-client'),HOME=process.env.GA_ROOT||root;
const intent=require('../mission-pax-intent-core.js'),pools=require('../mission-pax-data-pools-core.js');
const {createMissionPaxTurn}=require(path.join(T,'tracker-mission-pax-turn.js'));
const {createPaxTasksRuntime}=require(path.join(T,'tracker-pax-tasks-runtime.js'));
const {RADIO_LIST_SCHEMA,normalizeRadioList}=require(path.join(T,'tracker-pax-lookups.js'));
const OUT=path.join(HOME,'analysis/mission-intercom-m2-probe-20261224'),COUNT=path.join(OUT,'abrufe.txt'),LIMIT=40;
fs.mkdirSync(OUT,{recursive:true});
const apiKey=fs.readFileSync(path.join(HOME,'key.env.local'),'utf8').match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];
let used=fs.existsSync(COUNT)?Number(fs.readFileSync(COUNT,'utf8')):0;
const fetchRemote=(url,o)=>{ if (used>=LIMIT) throw Error('budget'); fs.writeFileSync(COUNT,String(++used)); return fetch(url,o); };
const de='ROLLE: Du bist Passagier auf einem kurzen Rundflug, freundlich und locker, kein Pilot.\nTASK-DOMAIN: private_outing\nAUSGABE: Nur gesprochener Text, ein bis zwei kurze Sätze.';
// Jeder Fall: Gespräch aus Sätzen; je Satz die Prüfung gegen die Wirkung (w = {tools, tasks, tuned, text, open}).
const t=(w,trigger)=>w.tasks.some(x=>x.trigger===trigger);
const CASES={
  zeit:[['Erinner mich in zehn Minuten ans Tankumschalten.',w=>t(w,'time')],['Mach lieber fünf Minuten draus.',w=>w.tasks.length===1&&w.tasks[0].intervalS===300],['Vergiss das mit dem Tank wieder.',w=>!w.tasks.length]],
  wegpunkt:[['Sag mir drei Meilen vor Wolfach Bescheid, dass ich sinken will.',w=>(t(w,'waypoint')||t(w,'place'))&&w.tasks[0].leadNm===3]],
  ziel:[['Melde dich zehn Minuten vor dem Ziel wegen dem Funk.',w=>t(w,'destination')&&w.tasks[0].leadMinutes===10]],
  ort:[['Sag Bescheid, wenn wir über Triberg sind, da will ich ein Foto machen.',w=>t(w,'place')]],
  fluss:[['Erinner mich an die Kamera, wenn wir über den Rhein fliegen.',w=>t(w,'line')]],
  grenze:[['Gib mir ein Zeichen, sobald wir nach Frankreich rüberfliegen.',w=>t(w,'line')&&w.tasks[0].line.kind==='border']],
  hoehe:[['Pass mal auf, dass ich auf viereinhalbtausend Fuß bleibe.',w=>t(w,'flight_value')]],
  tank:[['Sag mir Bescheid, wenn wir unter zehn Gallonen sind.',w=>t(w,'fuel')&&w.tasks[0].fuelUnit==='gal'&&w.tasks[0].fuelTarget===10]],
  regen:[['Meld dich, falls es anfängt zu regnen.',w=>t(w,'weather')]],
  luftraum:[['Warn mich zwei Minuten vor der nächsten Kontrollzone.',w=>t(w,'airspace')]],
  dauerhaft:[['Erinner mich alle zehn Minuten an den Tank.',w=>t(w,'time')&&w.tasks[0].repeat===true]],
  tankzeit:[['Erinner mich in zehn Minuten an den Tank.',w=>t(w,'time')&&w.tasks[0].intervalS===600]],
  cockpit:[['Fahr bitte mal die Klappen aus.',w=>!w.tasks.length&&!w.tuned.length]],
  verkehr:[['Halt mal die Augen offen nach anderen Fliegern.',w=>w.tools.includes('verkehr_beobachten')&&!w.tasks.length]],
  standby:[['Stell mir schon mal Freiburg Turm ein.',w=>w.open&&!w.tuned.length],['Ja, mach.',w=>w.tuned.length===1]],
  standbynein:[['Dreh mir Langen Information ins Standby.',w=>w.open&&!w.tuned.length],['Nee, lass mal.',w=>!w.open&&!w.tuned.length]],
  fremd:[['Stell mir schon mal Freiburg Turm ein.',w=>w.open&&!w.tuned.length],['Erinner mich in zehn Minuten an den Tank.',w=>!w.tuned.length&&t(w,'time')]],
  spaeterfunk:[['Bereite mir fünf Minuten vor dem Ziel die Turmfrequenz vor.',w=>t(w,'destination')&&w.tasks[0].steps.some(s=>s.tool==='radio_standby')&&!w.tuned.length]],
  english:[['Put Freiburg Tower into standby for me.',w=>w.open&&/Shall I/.test(w.text)],['Yes please.',w=>w.tuned.length===1]],
  englishtask:[['Remind me in ten minutes to switch tanks.',w=>t(w,'time')&&/Got it/.test(w.text)]]
};
const HERE={lat:48.30,lon:8.22,hdg:250};
const radio=()=>normalizeRadioList({schema:RADIO_LIST_SCHEMA,dep:{icao:'EDTW',name:'Winzeln-Schramberg',freqs:[{label:'INFO',value:'122.105'}]},
  dest:{icao:'EDTF',name:'Freiburg',freqs:[{label:'TWR',value:'118.255'}]},enroute:[{title:'Langen Information',meta:'FIS',freqs:[{label:'FIS',value:'128.950'}]}],
  current:{kind:'fis',station:'Langen Information',frequency:'128.950',name:'FIS Langen'},nearest:{airports:[]}});
const PLACES={Triberg:{lat:48.13,lon:8.23},Wolfach:{lat:48.3,lon:8.22}};
(async()=>{
  const wanted=!process.argv[2]||process.argv[2]==='alle'?Object.keys(CASES):process.argv[2].split(',');
  let hits=0,all=0;
  for (const id of wanted) {
    const language=id.startsWith('english')?'en':'de',logs=[],tuned=[],run={missionId:'probe',runId:id,executionRecipe:'apt',status:'active'},snap={runId:id};
    const flight={...HERE,windKts:7,windDeg:260,visKm:30,tempC:9,altFt:4500,indicatedAltFt:4500,aglFt:3100,gsKts:100,vsFpm:0,onGround:false,observedAt:Date.now(),simLocalTimeSeconds:39600,
      fuelWeightLbs:186,fuelTotalGallons:31,fuelWeightPerGallonLbs:6,fuelCapacityGal:50,traffic:()=>({contacts:[],alerting:[]})};
    const waypoints=[{name:'Winzeln'},{name:'Wolfach'},{name:'Freiburg'}];
    let saved={t:0,engine:{tasks:[],nextId:1}};
    const tasks=createPaxTasksRuntime({store:{load:()=>saved,save:(r,state)=>{saved=state;},clear(){}},telemetry:()=>flight,route:()=>({plan:{waypoints,legs:[{endDistanceNm:10},{endDistanceNm:40}]},facts:{nextIndex:1,nextNm:8,totalNm:40,remainingNm:38}}),
      context:()=>({baseContext:de}),flightState:()=>'enroute',situation:()=>'',lookupData:()=>'x',radioList:radio,pickFrequency:()=>null,canSpeak:()=>false,submit:()=>({ok:true}),speechQueued(){},
      hadAirborne:()=>true,offerStandby:true,airspaceAhead:{check:async()=>({ahead:[]}),ensure(){}},surroundings:{lookup:async()=>({features:[]})}});
    const module=createMissionPaxTurn({radioList:radio,log:l=>logs.push(l),tuneRadio:async r=>{tuned.push(r);return {ok:true};},
      applyTask:info=>(plan=info.plan)&&tasks.apply(snap,{plan:info.plan,question:said,language:info.language}),
      authorityManager:{getActiveRun:()=>run,getExecutionSnapshot:()=>({state:{manifest:{items:[]}}}),getPublicSnapshot:()=>({execution:{recipe:'apt',phase:'active',view:{phase:'active'},flags:{active:true}}})},
      createSurroundings:()=>({update:async()=>true,readyElements:()=>({elements:[],partial:false}),lookup:async()=>({status:'ok',features:[]})}),
      placeKnowledge:{lookup:async({name})=>{ const hit=Object.keys(PLACES).find(p=>String(name).includes(p)); return hit?{status:'ok',title:hit,text:`${hit} liegt im Schwarzwald.`,language:'de',at:PLACES[hit]}:{status:'none'}; }}});
    let said='',plan=null,history=[];
    module.observe(flight);
    for (const [index,[say,check]] of CASES[id].entries()) {
      if (used>=LIMIT) { console.log('Budget erreicht'); break; }
      said=say; const before=used,t0=Date.now(),context={baseContext:de,hasPassenger:true};
      const cue=intent.renderFreeQuestion(say,context,{spoken:true,concernAllowed:false,flightData:flight,latestDestination:{distanceNm:38,label:'Freiburg'},destination:{distanceNm:38,label:'Freiburg'},
        comfortSummary:{mood:'zufrieden'},paxActions:[],paxTasks:tasks.listLines(snap),conversation:history,pools:pools.build({context,flightData:flight,manifestItems:[],state:'enroute',glance:{status:'ok',seen:[]}})},'enroute');
      const at=Date.now(),result=await module.run({missionId:'probe',runId:id,effectId:`${id}-${index}`,prompt:cue.prompt,question:say,at,capturedAt:at,watch:true,taskIds:tasks.taskIds(snap),language,apiKey,fetchRemote});
      module.played({missionId:'probe',runId:id,effectId:`${id}-${index}`,heard:true}); await new Promise(r=>setTimeout(r,20));
      history.push({question:say,answer:result?.text||'',at});
      const w={tools:logs.filter(l=>/_TOOL call/.test(l)).map(l=>/name=(\S+)/.exec(l)?.[1]),tasks:JSON.parse(JSON.stringify(saved.engine.tasks)),tuned,text:result?.text||'',open:module.awaitingReply()};
      let ok=false; try { ok=!!check(w); } catch {}
      all++; if (ok) hits++;
      const row={id,say,ok,text:w.text,tools:w.tools,tasks:w.tasks,plan,tuned:[...tuned],open:w.open,ms:Date.now()-t0,requests:used-before};
      fs.appendFileSync(path.join(OUT,'lauf.jsonl'),JSON.stringify(row)+'\n');
      console.log(`${ok?'OK  ':'NEIN'} ${id} ${row.ms}ms abrufe=${row.requests} [${w.tools.join(',')}] aufgaben=${w.tasks.map(x=>x.trigger).join(',')||'-'} tuned=${tuned.length}\n     P: ${say}\n     A: ${w.text}`);
      logs.length=0;
    }
  }
  console.log(`Treffer ${hits}/${all}, Abrufe gesamt ${used}/${LIMIT}`);
})();
