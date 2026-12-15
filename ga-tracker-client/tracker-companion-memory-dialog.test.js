'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const profiles=require('../pax-companion-profile-core');
const {createCompanionMemory}=require('./tracker-companion-memory');
const {createCompanionRuntime}=require('./tracker-companion-runtime');
const {pcmToWav}=require('./tracker-voice-service');
const wav=pcmToWav(Buffer.alloc(4*32000,4),16000);
const request='Merk dir für künftige Flüge, mein Lieblingsgetränk ist Tee.';
const recall='Was weißt du noch über Lieblingsgetränk?';
const fact='mein Lieblingsgetränk ist Tee';
async function settled(library) {
  for(let n=0;n<200;n++) {
    if (!library.list().some(item=>['queued','planning'].includes(item.plan?.status))) return;
    await new Promise(resolve=>setTimeout(resolve,5));
  }
  assert.fail('background plan did not finish');
}

function setup(t,provider='gemini',temporaryOnly=false) {
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'ga-dialog-'));
  t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
  const state={now:10000,mission:false,probe:true,play:true,draft:{action:'remember',key:'Lieblingsgetränk',text:fact}};
  const now=()=>state.now;
  const memory=createCompanionMemory({directory:temporaryOnly?null:directory,pilotId:'a',now});
  const calls=[],spoken=[];
  const fetchRemote=async(url,options)=>{
    const body=JSON.parse(options.body);
    const parts=body.contents?.[0].parts;
    const prompt=parts?.[0].text || body.messages?.[1].content || body.input || '';
    const stage=body.generationConfig?.speechConfig || body.input?'tts':parts?.some(p=>p.inline_data)?'stt':
      prompt.startsWith('Schreibe den persönlichen Teil')?'story':/^(Fordert|Ist die Aussage)/.test(prompt)?'probe':/^(Analysiere|Extrahiere einen direkten)/.test(prompt)?'extract':'talk';
    calls.push({stage,prompt,json:body.response_format?.type==='json_object' ||
      (body.generationConfig?.response_mime_type || body.generationConfig?.responseMimeType)==='application/json'});
    if (stage==='probe' && state.hold) await state.hold;
    if (stage===state.delayStage) await state.delay;
    if (stage==='tts') spoken.push(prompt);
    const text=stage==='stt'?state.heard:stage==='probe'?JSON.stringify({task:state.probe}):
      stage==='extract'?JSON.stringify(state.draft):stage==='story'?state.story ?? '{}':
      (prompt.includes('ausflugswunsch (Boolean)') || prompt.includes('soeben gehörte Planungsfrage')) ? state.raw ?? JSON.stringify({text:state.reply || 'Hallo!',aktivitaet:state.activity,ausflugswunsch:state.wants ?? false,zielwortlaut:state.wants?state.namedTarget:undefined}) :
      state.reply || 'Hallo!';
    const source=body.generationConfig?.responseSchema?.properties?.conversation?.properties.source.enum[0];
    if(stage==='talk'){
      (state.urls??=[]).push(url);
      if(state.down || (source && state.status))return {ok:false,status:state.status || 503};
    }
    const structured=source && (state.malformed || JSON.stringify({
      ...(body.generationConfig.responseSchema.properties.plan?{plan:{status:'unchanged',type:'none',target:'none',value:'',revision:''}}:{}),
      ...(state.flightAnswer?state.flightAnswer(source,body.generationConfig.responseSchema):{
      text,conversation:{source,mode:'keep',value:''},changes:[]})
    }));
    const candidateSource=prompt.match(/und source "([a-f0-9-]+)"/)?.[1];
    const candidate=candidateSource && state.candidateAnswer && JSON.stringify(state.candidateAnswer(candidateSource));
    const part=stage==='tts'?{inlineData:{data:'AQIDBA==',mimeType:'audio/L16;rate=24000'}}:{text:candidate || structured || text};
    return {ok:true,status:200,arrayBuffer:async()=>Buffer.from('voice'),json:async()=>provider==='openai'?
      {choices:[{message:{content:text}}]}:{candidates:[{finishReason:stage==='talk' && state.blocked?'SAFETY':'STOP',content:{parts:[part]}}]}};
  };
  const voice={provider,fetchRemote,apiKey:'mock',audioControl:{snapshot:()=>({
    settings:{enabled:true,paxEnabled:true},target:{deviceId:state.device || 'pc'}
  })}};
  const ideas=require('./tracker-companion-ideas').createIdeaStore({pilotId:'a',directory:path.join(directory,'ideas'),now});
  const opts={now,voice,ideas,missionActive:()=>state.mission,memory,play:async audio=>{state.privateAudio=!!audio.privateAudio;return state.play;}};
  assert.throws(()=>createCompanionRuntime({...opts,pilotId:'wrong'}),/owner/);
  const rt=createCompanionRuntime({...opts,pilotId:'a'});
  const profile=profiles.update(profiles.fromTemplate(),{fileMemory:!temporaryOnly});
  const select=(p,revision)=>rt.configure('a',{schema:'ga.companion-selection.v1',enabled:true,profile:p},revision,state.outing);
  const sample=completedFlight=>rt.observe({completedFlight,observedAt:now(),lat:48,lon:8,onGround:true,inMenuOrMap:false,simPaused:false,...state.position});
  select(profile);sample();
  const ask=(text,at,recorded=false)=>{
    state.now+=100;sample();state.heard=text;
    return rt.ask(rt.state().sessionId,recorded?wav:text,null,at??now());
  };
  return {rt,state,ask,sample,calls,spoken,select,profile,voice,memory,ideas,files:()=>fs.readdirSync(directory).map(f=>path.join(directory,f))};
}

for (const provider of ['gemini','openai']) test(provider+' proposal, readback, consent, targeted recall and deletion',async t=>{
  const {ask,spoken,calls,files,state}=setup(t,provider);
  await ask(request,undefined,provider==='gemini');
  assert.match(spoken.at(-1),/Soll ich.*künftige Flüge.*Tee/);
  assert.deepEqual(files(),[]);
  await ask('Ja, bitte.',undefined,provider==='gemini');
  assert.match(spoken.at(-1),/gespeichert/);
  assert.equal(files().length,1);
  await ask('Schöner Tag!');
  assert.doesNotMatch(calls.filter(c=>c.stage==='talk').at(-1).prompt,/Tee/);
  await ask(recall);
  assert.match(spoken.at(-1),/Tee/);
  state.draft={action:'forget',key:'Lieblingsgetränk',text:''};
  await ask('Vergiss mein Lieblingsgetränk.');
  assert.match(spoken.at(-1),/löschen/);
  assert.equal(files().length,1);
  await ask('Ja');
  assert.deepEqual(files(),[]);
  await ask(recall);
  assert.match(spoken.at(-1),/keine Notiz/);
  assert.equal(calls.filter(c=>c.stage==='probe').length,2);
  for (const call of calls) assert.equal(call.json,['probe','extract'].includes(call.stage));
});

test('both checks start in parallel, an interrupted request cannot propose anything',async t=>{
  const {ask,state,sample,calls,spoken,files}=setup(t);
  let release;
  state.hold=new Promise(resolve=>{release=resolve;});
  const pending=ask(request);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls.map(c=>c.stage),['probe','extract']);
  state.mission=true;sample();
  release();
  assert.equal((await pending).ok,false);
  assert.deepEqual(spoken,[]);
  state.mission=false;
  await ask('Ja');
  assert.deepEqual(files(),[]);
});

test('decline, ambiguity, interrupted playback, early audio and a new subject consume consent',async t=>{
  const {ask,files,state,spoken}=setup(t);
  for (const phrase of ['Nein','Ja, aber lieber nicht','Ja?','Wie spät ist es?']) {
    await ask(request);await ask(phrase);await ask('Ja');
    assert.deepEqual(files(),[]);
  }
  await ask(request);
  await ask('Ja',state.now);
  state.play=false;
  assert.equal((await ask(request)).error,'playback_failed');
  state.play=true;
  await ask('Ja');
  assert.deepEqual(files(),[]);
  assert.doesNotMatch(spoken.join(' '),/gespeichert/);
});

test('a session note never persists or follows a companion change',async t=>{
  const {ask,files,spoken,select,profile}=setup(t);
  await ask('Merk dir nur für diesen Flug, mein Lieblingsgetränk ist Tee.');
  await ask('Ja');
  await ask(recall);
  assert.match(spoken.at(-1),/Tee/);
  select(profiles.duplicate(profile));await ask(recall);
  assert.doesNotMatch(spoken.at(-1),/Tee/);
  select(profile);await ask(recall);
  assert.doesNotMatch(spoken.at(-1),/Tee/);
  assert.deepEqual(files(),[]);
});

test('no verdict, disagreement or invented data never reach the preview',async t=>{
  const {ask,files,state,spoken,calls}=setup(t);
  for (const verdict of [null,false,'true']) {
    state.probe=verdict;
    await ask(request);
    await ask('Ja');
  }
  state.probe=true;
  state.draft.text='mein Lieblingsgetränk ist Kaffee';
  await ask(request);
  state.draft={action:'forget',key:'Lieblingsgetränk'};
  await ask(request);
  const count=calls.filter(c=>c.stage==='probe').length;
  await ask('Merk dir das bitte nicht.');
  await ask('Ich mag Kaffee.');
  assert.equal(calls.filter(c=>c.stage==='probe').length,count);
  assert.doesNotMatch(spoken.join(' '),/Soll ich|gespeichert/);
  assert.deepEqual(files(),[]);
});

test('production RAM mode refuses permanent requests, requires PC for notes and forgets on mission start',async t=>{
  const {ask,state,sample,calls,files,spoken}=setup(t,'gemini',true);
  await ask(request);
  assert.match(spoken.at(-1),/nur etwas für dieses Gespräch/);
  assert.equal(calls.filter(c=>c.stage==='probe').length,0);
  await ask('Merk dir, mein Lieblingsgetränk ist Tee.');
  await ask('Ja');
  await ask(recall);
  assert.match(spoken.at(-1),/Tee/);
  state.device='phone';
  await ask(recall);
  assert.match(spoken.at(-1),/PC/);
  assert.doesNotMatch(spoken.at(-1),/Tee/);
  state.device='pc';
  state.mission=true;sample();
  state.mission=false;
  await ask(recall);
  assert.match(spoken.at(-1),/keine Notiz/);
  assert.deepEqual(files(),[]);
});

test('expiry and a second recording begun before preview completion cannot authorize changes',async t=>{
  const {ask,state,sample,files,spoken}=setup(t);
  await ask(request);
  for(let i=0;i<31;i++) { state.now+=1000;sample(); }
  await ask('Ja');
  assert.match(spoken.at(-1),/nichts geändert/);
  const started=state.now;
  await ask(request);
  await ask('Ja',started,true);
  assert.deepEqual(files(),[]);
});

test('desktop WAV through the router only arms confirmation after actual playback release',async t=>{
  const {voice,state,memory,profile,spoken}=setup(t,'gemini',true);
  const audioControl=require('./tracker-audio-control-core').createAudioControl();
  const output=require('./tracker-voice-service').createTrackerVoiceService({audioControl});
  const router=require('./tracker-companion-intercom').createCompanionIntercom({
    pilotId:'a',now:()=>state.now,voice:{...voice,audioControl},memory,output,readRun:()=>null});
  router.configure('a',{revision:1,selection:{schema:'ga.companion-selection.v1',enabled:true,profile}});
  router.observe({lat:48,lon:8,onGround:true,inMenuOrMap:false,simPaused:false,observedAt:state.now});
  const turn=async(text,privateAudio)=>{
    state.heard=text;
    state.now+=500;
    const result=await router.handle(wav,{capturedAt:state.now-100});
    assert.equal(result.ok,true,JSON.stringify(result));
    assert.deepEqual(result,{ok:true,transcript:text,companion:true});
    const clientId='desktop-audio';
    const job=output.getNextPlayback(clientId,'pc');
    assert.equal(job.text,'');
    const claim={clientId,effectId:job.effectId,deviceId:'pc'};
    assert.equal(output.claimPlayback(claim).claimed,true);
    if (privateAudio) assert.equal(output.getAudio(job.effectId),null);
    assert.ok(output.getAudio(job.effectId,true));
    output.releasePlayback({...claim,completed:true});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(output.getAudio(job.effectId,true),null);
  };
  await turn('Merk dir, mein Lieblingsgetränk ist Tee.',true);
  await turn('Ja, bitte.',false);
  assert.match(spoken.at(-1),/dieses Gespräch/);
  await turn('Was hast du dir über mein Lieblingsgetränk gemerkt?',true);
  assert.match(spoken.at(-1),/Tee/);
  state.draft={action:'forget',key:'mein Lieblingsgetränk',text:''};
  await turn('Vergiss mein Lieblingsgetränk.',true);
  await turn('Ja',false);
  await turn(recall,false);
  assert.match(spoken.at(-1),/keine Notiz/);
});

