// Generated from original passenger-voice.js by tools/generate-training-flight-core.mjs. Do not edit.
'use strict';
function createState(saved = {}) {
    const e = saved.eval || {};
    return {
        aptBriefDone: !!saved.aptBriefDone,
        aptLandingBriefDone: !!saved.aptLandingBriefDone,
        preBriefDone: !!saved.preBriefDone,
        zoneStartDone: !!saved.zoneStartDone,
        landingBriefDone: !!saved.landingBriefDone,
        // Staende vor dem freiwilligen Training kennen den Abstand nicht; dort gab das Gebiet den Rueckflug frei.
        homeMaxNm: saved.homeMaxNm == null ? (saved.zoneStartDone ? 99 : null) : Number(saved.homeMaxNm),
        landingPhaseAnnounced: !!saved.landingPhaseAnnounced,
        lastDistToDestNm: saved.lastDistToDestNm == null ? null : Number(saved.lastDistToDestNm),
        eval: {
            active: !!e.active, startedAt: Number(e.startedAt || 0), samples: Number(e.samples || 0),
            minAltFt: e.minAltFt == null ? null : Number(e.minAltFt),
            maxAltFt: e.maxAltFt == null ? null : Number(e.maxAltFt),
            maxAbsBankDeg: Number(e.maxAbsBankDeg || 0), maxGForce: Number(e.maxGForce ?? 1),
            maxClimbFpm: Number(e.maxClimbFpm || 0), maxDescentFpm: Number(e.maxDescentFpm || 0),
            aoaSamples: Number(e.aoaSamples || 0), maxAoaDeg: Number(e.maxAoaDeg || 0),
            stallEvents: Number(e.stallEvents || 0), _stallPrev: !!e._stallPrev
        }
    };
}

