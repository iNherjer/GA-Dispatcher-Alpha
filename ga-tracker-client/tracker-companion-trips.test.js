'use strict';
// Etappe 7 „Späterer Ausflug“ (Umbauplan §21/§22): Cloud-Feld, Planen, Ergänzen, Sucher, Briefing, Zuordnung der Landung.
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../pax-companion-trips-core.js');
const {createTripCloud} = require('./tracker-companion-trips');
const {createCompanionToolbox} = require('./tracker-companion-toolbox');
const {createIndex} = require('./tracker-companion-destinations');

const FIELDS = [
    {code: 'EDTW', lat: 48.2783, lon: 8.5397, category: 'ga', name: 'winzeln schramberg', city: 'schramberg', label: 'Winzeln-Schramberg', limited: false},
    {code: 'EDTZ', lat: 47.6813, lon: 9.1374, category: 'ga', name: 'konstanz', city: 'konstanz', label: 'Konstanz', limited: false},
    {code: 'EDTL', lat: 48.3693, lon: 7.8277, category: 'ga', name: 'lahr', city: 'lahr', label: 'Lahr', limited: false}
];
const index = createIndex(FIELDS);

function fakeClient({migrated = true} = {}) {
    const state = {revision: 4, value: null, writes: 0, interleave: null};
    return {state, async read() {
        if (!migrated) return {migrated: false, revision: 0};
        const snapshot = {migrated: true, revision: state.revision, profile: {companionTrips: state.value}};
        if (state.interleave) { const run = state.interleave; state.interleave = null; run(); }
        return snapshot;
    }, async write(fields, options) {
        assert.equal(options.fieldPatch, true);
        assert.deepEqual(Object.keys(fields), ['companionTrips']);
        if (options.expectedRevision !== state.revision) { const e = new Error('conflict'); e.status = 409; throw e; }
        state.value = JSON.parse(JSON.stringify(fields.companionTrips));
        state.revision++;
        state.writes++;
        return {revision: state.revision};
    }};
}
const draft = (extra = {}) => ({id: 'trip-0001-aaaa', profileId: 'p1', at: 1000, updatedAt: 1000, status: 'planning', from: 'EDTW', to: 'EDTZ',
    activities: ['Kaffee am See'], gs: 100, dist: 40, minutes: 24, ...extra});
const tick = () => new Promise(resolve => setTimeout(resolve, 5));

test('core: validation keeps good items, drops broken ones, limits per profile and route duplicates', () => {
    const doc = core.validate({schema: core.SCHEMA, items: [draft(), {id: 'x'}, draft({id: 'trip-0002-bbbb', from: 'EDTZ', to: 'EDTZ'}), draft({id: 'trip-0001-aaaa'})]});
    assert.equal(doc.items.length, 1);
    assert.deepEqual(core.validate({schema: 'other', items: [draft()]}).items, []);
    let current = core.validate(null);
    const codes = ['EDAA', 'EDAB', 'EDAC', 'EDAD', 'EDAE', 'EDAF', 'EDAG', 'EDAH', 'EDAI', 'EDAJ', 'EDAK', 'EDAL'];
    codes.forEach((to, i) => { current = core.add(current, draft({id: `trip-${String(i).padStart(4, '0')}-cccc`, to})).doc; });
    assert.equal(core.add(current, draft({id: 'trip-9999-dddd'})).status, 'full');
    assert.equal(core.add(current, draft({id: 'trip-9999-dddd', profileId: 'p2'})).status, 'added');
    assert.equal(core.add(current, draft({id: 'trip-9999-dddd', to: 'EDAA'})).status, 'duplicate');
});

test('core: activities grow or get replaced, places are capped, planning reopens', () => {
    let doc = core.add(core.validate(null), {...draft(), status: 'ready', briefing: 'Alt und fertig geschrieben, für den Ausflug.'}).doc;
    let result = core.update(doc, 'trip-0001-aaaa', d => core.addActivity(d, 'bummeln und einkaufen', false, 2000));
    assert.deepEqual(result.row.activities, ['Kaffee am See', 'bummeln und einkaufen']);
    assert.equal(result.row.status, 'planning');
    assert.equal(result.row.updatedAt, 2000);
    assert.equal(core.update(result.doc, 'trip-0001-aaaa', d => core.addActivity(d, 'Bummeln und einkaufen', false, 3000)).status, 'unchanged');
    const merged = core.update(result.doc, 'trip-0001-aaaa', d => core.addActivity(d, 'Kaffee am See, danach Eis essen', false, 3000));
    assert.deepEqual(merged.row.activities, ['bummeln und einkaufen', 'Kaffee am See, danach Eis essen']);
    assert.equal(core.update(result.doc, 'trip-0001-aaaa', d => core.addActivity(d, 'Kaffee', false, 3000)).status, 'unchanged');
    result = core.update(result.doc, 'trip-0001-aaaa', d => core.addActivity(d, 'baden', true, 3000));
    assert.deepEqual(result.row.activities, ['baden']);
    doc = result.doc;
    for (const name of ['Mainau', 'Münster', 'Reichenau', 'Seerhein']) doc = core.update(doc, 'trip-0001-aaaa', d => core.addPlace(d, {name, art: 'Park', lat: 47.7, lon: 9.2}, 4000)).doc;
    assert.deepEqual(doc.items[0].places.map(p => p.name), ['Mainau', 'Münster', 'Reichenau']);
    assert.equal(core.matchFlight(doc, 'p1', 'EDTW', 'EDTZ').id, 'trip-0001-aaaa');
    assert.equal(core.matchFlight(doc, 'p1', 'EDTZ', 'EDTW'), null);
});

