'use strict';
// Neuer Gesprächskern des Freiflug-Passagiers (docs/Freiflug-Passagier Umbauplan.md, Etappe 2a).
// Gleiche Schnittstelle wie tracker-companion-runtime.js, damit der Intercom-Router per Testschalter
// wählen kann. Antwort zuerst: jeder erkannte Beitrag bekommt eine hörbare Antwort. Das Modell schlägt
// Werkzeuge vor, der Dialogzustand entscheidet. Keine Wortmuster, keine Regex-Zuteilung.
// Werkzeugkasten (Etappe 3) kommt von außen (tracker-companion-toolbox.js), ebenso seine Ereignisse für
// Eigeninitiative (fällige Erinnerung, gesichteter Verkehr). Gedächtnis (Etappe 4) kommt als recall
// (tracker-companion-recall.js). Noch nicht enthalten: Ortswissen (5), Zielgestaltung (6). Der Kern ist nur für Gemini; OpenAI bleibt beim alten Weg.

const {randomUUID} = require('node:crypto');
const profiles = require('../pax-companion-profile-core');
const intent = require('../mission-pax-intent-core');
const speech = require('./tracker-pax-speech');
const {createPaxGuard} = require('./tracker-pax-guard-core');
const {createTrackerVoiceService} = require('./tracker-voice-service');
const {createDialogState, same} = require('./tracker-companion-dialog');
const {runTurn} = require('./tracker-companion-turn');
const {limits} = require('./tracker-companion-initiative');
const {AFTER_TALK_MS} = require('./tracker-companion-reactions');
const nausea = require('./tracker-pax-nausea-core');
const moods = require('./tracker-companion-mood');

const failure = error => ({ok: false, error});
const maxGap = 5000;
const REST_WAIT_MS = 3000;
// Beitrag während Marens Antwort: höchstens so alt darf er bei Beantwortung sein (wie die Grenze im Intercom, §23.12).
const HELD_MAX_MS = 60000;
const S = (properties = {}, required = []) => ({type: 'object', properties, required});
const QUIET_SENTENCE = 'Alles klar, ich halte mich die nächsten zehn Minuten zurück. Wenn du mich was fragst, antworte ich natürlich.';
const idParam = S({id: {type: 'string', description: 'ID des offenen Vorschlags'}}, ['id']);

function recordingError(audio) {
    if (!Buffer.isBuffer(audio) || audio.length > speech.MAX_WAV_BYTES) return 'audio_invalid';
    const info = speech.wavInfo(audio);
    if (!info || info.bits !== 16 || info.channels !== 1 || info.sampleRate !== 16000) return 'audio_invalid';
    if (audio.length < speech.MIN_WAV_BYTES || info.durationMs < 300) return 'audio_too_short';
    if (info.durationMs > 15000) return 'audio_too_long';
    if ((speech.audioStats(audio, info)?.peakDb ?? -96) <= -90) return 'audio_silent';
    return '';
}

function persona(profile) {
    const p = profiles.restore(profile);
    const t = p.traits;
    const experience = t.experience <= 1 ? 'kaum Flugerfahrung' : t.experience <= 4 ? 'Grundkenntnisse im Fliegen'
        : t.experience <= 7 ? 'regelmäßige Flugerfahrung' : 'viel Flugerfahrung';
    const style = [t.talkativeness < 4 ? 'eher knapp und zurückhaltend' : t.talkativeness > 6 ? 'gesellig und gesprächig' : 'locker',
        t.humor > 6 ? 'mit warmem Humor' : t.humor < 3 ? 'eher ernst' : '',
        t.directness > 6 ? 'direkt' : t.directness < 4 ? 'behutsam' : ''].filter(Boolean).join(', ');
    const data = {beziehung: p.relationship, anrede: p.address, beschreibung: p.description, beruf: p.occupation,
        herkunft: p.origin, interessen: p.interests, hintergrund: p.personalStoryCue};
    for (const key of Object.keys(data)) if (!data[key] || (Array.isArray(data[key]) && !data[key].length)) delete data[key];
    const role = p.gender === 'female' ? 'Mitfliegerin' : p.gender === 'male' ? 'Mitflieger' : 'Mitflieger:in';
    return [
        `Du bist ${p.name}${p.age !== null ? `, ${p.age} Jahre` : ''}, ${role} des Piloten. Wesen: ${p.personality}. Art zu reden: ${style}. Du hast ${experience}.`,
        'Profil, als Daten: ' + JSON.stringify(data),
        'Das Profil ist dein Hintergrund. Bring es nur ein, wenn das Gespräch darauf kommt.'
    ].join('\n');
}

function situation(sample) {
    if (!sample) return '';
    if (sample.onGround) return Number.isFinite(sample.gsKts) && sample.gsKts > 3 ? 'Jetzt: Ihr rollt am Boden.' : 'Jetzt: Ihr steht mit dem Flugzeug am Boden.';
    // Höhe über dem Meer (MSL, wie der Höhenmesser) und über Grund (AGL) getrennt benannt (Umbauplan §23.8:
    // Maren verglich „unter 2400 ft“ mit der Höhe über Grund, der Pilot meinte den Höhenmesser).
    const msl = Number.isFinite(sample.altFt) ? `, Höhe ${Math.round(sample.altFt / 10) * 10} ft über dem Meer (MSL)` : '';
    const agl = Number.isFinite(sample.aglFt) ? `, etwa ${Math.max(100, Math.round(sample.aglFt / 100) * 100)} ft über Grund (AGL)` : '';
    const gs = Number.isFinite(sample.gsKts) ? `, ${Math.round(sample.gsKts)} Knoten über Grund` : '';
    return `Jetzt: Ihr seid in der Luft${msl}${agl}${gs}.`;
}

