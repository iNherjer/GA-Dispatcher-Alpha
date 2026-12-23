'use strict';
// Eigene Bemerkungen im Reiseflug (Umbauplan §23.13, Paket I1). Den Sprechweg prüft tracker-companion-core.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const {createCompanionToolbox} = require('./tracker-companion-toolbox');
const {thresholdFor, questionShare} = require('./tracker-companion-remarks');
const {initiativePacing, fromTemplate} = require('../pax-companion-profile-core');
const {track, SCENERY_ROUTE} = require('./fixtures/companion-remark-flight');
const {createStoredSurroundings} = require('./fixtures/companion-remark-surroundings');

const maren = fromTemplate();
const at = (x, y) => ({lat: 48 + y / 111320, lon: 8 + x / (111320 * Math.cos(48 * Math.PI / 180))});
const thing = (tags, x, y) => ({tags, ...at(x, y)});
const castle = (name = 'Testburg', x = 0, y = 0) => thing({historic: 'castle', name}, x, y);
const settle = () => new Promise(setImmediate);

// Kreis mit 1200 m Radius um den Ursprung, linksherum, 45 m/s: Objekte in der Mitte bleiben links in Reichweite.
function fixture({elements = [castle()], traits = {}, interests = [], placeKnowledge, ...options} = {}) {
    let t = 1_000_000, s = 0;
    const logs = [], seen = {updates: 0, created: 0}, state = {available: true, silence: () => ''};
    const rows = {elements};
    const box = createCompanionToolbox({now: () => t, log: line => logs.push(line), placeKnowledge,
        createSurroundings: () => { seen.created++; return {update: async () => { seen.updates++; }, readyElements: () => ({elements: rows.elements, partial: false}),
            lookup: async () => ({status: 'ok', features: [{kind: 'castle', name: 'Testburg', at: {lat: 48, lon: 8}, dist: 1200, rel: -90, tags: {}}]})}; }, ...options});
    const profile = (next = {}, topics = interests) => box.setProfile({...maren, interests: topics, traits: {...maren.traits, initiative: 10, curiosity: 0, ...next}});
    profile(traits);
    const tick = (fields = {}) => {
        t += 1000; s++;
        const a = s * 45 / 1200, p = at(1200 * Math.cos(a), 1200 * Math.sin(a));
        return box.observe({observedAt: t, ...p, hdg: ((360 - a * 180 / Math.PI) % 360 + 360) % 360, onGround: false, gsKts: 90, aglFt: 2500, bankDeg: 5, vsFpm: 0, ...fields}, state);
    };
    const run = async (seconds, fields) => {
        const events = [];
        for (let i = 0; i < seconds; i++) { const event = tick(fields); if (event) events.push(event); if (i % 3 === 0) await settle(); }
        return events;
    };
    return {box, logs, seen, state, rows, tick, run, profile, skip: ms => { t += ms; }, reasons: () => logs.filter(l => /^COMPANION_REMARK /.test(l)).map(l => l.match(/reason=(\S+)/)[1])};
}

test('a named object nearby becomes one remark with its facts, no action and no name in the log', async () => {
    const {run, logs, box} = fixture();
    const events = await run(400);
    assert.equal(events.length, 1, 'each object once per flight');
    const [event] = events;
    assert.equal(event.kind, 'remark');
    assert.equal(event.action, undefined);
    assert.deepEqual(event.facts, {name: 'Testburg', art: 'Burg oder Schloss', wo: 'links', entfernung: 'etwa eine halbe Seemeile'});
    assert.ok(logs.includes('COMPANION_REMARK kind=castle reason=remark level=10'));
    assert.doesNotMatch(logs.join('\n'), /Testburg/);
    assert.ok(!box.declarations().some(tool => /bemerk/i.test(tool.name)), 'no tool');
});

test('level 0: no remark, no tiles, no log', async () => {
    const {run, seen, logs} = fixture({traits: {initiative: 0}});
    assert.deepEqual(await run(400), []);
    assert.deepEqual(seen, {updates: 0, created: 0});
    assert.deepEqual(logs, []);
});

test('the map surroundings load only in the air and only shortly before a remark may come', async () => {
    const {run, seen} = fixture({traits: {initiative: 5}});
    await run(60, {onGround: true, aglFt: null, gsKts: 0});
    assert.equal(seen.created, 0);
    assert.equal((await run(300)).length, 1);
    const after = seen.updates;
    await run(300);
    assert.equal(seen.updates, after, 'pause of 16 min: nothing is loaded');
});

