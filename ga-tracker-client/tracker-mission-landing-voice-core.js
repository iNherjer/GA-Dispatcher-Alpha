'use strict';
// Landungskommentar in Missionen nach Rolle (Umbauplan §26.14, Paket M6). Reine Regel ohne Missionslogik: Erkennung und Stufe
// kommen aus tracker-landing-core, die Worte der Stufen von Maren (tracker-companion-mood). Zwei Formen, beide als `landing_roll`:
// roll = die gemeinsame Ansage bei der APT-Ankunft (einmal je Lauf), comment = ein Satz nach jeder anderen Landung.
// Je Landung höchstens eine Ansage: Alles andere, was seit dem Aufsetzen gesprochen hat, geht vor.
const {GAP_MS, SPEAK_KTS, SETTLE_MS, SAME_PLACE_NM, stageFor, fresh, follow} = require('./tracker-landing-core');
const {STAGES, landingFixed} = require('./tracker-companion-mood');
const nauseaCore = require('./tracker-pax-nausea-core.js');
const {haversineNm} = require('../mission-location-core.js');

// Stört etwas, wartet der Kommentar höchstens so lange; danach ist die Landung kein Thema mehr.
const WAIT_MS = 30000;
// Kommt kein sicherer Aufsetzwert, folgt die Ankunftsansage nach dieser Zeit am Boden ohne Urteil.
const NO_VALUE_MS = 8000;
// Nach einer langen Unterbrechung ist die Ankunftsansage überholt.
const ROLL_MAX_MS = 120000;

const finite = value => (value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));
const blank = () => ({at: null, lat: null, lon: null, det: fresh(), voiceId: '', landed: null, waiting: false, roll: null, said: false});

/**
 * Ein Takt. facts:
 *   now, resumedAt (letzter Takt einer Pause ohne Versetzen), sample
 *   lastVoiceId      jüngster Voice-Effekt der Mission; ein neuer seit dem Aufsetzen verdrängt den Kommentar
 *   arrival          Aufsetzen am APT-Ziel, für das die Ankunftsansage noch aussteht
 *   aboard, voiceOn, protectedMotion, ending, busy
 *   offDestinationDue  der Hinweis „woanders gelandet“ kommt gleich beim Stehen
 * Liefert {state, request: null | {form, stage, at}, reason}.
 */
function observe(previous, facts) {
  let state = {...blank(), ...(previous && typeof previous === 'object' ? previous : {})};
  const {now, sample} = facts;
  const lat = finite(sample.lat), lon = finite(sample.lon);
  const seenAt = Math.max(finite(state.at) ?? -Infinity, finite(facts.resumedAt) ?? -Infinity);
  const gap = state.at === null || now - seenAt > GAP_MS || now < seenAt;
  const moved = [lat, lon, state.lat, state.lon].every(value => value !== null) && haversineNm(state.lat, state.lon, lat, lon) > SAME_PLACE_NM;
  // Versetzt oder neu geladen: Was vorher war, gehört nicht zu dieser Landung.
  if (moved || sample.slewActive === true || sample.isSlewActive === true) state = blank();
  else if (gap) Object.assign(state, {det: fresh(), landed: null, waiting: false});
  const dt = gap || state.at === null ? 0 : now - seenAt;
  Object.assign(state, {at: now, lat, lon});
  if (sample.slewActive === true || sample.isSlewActive === true) return {state, request: null, reason: ''};

  const seen = follow(structuredClone(state.det), sample, dt);
  state.det = seen.land;
  if (seen.event === 'flying') Object.assign(state, {landed: null, waiting: false, roll: null, said: false});
  // Bis zum ersten Kontakt mitlaufen lassen: was danach kommt, gehört zu dieser Landung.
  if (sample.onGround === false && !state.det.touched) state.voiceId = facts.lastVoiceId || '';
  if (seen.event === 'landed') Object.assign(state, {landed: {at: now, peak: seen.peak}, waiting: !state.said});
  if (seen.event === 'harder' && state.landed) state.landed = {...state.landed, peak: seen.peak};

  if (facts.arrival) state.roll = {at: now, ground: 0};
  if (state.roll) state.roll = {...state.roll, ground: sample.onGround === true ? state.roll.ground + dt : 0};
  if (state.roll && (facts.ending || !facts.aboard || now - state.roll.at > ROLL_MAX_MS)) state.roll = null;

  const slow = sample.onGround === true && finite(sample.gsKts) !== null && sample.gsKts <= SPEAK_KTS;
  const stage = state.landed && !facts.protectedMotion ? stageFor(state.landed.peak) : '';
  const none = reason => ({state, request: null, reason});
  const say = form => {
    const request = {form, stage, at: state.landed?.at ?? state.roll.at};
    Object.assign(state, {waiting: false, roll: null, said: true});
    return {state, request, reason: 'spoken'};
  };

  if (state.roll) {
    // Der Kommentar steckt in der Ankunftsansage und wartet deshalb mit ihr.
    if (!facts.voiceOn || !slow || state.roll.ground < SETTLE_MS) return none('');
    return stage || facts.protectedMotion || state.roll.ground >= NO_VALUE_MS ? say('roll') : none('no_value');
  }
  if (!state.waiting) return none('');
  const drop = reason => { state.waiting = false; return none(reason); };
  if (now - state.landed.at > WAIT_MS) return drop('expired');
  if (facts.ending) return drop('ending');
  if (!facts.aboard) return drop('nobody_aboard');
  if (!facts.voiceOn) return drop('voice_off');
  if (facts.protectedMotion) return drop('motion_protection');
  if ((facts.lastVoiceId || '') !== state.voiceId) return drop('other_voice');
  if (facts.offDestinationDue) return none('off_destination_due');
  if (!slow) return none('rolling');
  if (facts.busy) return none('voice_busy');
  return say('comment');
}

