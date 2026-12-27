'use strict';
// Gespräch mit dem Fluglehrer (docs/Training Fluglehrer Plan.md §4/§5): Lagebild und Sprachbefehle für den Antwortzug
// (tracker-mission-pax-turn.js). Gerechnet wird nur aus dem Messzustand der Übungen; hier entsteht keine eigene Bewertung.
// - Jeder Befehl geht denselben Weg wie der Knopf (submitTrustedIntent). Der Missionsprozess prüft und kann ablehnen.
// - Zugesagt wird nur ein bestätigtes Ergebnis, sonst der wahre Grund. Der Satz ist fest und die einzige Ansage dazu:
//   payload.spoken schaltet die eigene Ansage der Mission für diesen Befehl ab.
// - Training beenden fragt erst nach (kind act, tracker-companion-proposals.js).

const core = require('../mission-training-core.js').create({}, {now: () => 0});
const coaching = require('./tracker-mission-training-coaching');
const {S} = require('./tracker-companion-tool-base');

const finite = Number.isFinite;
const ATTEMPTS = 6, WAIT_MS = 600, SETTLE_MS = 4500;
const COMMANDS = {uebung_starten: 'training_ready', uebung_abbrechen: 'training_abort', uebung_neu_starten: 'training_abort',
    uebung_wiederholen: 'training_repeat_exercise', uebung_waehlen: 'training_choose_exercise', zusatzuebung: 'training_extra', anweisung_wiederholen: 'training_repeat_instruction', training_beenden: 'training_end'};
const TOOLS = [
    {name: 'uebung_starten', description: 'Startet die angesagte Übung. Einziger Weg dafür; nur wenn der Pilot sagt, dass es jetzt losgehen soll oder er bereit ist.'},
    {name: 'uebung_abbrechen', description: 'Bricht die laufende Übung oder die angesetzte Wiederholung ab. Das Training selbst geht weiter.'},
    {name: 'uebung_neu_starten', description: 'Verwirft den laufenden Versuch und setzt dieselbe Übung neu an.'},
    {name: 'uebung_wiederholen', description: 'Setzt eine schon geflogene Übung noch einmal an.',
        parameters: S({nummer: {type: 'integer', description: 'Nummer der Übung aus der Liste im Trainingsstand; ohne Angabe die zuletzt geflogene'}})},
    {name: 'uebung_waehlen', description: 'Setzt als Nächstes die Übung an, die der Pilot sich aussucht, statt der bisher vorgesehenen. Einziger Weg dafür.',
        parameters: S({nummer: {type: 'integer', description: 'Nummer der Übung aus der Liste im Trainingsstand'}}, ['nummer'])},
    {name: 'zusatzuebung', description: 'Setzt eine freiwillige zusätzliche Übung an, die noch nicht geflogen ist.'},
    {name: 'anweisung_wiederholen', description: 'Wiederholt deine letzte Anweisung zur Übung wortgetreu. Nur wenn er sie noch einmal hören will; Fragen dazu beantwortest du selbst.'},
    {name: 'training_beenden', description: 'Beendet das ganze Training für diesen Flug: danach keine Übungen und Ansagen mehr. Nur wenn der Pilot das Training beenden will; vom Rückflug oder einer Pause zu reden reicht nicht.'}
];
const KIND = name => (COMMANDS[name] ? name === 'training_beenden' ? 'act' : 'direct' : '');

const TURNS = ['turn_180', 'constant_bank_360'];
const NAMES = {
    de: {turn_180: 'Kursumkehr', constant_bank_360: 'Vollkreis', altitude_step_hold: 'Höhenwechsel mit Halten', stall_recovery: 'Strömungsabriss mit Abfangen'},
    en: {turn_180: 'course reversal', constant_bank_360: 'full circle', altitude_step_hold: 'altitude change', stall_recovery: 'stall recovery'}
};
const GRADES = {good: 'gut', average: 'durchschnittlich', poor: 'schlecht'};
const PHASES = {entry: 'Kurve einleiten', turning: 'Kurve fliegen', rollout: 'Ausleiten', hold_initial: 'Ausgangslage halten', altitude_change: 'Höhenwechsel',
    hold_final: 'Neue Höhe halten', stabilize: 'Ausgangslage stabilisieren', approach: 'langsamer werden und Höhe halten', hold_to_break: 'auf das Abkippen warten', recovery: 'Abfangen'};

