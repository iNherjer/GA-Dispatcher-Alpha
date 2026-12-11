'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createEngine, createFuelRate, askBackText } = require('./mission-pax-task-engine.js');
const registry = require('./mission-pax-task-registry.js');
const prompts = require('./mission-pax-task-prompts.js');

// Lage wie aus dem Tracker-Adapter (Testwerte).
function state(overrides = {}) {
  return { t: 0, clockS: 14 * 3600, altFt: 4500, gsKt: 100, vsFpm: 0, onGround: false, landed: false,
    waypoints: ['Start', 'Titisee', 'Neustadt', 'Loeffingen', 'Ziel'], waypointsNm: [null, 14, 18, 26, 40], nextIndex: 1,
    destination: 'Ziel', destNm: 40, routeFraction: 0, airspacesAhead: [], weather: {}, fuel: { lbs: 300, gal: 50, enduranceMin: null }, ...overrides };
}
const plan = (fields = {}) => ({ op: 'create', feasible: true, reason: 'ok', repeatWords: '', repeat: false, steps: [{ tool: 'remind' }], task: 'Tank wechseln', spoken: 'Mach ich.', ...fields });
const run = (engine, s, seconds, change = () => ({})) => {
  const due = [];
  for (let i = 0; i < seconds; i++) { s.t += 1; Object.assign(s, change(s)); due.push(...engine.tick(s)); }
  return due;
};

test('timed task fires once after the minutes, change and cancel by number', () => {
  const engine = createEngine();
  const s = state();
  assert.equal(engine.apply(plan({ trigger: 'time', minutes: 20 }), 'in 20 Minuten', s).kind, 'created');
  const changed = engine.apply({ op: 'change', ref: 1, feasible: true, reason: 'ok', trigger: 'time', minutes: 2, repeatWords: '', repeat: false, steps: [], task: '', spoken: '' }, 'in 2 Minuten', s);
  assert.equal(changed.kind, 'changed');
  assert.equal(changed.task.what, 'Tank wechseln');
  assert.equal(run(engine, s, 119).length, 0);
  assert.equal(run(engine, s, 1).length, 1);
  assert.equal(engine.list().length, 0);
  engine.apply(plan({ trigger: 'time', minutes: 5 }), 'x', s);
  engine.apply(plan({ trigger: 'landing' }), 'x', s);
  assert.equal(engine.apply({ op: 'cancel', ref: 2, feasible: true }, 'streich', s).kind, 'cancelled');
  assert.equal(engine.apply({ op: 'cancel', ref: 0, feasible: true }, 'alle', s).count, 1);
  assert.equal(engine.apply({ op: 'cancel', ref: null, feasible: true }, 'x', s).error, 'no_tasks');
});

test('repeat needs the quoted duration words from the request itself', () => {
  const engine = createEngine();
  const s = state();
  const always = engine.apply(plan({ trigger: 'flight_value', value: 'altitude', condition: 'hold', repeat: true, repeatWords: 'im Blick' }), 'Behalte bitte unsere Höhe im Blick', s);
  assert.equal(always.task.repeat, true);
  const invented = engine.apply(plan({ trigger: 'time', minutes: 5, repeat: true, repeatWords: 'immer' }), 'Erinner mich in 5 Minuten', s);
  assert.equal(invented.task.repeat, false);
  assert.equal(invented.task.repeatDropped, true);
  // „just once“: die Aenderung schaltet die Dauer ab.
  const once = engine.apply({ op: 'change', ref: 1, feasible: true, reason: 'ok', repeat: false, repeatWords: '', steps: [], task: '', spoken: '' }, 'just once is fine', s);
  assert.equal(once.task.repeat, false);
});

