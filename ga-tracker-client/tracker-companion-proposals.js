'use strict';
// Zugregeln für Vorschläge, gemeinsam für den Freiflug-Passagier (tracker-companion-core.js) und den Missionspassagier
// (tracker-mission-pax-turn.js); docs/Freiflug-Passagier Umbauplan.md §23.1/§23.5/§23.12 und §26.17:
// - Ein ändernder Aufruf (kind act) führt nie sofort aus: feste Rückfrage, erst bestaetigen mit der ID führt aus.
// - Ein Ja zählt nur, wenn die Rückfrage beim Drücken schon hörbar war und der Zug sonst nichts anderes ändert.
// - Dieselbe Aktion noch einmal führt nichts aus und fragt nicht neu.
// - Ein Vorschlag gilt für den nächsten Zug; nur Nachschauen hält ihn offen.
// Der Dialogzustand (tracker-companion-dialog.js) gehört dem Aufrufer. Keine Wortmuster, nichts davon ins Log.

const {same} = require('./tracker-companion-dialog');
const {S} = require('./tracker-companion-tool-base');

const idParam = S({id: {type: 'string', description: 'ID des offenen Vorschlags'}}, ['id']);
const CONFIRM_TOOLS = [
    {name: 'bestaetigen', description: 'Der Pilot stimmt dem offenen Vorschlag zu.', parameters: idParam},
    {name: 'ablehnen', description: 'Der Pilot lehnt den offenen Vorschlag ab oder will ihn nicht mehr. Will er etwas anderes, nimm das passende Werkzeug neu.', parameters: idParam}
];
const newEffects = () => ({quiet: undefined, proposal: '', executed: [], done: [], resolved: false, looked: false, other: false,
    foreign: false, confirmed: '', held: '', calm: false, memory: false, facts: [], flight: false, notices: []});

// Ergebnis eines ausgeführten Werkzeugs, knapp und ohne Hinweise ans Modell. flight: gilt nur für diesen Flug.
function fact(name, raw, flight = false) {
    const out = {werkzeug: name, ...(flight ? {gilt: 'nur dieser Flug'} : {})};
    for (const [key, value] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
        if (['hinweis', 'folgefrage', 'tipp'].includes(key) || value == null) continue;
        out[key] = typeof value === 'string' ? value.slice(0, 120) : Array.isArray(value) ? value.slice(0, 6) : value;
    }
    return out;
}

