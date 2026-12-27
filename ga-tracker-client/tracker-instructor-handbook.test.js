'use strict';
// Fachwissen des Fluglehrers (docs/Training Fluglehrer Plan.md §7d): Datenbestand, Suche und Weg über den Antwortzug.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib');
const handbook = require('./tracker-instructor-handbook.js');
const {fly, LEVEL, at} = require('./tracker-mission-training-flight-fixture.js');
const {createIntercomV2, call, say} = require('./tracker-mission-pax-turn-fixture.js');
const QUESTIONS = require('./instructor-handbook-questions.json');
const data = JSON.parse(zlib.gunzipSync(fs.readFileSync(handbook.FILE)).toString('utf8'));

test('data: every chapter present, sections readable, no third-party passages, no captions', () => {
  for (const book of data.books) assert.deepEqual(book.chapters, Object.fromEntries(Object.entries(handbook.CHAPTERS[book.id]).map(([key, title]) => [key, title])), book.id);
  for (const id of ['PHAK', 'AFH']) for (const number of Object.keys(handbook.CHAPTERS[id])) {
    const chars = data.sections.filter(section => section.id.startsWith(`${id}-${number}.`)).reduce((sum, section) => sum + section.text.length, 0);
    assert.ok(chars > 12000, `${id}-${number} ${chars}`);
  }
  assert.equal(new Set(data.sections.map(section => section.id)).size, data.sections.length);
  for (const section of data.sections) {
    assert.match(section.page, new RegExp(`^${section.id.split('.')[0].split('-')[1]}-\\d+$`), section.id);
    assert.ok(section.title && section.text.length > 100 && section.text.length <= 6000, `${section.id} ${section.text.length}`);
    assert.doesNotMatch(section.text, /\uFFFC|Boldmethod|Abaris|Veillette|©/, section.id);
  }
  // Laut Danksagung mit Inhalten Dritter: diese Abschnitte sind nicht enthalten (AFH erklärt den Bodeneffekt selbst).
  assert.ok(!data.sections.some(section => section.id.startsWith('PHAK-5.') && /^Ground Effect/.test(section.title)));
  assert.ok(!data.sections.some(section => section.id.startsWith('PHAK-3.') && /Composite/.test(section.title)));
  // Zweispaltige Seite 7-10: linke vor rechter Spalte, ohne zusammengeklebte Wörter.
  assert.match(data.sections.find(section => /Carburetor Heat$/.test(section.title)).text, /periodic checks should be made to detect its presence\. If detected, full carburetor heat/);
});

test('the package ships the data file', () => {
  assert.ok(require('./package.json').pkg.assets.includes(path.basename(handbook.FILE)));
  assert.ok(fs.statSync(handbook.FILE).size < 1024 * 1024);
});

test('twenty typical questions find the expected passage with its source', async () => {
  const book = handbook.createHandbook();
  assert.equal(QUESTIONS.length, 20);
  for (const question of QUESTIONS) {
    const {response} = await book.run({begriffe: question.begriffe, kapitel: question.kapitel});
    assert.ok(response.treffer.some(hit => question.fundstelle.includes(hit.abschnitt)), `${question.id}: ${response.treffer.map(hit => hit.abschnitt)}`);
    for (const hit of response.treffer) assert.match(hit.quelle, /^FAA-Handbuch für Flug(wissen|praxis) \((PHAK|AFH)\), Kapitel \d+ „.+“, ab Seite \d+-\d+$/);
    assert.ok(response.treffer.reduce((sum, hit) => sum + hit.text.length, 0) <= 8500, question.id);
  }
});

test('US rules carry the European caveat, physics does not; a section can be fetched by id', async () => {
  const book = handbook.createHandbook();
  assert.match((await book.run({begriffe: 'Class D airspace', kapitel: 'PHAK-15'})).response.hinweis, /USA.*Europa/);
  const icing = (await book.run({begriffe: 'carburetor icing', kapitel: 'PHAK-7'})).response;
  assert.doesNotMatch(icing.hinweis, /Europa/); assert.match(icing.hinweis, /auf Deutsch/);
  assert.match((await book.run({begriffe: 'carburetor icing'}, {language: 'en'})).response.hinweis, /auf Englisch/);
  const next = icing.weitere_abschnitte[0].abschnitt;
  assert.equal((await book.run({begriffe: 'carburetor icing', abschnitt: next})).response.treffer[0].abschnitt, next);
});

