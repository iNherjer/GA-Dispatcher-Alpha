'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createPlaceKnowledge, pick, shorten, languageForIcao} = require('./tracker-place-knowledge');

const page = (index, title, extract = `${title} ist ein Ort mit einer langen Geschichte und vielen schönen Ecken im Schwarzwald. Er liegt auf einer Hochfläche über zwei Tälern.`) => ({index, title, extract});

test('pick: same name first, the bracket that matches the map kind wins; otherwise name plus a kind word', () => {
    const pages = [page(1, 'Burg Hohenzollern'), page(2, 'Volksbank Hohenzollern-Balingen'), page(3, 'Hohenzollern (Berg)'), page(4, 'Hohenzollern (Adelsgeschlecht)')];
    assert.equal(pick(pages, 'Hohenzollern', 'mountain').title, 'Hohenzollern (Berg)');
    assert.equal(pick(pages, 'Hohenzollern', 'castle').title, 'Burg Hohenzollern');
    assert.equal(pick([page(1, 'Donaueschingen'), page(2, 'FV Donaueschingen')], 'Donaueschingen', 'place').title, 'Donaueschingen');
    assert.equal(pick([page(1, 'Schluchsee (See)'), page(2, 'Schluchsee')], 'Schluchsee', 'lake').title, 'Schluchsee (See)');
    // Ähnlicher Titel ohne passende Art ist kein Treffer: lieber ehrlich nichts.
    assert.equal(pick([page(1, 'Talsperre Kleine Kinzig'), page(2, 'Kirnbach (Kinzig)')], 'Kinzig', 'river'), null);
    assert.equal(pick([page(1, 'Kinzig (Main)'), page(2, 'Kinzig (Rhein)')], 'Kinzig', 'river').title, 'Kinzig (Main)', 'rivers without coordinates: best ranked');
    const main = {...page(1, 'Kinzig (Main)'), coordinates: [{lat: 50.13, lon: 8.92}]};
    const rhein = {...page(2, 'Kinzig (Rhein)'), coordinates: [{lat: 48.6, lon: 7.8}]};
    const bks = {...page(0, 'Kinzig'), pageprops: {disambiguation: ''}};
    assert.equal(pick([bks, main, rhein], 'Kinzig', 'river', {lat: 48.28, lon: 8.2}).title, 'Kinzig (Rhein)', 'nearest, never a disambiguation page');
    assert.equal(pick([page(1, 'Feldberg (Schwarzwald)')], 'Feldberg', '').title, 'Feldberg (Schwarzwald)');
    assert.equal(pick([page(1, 'Hohenzollern (Adelsgeschlecht)')], 'Hohenzollern', 'castle'), null);
    assert.equal(pick([page(1, 'Hofbibliothek Donaueschingen')], 'Donaueschingen', ''), null);
    assert.equal(pick([page(1, 'Mönchsberg')], 'Moenchsberg', 'mountain').title, 'Mönchsberg', 'umlauts and ß are normalised');
});

test('pick: last generously a title starting with the name (or the name with the title), the nearest to the target point', () => {
    const at = (index, title, lat, lon) => ({...page(index, title), coordinates: [{lat, lon}]});
    const near = {lat: 48.27, lon: 8.42};
    const pages = [at(1, 'Rhein-Pfalz-Kreis', 49.4, 8.4), at(2, 'Freiburg im Breisgau', 47.99, 7.85), at(3, 'SC Freiburg', 48.0, 7.9),
        at(4, 'Freiburg Hauptbahnhof', 47.997, 7.841), page(5, 'Freiburg Flughafen')];
    assert.equal(pick(pages, 'Freiburg', '', near, 400).title, 'Freiburg im Breisgau', 'nearest of the matches; SC Freiburg does not start with it');
    assert.equal(pick(pages, 'Freiburg', 'place', near, 400).title, 'Freiburg im Breisgau');
    assert.equal(pick(pages, 'Freiburg', 'castle', near, 400), null, 'other kinds only at a seen object');
    assert.equal(pick(pages, 'Rhein', '', near, 400), null, 'hyphenated compounds do not count');
    assert.equal(pick([at(1, 'Kehler FV', 48.57, 7.81), at(2, 'Kehl', 48.571, 7.809)], 'Kehl am Rhein', 'place', near, 400).title, 'Kehl');
    const church = [at(1, 'St. Michael (Lauterbach)', 48.23, 8.35)];
    assert.equal(pick(church, 'St. Michael', 'church', {lat: 48.268, lon: 8.401, nearKm: 2}), null, 'a namesake 5 km from the seen church is not it');
    assert.equal(pick(church, 'St. Michael', 'church', {lat: 48.231, lon: 8.351, nearKm: 2}).title, 'St. Michael (Lauterbach)');
});