test('cloud store: writes only the field against the read revision and retries after a foreign commit', async () => {
    const client = fakeClient();
    const logs = [];
    const trips = createTripCloud({client, log: line => logs.push(line)});
    client.state.interleave = () => { client.state.revision++; };
    assert.equal((await trips.add(draft())).status, 'added');
    assert.equal(client.state.writes, 1);
    assert.ok(logs.includes('COMPANION_TRIPS conflict retry=1'));
    assert.ok(!logs.some(line => line.includes('Kaffee')));
    assert.equal((await trips.add(draft({id: 'trip-0003-cccc'}))).status, 'duplicate');
    assert.equal((await trips.update('trip-0001-aaaa', d => core.addActivity(d, 'baden', false, 5000))).status, 'updated');
    assert.deepEqual(trips.get('trip-0001-aaaa').activities, ['Kaffee am See', 'baden']);
    assert.equal((await trips.remove('trip-0001-aaaa')).status, 'removed');
    assert.equal(client.state.value.items.length, 0);
});

test('cloud store: an unmigrated profile is not written', async () => {
    const client = fakeClient({migrated: false});
    const trips = createTripCloud({client});
    assert.equal((await trips.add(draft())).status, 'unavailable');
    assert.equal(client.state.writes, 0);
});

const SCOUT = [{qid: 'Q1', name: 'Mainau', art: 'Park', links: 40, lat: 47.70, lon: 9.19, distanceKm: 5.1},
    {qid: 'Q2', name: 'Konstanzer Münster', art: 'Kathedrale', links: 16, lat: 47.66, lon: 9.17, distanceKm: 3.5}];
function setup({outing = null, scoutList = SCOUT, flightGoal = undefined, goals = null, briefingText = 'Ich freu mich auf unseren Kaffee am See in Konstanz, und danach schauen wir uns die Mainau an.'} = {}) {
    let t = 1_000_000;
    const client = fakeClient();
    const trips = createTripCloud({client});
    trips.accept(null);
    const logs = [], flown = [], briefed = [], postponed = [];
    const box = createCompanionToolbox({now: () => t, log: line => logs.push(line), random: () => 0, flightGoal, goals,
        onTripPostponed: row => postponed.push(row),
        airports: async () => index, trips, outing: () => outing, onTripFlown: row => flown.push(row),
        tripScout: {around: async () => scoutList},
        tripBriefing: {write: async (data, profile) => { briefed.push({data, profile}); return {briefing: briefingText}; }}});
    box.setProfile({id: 'p1', name: 'Maren'});
    const sample = (fields = {}) => ({observedAt: t, lat: 48.2783, lon: 8.5397, hdg: 90, onGround: true, ...fields});
    return {box, client, trips, logs, flown, briefed, postponed, sample, advance: ms => { t += ms; }, at: () => t};
}
const free = {available: true, quiet: false, open: false};

test('ausflug_planen: start from the field we stand on, fixed question, only yes writes, planning shows in the prompt', async () => {
    const {box, client} = setup({outing: {gs: 110, categories: ['ga']}});
    box.observe({observedAt: 1_000_000, lat: 48.2783, lon: 8.5397, onGround: true});
    assert.ok(box.declarations().some(tool => tool.name === 'ausflug_planen'));
    const out = await box.run({name: 'ausflug_planen', args: {nach: 'Konstanz', gedanke: 'Darauf freue ich mich schon.'}});
    assert.ok(out.proposal, JSON.stringify(out));
    assert.match(out.proposal.question, /^Ein Ausflug von Winzeln-Schramberg nach Konstanz, etwa \d+ Minuten Flug: Soll ich uns das für später festhalten\?$/);
    assert.equal(client.state.writes, 0);
    const done = await out.proposal.apply();
    assert.match(done.hinweis, /ausflug_ergaenzen/);
    const row = client.state.value.items[0];
    assert.deepEqual([row.profileId, row.from, row.to, row.status, row.story, row.gs], ['p1', 'EDTW', 'EDTZ', 'planning', 'Darauf freue ich mich schon.', 110]);
    const lines = box.promptLines().join('\n');
    assert.match(lines, /Ausflug, den ihr gerade plant, als Daten: \{"nach":"Konstanz","vorhaben":\[\],"bodenziele":\[\]\}/);
    assert.match(lines, /noch nicht besprochen, was ihr dort vorhabt/);
    const again = await box.run({name: 'ausflug_planen', args: {nach: 'EDTZ'}});
    assert.match(again.response.status, /schon geplant/);
});

test('ausflug_ergaenzen: adds to the trip in planning, replaces on request, names an other trip by its field', async () => {
    const {box, trips} = setup();
    await trips.add(draft({activities: undefined}));
    await trips.add(draft({id: 'trip-0002-bbbb', to: 'EDTL'}));
    const unclear = await box.run({name: 'ausflug_ergaenzen', args: {vorhaben: 'Kaffee trinken'}});
    assert.equal(unclear.response.fehler, 'welcher Ausflug?');
    const named = await box.run({name: 'ausflug_ergaenzen', args: {vorhaben: 'Kaffee trinken', ausflug: 'Konstanz'}});
    assert.deepEqual(named.response.vorhaben, ['Kaffee trinken']);
    const more = await box.run({name: 'ausflug_ergaenzen', args: {vorhaben: 'bummeln und einkaufen'}});
    assert.deepEqual(more.response.vorhaben, ['Kaffee trinken', 'bummeln und einkaufen']);
    const replaced = await box.run({name: 'ausflug_ergaenzen', args: {vorhaben: 'baden', ersetzen: true}});
    assert.deepEqual(replaced.response.vorhaben, ['baden']);
    assert.deepEqual(trips.get('trip-0002-bbbb').activities, ['Kaffee am See']);
});

