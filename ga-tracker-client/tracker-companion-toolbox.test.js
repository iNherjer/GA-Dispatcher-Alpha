'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createCompanionToolbox, spokenFrequency} = require('./tracker-companion-toolbox');

const RADIO = {
    schema: 'ga.radio-list.v1', generatedAt: 0,
    dep: {icao: 'EDTF', name: 'Freiburg', freqs: [{label: 'TWR', value: '118.255'}, {label: 'ATIS', value: '129.075'}]},
    enroute: [{title: 'Langen Information', meta: 'FIS', freqs: [{label: 'INFO', value: '119.155'}]}],
    airports: [], navaids: [], waypoints: []
};

function setup(extra = {}) {
    let t = 1_000_000;
    const logs = [];
    const tuned = [];
    const list = require('./tracker-pax-lookups').normalizeRadioList(RADIO, t);
    const box = createCompanionToolbox({now: () => t, log: line => logs.push(line), random: () => 0,
        radioList: () => list, tuneRadio: async payload => { tuned.push(payload); return {ok: true}; }, ...extra});
    const sample = (fields = {}) => ({observedAt: t, lat: 48, lon: 7.8, hdg: 90, onGround: true, fuelWeightLbs: 240,
        fuelCapacityGal: 53, fuelLeftGal: 20, fuelRightGal: 20, windKts: 8, windDeg: 247, tempC: 12.4, visKm: 25, ...fields});
    return {box, logs, tuned, sample, advance: ms => { t += ms; }, at: () => t};
}

test('spoken frequencies read like a pilot', () => {
    assert.equal(spokenFrequency('119.155'), '119,155');
    assert.equal(spokenFrequency('118.500'), '118,5');
    assert.equal(spokenFrequency('121.000'), '121,0');
});

test('station names are read as words, without ICAO code or doubled words', () => {
    const {spokenStation} = require('./tracker-companion-toolbox');
    assert.equal(spokenStation('EDTF Freiburg TWR'), 'Freiburg Turm');
    assert.equal(spokenStation('Langen Information INFO'), 'Langen Information');
    assert.equal(spokenStation('EDSB Karlsruhe/Baden-Baden GND'), 'Karlsruhe/Baden-Baden Rollkontrolle');
    assert.equal(spokenStation('FREIBURG [CTR] TWR'), 'Freiburg Turm');
    assert.equal(spokenStation('LANGEN INFORMATION'), 'Langen Information');
});

test('read tools answer from telemetry and the radio list', async () => {
    const {box, sample} = setup();
    assert.deepEqual((await box.run({name: 'tank_ansehen'})).response, {fehler: 'keine Tankanzeige verfügbar'});
    box.observe(sample());
    const fuel = (await box.run({name: 'tank_ansehen'})).response.daten;
    assert.match(fuel, /40 Gallonen/);
    assert.match(fuel, /erst nach einigen Minuten im Flug/);
    const weather = (await box.run({name: 'wetter_ansehen'})).response.daten;
    assert.match(weather, /aus 250 Grad mit 8 Knoten/);
    assert.match(weather, /über 10 km/);
    const radio = (await box.run({name: 'funkliste_ansehen'})).response.daten;
    assert.match(radio, /Langen Information/);
});

test('standby is a proposal with a fixed question and only tunes on apply', async () => {
    const {box, sample, tuned} = setup();
    box.observe(sample());
    const outcome = await box.run({name: 'standby_frequenz', args: {station: 'Freiburg Turm'}});
    assert.equal(tuned.length, 0);
    assert.equal(outcome.proposal.question, 'Soll ich dir Freiburg Turm auf 118,255 ins Standby drehen?');
    assert.equal(outcome.proposal.key, '118.255');
    assert.deepEqual(await outcome.proposal.apply(), {frequenz: '118,255', station: 'Freiburg Turm'});
    assert.deepEqual(tuned, [{index: 1, value: '118.255'}]);
    const unknown = await box.run({name: 'standby_frequenz', args: {station: 'Mond Turm'}});
    assert.equal(unknown.proposal, undefined);
    assert.match(unknown.response.fehler, /keine passende Frequenz/);
});

test('a failed tune is reported as failure, not as done', async () => {
    const {box, sample} = setup({tuneRadio: async () => ({ok: false, error: 'simulator_not_connected'})});
    box.observe(sample());
    const outcome = await box.run({name: 'standby_frequenz', args: {station: 'Langen Information'}});
    await assert.rejects(outcome.proposal.apply());
});

