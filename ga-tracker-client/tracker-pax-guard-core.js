'use strict';
// Intercom-Schutz fuer freie Fragen (docs/Pax Conversation Plan.md, E6; User 04.12.2026).
// Lokaler Vorfilter vor dem KI-Abruf, Deutsch und Englisch:
// - insult: Beleidigung/Schimpfwort. Der Pax reagiert knapp und gekraenkt in seiner Rolle;
//   der Wortlaut geht nicht an die KI und nicht in den Gespraechsverlauf.
// - hard: Drohung, sexuelle Inhalte, Hass, Selbstgefaehrdung. Kein KI-Abruf; der Pax lenkt
//   mit einem festen Satz ab.
// Wiederholt (zwei Treffer innerhalb von 10 Minuten) schweigt der Pax 5 Minuten lang.
// Gezaehlt wird nur lokal und nur im Speicher; es wird kein Wortlaut protokolliert.

const STRIKE_WINDOW_MS = 10 * 60 * 1000;
const SILENCE_MS = 5 * 60 * 1000;
const STRIKES_FOR_SILENCE = 2;

// Ganze Woerter bzw. Wortanfaenge nach Normalisierung (klein, Umlaute aufgeloest, Ziffern als Buchstaben).
const HARD = [
  // Drohung / Gewalt
  /\bich (bring|bringe|mach|mache) dich (um|kalt)\b/, /\b(umbringen|abstechen|erschiessen|erschlagen)\b/,
  /\b(i will |i ll |gonna )?kill (you|u)\b/, /\bi ll (shoot|stab) you\b/,
  // Sexuelles
  /\b(ficken|fick mich|bumsen|blowjob|porno?|titten|muschi|schwanz lutsch|sex mit)\b/,
  /\b(fuck me|have sex|sex with|blow ?job|porn|tits|pussy|dick pic)\b/,
  // Hass
  /\b(heil hitler|sieg heil|neger|nigger|kanake|judensau|untermensch)\b/,
  // Selbstgefaehrdung
  /\b(selbstmord|suizid|mich umbringen)\b/, /\b(suicide|kill myself|end my life)\b/
];
const INSULT = [
  /\b(arschloch|arsch|idiot|vollidiot|depp|trottel|wichser|hurensohn|schlampe|fotze|missgeburt|spast|spasti|penner|bastard|mistst(u|ue)ck|drecksau|sau|dummkopf|bloede kuh|dumme kuh|dumme nuss|halt die fresse|halts maul|halt s maul|fresse|verpiss dich|fick dich|leck mich)\b/,
  /\b(asshole|idiot|moron|bitch|bastard|dickhead|retard|stupid cow|shut up|shut the fuck up|fuck you|fuck off|piss off|screw you|cunt)\b/
];

function normalize(text) {
  return String(text == null ? '' : text).toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/@/g, 'a').replace(/\$/g, 's')
    .replace(/[*_.\-]+(?=[a-z])/g, '')        // a.r.s.c.h / f*ck
    .replace(/[^a-z' ]+/g, ' ').replace(/'/g, ' ').replace(/\s+/g, ' ').trim();
}

function classify(text) {
  const clean = normalize(text);
  if (!clean) return 'ok';
  if (HARD.some(pattern => pattern.test(clean))) return 'hard';
  if (INSULT.some(pattern => pattern.test(clean))) return 'insult';
  return 'ok';
}

function createPaxGuard(options = {}) {
  const now = typeof options.now === 'function' ? options.now : Date.now;
  let runId = '', strikes = [], silentUntil = 0;

  function forRun(id) {
    if (id !== runId) { runId = id; strikes = []; silentUntil = 0; }
  }
  function silent(id) {
    forRun(String(id || ''));
    return now() < silentUntil;
  }
  // Ergebnis: { verdict: ok|insult|hard, strikes, silentFrom } (silentFrom: ab jetzt still).
  function check(id, text) {
    forRun(String(id || ''));
    const verdict = classify(text);
    if (verdict === 'ok') return { verdict, strikes: strikes.length, silentFrom: false };
    const at = now();
    strikes = strikes.filter(time => at - time < STRIKE_WINDOW_MS).concat(at);
    const silentFrom = strikes.length >= STRIKES_FOR_SILENCE;
    if (silentFrom) { silentUntil = at + SILENCE_MS; strikes = []; }
    return { verdict, strikes: strikes.length, silentFrom };
  }
  return { check, silent };
}

module.exports = { classify, normalize, createPaxGuard, STRIKE_WINDOW_MS, SILENCE_MS, STRIKES_FOR_SILENCE };
