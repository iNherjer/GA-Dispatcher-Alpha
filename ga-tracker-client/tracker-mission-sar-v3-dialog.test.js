'use strict';
// Gespräch in der freien Suche über den ganzen Weg: Frage → Antwortzug → Cockpit-Zugangsliste → Missionslaufzeit → Stimme.
// Nur Gemini und die Sprachausgabe sind Attrappen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fixture = require('./tracker-mission-sar-v3-fixture.js');
const { harness, start, TARGET } = require('./tracker-mission-sar-v3-flight-fixture.js');
const { createIntercomV2, call, say } = require('./tracker-mission-pax-turn-fixture.js');
const { createTrackerCockpitControl } = require('./tracker-cockpit-control-core.js');
const { PASSENGER_RULE, SAR_FRONT } = require('./tracker-mission-pax-turn.js');
const dialog = require('./tracker-mission-sar-v3-dialog.js');
const task = require('./tracker-mission-sar-v3-task.js');

async function crew(t, b, { language = 'de', begin = true, ...options } = {}) {
  let clock = () => 1e6, control = null;
  const intents = [];
  const v2 = createIntercomV2({ language, turnOptions: { now: () => clock(), sarWait: 1, submitSar: request => {
    intents.push(request);
    return control.submitTrustedIntent({ ...request, deferEffects: true }, { clientId: 'mission-observer', role: 'web', appVersion: 'desktop', capabilities: ['mission.intent.v1'] });
  } } });
  const h = await harness(t, b, { ...options, intercom: v2 });
  clock = h.now;
  control = createTrackerCockpitControl({ getMissionRun: () => h.manager.getActiveRun(), executeIntent: request => h.runtime.executeIntent(request), getExecutionAuthority: () => 'tracker' });
  if (begin) await start(h);
  h.v2 = v2; h.intents = intents;
  // Äußerung des Piloten mit den Schritten des Modells; Ergebnis: der gesprochene Satz.
  h.ask = async (text, ...steps) => {
    v2.script.push(...steps);
    const { pos } = h;
    v2.turn.observe({ altFt: 2500, indicatedAltFt: 2500, aglFt: 1500, gsKts: 90, onGround: false, ...pos, observedAt: clock(), traffic: () => ({ contacts: [], alerting: [] }) });
    const asked = await h.intent('pax_free_question', { text, spoken: true, capturedAt: clock() });
    assert.equal(asked.ok, true, JSON.stringify(asked).slice(0, 300));
    await v2.settled(5000); // endet früher; unter Last steht noch eine Ansage davor
    assert.equal(v2.script.length, 0, `model steps left: ${v2.logs.slice(-5).join('|')}`);
    return v2.answers().at(-1)?.answer;
  };
  h.system = () => v2.system(v2.requests.length - 1);
  h.last = () => JSON.stringify(v2.requests.at(-1));
  return h;
}
// Das Ja mit der Kennung, die im Auftrag steht.
const yes = h => body => h.v2.json([call('bestaetigen', { id: /Offener Vorschlag (\S+?),/.exec(JSON.stringify(body))[1] })]);
// Beenden per Knopf; wartet, bis die Frage der Suche an der Reihe war und durch ist.
async function endQuestionHeard(h) {
  await h.press({ action: 'end_search' });
  const done = () => h.state().effects.some(effect => effect.payload?.sarEvents?.includes('end_question') && effect.status === 'completed');
  for (let i = 0; i < 400 && !done(); i++) await new Promise(resolve => setTimeout(resolve, 10));
  assert.ok(done(), 'the question was announced');
}
const near = { lat: 48.286, lon: 8.488, hdg: 0 };

test('the observer knows the public search situation, other rules than a passenger, and only useful tools', { timeout: 60000 }, async t => {
  const h = await crew(t, fixture.bundle()); await h.sample();
  assert.equal(await h.ask('Wo müssen wir hin?', [say('Geradeaus, neun Meilen.')]), 'Geradeaus, neun Meilen.');
  const system = h.system();
  assert.ok(system.startsWith(SAR_FRONT)); assert.ok(!system.includes(PASSENGER_RULE));
  assert.match(system, /SUCHLAGE/); assert.match(system, /Das Suchgebiet liegt auf 12 Uhr, 9 Seemeilen, etwa 6 Minuten/);
  assert.match(system, /Gefunden ist noch nichts\./); assert.match(system, /noch nicht gesehen: alle/); assert.match(system, /Leitstelle gibt es noch keinen Hinweis/);
  const offered = h.v2.offered();
  for (const name of ['sichtung_melden', 'stelle_markieren', 'kreis_ansagen', 'richtung_ansagen', 'sektor_waehlen', 'ausweichen', 'suche_beenden']) assert.ok(offered.includes(name), name);
  for (const name of ['ueberflug_beantworten', 'stelle_verwerfen', 'stelle_melden', 'weitersuchen']) assert.ok(!offered.includes(name), name);
});

