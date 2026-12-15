'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createFlightMemory}=require('./tracker-companion-flight-memory');
const {createConversation}=require('./tracker-companion-conversation');
function setup(type='via'){
 let ms=1000;
 const now=()=>ms,mem=createFlightMemory(now,createConversation(now));
 const seed=mem.begin('Schiltach'),source=seed.schema.properties.conversation.properties.source.enum[0];
 seed.prepare({text:'Okay.',conversation:{source,mode:'keep',value:''},changes:[{source,operation:'add',target:'new',type,value:'Schiltach'}]}).commit();
 function turn(pilot,status,value='',revision='',text='Einverstanden?',changes=[],token,kind=type,target){
   ms+=1000;
   const t=mem.begin(pilot,true,token || mem.takeProposal(ms));
   const props=t.schema.properties;
   const source=props.conversation.properties.source.enum[0];
   return t.prepare({plan:{status,value,revision,type:status==='unchanged'?'none':kind,target:target ?? (status==='unchanged'?'none':props.plan.properties.target.enum[1])},
     text,changes:changes.map(o=>({...o,source})),conversation:{mode:'keep',value:'',source}});
 }
 const offer=(text='Einverstanden?')=>turn('Vielleicht Freiburg?', 'proposed','Freiburg','',text);
 return {mem,turn,offer,take:()=>mem.takeProposal(++ms),wait:()=>ms+=60000};
}
for(const type of ['via','flight','ground'])test('G8f only a played proposal can be accepted once for '+type,()=>{
 const {mem,turn,offer}=setup(type);
 offer().commit();
 assert.match(mem.planContext().hint,/Schiltach/);
 const reply=turn('Ja, genau','accept','','Ja');
 assert.match(mem.planContext().hint,/Schiltach/);
 assert.ok(reply.commit());
 assert.equal(reply.commit(),null);
 assert.match(mem.planContext().hint,/Freiburg/);
 assert.equal(turn('Ja','accept','','Ja'),null);
});
for(const boundary of ['timeout','unplayed','lostAnswer','topic','other','invalid','foreign'])test('G8f expires at '+boundary,()=>{
 const {mem,turn,offer,wait,take}=setup();
 const reply=offer();
 if(boundary!=='unplayed')reply.commit();
 if(boundary==='timeout')wait();
 if(boundary==='lostAnswer')turn('Ja','accept','','Ja');
 if(boundary==='topic')turn('Wolken','unchanged').commit();
 if(boundary==='other')take();
 if(boundary==='invalid')assert.equal(turn('Nein','accept','','Ja'),null);
 if(boundary==='foreign'){
   const foreign=setup();
   assert.equal(foreign.turn('Ja','accept','','Ja','Gut.',[],take()),null);
 }
 assert.equal(turn('Ja','accept','','Ja'),null);
 assert.match(mem.planContext().hint,/Schiltach/);
});
test('G8f conflicting writes are rejected and a fresh correction supersedes the alternative',()=>{
 const {mem,turn,offer}=setup();
 assert.equal(turn('Freiburg','unchanged','','','Okay.',[{operation:'add',type:'via',target:'new',value:'Freiburg'}]),null);
 offer().commit();
 turn('Heute lieber Ulm','agreed','Ulm','lieber Ulm').commit();
 assert.match(mem.planContext().hint,/Ulm/);
 assert.equal(turn('Ja','accept','','Ja'),null);
});

test('G9 the only audible question names both choices and rejecting the proposal cannot retire the plan',()=>{
 const {mem,offer,turn}=setup();
 const reply=offer('Klappt das mit dem Wind?');
 assert.equal(reply.text,'Freiburg statt Schiltach?');
 reply.commit();
 assert.equal(turn('Nein, wir bleiben beim Plan','withdrawn','','Nein'),null);
 assert.match(mem.planContext().hint,/Schiltach/);
});

test('G10 a ground activity cannot be submitted against the overflight ID',()=>{
 const {mem,turn}=setup();
 assert.equal(turn('lieber baden','proposed','baden','','Okay.',[],null,'ground'),null);
 assert.equal(turn('lieber baden','agreed','baden','lieber baden','Okay.',[],null,'ground'),null);
 assert.match(mem.planContext().hint,/Schiltach/);
 const duplicate=[{target:'new',type:'ground',operation:'add',value:'baden'}];
 assert.equal(turn('Nach der Landung baden','agreed','baden','','Okay.',duplicate,null,'ground','new'),null);
 assert.equal(turn('Nach der Landung baden','agreed','baden','','Okay.',[],null,'via','new'),null);
 turn('Nach der Landung baden','agreed','baden','','Okay.',[],null,'ground','new').commit();
 assert.match(mem.planContext().hint,/Schiltach.*baden/);
});
test('G10.2 an omitted plan keeps conversation edits independent, never opens a second plan write path',()=>{
 const {mem,offer,take}=setup();
 function dialog(pilot,ticket){
   const t=mem.begin(pilot,true,ticket);
   const source=t.schema.properties.conversation.properties.source.enum[0];
   return {t,reply:{text:'Gut.',conversation:{source,mode:'keep',value:''},changes:[]},source};
 }
 const {t,reply,source}=dialog('Von Schweden erzähle ich später.');
 assert.equal(t.schema.required.includes('plan'),false);
 assert.equal(t.schema.propertyOrdering[0],'text');
 assert.equal(t.prepare({...reply,plan:null}),null);
 for(const type of ['via','flight','ground']){
   assert.equal(t.prepare({...reply,changes:[{source,operation:'add',target:'new',type,value:'Schweden'}]}),null);
 }
 const result=t.prepare({...reply,changes:[{source,operation:'add',target:'new',type:'thread',value:'Schweden'}]});
 assert.ok(result.commit());
 assert.match(mem.planContext().hint,/Schiltach/);
 assert.match(mem.begin('Hallo').rules.join(' '),/Schweden/);
 offer().commit();
 const next=dialog('Ja',take());
 assert.ok(next.t.schema.required.includes('plan'));
 assert.equal(next.t.prepare(next.reply),null);
 assert.match(mem.planContext().hint,/Schiltach/);
});

test('open choice holds spontaneous speech until consumed, timeout or session interruption',()=>{
 const {mem,offer,take,turn,wait}=setup();
 const question=offer();
 assert.equal(mem.waiting(),false);
 question.commit();
 assert.equal(mem.waiting(),true);
 const token=take();
 assert.equal(mem.waiting(),false);
 mem.cancelProposal();
 assert.equal(turn('Ja','accept','','Ja','Okay.',[],token),null);
 offer().commit();
 wait();
 assert.equal(mem.waiting(),false);
 offer().commit();
 mem.cancelProposal();
 assert.equal(mem.waiting(),false);
 assert.equal(turn('Ja','accept','','Ja'),null);
 assert.match(mem.planContext().hint,/Schiltach/);
});
