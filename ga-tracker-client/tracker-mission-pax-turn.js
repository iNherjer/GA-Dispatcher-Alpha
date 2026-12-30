'use strict';
// Antwortzug des Missionspassagiers (docs/Freiflug-Passagier Umbauplan.md §26, Paket M1): die freie Frage
// (voice.flight, kind pax_query) bekommt den Function-Calling-Zug des Freiflug-Passagiers mit denselben
// Fachbausteinen. Lebt im Hauptprozess und ersetzt nur die Texterzeugung: Tore, Abwehr, Verlauf, Wiedergabe
// und Missionsbefehle bleiben, wo sie sind. Der einzige Weg bei Gemini (M4, §26.18).
// - Zustand (gesehene Orte, Nachgeschlagenes, Umgebungsspeicher) gilt je Mission und Lauf, sonst nichts.
// - Werkzeuge laufen je effectId höchstens einmal; Aufträge von vor dem Tracker-Start bekommen keine mehr.
// - merken und verkehr_beobachten führt weiter der Missionsprozess aus (Notizen, Ausguck); hier entsteht nur die
//   Aktion dafür. Aufgaben gehen mit festen Feldern an seine Aufgaben-Engine (tracker-mission-pax-tasks.js, §26.17).
// - Standby-Frequenz: Vorschlag mit fester Rückfrage, gedreht wird erst nach dem Ja; dieselben Zugregeln wie beim
//   Freiflug-Passagier (tracker-companion-proposals.js). played() meldet, ob die Frage zu hören war.
// - Missionsbefehle, Route und Ziel sind nie ein Werkzeug. Ausnahme: der Fluglehrer steuert auf Zuruf die Übungen
//   (tracker-mission-training-dialog.js), und der Beobachter der freien SAR-Suche hält Meldungen des Piloten fest
//   (tracker-mission-sar-v3-dialog.js); beides auf demselben Weg wie der Knopf.
// - Liefert der Zug nichts, spricht der Aufrufer einen festen Satz, der nichts zusagt (tracker-voice-service.js).
// Ins Log kommen Werkzeugname, Status und Dauer, nie Worte oder Daten.

const fs = require('node:fs');
const path = require('node:path');
const {runTurn} = require('./tracker-companion-turn');
const {S, finite, createFlightSample, createSurroundingsLease} = require('./tracker-companion-tool-base');
const {createInstruments} = require('./tracker-companion-instruments');
const {createRadioTools} = require('./tracker-companion-radio-tools');
const {createPosition} = require('./tracker-companion-position');
const {createPlaceTools} = require('./tracker-companion-place-tools');
const {createTraffic} = require('./tracker-companion-traffic');
const {createDialogState} = require('./tracker-companion-dialog');
const {createProposals, newEffects} = require('./tracker-companion-proposals');
const missionTasks = require('./tracker-mission-pax-tasks');
const trainingDialog = require('./tracker-mission-training-dialog');
const sarDialog = require('./tracker-mission-sar-v3-dialog');
const handbookModule = require('./tracker-instructor-handbook');
const lookups = require('./tracker-pax-lookups');
const missionViewCore = require('./tracker-efb-mission-view-core');
const dataPools = require('../mission-pax-data-pools-core');
const outputLanguage = require('../mission-output-language');

const TELEMETRY_MAX_AGE_MS = 30000;
const RUN_CHECK_MS = 2000;
const USED_MAX = 200;

// Fassung B (§26.10): die Werkzeugregel steht vor dem Missionstext, dessen Ausgabezeile für diesen Zug entfällt.
const FRONT = 'Du bist Passagier in einem Kleinflugzeug und sprichst mit dem Piloten über die Bordsprechanlage. '
    + 'Was du sagst, gibst du mit sprechen aus. Alles, was du nachsehen oder für ihn übernehmen kannst, geht nur über deine Werkzeuge: '
    + 'Ohne Aufruf ist nichts nachgesehen und nichts übernommen. Bittet er um etwas, wofür du kein Werkzeug hast, sag das ehrlich; '
    + 'Meldungen, Einträge und das Beenden des Auftrags macht der Pilot selbst im Missionsmenü.';