test('a spoken sighting is recorded at the start of speaking and answered exactly once', { timeout: 60000 }, async t => {
  const h = await crew(t, fixture.bundle()); h.pos = { ...near }; await h.sample(); await h.sample();
  const cues = h.spoken.length;
  const answer = await h.ask('Da links könnte was sein.', [call('sichtung_melden', { seite: 'links' })], [say('Sehe ich noch nicht, flieg mal drüber.')]);
  assert.equal(answer, 'Sehe ich noch nicht, flieg mal drüber.');
  assert.equal(h.spoken.length, cues, 'no fixed announcement on top');
  assert.equal(h.intents.length, 1);
  assert.equal(h.intents[0].intent, 'sar_action'); assert.equal(h.intents[0].payload.side, 'left'); assert.equal(h.intents[0].payload.spoken, true);
  assert.equal(h.intents[0].payload.speechStartAt, h.now());
  assert.ok(h.sar().suspect);
  assert.match(h.last(), /festgehalten/); assert.match(h.last(), /ergebnis/);
  assert.equal(h.v2.turn.awaitingReply(), true, 'a short yes or now counts while a sighting is open');
  assert.equal(await h.ask('Was machen wir gerade?', [say('Wir prüfen deine Stelle.')]), 'Wir prüfen deine Stelle.');
  assert.match(h.system(), /Offene Sichtung, gemeldet von ihm/); assert.ok(h.v2.offered(h.v2.requests.length - 1).includes('stelle_verwerfen'));
  // Falsche Meldung: markieren, nichts da; er besteht darauf.
  await h.ask('Jetzt sind wir drüber.', [call('stelle_markieren')], [say('Hier ist nichts Passendes.')]);
  assert.equal(h.sar().found, null);
  await h.ask('Gib das trotzdem durch.', [call('stelle_melden')], [say('Gut, als unbestätigt gemeldet.')]);
  assert.equal(h.sar().sites.at(-1).result, 'reported_unconfirmed');
  await h.ask('Und jetzt?', [say('Weiter im Norden.')]); assert.match(h.system(), /als unbestätigt an die Leitstelle gemeldet/);
  assert.equal(h.spoken.filter(cue => cue.sarEvents.includes('site_reported_unconfirmed')).length, 0);
});

test('if the model fails after the call, the fixed line is spoken instead, still only once', { timeout: 60000 }, async t => {
  const h = await crew(t, fixture.bundle()); h.pos = { ...near }; await h.sample(); await h.sample();
  const cues = h.spoken.length, broken = () => ({ ok: false, status: 500, json: async () => ({}) });
  h.v2.script.push([call('sichtung_melden', { seite: 'links' })], broken, broken, broken, broken, broken, broken);
  await h.intent('pax_free_question', { text: 'Da links!', spoken: true, capturedAt: h.now() }); await h.v2.settled();
  h.v2.script.length = 0;
  assert.ok(h.sar().suspect); assert.equal(h.spoken.length, cues); assert.equal(h.intents.length, 1);
  const effect = h.v2.effects().at(-1);
  assert.equal(effect.status, 'completed');
  assert.ok(h.v2.answers().at(-1).answer.length > 10); assert.doesNotMatch(h.v2.answers().at(-1).answer, /akustisch|verstanden/);
});

