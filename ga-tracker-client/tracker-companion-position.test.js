'use strict';
// Paket G (Umbauplan §23.10): Position bestimmen – Peilung vom Bezugspunkt, Windrose, Boden, ohne Platz.
const test = require('node:test');
const assert = require('node:assert/strict');
const base = require('./tracker-companion-tool-base');
const {createPosition, compassPoint, fromReference} = require('./tracker-companion-position');
const {createCompanionToolbox} = require('./tracker-companion-toolbox');

const EDTW = {icao: 'EDTW', name: 'Winzeln-Schramberg', kind: 'Flugplatz', lat: 48.2794, lon: 8.4283};
// Punkt in Entfernung nm und rechtweisender Richtung deg vom Bezugspunkt (kleine Abstände, flache Näherung).
const offset = (ref, nm, deg) => ({lat: ref.lat + nm / 60 * Math.cos(deg * Math.PI / 180),
    lon: ref.lon + nm / 60 * Math.sin(deg * Math.PI / 180) / Math.cos(ref.lat * Math.PI / 180)});

test('16-point compass rose: boundaries and wrap over north / 360°', () => {
    assert.deepEqual(compassPoint(0), {short: 'N', side: 'nördlich'});
    assert.equal(compassPoint(360).short, 'N');
    assert.equal(compassPoint(354).short, 'N');
    assert.equal(compassPoint(348.75).short, 'N');      // Grenze rundet nach Nord
    assert.equal(compassPoint(348.7).short, 'NNW');
    assert.equal(compassPoint(11.2).short, 'N');
    assert.equal(compassPoint(11.25).short, 'NNO');
    assert.equal(compassPoint(-10).short, 'N');
    assert.equal(compassPoint(-30).short, 'NNW');
    assert.equal(compassPoint(720 + 90).short, 'O');
    assert.deepEqual(compassPoint(225), {short: 'SW', side: 'südwestlich'});
    assert.equal(compassPoint(247.5).side, 'westsüdwestlich');
    assert.equal(compassPoint(180).side, 'südlich');
    const all = Array.from({length: 16}, (_, i) => compassPoint(i * 22.5).short);
    assert.equal(new Set(all).size, 16);
});

test('bearing is measured from the airfield to the aircraft, not the other way round', () => {
    const sw = fromReference(EDTW, offset(EDTW, 4, 225));
    assert.ok(Math.abs(sw.nm - 4) < 0.05, sw.nm);
    assert.ok(Math.abs(sw.bearing - 225) < 0.5, sw.bearing);
    assert.equal(sw.side, 'südwestlich');
    // Knapp westlich und knapp östlich von Nord: beide „nördlich“, Peilung über 360° sauber.
    const nw = fromReference(EDTW, offset(EDTW, 3, 357));
    const ne = fromReference(EDTW, offset(EDTW, 3, 3));
    assert.ok(nw.bearing > 355 && nw.bearing < 360, nw.bearing);
    assert.ok(ne.bearing > 2 && ne.bearing < 4, ne.bearing);
    assert.equal(nw.short, 'N'); assert.equal(ne.short, 'N');
});

function setup({airports = [EDTW], places = [], current = null, catalog = []} = {}) {
    const sample = base.createFlightSample();
    const logs = [];
    let t = 1000;
    const surroundings = {get: () => (places ? {lookup: async (_pos, req) => {
        assert.deepEqual(req.kinds, ['place']);
        return {status: 'ok', features: places.map(p => ({kind: 'place', name: p.name, at: {lat: p.lat, lon: p.lon}}))};
    }} : null)};
    const list = {nearest: {airports}, current};
    const part = createPosition({sample, surroundings, radioList: () => list, radioCatalog: () => catalog, now: () => t, log: line => logs.push(line)});
    const fly = (input, dt = 5000) => { t += dt; const value = {observedAt: t, ...input}; sample.set(value); part.observe(value); };
    return {part, fly, logs};
}

test('in the air: radio-style position, indicated altitude, track and speed over ground, FIS', async () => {
    const lahr = {name: 'Schramberg', ...offset(EDTW, 2, 180)};
    const {part, fly, logs} = setup({places: [lahr], current: {station: 'LANGEN INFORMATION', frequency: '128.950', name: 'FIS Langen'}});
    const p1 = offset(EDTW, 4.2, 230), p2 = offset(EDTW, 4.0, 225);
    fly({...p1, hdg: 30, onGround: false, altFt: 3420, indicatedAltFt: 3500, aglFt: 1200, gsKts: 95});
    fly({...p2, hdg: 30, onGround: false, altFt: 3420, indicatedAltFt: 3500, aglFt: 1200, gsKts: 95});
    const text = (await part.run('position_bestimmen')).response.daten;
    assert.match(text, /EDTW Winzeln-Schramberg \(Flugplatz\)\. Wir sind 4 NM südwestlich davon \(vom Platz aus 22\d°, SW\)/);
    assert.match(text, /Nächster Ort laut Karte: Schramberg, wir sind [\d,]+ NM (west)?südwestlich davon/);
    assert.match(text, /Höhe 3500 ft laut Höhenmesser \(MSL\), etwa 1200 ft über Grund/);
    assert.match(text, /Kurs über Grund 1[01]\d°, Geschwindigkeit über Grund 95 kt/);
    assert.match(text, /Zuständige Stelle: LANGEN INFORMATION 128,950 \(FIS Langen\)/);
    // Lage nie ins Log: keine Kennung, keine Koordinaten.
    assert.equal(logs.at(-1), 'COMPANION_TOOL position apt=1 at_field=0 place=1 alt=indicated track=1 fis=1');
});

