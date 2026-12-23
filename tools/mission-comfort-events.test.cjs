'use strict';
// Paket M5: Pendelt ein Messwert um seine Grenze, zählt die Flugbewertung ein Ereignis, nicht viele.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');
const comfort = require('../mission-comfort-core.js');

const root = path.join(__dirname, '..');
const calm = {gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 5, windGustKts: null, turbulencePct: 0, precipState: 2};
const pax = {paxText: '1 PAX', cargoText: ''}, cargo = {paxText: '0 PAX', cargoText: 'Ersatzteile'};
const START = 1e12;

function flight(context = pax, state = null) {
  const run = {state, at: START, summary: null,
    fly(seconds, make) {
      for (let i = 0; i < seconds * 2; i++) {
        const result = comfort.evaluate(run.state, {...calm, ...(typeof make === 'function' ? make(i) : make)}, context, run.at += 500);
        // Wie nach einem Speichern und Laden.
        run.state = JSON.parse(JSON.stringify(result.state)); run.summary = result.summary;
      }
      return run;
    }};
  return run;
}
const events = run => run.state.pilotEvents + run.state.weatherEvents;
const swing = (low, high) => i => (i % 2 ? low : high);

// [Größe, über der Grenze, knapp darunter (gleicher Vorgang), deutlich darunter]
const LIMITS = {
  g: [{gForce: 1.62}, {gForce: 1.35}, {gForce: 1.2}],
  bank: [{bankDeg: 35}, {bankDeg: -27}, {bankDeg: 20}],
  descent: [{vsFpm: -1650}, {vsFpm: -1100}, {vsFpm: -800}],
  wind: [{windKts: 25}, {windKts: 20}, {windKts: 15}],
  gust: [{windKts: 5, windGustKts: 22}, {windKts: 5, windGustKts: 16}, {windKts: 5, windGustKts: null}],
  turb: [{turbulencePct: 57}, {turbulencePct: 45}, {turbulencePct: 20}]
};

test('swinging around a limit is one event for every measured value', () => {
  for (const [key, [over, near]] of Object.entries(LIMITS)) {
    const run = flight().fly(10).fly(300, i => (i % 2 ? near : over));
    assert.equal(events(run), 1, key);
  }
});

test('a clearly separated second time counts again', () => {
  for (const [key, [over, , clear]] of Object.entries(LIMITS)) {
    const pause = ['wind', 'gust', 'turb'].includes(key) ? 90 : 5;
    const run = flight().fly(10).fly(20, over).fly(pause, clear).fly(20, over);
    assert.equal(events(run), 2, key);
  }
});

test('staying above the limit counts once, however long', () => {
  for (const [key, [over]] of Object.entries(LIMITS)) assert.equal(events(flight().fly(1200, over)), 1, key);
});

test('gusts, turbulence and showers dropping to zero in between are one event until a calm minute has passed', () => {
  for (const [on, off] of [[{windKts: 30}, {windKts: 14}], [LIMITS.gust[0], LIMITS.gust[2]], [LIMITS.turb[0], {turbulencePct: 0}], [{precipState: 4}, {precipState: 2}]]) {
    const run = flight().fly(300, i => (i % 40 < 10 ? on : off));
    assert.equal(events(run), 1, JSON.stringify(on));
    run.fly(40, off).fly(5, on);
    assert.equal(events(run), 1, JSON.stringify(on));
    run.fly(65, off).fly(5, on);
    assert.equal(events(run), 2, JSON.stringify(on));
  }
});

test('missing values neither start nor end an event', () => {
  const none = {gForce: null, bankDeg: undefined, vsFpm: NaN, windKts: null, windGustKts: null, turbulencePct: null, precipState: null};
  assert.equal(events(flight().fly(120, none)), 0);
  const all = {gForce: 1.7, bankDeg: 36, vsFpm: -1700, windKts: 25, windGustKts: 42, turbulencePct: 60, precipState: 4};
  const run = flight().fly(5, all).fly(120, none).fly(5, all);
  assert.deepEqual([run.state.pilotEvents, run.state.weatherEvents], [3, 4]);
});

test('limits, severity and penalties stay as they were', () => {
  const jump = (over, context) => flight(context).fly(5).fly(1, over).summary;
  for (const [over, score] of [[{bankDeg: 34}, 91], [{bankDeg: 45}, 81], [{gForce: 1.6}, 91], [{gForce: 1.85}, 81], [{vsFpm: -1600}, 91], [{vsFpm: -2400}, 81],
    [{windKts: 24}, 97], [{windKts: 34}, 92], [{windGustKts: 21}, 97], [{windGustKts: 29}, 92], [{turbulencePct: 55}, 97], [{turbulencePct: 75}, 92], [{precipState: 4}, 97],
    [{bankDeg: 33.9}, 100], [{windKts: 23.9}, 100]]) assert.equal(jump(over, pax).comfortScore, score, JSON.stringify(over));
  assert.equal(jump({bankDeg: 34}, cargo).comfortScore, 83);
  assert.equal(jump({bankDeg: 45}, cargo).comfortScore, 65);
});

