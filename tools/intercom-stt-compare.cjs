#!/usr/bin/env node
'use strict';
// Vergleich der Intercom-Spracherkennung (docs/Freiflug-Passagier Umbauplan.md §23.12).
// Liest Rohaufnahmen (intercom-*-roh.wav) und eine Vorlagendatei und ruft die echte Tracker-Erkennung auf.
// Jede Variante ändert gegenüber "heute" genau eine Sache.
//
//   node tools/intercom-stt-compare.cjs --dir ORDNER --reference vorlage.tsv [--variants heute,tiefpass]
//        [--hints "Maren, Friedrichshafen"] [--max-calls 60] [--repeat 1] [--out ORDNER] [--dry]
//
// Vorlage, je Zeile durch Tabulator getrennt:  Datei  Satz  Bedingung  Namen(Komma)  offene Rückfrage
//   Datei "*" = der Reihe nach zuordnen (dann muss die Zahl der Aufnahmen genau stimmen). # = Kommentar.
// Vorlage anlegen: --dir ORDNER --list schreibt vorlage-eintragen.html (anhören, Text berichtigen, als TSV speichern).
// Schlüssel: GEMINI_API_KEY oder key.env.local; wird nie ausgegeben. Ergebnisse enthalten Gesprächstext:
// nur lokal unter analysis/ ablegen, nie committen.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const capture = require(path.join(ROOT, 'ga-tracker-client/desktop/ui/pax-talk-capture.js'));

// encodeWav steckt in der Fenster-IIFE: den echten Quelltext herausschneiden statt ihn nachzubauen.
function loadEncodeWav() {
  const source = fs.readFileSync(path.join(ROOT, 'ga-tracker-client/desktop/ui/pax-talk.js'), 'utf8');
  const from = source.indexOf('  function encodeWav('), to = source.indexOf('  function startMeter(', from);
  const rate = /TARGET_RATE = (\d+)/.exec(source);
  if (from < 0 || to < 0 || !rate) throw new Error('encodeWav in pax-talk.js nicht gefunden');
  return new Function('TARGET_RATE', source.slice(from, to) + '\nreturn encodeWav;')(Number(rate[1]));
}
const encodeWav = loadEncodeWav();

function readWav(file) {
  const b = fs.readFileSync(file);
  let at = 12, rate = 0;
  while (at + 8 <= b.length) {
    const id = b.toString('ascii', at, at + 4), size = b.readUInt32LE(at + 4);
    if (id === 'fmt ') {
      rate = b.readUInt32LE(at + 12);
      if (b.readUInt16LE(at + 10) !== 1 || b.readUInt16LE(at + 22) !== 16) throw new Error('nur 16 bit mono: ' + file);
    }
    if (id === 'data') {
      const n = Math.floor(Math.min(size, b.length - at - 8) / 2), pcm = new Float32Array(n);
      for (let i = 0; i < n; i++) pcm[i] = b.readInt16LE(at + 8 + i * 2) / 32768;
      return { pcm, rate };
    }
    at += 8 + size + (size % 2);
  }
  throw new Error('kein WAV: ' + file);
}
// WAV in voller Rate (gleiches Verfahren wie encodeRaw).
function writeWav(file, pcm, rate) {
  const b = Buffer.alloc(44 + pcm.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + pcm.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(pcm.length * 2, 40);
  for (let i = 0; i < pcm.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, pcm[i])) * 32767), 44 + i * 2);
  fs.writeFileSync(file, b);
}

