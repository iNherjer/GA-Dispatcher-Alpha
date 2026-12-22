'use strict';
// Landungskommentar (Umbauplan §23.13): Erkennung der Aufsetzrate, Stufen, Stimmung, Rahmen, Auskunft, Zusammenspiel.
const test = require('node:test');
const assert = require('node:assert/strict');
const {createLanding, stageFor} = require('./tracker-companion-landing');
const {createReactions} = require('./tracker-companion-reactions');
const {createCompanionToolbox} = require('./tracker-companion-toolbox');
const {landingMood, landingTask, landingFixed, ttsStyle, STAGES} = require('./tracker-companion-mood');

const SEC = 1000, MIN = 60 * SEC;
const profile = ({anxiety = 0, humor = 5, initiative = 5} = {}) => ({id: 'p', traits: {anxiety, humor, initiative, curiosity: 5, adventure: 0}, interests: []});
const AIR = {onGround: false, aglFt: 3000, gsKts: 95, simPaused: false, slewActive: false, touchdownFpm: -900, lat: 48, lon: 8};
const GROUND = {...AIR, onGround: true, aglFt: null, gsKts: 60};

function rig({silence = () => '', sick = false, ...traits} = {}) {
    const state = {t: 1e9, input: null, silence, sick}, lines = [], events = [], asked = [];
    const reactions = createReactions({now: () => state.t});
    const part = createLanding({sample: {get: () => state.input}, reactions, sick: () => state.sick, feeling: () => 'dir ist flau',
        now: () => state.t, log: l => lines.push(l)});
    const setProfile = next => { reactions.setProfile(profile(next)); part.setProfile(profile(next)); };
    setProfile(traits);
    // Zwei Messungen je Sekunde.
    function run(ms, input) {
        const seen = [];
        for (const end = state.t + ms; state.t < end;) {
            state.t += 500;
            state.input = {...input, observedAt: state.t};
            part.update(state.input, state.t);
            const event = part.event(state.input, state.t, typeof state.silence === 'function' ? (...args) => { asked.push(args); return state.silence(); } : undefined);
            if (event) seen.push(event);
        }
        events.push(...seen);
        return seen;
    }
    const api = {state, lines, events, asked, reactions, part, run, setProfile,
        approach: (ms = 2 * MIN, fpm = -900) => run(ms, {...AIR, touchdownFpm: fpm}),
        air: (ms, fpm) => run(ms, {...AIR, touchdownFpm: fpm}),
        roll: (fpm, ms = 5 * SEC) => run(ms, {...GROUND, touchdownFpm: fpm}),
        slow: (fpm, ms = 10 * SEC, gsKts = 35) => run(ms, {...GROUND, gsKts, touchdownFpm: fpm}),
        land(fpm, before = -900) { api.approach(2 * MIN, before); api.roll(fpm); return api.slow(fpm); }};
    return api;
}

test('stages: exact limits, sign does not matter, one comment each', () => {
    for (const [fpm, stage] of [[1, 'soft'], [199, 'soft'], [200, 'smooth'], [349, 'smooth'], [350, 'firm'], [500, 'firm'], [501, 'hard'], [1500, 'hard']]) {
        assert.equal(stageFor(fpm), stage);
        for (const rate of [-fpm, fpm]) assert.deepEqual(rig().land(rate).map(e => [e.kind, e.stage]), [['landing', stage]], String(rate));
    }
});

