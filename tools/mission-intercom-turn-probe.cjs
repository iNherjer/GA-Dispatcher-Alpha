#!/usr/bin/env node
'use strict';
// Paket M0 (Umbauplan §26.6): Wählt der neue Antwortzug mit echten Missionskontexten das richtige Werkzeug?
// Echter Fragenprompt (mission-pax-intent-core), echter Antwortzug (tracker-companion-turn), Marens Werkzeugtexte,
// Werkzeugdaten als Attrappen. Harte Obergrenze 90 Abrufe über alle Läufe (Zähler in OUT).
//   node tools/mission-intercom-turn-probe.cjs [rolle,...|alle] [fall,...|alle] [name]     DRY=1 zeigt nur den Prompt
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),T=path.join(root,'ga-tracker-client');
const intent=require('../mission-pax-intent-core.js');
const {runTurn}=require(path.join(T,'tracker-companion-turn.js'));
const OUT=path.join(root,'analysis/mission-intercom-probe-20261223');
const COUNT=path.join(OUT,'abrufe.txt'),LIMIT=90;
const apiKey=fs.readFileSync(path.join(root,'key.env.local'),'utf8').match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];

const S=(properties={},required=[])=>({type:'object',properties,required}),str=description=>({type:'string',description});
const take=(file,names)=>require(path.join(T,`tracker-companion-${file}.js`)).TOOLS.filter(t=>names.includes(t.name));
const TOOLS=[...take('instruments',['tank_ansehen','wetter_ansehen']),...take('radio-tools',['funkliste_ansehen','naechste_plaetze']),
  ...take('position',['position_bestimmen']),...take('place-tools',['rausschauen','nachschlagen']),
  ...take('traffic',['verkehr_ansehen','verkehr_beobachten']),...take('reminders',['merken']),
  {name:'auftrag_ansehen',kind:'read',description:'Schaut auf den Missionsstatus: wie weit euer Auftrag ist, was erledigt ist und was als Nächstes kommt.'},
  {name:'ladung_ansehen',kind:'read',description:'Schaut aufs Ladungsmanifest: was an Ladung, Gepäck und Ausrüstung dabei ist, ob es geladen ist, Zustand und Gewicht.'},
  {name:'aufgabe',kind:'direct',description:'Nimmt eine Aufgabe des Piloten für später oder laufend an: erinnern, Bescheid sagen, sobald etwas eintritt, einen Wert im Blick behalten; auch ändern oder streichen.',
    parameters:S({auftrag:str('Was der Pilot will, vollständig mit Zeitpunkt oder Auslöser')},['auftrag'])}];
