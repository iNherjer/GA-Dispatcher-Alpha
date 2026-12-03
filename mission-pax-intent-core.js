'use strict';
// Pax-Menue-Katalog (docs/Pax Conversation Plan.md, E1).
// Ein Eintrag je Absicht: Typ (Frage an den Pax oder Missionsbefehl) und die
// Flugzustaende, in denen eine Frage Sinn ergibt. Missionsbefehle werden hier
// nie eingeschraenkt; sie bleiben allein Sache von mission-execution-core.
// Gespraechsfragen lesen nur Lage und Rolle, sie aendern keinen Missionszustand.

const FLIGHT_STATES = Object.freeze(['boarding', 'taxi_out', 'enroute', 'approach', 'landed', 'farewell']);
const APPROACH_NM = 8;

const CATALOG = Object.freeze([
  { id: 'pax_eta', kind: 'question', label: 'Wie lange noch?', states: ['enroute', 'approach'] },
  { id: 'pax_wellbeing', kind: 'question', label: 'Wohlbefinden', states: ['taxi_out', 'enroute', 'approach', 'landed'] },
  { id: 'pax_cargo', kind: 'question', label: 'Ladung', states: ['taxi_out', 'enroute', 'approach', 'landed'] },
  { id: 'pax_weather', kind: 'question', label: 'Wetter', states: ['taxi_out', 'enroute', 'approach', 'landed'] },
  { id: 'pax_flight_mood', kind: 'question', label: 'Wie gefällt dir der Flug?', states: ['enroute', 'approach'] },
  { id: 'pax_destination_plans', kind: 'question', label: 'Was hast du am Ziel vor?', states: ['taxi_out', 'enroute'] },
  { id: 'pax_flight_review', kind: 'question', label: 'Wie war der Flug?', states: ['landed'] },
  { id: 'poi_status', kind: 'question', label: 'Missionsstatus', states: null },
  { id: 'poi_orientation', kind: 'question', label: 'Orientierung', states: null },
  { id: 'poi_tell_more', kind: 'question', label: 'Erzähl mal', states: null },
  { id: 'poi_report_found', kind: 'command', label: 'Fund melden', states: null },
  { id: 'fire_position', kind: 'command', label: 'Brandposition melden', states: null },
  { id: 'fire_no_smoke', kind: 'command', label: 'Kein Rauch sichtbar', states: null },
  { id: 'fire_smoke_visible', kind: 'command', label: 'Sichtung / Wärmehinweis prüfen', states: null },
  { id: 'training_ready', kind: 'command', label: 'Übung starten', states: null },
  { id: 'training_abort', kind: 'command', label: 'Übung abbrechen', states: null },
  { id: 'training_extra', kind: 'command', label: 'Zusatzübung', states: null },
  { id: 'training_repeat_instruction', kind: 'command', label: 'Anweisung wiederholen', states: null }
].map(Object.freeze));

const BY_ID = new Map(CATALOG.map(entry => [entry.id, entry]));
// Neue Gespraechsfragen ohne eigenen Eintrag in mission-execution-core: sie
// teilen sich dort das Tor der bestehenden Pax-Fragen (pax_weather).
const CONVERSATION_INTENTS = Object.freeze(['pax_eta', 'pax_flight_mood', 'pax_destination_plans', 'pax_flight_review']);

function finite(value) {
  return value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
}

// Flugzustand aus den vorhandenen Phasen und Flags; keine eigene Phasenlogik.
function flightState(execution = {}, telemetry = {}, destination = {}) {
  const flags = execution.flags || {};
  const progress = execution.progress || {};
  const phase = String(execution.phase || '');
  if (phase === 'closing' || phase === 'closed' || flags.closingPending || flags.farewellStarted || flags.farewellCompleted) return 'farewell';
  if (!flags.active) return 'boarding';
  if (!progress.airborneSeen) return 'taxi_out';
  const onGround = typeof telemetry?.onGround === 'boolean' ? telemetry.onGround : flags.onGround;
  if (onGround === true) return 'landed';
  const nm = finite(destination?.dArrivalNm);
  return nm != null && nm <= APPROACH_NM ? 'approach' : 'enroute';
}

function fitsState(id, state) {
  const entry = BY_ID.get(id);
  return !entry || !entry.states || entry.states.includes(state);
}

function isConversationIntent(id) {
  return CONVERSATION_INTENTS.includes(id);
}

// Neue Gespraechsfragen, die die Mission inhaltlich hergibt.
function conversationAvailable(context = {}) {
  if (!context.hasPassenger) return [];
  const apt = context.isPoi !== true;
  return CONVERSATION_INTENTS.filter(id => apt || !['pax_eta', 'pax_destination_plans'].includes(id));
}

// allowedActions + Zustand -> geordnetes Menue fuer EFB und Web.
function menu(allowedActions = [], state = 'enroute', options = {}) {
  const allowed = new Set(allowedActions);
  return CATALOG.filter(entry => allowed.has(entry.id) && fitsState(entry.id, state)).map(entry => ({
    id: entry.id,
    kind: entry.kind,
    label: entry.id === 'poi_report_found' && options.sarSearch ? 'Sichtmeldung prüfen' : entry.label
  }));
}