test('notes and reminders show up in the prompt; a due reminder becomes an initiative event once', async () => {
    const {box, sample, advance} = setup();
    box.observe(sample());
    await box.run({name: 'merken', args: {inhalt: 'Kaffee schwarz'}});
    const set = await box.run({name: 'erinnern', args: {minuten: 5, worum: 'Motorcheck'}});
    assert.equal(set.final, true);
    assert.match(box.promptLines().join('\n'), /Kaffee schwarz/);
    assert.match(box.promptLines().join('\n'), /Motorcheck/);
    advance(4 * 60000);
    assert.equal(box.observe(sample(), {available: true}), null);
    advance(61000);
    assert.equal(box.observe(sample(), {available: false}), null, 'blocked: wait');
    const event = box.observe(sample(), {available: true});
    assert.equal(event.kind, 'reminder');
    assert.deepEqual(event.facts, {worum: 'Motorcheck'});
    box.done(event);
    assert.equal(box.observe(sample(), {available: true}), null);
    assert.doesNotMatch(box.promptLines().join('\n'), /Motorcheck/);
});

test('a reminder blocked for too long expires instead of interrupting much later', async () => {
    const {box, sample, advance} = setup();
    box.observe(sample());
    await box.run({name: 'erinnern', args: {minuten: 1, worum: 'Vergaservorwärmung'}});
    advance(60000 + 4 * 60000);
    assert.equal(box.observe(sample(), {available: true}), null);
    assert.equal((await box.run({name: 'erinnern', args: {minuten: 0, worum: 'x'}})).response.fehler !== undefined, true);
});

test('look outside queries the surroundings with direction and ground view', async () => {
    const requests = [];
    const {box, sample} = setup({createSurroundings: () => ({lookup: async (position, request) => {
        requests.push({position, request});
        return {status: 'ok', features: [{kind: 'place', unique: true, label: 'Ort', name: 'Umkirch', distanceNm: 3.1, side: 'vorne'}]};
    }})});
    box.observe(sample());
    const answer = (await box.run({name: 'rausschauen', args: {richtung: 'vorne', arten: ['ort']}})).response.umgebung;
    assert.deepEqual(requests[0].request, {direction: 'ahead', kinds: ['place']});
    assert.match(answer, /Umkirch/);
    assert.match(answer, /von hier unten nicht zu sehen/);
    await box.run({name: 'rausschauen', args: {uhr: 3}});
    assert.equal(requests[1].request.direction, 'clock');
    assert.equal(requests[1].request.clock, 3);
});

test('traffic: glance on demand, sightings only airborne and quiet only when watching', async () => {
    const contacts = [{id: 'a', lat: 48.01, lon: 7.81, alt: 3000, gnd: false}];
    const {box, sample, advance} = setup();
    const air = fields => sample({onGround: false, altFt: 3000, traffic: () => ({contacts, alerting: []}), ...fields});
    box.observe(sample({traffic: () => ({contacts, alerting: []})}));
    assert.match((await box.run({name: 'verkehr_ansehen'})).response.status, /am Boden/);
    box.observe(air());
    const seen = (await box.run({name: 'verkehr_ansehen'})).response.gesehen;
    assert.equal(seen.length, 1);
    advance(2500);
    assert.equal(box.observe(air(), {available: true, quiet: true}), null, 'quiet without watching: silent');
    await box.run({name: 'verkehr_beobachten'});
    const other = [{id: 'b', lat: 48.005, lon: 7.805, alt: 2500, gnd: false}];
    advance(61000);
    const event = box.observe(air({traffic: () => ({contacts: other, alerting: []})}), {available: true, quiet: true});
    assert.equal(event.kind, 'traffic');
    assert.equal(event.facts.beobachtet, true);
    assert.match(event.facts.hoehe, /tiefer/);
});

