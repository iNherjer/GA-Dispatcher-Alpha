'use strict';

// Zeitkritische feste Sätze des Fluglehrers (docs/Training Fluglehrer Plan.md §7c, Paket T5 Teil 2): deutscher Satz, wie
// ihn tracker-mission-training-speech.js sagt, und seine englische Fassung. Diese Sätze liegen je Stimme fertig auf dem PC.
const PHASES = {
    'Jetzt sauber auf den Zielkurs ausleiten.': 'Now roll out cleanly on the target heading.',
    'Gleich ausleiten.': 'Roll out shortly.',
    'Halte Kurs und Höhe stabil.': 'Keep heading and altitude steady.',
    'Jetzt auf die Zielhöhe sinken. Halte dabei deinen Kurs.': 'Now descend to the target altitude. Hold your heading.',
    'Jetzt auf die Zielhöhe steigen. Halte dabei deinen Kurs.': 'Now climb to the target altitude. Hold your heading.',
    'Zielhöhe erreicht. Halte Kurs und Höhe stabil.': 'Target altitude reached. Keep heading and altitude steady.',
    'Stabilisiere die Ausgangslage.': 'Settle into the starting position.',
    'Jetzt langsam verzögern und die Höhe halten.': 'Now slow down gradually and hold your altitude.',
    'Das Abkippen abwarten.': 'Wait for the stall to break.',
    'Abkippen erkannt. Anstellwinkel reduzieren und sauber abfangen.': 'Stall break. Reduce the angle of attack and recover smoothly.'
};
const CORRECTIONS = {
    'Du steigst aus der Höhe. Korrigiere sanft.': 'You are climbing off your altitude. Correct gently.',
    'Du verlierst Höhe. Korrigiere sanft.': 'You are losing altitude. Correct gently.',
    'Belastung reduzieren.': 'Ease off the load.',
    'Flügel waagerecht.': 'Wings level.',
    'Den Zielkurs noch etwas korrigieren.': 'Adjust a little more to the target heading.',
    'Kurvenrichtung prüfen.': 'Check your turn direction.',
    'Etwas weniger Querneigung.': 'A little less bank.',
    'Etwas mehr Querneigung.': 'A little more bank.',
    'Kurs halten.': 'Hold your heading.',
    'Achte auf deine Geschwindigkeit.': 'Watch your speed.',
    'Jetzt auf der Zielhöhe abfangen.': 'Level off at the target altitude now.',
    'Sinkrate etwas reduzieren.': 'Reduce your descent rate a little.',
    'Steigrate etwas reduzieren.': 'Reduce your climb rate a little.',
    'Anstellwinkel reduzieren.': 'Reduce the angle of attack.',
    'Sinken abfangen.': 'Stop the descent.',
    'Du bist unter der Mindesthöhe. Bitte gleich wieder steigen.': 'You are below the minimum altitude. Please climb again right away.',
    'Das Fahrwerk ist noch eingefahren.': 'The landing gear is still up.',
    'Die Parkbremse ist noch gesetzt.': 'The parking brake is still set.',
    'Ist die Parkbremse gelöst?': 'Is the parking brake released?'
};
const TENDENCIES = {
    'Du beginnst zu steigen.': 'You are starting to climb.', 'Deine Höhe nimmt zu.': 'Your altitude is increasing.',
    'Du beginnst zu sinken.': 'You are starting to descend.', 'Deine Höhe nimmt ab.': 'Your altitude is decreasing.',
    'Du driftest nach rechts.': 'You are drifting right.', 'Dein Kurs wandert nach rechts.': 'Your heading is moving right.',
    'Du driftest nach links.': 'You are drifting left.', 'Dein Kurs wandert nach links.': 'Your heading is moving left.',
    'Die Querneigung nimmt zu.': 'The bank is increasing.', 'Die Kurve wird steiler.': 'The turn is getting steeper.',
    'Die Querneigung nimmt ab.': 'The bank is decreasing.', 'Die Kurve wird flacher.': 'The turn is getting shallower.',
    'Die linke Fläche geht nach unten.': 'The left wing is dropping.', 'Die rechte Fläche geht nach unten.': 'The right wing is dropping.'
};
const STARTS = {
    'Gut, halte jetzt Kurs und Höhe.': 'Good, now hold heading and altitude.',
    'Gut, stabilisiere jetzt die Ausgangslage.': 'Good, now settle into the starting position.'
};
for (const [de, en] of [['dem Vollkreis', 'the full circle'], ['der Kursumkehr', 'the course reversal']])
    for (const [deSide, enSide] of [['', ''], [' nach links', ' to the left'], [' nach rechts', ' to the right']])
        STARTS[`Gut, beginne jetzt mit ${de}${deSide}. Achte dabei auf deine Höhe.`] = `Good, now begin ${en}${enSide}. Watch your altitude.`;

const PHRASES = Object.freeze({...STARTS, ...PHASES, ...CORRECTIONS, ...TENDENCIES});
const KNOWN = {de: new Set(Object.keys(PHRASES)), en: new Set(Object.values(PHRASES))};
const english = line => (Object.hasOwn(PHRASES, line) ? PHRASES[line] : '');
/** Ist das genau einer der festen Sätze in dieser Sprache? */
const known = (line, language) => KNOWN[language === 'en' ? 'en' : 'de'].has(line);

