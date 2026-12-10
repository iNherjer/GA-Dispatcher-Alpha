'use strict';
// Geplante Aufgaben des Pax (User 10.12.2026): Der Pilot bittet per Intercom „erinner mich in 5 Minuten, den Tank
// zu wechseln“, „sag mir 10 NM vor dem Ziel dessen Frequenz“ oder „sag Bescheid, bevor wir in einen Luftraum
// fliegen“. Die KI erkennt das selbst (Aktion set_reminder) und schreibt den Ausloeser in eine feste Kurzform;
// dieser Kern prueft sie, der Tracker (Adapter) loest aus, und der Pax meldet sich dann von selbst.
// Luftraum-Infos gibt es nur auf Nachfrage (User 10.12.2026): ohne Auftrag meldet der Pax keine Luftraeume.

const MAX_ACTIVE = 5;
const MAX_TASK = 160;
// Wegpunkte im Prompt (lange Routen: nur die ersten; „naechster“ deckt den Rest ab).
const MAX_LISTED_WAYPOINTS = 15;
const TIME_MIN = 1;
const TIME_MAX = 180;
const DEST_MIN_NM = 0.5;
const DEST_MAX_NM = 150;
// „Kurz vor der Landung“ = so viele NM vor dem Ziel (festgelegt, damit es jedes Mal gleich gilt).
const LANDING_NM = 5;
// Luftraum: Vorausschau entlang des Kurses.
const AIRSPACE_LOOKAHEAD_S = 120;

// Luftraumarten, wie die KI sie schreibt; Typen/Klassen aus dem OpenAIP-Datensatz (tracker-efb-map-context.js).
const AIRSPACE_KINDS = Object.freeze(['alle', 'ctr', 'c', 'd', 'tmz', 'rmz', 'sperr', 'gefahr']);
const KIND_LABEL = Object.freeze({ alle: 'Luftraum', ctr: 'Kontrollzone', c: 'Luftraum C', d: 'Luftraum D', tmz: 'TMZ', rmz: 'RMZ',
  sperr: 'Sperrgebiet', gefahr: 'Gefahrengebiet' });

function airspaceKind(airspace = {}) {
  const type = Number(airspace.type);
  const classIndex = Number(airspace.icaoClass);
  const letter = Number.isInteger(classIndex) && classIndex >= 0 && classIndex <= 6 ? 'ABCDEFG'[classIndex] : '';
  if (type === 4) return 'ctr';
  if (type === 1 || type === 3) return 'sperr';
  if (type === 2) return 'gefahr';
  if (type === 5 || type === 27) return 'tmz';
  if (type === 6 || type === 28) return 'rmz';
  if ([0, 7, 26].includes(type) && (letter === 'C' || letter === 'D')) return letter.toLowerCase();
  if ([0, 7, 26].includes(type) && (letter === 'A' || letter === 'B')) return 'c'; // in DE nicht ueblich; wie C behandeln
  return ''; // E, F, G, FIS und Sonstiges: fuer VFR nicht meldepflichtig, nie gemeldet
}

function airspaceMatches(airspace, kinds) {
  const kind = airspaceKind(airspace);
  if (!kind) return false;
  const list = Array.isArray(kinds) && kinds.length ? kinds : ['alle'];
  return list.includes('alle') || list.includes(kind);
}