test('altitude watch is edge triggered, debounced and re-arms', () => {
  const engine = createEngine();
  const s = state({ altFt: 4500 });
  engine.apply(plan({ trigger: 'flight_value', value: 'altitude', condition: 'hold', repeat: true, repeatWords: 'immer' }), 'sag mir immer wenn wir die Höhe nicht halten', s);
  assert.equal(run(engine, s, 10).length, 0);
  assert.equal(run(engine, s, 4, () => ({ altFt: 4250 })).length, 0); // entprellt
  const first = run(engine, s, 10, () => ({ altFt: 4250 }));
  assert.equal(first.length, 1);
  assert.equal(first[0].info.ref, 4500);
  assert.equal(run(engine, s, 10, () => ({ altFt: 4500 })).length, 0); // noch nicht wieder scharf
  assert.equal(run(engine, s, 10, () => ({ altFt: 4500 })).length, 0);
  assert.equal(run(engine, s, 10, () => ({ altFt: 4780 })).length, 1);
  assert.equal(engine.list().length, 1);
});

test('vertical speed below a positive number means descent', () => {
  const engine = createEngine();
  const s = state();
  const created = engine.apply(plan({ trigger: 'flight_value', value: 'vertical_speed', condition: 'below', target: 300 }), 'wenn wir in den Sinkflug gehen', s);
  assert.equal(created.task.target, -300);
  assert.equal(run(engine, s, 5, () => ({ vsFpm: -200 })).length, 0);
  assert.equal(run(engine, s, 10, () => ({ vsFpm: -500 })).length, 1);
});

test('waypoint lead in minutes uses ground speed, radio standby gets a lookup first', () => {
  const engine = createEngine();
  const s = state();
  const created = engine.apply(plan({ trigger: 'waypoint', waypoint: 3, leadMinutes: 5, steps: [{ tool: 'radio_standby', station: 'Langen Information', radio: 'COM2' }] }), 'x', s);
  assert.deepEqual(created.task.steps.map(step => step.tool), ['radio_lookup', 'radio_standby']);
  // 5 min bei 100 kt = 8,3 NM vor Wegpunkt 3 (26 NM)
  assert.equal(engine.tick({ ...s, waypointsNm: [null, 0, 4, 9, 23], nextIndex: 2 }).length, 0);
  const due = engine.tick({ ...s, waypointsNm: [null, 0, 3, 8, 22], nextIndex: 2 });
  assert.equal(due.length, 1);
  assert.equal(Math.round(due[0].info.minutes), 5);
  assert.equal(engine.apply(plan({ trigger: 'waypoint', waypoint: 1 }), 'x', { ...s, nextIndex: 2 }).error, 'waypoint_passed');
});

test('a frequency named by the pilot must be in the request and in the airband', () => {
  const engine = createEngine();
  const s = state();
  const ok = engine.apply(plan({ trigger: 'now', steps: [{ tool: 'radio_standby', radio: 'COM2', frequency: 122.5 }] }), 'Stell COM2 auf 122,5', s);
  assert.equal(ok.kind, 'created');
  assert.deepEqual(ok.task.steps.map(step => step.tool), ['radio_standby']);
  // Erfundene Zahl: der Pax schaut stattdessen in der Funk-Liste nach.
  assert.deepEqual(engine.apply(plan({ trigger: 'now', steps: [{ tool: 'radio_standby', station: 'Info', frequency: 124.23 }] }), 'Stell COM2 auf die Info', s).task.steps.map(step => step.tool), ['radio_lookup', 'radio_standby']);
  assert.equal(engine.apply(plan({ trigger: 'now', steps: [{ tool: 'radio_standby', frequency: 108.5 }] }), 'Stell 108.5 ein', s).error, 'frequency_invalid');
});

test('airspace: default about two minutes ahead, repeat reports each airspace once', () => {
  const engine = createEngine();
  const s = state();
  engine.apply(plan({ trigger: 'airspace', airspaceKinds: ['alle'], repeat: true, repeatWords: 'jedes Mal' }), 'jedes Mal bevor wir in einen Luftraum fliegen', s);
  assert.equal(engine.airspaceHorizonS(s), 135);
  const tmz = { id: 'a1', kind: 'tmz', name: 'Test', seconds: 200 };
  assert.equal(engine.tick({ ...s, airspacesAhead: [tmz] }).length, 0);
  assert.equal(engine.tick({ ...s, airspacesAhead: [{ ...tmz, seconds: 110 }] }).length, 1);
  assert.equal(engine.tick({ ...s, airspacesAhead: [{ ...tmz, seconds: 60 }] }).length, 0);
  assert.equal(engine.tick({ ...s, airspacesAhead: [{ id: 'a2', kind: 'e', seconds: 60 }] }).length, 0); // E nie
  assert.equal(engine.tick({ ...s, airspacesAhead: [{ id: 'a3', kind: 'rmz', seconds: 60 }] }).length, 1);
  assert.equal(engine.list().length, 1);
});