test('shorten keeps a few sentences and drops the first bracket', () => {
    assert.equal(shorten('Freiburg im Breisgau (alemannisch Friburg) ist eine Großstadt.'), 'Freiburg im Breisgau ist eine Großstadt.');
    const long = 'Satz eins ist recht lang und erzählt etwas. '.repeat(20);
    assert.ok(shorten(long).length <= 480);
    assert.ok(shorten(long).endsWith('.'));
});

// Die Abfrage des genauen Titels (vor der Suche) beantwortet der Aufbau selbst mit „gibt es nicht“,
// außer titles liefert dazu Seiten; sie zählt nicht in calls.
function setup(responses, titles = {}, spelling = {}) {
    let t = 0;
    const calls = [], logs = [], titleCalls = [], spellCalls = [];
    const knowledge = createPlaceKnowledge({now: () => t, log: line => logs.push(line), fetchRemote: async (url, options) => {
        const parsed = new URL(url);
        if (parsed.searchParams.get('titles') && !parsed.searchParams.get('generator')) {
            titleCalls.push(parsed);
            const hit = titles[`${parsed.host.split('.')[0]}:${parsed.searchParams.get('titles')}`];
            return {ok: true, status: 200, json: async () => ({query: {pages: hit ? {1: hit} : {'-1': {missing: ''}}}})};
        }
        if (parsed.searchParams.get('list') === 'search') {
            spellCalls.push(parsed);
            const said = /intitle:(.+)~$/.exec(parsed.searchParams.get('srsearch'))?.[1] || '';
            const hit = spelling[said] || {};
            return {ok: true, status: 200, json: async () => ({query: {searchinfo: hit.suggestion ? {suggestion: hit.suggestion} : {},
                search: (hit.titles || []).map(title => ({title}))}})};
        }
        calls.push({url: parsed, options});
        const next = responses.shift();
        if (next === 'hang') return new Promise((resolve, reject) => options.signal.addEventListener('abort', () => reject(Error('abort'))));
        if (typeof next === 'number') return {ok: false, status: next};
        return {ok: true, status: 200, json: async () => ({query: {pages: Object.fromEntries((next || []).map((p, i) => [String(i), p]))}})};
    }});
    return {knowledge, calls, logs, titleCalls, spellCalls, advance: ms => { t += ms; }};
}

test('one request near the own position; result cached for the name within 25 km, also while still loading', async () => {
    const {knowledge, calls, logs} = setup([[page(1, 'Donaueschingen')]]);
    const first = knowledge.lookup({name: 'Donaueschingen', kind: 'place', lat: 47.95, lon: 8.5});
    const again = knowledge.lookup({name: 'Donaueschingen', lat: 47.96, lon: 8.52});
    const [a, b] = await Promise.all([first, again]);
    assert.equal(a.status, 'ok');
    assert.equal(b, a);
    assert.equal(calls.length, 1);
    assert.match(calls[0].url.searchParams.get('gsrsearch'), /^nearcoord:30km,47\.9500,8\.5000 Donaueschingen$/);
    assert.match(calls[0].options.headers['User-Agent'], /VFR-Multitool-Tracker/);
    assert.equal(knowledge.known({name: 'Donaueschingen', kind: 'place', lat: 48.0, lon: 8.55}).title, 'Donaueschingen');
    assert.equal(knowledge.known({name: 'Donaueschingen', kind: 'place', lat: 49.0, lon: 8.5}), null, '110 km away is another lookup');
    assert.equal(knowledge.known({name: 'Donaueschingen', kind: 'castle', lat: 48.0, lon: 8.55}), null, 'another kind is another lookup');
    assert.ok(logs.every(line => !/Donaueschingen/.test(line)), 'no names in the log');
});

