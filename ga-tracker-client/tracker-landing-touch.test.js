'use strict';
// Hüpfer und Ablage von der Bahnmitte (Umbauplan §23.17): Messung, Worte, Freiflug und Mission.
const test = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {createLandingTouch, centerline} = require('./tracker-landing-touch');
const {createRunwayLookup} = require('./tracker-landing-runways');
const {createLanding} = require('./tracker-companion-landing');
const {createReactions} = require('./tracker-companion-reactions');
const mood = require('./tracker-companion-mood');
const core = require('./tracker-mission-landing-voice-core');
const {AWAY, ARRIVAL, apt, flight} = require('./tracker-mission-landing-fixture');

const HOP = {hop: true, off: null}, RIGHT = {hop: false, off: {side: 'rechts', far: false}}, FAR = {hop: true, off: {side: 'links', far: true}};
const north = m => 48 + m / 111195, east = m => 9 + m / (111195 * Math.cos(48 * Math.PI / 180));
const STRIP = {lat: 48, lon: 9, heading: 0, length: 700, width: 16, icao: 'TEST'};

// Landung nach Norden mit 25 m/s, Pakete alle 100 ms. offsetM = Ablage beim Aufsetzen.
function rig(offsetM = 0, lookup = (point, done) => done([STRIP])) {
    const touch = createLandingTouch();
    let t = 1e9, y = -3000, x = offsetM, latched = {touchdownLat: 0, touchdownLon: 0, touchdownFps: 0}, ground = false, asked = 0;
    const api = {touch, asked: () => asked,
        run(ms, onGround, extra = {}, speed = 25) {
            for (const end = t + ms; t < end;) {
                t += 100; y += speed / 10;
                if (onGround && !ground) latched = {touchdownLat: north(y), touchdownLon: east(x), touchdownFps: latched.touchdownFps - 1};
                ground = onGround;
                touch.observe({observedAt: t, lat: north(y), lon: east(x), onGround, simPaused: false, inMenuOrMap: false, slewActive: false, ...latched, ...extra},
                    (point, done) => { asked++; lookup(point, done); });
            }
            return api;
        },
        air: (ms, extra) => api.run(ms, false, extra), roll: (ms, extra) => api.run(ms, true, extra),
        land: () => { api.run(40000, false); y = -100; api.t = t; return api.place(); },
        // Nach dem Sprung ans Bahnende ein kurzes Stück fliegen, damit der Kurs stimmt.
        place: () => { api.run(1500, false); return api; }, set: value => { x = value; }};
    return api;
}

test('centerline: a third of the way to the edge, clearly from two thirds, at least two metres', () => {
    const at = (offsetM, widthM) => centerline({offsetM, widthM});
    assert.deepEqual(at(3.8, 16), {side: 'rechts', far: false}, 'field test 23.12.2026');
    assert.deepEqual(at(-3.8, 16), {side: 'links', far: false});
    assert.equal(at(3.8, 45), null, 'the same distance on a wide runway');
    assert.equal(at(2.6, 16), null);
    assert.deepEqual(at(5.4, 16), {side: 'rechts', far: true});
    assert.equal(at(1.9, 8), null);
    for (const missing of [null, undefined, {}, {offsetM: 5}, {offsetM: NaN, widthM: 20}, {offsetM: 5, widthM: 0}]) assert.equal(centerline(missing), null);
});

test('measured landing: offset, clean, bounce, gear spring, unknown runway', () => {
    assert.equal(rig(3.8).air(60000).touch.current(), null, 'still flying');
    assert.deepEqual(rig(3.8).land().roll(3000).touch.current(), RIGHT);
    assert.equal(rig(0.5).land().roll(3000).touch.current(), null);
    assert.equal(rig().land().roll(500).air(300).roll(3000).touch.current(), null, 'gear spring');
    assert.deepEqual(rig().land().roll(500).air(900).roll(3000).touch.current(), HOP);
    assert.equal(rig().land().roll(500).air(15000).roll(3000).touch.current(), null, 'go-around, not a bounce');
    for (const lookup of [(point, done) => done(undefined, 'timeout'), () => {}, (point, done) => done([{...STRIP, lat: 48.5}])])
        assert.equal(rig(5, lookup).land().roll(3000).touch.current(), null, 'no runway, no claim');
    const first = rig(3.8).land().roll(500); first.set(0); assert.equal(first.air(900).roll(3000).touch.current().off.side, 'rechts', 'the first contact counts');
});

test('a new landing starts clean; hops at take-off, slew and data gaps leave nothing', () => {
    const again = rig(3.8).land().roll(500).air(900).roll(3000);
    assert.equal(again.touch.current().hop, true);
    again.set(0); again.air(31000);
    assert.equal(again.touch.current(), null);
    const start = rig(3.8).roll(5000).air(900).roll(3000);
    assert.equal(start.touch.current(), null); assert.equal(start.asked(), 0, 'no runway query for a hop at take-off');
    assert.equal(rig(3.8).land().roll(3000).roll(100, {slewActive: true}).touch.current(), null);
    const gap = rig(3.8).land().roll(3000);
    gap.touch.observe({observedAt: 2e9, onGround: true});
    assert.equal(gap.touch.current(), null);
});