test('fuel: threshold needed, quantity in gallons, endurance from the burn rate', () => {
  const engine = createEngine();
  const s = state();
  assert.equal(engine.apply(plan({ trigger: 'fuel', fuelMeasure: 'quantity', target: null }), 'wenn der Sprit knapp wird', s).error, 'fuel_threshold_missing');
  assert.equal(engine.apply(plan({ trigger: 'fuel', fuelMeasure: 'quantity', target: 60, fuelUnit: 'gal' }), 'unter 60 Gallonen', s).error, 'fuel_already_below');
  engine.apply(plan({ trigger: 'fuel', fuelMeasure: 'quantity', target: 40, fuelUnit: 'gal' }), 'unter 40 Gallonen', s);
  assert.equal(engine.apply(plan({ trigger: 'fuel', minutes: 45 }), 'wenn es nur noch 45 Minuten reicht', s).task.fuelMeasure, 'endurance');
  assert.equal(run(engine, s, 20, () => ({ fuel: { lbs: 250, gal: 41.6, enduranceMin: 60 } })).length, 0);
  const quantity = run(engine, s, 20, () => ({ fuel: { lbs: 235, gal: 39, enduranceMin: 50 } }));
  assert.equal(quantity.length, 1);
  assert.equal(quantity[0].task.fuelMeasure, 'quantity');
  const endurance = run(engine, s, 20, () => ({ fuel: { lbs: 220, gal: 36.6, enduranceMin: 44 } }));
  assert.equal(endurance.length, 1);
  assert.equal(engine.list().length, 0);

  const rate = createFuelRate();
  for (let t = 0; t <= 360; t += 10) rate.add(t, 300 - t / 60 * 0.5, true); // 0,5 lbs/min
  assert.equal(Math.round(rate.enduranceMin(240)), 480);
  rate.add(370, 400, true); // getankt
  assert.equal(rate.lbsPerMin(), null);
});

test('clock, weather edge, route fraction and landing', () => {
  const engine = createEngine();
  const s = state({ clockS: 14 * 3600 + 50 * 60 });
  assert.equal(engine.apply(plan({ trigger: 'clock', clock: '15:00' }), 'um 15 Uhr', s).task.dueS, 600);
  engine.apply(plan({ trigger: 'weather', weather: 'rain' }), 'wenn es regnet', { ...s, weather: { rain: true } });
  engine.apply(plan({ trigger: 'route_fraction', fraction: 0.5 }), 'Halbzeit', s);
  engine.apply(plan({ trigger: 'landing' }), 'nach der Landung', s);
  assert.equal(engine.tick({ ...s, weather: { rain: true } }).length, 0); // regnet schon: erst nach Ende neu
  engine.tick({ ...s, weather: {} });
  assert.equal(engine.tick({ ...s, weather: { rain: true } }).length, 1);
  assert.equal(engine.tick({ ...s, routeFraction: 0.51 }).length, 1);
  assert.equal(engine.tick({ ...s, t: 600 }).length, 1);
  assert.equal(engine.tick({ ...s, landed: true }).length, 1);
  assert.equal(engine.list().length, 0);
});

test('refusals and ask-backs, list survives export/restore', () => {
  const engine = createEngine();
  const s = state();
  assert.deepEqual(engine.apply({ op: 'create', feasible: false, reason: 'cockpit_control' }, 'Klappen 2', s), { kind: 'refused', reason: 'cockpit_control' });
  assert.equal(engine.apply(plan({ trigger: null }), 'x', s).error, 'trigger_missing');
  engine.apply(plan({ trigger: 'time', minutes: 10 }), 'x', s);
  const restored = createEngine(engine.exportState());
  assert.equal(restored.list().length, 1);
  assert.equal(restored.apply(plan({ trigger: 'landing' }), 'x', s).task.id, 2);
  assert.match(restored.numbered(s), /^1\. in 10 Min/);
  assert.equal(askBackText('fuel_threshold_missing', 'en'), 'How low should the fuel get before I tell you?');
});

