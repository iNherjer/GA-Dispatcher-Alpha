'use strict';
// Gespräch mit dem Fluglehrer (docs/Training Fluglehrer Plan.md §4/§5): Lagebild und Sprachbefehle über den ganzen Weg:
// Frage → Antwortzug → Cockpit-Zugangsliste → Missionslaufzeit. Nur Gemini und die Sprachausgabe sind Attrappen.
const test = require('node:test');
const assert = require('node:assert/strict');
const {fly, LEVEL, at} = require('./tracker-mission-training-flight-fixture.js');
const {createIntercomV2, call, say, RESERVE} = require('./tracker-mission-pax-turn-fixture.js');
const {createTrackerCockpitControl} = require('./tracker-cockpit-control-core.js');
const dialog = require('./tracker-mission-training-dialog.js');

async function lesson(t, {language = 'de', ...options} = {}) {
  const intents = [];
  let clock = () => 1e6, live = null, control = null, before = null;
  const v2 = createIntercomV2({language, turnOptions: {now: () => clock(), trainingWait: 1, submitTraining: request => {
    intents.push(request); if (before) { const hook = before; before = null; hook(request); }
    return control.submitTrustedIntent({...request, deferEffects: true}, {clientId: 'mission-instructor', role: 'web', appVersion: 'desktop', capabilities: ['mission.intent.v1']});
  }}});
  const f = await fly(t, {...options, runtime: {missionIntercom: 'v2'}, onVoice: request => (v2.handler && request.effect.payload?.kind === 'pax_query' ? v2.handler.dispatch(request) : {ok: true, status: 'completed'}),
    onRuntime: ({manager, runtime, now}) => {
      clock = now; live = runtime;
      control = createTrackerCockpitControl({getMissionRun: () => manager.getActiveRun(), executeIntent: request => runtime.executeIntent(request), getExecutionAuthority: () => 'tracker'});
      v2.attach({manager, runtime});
    }});
  // Eine Äußerung des Schülers mit den Werkzeugschritten des Modells; Ergebnis: der gesprochene Satz.
  async function ask(text, ...steps) {
    v2.script.push(...steps);
    v2.turn.observe({...LEVEL, lat: 48.1, lon: 8.2, traffic: () => ({contacts: [], alerting: []}), observedAt: clock()});
    await f.h.intent('pax_free_question', {text, spoken: true, capturedAt: clock()});
    await v2.settled();
    assert.equal(v2.script.length, 0, 'model steps left');
    return v2.answers().at(-1)?.answer;
  }
  const exercises = () => f.said().filter(line => /Als Nächstes beginnen wir|Die nächste Übung|Gut, beginne|Gut, halte|abgebrochen/.test(line));
  return {...f, v2, intents, ask, exercises, conflictOnce: hook => { before = hook; }, runtime: () => live,
    step: (seconds, patch = {}) => f.h.run(seconds, {...LEVEL, ...at(0.4), ...patch})};
}
const active = f => f.training().checkpoint.procedureState.activeState.active;

test('the instructor knows the lesson and starts the announced exercise with exactly one sentence', async t => {
  const f = await lesson(t); await f.leg(0, 0.4); await f.step(4);
  const before = f.said().length;
  const answer = await f.ask('Okay, wir können die Übung starten.', [call('uebung_starten')]);
  assert.match(answer, /^Gut, beginne jetzt mit der Kursumkehr/);
  assert.ok(active(f)); assert.equal(f.said().length, before, 'no second announcement');
  assert.equal(f.intents.length, 1); assert.equal(f.intents[0].payload.spoken, true);
  const system = f.v2.system();
  assert.match(system, /^Du bist Fluglehrer/); assert.doesNotMatch(system, /Du bist Passagier in einem|versprich keine Aenderungen/);
  assert.match(system, /TRAININGSSTAND/); assert.match(system, /Angesagt, noch nicht gestartet: Kursumkehr/);
  assert.match(system, /Zielhöhe also 3000 Fuß/); assert.match(system, /30 Grad Querneigung/); assert.match(system, /Startbereit/);
  assert.match(system, /Deine letzten Ansagen.*Als Nächstes beginnen wir/);
  for (const tool of dialog.TOOLS) assert.ok(f.v2.offered().includes(tool.name), tool.name);
  // Während der Übung: Fortschritt im Lagebild, ein zweites „bereit“ startet nichts.
  await f.step(1); for (let hdg = 10; hdg <= 60; hdg += 10) await f.step(1, {hdg, bankDeg: -30});
  assert.match(await f.ask('Ich bin bereit.', [call('uebung_starten')]), /schon mitten in der Übung/);
  assert.match(f.v2.system(1), /Läuft gerade: Kursumkehr/); assert.match(f.v2.system(1), /von 180 Grad gedreht/);
  assert.equal(f.intents.length, 1);
});

