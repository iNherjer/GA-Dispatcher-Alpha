'use strict';
// Landungskommentar in Missionen nach Rolle (Umbauplan §26.14, Paket M6). Reine Regel ohne Missionslogik: Erkennung und Stufe
// kommen aus tracker-landing-core, die Worte der Stufen von Maren (tracker-companion-mood). Zwei Formen, beide als `landing_roll`:
// roll = die gemeinsame Ansage bei der APT-Ankunft (einmal je Lauf), comment = ein Satz nach jeder anderen Landung.
// Je Landung höchstens eine Ansage: Alles andere, was seit dem Aufsetzen gesprochen hat, geht vor.
const {GAP_MS, SPEAK_KTS, SETTLE_MS, SAME_PLACE_NM, stageFor, fresh, follow} = require('./tracker-landing-core');
const {STAGES, stageWord, landingFixed} = require('./tracker-companion-mood');
const nauseaCore = require('./tracker-pax-nausea-core.js');
const trainingApproach = require('./tracker-mission-training-approach.js');
const {haversineNm} = require('../mission-location-core.js');

// Stört etwas, wartet der Kommentar höchstens so lange; danach ist die Landung kein Thema mehr.
const WAIT_MS = 30000;
// Kommt kein sicherer Aufsetzwert, folgt die Ankunftsansage nach dieser Zeit am Boden ohne Urteil.
const NO_VALUE_MS = 8000;
// Nach einer langen Unterbrechung ist die Ankunftsansage überholt.
const ROLL_MAX_MS = 120000;
// Flugtraining: erst wenn sie wirklich ausgerollt ist. Durchstarten und Touch-and-Go bleiben so ohne Kommentar.
const CALM_KTS = 20, CALM_MS = 5000;

const finite = value => (value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));
const blank = () => ({at: null, lat: null, lon: null, det: fresh(), voiceId: '', landed: null, waiting: false, roll: null, said: false, still: 0, mute: false,
  // Stufe der letzten Landung für die Verabschiedung: {stage, said, value, touch}; touch = Hüpfer und Ablage (tracker-landing-touch); value = Aufsetzwert, zu dem sie gehört.
  last: null});

