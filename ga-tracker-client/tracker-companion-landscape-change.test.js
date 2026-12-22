'use strict';
// Landschaftswechsel und Landesgrenze: Schwellen, Zeiten, Unterbrechungen, Kreuzungen.
const test = require('node:test');
const assert = require('node:assert/strict');
const {createLandscapeChange, limits} = require('./tracker-companion-landscape-change');

const SEC = 1000, MIN = 60 * SEC;
const LAT = 48, LON = 9, M = 111320;
const ll = (east, north = 0) => ({lat: LAT + north / M, lon: LON + east / (M * Math.cos(LAT * Math.PI / 180))});
const CALM = {onGround: false, simPaused: false, slewActive: false, altFt: 4000, aglFt: 2500};

const area = (shares = {}, borders = []) => ({shares: {wood: 0, open: 0, rock: 0, city: 0, water: 0, ...shares}, borders});
const WOOD = area({wood: 0.8}), CITY = area({city: 0.7}), OPEN = area({open: 0.8});
// Grenze quer zur Flugrichtung, Süd→Nord gezeichnet: links liegt Westen.
const meridian = (x, left = 'CHE', right = 'DEU') => ({left, right, parts: [[ll(x, -3000), ll(x, 3000)]]});
const reversed = line => ({left: line.right, right: line.left, parts: line.parts.map(part => [...part].reverse())});

// Ein Takt je Sekunde, Flug nach Osten; east/north in Metern ab Start.
function rig() {
    const part = createLandscapeChange();
    const state = {t: 1e9, east: 0, north: 0, calls: [], rows: [], last: null, input: CALM};
    // data: Umgebung oder Funktion (ms im Abschnitt, Ort) → Umgebung; over analog für die Eingabe.
    function fly(ms, data, {speed = 50, over = {}, take = false} = {}) {
        const seen = [];
        for (let age = 0; age < ms; age += SEC) {
            state.t += SEC;
            const more = typeof over === 'function' ? over(age) : over;
            if (more.simPaused !== true) state.east += speed;
            state.input = Object.freeze({...CALM, ...ll(state.east, state.north), ...more});
            part.update(state.input, state.t, () => {
                state.calls.push({t: state.t, east: state.east});
                return typeof data === 'function' ? data(age, state) : data;
            });
            const row = part.pending(state.input, state.t);
            if (row && row !== state.last) { seen.push(row); state.rows.push(row); state.last = row; }
            if (row && take) part.take(row);
        }
        return seen.map(row => row.text);
    }
    return {part, state, fly, pending: () => part.pending(state.input, state.t),
        holds: row => part.holds(row, state.input, state.t)};
}

const TO_CITY = 'unter uns ist jetzt eine Stadt, davor war lange wenig Bebauung';
const TO_WOOD = 'unter uns ist jetzt ein großes Waldgebiet, davor war lange viel weniger Wald';
const WOOD_END = 'das große Waldgebiet liegt jetzt hinter uns';
const TO_WATER = 'unter uns ist jetzt viel Wasser, davor war lange fast nur Land';
const TO_MOUNTAIN = 'unter uns ist jetzt Gebirge, davor war es lange flacher';
const BORDER = 'wir haben die Landesgrenze überflogen';
const INTO_DE = `${BORDER}, jetzt sind wir in Deutschland`;
const MOSAIC = age => area([{open: 0.6, wood: 0.2}, {wood: 0.5, open: 0.3}, {city: 0.3, open: 0.4}][Math.floor(age / (90 * SEC)) % 3]);

test('a city after open country is reported about a minute into it, with its name', () => {
    const run = rig(), asked = [];
    assert.deepEqual(run.fly(8 * MIN, OPEN), []);
    const from = run.state.t;
    assert.deepEqual(run.fly(3 * MIN, {...CITY, nameFor: kind => { asked.push(kind); return 'Teststadt'; }}), [TO_CITY]);
    const [row] = run.state.rows;
    assert.deepEqual([row.what, row.name], ['landscape', 'Teststadt']);
    assert.ok(row.at - from <= 1.5 * MIN, String(row.at - from));
    assert.deepEqual(asked, ['city'], 'the name is looked up once');
    assert.ok(Object.isFrozen(limits));
});