test('steady flight only: bank, climb, low height, unknown data and a short settling time stay silent', async () => {
    for (const [fields, reason] of [[{bankDeg: 25}, 'maneuver'], [{vsFpm: 600}, 'maneuver'], [{aglFt: 900}, 'maneuver']]) {
        const {run, reasons} = fixture();
        assert.deepEqual(await run(300, fields), []);
        assert.deepEqual(reasons(), [reason], 'one line per reason, no flood');
    }
    const unknown = fixture();
    assert.deepEqual(await unknown.run(300, {vsFpm: null}), []);
    const calm = fixture();
    // Nach einer Kurve ist das Objekt schon bewertet, nur die ruhige Zeit fehlt noch (45 s, dazu die Glättung).
    assert.deepEqual(await calm.run(150, {bankDeg: 25}), []);
    assert.deepEqual(await calm.run(44), []);
    assert.deepEqual(calm.reasons(), ['maneuver', 'settling']);
    assert.equal((await calm.run(20)).length, 1);
});

test('bumpy air: short spikes of climb and bank do not end the steady flight, a real climb does', async () => {
    const {tick, box} = fixture();
    const events = [];
    for (let i = 0; i < 300; i++) {
        const event = tick({vsFpm: i % 2 ? 380 : -380, bankDeg: i % 20 === 0 ? 14 : 4});
        if (event) { events.push(event); assert.equal(box.fits(event), true, 'a single bump does not stop the sentence'); }
        if (i % 3 === 0) await settle();
    }
    assert.equal(events.length, 1);
    for (let i = 0; i < 20; i++) tick({vsFpm: 600});
    assert.equal(box.fits(events[0]), false);
});

test('any reason to stay quiet blocks the remark; the chance is not used up', async () => {
    const {run, state, reasons} = fixture();
    for (const reason of ['quiet', 'open_question', 'talking', 'recording', 'radio', 'warning', 'audio_busy', 'recent_talk', 'desktop_unknown']) {
        state.silence = () => reason;
        assert.deepEqual(await run(150), [], reason);
        assert.equal(reasons().filter(r => r === reason).length, 1, reason);
    }
    state.silence = undefined;
    assert.deepEqual(await run(40), []);
    state.silence = () => '';
    assert.equal((await run(10)).length, 1);
});

test('pause and hourly limit follow the profile table and survive a profile change', async () => {
    const kinds = [{historic: 'castle'}, {natural: 'water'}, {natural: 'peak'}, {waterway: 'river'}, {aeroway: 'aerodrome'}, {amenity: 'place_of_worship'}, {man_made: 'tower'}];
    const elements = Array.from({length: 42}, (_, i) => thing({...kinds[i % 7], name: `Objekt ${i}`}, 40 * (i % 5), 40 * (i % 3)));
    for (const level of [1, 5, 10]) {
        const {tick, profile} = fixture({elements, traits: {initiative: level}});
        const times = [];
        for (let s = 0; s < 3 * 3600; s++) {
            if (tick()) times.push(s);
            if (s % 600 === 0) profile({initiative: level, curiosity: s % 1200 ? 0 : 1});
        }
        const {minutes, attempts} = initiativePacing(level);
        assert.ok(times.length >= 3 * attempts - 1, `level ${level}: ${times.length}`);
        times.forEach((time, i) => {
            if (i) assert.ok(time - times[i - 1] >= minutes * 60);
            assert.ok(times.filter(other => other > time - 3600 && other <= time).length <= attempts);
        });
    }
});

test('the same kind never comes twice in a row; ruins count as castles', async () => {
    const {run, rows} = fixture({elements: [castle('Burg A'), castle('Burg B', 30, 30), thing({historic: 'ruins', name: 'Ruine C'}, -30, 30)]});
    assert.equal((await run(900)).length, 1);
    rows.elements = [...rows.elements, thing({aeroway: 'aerodrome', name: 'Testfeld'}, 60, 0)];
    assert.equal((await run(200))[0].facts.art, 'Flugplatz');
    assert.ok(['Burg oder Schloss', 'Ruine'].includes((await run(400))[0].facts.art));
});