function minutesText(minutes) {
  if (minutes < 1.5) return 'gut eine Minute';
  if (minutes < 60) return `etwa ${Math.round(minutes)} Minuten`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes - h * 60);
  return m >= 5 ? `etwa ${h} Stunde${h > 1 ? 'n' : ''} und ${m} Minuten` : `etwa ${h} Stunde${h > 1 ? 'n' : ''}`;
}

function etaFacts(facts = {}) {
  const nm = finite(facts.destination?.dArrivalNm);
  const gs = finite(facts.flightData?.gsKts);
  if (nm == null) return null;
  const minutes = gs != null && gs >= 40 ? (nm / gs) * 60 : null;
  return { nm: Math.max(0, Math.round(nm)), minutes, text: minutes == null ? null : minutesText(minutes) };
}

function prompt(base, question, task, toneHint) {
  return base ? `${base}\n\nButton-Frage: ${question}\n${task} Max 2 Saetze.${toneHint || ''}` : null;
}

// Liefert denselben Auftrag wie mission-pax-query-core.render (kind pax_query).
function render(action, context = {}, facts = {}) {
  if (!isConversationIntent(action) || !conversationAvailable(context).includes(action)) return null;
  const base = context.baseContext || '';
  const tone = context.toneHint || '';
  const comfort = facts.comfortSummary || {};
  const mood = comfort.mood ? `Stimmung bisher: ${comfort.mood}.` : '';
  const dest = context.missionData?.dest || '';
  let result;
  if (action === 'pax_eta') {
    const eta = etaFacts(facts);
    const fact = eta ? `Restflugstrecke ${eta.nm} NM${eta.text ? `, voraussichtlich ${eta.text}` : ''}.` : 'Restflugzeit unbekannt.';
    result = {
      label: 'Wie lange noch?',
      prompt: prompt(base, 'Der Pilot fragt, wie lange es noch dauert.',
        `Fakten: ${fact} ${mood}\nNenne die Restzeit in Worten, gerundet, nur wenn sie bekannt ist; sonst sag ehrlich, dass du es nicht abschaetzen kannst. Reagiere passend zu deiner Rolle und deinem Anliegen am Ziel.`, tone),
      fallbackText: eta?.text ? `Laut Anzeige noch ${eta.text}${dest ? ` bis ${dest}` : ''}.`
        : (eta ? `Noch rund ${eta.nm} Meilen${dest ? ` bis ${dest}` : ''}.` : 'Wie lange es noch dauert, kann ich von hier hinten nicht abschaetzen.')
    };
  } else if (action === 'pax_flight_mood') {
    result = {
      label: 'Wie gefällt dir der Flug?',
      prompt: prompt(base, 'Der Pilot fragt, wie dir der Flug gefaellt.',
        `${mood}\nErzaehl kurz, was dir gerade gefaellt oder auffaellt, aus Sicht deiner Rolle und deiner Interessen. Erfinde keine Wetter- oder Ortsdetails, die nicht im Kontext stehen. Keine Zahlen.`, tone),
      fallbackText: 'Gefaellt mir gut bisher, ich geniesse den Ausblick.'
    };
  } else if (action === 'pax_destination_plans') {
    result = {
      label: 'Was hast du am Ziel vor?',
      prompt: prompt(base, 'Der Pilot fragt, was du am Ziel vorhast.',
        'Erzaehl kurz und natuerlich von deinem Anliegen am Ziel, so wie es deine Rolle und der Missionskontext hergeben. Erfinde keine neuen Missionsauftraege.', tone),
      fallbackText: dest ? `In ${dest} wartet schon einiges auf mich, ich bin froh, dass wir fliegen.` : 'Am Ziel wartet schon einiges auf mich, ich bin froh, dass wir fliegen.'
    };
  } else {
    result = {
      label: 'Wie war der Flug?',
      prompt: prompt(base, 'Der Pilot fragt nach der Landung, wie der Flug fuer dich war.',
        `${mood}\nZieh ein kurzes, ehrliches Fazit aus Passagiersicht, passend zur Rolle. Wetter nicht dem Piloten anlasten. Keine Zahlen oder Scores.`, tone),
      fallbackText: 'Danke, das war ein schoener Flug.'
    };
  }
  // answerKey/slots: der Tracker kann eine vorbereitete Antwort einsetzen (E2).
  const eta = action === 'pax_eta' ? etaFacts(facts) : null;
  return { kind: 'pax_query', action, prompt: result.prompt, label: result.label, fallbackText: result.fallbackText, delayMs: 0,
    answerKey: action, slots: { eta: eta?.text || '', ziel: String(dest || '') } };
}

module.exports = {
  FLIGHT_STATES,
  CATALOG,
  CONVERSATION_INTENTS,
  flightState,
  fitsState,
  isConversationIntent,
  conversationAvailable,
  menu,
  render
};
