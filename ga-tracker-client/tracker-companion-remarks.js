'use strict';
// Eigene Bemerkungen des Freiflug-Passagiers im ruhigen Reiseflug (Werkzeugkasten, Umbauplan §23.13, Paket I1):
// Anlass ist ein benanntes Objekt in der Nähe. Der Code wählt es aus Kartendaten und Telemetrie; das Modell
// formuliert nur und bekommt ausschließlich die Fakten des Anlasses. Kein Werkzeug, keine Aktion, kein Vorschlag.
// Weitere Anlässe im selben Takt, in dieser Reihenfolge vor den Objekten: Wetterwechsel (tracker-companion-weather-change,
// Paket I3), Landesgrenze und Landschaftswechsel (tracker-companion-landscape-change, §23.14). Fand sich drei Minuten
// lang nichts, kommt ein Eintrag aus früheren Treffen (tracker-companion-recall opener).
// - Auswahl: Objekte, Manövererkennung und Relevanz des Ausgucks (tracker-companion-lookout, -relevance).
// - Takt: initiativePacing des Profils (Pause und Stundenlimit), ohne Zufall. Er überdauert Flug-, Sitzungs- und
//   Profilwechsel, damit ein Wechsel keine zusätzliche Bemerkung bringt.
// - Neugier: hebt oder senkt die Relevanzschwelle und legt den Anteil der Bemerkungen fest, die als Frage kommen.
// Mainloop: je Takt nur Zahlenvergleiche. Objekte werden höchstens alle 3 s bewertet und ihre Kacheln nur geladen, wenn
// der Takt eine Bemerkung in den nächsten zwei Minuten erlaubt; die wenigen Fernkacheln für Flächen zwölf Minuten
// vorher, weil ein Landschaftswechsel sich von den gut zehn Minuten davor abheben muss. Ins Log kommen Art und Grund, keine Namen.

const {candidates, maneuver} = require('./tracker-companion-lookout');
const {createRelevance, initiativeThreshold} = require('./tracker-companion-relevance');
const {limits, flightState} = require('./tracker-companion-initiative');
const {initiativePacing} = require('../pax-companion-profile-core');
const landscape = require('../mission-pax-landscape-core.js');
const {finite} = require('./tracker-companion-tool-base');

const EVALUATE_MS = 3000;
const LEAD_MS = 2 * 60 * 1000, SCENERY_LEAD_MS = 12 * 60 * 1000;
const HISTORY = 11;
// So lange muss es am Stück ruhig sein. Mit den 2 min des alten Kerns kam in 30 min Flug keine Bemerkung (Feldtest v747).
const SETTLE_MS = 45 * 1000;
const MAX_OBJECTS = 96;
const MAX_PREPARED = 12;
// Ortswissen vorladen: höchstens vier Objekte je Minute, auf eine laufende Antwort höchstens 10 s warten.
const PREPARE_PER_MIN = 4, PREPARE_WAIT_MS = 10 * 1000;
// Ein Objekt ohne jeden Artikel (Kuppe, Bach) kommt erst dran, wenn sich so lange nichts Besseres fand.
const PLAIN_AFTER_MS = 3 * 60 * 1000;
// So lange muss sich draußen nichts gefunden haben, bevor sie ein Gespräch aus dem Gedächtnis beginnt.
const MEMORY_AFTER_MS = 3 * 60 * 1000;
const LOG_GAP_MS = 30 * 1000;
// Steigen/Sinken und Schräglage über etwa 10 s geglättet: Ein Stoß in unruhiger Luft beendet den ruhigen Flug nicht.
const SMOOTH_MS = 10 * 1000;
const NM = 1852;
// Weiter hinten sieht man aus der Kabine nichts mehr.
const VISIBLE_DEG = 120;
// Beim Sprechen muss die genannte Richtung noch stimmen (die Vorbereitung dauert einige Sekunden).
const TURNED_DEG = 50, UNDER_M = 600;
const OWN_FIELD_M = 2500;
// Art des Ausgucks → Wort für die Fakten, Gruppe für „nicht zweimal dieselbe Art“ (Ruine zählt als Burg).
// radiusM: enger als im Ausguck bei See, Fluss und Gipfel, sonst verdrängen Teiche und Kuppen aus 11 km alles andere
// (Zeitrafferflug 22.12.2026). notable: auch ohne Artikel erwähnenswert.
// articleOnly: ohne Artikel kein Anlass; namenlose Teiche heißen in der Karte oft nur „Étang“ oder „Weiher“.
const KINDS = {
    castle: {word: 'Burg oder Schloss', group: 'castle', notable: true}, ruins: {word: 'Ruine', group: 'castle', notable: true},
    church: {word: 'Kirche', group: 'church'}, tower: {word: 'Turm', group: 'tower'},
    airfield: {word: 'Flugplatz', group: 'airfield', notable: true}, lake: {word: 'See', group: 'lake', radiusM: 4000, articleOnly: true},
    river: {word: 'Fluss', group: 'river', radiusM: 3000}, peak: {word: 'Gipfel', group: 'mountain', radiusM: 5000}
};

