'use strict';

// Paket T5 Teil 2 (docs/Training Fluglehrer Plan.md §7c): gespeicherte Sofortansagen des Fluglehrers und ihr Vorrang.
// Echter Sprachdienst; nur die Sprachausgabe von Gemini ist eine Attrappe.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createTrackerVoiceService, pcmToWav } = require('./tracker-voice-service.js');
const { createCompanionActivity } = require('./tracker-companion-activity.js');
const phrases = require('./tracker-mission-training-phrases.js');
const speech = require('./tracker-mission-training-speech.js');
const tendency = require('./tracker-mission-training-tendency.js');
const trainingCore = require('../mission-training-core.js').create({}, { now: () => 0 });

const SOON = 'Gleich ausleiten.', NOW = 'Jetzt sauber auf den Zielkurs ausleiten.';
const speaker = { name: 'Lehrer', gender: 'male' };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const until = async (ready, text = 'Bedingung nicht erfüllt') => { for (let i = 0; i < 400 && !ready(); i++) await sleep(3); assert.ok(ready(), text); };
const lines = (...de) => de.map(text => ({ de: text, en: phrases.english(text) }));

function setup(t, { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-instant-')), language = 'de', fail = () => false, hold = null, ...options } = {}) {
  // Der Dienst schreibt seinen Zwischenspeicher kurz nach dem letzten Abruf noch fertig.
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 20 }));
  const h = { dir, logs: [], calls: [], talking: false, skip: 0, get clock() { return Date.now() + h.skip; }, set clock(value) { h.skip = value - Date.now(); } };
  const service = h.service = createTrackerVoiceService({ provider: 'gemini', apiKey: 'k', audioCueDirectory: false, storageFile: path.join(dir, 'cache.json'),
    lineGapMs: 1, lineRetryMs: 1, now: () => h.clock, pilotTalking: () => h.talking, missionLanguage: () => language, log: line => h.logs.push(String(line)),
    fetchRemote: async (url, init) => {
      const body = JSON.parse(init.body), text = body.contents[0].parts.map(part => part.text).join(' ');
      assert.ok(body.generationConfig?.responseModalities, 'nur Sprachausgabe, kein Textabruf');
      h.calls.push(text);
      if (hold) await hold(text);
      if (fail(h.calls.length)) return { ok: false, status: 429, json: async () => ({ error: { message: 'limit' } }) };
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;rate=24000', data: Buffer.alloc(4800, 5).toString('base64') } }] }, finishReason: 'STOP' }] }) };
    }, ...options });
  h.prepare = (list, extra = {}) => service.prepareLines({ lines: list, speaker, ...extra });
  h.ask = (effectId, text, extra = {}) => service.request({ effectId, kind: 'poi', text, speaker, ...extra });
  h.urgent = (effectId, text, extra = {}) => h.ask(effectId, text, { priority: 'urgent', expiresAt: h.clock + phrases.windowMs(text), fixedLine: { de: text, en: phrases.english(text) }, ...extra });
  h.next = (extra = {}) => service.getNextPlayback('pc', extra);
  h.claim = effectId => service.claimPlayback({ effectId, clientId: 'pc' });
  h.renew = effectId => service.renewPlayback({ effectId, clientId: 'pc' });
  // So meldet sich der Desktop-Player, wenn der Tracker die Wiedergabe nicht verlängert.
  h.stopped = effectId => service.releasePlayback({ effectId, clientId: 'pc', retryable: true, deviceSwitch: true, position: { offsetMs: 900 } });
  h.done = effectId => service.releasePlayback({ effectId, clientId: 'pc', completed: true });
  h.stored = () => fs.existsSync(path.join(dir, 'cache.json.fillers')) ? fs.readdirSync(path.join(dir, 'cache.json.fillers')).filter(name => /^line-.*\.json$/.test(name)) : [];
  h.log = pattern => h.logs.filter(line => pattern.test(line));
  return h;
}

// ---- Vorrat ----
test('a prepared line plays at once without any request, also after a tracker restart', async t => {
  const first = setup(t);
  assert.equal(first.prepare(lines(SOON, NOW)), 2);
  await until(() => first.stored().length === 2);
  assert.equal(first.calls.length, 2);
  const h = setup(t, { dir: first.dir });
  assert.equal(h.prepare(lines(SOON, NOW)), 0, 'nichts doppelt');
  h.urgent('a', NOW);
  const job = await h.service.wait('a');
  assert.equal(job.status, 'ready'); assert.equal(job.text, NOW); assert.equal(job.audioAvailable, true);
  assert.equal(h.calls.length, 0);
  assert.equal(h.next().effectId, 'a');
});