test('mood: humour and fear of flying colour it, sickness goes first', () => {
    const row = (traits, sick) => Object.keys(STAGES).map(stage => landingMood(profile(traits), stage, sick));
    assert.deepEqual(row({anxiety: 0, humor: 10}), ['pleased', 'pleased', 'amused', 'dry']);
    assert.deepEqual(row({anxiety: 2, humor: 4}), ['pleased', 'pleased', 'amused', 'dry']);
    assert.deepEqual(row({anxiety: 0, humor: 3}), ['plain', 'plain', 'plain', 'plain']);
    assert.deepEqual(row({anxiety: 3, humor: 10}), ['pleased', 'pleased', 'amused', 'uneasy']);
    assert.deepEqual(row({anxiety: 5, humor: 0}), ['plain', 'plain', 'plain', 'uneasy']);
    assert.deepEqual(row({anxiety: 7, humor: 5}), ['pleased', 'pleased', 'amused', 'uneasy']);
    assert.deepEqual(row({anxiety: 8, humor: 10}), ['relieved', 'relieved', 'relieved', 'scared']);
    assert.deepEqual(row({anxiety: 10, humor: 0}), ['relieved', 'relieved', 'relieved', 'scared']);
    for (const anxiety of [0, 5, 10]) assert.deepEqual(row({anxiety, humor: 10}, true), Array(4).fill('queasy'));
});

test('task: never a number, a reproach, advice or a question; every pair has a fixed sentence; dry is the approved one', () => {
    for (const stage of Object.keys(STAGES)) for (const [anxiety, humor, sick] of [[0, 2], [0, 5], [5, 5], [10, 5], [0, 5, true]]) {
        const event = {stage, mood: landingMood(profile({anxiety, humor}), stage, sick)};
        const task = landingTask(event), fixed = landingFixed(event);
        assert.match(task, /ohne ihn etwas zu fragen.*keine Vorwürfe.*nicht, wie er fliegen soll/);
        assert.doesNotMatch(task + fixed + STAGES[stage].cause + STAGES[stage].word, /\d|undefined/);
        assert.doesNotMatch(fixed, /\?/);
        if (sick) assert.match(task, /keinen Scherz/);
        else assert.notEqual(ttsStyle(event.mood), '');
    }
    assert.match(landingTask({stage: 'soft', mood: 'relieved'}), /ehrliches Lob.*erleichtert/);
    assert.equal(landingTask({stage: 'hard', mood: 'dry'}), 'Die Landung war hart, und du nimmst es mit trockenem Humor. Sag das dem Piloten von dir aus kurz, ohne ihn etwas zu fragen.'
        + ' Es geht um dein Gefühl, nicht um den Magen. Mach ihm keine Vorwürfe und sag ihm nicht, wie er fliegen soll. Du weißt nur den Anlass, als Daten:');
    assert.equal(landingFixed({stage: 'hard', mood: 'dry'}), 'Gut, unten sind wir auf jeden Fall.');
});

test('timing: silent above 40 kt, speaks below it after two settled seconds, once', () => {
    const run = rig();
    run.approach();
    assert.deepEqual(run.roll(-700, 30 * SEC), []);
    assert.deepEqual(run.slow(-700, 5 * SEC, 41), []);
    assert.equal(run.slow(-700, 500, 40).length, 1);
    run.slow(-700, MIN, 0); run.roll(-700, MIN); run.slow(-800, MIN, 0);
    run.air(10 * SEC, -800); run.roll(-750); run.slow(-750, MIN, 0);
    assert.equal(run.events.length, 1, 'rolling, standing and a short hop afterwards');
    const slowPlane = rig();
    slowPlane.approach();
    assert.deepEqual(slowPlane.slow(-300, 1500), [], 'touches down below 40 kt: wait for bounces and the late rate');
    assert.equal(slowPlane.slow(-300, SEC).length, 1);
});

test('only a changed rate counts; late, between two samples, gaps in the value, implausible, unknown', () => {
    assert.deepEqual(rig().land(-900), [], 'same rate as before');
    const start = rig();
    start.slow(-900, MIN, 0);
    assert.deepEqual(start.events, [], 'old value at the start');
    const late = rig();
    late.approach(); late.roll(-900, 1000);
    assert.deepEqual(late.slow(-900, 2500), [], 'still the old rate');
    assert.deepEqual(late.slow(-300).map(e => e.stage), ['smooth']);
    const between = rig();
    between.approach(); between.air(5 * SEC, -700); between.roll(-150);
    assert.deepEqual(between.slow(-150).map(e => e.stage), ['hard']);
    const nulls = rig();
    nulls.approach(); nulls.air(SEC, null); nulls.roll(-900); nulls.roll(null, SEC); nulls.slow(-900);
    assert.deepEqual(nulls.events, []);
    for (const rate of [null, undefined, NaN, -7000]) assert.deepEqual(rig().land(rate), [], String(rate));
    const unknown = rig();
    unknown.approach(2 * MIN, null); unknown.roll(-700); unknown.slow(-700);
    assert.deepEqual(unknown.events, [], 'no value before to compare with');
    const noSpeed = rig();
    noSpeed.approach(); noSpeed.roll(-700); noSpeed.slow(-700, MIN, null);
    assert.deepEqual(noSpeed.events, []);
});

