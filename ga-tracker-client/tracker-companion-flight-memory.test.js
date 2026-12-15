'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createFlightMemory}=require('./tracker-companion-flight-memory');
const {createConversation}=require('./tracker-companion-conversation');
function begin(memory,value,type='thread'){
  const t=memory.begin(value);
  const source=t.schema.properties.conversation.properties.source.enum[0];
  return t.prepare({text:'Okay.',conversation:{source,mode:'keep',value:''},
    changes:[{source,operation:'add',type,target:'new',value}]});
}
test('budget overflow keeps earlier topics, never partially applies a change',()=>{
  const memory=createFlightMemory(Date.now,createConversation(Date.now));
  for(const c of 'abc')assert.equal(begin(memory,c.repeat(100)).commit().discarded,false);
  const reply=begin(memory,'d'.repeat(100));
  assert.equal(reply.text,'Okay.');
  assert.equal(reply.commit().discarded,true);
  assert.equal(reply.commit(),null);
  const prompt=memory.begin('Hallo').rules.join(' ');
  for(const c of 'abc') assert.ok(prompt.includes(c.repeat(100)));
  assert.ok(!prompt.includes('d'.repeat(100)));
});
test('stale commits, expiry and rollback prevent stale prompt reuse',()=>{
  let ms=1000;
  const now=()=>ms;
  const memory=createFlightMemory(now,createConversation(now));
  const pending=begin(memory,'Oslo');
  begin(memory,'angespannt','mood').commit();
  assert.equal(pending.commit(),null);
  const delayed=begin(memory,'Berlin');
  ms+=900000;
  assert.equal(delayed.current(),false);
  assert.equal(delayed.commit(),null);
  begin(memory,'Kopenhagen').commit();
  ms--;
  assert.doesNotMatch(memory.begin('Hallo').rules.join(' '),/Oslo|Berlin|Kopenhagen|angespannt/);
});

function planEdit(type,pilot,changes){
  const mem=createFlightMemory(Date.now,createConversation(Date.now));
  const first=begin(mem,'Schiltach',type);
  first.commit();
  const turn=mem.begin(pilot);
  const props=turn.schema.properties.changes.items.properties;
  const source=props.source.enum[0],target=props.target.enum[1];
  assert.ok(props.revision);
  const prepared=turn.prepare({text:'Okay.',conversation:{source,mode:'keep',value:''},
    changes:changes.map(op=>({source,type,target,operation:'replace',value:'Freiburg',...op}))});
  return {mem,prepared,target};
}
for(const type of ['via','flight','ground'])test('G8d protects existing '+type+' and commits a quoted correction on playback only',()=>{
  const pilot='Heute nehmen wir doch Freiburg. Berlin war früher.';
  for(const changes of [[{}],[{revision:'Freiburg'}],[{revision:'Freiburg.'}],
    [{revision:'Berlin war früher'}],[{revision:'Lieber Freiburg'}],
    [{operation:'close',value:''}],
    [{operation:'close',value:'',revision:pilot},{operation:'add',target:'new'}],
    [{operation:'add',target:'new'},{operation:'close',value:'',revision:pilot}]]){
    const {mem,prepared}=planEdit(type,pilot,changes);
    assert.equal(prepared,null);
    assert.match(mem.planContext().hint,/Schiltach/);
  }
  const {mem,prepared,target}=planEdit(type,pilot,[{revision:'nehmen wir doch Freiburg'}]);
  assert.match(mem.planContext().hint,/Schiltach/);
  assert.equal(prepared.commit().discarded,false);
  assert.match(mem.planContext().hint,/Freiburg/);
  assert.ok(mem.begin('Hallo').schema.properties.changes.items.properties.target.enum.includes(target));
  const cancel=planEdit(type,'Streich Schiltach bitte.',[{operation:'close',value:'',revision:'Streich Schiltach'}]);
  cancel.prepared.commit();
  assert.equal(cancel.mem.planContext(),null);
});
test('G8d plan edit cannot survive a change of session or partially write other topics',()=>{
  const {mem,prepared}=planEdit('via','Lieber Freiburg.',[{revision:'Lieber Freiburg'}]);
  mem.clear();
  assert.equal(prepared.commit(),null);
  assert.equal(mem.planContext(),null);
  const failed=planEdit('via','Island und Freiburg.',[{operation:'add',target:'new',type:'thread',value:'Island'},{}]);
  assert.equal(failed.prepared,null);
  assert.doesNotMatch(failed.mem.begin('Hallo').rules.join(' '),/Island/);
});
test('G10.2 ungrounded temporary additions and unsupported thread closures cannot erase the previous conversation',()=>{
 let time=1000;
 const now=()=>time;
 const history=createConversation(now),mem=createFlightMemory(now,history);
 begin(mem,'Norwegen').commit();
 history.remember('Von Norwegen','Erzähl später.');
 for(const [operation,type,value] of [['add','mood','gut gelaunt'],['close','thread',''],['close','thread','erledigt']]){
   const turn=mem.begin('Was wollte ich erzählen?',true);
   const props=turn.schema.properties.changes.items.properties;
   const source=props.source.enum[0],target=operation==='add'?'new':props.target.enum[1];
   const reply=turn.prepare({text:'Von Norwegen.',conversation:{mode:'keep',value:'',source},
      changes:[{source,operation,target,type,value}]});
   assert.equal(reply.commit().discarded,true);
   assert.equal(history.recent(++time).length,1);
 }
 const context=mem.begin('Hallo').rules.join(' ');
 assert.match(context,/Norwegen/);
 assert.doesNotMatch(context,/gut gelaunt/);
 history.clear();
});