// Landschaftsanlass → Name in den Fakten; Art im Log für Einträge aus dem Gedächtnis (nie der Inhalt).
const SCENERY = {landscape: 'landschaft', border: 'grenze'};
const memoryKind = entry => (entry.art === 'offen' ? 'memory_open' : 'memory_shared');

// Die Karte führt alle Gotteshäuser als eine Art, die Religion steht als Merkmal dabei.
const WORSHIP = {christian: 'Kirche', muslim: 'Moschee', jewish: 'Synagoge'};
const wordFor = object => (object.religion ? WORSHIP[object.religion] || 'Gotteshaus' : KINDS[object.kind].word);

// Neugier 5 = Schwelle wie bisher (65). Je Stufe 5 Punkte: 0 → 90, 10 → 40.
const thresholdFor = curiosity => initiativeThreshold + (5 - curiosity) * 5;
// Anteil der Bemerkungen als Frage: 0 keine, 5 jede dritte, 10 zwei von drei.
const questionShare = curiosity => curiosity / 15;

const bearing = v => (Math.atan2(v.x, v.y) * 180 / Math.PI + 360) % 360;
function vectorTo(from, to) {
    return {x: (to.lon - from.lon) * 111320 * Math.cos(from.lat * Math.PI / 180), y: (to.lat - from.lat) * 111320};
}
function pointAt(from, v) {
    return {lat: from.lat + v.y / 111320, lon: from.lon + v.x / (111320 * Math.cos(from.lat * Math.PI / 180))};
}
function sideWord(rel) {
    const a = Math.abs(rel), side = rel > 0 ? 'rechts' : 'links';
    return a <= 30 ? 'vorne' : a < 60 ? `vorne ${side}` : a > 120 ? `hinten ${side}` : side;
}
function distanceWord(m) {
    const nm = m / NM;
    return nm < 0.75 ? 'etwa eine halbe Seemeile' : nm < 1.5 ? 'etwa eine Seemeile' : `etwa ${Math.round(nm)} Seemeilen`;
}

/**
 * sample: createFlightSample; surroundings: createSurroundingsLease; places: createPlaceTools (gesehene Objekte und
 * Ortswissen); weather, scenery: Anlässe mit pending/holds/take; memory: {opener, holds, take, told} des Gedächtnisses. silence() kommt je Takt im Zustand von observe: Grund, jetzt nicht zu sprechen, oder ''.
 */
