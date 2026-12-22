'use strict';
// Flugangst (Umbauplan §23.13, I3): Meldung, Budget, Vorrang, Gefühl auf Nachfrage; dazu Wetterwechsel als Bemerkung.
// Die Erkennung selbst prüft tracker-companion-fear-triggers.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const {createFear} = require('./tracker-companion-fear');
const {createReactions} = require('./tracker-companion-reactions');
const {createWeatherChange} = require('./tracker-companion-weather-change');
const {createCompanionToolbox} = require('./tracker-companion-toolbox');

const MIN = 60 * 1000, SEC = 1000;
const profile = (anxiety, initiative = 5, more = {}) => ({id: 'p', traits: {anxiety, initiative, curiosity: 5, adventure: 0, humor: 5, ...more}, interests: []});
const cruise = {onGround: false, aglFt: 3000, gsKts: 95, simPaused: false, slewActive: false, bankDeg: 2, vsFpm: 0, gForce: 1,
    windKts: 5, windGustKts: 5, turbulencePct: 5, touchdownFpm: -900, inCloud: false, visKm: 30, precipActive: false, precipLabel: 'kein Niederschlag'};
const ground = {onGround: true, aglFt: null, gsKts: 0};
const rough = {turbulencePct: 85};

function rig({anxiety = 5, initiative = 5, silence = () => '', sick = () => false, ...more} = {}) {
    const state = {t: 1e9, silence, input: null}, lines = [], reactions = createReactions({now: () => state.t});
    reactions.setProfile(profile(anxiety, initiative, more));
    const part = createFear({sample: {get: () => state.input}, reactions, sick, now: () => state.t, log: l => lines.push(l)});
    part.setProfile(profile(anxiety, initiative, more));
    function fly(ms, over = {}) {
        const seen = [];
        for (const end = state.t + ms; state.t < end;) {
            state.t += 500;
            state.input = {...cruise, observedAt: state.t, ...over};
            part.update(state.input, state.t);
            const event = part.event(state.input, state.t, state.silence);
            if (event) seen.push(event);
        }
        return seen;
    }
    fly(3 * MIN);
    return {state, lines, reactions, part, fly};
}

test('one reaction per episode, only the cause as fact, statement and question take turns', () => {
    const {fly, lines} = rig();
    const first = fly(40 * MIN, rough);
    assert.equal(first.length, 1, 'lasting turbulence is said once');
    assert.deepEqual([first[0].kind, first[0].cause, first[0].question, first[0].facts],
        ['fear', 'turbulence', false, {anlass: 'die Turbulenz in den letzten Minuten'}]);
    fly(5 * MIN);
    const second = fly(MIN, rough);
    assert.deepEqual(second.map(e => e.question), [true]);
    assert.ok(lines.includes('COMPANION_REACTION kind=fear change=turbulence reason=spoken level=5'));
    assert.doesNotMatch(lines.join('\n'), /mulmig|Turbulenz/);
});

test('neither anxious nor adventurous: never reacts and feels nothing; switching to that ends it at once', () => {
    const calm = rig({anxiety: 0});
    assert.deepEqual(calm.fly(10 * MIN, {...rough, inCloud: true, bankDeg: 70, vsFpm: -3000}), []);
    assert.equal(calm.part.feeling(), '');
    assert.deepEqual(calm.lines, []);
    const run = rig();
    run.fly(MIN, rough);
    assert.match(run.part.feeling(), /mulmig/);
    run.part.setProfile(profile(0));
    assert.equal(run.part.feeling(), '');
});

test('same cause again within 15 minutes stays unsaid, a new episode later is said', () => {
    const {fly, lines} = rig();
    assert.equal(fly(MIN, rough).length, 1);
    fly(4 * MIN);
    assert.deepEqual(fly(MIN, rough), []);
    assert.ok(lines.some(l => /change=turbulence reason=cooldown/.test(l)));
    assert.deepEqual(fly(20 * MIN), [], 'not said after the fact');
    assert.equal(fly(MIN, rough).length, 1);
});

