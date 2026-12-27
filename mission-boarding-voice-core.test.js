'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const core = require('./mission-boarding-voice-core.js');

test('boarding preparation keeps the App pickup suppression and cargo-only path', () => {
  assert.deepEqual(core.derivePreparationPolicy({
    contract: { bush: { targetMode: 'strip_then_return', pickupKind: 'passenger' } },
    hasPassenger: true
  }), { prepare: false, reason: 'outbound_pickup_boarding_suppressed' });
  assert.deepEqual(core.derivePreparationPolicy({ hasCargoContext: true }), { prepare: true, reason: null });
  assert.deepEqual(core.derivePreparationPolicy({}), { prepare: false, reason: 'boarding_voice_context_missing' });
});

test('boarding fallback is deterministic and keeps cargo-only loadmaster wording', () => {
  const facts = {
    missionSeed: 'mission-a',
    paxText: '1 PAX',
    cargoText: 'Kameratasche (12 lbs)',
    targetName: 'Freiburg',
    hasPaxMission: true,
    speaker: { name: 'Mara', role: 'Fotografin', gender: 'female' },
    requiredItems: ['Kameratasche (12 lbs)']
  };
  assert.equal(core.buildBoardingText(facts), core.buildBoardingText(facts));
  assert.match(core.buildBoardingText(facts), /Mara|wir sind/);
  assert.doesNotMatch(core.buildBoardingText(facts), /12 lbs/);
  assert.equal(core.buildBoardingText({
    cargoOnly: true,
    cargoText: 'Medikamente',
    requiredItems: ['Kühlbox'],
    destination: 'EDTL'
  }), 'Moin. Wir laden heute Kühlbox fuer EDTL. Bitte sauber sichern und am Ziel erst nach vollem Stillstand zur Uebergabe freigeben.');
});

test('training output validator uses the exact App fallback rules', () => {
  const fallbackText = 'Hallo, ich bin dein Instruktor. Heute fliegen wir zwei Uebungen.';
  assert.equal(core.finalizeBoardingText({
    taskDomain: 'training',
    generatedText: 'Verstanden, ich werde keine Markdown-Formatierung nutzen.',
    fallbackText
  }), fallbackText);
  assert.equal(core.finalizeBoardingText({
    taskDomain: 'training',
    generatedText: 'Die erste Übung beginnt erst nach der Freigabe.',
    fallbackText
  }), 'Die erste Übung beginnt erst nach der Freigabe.');
  assert.equal(core.finalizeBoardingText({
    taskDomain: 'charter',
    generatedText: 'Hallo — wir sind bereit... ',
    fallbackText
  }), 'Hallo, wir sind bereit.');
});

test('speaker voice rotation matches the App pools deterministically', () => {
  const speaker = { name: 'Mara', role: 'Fotografin', gender: 'female', roleProfile: 'reporter', taskDomain: 'reporter' };
  const gemini = core.voiceCandidates('gemini', speaker);
  assert.ok(core.isLibraryVoice(gemini[0]));
  assert.deepEqual(new Set(gemini.slice(1)), new Set(['Kore', 'Leda', 'Aoede']));
  assert.deepEqual(core.voiceCandidates('gemini', speaker), gemini);
});

test('boarding cue selection uses the App candidate order and exact mission seed recipe', () => {
  const variantSeed = core.boardingCueVariantSeed('boarding_pax', 'boarding:mission-a');
  assert.equal(variantSeed, 'cue-variant-boarding_pax:mission-a|boarding:mission-a|boarding-cue|boarding_pax');
  assert.deepEqual(core.audioCueCandidateNames('boarding_pax').filter(name => [
    'boarding_pax.mp3',
    'boarding_pax1.mp3',
    'boarding_pax2.mp3'
  ].includes(name)), ['boarding_pax.mp3', 'boarding_pax1.mp3', 'boarding_pax2.mp3']);
  const selected = core.selectAudioCueAsset({ id: 'boarding_pax', variantSeed }, [
    'boarding_pax.mp3',
    'boarding_pax1.mp3',
    'boarding_pax2.mp3'
  ]);
  assert.equal(selected, [
    'boarding_pax.mp3',
    'boarding_pax1.mp3',
    'boarding_pax2.mp3'
  ][core.stableHash(variantSeed) % 3]);
});

