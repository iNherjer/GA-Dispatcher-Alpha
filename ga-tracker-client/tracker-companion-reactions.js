'use strict';
// Gemeinsamer Rahmen für Reaktionen des Freiflug-Passagiers auf den Flug (Umbauplan §23.13, Paket I2 Übelkeit,
// I3 Flugangst). Zählt getrennt vom Takt der Bemerkungen: je Art höchstens alle 15 min, zusammen höchstens
// drei je Stunde, ab Eigeninitiative 1, in der Luft nicht unter 1000 ft AGL. Treffen zwei Arten zusammen, spricht
// nur die vordere aus RANKS. Der Rahmen überdauert Flug-, Sitzungs- und Profilwechsel, damit ein Wechsel keine
// zusätzliche Reaktion bringt. Ob gerade etwas stört, sagt silence() des Kerns.

const {finite} = require('./tracker-companion-tool-base');

const minute = 60 * 1000;
const RANKS = Object.freeze(['nausea', 'fear']);
const KIND_GAP_MS = 15 * minute, WINDOW_MS = 60 * minute, PER_WINDOW = 3;
// So lange gilt ein fälliger Anlass der vorderen Art als „trifft zusammen“.
const MEET_MS = 3 * minute;
// Pause nach dem letzten Gespräch. Kürzer als bei eigenen Bemerkungen: Übelkeit und Angst sind nach drei Minuten
// vorbei, bevor sie etwas sagen darf (Feldtest v746, 23.12.2026).
const AFTER_TALK_MS = 15 * 1000;
const MIN_AGL_FT = 1000;
// Am Boden erst nach dem Ausrollen.
const MAX_GROUND_KTS = 20;

function createReactions({now = Date.now} = {}) {
    let spoken = []; // {kind, at}
    const dueAt = new Map();
    let level = 0;

    // Höhe über Grund muss bekannt sein; ohne Messwert keine Reaktion von selbst.
    function speakable(input) {
        if (input?.onGround === true) return finite(input.gsKts) !== null && input.gsKts <= MAX_GROUND_KTS;
        return input?.onGround === false && finite(input.aglFt) !== null && input.aglFt >= MIN_AGL_FT;
    }

    // Grund, warum ein fälliger Anlass dieser Art jetzt nicht dran ist, sonst ''. Wer fragt, hat einen Anlass.
    function blocked(kind, input) {
        const t = now();
        spoken = spoken.filter(row => t - row.at < WINDOW_MS);
        const resting = spoken.some(row => row.kind === kind && t - row.at < KIND_GAP_MS);
        // Vorrang nur, wenn die Art selbst sprechen dürfte: In ihrer eigenen Pause hält sie die nächste nicht auf.
        if (!resting) dueAt.set(kind, t);
        if (!level) return 'level';
        if (!speakable(input)) return 'low';
        if (RANKS.slice(0, RANKS.indexOf(kind)).some(other => t - (dueAt.get(other) ?? -Infinity) < MEET_MS)) return 'outranked';
        if (resting) return 'cooldown';
        return spoken.length >= PER_WINDOW ? 'hour_limit' : '';
    }

    return Object.freeze({
        blocked, speakable,
        take(kind) { spoken.push({kind, at: now()}); },
        setProfile(profile) { level = Number.isInteger(profile?.traits?.initiative) ? profile.traits.initiative : 0; },
        level: () => level
    });
}

module.exports = {createReactions, RANKS, KIND_GAP_MS, WINDOW_MS, PER_WINDOW, MIN_AGL_FT, AFTER_TALK_MS};
