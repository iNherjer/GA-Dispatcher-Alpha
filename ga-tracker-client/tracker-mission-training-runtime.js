'use strict';

const original = require('../mission-training-core.js');
const adapter = require('./tracker-mission-training-task.js').createAdapter();
const voice = require('./tracker-mission-training-voice.js');
const flight = require('../mission-training-flight-core.js');
const coaching = require('./tracker-mission-training-coaching.js');
const speech = require('./tracker-mission-training-speech.js');
const recorder = require('./tracker-mission-training-recorder.js');
const history = require('./tracker-mission-training-history.js');
const remarks = require('./tracker-mission-training-remarks.js');
const phrases = require('./tracker-mission-training-phrases.js');
const geo = require('../mission-poi-task-core.js');
const GRADING = original.create({}, { now: () => 0 }).grading;
const DOMAINS = ['training', 'club_training_basic', 'club_training_advanced'];
const { canonicalStringify } = require('../mission-execution-core.js');
function spec(recipe) {
    return { passenger: { ...recipe.voiceContext.passenger, taskDomain: recipe.taskDomain, trainingRecipe: recipe.trainingRecipe,
        trainingPlan: recipe.voiceContext.trainingPlan }, missionData: { missionId: recipe.missionId } };
}
function validate(recipe) {
    const r = recipe.trainingRecipe;
    if (!r || r.schema !== 'ga.trainingRecipe.v1' || !r.key || !Array.isArray(r.exercises) || !r.exercises.length
        || r.exercises.length > 8 || r.exercises.some(ex => !ex.id || !['constant_bank_360','turn_180','altitude_step_hold','stall_recovery'].includes(ex.type))) return 'training_recipe_invalid';
    if (!recipe.voiceContext || canonicalStringify(recipe.voiceContext.trainingRecipe) !== canonicalStringify(r)) return 'training_voice_recipe_mismatch';
    const ctx = recipe.voiceContext;
    if (!ctx.trainingPlan || typeof ctx.trainingPlan !== 'object' || !Array.isArray(ctx.routeWaypoints) || ctx.routeWaypoints.length < 2
        || ctx.routeWaypoints.some(p => !Number.isFinite(p?.lat) || !Number.isFinite(p?.lon ?? p?.lng))) return 'training_flight_context_invalid';
    try { adapter.createState(spec(recipe)); } catch (_) { return 'training_recipe_invalid'; }
    return null;
}
function progress(checkpoint) {
    const core = original.create({}, { now: () => 0 });
    core.importFullState(checkpoint.procedureState);
    return core.snapshot();
}
function createState(recipe, saved) {
    let checkpoint = adapter.createState(spec(recipe), saved?.checkpoint || null);
    const active = checkpoint.procedureState.activeState.active;
    const ex = recipe.trainingRecipe.exercises[checkpoint.procedureState.activeState.activeIndex];
    const oldTurn = active && ['turn_180', 'constant_bank_360'].includes(ex?.type)
        && active.turnDirectionConvention !== 'msfs-bank-positive-left-v1';
    const oldStall = active && ex?.type === 'stall_recovery'
        && active.stallPitchConvention !== 'msfs-pitch-positive-down-v1';
    const oldStep = active && ex?.type === 'altitude_step_hold' && active.altitudeStepRulesVersion !== 2;
    // Vor den Noten (T1) begonnene Versuche haben keine Aufzeichnung der Abweichungen.
    const ungraded = active && active.evaluation?.version !== GRADING.version;
    const restart = oldTurn || oldStall || oldStep || ungraded;
    if (restart) checkpoint = adapter.action(spec(recipe), checkpoint, {type:'abort', reason:'interrupted'}, saved?.lastSampleAt ?? 0).state;
    const state = { checkpoint, progress: progress(checkpoint), flight: flight.createState(saved?.flight), lastSampleAt: saved?.lastSampleAt ?? null, coaching: saved?.coaching ? JSON.parse(JSON.stringify(saved.coaching)) : null, guidance: saved?.guidance || null };
    if (restart) {
        const c = coaching.init(state);
        const subject = oldTurn ? 'Kurvenauswertung' : oldStall ? 'Stallauswertung' : oldStep ? 'Höhenwechselauswertung' : 'Trainingsauswertung';
        c.notice = c.pendingNotice = `${subject} aktualisiert. Aktuellen Durchgang neu stabilisieren und starten; abgeschlossene Übungen bleiben erhalten.`;
        c.phaseKey = ''; c.lastAt = null;
        state.lastSampleAt = null;
        state.guidance = coaching.project(recipe, state);
    }
    if (!saved) applySuggestion(recipe, state);
    return state;
}
// Neues Training: Reihenfolge nach den letzten Noten. Der Vorschlag bleibt danach im Missionsstand.
function applySuggestion(recipe, state) {
    const suggestion = history.plan(recipe.trainingRecipe.exercises);
    if (!suggestion) return;
    const ordered = adapter.action(spec(recipe), state.checkpoint, {type:'order', exerciseIds:suggestion.ids}, 0);
    if (!ordered.ok) return;
    state.checkpoint = ordered.state; state.progress = progress(ordered.state);
    coaching.init(state).suggestion = { ...suggestion, spoken: false };
}
function context(recipe) { return { ...recipe.voiceContext, target: recipe.target, home: recipe.home, trainingRecipe: recipe.trainingRecipe, missionMode:recipe.missionMode || 'POI' }; }
function captureSample(recipe, state, sample) {
    const departure = recipe.voiceContext.departure || recipe.home;
    const hasPosition = [sample.lat, sample.lon, departure?.lat, departure?.lon ?? departure?.lng]
        .every(value => typeof value === 'number' && Number.isFinite(value));
    const departureDistanceNm = hasPosition
        ? geo.distanceNm(sample.lat, sample.lon, departure.lat, departure.lon ?? departure.lng)
        : null;
    const observedSample = { ...coaching.indicated(state, sample), departureDistanceNm };
    coaching.init(state).sample = coaching.pickSample(observedSample);
    return observedSample;
}
function interruptionNotice(sample) {
    if (sample?.simPaused === true) return 'Simulator pausiert. Training wird nach dem Fortsetzen wieder vorbereitet.';
    if (sample?.inMenuOrMap === true) return 'Simulator im Menü. Für das Training zum Flug zurückkehren.';
    if (sample?.onGround === true) return 'Flugzeug am Boden. Das Training wird erst im Flug freigegeben.';
    return 'Flugdaten unterbrochen oder unvollständig. Auf gültige Simulatordaten warten.';
}
// Nach Pause, Menü oder Boden bleibt nur zu sagen, dass ein laufender Versuch neu beginnt.
const RESTART_NOTICE = 'Durchgang unterbrochen. Ausgangslage neu stabilisieren.';
const ended = state => state.checkpoint.procedureState.activeState.ended === true;
function pause(recipe, state, now, reason, sample = null) {
    // Beendetes Training: nichts mehr zu unterbrechen, also auch keine Ansage.
    if (ended(state)) {
        const c = coaching.init(state);
        if (sample) captureSample(recipe, state, sample);
        c.suspended = true; c.pendingNotice = ''; state.lastSampleAt = null; state.guidance = coaching.project(recipe, state);
        return state;
    }
    // Boden, Menü und Pause sind vorbei, sobald wieder gesprochen wird; ein Datenausfall wird weiter gemeldet.
    const passing = !reason && (sample?.simPaused === true || sample?.inMenuOrMap === true || sample?.onGround === true);
    reason = reason || interruptionNotice(sample);
    if (sample) captureSample(recipe, state, sample);
    const c = coaching.init(state);
    const raw = state.checkpoint.procedureState.activeState;
    if (!c.suspended || c.notice !== reason) {
        c.notice = reason; coaching.record(state, reason, now);
        if (!passing) c.pendingNotice = reason;
    }
    if (passing) { c.interruption = reason; if (raw.active) c.pendingNotice = RESTART_NOTICE; }
    c.suspended = true;
    if (raw.active) state.checkpoint = adapter.action(spec(recipe), state.checkpoint, {type:'abort', reason:'interrupted'}, now).state;
    recorder.track(recipe, state); history.track(recipe, state);
    const next = state.checkpoint.procedureState.activeState;
    next.ready = false; next.startAvailable = false; next.preStartStableSince = 0; next.lastSample = null;
    state.progress = progress(state.checkpoint); state.lastSampleAt = null; state.guidance = coaching.project(recipe,state);
    return state;
}
/** Am Boden vor dem Start: Das Training ruht, nur die Bemerkungen zum Rollen und Aufstellen laufen. */
function ground(recipe, state, sample) {
    pause(recipe, state, sample.observedAt, undefined, sample);
    if (ended(state)) return [];
    const text = remarks.next(recipe, state, sample, sample.observedAt, speech.resting(state, sample.observedAt));
    return announce(recipe, state, text, sample.observedAt, undefined, {watch: speech.takeWatch(state)});
}
function observe(recipe, state, sample) {
    if (state.lastSampleAt !== null && sample.observedAt - state.lastSampleAt > 5000) pause(recipe, state, sample.observedAt);
    const c = coaching.init(state);
    const observedSample = captureSample(recipe, state, sample);
    const problem = coaching.prepare(recipe, state, observedSample);
    if (problem) {
        pause(recipe,state,sample.observedAt,problem);
        state.guidance = coaching.project(recipe,state);
        const voices = announce(recipe,state,speech.notice(c.pendingNotice),sample.observedAt); c.pendingNotice='';
        return {state,satisfied:state.progress.requiredComplete,voices};
    }
    c.suspended=false;
    if (c.interruption) { if (c.notice === c.interruption) c.notice = ''; c.interruption = ''; }
    const cues = flight.observe(context(recipe), state.flight, { ...sample, mslFt: sample.altFt }, state.progress, sample.observedAt);
    state.flight = cues.state;
    const result = adapter.observe(spec(recipe), state.checkpoint, observedSample);
    state.checkpoint = result.state;
    result.events = coaching.after(recipe, state, observedSample, result.events);
    recorder.track(recipe, state, observedSample, sample); history.track(recipe, state);
    state.progress = progress(state.checkpoint); state.lastSampleAt = sample.observedAt;
    state.guidance = coaching.project(recipe,state);
    const messages = trainingMessages(recipe,state,result.events,sample.observedAt,sample);
    return { state, satisfied: result.satisfied, voices: [
        ...cues.cues.map(cue => ({ label: cue.label, notBefore: cue.notBefore, resolvedRecipe: {
            schema:'ga.mission-poi-voice-recipe.v1', missionId:recipe.missionId, kind:'poi', enabled:true,
            audioEnabled:recipe.voiceContext.audioEnabled, taskDomain:recipe.taskDomain, prompt:cue.prompt, fallbackText:cue.fallbackText || '', playCue:false,
            speaker:recipe.voiceContext.trainingSpeaker || recipe.voiceContext.speaker,
            textModels:recipe.voiceContext.textModels, ttsModels:recipe.voiceContext.ttsModels,
            ttsHedgeEnabled:recipe.voiceContext.ttsHedgeEnabled, ttsHedgeDelayMs:recipe.voiceContext.ttsHedgeDelayMs } })),
        ...messages
    ] };
}
/**
 * Trainingsbefehl aus Knopf oder Sprache. outcome: {ok, reason, text} mit dem festen Satz dazu.
 * choice.spoken: Der Fluglehrer sagt den Satz selbst als Antwort; dann entsteht hier keine zweite Ansage.
 */
