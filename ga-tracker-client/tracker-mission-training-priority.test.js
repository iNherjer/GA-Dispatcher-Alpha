'use strict';

// Paket T5 Teil 2: Sofortansagen und Vorrang über den ganzen Weg: Missionslaufzeit, Ansagen, Antwortzug, Sprachdienst und
// ein Abspielgerät, das sich wie der Desktop meldet. Nur Gemini ist eine Attrappe.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { fly, LEVEL, at } = require('./tracker-mission-training-flight-fixture.js');
const { createIntercomV2, call, say } = require('./tracker-mission-pax-turn-fixture.js');
const { createTrackerCockpitControl } = require('./tracker-cockpit-control-core.js');
const phrases = require('./tracker-mission-training-phrases.js');

const SOON = 'Gleich ausleiten.', LONG = 'Das erkläre ich dir gern in Ruhe, denn dazu gibt es einiges zu sagen.';
const LONG_LINE = /in Ruhe, denn/;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const until = async (ready, text = 'Bedingung nicht erfüllt') => { for (let i = 0; i < 600 && !ready(); i++) await sleep(3); assert.ok(ready(), text); };

async function lesson(t, options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-priority-')), tts = [], intents = [], applied = [];
  let clock = () => 1e6, control = null, playing = null, v2 = null;
  const h = { tts, intents, applied, order: [], talking: false, slow: null };
  const fetchRemote = async (url, init) => {
    const body = JSON.parse(init.body);
    if (!body.generationConfig?.responseModalities) { const next = v2.script.shift(); assert.ok(next, 'unerwarteter Textabruf'); return typeof next === 'function' ? next(body) : v2.json(next); }
    tts.push(body.contents[0].parts[0].text);
    return v2.json([{ inlineData: { mimeType: 'audio/L16;rate=24000', data: Buffer.alloc(4800, 3).toString('base64') } }]);
  };
  // Auch der Hörbeginn der Rückfrage kommt von der echten Uhr und wird auf die Uhr des Fluges umgerechnet.
  const paxTurn = Object.fromEntries(['run', 'offer', 'awaitingReply', 'observe', 'reset', 'state'].map(name => [name, (...args) => v2.turn[name](...args)]));
  paxTurn.played = info => v2.turn.played({ ...info, ...(info.heardFrom ? { heardFrom: clock() } : {}) });
  v2 = h.v2 = createIntercomV2({ turnOptions: { now: () => clock(), trainingWait: 1, applyTask: info => { const result = v2.runtime.paxTaskApply(info); applied.push(result.ok); return result; }, submitTraining: request => {
    intents.push(request.intent);
    return control.submitTrustedIntent({ ...request, deferEffects: true }, { clientId: 'mission-instructor', role: 'web', appVersion: 'desktop', capabilities: ['mission.intent.v1'] });
  } }, serviceOptions: { fetchRemote, storageFile: path.join(dir, 'cache.json'), lineGapMs: 0, pilotTalking: () => h.talking },
  boardingOptions: { paxTurn, getAudioPlaybackCandidates: () => 1, getAudioSettings: () => ({ enabled: true, paxEnabled: true, effectsEnabled: false }) } });
  const f = await fly(t, { ...options, runtime: { missionIntercom: 'v2' }, onRuntime: ({ manager, runtime, now }) => {
    clock = now; control = createTrackerCockpitControl({ getMissionRun: () => manager.getActiveRun(), executeIntent: request => runtime.executeIntent(request), getExecutionAuthority: () => 'tracker' });
    v2.attach({ manager, runtime });
  }, onVoice: request => {
    if (!v2.handler) return { ok: true, status: 'completed' };
    // Der Testflug hat seine eigene Uhr, der Sprachdienst die echte: Die Frist bleibt gleich lang.
    const payload = request.effect.payload;
    return v2.handler.dispatch(payload?.expiresAt ? { ...request, effect: { ...request.effect, payload: { ...payload, expiresAt: Date.now() + payload.expiresAt - clock() } } } : request);
  } });
  // Abspielgerät: holt sich Ansagen wie der Desktop und hält an, wenn der Tracker nicht verlängert. hold = Ansage läuft weiter.
  const timer = setInterval(() => {
    const service = v2.service;
    if (playing) {
      if (service.renewPlayback({ effectId: playing.effectId, clientId: 'pc' }).continued === false) { h.order.push(`stopp:${playing.text}`); service.releasePlayback({ effectId: playing.effectId, clientId: 'pc', retryable: true, deviceSwitch: true }); playing = null; }
      else if (!h.slow?.test(playing.text)) { service.releasePlayback({ effectId: playing.effectId, clientId: 'pc', completed: true }); playing = null; }
      return;
    }
    const next = service.getNextPlayback('pc');
    if (next && service.claimPlayback({ effectId: next.effectId, clientId: 'pc' }).claimed) { playing = next; h.order.push(next.text); }
  }, 2);
  t.after(async () => { clearInterval(timer); await sleep(20); fs.rmSync(dir, { recursive: true, force: true }); });
  h.quiet = () => until(() => !playing && !v2.service.getNextPlayback('pc') && f.state().effects.every(effect => !/^voice\.(poi|flight)$/.test(effect.type) || effect.status !== 'requested'), 'nicht ruhig');
  h.heard = text => h.order.filter(line => line === text).length;
  h.step = (seconds, patch = {}) => f.h.run(seconds, { ...LEVEL, ...at(0.4), ...patch });
  h.ready = async () => { await f.leg(0, 0.4); await h.step(4); await h.quiet(); await f.h.intent('training_ready'); await h.step(1); await h.quiet(); };
  h.turn = async (from, to) => { for (let hdg = from; hdg <= to; hdg += 10) await h.step(1, { hdg, bankDeg: -30 }); };
  h.ask = (text, ...steps) => { v2.script.push(...steps); v2.turn.observe({ ...LEVEL, lat: 48.1, lon: 8.2, traffic: () => ({ contacts: [], alerting: [] }), observedAt: clock() });
    return f.h.intent('pax_free_question', { text, spoken: true, capturedAt: clock() }); };
  h.lines = () => { const list = Object.keys(phrases.PHRASES); return tts.filter(text => list.some(line => text.includes(line))); };
  return Object.assign(h, { f });
}