test('water, large forest and the end of it; fields alone are never worth a word', () => {
    const run = rig();
    run.fly(8 * MIN, OPEN);
    assert.deepEqual(run.fly(3 * MIN, area({water: 0.6})), [TO_WATER]);
    assert.equal('name' in run.state.rows[0], false);
    const wood = rig();
    wood.fly(8 * MIN, OPEN);
    assert.deepEqual(wood.fly(22 * MIN, WOOD), [TO_WOOD]);
    assert.deepEqual(wood.fly(20 * MIN, OPEN), [WOOD_END]);
    const narrow = rig();
    narrow.fly(8 * MIN, OPEN);
    assert.deepEqual([...narrow.fly(9 * MIN, WOOD), ...narrow.fly(9 * MIN, OPEN)], [TO_WOOD], 'in and out again: one word is enough');
});

test('straight from the forest into a city: only the city; a city right after the forest ended replaces that', () => {
    const run = rig();
    run.fly(12 * MIN, WOOD);
    assert.deepEqual(run.fly(15 * MIN, CITY), [TO_CITY]);
    const late = rig();
    late.fly(12 * MIN, WOOD);
    assert.deepEqual(late.fly(2 * MIN, OPEN), [WOOD_END]);
    assert.deepEqual(late.fly(3 * MIN, CITY), [TO_CITY]);
});

test('the usual patchwork of fields, woods and villages stays quiet', () => {
    assert.deepEqual(rig().fly(60 * MIN, MOSAIC), []);
    for (const [low, high] of [[0.44, 0.61], [0.50, 0.58]]) {
        let n = 0;
        const flap = () => { const wood = n++ % 2 ? low : high; return area({wood, open: 1 - wood}); };
        assert.deepEqual(rig().fly(30 * MIN, flap), [], `${low} ${high}`);
    }
    const slow = rig();
    assert.deepEqual(slow.fly(40 * MIN, age => area({city: 0.6 * age / (40 * MIN)})), [], 'a slow transition is no contrast');
});

test('too little flown before, or only a glimpse of the city: nothing', () => {
    const early = rig();
    early.fly(2 * MIN, OPEN);
    assert.deepEqual(early.fly(10 * MIN, CITY), []);
    const glimpse = rig();
    glimpse.fly(8 * MIN, OPEN);
    glimpse.fly(20 * SEC, area({city: 0.6}));
    assert.deepEqual(glimpse.fly(10 * MIN, OPEN), []);
});

test('the same kind rests: 20 min, 45 min once spoken without a name; a named city never twice', () => {
    const visits = (run, name, take) => {
        const found = [];
        for (const next of name) {
            found.push(...run.fly(12 * MIN, OPEN, {take}));
            found.push(...run.fly(3 * MIN, {...CITY, nameFor: () => next}, {take}));
        }
        return found.length;
    };
    assert.equal(visits(rig(), ['', ''], false), 1, '15 min apart');
    assert.equal(visits(rig(), ['', '', ''], false), 2, '30 min apart, never spoken');
    assert.equal(visits(rig(), ['', '', ''], true), 1, '30 min apart, spoken');
    assert.equal(visits(rig(), ['A', '', 'B'], true), 2, 'another name after 30 min');
    const same = rig();
    assert.equal(visits(same, ['A', '', 'A', '', 'A'], true), 1);
    same.part.reset();
    assert.equal(visits(same, ['A'], true), 1, 'a new flight starts fresh');
});

test('take removes the row but it still holds; a ground tick ends it', () => {
    const run = rig();
    run.fly(8 * MIN, OPEN);
    run.fly(2 * MIN, CITY);
    const row = run.pending();
    run.part.take(row);
    assert.equal(run.pending(), null);
    assert.equal(run.holds(row), true);
    run.fly(SEC, CITY, {over: {onGround: true}});
    assert.equal(run.holds(row), false);
});

