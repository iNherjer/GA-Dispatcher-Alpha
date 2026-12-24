'use strict';
// Aufgaben und Standby-Frequenz des Missionspassagiers im Antwortzug v2 (docs/Freiflug-Passagier Umbauplan.md §26.17):
// Werkzeuge mit festen Feldern statt „aufgabe“ + Planer. Hier entsteht aus den Feldern nur der Plan; gerechnet, geprüft,
// gespeichert und getaktet wird weiter in der einen Aufgaben-Engine des Missionsprozesses (mission-pax-task-engine.js
// über tracker-pax-tasks-runtime.js apply), auch der gesprochene Satz kommt von dort.
// Ein genannter Ort wird hier gesucht (Kartenkacheln, Ortswissen); seine Koordinaten stehen nur im Plan, nie im Log.

const {S, clean, finite, KIND_WORDS, KIND_LIST} = require('./tracker-companion-tool-base');
const {lineWords, riverNearby} = require('./tracker-overflight');
const registry = require('../mission-pax-task-registry.js');

const VALUES = {hoehe: 'altitude', fahrt: 'speed', steigrate: 'vertical_speed'};
const CONDITIONS = {erreicht: 'reach', unter: 'below', ueber: 'above', halten: 'hold'};
const TANKS = {gesamt: 'total', links: 'left', rechts: 'right', unterschied: 'total'};
const UNITS = {gallonen: 'gal', liter: 'l', pfund: 'lbs', kilogramm: 'kg', prozent: '', minuten: ''};
const WEATHER = {regen: 'rain', schnee: 'snow', wolken: 'cloud', schlechte_sicht: 'poor_visibility', starker_wind: 'strong_wind'};
const STEPS = {funk_nachsehen: 'radio_lookup', funk_standby: 'radio_standby', ladung_ansehen: 'manifest_lookup',
    auftrag_ansehen: 'mission_status', naechste_plaetze: 'nearest_airports'};
const LINES = {fluss: 'river', strasse: 'road', grenze: 'border'};
const text = description => ({type: 'string', description});
const number = description => ({type: 'number', description});
const choice = (values, description) => ({type: 'string', enum: values, description});

// Gilt für jede Aufgabe: worum es geht, was dann nachzusehen ist, Ändern und Dauer.
const COMMON = {
    worum: text('Worum es dann geht, knapp in seinen Worten und seiner Sprache'),
    dann: {type: 'array', items: {type: 'string', enum: Object.keys(STEPS)}, description: 'Was du dann selbst tust, falls er mehr will als Bescheid: funk_standby, wenn du eine Frequenz vorbereiten oder einstellen sollst (du fragst ihn dann vorher), sonst nachsehen'},
    stelle: text('Zu funk_nachsehen und funk_standby: welche Funkstelle'),
    frequenz: text('Nur wenn er selbst eine Frequenz als Zahl nennt'),
    com: {type: 'integer', description: 'Zu funk_standby: 2, wenn er COM 2 sagt'},
    aufgabe_nr: {type: 'integer', description: 'Nur beim Ändern: Nummer aus deinen Aufgaben. Leer für eine neue Aufgabe'},
    dauerhaft_worte: text('Nur wenn er es laufend oder jedes Mal will: seine Worte dafür, wörtlich zitiert')
};
// Pflichtfeld: Ohne Entscheidung ließ das Modell „zehn Minuten vorher“ weg (Live-Probe M2).
const LEAD = {vorlauf: choice(['dort', 'minuten_vorher', 'meilen_vorher'], 'Wann: direkt dort oder schon vorher'), vorlauf_wert: number('Wie viele Minuten oder Meilen vorher')};
const task = (name, description, own, required) => ({name, description, parameters: S({...own, ...COMMON}, required)});

