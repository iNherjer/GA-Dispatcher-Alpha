'use strict';
// Geplante Aufgaben des Pax (docs/Pax Tasks.md, User 10./11.12.2026): Katalog der Bausteine.
// Die KI (Planer) setzt aus Ausloeser x Vorlauf x Werkzeugkette frei einen Plan zusammen; Prompt-Katalog und
// JSON-Schema entstehen aus diesen Listen. Neuer Ausloeser / neues Werkzeug = ein Eintrag hier + Auswertung in
// mission-pax-task-engine.js. Faehigkeiten (capabilities) blenden aus, was der Tracker gerade nicht kann.

const TRIGGERS = Object.freeze([
  { id: 'now', text: 'sofort (jetzt gleich)' },
  { id: 'time', text: 'nach einer Wartezeit: minutes' },
  { id: 'clock', text: 'zu einer Uhrzeit (Ortszeit im Flug): clock als HH:MM' },
  { id: 'waypoint', text: 'an einem Wegpunkt der Route: waypoint = Nummer laut Route, 0 = naechster' },
  { id: 'destination', text: 'vor dem Ziel der Mission' },
  { id: 'airspace', text: 'vor dem Einflug in einen Luftraum: airspaceKinds', capability: 'airspace' },
  { id: 'flight_value', text: 'ein Flugwert: value = altitude (Hoehe ft) | speed (Fahrt kt) | vertical_speed (Steig-/Sinkrate ft/min); condition = reach (Wert erreichen: target) | below (unter target) | above (ueber target) | hold (vom jetzigen Wert um mehr als tolerance abweichen; ohne Zahl leer lassen)' },
  { id: 'fuel', text: 'der Kraftstoff: fuelMeasure = quantity (Menge an Bord) | endurance (Restflugzeit in Minuten) | percent (Fuellstand in Prozent der Tankgroesse: halb = 50, ein Viertel = 25) | imbalance (Unterschied zwischen linkem und rechtem Tank); fuelUnit = gal | l | lbs | kg | min; fuelTarget = die Zahl der Grenze, die der Pilot nennt; nennt er keine Zahl, fuelTarget leer lassen; fuelTank = total (alle Tanks zusammen, wenn er keinen bestimmten meint) | left | right', capability: 'fuel' },
  { id: 'weather', text: 'eine Wetteraenderung draussen: weather = rain | snow | cloud (ihr fliegt in Wolken) | poor_visibility | strong_wind', capability: 'weather' },
  { id: 'route_fraction', text: 'nach einem Anteil der Strecke: fraction 0..1 (Halbzeit = 0.5)', capability: 'route' },
  { id: 'landing', text: 'nach der Landung (wenn ihr steht)' },
  // Nur im Antwortzug v2 (Umbauplan §26.17): Der Hauptprozess sucht den Ort, der Planer des alten Wegs kann das nicht.
  { id: 'place', text: 'ueber einem Ort oder Platz abseits der Route, auch einige Minuten davor', capability: 'places' },
  { id: 'line', text: 'beim Ueberfliegen eines Flusses, einer Strasse oder einer Landesgrenze', capability: 'lines' }
]);
const LEAD_TRIGGERS = Object.freeze(['waypoint', 'destination', 'airspace', 'place']);

const TOOLS = Object.freeze([
  { id: 'remind', text: 'den Piloten an etwas erinnern oder ihm Bescheid sagen, auch an Handgriffe im Cockpit, die er selbst macht (task = woran)' },
  { id: 'radio_lookup', text: 'eine Frequenz in der Funk-Liste nachschauen (station = welche Stelle, z. B. „Ziel“, „Langen Information“, „Freiburg Turm“)', capability: 'radioList' },
  { id: 'radio_standby', text: 'eine Frequenz am Funkgeraet auf STANDBY stellen: die gefundene oder eine, die der Pilot als Zahl nennt (frequency); umschalten tut der Pilot; radio = COM1 oder COM2', capability: 'radio' },
  { id: 'manifest_lookup', text: 'im Ladungsmanifest nachschauen (Gepaeck, Ladung, Gewicht, Zustand)', capability: 'manifest' },
  { id: 'mission_status', text: 'den Stand des Auftrags im Missionsmenue nachschauen' },
  { id: 'nearest_airports', text: 'die naechsten Flugplaetze auf der Karte nachschauen', capability: 'radioList' },
  { id: 'look_outside', text: 'aus dem Fenster schauen und beschreiben, was zu sehen ist', capability: 'look' }
]);

const OPS = Object.freeze(['create', 'change', 'cancel']);
const AIRSPACE_KINDS = Object.freeze(['alle', 'ctr', 'c', 'd', 'tmz', 'rmz', 'sperr', 'gefahr']);
const WEATHER = Object.freeze(['rain', 'snow', 'cloud', 'poor_visibility', 'strong_wind']);
const VALUES = Object.freeze(['altitude', 'speed', 'vertical_speed']);
const CONDITIONS = Object.freeze(['reach', 'below', 'above', 'hold']);
const FUEL_MEASURES = Object.freeze(['quantity', 'endurance', 'percent', 'imbalance']);
const FUEL_TANKS = Object.freeze(['total', 'left', 'right']);
const FUEL_UNITS = Object.freeze(['gal', 'l', 'lbs', 'kg', 'min']);
const REASONS = Object.freeze(['ok', 'cockpit_control', 'not_allowed', 'not_possible', 'unclear']);