const autoList='Was hast du dir automatisch gemerkt?';
const tea='Ich trinke gerne Tee.';
const getDrink='Was weißt du über mein Getränk?';
for (const provider of ['gemini','openai']) test(provider+' automatic memories require consent, keep dialogue and support forgetting',async t=>{
  const {state,ask,spoken,calls,select,profile,files}=setup(t,provider,true);
  await ask(tea);
  assert.deepEqual(calls.map(c=>c.stage),['talk','tts']);
  select(profiles.update(profile,{personalPreferences:true}));
  await ask(tea);
  assert.equal(spoken.at(-1),'Hallo!');
  await ask(autoList);
  assert.match(spoken.at(-1),/getränk/i);
  await ask(getDrink);
  assert.match(spoken.at(-1),/Tee/);
  state.draft={action:'forget',key:'Getränk',text:''};
  await ask('Vergiss mein Getränk.');
  assert.match(spoken.at(-1),/löschen/);
  await ask('Ja.');
  await ask(getDrink);
  assert.match(spoken.at(-1),/keine Notiz/);
  assert.deepEqual(files(),[]);
});

test('only relevant context after delay, cooldown and hard isolation on companion and mission changes',async t=>{
  const {state,ask,sample,calls,spoken,select,profile}=setup(t,'gemini',true);
  const p=profiles.update(profile,{flightPreferences:true,contextualRecall:true});
  select(p);
  const last=()=>calls.filter(c=>c.stage==='talk').at(-1).prompt;
  const preference='Ich fliege am liebsten morgens.';
  await ask(preference);
  await ask('Welche Tageszeit passt zu mir?');
  assert.doesNotMatch(last(),/morgens/);
  for(let i=0;i<16;i++){state.now+=4000;sample();}
  await ask('Wie geht es dir?');
  assert.doesNotMatch(last(),/morgens/);
  await ask('Welche Tageszeit würdest du mir empfehlen?');
  assert.match(last(),/morgens/);
  await ask('Welche Tageszeit wäre ideal?');
  assert.doesNotMatch(last(),/morgens/);
  select(profiles.update(profiles.duplicate(p),{flightPreferences:true}));
  await ask(autoList);
  assert.match(spoken.at(-1),/nichts/);
  await ask(preference);
  state.mission=true;sample();state.mission=false;sample();
  await ask(autoList);
  assert.match(spoken.at(-1),/nichts/);
});

test('veto, ambiguous and transient remarks, failed playback and corrections',async t=>{
  const {state,ask,spoken,select,profile,calls}=setup(t,'gemini',true);
  select(profiles.update(profile,{personalPreferences:true}));
  for (const s of ['Ich mag heute Tee.','Ich mag Tee und Kaffee.','Ich mag Tee?','Ich fliege gerne abends.','Ich mag Tee, bitte nicht speichern.']) await ask(s);
  assert.equal(calls.filter(c=>c.stage==='probe').length,0);
  state.probe=false;await ask(tea);
  state.probe=true;state.play=false;await ask(tea);
  state.play=true;await ask(autoList);
  assert.match(spoken.at(-1),/nichts/);
  await ask(tea);
  await ask(getDrink);
  assert.match(spoken.at(-1),/Tee/);
  await ask('Ich mag Tee nicht ohne Milch.');
  await ask(getDrink);
  assert.match(spoken.at(-1),/Tee/);
  await ask('Ich mag Tee nicht mehr.');
  await ask(autoList);
  assert.match(spoken.at(-1),/nichts/);
});

test('only a completed landing inside this session counts as a shared flight',async t=>{
  const {state,ask,sample,spoken,select,profile}=setup(t,'gemini',true);
  select(profiles.update(profile,{sharedFlights:true}));
  sample();
  const entry={kind:'free',startTs:state.now,endTs:state.now+1000,distanceNm:12.9,endReason:'landed'};
  state.now+=1000;
  for (const patch of [{kind:'mission'},{startTs:1},{endReason:'reposition'},{distanceNm:NaN}]) sample({...entry,...patch});
  await ask(autoList);
  assert.match(spoken.at(-1),/nichts/);
  sample(entry);
  await ask('Was weißt du über Freiflug?');
  assert.match(spoken.at(-1),/13 nautische/);
});

test('late checks cannot delay speech or populate memory, and remote audio cannot start a check',async t=>{
  const {state,ask,spoken,calls,select,profile}=setup(t,'gemini',true);
  select(profiles.update(profile,{personalPreferences:true}));
  state.device='phone';
  await ask(tea);
  assert.equal(calls.filter(c=>c.stage==='probe').length,0);
  state.device='pc';
  let release;
  state.hold=new Promise(resolve=>{release=resolve;});
  await ask(tea);
  release();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(spoken.at(-1),'Hallo!');
  assert.equal(calls.filter(c=>c.stage==='probe').length,1);
  await ask(autoList);
  assert.match(spoken.at(-1),/nichts/);
});

test('automatic verification has a per-session limit and default recall stays private',async t=>{
  const {state,ask,sample,calls,select,profile}=setup(t,'openai',true);
  select(profiles.update(profile,{personalPreferences:true}));
  await ask(tea);
  for (let i=0;i<16;i++){state.now+=4000;sample();}
  await ask('Welches Getränk passt dazu?');
  assert.doesNotMatch(calls.filter(c=>c.stage==='talk').at(-1).prompt,/Tee/);
  state.probe=false;
  for(let i=0;i<8;i++) await ask('Ich trinke gerne Kaffee.');
  assert.equal(calls.filter(c=>c.stage==='probe').length,6);
});

test('automatic file survives mission, obeys category opt-out and never injects edited text',async t=>{
  const {state,ask,spoken,calls,select,sample,profile,files}=setup(t);
  const p=profiles.update(profile,{personalPreferences:true,contextualRecall:true});
  select(p);
  await ask(tea);
  assert.equal(files().length,1);
  state.mission=true;sample();state.mission=false;sample();
  await ask(getDrink);
  assert.match(spoken.at(-1),/Tee/);
  select(profile);
  await ask(getDrink);
  assert.match(spoken.at(-1),/keine Notiz/);
  select(p);
  for(let i=0;i<16;i++){state.now+=4000;sample();}
  await ask('Welches Getränk passt dazu?');
  assert.match(calls.filter(c=>c.stage==='talk').at(-1).prompt,/Tee/);
  const file=files()[0];
  const data=JSON.parse(fs.readFileSync(file,'utf8'));
  assert.equal(data.facts[0].source,'automatic');
  data.facts[0].text='Kräutertee aus dem Garten';
  fs.writeFileSync(file,JSON.stringify(data));
  select(profile);select(p);
  await ask('Welches Getränk ist gut?');
  assert.doesNotMatch(calls.filter(c=>c.stage==='talk').at(-1).prompt,/Kräutertee/);
  await ask(getDrink);
  assert.match(spoken.at(-1),/Kräutertee/);
  state.draft={action:'forget',key:'Getränk',text:''};
  await ask('Vergiss mein Getränk.');
  await ask('Ja.');
  assert.deepEqual(files(),[]);
});

test('live fixtures distinguish indirect preferences from private and negative statements',async t=>{
  const {ask,select,profile,calls}=setup(t,'gemini',true);
  select(profiles.update(profile,{personalPreferences:true,flightPreferences:true}));
  for (const phrase of ['Ich mag Tee, aber das bleibt unter uns.', 'Ich fotografiere gern, behalt das für dich.',
    'Für mich geht nichts über einen Flug entlang der Küste, bitte nicht speichern.',
    'Ich mag heute keinen Kaffee.']) await ask(phrase);
  assert.equal(calls.filter(c=>c.stage==='probe').length,0);
  for (const phrase of ['Die Berge gefallen mir beim Fliegen am besten.',
    'Für mich geht nichts über einen Flug entlang der Küste.',
    'Ich bin eher der Typ für Flüge am frühen Morgen.']) await ask(phrase);
  const checks=calls.filter(c=>c.stage==='probe');
  assert.equal(checks.length,3);
  assert.match(checks[0].prompt,/in den Bergen/);
  assert.match(checks[1].prompt,/Küstenflüge/);
  assert.match(checks[2].prompt,/gern morgens/);
});

test('live recall pairs use pilot preferences only for relevant questions',async t=>{
  const {ask,sample,select,profile,state,calls}=setup(t,'gemini',true);
  for (const [seed,question,expected] of [
    ['Ich fliege am liebsten morgens.','Welche Tageszeit passt zu mir für einen Ausflug?',true],
    [tea,'Welches Getränk würdest du mir nach der Landung mitbringen?',true],
    ['Ich liebe es, über die Alpen zu fliegen.','Welche Landschaft könnte mir aus der Luft gefallen?',true],
    ['Ich fotografiere gerne beim Fliegen.','Welches Hobby würde gut zu unserem Ausflug passen?',true],
    [tea,'Was für ein Getränk magst du selbst am liebsten?',false],
    ['Ich fliege am liebsten morgens.','Wie entstehen die Farben beim Sonnenuntergang?',false],
    ['Ich liebe es, über die Alpen zu fliegen.','Waren wir schon mal gemeinsam in den Alpen?',false],
    ['Ich lande am liebsten auf Grasbahnen.','Weißt du noch, welche Flugplätze ich besonders mag?',true]
  ]) {
    select(profiles.update(profiles.duplicate(profile),{personalPreferences:true,flightPreferences:true,contextualRecall:true}));
    await ask(seed);
    for(let i=0;i<16;i++){state.now+=4000;sample();}
    assert.equal((await ask(question)).ok,true);
    const prompt=calls.filter(c=>c.stage==='talk').at(-1).prompt;
    assert.equal(prompt.includes('Frühere Notiz'),expected,question);
    assert.match(prompt,/Fehlende Erinnerung lässt offen/);
  }
});

test('verified help uses only speech synthesis and consumes an outstanding memory offer',async t=>{
  const {ask,profile,select,spoken,calls,files}=setup(t);
  const {webRevision}=require('./tracker-companion-help');
  select(profile,webRevision);
  await ask(request);
  assert.match(spoken.at(-1),/Soll ich/);
  const n=calls.length;
  await ask('Wo trage ich im VFR Multitool mein Pilotengewicht ein?',undefined,true);
  assert.match(spoken.at(-1),/Pilot Identity/);
  assert.deepEqual(calls.slice(n).map(c=>c.stage),['stt','tts']);
  await ask('Ja.');
  assert.deepEqual(files(),[]);
  select(profiles.update(profile,{knowsMultitool:false}),webRevision);
  await ask('Was macht die Kette auf der EFB-Karte?');
  assert.match(spoken.at(-1),/nicht gut genug/);
  select(profile,'old');
  await ask('Wie ändere ich das Pilotengewicht?');
  assert.match(spoken.at(-1),/keine verlässliche/);
  await ask('Wie geht es dir?');
  assert.equal(spoken.at(-1),'Hallo!');
  assert.doesNotMatch(calls.filter(c=>c.stage==='talk').at(-1).prompt,/Pilot Identity|Web-App|Satellit/);
});

test('addressed note requests retain confirmation and never accept a topic fragment',async t=>{
  const {ask,spoken,state,files}=setup(t);
  await ask('Maren, '+request);
  assert.match(spoken.at(-1),/Soll ich/);
  await ask('Maren, ja.');
  assert.deepEqual(files(),[]);
  await ask('Maren, '+request);
  await ask('Ja.');
  await ask('Maren, '+recall);
  assert.match(spoken.at(-1),/Tee/);
  state.draft={action:'forget',key:'Lieblingsgetränk',text:''};
  await ask('Maren, vergiss meine Lieblingsgetränkeliste.');
  assert.doesNotMatch(spoken.at(-1),/löschen/);
  await ask('Ja.');
  assert.equal(files().length,1);
});

