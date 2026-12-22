'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createGoalHistory, HOLD_MS, MAX} = require('./tracker-companion-goal-history');
const {createGoalStore} = require('./tracker-companion-goals');
const {createCompanionToolbox} = require('./tracker-companion-toolbox');

const DAY = 24 * 60 * 60 * 1000;
const START = Date.UTC(2026, 11, 22);
const HERE = {lat: 48.0, lon: 7.85, hdg: 0};
const profile = (id, extra = {}) => ({id, fileMemory: false, interests: [], traits: {adventure: 5}, ...extra});
const E = q => `http://www.wikidata.org/entity/${q}`;
const ROWS = [
    ['Q1', 48, 8.615, 47.677, 'Q34038', 'Rheinfall'],      // ~36 NM
    ['Q2', 39, 8.004, 47.874, 'Q8502', 'Feldberg'],        // ~10 NM
    ['Q4', 27, 7.344, 48.249, 'Q23413', 'Hohkönigsburg'],  // ~25 NM
    ['Q5', 21, 8.15, 47.896, 'Q23397', 'Titisee'],         // ~13 NM
    ['Q6', 9, 8.95, 48.35, 'Q23413', 'Ferne Burg']         // ~49 NM
];
const FIELDS = [
    {code: 'EDTL', label: 'Lahr', lat: 48.37, lon: 7.83, category: 'ga'},
    {code: 'EDSI', label: 'Binningen', lat: 47.79, lon: 8.92, category: 'ga'}];

function wikidata(rows = ROWS) {
    return async url => url.includes('sparql')
        ? {ok: true, text: async () => 'item,links,coord,class,area\n' + rows.map(([q, links, lon, lat, cls]) => `${E(q)},${links},Point(${lon} ${lat}),${E(cls)},`).join('\n')}
        : {ok: true, json: async () => ({entities: Object.fromEntries(rows.map(row => [row[0], {labels: {de: {value: row[5]}}}]))})};
}
function setup(t, {directory = fs.mkdtempSync(path.join(os.tmpdir(), 'goal-history-')), rows, airports = null} = {}) {
    t.after(() => fs.rmSync(directory, {recursive: true, force: true}));
    const state = {now: START}, logs = [];
    const start = () => {
        const history = createGoalHistory({pilotId: 'pilot', directory, now: () => state.now, log: line => logs.push(line)});
        return {history, store: createGoalStore({fetchRemote: wikidata(rows), airports, history, now: () => state.now})};
    };
    const files = () => (fs.existsSync(directory) ? fs.readdirSync(directory) : []);
    return {directory, state, logs, start, files, file: () => path.join(directory, files().find(name => name.endsWith('.goals.json')))};
}
const names = result => result.ziele.map(goal => goal.name);
const plan = [{icao: 'EDTZ', name: 'Konstanz', lat: 47.68, lon: 9.14}];

test('no history, no interests and middle adventure keep the order of a store without persona', async t => {
    const airports = async () => ({nearby: () => FIELDS});
    const plain = createGoalStore({fetchRemote: wikidata(), airports});
    for (const options of [{limit: 9}, {art: 'burg', limit: 9}, {art: 'flugplatz', limit: 9}, {planned: plan}]) {
        plain.reset();
        const fresh = setup(t, {airports}).start().store;
        fresh.setProfile(profile('a', {interests: ['Reisen', 'Persönliche Gespräche', 'Burgenland']}));
        assert.deepEqual(await fresh.suggest(HERE, options), await plain.suggest(HERE, options));
    }
});

test('a suggestion stays back after a restart, fades over 14 days and then returns', async t => {
    const ctx = setup(t);
    const mine = profile('a', {fileMemory: true});
    let run = ctx.start();
    run.store.setProfile(mine);
    assert.deepEqual(names(await run.store.suggest(HERE, {limit: 1})), ['Rheinfall']);
    await run.history.ready();

    ctx.state.now += DAY;
    run = ctx.start();
    run.store.setProfile(mine);
    assert.deepEqual(names(await run.store.suggest(HERE, {limit: 1})), ['Feldberg'], 'restart does not forget');
    await run.history.ready();
    assert.ok(run.history.held('Q1') < run.history.held('Q2'), 'older suggestions are less held back');
    assert.ok(Math.abs(run.history.held('Q1') - 13 / 14) < 1e-9);

    ctx.state.now = START + HOLD_MS;
    assert.equal(run.history.held('Q1'), 0);
    run.store.reset();
    assert.deepEqual(names(await run.store.suggest(HERE, {limit: 1})), ['Rheinfall']);
    assert.ok(!ctx.logs.some(line => /Q\d|Rheinfall|Feldberg/.test(line)), 'neither names nor ids in the log');
});