test('nachschlagen: offered only with place knowledge; looks up near the aircraft and says where it comes from', async () => {
    const asked = [];
    const placeKnowledge = {lookup: async request => { asked.push(request); return request.name === 'Feldberg'
        ? {status: 'ok', title: 'Feldberg (Schwarzwald)', text: 'Der Feldberg ist mit 1493 m der höchste Berg des Schwarzwalds.'} : {status: 'none'}; },
    known: () => null};
    const {box, sample} = setup({placeKnowledge});
    assert.ok(!setup().box.declarations().some(d => d.name === 'nachschlagen'));
    assert.ok(box.declarations().some(d => d.name === 'nachschlagen'));
    assert.ok(box.promptLines().some(line => /so viel, wie jemand mit deinem Hintergrund/.test(line)));
    box.observe(sample({onGround: false}));
    assert.deepEqual((await box.run({name: 'nachschlagen', args: {name: 'Feldberg', art: 'berg'}})).response,
        {nachgeschlagen: {name: 'Feldberg (Schwarzwald)', wissen: 'Der Feldberg ist mit 1493 m der höchste Berg des Schwarzwalds.', quelle: 'Wikipedia'}});
    assert.deepEqual(asked[0], {name: 'Feldberg', kind: 'mountain', lat: 48, lon: 7.8, radiusKm: 40, timeoutMs: 3000, localLanguage: 'de'});
    assert.deepEqual((await box.run({name: 'nachschlagen', args: {name: 'Atlantis'}})).response, {status: 'dazu nichts Verlässliches gefunden', hinweis: 'sag ehrlich, dass du darüber nichts weißt'});
    placeKnowledge.lookup = async () => ({status: 'ok', title: 'Teatro Colón', text: 'The Teatro Colón is the main opera house in Buenos Aires.', language: 'en'});
    assert.equal((await box.run({name: 'nachschlagen', args: {name: 'Teatro Colón'}})).response.nachgeschlagen.quelle, 'englische Wikipedia');
});

test('rausschauen brings what is already looked up and quietly preloads the two nearest places', async () => {
    const preloaded = [];
    const placeKnowledge = {
        lookup: async request => { preloaded.push(request.name); return {status: 'none'}; },
        known: ({name}) => (name === 'Schauinsland' ? {status: 'ok', title: 'Schauinsland', text: 'Hausberg von Freiburg.'} : null)
    };
    const {box, sample} = setup({placeKnowledge, createSurroundings: () => ({lookup: async () => ({status: 'ok', features: [
        {kind: 'place', unique: true, label: 'Ort', name: 'Freiburg im Breisgau', distanceNm: 1.4, side: 'rechts'},
        {kind: 'mountain', unique: true, label: 'Berg', name: 'Schauinsland', distanceNm: 6.2, side: 'hinten rechts'},
        {kind: 'road', unique: true, label: 'Strasse', name: 'A 5', distanceNm: 2, side: 'links'},
        {kind: 'lake', unique: true, label: 'See', name: 'Flückigersee', distanceNm: 3, side: 'vorne'}]})})});
    box.observe(sample({onGround: false}));
    const out = (await box.run({name: 'rausschauen', args: {richtung: 'rundum'}})).response;
    assert.deepEqual(out.schon_nachgeschlagen, [{name: 'Schauinsland', wissen: 'Hausberg von Freiburg.', quelle: 'Wikipedia'}]);
    assert.deepEqual(preloaded, ['Freiburg im Breisgau', 'Schauinsland']);
});

test('nachschlagen uses the full map name and kind when the model shortens a name it just saw', async () => {
    const asked = [];
    const placeKnowledge = {lookup: async request => { asked.push(request); return {status: 'none'}; }, known: () => null};
    const {box, sample} = setup({placeKnowledge, createSurroundings: () => ({lookup: async () => ({status: 'ok', features: [
        {kind: 'place', unique: true, label: 'Ort', name: 'Freiburg im Breisgau', distanceNm: 1.4, side: 'rechts'}]})})});
    box.observe(sample({onGround: false}));
    await box.run({name: 'rausschauen', args: {}});
    asked.length = 0;
    await box.run({name: 'nachschlagen', args: {name: 'Freiburg'}});
    await box.run({name: 'nachschlagen', args: {name: 'Freiburger Münster'}});
    await box.run({name: 'nachschlagen', args: {name: 'Freiburg', art: 'burg'}});
    assert.deepEqual(asked.map(r => [r.name, r.kind]), [['Freiburg im Breisgau', 'place'], ['Freiburger Münster', ''], ['Freiburg', 'castle']]);
});

test('erinnern: repeating every n minutes until ended; the open list carries numbers', async () => {
    const {box, sample, advance} = setup();
    box.observe(sample({onGround: false}));
    const set = await box.run({name: 'erinnern', args: {alle_minuten: 5, worum: 'Tank wechseln'}});
    assert.equal(set.response.alle_minuten, 5);
    for (let round = 0; round < 2; round++) {
        advance(5 * 60000);
        const event = box.observe(sample({onGround: false}), {available: true});
        assert.deepEqual(event.facts, {worum: 'Tank wechseln'});
        box.done(event);
        assert.equal(box.observe(sample({onGround: false}), {available: true}), null);
    }
    assert.match(box.promptLines().join('\n'), /"id":1,"worum":"Tank wechseln","in_minuten":5,"alle_minuten":5/);
    assert.equal((await box.run({name: 'erinnerung_beenden', args: {id: 1}})).response.status, 'Erinnerung beendet');
    advance(5 * 60000);
    assert.equal(box.observe(sample({onGround: false}), {available: true}), null);
    assert.doesNotMatch(box.promptLines().join('\n'), /Tank wechseln/);
});