const SAY = {
    de: {
        question: 'Soll ich das Training für diesen Flug beenden?', label: 'Training für diesen Flug beenden',
        ground: 'Das geht erst im Flug.', over: 'Das Training ist für diesen Flug beendet.',
        data: 'Mir fehlen gerade aktuelle Flugdaten. Bitte kurz warten.', running: 'Du bist schon mitten in der Übung.', flying: 'Du fliegst gerade noch eine Übung.',
        nothing: 'Gerade läuft keine Übung.', done: 'Die geplanten Übungen sind geflogen. Sag mir, welche du noch einmal fliegen willst.',
        soon: 'Ich sage dir die Übung gleich erst an.', distance: (need, now) => `Dafür sind wir noch zu nah am Startplatz: ${now} von ${need} Meilen.`,
        height: (need, now) => `Dafür brauchst du mehr Höhe: mindestens ${need} Fuß über Grund, jetzt sind es ${now}.`,
        bank: 'Nimm zuerst die Flügel waagerecht.', climb: 'Halte zuerst deine Höhe, du steigst oder sinkst noch.', steady: 'Halte die Lage noch ein paar Sekunden ruhig, dann kannst du starten.',
        unflown: 'Diese Übung hast du heute noch nicht geflogen.', none: 'Du hast heute noch keine Übung geflogen, die wir wiederholen können.',
        planned: 'Eine Wiederholung ist schon angesetzt.', lined: 'Die Übung ist schon als Nächstes dran.', unknown: 'Diese Übung gehört heute nicht zum Training.', noExtra: 'Es gibt gerade keine Zusatzübung.', failed: 'Das hat gerade nicht geklappt. Nimm bitte den Knopf im Banner.'
    },
    en: {
        question: 'Shall I end the training for this flight?', label: 'end the training for this flight',
        ground: 'We can only do that in flight.', over: 'The training is over for this flight.',
        data: 'I am missing current flight data. Give it a moment, please.', running: 'You are already in the middle of the exercise.', flying: 'You are still flying an exercise.',
        nothing: 'There is no exercise running.', done: 'The planned exercises are done. Tell me which one you want to fly again.',
        soon: 'I will brief you on the exercise first.', distance: (need, now) => `We are still too close to the departure field for that: ${now} of ${need} miles.`,
        height: (need, now) => `You need more height for that: at least ${need} feet above ground, now it is ${now}.`,
        bank: 'Level the wings first.', climb: 'Hold your altitude first, you are still climbing or descending.', steady: 'Hold it steady for a few more seconds, then you can start.',
        unflown: 'You have not flown that exercise today.', none: 'You have not flown an exercise yet that we could repeat.',
        planned: 'A repeat is already lined up.', lined: 'That exercise is already up next.', unknown: 'That exercise is not part of today\'s training.', noExtra: 'There is no extra exercise right now.', failed: 'That did not work just now. Please use the button in the banner.'
    }
};
// Deutsch kommt der bestätigte Satz aus der Mission, Englisch von hier.
const DONE_EN = {
    training_ready: ex => (ex?.type === 'altitude_step_hold' ? 'Good, now hold heading and altitude.' : ex?.type === 'stall_recovery' ? 'Good, now settle into the starting position.'
        : `Good, now begin the ${NAMES.en[ex?.type] || 'turn'}${ex?.direction === 'left' ? ' to the left' : ex?.direction === 'right' ? ' to the right' : ''}. Watch your altitude.`),
    training_abort: () => 'Exercise aborted. Go back to steady flight. I will brief it again in a moment.',
    training_repeat_exercise: () => 'All right, that exercise once more. The best attempt counts.',
    training_choose_exercise: () => 'All right, we will do that one.',
    training_extra: () => 'All right, one more exercise. I will brief you in a moment.',
    training_repeat_instruction: ex => `Next up is the ${NAMES.en[ex?.type] || 'exercise'}. Settle into steady flight and tell me when you are ready, or start it from the banner.`,
    training_end: () => 'All right, we end the training.'
};
const say = language => SAY[language === 'en' ? 'en' : 'de'];