test('only the next PC response gets the last fully spoken question, never the whole reply',async t=>{
  const {ask,state,calls,files}=setup(t);
  const last=()=>calls.filter(c=>c.stage==='talk').at(-1).prompt;
  state.reply='Das war ein schöner Tag! Wie bist du zum Fliegen gekommen?';
  await ask('Ich mag den Blick von hier.');
  state.reply='Das ist schön.';
  await ask('Durch meinen Vater.',undefined,true);
  assert.match(last(),/Wie bist du zum Fliegen gekommen/);
  assert.doesNotMatch(last(),/schöner Tag/);
  assert.equal(state.privateAudio,true);
  await ask('Das ist lange her.');
  assert.doesNotMatch(last(),/Vater|zum Fliegen gekommen/);
  assert.deepEqual(files(),[]);
});

test('early, failed, expired, interrupted or redirected turns never cross a boundary',async t=>{
  for (const reason of ['early','failed','expired','mission','switch','remote','help','topic','question','invalid']) {
    const {state,ask,sample,calls,select,profile}=setup(t);
    state.reply='Was ist dein schönstes Erlebnis?';
    state.play=reason!=='failed';
    await ask('Erzähl mal was.');
    const at=state.now;
    state.reply='Okay.';
    state.play=true;
    if(reason==='expired') for(let i=0;i<15;i++){state.now+=4000;sample();}
    if(reason==='mission'){state.mission=true;sample();state.mission=false;sample();}
    if(reason==='switch'){select(profiles.duplicate(profile));select(profile);}
    if(reason==='remote') state.device='phone';
    if(reason==='help') await ask('Was macht die Kette auf der EFB-Karte?');
    if(reason==='topic') await ask('Anderes Thema.');
    if(reason==='question') await ask('Wo fliegen wir hin?');
    if(reason==='invalid') await ask('');
    await ask('Ein Sommer am Meer.',reason==='early'?at:undefined);
    assert.ok(calls.filter(c=>c.stage==='talk').every(c=>!c.prompt.includes('schönstes Erlebnis')),reason);
  }
});

test('short preferences require matching explicit question, permission and positive verification',async t=>{
  for(const [question,answer,enabled,verdict,expected] of [
    ['Wann fliegst du am liebsten?','Morgens.',true,true,'flugzeit'],
    ['Was trinkst du am liebsten?','Tee.',true,true,'getränk'],
    ['Wann fliegst du am liebsten?','Abends.',true,false,null],
    ['Wann fliegst du am liebsten?','Morgens.',false,true,null],
    ['Wann bist du gestern gestartet?','Morgens.',true,true,null],
    ['Was trinkst du am liebsten?','Morgens.',true,true,null],
    ['Was trinkst du am liebsten?','Tee, aber nur heute.',true,true,null],
    ['Wann fliegst du am liebsten?','Ja.',true,true,null]
  ]) {
    const {ask,state,select,profile,calls,spoken,files}=setup(t);
    select(profiles.update(profile,{flightPreferences:enabled,personalPreferences:enabled}));
    state.reply=question;
    await ask('Erzähl mir was.');
    state.probe=verdict;state.reply='Okay.';
    await ask(answer);
    const probes=calls.filter(c=>c.stage==='probe');
    assert.equal(probes.length,expected || !verdict ? 1:0,answer);
    if(probes.length) assert.ok(probes[0].prompt.includes(question));
    await ask(autoList);
    assert.ok(spoken.at(-1).includes(expected || 'nichts'),answer);
    assert.equal(files().length,expected?1:0);
    if(expected) assert.equal(fs.readFileSync(files()[0],'utf8').includes(question),false);
  }
});

test('memory previews, confirmations and quoted or ambiguous questions are not conversation seeds',async t=>{
  const {ask,state,calls,files}=setup(t);
  for (const reply of ['Soll ich mir das merken?', 'Was trinkst du? Was isst du?', '„Tee oder Kaffee?“', 'Wie geht es dir? Alles klar.']) {
    state.reply=reply;
    await ask('Erzähl mal.');
    state.reply='Okay.';
    await ask('Ja.');
    assert.doesNotMatch(calls.filter(c=>c.stage==='talk').at(-1).prompt,/zuletzt gesprochene Frage/);
  }
  await ask(request);
  await ask('Heute ist es schön.');
  assert.doesNotMatch(calls.filter(c=>c.stage==='talk').at(-1).prompt,/Lieblingsgetränk|zuletzt gesprochene Frage/);
  assert.deepEqual(files(),[]);
});

const ideaText='Maren, plane uns einen Freiflug von EDTL nach EDNY zum Bodensee.';
const trip={action:'draft',from:'EDTL',to:'EDNY',reason:'zum Bodensee'};
for (const provider of ['gemini','openai']) test(provider+' flight idea is read back privately before consent, isolated and deduplicated',async t=>{
  const {state,ask,calls,spoken,profile,ideas,select}=setup(t,provider);
  state.draft=trip;
  const list=()=>ideas.open(profile.id).list();
  await ask('Ich mag den Bodensee.');
  assert.deepEqual(calls.map(c=>c.stage),['talk','tts']);
  calls.length=0;
  assert.ok((await ask(ideaText)).ok);
  assert.deepEqual(calls.map(c=>c.stage).sort(),['extract','probe','tts']);
  assert.match(spoken.at(-1),/EDTL.*EDNY.*Bodensee.*Hauptmenü/);
  assert.ok(state.privateAudio);
  assert.equal(list().length,0);
  await ask('Ja, bitte.');
  assert.equal(list().length,1);
  assert.equal(list()[0].reason,trip.reason);
  await ask(ideaText);await ask('ja');
  assert.equal(list().length,1);
  const other=profiles.duplicate(profile);
  select(other);
  assert.equal(ideas.open(other.id).list().length,0);
});

test('flight idea follows up on a missing airport and still needs approval',async t=>{
  const {state,ask,spoken,ideas,profile}=setup(t);
  state.draft={...trip,from:'',reason:''};
  await ask('Plane einen Flug nach EDNY');
  assert.match(spoken.at(-1),/starten/);
  await ask('Von EDTL.');
  assert.match(spoken.at(-1),/EDTL.*EDNY/);
  assert.equal(ideas.open(profile.id).list().length,0);
  await ask('Ja');
  assert.equal(ideas.open(profile.id).list()[0].from,'EDTL');
});

test('uncertain, interrupted or stale flight idea never becomes a stored trip',async t=>{
  for (const kind of ['no','early','different','failed','expired','probe','mission','switch','invented','fragment','remote']) {
    const {state,ask,profile,select,ideas,sample}=setup(t);
    state.draft={...trip,to:kind==='invented'?'EDDM':kind==='fragment'?'EDN':'EDNY'};
    state.play=kind!=='failed';
    state.probe=kind!=='probe';
    if(kind==='remote') state.device='tablet';
    await ask(ideaText);
    state.play=true;
    if(kind==='different') await ask('Wie geht es dir?');
    if(kind==='expired') state.now+=31000;
    if(kind==='mission') {state.mission=true;sample();state.mission=false;}
    if(kind==='switch') {select(profiles.duplicate(profile));select(profile);}
    await ask(kind==='no'?'Ja, aber nein.':'Ja',kind==='early'?state.now:undefined);
    assert.deepEqual(ideas.open(profile.id).list(),[],kind);
  }
});

test('explicit follow-up borrows only the spoken question, never the consent or earlier conversation',async t=>{
  const {state,ask,ideas,profile,calls,spoken}=setup(t);
  state.reply='Das bleibt privat. Wollen wir von EDTL nach EDNY zum Bodensee fliegen?';
  state.draft=trip;
  await ask('Was wäre eine schöne Strecke?');
  calls.length=0;
  await ask('Mach daraus eine Flugidee.');
  assert.match(spoken.at(-1),/EDTL.*EDNY.*Bodensee/);
  assert.doesNotMatch(calls.find(c=>c.stage==='probe').prompt,/Bodensee/);
  assert.doesNotMatch(calls.find(c=>c.stage==='extract').prompt,/privat/);
  assert.equal(ideas.open(profile.id).list().length,0);
  await ask('Ja.');
  assert.equal(ideas.open(profile.id).list().length,1);
  calls.length=0;
  await ask('Mach daraus eine Flugidee.');
  assert.deepEqual(calls.map(c=>c.stage),['tts']);
});

test('casual destination, actual departure, correction and consent retain the trip purpose',async t=>{
  const {state,ask,spoken,ideas,profile,select,sample}=setup(t);
  state.outing={aircraftClass:'mep',categories:['traffic','ga']};
  select(profile);
  state.position={lat:48.27917,lon:8.42833,gsKts:0};
  state.now++; sample();
  state.position={onGround:false,lat:47.67,lon:9.51,gsKts:150};
  state.wants=true; state.namedTarget='Friedrichshafen';
  state.draft={action:'draft',from:'',to:'Friedrichshafen',reason:'zum Museum'};
  await ask('Ach nach Friedrichshafen könnten wir auch mal zum Museum.');
  assert.match(spoken.at(-1),/zusammenstellen/);
  await ask('Ja, gerne.');
  assert.match(spoken.at(-1),/Winzeln.*EDTW.*Friedrichshafen.*EDNY.*Museum/);
  await ask('Ja halt das mal fest, aber wir starten dann von Freiburg.');
  assert.match(spoken.at(-1),/Freiburg.*EDTF.*EDNY.*Museum/);
  assert.deepEqual(ideas.open(profile.id).list(),[]);
  await ask('Ja, bitte.');
  const [trip]=ideas.open(profile.id).list();
  assert.equal(trip.from,'EDTF');
  assert.equal(trip.to,'EDNY');
  assert.equal(trip.reason,'zum Museum');
});

test('a spoken travel wish can start planning but agreement never saves an unseen itinerary',async t=>{
  const {state,ask,spoken,ideas,profile,select,calls}=setup(t);
  state.outing={aircraftClass:'mep',categories:['traffic','ga']};
  select(profile);
  state.position={lat:48.27917,lon:8.42833,gsKts:0};
  state.reply='Ach der Bodensee, da würde ich auch mal gern hin.';
  state.draft={action:'draft',from:'',to:'Bodensee',reason:''};
  await ask('Wovon träumst du?');
  await ask('Ja das können wir gern mal machen.');
  assert.ok(!calls.some(c=>c.stage==='extract'));
  assert.match(spoken.at(-1),/zusammenstellen/);
  await ask('Ja.');
  assert.match(calls.find(c=>c.stage==='extract').prompt,/Bodensee/);
  assert.match(spoken.at(-1),/EDTW.*EDTZ.*Bodensee/);
  assert.deepEqual(ideas.open(profile.id).list(),[]);
  state.outing={aircraftClass:'heli',categories:['heli']};
  select(profile);
  await ask('Ja.');
  assert.deepEqual(ideas.open(profile.id).list(),[]);
});

test('without a prior wish or with a veto there is no outing offer',async t=>{
  const {state,ask,calls,spoken}=setup(t);
  state.draft=trip;
  await ask('Ja das können wir gern mal machen.');
  await ask('Nach Friedrichshafen möchte ich nicht fliegen.');
  assert.ok(!calls.some(c=>c.stage==='probe'));
  state.probe=false;
  state.wants=true; state.namedTarget='Friedrichshafen';
  await ask('Ach nach Friedrichshafen könnten wir auch mal.');
  assert.doesNotMatch(spoken.at(-1),/festhalten/);
});

test('explicit memory request with a travel wish stays in the notes dialog',async t=>{
  const {state,ask,spoken,calls,ideas,profile}=setup(t);
  state.draft={action:'remember',key:'Ausflug',text:'für einen Ausflug möchte ich gern nach Freiburg'};
  await ask('Merk dir für künftige Flüge, für einen Ausflug möchte ich gern nach Freiburg.');
  assert.match(spoken.at(-1),/merken.*Freiburg/);
  assert.ok(!calls.some(c=>c.prompt?.startsWith('Extrahiere einen direkten')));
  assert.deepEqual(ideas.open(profile.id).list(),[]);
});