test('initiative 0, low height, unknown height and every reason to stay quiet block it, but she still feels it', () => {
    for (const [options, over] of [[{initiative: 0}, {}], [{}, {aglFt: 999}], [{}, {aglFt: null}], [{silence: () => 'radio'}, {}], [{silence: null}, {}]]) {
        const {fly, part} = rig(options);
        assert.deepEqual(fly(2 * MIN, {...rough, ...over}), []);
        assert.match(part.feeling(), /^dir ist mulmig, Grund: die Turbulenz/);
    }
});

test('held back while something disturbs: said once it is quiet if the cause still holds, otherwise dropped', () => {
    const run = rig({silence: () => 'recent_talk'});
    run.fly(2 * MIN, rough);
    run.state.silence = () => '';
    assert.equal(run.fly(1 * SEC, rough).length, 1);
    const turn = rig({silence: () => 'radio'});
    turn.fly(10 * SEC, {bankDeg: 65});
    turn.fly(3 * MIN);
    turn.state.silence = () => '';
    assert.deepEqual(turn.fly(MIN), [], 'a steep turn three minutes ago is no news');
});

test('cloud is only said inside the cloud', () => {
    const run = rig({anxiety: 10, silence: () => 'radio'});
    run.fly(30 * SEC, {inCloud: true});
    run.state.silence = () => '';
    assert.deepEqual(run.fly(20 * SEC), []);
    assert.deepEqual(run.fly(SEC, {inCloud: true}).map(e => e.cause), ['cloud']);
});

test('hard landing: only after the rollout, once, never from the old value at the start', () => {
    const run = rig();
    assert.deepEqual(run.fly(2 * MIN), []);
    assert.deepEqual(run.fly(20 * SEC, {...ground, gsKts: 50, touchdownFpm: -700}), []);
    const said = run.fly(MIN, {...ground, touchdownFpm: -700});
    assert.deepEqual(said.map(e => e.cause), ['landing']);
    assert.equal(run.part.fits(said[0]), true);
    assert.deepEqual(run.fly(20 * MIN, {...ground, touchdownFpm: -700}), []);
    assert.deepEqual(run.fly(20 * MIN, {touchdownFpm: -700}), [], 'next flight carries the old value');
});

test('fits(): the cause must still hold and she must be high enough', () => {
    const run = rig();
    const [event] = run.fly(MIN, rough);
    assert.equal(run.part.fits(event), true);
    run.state.input = {...run.state.input, aglFt: 500};
    assert.equal(run.part.fits(event), false);
    run.fly(4 * MIN);
    assert.equal(run.part.fits(event), false);
});

test('the feeling fades: uneasy, then over, then forgotten; she gets used to a lasting cause', () => {
    const run = rig();
    run.fly(MIN, rough);
    run.fly(9 * MIN);
    assert.match(run.part.feeling(), /^dir war vorhin mulmig, jetzt geht es wieder/);
    run.fly(20 * MIN);
    assert.equal(run.part.feeling(), '');
    run.fly(25 * MIN, rough);
    assert.match(run.part.feeling(), /jetzt geht es wieder/);
});

test('nausea goes first; both share three reactions per hour', () => {
    const {reactions, fly, lines} = rig();
    const input = {...cruise};
    reactions.blocked('nausea', input);
    assert.deepEqual(fly(MIN, rough), []);
    assert.ok(lines.some(l => /reason=outranked/.test(l)));
    const full = rig();
    for (let i = 0; i < 3; i++) full.reactions.take('nausea');
    assert.deepEqual(full.fly(MIN, rough), []);
    assert.ok(full.lines.some(l => /reason=hour_limit/.test(l)));
});

// ---- Stimmungen: sportlich bis ängstlich ----
const dive = {vsFpm: -2700}, steep = {bankDeg: 65};
const hard = run => { run.fly(2 * MIN); run.fly(20 * SEC, {...ground, gsKts: 50, touchdownFpm: -700}); return run.fly(MIN, {...ground, touchdownFpm: -700}); };

