'use strict';
// Tankerinnerung des Freiflug-Passagiers (Umbauplan §23.15), über den Werkzeugkasten geprüft.
const test = require('node:test');
const assert = require('node:assert/strict');
const {createCompanionToolbox} = require('./tracker-companion-toolbox');

const TANKS = {fuelCapacityGal: 53, fuelLeftCapacityGal: 26.5, fuelRightCapacityGal: 26.5};

function setup() {
    let t = 1_000_000;
    const logs = [];
    const make = () => createCompanionToolbox({now: () => t, log: line => logs.push(line), random: () => 0});
    const env = {box: make(), logs, restart() { env.box = make(); },
        remind: args => env.box.run({name: 'erinnern_tank', args}),
        // Sekundentakt; fuel ist eine Zahl (Gallonen insgesamt) oder Telemetriefelder.
        fly(fuel, seconds = 1, state = {available: true}, extra = {}) {
            const fields = typeof fuel === 'number' ? {fuelWeightLbs: fuel * 6, fuelTotalGallons: fuel, ...TANKS} : fuel;
            let event = null;
            for (let i = 0; i < seconds; i++) {
                t += 1000;
                event = env.box.observe({observedAt: t, lat: 48, lon: 7.8, hdg: 90, onGround: false, altFt: 4500, aglFt: 3000, gsKts: 100, ...fields, ...extra}, state) || event;
            }
            return event;
        }};
    return env;
}
const open = env => env.box.promptLines().filter(line => line.startsWith('Offene Erinnerungen')).join('');

test('total in gallons: promise names amount and unit, fires once after the debounce, again only after refuelling', async () => {
    const env = setup();
    env.fly(30);
    const set = await env.remind({menge: 10, einheit: 'gallonen'});
    assert.equal(set.confirm, 'Alles klar, ich sag Bescheid, wenn der Sprit insgesamt unter 10 Gallonen fällt.');
    assert.equal(set.confirmAlways, true);
    assert.equal(env.box.flightScoped('erinnern_tank'), true);
    assert.match(open(env), /Sprit insgesamt unter 10 Gallonen/);
    assert.ok(env.logs.some(line => /reminder kind=fuel unit=gallonen tank=gesamt/.test(line)));
    assert.ok(env.logs.some(line => /call name=erinnern_tank menge="10" einheit="gallonen" status=/.test(line)));
    assert.equal(env.fly(10, 20), null, 'exactly at the limit');
    assert.equal(env.fly(9.9, 10), null, 'debounced');
    const event = env.fly(9.9, 1);
    assert.equal(event.kind, 'reminder');
    assert.equal(event.facts.tank_meldung, 'Achtung, der Sprit ist jetzt insgesamt unter 10 Gallonen, bei 9,9 Gallonen.');
    env.box.done(event);
    assert.equal(env.fly(8, 60), null, 'once');
    assert.equal(env.fly(10.5, 30), null);
    assert.equal(env.fly(9.5, 30), null, 'half a gallon more is no refuelling');
    assert.equal(env.fly(30, 11, undefined, {onGround: true}), null, 'refuelled');
    assert.equal(env.fly(9, 12).kind, 'reminder');
});

