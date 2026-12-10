'use strict';
// Notizen des Pax (User 10.12.2026): Der Pilot bittet den Pax per Intercom, sich etwas zu merken
// („merk dir die Frequenz von Freiburg, 118.255“). Die KI erkennt das selbst (Aktion remember), bestaetigt
// hoerbar mit Inhalt und Zusammenhang, und die Mission legt Frage + Bestaetigung hier ab. Bei spaeteren
// Intercom-Fragen stehen die Notizen im Hintergrund.
// - Lokal in einer Datei im Tracker-Datenordner, damit ein Tracker-Neustart mitten im Flug nichts verliert.
// - Gilt fuer einen Missionslauf (runId): ein neuer Lauf beginnt leer, die alte Datei wird ueberschrieben;
//   clear() loescht sie am Missionsende.
// - Nie in Logs, Cloud oder Relay: enthaelt Worte des Piloten.

const fs = require('fs');
const path = require('path');

const FILE_NAME = 'pax-notes.json';
const MAX_NOTES = 12;
const MAX_TEXT = 240;

function clean(value) { return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT); }

function createPaxNotesStore(options = {}) {
  const directory = typeof options.directory === 'string' && options.directory ? options.directory : null;
  const file = directory ? path.join(directory, FILE_NAME) : null;
  let cache = null; // { runId, notes: [{ question, answer, at }] }

  function read() {
    if (cache) return cache;
    cache = { runId: '', notes: [] };
    if (!file) return cache;
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (parsed && typeof parsed.runId === 'string' && Array.isArray(parsed.notes)) {
        cache = { runId: parsed.runId, notes: parsed.notes.map(note => ({ question: clean(note?.question), answer: clean(note?.answer),
          at: Number(note?.at) || 0 })).filter(note => note.question || note.answer).slice(-MAX_NOTES) };
      }
    } catch (_) {}
    return cache;
  }

  function write(state) {
    cache = state;
    if (!file) return true;
    try {
      fs.mkdirSync(directory, { recursive: true });
      const temp = `${file}.tmp`;
      fs.writeFileSync(temp, JSON.stringify(state), 'utf8');
      fs.renameSync(temp, file);
      return true;
    } catch (_) { return false; }
  }

  function list(runId) {
    const state = read();
    return runId && state.runId === String(runId) ? state.notes.slice() : [];
  }

  function add(runId, note = {}) {
    const id = String(runId || '');
    if (!id) return { ok: false, count: 0 };
    const entry = { question: clean(note.question), answer: clean(note.answer), at: Number(note.at) || Date.now() };
    if (!entry.question && !entry.answer) return { ok: false, count: list(id).length };
    const state = read();
    const notes = (state.runId === id ? state.notes : []).concat(entry).slice(-MAX_NOTES);
    const ok = write({ runId: id, notes });
    return { ok, count: notes.length };
  }

  function clear() {
    cache = { runId: '', notes: [] };
    if (!file) return;
    try { fs.unlinkSync(file); } catch (_) {}
  }

  return { list, add, clear };
}

module.exports = { createPaxNotesStore, MAX_NOTES };
