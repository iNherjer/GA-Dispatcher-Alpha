'use strict';
// Kleine Tests je Baustein des Werkzeugkastens (Umbauplan §23.4). Verhalten über den Werkzeugkasten prüfen
// tracker-companion-toolbox.test.js und tracker-companion-trips.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const base = require('./tracker-companion-tool-base');
const {createInstruments} = require('./tracker-companion-instruments');
const {createRadioTools} = require('./tracker-companion-radio-tools');
const {createPosition} = require('./tracker-companion-position');
const {createPlaceTools} = require('./tracker-companion-place-tools');
const {createTraffic} = require('./tracker-companion-traffic');
const {createReminders} = require('./tracker-companion-reminders');
const {createNavigation} = require('./tracker-companion-navigation');
const {createUndo, UNDOABLE} = require('./tracker-companion-undo');
const {createRemarks} = require('./tracker-companion-remarks');
const {createStomach} = require('./tracker-companion-stomach');
const {createFear} = require('./tracker-companion-fear');
const {createCompanionToolbox} = require('./tracker-companion-toolbox');

const names = tools => tools.map(tool => tool.name);

test('every tool name belongs to exactly one part, and the toolbox lists them all in its fixed order', () => {
    const sample = base.createFlightSample();
    const surroundings = base.createSurroundingsLease();
    const undo = createUndo();
    const radio = createRadioTools({sample});
    const places = createPlaceTools({sample, surroundings});
    const parts = [createInstruments({sample}), radio, createPosition({sample}), places, createTraffic({sample}),
        createReminders({sample, surroundings, radio, locate: places.locate}), createNavigation({sample, undo}), undo, createRemarks({sample, surroundings, places}), createStomach({sample}), createFear({sample})];
    const all = parts.flatMap(part => names(part.tools));
    assert.equal(new Set(all).size, all.length);
    assert.deepEqual([...all].sort(), ['direct_to', 'einkehr_suchen', 'erinnern', 'erinnern_hoehe', 'erinnern_ort', 'erinnern_tank', 'erinnern_wetter', 'erinnerung_beenden', 'funkliste_ansehen',
        'merken', 'nachschlagen', 'naechste_plaetze', 'ohne_ziel_weiter', 'position_bestimmen', 'rausschauen', 'rueckgaengig', 'standby_frequenz', 'tank_ansehen',
        'verkehr_ansehen', 'verkehr_beobachten', 'wert_nicht_ueberwachbar', 'wetter_ansehen', 'ziel_entfernen', 'ziel_setzen', 'ziel_vorschlagen']);
    for (const tool of parts.flatMap(part => part.tools)) assert.ok(['read', 'direct', 'act'].includes(tool.kind), tool.name);
});

test('flight sample keeps the last telemetry; surroundings lease opens on use and closes when idle', () => {
    const sample = base.createFlightSample();
    assert.equal(sample.position(), null);
    assert.deepEqual(sample.own(), {});
    assert.equal(sample.set({lat: 48, lon: 8, hdg: '90'}), null);
    assert.deepEqual(sample.position(), {lat: 48, lon: 8, hdg: 90});
    assert.equal(sample.contacts(), null);
    let t = 0, made = 0, aborted = 0;
    const lease = base.createSurroundingsLease({now: () => t, createSurroundings: ({signal}) => { made++; signal.addEventListener('abort', () => aborted++); return {}; }});
    assert.equal(lease.available(), true);
    lease.get(); lease.get();
    assert.equal(made, 1);
    t += base.SURROUNDINGS_IDLE_MS + 1;
    lease.idle();
    assert.equal(aborted, 1);
    assert.equal(base.createSurroundingsLease().get(), null);
});

