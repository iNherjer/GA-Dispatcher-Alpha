'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const store = require('../pax-companion-store');
const {createCompanionRecall, applyChanges} = require('./tracker-companion-recall');

function maren(flags = {}) {
    const data = new Map([['ga_saved_id', 'pilot']]);
    const library = store.open({getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value)});
    return {...library.state.profiles[0], ...flags};
}
const allOn = {fileMemory: true, personalPreferences: true, flightPreferences: true, sharedFlights: true};
const add = (...rows) => ({neu: rows.map(([art, text]) => ({art, text})), ersetzt: [], vergessen: []});
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'recall-'));
const fileOf = directory => path.join(directory, fs.readdirSync(directory).find(name => name.endsWith('.longterm.json')));
const readFile = directory => JSON.parse(fs.readFileSync(fileOf(directory), 'utf8'));

// answers: queue of model results in call order; a number answers with that HTTP status.
function setup({answers = [], flags = allOn, directory, profile, state = {now: 1_000_000}, onForget = null} = {}) {
    state.answers = [...answers];
    const calls = [], logs = [];
    const recall = createCompanionRecall({pilotId: 'pilot', directory, apiKey: 'k', now: () => state.now, log: line => logs.push(line), onForget,
        fetchRemote: async (url, request) => {
            calls.push({url, body: JSON.parse(request.body)});
            const value = state.answers.shift() ?? add();
            if (typeof value === 'number') return {ok: false, status: value};
            return {ok: true, status: 200, json: async () => ({candidates: [{content: {parts: [{text: JSON.stringify(value)}]}}]})};
        }});
    recall.setProfile(profile || maren(flags));
    return {recall, state, calls, logs};
}
const promptOf = call => call.body.contents[0].parts[0].text;

test('applyChanges replaces, forgets, skips duplicates and unknown ids; when full, old events go first', () => {
    let n = 0;
    const list = [{id: 'S1', art: 'pilot', text: 'du Jo heißt', at: 1}, {id: 'S2', art: 'plan', text: 'du nach Freiburg willst', at: 1}];
    const r = applyChanges(list, {neu: [{art: 'pilot', text: 'du Jo heißt'}, {art: 'thema', text: 'wir über den Feldberg sprechen'}, {art: 'falsch', text: 'x'}],
        ersetzt: [{id: 'S2', text: 'du nach Donaueschingen willst'}, {id: 'S9', text: 'nichts'}], vergessen: ['S1', 'S7']},
    {kinds: ['pilot', 'plan', 'thema', 'offen'], max: 30, prefix: 'S', at: 2, next: () => 10 + (++n)});
    assert.deepEqual(r.list.map(row => [row.id, row.text]), [['S2', 'du nach Donaueschingen willst'], ['S11', 'wir über den Feldberg sprechen']]);
    assert.deepEqual(r.counts, {added: 1, replaced: 1, forgot: 1});
    const full = applyChanges([{id: 'S1', art: 'plan', text: 'a', at: 1}, {id: 'S2', art: 'ereignis', text: 'Abgehoben', at: 1}],
        {neu: [{art: 'plan', text: 'b'}]}, {kinds: ['plan'], max: 2, prefix: 'S', at: 2, next: () => 3});
    assert.deepEqual(full.list.map(row => row.text), ['a', 'b']);
});

test('session notes: extract adds and corrects; events come only from telemetry; every change is saved at once', async () => {
    const directory = tmp();
    const {recall, calls, logs} = setup({directory, answers: [add(['plan', 'du heute nach Freiburg willst']),
        {neu: [], ersetzt: [{id: 'S2', text: 'du heute nach Donaueschingen willst'}, {id: 'S1', text: 'nichts'}], vergessen: ['S1']}]});
    await recall.loaded();
    recall.observe({onGround: false});
    await recall.afterTurn('Heute geht es nach Freiburg.', 'Schön!');
    assert.deepEqual(recall.snapshot().session.map(row => [row.id, row.art, row.text]),
        [['S1', 'ereignis', 'Abgehoben'], ['S2', 'plan', 'du heute nach Freiburg willst']]);
    await recall.afterTurn('Ach nee, lieber Donaueschingen.', 'Gut.');
    assert.deepEqual(recall.snapshot().session.map(row => row.text), ['Abgehoben', 'du heute nach Donaueschingen willst']);
    assert.deepEqual(readFile(directory).session.map(row => row.text), ['Abgehoben', 'du heute nach Donaueschingen willst'], 'saved without any extra AI call');
    assert.equal(calls.length, 2, 'two extracts, no recap');
    assert.match(promptOf(calls[1]), /"id":"S2"/);
    assert.ok(recall.promptLines().some(line => /jetzigen gemeinsamen Zeit/.test(line) && /Donaueschingen/.test(line)));
    assert.ok(logs.every(line => !/Freiburg|Donaueschingen/.test(line)), 'no content in the log');
});

