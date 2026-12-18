'use strict';
// Intercom (docs/Pax Conversation Plan.md, E4): eigene Tasten/Joystick-
// Buttons, unabhaengig von der Funk-Pause. Aufgenommen wird nur, solange eine
// davon gedrueckt ist; die Erkennung macht der Tracker.
const fs = require('node:fs');
const path = require('node:path');
const { normalizeBindings } = require('./windows-input');

const MAX_PAX_TALK_BINDINGS = 4;
const MAX_PAX_SPEECH_BYTES = 640 * 1024;

function normalizePaxTalkSettings(value = {}) {
  const source = value && typeof value === 'object' ? value : {};
  return {
    enabled: source.enabled === true,
    bindings: normalizeBindings(source.bindings).slice(0, MAX_PAX_TALK_BINDINGS),
    // Mikrofon-Geraete-ID aus dem Fenster (enumerateDevices); leer = Windows-Standard.
    micDeviceId: typeof source.micDeviceId === 'string' && /^[\x21-\x7e]{1,256}$/.test(source.micDeviceId) ? source.micDeviceId : '',
    // Pegel (1.7.12): auto = jede Aufnahme auf festen Pegel; manual = feste Verstaerkung micGainDb.
    micLevelMode: source.micLevelMode === 'manual' ? 'manual' : 'auto',
    micGainDb: Number.isFinite(Number(source.micGainDb)) ? Math.max(-12, Math.min(24, Math.round(Number(source.micGainDb)))) : 0,
    // Testschalter Erkennung: '' = nach Intercom-Modell, 'lite' = immer Flash-Lite (Tracker-Umgebung, ab Trackerstart).
    sttModel: source.sttModel === 'lite' ? 'lite' : '',
    // Hilfe & Diagnose (User 07.12.2026): Aufnahmen lokal ablegen, Standard aus.
    saveRecordings: source.saveRecordings === true
  };
}

// Diagnose-Aufnahmen: nur auf diesem PC, nie hochgeladen; je Frage die Rohaufnahme vom Mikrofon und die
// gepegelte Fassung, die an die Erkennung ging. Es bleiben alle Fragen des heutigen Tages (Feldtest v732:
// 60 Dateien reichten nicht fuer einen Flug), mindestens die letzten MAX_SAVED_RECORDINGS, hoechstens
// MAX_DAY_RECORDINGS, damit der Ordner nicht unbegrenzt waechst.
const PAX_RECORDINGS_FOLDER = 'intercom-aufnahmen';
const MAX_SAVED_RECORDINGS = 20;
const MAX_DAY_RECORDINGS = 300;
const localDay = date => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
// intercom-2026-12-07T10-00-00-000Z(-test) -> Date
function recordingTime(group) {
  const match = /^intercom-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z/.exec(group);
  return match ? new Date(`${match[1]}T${match[2]}:${match[3]}:${match[4]}.${match[5]}Z`) : null;
}
function isWav(bytes) {
  return bytes instanceof Uint8Array && bytes.length > 44 && bytes.length <= MAX_PAX_SPEECH_BYTES * 8
    && Buffer.from(bytes.subarray(0, 4)).toString('ascii') === 'RIFF' && Buffer.from(bytes.subarray(8, 12)).toString('ascii') === 'WAVE';
}
function savePaxRecording(directory, { raw, sent, test = false, now = new Date() } = {}) {
  if (!isWav(raw)) return { ok: false, error: 'audio_invalid' };
  fs.mkdirSync(directory, { recursive: true });
  const stamp = now.toISOString().replace(/[:.]/g, '-');
  const base = `intercom-${stamp}${test ? '-test' : ''}`;
  const files = [`${base}-roh.wav`];
  fs.writeFileSync(path.join(directory, files[0]), Buffer.from(raw));
  if (isWav(sent)) { files.push(`${base}-gesendet.wav`); fs.writeFileSync(path.join(directory, files[1]), Buffer.from(sent)); }
  // Aeltere Fragen loeschen (Dateinamen sortieren zeitlich).
  const groups = [...new Set(fs.readdirSync(directory).filter(name => /^intercom-.+-(roh\.wav|gesendet\.wav|erkannt\.txt)$/.test(name))
    .map(name => name.replace(/-(roh\.wav|gesendet\.wav|erkannt\.txt)$/, '')))].sort();
  const today = localDay(now);
  const keep = new Set(groups.slice(-MAX_SAVED_RECORDINGS));
  for (const group of groups.filter(name => { const at = recordingTime(name); return at && localDay(at) === today; }).slice(-MAX_DAY_RECORDINGS)) keep.add(group);
  for (const old of groups.filter(group => !keep.has(group))) {
    for (const suffix of ['-roh.wav', '-gesendet.wav', '-erkannt.txt']) { try { fs.unlinkSync(path.join(directory, old + suffix)); } catch (_) {} }
  }
  return { ok: true, files, base };
}
// Erkannter Text als -erkannt.txt neben die Aufnahme (nur im Diagnose-Ordner, nie im Log).
function savePaxTranscript(directory, base, text, sent) {
  if (!/^intercom-[0-9TZ-]+(-test)?$/.test(String(base || ''))) return { ok: false, error: 'base_invalid' };
  if (sent !== undefined) {
    if (typeof base !== 'string' || !(sent instanceof Uint8Array)) return { ok:false, error:'audio_invalid' };
    const file = path.join(directory, base + '-gesendet.wav');
    if (!fs.existsSync(file) || !fs.readFileSync(file).equals(sent)) return { ok:false, error:'recording_mismatch' };
  }
  const clean = String(text == null ? '' : text).replace(/\r/g, '').slice(0, 2000);
  const file = `${base}-erkannt.txt`;
  fs.writeFileSync(path.join(directory, file), clean + '\n', 'utf8');
  return { ok: true, file };
}

module.exports = { normalizePaxTalkSettings, savePaxRecording, savePaxTranscript, PAX_RECORDINGS_FOLDER, MAX_SAVED_RECORDINGS, MAX_DAY_RECORDINGS, MAX_PAX_TALK_BINDINGS, MAX_PAX_SPEECH_BYTES };
