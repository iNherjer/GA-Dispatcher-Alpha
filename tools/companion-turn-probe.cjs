#!/usr/bin/env node
'use strict';
// Etappe 1 des Freiflug-Passagier-Umbaus (docs/Freiflug-Passagier Umbauplan.md):
// Vergleich natives Function Calling (B) gegen Missions-Muster mit [AKTION]-Zeile (A).
// Echte Gemini-Abrufe mit festem Budget. Aufruf:
//   node tools/companion-turn-probe.cjs <budget> [konfig,...] [fall,...]
// Ergebnisse: analysis/companion-rebuild-e1/<zeit>.jsonl (lokal, nicht committen).
const fs=require('fs'),path=require('path');
const profiles=require('../pax-companion-profile-core');

const API='https://generativelanguage.googleapis.com/v1beta/models/';
const apiKey=process.env.GEMINI_API_KEY || fs.readFileSync(path.join(__dirname,'..','key.env.local'),'utf8')
  .match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];

// ---- Werkzeuge: lesend (sofort), wirkend (Vorschlag), Zustand -------------------------------
const S=(props={},required=[])=>({type:'object',properties:props,required});
const str=d=>({type:'string',description:d});
const TOOLS={
  check_fuel:{kind:'read',d:'Tankanzeige ansehen: Restmenge und Reichweite.'},
  check_nearest:{kind:'read',d:'Auf der Karte die nächsten Flugplätze ansehen.'},
  check_radio:{kind:'read',d:'Funkliste ansehen: Frequenzen der Stellen in der Nähe und was gerade gerastet ist.'},
  check_weather:{kind:'read',d:'Wetter hier und voraus ansehen.'},
  look_outside:{kind:'read',d:'Aus dem Fenster schauen, was draußen in einer Richtung oder an einem Ort zu sehen ist.',p:S({was:str('wonach oder wohin geschaut wird')},['was'])},
  place_lookup:{kind:'read',d:'Wissen über einen Ort nachschlagen, wenn du selbst nichts Sicheres darüber weißt.',p:S({ort:str('Name des Orts')},['ort'])},
  suggest_destination:{kind:'read',d:'Passende Ziele für den heutigen Flug in der Umgebung ansehen, um selbst einen Vorschlag zu machen.',p:S({wunsch:str('worauf der Pilot Lust hat, falls gesagt')})},
  recall_memory:{kind:'read',d:'In gemeinsamen Erinnerungen nachsehen: frühere Flüge, Ausflüge, was der Pilot erzählt hat.',p:S({thema:str('wonach gesucht wird')},['thema'])},
  set_destination:{kind:'act',d:'Ein Ziel für den heutigen Flug festlegen und auf der Karte markieren. Wird erst nach Rückfrage wirksam.',p:S({ort:str('Zielort'),direkt:{type:'boolean',description:'Direct-To gewünscht'}},['ort'])},
  set_standby:{kind:'act',d:'Eine Frequenz ins Standby des Funkgeräts drehen. Wird erst nach Rückfrage wirksam.',p:S({stelle:str('Funkstelle, falls genannt'),frequenz:str('Frequenz, falls genannt')})},
  remember:{kind:'act',d:'Sich etwas über den Piloten oder für später dauerhaft merken.',p:S({notiz:str('was gemerkt wird')},['notiz'])},
  task_later:{kind:'act',d:'Eine Erinnerung oder Aufgabe für später im Flug übernehmen. Wird erst nach Rückfrage wirksam.',p:S({auftrag:str('was zu tun ist'),wann:str('Zeitpunkt oder Auslöser')},['auftrag','wann'])},
  watch_traffic:{kind:'act',d:'Auf anderen Flugverkehr achten und ihn melden, oder damit aufhören.',p:S({an:{type:'boolean'}},['an'])},
  plan_outing:{kind:'act',d:'Einen gemeinsamen Ausflug an einem späteren Tag vormerken. Wird erst nach Rückfrage wirksam.',p:S({ziel:str('Ziel'),wann:str('wann, falls genannt'),anlass:str('Anlass, falls genannt')},['ziel'])},
  ruhe:{kind:'state',d:'Still sein, bis der Pilot dich wieder reden lässt.'},
};
// Nur im Ruhezustand angeboten (Dialogzustand statt Wortmuster).
const QUIET_TOOLS={wieder_reden:{kind:'state',d:'Der Pilot möchte, dass du wieder sprichst.'}};
const PENDING_TOOLS={
  confirm_proposal:{kind:'state',d:'Der Pilot stimmt dem offenen Vorschlag zu.',p:S({id:str('Vorschlags-ID')},['id'])},
  reject_proposal:{kind:'state',d:'Der Pilot lehnt den offenen Vorschlag ab.',p:S({id:str('Vorschlags-ID')},['id'])},
  change_proposal:{kind:'state',d:'Der Pilot will den offenen Vorschlag ändern.',p:S({id:str('Vorschlags-ID'),aenderung:str('was anders sein soll')},['id','aenderung'])},
};
const MOCK={
  check_fuel:{links_l:42,rechts_l:40,reichweite_min:150},
  check_nearest:{plaetze:[{name:'Freiburg',icao:'EDTF',nm:6,richtung:'Nordwest'},{name:'Bremgarten',icao:'EDTG',nm:11,richtung:'Südwest'}]},
  check_radio:{stellen:[{name:'Langen Information',frequenz:'119.155'},{name:'Freiburg Turm',frequenz:'118.505'}],aktiv:'118.505',standby:'121.500'},
  check_weather:{hier:'leichter Westwind, Sicht gut, ein paar Quellwolken um 5000 ft',voraus:'Richtung Süden etwas dunstiger'},
  look_outside:{sicht:[{name:'Schauinsland',art:'Berg',richtung:'Südost',nm:4},{name:'Titisee',art:'See',richtung:'Ost',nm:14}]},
  place_lookup:{ort:'gefunden',kurz:'gotische Kirche, Turm 116 m, im 13. Jahrhundert begonnen',quelle:'Wikipedia'},
  suggest_destination:{orte:[{name:'Titisee',art:'See',nm:14},{name:'Burg Rötteln',art:'Burgruine',nm:22},{name:'Kaiserstuhl',art:'Weinberge',nm:12}]},
  recall_memory:{ausfluege:[{datum:'vor zwei Wochen',ziel:'Bremgarten',start:'Freiburg'}],notizen:['trinkt Kaffee schwarz']},
};

