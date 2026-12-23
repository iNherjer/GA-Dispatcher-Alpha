'use strict';
// Wettererinnerung des Freiflug-Passagiers (Umbauplan §23.16) über den Werkzeugkasten, dazu die gemeinsame
// Zustandsrechnung mit den Missionsaufgaben.
const test = require('node:test');
const assert = require('node:assert/strict');
const {createCompanionToolbox} = require('./tracker-companion-toolbox');
const {createReminders} = require('./tracker-companion-reminders');
const {createFlightSample} = require('./tracker-companion-tool-base');
const {weatherStates, precipStateOf} = require('./tracker-weather-states');
const precipitation = require('../mission-precipitation-core.js');

const FAIR = {precipLabel: 'kein Niederschlag', precipActive: false, inCloud: false, visKm: 30, windKts: 7, windGustKts: null};
const RAIN = {precipLabel: 'Regen', precipActive: true}, SNOW = {precipLabel: 'Schnee', precipActive: true};

function setup() {
    let t = 1_000_000;
    const logs = [];
    const env = {logs, box: createCompanionToolbox({now: () => t, log: line => logs.push(line), random: () => 0}),
        remind: (ausloeser, more = {}) => env.box.run({name: 'erinnern_wetter', args: {ausloeser, ...more}}),
        fly(weather = {}, seconds = 1, state = {available: true}) {
            let event = null;
            for (let i = 0; i < seconds && !event; i++) {
                t += 1000;
                event = env.box.observe({observedAt: t, lat: 48, lon: 7.8, hdg: 90, onGround: false, simPaused: false, altFt: 4500, aglFt: 3000, gsKts: 100, ...FAIR, ...weather}, state);
                if (event && event.kind !== 'reminder') event = null;
            }
            return event;
        }};
    return env;
}
const open = env => env.box.promptLines().filter(line => line.startsWith('Offene Erinnerungen')).join('');
const said = event => event?.facts?.wetter_meldung;

test('every state: fixed promise, debounced report, wording for here and now', async () => {
    for (const [trigger, on, promise, report] of [
        ['regen', RAIN, /wenn es hier bei uns regnet\.$/, 'Es regnet hier bei uns.'],
        ['regen', {precipLabel: 'Regen und Schnee'}, /regnet/, 'Es regnet hier bei uns.'],
        ['schnee', SNOW, /wenn es hier bei uns schneit\.$/, 'Es schneit hier bei uns.'],
        ['wolken', {inCloud: true}, /wenn wir in Wolken sind\.$/, 'Wir sind in Wolken.'],
        ['schlechte_sicht', {visKm: 3.2}, /unter 5 Kilometer fällt\.$/, 'Die Sicht hier bei uns ist unter 5 Kilometer, bei etwa 3,2.']
    ]) {
        const env = setup();
        env.fly();
        const set = await env.remind(trigger);
        assert.match(set.confirm, promise);
        assert.equal(set.confirmAlways, true);
        assert.equal(env.fly({}, 60), null);
        assert.equal(env.fly(on, 9), null, 'debounced');
        assert.equal(said(env.fly(on, 1)), report);
        assert.ok(env.logs.some(line => line.includes(`reminder kind=weather trigger=${trigger}`)));
    }
    const env = setup();
    env.fly();
    await env.remind('regen');
    assert.equal(env.fly(SNOW, 60), null, 'snow is not rain');
    assert.equal(env.box.flightScoped('erinnern_wetter'), true);
});

test('rain: once, a short break is no new shower, three dry minutes are', async () => {
    const env = setup();
    env.fly();
    await env.remind('regen');
    env.box.done(env.fly(RAIN, 10));
    assert.equal(env.fly(RAIN, 600), null);
    assert.equal(env.fly({}, 60), null);
    assert.equal(env.fly(RAIN, 60), null);
    assert.equal(env.fly({}, 180), null);
    assert.ok(env.fly(RAIN, 10));
});

test('already so: says it at once and reports only after a break', async () => {
    for (const [args, on, now] of [
        [['regen'], RAIN, /^Es regnet hier bei uns, jetzt schon\. .*nach einer Pause wieder regnet/],
        [['schlechte_sicht'], {visKm: 4}, /unter 5 Kilometer, bei etwa 4, jetzt schon\./],
        [['starker_wind'], {windKts: 24, windGustKts: 31}, /stark, 24 Knoten, in Böen 31, jetzt schon\./],
        [['wind_ueber', {wind_kt: 15}], {windKts: 22}, /^Der Wind hier bei uns ist jetzt über 15 Knoten, bei 22\. .*Beruhigung/]
    ]) {
        const env = setup();
        env.fly(on);
        assert.match((await env.remind(...args)).confirm, now);
        assert.equal(env.fly(on, 300), null);
        env.fly({}, 180);
        assert.ok(env.fly(on, 20));
    }
});