// Im Training spricht der Fluglehrer: Er gibt Anweisungen, und die Übungen steuert er selbst.
const INSTRUCTOR_FRONT = 'Du bist Fluglehrer, sitzt in einem Kleinflugzeug neben deinem Flugschüler und sprichst mit ihm über die Bordsprechanlage; er fliegt. '
    + 'Was du sagst, gibst du mit sprechen aus. Alles, was du nachsehen oder für ihn übernehmen kannst, geht nur über deine Werkzeuge: '
    + 'Ohne Aufruf ist nichts nachgesehen und nichts übernommen. Auch Übungen starten, abbrechen oder wiederholen und das Training beenden geschieht nur durch einen Aufruf; '
    + 'sag nie, dass etwas davon geschehen ist oder gleich geschieht, ohne das Werkzeug aufzurufen. Bittet er um etwas, wofür du kein Werkzeug hast, sag das ehrlich. '
    + 'Wo ihr im Training steht, sagt der TRAININGSSTAND; nach ihm und deinem Fachwissen als Fluglehrer beantwortest du seine Fragen und sagst ihm, was er tun soll.';
// In der freien SAR-Suche ist der Mitflieger Einsatzbeobachter: Er sucht mit und bittet um das, was er zum Erkennen braucht.
const SAR_FRONT = 'Du bist Einsatzbeobachter, sitzt in einem Kleinflugzeug neben dem Piloten und sprichst mit ihm über die Bordsprechanlage. Ihr sucht gemeinsam, er fliegt. '
    + 'Was du sagst, gibst du mit sprechen aus. Alles, was du nachsehen oder für ihn übernehmen kannst, geht nur über deine Werkzeuge: '
    + 'Ohne Aufruf ist nichts nachgesehen und nichts übernommen. Meldet oder entscheidet er etwas zur Suche, hältst du es zuerst mit dem passenden Werkzeug fest und sagst ihm dann, was dabei herauskam. '
    + 'Was ihr über die Suche wisst, steht in der SUCHLAGE; mehr hast du nicht gesehen und nicht gehört. Bittet er um etwas, wofür du kein Werkzeug hast, sag das ehrlich.';
// Aus dem Auftrag für Passagiere; gilt für Fluglehrer und Einsatzbeobachter nicht.
const PASSENGER_RULE = 'Gib keine Flug- oder Navigationsanweisungen und versprich keine Aenderungen an der Mission.';

// Steht der Zustand nicht da, gilt dem Modell „ich halte die Augen offen“ schon als erledigt und das Werkzeug bleibt
// aus (Probe §26.11: ohne Zustand 0 von 9, mit Zustand 3 von 3; Regel am Ende oder fehlender Blick halfen nicht).
const WATCH_STATE = {
    off: 'Deine Ausschau nach anderen Flugzeugen: ausgeschaltet. Erst verkehr_beobachten schaltet sie ein; vorher bekommt der Pilot keine Meldung.',
    on: 'Deine Ausschau nach anderen Flugzeugen: eingeschaltet, der Pilot bekommt deine Meldungen. verkehr_beobachten verlängert sie.'
};
// Der vorab getane Blick (mission-pax-data-pools-core trafficPool) entfällt, wenn verkehr_ansehen angeboten ist.
const dropGlance = text => text.replace(/\n\nZUSATZDATEN [\s\S]*?(?=\n\n|$)/, block => block.replace(/\n- Verkehr: .*/, ''));

