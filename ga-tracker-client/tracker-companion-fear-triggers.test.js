'use strict';
// Angst-Anlässe: Schwellen, Rauschen, Episoden, Unterbrechungen, Wolke, Sicht.
const test = require('node:test');
const assert = require('node:assert/strict');
const {createFearTriggers, thresholds, CAUSES} = require('./tracker-companion-fear-triggers');

const SEC = 1000, MIN = 60 * SEC;
// Wiederholbares Rauschen (Normalverteilung).
function noise(seed = 1) {
    let s = seed;
    const next = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    return sd => Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next()) * sd;
}
const CALM = {onGround: false, simPaused: false, slewActive: false, aglFt: 3000, gsKts: 95, bankDeg: 2, vsFpm: 50,
    turbulencePct: 5, inCloud: false, visKm: 30};
const GROUND = {onGround: true, aglFt: 0, gsKts: 60};
// Zwei Messungen je Sekunde; fly(ms, over) liefert die neuen Anlässe. over darf von der Flugdauer des Abschnitts abhängen.
function rig(level = 5) {
    const state = {t: 1e9}, events = [];
    const part = createFearTriggers();
    part.setLevel(level);
    function fly(ms, over = {}) {
        const seen = [];
        for (let age = 0; age < ms; age += 500) {
            state.t += 500;
            seen.push(...part.update({...CALM, ...(typeof over === 'function' ? over(age) : over)}, state.t));
        }
        events.push(...seen);
        return seen.map(e => e.cause);
    }
    return {state, events, part, fly, causes: () => events.map(e => e.cause)};
}
// Eingeschwungen: Schonfrist vorbei.
const ready = level => { const run = rig(level); run.fly(30 * SEC); return run; };
// Je Anlass ein Wert klar über der Schwelle jeder geprüften Stufe.
const EXTREME = {turbulence: {turbulencePct: 100}, bank: {bankDeg: -75}, sink: {vsFpm: -3500}, cloud: {inCloud: true}};

test('level 0 never; a calm noisy hour at 2, 5 and 10 has no cause', () => {
    const off = ready(0);
    off.fly(10 * MIN, {turbulencePct: 100, bankDeg: 80, vsFpm: -4000});
    off.fly(2 * MIN, {inCloud: true, visKm: 0.5});
    assert.deepEqual(off.events, []);
    for (const level of [-1, 11, 2.5, null, '5']) {
        const run = ready(level);
        run.fly(MIN, {turbulencePct: 100});
        assert.deepEqual(run.events, [], String(level));
    }
    for (const level of [2, 5, 10]) {
        const run = rig(level), n = noise(7);
        run.fly(60 * MIN, () => ({bankDeg: 3 + n(3), vsFpm: n(200), turbulencePct: Math.max(0, 12 + n(6)), visKm: 30 + Math.max(-3, Math.min(3, n(1.5)))}));
        assert.deepEqual(run.events, [], `level ${level}`);
        for (const cause of CAUSES) assert.equal(run.part.active(cause), false);
    }
});

test('thresholds: monotonic, and every cause comes earlier at a higher level', () => {
    for (let a = 1; a < 10; a++) {
        const low = thresholds(a), high = thresholds(a + 1);
        for (const key of ['turbulencePct', 'bankDeg', 'sinkFpm', 'cloudMs']) assert.ok(high[key] < low[key], key);
        assert.ok(high.visKm > low.visKm);
    }
    assert.deepEqual(thresholds(5), {turbulencePct: 65, bankDeg: 47.5, sinkFpm: 1800, cloudMs: 35000, visKm: 5});
    // Grenzwerte je Anlass: knapp darunter nichts, knapp darüber der Anlass.
    const cases = [['turbulence', l => l.turbulencePct, v => ({turbulencePct: v}), 1],
        ['bank', l => l.bankDeg, v => ({bankDeg: -v}), 1], ['sink', l => l.sinkFpm, v => ({vsFpm: -v}), 20]];
    for (const [cause, pick, input, margin] of cases) for (const level of [2, 5, 10]) {
        const under = ready(level);
        under.fly(2 * MIN, input(pick(thresholds(level)) - margin));
        assert.deepEqual(under.causes(), [], `${cause} ${level}`);
        const over = ready(level);
        over.fly(2 * MIN, input(pick(thresholds(level)) + margin));
        assert.deepEqual(over.causes(), [cause], `${cause} ${level}`);
        assert.equal(over.part.active(cause), true);
    }
    // Gleicher mittlerer Wert, höhere Stufe schlägt an, tiefere nicht.
    for (const [level, turb, cloud] of [[2, false, false], [5, false, false], [10, true, true]]) {
        const run = ready(level);
        run.fly(30 * SEC, {turbulencePct: 50});
        run.fly(20 * SEC, {inCloud: true});
        assert.deepEqual(run.causes(), [...(turb ? ['turbulence'] : []), ...(cloud ? ['cloud'] : [])], `level ${level}`);
    }
    const cloudAt = level => { const run = ready(level), from = run.state.t; run.fly(2 * MIN, {inCloud: true}); return run.events[0].at - from; };
    assert.deepEqual([2, 5, 10].map(cloudAt), [50 * SEC, 35 * SEC, 10 * SEC]);
    const sightAt = level => { const run = rig(level); run.fly(4 * MIN); run.fly(3 * MIN, {visKm: 2.5}); return run.events[0]?.at ?? Infinity; };
    const times = [2, 5, 10].map(sightAt);
    assert.ok(times[0] > times[1] && times[1] > times[2], times.join(' '));
});