function execute(context = {}, saved = {}, sample = {}, progress = null, now = 0, operation = 'observe') {
    const state = createState(saved);
    const cues = [];
    let _aptTrainingBriefDone = state.aptBriefDone;
    let _aptTrainingLandingBriefDone = state.aptLandingBriefDone;
    let _poiTrainingPreBriefDone = state.preBriefDone;
    let _poiTrainingZoneStartDone = state.zoneStartDone;
    let _poiTrainingLandingBriefDone = state.landingBriefDone;
    let _poiTrainingHomeMaxNm = state.homeMaxNm;
    let _paxLandingPhaseAnnounced = state.landingPhaseAnnounced;
    let _poiTrainingLastDistToDestNm = state.lastDistToDestNm;
    let _trainingEval = { ...state.eval,
        minAltFt: state.eval.minAltFt == null ? Number.POSITIVE_INFINITY : state.eval.minAltFt,
        maxAltFt: state.eval.maxAltFt == null ? Number.NEGATIVE_INFINITY : state.eval.maxAltFt };
    const Date = { now: () => Number(now) };
    const window = { activePassenger: context.passenger || null,
        missionTrainingProcedure: { snapshot: () => progress } };
    const currentMissionData = context.missionData || {};
    const _activeAptTrainingPlan = () => context.trainingPlan || null;
    const _baseContext = () => context.baseContext || null;
    const _toneHint = () => context.toneHint || '';
    const _trainingProcedureSnapshot = () => progress;
    const _getDestCoords = () => context.target ? {
        lat: context.target.lat, lon: context.target.lon ?? context.target.lng
    } : null;
    const _paxLog = () => {};
    const _paxMissionTimeout = (callback, delay) => {
        const before = cues.length;
        callback();
        for (let i = before; i < cues.length; i++) cues[i].notBefore = Number(now) + delay;
    };
    const _speakAndShow = (prompt, label, speaker = null, options = {}) => cues.push({ prompt, label, ...(options.fallbackText ? { fallbackText: options.fallbackText } : {}) });
function _trainingEvalBegin() {
    if (!_trainingEval) return;
    if (_trainingEval.active) return;
    _trainingEval.active = true;
    _trainingEval.startedAt = Date.now();
}

function _toBoolStall(v) {
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v > 0.5;
    const s = String(v || '').trim().toLowerCase();
    return s === '1' || s === 'true' || s === 'yes' || s === 'stall';
}

function _trainingEvalTick(flightData) {
    if (!_trainingEval || !_trainingEval.active || !flightData) return;
    const alt = Number(flightData.mslFt);
    const bank = Math.abs(Number(flightData.bankDeg || 0));
    const g = Number(flightData.gForce || 1.0);
    const vs = Number.isFinite(flightData.vsFpm) ? Number(flightData.vsFpm) : Number(flightData.vs || 0);
    if (Number.isFinite(alt)) {
        _trainingEval.minAltFt = Math.min(_trainingEval.minAltFt, alt);
        _trainingEval.maxAltFt = Math.max(_trainingEval.maxAltFt, alt);
    }
    if (Number.isFinite(bank)) _trainingEval.maxAbsBankDeg = Math.max(_trainingEval.maxAbsBankDeg, bank);
    if (Number.isFinite(g) && g > 0.1) _trainingEval.maxGForce = Math.max(_trainingEval.maxGForce, g);
    if (Number.isFinite(vs)) {
        if (vs > 0) _trainingEval.maxClimbFpm = Math.max(_trainingEval.maxClimbFpm, vs);
        if (vs < 0) _trainingEval.maxDescentFpm = Math.min(_trainingEval.maxDescentFpm, vs);
    }

    const aoa = Number(flightData.aoaDeg);
    if (Number.isFinite(aoa)) {
        _trainingEval.aoaSamples += 1;
        _trainingEval.maxAoaDeg = Math.max(_trainingEval.maxAoaDeg, Math.abs(aoa));
    }
    const stallNow = _toBoolStall(flightData.stallState);
    if (stallNow && !_trainingEval._stallPrev) _trainingEval.stallEvents += 1;
    _trainingEval._stallPrev = stallNow;
    _trainingEval.samples += 1;
}

function _trainingEvalSummary() {
    if (!_trainingEval || _trainingEval.samples < 8) return null;
    const minAlt = Number.isFinite(_trainingEval.minAltFt) ? _trainingEval.minAltFt : null;
    const maxAlt = Number.isFinite(_trainingEval.maxAltFt) ? _trainingEval.maxAltFt : null;
    const altVar = (minAlt != null && maxAlt != null) ? Math.max(0, Math.round(maxAlt - minAlt)) : null;
    const bank = Math.round(_trainingEval.maxAbsBankDeg || 0);
    const maxG = Number((_trainingEval.maxGForce || 1.0).toFixed(2));
    const climb = Math.round(_trainingEval.maxClimbFpm || 0);
    const descent = Math.round(_trainingEval.maxDescentFpm || 0);
    const aoaMax = _trainingEval.aoaSamples > 0 ? Number((_trainingEval.maxAoaDeg || 0).toFixed(1)) : null;
    const stallEvents = _trainingEval.stallEvents || 0;
    return { altVar, bank, maxG, climb, descent, aoaMax, stallEvents, samples: _trainingEval.samples };
}

function _trainingFlownExercises(snap) {
    const grades = { good: 'gut', average: 'durchschnittlich', poor: 'schlecht' };
    const faults = { height: 'Höhe', target_altitude: 'Zielhöhe', heading: 'Kurs', bank: 'Querneigung', speed: 'Fahrt',
        g_load: 'Belastung', rollout: 'Ausleiten', height_loss: 'Höhenverlust beim Abfangen', recovery: 'Abfangen' };
    return (Array.isArray(snap?.exercises) ? snap.exercises : [])
        .filter(ex => ex && (ex.status === 'complete' || grades[ex.grade] || ex.summary?.completedAt))
        .map(ex => {
            const reason = ex.grade !== 'good' ? (ex.report?.criteria || []).find(item => item.id === ex.report.reason) : null;
            const deviation = Number(reason?.maxDeviation);
            return {
                label: String(ex.label || ex.id || 'Übung').trim(),
                grade: grades[ex.grade] || '',
                fault: reason ? faults[reason.id] || '' : '',
                detail: reason && Number.isFinite(deviation) && reason.unit ? `Abweichung bis ${deviation} ${reason.unit === 'deg' ? 'Grad' : reason.unit}` : ''
            };
        });
}

function _trainingProcedureDebriefLine() {
    const snap = (typeof window.missionTrainingProcedure?.snapshot === 'function')
        ? window.missionTrainingProcedure.snapshot()
        : null;
    if (!snap || !Array.isArray(snap.exercises) || !snap.exercises.length) return '';
    const flown = _trainingFlownExercises(snap);
    if (!flown.length) return '\nÜbungen: heute keine gewertet. Das ist in Ordnung, Übungen sind freiwillig.';
    const bits = flown.slice(0, 8).map(ex => `${ex.label}: ${ex.grade ? `Note ${ex.grade}` : 'geflogen'}`
        + (ex.fault ? ` (${[ex.fault, ex.detail].filter(Boolean).join(', ')})` : ''));
    return `\nGeflogene Übungen, es zählt jeweils der beste Versuch: ${bits.join(' | ')}.`;
}

function _poiTrainingPreZonePrompt(flightData, distNm, progress = null) {
    const ctx = _baseContext();
    const plan = _activeAptTrainingPlan();
    if (!ctx || !plan) return null;
    const wx = _weatherContext(flightData);
    const focus = plan.focus.length ? plan.focus.join(', ') : 'saubere Kurs-/Höhenführung, Luftraum-Scan und stabile Fluglage';
    const distTxt = Math.max(0.2, Number(distNm || 0)).toFixed(1);
    const flown = Number(progress?.completedCount || 0) > 0;
    return `${ctx}

Moment: Wir sind noch ca. ${distTxt} NM vor dem Übungsgebiet.${wx ? ' ' + wx : ''}
${flown
        ? 'Einen Teil der geplanten Übungen haben wir auf dem Weg schon geflogen. Frag den Piloten kurz, ob er hier noch den Rest fliegen möchte.'
        : `Geübt haben wir noch nicht. Schlag dem Piloten vor, dort mit den Übungen zu beginnen. Der geplante Fokus ist: ${focus}.`}
Übungen sind freiwillig: kein Druck, kein Vorwurf. Gestartet wird über „Übung starten“, sobald Fluglage und Vertikalgeschwindigkeit stabil sind.
Keine Objektbeschreibung, kein "in Sicht", noch keine Startanweisung für ein Manöver. Max 2 Sätze.${_toneHint()}`;
}

function _aptTrainingPrompt(flightData, distNm, progressRatio) {
    const ctx = _baseContext();
    const plan = _activeAptTrainingPlan();
    if (!ctx || !plan) return null;
    const md = (typeof currentMissionData !== 'undefined' ? currentMissionData : null) || {};
    const wx = _weatherContext(flightData);
    const triggerLine = `Trigger: Halbe Strecke erreicht (${Math.round((progressRatio || 0.5) * 100)}%).`;
    // 50%-Call ist immer AIRWORK. Pattern-/Platzrundenanteile gehören in den
    // Endanflug-Trigger (5/4 NM) am Zielflugplatz.
    const airworkFocus = Array.isArray(plan.focus)
        ? plan.focus.filter(item => !_isPatternFocusItem(item))
        : [];
    const modeLine = 'Trainingsmodus AIRWORK: Übungen in der Luft, nicht platzrundenfokussiert.';
    const focusLine = airworkFocus.length
        ? `Heutige Airwork-Übungen: ${airworkFocus.join(', ')}.`
        : 'Nenne jetzt 2-3 konkrete Airwork-Übungen (z.B. Slow Flight, Steep Turns, Stall Recovery, Höhen-/Kursführung).';
    const instructorLineRaw = String(plan.instructorLine || '').trim();
    const lineLooksPattern = _isPatternFocusItem(instructorLineRaw);
    // Halbzeit-Call strikt airwork: pattern-/landing-lastige Instructor-Lines hier NICHT einstreuen.
    const lineHint = (instructorLineRaw && !lineLooksPattern)
        ? `Wenn passend, baue diese Instruktor-Linie sinngemäß ein: "${instructorLineRaw}".`
        : '';
    const closeStepHint = `Schließe zwingend mit einem klaren nächsten Schritt ab, z.B.: "Danach zurück auf Kurs Richtung ${md.dest || 'Zielflugplatz'}."`;
    const hardSeparationRule = 'In diesem Halbzeit-Call strikt verboten: Platzrunde, Fehlanflug/Missed Approach, Touch-and-Go, No-Flap-Landung, Endanflug/Landung. Diese Inhalte erst im 5-NM-Landing-Call.';
    return `${ctx}

Moment: Trainingsflug mit Instruktor. ${triggerLine}${wx ? ' ' + wx : ''}
${modeLine}
${focusLine}
Gib dem Piloten jetzt eine kurze, konkrete Airwork-Arbeitsanweisung (Reihenfolge oder Priorität), dann einen knappen Sicherheitsfokus. ${hardSeparationRule}${lineHint ? ' ' + lineHint : ''} ${closeStepHint}
Ton: sachlich, ruhig, klar. Strikter Instruktor-Funkstil: keine Ortsgeschichte, keine Schwärmerei, kein Offtopic. Max 2 Sätze.${_toneHint()}`;
}

function _trainingLandingPrepPrompt(flightData, distNm, mode, placeLabel = 'Zielflugplatz') {
    const ctx = _baseContext();
    const plan = _activeAptTrainingPlan();
    if (!ctx || !plan) return null;
    const wx = _weatherContext(flightData);
    const d = Math.max(0.2, Number(distNm || 0)).toFixed(1);
    const pattern = mode === 'pattern';
    const body = pattern
        ? `Wir sind etwa ${d} NM vor der Landung. Jetzt die Platzübung sauber anweisen und danach normal landen lassen.`
        : `Wir sind etwa ${d} NM vor der Landung. Jetzt kurze, klare Landevorbereitung geben.`;
    return `${ctx}

    Moment: Rückanflug zum ${placeLabel}.${wx ? ' ' + wx : ''}
${body} Nenne Wind/Wetter knapp und gib genau einen konkreten Tipp für den Anflug bzw. die Landung.
Ton: sachlich, instruktiv, kein Offtopic. Max 2 Sätze.${_toneHint()}`;
}

function _precipitationObservation(fd) {
    fd = fd && typeof fd === 'object' ? fd : {};
    // AMBIENT PRECIP STATE: 2 = none, 4 = rain, 8 = snow. RATE has no documented hourly timebase.
    const state = fd.precipState;
    const valid = typeof state === 'number' && Number.isSafeInteger(state) && state > 0
        && (state & ~14) === 0 && !((state & 2) && (state & 12));
    const active = valid ? Boolean(state & 12)
        : (state == null && typeof fd.precipActive === 'boolean' ? fd.precipActive : null);
    const label = valid ? (state === 2 ? 'kein Niederschlag' : state === 4 ? 'Regen'
        : state === 8 ? 'Schnee' : 'Regen und Schnee') : (active === true ? 'Niederschlag' : active === false ? 'kein Niederschlag' : null);
    return {
        precipState: valid ? state : null,
        precipActive: active,
        precipLabel: label,
        precipRateRaw: typeof fd.precipRateRaw === 'number' && Number.isFinite(fd.precipRateRaw) && fd.precipRateRaw >= 0 ? fd.precipRateRaw : null,
        precipRateUnit: 'millimeters of water; timebase unknown',
        precipRateMmH: null
    };
}

function _weatherContext(fd) {
    if (!fd) return '';
    const parts = [];
    if (fd.windKts != null) {
        const desc = fd.windKts > 20 ? ' (kräftig)' : fd.windKts > 10 ? ' (mäßig)' : ' (schwach)';
        parts.push(`Wind ${fd.windKts} kts aus ${fd.windDeg ?? '?'}°${desc}`);
    }
    if (fd.windGustKts != null && fd.windKts != null) {
        const spread = Math.max(0, Number(fd.windGustKts) - Number(fd.windKts));
        if (spread >= 4) parts.push(`Böen bis ${fd.windGustKts} kts`);
    } else if (fd.windGustKts != null) {
        parts.push(`Böen bis ${fd.windGustKts} kts`);
    }
    if (fd.tempC   != null) parts.push(`${fd.tempC}°C`);
    if (fd.visKm   != null) {
        const desc = fd.visKm < 3 ? ' (sehr schlecht)' : fd.visKm < 8 ? ' (eingeschränkt)' : fd.visKm > 20 ? ' (ausgezeichnet)' : '';
        parts.push(`Sicht ${fd.visKm} km${desc}`);
    }
    const precipitation = _precipitationObservation(fd);
    if (precipitation.precipActive === true) parts.push(precipitation.precipLabel);
    if (fd.inCloud === true) parts.push('in Wolken');
    if (fd.turbulencePct != null) {
        const t = Number(fd.turbulencePct);
        if (t >= 60) parts.push('Turbulenz stark');
        else if (t >= 35) parts.push('Turbulenz spürbar');
    }
    return parts.length ? `Wetter: ${parts.join(', ')}.` : '';
}

function _haversineNm(lat1, lon1, lat2, lon2) {
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2
            + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    return 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 3440.065;
}

function _trainingPoiCenterFromRoute(wps) {
    if (!Array.isArray(wps) || wps.length < 3) return null;
    const mid = wps[Math.floor((wps.length - 1) / 2)];
    const lat = Number(mid?.lat);
    const lon = Number(mid?.lng ?? mid?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return { lat, lon };
}

function _isPatternFocusItem(text) {
    const s = String(text || '').toLowerCase();
    return /pattern|platzrunde|touch|go-around|missed|no-flap|engine-out|anflug|landung|final/.test(s);
}
    if (operation === 'debrief') return _trainingProcedureDebriefLine();
    if (operation === 'summary') return _trainingEvalSummary();
    function tick() {
      const flightData = sample || {};
      const lat = Number(flightData.lat);
      const lon = Number(flightData.lon);
      const trainingPlan = _activeAptTrainingPlan();
      const wps = context.routeWaypoints || null;
      if (trainingPlan && wps && wps.length >= 2) {
        const first = wps[0];
        const last = wps[wps.length - 1];
        const distNm = _haversineNm(lat, lon, last.lat, last.lng ?? last.lon);
        const isPoiMission = String(context.missionMode || '').trim().toUpperCase() !== 'APT';
        if (isPoiMission) {
            const dest = _getDestCoords() || _trainingPoiCenterFromRoute(wps);
            if (!dest) {
                _paxLog('POI-Training: kein gueltiger POI-Mittelpunkt fuer Trigger vorhanden', 'warn');
                return;
            }
            const distToDestNm = _haversineNm(lat, lon, dest.lat, dest.lon);
            const approaching = (_poiTrainingLastDistToDestNm == null)
                ? true
                : (distToDestNm <= (_poiTrainingLastDistToDestNm + 0.02));
            _poiTrainingLastDistToDestNm = distToDestNm;

            // 1) 4 NM vor dem Übungsgebiet, einmal je Flug: ohne Übung der Vorschlag, dort zu beginnen; sonst nur die
            // Frage nach dem Rest. Ist alles Geplante geflogen, schweigt der Lehrer dazu.
            const trainingSnapshot = _trainingProcedureSnapshot();
            const exerciseRunning = trainingSnapshot?.activeExercise?.status === 'active';
            if (!_poiTrainingPreBriefDone && !exerciseRunning && approaching && distToDestNm <= 4.0) {
                _poiTrainingPreBriefDone = true;
                _paxLog(`Training-Trigger poi_prebrief_4nm | distDest ${distToDestNm.toFixed(2)} NM`, 'event');
                const p = trainingSnapshot?.requiredComplete ? null : _poiTrainingPreZonePrompt(flightData, distToDestNm, trainingSnapshot);
                const fallbackText = Number(trainingSnapshot?.completedCount || 0) > 0
                    ? 'Wir sind gleich im Übungsgebiet. Möchtest du hier noch den Rest der Übungen fliegen?'
                    : 'Wir sind gleich im Übungsgebiet. Wenn du magst, beginnen wir hier mit den Übungen.';
                if (p) _paxMissionTimeout(() => _speakAndShow(p, 'Instruktor', null, { fallbackText }), 300);
            }

            // 2) Beim Einflug in die Zone nur den Gebietsstatus setzen. Die Flugauswertung läuft ab der
            // Freigabe am Startplatz oder ab dem Gebiet, je nachdem, was zuerst kommt.
            const zoneNm = Math.max(1.2, Number(window.activePassenger?.targetRadiusNm || 0) || 0);
            if (!_poiTrainingZoneStartDone && distToDestNm <= zoneNm) {
                _poiTrainingZoneStartDone = true;
                _paxLog(`Training-Trigger poi_zone_entry | distDest ${distToDestNm.toFixed(2)} NM`, 'event');
            }
            if (_poiTrainingZoneStartDone || trainingSnapshot?.departureGatePassed) _trainingEvalBegin();

            // 3) Rückanflug bei 5 NM (Pattern) oder 4 NM (normale Landung), auch ohne Gebiet. Erst wenn das Flugzeug
            // weiter weg war und wieder deutlich näher kommt: Kurz nach dem Start gibt es keine Landevorbereitung.
            if (Number.isFinite(distNm)) _poiTrainingHomeMaxNm = Math.max(_poiTrainingHomeMaxNm ?? 0, distNm);
            const landingNm = trainingPlan.mode === 'pattern' ? 5.0 : 4.0;
            const returning = _poiTrainingHomeMaxNm > landingNm && _poiTrainingHomeMaxNm - distNm >= 1.0;
            if (returning && !exerciseRunning && !_poiTrainingLandingBriefDone && distNm <= landingNm) {
                _poiTrainingLandingBriefDone = true;
                _paxLandingPhaseAnnounced = true;
                _paxLog(`Training-Trigger poi_landing_${landingNm}nm | distHome ${distNm.toFixed(2)} NM`, 'event');
                const p = _trainingLandingPrepPrompt(flightData, distNm, trainingPlan.mode === 'pattern' ? 'pattern' : 'landing', 'Startflugplatz');
                if (p) _paxMissionTimeout(() => _speakAndShow(p, 'Instruktor', null, { fallbackText: 'Wir sind gleich zurück am Startflugplatz. Bereite jetzt die Landung vor.' }), 300);
            }
        } else {
            // APT-Training: identisches Muster wie POI-Training.
            // 1) Hauptbriefing bei ~50% Route
            const totalNm = _haversineNm(first.lat, first.lng ?? first.lon, last.lat, last.lng ?? last.lon);
            const doneNm = _haversineNm(first.lat, first.lng ?? first.lon, lat, lon);
            const progress = totalNm > 1 ? (doneNm / totalNm) : 0;
            if (!_aptTrainingBriefDone && progress >= 0.50) {
                _aptTrainingBriefDone = true;
                _paxLog(`Training-Trigger apt_half_route_50 | progress ${(progress * 100).toFixed(0)}%`, 'event');
                const p = _aptTrainingPrompt(flightData, distNm, progress);
                if (p) _paxMissionTimeout(() => _speakAndShow(p, 'Instruktor'), 300);
            }
            // 2) Landing-Call nach Modus: pattern 5NM, sonst 4NM
            if (_aptTrainingBriefDone && !_aptTrainingLandingBriefDone) {
                if (trainingPlan.mode === 'pattern' && distNm <= 5.0) {
                    _aptTrainingLandingBriefDone = true;
                    _paxLandingPhaseAnnounced = true;
                    _paxLog(`Training-Trigger apt_landing_pattern_5nm | dist ${distNm.toFixed(2)} NM`, 'event');
                    const p = _trainingLandingPrepPrompt(flightData, distNm, 'pattern', 'Zielflugplatz');
                    if (p) _paxMissionTimeout(() => _speakAndShow(p, 'Instruktor'), 300);
                } else if (trainingPlan.mode !== 'pattern' && distNm <= 4.0) {
                    _aptTrainingLandingBriefDone = true;
                    _paxLandingPhaseAnnounced = true;
                    _paxLog(`Training-Trigger apt_landing_4nm | dist ${distNm.toFixed(2)} NM`, 'event');
                    const p = _trainingLandingPrepPrompt(flightData, distNm, 'landing', 'Zielflugplatz');
                    if (p) _paxMissionTimeout(() => _speakAndShow(p, 'Instruktor'), 300);
                }
            }
        }
    }

    if (trainingPlan && (_aptTrainingBriefDone || _trainingEval?.active)) {
        _trainingEvalBegin();
        _trainingEvalTick(flightData || window.lastLiveFlightData || {});
    }

    }
    tick();
    state.aptBriefDone = _aptTrainingBriefDone;
    state.aptLandingBriefDone = _aptTrainingLandingBriefDone;
    state.preBriefDone = _poiTrainingPreBriefDone;
    state.zoneStartDone = _poiTrainingZoneStartDone;
    state.landingBriefDone = _poiTrainingLandingBriefDone;
    state.homeMaxNm = _poiTrainingHomeMaxNm;
    state.landingPhaseAnnounced = _paxLandingPhaseAnnounced;
    state.lastDistToDestNm = _poiTrainingLastDistToDestNm;
    state.eval = { ..._trainingEval,
        minAltFt: Number.isFinite(_trainingEval.minAltFt) ? _trainingEval.minAltFt : null,
        maxAltFt: Number.isFinite(_trainingEval.maxAltFt) ? _trainingEval.maxAltFt : null };
    return { state, cues };
}
function observe(context, state, sample, progress, now) { return execute(context, state, sample, progress, now); }
function summary(state) { return execute({}, state, {}, null, 0, 'summary'); }
function debrief(progress) { return execute({}, {}, {}, progress, 0, 'debrief'); }
module.exports = { createState, observe, summary, debrief };