test('mood follows anxiety and, without fear, adventure; the limits are exact', () => {
    for (const [anxiety, adventure, mood] of [[0, 3, ''], [0, 4, 'amused'], [2, 6, 'amused'], [2, 7, 'thrilled'], [0, 10, 'thrilled'],
        [3, 10, 'mixed'], [4, 0, 'mixed'], [5, 10, 'uneasy'], [7, 0, 'uneasy'], [8, 0, 'scared'], [10, 10, 'scared']]) {
        for (const wild of [rough, dive, steep]) {
            const run = rig({anxiety, adventure});
            assert.deepEqual(run.fly(20 * SEC, wild).map(e => e.mood), mood ? [mood] : [], `${anxiety}/${adventure}`);
            assert.equal(run.part.feeling() !== '', mood !== '');
        }
    }
});

test('no fun in clouds, poor visibility or a hard landing; dry comment on the landing only with humour', () => {
    for (const [anxiety, humor, landing, cloud] of [[0, 6, [], []], [2, 7, ['dry'], []], [3, 10, ['uneasy'], ['uneasy']], [8, 5, ['scared'], ['scared']]]) {
        const options = {anxiety, humor, adventure: 10};
        assert.deepEqual(hard(rig(options)).map(e => e.mood), landing, 'landing ' + anxiety);
        assert.deepEqual(rig(options).fly(2 * MIN, {inCloud: true}).map(e => e.mood), cloud, 'cloud ' + anxiety);
        const sight = rig(options);
        assert.deepEqual(sight.fly(2 * MIN, {visKm: 1}).map(e => e.mood), cloud, 'visibility ' + anxiety);
        assert.equal(sight.part.active('visibility'), anxiety > 2);
    }
});

test('without fear the thresholds are those of level 5; noise, gaps and pause stay silent', () => {
    const options = {anxiety: 0, adventure: 10};
    assert.equal(rig(options).fly(MIN, {turbulencePct: 66}).length, 1);
    assert.equal(rig(options).fly(5 * MIN, {turbulencePct: 64}).length, 0);
    let i = 0;
    const run = rig(options);
    for (; i < 2400; i++) assert.deepEqual(run.fly(500, i % 8 === 0 ? {vsFpm: -6000, bankDeg: 85, turbulencePct: 100} : i % 8 < 3 ? {turbulencePct: null, vsFpm: null, bankDeg: null} : {}), []);
    assert.deepEqual(run.fly(2 * MIN, {...dive, simPaused: true}), []);
    assert.deepEqual(run.fly(2 * MIN, {...dive, slewActive: true}), []);
    assert.equal(run.part.feeling(), '');
    assert.equal(run.part.voiceMood(), '');
});

test('fun never becomes a question; the anxious alternate', () => {
    for (const [anxiety, questions] of [[0, [false, false]], [4, [false, false]], [9, [false, true]]]) {
        const run = rig({anxiety, adventure: 9});
        const seen = [...run.fly(MIN, rough)];
        run.fly(20 * MIN);
        seen.push(...run.fly(MIN, rough));
        assert.deepEqual(seen.map(e => e.question), questions, String(anxiety));
    }
});

test('sick: no fun and no laughing, the startled one is only uneasy, fear stays', () => {
    for (const [anxiety, moods, feeling] of [[0, [], /^$/], [4, ['uneasy'], /^dir ist mulmig/], [9, ['scared'], /^du hast richtig Angst/]]) {
        const run = rig({anxiety, adventure: 9, sick: () => true});
        assert.deepEqual(run.fly(20 * SEC, dive).map(e => e.mood), moods);
        assert.match(run.part.feeling(), feeling);
        assert.notEqual(run.part.voiceMood(), 'thrilled');
    }
    let ill = false;
    const run = rig({anxiety: 0, adventure: 9, sick: () => ill});
    const [event] = run.fly(20 * SEC, dive);
    assert.equal(run.part.fits(event), true);
    ill = true;
    assert.equal(run.part.fits(event), false, 'got sick before speaking');
    assert.equal(run.part.voiceMood(), '');
});