// Tiefpass vor dem Heruntertakten (gefensterter Sinc, 7,2 kHz). Nur hier zum Vergleich: brachte auf echten Aufnahmen nichts.
function lowpass(pcm, rate, cutoff = 7200, taps = 127) {
  const half = (taps - 1) / 2, h = new Float64Array(taps);
  let sum = 0;
  for (let i = 0; i < taps; i++) {
    const x = i - half, w = 0.42 - 0.5 * Math.cos(2 * Math.PI * i / (taps - 1)) + 0.08 * Math.cos(4 * Math.PI * i / (taps - 1));
    h[i] = (x === 0 ? 2 * cutoff / rate : Math.sin(2 * Math.PI * cutoff / rate * x) / (Math.PI * x)) * w; sum += h[i];
  }
  const out = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) {
    let v = 0;
    for (let k = Math.max(0, i + half - pcm.length + 1); k < taps && i + half - k >= 0; k++) v += h[k] * pcm[i + half - k];
    out[i] = v / sum;
  }
  return out;
}
// Sprachpegel: lautestes Zehntel der 20-ms-Fenster (RMS), unempfindlich gegen einzelne Klicks.
function speechDb(pcm, rate) {
  const n = Math.round(rate / 50), rms = [];
  for (let i = 0; i + n <= pcm.length; i += n) { let e = 0; for (let k = i; k < i + n; k++) e += pcm[k] * pcm[k]; rms.push(Math.sqrt(e / n)); }
  rms.sort((a, b) => a - b);
  return 20 * Math.log10(Math.max(1e-6, rms[Math.floor(rms.length * 0.9)] || 0));
}
const SPEECH_TARGET_DB = -18;
function levelBySpeech(pcm, rate) {
  const gainDb = Math.max(-6, Math.min(24, Math.round(SPEECH_TARGET_DB - speechDb(pcm, rate))));
  return capture.levelAudio(pcm, { mode: 'manual', gainDb }).output;
}
function denoise(pcm, rate) {
  const raw = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const run = spawnSync('ffmpeg', ['-v', 'error', '-f', 'f32le', '-ar', String(rate), '-ac', '1', '-i', '-', '-af', 'afftdn=nr=20:nf=-30:tn=1', '-f', 'f32le', '-'],
    { input: raw, maxBuffer: 1 << 28 });
  if (run.status !== 0) throw new Error('ffmpeg fehlt oder scheitert (Variante entrauscht)');
  return new Float32Array(run.stdout.buffer.slice(run.stdout.byteOffset, run.stdout.byteOffset + run.stdout.byteLength));
}
const auto = pcm => capture.levelAudio(pcm, { mode: 'auto' }).output;
// „heute“ = so pegelt und taktet die Desktop-App.
// audio(pcm, rate) -> 16-kHz-WAV; hints/sttPin/plan ändern nur die Erkennung.
const today = (pcm, rate) => encodeWav(auto(pcm), rate);
const VARIANTS = {
  heute: { audio: today },
  tiefpass: { audio: (pcm, rate) => encodeWav(lowpass(auto(pcm), rate), rate) },
  sprachpegel: { audio: (pcm, rate) => encodeWav(levelBySpeech(pcm, rate), rate) },
  entrauscht: { audio: (pcm, rate) => encodeWav(auto(denoise(pcm, rate)), rate) },
  ohnehilfe: { audio: today, hints: () => '' },
  rueckfrage: { audio: today, hints: (names, row) => [names, row.question ? 'Der Passagier hat gerade gefragt: ' + row.question : ''].filter(Boolean).join('\n') },
  flashlite: { audio: today, sttPin: 'lite' }
};

// „tiefpass+flashlite“ = beide Änderungen zusammen (Audio aus der einen, Erkennung aus der anderen).
function variant(name) {
  const parts = name.split('+').map(part => VARIANTS[part]);
  if (parts.some(part => !part)) throw new Error(`Variante ${name} unbekannt: ${Object.keys(VARIANTS).join(', ')} (mit + kombinierbar)`);
  const changed = parts.find(part => part.audio !== today);
  return Object.assign({}, ...parts, { audio: changed ? changed.audio : today });
}

