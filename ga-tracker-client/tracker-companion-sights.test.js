'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('zlib');
const {createSights, infraItem} = require('./tracker-companion-sights');

const row = (extra) => ({lat: 48.33, lon: 8.16, name: '', ...extra});

test('infra rows become objects by their type, never by their name', () => {
    assert.deepEqual(infraItem(row({infra_type: 'industrial', osm_kind: 'cluster', name: 'Industrieareal: Sägewerk Streit', cluster_radius_nm: 0.15})),
        {kind: 'industry', name: 'Sägewerk Streit', lat: 48.33, lon: 8.16, merkmale: {ausdehnung_m: 556}, cluster: true});
    assert.equal(infraItem(row({infra_type: 'industrial', osm_kind: 'cluster', name: 'Industrieareal'})).name, '', 'unnamed cluster stays, without a name');
    assert.equal(infraItem(row({infra_type: 'industrial', osm_kind: 'way'})), null, 'a single unnamed hall is no object of its own');
    assert.equal(infraItem(row({infra_type: 'telecom', man_made: 'mast', name: '577990517', operator: 'Telefónica Germany'})).name, '', 'mast numbers are no names');
    assert.equal(infraItem(row({infra_type: 'telecom', man_made: ''})), null);
    assert.equal(infraItem(row({infra_type: 'telecom', man_made: 'communications_tower', name: 'Colonius'})).merkmale.bauart, 'Fernmeldeturm');
    assert.equal(infraItem(row({infra_type: 'bridge', name: 'Kinzigbrücke'})), null, 'not a sight type');
    assert.equal(infraItem(row({infra_type: 'hydro', power: 'generator'})), null, 'unnamed small hydro generator');
});

test('around: infra and Wikipedia merged, twins once with their id, wind grouped with height, direction respected', async () => {
    const infra = {infra: {poi: [
        row({infra_type: 'wind', lat: 48.331, lon: 8.187, name: 'PSP-002', operator: 'badenova'}),
        row({infra_type: 'wind', lat: 48.324, lon: 8.191, name: 'PSP-003', operator: 'badenova'}),
        row({infra_type: 'telecom', man_made: 'tower', lat: 48.3384, lon: 8.1586, name: 'Sender Brandenkopf', operator: 'Deutsche Funkturm GmbH'}),
        row({infra_type: 'telecom', man_made: 'tower', lat: 48.3385, lon: 8.1583, name: 'Brandenkopfturm', operator: 'Schwarzwaldverein'}),
        row({infra_type: 'telecom', man_made: 'mast', lat: 48.344, lon: 8.176}),
        row({infra_type: 'telecom', man_made: 'tower', lat: 48.40, lon: 8.30, name: 'Weit weg'})], clusters: []}};
    const core = {core: {obs: [{type: 'wind', lat: 48.3311, lon: 8.1871, hFt: 394}, {type: 'wind', lat: 48.324, lon: 8.191, hFt: 656},
        {type: 'tower', lat: 48.3384, lon: 8.1587, hFt: 374}, {type: 'powerline', lat: 48.3385, lon: 8.1583, hFt: 100}]}};
    const gz = value => zlib.gzipSync(Buffer.from(JSON.stringify(value)));
    const urls = [];
    // Alles liegt in Kachel 332/451; die Nachbarn sind leer.
    const fetchRemote = async url => { urls.push(url); const body = gz(!url.includes('332/451') ? {} : url.includes('infra-tiles') ? infra : core);
        return {ok: true, arrayBuffer: async () => body.buffer.slice(body.byteOffset, body.byteOffset + body.length)}; };
    const placeKnowledge = {nearby: async () => ({status: 'ok', pages: [
        {title: 'Sender Brandenkopf', lat: 48.3383, lon: 8.1587, type: 'building', description: 'Sendeturm', qid: 'Q2270139'},
        {title: 'Landkreis Wolfach', lat: 48.33, lon: 8.17, type: 'adm2nd', description: 'ehemaliger Landkreis', qid: 'Q1'},
        {title: 'Burg Waldstein', lat: 48.36, lon: 8.20, type: 'building', description: 'Burg', qid: 'Q2'}]})};
    const sights = createSights({fetchRemote, placeKnowledge});
    // Kurs Nordwest bei 48.345/8.180: Brandenkopf vorne links, Burg Waldstein rechts.
    const left = await sights.around({lat: 48.345, lon: 8.18, heading: 300, direction: 'left'});
    assert.equal(left.status, 'ok');
    const names = left.items.map(item => `${item.kind}:${item.name}`);
    assert.ok(!names.some(name => /Landkreis|Waldstein|Weit weg/.test(name)), names.join());
    const sender = left.items.find(item => item.name === 'Sender Brandenkopf');
    assert.deepEqual([sender.kind, sender.qid, sender.beschreibung, sender.merkmale.betreiber, sender.merkmale.hoehe_m], ['tower', 'Q2270139', 'Sendeturm', 'Deutsche Funkturm GmbH', 114]);
    assert.equal(left.items.find(item => item.name === 'Brandenkopfturm').merkmale.hoehe_m, undefined, 'a power line is no height');
    assert.equal(left.items.filter(item => item.name === 'Sender Brandenkopf').length, 1, 'once');
    const wind = left.items.find(item => item.kind === 'wind');
    assert.deepEqual(wind.merkmale, {betreiber: 'badenova', anzahl: 2, hoehe_m: 200, kennzeichen: 'PSP-002, PSP-003'});
    assert.ok(left.items.some(item => item.kind === 'tower' && !item.name), 'the unnamed mast is still there');
    const right = await sights.around({lat: 48.345, lon: 8.18, heading: 300, direction: 'right'});
    assert.deepEqual(right.items.map(item => item.name), ['Burg Waldstein']);
    assert.equal(new Set(urls).size, urls.length, 'each tile loaded once');
    const towers = await sights.around({lat: 48.345, lon: 8.18, heading: 300, kinds: new Set(['tower'])});
    assert.ok(towers.items.every(item => item.kind === 'tower'));
    const asked = await sights.around({lat: 48.345, lon: 8.18, heading: 300, kinds: new Set(['wind', 'article'])});
    assert.equal(asked.items[0].kind, 'wind', 'the asked kind before nearer articles');
});
