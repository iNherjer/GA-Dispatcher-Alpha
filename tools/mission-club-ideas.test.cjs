const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
const core=require('../mission-club-ideas-core.js');const events=require('../mission-club-events-core.js');
const route={start:{name:'A',lat:48,lon:8},target:{name:'B',lat:49,lon:8}};
const input=core.frame(route,[],null,'2026-09-15');
const raw={occasion:'Ein gemeinsamer Besuch.',clubConnection:'Beide sind im selben Verein.',pilotIntent:'Gemeinsam teilnehmen.',passengerIntent:'Die Kollegen treffen.',groundPlan:'Am Clubheim treffen.',passenger:{name:'Ada',role:'Vereinskollegin',gender:'female',personality:'gesellig'},luggage:{label:'Persönliche Tasche',weightLbs:5},delivery:null,eventId:null,memory:'Gemeinsamer Besuch bei Kollegen.'};
const prose={title:'Zu den Kollegen',story:'Ihr habt euch mit euren Kollegen verabredet und fliegt gemeinsam zum Nachbarplatz. Ada freut sich auf das Wiedersehen, und du hast ebenfalls Zeit für die Runde eingeplant. Nach dem Abstellen geht ihr gemeinsam zum vereinbarten Treffpunkt.',greeting:'Ich freue mich auf die Runde.'};
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}};
test('Persönliche Sachen verlangen keine Lieferung; echte Sendung bleibt separat erforderlich',()=>{const idea=core.validate(raw,input);assert.ok(idea);const item={id:'primary-cargo',required:true,objectTitle:'Cardboard'};let result=core.manifestItems([item],idea);assert.equal(result[0].required,false);assert.equal(result[0].deliverAtDestination,false);assert.equal(result[0].handoffWithPassenger,true);idea.delivery={label:'Teil',weightLbs:20,receiver:'Empfänger',purpose:'Reparatur'};result=core.manifestItems([item],idea);assert.equal(result.length,2);assert.equal(result[0].required,true);assert.equal(result[0].handoffWithPassenger,false);assert.equal(result[1].required,false);assert.deepEqual(core.manifestItems([item],null),[item]);});
test('Route und Event werden geprüft; auch eine Lieferung benötigt den Vereinskollegen',()=>{assert.equal(core.sameRoute(route,{...route,target:{lat:0,lon:0}}),false);assert.equal(core.validate({...raw,eventId:'invented'},input),null);assert.equal(core.validate({...raw,passenger:null,passengerIntent:'',delivery:{label:'Teil',weightLbs:8,receiver:'Kollege',purpose:'Reparatur'}},input),null);assert.equal(core.validate({...raw,passenger:null,delivery:null},input),null);});
test('History wird begrenzt, ersetzt IDs und bleibt nur Erinnerung',()=>{const s=storage();for(let i=0;i<20;i++)core.remember(s,'m'+i,core.validate(raw,input),prose);assert.equal(core.history(s).length,12);core.remember(s,'m19',core.validate(raw,input),prose);assert.equal(core.history(s).length,12);assert.match(core.ideaPrompt([{candidateId:'x',...input}]),/kein Fluglogbuch/);assert.doesNotMatch(core.ideaPrompt([{candidateId:'x',...input}]),/Grillwurst|Segelflug|Stammtisch|Mappe/);});
test('Eventdaten benötigen Grounding-Quelle und passenden Zeitraum',()=>{const period=events.windowFor('2026-09-15');const event={id:'e',title:'Fest',visitorInfo:'Besucher willkommen',lat:48,lon:8,startsOn:'2026-09-19',endsOn:'2026-09-20',sourceUrl:'https://example.org/event'};const line=e=>['EVENT',e.id,e.title,e.venue||'',e.lat,e.lon,e.startsOn,e.endsOn,'',e.sourceUrl,e.visitorInfo].join(' | ');const body=(e,supported=true)=>{const text=line(e);return {candidates:[{content:{parts:[{text}]},groundingMetadata:{groundingChunks:[{web:{uri:'https://vertexaisearch.cloud.google.com/grounding-api-redirect/x',title:'example.org'}}],groundingSupports:supported?[{segment:{text},groundingChunkIndices:[0]}]:[]}}]};};const ok=events.parse(body(event),period);assert.equal(ok.length,1);assert.equal(ok[0].sourceMatch,true);assert.deepEqual(ok[0].sourceDomains,['example.org']);assert.equal(events.parse(body({...event,startsOn:'2025-09-19',endsOn:'2025-09-20'}),period).length,0);assert.equal(events.parse(body(event,false),period).length,0,'ohne Beleg-Stütze kein Treffer');const other=events.parse(body({...event,sourceUrl:'https://invented.test'}),period);assert.equal(other[0].sourceMatch,false);assert.equal(other[0].sourceUrl,'https://example.org');});
test('Browser-Auswahl überspringt Seeds, erhält Idee und schreibt nur einmal',async()=>{const s=storage(),requests=[];const ctx={setTimeout,clearTimeout,window:{MissionClubIdeasCore:core,MissionClubEventsCore:{search:async()=>({events:[]}),match:()=>null},MissionPrivateContextCore:{}},localStorage:s,console,Date,getSelectedAiProvider:()=> 'gemini',getSelectedAiApiKey:()=> 'test',missionProposalFormatRoute:()=>({label:'Route'}),missionProposalCompactTarget:x=>x,normalizeMissionProposalChoice:x=>x,fetchGeminiJsonWithFallback:async(prompt)=>{requests.push(prompt);return {parsed:prompt.includes('RAHMEN:')?{ideas:[0,1,2].map(i=>({...raw,candidateId:'club-'+i}))}:{...prose,greeting:{speaker:'passenger',speakerName:'Ada',location:'onboard',text:prose.greeting}}};}};vm.createContext(ctx);vm.runInContext(fs.readFileSync('mission-club-browser.js','utf8'),ctx);const airports=[0,1,2].map(i=>({n:'B'+i,lat:49+i/10,lon:8}));const choices=await ctx.window.MissionClubBrowser.choices(airports,{start:route.start,searchMax:150});assert.equal(choices.length,3);assert.equal(requests.length,1);const mission=await ctx.window.MissionClubBrowser.story({start:route.start,dest:airports[0],proposal:choices[0].clubProposal});assert.equal(requests.length,2);assert.equal(mission.s,prose.story);assert.equal(mission.passenger.name,'Ada');assert.equal(mission.clubIdea.occasion,raw.occasion);await assert.rejects(()=>ctx.window.MissionClubBrowser.story({start:route.start,dest:airports[1],proposal:choices[0].clubProposal}),/Route/);});
test('App Profilprüfung und -anwendung behalten neuen Vertrag ohne Textumbau',()=>{const code=fs.readFileSync('app.js','utf8');const ctx={window:{},console};vm.createContext(ctx);for(const name of ['applyMissionTaskProfileToMission','missionMatchesTaskProfile']){const start=code.indexOf('function '+name+'('),end=code.indexOf('\nfunction ',start+1);vm.runInContext(code.slice(start,end),ctx);}const mission=core.mission(core.validate(raw,input),prose);assert.equal(ctx.missionMatchesTaskProfile(mission,'club_utility',false),true);assert.equal(ctx.applyMissionTaskProfileToMission(mission,false,'club_utility','OLD','OLD').mission.s,prose.story);});
test('Event außerhalb der ersten drei Ziele bekommt genau einen Picker-Platz; Suchfehler lässt drei freie Ideen zu',async()=>{
 const airports=[0,1,2,3].map(i=>({n:'Platz '+i,lat:48+i/10,lon:8}));const event={id:'beleg',title:'Termin',startsOn:'2099-01-01',endsOn:'2099-01-02'};
 let fail=false,inputs;
 const ctx={setTimeout,clearTimeout,window:{MissionClubIdeasCore:core,MissionClubEventsCore:{search:async()=>{if(fail)throw Error('offline');return {events:[event]};},match:()=>({event,airport:airports[3]})},MissionPrivateContextCore:{}},localStorage:storage(),Date,console:{warn(){}},getSelectedAiProvider:()=> 'gemini',getSelectedAiApiKey:()=> 'test',missionProposalFormatRoute:()=>({label:'Route'}),missionProposalCompactTarget:x=>x,normalizeMissionProposalChoice:x=>x,fetchGeminiJsonWithFallback:async prompt=>{inputs=JSON.parse(prompt.split('RAHMEN: ')[1]);return {parsed:{ideas:inputs.map(f=>({...raw,candidateId:f.candidateId,eventId:f.event?.id||null}))}};}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync('mission-club-browser.js','utf8'),ctx);
 let choices=await ctx.window.MissionClubBrowser.choices(airports,{start:route.start,searchMax:150});assert.equal(choices.length,3);assert.equal(choices[0].target.n,'Platz 3');assert.equal(inputs.filter(f=>f.event).length,1);
 fail=true;choices=await ctx.window.MissionClubBrowser.choices(airports,{start:route.start,searchMax:150});assert.equal(choices.length,3);assert.equal(inputs.filter(f=>f.event).length,0);
});
test('Writer erhält konkrete Situation ohne auszuformulierende Vereinsbegründung',()=>{
 const idea=core.validate({...raw,clubConnection:'CONNECTION_SENTINEL',memory:'MEMORY_SENTINEL'},input);
 const prompt=core.writerPrompt(idea);
 assert.doesNotMatch(prompt,/CONNECTION_SENTINEL|MEMORY_SENTINEL/);
 assert.ok(prompt.includes(idea.occasion));
});
test('Nur der benannte Mitflieger darf die Bordbegrüßung sprechen',()=>{
 const idea=core.validate(raw,input);
 const greeting={speaker:'passenger',speakerName:'Ada',location:'onboard',text:prose.greeting};
 assert.equal(core.prose({...prose,greeting},idea).greeting,prose.greeting);
 assert.equal(core.prose({...prose,greeting:{...greeting,location:'destination'}},idea),null);
 assert.equal(core.prose({...prose,greeting:{...greeting,speakerName:'Zielkontakt'}},idea),null);
 const solo={...core.validate(raw,input),passenger:null}; // Previously saved solo contract.
 const written=core.prose({...prose,greeting},solo);
 assert.equal(written.greeting,null);
 assert.equal(core.mission(solo,written).passenger,null);
 assert.equal(core.voicePlan(solo).boarding,null);
 solo.delivery={label:'Teil',weightLbs:8,receiver:'Zielkontakt',purpose:'Reparatur'};
 assert.deepEqual(core.voicePlan(solo).arrival,{speaker:'receiver',speakerName:'Zielkontakt',location:'destination'});
 assert.equal(core.voicePlan(solo).boarding,null);
});
test('Solo-Vereinsbesuch wird im Voice-Pfad nicht zum Frachtflug',()=>{
 const code=fs.readFileSync('passenger-voice.js','utf8');
 const start=code.indexOf('function _cargoMissionFocus()');
 const end=code.indexOf('\nfunction ',start+1);
 let md={clubIdea:{...core.validate(raw,input),passenger:null}};
 const ctx={_activeMissionData:()=>md,_activeTaskDomain:()=> 'club_utility',_activeCargoText:()=> 'Persönliche Tasche',_activePaxText:()=> '0 PAX'};
 vm.createContext(ctx);vm.runInContext(code.slice(start,end),ctx);
 assert.equal(ctx._cargoMissionFocus(),false);
 md.clubIdea.delivery={label:'Teil',receiver:'Kontakt'};
 assert.equal(ctx._cargoMissionFocus(),true);
 md={cat:'club'};
 assert.equal(ctx._cargoMissionFocus(),true);
});