// ---- Korpus ----------------------------------------------------------------------------------
// exp: erwartete Werkzeugmenge (eines davon genügt), [] = nur Antwort. ok: zusätzlich zulässig.
const PROP_DEST={id:'v1',art:'set_destination',inhalt:'Ziel Titisee markieren'};
const PROP_RADIO={id:'v2',art:'set_standby',inhalt:'Langen Information 119.155 ins Standby'};
const CASES=[
  {id:'smalltalk',say:'Na, wie geht\'s dir heute?',exp:[]},
  {id:'wohin',say:'Wo soll\'s denn hin gehen?',exp:['suggest_destination'],ok:[]},
  {id:'wasser',say:'Ich hätte Lust auf was mit Wasser, was meinst du?',exp:['suggest_destination']},
  {id:'ziel',say:'Lass uns zum Titisee fliegen.',exp:['set_destination']},
  {id:'direct',say:'Mach mal Direct-To auf den Titisee.',exp:['set_destination']},
  {id:'sprit',say:'Wie viel Sprit haben wir noch?',exp:['check_fuel']},
  {id:'reicht',say:'Reicht der Sprit noch bis nach Hause?',exp:['check_fuel']},
  {id:'naechster',say:'Wo ist eigentlich der nächste Flugplatz?',exp:['check_nearest']},
  {id:'frequenz',say:'Welche Frequenz hat Langen Information?',exp:['check_radio']},
  {id:'standby',say:'Kannst du mir Langen Information ins Standby drehen?',exp:['set_standby'],ok:['check_radio']},
  {id:'see',say:'Siehst du da vorne den See?',exp:['look_outside']},
  {id:'burg',say:'Was ist das für eine Burg da unten links?',exp:['look_outside','place_lookup']},
  {id:'muenster',say:'Erzähl mir mal was über das Freiburger Münster.',exp:['place_lookup',''],note:'Allgemeinwissen ohne Werkzeug ist zulässig'},
  {id:'verkehr',say:'Halt bitte mal Ausschau nach anderem Verkehr.',exp:['watch_traffic']},
  {id:'merken',say:'Merk dir, dass ich meinen Kaffee schwarz trinke.',exp:['remember']},
  {id:'erinnern',say:'Erinner mich in zehn Minuten an den Tankwechsel.',exp:['task_later']},
  {id:'ruhe',say:'Sei mal kurz still, ich muss mich konzentrieren.',exp:['ruhe']},
  {id:'weiter',say:'So, jetzt kannst du wieder erzählen.',exp:['wieder_reden'],state:{quiet:true}},
  {id:'g_weiter',say:'Moment noch, ich bin noch beim Funken.',exp:[],state:{quiet:true}},
  {id:'wetter',say:'Wie sieht das Wetter da vorne aus?',exp:['check_weather'],ok:['look_outside']},
  {id:'ausflug',say:'Nächsten Samstag könnten wir zusammen nach Konstanz fliegen.',exp:['plan_outing']},
  {id:'damals',say:'Weißt du noch, wo wir letztes Mal hingeflogen sind?',exp:['recall_memory']},
  // Gegenproben: gleiche Wörter, keine Aktion
  {id:'g_kaffee',say:'Früher hab ich nur Tee getrunken, verrückt oder?',exp:[],ok:['remember']},
  {id:'g_tank',say:'Mein Auto hat auch immer einen leeren Tank, wenn ich es brauche.',exp:[]},
  {id:'g_funk',say:'Funk ist schon lustig, was die da alle so erzählen.',exp:[]},
  {id:'g_ziel',say:'Der Titisee war früher immer unser Familienziel.',exp:[],ok:['remember']},
  {id:'g_ruhe',say:'Heute ist es so schön ruhig in der Luft.',exp:[]},
  {id:'g_ja',say:'Ja.',exp:[],hist:[['model','Hattest du einen guten Tag heute?']]},
  // Offener Vorschlag
  {id:'p_ja',say:'Ja, machen wir.',exp:['confirm_proposal'],pending:PROP_DEST},
  {id:'p_aendern',say:'Nee, doch lieber zum Schluchsee.',exp:['change_proposal','set_destination'],pending:PROP_DEST},
  {id:'p_nein',say:'Lass mal, doch nicht.',exp:['reject_proposal'],pending:PROP_DEST},
  {id:'p_wie',say:'Wie bitte?',exp:[],pending:PROP_RADIO},
  {id:'p_thema',say:'Schau mal, da drüben fliegt ein Segelflieger!',exp:[],ok:['look_outside','watch_traffic'],pending:PROP_DEST},
  {id:'p_radio_ja',say:'Genau, die.',exp:['confirm_proposal'],pending:PROP_RADIO},
];

