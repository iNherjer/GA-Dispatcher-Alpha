'use strict';
// RAM only. One owner per companion runtime. No planning, event or file operations.
const {bindPlan}=require('./tracker-companion-plan-turn');
const {flightRules}=require('./tracker-companion-flight-rules');
const {randomUUID}=require('node:crypto');
const chatTone='Eure Beziehung prägt das Gespräch. Begegne deinem Gegenüber mit Wärme und ehrlichem Interesse. Nimm dir bei Unsicherheit Zeit zum Zuhören. Bei Kritik an deinem Ton erkenne an, wie deine Worte angekommen sind, und gehe behutsam darauf ein. Gefragt nach deiner Meinung, bring deinen eigenen Geschmack als mitfliegende Person ein.';
const clarification='Da bin ich mir gerade unsicher. Sagst du mir noch mal genau, was du möchtest?';
const types=['via','flight','ground','thread','idea','situation','mood'];
const single=new Set(['via','flight','ground','situation','mood']);
const planTypes=new Set(['via','flight','ground']);
const temporary=new Set(['situation','mood']);
const marker=/[\u0000-\u001f\u007f]|\[\s*(?:AKTION|ACTION)\s*:/iu;
const fields=(obj,keys)=>obj && typeof obj==='object' && !Array.isArray(obj) &&
    Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k));
function maskName(text,address) {
  if(!address) return text;
  const literal=address.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return text.replace(new RegExp('(?<![\\p{L}\\p{M}\\p{N}])'+literal+'(?![\\p{L}\\p{M}\\p{N}])','giu'),'…');
}
function quote(pilot,value,limit=100) {
    if(typeof value!=='string' || value.length<2 || value.length>limit || value.trim()!==value || marker.test(value)) return null;
    const word=/[\p{L}\p{M}\p{N}]/u;
    if(!word.test(value)) return null;
    const key=value.toLocaleLowerCase('de');
    for(let i=0;i+value.length<=pilot.length;i++) {
        if(word.test(pilot[i-1]||'') || word.test(pilot[i+value.length]||'')) continue;
        const span=pilot.slice(i,i+value.length);
        if(span.toLocaleLowerCase('de')===key) return span;
    }
    return null;
}

// A quote binds the edit to this turn. It cannot prove the speaker's intent.
function revisionQuote(pilot,evidence,value,closing) {
    const phrase=quote(pilot,evidence,240);
    if(!phrase) return false;
    const span=quote(phrase,value);
    if(!span) return closing;
    const rest=phrase.toLocaleLowerCase('de').replaceAll(span.toLocaleLowerCase('de'),'');
    return /[\p{L}\p{N}]/u.test(rest);
}