test('Teamkollege bleibt bei Pilotinitiative und Lieferung derselbe Bordsprecher',()=>{
 const idea=core.validate({...raw,pilotIntent:'Ich möchte die Kollegen besuchen.',passengerIntent:'Gemeinsam dabei sein.',delivery:{label:'Teil',weightLbs:8,receiver:'Kontakt am Ziel',purpose:'Vereinshilfe'}},input);
 assert.ok(idea);
 const written=core.prose({...prose,greeting:{speaker:'passenger',speakerName:'Ada',location:'onboard',text:prose.greeting}},idea);
 const mission=core.mission(idea,written);
 assert.equal(mission.pax,'1 PAX (Vereinskollegin)');
 assert.equal(mission.passenger.name,'Ada');
 assert.equal(mission.passenger.greetingText,prose.greeting);
 assert.equal(mission.clubIdea.pilotIntent,idea.pilotIntent);
 assert.equal(mission.clubIdea.voicePlan.boarding.speakerName,'Ada');
 assert.equal(mission.clubIdea.voicePlan.arrival.speakerName,'Kontakt am Ziel');
 assert.equal(core.validate({...raw,passenger:undefined},input),null);
 assert.equal(core.validate({...raw,passenger:[raw.passenger,raw.passenger]},input),null);
 assert.equal(core.validate({...raw,passengerIntent:null},input),null);
});
test('KI Geo-Ereignis muss an belegte Koordinate gebunden sein',()=>{
 const geo={anchorId:'destination',lat:49,lon:8,radiusNm:5};
 const idea=core.validate({...raw,narrativeEvents:[{geo,intent:'Ankunftsumgebung'}]},input);
 assert.ok(idea);assert.equal(idea.narrativeEvents[0].geo.anchorId,'destination');
 // A named anchor supplies its own coordinates (01.12.2026); a wrong copy must not cost all proposals.
 assert.equal(core.validate({...raw,narrativeEvents:[{geo:{...geo,lat:48.8},intent:'x'}]},input).narrativeEvents[0].geo.lat,49);
 assert.equal(core.validate({...raw,narrativeEvents:[{geo:{...geo,anchorId:'invented'},intent:'x'}]},input),null);
});
test('Erzählerische Sidequests verändern weder Flugauftrag noch Manifest-Pflichten',()=>{
 const base=core.validate(raw,input);
 const expanded=core.validate({...raw,narrativeEvents:[{atPercent:60,intent:'Eine fachliche Tätigkeit im Gespräch begleiten.'}]},input);
 const ordinary=core.mission(base,prose),story=core.mission(expanded,prose);
 for(const key of ['profileId','cat','missionType','pax','cargo','targetScene','sceneIntent'])assert.deepEqual(story[key],ordinary[key]);
 const items=[{id:'primary-cargo',required:true},{id:'pax',itemType:'passenger',required:true}];
 assert.deepEqual(core.manifestItems(items,expanded),core.manifestItems(items,base));
 assert.deepEqual(expanded.route,base.route);
 assert.equal(expanded.narrativeEvents.length,1);
});
test('Null, zwei und drei Sidequests bleiben vollständig und ihre Bögen gehen in die History',()=>{
 for(const count of [0,2,3]){
  const narrativeEvents=Array.from({length:count},(_,i)=>({atPercent:20+i*25,intent:'Eigener Gesprächsfaden '+i}));
  const idea=core.validate({...raw,narrativeEvents},input);assert.ok(idea);assert.equal(idea.narrativeEvents.length,count);
  const s=storage();core.remember(s,'m',idea,prose);
  assert.deepEqual(core.history(s)[0].narrativeIntents,narrativeEvents.map(e=>e.intent));
 }
});
test('Lockere TTS-Regie ist auf Vereinskollegen begrenzt und lässt den Wortlaut intakt',()=>{
 const voice=require('../mission-boarding-voice-core.js');const text='Das schauen wir uns nachher an.';
 const club=voice.normalizeSpeaker({name:'Ada',taskDomain:'club_utility'});
 assert.ok(voice.conversationalTtsStyle(club));assert.ok(voice.ttsInput(text,club).endsWith(text));
 for(const taskDomain of ['training','private_return','medical_transfer','']){
  assert.equal(voice.conversationalTtsStyle({taskDomain}),'');assert.equal(voice.ttsInput(text,{taskDomain}),text);
 }
});