test('hops are one landing and the hardest contact counts', () => {
    const run = rig();
    run.approach(); run.roll(-150, SEC); run.air(3 * SEC, -150); run.roll(-450, SEC); run.air(2 * SEC, -450); run.roll(-250);
    assert.deepEqual(run.slow(-250).map(e => e.stage), ['firm']);
    // Hüpfer nach dem Kommentar: kein zweiter, der vorbereitete Satz passt nicht mehr, die Auskunft schon.
    const after = rig();
    const [event] = after.land(-150);
    assert.equal(after.part.fits(event), true);
    after.air(SEC, -150);
    assert.equal(after.part.fits(event), false, 'in the air');
    after.slow(-300, 2 * SEC);
    assert.equal(after.part.fits(event), false, 'another stage, same mood');
    after.slow(-600, 3 * SEC);
    assert.equal(after.events.length, 1);
    assert.match(after.part.promptLines()[0], /danach fragt: hart/);
});

test('go-around and touch-and-go stay silent and do not count for the landing that follows', () => {
    const run = rig();
    run.approach(); run.roll(-700);
    assert.deepEqual(run.air(3 * MIN, -700), []);
    run.roll(-120);
    assert.deepEqual(run.slow(-120).map(e => e.stage), ['soft']);
    // Beim Aufsetzen kurz unter 40 kt, dann wieder Gas: der Satz fällt weg.
    const go = rig();
    const [event] = go.land(-300);
    go.roll(-300, SEC);
    assert.equal(go.part.fits(event), false);
});

test('30 s in the air make a new landing: a bounce does not, pattern and slow touch-and-go do', () => {
    // Kommentiert, dann noch im Rollen (35 kt) wieder in der Luft.
    for (const [seconds, count] of [[2, 1], [10, 1], [29, 1], [31, 2], [180, 2]]) {
        const run = rig();
        run.land(-300);
        run.air(seconds * SEC, -300); run.roll(-450); run.slow(-450);
        assert.equal(run.events.length, count, `${seconds} s`);
    }
    // Voll ausgerollt, neu gestartet.
    const again = rig();
    again.land(-300); again.slow(-300, 5 * SEC, 0);
    again.air(35 * SEC, -300); again.roll(-120); again.slow(-120);
    assert.deepEqual(again.events.map(e => e.stage), ['smooth', 'soft']);
});

test('every landing gets its comment: several within 15 minutes, budget untouched and irrelevant', () => {
    const run = rig();
    for (let i = 0; i < 3; i++) run.reactions.take('fear');
    let before = -900;
    for (const fpm of [-150, -300, -450, -600, -151]) { assert.equal(run.land(fpm, before).length, 1, String(fpm)); run.slow(fpm, 5 * SEC, 0); before = fpm; }
    assert.equal(run.events.length, 5);
    const free = rig();
    free.land(-150);
    assert.equal(free.reactions.blocked('fear', {...AIR}), '', 'takes nothing from the shared budget');
});

test('initiative 0 says nothing, but knows it when asked', () => {
    const run = rig({initiative: 0});
    assert.deepEqual(run.land(-600), []);
    run.slow(-600, MIN, 0);
    assert.deepEqual(run.events, []);
    assert.match(run.part.promptLines()[0], /hart/);
});