test('nothing found is cached too; timeout and errors are not; 429 pauses all lookups', async () => {
    const {knowledge, calls, advance} = setup([[page(1, 'Hofbibliothek Donaueschingen')], [], [], 'hang', 503, 429]);
    assert.deepEqual(await knowledge.lookup({name: 'Donaueschingen', lat: 48, lon: 8.5}), {status: 'none'});
    assert.deepEqual(await knowledge.lookup({name: 'Donaueschingen', lat: 48, lon: 8.5}), {status: 'none'});
    assert.deepEqual(calls.map(c => [c.url.host, c.url.searchParams.get('gsrsearch')]), [
        ['de.wikipedia.org', 'nearcoord:30km,48.0000,8.5000 Donaueschingen'], ['en.wikipedia.org', 'nearcoord:30km,48.0000,8.5000 Donaueschingen'],
        ['de.wikipedia.org', 'Donaueschingen']], 'near in German and English, then German without radius');
    assert.deepEqual(await knowledge.lookup({name: 'Feldberg', lat: 48, lon: 8.5, timeoutMs: 5}), {status: 'timeout'});
    assert.deepEqual(await knowledge.lookup({name: 'Feldberg', lat: 48, lon: 8.5}), {status: 'error'});
    assert.deepEqual(await knowledge.lookup({name: 'Feldberg', lat: 48, lon: 8.5}), {status: 'busy'});
    assert.deepEqual(await knowledge.lookup({name: 'Belchen', lat: 48, lon: 8.5}), {status: 'busy'});
    assert.equal(calls.length, 6);
    advance(31000);
    assert.equal((await knowledge.lookup({name: 'Belchen', lat: 48, lon: 8.5})).status, 'none');
});

test('lookups run one at a time; 429 honours retry-after', async () => {
    let open = 0, most = 0, t = 0;
    const knowledge = createPlaceKnowledge({now: () => t, fetchRemote: async (url) => {
        open++; most = Math.max(most, open);
        await new Promise(resolve => setTimeout(resolve, 5));
        open--;
        if (url.includes('Belchen')) return {ok: false, status: 429, headers: {get: () => '120'}};
        return {ok: true, status: 200, json: async () => ({query: {pages: {}}})};
    }});
    await Promise.all(['Freiburg', 'Schauinsland', 'Titisee'].map(name => knowledge.lookup({name, lat: 48, lon: 8})));
    assert.equal(most, 1);
    assert.equal((await knowledge.lookup({name: 'Belchen', lat: 48, lon: 8})).status, 'busy');
    t += 60000;
    assert.equal((await knowledge.lookup({name: 'Feldberg', lat: 48, lon: 8})).status, 'busy', 'still within retry-after');
    t += 61000;
    assert.equal((await knowledge.lookup({name: 'Feldberg', lat: 48, lon: 8})).status, 'none');
});

test('the exact title comes first when it lies near enough; a far namesake or a disambiguation does not count', async () => {
    const city = {title: 'Freiburg im Breisgau', extract: 'Freiburg im Breisgau ist eine Großstadt in Baden-Württemberg und liegt am Rand des Schwarzwalds.',
        coordinates: [{lat: 47.995, lon: 7.85}], pageprops: {wikibase_item: 'Q2833'}};
    const {knowledge, calls, titleCalls} = setup([], {'de:Freiburg im Breisgau': city});
    const found = await knowledge.lookup({name: 'Freiburg im Breisgau', kind: 'place', lat: 47.99, lon: 7.89, nearKm: 2});
    assert.equal(found.title, 'Freiburg im Breisgau');
    assert.equal(found.qid, 'Q2833');
    assert.equal(calls.length, 0, 'no search needed');
    assert.equal(titleCalls.length, 1);
    const far = setup([[]], {'de:Freiburg im Breisgau': city});
    assert.equal((await far.knowledge.lookup({name: 'Freiburg im Breisgau', kind: 'place', lat: 48.5, lon: 9.0, nearKm: 2})).status, 'none', 'seen object 90 km off is not this city');
    const ambiguous = setup([[]], {'de:Kappel': {title: 'Kappel', extract: 'Kappel steht für mehrere Orte.', coordinates: [{lat: 48, lon: 8}], pageprops: {disambiguation: ''}}});
    assert.equal((await ambiguous.knowledge.lookup({name: 'Kappel', lat: 48, lon: 8, localLanguage: 'de'})).status, 'none');
});

