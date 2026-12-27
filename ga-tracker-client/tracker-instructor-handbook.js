'use strict';
// Fachwissen des Fluglehrers (docs/Training Fluglehrer Plan.md §7d): schlägt in zwei FAA-Handbüchern nach.
// - Daten: instructor-handbook.json.gz, erzeugt von tools/build-instructor-handbook.mjs; erst bei der ersten Frage geladen.
// - Das Modell nennt englische Fachbegriffe und das Kapitel, der Code liefert die passenden Abschnitte mit Seite.
//   Es ist eine reine Textsuche für eine Auskunft und löst nie eine Aktion aus.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const {S, clean} = require('./tracker-companion-tool-base');

const FILE = path.join(__dirname, 'instructor-handbook.json.gz');
const TOTAL_CHARS = 8500, MORE = 6, CHAPTER_BOOST = 1.6, TITLE_WEIGHT = 5, K1 = 1.2, B = 0.75, PHRASE = 0.5, CANDIDATES = 60, CHUNK = 60;
// Kapitel, die Regeln, Dienste oder Verfahren der USA beschreiben.
const US_CHAPTERS = new Set(['PHAK-9', 'PHAK-13', 'PHAK-14', 'PHAK-15', 'PHAK-16', 'AFH-1', 'AFH-8', 'AFH-17']);
const BOOK_NAMES = {PHAK: 'FAA-Handbuch für Flugwissen (PHAK)', AFH: 'FAA-Handbuch für Flugpraxis (AFH)'};
// Fest im Werkzeug, damit die Daten dafür nicht geladen werden müssen; der Test vergleicht mit der Datei.
const CHAPTERS = {
    PHAK: {2: 'Aeronautical Decision-Making', 3: 'Aircraft Construction', 4: 'Principles of Flight', 5: 'Aerodynamics of Flight', 6: 'Flight Controls', 7: 'Aircraft Systems', 8: 'Flight Instruments',
        9: 'Flight Manuals and Other Documents', 10: 'Weight and Balance', 11: 'Aircraft Performance', 12: 'Weather Theory', 13: 'Aviation Weather Services', 14: 'Airport Operations', 15: 'Airspace', 16: 'Navigation', 17: 'Aeromedical Factors'},
    AFH: {1: 'Introduction to Flight Training', 2: 'Ground Operations', 3: 'Basic Flight Maneuvers', 4: 'Energy Management: Mastering Altitude and Airspeed Control', 5: 'Maintaining Aircraft Control: Upset Prevention and Recovery Training',
        6: 'Takeoffs and Departure Climbs', 7: 'Ground Reference Maneuvers', 8: 'Airport Traffic Patterns', 9: 'Approaches and Landings', 10: 'Performance Maneuvers', 11: 'Night Operations', 12: 'Transition to Complex Airplanes',
        13: 'Transition to Multiengine Airplanes', 14: 'Transition to Tailwheel Airplanes', 15: 'Transition to Turbopropeller-Powered Airplanes', 16: 'Transition to Jet-Powered Airplanes', 17: 'Transition to Light Sport Airplanes (LSA)', 18: 'Emergency Procedures'}
};
const NAME = 'fachwissen_nachschlagen';
const chapterList = book => Object.entries(CHAPTERS[book]).map(([number, title]) => `${book}-${number} ${title.split(':')[0]}`).join(', ');
const TOOL = {name: NAME,
    description: 'Schlägt eine fachliche Frage zum Fliegen in den Handbüchern der FAA nach: Aerodynamik, Technik, Instrumente, Wetterkunde, Navigation, Medizin, Manöver, Landung, Notverfahren. '
        + `Nicht für Orte und nicht für Werte eures Flugzeugs. Kapitel Flugwissen: ${chapterList('PHAK')}. Kapitel Flugpraxis: ${chapterList('AFH')}.`,
    parameters: S({begriffe: {type: 'string', description: 'Zwei bis fünf englische Fachbegriffe, wie sie im Handbuch stehen, zum Beispiel „carburetor icing carburetor heat“'},
        kapitel: {type: 'string', description: 'Kennung des wahrscheinlichsten Kapitels, zum Beispiel PHAK-7'},
        abschnitt: {type: 'string', description: 'Nur wenn der gelieferte Text nicht reicht: Kennung eines Abschnitts aus der letzten Antwort'}}, ['begriffe'])};
const PROMPT = `Fachfragen zum Fliegen (warum, wie, was ist) schlägst du vor der Antwort mit ${NAME} nach und antwortest in eigenen Worten nach dem Text. Was dort nicht steht, sagst du als eigenes Wissen oder gibst zu, dass du es nicht weißt. `
    + 'Geschwindigkeiten, Grenzwerte und Verfahren eures Flugzeugs stehen in dessen Flughandbuch; schätze sie nie.';

// Einzelne Buchstaben zählen (Luftraumklasse D); a ist als Artikel ausgenommen.
const STOP = new Set('a s t an and are as at be by can do does for from how in is it its of on or that the this to vs what when where which why with you your airplane aircraft pilot flight'.split(' '));
function stem(word) {
    let w = word.replace(/ies$/, 'y');
    if (w.length > 4) w = w.replace(/(?<!s)s$/, '');
    if (w.length > 5) w = w.replace(/(?:ing|ed)$/, '');
    return w.replace(/e$/, '').replace(/([^aeiouls])\1$/, '$1');
}
const words = text => (String(text || '').toLowerCase().replace(/carburettor/g, 'carburetor').match(/[a-z0-9]+/g) || []).filter(word => !STOP.has(word)).map(stem);

