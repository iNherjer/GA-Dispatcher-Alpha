'use strict';
// Gedächtnis des neuen Freiflug-Kerns (docs/Freiflug-Passagier Umbauplan.md, Etappe 4).
// - Sitzungsgedächtnis (User 16.12.2026): gilt von Tracker-/Sim-Start bis Sim-Ende, Missionsstart oder
//   Trackerende, auch ganz ohne Flug. Landungen gliedern die Sitzung nur. Nach jeder vollständig gehörten
//   Antwort pflegt ein stiller Auszug (Flash-Lite, festes Schema) die Notizen: neu, ersetzt, vergessen.
//   Ereignisse (Abgehoben, Gelandet) schreibt nur der Code aus der Telemetrie, nie das Modell.
// - Gesichert wird ohne zusätzlichen KI-Abruf: jede Änderung geht sofort in die Datei. Endet die Sitzung
//   oder fand der Tracker beim Start Notizen einer abgebrochenen Sitzung, wandern sie nach „pending“ und
//   ein Rückblick (ein Abruf je Sitzung) verdichtet sie. Scheitert er, bleiben sie für den nächsten Versuch.
// - Langzeit: eigene Datei je Pilot und Profil, neben dem alten companion-facts-Speicher, damit ein
//   älterer Tracker diesen weiter lesen kann. Ohne fileMemory nur im RAM.
// - Beziehungswerte (Flüge, Flugminuten, Sitzungen, erste und letzte Begegnung) zählt nur der Code.
// - Vergessen per Sprache nur einzeln und mit Rückfrage, die den Inhalt nennt (User 16.12.2026).
//   Mehr oder alles löscht der Pilot in der Datei; sie wird bei jedem Start und vor dem Rückblick neu
//   gelesen. Eine unlesbare Datei wird nie überschrieben.
// - Texte stehen als Nebensatz ohne „dass“ aus Sicht des Pax: Pilot = du, Pax = ich, beide = wir.
// Nie im Gesprächspfad: kein Abruf blockiert eine Antwort, Dateizugriffe sind asynchron.
// Kein Inhalt ins Log, nur Ereignis, Status, Dauer und Anzahlen.

const fs = require('node:fs');
const path = require('node:path');
const {createHash, randomUUID} = require('node:crypto');
const profiles = require('../pax-companion-profile-core');

const API = 'https://generativelanguage.googleapis.com/v1beta/models/';
const SCHEMA = 'ga.companion-longterm.v1';
const EXTRACT_MODEL = 'gemini-3.5-flash-lite';
const RECAP_MODEL = 'gemini-3-flash-preview';
// flug: gilt nur für diesen Flug (Erinnerungen, Einstellungen, Bitten unterwegs). Bleibt im Gespräch, geht aber nie
// in den Rückblick und damit nie ins Langzeitgedächtnis (Umbauplan §23.8: „unter 2400 Fuß“ landete als offen).
const SESSION_KINDS = ['pilot', 'plan', 'thema', 'offen', 'flug'];
const LONG_KINDS = ['pilot', 'gemeinsam', 'offen'];
const MAX_SESSION = 40, MAX_LONG = 40, MAX_TEXT = 200;
// Sehr lange Sitzungen werden zwischendurch zusammengefasst.
const RECAP_AFTER_NOTES = 24;
// Sicherungspunkte (Umbauplan §23.6): Freiflug abgeschlossen (gelandet und Motor aus oder so lange am Boden),
// lange Gesprächspause. Sie verdichten die Notizen, ohne die Sitzung zu beenden.
const FLIGHT_GROUND_MS = 10 * 60 * 1000;
const ENGINE_OFF_RPM = 100;
const TALK_PAUSE_MS = 30 * 60 * 1000;
// Offene Punkte im Langzeitgedächtnis verfallen nach so vielen Treffen ohne Bezug (Feldtest v732, Umbauplan §23.7).
const OPEN_SESSIONS = 3;
// Gesprächsanfang aus früheren Treffen (Umbauplan §23.14): derselbe Eintrag frühestens nach 14 Tagen wieder, und erst,
// wenn er einen halben Tag alt ist. Sonst käme nach einem Neustart als Erinnerung zurück, was eben erst gesagt wurde.
const TOLD_AGAIN_MS = 14 * 86400000, OPENER_MIN_AGE_MS = 12 * 3600000;
const day = at => { const d = new Date(at); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`; };
const clock = at => { const d = new Date(at); return `${day(at)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const FORM = 'Formuliere jeden Text als kurzen Nebensatz, der auf „dass“ folgen kann, ohne das Wort selbst, aus Sicht des Passagiers: Den Piloten sprichst du mit du an, über dich selbst sagst du ich, über euch beide wir.';

const clean = value => typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f-\u009f]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT) : '';
const S = (properties, required = Object.keys(properties)) => ({type: 'object', properties, required});
const changeSchema = (kinds, replaceKind = false) => S({
    neu: {type: 'array', items: S({art: {type: 'string', enum: kinds}, text: {type: 'string'}})},
    ersetzt: {type: 'array', items: replaceKind
        ? S({id: {type: 'string'}, art: {type: 'string', enum: kinds}, text: {type: 'string'}})
        : S({id: {type: 'string'}, text: {type: 'string'}})},
    vergessen: {type: 'array', items: {type: 'string'}}
});