test('voice recipe round-trips without public credentials', () => {
  const recipe = core.createRecipe({
    missionId: 'mission-a',
    hasPassenger: true,
    prompt: 'Sprich kurz zum Piloten.',
    fallbackText: 'Willkommen an Bord.',
    speaker: { name: 'Mara', gender: 'female' },
    taskDomain: 'charter',
    cueId: 'boarding_pax',
    missionAudioKey: 'boarding:mission-a'
  });
  assert.equal(recipe.enabled, true);
  assert.equal(recipe.cue.id, 'boarding_pax');
  assert.deepEqual(core.normalizeRecipe(recipe), recipe);
  assert.doesNotMatch(JSON.stringify(recipe), /api.?key/i);
});

test('text models: new recipes name Gemini only; a list stored by an earlier version stays as it was (job fingerprint)', () => {
  assert.deepEqual(Object.keys(core.normalizeTextModels({})), ['gemini']);
  assert.deepEqual(core.normalizeTextModels({ gemini: ['a'], openai: ['gpt-5.4-nano'] }), { gemini: ['a'], openai: ['gpt-5.4-nano'] });
});

test('library voice: fixed per person, only for 3.8 Flash TTS, spread over the whole pool', () => {
  const speaker = { name: 'Mara', role: 'Fotografin', gender: 'female', roleProfile: 'reporter', taskDomain: 'reporter' };
  const first = core.libraryVoice(speaker);
  assert.match(first, /^de-de-/);
  assert.equal(core.libraryVoice({ ...speaker }), first);
  // Rueckflug: gleiche Identitaet ergibt dieselbe Stimme.
  const back = { name: 'Mara', role: 'Heimreise', gender: 'female', taskDomain: 'private_return', voiceIdentity: 'Mara|Fotografin|reporter|reporter' };
  assert.equal(core.libraryVoice(back), first);
  // Aeltere TTS-Modelle bekommen nur Standardstimmen, auch wenn die Bibliotheksstimme ausdruecklich kam.
  const old = core.voiceCandidates('gemini', speaker, first, { model: 'gemini-3.1-flash-tts-preview' });
  assert.ok(old.length && old.every(v => !core.isLibraryVoice(v)));
  assert.equal(core.voiceCandidates('gemini', speaker, '', { model: core.LIBRARY_TTS_MODEL })[0], first);
  // Geschlecht und Sprache passen.
  const maleEn = core.libraryVoice({ name: 'Tom', gender: 'male' }, 'en');
  assert.ok(core.VOICE_LIBRARY.en.includes(`${maleEn}|m|${core.VOICE_LIBRARY.en.find(e => e.startsWith(maleEn + '|')).split('|')[2]}`));
  // Alter (falls geliefert) grenzt auf aehnlich alte Stimmen ein.
  const ageOf = id => Number(core.VOICE_LIBRARY.de.find(e => e.startsWith(id + '|')).split('|')[2]);
  for (let i = 0; i < 40; i += 1) assert.ok(Math.abs(ageOf(core.libraryVoice({ name: 'P' + i, gender: 'female', age: 63 })) - 63) <= 25);
  // Ohne Rollendeutung streut der Hash ueber viele Stimmen statt immer dieselben wenigen.
  const used = new Set();
  for (let i = 0; i < 400; i += 1) used.add(core.libraryVoice({ name: 'Person ' + i, role: 'Rolle ' + (i % 7), gender: i % 2 ? 'male' : 'female' }));
  const deCount = core.VOICE_LIBRARY.de.length;
  assert.ok(used.size >= deCount - 3, `${used.size} von ${deCount} Stimmen genutzt`);
});

test('missions with recorded clips (survey, training) keep the standard voices', () => {
  for (const taskDomain of ['mapping_survey', 'training', 'club_training_basic']) {
    const speaker = { name: 'Lena', role: 'Fluglehrerin', gender: 'female', taskDomain };
    assert.equal(core.libraryVoice(speaker), '');
    assert.ok(core.voiceCandidates('gemini', speaker).every(v => !core.isLibraryVoice(v)));
  }
});
