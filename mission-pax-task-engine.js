'use strict';
// Geplante Aufgaben des Pax (docs/Pax Tasks.md): reine Engine ohne KI und ohne I/O.
// - prueft Plaene des Planers (Rueckfrage statt falscher Zusage), fuehrt die Liste (max 8),
// - wertet die Ausloeser im Takt aus und liefert faellige Aufgaben mit Fakten fuer die Meldung.
// Zustand je Takt (vom Tracker-Adapter gebaut, im Teststand von der Flug-Attrappe):
//   { t (s Laufzeit ohne Pause), clockS (Sim-Ortszeit s des Tages|null), altFt, gsKt, vsFpm, onGround, landed,
//     waypoints: [Name], waypointsNm: [NM bis dorthin|null wenn vorbei], nextIndex, destination, destNm|null,
//     routeFraction|null, airspacesAhead: [{ id, kind, name, seconds, lower, upper, frequencies }],
//     weather: { rain, snow, cloud, poor_visibility, strong_wind },
//     fuel: { lbs, gal, lbsPerGal, enduranceMin, capGal, leftGal, rightGal, leftCapGal, rightCapGal },
//     lat, lon (Ortsaufgaben), linesHit: [Aufgaben-ID, deren Fluss/Strasse/Grenze gerade unter euch liegt] }

const DEFAULT_TOLERANCE = Object.freeze({ altitude: 200, speed: 10, vertical_speed: 500 });
const HYSTERESIS = Object.freeze({ altitude: 60, speed: 3, vertical_speed: 150 });
const UNIT = Object.freeze({ altitude: 'ft', speed: 'kt', vertical_speed: 'ft/min' });
const VALUE_LABEL = Object.freeze({ altitude: 'Hoehe', speed: 'Fahrt', vertical_speed: 'Steig-/Sinkrate' });
const WEATHER_LABEL = Object.freeze({ rain: 'Regen', snow: 'Schnee', cloud: 'Wolken', poor_visibility: 'schlechte Sicht', strong_wind: 'starker Wind' });
const AIRSPACE_LABEL = Object.freeze({ alle: 'Luftraum', ctr: 'Kontrollzone', c: 'Luftraum C', d: 'Luftraum D', tmz: 'TMZ', rmz: 'RMZ',
  sperr: 'Sperrgebiet', gefahr: 'Gefahrengebiet' });
const DEBOUNCE_S = 5;          // Bedingung muss so lange anliegen (Boeen)
const REARM_S = 15;            // Wache meldet erst wieder, wenn so lange wieder alles gut war
const MAX_TASKS = 8;
const AIRSPACE_DEFAULT_LEAD_S = 120;
const AIRSPACE_MAX_LEAD_S = 600;
const MIN_GS_KT = 40;
const LBS_PER_KG = 2.20462;
const L_PER_GAL = 3.78541;
const AVGAS_LBS_PER_GAL = 6;
const ONE_SHOT = Object.freeze(['now', 'clock', 'waypoint', 'destination', 'route_fraction', 'landing', 'fuel', 'place', 'line']);
const PLACE_RADIUS_NM = 2;     // naeher als so gilt ein Ort als ueberflogen
const LINE_KINDS = Object.freeze(['river', 'road', 'border']);

const norm = text => String(text || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const num = value => (value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));
const clean = (value, max) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
const fmtMin = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const distanceNm = (a, b) => Math.hypot((b.lat - a.lat) * 60, (b.lon - a.lon) * 60 * Math.cos(a.lat * Math.PI / 180));
const gsFor = state => Math.max(MIN_GS_KT, num(state.gsKt) || 0);

// Luftraumart aus OpenAIP-Typ/Klasse (wie „Was ist hier?“); E, F, G, FIS: nie gemeldet.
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
  if ([0, 7, 26].includes(type) && (letter === 'A' || letter === 'B')) return 'c';
  return '';
}
function airspaceMatches(kind, kinds) {
  if (!kind || kind === 'alle' || !AIRSPACE_LABEL[kind]) return false;
  const list = Array.isArray(kinds) && kinds.length ? kinds : ['alle'];
  return list.includes('alle') || list.includes(kind);
}

function currentValue(value, state) {
  if (value === 'altitude') return num(state.altFt);
  if (value === 'speed') return num(state.gsKt);
  if (value === 'vertical_speed') return num(state.vsFpm);
  return null;
}

// Vor dem Abheben sind Strecken-Ausloeser nie faellig (Feldtest 11.12.2026: „10 Min vor Ziel“ kam im Stand, weil
// die Restzeit am Boden mit der Mindestfahrt gerechnet wird).
const beforeTakeoff = state => state.onGround === true && state.flown !== true;

function leadNmFor(task, state) {
  if (num(task.leadNm) != null) return Math.max(0, task.leadNm);
  if (num(task.leadMinutes) != null) return Math.max(0, task.leadMinutes) * gsFor(state) / 60;
  return null;
}

function clockToSeconds(clock, state) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(clock || '').trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59 || num(state.clockS) == null) return null;
  const at = Number(m[1]) * 3600 + Number(m[2]) * 60;
  let wait = at - state.clockS;
  if (wait <= 0) wait += 86400;
  return wait > 12 * 3600 ? null : wait; // weiter als 12 h: eher missverstanden
}

