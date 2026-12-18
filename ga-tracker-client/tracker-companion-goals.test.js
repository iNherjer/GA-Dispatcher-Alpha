'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createGoalStore, parseCsv} = require('./tracker-companion-goals');

const E = q => `http://www.wikidata.org/entity/${q}`;
const csv = rows => 'item,links,coord,class,area\n' + rows.map(([q, links, lon, lat, cls, area = '']) => `${E(q)},${links},Point(${lon} ${lat}),${E(cls)},${area}`).join('\n');
// Freiburg 48.0/7.85; Ziele in echten Abständen.
const ROWS = [
    ['Q1', 48, 8.615, 47.677, 'Q34038'],   // Rheinfall, ~36 NM SO
    ['Q2', 39, 8.004, 47.874, 'Q8502'],    // Feldberg, ~9 NM
    ['Q3', 28, 7.853, 47.995, 'Q16970'],   // Münster, < 5 NM: zu nah
    ['Q4', 27, 7.344, 48.249, 'Q23413'],   // Hohkönigsburg, ~25 NM NW
    ['Q4', 27, 7.344, 48.249, 'Q751876'],  // zweite Klasse desselben Objekts
    ['Q5', 21, 8.15, 47.896, 'Q23397'],    // Titisee
    ['Q6', 19, 8.18, 47.818, 'Q23397'],    // Schluchsee
    ['Q7', 30, 10.0, 53.5, 'Q23413'],      // weit weg
    ['Q8', 50, 7.9, 48.2, 'Q5'],           // unbekannte Klasse (Mensch)
    ['Q9', 170, 7.6, 48.1, 'Q23442', 2.09e11], // riesige Insel (Fläche)
    ['Q10', 43, 7.6, 48.3, 'Q33506'],      // Schloss mit Museum: Bauart gewinnt
    ['Q10', 43, 7.6, 48.3, 'Q751876']
];
const LABELS = {Q1: 'Rheinfall', Q2: 'Feldberg', Q3: 'Freiburger Münster', Q4: 'Hohkönigsburg', Q5: 'Titisee', Q6: 'Schluchsee', Q7: 'Fern'};

function fake({fail = false, delayMs = 0} = {}) {
    const calls = [];
    const fetchRemote = async (url, init) => {
        calls.push(url);
        if (delayMs) await new Promise(resolve => setTimeout(resolve, delayMs));
        if (fail) return {ok: false, status: 429};
        if (url.startsWith('https://query.wikidata.org/')) {
            assert.equal(init.headers.Accept, 'text/csv');
            return {ok: true, text: async () => csv(ROWS)};
        }
        const ids = new URL(url).searchParams.get('ids').split('|');
        return {ok: true, json: async () => ({entities: Object.fromEntries(ids.map(q => [q, {labels: LABELS[q] ? {de: {value: LABELS[q]}} : {}}]))})};
    };
    return {fetchRemote, calls};
}

test('parseCsv keeps known classes only and merges classes of one item', () => {
    const items = parseCsv(csv(ROWS));
    assert.equal(items.find(i => i.qid === 'Q8'), undefined);
    assert.deepEqual(items.find(i => i.qid === 'Q4').arts, ['burg', 'schloss']);
    assert.deepEqual(items.find(i => i.qid === 'Q10').arts, ['schloss', 'museum']);
    assert.equal(items.find(i => i.qid === 'Q9'), undefined, 'too large an area');
    assert.equal(items.length, 8);
});

test('suggest: mixed list by importance, one per kind, within 5..60 NM, with clock direction', async () => {
    const {fetchRemote} = fake();
    const store = createGoalStore({fetchRemote});
    // Without airports and planned trips: a sight and a further place of another kind.
    const result = await store.suggest({lat: 48.0, lon: 7.85, hdg: 0});
    assert.deepEqual(result.ziele.map(z => z.name), ['Rheinfall', 'Feldberg']);
    assert.ok(result.ziele.every(z => z.entfernung_nm >= 5 && z.entfernung_nm <= 60));
    assert.equal(result.ziele[0].nummer, 'z1');
    assert.equal(result.ziele[0].kennung_wikidata, 'Q1');
    const next = await store.suggest({lat: 48.0, lon: 7.85, hdg: 0});
    assert.deepEqual(next.ziele.map(z => z.name), ['Hohkönigsburg', 'Titisee'], 'asked again: others first');
    assert.ok(next.ziele[0].uhr >= 10, 'Hohkönigsburg liegt links voraus');
    assert.equal(store.get('z3').name, 'Hohkönigsburg');
    assert.equal(store.offeredNamed('hohkonigsburg').id, 'z3');
    assert.equal(store.offeredNamed('Hohkönig'), null, 'whole name only');
    assert.ok(Number.isFinite(store.get('z3').lat));
});

