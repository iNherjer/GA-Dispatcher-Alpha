'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createPaxTasksStore } = require('./tracker-pax-tasks-store');

test('pax tasks survive a tracker restart, belong to one run, persist throttled and are cleared', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pax-tasks-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  let store = createPaxTasksStore({ directory });
  const engine = { tasks: [{ id: 1, trigger: 'time', what: 'Tank', steps: [{ tool: 'remind' }] }], nextId: 2 };
  assert.equal(store.save('run-1', { t: 30, engine }, 1000, true), true);
  store.save('run-1', { t: 35, engine }, 2000); // gedrosselt: nur im Speicher
  store = createPaxTasksStore({ directory });
  assert.deepEqual(store.load('run-1'), { t: 30, engine });
  assert.deepEqual(store.load('run-2').engine.tasks, [], 'another run starts empty');
  store.clear();
  assert.equal(fs.existsSync(path.join(directory, 'pax-tasks.json')), false);
});