test('erinnern_ort: asks back with the place found, fires minutes before and offers the frequency only then', async () => {
    const raw = {...RADIO, dep: {icao: 'EDTF', name: 'Freiburg', freqs: [{label: 'TWR', value: '118.255'}]},
        nearest: {airports: [{icao: 'EDTF', name: 'Freiburg', lat: 48.0208, lon: 7.8325}]}};
    let t = 1_000_000;
    const tuned = [];
    const list = require('./tracker-pax-lookups').normalizeRadioList(raw, t);
    const box = createCompanionToolbox({now: () => t, log: () => {}, radioList: () => list,
        tuneRadio: async payload => { tuned.push(payload); return {ok: true}; }});
    // 30 NM östlich, Kurs West, 120 kt: 15 Minuten bis Freiburg.
    const at = lon => ({observedAt: t, lat: 48.0208, lon, hdg: 270, onGround: false, gsKts: 120});
    box.observe(at(7.8325 + 30 / (60 * Math.cos(48.02 * Math.PI / 180))));
    const out = await box.run({name: 'erinnern_ort', args: {ort: 'Freiburg', art: 'flugplatz', minuten_vorher: 10, worum: 'Platzfrequenz', funk: 'Freiburg Turm'}});
    assert.equal(out.proposal.question, 'Freiburg EDTF, Flugplatz: Soll ich dich etwa 10 Minuten vorher erinnern und dann anbieten, die Frequenz einzustellen?');
    assert.equal(box.promptLines().join('\n').includes('Platzfrequenz'), false, 'nothing set before the yes');
    await out.proposal.apply();
    assert.equal(tuned.length, 0);
    t += 60000;
    assert.equal(box.observe(at(7.8325 + 26 / (60 * Math.cos(48.02 * Math.PI / 180))), {available: true}), null, '13 minutes out');
    t += 60000;
    const event = box.observe(at(7.8325 + 19 / (60 * Math.cos(48.02 * Math.PI / 180))), {available: true});
    assert.equal(event.kind, 'reminder');
    assert.deepEqual(event.facts, {worum: 'Platzfrequenz', ort: 'Freiburg EDTF'});
    assert.equal(event.action.name, 'standby_frequenz');
    assert.match(event.action.question, /118,255/);
    assert.equal(tuned.length, 0, 'the frequency waits for the yes');
    await event.action.apply();
    assert.deepEqual(tuned, [{index: 1, value: '118.255'}]);
    box.done(event);
    t += 60000;
    assert.equal(box.observe(at(7.84), {available: true}), null, 'fires once');
});

test('erinnern_ort: other places come from Wikipedia with a short description; overflying fires within the radius', async () => {
    const placeKnowledge = {lookup: async request => (request.name === 'Wolfach'
        ? {status: 'ok', title: 'Wolfach', text: 'Wolfach ist eine Stadt im Ortenaukreis.', at: {lat: 48.2994, lon: 8.2228}, description: 'Stadt im Ortenaukreis in Deutschland'}
        : {status: 'none'}), known: () => null};
    const {box, sample, advance} = setup({placeKnowledge});
    box.observe(sample({onGround: false, gsKts: 100}));
    const out = await box.run({name: 'erinnern_ort', args: {ort: 'Wolfach', worum: 'Foto machen'}});
    assert.equal(out.proposal.question, 'Wolfach, Stadt im Ortenaukreis in Deutschland: Soll ich dich erinnern, wenn wir darüber sind?');
    await out.proposal.apply();
    assert.equal((await box.run({name: 'erinnern_ort', args: {ort: 'Atlantis', worum: 'x'}})).response.fehler, 'Ort nicht sicher gefunden');
    advance(1000);
    assert.equal(box.observe(sample({onGround: false, lat: 48.25, lon: 8.2228}), {available: true}), null, '3 NM away');
    advance(1000);
    assert.deepEqual(box.observe(sample({onGround: false, lat: 48.285, lon: 8.2228}), {available: true}).facts, {worum: 'Foto machen', ort: 'Wolfach'});
});