/** Trainingszustand aus dem Missionsstand, ohne ihn zu verändern; null ohne Training. plan: Übungen der Mission vor dem ersten Messwert. */
function read(state, plan = null) {
    const training = state?.trainingTask?.state || state?.poiTask?.trainingState;
    const raw = training?.checkpoint?.procedureState?.activeState;
    if (!raw?.recipe?.exercises?.length) {
        if (!plan?.exercises?.length) return null;
        const exercises = plan.exercises.map(item => core.normalizeExercise(item));
        return {planned: true, s: {requiredCount: plan.requiredCount || exercises.length}, c: {}, ex: exercises[0], exercises, sample: {onGround: true}, grades: [],
            repeatable: [], selectable: [], live: true, ended: false, active: null, ready: false, suspended: false};
    }
    const copy = JSON.parse(JSON.stringify({checkpoint: {procedureState: {activeState: raw}}, coaching: training.coaching || null}));
    const s = copy.checkpoint.procedureState.activeState, c = coaching.init(copy);
    const recipe = {trainingRecipe: s.recipe, missionMode: state.trainingTask ? 'APT' : 'POI'};
    const exercises = s.recipe.exercises.map(item => core.normalizeExercise(item));
    const over = s.requiredComplete && !s.optionalRequested && !s.active && !s.repeat;
    const ex = s.ended || over ? null : exercises[s.activeIndex] || null;
    const sample = c.sample || {};
    return {s, c, ex, exercises, recipe, sample, copy, ended: s.ended === true, active: s.active || null, grades: training.progress?.exercises || s.exercises,
        repeatable: training.progress?.repeatable || [], selectable: training.progress?.selectable || [], extra: training.progress?.optionalAvailable === true,
        announced: !!ex && (!!s.active || c.reference?.exerciseId === ex.id),
        suspended: c.suspended === true || (state.trainingTask ? state.trainingTask.suspended === true : (state.poiTask?.suspendedAt ?? null) !== null),
        ready: !!ex && !s.active && s.startAvailable === true && c.suspended !== true,
        live: state.flags?.active === true && !state.flags?.closingPending && !state.flags?.farewellStarted};
}

/** Was zum Start der angesetzten Übung fehlt: [{key, args}], leer heißt startbereit oder gleich so weit. */
function missing(t) {
    const list = [], {s, sample, ex, recipe, copy} = t;
    if (!ex || s.active) return list;
    if (sample.onGround === true) return [{key: 'ground'}];
    if (t.suspended) return [{key: 'data'}];
    const need = coaching.departureMinimum(recipe);
    if (!s.departureGatePassed && finite(sample.departureDistanceNm) && sample.departureDistanceNm < need)
        list.push({key: 'distance', args: [Math.round(need * 10) / 10, Math.round(sample.departureDistanceNm * 10) / 10]});
    const agl = coaching.altitudeGateMinimum(recipe, copy, ex);
    if (finite(sample.aglFt) && sample.aglFt < agl) list.push({key: 'height', args: [Math.round(agl), Math.floor(sample.aglFt)]});
    if (list.length) return list;
    if (!t.announced) return [{key: 'soon'}];
    if (finite(sample.bankDeg) && Math.abs(sample.bankDeg) > Number(ex.maxBankDeg || 8)) list.push({key: 'bank'});
    if (finite(sample.vsFpm) && Math.abs(sample.vsFpm) > 350) list.push({key: 'climb'});
    if (!list.length && !s.startAvailable) list.push({key: 'steady'});
    return list;
}

