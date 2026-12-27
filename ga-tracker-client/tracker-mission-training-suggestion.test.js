'use strict';
// Übungsvorschlag aus den letzten Noten, freie Wahl der Übung und Erinnerung an die Vergaservorwärmung (T7).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const history = require('./tracker-mission-training-history.js');
const speech = require('./tracker-mission-training-speech.js');
const phrases = require('./tracker-mission-training-phrases.js');
const {fly, at, LEVEL} = require('./tracker-mission-training-flight-fixture.js');

const LIST = [{id: 'turn', type: 'turn_180', targetBankDeg: 30, stableSec: 1}, {id: 'steep', type: 'constant_bank_360', targetBankDeg: 45, stableSec: 1},
  {id: 'climb', type: 'altitude_step_hold', altitudeStepFt: 500, direction: 'climb'}, {id: 'stall', type: 'stall_recovery'}];
const entry = (grade, reason = '', missionId = 'old', startedAt = 1) => ({missionId, exerciseId: 'x', startedAt, grade, reason});
function folder(t, skills = null) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'training-history-'));
  if (skills) fs.writeFileSync(path.join(dir, history.FILE_NAME), JSON.stringify({schema: 'ga.trainingHistory.v1', skills}));
  t.after(async () => { await history.flush(); history.configure({}); fs.rmSync(dir, {recursive: true, force: true, maxRetries: 5}); });
  return dir;
}
const active = f => f.training().checkpoint.procedureState.activeState;
const planned = f => active(f).exercises[active(f).activeIndex].id;

test('the weakest skill comes first, unknown ones before good ones, and without history the plan stays', () => {
  assert.deepEqual(history.suggest(LIST, {}), {ids: ['turn', 'steep', 'climb', 'stall'], last: {}});
  const plan = history.suggest(LIST, {turn_180: [entry('good')], altitude_step_hold: [entry('poor', 'heading')], stall_recovery: [entry('average', 'height')]});
  assert.deepEqual(plan.ids, ['climb', 'stall', 'steep', 'turn']);
  assert.deepEqual(plan.last.climb, {grade: 'poor', reason: 'heading'});
  assert.deepEqual(history.suggest(LIST, {constant_bank_360: [entry('poor', 'height')]}).ids, ['turn', 'steep', 'climb', 'stall'], 'a flat circle says nothing about the steep one');
});

test('the best attempt of the latest mission counts', () => {
  const plan = history.suggest(LIST, {turn_180: [entry('good', '', 'first', 1), entry('poor', 'height', 'second', 2), entry('average', 'bank', 'second', 3)]});
  assert.deepEqual(plan.last.turn, {grade: 'average', reason: 'bank'});
});

test('a damaged history file neither suggests nor breaks anything', t => {
  const dir = folder(t), logs = [];
  fs.writeFileSync(path.join(dir, history.FILE_NAME), '{broken');
  const store = history.createHistory({directory: dir, log: line => logs.push(line)});
  assert.deepEqual(store.plan(LIST).last, {}); assert.match(logs[0], /TRAINING_HISTORY_READ_FAILED/);
  assert.equal(history.createHistory().plan(LIST), null);
});

test('the lesson starts with the weak exercise, names the reason once and stores the new grade', async t => {
  const dir = folder(t, {constant_bank_360_steep: [entry('poor', 'height')]});
  history.configure({directory: dir});
  const f = await fly(t, {exercises: LIST, required: 2});
  await f.leg(0, 0.4); await f.h.run(3, {...LEVEL, ...at(0.4)});
  assert.equal(planned(f), 'steep');
  const line = 'Beim Vollkreis mit 45 Grad hat zuletzt die Höhe noch nicht gestimmt. Ich schlage vor, wir beginnen damit und fliegen danach die Kursumkehr. '
    + 'Möchtest du lieber den Höhenwechsel, sag es mir. Sonst stabilisiere dich und gib Bescheid, sobald du bereit bist.';
  assert.equal(f.said().filter(text => text === line).length, 1, f.said().join('\n'));
  await f.intent('training_repeat_instruction');
  assert.equal(f.said().filter(text => text === line).length, 1, 'repeating gives the normal instruction');
  await f.intent('training_choose_exercise', {exerciseId: 'turn'});
  assert.equal(planned(f), 'turn');
  await f.turn(0.4);
  await history.flush();
  const stored = JSON.parse(fs.readFileSync(path.join(dir, history.FILE_NAME), 'utf8')).skills;
  assert.equal(stored.turn_180.length, 1); assert.equal(stored.turn_180[0].exerciseId, 'turn'); assert.ok(stored.turn_180[0].grade);
  assert.equal(stored.constant_bank_360_steep.length, 1);
  assert.equal(planned(f), 'steep', 'the weak exercise is still next');
});

test('a wish before the suggestion makes the suggestion unnecessary', async t => {
  history.configure({directory: folder(t, {constant_bank_360_steep: [entry('poor', 'height')]})});
  const f = await fly(t, {exercises: LIST, required: 2});
  await f.leg(0, 0.1);
  await f.intent('training_choose_exercise', {exerciseId: 'climb'});
  await f.leg(0.1, 0.4); await f.h.run(3, {...LEVEL, ...at(0.4)});
  assert.equal(planned(f), 'climb');
  assert.equal(f.said().some(text => /Ich schlage vor/.test(text)), false);
});