test('missing values are not "no rain": refused audibly, later gaps neither report nor count', async () => {
    const none = {precipLabel: null, precipActive: null, inCloud: null, visKm: null, windKts: null};
    const env = setup();
    assert.match((await env.remind('regen')).failSpeak, /nicht ablesen/, 'no telemetry at all');
    for (const [trigger, more] of [['regen'], ['schnee'], ['wolken'], ['schlechte_sicht'], ['starker_wind'], ['wind_ueber', {wind_kt: 20}], ['wind_zunahme']]) {
        env.fly(none);
        const out = await env.remind(trigger, more);
        assert.match(out.response.fehler, /nicht ablesbar/);
        assert.match(out.failSpeak, /nicht ablesen/);
        assert.equal(open(env), '');
    }
    // Niederschlag ohne bekannte Art ist weder Regen noch „kein Regen“.
    env.fly({precipLabel: 'Niederschlag', precipActive: true});
    assert.match((await env.remind('regen')).response.fehler, /nicht ablesbar/);

    env.fly();
    await env.remind('regen');
    assert.equal(env.fly(RAIN, 6), null);
    assert.equal(env.fly(none, 60), null);
    assert.match(open(env), /gerade nicht ablesbar/);
    assert.equal(env.fly(RAIN, 3), null);
    const event = env.fly(RAIN, 1);
    assert.ok(event);
    env.box.done(event);
    env.fly(none, 300);
    assert.equal(env.fly(RAIN, 60), null, 'a gap is no dry spell');
});

test('wind above a value: whole knots, steady wind only, a peak is not enough, dips do not restart it', async () => {
    const env = setup();
    env.fly();
    const set = await env.remind('wind_ueber', {wind_kt: 20});
    assert.equal(set.confirm, 'Alles klar, ich sag Bescheid, wenn der Wind hier bei uns über 20 Knoten geht. Beim Steigen nimmt er oft von selbst zu.');
    assert.equal(env.fly({windKts: 20.4, windGustKts: 30}, 120), null, 'gust alone');
    for (let i = 0; i < 10; i++) { assert.equal(env.fly({windKts: 32}, 8), null); assert.equal(env.fly({windKts: 12}, 15), null); }
    let event = null;
    for (let i = 0; i < 10 && !event; i++) event = env.fly({windKts: 25}, 6) || env.fly({windKts: 18}, 1);
    assert.equal(said(event), 'Der Wind hier bei uns ist jetzt über 20 Knoten, bei 25.');
    env.box.done(event);
    env.fly({windKts: 19}, 300);
    assert.equal(env.fly({windKts: 22}, 60), null, 'one knot below is no calm');
    env.fly({windKts: 15}, 61);
    assert.ok(env.fly({windKts: 22}, 20));
});

test('strong wind uses the mission limits; one gust in the 15 s window does not trigger; a named value wins', async () => {
    const env = setup();
    env.fly();
    assert.match((await env.remind('starker_wind')).confirm, /ab 20 Knoten oder in Böen ab 25/);
    assert.equal(env.fly({windKts: 14, windGustKts: 26}, 15), null);
    assert.equal(env.fly({windKts: 14}, 20), null);
    assert.equal(said(env.fly({windKts: 14, windGustKts: 26}, 20)), 'Der Wind hier bei uns ist stark, 14 Knoten, in Böen 26.');
    const named = setup();
    named.fly();
    assert.match((await named.remind('starker_wind', {wind_kt: 30})).confirm, /über 30 Knoten/);
});

test('freshening wind: compared with the smoothed wind at the request, names the climb', async () => {
    const env = setup();
    env.fly({windKts: 10}, 60);
    env.fly({windKts: 16}, 1); // Böe genau bei der Bitte
    const set = await env.remind('wind_zunahme');
    assert.match(set.confirm, /von jetzt 11 auf mindestens 19 Knoten\. Beim Steigen/);
    assert.equal(env.fly({windKts: 18}, 120), null);
    assert.equal(said(env.fly({windKts: 21, altFt: 4700}, 20)), 'Der Wind hier bei uns hat zugenommen, von 11 auf 21 Knoten.');
    const climb = setup();
    climb.fly({windKts: 5, altFt: 1500}, 30);
    await climb.remind('wind_zunahme');
    assert.equal(said(climb.fly({windKts: 22, altFt: 4500}, 20)),
        'Der Wind hier bei uns hat zugenommen, von 5 auf 22 Knoten. Wir sind allerdings auch 3000 Fuß höher als bei deiner Bitte.');
});