test('an empty surrounding brings held goals back, the oldest first', async t => {
    const ctx = setup(t, {rows: ROWS.slice(0, 2)});
    const {store} = ctx.start();
    store.setProfile(profile('a'));
    const seen = [];
    for (let flight = 0; flight < 4; flight++) {
        seen.push(...names(await store.suggest(HERE, {limit: 1})));
        store.reset();
        ctx.state.now += 2 * DAY;
    }
    assert.deepEqual(seen, ['Rheinfall', 'Feldberg', 'Rheinfall', 'Feldberg']);
});

test('each profile has its own history; without file memory it lives in RAM only', async t => {
    const ctx = setup(t);
    const {store, history} = ctx.start();
    const first = async value => { store.reset(); store.setProfile(value); return names(await store.suggest(HERE, {limit: 1}))[0]; };
    assert.equal(await first(profile('a')), 'Rheinfall');
    assert.equal(await first(profile('b', {fileMemory: true})), 'Rheinfall', 'other profile starts fresh');
    assert.equal(await first(profile('a')), 'Feldberg', 'RAM history survives the switch');
    assert.equal(await first(profile('b', {fileMemory: true})), 'Feldberg');
    // Same profile, other slider values: nothing is lost.
    assert.equal(await first(profile('b', {fileMemory: true, traits: {adventure: 6}})), 'Hohkönigsburg');
    await history.ready();
    assert.deepEqual(ctx.files().map(name => name.split('-')[0]), ['b'], 'one file, only for the profile with file memory');
    // Switching the file on keeps what was known; off again keeps it in RAM and leaves the file alone.
    assert.equal(await first(profile('a', {fileMemory: true})), 'Hohkönigsburg');
    await history.ready();
    assert.equal(ctx.files().length, 2);
    const before = ctx.files().map(name => fs.readFileSync(path.join(ctx.directory, name), 'utf8'));
    assert.equal(await first(profile('a')), 'Titisee');
    await history.ready();
    assert.deepEqual(ctx.files().map(name => fs.readFileSync(path.join(ctx.directory, name), 'utf8')), before);
});

test('an unreadable file is never overwritten, a deleted one is forgotten', async t => {
    const ctx = setup(t);
    const mine = profile('a', {fileMemory: true});
    const {store, history} = ctx.start();
    store.setProfile(mine);
    await store.suggest(HERE, {limit: 1});
    await history.ready();
    fs.writeFileSync(ctx.file(), '{ kaputt');
    store.reset();
    assert.deepEqual(names(await store.suggest(HERE, {limit: 1})), ['Feldberg']);
    await history.ready();
    assert.equal(fs.readFileSync(ctx.file(), 'utf8'), '{ kaputt');
    assert.equal(history.held('Q2'), 1, 'RAM goes on');
    const again = ctx.start();
    again.store.setProfile(mine);
    assert.deepEqual(names(await again.store.suggest(HERE, {limit: 1})), ['Rheinfall']);
    await again.history.ready();
    assert.equal(fs.readFileSync(ctx.file(), 'utf8'), '{ kaputt');

    fs.unlinkSync(ctx.file());
    history.offered([{key: 'Q4', art: 'burg'}]);
    await history.ready();
    assert.deepEqual(JSON.parse(fs.readFileSync(ctx.file(), 'utf8')).goals.map(row => row.key), ['Q4']);
});

test('the file is bounded and a wrong clock does not hold a goal forever', async t => {
    const ctx = setup(t);
    const {history} = ctx.start();
    history.setProfile(profile('a', {fileMemory: true}));
    history.offered(Array.from({length: MAX + 40}, (_, i) => ({key: `Q${i + 1}`, art: 'see'})));
    await history.ready();
    const saved = JSON.parse(fs.readFileSync(ctx.file(), 'utf8'));
    assert.equal(saved.goals.length, MAX);
    fs.writeFileSync(ctx.file(), JSON.stringify({...saved, goals: [{key: 'Q1', art: 'see', at: START + 900 * DAY, accepted: false}]}));
    const next = ctx.start().history;
    next.setProfile(profile('a', {fileMemory: true}));
    await next.ready();
    assert.equal(next.held('Q1'), 1);
    ctx.state.now += HOLD_MS;
    assert.equal(next.held('Q1'), 0);
});

test('interests count only as a whole entry', async t => {
    const top = async interests => {
        const {store} = setup(t).start();
        store.setProfile(profile('a', {interests}));
        return names(await store.suggest(HERE, {limit: 1}))[0];
    };
    assert.equal(await top([' geschichte ']), 'Hohkönigsburg');
    assert.equal(await top(['Geschichte erzählen']), 'Rheinfall');
});