test('details: fact sheet from Wikidata with named references, and the article sections; one section as text', async () => {
    const calls = [];
    const responses = {
        sections: {parse: {sections: [{toclevel: 1, line: 'Geschichte', index: '1'}, {toclevel: 2, line: 'Mittelalter', index: '2'}, {toclevel: 1, line: '<i>Politik</i>', index: '3'}]}},
        claims: {entities: {Q2833: {claims: {
            P1082: [{rank: 'normal', mainsnak: {datavalue: {type: 'quantity', value: {amount: '+230000', unit: '1'}}}, qualifiers: {P585: [{datavalue: {value: {time: '+2020-12-31T00:00:00Z', precision: 11}}}]}},
                {rank: 'normal', mainsnak: {datavalue: {type: 'quantity', value: {amount: '+237460', unit: '1'}}}, qualifiers: {P585: [{datavalue: {value: {time: '+2023-12-31T00:00:00Z', precision: 11}}}]}}],
            P6: [{rank: 'normal', mainsnak: {datavalue: {type: 'wikibase-entityid', value: {id: 'Q1'}}}, qualifiers: {P582: [{}]}},
                {rank: 'normal', mainsnak: {datavalue: {type: 'wikibase-entityid', value: {id: 'Q52733438'}}}}],
            P2044: [{rank: 'normal', mainsnak: {datavalue: {type: 'quantity', value: {amount: '+278', unit: 'http://www.wikidata.org/entity/Q11573'}}}}]}}}},
        labels: {entities: {Q52733438: {labels: {de: {value: 'Martin Horn'}}}}},
        text: {parse: {text: {'*': '<h2>Politik<span class="mw-editsection">[<a>bearbeiten</a>]</span></span></h2><p>Oberbürgermeister ist Martin Horn.<sup class="reference">[1]</sup></p><table><tr><td>2018</td><td>Horn</td></tr></table><div>30</div>'}}}
    };
    const knowledge = createPlaceKnowledge({fetchRemote: async url => {
        const parsed = new URL(url);
        calls.push(parsed);
        const action = parsed.searchParams.get('action');
        const kind = action === 'parse' ? (parsed.searchParams.get('prop') === 'sections' ? 'sections' : 'text')
            : parsed.searchParams.get('props') === 'claims' ? 'claims' : 'labels';
        return {ok: true, status: 200, json: async () => responses[kind]};
    }});
    const info = await knowledge.details({language: 'de', title: 'Freiburg im Breisgau', qid: 'Q2833'});
    assert.deepEqual(info.sections.map(row => row.name), ['Geschichte', 'Politik']);
    assert.equal(info.steckbrief.Einwohner, '237.460 (Stand 31.12.2023)', 'the latest count');
    assert.equal(info.steckbrief['Bürgermeister oder Regierungschef'], 'Martin Horn (Q52733438)', 'the one in office, with its id');
    assert.equal(info.steckbrief['Höhe über dem Meer'], '278 m');
    assert.equal(calls.find(c => c.searchParams.get('props') === 'labels').searchParams.get('ids'), 'Q52733438');
    assert.equal(await knowledge.details({language: 'de', title: 'Freiburg im Breisgau', qid: 'Q2833'}), info, 'kept');
    const part = await knowledge.section({language: 'de', title: 'Freiburg im Breisgau', name: 'politik'});
    assert.equal(part.status, 'ok');
    assert.equal(part.text, 'Politik\nOberbürgermeister ist Martin Horn.\n2018 | Horn |');
    assert.equal(calls.at(-1).searchParams.get('section'), '3');
    const count = calls.length;
    assert.equal(await knowledge.section({language: 'de', title: 'Freiburg im Breisgau', name: 'Politik'}), part, 'a loaded section is kept');
    assert.equal(calls.length, count);
    assert.equal((await knowledge.section({language: 'de', title: 'Freiburg im Breisgau', name: 'Sport'})).status, 'unknown_section');
});