test('a chat on the ground without any flight reaches the long-term memory when the sim ends', async () => {
    const directory = tmp();
    const {recall, calls} = setup({directory, answers: [add(['pilot', 'du Tierarzt bist']), add(['pilot', 'du Tierarzt bist'])]});
    recall.observe({onGround: true});
    await recall.afterTurn('Ich bin übrigens Tierarzt.', 'Spannend.');
    await recall.sessionEnd('sim');
    assert.equal(calls.length, 2);
    assert.match(promptOf(calls[1]), /Notizen der gemeinsamen Zeit/);
    const saved = readFile(directory);
    assert.deepEqual(saved.entries.map(row => row.text), ['du Tierarzt bist']);
    assert.equal(saved.session, undefined);
    assert.equal(saved.pending, undefined);
    assert.equal(saved.relation.sessions, 1);
    assert.equal(saved.relation.flights, 0);
});

test('a landing counts the flight but does not end the session; the return leg still knows the outbound plan', async () => {
    const directory = tmp();
    const {recall, state, calls} = setup({directory, answers: [add(['plan', 'wir in Freiburg Kaffee trinken und dann zurückfliegen'])]});
    recall.observe({onGround: false});
    await recall.afterTurn('Wir trinken in Freiburg Kaffee und fliegen dann zurück.', 'Super.');
    state.now += 25 * 60000;
    recall.observe({onGround: true, completedFlight: {runwayCode: 'EDTF'}});
    await recall.idle();
    assert.equal(calls.length, 1, 'no recap at the landing');
    assert.deepEqual(recall.snapshot().session.map(row => row.text), ['Abgehoben', 'wir in Freiburg Kaffee trinken und dann zurückfliegen', 'Gelandet in EDTF']);
    assert.deepEqual({flights: readFile(directory).relation.flights, minutes: readFile(directory).relation.flightMinutes}, {flights: 1, minutes: 25});
    recall.observe({onGround: false});
    await recall.idle();
    assert.ok(recall.promptLines().some(line => /Kaffee/.test(line)));
});

test('tracker closed mid-session: the next start recaps the saved notes in the background', async () => {
    const directory = tmp();
    const profile = maren(allOn);
    const first = setup({directory, profile, answers: [add(['pilot', 'du in Wolfach wohnst'])]});
    first.recall.observe({onGround: false});
    await first.recall.afterTurn('Ich wohne in Wolfach.', 'Schön.');
    // Kein sessionEnd: der Tracker wurde einfach beendet.
    const second = setup({directory, profile, answers: [add(['pilot', 'du in Wolfach wohnst'])]});
    await second.recall.loaded();
    assert.equal(second.calls.length, 1);
    assert.match(promptOf(second.calls[0]), /Wolfach/);
    const saved = readFile(directory);
    assert.deepEqual(saved.entries.map(row => row.text), ['du in Wolfach wohnst']);
    assert.equal(saved.session, undefined);
    assert.equal(saved.relation.sessions, 1);
    assert.deepEqual(second.recall.snapshot().session, []);
});

test('a failed recap keeps the notes in pending; the next start tries again', async () => {
    const directory = tmp();
    const profile = maren(allOn);
    const first = setup({directory, profile, answers: [add(['pilot', 'du Tee trinkst']), 503]});
    first.recall.observe({onGround: true});
    await first.recall.afterTurn('Ich trinke Tee.', 'Gut.');
    await first.recall.sessionEnd('sim');
    assert.deepEqual(readFile(directory).pending.map(row => row.text), ['du Tee trinkst']);
    assert.ok(first.recall.promptLines().some(line => /letzten Treffen/.test(line) && /Tee/.test(line)), 'still known before the recap');
    // Während einer Mission kommt sessionEnd laufend: ohne neue Notizen kein weiterer Versuch.
    for (let i = 0; i < 5; i++) await first.recall.sessionEnd('mission');
    assert.equal(first.calls.length, 2);
    const second = setup({directory, profile, answers: [add(['pilot', 'du Tee trinkst'])]});
    await second.recall.loaded();
    assert.deepEqual(readFile(directory).entries.map(row => row.text), ['du Tee trinkst']);
    assert.equal(readFile(directory).pending, undefined);
});

test('a very long session is condensed in between, events stay', async () => {
    const answers = Array.from({length: 24}, (_, i) => add(['thema', `wir über Punkt ${i} sprechen`]));
    const {recall, calls} = setup({answers: [...answers, add(['gemeinsam', 'wir sehr viel besprochen haben'])]});
    recall.observe({onGround: false});
    for (let i = 0; i < 24; i++) await recall.afterTurn(`Punkt ${i}`, 'Aha.');
    assert.equal(calls.length, 25);
    assert.deepEqual(recall.snapshot().session.map(row => row.text), ['Abgehoben']);
    assert.deepEqual(recall.snapshot().long.map(row => row.text), ['wir sehr viel besprochen haben']);
});

