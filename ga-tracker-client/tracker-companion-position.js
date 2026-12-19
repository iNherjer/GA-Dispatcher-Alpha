'use strict';
// Position des Freiflug-Passagiers (Werkzeugkasten, Umbauplan §23.10 Paket G):
// - position_bestimmen (read): reine Daten für eine Positionsangabe wie im Funk. Nächster Flugplatz mit Entfernung
//   und Richtung vom Platz zum Flugzeug (16-teilige Windrose), nächster Ort laut Karte, Höhe nach Höhenmesser
//   (Rückfall wahre Höhe), Kurs und Geschwindigkeit über Grund, zuständige Stelle aus der Funkliste.
// Formulieren und Buchstabieren macht das Modell. VFR-Meldepunkte hat der Companion nicht: weggelassen.
// Lage bleibt im Speicher, ins Log kommen nur Merkmale (wie bei den Nearest-Plätzen).

const lookups = require('./tracker-pax-lookups');
const {finite, clean, decimal} = require('./tracker-companion-tool-base');

// Windrose in 16 Teilen, ab Nord im Uhrzeigersinn: Kürzel und Lage „vom Bezugspunkt aus“.
const ROSE = [['N', 'nördlich'], ['NNO', 'nordnordöstlich'], ['NO', 'nordöstlich'], ['ONO', 'ostnordöstlich'],
    ['O', 'östlich'], ['OSO', 'ostsüdöstlich'], ['SO', 'südöstlich'], ['SSO', 'südsüdöstlich'],
    ['S', 'südlich'], ['SSW', 'südsüdwestlich'], ['SW', 'südwestlich'], ['WSW', 'westsüdwestlich'],
    ['W', 'westlich'], ['WNW', 'westnordwestlich'], ['NW', 'nordwestlich'], ['NNW', 'nordnordwestlich']];
function compassPoint(bearing) {
    const value = ((Number(bearing) % 360) + 360) % 360;
    const [short, side] = ROSE[Math.round(value / 22.5) % 16];
    return {short, side};
}

// Lage des Flugzeugs vom Bezugspunkt aus (Peilung Platz -> Flugzeug), wie in der Positionsmeldung.
function fromReference(reference, here) {
    const {nm, bearing} = lookups.distanceBearing(reference, here);
    return {nm, bearing, ...compassPoint(bearing)};
}

const AT_FIELD_NM = 1.5;   // am Boden: so nah heißt „am Platz“
const OVER_FIELD_NM = 1;   // in der Luft: so nah heißt „über dem Platz“
const PLACE_MAX_NM = 6;    // weiter weg ist ein Ort keine brauchbare Angabe
const OVER_PLACE_NM = 0.5;
const TRACK_MIN_NM = 0.05; // Kurs über Grund erst ab diesem Weg zwischen zwei Proben
const TRACK_MAX_AGE_MS = 30000;
const nmText = value => decimal(value < 10 ? (Math.round(value * 10) / 10).toFixed(1).replace(/\.0$/, '') : String(Math.round(value)));
const degText = value => String(Math.round(value) % 360 || 360).padStart(3, '0');

const TOOLS = [
    {name: 'position_bestimmen', kind: 'read',
        description: 'Bestimmt, wo wir sind: nächster Flugplatz mit Entfernung und Richtung vom Platz aus, nächster Ort, Höhe, Kurs, Geschwindigkeit, zuständige Funkstelle.'}
];

/**
 * radioList(): Funkliste mit nearest und current; radioCatalog(): Plätze des Nearest-Umkreises (mit Frequenzen);
 * surroundings: Umgebungsspeicher auf Abruf (Orte aus den Kartenkacheln). sample: createFlightSample.
 */