test('a missing line takes the old way, is stored and comes from the PC the next time', async t => {
  const h = setup(t);
  h.urgent('a', SOON); assert.equal((await h.service.wait('a')).status, 'ready');
  assert.equal(h.calls.length, 1);
  h.urgent('b', SOON); assert.equal((await h.service.wait('b')).status, 'ready');
  assert.equal(h.calls.length, 1);
});

test('the supply never orders a line twice: not while queued, while it is made, or while it is needed', async t => {
  let release; const gate = new Promise(resolve => { release = resolve; });
  const h = setup(t, { hold: () => gate });
  assert.equal(h.prepare(lines(SOON, NOW, SOON)), 2);
  assert.equal(h.prepare(lines(SOON, NOW)), 0);
  await until(() => h.calls.length === 1);
  assert.equal(h.prepare(lines(SOON)), 0);
  h.urgent('a', SOON);
  await sleep(20); assert.equal(h.calls.length, 1, 'wartet auf die laufende Erzeugung');
  release();
  assert.equal((await h.service.wait('a')).status, 'ready');
  await until(() => h.stored().length === 2);
  assert.equal(h.calls.filter(text => text.includes(SOON)).length, 1);
  assert.equal(h.calls.length, 2);
});

test('the supply lets real announcements go first and makes one line at a time', async t => {
  let open = 0, most = 0, release; const gate = new Promise(resolve => { release = resolve; });
  const h = setup(t, { hold: async text => { if (text.includes('Willkommen')) return gate; if (!Object.keys(phrases.PHRASES).some(line => text.includes(line))) return; most = Math.max(most, ++open); await sleep(5); open--; } });
  h.ask('boarding', 'Willkommen an Bord.', { kind: 'boarding' });
  h.prepare(lines(SOON, NOW, 'Kurs halten.'));
  await sleep(40);
  assert.ok(h.calls.length && h.calls.every(text => text.includes('Willkommen')), 'erst die Einsteigeansage');
  release();
  await until(() => h.stored().length === 3);
  assert.equal(most, 1);
});

test('rate limit: longer and longer pauses, then the supply rests, nothing is lost for later', async t => {
  let limited = true;
  const h = setup(t, { fail: () => limited });
  h.prepare(lines(SOON, NOW));
  for (let i = 0; i < 60; i++) { await sleep(3); h.clock += 1000; }
  assert.equal(h.log(/VOICE_LINE_ERROR/).length, 4);
  const calls = h.calls.length; assert.equal(calls, 4, 'je Versuch ein einziger Abruf');
  await sleep(40); h.clock += 600000; await sleep(20);
  assert.equal(h.calls.length, calls, 'ruht nach vier Fehlern');
  limited = false;
  assert.equal(h.prepare(lines(SOON, NOW)), 2);
  await until(() => { h.clock += 1000; return h.stored().length === 2; });
});

test('the supply stops with the mission and stays silent without a key', async t => {
  const h = setup(t);
  h.prepare(lines(SOON, NOW), { isActive: () => false });
  await sleep(30); assert.equal(h.calls.length, 0);
  const none = setup(t, { provider: 'off', apiKey: '' });
  assert.equal(none.prepare(lines(SOON)), 0);
  assert.equal(none.calls.length, 0);
});

test('own limit: what was unused for longest goes, passenger lines are never pushed out', async t => {
  const h = setup(t, { lineMaxFiles: 3 });
  const store = path.join(h.dir, 'cache.json.fillers');
  fs.mkdirSync(store, { recursive: true });
  for (const end of ['json', 'audio']) fs.writeFileSync(path.join(store, `passagier.${end}`), '{}');
  fs.utimesSync(path.join(store, 'passagier.json'), new Date(1000), new Date(1000));
  h.prepare(lines(SOON, NOW, 'Kurs halten.')); await until(() => h.stored().length === 3);
  const names = h.stored(); names.forEach(name => fs.utimesSync(path.join(store, name), new Date(5000), new Date(5000)));
  // „Gleich ausleiten“ wird benutzt und bleibt deshalb, obwohl es genauso alt ist.
  h.urgent('a', SOON); await h.service.wait('a');
  h.prepare(lines('Flügel waagerecht.')); await until(() => h.log(/VOICE_LINE_PREPARED/).length === 4);
  assert.equal(h.stored().length, 3);
  assert.ok(fs.existsSync(path.join(store, 'passagier.audio')));
  const calls = h.calls.length;
  h.urgent('b', SOON); await h.service.wait('b');
  assert.equal(h.calls.length, calls);
});