test('regional anchors remain grounded and survive proposal acceptance without a second lookup',async()=>{
 const place={name:'Ortsanker',lat:48.4,lon:8.1,source:'osm-poi-tile:1|1',description:'natural=peak'};
 const frame=core.frame(route,[],null,'2026-09-15',[place,place,{...place,source:''}]);
 assert.equal(frame.geoAnchors.length,3);
 const idea=core.validate({...raw,narrativeEvents:[{intent:'Gespräch am Ort',geo:{anchorId:'region-0',lat:place.lat,lon:place.lon,radiusNm:2}}]},frame);
 assert.ok(idea);assert.equal(idea.geoAnchors[2].source,place.source);
 let lookups=0;
 const ctx={setTimeout,clearTimeout,window:{MissionClubIdeasCore:core,MissionPrivateContextCore:{resolveBrowser:()=>{lookups++;throw Error('not needed')}}},localStorage:{getItem:()=>null},getSelectedAiApiKey:()=>'',fetchGeminiJsonWithFallback:async()=>({parsed:{...prose,greeting:{speaker:'passenger',speakerName:'Ada',location:'onboard',text:'Hallo zusammen.'}}})};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync('mission-club-browser.js','utf8'),ctx);
 const mission=await ctx.window.MissionClubBrowser.story({start:route.start,dest:route.target,proposal:{schema:'club-proposal.v1',input:frame,idea}});
 assert.equal(lookups,0);assert.equal(mission.clubIdea.narrativeEvents[0].geo.anchorId,'region-0');
});