function clean(value, max = MAX_TASK) {
  return String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

const TRIGGER_KEYS = Object.freeze(['zeit', 'wegpunkt', 'ziel', 'luftraum']);
// "wann=zeit:5; was=Tank wechseln; nachschauen=funk; immer=ja" -> { key: value }
function fields(params) {
  const out = {};
  String(params == null ? '' : params).split(';').forEach(part => {
    const at = part.indexOf('=');
    // Flash-Lite laesst „wann=“ manchmal weg ([AKTION: set_reminder; wegpunkt:1; was=…]): Teil ohne „=“ ist der Ausloeser.
    if (at < 0 && part.includes(':') && !('wann' in out)) { out.wann = part.trim(); return; }
    if (at < 0 && /^\s*landung\s*$/i.test(part) && !('wann' in out)) { out.wann = 'landung'; return; }
    if (at <= 0) return;
    const key = part.slice(0, at).trim().toLowerCase();
    // … oder schreibt den Ausloeser als eigenen Schluessel (wegpunkt=naechster).
    if (TRIGGER_KEYS.includes(key) && !('wann' in out)) { out.wann = `${key}:${part.slice(at + 1).trim()}`; return; }
    if (key && !(key in out)) out[key] = part.slice(at + 1).trim();
  });
  return out;
}

function number(value) {
  const parsed = Number(String(value == null ? '' : value).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

// Liefert { ok, reminder } oder { ok: false, reason }. waypoints: Namen der Route (Index 0 = Start).
function parseReminder(params, options = {}) {
  const f = fields(params);
  const task = clean(f.was);
  const when = String(f.wann || '').trim().toLowerCase();
  const [type, rawValue = '', ...extra] = when.split(':').map(part => part.trim());
  const value = rawValue.trim();
  // Probe 10.12.2026: „um halb vier“ kam als zeit:15:30 und waere als 15 Minuten gelesen worden. Uhrzeiten gibt es
  // (noch) nicht: so etwas nie umdeuten.
  if (extra.length) return { ok: false, reason: 'trigger_invalid' };
  let trigger = null;
  if (type === 'zeit') {
    const minutes = number(value);
    if (minutes == null || minutes < TIME_MIN || minutes > TIME_MAX) return { ok: false, reason: 'time_invalid' };
    trigger = { type: 'time', minutes: Math.round(minutes * 10) / 10 };
  } else if (type === 'wegpunkt') {
    const nextWord = value === 'naechster' || value === 'nächster';
    // Nur die Form pruefen (Sprachausgabe, ohne Route): Aufloesung spaeter im Tracker.
    if (options.syntaxOnly === true) {
      if (!nextWord && !(Number.isInteger(number(value)) && number(value) >= 1)) return { ok: false, reason: 'waypoint_invalid' };
      if (!task) return { ok: false, reason: 'task_missing' };
      return { ok: true, reminder: { trigger: { type: 'waypoint', ref: nextWord ? 'next' : number(value) }, task, lookup: /^funk/i.test(String(f.nachschauen || '')) ? 'radio' : '' } };
    }
    const names = Array.isArray(options.waypoints) ? options.waypoints : [];
    if (names.length < 2) return { ok: false, reason: 'no_route' };
    const index = nextWord ? Number(options.nextIndex) : number(value);
    if (!Number.isInteger(index) || index < 1 || index > names.length - 1) return { ok: false, reason: 'waypoint_invalid' };
    trigger = { type: 'waypoint', index, name: clean(names[index], 60) };
  } else if (type === 'ziel' || type === 'landung') {
    const nm = type === 'landung' || value === 'landung' ? LANDING_NM : number(value);
    if (nm == null || nm < DEST_MIN_NM || nm > DEST_MAX_NM) return { ok: false, reason: 'destination_invalid' };
    if (options.hasDestination === false) return { ok: false, reason: 'no_destination' };
    trigger = { type: 'destination', nm: Math.round(nm * 10) / 10 };
  } else if (type === 'luftraum') {
    const kinds = value ? value.split(',').map(kind => kind.trim().toLowerCase()).filter(kind => AIRSPACE_KINDS.includes(kind)) : ['alle'];
    if (value && !kinds.length) return { ok: false, reason: 'airspace_kind_invalid' };
    trigger = { type: 'airspace', kinds: kinds.includes('alle') ? ['alle'] : [...new Set(kinds)], repeat: /^(ja|yes|true|1)$/i.test(String(f.immer || '')) };
  } else {
    return { ok: false, reason: 'trigger_invalid' };
  }
  if (!task && trigger.type !== 'airspace') return { ok: false, reason: 'task_missing' };
  const lookup = /^funk/i.test(String(f.nachschauen || '')) ? 'radio' : '';
  return { ok: true, reminder: { trigger, task, lookup } };
}

// Kurzbeschreibung fuer Prompts (nie im Log: task stammt vom Piloten).
function triggerText(trigger = {}, state = {}) {
  if (trigger.type === 'time') {
    const left = Number(state.remainingMs);
    const leftText = Number.isFinite(left) ? `, noch etwa ${Math.max(1, Math.round(left / 60000))} min` : '';
    return `nach ${trigger.minutes} Minuten${leftText}`;
  }
  if (trigger.type === 'waypoint') return `am Wegpunkt ${trigger.index} (${trigger.name || '?'})`;
  if (trigger.type === 'destination') return trigger.nm === LANDING_NM ? `kurz vor der Landung (${LANDING_NM} NM vor dem Ziel)` : `${trigger.nm} NM vor dem Ziel`;
  if (trigger.type === 'airspace') {
    const kinds = (trigger.kinds || ['alle']).map(kind => KIND_LABEL[kind] || kind).join(', ');
    return `bevor ihr in einen Luftraum fliegt (${kinds})${trigger.repeat ? ', jedes Mal' : ', einmal'}`;
  }
  return '';
}

// Regel fuer die KI (Teil von PAX_ACTIONS). waypoints: Namen der Route (Index 0 = Start); hasDestination: Ziel bekannt.
function actionRule(mark, options = {}) {
  const names = Array.isArray(options.waypoints) ? options.waypoints : [];
  const forms = ['zeit:<Minuten>'];
  if (names.length >= 2) forms.push(`wegpunkt:<Nummer> oder wegpunkt:naechster (Wegpunkte der Route: ${names.slice(1, 1 + MAX_LISTED_WAYPOINTS).map((name, i) => `${i + 1} ${clean(name, 30)}`).join(', ')})`);
  if (options.hasDestination !== false) forms.push('ziel:<NM vor dem Ziel>', 'landung (kurz vor der Landung)');
  forms.push('luftraum:alle, oder nur die Arten, die er nennt (ctr fuer Kontrollzone, c, d, tmz, rmz, sperr, gefahr)');
  return `Bittet dich der Pilot, ihn spaeter an etwas zu erinnern oder dir Bescheid zu sagen, sobald etwas eintritt (auch wenn er etwas erst dann wissen will, etwa eine Frequenz erst vor dem Ziel), dann bestaetige kurz, was du wann tun wirst, und haenge eine eigene letzte Zeile an, genau so: [${mark}: set_reminder; wann=<Ausloeser>; was=<woran, kurz in seinen Worten>]. Ausloeser, genau eine dieser Formen: ${forms.join('; ')}. Sagt er „jedes Mal“ oder „immer“, haenge ; immer=ja an. Will er dann eine Funkfrequenz hoeren, haenge ; nachschauen=funk an. Sonst keine solche Zeile.`;
}

function cancelRule(mark) {
  return `Bittet dich der Pilot, eine Erinnerung zu vergessen oder zu streichen, dann bestaetige kurz und haenge eine eigene letzte Zeile an, genau so: [${mark}: cancel_reminder; nr=<Nummer aus DEINE ERINNERUNGEN oder alle>]. Sonst keine solche Zeile.`;
}

function parseCancel(params, count) {
  const value = String(fields(params).nr || '').trim().toLowerCase();
  if (value === 'alle' || value === 'all') return { ok: true, all: true };
  const index = number(value);
  if (!Number.isInteger(index) || index < 1 || index > count) return { ok: false, reason: 'cancel_invalid' };
  return { ok: true, index: index - 1 };
}

// Rueckfrage statt falscher Zusage, wenn der Ausloeser nicht passt (Text vor dem Sprechen ersetzt).
// Zusage, wenn die KI nur die Steuerzeile schrieb (z. B. Erinnerung plus Nachschauen gewaehlt).
function confirmText(language = 'de') {
  return language === 'en' ? 'Alright, I\'ll let you know.' : 'Alles klar, ich sag dir dann Bescheid.';
}

function askBackText(reason, language = 'de') {
  if (language === 'en') return reason === 'no_route' || reason === 'waypoint_invalid'
    ? 'Which waypoint do you mean? I can\'t find it on the route.' : 'Sorry, when exactly should I remind you?';
  if (reason === 'no_route' || reason === 'waypoint_invalid') return 'Welchen Wegpunkt meinst du? Den finde ich auf der Route nicht.';
  if (reason === 'no_destination') return 'Ich weiß gerade nicht, wie weit es noch bis zum Ziel ist. Soll ich dich nach einer Zeit erinnern?';
  return 'Moment, wann genau soll ich dich erinnern?';
}

module.exports = {
  MAX_ACTIVE,
  LANDING_NM,
  AIRSPACE_LOOKAHEAD_S,
  AIRSPACE_KINDS,
  KIND_LABEL,
  airspaceKind,
  airspaceMatches,
  parseReminder,
  parseCancel,
  triggerText,
  actionRule,
  cancelRule,
  confirmText,
  askBackText
};