test('instruments: tank and weather only from telemetry', () => {
    const sample = base.createFlightSample();
    const parts = createInstruments({sample});
    assert.deepEqual(parts.run('tank_ansehen'), {response: {fehler: 'keine Tankanzeige verfügbar'}});
    sample.set({fuelWeightLbs: 120, onGround: true, windKts: 1});
    assert.match(parts.run('tank_ansehen').response.daten, /20 Gallonen/);
    assert.match(parts.run('wetter_ansehen').response.daten, /fast still/);
});

test('radio: standby is only offered with a tuner', () => {
    const sample = base.createFlightSample();
    assert.equal(createRadioTools({sample}).offers('standby_frequenz'), false);
    assert.equal(createRadioTools({sample, tuneRadio: async () => ({ok: true})}).offers('standby_frequenz'), true);
    assert.equal(createRadioTools({sample, radioList: () => { throw new Error('x'); }}).transcriptionNames().length, 0);
});

test('traffic: watching is refused on the ground and shows in the prompt in the air', () => {
    const sample = base.createFlightSample();
    const traffic = createTraffic({sample, now: () => 0});
    sample.set({onGround: true});
    assert.equal(traffic.run('verkehr_beobachten').response.status, 'nicht möglich, ihr steht am Boden');
    sample.set({onGround: false});
    traffic.run('verkehr_beobachten');
    assert.deepEqual(traffic.promptLines(), ['Du achtest gerade besonders auf Verkehr.']);
});

test('reminders: a due timer comes back from observe and becomes an event only via eventFor', async () => {
    let t = 0;
    const sample = base.createFlightSample();
    const reminders = createReminders({sample, surroundings: base.createSurroundingsLease(), radio: {canTune: () => false}, now: () => t});
    await reminders.run('erinnern', {minuten: 1, worum: 'Check'});
    assert.equal(reminders.observe({}), null);
    t += 60000;
    const due = reminders.observe({});
    assert.deepEqual(reminders.eventFor(due), {kind: 'reminder', id: 1, facts: {worum: 'Check'}});
    reminders.done({kind: 'reminder', id: 1});
    assert.deepEqual(reminders.promptLines(), []);
});

test('navigation: destination question once, done only claims its own events', () => {
    let t = 0;
    const navigation = createNavigation({sample: base.createFlightSample(), undo: createUndo(), now: () => t,
        flightGoal: {get: () => null, set: async () => ({ok: true}), routeActive: () => false}});
    assert.equal(navigation.destinationEvent({available: true}), null);
    t += 45000;
    assert.deepEqual(navigation.destinationEvent({available: true}), {kind: 'destination', facts: {}});
    assert.equal(navigation.destinationEvent({available: true}), null);
    assert.equal(navigation.done({kind: 'reminder'}), false);
    assert.equal(navigation.done({kind: 'destination'}), true);
});

test('undo: wraps only undoable tools, needs save/restore, and a new profile drops it', async () => {
    assert.ok(UNDOABLE.has('direct_to') && !UNDOABLE.has('standby_frequenz'));
    const plain = async () => ({ok: true});
    assert.equal(createUndo().undoable('x', plain), plain);
    let stamp = 0;
    const undo = createUndo({flightGoal: {save: () => ({stamp: String(stamp)}), restore: async () => ({ok: true})}});
    const outcome = undo.wrapOutcome('standby_frequenz', {proposal: {apply: plain}});
    assert.equal(outcome.proposal.apply, plain);
    await undo.wrapOutcome('direct_to', {proposal: {label: 'D', apply: async () => { stamp++; return {}; }}}).proposal.apply();
    assert.equal(undo.offers(), true);
    undo.setProfile({id: 'a'});
    assert.equal(undo.offers(), false);
});

test('toolbox: an unknown tool and trips without a trip list answer honestly', async () => {
    const box = createCompanionToolbox({now: () => 0});
    assert.deepEqual(await box.run({name: 'gibtsnicht'}), {response: {fehler: 'unbekanntes Werkzeug'}});
    assert.deepEqual(await box.run({name: 'ausflug_planen', args: {}}), {response: {fehler: 'Ausflugsliste gerade nicht erreichbar'}});
});
