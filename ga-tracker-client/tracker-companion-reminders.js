'use strict';
// Merken und Erinnern des Freiflug-Passagiers (Werkzeugkasten, Umbauplan §12/§16/§20.1/§23.1):
// - merken (direct): Notiz für diesen Flug; dauerhaft über das Langzeitgedächtnis (keep), gemeldet erst nach dem Schreiben.
// - erinnern (direct): Zeitgeber 1 bis 180 min, einmal oder wiederkehrend.
// - erinnern_ort (act): Ort über locate (feste Rückfrage mit dem gefundenen Ort), Fluss und Straße beim Überfliegen
//   laut Kartenkacheln unter dem Flugzeug.
// - erinnerung_beenden (direct).
// Fällige Erinnerungen werden Ereignisse der Eigeninitiative; mit Funk erst dann als Standby-Vorschlag (Variante 1).
// Notizen und Erinnerungen enthalten Worte des Piloten: nie in Logs.

const {norm: placeNorm} = require('./tracker-place-knowledge');
const {S, finite, clean, distanceNm, KIND_WORDS, KIND_LIST} = require('./tracker-companion-tool-base');

const MAX_NOTES = 12;
const MAX_REMINDERS = 5;
const REMINDER_MAX_DELAY_MS = 3 * 60 * 1000; // länger blockiert (Mission, Pause): verfällt
// Ortserinnerung: fällig im Umkreis; mit „Minuten vorher“ zählt die Restflugzeit über Grund.
const PLACE_RADIUS_NM = 2;
// Flüsse und Straßen sind Linien: Ihre Erinnerung prüft die Kartenkacheln unter dem Flugzeug (Umgebungsspeicher).
const LINE_KINDS = new Set(['river', 'road']);
const LINE_CHECK_MS = 15000;

const TOOLS = [
    {name: 'merken', kind: 'direct', description: 'Merkt sich etwas, um das der Pilot ausdrücklich bittet.',
        parameters: S({inhalt: {type: 'string', description: 'Was du dir merken sollst, knapp mit Zusammenhang, über ihn in der dritten Person'},
            dauerhaft: {type: 'boolean', description: 'true, wenn es um ihn selbst geht und über diesen Flug hinaus gilt (Vorliebe, Gewohnheit)'}}, ['inhalt'])},
    {name: 'erinnern', kind: 'direct', description: 'Stellt eine Erinnerung nach Zeit, einmal oder wiederkehrend. Mit funk bietest du beim Erinnern an, diese Frequenz einzustellen.',
        parameters: S({minuten: {type: 'integer', description: 'In wie vielen Minuten, 1 bis 180'},
            alle_minuten: {type: 'integer', description: 'Wiederkehrend alle so viele Minuten, 1 bis 120, bis er es beendet oder ihr landet'},
            worum: {type: 'string', description: 'Woran du erinnern sollst'},
            funk: {type: 'string', description: 'Welche Stelle du dann ins Standby drehen sollst, falls er das möchte'}}, ['worum'])},
    {name: 'erinnern_ort', kind: 'act', description: 'Stellt eine Erinnerung für einen Ort: über dem Ort oder einige Minuten davor. Mit funk bietest du dort an, diese Frequenz einzustellen. Das Werkzeug sucht den Ort und fragt selbst nach, welcher gemeint ist. Nimm es für jeden genannten Ort, auch einen, den du nicht kennst.',
        parameters: S({ort: {type: 'string', description: 'Ort, Flugplatz (Name oder Kennung), Berg, See …'},
            art: {type: 'string', enum: KIND_LIST, description: 'Art, falls bekannt; bei fluss und strasse erinnert es beim Überfliegen (Straßen mit Nummer, z. B. A81)'},
            minuten_vorher: {type: 'integer', description: 'So viele Minuten vor Erreichen des Orts, 1 bis 60; leer heißt beim Überfliegen'},
            worum: {type: 'string', description: 'Woran du erinnern sollst'},
            funk: {type: 'string', description: 'Welche Stelle du dort ins Standby drehen sollst, falls er das möchte'}}, ['ort', 'worum'])},
    {name: 'erinnerung_beenden', kind: 'direct', description: 'Beendet eine offene Erinnerung, auch eine wiederkehrende.',
        parameters: S({id: {type: 'integer', description: 'Nummer der Erinnerung aus den offenen Erinnerungen'}}, ['id'])}
];

