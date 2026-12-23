'use strict';
// Wetterzustände am Flugzeug aus Sim-Werten, eine Rechnung für beide Passagiere:
// Aufgaben im Auftrag (tracker-pax-tasks-runtime, Auslöser weather) und Erinnerungen im Freiflug (erinnern_wetter, §23.16).
// true/false nur mit Messwert, null = nicht gemeldet. Fehlende Daten heißen nicht „kein Regen“.

const POOR_VISIBILITY_KM = 5;
const STRONG_WIND_KT = 20;
const STRONG_GUST_KT = 25;
// Bezeichnungen aus mission-precipitation-core. Die Freiflug-Telemetrie trägt nur sie, nicht AMBIENT PRECIP STATE.
const PRECIP_STATES = {'kein Niederschlag': 2, Regen: 4, Schnee: 8, 'Regen und Schnee': 12};

const finite = value => (value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));
const precipStateOf = label => (Object.hasOwn(PRECIP_STATES, label) ? PRECIP_STATES[label] : null);

/** sample: {precipState (2 nichts, 4 Regen, 8 Schnee, 12 beides), inCloud, visKm, windKts, windGustKts} */
function weatherStates(sample) {
    const fd = sample || {};
    const precip = finite(fd.precipState), vis = finite(fd.visKm), wind = finite(fd.windKts), gust = finite(fd.windGustKts);
    const known = [2, 4, 8, 12].includes(precip);
    return {
        rain: known ? precip === 4 || precip === 12 : null,
        snow: known ? precip === 8 || precip === 12 : null,
        cloud: typeof fd.inCloud === 'boolean' ? fd.inCloud : null,
        poor_visibility: vis == null ? null : vis < POOR_VISIBILITY_KM,
        // Ohne Böenwert zählt der Wind allein: Böen meldet der Tracker nur, wenn es welche gibt.
        strong_wind: (wind != null && wind >= STRONG_WIND_KT) || (gust != null && gust >= STRONG_GUST_KT) ? true : wind == null ? null : false
    };
}

module.exports = {weatherStates, precipStateOf, POOR_VISIBILITY_KM, STRONG_WIND_KT, STRONG_GUST_KT};