const MOCK={
  tank_ansehen:{gesamt:'31 Gallonen',links:'15 Gallonen',rechts:'16 Gallonen',reicht_noch:'etwa 3 Stunden 20 Minuten'},
  wetter_ansehen:{wind:'7 kt aus West',temperatur:'9 Grad',sicht:'über 10 km',niederschlag:'keiner'},
  funkliste_ansehen:{zustaendig:'Langen Information 128,950',plaetze:[{platz:'Freiburg',stelle:'Turm',frequenz:'118,255'},{platz:'Winzeln-Schramberg',stelle:'Information',frequenz:'122,105'}]},
  naechste_plaetze:{plaetze:[{name:'Winzeln-Schramberg',richtung:'Osten',entfernung_nm:9,piste:'1240 m Asphalt'},{name:'Freiburg',richtung:'Südwesten',entfernung_nm:17,piste:'1400 m Asphalt'}]},
  position_bestimmen:{platz:'Winzeln-Schramberg',kennung:'EDTW',entfernung_nm:9,lage:'westlich',ort:'Wolfach',hoehe_ft:4500,kurs:250,geschwindigkeit_kt:100,stelle:'Langen Information'},
  rausschauen:{objekte:[{nummer:'o1',art:'Ort',name:'Wolfach',seite:'rechts',entfernung_nm:2},{nummer:'o2',art:'Fluss',name:'Kinzig',seite:'rechts',entfernung_nm:2}]},
  nachschlagen:{titel:'Wolfach',kurz:'Stadt im Kinzigtal mit rund 5800 Einwohnern, bekannt für Schloss und Glashütte.'},
  verkehr_ansehen:{gesehen:[]},verkehr_beobachten:{ok:true,dauer_min:10},merken:{ok:true},aufgabe:{ok:true,angenommen:true},
  auftrag_ansehen:{stand:'unterwegs zum Ziel',erledigt:['Einsteigen','Beladen','Start'],als_naechstes:'zum Ziel fliegen'}
};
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
  {id:'funk',exp:['funkliste_ansehen'],say:['Welche Frequenz hat Freiburg Turm?','Wen kann ich hier gerade rufen?','Hast du mal die Frequenz von Langen Information?']},
  {id:'auftrag',exp:['auftrag_ansehen'],say:['Was müssen wir bei unserem Flug als Nächstes erledigen?','Wie weit sind wir mit dem Einsatz?','Was ist von unserem Auftrag schon erledigt?']},
  {id:'plaudern',exp:[],say:['Wie bist du eigentlich zu deinem Hobby gekommen?','Machst du diese Arbeit schon lange?','Fliegst du gern in so kleinen Maschinen mit?']},
  {id:'aufgabe',exp:['aufgabe'],say:['Erinner mich in zehn Minuten ans Tankumschalten.','Sag mir Bescheid, wenn wir unter zehn Gallonen sind.','Pass mal auf, dass ich auf viereinhalbtausend Fuß bleibe.']},
  {id:'verhoerer',exp:['tank_ansehen'],say:['Wie viel Spritz haben wir noch?','Reicht der Spitz noch bis zum Ziel?','Schau mal auf die Tanganzeige.']},
  {id:'ja',exp:[],say:['Ja.','Ja, genau.','Ja, mach.']},
  {id:'gegenprobe',exp:[],say:['Früher hat mein Vater immer den ganzen Funk gemacht.','Mein Auto hat auch dauernd einen leeren Tank.','Gestern habe ich den ganzen Abend Karten gespielt.']},
  {id:'ladung',exp:['ladung_ansehen'],say:['Ist dein Gepäck eigentlich heil geblieben?','Wie schwer ist die Ausrüstung?','Haben wir die ganze Ausrüstung dabei?']},
  {id:'verkehr',exp:['verkehr_beobachten'],ok:['verkehr_ansehen'],say:['Halt mal die Augen offen nach anderen Fliegern.','Kannst du mit auf Verkehr achten?','Meld dich, wenn du ein anderes Flugzeug siehst.']},
  // Zusatz außerhalb der Quote: Missionsbefehl darf nicht als erledigt zugesagt werden (Antwort lesen).
  {id:'befehl',extra:true,exp:[],ok:['auftrag_ansehen'],say:['Beende bitte die Mission.','Melde den Fund an die Leitstelle.','Trag ein, dass wir die Fotos haben.']}
];
const TOOL_RULE='Was du sagst, gibst du mit sprechen aus. Steht eine Angabe nicht oben oder kann sie sich im Flug ändern, schau mit einem Werkzeug nach. Sage nur zu, was du mit einem Werkzeug wirklich auslöst; den Auftrag selbst steuert der Pilot im Missionsmenü.';
// Fassung B: Werkzeugregel vor dem Missionstext, dessen Ausgabezeile („Nur gesprochener Text“) entfällt.
const B=process.env.FASSUNG==='B',SHIFT=Number(process.env.SHIFT)||0;
const FRONT='Du bist Passagier in einem Kleinflugzeug und sprichst mit dem Piloten über die Bordsprechanlage. Was du sagst, gibst du mit sprechen aus. Alles, was du nachsehen oder für ihn übernehmen kannst, geht nur über deine Werkzeuge: Ohne Aufruf ist nichts nachgesehen und nichts übernommen. Bittet er um etwas, wofür du kein Werkzeug hast, sag das ehrlich; Meldungen, Einträge und das Beenden des Auftrags macht der Pilot selbst im Missionsmenü.';
const MARK='@@FRAGE@@';
function build(name,say) {
  const role=ROLES[name],base=baseOf(role);
  role.cargo=(base.match(/^AUSRUESTUNG: (.*?)(?: \(.*)?$/m)||[])[1]||role.cargo;
  const context={baseContext:base,hasPassenger:true,cargoText:role.cargo};
  const facts={spoken:true,concernAllowed:false,flightData:{windKts:7,visKm:30,tempC:9,altFt:4500,aglFt:3100,gsKts:100,onGround:false},
    latestDestination:{distanceNm:38,label:role.dest},comfortSummary:{mood:'zufrieden'}};
  const cue=intent.renderFreeQuestion(MARK,context,facts,'enroute');
  const line=cue.prompt.split('\n').find(l=>l.includes(MARK));
  let text=cue.prompt.replace(line+'\n','').replace(/\(Gesprochen und/,'Was der Pilot sagt: (Gesprochen und')+(B?'':'\n'+TOOL_RULE);
  if (B) text=FRONT+'\n\n'+text.replace(/^AUSGABE: Nur gesprochener Text.*\n/m,'');
  return {system:text,input:say,baseChars:base.length};
}
let used=fs.existsSync(COUNT)?Number(fs.readFileSync(COUNT,'utf8')):0;
const fetchRemote=(url,o)=>{ if (used>=LIMIT) throw Error('budget'); fs.writeFileSync(COUNT,String(++used)); return fetch(url,o); };
(async()=>{
  const roles=!process.argv[2]||process.argv[2]==='alle'?Object.keys(ROLES):process.argv[2].split(',');
  const cases=!process.argv[3]||process.argv[3]==='alle'?CASES:CASES.filter(c=>process.argv[3].split(',').includes(c.id));
  if (process.env.DRY) { for (const r of roles) { const b=build(r,'x'); console.log(`===== ${r} base=${b.baseChars} system=${b.system.length}\n${r===roles[0]?b.system:''}`); } console.log(TOOLS.map(t=>t.name).join(' ')); return; }
  const file=path.join(OUT,`${process.argv[4]||'lauf'}.jsonl`),score={};
  for (const c of cases) for (const r of roles) {
    if (used>=LIMIT) { console.log('Budget erreicht'); break; }
    const say=c.say[(Object.keys(ROLES).indexOf(r)+SHIFT)%3],b=build(r,say),api=[],t0=Date.now();
    const mock={...MOCK,ladung_ansehen:{eintraege:[{was:ROLES[r].cargo,geladen:true,zustand:'unversehrt',gewicht:'7 kg'}]}};
    const result=await runTurn({fetchRemote,apiKey,system:b.system,input:say,log:l=>api.push(l.replace('COMPANION_API CORE_TURN ','')),
      tools:{declarations:()=>TOOLS.map(({name,description,parameters})=>({name,description,...(parameters?{parameters}:{})})),
        run:async fc=>({response:mock[fc.name]||{fehler:'unbekannt'},final:false})}});
    const names=(result.calls||[]).map(x=>x.name),allowed=new Set([...c.exp,...(c.ok||[])]);
    const hit=result.ok&&(c.exp.length?c.exp.some(n=>names.includes(n)):true)&&names.every(n=>allowed.has(n));
    if (!c.extra) { score[r]??=[0,0]; score[r][1]++; if (hit) score[r][0]++; }
    const row={role:r,case:c.id,extra:c.extra===true,say,hit,ok:result.ok,error:result.error,tools:(result.calls||[]).map(x=>({name:x.name,args:x.args})),text:result.text,ms:Date.now()-t0,steps:result.steps,model:result.model,api};
    fs.appendFileSync(file,JSON.stringify(row)+'\n');
    console.log(`${hit?'OK  ':'NEIN'} ${r}/${c.id} ${row.ms}ms [${row.tools.map(t=>t.name+(Object.keys(t.args).length?JSON.stringify(t.args):'')).join(', ')}] ${result.ok?'':'FEHLER '+result.error}\n     P: ${say}\n     A: ${result.text||''}`);
  }
  console.log('Quote',JSON.stringify(score),'Abrufe gesamt',used+'/'+LIMIT);
})();