const REMARKS = ['Die Parkbremse ist noch gesetzt.', 'Ist die Parkbremse gelöst?', 'Anstellwinkel reduzieren.', 'Das Fahrwerk ist noch eingefahren.', 'Sinkrate etwas reduzieren.', 'Etwas weniger Querneigung.'];
const BASE = ['Du verlierst Höhe. Korrigiere sanft.', 'Du steigst aus der Höhe. Korrigiere sanft.', 'Flügel waagerecht.',
    'Du bist unter der Mindesthöhe. Bitte gleich wieder steigen.', 'Du beginnst zu sinken.', 'Du beginnst zu steigen.', 'Deine Höhe nimmt ab.', 'Deine Höhe nimmt zu.'];
const HEADING = ['Kurs halten.', 'Du driftest nach rechts.', 'Du driftest nach links.', 'Dein Kurs wandert nach rechts.', 'Dein Kurs wandert nach links.'];
/** Alle Sofortsätze einer Übung, die wichtigsten zuerst (deutsch). */
function forExercise(ex) {
    const side = ex?.direction === 'left' ? ' nach links' : ex?.direction === 'right' ? ' nach rechts' : '';
    if (ex?.type === 'turn_180' || ex?.type === 'constant_bank_360')
        return [`Gut, beginne jetzt mit ${ex.type === 'turn_180' ? 'der Kursumkehr' : 'dem Vollkreis'}${side}. Achte dabei auf deine Höhe.`,
            'Gleich ausleiten.', 'Jetzt sauber auf den Zielkurs ausleiten.', 'Etwas weniger Querneigung.', 'Etwas mehr Querneigung.', ...BASE,
            'Den Zielkurs noch etwas korrigieren.', 'Kurvenrichtung prüfen.', 'Belastung reduzieren.',
            'Die Querneigung nimmt zu.', 'Die Querneigung nimmt ab.', 'Die Kurve wird steiler.', 'Die Kurve wird flacher.'];
    if (ex?.type === 'altitude_step_hold') {
        const down = ex.direction === 'descent';
        return ['Gut, halte jetzt Kurs und Höhe.', `Jetzt auf die Zielhöhe ${down ? 'sinken' : 'steigen'}. Halte dabei deinen Kurs.`,
            'Jetzt auf der Zielhöhe abfangen.', 'Zielhöhe erreicht. Halte Kurs und Höhe stabil.', ...BASE, ...HEADING,
            down ? 'Sinkrate etwas reduzieren.' : 'Steigrate etwas reduzieren.', 'Achte auf deine Geschwindigkeit.'];
    }
    if (ex?.type === 'stall_recovery')
        return ['Gut, stabilisiere jetzt die Ausgangslage.', 'Abkippen erkannt. Anstellwinkel reduzieren und sauber abfangen.', 'Anstellwinkel reduzieren.', 'Sinken abfangen.',
            'Jetzt langsam verzögern und die Höhe halten.', 'Das Abkippen abwarten.', ...BASE, ...HEADING, 'Die linke Fläche geht nach unten.', 'Die rechte Fläche geht nach unten.'];
    return [];
}
/** Sätze für die geplanten und die gerade angesetzte Übung, ohne Doppelte; eine weitere freiwillige Übung zählt erst, wenn sie ansteht. */
function forLesson(recipe, activeIndex = -1, ids = []) {
    const exercises = Array.isArray(recipe?.exercises) ? recipe.exercises : [], planned = Number(recipe?.requiredCount) || exercises.length;
    const rank = ex => { const place = ids.indexOf(ex.id); return place < 0 ? ids.length : place; };
    const order = exercises.map((ex, index) => ({ex, index})).sort((x, y) => rank(x.ex) - rank(y.ex) || x.index - y.index)
        .filter(({index}, place) => place < planned || index === activeIndex)
        .sort((x, y) => Number(y.index === activeIndex) - Number(x.index === activeIndex));
    // REMARKS kann in jedem Training fällig werden (tracker-mission-training-remarks.js).
    return order.length ? [...new Set([...order.flatMap(({ex}) => forExercise(ex)), ...REMARKS])] : [];
}

// So lange nach der Entscheidung darf ein Satz noch beginnen: ein Stichwort nur kurz, der Auftrag für einen Abschnitt länger.
const CALM = new Set([...Object.keys(STARTS), 'Halte Kurs und Höhe stabil.', 'Jetzt auf die Zielhöhe sinken. Halte dabei deinen Kurs.', 'Jetzt auf die Zielhöhe steigen. Halte dabei deinen Kurs.',
    'Zielhöhe erreicht. Halte Kurs und Höhe stabil.', 'Stabilisiere die Ausgangslage.', 'Jetzt langsam verzögern und die Höhe halten.', 'Das Abkippen abwarten.']);
const windowMs = line => (CALM.has(line) ? 15000 : 6000);

module.exports = {PHRASES, windowMs, english, known, forExercise, forLesson};