async function callJson({fetchRemote, apiKey, model, prompt, schema, thinking, timeoutMs, signal}) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    const timer = setTimeout(abort, timeoutMs);
    signal?.addEventListener('abort', abort, {once: true});
    try {
        const response = await fetchRemote(API + model + ':generateContent', {
            method: 'POST', signal: controller.signal,
            headers: {'Content-Type': 'application/json', 'x-goog-api-key': apiKey},
            body: JSON.stringify({contents: [{role: 'user', parts: [{text: prompt}]}],
                generationConfig: {responseMimeType: 'application/json', responseSchema: schema,
                    ...(thinking ? {thinkingConfig: {thinkingLevel: thinking}} : {})}})
        });
        if (!response?.ok) return {status: Number(response?.status) || 0};
        const data = await response.json();
        const text = (data?.candidates?.[0]?.content?.parts || []).filter(p => typeof p?.text === 'string' && !p.thought).map(p => p.text).join('');
        return {status: 200, value: JSON.parse(text)};
    } catch {
        return {status: controller.signal.aborted ? 'timeout' : 'invalid'};
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
    }
}

// Änderungen gegen eine Liste anwenden. Unbekannte IDs und leere Texte fallen still weg.
// seen: Nummer des Treffens, in dem ein Eintrag zuletzt Bezug hatte (nur Langzeit).
function applyChanges(list, changes, {kinds, max, prefix, at, next, seen}) {
    const mark = Number.isInteger(seen) ? {seen} : {};
    const out = list.map(row => ({...row}));
    const counts = {added: 0, replaced: 0, forgot: 0};
    const forget = new Set((Array.isArray(changes?.vergessen) ? changes.vergessen : []).map(String));
    // Was im selben Zug vergessen wird, kommt nicht gleichlautend wieder herein.
    const gone = new Set(out.filter(row => forget.has(row.id)).map(row => row.text));
    for (let i = out.length - 1; i >= 0; i--) if (forget.has(out[i].id)) { out.splice(i, 1); counts.forgot++; }
    for (const row of Array.isArray(changes?.ersetzt) ? changes.ersetzt : []) {
        const target = out.find(item => item.id === String(row?.id || ''));
        const text = clean(row?.text);
        if (target && text && text !== target.text) {
            target.text = text; target.at = at; Object.assign(target, mark); counts.replaced++;
            // Ein erledigter offener Punkt wird zu dem, was daraus wurde (nur der Rückblick liefert hier eine Art).
            if (target.art === 'offen' && row?.art && kinds.includes(row.art)) target.art = row.art;
        }
    }
    for (const row of Array.isArray(changes?.neu) ? changes.neu : []) {
        const text = clean(row?.text);
        if (!text || !kinds.includes(row?.art) || gone.has(text) || out.some(item => item.text === text)) continue;
        out.push({id: prefix + next(), art: row.art, text, at, ...mark});
        counts.added++;
    }
    // Zu voll: zuerst alte Ereignisse, dann die ältesten Notizen.
    while (out.length > max) {
        const event = out.findIndex(row => row.art === 'ereignis');
        out.splice(event >= 0 ? event : 0, 1);
    }
    return {list: out, counts};
}

function ago(at, now) {
    const days = Math.floor((now - at) / 86400000);
    return days <= 0 ? 'heute' : days === 1 ? 'gestern' : days < 14 ? `vor ${days} Tagen` : days < 60 ? `vor ${Math.round(days / 7)} Wochen` : `vor ${Math.round(days / 30)} Monaten`;
}
const emptyRelation = () => ({flights: 0, flightMinutes: 0, sessions: 0, firstAt: null, lastAt: null});
const count = value => Math.max(0, Math.floor(Number(value) || 0));
const strip = rows => rows.map(({id, art, text}) => ({id, art, text}));