test('refusals are honest and change nothing; an unknown sector asks back', { timeout: 60000 }, async t => {
  const h = await crew(t, fixture.bundle()); await h.sample();
  assert.equal(await h.ask('Wir suchen da hinten.', [call('sektor_waehlen', { sektor: 'irgendwo' })]), dialog.say('de').sector_invalid);
  assert.equal(h.intents.length, 0);
  assert.equal(await h.ask('Gib die Stelle durch.', [call('stelle_melden')], [say('Da haben wir noch keine.')]), 'Da haben wir noch keine.');
  assert.equal(h.intents.length, 0, 'not offered, not executed');
  await h.ask('Wir nehmen den Norden.', [call('sektor_waehlen', { sektor: 'norden' })], [say('Gut, Norden.')]);
  assert.equal(h.intents.length, 1); await h.ask('Wohin?', [say('Norden.')]); assert.match(h.system(), /Er hat festgelegt: als Nächstes im Norden/);
  await h.ask('Muss um die Wolke rum.', [call('ausweichen', { an: true })], [say('Mach das.')]);
  await h.ask('Und?', [say('Lass dir Zeit.')]); assert.match(h.system(), /weicht gerade aus/);
});

test('ending needs a yes: asked by the observer, or by the search itself once that was heard', { timeout: 60000 }, async t => {
  const h = await crew(t, fixture.bundle('no_contact')); h.pos = { ...near }; await h.sample(); await h.sample();
  assert.equal(await h.ask('Wir hören auf.', [call('suche_beenden')]), dialog.say('de').question);
  assert.ok(!h.sar().ended); assert.equal(h.intents.length, 0);
  await h.sample();
  const answer = await h.ask('Ja, mach.', yes(h));
  assert.ok(h.sar().ended, `${answer} | ${h.v2.logs.slice(-4).join('|')}`);
  assert.equal(h.intents.at(-1).payload.action, 'end_search'); assert.equal(h.intents.at(-1).payload.confirmed, true);
  assert.equal(h.spoken.filter(cue => cue.sarEvents.includes('search_ended')).length, 0, 'said once, in the answer');
  assert.ok(answer.length > 10);

  const k = await crew(t, fixture.bundle('no_contact')); k.pos = { ...near }; await k.sample(); await k.sample();
  await endQuestionHeard(k);
  assert.ok(k.sar().endQuestion); assert.equal(k.v2.turn.awaitingReply(), true);
  await k.ask('Ja.', [call('suche_beenden')], [say('Alles klar, wir drehen um.')]);
  assert.equal(k.intents.length, 1, k.v2.logs.slice(-6).join('|')); assert.equal(k.intents[0].payload.action, 'answer_end');
  assert.ok(k.sar().ended);

  const n = await crew(t, fixture.bundle('no_contact')); n.pos = { ...near }; await n.sample(); await n.sample();
  await endQuestionHeard(n);
  await n.ask('Nein, wir suchen weiter.', [call('weitersuchen')], [say('Gut, weiter.')]);
  assert.equal(n.sar().endQuestion, null); assert.ok(!n.sar().ended);
});

test('an end question nobody heard is asked again', { timeout: 60000 }, async t => {
  const h = await crew(t, fixture.bundle('no_contact')); h.pos = { ...near }; await h.sample(); await h.sample();
  const handler = h.v2.handler; h.v2.handler = null; // die Ansage kam nie an
  await h.press({ action: 'end_search' }); await h.sample(); h.v2.handler = handler;
  assert.equal(await h.ask('Ja.', [call('suche_beenden')]), dialog.say('de').question);
  assert.ok(!h.sar().ended);
});

for (const truth of ['incident', 'no_contact']) test(`no request ever contains the hidden part (${truth}), through search and return leg`, { timeout: 120000 }, async t => {
  const b = fixture.bundle(truth, { aftermath: fixture.AFTERMATH }), h = await crew(t, b);
  h.pos = { ...near }; await h.sample(); await h.sample();
  await h.ask('Ist da überhaupt jemand?', [call('auftrag_ansehen'), call('position_bestimmen')], [say('Das wissen wir nicht.')]);
  await h.ask('Da links.', [call('sichtung_melden', { seite: 'links' })], [say('Drüberfliegen.')]);
  await h.flyTo(TARGET);
  await h.ask('Jetzt genau drüber.', [call('stelle_markieren')], [say('Moment.')]);
  if (truth === 'incident') for (let i = 0; i < 60; i++) await h.sample();
  else { await h.ask('Schluss.', [call('suche_beenden')]); await h.sample(); await h.ask('Ja.', yes(h)); }
  assert.equal(h.state().phase, 'return_leg');
  await h.ask('Gibt es was Neues?', [say('Noch nichts.')]);
  assert.match(h.system(), /Eure Suche ist beendet/); assert.match(h.system(), /noch keine Nachricht/);
  assert.ok(!dialog.TOOLS.some(tool => h.v2.offered(h.v2.requests.length - 1).includes(tool.name)), 'search commands are gone');
  const sent = JSON.stringify([h.v2.requests, h.v2.requestedPlain]), r = b.executionPoiRecipe;
  const facts = r.sarScenario.aftermath.facts, secrets = ['no_contact', '"truth"', r.sarSearchV3.seed, facts.incident.cause, facts.noTarget.resolution, 'sarScenario', 'aftermath', 'exhausted'];
  for (const secret of secrets) assert.ok(!sent.includes(secret), secret);
  if (truth === 'incident') assert.ok(!JSON.stringify(h.v2.requests[0]).includes(r.sarSearchV3.target.label), 'the target stays unnamed before the find');
});

