(function(root){
'use strict';
const L=(de,en)=>root.MissionOutputLanguage?root.MissionOutputLanguage.text(de,en):de;
const core=()=>root.MissionMedicalTransferIdeasCore;
const target=a=>({name:a.n||a.name||a.icao||'',icao:a.icao||'',lat:Number(a.lat),lon:Number(a.lon)});
const aircraft=()=>({...getMissionAircraftCapabilitySnapshot(),patientTransferEnabled:true});
const frame=(start,dest,kind=null)=>core().frame({start:target(start),target:target(dest)},aircraft(),core().history(localStorage),kind);
const kinds=count=>core().pickOccasionKinds(core().history(localStorage),count,Number(aircraft().passengerCapacity)>=2);
async function json(prompt){const r=await fetchGeminiJsonWithFallback(root.MissionOutputLanguage?root.MissionOutputLanguage.wrap(prompt):prompt,getSelectedAiApiKey(),{promptVersion:core().PROMPT_VERSION,timeoutMs:40000});if(!r?.parsed)throw(root.createAiJsonFailure?root.createAiJsonFailure(r,'Der Medizin-Transferauftrag'):Error('Der Medizin-Transferauftrag konnte nicht erstellt werden. Bitte erneut versuchen.'));return r.parsed;}
async function ideas(frames){
 if(frames.some(f=>f.passengerCapacity<1))throw Error('Für die medizinische Begleitung fehlt ein Passagierplatz.');
 const prompt=core().ideaPrompt(frames);
 const parse=raw=>frames.map(input=>{const rows=raw?.ideas?.filter(r=>r.candidateId===input.candidateId)||[];return rows.length===1?core().validate(rows[0],input):null;});
 let raw=await json(prompt),result=parse(raw);
 if(result.some(r=>!r)){raw=await json(prompt+'\nFORMATKORREKTUR: Bewahre Bedürfnisse und Sendungen des Entwurfs. Korrigiere fehlende Felder, Feldlängen, IDs und Gesamtgewichte innerhalb der Grenze. Die Personen laut transportKind: bei patient_transfer genau Patient und medizinische Begleitung, sonst einen Begleiter mit vollständigen Personenfeldern erhalten. Vollständiges JSON. ENTWURF: '+JSON.stringify(raw));result=parse(raw);}
 if(result.some(r=>!r))throw Error('Ein Medizin-Transferauftrag ist unvollständig oder überschreitet die Entwurfsgrenze. Bitte erneut versuchen.');
 return result;
}
async function choices(airports,context){
 if(airports.length<3)throw Error('Für Medizin-Transfervorschläge fehlen passende Zielflugplätze.');
 const selected=airports.slice(0,3),drawn=kinds(selected.length),frames=selected.map((a,i)=>({candidateId:'medical-transfer-'+i,...frame(context.start,a,drawn[i])}));
 const drafts=await ideas(frames);context.ensureAlive?.();
 return frames.map((input,i)=>normalizeMissionProposalChoice({id:input.candidateId+'-'+Date.now(),mode:'apt',profileId:'medical_transfer',selectedCategory:'cargo',requestedCategory:'cargo',target:missionProposalCompactTarget(selected[i],'apt'),title:drafts[i].purpose,description:drafts[i].background,subtitle:drafts[i].shipment.label,paxText:drafts[i].transportKind==='patient_transfer'?L('2 PAX (Patient und medizinische Begleitung)','2 PAX (patient and medical escort)'):`1 PAX (${drafts[i].passenger.role})`,cargoText:core().cargoText(drafts[i]),routeLabel:missionProposalFormatRoute(context.start,selected[i],'apt').label,medicalTransferProposal:{schema:'medical-transfer-proposal.v1',input,idea:drafts[i]}}));
}
async function story({start,dest,proposal,contract={}}){
 const input=frame(start,dest,proposal?proposal.input?.occasionKind:kinds(1)[0]);let idea;
 if(proposal){
  if(proposal.schema!=='medical-transfer-proposal.v1'||!root.MissionClubIdeasCore.sameRoute(proposal.input?.route,input.route))throw Error('Die Medizin-Transferauswahl passt nicht mehr zur Route. Bitte neu auswählen.');
  idea=core().validate(proposal.idea,input);
 }else idea=(await ideas([{candidateId:'direct',...input}]))[0];
 if(!idea)throw Error('Die gewählte Sendung passt nicht mehr zum aktuellen Flugzeug. Bitte neu auswählen.');
 const api=root.MissionPrivateEpisodeV6,context=api.flightContext(contract),flight={context,bindings:api.flightBindings(context)};
 const pageWriter=p=>root.MissionAirportInformationBrowser?.writePages(p,contract,null,json)||json(p);
 const prompt=core().writerPrompt(idea,flight,input.recent);
 // Boden-Composer (Testschalter ga_person_figures_v1) parallel zum Writer: Look der Fachperson/des Kuriers; die Sendung behält ihren Medizin-Pool.
 const groundVisualTask=root.MissionGroundVisualCore?.enabled?.()?root.MissionGroundVisualCore.ensure(idea,p=>fetchGeminiJsonWithFallback(p,getSelectedAiApiKey(),{promptVersion:'ground-visual-medical-v1',timeoutMs:26000}).then(r=>{if(!r?.parsed)throw Error('Boden-Composer ohne Antwort');return r.parsed;}),{taskDomain:'medical_transfer',roleProfile:'medical_sensitive_v1'}).catch(e=>{console.warn('[GroundVisual] Medizin:',e?.message||e);return null;}):null;
 const parse=raw=>{const resolved=root.MissionCharterIdeasCore.resolveReferences(raw,flight.bindings);return resolved&&core().prose(resolved,idea);};
 let raw=await pageWriter(prompt),written=parse(raw);
 if(!written){raw=await pageWriter(prompt+'\nFORMATKORREKTUR: Behalte Auftrag und Sendung bei. Prüfe Textlängen, ausschließlich bekannte Referenzen, die Personen laut transportKind, natürliche Begrüßung und konkrete pilotNotes zur Handhabung. In doppelten eckigen Klammern ausschließlich SCHLÜSSEL, niemals deren Werte. Erlaubt: '+Object.keys(flight.bindings).map(k=>'[['+k+']]').join(', ')+'. Vollständiges JSON. ENTWURF: '+JSON.stringify(raw));written=parse(raw);}
 if(!written)throw Error('Das Medizin-Transferbriefing enthält ungültige Texte oder Referenzen. Bitte erneut versuchen.');
 let brief=api.resolveFlightBriefing(raw.flightBriefing,context);
 if(!context.weather.some(w=>w.rawMetar||w.windKts!==null||w.visibilityKm!==null))brief=L('Für Start und Ziel liegen derzeit keine verwertbaren Wetterbeobachtungen vor.','No usable weather observations are currently available for departure and destination.');
 else if(!brief){try{const repair=await json('Erstelle ausschließlich den Wetterabsatz. Die Geschichte bleibt unverändert. Nur JSON {flightBriefing}. '+core().weatherPrompt(flight));brief=api.resolveFlightBriefing(repair.flightBriefing,context);raw.flightBriefing=repair.flightBriefing;}catch{console.warn('[Medizin-Transfer] Wetterabsatz konnte nicht separat korrigiert werden.');}}
 if(groundVisualTask)await groundVisualTask;
 const m=core().mission(idea,written,brief,contract.route);
 Object.assign(m._missionWriterV4Debug,{weatherSnapshot:context.weather,rawFlightBriefing:raw.flightBriefing||'',historyCount:input.recent.length});
 // Preserve original medical-transfer passenger, sensitivity and separate delivery semantics.
 Object.assign(contract,{status:'ready',profile:{id:'medical_transfer',taskDomain:'medical_transfer',roleProfile:'medical_sensitive_v1'},medicalTransferIdea:m.medicalTransferIdea,passenger:m.passenger,passengerCount:m.passengerCount,plannedPassengerCount:m.plannedPassengerCount,party:m.party,paxText:m.pax,cargoText:m.cargo,missionStory:m.s,target:input.route.target,storyFrame:{trigger:idea.purpose,whyNow:idea.background,shipment:idea.shipment.label,receiver:idea.recipient,arrival:idea.arrival}});
 m._missionContractV4=contract;return m;
}
root.MissionMedicalTransferBrowser={choices,story};
})(window);
