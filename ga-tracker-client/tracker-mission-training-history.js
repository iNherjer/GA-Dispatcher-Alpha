'use strict';

// Noten der letzten Trainingsflüge und der Übungsvorschlag daraus (docs/Training Fluglehrer Plan.md §7c).
// - Eine Datei auf diesem Rechner, nie in Logs, Cloud oder Missionsstand. Je Übungsart die letzten KEEP Versuche.
// - Was zuerst vorgeschlagen wird, rechnet allein dieser Code; ohne Verlauf gilt die Reihenfolge der Mission.
// - Der Vorschlag wird beim Anlegen des Trainings einmal festgelegt und liegt dann im Missionsstand.
// - Fehler beim Lesen oder Schreiben stören weder Messung noch Mission.
const fs = require('fs');
const path = require('path');
const procedure = require('../mission-training-core.js').create({}, { now: () => 0 });

const SCHEMA = 'ga.trainingHistory.v1';
const FILE_NAME = 'training-history.json';
const KEEP = 5;
// Vom Piloten oder vom Simulator abgebrochene Versuche sagen nichts über das Können.
const SKIPPED = new Set(['aborted', 'interrupted']);
// Schwächste zuerst; nie geflogene stehen zwischen durchschnittlich und gut.
const WEIGHT = { invalid: 3, poor: 3, average: 2, good: 0 }, UNKNOWN = 1;

/** Übungsart: Der steile Vollkreis ist eine andere Übung als der flache. */
function skill(exercise) {
  const ex = procedure.normalizeExercise(exercise);
  return ex.type === 'constant_bank_360' && Number(ex.targetBankDeg) >= 40 ? 'constant_bank_360_steep' : ex.type;
}
const level = grade => procedure.grading.grades.indexOf(grade);

/** Bester Versuch der letzten Mission, in der diese Übungsart geflogen wurde; null ohne Verlauf. */
function latest(entries) {
  const last = entries?.[entries.length - 1];
  return last ? entries.filter(entry => entry.missionId === last.missionId).reduce((a, b) => (level(b.grade) <= level(a.grade) ? b : a)) : null;
}

/** Reihenfolge und Gründe für die Übungen einer Mission. */
function suggest(exercises, skills = {}) {
  const rows = exercises.map(ex => ({ id: ex.id, last: latest(skills[skill(ex)]) }));
  const weight = row => (row.last ? WEIGHT[row.last.grade] : UNKNOWN);
  const known = rows.some(row => row.last);
  return { ids: (known ? [...rows].sort((a, b) => weight(b) - weight(a)) : rows).map(row => row.id),
    last: Object.fromEntries(rows.filter(row => row.last).map(row => [row.id, { grade: row.last.grade, reason: row.last.reason }])) };
}

function clean(data) {
  const skills = {};
  if (data?.schema !== SCHEMA || !data.skills || typeof data.skills !== 'object') return skills;
  for (const [key, entries] of Object.entries(data.skills)) {
    if (!Array.isArray(entries)) continue;
    const valid = entries.filter(entry => entry && level(entry.grade) >= 0 && Number.isFinite(entry.startedAt))
      .map(entry => ({ missionId: String(entry.missionId || ''), exerciseId: String(entry.exerciseId || ''), startedAt: entry.startedAt,
        grade: entry.grade, reason: String(entry.reason || '') })).slice(-KEEP);
    if (valid.length) skills[key] = valid;
  }
  return skills;
}

function createHistory({ directory = null, log = () => {} } = {}) {
  let skills = null, writing = Promise.resolve();
  const seen = new Set();
  const report = (what, error) => { try { log(`TRAINING_HISTORY_${what}_FAILED code=${error?.code || error?.name || 'unknown'}`); } catch (_) {} };

  function load() {
    if (skills) return skills;
    try { skills = clean(JSON.parse(fs.readFileSync(path.join(directory, FILE_NAME), 'utf8'))); }
    catch (error) { if (error?.code !== 'ENOENT') report('READ', error); skills = {}; }
    return skills;
  }
  function save() {
    const text = JSON.stringify({ schema: SCHEMA, skills });
    writing = writing.then(async () => {
      await fs.promises.mkdir(directory, { recursive: true });
      const file = path.join(directory, FILE_NAME);
      await fs.promises.writeFile(`${file}.tmp`, text, 'utf8');
      await fs.promises.rename(`${file}.tmp`, file);
    }).catch(error => report('WRITE', error));
  }

  /** Vorschlag für ein neues Training; null, wenn kein Verlauf geführt wird. */
  function plan(exercises) {
    if (!directory) return null;
    try { return suggest(exercises, load()); } catch (error) { report('PLAN', error); return null; }
  }

  /** Nach jedem Schritt der Trainings-Laufzeit: übernimmt neu abgeschlossene Versuche. */
  function track(recipe, state) {
    if (!directory) return;
    try {
      const raw = state.checkpoint.procedureState.activeState;
      let changed = false;
      raw.exercises.forEach((rec, index) => (rec.reports || []).forEach(item => {
        const key = `${recipe.missionId}:${rec.id}:${item.startedAt}`;
        if (seen.has(key)) return;
        seen.add(key);
        if (SKIPPED.has(item.incomplete) || level(item.grade) < 0) return;
        const all = load(), name = skill(recipe.trainingRecipe.exercises[index]), entries = all[name] || [];
        // Nach einem Neustart des Trackers stehen dieselben Berichte noch im Missionsstand.
        if (entries.some(entry => entry.startedAt === item.startedAt && entry.exerciseId === rec.id && entry.missionId === recipe.missionId)) return;
        if (entries.length >= KEEP && item.startedAt < entries[0].startedAt) return;
        all[name] = [...entries, { missionId: recipe.missionId, exerciseId: rec.id, startedAt: item.startedAt, grade: item.grade, reason: item.reason || '' }]
          .sort((a, b) => a.startedAt - b.startedAt).slice(-KEEP);
        changed = true;
      }));
      if (changed) save();
    } catch (error) { report('TRACK', error); }
  }
  return { plan, track, flush: () => writing };
}

// Der Missionsprozess führt genau eine Mission; ohne configure() gibt es weder Verlauf noch Vorschlag.
let shared = createHistory();
module.exports = { createHistory, suggest, skill, FILE_NAME, KEEP,
  configure(options) { shared = createHistory(options); },
  plan: (...args) => shared.plan(...args), track: (...args) => shared.track(...args), flush: () => shared.flush() };
