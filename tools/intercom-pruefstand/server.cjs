#!/usr/bin/env node
'use strict';
// Intercom-Prüfstand am eigenen Rechner (docs/Freiflug-Passagier Umbauplan.md §23.12), ohne laufenden Tracker:
//   node tools/intercom-pruefstand/server.cjs [Port]   →  http://localhost:8912
// Die Seite lädt den echten Aufnahmecode aus ga-tracker-client/desktop/ui; hier liegen nur Ablage und Erkennung.
// Aufnahmen: analysis/intercom-pruefstand/<Tag>/ (nie committen), Format wie tools/intercom-stt-compare.cjs.
// Feste Grenze: 80 Gemini-Abrufe insgesamt, über Neustarts gezählt (abrufe.json). Der Schlüssel bleibt im Server.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const ROOT = path.resolve(__dirname, '../..');
const UI = path.join(ROOT, 'ga-tracker-client/desktop/ui');
const { savePaxRecording, savePaxTranscript } = require(path.join(ROOT, 'ga-tracker-client/desktop/lib/pax-talk.js'));
const { createTrackerVoiceService } = require(path.join(ROOT, 'ga-tracker-client/tracker-voice-service.js'));
const { judge, readKey } = require('../intercom-stt-compare.cjs');

const MAX_CALLS = 80;
const HINTS = 'Namen, die vorkommen koennen: Maren, Tannheim, Tengen, Friedrichshafen, Mengen-Hohentengen, Leutkirch-Unterzeil, Biberach, Bodensee, Schwäbische Alb, Donautal, Langen Information, Stuttgart ATIS';
const SENTENCES = [
  { text: 'Ja.' }, { text: 'Nein.' }, { text: 'Ja, mach das.' }, { text: 'Nein, lass mal.' }, { text: 'Okay, danke.' },
  { text: 'Wir steigen jetzt auf dreitausend Fuß.' }, { text: 'Stell bitte eins eins acht komma drei ein.' },
  { text: 'Wie weit ist es noch bis Friedrichshafen?', names: ['Friedrichshafen'] },
  { text: 'Flieg mit mir nach Tettnang zum Essen.', names: ['Tettnang'] }, { text: 'Siehst du da vorne links den Kirchturm?' }
];
const CONDITIONS = ['ruhig', 'leise', 'laut'];
const UI_FILES = ['pax-talk-worklet.js', 'pax-talk-capture.js', 'pax-talk-queue.js', 'pax-talk.js'];

