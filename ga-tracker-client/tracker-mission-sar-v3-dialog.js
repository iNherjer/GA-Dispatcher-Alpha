'use strict';
// Gespräch mit dem Einsatzbeobachter der freien SAR-Suche (docs/SAR Suchkern V3.md): Lagezeilen und Sprachbefehle für den
// Antwortzug (tracker-mission-pax-turn.js). Gelesen wird nur die öffentliche Sicht der Suche, nie Rezept oder geheimer Zustand.
// - Jeder Befehl geht als sar_action denselben Weg wie der Knopf (submitTrustedIntent). Der Missionsprozess prüft und kann ablehnen.
// - payload.spoken schaltet die feste Ansage zu diesem Befehl ab; ihr Satz kommt als Ergebnis zurück. Der Beobachter sagt
//   es in seinen Worten, fällt die KI danach aus, kommt der feste Satz. So gibt es auf eine Meldung genau eine Antwort.
// - Meldungen gelten sofort. Beenden fragt erst nach; nur ein Ja auf eine hörbar gestellte Frage der Suche beendet direkt.

const sarV3 = require('./tracker-mission-sar-v3-task');
const {sectorName} = require('./tracker-mission-sar-v3-voice');
const {S} = require('./tracker-companion-tool-base');

const finite = Number.isFinite;
const ATTEMPTS = 5, WAIT_MS = 400;
const SIDES = {voraus: 'ahead', rechts_voraus: 'right_ahead', rechts: 'right', rechts_hinten: 'right_behind', hinten: 'behind', links_hinten: 'left_behind', links: 'left', links_voraus: 'left_ahead'};
const SECTORS = {mitte: 'center', norden: 'n', nordosten: 'ne', osten: 'e', suedosten: 'se', sueden: 's', suedwesten: 'sw', westen: 'w', nordwesten: 'nw'};
const sector = {type: 'string', enum: Object.keys(SECTORS), description: 'Sektor des Suchgebiets'};

const TOOLS = [
    {name: 'sichtung_melden', description: 'Hält fest, dass der Pilot draußen etwas sieht, das zur Suche passen könnte, auch wenn er unsicher ist. Nur angeben, was er gesagt hat; fehlt die Richtung, fragst du danach.',
        parameters: S({seite: {type: 'string', enum: Object.keys(SIDES), description: 'Richtung vom Flugzeug aus'}, uhrzeit: {type: 'integer', description: 'Richtung als Uhrzeit, 12 ist voraus'},
            unter_uns: {type: 'boolean', description: 'liegt direkt unter dem Flugzeug'}, entfernung_nm: {type: 'number', description: 'Entfernung in Seemeilen, nur wenn er sie nennt'}})},
    {name: 'stelle_markieren', description: 'Hält die Position fest, weil das Flugzeug laut Pilot jetzt genau über der Stelle ist.'},
    {name: 'ueberflug_beantworten', description: 'Die Antwort des Piloten auf deine Frage, ob ihr gerade genau über der Stelle wart.',
        parameters: S({ja: {type: 'boolean', description: 'true, wenn ihr genau darüber wart'}}, ['ja'])},
    {name: 'kreis_ansagen', description: 'Der Pilot kreist jetzt um die Stelle oder kündigt es an.'},
    {name: 'stelle_verwerfen', description: 'Streicht die offene Sichtung: Der Pilot sagt, dass dort nichts ist oder er sie nicht weiter prüfen will.'},
    {name: 'stelle_melden', description: 'Gibt die zuletzt geprüfte Stelle als unbestätigt an die Leitstelle, weil der Pilot darauf besteht, obwohl du dort nichts erkannt hast.'},
    {name: 'richtung_ansagen', description: 'Schaltet deine laufenden Richtungsansagen zum Suchgebiet oder zu einem Sektor ein oder aus. Wo etwas liegt, steht schon in der Suchlage; dafür brauchst du das nicht.',
        parameters: S({an: {type: 'boolean', description: 'true = ansagen, false = aufhören'}, sektor: sector}, ['an'])},
    {name: 'sektor_waehlen', description: 'Der Pilot legt fest, in welchem Sektor ihr als Nächstes sucht.', parameters: S({sektor: sector}, ['sektor'])},
    {name: 'ausweichen', description: 'Der Pilot muss gerade ausweichen oder einen Umweg fliegen, etwa wegen Wetter, Verkehr oder Gelände. Dann drängst du nicht zurück zum Gebiet.',
        parameters: S({an: {type: 'boolean', description: 'true = weicht aus, false = ist damit fertig'}}, ['an'])},
    {name: 'weitersuchen', description: 'Der Pilot will auf die Frage nach dem Ende hin weitersuchen.'},
    {name: 'suche_beenden', description: 'Beendet die Suche für diesen Flug endgültig. Nur wenn der Pilot die Suche beenden will.'}
];
const NAMES = new Set(TOOLS.map(tool => tool.name));
const KIND = name => (NAMES.has(name) ? name === 'suche_beenden' ? 'act' : 'direct' : '');

