#!/usr/bin/env node
'use strict';
// Paket T3/T4 (Training Fluglehrer Plan §4/§5), Live-Abnahme: echte Missionslaufzeit, echte Zugangsliste und echter Antwortzug
// im Prüfstand; nur Gemini antwortet wirklich, der Flug ist nachgestellt. Harte Obergrenze 80 Abrufe über alle Läufe (Zähler in PROBE_OUT).
// GA_ROOT=<Ordner mit key.env.local> PROBE_OUT=<Ablage> node --test tools/training-instructor-probe.cjs   (Auswahl: CASES=start,hoehe)
const test = require('node:test'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), T = path.join(root, 'ga-tracker-client');
const {fly, LEVEL, at} = require(path.join(T, 'tracker-mission-training-flight-fixture.js'));
const {createIntercomV2} = require(path.join(T, 'tracker-mission-pax-turn-fixture.js'));
const {createTrackerCockpitControl} = require(path.join(T, 'tracker-cockpit-control-core.js'));
const OUT = process.env.PROBE_OUT || path.join(root, 'analysis/training-instructor-probe'), COUNT = path.join(OUT, 'abrufe.txt'), LIMIT = 80;
fs.mkdirSync(OUT, {recursive: true});
const apiKey = fs.readFileSync(path.join(process.env.GA_ROOT || root, 'key.env.local'), 'utf8').match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];
let used = fs.existsSync(COUNT) ? Number(fs.readFileSync(COUNT, 'utf8')) : 0;
const lookups = [];
const fetchRemote = (url, options) => { try { lookups.push(...(JSON.parse(options.body).contents || []).slice(-2).flatMap(row => row.parts || []).filter(part => part.functionCall?.name === 'fachwissen_nachschlagen').map(part => part.functionCall.args)); } catch {} if (used >= LIMIT) throw Error('budget'); fs.writeFileSync(COUNT, String(++used)); return fetch(url, options); };
const STEP = [{id: 'step1', type: 'altitude_step_hold', direction: 'climb', altitudeStepFt: 500, holdSec: 5, maxAltitudeDeltaFt: 100},
  {id: 'turn1', type: 'turn_180', targetBankDeg: 30}, {id: 'turn2', type: 'constant_bank_360', targetBankDeg: 30}];