test('news from the ground reach the observer only once released', { timeout: 120000 }, async t => {
  const h = await crew(t, fixture.bundle('incident', { aftermath: fixture.AFTERMATH }));
  h.pos = { lat: 48.295, lon: 8.5, hdg: 0 }; await h.sample(); await h.flyTo(TARGET);
  if (!h.sar().found) await h.press({ action: 'mark_position' });
  for (let i = 0; i < 60 && h.state().phase !== 'return_leg'; i++) await h.sample();
  assert.equal(h.state().phase, 'return_leg');
  const told = () => task.project(h.state().poiTask.sarV3).aftermath?.messages || [];
  await h.flyTo({ lat: 48, lon: 8 }, { until: () => told().length > 0, max: 1500 });
  assert.ok(told().length, 'a message came');
  await h.ask('Hast du was gehört?', [say('Ja, das Bodenteam hat sich gemeldet.')]);
  for (const message of told()) assert.ok(h.system().includes(message.text.de), message.text.de);
});

test('restart: the open sighting and the end question survive, the hearing does not', { timeout: 60000 }, async t => {
  const b = fixture.bundle(), first = await crew(t, b); first.pos = { ...near }; await first.sample(); await first.sample();
  await first.ask('Links!', [call('sichtung_melden', { seite: 'links' })], [say('Flieg drüber.')]);
  const second = await crew(t, b, { directory: first.directory, resume: true, begin: false, base: first.now() + 60000 });
  second.pos = { ...first.pos }; await second.sample(); await second.sample();
  await second.ask('Wo waren wir?', [say('Bei deiner Stelle.')]);
  assert.match(second.system(), /Offene Sichtung/);
  await second.ask('Doch nichts.', [call('stelle_verwerfen')], [say('Gut, gestrichen.')]);
  assert.equal(second.sar().suspect, null);
});

test('English flight: fixed sentences in English', { timeout: 60000 }, async t => {
  const h = await crew(t, fixture.bundle('no_contact'), { language: 'en' }); h.pos = { ...near }; await h.sample(); await h.sample();
  assert.equal(await h.ask("Let's stop.", [call('suche_beenden')]), dialog.say('en').question);
});

test('pure parts: other missions get nothing, arguments are checked, no secret leaves through read()', () => {
  assert.equal(dialog.read({}, { sarScenario: {} }), null); assert.deepEqual(dialog.situationLines(null), []); assert.deepEqual(dialog.offered(null), []);
  assert.deepEqual(dialog.command('sichtung_melden', { uhrzeit: 10, seite: 'rechts', entfernung_nm: 2 }), { action: 'report_sighting', clock: 10, distanceNm: 2 });
  assert.deepEqual(dialog.command('sichtung_melden', { seite: 'constructor' }), { action: 'report_sighting' });
  assert.deepEqual(dialog.command('richtung_ansagen', { an: false }), { action: 'set_guidance', value: false });
  assert.equal(dialog.command('sektor_waehlen', { sektor: 'toString' }), null);
  assert.equal(dialog.KIND('suche_beenden'), 'act'); assert.equal(dialog.KIND('sprechen'), '');
  const recipe = fixture.bundle().executionPoiRecipe, text = JSON.stringify(dialog.read(null, recipe));
  for (const secret of ['truth', recipe.sarSearchV3.seed, recipe.sarSearchV3.target.label]) assert.ok(!text.includes(secret), secret);
});