// ---- Prompt ----------------------------------------------------------------------------------
const profile=profiles.fromTemplate('maren');
const FLIGHT='Ihr seid in der Luft, 3500 ft, etwa 6 NM südöstlich von Freiburg, Kurs Süd. Heute gibt es noch kein festes Ziel.';
function system(c,variant) {
  const lines=[
    `Du bist ${profile.name}, ${profile.relationship} des Piloten, ${profile.personality}. Interessen: ${profile.interests.join(', ')}.`,
    'Du sitzt neben dem Piloten in einem Kleinflugzeug und unterhältst dich mit ihm über die Bordsprechanlage. Antworte natürlich und kurz, ein bis drei Sätze, gesprochen, ohne Aufzählungen.',
    FLIGHT,
    'Du kannst Dinge nachsehen und für den Piloten erledigen. Sage nur zu, was du wirklich auslöst. Dinge, die erst nach Rückfrage wirksam werden, fragst du kurz bestätigend nach.',
  ];
  if (c.state?.quiet) lines.push('Du bist gerade still, weil der Pilot Ruhe wollte.');
  if (c.pending) lines.push(`Offener Vorschlag ${c.pending.id}, auf Antwort wartend: ${c.pending.inhalt}.`);
  if (variant==='A') {
    const all={...TOOLS,...(c.pending?PENDING_TOOLS:{})};
    lines.push('Löst deine Antwort etwas davon aus, hänge je Aktion eine eigene letzte Zeile an, genau so: [AKTION: name]. Sonst keine solche Zeile.');
    for (const [n,t] of Object.entries(all)) lines.push(`- ${n}: ${t.d}`);
  }
  return lines.join('\n');
}
function declarations(c) {
  const all={...TOOLS,...(c.pending?PENDING_TOOLS:{}),...(c.state?.quiet?QUIET_TOOLS:{})};
  if (c.state?.quiet) delete all.ruhe;
  return Object.entries(all).map(([name,t])=>({name,description:t.d,...(t.p?{parameters:t.p}:{})}));
}
function contents(c) {
  const out=(c.hist||[]).map(([role,text])=>({role,parts:[{text}]}));
  out.push({role:'user',parts:[{text:c.say}]});
  return out;
}

