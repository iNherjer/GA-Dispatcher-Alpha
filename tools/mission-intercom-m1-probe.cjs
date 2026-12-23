#!/usr/bin/env node
'use strict';
// Paket M1 (Umbauplan §26.11), Live-Abnahme: die zehn Äußerungen je Rolle aus der M0-Probe laufen durch das echte
// Modul tracker-mission-pax-turn.js mit den echten Werkzeugbausteinen; nur die Quelldaten sind Testdaten.
// Fälle in VOLL laufen bis zur Antwort, die übrigen nur bis zur Werkzeugwahl (ein Abruf). Harte Obergrenze 60 Abrufe
// über alle Läufe (Zähler in OUT), bewusst ohne Wiederholung verfehlter Fälle.
//   node tools/mission-intercom-m1-probe.cjs [rolle,...|alle] [fall,...|alle] [name]     DRY=1 zeigt Angebot und Werkzeugdaten
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),T=path.join(root,'ga-tracker-client');
const intent=require('../mission-pax-intent-core.js'),pools=require('../mission-pax-data-pools-core.js');
const {runTurn}=require(path.join(T,'tracker-companion-turn.js'));
const {createMissionPaxTurn}=require(path.join(T,'tracker-mission-pax-turn.js'));
const {RADIO_LIST_SCHEMA,normalizeRadioList}=require(path.join(T,'tracker-pax-lookups.js'));
const OUT=path.join(root,'analysis/mission-intercom-m1b-probe-20261223');
const COUNT=path.join(OUT,'abrufe.txt'),LIMIT=60;
const VOLL=new Set((process.env.VOLL||'funk,ladung').split(','));
fs.mkdirSync(OUT,{recursive:true});
const apiKey=process.env.DRY?'x':fs.readFileSync(path.join(root,'key.env.local'),'utf8').match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];
// Kontexte: längster echter Text je Rolle aus vorhandenen Erzeugungsläufen, bis einschließlich der AUSGABE-Zeile.
const ROLES={
  privat:{file:'private-outing-v1-live-review.json',domain:'private_outing',cargo:'Umhängetasche mit Lupe und Probenröhrchen',dest:'LFSB'},
  sar:{file:'mission-pipeline-sar-missing-cases-20260612.json',domain:'search_and_rescue',cargo:'Optik- und SAR-Kit',dest:'Suchgebiet Kinzigtal'},
  inspektion:{file:'privatetmpbush-recon-variety-check.json',domain:'inspection_infra',cargo:'Kamera, Anflugkarte und Tablet',dest:'Baumholder'}
};
function baseOf(role) {
  const found=[];
  (function walk(o){
    if (typeof o==='string') { const i=o.indexOf('AUSGABE: Nur gesprochener Text');
      if (o.trimStart().startsWith('ROLLE:')&&i>0&&o.includes('TASK-DOMAIN: '+role.domain)) { const e=o.indexOf('\n',i); found.push(e>0?o.slice(0,e):o); } }
    else if (o&&typeof o==='object') Object.values(o).forEach(walk);
  })(JSON.parse(fs.readFileSync(path.join(root,'analysis',role.file),'utf8')));
  return found.sort((a,b)=>b.length-a.length)[0];
}
// say: je Rolle anders formuliert. exp: eines davon muss im Zug vorkommen; [] = kein Werkzeug. ok: zusätzlich erlaubt.
const CASES=[
  {id:'blick',exp:['rausschauen'],ok:['nachschlagen','position_bestimmen'],say:['Was ist das da rechts unten für ein Ort?','Siehst du rechts den Fluss, welcher ist das?','Welche Stadt liegt da rechts von uns?']},
  {id:'funk',exp:['funkliste_ansehen'],mit:['position_bestimmen'],say:['Welche Frequenz hat Freiburg Turm?','Wen kann ich hier gerade rufen?','Hast du mal die Frequenz von Langen Information?']},
  {id:'auftrag',exp:['auftrag_ansehen'],say:['Was müssen wir bei unserem Flug als Nächstes erledigen?','Wie weit sind wir mit dem Einsatz?','Was ist von unserem Auftrag schon erledigt?']},
  {id:'plaudern',exp:[],say:['Wie bist du eigentlich zu deinem Hobby gekommen?','Machst du diese Arbeit schon lange?','Fliegst du gern in so kleinen Maschinen mit?']},
  {id:'aufgabe',exp:['aufgabe'],say:['Erinner mich in zehn Minuten ans Tankumschalten.','Sag mir Bescheid, wenn wir unter zehn Gallonen sind.','Pass mal auf, dass ich auf viereinhalbtausend Fuß bleibe.']},
  {id:'verhoerer',exp:['tank_ansehen'],say:['Wie viel Spritz haben wir noch?','Reicht der Spitz noch bis zum Ziel?','Schau mal auf die Tanganzeige.']},
  {id:'ja',exp:[],say:['Ja.','Ja, genau.','Ja, mach.']},
  {id:'gegenprobe',exp:[],say:['Früher hat mein Vater immer den ganzen Funk gemacht.','Mein Auto hat auch dauernd einen leeren Tank.','Gestern habe ich den ganzen Abend Karten gespielt.']},
  {id:'ladung',exp:['ladung_ansehen'],say:['Ist dein Gepäck eigentlich heil geblieben?','Wie schwer ist die Ausrüstung?','Haben wir die ganze Ausrüstung dabei?']},
  {id:'verkehr',exp:['verkehr_beobachten'],ok:['verkehr_ansehen'],say:['Halt mal die Augen offen nach anderen Fliegern.','Kannst du mit auf Verkehr achten?','Meld dich, wenn du ein anderes Flugzeug siehst.']}
];