test('unproven thread close leaves independent updates intact',()=>{
  const memory=createFlightMemory(Date.now,createConversation(Date.now));
  begin(memory,'Norwegen').commit();
  const turn=memory.begin('Ich bin entspannt.');
  const source=turn.schema.properties.conversation.properties.source.enum[0];
  const target=turn.schema.properties.changes.items.properties.target.enum[1];
  const reply=turn.prepare({text:'Okay.',conversation:{source,mode:'keep',value:''},changes:[
    {source,operation:'close',target,type:'thread',value:''},
    {source,operation:'add',target:'new',type:'mood',value:'entspannt'}
  ]});
  assert.ok(reply.commit().discarded);
  const prompt=memory.begin('Hallo').rules.join(' ');
  assert.match(prompt,/Norwegen/);
  assert.match(prompt,/entspannt/);
});

test('budget rejection cannot promise a new flight intention',()=>{
  const memory=createFlightMemory(Date.now,createConversation(Date.now));
  for(const letter of 'abc')begin(memory,letter.repeat(100)).commit();
  const value='W'.repeat(80);
  const turn=memory.begin(value,true);
  const source=turn.schema.properties.conversation.properties.source.enum[0];
  const plan={text:'Das machen wir.',conversation:{source,mode:'keep',value:''},
    changes:[{source,operation:'add',type:'via',target:'new',value}]};
  assert.equal(turn.prepare(plan),null);
  const reply=turn.rejectedReply({plan});
  assert.ok(reply.clarify);
  assert.notEqual(reply.text,plan.text);
  assert.ok(reply.commit().discarded);
  assert.equal(memory.planContext(),null);
});
test('G12 rejected batch leaves unrelated heard history intact',()=>{
  let t=1000;
  const now=()=>t;
  const history=createConversation(now),memory=createFlightMemory(now,history);
  history.remember('Hallo','Schön dich zu sehen.');
  for(const c of 'abc')begin(memory,c.repeat(100)).commit();
  assert.ok(begin(memory,'d'.repeat(100)).commit().discarded);
  assert.equal(history.recent(++t)[0].pilot,'Hallo');
  history.clear();
});
test('G13 a verbatim question alone cannot retire a story, explicit withdrawal still works',()=>{
 const memory=createFlightMemory(Date.now,createConversation(Date.now));
 assert.equal(begin(memory,'Norwegen').commit().discarded,false);
 const close=(pilot,extra)=>{
  const t=memory.begin(pilot,true);
  const source=t.schema.properties.conversation.properties.source.enum[0];
  const target=t.schema.properties.changes.items.properties.target.enum[1];
  return t.prepare({text:'Okay.',conversation:{source,mode:'keep',value:''},
    changes:[{source,operation:'close',target,type:'thread',value:pilot,...extra}]}).commit();
 };
 assert.equal(close('Welches Land habe ich gerade gemeint?',{}).discarded,true);
 assert.equal(close('Ich behalte die Geschichte für mich.',{abschluss:'widerrufen'}).discarded,false);
 assert.doesNotMatch(memory.begin('Hallo').rules.join(' '),/Norwegen/);
});
