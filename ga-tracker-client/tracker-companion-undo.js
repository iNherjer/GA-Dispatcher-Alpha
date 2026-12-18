'use strict';
// Zurücknehmen des Freiflug-Passagiers (Werkzeugkasten, Umbauplan §23.5 Paket C):
// Vor jeder Aktion, die Karte oder Ausflug ändert, liegt der vorige Stand bereit: nur die letzte Aktion, nur kurz,
// und nur solange niemand sonst (App, anderes Gerät) seitdem etwas geändert hat.
// - rueckgaengig (act): feste Rückfrage, erst bestaetigen stellt Karte und Ausflugsstand wieder her.
// - wrapOutcome/wrapEvent: wickeln die Aktionen der rücknehmbaren Werkzeuge (auch Folgefrage und Eigeninitiative) ein.

const {clean} = require('./tracker-companion-tool-base');

const UNDO_MS = 5 * 60 * 1000;
const UNDOABLE = new Set(['ziel_setzen', 'direct_to', 'ziel_entfernen', 'ohne_ziel_weiter', 'ausflug_starten', 'ausflug_verschieben']);
const WRAPPED = Symbol('undoable');

const TOOLS = [
    {name: 'rueckgaengig', kind: 'act', description: 'Nimmt deine letzte Änderung an Karte oder Ausflug zurück, wenn der Pilot das will. Das Werkzeug fragt selbst nach.'}
];

/** flightGoal: Navigation des Trackers (save/restore nötig); tripPlanning: tracker-companion-trip-planning (saveState/restoreState). */
function createUndo({flightGoal = null, tripPlanning = null, now = Date.now, log = () => {}} = {}) {
    let undo = null; // {label, at, saved, stamp}
    const undoSupported = () => !!flightGoal && typeof flightGoal.save === 'function' && typeof flightGoal.restore === 'function';
    function captureState() {
        try { return {map: flightGoal.save(), trips: tripPlanning?.saveState?.() || null}; } catch { return null; }
    }
    const stampOf = state => (state ? `${state.map?.stamp || ''}#${state.trips?.stamp || ''}` : '');
    function undoable(label, apply) {
        if (!undoSupported() || typeof apply !== 'function' || apply[WRAPPED]) return apply;
        const wrapped = async (...rest) => {
            const saved = captureState();
            const raw = await apply(...rest);
            if (saved && raw?.ok !== false) {
                undo = {label: String(label || '').slice(0, 120), at: now(), saved, stamp: stampOf(captureState())};
                log('COMPANION_TOOL undo_saved');
            }
            // Folgefrage (Ziel markiert → Direct-To): auch sie lässt sich danach zurücknehmen.
            const next = raw && typeof raw === 'object' ? raw.folgefrage : null;
            if (next && UNDOABLE.has(next.name) && typeof next.apply === 'function') {
                return {...raw, folgefrage: {...next, apply: undoable(next.label || next.name, next.apply)}};
            }
            return raw;
        };
        wrapped[WRAPPED] = true;
        return wrapped;
    }
    function undoOpen() {
        if (!undo || !undoSupported()) return null;
        if (now() - undo.at > UNDO_MS) { undo = null; return null; }
        return undo;
    }
    function undoProposal() {
        const row = undoOpen();
        if (!row) return {response: {fehler: 'es gibt nichts mehr zurückzunehmen'}};
        if (stampOf(captureState()) !== row.stamp) {
            undo = null;
            log('COMPANION_TOOL undo status=changed');
            return {response: {fehler: 'Karte oder Ausflug wurden inzwischen anders geändert', hinweis: 'zurücknehmen geht nicht mehr; sag das ehrlich'}};
        }
        return {proposal: {
            key: `undo|${row.at}`,
            label: `Zurücknehmen: ${row.label}`,
            question: `Soll ich das zurücknehmen: ${row.label}?`,
            apply: async () => {
                if (undo !== row) throw new Error('undo_gone');
                if (stampOf(captureState()) !== row.stamp) { undo = null; throw new Error('undo_changed'); }
                undo = null;
                // Wird ein Ausflug wieder abgegeben, erst die Liste, dann die Karte; wird einer wieder angenommen,
                // erst die Karte: kein Takt dazwischen sieht einen Ausflug mit fremder Route.
                const trips = row.saved.trips;
                const tripsFirst = !!trips && !trips.active;
                if (tripsFirst) await tripPlanning.restoreState(trips);
                const done = await flightGoal.restore(row.saved.map);
                if (!tripsFirst && trips) await tripPlanning.restoreState(trips);
                log(`COMPANION_TOOL undo ok=${done?.ok === true}${done?.ok ? '' : ` error=${clean(done?.error, 40) || 'failed'}`}`);
                if (done?.ok !== true) throw new Error(done?.error || 'undo_failed');
                return {zurueckgenommen: row.label, karte: 'wie vorher'};
            }
        }};
    }

    // Vorschlag eines rücknehmbaren Werkzeugs: seine Aktion wird eingewickelt.
    function wrapOutcome(name, outcome) {
        if (UNDOABLE.has(name) && outcome?.proposal && typeof outcome.proposal.apply === 'function') {
            outcome.proposal = {...outcome.proposal, apply: undoable(outcome.proposal.label, outcome.proposal.apply)};
        }
        return outcome;
    }
    // Eigeninitiative mit Aktion (Ausflug vorschlagen, zurückstellen): auch sie lässt sich zurücknehmen.
    // Das Ereignis bleibt dasselbe Objekt (done vergleicht es), nur die Aktion wird einmal eingewickelt.
    function wrapEvent(event) {
        const action = event?.action;
        if (action && UNDOABLE.has(action.name) && typeof action.apply === 'function') action.apply = undoable(action.label, action.apply);
        return event;
    }

    // Gleiches Profil mit anderem Reglerwert: das Zurücknehmen bleibt (Umbauplan §23.6).
    let profileId = null;
    function setProfile(value) {
        const id = value?.id ?? null;
        if (id !== profileId) undo = null;
        profileId = id;
    }

    return Object.freeze({tools: TOOLS, offers: () => !!undoOpen(), run: () => undoProposal(), undoable, wrapOutcome, wrapEvent,
        setProfile, clear: () => { undo = null; }});
}

module.exports = {createUndo, UNDOABLE, UNDO_MS, TOOLS};