test('adventure: low prefers near and known goals, high also far and lesser known ones', async t => {
    const order = async adventure => {
        const {store} = setup(t).start();
        store.setProfile(profile('a', {traits: {adventure}}));
        return names(await store.suggest(HERE, {art: 'burg', limit: 2})).concat(names(await store.suggest(HERE, {limit: 1})));
    };
    assert.deepEqual(await order(0), ['Hohkönigsburg', 'Ferne Burg', 'Feldberg']);
    assert.deepEqual(await order(5), ['Hohkönigsburg', 'Ferne Burg', 'Rheinfall']);
    const near = [['Q1', 12, 8.004, 47.874, 'Q23413', 'Nahe Burg'], ['Q2', 9, 8.95, 48.35, 'Q23413', 'Ferne Burg']];
    for (const [adventure, expected] of [[0, 'Nahe Burg'], [5, 'Nahe Burg'], [10, 'Ferne Burg']]) {
        const {store} = setup(t, {rows: near}).start();
        store.setProfile(profile('a', {traits: {adventure}}));
        assert.deepEqual(names(await store.suggest(HERE, {limit: 1})), [expected]);
    }
});

test('an accepted suggestion gives its kind a small bonus, planned trips and own wishes leave no trace', async t => {
    const airports = async () => ({nearby: () => FIELDS});
    const {store, history} = setup(t, {airports, rows: [...ROWS, ['Q7', 26, 7.5, 48.3, 'Q16970', 'Kirche']]}).start();
    store.setProfile(profile('a'));
    const mixed = await store.suggest(HERE, {planned: plan});
    assert.deepEqual(mixed.ziele.map(goal => goal.art), ['wasserfall', 'flugplatz', 'ausflug']);
    assert.equal(history.held('EDTZ'), 0, 'planned trip is not held back');
    for (const goal of [{icao: 'EDTZ'}, {qid: 'Q4'}, {name: 'Feldberg'}]) store.accepted(goal);
    assert.deepEqual([...history.acceptedArts()], [], 'trip, never offered and unknown goals do not count');
    store.accepted({qid: 'Q1'});
    assert.deepEqual([...history.acceptedArts()], ['wasserfall']);
    history.offered([{key: 'Q99', art: 'kirche'}]);
    history.accepted('Q99');
    history.offered([{key: 'Q2', art: 'berg'}]);
    store.reset();
    assert.deepEqual(names(await store.suggest(HERE, {limit: 1})), ['Kirche'], 'before the slightly better known castle');
    store.reset();
    assert.equal((await store.suggest(HERE, {planned: plan})).ziele[2].name, 'Konstanz', 'planned trip comes again');
});

test('dining does not pull a held airfield before a fresh one', async t => {
    const {store} = setup(t, {airports: async () => ({nearby: () => FIELDS})}).start();
    store.setProfile(profile('a'));
    const dining = {near: async place => place.name === 'Lahr' ? {status: 'ok', list: [{name: 'Gasthaus', art: 'Restaurant', entfernung_m: 100}]} : {status: 'leer', list: []}};
    assert.equal((await store.suggest(HERE, {dining})).ziele[1].name, 'Lahr');
    store.reset();
    assert.equal((await store.suggest(HERE, {dining})).ziele[1].name, 'Binningen');
});

test('toolbox: profile and file reach the goal store, a yes to a suggestion is remembered', async t => {
    const ctx = setup(t);
    const flightGoal = {get: () => null, set: async () => ({ok: true}), clear: async () => ({ok: true}), directTo: async () => ({ok: true}), routeActive: () => false};
    const box = createCompanionToolbox({pilotId: 'pilot', recallDirectory: ctx.directory, now: () => ctx.state.now, flightGoal, fetchRemote: wikidata(), dining: {near: async () => null}});
    box.setProfile(profile('a', {fileMemory: true, interests: ['Geschichte']}));
    box.observe({observedAt: START, ...HERE, onGround: false});
    const first = await box.run({name: 'ziel_vorschlagen', args: {}});
    assert.equal(first.response.ziele[0].name, 'Hohkönigsburg');
    const outcome = await box.run({name: 'ziel_setzen', args: {nummer: 'z1'}});
    await outcome.proposal.apply();
    for (let i = 0; i < 100 && !(ctx.files().length && /"accepted": true/.test(fs.readFileSync(ctx.file(), 'utf8'))); i++) await new Promise(resolve => setTimeout(resolve, 10));
    const saved = JSON.parse(fs.readFileSync(ctx.file(), 'utf8'));
    assert.deepEqual(saved.goals.filter(row => row.accepted).map(row => row.key), ['Q4']);
    assert.ok(!/Hohkönigsburg/.test(JSON.stringify(saved)));
    box.reset();
    assert.notEqual((await box.run({name: 'ziel_vorschlagen', args: {}})).response.ziele[0].name, 'Hohkönigsburg', 'history outlives the session');
});