test('without fileMemory nothing is written; without memory switches no recap call at all', async () => {
    const directory = tmp();
    const ram = setup({directory, flags: {...allOn, fileMemory: false}, answers: [add(['pilot', 'du Grasbahnen magst']), add(['pilot', 'du Grasbahnen magst'])]});
    await ram.recall.afterTurn('Ich mag Grasbahnen.', 'Ich auch.');
    await ram.recall.sessionEnd('sim');
    assert.deepEqual(fs.readdirSync(directory), []);
    assert.equal(ram.recall.snapshot().long.length, 1, 'kept in RAM for this tracker run');
    const off = setup({directory, flags: {}, answers: [add(['pilot', 'du Grasbahnen magst'])]});
    await off.recall.afterTurn('Ich mag Grasbahnen.', 'Ich auch.');
    await off.recall.sessionEnd('sim');
    assert.equal(off.calls.length, 1, 'only the extract, no recap');
    assert.deepEqual(off.recall.snapshot().long, []);
    assert.deepEqual(off.recall.snapshot().pending, []);
});

test('forgetting is a single entry with a question that names it; it only happens on apply', async () => {
    const directory = tmp();
    const {recall} = setup({directory, answers: [add(['pilot', 'du in Wolfach wohnst']),
        add(['pilot', 'du in Wolfach wohnst'], ['offen', 'ich dir vom Bodensee erzählen will'])]});
    await recall.afterTurn('Ich wohne in Wolfach.', 'Schön.');
    await recall.sessionEnd('sim');
    assert.deepEqual(recall.declarations().map(d => [d.name, d.kind]), [['vergessen', 'act']]);
    const id = recall.snapshot().long[0].id;
    const outcome = await recall.run({name: 'vergessen', args: {id}});
    assert.equal(outcome.proposal.question, 'Soll ich vergessen, dass du in Wolfach wohnst?');
    assert.equal(outcome.proposal.key, id);
    assert.equal(recall.snapshot().long.length, 2, 'nothing deleted before confirmation');
    assert.deepEqual(await outcome.proposal.apply(), {status: 'vergessen'});
    assert.deepEqual(readFile(directory).entries.map(row => row.text), ['ich dir vom Bodensee erzählen will']);
    assert.deepEqual((await recall.run({name: 'vergessen', args: {id: 'L99'}})).response, {fehler: 'kein Eintrag mit dieser id'});
    assert.deepEqual((await recall.run({name: 'alles_vergessen', args: {}})).response, {fehler: 'unbekanntes Werkzeug'});
    assert.equal(recall.reset, undefined, 'no reset by voice');
});

test('hand edits of the file arrive at the next takeoff; an unreadable file is never overwritten', async () => {
    const directory = tmp();
    const {recall} = setup({directory, answers: [add(['pilot', 'du Tee trinkst']), add(['pilot', 'du Tee trinkst'])]});
    await recall.afterTurn('Ich trinke Tee.', 'Gut.');
    await recall.sessionEnd('sim');
    const data = readFile(directory);
    fs.writeFileSync(fileOf(directory), JSON.stringify({...data, entries: []}));
    recall.observe({onGround: false});
    await recall.idle();
    assert.deepEqual(recall.snapshot().long, [], 'pilot deleted everything by hand');
    fs.writeFileSync(fileOf(directory), '{kaputt');
    recall.observe({onGround: true, completedFlight: {}});
    recall.observe({onGround: false});
    await recall.afterTurn('Noch was.', 'Ja.');
    await recall.sessionEnd('sim');
    assert.equal(fs.readFileSync(fileOf(directory), 'utf8'), '{kaputt');
});

test('a profile change drops pending results of the old profile', async () => {
    const {recall} = setup({answers: [add(['pilot', 'du Jo heißt'])]});
    const pending = recall.afterTurn('Ich heiße Jo.', 'Hallo Jo.');
    recall.setProfile(maren({...allOn, name: 'Anna'}));
    await pending;
    assert.deepEqual(recall.snapshot().session, []);
});

test('hand edits during a session win over RAM; deleting the file by hand means forget everything', async () => {
    const directory = tmp();
    const {recall} = setup({directory, answers: [add(['pilot', 'du Tee trinkst']), add(['pilot', 'du Tee trinkst'], ['offen', 'ich vom Feldberg erzählen will']),
        add(['thema', 'wir über Wolken sprechen']), add(['thema', 'wir über Regen sprechen'])]});
    await recall.afterTurn('Ich trinke Tee.', 'Gut.');
    await recall.sessionEnd('sim');
    const data = readFile(directory);
    fs.writeFileSync(fileOf(directory), JSON.stringify({...data, entries: data.entries.filter(row => /Feldberg/.test(row.text))}, null, 2));
    await recall.afterTurn('Schöne Wolken.', 'Ja.');
    assert.deepEqual(readFile(directory).entries.map(row => row.text), ['ich vom Feldberg erzählen will'], 'hand edit kept');
    assert.deepEqual(readFile(directory).session.map(row => row.text), ['wir über Wolken sprechen'], 'session notes added');
    fs.unlinkSync(fileOf(directory));
    await recall.afterTurn('Gleich regnet es.', 'Oh.');
    const after = readFile(directory);
    assert.deepEqual(after.entries, []);
    assert.equal(after.relation.sessions, 0);
    assert.deepEqual(after.session.map(row => row.text), ['wir über Wolken sprechen', 'wir über Regen sprechen']);
});

