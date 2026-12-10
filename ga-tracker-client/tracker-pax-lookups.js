'use strict';
// Daten fuer die gezielten Blicke des Pax (Katalog PAX_LOOKUPS in mission-pax-intent-core.js, v699).
// Hier entstehen nur Datenzeilen aus dem, was der Pilot selbst sieht (Missionsmenue, Radio-Menue);
// keine Anweisungen, keine Koordinaten, keine versteckten Missionsausgaenge.

const RADIO_LIST_SCHEMA = 'ga.radio-list.v1';
const RADIO_LIST_MAX_AGE_MS = 30 * 60 * 1000;

const text = (value, max = 80) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
const finite = value => (value === null || value === undefined || value === '' ? null : (Number.isFinite(Number(value)) ? Number(value) : null));

function cleanFreqs(rows, max = 6) {
  return (Array.isArray(rows) ? rows : []).map(row => ({ label: text(row && row.label, 40) || 'Freq', value: text(row && row.value, 30) }))
    .filter(row => row.value).slice(0, max);
}

function cleanAirport(apt) {
  if (!apt || typeof apt !== 'object' || !text(apt.icao, 8)) return null;
  const routeDistNm = finite(apt.routeDistNm);
  return { icao: text(apt.icao, 8).toUpperCase(), name: text(apt.name, 60), freqs: cleanFreqs(apt.freqs),
    ...(routeDistNm != null ? { routeDistNm: Math.max(0, Math.round(routeDistNm * 10) / 10) } : {}) };
}

// Liste aus dem EFB (checklists.js gaRadioListSnapshot); alles Unbekannte faellt weg.
function normalizeRadioList(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object' || raw.schema !== RADIO_LIST_SCHEMA) return null;
  const list = {
    schema: RADIO_LIST_SCHEMA,
    routeKey: text(raw.routeKey, 400),
    generatedAt: Math.min(now, finite(raw.generatedAt) || now),
    receivedAt: now,
    dep: cleanAirport(raw.dep),
    dest: cleanAirport(raw.dest),
    enroute: (Array.isArray(raw.enroute) ? raw.enroute : []).slice(0, 12)
      .map(row => ({ title: text(row && row.title, 80), meta: text(row && row.meta, 80), freqs: cleanFreqs(row && row.freqs) }))
      .filter(row => row.title && row.freqs.length),
    airports: (Array.isArray(raw.airports) ? raw.airports : []).slice(0, 10).map(cleanAirport).filter(Boolean),
    navaids: (Array.isArray(raw.navaids) ? raw.navaids : []).slice(0, 12).map(nav => ({
      type: text(nav && nav.type, 30) || 'Funkfeuer', ident: text(nav && nav.ident, 10), name: text(nav && nav.name, 60),
      freq: text(nav && nav.freq, 20), routeDistNm: finite(nav && nav.routeDistNm) })).filter(nav => nav.freq && (nav.ident || nav.name))
  };
  return list;
}

function frequencyCount(list) {
  if (!list) return 0;
  const airport = apt => (apt ? apt.freqs.length : 0);
  return airport(list.dep) + airport(list.dest) + list.enroute.reduce((sum, row) => sum + row.freqs.length, 0)
    + list.airports.reduce((sum, apt) => sum + airport(apt), 0) + list.navaids.length;
}

function radioListUsable(list, now = Date.now()) {
  return Boolean(list && now - (list.receivedAt || 0) <= RADIO_LIST_MAX_AGE_MS && frequencyCount(list) > 0);
}

const freqText = freqs => freqs.map(row => `${row.label} ${row.value.replace('.', ',')}`).join(', ');
const nm = value => (value == null ? '' : ` (${String(value).replace('.', ',')} NM neben der Route)`);

function radioListText(list) {
  if (!list) return '';
  const lines = [];
  const airport = (label, apt) => {
    if (apt && apt.freqs.length) lines.push(`${label}: ${apt.icao}${apt.name ? ` ${apt.name}` : ''}: ${freqText(apt.freqs)}`);
  };
  airport('Start', list.dep);
  if (list.enroute.length) lines.push(`Enroute / FIS: ${list.enroute.map(row => `${row.title}${row.meta ? ` (${row.meta})` : ''}: ${freqText(row.freqs)}`).join('; ')}`);
  const airports = list.airports.filter(apt => apt.freqs.length);
  if (airports.length) lines.push(`Plaetze entlang der Route: ${airports.map(apt => `${apt.icao}${apt.name ? ` ${apt.name}` : ''}${nm(apt.routeDistNm)}: ${freqText(apt.freqs)}`).join('; ')}`);
  const pending = list.airports.filter(apt => !apt.freqs.length).map(apt => apt.icao);
  if (pending.length) lines.push(`Ohne Frequenz auf der Liste: ${pending.join(', ')}`);
  if (list.navaids.length) lines.push(`Funkfeuer: ${list.navaids.map(nav => `${nav.type} ${nav.ident}${nav.name ? ` ${nav.name}` : ''}${nm(nav.routeDistNm)}: ${nav.freq.replace('.', ',')}`).join('; ')}`);
  airport('Ziel', list.dest);
  return lines.length ? `Funk-Liste (Radio-Menue):\n${lines.map(line => `- ${line}`).join('\n')}` : '';
}

// Missionsstatus wie im Missionsmenue des EFB (tracker-efb-mission-view-core.js, view): Status, aktuelle
// Aufgabe, Fortschritt, Anforderungen, Hinweise. Ohne Prozentwerte; versteckte Ausgaenge stehen nicht in der Ansicht.
function missionStatusText(projected) {
  const view = projected && typeof projected === 'object' ? (projected.view || projected) : null;
  if (!view || typeof view !== 'object') return '';
  const rows = list => (Array.isArray(list) ? list : []).slice(0, 8)
    .map(row => [text(row && row.label, 60), text(row && row.detail, 160)].filter(Boolean).join(': ')).filter(Boolean);
  const lines = [];
  if (text(view.status, 80)) lines.push(`Status: ${text(view.status, 80)}`);
  if (text(view.currentTask, 200)) lines.push(`Aktuelle Aufgabe: ${text(view.currentTask, 200)}`);
  const progress = rows(view.progress);
  if (progress.length) lines.push(`Fortschritt: ${progress.join('; ')}`);
  const requirements = rows(view.requirements);
  if (requirements.length) lines.push(`Anforderungen: ${requirements.join('; ')}`);
  const feedback = rows(view.feedback);
  if (feedback.length) lines.push(`Hinweise: ${feedback.join('; ')}`);
  return lines.length ? `Missionsstatus (Missionsmenue):\n${lines.map(line => `- ${line}`).join('\n')}` : '';
}

module.exports = { RADIO_LIST_SCHEMA, RADIO_LIST_MAX_AGE_MS, normalizeRadioList, radioListUsable, radioListText, frequencyCount, missionStatusText };