test('altitude falls back to true altitude; heading instead of track when not yet moved', async () => {
    const {part, fly} = setup({places: null});
    fly({...offset(EDTW, 8, 90), hdg: 270, onGround: false, altFt: 4100, gsKts: 100});
    const text = (await part.run('position_bestimmen')).response.daten;
    assert.match(text, /8 NM östlich davon/);
    assert.match(text, /Höhe 4100 ft über dem Meer \(wahre Höhe, Höhenmesser nicht verfügbar\)/);
    assert.match(text, /Steuerkurs 270° \(rechtweisend\), Geschwindigkeit über Grund 100 kt/);
    assert.doesNotMatch(text, /Ort/);
});

test('on the ground at the field: "am Platz", no altitude, standing or taxiing', async () => {
    const {part, fly, logs} = setup({airports: [EDTW, {icao: 'EDTF', name: 'Freiburg', lat: 48.0225, lon: 7.8325}], places: []});
    fly({...offset(EDTW, 0.3, 90), hdg: 240, onGround: true, altFt: 2290, indicatedAltFt: 2300, gsKts: 0});
    let text = (await part.run('position_bestimmen')).response.daten;
    assert.match(text, /Am Boden am Platz EDTW Winzeln-Schramberg/);
    assert.doesNotMatch(text, /Höhe|südwestlich|östlich davon|Weiterer Platz/);
    assert.match(text, /Wir stehen\./);
    assert.match(logs.at(-1), /at_field=1 .*alt=ground/);
    fly({...offset(EDTW, 0.35, 90), hdg: 240, onGround: true, gsKts: 12});
    text = (await part.run('position_bestimmen')).response.daten;
    assert.match(text, /Wir rollen, 12 kt/);
});

test('overhead the field in the air, and a farther ICAO field as second reference', async () => {
    const strip = {icao: '', name: 'Kleiner Acker', kind: 'UL-Gelaende', ...offset(EDTW, 0.3, 0)};
    const {part, fly} = setup({airports: [strip, EDTW], places: []});
    fly({...offset(EDTW, 0.25, 0), hdg: 0, onGround: false, altFt: 3000, gsKts: 90});
    const text = (await part.run('position_bestimmen')).response.daten;
    assert.match(text, /Über dem Platz Kleiner Acker \(UL-Gelaende\)/);
    assert.match(text, /Weiterer Platz: EDTW Winzeln-Schramberg \(Flugplatz\), 0,3 NM nördlich davon \(N\)/);
});

test('no airfield nearby, catalog fills in, unknown position is an honest error', async () => {
    let {part, fly} = setup({airports: [], places: []});
    fly({lat: 60, lon: 10, hdg: 90, onGround: false, altFt: 5000, gsKts: 110});
    assert.match((await part.run('position_bestimmen')).response.daten, /Kein Flugplatz in der Nähe bekannt/);
    ({part, fly} = setup({airports: [], catalog: [{...EDTW, distNm: 5, freqs: [{label: 'Info', value: '122.205'}]}], places: []}));
    fly({...offset(EDTW, 5, 0), hdg: 90, onGround: false, altFt: 5000, gsKts: 110});
    assert.match((await part.run('position_bestimmen')).response.daten, /5 NM nördlich davon/);
    const empty = createPosition({sample: base.createFlightSample()});
    assert.deepEqual(await empty.run('position_bestimmen'), {response: {fehler: 'Position unbekannt'}});
});

test('toolbox offers position_bestimmen right after naechste_plaetze and logs the call without arguments', async () => {
    const logs = [];
    const box = createCompanionToolbox({log: line => logs.push(line), radioList: () => ({nearest: {airports: [EDTW]}})});
    const names = box.declarations().map(tool => tool.name);
    assert.equal(names[names.indexOf('naechste_plaetze') + 1], 'position_bestimmen');
    box.observe({...offset(EDTW, 3, 135), hdg: 0, onGround: false, altFt: 3000, gsKts: 90});
    const out = await box.run({name: 'position_bestimmen', args: {}});
    assert.match(out.response.daten, /3 NM südöstlich davon/);
    assert.ok(logs.includes('COMPANION_TOOL call name=position_bestimmen ok'), logs.join('\n'));
});