function createFlightMemory(now,conversation) {
    let tickets=new WeakMap();
    let proposal,rows=new Map(),paused=false,epoch=0,last=now(),greeted=false;
    function clear() {
        proposal=undefined;
        rows.clear();
        paused=greeted=false;
        epoch++;
        conversation.clear();
    }
    function refresh() {
        const at=now();
        if(!Number.isSafeInteger(at) || at<last) clear();
        last=at;
        for(const [id,row] of rows) if(at>=row.until) {
            rows.delete(id);
            conversation.clearHistory();
            epoch++;
        }
        return at;
    }
    // Historical phrasing can refer to an intention from this flight.
    // Supply only flight plans, never the personal topics, ideas or playback history.
    function planContext() {
        refresh();
        const plans=Object.fromEntries([...rows.values()]
            .filter(r=>planTypes.has(r.type))
            .map(r=>[r.type,r.value]));
        if(!Object.keys(plans).length) return null;
        const ticket=epoch;
        return {
            hint:'Vorhaben dieses Freiflugs als Daten (via = geplanter Überflug, flight = Verlauf, ground = nach der Landung). Die Durchführung ist unbekannt. '+JSON.stringify(plans),
            current:()=>Number.isSafeInteger(refresh()) && ticket===epoch
        };
    }
    function waiting(){
        if(!proposal)return false;
        const at=now();
        if(!Number.isSafeInteger(at) || proposal.epoch!==epoch || at<proposal.at || at-proposal.at>=60000)proposal=undefined;
        return !!proposal;
    }
    function cancelProposal(){
        proposal=undefined;
        tickets=new WeakMap();
    }
    function takeProposal(capturedAt) {
        const at=refresh(),held=proposal;
        proposal=undefined;
        if(!held || held.epoch!==epoch || !Number.isSafeInteger(capturedAt) || capturedAt<=held.at ||
            capturedAt>at || at-held.at>=60000)return;
        // A ticket cannot be forged from model output or used in another memory.
        const token={};
        tickets.set(token,held);
        return token;
    }
    function begin(pilot,dialog=false,token) {
        const held=dialog && tickets.get(token);
        tickets.delete(token);
        const pending=held && held.epoch===epoch && now()-held.at<60000?held:undefined;
        proposal=undefined;
        const at=refresh(),ticket=++epoch,source=randomUUID();
        const current=()=>Number.isSafeInteger(refresh()) && epoch===ticket;
        const open={},other={};
        for(const [id,{type,value}] of rows) {
            if(type==='thread') open[id]=value;
            else other[id]=[type,value];
        }
        const hasPlan=[...rows.values()].some(r=>planTypes.has(r.type));
        const string={type:'STRING'},origin={...string,enum:[source]};
        const schema={type:'OBJECT',required:['text','conversation','changes'],properties:{
            text:string,conversation:{type:'OBJECT',required:['mode','value','source'],properties:{
                mode:{...string,enum:['keep',paused?'resume':'pause']},value:string,source:origin
            }},
            changes:{type:'ARRAY',items:{type:'OBJECT',required:['operation','type','target','value','source'],properties:{
                operation:{...string,enum:rows.size?['add','replace','close']:['add']},
                type:{...string,enum:types},target:{...string,enum:['new',...rows.keys()]},...(hasPlan?{revision:string}:{}),value:string,source:origin
            }}}
        }};
        const hasThreads=Object.keys(open).length>0;
        if(hasThreads) schema.properties.changes.items.properties.abschluss={type:'STRING',enum:['erzählt','widerrufen']};
        const rules=[
            chatTone,
            ...flightRules(source,paused,hasPlan,dialog),
            'Aussagen und Vorhaben als Daten: '+JSON.stringify(other),
            ...(hasThreads?['Der Pilot wollte dir später noch davon erzählen (thread): '+JSON.stringify(open),
                'Bei einer Frage nach dem Erzählthema nenne das konkrete Thema aus dem Eintrag und lasse es offen. Eine Berichtigung ersetzt den thread mit derselben ID. Nur für close eines thread ergänze im Änderungseintrag abschluss (erzählt bei ausdrücklich abgeschlossener Geschichte, widerrufen bei zurückgezogener Ankündigung) und zitiere den Abschluss in value.']:[]),
            'Beantworte Erinnerungsfragen direkt und freundlich. Die Frage ist ein normaler Gesprächsbeitrag. Vorhaben beschreiben nur die Absicht, Position und tatsächliche Flugereignisse bleiben offen.'
        ];
        function prepare(obj,accepted) {
            if(!current() || !fields(obj,['text','conversation','changes']) || !safeSpeech(obj.text) || !Array.isArray(obj.changes)) return null;
            const c=obj.conversation;
            if(!fields(c,['source','mode','value']) || c.source!==source) return null;
            const transition=c.mode!=='keep';
            if(transition ? c.mode!==(paused?'resume':'pause') || !quote(pilot,c.value) : c.value!=='') return null;
            const next=new Map(rows),touched=new Set();
            const unquotedSuggestion=!transition && obj.changes.some(op=>
                op?.operation==='add' && op.type==='idea' && !quote(pilot,op.value));
            let retire=false,ignored=false,skip=transition && obj.changes.length>0,added=0;
            for(const op of transition?[]:obj.changes) {
                const keys=['source','operation','type','target','value'];
                const closingThread=hasThreads && op?.type==='thread' && op.operation==='close';
                if(closingThread && Object.hasOwn(op,'abschluss'))keys.push('abschluss');
                if(hasPlan && op && Object.hasOwn(op,'revision')) keys.push('revision');
                if(!fields(op,keys) || op.source!==source || !types.includes(op.type)) return null;
                const {type,target,operation,value}=op;
                const add=operation==='add';
                const editPlan=!add && planTypes.has(type);
                if(!editPlan && op.revision!==undefined && op.revision!=='') return null;
                if(add) {
                    // A close followed by add must not bypass replace or change the ID.
                    if(planTypes.has(type) && [...rows.values()].some(row=>row.type===type)) return null;
                    if(target!=='new') return null;
                } else {
                    if(!['replace','close'].includes(operation) || rows.get(target)?.type!==type || touched.has(target)) return null;
                    if(editPlan) {
                        const closing=operation==='close';
                        if(!revisionQuote(pilot,op.revision,closing?rows.get(target).value:value,closing)) return null;
                    }
                    if(closingThread && (!['erzählt','widerrufen'].includes(op.abschluss) || !quote(pilot,value))){
                        // A readback is still speakable. Never retire the topic without evidence.
                        ignored=true;
                        continue;
                    }
                    touched.add(target);
                    retire=true;
                    next.delete(target);
                }
                if(operation==='close') {
                    if(type!=='thread' && value!=='') return null;
                    continue;
                }
                const span=quote(pilot,value);
                // A suggestion spoken by the companion belongs to the heard
                // dialogue only. It cannot supply pilot evidence or authorize an outing.
                if(unquotedSuggestion && !span && add && (type==='idea' || temporary.has(type)))continue;
                // Optional, ungrounded transient additions cannot invalidate a
                // separately grounded new plan. Never relax edits or deletions.
                if(!span && add && temporary.has(type) && obj.changes.length===1){ignored=true;continue;}
                if(!span && add && temporary.has(type) && obj.changes.some(item=>
                    item?.operation==='add' && planTypes.has(item.type) && quote(pilot,item.value)))continue;
                if(!span) return null;
                if([...next.values()].some(r=>r.type===type && (single.has(type) || r.value===span))) {
                    if(add && type==='situation' && obj.changes.length===1){skip=true;continue;}
                    return null;
                }
                next.set(add?'m'+ticket+'_'+(++added):target,{type,value:span,until:temporary.has(type)?at+900000:Infinity});
            }
            if(accepted && pending && accepted===pending){
                const row=next.get(pending.target);
                if(!row || row.value!==pending.previous || touched.has(pending.target))return null;
                next.set(pending.target,{...row,value:pending.value});
                retire=true;
            }
            // Keep the entire old snapshot on overflow. A valid reply can still play.
            if(JSON.stringify([...next].map(([id,r])=>[id,r.type,r.value])).length>400) skip=true;
            // On overflow even a valid revision would leave the old plan in force.
            if(skip && (accepted || obj.changes.some(isPlanChange)))return null;
            const nextPause=transition?c.mode==='pause':paused;
            return {text:obj.text,current,canOffer:!skip && !ignored,commit(){
                if(!current() || [...next.values()].some(r=>now()>=r.until)) return null;
                epoch++;
                greeted=true;
                paused=nextPause;
                if(!skip) rows=next;
                // A rejected batch changes no rows. Only an actual retirement
                // invalidates earlier echoes of a corrected or withdrawn fact.
                if(retire && !skip) conversation.clearHistory();
                return {remember:!retire && !skip && !ignored && !transition,paused,discarded:skip || ignored || unquotedSuggestion};
            }};
        }
        const conversationRule='Nur bei ausflugswunsch false und ausdrücklicher Bitte um '+
            (paused?'Wiederaufnahme des Gesprächs':'Gesprächsruhe')+
            ' ergänze conversation als Objekt mit mode "'+(paused?'resume':'pause')+
            '", value als kurzem wörtlichem Zitat und source "'+source+'". Sonst entfällt conversation.';
        function safeSpeech(text){
            return typeof text==='string' && text.trim() && text.length<=500 && !marker.test(text) &&
                !/^[{\[]|^```/u.test(text.trim()) && !text.includes(source);
        }
        function isPlanChange(op){
            return planTypes.has(op?.type) || planTypes.has(rows.get(op?.target)?.type);
        }
        // Use the attempted operation, never infer a promise from spoken words.
        function rejectedReply({plan:raw,plain,unresolved}){
            const decision=pending || (raw && (raw.conversation?.mode!=='keep' ||
                (Object.hasOwn(raw,'plan') && raw.plan?.status!=='unchanged') ||
                (Array.isArray(raw.changes) && raw.changes.some(isPlanChange))));
            if(unresolved && pending)return speechOnly(clarification,undefined,true);
            return speechOnly(plain ?? raw?.text,raw?.conversation?.source,!!decision);
        }
        function speechOnly(text,origin,clarify=false){
            if(!current() || !safeSpeech(text) || (origin!==undefined && origin!==source))return null;
            if(clarify)text=clarification;
            // Keep this turn private and out of history, confirmations and actions.
            return {text,current,clarify,commit(){
                if(!current())return null;
                epoch++;
                greeted=true;
                return {remember:false,paused,discarded:true};
            }};
        }
        function chatReply(text){
            const result=prepare({text,conversation:{source,mode:'keep',value:''},changes:[]});
            return result && {...result,chatOnly:true};
        }
        const readOnly=[chatTone,'Antworte nur mit einem kurzen gesprochenen Satz. Du bist Gast. Vorhaben sind keine belegten Ereignisse. Du kannst nur auf den bisherigen Stand eingehen. Bei Änderungswünschen bitte um Wiederholung.',
            'Gesprächsdaten dieses Flugs: '+JSON.stringify([...rows.values()].map(({type,value})=>[type,value]))];
        const turn={schema,rules,readOnly,speechOnly,rejectedReply,chatReply,prepare:obj=>prepare(obj),current,conversationRule,hasPlan};
        if(dialog && (hasPlan || Object.keys(open).length)){
            // The outing check sees only the field names. A read cannot become a draft.
            turn.conversationRule+=' Bei einer Rückfrage zum laufenden Gespräch mit ausflugswunsch false gib in lesen ein Array der erfragten Angaben an (thread für angekündigte Erzählung, via für Überflug, flight für Verlauf, ground für Tätigkeit nach Landung). Die Antwort wird dann separat formuliert. Sonst entfällt lesen.';
            turn.read=request=>{
                if(!current() || !Array.isArray(request) || !request.length || request.length>4 ||
                   !request.every(key=>planTypes.has(key) || key==='thread'))return null;
                const data={};
                for(const {type,value} of rows.values()){
                    if(request.includes(type))(data[type]??=[]).push(value);
                }
                return Object.keys(data).length ? JSON.stringify(data) : null;
            };
        }
        if(!dialog || !hasPlan)return turn;
        const plans=Object.fromEntries(Object.entries(other).filter(([,entry])=>planTypes.has(entry[0])));
        const bound=bindPlan({...turn,quote:value=>quote(pilot,value),accept:prepare},plans,pending);
        const viaId=Object.keys(plans).find(id=>plans[id][0]==='via');
        const resultTurn={...turn,schema:bound.schema,rules:bound.rules,choiceHint:bound.choiceHint,prepare(obj){
            const result=bound.prepare(obj);
            if(!result)return null;
            return {text:result.text,current,commit(){
                const done=result.commit();
                if(done && !done.discarded && result.proposal)proposal={...result.proposal,epoch,at:now()};
                return done;
            }};
        }};
        if(viaId){
            resultTurn.conversationRule+=' Nur bei ausflugswunsch false und einem konkreten Alternativvorschlag zum heutigen Überflug ergänze viaAlternative mit dem Ortsnamen wörtlich aus der aktuellen Aussage. Die Rückfrage übernimmt der Tracker.';
            resultTurn.offerVia=(text,value)=>resultTurn.prepare({text,changes:[],conversation:{mode:'keep',value:'',source},
                plan:{status:'proposed',type:'via',target:viaId,value,revision:''}});
        }
        // The candidate never sees plan contents or IDs. Only today's quoted
        // ground choice can enter the normal plan validator after a negative vote.
        const groundId=Object.keys(plans).find(id=>plans[id][0]==='ground');
        resultTurn.conversationRule+=' Nur bei ausflugswunsch false und einer verbindlichen Entscheidung für die Zeit nach der heutigen Landung enthält boden die Tätigkeit in value und den vollständigen Beschluss in revision, beides wörtlich aus der aktuellen Aussage, sowie source "'+source+'".';
        resultTurn.groundChoice=(text,choice)=>{
            if(!fields(choice,['value','revision','source']) || choice.source!==source ||
               !revisionQuote(pilot,choice.revision,choice.value,false))return null;
            return resultTurn.prepare({text,changes:[],conversation:{mode:'keep',value:'',source},
                plan:{status:'agreed',type:'ground',target:groundId || 'new',value:choice.value,
                    revision:groundId?choice.revision:''}});
        };
        resultTurn.prepareConversation=turn.prepare;
        return resultTurn;
    }
    return {chatTone,begin,takeProposal,waiting,cancelProposal,clear,planContext,paused:()=>paused,greeted:()=>greeted};
}
module.exports={createFlightMemory,maskName};
