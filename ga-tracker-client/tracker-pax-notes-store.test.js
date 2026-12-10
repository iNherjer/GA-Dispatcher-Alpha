'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createPaxNotesStore, MAX_NOTES } = require('./tracker-pax-notes-store');

test('notes survive a tracker restart, belong to one run and are cleared', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pax-notes-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  let store = createPaxNotesStore({ directory });
  assert.deepEqual(store.add('run-1', { question: 'Merk dir Freiburg 118.255', answer: 'Freiburg, 118,255, notiert.', at: 1 }), { ok: true, count: 1 });
  store = createPaxNotesStore({ directory });
  assert.deepEqual(store.list('run-1').map(note => note.answer), ['Freiburg, 118,255, notiert.']);
  assert.deepEqual(store.list('run-2'), [], 'another run never sees old notes');
  store.add('run-2', { question: 'Merk dir Tor 3', answer: 'Tor 3, notiert.' });
  assert.deepEqual(store.list('run-1'), [], 'a new run starts empty');
  for (let i = 0; i < MAX_NOTES + 3; i++) store.add('run-2', { question: `Notiz ${i}`, answer: 'ok' });
  assert.equal(store.list('run-2').length, MAX_NOTES);
  assert.equal(store.add('', { question: 'x' }).ok, false);
  store.clear();
  assert.equal(fs.existsSync(path.join(directory, 'pax-notes.json')), false);
  assert.deepEqual(createPaxNotesStore({ directory }).list('run-2'), []);
  // Without a directory the notes live in memory only.
  const memory = createPaxNotesStore();
  memory.add('run-9', { question: 'a', answer: 'b' });
  assert.equal(memory.list('run-9').length, 1);
});