test('a whole turn: every fixed line is heard once, each made at most once, result included', async t => {
  const h = await lesson(t); await h.ready(); await h.turn(10, 180); await h.step(4, { hdg: 180 }); await h.quiet();
  for (const line of [SOON, 'Jetzt sauber auf den Zielkurs ausleiten.', 'Gut, beginne jetzt mit der Kursumkehr. Achte dabei auf deine Höhe.']) assert.equal(h.heard(line), 1, line);
  assert.ok(h.order.some(line => /geplanten Übungen sind geflogen|Als Nächstes|nächste Übung/.test(line)), h.order.join('\n'));
  assert.equal(new Set(h.lines()).size, h.lines().length, 'kein Satz doppelt erzeugt');
  assert.ok(h.f.training().checkpoint.procedureState.activeState.exercises[0].reports.length);
});

test('"roll out" ends a running answer; the answer counts once and is not spoken again', async t => {
  const h = await lesson(t); await h.ready(); h.slow = LONG_LINE;
  await h.turn(10, 110);
  await h.ask('Warum verliere ich in der Kurve Höhe?', [say(LONG)]);
  await until(() => h.order.at(-1) === LONG, 'Antwort läuft');
  await h.turn(120, 180); await until(() => h.heard(SOON) === 1, h.order.join('\n')); h.slow = null; await h.quiet();
  assert.equal(h.heard(LONG), 1); assert.ok(h.order.indexOf(`stopp:${LONG}`) < h.order.indexOf(SOON));
  const effect = h.v2.effects().at(-1);
  assert.equal(effect.status, 'completed'); assert.equal(h.v2.answers().filter(item => item.answer === LONG).length, 1);
  assert.equal(h.v2.logs.filter(line => /VOICE_INTERRUPTED/.test(line)).length, 1);
});