test('short spikes, one sample every 10 s, never add up', () => {
    const run = ready(10);
    run.fly(20 * MIN, age => (age % (10 * SEC) ? {} : {turbulencePct: 100, bankDeg: 80, vsFpm: -9000, inCloud: true, visKm: 0.2}));
    assert.deepEqual(run.events, []);
});

test('noise around the threshold for 20 min gives at most one cause each', () => {
    for (const seed of [3, 11, 29]) {
        const run = ready(5), n = noise(seed), limit = thresholds(5);
        run.fly(20 * MIN, () => ({turbulencePct: limit.turbulencePct + 1 + n(5), bankDeg: limit.bankDeg + 1 + n(4), vsFpm: -limit.sinkFpm - 30 + n(200)}));
        for (const cause of ['turbulence', 'bank', 'sink']) assert.ok(run.causes().filter(c => c === cause).length <= 1, `${cause} ${seed}`);
        assert.ok(run.causes().includes('turbulence'));
    }
});

test('hysteresis: slightly under the threshold does not end an episode', () => {
    const run = ready(5), limit = thresholds(5);
    const loud = {turbulencePct: 80, bankDeg: 60, vsFpm: -2500};
    run.fly(30 * SEC, loud);
    assert.deepEqual(run.causes().sort(), ['bank', 'sink', 'turbulence']);
    run.fly(10 * MIN, {turbulencePct: limit.turbulencePct * 0.9, bankDeg: limit.bankDeg * 0.9, vsFpm: -limit.sinkFpm * 0.8});
    for (const cause of ['turbulence', 'bank', 'sink']) assert.equal(run.part.active(cause), true, cause);
    assert.deepEqual(run.fly(MIN, loud), []);
});

test('dropouts during real turbulence reset neither evidence nor episode', () => {
    const run = ready(5);
    const bumpy = age => ({turbulencePct: age % (5 * SEC) === 2 * SEC ? 5 : 90});
    assert.deepEqual(run.fly(30 * SEC, bumpy), ['turbulence']);
    assert.deepEqual(run.fly(10 * MIN, bumpy), []);
    assert.equal(run.part.active('turbulence'), true);
});

test('after long enough calm the next episode is reported again', () => {
    for (const [cause, input] of Object.entries(EXTREME)) {
        const quiet = cause === 'bank' || cause === 'sink' ? MIN : 3 * MIN;
        const run = ready(10);
        assert.deepEqual(run.fly(MIN, input), [cause], cause);
        run.fly(quiet - 20 * SEC);
        assert.equal(run.part.active(cause), true, cause);
        assert.deepEqual(run.fly(MIN, input), [], cause);
        run.fly(quiet + 90 * SEC);
        assert.equal(run.part.active(cause), false, cause);
        assert.deepEqual(run.fly(MIN, input), [cause], cause);
    }
    // Am Boden zählt die Zeit als ruhig.
    const run = ready(5);
    run.fly(MIN, {turbulencePct: 90});
    run.fly(4 * MIN, {...GROUND, turbulencePct: 90, gsKts: 10});
    assert.equal(run.part.active('turbulence'), false);
    assert.deepEqual(run.causes(), ['turbulence']);
});

test('missing values never trigger and only freeze their own cause', () => {
    for (const hole of [null, undefined, NaN]) {
        const run = ready(10);
        run.fly(20 * MIN, {bankDeg: hole, vsFpm: hole, turbulencePct: hole, inCloud: hole, visKm: hole, gsKts: hole, aglFt: hole});
        run.fly(MIN, {...GROUND, gsKts: hole});
        assert.deepEqual(run.events, [], String(hole));
    }
    const run = ready(5);
    run.fly(6 * SEC, {turbulencePct: 90});
    run.fly(MIN, {turbulencePct: null});
    assert.deepEqual(run.fly(5 * SEC, {turbulencePct: 90}), ['turbulence']);
});

