'use strict';
// Erkennt eine Landung und ihre Stufe aus der Telemetrie (Umbauplan §23.13, §26.14). Gemeinsam für den
// Freiflug-Passagier und die Missionen. Kein Text, keine Stimmung; der Zustand ist reines JSON und übersteht das Speichern.

const SEC = 1000;
const GAP_MS = 5 * SEC, BEFORE_TOUCH_MS = 10 * SEC, MAX_TOUCHDOWN_FPM = 6000;
// So lange muss sie seit dem letzten Kontakt geflogen sein, damit es eine neue Landung ist (User 22.12.2026): Hüpfer sind
// dieselbe, nach Platzrunde oder Touch-and-Go zählt wieder eine neue.
const FLIGHT_MS = 30 * SEC;
const SPEAK_KTS = 40;
// So lange am Stück am Boden: Der SimVar kommt mitunter einige Pakete nach dem Aufsetzen, und Hüpfer sind vorbei.
const SETTLE_MS = 2 * SEC;
const ROLLOUT_KTS = 20, ROLLOUT_MS = 3 * SEC;
// Weiter weg ist es ein anderer Platz: neu geladen oder versetzt.
const SAME_PLACE_NM = 5;

const finite = value => (value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));
// Ein Lob gibt es erst unter 120 ft/min und nur ohne Hüpfer (User 23.12.2026).
const stageFor = (fpm, hop = false) => (fpm < 120 && !hop ? 'soft' : fpm < 350 ? 'smooth' : fpm <= 500 ? 'firm' : 'hard');

// air: Flugzeit; clock: Zeit ohne Pausen; base: Aufsetzwert vor dem Anflug; known: letzter lesbarer Wert; recent:
// Änderungen, die noch zum Aufsetzen gehören können; peak: härtester Kontakt; down/up: Zeit am Boden/wieder in der Luft.
const fresh = () => ({air: 0, clock: 0, base: null, known: null, recent: [], touched: false, peak: 0, down: 0, up: 0, slow: 0, done: false});

// Ein Takt. event: 'landed' = Landung mit sicherem Wert (peak), 'harder' = härterer Hüpfer derselben Landung,
// 'flying' = wieder lange genug in der Luft, die letzte Landung ist vorbei, '' = nichts.
function follow(land, input, dt) {
    // PLANE TOUCHDOWN NORMAL VELOCITY hält den Wert des letzten Kontakts: Nur eine Änderung ist eine neue Rate.
    const value = finite(input.touchdownFpm);
    if (value !== null && Math.abs(value) <= MAX_TOUCHDOWN_FPM) land.known = value;
    const changed = land.known !== null && land.base !== null && land.known !== land.base;
    land.clock += dt;
    if (input.onGround === false) {
        land.air += dt;
        land.slow = 0; land.down = 0;
        if (land.touched) {
            land.up += dt;
            if (changed) land.peak = Math.max(land.peak, Math.abs(land.known));
            if (land.up < FLIGHT_MS) return {land, event: ''};
            // Durchgestartet: was vorher aufsetzte, zählt nicht mehr.
            Object.assign(land, {touched: false, peak: 0, up: 0, recent: [], base: land.known, done: false});
            return {land, event: 'flying'};
        }
        if (land.base === null) land.base = land.known;
        else if (changed && land.known !== land.recent.at(-1)?.value) land.recent.push({at: land.clock, value: land.known});
        // Ohne Bodenkontakt danach war die Änderung kein Aufsetzen: sie wird zum neuen Bezug.
        while (land.recent.length && land.clock - land.recent[0].at > BEFORE_TOUCH_MS) land.base = land.recent.shift().value;
        return {land, event: land.air >= FLIGHT_MS ? 'flying' : ''};
    }
    if (input.onGround !== true) return {land, event: ''};
    if (land.air < FLIGHT_MS) return {land: fresh(), event: ''};
    if (!land.touched) {
        land.touched = true;
        land.peak = Math.max(0, ...land.recent.map(entry => Math.abs(entry.value)));
        land.recent = [];
    }
    land.up = 0;
    land.down += dt;
    if (changed) land.peak = Math.max(land.peak, Math.abs(land.known));
    const gs = finite(input.gsKts), peak = land.peak;
    let event = '';
    // Ein härterer Hüpfer danach ändert die Stufe, ist aber keine zweite Landung.
    if (land.done) event = 'harder';
    else if (peak > 0 && land.down >= SETTLE_MS && gs !== null && gs <= SPEAK_KTS) { land.done = true; event = 'landed'; }
    land.slow = gs !== null && gs <= ROLLOUT_KTS ? land.slow + dt : 0;
    return {land: land.slow >= ROLLOUT_MS ? fresh() : land, event, peak};
}

module.exports = {GAP_MS, FLIGHT_MS, SPEAK_KTS, SETTLE_MS, SAME_PLACE_NM, stageFor, fresh, follow};
