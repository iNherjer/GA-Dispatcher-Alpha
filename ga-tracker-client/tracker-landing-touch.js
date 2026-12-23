'use strict';
// Was außer der Härte zur Landung gehört: Hüpfer und Ablage von der Bahnmitte (Umbauplan §23.17). Gemeinsam für den
// Freiflug-Passagier und die Missionen. Gemessen wird mit derselben Kontaktmessung wie im Flugbuch, aber in eigener
// Instanz: Der Flugbuch-Rekorder ruht in Missionen. Bekommt jedes Quellpaket, nicht nur die 500-ms-Proben.
// Ohne sichere Bahn gibt es keine Aussage zur Mitte.

const {createLandingAnalysis} = require('./tracker-landing-analysis');
const {GAP_MS, FLIGHT_MS} = require('./tracker-landing-core');

// Kürzer ist ein Federn des Fahrwerks, länger ein Durchstarten.
const HOP_MIN_MS = 500, HOP_MAX_MS = 10 * 1000;
// Anteil des Wegs von der Bahnmitte zur Kante; auf schmalen Bahnen zählen erst 2 m.
const OFF_SHARE = 1 / 3, FAR_SHARE = 2 / 3, OFF_MIN_M = 2;

// {side, far} oder null = nahe genug an der Mitte oder unbekannt. Positive Ablage liegt rechts in Landerichtung.
function centerline(runway) {
    if (!runway || !Number.isFinite(runway.offsetM) || !(runway.widthM > 0)) return null;
    const m = Math.abs(runway.offsetM), share = m / (runway.widthM / 2);
    return m < OFF_MIN_M || share < OFF_SHARE ? null : {side: runway.offsetM > 0 ? 'rechts' : 'links', far: share >= FAR_SHARE};
}

function createLandingTouch() {
    const analysis = createLandingAnalysis();
    let at = null, air = 0, flown = false, touched = false, hopped = false;
    function reset() {
        analysis.reset();
        at = null; air = 0; flown = touched = hopped = false;
    }
    function observe(s, lookup) {
        const t = s.observedAt;
        if (!Number.isFinite(t)) return;
        if (s.slewActive || (at !== null && (t < at || t - at > GAP_MS))) reset();
        const dt = at === null ? 0 : t - at;
        at = t;
        if (s.simPaused || s.inMenuOrMap || typeof s.onGround !== 'boolean') { analysis.observe(s); return; }
        if (!s.onGround) {
            const before = air;
            air += dt;
            // Lange genug geflogen: Der nächste Kontakt gehört zu einer neuen Landung.
            if (before < FLIGHT_MS && air >= FLIGHT_MS) { analysis.reset(); flown = true; touched = hopped = false; }
        } else {
            if (touched && air >= HOP_MIN_MS && air <= HOP_MAX_MS) hopped = true;
            if (flown) { flown = false; touched = true; }
            air = 0;
        }
        if (flown || touched) analysis.observe(s, lookup);
    }
    // Zur laufenden oder letzten Landung: {hop, off}; null = keine oder nichts Auffälliges.
    function current() {
        if (!touched) return null;
        const contacts = analysis.summary();
        const off = centerline(contacts?.first?.runway || contacts?.last?.runway);
        return hopped || off ? {hop: hopped, off} : null;
    }
    return Object.freeze({observe, current, reset});
}

module.exports = {createLandingTouch, centerline};
