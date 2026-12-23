'use strict';
// Empfindlicher Magen (Umbauplan §23.13, I2): Regler, Rauschen, ruhiger Flug, Abklingen, Meldungen, gemeinsamer Rahmen.
const test = require('node:test');
const assert = require('node:assert/strict');
const nausea = require('./tracker-pax-nausea-core');
const {createStomach} = require('./tracker-companion-stomach');
const {createReactions} = require('./tracker-companion-reactions');
const {createCompanionToolbox} = require('./tracker-companion-toolbox');

const MIN = 60 * 1000;
const profile = initiative => ({id: 'p', traits: {initiative, curiosity: 5}, interests: []});
// Wiederholbares Rauschen (Normalverteilung).
function noise(seed = 1) {
    let s = seed;
    const next = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    return sd => Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next()) * sd;
}
// Zwei Messungen je Sekunde wie im Tracker. fly(ms, over) liefert alle Ereignisse; play=false: nichts war zu hören.
function rig({stomach = 5, initiative = 5, silence = () => '', play = true} = {}) {
    const state = {t: 1e9, silence, play, input: null}, lines = [], events = [];
    const reactions = createReactions({now: () => state.t});
    reactions.setProfile(profile(initiative));
    const part = createStomach({sample: {get: () => state.input}, reactions, now: () => state.t, log: l => lines.push(l)});
    part.setStomach(stomach);
    function fly(ms, over = {}) {
        const seen = [];
        for (const end = state.t + ms; state.t < end;) {
            state.t += 500;
            state.input = {observedAt: state.t, onGround: false, aglFt: 3000, gsKts: 95, simPaused: false, slewActive: false,
                bankDeg: 2, vsFpm: 50, gForce: 1, windKts: 8, windGustKts: 9, turbulencePct: 5, ...(typeof over === 'function' ? over(state.t) : over)};
            part.update(state.input, state.t);
            const event = part.event(state.input, state.t, state.silence);
            if (!event) continue;
            seen.push(event); events.push(event);
            if (state.play) part.heard(event);
        }
        return seen;
    }
    // Steilkurven: 6 s über 45 Grad, dann 14 s gerade.
    const turns = (count, over = {}) => Array.from({length: count}, () => [...fly(6000, {...over, bankDeg: 50}), ...fly(14000, over)]).flat();
    return {state, lines, events, part, fly, turns, reactions, feeling: () => part.promptLines().join(' ')};
}

test('calm cruise, with noisy telemetry too: never sick, nothing to say, normal voice', () => {
    for (const stomach of [0, 5, 10]) {
        const run = rig({stomach}), n = noise(7);
        run.fly(60 * MIN, () => ({bankDeg: 3 + n(3), vsFpm: n(200), gForce: 1 + n(0.05), windKts: 12 + n(2), windGustKts: 15 + n(2), turbulencePct: Math.max(0, 12 + n(6))}));
        assert.deepEqual(run.events, []);
        assert.equal(run.part.voiceStage(), '');
        assert.deepEqual(run.part.promptLines(), []);
        assert.deepEqual(run.lines, []);
    }
});

test('missing or broken values never trigger anything', () => {
    const run = rig({stomach: 10});
    run.fly(20 * MIN, {bankDeg: null, vsFpm: null, gForce: null, windKts: null, windGustKts: null, turbulencePct: null});
    run.fly(5 * MIN, {bankDeg: undefined, vsFpm: NaN, gForce: undefined, windKts: undefined, windGustKts: undefined, turbulencePct: undefined});
    assert.equal(run.part.voiceStage(), '');
    assert.deepEqual(run.events, []);
});

test('noise around a limit is one event, not a new one with every sample', () => {
    // Eine lange Kurve um 34 Grad und Wind um 24 kt: einzeln zählt jede Überschreitung, gehalten nur eine.
    const run = rig({stomach: 10}), n = noise(3);
    run.fly(30 * 1000);
    run.fly(2 * MIN, () => ({bankDeg: 34 + n(2), windKts: 24 + n(1.5), windGustKts: 30}));
    assert.equal(run.part.voiceStage(), '', run.lines.join('\n'));
    // Einzelne Ausreißer der Steigrate verschwinden in der Glättung.
    const spikes = rig({stomach: 10});
    let i = 0;
    spikes.fly(10 * MIN, () => ({vsFpm: ++i % 40 ? 0 : -1900}));
    assert.equal(spikes.part.voiceStage(), '');
});

