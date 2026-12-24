'use strict';
// Rohverlauf eines Freiflugs mit rund zwei Messwerten je Sekunde, gleiches Zeilenformat wie das Missions-Flugprotokoll.
// Datei: flightlogs/free-<startTs>.jsonl, der Name entspricht der runId im Flugbuch. Nur lokal, nie in Cloud oder Debug-Log.
// - Begrenzt: MAX_SAMPLES je Flug, MAX_FILES insgesamt (die aeltesten werden geloescht).
// - Von einer Pause bleiben nur der erste und der letzte Messwert.
// - Schreibt gebuendelt und nebenbei. Fehler stoeren weder Flugbuch noch Tracker.
const fs = require('fs');
const path = require('path');
const { LOG_SCHEMA, telemetrySample } = require('./tracker-flight-log-store.js');

const MAX_FILES = 20;
const MAX_SAMPLES = 40000; // gut 5 h
const BATCH_LINES = 20;    // rund alle 10 s auf die Platte
const FILE_PATTERN = /^free-\d+\.jsonl$/;

function createFreeFlightRawLog(options = {}) {
  const directory = path.resolve(options.directory);
  const maxFiles = Math.max(1, Number(options.maxFiles) || MAX_FILES);
  const maxSamples = Math.max(1, Number(options.maxSamples) || MAX_SAMPLES);
  const log = typeof options.log === 'function' ? options.log : () => {};
  let current = null; // { id, file, lines, count, held }
  let writing = Promise.resolve();
  let failed = false;

  const report = error => {
    if (failed || error?.code === 'ENOENT') return;
    failed = true;
    log(`FREE_FLIGHT_RAW_ERROR code=${error?.code || 'unknown'}`);
  };
  const enqueue = job => { writing = writing.then(job).catch(report); };

  const prune = async () => {
    const names = (await fs.promises.readdir(directory)).filter(name => FILE_PATTERN.test(name))
      .sort((a, b) => Number(a.slice(5, -6)) - Number(b.slice(5, -6)));
    for (const name of names.slice(0, Math.max(0, names.length - maxFiles))) await fs.promises.unlink(path.join(directory, name));
  };

  const writeOut = () => {
    if (!current?.lines.length) return;
    const { file, lines } = current;
    current.lines = [];
    enqueue(() => fs.promises.appendFile(file, lines.join(''), 'utf8'));
  };

  const push = sample => {
    if (current.count >= maxSamples) return;
    current.count += 1;
    current.lines.push(`${JSON.stringify({ type: 'telemetry', phase: 'free', sample })}\n`);
  };

  const begin = startTs => {
    const id = `free-${startTs}`;
    const file = path.join(directory, `${id}.jsonl`);
    current = { id, file, lines: [], count: 0, held: null, paused: false };
    // Nach einem Tracker-Neustart im selben Flug wird die vorhandene Datei fortgesetzt.
    if (!fs.existsSync(file)) {
      current.lines.push(`${JSON.stringify({ schema: LOG_SCHEMA, version: 1, type: 'run_started', kind: 'free', runId: id, recordedAt: startTs })}\n`);
    }
    writeOut();
    enqueue(prune);
  };

  // startTs: Beginn des laufenden Freiflugs aus dem Flugschreiber.
  const record = (startTs, source) => {
    if (current?.id !== `free-${startTs}`) begin(startTs);
    const sample = telemetrySample(source);
    const paused = sample.simPaused || sample.inMenuOrMap;
    if (paused && current.paused) { current.held = sample; return; }
    if (current.held) { push(current.held); current.held = null; }
    current.paused = paused;
    push(sample);
    if (current.lines.length >= BATCH_LINES) writeOut();
  };

  // keep: Der Flug steht im Flugbuch. Verworfene Fluege hinterlassen keine Datei.
  const end = (keep, { sync = false } = {}) => {
    if (!current) return;
    const { id, file, count } = current;
    if (keep && sync) {
      // Tracker-Ende: Fuer die Warteschlange ist keine Zeit mehr.
      try { fs.appendFileSync(file, current.lines.join(''), 'utf8'); } catch (error) { report(error); }
    } else if (keep) writeOut();
    else if (sync) { try { fs.unlinkSync(file); } catch (error) { report(error); } }
    else enqueue(() => fs.promises.unlink(file));
    current = null;
    if (keep) log(`FREE_FLIGHT_RAW_SAVED id=${id} samples=${count}`);
  };

  return Object.freeze({ record, end, activeId: () => current?.id || null, idle: () => writing });
}

module.exports = { MAX_FILES, MAX_SAMPLES, createFreeFlightRawLog };