function action(recipe, state, intent, now, choice = {}) {
    const done = perform(recipe, state, intent, now, choice);
    const text = done.voices.map(cue => cue.resolvedRecipe.fallbackText).filter(Boolean).join(' ');
    if (choice.spoken) speech.mark(state, now);
    return { state: done.state, voices: choice.spoken ? [] : done.voices,
        outcome: { ok: done.ok !== false, reason: done.ok === false ? String(done.reason || 'refused') : '', text } };
}
function perform(recipe, state, intent, now, choice) {
    if (intent === 'training_repeat_instruction' || intent === 'poi_status') {
        state.guidance=coaching.project(recipe,state);
        return {state,voices:announce(recipe,state,state.coaching.suspended && !ended(state) ? speech.notice(state.guidance.notice) : speech.instruction(recipe,state),now,intent)};
    }
    if (intent === 'training_repeat_exercise' || intent === 'training_choose_exercise') {
        const repeat = intent === 'training_repeat_exercise';
        const result = adapter.action(spec(recipe), state.checkpoint, {type:repeat ? 'repeat' : 'choose', exerciseId:choice.exerciseId}, now);
        if (result.ok) {
            state.checkpoint = result.state; state.progress = progress(result.state);
            const c = coaching.init(state); c.notice = ''; c.result = ''; c.phaseKey = ''; c.heightAsk = null;
            // Der Pilot hat selbst gewählt: Der Vorschlag ist beantwortet.
            if (c.suggestion) c.suggestion.spoken = true;
        }
        return { state, voices: announce(recipe, state, repeat ? speech.reply(intent, result) || speech.again(result) : speech.chosen(result), now, intent), ok: result.ok, reason: result.reason };
    }
    if (intent === 'training_end') {
        const result = adapter.action(spec(recipe), state.checkpoint, {type:'end'}, now);
        if (result.ok) {
            state.checkpoint = result.state; state.progress = progress(result.state);
            const c = coaching.init(state);
            c.notice = ''; c.pendingNotice = ''; c.result = ''; c.phaseKey = ''; c.heightAsk = null;
            recorder.track(recipe, state); history.track(recipe, state);
        }
        return { state, voices: announce(recipe, state, speech.reply(intent, result), now, intent), ok: result.ok, reason: result.reason };
    }
    const type = { training_ready:'ready', training_abort:'abort', training_extra:'optional' }[intent];
    if (!type) throw new TypeError('training_action_invalid');
    const before = state.checkpoint.procedureState.activeState, repeatingId = before.exercises[before.activeIndex]?.id;
    const result = adapter.action(spec(recipe), state.checkpoint, {type}, now);
    if (intent === 'training_ready' && result.ok) {
        // Commit the procedure's setup with the last valid preparation sample.
        // The next real sample belongs to the maneuver, even if already banked.
        const c = coaching.init(state);
        const at = Math.max(now, state.lastSampleAt ?? now);
        const sample = { ...c.sample, observedAt: at, nowMs: at, onGround: false };
        const started = c.sample && !c.suspended
            ? adapter.observe(spec(recipe), result.state, sample) : null;
        if (!started?.state.procedureState.activeState.active) {
            return { state, ok: false, reason: 'not_stable', voices: voice.prepare({ ...recipe.voiceContext, speaker:recipe.voiceContext.trainingSpeaker || recipe.voiceContext.speaker },
                { action: intent, result: { ok: false, reason: 'not_stable' } }, now) };
        }
        state.checkpoint = started.state;
        coaching.after(recipe, state, sample, started.events);
        recorder.track(recipe, state, sample);
        c.lastAt = at;
        state.progress = progress(state.checkpoint);
        state.guidance = coaching.project(recipe, state);
        return { state, voices: announce(recipe, state,
            speech.instruction(recipe,state,true),
            now, intent) };
    }
    state.checkpoint = result.state; state.progress = progress(result.state);
    recorder.track(recipe, state); history.track(recipe, state);
    // „Neu starten“ im Banner setzt auch eine Wiederholung neu an, statt sie zu beenden.
    if (result.repeatEnded && choice.restart) {
        const again = adapter.action(spec(recipe), state.checkpoint, {type:'repeat', exerciseId:repeatingId}, now);
        state.checkpoint = again.state; state.progress = progress(again.state); result.repeatEnded = false;
    }
    if (result.repeatEnded) {
        coaching.init(state).notice = '';
        return { state, voices: announce(recipe, state, 'Wiederholung beendet. Deine bisherige Note bleibt.', now, intent) };
    }
    if (intent==='training_abort' && result.ok) {const c=coaching.init(state);c.notice='Durchgang abgebrochen. Nach fünf Sekunden erneut stabilisieren und starten.'; coaching.record(state,c.notice,now);}
    if (intent === 'training_extra' && result.ok) coaching.init(state).heightAsk = null;
    state.guidance=coaching.project(recipe,state);
    const voices = voice.prepare({ ...recipe.voiceContext, speaker:recipe.voiceContext.trainingSpeaker || recipe.voiceContext.speaker }, {action:intent,result},now);
    const own = speech.reply(intent, result);
    if (own) voices.forEach(cue => { cue.resolvedRecipe.fallbackText = own; cue.resolvedRecipe.staticClipKey = null; });
    return { state, voices, ok: result.ok, reason: result.reason };
}
function scope(state) {
    const s=state.checkpoint.procedureState.activeState;
    return `${s.activeIndex}:${s.exercises[s.activeIndex]?.attempts||0}:${s.active?.phase||'preparation'}`;
}
// Vorrang einer Ansage: 'urgent' geht an allem vorbei, 'result' vor wartende Antworten, 'hint' dahinter.
function priority(text,now,{result=false,watch=null}={}) {
    if(!phrases.known(text,'de'))return {priority:result?'result':'hint'};
    return {priority:'urgent',expiresAt:now+phrases.windowMs(text),...(watch?{watch}:{})};
}
function announce(recipe,state,text,now,action,options) {
    if(!text)return [];
    speech.mark(state,now);
    coaching.record(state,text,now);
    state.guidance=coaching.project(recipe,state);
    return [{label:'Training',notBefore:now,...(action?{action}:{}),trainingScope:scope(state),...priority(text,now,options),resolvedRecipe:{
        schema:'ga.mission-poi-voice-recipe.v1',missionId:recipe.missionId,kind:'poi',enabled:true,audioEnabled:recipe.voiceContext.audioEnabled,
        taskDomain:recipe.taskDomain,prompt:'',fallbackText:text,playCue:false,speaker:recipe.voiceContext.trainingSpeaker||recipe.voiceContext.speaker,
        textModels:recipe.voiceContext.textModels,ttsModels:recipe.voiceContext.ttsModels}}];
}
// Die Bitte um mehr Höhe kommt höchstens zweimal je angesetzter Übung und nicht mehr, sobald die Landung ansteht.
function mayAskForHeight(state,now) {
    if (state.flight?.landingBriefDone || state.flight?.aptLandingBriefDone) return false;
    const c = coaching.init(state), s = state.checkpoint.procedureState.activeState;
    const key = `${s.activeIndex}:${s.exercises[s.activeIndex]?.attempts || 0}`;
    if (c.heightAsk?.key !== key) c.heightAsk = { key, count: 0 };
    if (c.heightAsk.count >= 2) return false;
    c.heightAsk.count++; c.heightAsk.at = now;
    return true;
}
function trainingMessages(recipe,state,events,now,sample={}) {
    const c=coaching.init(state);
    speech.track(recipe,state,events,now,sample.turbulencePct??null);
    const has=type=>events.some(e=>e.type===type);
    let text='';
    const pending=c.pendingNotice;c.pendingNotice='';
    const find=type=>events.find(e=>e.type===type);
    const passed=find('exercise_pass_clean'),repeat=find('exercise_repeat_required');
    const flown=(passed||repeat)?.report;
    const clauses=flown?speech.comparison(state.checkpoint.procedureState.activeState.exercises.find(item=>item.id===flown.exerciseId)?.reports,flown):[];
    const compared=sentence=>speech.compared(sentence,clauses,flown);
    // Die Note steht im Banner, bis der naechste Versuch beginnt.
    if(passed||repeat)c.result=speech.banner((passed||repeat).report);
    if(has('training_required_complete')||has('training_complete')) {
        const apt=recipe.missionMode==='APT',report=passed?.report;
        text=!report||report.grade==='good'
            ? apt ? 'Gut gemacht, die geplanten Übungen sind geflogen. Weiter zum Zielflugplatz und dort gemäß Flugplan landen.'
                : 'Gut gemacht, die geplanten Übungen sind geflogen. Du kannst zurückfliegen oder eine Übung wiederholen.'
            : speech.completed(report,apt);
        text=compared(text);
    }
    else if(repeat) {
        if(repeat.reason==='safety_altitude') {
            const s=state.checkpoint.procedureState.activeState,ex=recipe.trainingRecipe.exercises[s.activeIndex];
            c.notice=`Sicherheitshöhe unterschritten. Durchgang unterbrochen; mindestens ${coaching.minimum(recipe,ex)} ft AGL herstellen.`;
            text=speech.notice(c.notice);
        } else {text=compared(speech.result(repeat.report,false));c.notice=text;}
    }
    else if(has('training_low_altitude'))text='Du bist unter der Mindesthöhe. Bitte gleich wieder steigen.';
    else if(has('stall_break_detected'))text=speech.phase(recipe,state);
    else if(has('exercise_instruction'))text=speech.suggestion(recipe,state)||speech.instruction(recipe,state);
    else if(has('phase_started'))text=speech.phase(recipe,state);
    else if(has('exercise_pass_clean'))text=compared(speech.result(passed.report,true,passed));
    else if(has('training_wait_altitude')&&mayAskForHeight(state,now))text='Für die nächste Übung brauchst du noch mehr Höhe.';
    else if(events.some(e=>e.type==='training_caution'&&e.caution==='rollout_soon'))text='Gleich ausleiten.';
    // No automatic reading of checklist rows, readiness pings or routine praise.
    if(pending)text=speech.notice(pending);
    // Empfehlung vor Warnung vor Korrektur; jede hält ihre Sprechpausen ein.
    if(!text){text=speech.recommend(recipe,state,now);if(text)c.notice=text;}
    if(!text)text=speech.warning(recipe,state,now)||speech.feedback(recipe,state,now);
    // Bemerkungen zu Wetter, Höhe und Anflug nur, wenn sonst nichts zu sagen ist.
    if(!text)text=remarks.next(recipe,state,sample,now,speech.resting(state,now));
    return announce(recipe,state,text,now,undefined,{result:!!flown,watch:speech.takeWatch(state)});
}

module.exports = { scope, DOMAINS, validate, createState, observe, ground, action, pause, summary:flight.summary, debrief:flight.debrief };