/** dialog: createDialogState; ask(label): Rückfrage, wenn ein Werkzeug selbst keine festlegt. */
function createProposals({dialog, ask = label => `Soll ich das machen: ${label}?`}) {
    const appliers = new Map(); // proposal id -> apply()
    const effectKeys = new Map(); // proposal id -> Wirkungsschlüssel des Werkzeugs (z. B. die Frequenz)
    const origins = new Map(); // proposal id -> Werkzeug, das den Vorschlag unter anderem Namen gestellt hat (proposal.as)
    const questions = new Map(); // proposal id -> feste Rückfrage (für „Vorschlag bleibt offen“, Umbauplan §23.5)

    const questionOf = proposal => questions.get(proposal.id) || ask(proposal.label);

    // Neuer Vorschlag, noch nicht gestellt; ersetzt jeden offenen.
    function put(kind, args, {label, apply, key = '', origin = '', question = ''}) {
        appliers.clear();
        effectKeys.clear();
        origins.clear();
        const proposal = dialog.propose(kind, args, label);
        appliers.set(proposal.id, apply);
        if (key) effectKeys.set(proposal.id, key);
        if (origin) origins.set(proposal.id, origin);
        if (question) questions.set(proposal.id, question);
        return proposal;
    }
    function clear() {
        dialog.drop();
        appliers.clear();
        effectKeys.clear();
        origins.clear();
        questions.clear();
    }
    function drop(id) { dialog.drop(id); appliers.delete(id); }
    // Der in diesem Zug gestellte Vorschlag gilt nicht (Rückfrage nicht gesprochen oder nicht gehört).
    function abandon(effects) {
        if (!effects.proposal) return;
        drop(effects.proposal);
        effects.proposal = '';
    }
    // Späterer Vorschlag aus einer eigenen Meldung (fällige Erinnerung): {name, args, label, apply, key, question}.
    const putAction = action => put(action.name, action.args, {label: action.label, apply: action.apply,
        key: action.key ? `${action.name}:${action.key}` : '', question: action.question});

    /**
     * Werkzeuglauf eines Zugs. kinds: Map Name -> read|act|direct; invoke({name, args}): das Werkzeug selbst;
     * isMemory(name), flightScoped(name): Kennzeichen des Aufrufers; quiet: true/false, wenn es Ruhe gibt, sonst undefined.
     */
    function turn({effects, capturedAt, kinds, invoke, isMemory = () => false, flightScoped = () => false, quiet, quietSentence = ''}) {
        const open = dialog.pending();
        // Ein anderes Anliegen im selben Zug (Umbauplan §23.5, Live-Probe X: „Erinner mich …“ → bestaetigen+erinnern):
        // ändernde Werkzeuge außer einer Wiederholung des offenen Vorschlags, ablehnen, ruhe, wieder_reden. Nachschauen zählt nicht.
        const foreign = (call, kind = open?.kind) => {
            const other = String(call?.name || '');
            if (['ablehnen', 'ruhe', 'wieder_reden'].includes(other)) return true;
            const otherKind = kinds.get(other);
            // Das Werkzeug, das den Vorschlag unter anderem Namen gestellt hat, wiederholt ihn nur (direct_to → ziel_setzen).
            const origin = kind === open?.kind ? origins.get(open?.id) : '';
            return (otherKind === 'act' || otherKind === 'direct') && other !== kind && other !== origin;
        };
        async function run({name, args}, batch = []) {
            // Nur Nachschauen hält einen offenen Vorschlag offen (User 18.12.2026); alles andere zählt als Antwort darauf.
            // Ruhe auch nicht (Feldtest v732: der Rhein-Vorschlag ging mit einem verhörten „Hören“ verloren).
            if (kinds.get(name) === 'read') effects.looked = true;
            else if (name === 'ruhe') effects.calm = true;
            else effects.other = true;
            if (name !== 'bestaetigen' && foreign({name})) effects.foreign = true;
            // Nach einer Zustimmung in diesem Zug wartet ein weiteres Anliegen auf den nächsten Beitrag (§23.5).
            if (effects.confirmed && name !== 'bestaetigen' && foreign({name}, effects.confirmed)) {
                return {response: {status: 'nicht ausgeführt', grund: 'erst im nächsten Beitrag'}, final: true};
            }
            // Fester, hörbarer Satz (Feldtest v732): Der Pilot hört, dass Maren jetzt still ist und wie lange.
            // Ein offener Vorschlag bleibt; seine Frage kommt am Ende noch einmal (wie bei einer zurückgehaltenen Zustimmung).
            if (name === 'ruhe' && quiet === false) {
                effects.quiet = true;
                if (open && !effects.held) effects.held = open.id;
                return {response: {status: 'ok'}, final: true, speak: quietSentence};
            }
            if (name === 'wieder_reden' && quiet) { effects.quiet = false; return {response: {status: 'ok'}, final: true}; }
            if (open && ['bestaetigen', 'ablehnen'].includes(name)) {
                // Auch ein Versuch mit falscher ID ist eine Antwort auf die Frage: offen halten, nichts ausführen.
                effects.resolved = true;
                // Zustimmung zählt nur, wenn der Zug sonst nichts anderes ändert (§23.5): Der Vorschlag bleibt offen,
                // die feste Rückfrage kommt am Ende der Antwort noch einmal.
                if (name === 'bestaetigen' && (effects.foreign || (Array.isArray(batch) && batch.some(other => other !== undefined
                    && other?.name !== 'bestaetigen' && foreign(other))))) {
                    effects.held = open.id;
                    return {response: {status: 'nicht ausgeführt', grund: 'anderes Anliegen im selben Beitrag', vorschlag: 'bleibt offen, die Frage kommt am Ende noch einmal'}, final: true};
                }
                // Zustimmung nur, wenn die Rückfrage beim Drücken schon hörbar begonnen hatte (§23.12). Sonst galt das Ja
                // etwas anderem: Der Vorschlag bleibt offen, Maren stellt genau diese Frage noch einmal.
                if (name === 'bestaetigen' && String(args?.id || '') === open.id && !(capturedAt >= open.askedAt)) {
                    effects.held = open.id;
                    return {response: {status: 'nicht ausgeführt', grund: 'vor der Rückfrage gesprochen'}, final: true, speak: questionOf(open)};
                }
                const taken = dialog.take(String(args?.id || ''));
                if (!taken) return {response: {fehler: 'kein offener Vorschlag mit dieser ID'}, final: false};
                const apply = appliers.get(taken.id);
                const takenKey = effectKeys.get(taken.id) || '';
                appliers.delete(taken.id);
                effectKeys.delete(taken.id);
                if (name === 'ablehnen') return {response: {status: 'verworfen'}, final: true};
                effects.confirmed = taken.kind;
                if (isMemory(taken.kind)) effects.memory = true;
                return execute(taken.kind, apply, taken.args, takenKey);
            }
            const kind = kinds.get(name);
            if (!kind) return {response: {fehler: 'unbekanntes Werkzeug'}, final: false};
            // Fragt derselbe Schritt etwas nach (neuer Vorschlag), endet der Zug mit genau dieser Rückfrage.
            // Direkte Änderungen daneben würden still passieren, ohne dass Maren sie ausspricht: nicht ausführen.
            // (Live-Probe 16.12.2026: Wolfach-Erinnerung beendete nebenbei die Tank-Erinnerung.)
            if (kind === 'direct' && Array.isArray(batch) && batch.some(other => other?.name !== name && kinds.get(other?.name) === 'act')) {
                return {response: {status: 'nicht ausgeführt', grund: 'erst die Rückfrage abwarten'}, final: true};
            }
            // Dieselbe Aktion wurde in diesem Zug schon bestätigt und ausgeführt: kein zweiter Vorschlag.
            if (kind === 'act' && effects.done.some(row => row.kind === name && same(row.args, args))) {
                return {response: {status: 'bereits ausgeführt'}, final: true};
            }
            // Derselbe Vorschlag noch einmal (gleiche Argumente oder gleiche Wirkung): nie ausführen, nie neu vorlesen.
            // Zustimmung gibt es nur über bestaetigen mit der ID (Codex-Audit v728, Umbauplan §23.1); eine
            // Rückfrage zum Vorschlag („War das wirklich …?“) bleibt so folgenlos, der Vorschlag bleibt offen.
            if (kind === 'act' && dialog.matches(name, args)) return stillOpen();
            // Ein Zug, der am Gedächtnis selbst arbeitet (vergessen vorschlagen oder bestätigen), wird nicht ausgewertet
            // (Feldtest v732: der Auszug schrieb das eben Vergessene neu auf).
            if (isMemory(name)) effects.memory = true;
            const outcome = await invoke({name, args});
            // Ein Werkzeug kann seinen Vorschlag als anderes act-Werkzeug stellen (direct_to ohne Ziel → ziel_setzen,
            // Live-Probe Paket E): Ruft das Modell auf das Ja hin jenes Werkzeug, bleibt es derselbe Vorschlag.
            const as = typeof outcome?.proposal?.as === 'string' && kinds.get(outcome.proposal.as) === 'act' ? outcome.proposal.as : name;
            const key = kind === 'act' && typeof outcome?.proposal?.key === 'string' ? `${as}:${outcome.proposal.key}` : '';
            // Gleiche Wirkung wie eben ausgeführt oder wie der offene Vorschlag, nur anders benannt
            // („den Turm“ statt „Freiburg Turm“): kein zweiter Vorschlag.
            if (key && effects.done.some(row => row.key === key)) return {response: {status: 'bereits ausgeführt'}, final: true};
            if (key && open && effectKeys.get(open.id) === key) return stillOpen();
            if (kind === 'act' && outcome?.proposal) {
                // Neue Aktion: erst vorlesen, erst die Zustimmung zu genau diesem Vorschlag führt sie aus.
                // Die Rückfrage kommt fest vom Werkzeug, nicht vom Modell: keine verfrühte Zusage, ein Abruf weniger.
                const fixed = typeof outcome.proposal.question === 'string' && outcome.proposal.question.trim() ? outcome.proposal.question : '';
                const proposal = put(as, args, {label: outcome.proposal.label, apply: outcome.proposal.apply, key, origin: as !== name ? name : '', question: fixed});
                effects.proposal = proposal.id;
                effects.resolved = true;
                if (flightScoped(as) || flightScoped(name)) effects.flight = true;
                const question = questionOf(proposal);
                questions.set(proposal.id, question);
                return {response: {status: 'vorschlag', id: proposal.id, inhalt: proposal.label, frage: question}, final: true, speak: question};
            }
            // Belegte Ergebnisse folgenarmer Werkzeuge (merken, erinnern, Ausflug ergänzen) und gefundene Namen
            // gehen als Fakten an die Gedächtnisauswertung (Umbauplan §23.6).
            const response = outcome?.response || {};
            // Nur für diesen Flug (Erinnerung, Einstellung): auch ein gescheiterter Versuch, damit daraus kein
            // offener Punkt fürs Langzeitgedächtnis wird (Umbauplan §23.8).
            const flight = typeof outcome?.flight === 'boolean' ? outcome.flight : flightScoped(name);
            if (kind === 'direct' && flight) effects.flight = true;
            if (kind === 'direct' && !response.fehler) effects.facts.push(fact(name, response, flight));
            else if (response.nachgeschlagen?.name) effects.facts.push({werkzeug: name, gefunden: String(response.nachgeschlagen.name).slice(0, 80)});
            // Fester Satz für Bestätigung oder Fehler, falls das Modell nichts dazu sagt (§23.8).
            const notice = response.fehler ? outcome?.failSpeak : outcome?.confirm;
            if (typeof notice === 'string' && notice.trim()) effects.notices.push({name, text: notice.trim(), failed: !!response.fehler,
                spoken: typeof outcome?.speak === 'string',
                always: !response.fehler && outcome?.confirmAlways === true});
            // speak bei einem folgenarmen Werkzeug: feste Absage, die den Zug beendet (Missions-Aufgaben, Umbauplan §26.17).
            return {response, final: outcome?.final === true, ...(kind === 'direct' && typeof outcome?.speak === 'string' ? {speak: outcome.speak} : {}),
                ...(!response.fehler && typeof outcome?.confirm === 'string' ? {confirm: outcome.confirm} : {})};
        }
        function stillOpen() {
            effects.resolved = true;
            return {response: {status: 'vorschlag offen, nicht ausgeführt', id: open.id, inhalt: open.label,
                hinweis: 'Stimmt der Pilot zu, rufe bestaetigen mit dieser ID auf. Die Frage nicht noch einmal stellen.'}, final: false};
        }
        async function execute(kind, apply, args, key = '') {
            if (typeof apply !== 'function') return {response: {fehler: 'nicht mehr verfügbar'}, final: false};
            try {
                const raw = await apply();
                // Vom Empfänger abgelehnt, mit festem Satz und wahrem Grund (Training beenden): nichts gilt als ausgeführt.
                if (raw?.refused) return {response: {fehler: String(raw.refused)}, final: true, ...(raw.speak ? {speak: raw.speak} : {})};
                effects.executed.push(kind);
                effects.done.push({kind, args, key});
                if (flightScoped(kind)) effects.flight = true;
                effects.facts.push(fact(kind, raw, flightScoped(kind)));
                // Folgefrage des Werkzeugs (Ziel markiert → „Direct-To gleich dazu?“, User 17.12.2026): wird ein neuer
                // offener Vorschlag mit fester Rückfrage; erst ein weiteres Ja führt ihn aus.
                const {folgefrage: next, speak: spoken, ...result} = raw && typeof raw === 'object' ? raw : {};
                if (next && typeof next.apply === 'function' && typeof next.name === 'string' && kinds.get(next.name) === 'act') {
                    const proposal = put(next.name, next.args || {}, {label: next.label, apply: next.apply,
                        key: typeof next.key === 'string' ? `${next.name}:${next.key}` : '', question: next.question});
                    effects.proposal = proposal.id;
                    const question = [next.lead, next.question].filter(Boolean).join(' ');
                    return {response: {status: 'ausgeführt', ...result, folgefrage: {id: proposal.id, frage: question}}, final: true, speak: question};
                }
                return {response: {status: 'ausgeführt', ...result}, final: true, ...(typeof spoken === 'string' && spoken ? {speak: spoken} : {})};
            } catch {
                return {response: {fehler: 'konnte nicht ausgeführt werden'}, final: false};
            }
        }
        return {open, confirmTools: open ? CONFIRM_TOOLS : [], run};
    }

    // ---- Nach dem Zug: feste Sätze, wiederholte Rückfrage, Hörnachweis ----------------------------------
    // Feste Sätze der Werkzeuge gegen die Modellworte abgleichen. note(kind): promise|failed fürs Protokoll.
    function withNotices(effects, answer, reply, note = () => {}) {
        // Zusage, bei der der Pilot die verstandene Zahl hören muss (erinnern_tank, §23.15): Der feste Satz ersetzt die
        // Modellworte, wenn der Zug sonst nichts nachgesehen hat, sonst steht er davor.
        const promised = effects.notices.filter(row => !row.failed);
        if (reply && !answer?.confirmed && promised.some(row => row.always)) {
            const fixed = [...new Set(promised.map(row => row.text))].join(' ');
            const alone = answer.calls.every(call => call.outcome?.confirm || call.outcome?.response?.fehler);
            reply = (alone ? fixed : `${fixed} ${reply}`).slice(0, 900);
            note('promise');
        }
        // Fehlgeschlagenes Werkzeug mit festem Fehlersatz: Der Satz steht immer vor der Antwort, auch wenn das
        // Modell den Fehler gesehen hat und ihn überspielt (Probe F4: „mach ich“). Hat ein späterer Aufruf
        // desselben Werkzeugs im Zug geklappt, entfällt er (Umbauplan §23.8).
        const lastCall = name => (answer?.calls || []).filter(call => call.name === name).pop();
        const failedNow = effects.notices.filter(row => row.failed && lastCall(row.name)?.outcome?.response?.fehler
            && !(row.spoken && reply.includes(row.text)));
        if (reply && !answer?.confirmed && failedNow.length) {
            reply = `${[...new Set(failedNow.map(row => row.text))].join(' ')} ${reply}`.slice(0, 900);
            note('failed');
        }
        return reply;
    }
    const noticeText = effects => [...new Set(effects.notices.map(row => row.text))].join(' ');

    // Zustimmung zurückgehalten (§23.5): Steht der Vorschlag noch, kommt seine feste Frage hinter die Antwort,
    // damit der Pilot nicht glaubt, es sei schon erledigt. Liefert {reply, held: {id, question}|null}.
    function withHeld(effects, reply) {
        const kept = effects.held && !effects.proposal ? dialog.pending() : null;
        const question = kept && kept.id === effects.held ? questionOf(kept) : '';
        if (question && !reply.includes(question)) reply = `${reply} ${question}`.slice(0, 900);
        return {reply, held: question ? {id: kept.id, question} : null};
    }

    // Die Antwort war ganz zu hören. heardFrom: Beginn der Wiedergabe, falls belegt.
    function heard(effects, {reply, held = null, heardFrom}) {
        // Beginnt die Antwort mit der Rückfrage, war sie ab dem Beginn der Wiedergabe hörbar. Steht sie weiter hinten,
        // ist ihr Beginn nicht belegt; dann zählt erst das Ende der Wiedergabe.
        const askedAt = question => (question && Number.isFinite(heardFrom) && reply.startsWith(question.replace(/\s+/g, ' ').trim()) ? heardFrom : undefined);
        // Ein gestellter Vorschlag gilt für genau den nächsten Zug. Bleibt er dort unbeantwortet
        // (Themenwechsel, andere Antwort), verfällt er, damit ein späteres Ja ihn nicht auslöst.
        // Ausnahme: Ein reiner Nachschau-Zug (nur lesende Werkzeuge, etwa die Funkliste bei einer
        // Rückfrage zum Vorschlag) hält ihn offen; ausgeführt wird weiterhin nur über bestaetigen
        // (User 18.12.2026, Umbauplan §23.1, Live-Probe U).
        const stale = dialog.pending();
        const lookedOnly = (effects.looked || effects.calm) && !effects.other;
        if (stale && !effects.resolved && !lookedOnly) drop(stale.id);
        if (effects.proposal) dialog.arm(effects.proposal, askedAt(questions.get(effects.proposal)));
        else if (held) dialog.extend(held.id, askedAt(held.question)); // Frage eben neu gestellt: die Frist läuft von vorn
    }

    return Object.freeze({turn, putAction, questionOf, clear, abandon, withNotices, noticeText, withHeld, heard});
}

module.exports = {createProposals, newEffects, CONFIRM_TOOLS};