const SAY = {
    de: {
        label: 'die Suche beenden', question: 'Soll ich der Leitstelle melden, dass wir die Suche beenden?', assessment: 'Die Lage an der Fundstelle ist noch nicht fertig aufgenommen. Sollen wir die Suche trotzdem jetzt beenden?',
        evade: 'Gut, flieg, wie du musst. Ich halte mich mit der Richtung zurück.', evadeOff: 'Gut, dann machen wir mit der Suche weiter.', done: 'Gut, ist festgehalten.',
        failed: 'Das habe ich gerade nicht festhalten können. Sag es mir bitte gleich noch einmal.', position_unavailable: 'Ich habe gerade keine Position von uns. Sag es mir bitte gleich noch einmal.',
        not_airborne: 'Das geht erst, wenn wir in der Luft sind.', search_ended: 'Unsere Suche ist schon beendet.', no_open_question: 'Dazu ist gerade nichts mehr offen.', no_open_suspect: 'Es ist gerade keine Sichtung offen.',
        no_such_site: 'Ich habe noch keine Stelle, die ich melden könnte.', site_position_missing: 'Von der Stelle habe ich keine genaue Position. Flieg bitte noch einmal darüber.', site_already_reported: 'Die Stelle ist schon gemeldet.',
        sector_invalid: 'Welchen Teil des Gebiets meinst du?'
    },
    en: {
        label: 'end the search', question: "Shall I tell the control centre that we're ending the search?", assessment: 'The scene at the site is not fully recorded yet. Shall we end the search now anyway?',
        evade: "Okay, fly the way you need to. I'll hold back with directions.", evadeOff: "Good, then let's carry on with the search.", done: 'Good, noted.',
        failed: "I couldn't note that just now. Please tell me again in a moment.", position_unavailable: "I don't have our position right now. Please tell me again in a moment.",
        not_airborne: "That only works once we're in the air.", search_ended: 'Our search is already over.', no_open_question: "There's nothing open on that any more.", no_open_suspect: "There's no open sighting right now.",
        no_such_site: "I don't have a spot I could report yet.", site_position_missing: "I don't have an exact position for that spot. Please fly over it once more.", site_already_reported: 'That spot is already reported.',
        sector_invalid: 'Which part of the area do you mean?'
    }
};
const say = language => SAY[language === 'en' ? 'en' : 'de'];

/**
 * Stand für Lagezeilen und Werkzeuge; null, wenn der Auftrag keine freie Suche ist.
 * execution: öffentlicher Missionsstand (allowedActions entscheidet wie beim Knopf), sample: letzte Telemetrie.
 */
function read(state, recipe, execution = null, sample = null) {
    if (!recipe?.sarSearchV3) return null;
    const sar = state?.poiTask?.sarV3 || sarV3.createState(recipe), view = sarV3.project(sar), pending = view.suspect?.mark?.kind === 'fix';
    const last = [...view.sites].reverse().find(site => site.position);
    return {view, home: sarV3.homeOf(recipe, sample), active: state?.flags?.active === true,
        live: Array.isArray(execution?.allowedActions) && execution.allowedActions.includes('sar_action'),
        askedAt: sar.state.endQuestion ? sar.state.endQuestion.askedAt : null, canInsist: pending || !!last && last.result !== 'reported_unconfirmed'};
}

/** Nur was jetzt etwas bewirken kann. */
function offered(t) {
    if (!t?.live) return [];
    const {view} = t, open = !view.found, hide = {sichtung_melden: !open, stelle_markieren: !open, kreis_ansagen: !open, ausweichen: !open, richtung_ansagen: !open, sektor_waehlen: !open,
        ueberflug_beantworten: !view.suspect?.overflightQuestionOpen, stelle_verwerfen: !view.suspect, stelle_melden: !open || !t.canInsist, weitersuchen: !view.endQuestion};
    return TOOLS.filter(tool => !hide[tool.name]).map(tool => ({...tool}));
}

const miles = value => `${String(value < 10 ? Math.round(value * 10) / 10 : Math.round(value)).replace('.', ',')} Seemeilen`;
const spot = place => `auf ${place.clock} Uhr, ${miles(place.distanceNm)}${place.minutes ? `, etwa ${place.minutes === 1 ? 'eine Minute' : `${place.minutes} Minuten`}` : ''}`;
const ago = (at, now) => { const min = Math.max(0, Math.round((now - at) / 60000)); return min < 1 ? 'eben' : min === 1 ? 'vor einer Minute' : `vor ${min} Minuten`; };
const REQUESTS = {overfly: 'genau darüberfliegen und Bescheid sagen, wenn ihr darüber seid', circle: 'eng darum kreisen', tighter_circle: 'noch einmal enger kreisen'};
const RESULTS = {dismissed: site => (site.by === 'pilot' ? 'vom Piloten gestrichen' : 'geprüft, dort ist nichts, was zum Auftrag passt'), unclear: () => 'ungeklärt geblieben',
    reported_unconfirmed: () => 'als unbestätigt an die Leitstelle gemeldet', confirmed: () => 'bestätigter Fund'};

