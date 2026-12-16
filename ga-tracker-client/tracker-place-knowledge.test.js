'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createPlaceKnowledge, pick, shorten} = require('./tracker-place-knowledge');

const page = (index, title, extract = `${title} ist ein Ort mit einer langen Geschichte und vielen schönen Ecken im Schwarzwald.`) => ({index, title, extract});

test('pick: same name first, the bracket that matches the map kind wins; otherwise name plus a kind word', () => {
    const pages = [page(1, 'Burg Hohenzollern'), page(2, 'Volksbank Hohenzollern-Balingen'), page(3, 'Hohenzollern (Berg)'), page(4, 'Hohenzollern (Adelsgeschlecht)')];
    assert.equal(pick(pages, 'Hohenzollern', 'mountain').title, 'Hohenzollern (Berg)');
    assert.equal(pick(pages, 'Hohenzollern', 'castle').title, 'Burg Hohenzollern');
    assert.equal(pick([page(1, 'Donaueschingen'), page(2, 'FV Donaueschingen')], 'Donaueschingen', 'place').title, 'Donaueschingen');
    assert.equal(pick([page(1, 'Schluchsee (See)'), page(2, 'Schluchsee')], 'Schluchsee', 'lake').title, 'Schluchsee (See)');
    // Ähnlicher Titel ohne passende Art ist kein Treffer: lieber ehrlich nichts.
    assert.equal(pick([page(1, 'Talsperre Kleine Kinzig'), page(2, 'Kirnbach (Kinzig)')], 'Kinzig', 'river'), null);
    assert.equal(pick([page(1, 'Kinzig (Main)'), page(2, 'Kinzig (Rhein)')], 'Kinzig', 'river').title, 'Kinzig (Main)', 'rivers without coordinates: best ranked');
    const main = {...page(1, 'Kinzig (Main)'), coordinates: [{lat: 50.13, lon: 8.92}]};
    const rhein = {...page(2, 'Kinzig (Rhein)'), coordinates: [{lat: 48.6, lon: 7.8}]};
    const bks = {...page(0, 'Kinzig'), pageprops: {disambiguation: ''}};
    assert.equal(pick([bks, main, rhein], 'Kinzig', 'river', {lat: 48.28, lon: 8.2}).title, 'Kinzig (Rhein)', 'nearest, never a disambiguation page');
    assert.equal(pick([page(1, 'Feldberg (Schwarzwald)')], 'Feldberg', '').title, 'Feldberg (Schwarzwald)');
    assert.equal(pick([page(1, 'Hohenzollern (Adelsgeschlecht)')], 'Hohenzollern', 'castle'), null);
    assert.equal(pick([page(1, 'Hofbibliothek Donaueschingen')], 'Donaueschingen', ''), null);
    assert.equal(pick([page(1, 'Mönchsberg')], 'Moenchsberg', 'mountain').title, 'Mönchsberg', 'umlauts and ß are normalised');
});

test('shorten keeps a few sentences and drops the first bracket', () => {
    assert.equal(shorten('Freiburg im Breisgau (alemannisch Friburg) ist eine Großstadt.'), 'Freiburg im Breisgau ist eine Großstadt.');
    const long = 'Satz eins ist recht lang und erzählt etwas. '.repeat(20);
    assert.ok(shorten(long).length <= 480);
    assert.ok(shorten(long).endsWith('.'));
});

function setup(responses) {
    let t = 0;
    const calls = [], logs = [];
    const knowledge = createPlaceKnowledge({now: () => t, log: line => logs.push(line), fetchRemote: async (url, options) => {
        calls.push({url: new URL(url), options});
        const next = responses.shift();
        if (next === 'hang') return new Promise((resolve, reject) => options.signal.addEventListener('abort', () => reject(Error('abort'))));
        if (typeof next === 'number') return {ok: false, status: next};
        return {ok: true, status: 200, json: async () => ({query: {pages: Object.fromEntries((next || []).map((p, i) => [String(i), p]))}})};
    }});
    return {knowledge, calls, logs, advance: ms => { t += ms; }};
}