function buildSystem({prompt, question = '', extra = [], language = 'de', glance = true, instructor = false, observer = false}) {
    let text = String(prompt || '').replace(/^AUSGABE: Nur gesprochener Text.*(?:\n|$)/m, '');
    if (!glance) text = dropGlance(text);
    if (instructor) text = text.replace(PASSENGER_RULE, 'Flughinweise gibst du nur zu Übung und Training.');
    if (observer) text = text.replace(PASSENGER_RULE, 'Wie er fliegt, entscheidet der Pilot; zum Suchen darfst du ihn um einen Überflug, einen Kreis oder eine andere Höhe bitten.');
    // Die Äußerung ist die Eingabe des Zugs und steht deshalb nicht noch einmal im Auftrag.
    const said = `Der Pilot sagt zu dir: „${question}“`, at = question ? text.indexOf(said) : -1;
    if (at >= 0) text = text.slice(0, at) + text.slice(at + said.length).replace(/^\n/, '').replace(/^\(Gesprochen und/, 'Was der Pilot sagt: (Gesprochen und');
    return `${instructor ? INSTRUCTOR_FRONT : observer ? SAR_FRONT : FRONT}\n\n${text}${extra.length ? `\n\n${extra.join('\n')}` : ''}${language === 'en' ? outputLanguage.DIRECTIVE : ''}`;
}

// Ergänzungen in der Mission; Marens Deklarationen bleiben, wie sie sind.
const DESCRIPTIONS = {
    position_bestimmen: 'Bestimmt, wo wir sind: nächster Flugplatz mit Entfernung und Richtung vom Platz aus, nächster Ort, Höhe, Kurs, Geschwindigkeit, zuständige Funkstelle mit Frequenz. Fragt er nach der Position für den Funk, gehört die Frequenz der zuständigen Stelle dazu.',
    verkehr_beobachten: 'Der Pilot bittet dich, die nächsten zehn Minuten nach anderen Flugzeugen Ausschau zu halten und sie ihm zu melden. Einziges Werkzeug dafür.'
};
const OWN_TOOLS = [
    {name: 'auftrag_ansehen', description: 'Schaut auf den Missionsstatus: wie weit euer Auftrag ist, was erledigt ist und was als Nächstes kommt.'},
    {name: 'ladung_ansehen', description: 'Schaut aufs Ladungsmanifest: was an Ladung, Gepäck und Ausrüstung dabei ist, ob es geladen ist, Zustand und Gewicht.'},
    {name: 'merken', description: 'Merkt sich etwas, um das der Pilot ausdrücklich bittet.',
        parameters: S({inhalt: {type: 'string', description: 'Was du dir merken sollst, knapp mit Zusammenhang, über ihn in der dritten Person'}}, ['inhalt'])},
    missionTasks.STANDBY,
    ...missionTasks.TOOLS
];
// Wirkung je Werkzeug für die Zugregeln: act fragt erst, direct ist folgenarm und gilt sofort, alles andere schaut nur nach.
const KIND = name => trainingDialog.KIND(name) || sarDialog.KIND(name) || (name === 'standby_frequenz' ? 'act' : ['merken', 'verkehr_beobachten'].includes(name) || missionTasks.TASK_TOOLS.has(name) ? 'direct' : 'read');
const SENTENCES = {
    de: {remember: 'Alles klar, hab ich mir gemerkt.', watch_airspace: 'Mach ich, ich halte die Augen offen und melde mich.'},
    en: {remember: 'All right, I will remember that.', watch_airspace: 'Will do, I will keep my eyes open and let you know.'}
};

/** Mit Gemini gibt es seit M4 nur noch v2; 'legacy' heißt: ohne Schlüssel, also ohne KI-Antwort. */
function missionIntercomCore({provider, apiKey, directory, env = process.env, io = fs, log = () => {}} = {}) {
    let source = '';
    try {
        if (env.GA_MISSION_INTERCOM) source = env.GA_MISSION_INTERCOM === 'legacy' ? 'env' : '';
        else {
            const file = path.join(directory, 'mission-intercom.json'), stat = io.existsSync(file) ? io.statSync(file) : null;
            if (stat?.isFile() && stat.size <= 1024 && JSON.parse(io.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))?.core === 'legacy') source = 'file';
        }
    } catch { /* Unlesbare Datei: es gibt nichts mehr umzuschalten. */ }
    const possible = provider === 'gemini' && !!apiKey;
    if (source) log(`MISSION_INTERCOM switch=legacy source=${source} ignored=1`);
    log(`MISSION_INTERCOM core=${possible ? 'v2' : 'legacy reason=gemini_required'}`);
    return possible ? 'v2' : 'legacy';
}

/** Gewicht zum Vorlesen: beide Einheiten ausgeschrieben, dann muss das Modell nicht umrechnen. */
function spokenWeight(lbs) {
    const kg = Math.max(1, Math.round(lbs * 0.4536)), pounds = Math.max(1, Math.round(lbs));
    return `${kg} Kilogramm (${pounds} Pfund)`;
}

/**
 * authorityManager: Missionsstand (Hauptprozess); radioList(), radioCatalog(): wie beim Freiflug-Passagier;
 * submitTraining(request), submitSar(request): Trainings- und Suchbefehl auf dem Weg des Knopfs; tuneRadio({index, value}): Standby drehen; applyTask(info): Aufgabe in den Missionsprozess (ok, status, text);
 * createSurroundings(options), placeKnowledge, fetchRemote: für rausschauen und nachschlagen.
 */