test('scout: one idea per trip after the delay, only when free; yes adds the place, the event does not repeat', async () => {
    const env = setup();
    const {box, sample, advance} = env;
    box.observe(sample());
    const out = await box.run({name: 'ausflug_planen', args: {nach: 'Konstanz'}});
    await out.proposal.apply();
    await box.run({name: 'ausflug_ergaenzen', args: {vorhaben: 'Kaffee trinken'}});
    await tick();
    assert.equal(box.observe(sample(), free), null, 'not right after the confirmation');
    advance(11000);
    assert.equal(box.observe(sample(), {...free, quiet: true}), null);
    assert.equal(box.observe(sample(), {...free, open: true}), null);
    const event = box.observe(sample(), free);
    assert.equal(event.kind, 'trip_idea');
    assert.deepEqual([event.facts.ausflug_nach, event.facts.ort], ['Konstanz', 'Mainau']);
    assert.equal(event.action.question, 'Sollen wir das mit einplanen?');
    box.done(event);
    assert.equal(box.observe(sample(), free), null);
    const applied = await event.action.apply();
    assert.deepEqual(applied.bodenziele, ['Mainau']);
    assert.deepEqual(env.trips.list('p1')[0].places.map(p => p.name), ['Mainau']);
});

test('settled planning becomes ready with a briefing; a later addition reopens it', async () => {
    const env = setup();
    const {box, sample, advance, trips} = env;
    box.observe(sample());
    const out = await box.run({name: 'ausflug_planen', args: {nach: 'Konstanz', gedanke: 'Schön.'}});
    await out.proposal.apply();
    await box.run({name: 'ausflug_ergaenzen', args: {vorhaben: 'Kaffee trinken'}});
    advance(60000);
    box.observe(sample(), free);
    await tick(); await trips.idle();
    assert.equal(trips.list('p1')[0].status, 'planning');
    advance(5 * 60000);
    box.observe(sample(), free);
    await tick(); await trips.idle(); await tick();
    const row = trips.list('p1')[0];
    assert.equal(row.status, 'ready');
    assert.match(row.briefing, /Kaffee am See in Konstanz/);
    assert.deepEqual(env.briefed[0].data, {von: 'Winzeln-Schramberg', nach: 'Konstanz', minuten: row.minutes, vorhaben: ['Kaffee trinken'], bodenziele: [], gedanke: 'Schön.'});
    assert.equal(env.briefed[0].profile.name, 'Maren');
    await box.run({name: 'ausflug_ergaenzen', args: {vorhaben: 'bummeln', ausflug: 'EDTZ'}});
    assert.equal(trips.list('p1')[0].status, 'planning');
    assert.ok(trips.list('p1')[0].briefing, 'the old briefing stays visible until the new one');
});

test('sim end completes the open planning at once; the briefing falls back to data', async () => {
    const env = setup();
    const {box, sample, trips} = env;
    box.observe(sample());
    const out = await box.run({name: 'ausflug_planen', args: {nach: 'Konstanz'}});
    await out.proposal.apply();
    const {fallback} = require('./tracker-companion-trip-briefing');
    assert.equal(fallback({von: 'A', nach: 'B', minuten: 20, vorhaben: ['x', 'y'], bodenziele: [{name: 'Mainau', art: 'Park'}]}),
        'Ausflug von A nach B, etwa 20 Minuten Flug. Vorhaben: x und y. Am Boden: Mainau (Park).');
    box.flush();
    await tick(); await trips.idle(); await tick();
    assert.equal(trips.list('p1')[0].status, 'ready');
});

test('trip tools are offered only with a profile and the cloud store', () => {
    const {box} = setup();
    box.setProfile(null);
    assert.ok(!box.declarations().some(tool => tool.name.startsWith('ausfl')));
    const bare = createCompanionToolbox({airports: async () => index});
    bare.setProfile({id: 'p1'});
    assert.ok(!bare.declarations().some(tool => tool.name.startsWith('ausfl')));
});

test('unknown airfield and unknown start are honest, never guessed', async () => {
    const {box} = setup();
    box.observe({observedAt: 1_000_000, lat: 49.5, lon: 10, onGround: false});
    assert.equal((await box.run({name: 'ausflug_planen', args: {nach: 'Konstanz'}})).response.fehler, 'Startplatz unklar');
    assert.equal((await box.run({name: 'ausflug_planen', args: {von: 'Lahr', nach: 'Atlantis'}})).response.fehler, 'Zielplatz nicht sicher gefunden');
    assert.match((await box.run({name: 'ausflug_planen', args: {von: 'EDTL', nach: 'EDTZ'}})).proposal.question, /^Ein Ausflug von Lahr nach Konstanz, etwa/);
});

async function fly(env, {to = 'EDTZ', kind = 'free', endReason = 'landed', from = FIELDS[0], touchAndGo = false} = {}) {
    const {box, sample, advance} = env;
    box.observe(sample({lat: from.lat, lon: from.lon, onGround: true}));
    advance(1000);
    box.observe(sample({lat: from.lat + 0.01, lon: from.lon, onGround: false}));
    if (touchAndGo) {
        advance(1000); box.observe(sample({lat: 48.369, lon: 7.8277, onGround: true}));
        advance(1000); box.observe(sample({lat: 48.37, lon: 7.8277, onGround: false}));
    }
    advance(60000);
    box.observe(sample({lat: 47.6813, lon: 9.1374, onGround: true, completedFlight: {kind, endReason, runwayCode: to, lastContactAt: 1_050_000}}));
    await tick();
    await env.trips.idle();
    await tick();
}

test('landing: start and destination of a saved trip remove it and note it in memory', async () => {
    const env = setup();
    await env.trips.add(draft({status: 'ready'}));
    await fly(env, {touchAndGo: true});
    assert.equal(env.trips.list('p1').length, 0);
    assert.deepEqual(env.flown, [{from: 'Winzeln-Schramberg', to: 'Konstanz', activities: ['Kaffee am See'], places: []}]);
    assert.ok(env.logs.includes('COMPANION_TOOL trip_flown from=EDTW to=EDTZ'));
});

