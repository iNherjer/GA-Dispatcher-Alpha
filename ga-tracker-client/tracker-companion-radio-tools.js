'use strict';
// Funk des Freiflug-Passagiers (Werkzeugkasten, Umbauplan §12/§23.4/§23.6):
// - funkliste_ansehen, naechste_plaetze (read): Pax-Lookups über die Funkliste des Trackers.
// - standby_frequenz (act): Frequenz aus der Funkliste, sonst aus dem Flugplatzverzeichnis des Nearest-Umkreises
//   (Paket D); feste Rückfrage, gedreht wird erst nach Zustimmung (tunePaxRadio).
// standbyProposal nutzen auch Erinnerungen mit Funk (Vorschlag erst beim Erinnern).

const lookups = require('./tracker-pax-lookups');
const {norm: placeNorm} = require('./tracker-place-knowledge');
const {S, clean, decimal, readResult} = require('./tracker-companion-tool-base');

// 119.155 -> „119,155“, 118.500 -> „118,5“: so liest es die Stimme wie ein Pilot.
// Stationsname zum Vorlesen: ohne ICAO-Kennung, Kürzel der Funkliste als Wort („EDTF Freiburg TWR“ -> „Freiburg Turm“).
const LABEL_SPOKEN = [[/\bTWR\b/g, 'Turm'], [/\bGND\b/g, 'Rollkontrolle'], [/\bAPP\b/g, 'Anflug'], [/\b(?:INFO|AFIS)\b/g, 'Information']];
const LABEL_ENGLISH = [[/\bTWR\b/g, 'Tower'], [/\bGND\b/g, 'Ground'], [/\bAPP\b/g, 'Approach'], [/\b(?:INFO|AFIS)\b/g, 'Information']];
function spokenStation(station, language = 'de') {
    let out = String(station || '').replace(/\s*\[[^\]]*\]/g, '').replace(/^[A-Z]{4}\s+/, '')
        // Großgeschriebene Namen aus der Datenbank („LANGEN INFORMATION“) nicht buchstabieren lassen.
        .replace(/\b(\p{Lu})(\p{Lu}{4,})\b/gu, (_, first, rest) => first + rest.toLowerCase());
    for (const [pattern, word] of language === 'en' ? LABEL_ENGLISH : LABEL_SPOKEN) out = out.replace(pattern, word);
    return out.replace(/\b(\p{L}+)(\s+\1)+\b/giu, '$1').replace(/\s+/g, ' ').trim() || (language === 'en' ? 'the frequency' : 'die Frequenz');
}
const spokenFrequency = value => decimal(Number(value).toFixed(3).replace(/0+$/, '').replace(/\.$/, '.0'));

const TOOLS = [
    {name: 'funkliste_ansehen', kind: 'read', description: 'Schaut in die Funkliste: zuständige Stelle und Frequenzen in der Umgebung und entlang der Route.'},
    {name: 'naechste_plaetze', kind: 'read', description: 'Schaut nach den nächsten Flugplätzen: Richtung, Entfernung, Piste, Frequenz.'},
    {name: 'standby_frequenz', kind: 'act', flight: true, description: 'Dreht eine Frequenz aus der Funkliste ins Standby von COM 1. Nur auf Bitte des Piloten.',
        parameters: S({station: {type: 'string', description: 'Welche Stelle, z. B. Ziel, Start, zuständig, Langen Information, Freiburg Turm'},
            frequenz: {type: 'string', description: 'Die Frequenz aus der Funkliste, wenn du sie kennst, z. B. 129,780. Nötig, wenn ein Platz mehrere hat.'}}, ['station'])}
];

/**
 * radioList(): Funkliste; radioCatalog(): Plätze mit Frequenzen im Nearest-Umkreis (tracker-radio-service airportCatalog),
 * nächster zuerst; tuneRadio({index, value}): Standby drehen, ohne sie kein standby_frequenz. sample: createFlightSample.
 */
