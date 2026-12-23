'use strict';
// Werkzeugkasten des Freiflug-Passagiers (docs/Freiflug-Passagier Umbauplan.md, Etappe 3, Schnitt §23.4).
// Führt die Fachbausteine zusammen und gibt dem Gesprächskern Werkzeuge mit festen Arten:
// - read:   liest Daten, Antwort formuliert das Modell (Tank, Funk, Plätze, Wetter, Rausschauen, Nachschlagen, Verkehr)
// - direct: folgenarm, wird sofort ausgeführt und ehrlich gemeldet (Merken, Erinnern, Verkehr beobachten)
// - act:    wirkt aufs Flugzeug, erst Vorschlag mit fester Rückfrage, dann Zustimmung (Standby-Frequenz, Ziel …)
// Hier stehen nur Reihenfolge der Deklarationen, Angebot je Zustand, Zuordnung Werkzeug → Baustein, Diagnose-Log
// und die Reihenfolge der Ereignisse für die Eigeninitiative. Die Fachlogik liegt in den Bausteinen:
//   tracker-companion-instruments   Tank, Wetter
//   tracker-companion-radio-tools   Funkliste, nächste Plätze, Standby (auch aus dem Flugplatzverzeichnis)
//   tracker-companion-position      Position bestimmen (Bezug Flugplatz/Ort, Höhe, Kurs, zuständige Stelle; §23.10)
//   tracker-companion-place-tools   Rausschauen, Nachschlagen, Einkehr, Orte finden
//   tracker-companion-traffic       Verkehr ansehen und beobachten, Sichtungen
//   tracker-companion-reminders     Merken, Erinnern (Zeit, Ort, Überflug, Höhe, Tank, Wetter)
//   tracker-companion-navigation    Ziel vorschlagen/setzen/entfernen, Direct-To, ohne Ziel weiter, Frage zu Flugbeginn
//   tracker-companion-remarks       Eigene Bemerkungen im Reiseflug (ohne Werkzeug, nur Ereignis; §23.13)
//   tracker-companion-stomach       Empfindlicher Magen: Befinden, Stimmklang, Meldung von selbst (ohne Werkzeug; §23.13)
//   tracker-companion-fear          Gefühl beim Fliegen, sportlich bis ängstlich (ohne Werkzeug; §23.13), Erkenner in -fear-triggers, Stimmungen in -mood
//   tracker-companion-reactions     Gemeinsamer Rahmen für Reaktionen auf den Flug (Übelkeit, Flugangst)
//   tracker-companion-weather-change Wetterwechsel als Anlass für eigene Bemerkungen
//   tracker-companion-landscape-change Landschaftswechsel und Landesgrenze als Anlass für eigene Bemerkungen (§23.14)
//   tracker-companion-undo          Zurücknehmen der letzten Karten- oder Ausflugsänderung
//   tracker-companion-trip-planning Ausflüge (eigener Baustein seit Etappe 7)
// Eigeninitiative (Erinnerung fällig, Verkehr gesichtet, Frage zu Flugbeginn) liefert observe() als Ereignis; sprechen tut der Kern.
// Mainloop: observe() rechnet nur Kleinigkeiten; Verkehr höchstens alle 2 s und nur in der Luft.
// Notizen und Erinnerungen enthalten Worte des Piloten: nie in Logs.

const {finite, createFlightSample, createSurroundingsLease} = require('./tracker-companion-tool-base');
const {createInstruments} = require('./tracker-companion-instruments');
const {createRadioTools, spokenFrequency, spokenStation} = require('./tracker-companion-radio-tools');
const {createPosition} = require('./tracker-companion-position');
const {createPlaceTools, GROUND_VIEW_NM} = require('./tracker-companion-place-tools');
const {createTraffic} = require('./tracker-companion-traffic');
const {createReminders} = require('./tracker-companion-reminders');
const {createNavigation} = require('./tracker-companion-navigation');
const {createUndo} = require('./tracker-companion-undo');
const {createRemarks} = require('./tracker-companion-remarks');
const {createReactions} = require('./tracker-companion-reactions');
const {createStomach} = require('./tracker-companion-stomach');
const {createFear} = require('./tracker-companion-fear');
const {createLanding} = require('./tracker-companion-landing');
const {createWeatherChange} = require('./tracker-companion-weather-change');
const {createLandscapeChange} = require('./tracker-companion-landscape-change');

