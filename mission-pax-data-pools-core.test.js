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

test('before takeoff (field test 10.12.2026): no flight review, weather as an outlook, cargo and manifest without weight in the lines', () => {
  const input = { context: { hasPassenger: true, cargoText: 'Inspektionskamera und Tablet (26 lbs)' }, flightData: { windKts: 24, windGustKts: 30, precipActive: true },
    comfortState: null, manifestItems: [{ label: 'Kamera', status: 'loaded', weightLbs: 26 }] };
  const ground = pools.build({ ...input, state: 'taxi_out' });
  assert.match(ground[0], /^Befinden: Ihr steht noch am Boden/);
  assert.doesNotMatch(ground.join('\n'), /Wetter-Events|Wetter spuerbar|lbs/);
  assert.ok(ground.some(line => /^Wetter fuer den Flug \(ihr steht noch am Boden, du blickst voraus\)/.test(line)), ground.join('\n'));
  const air = pools.build({ ...input, state: 'enroute' });
  assert.match(air[0], /^Befinden bisher:/);
  const manifest = pools.manifestPool(input.manifestItems);
  assert.match(manifest, /Kamera, optional, geladen, unversehrt\.\nGewichte laut Manifest \(nur, wenn er nach dem Gewicht fragt\): Kamera 12 kg\./);
  const prompt = intent.renderFreeQuestion('Wie wird das Wetter?', { hasPassenger: true, cargoText: 'Kamera (26 lbs)', baseContext: 'Rolle: Test' },
    { flightData: { windKts: 24, onGround: true } }, 'taxi_out').prompt;
  assert.match(prompt, /Wetter jetzt \(ihr steht noch am Boden; fuer den Flug blickst du voraus\): Wind 24 kt/);
  assert.match(prompt, /Ladung: Kamera\./);
});
