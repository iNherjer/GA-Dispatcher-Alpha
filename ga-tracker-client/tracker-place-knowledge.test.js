'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createPlaceKnowledge, pick, shorten, languageForIcao} = require('./tracker-place-knowledge');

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
    const {knowledge, calls, advance} = setup([[page(1, 'Hofbibliothek Donaueschingen')], [], [], 'hang', 503, 429]);
    assert.deepEqual(await knowledge.lookup({name: 'Donaueschingen', lat: 48, lon: 8.5}), {status: 'none'});
    assert.deepEqual(await knowledge.lookup({name: 'Donaueschingen', lat: 48, lon: 8.5}), {status: 'none'});
    assert.deepEqual(calls.map(c => [c.url.host, c.url.searchParams.get('gsrsearch')]), [
        ['de.wikipedia.org', 'nearcoord:30km,48.0000,8.5000 Donaueschingen'], ['en.wikipedia.org', 'nearcoord:30km,48.0000,8.5000 Donaueschingen'],
        ['de.wikipedia.org', 'Donaueschingen']], 'near in German and English, then German without radius');
    assert.deepEqual(await knowledge.lookup({name: 'Feldberg', lat: 48, lon: 8.5, timeoutMs: 5}), {status: 'timeout'});
    assert.deepEqual(await knowledge.lookup({name: 'Feldberg', lat: 48, lon: 8.5}), {status: 'error'});
    assert.deepEqual(await knowledge.lookup({name: 'Feldberg', lat: 48, lon: 8.5}), {status: 'busy'});
    assert.deepEqual(await knowledge.lookup({name: 'Belchen', lat: 48, lon: 8.5}), {status: 'busy'});
    assert.equal(calls.length, 6);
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

test('abroad: the Wikipedia of the country language first, because the map names places in that language', async () => {
    const {knowledge, calls} = setup([[], [page(1, 'Basílica de Nuestra Señora del Pilar (Buenos Aires)', 'La Basílica de Nuestra Señora del Pilar es un templo católico en el barrio de Recoleta, Buenos Aires.')]]);
    const found = await knowledge.lookup({name: 'Basílica de Nuestra Señora del Pilar', kind: 'church', lat: -34.59, lon: -58.39, localLanguage: 'es'});
    assert.equal(found.status, 'ok');
    assert.equal(found.language, 'es');
    assert.deepEqual(calls.map(c => c.url.host), ['de.wikipedia.org', 'es.wikipedia.org']);
    assert.equal(pick([page(1, 'Iglesia de San Ignacio')], 'San Ignacio', 'church').title, 'Iglesia de San Ignacio');
    const at = (title, lat, lon, index = 1) => ({...page(index, title), coordinates: [{lat, lon}]});
    assert.equal(pick([at('Iglesia matriz San Ignacio de Loyola (Junín)', -34.59, -60.95)], 'Iglesia de San Ignacio de Loyola', 'church', {lat: -34.61, lon: -58.37}), null, 'same name 250 km away is not it');
    assert.equal(pick([at('Église du Sacré-Cœur (Eaubonne)', 48.99, 2.28, 1), at('Église du Sacré-Cœur (Paris)', 48.88, 2.34, 2)], 'Sacré-Cœur', 'church', {lat: 48.886, lon: 2.343}).title,
        'Église du Sacré-Cœur (Paris)', 'nearest of equally good matches');
    assert.equal(languageForIcao('SABE'), 'es');
    assert.equal(languageForIcao('LFPG'), 'fr');
    assert.equal(languageForIcao('KJFK'), 'en');
    assert.equal(languageForIcao('EDTF'), 'de');
    assert.equal(languageForIcao('XX'), '');
    assert.equal(shorten('Buenos Aires [ˈbwenos ˈai̯ɾes] ist die Hauptstadt Argentiniens und eine Metropole.'), 'Buenos Aires ist die Hauptstadt Argentiniens und eine Metropole.');
});

test('in a German-speaking country English is skipped', async () => {
    const {knowledge, calls} = setup([[], []]);
    assert.equal((await knowledge.lookup({name: 'Nirgendwo', lat: 48, lon: 8, localLanguage: 'de'})).status, 'none');
    assert.deepEqual(calls.map(c => c.url.host), ['de.wikipedia.org', 'de.wikipedia.org']);
});

test('looked up at the seen object: of two equally named articles the one at the object wins', async () => {
    const at = (title, lat, lon, index) => ({...page(index, title, `${title} ist eine Kirche mit einer langen Geschichte im Herzen der Stadt.`), coordinates: [{lat, lon}]});
    // Flugzeug bei 48.000/8.000; gesehen wurde die Kirche 5 km nördlich.
    const pages = [at('St. Martin', 48.001, 8.001, 1), at('St. Martin', 48.045, 8.002, 2)];
    const {knowledge, calls} = setup([pages]);
    const found = await knowledge.lookup({name: 'St. Martin', kind: 'church', lat: 48.046, lon: 8.0});
    assert.match(found.text, /St\. Martin/);
    assert.deepEqual(found.at, {lat: 48.045, lon: 8.002});
    assert.match(calls[0].url.searchParams.get('gsrsearch'), /48\.0460,8\.0000/);
});