test('entity: a reference id leads to its article in German, else the country language or English, else Wikidata alone', async () => {
    const answers = [
        {entities: {Q52733438: {labels: {de: {value: 'Martin Horn'}}, descriptions: {de: {value: 'deutscher Politiker'}}, sitelinks: {dewiki: {title: 'Martin Horn (Politiker)'}}}}},
        {query: {pages: {1: {title: 'Martin Horn (Politiker)', extract: 'Martin Horn ist ein deutscher parteiloser Politiker. Seit 2018 ist er Oberbürgermeister von Freiburg.', pageprops: {wikibase_item: 'Q52733438'}}}}},
        {entities: {Q7: {labels: {en: {value: 'Someone'}}, descriptions: {en: {value: 'local figure'}}, sitelinks: {}}}}
    ];
    const calls = [];
    const knowledge = createPlaceKnowledge({fetchRemote: async url => { calls.push(new URL(url)); const body = answers.shift(); return {ok: true, status: 200, json: async () => body}; }});
    const person = await knowledge.entity({qid: 'Q52733438', localLanguage: 'fr'});
    assert.equal(person.title, 'Martin Horn (Politiker)');
    assert.equal(person.language, 'de');
    assert.equal(calls[0].searchParams.get('sitefilter'), 'dewiki|frwiki|enwiki');
    assert.equal(await knowledge.entity({qid: 'Q52733438'}), person, 'kept');
    const bare = await knowledge.entity({qid: 'Q7'});
    assert.deepEqual([bare.title, bare.language, bare.text], ['Someone', 'wikidata', 'local figure']);
    assert.equal((await knowledge.entity({qid: 'x'})).status, 'none');
});

test('abroad: the Wikipedia of the country language first, because the map names places in that language', async () => {
    const {knowledge, calls} = setup([[], [page(1, 'Basílica de Nuestra Señora del Pilar (Buenos Aires)', 'La Basílica de Nuestra Señora del Pilar es un templo católico en el barrio de Recoleta, Buenos Aires. Es una de las iglesias más antiguas de la ciudad.')]]);
    const found = await knowledge.lookup({name: 'Basílica de Nuestra Señora del Pilar', kind: 'church', lat: -34.59, lon: -58.39, localLanguage: 'es'});
    assert.equal(found.status, 'ok');
    assert.equal(found.language, 'es');
    assert.deepEqual(calls.filter(c => c.url.searchParams.get('gsrsearch')).map(c => c.url.host), ['de.wikipedia.org', 'es.wikipedia.org']);
    assert.equal(pick([page(1, 'Iglesia de San Ignacio')], 'San Ignacio', 'church').title, 'Iglesia de San Ignacio');
    const at = (title, lat, lon, index = 1) => ({...page(index, title), coordinates: [{lat, lon}]});
    assert.equal(pick([at('Iglesia matriz San Ignacio de Loyola (Junín)', -34.59, -60.95)], 'Iglesia de San Ignacio de Loyola', 'church', {lat: -34.61, lon: -58.37}), null, 'same name 250 km away is not it');
    assert.equal(pick([at('Église du Sacré-Cœur (Eaubonne)', 48.99, 2.28, 1), at('Église du Sacré-Cœur (Paris)', 48.88, 2.34, 2)], 'Sacré-Cœur', 'church', {lat: 48.886, lon: 2.343}).title,
        'Église du Sacré-Cœur (Paris)', 'nearest of equally good matches');
    assert.equal(languageForIcao('SABE'), 'es');
    assert.equal(languageForIcao('LFPG'), 'fr');
    assert.equal(languageForIcao('KJFK'), 'en');
    assert.equal(languageForIcao('EDTF'), 'de');
    assert.equal(languageForIcao('XX'), '');
    assert.equal(shorten('Buenos Aires [ˈbwenos ˈai̯ɾes] ist die Hauptstadt Argentiniens und eine Metropole.'), 'Buenos Aires ist die Hauptstadt Argentiniens und eine Metropole.');
});

