#!/usr/bin/env node
'use strict';
// Live-Probe des neuen Gesprächskerns (Umbauplan Etappe 2a/3): echte Antwortzüge mit dem echten
// Werkzeugkasten auf Testdaten (am Boden in Freiburg), TTS als Platzhalter, Funkgerät nur aufgezeichnet.
//   node tools/companion-core-live-probe.cjs <budget>
const fs=require('fs'),path=require('path');
const store=require('../pax-companion-store');
const {createCompanionCore}=require('../ga-tracker-client/tracker-companion-core');
const {createCompanionToolbox}=require('../ga-tracker-client/tracker-companion-toolbox');
const {normalizeRadioList}=require('../ga-tracker-client/tracker-pax-lookups');
const apiKey=process.env.GEMINI_API_KEY || fs.readFileSync(path.join(__dirname,'..','key.env.local'),'utf8')
  .match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];
const budget=Number(process.argv[2]);
if (!Number.isInteger(budget)||budget<1||budget>40) { console.error('Budget 1..40'); process.exit(1); }
const PLACES=['Was ist das da rechts für eine Stadt?','Erzähl mir ein bisschen mehr über die Stadt.','Und der Berg hinten rechts, was ist das für einer?','Wie hoch ist der eigentlich?',
  'Weißt du, seit wann es das Freiburger Münster gibt?','Kennst du den Kaiserstuhl?','Wer hat eigentlich Atlantis gegründet?','Wie geht\'s dir heute?','Was weißt du über die Burg Hohenzollern?'];
let calls=0;
const fake=()=>({ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{inlineData:{data:'AQIDBA==',mimeType:'audio/L16;rate=24000'}}]}}]})});
const data=new Map([['ga_saved_id','probe']]);
const library=store.open({getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)});
const maren=library.state.profiles[0];
library.save(maren,{enabled:true});
// Freiflug ohne Route (Standard, wie im Feldtest v715); PROBE_ROUTE=1 nimmt die Routenliste.
const FREE={schema:'ga.radio-list.v1',generatedAt:Date.now(),dep:null,dest:null,enroute:[],airports:[],navaids:[],waypoints:[],
  current:{kind:'fis',frequency:'128.950',station:'LANGEN INFORMATION',name:'FIS LANGEN',at:Date.now()},
  nearby:{stations:[{name:'LANGEN [FIS]',inside:true,distNm:0,freqs:[{label:'INFO',value:'128.950',station:'LANGEN INFORMATION'}]},
    {name:'FREIBURG [CTR]',inside:true,distNm:0,freqs:[{label:'TWR',value:'118.255',station:'FREIBURG TOWER'}]}],
    airports:[{icao:'EDTW',name:'Winzeln-Schramberg',distNm:0,freqs:[{label:'Information',value:'122.105'}]},
      {icao:'EDTF',name:'Freiburg',distNm:24.5,freqs:[{label:'Turm',value:'118.255'},{label:'ATIS',value:'129.075'}]},
      {icao:'EDSZ',name:'Rottweil-Zepfenhan',distNm:7.9,freqs:[{label:'Information',value:'123.505'}]}]},
  nearest:{at:Date.now(),airports:[{icao:'EDTW',name:'Winzeln-Schramberg',kind:'Sonderlandeplatz',lat:48.2792,lon:8.4283,runways:[{designator:'05/23',meters:1240,surface:'Asphalt'}],frequency:{label:'Information',value:'122.105'}}]}};
const ROUTE={schema:'ga.radio-list.v1',generatedAt:Date.now(),
  current:{kind:'fis',frequency:'119.155',station:'LANGEN INFORMATION',name:'FIS Langen',at:Date.now()},
  dep:{icao:'EDTF',name:'Freiburg',freqs:[{label:'TWR',value:'118.255'},{label:'ATIS',value:'129.075'}]},
  enroute:[{title:'Langen Information',meta:'FIS',freqs:[{label:'INFO',value:'119.155'}]}],
  airports:[{icao:'EDSB',name:'Karlsruhe/Baden-Baden',freqs:[{label:'TWR',value:'124.500'}],routeDistNm:22}],navaids:[],waypoints:[],
  nearest:{at:Date.now(),airports:[
    {icao:'EDTF',name:'Freiburg',kind:'Verkehrslandeplatz',lat:48.0225,lon:7.8325,runways:[{designator:'16/34',meters:1400,surface:'Asphalt'}],frequency:{label:'TWR',value:'118.255'}},
    {icao:'EDTB',name:'Baden-Baden',kind:'Sonderlandeplatz',lat:47.79,lon:7.62,runways:[{designator:'01/19',meters:700,surface:'Gras'}]},
    {icao:'LFSB',name:'Basel-Mulhouse',kind:'Flughafen',lat:47.59,lon:7.53,runways:[{designator:'15/33',meters:3900,surface:'Asphalt'}],frequency:{label:'TWR',value:'118.300'}}]}};