test('mixed suggestion (field test v732): one sight, one airfield preferring food nearby, one planned trip', async () => {
    const {fetchRemote} = fake();
    const fields = [
        {code: 'EDTF', label: 'Freiburg', lat: 48.02, lon: 7.83, category: 'ga'},          // < 5 NM: too close
        {code: 'EDTL', label: 'Lahr', lat: 48.37, lon: 7.83, category: 'ga'},
        {code: 'EDSI', label: 'Binningen', lat: 47.79, lon: 8.92, category: 'ga'},
        {code: 'EDTZ', label: 'Konstanz', lat: 47.68, lon: 9.14, category: 'ga'},
        {code: 'EDXX', label: 'Militär', lat: 48.2, lon: 8.0, category: 'ga', aipType: 5}];
    const airports = async () => ({nearby: () => fields});
    const logs = [];
    const store = createGoalStore({fetchRemote, airports, log: line => logs.push(line)});
    const asked = [];
    const dining = {near: async place => { asked.push(place.name); return place.name === 'Binningen'
        ? {status: 'ok', list: [{name: 'Fliegerstüble', art: 'Restaurant', entfernung_m: 150}]} : {status: 'leer', list: []}; }};
    const planned = [{icao: 'EDTZ', name: 'Konstanz', lat: 47.68, lon: 9.14}];
    const result = await store.suggest({lat: 48.0, lon: 7.85, hdg: 0}, {planned, dining});
    assert.deepEqual(result.ziele.map(z => [z.name, z.art]), [['Rheinfall', 'wasserfall'], ['Binningen', 'flugplatz'], ['Konstanz', 'ausflug']]);
    assert.equal(result.ziele[1].einkehr, 'Fliegerstüble (Restaurant, 150 m)');
    assert.equal(result.ziele[2].kennung, 'EDTZ');
    assert.ok(asked.includes('Lahr') && !asked.includes('Freiburg'), 'food is checked only at fitting fields');
    assert.ok(logs.some(line => /goals_mix dining_checked=3 dining_hit=2/.test(line)));
    // No food anywhere and no planned trip: the best field and a further sight.
    const plain = createGoalStore({fetchRemote, airports});
    const other = await plain.suggest({lat: 48.0, lon: 7.85, hdg: 0}, {dining: {near: async () => ({status: 'leer', list: []})}});
    assert.deepEqual(other.ziele.map(z => z.art), ['wasserfall', 'flugplatz', 'berg']);
    assert.equal(other.ziele[1].name, 'Lahr');
    assert.equal(other.ziele[1].einkehr, undefined);
});

test('suggest: asked kind and direction filter; repeated asking brings the next ones first', async () => {
    const {fetchRemote} = fake();
    const store = createGoalStore({fetchRemote});
    const lakes = await store.suggest({lat: 48.0, lon: 7.85, hdg: 90}, {art: 'see', limit: 1});
    assert.deepEqual(lakes.ziele.map(z => z.name), ['Titisee']);
    const again = await store.suggest({lat: 48.0, lon: 7.85, hdg: 90}, {art: 'see', limit: 1});
    assert.deepEqual(again.ziele.map(z => z.name), ['Schluchsee'], 'already said moves back');
    assert.equal(again.ziele[0].nummer, 'z2');
    const ahead = await store.suggest({lat: 48.0, lon: 7.85, hdg: 300}, {richtung: 'voraus'});
    assert.deepEqual(ahead.ziele.map(z => z.name), ['Hohkönigsburg']);
    const same = await store.suggest({lat: 48.0, lon: 7.85, hdg: 300}, {richtung: 'voraus'});
    assert.equal(same.ziele[0].nummer, ahead.ziele[0].nummer, 'same goal keeps its number');
});