test('a row expires after five minutes and dies when its landscape is gone', () => {
    const old = rig();
    old.fly(8 * MIN, OPEN);
    old.fly(2 * MIN, CITY);
    const row = old.pending();
    old.fly(3 * MIN, CITY);
    assert.equal(old.pending(), row);
    old.fly(2 * MIN, CITY);
    assert.equal(old.pending(), null);
    assert.equal(old.holds(row), false);
    const gone = rig();
    gone.fly(8 * MIN, OPEN);
    gone.fly(2 * MIN, CITY);
    const stale = gone.pending();
    assert.ok(stale);
    gone.fly(MIN, OPEN);
    assert.equal(gone.pending(), null);
    assert.equal(gone.holds(stale), false);
});

test('missing tiles: a short hole keeps the state, a long one drops it', () => {
    for (const [hole, expected] of [[1.5, [TO_CITY]], [3, []]]) {
        const run = rig();
        run.fly(8 * MIN, OPEN);
        run.fly(hole * MIN, null);
        assert.deepEqual(run.fly(4 * MIN, CITY), expected, `${hole} min`);
    }
    const open = rig();
    open.fly(8 * MIN, OPEN);
    open.fly(2 * MIN, CITY);
    open.fly(3 * MIN, null);
    assert.equal(open.pending(), null);
});

test('gap, slew, jump, ground and clock going backwards forget the landscape', () => {
    const breaks = {
        gap: run => { run.state.t += 2 * MIN; },
        slew: run => run.fly(SEC, OPEN, {over: {slewActive: true}}),
        ground: run => run.fly(SEC, OPEN, {over: {onGround: null}}),
        jump: run => { run.state.east += 6000; },
        backwards: run => { run.state.t -= MIN; }
    };
    for (const [name, broken] of Object.entries(breaks)) {
        const run = rig();
        run.fly(8 * MIN, OPEN);
        broken(run);
        assert.deepEqual(run.fly(8 * MIN, CITY), [], name);
    }
});

test('ten minutes of pause count nowhere', () => {
    const paused = {over: {simPaused: true}};
    const open = rig();
    open.fly(4 * MIN, OPEN);
    const calls = open.state.calls.length;
    open.fly(10 * MIN, OPEN, paused);
    assert.equal(open.state.calls.length, calls);
    open.fly(4 * MIN, OPEN);
    assert.deepEqual(open.fly(3 * MIN, CITY), [TO_CITY]);
    const row = open.pending();
    // Während der Pause darf auch gar kein Takt kommen.
    open.fly(SEC, CITY, paused);
    open.state.t += 10 * MIN;
    open.fly(SEC, CITY);
    assert.equal(open.pending(), row);
    const short = rig();
    short.fly(MIN, OPEN);
    short.fly(10 * MIN, OPEN, paused);
    short.fly(MIN, OPEN);
    assert.deepEqual(short.fly(4 * MIN, CITY), []);
});

test('mountain from rock or from relief; a missing height is not zero', () => {
    const rock = rig();
    rock.fly(8 * MIN, OPEN);
    assert.deepEqual(rock.fly(3 * MIN, area({open: 0.7, rock: 0.25})), [TO_MOUNTAIN]);
    const hills = rig();
    hills.fly(8 * MIN, OPEN);
    // Gelände wechselt zwischen 1500 ft und 4000 ft: 762 m Relief.
    const rough = age => ({altFt: 8000, aglFt: Math.floor(age / (30 * SEC)) % 2 ? 4000 : 6500});
    assert.deepEqual(hills.fly(3 * MIN, OPEN, {over: rough}), [TO_MOUNTAIN]);
    for (const missing of [null, undefined, NaN]) for (const key of ['altFt', 'aglFt']) {
        const run = rig();
        run.fly(8 * MIN, OPEN);
        const holes = age => (Math.floor(age / (30 * SEC)) % 2 ? {[key]: missing} : {});
        assert.deepEqual(run.fly(5 * MIN, OPEN, {over: holes}), [], `${key} ${missing}`);
    }
});

test('border with country, without a code only the border, both drawing directions', () => {
    for (const line of [meridian(5000), reversed(meridian(5000))]) {
        const run = rig();
        assert.deepEqual(run.fly(3 * MIN, area({}, [line])), [INTO_DE]);
        assert.equal(run.state.rows[0].what, 'border');
    }
    for (const right of ['', 'IMN']) {
        const run = rig();
        assert.deepEqual(run.fly(3 * MIN, area({}, [meridian(5000, 'CHE', right)])), [BORDER]);
    }
});

