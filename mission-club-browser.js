/* Browser orchestration for the isolated club contract; no legacy seed data enters prompts. */
(function(root){
'use strict';
const core=()=>root.MissionClubIdeasCore;
const date=()=>new Date().toLocaleDateString('en-CA');
const DEST_EVENT_NM=20,FIXED_TARGET_EVENTS=2;
const target=a=>({name:a.n||a.name||a.icao||'',icao:a.icao||'',lat:Number(a.lat),lon:Number(a.lon)});
function route(start,dest){return {start:target(start),target:target(dest)};}
async function regionPlaces(r){
 const midpoint={lat:(r.start.lat+r.target.lat)/2,lon:((r.start.lon+((((r.target.lon-r.start.lon)+540)%360)-180)/2+540)%360)-180};
 const results=await Promise.allSettled([midpoint,r.target].map(async p=>root.MissionPrivateContextCore.resolveBrowser(p)));
 return results.flatMap(r=>r.status==='fulfilled'?r.value.places||[]:[]);
}
async function enrichedFrame(start,dest,recent,event=null,kind=core().pickOccasionKinds?.(recent,1)[0]){const r=route(start,dest);return core().frame(r,recent,event,date(),await regionPlaces(r),kind);}
async function json(prompt,version){const response=await fetchGeminiJsonWithFallback(root.MissionOutputLanguage?root.MissionOutputLanguage.wrap(prompt):prompt,getSelectedAiApiKey(),{promptVersion:version,timeoutMs:40000});if(!response?.parsed)throw(root.createAiJsonFailure?root.createAiJsonFailure(response,'Vereinsidee'):Error('Vereinsidee konnte nicht erstellt werden. Bitte erneut versuchen.'));return response.parsed;}
// Optionale Eventsuche (Sim-Szene vor Fly-ins); Fehler oder kein Treffer lassen normale Ideen zu.
async function eventFor(center,maxNM,airports,mode,count=0){root.gaClubEventSearch={status:'searching',mode};const startedAt=Date.now();
try{if(getSelectedAiProvider()!=='gemini')throw Error('Eventsuche benötigt derzeit Gemini');const result=await root.MissionClubEventsCore.search({start:center,maxNM,date:date(),apiKey:getSelectedAiApiKey(),storage:localStorage});if(!result.cacheHit&&typeof root.recordAiUsageEvent==='function')root.recordAiUsageEvent({provider:'gemini',model:'gemini-3-flash-preview',source:'Veranstaltungssuche',promptVersion:'club-events-search',status:'ok',usage:result.usage||null,durationMs:Date.now()-startedAt});const list=count?root.MissionClubEventsCore.matches(result.events,airports,root.MissionPrivateContextCore.distanceKm,count):[root.MissionClubEventsCore.match(result.events,airports,root.MissionPrivateContextCore.distanceKm)].filter(Boolean),m=list[0]||null;root.gaClubEventSearch={status:'ready',mode,count:result.events.length,matched:m?.event.id||null,matchedIds:list.map(x=>x.event.id),cacheHit:result.cacheHit};return count?list:m;}catch(error){root.gaClubEventSearch={status:'unavailable',mode,error:String(error.message)};console.warn('[CLUB] Optionale Veranstaltungssuche nicht verfügbar.');return count?[]:null;}}
// Direkter Dispatch: Die Suche läuft ab der Zielwahl und hält die Mission höchstens EVENT_WAIT_MS auf.
// Ein späterer Treffer bleibt eine Stunde im Suchspeicher und steht der nächsten Mission zur Verfügung.
const EVENT_WAIT_MS=8000;let prefetched=null;
const eventKey=a=>[Number(a.lat).toFixed(4),Number(a.lon).toFixed(4),date()].join('|');
function prefetchEvents(dest){const key=eventKey(dest);if(prefetched?.key===key)return prefetched.task;const task=eventFor(target(dest),DEST_EVENT_NM,[dest],'destination');prefetched={key,task};return task;}
async function eventWithin(dest,ms){const task=prefetched?.key===eventKey(dest)?prefetched.task:prefetchEvents(dest);let timer;
const result=await Promise.race([task,new Promise(resolve=>{timer=setTimeout(()=>resolve('late'),ms);})]);clearTimeout(timer);prefetched=null;
if(result==='late'){root.gaClubEventSearch={status:'late',mode:'destination',waitedMs:ms};return null;}return result;}
// Picker mit festem Ziel: drei verschiedene Ideen zum selben Platz, Eventsuche rund um das Ziel.
async function choices(airports,context){const fixed=context.fixedTarget||null;if(!fixed&&airports.length<3)throw Error('Für drei Vereinsideen fehlen passende Flugplätze.');const recent=core().history(localStorage);
const fixedEvents=fixed?await eventFor(target(fixed),DEST_EVENT_NM,[fixed],'destination-picker',FIXED_TARGET_EVENTS):[];const eventMatch=fixed?null:await eventFor(target(context.start),context.searchMax,airports,'picker');
context.ensureAlive?.();
const selected=fixed?[fixed,fixed,fixed]:eventMatch?[eventMatch.airport,...airports.filter(a=>a!==eventMatch.airport).slice(0,2)]:airports.slice(0,3);
const fixedPlaces=fixed?regionPlaces(route(context.start,fixed)):null;
const kinds=core().pickOccasionKinds?.(recent,selected.length)||[];
const frames=await Promise.all(selected.map(async(airport,i)=>{const event=fixed?fixedEvents[i]?.event||null:i===0?eventMatch?.event||null:null;const f=fixedPlaces?core().frame(route(context.start,airport),recent,event,date(),await fixedPlaces,kinds[i]):await enrichedFrame(context.start,airport,recent,event,kinds[i]);return {candidateId:'club-'+i,...f};}));context.ensureAlive?.();
const result=await json(core().ideaPrompt(frames),'mission-club-ideas-v1');context.ensureAlive?.();if(!Array.isArray(result.ideas)||result.ideas.length!==3)throw Error('Drei vollständige Vereinsideen erwartet.');
return frames.map((input,i)=>{const rows=result.ideas.filter(x=>x.candidateId===input.candidateId);const idea=rows.length===1&&core().validate(rows[0],input);if(!idea)throw Error('Eine Vereinsidee ist unvollständig.');const airport=selected[i];const r=missionProposalFormatRoute(context.start,airport,'apt');return normalizeMissionProposalChoice({id:input.candidateId+'-'+Date.now(),mode:'apt',profileId:'club_utility',selectedCategory:'club',requestedCategory:'club',target:missionProposalCompactTarget(airport,'apt'),title:idea.occasion,description:idea.groundPlan,subtitle:idea.event ? `${idea.event.startsOn} · ${idea.event.title}` : idea.passenger?.name||'Vereinsflug',routeLabel:r.label,clubProposal:{schema:'club-proposal.v1',input,idea}});});}
async function story({start,dest,proposal=null,contract={}}){let input=core().frame(route(start,dest),core().history(localStorage),null,date());let idea;
if(proposal){if(proposal.schema!=='club-proposal.v1'||!core().sameRoute(proposal.input?.route,input.route))throw Error('Vereinsauswahl passt nicht mehr zur Route.');if(proposal.idea?.event&&proposal.idea.event.endsOn<input.missionDate)throw Error('Der Veranstaltungstermin ist abgelaufen. Bitte neue Vorschläge erstellen.');input={...input,event:proposal.input.event,...(proposal.input.occasionKind?{occasionKind:proposal.input.occasionKind}:{}),geoAnchors:proposal.input.geoAnchors||input.geoAnchors};idea=core().validate(proposal.idea,input);}else{// Festes Ziel (kein Picker): Suche rund um den Zielplatz, damit z. B. die FS Conference am Ziel EDLP auch ohne Picker greift.
const eventMatch=await eventWithin(dest,EVENT_WAIT_MS);input=await enrichedFrame(start,dest,input.recent,eventMatch?.event||null);const parsed=await json(core().ideaPrompt([{candidateId:'club-direct',...input}]),'mission-club-ideas-v1');idea=core().validate(parsed.ideas?.[0],input);}
if(!idea)throw Error('Die Vereinsidee benötigt einen mitfliegenden Vereinskollegen und vollständige Pflichtdaten. Bitte neue Vorschläge erstellen.');
// Boden-Composer (Testschalter ga_person_figures_v1) parallel zum Writer: Look des Vereinskollegen, Packstücke für Lieferung und Gepäck.
const groundVisualTask=root.MissionGroundVisualCore?.enabled?.()?root.MissionGroundVisualCore.ensure(idea,p=>json(p,'ground-visual-club-v1'),{taskDomain:'club_utility',roleProfile:'club_utility_v1'}).catch(e=>{console.warn('[GroundVisual] Verein:',e?.message||e);return null;}):null;
const flightApi=root.MissionPrivateEpisodeV6;
const flightContext=flightApi?.flightContext(contract);
const flight=flightContext?{context:flightContext,bindings:flightApi.flightBindings(flightContext)}:null;
const write=prompt=>root.MissionAirportInformationBrowser?.writePages(prompt,contract,null,p=>json(p,'mission-club-writer-v1'))||json(prompt,'mission-club-writer-v1');
const fill=raw=>flightApi?.resolveReferences?flightApi.resolveReferences(raw,flight?.bindings||{}):raw;
const writerText=core().writerPrompt(idea,input.recent,flight);
let raw=await write(writerText),filled=fill(raw);
// A placeholder without a value never reaches the briefing: one rewrite, like the charter and cargo strands.
if(!filled&&raw&&typeof raw==='object'){raw=await write(writerText+'\nFORMATKORREKTUR: title, story und greeting.text ohne Platzhalter und ohne doppelte eckige Klammern; Vorhaben, Personen und übrige Felder beibehalten. ENTWURF: '+JSON.stringify(raw));filled=fill(raw);}
const prose=filled&&core().prose(filled,idea);if(!prose)throw Error('Das Vereinsbriefing ist unvollständig. Die Idee wurde nicht durch Textbausteine ersetzt.');
if(groundVisualTask)await groundVisualTask;
prose.rawFlightBriefing=typeof raw.flightBriefing==='string'?raw.flightBriefing:'';
const weatherCheck=flightApi?.checkFlightBriefing?.(raw.flightBriefing,flightContext)||null;
prose.flightBriefing=weatherCheck?weatherCheck.text:flightApi?.resolveFlightBriefing(raw.flightBriefing,flightContext)||'';
// Rejected paragraph: show the observations themselves instead of nothing.
const weatherFromData=!prose.flightBriefing&&flightContext?.weather?.some(w=>w.rawMetar||w.windKts!==null||w.visibilityKm!==null);
if(weatherFromData)prose.flightBriefing=flightApi.weatherFallback?.(flightContext)||'';
const m=core().mission(idea,prose);if(weatherFromData&&prose.flightBriefing)m._missionWriterV4Debug.flightBriefingStatus='observations-fallback';if(weatherCheck?.issues?.length)m._missionWriterV4Debug.flightBriefingIssues=weatherCheck.issues;m._missionWriterV4Debug.historyCount=input.recent.length;
Object.assign(contract,{status:'ready',profile:{id:'club_utility',taskDomain:'club_utility',roleProfile:'club_utility_v1'},clubIdea:idea,passenger:m.passenger,paxText:m.pax,cargoText:m.cargo,passengerCount:m.passenger?1:0,plannedPassengerCount:m.passenger?1:0,missionStory:m.s,storyFrame:{trigger:idea.occasion,whyNow:idea.pilotIntent,soughtOutcome:idea.groundPlan,noDelivery:!idea.delivery},route:{...contract.route,startName:input.route.start.name,targetName:input.route.target.name,startIcao:input.route.start.icao,targetIcao:input.route.target.icao},target:{name:input.route.target.name,lat:input.route.target.lat,lon:input.route.target.lon}});
m._missionContractV4=contract;return m;}
root.MissionClubBrowser={choices,story,prefetchEvents};
})(window);
