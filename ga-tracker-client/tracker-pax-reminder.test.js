'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const reminderCore = require('../mission-pax-reminder-core.js');
const paxIntentCore = require('../mission-pax-intent-core.js');
const { createPaxAirspaceAhead, project } = require('./tracker-pax-airspace-ahead.js');
const { createPaxRemindersStore } = require('./tracker-pax-reminders-store.js');

test('reminder core parses the fixed short form and rejects what cannot be triggered', () => {
  assert.deepEqual(reminderCore.parseReminder('wann=zeit:5; was=Tank wechseln').reminder, { trigger: { type: 'time', minutes: 5 }, task: 'Tank wechseln', lookup: '' });
  assert.deepEqual(reminderCore.parseReminder('wann=landung; was=Frequenz; nachschauen=funk').reminder.trigger, { type: 'destination', nm: 5 });
  assert.equal(reminderCore.parseReminder('wann=ziel:10; was=x; nachschauen=funk').reminder.lookup, 'radio');
  assert.deepEqual(reminderCore.parseReminder('wann=luftraum:ctr,tmz; immer=ja').reminder.trigger, { type: 'airspace', kinds: ['ctr', 'tmz'], repeat: true });
  assert.deepEqual(reminderCore.parseReminder('wann=luftraum').reminder.trigger, { type: 'airspace', kinds: ['alle'], repeat: false });
  assert.deepEqual(reminderCore.parseReminder('wann=wegpunkt:naechster; was=Funk', { waypoints: ['A', 'B', 'C'], nextIndex: 2 }).reminder.trigger, { type: 'waypoint', index: 2, name: 'C' });
  assert.equal(reminderCore.parseReminder('wann=wegpunkt:5; was=x', { waypoints: ['A', 'B'] }).reason, 'waypoint_invalid');
  assert.equal(reminderCore.parseReminder('wann=wegpunkt:1; was=x').reason, 'no_route');
  assert.equal(reminderCore.parseReminder('wann=wegpunkt:1; was=x', { syntaxOnly: true }).ok, true);
  assert.equal(reminderCore.parseReminder('wann=zeit:0; was=x').reason, 'time_invalid');
  assert.equal(reminderCore.parseReminder('wann=zeit:5').reason, 'task_missing');
  assert.equal(reminderCore.parseReminder('wann=morgen; was=x').reason, 'trigger_invalid');
  assert.equal(reminderCore.parseReminder('wann=zeit:15:30; was=x').reason, 'trigger_invalid', 'a clock time is never read as minutes');
  assert.equal(reminderCore.parseReminder('wann=luftraum:e').reason, 'airspace_kind_invalid');
  assert.deepEqual(reminderCore.parseCancel('nr=2', 3), { ok: true, index: 1 });
  assert.deepEqual(reminderCore.parseCancel('nr=alle', 3), { ok: true, all: true });
  assert.equal(reminderCore.parseCancel('nr=4', 3).ok, false);
});

test('airspace kinds: E, G and FIS are never reported; CTR, C, D, TMZ, RMZ, restricted and danger are', () => {
  assert.equal(reminderCore.airspaceKind({ type: 4, icaoClass: 3 }), 'ctr');
  assert.equal(reminderCore.airspaceKind({ type: 7, icaoClass: 2 }), 'c');
  assert.equal(reminderCore.airspaceKind({ type: 0, icaoClass: 3 }), 'd');
  assert.equal(reminderCore.airspaceKind({ type: 0, icaoClass: 4 }), '');
  assert.equal(reminderCore.airspaceKind({ type: 0, icaoClass: 6 }), '');
  assert.equal(reminderCore.airspaceKind({ type: 33 }), '');
  assert.equal(reminderCore.airspaceKind({ type: 28 }), 'rmz');
  assert.equal(reminderCore.airspaceKind({ type: 1 }), 'sperr');
  assert.ok(reminderCore.airspaceMatches({ type: 2 }, ['alle']));
  assert.ok(!reminderCore.airspaceMatches({ type: 2 }, ['ctr']));
});

test('the action line with details is cut from the spoken text and its details kept', () => {
  const split = paxIntentCore.splitPaxActions('Klar, sag ich dir.\n[AKTION: set_reminder; wann=zeit:5; was=Tank wechseln]', ['set_reminder']);
  assert.equal(split.text, 'Klar, sag ich dir.');
  assert.deepEqual(split.actions, ['set_reminder']);
  assert.equal(split.params.set_reminder, 'wann=zeit:5; was=Tank wechseln');
  const plain = paxIntentCore.splitPaxActions('Ok. [AKTION: remember]', ['remember']);
  assert.deepEqual(plain, { text: 'Ok.', actions: ['remember'] });
  assert.equal(paxIntentCore.splitPaxActions('Ok. [AKTION: set_reminder; wann=zeit:5; was=x]', ['remember']).text, 'Ok.', 'not offered: cut, not kept');
});

