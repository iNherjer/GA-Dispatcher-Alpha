'use strict';
// Geplante Aufgaben des Pax (User 10.12.2026, mission-pax-reminder-core.js): offene Erinnerungen je Missionslauf.
// - Lokal im Tracker-Datenordner, damit ein Tracker-Neustart mitten im Flug nichts verliert (wie pax-notes.json).
// - Enthaelt Worte des Piloten: nie in Logs, Cloud oder Relay.
// - Ein neuer Lauf beginnt leer; clear() loescht die Datei am Missionsende.

const fs = require('fs');
const path = require('path');
const reminderCore = require('../mission-pax-reminder-core.js');

const FILE_NAME = 'pax-reminders.json';
const MAX_TEXT = 240;
// Zeit-Erinnerungen: Restzeit hoechstens alle so viele ms auf die Platte (sonst bei jedem Takt).
const TICK_PERSIST_MS = 15000;

function clean(value, max = MAX_TEXT) { return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max); }

function normalize(item = {}) {
  const trigger = item.trigger && typeof item.trigger === 'object' ? item.trigger : null;
  if (!trigger || !['time', 'waypoint', 'destination', 'airspace'].includes(trigger.type)) return null;
  return { id: clean(item.id, 60), trigger: JSON.parse(JSON.stringify(trigger)), task: clean(item.task, 160), lookup: item.lookup === 'radio' ? 'radio' : '',
    question: clean(item.question), answer: clean(item.answer), createdAt: Number(item.createdAt) || 0,
    remainingMs: Number.isFinite(Number(item.remainingMs)) ? Number(item.remainingMs) : null,
    announced: Array.isArray(item.announced) ? item.announced.map(id => clean(id, 140)).filter(Boolean).slice(-40) : [] };
}

function createPaxRemindersStore(options = {}) {
  const directory = typeof options.directory === 'string' && options.directory ? options.directory : null;
  const file = directory ? path.join(directory, FILE_NAME) : null;
  let cache = null; // { runId, items: [...] }
  let lastPersistAt = 0;

  function read() {
    if (cache) return cache;
    cache = { runId: '', items: [] };
    if (!file) return cache;
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (parsed && typeof parsed.runId === 'string' && Array.isArray(parsed.items)) {
        cache = { runId: parsed.runId, items: parsed.items.map(normalize).filter(Boolean).slice(0, reminderCore.MAX_ACTIVE) };
      }
    } catch (_) {}
    return cache;
  }

  function write(state, at = Date.now()) {
    cache = state;
    lastPersistAt = at;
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
    return runId && state.runId === String(runId) ? state.items.slice() : [];
  }

  function add(runId, item = {}) {
    const id = String(runId || '');
    const entry = normalize(item);
    if (!id || !entry) return { ok: false, count: list(id).length };
    const state = read();
    const items = state.runId === id ? state.items.slice() : [];
    if (items.length >= reminderCore.MAX_ACTIVE) return { ok: false, count: items.length, reason: 'full' };
    items.push(entry);
    return { ok: write({ runId: id, items }), count: items.length };
  }

  function remove(runId, reminderId) {
    const state = read();
    if (state.runId !== String(runId || '')) return { ok: false, count: 0 };
    const items = state.items.filter(item => item.id !== reminderId);
    write({ runId: state.runId, items });
    return { ok: items.length !== state.items.length, count: items.length };
  }

  // Aenderung an einem Eintrag (Restzeit, gemeldete Luftraeume). persist=false: nur im Speicher, gedrosselt auf Platte.
  function update(runId, reminderId, change = {}, at = Date.now(), force = false) {
    const state = read();
    if (state.runId !== String(runId || '')) return false;
    const items = state.items.map(item => (item.id === reminderId ? normalize({ ...item, ...change }) || item : item));
    if (force || at - lastPersistAt >= TICK_PERSIST_MS) write({ runId: state.runId, items }, at);
    else cache = { runId: state.runId, items };
    return true;
  }

  function clear() {
    cache = { runId: '', items: [] };
    if (!file) return;
    try { fs.unlinkSync(file); } catch (_) {}
  }

  return { list, add, remove, update, clear };
}

module.exports = { createPaxRemindersStore, FILE_NAME };
