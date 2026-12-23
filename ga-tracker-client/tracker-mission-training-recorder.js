'use strict';

// Rohverlauf der Flugschul-Versuche (docs/Training Fluglehrer Plan.md §7a): zwei Werte je Sekunde.
// - Eine Datei je Versuch im Tracker-Datenordner, nur lokal, nie in Logs, Cloud oder Missionsstand.
// - Begrenzt: MAX_SAMPLES je Versuch, MAX_FILES insgesamt (die aeltesten werden geloescht).
// - Der Verlauf liegt bis zum Ende des Versuchs im Speicher. Bricht der Tracker ab, wird neu geflogen.
// - Fehler beim Schreiben stoeren weder Messung noch Mission.
const fs = require('fs');
const path = require('path');

const SCHEMA = 'ga.trainingAttemptTrack.v1';
const MIN_GAP_MS = 450;
const MAX_SAMPLES = 3600;
const MAX_FILES = 40;
const FILE_PATTERN = /^attempt-\d{13}-[\w-]+\.json$/;
const FIELDS = ['t', 'phase', 'lat', 'lon', 'headingDeg', 'altFt', 'aglFt', 'bankDeg', 'pitchDeg', 'iasKts', 'vsFpm', 'gForce',
  'aoaDeg', 'stall', 'windKts', 'windDeg', 'turbulencePct'];

const round = (value, digits) => typeof value === 'number' && Number.isFinite(value) ? Number(value.toFixed(digits)) : null;

function createRecorder({ directory = null, log = () => {} } = {}) {
  let current = null; // { key, header, samples, lastAt }
  let writing = Promise.resolve();

  function write(record) {
    const id = String(record.exerciseId || 'exercise').replace(/[^\w-]/g, '_').slice(0, 40);
    const name = `attempt-${String(Math.max(0, Math.round(record.startedAt))).padStart(13, '0')}-${id}-${record.attempt}.json`;
    writing = writing.then(async () => {
      await fs.promises.mkdir(directory, { recursive: true });
      const file = path.join(directory, name);
      await fs.promises.writeFile(`${file}.tmp`, JSON.stringify(record), 'utf8');
      await fs.promises.rename(`${file}.tmp`, file);
      const files = (await fs.promises.readdir(directory)).filter(entry => FILE_PATTERN.test(entry)).sort();
      for (const old of files.slice(0, Math.max(0, files.length - MAX_FILES))) await fs.promises.unlink(path.join(directory, old));
    }).catch(error => { try { log(`TRAINING_ATTEMPT_WRITE_FAILED code=${error?.code || 'unknown'}`); } catch (_) {} });
  }

  // Nach jedem Schritt der Trainings-Laufzeit: haengt einen Messwert an oder schliesst den Versuch ab.
  function track(recipe, state, sample = null, source = sample) {
    if (!directory) return;
    try {
      const raw = state.checkpoint.procedureState.activeState;
      const active = raw.active;
      const index = active ? raw.activeIndex : current?.index;
      const attempt = raw.exercises[index]?.attempts;
      const key = active ? `${recipe.missionId}:${index}:${attempt}:${active.startedAt}` : null;
      if (current && key !== current.key) {
        const reports = raw.exercises[current.index]?.reports || [];
        const report = current.missionId === recipe.missionId
          ? reports.find(entry => entry.attempt === current.attempt && entry.startedAt === current.startedAt) : null;
        if (sample) append(sample, source, current.phase, true);
        write({ schema: SCHEMA, missionId: current.missionId, exerciseId: current.exerciseId, exerciseType: current.exerciseType,
          attempt: current.attempt, startedAt: current.startedAt, sources: current.sources, truncated: current.truncated,
          report: report || null, fields: FIELDS, samples: current.samples });
        current = null;
      }
      if (!active) return;
      if (!current) current = { key, index, attempt, missionId: recipe.missionId, exerciseId: active.exerciseId,
        exerciseType: active.exerciseType, startedAt: active.startedAt, sources: state.coaching?.sources || null,
        samples: [], lastAt: null, truncated: false };
      current.phase = active.phase;
      if (sample) append(sample, source, active.phase, false);
    } catch (_) {}
  }

  function append(sample, source, phase, last) {
    const at = Number(sample.observedAt);
    if (current.lastAt !== null && (at <= current.lastAt || (!last && at - current.lastAt < MIN_GAP_MS))) return;
    if (current.samples.length >= MAX_SAMPLES) { current.truncated = true; return; }
    current.lastAt = at;
    current.samples.push([at, phase, round(source?.lat, 6), round(source?.lon, 6), round(sample.hdg, 1), round(sample.altFt, 0),
      round(sample.aglFt, 0), round(sample.bankDeg, 1), round(sample.pitchDeg, 1), round(sample.iasKts, 1), round(sample.vsFpm, 0),
      round(sample.gForce, 2), round(sample.aoaDeg, 1), sample.stallState == null ? null : Number(Boolean(sample.stallState)),
      round(source?.windKts, 1), round(source?.windDeg, 0), round(source?.turbulencePct, 0)]);
  }

  return { track, flush: () => writing };
}

// Der Missionsprozess fuehrt genau eine Mission; ohne configure() wird nichts aufgezeichnet.
let shared = createRecorder();
module.exports = { createRecorder, FIELDS, MAX_FILES, MAX_SAMPLES,
  configure(options) { shared = createRecorder(options); },
  track: (...args) => shared.track(...args), flush: () => shared.flush() };