test('interests count double and curiosity moves the threshold and the share of questions', async () => {
    assert.deepEqual([0, 5, 10].map(thresholdFor), [90, 65, 40]);
    assert.equal(questionShare(0), 0);
    assert.ok(questionShare(10) > questionShare(5));
    // Weit am Rand der Reichweite: ohne Interesse reicht die Verweildauer nicht so schnell.
    const first = async options => { const f = fixture({elements: [castle('Rand', 0, 1500)], ...options}); for (let s = 0; s < 600; s++) { if (f.tick()) return s; if (s % 3 === 0) await settle(); } return Infinity; };
    const plain = await first({traits: {curiosity: 0}}), keen = await first({traits: {curiosity: 0}, interests: ['Burgen']}), curious = await first({traits: {curiosity: 10}});
    assert.ok(keen <= plain && curious <= plain, `${plain} ${keen} ${curious}`);
    const pair = [castle('Burg'), thing({aeroway: 'aerodrome', name: 'Feld'}, 0, 0)];
    assert.equal((await fixture({elements: pair, interests: ['Luftfahrt']}).run(200))[0].facts.name, 'Feld');
    assert.equal((await fixture({elements: pair, interests: ['Geschichte']}).run(200))[0].facts.name, 'Burg');
});

test('questions: none at curiosity 0, some at 5, most at 10', async () => {
    const kinds = [{historic: 'castle'}, {aeroway: 'aerodrome'}];
    const elements = Array.from({length: 40}, (_, i) => thing({...kinds[i % 2], name: `Objekt ${i}`}, 30 * (i % 5), 30 * (i % 3)));
    const share = async curiosity => { const events = await fixture({elements, traits: {curiosity}}).run(2 * 3600); return events.filter(e => e.question).length / events.length; };
    const [none, some, most] = [await share(0), await share(5), await share(10)];
    assert.equal(none, 0);
    assert.ok(some >= 0.2 && some <= 0.4, String(some));
    assert.ok(most >= 0.55 && most <= 0.75, String(most));
});

test('what the pilot just asked about is dropped, by view and by lookup', async () => {
    const looked = fixture();
    looked.tick();
    await looked.box.run({name: 'rausschauen', args: {richtung: 'links'}});
    assert.deepEqual(await looked.run(300), []);
    const knowledge = {lookup: async () => ({status: 'ok', title: 'Testburg', text: 'Eine alte Burg.', language: 'de'})};
    const asked = fixture({placeKnowledge: knowledge});
    asked.tick();
    await asked.box.run({name: 'nachschlagen', args: {ziel: 'Testburg'}});
    assert.deepEqual(await asked.run(300), []);
});

test('the short description comes from place knowledge if ready; the number works for nachschlagen', async () => {
    const lookups = [];
    const placeKnowledge = {lookup: async q => { lookups.push(q); return {status: 'ok', title: 'Testburg', text: 'Die Testburg ist eine Burg aus dem 12. Jahrhundert.', language: 'de', at: {lat: 48, lon: 8}}; }};
    const {run, box} = fixture({placeKnowledge});
    const [event] = await run(200);
    assert.equal(event.facts.beschreibung, 'Die Testburg ist eine Burg aus dem 12. Jahrhundert.');
    assert.equal(lookups.length, 1);
    assert.doesNotMatch(box.promptLines().join('\n'), /Testburg/, 'not seen before it is spoken');
    box.heard(event);
    box.done(event);
    const line = box.promptLines().find(l => /Zuletzt draußen gesehen/.test(l));
    const number = line.match(/"nummer":"(o\d+)","name":"Testburg"/)[1];
    assert.equal((await box.run({name: 'nachschlagen', args: {ziel: number}})).response.nachgeschlagen.name, 'Testburg');
    assert.equal(lookups.length, 1, 'already loaded');
});

test('a slow or failing lookup never holds the remark back for long', async () => {
    const slow = await fixture({placeKnowledge: {lookup: () => new Promise(() => {})}}).run(200);
    assert.equal(slow.length, 1);
    assert.equal(slow[0].facts.beschreibung, undefined);
    assert.equal((await fixture({placeKnowledge: {lookup: async () => { throw Error('net'); }}}).run(200)).length, 1);
});

test('a pond without an article is no occasion, a hill waits; an object with an article goes first', async () => {
    const placeKnowledge = {lookup: async ({name}) => (name === 'Großer See' ? {status: 'ok', title: name, text: 'Ein bekannter See.', language: 'de', at: {lat: 48, lon: 8}} : {status: 'none'})};
    const pond = thing({natural: 'water', name: 'Teich'}, 0, 0), lake = thing({natural: 'water', name: 'Großer See'}, 0, 300);
    assert.equal((await fixture({elements: [pond, lake], placeKnowledge}).run(170))[0].facts.name, 'Großer See');
    assert.deepEqual(await fixture({elements: [pond], placeKnowledge}).run(400), []);
    const alone = fixture({elements: [thing({natural: 'peak', name: 'Kuppe'}, 0, 0)], placeKnowledge});
    assert.deepEqual(await alone.run(170), []);
    assert.equal((await alone.run(60)).length, 1);
});