test('English mission: English wording, own files, no translation request', async t => {
  const h = setup(t, { language: 'en' });
  h.prepare(lines(NOW)); await until(() => h.stored().length === 1);
  assert.ok(h.calls[0].includes(phrases.english(NOW)));
  h.urgent('a', NOW, { missionScope: { missionId: 'm', runId: 'r', policy: 'run' }, isPlaybackAllowed: () => true });
  assert.equal((await h.service.wait('a')).text, phrases.english(NOW));
  assert.equal(h.calls.length, 1);
});

test('only planned and scheduled exercises are prepared; every line has an English wording', () => {
  const recipe = { requiredCount: 1, exercises: [{ type: 'turn_180' }, { type: 'altitude_step_hold', direction: 'descent' }, { type: 'stall_recovery' }].map(ex => trainingCore.normalizeExercise(ex)) };
  const planned = phrases.forLesson(recipe), later = phrases.forLesson(recipe, 1);
  assert.ok(planned.includes(NOW) && !planned.includes('Jetzt auf der Zielhöhe abfangen.'));
  assert.ok(later.includes(NOW) && later.includes('Jetzt auf der Zielhöhe abfangen.') && !later.includes('Anstellwinkel reduzieren.'));
  assert.equal(later[0], 'Gut, halte jetzt Kurs und Höhe.', 'die angesetzte Übung zuerst');
  assert.equal(new Set(later).size, later.length);
  for (const line of phrases.forLesson({ ...recipe, requiredCount: 3 })) assert.ok(phrases.english(line), line);
  for (const sides of Object.values(tendency.TEXTS)) for (const line of [...sides.plus, ...sides.minus]) assert.ok(phrases.known(line, 'de'), line);
});

// ---- Vorrang ----
async function playing(h, id, extra) { h.ask(id, 'Eine ziemlich lange Antwort auf die Frage.', extra); await h.service.wait(id); assert.equal(h.next().effectId, id); assert.equal(h.claim(id).claimed, true); }

for (const priority of ['reply', 'hint']) test(`an instant line ends a running ${priority}: once, not repeated, reported as not fully heard`, async t => {
  const h = setup(t); h.prepare(lines(NOW)); await until(() => h.stored().length === 1);
  await playing(h, 'answer', { priority, ...(priority === 'reply' ? { reply: true } : {}) });
  assert.equal(h.renew('answer').continued, true);
  const outcome = h.service.waitForPlayback('answer');
  h.urgent('now', NOW); await h.service.wait('now');
  assert.equal(h.renew('answer').continued, false);
  h.stopped('answer');
  const result = await outcome;
  assert.equal(result.status, 'released'); assert.equal(result.job.interrupted, true);
  assert.equal(h.next().effectId, 'now'); assert.equal(h.claim('now').claimed, true); h.done('now');
  assert.equal(h.next(), null, 'die Antwort beginnt nicht von vorn');
});

test('a reminder continues after the instant line', async t => {
  const h = setup(t); h.prepare(lines(NOW)); await until(() => h.stored().length === 1);
  await playing(h, 'reminder', { priority: 'reminder' });
  h.urgent('now', NOW); await h.service.wait('now');
  assert.equal(h.renew('reminder').continued, false); h.stopped('reminder');
  assert.equal(h.next().effectId, 'now'); h.claim('now'); h.done('now');
  assert.equal(h.next().effectId, 'reminder');
});

for (const [name, extra] of [['mission announcement', { kind: 'farewell' }], ['result', { priority: 'result' }]]) test(`a running ${name} is never cut off, the instant line follows`, async t => {
  const h = setup(t); h.prepare(lines(NOW)); await until(() => h.stored().length === 1);
  await playing(h, 'long', extra);
  h.urgent('now', NOW); await h.service.wait('now');
  assert.equal(h.renew('long').continued, true);
  h.done('long');
  assert.equal(h.next().effectId, 'now');
});