function createRadioTools({radioList = () => null, radioCatalog = () => [], tuneRadio = null, sample, now = Date.now, log = () => {}} = {}) {
    // Frequenz aus der Funkliste als Vorschlag (sofort per Werkzeug oder später aus einer Erinnerung).
    // Eine genannte Frequenz gilt nur, wenn sie in der Funkliste steht; die Station kommt dann aus der Liste.
    // So kann der Pax zwischen zwei Frequenzen desselben Platzes wählen („Radio“ statt „Segelflug“).
    function listedFrequency(list, value, station) {
        const number = Number(String(value || '').replace(',', '.'));
        if (!(number >= 118 && number <= 136.99)) return null;
        const rows = [];
        const add = (name, freqs) => (Array.isArray(freqs) ? freqs : []).forEach(f => rows.push({name, label: clean(f?.label, 40), value: f?.value}));
        for (const apt of [list.dep, list.dest, ...(list.airports || []), ...(list.nearby?.airports || [])]) {
            if (apt) add([apt.icao, apt.name].filter(Boolean).join(' '), apt.freqs);
        }
        for (const row of list.enroute || []) add(row.title, row.freqs);
        for (const row of list.nearby?.stations || []) add(String(row.name || '').replace(/\s*\[[^\]]*\]/g, ''), row.freqs);
        if (list.current?.frequency) rows.push({name: list.current.station || list.current.name || '', label: '', value: list.current.frequency});
        const hits = rows.filter(row => Math.abs(Number(String(row.value || '').replace(',', '.')) - number) < 0.003);
        if (!hits.length) return null;
        const wanted = placeNorm(station).split(' ').filter(word => word.length > 3);
        const hit = hits.find(row => wanted.some(word => placeNorm(row.name).split(' ').includes(word))) || hits[0];
        const first = String(hit.label).split(/\s+/)[0].toLowerCase();
        const named = first.length > 3 && String(hit.name).toLowerCase().includes(first);
        return {station: named ? hit.label : [hit.name, hit.label].filter(Boolean).join(' '), value: number.toFixed(3)};
    }

    // Station, die nicht in der Funkliste steht (Bodentest v731: Freiburg ab Winzeln): im Flugplatzkatalog des
    // Nearest-Umkreises über die Kennung oder ein Wort des Platznamens, der nächste zuerst. Datensuche, keine Absicht.
    function catalogStation(station, value) {
        let rows = [];
        try { rows = radioCatalog() || []; } catch { rows = []; }
        const said = String(station || '');
        const codes = new Set((said.toUpperCase().match(/\b[A-Z0-9]{4}\b/g) || []));
        const words = placeNorm(said).split(' ').filter(word => word.length > 3);
        const apt = rows.find(row => row?.icao && codes.has(String(row.icao).toUpperCase()))
            || (words.length ? rows.find(row => placeNorm(row?.name).split(' ').some(word => words.includes(word))) : null);
        if (!apt) return null;
        const pick = clean(value, 20) ? listedFrequency({airports: [apt]}, value, station)
            : lookups.pickStandbyFrequency({dest: apt}, `ziel ${clean(station, 80)}`);
        return pick ? {pick, icao: apt.icao || '', nm: Number.isFinite(apt.distNm) ? Math.max(1, Math.round(apt.distNm)) : null} : null;
    }

    // language, com und said (seine Worte) nutzt nur der Missionspassagier (Umbauplan §26.17): Eine Frequenz, die der Pilot
    // selbst als Zahl sagt, gilt dort auch, wenn sie in keiner Liste steht.
    function namedFrequency(value, said) {
        const wanted = String(value || '').replace(',', '.').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
        const number = Number(wanted);
        if (!wanted || !(number >= 118 && number <= 136.99)) return null;
        const spoken = (String(said || '').replace(/(\d),(\d)/g, '$1.$2').match(/\d+(?:\.\d+)?/g) || []).some(item => Math.abs(Number(item) - number) < 0.0005);
        return spoken ? {station: '', value: number.toFixed(3)} : null;
    }

    function standbyProposal(station, value = '', {language = 'de', com = 1, said = ''} = {}) {
        const list = radioList();
        const usable = lookups.radioListUsable(list, now());
        let pick = null;
        if (usable) pick = clean(value, 20) ? listedFrequency(list, value, station) : lookups.pickStandbyFrequency(list, clean(station, 80));
        const far = !pick && clean(station, 80) ? catalogStation(station, value) : null;
        if (far) {
            pick = far.pick;
            log(`COMPANION_TOOL standby_catalog icao=${clean(far.icao, 8) || '-'} nm=${far.nm ?? '-'}`);
        }
        if (!pick && said) pick = namedFrequency(value, said);
        if (!pick) return {fehler: !usable ? 'Funkliste gerade leer' : clean(value, 20) ? 'diese Frequenz steht nicht in der Funkliste' : 'keine passende Frequenz in der Funkliste'};
        const en = language === 'en', index = com === 2 ? 2 : 1;
        const spoken = en ? spokenFrequency(pick.value).replace(',', '.') : spokenFrequency(pick.value);
        const name = spokenStation(pick.station, language);
        const lead = far ? `Laut Flugplatzverzeichnis${far.nm ? `, ${far.nm === 1 ? 'eine Meile' : `${far.nm} Meilen`} entfernt` : ''}: ` : '';
        const leadEn = far ? `According to the airfield directory${far.nm ? `, ${far.nm === 1 ? 'one mile' : `${far.nm} miles`} away` : ''}: ` : '';
        return {proposal: {
            key: index === 2 ? `${pick.value}|2` : pick.value,
            label: `${name} ${spoken} ins Standby von COM ${index}`,
            question: en ? `${leadEn}Shall I put ${name} ${spoken} into standby${index === 2 ? ' on COM 2' : ''} for you?`
                : `${lead}Soll ich dir ${name} auf ${spoken} ins Standby${index === 2 ? ' von COM 2' : ''} drehen?`,
            apply: async () => {
                const tuned = await tuneRadio({index, value: pick.value});
                log(`COMPANION_TOOL standby ok=${tuned?.ok === true}${tuned?.ok ? '' : ` error=${clean(tuned?.error, 40) || 'failed'}`}`);
                if (tuned?.ok !== true) throw new Error('tune_failed');
                return {frequenz: spoken, station: name};
            }
        }};
    }

    function run(name, a) {
        switch (name) {
            case 'funkliste_ansehen': {
                const list = radioList();
                return readResult(lookups.radioListUsable(list, now()) ? lookups.radioListText(list) : '', 'Funkliste gerade leer');
            }
            case 'naechste_plaetze': return readResult(lookups.nearestText(radioList(), sample.position() || {}), 'keine Plätze in der Liste');
            case 'standby_frequenz': {
                const made = standbyProposal(a.station, a.frequenz);
                if (made.fehler) return {response: {fehler: made.fehler, ...(made.fehler.startsWith('keine') ? {tipp: 'schau in die Funkliste'} : {})}};
                return made;
            }
            default: return null;
        }
    }

    // Namen aus der Funkliste für die Schreibhilfe der Erkennung (Plätze, Stationen); die Liste ist nur Zugabe.
    function transcriptionNames() {
        const names = [];
        try {
            const list = radioList();
            for (const apt of [list?.dep, list?.dest, ...(list?.nearby?.airports || [])]) if (apt) names.push(apt.name);
            for (const row of list?.nearby?.stations || []) names.push(String(row.name || '').replace(/\s*\[[^\]]*\]/g, ''));
        } catch { /* Funkliste ist nur Zugabe. */ }
        return names;
    }

    return Object.freeze({tools: TOOLS, offers: name => name !== 'standby_frequenz' || !!tuneRadio, run, standbyProposal,
        canTune: () => !!tuneRadio, transcriptionNames});
}

module.exports = {createRadioTools, spokenFrequency, spokenStation, TOOLS};