test('litres, percent, single tanks and decimals', async () => {
    for (const [args, above, below, said] of [
        [{menge: 40, einheit: 'liter', tank: 'gesamt'}, 11, 10.5, /insgesamt unter 40 Liter, bei 39,7 Liter/],
        [{menge: 25, einheit: 'prozent'}, 13.3, 13.2, /insgesamt unter 25 Prozent, bei 24,9 Prozent/],
        [{menge: 12.5, einheit: 'gallonen'}, 12.6, 12.4, /insgesamt unter 12,5 Gallonen, bei 12,4 Gallonen/]
    ]) {
        const env = setup();
        env.fly(30);
        assert.ok((await env.remind(args)).confirm);
        assert.equal(env.fly(above, 30), null);
        assert.match(env.fly(below, 11).facts.tank_meldung, said);
    }
    const sides = (left, right) => ({fuelWeightLbs: (left + right) * 6, fuelLeftGal: left, fuelRightGal: right, ...TANKS});
    for (const [args, above, below, said] of [
        [{menge: 5, einheit: 'gallonen', tank: 'links'}, sides(6, 2), sides(4.8, 20), /im linken Tank unter 5 Gallonen, bei 4,8/],
        [{menge: 20, einheit: 'liter', tank: 'rechts'}, sides(1, 6), sides(20, 5), /im rechten Tank unter 20 Liter, bei 18,9/],
        [{menge: 50, einheit: 'prozent', tank: 'rechts'}, sides(1, 14), sides(20, 13), /im rechten Tank unter 50 Prozent, bei 49 Prozent/]
    ]) {
        const env = setup();
        env.fly(sides(20, 20));
        assert.ok((await env.remind(args)).confirm);
        assert.equal(env.fly(above, 30), null, 'the other tank does not count');
        assert.match(env.fly(below, 11).facts.tank_meldung, said);
    }
});

test('weight only: converted with the reported density, otherwise 6 lbs per gallon', async () => {
    const env = setup();
    env.fly({fuelWeightLbs: 180});
    await env.remind({menge: 10, einheit: 'gallonen'});
    assert.equal(env.fly({fuelWeightLbs: 61}, 20), null);
    assert.match(env.fly({fuelWeightLbs: 57}, 11).facts.tank_jetzt, /^9,5 Gallonen/);
    const jet = setup();
    jet.fly({fuelWeightLbs: 670, fuelDensityLbsPerGal: 6.7});
    await jet.remind({menge: 50, einheit: 'gallonen'});
    assert.equal(jet.fly({fuelWeightLbs: 336, fuelDensityLbsPerGal: 6.7}, 20), null);
    assert.ok(jet.fly({fuelWeightLbs: 330, fuelDensityLbsPerGal: 6.7}, 11));
});

test('already below: says so at once, reports only after refuelling', async () => {
    const env = setup();
    env.fly(8);
    const set = await env.remind({menge: 10, einheit: 'gallonen'});
    assert.match(set.confirm, /^Der Sprit ist jetzt schon insgesamt unter 10 Gallonen, bei 8 Gallonen\. .*Nachtanken/);
    assert.match(set.response.jetzt, /liegt schon darunter/);
    assert.equal(env.fly(7, 60), null);
    env.fly(30, 11);
    assert.ok(env.fly(9, 11));
});

test('no data, no single tanks, unknown size, above the capacity, invalid values: refused audibly, nothing set', async () => {
    const env = setup();
    const refused = async (args, error, say) => {
        const out = await env.remind(args);
        assert.match(out.response.fehler, error);
        assert.match(out.failSpeak, say);
        assert.equal(open(env), '');
    };
    await refused({menge: 10, einheit: 'gallonen'}, /keine Tankanzeige/, /nicht ablesen/);
    env.fly({fuelWeightLbs: null});
    await refused({menge: 10, einheit: 'gallonen', tank: 'links'}, /keine Tankanzeige/, /nicht ablesen/);
    env.fly({fuelWeightLbs: 180});
    await refused({menge: 5, einheit: 'gallonen', tank: 'links'}, /einzelne Tanks/, /nur die Gesamtmenge/);
    // 0 ohne Tankgröße: Das Flugzeug meldet keine einzelnen Tanks, der Tank ist nicht leer.
    env.fly({fuelWeightLbs: 180, fuelLeftGal: 0, fuelRightGal: 0});
    await refused({menge: 5, einheit: 'gallonen', tank: 'rechts'}, /einzelne Tanks/, /nur die Gesamtmenge/);
    await refused({menge: 20, einheit: 'prozent'}, /Tankgröße unbekannt/, /Gallonen oder Litern/);
    env.fly(30);
    await refused({menge: 60, einheit: 'gallonen'}, /über der Tankgröße von 53 Gallonen/, /höchstens 53 Gallonen/);
    await refused({menge: 210, einheit: 'liter'}, /über der Tankgröße von 200,6 Liter/, /höchstens 200,6 Liter/);
    await refused({menge: 120, einheit: 'prozent'}, /100 Prozent/, /100 Prozent/);
    for (const args of [{einheit: 'gallonen'}, {menge: 0, einheit: 'liter'}, {menge: 10}, {menge: 10, einheit: 'minuten'}, {menge: 10, einheit: 'liter', tank: 'mitte'}]) {
        await refused(args, /Menge größer 0/, /nicht stellen/);
    }
});

