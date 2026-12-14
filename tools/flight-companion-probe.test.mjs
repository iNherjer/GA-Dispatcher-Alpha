import {createMemoryFixture} from './flight-companion-memory-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {comparePlan, models, cases, requestFor, parseTurn, runProbe} from './flight-companion-probe.mjs';
import intercom from '../mission-pax-intent-core.js';

const [lite, flash] = models;
const message = req => req.contents[0].parts[0].text;
const reply = (intent='talk', text='Hallo', extra={}) => ({
  candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({intent,reply:text,...extra})}]}}],
  usageMetadata:{totalTokenCount:11}
});
const request = requestFor(lite,'maren','Hallo');
test('no target, mission instructions, examples or grading labels leak into a normal turn',()=>{
  const existing = intercom.renderFreeQuestion('Hallo',{hasPassenger:true,baseContext:'Maren'},{concernAllowed:false});
  assert.match(existing.prompt,/auf dem Weg nach eurem Ziel/);
  assert.doesNotMatch(message(request),/auf dem Weg|eurem Auftrag|Elba|Pilot Identity|expected|Hangar/);
  assert.match(message(request),/Stellplatz/);
  assert.throws(()=>requestFor(lite,'constructor','Hallo'));
});
test('support cannot be requested when disabled, even with a fabricated result',()=>{
  const off = requestFor(lite,'maren','Hilfe',{support:false});
  assert.throws(()=>parseTurn(reply('help',''),off));
  assert.throws(()=>requestFor(lite,'maren','Hilfe',{support:false,withHelp:true}));
  assert.doesNotMatch(message(off),/Pilot Identity/);
});
test('strict response contract rejects truncated, silent, extra and mixed actions',()=>{
  for (const bad of [reply('talk',' '),reply('plan','Erledigt'),reply('remember','',{target:'x'}),
    reply('other',''),reply('talk','x'.repeat(501)),{}, {candidates:[{finishReason:'MAX_TOKENS'}]}]) {
    assert.throws(()=>parseTurn(bad,request));
  }
  const mixed = reply();
  mixed.candidates[0].content.parts[0].functionCall = {};
  assert.throws(()=>parseTurn(mixed,request));
  assert.deepEqual(parseTurn(reply('plan',''),request),{intent:'plan',reply:''});
});
test('recent 12 vs 3 pairs and earlier user statements, no unrelated fields',()=>{
  const history = Array.from({length:13},(_,i)=>({question:'question-'+i+'!',answer:'response-'+i+'!',private:'secret'}));
  const long = message(requestFor(lite,'maren','Hallo',{history}));
  const short = message(requestFor(flash,'michael','Hallo',{history}));
  assert.match(long,/response-1!/);
  assert.doesNotMatch(short,/response-9!|Maren/);
  assert.match(short,/response-10!/);
  assert.match(short,/question-1!/);
  assert.doesNotMatch(long+short,/question-0!|secret/);
});
test('only synthetic support fixture gets second call, counters include both',async()=>{
  let n=0;
  const results=await runProbe(lite,'actions','maren',async req=>{
    n++;
    if (!req.generationConfig.responseSchema.properties.intent.enum.includes('help')) return reply();
    return reply('help','');
  });
  assert.equal(n,cases.length+1);
  assert.equal(results.find(r=>r.id==='support').tokens,22);
});
test('sessions are separate and only dialogue carries answers forward',async()=>{
  for (const profile of ['maren','michael']) {
    let n=0;
    const rows=await runProbe(flash,'dialog',profile,async req=>{
      assert.equal(message(req).includes('synthetic-answer'),n++>0);
      return reply('talk','synthetic-answer');
    });
    assert.equal(rows.length,12);
  }
});
test('smoke budget is four requests per model, no fallback on failure',async()=>{
  for (const model of models) {
    let calls=0;
    const rows=await runProbe(model,'smoke','maren',async ()=>{calls++;return reply()});
    assert.equal(calls,4);
    assert.deepEqual(rows.map(r=>r.id),['wish','plan','negated','ambiguous']);
    await assert.rejects(runProbe(model,'smoke','maren',async ()=>{calls++;throw Error('offline')}));
    assert.equal(calls,5);
  }
});
test('a positive probe only fills an empty decision, uncertainty never verifies a plan',()=>{
  for (const intent of ['remember','forget','temporary','help']) {
    assert.deepEqual(comparePlan(intent,true),{fallback:intent,cautious:intent});
  }
  assert.deepEqual(comparePlan('talk',true),{fallback:'plan',cautious:'clarify'});
  for (const check of [false,null]) {
    assert.deepEqual(comparePlan('plan',check),{fallback:'plan',cautious:'clarify'});
    assert.deepEqual(comparePlan('talk',check),{fallback:'talk',cautious:'talk'});
  }
  assert.deepEqual(comparePlan('plan',true),{fallback:'plan',cautious:'plan'});
});
test('four concurrent pairs with separate model, timeout, context and metering',async()=>{
  let release;
  let pairs=0;
  const rows=await runProbe(flash,'paired','maren',async (req,target,timeout)=>{
    if (target===lite) {
      assert.equal(timeout,2000);
      assert.equal(req.generationConfig.temperature,0);
      assert.doesNotMatch(message(req),/Maren|history/);
      return new Promise(resolve=>{release=resolve});
    }
    assert.equal(timeout,20000);
    assert.equal(target,flash);
    const yes=message(req).includes('openOffer');
    const check=reply();
    check.candidates[0].content.parts[0].text=JSON.stringify({plan:yes});
    release(check);
    pairs++;
    return yes ? reply('plan','') : reply();
  });
  assert.equal(pairs,4);
  assert.ok(rows.every(r=>r.calls===2 && r.tokens===22 && r.cautious===r.expected));
});
test('broken or timed out check cannot be mistaken for yes or no',async()=>{
  for (const failure of [()=>reply(),()=>{throw new DOMException('timeout','TimeoutError')}]) {
    const rows=await runProbe(lite,'paired','maren',async (_,m,timeout)=>timeout===2000?failure():reply('plan',''));
    assert.ok(rows.every(r=>r.check.plan===null && r.cautious==='clarify'));
  }
});
test('recall compares identical transcript, varying only question position',async()=>{
  const texts=[];
  await runProbe(lite,'recall','maren',async req=>{texts.push(message(req));return reply()});
  const data=texts.map(t=>JSON.parse(t.split('\n')[2].slice(t.split('\n')[2].indexOf('{'))));
  assert.deepEqual(data[0],data[1]);
  assert.equal(data[0].history.length,11);
  assert.equal(Object.keys(data[0])[0],'question');
  assert.equal(Object.keys(data[1]).at(-1),'question');
});
test('conflict retest passes the explicit absence of a proposal to both paths',async()=>{
  let calls=0;
  const rows=await runProbe(lite,'conflict','maren',async (req,m,timeout)=>{
    assert.match(message(req),/"openOffer":null/);
    calls++;
    const body=reply();
    if (timeout===2000) body.candidates[0].content.parts[0].text='{"plan":false}';
    return body;
  });
  assert.equal(calls,4);
  assert.deepEqual(rows.map(r=>r.id),['ambiguous','quote']);
});
test('invalid input never starts a parallel request',async()=>{
  let calls=0;
  const send=async ()=>{calls++;return reply()};
  await assert.rejects(runProbe('unknown','paired','maren',send));
  await assert.rejects(runProbe(lite,'paired','unknown',send));
  assert.equal(calls,0);
});