test('cargo risk follows the same events', () => {
  const run = flight(cargo).fly(10).fly(120, i => ({bankDeg: swing(31, 36)(i)}));
  assert.equal(run.state.cargoRiskEvents, 1);
  run.fly(10).fly(10, {bankDeg: 36});
  assert.equal(run.state.cargoRiskEvents, 2);
});

// Langsam einrollen: erst über 34°, dann über 45°.
const rollIn = max => i => ({bankDeg: Math.min(max, i * 5)});
const counts = run => [run.state.pilotEvents, run.state.pilotSevere, run.state.weatherEvents, run.state.weatherSevere, run.state.cargoRiskEvents];

test('an event that turns severe later ends up like one that started severe', () => {
  for (const context of [pax, cargo]) {
    const slow = flight(context).fly(5).fly(20, rollIn(50)), sudden = flight(context).fly(5).fly(20, {bankDeg: 50});
    assert.deepEqual(counts(slow), [1, 1, 0, 0, context === cargo ? 2 : 0]);
    assert.deepEqual(counts(slow), counts(sudden));
    assert.equal(slow.summary.comfortScore, context === cargo ? 65 : 81);
    assert.equal(slow.summary.comfortScore, sudden.summary.comfortScore);
  }
  for (const [over, severe, weather] of [[{gForce: 1.65}, {gForce: 1.9}], [{vsFpm: -1700}, {vsFpm: -2500}],
    [{windKts: 26}, {windKts: 36}, true], [LIMITS.gust[0], {windKts: 5, windGustKts: 30}, true], [LIMITS.turb[0], {turbulencePct: 80}, true]]) {
    const run = flight().fly(5).fly(10, over).fly(10, severe).fly(10, over).fly(10, severe);
    assert.deepEqual(counts(run), weather ? [0, 0, 1, 1, 0] : [1, 1, 0, 0, 0], JSON.stringify(over));
  }
});

test('swinging around the severe limit raises an event once', () => {
  assert.deepEqual(counts(flight(cargo).fly(5).fly(120, i => ({bankDeg: swing(42, 47)(i)}))), [1, 1, 0, 0, 2]);
  assert.deepEqual(counts(flight().fly(5).fly(120, i => ({bankDeg: swing(30, 47)(i)}))), [1, 1, 0, 0, 0]);
  assert.deepEqual(counts(flight().fly(5).fly(120, i => ({windKts: swing(12, 36)(i)}))), [0, 0, 1, 1, 0]);
});

test('two separate severe manoeuvres are both severe, a mild one after a severe one is not', () => {
  const run = flight(cargo).fly(5).fly(20, rollIn(50)).fly(10).fly(20, rollIn(50));
  assert.deepEqual(counts(run), [2, 2, 0, 0, 4]);
  assert.deepEqual(counts(run.fly(10).fly(20, rollIn(38))), [3, 2, 0, 0, 5]);
});

test('the freeflight stomach raises a held manoeuvre once', () => {
  const {createStomach} = require('../ga-tracker-client/tracker-companion-stomach.js');
  const nausea = require('../ga-tracker-client/tracker-pax-nausea-core.js');
  const original = nausea.observe, seen = [];
  nausea.observe = (previous, facts) => { seen.push(facts.summary); return original(previous, facts); };
  try {
    const part = createStomach({sample: {get: () => ({})}, reactions: {}});
    let at = START;
    const fly = (seconds, make) => { for (let i = 0; i < seconds * 2; i++) part.update({...calm, onGround: false, simPaused: false, slewActive: false, ...(typeof make === 'function' ? make(i) : make)}, at += 500); };
    const quick = i => ({bankDeg: Math.min(50, 10 + i * 10)});
    const now = () => [seen.at(-1).pilotEvents, seen.at(-1).pilotSevere];
    fly(30); fly(10, rollIn(38)); assert.deepEqual(now(), [1, 0]);
    fly(2); fly(10, quick); assert.deepEqual(now(), [1, 1], 'Kurvenwechsel im selben Ereignis');
    fly(2); fly(10, quick); assert.deepEqual(now(), [1, 1]);
    fly(10); fly(10, rollIn(50)); assert.deepEqual(now(), [2, 2]);
  } finally { nausea.observe = original; }
});