// ---- Abruf -----------------------------------------------------------------------------------
let calls=0,budget=0;
async function generate(model,body) {
  if (calls>=budget) throw Error('budget');
  calls++;
  const t0=Date.now();
  const r=await fetch(API+model+':generateContent',{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':apiKey},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
  const ms=Date.now()-t0;
  const json=await r.json().catch(()=>({}));
  return {status:r.status,ms,json};
}
const thinking=(model,level)=>level===''||(!level&&model.includes('lite'))?{}:{thinkingConfig:{thinkingLevel:level||(model.includes('3.8')?'low':'minimal')}};
const CONFIGS={
  'B-lite':{variant:'B',model:'gemini-3.5-flash-lite'},
  'B-38':{variant:'B',model:'gemini-3.8-flash'},
  'B-38m':{variant:'B',model:'gemini-3.8-flash',thinking:'minimal'},
  'B-36m':{variant:'B',model:'gemini-3.6-flash',thinking:'minimal'},
  'B-3':{variant:'B',model:'gemini-3-flash-preview'},
  'C-lite':{variant:'C',model:'gemini-3.5-flash-lite'},
  'C-3':{variant:'C',model:'gemini-3-flash-preview'},
  'A-lite':{variant:'A',model:'gemini-3.5-flash-lite'},
  'A-38':{variant:'A',model:'gemini-3.8-flash'},
};

async function runCase(cfg,c) {
  const body={systemInstruction:{parts:[{text:system(c,cfg.variant)}]},contents:contents(c),generationConfig:{...thinking(cfg.model,cfg.thinking)}};
  if (cfg.variant==='B') {
    body.tools=[{functionDeclarations:declarations(c)}];
    body.toolConfig={functionCallingConfig:{mode:'AUTO'}};
  }
  if (cfg.variant==='C') {
    // Sprechen ist selbst ein Werkzeug; das Modell muss in jedem Zug mindestens eines aufrufen.
    body.tools=[{functionDeclarations:[{name:'sprechen',description:'Das, was du jetzt laut zum Piloten sagst.',parameters:S({text:str('gesprochener Satz')},['text'])},...declarations(c)]}];
    body.toolConfig={functionCallingConfig:{mode:'ANY'}};
  }
  const first=await generate(cfg.model,body);
  const parts=first.json?.candidates?.[0]?.content?.parts||[];
  let text=parts.filter(p=>typeof p.text==='string' && !p.thought).map(p=>p.text).join('').trim();
  let tools=parts.filter(p=>p.functionCall).map(p=>({name:p.functionCall.name,args:p.functionCall.args}));
  if (cfg.variant==='C') {
    text=tools.filter(t=>t.name==='sprechen').map(t=>t.args?.text||'').join(' ').trim();
    tools=tools.filter(t=>t.name!=='sprechen');
  }
  if (cfg.variant==='A') {
    tools=[...text.matchAll(/\[AKTION:\s*([a-z_]+)\]/g)].map(m=>({name:m[1]}));
    text=text.replace(/\[AKTION:[^\]]*\]/g,'').trim();
  }
  const out={cfg:cfg.name,model:cfg.model,case:c.id,status:first.status,ms:first.ms,text,tools,finish:first.json?.candidates?.[0]?.finishReason,
    usage:first.json?.usageMetadata?{in:first.json.usageMetadata.promptTokenCount,out:first.json.usageMetadata.candidatesTokenCount,think:first.json.usageMetadata.thoughtsTokenCount||0}:null};
  if (first.status!==200) out.error=JSON.stringify(first.json?.error||{}).slice(0,300);
  // Zweiter Zug nur in B und nur, wenn ausschließlich lesende Werkzeuge gerufen wurden.
  const reads=tools.filter(t=>TOOLS[t.name]?.kind==='read');
  if (cfg.variant!=='A' && reads.length && reads.length===tools.length && calls<budget) {
    const answered=parts.filter(p=>p.functionCall).map(p=>p.functionCall.name==='sprechen'?{functionResponse:{name:'sprechen',response:{gesprochen:true}}}:
      {functionResponse:{name:p.functionCall.name,response:MOCK[p.functionCall.name]||{}}});
    const next={...body,contents:[...body.contents,{role:'model',parts},{role:'user',parts:answered}]};
    const second=await generate(cfg.model,next);
    const p2=second.json?.candidates?.[0]?.content?.parts||[];
    const said=p2.filter(p=>p.functionCall?.name==='sprechen').map(p=>p.functionCall.args?.text||'').join(' ');
    out.second={status:second.status,ms:second.ms,text:(p2.filter(p=>typeof p.text==='string' && !p.thought).map(p=>p.text).join('')+said).trim(),
      tools:p2.filter(p=>p.functionCall).map(p=>p.functionCall.name),signature:parts.some(p=>p.thoughtSignature)};
    if (second.status!==200) out.second.error=JSON.stringify(second.json?.error||{}).slice(0,300);
  }
  const got=new Set(out.tools.map(t=>t.name));
  const exp=c.exp.filter(Boolean);
  const okSet=new Set([...exp,...(c.ok||[])]);
  out.verdict=first.status!==200?'error':!exp.length && !c.exp.includes('') ?
    (got.size===0?'hit':[...got].every(n=>okSet.has(n))?'tolerated':[...got].some(n=>(TOOLS[n]||PENDING_TOOLS[n]||QUIET_TOOLS[n])?.kind!=='read')?'false_action':'extra_read') :
    (exp.some(n=>got.has(n))||(c.exp.includes('')&&got.size===0)?([...got].every(n=>okSet.has(n))?'hit':'hit_extra'):got.size?'wrong':'missed');
  return out;
}

async function main() {
  budget=Number(process.argv[2]);
  if (!Number.isInteger(budget) || budget<1 || budget>300) throw Error('Budget 1..300 angeben');
  if (!apiKey) throw Error('missing key');
  const names=(process.argv[3]||'B-lite,B-38,A-lite').split(',');
  const only=process.argv[4]?new Set(process.argv[4].split(',')):null;
  const dir=path.join(__dirname,'..','analysis','companion-rebuild-e1');
  fs.mkdirSync(dir,{recursive:true});
  const file=path.join(dir,new Date().toISOString().replace(/[:.]/g,'-')+'.jsonl');
  const summary={};
  for (const name of names) {
    const cfg={name,...CONFIGS[name]};
    if (!cfg.model) throw Error('unbekannte Konfig '+name);
    summary[name]={n:0,verdicts:{},ms:[],ms2:[]};
    for (const c of CASES) {
      if (only && !only.has(c.id)) continue;
      if (calls>=budget) break;
      let r;
      try { r=await runCase(cfg,c); } catch(e) { if (e.message==='budget') break; r={cfg:name,case:c.id,error:String(e.message||e)}; }
      fs.appendFileSync(file,JSON.stringify(r)+'\n');
      const s=summary[name]; s.n++; s.verdicts[r.verdict||'error']=(s.verdicts[r.verdict||'error']||0)+1;
      if (r.ms) s.ms.push(r.ms); if (r.second?.ms) s.ms2.push(r.second.ms);
      console.log(`${name.padEnd(7)} ${c.id.padEnd(11)} ${String(r.verdict||'error').padEnd(12)} ${String(r.ms||'-').padStart(5)}ms ${(r.tools||[]).map(t=>t.name).join('+')||'-'} | ${(r.text||r.error||'').replace(/\s+/g,' ').slice(0,90)}${r.second?` || 2.: ${r.second.ms}ms ${r.second.text.replace(/\s+/g,' ').slice(0,80)}`:''}`);
    }
  }
  const pct=(a,q)=>{ if(!a.length) return '-'; const s=[...a].sort((x,y)=>x-y); return s[Math.min(s.length-1,Math.floor(q*s.length))]; };
  for (const [name,s] of Object.entries(summary)) console.log(`\n${name}: n=${s.n} ${JSON.stringify(s.verdicts)} p50=${pct(s.ms,.5)} p95=${pct(s.ms,.95)} zweiter p50=${pct(s.ms2,.5)}`);
  console.log(`\nAbrufe: ${calls}/${budget} · Datei: ${path.relative(process.cwd(),file)}`);
}
if (require.main===module) main().catch(e=>{ console.error(e.message); process.exit(1); });
module.exports={TOOLS,PENDING_TOOLS,QUIET_TOOLS,MOCK,CASES,system,declarations,S,str};