function createRemarks({sample, surroundings, places, weather = null, scenery = null, memory = null, now = Date.now, log = () => {}} = {}) {
    let level = 0, curiosity = 5, interests = [];
    let attempts = [];                       // Zeitpunkte der Bemerkungen, überdauern reset()
    let questionCredit = 0;
    let stableSince = null, lastAt = null, evaluatedAt = null, history = [], relevance = null, session = 0;
    let spent = [], lastGroup = '', homes = [], loading = false;
    let logged = new Set(), loggedAt = -Infinity;
    let smooth = null;                       // geglättete Fluglage {vsFpm, bankDeg}
    let sights = [];                         // vorbereitete Objekte {object, row, at, status, text}, je Flug
    let searchingSince = null;               // seit wann der Takt frei ist und nichts gefunden wurde
    let emptySince = null;                   // seit wann der Takt frei ist und es gar keinen Anlass draußen gab

    function write(kind, reason) {
        log(`COMPANION_REMARK kind=${kind} reason=${reason} level=${level}`);
    }
    // Verworfener Anlass: je Objekt und Grund einmal, höchstens alle 30 s eine Zeile.
    function rejected(object, reason) {
        const key = `${object.id}|${reason}`;
        if (logged.has(key) || now() - loggedAt < LOG_GAP_MS) return null;
        logged.add(key);
        loggedAt = now();
        write(object.kind, reason);
        return null;
    }

    // Zeit, bis der Takt wieder eine Bemerkung erlaubt (0 = jetzt).
    function waitMs(t) {
        const pace = initiativePacing(level);
        if (!pace.attempts) return Infinity;
        attempts = attempts.filter(at => t - at < limits.windowMs);
        const pause = attempts.length ? attempts.at(-1) + pace.minutes * 60000 - t : 0;
        const hour = attempts.length >= pace.attempts ? attempts[attempts.length - pace.attempts] + limits.windowMs - t : 0;
        return Math.max(0, pause, hour);
    }

    // Fluglage aus den geglätteten Werten; fehlt ein Messwert, bleibt sie unbekannt.
    function attitude(input) {
        const known = smooth && Number.isFinite(input.vsFpm) && Number.isFinite(input.bankDeg);
        return flightState(known ? {...input, ...smooth} : input);
    }
    function smoothen(input, dt) {
        if (!Number.isFinite(input.vsFpm) || !Number.isFinite(input.bankDeg)) { smooth = null; return; }
        const bank = Math.abs(input.bankDeg), k = smooth ? 1 - Math.exp(-dt / SMOOTH_MS) : 1;
        smooth = {vsFpm: (smooth?.vsFpm ?? 0) + (input.vsFpm - (smooth?.vsFpm ?? 0)) * k, bankDeg: (smooth?.bankDeg ?? 0) + (bank - (smooth?.bankDeg ?? 0)) * k};
    }

    function restart() {
        history = [];
        relevance = createRelevance({sessionId: `remarks-${++session}`, interests});
        evaluatedAt = null;
    }

    const sameObject = (a, b) => a.name === b.name && KINDS[a.kind].group === KINDS[b.kind].group
        && (!a.fixed || !b.fixed || Math.hypot(vectorTo(a.at, b.at).x, vectorTo(a.at, b.at).y) < 3000);

    function eligible(object, hdg) {
        if (typeof object.name !== 'string' || object.name.trim().length < 3 || !KINDS[object.kind]) return false;
        if (KINDS[object.kind].group === lastGroup || spent.some(other => sameObject(other, object))) return false;
        if (object.distanceM > UNDER_M && Math.abs(landscape.relative(bearing(object.vector), hdg)) > VISIBLE_DEG) return false;
        // Der Platz, an dem ihr gerade gestanden habt, ist keine Entdeckung.
        if (object.kind === 'airfield' && homes.some(home => Math.hypot(vectorTo(home, object.at).x, vectorTo(home, object.at).y) < OWN_FIELD_M)) return false;
        return !places.known(object);
    }

    // Objekt mit Nummer anlegen und die Kurzbeschreibung still vorladen (nur Netzwartezeit).
    function prepare(object) {
        const ready = sights.find(row => sameObject(row.object, object));
        if (ready) return ready;
        if (sights.filter(row => now() - row.at < 60000).length >= PREPARE_PER_MIN) return null;
        const {row, description} = places.prepare({name: object.name, kind: KINDS[object.kind].group, lat: object.at.lat, lon: object.at.lon});
        const prepared = {object, row, at: now(), status: description ? 'loading' : 'ready', text: ''};
        description?.then(found => { prepared.status = found.status; prepared.text = found.text || ''; }, () => { prepared.status = 'error'; });
        sights = [prepared, ...sights].slice(0, MAX_PREPARED);
        return prepared;
    }

    // Rang eines Objekts nach belegtem Ortswissen: 0 Artikel oder von sich aus erwähnenswert, 1 unbekannt, 2 kein Artikel.
    // null: Antwort steht noch aus.
    function worth(object, t) {
        const prepared = prepare(object);
        if (!prepared) return KINDS[object.kind].notable ? 0 : null;
        if (prepared.status === 'loading' && t - prepared.at < PREPARE_WAIT_MS) return null;
        if (prepared.text || KINDS[object.kind].notable) return 0;
        return prepared.status === 'none' ? 2 : 1;
    }

    // Bewertet die Umgebung und liefert das beste erlaubte Objekt über der Schwelle oder null.
    function evaluate(input, t, clock) {
        const cache = surroundings.get();
        if (!cache || typeof cache.readyElements !== 'function') return null;
        if (!loading) {
            loading = true;
            Promise.resolve(cache.update({lat: input.lat, lon: input.lon})).catch(() => {}).finally(() => { loading = false; });
        }
        history.push({observedAt: t, lat: input.lat, lon: input.lon});
        if (history.length > HISTORY) history.shift();
        const {elements, partial} = cache.readyElements({lat: input.lat, lon: input.lon});
        const objects = candidates(input, elements).slice(0, MAX_OBJECTS);
        for (const object of objects) { object.maneuver = maneuver(history, object); object.radiusM = KINDS[object.kind].radiusM || object.radiusM; }
        const rows = relevance.observe({session: `remarks-${session}`, observedAt: t, objects, partial});
        const byId = new Map(objects.map(object => [object.id, object]));
        const threshold = thresholdFor(curiosity);
        const topics = new Set(interests.map(topic => topic.toLowerCase().trim()));
        const interested = object => object.topics.some(topic => topics.has(topic.toLowerCase()));
        const ranked = rows.filter(row => row.score >= threshold / 2).map(row => ({score: row.score, object: byId.get(row.id)}))
            .sort((a, b) => b.score - a.score || b.object.maneuver - a.object.maneuver
                || Number(interested(b.object)) - Number(interested(a.object)) || a.object.distanceM - b.object.distanceM);
        searchingSince = waitMs(clock) > 0 ? null : searchingSince ?? clock;
        let best = null;
        for (const row of ranked) {
            row.object.at = pointAt(input, row.object.vector);
            if (!eligible(row.object, finite(input.hdg))) continue;
            const rank = worth(row.object, clock);
            if (rank === null || row.score < threshold || (best && best.rank <= rank)) continue;
            if (rank === 2 && KINDS[row.object.kind].articleOnly) continue;
            if (rank === 2 && !(searchingSince !== null && clock - searchingSince >= PLAIN_AFTER_MS)) continue;
            best = {rank, object: row.object};
        }
        return best?.object || null;
    }

    function observe(input, t, state = {}) {
        const gap = lastAt !== null && (t - lastAt > limits.sampleGapMs || t < lastAt);
        if (gap || input.onGround) smooth = null;
        if (gap || input.onGround) emptySince = null;
        smoothen(input, lastAt === null ? 0 : Math.max(0, t - lastAt));
        lastAt = t;
        const flying = attitude(input);
        if (flying === 'ground') {
            const home = {lat: input.lat, lon: input.lon};
            if (!homes.length || Math.hypot(vectorTo(homes.at(-1), home).x, vectorTo(homes.at(-1), home).y) > 500) homes = [...homes, home].slice(-4);
        }
        if (gap || flying !== 'stable') stableSince = null;
        else stableSince ??= t;
        if (!level || !surroundings.available() || flying === 'ground' || flying === 'unknown' || finite(input.hdg) === null) return null;
        const clock = now();
        const wait = waitMs(clock);
        if (wait > 0) emptySince = null;
        if (wait <= SCENERY_LEAD_MS) watchScenery(input, t);
        if (wait > LEAD_MS) return null;
        if (gap || !relevance) restart();
        if (evaluatedAt !== null && t - evaluatedAt < EVALUATE_MS) return null;
        // Aus einer Pause zurück: nichts Altes als Verweildauer anrechnen.
        if (evaluatedAt !== null && t - evaluatedAt > EVALUATE_MS + limits.sampleGapMs) restart();
        evaluatedAt = t;
        const object = evaluate(input, t, clock);
        const change = weather?.pending(input, t) || scenery?.pending(input, t);
        emptySince = object || change || wait > 0 ? null : emptySince ?? clock;
        const entry = emptySince !== null && clock - emptySince >= MEMORY_AFTER_MS ? memory?.opener() : null;
        const subject = change ? {id: `${change.what}:${change.at}`, kind: change.what}
            : entry ? {id: `memory:${entry.id}`, kind: memoryKind(entry)} : object;
        if (!subject) return null;
        const silent = flying !== 'stable' ? 'maneuver' : t - stableSince < SETTLE_MS ? 'settling'
            : typeof state.silence === 'function' ? state.silence() : 'activity_unknown';
        if (silent) return rejected(subject, silent);
        if (waitMs(clock) > 0) return rejected(subject, 'cooldown');
        if (entry) return speakMemory(entry, clock);
        return !change ? speak(object, input, clock) : change.what in SCENERY ? speakScenery(change, clock) : speakWeather(change, clock);
    }

    // Flächen und Grenzen nur, wenn der Erkenner sie auswertet (höchstens alle 30 s oder 2 km); geladen wird im Hintergrund.
    function watchScenery(input, t) {
        const cache = scenery && surroundings.get();
        if (typeof cache?.areasAround !== 'function') return;
        scenery.update(input, t, () => {
            Promise.resolve(cache.loadAreas(input)).catch(() => {});
            return cache.areasAround(input);
        });
    }

    function speakWeather(change, clock) {
        attempts.push(clock);
        weather.take();
        write(change.what, 'remark');
        return {kind: 'remark', question: false, facts: {wetter: change.text}, weather: change};
    }

    function speakScenery(change, clock) {
        attempts.push(clock);
        scenery.take(change);
        const question = asQuestion();
        write(change.what, question ? 'question' : 'remark');
        return {kind: 'remark', question, facts: {[SCENERY[change.what]]: change.text, ...(change.name ? {name: change.name} : {})}, scenery: change};
    }

    // Ein offener Punkt kommt als Frage nach dem Stand, Gemeinsames als beiläufige Erinnerung.
    function speakMemory(entry, clock) {
        attempts.push(clock);
        emptySince = null;
        memory.take();
        const question = entry.art === 'offen';
        write(memoryKind(entry), question ? 'question' : 'remark');
        return {kind: 'remark', question, facts: {eintrag: entry.text, gemerkt: entry.ago}, memory: entry};
    }

    // Anteil der Bemerkungen als Frage nach der Neugier.
    function asQuestion() {
        questionCredit += questionShare(curiosity);
        if (questionCredit < 1) return false;
        questionCredit -= 1;
        return true;
    }

    function speak(object, input, clock) {
        const prepared = prepare(object) || {row: places.prepare({name: object.name, lat: object.at.lat, lon: object.at.lon}).row, text: ''};
        attempts.push(clock);
        searchingSince = null;
        spent.push({name: object.name, kind: object.kind, fixed: object.fixed, at: object.at});
        lastGroup = KINDS[object.kind].group;
        const question = asQuestion();
        const rel = landscape.relative(bearing(object.vector), input.hdg);
        write(object.kind, question ? 'question' : 'remark');
        return {kind: 'remark', question, facts: {name: object.name, art: wordFor(object),
            ...(object.distanceM <= UNDER_M ? {wo: 'fast genau unter euch'} : {wo: sideWord(rel), entfernung: distanceWord(object.distanceM)}),
            ...(prepared.text ? {beschreibung: prepared.text} : {})},
        // Nur für den Code: Nummer für „zuletzt gesehen“ und Lage für die Prüfung vor dem Sprechen.
        object: {row: prepared.row, kind: object.kind, at: object.at, rel, limitM: object.radiusM * 1.2, under: object.distanceM <= UNDER_M}};
    }

    // Kurz vor dem Sprechen: noch ruhig unterwegs, Objekt noch in der Nähe und dort, wo der Satz es nennt.
    function fits(event) {
        const input = sample.get();
        let ok = false;
        if (event.weather) ok = !!input && attitude(input) === 'stable' && weather.holds(event.weather, input, input.observedAt);
        else if (event.scenery) ok = !!input && attitude(input) === 'stable' && scenery.holds(event.scenery, input, input.observedAt);
        else if (event.memory) ok = !!input && attitude(input) === 'stable' && memory.holds(event.memory);
        else if (input && attitude(input) === 'stable' && finite(input.hdg) !== null) {
            const v = vectorTo(input, event.object.at), m = Math.hypot(v.x, v.y);
            const turned = Math.abs(landscape.relative(landscape.relative(bearing(v), input.hdg), event.object.rel));
            ok = event.object.under ? m <= 2 * UNDER_M : m <= event.object.limitM && turned <= TURNED_DEG;
        }
        if (!ok) write((event.weather || event.scenery)?.what || (event.memory ? memoryKind(event.memory) : event.object.kind), 'outdated');
        return ok;
    }

    // Die Bemerkung ist zu hören: Das Objekt steht jetzt für Rückfragen unter „zuletzt gesehen“.
    function heard(event) {
        if (event?.kind !== 'remark') return false;
        if (event.object) places.show(event.object.row);
        if (event.memory) memory.told(event.memory);
        return true;
    }

    // Gespräch und Sitzung laufen bei neuen Reglerwerten weiter; nur geänderte Interessen bewerten neu.
    function setProfile(profile) {
        const traits = profile?.traits || {};
        level = Number.isInteger(traits.initiative) ? traits.initiative : 0;
        curiosity = Number.isInteger(traits.curiosity) ? traits.curiosity : 5;
        const next = Array.isArray(profile?.interests) ? profile.interests.filter(topic => typeof topic === 'string') : [];
        if (JSON.stringify(next) !== JSON.stringify(interests)) { interests = next; relevance = null; }
    }

    function flightCompleted() { spent = []; lastGroup = ''; homes = []; logged = new Set(); stableSince = null; smooth = null; relevance = null; sights = []; searchingSince = emptySince = null; scenery?.reset(); }

    return Object.freeze({tools: [], offers: () => false, run: () => null, observe, fits, heard, setProfile, flightCompleted, reset: flightCompleted});
}

module.exports = {createRemarks, thresholdFor, questionShare, KINDS};