test('something disturbs: waits up to 30 s, then never; asks for the short pause after talking', () => {
    const run = rig({silence: () => 'radio'});
    assert.deepEqual(run.land(-150), []);
    run.state.silence = () => '';
    assert.equal(run.slow(-150, SEC).length, 1);
    assert.deepEqual(run.asked[0], [null, 15 * SEC]);
    const long = rig({silence: () => 'talking'});
    long.land(-150); long.slow(-150, 25 * SEC, 10);
    long.state.silence = () => '';
    assert.deepEqual(long.slow(-150, 5 * MIN, 0), []);
    assert.equal(long.lines.filter(l => /reason=expired/.test(l)).length, 1);
    assert.equal(long.lines.filter(l => /reason=talking/.test(l)).length, 1, 'one line per reason');
    const gap = rig({silence: () => 'radio'});
    gap.land(-150);
    gap.state.t += 6 * SEC;
    gap.state.silence = () => '';
    assert.deepEqual(gap.slow(-150, 5 * SEC), [], 'not after a data gap');
    const unknown = rig({silence: null});
    assert.deepEqual(unknown.land(-150), []);
    assert.doesNotMatch(run.lines.join('\n') + long.lines.join('\n'), /150|weich/);
});

test('fits(): same landing, stage and mood, still rolling out, not too late', () => {
    const run = rig();
    const [event] = run.land(-600);
    assert.equal(run.part.fits(event), true);
    run.state.sick = true;
    assert.equal(run.part.fits(event), false, 'got sick');
    run.state.sick = false;
    run.slow(-600, 45 * SEC, 0);
    assert.equal(run.part.fits(event), false, 'too late');
});

test('sick: no joke, her condition is the fact', () => {
    const run = rig({humor: 10, sick: true});
    assert.deepEqual(run.land(-600).map(e => [e.mood, e.facts]), [['queasy', {anlass: 'die harte Landung gerade eben', befinden: 'dir ist flau'}]]);
});

test('short flight, loading, pause, gap, slew, reload, tracker restart', () => {
    const cases = {
        short: run => { run.approach(25 * SEC); },
        paused: run => { run.approach(25 * SEC); run.run(5 * MIN, {...AIR, simPaused: true}); },
        gap: run => { run.approach(); run.state.t += 6 * SEC; run.approach(25 * SEC); },
        slew: run => { run.approach(); run.run(SEC, {...AIR, slewActive: true}); run.approach(25 * SEC); },
        reload: run => { run.approach(); run.run(500, {...AIR, freeFlightReset: true}); run.approach(25 * SEC); },
        restart: run => { run.approach(); run.part.reset(); run.approach(25 * SEC); },
        gapOnRunway: run => { run.approach(); run.roll(-700); run.state.t += 6 * SEC; }
    };
    for (const [name, prepare] of Object.entries(cases)) {
        const run = rig();
        prepare(run); run.roll(-700); run.slow(-700);
        assert.deepEqual(run.events, [], name);
    }
    const paused = rig();
    paused.approach(); paused.run(5 * MIN, {...AIR, simPaused: true}); paused.roll(-700);
    paused.run(MIN, {...GROUND, gsKts: 30, simPaused: true, touchdownFpm: -700});
    assert.equal(paused.slow(-700).length, 1, 'a pause keeps the approach and the rollout');
    let i = 0;
    const noisy = rig();
    noisy.approach(); noisy.roll(-250);
    for (; i < 40; i++) noisy.slow(i % 3 ? -250 : null, 500, 40 + (i % 2 ? 3 : -3));
    assert.equal(noisy.events.length, 1, 'speed around 40 kt');
});