// ---- Auswertung -----------------------------------------------------------------------------
const ONES = ['null', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
const TENS = { zwanzig: 20, dreißig: 30, dreissig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90 };
function numberWord(word) {
  if (word === 'eins') return 1;
  if (word === 'zwo') return 2;
  const simple = ONES.indexOf(word);
  if (simple >= 0) return word === 'ein' ? null : simple;
  if (TENS[word]) return TENS[word];
  let m = /^(.*?)tausend(.*)$/.exec(word);
  const part = text => (text === 'ein' ? 1 : numberWord(text));
  if (m) { const a = m[1] ? part(m[1]) : 1, b = m[2] ? part(m[2].replace(/^und/, '')) : 0; return a == null || b == null ? null : a * 1000 + b; }
  m = /^(.*?)hundert(.*)$/.exec(word);
  if (m) { const a = m[1] ? part(m[1]) : 1, b = m[2] ? part(m[2].replace(/^und/, '')) : 0; return a == null || b == null ? null : a * 100 + b; }
  m = /^(.+)und(.+)$/.exec(word);
  if (m && TENS[m[2]]) { const a = part(m[1]); return a == null || a > 9 ? null : TENS[m[2]] + a; }
  return null;
}
// Wörter klein, Zahlen einheitlich als Ziffern, „komma“ zwischen Zahlen fällt weg („118,3“ = „eins eins acht komma drei“).
function words(text) {
  const list = String(text || '').toLowerCase().replace(/(\d)\.(?=\d{3}\b)/g, '$1').replace(/(\d)[.,](?=\d)/g, '$1 komma ')
    .replace(/[^a-zäöüß0-9 ]+/g, ' ').split(/\s+/).filter(Boolean)
    .map(w => { const n = numberWord(w); return n == null ? w.replace(/ß/g, 'ss') : String(n); });
  const out = [];
  let digits = false;
  for (let i = 0; i < list.length; i++) {
    const isDigit = /^\d+$/.test(list[i]);
    if (list[i] === 'komma' && digits && /^\d+$/.test(list[i + 1] || '')) continue;
    if (isDigit && digits) out[out.length - 1] += list[i]; else out.push(list[i]);
    digits = isDigit;
  }
  return out;
}
function wordErrors(reference, heard) {
  const r = words(reference), h = words(heard);
  const d = Array.from({ length: r.length + 1 }, (_, i) => [i, ...Array(h.length).fill(0)]);
  for (let j = 1; j <= h.length; j++) d[0][j] = j;
  for (let i = 1; i <= r.length; i++) for (let j = 1; j <= h.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (r[i - 1] === h[j - 1] ? 0 : 1));
  }
  return { errors: d[r.length][h.length], count: r.length };
}
function judge(row, heard) {
  const r = words(row.text), h = words(heard), { errors, count } = wordErrors(row.text, heard);
  const yesNo = ['ja', 'nein'].includes(r[0]) ? h[0] === r[0] : null;
  const names = row.names.map(name => (' ' + h.join(' ') + ' ').includes(' ' + words(name).join(' ') + ' '));
  const numbers = r.filter(w => /^\d+$/.test(w)).map(n => h.includes(n));
  return { errors, count, yesNo, names, numbers, empty: !h.length,
    firstMissing: h[0] !== r[0], lastMissing: h[h.length - 1] !== r[r.length - 1],
    // erfunden: mindestens drei Wörter mehr als gesprochen
    invented: h.length >= r.length + 3 };
}

