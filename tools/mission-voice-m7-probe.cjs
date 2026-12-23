#!/usr/bin/env node
'use strict';
// Paket M7 (Umbauplan §26.15): Missionsansagen im Textmodell-Vergleich, heutiger Weg gegen Marens Modelle. Nur Text.
// Prompts aus den echten Bausteinen des Trackers, Missionskontexte aus vorhandenen Erzeugungsläufen (nur lokal vorhanden).
// Harte Obergrenze 40 Abrufe über alle Läufe (Zähler in OUT). Gibt nie Schlüssel aus.
//   node tools/mission-voice-m7-probe.cjs zeigen                      Prompts, kein Abruf
//   node tools/mission-voice-m7-probe.cjs lauf alt,lite [fall,...]    je Fall und Weg ein Abruf (alt | lite | reserve)
const fs=require('fs'),path=require('path'),root=path.join(__dirname,'..'),T=path.join(root,'ga-tracker-client');
const core=require('../mission-boarding-voice-core.js'),query=require('../mission-pax-query-core.js'),weather=require('../mission-weather-preset-core.js');
const poiCore=require('../mission-poi-voice-core.js');
const {prepareAction}=require(path.join(T,'tracker-mission-poi-voice.js')),{observeFlightVoice}=require(path.join(T,'tracker-flight-voice-core.js'));
const distress=require(path.join(T,'tracker-mission-distress-voice-core.js')),taxi=require(path.join(T,'tracker-mission-premature-taxi-core.js'));
const {geminiCandidateText,settleGeminiText}=require(path.join(T,'tracker-voice-service.js'));
const OUT=path.join(root,'analysis/mission-voice-m7-probe-20261223'),COUNT=path.join(OUT,'abrufe.txt'),LIMIT=40;

const SOURCES={private_outing:'private-outing-v1-live-review.json',search_and_rescue:'mission-pipeline-sar-missing-cases-20260612.json',
  science_geo:'mission-pipeline-geometry-targeted-after.json',cargo_fragile:'mission-pipeline-geometry-targeted-after.json',
  animal_transport:'mission-pipeline-geometry-targeted-after.json',charter:'bush-charter-variety-dryrun.json',
  news_coverage:'analysispoi-news-freewriter-city-20260629.json'};
function baseOf(domain) {
  let best='';
  (function walk(o){
    if (typeof o==='string') { const i=o.indexOf('AUSGABE: Nur gesprochener Text');
      if (o.trimStart().startsWith('ROLLE:')&&i>0&&o.includes('TASK-DOMAIN: '+domain)) { const e=o.indexOf('\n',i),t=(e>0?o.slice(0,e):o).trim(); if (t.length>best.length) best=t; } }
    else if (o&&typeof o==='object') Object.values(o).forEach(walk);
  })(JSON.parse(fs.readFileSync(path.join(root,'analysis',SOURCES[domain]),'utf8')));
  if (!best) throw Error('kein Kontext: '+domain);
  return best;
}
// Tonvorgabe wie _toneHint() der App im Flug nach der Begrüßung (Charter und Bush mit eigener Zeile).
const tone=domain=>`
Du-Form, nie mit Namen. Ich-Form. Natürlich gesprochene Sätze mit leicht wechselndem Rhythmus; nicht wie Briefing, Bericht, Checkliste oder Werbetext.
${domain==='charter'?'Sprache klar und professionell.\nWortwahl standardnah.':'Sprache cockpitnah und natürlich, ohne Amtsdeutsch.\nLeichte Umgangssprache okay, normal schreiben.'}
Ein kurzer persönlicher Einschub oder eine spontane Reaktion ist willkommen, solange keine neuen Missionsfakten erfunden werden.
Keine neue Begrüßung am Satzanfang.
Humor nur, wenn er zur beschriebenen Person und zum Moment passt; keine erzwungene Pointe.
Bei Sicherheit/Warnung/Arbeitsanweisung: kein Humor.
Nur Deutsch, kein Markdown.`;
const ctx=(domain,extra={})=>({supported:true,mode:'passenger',baseContext:baseOf(domain),toneHint:tone(domain),taskDomain:domain,
  passenger:{role:(baseOf(domain).match(/^ROLLE: [^(\n]*\(([^)]+)\)/)||[])[1]||'Passagier'},start:'EDTW',hasPassenger:true,...extra});