const feet = value => `${Math.round(value)} Fuß`;
const degrees = value => `${String(Math.round((value + 360) % 360) % 360).padStart(3, '0')} Grad`;
const seconds = value => `${Math.max(0, Math.ceil(value))} Sekunden`;
const side = value => (value === 'left' || value === -1 ? ' nach links' : value === 'right' || value === 1 ? ' nach rechts' : '');

function targets(t) {
    const {ex, active: a, c} = t, reference = a ? {altFt: a.startAltFt, headingDeg: a.startHeadingDeg} : c.reference;
    const known = t.announced && reference && finite(reference.altFt) && finite(reference.headingDeg);
    const start = known ? `Ausgangshöhe ${feet(reference.altFt)}, Ausgangskurs ${degrees(reference.headingDeg)}` : 'Ausgangshöhe und Ausgangskurs legt der Pilot beim Start fest';
    if (TURNS.includes(ex.type)) {
        const total = ex.type === 'turn_180' ? 180 : 360, target = finite(a?.targetHeadingDeg) ? a.targetHeadingDeg : known ? reference.headingDeg + total : null;
        return `${start}; ${total} Grad Kurve${side(a?.direction) || side(ex.direction) || ', Richtung frei'} mit ${ex.targetBankDeg} Grad Querneigung, dabei die Höhe halten (${known ? `Zielhöhe also ${feet(reference.altFt)}, ` : ''}Toleranz ${ex.maxAltitudeDeltaFt || 50} Fuß)${target === null ? '' : `, ausleiten auf Kurs ${degrees(target)}`}`;
    }
    if (ex.type === 'altitude_step_hold') {
        const down = ex.direction === 'descent', step = Number(ex.altitudeStepFt || 500);
        const target = finite(a?.targetAltFt) ? a.targetAltFt : known ? reference.altFt + (down ? -step : step) : null;
        return `${start}; erst ${ex.holdSec} Sekunden halten, dann ${feet(step)} ${down ? 'sinken' : 'steigen'}${target === null ? '' : ` auf die Zielhöhe ${feet(target)}`}, dort ${ex.holdSec} Sekunden halten (Toleranz ${ex.maxAltitudeDeltaFt || 50} Fuß), Kurs durchgehend halten`;
    }
    return `${start}; ohne Höhenverlust langsamer werden bis zum Abkippen, dann Anstellwinkel verringern und abfangen; höchstens ${ex.maxBankBeforeBreakDeg} Grad Querneigung`;
}
function remaining(t) {
    const {ex, active: a, sample, c} = t;
    if (!a) return '';
    if (TURNS.includes(ex.type)) {
        const total = ex.type === 'turn_180' ? 180 : 360;
        return a.phase === 'rollout' ? 'Kurve ist gedreht, jetzt ausleiten und stabil halten' : `${Math.max(0, Math.round(a.progressDeg || 0))} von ${total} Grad gedreht`;
    }
    if (ex.type !== 'altitude_step_hold') return '';
    if (a.phase === 'altitude_change') return finite(sample.altFt) ? `noch ${feet(Math.abs(a.targetAltFt - sample.altFt))} bis zur Zielhöhe` : '';
    return `noch ${seconds(ex.holdSec - (c.holdMs || 0) / 1000)} halten${a.phase === 'hold_initial' ? ', danach der Höhenwechsel' : ''}`;
}