// Kraftstoff: Grenze in Pfund (Menge), Minuten (Restflugzeit) oder Prozent der Tankgroesse.
function fuelLimit(measure, target, unit, state) {
  if (measure === 'endurance') return { measure, limit: target, unit: 'min' };
  if (measure === 'percent') return { measure, limit: target, unit: '%' };
  const perGal = num(state.fuel?.lbsPerGal) || AVGAS_LBS_PER_GAL;
  // Ohne Einheit: beim Tankunterschied Gallonen (so lesen Piloten die Anzeige), sonst Pfund wie bisher.
  const u = unit || (measure === 'imbalance' ? 'gal' : 'lbs');
  const lbs = u === 'kg' ? target * LBS_PER_KG : u === 'gal' ? target * perGal : u === 'l' ? target / L_PER_GAL * perGal : target;
  // Ungleichgewicht: faellig, wenn der Unterschied die Grenze erreicht. Negiert, damit fuer alle Masse gilt:
  // faellig, sobald der Wert auf oder unter die Grenze faellt.
  return { measure, limit: measure === 'imbalance' ? -lbs : lbs, unit: u, target };
}
// Menge (gal) und Groesse (gal) eines Tanks; total = alle zusammen.
function fuelTank(tank, state) {
  const f = state.fuel || {};
  const perGal = num(f.lbsPerGal) || AVGAS_LBS_PER_GAL;
  if (tank === 'left') return { gal: num(f.leftGal), cap: num(f.leftCapGal) };
  if (tank === 'right') return { gal: num(f.rightGal), cap: num(f.rightCapGal) };
  return { gal: num(f.gal) ?? (num(f.lbs) != null ? f.lbs / perGal : null), cap: num(f.capGal) };
}
function fuelNow(task, state) {
  if (task.fuelMeasure === 'endurance') return num(state.fuel?.enduranceMin);
  if (task.fuelMeasure === 'imbalance') {
    const left = num(state.fuel?.leftGal), right = num(state.fuel?.rightGal);
    if (left == null || right == null) return null;
    const diff = task.fuelTank === 'left' ? right - left : task.fuelTank === 'right' ? left - right : Math.abs(left - right);
    return -diff * (num(state.fuel?.lbsPerGal) || AVGAS_LBS_PER_GAL);
  }
  const tank = fuelTank(task.fuelTank, state);
  if (task.fuelMeasure === 'percent') return tank.gal != null && tank.cap > 0 ? tank.gal / tank.cap * 100 : null;
  if (task.fuelTank === 'left' || task.fuelTank === 'right') return tank.gal != null ? tank.gal * (num(state.fuel?.lbsPerGal) || AVGAS_LBS_PER_GAL) : null;
  return num(state.fuel?.lbs);
}

