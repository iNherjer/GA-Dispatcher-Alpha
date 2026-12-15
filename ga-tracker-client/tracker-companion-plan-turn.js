'use strict';
// Conversation only. Bind one decision to an existing flight intention.
// An alternative can be accepted only by the very next turn.
function bindPlan(turn,plans,pending){
  const ids=Object.keys(plans);
  if(!ids.length)return turn;
  const kinds=['flight','via','ground'];
  const occupied=new Set(Object.values(plans).map(([type])=>type));
  const pendingId=pending?.target;
  const available=pendingId && Object.hasOwn(plans,pendingId) && plans[pendingId][1]===pending.previous;
  const schema=structuredClone(turn.schema);
  const props=schema.properties.changes.items.properties;
  const statuses=['unchanged','proposed','agreed',...(available?['accept']:['withdrawn'])];
  const string={type:'STRING'};
  props.type.enum=props.type.enum.filter(type=>!kinds.includes(type));
  props.target.enum=props.target.enum.filter(id=>!ids.includes(id));
  delete props.revision;
  schema.properties={plan:{type:'OBJECT',required:['status','type','target','value','revision'],properties:{
    status:{...string,enum:statuses},type:{...string,enum:['none',...kinds]},target:{...string,enum:['none',...ids,...(occupied.size<kinds.length?['new']:[])]},value:string,revision:string
  }},...schema.properties};
  if(available)schema.required=['plan',...schema.required];
  schema.propertyOrdering=available?['plan','text','conversation','changes']:['text','conversation','changes','plan'];
  const rules=turn.rules.slice();
  rules.push('Die bestehenden Vorhaben dieses Fluges sind vereinbart. plan.type bezeichnet den Gegenstand der Änderung (via Überflugort, flight Verlauf, ground Tätigkeit nach der Landung). Die ID gehört genau zu diesem Typ. Bei einer erstmals vereinbarten Wahl für einen freien Typ gilt agreed mit target new, Originalwert und leerer revision. changes erfasst nur Gesprächsinhalte außerhalb des Plans.',
    'Eine Korrektur der angekündigten Erzählung gehört in changes als replace der thread-ID. '+(available?
      'Dabei und bei Rückblick, späterer Idee, Frage zum bisherigen Plan oder anderem Thema gilt für plan unchanged mit type und target none und leeren value und revision.':
      'Das optionale Feld plan entfällt im normalen Gespräch und bei Rückfragen. Es dient ausschließlich einer konkreten Entscheidung oder Alternative für diesen Flug.'),
    'Bei einer offenen Alternative für heute gilt proposed mit bisheriger ID und neuer Wahl in value. Lass revision leer. Bei proposed enthält text nur deine kurze persönliche Reaktion als Aussage. Der Tracker ergänzt die Entscheidungsfrage. Bei jetzt ausdrücklich festgelegter Änderung gilt agreed mit bisheriger ID, neuer Wahl und zusammenhängendem Originalzitat der Änderung einschließlich der Wahl in revision. '+(available?'Bei Ablehnung bleibt der Plan unverändert.':'Bei Widerruf gilt withdrawn mit ID, leerem value und wörtlichem Widerruf in revision.')+' value ist ein Originalausschnitt der aktuellen Aussage, bei via nur der Ort.');
  const choiceHint=available?'Deine unmittelbar letzte Frage als Gesprächsdaten: '+JSON.stringify({
    type:plans[pendingId][0],target:pendingId,frage:pending.value+' statt '+pending.previous+'?'
  })+'. Die aktuelle Antwort bezieht sich bei direkter Zustimmung auf genau diese Auswahl. Dann gilt accept mit diesem Typ und dieser ID, leerem value und wörtlicher Zustimmung in revision. Ablehnung oder Themenwechsel lassen den bisherigen Plan unverändert.':'';
  function prepare(raw){
    if(!raw || !Array.isArray(raw.changes) || raw.changes.some(op=>!op || kinds.includes(op.type) || ids.includes(op.target)))return null;
    // Omission means read-only for all plan types. Malformed updates still fail closed.
    if(!Object.hasOwn(raw,'plan'))return available?null:turn.prepare(raw);
    const p=raw.plan;
    if(!p || typeof p!=='object' || Object.keys(p).length!==5 || !['status','type','target','value','revision'].every(k=>typeof p[k]==='string') ||
       !statuses.includes(p.status))return null;
    const {plan,...base}=raw;
    if(p.status==='unchanged')return p.type==='none' && p.target==='none' && !p.value && !p.revision ? turn.prepare(base):null;
    if(base.conversation?.mode!=='keep')return null;
    if(p.target==='new'){
      if(p.status!=='agreed' || !kinds.includes(p.type) || occupied.has(p.type) || p.revision)return null;
      const add={operation:'add',source:base.conversation.source,type:p.type,target:'new',value:p.value};
      return turn.prepare({...base,changes:[...base.changes,add]});
    }
    if(!Object.hasOwn(plans,p.target))return null;
    const [type,previous]=plans[p.target];
    if(p.type!==type)return null;
    const change={source:base.conversation.source,type,target:p.target,value:p.value};
    if(p.status==='proposed'){
      if(p.revision || !turn.quote(p.value) || p.value===previous)return null;
      const reply=turn.prepare(base);
      if(!reply || !reply.canOffer)return null;
      const value=turn.quote(p.value);
      if(/[?\n]/u.test(previous+value) || value.toLowerCase()===previous.toLowerCase())return null;
      const choice=value+' statt '+previous+'?';
      // Make the last and only question refer to the exact pending choice.
      const text=reply.text.includes('?') || reply.text.length+choice.length>=500 ? choice : reply.text.trim()+' '+choice;
      return {...reply,text,proposal:{target:p.target,previous,value}};
    }
    if(p.status==='accept'){
      if(!available || p.target!==pendingId || p.value || !turn.quote(p.revision))return null;
      return turn.accept(base,pending);
    }
    return turn.prepare({...base,changes:[...base.changes,{...change,operation:p.status==='agreed'?'replace':'close',revision:p.revision}]});
  }
  return {schema,rules,prepare,choiceHint};
}
module.exports={bindPlan};
