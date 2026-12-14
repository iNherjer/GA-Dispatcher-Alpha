// Fixed synthetic data only. No user profiles, logbook, voice or real flight data.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {models} from './flight-companion-probe.mjs';
import voice from '../mission-boarding-voice-core.js';
import profiles from '../pax-companion-profile-core.js';
import initiative from '../ga-tracker-client/tracker-companion-initiative.js';
import content from '../ga-tracker-client/tracker-companion-content.js';
import traces from './flight-companion-initiative.cjs';

const situations=[
  ['unknown',null],
  ['pass',{flights:4,landings:0,date:'2026-10-25'}],
  ['landing',{flights:4,landings:2,date:'2026-10-25'}]
];
function compact(profile,history,allowQuestion) {
  const cue=!history?'Über frühere Besuche ist nichts bekannt.':
    history.landings?'Ihr seid auf diesem Platz schon gemeinsam gelandet.':
    'Ihr seid schon mehrfach gemeinsam an diesem Platz vorbeigeflogen. Nur diese Vorbeiflüge sind belegt.';
  return [profiles.intercom(profile).baseContext,
    'Freiflug. Ein Flugplatz liegt laut Karte in eurer Nähe. Luftfahrt interessiert dich.',
    cue,
    'Was geht dir persönlich dazu durch den Kopf? Sprich kurz und beiläufig mit dem Piloten auf Deutsch. Bleib bei dem, was du weißt.',
    ...(allowQuestion?[]:['Als Aussage ohne Rückfrage.']),
    'Wenn du nichts sagen möchtest, bleibt der Text leer.',
    'Nur ein JSON-Objekt mit dem einzigen Feld text als Zeichenkette, höchstens 160 Zeichen.'
  ].join('\n');
}
export async function comparePlaces(send,rounds=1) {
  if (![1,2].includes(rounds)) throw Error('Invalid rounds');
  const results=[];
  for(let round=0;round<rounds;round++) for(const model of models) {
    for(const [scenario,history] of situations) for(const variant of (round?['compact','current']:['current','compact'])) {
      const profile=profiles.update(profiles.fromTemplate('maren'),{placeMemory:true,contextualRecall:true});
      const poi={id:'synthetic-only',kind:'airfield',interested:true,history};
      let ms=0,raw='',tokens=0,status=0;
      const policy=initiative.createInitiative({now:()=>ms,random:()=>0});
      let token;
      for(;ms<=120000;ms+=1000) token=policy.observe({...traces.cruise,observedAt:ms,profileId:profile.id,
        initiative:profile.traits.initiative,poi}).opportunity;
      const engine=content.createInitiativeContent({profile,sessionId:'a',policy,random:()=>round?0.99:0,
        playback:async()=>true,generate:async({prompt})=>{
          const text=variant==='current'?prompt:compact(profile,history,!round);
          const reply=await send(model,{contents:[{parts:[{text}]}],generationConfig:{
            ...voice.geminiTextGenerationConfig(model,true),response_mime_type:'application/json'}});
          status=reply.status;
          tokens=reply.data?.usageMetadata?.totalTokenCount || 0;
          raw=reply.data?.candidates?.[0]?.content?.parts?.filter(p=>!p.thought).map(p=>p.text).join('') || '';
          return raw;
        }});
      const result=await engine.run(token,poi);
      results.push({model,scenario,variant,questions:!round,status,tokens,result,raw});
    }
  }
  return results;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const limit=Number(process.argv[2]);
  if (![12,24].includes(limit)) throw Error('Explicit budget required');
  const key=process.env.GEMINI_API_KEY || readFileSync(new URL('../key.env.local',import.meta.url),'utf8')
    .match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];
  if (!key) throw Error('Missing key');
  let calls=0;
  const rows=await comparePlaces(async(model,request)=>{
    if (++calls>limit) throw Error('Budget exceeded');
    const res=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(18000),
      headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify(request)
    });
    return {status:res.status,data:res.ok?await res.json():null};
  },limit/12);
  for (const row of rows) console.log(JSON.stringify(row));
  console.log('Calls',calls);
}