test('logbook and landing remark share one runway query', () => {
    const h = Object.assign(new EventEmitter(), {lists: 0, addToFacilityDefinition() {}, requestFacilitiesListEx1(type, id) { this.lists++; this.id = id; }, requestFacilityData() {}});
    const lookup = createRunwayLookup(h), seen = [];
    lookup({lat: 48, lon: 9}, (rows, error) => seen.push(['a', error]));
    lookup({lat: 48, lon: 9}, (rows, error) => seen.push(['b', error]));
    lookup({lat: 48.1, lon: 9}, () => {});
    assert.equal(h.lists, 2);
    h.emit('airportList', {requestID: h.id - 1, entryNumber: 0, outOf: 1, arraySize: 0, airports: []});
    assert.deepEqual(seen, [['a', 'none-nearby'], ['b', 'none-nearby']]);
    lookup.dispose();
});

test('words: no number, bounce takes the praise away, both facts in task, fixed sentence and later answer', () => {
    for (const stage of Object.keys(mood.STAGES)) for (const name of ['pleased', 'plain', 'amused', 'dry', 'relieved', 'uneasy', 'scared', 'queasy']) for (const touch of [HOP, RIGHT, FAR]) {
        const event = {stage, mood: name, touch}, all = mood.landingTask(event) + mood.landingFixed(event) + mood.stageWord(stage, touch);
        assert.doesNotMatch(all, /\d|undefined|null|\?/);
        assert.equal(/hochgehüpft/.test(mood.landingTask(event)), touch.hop);
        assert.equal(/Bahnmitte aufgekommen/.test(mood.landingTask(event)), !!touch.off);
        assert.equal(mood.landingTask({stage, mood: name}), mood.landingTask({stage, mood: name, touch: null}));
    }
    assert.equal(mood.stageWord('smooth', FAR), 'ordentlich, nichts Besonderes, mit einem Hüpfer, deutlich links der Bahnmitte');
});

test('free flight: event carries stage and touch, the log has no words', () => {
    const run = (fpm, touch) => {
        let t = 1e9, input; const lines = [], events = [];
        const reactions = createReactions({now: () => t}), profile = {id: 'p', traits: {anxiety: 0, humor: 5, initiative: 5}, interests: []};
        const part = createLanding({sample: {get: () => input}, reactions, now: () => t, log: line => lines.push(line)});
        reactions.setProfile(profile); part.setProfile(profile);
        for (let i = 0; i < 300; i++) {
            t += 500;
            const down = i >= 200;
            input = {observedAt: t, lat: 48, lon: 9, onGround: down, gsKts: down ? 30 : 90, simPaused: false, touchdownFpm: down ? fpm : -900, touch: down ? touch : null};
            part.update(input, t);
            const event = part.event(input, t, () => ''); if (event) { events.push(event); assert.equal(part.fits(event), true); }
        }
        return {events, lines, later: part.promptLines()[0]};
    };
    const field = run(-160, RIGHT);
    assert.deepEqual(field.events.map(e => [e.stage, e.touch]), [['smooth', RIGHT]]);
    assert.match(field.later, /ordentlich, nichts Besonderes, etwas rechts der Bahnmitte\. /);
    assert.match(field.lines[0], /^COMPANION_LANDING stage=smooth mood=pleased hop=0 off=some$/);
    assert.equal(run(-100, null).events[0].stage, 'soft');
    assert.equal(run(-100, HOP).events[0].stage, 'smooth');
    assert.equal(run(-600, HOP).events[0].stage, 'hard');
});

test('mission: prompt, arrival fact, fixed sentence and farewell know it; already commented keeps the plain stage', () => {
    const context = {baseContext: 'ROLLE.', passenger: {role: 'Gast'}};
    assert.match(core.commentPrompt(context, 'smooth', '', RIGHT), /ordentlich, nichts Besonderes, etwas rechts der Bahnmitte\./);
    assert.match(core.rollFacts('firm', '', FAR).fact, /mit einem Hüpfer, deutlich links/);
    assert.match(core.fallbackText('smooth', '', context, HOP), /Hüpfer/);
    assert.match(core.farewellHintFor('smooth', false, RIGHT), /rechts der Bahnmitte\. Wenn du sie/);
    assert.equal(core.farewellHintFor('smooth', true, RIGHT), core.farewellHintFor('smooth', true));
    assert.ok(core.farewellHintFor('smooth', false, FAR).length < 300);
});

test('mission flight through the real runtime: bounce and offset reach the arrival announcement', async t => {
    const h = await flight(t, apt(ARRIVAL));
    await h.fly(AWAY); await h.land({...AWAY, touch: FAR}, -100);
    assert.deepEqual(h.voices(), ['roll:smooth']);
    assert.match(h.spoken.at(-1).payload.prompt, /mit einem Hüpfer, deutlich links der Bahnmitte/);
    assert.ok(h.logs.some(line => /MISSION_LANDING_VOICE form=roll stage=smooth .*hop=1 off=far/.test(line)));
});