test('outliers, sloshing and gaps in the data do not trigger', async () => {
    const env = setup();
    env.fly(12);
    await env.remind({menge: 10, einheit: 'gallonen'});
    for (let i = 0; i < 10; i++) {
        assert.equal(env.fly(1, 2), null);
        assert.equal(env.fly(11, 3), null);
        assert.equal(env.fly(9.5, 8), null);
        assert.equal(env.fly({fuelWeightLbs: null}, 1), null);
    }
    assert.ok(env.fly(9.5, 11));
});

test('ending, landing, session change and restart drop it like the altitude reminder', async () => {
    const env = setup();
    env.fly(30);
    await env.remind({menge: 10, einheit: 'gallonen'});
    const id = JSON.parse(open(env).replace(/^[^[]*/, ''))[0].id;
    assert.equal((await env.box.run({name: 'erinnerung_beenden', args: {id}})).confirm, 'Gut, die Erinnerung ist aus.');
    assert.equal(env.fly(5, 20), null);
    for (const drop of [() => env.fly(30, 1, undefined, {completedFlight: {endReason: 'landed'}}), () => env.box.reset(), () => env.restart()]) {
        env.fly(30);
        await env.remind({menge: 10, einheit: 'gallonen'});
        assert.notEqual(open(env), '');
        drop();
        assert.equal(open(env), '');
        assert.equal(env.fly(5, 20), null);
    }
});

test('quiet does not hold it back; blocked for long it stays due, unless refuelled meanwhile', async () => {
    const env = setup();
    env.fly(30);
    await env.remind({menge: 10, einheit: 'gallonen'});
    assert.ok(env.fly(9, 11, {available: true, quiet: true}));
    const blocked = {available: false};
    assert.equal(env.fly(8, 600, blocked), null);
    assert.match(env.fly(8, 1).facts.tank_jetzt, /^8 Gallonen/);
    env.fly(30, 11, blocked);
    assert.equal(env.fly(30, 20), null, 'refuelled before she could speak');
    assert.ok(env.fly(9, 11));
});

test('altitude and fuel reminders run side by side', async () => {
    const env = setup();
    env.fly(30);
    await env.box.run({name: 'erinnern_hoehe', args: {art: 'unter', hoehe_ft: 3000}});
    await env.remind({menge: 10, einheit: 'gallonen'});
    const low = env.fly(30, 4, undefined, {altFt: 2900});
    assert.match(low.facts.hoehe_meldung, /unter 3000 Fuß/);
    assert.equal(low.facts.tank_meldung, undefined);
    env.box.done(low);
    const fuel = env.fly(9, 11);
    assert.match(fuel.facts.tank_meldung, /unter 10 Gallonen/);
    assert.equal(fuel.facts.hoehe_meldung, undefined);
});

test('other values (speed, endurance, tank difference) are refused with a fixed sentence and set nothing', async () => {
    const env = setup();
    env.fly(30);
    const out = await env.box.run({name: 'wert_nicht_ueberwachbar'});
    assert.match(out.confirm, /nicht von selbst achten/);
    assert.equal(out.confirmAlways, true);
    assert.match(out.response.status, /nichts gestellt/);
    assert.equal(open(env), '');
});
