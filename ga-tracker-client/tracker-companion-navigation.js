'use strict';
// Ziel und Navigation des Freiflug-Passagiers (Werkzeugkasten, Umbauplan §20/§20.2/§22.3/§23.6):
// - ziel_vorschlagen (read): Zielvorrat im Hintergrund (tracker-companion-goals), höchstens drei mit Nummer z1 ….
// - ziel_setzen, direct_to (act): Ort auflösen (Vorschlagsnummer, Kennung, Nearest/Wikipedia, gleichnamiger
//   Flugplatz), feste Rückfrage; nach dem Ja zum Ziel die Folgefrage zum Direct-To.
// - ziel_entfernen (direct), ohne_ziel_weiter (act): Markierung bzw. Route und Ziel von der Karte.
// - Frage zu Flugbeginn („Wohin?“ oder Ausflugsvorschlag), einmal je Flug, ein zweiter Versuch nur, wenn sie nicht
//   zu hören war.
// Ziel und Direct-To laufen über die Navigation des Trackers (flightGoal), nie über Route oder Mission.

const goalStore = require('./tracker-companion-goals');
const {createGoalHistory} = require('./tracker-companion-goal-history');
const {S, clean, KIND_WORDS, KIND_LIST} = require('./tracker-companion-tool-base');

const DESTINATION_DELAY_MS = 45000; // Frage „Wohin?“ frühestens so lange nach Sitzungsbeginn
// Scheitert die Wiedergabe der Frage (Bodentest v731: Ausgabe am PC noch nicht bereit), ein zweiter Versuch so viel später.
const DESTINATION_RETRY_MS = 30000;
const DESTINATION_TRIES = 2;
// Ort mit gleichnamigem Flugplatz (Umbauplan §23.6): Platz aus dem Katalog höchstens so weit vom Ort.
const SAME_NAME_AIRFIELD_KM = 15;
// Direct-To zum Ziel des heutigen Ausflugs (Feldtest v732): ohne Kennung zählt ein Punkt so nah am Ausflugsplatz.
const TRIP_GOAL_KM = 3;

// ziel_vorschlagen … direct_to stehen in der Werkzeugliste vor rueckgaengig, ziel_entfernen danach (Reihenfolge im Werkzeugkasten).
const TOOLS = [
    {name: 'ziel_vorschlagen', kind: 'read', description: 'Sucht Ausflugsziele in der Umgebung bis 60 Meilen, wenn der Pilot eine Idee will, wohin es gehen könnte. Gibt höchstens drei mit Nummer; erneut gefragt kommen andere. Gemischt kommen eine Sehenswürdigkeit, ein Flugplatz und ein geplanter Ausflug oder ein weiterer Ort.',
        parameters: S({art: {type: 'string', enum: goalStore.ARTS, description: 'Nur diese Art, leer für gemischt'},
            richtung: {type: 'string', enum: ['voraus', 'links', 'rechts', 'hinten', 'egal'], description: 'Wo das Ziel liegen soll'}})},
    {name: 'ziel_setzen', kind: 'act', flight: true, description: 'Markiert ein Ziel für diesen Flug auf der Karte. Nur, wenn der Pilot es so will. Das Werkzeug sucht den Ort und fragt selbst nach.',
        parameters: S({nummer: {type: 'string', description: 'Nummer aus ziel_vorschlagen (z2)'},
            ort: {type: 'string', description: 'Sonst der genannte Ort oder Flugplatz (Name oder Kennung)'},
            art: {type: 'string', enum: KIND_LIST, description: 'Art, falls bekannt'},
            ortsmitte: {type: 'boolean', description: 'Nur true, wenn der Pilot ausdrücklich den Ort selbst statt seines Flugplatzes will'}})},
    {name: 'direct_to', kind: 'act', flight: true, description: 'Legt eine Direktroute von hier zu einem Ziel auf die Karte. Nur auf Wunsch des Piloten. Ohne Angaben zum markierten Ziel. Ist noch kein Ziel markiert, markiert das Werkzeug erst das Ziel und fragt danach nach dem Direct-To.',
        parameters: S({nummer: {type: 'string', description: 'Nummer aus ziel_vorschlagen (z2)'},
            ort: {type: 'string', description: 'Sonst der genannte Ort oder Flugplatz (Name oder Kennung)'},
            art: {type: 'string', enum: KIND_LIST, description: 'Art, falls bekannt'},
            ortsmitte: {type: 'boolean', description: 'Nur true, wenn der Pilot ausdrücklich den Ort selbst statt seines Flugplatzes will'}})},
    {name: 'ziel_entfernen', kind: 'direct', flight: true, description: 'Nimmt die Zielmarkierung von der Karte, wenn der Pilot das Ziel nicht mehr will.'},
    {name: 'ohne_ziel_weiter', kind: 'act', description: 'Wenn der Pilot ohne Ziel einfach frei weiterfliegen will: nimmt Route und Zielmarkierung von der Karte; ein Ausflug, den ihr heute fliegt, wird dabei zurückgestellt. Das Werkzeug fragt selbst nach.'}
];