test('the recap never deletes long-term entries, it may only add and replace', async () => {
    const {recall} = setup({answers: [add(['offen', 'wir an den Bodensee wollen']), add(['offen', 'wir an den Bodensee wollen']),
        add(['thema', 'wir über Wolken sprechen']), {neu: [], ersetzt: [], vergessen: ['L1', 'L2', 'L3', 'L4']}]});
    await recall.afterTurn('Am Wochenende an den Bodensee.', 'Gern.');
    await recall.sessionEnd('sim');
    const id = recall.snapshot().long[0].id;
    await recall.afterTurn('Schöne Wolken.', 'Ja.');
    await recall.sessionEnd('sim');
    assert.ok(recall.snapshot().long.some(row => row.id === id));
});

test('an explicit "remember" about the pilot goes straight to long-term memory; off when the profile forbids preferences', async () => {
    const directory = tmp();
    const {recall, calls, logs} = setup({directory});
    await recall.loaded();
    assert.deepEqual(await recall.keep('du trinkst gern Cappuccino'), {status: 'dauerhaft gemerkt'});
    assert.equal(calls.length, 0, 'no model call needed');
    assert.deepEqual(readFile(directory).entries.map(row => [row.art, row.text]), [['pilot', 'du trinkst gern Cappuccino']]);
    assert.match(recall.promptLines().join('\n'), /Cappuccino/);
    assert.ok(logs.some(line => /event=keep added=1/.test(line)));
    await recall.keep('du trinkst gern Cappuccino');
    assert.equal(readFile(directory).entries.length, 1, 'no duplicate');
    const off = setup({directory: tmp(), flags: {...allOn, personalPreferences: false, flightPreferences: false}});
    await off.recall.loaded();
    assert.match((await off.recall.keep('du trinkst gern Tee')).fehler, /ausgeschaltet/);
    const noFile = setup({directory: null});
    await noFile.recall.loaded();
    assert.match((await noFile.recall.keep('x y')).fehler, /ausgeschaltet/);
});

test('keep says "dauerhaft" only after the file was written; a failed write drops the entry again (audit v728)', async () => {
    const directory = tmp();
    const {recall} = setup({directory});
    await recall.loaded();
    const original = fs.promises.rename;
    fs.promises.rename = async () => { throw Object.assign(new Error('disk full'), {code: 'ENOSPC'}); };
    let result;
    try { result = await recall.keep('du trinkst gern Cappuccino'); } finally { fs.promises.rename = original; }
    assert.match(result.fehler, /nicht dauerhaft/);
    assert.equal(recall.snapshot().long.length, 0, 'nothing claimed that is not on disk');
    assert.deepEqual(await recall.keep('du trinkst gern Cappuccino'), {status: 'dauerhaft gemerkt'});
    assert.equal(readFile(directory).entries.length, 1);
});

test('forgetting a kept entry hands its text to onForget, so the flight note goes too (audit v728)', async () => {
    const directory = tmp();
    const forgotten = [];
    const {recall} = setup({directory, onForget: text => forgotten.push(text)});
    await recall.loaded();
    await recall.keep('er trinkt gern Cappuccino');
    const id = recall.snapshot().long[0].id;
    const out = await recall.run({name: 'vergessen', args: {id}});
    await out.proposal.apply();
    assert.deepEqual(forgotten, ['er trinkt gern Cappuccino']);
    assert.equal(readFile(directory).entries.length, 0);
});

// ---- Paket D (Umbauplan §23.6) ---------------------------------------------------------------
test('proven turn results go to the extract with time; same topic replaces; recap sees dates and the pilot first', async () => {
    const directory = tmp();
    const {recall, calls, state} = setup({directory, answers: [add(['plan', 'Direct-To nach Freiburg gelegt']), add(['gemeinsam', 'Direct-To nach Freiburg'])]});
    state.now = new Date(2026, 11, 18, 14, 5).getTime();
    recall.observe({onGround: false});
    await recall.afterTurn('Ja, mach das.', 'Erledigt.', [{werkzeug: 'direct_to', direktroute: 'Freiburg'}]);
    const extract = promptOf(calls[0]);
    assert.match(extract, /belegt ausgeführt/);
    assert.match(extract, /"zeit":"18\.12\.2026 14:05"/);
    assert.match(extract, /"direktroute":"Freiburg"/);
    assert.match(extract, /zum selben Thema schon einen Eintrag, ersetze ihn/);
    assert.match(extract, /nicht offen/);
    await recall.afterTurn('Schönes Wetter heute.', 'Ja.');
    assert.doesNotMatch(promptOf(calls[1]), /belegt ausgeführt/, 'no facts, no fact lines');
    await recall.sessionEnd('sim');
    const recap = promptOf(calls[calls.length - 1]);
    assert.match(recap, /"datum":"18\.12\.2026"/);
    assert.match(recap, /das hat Vorrang/);
    assert.match(recap, /nur, was wirklich noch aussteht/);
});