/** Lagebild für den Auftrag des Fluglehrers, Zeilen auf Deutsch; [] ohne Training. */
function situationLines(t, now = 0) {
    if (!t) return [];
    const {s, ex, active, sample, c} = t, lines = ['TRAININGSSTAND (gemessen, gilt jetzt und zusätzlich zur Lage; Zahlen daraus nennst du, wenn er danach fragt):'];
    const nameOf = item => NAMES.de[item.type] + (item.type === 'altitude_step_hold' ? (item.direction === 'descent' ? ' im Sinken' : ' im Steigen') : side(item.direction));
    lines.push(`Übungen (${s.requiredCount === 1 ? 'eine ist' : `${s.requiredCount} sind`} für heute vorgesehen, welche, entscheidet der Pilot; alles darüber ist freiwillig): ${t.exercises.map((item, index) => {
        const row = t.grades[index] || {}, grade = GRADES[row.grade];
        return `${index + 1}. ${nameOf(item)}: ${grade ? `geflogen, Note ${grade}` : row.status === 'complete' ? 'geflogen' : t.ended ? 'nicht geflogen' : s.requiredComplete ? 'freiwillig' : 'offen'}`;
    }).join('; ')}.`);
    if (!t.planned && !t.ended) {
        const {SUBJECTS} = require('./tracker-mission-training-speech'), last = c.suggestion?.last || {};
        const before = t.exercises.map((item, index) => (last[item.id] ? `${index + 1}. ${GRADES[last[item.id].grade] ? `Note ${GRADES[last[item.id].grade]}` : 'nicht geschafft'}${last[item.id].grade !== 'good' && SUBJECTS[last[item.id].reason] ? `, schwach war ${SUBJECTS[last[item.id].reason]}` : ''}` : '')).filter(Boolean);
        if (before.length) lines.push(`Aus dem letzten Training davor: ${before.join('; ')}. Danach richtet sich dein Vorschlag, die schwächste zuerst.`);
        lines.push('Wünscht er sich eine andere Übung aus der Liste, setzt nur uebung_waehlen sie an. Übungen, die nicht in der Liste stehen, kannst du heute nicht auswerten.');
    }
    if (t.planned) lines.push('Das Training hat noch nicht begonnen. Übungen gibt es erst im Flug, wenn ihr weit genug vom Startplatz weg und hoch genug seid; dann sagst du die erste an.');
    else if (t.ended) lines.push('Der Pilot hat das Training für diesen Flug beendet. Es gibt keine Übungen mehr, auch keine Wiederholung; die Noten bleiben, der Auftrag gilt als erfüllt.');
    else if (!ex) lines.push(`Die geplanten Übungen sind geflogen, gerade läuft keine. Möglich: Rückflug${t.repeatable.length ? ', geflogene Übung wiederholen' : ''}${t.extra ? ', Zusatzübung' : ''}, Training beenden.`);
    else if (active) {
        lines.push(`Läuft gerade: ${nameOf(ex)}, Abschnitt „${PHASES[active.phase] || active.phase}“. ${[targets(t), remaining(t)].filter(Boolean).join('. ')}.`);
    } else {
        lines.push(`${t.announced ? s.repeat ? 'Wiederholung angesagt' : 'Angesagt' : 'Kommt als Nächstes'}, noch nicht gestartet: ${nameOf(ex)}. ${t.announced ? 'Vorläufige Werte, erst der Start legt sie fest: ' : ''}${targets(t)}.`);
        const words = SAY.de, open = missing(t).map(item => (typeof words[item.key] === 'function' ? words[item.key](...item.args) : words[item.key]));
        lines.push(open.length ? `Zum Start fehlt: ${open.join(' ')}` : 'Startbereit: Der Pilot startet, indem er es dir sagt oder den Knopf im Banner drückt.');
    }
    const values = t.planned ? [] : [[sample.altFt, () => `Höhe ${feet(sample.altFt)}`], [sample.aglFt, () => `über Grund ${feet(sample.aglFt)}`], [sample.hdg, () => `Kurs ${degrees(sample.hdg)}`],
        [sample.bankDeg, () => (Math.abs(sample.bankDeg) < 2 ? 'Flügel waagerecht' : `Querneigung ${Math.abs(Math.round(sample.bankDeg))} Grad ${sample.bankDeg > 0 ? 'links' : 'rechts'}`)],
        [sample.vsFpm, () => (Math.abs(sample.vsFpm) < 100 ? 'Höhe gleichbleibend' : `${sample.vsFpm > 0 ? 'steigt' : 'sinkt'} mit ${Math.abs(Math.round(sample.vsFpm / 10) * 10)} Fuß pro Minute`)],
        [sample.iasKts, () => `Fahrt ${Math.round(sample.iasKts)} Knoten`]].filter(([value]) => finite(value)).map(([, text]) => text());
    if (values.length) lines.push(`Aktuelle Werte${t.suspended ? ' (Messung unterbrochen, letzter Stand)' : ''}: ${values.join(', ')}.`);
    if (c.carb?.said) lines.push(`Vergaservereisung: Du hast ihn daran erinnert, weil ${{precipitation: 'es regnet oder schneit', cloud: 'ihr in Wolken seid', humid: 'die Luft feucht ist'}[c.carb.cause] || 'das Wetter danach ist'} und die Temperatur dafür passt. ${c.carb.heat === 'heat'
        ? 'Das Flugzeug hat eine Vergaservorwärmung.' : 'Ob das Flugzeug eine Vergaservorwärmung hat, weißt du nicht; das sagt er dir. Einspritzmotoren brauchen keine.'} Wann und wie lange er sie zieht, steht im Flughandbuch.`);
    const recent = (c.history || []).slice(-4).filter(item => item?.text);
    if (recent.length) lines.push(`Deine letzten Ansagen, neueste zuletzt: ${recent.map(item => {
        const age = Math.max(0, Math.round((now - item.at) / 1000));
        return `${finite(item.at) && now ? `vor ${age < 90 ? `${age} Sekunden` : `${Math.round(age / 60)} Minuten`} ` : ''}„${String(item.text).slice(0, 220)}“`;
    }).join('; ')}. Fragt er kurz nach, meint er meist die neueste.`);
    return lines;
}