// Reihenfolge der Deklarationen (fest, wie seit Etappe 3 gewachsen); Ausflüge hängt der Baustein selbst an.
const ORDER = ['tank_ansehen', 'wetter_ansehen', 'funkliste_ansehen', 'naechste_plaetze', 'position_bestimmen', 'rausschauen', 'nachschlagen',
    'verkehr_ansehen', 'verkehr_beobachten', 'merken', 'erinnern', 'erinnern_ort', 'erinnern_hoehe', 'erinnern_tank', 'erinnern_wetter', 'wert_nicht_ueberwachbar', 'erinnerung_beenden', 'standby_frequenz',
    'ziel_vorschlagen', 'ziel_setzen', 'direct_to', 'ziel_entfernen', 'rueckgaengig', 'ohne_ziel_weiter', 'einkehr_suchen'];
const TRIP_TOOLS = new Set(['ausflug_planen', 'ausflug_ergaenzen', 'ausfluege_ansehen', 'ausflug_verschieben', 'ausflug_starten']);

// Argumente der Orts-, Funk- und Blickwerkzeuge ins Log (Feldtest-Auswertung); keine Gesprächsinhalte wie merken.
// Erinnern ohne Wortlaut (worum bleibt draußen), damit gescheiterte Aufrufe eine Spur haben (Umbauplan §23.8).
const LOGGED_ARGS = {position_bestimmen: [], merken: ['dauerhaft'], erinnern: ['minuten', 'alle_minuten', 'funk'], erinnern_hoehe: ['art', 'hoehe_ft', 'band_ft', 'bezug'], erinnern_tank: ['menge', 'einheit', 'tank'], erinnern_wetter: ['ausloeser', 'wind_kt'], wert_nicht_ueberwachbar: [], erinnerung_beenden: ['id'], rausschauen: ['richtung', 'uhr', 'arten'], nachschlagen: ['ziel', 'name', 'art', 'abschnitt'], erinnern_ort: ['ort', 'art', 'minuten_vorher', 'funk'],
    standby_frequenz: ['station', 'frequenz'], ziel_vorschlagen: ['art', 'richtung'], ziel_setzen: ['nummer', 'ort', 'art'], direct_to: ['nummer', 'ort', 'art'], einkehr_suchen: ['nummer', 'ort', 'art'], ausflug_planen: ['von', 'nach'], ausflug_starten: ['ausflug']};