// Wie der Flugplatzkatalog normalisiert (tracker-companion-destinations): ohne Akzente, ß als ss.
const catalogNorm = value => String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();
// Wie das Ziel in der Rückfrage heißt: ein angebotener Platz mit Kennung („Freiburg, Flugplatz EDTF“).
const spokenGoal = goal => goal.airfieldOf ? `${goal.airfieldOf}, Flugplatz ${goal.icao}` : goal.name;
const goalKey = goal => `${goal.lat.toFixed(3)},${goal.lon.toFixed(3)}`;

/**
 * flightGoal: {get(), set(goal), clear(), directTo(goal), routeActive(), clearRoute(), destination()}; set/directTo liefern {ok, error}.
 * goals: Zielvorrat (sonst aus fetchRemote); airports(): Katalog-Index; locate(name, kind): Ortswissen;
 * historyFor: {pilotId, directory} für den Verlauf der Vorschläge je Profil;
 * tripPlanning: Ausflüge (laufender Ausflug wird zurückgestellt); undo: tracker-companion-undo; sample: createFlightSample.
 */
function createNavigation({flightGoal = null, goals = null, fetchRemote = null, airports = null, locate = async () => null, tripPlanning = null,
    dining = null, historyFor = {}, undo, sample, now = Date.now, log = () => {}} = {}) {
    // Flug gestalten (Etappe 6): Zielvorrat im Hintergrund, Ziel und Direct-To über die Navigation des Trackers.
    const store = goals || (flightGoal && typeof fetchRemote === 'function'
        ? goalStore.createGoalStore({fetchRemote, airports, history: createGoalHistory({...historyFor, now, log}), now, log}) : null);
    const position = () => sample.position();

    function currentGoal() {
        try { return flightGoal?.get?.() || null; } catch { return null; }
    }
    // Ziel aus Vorschlagsnummer (z2), Flugplatzkennung oder Namen. Nie geraten: nichts gefunden heißt nichts.
    async function resolveGoal(a) {
        const number = clean(a.nummer, 8).toLowerCase();
        const named = !number && clean(a.ort, 80) ? store?.offeredNamed?.(a.ort) : null;
        if (number || named) {
            const offered = named || store?.get(number);
            return offered ? {name: offered.name, lat: offered.lat, lon: offered.lon, art: offered.art,
                ...(offered.icao ? {icao: offered.icao} : {}), ...(offered.qid ? {qid: offered.qid} : {})} : null;
        }
        const name = clean(a.ort, 80);
        if (!name) return null;
        const code = name.toUpperCase();
        if (/^[A-Z0-9]{4}$/.test(code) && typeof airports === 'function') {
            let index = null;
            try { index = await airports(); } catch { index = null; }
            const row = index?.byCode?.(code);
            if (row) return {name: row.label || code, lat: row.lat, lon: row.lon, art: 'flugplatz', icao: code};
        }
        const kind = KIND_WORDS[a.art] || '';
        const place = await locate(name, kind);
        if (!place) return null;
        const icao = /\b([A-Z]{4})$/.exec(place.title)?.[1];
        // Kennung nicht mitsprechen („Freiburg EDTF“): sie steht getrennt im Ziel.
        const title = icao ? place.title.slice(0, -icao.length).trim() || place.title : place.title;
        // Klammerzusatz aus Wikipedia („Feldberg (Berg im Schwarzwald)“) wird nicht mitgesprochen.
        const spoken = title.replace(/\s*\([^)]*\)\s*$/, '') || title;
        // Ort mit gleichnamigem Flugplatz (Umbauplan §23.6, User-Entscheidung): die Rückfrage bietet den Platz an.
        // Ohne Flugplatz bleibt es der Ort; der Pilot kann ausdrücklich die Ortsmitte wollen.
        if (!icao && (!kind || kind === 'place') && a.ortsmitte !== true) {
            const field = await sameNameAirfield([name, spoken], place.at);
            if (field) {
                log(`COMPANION_TOOL goal_airfield icao=${field.code}`);
                return {name: field.label || field.code, lat: field.lat, lon: field.lon, art: 'flugplatz', icao: field.code, airfieldOf: field.label || field.code};
            }
        }
        return {name: spoken, lat: place.at.lat, lon: place.at.lon, art: place.description || a.art || '', ...(icao ? {icao} : {})};
    }
    // Flugplatz im Katalog, der wie der Ort heißt (Name oder Stadt gleich, oder einer beginnt mit dem anderen),
    // höchstens SAME_NAME_AIRFIELD_KM vom Ort; ohne geschlossene, Hubschrauber-, Privat- und PPR-Plätze.
    async function sameNameAirfield(names, at) {
        if (typeof airports !== 'function' || !at) return null;
        let index = null;
        try { index = await airports(); } catch { index = null; }
        if (typeof index?.nearby !== 'function') return null;
        const wanted = [...new Set(names.map(catalogNorm).filter(Boolean))];
        const same = value => !!value && wanted.some(want => value === want || value.startsWith(want + ' ') || want.startsWith(value + ' '));
        return index.nearby(at, SAME_NAME_AIRFIELD_KM * 1000)
            .find(row => !row.limited && !['closed', 'heli'].includes(row.category) && /^[A-Z]{4}$/.test(row.code) && (same(row.name) || same(row.city))) || null;
    }
    function goalWhere(goal) {
        const from = position();
        if (!from) return '';
        const nm = Math.round(goalStore.distanceNm(from, goal));
        if (nm < 1) return 'direkt hier';
        const miles = nm === 1 ? 'eine Meile' : `${nm} Meilen`;
        if (!Number.isFinite(from.hdg)) return `${miles} entfernt`;
        const clock = Math.round(((goalStore.bearing(from, goal) - from.hdg + 360) % 360) / 30) % 12 || 12;
        return `${miles} auf ${clock} Uhr`;
    }
    async function goalProposal(a, direct) {
        if (!flightGoal || (direct && typeof flightGoal.directTo !== 'function')) return {response: {fehler: 'Karte gerade nicht erreichbar'}};
        const asked = clean(a.nummer, 8) || clean(a.ort, 80);
        const goal = asked ? await resolveGoal(a) : currentGoal();
        if (!goal) return {response: asked
            ? {fehler: 'Ziel nicht sicher gefunden', hinweis: 'sag ehrlich, dass du es nicht findest; er kann es genauer nennen'}
            : {fehler: 'noch kein Ziel gewählt'}};
        const where = goalWhere(goal);
        const named = [spokenGoal(goal), where].filter(Boolean).join(', ');
        // Erst Ziel, dann Direct-To (Feldtest v732, Umbauplan §23.7): Ohne markiertes Ziel wird ein Direct-To-Wunsch
        // zuerst als Ziel markiert, die Folgefrage bietet danach das Direct-To an. Code statt Prompt.
        const asGoal = direct && !currentGoal();
        if (asGoal) direct = false;
        if (!direct) return {proposal: {
            ...(asGoal ? {as: 'ziel_setzen'} : {}),
            key: `goal|${goalKey(goal)}`,
            label: `Ziel auf der Karte: ${goal.name}`,
            question: `${named}: Soll ich dir das als Ziel auf der Karte markieren?`,
            apply: async () => {
                const done = await flightGoal.set(goal);
                log(`COMPANION_TOOL goal_set ok=${done?.ok === true}${done?.ok ? '' : ` error=${clean(done?.error, 40) || 'failed'}`}`);
                if (done?.ok !== true) throw new Error('goal_failed');
                store?.accepted?.(goal);
                // Gleich danach fragen, ob das Direct-To mit umziehen soll (User 17.12.2026). Nein heißt: nur der
                // Punkt ist neu, die bisherige Route bleibt, wie sie ist.
                if (typeof flightGoal.directTo !== 'function') return {ziel: goal.name};
                const next = await directProposal(goal, true);
                return {ziel: goal.name, folgefrage: {name: 'direct_to', args: {}, lead: 'Ist markiert.', ...next}};
            }
        }};
        return {proposal: await directProposal(goal, false)};
    }
    // Liegt das Ziel am Platz des heutigen Ausflugs? Dann bleibt der Ausflug (Feldtest v732: Direct-To EDNY bei
    // angenommenem Ausflug nach EDNY stellte ihn zurück). Kennung gleich oder Punkt nah am Platz aus dem Katalog.
    async function atTripField(goal, today) {
        const code = String(today?.to || '').toUpperCase();
        if (!code) return false;
        if (goal.icao) return String(goal.icao).toUpperCase() === code;
        if (typeof airports !== 'function') return false;
        let row = null;
        try { row = (await airports())?.byCode?.(code) || null; } catch { row = null; }
        return !!row && Number.isFinite(row.lat) && Number.isFinite(row.lon)
            && goalStore.distanceNm(row, goal) * 1.852 <= TRIP_GOAL_KM;
    }
    async function directProposal(goal, followUp) {
        let replaces = false;
        try { replaces = flightGoal.routeActive?.() === true; } catch { replaces = false; }
        // Ein Ausflug, den ihr heute fliegt, wird in derselben Frage zurückgestellt (Umbauplan §22.3),
        // außer das Direct-To führt zu seinem eigenen Ziel.
        const running = tripPlanning?.active?.() || null;
        const today = running && !(await atTripField(goal, running)) ? running : null;
        const tail = today ? '' : replaces ? ' Deine bisherige Route wird dabei ersetzt.' : '';
        const tripPlace = today ? tripPlanning.label?.(today.to) || today.to : '';
        return {
            key: `direct|${goalKey(goal)}`,
            label: `Direktroute zu ${goal.name}`,
            // Name vorn statt „zu …“: kein Artikel zu raten (zum Rheinfall, zur Burg).
            question: today
                ? (followUp ? `Sollen wir den Ausflug nach ${tripPlace} zurückstellen und gleich ein Direct-To dahin eintragen?`
                    : `${spokenGoal(goal)}: Dann stellen wir den Ausflug nach ${tripPlace} zurück und fliegen von hier direkt dorthin?`)
                : followUp ? `Soll ich dir gleich ein Direct-To dahin eintragen?${tail}`
                    : `${spokenGoal(goal)}: Soll ich dir von hier aus ein Direct-To auf die Karte legen?${tail}`,
            apply: async () => {
                const done = await flightGoal.directTo(goal);
                log(`COMPANION_TOOL direct_to ok=${done?.ok === true}${done?.ok ? '' : ` error=${clean(done?.error, 40) || 'failed'}`}`);
                if (done?.ok !== true) throw new Error(done?.error || 'direct_failed');
                store?.accepted?.(goal);
                if (today) await tripPlanning.shelve(today, {reason: `stattdessen ${goal.name}`});
                return {direktroute: goal.name, ...(today ? {ausflug_zurueckgestellt: tripPlace} : {})};
            }
        };
    }
    // Ohne Ziel weiter (Umbauplan §22.3): Route und Markierung weg, ein laufender Ausflug wird zurückgestellt.
    function freeAvailable() {
        if (!flightGoal || typeof flightGoal.clearRoute !== 'function') return false;
        let route = false;
        try { route = flightGoal.routeActive?.() === true; } catch { route = false; }
        return route || !!currentGoal() || !!tripPlanning?.active?.();
    }
    function freeProposal() {
        if (!freeAvailable()) return {response: {fehler: 'es liegt gar kein Ziel auf der Karte'}};
        const today = tripPlanning?.active?.() || null;
        const tripPlace = today ? tripPlanning.label?.(today.to) || today.to : '';
        return {proposal: {
            key: today ? `free|${today.id}` : 'free',
            label: 'ohne Ziel weiterfliegen',
            question: today ? `Dann stellen wir den Ausflug nach ${tripPlace} zurück und fliegen ohne Ziel weiter?`
                : 'Soll ich Route und Ziel von der Karte nehmen?',
            apply: async () => {
                if (today) { await tripPlanning.shelve(today, {clear: true, reason: 'ohne Ziel weiter'}); return {karte: 'leer', ausflug_zurueckgestellt: tripPlace}; }
                let to = '';
                try { to = flightGoal.destination?.() || ''; } catch { to = ''; }
                const done = await flightGoal.clearRoute({reason: 'companion_free', to});
                log(`COMPANION_TOOL route_clear ok=${done?.ok === true}`);
                if (done?.ok !== true) throw new Error(done?.error || 'clear_failed');
                return {karte: 'leer'};
            }
        }};
    }

    async function run(name, a) {
        switch (name) {
            case 'ziel_vorschlagen': {
                // Gemischt: geplante Ausflüge und Einkehr am Flugplatz kommen mit (Feldtest v732).
                let planned = [];
                if (!a.art) { try { planned = (await tripPlanning?.plannedGoals?.()) || []; } catch { planned = []; } }
                const found = await store.suggest(position() || {}, {art: a.art, richtung: a.richtung, planned, dining});
                if (found.ziele) return {response: {ziele: found.ziele}};
                const why = {'lädt': 'Ausflugsziele werden noch geladen', leer: 'nichts Passendes in der Umgebung',
                    keine_position: 'Position unbekannt'}[found.status] || 'Ausflugsziele gerade nicht verfügbar';
                // Kein Ziel aus dem Stegreif (Live-Probe 17.12.2026: „Freiburg direkt vor uns“, 1 NM): ehrlich bleiben.
                return {response: {fehler: why, hinweis: 'schlag kein Ziel aus dem Kopf vor; sag ehrlich, dass dir gerade nichts einfällt, oder frag, worauf er Lust hat'}};
            }
            case 'ziel_setzen': return goalProposal(a, false);
            case 'direct_to': return goalProposal(a, true);
            case 'ohne_ziel_weiter': return freeProposal();
            case 'ziel_entfernen': {
                const goal = currentGoal();
                if (!goal) return {response: {fehler: 'kein Ziel markiert'}};
                const done = await undo.undoable(`Markierung ${goal.name} entfernt`, () => flightGoal.clear())();
                log(`COMPANION_TOOL goal_clear ok=${done?.ok === true}`);
                return done?.ok === true ? {response: {status: 'Markierung entfernt', ziel: goal.name}, final: true} : {response: {fehler: 'ging gerade nicht'}};
            }
            default: return null;
        }
    }

    function offers(name) {
        if (name === 'ziel_vorschlagen') return !!store;
        if (name === 'ziel_setzen' || name === 'direct_to') return !!flightGoal;
        // Solange sich die letzte Änderung zurücknehmen lässt, nur rueckgaengig (Feldtest v732: „nimm das zurück“
        // löschte über ziel_entfernen das Ziel ohne Rückfrage).
        if (name === 'ziel_entfernen') return !!currentGoal() && !undo?.offers?.();
        if (name === 'ohne_ziel_weiter') return freeAvailable();
        return true;
    }

    function promptLines() {
        const goal = currentGoal();
        return goal ? ['Ziel für diesen Flug, auf der Karte markiert, als Daten: ' + JSON.stringify({name: goal.name, lage: goalWhere(goal) || undefined})] : [];
    }

    // „Wohin soll's gehen?“ einmal je Flug, nur wenn nichts angelegt ist: keine Route, kein markiertes Ziel
    // (ein geplanter Ausflug wird im Kern geprüft). Erst nach einer Weile verfügbarer Sitzung, damit Laden und
    // Einsteigen vorbei sind; wer bis dahin schon ein Ziel gesetzt hat, wird nicht mehr gefragt (User 17.12.2026).
    // state: {available, quiet, reserved}
    let destinationSince = null, destinationDone = false, destinationTries = 0, askedEvent = null;
    function destinationEvent(state) {
        if (destinationDone || !flightGoal || !state.available) { if (!state.available) destinationSince = null; return null; }
        let planned = !!currentGoal();
        try { planned = planned || flightGoal.routeActive?.() === true; } catch { /* Route unbekannt: nicht fragen. */ planned = true; }
        if (planned) { destinationDone = true; return null; }
        if (destinationSince === null) destinationSince = now();
        if (now() - destinationSince < DESTINATION_DELAY_MS) return null;
        // Eigeninitiative 0: nicht nach dem Wohin fragen und keinen Ausflug vorschlagen (Umbauplan §23.2).
        if (state.reserved) return null;
        // Ein Versuch je Flug; nur wenn die Frage gar nicht zu hören war, ein zweiter (failed, Umbauplan §23.6).
        destinationDone = true;
        if (state.quiet) return null;
        destinationTries++;
        // Geplante Ausflüge in der Liste: Maren schlägt einen vor; ein Nein führt zum Wohin (Umbauplan §22.3).
        let offer = null;
        try { offer = tripPlanning?.offerEvent?.() || null; } catch { offer = null; }
        if (offer) return (askedEvent = offer);
        log(`COMPANION_TOOL destination_ask${destinationTries > 1 ? ' try=2' : ''}`);
        return (askedEvent = {kind: 'destination', facts: {}});
    }
    // Die Frage zu Flugbeginn kam nicht an (Wiedergabe gescheitert, Pax war beschäftigt): später noch einmal.
    function failed(event) {
        if (!event || event !== askedEvent || !destinationDone || destinationTries >= DESTINATION_TRIES) return;
        askedEvent = null;
        destinationDone = false;
        destinationSince = now() - DESTINATION_DELAY_MS + DESTINATION_RETRY_MS;
        log(`COMPANION_TOOL destination_retry kind=${event.kind}`);
    }
    // Gehörte Frage „Wohin?“: erledigt für diesen Flug. Liefert true, wenn das Ereignis hierher gehört.
    function done(event) {
        if (event?.kind !== 'destination') return false;
        destinationDone = true;
        return true;
    }

    // Zielvorrat lädt im Hintergrund nach (Flugbeginn, 20 NM weiter); kostet je Takt nur eine Abstandsrechnung.
    function observe(input) {
        try { store?.observe?.(input); } catch { /* Vorrat darf die Telemetrie nie stören. */ }
    }
    function flightCompleted() { store?.reset?.(); destinationDone = false; destinationSince = null; destinationTries = 0; }
    function reset() { store?.reset?.(); destinationDone = false; destinationSince = null; destinationTries = 0; }

    // Interessen, Abenteuerlust und Verlauf der Zielvorschläge gehören zum Profil (Umbauplan §23.11).
    function setProfile(value) { store?.setProfile?.(value); }

    return Object.freeze({tools: TOOLS, offers, run, setProfile, currentGoal, resolveGoal, promptLines, destinationEvent, failed, done, observe,
        offeredNames: () => store?.offeredNames?.() || [], flightCompleted, reset});
}

module.exports = {createNavigation, TOOLS};
