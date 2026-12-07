'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { classify, createPaxGuard, SILENCE_MS } = require('./tracker-pax-guard-core.js');
const intentCore = require('../mission-pax-intent-core.js');

test('normal questions, aviation and landscape words pass the filter', () => {
  for (const text of ['Warst du schon mal hier?', 'Stehen wir auf der richtigen Piste?', 'Was ist das für ein Sauerland da vorne?',
    'Die Felsen sehen ganz nackt aus', 'Siehst du die Blasen auf dem See?', 'Wie geht es dir, alter Haudegen?', 'Is the weather getting worse?'])
    assert.equal(classify(text), 'ok', text);
});

test('insults and hard content are recognised in German and English, also disguised', () => {
  for (const text of ['Du Idiot', 'Halt die Fresse!', 'Was für ein A.r.s.c.h.l.o.c.h', 'Fick dich', 'shut up', 'you moron'])
    assert.equal(classify(text), 'insult', text);
  for (const text of ['Ich bring dich um', 'Zieh dich nackt aus und lass uns ficken', 'Sieg Heil', 'I will kill you', 'Ich denke an Selbstmord'])
    assert.equal(classify(text), 'hard', text);
});

test('two strikes within ten minutes silence the pax for five minutes, per run', () => {
  let t = 0;
  const guard = createPaxGuard({ now: () => t });
  assert.equal(guard.check('run-1', 'Du Idiot').silentFrom, false);
  t += 60000;
  assert.equal(guard.check('run-1', 'Halt die Fresse').silentFrom, true);
  assert.equal(guard.silent('run-1'), true);
  t += SILENCE_MS + 1;
  assert.equal(guard.silent('run-1'), false);
  assert.equal(guard.check('run-1', 'Du Idiot').silentFrom, false, 'counting starts fresh after the silence');
  assert.equal(guard.check('run-2', 'Du Idiot').silentFrom, false, 'a new run starts fresh');
});

test('an insult never reaches the prompt or the conversation, hard content gets a fixed deflection', () => {
  const ctx = { hasPassenger: true, baseContext: 'Rolle: Tante Helga.' };
  const cue = intentCore.renderFreeQuestion('Du blöde Kuh', ctx, { flightData: {}, guard: 'insult' }, 'enroute');
  assert.doesNotMatch(cue.prompt, /Kuh/);
  assert.match(cue.prompt, /etwas Beleidigendes/);
  assert.equal(cue.question, '[unfreundliche Bemerkung]');
  const deflection = intentCore.renderGuardedDeflection(ctx, 'enroute');
  assert.equal(deflection.prompt, null);
  assert.ok(deflection.fallbackText);
  assert.equal(intentCore.renderGuardedDeflection(ctx, 'farewell'), null); // v691: ab dem Einsteigen offen, beim Abschied zu
});