function createCompanionToolbox(options = {}) {
    const now = typeof options.now === 'function' ? options.now : Date.now;
    const log = typeof options.log === 'function' ? options.log : () => {};
    const radioList = typeof options.radioList === 'function' ? options.radioList : () => null;
    const fetchRemote = typeof options.fetchRemote === 'function' ? options.fetchRemote : null;
    // flightGoal: {get(), set(goal), clear(), directTo(goal), routeActive(), …}; set/directTo liefern {ok, error}.
    const flightGoal = options.flightGoal && typeof options.flightGoal.set === 'function' ? options.flightGoal : null;
    // Ortswissen (Etappe 5): Wikipedia über tracker-place-knowledge, nur Netzwartezeit.
    const placeKnowledge = options.placeKnowledge && typeof options.placeKnowledge.lookup === 'function' ? options.placeKnowledge : null;
    const sample = createFlightSample();
    const surroundings = createSurroundingsLease({createSurroundings: typeof options.createSurroundings === 'function' ? options.createSurroundings : null, now});

    // Späterer Ausflug (Etappe 7, Umbauplan §21/§22): eigener Baustein, Cloud-Feld companionTrips.
    const tripPlanning = options.trips && typeof options.trips.add === 'function' && typeof options.airports === 'function'
        ? require('./tracker-companion-trip-planning').createTripPlanning({trips: options.trips, airports: options.airports, route: flightGoal,
            outing: typeof options.outing === 'function' ? options.outing : () => null,
            scout: options.tripScout || (fetchRemote ? require('./tracker-companion-trip-scout').createTripScout({fetchRemote, now, log}) : null),
            briefing: options.tripBriefing || null,
            onFlown: typeof options.onTripFlown === 'function' ? options.onTripFlown : () => {},
            onPostponed: typeof options.onTripPostponed === 'function' ? options.onTripPostponed : () => {},
            sample: () => sample.get(), now, log}) : null;

    const undo = createUndo({flightGoal, tripPlanning, now, log});
    const instruments = createInstruments({sample});
    const radio = createRadioTools({radioList, sample, now, log,
        // Plätze mit Frequenzen im Nearest-Umkreis (tracker-radio-service airportCatalog), nächster zuerst.
        radioCatalog: typeof options.radioCatalog === 'function' ? options.radioCatalog : () => [],
        tuneRadio: typeof options.tuneRadio === 'function' ? options.tuneRadio : null});
    // Position bestimmen (Paket G): Plätze aus Funkliste und Nearest-Umkreis, Orte aus dem Umgebungsspeicher.
    const position = createPosition({sample, surroundings, radioList, now, log,
        radioCatalog: typeof options.radioCatalog === 'function' ? options.radioCatalog : () => []});
    // Einkehr und Ziele brauchen einander (Einkehr am Ziel, Ziel über Orte finden): spät gebunden.
    let navigation = null;
    // Eine Einkehrquelle für einkehr_suchen und die gemischten Zielvorschläge (Flugplatz mit Einkehr bevorzugt).
    const dining = options.dining || (fetchRemote ? require('./tracker-companion-dining').createDining({fetchRemote, now, log}) : null);
    const places = createPlaceTools({sample, surroundings, radioList, placeKnowledge, fetchRemote, dining,
        resolveGoal: a => navigation.resolveGoal(a), currentGoal: () => navigation.currentGoal(), now, log});
    navigation = createNavigation({flightGoal, goals: options.goals || null, fetchRemote, airports: options.airports,
        locate: places.locate, tripPlanning, dining, undo, sample, now, log,
        historyFor: {pilotId: options.pilotId, directory: options.recallDirectory}});
    // Langzeitgedächtnis für ausdrückliches „merk dir“ über den Piloten (tracker-companion-recall keep).
    const reminders = createReminders({sample, surroundings, locate: places.locate, radio, now, log,
        keep: typeof options.keep === 'function' ? options.keep : null});
    const traffic = createTraffic({sample, random: options.random, now, log});
    const reactions = createReactions({now});
    const stomach = createStomach({sample, reactions, now, log});
    const fear = createFear({sample, reactions, sick: () => !!stomach.voiceStage(), now, log});
    const landing = createLanding({sample, reactions, sick: () => !!stomach.voiceStage(), feeling: stomach.feeling, now, log});
    const weatherChange = createWeatherChange();
    // Macht ihr die schlechte Sicht Angst, sagt sie das dort und bemerkt es nicht noch einmal nebenbei.
    // Ebenso, wenn der Pilot sie genau darum gebeten hat: Dann meldet es die Erinnerung (§23.16).
    const weather = {...weatherChange, pending(input, t) {
        const found = weatherChange.pending(input, t);
        return found && (reminders.watchesWeather(found.what) || (found.what === 'visibility' && fear.active('visibility'))) ? null : found;
    }};
    const scenery = createLandscapeChange();
    // memory: Gesprächsanfang aus früheren Treffen (tracker-companion-recall opener/holds/take/told).
    const remarks = createRemarks({sample, surroundings, places, weather, scenery, memory: options.memory || null, now, log});

    const owners = new Map();
    const definitions = new Map();
    for (const part of [instruments, radio, position, places, traffic, reminders, navigation, undo, remarks, stomach, fear, landing]) {
        for (const tool of part.tools) { owners.set(tool.name, part); definitions.set(tool.name, tool); }
    }
    const TOOLS = ORDER.map(name => definitions.get(name));

    // Werkzeuge, deren Ergebnis nur für diesen Flug gilt (flight in der Deklaration; ein Ergebnis kann es mit
    // outcome.flight überstimmen, etwa merken dauerhaft). Für das Gedächtnis: kein offener Punkt fürs Langzeit (§23.8).
    const flightTools = new Set([...definitions.values()].filter(tool => tool.flight === true).map(tool => tool.name));
    const flightScoped = name => flightTools.has(name);

    function declarations() {
        return TOOLS.filter(tool => owners.get(tool.name).offers(tool.name))
            .concat(tripPlanning ? tripPlanning.declarations() : []);
    }

    function logCall(name, a, outcome) {
        const keys = LOGGED_ARGS[name];
        if (!keys) return;
        const shown = keys.filter(key => a[key] != null && a[key] !== '')
            .map(key => `${key}=${JSON.stringify(Array.isArray(a[key]) ? a[key].join('/') : String(a[key]).slice(0, 60))}`);
        const result = outcome?.proposal ? `proposal=${JSON.stringify(String(outcome.proposal.label || '').slice(0, 80))}`
            : outcome?.response?.fehler ? `fehler=${JSON.stringify(String(outcome.response.fehler).slice(0, 60))}`
            : outcome?.response?.nachgeschlagen ? `found=${JSON.stringify(String(outcome.response.nachgeschlagen.name || '').slice(0, 60))}`
            : outcome?.response?.ziele ? `goals=${JSON.stringify(outcome.response.ziele.map(z => z.name).join('/').slice(0, 100))}`
            : outcome?.response?.status ? `status=${JSON.stringify(String(outcome.response.status).slice(0, 30))}` : 'ok';
        log(`COMPANION_TOOL call name=${name} ${shown.join(' ')} ${result}`.replace(/\s+/g, ' ').trim());
    }

    async function run(call = {}) {
        const outcome = undo.wrapOutcome(call?.name, await runTool(call));
        try { logCall(call?.name, call?.args && typeof call.args === 'object' ? call.args : {}, outcome); } catch { /* Diagnose darf nie stören. */ }
        return outcome;
    }

    async function runTool({name, args} = {}) {
        const a = args && typeof args === 'object' ? args : {};
        if (TRIP_TOOLS.has(name)) return tripPlanning ? tripPlanning.run(name, a) : {response: {fehler: 'Ausflugsliste gerade nicht erreichbar'}};
        const owner = owners.get(name);
        return owner ? owner.run(name, a) : {response: {fehler: 'unbekanntes Werkzeug'}};
    }

    // Für den Systemtext: Ausflug, Notizen, Erinnerungen, Verkehr, Ziel, Gesehenes und Nachgeschlagenes.
    function promptLines() {
        return [...(tripPlanning?.promptLines() || []), ...reminders.promptLines(), ...traffic.promptLines(),
            ...navigation.promptLines(), ...places.promptLines(), ...feelingLines(), ...landing.promptLines()];
    }

    // Magen und Gefühl in einer Zeile, sonst widersprächen sich „dir geht es wieder gut“ und „dir ist mulmig“.
    function feelingLines() {
        const mood = fear.feeling();
        if (!mood) return stomach.promptLines();
        return [`Dein Befinden, nur falls der Pilot danach fragt. Magen: ${stomach.feeling() || 'dir ist nicht übel'}. Gefühl: ${mood}.`];
    }

    // Telemetrie je Takt. Liefert ein Ereignis für Eigeninitiative oder null.
    // state: {available, quiet, open, reserved, silence()}. Vorrang: fällige Erinnerung, Frage zu Flugbeginn, Ausflug,
    // Verkehr, Landung, Übelkeit, Flugangst, eigene Bemerkung. silence() nennt den Grund, warum die vier letzten jetzt stören würden ('' = frei).
    // Eigeninitiative mit Aktion (Ausflug vorschlagen, zurückstellen): auch sie lässt sich zurücknehmen (undo.wrapEvent).
    function observe(input, state = {}) {
        return undo.wrapEvent(observeEvents(input, state));
    }
    function observeEvents(input, state) {
        if (!input || typeof input !== 'object') return null;
        const before = sample.set(input);
        const t = finite(input.observedAt) ?? now();
        // Ausflug: Startplatz, Landung, ruhende Planung, Vorschlag des Suchers (eigener Baustein).
        let tripEvent = null;
        try { tripEvent = tripPlanning?.observe(input, before, state) || null; } catch { tripEvent = null; }
        if (input.completedFlight) { reminders.flightCompleted(); places.flightCompleted(); instruments.reset(); navigation.flightCompleted(); remarks.flightCompleted(); }
        instruments.observe(input, t);
        position.observe(input);
        stomach.update(input, t);
        // Neu geladener Flug oder Versetzen: Was vorher war, ist kein Anlass mehr.
        if (input.freeFlightReset || input.completedFlight?.endReason === 'reposition') { fear.reset(); weatherChange.reset(); scenery.reset(); }
        fear.update(input, t);
        landing.update(input, t);
        weatherChange.update(input, t);
        surroundings.idle();
        navigation.observe(input);
        const due = reminders.observe(input);
        if (due && state.available) return reminders.eventFor(due);
        const ask = navigation.destinationEvent(state);
        if (ask) return ask;
        if (tripEvent) return tripEvent;
        return traffic.observe(input, t, state) || landing.event(input, t, state.silence)
            || stomach.event(input, t, state.silence) || fear.event(input, t, state.silence) || remarks.observe(input, t, state);
    }

    // Bemerkung, Übelkeit, Flugangst und Landung: zu hören gewesen bzw. passt noch kurz vor dem Sprechen.
    const heard = event => {
        if (event?.kind === 'landing' && event.mood === 'queasy') stomach.mentioned();
        return remarks.heard(event) || stomach.heard(event) || fear.heard(event) || landing.heard(event);
    };
    const REACTING = {nausea: stomach, fear, landing};
    const fits = event => (REACTING[event?.kind] || remarks).fits(event);

    function done(event) {
        if (heard(event) || navigation.done(event)) return;
        if (tripPlanning?.done(event)) return;
        reminders.done(event);
    }

    function reset() {
        reminders.reset(); instruments.reset(); position.reset(); places.reset(); navigation.reset(); undo.clear(); remarks.reset(); stomach.reset(); fear.reset(); landing.reset(); weatherChange.reset();
        tripPlanning?.reset();
        surroundings.close();
    }

    // Schreibhilfe für die Spracherkennung (Feldtest v725: „Jungfern“ für Junghans, „Windeln“ für Winzeln):
    // Namen, die im Flug gerade vorkommen, aus belegten Quellen, neueste zuerst. Keine Wortliste.
    function transcriptionNames(max = 24) {
        const names = [];
        const add = value => {
            const text = String(value == null ? '' : value).replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+/g, ' ').trim();
            if (text.length >= 3 && text.length <= 40 && text.split(' ').length <= 4 && !names.includes(text)) names.push(text);
        };
        const goal = navigation.currentGoal();
        if (goal) add(goal.name);
        for (const name of tripPlanning?.transcriptionNames() || []) add(name);
        for (const name of places.transcriptionNames()) add(name);
        for (const name of navigation.offeredNames()) add(name);
        for (const name of radio.transcriptionNames()) add(name);
        return names.slice(0, max);
    }

    function setProfile(value) {
        undo.setProfile(value);
        tripPlanning?.setProfile(value);
        navigation.setProfile(value);
        remarks.setProfile(value);
        reactions.setProfile(value);
        fear.setProfile(value);
        landing.setProfile(value);
    }
    // Sim- oder Trackerende.
    function flush() { landing.forget(); tripPlanning?.flush(); }
    return Object.freeze({declarations, run, flightScoped, promptLines, observe, done, heard, fits, failed: navigation.failed, reset, transcriptionNames, setProfile, setStomach: stomach.setStomach, voiceStage: stomach.voiceStage, voiceMood: () => landing.voiceMood() ?? fear.voiceMood(), flush,
        forgetNote: reminders.forgetNote});
}

module.exports = {createCompanionToolbox, spokenFrequency, spokenStation, GROUND_VIEW_NM};
