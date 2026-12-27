// Generated from mission-training-procedure.js by tools/generate-training-core.mjs.
// Keep behavior changes in the original source and regenerate this isolated factory.
(function(root, factory) {
  const exported = { create: factory };
  if (typeof module === 'object' && module.exports) module.exports = exported;
  else if (root) root.GAMissionTrainingCore = exported;
})(typeof globalThis !== 'undefined' ? globalThis : this, function(root, clock) {
'use strict';
clock = clock && typeof clock.now === 'function' ? clock : { now: () => Date.now() };
    'use strict';

    const host = root || {};

    const DEFAULTS = {
        minDepartureDistanceNm: 5,
        minAglFt: 1200,
        stallMinAglFt: 2500,
        requiredExerciseCount: 2,
        headingToleranceDeg: 5,
        altitudeToleranceFt: 50,
        bankToleranceDeg: 6,
        violationGraceSec: 3,
        stableSec: 4,
        exercises: {
            constant_bank_360: {
                targetBankDeg: 30,
                minEntryBankDeg: 22,
                rolloutBankDeg: 12,
                rolloutHeadingToleranceDeg: 10,
                maxAltitudeDeltaFt: 100,
                maxG: 2.2,
                maxOvershootDeg: 32
            },
            turn_180: {
                targetBankDeg: 30,
                minEntryBankDeg: 20,
                rolloutBankDeg: 10,
                rolloutHeadingToleranceDeg: 10,
                maxAltitudeDeltaFt: 100,
                maxG: 2.0,
                maxOvershootDeg: 24
            },
            altitude_step_hold: {
                holdSec: 60,
                altitudeStepFt: 500,
                maxAltitudeDeltaFt: 100,
                maxHeadingDeltaDeg: 10,
                maxBankDeg: 10,
                targetVsFpm: 500,
                maxVsFpm: 900,
                speedToleranceKts: 10
            },
            stall_recovery: {
                startReserveFt: 500,
                targetAoaDeg: 12,
                preBreakAltitudeToleranceFt: 100,
                maxBankBeforeBreakDeg: 15,
                maxHeadingDriftDeg: 15,
                maxRecoveryBankDeg: 12,
                recoveryStableSec: 4,
                setupStableSec: 5
            }
        }
    };

    // Einzige Stelle fuer Notengrenzen und Fristen (docs/Training Fluglehrer Plan.md, §7 und §7a).
    // Startwerte: Sie werden an nachgestellten Fluegen und im Simulator eingestellt.
    // Verhaeltnis = Abweichung / Toleranz der Uebung. Bis limitFactors[0] gut, [1] durchschnittlich,
    // [2] schlecht, darueber ungueltig.
    const GRADING = {
        version: 1,
        grades: ['good', 'average', 'poor', 'invalid'],
        // Auch "schlecht" zaehlt als geflogen (Entscheidung des Users vom 23.12.2026).
        countingGrades: ['good', 'average', 'poor'],
        limitFactors: [1, 2, 3],
        // Strenger fuer Kurven: 10 / 15 / 20 Grad bei 10 Grad Toleranz (User 23.12.2026).
        criterionLimitFactors: {
            constant_bank_360: { bank: [1, 1.5, 2], rollout: [1, 1.5, 2] },
            turn_180: { bank: [1, 1.5, 2], rollout: [1, 1.5, 2] }
        },
        outlierSec: 3,              // kuerzere Ausreisser am Stueck bleiben folgenlos
        outlierTotalSec: 10,        // viele kurze Ausreisser zaehlen ab dieser Summe
        invalidSec: 5,              // so lange ueber der letzten Grenze
        stallOutlierSec: 8,         // Stroemungsabriss: erst Hinweis (3 s), dann Zeit zum Korrigieren
        adviseAfterSec: 30,         // im Bereich schlecht oder darueber am Stueck: Abbruch empfehlen
        gStep: 0.5,                 // G ueber maxG je Notenstufe
        heightLossFt: 250,          // Stroemungsabriss: Hoehenverlust ab dem Abkippen
        recoverySec: 12,            // Stroemungsabriss: Zeit bis zur stabilen Lage
        speedSettleSec: 30,         // Fahrt nach dem Hoehenwechsel erst danach bewerten
        turbulencePct: 60,          // ab hier spuerbar (tracker-turbulence-gust-core.js)
        turbulenceShare: 0.1,
        mainCriteria: {
            constant_bank_360: ['height', 'bank', 'rollout'],
            turn_180: ['height', 'bank', 'rollout'],
            altitude_step_hold: ['height', 'heading', 'target_altitude'],
            stall_recovery: ['height', 'height_loss', 'recovery']
        },
        secondaryCriteria: {
            constant_bank_360: ['g_load'],
            turn_180: ['g_load'],
            altitude_step_hold: ['speed'],
            stall_recovery: ['heading', 'bank']
        },
        referenceAltitudeStepFt: 50,
        referenceHeadingStepDeg: 5,
        rolloutWindowDeg: 10,       // Ausleiten zaehlt ab hier vor dem Zielkurs
        rolloutLeadDeg: 35,         // ab hier darf die Schraeglage zum Ausleiten abnehmen
        levelConfirmSec: 2,         // zu frueh waagerecht: Ergebnis nach dieser Zeit
        levelAbandonSec: 10,        // mitten in der Kurve waagerecht: nicht zu Ende geflogen
        offTargetLevelSec: 10,      // neben der Zielhoehe abgefangen
        lowAglFt: 100,              // unter der Mindesthoehe (gilt nicht beim Stroemungsabriss)
        lowAglSec: 10,
        entrySec: 60,
        turnStuckSec: 45,
        rolloutSec: 45,
        altitudeStuckSec: 120,
        stallSetupSec: 120,
        speedStuckSec: 60,          // Stroemungsabriss: laeuft nur, solange die Fahrt nicht sinkt
        recoveryLimitSec: 60,
        phaseLimitSec: 600,
        keepReports: 3
    };

    let activeRecipeKey = '';
    let activeState = null;

    function activeMissionDataFromHost() {
        try {
            if (typeof currentMissionData !== 'undefined' && currentMissionData && typeof currentMissionData === 'object') return currentMissionData;
        } catch (_) {}
        return host.currentMissionData && typeof host.currentMissionData === 'object' ? host.currentMissionData : null;
    }

    function finiteNumber(value, fallback = null) {
        const n = Number(value);
        return Number.isFinite(n) ? n : fallback;
    }

    function clamp(value, min, max) {
        const n = finiteNumber(value, min);
        return Math.max(min, Math.min(max, n));
    }

    function normalizeHeading(value) {
        const n = finiteNumber(value, 0);
        return ((n % 360) + 360) % 360;
    }

    function angleDiffAbs(a, b) {
        return Math.abs((((Number(a) - Number(b)) % 360) + 540) % 360 - 180);
    }

    function signedAngleDelta(fromDeg, toDeg) {
        return (((Number(toDeg) - Number(fromDeg)) % 360) + 540) % 360 - 180;
    }

    function roundNumber(value, digits = 2) {
        const n = Number(value);
        if (!Number.isFinite(n)) return null;
        const p = 10 ** digits;
        return Math.round(n * p) / p;
    }

    function slug(value = '') {
        return String(value || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 80) || 'training';
    }

    function taskDomainIsTraining(passenger = null, missionData = null) {
        const td = String(
            passenger?.taskDomain
            || missionData?.passenger?.taskDomain
            || missionData?.missionContract?.taskDomain
            || missionData?.missionContractV4?.taskDomain
            || ''
        ).toLowerCase();
        return /^(training|club_training_basic|club_training_advanced)$/.test(td);
    }

    function focusTextFromPlan(plan = null) {
        return Array.isArray(plan?.focus) ? plan.focus.map(x => String(x || '').toLowerCase()).join(' ') : '';
    }

    function defaultExercisesForPlan(plan = null) {
        const focus = focusTextFromPlan(plan);
        const out = [];
        const add = (exercise) => out.push(exercise);
        const wantsStall = !focus || /stall|slow|langsam|abriss/.test(focus);
        const wantsTurn = !focus || /steep|vollkreis|kreis|haengekurv|kurve/.test(focus);
        const wantsStep = !focus || /steig|sink|hoehe|trim|speed|geschwindigkeit|leistungswechsel/.test(focus);
        const wants180 = !focus || /180|wende|kurs|navigation|kurskorrektur/.test(focus);

        if (wantsTurn) {
            add({
                id: 'constant_bank_360_30',
                type: 'constant_bank_360',
                label: 'Vollkreis 30 Grad',
                targetBankDeg: 30,
                direction: 'either'
            });
            add({
                id: 'constant_bank_360_45',
                type: 'constant_bank_360',
                label: 'Vollkreis 45 Grad',
                targetBankDeg: 45,
                direction: 'either',
                maxG: 2.4
            });
        }
        if (wantsStep) {
            add({
                id: 'altitude_step_hold',
                type: 'altitude_step_hold',
                label: 'Geradeausflug mit 500-ft-Hoehenwechsel',
                altitudeStepFt: 500,
                direction: 'climb'
            });
        }
        if (wants180) {
            add({
                id: 'turn_180',
                type: 'turn_180',
                label: '180-Grad-Wende',
                targetBankDeg: 30,
                direction: 'either'
            });
        }
        if (wantsStall) {
            add({
                id: 'stall_recovery',
                type: 'stall_recovery',
                label: 'Stall bis zum Break und Recovery'
            });
        }
        return out.length ? out : [
            { id: 'constant_bank_360_30', type: 'constant_bank_360', label: 'Vollkreis 30 Grad', targetBankDeg: 30 },
            { id: 'altitude_step_hold', type: 'altitude_step_hold', label: 'Geradeausflug mit 500-ft-Hoehenwechsel' },
            { id: 'turn_180', type: 'turn_180', label: '180-Grad-Wende', targetBankDeg: 30 },
            { id: 'stall_recovery', type: 'stall_recovery', label: 'Stall bis zum Break und Recovery' }
        ];
    }

    function normalizeExercise(raw = null, index = 0) {
        if (!raw || typeof raw !== 'object') return null;
        const type = String(raw.type || raw.kind || '').trim().toLowerCase();
        if (!/^(constant_bank_360|turn_180|altitude_step_hold|stall_recovery)$/.test(type)) return null;
        const base = DEFAULTS.exercises[type] || {};
        const id = String(raw.id || `${type}_${index + 1}`).trim() || `${type}_${index + 1}`;
        const label = String(raw.label || raw.title || id.replace(/_/g, ' ')).trim();
        const directionRaw = String(raw.direction || 'either').toLowerCase();
        const direction = /^(left|right|climb|descent|either)$/.test(directionRaw) ? directionRaw : 'either';
        const normalized = {
            ...base,
            ...raw,
            id,
            type,
            label,
            direction,
            maxAttempts: Math.max(1, Math.min(8, Math.round(finiteNumber(raw.maxAttempts, 4)))),
            violationGraceSec: clamp(raw.violationGraceSec ?? DEFAULTS.violationGraceSec, 1, 12),
            stableSec: clamp(raw.stableSec ?? DEFAULTS.stableSec, 1, 12)
        };
        if (type === 'constant_bank_360' || type === 'turn_180') {
            normalized.targetBankDeg = clamp(raw.targetBankDeg ?? base.targetBankDeg, 15, 55);
            normalized.minEntryBankDeg = clamp(raw.minEntryBankDeg ?? Math.max(12, normalized.targetBankDeg - 8), 8, 52);
            // Also upgrade persisted recipes with the old, narrower limits.
            normalized.maxAltitudeDeltaFt = clamp(raw.maxAltitudeDeltaFt ?? base.maxAltitudeDeltaFt, 100, 250);
            normalized.bankToleranceDeg = clamp(raw.bankToleranceDeg ?? 10, 10, 20);
            normalized.valueDeviationGraceSec = clamp(raw.valueDeviationGraceSec ?? 30, 30, 120);
            normalized.rolloutBankDeg = clamp(raw.rolloutBankDeg ?? base.rolloutBankDeg, 5, 20);
            normalized.rolloutHeadingToleranceDeg = clamp(raw.rolloutHeadingToleranceDeg ?? base.rolloutHeadingToleranceDeg, 10, 15);
            normalized.maxG = clamp(raw.maxG ?? base.maxG, 1.2, 3.5);
            normalized.maxOvershootDeg = clamp(raw.maxOvershootDeg ?? base.maxOvershootDeg, 8, 60);
        } else if (type === 'altitude_step_hold') {
            normalized.holdSec = clamp(raw.holdSec ?? base.holdSec, 5, 180);
            normalized.altitudeStepFt = clamp(raw.altitudeStepFt ?? base.altitudeStepFt, 200, 2000);
            normalized.maxAltitudeDeltaFt = clamp(raw.maxAltitudeDeltaFt ?? base.maxAltitudeDeltaFt, 100, 250);
            normalized.maxHeadingDeltaDeg = clamp(raw.maxHeadingDeltaDeg ?? base.maxHeadingDeltaDeg, 10, 20);
            normalized.maxBankDeg = clamp(raw.maxBankDeg ?? base.maxBankDeg, 10, 20);
            normalized.maxVsFpm = clamp(raw.maxVsFpm ?? base.maxVsFpm, 300, 2000);
            normalized.speedToleranceKts = clamp(raw.speedToleranceKts ?? base.speedToleranceKts, 10, 25);
            normalized.valueDeviationGraceSec = clamp(raw.valueDeviationGraceSec ?? 30, 30, 120);
        } else if (type === 'stall_recovery') {
            normalized.startReserveFt = clamp(raw.startReserveFt ?? base.startReserveFt, 500, 2000);
            normalized.targetAoaDeg = clamp(raw.targetAoaDeg ?? base.targetAoaDeg, 6, 24);
            normalized.preBreakAltitudeToleranceFt = clamp(raw.preBreakAltitudeToleranceFt ?? base.preBreakAltitudeToleranceFt, 50, 300);
            normalized.maxBankBeforeBreakDeg = clamp(raw.maxBankBeforeBreakDeg ?? base.maxBankBeforeBreakDeg, 8, 35);
            normalized.maxHeadingDriftDeg = clamp(raw.maxHeadingDriftDeg ?? base.maxHeadingDriftDeg, 8, 45);
            normalized.maxRecoveryBankDeg = clamp(raw.maxRecoveryBankDeg ?? base.maxRecoveryBankDeg, 6, 25);
            normalized.recoveryStableSec = clamp(raw.recoveryStableSec ?? base.recoveryStableSec, 2, 12);
            normalized.setupStableSec = clamp(raw.setupStableSec ?? base.setupStableSec, 2, 20);
        }
        return normalized;
    }

    // Start reserves cover the planned descent or the stall's expected height loss.
    // Once started, the unchanged base minimum protects the whole maneuver.
    function minimumAglFt(recipe, ex, starting = false) {
        ex = normalizeExercise(ex) || ex;
        const base = ex?.type === 'stall_recovery'
            ? Number(recipe.stallMinAglFt || DEFAULTS.stallMinAglFt)
            : Number(recipe.minAglFt || DEFAULTS.minAglFt);
        const reserve = starting && ex?.type === 'stall_recovery'
            ? Number(ex.startReserveFt || DEFAULTS.exercises.stall_recovery.startReserveFt)
            : starting && ex?.type === 'altitude_step_hold' && ex.direction === 'descent'
            ? Number(ex.altitudeStepFt || DEFAULTS.exercises.altitude_step_hold.altitudeStepFt)
                + Number(ex.maxAltitudeDeltaFt || DEFAULTS.altitudeToleranceFt)
            : 0;
        return base + reserve;
    }

    function readyMinimumAglFt(recipe) {
        const required = (recipe.exercises || []).slice(0, recipe.requiredCount || DEFAULTS.requiredExerciseCount)
            .reduce((max, ex) => Math.max(max, minimumAglFt(recipe, ex, true)), 0);
        return Math.max(Number(recipe.readyMinAglFt || DEFAULTS.minAglFt), required);
    }

    function normalizeRecipe(raw = null, missionData = null, passenger = null) {
        const md = missionData || activeMissionDataFromHost();
        const pax = passenger || md?.passenger || host.activePassenger || null;
        if (!taskDomainIsTraining(pax, md) && !pax?.trainingPlan && !pax?.trainingRecipe && !raw) return null;
        const plan = pax?.trainingPlan || md?.passenger?.trainingPlan || null;
        const source = raw && typeof raw === 'object' ? raw : (
            pax?.trainingRecipe || md?.trainingRecipe || md?.missionContract?.trainingRecipe || md?.missionContractV4?.trainingRecipe || null
        );
        const sourceExercises = Array.isArray(source?.exercises) ? source.exercises : defaultExercisesForPlan(plan);
        const exercises = sourceExercises.map(normalizeExercise).filter(Boolean).slice(0, 8);
        if (!exercises.length) return null;
        const mode = String(source?.mode || plan?.mode || 'airwork').toLowerCase() === 'pattern' ? 'pattern' : 'airwork';
        const targetLabel = String(source?.targetLabel || md?.destName || md?.targetName || md?.dest || 'Trainingsflug').trim();
        const requiredCount = Math.max(1, Math.min(
            exercises.length,
            Math.round(finiteNumber(source?.requiredCount ?? plan?.requiredCount, DEFAULTS.requiredExerciseCount))
        ));
        const minAglFt = clamp(source?.minAglFt ?? DEFAULTS.minAglFt, 500, 8000);
        const stallMinAglFt = clamp(source?.stallMinAglFt ?? DEFAULTS.stallMinAglFt, 1000, 10000);
        const readyMinAglFt = readyMinimumAglFt({ minAglFt, stallMinAglFt, exercises, requiredCount,
            readyMinAglFt: clamp(source?.readyMinAglFt ?? plan?.readyMinAglFt ?? minAglFt, 500, 10000) });
        const key = String(source?.key || [
            'training',
            mode,
            targetLabel,
            `req${requiredCount}`,
            exercises.map(ex => `${ex.id}:${ex.type}:${ex.targetBankDeg || ex.altitudeStepFt || ''}`).join('|')
        ].join(':'));
        return {
            schema: 'ga.trainingRecipe.v1',
            key,
            family: String(source?.family || 'airwork_basic'),
            mode,
            targetLabel,
            minAglFt,
            stallMinAglFt,
            requiredCount,
            readyMinAglFt,
            minDepartureDistanceNm: clamp(source?.minDepartureDistanceNm ?? DEFAULTS.minDepartureDistanceNm, 0, 50),
            exercises
        };
    }

    function createInitialState(recipe) {
        return {
            schema: 'ga.trainingProcedureProgress.v1',
            recipeKey: String(recipe?.key || ''),
            startedAt: 0,
            updatedAt: 0,
            satisfied: false,
            requiredComplete: false,
            departureGatePassed: false,
            ready: false,
            readyPrompted: false,
            startAvailable: false,
            preStartStableSince: 0,
            nextInstructionAt: 0,
            optionalRequested: false,
            optionalActive: false,
            // Wiederholung einer schon geflogenen Uebung: { index, optionalRequested } fuer die Rueckkehr zum Plan.
            repeat: null,
            // Vom Piloten beendet: keine Uebung mehr offen, die Noten bleiben.
            ended: false,
            lastGateEventAt: {},
            // Reihenfolge der Uebungen als ids; leer heisst Reihenfolge des Rezepts.
            order: [],
            activeIndex: 0,
            active: null,
            exercises: (recipe?.exercises || []).map(ex => ({
                id: ex.id,
                type: ex.type,
                label: ex.label,
                status: 'pending',
                attempts: 0,
                summary: null,
                grade: null,
                bestAttempt: 0,
                reports: []
            })),
            lastSample: null,
            events: []
        };
    }

    function hydrateState(recipe, saved = null) {
        const state = createInitialState(recipe);
        if (!saved || typeof saved !== 'object') return state;
        state.startedAt = Number(saved.startedAt || 0);
        state.updatedAt = Number(saved.updatedAt || 0);
        state.satisfied = !!saved.satisfied;
        state.requiredComplete = !!(saved.requiredComplete || saved.satisfied);
        state.departureGatePassed = !!(saved.departureGatePassed || saved.startedAt || saved.active);
        state.ready = !!saved.ready;
        state.readyPrompted = !!saved.readyPrompted;
        state.startAvailable = !!saved.startAvailable;
        state.preStartStableSince = Number(saved.preStartStableSince || 0);
        state.nextInstructionAt = Number(saved.nextInstructionAt || 0);
        state.optionalRequested = !!saved.optionalRequested;
        state.optionalActive = !!saved.optionalActive;
        state.repeat = saved.repeat && typeof saved.repeat === 'object' ? { ...saved.repeat } : null;
        state.lastGateEventAt = saved.lastGateEventAt && typeof saved.lastGateEventAt === 'object' ? { ...saved.lastGateEventAt } : {};
        state.order = Array.isArray(saved.order) ? saved.order.map(String) : [];
        state.ended = !!saved.ended;
        state.activeIndex = state.ended ? state.exercises.length
            : Math.max(0, Math.min(state.exercises.length - 1, Math.round(Number(saved.activeIndex || 0))));
        state.active = saved.active && typeof saved.active === 'object' ? { ...saved.active } : null;
        if (Array.isArray(saved.exercises)) {
            state.exercises = state.exercises.map((base, idx) => {
                const rec = saved.exercises.find(item => String(item?.id || '') === base.id) || saved.exercises[idx] || null;
                return rec ? {
                    ...base,
                    status: ['pending', 'active', 'complete', 'repeat'].includes(String(rec.status || '')) ? String(rec.status) : base.status,
                    attempts: Math.max(0, Math.round(Number(rec.attempts || 0))),
                    summary: rec.summary && typeof rec.summary === 'object' ? { ...rec.summary } : null,
                    grade: GRADING.grades.includes(rec.grade) ? rec.grade : null,
                    bestAttempt: Math.max(0, Math.round(Number(rec.bestAttempt || rec.report?.attempt || 0))),
                    reports: Array.isArray(rec.reports) ? rec.reports.map(item => ({ ...item }))
                        : rec.report && typeof rec.report === 'object' ? [{ ...rec.report }] : []
                } : base;
            });
        }
        return state;
    }

    // Einmal gezaehlt bleibt gezaehlt, auch waehrend die Uebung noch einmal geflogen wird.
    function isFlown(rec) {
        return !!rec && (rec.status === 'complete' || GRADING.countingGrades.includes(rec.grade) || Number(rec.summary?.completedAt) > 0);
    }

    // Naechste noch nicht geflogene Uebung in der geplanten Reihenfolge; ohne offene Uebung die Laenge der Liste.
    function nextOpenIndex(state) {
        const order = Array.isArray(state.order) ? state.order : [];
        const rank = rec => { const at = order.indexOf(rec.id); return at < 0 ? order.length : at; };
        let best = state.exercises.length;
        state.exercises.forEach((rec, index) => {
            if (!isFlown(rec) && (best === state.exercises.length || rank(rec) < rank(state.exercises[best]))) best = index;
        });
        return best;
    }

    // Uebungen, die der Pilot statt der angesetzten waehlen kann; bei einer angesetzten Wiederholung auch andere geflogene.
    function selectableExercises(state) {
        if (state.ended || state.active || !Array.isArray(state.exercises)) return [];
        const linedUp = state.repeat || !state.requiredComplete || state.optionalRequested ? Number(state.activeIndex || 0) : -1;
        return state.exercises.filter((rec, index) => index !== linedUp && (state.repeat || !isFlown(rec)));
    }

    function snapshotState(state = activeState) {
        if (!state || typeof state !== 'object') return null;
        const activeExercise = state.exercises?.[state.activeIndex] || null;
        return {
            schema: 'ga.trainingProcedureProgress.v1',
            recipeKey: String(state.recipeKey || ''),
            startedAt: Number(state.startedAt || 0),
            updatedAt: Number(state.updatedAt || 0),
            satisfied: !!(state.satisfied || state.requiredComplete),
            requiredComplete: !!state.requiredComplete,
            departureGatePassed: !!state.departureGatePassed,
            ready: !!state.ready,
            readyPrompted: !!state.readyPrompted,
            startAvailable: !!state.startAvailable,
            optionalRequested: !!state.optionalRequested,
            repeating: !!state.repeat,
            ended: !!state.ended,
            repeatable: !state.ended && !state.active && !state.repeat && Array.isArray(state.exercises)
                ? state.exercises.filter(isFlown).map(ex => ({ id: ex.id, label: ex.label })) : [],
            selectable: selectableExercises(state).map(ex => ({ id: ex.id, label: ex.label })),
            optionalAvailable: !!(state.requiredComplete && !state.ended && (state.exercises || []).some(ex => !isFlown(ex))),
            activeIndex: Math.max(0, Number(state.activeIndex || 0)),
            completedCount: Array.isArray(state.exercises) ? state.exercises.filter(isFlown).length : 0,
            totalExercises: Array.isArray(state.exercises) ? state.exercises.length : 0,
            requiredCount: Math.max(1, Math.min(
                Array.isArray(state.exercises) ? state.exercises.length : 1,
                Math.round(Number((state.recipe && state.recipe.requiredCount) || state.requiredCount || 2))
            )),
            activeExercise: activeExercise ? {
                id: activeExercise.id,
                type: activeExercise.type,
                label: activeExercise.label,
                status: activeExercise.status,
                attempts: activeExercise.attempts,
                phase: String(state.active?.phase || '')
            } : null,
            exercises: Array.isArray(state.exercises) ? state.exercises.map(ex => ({
                id: ex.id,
                type: ex.type,
                label: ex.label,
                status: ex.status,
                attempts: ex.attempts,
                summary: ex.summary,
                grade: ex.grade || null,
                report: (ex.reports || []).find(report => report.attempt === ex.bestAttempt) || null
            })) : [],
            active: state.active ? {
                exerciseId: state.active.exerciseId,
                phase: state.active.phase,
                startedAt: Number(state.active.startedAt || 0),
                phaseStartedAt: Number(state.active.phaseStartedAt || 0),
                progressDeg: roundNumber(state.active.progressDeg || 0, 1),
                targetHeadingDeg: roundNumber(state.active.targetHeadingDeg, 1),
                targetAltFt: Number.isFinite(Number(state.active.targetAltFt)) ? Math.round(Number(state.active.targetAltFt)) : null,
                maxAltDevFt: Math.round(Number(state.active.maxAltDevFt || 0)),
                maxHeadingDevDeg: roundNumber(state.active.maxHeadingDevDeg || 0, 1),
                maxBankDevDeg: roundNumber(state.active.maxBankDevDeg || 0, 1),
                heightLossFt: Math.round(Number(state.active.heightLossFt || 0)),
                abortRecommended: state.active.abortRecommended || null
            } : null
        };
    }

    function sampleFromInput(input = {}) {
        const flightData = input.flightData || {};
        const gps = host.lastLiveGpsPos || {};
        const headingDeg = finiteNumber(input.headingDeg ?? flightData.hdg ?? flightData.heading ?? flightData.trackDeg ?? flightData.trkDeg ?? gps.hdg, null);
        return {
            lat: finiteNumber(input.lat ?? gps.lat, null),
            lon: finiteNumber(input.lon ?? gps.lon, null),
            altFt: finiteNumber(input.altFt ?? flightData.mslFt ?? flightData.altFt ?? flightData.altitudeFt ?? gps.mslFt ?? gps.altFt, null),
            aglFt: finiteNumber(flightData.aglFt ?? input.aglFt, null),
            headingDeg: headingDeg == null ? null : normalizeHeading(headingDeg),
            bankDeg: finiteNumber(flightData.bankDeg ?? input.bankDeg, 0),
            pitchDeg: finiteNumber(flightData.pitchDeg ?? flightData.pitch ?? input.pitchDeg, null),
            iasKts: finiteNumber(flightData.iasKts ?? flightData.ias ?? flightData.indicatedAirspeedKts ?? input.iasKts, null),
            gsKts: finiteNumber(flightData.gsKts ?? flightData.gs ?? flightData.groundSpeed ?? input.gsKts, null),
            vsFpm: finiteNumber(flightData.vsFpm ?? flightData.vs ?? input.vsFpm, 0),
            gForce: finiteNumber(flightData.gForce ?? input.gForce, 1),
            aoaDeg: finiteNumber(flightData.aoaDeg ?? input.aoaDeg, null),
            stallState: toBool(flightData.stallState ?? input.stallState),
            onGround: flightData.onGround === true || input.onGround === true,
            turbulencePct: finiteNumber(flightData.turbulencePct ?? input.turbulencePct, null),
            windKts: finiteNumber(flightData.windKts ?? input.windKts, null),
            departureDistanceNm: finiteNumber(input.departureDistanceNm, null),
            nowMs: finiteNumber(input.nowMs ?? clock.now(), clock.now())
        };
    }

    function toBool(value) {
        if (typeof value === 'boolean') return value;
        if (typeof value === 'number') return value > 0.5;
        const s = String(value || '').trim().toLowerCase();
        return s === '1' || s === 'true' || s === 'yes' || s === 'stall';
    }

    function withTurnRate(state, sample) {
        const prev = state.lastSample || null;
        let turnRateDegSec = null;
        if (prev && Number.isFinite(prev.headingDeg) && Number.isFinite(sample.headingDeg)) {
            const dt = Math.max(0.05, (Number(sample.nowMs) - Number(prev.nowMs || sample.nowMs)) / 1000);
            turnRateDegSec = signedAngleDelta(prev.headingDeg, sample.headingDeg) / dt;
        }
        const next = { ...sample, turnRateDegSec };
        state.lastSample = {
            nowMs: sample.nowMs,
            headingDeg: sample.headingDeg,
            altFt: sample.altFt,
            pitchDeg: sample.pitchDeg
        };
        return next;
    }

    function ensureActiveExercise(recipe, state, sample, events) {
        if (state.satisfied && !state.optionalActive) return null;
        const ex = recipe.exercises[state.activeIndex] || null;
        if (!ex) {
            state.satisfied = true;
            events.push({ type: 'training_complete' });
            return null;
        }
        if (!state.startedAt) {
            state.startedAt = sample.nowMs;
            events.push({ type: 'training_started' });
        }
        if (!state.active || state.active.exerciseId !== ex.id) {
            state.exercises[state.activeIndex].status = 'active';
            state.active = {
                exerciseId: ex.id,
                exerciseType: ex.type,
                label: ex.label,
                phase: 'setup',
                startedAt: sample.nowMs,
                phaseStartedAt: sample.nowMs,
                badSince: 0,
                stableSince: 0,
                cautionAt: {},
                repeats: Math.max(0, Number(state.exercises[state.activeIndex].attempts || 0)),
                startAltFt: Number.isFinite(sample.altFt) ? sample.altFt : 0,
                startHeadingDeg: Number.isFinite(sample.headingDeg) ? sample.headingDeg : 0,
                prevHeadingDeg: Number.isFinite(sample.headingDeg) ? sample.headingDeg : 0,
                maxAltDevFt: 0,
                maxHeadingDevDeg: 0,
                maxBankDevDeg: 0,
                maxG: Number(sample.gForce || 1),
                turnRateStats: { n: 0, sum: 0, squares: 0 },
                evaluation: createEvaluation(sample.nowMs)
            };
            state.exercises[state.activeIndex].attempts += 1;
            events.push({
                type: 'exercise_started',
                exerciseId: ex.id,
                exerciseType: ex.type,
                label: ex.label,
                index: state.activeIndex + 1,
                total: recipe.exercises.length
            });
        }
        return ex;
    }

    function setPhase(active, phase, now, events, extra = {}) {
        if (!active || active.phase === phase) return;
        active.phase = phase;
        active.phaseStartedAt = now;
        active.badSince = 0;
        active.stableSince = 0;
        active.valuesCorrect = null;
        active.valueFeedbackStarted = false;
        active.lastValueDeviationAt = 0;
        events.push({
            type: 'phase_started',
            phase,
            exerciseId: active.exerciseId,
            exerciseType: active.exerciseType,
            label: active.label,
            ...extra
        });
    }

    function badFor(active, bad, now, graceSec) {
        if (!bad) {
            active.badSince = 0;
            return false;
        }
        if (!active.badSince) active.badSince = now;
        return (now - active.badSince) >= Math.max(1, Number(graceSec || DEFAULTS.violationGraceSec)) * 1000;
    }

    function stableFor(active, good, now, stableSec) {
        if (!good) {
            active.stableSince = 0;
            return false;
        }
        if (!active.stableSince) active.stableSince = now;
        return (now - active.stableSince) >= Math.max(1, Number(stableSec || DEFAULTS.stableSec)) * 1000;
    }

    function pushCaution(active, events, kind, now, extra = {}) {
        if (!active || !kind) return;
        if (!active.cautionAt || typeof active.cautionAt !== 'object') active.cautionAt = {};
        const key = String(kind);
        const last = Number(active.cautionAt[key] || 0);
        const minMs = Number(extra.minIntervalMs || 10000);
        if (last && (now - last) < minMs) return;
        active.cautionAt[key] = now;
        events.push({
            type: 'training_caution',
            caution: key,
            exerciseId: active.exerciseId,
            exerciseType: active.exerciseType,
            label: active.label,
            ...extra
        });
    }

    function updateValueFeedback(active, events, good, now, extra = {}) {
        if (!active) return;
        if (good) {
            if (active.valuesCorrect !== true) {
                active.valuesCorrect = true;
                active.valueFeedbackStarted = true;
                events.push({
                    type: 'training_values_correct',
                    exerciseId: active.exerciseId,
                    exerciseType: active.exerciseType,
                    label: active.label,
                    ...extra
                });
            }
            return;
        }
        const last = Number(active.lastValueDeviationAt || 0);
        const firstDue = !active.valueFeedbackStarted
            && (now - Number(active.phaseStartedAt || active.startedAt || now)) >= 10000;
        const leftGoodBand = active.valuesCorrect === true;
        const repeatDue = !!active.valueFeedbackStarted && (!last || (now - last) >= 10000);
        if (!leftGoodBand && !firstDue && !repeatDue) return;
        active.valuesCorrect = false;
        active.valueFeedbackStarted = true;
        active.lastValueDeviationAt = now;
        events.push({
            type: 'training_values_deviation',
            exerciseId: active.exerciseId,
            exerciseType: active.exerciseType,
            label: active.label,
            ...extra
        });
    }

    function resetExerciseStartGate(state, now = 0, instructionDelayMs = 0) {
        state.ready = false;
        state.readyPrompted = false;
        state.startAvailable = false;
        state.preStartStableSince = 0;
        state.nextInstructionAt = Number(now || 0) + Math.max(0, Number(instructionDelayMs || 0));
    }

    function pushGateEvent(state, events, kind, sample, extra = {}) {
        if (!state || !kind) return;
        if (!state.lastGateEventAt || typeof state.lastGateEventAt !== 'object') state.lastGateEventAt = {};
        const now = Number(sample?.nowMs || clock.now());
        const minMs = Number(extra.minIntervalMs || 30000);
        const last = Number(state.lastGateEventAt[kind] || 0);
        if (last && (now - last) < minMs) return;
        state.lastGateEventAt[kind] = now;
        events.push({ type: kind, ...extra });
    }

    // ---- Auswertung (§7a). Reine Rechnung auf dem laufenden Versuch; bleibt klein genug fuer den Checkpoint. ----
    const DIRECTIONS = {
        height: ['high', 'low'], target_altitude: ['high', 'low'], heading: ['right', 'left'], bank: ['steep', 'shallow'],
        speed: ['fast', 'slow'], rollout: ['late', 'early'], g_load: ['high', 'high'], height_loss: ['high', 'high'],
        recovery: ['slow', 'slow']
    };
    const UNITS = { height: 'ft', target_altitude: 'ft', height_loss: 'ft', heading: 'deg', bank: 'deg', rollout: 'deg',
        speed: 'kt', g_load: 'G', recovery: 's' };
    const PLACES = {
        entry: 'beim Einleiten', first_half: 'in der ersten Hälfte', second_half: 'in der zweiten Hälfte',
        rollout: 'beim Ausleiten', throughout: 'über die ganze Übung', hold_initial: 'beim Halten der Ausgangshöhe',
        climb: 'im Steigen', descent: 'im Sinken', level_off: 'beim Abfangen auf der Zielhöhe',
        hold_final: 'beim Halten der neuen Höhe', approach: 'beim Verzögern', hold_to_break: 'kurz vor dem Abkippen',
        recovery: 'beim Abfangen'
    };

    function createEvaluation(now) {
        return { version: GRADING.version, lastAt: Number(now || 0), criteria: {}, points: {}, advised: {},
            turbulentMs: 0, maxTurbulencePct: 0, windSum: 0, windCount: 0 };
    }

    function createTrack() {
        return { max: 0, maxAt: '', over: [false, false, false], run: [0, 0, 0], longest: [0, 0, 0], total: [0, 0, 0], places: {} };
    }

    // Einmal je Messwert: Zeitabstand und Umstaende fortschreiben.
    function beginEvaluation(active, sample) {
        const evaluation = active.evaluation || (active.evaluation = createEvaluation(sample.nowMs));
        const dt = Math.max(0, Math.min(5000, Number(sample.nowMs) - Number(evaluation.lastAt || sample.nowMs)));
        evaluation.lastAt = Number(sample.nowMs);
        if (Number.isFinite(sample.turbulencePct)) {
            evaluation.maxTurbulencePct = Math.max(evaluation.maxTurbulencePct, Math.round(sample.turbulencePct));
            if (sample.turbulencePct >= GRADING.turbulencePct) evaluation.turbulentMs += dt;
        }
        if (Number.isFinite(sample.windKts)) { evaluation.windSum += sample.windKts; evaluation.windCount += 1; }
        return dt;
    }

    function limitFactorsFor(exerciseType, id) {
        return GRADING.criterionLimitFactors[exerciseType]?.[id] || GRADING.limitFactors;
    }

    // deviation: positiv = zu hoch / rechts / zu steil / zu schnell. Beide Seiten laufen getrennt, damit ein
    // einzelner Ausschlag nach oben die laengere Abweichung nach unten nicht ueberdeckt.
    function measure(active, id, deviation, tolerance, place, dt, ratio = Math.abs(deviation) / tolerance) {
        if (!Number.isFinite(deviation) || !Number.isFinite(ratio)) return;
        const both = active.evaluation.criteria[id] || (active.evaluation.criteria[id] = { limit: tolerance, plus: createTrack(), minus: createTrack() });
        const side = deviation >= 0 ? 'plus' : 'minus';
        const factors = limitFactorsFor(active.exerciseType, id);
        for (const key of ['plus', 'minus']) {
            const track = both[key];
            const value = key === side ? ratio : 0;
            for (let k = 0; k < 3; k++) {
                if (value > factors[k]) {
                    if (track.over[k]) {
                        track.run[k] += dt;
                        track.total[k] += dt;
                        track.longest[k] = Math.max(track.longest[k], track.run[k]);
                        if (k === 0) track.places[place] = Number(track.places[place] || 0) + dt;
                    }
                    track.over[k] = true;
                } else {
                    track.over[k] = false;
                    track.run[k] = 0;
                }
            }
            if (key === side && Math.abs(deviation) > track.max) { track.max = Math.abs(deviation); track.maxAt = place; }
        }
    }

    // Einzelwert am Ende eines Abschnitts (Ausleitkurs, Hoehenverlust ...). Der schlechteste Wert bleibt.
    function measurePoint(active, id, deviation, tolerance, place, ratio = Math.abs(deviation) / tolerance) {
        if (!Number.isFinite(deviation) || !Number.isFinite(ratio)) return;
        const last = active.evaluation.points[id];
        if (!last || ratio > last.ratio) active.evaluation.points[id] = { deviation, limit: tolerance, ratio, place };
    }

    function ratioLevel(ratio, factors) {
        return ratio <= factors[0] ? 0 : ratio <= factors[1] ? 1 : ratio <= factors[2] ? 2 : 3;
    }

    function trackLevel(track, exerciseType) {
        const outlierMs = (exerciseType === 'stall_recovery' ? GRADING.stallOutlierSec : GRADING.outlierSec) * 1000;
        const invalidMs = Math.max(outlierMs, GRADING.invalidSec * 1000);
        let level = 0;
        for (let k = 0; k < 3; k++) {
            if (track.longest[k] >= (k === 2 ? invalidMs : outlierMs) || track.total[k] >= GRADING.outlierTotalSec * 1000) level = k + 1;
        }
        return level;
    }

    function trackPlace(track) {
        const total = track.total[0];
        if (!total) return track.maxAt;
        const places = Object.entries(track.places).sort((a, b) => b[1] - a[1]);
        const share = place => Number(track.places[place] || 0) / total;
        if (share('first_half') >= 0.35 && share('second_half') >= 0.35) return 'throughout';
        return places[0]?.[0] || track.maxAt;
    }

    function criterionResult(active, id, main) {
        const both = active.evaluation?.criteria?.[id];
        const point = active.evaluation?.points?.[id];
        const factors = limitFactorsFor(active.exerciseType, id);
        let result = null;
        if (both) {
            const sides = ['plus', 'minus'].map((key, index) => ({ track: both[key], index, level: trackLevel(both[key], active.exerciseType) }));
            sides.sort((a, b) => b.level - a.level || b.track.total[0] - a.track.total[0] || b.track.max - a.track.max);
            const { track, index, level } = sides[0];
            result = { level, deviation: track.max, limit: both.limit, direction: DIRECTIONS[id][index],
                durationSec: Math.round(track.total[0] / 1000), place: trackPlace(track) };
        }
        if (point && (!result || ratioLevel(point.ratio, factors) > result.level)) {
            result = { level: ratioLevel(point.ratio, factors), deviation: Math.abs(point.deviation), limit: point.limit,
                direction: DIRECTIONS[id][point.deviation >= 0 ? 0 : 1], durationSec: 0, place: point.place };
        }
        if (!result) return null;
        // Beim Stroemungsabriss haengt eine Flaeche nach links oder rechts, eine Sollschraeglage gibt es dort nicht.
        const direction = id === 'bank' && active.exerciseType === 'stall_recovery'
            ? (result.direction === 'steep' ? 'left' : 'right') : result.direction;
        return { id, main, grade: GRADING.grades[result.level], maxDeviation: roundNumber(result.deviation, id === 'g_load' ? 2 : 0),
            unit: UNITS[id], limit: result.limit, direction, durationSec: result.durationSec, where: result.place, whereText: PLACES[result.place] || '' };
    }

    const gradeLevel = grade => GRADING.grades.indexOf(grade);

    function buildAttemptReport(active, attempt, now, incomplete = '') {
        const type = active.exerciseType;
        const criteria = [
            ...(GRADING.mainCriteria[type] || []).map(id => criterionResult(active, id, true)),
            ...(GRADING.secondaryCriteria[type] || []).map(id => criterionResult(active, id, false))
        ].filter(Boolean);
        const worst = main => criteria.filter(item => item.main === main).reduce((a, b) => {
            if (!a) return b;
            const diff = gradeLevel(b.grade) - gradeLevel(a.grade);
            return diff > 0 || (diff === 0 && b.maxDeviation / b.limit > a.maxDeviation / a.limit) ? b : a;
        }, null);
        const main = worst(true), secondary = worst(false);
        let level = main ? gradeLevel(main.grade) : 0;
        let decisive = main;
        // Ein Nebenkriterium zieht hoechstens eine Stufe ab und macht allein keinen Versuch ungueltig.
        if (secondary && gradeLevel(secondary.grade) > level && level < 2) { level += 1; decisive = secondary; }
        if (incomplete) level = 3;
        const evaluation = active.evaluation;
        const durationMs = Math.max(0, Number(now) - Number(active.startedAt || now));
        return {
            schema: 'ga.trainingAttemptReport.v1',
            exerciseId: active.exerciseId,
            exerciseType: type,
            attempt,
            startedAt: Number(active.startedAt || 0),
            endedAt: Number(now),
            durationSec: Math.round(durationMs / 1000),
            startAltFt: Math.round(Number(active.startAltFt || 0)),
            startHeadingDeg: Math.round(Number(active.startHeadingDeg || 0)) % 360,
            grade: GRADING.grades[level],
            reason: incomplete || (level > 0 && decisive ? decisive.id : ''),
            incomplete: incomplete || null,
            criteria,
            conditions: {
                turbulent: evaluation.turbulentMs >= Math.max(1000, durationMs * GRADING.turbulenceShare),
                maxTurbulencePct: evaluation.maxTurbulencePct,
                windKts: evaluation.windCount ? Math.round(evaluation.windSum / evaluation.windCount) : null
            }
        };
    }

    // Der beste Versuch je Uebung zaehlt; bei gleicher Note der spaetere.
    function storeReport(rec, report) {
        if (!rec) return;
        const reports = [...(Array.isArray(rec.reports) ? rec.reports : []), report];
        const best = reports.reduce((a, b) => !a || gradeLevel(b.grade) <= gradeLevel(a.grade) ? b : a, null);
        while (reports.length > GRADING.keepReports) reports.splice(reports[0] === best ? 1 : 0, 1);
        rec.reports = reports;
        rec.grade = best.grade;
        rec.bestAttempt = best.attempt;
    }

    function finishAttempt(recipe, state, ex, sample, events, summary = {}, incomplete = '') {
        const rec = state.exercises[state.activeIndex];
        if (!state.active.evaluation) state.active.evaluation = createEvaluation(sample.nowMs);
        const report = buildAttemptReport(state.active, Number(rec?.attempts || 1), sample.nowMs, incomplete);
        storeReport(rec, report);
        if (GRADING.countingGrades.includes(report.grade)) completeExercise(recipe, state, ex, sample, events, summary, report);
        else repeatExercise(state, ex, sample, events, report.reason, report);
    }

    // Der Versuch laeuft weiter. Der Lehrer empfiehlt den Abbruch einmal je Hauptkriterium und nennt den Grund.
    function adviseAbort(active, events) {
        for (const id of GRADING.mainCriteria[active.exerciseType] || []) {
            const both = active.evaluation.criteria[id];
            if (!both || active.evaluation.advised[id]) continue;
            for (const [index, key] of ['plus', 'minus'].entries()) {
                const track = both[key];
                if (trackLevel(track, active.exerciseType) < 3 && track.run[1] < GRADING.adviseAfterSec * 1000) continue;
                active.evaluation.advised[id] = true;
                active.abortRecommended = { criterion: id, direction: DIRECTIONS[id][index] };
                events.push({ type: 'training_abort_recommended', exerciseId: active.exerciseId, exerciseType: active.exerciseType,
                    label: active.label, ...active.abortRecommended });
                break;
            }
        }
    }

    // Fortschritt ohne Fortschritt: Zeit seit der letzten spuerbaren Verbesserung.
    function stuckFor(active, metric, now, minGain = 0.5) {
        const key = active.phase;
        if (active.progressKey !== key || !Number.isFinite(active.bestMetric) || metric > active.bestMetric + minGain) {
            active.progressKey = key;
            active.bestMetric = metric;
            active.progressAt = now;
        }
        return now - Number(active.progressAt || now);
    }

    function repeatExercise(state, ex, sample, events, reason, report = null) {
        const rec = state.exercises[state.activeIndex];
        if (rec) rec.status = 'repeat';
        const active = state.active || {};
        events.push({
            type: 'exercise_repeat_required',
            exerciseId: ex.id,
            exerciseType: ex.type,
            label: ex.label,
            reason: String(reason || 'criteria'),
            grade: report?.grade || 'invalid',
            report,
            attempts: rec?.attempts || 1,
            maxAltDevFt: Math.round(Number(active.maxAltDevFt || 0)),
            maxHeadingDevDeg: roundNumber(active.maxHeadingDevDeg || 0, 1)
        });
        const retryOptional = !!state.optionalActive;
        state.active = null;
        state.lastSample = null;
        state.optionalActive = false;
        if (retryOptional) state.optionalRequested = true;
        resetExerciseStartGate(state, sample.nowMs, 8000);
    }

    // Zurueck zum Plan. Die wiederholte Uebung bleibt geflogen, ihr bester Versuch zaehlt.
    function endRepeat(state) {
        const back = state.repeat;
        if (!back) return false;
        const rec = state.exercises[state.activeIndex];
        if (rec) rec.status = 'complete';
        state.activeIndex = Math.max(0, Math.min(state.exercises.length, Math.round(Number(back.index || 0))));
        state.optionalRequested = !!back.optionalRequested;
        state.optionalActive = false;
        state.repeat = null;
        return true;
    }

    function completeExercise(recipe, state, ex, sample, events, summary = {}, report = null) {
        const rec = state.exercises[state.activeIndex];
        if (rec) {
            rec.status = 'complete';
            // Ein schwaecherer Wiederholungsversuch ersetzt die Werte des besten nicht.
            if (!rec.summary || !report || report.attempt === rec.bestAttempt) rec.summary = {
                ...summary,
                completedAt: sample.nowMs
            };
        }
        events.push({
            type: 'exercise_pass_clean',
            exerciseId: ex.id,
            exerciseType: ex.type,
            label: ex.label,
            index: state.activeIndex + 1,
            total: recipe.exercises.length,
            summary,
            grade: report?.grade || null,
            bestGrade: rec?.grade || null,
            repeated: !!state.repeat,
            report
        });
        state.active = null;
        state.lastSample = null;
        if (endRepeat(state)) {
            resetExerciseStartGate(state, sample.nowMs);
            return;
        }
        state.activeIndex = nextOpenIndex(state);
        state.optionalActive = false;
        const flownCount = state.exercises.filter(isFlown).length;
        const requiredCount = Math.max(1, Math.min(recipe.exercises.length, Math.round(Number(recipe.requiredCount || DEFAULTS.requiredExerciseCount))));
        if (!state.requiredComplete && flownCount >= requiredCount) {
            state.requiredComplete = true;
            state.satisfied = true;
            events.push({
                type: 'training_required_complete',
                completedCount: flownCount,
                requiredCount,
                remainingOptional: Math.max(0, recipe.exercises.length - flownCount)
            });
            return;
        }
        if (state.activeIndex < recipe.exercises.length) {
            resetExerciseStartGate(state, sample.nowMs);
        }
        if (state.activeIndex >= recipe.exercises.length) {
            state.satisfied = true;
            events.push({ type: 'training_complete' });
        }
    }

    function updateCommonMetrics(active, sample) {
        if (!active) return;
        if (Number.isFinite(sample.altFt)) {
            active.maxAltDevFt = Math.max(Number(active.maxAltDevFt || 0), Math.abs(sample.altFt - Number(active.startAltFt || sample.altFt)));
            if (Number.isFinite(Number(active.targetAltFt))) {
                active.maxTargetAltDevFt = Math.max(Number(active.maxTargetAltDevFt || 0), Math.abs(sample.altFt - Number(active.targetAltFt)));
            }
        }
        if (Number.isFinite(sample.headingDeg)) {
            const ref = Number.isFinite(Number(active.targetHeadingDeg)) ? Number(active.targetHeadingDeg) : Number(active.startHeadingDeg || sample.headingDeg);
            active.maxHeadingDevDeg = Math.max(Number(active.maxHeadingDevDeg || 0), angleDiffAbs(sample.headingDeg, ref));
        }
        if (Number.isFinite(sample.gForce)) active.maxG = Math.max(Number(active.maxG || 1), sample.gForce);
    }

    // Shared by the detector and Tracker guidance, using normalized exercise limits.
    function altitudeStepChecks(ex, active, sample) {
        const altTarget = ['hold_final', 'altitude_change'].includes(active.phase) ? active.targetAltFt : active.startAltFt;
        const heading = sample.headingDeg ?? sample.hdg;
        const heightOk = Number.isFinite(sample.altFt) && Math.abs(sample.altFt - altTarget) <= ex.maxAltitudeDeltaFt;
        const headingOk = Number.isFinite(heading) && angleDiffAbs(heading, active.startHeadingDeg) <= ex.maxHeadingDeltaDeg;
        const bankOk = Number.isFinite(sample.bankDeg) && Math.abs(sample.bankDeg) <= ex.maxBankDeg;
        const speedOk = !Number.isFinite(active.refIasKts) || (Number.isFinite(sample.iasKts)
            && Math.abs(sample.iasKts - active.refIasKts) <= ex.speedToleranceKts);
        const levelVsOk = Number.isFinite(sample.vsFpm) && Math.abs(sample.vsFpm) <= 350;
        const changeVsOk = Number.isFinite(sample.vsFpm) && Math.abs(sample.vsFpm) <= ex.maxVsFpm + 250;
        // Im Steigen und Sinken zaehlt die Fahrt nicht. Der Abschnitt endet mit gehaltener Zielhoehe;
        // Kurs und Schraeglage gehen in Anzeige und Note ein, halten ihn aber nicht auf.
        return { height: heightOk, heading: headingOk, bank: bankOk, speed: speedOk,
            change: headingOk && bankOk && changeVsOk,
            levelOff: heightOk && levelVsOk };
    }

    const roundTo = (value, step) => Math.round(Number(value || 0) / step) * step;

    // Hoehe auf 50 ft, Kurs auf 5 Grad: Werte, die ein Lehrer ansagt und ein Pilot abliest.
    function captureReference(active, sample) {
        active.startAltFt = roundTo(sample.altFt, GRADING.referenceAltitudeStepFt);
        active.startHeadingDeg = normalizeHeading(roundTo(sample.headingDeg, GRADING.referenceHeadingStepDeg));
    }

    function phaseSeconds(active, now) {
        return (now - Number(active.phaseStartedAt || now)) / 1000;
    }

    function tickAltitudeStep(recipe, state, ex, sample, events) {
        const active = state.active;
        const now = sample.nowMs;
        updateCommonMetrics(active, sample);
        const dir = ex.direction === 'descent' ? -1 : 1;
        if (active.phase === 'setup') {
            active.altitudeStepRulesVersion = 2;
            captureReference(active, sample);
            active.refIasKts = Number.isFinite(sample.iasKts) ? sample.iasKts : null;
            active.targetAltFt = active.startAltFt + dir * Number(ex.altitudeStepFt || 500);
            setPhase(active, 'hold_initial', now, events, { targetAltFt: active.startAltFt });
            return;
        }
        const dt = beginEvaluation(active, sample);
        const signedHeading = signedAngleDelta(active.startHeadingDeg, sample.headingDeg);
        const headingDev = Math.abs(signedHeading);
        const bank = Math.abs(Number(sample.bankDeg || 0));
        const criteria = altitudeStepChecks(ex, active, sample);
        const summary = () => ({
            maxAltitudeDeviationFt: Math.round(Number(active.maxTargetAltDevFt || active.maxAltDevFt || 0)),
            maxHeadingDeviationDeg: roundNumber(active.maxHeadingDevDeg || 0, 1),
            speedReferenceKts: Number.isFinite(active.refIasKts) ? roundNumber(active.refIasKts, 1) : null
        });
        if (active.phase === 'hold_initial' || active.phase === 'hold_final') {
            const altDev = sample.altFt - (active.phase === 'hold_final' ? active.targetAltFt : active.startAltFt);
            measure(active, 'height', altDev, ex.maxAltitudeDeltaFt, active.phase, dt);
            measure(active, 'heading', signedHeading, ex.maxHeadingDeltaDeg, active.phase, dt);
            // Nach dem Hoehenwechsel braucht das Flugzeug Zeit, die alte Fahrt wieder aufzubauen.
            const settled = active.phase === 'hold_initial'
                || phaseSeconds(active, now) >= Math.min(GRADING.speedSettleSec, Number(ex.holdSec || 60) / 2);
            if (settled && Number.isFinite(active.refIasKts) && Number.isFinite(sample.iasKts)) {
                measure(active, 'speed', sample.iasKts - active.refIasKts, ex.speedToleranceKts, active.phase, dt);
            }
            adviseAbort(active, events);
            updateValueFeedback(active, events, criteria.height && criteria.heading && criteria.bank && criteria.speed, now, {
                altDevFt: Math.round(Math.abs(altDev)),
                headingDevDeg: roundNumber(headingDev, 1),
                bankDeg: roundNumber(bank, 1)
            });
            // Die Haltezeit laeuft durch. Abweichungen stehen in der Note.
            if (phaseSeconds(active, now) >= Number(ex.holdSec || 60)) {
                if (active.phase === 'hold_initial') setPhase(active, 'altitude_change', now, events, { targetAltFt: active.targetAltFt });
                else finishAttempt(recipe, state, ex, sample, events, summary());
            }
            return;
        }
        if (active.phase === 'altitude_change') {
            const vs = Math.abs(Number(sample.vsFpm || 0));
            const targetDev = sample.altFt - active.targetAltFt;
            const beyond = targetDev * dir;
            const tolerance = Number(ex.maxAltitudeDeltaFt || 100);
            const place = ex.direction === 'descent' ? 'descent' : 'climb';
            measure(active, 'heading', signedHeading, ex.maxHeadingDeltaDeg, place, dt);
            if (beyond >= -tolerance) active.targetCaptured = true;
            if (active.targetCaptured) measure(active, 'target_altitude', targetDev, tolerance, 'level_off', dt);
            adviseAbort(active, events);
            if (Math.abs(targetDev) <= Math.max(90, tolerance * 2.2) && vs > 350) pushCaution(active, events, 'leveloff', now, { targetDevFt: Math.round(Math.abs(targetDev)), minIntervalMs: 20000 });
            updateValueFeedback(active, events, criteria.change, now, {
                targetAltDevFt: Math.round(Math.abs(targetDev)),
                headingDevDeg: roundNumber(headingDev, 1),
                vsFpm: Math.round(vs)
            });
            if (vs > 350) active.levelSince = 0;
            else if (!active.levelSince) active.levelSince = now;
            // Neben der Zielhoehe abgefangen, aber erkennbar am Ende des Wechsels.
            const offTarget = !criteria.height && active.levelSince
                && now - active.levelSince >= GRADING.offTargetLevelSec * 1000
                && beyond >= -Math.min(tolerance * GRADING.limitFactors[2], Number(ex.altitudeStepFt || 500) * 0.6);
            if (stableFor(active, criteria.levelOff, now, ex.stableSec) || offTarget) {
                if (offTarget) measurePoint(active, 'target_altitude', targetDev, tolerance, 'level_off');
                active.maxTargetAltDevFt = 0;
                setPhase(active, 'hold_final', now, events, { targetAltFt: active.targetAltFt });
            } else if (stuckFor(active, -Math.abs(targetDev), now) >= GRADING.altitudeStuckSec * 1000
                || phaseSeconds(active, now) >= GRADING.phaseLimitSec) {
                finishAttempt(recipe, state, ex, sample, events, summary(), 'target_not_reached');
            }
        }
    }

    function turnPlace(active, targetDeg) {
        if (active.phase === 'entry' || active.progressDeg < 20) return 'entry';
        if (active.phase === 'rollout') return 'rollout';
        return active.progressDeg < targetDeg / 2 ? 'first_half' : 'second_half';
    }

    function turnSummary(ex, active, rolloutError) {
        const { n, sum, squares } = active.turnRateStats || { n: 0, sum: 0, squares: 0 };
        const avg = n ? sum / n : null;
        return {
            targetBankDeg: Number(ex.targetBankDeg || 30),
            maxAltitudeDeviationFt: Math.round(Number(active.maxAltDevFt || 0)),
            maxBankDeviationDeg: roundNumber(active.maxBankDevDeg || 0, 1),
            rolloutHeadingErrorDeg: roundNumber(Math.abs(rolloutError), 1),
            turnRateAvgDegSec: avg == null ? null : roundNumber(avg, 2),
            turnRateStdDevDegSec: avg == null ? null : roundNumber(Math.sqrt(Math.max(0, squares / n - avg * avg)), 2)
        };
    }

    function tickConstantTurn(recipe, state, ex, sample, events, targetDeg) {
        const active = state.active;
        const now = sample.nowMs;
        updateCommonMetrics(active, sample);
        const absBank = Math.abs(Number(sample.bankDeg || 0));
        // MSFS bank is positive to the left; heading grows to the right.
        const sign = Number(sample.bankDeg || 0) >= 0 ? -1 : 1;
        const wantedDirection = ex.direction === 'left' ? -1 : (ex.direction === 'right' ? 1 : 0);
        if (active.phase === 'setup') {
            active.turnDirectionConvention = 'msfs-bank-positive-left-v1';
            captureReference(active, sample);
            active.targetHeadingDeg = normalizeHeading(active.startHeadingDeg + targetDeg);
            active.progressDeg = 0;
            active.maxBankDevDeg = 0;
            setPhase(active, 'entry', now, events, { targetBankDeg: ex.targetBankDeg, targetHeadingDeg: active.targetHeadingDeg });
            return;
        }
        const dt = beginEvaluation(active, sample);
        const altDev = sample.altFt - active.startAltFt;
        const tolerance = Number(ex.maxAltitudeDeltaFt || 100);
        const maxG = Number(ex.maxG || 2.2);
        const gForce = Number(sample.gForce || 1);
        const rolloutTolerance = Number(ex.rolloutHeadingToleranceDeg || 10);
        const level = absBank <= Number(ex.rolloutBankDeg || 12);
        const finish = (incomplete = '') => {
            const error = Number(active.progressDeg || 0) - targetDeg;
            if (!incomplete) measurePoint(active, 'rollout', error, rolloutTolerance, 'rollout');
            finishAttempt(recipe, state, ex, sample, events, turnSummary(ex, active, error), incomplete);
        };
        const measureCommon = () => {
            const place = turnPlace(active, targetDeg);
            measure(active, 'height', altDev, tolerance, place, dt);
            measure(active, 'g_load', gForce - maxG > 0 ? gForce - maxG : 0, maxG, place, dt,
                gForce <= maxG ? 0 : 1 + (gForce - maxG) / GRADING.gStep);
            return place;
        };
        if (active.phase === 'entry') {
            measureCommon();
            const entryOk = absBank >= Number(ex.minEntryBankDeg || 20) && (!wantedDirection || wantedDirection === sign);
            if (!entryOk && phaseSeconds(active, now) > 8) {
                pushCaution(active, events, 'bank', now, { targetBankDeg: Number(ex.targetBankDeg || 30) });
            }
            if (entryOk) {
                active.direction = wantedDirection || sign;
                active.prevHeadingDeg = sample.headingDeg;
                // Der festgelegte Startkurs ist gerundet, der Bogen zaehlt trotzdem ab ihm.
                active.progressDeg = signedAngleDelta(active.startHeadingDeg, sample.headingDeg) * active.direction;
                setPhase(active, 'turning', now, events, { direction: active.direction > 0 ? 'right' : 'left' });
            } else if (phaseSeconds(active, now) >= GRADING.entrySec) finish('not_started');
            else adviseAbort(active, events);
            return;
        }
        // Rueckwaerts gedrehte Grade nimmt der Bogen wieder zurueck.
        active.progressDeg = Number(active.progressDeg || 0)
            + signedAngleDelta(active.prevHeadingDeg, sample.headingDeg) * Number(active.direction || 1);
        active.prevHeadingDeg = sample.headingDeg;
        const bankDev = -Number(sample.bankDeg || 0) * Number(active.direction || 1) - Number(ex.targetBankDeg || 30);
        if (active.phase === 'turning') {
            const rolling = active.progressDeg >= targetDeg - GRADING.rolloutLeadDeg;
            const place = measureCommon();
            if (!rolling || bankDev > 0) {
                measure(active, 'bank', bankDev, Number(ex.bankToleranceDeg || DEFAULTS.bankToleranceDeg), place, dt);
                active.maxBankDevDeg = Math.max(Number(active.maxBankDevDeg || 0), Math.abs(bankDev));
            }
            const rate = Math.abs(Number(sample.turnRateDegSec));
            if (Number.isFinite(sample.turnRateDegSec) && rate >= 0.1) {
                const stats = active.turnRateStats || (active.turnRateStats = { n: 0, sum: 0, squares: 0 });
                stats.n += 1; stats.sum += rate; stats.squares += rate * rate;
            }
            updateValueFeedback(active, events, Math.abs(altDev) <= tolerance
                && Math.abs(bankDev) <= Number(ex.bankToleranceDeg || DEFAULTS.bankToleranceDeg) && gForce <= maxG, now, {
                altDevFt: Math.round(Math.abs(altDev)),
                bankDevDeg: roundNumber(Math.abs(bankDev), 1),
                targetBankDeg: Number(ex.targetBankDeg || 30)
            });
            adviseAbort(active, events);
            if (rolling && active.progressDeg < targetDeg - GRADING.rolloutWindowDeg) pushCaution(active, events, 'rollout_soon', now, { targetHeadingDeg: active.targetHeadingDeg, minIntervalMs: 30000 });
            if (active.progressDeg >= targetDeg - GRADING.rolloutWindowDeg) {
                setPhase(active, 'rollout', now, events, { targetHeadingDeg: active.targetHeadingDeg });
            } else if (stableFor(active, level, now, rolling ? GRADING.levelConfirmSec : GRADING.levelAbandonSec)) {
                finish(rolling ? '' : 'not_finished');
                return;
            } else if (stuckFor(active, active.progressDeg, now) >= GRADING.turnStuckSec * 1000
                || phaseSeconds(active, now) >= GRADING.phaseLimitSec) {
                finish('not_finished');
                return;
            } else return;
        } else if (active.phase === 'rollout') measureCommon();
        if (active.phase === 'rollout') {
            const error = active.progressDeg - targetDeg;
            if (!level || Math.abs(error) > rolloutTolerance) pushCaution(active, events, 'rollout', now, { headingDevDeg: roundNumber(Math.abs(error), 1), bankDeg: roundNumber(absBank, 1) });
            adviseAbort(active, events);
            if (error > Math.max(Number(ex.maxOvershootDeg || 30), rolloutTolerance * limitFactorsFor(active.exerciseType, 'rollout')[2])) finish('no_rollout');
            else if (stableFor(active, level, now, ex.stableSec) || phaseSeconds(active, now) >= GRADING.rolloutSec) finish();
        }
    }

    function tickStallRecovery(recipe, state, ex, sample, events) {
        const active = state.active;
        const now = sample.nowMs;
        updateCommonMetrics(active, sample);
        if (active.phase === 'setup') {
            active.stallPitchConvention = 'msfs-pitch-positive-down-v1';
            captureReference(active, sample);
            active.refIasKts = Number.isFinite(sample.iasKts) ? sample.iasKts : null;
            active.aoaPeak = Number.isFinite(sample.aoaDeg) ? sample.aoaDeg : null;
            active.pitchBeforeBreakDeg = Number.isFinite(sample.pitchDeg) ? sample.pitchDeg : null;
            setPhase(active, 'stabilize', now, events);
            return;
        }
        const dt = beginEvaluation(active, sample);
        const signedAlt = sample.altFt - active.startAltFt;
        const signedHeading = signedAngleDelta(active.startHeadingDeg, sample.headingDeg);
        const altDev = Math.abs(signedAlt);
        const headingDev = Math.abs(signedHeading);
        const absBank = Math.abs(Number(sample.bankDeg || 0));
        const altTolerance = Number(ex.preBreakAltitudeToleranceFt || 100);
        const bankTolerance = Number(ex.maxBankBeforeBreakDeg || 15);
        active.maxBankDevDeg = Math.max(Number(active.maxBankDevDeg || 0), absBank);
        const summary = () => ({
            heightLossFt: Math.round(Number(active.heightLossFt || 0)),
            aoaPeakDeg: Number.isFinite(active.aoaPeak) ? roundNumber(active.aoaPeak, 1) : null,
            maxBankDeg: roundNumber(Number(active.maxBankDevDeg || 0), 1),
            referenceIasKts: Number.isFinite(active.refIasKts) ? roundNumber(active.refIasKts, 1) : null
        });
        if (Number.isFinite(sample.aoaDeg)) active.aoaPeak = Math.max(Number(active.aoaPeak || sample.aoaDeg), sample.aoaDeg);
        if (active.phase === 'stabilize') {
            const stable = altDev <= 60 && headingDev <= 8 && absBank <= 8;
            if (!stable) pushCaution(active, events, 'stall_setup', now, { altDevFt: Math.round(altDev), headingDevDeg: roundNumber(headingDev, 1), bankDeg: roundNumber(absBank, 1) });
            if (stableFor(active, stable, now, ex.setupStableSec)) {
                setPhase(active, 'approach', now, events);
                active.minIasKts = null;
            } else {
                if (phaseSeconds(active, now) >= GRADING.stallSetupSec) finishAttempt(recipe, state, ex, sample, events, summary(), 'not_stable');
                return;
            }
        }
        if (active.phase === 'approach' || active.phase === 'hold_to_break') {
            const place = active.phase;
            const bankLimit = bankTolerance + (place === 'hold_to_break' ? 12 : 0);
            measure(active, 'height', signedAlt, altTolerance, place, dt);
            measure(active, 'heading', signedHeading, Number(ex.maxHeadingDriftDeg || 15), place, dt);
            measure(active, 'bank', Number(sample.bankDeg || 0), bankTolerance, place, dt, absBank / bankLimit);
            adviseAbort(active, events);
            if (altDev > altTolerance * 0.6) pushCaution(active, events, 'stall_hold_altitude', now, { altDevFt: Math.round(altDev) });
            if (absBank > Math.max(place === 'approach' ? 8 : 10, bankTolerance * 0.75)) pushCaution(active, events, 'stall_wings_level', now, { bankDeg: roundNumber(absBank, 1) });
            // Langsamer Fahrtabbau ist gewollt: Die Zeit laeuft nur, wenn die Fahrt nicht mehr sinkt.
            if (Number.isFinite(sample.iasKts)
                && (!Number.isFinite(active.minIasKts) || sample.iasKts <= active.minIasKts - 0.5)) {
                active.minIasKts = sample.iasKts;
                active.speedFellAt = now;
            }
            if (!Number.isFinite(active.minIasKts) && !active.speedFellAt) active.speedFellAt = now;
        }
        const speedStuck = now - Number(active.speedFellAt || now) >= GRADING.speedStuckSec * 1000;
        if (active.phase === 'approach') {
            const iasDrop = Number.isFinite(active.refIasKts) && Number.isFinite(sample.iasKts)
                ? active.refIasKts - sample.iasKts
                : 0;
            const nearStall = sample.stallState || (Number.isFinite(sample.aoaDeg) && sample.aoaDeg >= Number(ex.targetAoaDeg || 12) - 1) || iasDrop >= 15;
            if (nearStall) {
                active.stallEntryAltFt = Number(sample.altFt || active.startAltFt || 0);
                active.stallEntryPitchDeg = Number.isFinite(sample.pitchDeg) ? sample.pitchDeg : null;
                setPhase(active, 'hold_to_break', now, events);
            } else if (speedStuck) finishAttempt(recipe, state, ex, sample, events, summary(), 'speed_not_falling');
            return;
        }
        if (active.phase === 'hold_to_break') {
            // MSFS pitch grows when the nose drops.
            const pitchDrop = Number.isFinite(active.stallEntryPitchDeg) && Number.isFinite(sample.pitchDeg)
                ? sample.pitchDeg - active.stallEntryPitchDeg
                : 0;
            const altDrop = Number(active.stallEntryAltFt || active.startAltFt || sample.altFt || 0) - Number(sample.altFt || 0);
            const cues = [
                sample.stallState || (Number.isFinite(sample.aoaDeg) && sample.aoaDeg >= Number(ex.targetAoaDeg || 12)),
                Number(sample.vsFpm || 0) <= -650,
                pitchDrop >= 4,
                absBank >= 18,
                altDrop >= 40
            ].filter(Boolean).length;
            if (cues >= 2) {
                active.breakAltFt = Number(sample.altFt || active.stallEntryAltFt || active.startAltFt || 0);
                active.minAltAfterBreakFt = active.breakAltFt;
                active.breakAt = now;
                active.stallCleared = false;
                active.secondaryStalls = 0;
                events.push({
                    type: 'stall_break_detected',
                    exerciseId: ex.id,
                    exerciseType: ex.type,
                    label: ex.label
                });
                setPhase(active, 'recovery', now, events);
            } else if (speedStuck) finishAttempt(recipe, state, ex, sample, events, summary(), 'speed_not_falling');
            return;
        }
        if (active.phase === 'recovery') {
            if (Number.isFinite(sample.altFt)) {
                active.minAltAfterBreakFt = Math.min(Number(active.minAltAfterBreakFt || sample.altFt), sample.altFt);
                active.heightLossFt = Math.max(0, Number(active.breakAltFt || sample.altFt) - active.minAltAfterBreakFt);
            }
            measure(active, 'bank', Number(sample.bankDeg || 0), bankTolerance, 'recovery', dt, absBank / (bankTolerance + 12));
            const aoaOk = !Number.isFinite(sample.aoaDeg) || sample.aoaDeg <= Number(ex.targetAoaDeg || 12) - 2;
            if (!sample.stallState && aoaOk) active.stallCleared = true;
            else if (sample.stallState && active.stallCleared) { active.stallCleared = false; active.secondaryStalls = Number(active.secondaryStalls || 0) + 1; }
            const recovered = !sample.stallState
                && aoaOk
                && absBank <= Number(ex.maxRecoveryBankDeg || 12)
                && Number(sample.vsFpm || 0) > -250;
            if (sample.stallState || !aoaOk) pushCaution(active, events, 'stall_secondary', now, { aoaDeg: roundNumber(sample.aoaDeg, 1) });
            if (absBank > Number(ex.maxRecoveryBankDeg || 12)) pushCaution(active, events, 'stall_wings_level', now, { bankDeg: roundNumber(absBank, 1) });
            if (Number(sample.vsFpm || 0) <= -450) pushCaution(active, events, 'stall_stop_sink', now, { vsFpm: Math.round(Number(sample.vsFpm || 0)) });
            if (!recovered) pushCaution(active, events, 'stall_recovery', now);
            const done = stableFor(active, recovered, now, ex.recoveryStableSec);
            if (done || phaseSeconds(active, now) >= GRADING.recoveryLimitSec) {
                measurePoint(active, 'height_loss', Number(active.heightLossFt || 0), GRADING.heightLossFt, 'recovery');
                const recoverySec = (Number(active.stableSince || now) - Number(active.breakAt || now)) / 1000;
                // Erneuter Stroemungsabriss beim Abfangen: eine Stufe schlechter, ab dem zweiten zwei.
                measurePoint(active, 'recovery', recoverySec, GRADING.recoverySec, 'recovery',
                    Math.max(recoverySec / GRADING.recoverySec, active.secondaryStalls ? 0.5 + Math.min(2, active.secondaryStalls) : 0));
                finishAttempt(recipe, state, ex, sample, events, { ...summary(), secondaryStalls: Number(active.secondaryStalls || 0) }, done ? '' : 'not_recovered');
            }
        }
    }

    function tickState(recipeRaw, stateRaw, sampleRaw) {
        const recipe = normalizeRecipe(recipeRaw);
        if (!recipe) return { handled: false, state: stateRaw || null, events: [], satisfied: false, progress: null };
        const state = stateRaw || createInitialState(recipe);
        state.recipe = recipe;
        state.requiredCount = Number(recipe.requiredCount || DEFAULTS.requiredExerciseCount);
        if (state.recipeKey !== recipe.key) return tickState(recipe, createInitialState(recipe), sampleRaw);
        const sample = withTurnRate(state, sampleRaw?.flightData ? sampleFromInput(sampleRaw) : sampleRaw);
        const events = [];
        if (sample.onGround || !Number.isFinite(sample.altFt) || !Number.isFinite(sample.headingDeg)) {
            state.updatedAt = Number(sample.nowMs || clock.now());
            return { handled: true, state, events, satisfied: !!state.requiredComplete, progress: snapshotState(state), recipe };
        }
        if (state.ended) {
            state.updatedAt = Number(sample.nowMs || clock.now());
            return { handled: true, state, events, satisfied: true, progress: snapshotState(state), recipe };
        }
        if (!state.departureGatePassed) {
            const minDepartureDistanceNm = Number(recipe.minDepartureDistanceNm || 0);
            if (minDepartureDistanceNm <= 0 || (Number.isFinite(sample.departureDistanceNm) && sample.departureDistanceNm >= minDepartureDistanceNm)) {
                state.departureGatePassed = true;
            } else {
                state.updatedAt = Number(sample.nowMs || clock.now());
                return { handled: true, state, events, satisfied: false, progress: snapshotState(state), recipe };
            }
        }
        if (state.requiredComplete && !state.optionalRequested && !state.active) {
            state.updatedAt = Number(sample.nowMs || clock.now());
            return { handled: true, state, events, satisfied: true, progress: snapshotState(state), recipe };
        }
        const nextEx = recipe.exercises[state.activeIndex] || null;
        if (!nextEx) {
            state.satisfied = true;
            state.requiredComplete = true;
            events.push({ type: 'training_complete' });
            state.updatedAt = Number(sample.nowMs || clock.now());
            return { handled: true, state, events, satisfied: true, progress: snapshotState(state), recipe };
        }
        const agl = Number(sample.aglFt);
        const minAgl = Math.max(minimumAglFt(recipe, nextEx, !state.active),
            !state.ready && !state.requiredComplete ? readyMinimumAglFt(recipe) : 0);
        const low = Number.isFinite(agl) && agl < minAgl;
        if (state.active && !low) state.active.lowSince = 0;
        if (state.active && low) {
            // Erst Hinweis, dann Frist. Beim Stroemungsabriss bleibt die Sicherheitshoehe streng.
            if (!state.active.lowSince) state.active.lowSince = sample.nowMs;
            const strict = nextEx.type === 'stall_recovery';
            if (strict || agl <= minAgl - GRADING.lowAglFt || sample.nowMs - state.active.lowSince >= GRADING.lowAglSec * 1000) {
                finishAttempt(recipe, state, nextEx, sample, events, {}, 'safety_altitude');
                state.updatedAt = Number(sample.nowMs || clock.now());
                state.events = events;
                return { handled: true, state, events, satisfied: !!state.requiredComplete, progress: snapshotState(state), recipe };
            }
            pushGateEvent(state, events, 'training_low_altitude', sample, { exerciseId: nextEx.id, exerciseType: nextEx.type,
                label: nextEx.label, minAglFt: minAgl, minIntervalMs: 15000 });
        } else if (low) {
            state.ready = false;
            state.startAvailable = false;
            state.preStartStableSince = 0;
            pushGateEvent(state, events, 'training_wait_altitude', sample, {
                exerciseId: nextEx.id,
                exerciseType: nextEx.type,
                label: nextEx.label,
                minAglFt: minAgl
            });
            state.updatedAt = Number(sample.nowMs || clock.now());
            state.events = events;
            return { handled: true, state, events, satisfied: !!state.requiredComplete, progress: snapshotState(state), recipe };
        }
        const waitingForExerciseStart = !state.ready && (!state.requiredComplete || state.optionalRequested);
        if (waitingForExerciseStart) {
            if (!state.readyPrompted) {
                if (sample.nowMs < Number(state.nextInstructionAt || 0)) {
                    state.updatedAt = Number(sample.nowMs || clock.now());
                    return { handled: true, state, events, satisfied: !!state.requiredComplete, progress: snapshotState(state), recipe };
                }
                events.push({
                    type: 'exercise_instruction',
                    exerciseId: nextEx.id,
                    exerciseType: nextEx.type,
                    inflightTip: String(nextEx.inflightTip || '').trim().slice(0,600),
                    label: nextEx.label,
                    targetBankDeg: Number.isFinite(Number(nextEx.targetBankDeg)) ? Number(nextEx.targetBankDeg) : null,
                    altitudeStepFt: Number.isFinite(Number(nextEx.altitudeStepFt)) ? Number(nextEx.altitudeStepFt) : null,
                    retry: Number(state.exercises?.[state.activeIndex]?.attempts || 0) > 0,
                    index: state.activeIndex + 1,
                    total: recipe.exercises.length
                });
                state.readyPrompted = true;
            }
            const startBankLimit = nextEx.type === 'altitude_step_hold' ? nextEx.maxBankDeg : 8;
            const stable = Math.abs(Number(sample.bankDeg || 0)) <= startBankLimit
                && Math.abs(Number(sample.vsFpm || 0)) <= 350;
            if (stable) {
                if (!state.preStartStableSince) state.preStartStableSince = sample.nowMs;
                if (!state.startAvailable && (sample.nowMs - state.preStartStableSince) >= 3000) {
                    state.startAvailable = true;
                    events.push({ type: 'training_start_available', exerciseId: nextEx.id, exerciseType: nextEx.type, label: nextEx.label });
                }
            } else {
                state.preStartStableSince = 0;
                state.startAvailable = false;
            }
            state.updatedAt = Number(sample.nowMs || clock.now());
            state.events = events;
            return { handled: true, state, events, satisfied: false, progress: snapshotState(state), recipe };
        }
        if (state.requiredComplete && state.optionalRequested && state.ready && !state.active) {
            state.optionalRequested = false;
            state.optionalActive = true;
            events.push({
                type: 'training_optional_started',
                exerciseId: nextEx.id,
                exerciseType: nextEx.type,
                label: nextEx.label
            });
        }
        const ex = ensureActiveExercise(recipe, state, sample, events);
        if (!ex) {
            state.updatedAt = Number(sample.nowMs || clock.now());
            return { handled: true, state, events, satisfied: !!state.requiredComplete, progress: snapshotState(state), recipe };
        }
        if (ex.type === 'altitude_step_hold') tickAltitudeStep(recipe, state, ex, sample, events);
        else if (ex.type === 'constant_bank_360') tickConstantTurn(recipe, state, ex, sample, events, 360);
        else if (ex.type === 'turn_180') tickConstantTurn(recipe, state, ex, sample, events, 180);
        else if (ex.type === 'stall_recovery') tickStallRecovery(recipe, state, ex, sample, events);
        state.updatedAt = Number(sample.nowMs || clock.now());
        state.events = events;
        return { handled: true, state, events, satisfied: !!state.requiredComplete, progress: snapshotState(state), recipe };
    }

    function getMissionRecipe(missionData = null, passenger = null) {
        const md = missionData || activeMissionDataFromHost();
        const pax = passenger || md?.passenger || host.activePassenger || null;
        return normalizeRecipe(null, md, pax);
    }

    function tick(input = {}) {
        const recipe = getMissionRecipe(input.missionData || null, input.passenger || null);
        if (!recipe) {
            if (activeRecipeKey) reset('no-active-training');
            return { handled: false, events: [], satisfied: false, progress: null };
        }
        if (!activeState || activeRecipeKey !== recipe.key || activeState.recipeKey !== recipe.key) {
            activeState = createInitialState(recipe);
            activeRecipeKey = recipe.key;
        }
        const result = tickState(recipe, activeState, sampleFromInput(input));
        activeState = result.state;
        return { ...result, recipe, progress: snapshotState(activeState) };
    }

    function restoreProgress(progress = null, missionData = null, passenger = null) {
        const recipe = getMissionRecipe(missionData, passenger);
        if (!recipe || !progress) return false;
        activeState = hydrateState(recipe, progress);
        activeRecipeKey = recipe.key;
        return true;
    }

    function reset() {
        activeRecipeKey = '';
        activeState = null;
    }

    function ensureStateForControl(missionData = null, passenger = null) {
        const recipe = getMissionRecipe(missionData, passenger);
        if (!recipe) return null;
        if (!activeState || activeRecipeKey !== recipe.key || activeState.recipeKey !== recipe.key) {
            activeState = createInitialState(recipe);
            activeRecipeKey = recipe.key;
        }
        activeState.recipe = recipe;
        activeState.requiredCount = Number(recipe.requiredCount || DEFAULTS.requiredExerciseCount);
        return { recipe, state: activeState };
    }

    function signalReady(missionData = null, passenger = null) {
        const ctx = ensureStateForControl(missionData, passenger);
        if (!ctx) return { ok: false, reason: 'no_training' };
        if (ctx.state.ended) return { ok: false, reason: 'ended', state: snapshotState(ctx.state), recipe: ctx.recipe };
        if (ctx.state.active) return { ok: false, reason: 'active', state: snapshotState(ctx.state), recipe: ctx.recipe };
        if (ctx.state.requiredComplete && !ctx.state.optionalRequested) return { ok: false, reason: 'required_complete', state: snapshotState(ctx.state), recipe: ctx.recipe };
        if (!ctx.state.departureGatePassed) return { ok: false, reason: 'departure_distance', state: snapshotState(ctx.state), recipe: ctx.recipe };
        if (!ctx.state.readyPrompted) return { ok: false, reason: 'not_briefed', state: snapshotState(ctx.state), recipe: ctx.recipe };
        if (!ctx.state.startAvailable) return { ok: false, reason: 'not_stable', state: snapshotState(ctx.state), recipe: ctx.recipe };
        ctx.state.ready = true;
        ctx.state.readyPrompted = true;
        ctx.state.startAvailable = false;
        ctx.state.updatedAt = clock.now();
        return { ok: true, state: snapshotState(ctx.state), recipe: ctx.recipe };
    }

    function requestOptionalExercise(missionData = null, passenger = null) {
        const ctx = ensureStateForControl(missionData, passenger);
        if (!ctx) return { ok: false, reason: 'no_training' };
        if (ctx.state.ended) return { ok: false, reason: 'ended', state: snapshotState(ctx.state), recipe: ctx.recipe };
        if (!ctx.state.requiredComplete) return { ok: false, reason: 'required_open', state: snapshotState(ctx.state), recipe: ctx.recipe };
        if (ctx.state.active) return { ok: false, reason: 'active', state: snapshotState(ctx.state), recipe: ctx.recipe };
        if (!ctx.state.exercises.some(rec => !isFlown(rec))) {
            return { ok: false, reason: 'no_optional_left', state: snapshotState(ctx.state), recipe: ctx.recipe };
        }
        if (!ctx.state.repeat && isFlown(ctx.state.exercises[ctx.state.activeIndex])) ctx.state.activeIndex = nextOpenIndex(ctx.state);
        ctx.state.optionalRequested = true;
        ctx.state.optionalActive = false;
        resetExerciseStartGate(ctx.state);
        ctx.state.updatedAt = clock.now();
        return { ok: true, state: snapshotState(ctx.state), recipe: ctx.recipe };
    }

    // Reihenfolge vor der ersten Uebung festlegen; danach entscheidet nur noch der Pilot.
    function planOrder(missionData = null, passenger = null, ids = []) {
        const ctx = ensureStateForControl(missionData, passenger);
        if (!ctx) return { ok: false, reason: 'no_training' };
        const state = ctx.state;
        const started = state.ended || state.active || state.repeat || state.readyPrompted
            || state.exercises.some(rec => rec.attempts > 0 || isFlown(rec));
        if (started) return { ok: false, reason: 'started', state: snapshotState(state), recipe: ctx.recipe };
        const known = state.exercises.map(rec => rec.id);
        const wanted = [...new Set((Array.isArray(ids) ? ids : []).map(String))].filter(id => known.includes(id));
        state.order = [...wanted, ...known.filter(id => !wanted.includes(id))];
        state.activeIndex = nextOpenIndex(state);
        return { ok: true, state: snapshotState(state), recipe: ctx.recipe };
    }

    // Der Pilot waehlt eine noch nicht geflogene Uebung; die uebrigen bleiben in ihrer Reihenfolge offen.
    function chooseExercise(missionData = null, passenger = null, exerciseId = '') {
        const ctx = ensureStateForControl(missionData, passenger);
        if (!ctx) return { ok: false, reason: 'no_training' };
        const state = ctx.state;
        const fail = reason => ({ ok: false, reason, state: snapshotState(state), recipe: ctx.recipe });
        if (state.ended) return fail('ended');
        if (state.active) return fail('active');
        const rec = state.exercises.find(item => item.id === String(exerciseId));
        if (!rec) return fail('unknown');
        const index = state.exercises.indexOf(rec);
        if (state.repeat && index === state.activeIndex) return fail('lined');
        if (isFlown(rec)) {
            if (!state.repeat) return fail('flown');
            // Statt der angesetzten Wiederholung diese; zurueck geht es danach an dieselbe Stelle im Plan.
            endRepeat(state);
            state.repeat = { index: Number(state.activeIndex || 0), optionalRequested: !!state.optionalRequested };
        } else endRepeat(state);
        state.optionalRequested = !!state.requiredComplete;
        state.activeIndex = index;
        state.optionalActive = false;
        resetExerciseStartGate(state);
        state.updatedAt = clock.now();
        return { ok: true, state: snapshotState(state), recipe: ctx.recipe, exercise: { id: rec.id, type: rec.type, label: rec.label } };
    }

    // Eine geflogene Uebung noch einmal, beliebig oft. Ohne id die zuletzt geflogene.
    function requestRepeatExercise(missionData = null, passenger = null, exerciseId = '') {
        const ctx = ensureStateForControl(missionData, passenger);
        if (!ctx) return { ok: false, reason: 'no_training' };
        const state = ctx.state;
        const fail = reason => ({ ok: false, reason, state: snapshotState(state), recipe: ctx.recipe });
        if (state.ended) return fail('ended');
        if (state.active) return fail('active');
        if (state.repeat) return fail('repeat_pending');
        const flown = state.exercises.filter(isFlown);
        if (!flown.length) return fail('none_flown');
        const rec = exerciseId ? flown.find(item => item.id === String(exerciseId))
            : flown.reduce((a, b) => Number(b.summary?.completedAt || 0) >= Number(a.summary?.completedAt || 0) ? b : a);
        if (!rec) return fail('not_flown');
        state.repeat = { index: Number(state.activeIndex || 0), optionalRequested: !!state.optionalRequested };
        state.activeIndex = state.exercises.indexOf(rec);
        state.optionalRequested = !!state.requiredComplete;
        state.optionalActive = false;
        resetExerciseStartGate(state);
        state.updatedAt = clock.now();
        return { ok: true, state: snapshotState(state), recipe: ctx.recipe, exercise: { id: rec.id, type: rec.type, label: rec.label } };
    }

    // reason: 'aborted' (Pilot) oder 'interrupted' (Pause, fehlende Messwerte, Neustart).
    function abortExercise(missionData = null, passenger = null, reason = 'aborted') {
        const ctx = ensureStateForControl(missionData, passenger);
        if (!ctx) return { ok: false, reason: 'no_training' };
        if (!ctx.state.active && reason === 'aborted' && endRepeat(ctx.state)) {
            resetExerciseStartGate(ctx.state, clock.now(), 5000);
            ctx.state.updatedAt = clock.now();
            return { ok: true, repeatEnded: true, state: snapshotState(ctx.state), recipe: ctx.recipe, report: null };
        }
        if (!ctx.state.active) return { ok: false, reason: 'no_active', state: snapshotState(ctx.state), recipe: ctx.recipe };
        const rec = ctx.state.exercises?.[ctx.state.activeIndex] || null;
        if (rec) rec.status = 'repeat';
        const active = ctx.state.active;
        const report = active.evaluation ? buildAttemptReport(active, Number(rec?.attempts || 1),
            Math.max(Number(active.startedAt || 0), clock.now()), reason === 'interrupted' ? 'interrupted' : 'aborted') : null;
        if (report) storeReport(rec, report);
        const wasOptional = !!ctx.state.optionalActive;
        ctx.state.active = null;
        ctx.state.lastSample = null;
        ctx.state.optionalActive = false;
        if (wasOptional) ctx.state.optionalRequested = true;
        // Bricht der Pilot eine Wiederholung ab, geht es mit dem Plan weiter. Nach einer Unterbrechung bleibt sie angesetzt.
        const repeatEnded = reason !== 'interrupted' && endRepeat(ctx.state);
        resetExerciseStartGate(ctx.state, clock.now(), 5000);
        ctx.state.updatedAt = clock.now();
        return { ok: true, repeatEnded, state: snapshotState(ctx.state), recipe: ctx.recipe, report };
    }

    // Der Pilot beendet das Training, jederzeit und auch mitten in einer Uebung. Der laufende Versuch zaehlt nicht,
    // die Noten bleiben, und der Auftrag gilt als erfuellt: Uebungen sind freiwillig.
    function endTraining(missionData = null, passenger = null) {
        const ctx = ensureStateForControl(missionData, passenger);
        if (!ctx) return { ok: false, reason: 'no_training' };
        const state = ctx.state;
        if (state.ended) return { ok: false, reason: 'ended', state: snapshotState(state), recipe: ctx.recipe };
        const report = state.active ? abortExercise(missionData, passenger, 'aborted').report : null;
        endRepeat(state);
        state.exercises.forEach(rec => { if (rec.status !== 'complete') rec.status = isFlown(rec) ? 'complete' : 'pending'; });
        state.ended = true;
        state.satisfied = true;
        state.requiredComplete = true;
        state.optionalRequested = false;
        state.optionalActive = false;
        state.activeIndex = state.exercises.length;
        state.lastSample = null;
        resetExerciseStartGate(state);
        state.updatedAt = clock.now();
        return { ok: true, state: snapshotState(state), recipe: ctx.recipe, report };
    }

    function exportFullState() {
        if (!activeState) return { activeRecipeKey, activeState: null };
        return JSON.parse(JSON.stringify({ activeRecipeKey, activeState }));
    }

    function importFullState(saved) {
        const value = saved && typeof saved === 'object' ? saved : {};
        activeRecipeKey = String(value.activeRecipeKey || '');
        activeState = value.activeState && typeof value.activeState === 'object'
            ? JSON.parse(JSON.stringify(value.activeState)) : null;
        return exportFullState();
    }

    const api = {
        defaults: DEFAULTS,
        grading: GRADING,
        roundReference: (altFt, headingDeg) => {
            const reference = {};
            captureReference(reference, { altFt, headingDeg });
            return reference;
        },
        getActiveRecipe: getMissionRecipe,
        normalizeRecipe,
        minimumAglFt,
        altitudeStepChecks,
        readyMinimumAglFt,
        normalizeExercise,
        defaultExercisesForPlan,
        createInitialState,
        hydrateState,
        snapshot: () => snapshotState(activeState),
        tick,
        restoreProgress,
        reset,
        signalReady,
        initialize: (missionData, passenger) => {
            ensureStateForControl(missionData, passenger);
            return exportFullState();
        },
        exportFullState,
        importFullState,
        abortExercise,
        requestOptionalExercise,
        requestRepeatExercise,
        planOrder,
        chooseExercise,
        endTraining,
        _test: {
            angleDiffAbs,
            signedAngleDelta,
            sampleFromInput,
            tickState,
            snapshotState,
            createInitialState,
            hydrateState
        }
    };

    return api;

});