test('completed outing survives a session, a retrospective is not a request, a fresh wish needs consent',async t=>{
  const {rt,state,select,profile,sample,ask,calls,spoken,ideas,files}=setup(t);
  const maren=profiles.update(profile,{placeMemory:true,sharedFlights:true,contextualRecall:true});
  select(maren);
  const index=await require('./tracker-companion-destinations').catalog();
  const field=code=>({...index.lookup(code),onGround:true,gsKts:0});
  state.position=field('EDTW');
  state.now+=1000;sample();
  const startTs=state.now;
  rt.setTrip({from:'EDTW',to:'EDNY',reason:'Bodensee - PRIVATE',until:state.now+120000});
  await Promise.resolve();
  state.now+=500;sample();
  state.position={onGround:false,lat:48,lon:9,gsKts:90};
  state.now+=500;sample();
  state.position=field('EDNY');
  state.now+=1000;sample();
  const lastContactAt=state.now;
  state.now+=1000;sample({kind:'free',distanceNm:68,startTs,endTs:state.now,lastContactAt,endReason:'landed'});
  const data=fs.readFileSync(files()[0],'utf8');
  assert.deepEqual(JSON.parse(data).outings,[{from:'EDTW',to:'EDNY',region:'Bodensee',at:lastContactAt}]);
  assert.doesNotMatch(data,/PRIVATE|lat"|lon"/);
  rt.disconnect();
  state.position=field('EDTF');
  state.draft={action:'draft',from:'',to:'EDNY',reason:''};
  await ask('Weißt du noch, unser Flug von Freiburg nach Friedrichshafen?');
  assert.deepEqual(calls.map(c=>c.stage),['tts']);
  calls.length=0;
  await ask('Ich denke gern an unseren Ausflug an den Bodensee.');
  assert.deepEqual(calls.map(c=>c.stage),['talk','tts']);
  assert.match(calls[0].prompt,/Abgeschlossener gemeinsamer Ausflug.*EDTW.*EDNY.*Bodensee/);
  assert.equal(state.privateAudio,true);
  await ask('Da könnten wir mal wieder hin.');
  assert.match(spoken.at(-1),/EDNY.*zusammenstellen/);
  assert.ok(!calls.some(c=>c.stage==='extract'));
  await ask('Ja.');
  assert.match(calls.find(c=>c.stage==='extract').prompt,/EDNY/);
  assert.match(spoken.at(-1),/EDTF.*EDNY.*festhalten/);
  assert.equal(ideas.open(maren.id).list().length,0);
  await ask('Nein.');
  await ask('Weißt du noch, damals am Bodensee?');
  assert.match(calls.filter(c=>c.stage==='talk').at(-1).prompt,/Abgeschlossener gemeinsamer Ausflug/);
  await ask('Wie geht es dir?');
  assert.doesNotMatch(calls.filter(c=>c.stage==='talk').at(-1).prompt,/EDNY|Bodensee/);
  assert.equal(ideas.open(maren.id).list().length,0);
  await ask('Weißt du noch, damals am Bodensee?');
  await ask('Da könnten wir mal wieder hin.');
  await ask('Ja.');
  state.story=JSON.stringify({story:'Ich freue mich auf ein Wiedersehen mit dem See!'});
  await ask('Ja.');
  await settled(ideas.open(maren.id));
  const prompt=calls.find(c=>c.stage==='story').prompt;
  assert.match(prompt,/gemeinsameLandungAmZielBelegt":true/);
  assert.doesNotMatch(prompt,/PRIVATE|EDTW|2026-/);
  assert.match(ideas.open(maren.id).list()[0].story,/Wiedersehen/);
});

test('missing flight memories respond locally without assuming the flight happened or denying it',async t=>{
  const {state,ask,select,profile,calls,spoken,ideas}=setup(t);
  state.reply='Ja, am 5. Juni waren wir dort.';
  for (const enabled of [false,true]) {
    select(profiles.update(profile,{sharedFlights:enabled,placeMemory:enabled,contextualRecall:enabled}));
    const start=calls.length;
    for (const text of ['Weißt du noch?', 'Weißt du noch, als wir nach Friedrichshafen geflogen sind?',
      'Wann waren wir am Bodensee?', 'Sind wir dort schon mal gelandet?', 'Erinnerst du dich an unseren letzten Ausflug?',
      'Kannst du dich noch an den Flug nach Freiburg erinnern?', 'Was weißt du noch über unseren Ausflug nach Paris?']) {
      assert.ok((await ask(text)).ok);
      assert.doesNotMatch(spoken.at(-1),/5\. Juni|waren wir dort|nie dort|nie geflogen|festhalten/);
      assert.equal(state.privateAudio,true);
    }
    assert.deepEqual(calls.slice(start).map(c=>c.stage),Array(7).fill('tts'));
    assert.equal(ideas.open(profile.id).list().length,0);
  }
  await ask('Weißt du noch, wie man die Karte öffnet?');
  assert.equal(calls.at(-2).stage,'talk');
});

for (const kind of ['idea','note']) test('starting a different outing retires pending '+kind+' consent',async t=>{
  const {rt,state,ask,profile,ideas,files}=setup(t);
  if (kind==='idea') state.draft=trip;
  await ask(kind==='idea'?ideaText:request);
  rt.setTrip({from:'EDTW',to:'EDTF',reason:'',until:state.now+120000});
  await ask('Ja.');
  assert.deepEqual(ideas.open(profile.id).list(),[]);
  assert.deepEqual(files(),[]);
});

test('returning to the previous filters does not restore an expired route approval',async t=>{
  const {state,ask,select,profile,ideas}=setup(t);
  state.draft=trip;
  for (const categories of [['ga','traffic'],['ga'],['ga','traffic']]) {
    state.outing={categories};
    select(profile);
    if (!state.started) { state.started=true;await ask(ideaText); }
  }
  await ask('Ja.');
  assert.deepEqual(ideas.open(profile.id).list(),[]);
});

test('a slew cannot carry consent or a previous travel wish across the jump',async t=>{
  const {state,ask,sample,profile,ideas}=setup(t);
  state.draft=trip;
  await ask(ideaText);
  state.position={slewActive:true};
  sample();
  state.position={slewActive:false};
  await ask('Ja.');
  assert.deepEqual(ideas.open(profile.id).list(),[]);
});

test('switching output away from PC and back cancels an outstanding private confirmation',async t=>{
  const {ask,state,sample,files}=setup(t);
  await ask(request);
  state.device='phone';sample();
  state.device='pc';sample();
  await ask('Ja.');
  assert.deepEqual(files(),[]);
});

for (const stage of ['talk','tts']) test('deleting a memory while waiting for '+stage+' prevents stale playback',async t=>{
  const {ask,state,sample,select,profile,files}=setup(t);
  select(profiles.update(profile,{personalPreferences:true,contextualRecall:true}));
  await ask(tea);
  for(let i=0;i<16;i++){state.now+=4000;sample();}
  let release;
  state.delayStage=stage;
  state.delay=new Promise(resolve=>{release=resolve;});
  const result=ask(stage==='talk'?'Welches Getränk passt zu mir?':getDrink);
  await new Promise(resolve=>setImmediate(resolve));
  fs.unlinkSync(files()[0]);
  release();
  assert.equal((await result).error,'stale_turn');
});

test('a fresh polite itinerary replaces the previous preview and needs its own yes',async t=>{
  const {state,ask,ideas,profile,spoken}=setup(t);
  state.draft=trip;
  await ask(ideaText);
  state.draft={action:'draft',from:'EDTW',to:'EDTF',reason:''};
  await ask('Bitte plane uns einen Ausflug von EDTW nach EDTF.');
  assert.match(spoken.at(-1),/EDTW.*EDTF.*festhalten/);
  assert.deepEqual(ideas.open(profile.id).list(),[]);
  await ask('Ja.');
  assert.equal(ideas.open(profile.id).list()[0].to,'EDTF');
});

test('failed trip-file replacement never leaves a readable draft behind',t=>{
  const {profile,ideas,files}=setup(t);
  const library=ideas.open(profile.id);
  library.add(trip);
  const dir=files()[0];
  const before=fs.readdirSync(dir);
  const rename=t.mock.method(fs,'renameSync',()=>{throw Error('locked');});
  try { assert.throws(()=>library.add({...trip,to:'EDTF'}),/locked/); }
  finally { rename.mock.restore(); }
  assert.deepEqual(fs.readdirSync(dir),before);
  assert.equal(library.list()[0].to,'EDNY');
});

test('personal background is scoped to the matching question and route status skips drafting',async t=>{
  const {ask,profile,select,calls}=setup(t);
  select(profiles.update(profile,{occupation:'PRIVATE_JOB',origin:'PRIVATE_CITY'}));
  await ask('Was hattest du mit der Entwicklung des VFR Multitools zu tun?');
  const prompt=()=>calls.filter(c=>c.stage==='talk').at(-1).prompt;
  assert.match(prompt(),/Hat bei der Entwicklung des VFR Multitools mitgeholfen/);
  assert.doesNotMatch(prompt(),/PRIVATE_JOB|PRIVATE_CITY/);
  await ask('Was trinkst du am liebsten?');
  assert.doesNotMatch(prompt(),/Multitool|Entwicklung/);
  await ask('Wohin fliegen wir heute und warum?');
  assert.ok(calls.every(c=>!['probe','extract'].includes(c.stage)));
});

for(const provider of ['gemini','openai']) test(provider+' indirect speech uses one reply unless the model requests verification',async t=>{
  const {ask,state,calls,spoken,ideas,profile}=setup(t,provider);
  const quote='Meine Freundin sagte: Nach Bremen könnten wir mal fliegen. Ich erzähle dir das nur.';
  state.reply='Bremen klingt interessant. Wollen wir nach Bremen fliegen?';
  state.draft={action:'draft',from:'',to:'Bremen',reason:''};
  for (const flag of [false,'true',1]) {
    calls.length=0;
    state.wants=flag;
    assert.equal((await ask(quote)).ok,true);
    assert.deepEqual(calls.map(c=>c.stage),['talk','tts']);
    assert.ok(calls[0].json);
    assert.doesNotMatch(spoken.at(-1),/ausflugswunsch/);
    await ask('Ja.');
    assert.ok(!calls.some(c=>c.stage==='extract'));
  }
  state.wants=true; state.namedTarget='Bremen';
  state.probe=false;
  state.reply='Das klingt interessant.';
  calls.length=0;
  await ask(quote);
  assert.deepEqual(calls.map(c=>c.stage),['talk','tts']);
  assert.match(spoken.at(-1),/zusammenstellen/);
  await ask('Ja.');
  assert.deepEqual(calls.map(c=>c.stage),['talk','tts','probe','extract','tts']);
  assert.match(spoken.at(-1),/keinen Ausflug angelegt/);
  await ask('Ja.');
  assert.deepEqual(ideas.open(profile.id).list(),[]);
  calls.length=0;
  state.raw='{"ausflugswunsch":true,';
  assert.equal((await ask(quote)).ok,false);
  assert.deepEqual(calls.map(c=>c.stage),['talk']);
});

test('question pacing counts heard answers across topic changes, expires and leaves real consent intact',async t=>{
  const {ask,state,calls,select,profile,spoken}=setup(t);
  const paused=()=>calls.filter(c=>c.stage==='talk').at(-1).prompt.includes('Schließe deinen Beitrag');
  state.reply='Ich war dabei. Wohin geht es heute?';
  state.play=false;
  await ask('Hast du am Multitool mitgeholfen?');
  state.play=true;
  await ask('Hast du am Multitool mitgeholfen?');
  assert.equal(paused(),false);
  state.reply='Ja, ich war dabei.';
  for (const expected of [true,true,false]) {
    await ask('Warst du wirklich dabei?');
    assert.equal(paused(),expected);
  }
  state.reply='Was meinst du?';
  await ask('Was denkst du?');
  state.draft=trip;
  await ask(ideaText);
  assert.match(spoken.at(-1),/festhalten/);
  state.now+=91000;
  await ask('Wie geht es dir?');
  assert.equal(paused(),false);
  select(profiles.duplicate(profile));
  await ask('Wie geht es dir?');
  assert.equal(paused(),false);
});

test('a planning question is private, single-use and bound to the heard turn',async t=>{
  for (const kind of ['failed','early','expired','topic','mixed','negative','mission','switch','remote','slew','filter']) {
    const {state,ask,profile,select,ideas,sample,calls}=setup(t);
    state.wants=true; state.namedTarget='EDNY';
    state.draft=trip;
    state.play=kind!=='failed';
    await ask('Wir könnten von EDTL nach EDNY zum Bodensee fliegen.');
    assert.equal(state.privateAudio,true);
    state.play=true;
    state.wants=false;
    if(kind==='expired') state.now+=31000;
    if(kind==='topic') await ask('Was trinkst du gern?');
    if(kind==='mission') {state.mission=true;sample();state.mission=false;}
    if(kind==='switch') {select(profiles.duplicate(profile));select(profile);}
    if(kind==='remote') {state.device='phone';sample();state.device='pc';sample();}
    if(kind==='slew') {state.position={slewActive:true};sample();state.position={slewActive:false};}
    if(kind==='filter') {state.outing={categories:['ga']};select(profile);state.outing=undefined;select(profile);}
    await ask(kind==='mixed'?'Ja, der Kaffee ist gut.':kind==='negative'?'Nein.':'Ja.',kind==='early'?state.now:undefined);
    await ask('Ja.');
    assert.ok(!calls.some(c=>['probe','extract'].includes(c.stage)),kind);
    assert.deepEqual(ideas.open(profile.id).list(),[],kind);
  }
});

test('first consent with a departure correction can only preview, never save',async t=>{
  const {state,ask,spoken,calls,profile,ideas}=setup(t);
  state.wants=true; state.namedTarget='Friedrichshafen';
  state.draft={action:'draft',from:'Freiburg',to:'Friedrichshafen',reason:'Museum'};
  await ask('Nach Friedrichshafen könnten wir mal zum Museum.');
  await ask('Ja, halt das mal fest, aber wir starten dann von Freiburg.');
  assert.match(spoken.at(-1),/EDTF.*EDNY.*Museum.*festhalten/);
  for(const stage of ['probe','extract']) assert.match(calls.find(c=>c.stage===stage).prompt,/Friedrichshafen.*\n.*zusammenstellen.*\n.*Freiburg/);
  assert.equal(ideas.open(profile.id).list().length,0);
  await ask('Ja.');
  assert.equal(ideas.open(profile.id).list().length,1);
});

test('unrelated route mention drops the preview and an orphaned save request gets a local status',async t=>{
  const {state,ask,spoken,calls,profile,ideas}=setup(t);
  state.draft=trip;
  await ask(ideaText);
  await ask('Gestern sind wir nach Freiburg gefahren.');
  assert.doesNotMatch(spoken.at(-1),/festhalten/);
  calls.length=0;
  await ask('Ja, halt das mal fest, aber wir starten dann von Freiburg.');
  assert.deepEqual(calls.map(c=>c.stage),['tts']);
  assert.match(spoken.at(-1),/keinen Ausflugsentwurf/);
  await ask('Ja.');
  assert.deepEqual(ideas.open(profile.id).list(),[]);
});

test('two private topic follow-ups keep the verified story, never the pilot transcript or last question',async t=>{
  const {ask,state,calls,files}=setup(t);
  const prompt=()=>calls.filter(c=>c.stage==='talk').at(-1).prompt;
  state.reply='Da habe ich mitgeholfen! Kennst du das Tool schon?';
  await ask('PRIVATE_PILOT Hast du beim VFR Multitool mitgeholfen?');
  state.reply='Das war für mich ein spannendes Projekt.';
  await ask('Wie war das für dich, bei der Entwicklung dabei zu sein?');
  assert.match(prompt(),/Entwicklung des VFR Multitools/);
  assert.match(prompt(),/Da habe ich mitgeholfen!/);
  assert.doesNotMatch(prompt(),/PRIVATE_PILOT|Kennst du/);
  assert.equal(state.privateAudio,true);
  state.reply='Besonders schön war die Zusammenarbeit.';
  await ask('Warum?',undefined,true);
  assert.match(prompt(),/spannendes Projekt/);
  assert.match(prompt(),/Entwicklung des VFR Multitools/);
  assert.doesNotMatch(prompt(),/Da habe ich mitgeholfen/);
  await ask('Wieso?');
  assert.doesNotMatch(prompt(),/Zusammenarbeit|Multitool|spannendes Projekt/);
  assert.deepEqual(files(),[]);
  assert.ok(calls.every(c=>!['probe','extract'].includes(c.stage)));
});

test('spoken topic stays out of verification, approvals, and remembered facts',async t=>{
  const {ask,state,calls,profile,ideas}=setup(t);
  state.reply='Ich liebe PRIVATE_TOPIC.';
  await ask('Was begeistert dich?');
  state.reply='Zum Bodensee würde ich gerne mal fliegen. Wollen wir nach EDNY fliegen?';
  await ask('Erzähl mehr darüber.');
  assert.match(calls.filter(c=>c.stage==='talk').at(-1).prompt,/PRIVATE_TOPIC/);
  state.reply='Alles klar.';
  await ask('Ja.');
  await ask('Mach daraus eine Flugidee.');
  assert.ok(!calls.some(c=>c.stage==='extract'));
  state.draft=trip;
  await ask(ideaText);
  for(const c of calls.filter(c=>['probe','extract'].includes(c.stage))) assert.doesNotMatch(c.prompt,/PRIVATE_TOPIC/);
  assert.deepEqual(ideas.open(profile.id).list(),[]);
});

test('topic is lost at playback, time, turn and session boundaries',async t=>{
  for (const kind of ['failed','early','timeout','mission','switch','remote','slew','trip','topic','unknown','invalid']) {
    const {state,ask,profile,select,sample,calls,rt}=setup(t);
    state.reply='Ein PRIVATE_TOPIC ist mir wichtig.';
    state.play=kind!=='failed';
    await ask('Was magst du?');
    const at=state.now;
    state.play=true;
    state.reply='Schon gut.';
    if(kind==='timeout') for(let i=0;i<15;i++){state.now+=4000;sample();}
    if(kind==='mission'){state.mission=true;sample();state.mission=false;}
    if(kind==='switch'){select(profiles.duplicate(profile));select(profile);}
    if(kind==='remote'){state.device='phone';sample();state.device='pc';sample();}
    if(kind==='slew'){state.position={slewActive:true};sample();state.position={slewActive:false};}
    if(kind==='trip') rt.setTrip({from:'EDTW',to:'EDNY',reason:'See',until:state.now+60000});
    if(kind==='topic') await ask('Wie spät ist es?');
    if(kind==='unknown') await ask('Weißt du noch, als wir in Paris waren?');
    if(kind==='invalid') await ask('');
    assert.equal((await ask('Warum?',kind==='early'?at:undefined)).ok,true,kind);
    assert.ok(!calls.filter(c=>c.stage==='talk').some(c=>c.prompt.includes('PRIVATE_TOPIC')),kind);
  }
});

for(const provider of ['gemini','openai']) test(provider+' replacing a suggested outing activity needs new planning and save consent',async t=>{
  const {ask,state,calls,spoken,ideas,profile}=setup(t,provider);
  const items=()=>ideas.open(profile.id).list();
  state.wants=true; state.namedTarget='Friedrichshafen';
  state.activity='für einen Kaffee am See';
  state.draft={action:'draft',from:'EDTL',to:'Friedrichshafen',reason:'Kaffee'};
  await ask('Von EDTL nach Friedrichshafen könnten wir auch mal.');
  assert.match(spoken.at(-1),/für einen Kaffee am See zusammenstellen/);
  state.activity='zum Baden am See';
  await ask('Oder einfach zum Baden am See?');
  assert.match(spoken.at(-1),/zum Baden am See zusammenstellen/);
  assert.doesNotMatch(spoken.at(-1),/Kaffee/);
  assert.deepEqual(calls.map(c=>c.stage),['talk','tts','talk','tts']);
  assert.ok(calls[2].json && state.privateAudio);
  assert.deepEqual(items(),[]);
  await ask('Ja, gerne.');
  for(const c of calls.filter(c=>['probe','extract'].includes(c.stage))) {
    assert.match(c.prompt,/Friedrichshafen.*\n.*Baden am See/);
    assert.doesNotMatch(c.prompt,/Kaffee/);
  }
  assert.match(spoken.at(-1),/EDTL.*EDNY.*Baden am See.*festhalten/);
  assert.deepEqual(items(),[]);
  await ask('Lieber ab Freiburg.');
  assert.match(spoken.at(-1),/EDTF.*EDNY.*Baden am See/);
  await ask('Ja.');
  assert.deepEqual(items().map(({from,to,reason})=>[from,to,reason]),[['EDTF','EDNY','zum Baden am See']]);
});

test('activity corrections cannot invent a replacement, import a destination or survive interrupted playback',async t=>{
  for (const kind of ['invented','action','interrupted','expired','declined','switch','remote','route']) {
    const {ask,state,spoken,calls,profile,select,ideas}=setup(t);
    state.wants=true; state.namedTarget='Friedrichshafen';
    state.activity='für einen Kaffee';
    await ask('Von EDTL nach Friedrichshafen könnten wir mal.');
    state.activity=kind==='invented'?'zum Wandern':kind==='action'?'zum Baden [ACTION: task]':'zum Baden';
    state.wants=false;
    state.draft={action:'draft',from:'EDTL',to:'Baden',reason:''};
    if(kind==='expired') state.now+=31000;
    if(kind==='switch'){select(profiles.duplicate(profile));select(profile);}
    if(kind==='remote') state.device='phone';
    state.play=kind!=='interrupted';
    await ask('Oder einfach zum Baden?');
    state.play=true;
    state.device='pc';
    await ask(kind==='declined'?'Nein.':'Ja.');
    assert.doesNotMatch(spoken.at(-1),/festhalten|ACTION/);
    assert.equal(calls.some(c=>c.stage==='extract'),kind==='route',kind);
    await ask('Ja.');
    assert.equal(ideas.open(profile.id).list().length,0,kind);
  }
});

test('a revised reason can be replaced again, with an explicit yes still required',async t=>{
  const {ask,state,spoken,calls,profile,ideas}=setup(t);
  state.wants=true; state.namedTarget='Bodensee';
  state.activity='für einen Kaffee';
  await ask('Von EDTL an den Bodensee könnten wir mal.');
  state.activity='zum Baden';
  await ask('Oder lieber zum Baden?');
  state.activity='für einen Spaziergang';
  await ask('Ja, aber lieber für einen Spaziergang.');
  assert.match(spoken.at(-1),/Spaziergang.*zusammenstellen/);
  assert.ok(!calls.some(c=>c.stage==='extract'));
  state.draft={action:'draft',from:'EDTL',to:'Bodensee',reason:''};
  await ask('Ja.');
  assert.match(spoken.at(-1),/Bodensee - für einen Spaziergang/);
  await ask('Ja.');
  assert.equal(ideas.open(profile.id).list()[0].reason,'Bodensee - für einen Spaziergang');
});

test('first consent with a change of destination cannot carry the old activity or silently ignore the new target',async t=>{
  for (const to of ['Freiburg','Friedrichshafen']) {
    const {state,ask,spoken}=setup(t);
    state.wants=true; state.namedTarget='Friedrichshafen';
    state.activity='zum Baden am See';
    state.draft={action:'draft',from:'EDTL',to,reason:'zum Baden am See'};
    await ask('Von EDTL nach Friedrichshafen könnten wir auch mal.');
    await ask('Ja, aber lieber nach Freiburg.');
    assert.doesNotMatch(spoken.at(-1),/Baden|Friedrichshafen/);
    if(to==='Freiburg') assert.match(spoken.at(-1),/EDTL.*EDTF.*festhalten/);
    else assert.doesNotMatch(spoken.at(-1),/festhalten/);
  }
});

for(const provider of ['gemini','openai']) test(provider+' only a confirmed new trip gets a bounded personal card, using the final activity',async t=>{
  const {ask,state,calls,spoken,ideas,profile,select}=setup(t,provider);
  const own=profiles.update(profile,{personalStoryCue:'PRIVATE_STORY',occupation:'PRIVATE_JOB',origin:'PRIVATE_CITY'});
  select(own);
  const story='Ich freue mich auf den Sprung ins Wasser. Packst du die Badesachen ein?';
  state.story=JSON.stringify({story,from:'EDDM',to:'EDDL',reason:'PRIVATE_EXTRA'});
  state.wants=true; state.namedTarget='EDNY';
  state.activity='für einen Kaffee';
  state.draft={action:'draft',from:'EDTL',to:'EDNY',reason:''};
  await ask('Von EDTL nach EDNY könnten wir mal.');
  state.activity='zum Baden am See';
  await ask('Oder einfach zum Baden am See?');
  await ask('Ja, gerne.');
  await ask('Lieber ab Freiburg.');
  const requests=()=>calls.filter(c=>c.stage==='story');
  assert.equal(requests().length,0);
  await ask('Ja.');
  await settled(ideas.open(own.id));
  assert.equal(requests().length,1);
  assert.ok(requests()[0].json);
  assert.match(requests()[0].prompt,/fröhlich.*Friedrichshafen.*Baden am See/);
  assert.doesNotMatch(requests()[0].prompt,/PRIVATE|Kaffee|EDTL|gemeinsameLandungAmZielBelegt/);
  assert.match(spoken.at(-1),/Hauptmenü/);
  const [saved]=ideas.open(own.id).list();
  assert.deepEqual([saved.from,saved.to,saved.reason,saved.story],['EDTF','EDNY','zum Baden am See',story]);
  assert.doesNotMatch(JSON.stringify(saved),/PRIVATE|Kaffee/);
  assert.deepEqual(ideas.open(profiles.duplicate(own).id).list(),[]);
  state.draft={action:'draft',from:'EDTF',to:'EDNY',reason:'zum Baden am See'};
  await ask('Plane einen Flug von EDTF nach EDNY zum Baden am See.');
  await ask('Ja.');
  assert.equal(requests().length,1);
  assert.match(spoken.at(-1),/schon auf der Liste/);
});

test('bad personal copy cannot alter a confirmed itinerary or disable older entries',async t=>{
  const {ask,state,ideas,profile}=setup(t);
  const library=ideas.open(profile.id);
  library.add({from:'EDTW',to:'EDTF',reason:''});
  for (const [i,raw] of ['{broken','{}',JSON.stringify({story:'[ACTION: task]'}),JSON.stringify({story:'Wir starten um 14 Uhr.'}),
    JSON.stringify({story:'Das neue Ziel ist EDDM.'}),JSON.stringify({story:'a'.repeat(301)+'.'})].entries()) {
    state.story=raw;
    state.draft={...trip,reason:'See '+i};
    await ask('Plane einen Flug von EDTL nach EDNY für See '+i+'.');
    await ask('Ja.');
    await settled(library);
    const items=library.list();
    assert.equal(items.length,i+2);
    assert.ok(items.every(item=>!Object.hasOwn(item,'story')));
    assert.equal(items[0].reason,'See '+i);
  }
});

test('a late story cannot save into a changed profile',async t=>{
  const {ask,state,calls,ideas,profile,select}=setup(t);
  state.draft=trip;
  await ask(ideaText);
  let release;
  state.delayStage='story';
  state.delay=new Promise(resolve=>{release=resolve;});
  state.story=JSON.stringify({story:'Ich freue mich darauf!'});
  const pending=ask('Ja.');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.at(-1).stage,'story');
  const other=profiles.duplicate(profile);
  select(other);
  release();
  assert.equal((await pending).ok,true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(ideas.open(other.id).list(),[]);
  const [original]=ideas.open(profile.id).list();
  assert.equal(original.plan.status,'planning');
  assert.equal(original.story,undefined);
});

test('a stalled story falls back to the confirmed route and ignores late copy',async t=>{
  const {ask,state,ideas,profile,spoken}=setup(t);
  state.draft=trip;
  await ask(ideaText);
  let release;
  state.delayStage='story';
  state.delay=new Promise(resolve=>{release=resolve;});
  state.story=JSON.stringify({story:'Das ist die verspätete Geschichte.'});
  const real=setTimeout;
  t.mock.method(global,'setTimeout',(fn,ms,...rest)=>real(fn,ms===6000?30:ms,...rest));
  assert.equal((await ask('Ja.')).ok,true);
  assert.match(spoken.at(-1),/Hauptmenü/);
  assert.equal((await ask('Wie geht es dir?')).ok,true);
  await settled(ideas.open(profile.id));
  release();
  await new Promise(resolve=>setImmediate(resolve));
  const [item]=ideas.open(profile.id).list();
  assert.equal(item.plan.status,'partial');
  assert.equal(item.story,undefined);
  assert.equal(item.reason,trip.reason);
});

test('verb correction during invitation and at route readback needs renewed consent',async t=>{
  const {ask,state,spoken,ideas,profile}=setup(t);
  state.wants=true; state.namedTarget='Friedrichshafen';
  state.activity='für einen Kaffee';
  state.draft={action:'draft',from:'EDTL',to:'Friedrichshafen',reason:''};
  await ask('Von EDTL nach Friedrichshafen könnten wir auch mal.');
  state.activity='baden gehen';
  await ask('Lieber nur baden gehen.');
  assert.match(spoken.at(-1),/baden gehen.*zusammenstellen/);
  await ask('Ja.');
  assert.match(spoken.at(-1),/EDTL.*EDNY.*baden gehen/);
  state.activity='wandern gehen';
  await ask('Doch lieber wandern gehen.');
  assert.match(spoken.at(-1),/EDTL.*EDNY.*wandern gehen.*festhalten/);
  assert.deepEqual(ideas.open(profile.id).list(),[]);
  await ask('Ja.');
  assert.equal(ideas.open(profile.id).list()[0].reason,'wandern gehen');
  await settled(ideas.open(profile.id));
});

for(const provider of ['gemini','openai']) test(provider+' only the final confirmed activity reaches a future private recollection',async t=>{
  const {rt,state,select,profile,sample,ask,calls,ideas,files}=setup(t,provider);
  const p=profiles.update(profile,{placeMemory:true,sharedFlights:true,contextualRecall:true});
  select(p);
  const index=await require('./tracker-companion-destinations').catalog();
  const field=code=>({...index.lookup(code),onGround:true,gsKts:0});
  state.position=field('EDTW');
  state.now+=1000;sample();
  const startTs=state.now;
  const store=ideas.open(p.id);
  const plan={from:'EDTW',to:'EDNY',reason:'Bodensee - zum Kaffee'};
  store.add(plan,undefined,{status:'ready',gs:100,dist:60,minutes:36});
  const item=store.list()[0];
  assert.ok(store.revise(item,'baden gehen'));
  await settled(store);
  assert.deepEqual(calls.map(c=>c.stage),['story']);
  assert.doesNotMatch(calls[0].prompt,/Kaffee/);
  calls.length=0;
  const fiction='Ich bin mit einem Satz ins kalte Wasser gesprungen.';
  state.reply=JSON.stringify({anekdote:fiction});
  rt.setTrip({...item,until:state.now+120000});
  await Promise.resolve();
  state.now+=500;sample();
  state.position={onGround:false,lat:48,lon:9,gsKts:90};
  state.now+=500;sample();
  state.position=field('EDNY');
  state.now+=1000;sample();
  const lastContactAt=state.now;
  state.now+=1000;sample({kind:'free',distanceNm:68,startTs,endTs:state.now,lastContactAt,endReason:'landed'});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.length,1);
  assert.match(calls[0].prompt,/baden gehen/);
  assert.doesNotMatch(calls[0].prompt,/Kaffee/);
  const file=files().find(name=>name.endsWith('.experiences.json'));
  assert.ok(file);
  assert.equal(JSON.parse(fs.readFileSync(file)).entries[0].fiction,fiction);
  rt.disconnect();
  state.reply='Ja, ich erinnere mich.';
  await ask('Weißt du noch, damals am Bodensee?');
  const prompt=calls.filter(c=>c.stage==='talk').at(-1).prompt;
  assert.match(prompt,/fiktiveAnekdote.*kalte Wasser/);
  assert.doesNotMatch(prompt,/Kaffee/);
  assert.equal(state.privateAudio,true);
  await ask('Wie geht es dir?');
  assert.doesNotMatch(calls.filter(c=>c.stage==='talk').at(-1).prompt,/kalte Wasser|baden gehen/);
  await settled(store);
});