test('refusals name the real reason and change nothing', async t => {
  const f = await lesson(t);
  assert.match(await f.ask('Los, Übung starten.', [call('uebung_starten')]), /erst im Flug/);
  assert.match(f.v2.system(), /^Du bist Fluglehrer[\s\S]*hat noch nicht begonnen/);
  await f.leg(0, 0.1); assert.match(await f.ask('Los.', [call('uebung_starten')]), /zu nah am Startplatz: [\d.]+ von 5 Meilen/);
  await f.leg(0.1, 0.4); await f.step(4);
  await f.step(1, {bankDeg: -25}); assert.match(await f.ask('Los.', [call('uebung_starten')]), /Flügel waagerecht/);
  await f.step(1, {vsFpm: 900}); assert.match(await f.ask('Los.', [call('uebung_starten')]), /steigst oder sinkst/);
  await f.step(1, {aglFt: 400}); assert.match(await f.ask('Los.', [call('uebung_starten')]), /mehr Höhe: mindestens \d+ Fuß über Grund, jetzt sind es 400/);
  await f.step(1); assert.match(await f.ask('Stopp.', [call('uebung_abbrechen')]), /Gerade läuft keine Übung/);
  assert.match(await f.ask('Noch mal.', [call('uebung_wiederholen')]), /noch keine Übung geflogen/);
  assert.match(await f.ask('Die zweite noch mal.', [call('uebung_wiederholen', {nummer: 2})]), /noch keine Übung geflogen/);
  assert.equal(f.intents.length, 0); assert.equal(active(f), null);
});

test('abort, start over, repeat, extra exercise and repeated instruction by voice', async t => {
  const f = await lesson(t); await f.leg(0, 0.4); await f.step(4);
  assert.match(await f.ask('Sag das noch mal.', [call('anweisung_wiederholen')]), /Als Nächstes beginnen wir mit der Kursumkehr/);
  await f.ask('Los.', [call('uebung_starten')]); await f.step(2);
  const before = f.said().length;
  assert.match(await f.ask('Okay, lass uns die Übung abbrechen.', [call('uebung_abbrechen')]), /^Übung abgebrochen\./);
  assert.equal(active(f), null); assert.equal(f.said().length, before);
  await f.step(12); await f.ask('Los.', [call('uebung_starten')]); await f.step(2); assert.ok(active(f));
  assert.match(await f.ask('Von vorn.', [call('uebung_neu_starten')]), /abgebrochen/); assert.equal(f.intents.at(-1).payload.restart, true);
  await f.step(12); await f.turn(0.4); assert.equal(f.training().progress.requiredComplete, true);
  await f.step(3, {hdg: 180});
  assert.match(await f.ask('Die erste noch einmal.', [call('uebung_wiederholen', {nummer: 1})]), /Übung noch einmal/);
  assert.equal(f.intents.at(-1).payload.exerciseId, 'turn1'); assert.equal(f.training().progress.repeating, true);
  assert.match(await f.ask('Doch nicht.', [call('uebung_abbrechen')]), /Wiederholung beendet/);
  assert.equal(f.training().progress.repeating, false);
  assert.match(await f.ask('Gibt es noch eine Übung?', [call('zusatzuebung')]), /\S/);
  assert.equal(f.training().progress.optionalRequested, true);
});