function createHandbook({file = FILE, log = () => {}} = {}) {
    let data = null, loading = null, failed = false;

    // Der Wortindex entsteht in Häppchen, damit die Telemetrieschleife zwischendurch drankommt.
    async function build() {
        const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8'));
        if (raw?.schema !== 'ga.instructorHandbook.v1' || !Array.isArray(raw.sections) || !raw.sections.length) throw Error('handbook_invalid');
        const index = new Map(), lengths = [];
        let total = 0;
        for (const [at, section] of raw.sections.entries()) {
            const counts = new Map(), body = words(section.text);
            const add = (list, weight) => { for (const word of list) counts.set(word, (counts.get(word) || 0) + weight); };
            add(body, 1); add(words(section.title), TITLE_WEIGHT);
            for (const [word, count] of counts) { if (!index.has(word)) index.set(word, []); index.get(word).push([at, count]); }
            total += body.length; lengths.push(body.length);
            if (at % CHUNK === CHUNK - 1) await new Promise(resolve => setImmediate(resolve));
        }
        return {sections: raw.sections, byId: new Map(raw.sections.map(section => [section.id, section])), index, lengths, average: total / raw.sections.length};
    }
    async function load() {
        if (data || failed) return data;
        loading ||= build().then(result => { data = result; }, error => {
            failed = true;
            try { log(`INSTRUCTOR_HANDBOOK load_failed code=${error?.code || error?.message || 'unknown'}`); } catch { /* nur Diagnose */ }
        });
        await loading;
        return data;
    }

    /** Abschnitte nach Trefferstärke (BM25, Überschrift zählt mehrfach); zusammenstehende Begriffe und das genannte Kapitel wiegen mehr. */
    async function search(terms, chapter = '') {
        const book = await load();
        if (!book) return [];
        const scores = new Map(), {sections, index, lengths, average} = book;
        for (const word of new Set(words(terms))) {
            const hits = index.get(word) || [], idf = Math.log(1 + (sections.length - hits.length + 0.5) / (hits.length + 0.5));
            for (const [at, count] of hits) scores.set(at, (scores.get(at) || 0) + idf * count * (K1 + 1) / (count + K1 * (1 - B + B * lengths[at] / average)));
        }
        const raw = String(terms || '').toLowerCase().match(/[a-z0-9]+/g) || [];
        const pairs = raw.slice(1).map((word, at) => `${raw[at]} ${word}`);
        const together = section => {
            if (!pairs.length) return 1;
            const flat = value => value.toLowerCase().replace(/[-\n]/g, ' '), title = flat(section.title), text = `${title} ${flat(section.text)}`;
            // Steht ein Begriffspaar in der Überschrift, handelt der Abschnitt davon und erwähnt es nicht nur.
            return 1 + PHRASE * pairs.filter(pair => text.includes(pair)).length / pairs.length + (pairs.some(pair => title.includes(pair)) ? PHRASE : 0);
        };
        const inChapter = section => section.id.startsWith(`${chapter}.`);
        return [...scores].map(([at, score]) => ({section: sections[at], score: score * (chapter && inChapter(sections[at]) ? CHAPTER_BOOST : 1)}))
            .sort(best).slice(0, CANDIDATES).map(item => ({...item, score: item.score * together(item.section)})).sort(best);
    }

    const best = (a, b) => b.score - a.score || (a.section.id < b.section.id ? -1 : 1);
    const chapterOf = section => section.id.split('.')[0];
    function source(section) {
        const [book, number] = chapterOf(section).split('-');
        return `${BOOK_NAMES[book]}, Kapitel ${number} „${CHAPTERS[book][number]}“, ab Seite ${section.page}`;
    }
    const entry = section => ({abschnitt: section.id, titel: section.title, quelle: source(section), text: section.text});

    async function run(args = {}, {language = 'de'} = {}) {
        const book = await load();
        if (!book) return {response: {fehler: 'Die Handbücher sind gerade nicht verfügbar.'}};
        const said = (key, length) => typeof args[key] === 'string' ? clean(args[key], length) : '';
        const chapter = said('kapitel', 12).toUpperCase(), wanted = book.byId.get(said('abschnitt', 16).toUpperCase());
        const found = (await search(said('begriffe', 160), chapter)).map(item => item.section).filter(section => section !== wanted);
        const texts = wanted ? [wanted] : found.splice(0, 1);
        if (!texts.length) return {response: {fehler: 'Dazu steht in den Handbüchern nichts unter diesen Begriffen.', tipp: 'andere englische Fachbegriffe versuchen'}};
        // Ein zweiter Abschnitt kommt nur mit, wenn beide zusammen kurz bleiben.
        if (found.length && texts[0].text.length + found[0].text.length <= TOTAL_CHARS) texts.push(found.shift());
        try { log(`INSTRUCTOR_HANDBOOK sections=${texts.map(section => section.id).join(',')}`); } catch { /* nur Diagnose */ }
        return {response: {treffer: texts.map(entry), weitere_abschnitte: found.slice(0, MORE).map(section => ({abschnitt: section.id, titel: section.title})),
            hinweis: `Antworte kurz auf ${language === 'en' ? 'Englisch' : 'Deutsch'} in eigenen Worten und sag dabei, dass du es aus dem Handbuch hast; die Seite nur auf Nachfrage. Zahlen nennst du nur, wenn sie hier im Text stehen.${texts.some(section => US_CHAPTERS.has(chapterOf(section)))
                ? ' Regeln, Lufträume, Funk und Wetterdienste sind hier die der USA. In Europa gelten eigene, die du nicht nachsehen kannst: Sag das dazu und behaupte nicht, es sei dort gleich.' : ''}`}};
    }
    return Object.freeze({run, search, available: () => !failed && (!!data || !!loading || fs.existsSync(file))});
}

module.exports = {createHandbook, TOOL, NAME, PROMPT, CHAPTERS, US_CHAPTERS, FILE};