test('free flight done: engine off after landing (or 10 min on the ground) saves the notes; the session and plan stay', async () => {
    const directory = tmp();
    const ends = [];
    const state = {now: 1_000_000};
    const answers = [add(['plan', 'wir in Freiburg Kaffee trinken']), add(['gemeinsam', 'Kaffee in Freiburg geplant'])];
    state.answers = [...answers];
    const calls = [], logs = [];
    const recall = createCompanionRecall({pilotId: 'pilot', directory, apiKey: 'k', now: () => state.now, log: line => logs.push(line),
        onEnd: reason => ends.push(reason),
        fetchRemote: async (url, request) => {
            calls.push({url, body: JSON.parse(request.body)});
            const value = state.answers.shift() ?? add();
            return {ok: true, status: 200, json: async () => ({candidates: [{content: {parts: [{text: JSON.stringify(value)}]}}]})};
        }});
    recall.setProfile(maren(allOn));
    recall.observe({onGround: false});
    await recall.afterTurn('Kaffee in Freiburg?', 'Gern.');
    state.now += 20 * 60000;
    recall.observe({onGround: true, engRpm: 2100, completedFlight: {runwayCode: 'EDTF'}});
    await recall.idle();
    assert.equal(calls.length, 1, 'engine running: not yet');
    recall.observe({onGround: true, engRpm: 0});
    await recall.idle();
    assert.equal(calls.length, 2, 'engine off: recap');
    assert.ok(logs.some(line => /event=checkpoint reason=flight notes=1/.test(line)));
    assert.deepEqual(ends, ['flight']);
    assert.ok(recall.promptLines().some(line => /Kaffee/.test(line)), 'the plan is still in the conversation');
    assert.equal(readFile(directory).entries.length, 1);
    recall.observe({onGround: true, engRpm: 0});
    await recall.idle();
    assert.equal(calls.length, 2, 'once per landing');
    await recall.sessionEnd('sim');
    assert.equal(calls.length, 2, 'already saved notes are not recapped again');
    assert.equal(readFile(directory).relation.sessions, 1);
});

test('10 min on the ground after the landing or 30 min without a word save as well; airborne again cancels', async () => {
    const directory = tmp();
    const {recall, calls, state, logs} = setup({directory, answers: [add(['pilot', 'du gern Kaffee trinkst']), add(), add(['thema', 'wir über Wolken sprechen']), add()]});
    recall.observe({onGround: false});
    await recall.afterTurn('Ich trinke gern Kaffee.', 'Ich auch.');
    recall.observe({onGround: true, completedFlight: {}});
    state.now += 5 * 60000;
    recall.observe({onGround: false});
    state.now += 6 * 60000;
    recall.observe({onGround: false});
    await recall.idle();
    assert.equal(calls.length, 1, 'took off again: no save');
    recall.observe({onGround: true, completedFlight: {}});
    state.now += 10 * 60000;
    recall.observe({onGround: true});
    await recall.idle();
    assert.equal(calls.length, 2);
    assert.ok(logs.some(line => /reason=flight/.test(line)));
    await recall.afterTurn('Schau mal, die Wolken.', 'Schön.');
    state.now += 31 * 60000;
    recall.observe({onGround: true});
    await recall.idle();
    assert.equal(calls.length, 4);
    assert.ok(logs.some(line => /event=checkpoint reason=pause/.test(line)));
});

