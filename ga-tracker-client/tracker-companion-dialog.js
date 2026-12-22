'use strict';
// Dialogzustand des neuen Gesprächskerns (docs/Freiflug-Passagier Umbauplan.md, Etappe 2).
// Ein Besitzer: Ruhe, offener Vorschlag und Kurzverlauf. Autorisierung kommt aus diesem Zustand,
// nie aus Wortmustern. Ein Vorschlag gilt erst als gestellt, wenn seine Frage ganz gehört wurde.

const HISTORY_TURNS = 8;
const HISTORY_IDLE_MS = 15 * 60000;
const PROPOSAL_TTL_MS = 60000;
const MAX_TEXT = 600;
// Eine Aufnahme beginnt 300 ms vor dem Tastendruck, dazu kommt die Laufzeit der Endmeldung: So lange vor dem Ende der
// Wiedergabe zählt ein schnelles Ja schon. Die Rückfrage steht immer zuletzt und dauert länger, war also schon zu hören.
const REPLY_EARLY_MS = 600;
// Ruhe endet pauschal nach dieser Zeit (Feldtest v732, User 18.12.2026: ein verhörtes „Hörst du mich?“ hielt Maren bis Flugende stumm).
const QUIET_MS = 10 * 60000;

// Reihenfolge der Felder spielt keine Rolle (Modelle liefern sie wechselnd).
function stable(value) {
    if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
    if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stable(value[key])).join(',') + '}';
    return JSON.stringify(value ?? null);
}
const same = (a, b) => stable(a ?? {}) === stable(b ?? {});

function createDialogState({now = Date.now, proposalTtlMs = PROPOSAL_TTL_MS, quietMs = QUIET_MS} = {}) {
    let quietUntil = 0;
    let proposal = null; // {id, kind, args, label, armed, expires, askedAt}
    let sequence = 0;
    let history = [];    // [{user, model, at}]

    function pending() {
        if (proposal && proposal.armed && now() >= proposal.expires) proposal = null;
        return proposal && proposal.armed ? proposal : null;
    }

    // Registers a not yet asked proposal. It replaces any open one: a new request supersedes.
    function propose(kind, args, label) {
        proposal = {id: 'v' + (++sequence), kind, args: args ?? {}, label: String(label || kind).slice(0, 160), armed: false, expires: 0, askedAt: 0};
        return proposal;
    }

    // Called after the question was played completely. askedAt: proven latest start of the audible question,
    // without proof shortly before the end of the playback (§23.12).
    function arm(id, askedAt = now() - REPLY_EARLY_MS) {
        if (!proposal || proposal.id !== id || proposal.armed) return false;
        proposal.armed = true;
        proposal.askedAt = askedAt;
        proposal.expires = now() + proposalTtlMs;
        return true;
    }

    // The question of a still open proposal was asked again (§23.5): its time runs from now.
    function extend(id, askedAt = now() - REPLY_EARLY_MS) {
        const open = pending();
        if (!open || open.id !== id) return false;
        open.expires = now() + proposalTtlMs;
        open.askedAt = askedAt;
        return true;
    }

    function drop(id) {
        if (proposal && (id === undefined || proposal.id === id)) proposal = null;
    }

    // Resolves the confirmation tool against the open proposal (a repeated action never confirms, §23.1).
    // Returns the proposal only if it was armed and still valid; it is removed in the same step.
    function take(id) {
        const open = pending();
        if (!open || open.id !== id) return null;
        proposal = null;
        return open;
    }

    function matches(kind, args) {
        const open = pending();
        return !!open && open.kind === kind && same(open.args, args);
    }

    function remember(user, model) {
        const at = now();
        if (history.length && at - history[history.length - 1].at > HISTORY_IDLE_MS) history = [];
        history.push({user: String(user || '').slice(0, MAX_TEXT), model: String(model || '').slice(0, MAX_TEXT), at});
        if (history.length > HISTORY_TURNS) history = history.slice(-HISTORY_TURNS);
    }

    function recent() {
        if (history.length && now() - history[history.length - 1].at > HISTORY_IDLE_MS) history = [];
        return history.map(({user, model}) => ({user, model}));
    }

    function clear() {
        proposal = null;
        history = [];
        quietUntil = 0;
    }

    const quiet = () => {
        if (quietUntil && now() >= quietUntil) quietUntil = 0;
        return quietUntil > 0;
    };

    return {
        pending, propose, arm, extend, drop, take, matches, remember, recent, clear,
        quiet,
        setQuiet(value) { quietUntil = value === true ? now() + quietMs : 0; },
        state: () => (quiet() ? 'quiet' : pending() ? 'awaiting' : 'free')
    };
}

module.exports = {createDialogState, same, HISTORY_TURNS, HISTORY_IDLE_MS, PROPOSAL_TTL_MS, QUIET_MS};