const FD={onGround:false,windKts:9,windDeg:250,windGustKts:11,visKm:30,tempC:9,precipState:2,turbulencePct:5,gForce:1,bankDeg:0,vsFpm:0,altFt:3500,aglFt:1500,gsKts:100,lat:48.3,lon:8.5};
const comfortState=(over={})=>({pilotEvents:0,pilotSevere:0,weatherEvents:0,weatherSevere:0,...over});
const menu=(domain,action,fd,facts={},extra={})=>query.render(action,ctx(domain,extra),{flightData:{...FD,...fd},...facts}).prompt;
function comfort(domain,fd,passenger={}) {
  const c=ctx(domain); c.passenger={...c.passenger,...passenger};
  let state={};
  for (let now=100000;now<=110000;now+=250) { const r=observeFlightVoice(c,state,{active:true,greetingDone:true,departureDistanceNm:12,flightData:{...FD,...fd},now}); state=r.state; const e=r.effects.find(x=>x.kind==='comfort'); if (e) return e.prompt; }
  throw Error('kein Befinden-Hinweis');
}
const flight=(domain,kind,facts)=>observeFlightVoice(ctx(domain),{},{active:true,greetingDone:false,now:100000,flightData:FD,...facts}).effects.find(e=>e.kind===kind).prompt;
const poi=(domain,action,detector)=>prepareAction({schema:poiCore.CONTEXT_SCHEMA,version:1,missionId:'probe',taskDomain:domain,strict:true,audioEnabled:true,
  baseContext:baseOf(domain),toneHint:tone(domain),passenger:{targetRadiusNm:1.5,targetDwellMin:2,targetAltFt:4500,taskDomain:domain},speaker:{},textModels:{},ttsModels:[]},
  action,detector,{lat:48.1,lon:8.3,altFt:4400,hdg:200},{lat:47.98,lon:8.15}).resolvedRecipe.prompt;