function createServer({ base = path.join(ROOT, 'analysis/intercom-pruefstand'), fetchRemote = fetch, key = readKey, now = () => new Date() } = {}) {
  const counter = path.join(base, 'abrufe.json');
  const used = () => (fs.existsSync(counter) ? JSON.parse(fs.readFileSync(counter, 'utf8')).calls : 0);
  const folder = () => { const d = now(), p = n => String(n).padStart(2, '0'); return path.join(base, `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`); };
  // Vor dem Abruf zählen: auch ein abgebrochener Abruf ist verbraucht.
  const counted = async (url, options) => {
    const calls = used();
    if (calls >= MAX_CALLS) throw new Error('Abrufgrenze');
    fs.writeFileSync(counter, JSON.stringify({ calls: calls + 1, max: MAX_CALLS }));
    return fetchRemote(url, options);
  };
  const takes = new Map();
  const referenceFile = dir => path.join(dir, 'vorlage.tsv');

  const actions = {
    save({ raw, sent, sentence, condition }) {
      const row = SENTENCES[sentence];
      if (!row || !CONDITIONS.includes(condition)) return { ok: false, error: 'sentence_invalid' };
      const dir = folder(), saved = savePaxRecording(dir, { raw: Buffer.from(raw, 'base64'), sent: Buffer.from(sent, 'base64'), now: now() });
      if (!saved.ok) return saved;
      takes.set(saved.base, { dir, row, condition });
      fs.appendFileSync(referenceFile(dir), [saved.files[0], row.text, condition, (row.names || []).join(', ')].join('\t') + '\n');
      return { ok: true, base: saved.base };
    },
    async transcribe({ base: name, wav, mic, heldMs }) {
      const take = takes.get(name);
      if (!take || take.done) return { ok: false, error: 'recording_mismatch' };
      take.done = true;
      if (used() >= MAX_CALLS) return { ok: false, error: 'limit', calls: used() };
      const attempts = [], t0 = Date.now(), audio = Buffer.from(wav, 'base64');
      const service = createTrackerVoiceService({ provider: 'gemini', apiKey: key(), audioCueDirectory: false, geminiPlan: 'free', fetchRemote: counted,
        log: line => { const m = /^PAX_STT model=(\S+) status=(\S+)/.exec(line); if (m) attempts.push(m[1] + ':' + m[2]); } });
      const r = await service.transcribe({ audio, language: 'de', hints: HINTS });
      const heard = r.text || '', ms = Date.now() - t0, result = judge({ text: take.row.text, names: take.row.names || [] }, heard);
      if (r.ok) savePaxTranscript(take.dir, name, heard, audio);
      fs.appendFileSync(path.join(take.dir, 'ergebnisse.jsonl'), JSON.stringify({ file: name + '-roh.wav', text: take.row.text, condition: take.condition, ok: r.ok, heard, attempts, ms, heldMs, mic, ...result }) + '\n');
      return { ok: r.ok, error: r.ok ? '' : 'transcription_failed', heard, errors: result.errors, count: result.count, attempts, ms, calls: used() };
    },
    // Versprochen: Aufnahme bleibt liegen, zählt aber nicht als Vorlage.
    drop({ base: name }) {
      const take = takes.get(name);
      if (!take) return { ok: false };
      const file = referenceFile(take.dir), lines = fs.readFileSync(file, 'utf8').split('\n');
      fs.writeFileSync(file, lines.filter(line => !line.startsWith(name + '-roh.wav\t')).join('\n'));
      return { ok: true };
    }
  };

  return http.createServer(async (req, res) => {
    const send = (status, body, type = 'application/json') => { res.writeHead(status, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
    try {
      // Nur die eigene Seite: fremde Webseiten dürfen weder Abrufe auslösen noch Ergebnisse lesen.
      const host = String(req.headers.host || '');
      if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return send(403, { ok: false });
      const url = new URL(req.url, 'http://' + host).pathname;
      if (req.method === 'GET') {
        if (url === '/') return send(200, fs.readFileSync(path.join(__dirname, 'index.html')), 'text/html');
        if (url === '/state') return send(200, { sentences: SENTENCES.map(s => s.text), conditions: CONDITIONS, calls: used(), max: MAX_CALLS });
        const file = url.replace(/^\/ui\//, '');
        if (UI_FILES.includes(file)) return send(200, fs.readFileSync(path.join(UI, file)), 'text/javascript');
        return send(404, { ok: false });
      }
      const action = Object.hasOwn(actions, url.slice(1)) && actions[url.slice(1)];
      if (req.method !== 'POST' || !action || req.headers.origin !== 'http://' + host) return send(403, { ok: false });
      const parts = []; let size = 0;
      for await (const part of req) { size += part.length; if (size > 8e6) { send(413, { ok: false }); return req.destroy(); } parts.push(part); }
      return send(200, await action(JSON.parse(Buffer.concat(parts).toString('utf8'))));
    } catch (error) { console.error('Fehler: ' + error.message); if (!res.headersSent) send(500, { ok: false, error: 'server' }); }
  });
}

module.exports = { createServer, MAX_CALLS, SENTENCES };
if (require.main === module) {
  const port = Number(process.argv[2]) || 8912;
  fs.mkdirSync(path.join(ROOT, 'analysis/intercom-pruefstand'), { recursive: true });
  createServer().listen(port, '127.0.0.1', () => console.log(`Intercom-Prüfstand: http://localhost:${port}`));
}