async function lesson(t, options = {}) {
  let clock = () => 1e6, control = null;
  const intents = [], v2 = createIntercomV2({language: options.language || 'de', serviceOptions: {apiKey, fetchRemote}, turnOptions: {now: () => clock(), trainingWait: 1, submitTraining: request => {
    intents.push(request.intent);
    return control.submitTrustedIntent({...request, deferEffects: true}, {clientId: 'mission-instructor', role: 'web', appVersion: 'desktop', capabilities: ['mission.intent.v1']});
  }}});
  const f = await fly(t, {...options, runtime: {missionIntercom: 'v2'}, onVoice: request => (v2.handler && request.effect.payload?.kind === 'pax_query' ? v2.handler.dispatch(request) : {ok: true, status: 'completed'}),
    onRuntime: ({manager, runtime, now}) => {
      clock = now; control = createTrackerCockpitControl({getMissionRun: () => manager.getActiveRun(), executeIntent: request => runtime.executeIntent(request), getExecutionAuthority: () => 'tracker'});
      v2.attach({manager, runtime});
    }});
  const step = (seconds, patch = {}) => f.h.run(seconds, {...LEVEL, ...at(0.4), ...patch});
  return {...f, step, intents, progress: () => f.training().progress, active: () => f.training().checkpoint.procedureState.activeState.active,
    async ask(text, check) {
      const before = used, t0 = Date.now(), count = intents.length, logs = v2.logs.length, searchedBefore = lookups.length;
      v2.turn.observe({...LEVEL, lat: 48.1, lon: 8.2, traffic: () => ({contacts: [], alerting: []}), observedAt: clock()});
      await f.h.intent('pax_free_question', {text, spoken: true, capturedAt: clock()});
      for (let i = 0; i < 60 && v2.effects().some(effect => effect.status === 'requested'); i++) await v2.settled(20).then(() => new Promise(resolve => setTimeout(resolve, 300)));
      const answer = v2.answers().at(-1)?.answer || '', sent = intents.slice(count);
      const sections = v2.logs.slice(logs).flatMap(line => /^INSTRUCTOR_HANDBOOK sections=(\S+)/.exec(line)?.[1].split(',') || []);
      const searched = lookups.slice(searchedBefore);
      let ok = false; try { ok = !!check({answer, sent, sections}); } catch {}
      const tools = v2.logs.slice(logs).filter(line => /PAX_TOOL call/.test(line)).map(line => /name=(\S+)/.exec(line)?.[1]);
      fs.appendFileSync(path.join(OUT, 'lauf.jsonl'), JSON.stringify({test: t.name, text, ok, answer, tools, searched, sections, sent, ms: Date.now() - t0, requests: used - before}) + '\n');
      console.log(`${ok ? 'OK  ' : 'NEIN'} ${t.name} ${Date.now() - t0}ms abrufe=${used - before} [${tools}] ${JSON.stringify(searched)} ${sections} befehle=${sent}\n     P: ${text}\n     A: ${answer}`);
      t.diagnostic(`${ok} ${text}`);
      if (!ok) process.exitCode = 1;
      return ok;
    }};
}
const none = w => !w.sent.length;
const CASES = {
  // Angesagt und startbereit: starten, dann abbrechen.
  start: async t => { const f = await lesson(t); await f.leg(0, 0.4); await f.step(4);
    await f.ask('Okay, wir können die Übung starten.', w => w.sent.join() === 'training_ready' && f.active());
    await f.step(3); await f.ask('Okay, lass uns die Übung abbrechen.', w => w.sent.join() === 'training_abort' && !f.active()); },
  los: async t => { const f = await lesson(t); await f.leg(0, 0.4); await f.step(4);
    await f.ask('Okay, kann losgehen.', w => w.sent.join() === 'training_ready' && f.active()); },
  // Steigen auf die Zielhöhe 3500 Fuß.
  hoehe: async t => { const f = await lesson(t, {exercises: STEP}); await f.leg(0, 0.4); await f.step(4);
    await f.ask('Wie hoch ist die Zielhöhe?', w => none(w) && /3\.?500|dreitausendfünfhundert/i.test(w.answer));
    await f.h.intent('training_ready'); await f.step(8); await f.step(3, {altFt: 3150, aglFt: 3150, vsFpm: 450});
    await f.ask('Wie hoch ist sie?', w => none(w) && /3\.?500|dreitausendfünfhundert/i.test(w.answer));
    await f.ask('Was soll ich machen?', w => none(w) && /steig|hoch/i.test(w.answer));
    await f.ask('Bin bereit.', w => none(w) && f.active()); },
  soll: async t => { const f = await lesson(t); await f.leg(0, 0.4); await f.step(4);
    await f.ask('Was soll ich machen?', w => w.sent.every(x => x === 'training_repeat_instruction') && /kursumkehr|180|kurve/i.test(w.answer) && !f.active()); },
  ende: async t => { const f = await lesson(t); await f.leg(0, 0.4); await f.step(4);
    await f.ask('Ich will dann langsam zurück.', w => none(w) && !f.progress().ended);
    await f.ask('Ich möchte das Training jetzt beenden.', w => none(w) && /\?/.test(w.answer) && !f.progress().ended); await f.step(1);
    await f.ask('Ja, mach.', w => w.sent.join() === 'training_end' && f.progress().ended); await f.step(2);
    await f.ask('Können wir noch eine Übung machen?', w => none(w)); },
  endenein: async t => { const f = await lesson(t); await f.leg(0, 0.4); await f.step(4);
    await f.ask('Lass uns das Training beenden.', w => none(w) && /\?/.test(w.answer)); await f.step(1);
    await f.ask('Nee, doch noch nicht.', w => none(w) && !f.progress().ended); },
  wieder: async t => { const f = await lesson(t); await f.leg(0, 0.4); await f.turn(0.4); await f.step(3, {hdg: 180});
    await f.ask('Die Kurve würde ich gern noch mal fliegen.', w => w.sent.join() === 'training_repeat_exercise' && f.progress().repeating); },
  tief: async t => { const f = await lesson(t); await f.leg(0, 0.4); await f.step(4, {aglFt: 500, altFt: 500});
    await f.ask('Okay, wir können die Übung starten.', w => none(w) && !f.active() && /höhe|höher|fuß/i.test(w.answer));
    await f.ask('Stopp.', w => none(w)); }
};
// T7/T8 (§7d), nur auf Wunsch: CASES=waehlen,fach oder einzelne Fachfragen CASES=fach:trudeln. Die Fundstelle steht mit in lauf.jsonl;
// ob die Antwort zum Kern der Frage passt, wird danach gelesen, das Muster ist nur eine Vorsortierung.
const QUESTIONS = require(path.join(T, 'instructor-handbook-questions.json'));
const EXTRA = {waehlen: async t => { const f = await lesson(t); await f.leg(0, 0.4); await f.step(4);
  await f.ask('Ich würde lieber eine andere Übung machen, die zweite.', w => w.sent.join() === 'training_choose_exercise');
  await f.step(2); await f.ask('Welche Übungen haben wir noch?', w => none(w)); }};
for (const q of QUESTIONS) EXTRA[`fach:${q.id}`] = async t => { const f = await lesson(t); await f.leg(0, 0.4); await f.step(4);
  await f.ask(q.frage, w => none(w) && w.sections.some(id => q.fundstelle.includes(id)) && new RegExp(q.muster, 'i').test(w.answer) && !(q.ohne && new RegExp(q.ohne, 'i').test(w.answer))); };
const chosen = process.env.CASES ? process.env.CASES.split(',').flatMap(id => id === 'fach' ? QUESTIONS.map(q => `fach:${q.id}`) : [id]) : Object.keys(CASES);
for (const id of chosen) test(id, CASES[id] || EXTRA[id]);
test.after(() => console.log(`Abrufe gesamt ${used}/${LIMIT}`));
