'use strict';
// Wetterwechsel für die eigenen Bemerkungen (Umbauplan §23.13, Paket I3): Niederschlag setzt ein, Sicht wird deutlich
// schlechter. Findet nur den Anlass; Takt, Stille und ruhige Fluglage prüft tracker-companion-remarks.
// Die Sicht beurteilt derselbe Erkenner wie bei der Flugangst, hier fest auf mittlerer Stufe.

const {createFearTriggers} = require('./tracker-companion-fear-triggers');
const {limits} = require('./tracker-companion-initiative');

const DRY_MS = 3 * 60 * 1000, WET_MS = 20 * 1000;
const MAX_AGE_MS = 5 * 60 * 1000;
const VISIBILITY_LEVEL = 5;

function createWeatherChange() {
    const triggers = createFearTriggers();
    triggers.setLevel(VISIBILITY_LEVEL);
    // dry/wet: gesammelte Zeit; ein einzelner Ausreißer zieht nur sich selbst ab.
    let lastAt = null, dry = 0, wet = 0, raining = null, found = null;

    // Neu ist nur Niederschlag, der nach drei trockenen Minuten in der Luft beginnt.
    function precipitation(input, dt) {
        if (input.onGround !== false) { dry = wet = 0; raining = null; return false; }
        if (typeof input.precipActive !== 'boolean') return false;
        const step = input.precipActive ? dt : -dt;
        dry = Math.max(0, Math.min(DRY_MS, dry - step));
        wet = Math.max(0, Math.min(WET_MS, wet + step));
        if (dry === DRY_MS) raining = false;
        if (raining !== false || wet < WET_MS) return false;
        raining = true;
        dry = 0;
        return true;
    }

    function update(input, t) {
        const visibility = triggers.update(input, t).some(row => row.cause === 'visibility');
        const running = input.simPaused === false && input.slewActive !== true;
        const dt = running && lastAt !== null && t > lastAt && t - lastAt <= limits.sampleGapMs ? t - lastAt : 0;
        lastAt = running ? t : null;
        if (visibility) found = {what: 'visibility', at: t, text: 'die Sicht ist deutlich schlechter geworden'};
        if (running && precipitation(input, dt)) {
            found = {what: 'precipitation', at: t, text: `es hat angefangen: ${input.precipLabel || 'Niederschlag'}`};
        }
    }

    const holds = (row, input, t) => t - row.at <= MAX_AGE_MS && input.onGround === false
        && (row.what === 'visibility' ? triggers.active('visibility') : input.precipActive !== false);

    return Object.freeze({
        update, holds,
        pending: (input, t) => (found && holds(found, input, t) ? found : null),
        take() { found = null; },
        reset() { triggers.reset(); lastAt = null; dry = wet = 0; raining = null; found = null; }
    });
}

module.exports = {createWeatherChange};