const tuned=[];
const toolbox=createCompanionToolbox({
  radioList:()=>normalizeRadioList(process.env.PROBE_ROUTE?ROUTE:FREE,Date.now()),
  tuneRadio:async p=>{tuned.push(p);return {ok:true};},
  createSurroundings:()=>({lookup:async()=>({status:'ok',features:[
    {kind:'mountain',unique:true,label:'Berg',name:'Schauinsland',distanceNm:6.2,side:'hinten rechts',at:{lat:47.911,lon:7.898}},
    {kind:'place',unique:false,label:'Ort',name:'Freiburg im Breisgau',distanceNm:1.4,side:'rechts',at:{lat:47.995,lon:7.85}},
    {kind:'airfield',unique:true,label:'Flugplatz',name:'Flugplatz Freiburg',distanceNm:0.1,side:'fast unter uns'}]})}),
  // Ortswissen (Etappe 5): echtes Wikipedia, kein Gemini-Budget.
  placeKnowledge:require('../ga-tracker-client/tracker-place-knowledge').createPlaceKnowledge({fetchRemote:globalThis.fetch,log:l=>lines.push(l)}),
  fetchRemote:globalThis.fetch,
  log:l=>lines.push(l)
});
const lines=[],spokenTexts=[];
const core=createCompanionCore({pilotId:'probe',missionActive:()=>false,report:l=>lines.push(l),toolbox,
  voice:{provider:'gemini',apiKey,fetchRemote:async(url,o)=>{
    const body=JSON.parse(o.body);
    if (body.generationConfig?.speechConfig) { spokenTexts.push(JSON.stringify(body.contents[0].parts[0].text||'').slice(0,400)); return fake(); }
    if (++calls>budget) throw Error('budget');
    return fetch(url,o);
  }},
  play:async()=>true});
core.configure('probe',JSON.parse(JSON.stringify(library.selection())));
const AIR=!!process.env.PROBE_AIR;
const observe=()=>core.observe({observedAt:Date.now(),lat:AIR?48.03:process.env.PROBE_ROUTE?48.0221:48.2792,lon:AIR?7.80:process.env.PROBE_ROUTE?7.8330:8.4283,hdg:AIR?90:340,onGround:!AIR,gsKts:AIR?100:0,aglFt:AIR?3000:null,altFt:AIR?4000:800,simPaused:false,inMenuOrMap:false,
  fuelWeightLbs:228,fuelCapacityGal:53,fuelLeftGal:19,fuelRightGal:19,fuelLeftCapacityGal:26.5,fuelRightCapacityGal:26.5,
  windKts:7,windDeg:252,tempC:9.6,visKm:30,precipLabel:'kein Niederschlag'});
const TURNS=(process.argv[3]?process.argv.slice(3):process.env.PROBE_PLACES?PLACES:[
  'Hallo Maren, na, wie geht\'s dir?','Wie viel Sprit haben wir drin?','Wo ist der nächste Flugplatz von hier?',
  'Welche Frequenzen gibt\'s hier in der Nähe?','Wie ist das Wetter gerade?','Was siehst du da draußen?',
  'Dreh mir mal den Turm ins Standby.','Ja, mach.',
  'Dreh mir Langen Information ins Standby.','Ach nee, doch lieber den Turm.','Ja.',
  'Dreh mir die Info ins Standby.','Schönes Wetter heute, oder?','Ja, mach mal.',
  'Merk dir, dass ich meinen Kaffee schwarz trinke.','Erinner mich in fünf Minuten an den Motorcheck.',
  'Mein Auto hat auch immer einen leeren Tank.','Funk ist schon lustig, was die alle so reden.']);
(async()=>{
  for (const text of TURNS) {
    observe();
    const before=lines.length,t0=Date.now(),tunedBefore=tuned.length;
    const r=await core.ask(core.state().sessionId,text,undefined,Date.now());
    const mine=lines.slice(before);
    const ready=mine.find(l=>l.includes('event=reply_ready'))||'';
    console.log(`\nPILOT: ${text}\n  ${r.ok?'ok':r.error} ${Date.now()-t0}ms state=${core.dialogState()} ${ready.replace(/.*reply_ready ms=\d+ core=2 /,'')}`);
    for (const l of mine.filter(l=>/COMPANION_API CORE_TURN|COMPANION_TOOL|COMPANION_PLACE/.test(l))) console.log('  '+l);
    if (tuned.length>tunedBefore) console.log('  FUNK: '+JSON.stringify(tuned.slice(tunedBefore)));
    if (spokenTexts.length) console.log('  MAREN: '+spokenTexts.pop());
    if (calls>=budget) break;
  }
  console.log('\nFunk gesamt:',JSON.stringify(tuned),'Abrufe',calls+'/'+budget);
  console.log('Notizen im Systemtext:',JSON.stringify(toolbox.promptLines()));
  process.exit(0);
})();