test('an article without a position is not taken for the object seen', async () => {
    const placeKnowledge = {lookup: async () => ({status: 'ok', title: 'Testburg', text: 'Ein Motiv im Märchen.', language: 'de'})};
    assert.equal((await fixture({placeKnowledge}).run(200))[0].facts.beschreibung, undefined);
});

test('places of worship are named by their religion; the field of departure is no discovery', async () => {
    const word = async religion => (await fixture({elements: [thing({amenity: 'place_of_worship', name: 'Haus', religion}, 0, 0)]}).run(200))[0].facts.art;
    assert.deepEqual([await word('christian'), await word('muslim'), await word('other')], ['Kirche', 'Moschee', 'Gotteshaus']);
    const home = fixture({elements: [thing({aeroway: 'aerodrome', name: 'Heimat'}, 0, 0)]});
    await home.run(5, {onGround: true, aglFt: null, gsKts: 0});
    assert.deepEqual(await home.run(300), []);
});

test('fits: outdated once the object is passed or the flight is no longer steady', async () => {
    const {run, box, tick, reasons} = fixture();
    const [event] = await run(125);
    assert.equal(box.fits(event), true);
    tick(at(6000, 0));
    assert.equal(box.fits(event), false);
    tick({...at(1200, 0), hdg: 180});
    assert.equal(box.fits(event), false, 'now on the other side');
    tick();
    assert.equal(box.fits(event), true);
    for (let i = 0; i < 8; i++) tick({bankDeg: 30});
    assert.equal(box.fits(event), false, 'a sustained turn');
    assert.equal(reasons().at(-1), 'outdated');
});

test('a completed flight allows the object again, but not the pause', async () => {
    const {run, tick} = fixture();
    assert.equal((await run(150)).length, 1);
    tick({onGround: true, aglFt: null, gsKts: 0, completedFlight: {kind: 'landing'}});
    assert.deepEqual(await run(200), []);
    assert.equal((await run(200)).length, 1);
});

test('reminder and traffic come before a remark', async () => {
    const contacts = {count: 1, list: [{id: 'a', distNm: 1, clock: 2, altDiffFt: 0, onGround: false}]};
    const {run, box} = fixture();
    await run(100);
    await box.run({name: 'erinnern', args: {minuten: 1, worum: 'Tank'}});
    const events = await run(70, {traffic: () => contacts});
    assert.equal(events.find(e => e.kind === 'reminder')?.kind, 'reminder');
    assert.ok(events.filter(e => e.kind === 'remark').length <= 1);
});

// Zeitrafferflug über echte Karten (Lahr, Kinzigtal, Titisee, Freiburg, Colmar, Straßburg, Lahr), 80 min in Sekunden.
test('time-lapse flight with stored tiles: levels 0, 5 and 10', async () => {
    const counts = {};
    for (const level of [0, 5, 10]) {
        let t = 1_000_000, spent = 0, ticks = 0;
        const logs = [], events = [];
        const box = createCompanionToolbox({now: () => t, log: line => logs.push(line), createSurroundings: () => createStoredSurroundings()});
        box.setProfile({...maren, traits: {...maren.traits, initiative: level, curiosity: 5}});
        for (const p of track()) {
            t += 1000;
            const started = performance.now();
            const event = box.observe({observedAt: t, ...p, onGround: false, gsKts: 100, aglFt: 2500, bankDeg: 0, vsFpm: 0}, {available: true, silence: () => ''});
            spent += performance.now() - started; ticks++;
            if (event) { events.push({...event, at: t}); assert.equal(box.fits(event), true); box.heard(event); box.done(event); }
            await Promise.resolve();
        }
        counts[level] = events.length;
        const objects = events.filter(e => e.object);
        assert.equal(new Set(objects.map(e => e.facts.name)).size, objects.length, 'no object twice');
        objects.forEach((e, i) => i && assert.notEqual(e.facts.art, objects[i - 1].facts.art));
        assert.ok(logs.filter(l => /COMPANION_REMARK/.test(l)).length <= 60, 'no flood');
        // Mittelwert statt Einzelwert: Ein Aussetzer des Rechners sagt nichts über den Takt (gemessen etwa 0,05 ms).
        assert.ok(spent / ticks < 1, `${(spent / ticks).toFixed(2)} ms per tick`);
    }
    assert.equal(counts[0], 0);
    assert.ok(counts[5] >= 2 && counts[5] <= 4, JSON.stringify(counts));
    assert.ok(counts[10] >= 7 && counts[10] <= 12, JSON.stringify(counts));
});