for (const provider of ['gemini','openai']) test('C18 '+provider+' remembers the pilot on PC, masks address and excludes failed turns',async t=>{
  const {state,ask,select,profile,calls,files}=setup(t,provider);
  select(profiles.update(profile,{contextualRecall:true,address:'Jochen'}));
  const last=()=>calls.filter(c=>c.stage==='talk').at(-1).prompt;
  state.reply='Gute Idee, Jochen!';
  await ask('Sollen wir einfach über Wolfach fliegen?');
  assert.match(last(),/Jochen/);
  state.reply='Eine schöne Runde.';
  state.play=false;
  assert.equal((await ask('Und über Hornberg?')).error,'playback_failed');
  state.play=true;
  await ask('Wohin wollten wir fliegen?');
  assert.match(last(),/Wolfach.*Gute Idee/);
  assert.doesNotMatch(last(),/Jochen|Hornberg|schöne Runde|Ein Ziel ist nicht bekannt/);
  assert.equal(state.privateAudio,true);
  assert.deepEqual(calls.map(c=>c.stage),['talk','tts','talk','tts','talk','tts']);
  assert.deepEqual(files(),[]);
});

test('C18 recalled speech does not arm a planning invitation or supply history to a tool',async t=>{
  const {state,ask,select,profile,calls,ideas}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  await ask('Der Schwarzwald ist heute klar.');
  state.reply='Ach der Bodensee, da würde ich auch mal gern hin.';
  await ask('Wovon träumst du?');
  assert.match(calls.at(-2).prompt,/Schwarzwald/);
  state.reply='Gut.';
  await ask('Ja das können wir gern mal machen.');
  assert.equal(calls.at(-2).stage,'talk');
  assert.deepEqual(ideas.open(profile.id).list(),[]);
  await ask(request);
  assert.ok(calls.some(c=>c.stage==='extract'));
  for(const c of calls.filter(c=>['probe','extract'].includes(c.stage))) assert.doesNotMatch(c.prompt,/Schwarzwald|Bodensee/);
  await ask('Nein.');
  await ask('Wie geht es dir?');
  assert.doesNotMatch(calls.at(-2).prompt,/Schwarzwald|Bodensee|Lieblingsgetränk/);
});