// Zustand, wie ihn Tracker v748 und Web v2743 speichern: ohne lastActiveAt.
const oldState = flags => ({startedAt: START, samples: 400, pilotEvents: 2, pilotSevere: 0, weatherEvents: 3, weatherSevere: 0, cargoRiskEvents: 0,
  gEvents: 0, bankEvents: 2, descentEvents: 0, maxG: 1.4, maxBankDeg: 40, maxDescentFpm: -500, maxWindKts: 26, maxGustSpreadKts: 0, maxTurbulencePct: 0, maxPrecipRate: null, flags});

test('a run saved by the previous version continues', () => {
  const run = flight(pax, oldState({bank: true, wind: true, g: false})).fly(5, {bankDeg: 36, windKts: 25});
  assert.deepEqual([run.state.pilotEvents, run.state.weatherEvents], [2, 3], 'laufende Ereignisse zählen nicht noch einmal');
  assert.equal(run.summary.comfortScore, 100 - 2 * 9 - 3 * 3);
  run.fly(90).fly(5, {bankDeg: 36, windKts: 25});
  assert.deepEqual([run.state.pilotEvents, run.state.weatherEvents], [3, 4]);
  const severeNow = flight(pax, oldState({bank: true, wind: true})).fly(10, {bankDeg: 50, windKts: 36});
  assert.deepEqual(counts(severeNow).slice(0, 4), [2, 0, 3, 0], 'ohne Merker keine Hochstufung');
  severeNow.fly(90).fly(20, rollIn(50));
  assert.deepEqual(counts(severeNow).slice(0, 2), [3, 1]);
  const calmFirst = flight(pax, oldState({wind: true})).fly(30, {windKts: 10}).fly(5, {windKts: 25});
  assert.equal(calmFirst.state.weatherEvents, 3, 'Ruhe zählt erst ab dem Fortsetzen');
});

test('the web app saves and restores running events, also from an older snapshot', async () => {
  const {extractOriginalFunction} = await import('./extract-original-function.mjs');
  const source = fs.readFileSync(path.join(root, 'passenger-voice.js'), 'utf8');
  const own = ['_precipitationObservation', '_createMissionComfortScore', '_missionComfortScoreState', '_missionScoreRegisterEvent', '_recordMissionComfortSample']
    .map(name => extractOriginalFunction(source, name)).join('\n');
  const from = source.indexOf('window.paxVoiceGetComfortState = '), to = source.indexOf('window.paxVoiceHandleDebugMotionProtectionChange', from);
  assert.ok(from > 0 && to > from);
  const page = () => {
    const box = {window: {}, clock: START, _missionComfortScore: null, _paxDebugMotionProtectionEnabled: () => false, _cargoMissionFocus: () => false};
    box.Date = {now: () => box.clock};
    vm.createContext(box); vm.runInContext(`${own}\n${source.slice(from, to)}`, box);
    return box;
  };
  const first = page();
  first._recordMissionComfortSample({...calm, windKts: 25, bankDeg: 36});
  const saved = JSON.parse(JSON.stringify(first.window.paxVoiceGetComfortState()));
  assert.deepEqual(saved.lastActiveAt, {wind: START});
  assert.deepEqual(saved.severeCounted, {bank: false, wind: false});
  // Gespeichert vor der Steigerung: danach einmal schwer, auch über ein zweites Laden hinweg. Ohne Merker nie.
  for (const [snapshot, severe] of [[saved, 1], [oldState({wind: true, bank: true}), 0]]) {
    let next, state = snapshot;
    for (let i = 0; i < 2; i++) {
      next = page(); next.window.paxVoiceRestoreComfortState(state);
      next._recordMissionComfortSample({...calm, windKts: 36, bankDeg: 50});
      state = JSON.parse(JSON.stringify(next.window.paxVoiceGetComfortState()));
      assert.deepEqual([state.pilotSevere, state.weatherSevere], [severe, severe]);
    }
  }
  for (const snapshot of [saved, oldState({wind: true, bank: true})]) {
    const before = snapshot.weatherEvents, next = page();
    assert.equal(next.window.paxVoiceRestoreComfortState(snapshot), true);
    next.clock = START + 10000; next._recordMissionComfortSample(calm);
    next.clock = START + 20000; next._recordMissionComfortSample({...calm, windKts: 25});
    assert.equal(next._missionComfortScoreState().weatherEvents, before);
    next.clock = START + 90000; next._recordMissionComfortSample(calm);
    next.clock = START + 91000; next._recordMissionComfortSample({...calm, windKts: 25});
    assert.equal(next._missionComfortScoreState().weatherEvents, before + 1);
  }
});

test('the tracker core is generated from passenger-voice.js', () => {
  execFileSync(process.execPath, [path.join(__dirname, 'generate-mission-comfort-core.mjs'), '--check']);
});
