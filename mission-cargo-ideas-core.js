/* Normal APT freight: narrative data only; loading and delivery remain runtime-owned. */
(function(root){
'use strict';
const outLang=()=>root.MissionOutputLanguage||(typeof module!=='undefined'?require('./mission-output-language.js'):null);
const L=(de,en)=>outLang()?outLang().text(de,en):de;
const assetKinds=()=>(root.MissionCargoAssetKinds||(typeof module!=='undefined'?require('./mission-cargo-asset-kinds.js'):null));
const VERSION='cargo-idea.v1', HISTORY_KEY='ga_cargo_idea_history_v1';
const onboard=()=>root.MissionOnboardCore||(typeof module!=='undefined'?require('./mission-onboard-core.js'):null);
const text=(value,max=600)=>typeof value==='string'&&value.trim().length<=max?value.trim():'';
// Kinds of occasion, drawn by the code (mission-occasion-core.js). Saved runs were industrial supply 8 out of 8.
const OCCASION_KINDS=[
 {id:'versorgung',weight:1.3,label:'Laufende Versorgung',essence:'Ein Betrieb oder eine Einrichtung braucht regelmäßig Nachschub. Dieser Flug ist einer von vielen und darf ganz schlicht sein.'},
 {id:'handwerk',weight:1.1,label:'Handwerk',essence:'Jemand hat etwas mit den eigenen Händen hergestellt oder wieder hergerichtet. Der Auftrag lebt von Können und davon, wer am Ziel darauf wartet.'},
 {id:'genuss',weight:1.1,label:'Essen und Trinken',essence:'Die Sendung wird am Ziel zubereitet, verkostet oder aufgetischt. Der Auftrag lebt von den Menschen, die sie herstellen und genießen.'},
 {id:'gemeinschaft',weight:1.1,label:'Gemeinschaft',essence:'Menschen bereiten zusammen etwas vor, das ihnen Freude macht, und die Sendung gehört dazu.'},
 {id:'land',weight:1.1,label:'Land und Garten',essence:'Absender oder Empfänger leben mit dem Jahreslauf draußen. Die Sendung gehört zu dem, was dort wächst oder gepflegt wird.'},
 {id:'handel',weight:1,label:'Laden und Handel',essence:'Ein kleines Geschäft und seine Kundschaft geben den Anlass. Der Auftrag lebt von den Menschen vor und hinter dem Tresen.'},
 {id:'kultur',weight:1,label:'Kunst und Kultur',essence:'Die Sendung gehört zu etwas, das andere sehen, hören oder erleben sollen.'},
 {id:'persoenlich',weight:1,label:'Persönliche Sendung',essence:'Ein Mensch schickt einem anderen etwas, das zwischen ihnen eine Bedeutung hat.'},
 {id:'lernen',weight:0.8,label:'Lernen und Entdecken',essence:'Am Ziel soll jemand mit der Sendung etwas verstehen, ausprobieren oder weitergeben.'},
 {id:'technik',weight:0.9,label:'Technik und Werkstatt',essence:'Am Ziel wird mit der Sendung etwas gebaut, gewartet oder wieder in Gang gebracht.'},
 {id:'eigenwillig',weight:0.7,label:'Eigenwillige Sendung',essence:'Die Sendung oder ihr Anlass ist ungewöhnlich, für die Beteiligten aber völlig selbstverständlich.'}
];
const occasionPlan=(typeof module!=='undefined'&&module.exports?require('./mission-occasion-core.js'):root.GAMissionOccasionCore).create(OCCASION_KINDS,{field:'occasionKind'});
function history(storage){try{const rows=JSON.parse(storage.getItem(HISTORY_KEY)||'[]');return Array.isArray(rows)?rows.slice(-12):[];}catch{return [];}}
function remember(storage,id,idea,written){
 const rows=history(storage).filter(row=>row.id!==id);
 rows.push({id,...(idea.occasionKind?.id?{occasionKind:idea.occasionKind.id}:{}),purpose:idea.purpose,background:idea.background,character:idea.character,sender:idea.sender,recipient:idea.recipient,shipment:idea.shipment.label,memory:idea.memory,opening:written.story.slice(0,180),writerMemory:written.memory});
 while(rows.length>12||JSON.stringify(rows).length>12000)rows.shift();
 try{storage.setItem(HISTORY_KEY,JSON.stringify(rows));}catch{}
}
function frame(route,aircraft={},recent=[],occasionKind=null){
 // Retain the original normal-cargo generation scale, not a weight-and-balance clearance.
 const payload=Number(aircraft.maxPayloadKg);
 const kind=occasionPlan.get(occasionKind);
 return {route,...(kind?{occasionKind:kind}:{}),missionDate:new Date().toLocaleDateString('en-CA'),aircraft:{name:aircraft.name||'',maxPayloadKg:Number.isFinite(payload)?payload:null},maxShipmentLbs:Math.min(319,Number.isFinite(payload)&&payload>0?Math.floor(payload*2.2046226218):319),recent};
}
function ideaPrompt(frames){return `Entwickle eigenständige normale A-B-Frachtaufträge. occasionKind im RAHMEN sagt, wovon der Auftrag lebt; Menschen, Bedarf und Sendung gestaltest du darin frei. Beginne mit dem Bedarf am Ziel und der Beziehung zwischen Absender und Empfänger; daraus entstehen Inhalt und Verpackung. Ein schlichter Anlass ist vollständig: Zeitdruck, Empfindlichkeit, Pointen und technische Besonderheiten sind nicht nötig. Der Flug ist bereits beauftragt; die Wahl des Verkehrsmittels wird weder in der Idee noch in der Geschichte begründet. character beschreibt frei den Charakter des Auftrags, memory den inhaltlichen Kern. recent sind eigene frühere Entwürfe, keine erlebte Vergangenheit; unterscheide dich in Bedarf, Beteiligten und Erzählbewegung, nicht nur in Gegenstand oder Ort.
Fester Ablauf: ein Frachtflug vom Start zum Zielflugplatz, null Passagiere. Die gesamte Sendung wird am Start geladen und am Ziel an einen dortigen Kontakt übergeben; erst danach folgt ihr geplanter weiterer Weg. sender und recipient bleiben Bodenrollen. Keine Bordbegleiter, zusätzlichen Wegpunkte, Abholung oder Rückreise. Keine Voice-Ereignisse unterwegs. Ein zusammengehöriger Versandposten mit Gesamtgewicht inklusive Verpackung, positiv und höchstens maxShipmentLbs. Das ist die Entwurfsgrenze, keine Aussage über freie Zuladung, Volumen oder Schwerpunkt. Keine Eignungsfreigabe für das Flugzeug behaupten. Die bestehende Simulation bildet normalen Gütertransport ab, keine neu erfundenen Sonderverfahren. handling ist leer, sofern keine konkrete Besonderheit besteht; normale Ladungssicherung nicht als besondere Aufgabe ausschmücken.
Die Beteiligten und ihr organisatorischer Anlass dürfen fiktiv sein. Reale Betriebsausfälle, Termine oder örtliche Einrichtungen nicht als recherchierte Tatsachen ausgeben; Flugplatznamen und Route stammen aus dem Rahmen. Ein Zielort ist kein Zwang zu einer lokalen Spezialität. missionDate ist der heutige Planungsstand; Jahreszeit und relative Termine müssen dazu passen. Ohne benötigten Termin keine Jahreszeit ergänzen. aircraft nennt das verfügbare Flugzeug: Entwickle handhabbare Packstücke dafür, ohne unbekannte Abmessungen oder eine Beladbarkeitsprüfung zu erfinden.
${onboard()?.GROUND_CAST_PROMPT||''} Bei Fracht liefert start die Sendung an (zum Absender gehörend), arrival nimmt sie entgegen (der Empfangskontakt aus recipient/arrival).
Nur JSON {ideas:[{candidateId,purpose,background,sender,recipient,arrival,character,memory,shipment:{label,weightLbs,packaging,handling,assetKind},groundCast:{start:[{role,gender}],arrival:[{role,gender}]}}]}. ${assetKinds()?.promptLine()||''} Für jeden Rahmen genau eine Idee. Texte bis 600 Zeichen, shipment.label bis 160, packaging und handling bis 300. weightLbs ist eine Zahl. arrival nennt die Übergabe am Zielflugplatz und den vorgesehenen nächsten Bodenschritt. Keine Passagier-, Greeting- oder Eventfelder.
RAHMEN: ${JSON.stringify(frames)}`;}
function validate(raw,input){
 if(!raw||typeof raw!=='object'||raw.passenger||Number(raw.passengerCount||0)!==0||raw.greeting||raw.narrativeEvents?.length)return null;
 const fields=['purpose','background','sender','recipient','arrival','character','memory'];
 if(fields.some(key=>!text(raw[key])))return null;
 const s=raw.shipment;
 if(!s||!text(s.label,160)||!text(s.packaging,300)||typeof s.handling!=='string'||s.handling.length>300||!Number.isFinite(s.weightLbs)||s.weightLbs<=0||s.weightLbs>input.maxShipmentLbs)return null;
 return {schema:VERSION,...(occasionPlan.keep(input.occasionKind)?{occasionKind:occasionPlan.keep(input.occasionKind)}:{}),missionDate:input.missionDate,...Object.fromEntries(fields.map(key=>[key,text(raw[key])])),shipment:{label:s.label.trim(),weightLbs:s.weightLbs,packaging:s.packaging.trim(),handling:s.handling.trim(),...(assetKinds()?.clean(s.assetKind)?{assetKind:assetKinds().clean(s.assetKind)}:{})},...(onboard()?.groundCastFrom?.(raw.groundCast)?{groundCast:onboard().groundCastFrom(raw.groundCast)}:{}),route:input.route};
}
function weatherPrompt(flight){return `flightBriefing beschreibt ausschließlich die gelieferten Start-/Zielbeobachtungen mit Stationsbezug, Aktualität und Datenlücken. Wind, vorhandene Böen, Sicht und Wolken örtlich zuordnen. Ältere oder zeitlich unbekannte Meldungen ausdrücklich so einordnen. Wolkenbasis und Ceiling nicht gleichsetzen. Fehlende Werte sind unbekannt, nicht windstill oder böenfrei. Keine Beobachtung entlang der Strecke, Ankunftsprognose oder Flugfreigabe ableiten. Zahlen und Einheiten ausschließlich als [[Referenz]] aus WERTE. Vorhandene start.gust und target.gust verwenden. Nur existierende Schlüssel, keine eigenen Zahlen oder Umrechnungen. In den Klammern steht der Schlüssel aus WERTE, niemals sein aufgelöster Wert. Die Strecke zeigt die App selbst an. Bei fehlendem Wetter genügt ein kurzer Satz. Maximal 850 Zeichen. FLUGDATEN: ${JSON.stringify(flight.context)} WERTE: ${JSON.stringify(flight.bindings)}`;}
function writerPrompt(idea,flight,recent){return `Schreibe ein natürliches, konkretes Briefing für den Frachtflug. Außenstehender Erzähler, Beteiligte in der dritten Person; den Piloten bei Bedarf mit du ansprechen. Erzähle, wer die Sendung benötigt, wofür sie bestimmt ist und was nach der Übergabe geschehen soll. Der Transportflug ist bereits der Auftrag und wird selbstverständlich vorausgesetzt. Lass die Wahl des Verkehrsmittels unerörtert, auch wenn ein älterer Ideenentwurf oder die HISTORY sie begründet. Keine Vergleiche mit anderen Transportwegen und keine Vorteile des Lufttransports erläutern. Bewahre dabei Sendung, Bedarf und Beteiligte. Der Umfang richtet sich nach dem Anlass; ein einfacher Vorgang darf in wenigen Sätzen vollständig erzählt sein. Bewahre den Charakter der Idee, auch ihre Schlichtheit oder ihren beiläufigen Humor. Ergänze keinen Terminzwang, Schaden, Engpass oder besondere Empfindlichkeit, wenn die Idee diese nicht enthält. Technische Typenbezeichnungen tragen nur dann zum Text bei, wenn sie für den Auftrag wirklich etwas erklären. Erzähle die konkrete Situation; bewerte im Text nicht, zu welcher Auftragsgattung sie gehört oder wie alltäglich, bodenständig oder unaufgeregt sie ist. Der Ton soll sich aus den Vorgängen ergeben. Erwähne null Passagiere nicht als Kontrast zu den Bodenrollen; diese Information steht bereits im Payload-Abschnitt. Keine Pflichtdramaturgie, Werbesprache oder allgemeine Schlussweisheit. Erzähle aus dem Stand vor dem Abflug: Vorgeschichte ist geschehen, Laden, Flug, Entladen und Übergabe liegen noch bevor. Keine Szene oder Gedanken aus dem bevorstehenden Flug vorwegnehmen. Der Pilot befördert Fracht, null Passagiere; Menschen handeln ausschließlich am Boden. Keine direkte Rede, Begrüßung oder angekündigte Bordunterhaltung.
Die Sendung steht zusätzlich im Payload-Abschnitt. story soll ihren Zusammenhang erklären, nicht Datenlisten wiederholen. Verpackung oder Handhabung nur erwähnen, wenn sie zum Verständnis beitragen. pilotNotes enthält ausschließlich eine konkrete besondere Handhabung aus shipment.handling, sonst leer. Keine zusätzlichen Aufgaben, Zusicherungen oder pauschalen Sicherheitshinweise. Keine erfundenen Wetter-, Pisten- oder Routenangaben in story; operative Daten stehen separat. HISTORY hilft gegen wiederkehrende Motive, Einstiege und Formulierungen, nicht zum Nachschreiben.
Nur JSON {title,story,flightBriefing,pilotNotes,memory}. title bis 110 Zeichen, story 180–1800 Zeichen als unverbindlicher redaktioneller Zielwert; vollständige Sätze gehen vor, memory bis 600 Zeichen, pilotNotes bis 500. ${weatherPrompt(flight)}
IDEE: ${JSON.stringify({...idea,occasionKind:undefined})} HISTORY: ${JSON.stringify(recent)}`;}
function prose(raw,idea){
 if(!raw||!text(raw.title,110)||text(raw.story,Infinity).length<180||!text(raw.memory)||raw.greeting||raw.passenger||raw.narrativeEvents?.length)return null;
 if(raw.pilotNotes!=null&&(typeof raw.pilotNotes!=='string'||raw.pilotNotes.length>500))return null;
 if(!idea.shipment.handling&&text(raw.pilotNotes,500))return null;
 return {title:raw.title.trim(),story:raw.story.trim(),memory:raw.memory.trim(),pilotNotes:text(raw.pilotNotes,500)};
}
function cargoText(idea){return `${idea.shipment.label} (${idea.shipment.weightLbs} lbs)`;}
function mission(idea,written,brief,route={}){
 const routeText=`Route: ${route.startName||idea.route.start.name} → ${route.targetName||idea.route.target.name}${Number.isFinite(route.distanceNm)?` · ${route.distanceNm.toLocaleString(outLang()?outLang().locale():'de-DE',{maximumFractionDigits:1})} NM`:''}.`;
 const story=[written.story,routeText,brief||L('Der Wetterabsatz konnte nicht erstellt werden; bitte die Wetterdaten separat prüfen.','The weather paragraph could not be created; please check the weather data separately.'),written.pilotNotes?`${L('Besondere Hinweise: ','Special notes: ')}${written.pilotNotes}`:''].filter(Boolean).join('\n\n');
 return {t:written.title,s:story,story,missionStory:story,cat:'cargo',missionType:'apt',pax:'0 PAX',paxText:'0 PAX',passengerCount:0,plannedPassengerCount:0,passenger:null,party:null,cargo:cargoText(idea),cargoText:cargoText(idea),cargoIdea:{...idea,writerMemory:written.memory},_source:'Fracht-Ideen V1',_missionPlanV2:{status:'ready',plan:{taskDomain:'cargo',primaryObjective:idea.purpose,storyFrame:{shipment:idea.shipment.label,receiver:idea.recipient,arrival:idea.arrival},sceneKind:'none'}},sceneIntent:{summary:'A-B-Frachtflug mit Übergabe am Zielflugplatz.',visibleIdeas:[],densityHint:'none'},_missionWriterV4Debug:{writerMode:'cargo-v1',writerAccepted:true,rawAiStory:written.story,writerStory:story,flightBriefing:brief,flightBriefingStatus:brief?'accepted-bindings':'unavailable'}};
}
const api={OCCASION_KINDS:occasionPlan.entries,pickOccasionKinds:occasionPlan.pick,VERSION,HISTORY_KEY,history,remember,frame,ideaPrompt,validate,weatherPrompt,writerPrompt,prose,cargoText,mission};
root.MissionCargoIdeasCore=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
