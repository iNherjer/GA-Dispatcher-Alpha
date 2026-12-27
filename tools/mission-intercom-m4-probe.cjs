#!/usr/bin/env node
'use strict';
// Paket M4 (Umbauplan §26.18), Live-Kontrolle über Missionslauf, Sprachdienst und Antwortzug mit echtem Gemini, ohne Ton.
// reserve: Der Antwortzug scheitert (nachgestellt), die Reserve darf nichts zusagen. zug: derselbe Satz über den Antwortzug.
// Harte Obergrenze über alle Läufe (Zähler in GA_PROBE_OUT).  GA_ROOT=<Ordner mit key.env.local> GA_PROBE_OUT=<Ordner> node tools/mission-intercom-m4-probe.cjs [reserve|zug]
const fs = require('node:fs'), path = require('node:path');
const T = path.join(__dirname, '..', 'ga-tracker-client');
const { createIntercomV2, aptMission, SAMPLE } = require(path.join(T, 'tracker-mission-pax-turn-fixture.js'));
const OUT = process.env.GA_PROBE_OUT, LIMIT = 20;
if (!OUT) throw new Error('GA_PROBE_OUT fehlt');
fs.mkdirSync(OUT, { recursive: true });
const COUNT = path.join(OUT, 'abrufe.txt');
const apiKey = fs.readFileSync(path.join(process.env.GA_ROOT || path.join(__dirname, '..'), 'key.env.local'), 'utf8').match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];
let used = fs.existsSync(COUNT) ? Number(fs.readFileSync(COUNT, 'utf8')) : 0;
const ROLE = 'ROLLE: Du bist Mara, Passagier auf einem kurzen Charterflug, freundlich und locker, kein Pilot.\nAUSGABE: Nur gesprochener Text, ein bis zwei kurze Sätze.\n\n';
const RESERVE = ['Merk dir bitte Freiburg, 118,255.', 'Erinner mich in zehn Minuten an den Tank.', 'Stell mir schon mal Winzeln ins Standby.', 'Schau mal, wie viel Sprit wir noch haben.', 'Halt mal die Augen offen nach anderen Fliegern.',
  'Vergiss das mit dem Tank wieder.', 'Sag Bescheid, wenn wir da sind.', 'Na, wie gefällt dir der Flug?', 'Was machst du heute noch?'];
const TURN = ['Merk dir bitte Freiburg, 118,255.', 'Erinner mich in zehn Minuten an den Tank.', 'Wie gefällt dir der Flug?'];
(async () => {
  const mode = process.argv[2] === 'zug' ? 'zug' : 'reserve', after = [];
  const real = (url, options) => {
    if (used >= LIMIT) throw new Error('budget');
    fs.writeFileSync(COUNT, String(++used));
    const body = JSON.parse(options.body);
    for (const part of body.contents?.[0]?.parts || []) if (part.text) part.text = part.text.replace(/^Passenger\n\n/, ROLE);
    return fetch(url, { ...options, body: JSON.stringify(body) });
  };
  const v2 = createIntercomV2({ serviceOptions: { apiKey, fetchRemote: async (url, options) => {
    if (mode === 'reserve' && JSON.parse(options.body).tools) return { ok: false, status: 503, json: async () => ({}) };
    return real(url, options);
  } } });
  const h = await aptMission({ after: fn => after.push(fn) }, { runtimeOptions: v2.options });
  v2.attach(h);
  for (const text of mode === 'zug' ? TURN : RESERVE) {
    const before = used, from = h.logs.length;
    v2.turn.observe({ ...SAMPLE, observedAt: Date.now() });
    await h.intent('pax_free_question', { text, spoken: true, capturedAt: Date.now() });
    for (let i = 0; i < 1500 && v2.effects().some(effect => effect.status === 'requested'); i++) await new Promise(resolve => setTimeout(resolve, 20));
    await h.sample();
    const row = { mode, text, answer: v2.answers().at(-1)?.answer, actions: v2.answers().at(-1)?.actions || [], done: h.logs.slice(from).filter(line => /PAX_NOTES|PAX_TASK|PAX_TRAFFIC watch/.test(line)), requests: used - before };
    fs.appendFileSync(path.join(OUT, 'lauf.jsonl'), JSON.stringify(row) + '\n');
    console.log(`P: ${text}\nA: ${row.answer}\n   Wirkung: ${row.done.join(' | ') || '-'} abrufe=${row.requests}`);
  }
  console.log(`Abrufe gesamt ${used}/${LIMIT}`);
  after.forEach(fn => fn());
  process.exit(0);
})().catch(error => { console.error(error.message); process.exit(1); });