const TOOLS = [
    task('erinnern_zeit', 'Meldet sich nach einer Wartezeit oder zu einer Uhrzeit, einmal oder wiederkehrend, egal woran du erinnern sollst (auch Tank, Funk, Höhe).', {
        minuten: number('Wartezeit in Minuten; bei wiederkehrend der Abstand'), uhrzeit: text('Uhrzeit als HH:MM, wenn er eine Uhrzeit nennt')}, ['worum']),
    task('erinnern_strecke', 'Meldet sich an einer Stelle eurer Route: Wegpunkt, Ziel, Anteil der Strecke oder nach der Landung.', {
        stelle_der_route: choice(['wegpunkt', 'ziel', 'anteil', 'landung'], 'Woran es hängt'),
        wegpunkt: text('Name des Wegpunkts laut Route; leer für den nächsten'), anteil_prozent: number('Bei anteil: Prozent der Strecke, Hälfte ist 50'), ...LEAD}, ['stelle_der_route', 'vorlauf', 'worum']),
    task('erinnern_ort', 'Meldet sich bei einem Ort, der kein Wegpunkt eurer Route ist: darüber oder einige Minuten davor; Fluss, Straße und Grenze beim Überfliegen. Das Werkzeug sucht den Ort selbst, auch wenn du ihn nicht kennst.', {
        ort: text('Name: Ort, Flugplatz, Berg, See, Fluss, Straßennummer, Grenze'), art: choice([...KIND_LIST, 'grenze', 'unbekannt'], 'grenze, wenn es um den Flug in ein anderes Land geht'),
        land: text('Bei grenze: ISO-3-Code des Nachbarlands (FRA, CHE, AUT), leer für jede'), ...LEAD}, ['ort', 'art', 'vorlauf', 'worum']),
    task('erinnern_luftraum', 'Meldet sich vor dem Einflug in einen Luftraum.', {
        arten: {type: 'array', items: {type: 'string', enum: registry.AIRSPACE_KINDS.slice()}, description: 'Welche; alle, wenn er keine Art nennt'}, ...LEAD}, []),
    task('erinnern_flugwert', 'Passt auf Flughöhe, Geschwindigkeit oder Steig- und Sinkrate auf und meldet sich.', {
        wert: choice(Object.keys(VALUES), 'hoehe in Fuß, fahrt in Knoten, steigrate in Fuß pro Minute'),
        bedingung: choice(Object.keys(CONDITIONS), 'erreicht: einmal beim Erreichen; unter/ueber: sobald darunter oder darüber; halten: sobald er vom jetzigen Wert abweicht'),
        grenze: number('Der Wert; Sinken als negative Zahl, schneller sinken ist unter. Bei halten leer'), toleranz: number('Bei halten: erlaubte Abweichung, falls er eine nennt')}, ['wert', 'bedingung']),
    // Heißt nicht „erinnern_tank“: „Erinner mich alle zehn Minuten an den Tank“ landete sonst hier (Live-Probe M2).
    task('spritstand_ueberwachen', 'Passt auf den Spritstand auf und meldet sich, sobald er eine Grenze erreicht: Menge, Restflugzeit, Prozent oder Unterschied zwischen den Tanks.', {
        grenze: number('Die Zahl, die er nennt; ohne Zahl leer'), einheit: choice(Object.keys(UNITS), 'Einheit, die er nennt; minuten ist die Restflugzeit, prozent der Tankgröße'),
        tank: choice(Object.keys(TANKS), 'links oder rechts nur, wenn er einen Tank nennt; unterschied zwischen beiden Tanks')}, ['einheit']),
    task('erinnern_wetter', 'Passt auf das Wetter am Flugzeug auf und meldet sich, sobald es eintritt.', {
        ausloeser: choice(Object.keys(WEATHER), 'Worauf du achtest')}, ['ausloeser']),
    {name: 'aufgabe_streichen', description: 'Streicht eine deiner Aufgaben oder alle.',
        parameters: S({nr: {type: 'integer', description: 'Nummer aus deinen Aufgaben, 0 für alle'}}, ['nr'])},
    {name: 'nicht_moeglich', description: 'Für eine Bitte, etwas im Cockpit selbst zu bedienen (außer der Standby-Frequenz), oder dich bei etwas zu melden, das keines deiner Erinnerungswerkzeuge überwacht. Sagt ihm ehrlich, dass es nicht geht.',
        parameters: S({grund: choice(['cockpit', 'nicht_ueberwachbar'], 'Warum es nicht geht')}, ['grund'])}
];
const STANDBY = {name: 'standby_frequenz', description: 'Dreht jetzt eine Frequenz ins Standby. Nur auf Bitte des Piloten; das Werkzeug fragt ihn vorher selbst.',
    parameters: S({station: text('Welche Stelle, zum Beispiel Ziel, Start, zuständig oder ihr Name'),
        frequenz: text('Die Frequenz, wenn er sie nennt oder du sie aus der Funkliste kennst'), com: {type: 'integer', description: '2, wenn er COM 2 sagt'}}, ['station'])};