const available = (entry, capabilities = {}) => !entry.capability || capabilities[entry.capability] === true;
const triggerIds = capabilities => TRIGGERS.filter(entry => available(entry, capabilities)).map(entry => entry.id);
const toolIds = capabilities => TOOLS.filter(entry => available(entry, capabilities)).map(entry => entry.id);

// Antwortschema fuer den Planer (Gemini responseSchema). Pflichtfelder bewusst knapp; alles andere nullable.
function schema(capabilities = {}) {
  const props = {
    op: { type: 'string', enum: OPS.slice() },
    ref: { type: 'integer', nullable: true },
    feasible: { type: 'boolean' },
    reason: { type: 'string', enum: REASONS.slice() },
    trigger: { type: 'string', enum: triggerIds(capabilities), nullable: true },
    minutes: { type: 'number', nullable: true },
    clock: { type: 'string', nullable: true },
    waypoint: { type: 'integer', nullable: true },
    airspaceKinds: { type: 'array', items: { type: 'string', enum: AIRSPACE_KINDS.slice() }, nullable: true },
    value: { type: 'string', enum: VALUES.slice(), nullable: true },
    condition: { type: 'string', enum: CONDITIONS.slice(), nullable: true },
    target: { type: 'number', nullable: true },
    tolerance: { type: 'number', nullable: true },
    fuelMeasure: { type: 'string', enum: FUEL_MEASURES.slice(), nullable: true },
    fuelUnit: { type: 'string', enum: FUEL_UNITS.slice(), nullable: true },
    fuelTarget: { type: 'number', nullable: true },
    fuelTank: { type: 'string', enum: FUEL_TANKS.slice(), nullable: true },
    weather: { type: 'string', enum: WEATHER.slice(), nullable: true },
    fraction: { type: 'number', nullable: true },
    leadMinutes: { type: 'number', nullable: true },
    leadNm: { type: 'number', nullable: true },
    repeatWords: { type: 'string' },
    repeat: { type: 'boolean' },
    steps: { type: 'array', items: { type: 'object', properties: {
      tool: { type: 'string', enum: toolIds(capabilities) },
      station: { type: 'string', nullable: true },
      radio: { type: 'string', enum: ['COM1', 'COM2'], nullable: true },
      frequency: { type: 'number', nullable: true } },
    required: ['tool'] } },
    task: { type: 'string' },
    spoken: { type: 'string' }
  };
  if (!capabilities.fuel) { delete props.fuelMeasure; delete props.fuelUnit; delete props.fuelTarget; delete props.fuelTank; }
  if (!capabilities.airspace) delete props.airspaceKinds;
  if (!capabilities.weather) delete props.weather;
  if (!capabilities.route) delete props.fraction;
  return { type: 'object', properties: props, required: ['op', 'feasible', 'reason', 'repeatWords', 'repeat', 'steps', 'task', 'spoken'],
    propertyOrdering: Object.keys(props) };
}

// Katalog fuer den Planer-Prompt (ohne Beispielsaetze).
function catalogText(capabilities = {}) {
  const triggers = TRIGGERS.filter(entry => available(entry, capabilities)).map(entry => `- ${entry.id}: ${entry.text}`).join('\n');
  const tools = TOOLS.filter(entry => available(entry, capabilities)).map(entry => `- ${entry.id}: ${entry.text}`).join('\n');
  const leads = LEAD_TRIGGERS.filter(id => triggerIds(capabilities).includes(id)).join(', ');
  return `AUSLOESER (trigger, genau einer):\n${triggers}\nVorlauf bei ${leads}: leadMinutes (Minuten vorher) oder leadNm (Meilen vorher); ohne Angabe beim Erreichen. „Kurz vor“ = leadMinutes 3.\n`
    + 'Dauer: Soll diese Aufgabe nicht nach einer Meldung erledigt sein, sondern weiterlaufen (immer wieder melden, laufend aufpassen, im Blick behalten), zitiere in repeatWords woertlich die Worte des Piloten, die das verlangen, und setze repeat = true. Sonst repeatWords leer und repeat = false. Worte, die nur sein eigenes Verhalten beschreiben, zaehlen nicht.\n\n'
    + `WERKZEUGE (steps, in der Reihenfolge, in der du sie ausfuehrst):\n${tools}`;
}

module.exports = { TRIGGERS, TOOLS, LEAD_TRIGGERS, OPS, AIRSPACE_KINDS, WEATHER, VALUES, CONDITIONS, FUEL_MEASURES, FUEL_UNITS, FUEL_TANKS, REASONS,
  triggerIds, toolIds, schema, catalogText };