test('ending asks first; only a yes to that question ends the training', async t => {
  const f = await lesson(t); await f.leg(0, 0.4); await f.step(4);
  assert.match(await f.ask('Ich will langsam zurück.', [say('Klar, dann nimm Kurs auf den Platz.')]), /Kurs auf den Platz/);
  assert.equal(f.training().progress.ended, false);
  // Ein Ja ohne offene Frage hat kein Werkzeug.
  await f.ask('Ja.', [call('bestaetigen', {id: 'v1'})], [say('Was meinst du?')]); assert.equal(f.training().progress.ended, false);
  assert.equal(await f.ask('Lass uns das Training beenden.', [call('training_beenden')]), 'Soll ich das Training für diesen Flug beenden?');
  assert.equal(f.training().progress.ended, false); assert.equal(f.v2.turn.awaitingReply(), true);
  await f.step(1);
  const id = /Offener Vorschlag (\S+),/; let system = '';
  const answer = await f.ask('Ja.', body => { system = JSON.stringify(body); return f.v2.json([call('bestaetigen', {id: system.match(id)[1]})]); });
  assert.match(answer, /wir beenden das Training/); assert.equal(f.training().progress.ended, true);
  const before = f.said().length; await f.step(60);
  assert.equal(f.said().length, before, f.said().slice(before).join('\n'));
  await f.ask('Und jetzt?', [say('Jetzt fliegen wir heim.')]);
  assert.ok(!dialog.TOOLS.some(tool => f.v2.offered(f.v2.requests.length - 1).includes(tool.name)));
  assert.match(f.v2.system(f.v2.requests.length - 1), /hat das Training für diesen Flug beendet/);
});

test('a moving mission revision only costs a retry, a changed situation is refused honestly', async t => {
  const f = await lesson(t); await f.leg(0, 0.4); await f.step(4);
  f.conflictOnce(request => { request.expectedRevision -= 1; });
  assert.match(await f.ask('Los.', [call('uebung_starten')]), /^Gut, beginne/); assert.equal(f.intents.length, 2);
  const result = await dialog.perform('uebung_abbrechen', {}, {read: () => dialog.read(f.state()), waitMs: 1, submit: async () => ({ok: false, error: 'mission_intent_failed'})});
  assert.equal(result.ok, false); assert.match(result.speak, /nicht geklappt/);
});

test('ending works during an exercise, with a repeat lined up, below the minimum height and paused', async t => {
  const cases = {
    running: async f => { await f.h.intent('training_ready'); await f.step(2); assert.ok(active(f)); },
    repeat: async f => { await f.turn(0.4); await f.step(3, {hdg: 180}); await f.h.intent('training_repeat_exercise', {exerciseId: 'turn1'}); },
    low: async f => { await f.step(4, {aglFt: 300}); },
    paused: async f => { await f.step(3, {simPaused: true}); assert.equal(f.state().poiTask.suspendedAt !== null, true); }
  };
  for (const [name, prepare] of Object.entries(cases)) await t.test(name, async t => {
    const f = await fly(t); await f.leg(0, 0.4); await f.h.run(4, {...LEVEL, ...at(0.4)});
    await prepare({...f, step: (seconds, patch = {}) => f.h.run(seconds, {...LEVEL, ...at(0.4), ...patch})});
    const grades = f.training().progress.exercises.map(row => row.grade);
    assert.ok(f.h.manager.getExecutionSnapshot().view.allowedActions.includes('training_end'));
    await f.h.intent('training_end');
    assert.match(f.said().at(-1), /beenden das Training/);
    const progress = f.training().progress;
    assert.equal(progress.ended, true); assert.equal(progress.repeating, false); 
    // Die laufende Übung zählt wie abgebrochen, alles andere behält seine Note.
    assert.deepEqual(progress.exercises.map(row => row.grade), name === 'running' ? ['invalid', null] : grades);
    assert.equal(f.training().guidance.canEnd, false);
    const before = f.said().length;
    await f.leg(0.4, 0.05); await f.land();
    assert.ok(!f.said().slice(before).some(text => /Übung|mehr Höhe/.test(text)), f.said().slice(before).join('\n'));
    assert.ok(!f.h.manager.getExecutionSnapshot().view.allowedActions.some(action => /^training_/.test(action)));
    const result = await f.finish();
    assert.equal(result.dynamic.missionFailed, false); assert.equal(result.final.poiOutcome.failed, false);
    assert.match(result.dynamic.record.landingHint, /Die Landung war/);
    if (name === 'repeat') assert.match(result.farewell.prompt, /Note gut/);
  });
});

