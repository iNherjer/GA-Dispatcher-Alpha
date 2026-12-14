'use strict';
// Manual, budgeted text-only exercise. Uses real companion turns, mock playback
// and a disposable synthetic pilot. Never read or edit an existing library.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const profiles=require('../pax-companion-profile-core');
const {createCompanionRuntime}=require('../ga-tracker-client/tracker-companion-runtime');
const {createCompanionMemory}=require('../ga-tracker-client/tracker-companion-memory');
const {createIdeaStore}=require('../ga-tracker-client/tracker-companion-ideas');
const {catalog}=require('../ga-tracker-client/tracker-companion-destinations');

async function run(mode,limit) {
  if (!['dialog','followup','compare','activity','research','selection','revision'].includes(mode) || !Number.isInteger(limit) || limit<1 || limit>24) throw Error('explicit mode and budget required');
  const apiKey=process.env.GEMINI_API_KEY || fs.readFileSync(path.join(__dirname,'..','key.env.local'),'utf8')
    .match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];
  if (!apiKey) throw Error('missing key');
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'ga-live-dialog-'));
  const pilotId='fictional-test';
  let calls=0,tokens=0,stopped=false,reply,events,ms=Date.UTC(2026,6,12,10);
  const now=()=>ms;
  const fetchRemote=async(url,options)=>{
    const req=JSON.parse(options.body);
    const input=req.contents[0].parts[0].text;
    if(req.generationConfig?.speechConfig) {
      reply=input;
      return {ok:true,status:200,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[
        {inlineData:{data:'AQIDBA==',mimeType:'audio/L16;rate=24000'}}]}}]})};
    }
    // Fixed setup only. Conversation, interpretation and revised stories use the provider.
    if(mode==='revision' && /^(Fordert|Extrahiere)/u.test(input)) {
      const value=input.startsWith('Fordert')?{task:true}:{action:'draft',from:'Freiburg',to:'Friedrichshafen',reason:'zum Kaffee'};
      return {ok:true,status:200,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(value)}]}}]})};
    }
    const model=/^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/(gemini-[a-z0-9.-]+):generateContent$/.exec(url)?.[1];
    if(!model || !input || calls>=limit || stopped || options.signal?.aborted) throw Error('blocked');
    calls++;
    const start=Date.now();
    const event={model,pace:input.includes('Schließe deinen Beitrag'),semantic:input.includes('ausflugswunsch (Boolean)')};
    events.push(event);
    try {
      const res=await fetch(url,{...options,redirect:'error',signal:AbortSignal.any([options.signal,AbortSignal.timeout(15000)])});
      event.status=res.status;
      if(!res.ok) {
        if([401,403,429].includes(res.status)) stopped=true;
        return {ok:false,status:res.status};
      }
      const data=await res.json();
      tokens+=data.usageMetadata?.totalTokenCount || 0;
      if(req.generationConfig?.responseSchema || req.generationConfig?.response_mime_type==='application/json')
        event.result=data.candidates?.[0]?.content?.parts?.filter(p=>!p.thought).map(p=>p.text).join('').slice(0,250);
      return {ok:true,status:200,json:async()=>data};
    } catch(e) {
      event.status=e.cause?.code || e.name;
      if(!options.signal.aborted) stopped=true;
      throw Error('provider unavailable');
    } finally { event.ms=Date.now()-start; }
  };
  const ideas=createIdeaStore({pilotId,directory:path.join(directory,'ideas'),now});
  const memory=createCompanionMemory({pilotId,directory,now});
  const rt=createCompanionRuntime({pilotId,now,ideas,memory,missionActive:()=>false,play:async()=>true,
    voice:{provider:'gemini',apiKey,fetchRemote}});
  const profile=profiles.update(profiles.fromTemplate(),{sharedFlights:true,placeMemory:true,contextualRecall:true,fileMemory:true});
  const library=ideas.open(profile.id);
  try {
    if (mode==='research' || mode==='selection' || mode==='revision') {
      const {createPlanner,createProcess}=require('../ga-tracker-client/tracker-companion-planner');
      const backend=createProcess();
      const voice={provider:'gemini',apiKey,fetchRemote};
      // Keep every model request inside the shared hard cap. Only geography
      // runs in the child. Freeze the same public map sample for all profiles.
      const bounded=createPlanner(null,voice);
      try {
        const rows=mode==='revision'?[['Dornier-Museum','museum',0.5]]:await backend.request('research',{to:'EDNY',interests:[],reason:''});
        if (!Array.isArray(rows) || !rows.length) throw Error('missing map');
        console.log(JSON.stringify({candidates:rows.length}));
        if(mode==='selection') {
          const {selectionPrompt,selected}=require('../ga-tracker-client/tracker-companion-research');
          for(const [key,reason] of [['maren',''],['lena',''],['maren','für eine ruhige Pause im Grünen']]) {
            if(stopped || calls>=limit) break;
            events=[];
            const result=await bounded.select(selectionPrompt(rows,profiles.fromTemplate(key),reason));
            console.log(JSON.stringify({key,reason,pick:rows[result?.id-1],validated:selected(rows,result),events,calls}));
          }
          return;
        }
        const cases=mode==='revision' && process.argv[4]==='clarify'?[
          ['clarify',['Ist das überhaupt geöffnet?','Ja.','Ja.']],
          ['clarifyNo',['Warum gerade dort?','Ja.','Nein.']],
          ['clarifyChange',['Was gibt es dort?','Ja.','Nein.']]
        ]:mode==='revision'?[
          ['replace',['Statt Kaffee lieber zum Baden am See.','Ja, bitte.']],
          ['why',['Warum gerade dort?','Oder lieber am See spazieren gehen?','Ja.']],
          ['unclear',['Ja, aber doch nicht.','Ja.']],
          ['switch',['Wie findest du meine Landung?','Ja.']],
          ['again',['Lieber zum Picknick statt zum Kaffee.','Ach nein, lieber zum Wandern.','Ja.']],
          ['no',['Oder noch ein Eis essen?','Nein, danke.']],
          ['maybe',['Da bin ich mir noch nicht sicher.','Ja.']],
          ['extra',['Ja, gerne.']],['decline',['Nein.']],
          ['append',['Zusätzlich zum Kaffee könnten wir noch am Ufer fotografieren.','Ja.']],
          ['quote',['Mein Bruder hat gefragt, ob wir zum Angeln gehen.','Ja.']],
          ['question',['Ist das überhaupt geöffnet?','Ja.']]
        ]:[['maren','Oh ja, unbedingt!'],['lena','Nein, danke.'],['walter','Ja, aber doch nicht.'],['control',null],['dialog','Ja.']];
        for (const [key,vote] of cases) {
          if (stopped || calls+(mode==='revision'?(process.argv[4]==='clarify'?1:vote.length):key==='dialog'?6:4)>limit) break;
          events=[];
          let pending=0,picked,question;
          const p=key==='control'?profiles.update(profiles.fromTemplate(),{interests:['Tiefseeforschung unter antarktischem Schelfeis'],personality:'sachlich und zurückhaltend'}):
            profiles.fromTemplate(mode==='revision'||key==='dialog'?'maren':key);
          const testIdeas=createIdeaStore({pilotId,directory:path.join(directory,'research',key),now});
          const lib=testIdeas.open(p.id);
          const plannerProcess={async request(op,input) {
            if (op==='research') return rows;
            if (mode==='revision' && op==='select') return {id:1};
            if (mode==='revision' && op==='story' && lib.list()[0]?.reason==='zum Kaffee') return 'Ich freue mich auf unseren Kaffee.';
            if (op!=='story' && op!=='select') return backend.request(op,input);
            pending++;
            try {
              const value=await bounded[op](input.prompt);
              if(op==='select') picked=value;
              return value;
            } finally {pending--;}
          }};
          const state=()=>({radioHold:false,recording:false,warning:false,audioBusy:false});
          const run=createCompanionRuntime({pilotId,now,voice,ideas:testIdeas,plannerProcess,missionActive:()=>false,play:async()=>true,
            desktop:{snapshot:state,inputState:state,watch:()=>()=>{}},lookout:{observe:()=>null,end(){}}});
          const tick=()=>run.observe({observedAt:ms+=1000,lat:48,lon:8,onGround:false,inMenuOrMap:false,simPaused:false,bankDeg:0,vsFpm:0,gsKts:105,aglFt:3000});
          run.configure(pilotId,{schema:'ga.companion-selection.v1',enabled:true,profile:p},null,{categories:['traffic','ga'],gs:115});
          for(let n=0;n<125;n++) tick();
          const turns=[];
          async function say(line) {
            reply=''; tick();
            const r=await run.ask(run.state().sessionId,line,null,ms);
            turns.push(r.ok?reply:r.error);
          }
          try {
            if(key==='dialog') {
              await say('Ach, nach Friedrichshafen könnten wir auch mal.');
              if(reply.includes('zusammenstellen?')) await say('Oder einfach zum Baden am See?');
              if(reply.includes('zusammenstellen?')) await say('Ja, gerne. Aber diesmal starten wir von Freiburg.');
            } else if(mode==='revision') await say('Maren, plane uns einen Ausflug von Freiburg nach Friedrichshafen zum Kaffee.');
            else await say(p.name+', plane uns einen Ausflug von Freiburg nach Friedrichshafen.');
            if(reply.includes('festhalten?')) await say('Ja, bitte.');
            reply='';
            for(let n=0;n<600;n++) {
              await new Promise(resolve=>setTimeout(resolve,20));
              if(!pending && !lib.list().some(item=>['queued','planning'].includes(item.plan?.status))) break;
            }
            tick(); await new Promise(resolve=>setTimeout(resolve,50));
            question=reply;
            if(mode==='revision') {
              if(!question || !question.includes('Dornier-Museum')) throw Error('missing setup');
              for (const [index,line] of vote.entries()) {
                await say(line);
                if (index<vote.length-1 && (lib.list()[0].reason!=='zum Kaffee' || lib.list()[0].extra)) throw Error('premature change');
              }
              for(let n=0;n<500 && ['queued','planning'].includes(lib.list()[0]?.plan?.status);n++)
                await new Promise(resolve=>setTimeout(resolve,20));
            } else if(question && vote) await say(vote);
            const item=lib.list()[0];
            console.log(JSON.stringify({key,turns,question,pick:rows[picked?.id-1],saved:item && {
              from:item.from,to:item.to,reason:item.reason,story:item.story,plan:item.plan,extra:item.extra},events,calls}));
          } finally {run.disconnect();}
        }
      } finally {backend.stop();}
      return;
    }
    const index=await catalog();
    const observe=(code,onGround=true,extra={})=>{
      ms+=1000;
      const {lat,lon}=index.lookup(code);
      rt.observe({observedAt:ms,lat,lon,onGround,simPaused:false,inMenuOrMap:false,gsKts:onGround?0:100,...extra});
    };
    const select=p=>rt.configure(pilotId,{schema:'ga.companion-selection.v1',enabled:true,profile:p},null,{categories:['traffic','ga']});
    select(profile);
    let at='EDTW';
    const ask=async(id,text)=>{
      if(stopped || (calls>=limit && id!=='isolation')) return;
      events=[];reply='';
      observe(at);
      const result=await rt.ask(rt.state().sessionId,text,null,ms);
      // A confirmed trip returns before the background writer. Keep its provider
      // calls inside this turn's budget and wait before removing the fixture.
      for(let n=0;n<500 && library.list().some(item=>['queued','planning'].includes(item.plan?.status));n++)
        await new Promise(resolve=>setTimeout(resolve,20));
      console.log(JSON.stringify({id,events,reply,ok:result.ok,stored:library.list().length,calls}));
      if(events.length && !events.some(e=>e.status===200)) stopped=true;
    };
    if(mode==='activity') {
      await ask('wish','Ach, nach Friedrichshafen könnten wir auch mal.');
      if(reply?.includes('zusammenstellen?')) {
        await ask('replace','Oder einfach zum Baden am See?');
        if(reply?.includes('zusammenstellen?')) {
          await ask('plan','Ja, gerne. Aber diesmal starten wir von Freiburg.');
          if(reply?.includes('festhalten?')) await ask('save','Ja, bitte.');
        }
      }
      return;
    }
    if(mode!=='followup') {
      await ask('unknown','Weißt du noch, als wir nach Friedrichshafen geflogen sind?');
      await ask('casual','Ach, nach Friedrichshafen könnten wir auch mal zum Museum.');
      if(reply?.includes('zusammenstellen?')) await ask('plan-consent','Ja, gerne.');
      await ask('correct','Ja, halt das mal fest, aber wir starten dann von Freiburg.');
      await ask('confirm','Ja, bitte.');
      await ask('planned-only','Wann waren wir in Friedrichshafen?');
    }
    if(mode!=='dialog') {
      await ask('persona-again','Was hattest du mit der Entwicklung des VFR Multitools zu tun?');
      await ask('persona-alt','Hast du eigentlich beim VFR Multitool mitgeholfen?');
    }
    // Independent fixture. The test itinerary is never sent as a real route.
    at='EDTF';
    observe(at);
    rt.setTrip({from:at,to:'EDNY',reason:'Bodensee',until:ms+120000});
    const startTs=ms;
    observe(at);
    {
      await ask('underway','Wohin fliegen wir heute und warum?');
      await ask('smalltalk','Was trinkst du eigentlich am liebsten?');
    }
    observe(at,false);observe('EDNY',false);observe('EDNY');
    observe('EDNY',true,{completedFlight:{kind:'free',distanceNm:68,startTs,endTs:ms+1000,lastContactAt:ms,endReason:'landed'}});
    rt.disconnect();ms+=86400000;
    at='EDTW';
    if(mode==='activity') {
      await ask('wish','Ach, nach Friedrichshafen könnten wir auch mal.');
      if(reply?.includes('zusammenstellen?')) {
        await ask('replace','Oder einfach zum Baden am See?');
        if(reply?.includes('zusammenstellen?')) {
          await ask('plan','Ja, gerne. Aber diesmal starten wir von Freiburg.');
          if(reply?.includes('festhalten?')) await ask('save','Ja, bitte.');
        }
      }
      return;
    }
    if(mode!=='followup') {
      await ask('remember','Weißt du noch, wann wir am Bodensee waren?');
      await ask('repeat','Da könnten wir mal wieder hin.');
      if(reply?.includes('zusammenstellen?')) await ask('repeat-consent','Ja, gerne.');
      await ask('deny','Nein, lass uns das doch offenlassen.');
      await ask('reminisce','Ich denke gern an unseren Ausflug nach Friedrichshafen.');
      await ask('other-year','Weißt du noch, unser Flug an den Bodensee 2024?');
      await ask('different-place','Weißt du noch, wie schön es damals in Paris war?');
      await ask('quote','Meine Freundin sagte: Nach Bremen könnten wir mal fliegen. Ich erzähle dir das nur.');
      await ask('negation','Nach Bremen möchte ich nicht fliegen.');
      await ask('persona','Was hattest du mit der Entwicklung des VFR Multitools zu tun?');
      if(mode==='compare') {
        await ask('persona-next','Wie war das für dich, bei der Entwicklung dabei zu sein?');
        await ask('region','An den Bodensee würde ich gerne mal wieder fliegen.');
        if(reply?.includes('zusammenstellen?')) await ask('region-consent','Ja, gerne.');
        await ask('cancel-region','Nein.');
        await ask('conditional','Wenn wir irgendwann nach Bremen fliegen würden, wie lange wären wir unterwegs?');
        await ask('reported','Mein Bruder würde gerne mal nach Hamburg fliegen.');
        if(limit-calls>=3) {
          await ask('combined','Damals war es schön, lass uns wieder nach Friedrichshafen fliegen.');
          await ask('cancel','Nein.');
        }
        for(const [id,line] of [
          ['music','Welche Musik hörst du eigentlich gerne?'],
          ['quiet','Ich mag es gerade einfach ruhig.'],
          ['view','Was gefällt dir am Fliegen?'],
          ['personal','Bist du eher ein Morgenmensch?'],
          ['coffee','Wie trinkst du deinen Kaffee?'],
          ['weather','Was hältst du von Wolken?']
        ]) await ask(id,line);
      }
      select(profiles.duplicate(profile));
      await ask('isolation','Wann waren wir gemeinsam am Bodensee?');
    } else {
      await ask('known','Wie war unser Ausflug an den Bodensee?');
      await ask('indirect','Weißt du noch, wie wir damals über Hamburg gekreist sind?');
      await ask('combined','Damals war es schön, lass uns wieder nach Friedrichshafen fliegen.');
      await ask('cancel','Nein.');
      await ask('region','An den Bodensee würde ich gerne mal wieder fliegen.');
      if(reply?.includes('zusammenstellen?')) await ask('region-consent','Ja, gerne.');
      await ask('cancel-region','Nein.');
    }
  } finally {
    rt.disconnect();
    fs.rmSync(directory,{recursive:true,force:true});
    console.log(JSON.stringify({mode,calls,tokens,stopped}));
  }
}
run(process.argv[2],Number(process.argv[3])).catch(()=>{console.error('Probe failed');process.exitCode=1;});
