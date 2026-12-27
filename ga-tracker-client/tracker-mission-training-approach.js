'use strict';
// Endteil im Flugtraining: Fahrt, Sinkrate und Richtung zwischen 300 und 50 ft über Grund, aus den vorhandenen
// Missionsproben. Aufsetzen, Hüpfer und Bahnmitte kommen weiter aus tracker-landing-core und tracker-landing-touch.
// Fehlt ein Messwert, fehlt die Aussage dazu. Die Grenzen sind Startwerte (docs/Training Fluglehrer Plan.md §14).
const { distanceNm, bearingDeg } = require('../mission-poi-task-core.js');

const HIGH_FT = 300, LOW_FT = 50;
const GAP_MS = 5000, KEEP_MS = 3 * 60 * 1000, MIN_MS = 8000, MIN_SAMPLES = 6;
// Zurücknehmen der Fahrt im Endteil ist normal, deshalb erst eine größere Spanne.
const SPEED_SPAN_KT = 15;
const SINK_FPM = 1000, SINK_MS = 3000;
// Kurs über Grund über kurze Stücke, damit Seitenwind nicht als Abweichung zählt.
const TRACK_STEP_MS = 2000, TRACK_MIN_NM = 0.01, TRACK_SPAN_DEG = 12;

const finite = value => typeof value === 'number' && Number.isFinite(value);

function assess(samples) {
    let end = samples.length;
    while (end && samples[end - 1].agl < LOW_FT) end--;
    let start = end;
    while (start && samples[start - 1].agl <= HIGH_FT) start--;
    const part = samples.slice(start, end);
    if (part.length < MIN_SAMPLES || part.at(-1).at - part[0].at < MIN_MS) return null;
    const result = {};
    if (part.every(s => finite(s.ias))) {
        const speeds = part.map(s => s.ias);
        result.speed = Math.max(...speeds) - Math.min(...speeds) > SPEED_SPAN_KT ? 'uneven' : 'steady';
    }
    if (part.every(s => finite(s.vs))) {
        let run = 0, longest = 0;
        part.forEach((s, i) => {
            run = i && s.vs < -SINK_FPM ? run + s.at - part[i - 1].at : 0;
            longest = Math.max(longest, run);
        });
        result.sink = longest >= SINK_MS ? 'high' : 'steady';
    }
    const tracks = [];
    let from = part[0];
    for (const s of part) {
        if (s.at - from.at < TRACK_STEP_MS) continue;
        if (distanceNm(from.lat, from.lon, s.lat, s.lon) >= TRACK_MIN_NM) tracks.push(bearingDeg(from.lat, from.lon, s.lat, s.lon));
        from = s;
    }
    if (tracks.length >= 3) {
        const turns = tracks.map(track => (track - tracks.at(-1) + 540) % 360 - 180);
        result.direction = Math.max(...turns) - Math.min(...turns) > TRACK_SPAN_DEG ? 'uneven' : 'steady';
    }
    return Object.keys(result).length ? result : null;
}

// observe liefert die Bewertung im Takt des Aufsetzens, sonst undefined. Hüpfer erreichen die 300 ft nicht und liefern null.
function createApproach() {
    let samples = [], last = null;
    const reset = () => { samples = []; last = null; };
    function observe(sample) {
        const at = sample.observedAt;
        if (!finite(at) || sample.simPaused === true || sample.inMenuOrMap === true || sample.slewActive === true
            || last !== null && (at <= last || at - last > GAP_MS)) reset();
        if (!finite(at) || sample.simPaused === true || sample.inMenuOrMap === true || sample.slewActive === true) return undefined;
        last = at;
        if (sample.onGround === true) {
            const result = samples.length ? assess(samples) : undefined;
            samples = [];
            return result || undefined;
        }
        if (sample.onGround !== false || ![sample.aglFt, sample.lat, sample.lon].every(finite)) { samples = []; return undefined; }
        samples.push({ at, agl: sample.aglFt, lat: sample.lat, lon: sample.lon, ias: sample.iasKts, vs: sample.vsFpm });
        while (at - samples[0].at > KEEP_MS) samples.shift();
        return undefined;
    }
    return { observe, reset };
}

const WORDS = {
    speed: { steady: 'die Fahrt gleichmäßig', uneven: 'die Fahrt unruhig' },
    sink: { steady: 'die Sinkrate passend', high: 'die Sinkrate zu hoch' },
    direction: { steady: 'die Richtung stabil', uneven: 'die Richtung unruhig' }
};
// Ein Satz für Ansage und Nachbesprechung; '' = nichts gemessen.
function sentence(approach) {
    const parts = ['speed', 'sink', 'direction'].map(key => WORDS[key][approach?.[key]]).filter(Boolean);
    if (!parts.length) return '';
    return `Im Endteil war ${parts.length > 1 ? parts.slice(0, -1).join(', ') + ' und ' + parts.at(-1) : parts[0]}.`;
}

module.exports = { createApproach, sentence, SINK_FPM, SINK_MS };
