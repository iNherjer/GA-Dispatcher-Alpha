'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { paxWeatherFacts, groundSurfaceFact } = require('./tracker-pax-weather-facts');
const farewellCore = require('../mission-farewell-voice-core.js');
const intentCore = require('../mission-pax-intent-core.js');

test('Schnee/Eis/nass unter dem Flugzeug nur am Boden und nur positiv', () => {
  assert.equal(groundSurfaceFact({ onGround: true, extra: { surfaceInfoValid: 1, surfaceCondition: 3 } }), 'Boden unter dem Flugzeug: Schnee');
  assert.equal(groundSurfaceFact({ onGround: true, extra: { surfaceType: 8 } }), 'Boden unter dem Flugzeug: Schnee');
  assert.equal(groundSurfaceFact({ onGround: true, extra: { surfaceInfoValid: 1, surfaceCondition: 2 } }), 'Boden unter dem Flugzeug: vereist');
  assert.equal(groundSurfaceFact({ onGround: true, extra: { surfaceInfoValid: 1, surfaceCondition: 1, surfaceType: 4 } }), 'Boden unter dem Flugzeug: nass');
  // "normal" wird nie zu "kein Schnee"; ungueltige Angabe zaehlt nicht; in der Luft nichts.
  assert.equal(groundSurfaceFact({ onGround: true, extra: { surfaceInfoValid: 1, surfaceCondition: 0, surfaceType: 4 } }), '');
  assert.equal(groundSurfaceFact({ onGround: true, extra: { surfaceInfoValid: 0, surfaceCondition: 3 } }), '');
  assert.equal(groundSurfaceFact({ onGround: false, extra: { surfaceInfoValid: 1, surfaceCondition: 3 } }), '');
  assert.equal(groundSurfaceFact({ onGround: true, extra: { surfaceInfoValid: null, surfaceCondition: null, surfaceType: null } }), '');
});

test('Zusatzfakten landen in der Wetterzeile der Ansagen und im Intercom', () => {
  const facts = paxWeatherFacts({ onGround: true, extra: { surfaceInfoValid: 1, surfaceCondition: 3 } });
  assert.equal(facts.text, 'Boden unter dem Flugzeug: Schnee');
  assert.equal(facts.ground, 1);
  assert.deepEqual(paxWeatherFacts({ onGround: false, extra: { surfaceInfoValid: 1, surfaceCondition: 3 } }), { text: '', ground: 0 });
  const fd = { windKts: 8, windDeg: 240, tempC: -1, visKm: 10, onGround: true, weatherFacts: facts.text };
  // Nur auf Nachfrage (Wetter-Knopf, Intercom); spontane Ansagen bleiben bei den Grundwerten.
  assert.match(farewellCore.weatherContext(fd, { withFacts: true }), /°C, Sicht 10 km, Boden unter dem Flugzeug: Schnee\./);
  assert.doesNotMatch(farewellCore.weatherContext(fd), /Boden/);
  assert.doesNotMatch(farewellCore.weatherContext({ ...fd, weatherFacts: '' }, { withFacts: true }), /Boden/);
  const cue = intentCore.renderFreeQuestion('Wie sieht es draussen aus?', { hasPassenger: true, baseContext: 'Du bist Anna.' },
    { flightData: fd }, 'taxi_out');
  assert.match(cue.prompt, /Wetter jetzt(?: \([^)]*\))?: [^\n]*Boden unter dem Flugzeug: Schnee/);
});

test('Spontane Verkehrsmeldung bekommt keine Wetterfakten', () => {
  const fd = { windKts: 8, tempC: -1, onGround: false, altFt: 2500, weatherFacts: 'Boden unter dem Flugzeug: Schnee' };
  const cue = intentCore.renderTrafficSighting({ clock: 2, distNm: 2, relation: 'level' }, { hasPassenger: true, baseContext: 'Du bist Anna.' },
    { flightData: fd }, 'enroute');
  assert.ok(cue && cue.prompt);
  assert.doesNotMatch(cue.prompt, /Boden unter dem Flugzeug/);
});