function createCompanionRecall({pilotId, directory, fetchRemote, apiKey, now = Date.now, log = () => {}, onForget = null, onEnd = null}) {
    if (typeof pilotId !== 'string' || !pilotId || typeof fetchRemote !== 'function') throw new TypeError('Invalid recall dependencies');
    let profile = null, file = null, owner = '', generation = 0, broken = false, loaded = Promise.resolve(), written = null;
    let long = [], relation = emptyRelation(), pending = [], session = [], sessionFlight = false;
    let seq = 0, airborneSince = null, chain = Promise.resolve(), queued = 0;
    // landedAt: abgeschlossener Freiflug, noch nicht gesichert; lastTalkAt: letzter gehörter Wechsel.
    let landedAt = null, lastTalkAt = null;
    // Beginn der laufenden Sitzung; opened: In ihr gab es schon einen Gesprächsanfang aus dem Gedächtnis.
    let since = now(), opened = false;
    // Profil verlassen: Rückblick fürs alte Profil läuft über dessen Datei; derselbe Pfad wartet darauf.
    const closing = new Map();
    const ended = reason => { try { onEnd?.(reason); } catch { /* Messen darf nie stören. */ } };
    const report = line => { try { log(line); } catch { /* Diagnostics cannot interrupt speech. */ } };
    const allowLong = () => !!profile && (profile.personalPreferences || profile.flightPreferences || profile.sharedFlights);
    const notesOf = rows => rows.filter(row => row.art !== 'ereignis');
    // Schon gesicherte Sitzungsnotizen (Sicherungspunkt): id -> Text. Sie bleiben im Gespräch (der Rückflug
    // kennt den Plan), gehen aber erst mit neuem Text wieder in den Rückblick.
    const secured = new Map();
    // Für den Rückblick: Notizen ohne Ereignisse und ohne das, was nur für diesen Flug galt.
    const recapNotes = rows => notesOf(rows).filter(row => row.art !== 'flug');
    const unsaved = rows => recapNotes(rows).filter(row => secured.get(row.id) !== row.text);
    const next = () => ++seq;
    // Alle Änderungen laufen in einer Reihe: Einlesen, Auszug, Ereignis, Rückblick, Vergessen.
    const queue = (gen, task) => {
        chain = chain.then(() => (gen === generation ? task() : undefined)).catch(() => report('COMPANION_MEMORY event=task status=error'));
        return chain;
    };

    function validRows(rows, kinds) {
        return (Array.isArray(rows) ? rows : []).filter(row => typeof row?.id === 'string' && /^[LSP]\d{1,6}$/.test(row.id)
            && kinds.includes(row.art) && clean(row.text) && Number.isFinite(row.at))
            .map(row => ({id: row.id, art: row.art, text: clean(row.text), at: row.at,
                ...(Number.isInteger(row.seen) && row.seen >= 0 ? {seen: row.seen} : {}), ...(Number.isFinite(row.told) ? {told: row.told} : {})}));
    }
    function decode(raw) {
        const data = JSON.parse(raw);
        if (data?.schema !== SCHEMA || data.owner !== owner || !Array.isArray(data.entries)) throw Error('invalid_longterm');
        const r = data.relation || {};
        const all = [...SESSION_KINDS, 'ereignis'];
        return {long: validRows(data.entries, LONG_KINDS).slice(-MAX_LONG),
            pending: validRows(data.pending, all).slice(-MAX_SESSION), session: validRows(data.session, all).slice(-MAX_SESSION),
            relation: {flights: count(r.flights), flightMinutes: count(r.flightMinutes), sessions: count(r.sessions),
                firstAt: Number.isFinite(r.firstAt) ? r.firstAt : null, lastAt: Number.isFinite(r.lastAt) ? r.lastAt : null}};
    }
    function syncSeq() {
        seq = Math.max(seq, ...[...long, ...pending, ...session].map(row => Number(row.id.slice(1)) || 0));
    }
    async function save(gen) {
        if (!file || broken || gen !== generation) return;
        // Vor jedem Schreiben prüfen, ob der Pilot die Datei von Hand geändert hat: Seine Fassung gilt
        // (gelöscht = alles vergessen), nur die Notizen der laufenden Sitzung kommen aus dem RAM dazu.
        // Unlesbar: nichts schreiben.
        let current = null;
        try { current = await fs.promises.readFile(file, 'utf8'); }
        catch (error) { if (error?.code !== 'ENOENT') { broken = true; report('COMPANION_MEMORY event=save status=unreadable'); return; } }
        if (gen !== generation) return;
        if (current !== written && written !== null) {
            if (current === null) { long = []; relation = emptyRelation(); pending = []; }
            else {
                try { const data = decode(current); long = data.long; relation = data.relation; pending = data.pending; syncSeq(); }
                catch { broken = true; report('COMPANION_MEMORY event=save status=unreadable'); return; }
            }
            report('COMPANION_MEMORY event=hand_edit status=adopted');
        }
        const payload = JSON.stringify({schema: SCHEMA, owner, entries: long, relation,
            ...(pending.length ? {pending} : {}), ...(session.length ? {session} : {})}, null, 2) + '\n';
        const tmp = file + '.' + randomUUID() + '.tmp';
        try {
            await fs.promises.mkdir(path.dirname(file), {recursive: true, mode: 0o700});
            await fs.promises.writeFile(tmp, payload, {flag: 'wx', mode: 0o600});
            if (gen !== generation) return;
            await fs.promises.rename(tmp, file);
            written = payload;
            return true;
        } catch { report('COMPANION_MEMORY event=save status=error'); }
        finally { fs.promises.unlink(tmp).catch(() => {}); }
    }
    // Liest die Datei neu, damit Änderungen des Piloten von Hand ankommen. Fehlt sie, ist das Gedächtnis
    // leer. Ist sie unlesbar, bleibt sie unangetastet, bis sie wieder lesbar ist (RAM arbeitet weiter).
    // restart: die Sitzung in der Datei stammt aus einem früheren Trackerlauf und wird nachgeholt.
    async function reload(gen, restart = false) {
        if (!file) return;
        try {
            const raw = await fs.promises.readFile(file, 'utf8');
            const data = decode(raw);
            if (gen !== generation) return;
            written = raw;
            long = data.long; relation = data.relation; broken = false;
            if (restart) {
                const leftover = data.session;
                if (leftover.length && (notesOf(leftover).length || leftover.some(row => row.art === 'ereignis'))) relation.sessions++;
                pending = [...data.pending, ...recapNotes(leftover)].slice(-MAX_SESSION);
            } else { pending = data.pending; session = data.session; }
            syncSeq();
            report(`COMPANION_MEMORY event=load status=ok entries=${long.length} pending=${pending.length} session=${session.length}`);
        } catch (error) {
            if (gen !== generation) return;
            if (error?.code === 'ENOENT') { long = []; relation = emptyRelation(); pending = []; written = null; broken = false; return; }
            broken = true;
            report('COMPANION_MEMORY event=load status=error');
        }
    }

    // Ein anderer Reglerwert im selben Profil beendet die Sitzung nicht (Umbauplan §23.6): nur die Werte
    // werden übernommen. Anderes Profil oder Companion aus: Sitzung fürs alte Profil beenden (reason).
    // restartReason: Grund im Log, wenn beim Laden Notizen einer früheren Sitzung nachgeholt werden.
    function setProfile(next_, reason = '', restartReason = 'restart') {
        const restored = next_ ? profiles.restore(next_) : null;
        if (JSON.stringify(restored) === JSON.stringify(profile)) return loaded;
        if (profile && restored && restored.id === profile.id && !!restored.fileMemory === !!profile.fileMemory) {
            profile = restored;
            report('COMPANION_MEMORY event=profile_values');
            return loaded;
        }
        if (profile && (session.length || sessionFlight)) handOff(reason || (restored ? 'profile' : 'off'));
        generation++;
        secured.clear();
        profile = restored;
        long = []; relation = emptyRelation(); pending = []; session = []; sessionFlight = false; seq = 0; airborneSince = null; broken = false; written = null;
        since = now(); opened = false;
        owner = profile ? createHash('sha256').update(JSON.stringify([SCHEMA, pilotId, profile.id])).digest('hex') : '';
        file = profile && directory && profile.fileMemory ? path.join(directory, `${profile.id}-${owner.slice(0, 32)}.longterm.json`) : null;
        const gen = generation;
        // Notizen einer abgebrochenen Sitzung (Trackerende, Absturz) werden im Hintergrund nachgeholt.
        const waitFor = file ? closing.get(file) : null;
        loaded = queue(gen, async () => {
            if (waitFor) await waitFor;
            if (gen !== generation) return;
            await reload(gen, true);
            if (pending.length) await recap(gen, restartReason);
            else if (file && !broken) await save(gen);
        });
        return loaded;
    }

    // ---- Telemetrie: Abheben, Landung, Sitzungsende ---------------------------------------
    function event(gen, text) {
        queue(gen, async () => {
            session = applyChanges(session, {neu: [{art: 'ereignis', text}]}, {kinds: ['ereignis'], max: MAX_SESSION, prefix: 'S', at: now(), next}).list;
            await save(gen);
        });
    }
    function observe(input) {
        if (!profile || typeof input?.onGround !== 'boolean') return;
        const gen = generation, at = now();
        if (!input.onGround) landedAt = null;
        if (!input.onGround && airborneSince === null) {
            airborneSince = at;
            // Vor dem Eintrag neu lesen: Änderungen von Hand kommen spätestens beim Abheben an.
            queue(gen, () => reload(gen));
            event(gen, 'Abgehoben');
        }
        // Touch-and-go zählt nicht als neuer Start: die Flugzeit läuft bis zum abgeschlossenen Flug.
        if (input.completedFlight) {
            const minutes = airborneSince !== null ? Math.max(0, Math.round((at - airborneSince) / 60000)) : 0;
            airborneSince = null;
            const where = typeof input.completedFlight.runwayCode === 'string' && /^[A-Z0-9]{3,4}$/.test(input.completedFlight.runwayCode)
                ? ` in ${input.completedFlight.runwayCode}` : '';
            sessionFlight = true;
            if (profile.sharedFlights) queue(gen, async () => {
                relation = {...relation, flights: relation.flights + 1, flightMinutes: relation.flightMinutes + minutes,
                    firstAt: relation.firstAt ?? at, lastAt: at};
            });
            event(gen, 'Gelandet' + where);
            landedAt = at;
        }
        // Freiflug abgeschlossen: gelandet und Motor aus, oder lange am Boden. Dann sichern, damit jeder Flug
        // einer langen Sim-Sitzung im Gedächtnis ankommt.
        const engineOff = Number.isFinite(input.engRpm) && input.engRpm < ENGINE_OFF_RPM;
        if (landedAt !== null && input.onGround && (engineOff || at - landedAt >= FLIGHT_GROUND_MS)) {
            landedAt = null;
            // Der Flug ist vorbei: was nur für ihn galt, fällt aus dem Gespräch.
            queue(gen, async () => {
                if (!session.some(row => row.art === 'flug')) return;
                session = session.filter(row => row.art !== 'flug');
                await save(gen);
            });
            checkpoint('flight');
        } else if (lastTalkAt !== null && at - lastTalkAt >= TALK_PAUSE_MS) {
            // Lange Gesprächspause: sichern, die Sitzung geht weiter.
            lastTalkAt = null;
            checkpoint('pause');
        }
    }
    // Sicherungspunkt: Notizen verdichten, die Sitzung (Zählung, Ereignisse) läuft weiter. Ohne Notizen nichts.
    function checkpoint(reason) {
        if (!profile || !unsaved(session).length) return chain;
        const gen = generation;
        // Abrufzähler erst nach dem Rückblick schreiben, damit er zu diesem Abschnitt zählt.
        return queue(gen, async () => {
            const notes = unsaved(session);
            if (!notes.length) return;
            pending = [...pending, ...notes].slice(-MAX_SESSION);
            for (const row of notes) secured.set(row.id, row.text);
            report(`COMPANION_MEMORY event=checkpoint reason=${reason} notes=${notes.length} pending=${pending.length}`);
            try { await save(gen); await recap(gen, reason); } finally { ended(reason); }
        });
    }
    // Profil verlassen: Was in der Datei steht (Sitzung und Wartendes), holt ein eigenes Gedächtnis fürs alte
    // Profil nach, wie beim nächsten Start. Erst wenn die eigene Reihe fertig geschrieben hat.
    function handOff(reason) {
        const old = profile, oldFile = file, before = chain;
        report(`COMPANION_MEMORY event=session_end reason=${reason} notes=${notesOf(session).length} pending=${pending.length}`);
        if (!oldFile || !allowLong()) { ended(reason); return; }
        const done = before.then(async () => {
            const other = createCompanionRecall({pilotId, directory, fetchRemote, apiKey, now, log});
            await other.setProfile(old, '', reason);
        }).catch(() => report('COMPANION_MEMORY event=handoff status=error')).finally(() => {
            ended(reason);
            if (closing.get(oldFile) === done) closing.delete(oldFile);
        });
        closing.set(oldFile, done);
    }
    // Sim beendet, Missionsstart, Profilwechsel: die Sitzung ist zu Ende.
    function sessionEnd(reason) {
        // Wird während einer Mission laufend gemeldet: ohne Inhalt nichts tun, auch keinen neuen Rückblick-Versuch.
        if (!profile || (!session.length && !sessionFlight)) return chain;
        const gen = generation;
        airborneSince = null;
        landedAt = null; lastTalkAt = null;
        return queue(gen, async () => {
            const notes = unsaved(session);
            const had = notes.length || sessionFlight || session.length;
            if (!had) return;
            if (had) relation = {...relation, sessions: relation.sessions + 1, ...(profile.sharedFlights ? {firstAt: relation.firstAt ?? now(), lastAt: now()} : {})};
            pending = [...pending, ...notes].slice(-MAX_SESSION);
            session = []; sessionFlight = false; secured.clear();
            since = now(); opened = false;
            report(`COMPANION_MEMORY event=session_end reason=${reason} notes=${notes.length} pending=${pending.length}`);
            try { await save(gen); await recap(gen, reason); } finally { ended(reason); }
        });
    }

    // ---- Auszug nach jedem gehörten Zug ----------------------------------------------------
    // facts: was in diesem Zug belegt passiert ist (ausgeführte Aktionen mit Ergebnis, vom Kern), ohne Wortlaut.
    // memory: der Zug hat am Gedächtnis selbst gearbeitet (vergessen vorgeschlagen oder bestätigt). Er wird nicht
    // ausgewertet, sonst schreibt der Auszug das eben Vergessene neu auf (Feldtest v732, Umbauplan §23.7).
    // flight: der Zug hat ein Werkzeug benutzt, dessen Ergebnis nur für diesen Flug gilt (auch vorgeschlagen oder
    // gescheitert). Ein offener Punkt aus diesem Zug wird dann zu art flug (Fakten statt Wortlisten, §23.8).
    function afterTurn(user, model, facts = [], {memory = false, flight = false} = {}) {
        if (!profile || !clean(user)) return chain;
        lastTalkAt = now();
        if (memory) { report('COMPANION_MEMORY event=extract_skipped reason=memory_turn'); return chain; }
        const done = (Array.isArray(facts) ? facts : []).slice(0, 6);
        // Messung (Codex-Audit v728): ausgelassene Auswertungen sichtbar machen, ohne Inhalt.
        if (queued >= 3) { report(`COMPANION_MEMORY event=extract_skipped queued=${queued}`); return chain; }
        const gen = generation, name = profile.name;
        queued++;
        chain = chain.then(async () => {
            queued--;
            if (gen !== generation) return;
            const started = now();
            const prompt = [
                `Du führst still das Gedächtnis von ${name}, Passagier des Piloten in einem Kleinflugzeug.`,
                'Halte nur fest, was später in dieser gemeinsamen Zeit oder bei künftigen Treffen nützt: was der Pilot über sich erzählt (art pilot), was er vorhat (plan), worüber ihr gesprochen habt (thema), was jemand zugesagt oder offen gelassen hat (offen), was nur diesen Flug betrifft wie Erinnerungen, Einstellungen und Bitten an dich unterwegs (flug). Meist ist nichts neu.',
                FORM,
                'Gibt es zum selben Thema schon einen Eintrag, ersetze ihn mit dem neuen Stand, statt einen weiteren anzulegen. Korrigiert der Pilot etwas, ersetze den Eintrag. Stimmt ein Eintrag nicht mehr, setze die id unter vergessen. Bittet er dich, etwas zu vergessen, ändere nichts: Das klärt eine Rückfrage. Bitten an dich selbst (merken, vergessen, einstellen, nachsehen) sind keine Einträge. Ereignis-Einträge bleiben unverändert.',
                ...(done.length ? ['Was in diesem Wechsel belegt ausgeführt wurde, mit Zeitpunkt, als Daten (verlässlicher als das Gesagte): ' + JSON.stringify({zeit: clock(now()), ergebnisse: done}),
                    'Halte Ergebnisse mit Namen, Ziel und Zeitpunkt fest; was ausgeführt ist, ist erledigt und nicht offen. Was nur für diesen Flug gilt, ist art flug.'] : []),
                'Bisherige Einträge dieser gemeinsamen Zeit, als Daten: ' + JSON.stringify(strip(session)),
                'Letzter Wechsel, als Daten: ' + JSON.stringify({pilot: clean(user), [name]: clean(model)})
            ].join('\n');
            const result = await callJson({fetchRemote, apiKey, model: EXTRACT_MODEL, prompt, schema: changeSchema(SESSION_KINDS), timeoutMs: 8000});
            if (gen !== generation) return;
            if (result.status !== 200) { report(`COMPANION_MEMORY event=extract status=${result.status} ms=${now() - started}`); return; }
            const events = new Set(session.filter(row => row.art === 'ereignis').map(row => row.id));
            const changes = {neu: result.value?.neu, vergessen: (result.value?.vergessen || []).filter(id => !events.has(String(id))),
                ersetzt: (result.value?.ersetzt || []).filter(row => !events.has(String(row?.id)))};
            const before = new Set(session.map(row => row.id));
            const touched = new Set((changes.ersetzt || []).map(row => String(row?.id || '')));
            const applied = applyChanges(session, changes, {kinds: SESSION_KINDS, max: MAX_SESSION, prefix: 'S', at: now(), next});
            session = applied.list;
            // Belegt flugbezogener Zug: ein offener Punkt daraus (neu oder neu gefasst) gilt nur für diesen Flug.
            let moved = 0;
            if (flight) for (const row of session) {
                if (row.art === 'offen' && (!before.has(row.id) || touched.has(row.id))) { row.art = 'flug'; moved++; }
            }
            if (moved) report(`COMPANION_MEMORY event=flight_only count=${moved}`);
            report(`COMPANION_MEMORY event=extract status=ok ms=${now() - started} added=${applied.counts.added} replaced=${applied.counts.replaced} forgot=${applied.counts.forgot} entries=${session.length}`);
            if (recapNotes(session).length >= RECAP_AFTER_NOTES) {
                // Sehr lange Sitzung: Notizen zwischendurch verdichten, Ereignisse bleiben.
                pending = [...pending, ...unsaved(session)].slice(-MAX_SESSION);
                session = session.filter(row => row.art === 'ereignis' || row.art === 'flug');
                secured.clear();
                await save(gen);
                await recap(gen, 'long_session');
            } else await save(gen);
        }).catch(() => report('COMPANION_MEMORY event=extract status=error'));
        return chain;
    }

    // ---- Offene Punkte verfallen ----------------------------------------------------------------
    // Ein offener Punkt, den OPEN_SESSIONS Treffen lang kein Rückblick neu gefasst hat, fällt heraus.
    // Ältere Einträge ohne Zählerstand beginnen ab jetzt zu zählen.
    function expireOpen() {
        let dropped = 0;
        long = long.filter(row => {
            if (row.art !== 'offen') return true;
            if (!Number.isInteger(row.seen)) { row.seen = relation.sessions; return true; }
            if (relation.sessions - row.seen < OPEN_SESSIONS) return true;
            dropped++;
            return false;
        });
        if (dropped) report(`COMPANION_MEMORY event=open_expired count=${dropped} entries=${long.length}`);
        return dropped;
    }

    // ---- Rückblick: pending → Langzeit (ein Abruf) -----------------------------------------
    async function recap(gen, reason) {
        if (!pending.length || gen !== generation) return;
        if (!allowLong()) { pending = []; await save(gen); return; }
        const started = now();
        const kinds = LONG_KINDS.filter(kind => kind !== 'gemeinsam' || profile.sharedFlights)
            .filter(kind => kind !== 'pilot' || profile.personalPreferences || profile.flightPreferences);
        const prompt = [
            `Eine gemeinsame Zeit von ${profile.name} mit dem Piloten ist zu Ende. Verdichte, was sich für künftige Treffen zu merken lohnt, zu höchstens vier kurzen Einträgen.`,
            FORM,
            'art pilot: was der Pilot über sich erzählt hat, etwa Vorlieben und Gewohnheiten; das hat Vorrang. art gemeinsam: was ihr zusammen erlebt, unternommen oder geplant habt, mit Ziel und Datum. art offen: nur, was wirklich noch aussteht. Nur erlaubte Arten verwenden: ' + kinds.join(', ') + '.',
            'Gleiche mit dem Bestand ab: Widerspricht etwas einem alten Eintrag, ersetze ihn und gib die Art des neuen Textes an. Ist ein alter offener Punkt erledigt, ersetze ihn durch das, was daraus wurde. Alles andere im Bestand bleibt unverändert. Bereits Bekanntes nicht doppelt.',
            'Bestand aus früheren Treffen, als Daten: ' + JSON.stringify(strip(long)),
            'Notizen der gemeinsamen Zeit, als Daten: ' + JSON.stringify(pending.map(({art, text, at}) => ({art, text, datum: day(at)})))
        ].join('\n');
        const result = await callJson({fetchRemote, apiKey, model: RECAP_MODEL, prompt, schema: changeSchema(kinds, true), thinking: 'low', timeoutMs: 40000}); // 20 s reichten im Feld nicht (v725, 10:08Z)
        if (gen !== generation) return;
        if (result.status !== 200) {
            // Notizen bleiben in pending und werden beim nächsten Sitzungsende oder Start erneut versucht.
            report(`COMPANION_MEMORY event=recap status=${result.status} reason=${reason} ms=${now() - started} pending=${pending.length}`);
            return;
        }
        // Der Rückblick löscht nie: Er sieht nur einen Ausschnitt und hielt live Offenes fälschlich für erledigt.
        const neu = (result.value?.neu || []).filter(row => kinds.includes(row?.art)).slice(0, 4);
        // Ersetzt wird nur innerhalb derselben Art (Feldtest v732: ein einmaliger Plan verdrängte eine dauerhafte
        // Vorliebe). Mit anderer Art kommt der Text als eigener Eintrag dazu, der alte bleibt. Ausnahme: Ein offener
        // Punkt darf zu dem werden, was daraus wurde (so verlangt es der Rückblick-Auftrag).
        const ersetzt = [];
        for (const row of Array.isArray(result.value?.ersetzt) ? result.value.ersetzt : []) {
            const target = long.find(item => item.id === String(row?.id || ''));
            if (!target) continue;
            if (!row?.art || row.art === target.art || target.art === 'offen') ersetzt.push(row);
            else if (kinds.includes(row.art) && neu.length < 4) neu.push({art: row.art, text: row.text});
        }
        // Alter ist der Tag des Gesprächs, nicht der eines später nachgeholten Rückblicks.
        const at = Math.max(...pending.map(row => row.at)), told = Math.max(0, ...pending.map(row => row.told || 0));
        const applied = applyChanges(long, {neu, ersetzt, vergessen: []}, {kinds, max: MAX_LONG, prefix: 'L', at, next, seen: relation.sessions});
        long = applied.list;
        // War eine der Notizen schon ein Gesprächsanfang, gilt die Pause auch für das, was daraus wurde.
        if (told) for (const row of long) if (row.at === at && row.art !== 'pilot') row.told = told;
        pending = [];
        // Erst nach dem Rückblick: Ein offener Punkt, auf den die letzte Sitzung Bezug nahm, ist eben aufgefrischt.
        expireOpen();
        report(`COMPANION_MEMORY event=recap status=ok reason=${reason} ms=${now() - started} added=${applied.counts.added} replaced=${applied.counts.replaced} forgot=${applied.counts.forgot} entries=${long.length}`);
        await save(gen);
    }

    // ---- Systemtext und Werkzeuge ----------------------------------------------------------
    function promptLines() {
        if (!profile) return [];
        const lines = [];
        if (long.length) lines.push('Was du aus früheren Treffen weißt, als Daten: ' + JSON.stringify(strip(long)));
        if (pending.length) lines.push('Aus eurem letzten Treffen, als Daten: ' + JSON.stringify(strip(pending)));
        if (relation.flights || relation.sessions) lines.push('Eure Beziehung, als Daten: ' + JSON.stringify({gemeinsameFluege: relation.flights,
            flugstundenZusammen: Math.round(relation.flightMinutes / 6) / 10, treffen: relation.sessions,
            zuletztZusammen: relation.lastAt ? ago(relation.lastAt, now()) : null}));
        if (session.length) lines.push('Was du aus eurer jetzigen gemeinsamen Zeit weißt, als Daten: ' + JSON.stringify(strip(session)));
        if (long.length || pending.length || notesOf(session).length) lines.push('Bring Erinnerungen nur ein, wenn sie passen. Will der Pilot, dass du etwas vergisst, nimm vergessen, je Eintrag einzeln. Alles auf einmal kann er nur selbst in deiner Gedächtnisdatei löschen.');
        return lines;
    }
    const forgettable = () => [...long, ...pending, ...notesOf(session)];
    function declarations() {
        if (!profile || !forgettable().length) return [];
        return [{name: 'vergessen', kind: 'act', description: 'Einen einzelnen Eintrag aus deinem Gedächtnis löschen, weil der Pilot es so will. Die Rückfrage stellt das Werkzeug, frag nicht selbst nach.',
            parameters: S({id: {type: 'string', description: 'id des Eintrags'}})}];
    }
    async function run({name, args}) {
        if (name !== 'vergessen') return {response: {fehler: 'unbekanntes Werkzeug'}};
        const id = String(args?.id || '');
        const entry = forgettable().find(row => row.id === id);
        if (!entry) return {response: {fehler: 'kein Eintrag mit dieser id'}};
        const gen = generation;
        return {proposal: {key: id, label: `vergessen, dass ${entry.text}`, question: `Soll ich vergessen, dass ${entry.text}?`,
            // In derselben Reihe wie Einlesen, Auszug und Rückblick, damit nichts Gelöschtes zurückkommt.
            apply: async () => {
                let done = false;
                await queue(gen, async () => {
                    const gone = [...long, ...pending, ...session].find(row => row.id === id && row.art !== 'ereignis');
                    const before = long.length + pending.length + session.length;
                    long = long.filter(row => row.id !== id);
                    pending = pending.filter(row => row.id !== id);
                    session = session.filter(row => row.id !== id || row.art === 'ereignis');
                    done = long.length + pending.length + session.length < before;
                    report(`COMPANION_MEMORY event=forget status=${done ? 'ok' : 'gone'}`);
                    if (done) await save(gen);
                    // Auch die Flugnotiz aus merken mit genau diesem Text (Codex-Audit v728): sonst steht sie weiter im Prompt.
                    if (done && gone && typeof onForget === 'function') { try { onForget(gone.text); } catch { /* darf nie stören */ } }
                });
                if (!done) throw Error('gone');
                return {status: 'vergessen'};
            }}};
    }
    // Ausdrückliches „merk dir“ über den Piloten (Feldtest v725: Cappuccino ging verloren, weil merken nur für den
    // Flug galt und der Auszug Bitten an Maren absichtlich weglässt). Die Bitte selbst ist die Freigabe: direkt ins
    // Langzeitgedächtnis, ohne Rückblick dazwischen. Nur mit Datei und erlaubten Vorlieben im Profil.
    // „dauerhaft gemerkt“ erst nach erfolgreichem Schreiben (Codex-Audit v728); scheitert es, fällt der neue Eintrag
    // wieder heraus, damit die Antwort „nur für diesen Flug“ stimmt.
    async function keep(text) {
        const value = clean(text);
        if (!profile || !value) return {fehler: 'nichts zum Merken'};
        if (!file || broken) return {fehler: 'dein dauerhaftes Gedächtnis ist ausgeschaltet', hinweis: 'du merkst es dir nur für diesen Flug'};
        if (!(profile.personalPreferences || profile.flightPreferences)) return {fehler: 'Vorlieben merken ist im Profil ausgeschaltet', hinweis: 'du merkst es dir nur für diesen Flug'};
        const gen = generation;
        let saved = false;
        await queue(gen, async () => {
            const before = long;
            const applied = applyChanges(long, {neu: [{art: 'pilot', text: value}]}, {kinds: ['pilot'], max: MAX_LONG, prefix: 'L', at: now(), next});
            long = applied.list;
            saved = (await save(gen)) === true;
            if (!saved && gen === generation) long = before;
            report(`COMPANION_MEMORY event=keep added=${applied.counts.added} entries=${long.length} saved=${saved}`);
        });
        return saved ? {status: 'dauerhaft gemerkt'} : {fehler: 'konnte es gerade nicht dauerhaft speichern', hinweis: 'du merkst es dir nur für diesen Flug'};
    }
    // ---- Gesprächsanfang aus früheren Treffen (Umbauplan §23.14) ----------------------------
    // Offenes zuerst, dann Gemeinsames, jeweils das Jüngste. Nie aus der laufenden Sitzung, nie Angaben über den Piloten.
    const opening = Object.freeze({
        opener() {
            if (opened || !allowLong()) return null;
            const at = now();
            const rows = [...long, ...pending].filter(row => row.at < since && at - row.at >= OPENER_MIN_AGE_MS
                && !(at - row.told < TOLD_AGAIN_MS) && (row.art === 'offen' || (row.art === 'gemeinsam' && profile.sharedFlights)));
            const row = rows.sort((a, b) => (b.art === 'offen') - (a.art === 'offen') || b.at - a.at)[0];
            return row ? {id: row.id, art: row.art, text: row.text, ago: ago(row.at, at), generation} : null;
        },
        // Steht der Eintrag noch genauso da? Vergessen, ersetzt oder im Profil abgeschaltet: nein.
        holds: entry => entry.generation === generation && allowLong() && (entry.art !== 'gemeinsam' || !!profile.sharedFlights)
            && [...long, ...pending].some(row => row.id === entry.id && row.art === entry.art && row.text === entry.text),
        // Ein Versuch je Sitzung, auch wenn er nicht zu hören war.
        take() { opened = true; },
        // Zu hören gewesen: Vermerk am Eintrag. Vorher neu lesen, damit eine Änderung von Hand gilt.
        told(entry) {
            const gen = entry.generation, at = now();
            return queue(gen, async () => {
                await reload(gen);
                const row = [...long, ...pending].find(item => item.id === entry.id);
                if (!row || gen !== generation) return;
                row.told = at;
                report('COMPANION_MEMORY event=opener status=told');
                await save(gen);
            });
        }
    });
    // Belegtes Ereignis von außen (geflogener Ausflug, Etappe 7): Sitzungsnotiz, der Rückblick übernimmt es.
    function note(text) {
        if (!profile || typeof text !== 'string' || !text.trim() || text.length > 200) return;
        event(generation, text.trim());
    }
    function idle() { return chain; }
    // Trackerende (Umbauplan §23.6): Gibt es etwas zu sichern? Dann wartet das Beenden kurz auf den Rückblick.
    function hasUnsaved() { return !!profile && (unsaved(session).length > 0 || sessionFlight || pending.length > 0 || closing.size > 0); }
    async function close(reason = 'tracker') {
        if (session.length || sessionFlight) await sessionEnd(reason);
        else if (pending.length && profile) { const gen = generation; await queue(gen, () => recap(gen, reason)); }
        await Promise.all([...closing.values()]);
    }
    function snapshot() {
        return {session: session.map(row => ({...row})), pending: pending.map(row => ({...row})), long: long.map(row => ({...row})), relation: {...relation}};
    }

    return Object.freeze({setProfile, observe, afterTurn, sessionEnd, checkpoint, hasUnsaved, close, promptLines, declarations, run, keep, note, opening, idle, snapshot,
        loaded: () => loaded});
}

module.exports = {createCompanionRecall, applyChanges, callJson, SCHEMA, OPEN_SESSIONS};