// ---- Landschaftswechsel und Gesprächsanfang aus dem Gedächtnis (Umbauplan §23.14) ----
const memoryOf = (art = 'offen') => {
    const calls = {opener: 0, take: 0, told: 0}, state = {holds: true, text: 'wir nach Konstanz wollten'};
    return {calls, state, memory: {opener: () => { calls.opener++; return calls.take ? null : {id: 'L1', art, text: state.text, ago: 'vor 3 Tagen', generation: 1}; },
        holds: () => state.holds, take: () => { calls.take++; }, told: () => { calls.told++; }}};
};

test('memory: only after three empty minutes, once, open point as a question, checked again before speaking', async () => {
    for (const [art, question] of [['offen', true], ['gemeinsam', false]]) {
        const {memory, calls, state: entry} = memoryOf(art);
        const {run, box, logs} = fixture({elements: [], memory});
        assert.deepEqual(await run(175), []);
        const [event] = await run(20);
        assert.equal(event.kind, 'remark');
        assert.equal(event.question, question);
        assert.deepEqual(event.facts, {eintrag: 'wir nach Konstanz wollten', gemerkt: 'vor 3 Tagen'});
        assert.equal(box.fits(event), true);
        entry.holds = false;
        assert.equal(box.fits(event), false, 'forgotten while the sentence is in the making');
        assert.equal(calls.told, 0);
        box.heard(event);
        assert.deepEqual([calls.take, calls.told], [1, 1]);
        assert.deepEqual(await run(900), [], 'one per session');
        assert.ok(logs.some(l => l.includes(`kind=${art === 'offen' ? 'memory_open' : 'memory_shared'} reason=${question ? 'question' : 'remark'}`)));
        assert.doesNotMatch(logs.join('\n'), /Konstanz/);
    }
});

test('memory: an object outside goes first, a closed pause does not count as empty, level 0 never asks', async () => {
    const busy = memoryOf(), first = fixture({memory: busy.memory});
    assert.ok((await first.run(125))[0].object);
    first.rows.elements = [];
    // Takt wieder frei nach 5 min, danach drei leere Minuten.
    assert.deepEqual(await first.run(300 + 100), []);
    assert.ok((await first.run(120))[0].memory);
    const off = memoryOf(), none = fixture({elements: [], memory: off.memory, traits: {initiative: 0}});
    assert.deepEqual(await none.run(600), []);
    assert.equal(off.calls.opener, 0);
});

const shares = (name, value = 0.8) => ({wood: 0, open: 0, rock: 0, city: 0, water: 0, [name]: value});
function sceneryFixture(options = {}) {
    const land = {around: {shares: shares('wood'), borders: []}, loads: 0};
    const rows = {elements: options.elements || []};
    const run = fixture({...options, createSurroundings: () => ({update: async () => {}, readyElements: () => ({elements: rows.elements, partial: false}),
        loadAreas: async () => { land.loads++; }, areasAround: () => land.around, lookup: async () => ({status: 'ok', features: []})})});
    return {...run, land, rows};
}

test('landscape: reported from the areas, goes before objects, obeys silence, outdated once the class is gone', async () => {
    const {run, land, rows, box, state, reasons} = sceneryFixture();
    assert.deepEqual(await run(480), []);
    land.around = {shares: shares('city'), borders: [], nameFor: kind => (kind === 'city' ? 'Teststadt' : '')};
    await run(30);
    state.silence = () => 'talking';
    rows.elements = [castle()];
    assert.deepEqual(await run(60), []);
    assert.ok(reasons().includes('talking'));
    state.silence = () => '';
    const [event] = await run(10);
    assert.deepEqual(event.facts, {landschaft: 'unter uns ist jetzt eine Stadt, davor war lange wenig Bebauung', name: 'Teststadt'});
    assert.equal(event.question, false);
    assert.equal(box.fits(event), true);
    box.heard(event);
    land.around = {shares: shares('water'), borders: []};
    await run(130);
    assert.equal(box.fits(event), false);
});