function createCompanionCore({pilotId, missionActive, now = Date.now, voice, currentPlan, play, report, toolbox, recall, streamSpeech, modelRouter, activity}) {
    if (typeof pilotId !== 'string' || !pilotId.trim() || typeof missionActive !== 'function'
        || typeof play !== 'function' || typeof voice?.fetchRemote !== 'function' || voice.provider !== 'gemini') {
        throw new TypeError('Invalid companion core dependencies');
    }
    // Schreibhilfe für die Spracherkennung: Name des Passagiers und Namen, die der Werkzeugkasten gerade kennt.
    function hintsFor() {
        let names = [];
        try { names = toolbox?.transcriptionNames?.() || []; } catch { names = []; }
        const list = [...new Set([profile?.name, ...names].filter(name => typeof name === 'string' && name.trim()))];
        return list.length ? 'Namen, die vorkommen koennen: ' + list.join(', ') : '';
    }
    let profile = null, sample = null, session = null, pending = null, muted = false, latest = -Infinity, trip = null;
    let turnNumber = 0, announcing = null, interrupted = null, lastTalk = -Infinity;
    let held = null; // höchstens ein wartender Beitrag {sessionId, input, capturedAt, at}, der neueste zählt
    // Vom Piloten unterbrochene Verkehrsmeldung: wird nachgeholt, solange die Uhrzeit-Angabe noch stimmt.
    const INTERRUPTED_TTL_MS = 20000;
    const dialog = createDialogState({now});
    const guard = createPaxGuard({now});
    const appliers = new Map(); // proposal id -> apply()
    const effectKeys = new Map(); // proposal id -> Wirkungsschlüssel des Werkzeugs (z. B. die Frequenz)
    const origins = new Map(); // proposal id -> Werkzeug, das den Vorschlag unter anderem Namen gestellt hat (proposal.as)
    const questions = new Map(); // proposal id -> feste Rückfrage (für „Vorschlag bleibt offen“, Umbauplan §23.5)

    const pcAudio = () => !voice.audioControl || voice.audioControl.snapshot().target?.deviceId === 'pc';
    const apiLine = /^(?:PAX_STT|PAX_TEXT|VOICE_MODEL_FALLBACK|VOICE_TTS_ATTEMPT|VOICE_TTS_READY|VOICE_TTS_ERROR)(?: [A-Za-z]+=[\w.:-]{0,80})*$/;
    function diagnostics(line) {
        try {
            if (typeof line !== 'string') return;
            if (line.startsWith('COMPANION_API ')) report?.(line);
            else if (apiLine.test(line)) report?.('COMPANION_API ' + line.replace(/ effectId=\S+/u, ''));
        } catch { /* Diagnostics cannot interrupt speech. */ }
    }

    function voiceFor(signal, current) {
        const shared = modelRouter?.();
        return createTrackerVoiceService({
            provider: voice.provider, apiKey: voice.apiKey, geminiPlan: currentPlan?.() ?? voice.geminiPlan,
            ...(shared ? {modelRouter: shared.withLog(diagnostics)} : {}),
            audioControl: voice.audioControl, audioCueDirectory: false, log: diagnostics,
            fetchRemote: async (url, options) => {
                if (!current()) throw Error('stale_turn');
                const controller = new AbortController();
                const abort = () => controller.abort();
                if (options.signal?.aborted) abort();
                signal.addEventListener('abort', abort, {once: true});
                options.signal?.addEventListener('abort', abort, {once: true});
                try { return await voice.fetchRemote(url, {...options, signal: controller.signal}); }
                finally {
                    signal.removeEventListener('abort', abort);
                    options.signal?.removeEventListener('abort', abort);
                }
            }
        });
    }

    // Ton erzeugen: gestreamt in Teilen (Umbauplan §18), sonst wie bisher am Stück.
    // Liefert {audio, rest}; rest ist ein Versprechen auf das nächste {audio, rest} oder null.
    // own: Kennungen der eigenen Teile, damit eine Bemerkung ihren eigenen Ton nicht für fremden hält.
    // mood: Stimmung ihrer eigenen Meldung; sonst gilt die, die gerade noch nachklingt.
    async function synthesize(service, text, signal, own, mood) {
        const fields = profiles.speechFields(profile, voice.provider);
        // Übelkeit hört man an der Stimme, nicht nur an den Worten (§23.13); ohne Stufe bleibt der Abruf unverändert.
        const stage = voiceStage();
        const style = stage ? nausea.ttsStyle(stage) : moods.ttsStyle(mood || voiceMood());
        if (typeof streamSpeech === 'function' && voice.apiKey) {
            const parts = streamSpeech({fetchRemote: voice.fetchRemote, apiKey: voice.apiKey, text, ...fields, ...(style ? {ttsStyle: style} : {}), signal, log: diagnostics});
            const wrap = item => {
                if (!item) return null;
                const id = 'companion:' + randomUUID();
                own?.add(id);
                return {audio: {effectId: id, body: item.body, contentType: 'audio/wav'}, rest: item.rest.then(wrap, () => null)};
            };
            const first = wrap(await parts.first);
            if (first) return {...first, effectId: ''};
            if (signal.aborted) return {audio: null, rest: Promise.resolve(null), effectId: ''};
        }
        const effectId = 'companion:' + randomUUID();
        own?.add(effectId);
        service.request({effectId, text, deferPlayback: true, ...fields, ...(stage ? {nauseaStage: stage} : style ? {ttsStyle: style} : {})});
        const ready = await service.wait(effectId);
        return {audio: ready?.status === 'ready' && service.getAudio(effectId), rest: Promise.resolve(null), effectId};
    }

    // Ersten Teil spielen; jeder weitere wird eingereiht, sobald er da ist, und läuft direkt danach.
    // Scheitert ein Teil, fallen die folgenden weg.
    // Kommt der nächste Teil nach dem Ende des vorigen nicht binnen REST_WAIT_MS (Stream hängt), endet die Antwort
    // dort, statt den Zug bis zum Ablauf zu blockieren (Umbauplan §23.8, Zug 63).
    // onHeard: Beginn des ersten Teils, also des gesprochenen Satzanfangs. onStarted: das Abspielgerät hat ihn abgeholt.
    // reply: Antwort auf den Piloten; sie darf am PC auch in der Wartezeit nach dem Funken spielen.
    async function playParts({audio, rest, reply = false}, signal, queued, onHeard, onStarted) {
        const later = new AbortController();
        const stop = () => later.abort();
        signal.addEventListener('abort', stop, {once: true});
        const timers = new Set();
        const stopped = new Promise(resolve => later.signal.addEventListener('abort', () => resolve(null), {once: true}));
        const late = previous => previous.then(() => new Promise(resolve => {
            const timer = setTimeout(() => { timers.delete(timer); resolve('late'); }, REST_WAIT_MS);
            timers.add(timer);
        }));
        const chain = async (promise, previous) => {
            const next = await Promise.race([promise, late(previous), stopped]);
            if (next === 'late') { try { report?.('COMPANION_API TTS_STREAM rest_late'); } catch { /* ignore */ } later.abort(); return true; }
            if (!next || later.signal.aborted) return true;
            const playing = play({...next.audio, reply}, later.signal, null);
            const following = chain(next.rest, playing);
            const ok = await playing;
            if (ok !== true) later.abort();
            return (await following) === true && ok === true;
        };
        try {
            let headDone;
            const headPlayed = new Promise(resolve => { headDone = resolve; });
            const tail = chain(rest, headPlayed);
            const head = await Promise.resolve(play({...audio, reply}, signal, queued, onHeard, onStarted)).finally(() => headDone());
            if (head !== true) { later.abort(); await tail; return head; }
            return await tail;
        } finally {
            for (const timer of timers) clearTimeout(timer);
            signal.removeEventListener('abort', stop);
        }
    }

    function voiceStage() { try { return toolbox?.voiceStage?.() || ''; } catch { return ''; } }

    function voiceMood() { try { return toolbox?.voiceMood?.() || ''; } catch { return ''; } }

    function blocked() {
        if (!profile) return 'disabled';
        if (missionActive() !== false) return 'mission';
        const settings = voice.audioControl?.snapshot().settings;
        if (settings?.enabled === false || settings?.paxEnabled === false) return 'audio_disabled';
        if (muted) return 'muted';
        if (!sample || sample.observedAt > now() || now() - sample.observedAt > maxGap) return 'no_flight';
        if (sample.simPaused || sample.slewActive) return 'paused';
        return '';
    }

    function dropProposals() {
        dialog.drop();
        appliers.clear();
        effectKeys.clear();
        origins.clear();
        questions.clear();
    }

    function end(reason) {
        // A short pause keeps the conversation; a mission, disabled profile or status loss clears it.
        const cleared = !['paused', 'muted', 'no_flight'].includes(reason);
        if (cleared) dialog.clear();
        // Eine dabei abgebrochene Bemerkung gehört nicht ins gerade geleerte Gespräch.
        if (cleared && announcing) announcing.forget = true;
        dropProposals();
        if (reason === 'mission' || reason === 'status_unavailable') { trip = null; toolbox?.reset?.(); }
        if (reason === 'mission') recall?.sessionEnd('mission');
        // Intercom ausgeschaltet: wie ein Sitzungsende (Umbauplan §23.6). Ohne Inhalt tut das nichts.
        if (reason === 'audio_disabled') { try { recall?.sessionEnd('intercom_off'); } catch { /* Gedächtnis darf nie stören. */ } }
        announcing?.abort();
        held = null;
        if (!session && !pending) return;
        session = null;
        const old = pending;
        pending = null;
        old?.abort();
    }

    function refresh() {
        let reason;
        try { reason = blocked(); } catch { reason = 'status_unavailable'; }
        if (sample && (sample.observedAt > now() || now() - sample.observedAt > maxGap)) sample = null;
        if (trip && !trip.bound) {
            if (now() >= trip.until) trip = null;
            else if (sample) trip.bound = true;
        }
        if (['mission', 'no_flight', 'status_unavailable'].includes(reason)) sample = null;
        if (reason) end(reason);
        else if (!session) session = randomUUID();
        return reason;
    }

    function state() {
        const reason = refresh();
        return {available: !reason, reason, busy: !!pending, sessionId: session};
    }

    function configure(owner, selection) {
        if (owner !== pilotId) return failure('wrong_pilot');
        if (selection?.schema !== 'ga.companion-selection.v1' || typeof selection.enabled !== 'boolean') return failure('invalid_selection');
        let next = null;
        try { if (selection.enabled) next = profiles.restore(selection.profile); }
        catch { return failure('invalid_profile'); }
        // „Empfindlicher Magen“ kommt neben dem Profil (§23.13); unbekannt heißt mittlerer Wert.
        const setStomach = () => { if (next) toolbox?.setStomach?.(selection.stomach); };
        // Anderer Reglerwert im selben Profil (Umbauplan §23.6): Werte übernehmen, Gespräch und Sitzung laufen weiter.
        if (next && profile && next.id === profile.id && JSON.stringify(next) !== JSON.stringify(profile)) {
            profile = next;
            recall?.setProfile(next);
            toolbox?.setProfile?.(next);
            setStomach();
            return {ok: true};
        }
        if (JSON.stringify(next) !== JSON.stringify(profile)) {
            trip = null;
            end();
            dialog.clear();
            toolbox?.reset?.();
            profile = next;
            recall?.setProfile(next, next ? 'profile' : 'off');
            toolbox?.setProfile?.(next);
            muted = false;
        }
        setStomach();
        return {ok: true};
    }

    function observe(input) {
        const at = input?.observedAt;
        if (Number.isFinite(at) && at < latest) return;
        if (Number.isFinite(at) && at <= now()) latest = at;
        if (input?.inMenuOrMap !== false || !Number.isFinite(at) || at > now() || now() - at > maxGap
            || typeof input.onGround !== 'boolean' || typeof input.simPaused !== 'boolean'
            || !Number.isFinite(input.lat) || Math.abs(input.lat) > 90 || !Number.isFinite(input.lon) || Math.abs(input.lon) > 180) {
            pause();
            return;
        }
        if (sample && at - sample.observedAt > maxGap) end('no_flight');
        sample = {observedAt: at, onGround: input.onGround, simPaused: input.simPaused, slewActive: input.slewActive === true,
            gsKts: Number.isFinite(input.gsKts) ? input.gsKts : null, aglFt: Number.isFinite(input.aglFt) ? input.aglFt : null,
            // Höhe wie der Pilot sie abliest (Höhenmesser); ohne die Variable die wahre Höhe (Umbauplan §23.8).
            altFt: Number.isFinite(input.indicatedAltFt) ? input.indicatedAltFt : Number.isFinite(input.altFt) ? input.altFt : null};
        refresh();
        try { recall?.observe(input); } catch { /* Gedächtnis darf die Telemetrie nie stören. */ }
        if (input.completedFlight || input.slewActive || input.freeFlightReset) dropProposals();
        if (input.completedFlight || input.slewActive || (input.freeFlightReset && trip?.airborne)) trip = null;
        if (trip && !input.onGround) trip.airborne = true;
        if (!toolbox?.observe) return;
        let event = null;
        // Eigeninitiative 0 (Umbauplan §23.2): nur selbst bestellte Erinnerungen und Verkehr, keine Zielfrage, kein Ausflugsvorschlag.
        const reserved = profile?.traits?.initiative === 0;
        try { event = toolbox.observe(input, {available: !blockedNow() && !!session, quiet: dialog.quiet(), open: !!dialog.pending(), reserved, silence}); }
        catch { event = null; }
        if (!event && interrupted && !pending && !announcing) {
            if (now() - interrupted.at <= INTERRUPTED_TTL_MS) event = interrupted.event;
            else interrupted = null;
        }
        // Ein gemeinsam geplanter Ausflug ist schon ein Ziel für heute: dann nicht nach dem Wohin fragen.
        if (event?.kind === 'destination' && trip) { toolbox?.done?.(event); event = null; }
        if (event) void announce(event);
    }
    function blockedNow() { try { return blocked(); } catch { return 'status_unavailable'; } }
    // Grund, warum eine eigene Bemerkung jetzt stören würde, sonst '' (Umbauplan §23.13). Unbekannt heißt still.
    // Erinnerungen und Verkehr fragen das nicht. own: die gerade laufende Bemerkung und ihre Tonteile.
    // afterTalkMs: Pause nach dem letzten Gespräch, für Landung, Übelkeit und Flugangst kürzer.
    function silence(own, afterTalkMs = limits.afterTalkMs) {
        const reason = blockedNow();
        if (reason) return reason;
        if (!session) return 'no_session';
        if (dialog.quiet()) return 'quiet';
        if (dialog.pending()) return 'open_question';
        if (pending || held) return 'talking';
        if (announcing && announcing !== own?.token) return 'announcing';
        if (interrupted && now() - interrupted.at <= INTERRUPTED_TTL_MS) return 'traffic_waiting';
        if (now() - lastTalk < afterTalkMs) return 'recent_talk';
        let status;
        try { status = activity?.snapshot(id => own?.ids.has(id) === true); } catch { status = null; }
        if (status?.recording === undefined || status.radioHold === undefined) return 'desktop_unknown';
        if (status.warning === undefined || status.audioBusy === undefined) return 'audio_unknown';
        return {recording: 'recording', radioHold: 'radio', warning: 'warning', audioBusy: 'audio_busy'}[
            ['recording', 'radioHold', 'warning', 'audioBusy'].find(key => status[key] !== false)] || '';
    }

    function pause() { sample = null; latest = Math.max(latest, now()); end('no_flight'); }
    function disconnect() {
        if (trip?.bound) trip = null;
        pause();
        // Sim-Ende: offene Ausflugsplanung abschließen (Briefing), dann das Gedächtnis.
        try { toolbox?.flush?.(); } catch { /* Ausflug darf nie stören. */ }
        try { recall?.sessionEnd('sim'); } catch { /* Gedächtnis darf nie stören. */ }
    }
    // Trackerende (Umbauplan §23.6): Ausflug abschließen, Gedächtnis sichern und den Rückblick anstoßen.
    async function close(reason = 'tracker') {
        try { toolbox?.flush?.(); } catch { /* Ausflug darf nie stören. */ }
        try { await recall?.close?.(reason); } catch { /* Gedächtnis darf nie stören. */ }
    }
    const unsaved = () => { try { return recall?.hasUnsaved?.() === true; } catch { return false; } };
    function mute(value, off = false) {
        if (off) {
            dialog.clear();
            // Companion ausgeschaltet: wie ein Sitzungsende (Umbauplan §23.6).
            try { recall?.sessionEnd('companion_off'); } catch { /* Gedächtnis darf nie stören. */ }
        }
        muted = value !== false;
        refresh();
    }
    function setTrip(value) {
        if (trip === value || (!trip && !value)) return;
        dropProposals();
        if (value && sample) { value.bound = true; value.airborne = !sample.onGround; }
        trip = value || null;
    }

    // ---- Werkzeuge des Zugs: Zustand des Dialogs plus optionaler Werkzeugkasten -------------
    function turnTools(effects, capturedAt) {
        const quiet = dialog.quiet();
        const open = dialog.pending();
        const ctx = {sample, trip, now, session};
        const external = [...(toolbox?.declarations?.(ctx) || []), ...(recall?.declarations?.() || [])];
        const recallNames = new Set((recall?.declarations?.() || []).map(d => d.name));
        const kinds = new Map(external.map(d => [d.name, d.kind]));
        const declarations = [
            ...(quiet ? [{name: 'wieder_reden', description: 'Der Pilot möchte, dass du wieder von dir aus erzählst.'}]
                : [{name: 'ruhe', description: 'Der Pilot möchte Ruhe: Du meldest dich zehn Minuten lang nicht von selbst, außer mit bestellten Erinnerungen. Auf direkte Fragen antwortest du weiter.'}]),
            ...(open ? [
                {name: 'bestaetigen', description: 'Der Pilot stimmt dem offenen Vorschlag zu.', parameters: idParam},
                {name: 'ablehnen', description: 'Der Pilot lehnt den offenen Vorschlag ab oder will ihn nicht mehr. Will er etwas anderes, nimm das passende Werkzeug neu.', parameters: idParam}
            ] : []),
            ...external.map(({name, description, parameters}) => ({name, description, ...(parameters ? {parameters} : {})}))
        ];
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
            if (name === 'ruhe' && !quiet) {
                effects.quiet = true;
                if (open && !effects.held) effects.held = open.id;
                return {response: {status: 'ok'}, final: true, speak: QUIET_SENTENCE};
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
                if (recallNames.has(taken.kind)) effects.memory = true;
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
            if (recallNames.has(name)) effects.memory = true;
            const outcome = recallNames.has(name) ? await recall.run({name, args}) : await toolbox.run({name, args}, ctx);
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
                appliers.clear();
                effectKeys.clear();
                origins.clear();
                const proposal = dialog.propose(as, args, outcome.proposal.label);
                appliers.set(proposal.id, outcome.proposal.apply);
                if (key) effectKeys.set(proposal.id, key);
                if (as !== name) origins.set(proposal.id, name);
                effects.proposal = proposal.id;
                effects.resolved = true;
                if (flightScoped(as) || flightScoped(name)) effects.flight = true;
                // Die Rückfrage kommt fest vom Werkzeug, nicht vom Modell: keine verfrühte Zusage, ein Abruf weniger.
                const question = typeof outcome.proposal.question === 'string' && outcome.proposal.question.trim()
                    ? outcome.proposal.question : `Soll ich das machen: ${proposal.label}?`;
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
                always: !response.fehler && outcome?.confirmAlways === true});
            return {response, final: outcome?.final === true,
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
                effects.executed.push(kind);
                effects.done.push({kind, args, key});
                if (flightScoped(kind)) effects.flight = true;
                effects.facts.push(fact(kind, raw, flightScoped(kind)));
                // Folgefrage des Werkzeugs (Ziel markiert → „Direct-To gleich dazu?“, User 17.12.2026): wird ein neuer
                // offener Vorschlag mit fester Rückfrage; erst ein weiteres Ja führt ihn aus.
                const {folgefrage: next, ...result} = raw && typeof raw === 'object' ? raw : {};
                if (next && typeof next.apply === 'function' && typeof next.name === 'string' && kinds.get(next.name) === 'act') {
                    appliers.clear();
                    effectKeys.clear();
                    origins.clear();
                    const proposal = dialog.propose(next.name, next.args || {}, next.label);
                    appliers.set(proposal.id, next.apply);
                    if (typeof next.key === 'string') effectKeys.set(proposal.id, `${next.name}:${next.key}`);
                    effects.proposal = proposal.id;
                    const question = [next.lead, next.question].filter(Boolean).join(' ');
                    if (next.question) questions.set(proposal.id, next.question);
                    return {response: {status: 'ausgeführt', ...result, folgefrage: {id: proposal.id, frage: question}}, final: true, speak: question};
                }
                return {response: {status: 'ausgeführt', ...result}, final: true};
            } catch {
                return {response: {fehler: 'konnte nicht ausgeführt werden'}, final: false};
            }
        }
        return {declarations: () => declarations, run};
    }

    const questionOf = proposal => questions.get(proposal.id) || `Soll ich das machen: ${proposal.label}?`;

    // Ergebnis eines ausgeführten Werkzeugs, knapp und ohne Hinweise ans Modell. flight: gilt nur für diesen Flug.
    function fact(name, raw, flight = false) {
        const out = {werkzeug: name, ...(flight ? {gilt: 'nur dieser Flug'} : {})};
        for (const [key, value] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
            if (['hinweis', 'folgefrage', 'tipp'].includes(key) || value == null) continue;
            out[key] = typeof value === 'string' ? value.slice(0, 120) : Array.isArray(value) ? value.slice(0, 6) : value;
        }
        return out;
    }
    function flightScoped(name) {
        try { return toolbox?.flightScoped?.(name) === true; } catch { return false; }
    }

    // ---- Eigeninitiative: der Pax meldet sich von selbst (Erinnerung fällig, Verkehr gesehen) ----
    const INITIATIVE = {
        reminder: {
            task: 'Der Pilot hatte dich gebeten, ihn jetzt zu erinnern. Erinnere ihn kurz und natürlich daran, als Daten:',
            fixed: facts => facts.hoehe_meldung || facts.tank_meldung || facts.wetter_meldung || `Du wolltest, dass ich dich erinnere: ${facts.worum}.`
        },
        destination: {
            task: 'Ihr seid am Anfang eures Fluges und es ist noch kein Ziel ausgemacht. Frag den Piloten kurz und natürlich, wohin es heute gehen soll. Schlag selbst noch nichts vor. Als Daten:',
            fixed: () => 'Sag mal, wohin soll es heute eigentlich gehen?'
        },
        // Flugbeginn ohne Ziel mit geplanten Ausflügen (Umbauplan §22.3): statt der Frage nach dem Wohin.
        trip_offer: {
            task: 'Ihr seid am Anfang eures Fluges und habt noch kein Ziel. Ihr hattet zusammen einen Ausflug geplant. Erinnere den Piloten kurz und natürlich daran, als Daten:',
            fixed: facts => `Wir hatten doch noch den Ausflug nach ${facts.nach} geplant.`
        },
        // Die Route auf der Karte führt nicht mehr zum heutigen Ausflug (App, anderes Gerät): einmal nachfragen.
        trip_route_changed: {
            task: 'Die Route auf der Karte führt nicht mehr zum Ziel eures heutigen Ausflugs. Frag kurz und natürlich nach, ob ihr doch nicht dorthin fliegt, als Daten:',
            fixed: facts => `Fliegen wir doch nicht nach ${facts.ausflug_nach}?`
        },
        // Sucher am Ziel eines Ausflugs, den ihr gerade plant (Umbauplan §22): einmal je Ausflug, feste Rückfrage danach.
        trip_idea: {
            task: 'Ihr plant gerade einen gemeinsamen Ausflug. Dir ist dabei ein Ort am Ziel eingefallen, den ihr dort besuchen könntet. Schlag ihn kurz und persönlich als Möglichkeit vor, als Daten:',
            fixed: facts => `Mir ist noch was eingefallen: In ${facts.ausflug_nach} gibt es ${facts.ort}.`
        },
        traffic: {
            task: 'Du siehst gerade draußen ein anderes Flugzeug. Sag es dem Piloten sofort, knapp mit Uhrzeit-Richtung und Höhe, als Daten:',
            fixed: facts => `Da ist Verkehr auf ${facts.uhr} Uhr, ${facts.hoehe}.`
        },
        // Übelkeit (Umbauplan §23.13, I2): Verschlechterung ab „deutlich“ oder Erholung, das legt der Code fest.
        nausea: {
            gentle: true,
            afterTalkMs: AFTER_TALK_MS,
            task: event => (event.change === 'better'
                ? 'Dir war vorhin vom Fliegen übel, das hat sich gelegt. Sag das dem Piloten von dir aus kurz.'
                : 'Dir ist vom Fliegen übel geworden. Sag das dem Piloten von dir aus kurz und ehrlich.')
                + ' Mach ihm keine Vorwürfe und sag ihm nicht, wie er fliegen soll. Dein Befinden, als Daten:',
            fixed: (facts, event) => event.change === 'better' ? 'Mir geht es übrigens wieder gut.'
                : event.rank >= nausea.STAGE_ORDER.indexOf('elend') ? 'Du, mir ist gerade richtig übel.' : 'Du, mir ist gerade ziemlich flau im Magen.'
        },
        // Gefühl beim Fliegen (Umbauplan §23.13, I3): Anlass, Stimmung und ob es eine Frage wird, legt der Code fest.
        fear: {
            gentle: true,
            afterTalkMs: AFTER_TALK_MS,
            task: moods.taskFor,
            fixed: (facts, event) => moods.fixedFor(event)
        },
        // Kommentar zur Landung, abgestuft nach Härte (Umbauplan §23.13): Stufe und Stimmung legt der Code fest.
        landing: {
            gentle: true,
            // Die Pause nach einem Gespräch hat der Baustein vor der Erzeugung geprüft; danach zählt nur noch, was gerade läuft.
            afterTalkMs: 0,
            task: moods.landingTask,
            fixed: (facts, event) => moods.landingFixed(event)
        },
        // Eigene Bemerkung im Reiseflug (Umbauplan §23.13): Anlass, Fakten und ob es eine Frage wird, legt der Code fest.
        // gentle: spricht nur, solange nichts stört, und bricht sonst ab, ohne es nachzuholen.
        remark: {
            gentle: true,
            task: event => event.memory ? memoryTask(event) : (event.question
                ? 'Dir fällt draußen etwas auf, das dich neugierig macht. Stell dem Piloten dazu von dir aus eine kurze, beiläufige Frage.'
                : 'Dir fällt draußen etwas auf. Sag dazu von dir aus etwas Kurzes, Beiläufiges, ohne den Piloten etwas zu fragen.')
                + ' Aussehen, Größe, Licht und Betrieb dort kennst du nicht. Du weißt darüber nur, was hier steht, als Daten:',
            fixed: (facts, event) => {
                if (event.memory) return event.question ? `Sag mal, ist das eigentlich noch offen, dass ${facts.eintrag}?` : `Ich musste gerade daran denken, dass ${facts.eintrag}.`;
                const change = facts.wetter || facts.landschaft || facts.grenze;
                return change ? `Du, ${change}.` : `Schau mal, ${facts.wo}: ${facts.name}.`;
            }
        }
    };
    // Gesprächsanfang aus dem Gedächtnis (Umbauplan §23.14): genau ein Eintrag aus früheren Treffen und sein Alter.
    function memoryTask(event) {
        return (event.question
            ? 'Dir fällt etwas ein, das bei einem früheren Treffen mit dem Piloten offen geblieben ist. Frag ihn von dir aus kurz und beiläufig, wie es damit steht.'
            : 'Dir fällt etwas aus einem früheren Treffen mit dem Piloten wieder ein. Erwähne es von dir aus kurz und beiläufig, ohne ihn etwas zu fragen.')
            + ' Im Eintrag bist du ich, der Pilot ist du. Du weißt darüber nur, was hier steht, als Daten:';
    }
    async function announce(event) {
        const kind = INITIATIVE[event?.kind];
        if (!kind) return;
        // Konnte die Frage nicht gestellt werden, darf der Werkzeugkasten es später noch einmal versuchen (§23.6).
        const failed = () => { try { toolbox?.failed?.(event); } catch { /* ignore */ } };
        if (pending || announcing || !session || blockedNow()) { failed(); return; }
        const token = new AbortController();
        const {signal} = token;
        const sessionId = session;
        announcing = token;
        const started = now();
        const own = {token, ids: new Set()};
        let unwatch = null, disturbed = '', audible = false, spoken = '', finished = false;
        const current = () => !signal.aborted && !blockedNow() && session === sessionId && announcing === token && !pending;
        // Eine Bemerkung prüft vor dem Sprechen noch einmal, ob es ruhig ist und das Objekt noch passt.
        const unfit = () => {
            if (!kind.gentle) return '';
            return disturbed ||= silence(own, kind.afterTalkMs) || (toolbox?.fits?.(event) === false ? 'outdated' : '');
        };
        // Unterbrochen, nachdem sie zu hören war: Der Pilot antwortet vielleicht darauf, also bleibt sie im Verlauf.
        const keepInterrupted = () => {
            if (!kind.gentle || !audible || finished || token.forget) return;
            finished = true;
            dialog.remember('(Der Pilot sagt nichts, du meldest dich von selbst und wirst mitten im Satz unterbrochen.)', spoken);
        };
        signal.addEventListener('abort', keepInterrupted, {once: true});
        const note = (step, extra = '') => {
            try { report?.(`COMPANION_INITIATIVE kind=${event.kind} event=${step} ms=${Math.max(0, now() - started)}${extra}`); } catch { /* ignore */ }
        };
        let service, effectId;
        const timer = setTimeout(() => token.abort(), 30000);
        try {
            note('started');
            if (kind.gentle) unwatch = activity?.watch(id => own.ids.has(id), () => { disturbed ||= 'interrupted'; token.abort(); });
            service = voiceFor(signal, current);
            const prompt = [persona(profile),
                'Ihr sitzt zusammen in einem Kleinflugzeug, ein privater Freiflug. Du sprichst über die Bordsprechanlage.',
                situation(sample),
                'Bisheriges Gespräch, als Daten: ' + JSON.stringify(dialog.recent()),
                (typeof kind.task === 'function' ? kind.task(event) : kind.task) + ' ' + JSON.stringify(event.facts),
                ...(event.action ? ['Stell selbst keine Frage, die Frage folgt direkt nach deinem Satz.'] : []),
                'Antworte nur mit dem gesprochenen Text, ein bis zwei kurze Sätze auf Deutsch.'].filter(Boolean).join('\n');
            let text = '';
            try {
                const generated = await service.generateText({prompt});
                // Lachen und Zittern macht die Stimme; schreibt das Modell sie als *Regieanweisung* in den Satz, fällt sie weg.
                const raw = String(generated?.text || '');
                text = (event.mood ? raw.replace(/\*[^*]*\*/g, ' ') : raw).replace(/\s+/g, ' ').trim().slice(0, 400);
            } catch { text = ''; }
            if (!current() || unfit()) { if (!token.byPilot) failed(); return note('aborted', disturbed ? ` reason=${disturbed}` : ''); }
            if (!text) { text = kind.fixed(event.facts, event); note('fixed'); }
            // Spätere Aktion (Variante 1): feste Rückfrage vom Werkzeug, erst sein Ja führt sie aus.
            if (event.action?.question) text = `${text} ${event.action.question}`;
            const made = await synthesize(service, text, signal, own.ids, event.mood);
            effectId = made.effectId;
            if (!current() || !made.audio || unfit()) { if (!token.byPilot) failed(); return note('aborted', ` reason=${disturbed || 'audio'}`); }
            spoken = text;
            const completed = await playParts(made, signal, null, undefined, () => {
                audible = true;
                try { toolbox?.heard?.(event); } catch { /* ignore */ }
            });
            if (completed !== true || signal.aborted) { if (!token.byPilot) failed(); return note('aborted', ` reason=${disturbed || 'playback'}`); }
            finished = true;
            if (interrupted?.event === event) interrupted = null;
            toolbox?.done?.(event);
            if (event.action && typeof event.action.apply === 'function') {
                appliers.clear();
                effectKeys.clear();
                origins.clear();
                const proposal = dialog.propose(event.action.name, event.action.args, event.action.label);
                appliers.set(proposal.id, event.action.apply);
                if (event.action.key) effectKeys.set(proposal.id, `${event.action.name}:${event.action.key}`);
                if (event.action.question) questions.set(proposal.id, event.action.question);
                dialog.arm(proposal.id);
                note('proposal');
            }
            dialog.remember('(Der Pilot sagt nichts, du meldest dich von selbst.)', text);
            note('completed');
        } catch {
            note('aborted', ' reason=error');
        } finally {
            clearTimeout(timer);
            unwatch?.();
            // Auch auf ihre eigenen Meldungen (etwa „Wohin?“) darf der Pilot in Ruhe antworten, bevor sie etwas bemerkt.
            if (event.kind !== 'remark') lastTalk = now();
            // Erinnerungen hält der Werkzeugkasten bis zur vollständigen Wiedergabe; Verkehr merkt sich der Kern.
            if (token.byPilot && event.kind === 'traffic' && interrupted?.event !== event) {
                interrupted = {event, at: now()};
                note('deferred');
            }
            if (announcing === token) announcing = null;
            token.abort();
            if (effectId) service?.cancel(effectId);
        }
    }

    function systemPrompt() {
        const open = dialog.pending();
        return [
            persona(profile),
            'Ihr sitzt zusammen in einem Kleinflugzeug, ein privater Freiflug. Der Pilot fliegt, du sprichst mit ihm über die Bordsprechanlage.',
            situation(sample),
            ...(trip ? ['Gemeinsam geplanter Ausflug, als Daten: ' + JSON.stringify({von: trip.from, nach: trip.to, ...(trip.reason ? {anlass: trip.reason} : {})})] : []),
            'Antworte natürlich, persönlich und kurz auf Deutsch, meist ein bis drei gesprochene Sätze, ohne Aufzählungen. Was du sagst, gibst du mit sprechen aus.',
            'Sage nur zu, was du mit einem Werkzeug wirklich auslöst. Frühere gemeinsame Erlebnisse kennst du nur, wenn sie dir vorliegen.',
            // Feldtest v725: Die Erkennung verhörte Namen, Maren korrigierte daraufhin den Piloten.
            'Was der Pilot sagt, kommt über eine Spracherkennung bei dir an und kann verhörte Namen enthalten; er hat sie richtig gesagt. Klingt ein Name wie einer, der gerade vorkommt, ist der gemeint: Nenn ihn richtig und sprich das Verhören nicht an.',
            ...(toolbox?.promptLines?.() || []),
            ...(recall?.promptLines?.() || []),
            ...(dialog.quiet() ? ['Der Pilot wollte Ruhe. Du meldest dich nicht von selbst, antwortest aber, wenn er dich anspricht.'] : []),
            ...(open ? [`Offener Vorschlag ${open.id}, du hast nachgefragt und wartest auf seine Antwort: ${open.label}.`] : [])
        ].filter(Boolean).join('\n');
    }

    // ---- Ein Gesprächszug ------------------------------------------------------------------
    async function ask(sessionId, input, onQueued, capturedAt) {
        const turn = ++turnNumber;
        const started = now();
        let stage = 'received';
        function trace(event, fields = '') {
            stage = event;
            try { report?.(`COMPANION_TURN turn=${turn} event=${event} ms=${Math.max(0, now() - started)} core=2${fields}`); }
            catch { /* Diagnostics cannot interrupt speech. */ }
        }
        let heardText;
        const withTranscript = result => (typeof heardText === 'string' ? {...result, transcript: heardText} : result);
        const fail = error => { trace('aborted', ` after=${stage} reason=${error}`); return withTranscript(failure(error)); };
        trace('received');
        lastTalk = now();
        const reason = refresh();
        if (reason || sessionId !== session) return fail(reason || 'stale_session');
        // Spricht der Pilot, während der Pax sich von selbst meldet, hat der Pilot Vorrang.
        if (announcing) { announcing.byPilot = true; announcing.abort(); }
        if (guard.silent(sessionId)) return fail('silent');
        const spoken = typeof input !== 'string';
        if (spoken) {
            const error = recordingError(input);
            if (error) return fail(error);
        }
        // Maren antwortet noch: Beitrag halten und danach beantworten statt verwerfen (§23.12).
        if (pending) {
            trace('waiting', held ? ' replaced=1' : '');
            held = {sessionId, input, capturedAt, at: Number.isFinite(capturedAt) ? capturedAt : started};
            return {ok: true, held: true};
        }
        const token = new AbortController();
        const {signal} = token;
        pending = token;
        const current = () => !signal.aborted && !refresh() && sessionId === session && pending === token;
        let expiry = setTimeout(() => token.abort(), speech.LATE_AFTER_MS);
        const watchdog = setInterval(() => { if (!current()) token.abort(); }, 500);
        const aborted = new Promise(resolve => signal.addEventListener('abort', () => resolve(null), {once: true}));
        const untilStopped = operation => Promise.race([operation, aborted]);
        const effects = {quiet: undefined, proposal: '', executed: [], done: [], resolved: false, looked: false, other: false,
            foreign: false, confirmed: '', held: '', calm: false, memory: false, facts: [], flight: false, notices: []};
        let service, effectId;
        try {
            service = voiceFor(signal, current);
            let text = input;
            if (spoken) {
                trace('transcribing');
                const heard = await untilStopped(service.transcribe({audio: input, language: 'de', hints: hintsFor()}));
                if (!current()) return fail('stale_turn');
                if (typeof heard?.text === 'string') heardText = heard.text;
                if (!heard?.ok) return fail(heard?.error || 'transcription_failed');
                text = heard.text;
            }
            const question = intent.cleanQuestion(text);
            if (!question) return fail('nothing_heard');
            if (guard.check(sessionId, question).verdict !== 'ok') return fail('guarded');
            trace('recognized', ` state=${dialog.state()}`);
            const history = dialog.recent();
            const tools = turnTools(effects, spoken ? capturedAt : capturedAt ?? started);
            const answer = await untilStopped(runTurn({fetchRemote: (url, options) => {
                if (!current()) throw Error('stale_turn');
                return voice.fetchRemote(url, options);
            }, apiKey: voice.apiKey, system: systemPrompt(), history, input: question, tools, signal, log: diagnostics, now}));
            if (!current()) return fail('stale_turn');
            let reply = answer?.ok ? answer.text : '';
            const route = answer?.ok ? 'tools' : 'plain';
            // Zusage, bei der der Pilot die verstandene Zahl hören muss (erinnern_tank, §23.15): Der feste Satz ersetzt die
            // Modellworte, wenn der Zug sonst nichts nachgesehen hat, sonst steht er davor.
            const promised = effects.notices.filter(row => !row.failed);
            if (reply && !answer?.confirmed && promised.some(row => row.always)) {
                const fixed = [...new Set(promised.map(row => row.text))].join(' ');
                const alone = answer.calls.every(call => call.outcome?.confirm || call.outcome?.response?.fehler);
                reply = (alone ? fixed : `${fixed} ${reply}`).slice(0, 900);
                trace('notice', ' kind=promise');
            }
            // Fehlgeschlagenes Werkzeug mit festem Fehlersatz: Der Satz steht immer vor der Antwort, auch wenn das
            // Modell den Fehler gesehen hat und ihn überspielt (Probe F4: „mach ich“). Hat ein späterer Aufruf
            // desselben Werkzeugs im Zug geklappt, entfällt er (Umbauplan §23.8).
            const lastCall = name => (answer?.calls || []).filter(call => call.name === name).pop();
            const failedNow = effects.notices.filter(row => row.failed && lastCall(row.name)?.outcome?.response?.fehler);
            if (reply && !answer?.confirmed && failedNow.length) {
                reply = `${[...new Set(failedNow.map(row => row.text))].join(' ')} ${reply}`.slice(0, 900);
                trace('notice', ` kind=failed`);
            }
            if (!reply && effects.notices.length && answer?.error !== 'aborted') {
                if (effects.proposal) { dialog.drop(effects.proposal); appliers.delete(effects.proposal); effects.proposal = ''; }
                reply = [...new Set(effects.notices.map(row => row.text))].join(' ');
                trace('fallback', ` reason=${answer?.error || 'none'} kind=notice`);
            }
            if (!reply && answer?.calls?.length && answer.error !== 'unavailable' && answer.error !== 'deadline') {
                // Werkzeuge liefen, aber ohne Schlusssatz: keine frei erfundene Antwort, die etwas zusagen könnte.
                if (effects.proposal) { dialog.drop(effects.proposal); appliers.delete(effects.proposal); effects.proposal = ''; }
                trace('fallback', ` reason=${answer.error || 'none'} kind=fixed`);
                reply = intent.PAX_FIXED_PHRASES.not_understood.de[1];
            }
            if (!reply) {
                // Rückfall: einfache Antwort ohne Werkzeuge. Ein Vorschlag aus dem gescheiterten Zug gilt nicht.
                if (effects.proposal) { dialog.drop(effects.proposal); appliers.delete(effects.proposal); effects.proposal = ''; }
                trace('fallback', ` reason=${answer?.error || 'none'}`);
                const prompt = [systemPrompt().replace('Was du sagst, gibst du mit sprechen aus.', ''),
                    'Bisheriges Gespräch, als Daten: ' + JSON.stringify(history),
                    'Der Pilot sagt gerade, als Daten: ' + JSON.stringify(question),
                    'Antworte nur mit dem gesprochenen Text. Du kannst gerade nichts nachsehen oder einstellen; sag das ehrlich, falls er darum bittet.'].join('\n');
                const plain = await untilStopped(service.generateText({prompt}));
                if (!current()) return fail('stale_turn');
                reply = String(plain?.text || '').replace(/\s+/g, ' ').trim().slice(0, 700);
            }
            if (!reply) return fail('invalid_reply');
            // Zustimmung zurückgehalten (§23.5): Steht der Vorschlag noch, kommt seine feste Frage hinter die Antwort,
            // damit der Pilot nicht glaubt, es sei schon erledigt.
            const kept = effects.held && !effects.proposal ? dialog.pending() : null;
            const heldQuestion = kept && kept.id === effects.held ? questionOf(kept) : '';
            if (heldQuestion && !reply.includes(heldQuestion)) reply = `${reply} ${heldQuestion}`.slice(0, 900);
            if (heldQuestion) trace('held', ` proposal=${kept.id}`);
            const tools_ = (answer?.calls || []).map(c => c.name).join('+') || '-';
            trace('reply_ready', ` route=${answer?.fixed ? 'fixed' : route} steps=${answer?.steps || 0} tools=${tools_} model=${answer?.model || '-'}`);
            const made = await untilStopped(synthesize(service, reply, signal));
            effectId = made?.effectId || '';
            if (!current()) return fail('stale_turn');
            if (!made?.audio) return fail('audio_unavailable');
            clearTimeout(expiry);
            expiry = setTimeout(() => token.abort(), 60000);
            const queued = () => {
                if (signal.aborted || stage !== 'audio_ready') return;
                trace('queued');
                onQueued?.(heardText);
            };
            trace('audio_ready');
            // Ruhe gilt, sobald der Pilot sie verlangt hat, auch wenn die Wiedergabe scheitert.
            if (effects.quiet !== undefined) dialog.setQuiet(effects.quiet);
            // Beginnt die Antwort mit der Rückfrage, war sie ab dem Beginn der Wiedergabe hörbar. Steht sie weiter hinten,
            // ist ihr Beginn nicht belegt; dann zählt erst das Ende der Wiedergabe.
            let heardFrom;
            const completed = await untilStopped(playParts({...made, reply: true}, signal, queued, at => { heardFrom = at; }));
            const askedAt = question => (question && Number.isFinite(heardFrom) && reply.startsWith(question.replace(/\s+/g, ' ').trim()) ? heardFrom : undefined);
            if (!current() || completed !== true) {
                if (effects.proposal) { dialog.drop(effects.proposal); appliers.delete(effects.proposal); }
                return fail(current() ? 'playback_failed' : 'stale_turn');
            }
            // Ein gestellter Vorschlag gilt für genau den nächsten Zug. Bleibt er dort unbeantwortet
            // (Themenwechsel, andere Antwort), verfällt er, damit ein späteres Ja ihn nicht auslöst.
            // Ausnahme: Ein reiner Nachschau-Zug (nur lesende Werkzeuge, etwa die Funkliste bei einer
            // Rückfrage zum Vorschlag) hält ihn offen; ausgeführt wird weiterhin nur über bestaetigen
            // (User 18.12.2026, Umbauplan §23.1, Live-Probe U).
            const stale = dialog.pending();
            const lookedOnly = (effects.looked || effects.calm) && !effects.other;
            if (stale && !effects.resolved && !lookedOnly) { dialog.drop(stale.id); appliers.delete(stale.id); }
            if (effects.proposal) dialog.arm(effects.proposal, askedAt(questions.get(effects.proposal)));
            else if (heldQuestion) dialog.extend(kept.id, askedAt(heldQuestion)); // Frage eben neu gestellt: die Frist läuft von vorn
            dialog.remember(question, reply);
            // Gedächtnis erst nach vollständig gehörter Antwort, still im Hintergrund.
            try { recall?.afterTurn(question, reply, effects.facts, {memory: effects.memory, flight: effects.flight}); } catch { /* Gedächtnis darf die Antwort nie stören. */ }
            trace('completed', ` state=${dialog.state()}${effects.executed.length ? ' executed=' + effects.executed.join('+') : ''}`);
            return withTranscript({ok: true});
        } catch {
            if (effects.proposal) { dialog.drop(effects.proposal); appliers.delete(effects.proposal); }
            return fail(signal.aborted ? 'stale_turn' : 'companion_unavailable');
        } finally {
            clearTimeout(expiry);
            clearInterval(watchdog);
            const mine = pending === token;
            if (mine) pending = null;
            lastTalk = now();
            token.abort();
            if (effectId) service?.cancel(effectId);
            if (mine) answerHeld();
        }
    }

    // Wartenden Beitrag beantworten. Sitzung, Mission und Profil prüft ask selbst; end() verwirft ihn schon vorher.
    function answerHeld() {
        const next = held;
        held = null;
        if (!next) return;
        if (now() - next.at > HELD_MAX_MS) { try { report?.('COMPANION_TURN event=waiting_dropped reason=old core=2'); } catch { /* ignore */ } return; }
        void ask(next.sessionId, next.input, undefined, next.capturedAt);
    }

    return Object.freeze({configure, observe, pause, disconnect, mute, state, ask, setTrip, close, unsaved, removeIdea() {},
        activeTrip: () => trip, dialogState: () => dialog.state()});
}

module.exports = {createCompanionCore, persona, situation, QUIET_SENTENCE};