test('in a German-speaking country English is skipped', async () => {
    const {knowledge, calls} = setup([[], []]);
    assert.equal((await knowledge.lookup({name: 'Nirgendwo', lat: 48, lon: 8, localLanguage: 'de'})).status, 'none');
    assert.deepEqual(calls.map(c => c.url.host), ['de.wikipedia.org', 'de.wikipedia.org']);
});

test('looked up at the seen object: of two equally named articles the one at the object wins', async () => {
    const at = (title, lat, lon, index) => ({...page(index, title, `${title} ist eine Kirche mit einer langen Geschichte im Herzen der Stadt.`), coordinates: [{lat, lon}]});
    // Flugzeug bei 48.000/8.000; gesehen wurde die Kirche 5 km nördlich.
    const pages = [at('St. Martin', 48.001, 8.001, 1), at('St. Martin', 48.045, 8.002, 2)];
    const {knowledge, calls} = setup([pages]);
    const found = await knowledge.lookup({name: 'St. Martin', kind: 'church', lat: 48.046, lon: 8.0});
    assert.match(found.text, /St\. Martin/);
    assert.deepEqual(found.at, {lat: 48.045, lon: 8.002});
    assert.match(calls[0].url.searchParams.get('gsrsearch'), /48\.0460,8\.0000/);
});

// Paket D (Umbauplan §23.6): verhörter Name, Wikipedia kennt den richtigen im Umkreis.
test('a misheard name is corrected once over the fuzzy title search nearby; the found title is returned', async () => {
    const coords = [{lat: 48.3836, lon: 8.1225}];
    const brandenkopf = {title: 'Brandenkopf', extract: 'Der Brandenkopf ist ein 945 m hoher Berg im Mittleren Schwarzwald mit einem Aussichtsturm.', coordinates: coords};
    const {knowledge, spellCalls, logs} = setup([[], []], {'de:Brandenkopf': brandenkopf},
        {Brantenkopf: {titles: ['Sender Brandenkopf', 'Brandenkopf', 'Brandenburg']}});
    const found = await knowledge.lookup({name: 'Brantenkopf', lat: 48.28, lon: 8.43, radiusKm: 150, localLanguage: 'de', timeoutMs: 3000});
    assert.equal(found.status, 'ok');
    assert.equal(found.title, 'Brandenkopf');
    assert.equal(found.corrected, true);
    assert.equal(spellCalls.length, 1);
    assert.match(spellCalls[0].searchParams.get('srsearch'), /^nearcoord:150km,48\.2800,8\.4300 intitle:Brantenkopf~$/);
    assert.ok(logs.some(line => /COMPANION_PLACE spelling status=ok/.test(line)));
    assert.ok(logs.every(line => !/Brandenkopf|Brantenkopf/.test(line)), 'no names in the log');
});

test('the spelling correction takes the search suggestion, but nothing too different and never at a seen object', async () => {
    const coords = [{lat: 48.0, lon: 7.9}];
    const klinik = {title: 'Schwarzwaldklinik', extract: 'Die Schwarzwaldklinik ist eine deutsche Fernsehserie, die im Glottertal gedreht wurde und spielt.', coordinates: coords};
    let {knowledge} = setup([[], []], {'de:Schwarzwaldklinik': klinik}, {Schwarzwaltklinik: {suggestion: 'nearcoord:60km,48.0000,7.9000 schwarzwaldklinik'}});
    assert.equal((await knowledge.lookup({name: 'Schwarzwaltklinik', lat: 48, lon: 7.9, localLanguage: 'de', timeoutMs: 3000})).title, 'Schwarzwaldklinik');
    ({knowledge} = setup([[], []], {'de:Hornberg': klinik}, {Freudenstadt: {titles: ['Hornberg']}}));
    assert.equal((await knowledge.lookup({name: 'Freudenstadt', lat: 48, lon: 7.9, localLanguage: 'de', timeoutMs: 3000})).status, 'none', 'too different');
    let spell;
    ({knowledge, spellCalls: spell} = setup([[]], {}, {Brantenkopf: {titles: ['Brandenkopf']}}));
    await knowledge.lookup({name: 'Brantenkopf', kind: 'mountain', lat: 48, lon: 8, nearKm: 3, localLanguage: 'de', timeoutMs: 3000});
    assert.equal(spell.length, 0, 'a seen object keeps its name');
});
