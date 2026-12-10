'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const pools = require('./mission-pax-data-pools-core.js');
const intent = require('./mission-pax-intent-core.js');

test('data pools: wellbeing, cargo, felt weather and the pax glance; empty pools are left out', () => {
  const lines = pools.build({ context: { hasPassenger: true, cargoText: 'Rucksack' }, flightData: { turbulencePct: 60, inCloud: true },
    manifestItems: [{ label: 'Rucksack', status: 'loaded', healthPct: 40 }, { label: 'Kiste', status: 'dropped', required: true }],
    glance: { status: 'looked', seen: [{ clock: 2, relation: 'higher', distNm: 2.1 }] } });
  assert.match(lines[0], /^Befinden bisher: Stimmung /);
  assert.match(lines[1], /Rucksack: sichtbar beschaedigt; Kiste \(Pflicht\): nicht mehr an Bord/);
  assert.match(lines[2], /^Wetter spuerbar: Turbulenz 60 Prozent, in Wolken/);
  assert.equal(lines[3], 'Verkehr: Du hast gerade hinausgeschaut und siehst ein Flugzeug auf 2 Uhr, hoeher als ihr, in mittlerer Entfernung.');
  const calm = pools.build({ context: { hasPassenger: true }, flightData: { windKts: 5 }, glance: { status: 'looked', seen: [] } });
  assert.equal(calm.length, 2, 'no cargo, nothing felt');
  assert.equal(calm[1], 'Verkehr: Du hast gerade hinausgeschaut und siehst kein anderes Flugzeug.');
  assert.equal(pools.trafficPool({ status: 'cloud', seen: [] }), 'Verkehr: Ihr seid in Wolken, draussen siehst du gerade nichts.');
  assert.equal(pools.trafficPool({ status: 'ground', seen: [] }), '');
  assert.equal(pools.trafficPool(null), '');
  assert.equal(pools.build({ context: { hasPassenger: false, isPoi: true, cargoText: 'Kamera' }, flightData: {} }).length, 0, 'POI without pax: no wellbeing or cargo pool');
  const poi = pools.build({ context: { hasPassenger: true, isPoi: true, cargoText: 'Kamera' }, flightData: {},
    manifestItems: [{ id: 'docs', label: 'Messprotokolle', status: 'loaded', required: false }] });
  assert.equal(poi.length, 2, 'POI with pax (field test 10.12.2026): wellbeing and cargo like any pax flight');
  assert.match(poi[1], /Messprotokolle/);
  for (const line of lines) assert.doesNotMatch(line, /vorne und rechts|Sichtfeld/, 'the field of view stays internal');
});

test('free question: pools and the action line go into the prompt, insults get neither', () => {
  const context = { hasPassenger: true, baseContext: 'ROLLE: Sophie' };
  const cue = intent.renderFreeQuestion('Behalt mal den Verkehr im Auge', context,
    { pools: ['Ladung: Rucksack.', ''], paxActions: ['watch_airspace', 'poi_report_found'] }, 'enroute');
  assert.deepEqual(cue.paxActions, ['watch_airspace']);
  assert.match(cue.prompt, /ZUSATZDATEN \(Hintergrund aus dem Flug; nutze daraus nur, was zur Aeusserung des Piloten passt[^\n]*\n- Ladung: Rucksack\.\n\nDer Pilot sagt/);
  assert.match(cue.prompt, /genau so: \[AKTION: watch_airspace\]\. Sonst keine solche Zeile\./);
  assert.match(cue.prompt, /oft reicht ein Satz, hoechstens 2\)\. Geh zuerst auf das ein, was der Pilot sagt/);
  const plain = intent.renderFreeQuestion('Warst du schon mal hier?', context, {}, 'enroute');
  assert.equal(plain.paxActions, undefined);
  assert.doesNotMatch(plain.prompt, /ZUSATZDATEN|AKTION/);
  const rude = intent.renderFreeQuestion('Du Idiot', context, { guard: 'insult', pools: ['Ladung: Rucksack.'], paxActions: ['watch_airspace'] }, 'enroute');
  assert.equal(rude.paxActions, undefined);
  assert.doesNotMatch(rude.prompt, /ZUSATZDATEN|AKTION/);
});

test('action line: split off, only permitted ids, never spoken', () => {
  assert.deepEqual(intent.splitPaxActions('Klar, mach ich.\n[AKTION: watch_airspace]', ['watch_airspace']), { text: 'Klar, mach ich.', actions: ['watch_airspace'] });
  assert.deepEqual(intent.splitPaxActions('Klar. [action: Watch_Airspace] [AKTION: watch_airspace]', ['watch_airspace']), { text: 'Klar.', actions: ['watch_airspace'] });
  assert.deepEqual(intent.splitPaxActions('Gefunden! [AKTION: poi_report_found]', ['poi_report_found', 'watch_airspace']), { text: 'Gefunden!', actions: [] }, 'mission commands are never actions');
  assert.deepEqual(intent.splitPaxActions('Klar.', ['watch_airspace']), { text: 'Klar.', actions: [] });
});
