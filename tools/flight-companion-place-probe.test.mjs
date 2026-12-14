import test from 'node:test';
import assert from 'node:assert/strict';
import {comparePlaces} from './flight-companion-place-probe.mjs';

test('paired synthetic cases use the same persona and only one call per variant',async()=>{
  const requests=[];
  const rows=await comparePlaces(async(model,request)=>{
    requests.push(request.contents[0].parts[0].text);
    assert.equal(request.generationConfig.response_mime_type,'application/json');
    return {status:200,data:{candidates:[{content:{parts:[{text:'{"text":"Kennst du den Platz?"}'}]}}]}};
  },2);
  assert.equal(rows.length,24);
  assert.equal(requests.length,rows.length);
  for (const [i,row] of rows.entries()) {
    const prompt=requests[i];
    assert.match(prompt,/Maren/);
    assert.doesNotMatch(prompt,/synthetic-only|SECRET|8\.005/);
    assert.equal(prompt.split('Freiflug.')[0],requests[i^1].split('Freiflug.')[0]);
    assert.equal(prompt.includes('2026-10-25'),row.scenario!=='unknown' && row.variant==='current');
    assert.equal(row.result,row.questions?'played':'invalid');
  }
});
test('transport errors never lead to retries or playback',async()=>{
  let calls=0;
  const rows=await comparePlaces(async()=>{calls++;throw Error('offline');});
  assert.equal(calls,12);
  assert.ok(rows.every(r=>r.result==='failed' && !r.raw));
  await assert.rejects(comparePlaces(null,3));
});
