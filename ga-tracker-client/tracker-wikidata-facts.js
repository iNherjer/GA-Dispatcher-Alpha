'use strict';
// Steckbrief aus Wikidata für das Ortswissen des Freiflug-Passagiers (Umbauplan §19).
// Feste Auswahl von Eigenschaften (Daten, keine Absichtserkennung): Einwohner, Höhe, Bürgermeister,
// Geburtsdatum … sind in jeder Sprache dieselbe Eigenschaft. Verweise auf andere Einträge behalten ihre
// Kennung („Martin Horn (Q98778)“), damit eine Rückfrage ihnen direkt folgen kann statt nach Namen zu suchen.
// Reine Funktionen; die Abrufe macht tracker-place-knowledge.

const PROPS = Object.freeze([
    ['P31', 'ist'], ['P17', 'Staat'], ['P131', 'liegt in'], ['P1082', 'Einwohner'], ['P2046', 'Fläche'],
    ['P2044', 'Höhe über dem Meer'], ['P2048', 'Höhe'], ['P2043', 'Länge'], ['P2049', 'Breite'],
    ['P6', 'Bürgermeister oder Regierungschef'], ['P35', 'Staatsoberhaupt'], ['P571', 'gegründet oder entstanden'],
    ['P1619', 'eröffnet'], ['P84', 'Architekt'], ['P149', 'Baustil'], ['P140', 'Religion oder Konfession'],
    ['P825', 'geweiht'], ['P138', 'benannt nach'], ['P127', 'Eigentümer'], ['P137', 'Betreiber'], ['P1083', 'Plätze'],
    ['P885', 'Quelle'], ['P403', 'Mündung'], ['P610', 'höchster Punkt'], ['P569', 'geboren'], ['P19', 'Geburtsort'],
    ['P570', 'gestorben'], ['P106', 'Beruf'], ['P102', 'Partei'], ['P39', 'Amt']
]);
const UNITS = Object.freeze({Q11573: 'm', Q828224: 'km', Q712226: 'km²', Q25343: 'm²', Q174728: 'cm', Q11570: 'kg', Q35852: 'ha'});
const MAX_VALUES = 3;

const time = value => (value?.time ? String(value.time) : '');
// Wikidata-Zeit („+1984-11-07T00:00:00Z“, Genauigkeit 11 = Tag, 10 = Monat, 9 = Jahr) als deutsches Datum.
function formatTime(value) {
    const match = /^([+-])(\d+)-(\d\d)-(\d\d)/.exec(time(value));
    if (!match) return '';
    const year = String(Number(match[2])) + (match[1] === '-' ? ' v. Chr.' : '');
    const precision = Number(value.precision);
    if (precision >= 11 && match[4] !== '00') return `${Number(match[4])}.${Number(match[3])}.${year}`;
    if (precision === 10 && match[3] !== '00') return `${Number(match[3])}.${year}`;
    return year;
}
function formatAmount(value) {
    const amount = Number(value?.amount);
    if (!Number.isFinite(amount)) return '';
    const unit = UNITS[String(value.unit || '').split('/').pop()] || '';
    return `${amount.toLocaleString('de-DE', {maximumFractionDigits: 2})}${unit ? ' ' + unit : ''}`;
}

// Gültige Aussagen: ohne veraltete; bevorzugte, wenn es sie gibt, sonst die ohne Enddatum (amtierender
// Bürgermeister), sonst alle. Bei Stichtagen (Einwohner) die neueste.
function current(claims) {
    const usable = (Array.isArray(claims) ? claims : []).filter(claim => claim?.rank !== 'deprecated' && claim?.mainsnak?.datavalue);
    const preferred = usable.filter(claim => claim.rank === 'preferred');
    const open = usable.filter(claim => !claim.qualifiers?.P582);
    let rows = preferred.length ? preferred : open.length ? open : usable;
    const dated = rows.filter(claim => claim.qualifiers?.P585?.[0]?.datavalue);
    if (dated.length) rows = [dated.sort((a, b) => time(b.qualifiers.P585[0].datavalue.value).localeCompare(time(a.qualifiers.P585[0].datavalue.value)))[0]];
    return rows.slice(0, MAX_VALUES);
}

// Kennungen der Einträge, deren Namen der Steckbrief braucht.
function referencedIds(entity) {
    const ids = new Set();
    for (const [property] of PROPS) {
        for (const claim of current(entity?.claims?.[property])) {
            const id = claim.mainsnak.datavalue.value?.id;
            if (/^Q\d+$/.test(id || '')) ids.add(id);
        }
    }
    return [...ids].slice(0, 50);
}

// Ganze Jahre zwischen zwei Wikidata-Zeiten (nur bei Tagesgenauigkeit, sonst null).
function yearsBetween(from, to) {
    const a = /^\+(\d+)-(\d\d)-(\d\d)/.exec(time(from)), b = /^\+(\d+)-(\d\d)-(\d\d)/.exec(time(to));
    if (!a || !b || Number(from.precision) < 11 || Number(to.precision) < 11) return null;
    return Number(b[1]) - Number(a[1]) - (`${b[2]}${b[3]}` < `${a[2]}${a[3]}` ? 1 : 0);
}

// labels: Kennung -> Name. Ergebnis: {Eigenschaft: Wert}, nur was es gibt. Das Alter rechnet der Code
// (das Modell kennt das heutige Datum nicht verlässlich).
function buildFacts(entity, labels = {}, nowMs = Date.now()) {
    const facts = {};
    for (const [property, label] of PROPS) {
        const values = current(entity?.claims?.[property]).map(claim => {
            const value = claim.mainsnak.datavalue.value;
            const type = claim.mainsnak.datavalue.type;
            if (type === 'wikibase-entityid') return labels[value.id] ? `${labels[value.id]} (${value.id})` : '';
            if (type === 'time') return formatTime(value);
            if (type === 'quantity') {
                const stamp = formatTime(claim.qualifiers?.P585?.[0]?.datavalue?.value);
                const amount = formatAmount(value);
                return amount && stamp ? `${amount} (Stand ${stamp})` : amount;
            }
            if (type === 'monolingualtext') return String(value.text || '');
            return typeof value === 'string' ? value : '';
        }).filter(Boolean);
        if (values.length) facts[label] = values.join('; ');
    }
    const born = current(entity?.claims?.P569), died = current(entity?.claims?.P570);
    if (born.length === 1 && died.length <= 1) {
        const today = new Date(nowMs);
        const end = died.length ? died[0].mainsnak.datavalue.value
            : {time: `+${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, '0')}-${String(today.getUTCDate()).padStart(2, '0')}T00:00:00Z`, precision: 11};
        const age = yearsBetween(born[0].mainsnak.datavalue.value, end);
        if (age != null && age >= 0) facts[died.length ? 'Alter beim Tod' : 'Alter heute'] = `${age} Jahre`;
    }
    return facts;
}

// Name in der ersten vorhandenen Sprache.
function labelOf(entity, languages) {
    for (const language of languages) {
        const value = entity?.labels?.[language]?.value;
        if (value) return value;
    }
    return '';
}

module.exports = {PROPS, buildFacts, referencedIds, labelOf, formatTime, current};