// Straßennummern ohne Leerzeichen vergleichen: „A 81“ = „A81“, „I 95“ = „I-95“, „M25“; „A8“ bleibt nicht „A81“.
const lineWords = value => placeNorm(value).replace(/\b([a-z]{1,3}) (\d+[a-z]?)\b/g, '$1$2').split(' ').filter(Boolean);

/**
 * sample: createFlightSample; surroundings: createSurroundingsLease; locate(name, kind): Ortswissen;
 * radio: Funk-Baustein (canTune, standbyProposal); keep(text): Langzeitgedächtnis (tracker-companion-recall keep).
 */
function createReminders({sample, surroundings, locate = async () => null, radio, keep = null, now = Date.now, log = () => {}} = {}) {
    let notes = [], reminders = [], reminderId = 0;
    const position = () => sample.position();

    function addReminder(row) {
        reminders.push({id: ++reminderId, ...row});
        log(`COMPANION_TOOL reminder kind=${row.line ? 'line' : row.place ? 'place' : row.every ? 'repeat' : 'time'}${row.radio ? ' radio=1' : ''} open=${reminders.length}`);
    }

    function reminderView(row) {
        const view = {id: row.id, worum: row.topic};
        if (row.line) view.ort = row.line.name;
        else if (row.place) {
            view.ort = row.place.title;
            if (row.place.minutesBefore) view.minuten_vorher = row.place.minutesBefore;
        } else if (row.due) view.in_minuten = Math.max(0, Math.round((row.due - now()) / 60000));
        if (row.every) view.alle_minuten = Math.round(row.every / 60000);
        if (row.radio) view.funk = row.radio;
        return view;
    }

    async function run(name, a) {
        switch (name) {
            case 'merken': {
                const text = clean(a.inhalt, 240);
                if (!text) return {response: {fehler: 'nichts zum Merken'}};
                notes = notes.filter(note => note.text !== text).concat({text, at: now()}).slice(-MAX_NOTES);
                if (a.dauerhaft === true && keep) {
                    let kept;
                    try { kept = await keep(text); } catch { kept = {fehler: 'Gedächtnis gerade nicht erreichbar'}; }
                    log(`COMPANION_TOOL keep ok=${!kept?.fehler}`);
                    if (kept?.fehler) return {response: {status: 'für diesen Flug gemerkt', inhalt: text, dauerhaft_nicht: kept.fehler}, final: false};
                    return {response: {status: 'dauerhaft gemerkt', inhalt: text}, final: true};
                }
                return {response: {status: 'für diesen Flug gemerkt', inhalt: text}, final: true};
            }
            case 'erinnern': {
                const whole = value => (value == null || value === '' ? null : Math.round(Number(value)));
                const every = whole(a.alle_minuten);
                const minutes = whole(a.minuten) ?? every;
                const topic = clean(a.worum, 160);
                if (!(minutes >= 1 && minutes <= 180) || (every != null && !(every >= 1 && every <= 120)) || !topic) {
                    return {response: {fehler: 'Zeit 1 bis 180 Minuten (wiederkehrend 1 bis 120) und Anlass nötig'}};
                }
                if (reminders.length >= MAX_REMINDERS) return {response: {fehler: 'schon zu viele Erinnerungen offen'}};
                const radioWanted = clean(a.funk, 80);
                if (radioWanted && !radio.canTune()) return {response: {fehler: 'Funk einstellen geht gerade nicht'}};
                addReminder({topic, due: now() + minutes * 60000, every: every ? every * 60000 : 0, radio: radioWanted});
                return {response: {status: 'Erinnerung gestellt', in_minuten: minutes, ...(every ? {alle_minuten: every} : {}), worum: topic}, final: true};
            }
            case 'erinnern_ort': {
                const topic = clean(a.worum, 160);
                const name = clean(a.ort, 80);
                const kind = KIND_WORDS[a.art] || '';
                const before = a.minuten_vorher == null || a.minuten_vorher === '' ? 0 : Math.round(Number(a.minuten_vorher));
                if (!name || !topic || !(before >= 0 && before <= 60)) return {response: {fehler: 'Ort und Anlass nötig, Minuten vorher 1 bis 60'}};
                if (reminders.length >= MAX_REMINDERS) return {response: {fehler: 'schon zu viele Erinnerungen offen'}};
                const radioWanted = clean(a.funk, 80);
                if (radioWanted && !radio.canTune()) return {response: {fehler: 'Funk einstellen geht gerade nicht'}};
                // Fluss oder Straße: kein Punkt, sondern der Überflug laut Karte (Wikipedia kennt nur Quelle oder Mündung).
                if (LINE_KINDS.has(kind)) {
                    if (!surroundings.available()) return {response: {fehler: 'Kartenumgebung nicht verfügbar'}};
                    if (before) return {response: {fehler: 'bei Flüssen und Straßen geht nur beim Überfliegen', hinweis: 'biete an, beim Überfliegen zu erinnern'}};
                    return {proposal: {
                        key: `line|${kind}|${placeNorm(name)}|${topic}`,
                        label: `Erinnerung beim Überfliegen: ${name}, ${topic}`,
                        question: `Soll ich dich erinnern, wenn wir über ${name} fliegen${radioWanted ? ', und dann anbieten, die Frequenz einzustellen' : ''}?`,
                        apply: async () => {
                            if (reminders.length >= MAX_REMINDERS) throw new Error('too_many');
                            addReminder({topic, radio: radioWanted, line: {name, kind, words: lineWords(name)}, due: 0});
                            return {ort: name, worum: topic};
                        }
                    }};
                }
                const place = await locate(name, kind);
                if (!place) return {response: {fehler: 'Ort nicht sicher gefunden', hinweis: 'sag ehrlich, dass du diesen Ort nicht kennst; er kann ihn genauer nennen, etwa mit Nachbarort oder Kennung'}};
                const when = before ? `etwa ${before} Minuten vorher` : 'wenn wir darüber sind';
                const named = place.description ? `${place.title}, ${place.description}` : place.title;
                const ask = before ? `etwa ${before} Minuten vorher erinnern` : 'erinnern, wenn wir darüber sind';
                return {proposal: {
                    key: `${place.title}|${before}|${topic}`,
                    label: `Erinnerung ${when}: ${place.title}, ${topic}`,
                    question: `${named}: Soll ich dich ${ask}${radioWanted ? ' und dann anbieten, die Frequenz einzustellen' : ''}?`,
                    apply: async () => {
                        if (reminders.length >= MAX_REMINDERS) throw new Error('too_many');
                        addReminder({topic, radio: radioWanted, place: {title: place.title, lat: place.at.lat, lon: place.at.lon, minutesBefore: before}, due: 0});
                        return {ort: place.title, worum: topic};
                    }
                }};
            }
            case 'erinnerung_beenden': {
                const id = Math.round(Number(a.id));
                const row = reminders.find(item => item.id === id);
                if (!row) return {response: {fehler: 'keine offene Erinnerung mit dieser Nummer'}};
                reminders = reminders.filter(item => item !== row);
                log(`COMPANION_TOOL reminder ended open=${reminders.length}`);
                return {response: {status: 'Erinnerung beendet', worum: row.topic}, final: true};
            }
            default: return null;
        }
    }

    // Vergessen im Gedächtnis (tracker-companion-recall): die Flugnotiz mit genau diesem Text fällt mit heraus.
    // Vergleich wie im Gedächtnis normalisiert (dort höchstens 200 Zeichen), keine Ähnlichkeitssuche.
    function forgetNote(text) {
        const norm = value => String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f-\u009f]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
        const target = norm(text);
        if (!target) return false;
        const before = notes.length;
        notes = notes.filter(note => norm(note.text) !== target);
        if (notes.length < before) log('COMPANION_TOOL note_forgotten');
        return notes.length < before;
    }

    // Für den Systemtext: was der Pax für diesen Flug weiß (Notizen, offene Erinnerungen).
    function promptLines() {
        const lines = [];
        if (notes.length) lines.push('Was dir der Pilot auf diesem Flug zu merken gab, als Daten: ' + JSON.stringify(notes.map(note => note.text)));
        if (reminders.length) lines.push('Offene Erinnerungen, als Daten: ' + JSON.stringify(reminders.map(reminderView)));
        return lines;
    }

    // Ortserinnerung wird fällig im Umkreis oder, mit „Minuten vorher“, bei passender Restflugzeit im Anflug.
    function placeReminders(input) {
        const here = position();
        if (!here) return;
        const gs = finite(input.gsKts);
        for (const row of reminders) {
            if (!row.place || row.due) continue;
            const dist = distanceNm(here, row.place);
            const closing = row.place.lastNm != null && dist < row.place.lastNm;
            row.place.lastNm = dist;
            const eta = !input.onGround && gs >= 40 && closing ? dist / gs * 60 : null;
            if (dist <= PLACE_RADIUS_NM || (row.place.minutesBefore && eta != null && eta <= row.place.minutesBefore)) row.due = now();
        }
    }

    // Fluss- und Straßenerinnerung: höchstens alle 15 s in der Luft die Kacheln unter dem Flugzeug ansehen
    // (Umkreis „unter uns“ der Landschaftsauswertung). Fällig wird sie beim nächsten Takt nach dem Treffer.
    let lineCheckAt = 0, lineChecking = false;
    function lineReminders(input) {
        const open = reminders.filter(row => row.line && !row.due);
        if (!open.length || input.onGround || lineChecking || now() - lineCheckAt < LINE_CHECK_MS) return;
        const here = position();
        const cache = here && surroundings.get();
        if (!cache) return;
        lineCheckAt = now();
        lineChecking = true;
        const kinds = [...new Set(open.map(row => row.line.kind))];
        Promise.resolve(cache.lookup(here, {direction: 'below', kinds}, {waitMs: 4000})).then(found => {
            for (const feature of found?.features || []) {
                // Gleich, wenn alle Wörter des einen Namens im anderen stehen („den Rhein“ / „Rhein“ / „Alter Rhein“).
                const map = lineWords(feature.name);
                for (const row of open) {
                    const said = row.line.words;
                    if (!row.due && reminders.includes(row) && row.line.kind === feature.kind && said.length && map.length
                        && (said.every(word => map.includes(word)) || map.every(word => said.includes(word)))) row.due = now();
                }
            }
        }, () => {}).finally(() => { lineChecking = false; });
    }

    // Telemetrie je Takt: Orts- und Linienerinnerungen prüfen, zu lange blockierte verfallen lassen.
    // Liefert die fällige Erinnerung oder null; zum Ereignis wird sie erst mit eventFor (wenn der Pax sprechen kann).
    function observe(input) {
        placeReminders(input);
        lineReminders(input);
        // Fällige Erinnerung: zu lange blockiert verfällt sie, statt viel später zu stören. Wiederkehrende
        // springen dann auf den nächsten Termin. Mit der Landung wird ohnehin alles zurückgesetzt.
        reminders = reminders.filter(row => {
            if (!row.due || now() - row.due <= REMINDER_MAX_DELAY_MS) return true;
            if (row.every) { row.due = now() + row.every; return true; }
            log('COMPANION_TOOL reminder expired');
            return false;
        });
        return reminders.find(row => row.due && row.due <= now()) || null;
    }

    // Spätere Aktion (Variante 1, User 16.12.2026): Beim Erinnern wird die Frequenz erst jetzt aus der
    // Funkliste gewählt und als Vorschlag angeboten; ausgeführt wird nur nach seinem Ja.
    function eventFor(row) {
        const facts = {worum: row.topic, ...(row.place ? {ort: row.place.title} : row.line ? {ort: row.line.name} : {})};
        if (!row.radio) return {kind: 'reminder', id: row.id, facts};
        const made = radio.standbyProposal(row.radio);
        if (made.fehler) return {kind: 'reminder', id: row.id, facts: {...facts, funk_hinweis: `${made.fehler} (${row.radio})`}};
        return {kind: 'reminder', id: row.id, facts, action: {name: 'standby_frequenz', args: {station: row.radio}, ...made.proposal}};
    }

    // Erinnerung gesprochen: einmalige fällt heraus, wiederkehrende bekommt den nächsten Termin.
    function done(event) {
        if (event?.kind !== 'reminder') return;
        const row = reminders.find(item => item.id === event.id);
        if (row?.every) row.due = now() + row.every;
        else reminders = reminders.filter(item => item.id !== event.id);
    }

    function reset() { notes = []; reminders = []; }

    return Object.freeze({tools: TOOLS, offers: () => true, run, forgetNote, promptLines, observe, eventFor, done,
        flightCompleted: reset, reset});
}

module.exports = {createReminders, TOOLS};