test('without heading the direction is a compass word', async () => {
    const store = createGoalStore({fetchRemote: fake().fetchRemote});
    const result = await store.suggest({lat: 48.0, lon: 7.85}, {art: 'wasserfall'});
    assert.equal(result.ziele[0].himmelsrichtung, 'Südosten');
    assert.equal(result.ziele[0].uhr, undefined);
});

test('airfields only on request, from the catalog, GA and not limited', async () => {
    const rows = [{code: 'EDTF', label: 'Freiburg', lat: 48.0225, lon: 7.8325, category: 'ga'},
        {code: 'DE-0042', label: 'UL-Gelände', lat: 47.96, lon: 7.98, category: 'ga'},
        {code: 'EDTX', label: 'Schwäbisch Hall', lat: 47.98, lon: 8.2, category: 'ga'},
        {code: 'EDTP', label: 'Privat', lat: 47.9, lon: 8.1, category: 'ga', limited: true},
        {code: 'LFSB', label: 'Basel', lat: 47.59, lon: 7.53, category: 'traffic', aipType: 3},
        {code: 'EDTL', label: 'Lahr', lat: 48.369, lon: 7.828, category: 'traffic', aipType: 9}];
    const airports = async () => ({nearby: () => rows});
    const {fetchRemote, calls} = fake();
    const store = createGoalStore({fetchRemote, airports});
    const result = await store.suggest({lat: 48.0, lon: 7.85, hdg: 0}, {art: 'flugplatz'});
    assert.deepEqual(result.ziele.map(z => z.kennung), ['EDTX', 'EDTL', 'DE-0042'], 'ICAO first; EDTF too near, private and international fields left out');
    assert.equal(calls.length, 0, 'no Wikidata request for airfields');
});

test('loading is shared, failures back off, a slow load reports loading', async () => {
    const slow = fake({delayMs: 60});
    const store = createGoalStore({fetchRemote: slow.fetchRemote});
    const first = await store.suggest({lat: 48.0, lon: 7.85}, {waitMs: 10});
    assert.equal(first.status, 'lädt');
    store.observe({lat: 48.0, lon: 7.85});
    await new Promise(resolve => setTimeout(resolve, 200));
    assert.equal(slow.calls.filter(u => u.includes('sparql')).length, 1, 'one query only');
    assert.ok(store.ready());

    let t = 0;
    const bad = fake({fail: true});
    const failing = createGoalStore({fetchRemote: bad.fetchRemote, now: () => t});
    assert.equal((await failing.suggest({lat: 48.0, lon: 7.85})).status, 'nicht_verfügbar');
    failing.observe({lat: 48.0, lon: 7.85});
    assert.equal(bad.calls.length, 1, 'no retry right after a failure');
    t = 3 * 60000;
    await failing.refresh({lat: 48.0, lon: 7.85});
    assert.equal(bad.calls.length, 2);
    const radius = url => /wikibase:radius "(\d+)"/.exec(new URL(url).searchParams.get('query'))[1];
    assert.equal(radius(bad.calls[0]), '148');
    assert.equal(radius(bad.calls[1]), '111', 'after a failure only 60 NM');
    assert.match(new URL(bad.calls[0]).searchParams.get('query'), /Point\(7\.7500 48\.0000\)/, 'center on the 0.25° grid');
});

test('moving far reloads around the new position; reset forgets numbers', async () => {
    const {fetchRemote, calls} = fake();
    const store = createGoalStore({fetchRemote});
    await store.suggest({lat: 48.0, lon: 7.85});
    await store.refresh({lat: 48.1, lon: 7.9});
    assert.equal(calls.filter(u => u.includes('sparql')).length, 1, 'small move keeps the store');
    await store.refresh({lat: 48.6, lon: 7.9});
    assert.equal(calls.filter(u => u.includes('sparql')).length, 2);
    store.reset();
    assert.equal(store.get('z1'), null);
});
