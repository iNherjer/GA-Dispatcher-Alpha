'use strict';
// Gemeinsame Grundlage der Werkzeug-Bausteine des Freiflug-Passagiers (Umbauplan §23.4):
// Hilfsfunktionen, Objektarten, die letzte Telemetrie und der Umgebungsspeicher auf Abruf.
// Kein Werkzeug hier; die Bausteine und der Werkzeugkasten (tracker-companion-toolbox) bauen darauf auf.

const S = (properties = {}, required = []) => ({type: 'object', properties, required});
const finite = value => (value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));
const clean = (value, max) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
const decimal = value => String(value).replace('.', ',');
// Antwort eines lesenden Werkzeugs: Daten oder ehrlicher Fehler.
const readResult = (value, missing) => (value ? {response: {daten: value}} : {response: {fehler: missing}});

function distanceNm(a, b) {
    const dLat = (b.lat - a.lat) * 60, dLon = (b.lon - a.lon) * 60 * Math.cos(a.lat * Math.PI / 180);
    return Math.hypot(dLat, dLon);
}

// Objektarten, wie das Modell sie nennt -> Art der Karten- und Wikipedia-Auswertung.
const KIND_WORDS = {strasse: 'road', bruecke: 'bridge', fluss: 'river', see: 'lake', ort: 'place', burg: 'castle',
    kirche: 'church', turm: 'tower', berg: 'mountain', flugplatz: 'airfield', windrad: 'wind', industrie: 'industry',
    kraftwerk: 'power', steinbruch: 'quarry'};
const KIND_NAMES = Object.fromEntries(Object.entries(KIND_WORDS).map(([word, kind]) => [kind, word]));
const KIND_LIST = Object.keys(KIND_WORDS);

// Letzte Telemetrie (observe je Takt) mit den Ableitungen, die mehrere Bausteine brauchen.
function createFlightSample() {
    let last = null;
    return Object.freeze({
        get: () => last,
        // Liefert die vorige Telemetrie (für Übergänge wie Abheben und Landen).
        set(input) { const before = last; last = input; return before; },
        position() {
            return last && finite(last.lat) != null && finite(last.lon) != null
                ? {lat: last.lat, lon: last.lon, hdg: finite(last.hdg)} : null;
        },
        own() {
            return last ? {lat: last.lat, lon: last.lon, altFt: finite(last.altFt), hdg: finite(last.hdg), onGround: last.onGround === true,
                inCloud: last.inCloud === true, visKm: finite(last.visKm)} : {};
        },
        // Verkehr nur auf Abruf: der Tracker legt eine Abfragefunktion in die Telemetrie (keine Rechnung je Takt).
        contacts() {
            if (typeof last?.traffic !== 'function') return null;
            try { return last.traffic(); } catch { return null; }
        }
    });
}

// Umgebungsspeicher (Kartenkacheln): entsteht erst bei der ersten Frage, nach 10 min ohne Nutzung verworfen.
const SURROUNDINGS_IDLE_MS = 10 * 60 * 1000;
function createSurroundingsLease({createSurroundings = null, now = Date.now} = {}) {
    let surroundings = null, usedAt = 0;
    return Object.freeze({
        available: () => !!createSurroundings,
        get() {
            if (!createSurroundings) return null;
            usedAt = now();
            if (!surroundings) {
                const abort = new AbortController();
                surroundings = {abort, cache: createSurroundings({signal: abort.signal, areas: true})};
            }
            return surroundings.cache;
        },
        idle() { if (surroundings && now() - usedAt > SURROUNDINGS_IDLE_MS) { surroundings.abort.abort(); surroundings = null; } },
        close() { if (surroundings) { surroundings.abort.abort(); surroundings = null; } }
    });
}

module.exports = {S, finite, clean, decimal, readResult, distanceNm, KIND_WORDS, KIND_NAMES, KIND_LIST,
    createFlightSample, createSurroundingsLease, SURROUNDINGS_IDLE_MS};