const SAY = {
    de: {cockpit: 'Da fass ich lieber nichts an, das musst du selbst machen. Ich kann dich aber daran erinnern.',
        nicht_ueberwachbar: 'Das kann ich von hier hinten leider nicht im Blick behalten.', failed: 'Das konnte ich mir gerade leider nicht notieren.',
        place: name => `${name} finde ich gerade nicht sicher. Kannst du mir den Ort genauer sagen?`,
        howFar: 'Wie viele Minuten oder Meilen vorher soll ich mich melden?', noLead: 'Vorher kann ich das nicht erkennen, erst wenn wir drüber sind.', tuned: 'Ist im Standby.', untuned: 'Das Einstellen hat gerade nicht geklappt.'},
    en: {cockpit: 'I would rather not touch that, you will have to do it yourself. I can remind you, though.',
        nicht_ueberwachbar: 'I am afraid I cannot keep track of that from back here.', failed: 'Sorry, I could not note that down just now.',
        place: name => `I cannot place ${name} for sure. Can you tell me more precisely where it is?`,
        howFar: 'How many minutes or miles before should I tell you?', noLead: 'I cannot tell beforehand, only once we are over it.', tuned: 'It is in standby.', untuned: 'I could not set that just now.'}
};
const say = language => SAY[language === 'en' ? 'en' : 'de'];
const TASK_TOOLS = new Set(TOOLS.map(tool => tool.name));

// Werkzeugfelder -> Plan der Engine. Leeres bleibt weg, damit eine Änderung den Rest der alten Aufgabe behält.
function buildPlan(name, a, taskIds = []) {
    const known = (map, key) => (typeof key === 'string' && Object.hasOwn(map, key) ? map[key] : undefined);
    if (name === 'aufgabe_streichen') {
        const nr = finite(a.nr);
        return {op: 'cancel', ...(nr === 0 ? {ref: 0} : nr == null ? {} : {taskId: taskIds[nr - 1] ?? -1})};
    }
    const plan = {op: 'create', task: clean(a.worum, 120)};
    // Kleine Modelle füllen leere Zahlenfelder mit 0: keine Aufgabe trägt diese Nummer, also eine neue.
    if (finite(a.aufgabe_nr) > 0) { plan.op = 'change'; plan.taskId = taskIds[finite(a.aufgabe_nr) - 1] ?? -1; }
    const quote = clean(a.dauerhaft_worte, 120);
    if (quote) { plan.repeat = true; plan.repeatWords = quote; }
    const lead = finite(a.vorlauf_wert) > 0 ? finite(a.vorlauf_wert) : null;
    if (a.vorlauf === 'meilen_vorher') plan.leadNm = lead;
    else if (lead && a.vorlauf !== 'dort') plan.leadMinutes = lead;
    else if (plan.op === 'change' && a.vorlauf === 'dort') plan.leadMinutes = 0;
    const steps = (Array.isArray(a.dann) ? a.dann : []).map(item => known(STEPS, item)).filter(Boolean)
        .map(tool => ({tool, ...(tool.startsWith('radio') && clean(a.stelle, 60) ? {station: clean(a.stelle, 60)} : {}),
            ...(tool === 'radio_standby' ? {radio: finite(a.com) === 2 ? 'COM2' : 'COM1', ...(clean(a.frequenz, 20) ? {frequency: clean(a.frequenz, 20)} : {})} : {})}));
    if (steps.length) plan.steps = steps;
    switch (name) {
        case 'erinnern_zeit':
            if (clean(a.uhrzeit, 5)) return {...plan, trigger: 'clock', clock: clean(a.uhrzeit, 5)};
            return {...plan, trigger: 'time', minutes: finite(a.minuten)};
        case 'erinnern_strecke':
            if (a.stelle_der_route === 'ziel') return {...plan, trigger: 'destination'};
            if (a.stelle_der_route === 'landung') return {...plan, trigger: 'landing'};
            if (a.stelle_der_route === 'anteil') return {...plan, trigger: 'route_fraction', fraction: finite(a.anteil_prozent) == null ? null : finite(a.anteil_prozent) / 100};
            return {...plan, trigger: 'waypoint', waypointName: clean(a.wegpunkt, 60)};
        case 'erinnern_luftraum': return {...plan, trigger: 'airspace', airspaceKinds: Array.isArray(a.arten) && a.arten.length ? a.arten : ['alle']};
        case 'erinnern_flugwert': return {...plan, trigger: 'flight_value', value: known(VALUES, a.wert), condition: known(CONDITIONS, a.bedingung),
            ...(a.bedingung === 'halten' ? {} : {target: finite(a.grenze)}), ...(finite(a.toleranz) > 0 ? {tolerance: finite(a.toleranz)} : {})};
        case 'spritstand_ueberwachen': return {...plan, trigger: 'fuel', fuelMeasure: a.tank === 'unterschied' ? 'imbalance' : {minuten: 'endurance', prozent: 'percent'}[a.einheit] || 'quantity', fuelTarget: finite(a.grenze) > 0 ? finite(a.grenze) : null,
            fuelTank: known(TANKS, a.tank) || 'total', ...(known(UNITS, a.einheit) ? {fuelUnit: UNITS[a.einheit]} : {})};
        case 'erinnern_wetter': return {...plan, trigger: 'weather', weather: known(WEATHER, a.ausloeser)};
        default: return plan;
    }
}