test('asked later: known until the next takeoff, forgotten after slew, reload elsewhere and session end', () => {
    const run = rig({anxiety: 9});
    assert.deepEqual(run.part.promptLines(), []);
    run.land(-600);
    assert.match(run.part.promptLines()[0], /nur falls der Pilot danach fragt: hart, du hast richtig Angst\. Zahlen/);
    assert.equal(run.part.voiceMood(), 'scared');
    run.slow(-600, 40 * MIN, 0);
    assert.match(run.part.promptLines()[0], /hart, du hattest vorhin richtig Angst, jetzt geht es wieder/);
    assert.equal(run.part.voiceMood(), null);
    run.run(500, {...GROUND, gsKts: 0, touchdownFpm: -600, freeFlightReset: true});
    assert.equal(run.part.promptLines().length, 1, 'end of a short flight at the same place');
    run.air(10 * SEC, -600);
    assert.equal(run.part.promptLines().length, 1);
    run.air(25 * SEC, -600);
    assert.deepEqual(run.part.promptLines(), []);
    for (const leave of [r => r.run(500, {...GROUND, slewActive: true}), r => r.run(500, {...GROUND, gsKts: 0, lat: 48.2}),
        r => r.run(500, {...GROUND, completedFlight: {endReason: 'reposition'}}), r => r.part.forget(), r => r.part.reset()]) {
        const other = rig();
        other.land(-150);
        assert.match(other.part.promptLines()[0], /danach fragt: sehr weich\. /);
        leave(other);
        assert.deepEqual(other.part.promptLines(), []);
    }
});

// ---- im Werkzeugkasten ----
function boxRig(traits = {}, stomach = 0) {
    let t = 1e9;
    const box = createCompanionToolbox({now: () => t, log: () => {}, createSurroundings: () => ({update: async () => {}, readyElements: () => ({elements: [], partial: false})})});
    box.setProfile(profile(traits));
    box.setStomach(stomach);
    const calm = {hdg: 0, altFt: 4000, bankDeg: 2, vsFpm: 0, gForce: 1, windKts: 5, windGustKts: 5, turbulencePct: 5, inCloud: false, visKm: 30, precipActive: false};
    const run = (ms, over) => {
        const seen = [];
        for (const end = t + ms; t < end;) {
            t += 500;
            const event = box.observe({...AIR, ...calm, observedAt: t, ...over}, {available: true, quiet: false, open: false, silence: () => ''});
            if (event) { seen.push(event); if (event.kind === 'landing') assert.equal(box.fits(event), true); box.heard(event); box.done(event); }
        }
        return seen;
    };
    const rollout = fpm => [...run(5 * SEC, {...GROUND, touchdownFpm: fpm}), ...run(10 * SEC, {...GROUND, gsKts: 35, touchdownFpm: fpm}),
        ...run(MIN, {...GROUND, gsKts: 0, touchdownFpm: fpm})];
    return {box, run, rollout, landingLine: () => box.promptLines().filter(l => /letzte Landung/.test(l))};
}

test('toolbox: one reaction per landing for calm and anxious alike, no second one from fear; flight end keeps the answer', () => {
    for (const anxiety of [0, 5, 10]) for (const fpm of [-150, -300, -450, -700]) {
        const {box, run, rollout, landingLine} = boxRig({anxiety});
        run(3 * MIN, {});
        assert.deepEqual(rollout(fpm).map(e => e.kind), ['landing'], `${anxiety} ${fpm}`);
        run(500, {...GROUND, gsKts: 0, touchdownFpm: fpm, completedFlight: {endReason: 'landed'}, engRpm: 0});
        assert.equal(landingLine().length, 1);
        assert.deepEqual(run(10 * MIN, {...GROUND, gsKts: 0, touchdownFpm: fpm, engRpm: 0}), []);
        box.flush();
        assert.deepEqual(landingLine(), []);
    }
});

test('toolbox: sick at landing, she says it once in the landing comment and not again as nausea', () => {
    const {box, run, rollout} = boxRig({humor: 10}, 10);
    run(3 * MIN, {});
    // Unter 1000 ft AGL: Ihr wird übel, ohne dass sie es schon sagen konnte.
    for (let i = 0; i < 12 && box.voiceStage() !== 'deutlich'; i++) { run(6 * SEC, {bankDeg: 50, aglFt: 500}); run(14 * SEC, {aglFt: 500}); }
    assert.equal(box.voiceStage(), 'deutlich');
    const seen = rollout(-600);
    assert.deepEqual(seen.map(e => [e.kind, e.mood]), [['landing', 'queasy']]);
    assert.match(seen[0].facts.befinden, /flau|uebel/);
});