/**
 * Ein Takt. facts:
 *   now, resumedAt (letzter Takt einer Pause ohne Versetzen), sample
 *   lastVoiceId      jüngster Voice-Effekt der Mission; ein neuer seit dem Aufsetzen verdrängt den Kommentar
 *   arrival          Aufsetzen am APT-Ziel, für das die Ankunftsansage noch aussteht
 *   aboard, voiceOn, protectedMotion, ending, busy
 *   calm             Flugtraining: Kommentar erst nach dem Ausrollen
 *   offDestinationDue  der Hinweis „woanders gelandet“ kommt gleich beim Stehen
 * Liefert {state, request: null | {form, stage, touch, at}, reason}.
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
  Object.assign(state, {at: now, lat, lon, mute: !facts.voiceOn});
  if (sample.slewActive === true || sample.isSlewActive === true) return {state, request: null, reason: ''};

  const seen = follow(structuredClone(state.det), sample, dt);
  state.det = seen.land;
  if (seen.event === 'flying') Object.assign(state, {landed: null, waiting: false, roll: null, said: false, last: null});
  // Bis zum ersten Kontakt mitlaufen lassen: was danach kommt, gehört zu dieser Landung.
  if (sample.onGround === false && !state.det.touched) state.voiceId = facts.lastVoiceId || '';
  if (seen.event === 'landed') Object.assign(state, {landed: {at: now, peak: seen.peak, touch: sample.touch || null}, waiting: !state.said});
  if (seen.event === 'harder' && state.landed) state.landed = {...state.landed, peak: seen.peak, touch: sample.touch || null};

  const value = finite(sample.touchdownFpm);
  if (seen.event === 'landed' || seen.event === 'harder') {
    // Nach dem Kommentar bleibt seine Stufe stehen, auch wenn ein Hüpfer härter war: Die Verabschiedung widerspricht ihm nicht.
    if (!facts.protectedMotion) state.last = {stage: state.last?.said ? state.last.stage : stageFor(seen.peak, sample.touch?.hop), touch: sample.touch || null, said: state.last?.said === true, value: value ?? state.last?.value ?? null};
  } else if (state.last && (gap && sample.onGround !== true || sample.onGround === true && value !== null && value !== state.last.value)) {
    // Ein anderer Kontakt, der nicht als Landung erkannt wurde (kurzer Hopser, Datenlücke): kein Urteil mehr.
    state.last = null;
  }

  if (facts.arrival) state.roll = {at: now, ground: 0};
  if (state.roll) state.roll = {...state.roll, ground: sample.onGround === true ? state.roll.ground + dt : 0};
  if (state.roll && (facts.ending || !facts.aboard || now - state.roll.at > ROLL_MAX_MS)) state.roll = null;

  const kts = sample.onGround === true ? finite(sample.gsKts) : null;
  state.still = kts !== null && kts <= CALM_KTS ? state.still + dt : 0;
  const slow = kts !== null && kts <= SPEAK_KTS && (!facts.calm || state.still >= CALM_MS);
  const stage = state.landed && !facts.protectedMotion ? stageFor(state.landed.peak, state.landed.touch?.hop) : '';
  const none = reason => ({state, request: null, reason});
  const say = form => {
    const request = {form, stage, touch: state.landed?.touch || null, at: state.landed?.at ?? state.roll.at};
    Object.assign(state, {waiting: false, roll: null, said: true});
    if (stage && state.last) state.last = {...state.last, said: true};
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

// Steht fest, was die Verabschiedung über die Landung wissen wird? Vorher lohnt sich ihre Vorbereitung nicht.
const settled = state => !state || !!state.last || !state.det?.touched;

const instructor = person => /^(training|club_training_basic|club_training_advanced)$/.test(String(person?.taskDomain || ''))
  || String(person?.roleProfile || '').toLowerCase() === 'instructor_calm_precise_v1';

// '' = es geht ihm gut. Fluglehrer sind wie bei den übrigen Komfortansagen ausgenommen.
function feelingOf(context, nausea, now) {
  if (instructor(context?.passenger) || instructor(context) || !nauseaCore.voiceStage(nausea)) return '';
  return nauseaCore.feelingText(nausea, now);
}

const training = context => /^(training|club_training_basic|club_training_advanced)$/.test(String(context?.taskDomain || context?.passenger?.taskDomain || ''));

// Flugplatz-Training hat keinen Flugkontext (`voice.approach`), und das bleibt so: Er schaltete Anflug, falschen Platz, Komfort
// und Wetter frei. Der Landungssatz bekommt nur diese Felder aus dem Trainingsrezept.
function trainingContext(recipe) {
  const source = recipe?.voiceContext;
  if (!source?.passenger || !String(source.baseContext || '').trim()) return null;
  const pick = ['missionId', 'taskDomain', 'baseContext', 'passenger', 'audioEnabled', 'textModels', 'ttsModels', 'ttsHedgeEnabled', 'ttsHedgeDelayMs'];
  return {...Object.fromEntries(pick.filter(key => source[key] !== undefined).map(key => [key, source[key]])),
    speaker: source.trainingSpeaker || source.speaker, motionProtectionEnabled: source.landingProtectionEnabled === true};
}

const TONE = 'Triff den Ton deiner Rolle und der Lage an Bord.';
const FACTUAL = 'Sprich sachlich wie im Unterricht.';
const toneFor = context => (instructor(context?.passenger) || instructor(context) ? FACTUAL : TONE);
const RULES = 'Mach dem Piloten keine Vorwürfe, gib ihm keine Flugtipps und nenne keine Zahlen.';
const SICK = feeling => ` Dein Befinden: ${feeling}. Du bist froh, am Boden zu sein, und dir ist nicht nach Scherzen.`;

// Was die Ankunftsansage (_landingRollPrompt in passenger-voice.js) vom Tracker bekommt; ohne Stufe null.
function rollFacts(stage, feeling = '', touch = null) {
  if (!STAGES[stage]) return null;
  return {fact: `Die Landung war ${stageWord(stage, touch)}.`, rules: `Sag ehrlich, wie du die Landung fandest. ${TONE} ${RULES}${feeling ? SICK(feeling) : ''}`};
}

// approach: Endteil im Flugtraining (tracker-mission-training-approach), bei allen anderen Missionen null.
function commentPrompt(context, stage, feeling = '', touch = null, approach = null) {
  const base = String(context?.baseContext || '').trim();
  if (!base || !STAGES[stage]) return null;
  const final = trainingApproach.sentence(approach);
  return `${base}\n\nMoment: Ihr seid gerade gelandet. Die Landung war ${stageWord(stage, touch)}.${final ? ' ' + final : ''}\n`
    + `Sag dem Piloten in ${final ? 'höchstens zwei kurzen Sätzen ehrlich, wie du Endteil und Landung fandest' : 'einem kurzen Satz ehrlich, wie du die Landung fandest'}. ${toneFor(context)} ${RULES}`
    + ` Es geht nur um die Landung, nicht um den weiteren Ablauf, und du stellst keine Frage.${context.toneHint ? ' ' + context.toneHint : ''}${feeling ? SICK(feeling) : ''}`;
}

// Fester Satz, wenn die KI nichts liefert; ohne Stufe keiner.
const fallbackText = (stage, feeling = '', context = null, touch = null, approach = null) => (!STAGES[stage] ? ''
  : toneFor(context) === FACTUAL ? [`Die Landung war ${stageWord(stage, touch)}.`, trainingApproach.sentence(approach)].filter(Boolean).join(' ') : landingFixed({stage, touch, mood: feeling ? 'queasy' : 'plain'}));

// Was die Verabschiedung über die letzte Landung weiß; '' = nichts Sicheres, dann urteilt sie nicht.
// Ein Kommentar, der noch ansteht und hörbar wird, zählt als gesagt: So kann ihre Vorbereitung vor ihm beginnen.
const farewellHint = state => farewellHintFor(state?.last?.stage, !!(state?.last?.said || !state?.mute && (state?.waiting || state?.roll)), state?.last?.touch);
// Ist schon etwas gesagt, bleibt es bei der Stufe: Die vorbereitete Verabschiedung passt dann auch zu einer späten Bahnmessung.
function farewellHintFor(stage, said, touch = null) {
  if (!STAGES[stage]) return '';
  return `Die Landung war ${said ? STAGES[stage].word : stageWord(stage, touch)}. ` + (said ? 'Dazu hast du schon etwas gesagt: Bewerte sie nicht noch einmal.'
    : 'Wenn du sie erwähnst, dann ehrlich, kurz und ohne Vorwurf oder Zahl.');
}

// Nachbesprechung im Flugtraining: Der Lehrer fasst Endteil und Landung zusammen, auch wenn er nach dem Ausrollen schon etwas
// dazu gesagt hat. Vor „AUFGABE:“ steht nur, was gemessen ist; daraus wird auch der feste Satz ohne KI. '' = nichts Sicheres.
function trainingHint(state) {
  const last = state?.last;
  const facts = [STAGES[last?.stage] ? `Die Landung war ${stageWord(last.stage, last.touch)}.` : '', trainingApproach.sentence(state?.approach)].filter(Boolean).join(' ');
  return facts && `${facts} AUFGABE: Nimm das sachlich, kurz und ohne Zahlen in die Nachbesprechung auf.`;
}

module.exports = {observe, trainingHint, settled, training, trainingContext, farewellHint, farewellHintFor, feelingOf, rollFacts, commentPrompt, fallbackText, WAIT_MS, NO_VALUE_MS, ROLL_MAX_MS};