test('reminder due cue: in role, with the radio list only when asked, never a frequency guessed', () => {
  const cue = paxIntentCore.renderReminderDue({ question: 'Sag mir vor der Landung die Frequenz', answer: 'Mach ich.', task: 'Frequenz', event: 'Bis zum Ziel sind es noch etwa 5 NM.',
    lookup: 'radio', lookupData: 'EDTF Turm 118.255' }, { hasPassenger: true, baseContext: 'Pax' }, {}, 'approach');
  assert.equal(cue.action, 'pax_reminder_due');
  assert.match(cue.prompt, /Jetzt ist es so weit: Bis zum Ziel sind es noch etwa 5 NM\./);
  assert.match(cue.prompt, /FUNK-LISTE \(du hast eben draufgeschaut\):\nEDTF Turm 118\.255/);
  assert.match(cue.prompt, /rate keine Frequenz/);
  const plain = paxIntentCore.renderReminderDue({ question: 'x', answer: 'y', task: 'Tank', event: 'Die 5 Minuten sind um.' }, { hasPassenger: true, baseContext: 'Pax' }, {}, 'enroute');
  assert.doesNotMatch(plain.prompt, /FUNK-LISTE/);
  assert.equal(plain.fallbackText, 'Du wolltest, dass ich dich erinnere: Tank.');
  assert.equal(paxIntentCore.renderReminderDue({}, { hasPassenger: false }), null);
});

function square(lat, lon, halfDeg) {
  return [[[lon - halfDeg, lat - halfDeg], [lon + halfDeg, lat - halfDeg], [lon + halfDeg, lat + halfDeg], [lon - halfDeg, lat + halfDeg], [lon - halfDeg, lat - halfDeg]]];
}

test('airspace ahead: found along the track within 2 minutes, not when flying below it, not when already inside', async () => {
  const ahead = project({ lat: 48, lon: 8 }, 90, 2.5); // 2,5 NM oestlich
  const items = [
    { _id: 'ctr', name: 'CTR TEST', type: 4, icaoClass: 3, geometry: { type: 'Polygon', coordinates: square(ahead.lat, ahead.lon + 0.02, 0.02) },
      lowerLimit: { value: 0, unit: 1, referenceDatum: 0 }, upperLimit: { value: 3500, unit: 1, referenceDatum: 1 }, frequencies: [{ value: '118.800', unit: 2, name: 'TOWER' }] },
    { _id: 'tma', name: 'TMA C', type: 7, icaoClass: 2, geometry: { type: 'Polygon', coordinates: square(ahead.lat, ahead.lon + 0.02, 0.02) },
      lowerLimit: { value: 5000, unit: 1, referenceDatum: 1 }, upperLimit: { value: 100, unit: 6, referenceDatum: 2 } },
    { _id: 'e', name: 'E', type: 0, icaoClass: 4, geometry: { type: 'Polygon', coordinates: square(48, 8, 1) },
      lowerLimit: { value: 2500, unit: 1, referenceDatum: 1 }, upperLimit: { value: 100, unit: 6, referenceDatum: 2 } }
  ];
  const logs = [];
  const watch = createPaxAirspaceAhead({ loadAirspaces: async () => items, log: line => logs.push(line) });
  assert.equal(watch.check({ lat: 48, lon: 8, altFt: 3000 }).status, 'unavailable');
  watch.ensure({ lat: 48, lon: 8 });
  await new Promise(resolve => setImmediate(resolve));
  assert.match(logs[0], /PAX_AIRSPACE load ok=1 relevant=2/);
  const own = { lat: 48, lon: 8, altFt: 3000, aglFt: 2000, hdg: 90, gsKts: 120, vsFpm: 0 };
  const result = watch.check(own, ['alle']);
  assert.deepEqual(result.ahead.map(entry => entry.id), ['ctr'], 'TMA starts above, class E never');
  assert.ok(result.ahead[0].seconds >= 60 && result.ahead[0].seconds <= 120, String(result.ahead[0].seconds));
  assert.equal(result.ahead[0].lower, 'GND');
  assert.equal(result.ahead[0].frequencies[0].value, '118.800 MHz');
  assert.deepEqual(watch.check({ ...own, hdg: 270 }, ['alle']).ahead, [], 'flying away');
  assert.deepEqual(watch.check({ ...own, altFt: 4500 }, ['alle']).ahead, [], 'above the CTR, below the TMA');
  assert.deepEqual(watch.check({ ...own, altFt: 4500, vsFpm: 1000 }, ['c']).ahead.map(entry => entry.id), ['tma'], 'climbing into C');
  assert.deepEqual(watch.check(own, ['tmz']).ahead, [], 'only the asked kinds');
  const insideNow = watch.check({ ...own, lat: ahead.lat, lon: ahead.lon + 0.02 }, ['alle']);
  assert.deepEqual(insideNow.ahead, []);
  assert.deepEqual(insideNow.inside, ['ctr']);
});

test('reminders store: per run, max five, survives a restart from the file, cleared at the end', () => {
  const dir = require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'pax-rem-'));
  const store = createPaxRemindersStore({ directory: dir });
  for (let i = 0; i < 6; i++) store.add('run-1', { id: `r${i}`, trigger: { type: 'time', minutes: 5 }, task: 'x', remainingMs: 300000 });
  assert.equal(store.list('run-1').length, reminderCore.MAX_ACTIVE);
  store.update('run-1', 'r0', { remainingMs: 1000 }, Date.now(), true);
  const again = createPaxRemindersStore({ directory: dir });
  assert.equal(again.list('run-1')[0].remainingMs, 1000);
  assert.deepEqual(again.list('run-2'), []);
  again.clear();
  assert.deepEqual(createPaxRemindersStore({ directory: dir }).list('run-1'), []);
});