test('a slider in the same profile keeps the session; another profile ends it and recaps for the old one', async () => {
    const directory = tmp();
    const ends = [];
    const state = {now: 1_000_000, answers: [add(['pilot', 'du in Wolfach wohnst']), add(['pilot', 'du in Wolfach wohnst'])]};
    const calls = [], logs = [];
    const recall = createCompanionRecall({pilotId: 'pilot', directory, apiKey: 'k', now: () => state.now, log: line => logs.push(line),
        onEnd: reason => ends.push(reason),
        fetchRemote: async (url, request) => {
            calls.push({url, body: JSON.parse(request.body)});
            const value = state.answers.shift() ?? add();
            return {ok: true, status: 200, json: async () => ({candidates: [{content: {parts: [{text: JSON.stringify(value)}]}}]})};
        }});
    const profile = maren(allOn);
    recall.setProfile(profile);
    await recall.loaded();
    recall.observe({onGround: false});
    await recall.afterTurn('Ich wohne in Wolfach.', 'Schön.');
    recall.setProfile({...profile, traits: {...profile.traits, humor: profile.traits.humor === 1 ? 2 : 1}});
    await recall.idle();
    assert.equal(recall.snapshot().session.length, 2, 'slider: same session');
    assert.ok(logs.includes('COMPANION_MEMORY event=profile_values'));
    assert.deepEqual(ends, []);
    recall.setProfile(null);
    await recall.close('test');
    assert.equal(calls.length, 2, 'recap for the old profile');
    assert.match(promptOf(calls[1]), /Wolfach/);
    const saved = JSON.parse(fs.readFileSync(path.join(directory, fs.readdirSync(directory).find(name => name.endsWith('.longterm.json'))), 'utf8'));
    assert.deepEqual(saved.entries.map(row => row.text), ['du in Wolfach wohnst']);
    assert.equal(saved.session, undefined);
    assert.deepEqual(ends, ['off']);
});

test('close: saves the open session and reports whether anything is left', async () => {
    const directory = tmp();
    const {recall, calls} = setup({directory, answers: [add(['pilot', 'du Tierarzt bist']), add(['pilot', 'du Tierarzt bist'])]});
    await recall.loaded();
    assert.equal(recall.hasUnsaved(), false);
    recall.observe({onGround: true});
    await recall.afterTurn('Ich bin Tierarzt.', 'Spannend.');
    assert.equal(recall.hasUnsaved(), true);
    await recall.close('tracker_quit');
    assert.equal(calls.length, 2);
    assert.equal(recall.hasUnsaved(), false);
    assert.deepEqual(readFile(directory).entries.map(row => row.text), ['du Tierarzt bist']);
});

test('a turn that works on the memory itself (forget) is not extracted (field test v732)', async () => {
    const {recall, calls, logs} = setup({answers: [add(['plan', 'du nach Freiburg willst'])]});
    await recall.afterTurn('Vergiss das mit dem Kaffee.', 'Soll ich vergessen, dass du Kaffee magst?', [], {memory: true});
    assert.equal(calls.length, 0, 'no extract call');
    assert.ok(logs.some(line => /extract_skipped reason=memory_turn/.test(line)));
    await recall.afterTurn('Heute nach Freiburg.', 'Schön.');
    assert.equal(calls.length, 1, 'the next normal turn is extracted again');
});

test('the recap replaces only within the same kind: a one-time plan does not push out a lasting preference (field test v732)', async () => {
    const {recall, state} = setup({answers: [add(['pilot', 'du gern Cappuccino trinkst']), add(['pilot', 'du gern Cappuccino trinkst']),
        add(['plan', 'du heute in Lahr einen Espresso trinkst'])]});
    await recall.afterTurn('Ich trinke gern Cappuccino.', 'Gut zu wissen.');
    await recall.sessionEnd('sim');
    const id = recall.snapshot().long[0].id;
    state.answers.push({neu: [], ersetzt: [{id, art: 'gemeinsam', text: 'wir am 18.12. in Lahr Espresso getrunken haben'}], vergessen: []});
    await recall.afterTurn('Heute in Lahr ein Espresso.', 'Klar.');
    await recall.sessionEnd('sim');
    const long = recall.snapshot().long;
    assert.ok(long.some(row => row.id === id && row.art === 'pilot' && row.text === 'du gern Cappuccino trinkst'), 'preference stays');
    assert.ok(long.some(row => row.art === 'gemeinsam' && /Espresso/.test(row.text)), 'the plan comes in as its own entry');
});

test('an open point without any reference for three meetings expires; a replaced one starts counting again', async () => {
    const answers = [add(['offen', 'wir an den Bodensee wollen']), add(['offen', 'wir an den Bodensee wollen'])];
    for (let i = 0; i < 3; i++) answers.push(add(['thema', `wir über Wolken ${i} sprechen`]), add(['pilot', `du Wolken ${i} magst`]));
    const {recall, logs} = setup({answers});
    await recall.afterTurn('Wir wollen an den Bodensee.', 'Gern.');
    await recall.sessionEnd('sim');
    assert.ok(recall.snapshot().long.some(row => row.art === 'offen'));
    for (let i = 0; i < 3; i++) {
        await recall.afterTurn(`Schöne Wolken ${i}.`, 'Ja.');
        await recall.sessionEnd('sim');
    }
    assert.ok(!recall.snapshot().long.some(row => row.art === 'offen'), 'expired after three meetings without reference');
    assert.ok(recall.snapshot().long.some(row => row.art === 'pilot'), 'other kinds stay');
    assert.ok(logs.some(line => /open_expired count=1/.test(line)));
});