/** Suchlage für den Auftrag des Beobachters, Zeilen auf Deutsch; [] ohne freie Suche. */
function situationLines(t, now = 0) {
    if (!t) return [];
    const {view} = t, here = view.situation, lines = ['SUCHLAGE (gilt jetzt und zusätzlich zur Lage oben; alle Uhrzeiten sind Richtungen vom Flugzeug aus):'];
    const names = level => view.sectors.filter(row => row.level === level).map(row => sectorName(row.id));
    const area = here ? here.inArea ? `Ihr seid im Suchgebiet, ${sectorName(here.sector)}. Seine Mitte liegt ${spot(here.areaCenter)}.` : `Das Suchgebiet liegt ${spot(here.areaCenter)}.` : '';
    if (!t.active && !view.ended) lines.push('Die Suche hat noch nicht begonnen.');
    if (area && !view.ended) lines.push(area);
    if (view.ended) {
        const what = {contact: 'Ihr habt den Fund bestätigt und gemeldet', unconfirmed_site: 'Ihr habt eine unbestätigte Stelle gemeldet, gefunden ist damit nichts'}[view.ended.reported]
            || (view.ended.areaVisited ? 'Gefunden habt ihr nichts' : 'Das Gebiet habt ihr nicht abgesucht');
        lines.push(`Eure Suche ist beendet. ${what}. Jetzt geht es nach Hause.`);
        if (t.home) lines.push(`Der Heimatplatz liegt ${spot(t.home)}.`);
        const told = view.aftermath?.messages || [];
        lines.push(told.length ? `Vom Boden habt ihr inzwischen gehört, neueste Nachricht zuletzt: ${told.map(message => `${ago(message.at, now)}: ${message.text.de}`).join(' ')} Das ist der letzte Stand, den gibst du auf Nachfrage weiter.`
            : 'Vom Boden gibt es noch keine Nachricht. Wie es dort weitergeht, weißt du nicht.');
        return lines;
    }
    if (view.found) lines.push(`Gefunden und gemeldet: ${view.found.label}. Du nimmst noch die Lage auf, dafür soll er in der Nähe bleiben. Über den Zustand von Menschen weißt du nichts.`);
    else lines.push(view.suspect ? 'Gefunden ist noch nichts, aber eine Sichtung ist offen.' : 'Gefunden ist noch nichts.');
    if (view.suspect && !view.found) {
        const s = view.suspect;
        lines.push(`Offene Sichtung, gemeldet von ${s.source === 'pilot' ? 'ihm' : 'dir'}${s.clock ? `, zuletzt auf ${s.clock} Uhr` : ''}. Du hast sie nicht erkannt und weißt nicht, was es ist.${REQUESTS[s.request] ? ` Zum Klären soll er ${REQUESTS[s.request]}.` : ''}${s.circleAnnounced ? ' Er kreist gerade darum.' : ''}${s.overflightQuestionOpen ? ' Du hast gefragt, ob ihr gerade genau darüber wart; seine Antwort fehlt noch.' : ''}`);
    }
    if (view.endQuestion) lines.push('Gefragt ist, ob ihr die Suche beendet; seine Antwort fehlt noch.');
    if (!view.found) {
        const rows = [['noch nicht gesehen', names('none')], ['teilweise gesehen', names('partial')], ['gründlich abgesucht', names('thorough')]].filter(([, list]) => list.length);
        lines.push(`Sektoren: ${rows.map(([label, list]) => `${label}: ${list.length === 9 ? 'alle' : list.join(', ')}`).join('; ')}.`);
        const wanted = view.selectedSector || view.suggestedSector;
        if (wanted) lines.push(`${view.selectedSector ? 'Er hat festgelegt' : 'Du würdest vorschlagen'}: als Nächstes ${sectorName(wanted)}${here?.nextSector?.sector === wanted ? `, das liegt ${spot(here.nextSector)}` : ''}.`);
        lines.push(view.evading ? 'Er weicht gerade aus, du drängst nicht.' : `Deine laufenden Richtungsansagen sind ${view.guidance ? 'eingeschaltet' : 'ausgeschaltet'}.`);
    }
    const sites = view.sites.filter(site => RESULTS[site.result] && site.result !== 'confirmed');
    if (sites.length) lines.push(`Frühere Stellen: ${sites.slice(-5).map(site => `${site.sector ? `${sectorName(site.sector)} ` : ''}${RESULTS[site.result](site)}`).join('; ')}.`);
    lines.push(view.hints.length ? `Hinweise der Leitstelle, unbestätigt, neuester zuletzt: ${view.hints.map(hint => `etwas ${sectorName(hint.sector)}${hint.part ? `, dort eher der Teil ${sectorName(hint.part)}` : ''}${hint.landmark ? `, in der Nähe von ${hint.landmark}` : ''}`).join('; ')}.`
        : 'Von der Leitstelle gibt es noch keinen Hinweis.');
    return lines;
}