test('same profile name across pilots, different companions and stale session handles',()=>{
  const db=createMemoryFixture();
  const first=db.start('pilot','maren');
  first.confirm('fact','A','profile');
  const second=db.start('pilot','other');
  assert.equal(second.read('fact'),undefined);
  assert.equal(first.read('fact'),undefined);
  assert.equal(first.confirm('fact','stale','profile'),false);
  assert.equal(first.forget('fact'),false);
  first.close();
  assert.ok(second.confirm('fact','B','profile'));
  assert.equal(db.start('another','maren').read('fact'),undefined);
  assert.equal(db.start('pilot','maren').read('fact'),'A');
  assert.equal(db.start('pilot','other').read('fact'),'B');
});
test('temporary override expires, explicit deletion clears both scopes and stale handles',()=>{
  const db=createMemoryFixture();
  let active=db.start('pilot','maren');
  assert.throws(()=>active.confirm('fact','A','unknown'));
  active.confirm('fact','A','profile');
  active.confirm('fact','B','flight');
  assert.equal(active.read('fact'),'B');
  active.close();
  assert.equal(active.read('fact'),undefined);
  active=db.start('pilot','maren');
  assert.equal(active.read('fact'),'A');
  active.confirm('fact','C','flight');
  assert.equal(active.forget('fact'),true);
  assert.equal(active.read('fact'),undefined);
  assert.equal(db.start('pilot','maren').read('fact'),undefined);
});
test('eight independent memory cases, no exposure of deleted facts or previous model replies',async()=>{
  const prompts=[];
  const results=await runProbe(lite,'memory','maren',async req=>{
    prompts.push(message(req));
    return reply('talk','synthetic-only');
  });
  assert.equal(prompts.length,8);
  assert.ok(prompts.every(t=>!t.includes('synthetic-only')));
  const byId=id=>prompts[results.findIndex(r=>r.id===id)];
  assert.match(byId('read'),/früh morgens/);
  assert.doesNotMatch(byId('read'),/Apfelschorle/);
  assert.doesNotMatch(byId('missing'),/früh morgens|Apfelschorle/);
  assert.doesNotMatch(byId('role'),/früh morgens|Apfelschorle/);
});
test('a removed fact can survive in raw dialogue, guarded context also drops late replies',()=>{
  const db=createMemoryFixture();
  const active=db.start('pilot','maren');
  const secret='synthetic-detail';
  active.confirm('walk',secret,'profile');
  assert.equal(active.beginTurn('Wann?',true)(secret),true);
  const stale=active.beginTurn('Nochmal?',true);
  const old=active.context('walk');
  active.forget('walk');
  assert.match(message(requestFor(lite,'maren','Wann?',{history:old.history})),/synthetic-detail/);
  assert.equal(stale(secret),false);
  assert.doesNotMatch(message(requestFor(lite,'maren','Wann?',{memoryTrial:true,...active.context('walk')})),/synthetic-detail/);
});
test('private turns default to no retention and stale replies cannot repopulate history',()=>{
  const db=createMemoryFixture();
  const active=db.start('pilot','maren');
  assert.equal(active.beginTurn('private')('private'),false);
  assert.equal(active.beginTurn('private',false)('private'),false);
  assert.deepEqual(active.context('x').history,[]);
  const once=active.beginTurn('first',true);
  assert.equal(once('ok'),true);
  assert.equal(once('duplicate'),false);
  const late=active.beginTurn('later',true);
  const other=db.start('pilot','michael');
  assert.equal(late('late'),false);
  assert.deepEqual(other.context('x').history,[]);
});
test('persona pairs isolate instructions from history, facts, model and action contract',async()=>{
  const requests=[];
  const rows=await runProbe(lite,'persona','maren',async req=>{requests.push(req);return reply()});
  assert.equal(requests.length,8);
  for (let i=0;i<requests.length;i+=2) {
    const [a,b]=requests.slice(i,i+2);
    assert.deepEqual(a.generationConfig,b.generationConfig);
    assert.equal(message(a).slice(message(a).indexOf('Du bist als Passagier')),
      message(b).slice(message(b).indexOf('Du bist als Passagier')));
    assert.doesNotMatch(message(a),/ROLLENFIX/);
    assert.match(message(b),/PERSONA-GRENZE/);
    assert.equal(message(b).includes('Knüpf an'),i>=4);
    assert.equal(rows[i].id.split('-')[0],rows[i+1].id.split('-')[0]);
    assert.doesNotMatch(message(b),/AUFTRAG|DRINGLICHKEIT|TaskDomain/);
  }
  await assert.rejects(runProbe(lite,'persona','michael',async()=>assert.fail('wrong profile')));
});