test('landing: other field, mission, no landing end or other start keep the trip', async () => {
    for (const variant of [{to: 'EDTL'}, {kind: 'mission'}, {endReason: 'reset'}, {from: FIELDS[2]}]) {
        const env = setup();
        await env.trips.add(draft({status: 'ready'}));
        await fly(env, variant);
        assert.equal(env.trips.list('p1').length, 1, JSON.stringify(variant));
        assert.equal(env.flown.length, 0);
    }
});

test('landing: a slew after takeoff forgets the start field', async () => {
    const env = setup();
    await env.trips.add(draft({status: 'ready'}));
    const {box, sample, advance} = env;
    box.observe(sample({onGround: true}));
    advance(1000);
    box.observe(sample({onGround: false, lat: 48.3}));
    box.observe(sample({onGround: false, slewActive: true}));
    advance(1000);
    box.observe(sample({lat: 47.6813, lon: 9.1374, onGround: true, completedFlight: {kind: 'free', endReason: 'landed', runwayCode: 'EDTZ', lastContactAt: 1_050_000}}));
    await tick();
    assert.equal(env.trips.list('p1').length, 1);
});

test('core: accepted trips are active for a day, postponing clears the mark and counts', () => {
    let doc = core.add(core.validate(null), draft({status: 'ready'})).doc;
    assert.equal(core.update(doc, 'trip-0001-aaaa', d => core.postpone(d, 2000)).status, 'unchanged');
    doc = core.update(doc, 'trip-0001-aaaa', d => core.start(d, 5000)).doc;
    assert.equal(core.active(doc, 'p1', 6000).id, 'trip-0001-aaaa');
    assert.equal(core.active(doc, 'p2', 6000), null);
    assert.equal(core.active(doc, 'p1', 5000 + core.ACTIVE_MS), null);
    const later = core.update(doc, 'trip-0001-aaaa', d => core.addActivity(d, 'Eis essen', false, 7000)).doc;
    assert.equal(core.active(later, 'p1', 8000).id, 'trip-0001-aaaa', 'an addition in flight keeps it accepted');
    const result = core.update(doc, 'trip-0001-aaaa', d => core.postpone(d, 9000));
    assert.equal(result.row.startedAt, undefined);
    assert.equal(result.row.postponedAt, 9000);
    assert.equal(result.row.postponements, 1);
    assert.equal(core.active(result.doc, 'p1', 9500), null);
    const planning = core.add(core.validate(null), draft()).doc;
    assert.equal(core.update(planning, 'trip-0001-aaaa', d => core.start(d, 5000)).row.startedAt, 5000, 'a trip in planning can be started too');
});

async function accepted(env, extra = {}) {
    await env.trips.add(draft({status: 'ready', briefing: 'Kaffee am See in Konstanz, danach die Mainau.', startedAt: env.at() - 1000,
        places: [{name: 'Mainau', art: 'Park', lat: 47.7, lon: 9.19}], ...extra}));
    env.box.observe(env.sample());
    await tick();
}