test('schema and catalog follow the capabilities', () => {
  const none = registry.schema({});
  assert.equal(none.properties.fuelMeasure, undefined);
  assert.ok(!none.properties.trigger.enum.includes('fuel'));
  assert.ok(!none.properties.steps.items.properties.tool.enum.includes('radio_standby'));
  const all = registry.schema({ fuel: true, radio: true, radioList: true, airspace: true, weather: true, route: true, manifest: true, look: true });
  assert.ok(all.properties.trigger.enum.includes('fuel'));
  assert.ok(all.properties.steps.items.properties.tool.enum.includes('radio_standby'));
  assert.match(registry.catalogText({ fuel: true }), /fuelMeasure/);
});

test('due facts say when nothing was set on the radio, speakable strips asides', () => {
  const engine = createEngine();
  const s = state();
  const created = engine.apply(plan({ trigger: 'destination', leadMinutes: 10, steps: [{ tool: 'radio_lookup', station: 'Ziel' }] }), 'x', s);
  const facts = prompts.dueFacts({ task: created.task, info: { distNm: 16, minutes: 10 } }, { state: s, tools: [{ tool: 'radio_lookup', ok: true, text: 'FUNK-LISTE: Ziel Info 124.230' }], minutesAgo: 3 });
  assert.match(facts, /Am Funkgeraet hast du nichts verstellt/);
  assert.doesNotMatch(facts, /noch \d+:\d+/);
  assert.equal(prompts.speakable('Steht auf Standby. *(Gemeint ist COM2)* „Gut“'), 'Steht auf Standby. Gut');
  assert.match(prompts.plannerPrompt({ question: 'x', capabilities: { radio: true } }), /ausser dem Funkgeraet \(STANDBY\)/);
});

test('route triggers (destination, waypoint, route fraction) never fire on the ground before takeoff (field test 11.12.2026)', () => {
  const engine = createEngine();
  const ground = state({ onGround: true, gsKt: 0, flown: false, destNm: 5, waypointsNm: [null, 3, 5, 6, 7] });
  engine.apply({ op: 'create', feasible: true, reason: 'ok', trigger: 'destination', leadMinutes: 10, repeatWords: '', repeat: false, steps: [{ tool: 'remind' }], task: 'Ziel', spoken: '' }, 'x', ground);
  engine.apply({ op: 'create', feasible: true, reason: 'ok', trigger: 'waypoint', waypoint: 1, leadMinutes: 5, repeatWords: '', repeat: false, steps: [{ tool: 'remind' }], task: 'WP', spoken: '' }, 'x', ground);
  assert.equal(engine.tick(ground).length, 0);
  assert.equal(engine.tick({ ...ground, onGround: false, gsKt: 100, flown: true }).length, 2, 'airborne: both due');
});

test('fuel by tank and percent: "half full", "left tank half empty"; unknown tank sizes ask back honestly', () => {
  const engine = createEngine();
  const full = state({ fuel: { lbs: 360, gal: 60, capGal: 60, leftGal: 30, rightGal: 30, leftCapGal: 30, rightCapGal: 30 } });
  let r = engine.apply(plan({ trigger: 'fuel', fuelMeasure: 'percent', fuelTarget: 50 }), 'x', full);
  assert.equal(r.kind, 'created');
  assert.match(engine.describe(r.task, full), /Sprit unter 50 % der Tankgroesse/);
  r = engine.apply(plan({ trigger: 'fuel', fuelMeasure: 'percent', fuelTarget: 50, fuelTank: 'left' }), 'x', full);
  assert.match(engine.describe(r.task, full), /Sprit im linken Tank unter 50 %/);
  const s = { ...full, fuel: { ...full.fuel, lbs: 270, gal: 45, leftGal: 14, rightGal: 31 } };
  let due = [];
  for (let t = 0; t <= 30 && !due.length; t += 5) due = engine.tick({ ...s, t });
  assert.equal(due.length, 1, 'left tank below half fires, total still 75 %');
  assert.equal(due[0].task.fuelTank, 'left');
  assert.equal(Math.round(due[0].info.fuel.tankPercent), 47);
  const noCap = state({ fuel: { lbs: 360, gal: 60 } });
  assert.equal(engine.apply(plan({ trigger: 'fuel', fuelMeasure: 'percent', fuelTarget: 50 }), 'x', noCap).error, 'fuel_capacity_unavailable');
  assert.equal(engine.apply(plan({ trigger: 'fuel', fuelMeasure: 'quantity', fuelTarget: 10, fuelUnit: 'gal', fuelTank: 'right' }), 'x', noCap).error, 'fuel_tank_unavailable');
  assert.match(askBackText('fuel_tank_unavailable'), /Gesamtmenge/);
});