function createMissionPaxTurn({authorityManager, tuneRadio = null, applyTask = null, submitTraining = null, submitSar = null, radioList = () => null, radioCatalog = () => [], createSurroundings = null,
    placeKnowledge = null, fetchRemote = null, handbook = null, now = Date.now, trainingWait = undefined, sarWait = undefined, log = () => {}, turn = runTurn} = {}) {
    if (!authorityManager || typeof authorityManager.getActiveRun !== 'function') throw new TypeError('mission_pax_turn_authority_required');
    const startedAt = now();
    const knowledge = handbook || handbookModule.createHandbook({log});
    const used = new Set();
    const closedRuns = new Set();
    let context = null, lastInput = null, lastInputAt = -Infinity, lastRunCheckAt = -Infinity;
    const keyOf = run => (run?.missionId && run?.runId ? `${run.missionId}|${run.runId}` : '');
    // Die Bausteine melden sich mit Marens Kürzel; im Log soll erkennbar sein, wer nachgesehen hat.
    const toolLog = line => log(String(line).replace(/^COMPANION_(TOOL|SIGHTS)/, 'MISSION_PAX_$1'));

    function createContext(key) {
        const sample = createFlightSample();
        const surroundings = createSurroundingsLease({createSurroundings, now});
        const deps = {sample, surroundings, radioList, radioCatalog, tuneRadio, now, log: toolLog};
        const instruments = createInstruments(deps), radio = createRadioTools(deps), position = createPosition(deps),
            places = createPlaceTools({...deps, placeKnowledge, fetchRemote}), traffic = createTraffic(deps);
        const owners = new Map();
        for (const [block, names] of [[instruments, ['tank_ansehen', 'wetter_ansehen']], [radio, ['funkliste_ansehen', 'naechste_plaetze']],
            [position, ['position_bestimmen']], [places, ['rausschauen', 'nachschlagen']], [traffic, ['verkehr_ansehen', 'verkehr_beobachten']]]) {
            for (const name of names) owners.set(name, {block, tool: block.tools.find(item => item.name === name)});
        }
        const dialog = createDialogState({now});
        return {key, sample, surroundings, instruments, radio, position, places, traffic, owners, dialog, proposals: createProposals({dialog}), waiting: null, endAsked: null};
    }

    function drop(reason) {
        if (!context) return;
        context.surroundings.close();
        context.proposals.clear();
        context = null;
        log(`MISSION_PAX_TURN reset=${reason}`);
    }

    function feed(input, at) {
        context.sample.set(input);
        context.instruments.observe(input, finite(input.observedAt) ?? at);
        context.position.observe(input);
        context.surroundings.idle();
    }

    // Telemetrie je Takt; den Lauf nur alle zwei Sekunden prüfen (getActiveRun kopiert).
    function observe(input) {
        if (!input || typeof input !== 'object') return;
        const at = now();
        lastInput = input; lastInputAt = at;
        if (at - lastRunCheckAt >= RUN_CHECK_MS) {
            lastRunCheckAt = at;
            let key = '';
            try { key = keyOf(authorityManager.getActiveRun()); } catch { key = ''; }
            bind(key);
        }
        // Hängt in der Telemetrieschleife: ein Fehler hier darf den Missionstakt nie mitreißen.
        try { if (context) feed(input, at); }
        catch (error) { drop('error'); log(`MISSION_PAX_TURN observe_error=${String(error?.name || 'error').slice(0, 40)}`); }
    }

    function bind(key) {
        if (context && context.key !== key) drop(key ? 'run_changed' : 'run_ended');
        if (!context && key && !closedRuns.has(key)) context = createContext(key);
        return context;
    }

    // Abschied, Hardreset: Zustand weg. Ein verabschiedeter Lauf bekommt keinen neuen mehr.
    function reset(reason = 'reset', run = null) {
        const key = keyOf(run) || context?.key || '';
        if (reason === 'farewell' && key) closedRuns.add(key);
        if (!key || context?.key === key) drop(reason);
    }

    const missionState = () => authorityManager.getExecutionSnapshot?.()?.state;
    // Trainingszustand für Lagebild und Werkzeuge; null bei allen anderen Missionen.
    const trainingState = () => { try { return trainingDialog.read(missionState()); } catch { return null; } };
    // Vor dem ersten Messwert im Flug stehen die Übungen nur im Auftrag.
    const trainingPlan = () => {
        try {
            const bundle = authorityManager.getActiveRun({includeBundle: true})?.resumeBundle;
            return bundle?.executionTrainingRecipe?.trainingRecipe || bundle?.executionPoiRecipe?.trainingRecipe || null;
        } catch { return null; }
    };
    const trainingLines = training => { try { return trainingDialog.situationLines(training, now()); } catch { return []; } };

    // Freie SAR-Suche; null bei allen anderen Missionen.
    const sarState = () => {
        try {
            const state = missionState(), run = (authorityManager.getActiveRunView || authorityManager.getActiveRun)({includeBundle: true});
            return sarDialog.read(state, run?.resumeBundle?.executionPoiRecipe, authorityManager.getPublicSnapshot?.()?.execution, now() - lastInputAt <= TELEMETRY_MAX_AGE_MS ? lastInput : null);
        } catch { return null; }
    };
    const sarLines = sar => { try { return sarDialog.situationLines(sar, now()); } catch { return []; } };

    const manifestItems = () => {
        const items = authorityManager.getExecutionSnapshot?.()?.state?.manifest?.items;
        return Array.isArray(items) ? items : [];
    };
    const cargoItems = () => manifestItems().filter(item => item && String(item.itemType || '').toLowerCase() !== 'passenger');
    function missionStatus(key) {
        const read = authorityManager.getActiveRunView || authorityManager.getActiveRun;
        const run = read({includeBundle: true});
        if (!run || keyOf(run) !== key) return '';
        return lookups.missionStatusText(missionViewCore.projectTrackerEfbMissionView(run, null, null, authorityManager.getPublicSnapshot?.()?.execution || null));
    }
    function cargo() {
        const items = cargoItems();
        if (!items.length) return {response: {fehler: 'keine Ladung und keine Ausrüstung eingetragen'}};
        // Dieselben Daten wie check_manifest; nur die Gewichtszeile kommt ausgeschrieben statt mit Kürzel.
        const daten = dataPools.manifestPool(items).split('\n').filter(line => !line.startsWith('Gewichte laut Manifest')).join('\n');
        const weighed = items.slice(0, 24).filter(item => Number(item.weightLbs) > 0);
        return {response: {daten, ...(weighed.length ? {gewichte: weighed.map(item => ({was: String(item.storyName || item.label || item.id || 'Gegenstand').slice(0, 80), gewicht: spokenWeight(Number(item.weightLbs))})),
            ...(weighed.length > 1 ? {gewicht_zusammen: spokenWeight(weighed.reduce((sum, item) => sum + Number(item.weightLbs), 0))} : {}),
            hinweis: 'Gewichte nur nennen, wenn er danach fragt.'} : {})}};
    }

    // Nur anbieten, wofür es Daten gibt.
    function offered(ctx, {watch, training, sar}) {
        const last = now() - lastInputAt <= TELEMETRY_MAX_AGE_MS ? ctx.sample.get() : null;
        const safe = read => { try { return !!read(); } catch { return false; } };
        const checks = {
            tank_ansehen: () => last && !ctx.instruments.run('tank_ansehen').response.fehler,
            wetter_ansehen: () => last && !ctx.instruments.run('wetter_ansehen').response.fehler,
            funkliste_ansehen: () => !ctx.radio.run('funkliste_ansehen', {}).response.fehler,
            naechste_plaetze: () => last && !ctx.radio.run('naechste_plaetze', {}).response.fehler,
            position_bestimmen: () => last && ctx.sample.position(),
            rausschauen: () => last && ctx.sample.position() && ctx.places.offers('rausschauen'),
            nachschlagen: () => ctx.places.offers('nachschlagen'),
            verkehr_ansehen: () => last && ctx.sample.contacts(),
            verkehr_beobachten: () => watch,
            auftrag_ansehen: () => missionStatus(ctx.key),
            ladung_ansehen: () => cargoItems().length,
            merken: () => true,
            standby_frequenz: () => tuneRadio
        };
        for (const name of missionTasks.TASK_TOOLS) checks[name] = () => applyTask;
        const list = [];
        for (const [name, {tool}] of ctx.owners) if (safe(checks[name])) list.push({name, description: DESCRIPTIONS[name] || tool.description, ...(tool.parameters ? {parameters: tool.parameters} : {})});
        for (const tool of OWN_TOOLS) if (safe(checks[tool.name])) list.push({...tool});
        // Fachfragen beantwortet der Fluglehrer während des ganzen Fluges, auch vor der ersten und nach der letzten Übung.
        if (training && safe(() => knowledge.available())) list.push({...handbookModule.TOOL});
        // Übungen steuert der Fluglehrer nur, solange das Training läuft.
        if (submitTraining && training?.live && !training.ended) list.push(...trainingDialog.TOOLS.map(tool => ({...tool})));
        if (submitSar) list.push(...sarDialog.offered(sar));
        return list;
    }

    /**
     * Ein Zug für eine freie Frage. Liefert {text, model, actions}, {stopped: true} (Mission vorbei, nichts mehr
     * sprechen) oder null: dann kommt der feste Reservesatz. capturedAt: Beginn der Aufnahme oder
     * Zeitpunkt des Tippens; taskIds: Kennungen seiner Aufgaben in der Reihenfolge der Liste im Prompt.
     */
    async function run({missionId, runId, effectId, prompt, question, at, capturedAt = null, watch = false, watching = false, taskIds = [], language = 'de',
        isAllowed = () => true, apiKey, fetchRemote: fetchModel, signal} = {}) {
        const key = keyOf({missionId, runId}), started = now();
        const skip = reason => { log(`MISSION_PAX_TURN skipped=${reason}`); return null; };
        if (!key || !effectId || !question || !prompt || !apiKey || typeof fetchModel !== 'function') return skip('incomplete');
        if (closedRuns.has(key)) return skip('closed');
        if (used.has(effectId)) return skip('repeated');
        used.add(effectId);
        if (used.size > USED_MAX) used.delete(used.values().next().value);
        if (!(Number(at) >= startedAt)) return skip('restart');
        if (keyOf(authorityManager.getActiveRun()) !== key || !isAllowed()) { skip('stale'); return {stopped: true}; }
        const fresh = !context || context.key !== key;
        const ctx = bind(key);
        if (!ctx) return skip('closed');
        if (fresh && lastInput) { try { feed(lastInput, lastInputAt); } catch {} }
        const actions = new Set();
        let sarCalls = 0;
        const {proposals} = ctx;
        // Eine nie zu Ende gemeldete Antwort war nicht zu hören: ihr Vorschlag gilt nicht.
        if (ctx.waiting) { proposals.abandon(ctx.waiting.effects); ctx.waiting = null; }
        const effects = newEffects();
        const training = trainingState() || trainingDialog.read(null, trainingPlan());
        const sar = sarState();
        const own = offered(ctx, {watch, training, sar});
        const kinds = new Map(own.map(item => [item.name, KIND(item.name)]));
        // Hat die Suche selbst nach dem Ende gefragt und er danach gesprochen, ist sein Ja die Antwort darauf: keine zweite Rückfrage.
        const endAnswered = !!sar && sar.askedAt !== null && ctx.endAsked?.key === sar.askedAt && capturedAt >= ctx.endAsked.from;
        if (endAnswered && kinds.has('suche_beenden')) kinds.set('suche_beenden', 'direct');
        const zug = proposals.turn({effects, capturedAt: Number.isFinite(capturedAt) ? capturedAt : -Infinity, kinds, invoke: call => execute(call)});
        const declarations = [...own, ...zug.confirmTools];
        const names = new Set(declarations.map(item => item.name));
        const sentences = SENTENCES[language === 'en' ? 'en' : 'de'];
        // Der Lauf muss vor jeder Ausführung noch derselbe sein; sonst endet der Zug über das Abbruchsignal.
        const stop = new AbortController();
        const abort = () => stop.abort();
        if (signal?.aborted) { skip('aborted'); return {stopped: true}; }
        signal?.addEventListener?.('abort', abort, {once: true});
        const valid = () => context === ctx && isAllowed();

        async function execute(call) {
            const {name, args} = call;
            if (name === 'auftrag_ansehen') { const daten = missionStatus(ctx.key); return {response: daten ? {daten} : {fehler: 'kein Missionsstatus verfügbar'}}; }
            if (name === 'ladung_ansehen') return cargo();
            if (name === 'merken') { actions.add('remember'); return {response: {status: 'gemerkt'}, final: true, confirm: sentences.remember}; }
            if (name === 'verkehr_beobachten') {
                actions.add('watch_airspace');
                return {response: {status: 'du achtest jetzt zehn Minuten besonders auf Verkehr'}, final: true, confirm: sentences.watch_airspace};
            }
            if (name === handbookModule.NAME) return knowledge.run(args, {language});
            if (missionTasks.TASK_TOOLS.has(name)) return missionTasks.runTask(name, args, {ctx, applyTask, taskIds, language, isCurrent: valid, run: {missionId, runId, effectId}});
            if (name === 'standby_frequenz') {
                const made = ctx.radio.standbyProposal(args.station, args.frequenz, {language, com: finite(args.com), said: question});
                return made.fehler ? {response: {fehler: made.fehler, tipp: 'schau in die Funkliste'}} : made;
            }
            if (trainingDialog.COMMANDS[name]) {
                const options = {read: () => trainingState() || trainingDialog.read(null, trainingPlan()), language, isCurrent: valid, ...(trainingWait === undefined ? {} : {waitMs: trainingWait}),
                    submit: ({intent, payload, suffix}) => {
                        const current = authorityManager.getActiveRun();
                        return submitTraining({missionId, runId, intent, payload, commandId: `pax-training-${effectId}-${name}-${suffix}`.slice(-200),
                            expectedRevision: Number.isFinite(current?.revision) ? current.revision : current?.authorityRevision});
                    }};
                return name === 'training_beenden' ? trainingDialog.endProposal(options) : trainingDialog.perform(name, args, options);
            }
            if (sarDialog.KIND(name)) {
                const options = {language, capturedAt, direct: endAnswered, isCurrent: valid, ...(sarWait === undefined ? {} : {waitMs: sarWait}), submit: ({payload, suffix}) => {
                    const current = authorityManager.getActiveRun();
                    return submitSar({missionId, runId, intent: 'sar_action', payload, commandId: `pax-sar-${effectId}-${name}-${++sarCalls}-${suffix}`.slice(-200),
                        expectedRevision: Number.isFinite(current?.revision) ? current.revision : current?.authorityRevision});
                }};
                // Zwischen Ja und Ausführung liegt ein neuer Zug: Das Ende zählt dann ab jetzt.
                return name === 'suche_beenden' && !endAnswered ? sarDialog.endProposal(sarState(), {...options, capturedAt: null, isCurrent: () => context === ctx}) : sarDialog.perform(name, args, options);
            }
            const owner = ctx.owners.get(name);
            return owner.block.run(name, args) || {response: {fehler: 'nicht verfügbar'}};
        }
        const tools = {
            declarations: () => declarations.map(item => ({...item})),
            run: async (call, batch) => {
                if (!valid()) { abort(); return {response: {fehler: 'Mission beendet'}}; }
                const t0 = now();
                let outcome;
                try {
                    outcome = names.has(call?.name) ? await zug.run({name: call.name, args: call.args && typeof call.args === 'object' ? call.args : {}}, batch)
                        : {response: {fehler: 'gibt es nicht'}};
                } catch { outcome = {response: {fehler: 'nicht verfügbar'}}; }
                if (!valid()) abort();
                log(`MISSION_PAX_TOOL call name=${names.has(call?.name) ? call.name : 'unknown'} status=${outcome?.response?.fehler ? 'empty' : 'ok'} ms=${Math.max(0, now() - t0)}`);
                return outcome;
            }
        };
        let result;
        try {
            result = await turn({fetchRemote: fetchModel, apiKey, input: question, tools, signal: stop.signal, now,
                system: buildSystem({prompt, question, language, instructor: !!training, observer: !!sar, glance: !names.has('verkehr_ansehen'),
                    extra: [...(training ? trainingLines(training) : []), ...sarLines(sar), ...(names.has(handbookModule.NAME) ? [handbookModule.PROMPT] : []), ...ctx.places.promptLines(), ...(names.has('verkehr_beobachten') ? [watching ? WATCH_STATE.on : WATCH_STATE.off] : []),
                        ...(zug.open ? [`Offener Vorschlag ${zug.open.id}, du hast nachgefragt und wartest auf seine Antwort: ${zug.open.label}.`] : [])]}),
                log: line => log(String(line).replace('COMPANION_API CORE_TURN', 'MISSION_PAX_TURN api'))});
        } catch { result = {ok: false, error: 'error'}; }
        finally { signal?.removeEventListener?.('abort', abort); }
        const current = valid() && !stop.signal.aborted;
        log(`MISSION_PAX_TURN ok=${result.ok && current ? 1 : 0}${result.ok ? '' : ` error=${result.error}`}${current ? '' : ' stale=1'} steps=${result.steps ?? '-'} tools=${(result.calls || []).map(item => names.has(item.name) ? item.name : 'unknown').join(',') || '-'} offered=${names.size} ms=${Math.max(0, now() - started)}`);
        if (!current) { proposals.abandon(effects); return {stopped: true}; }
        const list = [...actions];
        let reply = result.ok ? proposals.withNotices(effects, result, result.text) : '';
        if (!result.ok) {
            // Etwas ist schon übernommen, nur die Antwort fehlt: feste Sätze statt einer Antwort, die davon nichts weiß.
            proposals.abandon(effects);
            // Ist eine Rückfrage offen, kommt genau sie noch einmal: Der alte Prompt kennt sie nicht und würde zu einem Ja etwas zusagen.
            const words = missionTasks.say(language), tried = (result.calls || []).some(item => item.name === 'bestaetigen' && item.outcome?.response?.fehler);
            reply = [proposals.noticeText(effects), effects.executed.length ? words.tuned : tried ? words.untuned : ''].filter(Boolean).join(' ');
            const still = ctx.dialog.pending();
            if (still) { effects.held = still.id; effects.resolved = true; }
            else if (!reply) return null;
        }
        const asked = proposals.withHeld(effects, reply);
        asked.reply = asked.reply.trim();
        if (!asked.reply) return null;
        ctx.waiting = {effectId, effects, reply: asked.reply, held: asked.held};
        return {text: asked.reply, model: result.model || '', actions: list};
    }

    // Fällige Aufgabe mit Funk: feste Rückfrage hinter der Meldung. Vorschlag wird sie erst, wenn sie zu hören war.
    function offer({missionId, runId, effectId, offer: wanted, language = 'de'} = {}) {
        const ctx = bind(keyOf(authorityManager.getActiveRun()));
        if (!ctx || !tuneRadio || !wanted || ctx.key !== keyOf({missionId, runId})) return '';
        const com = wanted.com === 2 ? 2 : 1;
        const {proposal} = ctx.radio.standbyProposal(wanted.station || '', wanted.value, {language, com, said: String(wanted.value)});
        if (!proposal) return '';
        if (ctx.waiting) ctx.proposals.abandon(ctx.waiting.effects);
        ctx.waiting = {effectId, offer: {...proposal, name: 'standby_frequenz', args: {station: wanted.station || '', frequenz: wanted.value, ...(com === 2 ? {com} : {})}}};
        log(`MISSION_PAX_TURN offer=standby com=${com}`);
        return proposal.question;
    }

    /** Wiedergabe der Antwort beendet. heard: ganz zu hören (oder ohne Ton als Text gezeigt); heardFrom: ihr Beginn, falls belegt. */
    function played({missionId, runId, effectId, heard = false, heardFrom} = {}) {
        const ctx = context, waiting = ctx?.waiting;
        if (!waiting || waiting.effectId !== effectId || ctx.key !== keyOf({missionId, runId})) return;
        ctx.waiting = null;
        if (waiting.offer) { if (heard) ctx.dialog.arm(ctx.proposals.putAction(waiting.offer).id); }
        else if (heard) ctx.proposals.heard(waiting.effects, {reply: waiting.reply, held: waiting.held, heardFrom});
        else ctx.proposals.abandon(waiting.effects);
    }

    /** Eine Ansage der freien Suche ist beendet. War die Frage nach dem Ende zu hören, zählt sein Ja ab ihrem Beginn. */
    function announced({missionId, runId, events = [], heard = false, heardFrom} = {}) {
        if (!heard || !events.includes('end_question')) return;
        const ctx = bind(keyOf(authorityManager.getActiveRun()));
        if (!ctx || ctx.key !== keyOf({missionId, runId})) return;
        const sar = sarState();
        if (sar && sar.askedAt !== null) ctx.endAsked = {key: sar.askedAt, from: Number.isFinite(heardFrom) ? heardFrom : now()};
    }

    // Wartet der Pax auf ein Ja oder Nein? Dann zählt auch ein sehr kurzer Beitrag (mission-pax-speech-core.js).
    // Ebenso, wenn eine angesagte Übung startbereit ist und der Pilot nur noch „Los“ sagt, und solange in der freien
    // Suche eine Sichtung oder die Frage nach dem Ende offen ist („Jetzt“, „Nein“).
    const searchWaits = () => { const sar = submitSar && sarState(); return !!sar?.live && !!(sar.view.suspect || sar.view.endQuestion); };
    const awaitingReply = () => !!context?.dialog.pending() || !!(submitTraining && trainingState()?.ready) || searchWaits();

    return Object.freeze({observe, run, offer, played, announced, awaitingReply, reset, state: () => ({key: context?.key || '', used: used.size})});
}

module.exports = {createMissionPaxTurn, missionIntercomCore, buildSystem, spokenWeight, FRONT, WATCH_STATE, OWN_TOOLS, INSTRUCTOR_FRONT, SAR_FRONT, PASSENGER_RULE};