test('Vereinsbriefing bindet frische Dispatchwerte auch bei einer gespeicherten Auswahl',async()=>{
 require('../mission-private-outing-core.js');
 const flightApi=require('../mission-private-episode-v6.js');
 const idea=core.validate(raw,input),s=storage();let prompt='';
 let template='Ihr fliegt [[route.distance]] zum Ziel. Die Wetterstation [[start.station]] meldet [[start.wind]], mit Böen bis [[start.gust]].';
 const ctx={setTimeout,clearTimeout,window:{MissionClubIdeasCore:core,MissionPrivateEpisodeV6:flightApi},localStorage:s,getSelectedAiApiKey:()=>'',fetchGeminiJsonWithFallback:async p=>{prompt=p;return {parsed:{...prose,flightBriefing:template,greeting:{speaker:'passenger',speakerName:'Ada',location:'onboard',text:prose.greeting}}};}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync('mission-club-browser.js','utf8'),ctx);
 const run=contract=>ctx.window.MissionClubBrowser.story({start:route.start,dest:route.target,proposal:{schema:'club-proposal.v1',input:{...input,flightContext:{distanceNm:999}},idea},contract});
 const contract={route:{startName:'Start',targetName:'Ziel',distanceNm:18.7},weather:{dep:{raw:{station:'EDDS',windKts:7,gustKts:15}}}};
 const mission=await run(contract);
 assert.match(prompt,/18,7 NM/);assert.doesNotMatch(prompt,/999/);
 assert.equal(mission.s,prose.story+'\n\nDie Strecke ist 18,7 NM lang. Zum Startplatz: Die Wetterstation EDDS meldet 7 Knoten, mit Böen bis 15 Knoten. Für das Ziel liegt keine Wettermeldung vor.');
 assert.equal(mission.story,mission.s);assert.equal(mission.missionStory,mission.s);
 assert.equal(mission._missionContractV4.route.distanceNm,18.7);
 assert.equal(mission._missionWriterV4Debug.rawAiStory,prose.story);
 assert.equal(mission._missionWriterV4Debug.flightBriefingStatus,'accepted-bindings');
 assert.equal(mission.passenger.greetingText,prose.greeting);
 core.remember(s,'new',idea,{story:mission.s});assert.doesNotMatch(JSON.stringify(core.history(s)),/EDDS|18,7/);
 for(const invalid of ['Ihr fliegt 20 NM bei bestem Wetter.','Ihr fliegt [[route.distance]].','Ihr fliegt [[route.distance]] mit [[start.gust]] und [[target.wind]].']){
  template=invalid;const result=await run(contract);
  // Rejected paragraph (01.12.2026): the story stays, the observations themselves follow.
  assert.ok(result.s.startsWith(prose.story+'\n\nStart'),result.s);assert.equal(result._missionWriterV4Debug.flightBriefingStatus,'observations-fallback');
 }
 template='Ihr fliegt [[route.distance]] zum Ziel. Für das Wetter liegen dem Briefing keine Messwerte vor.';
 const missing=await run({route:{distanceNm:18.7}});
 assert.match(missing.s,/18,7 NM lang\. Für Start und Ziel liegt keine Wettermeldung vor/);assert.match(prompt,/fehlende|Fehlende/);
 assert.equal(missing._missionWriterV4Debug.flightBriefingStatus,'accepted-bindings');
});
test('Frachtart der Lieferung wird gefiltert übernommen',()=>{const base=core.validate(raw,input);assert.ok(base);const withKind=core.validate({...raw,luggage:raw.luggage?{...raw.luggage,assetKind:'duffel'}:null,delivery:{label:'Kiste Funkakkus',weightLbs:12,receiver:'Platzwart',purpose:'Für den Flugtag',assetKind:'toolbox'}},input);assert.ok(withKind,'delivery fixture valid');assert.equal(withKind.delivery.assetKind,'toolbox');const bad=core.validate({...raw,delivery:{label:'Kiste',weightLbs:12,receiver:'Platzwart',purpose:'Für den Flugtag',assetKind:'rocket'}},input);assert.ok(bad);assert.equal('assetKind' in bad.delivery,false);assert.equal(base.delivery?.assetKind,undefined);});

