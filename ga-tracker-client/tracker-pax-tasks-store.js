'use strict';
// Geplante Aufgaben des Pax (docs/Pax Tasks.md): offene Aufgaben je Missionslauf.
// - Lokal im Tracker-Datenordner (pax-notes/), damit ein Tracker-Neustart mitten im Flug nichts verliert.
// - Enthaelt Worte des Piloten: nie in Logs, Cloud oder Relay.
// - Ein neuer Lauf beginnt leer; clear() loescht die Datei am Missionsende.
// Gespeichert wird der Zustand der Engine (mission-pax-task-engine.js) und ihre Laufzeit t (s ohne Pause).

const fs = require('fs');
const path = require('path');

const FILE_NAME = 'pax-tasks.json';
// Im Takt aendert sich nur wenig (Zeiten, Wachen): hoechstens alle so viele ms auf die Platte.
const PERSIST_MS = 15000;

function createPaxTasksStore(options = {}) {
  const directory = typeof options.directory === 'string' && options.directory ? options.directory : null;
  const file = directory ? path.join(directory, FILE_NAME) : null;
  let cache = null; // { runId, t, engine: { tasks, nextId } }
  let lastPersistAt = 0;

  function read() {
    if (cache) return cache;
    cache = { runId: '', t: 0, engine: { tasks: [], nextId: 1 } };
    if (!file) return cache;
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (parsed && typeof parsed.runId === 'string' && parsed.engine && Array.isArray(parsed.engine.tasks)) {
        cache = { runId: parsed.runId, t: Number(parsed.t) || 0, engine: { tasks: parsed.engine.tasks.slice(0, 8), nextId: Number(parsed.engine.nextId) || 1 } };
      }
    } catch (_) {}
    return cache;
  }

  function persist(at) {
    lastPersistAt = at;
    if (!file) return true;
    try {
      fs.mkdirSync(directory, { recursive: true });
      const temp = `${file}.tmp`;
      fs.writeFileSync(temp, JSON.stringify(cache), 'utf8');
      fs.renameSync(temp, file);
      return true;
    } catch (_) { return false; }
  }

  // Zustand fuer diesen Lauf, sonst leer.
  function load(runId) {
    const state = read();
    return state.runId && state.runId === String(runId || '') ? { t: state.t, engine: JSON.parse(JSON.stringify(state.engine)) } : { t: 0, engine: { tasks: [], nextId: 1 } };
  }

  // force: sofort auf die Platte (neue/geaenderte/erledigte Aufgabe); sonst gedrosselt.
  function save(runId, value = {}, at = Date.now(), force = false) {
    const id = String(runId || '');
    if (!id) return false;
    cache = { runId: id, t: Number(value.t) || 0, engine: value.engine && Array.isArray(value.engine.tasks) ? value.engine : { tasks: [], nextId: 1 } };
    if (force || at - lastPersistAt >= PERSIST_MS) return persist(at);
    return true;
  }

  function clear() {
    cache = { runId: '', t: 0, engine: { tasks: [], nextId: 1 } };
    if (!file) return;
    try { fs.unlinkSync(file); } catch (_) {}
  }

  return { load, save, clear };
}

module.exports = { createPaxTasksStore, FILE_NAME };