test('accepted trip: Maren knows destination, plan and briefing; postponing needs the yes and stays for later', async () => {
    const env = setup();
    const memory = [];
    const box = createCompanionToolbox({now: () => env.at(), log: line => env.logs.push(line), airports: async () => index, trips: env.trips,
        onTripPostponed: row => memory.push(row)});
    box.setProfile({id: 'p1', name: 'Maren'});
    env.box = box;
    assert.ok(!box.declarations().some(tool => tool.name === 'ausflug_verschieben'), 'no postpone without an accepted trip');
    await accepted(env);
    const prompt = box.promptLines().join('\n');
    assert.match(prompt, /heute gemeinsam fliegt/);
    assert.match(prompt, /"nach":"Konstanz"/);
    assert.match(prompt, /Kaffee am See/);
    assert.match(prompt, /Mainau/);
    assert.match(prompt, /"briefing":"Kaffee am See in Konstanz/);
    assert.ok(box.transcriptionNames().includes('Mainau'));
    assert.ok(env.logs.includes('COMPANION_TRIPS accepted to=EDTZ'));
    assert.ok(box.declarations().some(tool => tool.name === 'ausflug_verschieben'));
    const out = await box.run({name: 'ausflug_verschieben', args: {grund: 'Wetter'}});
    assert.match(out.proposal.question, /^Dann stellen wir den Ausflug nach Konstanz für ein anderes Mal zurück, er bleibt gespeichert\. Einverstanden\?$/);
    assert.ok(env.trips.get('trip-0001-aaaa').startedAt, 'nothing changes before the yes');
    const done = await out.proposal.apply();
    assert.equal(done.zurueckgestellt, 'Ausflug nach Konstanz');
    const row = env.trips.get('trip-0001-aaaa');
    assert.equal(row.startedAt, undefined);
    assert.equal(row.postponements, 1);
    assert.equal(row.status, 'ready');
    assert.deepEqual(memory, [{from: 'Winzeln-Schramberg', to: 'Konstanz', activities: ['Kaffee am See'], reason: 'Wetter'}]);
    assert.ok(env.logs.includes('COMPANION_TOOL trip_postponed to=EDTZ'));
    assert.ok(!env.logs.some(line => /Kaffee|Wetter/.test(line)));
    assert.doesNotMatch(box.promptLines().join('\n'), /heute gemeinsam fliegt/);
    assert.equal((await box.run({name: 'ausflug_verschieben', args: {}})).response.fehler, 'heute ist kein Ausflug angenommen');
});

test('accepted trip: landing at its destination counts after a stop elsewhere; a slew never does', async () => {
    const env = setup();
    await accepted(env);
    await fly(env, {from: FIELDS[2]});
    assert.equal(env.trips.list('p1').length, 0, 'took off from Lahr after a stop, landed at Konstanz');
    assert.equal(env.flown.length, 1);
    const slewed = setup();
    await accepted(slewed);
    const {box, sample, advance} = slewed;
    box.observe(sample({onGround: true})); advance(1000);
    box.observe(sample({onGround: false, lat: 48.3}));
    box.observe(sample({onGround: false, slewActive: true})); advance(1000);
    box.observe(sample({lat: 47.6813, lon: 9.1374, onGround: true, completedFlight: {kind: 'free', endReason: 'landed', runwayCode: 'EDTZ', lastContactAt: 1_050_000}}));
    await tick();
    assert.equal(slewed.trips.list('p1').length, 1);
    const elsewhere = setup();
    await accepted(elsewhere);
    await fly(elsewhere, {to: 'EDTL'});
    assert.ok(elsewhere.trips.get('trip-0001-aaaa').startedAt, 'landing elsewhere keeps it accepted');
});

// Navigation des Trackers als Attrappe (flightGoal): merkt sich Ausflugsrouten, Abräumen und Direct-To.
function fakeRoute() {
    const r = {started: [], cleared: [], direct: [], dest: '', active: false, goal: null};
    Object.assign(r, {get: () => r.goal, set: async () => ({ok: true}), clear: async () => ({ok: true}), routeActive: () => r.active,
        directTo: async goal => { r.direct.push(goal); r.dest = ''; r.active = true; return {ok: true}; },
        startTrip: async trip => { r.started.push(trip); r.dest = trip.to.icao; r.active = true; return {ok: true}; },
        clearRoute: async info => { r.cleared.push(info); r.dest = ''; r.active = false; r.goal = null; return {ok: true}; },
        destination: () => r.dest});
    return r;
}
const BRIEF = 'Kaffee am See in Konstanz, danach die Mainau.';
async function warm(env) { env.box.observe(env.sample(), free); await tick(); }

test('flight start: a planned trip instead of the where-to; the one from here first; yes lays route and briefing', async () => {
    const route = fakeRoute();
    const env = setup({flightGoal: route});
    await env.trips.add(draft({status: 'ready', briefing: BRIEF}));
    await env.trips.add(draft({id: 'trip-0002-bbbb', from: 'EDTL', to: 'EDTZ', status: 'ready', at: 2000, updatedAt: 9000}));
    await warm(env);
    env.advance(50000);
    const event = env.box.observe(env.sample(), free);
    assert.equal(event.kind, 'trip_offer');
    assert.equal(event.facts.nach, 'Konstanz');
    assert.equal(event.facts.von, 'Winzeln-Schramberg', 'the trip from the field we stand on wins over the newer one');
    assert.equal(event.action.question, 'Wollen wir den Ausflug nach Konstanz heute fliegen?');
    assert.ok(env.logs.includes('COMPANION_TOOL trip_offer to=EDTZ'));
    assert.match(env.box.promptLines().join('\n'), /Lehnt er ab, frag einmal kurz, wohin er stattdessen möchte/);
    assert.equal(route.started.length, 0, 'nothing before the yes');
    const done = await event.action.apply();
    assert.equal(done.gestartet, 'Ausflug nach Konstanz');
    assert.deepEqual([route.started[0].from.icao, route.started[0].to.icao], ['EDTW', 'EDTZ']);
    assert.equal(route.started[0].briefing.story, BRIEF);
    assert.equal(route.started[0].briefing.title, 'Ausflug mit Maren: Winzeln-Schramberg → Konstanz');
    assert.ok(env.trips.get('trip-0001-aaaa').startedAt);
    const prompt = env.box.promptLines().join('\n');
    assert.match(prompt, /heute gemeinsam fliegt/);
    assert.doesNotMatch(prompt, /Lehnt er ab/);
    env.advance(60000);
    assert.equal(env.box.observe(env.sample(), free), null, 'only once per flight');
});

test('initiative 0: no trip offer at flight start, no scout idea, no route-changed question (plan §23.2)', async () => {
    const env = setup({flightGoal: fakeRoute()});
    await env.trips.add(draft({status: 'ready'}));
    await warm(env);
    env.advance(50000);
    const reserved = {...free, reserved: true};
    assert.equal(env.box.observe(env.sample(), reserved), null, 'no offer');
    const planner = setup();
    planner.box.observe(planner.sample());
    const out = await planner.box.run({name: 'ausflug_planen', args: {nach: 'Konstanz'}});
    await out.proposal.apply();
    await tick();
    planner.advance(11000);
    assert.equal(planner.box.observe(planner.sample(), reserved), null, 'no scout idea');
    assert.equal(planner.box.observe(planner.sample(), free)?.kind, 'trip_idea', 'the middle keeps it');
    const route = fakeRoute();
    const app = setup({flightGoal: route});
    await app.trips.add(draft({status: 'ready', briefing: BRIEF, startedAt: app.at() - 1000}));
    await warm(app);
    await warm(app);
    route.dest = 'EDTL';
    assert.equal(app.box.observe(app.sample(), reserved), null, 'no question about the changed route');
});

test('flight start without trips asks where to; a declined offer hint ends once a route is set', async () => {
    const route = fakeRoute();
    const env = setup({flightGoal: route});
    await warm(env);
    env.advance(50000);
    assert.deepEqual(env.box.observe(env.sample(), free), {kind: 'destination', facts: {}});
    const otherRoute = fakeRoute();
    const other = setup({flightGoal: otherRoute});
    await other.trips.add(draft({status: 'ready'}));
    await warm(other);
    other.advance(50000);
    assert.equal(other.box.observe(other.sample(), free).kind, 'trip_offer');
    assert.match(other.box.promptLines().join('\n'), /Lehnt er ab/);
    // Er sagt Nein und nennt ein anderes Ziel: Sobald eine Route liegt, fällt der Hinweis weg.
    otherRoute.active = true;
    assert.doesNotMatch(other.box.promptLines().join('\n'), /Lehnt er ab/);
});

test('ausflug_starten from the conversation; another accepted trip is postponed in the same question', async () => {
    const route = fakeRoute();
    const env = setup({flightGoal: route});
    await env.trips.add(draft({status: 'ready', briefing: BRIEF, startedAt: env.at() - 1000}));
    await env.trips.add(draft({id: 'trip-0002-bbbb', from: 'EDTW', to: 'EDTL', status: 'planning', activities: ['Flammkuchen'], at: env.at(), updatedAt: env.at()}));
    await warm(env);
    assert.equal(route.started.length, 1, 'accepted in the app: the tracker lays the route');
    assert.ok(env.box.declarations().some(tool => tool.name === 'ausflug_starten'));
    const out = await env.box.run({name: 'ausflug_starten', args: {ausflug: 'Lahr'}});
    assert.equal(out.proposal.question, 'Dann stellen wir den Ausflug nach Konstanz zurück und fliegen heute nach Lahr?');
    await out.proposal.apply();
    assert.equal(route.started[1].to.icao, 'EDTL');
    assert.match(route.started[1].briefing.story, /Flammkuchen/, 'a trip still in planning gets its briefing from the data');
    assert.equal(env.trips.get('trip-0001-aaaa').startedAt, undefined);
    assert.equal(env.trips.get('trip-0001-aaaa').postponements, 1);
    assert.ok(env.trips.get('trip-0002-bbbb').startedAt);
    assert.equal(env.postponed[0].to, 'Konstanz');
    assert.equal((await env.box.run({name: 'ausflug_starten', args: {ausflug: 'Lahr'}})).response.status, 'diesen Ausflug fliegt ihr heute schon');
});

test('postponing clears the map; a direct-to postpones in the same question and keeps its route', async () => {
    const route = fakeRoute();
    const env = setup({flightGoal: route});
    await env.trips.add(draft({status: 'ready', briefing: BRIEF, startedAt: env.at() - 1000}));
    await warm(env);
    const out = await env.box.run({name: 'ausflug_verschieben', args: {}});
    await out.proposal.apply();
    assert.deepEqual(route.cleared, [{reason: 'companion_trip', to: 'EDTZ', trip: 'trip-0001-aaaa'}]);
    // Neu angenommen, dann „lieber zum Rheinfall“: eine Frage, Direct-To, Ausflug zurückgestellt, nichts abgeräumt.
    await env.trips.update('trip-0001-aaaa', d => core.start(d, env.at()));
    await warm(env);
    route.goal = {name: 'Rheinfall', lat: 47.677, lon: 8.615};
    const direct = await env.box.run({name: 'direct_to', args: {}});
    assert.equal(direct.proposal.question, 'Rheinfall: Dann stellen wir den Ausflug nach Konstanz zurück und fliegen von hier direkt dorthin?');
    const result = await direct.proposal.apply();
    assert.equal(result.ausflug_zurueckgestellt, 'Konstanz');
    assert.equal(route.direct.length, 1);
    assert.equal(route.cleared.length, 1);
    assert.equal(env.trips.get('trip-0001-aaaa').postponements, 2);
    assert.equal(env.postponed.length, 2);
});

test('a direct-to to the destination of the accepted trip keeps the trip (field test v732: EDNY → trip_postponed)', async () => {
    const route = fakeRoute();
    const env = setup({flightGoal: route});
    await env.trips.add(draft({status: 'ready', briefing: BRIEF, startedAt: env.at() - 1000}));
    await warm(env);
    route.goal = {name: 'Lahr', lat: 48.37, lon: 7.83};
    const byCode = await env.box.run({name: 'direct_to', args: {ort: 'EDTZ'}});
    assert.doesNotMatch(byCode.proposal.question, /zurück/);
    const result = await byCode.proposal.apply();
    assert.equal(result.ausflug_zurueckgestellt, undefined);
    assert.ok(env.trips.get('trip-0001-aaaa').startedAt, 'still accepted');
    assert.equal(env.postponed.length, 0);
    assert.ok(!env.logs.some(line => line.startsWith('COMPANION_TOOL trip_postponed')));
    // Ohne Kennung: ein Punkt gleich am Ausflugsplatz zählt ebenso; ein anderer Ort stellt weiter zurück.
    const field = index.byCode('EDTZ');
    route.goal = {name: 'Flugplatz Konstanz', lat: field.lat + 0.005, lon: field.lon};
    assert.doesNotMatch((await env.box.run({name: 'direct_to', args: {}})).proposal.question, /zurück/);
    route.goal = {name: 'Rheinfall', lat: 47.677, lon: 8.615};
    assert.match((await env.box.run({name: 'direct_to', args: {}})).proposal.question, /Ausflug nach Konstanz zurück/);
});

test('ohne_ziel_weiter: with a trip it postpones and clears, without one it clears the route to its destination', async () => {
    const route = fakeRoute();
    const env = setup({flightGoal: route});
    assert.ok(!env.box.declarations().some(tool => tool.name === 'ohne_ziel_weiter'), 'nothing on the map, nothing to clear');
    await env.trips.add(draft({status: 'ready', startedAt: env.at() - 1000}));
    await warm(env);
    const withTrip = await env.box.run({name: 'ohne_ziel_weiter', args: {}});
    assert.equal(withTrip.proposal.question, 'Dann stellen wir den Ausflug nach Konstanz zurück und fliegen ohne Ziel weiter?');
    await withTrip.proposal.apply();
    assert.deepEqual(route.cleared.at(-1), {reason: 'companion_trip', to: 'EDTZ', trip: 'trip-0001-aaaa'});
    assert.equal(env.trips.get('trip-0001-aaaa').postponements, 1);
    route.active = true; route.dest = 'EDTL';
    const plain = await env.box.run({name: 'ohne_ziel_weiter', args: {}});
    assert.equal(plain.proposal.question, 'Soll ich Route und Ziel von der Karte nehmen?');
    await plain.proposal.apply();
    assert.deepEqual(route.cleared.at(-1), {reason: 'companion_free', to: 'EDTL'});
});

test('accepted in the app: route once; a changed route asks once and keeps the route; old acceptances are left alone', async () => {
    const route = fakeRoute();
    const env = setup({flightGoal: route});
    await env.trips.add(draft({status: 'ready', briefing: BRIEF, startedAt: env.at() - 1000}));
    await warm(env);
    await warm(env);
    assert.equal(route.started.length, 1);
    route.dest = 'EDTL';
    const event = env.box.observe(env.sample(), free);
    assert.equal(event.kind, 'trip_route_changed');
    assert.equal(event.action.question, 'Soll ich den Ausflug nach Konstanz zurückstellen?');
    assert.equal(env.box.observe(env.sample(), {...free, open: true}), null, 'waits while a question is open');
    env.box.done(event);
    assert.equal(env.box.observe(env.sample(), free), null, 'asked once');
    await event.action.apply();
    assert.equal(env.trips.get('trip-0001-aaaa').postponements, 1);
    assert.equal(route.cleared.length, 0, 'the route of the app stays');
    const old = fakeRoute();
    const late = setup({flightGoal: old});
    await late.trips.add(draft({status: 'ready', startedAt: late.at() - 20 * 60000}));
    await warm(late);
    assert.equal(old.started.length, 0);
});

test('scout parses Wikidata rows: best class per item, sitelinks first, labels required', () => {
    const {parse, pick} = require('./tracker-companion-trip-scout');
    const row = (q, label, links, cls, lon = 7.8, lat = 48) => ({item: {value: 'http://www.wikidata.org/entity/' + q}, itemLabel: {value: label},
        links: {value: String(links)}, coord: {value: `Point(${lon} ${lat})`}, class: {value: 'http://www.wikidata.org/entity/' + cls}});
    const list = parse({results: {bindings: [row('Q1', 'Mundenhof', 5, 'Q22698'), row('Q2', 'Freiburger Münster', 28, 'Q2977'), row('Q3', 'Q3', 9, 'Q33506')]}}, {lat: 48, lon: 7.8});
    assert.deepEqual(list.map(i => [i.name, i.art]), [['Freiburger Münster', 'Kathedrale'], ['Mundenhof', 'Park']]);
    assert.equal(pick(list, {taken: ['freiburger münster']}).name, 'Mundenhof');
});

// ---- Codex-Audit v728 (Umbauplan §23.1) ---------------------------------------------------------
test('audit: a late yes after a mission reset still writes the trip, but does not reopen the planning of the old session', async () => {
    const env = setup();
    env.box.observe(env.sample());
    const out = await env.box.run({name: 'ausflug_planen', args: {nach: 'Konstanz'}});
    const pending = out.proposal.apply();
    env.box.reset();
    await pending;
    assert.equal(env.trips.list('p1').length, 1, 'the yes was given: the entry exists');
    assert.doesNotMatch(env.box.promptLines().join('\n'), /gerade plant/);
});

test('audit: a profile switch during the landing check keeps the trip and writes no memory of the old passenger', async () => {
    const env = setup();
    await env.trips.add(draft({status: 'ready'}));
    const {box, sample, advance} = env;
    box.observe(sample({lat: FIELDS[0].lat, lon: FIELDS[0].lon, onGround: true}));
    advance(1000);
    box.observe(sample({lat: FIELDS[0].lat + 0.01, lon: FIELDS[0].lon, onGround: false}));
    advance(60000);
    box.observe(sample({lat: 47.6813, lon: 9.1374, onGround: true, completedFlight: {kind: 'free', endReason: 'landed', runwayCode: 'EDTZ', lastContactAt: 1_050_000}}));
    box.setProfile({id: 'p2', name: 'Jonas'});
    await tick(); await env.trips.idle(); await tick();
    assert.equal(env.trips.list('p1').length, 1);
    assert.equal(env.flown.length, 0);
});

test('audit: a profile switch while the briefing is written leaves the trip in planning, no foreign persona', async () => {
    const env = setup();
    env.box.observe(env.sample());
    const out = await env.box.run({name: 'ausflug_planen', args: {nach: 'Konstanz'}});
    await out.proposal.apply();
    env.box.flush();
    env.box.setProfile({id: 'p2', name: 'Jonas'});
    await tick(); await env.trips.idle(); await tick();
    assert.equal(env.trips.list('p1')[0].status, 'planning');
    assert.ok(env.briefed.every(row => row.profile?.id !== 'p2'));
});

test('audit: starting a trip writes the cloud entry first; no route when that fails, honest note when the route fails', async () => {
    const route = fakeRoute();
    const env = setup({flightGoal: route});
    await env.trips.add(draft({status: 'ready', briefing: BRIEF}));
    await warm(env);
    const out = await env.box.run({name: 'ausflug_starten', args: {ausflug: 'Konstanz'}});
    await env.trips.remove('trip-0001-aaaa', 'test');
    await assert.rejects(out.proposal.apply());
    assert.equal(route.started.length, 0, 'no trip route without the accepted entry');
    await env.trips.add(draft({status: 'ready', briefing: BRIEF}));
    route.startTrip = async () => ({ok: false, error: 'mission_active'});
    const again = await env.box.run({name: 'ausflug_starten', args: {ausflug: 'Konstanz'}});
    const done = await again.proposal.apply();
    assert.match(done.karte, /nicht auf die Karte/);
    assert.ok(env.trips.get('trip-0001-aaaa').startedAt, 'accepted stays: he can open it in the app');
});

// Zurücknehmen (Umbauplan §23.5): Attrappe mit Sichern/Wiederherstellen wie die Cockpit-Werkzeuge.
function undoRoute() {
    const r = fakeRoute();
    r.restored = [];
    r.save = () => ({dest: r.dest, active: r.active, goal: r.goal, stamp: `${r.dest}|${r.active}|${r.goal?.name || ''}`});
    r.restore = saved => { r.restored.push(saved); r.dest = saved.dest; r.active = saved.active; r.goal = saved.goal; return {ok: true}; };
    return r;
}
const undoTool = env => env.box.declarations().some(tool => tool.name === 'rueckgaengig');

test('undo after a trip start: fixed question, then trip no longer accepted and the old map is back (plan §23.5)', async () => {
    const route = undoRoute();
    const env = setup({flightGoal: route});
    await env.trips.add(draft({status: 'ready', briefing: BRIEF}));
    await warm(env);
    assert.equal(undoTool(env), false, 'nothing to undo yet');
    env.advance(50000);
    const event = env.box.observe(env.sample(), free);
    await event.action.apply();
    assert.ok(env.trips.get('trip-0001-aaaa').startedAt);
    assert.equal(route.dest, 'EDTZ');
    assert.ok(undoTool(env));
    const out = await env.box.run({name: 'rueckgaengig', args: {}});
    assert.equal(out.proposal.question, 'Soll ich das zurücknehmen: Ausflug nach Konstanz heute fliegen?');
    assert.equal(route.restored.length, 0, 'nothing before the yes');
    const done = await out.proposal.apply();
    assert.equal(done.zurueckgenommen, 'Ausflug nach Konstanz heute fliegen');
    assert.equal(env.trips.get('trip-0001-aaaa').startedAt, undefined, 'no longer accepted');
    assert.deepEqual([route.dest, route.active], ['', false], 'map empty again as before');
    assert.equal(undoTool(env), false, 'only once');
    assert.ok(env.logs.includes('COMPANION_TOOL undo ok=true'));
});

test('undo after a direct-to brings back the postponed trip and its route; a foreign change or 5 minutes end it', async () => {
    const route = undoRoute();
    const env = setup({flightGoal: route});
    await env.trips.add(draft({status: 'ready', briefing: BRIEF, startedAt: env.at() - 1000}));
    route.dest = 'EDTZ'; route.active = true;
    route.goal = {name: 'Lahr', lat: 48.37, lon: 7.83}; // markiertes Ziel: direct_to bleibt das Direct-To (Feldtest v732)
    await warm(env);
    const launched = route.started.length;
    const out = await env.box.run({name: 'direct_to', args: {ort: 'EDTL'}});
    assert.ok(out.proposal, JSON.stringify(out));
    await out.proposal.apply();
    assert.equal(env.trips.get('trip-0001-aaaa').startedAt, undefined, 'trip shelved by the direct-to');
    const undo = await env.box.run({name: 'rueckgaengig', args: {}});
    await undo.proposal.apply();
    assert.ok(env.trips.get('trip-0001-aaaa').startedAt, 'trip accepted again');
    assert.deepEqual([route.dest, route.active], ['EDTZ', true]);
    assert.equal(env.box.observe(env.sample(), free), null, 'no route-changed question, no second route');
    assert.equal(route.started.length, launched);
    // Fremde Änderung nach der Aktion: nicht mehr zurücknehmen.
    const again = await env.box.run({name: 'direct_to', args: {ort: 'EDTL'}});
    await again.proposal.apply();
    route.dest = 'EDTF';
    const refused = await env.box.run({name: 'rueckgaengig', args: {}});
    assert.match(refused.response.fehler, /inzwischen anders geändert/);
    assert.equal(undoTool(env), false);
    // Frist: nach 5 Minuten nichts mehr.
    const third = await env.box.run({name: 'direct_to', args: {ort: 'EDTL'}});
    await third.proposal.apply();
    assert.ok(undoTool(env));
    env.advance(5 * 60 * 1000 + 1);
    assert.equal(undoTool(env), false);
});

test('mixed goal ideas get the planned trips, never the one flown today (field test v732)', async () => {
    const asked = [];
    const goals = {observe() {}, reset() {}, offeredNames: () => [], get: () => null, offeredNamed: () => null,
        suggest: async (pos, wish) => { asked.push(wish); return {ziele: []}; }};
    const route = fakeRoute();
    const env = setup({flightGoal: route, goals});
    await env.trips.add(draft({status: 'ready', briefing: BRIEF}));
    await env.trips.add(draft({id: 'trip-0002-bbbb', from: 'EDTW', to: 'EDTL', status: 'planning', at: 2000, updatedAt: 9000}));
    env.box.observe(env.sample({onGround: false}));
    await env.box.run({name: 'ziel_vorschlagen', args: {}});
    assert.deepEqual(asked[0].planned.map(row => row.icao).sort(), ['EDTL', 'EDTZ']);
    assert.ok(asked[0].planned.every(row => Number.isFinite(row.lat) && row.name));
    await env.trips.update('trip-0001-aaaa', d => { d.startedAt = env.at(); });
    await env.box.run({name: 'ziel_vorschlagen', args: {}});
    assert.deepEqual(asked[1].planned.map(row => row.icao), ['EDTL'], 'today\'s trip is not offered again');
    await env.box.run({name: 'ziel_vorschlagen', args: {art: 'see'}});
    assert.deepEqual(asked[2].planned, [], 'a wished kind gets no trips');
});