test('the slider: 0 never, 5 like a mission passenger with medium tolerance, 10 clearly earlier', () => {
    const turnsUntil = stomach => {
        const run = rig({stomach});
        run.fly(30 * 1000);
        for (let i = 1; i <= 12; i++) { run.turns(1); if (['deutlich', 'elend'].includes(run.part.voiceStage())) return i; }
        return Infinity;
    };
    const counts = [0, 2, 5, 8, 10].map(turnsUntil);
    assert.equal(counts[0], Infinity);
    assert.deepEqual([...counts].sort((a, b) => b - a), counts);
    assert.ok(counts[4] < counts[2] && counts[2] < counts[1], counts.join(' '));
    // Mitte = mittlere Toleranz: derselbe Wert wie die Missionsrechnung aus denselben Ereignissen.
    const summary = n => ({pilotEvents: n, pilotSevere: n});
    const step = (extra, n, now, prior) => nausea.observe(prior, {now, summary: summary(n), onGround: false, ...extra});
    const mission = {tolerance: {g: 'mittel', bank: 'mittel'}}, own = {sensitivity: 1};
    assert.deepEqual(step(own, 2, 2000, step(own, 0, 1000)), step(mission, 2, 2000, step(mission, 0, 1000)));
    assert.deepEqual(step({...mission, sensitivity: undefined}, 2, 2000, step(mission, 0, 1000)), step(mission, 2, 2000, step(mission, 0, 1000)));
});

test('says it once per worsening from „deutlich“ on, once after recovery, and knows it when asked', () => {
    const run = rig({stomach: 5});
    run.fly(30 * 1000);
    const worse = run.turns(4);
    assert.deepEqual(worse.map(e => e.change), ['worse']);
    assert.match(worse[0].facts.befinden, /deutlich flau|richtig uebel/);
    assert.match(run.feeling(), /nur falls der Pilot danach fragt: dir ist/);
    // Verschlechterung auf „elend“ meldet sie wieder, aber erst nach 15 min; vorher klingt nur die Stimme so.
    assert.deepEqual(run.turns(5), []);
    assert.equal(run.part.voiceStage(), 'elend');
    const later = run.fly(20 * MIN);
    assert.deepEqual(later.map(e => e.change), ['better'], 'the older worsening is not said after the fact');
    assert.equal(run.part.voiceStage(), '');
    assert.deepEqual(run.fly(60 * MIN), []);
    assert.deepEqual(run.part.promptLines(), [], 'long over: nothing left to know');
    assert.doesNotMatch(run.lines.join('\n'), /flau|uebel|übel/);
});

test('steady turbulence makes her sick and is not described as getting better', () => {
    const run = rig({stomach: 10}), n = noise(5);
    run.fly(30 * 1000);
    const seen = run.fly(12 * MIN, () => ({turbulencePct: 70 + n(4)}));
    assert.deepEqual(seen.map(e => e.change), ['worse']);
    assert.doesNotMatch(run.feeling(), /besser/);
    run.fly(4 * MIN);
    assert.match(run.feeling(), /besser/, 'calm air: wearing off');
});

test('a mild queasiness is only heard and answered, never announced', () => {
    const run = rig({stomach: 5});
    run.fly(30 * 1000);
    run.turns(2);
    assert.equal(run.part.voiceStage(), 'leicht');
    assert.match(run.feeling(), /etwas flau/);
    run.fly(30 * MIN);
    assert.deepEqual(run.events, []);
});

test('initiative 0 and heights below 1000 ft AGL: no reaction on her own, the voice still sounds sick', () => {
    const quiet = rig({initiative: 0});
    quiet.fly(30 * 1000);
    assert.deepEqual(quiet.turns(6), []);
    assert.equal(quiet.part.voiceStage(), 'elend');
    assert.match(quiet.feeling(), /uebel/);
    for (const aglFt of [999, null]) {
        const low = rig();
        low.fly(30 * 1000);
        assert.deepEqual(low.turns(4, {aglFt}), [], String(aglFt));
        assert.notEqual(low.part.voiceStage(), '');
        assert.deepEqual(low.fly(2000).map(e => e.change), ['worse'], 'high enough again');
    }
});

test('kept back while something disturbs, said afterwards; not heard means not said, but the limit still counts', () => {
    const run = rig({silence: () => 'radio'});
    run.fly(30 * 1000);
    assert.deepEqual(run.turns(4), []);
    assert.equal(run.lines.filter(l => /COMPANION_REACTION .*reason=radio/.test(l)).length, 1);
    run.state.silence = () => '';
    run.state.play = false;
    assert.equal(run.fly(1000).length, 1);
    run.state.play = true;
    assert.deepEqual(run.turns(6), [], 'no retry within 15 minutes');
    const again = Array.from({length: 40}, () => run.turns(1)).flat();
    assert.deepEqual(again.map(e => e.change), ['worse'], 'still sick after 15 minutes: said then');
});

test('fits(): recovered, too low or worse again stops the sentence before it is spoken', () => {
    const run = rig();
    run.fly(30 * 1000);
    const [worse] = run.turns(4);
    assert.equal(run.part.fits(worse), true);
    run.state.input = {...run.state.input, aglFt: 600};
    assert.equal(run.part.fits(worse), false);
    const [better] = run.fly(20 * MIN);
    assert.equal(run.part.fits(better), true);
    assert.equal(run.part.fits(worse), false);
});

