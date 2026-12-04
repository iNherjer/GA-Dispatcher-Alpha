const assert = require('node:assert/strict');
const test = require('node:test');
const { createPaxTalkQueue } = require('../ui/pax-talk-queue.js');

function deferred() { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; }

test('a press while the previous question is still being recognised is queued, not dropped', async () => {
  const calls = [], results = [], gates = [];
  const queue = createPaxTalkQueue({
    submit: item => { calls.push(item); const gate = deferred(); gates.push(gate); return gate.promise; },
    onResult: result => results.push(result.transcript)
  });
  queue.push('first');
  assert.equal(queue.busy, true);
  queue.push('second');
  assert.equal(queue.waiting, true);
  assert.deepEqual(calls, ['first'], 'one at a time');
  gates[0].resolve({ ok: true, transcript: 'first' });
  await new Promise(r => setImmediate(r));
  assert.deepEqual(calls, ['first', 'second']);
  gates[1].resolve({ ok: true, transcript: 'second' });
  await new Promise(r => setImmediate(r));
  assert.deepEqual(results, ['first', 'second']);
  assert.equal(queue.busy, false);
});

test('only the newest waiting question is kept, a failing submit does not block the queue', async () => {
  const calls = [];
  let first = deferred();
  const queue = createPaxTalkQueue({ submit: item => { calls.push(item); if (item === 'a') return first.promise; throw new Error('x'); } });
  queue.push('a');
  assert.equal(queue.push('b').replaced, false);
  assert.equal(queue.push('c').replaced, true);
  first.resolve({ ok: true });
  await new Promise(r => setImmediate(r));
  assert.deepEqual(calls, ['a', 'c']);
  assert.equal(queue.busy, false);
  queue.push('d');
  await new Promise(r => setImmediate(r));
  assert.deepEqual(calls, ['a', 'c', 'd']);
});
