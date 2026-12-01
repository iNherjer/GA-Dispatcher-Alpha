(function(root){
'use strict';
const L=(de,en)=>root.MissionOutputLanguage?root.MissionOutputLanguage.text(de,en):de;
const core=()=>root.MissionCargoIdeasCore;
const target=a=>({name:a.n||a.name||a.icao||'',icao:a.icao||'',lat:Number(a.lat),lon:Number(a.lon)});
const frame=(start,dest,kind=null)=>core().frame({start:target(start),target:target(dest)},getMissionAircraftCapabilitySnapshot(),core().history(localStorage),kind);
const kinds=count=>core().pickOccasionKinds(core().history(localStorage),count);
async function json(prompt){const r=await fetchGeminiJsonWithFallback(root.MissionOutputLanguage?root.MissionOutputLanguage.wrap(prompt):prompt,getSelectedAiApiKey(),{promptVersion:'cargo-v1',timeoutMs:40000});if(!r?.parsed)throw(root.createAiJsonFailure?root.createAiJsonFailure(r,'Der Frachtauftrag'):Error('Der Frachtauftrag konnte nicht erstellt werden. Bitte erneut versuchen.'));return r.parsed;}
async function ideas(frames){
 const prompt=core().ideaPrompt(frames);
 const parse=raw=>frames.map(input=>{const rows=raw?.ideas?.filter(r=>r.candidateId===input.candidateId)||[];return rows.length===1?core().validate(rows[0],input):null;});
 let raw=await json(prompt),result=parse(raw);
 if(result.some(r=>!r)){raw=await json(prompt+'\nFORMATKORREKTUR: Bewahre Bedürfnisse und Sendungen des Entwurfs. Korrigiere fehlende Felder, Feldlängen, IDs und Gesamtgewichte innerhalb der Grenze. Keine Passagiere oder Bordansagen hinzufügen. Vollständiges JSON. ENTWURF: '+JSON.stringify(raw));result=parse(raw);}
 if(result.some(r=>!r))throw Error('Ein Frachtauftrag ist unvollständig oder überschreitet die Entwurfsgrenze. Bitte erneut versuchen.');
 return result;
}
async function choices(airports,context){
 if(airports.length<3)throw Error('Für Frachtvorschläge fehlen passende Zielflugplätze.');
 const selected=airports.slice(0,3),drawn=kinds(selected.length),frames=selected.map((a,i)=>({candidateId:'cargo-'+i,...frame(context.start,a,drawn[i])}));
 const drafts=await ideas(frames);context.ensureAlive?.();
 return frames.map((input,i)=>normalizeMissionProposalChoice({id:input.candidateId+'-'+Date.now(),mode:'apt',profileId:'auto',selectedCategory:'cargo',requestedCategory:'cargo',target:missionProposalCompactTarget(selected[i],'apt'),title:drafts[i].purpose,description:drafts[i].background,subtitle:drafts[i].shipment.label,paxText:'0 PAX',cargoText:core().cargoText(drafts[i]),routeLabel:missionProposalFormatRoute(context.start,selected[i],'apt').label,cargoProposal:{schema:'cargo-proposal.v1',input,idea:drafts[i]}}));
}
async function story({start,dest,proposal,contract={}}){
 const input=frame(start,dest,proposal?proposal.input?.occasionKind:kinds(1)[0]);let idea;
 if(proposal){
  if(proposal.schema!=='cargo-proposal.v1'||!root.MissionClubIdeasCore.sameRoute(proposal.input?.route,input.route))throw Error('Die Frachtauswahl passt nicht mehr zur Route. Bitte neu auswählen.');
  idea=core().validate(proposal.idea,input);
 }else idea=(await ideas([{candidateId:'direct',...input}]))[0];
 if(!idea)throw Error('Die gewählte Sendung passt nicht mehr zum aktuellen Flugzeug. Bitte neu auswählen.');
 const api=root.MissionPrivateEpisodeV6,context=api.flightContext(contract),flight={context,bindings:api.flightBindings(context)};
 const pageWriter=p=>root.MissionAirportInformationBrowser?.writePages(p,contract,null,json)||json(p);
 const prompt=core().writerPrompt(idea,flight,input.recent);
 // Boden-Composer (Testschalter ga_person_figures_v1) parallel zum Writer.
 const groundVisualTask=root.MissionGroundVisualCore?.enabled?.()?root.MissionGroundVisualCore.ensure(idea,p=>fetchGeminiJsonWithFallback(p,getSelectedAiApiKey(),{promptVersion:'ground-visual-cargo-v1',timeoutMs:26000}).then(r=>{if(!r?.parsed)throw Error('Boden-Composer ohne Antwort');return r.parsed;}),{taskDomain:'cargo',roleProfile:''}).catch(e=>{console.warn('[GroundVisual] Fracht:',e?.message||e);return null;}):null;
 const parse=raw=>{const resolved=root.MissionCharterIdeasCore.resolveReferences(raw,flight.bindings);return resolved&&core().prose(resolved,idea);};
 let raw=await pageWriter(prompt),written=parse(raw);
 if(!written){raw=await pageWriter(prompt+'\nFORMATKORREKTUR: Behalte Auftrag und Sendung bei. Prüfe Textlängen, ausschließlich bekannte Referenzen, null Passagiere, keine Begrüßung und pilotNotes nur bei besonderer Handhabung. In doppelten eckigen Klammern ausschließlich SCHLÜSSEL, niemals deren Werte. Erlaubt: '+Object.keys(flight.bindings).map(k=>'[['+k+']]').join(', ')+'. Vollständiges JSON. ENTWURF: '+JSON.stringify(raw));written=parse(raw);}
 if(!written)throw Error('Das Frachtbriefing enthält ungültige Texte oder Referenzen. Bitte erneut versuchen.');
 let brief=api.resolveFlightBriefing(raw.flightBriefing,context);
 if(!context.weather.some(w=>w.rawMetar||w.windKts!==null||w.visibilityKm!==null))brief=L('Für Start und Ziel liegen derzeit keine verwertbaren Wetterbeobachtungen vor.','No usable weather observations are currently available for departure and destination.');
 else if(!brief){try{const repair=await json('Erstelle ausschließlich den Wetterabsatz. Die Geschichte bleibt unverändert. Nur JSON {flightBriefing}. '+core().weatherPrompt(flight));brief=api.resolveFlightBriefing(repair.flightBriefing,context);raw.flightBriefing=repair.flightBriefing;}catch{console.warn('[Cargo] Wetterabsatz konnte nicht separat korrigiert werden.');}}
 if(groundVisualTask)await groundVisualTask;
 const m=core().mission(idea,written,brief,contract.route);
 Object.assign(m._missionWriterV4Debug,{weatherSnapshot:context.weather,rawFlightBriefing:raw.flightBriefing||'',historyCount:input.recent.length});
 // Normal cargo keeps the original auto profile and zero-passenger transport semantics.
 Object.assign(contract,{status:'ready',profile:{id:'auto',taskDomain:'general',roleProfile:'general_passenger_v1'},cargoIdea:m.cargoIdea,passenger:null,passengerCount:0,plannedPassengerCount:0,party:null,paxText:m.pax,cargoText:m.cargo,missionStory:m.s,target:input.route.target,storyFrame:{trigger:idea.purpose,whyNow:idea.background,shipment:idea.shipment.label,receiver:idea.recipient,arrival:idea.arrival}});
 m._missionContractV4=contract;return m;
}
root.MissionCargoBrowser={choices,story};
})(window);