test('an ended training stays ended after a tracker restart', async t => {
  const f = await fly(t); await f.leg(0, 0.4); await f.turn(0.4); await f.h.intent('training_end');
  await f.h.restart(); await f.leg(0.4, 0.05);
  const progress = f.training().progress;
  assert.equal(progress.ended, true); assert.equal(progress.exercises[0].grade, 'good'); assert.equal(f.training().guidance.canEnd, false);
  assert.ok(!f.h.manager.getExecutionSnapshot().view.allowedActions.some(action => /^training_/.test(action)));
  assert.match(f.said().at(-1), /beenden das Training/);
});

test('the height reminder comes at most twice per exercise and never on approach', async t => {
  const f = await fly(t), reminders = () => f.said().filter(text => /noch mehr Höhe/.test(text)).length;
  await f.leg(0, 0.4); await f.turn(0.4); await f.h.run(3, {...LEVEL, ...at(0.4), hdg: 180, aglFt: 300});
  await f.h.intent('training_repeat_exercise', {exerciseId: 'turn1'});
  await f.h.run(240, {...LEVEL, ...at(0.4), hdg: 180, aglFt: 300});
  assert.equal(reminders(), 2, f.said().join('\n'));
  assert.equal(f.training().guidance.canAbort, true); assert.ok(f.h.manager.getExecutionSnapshot().view.allowedActions.includes('training_abort'));
  const near = await fly(t); await near.leg(0, 0.4); await near.turn(0.4); await near.leg(0.4, 0.02, 30);
  assert.ok(near.said().some(text => /Landung vor/.test(text)));
  await near.h.run(5, {...LEVEL, ...at(0.02), aglFt: 300}); await near.h.intent('training_repeat_exercise', {exerciseId: 'turn1'});
  await near.h.run(90, {...LEVEL, ...at(0.02), aglFt: 300});
  assert.equal(near.said().filter(text => /noch mehr Höhe/.test(text)).length, 0, near.said().join('\n'));
});

test('English lessons speak English sentences', async t => {
  const f = await lesson(t, {language: 'en'}); await f.leg(0, 0.4); await f.step(4);
  assert.match(await f.ask('Abort.', [call('uebung_abbrechen')]), /no exercise running/);
  assert.match(await f.ask('Let us start.', [call('uebung_starten')]), /^Good, now begin the course reversal/);
  assert.equal(await f.ask('End the training.', [call('training_beenden')]), 'Shall I end the training for this flight?');
});

test('stored airport trainings take the same commands and can be ended', async t => {
  const {seal, flight} = require('./tracker-mission-landing-fixture.js');
  const b = require('./tracker-mission-apt-training-fixture.js').bundle(), h = await flight(t, seal(b), {start: false});
  await h.run(1, {lat: 48, lon: 8, altFt: 2000, onGround: true, gsKts: 0});
  for (const [name, payload] of [['prepare_mission'], ['start_boarding'], ['set_manifest_item', {itemId: 'camera', action: 'load'}], ['sign_manifest'], ['confirm_load'], ['start_mission']]) await h.intent(name, payload);
  const view = () => h.manager.getExecutionSnapshot().view.allowedActions, state = () => h.manager.getExecutionSnapshot().state;
  assert.ok(!view().includes('training_end'), 'not before the flight');
  for (let i = 1; i <= 14; i++) await h.run(1, {...LEVEL, lat: 48 + 0.014 * i, lon: 8 + 0.014 * i});
  await h.run(4, {...LEVEL, lat: 48.196, lon: 8.196});
  const t1 = dialog.read(state()); assert.ok(t1.live); assert.equal(dialog.refusal(t1, 'uebung_starten'), null, JSON.stringify(dialog.missing(t1)));
  assert.match(dialog.situationLines(t1).join('\n'), /Startbereit/);
  await h.intent('training_ready'); await h.run(2, {...LEVEL, lat: 48.196, lon: 8.196}); assert.ok(dialog.read(state()).active);
  await h.intent('training_end'); assert.equal(state().trainingTask.state.progress.ended, true);
  assert.equal(dialog.refusal(dialog.read(state()), 'uebung_starten').key, 'over');
  assert.ok(!view().some(action => /^training_/.test(action)));
});

