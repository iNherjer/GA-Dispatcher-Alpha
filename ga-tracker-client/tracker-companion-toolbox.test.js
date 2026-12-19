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

test('standby with a frequency from the list: picks that one, refuses one not on the list', async () => {
    const {box, sample, logs} = setup();
    box.observe(sample());
    const atis = await box.run({name: 'standby_frequenz', args: {station: 'Freiburg ATIS', frequenz: '129,075'}});
    assert.equal(atis.proposal.question, 'Soll ich dir Freiburg ATIS auf 129,075 ins Standby drehen?');
    const wrong = await box.run({name: 'standby_frequenz', args: {station: 'Freiburg', frequenz: '122,500'}});
    assert.equal(wrong.response.fehler, 'diese Frequenz steht nicht in der Funkliste');
    assert.deepEqual(logs.filter(line => line.startsWith('COMPANION_TOOL call')), [
        'COMPANION_TOOL call name=standby_frequenz station="Freiburg ATIS" frequenz="129,075" proposal="Freiburg ATIS 129,075 ins Standby von COM 1"',
        'COMPANION_TOOL call name=standby_frequenz station="Freiburg" frequenz="122,500" fehler="diese Frequenz steht nicht in der Funkliste"']);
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

test('nachschlagen: offered only with place knowledge; by name near the aircraft, with fact sheet and sections; honest when nothing is found', async () => {
    const asked = [];
    const placeKnowledge = {
        lookup: async request => { asked.push(request); return request.name === 'Feldberg'
            ? {status: 'ok', title: 'Feldberg (Schwarzwald)', text: 'Der Feldberg ist mit 1493 m der höchste Berg des Schwarzwalds.', language: 'de', qid: 'Q694'} : {status: 'none'}; },
        details: async request => { asked.push(request); return {status: 'ok', steckbrief: {'Höhe über dem Meer': '1493 m'}, sections: [{name: 'Geschichte', index: '1'}]}; },
        section: async request => (request.name === 'Geschichte' ? {status: 'ok', name: 'Geschichte', text: 'Skisport seit 1891.'} : {status: 'unknown_section'}),
        known: () => null};
    const {box, sample} = setup({placeKnowledge});
    assert.ok(!setup().box.declarations().some(d => d.name === 'nachschlagen'));
    assert.ok(box.declarations().some(d => d.name === 'nachschlagen'));
    assert.ok(box.promptLines().some(line => /so viel, wie jemand mit deinem Hintergrund/.test(line)));
    box.observe(sample({onGround: false}));
    assert.deepEqual((await box.run({name: 'nachschlagen', args: {ziel: 'Feldberg', art: 'berg'}})).response,
        {nachgeschlagen: {name: 'Feldberg (Schwarzwald)', kurz: 'Der Feldberg ist mit 1493 m der höchste Berg des Schwarzwalds.', kennung: 'Q694', quelle: 'Wikipedia',
            steckbrief: {'Höhe über dem Meer': '1493 m'}, abschnitte: ['Geschichte']}});
    assert.deepEqual(asked[0], {name: 'Feldberg', kind: 'mountain', lat: 48, lon: 7.8, radiusKm: 40, timeoutMs: 4000, localLanguage: 'de'});
    assert.deepEqual(asked[1], {language: 'de', title: 'Feldberg (Schwarzwald)', qid: 'Q694', timeoutMs: 4000});
    // Rückfrage nach dem Weiterfliegen: derselbe Eintrag ohne neuen Abruf, auch unter Titel oder Kennung; ein Abschnitt dazu.
    box.observe(sample({onGround: false, lat: 48.6}));
    assert.equal((await box.run({name: 'nachschlagen', args: {ziel: 'Q694'}})).response.nachgeschlagen.name, 'Feldberg (Schwarzwald)');
    assert.deepEqual((await box.run({name: 'nachschlagen', args: {ziel: 'Feldberg (Schwarzwald)', abschnitt: 'Geschichte'}})).response,
        {nachgeschlagen: {name: 'Feldberg (Schwarzwald)', abschnitt: 'Geschichte', text: 'Skisport seit 1891.', steckbrief: {'Höhe über dem Meer': '1493 m'}, quelle: 'Wikipedia'}});
    const unknown = (await box.run({name: 'nachschlagen', args: {ziel: 'Feldberg', abschnitt: 'Sport'}})).response;
    assert.equal(unknown.hinweis, 'diesen Abschnitt gibt es nicht, hier die Übersicht');
    assert.deepEqual(unknown.nachgeschlagen.abschnitte, ['Geschichte']);
    assert.equal(unknown.nachgeschlagen.steckbrief['Höhe über dem Meer'], '1493 m');
    assert.equal(asked.length, 2);
    assert.deepEqual((await box.run({name: 'nachschlagen', args: {ziel: 'Atlantis'}})).response, {status: 'dazu nichts Verlässliches gefunden', hinweis: 'sag ehrlich, dass du darüber nichts findest'});
    placeKnowledge.lookup = async () => ({status: 'ok', title: 'Teatro Colón', text: 'The Teatro Colón is the main opera house in Buenos Aires.', language: 'en'});
    assert.equal((await box.run({name: 'nachschlagen', args: {ziel: 'Teatro Colón'}})).response.nachgeschlagen.quelle, 'englische Wikipedia');
});

test('rausschauen numbers what it shows; nachschlagen takes the number with the map name, kind and point; ids from a fact sheet are followed directly', async () => {
    const asked = [];
    const placeKnowledge = {
        lookup: async request => { asked.push(request); return {status: 'ok', title: request.name, text: `${request.name} ist ein Ort.`, language: 'de', qid: 'Q2833'}; },
        details: async () => ({status: 'ok', steckbrief: {'Bürgermeister oder Regierungschef': 'Martin Horn (Q52733438)'}, sections: []}),
        entity: async request => { asked.push(request); return {status: 'ok', title: 'Martin Horn (Politiker)', text: 'Martin Horn ist Oberbürgermeister.', language: 'de', qid: request.qid}; },
        known: () => null};
    const {box, sample} = setup({placeKnowledge, createSurroundings: () => ({lookup: async () => ({status: 'ok', features: [
        {kind: 'place', unique: true, label: 'Ort', name: 'Freiburg im Breisgau', distanceNm: 1.4, side: 'rechts', at: {lat: 47.99, lon: 7.85}},
        {kind: 'mountain', unique: true, label: 'Berg', name: 'Schauinsland', distanceNm: 6.2, side: 'hinten rechts', at: {lat: 47.91, lon: 7.9}},
        {kind: 'road', unique: true, label: 'Strasse', name: 'A 5', distanceNm: 2, side: 'links'}]})})});
    box.observe(sample({onGround: false}));
    const out = (await box.run({name: 'rausschauen', args: {richtung: 'rundum'}})).response;
    assert.deepEqual(out.objekte, [{nummer: 'o1', name: 'Freiburg im Breisgau', art: 'ort'}, {nummer: 'o2', name: 'Schauinsland', art: 'berg'}]);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(asked.map(r => r.name), ['Freiburg im Breisgau'], 'the first is quietly preloaded');
    const city = (await box.run({name: 'nachschlagen', args: {ziel: 'o1'}})).response.nachgeschlagen;
    assert.equal(city.steckbrief['Bürgermeister oder Regierungschef'], 'Martin Horn (Q52733438)');
    assert.equal(asked.length, 1, 'the preload is the answer');
    assert.deepEqual(asked[0], {name: 'Freiburg im Breisgau', kind: 'place', lat: 47.99, lon: 7.85, radiusKm: 40, timeoutMs: 4000, localLanguage: 'de', nearKm: 2});
    await box.run({name: 'nachschlagen', args: {ziel: 'O2'}});
    assert.deepEqual([asked[1].name, asked[1].kind, asked[1].lat], ['Schauinsland', 'mountain', 47.91]);
    const mayor = (await box.run({name: 'nachschlagen', args: {ziel: 'Q52733438'}})).response.nachgeschlagen;
    assert.equal(mayor.name, 'Martin Horn (Politiker)');
    assert.deepEqual(asked[2], {qid: 'Q52733438', localLanguage: 'de', timeoutMs: 4000});
    assert.deepEqual((await box.run({name: 'nachschlagen', args: {ziel: 'o9'}})).response, {fehler: 'diese Nummer ist nicht mehr bekannt', hinweis: 'schau nochmal raus'});
    // Der Verlauf trägt nur Text: Nummern und Kennungen stehen im Systemtext, der zuletzt benutzte Eintrag vorn.
    const lines = box.promptLines().join('\n');
    assert.match(lines, /Zuletzt draußen gesehen.*"nummer":"o1","name":"Freiburg im Breisgau","art":"ort"/);
    assert.match(lines, /Zuletzt nachgeschlagen.*\[\{"name":"Martin Horn \(Politiker\)","kennung":"Q52733438"[^\]]*?\},\{"name":"Schauinsland"/);
    assert.match(lines, /"name":"Freiburg im Breisgau","kennung":"Q2833","verweise":\{"Bürgermeister oder Regierungschef":"Martin Horn \(Q52733438\)"\}/);
});

test('rausschauen adds towers, wind and articles from the further sight; an article named like a map object gives that object its id; unnamed things are not looked up', async () => {
    const asked = [];
    const placeKnowledge = {
        lookup: async request => { asked.push(['lookup', request.name]); return {status: 'none'}; },
        entity: async request => { asked.push(['entity', request.qid]); return {status: 'ok', title: 'Sender Brandenkopf', text: 'Der Sender Brandenkopf ist ein Sendeturm.', language: 'de', qid: request.qid}; },
        details: async () => ({status: 'ok', steckbrief: {}, sections: []}),
        nearby: async () => ({status: 'ok', pages: [{title: 'Brandenkopf', lat: 48.338, lon: 8.158, type: 'mountain', description: 'Berg', qid: 'Q885310'},
            {title: 'Sender Brandenkopf', lat: 48.3383, lon: 8.1587, type: 'building', description: 'Sendeturm', qid: 'Q2270139'}]}),
        known: () => null};
    const empty = Buffer.from(JSON.stringify({infra: {poi: [{infra_type: 'telecom', man_made: 'mast', lat: 48.344, lon: 8.176}], clusters: []}, core: {obs: []}}));
    const {box, sample} = setup({placeKnowledge, fetchRemote: async () => ({ok: true, arrayBuffer: async () => empty.buffer.slice(empty.byteOffset, empty.byteOffset + empty.length)}),
        createSurroundings: () => ({lookup: async () => ({status: 'ok', features: [
            {kind: 'mountain', unique: true, label: 'Berg', name: 'Brandenkopf', distanceNm: 1.1, side: 'vorne links', at: {lat: 48.338, lon: 8.158}}]})})});
    box.observe(sample({onGround: false, lat: 48.345, lon: 8.18, hdg: 300}));
    const out = (await box.run({name: 'rausschauen', args: {}})).response;
    assert.deepEqual(out.objekte.map(o => [o.nummer, o.name, o.art]), [['o1', 'Brandenkopf', 'berg'], ['o2', undefined, 'mast'], ['o3', 'Sender Brandenkopf', 'bauwerk']]);
    assert.equal(out.objekte[2].beschreibung, 'Sendeturm');
    assert.match(out.objekte[1].wo, /links, ca\. 0,\d NM/);
    await new Promise(resolve => setImmediate(resolve));
    await box.run({name: 'nachschlagen', args: {ziel: 'o1'}}); // vorgeladen beim Rausschauen
    await box.run({name: 'nachschlagen', args: {ziel: 'o3'}});
    assert.deepEqual(asked, [['entity', 'Q885310'], ['entity', 'Q2270139']], 'both by their id, no name search');
    assert.equal((await box.run({name: 'nachschlagen', args: {ziel: 'o2'}})).response.status, 'dazu nichts Verlässliches gefunden');
    assert.equal(asked.length, 2);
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

test('erinnern_ort for a river: asks back, then fires when the map shows the river below (not from Wikipedia)', async () => {
    const requests = [];
    let below = [];
    const {box, sample, advance} = setup({createSurroundings: () => ({lookup: async (position, request) => {
        requests.push(request);
        return {status: 'ok', features: below};
    }})});
    box.observe(sample({onGround: false, gsKts: 100}));
    assert.equal((await box.run({name: 'erinnern_ort', args: {ort: 'Rhein', art: 'fluss', minuten_vorher: 5, worum: 'x'}})).response.fehler,
        'bei Flüssen, Straßen und Grenzen geht nur beim Überfliegen');
    const out = await box.run({name: 'erinnern_ort', args: {ort: 'den Rhein', art: 'fluss', worum: 'Foto vom Rhein'}});
    assert.equal(out.proposal.question, 'Soll ich dich erinnern, wenn wir über den Rhein fliegen?');
    await out.proposal.apply();
    below = [{kind: 'river', name: 'Kinzig', distanceNm: 0.2}];
    advance(16000);
    assert.equal(box.observe(sample({onGround: false}), {available: true}), null);
    await new Promise(r => setImmediate(r));
    assert.deepEqual(requests.at(-1), {direction: 'below', kinds: ['river']});
    advance(5000);
    below = [{kind: 'river', name: 'Rhein', distanceNm: 0.4}];
    box.observe(sample({onGround: false}), {available: true});
    await new Promise(r => setImmediate(r));
    assert.equal(requests.length, 1, 'checked at most every 15 s');
    advance(11000);
    box.observe(sample({onGround: false}), {available: true});
    await new Promise(r => setImmediate(r));
    assert.deepEqual(box.observe(sample({onGround: false}), {available: true}).facts, {worum: 'Foto vom Rhein', ort: 'den Rhein'});
});

test('erinnern_ort at a country border: fires within about 1 NM of the border to that country only (field test v732)', async () => {
    let border = {status: 'ok', distanceM: 9000, codes: ['FRA']};
    const asked = [];
    const {box, sample, advance} = setup({createSurroundings: () => ({lookup: async () => ({status: 'ok', features: []}),
        borderNear: async (position, request) => { asked.push(request.country); return border; }})});
    box.observe(sample({onGround: false, gsKts: 100}));
    const out = await box.run({name: 'erinnern_ort', args: {ort: 'die Grenze zu Frankreich', art: 'grenze', land: 'fra', worum: 'Transponder'}});
    assert.equal(out.proposal.question, 'Soll ich dich erinnern, wenn wir über die Grenze zu Frankreich fliegen?');
    await out.proposal.apply();
    advance(16000);
    box.observe(sample({onGround: false}), {available: true});
    await new Promise(r => setImmediate(r));
    assert.deepEqual(asked, ['FRA']);
    assert.equal(box.observe(sample({onGround: false}), {available: true}), null, '9 km away: not yet');
    border = {status: 'ok', distanceM: 1500, codes: ['FRA']};
    advance(16000);
    box.observe(sample({onGround: false}), {available: true});
    await new Promise(r => setImmediate(r));
    assert.deepEqual(box.observe(sample({onGround: false}), {available: true}).facts, {worum: 'Transponder', ort: 'die Grenze zu Frankreich'});
    assert.equal((await box.run({name: 'erinnern_ort', args: {ort: 'Grenze', art: 'grenze', land: 'Frankreich', worum: 'x'}})).response.fehler, 'Land bitte als ISO-3-Code');
});

test('erinnern_ort without a kind: a river of that name in the map tiles nearby becomes a line; a repeated call reuses the found place without a new search', async () => {
    const lookups = [];
    const {box, sample} = setup({createSurroundings: () => ({lookup: async () => ({status: 'ok', features: [{kind: 'river', name: 'Kinzig', distanceNm: 3}]})}),
        placeKnowledge: {lookup: async q => { lookups.push(q.name); return lookups.length === 1 ? {status: 'ok', title: 'Brandenkopf', description: 'Berg', at: {lat: 48.33, lon: 8.15}} : {status: 'none'}; }}});
    box.observe(sample({onGround: false, gsKts: 100}));
    const river = await box.run({name: 'erinnern_ort', args: {ort: 'Kinzig', worum: 'Foto'}});
    assert.equal(river.proposal.question, 'Soll ich dich erinnern, wenn wir über Kinzig fliegen?');
    assert.match(river.proposal.label, /Überfliegen/);
    assert.deepEqual(lookups, [], 'a line from the tiles needs no Wikipedia');
    const first = await box.run({name: 'erinnern_ort', args: {ort: 'Brandenkopf', worum: 'Funk'}});
    assert.match(first.proposal.question, /^Brandenkopf, Berg: Soll ich dich erinnern/);
    // Der Vorschlag ging verloren (Ruhe); das Modell ruft erneut auf, die Suche fände diesmal nichts.
    const again = await box.run({name: 'erinnern_ort', args: {ort: 'Brandenkopf', worum: 'Funk'}});
    assert.match(again.proposal.question, /^Brandenkopf, Berg: Soll ich dich erinnern/);
    assert.deepEqual(lookups, ['Brandenkopf'], 'no second search');
});

test('erinnern_ort for a motorway by its number: the map name "Autobahn A 81" matches "A81", not "A8"', async () => {
    let below = [];
    const {box, sample, advance} = setup({createSurroundings: () => ({lookup: async () => ({status: 'ok', features: below})})});
    box.observe(sample({onGround: false, gsKts: 100}));
    for (const ort of ['A8', 'A81']) await (await box.run({name: 'erinnern_ort', args: {ort, art: 'strasse', worum: ort}})).proposal.apply();
    below = [{kind: 'road', name: 'Autobahn A 81', distanceNm: 0.3}];
    advance(16000);
    box.observe(sample({onGround: false}), {available: true});
    await new Promise(r => setImmediate(r));
    const event = box.observe(sample({onGround: false}), {available: true});
    assert.deepEqual(event.facts, {worum: 'A81', ort: 'A81'});
    box.done(event);
    assert.equal(box.observe(sample({onGround: false}), {available: true}), null, 'A8 is not below');
});

// ---- Etappe 6: Flug gestalten -----------------------------------------------------------------
function goalSetup({routeActive = false, directFails = false} = {}) {
    let marked = null;
    const calls = [];
    const flightGoal = {
        get: () => marked,
        set: async goal => { calls.push(['set', goal.name]); marked = goal; return {ok: true}; },
        clear: async () => { calls.push(['clear']); marked = null; return {ok: true}; },
        directTo: async goal => { calls.push(['direct', goal.name]); return directFails ? {ok: false, error: 'live_position_required'} : {ok: true}; },
        routeActive: () => routeActive
    };
    const offered = {z1: {id: 'z1', name: 'Rheinfall', lat: 47.677, lon: 8.615, art: 'wasserfall', qid: 'Q1'}};
    const goals = {asked: [], observe() {}, reset() {},
        suggest: async (pos, {art, richtung}) => { const wish = {art, richtung}; goals.asked.push(wish); return wish.art === 'see' ? {status: 'leer'}
            : {ziele: [{nummer: 'z1', name: 'Rheinfall', art: 'wasserfall', entfernung_nm: 36, uhr: 4}]}; },
        get: id => offered[id] || null,
        offeredNamed: name => (name === 'Rheinfall' ? offered.z1 : null)};
    const airports = async () => ({byCode: code => (code === 'EDTL' ? {code, label: 'Lahr', lat: 48.369, lon: 7.828} : null)});
    const ctx = setup({flightGoal, goals, airports});
    return {...ctx, calls, goals, marked: () => marked};
}

test('ziel_vorschlagen reads the store with the wished kind; empty is said honestly; offered only with a goal store', async () => {
    const {box, goals, sample} = goalSetup();
    box.observe(sample({onGround: false, hdg: 0}));
    const names = box.declarations().map(d => d.name);
    assert.ok(names.includes('ziel_vorschlagen') && names.includes('ziel_setzen') && names.includes('direct_to'));
    assert.ok(!names.includes('ziel_entfernen'), 'nothing to remove yet');
    const found = await box.run({name: 'ziel_vorschlagen', args: {art: 'wasserfall', richtung: 'voraus'}});
    assert.equal(found.response.ziele[0].name, 'Rheinfall');
    assert.deepEqual(goals.asked[0], {art: 'wasserfall', richtung: 'voraus'});
    assert.equal((await box.run({name: 'ziel_vorschlagen', args: {art: 'see'}})).response.fehler, 'nichts Passendes in der Umgebung');
    const plain = setup();
    assert.ok(!plain.box.declarations().some(d => d.name.startsWith('ziel_') || d.name === 'direct_to'));
});

test('ziel_setzen: a proposal with place and direction; only apply marks it; then it is in the prompt and can be removed', async () => {
    const {box, calls, sample, marked} = goalSetup();
    box.observe(sample({onGround: false, hdg: 0}));
    const out = await box.run({name: 'ziel_setzen', args: {nummer: 'z1'}});
    assert.match(out.proposal.question, /^Rheinfall, \d+ Meilen auf 4 Uhr: Soll ich dir das als Ziel auf der Karte markieren\?$/);
    assert.equal(calls.length, 0, 'nothing marked before the yes');
    const applied = await out.proposal.apply();
    assert.equal(applied.ziel, 'Rheinfall');
    // Gleich danach die Direct-To-Frage als eigener Vorschlag (User 17.12.2026).
    assert.equal(applied.folgefrage.name, 'direct_to');
    assert.equal(applied.folgefrage.lead, 'Ist markiert.');
    assert.match(applied.folgefrage.question, /^Soll ich dir gleich ein Direct-To dahin eintragen\?$/);
    assert.match(applied.folgefrage.key, /^direct\|/);
    assert.equal(marked().qid, 'Q1');
    assert.ok(box.promptLines().some(line => line.startsWith('Ziel für diesen Flug') && line.includes('Rheinfall')));
    assert.ok(box.declarations().some(d => d.name === 'ziel_entfernen'));
    const removed = await box.run({name: 'ziel_entfernen', args: {}});
    assert.equal(removed.response.status, 'Markierung entfernt');
    assert.equal(marked(), null);
});

test('while the last change can be undone, ziel_entfernen is not offered, only rueckgaengig (field test v732)', async () => {
    let t = 0;
    let marked = null;
    const flightGoal = {get: () => marked, set: async goal => { marked = goal; return {ok: true}; }, clear: async () => { marked = null; return {ok: true}; },
        directTo: async () => ({ok: true}), routeActive: () => false,
        save: () => ({goal: marked, stamp: marked?.name || ''}), restore: saved => { marked = saved.goal; return {ok: true}; }};
    const offered = {z1: {id: 'z1', name: 'Rheinfall', lat: 47.677, lon: 8.615, art: 'wasserfall', qid: 'Q1'}};
    const {box, sample} = setup({now: () => t, flightGoal, goals: {observe() {}, reset() {}, get: id => offered[id] || null, offeredNamed: () => null}});
    box.observe(sample({onGround: false, hdg: 0}));
    await (await box.run({name: 'ziel_setzen', args: {nummer: 'z1'}})).proposal.apply();
    const names = () => box.declarations().map(d => d.name);
    assert.ok(names().includes('rueckgaengig'));
    assert.ok(!names().includes('ziel_entfernen'), '„nimm das zurück“ cannot remove the goal without a question');
    t += 5 * 60 * 1000 + 1;
    assert.ok(!names().includes('rueckgaengig'));
    assert.ok(names().includes('ziel_entfernen'), 'after the undo window removing comes back');
});

test('ziel_setzen by airfield code from the catalog; unknown places are not guessed', async () => {
    const {box, sample} = goalSetup();
    box.observe(sample({onGround: false}));
    const lahr = await box.run({name: 'ziel_setzen', args: {ort: 'edtl'}});
    assert.match(lahr.proposal.label, /Lahr/);
    const byName = await box.run({name: 'ziel_setzen', args: {ort: 'Rheinfall'}});
    assert.equal(byName.proposal.key, 'goal|47.677,8.615', 'an offered goal named exactly is taken as offered');
    const unknown = await box.run({name: 'ziel_setzen', args: {nummer: 'z9'}});
    assert.equal(unknown.response.fehler, 'Ziel nicht sicher gefunden');
});

test('direct_to: to the marked goal by default, warns when it replaces a route, reports a failure', async () => {
    const {box, sample, calls} = goalSetup({routeActive: true, directFails: true});
    box.observe(sample({onGround: false}));
    assert.equal((await box.run({name: 'direct_to', args: {}})).response.fehler, 'noch kein Ziel gewählt');
    await (await box.run({name: 'ziel_setzen', args: {nummer: 'z1'}})).proposal.apply();
    const out = await box.run({name: 'direct_to', args: {}});
    assert.equal(out.proposal.question, 'Rheinfall: Soll ich dir von hier aus ein Direct-To auf die Karte legen? Deine bisherige Route wird dabei ersetzt.');
    await assert.rejects(out.proposal.apply(), /live_position_required/);
    assert.deepEqual(calls.at(-1), ['direct', 'Rheinfall']);
});

test('merken dauerhaft goes to long-term memory; without it or on failure only this flight', async () => {
    const kept = [];
    const {box, sample, logs} = setup({keep: text => { kept.push(text); return text === 'kaputt' ? {fehler: 'aus'} : {status: 'dauerhaft gemerkt'}; }});
    box.observe(sample());
    assert.equal((await box.run({name: 'merken', args: {inhalt: 'er trinkt gern Cappuccino', dauerhaft: true}})).response.status, 'dauerhaft gemerkt');
    assert.equal((await box.run({name: 'merken', args: {inhalt: 'Tankstopp in Lahr'}})).response.status, 'für diesen Flug gemerkt');
    const failed = await box.run({name: 'merken', args: {inhalt: 'kaputt', dauerhaft: true}});
    assert.equal(failed.response.status, 'für diesen Flug gemerkt');
    assert.equal(failed.response.dauerhaft_nicht, 'aus');
    assert.deepEqual(kept, ['er trinkt gern Cappuccino', 'kaputt']);
    assert.match(box.promptLines().join('\n'), /Tankstopp in Lahr/);
    assert.ok(logs.some(line => /COMPANION_TOOL keep ok=true/.test(line)));
});

test('transcription names come from the marked goal, offered goals and the radio list, without duplicates', async () => {
    const {box, sample} = goalSetup();
    box.observe(sample({onGround: false}));
    await box.run({name: 'ziel_vorschlagen', args: {}});
    const goal = await box.run({name: 'ziel_setzen', args: {nummer: 'z1'}});
    await goal.proposal.apply();
    const names = box.transcriptionNames();
    assert.equal(names[0], 'Rheinfall');
    assert.equal(new Set(names).size, names.length);
    assert.ok(names.length <= 24);
});

test('einkehr_suchen asks the dining source at a named place, the marked goal or here; empty is said carefully', async () => {
    const asked = [];
    const dining = {near: async place => { asked.push(place); return place.name === 'Rheinfall'
        ? {status: 'ok', list: [{name: 'Fliegerklause', art: 'Restaurant', entfernung_m: 150, lat: 1, lon: 2}]} : {status: 'leer'}; }};
    const {box, sample} = goalSetup();
    const plain = setup({dining});
    plain.box.observe(plain.sample({onGround: false}));
    const here = await plain.box.run({name: 'einkehr_suchen', args: {}});
    assert.equal(asked[0].name, 'hier');
    assert.deepEqual(here.response.einkehr, []);
    assert.match(here.response.hinweis, /nicht sicher/);
    const withGoal = setup({dining, flightGoal: {get: () => ({name: 'Rheinfall', lat: 47.677, lon: 8.615}), set: async () => ({ok: true}), clear: async () => ({ok: true}), directTo: async () => ({ok: true}), routeActive: () => false}, goals: {observe() {}, reset() {}, suggest: async () => ({status: 'leer'}), get: () => null, offeredNamed: () => null}});
    withGoal.box.observe(withGoal.sample({onGround: false}));
    const found = await withGoal.box.run({name: 'einkehr_suchen', args: {}});
    assert.deepEqual(found.response.einkehr, [{name: 'Fliegerklause', art: 'Restaurant', entfernung_m: 150}]);
    assert.ok(withGoal.box.declarations().some(d => d.name === 'einkehr_suchen'));
    const missing = await plain.box.run({name: 'einkehr_suchen', args: {ort: 'Nirgendwo'}});
    assert.ok(missing.response.fehler);
});

test('destination ask: once per flight after a settling time, never with a goal, a route or quiet', () => {
    let route = false;
    const flightGoal = {get: () => null, set: async () => ({ok: true}), clear: async () => ({ok: true}), directTo: async () => ({ok: true}), routeActive: () => route};
    const goals = {observe() {}, reset() {}, suggest: async () => ({status: 'leer'}), get: () => null, offeredNamed: () => null};
    const {box, sample, advance, logs} = setup({flightGoal, goals});
    assert.equal(box.observe(sample(), {available: true}), null, 'not right away');
    advance(30000);
    assert.equal(box.observe(sample(), {available: true}), null);
    advance(20000);
    assert.deepEqual(box.observe(sample(), {available: true}), {kind: 'destination', facts: {}});
    advance(60000);
    assert.equal(box.observe(sample(), {available: true}), null, 'only once');
    assert.ok(logs.some(line => line === 'COMPANION_TOOL destination_ask'));
    box.observe(sample({completedFlight: {runwayCode: 'EDTF'}}), {available: true});
    route = true;
    advance(60000);
    assert.equal(box.observe(sample(), {available: true}), null, 'a route is a plan');
    route = false;
    box.reset();
    box.observe(sample(), {available: true});
    advance(50000);
    assert.equal(box.observe(sample(), {available: true, quiet: true}), null, 'quiet: no ask');
    box.reset();
    box.observe(sample(), {available: false});
    advance(50000);
    assert.equal(box.observe(sample(), {available: false}), null, 'not while blocked');
});

test('initiative 0: no destination ask, reminders and traffic stay (plan §23.2)', () => {
    const flightGoal = {get: () => null, set: async () => ({ok: true}), clear: async () => ({ok: true}), directTo: async () => ({ok: true}), routeActive: () => false};
    const goals = {observe() {}, reset() {}, suggest: async () => ({status: 'leer'}), get: () => null, offeredNamed: () => null};
    const {box, sample, advance} = setup({flightGoal, goals});
    box.observe(sample(), {available: true, reserved: true});
    advance(60000);
    assert.equal(box.observe(sample(), {available: true, reserved: true}), null, 'reserved: no ask');
    assert.deepEqual(box.observe(sample(), {available: true}), {kind: 'destination', facts: {}}, 'raised again: today\'s behaviour');
    const own = setup();
    own.box.observe(own.sample(), {available: true, reserved: true});
    return own.box.run({name: 'erinnern', args: {minuten: 1, worum: 'Motorcheck'}}).then(() => {
        own.advance(61000);
        assert.equal(own.box.observe(own.sample(), {available: true, reserved: true})?.kind, 'reminder', 'an ordered reminder still comes');
    });
});

test('forgetNote drops exactly the flight note with that text (audit v728)', async () => {
    const {box, sample} = setup({keep: async () => ({status: 'dauerhaft gemerkt'})});
    box.observe(sample());
    await box.run({name: 'merken', args: {inhalt: 'er trinkt gern Cappuccino', dauerhaft: true}});
    await box.run({name: 'merken', args: {inhalt: 'Tankstopp in Lahr'}});
    assert.equal(box.forgetNote('er  trinkt gern Cappuccino'), true);
    assert.equal(box.forgetNote('Cappuccino'), false, 'no similarity search');
    const lines = box.promptLines().join('\n');
    assert.doesNotMatch(lines, /Cappuccino/);
    assert.match(lines, /Tankstopp in Lahr/);
});

// ---- Paket D (Umbauplan §23.6) ---------------------------------------------------------------
test('destination ask: a failed playback asks once more after 30 s, never a third time; a heard ask stays once', () => {
    const flightGoal = {get: () => null, set: async () => ({ok: true}), clear: async () => ({ok: true}), directTo: async () => ({ok: true}), routeActive: () => false};
    const goals = {observe() {}, reset() {}, suggest: async () => ({status: 'leer'}), get: () => null, offeredNamed: () => null};
    const {box, sample, advance, logs} = setup({flightGoal, goals});
    box.observe(sample(), {available: true});
    advance(50000);
    const first = box.observe(sample(), {available: true});
    assert.equal(first.kind, 'destination');
    box.failed({kind: 'destination', facts: {}});
    assert.equal(box.observe(sample(), {available: true}), null, 'another event is no retry');
    box.failed(first);
    advance(20000);
    assert.equal(box.observe(sample(), {available: true}), null, 'not before 30 s');
    advance(11000);
    const second = box.observe(sample(), {available: true});
    assert.equal(second?.kind, 'destination');
    assert.ok(logs.includes('COMPANION_TOOL destination_retry kind=destination'));
    assert.ok(logs.includes('COMPANION_TOOL destination_ask try=2'));
    box.failed(second);
    advance(120000);
    assert.equal(box.observe(sample(), {available: true}), null, 'at most two tries');
    box.reset();
    box.observe(sample(), {available: true});
    advance(50000);
    assert.equal(box.observe(sample(), {available: true})?.kind, 'destination', 'a new flight starts over');
});

test('standby for a station outside the radio list: from the nearest catalog by name or ICAO, with distance in the question', async () => {
    const catalog = [{icao: 'EDTD', name: 'Donaueschingen-Villingen', distNm: 12.2, freqs: [{label: 'INFO', value: '124.330'}]},
        {icao: 'EDTF', name: 'Freiburg', distNm: 27.6, freqs: [{label: 'TWR', value: '118.255'}, {label: 'ATIS', value: '129.075'}]}];
    const empty = {schema: 'ga.radio-list.v1', generatedAt: 0, enroute: [], airports: [], navaids: [], waypoints: []};
    const list = require('./tracker-pax-lookups').normalizeRadioList(empty, 1_000_000);
    const {box, sample, tuned, logs} = setup({radioList: () => list, radioCatalog: () => catalog});
    box.observe(sample());
    const named = await box.run({name: 'standby_frequenz', args: {station: 'Freiburg Turm'}});
    assert.equal(named.proposal.question, 'Laut Flugplatzverzeichnis, 28 Meilen entfernt: Soll ich dir Freiburg Turm auf 118,255 ins Standby drehen?');
    assert.equal(tuned.length, 0, 'nothing before the yes');
    assert.ok(logs.includes('COMPANION_TOOL standby_catalog icao=EDTF nm=28'));
    const code = await box.run({name: 'standby_frequenz', args: {station: 'EDTD'}});
    assert.match(code.proposal.question, /124,33 ins Standby drehen\?$/);
    const atis = await box.run({name: 'standby_frequenz', args: {station: 'Freiburg', frequenz: '129,075'}});
    assert.match(atis.proposal.question, /Freiburg ATIS auf 129,075/);
    const wrong = await box.run({name: 'standby_frequenz', args: {station: 'Freiburg', frequenz: '122,500'}});
    assert.ok(wrong.response.fehler);
    const unknown = await box.run({name: 'standby_frequenz', args: {station: 'Mond Turm'}});
    assert.ok(unknown.response.fehler, 'no guess');
    // Steht die Station in der Funkliste, bleibt es bei der Liste.
    const listed = setup({radioCatalog: () => catalog});
    listed.box.observe(listed.sample());
    assert.equal((await listed.box.run({name: 'standby_frequenz', args: {station: 'Freiburg Turm'}})).proposal.question,
        'Soll ich dir Freiburg Turm auf 118,255 ins Standby drehen?');
});

test('direct-to without a marked goal marks the goal first, the direct-to comes as the follow-up question (field test v732)', async () => {
    let marked = null;
    const moves = [];
    const flightGoal = {get: () => marked, set: async goal => { moves.push('set'); marked = goal; return {ok: true}; }, clear: async () => ({ok: true}),
        directTo: async () => { moves.push('direct'); return {ok: true}; }, routeActive: () => false};
    const placeKnowledge = {lookup: async () => ({status: 'ok', title: 'Triberg im Schwarzwald', at: {lat: 48.13, lon: 8.23}})};
    const {box, sample} = setup({placeKnowledge, flightGoal, goals: {observe() {}, reset() {}, get: () => null, offeredNamed: () => null}});
    box.observe(sample({onGround: false, lat: 48.28, lon: 8.43, hdg: 0}));
    const first = await box.run({name: 'direct_to', args: {ort: 'Triberg'}});
    assert.match(first.proposal.question, /^Triberg im Schwarzwald, \d+ Meilen auf \d+ Uhr: Soll ich dir das als Ziel auf der Karte markieren\?$/);
    assert.equal(first.proposal.label, 'Ziel auf der Karte: Triberg im Schwarzwald');
    assert.equal(first.proposal.as, 'ziel_setzen', 'a yes via ziel_setzen is the same proposal');
    assert.deepEqual(moves, [], 'nothing before the yes');
    const applied = await first.proposal.apply();
    assert.deepEqual(moves, ['set'], 'only the mark, no direct-to yet');
    assert.equal(applied.folgefrage.name, 'direct_to');
    assert.equal(applied.folgefrage.question, 'Soll ich dir gleich ein Direct-To dahin eintragen?');
    await applied.folgefrage.apply();
    assert.deepEqual(moves, ['set', 'direct']);
    // Mit markiertem Ziel bleibt direct_to das Direct-To.
    const second = await box.run({name: 'direct_to', args: {}});
    assert.equal(second.proposal.question, 'Triberg im Schwarzwald: Soll ich dir von hier aus ein Direct-To auf die Karte legen?');
});

test('a place with a same-named airfield nearby offers the airfield in the fixed question; without one it stays the place', async () => {
    const field = {code: 'EDTF', label: 'Freiburg', name: 'freiburg', city: 'freiburg im breisgau', category: 'airfield', lat: 48.0225, lon: 7.8325, limited: false};
    const heli = {code: 'EDHF', label: 'Freiburg Uniklinik', name: 'freiburg uniklinik', city: 'freiburg', category: 'heli', lat: 47.99, lon: 7.84, limited: false};
    const airports = async () => ({byCode: () => null, nearby: (at, radius) => (radius >= 15000 && Math.abs(at.lat - 48) < 0.2 ? [heli, field] : [])});
    const looked = [];
    const placeKnowledge = {lookup: async q => { looked.push(q.name); return q.name === 'Freiburg'
        ? {status: 'ok', title: 'Freiburg im Breisgau', at: {lat: 47.995, lon: 7.85}, description: 'Stadt in Baden-Württemberg'}
        : {status: 'ok', title: 'Triberg im Schwarzwald', at: {lat: 48.13, lon: 8.23}}; }};
    let marked = null;
    const flightGoal = {get: () => marked, set: async () => ({ok: true}), clear: async () => ({ok: true}), directTo: async () => ({ok: true}), routeActive: () => false};
    const {box, sample, logs} = setup({airports, placeKnowledge, flightGoal, goals: {observe() {}, reset() {}, get: () => null, offeredNamed: () => null}});
    box.observe(sample({onGround: false, lat: 48.28, lon: 8.43, hdg: 0}));
    const goal = await box.run({name: 'ziel_setzen', args: {ort: 'Freiburg'}});
    assert.match(goal.proposal.question, /^Freiburg, Flugplatz EDTF, \d+ Meilen auf \d+ Uhr: Soll ich dir das als Ziel auf der Karte markieren\?$/);
    assert.ok(logs.includes('COMPANION_TOOL goal_airfield icao=EDTF'));
    marked = {name: 'Winzeln', lat: 48.28, lon: 8.43};
    const direct = await box.run({name: 'direct_to', args: {ort: 'Freiburg'}});
    assert.equal(direct.proposal.question, 'Freiburg, Flugplatz EDTF: Soll ich dir von hier aus ein Direct-To auf die Karte legen?');
    assert.equal(direct.proposal.label, 'Direktroute zu Freiburg');
    const town = await box.run({name: 'direct_to', args: {ort: 'Freiburg', ortsmitte: true}});
    assert.equal(town.proposal.question, 'Freiburg im Breisgau: Soll ich dir von hier aus ein Direct-To auf die Karte legen?');
    const plain = await box.run({name: 'direct_to', args: {ort: 'Triberg'}});
    assert.equal(plain.proposal.question, 'Triberg im Schwarzwald: Soll ich dir von hier aus ein Direct-To auf die Karte legen?', 'no airfield: the place');
});


// ---- Paket F (Umbauplan §23.8): Höhe, Bestätigung, Fehler im Log ----
function fly(env, altFt, aglFt = altFt - 800, seconds = 1) {
    let event = null;
    for (let i = 0; i < seconds; i++) {
        env.advance(1000);
        event = env.box.observe(env.sample({onGround: false, altFt, aglFt, gsKts: 100}), {available: true}) || event;
    }
    return event;
}

test('erinnern_hoehe unter: MSL by default, debounced, fires once, again only after a return above the limit', async () => {
    const env = setup();
    fly(env, 3000);
    const set = await env.box.run({name: 'erinnern_hoehe', args: {art: 'unter', hoehe_ft: 2400}});
    assert.equal(set.final, true);
    assert.match(set.confirm, /unter 2400 Fuß/);
    assert.match(set.response.hoehe, /unter 2400 ft über dem Meer \(MSL\)/);
    assert.match(env.box.promptLines().join('\n'), /unter 2400 ft über dem Meer/);
    assert.ok(env.logs.some(line => /reminder kind=altitude mode=unter ref=msl/.test(line)));
    assert.ok(env.logs.some(line => /call name=erinnern_hoehe art="unter" hoehe_ft="2400" status=/.test(line)));
    // AGL unter 2400 (3000 MSL, 2200 AGL) löst nichts aus: Standard ist MSL.
    assert.equal(fly(env, 3000, 2200, 5), null);
    assert.equal(fly(env, 2380, 1600, 2), null, 'only 2 s below: debounced');
    const event = fly(env, 2380, 1600, 2);
    assert.equal(event.kind, 'reminder');
    assert.match(event.facts.hoehe_jetzt, /2380 ft MSL/);
    assert.match(event.facts.hoehe_meldung, /unter 2400 Fuß, bei 2380 Fuß/);
    env.box.done(event);
    assert.equal(fly(env, 2300, 1500, 10), null, 'still below: not again');
    assert.equal(fly(env, 2450, 1650, 4), null, 'back above re-arms');
    assert.equal(fly(env, 2350, 1550, 4).kind, 'reminder', 'below again: fires again');
});

test('erinnern_hoehe halten: holds the altitude at creation ±100 ft, reports climbing and sinking, re-arms in the band', async () => {
    const env = setup();
    fly(env, 3487);
    const set = await env.box.run({name: 'erinnern_hoehe', args: {art: 'halten'}});
    assert.match(set.response.hoehe, /3490 ft halten, ±100 ft/);
    assert.match(set.confirm, /mehr als 100 Fuß von 3490 Fuß/);
    assert.equal(fly(env, 3570, 2770, 6), null, 'inside the band');
    const up = fly(env, 3610, 2810, 4);
    assert.match(up.facts.abweichung, /\+120 ft, gestiegen/);
    assert.match(up.facts.hoehe_meldung, /120 Fuß über 3490 Fuß/);
    env.box.done(up);
    assert.equal(fly(env, 3620, 2820, 5), null);
    assert.equal(fly(env, 3500, 2700, 4), null, 'back in the band');
    const down = fly(env, 3370, 2570, 4);
    assert.match(down.facts.abweichung, /-120 ft, gesunken/);
    // Genannte Höhe, eigenes Band, über Grund nur auf ausdrücklichen Wunsch.
    const agl = await env.box.run({name: 'erinnern_hoehe', args: {art: 'halten', hoehe_ft: 1500, band_ft: 200, bezug: 'agl'}});
    assert.match(agl.response.hoehe, /1500 ft halten, ±200 ft, über Grund \(AGL\)/);
});

test('erinnern_hoehe: a condition already true waits for a return; on the ground or without height it fails audibly and is logged', async () => {
    const env = setup();
    fly(env, 2000);
    const set = await env.box.run({name: 'erinnern_hoehe', args: {art: 'unter', hoehe_ft: 2400}});
    assert.match(set.response.jetzt, /2000 ft MSL, Bedingung liegt schon an/);
    assert.equal(fly(env, 2000, 1200, 10), null);
    env.box.observe(env.sample({onGround: true}));
    const ground = await env.box.run({name: 'erinnern_hoehe', args: {art: 'halten'}});
    assert.match(ground.response.fehler, /nicht gestellt: ohne Zahl erst in der Luft/);
    assert.match(ground.failSpeak, /nicht stellen/);
    const missing = await env.box.run({name: 'erinnern_hoehe', args: {art: 'ueber'}});
    assert.match(missing.response.fehler, /Höhe in Fuß/);
    assert.ok(env.logs.some(line => /reminder_failed reason="nicht gestellt: ohne Zahl/.test(line)));
    assert.ok(env.logs.some(line => /call name=erinnern_hoehe art="ueber" fehler="Höhe in Fuß nötig"/.test(line)));
});

test('erinnern_hoehe MSL uses the indicated altitude when present, the true one otherwise', async () => {
    const env = setup();
    fly(env, 2600);
    await env.box.run({name: 'erinnern_hoehe', args: {art: 'unter', hoehe_ft: 2400}});
    let event = null;
    // Wahre Höhe 2600, Höhenmesser 2380 (anderes QNH): zählt der Höhenmesser.
    for (let i = 0; i < 5; i++) {
        env.advance(1000);
        event = env.box.observe(env.sample({onGround: false, altFt: 2600, indicatedAltFt: 2380, aglFt: 1800, gsKts: 100}), {available: true}) || event;
    }
    assert.match(event?.facts?.hoehe_meldung || '', /unter 2400 Fuß, bei 2380 Fuß/);
});

test('erinnern_hoehe set on the ground: "unter" waits until we were above once, "ueber" counts right away', async () => {
    const env = setup();
    env.box.observe(env.sample({onGround: true}));
    const below = await env.box.run({name: 'erinnern_hoehe', args: {art: 'unter', hoehe_ft: 2000}});
    assert.match(below.response.jetzt, /am Boden: Meldung erst/);
    await env.box.run({name: 'erinnern_hoehe', args: {art: 'ueber', hoehe_ft: 3000}});
    // Abheben bei 600 ft MSL: „unter 2000“ bleibt still, „über 3000“ auch.
    assert.equal(fly(env, 600, 100, 6), null);
    // Steigen über 2000: „unter“ wird scharf; über 3000 meldet „über“.
    assert.equal(fly(env, 2500, 2000, 5), null);
    const above = fly(env, 3100, 2600, 5);
    assert.match(above?.facts?.hoehe_meldung || '', /über 3000 Fuß/);
});

test('erinnern: a failed call leaves a log line without the topic; success carries a fixed confirmation', async () => {
    const env = setup();
    env.box.observe(env.sample());
    const bad = await env.box.run({name: 'erinnern', args: {worum: 'Geheimes Thema'}});
    assert.ok(bad.response.fehler);
    assert.ok(env.logs.some(line => /call name=erinnern fehler="Zeit 1 bis 180/.test(line)));
    assert.ok(env.logs.some(line => /COMPANION_TOOL reminder_failed/.test(line)));
    assert.ok(!env.logs.some(line => /Geheimes/.test(line)));
    const ok = await env.box.run({name: 'erinnern', args: {minuten: 10, worum: 'Geheimes Thema'}});
    assert.equal(ok.confirm, 'Alles klar, ich erinnere dich in 10 Minuten.');
    assert.ok(env.logs.some(line => /call name=erinnern minuten="10" status="Erinnerung gestellt"/.test(line)));
    assert.equal(env.box.flightScoped('erinnern'), true);
    assert.equal(env.box.flightScoped('erinnern_hoehe'), true);
    assert.equal(env.box.flightScoped('standby_frequenz'), true);
    assert.equal(env.box.flightScoped('nachschlagen'), false);
    assert.equal(env.box.flightScoped('merken'), false, 'merken decides per result');
    assert.equal((await env.box.run({name: 'merken', args: {inhalt: 'x'}})).flight, true);
});