function createPosition({sample, surroundings = null, radioList = () => null, radioCatalog = () => [], now = Date.now, log = () => {}} = {}) {
    // Kurs über Grund aus zwei Proben (der Tracker liefert nur den Steuerkurs): ältere Probe, sobald genug Weg dazwischen.
    let anchor = null, track = null;
    function observe(input) {
        const lat = finite(input?.lat), lon = finite(input?.lon);
        if (lat == null || lon == null) return;
        // Versetzen (Slew) ist kein Flug: kein Kurs aus dem Sprung.
        if (input.slewActive === true) { anchor = null; track = null; return; }
        const t = finite(input.observedAt) ?? now();
        if (!anchor || t - anchor.t > TRACK_MAX_AGE_MS) { anchor = {lat, lon, t}; return; }
        const moved = lookups.distanceBearing(anchor, {lat, lon});
        if (moved.nm >= TRACK_MIN_NM) { track = {deg: moved.bearing, t}; anchor = {lat, lon, t}; }
    }

    function airports(here) {
        const rows = [];
        const add = apt => {
            if (!apt || finite(apt.lat) == null || finite(apt.lon) == null || !(apt.icao || apt.name)) return;
            const key = apt.icao || apt.name;
            if (rows.some(row => (row.icao || row.name) === key)) return;
            rows.push({icao: clean(apt.icao, 8).toUpperCase(), name: clean(apt.name, 60), kind: clean(apt.kind, 40),
                lat: Number(apt.lat), lon: Number(apt.lon), freq: apt.frequency || null});
        };
        try { (radioList()?.nearest?.airports || []).forEach(add); } catch { /* Funkliste ist nur Zugabe. */ }
        try { (radioCatalog() || []).forEach(add); } catch { /* Katalog ist nur Zugabe. */ }
        return rows.map(apt => ({apt, ...fromReference(apt, here)})).sort((a, b) => a.nm - b.nm);
    }

    async function nearestPlace(here) {
        const cache = surroundings?.get?.();
        if (!cache) return null;
        let found = null;
        try { found = await cache.lookup({lat: here.lat, lon: here.lon}, {kinds: ['place']}, {waitMs: 2500}); } catch { found = null; }
        const best = (found?.features || []).filter(f => f.name && f.at && finite(f.at.lat) != null)
            .map(f => ({name: f.name, ...fromReference(f.at, here)})).sort((a, b) => a.nm - b.nm)[0];
        return best && best.nm <= PLACE_MAX_NM ? best : null;
    }

    const aptName = apt => [apt.icao, apt.name].filter(Boolean).join(' ') + (apt.kind ? ` (${apt.kind})` : '');

    async function locateSelf() {
        const own = sample.get();
        const here = sample.position();
        if (!here) return {response: {fehler: 'Position unbekannt'}};
        const ground = own?.onGround === true;
        const lines = [];
        const near = airports(here);
        const first = near[0];
        if (first) {
            if (ground && first.nm <= AT_FIELD_NM) lines.push(`Am Boden am Platz ${aptName(first.apt)}.`);
            else if (!ground && first.nm <= OVER_FIELD_NM) lines.push(`Über dem Platz ${aptName(first.apt)} (${nmText(first.nm)} NM).`);
            else lines.push(`Nächster Flugplatz: ${aptName(first.apt)}. Wir sind ${nmText(first.nm)} NM ${first.side} davon (vom Platz aus ${degText(first.bearing)}°, ${first.short}).`);
            // Ein zweiter Platz mit Kennung als weitere Bezugsgröße (etwa wenn der nächste ein kleines Gelände ist);
            // am Boden am Platz überflüssig (Probe G3).
            const second = ground && first.nm <= AT_FIELD_NM ? null : near.slice(1).find(row => row.apt.icao && row.nm <= 25);
            if (second) lines.push(`Weiterer Platz: ${aptName(second.apt)}, ${nmText(second.nm)} NM ${second.side} davon (${second.short}).`);
        } else lines.push('Kein Flugplatz in der Nähe bekannt.');
        const place = await nearestPlace(here);
        if (place) lines.push(place.nm <= OVER_PLACE_NM ? `Ort: direkt über ${place.name}.` : `Nächster Ort laut Karte: ${place.name}, wir sind ${nmText(place.nm)} NM ${place.side} davon (${place.short}).`);
        const indicated = finite(own?.indicatedAltFt), trueAlt = finite(own?.altFt), agl = finite(own?.aglFt), gs = finite(own?.gsKts);
        if (!ground) {
            if (indicated != null) lines.push(`Höhe ${Math.round(indicated)} ft laut Höhenmesser (MSL)${agl != null ? `, etwa ${Math.round(agl)} ft über Grund` : ''}.`);
            else if (trueAlt != null) lines.push(`Höhe ${Math.round(trueAlt)} ft über dem Meer (wahre Höhe, Höhenmesser nicht verfügbar)${agl != null ? `, etwa ${Math.round(agl)} ft über Grund` : ''}.`);
        }
        const freshTrack = track && now() - track.t <= TRACK_MAX_AGE_MS && gs != null && gs >= 30 ? track.deg : null;
        if (ground) lines.push(gs != null && gs >= 3 ? `Wir rollen, ${Math.round(gs)} kt.` : 'Wir stehen.');
        else if (freshTrack != null) lines.push(`Kurs über Grund ${degText(freshTrack)}°${gs != null ? `, Geschwindigkeit über Grund ${Math.round(gs)} kt` : ''}.`);
        else if (here.hdg != null) lines.push(`Steuerkurs ${degText(here.hdg)}° (rechtweisend)${gs != null ? `, Geschwindigkeit über Grund ${Math.round(gs)} kt` : ''}.`);
        let current = null;
        try { current = radioList()?.current || null; } catch { current = null; }
        if (current) lines.push(`Zuständige Stelle: ${lookups.currentText(current)}.`);
        log(`COMPANION_TOOL position apt=${first ? 1 : 0} at_field=${first && first.nm <= (ground ? AT_FIELD_NM : OVER_FIELD_NM) ? 1 : 0} place=${place ? 1 : 0}`
            + ` alt=${ground ? 'ground' : indicated != null ? 'indicated' : trueAlt != null ? 'true' : '-'} track=${freshTrack != null ? 1 : 0} fis=${current ? 1 : 0}`);
        return {response: {daten: `Position (Richtungen rechtweisend, vom Bezugspunkt zum Flugzeug):\n${lines.map(line => `- ${line}`).join('\n')}`}};
    }

    function run(name) {
        return name === 'position_bestimmen' ? locateSelf() : null;
    }

    function reset() { anchor = null; track = null; }

    return Object.freeze({tools: TOOLS, offers: () => true, run, observe, reset});
}

module.exports = {createPosition, compassPoint, fromReference, TOOLS};