test('pause and slew stop the clock; quiet does not hold it back; blocked it stays due while true and drops when over', async () => {
    const env = setup();
    env.fly();
    await env.remind('regen');
    env.fly(RAIN, 5);
    assert.equal(env.fly({...RAIN, simPaused: true}, 60), null);
    assert.equal(env.fly({...RAIN, slewActive: true}, 60), null);
    assert.equal(env.fly(RAIN, 5), null);
    const quiet = env.fly(RAIN, 1, {available: true, quiet: true});
    assert.ok(quiet);
    env.box.done(quiet);
    env.fly({}, 180);
    const blocked = {available: false};
    assert.equal(env.fly(RAIN, 600, blocked), null);
    assert.ok(env.fly(RAIN, 1), 'still raining after ten minutes');
    assert.equal(env.fly({}, 1), null, 'over before she could speak');
    assert.equal(env.fly(RAIN, 9), null);
    assert.ok(env.fly(RAIN, 1));
});

test('invalid calls set nothing; ending, landing and reset drop it; other reminders run beside it', async () => {
    const env = setup();
    env.fly();
    for (const args of [['hagel'], ['wind_ueber'], ['wind_ueber', {wind_kt: 0}], ['wind_ueber', {wind_kt: 400}]]) {
        assert.match((await env.remind(...args)).failSpeak, /nicht stellen/);
        assert.equal(open(env), '');
    }
    await env.remind('regen');
    const id = JSON.parse(open(env).replace(/^[^[]*/, ''))[0].id;
    assert.ok((await env.box.run({name: 'erinnerung_beenden', args: {id}})).confirm);
    assert.equal(env.fly(RAIN, 30), null);
    for (const drop of [() => env.fly({completedFlight: {endReason: 'landed'}}), () => env.box.reset()]) {
        env.fly();
        await env.remind('regen');
        assert.match(open(env), /"wetter":"Regen"/);
        drop();
        assert.equal(open(env), '');
    }
    env.fly();
    await env.box.run({name: 'erinnern_hoehe', args: {art: 'unter', hoehe_ft: 3000}});
    await env.remind('wolken');
    const low = env.fly({altFt: 2900}, 4);
    assert.ok(low.facts.hoehe_meldung);
    assert.equal(low.facts.wetter_meldung, undefined);
    env.box.done(low);
    assert.equal(said(env.fly({inCloud: true, altFt: 2900}, 10)), 'Wir sind in Wolken.');
});

test('what she watches for is not mentioned again as a remark of her own', async () => {
    const sample = createFlightSample();
    const reminders = createReminders({sample, radio: {canTune: () => false}, now: () => 1});
    sample.set(FAIR);
    await reminders.run('erinnern_wetter', {ausloeser: 'regen'});
    assert.equal(reminders.watchesWeather('precipitation'), false);
    sample.set({...FAIR, ...SNOW});
    assert.equal(reminders.watchesWeather('precipitation'), false, 'snow was not asked for');
    sample.set({...FAIR, ...RAIN});
    assert.equal(reminders.watchesWeather('precipitation'), true);
    assert.equal(reminders.watchesWeather('visibility'), false);
});

test('shared states: mission result unchanged for every combination, unknown stays unknown', () => {
    const finite = value => (value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));
    // Rechnung aus tracker-pax-tasks-runtime vor dem Herausziehen (cd70e1e5f).
    const before = fd => {
        const precip = finite(fd.precipState);
        return {rain: precip === 4 || precip === 12, snow: precip === 8 || precip === 12, cloud: fd.inCloud === true,
            poor_visibility: finite(fd.visKm) != null && fd.visKm < 5, strong_wind: (finite(fd.windKts) || 0) >= 20 || (finite(fd.windGustKts) || 0) >= 25};
    };
    const after = fd => Object.fromEntries(Object.entries(weatherStates(fd)).map(([key, on]) => [key, on === true]));
    let checked = 0;
    for (const precipState of [undefined, null, '', NaN, 0, 2, 4, 8, 12, 6, '4']) for (const inCloud of [undefined, null, true, false, 1])
        for (const visKm of [undefined, null, '', NaN, 0, 4.9, 5, 30, '3']) for (const windKts of [undefined, null, NaN, 0, 19.9, 20, '21'])
            for (const windGustKts of [undefined, null, 24.9, 25, '26']) {
                const fd = {precipState, inCloud, visKm, windKts, windGustKts};
                assert.deepEqual(after(fd), before(fd));
                checked++;
            }
    assert.equal(checked, 11 * 5 * 9 * 7 * 5);
    assert.deepEqual(weatherStates({}), {rain: null, snow: null, cloud: null, poor_visibility: null, strong_wind: null});
    assert.equal(weatherStates({windKts: null, windGustKts: 10}).strong_wind, null);
    for (const state of [2, 4, 8, 12]) assert.equal(precipStateOf(precipitation.observe({precipState: state}).precipLabel), state);
    for (const fd of [{}, {precipState: 6}, {precipActive: true}]) assert.equal(precipStateOf(precipitation.observe(fd).precipLabel), null);
});