for (const event of ['pause','mute','off','mission','switch','device','disconnect','slew','landing','disabled','failed recording']) {
  test('C18 history boundary '+event,async t=>{
    const {state,ask,rt,select,profile,calls,sample}=setup(t);
    const p=profiles.update(profile,{contextualRecall:true});
    select(p);
    await ask('Ich sehe Wolfach.');
    switch(event) {
      case 'pause':rt.pause();break;
      case 'mute':rt.mute(true);rt.mute(false);break;
      case 'off':rt.mute(true,true);rt.mute(false);break;
      case 'mission':state.mission=true;sample();state.mission=false;break;
      case 'switch':select(profiles.duplicate(p));select(p);break;
      case 'device':rt.pause();state.device='phone';sample();state.device='pc';break;
      case 'disconnect':rt.disconnect();break;
      case 'slew':state.position={slewActive:true};sample();state.position={};break;
      case 'landing':sample({});break;
      case 'disabled':select(profile);break;
      case 'failed recording':assert.equal((await rt.ask(rt.state().sessionId,Buffer.alloc(1))).error,'audio_invalid');break;
    }
    await ask('Wohin schauen wir?');
    assert.equal(calls.at(-2).prompt.includes('Wolfach'),['pause','mute','failed recording'].includes(event));
  });
}