test('landscape: far tiles are requested only from twelve minutes before the pause ends', async () => {
    const {run, land, rows} = sceneryFixture({elements: [castle()], traits: {initiative: 5}});
    assert.equal((await run(100)).length, 1);
    rows.elements = [];
    await run(30);
    const after = land.loads;
    await run(2 * 60);
    assert.equal(land.loads, after, 'pause of 16 min: quiet in between');
    await run(4 * 60);
    assert.ok(land.loads > after);
});

// Beide Strecken (Rundflug wie oben; Stuttgart, Schönbuch, Bodensee, Schweizer Grenze, Säntis), jede Bemerkung mit Minute.
async function lapse(route, level, {scenery, memory, state = {}} = {}) {
    let t = 1_000_000, first = true, spent = 0, ticks = 0;
    const events = [], logs = [];
    const opener = {opener: () => (first ? {id: 'L1', art: 'offen', text: 'wir nach Konstanz wollten', ago: 'vor 3 Tagen', generation: 1} : null),
        holds: () => true, take: () => { first = false; }, told() {}};
    const box = createCompanionToolbox({now: () => t, log: line => logs.push(line), memory: memory ? opener : null, createSurroundings: () => {
        const {areasAround, loadAreas, ...rest} = createStoredSurroundings();
        return scenery ? {...rest, areasAround, loadAreas} : rest;
    }});
    box.setProfile({...maren, traits: {...maren.traits, initiative: level, curiosity: 5}});
    for (const {groundFt = 800, ...p} of track(route)) {
        t += 1000;
        const started = performance.now();
        const event = box.observe({observedAt: t, ...p, onGround: false, gsKts: 100, altFt: groundFt + 2500, aglFt: 2500, bankDeg: 0, vsFpm: 0, ...state.fields?.(ticks)},
            {available: true, silence: () => ''});
        spent += performance.now() - started; ticks++;
        if (event) { events.push({...event, at: t}); assert.equal(box.fits(event), true); box.heard(event); box.done(event); }
        await Promise.resolve();
    }
    return {events, logs, ms: spent / ticks};
}

test('time-lapse with landscape and memory: never more remarks per hour than the table, only other occasions', async () => {
    for (const route of [undefined, SCENERY_ROUTE]) for (const level of [0, 5, 10]) {
        const before = await lapse(route, level), after = await lapse(route, level, {scenery: true, memory: true});
        const {minutes, attempts} = initiativePacing(level), times = after.events.map(e => e.at);
        times.forEach((time, i) => {
            if (i) assert.ok(time - times[i - 1] >= minutes * 60000, 'pause kept');
            assert.ok(times.filter(other => other > time - 3600000 && other <= time).length <= attempts, 'hourly limit kept');
        });
        if (!level) assert.deepEqual([...before.events, ...after.events], []);
        // Rundflug mit Objekten: gleich viele Bemerkungen, einige davon mit neuem Anlass.
        else if (!route) assert.equal(after.events.length, before.events.length, `level ${level}`);
        assert.ok(after.ms < 1, `${after.ms.toFixed(2)} ms per tick`);
        assert.doesNotMatch(after.logs.join('\n'), /Konstanz/);
        if (level === 10) {
            const texts = after.events.map(e => e.facts.landschaft || e.facts.grenze).filter(Boolean);
            assert.deepEqual(texts, route ? ['unter uns ist jetzt ein großes Waldgebiet, davor war lange viel weniger Wald',
                'unter uns ist jetzt viel Wasser, davor war lange fast nur Land', 'wir haben die Landesgrenze überflogen, jetzt sind wir in der Schweiz',
                'unter uns ist jetzt Gebirge, davor war es lange flacher'] : ['unter uns ist jetzt eine Stadt, davor war lange wenig Bebauung', 'wir haben die Landesgrenze überflogen, jetzt sind wir in Frankreich']);
            assert.equal(after.events.filter(e => e.memory).length, 1);
        }
    }
});

test('time-lapse: slew over the lake and a sim pause leave no wrong landscape', async () => {
    // Slew ab Minute 40 (über dem See) bis 58: kein Gebirge nach Wasser, keine Grenze.
    const slew = await lapse(SCENERY_ROUTE, 10, {scenery: true, state: {fields: s => ({slewActive: s > 40 * 60 && s < 58 * 60})}});
    assert.deepEqual(slew.events.map(e => e.facts.landschaft || e.facts.grenze), ['unter uns ist jetzt ein großes Waldgebiet, davor war lange viel weniger Wald']);
    const paused = await lapse(SCENERY_ROUTE, 10, {scenery: true, state: {fields: () => ({simPaused: true})}});
    assert.deepEqual(paused.events, []);
});