test('a done open point becomes what came of it (offen → gemeinsam), no duplicate entry', async () => {
    const {recall, state} = setup({answers: [add(['offen', 'wir an den Bodensee wollen']), add(['offen', 'wir an den Bodensee wollen'])]});
    await recall.afterTurn('Wir wollen an den Bodensee.', 'Gern.');
    await recall.sessionEnd('sim');
    const id = recall.snapshot().long[0].id;
    state.answers.push(add(['plan', 'ihr in Konstanz am See Kaffee trinkt']));
    state.answers.push({neu: [], ersetzt: [{id, art: 'gemeinsam', text: 'wir am 18.12. in Konstanz am See Kaffee getrunken haben'}], vergessen: []});
    await recall.afterTurn('Heute fliegen wir nach Konstanz.', 'Schön.');
    await recall.sessionEnd('sim');
    const long = recall.snapshot().long;
    assert.ok(!long.some(row => row.art === 'offen'), 'the open point is resolved');
    assert.ok(long.some(row => row.id === id && row.art === 'gemeinsam' && /Konstanz/.test(row.text)), 'replaced in place with the new kind');
});

// Umbauplan §23.8: Erinnerungen und ausgeführte Aktionen landeten als „offen“ im Langzeitgedächtnis.
test('an open point from a flight-only turn becomes art flug: it stays in the talk, never reaches the recap', async () => {
    const directory = tmp();
    const {recall, calls, logs} = setup({directory, answers: [
        add(['offen', 'ich dich unter 2400 Fuß erinnere']),
        add(['pilot', 'du gern tief über dem Schwarzwald fliegst'], ['offen', 'ob wir nächste Woche nach Konstanz fliegen']),
        {neu: [], ersetzt: [{id: 'S1', text: 'ich dich unter 2400 Fuß MSL erinnere'}], vergessen: []},
        add(['pilot', 'du gern tief über dem Schwarzwald fliegst'])]});
    await recall.loaded();
    await recall.afterTurn('Sag Bescheid unter 2400 Fuß', 'Mach ich.', [{werkzeug: 'erinnern_hoehe', gilt: 'nur dieser Flug'}], {flight: true});
    assert.match(promptOf(calls[0]), /\(flug\)/);
    assert.match(promptOf(calls[0]), /art flug/);
    await recall.afterTurn('Ich flieg gern tief über dem Schwarzwald. Konstanz nächste Woche?', 'Klingt gut.');
    assert.deepEqual(recall.snapshot().session.map(row => [row.art, row.text]), [
        ['flug', 'ich dich unter 2400 Fuß erinnere'], ['pilot', 'du gern tief über dem Schwarzwald fliegst'],
        ['offen', 'ob wir nächste Woche nach Konstanz fliegen']], 'without flight evidence an open point stays open');
    // Rückfrage MSL oder AGL: Neu gefasst in einem flugbezogenen Zug bleibt sie flug.
    await recall.afterTurn('Über dem Meer', 'Gut.', [], {flight: true});
    assert.equal(recall.snapshot().session[0].art, 'flug');
    assert.ok(logs.some(line => /event=flight_only count=1/.test(line)));
    await recall.sessionEnd('sim');
    const recapPrompt = promptOf(calls.at(-1));
    assert.match(recapPrompt, /Konstanz/);
    assert.doesNotMatch(recapPrompt, /2400/);
    assert.ok(!readFile(directory).entries.some(row => /2400/.test(row.text)));
});

test('flight-only notes leave the talk when the free flight is done', async () => {
    const {recall} = setup({answers: [add(['flug', 'ich dich alle 30 Minuten an den Tank erinnere'])]});
    await recall.loaded();
    recall.observe({onGround: false});
    await recall.afterTurn('Alle 30 Minuten Tank', 'Mach ich.', [], {flight: true});
    assert.ok(recall.snapshot().session.some(row => row.art === 'flug'));
    recall.observe({onGround: true, engRpm: 2100, completedFlight: {runwayCode: 'EDTF'}});
    recall.observe({onGround: true, engRpm: 0});
    await recall.idle();
    assert.ok(!recall.snapshot().session.some(row => row.art === 'flug'));
});

// ---- Gesprächsanfang aus früheren Treffen (Umbauplan §23.14) ----
const DAY = 86400000, T0 = 100 * DAY;
// Langzeitdatei mit diesen Einträgen, neuer Start einen Tag nach dem jüngsten.
async function met(rows, {flags = allOn, extra = {}, answers = []} = {}) {
    const directory = tmp(), profile = maren({...allOn, ...flags});
    const first = setup({directory, profile, state: {now: T0 - 10 * DAY}, answers: [add(['pilot', 'x']), add(['pilot', 'x'])]});
    await first.recall.afterTurn('a', 'b');
    await first.recall.sessionEnd('sim');
    const file = fileOf(directory), data = readFile(directory);
    const entries = rows.map(([art, text, daysAgo, more], i) => ({id: `L${i + 1}`, art, text, at: T0 - daysAgo * DAY, ...more}));
    fs.writeFileSync(file, JSON.stringify({...data, entries, ...extra}));
    const again = setup({directory, profile, state: {now: T0}, answers});
    await again.recall.loaded();
    return {...again, directory, profile, opening: again.recall.opening};
}