test('nothing found, odd input and a missing or broken file stay honest', async () => {
  const book = handbook.createHandbook();
  assert.ok((await book.run({begriffe: 'Schräglage Quatschwort'})).response.fehler);
  for (const args of [{}, {begriffe: 7}, {begriffe: null, kapitel: {}, abschnitt: 'PHAK-99.1'}]) assert.ok((await book.run(args)).response.fehler);
  assert.equal(handbook.createHandbook({file: '/nicht/da.gz'}).available(), false);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handbook-')), file = path.join(dir, 'x.gz'), logs = [];
  fs.writeFileSync(file, 'kaputt');
  const broken = handbook.createHandbook({file, log: line => logs.push(line)});
  assert.match((await broken.run({begriffe: 'stall'})).response.fehler, /nicht verfügbar/);
  assert.equal(broken.available(), false); assert.equal(logs.length, 1);
  fs.rmSync(dir, {recursive: true});
});

async function lesson(t, {language = 'de', turn = {}, ...options} = {}) {
  let clock = () => 1e6;
  const v2 = createIntercomV2({language, turnOptions: {now: () => clock(), trainingWait: 1, submitTraining: () => ({ok: true}), ...turn}});
  const f = await fly(t, {...options, runtime: {missionIntercom: 'v2'}, onVoice: request => (v2.handler && request.effect.payload?.kind === 'pax_query' ? v2.handler.dispatch(request) : {ok: true, status: 'completed'}),
    onRuntime: ({manager, runtime, now}) => { clock = now; v2.attach({manager, runtime}); }});
  return {...f, v2, async ask(text, ...steps) {
    v2.script.push(...steps);
    v2.turn.observe({...LEVEL, lat: 48.1, lon: 8.2, traffic: () => ({contacts: [], alerting: []}), observedAt: clock()});
    await f.h.intent('pax_free_question', {text, spoken: true, capturedAt: clock()});
    await v2.settled(); assert.equal(v2.script.length, 0, 'model steps left');
    return v2.answers().at(-1)?.answer;
  }};
}

test('in the lesson the instructor looks it up and answers; before, during and after the exercises', async t => {
  const f = await lesson(t);
  const lookup = [call(handbook.NAME, {begriffe: 'carburetor icing', kapitel: 'PHAK-7'})];
  const answer = 'Der verdunstende Kraftstoff kühlt die Luft im Vergaser ab, steht im FAA-Handbuch für Flugwissen.';
  assert.equal(await f.ask('Wie entsteht Vergaservereisung?', lookup, [say(answer)]), answer);
  assert.match(JSON.stringify(f.v2.requests[1].contents.at(-1)), /PHAK-7\.\d+/);
  assert.ok(f.v2.offered(0).includes(handbook.NAME)); assert.match(f.v2.system(0), /Flughandbuch/);
  await f.leg(0, 0.4); await f.h.intent('training_ready'); await f.h.run(3, {...LEVEL, ...at(0.4)});
  const progress = JSON.stringify(f.training().progress);
  await f.ask('Und warum hilft die Vorwärmung?', lookup, [say(answer)]);
  assert.equal(JSON.stringify(f.training().progress), progress, 'a question changes nothing in the lesson');
  await f.h.intent('training_end'); await f.h.run(2, {...LEVEL, ...at(0.4)});
  await f.ask('Noch eine Frage zum Vergaser.', lookup, [say(answer)]);
  assert.ok(f.v2.offered(f.v2.requests.length - 1).includes(handbook.NAME));
  assert.ok(f.v2.logs.some(line => /^INSTRUCTOR_HANDBOOK sections=PHAK-7\./.test(line)));
});

test('English lesson asks for an English answer; without the file the tool and its rule are missing', async t => {
  const f = await lesson(t, {language: 'en'});
  await f.ask('What is carburetor icing?', [call(handbook.NAME, {begriffe: 'carburetor icing'})], [say('Ice in the carburetor.')]);
  assert.match(JSON.stringify(f.v2.requests[1].contents.at(-1)), /auf Englisch/);
  const without = await lesson(t, {turn: {handbook: {available: () => false}}});
  await without.ask('Was ist Vergaservereisung?', [say('Eis im Vergaser.')]);
  assert.ok(!without.v2.offered(0).includes(handbook.NAME)); assert.doesNotMatch(without.v2.system(0), new RegExp(handbook.NAME));
});
