'use strict';
// Überflug von Linien (Fluss, Straße, Landesgrenze) laut Kartenkacheln unter dem Flugzeug (Umgebungsspeicher).
// Gemeinsam für den Freiflug-Passagier (tracker-companion-reminders.js, Umbauplan §23.7) und die Aufgaben des
// Missionspassagiers (tracker-pax-tasks-runtime.js, §26.17). Fällig heißt: höchstens etwa 1 NM von der Linie.

const {norm: placeNorm} = require('./tracker-place-knowledge');

const LINE_KINDS = new Set(['river', 'road', 'border']);
const LINE_CHECK_MS = 15000;
const BORDER_RADIUS_M = 1852;
// Umkreis eines Ortes, in dem wir „darüber“ sind.
const PLACE_RADIUS_NM = 2;

// Straßennummern ohne Leerzeichen vergleichen: „A 81“ = „A81“, „I 95“ = „I-95“, „M25“; „A8“ bleibt nicht „A81“.
const lineWords = value => placeNorm(value).replace(/\b([a-z]{1,3}) (\d+[a-z]?)\b/g, '$1$2').split(' ').filter(Boolean);
// Gleich, wenn alle Wörter des einen Namens im anderen stehen („den Rhein“ / „Rhein“ / „Alter Rhein“).
const sameLine = (said, map) => said.length > 0 && map.length > 0 && (said.every(word => map.includes(word)) || map.every(word => said.includes(word)));

/** rows: Linien {kind, words, country?}; onHit(row) je Treffer, sobald er feststeht. Endet nach allen Abfragen. */
function checkLines(cache, here, rows, onHit) {
    const named = rows.filter(row => row.kind !== 'border');
    const borders = rows.filter(row => row.kind === 'border');
    const kinds = [...new Set(named.map(row => row.kind))];
    const checks = [];
    if (kinds.length) checks.push(Promise.resolve(cache.lookup(here, {direction: 'below', kinds}, {waitMs: 4000})).then(hit => {
        for (const feature of hit?.features || []) {
            const map = lineWords(feature.name);
            for (const row of named) if (row.kind === feature.kind && sameLine(row.words, map)) onHit(row);
        }
    }, () => {}));
    // Landesgrenze: nächste Grenze (zum genannten Land oder jede).
    if (borders.length && typeof cache.borderNear === 'function') {
        for (const country of new Set(borders.map(row => row.country || ''))) {
            checks.push(Promise.resolve(cache.borderNear(here, {country}, {waitMs: 4000})).then(hit => {
                if (!(hit?.distanceM != null && hit.distanceM <= BORDER_RADIUS_M)) return;
                for (const row of borders) if ((row.country || '') === country) onHit(row);
            }, () => {}));
        }
    }
    return Promise.all(checks);
}

/** Ohne Art genannt: Liegt ein Fluss mit genau diesem Namen in den Kacheln der Umgebung, ist er eine Linie. */
async function riverNearby(cache, here, name) {
    if (!cache || !here) return false;
    const said = lineWords(name);
    let found = null;
    try { found = await cache.lookup(here, {kinds: ['river']}, {waitMs: 2500}); } catch { found = null; }
    return (found?.features || []).some(feature => sameLine(said, lineWords(feature.name)));
}

module.exports = {LINE_KINDS, LINE_CHECK_MS, BORDER_RADIUS_M, PLACE_RADIUS_NM, lineWords, sameLine, checkLines, riverNearby};
