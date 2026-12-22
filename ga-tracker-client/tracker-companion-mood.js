'use strict';
// Stimmung des Freiflug-Passagiers bei einem wilden Flug (Umbauplan §23.13, Paket I3): von sportlich bis ängstlich.
// Eine Zuordnung Stimmung → Aufgabe ans Modell, Klang der Stimme, fester Ersatzsatz, Auskunft auf Nachfrage.
// Welche Stimmung gilt, entscheidet nur der Code aus Flugangst, Abenteuerlust, Humor, Anlass und Magen.

// Nur daran kann man Spaß haben; bei Wolken, Sicht und harter Landung gibt es nichts zu lachen.
const FUN_CAUSES = new Set(['bank', 'sink', 'turbulence']);
const SPORTY_MAX = 2, MIXED_MAX = 4, UNEASY_MAX = 7;
const THRILLED_FROM = 7, AMUSED_FROM = 4, DRY_HUMOR_FROM = 7;
// Ihre eigene Schwelle löst bei Flugangst 0 nie aus; Sportliche bemerken einen Anlass deshalb ab diesem festen Wert.
const SPORTY_LEVEL = 5;

const NO_QUESTION = ' Sag das dem Piloten von dir aus kurz, ohne ihn etwas zu fragen.';
const NO_MORE = ' Bitte ihn nicht um mehr davon.';
// sick: Stimmung, solange ihr übel ist ('' = keine). after: Klang ihrer Antworten kurz danach.
const MOODS = Object.freeze({
    thrilled: {
        task: 'Der Flug war gerade wild, und dir macht das riesigen Spaß.' + NO_QUESTION + NO_MORE,
        fixed: 'Hui, das macht ja richtig Spaß!',
        style: 'Klinge begeistert: lebhaft, etwas schneller und heller als sonst, mit hörbarem Lachen in der Stimme. Nicht schreien.',
        now: 'dir macht das gerade großen Spaß', later: 'dir hat das vorhin großen Spaß gemacht', sick: '', after: 'thrilled'
    },
    amused: {
        task: 'Der Flug war gerade wild, und dich amüsiert das.' + NO_QUESTION + NO_MORE,
        fixed: 'Na, hier ist ja was los.',
        style: 'Klinge amüsiert: entspannt, mit einem hörbaren Schmunzeln in der Stimme.',
        now: 'dich amüsiert das gerade', later: 'dich hat das vorhin amüsiert', sick: '', after: 'amused'
    },
    mixed: {
        task: 'Du hast dich beim Mitfliegen gerade kurz erschrocken und musst jetzt selbst darüber lachen.' + NO_QUESTION + NO_MORE,
        fixed: 'Huch, jetzt habe ich mich kurz erschrocken!',
        style: 'Klinge erst kurz erschrocken, mit hörbar eingezogener Luft, und gleich danach erleichtert und belustigt.',
        now: 'du hast dich gerade kurz erschrocken und lachst jetzt darüber', later: 'du hast dich vorhin kurz erschrocken und lachst jetzt darüber',
        sick: 'uneasy', after: 'amused'
    },
    dry: {
        task: 'Die Landung war hart, und du nimmst es mit trockenem Humor.' + NO_QUESTION,
        fixed: 'Gut, unten sind wir auf jeden Fall.',
        style: 'Klinge trocken: ruhig und fast unbewegt, mit einem kleinen Augenzwinkern.',
        now: 'du nimmst es mit Humor', later: 'du nimmst es mit Humor', sick: '', after: ''
    },
    uneasy: {
        task: 'Dir ist beim Mitfliegen gerade mulmig geworden. Sag das dem Piloten von dir aus kurz und ehrlich, ohne ihn etwas zu fragen.',
        ask: 'Dir ist beim Mitfliegen gerade mulmig geworden. Frag den Piloten von dir aus kurz, ob das normal ist.',
        fixed: 'Du, mir ist gerade etwas mulmig.',
        style: 'Klinge mulmig: etwas leiser und vorsichtiger als sonst, leicht angespannt, mit einem kleinen Zögern.',
        now: 'dir ist mulmig', later: 'dir war vorhin mulmig, jetzt geht es wieder', sick: 'uneasy', after: 'uneasy'
    },
    scared: {
        task: 'Du hast beim Mitfliegen gerade richtig Angst bekommen. Sag das dem Piloten von dir aus kurz und ehrlich, ohne ihn etwas zu fragen.',
        ask: 'Du hast beim Mitfliegen gerade richtig Angst bekommen. Frag den Piloten von dir aus kurz, ob das normal ist.',
        fixed: 'Du, ich habe gerade richtig Angst.',
        style: 'Klinge ängstlich: die Stimme zittrig, angespannt und etwas höher als sonst, mit flachem, schnellem Atem. Nicht schreien.',
        now: 'du hast richtig Angst', later: 'du hattest vorhin richtig Angst, jetzt geht es wieder', sick: 'scared', after: 'scared'
    }
});
const RULES = ' Es geht um dein Gefühl, nicht um den Magen. Mach ihm keine Vorwürfe und sag ihm nicht, wie er fliegen soll. Du weißt nur den Anlass, als Daten:';

const trait = (profile, key) => (Number.isInteger(profile?.traits?.[key]) ? profile.traits[key] : 0);

// Stimmung zu einem Anlass, '' = sie sagt dazu nichts und behält nichts.
function moodFor(profile, cause) {
    const anxiety = trait(profile, 'anxiety');
    if (anxiety > UNEASY_MAX) return 'scared';
    if (anxiety > MIXED_MAX) return 'uneasy';
    if (anxiety > SPORTY_MAX) return FUN_CAUSES.has(cause) ? 'mixed' : 'uneasy';
    if (cause === 'landing') return trait(profile, 'humor') >= DRY_HUMOR_FROM ? 'dry' : '';
    if (!FUN_CAUSES.has(cause)) return '';
    const adventure = trait(profile, 'adventure');
    return adventure >= THRILLED_FROM ? 'thrilled' : adventure >= AMUSED_FROM ? 'amused' : '';
}

// Reglerstufe für die Schwellen im Erkenner.
const triggerLevel = profile => trait(profile, 'anxiety') <= SPORTY_MAX ? SPORTY_LEVEL : trait(profile, 'anxiety');

const taskFor = event => (event.question ? MOODS[event.mood].ask : MOODS[event.mood].task) + RULES;
const fixedFor = event => MOODS[event.mood].fixed + (event.question ? ' Ist das normal?' : '');
const ttsStyle = mood => (MOODS[mood] ? `Sprich auf Deutsch natürlich wie im Gespräch im Cockpit. ${MOODS[mood].style} Nicht übertrieben spielen. Wortlaut beibehalten; diese Regieanweisung nicht mitsprechen.` : '');

module.exports = {MOODS, moodFor, triggerLevel, taskFor, fixedFor, ttsStyle};
