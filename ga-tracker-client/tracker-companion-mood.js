'use strict';
// Stimmung des Freiflug-Passagiers bei einem wilden Flug (Umbauplan §23.13, Paket I3): von sportlich bis ängstlich.
// Eine Zuordnung Stimmung → Aufgabe ans Modell, Klang der Stimme, fester Ersatzsatz, Auskunft auf Nachfrage.
// Welche Stimmung gilt, entscheidet nur der Code aus Flugangst, Abenteuerlust, Humor, Anlass und Magen.

// Nur daran kann man Spaß haben; bei Wolken und Sicht gibt es nichts zu lachen.
const FUN_CAUSES = new Set(['bank', 'sink', 'turbulence']);
const SPORTY_MAX = 2, MIXED_MAX = 4, UNEASY_MAX = 7;
const THRILLED_FROM = 7, AMUSED_FROM = 4, PLAIN_HUMOR_MAX = 3;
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
    // Nur nach der Landung (landingMood); Aufgabe und Satz stehen dort.
    pleased: {style: 'Klinge zufrieden: warm und entspannt, mit einem Lächeln in der Stimme.', after: ''},
    plain: {style: 'Klinge sachlich: ruhig und freundlich.', after: ''},
    relieved: {style: 'Klinge erleichtert: erst hörbar ausgeatmet, dann ruhiger und wärmer.', after: ''},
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
    if (!FUN_CAUSES.has(cause)) return '';
    const adventure = trait(profile, 'adventure');
    return adventure >= THRILLED_FROM ? 'thrilled' : adventure >= AMUSED_FROM ? 'amused' : '';
}

// ---- Landung: eine Stufe nach Härte (tracker-companion-landing), dazu eine Stimmung ----
const STAGES = Object.freeze({
    soft: {task: 'Ihr seid gerade sehr weich gelandet, und das verdient ein ehrliches Lob.', fixed: 'Das war eine schön weiche Landung.',
        cause: 'die weiche Landung gerade eben', word: 'sehr weich'},
    smooth: {task: 'Ihr seid gerade ordentlich gelandet, und du bist damit zufrieden.', fixed: 'Gut gelandet.',
        cause: 'die ordentliche Landung gerade eben', word: 'ordentlich, nichts Besonderes'},
    firm: {task: 'Ihr habt gerade etwas unsanft aufgesetzt.', fixed: 'Hoppla, das war etwas unsanft.',
        cause: 'das etwas unsanfte Aufsetzen gerade eben', word: 'etwas unsanft'},
    hard: {task: 'Die Landung war gerade hart.', fixed: 'Das war eine harte Landung.',
        cause: 'die harte Landung gerade eben', word: 'hart'}
});
// dry fehlt: Dafür gilt die abgenommene Aufgabe aus MOODS unverändert.
const LANDING = Object.freeze({
    pleased: {task: ''},
    plain: {task: ' Bleib dabei sachlich, ohne Scherz.'},
    amused: {task: ' Nimm es mit einem Augenzwinkern.'},
    relieved: {task: ' Fliegen macht dir Angst, und du bist erleichtert, wieder am Boden zu sein.', fixed: 'Puh, gut, dass wir unten sind.'},
    uneasy: {task: ' Dir ist dabei mulmig geworden.', fixed: 'Puh, das war hart. Mir ist etwas mulmig.'},
    scared: {task: ' Du hast dabei richtig Angst bekommen und bist erleichtert, wieder am Boden zu sein.', fixed: 'Das hat mich richtig erschreckt. Gut, dass wir unten sind.'},
    queasy: {task: ' Dir geht es vom Fliegen noch nicht gut, und du bist froh, wieder am Boden zu sein. Mach keinen Scherz.', fixed: 'Gut, dass wir unten sind. Mir geht es noch nicht so gut.'}
});
// touch = {hop, off: {side, far}} aus tracker-landing-touch, null = nichts Auffälliges.
const offWords = off => `${off.far ? 'deutlich' : 'etwas'} ${off.side} der Bahnmitte`;
const stageWord = (stage, touch) => [STAGES[stage].word, ...(touch?.hop ? ['mit einem Hüpfer'] : []), ...(touch?.off ? [offWords(touch.off)] : [])].join(', ');
function touchTask(touch) {
    const seen = [...(touch?.hop ? ['nach dem Aufsetzen noch einmal hochgehüpft'] : []), ...(touch?.off ? [offWords(touch.off) + ' aufgekommen'] : [])];
    return seen.length ? ` Dabei seid ihr ${seen.join(' und ')}. Erwähne das kurz mit.` : '';
}
const touchFixed = touch => (touch?.hop ? ' Ein kleiner Hüpfer war auch dabei.' : '') + (touch?.off ? ` Wir waren ${offWords(touch.off)}.` : '');
const LANDING_RULES = ' Mach ihm keine Vorwürfe, sag ihm nicht, wie er fliegen soll, und nenn keine Zahlen. Du weißt nur den Anlass, als Daten:';

function landingMood(profile, stage, sick) {
    if (sick) return 'queasy';
    const anxiety = trait(profile, 'anxiety'), plain = trait(profile, 'humor') <= PLAIN_HUMOR_MAX;
    if (anxiety > UNEASY_MAX) return stage === 'hard' ? 'scared' : 'relieved';
    if (stage === 'hard' && anxiety > SPORTY_MAX) return 'uneasy';
    if (plain) return 'plain';
    return stage === 'hard' ? 'dry' : stage === 'firm' ? 'amused' : 'pleased';
}
const landingTask = ({stage, mood, touch}) => (LANDING[mood] ? STAGES[stage].task + touchTask(touch) + LANDING[mood].task + NO_QUESTION + LANDING_RULES : MOODS[mood].task + touchTask(touch) + RULES);
const landingFixed = ({stage, mood, touch}) => (LANDING[mood] ? LANDING[mood].fixed || STAGES[stage].fixed : MOODS[mood].fixed) + touchFixed(touch);

// Reglerstufe für die Schwellen im Erkenner.
const triggerLevel = profile => trait(profile, 'anxiety') <= SPORTY_MAX ? SPORTY_LEVEL : trait(profile, 'anxiety');

const taskFor = event => (event.question ? MOODS[event.mood].ask : MOODS[event.mood].task) + RULES;
const fixedFor = event => MOODS[event.mood].fixed + (event.question ? ' Ist das normal?' : '');
const ttsStyle = mood => (MOODS[mood] ? `Sprich auf Deutsch natürlich wie im Gespräch im Cockpit. ${MOODS[mood].style} Nicht übertrieben spielen. Wortlaut beibehalten; diese Regieanweisung nicht mitsprechen.` : '');

module.exports = {MOODS, STAGES, stageWord, moodFor, landingMood, triggerLevel, taskFor, fixedFor, landingTask, landingFixed, ttsStyle};