test('opener: open points first, then the latest shared one; never about the pilot, nothing fresh, sharedFlights counts', async () => {
    const rows = [['pilot', 'du Tee trinkst', 1], ['gemeinsam', 'wir in Colmar waren', 1], ['gemeinsam', 'wir in Freiburg waren', 5],
        ['offen', 'wir nach Konstanz wollten', 6], ['offen', 'ich vom Feldberg erzählen will', 4], ['offen', 'eben erst gesagt', 0.3]];
    const {opening} = await met(rows);
    const entry = opening.opener();
    assert.deepEqual([entry.id, entry.art, entry.text], ['L5', 'offen', 'ich vom Feldberg erzählen will']);
    assert.match(entry.ago, /4 Tag/);
    assert.equal((await met(rows.slice(0, 3))).opening.opener().text, 'wir in Colmar waren');
    assert.equal((await met(rows.slice(0, 3), {flags: {sharedFlights: false}})).opening.opener(), null);
    assert.equal((await met(rows.slice(0, 1))).opening.opener(), null);
    const off = setup({flags: {...allOn, fileMemory: false}});
    assert.equal(off.recall.opening.opener(), null);
});

test('opener: one per session, the mark is saved on hearing and holds the entry back for 14 days', async () => {
    const {opening, directory, profile, logs, recall} = await met([['offen', 'wir nach Konstanz wollten', 3], ['pilot', 'du Tee trinkst', 3]]);
    const entry = opening.opener();
    opening.take();
    assert.equal(opening.opener(), null);
    assert.equal(readFile(directory).entries[0].told, undefined, 'not heard yet');
    await opening.told(entry);
    assert.equal(readFile(directory).entries[0].told, T0);
    assert.equal(readFile(directory).entries[1].told, undefined);
    assert.ok(logs.every(line => !/Konstanz/.test(line)), 'no content in the log');
    assert.ok(!recall.promptLines().join().includes(String(T0)), 'the mark is no matter for the model');
    for (const [days, text] of [[13, undefined], [15, 'wir nach Konstanz wollten']]) {
        const later = setup({directory, profile, state: {now: T0 + days * DAY}});
        await later.recall.loaded();
        assert.equal(later.recall.opening.opener()?.text, text, `${days} days`);
    }
});

test('opener: never from the running session; notes of the last one may come before their recap', async () => {
    const note = {id: 'P1', art: 'offen', text: 'wir nach Speyer wollten', at: T0 - 2 * DAY};
    const {opening, recall, state} = await met([], {extra: {pending: [note]}, answers: [503, add(['offen', 'wir morgen nach Ulm wollen'])]});
    assert.equal(opening.opener().text, 'wir nach Speyer wollten');
    await recall.afterTurn('Morgen nach Ulm.', 'Gern.');
    state.now += DAY;
    assert.equal(opening.opener().text, 'wir nach Speyer wollten');
});

test('opener: forgotten, replaced by hand or another profile: the sentence no longer holds', async () => {
    const rows = [['offen', 'wir nach Konstanz wollten', 3]];
    const forget = await met(rows), entry = forget.opening.opener();
    assert.equal(forget.opening.holds(entry), true);
    await (await forget.recall.run({name: 'vergessen', args: {id: entry.id}})).proposal.apply();
    assert.equal(forget.opening.holds(entry), false);
    await forget.opening.told(entry);
    assert.deepEqual(readFile(forget.directory).entries, [], 'hearing does not bring it back');

    const hand = await met(rows), other = hand.opening.opener();
    const data = readFile(hand.directory);
    data.entries[0].text = 'wir nach Lindau wollten';
    fs.writeFileSync(fileOf(hand.directory), JSON.stringify(data));
    await hand.opening.told(other);
    assert.equal(readFile(hand.directory).entries[0].text, 'wir nach Lindau wollten', 'hand edit kept');
    assert.equal(hand.opening.holds(other), false);

    const change = await met(rows), old = change.opening.opener();
    change.recall.setProfile(maren({...allOn, name: 'Anna'}));
    assert.equal(change.opening.holds(old), false);
});

test('opener: the recap keeps the day of the talk and the mark of a note already told', async () => {
    const note = {id: 'P1', art: 'offen', text: 'wir nach Speyer wollten', at: T0 - 2 * DAY, told: T0 - DAY};
    const {opening, directory} = await met([], {extra: {pending: [note]}, answers: [add(['offen', 'wir nach Speyer wollten'])]});
    const [row] = readFile(directory).entries;
    assert.deepEqual([row.at, row.told], [T0 - 2 * DAY, T0 - DAY]);
    assert.equal(opening.opener(), null);
});