test('pre-generated lines follow the chosen order', () => {
  const lines = phrases.forLesson({exercises: LIST, requiredCount: 1}, -1, ['stall', 'turn', 'steep', 'climb']);
  assert.ok(lines.includes('Gut, stabilisiere jetzt die Ausgangslage.')); assert.equal(lines.some(line => /Kursumkehr/.test(line)), false);
});

const RISK = {carbIcing: {heat: 'heat', cause: 'humid'}};
const carb = f => f.said().filter(text => /Vergaservorwärmung/.test(text));
test('the carburettor reminder comes once in a longer descent, not without the weather and not in an exercise', async t => {
  const f = await fly(t, {exercises: LIST, required: 2});
  await f.leg(0, 0.2);
  await f.h.run(25, {...LEVEL, ...at(0.2), vsFpm: -500});
  assert.equal(carb(f).length, 0, 'no icing weather');
  await f.h.run(25, {...LEVEL, ...at(0.2), ...RISK});
  assert.equal(carb(f).length, 0, 'level flight');
  await f.h.run(25, {...LEVEL, ...at(0.2), ...RISK, vsFpm: -500});
  assert.deepEqual(carb(f), ['Bei diesem Wetter kann der Vergaser vereisen. Denk an die Vergaservorwärmung, solange du mit wenig Leistung sinkst.']);
  await f.h.run(10, {...LEVEL, ...at(0.2), ...RISK}); await f.h.run(30, {...LEVEL, ...at(0.2), ...RISK, vsFpm: -500});
  assert.equal(carb(f).length, 1);
});

test('during an exercise the reminder stays silent; before the stall exercise it asks when the equipment is unknown', async t => {
  const f = await fly(t, {exercises: [LIST[0], LIST[3]], required: 2}), ask = {carbIcing: {heat: 'ask', cause: 'cloud'}};
  await f.leg(0, 0.4); await f.h.run(12, {...LEVEL, ...at(0.4), ...ask});
  assert.equal(carb(f).length, 0, 'a turn needs no low power');
  await f.turn(0.4, {...ask, vsFpm: -350});
  assert.equal(carb(f).length, 0);
  await f.h.run(40, {...LEVEL, ...at(0.4), hdg: 180, ...ask});
  assert.deepEqual(carb(f), ['Bei diesem Wetter kann ein Vergaser vereisen. Hat dein Flugzeug eine Vergaservorwärmung? Dann denk daran, bevor du die Leistung zurücknimmst.']);
});

test('all new sentences are translated', () => {
  const root = path.join(__dirname, '..'), box = {console}; box.window = box; vm.createContext(box);
  for (const file of ['i18n-core.js', 'i18n/de.js', 'i18n/en.js', 'i18n/en-phrases.js', 'ga-tracker-client/mission-control-ui-core.js']) vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), box);
  box.GAI18n.setLanguage('en');
  const ui = Object.values(box).find(value => value && typeof value.displayText === 'function'), lines = [];
  for (const list of [LIST, LIST.slice(0, 2), [{...LIST[1], targetBankDeg: 30}, ...LIST.slice(2)]]) for (const first of list)
    for (const reason of [null, 'unknown', ...Object.keys(speech.SUBJECTS)]) {
      const plan = history.suggest(list, reason ? {[history.skill(first)]: [entry('poor', reason)]} : {});
      const state = {coaching: {suggestion: plan}, checkpoint: {procedureState: {activeState: {exercises: list, activeIndex: list.findIndex(ex => ex.id === plan.ids[0])}}}};
      lines.push(speech.suggestion({trainingRecipe: {exercises: list}}, state));
    }
  for (const result of [{ok: true}, {ok: false, reason: 'flown'}, {ok: false, reason: 'unknown'}, {ok: false, reason: 'active'}, {ok: false, reason: 'lined'}]) lines.push(speech.chosen(result));
  const source = fs.readFileSync(path.join(__dirname, 'tracker-mission-training-speech.js'), 'utf8');
  for (const when of ['bevor du die Leistung zurücknimmst', 'solange du mit wenig Leistung sinkst', 'bevor du in den Sinkflug gehst']) {
    assert.ok(source.includes(when));
    lines.push(`Bei diesem Wetter kann der Vergaser vereisen. Denk an die Vergaservorwärmung, ${when}.`, `Bei diesem Wetter kann ein Vergaser vereisen. Hat dein Flugzeug eine Vergaservorwärmung? Dann denk daran, ${when}.`);
  }
  assert.ok(lines.every(Boolean));
  for (const line of new Set(lines)) {
    const english = ui.displayText(line);
    assert.notEqual(english, line); assert.doesNotMatch(english, /[äöüß]|something|undefined|\b(der|die|das|und|Vollkreis|Übung)\b/, `${line} -> ${english}`);
  }
});