function weatherChange(domain) {
  let state={},t=1e6; const before={...FD,precipState:2,visKm:30,windKts:8},after={...before,precipState:4,visKm:4,windKts:22};
  for (let i=0;i<40;i++,t+=1000) { const r=weather.observe(state,i<10?before:after,{now:t,active:true,onboard:true}); state=r.state; if (r.reaction) return `${baseOf(domain)}\n${r.reaction.prompt} ${tone(domain)}`; }
  throw Error('kein Wetterwechsel');
}
const payload=(domain,event,summary,cargo)=>distress.effectPayload(ctx(domain),event,summary,cargo).prompt;
const CARGO={conditionPct:31,requiredConditionPct:31,worstItems:['Präzisionsoptik im Stoßschutz-Case'],worstRequired:true,requiredBroken:['Präzisionsoptik im Stoßschutz-Case']};
const CASES=[
  ['menue-befinden','antwort','Menüfrage: Wie geht es dir?',()=>menu('charter','pax_wellbeing',{windKts:14},{comfortState:comfortState({pilotEvents:2})})],
  ['menue-ladung','antwort','Menüfrage: Zustand der Ladung (ein Teil beschädigt)',()=>menu('charter','pax_cargo',{},{manifestItems:[{storyName:'Werkzeugtasche',status:'loaded',required:true,healthPct:98},{storyName:'Messgerät',status:'loaded',required:true,healthPct:60}]},{cargoText:'Werkzeugtasche, Ersatzriemen und Messgeraet (28 lbs)'})],
  ['menue-wetter','antwort','Menüfrage: Wetter (Regen, böig)',()=>menu('search_and_rescue','pax_weather',{windKts:19,windGustKts:31,precipState:4,visKm:6,tempC:4})],
  ['poi-stand','antwort','POI-Frage: Wie ist der Stand?',()=>poi('news_coverage','poi_status',{})],
  ['poi-orientierung','antwort','POI-Frage: Wo müssen wir hin?',()=>poi('science_geo','poi_orientation',{})],
  ['befinden-wetter','reaktion','Befinden: nur Wetter schuld',()=>comfort('private_outing',{windKts:44,windGustKts:62,turbulencePct:75},{stomachSensitivity:'hoch'})],
  ['befinden-flugstil','reaktion','Befinden: steile Kurve, G-Last',()=>comfort('cargo_fragile',{gForce:2.3,bankDeg:58},{stomachSensitivity:'hoch',comfortPriority:'hoch'})],
  ['falscher-start','reaktion','Falscher Startplatz',()=>flight('charter','wrong_start',{wrongStartActive:true})],
  ['falscher-platz','reaktion','Falscher Landeplatz',()=>flight('animal_transport','off_destination',{touchdown:true,offDestinationLanding:true,destinationDistanceNm:14.2,flightData:{...FD,onGround:true}})],
  ['ladung-abwurf','reaktion','Pflichtladung im Flug abgeworfen',()=>flight('cargo_fragile','cargo_event',{cargoEvent:{type:'dropped_required',item:{storyName:'Präzisionsoptik im Stoßschutz-Case',required:true}}})],
  ['zu-frueh-rollen','reaktion','Zu frühes Rollen',()=>taxi.effectPayload({stage:'taxi',phase:'prepare',role:'passenger',context:ctx('private_outing')}).prompt],
  ['wetterwechsel','reaktion','Wetterwechsel',()=>weatherChange('charter')],
  ['uebelkeit','reaktion','Übelkeit (flau), Wetter schuld',()=>payload('private_outing',{kind:'pax_distress',stage:'queasy'},{weatherEvents:3})],
  ['spucktuete','reaktion','Übelkeit (schwer), Flugstil schuld',()=>payload('news_coverage',{kind:'pax_distress',stage:'sick'},{pilotEvents:4})],
  ['ladung-kaputt','reaktion','Pflichtladung kaputt',()=>payload('cargo_fragile',{kind:'cargo_distress',stage:'broken'},{pilotEvents:4},CARGO)],
  ['ladung-beschaedigt','reaktion','Ladung beschädigt',()=>payload('charter',{kind:'cargo_distress',stage:'damaged'},{pilotEvents:2},{conditionPct:47,worstItems:['Messgerät'],worstRequired:true,requiredBroken:[]})]
].map(([id,gruppe,titel,build])=>({id,gruppe,titel,build}));
const configOf=(weg,gruppe)=>{
  if (weg==='lite') return {model:'gemini-3.5-flash-lite',generationConfig:{response_mime_type:'text/plain'}};
  if (weg==='reserve') return {model:'gemini-3-flash-preview',generationConfig:{response_mime_type:'text/plain',thinkingConfig:{thinkingLevel:'minimal'}}};
  // Heute: Antworten zuerst mit 3.8 Flash (Tarif Qualität), Reaktionen mit dem ersten Modell der Rezeptliste.
  const model=gruppe==='antwort'?core.paxMenuModels(core.GEMINI_TEXT_MODELS,'text')[0]:core.GEMINI_TEXT_MODELS[0];
  return {model,generationConfig:core.geminiTextGenerationConfig(model,gruppe==='antwort')};
};
async function ask(apiKey,item,weg) {
  fs.mkdirSync(OUT,{recursive:true});
  const used=fs.existsSync(COUNT)?Number(fs.readFileSync(COUNT,'utf8')):0;
  if (used>=LIMIT) throw Error('Obergrenze '+LIMIT+' erreicht');
  fs.writeFileSync(COUNT,String(used+1));
  const {model,generationConfig}=configOf(weg,item.gruppe),t0=Date.now(); let status='error',text='',finish='';
  try {
    const res=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{method:'POST',signal:AbortSignal.timeout(25000),
      headers:{'Content-Type':'application/json','x-goog-api-key':apiKey},body:JSON.stringify({contents:[{parts:[{text:item.prompt}]}],generationConfig})});
    status=String(res.status);
    if (res.ok) { const s=settleGeminiText(geminiCandidateText(await res.json())); text=core.normalizeSpokenText(s.text); finish=s.finishReason||''; }
  } catch (error) { status=error?.name==='TimeoutError'?'timeout':'error'; }
  const row={at:new Date().toISOString(),fall:item.id,gruppe:item.gruppe,titel:item.titel,weg,model,status,ms:Date.now()-t0,finish,text};
  fs.appendFileSync(path.join(OUT,'messung.jsonl'),JSON.stringify(row)+'\n');
  console.log(`${item.id} | ${weg} | ${status} | ${row.ms} ms | ${text}`);
}
(async()=>{
  const [mode,wege='alt,lite',pick]=process.argv.slice(2),items=CASES.filter(c=>!pick||pick.split(',').includes(c.id)).map(c=>({...c,prompt:c.build()}));
  if (mode==='zeigen') { for (const i of items) console.log(`##### ${i.id} (${i.prompt.length} Zeichen)\n${i.prompt.slice(baseEnd(i.prompt)).slice(0,900)}`); return; }
  if (mode!=='lauf') throw Error('zeigen | lauf');
  const apiKey=fs.readFileSync(path.join(root,'key.env.local'),'utf8').match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];
  fs.mkdirSync(OUT,{recursive:true});
  fs.writeFileSync(path.join(OUT,'prompts.json'),JSON.stringify(CASES.map(c=>({id:c.id,gruppe:c.gruppe,titel:c.titel,prompt:c.build()})),null,1));
  for (const item of items) for (const weg of wege.split(',')) await ask(apiKey,item,weg);
  console.log('Abrufe gesamt',fs.readFileSync(COUNT,'utf8')+'/'+LIMIT);
})().catch(error=>{ console.error(error.message); process.exit(1); });
function baseEnd(prompt) { const i=prompt.indexOf('AUSGABE: Nur gesprochener Text'); return i<0?0:Math.max(0,prompt.indexOf('\n',i)); }