// Ort oder Linie für erinnern_ort. ctx: Zustand des Antwortzugs (Umgebungsspeicher, Ortssuche).
async function findPlace(ctx, a) {
    const name = clean(a.ort, 60), here = ctx.sample.position();
    if (!name && a.art !== 'grenze') return null;
    const line = LINES[a.art] || ((!a.art || a.art === 'unbekannt') && await riverNearby(ctx.surroundings.get(), here, name) ? 'river' : '');
    if (line) {
        const country = clean(a.land, 20).toUpperCase();
        return {trigger: 'line', line: {name, kind: line, words: line === 'border' ? [] : lineWords(name), country: line === 'border' && /^[A-Z]{3}$/.test(country) ? country : ''}};
    }
    const found = await ctx.places.locate(name, KIND_WORDS[a.art] || '');
    return found?.at ? {trigger: 'place', place: {name: found.title, lat: found.at.lat, lon: found.at.lon}} : null;
}

/** Führt ein Aufgabenwerkzeug aus. applyTask(info): der Weg in den Missionsprozess; run: {missionId, runId, effectId}. */
async function runTask(name, a, {ctx, applyTask, run, taskIds, language, isCurrent = () => true}) {
    const words = say(language), refuse = (reason, sentence) => ({response: {fehler: reason}, final: true, speak: sentence, failSpeak: sentence});
    if (name === 'nicht_moeglich') return refuse('geht nicht', a.grund === 'cockpit' ? words.cockpit : words.nicht_ueberwachbar);
    if (['minuten_vorher', 'meilen_vorher'].includes(a.vorlauf) && !(finite(a.vorlauf_wert) > 0)) return refuse('wie viel vorher', words.howFar);
    let plan = buildPlan(name, a, taskIds), late = '';
    if (name === 'erinnern_ort') {
        const found = await findPlace(ctx, a);
        if (!found) return refuse('Ort nicht gefunden', words.place(clean(a.ort, 60) || (language === 'en' ? 'that place' : 'Den Ort')));
        plan = {...plan, ...found};
        if (found.trigger === 'line' && (plan.leadMinutes || plan.leadNm)) { delete plan.leadMinutes; delete plan.leadNm; late = ` ${words.noLead}`; }
        // Während der Suche kann die Mission geendet haben.
        if (!isCurrent()) return {response: {fehler: 'Mission beendet'}};
    }
    let result = null;
    try { result = await applyTask({...run, plan, language: language === 'en' ? 'en' : 'de'}); } catch { result = null; }
    if (!result?.text) return refuse('nicht notiert', words.failed);
    if (!result.ok) return refuse('nicht notiert', result.text);
    return {response: {status: result.status === 'cancelled' ? 'gestrichen' : 'notiert', inhalt: result.text}, final: true, confirm: result.text + late, confirmAlways: true};
}

module.exports = {TOOLS, STANDBY, TASK_TOOLS, buildPlan, findPlace, runTask, say};