test('Flugsimulator-Szene wird erkannt und vor Fly-ins bevorzugt',()=>{
 const period=events.windowFor('2026-11-20');assert.equal(period.through,'2026-11-22');
 assert.match(events.prompt({name:'EDLP',lat:51.61,lon:8.62},100,period),/Flugsimulator-Szene[\s\S]*kind = flightsim[\s\S]*Fly-ins und Flugfeste; kind = aviation/);
 const row=(id,kind,lat,lon)=>['EVENT',id,id,'Ort',lat,lon,'2026-11-21','2026-11-21',kind,'https://example.org/'+id,'Eintritt frei'].join(' | ');
 const text=[row('flyin','aviation',48.01,8),row('fsc','flightsim',48.5,8),row('leer','',48.2,8)].join('\n');
 const body={candidates:[{content:{parts:[{text}]},groundingMetadata:{webSearchQueries:['q'],groundingChunks:[{web:{title:'example.org'}}],groundingSupports:[{segment:{text},groundingChunkIndices:[0]}]}}]};
 const parsed=events.parse(body,period);assert.deepEqual(parsed.map(e=>e.kind),['aviation','flightsim','aviation']);
 assert.deepEqual(events.prioritized(parsed).map(e=>e.id),['fsc','flyin','leer']);
 const km=(a,b)=>Math.abs(a.lat-b.lat)*111;
 const m=events.match(parsed,[{n:'Fly-in-Platz',lat:48,lon:8},{n:'Flughafen',lat:48.5,lon:8}],km);
 assert.equal(m.event.id,'fsc');assert.equal(m.airport.n,'Flughafen');
 assert.equal(events.match(parsed,[{n:'Fly-in-Platz',lat:48,lon:8}],km).event.id,'flyin','ohne passenden Platz bleibt das Fly-in');
 assert.match(core.ideaPrompt([{candidateId:'x',...input}]),/kind flightsim ist eine Veranstaltung der Flugsimulator-Szene/);
});

test('Festes Ziel ohne Picker sucht Events am Zielplatz und gibt den Treffer an die Idee',async()=>{
 const dest={n:'Paderborn',icao:'EDLP',lat:51.614,lon:8.616};const event={id:'fsc',title:'FS Conference',kind:'flightsim',lat:51.614,lon:8.616,startsOn:'2026-11-21',endsOn:'2026-11-21',visitorInfo:'Eintritt frei'};
 let searchArgs,ideaInput;
 const ctx={setTimeout,clearTimeout,window:{MissionClubIdeasCore:core,MissionClubEventsCore:{search:async a=>{searchArgs=a;return {events:[event]};},match:events.match},MissionPrivateContextCore:{resolveBrowser:async()=>({places:[]}),distanceKm:(a,b)=>Math.hypot(a.lat-b.lat,a.lon-b.lon)*111}},localStorage:storage(),console:{warn(){}},Date,getSelectedAiProvider:()=> 'gemini',getSelectedAiApiKey:()=> 'test',
  fetchGeminiJsonWithFallback:async prompt=>{if(prompt.includes('RAHMEN:')){ideaInput=JSON.parse(prompt.split('RAHMEN: ')[1])[0];return {parsed:{ideas:[{...raw,candidateId:'club-direct',eventId:'fsc'}]}};}return {parsed:{...prose,greeting:{speaker:'passenger',speakerName:'Ada',location:'onboard',text:prose.greeting}}};}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync('mission-club-browser.js','utf8'),ctx);
 const mission=await ctx.window.MissionClubBrowser.story({start:{n:'Pattonville',icao:'EDTQ',lat:48.864,lon:9.225},dest});
 assert.equal(searchArgs.start.icao,'EDLP');assert.equal(searchArgs.maxNM,20);
 assert.equal(ideaInput.event.id,'fsc');assert.equal(mission.clubIdea.event.title,'FS Conference');
 assert.equal(ctx.window.gaClubEventSearch.mode,'destination');assert.equal(ctx.window.gaClubEventSearch.matched,'fsc');
});