// Plan -> Aufgabe. Liefert { task } oder { error }. Alles, was sich rechnen oder pruefen laesst, entscheidet der Code.
function buildTask(plan, request, state, previous = null) {
  const src = previous
    ? { ...previous.plan, ...Object.fromEntries(Object.entries(plan || {}).filter(([, v]) => v != null && !(Array.isArray(v) && !v.length) && v !== '')) }
    : (plan || {});
  // Neuer Vorlauf in Minuten ersetzt einen alten in Meilen und umgekehrt.
  if (previous && plan.leadMinutes != null && plan.leadNm == null) delete src.leadNm;
  if (previous && plan.leadNm != null && plan.leadMinutes == null) delete src.leadMinutes;
  const trigger = src.trigger;
  if (!trigger) return { error: 'trigger_missing' };
  const quote = norm(src.repeatWords);
  const quoted = src.repeat === true && !!quote && norm(request).includes(quote);
  const keptRepeat = !!previous && plan?.repeat == null && previous.repeat;
  const task = { trigger, plan: sanitizePlan(src), what: clean(src.task, 120), repeat: quoted || keptRepeat, steps: [], createdS: num(state.t) || 0, fired: 0 };
  if (src.repeat === true && !task.repeat) task.repeatDropped = true; // KI wollte Dauer ohne belegbares Zitat
  switch (trigger) {
    case 'now': break;
    case 'time': {
      const minutes = num(src.minutes);
      if (minutes == null || minutes < 0.5 || minutes > 600) return { error: 'time_invalid' };
      task.intervalS = minutes * 60; task.dueS = task.createdS + task.intervalS; break;
    }
    case 'clock': {
      const wait = clockToSeconds(src.clock, state);
      if (wait == null) return { error: 'clock_invalid' };
      task.dueS = task.createdS + wait; task.clock = clean(src.clock, 5); break;
    }
    case 'waypoint': {
      const names = Array.isArray(state.waypoints) ? state.waypoints : [];
      let index = num(src.waypoint);
      if (index === 0) index = num(state.nextIndex);
      if (index == null || index < 1 || index >= names.length) return { error: 'waypoint_unknown' };
      if (num(state.nextIndex) != null && index < state.nextIndex) return { error: 'waypoint_passed' };
      task.waypoint = index; task.waypointName = clean(names[index], 60); break;
    }
    case 'destination': if (num(state.destNm) == null) return { error: 'no_destination' }; task.destination = clean(state.destination, 60); break;
    case 'airspace': task.kinds = (Array.isArray(src.airspaceKinds) && src.airspaceKinds.length ? src.airspaceKinds : ['alle']).filter(kind => AIRSPACE_LABEL[kind]); task.reported = []; break;
    case 'flight_value': {
      const value = src.value, condition = src.condition;
      if (!UNIT[value] || !['reach', 'below', 'above', 'hold'].includes(condition)) return { error: 'value_invalid' };
      let target = num(src.target);
      const now = currentValue(value, state);
      if (now == null) return { error: 'value_unavailable' };
      if (condition === 'hold') {
        task.ref = now; task.tolerance = Math.max(HYSTERESIS[value], Math.abs(num(src.tolerance) || DEFAULT_TOLERANCE[value]));
      } else {
        if (target == null) return { error: 'target_missing' };
        // „Sinkrate ueber 1000“ kommt oft als below 1000: Sinken ist negativ.
        if (value === 'vertical_speed' && condition === 'below' && target > 0) target = -target;
        if (value !== 'vertical_speed' && target < 0) return { error: 'target_invalid' };
        task.target = target;
        if (condition === 'reach') {
          if (Math.abs(now - target) <= HYSTERESIS[value]) return { error: 'already_there' };
          task.from = Math.sign(now - target);
        }
      }
      task.value = value; task.condition = condition; task.armed = false; task.badSinceS = null; task.goodSinceS = task.createdS; break;
    }
    case 'fuel': {
      // Restflugzeit kommt vom Planer oft als minutes statt target (Trockenlauf 11.12.2026).
      const given = [src.fuelTarget, src.target].map(num).find(value => value != null);
      const minutesOnly = given == null && num(src.minutes) != null;
      const measure = ['percent', 'imbalance'].includes(src.fuelMeasure) ? src.fuelMeasure
        : src.fuelMeasure === 'endurance' || src.fuelUnit === 'min' || minutesOnly ? 'endurance' : 'quantity';
      const target = minutesOnly ? num(src.minutes) : given ?? null;
      if (target == null || target <= 0 || (measure === 'percent' && target >= 100)) return { error: 'fuel_threshold_missing' };
      const limit = fuelLimit(measure, target, measure === 'endurance' ? 'min' : (src.fuelUnit === 'min' ? 'lbs' : src.fuelUnit), state);
      task.fuelMeasure = measure; task.fuelLimit = limit.limit; task.fuelTarget = target; task.fuelUnit = limit.unit;
      // Ungleichgewicht in beide Richtungen (Probe 11.12.2026: die Seite verwechselte der Planer oft); die Meldung nennt
      // beide Tankstaende, so hoert der Pilot, welcher leerer ist.
      task.fuelTank = !['endurance', 'imbalance'].includes(measure) && (src.fuelTank === 'left' || src.fuelTank === 'right') ? src.fuelTank : 'total';
      const now = fuelNow(task, state);
      // Einzeltank oder Tankgroesse unbekannt (Flugzeug meldet sie nicht): ehrlich nachfragen statt raten.
      if (measure !== 'endurance' && now == null) return { error: task.fuelTank !== 'total' || measure === 'imbalance' ? 'fuel_tank_unavailable' : measure === 'percent' ? 'fuel_capacity_unavailable' : 'fuel_unavailable' };
      if (now != null && now <= limit.limit) return { error: measure === 'imbalance' ? 'fuel_imbalance_already' : 'fuel_already_below' };
      task.armed = now != null; break;
    }
    case 'weather': if (!WEATHER_LABEL[src.weather]) return { error: 'weather_invalid' }; task.weather = src.weather; task.armed = !state.weather?.[src.weather]; break;
    case 'route_fraction': {
      const f = num(src.fraction);
      if (f == null || f <= 0 || f >= 1) return { error: 'fraction_invalid' };
      if (num(state.routeFraction) == null) return { error: 'no_destination' };
      if (state.routeFraction >= f) return { error: 'fraction_passed' };
      task.fraction = f; break;
    }
    case 'landing': break;
    case 'place': {
      const lat = num(src.place?.lat), lon = num(src.place?.lon);
      if (lat == null || lon == null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return { error: 'place_unknown' };
      task.place = { name: clean(src.place.name, 60), lat, lon }; task.lastNm = null; break;
    }
    case 'line': {
      const kind = src.line?.kind;
      const words = (Array.isArray(src.line?.words) ? src.line.words : []).map(word => clean(word, 40)).filter(Boolean).slice(0, 8);
      if (!LINE_KINDS.includes(kind) || (kind !== 'border' && !words.length)) return { error: 'place_unknown' };
      task.line = { name: clean(src.line.name, 60), kind, words, country: kind === 'border' ? clean(src.line.country, 3) : '' }; break;
    }
    default: return { error: 'trigger_unknown' };
  }
  if (['waypoint', 'destination', 'airspace', 'place'].includes(trigger)) { task.leadNm = num(src.leadNm); task.leadMinutes = num(src.leadMinutes); }
  // Werkzeugkette: Standby braucht vorher die Frequenz.
  const steps = (Array.isArray(src.steps) ? src.steps : []).filter(step => step && step.tool).slice(0, 4);
  for (const step of steps) {
    let frequency = null;
    if (step.tool === 'radio_standby' && step.frequency != null) {
      // Nur eine Zahl, die der Pilot selbst genannt hat (keine erfundene Frequenz); sonst schaut der Pax nach.
      const spoken = String(request || '').replace(/(\d),(\d)/g, '$1.$2');
      const wanted = String(step.frequency).replace(',', '.').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
      if (spoken.includes(wanted)) {
        frequency = Number(wanted);
        if (!(frequency >= 118 && frequency <= 136.975)) return { error: 'frequency_invalid' }; // Flugfunk 118.000-136.975
      }
    }
    if (step.tool === 'radio_standby' && frequency == null && !task.steps.some(s => s.tool === 'radio_lookup')) task.steps.push({ tool: 'radio_lookup', station: clean(step.station, 60) || 'Ziel' });
    task.steps.push({ tool: step.tool, station: frequency == null ? clean(step.station, 60) || null : null, radio: step.radio === 'COM2' ? 'COM2' : step.radio === 'COM1' ? 'COM1' : null, frequency });
  }
  if (!task.steps.length) task.steps.push({ tool: 'remind', station: null, radio: null, frequency: null });
  for (const step of task.steps) if (step.tool === 'radio_lookup' && !step.station) step.station = 'Ziel';
  return { task };
}

// Nur die Felder des Plans, die fuer eine spaetere Aenderung gebraucht werden (ohne spoken).
function sanitizePlan(src) {
  const keep = ['trigger', 'minutes', 'clock', 'waypoint', 'airspaceKinds', 'value', 'condition', 'target', 'tolerance', 'fuelMeasure', 'fuelUnit', 'fuelTarget', 'fuelTank',
    'weather', 'fraction', 'place', 'line', 'leadMinutes', 'leadNm', 'repeat', 'repeatWords', 'steps', 'task'];
  return JSON.parse(JSON.stringify(Object.fromEntries(keep.filter(key => src[key] != null).map(key => [key, src[key]]))));
}

// Kurze Beschreibung (deutsch) fuer Liste, Prompts und Logs ohne Pilotenworte (what weglassen).
function describe(task, state = {}, options = {}) {
  const lead = task.leadMinutes != null ? `${task.leadMinutes} Min vor ` : task.leadNm != null ? `${task.leadNm} NM vor ` : '';
  const t = num(state.t) || 0;
  let when = '';
  switch (task.trigger) {
    case 'now': when = 'sofort'; break;
    case 'time': when = `${task.repeat ? 'alle' : 'in'} ${Math.round(task.intervalS / 60 * 10) / 10} Min (noch ${fmtMin(Math.max(0, task.dueS - t))})`; break;
    case 'clock': when = `um ${task.clock} Uhr`; break;
    case 'waypoint': when = `${lead || 'an '}Wegpunkt ${task.waypoint}${task.waypointName ? ` ${task.waypointName}` : ''}`; break;
    case 'destination': when = `${lead || 'am '}Ziel${task.destination ? ` ${task.destination}` : ''}`; break;
    case 'airspace': when = `${lead || 'vor '}${task.repeat ? 'jedem' : 'dem naechsten'} Luftraum (${task.kinds.map(kind => AIRSPACE_LABEL[kind]).join(', ')})`; break;
    case 'flight_value': {
      const u = UNIT[task.value], l = VALUE_LABEL[task.value];
      when = task.condition === 'hold' ? `${l} weicht mehr als ${task.tolerance} ${u} von ${Math.round(task.ref)} ${u} ab`
        : task.condition === 'reach' ? `${l} erreicht ${task.target} ${u}` : `${l} ${task.condition === 'below' ? 'unter' : 'ueber'} ${task.target} ${u}`;
      break;
    }
    case 'fuel': {
      const tank = task.fuelTank === 'left' ? ' im linken Tank' : task.fuelTank === 'right' ? ' im rechten Tank' : '';
      const imbalance = task.fuelTank === 'left' ? `linker Tank ${task.fuelTarget} ${task.fuelUnit} leerer als der rechte`
        : task.fuelTank === 'right' ? `rechter Tank ${task.fuelTarget} ${task.fuelUnit} leerer als der linke` : `Tanks ${task.fuelTarget} ${task.fuelUnit} auseinander`;
      when = task.fuelMeasure === 'imbalance' ? imbalance : task.fuelMeasure === 'endurance' ? `Sprit reicht nur noch ${task.fuelTarget} Min`
        : task.fuelMeasure === 'percent' ? `Sprit${tank} unter ${task.fuelTarget} % der Tankgroesse` : `Sprit${tank} unter ${task.fuelTarget} ${task.fuelUnit}`;
      break;
    }
    case 'weather': when = `wenn ${WEATHER_LABEL[task.weather]} aufkommt`; break;
    case 'route_fraction': when = `nach ${Math.round(task.fraction * 100)} % der Strecke`; break;
    case 'landing': when = 'nach der Landung'; break;
    case 'place': when = `${lead || 'ueber '}${task.place.name || 'dem Ort'}`; break;
    case 'line': when = task.line.kind === 'border' ? `an der Landesgrenze${task.line.country ? ` (${task.line.country})` : ''}` : `beim Ueberfliegen: ${task.line.name}`; break;
  }
  const lasting = task.repeat && !['time', 'airspace'].includes(task.trigger) && !ONE_SHOT.includes(task.trigger) ? ', dauerhaft' : '';
  const tools = task.steps.map(s => toolLabel(s)).join(' > ');
  return options.withoutWhat ? `${when}${lasting} [${tools}]` : `${when}${lasting}: ${task.what || '-'} [${tools}]`;
}
function toolLabel(step) {
  const labels = { remind: 'erinnern', radio_lookup: 'Frequenz nachschauen', radio_standby: 'Funk auf Standby', manifest_lookup: 'Manifest', mission_status: 'Missionsstand',
    nearest_airports: 'naechste Plaetze', look_outside: 'rausschauen' };
  return `${labels[step.tool] || step.tool}${step.station ? ` (${step.station})` : step.frequency ? ` (${step.frequency.toFixed(3)})` : ''}${step.radio ? ` ${step.radio}` : ''}`;
}

function createEngine(options = {}) {
  const max = options.maxTasks || MAX_TASKS;
  let tasks = Array.isArray(options.tasks) ? JSON.parse(JSON.stringify(options.tasks)) : [];
  let nextId = Math.max(1, Number(options.nextId) || 1, ...tasks.map(task => (Number(task.id) || 0) + 1));

  const list = () => tasks.slice();
  const numbered = (state, opts) => tasks.map((task, i) => `${i + 1}. ${describe(task, state, opts)}`).join('\n');
  const exportState = () => ({ tasks: JSON.parse(JSON.stringify(tasks)), nextId });
  const clear = () => { tasks = []; };
  const needs = trigger => tasks.some(task => task.trigger === trigger);
  // Wie weit die Luftraum-Vorausschau blicken muss (s).
  function airspaceHorizonS(state) {
    const leads = tasks.filter(task => task.trigger === 'airspace').map(task => {
      const nm = leadNmFor(task, state);
      return nm == null ? AIRSPACE_DEFAULT_LEAD_S : nm / gsFor(state) * 3600;
    });
    return leads.length ? Math.min(AIRSPACE_MAX_LEAD_S, Math.max(...leads) + 15) : 0;
  }

  // taskId (Antwortzug v2) statt Nummer: gilt auch, wenn seit der Frage eine Aufgabe erledigt wurde.
  const refOf = plan => (num(plan.taskId) == null ? num(plan.ref) : tasks.findIndex(task => task.id === num(plan.taskId)) + 1 || -1);
  // Ergebnis: { kind: created|changed|cancelled|refused|ask_back, task?, error?, reason?, count? }
  function apply(plan = {}, request, state) {
    const op = OPS_SET.has(plan.op) ? plan.op : 'create';
    if (plan.feasible !== true) return { kind: 'refused', reason: plan.reason || 'unclear' };
    if (op === 'cancel') {
      const ref = refOf(plan);
      if (ref === 0) { const count = tasks.length; tasks = []; return count ? { kind: 'cancelled', count } : { kind: 'ask_back', error: 'no_tasks' }; }
      const index = ref != null ? ref - 1 : (tasks.length === 1 ? 0 : -1);
      if (index < 0 || index >= tasks.length) return { kind: 'ask_back', error: tasks.length ? 'which_task' : 'no_tasks' };
      const [removed] = tasks.splice(index, 1);
      return { kind: 'cancelled', task: removed, count: 1 };
    }
    if (op === 'change') {
      const ref = refOf(plan);
      const index = ref != null ? ref - 1 : (tasks.length === 1 ? 0 : -1);
      if (index < 0 || index >= tasks.length) return { kind: 'ask_back', error: tasks.length ? 'which_task' : 'no_tasks' };
      const built = buildTask(plan, request, state, tasks[index]);
      if (built.error) return { kind: 'ask_back', error: built.error };
      built.task.id = tasks[index].id;
      tasks[index] = built.task;
      return { kind: 'changed', task: built.task };
    }
    if (tasks.length >= max) return { kind: 'ask_back', error: 'too_many' };
    const built = buildTask(plan, request, state);
    if (built.error) return { kind: 'ask_back', error: built.error };
    built.task.id = nextId++;
    tasks.push(built.task);
    return { kind: 'created', task: built.task };
  }

  function valueCheck(task, state) {
    const v = currentValue(task.value, state), h = HYSTERESIS[task.value];
    if (v == null) return { bad: false, good: false };
    switch (task.condition) {
      case 'hold': return { bad: Math.abs(v - task.ref) > task.tolerance, good: Math.abs(v - task.ref) < task.tolerance - h };
      case 'below': return { bad: v < task.target, good: v > task.target + h };
      case 'above': return { bad: v > task.target, good: v < task.target - h };
      case 'reach': { const side = Math.sign(v - task.target); return { bad: side !== task.from || Math.abs(v - task.target) <= h / 2, good: false }; }
    }
    return { bad: false, good: true };
  }

  // Ein Takt. Liefert faellige Aufgaben [{ task, info }]; erledigte werden entfernt.
  function tick(state = {}) {
    const due = [];
    const t = num(state.t) || 0;
    for (const task of tasks) {
      let info = null;
      switch (task.trigger) {
        case 'now': info = {}; break;
        case 'time': if (t >= task.dueS) { info = {}; if (task.repeat) task.dueS += task.intervalS; } break;
        case 'clock': if (t >= task.dueS) info = {}; break;
        case 'waypoint': {
          if (beforeTakeoff(state)) break;
          const dist = num(state.waypointsNm?.[task.waypoint]);
          const passed = num(state.nextIndex) != null && state.nextIndex > task.waypoint;
          const lead = leadNmFor(task, state);
          if (passed || (dist != null && dist <= Math.max(lead ?? 0, 0.5))) info = { distNm: passed ? 0 : Math.max(0, dist), minutes: passed ? 0 : Math.max(0, dist) / gsFor(state) * 60 };
          break;
        }
        case 'destination': {
          if (beforeTakeoff(state)) break;
          const dist = num(state.destNm);
          const lead = leadNmFor(task, state);
          if (dist != null && dist <= Math.max(lead ?? 0, 1)) info = { distNm: dist, minutes: dist / gsFor(state) * 60 };
          break;
        }
        case 'airspace': {
          if (state.onGround) break;
          const nm = leadNmFor(task, state);
          const leadS = nm == null ? AIRSPACE_DEFAULT_LEAD_S : nm / gsFor(state) * 3600;
          const hit = (Array.isArray(state.airspacesAhead) ? state.airspacesAhead : []).find(a => a && !task.reported.includes(a.id)
            && airspaceMatches(a.kind, task.kinds) && a.seconds > 0 && a.seconds <= leadS);
          if (hit) { task.reported.push(hit.id); task.reported = task.reported.slice(-40); info = { airspace: hit, minutes: hit.seconds / 60 }; }
          break;
        }
        case 'flight_value': {
          if (state.onGround) break;
          const { bad, good } = valueCheck(task, state);
          if (!task.armed) { if (!bad && currentValue(task.value, state) != null) task.armed = true; break; } // erst „gut“, dann „schlecht“
          if (bad) {
            task.goodSinceS = null;
            if (task.badSinceS == null) task.badSinceS = t;
            if (!task.episodeFired && t - task.badSinceS >= DEBOUNCE_S) {
              task.episodeFired = true;
              info = { value: Math.round(currentValue(task.value, state)), ref: task.ref != null ? Math.round(task.ref) : task.target, unit: UNIT[task.value] };
            }
          } else {
            task.badSinceS = null;
            if (good) { if (task.goodSinceS == null) task.goodSinceS = t; if (task.episodeFired && t - task.goodSinceS >= REARM_S) task.episodeFired = false; }
          }
          break;
        }
        case 'fuel': {
          const now = fuelNow(task, state);
          if (now == null) break;
          if (now > task.fuelLimit) { task.armed = true; task.badSinceS = null; break; }
          if (!task.armed) break;
          if (task.badSinceS == null) task.badSinceS = t;
          if (t - task.badSinceS >= DEBOUNCE_S * 2) {
            const tank = fuelTank(task.fuelTank, state);
            info = { fuel: { lbs: num(state.fuel?.lbs), gal: num(state.fuel?.gal), enduranceMin: num(state.fuel?.enduranceMin),
              tank: task.fuelTank || 'total', tankGal: tank.gal, tankPercent: tank.gal != null && tank.cap > 0 ? tank.gal / tank.cap * 100 : null,
              ...(task.fuelMeasure === 'imbalance' ? { imbalance: true, leftGal: num(state.fuel?.leftGal), rightGal: num(state.fuel?.rightGal) } : {}) } };
          }
          break;
        }
        case 'weather': {
          const on = !!state.weather?.[task.weather];
          if (!on) task.armed = true;
          else if (task.armed) { task.armed = false; info = {}; }
          break;
        }
        case 'route_fraction': if (!beforeTakeoff(state) && num(state.routeFraction) != null && state.routeFraction >= task.fraction) info = {}; break;
        case 'landing': if (state.landed) info = {}; break;
        case 'place': {
          if (state.onGround !== false || num(state.lat) == null || num(state.lon) == null) break;
          const dist = distanceNm(state, task.place);
          const closing = task.lastNm != null && dist < task.lastNm;
          task.lastNm = dist;
          const lead = leadNmFor(task, state);
          if (dist <= PLACE_RADIUS_NM || (lead && closing && num(state.gsKt) >= MIN_GS_KT && dist <= lead)) info = { distNm: dist, minutes: dist / gsFor(state) * 60 };
          break;
        }
        case 'line': if (state.onGround === false && state.linesHit?.includes(task.id)) info = {}; break;
      }
      if (info) { task.fired++; due.push({ task, info }); }
    }
    // Einmalige Ereignisse (Wegpunkt, Ziel, Uhrzeit …) sind nach der Meldung immer erledigt, der Rest nur ohne Dauer.
    const done = new Set(due.filter(d => !d.task.repeat || ONE_SHOT.includes(d.task.trigger)).map(d => d.task));
    tasks = tasks.filter(task => !done.has(task));
    return due;
  }

  return { apply, tick, list, numbered, describe, exportState, clear, needs, airspaceHorizonS };
}
const OPS_SET = new Set(['create', 'change', 'cancel']);

// Verbrauch aus dem Mengenabfall (kein Fuel-Flow-Wert): Proben nur im Flug, Fenster 5-10 min.
function createFuelRate(options = {}) {
  const windowS = options.windowS || 600;
  const minSpanS = options.minSpanS || 300;
  let samples = [];
  function add(t, lbs, airborne) {
    if (!Number.isFinite(t) || !Number.isFinite(lbs)) return;
    if (!airborne) { samples = []; return; }
    // Tanken oder Sprung (Menge steigt deutlich): neu anfangen.
    if (samples.length && lbs > samples[samples.length - 1].lbs + 2) samples = [];
    samples.push({ t, lbs });
    samples = samples.filter(sample => t - sample.t <= windowS);
  }
  function lbsPerMin() {
    if (samples.length < 2) return null;
    const first = samples[0], last = samples[samples.length - 1];
    const span = last.t - first.t;
    if (span < minSpanS) return null;
    const rate = (first.lbs - last.lbs) / (span / 60);
    return rate > 0.05 ? rate : null;
  }
  function enduranceMin(lbs) {
    const rate = lbsPerMin();
    return rate && Number.isFinite(lbs) ? lbs / rate : null;
  }
  return { add, lbsPerMin, enduranceMin, reset: () => { samples = []; } };
}

const ASK_BACK = Object.freeze({
  de: {
    place_unknown: 'Den Ort finde ich gerade nicht sicher. Kannst du ihn genauer sagen, mit Nachbarort oder Kennung?',
    trigger_missing: 'Moment, wann genau soll ich das machen?',
    time_invalid: 'Wie viele Minuten genau?',
    clock_invalid: 'Um welche Uhrzeit genau?',
    waypoint_unknown: 'Welchen Wegpunkt meinst du genau?',
    waypoint_passed: 'Den Wegpunkt haben wir schon hinter uns. Welchen meinst du?',
    no_destination: 'Wir haben gerade kein festes Ziel auf der Route. Wann genau?',
    value_invalid: 'Worauf genau soll ich achten?',
    value_unavailable: 'Den Wert sehe ich gerade nicht. Worauf soll ich sonst achten?',
    target_missing: 'Bei welchem Wert genau?',
    target_invalid: 'Bei welchem Wert genau?',
    already_there: 'Da sind wir doch gerade schon. Meinst du einen anderen Wert?',
    fuel_threshold_missing: 'Ab wie viel Sprit soll ich dir Bescheid sagen?',
    fuel_unavailable: 'Die Tankanzeige kann ich von hier nicht ablesen.',
    fuel_already_below: 'So wenig haben wir doch jetzt schon. Meinst du einen anderen Wert?',
    fuel_tank_unavailable: 'Die einzelnen Tanks kann ich hier nicht ablesen, nur die Gesamtmenge. Ab wie viel soll ich mich melden?',
    fuel_capacity_unavailable: 'Wie gross die Tanks sind, sehe ich hier nicht. Sag mir lieber eine Menge, ab der ich mich melden soll.',
    fuel_imbalance_already: 'So weit auseinander sind die Tanks jetzt schon. Meinst du einen anderen Wert?',
    weather_invalid: 'Auf welches Wetter soll ich achten?',
    fraction_invalid: 'Ab welchem Teil der Strecke genau?',
    fraction_passed: 'Das Stueck haben wir schon hinter uns.',
    which_task: 'Welche meiner Aufgaben meinst du?',
    no_tasks: 'Ich hab mir gerade gar nichts gemerkt.',
    frequency_invalid: 'Welche Frequenz genau?',
    too_many: 'Ich hab schon so viel im Kopf. Soll ich etwas anderes dafuer streichen?',
    trigger_unknown: 'Moment, wann genau soll ich das machen?',
    planner_failed: 'Entschuldige, das hab ich gerade nicht mitbekommen. Sagst du es nochmal?'
  },
  en: {
    place_unknown: 'I cannot place that for sure. Can you be more precise, with a nearby town or the airfield code?',
    trigger_missing: 'Hang on, when exactly should I do that?',
    time_invalid: 'How many minutes exactly?',
    clock_invalid: 'At what time exactly?',
    waypoint_unknown: 'Which waypoint do you mean?',
    waypoint_passed: 'We are already past that waypoint. Which one do you mean?',
    no_destination: 'We do not have a fixed destination on the route right now. When exactly?',
    value_invalid: 'What exactly should I keep an eye on?',
    value_unavailable: 'I cannot see that value right now. What else should I watch?',
    target_missing: 'At what value exactly?',
    target_invalid: 'At what value exactly?',
    already_there: 'We are already there. Do you mean a different value?',
    fuel_threshold_missing: 'How low should the fuel get before I tell you?',
    fuel_unavailable: 'I cannot read the fuel gauge from here.',
    fuel_already_below: 'We are already below that. Do you mean a different value?',
    fuel_tank_unavailable: 'I can only read the total, not the single tanks. At what amount should I tell you?',
    fuel_capacity_unavailable: 'I cannot see how big the tanks are. Give me an amount instead and I will tell you.',
    fuel_imbalance_already: 'The tanks are already that far apart. Do you mean a different value?',
    weather_invalid: 'What kind of weather should I look out for?',
    fraction_invalid: 'After which part of the trip exactly?',
    fraction_passed: 'We are already past that part.',
    which_task: 'Which of my tasks do you mean?',
    no_tasks: 'I do not have anything noted right now.',
    frequency_invalid: 'Which frequency exactly?',
    too_many: 'I already have a lot to keep track of. Should I drop something else?',
    trigger_unknown: 'Hang on, when exactly should I do that?',
    planner_failed: 'Sorry, I did not quite catch that. Could you say it again?'
  }
});
function askBackText(error, language = 'de') {
  const table = ASK_BACK[language === 'en' ? 'en' : 'de'];
  return table[error] || table.trigger_missing;
}

// ---- Antwortzug v2 (Umbauplan §26.17): feste Saetze statt der Worte eines Planers ----
// Was gemerkt wurde, zum Vorlesen; nur aus der Aufgabe, damit nie mehr zugesagt wird, als die Engine tut.
const SPOKEN = Object.freeze({
  de: {
    values: { altitude: 'die Höhe', speed: 'die Geschwindigkeit', vertical_speed: 'die Steigrate' }, units: { altitude: 'Fuß', speed: 'Knoten', vertical_speed: 'Fuß pro Minute' },
    fuelUnits: { gal: 'Gallonen', l: 'Liter', lbs: 'Pfund', kg: 'Kilogramm', min: 'Minuten', '%': 'Prozent' },
    weather: { rain: 'es regnet', snow: 'es schneit', cloud: 'wir in Wolken kommen', poor_visibility: 'die Sicht schlecht wird', strong_wind: 'starker Wind aufkommt' },
    airspace: { alle: 'Luftraum', ctr: 'Kontrollzone', c: 'Luftraum Charlie', d: 'Luftraum Delta', tmz: 'Transponderzone', rmz: 'Funkzone', sperr: 'Sperrgebiet', gefahr: 'Gefahrengebiet' }
  },
  en: {
    values: { altitude: 'our altitude', speed: 'our speed', vertical_speed: 'our vertical speed' }, units: { altitude: 'feet', speed: 'knots', vertical_speed: 'feet per minute' },
    fuelUnits: { gal: 'gallons', l: 'litres', lbs: 'pounds', kg: 'kilograms', min: 'minutes', '%': 'percent' },
    weather: { rain: 'it starts raining', snow: 'it starts snowing', cloud: 'we get into clouds', poor_visibility: 'visibility gets poor', strong_wind: 'strong wind picks up' },
    airspace: { alle: 'airspace', ctr: 'control zone', c: 'class Charlie airspace', d: 'class Delta airspace', tmz: 'transponder zone', rmz: 'radio zone', sperr: 'restricted area', gefahr: 'danger area' }
  }
});
function spokenWhen(task, language = 'de') {
  const en = language === 'en', words = SPOKEN[en ? 'en' : 'de'];
  const amount = value => (en ? String(value) : String(value).replace('.', ','));
  const count = (value, one, many) => (Number(value) === 1 ? one : `${amount(value)} ${many}`);
  const minutes = value => count(value, en ? 'one minute' : 'eine Minute', en ? 'minutes' : 'Minuten');
  const lead = task.leadMinutes ? minutes(task.leadMinutes) : task.leadNm ? count(task.leadNm, en ? 'one mile' : 'eine Meile', en ? 'miles' : 'Meilen') : '';
  const at = (name, plain) => (lead ? `${lead} ${en ? 'before' : 'vor'} ${name}` : `${plain} ${name}`);
  switch (task.trigger) {
    case 'now': return en ? 'right now' : 'jetzt gleich';
    case 'time': { const m = Math.round(task.intervalS / 6) / 10; return task.repeat ? (m === 1 ? (en ? 'every minute' : 'jede Minute') : `${en ? 'every' : 'alle'} ${minutes(m)}`) : `in ${m === 1 && !en ? 'einer Minute' : minutes(m)}`; }
    case 'clock': return en ? `at ${task.clock}` : `um ${task.clock} Uhr`;
    case 'waypoint': return at(task.waypointName || `${en ? 'waypoint' : 'Wegpunkt'} ${task.waypoint}`, en ? 'at' : 'bei');
    case 'destination': return lead ? `${lead} ${en ? 'before the destination' : 'vor dem Ziel'}` : en ? 'at the destination' : 'am Ziel';
    case 'airspace': {
      const kinds = task.kinds.map(kind => words.airspace[kind]).join(en ? ' or ' : ' oder ');
      return `${lead ? `${lead} ` : ''}${en ? 'before' : 'vor'} ${task.repeat ? (en ? 'every' : 'jedem Einflug') : (en ? 'the next' : 'dem nächsten Einflug')}: ${kinds}`;
    }
    case 'flight_value': {
      const value = words.values[task.value], unit = words.units[task.value], target = task.target == null ? '' : `${amount(Math.abs(task.target))} ${unit}`;
      if (task.condition === 'hold') return en ? `when ${value} is off by more than ${amount(task.tolerance)} ${unit}` : `wenn ${value} mehr als ${amount(task.tolerance)} ${unit} abweicht`;
      // Sinkrate: negativ gerechnet, gesprochen als Betrag.
      if (task.value === 'vertical_speed' && task.target < 0) return en ? `when we ${task.condition === 'reach' ? 'reach' : task.condition === 'below' ? 'go beyond' : 'drop under'} ${target} of descent`
        : `wenn die Sinkrate ${target} ${task.condition === 'reach' ? 'erreicht' : task.condition === 'below' ? 'überschreitet' : 'unterschreitet'}`;
      if (task.condition === 'reach') return en ? `when ${value} reaches ${target}` : `wenn ${value} ${target} erreicht`;
      return en ? `when ${value} goes ${task.condition} ${target}` : `wenn ${value} ${task.condition === 'below' ? 'unter' : 'über'} ${target} geht`;
    }
    case 'fuel': {
      const target = `${amount(task.fuelTarget)} ${words.fuelUnits[task.fuelUnit] || task.fuelUnit}`;
      const side = task.fuelTank === 'left' ? (en ? 'the left tank' : 'der linke Tank') : task.fuelTank === 'right' ? (en ? 'the right tank' : 'der rechte Tank') : (en ? 'the fuel' : 'der Sprit');
      if (task.fuelMeasure === 'imbalance') return en ? `when the tanks are ${target} apart` : `wenn die Tanks ${target} auseinander sind`;
      if (task.fuelMeasure === 'endurance') return en ? `when the fuel only lasts ${target}` : `wenn der Sprit nur noch ${target} reicht`;
      return en ? `when ${side} drops to ${target}` : `wenn ${side} auf ${target} fällt`;
    }
    case 'weather': return `${en ? 'when' : 'wenn'} ${words.weather[task.weather]}`;
    case 'route_fraction': return en ? `after ${Math.round(task.fraction * 100)} percent of the route` : `nach ${Math.round(task.fraction * 100)} Prozent der Strecke`;
    case 'landing': return en ? 'after landing' : 'nach der Landung';
    case 'place': return at(task.place.name || (en ? 'that place' : 'dem Ort'), en ? 'over' : 'über');
    case 'line': return task.line.kind === 'border' ? (en ? 'when we cross the border' : 'wenn wir die Grenze überfliegen') : en ? `when we cross ${task.line.name}` : `beim Überfliegen von ${task.line.name}`;
    default: return '';
  }
}
// Zusage, Aenderung, Streichung oder ehrliche Absage zu einem Ergebnis von apply().
function resultText(result = {}, language = 'de') {
  const en = language === 'en';
  if (result.kind === 'ask_back') return askBackText(result.error, en ? 'en' : 'de');
  if (result.kind === 'cancelled') return result.count > 1 ? (en ? 'All right, all of that is off my list.' : 'Gut, das ist alles gestrichen.') : en ? 'All right, that is off my list.' : 'Gut, das ist gestrichen.';
  if (result.kind !== 'created' && result.kind !== 'changed') return en ? 'I am afraid I cannot do that.' : 'Das kann ich leider nicht.';
  const { task } = result;
  const what = clean(task.what, 120).replace(/[.!?]+$/, '');
  const lasting = task.repeat && !['time', 'airspace'].includes(task.trigger) && !ONE_SHOT.includes(task.trigger);
  const standby = task.steps.some(step => step.tool === 'radio_standby');
  return [`${result.kind === 'changed' ? (en ? 'Changed' : 'Geändert') : en ? 'Got it' : 'Ist notiert'}, ${spokenWhen(task, language)}${what ? `: ${what}` : ''}.`,
    lasting ? (en ? 'I will keep watching that.' : 'Darauf achte ich ab jetzt laufend.') : '',
    standby ? (en ? 'I will ask you then before I touch the radio.' : 'Bevor ich dann am Funk drehe, frag ich dich.') : ''].filter(Boolean).join(' ');
}

module.exports = { createEngine, createFuelRate, buildTask, describe, askBackText, spokenWhen, resultText, LINE_KINDS, PLACE_RADIUS_NM, airspaceKind, airspaceMatches, ASK_BACK,
  DEFAULT_TOLERANCE, MAX_TASKS, UNIT, VALUE_LABEL, WEATHER_LABEL, AIRSPACE_LABEL, AIRSPACE_DEFAULT_LEAD_S, AIRSPACE_MAX_LEAD_S };