test('the voice carries the mood for one minute after the cause and after her own words, even if she says nothing', () => {
    for (const [anxiety, after] of [[1, 'thrilled'], [4, 'amused'], [6, 'uneasy'], [9, 'scared']]) {
        const run = rig({anxiety, adventure: 9, silence: () => 'radio'});
        run.fly(10 * SEC, dive);
        assert.equal(run.part.voiceMood(), after);
        run.fly(70 * SEC);
        assert.equal(run.part.voiceMood(), '');
    }
    const late = rig({anxiety: 9});
    const [event] = late.fly(10 * SEC, dive);
    late.fly(80 * SEC);
    late.part.heard(event);
    late.fly(50 * SEC);
    assert.equal(late.part.voiceMood(), 'scared');
    late.fly(20 * SEC);
    assert.equal(late.part.voiceMood(), '');
});

test('fun shares the budget of fear: 15 minutes, three per hour with nausea, height, initiative', () => {
    const fun = {anxiety: 0, adventure: 9};
    const run = rig(fun);
    assert.equal(run.fly(20 * SEC, dive).length, 1);
    run.fly(3 * MIN);
    assert.deepEqual(run.fly(20 * SEC, steep), [], 'another cause, same kind');
    const full = rig(fun);
    for (let i = 0; i < 3; i++) full.reactions.take('nausea');
    assert.deepEqual(full.fly(20 * SEC, dive), []);
    assert.deepEqual(rig({...fun, initiative: 0}).fly(20 * SEC, dive), []);
    assert.deepEqual(rig(fun).fly(20 * SEC, {...dive, aglFt: 900}), []);
});

test('profile change in flight: the old feeling is gone, the running cause is not told again, a new one fits the new mood', () => {
    const run = rig({anxiety: 9});
    run.fly(MIN, rough);
    assert.match(run.part.feeling(), /Angst/);
    run.part.setProfile(profile(9, 5, {curiosity: 8}));
    assert.match(run.part.feeling(), /Angst/, 'same mood keeps it');
    run.part.setProfile(profile(1, 5, {adventure: 9}));
    assert.equal(run.part.feeling(), '');
    assert.equal(run.part.voiceMood(), '');
    assert.deepEqual(run.fly(20 * MIN, rough), []);
    assert.deepEqual(run.fly(20 * SEC, steep).map(e => [e.cause, e.mood]), [['bank', 'thrilled']]);
});

// ---- im Werkzeugkasten ----
function boxRig({anxiety = 5, stomach = 0, initiative = 5, ...more} = {}) {
    let t = 1e9, s = 0;
    const box = createCompanionToolbox({now: () => t, log: () => {}, createSurroundings: () => ({update: async () => {}, readyElements: () => ({elements: [], partial: false})})});
    box.setProfile(profile(anxiety, initiative, more));
    box.setStomach(stomach);
    const fly = (ms, over = {}) => {
        const seen = [];
        for (const end = t + ms; t < end;) {
            t += 500; s++;
            const event = box.observe({...cruise, observedAt: t, lat: 48 + s * 0.0002, lon: 8, hdg: 0, altFt: 4000, ...over}, {available: true, quiet: false, open: false, silence: () => ''});
            if (event) { seen.push(event); box.heard(event); box.done(event); }
        }
        return seen;
    };
    return {box, fly, line: () => box.promptLines().filter(l => /Befinden/.test(l))};
}

test('toolbox: asked how she is, stomach and feeling come in one line and do not contradict each other', () => {
    const both = boxRig({stomach: 10, anxiety: 10});
    both.fly(3 * MIN);
    assert.deepEqual(both.line(), []);
    for (let i = 0; i < 3; i++) { both.fly(6 * SEC, {bankDeg: 50}); both.fly(14 * SEC); }
    assert.equal(both.line().length, 1);
    assert.match(both.line()[0], /Magen: dir ist (deutlich flau|richtig uebel).*Gefühl: du hast richtig Angst/);
    const onlyFear = boxRig();
    onlyFear.fly(3 * MIN);
    assert.deepEqual(onlyFear.fly(MIN, rough).map(e => e.kind), ['fear']);
    assert.match(onlyFear.line()[0], /Magen: dir ist nicht übel\. Gefühl: dir ist mulmig/);
    onlyFear.box.reset();
    assert.deepEqual(onlyFear.line(), []);
    const onlyStomach = boxRig({stomach: 10, anxiety: 0});
    onlyStomach.fly(3 * MIN);
    for (let i = 0; i < 3; i++) { onlyStomach.fly(6 * SEC, {bankDeg: 50}); onlyStomach.fly(14 * SEC); }
    assert.match(onlyStomach.line()[0], /^Dein Befinden, nur falls der Pilot danach fragt: dir ist/, 'unchanged without fear');
});