function flightReply(text,changes=[],mode='keep',value=''){
  return source=>({text,conversation:{source,mode,value},changes:changes.map(op=>({source,...op}))});
}
test('G8 private topic survives 25 minutes, retirement removes all prior echoes and no file is written',async t=>{
  const {ask,sample,select,profile,state,calls,files,spoken}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  state.flightAnswer=flightReply('Da bin ich gespannt.',[{operation:'add',target:'new',type:'thread',value:'Norwegen'}]);
  assert.ok((await ask('Von meiner Reise nach Norwegen erzähle ich dir nachher noch.')).ok);
  assert.equal(state.privateAudio,true);
  for(let i=0;i<375;i++){state.now+=4000;sample();}
  state.flightAnswer=flightReply('Von Norwegen.');
  assert.ok((await ask('Was wollte ich dir erzählen?')).ok);
  const prompt=calls.at(-2).prompt;
  assert.match(prompt,/Der Pilot wollte.*Norwegen/);
  assert.doesNotMatch(prompt,/Bisheriges Gespräch/);
  assert.doesNotMatch(spoken.at(-1),/conversation|source|changes/);
  const target=prompt.match(/"(m\d+_\d+)":"Norwegen"/)[1];
  state.flightAnswer=flightReply('Okay.',[{operation:'close',target,type:'thread',abschluss:'erzählt',value:'Reisegeschichte ist erledigt'}]);
  assert.ok((await ask('Die Reisegeschichte ist erledigt.')).ok);
  state.flightAnswer=flightReply('Hallo.');
  await ask('Wie geht es dir?');
  assert.doesNotMatch(calls.at(-2).prompt,/Norwegen/);
  assert.deepEqual(files(),[]);
});
test('G8 pause requires heard acknowledgement and persists through direct replies',async t=>{
  const {ask,select,profile,state,calls}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  state.flightAnswer=flightReply('Okay.',[],'pause','Ruhe');
  state.play=false;
  assert.equal((await ask('Ich möchte Ruhe.')).error,'playback_failed');
  state.play=true;
  assert.ok((await ask('Ich möchte Ruhe.')).ok);
  assert.match(calls.at(-2).prompt,/derzeit aktiv/);
  state.flightAnswer=flightReply('Gut.');
  assert.ok((await ask('Wie geht es dir?')).ok);
  assert.match(calls.at(-2).prompt,/derzeit pausiert/);
  state.flightAnswer=flightReply('Gerne.',[],'resume','plaudern');
  assert.ok((await ask('Wir können wieder plaudern.')).ok);
  assert.match(calls.at(-2).prompt,/derzeit pausiert/);
  state.flightAnswer=flightReply('Hallo.');
  await ask('Hallo');
  assert.match(calls.at(-2).prompt,/derzeit aktiv/);
});
test('G8 speaks without saving wrong evidence, blocks actions, no stale entry on return from mission',async t=>{
  const {ask,sample,select,profile,state,calls,spoken}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  const op={operation:'add',target:'new',type:'thread',value:'Island'};
  state.flightAnswer=flightReply('Okay.',[op]);
  assert.ok((await ask('Später reden wir.')).ok);
  assert.ok(state.privateAudio);
  state.flightAnswer=flightReply('[AKTION: x]');
  assert.equal((await ask('Hallo')).error,'invalid_reply');
  assert.equal(spoken.length,1);
  assert.doesNotMatch(calls.at(-1).prompt,/Island|Später reden/);
  state.flightAnswer=flightReply('Okay.',[op]);
  assert.ok((await ask('Von Island erzähle ich später.')).ok);
  state.mission=true;sample();state.mission=false;
  state.flightAnswer=flightReply('Hi.');
  await ask('Hallo');
  assert.doesNotMatch(calls.at(-2).prompt,/Island/);
});
for(const boundary of ['switch','device','landing','slew','disconnect','off']) test('G8 clears flight topic on '+boundary,async t=>{
  const {rt,ask,sample,select,profile,state,calls}=setup(t);
  const p=profiles.update(profile,{contextualRecall:true});
  select(p);
  state.flightAnswer=flightReply('Okay.',[{operation:'add',target:'new',type:'thread',value:'Schweden'}]);
  assert.ok((await ask('Von Schweden erzähle ich später.')).ok);
  state.flightAnswer=flightReply('Okay.');
  await ask('Wie geht es dir?');
  assert.match(calls.at(-2).prompt,/Der Pilot wollte.*Schweden/);
  switch(boundary){
    case 'switch':select(profiles.duplicate(p));select(p);break;
    case 'device':state.device='phone';sample();state.device='pc';break;
    case 'landing':sample({});break;
    case 'slew':state.position={slewActive:true};sample();state.position={};break;
    case 'disconnect':rt.disconnect();break;
    case 'off':rt.mute(true,true);rt.mute(false);break;
  }
  await ask('Hallo');
  assert.doesNotMatch(calls.at(-2).prompt,/Schweden/);
});

test('G8b past phrasing reads the active plan privately without opening personal threads or authorizing planning',async t=>{
  const {ask,sample,select,profile,state,calls,ideas}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  state.flightAnswer=flightReply('Okay.',[{operation:'add',target:'new',type:'via',value:'Schiltach'}]);
  assert.ok((await ask('Heute fliegen wir über Schiltach.')).ok);
  state.flightAnswer=flightReply('Gut.',[{operation:'add',target:'new',type:'thread',value:'Norwegen'}]);
  assert.ok((await ask('Von Norwegen erzähle ich später.')).ok);
  for(let i=0;i<375;i++){state.now+=4000;sample();}
  state.reply='Schiltach war unser Plan. Sollen wir einen Ausflug planen?';
  assert.ok((await ask('Welches Ziel hatten wir für den Überflug im Kopf?')).ok);
  assert.match(calls.at(-2).prompt,/Vorhaben dieses Freiflugs.*Schiltach/);
  assert.doesNotMatch(calls.at(-2).prompt,/Norwegen|Bisheriges Gespräch|Eigeninitiative ist derzeit/);
  assert.equal(state.privateAudio,true);
  state.flightAnswer=flightReply('Okay.');
  await ask('Ja, stimmt.');
  assert.doesNotMatch(calls.at(-2).prompt,/Ein Ziel ist nicht bekannt|Sollen wir einen Ausflug planen/);
  assert.equal(ideas.open(profile.id).list().length,0);
  const count=calls.length;
  await ask('Sind wir schon über Schiltach geflogen?');
  assert.deepEqual(calls.slice(count).map(c=>c.stage),['tts']);
});

test('G8c tentative outing supports resuming speech without exposing flight history or writing an idea',async t=>{
  const {ask,select,profile,state,calls,ideas}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  state.flightAnswer=flightReply('Okay.',[{operation:'add',target:'new',type:'thread',value:'Schweden'}]);
  assert.ok((await ask('Von Schweden erzähle ich später.')).ok);
  state.flightAnswer=flightReply('Gut.',[],'pause','Ruhe');
  assert.ok((await ask('Ich möchte Ruhe.')).ok);
  const phrase='So, ich bin wieder in Plauderlaune. Lass uns weiterreden.';
  state.candidateAnswer=source=>({text:'Gern.',ausflugswunsch:false,conversation:{source,mode:'resume',value:'weiterreden'}});
  state.play=false;
  assert.equal((await ask(phrase)).error,'playback_failed');
  state.play=true;
  const count=calls.length;
  assert.ok((await ask(phrase)).ok);
  assert.deepEqual(calls.slice(count).map(c=>c.stage),['talk','tts']);
  assert.match(calls.at(-2).prompt,/mode "resume"/);
  assert.doesNotMatch(calls.at(-2).prompt,/Schweden|Bisheriges Gespräch|Aussagen und Vorhaben/);
  assert.equal(state.privateAudio,true);
  state.flightAnswer=flightReply('Hi.');
  await ask('Wie geht es dir?');
  assert.match(calls.at(-2).prompt,/derzeit aktiv/);
  assert.match(calls.at(-2).prompt,/Schweden/);
  assert.equal(ideas.open(profile.id).list().length,0);
});
test('G8c a real outing invitation cannot simultaneously change conversation mode',async t=>{
  const {ask,select,profile,state,calls,spoken,ideas}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  state.candidateAnswer=source=>({text:'Gerne.',ausflugswunsch:true,zielwortlaut:'Freiburg',aktivitaet:'',conversation:{source,mode:'pause',value:'Ausflug'}});
  assert.ok((await ask('Lass uns einen Ausflug nach Freiburg machen.')).ok);
  assert.match(spoken.at(-1),/Ausflug.*zusammenstellen/);
  await ask('Nein.');
  await ask('Hallo');
  assert.match(calls.at(-2).prompt,/derzeit aktiv/);
  assert.equal(ideas.open(profile.id).list().length,0);
});
test('G9 broad recall reads a plan but no evidence of an actual overflight',async t=>{
  const {ask,select,profile,state,calls}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  state.flightAnswer=flightReply('Okay.',[{operation:'add',target:'new',type:'via',value:'Schiltach'},
    {operation:'add',target:'new',type:'mood',value:'fröhlich'}]);
  assert.ok((await ask('Heute fliegen wir über Schiltach.')).ok);
  state.reply='Schiltach war vereinbart.';
  assert.ok((await ask('Weißt du noch, was unser Plan für den Flug war?')).ok);
  assert.match(calls.at(-2).prompt,/Vorhaben dieses Freiflugs.*Schiltach/);
  assert.doesNotMatch(calls.at(-2).prompt,/"mood"|Bisheriges Gespräch/);
  const count=calls.length;
  await ask('Weißt du noch, wann unser Flug in Schiltach gelandet war?');
  assert.deepEqual(calls.slice(count).map(c=>c.stage),['tts']);
});
test('G9 rejected future outing can offer a current via without exposing the original plan to the candidate',async t=>{
  const {ask,select,profile,state,calls,spoken,ideas}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  state.flightAnswer=flightReply('Okay.',[{operation:'add',target:'new',type:'via',value:'Schiltach'}]);
  assert.ok((await ask('Heute fliegen wir über Schiltach.')).ok);
  state.candidateAnswer=()=>({text:'Klingt gut.',ausflugswunsch:false,viaAlternative:'Friedrichshafen'});
  assert.ok((await ask('Vielleicht könnten wir stattdessen über Friedrichshafen fliegen. Was meinst du dazu?')).ok);
  assert.doesNotMatch(calls.at(-2).prompt,/Schiltach/);
  assert.match(spoken.at(-1),/Friedrichshafen statt Schiltach/);
  state.flightAnswer=(source,schema)=>({...flightReply('Okay.')(source),plan:{status:'accept',type:'via',target:schema.properties.plan.properties.target.enum[1],value:'',revision:'Ja'}});
  assert.ok((await ask('Ja, genau.')).ok);
  state.flightAnswer=flightReply('Okay.');
  await ask('Hallo');
  assert.match(calls.at(-2).prompt,/Aussagen und Vorhaben.*Friedrichshafen/);
  assert.equal(ideas.open(profile.id).list().length,0);
});
test('G10.1 private candidate read returns only the requested fields, with no tool or planning follow-up',async t=>{
  const {ask,select,profile,state,calls,spoken,ideas}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  state.flightAnswer=flightReply('Okay.',[['thread','Schweden'],['via','Freiburg'],['ground','Baden'],['mood','angespannt']].map(([type,value])=>({type,value,target:'new',operation:'add'})));
  assert.ok((await ask('Schweden Freiburg Baden angespannt')).ok);
  state.candidateAnswer=()=>({text:'Ungeprüfter Text.',ausflugswunsch:false,lesen:['thread','via']});
  state.reply='Schweden und Freiburg.';
  const phrase='Was wollte ich dir erzählen und über welchen Ort wollen wir fliegen?';
  const n=calls.length;
  assert.ok((await ask(phrase)).ok);
  assert.deepEqual(calls.slice(n).map(c=>c.stage),['talk','talk','tts']);
  assert.doesNotMatch(calls[n].prompt,/Schweden|Freiburg|Baden|angespannt/);
  assert.match(calls[n+1].prompt,/Schweden.*Freiburg/);
  assert.doesNotMatch(calls[n+1].prompt,/Baden|angespannt|Ungeprüfter Text|ausflugswunsch/);
  assert.equal(state.privateAudio,true);
  assert.match(spoken.at(-1),/Schweden und Freiburg/);
  state.flightAnswer=flightReply('Okay.');
  await ask('Ja, stimmt.');
  assert.doesNotMatch(calls.at(-2).prompt,/Schweden und Freiburg/);
  assert.equal(ideas.open(profile.id).list().length,0);
  for(const lesen of [['mood'],['ground','idea'],['flight'],true]){
    state.candidateAnswer=()=>({text:'Okay.',ausflugswunsch:false,lesen});
    const before=calls.length;
    await ask(phrase);
    assert.deepEqual(calls.slice(before).map(c=>c.stage),['talk','tts']);
  }
});
test('G10.1 candidate ground decisions stay separate from the overflight and require playback and current evidence',async t=>{
  const {ask,select,profile,state,calls,ideas}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  state.flightAnswer=flightReply('Okay.',[{operation:'add',target:'new',type:'via',value:'Freiburg'}]);
  await ask('Wir überfliegen heute Freiburg.');
  const first='Nach der Landung wollen wir ein Eis essen.';
  state.candidateAnswer=source=>({text:'Gern.',ausflugswunsch:false,boden:{source,value:'Eis essen',revision:first}});
  assert.ok((await ask(first)).ok);
  assert.doesNotMatch(calls.at(-2).prompt,/Freiburg/);
  const replace='Nach der Landung wollen wir jetzt lieber spazieren gehen statt Eis essen.';
  state.candidateAnswer=source=>({text:'Gern.',ausflugswunsch:false,boden:{source,value:'spazieren gehen',revision:replace}});
  state.play=false;
  assert.equal((await ask(replace)).error,'playback_failed');
  state.play=true;
  state.flightAnswer=flightReply('Okay.');
  await ask('Hallo');
  assert.match(calls.at(-2).prompt,/Aussagen und Vorhaben.*Freiburg.*Eis essen/);
  assert.ok((await ask(replace)).ok);
  await ask('Hallo');
  assert.match(calls.at(-2).prompt,/Aussagen und Vorhaben.*Freiburg.*spazieren gehen/);
  state.candidateAnswer=()=>({text:'Gern.',ausflugswunsch:false,boden:{source:'old',value:'Eis essen',revision:first}});
  await ask(first);
  await ask('Hallo');
  assert.match(calls.at(-2).prompt,/Aussagen und Vorhaben.*Freiburg.*spazieren gehen/);
  assert.equal(ideas.open(profile.id).list().length,0);
});