test('pause, slew and a data gap: nothing counts at once, the feeling survives', () => {
    const run = rig({stomach: 10});
    run.fly(30 * 1000);
    run.turns(1);
    const before = run.part.voiceStage();
    assert.equal(before, 'leicht');
    run.fly(MIN, {simPaused: true, bankDeg: 80, gForce: 4});
    run.fly(MIN, {slewActive: true, bankDeg: 80, turbulencePct: 100});
    run.state.t += 60 * 1000;
    run.fly(15 * 1000, {gForce: 3, turbulencePct: 100});
    assert.deepEqual(run.events, []);
    assert.ok(['leicht', ''].includes(run.part.voiceStage()));
});

test('ground and landing: nothing rises there, the feeling lasts and wears off; slider 0 ends it at once', () => {
    const run = rig({stomach: 10});
    run.fly(30 * 1000);
    run.fly(20 * MIN, {onGround: true, aglFt: null, gsKts: 0, windKts: 40, windGustKts: 60, turbulencePct: 90, gForce: 2});
    assert.equal(run.part.voiceStage(), '');
    run.turns(2);
    run.fly(1000, {onGround: true, aglFt: null, gsKts: 50});
    assert.notEqual(run.part.voiceStage(), '');
    run.part.setStomach(9);
    assert.notEqual(run.part.voiceStage(), '', 'another value keeps the state');
    run.part.setStomach(0);
    assert.equal(run.part.voiceStage(), '');
    assert.deepEqual(run.part.promptLines(), []);
});

test('shared frame: a nausea message in its own pause does not hold back fear (review 22.12.2026)', () => {
    let t = 1e9;
    const box = createReactions({now: () => t}), air = {onGround: false, aglFt: 3000};
    box.setProfile(profile(5));
    assert.equal(box.blocked('nausea', air), '');
    box.take('nausea');
    for (let i = 0; i < 4; i++) { t += MIN; assert.equal(box.blocked('nausea', air), 'cooldown'); }
    assert.equal(box.blocked('fear', air), '');
});

test('shared frame: 15 min per kind, three per hour together, nausea before fear, survives a profile change', () => {
    let t = 1e9;
    const box = createReactions({now: () => t}), air = {onGround: false, aglFt: 3000};
    assert.equal(box.blocked('fear', air), 'level');
    box.setProfile(profile(1));
    assert.equal(box.blocked('fear', air), '');
    box.take('fear');
    assert.equal(box.blocked('fear', air), 'cooldown');
    assert.equal(box.blocked('nausea', air), '', 'kinds count separately');
    assert.equal(box.blocked('fear', air), 'outranked');
    box.take('nausea');
    t += 15 * MIN;
    box.setProfile(profile(9));
    assert.equal(box.blocked('fear', air), '');
    box.take('fear');
    t += 15 * MIN;
    assert.equal(box.blocked('nausea', air), 'hour_limit');
    t += 30 * MIN;
    assert.equal(box.blocked('nausea', air), '');
    for (const [input, reason] of [[{onGround: false, aglFt: 999}, 'low'], [{onGround: false, aglFt: null}, 'low'], [{}, 'low'],
        [{onGround: true, gsKts: 60}, 'low'], [{onGround: true, gsKts: null}, 'low'], [{onGround: true, gsKts: 5}, '']]) {
        assert.equal(box.blocked('nausea', input), reason, JSON.stringify(input));
    }
});

test('toolbox: reminders come first, the reaction reaches the core with its own kind; reset ends the feeling', () => {
    let t = 1e9;
    const box = createCompanionToolbox({now: () => t, log: () => {}});
    box.setProfile(profile(5));
    box.setStomach(10);
    const seen = [];
    const fly = (ms, over = {}) => { for (const end = t + ms; t < end;) {
        t += 500;
        const event = box.observe({observedAt: t, lat: 48, lon: 8, hdg: 90, onGround: false, aglFt: 3000, altFt: 4000, gsKts: 95, simPaused: false, slewActive: false,
            bankDeg: 2, vsFpm: 0, gForce: 1, windKts: 5, windGustKts: 5, turbulencePct: 0, ...over}, {available: true, quiet: false, open: false, silence: () => ''});
        if (event) { seen.push(event); if (event.kind === 'nausea') box.heard(event); box.done(event); }
    } };
    fly(30 * 1000);
    for (let i = 0; i < 3; i++) { fly(6000, {bankDeg: 50}); fly(14000); }
    const mine = seen.filter(e => e.kind === 'nausea');
    assert.equal(mine.length, 1);
    assert.equal(box.fits(mine[0]), true);
    assert.notEqual(box.voiceStage(), '');
    assert.ok(box.promptLines().some(line => /Dein Befinden/.test(line)));
    box.reset();
    assert.equal(box.voiceStage(), '');
});

test('a talk holds the report back for 15 seconds only', () => {
    const run = rig();
    let talked = null;
    run.state.silence = (own, ms = 3 * MIN) => { talked ??= run.state.t; return run.state.t - talked < ms ? 'recent_talk' : ''; };
    run.turns(6);
    assert.equal(run.events.length, 1);
    assert.equal(run.events[0].change, 'worse');
    assert.ok(run.events[0] && run.state.t - talked < 3 * MIN);
});