test('pause, slew and data gap with extreme values: nothing at once, an active episode stays quiet', () => {
    const wild = {turbulencePct: 100, bankDeg: 80, vsFpm: -5000, visKm: 0.2};
    const breaks = [run => run.fly(2 * MIN, {...wild, simPaused: true}), run => run.fly(2 * MIN, {...wild, slewActive: true}),
        run => { run.state.t += 10 * MIN; }];
    for (const interrupt of breaks) {
        const fresh = ready(10);
        interrupt(fresh);
        assert.deepEqual(fresh.causes(), []);
        assert.deepEqual(fresh.fly(20 * SEC, wild), [], 'grace');
        assert.deepEqual(fresh.fly(20 * SEC, wild).sort(), ['bank', 'sink', 'turbulence']);
        interrupt(fresh);
        assert.deepEqual(fresh.fly(2 * MIN, wild), [], 'still the same episode');
    }
    // Eine Pause sammelt auch keine Ruhe.
    const run = ready(5);
    run.fly(MIN, {turbulencePct: 90});
    run.fly(10 * MIN, {simPaused: true});
    assert.equal(run.part.active('turbulence'), true);
});

test('cloud: a ragged edge gives at most one cause, starting inside gives none', () => {
    for (const level of [2, 5, 10]) {
        const run = ready(level);
        run.fly(20 * MIN, age => ({inCloud: age % (5 * SEC) < 2500}));
        assert.ok(run.causes().length <= 1, `level ${level}`);
    }
    const inside = rig(10);
    inside.fly(10 * MIN, {inCloud: true});
    assert.deepEqual(inside.events, []);
    assert.equal(inside.part.active('cloud'), true);
    for (const restart of [run => run.part.reset(), run => run.fly(MIN, {...GROUND, inCloud: true}), run => run.fly(5 * SEC, {simPaused: true})]) {
        const run = ready(10);
        restart(run);
        run.fly(2 * MIN, {inCloud: true});
        assert.deepEqual(run.events, []);
    }
});

test('visibility: only a real drop against the sight before', () => {
    const settled = () => { const run = rig(5); run.fly(5 * MIN); return run; };
    const wavy = rig(5);
    wavy.fly(60 * MIN, age => ({visKm: 19 + 11 * Math.sin(age / (7 * MIN) * 2 * Math.PI)}));
    assert.deepEqual(wavy.events, []);
    const drop = settled();
    drop.fly(2 * MIN, age => ({visKm: Math.max(2, 30 - age / (2 * SEC))}));
    drop.fly(30 * MIN, {visKm: 2});
    assert.deepEqual(drop.causes(), ['visibility']);
    assert.equal(drop.part.active('visibility'), true, 'bad for good: the episode stays');
    // Wieder klar, dann erneuter Einbruch.
    drop.fly(10 * MIN);
    assert.equal(drop.part.active('visibility'), false);
    drop.fly(MIN, {visKm: 2});
    assert.deepEqual(drop.causes(), ['visibility', 'visibility']);
    for (const seed of [5, 17]) {
        const edge = settled(), n = noise(seed);
        edge.fly(20 * MIN, () => ({visKm: 5 + n(1.5)}));
        assert.ok(edge.events.length <= 1, String(seed));
    }
    // Neuer Start, Versetzen oder Lücke: die Sicht von vorher ist kein Bezug.
    for (const interrupt of [run => run.fly(MIN, {...GROUND, visKm: 2}), run => run.fly(SEC, {slewActive: true}), run => { run.state.t += MIN; }]) {
        const run = settled();
        interrupt(run);
        run.fly(10 * MIN, {visKm: 2});
        assert.deepEqual(run.events, []);
    }
    const cloudy = settled();
    cloudy.fly(20 * SEC, {inCloud: true, visKm: 0.3});
    cloudy.fly(2 * MIN);
    assert.deepEqual(cloudy.events, []);
    const hazy = rig(10);
    hazy.fly(30 * MIN, {visKm: 3});
    assert.deepEqual(hazy.events, []);
});

test('setLevel: 0 clears, another value keeps the running state', () => {
    const run = ready(5);
    run.fly(MIN, {turbulencePct: 90});
    run.part.setLevel(8);
    assert.equal(run.part.active('turbulence'), true);
    assert.deepEqual(run.fly(MIN, {turbulencePct: 90}), []);
    run.part.setLevel(0);
    assert.equal(run.part.active('turbulence'), false);
    run.part.setLevel(5);
    run.fly(MIN, {turbulencePct: 90});
    run.part.reset();
    assert.equal(run.part.active('turbulence'), false);
    assert.deepEqual(run.fly(MIN, {turbulencePct: 90}), ['turbulence'], 'reset keeps the level');
});