test('one request near the own position; result cached for the name within 25 km, also while still loading', async () => {
    const {knowledge, calls, logs} = setup([[page(1, 'Donaueschingen')]]);
    const first = knowledge.lookup({name: 'Donaueschingen', kind: 'place', lat: 47.95, lon: 8.5});
    const again = knowledge.lookup({name: 'Donaueschingen', lat: 47.96, lon: 8.52});
    const [a, b] = await Promise.all([first, again]);
    assert.equal(a.status, 'ok');
    assert.equal(b, a);
    assert.equal(calls.length, 1);
    assert.match(calls[0].url.searchParams.get('gsrsearch'), /^nearcoord:30km,47\.9500,8\.5000 Donaueschingen$/);
    assert.match(calls[0].options.headers['User-Agent'], /VFR-Multitool-Tracker/);
    assert.equal(knowledge.known({name: 'Donaueschingen', kind: 'place', lat: 48.0, lon: 8.55}).title, 'Donaueschingen');
    assert.equal(knowledge.known({name: 'Donaueschingen', kind: 'place', lat: 49.0, lon: 8.5}), null, '110 km away is another lookup');
    assert.equal(knowledge.known({name: 'Donaueschingen', kind: 'castle', lat: 48.0, lon: 8.55}), null, 'another kind is another lookup');
    assert.ok(logs.every(line => !/Donaueschingen/.test(line)), 'no names in the log');
});

test('nothing found is cached too; timeout and errors are not; 429 pauses all lookups', async () => {
    const {knowledge, calls, advance} = setup([[page(1, 'Hofbibliothek Donaueschingen')], [], 'hang', 503, 429]);
    assert.deepEqual(await knowledge.lookup({name: 'Donaueschingen', lat: 48, lon: 8.5}), {status: 'none'});
    assert.deepEqual(await knowledge.lookup({name: 'Donaueschingen', lat: 48, lon: 8.5}), {status: 'none'});
    assert.equal(calls.length, 2, 'near, then once without radius');
    assert.equal(calls[1].url.searchParams.get('gsrsearch'), 'Donaueschingen');
    assert.deepEqual(await knowledge.lookup({name: 'Feldberg', lat: 48, lon: 8.5, timeoutMs: 5}), {status: 'timeout'});
    assert.deepEqual(await knowledge.lookup({name: 'Feldberg', lat: 48, lon: 8.5}), {status: 'error'});
    assert.deepEqual(await knowledge.lookup({name: 'Feldberg', lat: 48, lon: 8.5}), {status: 'busy'});
    assert.deepEqual(await knowledge.lookup({name: 'Belchen', lat: 48, lon: 8.5}), {status: 'busy'});
    assert.equal(calls.length, 5);
    advance(31000);
    assert.equal((await knowledge.lookup({name: 'Belchen', lat: 48, lon: 8.5})).status, 'none');
});

test('lookups run one at a time; 429 honours retry-after', async () => {
    let open = 0, most = 0, t = 0;
    const knowledge = createPlaceKnowledge({now: () => t, fetchRemote: async (url) => {
        open++; most = Math.max(most, open);
        await new Promise(resolve => setTimeout(resolve, 5));
        open--;
        if (url.includes('Belchen')) return {ok: false, status: 429, headers: {get: () => '120'}};
        return {ok: true, status: 200, json: async () => ({query: {pages: {}}})};
    }});
    await Promise.all(['Freiburg', 'Schauinsland', 'Titisee'].map(name => knowledge.lookup({name, lat: 48, lon: 8})));
    assert.equal(most, 1);
    assert.equal((await knowledge.lookup({name: 'Belchen', lat: 48, lon: 8})).status, 'busy');
    t += 60000;
    assert.equal((await knowledge.lookup({name: 'Feldberg', lat: 48, lon: 8})).status, 'busy', 'still within retry-after');
    t += 61000;
    assert.equal((await knowledge.lookup({name: 'Feldberg', lat: 48, lon: 8})).status, 'none');
});