const STANDBY = call('standby_frequenz', { frequenz: '122.105', stelle: 'Winzeln Info' });
test('an interrupted answer keeps what it has done, exactly once', async t => {
  const h = await lesson(t); await h.ready(); h.slow = /^Ist notiert/;
  await h.turn(10, 110);
  await h.ask('Erinner mich in zehn Minuten an den Tank.', [call('erinnern_zeit', { minuten: 10, worum: 'Tank' })]);
  await until(() => h.slow.test(h.order.at(-1)), h.order.concat(h.v2.logs.slice(-6)).join('\n'));
  await h.turn(120, 180); await until(() => h.heard(SOON) === 1); h.slow = null; await h.quiet();
  assert.equal(h.order.filter(line => /^stopp:Ist notiert/.test(line)).length, 1);
  assert.deepEqual(h.applied, [true]);
});

test('a question that was cut off is no open proposal; a confirmed one is carried out once although its answer is cut off', async t => {
  const h = await lesson(t); await h.ready(); h.slow = /Standby drehen\?$/;
  await h.turn(10, 110);
  await h.ask('Stell die Info ein.', [STANDBY]);
  await until(() => h.slow.test(h.order.at(-1)), h.order.concat(h.v2.logs.slice(-6)).join('\n'));
  await h.turn(120, 180); await until(() => h.heard(SOON) === 1); h.slow = null; await h.step(4, { hdg: 180 }); await h.quiet();
  assert.equal(h.order.filter(line => /^stopp:.*Standby drehen/.test(line)).length, 1);
  assert.equal(h.v2.turn.awaitingReply(), false); assert.equal(h.v2.tuned.length, 0);

  const c = await lesson(t); await c.ready(); await c.turn(10, 80);
  await c.ask('Stell die Info ein.', [STANDBY]); await c.quiet();
  assert.equal(c.v2.turn.awaitingReply(), true); c.slow = LONG_LINE; await c.turn(90, 110);
  await c.ask('Ja.', body => c.v2.json([call('bestaetigen', { id: JSON.stringify(body).match(/Offener Vorschlag (\w+)/)[1] }), say(LONG)]));
  await until(() => c.order.at(-1).includes(LONG), c.order.concat(c.v2.logs.slice(-6)).join('\n'));
  await c.turn(120, 180); await until(() => c.heard(SOON) === 1); c.slow = null; await c.quiet();
  assert.equal(c.order.filter(line => line.startsWith('stopp:')).length, 1); assert.equal(c.v2.tuned.length, 1);
});

test('nothing is said into the radio: the cue waits for the pilot', async t => {
  const h = await lesson(t); await h.ready(); await h.turn(10, 110); await h.quiet(); h.talking = true;
  const before = h.order.length;
  while (!h.f.said().includes(SOON)) await h.step(1, { hdg: 130, bankDeg: -30 }).then(() => h.turn(140, 150));
  await sleep(40); assert.equal(h.order.slice(before).filter(line => phrases.known(line, 'de')).length, 0);
  h.talking = false; await until(() => h.heard(SOON) === 1, h.order.join('\n'));
});

test('restart in the middle of an exercise: interrupted as before, then flown again with the lines from the PC', async t => {
  const h = await lesson(t); await h.ready(); await until(() => h.lines().length >= 20); await h.turn(10, 60); await h.quiet();
  const made = h.lines().length;
  await h.f.h.restart(); await sleep(20);
  await h.step(12, { hdg: 60 }); await h.quiet();
  assert.equal(h.heard(SOON), 0);
  await h.f.h.intent('training_ready'); await h.step(1, { hdg: 60 }); await h.quiet();
  await h.turn(70, 240); await h.step(4, { hdg: 240 }); await h.quiet();
  assert.equal(h.heard(SOON), 1); assert.equal(h.heard('Jetzt sauber auf den Zielkurs ausleiten.'), 1);
  assert.equal(h.lines().length, made, 'nach dem Neustart kein neuer Abruf für feste Sätze');
});

test('landing and farewell of the lesson are kept', async t => {
  const h = await lesson(t); await h.ready(); await h.turn(10, 180); await h.step(4, { hdg: 180 }); await h.quiet();
  await h.f.land(); await h.quiet();
  const end = await h.f.finish();
  assert.equal(h.f.farewells.length, 1); assert.ok(end.farewell);
});