test('toolbox: fun shows when asked, but never beside an upset stomach', () => {
    const fun = boxRig({anxiety: 0, adventure: 9});
    fun.fly(3 * MIN);
    assert.deepEqual(fun.fly(20 * SEC, {vsFpm: -2700}).map(e => e.mood), ['thrilled']);
    assert.match(fun.line()[0], /Magen: dir ist nicht übel\. Gefühl: dir macht das gerade großen Spaß, Grund: das starke Sinken/);
    assert.equal(fun.box.voiceMood(), 'thrilled');
    const both = boxRig({anxiety: 0, adventure: 9, stomach: 10});
    both.fly(3 * MIN);
    const seen = [];
    for (let i = 0; i < 8; i++) { seen.push(...both.fly(6 * SEC, {bankDeg: 50})); if (both.box.voiceStage()) break; both.fly(14 * SEC); }
    assert.ok(both.box.voiceStage());
    assert.equal(both.box.voiceMood(), '');
    assert.doesNotMatch(both.line()[0], /Spaß/);
});

test('toolbox: a repositioned flight forgets what frightened her', () => {
    const {box, fly, line} = boxRig();
    fly(3 * MIN); fly(MIN, rough);
    assert.equal(line().length, 1);
    fly(500, {completedFlight: {endReason: 'reposition'}});
    assert.deepEqual(line(), []);
    assert.ok(box);
});

const rain = {precipActive: true, precipLabel: 'Regen'};
test('weather change without fear: starting rain is an ordinary remark, once, in its own rhythm', () => {
    const {box, fly} = boxRig({anxiety: 0});
    fly(5 * MIN);
    const seen = fly(10 * MIN, rain);
    assert.deepEqual(seen.map(e => [e.kind, e.question, e.facts]), [['remark', false, {wetter: 'es hat angefangen: Regen'}]]);
    assert.equal(box.fits(seen[0]), false, 'ten minutes later it is no news');
    assert.deepEqual(boxRig({anxiety: 0, initiative: 0}).fly(10 * MIN, rain), []);
    const wet = boxRig({anxiety: 0});
    assert.deepEqual(wet.fly(20 * MIN, rain), [], 'flight began in the rain');
    const maneuver = boxRig({anxiety: 0});
    maneuver.fly(5 * MIN);
    assert.deepEqual(maneuver.fly(4 * MIN, {...rain, vsFpm: 700}), [], 'steady flight only');
});

test('weather change: flickering rain counts once, missing data and pause never', () => {
    let t = 0, flip = 0;
    const count = (part, ms, over) => { let n = 0; for (const end = t + ms; t < end;) { t += 500; const input = {...cruise, ...(typeof over === 'function' ? over() : over)};
        part.update(input, t); if (part.pending(input, t)) { n++; part.take(); } } return n; };
    const part = createWeatherChange();
    assert.equal(count(part, 5 * MIN, {}), 0);
    assert.equal(count(part, 20 * MIN, () => (++flip % 4 ? rain : {})), 1);
    const gaps = createWeatherChange();
    count(gaps, 5 * MIN, {});
    assert.equal(count(gaps, 5 * MIN, {precipActive: null, precipLabel: null}), 0);
    assert.equal(count(gaps, 5 * MIN, {...rain, simPaused: true}), 0);
    assert.equal(count(gaps, 5 * MIN, () => (++flip % 20 ? {} : rain)), 0, 'single spikes');
});

test('poor visibility: the anxious passenger is uneasy about it, the calm one remarks on it, never both', () => {
    for (const [anxiety, kind] of [[5, 'fear'], [0, 'remark']]) {
        const {fly} = boxRig({anxiety});
        fly(6 * MIN);
        assert.deepEqual(fly(10 * MIN, {visKm: 2}).map(e => e.kind), [kind], String(anxiety));
    }
});