/** Werkzeugaufruf -> Befehl; null bei unbrauchbaren Angaben. */
function command(name, args = {}, direct = false) {
    const own = Object.hasOwn;
    switch (name) {
        case 'sichtung_melden': {
            const hour = Number(args.uhrzeit), far = Number(args.entfernung_nm);
            return {action: 'report_sighting', ...(args.unter_uns === true ? {below: true} : Number.isInteger(hour) && hour >= 1 && hour <= 12 ? {clock: hour} : own(SIDES, args.seite || '') ? {side: SIDES[args.seite]} : {}),
                ...(far > 0 ? {distanceNm: far} : {})};
        }
        case 'stelle_markieren': return {action: 'mark_position'};
        case 'ueberflug_beantworten': return {action: 'answer_overflight', value: args.ja === true};
        case 'kreis_ansagen': return {action: 'announce_circle'};
        case 'stelle_verwerfen': return {action: 'dismiss_suspect'};
        case 'stelle_melden': return {action: 'insist_site'};
        case 'richtung_ansagen': return {action: 'set_guidance', value: args.an !== false, ...(own(SECTORS, args.sektor || '') ? {sector: SECTORS[args.sektor]} : {})};
        case 'sektor_waehlen': return own(SECTORS, args.sektor || '') ? {action: 'select_sector', sector: SECTORS[args.sektor]} : null;
        case 'ausweichen': return {action: 'set_evading', value: args.an !== false};
        case 'weitersuchen': return {action: 'answer_end', value: false};
        case 'suche_beenden': return direct ? {action: 'answer_end', value: true} : {action: 'end_search', confirmed: true};
        default: return null;
    }
}

/**
 * Führt einen Befehl aus. submit({payload, suffix}): Weg des Knopfs, liefert das Ergebnis der Mission samt sar.reply.
 * capturedAt: Sprechbeginn, danach richtet sich die Position. Zugesagt wird nur, was die Mission angenommen hat.
 */
async function perform(name, args, {submit, language = 'de', capturedAt = null, direct = false, isCurrent = () => true, wait = ms => new Promise(resolve => setTimeout(resolve, ms)), waitMs = WAIT_MS}) {
    const words = say(language), wanted = command(name, args, direct);
    const refuse = key => { const text = words[key] || words.failed; return {ok: false, response: {fehler: text}, final: true, speak: text, failSpeak: text}; };
    if (!wanted) return refuse('sector_invalid');
    const payload = {...wanted, spoken: true, ...(finite(capturedAt) ? {speechStartAt: capturedAt} : {})};
    let result = null;
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
        if (!isCurrent()) return {ok: false, response: {fehler: 'Mission beendet'}};
        try { result = await submit({payload, suffix: String(attempt)}); } catch { result = null; }
        if (result?.ok || result?.error !== 'mission_revision_conflict') break;
        await wait(waitMs);
    }
    if (!result?.ok) return refuse(String(result?.error || '').replace(/^sar_/, ''));
    const fixed = result.sar?.reply?.[language === 'en' ? 'en' : 'de'] || (name === 'ausweichen' ? wanted.value ? words.evade : words.evadeOff : words.done);
    // Der Satz ist das Ergebnis, nicht die Vorgabe: Der Beobachter antwortet mit einem weiteren Abruf in seinen Worten.
    return {ok: true, response: {status: 'festgehalten', ergebnis: fixed, hinweis: 'Das ist der neue Stand; sag es ihm mit allem, was darin steht, in deinen Worten.'}, final: false, confirm: fixed};
}

/** Beenden fragt erst nach; ausgeführt wird nur über bestaetigen. */
function endProposal(t, options) {
    const words = say(options.language);
    return {proposal: {label: words.label, key: 'end', question: t?.view.found ? words.assessment : words.question, apply: async () => {
        const done = await perform('suche_beenden', {}, options);
        return done.ok ? {speak: done.confirm} : {refused: done.response.fehler, speak: done.speak};
    }}};
}

module.exports = {TOOLS, KIND, read, offered, situationLines, command, perform, endProposal, say};