/** Warum der Befehl jetzt nicht geht: Schlüssel aus SAY mit Werten, '' = nichts dagegen. */
function refusal(t, name) {
    if (!t?.live) return {key: 'ground'};
    if (t.ended) return {key: 'over'};
    if (name === 'anweisung_wiederholen') return null;
    if (t.sample.onGround === true) return {key: 'ground'};
    if (name === 'training_beenden') return null;
    if (t.suspended) return {key: 'data'};
    if (name === 'uebung_starten') return t.active ? {key: 'running'} : !t.ex ? {key: 'done'} : missing(t)[0] || null;
    if (name === 'uebung_abbrechen' || name === 'uebung_neu_starten') return t.active || t.s.repeat ? null : {key: 'nothing'};
    if (t.active) return {key: 'flying'};
    if (name === 'uebung_wiederholen') return t.s.repeat ? {key: 'planned'} : t.repeatable.length ? null : {key: 'none'};
    if (name === 'uebung_waehlen') return t.selectable.length ? null : {key: 'noExtra'};
    if (name === 'zusatzuebung') return t.extra ? null : {key: 'noExtra'};
    return null;
}

/**
 * Führt einen Trainingsbefehl aus. read(): frischer Trainingszustand; submit({intent, payload, suffix}): Weg des Knopfs,
 * liefert das Ergebnis der Mission samt training {ok, reason, text}. Antwort: {response, final, speak} für den Antwortzug.
 */
