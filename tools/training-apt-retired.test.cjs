'use strict';
// Flugplatz-Training ist entfallen (docs/Training Fluglehrer Plan.md §7b): Keine Quelle für neue Missionen darf es noch liefern.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const app = read('app.js');
function load(names, globals = {}) {
  const context = vm.createContext({console, Math: Object.create(Math), ...globals});
  for (const name of names) {
    const at = app.indexOf(`function ${name}(`); assert.ok(at >= 0, name);
    vm.runInContext(app.slice(at, app.indexOf('\n}', at) + 2), context);
  }
  return context;
}

test('the picker offers no APT training and a stored choice becomes all categories', () => {
  const c = load(['parseMissionPickerValue']);
  assert.ok(!/value: 'apt:trn/.test(app)); assert.ok(/value: 'poi:trn'/.test(app));
  assert.ok(!/apt:trn/.test(read('index.html')));
  assert.equal(c.parseMissionPickerValue('apt:trn').category, 'all');
  assert.equal(c.parseMissionPickerValue('apt:trn+auto').baseType, 'apt');
  assert.equal(c.parseMissionPickerValue('poi:trn').category, 'trn');
});

test('templates, random category and the local mission database contain none', () => {
  const c = load(['_offlineAptCategoryFallbacks', '_offlineAptProfileFallbacks', 'buildOfflineAptMissionPool']);
  const training = item => item.cat === 'trn' || /Instruktor|Fluglehrer/.test(item.payloadText || '');
  for (const category of ['all', 'trn', 'private', 'club', 'charter', 'cargo']) for (let i = 0; i < 40; i++) {
    c.Math.random = () => i / 40;
    const pool = c.buildOfflineAptMissionPool(category, 'auto');
    assert.ok(pool.length); assert.ok(!pool.some(training), category);
  }
  const db = vm.createContext({window: {}}); vm.runInContext(read('datenbank.js') + '\n;globalThis.__missions = missions;', db);
  assert.ok(db.__missions.length > 20); assert.ok(!db.__missions.some(item => item.cat === 'trn'));
});

test('aircraft profiles steer training to the practice area only', () => {
  const profile = read('aircraft-mission-profile-core.js');
  assert.ok(!/apt:trn/.test(profile));
  // Der Dispatch lässt auch eine Auswahl aus alten Vorschlägen nicht mehr durch.
  assert.ok(app.includes("if (selectedAptCategory === 'trn') selectedAptCategory = 'all';"));
  assert.ok(!/isAptTrainingMission/.test(app));
});