test('Picker mit festem Ziel: drei Ideen zum selben Platz, genau eine mit dem Event am Ziel',async()=>{
 assert.equal(events.MATCH_KM,20);
 const dest={n:'Paderborn',icao:'EDLP',lat:51.614,lon:8.616};const event={id:'fsc',title:'FS Conference',kind:'flightsim',lat:51.70,lon:8.616,startsOn:'2026-11-21',endsOn:'2026-11-21',visitorInfo:'Eintritt frei'};
 let searchArgs,inputs,resolves=0;
 const ctx={setTimeout,clearTimeout,window:{MissionClubIdeasCore:core,MissionClubEventsCore:{search:async a=>{searchArgs=a;return {events:[event]};},match:events.match,matches:events.matches},MissionPrivateContextCore:{resolveBrowser:async()=>{resolves++;return {places:[]};},distanceKm:(a,b)=>Math.hypot(a.lat-b.lat,a.lon-b.lon)*111}},localStorage:storage(),console:{warn(){}},Date,getSelectedAiProvider:()=> 'gemini',getSelectedAiApiKey:()=> 'test',missionProposalFormatRoute:()=>({label:'Route'}),missionProposalCompactTarget:x=>x,normalizeMissionProposalChoice:x=>x,
  fetchGeminiJsonWithFallback:async prompt=>{inputs=JSON.parse(prompt.split('RAHMEN: ')[1]);return {parsed:{ideas:inputs.map(f=>({...raw,candidateId:f.candidateId,eventId:f.event?.id||null}))}};}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync('mission-club-browser.js','utf8'),ctx);
 const choices=await ctx.window.MissionClubBrowser.choices([],{start:{n:'Pattonville',icao:'EDTQ',lat:48.864,lon:9.225},searchMax:150,fixedTarget:dest});
 assert.equal(choices.length,3);assert.equal(choices.map(c=>c.target.icao).join(),'EDLP,EDLP,EDLP');
 assert.equal(searchArgs.start.icao,'EDLP');assert.equal(searchArgs.maxNM,20);assert.equal(resolves,2,'Ortskontext nur einmal für alle drei');
 assert.equal(inputs.filter(f=>f.event).length,1);assert.equal(choices[0].clubProposal.idea.event.id,'fsc','Event in 9,5 km zählt mit 20-km-Radius');
 assert.equal(ctx.window.gaClubEventSearch.mode,'destination-picker');
});

test('Verein mit festem Ziel: zwei Events auf zwei Ideen, Sim-Szene zuerst',async()=>{
 const dest={n:'Paderborn',icao:'EDLP',lat:51.614,lon:8.616};
 const fsc={id:'fsc',title:'FS Conference',kind:'flightsim',lat:51.614,lon:8.616,startsOn:'2026-11-21',endsOn:'2026-11-21',visitorInfo:'Eintritt frei'};
 const flyin={...fsc,id:'flyin',title:'Fly-in',kind:'aviation'};
 let inputs;
 const ctx={setTimeout,clearTimeout,window:{MissionClubIdeasCore:core,MissionClubEventsCore:{search:async()=>({events:[flyin,fsc]}),match:events.match,matches:events.matches},MissionPrivateContextCore:{resolveBrowser:async()=>({places:[]}),distanceKm:()=>1}},localStorage:storage(),console:{warn(){}},Date,getSelectedAiProvider:()=> 'gemini',getSelectedAiApiKey:()=> 'test',missionProposalFormatRoute:()=>({label:'Route'}),missionProposalCompactTarget:x=>x,normalizeMissionProposalChoice:x=>x,
  fetchGeminiJsonWithFallback:async prompt=>{inputs=JSON.parse(prompt.split('RAHMEN: ')[1]);return {parsed:{ideas:inputs.map(f=>({...raw,candidateId:f.candidateId,eventId:f.event?.id||null}))}};}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync('mission-club-browser.js','utf8'),ctx);
 await ctx.window.MissionClubBrowser.choices([],{start:{n:'Pattonville',icao:'EDTQ',lat:48.864,lon:9.225},searchMax:150,fixedTarget:dest});
 assert.equal(inputs.map(f=>f.event?.id||'-').join(),'fsc,flyin,-');
});

