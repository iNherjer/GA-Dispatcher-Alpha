'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createServer, MAX_CALLS } = require('./server.cjs');
const { encodeWav } = require('../intercom-stt-compare.cjs');

test('Prüfstand: Ablage, Erkennung, Streichen, Abrufgrenze und fremde Aufrufe', async t => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pruefstand-')); let calls = 0, clock = Date.now();
  const server = createServer({ base, key: () => 'test', now: () => new Date(clock += 1000), fetchRemote: async () => { calls++; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Ja.' }] } }] }), { status: 200 }); } });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => { server.close(); fs.rmSync(base, { recursive: true }); });
  const root = `http://localhost:${server.address().port}`;
  const post = async (action, body, origin = root) => { const r = await fetch(`${root}/${action}`, { method: 'POST', headers: { Origin: origin }, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
  const wav = Buffer.from(encodeWav(Float32Array.from({ length: 48000 }, (_, i) => Math.sin(i / 20) * 0.3), 48000)).toString('base64');
  const record = () => post('save', { raw: wav, sent: wav, sentence: 0, condition: 'leise' });

  const first = await record(), day = path.join(base, fs.readdirSync(base).find(n => /^\d/.test(n)));
  const heard = await post('transcribe', { base: first.base, wav, heldMs: 700 });
  assert.equal(heard.heard, 'Ja.'); assert.equal(heard.errors, 0); assert.equal(heard.calls, 1);
  assert.equal((await post('transcribe', { base: first.base, wav })).ok, false, 'jede Aufnahme nur einmal erkennen');
  assert.equal(fs.readFileSync(path.join(day, first.base + '-erkannt.txt'), 'utf8'), 'Ja.\n');
  assert.equal(fs.readFileSync(path.join(day, 'vorlage.tsv'), 'utf8'), first.base + '-roh.wav\tJa.\tleise\t\n');

  const second = await record();
  await post('drop', { base: first.base });
  assert.equal(fs.readFileSync(path.join(day, 'vorlage.tsv'), 'utf8'), second.base + '-roh.wav\tJa.\tleise\t\n');

  assert.equal((await post('save', {}, 'http://example.com')).status, 403);
  assert.equal((await post('toString', {})).status, 403);
  assert.match(await (await fetch(root + '/ui/pax-talk-worklet.js')).text(), /registerProcessor/);
  assert.equal((await fetch(root + '/ui/..%2f..%2fpackage.json')).status, 404);

  fs.writeFileSync(path.join(base, 'abrufe.json'), JSON.stringify({ calls: MAX_CALLS }));
  assert.equal((await post('transcribe', { base: second.base, wav })).error, 'limit');
  assert.equal(calls, 1);
});