test('model down during an exercise: the reserve steers nothing, the exercise goes on, afterwards everything works again', async t => {
  const f = await lesson(t); await f.leg(0, 0.4); await f.step(4);
  await f.ask('Bereit.', [call('uebung_starten')]);
  assert.ok(active(f)); const sent = f.intents.length;
  const down = () => ({ok: false, status: 503, json: async () => ({})});
  assert.equal(await f.ask('Brich die Übung bitte ab.', down, down), RESERVE.de);
  assert.equal(f.v2.requestedPlain.length, 0);
  assert.equal(f.intents.length, sent, 'no command to the lesson'); assert.ok(active(f), 'the exercise is still running');
  await f.step(2);
  await f.ask('Brich die Übung bitte ab.', [call('uebung_abbrechen')]);
  assert.equal(f.intents.length, sent + 1); assert.ok(!active(f));
});

test('other missions get neither situation nor tools', () => {
  assert.equal(dialog.read({flags: {active: true}, poiTask: {}}), null);
  assert.deepEqual(dialog.situationLines(null), []);
});

test('the pilot can name another exercise; it is lined up, not started', async t => {
  const f = await lesson(t, {exercises: [{id: 'turn', type: 'turn_180', targetBankDeg: 30, stableSec: 1}, {id: 'climb', type: 'altitude_step_hold', altitudeStepFt: 500, direction: 'climb'}], required: 2});
  await f.leg(0, 0.4); await f.step(4);
  const answer = await f.ask('Ich möchte lieber den Höhenwechsel fliegen.', [call('uebung_waehlen', {nummer: 2})]);
  assert.equal(answer, 'In Ordnung, dann diese Übung.');
  const state = f.training().checkpoint.procedureState.activeState;
  assert.equal(state.exercises[state.activeIndex].id, 'climb'); assert.equal(active(f), null);
  assert.equal(f.intents.at(-1).payload.exerciseId, 'climb');
});

test('with a repeat lined up, another flown exercise replaces it and only the lined up one is reported as next', async t => {
  const list = ['one', 'two', 'three'].map(id => ({id, type: 'turn_180', targetBankDeg: 30, stableSec: 1}));
  const f = await lesson(t, {exercises: list, required: 3});
  await f.leg(0, 0.4); await f.turn(0.4); await f.step(12, {hdg: 180}); await f.turn(0.4, {}, true); await f.step(12);
  const state = () => f.training().checkpoint.procedureState.activeState, next = () => state().exercises[state().activeIndex].id;
  assert.equal(next(), 'three');
  await f.ask('Die erste noch einmal.', [call('uebung_wiederholen', {nummer: 1})]);
  assert.equal(next(), 'one');
  assert.equal(await f.ask('Ich will die erste.', [call('uebung_waehlen', {nummer: 1})]), 'Die Übung ist schon als Nächstes dran.');
  assert.equal(next(), 'one');
  assert.equal(await f.ask('Lieber die zweite.', [call('uebung_waehlen', {nummer: 2})]), 'In Ordnung, dann diese Übung.');
  assert.equal(next(), 'two');
  await f.ask('Doch die erste noch einmal.', [call('uebung_wiederholen', {nummer: 1})]);
  assert.equal(next(), 'one');
  assert.equal(state().exercises[state().repeat.index].id, 'three', 'the plan continues where it was');
  await f.ask('Dann eben die dritte.', [call('uebung_waehlen', {nummer: 3})]);
  assert.equal(next(), 'three'); assert.equal(state().repeat, null);
});

test('after the required exercises a redirected repeat can be started', async t => {
  const list = ['one', 'two', 'three'].map(id => ({id, type: 'turn_180', targetBankDeg: 30, stableSec: 1}));
  const f = await lesson(t, {exercises: list, required: 2});
  await f.leg(0, 0.4); await f.turn(0.4); await f.step(12, {hdg: 180}); await f.turn(0.4, {}, true); await f.step(12);
  await f.ask('Die erste noch einmal.', [call('uebung_wiederholen', {nummer: 1})]);
  await f.ask('Lieber die zweite.', [call('uebung_waehlen', {nummer: 2})]);
  await f.step(14);
  assert.match(await f.ask('Los geht es.', [call('uebung_starten')]), /^Gut, beginne jetzt/);
  assert.ok(active(f));
  assert.equal(f.training().checkpoint.procedureState.activeState.exercises[1].attempts, 2);
});