test('Platzhalter im Text werden eingesetzt; Unbekanntes wird abgelehnt',()=>{
 const fill=require('../mission-private-episode-v6.js').resolveReferences,values={'route.distance':'47,3 NM','target.wind':'3 Knoten'};
 const out=fill({title:'A [[route.distance]]',story:'[[ target.wind ]], [[47,3 NM]].',greeting:{text:'Nur [[route.distance]]!'},experienceRecap:{moments:['[[target.wind]]']},flightBriefing:'[[route.distance]]'},values);
 assert.deepEqual(out,{title:'A 47,3 NM',story:'3 Knoten, 47,3 NM.',greeting:{text:'Nur 47,3 NM!'},experienceRecap:{moments:['3 Knoten']},flightBriefing:'[[route.distance]]'});
 for(const story of ['[[start.gust]]','[[route.distance','route.distance]]'])assert.equal(fill({title:'A',story,greeting:null},values),null);
 assert.equal(fill({title:'A',story:'x',greeting:'[[y]]'},values),null);
 const real=require('../mission-private-return-core.js');assert.equal(typeof real.validateProse,'function');
});
test('Platz ohne Meldung wird nur von der App beschrieben (Feldtest EDTQ 01.12.2026)',()=>{
 const api=require('../mission-private-episode-v6.js');
 const target={station:'EDTL',observedAt:'2026-12-01T12:50:00Z',windKts:3,windDeg:350,visKm:7,ceilingFtAgl:2100,stationDistanceNm:24.6,raw:'METAR EDTL'};
 const route={startName:'Pattonville Airport',targetName:'Winzeln-Schramberg Airport',distanceNm:47.3};
 const f=api.flightContext({route,weather:{dest:{raw:target}}});
 const text=api.resolveFlightBriefing('Wir starten in Pattonville bei ruhigen Bedingungen für unseren Flug über [[route.distance]]. Für unser Ziel liegt die aktuellste Meldung der Station [[target.station]] von [[target.observedAt]] vor. Dort weht ein leichter Wind mit [[target.wind]] aus [[target.direction]], bei einer Sichtweite von [[target.visibility]]. Da der Bezugsort der Messung etwa [[target.stationDistance]] vom Platz entfernt liegt, behalten wir die Entwicklung im Auge.',f);
 assert.doesNotMatch(text,/ruhig|Pattonville|\[\[/);
 assert.ok(text.startsWith('Die Strecke ist 47,3 NM lang. Für den Startplatz liegt keine Wettermeldung vor. Für unser Ziel liegt'),text);
 assert.match(text,/3 Knoten aus 350°/);
 // Nothing usable left, or a cut in the middle of a sentence: the plain values.
 for(const t of ['Beim Start ist es ruhig, am Ziel weht [[target.wind]] über [[route.distance]].','Über [[route.distance]] weht es ca. [[target.wind]] stark.']){const plain=api.resolveFlightBriefing(t,f);assert.match(plain,/Wind 3 kt aus 350°/);assert.doesNotMatch(plain,/ruhig/);}
 // Target without report, departure measured.
 const g=api.flightContext({route,weather:{dep:{raw:{...target,station:'EDDS'}}}});
 const t2=api.resolveFlightBriefing('In Pattonville weht [[start.wind]]. Am Ziel lockt [[route.distance]] weiter Sonnenschein.',g);
 assert.equal(t2,'Die Strecke ist 47,3 NM lang. Zum Startplatz: In Pattonville weht 3 Knoten. EDDS ist 25 NM vom Start entfernt. Für das Ziel liegt keine Wettermeldung vor. Meldung: EDDS 1.12.2026, 12:50 UTC, Hauptwolkenuntergrenze 2100 Fuß über Grund.');
 // Both measured: untouched.
 const both=api.flightContext({route,weather:{dep:{raw:target},dest:{raw:target}}});
 assert.equal(api.resolveFlightBriefing('Über [[route.distance]] bei [[start.wind]].',both),'Über 47,3 NM bei 3 Knoten. EDTL ist 25 NM vom Start und 25 NM vom Ziel entfernt. Meldung: EDTL 1.12.2026, 12:50 UTC, Hauptwolkenuntergrenze 2100 Fuß über Grund.');
 // None: no AI sentence at all.
 assert.doesNotMatch(api.resolveFlightBriefing('[[route.distance]] bei herrlicher Sicht.',api.flightContext({route})),/herrlich/);
});
for(const [name,second,calls,ok] of [['bekannter Platzhalter','',1,true],['unbekannter Platzhalter','ohne',2,true],['zweimal unbekannt','[[x.y]]',2,false]])
test('Vereinsablauf: '+name,async()=>{
 let n=0;const idea=core.validate(raw,input);
 const api=require('../mission-private-episode-v6.js');
 const answer=extra=>({title:'Zu den Kollegen',story:prose.story+' '+extra,greeting:{speaker:'passenger',speakerName:'Ada',location:'onboard',text:prose.greeting},flightBriefing:'Ihr fliegt [[route.distance]] zum Ziel. Wetterangaben sind nicht verfügbar.'});
 const ctx={setTimeout,clearTimeout,window:{MissionClubIdeasCore:core,MissionPrivateEpisodeV6:api,MissionPrivateContextCore:{}},localStorage:storage(),Date,console,getSelectedAiProvider:()=>'openai',getSelectedAiApiKey:()=>'x',
  fetchGeminiJsonWithFallback:async()=>({parsed:answer(++n===1?(calls===1?'[[route.distance]]':'[[x.y]]'):second)})};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync('mission-club-browser.js','utf8'),ctx);
 const a={n:'A',icao:'',lat:48,lon:8},b={n:'B',icao:'',lat:49,lon:8};
 const run=ctx.window.MissionClubBrowser.story({start:a,dest:b,proposal:{schema:'club-proposal.v1',input:{...input,route:{start:{name:'A',icao:'',lat:48,lon:8},target:{name:'B',icao:'',lat:49,lon:8}}},idea},contract:{route:{startName:'A',targetName:'B',distanceNm:47.3}}});
 if(ok){const m=await run;assert.doesNotMatch(m.story,/\[\[|\]\]/);assert.match(m.story,/47,3 NM/);}else await assert.rejects(run,/unvollständig/);
 assert.equal(n,calls);
});
test('Veranstaltungssuche: vorab gestartet nur einmal gesucht, langsame Suche hält die Mission nicht auf',async()=>{
 for(const late of [false,true]){
  let searches=0,recorded=0,release;const airport={n:'B',icao:'',lat:49,lon:8},event={id:'beleg',title:'Termin',startsOn:'2099-01-01',endsOn:'2099-01-02'};
  const ctx={setTimeout:(fn,ms)=>setTimeout(fn,ms/400),clearTimeout,window:{recordAiUsageEvent:()=>recorded++,MissionClubIdeasCore:{...core,ideaPrompt:f=>{ctx.frames=f;throw Error('stop');}},MissionClubEventsCore:{search:async()=>{searches++;if(late)await new Promise(r=>{release=r;});return {events:[event]};},match:()=>({event,airport})},MissionPrivateContextCore:{resolveBrowser:async()=>({places:[]})}},localStorage:storage(),Date,console:{warn(){}},getSelectedAiProvider:()=>'gemini',getSelectedAiApiKey:()=>'x'};
  vm.createContext(ctx);vm.runInContext(fs.readFileSync('mission-club-browser.js','utf8'),ctx);
  ctx.window.MissionClubBrowser.prefetchEvents(airport);
  await assert.rejects(ctx.window.MissionClubBrowser.story({start:{n:'A',lat:48,lon:8},dest:airport}),/stop/);
  assert.equal(searches,1);assert.equal(!!ctx.frames[0].event,!late);assert.equal(ctx.window.gaClubEventSearch.status,late?'late':'ready');
  if(late){release();await new Promise(r=>setTimeout(r,5));}
  assert.equal(recorded,1);
 }
});

test('Anlassart entscheidet der Code: verschieden je Vorschlag, gedämpft nach History, Event geht vor',()=>{
 const three=core.pickOccasionKinds([],3);assert.equal(new Set(three.map(k=>k.id)).size,3);
 const first=Array.from({length:400},()=>core.pickOccasionKinds([{occasionKind:'gesellig'}],1)[0].id).filter(id=>id==='gesellig').length;
 const fresh=Array.from({length:400},()=>core.pickOccasionKinds([],1)[0].id).filter(id=>id==='gesellig').length;
 assert.ok(first<fresh,`${first} < ${fresh}`);
 const kind=core.OCCASION_KINDS[0],frame=core.frame(route,[],null,'2026-12-01',[],kind);
 assert.ok(core.ideaPrompt([frame]).includes(kind.essence));assert.equal(core.frame(route,[],{id:'e',lat:1,lon:1},'2026-12-01',[],kind).occasionKind,undefined);
 const idea=core.validate(raw,frame),s=storage();assert.deepEqual(idea.occasionKind,{id:kind.id,label:kind.label});
 core.remember(s,'x',idea,prose);assert.equal(core.history(s)[0].occasionKind,kind.id);
});
test('Gesprächsmomente unterwegs und Orte der Gegend sind kein Briefingstoff',()=>{
 const idea=core.validate({...raw,narrativeEvents:[{atPercent:40,intent:'MOMENT_SENTINEL'}]},core.frame(route,[],null,'2026-12-01',[{name:'ORT_SENTINEL',source:'x',lat:48.5,lon:8}]));
 assert.equal(idea.narrativeEvents.length,1);assert.doesNotMatch(core.writerPrompt(idea),/SENTINEL|narrativeEvents|geoAnchors/);
});
test('Wetterabsatz: Entfernung nennt die App, fehlende Station, Uhrzeit oder Untergrenze deckt das Roh-METAR ab (Feldtest 01.12.2026)',()=>{
 const api=require('../mission-private-episode-v6.js'),at='2026-12-01T13:20:00Z';
 const dep={station:'EDDS',observedAt:at,windKts:2,visKm:10,cloudBaseFtAgl:800,ceilingFtAgl:1600,stationDistanceNm:10.1,raw:'METAR EDDS 011320Z AUTO VRB02KT 9999 FEW008 OVC016'};
 const dest={station:'EDTL',observedAt:at,windKts:4,windDeg:350,visKm:7,cloudBaseFtAgl:800,ceilingFtAgl:2000,stationDistanceNm:24.6,raw:'METAR EDTL 011320Z 35004KT 7000 FEW008 OVC020'};
 const make=(a,b)=>api.flightContext({route:{startIcao:'EDTQ',targetIcao:'EDTW',startName:'P',targetName:'W',distanceNm:47.3},weather:{dep:{raw:a},dest:{raw:b}}});
 const f=make(dep,dest),values=api.flightBindings(f);
 assert.equal(values['start.visibility'],'10 km oder mehr');assert.equal(values['target.visibility'],'7 km');assert.equal(values['start.cloudBase'],undefined);
 assert.equal(api.resolveFlightBriefing('Über [[route.distance]] bei [[start.wind]] und [[target.wind]].',f),'Über 47,3 NM bei 2 Knoten und 4 Knoten. EDDS ist 10 NM vom Start entfernt, EDTL ist 25 NM vom Ziel entfernt. METAR: EDDS 011320Z AUTO VRB02KT 9999 FEW008 OVC016 / EDTL 011320Z 35004KT 7000 FEW008 OVC020');
 const full='[[route.distance]] [[start.station]] [[start.observedAt]] [[start.ceiling]] [[target.station]] [[target.observedAt]] [[target.ceiling]].';
 assert.doesNotMatch(api.resolveFlightBriefing(full,f),/METAR/);
 assert.match(api.resolveFlightBriefing('[[route.distance]] bei [[start.wind]].',make(dep,dep)),/EDDS ist 10 NM vom Start und 10 NM vom Ziel entfernt\. METAR: EDDS 011320Z[^/]*$/);
 assert.equal(api.flightBindings(make({...dep,ceilingFtAgl:null},dest))['start.cloudBase'],'800 Fuß über Grund');
});