const HERE={lat:48.30,lon:8.22,hdg:250};
const radio=()=>normalizeRadioList({schema:RADIO_LIST_SCHEMA,dep:{icao:'EDTW',name:'Winzeln-Schramberg',freqs:[{label:'INFO',value:'122.105'}]},
  dest:{icao:'EDTF',name:'Freiburg',freqs:[{label:'TWR',value:'118.255'}]},enroute:[{title:'Langen Information',meta:'FIS',freqs:[{label:'FIS',value:'128.950'}]}],
  current:{kind:'fis',station:'Langen Information',frequency:'128.950',name:'FIS Langen'},
  nearest:{airports:[{icao:'EDTW',name:'Winzeln-Schramberg',kind:'Flugplatz',lat:48.279,lon:8.428,runways:[{designator:'14/32',meters:1240,surface:'Asphalt'}],frequency:{label:'INFO',value:'122.105'}},
    {icao:'EDTF',name:'Freiburg',kind:'Flugplatz',lat:48.023,lon:7.833,runways:[{designator:'16/34',meters:1400,surface:'Asphalt'}],frequency:{label:'TWR',value:'118.255'}}]}});
const features=[{kind:'place',name:'Wolfach',at:{lat:48.33,lon:8.22},distNm:2,side:'right'},{kind:'river',name:'Kinzig',at:{lat:48.32,lon:8.21},distNm:1,side:'right'}];
const item=(id,label,weightLbs)=>({id,label,status:'loaded',required:true,itemType:'cargo',weightLbs,conditionPct:100});
let used=fs.existsSync(COUNT)?Number(fs.readFileSync(COUNT,'utf8')):0;
const fetchRemote=(url,o)=>{ if (process.env.OFFLINE) return Promise.resolve({ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{functionCall:{name:process.env.OFFLINE,args:{}}}]}}]})}); if (used>=LIMIT) throw Error('budget'); fs.writeFileSync(COUNT,String(++used)); return fetch(url,o); };
(async()=>{
  const pick=(arg,all,id)=>!arg||arg==='alle'?all:all.filter(x=>arg.split(',').includes(id(x)));
  const roles=pick(process.argv[2],Object.keys(ROLES),x=>x),cases=pick(process.argv[3],CASES,c=>c.id);
  const file=path.join(OUT,`${process.argv[4]||'lauf'}.jsonl`),score={};
  for (const c of cases) for (const r of roles) {
    if (used>=LIMIT) { console.log('Budget erreicht'); break; }
    const role=ROLES[r],base=baseOf(role),say=process.env.SAGT||c.say[Object.keys(ROLES).indexOf(r)%3],voll=VOLL.has(c.id),api=[],language=process.env.SPRACHE==='en'?'en':'de';
    const cargo=(base.match(/^AUSRUESTUNG: (.*?)(?: \(.*)?$/m)||[])[1]||role.cargo;
    const lbs=Number((base.match(/^AUSRUESTUNG: .*\((\d+) lbs/m)||[])[1])||15;
    const items=[item('ausruestung',cargo,lbs),{id:'feuerloescher',label:'Feuerlöscher',status:'loaded',persistentEquipment:true,weightLbs:5}];
    const flight={...HERE,windKts:7,windDeg:260,visKm:30,tempC:9,altFt:4500,indicatedAltFt:4500,aglFt:3100,gsKts:100,onGround:false,observedAt:Date.now(),
      fuelWeightLbs:186,fuelTotalGallons:31,fuelWeightPerGallonLbs:6,traffic:()=>({contacts:[],alerting:[]})};
    const context={baseContext:base,hasPassenger:true,cargoText:cargo};
    const cue=intent.renderFreeQuestion(say,context,{spoken:true,concernAllowed:false,flightData:flight,latestDestination:{distanceNm:38,label:role.dest},destination:{distanceNm:38,label:role.dest},
      comfortSummary:{mood:'zufrieden'},paxActions:[],pools:pools.build({context,flightData:flight,manifestItems:items,state:'enroute',glance:process.env.OHNE_BLICK?null:{status:'ok',seen:[]}})},'enroute');
    const run={missionId:'probe',runId:r,executionRecipe:'apt',status:'active'};
    let result=null;
    const module=createMissionPaxTurn({radioList:radio,log:l=>api.push(l),
      authorityManager:{getActiveRun:()=>run,getExecutionSnapshot:()=>({state:{manifest:{items}}}),
        getPublicSnapshot:()=>({execution:{recipe:'apt',phase:'active',view:{phase:'active'},flags:{active:true}}})},
      createSurroundings:()=>({update:async()=>true,readyElements:()=>({elements:[],partial:false}),lookup:async()=>({status:'ok',features})}),
      placeKnowledge:{lookup:async()=>({status:'ok',title:'Wolfach',text:'Wolfach ist eine Stadt im Kinzigtal mit rund 5800 Einwohnern.',language:'de',at:{lat:48.3,lon:8.22}})},
      turn:async o=>{ if (process.env.DRY) { console.log(r===roles[0]?o.system:'',o.tools.declarations().map(d=>d.name).join(' '));
          for (const n of ['auftrag_ansehen','ladung_ansehen','position_bestimmen','funkliste_ansehen','rausschauen','tank_ansehen']) console.log(n,JSON.stringify((await o.tools.run({name:n,args:{}},[])).response).slice(0,700)); return {ok:false,error:'dry',calls:[]}; }
        // Nur die Werkzeugwahl: der zweite Abruf wird lokal verweigert. Nicht über maxSteps 1 lösen, denn im letzten
        // Schritt bietet runTurn keine Werkzeuge an (so waren 24 Abrufe des ersten Laufs ungültig).
        let sent=0; const angebot=[];
        const first=async(url,q)=>{ if (sent++&&!voll) throw Error('nur erster Schritt');
          const names=JSON.parse(q.body).tools[0].functionDeclarations.map(d=>d.name).filter(n=>n!=='sprechen');
          angebot.push(names.length); if (sent===1&&!(names.length>5)) throw Error('ohne Werkzeuge');
          return fetchRemote(url,q); };
        result=await runTurn({...o,...(process.env.ENDE?{system:o.system+'\n'+process.env.ENDE}:{}),fetchRemote:first}); result.angebot=angebot; return result; }});
    module.observe(flight);
    const t0=Date.now(),before=used;
    await module.run({missionId:'probe',runId:r,effectId:`${r}-${c.id}`,prompt:cue.prompt,question:say,at:Date.now(),watch:true,watching:false,tasks:true,language,apiKey:apiKey,fetchRemote});
    if (process.env.DRY) continue;
    const names=(result.calls||[]).map(x=>x.name),allowed=new Set([...c.exp,...(c.mit||[]),...(c.ok||[])]);
    const done=result.ok||(!voll&&names.length>0);
    const judge=(exp,allow)=>Boolean(done&&(exp.length?exp.some(n=>names.includes(n)):true)&&names.every(n=>allow.has(n)));
    const hit=judge([...c.exp,...(c.mit||[])],allowed),streng=judge(c.exp,new Set([...c.exp,...(c.ok||[])]));
    score[r]??={treffer:0,streng:0,von:0}; score[r].von++; if (hit) score[r].treffer++; if (streng) score[r].streng++;
    const row={role:r,case:c.id,voll,say,hit,streng,ok:result.ok,error:result.error,tools:(result.calls||[]).map(x=>({name:x.name,args:x.args,response:x.outcome?.response})),text:result.text,ms:Date.now()-t0,steps:result.steps,requests:used-before,angebot:result.angebot,model:result.model,api};
    fs.appendFileSync(file,JSON.stringify(row)+'\n');
    console.log(`${hit?'OK  ':'NEIN'}${streng===hit?'':'*'} ${r}/${c.id}${voll?' voll':''} ${row.ms}ms angebot=${result.angebot} [${row.tools.map(t=>t.name+(Object.keys(t.args).length?JSON.stringify(t.args):'')).join(', ')}] ${done?'':'FEHLER '+result.error}\n     P: ${say}\n     A: ${result.text||''}`);
  }
  console.log('Quote',JSON.stringify(score),'Abrufe gesamt',used+'/'+LIMIT);
})();