async function perform(name, args, {read, submit, language = 'de', isCurrent = () => true, wait = ms => new Promise(resolve => setTimeout(resolve, ms)), waitMs = WAIT_MS}) {
    const words = say(language);
    const refuse = (key, text) => ({ok: false, response: {fehler: key}, final: true, speak: text, failSpeak: text});
    const phrase = item => (typeof words[item.key] === 'function' ? words[item.key](...item.args) : words[item.key]);
    const payload = {spoken: true, ...(name === 'uebung_neu_starten' ? {restart: true} : {})};
    let t = read(), settled = 0;
    if (name === 'uebung_waehlen') {
        const wanted = t?.exercises[Number(args?.nummer) - 1], block = refusal(t, t?.selectable.length ? name : 'uebung_wiederholen');
        if (block && !['none', 'planned'].includes(block.key)) return refuse(block.key, phrase(block));
        if (!wanted) return refuse('unknown', words.unknown);
        // Schon geflogen: Wählen heißt dann noch einmal fliegen.
        if (t.repeatable.some(item => item.id === wanted.id)) name = 'uebung_wiederholen';
        else if (!t.selectable.some(item => item.id === wanted.id)) return wanted.id === t.ex?.id ? refuse('lined', words.lined) : refuse('failed', words.failed);
        else payload.exerciseId = wanted.id;
    }
    if (name === 'uebung_wiederholen' && Number(args?.nummer) > 0) {
        const wanted = t?.exercises[Number(args.nummer) - 1];
        // Eine andere Wiederholung ist angesetzt: auf die gewünschte Übung umstellen.
        if (wanted && t.s.repeat && !t.active && t.selectable.some(item => item.id === wanted.id) && t.grades.find(item => item.id === wanted.id)?.status === 'complete') name = 'uebung_waehlen';
        else if (!wanted || !t.repeatable.some(item => item.id === wanted.id)) { const block = refusal(t, name); return block ? refuse(block.key, phrase(block)) : refuse('unflown', words.unflown); }
        payload.exerciseId = wanted.id;
    }
    const intent = COMMANDS[name];
    let result = null;
    for (let attempt = 0; attempt < ATTEMPTS;) {
        if (!isCurrent()) return {ok: false, response: {fehler: 'Mission beendet'}};
        t = read();
        const block = refusal(t, name);
        // Lage stimmt schon, nur die drei ruhigen Sekunden laufen noch: kurz warten statt ablehnen.
        if (block?.key === 'steady' && settled * waitMs < SETTLE_MS) { settled++; await wait(waitMs); continue; }
        if (block) return refuse(block.key, phrase(block));
        const ex = t.ex;
        try { result = await submit({intent, payload, suffix: String(attempt)}); } catch { result = null; }
        if (result?.ok) {
            const outcome = result.training || {ok: true, text: ''};
            if (outcome.ok === false) {
                const why = refusal(read(), name);
                return refuse(outcome.reason || 'refused', why ? phrase(why) : language !== 'en' && outcome.text ? outcome.text : outcome.reason === 'not_stable' ? words.steady : words.failed);
            }
            const text = language === 'en' ? DONE_EN[intent](ex) : outcome.text;
            return {ok: true, response: {status: 'ausgeführt'}, final: true, speak: text || (language === 'en' ? 'Done.' : 'Erledigt.')};
        }
        // Der Missionsstand war gerade in Bewegung oder eine Ansage noch offen: mit frischem Stand noch einmal.
        if (!['mission_revision_conflict', 'mission_intent_not_allowed_in_state'].includes(result?.error)) break;
        attempt++;
        await wait(waitMs);
    }
    if (result?.error === 'training_suspended') return refuse('data', words.data);
    return refuse(String(result?.error || 'failed').slice(0, 60), words.failed);
}

/** Beenden fragt erst nach; ausgeführt wird nur über bestaetigen. */
function endProposal(options) {
    const words = say(options.language), t = options.read(), block = refusal(t, 'training_beenden');
    if (block) return {response: {fehler: words[block.key]}, final: false};
    return {proposal: {label: words.label, key: 'end', question: words.question, apply: async () => {
        const done = await perform('training_beenden', {}, options);
        return done.ok ? {speak: done.speak} : {refused: done.response.fehler, speak: done.speak};
    }}};
}

module.exports = {TOOLS, KIND, COMMANDS, read, missing, refusal, situationLines, perform, endProposal, say};