function readReference(file, dir) {
  const rows = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(l => l.trim() && !l.startsWith('#')).map(l => {
    const [name, text, condition = '', names = '', question = ''] = l.split('\t').map(s => s.trim());
    if (!text) throw new Error('Vorlage: Satz fehlt in Zeile: ' + l);
    return { file: name, text, condition: condition || '-', names: names.split(',').map(s => s.trim()).filter(Boolean), question };
  });
  const open = rows.filter(row => row.file === '*');
  if (open.length) {
    const used = new Set(rows.map(row => row.file));
    const files = fs.readdirSync(dir).filter(n => /-roh\.wav$/.test(n) && !/-test-roh\.wav$/.test(n) && !used.has(n)).sort();
    if (files.length !== open.length) {
      for (const n of files) { const w = readWav(path.join(dir, n)); console.log(`${n}\t${(w.pcm.length / w.rate).toFixed(1)} s`); }
      throw new Error(`${open.length} Sätze ohne Datei, aber ${files.length} Aufnahmen: Dateinamen in der Vorlage eintragen.`);
    }
    open.forEach((row, i) => { row.file = files[i]; });
  }
  return rows;
}
// Seite zum Anhören und Berichtigen; nur als geprüft markierte Zeilen kommen in die Vorlage.
function writeList(dir) {
  const files = fs.readdirSync(dir).filter(n => /-roh\.wav$/.test(n)).sort();
  const rows = files.map(file => {
    const { pcm, rate } = readWav(path.join(dir, file)), heard = path.join(dir, file.replace(/-roh\.wav$/, '-erkannt.txt'));
    return { file, audio: fs.readFileSync(path.join(dir, file)).toString('base64'), info: `${(pcm.length / rate).toFixed(1)} s`, heard: fs.existsSync(heard) ? fs.readFileSync(heard, 'utf8').replace(/\s+/g, ' ').trim() : '' };
  });
  const page = `<!DOCTYPE html><html lang="de"><meta charset="utf-8"><title>Aufnahmen berichtigen</title>
<style>body{font:16px system-ui;max-width:900px;margin:24px auto;padding:0 16px}li{margin:0 0 20px}audio{display:block;width:100%;margin:6px 0}input[type=text]{width:100%;box-sizing:border-box;font:inherit;padding:6px}button{font:inherit;padding:8px 16px}</style>
<h1>Aufnahmen berichtigen</h1>
<p>Anhören, den Text auf das wirklich Gesagte ändern und „geprüft“ anhaken. Im Feld steht, was die Erkennung verstanden hat. Unverständliches nicht anhaken. Ortsnamen und andere Namen zusätzlich in das zweite Feld eintragen, mit Komma getrennt.</p>
<ol id="list"></ol><button id="save">Vorlage speichern</button> <span id="state"></span>
<script>const rows=${JSON.stringify(rows).replace(/</g, '\\u003c')};
for(const row of rows){const li=document.createElement('li');li.append(row.file+' · '+row.info);const a=document.createElement('audio');a.controls=true;a.src='data:audio/wav;base64,'+row.audio;
const field=(label,value)=>{const i=document.createElement('input');i.type='text';i.value=value;i.placeholder=label;i.setAttribute('aria-label',label);return i;};
row.text=field('Gesagter Text',row.heard);row.names=field('Namen (optional)','');const l=document.createElement('label');row.ok=document.createElement('input');row.ok.type='checkbox';l.append(row.ok,' geprüft');li.append(a,row.text,row.names,l);document.getElementById('list').append(li);}
document.getElementById('save').onclick=()=>{const clean=v=>v.replace(/\\s+/g,' ').trim(),done=rows.filter(r=>r.ok.checked&&clean(r.text.value));
if(!done.length){document.getElementById('state').textContent='Noch keine Aufnahme als geprüft markiert.';return;}
const text=done.map(r=>[r.file,clean(r.text.value),'echt',clean(r.names.value)].join('\\t')).join('\\n')+'\\n';const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/tab-separated-values'}));a.download='vorlage.tsv';a.click();
document.getElementById('state').textContent=done.length+' von '+rows.length+' gespeichert';};</script></html>`;
  const out = path.join(dir, 'vorlage-eintragen.html');
  fs.writeFileSync(out, page);
  console.log(`${rows.length} Aufnahmen · ${out}`);
}
function readKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  const lines = fs.readFileSync(path.join(ROOT, 'key.env.local'), 'utf8').split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#'));
  const line = lines.find(s => /^GEMINI_API_KEY\s*=/.test(s));
  return (line ? line.slice(line.indexOf('=') + 1).trim() : lines[0]).replace(/^(['"])(.*)\1$/, '$2');
}

function summarize(results) {
  const groups = new Map();
  for (const r of results) { const k = r.condition + '\t' + r.variant; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  const share = list => (list.length ? `${list.filter(Boolean).length}/${list.length}` : '–');
  const out = ['| Bedingung | Variante | n | Wortfehler | Ja/Nein richtig | Namen | Zahlen | erstes Wort falsch | letztes Wort falsch | leer | erfunden | erstes Modell verworfen | Median ms |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const [key, all] of groups) {
    const rows = all.filter(r => r.ok), [condition, variant] = key.split('\t');
    if (!rows.length) { out.push(`| ${condition} | ${variant} | 0 (${all.length} ohne Ergebnis) |`); continue; }
    const e = rows.reduce((s, r) => s + r.errors, 0), n = rows.reduce((s, r) => s + r.count, 0);
    const ms = rows.map(r => r.ms).sort((a, b) => a - b)[Math.floor(rows.length / 2)];
    out.push(`| ${condition} | ${variant} | ${rows.length}${rows.length < all.length ? ` (${all.length - rows.length} ohne Ergebnis)` : ''} | ${e}/${n} = ${(100 * e / n).toFixed(1)} % | ${share(rows.map(r => r.yesNo).filter(v => v !== null))} | ${share(rows.flatMap(r => r.names))} | ${share(rows.flatMap(r => r.numbers))} | ${share(rows.map(r => r.firstMissing))} | ${share(rows.map(r => r.lastMissing))} | ${share(rows.map(r => r.empty))} | ${share(rows.map(r => r.invented))} | ${share(rows.map(r => /implausible/.test(r.attempts[0])))} | ${ms} |`);
  }
  return out.join('\n');
}

async function compare({ rows, dir, variants, hints = '', maxCalls = 60, repeat = 1, plan = 'paid', key, parallel = 6 }) {
  const { createTrackerVoiceService } = require(path.join(ROOT, 'ga-tracker-client/tracker-voice-service.js'));
  let calls = 0, running = 0;
  const jobs = [];
  for (let rep = 1; rep <= repeat; rep++) for (const row of rows) for (const name of variants) jobs.push({ row, name, rep });
  const results = [];
  await Promise.all(Array.from({ length: parallel }, async () => {
    // Jede Erkennung kann bis zu drei Modelle abrufen: nur beginnen, wenn das noch unter die Grenze passt.
    while (jobs.length && calls + running * 3 + 3 <= maxCalls) {
      const job = jobs.shift(); running++;
      const { row, name, rep } = job, v = variant(name), { pcm, rate } = readWav(path.join(dir, row.file));
      const attempts = [], raw = [];
      // Auch Texte mitlesen, die der Tracker als erfunden verwirft; die Erkennung selbst bleibt unverändert.
      const fetchRemote = async (url, options) => {
        calls++;
        const response = await fetch(url, options), entry = { model: /models\/([^:]+)/.exec(url)[1], text: '' }; raw.push(entry);
        try { entry.text = ((await response.clone().json()).candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join(' '); } catch { /* Fehlerantwort */ }
        return response;
      };
      // Eigener Dienst je Abruf: ein gemerkter Modellausfall soll die nächste Messung nicht verändern.
      const service = createTrackerVoiceService({ provider: 'gemini', apiKey: key, audioCueDirectory: false, geminiPlan: plan, sttPin: v.sttPin, fetchRemote,
        log: line => { const m = /^PAX_STT model=(\S+) status=(\S+)/.exec(line); if (m) attempts.push(m[1] + ':' + m[2]); } });
      const audio = Buffer.from(v.audio(pcm, rate)), t0 = Date.now();
      const r = await service.transcribe({ audio, language: 'de', hints: v.hints ? v.hints(hints, row) : hints });
      results.push({ ...row, variant: name, rep, ok: r.ok, heard: r.text || '', model: r.model || '', attempts, raw, ms: Date.now() - t0, ...judge(row, r.text) });
      running--;
    }
  }));
  const order = new Map(rows.map((row, i) => [row.file, i]));
  results.sort((a, b) => order.get(a.file) - order.get(b.file) || variants.indexOf(a.variant) - variants.indexOf(b.variant) || a.rep - b.rep);
  if (jobs.length) console.log(`Abrufgrenze: ${jobs.length} Erkennungen nicht begonnen`);
  return { results, calls };
}

async function main() {
  const args = {};
  for (let i = 2; i < process.argv.length; i++) { const k = process.argv[i].replace(/^--/, ''); args[k] = process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[++i] : true; }
  if (args.dir && args.list) return writeList(args.dir);
  if (!args.dir || !args.reference) { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(2, 15).join('\n')); process.exit(1); }
  const rows = readReference(args.reference, args.dir);
  const variants = String(args.variants || 'heute').split(',');
  variants.forEach(variant);
  const repeat = Number(args.repeat) || 1, maxCalls = Number(args['max-calls']) || 60, need = rows.length * variants.length * repeat;
  // Stimmt die nachgerechnete Fassung mit der gesendeten überein? (nur bei automatischem Pegel zu erwarten)
  for (const row of rows) {
    const { pcm, rate } = readWav(path.join(args.dir, row.file)), sent = path.join(args.dir, row.file.replace(/-roh\.wav$/, '-gesendet.wav'));
    let match = '';
    if (sent !== path.join(args.dir, row.file) && fs.existsSync(sent)) {
      const b = fs.readFileSync(sent), same = make => {
        const a = Buffer.from(make(pcm, rate));
        if (a.length !== b.length) return false;
        for (let i = 44; i + 1 < a.length; i += 2) if (Math.abs(a.readInt16LE(i) - b.readInt16LE(i)) > 32) return false;
        return true;
      };
      match = same(today) ? ' · gesendet = nachgerechnet' : same(VARIANTS.tiefpass.audio) ? ' · gesendet = nachgerechnet mit Tiefpass' : ' · gesendet weicht ab (Pegel von Hand oder andere Version?)';
    }
    const lvl = capture.levelAudio(pcm, { mode: 'auto' });
    console.log(`${row.file} · ${row.condition} · ${(pcm.length / rate).toFixed(2)} s @ ${rate} · Spitze ${lvl.rawPeakDb} dB · Sprache ${speechDb(pcm, rate).toFixed(0)} dB, nach Pegeln ${speechDb(lvl.output, rate).toFixed(0)} dB${match}`);
  }
  console.log(`${need} Erkennungen, Abrufgrenze ${maxCalls}`);
  if (args.dry) return;
  const hints = args.hints && args.hints !== true ? 'Namen, die vorkommen koennen: ' + args.hints : '';
  const { results, calls } = await compare({ rows, dir: args.dir, variants, hints, maxCalls, repeat, plan: args.plan || 'paid', key: readKey() });
  const text = ['# Erkennungsvergleich', '', `Hilfe: ${hints || '(keine)'}`, '', summarize(results), '', '## Einzelne Sätze', '',
    ...results.map(r => `- ${r.condition} · ${r.variant} · „${r.text}“ → ${r.ok ? `„${r.heard}“` : 'kein Ergebnis'} · ${r.errors} Fehler · ${r.attempts.join(', ')} · ${r.ms} ms${r.raw.slice(0, -1).map(x => `\n  - verworfen (${x.model}, ${x.text.length} Zeichen): „${x.text.replace(/\s+/g, ' ').slice(0, 300)}“`).join('')}`)].join('\n');
  const out = args.out || path.join(args.dir, 'vergleich-' + new Date().toISOString().slice(0, 16).replace(':', ''));
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'vergleich.md'), text + '\n');
  fs.writeFileSync(path.join(out, 'vergleich.json'), JSON.stringify({ calls, hints, results }, null, 1));
  console.log(`\n${summarize(results)}\n\n${calls} Abrufe · ${path.join(out, 'vergleich.md')}`);
}

module.exports = { readKey, encodeWav, readWav, writeWav, lowpass, speechDb, levelBySpeech, denoise, words, wordErrors, judge, VARIANTS, variant };
if (require.main === module) main().catch(error => { console.error('Fehler: ' + error.message); process.exit(1); });