const instructor = person => /^(training|club_training_basic|club_training_advanced)$/.test(String(person?.taskDomain || ''))
  || String(person?.roleProfile || '').toLowerCase() === 'instructor_calm_precise_v1';

// '' = es geht ihm gut. Fluglehrer sind wie bei den übrigen Komfortansagen ausgenommen.
function feelingOf(context, nausea, now) {
  if (instructor(context?.passenger) || instructor(context) || !nauseaCore.voiceStage(nausea)) return '';
  return nauseaCore.feelingText(nausea, now);
}

const TONE = 'Triff den Ton deiner Rolle und der Lage an Bord.';
const RULES = 'Mach dem Piloten keine Vorwürfe, gib ihm keine Flugtipps und nenne keine Zahlen.';
const SICK = feeling => ` Dein Befinden: ${feeling}. Du bist froh, am Boden zu sein, und dir ist nicht nach Scherzen.`;

// Was die Ankunftsansage (_landingRollPrompt in passenger-voice.js) vom Tracker bekommt; ohne Stufe null.
function rollFacts(stage, feeling = '') {
  if (!STAGES[stage]) return null;
  return {fact: `Die Landung war ${STAGES[stage].word}.`, rules: `Sag ehrlich, wie du die Landung fandest. ${TONE} ${RULES}${feeling ? SICK(feeling) : ''}`};
}

function commentPrompt(context, stage, feeling = '') {
  const base = String(context?.baseContext || '').trim();
  if (!base || !STAGES[stage]) return null;
  return `${base}\n\nMoment: Ihr seid gerade gelandet. Die Landung war ${STAGES[stage].word}.\n`
    + `Sag dem Piloten in einem kurzen Satz ehrlich, wie du die Landung fandest. ${TONE} ${RULES}`
    + ` Es geht nur um die Landung, nicht um den weiteren Ablauf, und du stellst keine Frage.${context.toneHint ? ' ' + context.toneHint : ''}${feeling ? SICK(feeling) : ''}`;
}

// Fester Satz, wenn die KI nichts liefert; ohne Stufe keiner.
const fallbackText = (stage, feeling = '') => (STAGES[stage] ? landingFixed({stage, mood: feeling ? 'queasy' : 'plain'}) : '');

module.exports = {observe, feelingOf, rollFacts, commentPrompt, fallbackText, WAIT_MS, NO_VALUE_MS, ROLL_MAX_MS};