test('fuel imbalance (field test 11.12.2026): "left tank ten gallons emptier than the right" fires on the difference, not on the amount', () => {
  const engine = createEngine();
  const s = (left, right) => state({ fuel: { lbs: (left + right) * 6, gal: left + right, leftGal: left, rightGal: right } });
  const r = engine.apply(plan({ trigger: 'fuel', fuelMeasure: 'imbalance', fuelTarget: 10, fuelTank: 'left' }), 'x', s(33, 33));
  assert.equal(r.kind, 'created');
  assert.match(engine.describe(r.task, s(33, 33)), /Tanks 10 gal auseinander/, 'either direction (the planner mixes up the side)');
  let due = [];
  for (let t = 0; t <= 30 && !due.length; t += 5) due = engine.tick({ ...s(28, 33), t });
  assert.equal(due.length, 0, 'five gallons apart: quiet');
  for (let t = 35; t <= 70 && !due.length; t += 5) due = engine.tick({ ...s(22, 33), t });
  assert.equal(due.length, 1, 'eleven gallons apart: due');
  assert.equal(due[0].info.fuel.imbalance, true);
  const other = createEngine();
  assert.equal(other.apply(plan({ trigger: 'fuel', fuelMeasure: 'imbalance', fuelTarget: 10, fuelTank: 'right' }), 'x', s(33, 33)).kind, 'created');
  let otherSide = [];
  for (let t = 0; t <= 40 && !otherSide.length; t += 5) otherSide = other.tick({ ...s(20, 33), t });
  assert.equal(otherSide.length, 1, 'the other side running low counts too');
  assert.deepEqual([otherSide[0].info.fuel.leftGal, otherSide[0].info.fuel.rightGal], [20, 33], 'both tanks in the message');
  assert.equal(createEngine().apply(plan({ trigger: 'fuel', fuelMeasure: 'imbalance', fuelTarget: 5 }), 'x', s(20, 33)).error, 'fuel_imbalance_already');
  assert.equal(createEngine().apply(plan({ trigger: 'fuel', fuelMeasure: 'imbalance', fuelTarget: 5 }), 'x', state({ fuel: { lbs: 300, gal: 50 } })).error, 'fuel_tank_unavailable');
});

test('planner sees the last intercom exchanges (field test 11.12.2026 evening): "na gut, dann mach das bitte" has a referent', () => {
  const prompts = require('./mission-pax-task-prompts.js');
  const now = 20 * 60 * 1000;
  const rows = [{ question: 'alt', answer: 'zu alt', at: 1 }, { question: 'Dreh mir Winzeln rein', answer: 'Auf Standby lege ich sie dir gern.', at: now - 60000 }];
  const talk = prompts.talkText(rows, now);
  assert.doesNotMatch(talk, /zu alt/, 'older than 10 min drops out');
  assert.match(talk, /Pilot: „Dreh mir Winzeln rein“\n- Du: „Auf Standby lege ich sie dir gern\.“/);
  const prompt = prompts.plannerPrompt({ question: 'Na gut, dann mach das bitte.', talkText: talk, capabilities: { radio: true } });
  assert.match(prompt, /ZULETZT IM GESPRAECH[^\n]*\n- Pilot: „Dreh mir Winzeln rein“/);
  assert.doesNotMatch(prompts.plannerPrompt({ question: 'x', capabilities: {} }), /ZULETZT IM GESPRAECH/);
});