for(const plan of ['free','paid_lite','paid'])test('schema quota uses one private plain reply for '+plan,async t=>{
  const {voice,ask,profile,select,state,spoken,calls}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  voice.geminiPlan=plan;
  state.status=429;
  state.reply='Prima.';
  assert.ok((await ask('Hallo')).ok);
  assert.equal(state.urls.length,2);
  assert.match(state.urls[0],plan==='paid'?/gemini-3\.8-flash/:/gemini-3\.5-flash-lite/);
  assert.notEqual(state.urls[0],state.urls[1]);
  assert.equal(spoken.length,1);
  assert.ok(state.privateAudio);
  assert.doesNotMatch(calls.at(-2).prompt,/changes|source|JSON/);
  state.status=0;
  await ask('Wie geht es dir?');
  assert.doesNotMatch(calls.at(-2).prompt,/Prima/);
});
test('failed fallback stops after two calls, authentication errors stop immediately',async t=>{
  const {ask,profile,select,state,spoken}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  state.down=true;
  assert.equal((await ask('Hallo')).error,'companion_unavailable');
  assert.equal(state.urls.length,2);
  state.status=403;
  assert.equal((await ask('Hallo')).error,'companion_unavailable');
  assert.equal(state.urls.length,3);
  assert.equal(spoken.length,0);
});
test('duplicate mood cannot suppress speech or replace the first entry',async t=>{
  const {ask,profile,select,state,spoken,calls}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  for(const value of ['angespannt','gelassen']){
    state.flightAnswer=flightReply('Okay.',[{operation:'add',target:'new',type:'mood',value}]);
    assert.ok((await ask('Ich bin '+value+'.')).ok);
  }
  assert.equal(spoken.length,2);
  state.flightAnswer=flightReply('Hallo.');
  await ask('Hallo');
  assert.match(calls.at(-2).prompt,/angespannt/);
  assert.doesNotMatch(calls.at(-2).prompt,/gelassen/);
});
test('malformed provider JSON retries once, blocked content and wrong turn never play',async t=>{
  const {ask,profile,select,state,spoken}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  state.malformed='{';
  assert.ok((await ask('Hallo')).ok);
  assert.equal(state.urls.length,2);
  state.blocked=true;
  assert.equal((await ask('Hallo')).error,'companion_unavailable');
  assert.equal(state.urls.length,3);
  state.blocked=false;
  state.malformed=null;
  state.flightAnswer=()=>flightReply('Alte Antwort.')('stale');
  assert.equal((await ask('Hallo')).error,'invalid_reply');
  assert.equal(state.urls.length,4);
  assert.equal(spoken.length,1);
});

test('rejected pause and resume never promise a state change or enter dialogue history',async t=>{
  const {ask,profile,select,state,spoken,calls}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  for(const [mode,request,evidence,status] of [
    ['pause','Ich brauche etwas Ruhe.','Ruhe','aktiv'],
    ['resume','Wir können wieder plaudern.','plaudern','pausiert']
  ]){
    const count=state.urls?.length || 0;
    state.flightAnswer=flightReply('Versprochen.',[],mode,'fremdes Zitat');
    assert.ok((await ask(request)).ok);
    assert.equal(state.urls.length,count+1);
    assert.doesNotMatch(spoken.at(-1),/Versprochen/);
    assert.match(spoken.at(-1),/noch mal/);
    state.flightAnswer=flightReply('Gern.',[],mode,evidence);
    assert.ok((await ask(request)).ok);
    assert.match(calls.at(-2).prompt,new RegExp('derzeit '+status));
    assert.doesNotMatch(calls.at(-2).prompt,/Versprochen/);
    assert.match(spoken.at(-1),/Gern/);
  }
});
for(const kind of ['accept','agreed','first','missing'])test('rejected flight decision receives clarification for '+kind,async t=>{
  const {ask,profile,select,state,spoken,calls}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  if(kind!=='first'){
    state.flightAnswer=flightReply('Gut.',[{operation:'add',target:'new',type:'via',value:'Schiltach'}]);
    await ask('Heute fliegen wir über Schiltach.');
  }
  if(kind==='accept'||kind==='missing'){
    state.candidateAnswer=()=>({text:'Prima.',ausflugswunsch:false,viaAlternative:'Friedrichshafen'});
    await ask('Vielleicht könnten wir stattdessen über Friedrichshafen fliegen. Was meinst du dazu?');
    assert.match(spoken.at(-1),/Friedrichshafen statt Schiltach/);
    state.candidateAnswer=null;
  }
  const promise='Abgemacht, wir fliegen über Friedrichshafen.';
  if(kind==='missing')state.status=503;
  else if(kind==='first')state.flightAnswer=flightReply(promise,[{operation:'add',target:'new',type:'via',value:'Friedrichshafen'}]);
  else state.flightAnswer=(source,schema)=>({...flightReply(promise)(source),plan:{status:kind,type:'via',
    target:schema.properties.plan.properties.target.enum[1],value:kind==='accept'?'':'Friedrichshafen',revision:'fremdes Zitat'}});
  state.reply=promise;
  const count=state.urls?.length || 0;
  assert.ok((await ask('Ja, genau.')).ok);
  assert.equal(state.urls.length,count+1);
  assert.match(spoken.at(-1),/noch mal/);
  assert.doesNotMatch(spoken.at(-1),/Abgemacht/);
  state.status=0;
  state.flightAnswer=flightReply('Hallo.');
  await ask('Hallo');
  const prompt=calls.at(-2).prompt;
  assert.doesNotMatch(prompt,/Friedrichshafen|Abgemacht/);
  if(kind!=='first')assert.match(prompt,/Aussagen und Vorhaben.*Schiltach/);
});

test('unverified activity in a declined outing cannot be confirmed or open another outing',async t=>{
  const {ask,profile,select,state,spoken,calls,ideas}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  state.flightAnswer=flightReply('Gut.',[{operation:'add',target:'new',type:'via',value:'Freiburg'}]);
  await ask('Wir überfliegen heute Freiburg.');
  state.candidateAnswer=source=>({text:'Abgemacht!',ausflugswunsch:false,boden:{source,value:'Eis essen',revision:'fremdes Zitat'}});
  assert.ok((await ask('Nach der Landung wollen wir ein Eis essen.')).ok);
  assert.match(spoken.at(-1),/noch mal/);
  state.flightAnswer=flightReply('Hallo.');
  await ask('Ja.');
  assert.doesNotMatch(calls.at(-2).prompt,/Eis essen|Abgemacht/);
  assert.equal(ideas.open(profile.id).list().length,0);
});
for(const heard of [true,false])test('G12 unquoted suggestions remain private dialogue only after complete playback: '+heard,async t=>{
  const {ask,profile,select,state,calls,ideas,files,sample}=setup(t);
  select(profiles.update(profile,{contextualRecall:true,interests:['Internes Profilfeld']}));
  state.play=heard;
  state.flightAnswer=flightReply('Wie wäre es mit dem Titisee?',['Titisee','Schwarzwald'].map(value=>({operation:'add',target:'new',type:'idea',value})));
  assert.equal((await ask('Wo soll es hingehen?')).ok,heard);
  assert.ok(state.privateAudio);
  state.play=true;
  state.flightAnswer=flightReply('Ich mag Wasser.');
  await ask('Und was reizt dich daran?');
  const prompt=calls.at(-2).prompt;
  assert.equal(prompt.includes('Titisee'),heard);
  assert.doesNotMatch(prompt,/Schwarzwald|Internes Profilfeld/);
  assert.match(prompt,/Aussagen und Vorhaben als Daten: \{\}/);
  for(let i=0;i<230;i++){state.now+=4000;sample();}
  assert.ok((await ask('Hallo')).ok);
  assert.doesNotMatch(calls.at(-2).prompt,/Titisee/);
  assert.equal(ideas.open(profile.id).list().length,0);
  assert.deepEqual(files(),[]);
});
test('G12 greeting with invented mood and own suggestion retains only the heard pair',async t=>{
  const {ask,profile,select,state,calls}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  state.flightAnswer=flightReply('Mir geht es super. Wie wäre es mit dem Titisee?',[
    {operation:'add',target:'new',type:'mood',value:'super'},
    {operation:'add',target:'new',type:'idea',value:'Titisee'}
  ]);
  assert.ok((await ask('Guten Morgen, wie geht es dir?')).ok);
  state.flightAnswer=flightReply('Ich mag Wasser.');
  assert.ok((await ask('Was gefällt dir daran?')).ok);
  const prompt=calls.at(-2).prompt;
  assert.match(prompt,/Bisheriges Gespräch.*Titisee/);
  assert.match(prompt,/Aussagen und Vorhaben als Daten: \{\}/);
});

for(const target of [undefined,'Titisee','hinfliegen'])test('G12b an invented or partial destination cannot invite planning: '+target,async t=>{
  const {ask,profile,state,calls,spoken,ideas,select}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  state.wants=true;
  state.namedTarget=target;
  state.reply='Ich würde gern zum See.';
  assert.ok((await ask('Wo wollen wir hin?')).ok);
  assert.doesNotMatch(spoken.at(-1),/zusammenstellen/);
  await ask('Ja, gerne.');
  assert.ok(!calls.some(c=>['probe','extract'].includes(c.stage)));
  assert.equal(ideas.open(profile.id).list().length,0);
});
for(const heard of [true,false])test('G12b ordinary response to a tentative outing remains a private pair only after playback: '+heard,async t=>{
  const {ask,profile,state,calls,ideas,select}=setup(t);
  select(profiles.update(profile,{contextualRecall:true}));
  state.reply='Ich mag den Titisee.';
  state.play=heard;
  assert.equal((await ask('Wohin würdest du gerne fliegen?')).ok,heard);
  const first=calls.at(-2).prompt;
  assert.match(first,/Warmherziger Humor/);
  assert.doesNotMatch(first,/Schlagfertig|Bisheriges Gespräch/);
  assert.ok(state.privateAudio);
  state.play=true;
  state.flightAnswer=flightReply('Ich mag Wasser.');
  await ask('Was reizt dich daran?');
  assert.equal(calls.at(-2).prompt.includes('Titisee'),heard);
  await ask('Nach Friedrichshafen könnten wir auch mal.');
  assert.doesNotMatch(calls.at(-2).prompt,/Bisheriges Gespräch|Titisee/);
  assert.equal(ideas.open(profile.id).list().length,0);
});