test('waiting: instant line, result and mission announcement, answer, reminder, hint; nobody is lost', async t => {
  const h = setup(t);
  for (const [id, extra] of [['hint', { priority: 'hint' }], ['reminder', { priority: 'reminder' }], ['reply', { priority: 'reply', reply: true }], ['farewell', { kind: 'farewell' }], ['result', { priority: 'result' }]]) { h.ask(id, 'Text ' + id, extra); await h.service.wait(id); h.clock += 10; }
  h.urgent('now', NOW); await h.service.wait('now');
  const order = [];
  for (let next; (next = h.next());) { order.push(next.effectId); h.claim(next.effectId); h.done(next.effectId); }
  assert.deepEqual(order, ['now', 'farewell', 'result', 'reply', 'reminder', 'hint']);
});

test('without training nothing changes: first come, first served', async t => {
  const h = setup(t);
  for (const id of ['one', 'two', 'three']) { h.ask(id, 'Text ' + id, id === 'two' ? { reply: true } : {}); await h.service.wait(id); h.clock += 10; }
  assert.equal(h.service.publicState().priorityAvailable, true);
  for (const id of ['one', 'two', 'three']) { assert.equal(h.next().effectId, id); h.claim(id); assert.equal(h.renew(id).continued, true); h.done(id); }
});

test('the pilot is never talked over: the instant line waits, comes right after, or lapses', async t => {
  const h = setup(t); h.prepare(lines(NOW, SOON)); await until(() => h.stored().length === 2);
  await playing(h, 'answer', { priority: 'reply', reply: true });
  h.talking = true;
  h.urgent('now', NOW); await h.service.wait('now');
  assert.equal(h.renew('answer').continued, true, 'solange er spricht, wird nichts dafür beendet');
  h.done('answer');
  assert.equal(h.next(), null);
  assert.equal(h.claim('now').claimed, false);
  assert.equal(h.next({ repliesOnly: true }), null, 'in der Funkpause nur Antworten');
  h.talking = false; h.clock += 2000;
  assert.equal(h.next().effectId, 'now'); h.claim('now'); h.done('now');
  h.talking = true;
  h.urgent('soon', SOON); await h.service.wait('soon');
  h.clock += 7000; h.talking = false;
  assert.equal(h.next(), null, 'zu spät ist schlimmer als gar nicht');
  assert.equal(h.log(/VOICE_URGENT_DROPPED .*reason=late/).length, 1);
});

test('radio hold and intercom key count as talking, without the pause afterwards and not from an old report', () => {
  let now = 100000;
  const activity = createCompanionActivity({ now: () => now });
  assert.equal(activity.pilotTalking(), false);
  assert.equal(activity.accept(`1,${now},1,0,${now}`), true); assert.equal(activity.pilotTalking(), true);
  now += 1000;
  assert.equal(activity.accept(`2,${now},0,0,${now - 1000}`), true); assert.equal(activity.pilotTalking(), false);
  assert.equal(activity.accept(`3,${now},0,1,${now - 1000}`), true); assert.equal(activity.pilotTalking(), true);
  now += 6000; assert.equal(activity.pilotTalking(), false);
});

test('an outdated warning is dropped instead of played', async t => {
  const h = setup(t), line = 'Du beginnst zu sinken.'; let due = true;
  h.prepare(lines(line)); await until(() => h.stored().length === 1);
  h.urgent('warn', line, { stillDue: () => due }); await h.service.wait('warn');
  assert.equal(h.next().effectId, 'warn');
  due = false;
  assert.equal(h.next(), null);
  assert.equal(h.log(/VOICE_URGENT_DROPPED .*reason=corrected/).length, 1);
});

test('the desktop asks again while an instant line waits', async t => {
  const h = setup(t); h.prepare(lines(NOW)); await until(() => h.stored().length === 1);
  h.urgent('now', NOW); await h.service.wait('now');
  const before = h.service.publicState().notification; h.clock += 300;
  assert.notEqual(h.service.publicState().notification, before);
  h.claim('now'); h.done('now');
  const quiet = h.service.publicState().notification; h.clock += 300;
  assert.equal(h.service.publicState().notification, quiet);
});

test('a warning holds while the value drifts on and ends when the pilot corrects', () => {
  const m = { trend: { values: { height: { side: 'minus', now: -0.7, fast: -0.6, rate: -0.05 } } } };
  const key = Object.keys(m.trend.values)[0];
  assert.equal(tendency.holds(m, key, 'minus'), true);
  Object.assign(m.trend.values[key], { now: -0.5, fast: -0.6, rate: 0.05 });
  assert.equal(tendency.holds(m, key, 'minus'), false);
  assert.equal(speech.due({}, {}, null, ''), true);
});