test('flying along a border 300 m away gives nothing', () => {
    const line = {left: 'DEU', right: 'CHE', parts: [[ll(-1000, 300), ll(20000, 300)]]};
    assert.deepEqual(rig().fly(5 * MIN, area({}, [line])), []);
});

test('zigzag with ten crossings: nothing more after take', () => {
    const points = Array.from({length: 11}, (_, i) => ll(3000 + i * 600, i % 2 ? 500 : -500));
    const run = rig();
    const data = area({}, [{left: 'DEU', right: 'CHE', parts: [points]}]);
    assert.equal(run.fly(5 * MIN, data, {take: true}).length, 1);
});

test('there and back within one evaluation is nothing; a later crossing back voids the open row', () => {
    assert.deepEqual(rig().fly(3 * MIN, area({}, [meridian(4800), meridian(5200, 'DEU', 'CHE')])), []);
    const run = rig();
    const data = area({}, [meridian(2000)]);
    run.fly(1.5 * MIN, data, {take: true});
    const [row] = run.state.rows;
    assert.equal(run.holds(row), true);
    // Zurück nach Westen über dieselbe Grenze.
    assert.deepEqual(run.fly(1.5 * MIN, data, {speed: -50}), []);
    assert.equal(run.holds(row), false);
    assert.equal(run.pending(), null);
});

test('the same line from two tiles counts once, also drawn the other way or without codes', () => {
    const line = meridian(5000);
    const shifted = meridian(5030, '', '');
    for (const lines of [[line, line], [line, reversed(line)], [shifted, line], [reversed(meridian(5000, '', 'DEU')), meridian(5020, 'CHE', '')]]) {
        assert.deepEqual(rig().fly(3 * MIN, area({}, lines)), [INTO_DE]);
    }
});

test('a vertex exactly on the flight path counts once, a mere touch never', () => {
    const through = {left: 'CHE', right: 'DEU', parts: [[ll(5000, -1000), ll(5000, 0), ll(5000, 1000)]]};
    assert.deepEqual(rig().fly(3 * MIN, area({}, [through])), [INTO_DE]);
    for (const side of [-500, 500]) {
        const touch = {left: 'CHE', right: 'DEU', parts: [[ll(4500, side), ll(5000, 0), ll(5500, side)]]};
        assert.deepEqual(rig().fly(3 * MIN, area({}, [touch])), [], String(side));
    }
});

test('three country corner: the last border on the leg wins', () => {
    for (const second of [5600, 5010]) {
        const run = rig();
        const lines = [meridian(5000, 'DEU', 'CHE'), meridian(second, 'CHE', 'AUT')];
        assert.deepEqual(run.fly(3 * MIN, area({}, lines)), [`${BORDER}, jetzt sind wir in Österreich`]);
    }
});

test('the border goes before the landscape', () => {
    const run = rig();
    run.fly(6 * MIN, WOOD);
    run.fly(2.5 * MIN, CITY);
    const change = run.pending();
    const line = meridian(run.state.east + 1000);
    run.fly(MIN, area({city: 0.7}, [line]));
    const row = run.pending();
    assert.equal(row.what, 'border');
    run.part.take(row);
    assert.equal(run.pending(), change);
});

test('around is called only every 30 s or 2 km', () => {
    for (const [speed, count] of [[50, 20], [150, 43]]) {
        const run = rig();
        run.fly(10 * MIN, WOOD, {speed});
        const {calls} = run.state;
        assert.equal(calls.length, count, `${speed} m/s`);
        for (let i = 1; i < calls.length; i++) {
            const ms = calls[i].t - calls[i - 1].t, m = calls[i].east - calls[i - 1].east;
            assert.ok(ms >= limits.evalMs || m >= limits.evalM - 10, `${ms} ${m}`);
        }
    }
});

test('invalid positions are skipped and inputs stay untouched', () => {
    const run = rig();
    run.fly(MIN, WOOD, {over: {lat: NaN}});
    assert.equal(run.state.calls.length, 0);
    const data = area({wood: 0.8}, [meridian(5000)]);
    const copy = structuredClone(data);
    run.fly(3 * MIN, data);
    assert.deepEqual(data, copy);
});
