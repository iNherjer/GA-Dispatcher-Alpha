'use strict';
// Ortswissen des Freiflug-Passagiers (docs/Freiflug-Passagier Umbauplan.md, Etappe 5).
// Schlägt einen Ort, Berg, See, Fluss oder eine Burg in der Nähe bei Wikipedia nach: ein Abruf
// (Suche mit nearcoord um die eigene Position, Einleitung der Treffer gleich mit), dann Abgleich
// über den Namen. Keine Wortlisten zur Absicht: Der Name kommt aus der Karte oder vom Modell, die
// Position aus der Telemetrie. Zu jeder Kartenart gehören nur die Begriffe, mit denen Wikipedia
// gleichnamige Artikel unterscheidet („Hohenzollern (Berg)“, „Burg Hohenzollern“).
// Nur Netzwartezeit, keine Rechenlast; Ergebnisse (auch „nichts gefunden“) kommen in einen kleinen Speicher.
// Ins Log kommen Status, Dauer und Länge, keine Namen.

// Erst die deutsche Wikipedia, im Ausland dann die der Landessprache (die Karte nennt Orte in der
// Landessprache: „Basílica de Nuestra Señora del Pilar“ steht so nur in der spanischen Wikipedia),
// zuletzt die englische. Maren erzählt auf Deutsch, auch aus fremdsprachigem Text.
// Landessprache über das ICAO-Präfix des nächsten Flugplatzes: feste Zuordnung, keine Semantik.
const ICAO_LANGUAGES = Object.freeze({
    ED: 'de', ET: 'de', LO: 'de', LS: 'de', LF: 'fr', EB: 'fr', EL: 'fr', LN: 'fr', LI: 'it', LE: 'es', GC: 'es', LP: 'pt',
    EH: 'nl', EK: 'da', EN: 'no', ES: 'sv', EF: 'fi', BI: 'is', EE: 'et', EV: 'lv', EY: 'lt', EP: 'pl', LK: 'cs', LZ: 'sk',
    LH: 'hu', LJ: 'sl', LD: 'hr', LY: 'sr', LR: 'ro', LB: 'bg', LG: 'el', LC: 'el', LT: 'tr', UK: 'uk', LL: 'he', RJ: 'ja', RK: 'ko',
    SA: 'es', SC: 'es', SE: 'es', SK: 'es', SL: 'es', SG: 'es', SU: 'es', SV: 'es', SP: 'es', MM: 'es', MG: 'es', MH: 'es',
    MN: 'es', MR: 'es', MP: 'es', MU: 'es', MD: 'es', SB: 'pt', SD: 'pt', SN: 'pt', SS: 'pt', SW: 'pt', SI: 'pt',
    K: 'en', C: 'en', P: 'en', EG: 'en', EI: 'en', Y: 'en', NZ: 'en', FA: 'en', U: 'ru', Z: 'zh'
});
function languageForIcao(icao) {
    const code = String(icao || '').toUpperCase();
    return /^[A-Z]{4}$/.test(code) ? ICAO_LANGUAGES[code.slice(0, 2)] || ICAO_LANGUAGES[code[0]] || '' : '';
}
const api = language => `https://${language}.wikipedia.org/w/api.php`;
// Wikimedia verlangt eine Kennung mit Kontaktweg; ohne drosselt die API anonyme Abrufe schneller.
const USER_AGENT = 'VFR-Multitool-Tracker/1.0 (https://github.com/iNherjer/GA-Dispatcher-Alpha)';
const CACHE_MAX = 80;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const COOLDOWN_MS = 30 * 1000;
const MAX_COOLDOWN_MS = 5 * 60 * 1000;
const MAX_TEXT = 480;
const MAX_SECTION = 6000;
const EXACT_NEAR_KM = 15;
const DETAILS_MAX = 40;
const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';
const facts = require('./tracker-wikidata-facts');

// Abschnitts-HTML (action=parse) als Text: Tabellenzellen mit „|“, ohne Fußnoten, Bearbeiten-Links und Stile.
function htmlText(html) {
    let text = String(html || '')
        .replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<sup[^>]*class="[^"]*reference[^"]*"[^>]*>[\s\S]*?<\/sup>/gi, '')
        .replace(/<span[^>]*class="[^"]*mw-editsection[^"]*"[^>]*>[\s\S]*?<\/span>\s*<\/span>/gi, '')
        .replace(/<\/(td|th)>/gi, ' | ').replace(/<(br|\/p|\/li|\/tr|\/h\d|\/div)[^>]*>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
        .replace(/\[\d+\]/g, '').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n')
        // Zeilen nur aus Zahlen sind Diagrammachsen und -werte ohne Zusammenhang; Tabellenzeilen behalten ihre Zellen.
        .split('\n').filter(row => !/^[\d.,%\s–-]+$/.test(row) || !row.trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (text.length > MAX_SECTION) text = text.slice(0, MAX_SECTION).replace(/\s+\S*$/, '') + ' …';
    return text;
}
const headingText = line => String(line || '').replace(/<[^>]+>/g, '').trim();

// Kartenart -> Unterscheidungswörter in Wikipedia-Titeln.
// Deutsch und Englisch, dazu die Titelwörter, mit denen Kirchen und Burgen im Ausland oft im Namen stehen.
const QUALIFIERS = Object.freeze({
    mountain: ['berg', 'gipfel', 'gebirge', 'mittelgebirge', 'mountain', 'mount', 'hill', 'peak', 'range'],
    river: ['fluss', 'river'], lake: ['see', 'stausee', 'lake', 'reservoir'],
    castle: ['burg', 'schloss', 'ruine', 'burgruine', 'festung', 'castle', 'fortress', 'palace', 'castillo', 'chateau', 'castello'],
    church: ['kirche', 'kloster', 'münster', 'dom', 'kapelle', 'church', 'cathedral', 'basilica', 'chapel', 'monastery', 'abbey',
        'iglesia', 'catedral', 'basilica', 'capilla', 'parroquia', 'eglise', 'cathedrale', 'chiesa', 'duomo', 'igreja'],
    place: ['stadt', 'gemeinde', 'ort', 'city', 'town', 'village'], tower: ['turm', 'sender', 'tower'],
    airfield: ['flugplatz', 'flughafen', 'verkehrslandeplatz', 'sonderlandeplatz', 'airport', 'airfield', 'aerodrome']
});

const norm = value => String(value || '').toLowerCase().replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')
    .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const base = title => String(title || '').replace(/\s*\([^)]*\)\s*$/, '');
const qualifier = title => (String(title || '').match(/\(([^)]*)\)\s*$/)?.[1] || '');
const words = value => new Set(norm(value).split(' ').filter(Boolean));

// Wählt den Artikel zum Namen: gleicher Name (ggf. mit passender Klammer), sonst Name plus Artwort.
// Innerhalb einer Stufe gewinnt der nächstgelegene Artikel (viele Kirchen heißen gleich), und was über
// 150 km entfernt liegt, zählt nicht (außer Flüssen: deren Koordinate liegt an Quelle oder Mündung).
const FAR_KM = 150;
function pick(pages, name, kind, position = null, farKm = FAR_KM) {
    const want = norm(name);
    if (!want) return null;
    const quals = (QUALIFIERS[kind] || []).map(norm);
    const km = page => {
        const at = page?.coordinates?.[0];
        if (!position || !Number.isFinite(at?.lat) || !Number.isFinite(at?.lon)) return null;
        return Math.hypot((at.lat - position.lat) * 111, (at.lon - position.lon) * 111 * Math.cos(position.lat * Math.PI / 180));
    };
    // Begriffsklärungen markiert Wikipedia selbst (pageprops.disambiguation): nie ein Treffer.
    const sorted = [...pages].filter(page => page?.pageprops?.disambiguation === undefined)
        .filter(page => kind === 'river' || !(km(page) > farKm))
        .sort((a, b) => (a.index || 0) - (b.index || 0));
    // Nächstgelegener mit Koordinaten, sonst der bestplatzierte.
    const best = rows => rows.filter(page => km(page) !== null).sort((a, b) => km(a) - km(b))[0] || rows[0] || null;
    const exact = sorted.filter(page => norm(base(page.title)) === want);
    const qualified = best(exact.filter(page => quals.some(word => words(qualifier(page.title)).has(word))));
    if (qualified) return qualified;
    const nameWords = [...words(name)];
    const prefixed = quals.length ? best(sorted.filter(page => {
        const titleWords = words(base(page.title));
        return nameWords.every(word => titleWords.has(word)) && quals.some(word => titleWords.has(word))
            && titleWords.size <= nameWords.length + 2;
    })) : null;
    if (prefixed) return prefixed;
    // Gleicher Name mit fremder Klammer („(Adelsgeschlecht)“) ist kein Treffer: lieber ehrlich nichts.
    const plain = best(exact.filter(page => !qualifier(page.title)));
    if (plain) return plain;
    // Ohne Art und bei Flüssen: gleichnamige mit Klammer („Kinzig (Rhein)“), der nächstgelegene.
    // Nur mit Koordinaten: „Strasbourg (Schiff, 1939)“ ist kein Ort.
    const bracketed = !kind || kind === 'river' ? best(exact.filter(page => !position || km(page) !== null)) : null;
    if (bracketed) return bracketed;
    // Zuletzt großzügig: Titel und Name, von denen einer mit dem anderen beginnt (höchstens zwei Wörter mehr,
    // an Leerzeichen getrennt, Klammer egal: „Freiburg im Breisgau“, „Kehl“ für „Kehl am Rhein“,
    // „St. Michael (Aichhalden)“). Nur mit Koordinaten in Reichweite (bei einem gesehenen Objekt nahe an ihm);
    // es gewinnt der dem Zielpunkt nächste. Die Rückfrage bei Erinnerungen nennt den gefundenen Titel.
    const split = value => String(value || '').trim().split(/\s+/).map(word => norm(word).replace(/ /g, '')).filter(Boolean);
    const spoken = split(name);
    const within = (inner, outer) => inner.length && outer.length <= inner.length + 2 && inner.every((word, index) => outer[index] === word);
    // Bei anderer Art als Ort nur am gesehenen Objekt (dort sichert die Nähe die Art).
    if (kind && kind !== 'place' && !position?.nearKm) return null;
    const generous = sorted.filter(page => {
        if (!position || km(page) === null || (position.nearKm && km(page) > position.nearKm)) return false;
        const titleWords = split(base(page.title));
        return within(spoken, titleWords) || within(titleWords, spoken);
    });
    return best(generous);
}

// Abstand zweier Schreibweisen in Zeichen (Levenshtein), für die Korrektur eines verhörten Namens.
function editDistance(a, b) {
    const x = String(a), y = String(b);
    let row = Array.from({length: y.length + 1}, (_, i) => i);
    for (let i = 1; i <= x.length; i++) {
        const next = [i];
        for (let j = 1; j <= y.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
        row = next;
    }
    return row[y.length];
}
// Höchstens so viele abweichende Zeichen gelten als Schreib- oder Erkennungsfehler (ein Viertel, höchstens zwei).
const spellingLimit = name => Math.min(2, Math.max(1, Math.floor(norm(name).replace(/ /g, '').length / 4)));

// Einleitung auf wenige Sätze kürzen, Aussprache- und Klammerangaben am Anfang raus.
function shorten(extract) {
    let text = String(extract || '').replace(/\s+/g, ' ').trim();
    // Die erste Klammer direkt nach dem Namen (Aussprache, Lautschrift, Kurzformen) liest die Stimme sonst vor.
    text = text.replace(/^([^\[]{0,80}?)\s*\[[^\]]{0,80}\]/, '$1');
    const open = text.indexOf('(');
    if (open >= 0 && open < 80) {
        let depth = 0, close = -1;
        for (let i = open; i < Math.min(text.length, open + 400); i++) {
            if (text[i] === '(') depth++;
            else if (text[i] === ')' && --depth === 0) { close = i; break; }
        }
        if (close > open) text = (text.slice(0, open).trimEnd() + ' ' + text.slice(close + 1).trimStart()).replace(/\s+([,.;])/g, '$1');
    }
    if (text.length <= MAX_TEXT) return text;
    const cut = text.slice(0, MAX_TEXT);
    const end = cut.lastIndexOf('. ');
    return end > 120 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, '') + ' …';
}

function createPlaceKnowledge({fetchRemote, now = Date.now, log = () => {}} = {}) {
    if (typeof fetchRemote !== 'function') throw new TypeError('fetchRemote required');
    const cache = new Map(); // norm(name) -> [{kind, lat, lon, at, result} | {kind, lat, lon, promise}]
    let coolUntil = 0, line = Promise.resolve();
    const report = line => { try { log(line); } catch { /* Diagnostics cannot interrupt speech. */ } };
    const nearKm = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lon - b.lon) * 111 * Math.cos(a.lat * Math.PI / 180));
    // Gilt im Umkreis von 25 km um die Stelle des Abrufs. Ohne Art passt jeder Eintrag zum Namen,
    // mit Art nur einer derselben Art (sonst käme für „Feldberg, Berg“ die Gemeinde zurück).
    function find(name, kind, lat, lon, farKm = FAR_KM) {
        return (cache.get(norm(name)) || []).find(row => (!kind || row.kind === kind) && (row.far || FAR_KM) >= farKm
            && nearKm(row, {lat, lon}) <= 25 && (row.promise || now() - row.at < CACHE_TTL_MS)) || null;
    }
    function store(name, row) {
        const key = norm(name);
        const rows = (cache.get(key) || []).filter(other => other !== row.replaces && !(other.kind === row.kind && nearKm(other, row) <= 25));
        delete row.replaces;
        cache.delete(key);
        cache.set(key, [...rows, row].slice(-4));
        while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    }
    function drop(name, row) {
        const rows = (cache.get(norm(name)) || []).filter(other => other !== row);
        if (rows.length) cache.set(norm(name), rows); else cache.delete(norm(name));
    }

    // Immer nur ein Abruf zur Zeit (Wikimedia: Abrufe in Reihe, nicht parallel), Wikipedia wie Wikidata.
    function queued(url, timeoutMs) {
        const run = line.then(async () => {
            if (now() < coolUntil) return {status: 'busy'};
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), Math.max(300, timeoutMs));
            try {
                const response = await fetchRemote(url, {signal: controller.signal, headers: {'User-Agent': USER_AGENT, 'Api-User-Agent': USER_AGENT}});
                if (response?.status === 429) {
                    const after = Number(response.headers?.get?.('retry-after')) * 1000;
                    coolUntil = now() + Math.min(MAX_COOLDOWN_MS, Number.isFinite(after) && after > 0 ? after : COOLDOWN_MS);
                    report('COMPANION_PLACE lookup status=busy http=429');
                    return {status: 'busy'};
                }
                if (!response?.ok) return {status: 'error'};
                return {status: 'ok', data: await response.json()};
            } catch {
                return {status: controller.signal.aborted ? 'timeout' : 'error'};
            } finally { clearTimeout(timer); }
        });
        line = run.catch(() => {});
        return run;
    }
    async function fetchPages(language, name, lat, lon, radiusKm, timeoutMs) {
        const params = new URLSearchParams({action: 'query', format: 'json', generator: 'search',
            gsrsearch: radiusKm ? `nearcoord:${radiusKm}km,${lat.toFixed(4)},${lon.toFixed(4)} ${name}` : name, gsrlimit: '20',
            prop: 'extracts|pageprops|coordinates|description', ppprop: 'disambiguation|wikibase_item', colimit: '20', exintro: '1', explaintext: '1', exchars: '800', exlimit: '20'});
        const found = await queued(`${api(language)}?${params}`, timeoutMs);
        return found.status === 'ok' ? {status: 'ok', pages: Object.values(found.data?.query?.pages || {})} : found;
    }

    function pageResult(page, text, language) {
        const spot = page.coordinates?.[0];
        const qid = page.pageprops?.wikibase_item;
        return {status: 'ok', title: page.title, text, language,
            ...(/^Q\d+$/.test(qid || '') ? {qid} : {}),
            ...(Number.isFinite(spot?.lat) && Number.isFinite(spot?.lon) ? {at: {lat: spot.lat, lon: spot.lon}} : {}),
            ...(typeof page.description === 'string' && page.description.trim() ? {description: page.description.trim().slice(0, 120)} : {})};
    }

    // {status:'ok', title, text} | {status:'none'} | {status:'timeout'|'error'|'busy'|'no_position'}
    // farKm: weiteste Entfernung eines Treffers (Erinnerungen an ein Ziel dürfen weiter weg liegen).
    // lat/lon: wo gesucht wird. Für ein gesehenes Objekt dessen Punkt am Boden: Bei mehreren gleich
    // guten Artikeln gewinnt der nächstgelegene, also der zum besprochenen Objekt.
    // nearKm: am Punkt eines gesehenen Objekts muss ein nur ähnlich benannter Artikel so nah liegen.
    function lookup({name, kind = '', lat, lon, radiusKm = 30, timeoutMs = 2500, localLanguage = '', farKm = FAR_KM, nearKm = 0} = {}) {
        const clean = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
        if (!clean) return Promise.resolve({status: 'none'});
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return Promise.resolve({status: 'no_position'});
        const hit = find(clean, kind, lat, lon, farKm);
        if (hit?.promise) return hit.promise;
        if (hit) return Promise.resolve(hit.result);
        if (now() < coolUntil) return Promise.resolve({status: 'busy'});
        const started = now();
        const pendingRow = {kind, lat, lon, far: farKm};
        const deadline = now() + timeoutMs;
        const attempt = async (language, radius, query = clean) => {
            const found = await fetchPages(language, query, lat, lon, radius, Math.max(300, deadline - now()));
            if (found.status !== 'ok') return {status: found.status};
            const page = pick(found.pages, query, kind, {lat, lon, nearKm}, farKm);
            const text = page ? shorten(page.extract) : '';
            if (!page || text.length < 40) return {status: 'none'};
            return pageResult(page, text, language);
        };
        // Genauer Titel: keine Begriffsklärung, mit Koordinaten in Reichweite (am gesehenen Objekt 15 km;
        // Flüsse ohne Grenze, ihre Koordinate liegt an Quelle oder Mündung).
        const exactTitle = async (language, query = clean) => {
            const found = await queued(`${api(language)}?${new URLSearchParams({action: 'query', format: 'json', titles: query, redirects: '1',
                prop: 'extracts|pageprops|coordinates|description', ppprop: 'disambiguation|wikibase_item', exintro: '1', explaintext: '1', exchars: '800'})}`,
            deadline - now());
            if (found.status !== 'ok') return {status: found.status === 'busy' ? 'busy' : 'none'};
            const page = Object.values(found.data?.query?.pages || {})[0];
            const spot = page?.coordinates?.[0];
            if (!page || page.missing !== undefined || page.pageprops?.disambiguation !== undefined || !spot) return {status: 'none'};
            const km = Math.hypot((spot.lat - lat) * 111, (spot.lon - lon) * 111 * Math.cos(lat * Math.PI / 180));
            if (kind !== 'river' && km > (nearKm ? EXACT_NEAR_KM : farKm)) return {status: 'none'};
            const text = shorten(page.extract);
            return text.length >= 40 ? pageResult(page, text, language) : {status: 'none'};
        };
        // Schreibweise korrigieren: Vorschlag der Suche („Meinten Sie“), sonst ein Titel im Umkreis, der
        // höchstens spellingLimit Zeichen abweicht (unscharfe Titelsuche). Ein Abruf; null ohne Fund.
        const spelling = async (language, radius) => {
            const found = await queued(`${api(language)}?${new URLSearchParams({action: 'query', format: 'json', list: 'search',
                srsearch: `nearcoord:${radius}km,${lat.toFixed(4)},${lon.toFixed(4)} intitle:${clean}~`, srinfo: 'suggestion', srprop: '', srlimit: '10'})}`,
            deadline - now());
            if (found.status !== 'ok') return null;
            const want = norm(clean), limit = spellingLimit(clean);
            const close = value => { const name = norm(value); return name && name !== want && editDistance(name, want) <= limit ? name : null; };
            const suggestion = String(found.data?.query?.searchinfo?.suggestion || '')
                .replace(/nearcoord:\S+/gi, '').replace(/intitle:/gi, '').replace(/~/g, '').trim();
            // Die Suche schlägt klein geschrieben vor; Titel beginnen groß.
            if (suggestion && close(suggestion)) return suggestion.charAt(0).toUpperCase() + suggestion.slice(1);
            const titles = (found.data?.query?.search || []).map(row => base(row?.title)).filter(Boolean);
            return titles.map((title, index) => ({title, index, d: close(title) ? editDistance(norm(title), want) : Infinity}))
                .filter(row => Number.isFinite(row.d)).sort((a, b) => a.d - b.d || a.index - b.index)[0]?.title || null;
        };
        // Reihenfolge: deutsch im Umkreis, englisch im Umkreis, dann ohne Umkreis (Flüsse haben die
        // Artikel-Koordinate an Quelle oder Mündung, der Pilot fragt auch nach Fernerem wie „die Burg
        // Hohenzollern“). Jeder Schritt nur, solange Zeit bleibt und der vorige ehrlich nichts fand.
        const local = /^[a-z]{2}$/.test(localLanguage) && localLanguage !== 'de' ? localLanguage : '';
        // Im deutschsprachigen Raum ist die deutsche Wikipedia dicht genug; Englisch kostet dort nur Zeit.
        // Fernere Ziele (Erinnerungen) liegen oft jenseits der Grenze: dann Englisch immer mit.
        const near = ['de', local, localLanguage === 'de' && farKm <= FAR_KM ? '' : 'en'].filter((language, index, all) => language && all.indexOf(language) === index);
        const wide = radiusKm ? ['de', local].filter(Boolean) : [];
        const steps = [...near.map(language => [language, radiusKm]), ...wide.map(language => [language, 0])];
        const promise = (async () => {
            // Zuerst der Name genau als Titel (deutsch, dann Landessprache): Bei Großstädten verdrängen sonst
            // Listen und Unterartikel („… in Freiburg im Breisgau“) den Artikel aus den Suchtreffern.
            let result = {status: 'none'};
            for (const language of ['de', local].filter(Boolean)) {
                if (deadline - now() <= 300) break;
                result = await exactTitle(language);
                if (result.status !== 'none') break;
            }
            if (result.status !== 'none') return result;
            for (const [index, [language, radius]] of steps.entries()) {
                if (index && (result.status !== 'none' || deadline - now() <= 300)) break;
                result = await attempt(language, radius);
            }
            // Verhörter Name (Bodentest v731: „Brantenkopf“ statt Brandenkopf): einmal die Schreibkorrektur der
            // Wikipedia-Suche im Umkreis, sonst der ähnlichste Titel dort. Nicht bei gesehenen Objekten (nearKm).
            if (result.status === 'none' && !nearKm && deadline - now() > 600) {
                const corrected = await spelling('de', radiusKm || 60);
                if (corrected) {
                    result = await exactTitle('de', corrected);
                    if (result.status === 'none' && deadline - now() > 300) result = await attempt('de', radiusKm || 60, corrected);
                    report(`COMPANION_PLACE spelling status=${result.status}`);
                    if (result.status === 'ok') result = {...result, corrected: true};
                }
            }
            return result;
        })().then(result => {
            if (result.status === 'ok' || result.status === 'none') store(clean, {kind, lat, lon, far: farKm, at: now(), result, replaces: pendingRow});
            else drop(clean, pendingRow);
            report(`COMPANION_PLACE lookup status=${result.status} ms=${Math.max(0, now() - started)}${result.text ? ` chars=${result.text.length}` : ''}`);
            return result;
        });
        pendingRow.promise = promise;
        store(clean, pendingRow);
        return promise;
    }

    // Steckbrief (Wikidata) und Abschnittsliste zu einem gefundenen Artikel. Was ausfällt, fehlt einfach.
    const details = new Map();
    function detailsFor({language, title, qid = '', timeoutMs = 3000} = {}) {
        const key = `${language}|${title}`;
        if (details.has(key)) return details.get(key);
        const deadline = now() + timeoutMs;
        const promise = (async () => {
            const started = now();
            const parsed = title ? await queued(`${api(language)}?${new URLSearchParams({action: 'parse', format: 'json', page: title, prop: 'sections', redirects: '1'})}`,
                deadline - now()) : {};
            const sections = (parsed.data?.parse?.sections || []).filter(row => Number(row.toclevel) === 1)
                .map(row => ({name: headingText(row.line), index: String(row.index)})).filter(row => row.name).slice(0, 30);
            let steckbrief = {};
            if (qid && deadline - now() > 300) {
                const entity = await queued(`${WIKIDATA_API}?${new URLSearchParams({action: 'wbgetentities', format: 'json', ids: qid, props: 'claims'})}`, deadline - now());
                const item = entity.data?.entities?.[qid];
                const ids = item ? facts.referencedIds(item) : [];
                let labels = {};
                if (ids.length && deadline - now() > 300) {
                    const named = await queued(`${WIKIDATA_API}?${new URLSearchParams({action: 'wbgetentities', format: 'json', ids: ids.join('|'),
                        props: 'labels', languages: [...new Set(['de', language, 'en'])].join('|')})}`, deadline - now());
                    labels = Object.fromEntries(Object.entries(named.data?.entities || {})
                        .map(([id, row]) => [id, facts.labelOf(row, ['de', language, 'en'])]).filter(([, value]) => value));
                }
                if (item) steckbrief = facts.buildFacts(item, labels, now());
            }
            report(`COMPANION_PLACE details facts=${Object.keys(steckbrief).length} sections=${sections.length} ms=${Math.max(0, now() - started)}`);
            return {status: 'ok', steckbrief, sections};
        })();
        details.set(key, promise);
        promise.then(result => { if (!Object.keys(result.steckbrief).length && !result.sections.length) details.delete(key); });
        while (details.size > DETAILS_MAX) details.delete(details.keys().next().value);
        return promise;
    }

    const sections = new Map(); // geladene Abschnitte, für Rückfragen ohne neuen Abruf
    // Einen Abschnitt des Artikels als Text (die Namen kommen aus detailsFor, also aus dem Artikel selbst).
    async function section({language, title, name, timeoutMs = 3000} = {}) {
        const info = await detailsFor({language, title, timeoutMs});
        const row = info.sections.find(item => norm(item.name) === norm(name));
        if (!row) return {status: 'unknown_section'};
        const key = `${language}|${title}|${row.index}`;
        if (sections.has(key)) return sections.get(key);
        const found = await queued(`${api(language)}?${new URLSearchParams({action: 'parse', format: 'json', page: title, prop: 'text', section: row.index, redirects: '1', disabletoc: '1', disableeditsection: '1'})}`, timeoutMs);
        const text = found.status === 'ok' ? htmlText(found.data?.parse?.text?.['*']) : '';
        report(`COMPANION_PLACE section status=${text ? 'ok' : found.status === 'ok' ? 'none' : found.status} chars=${text.length}`);
        const result = text ? {status: 'ok', name: row.name, text} : {status: found.status === 'ok' ? 'none' : found.status};
        if (result.status === 'ok' || result.status === 'none') {
            sections.set(key, result);
            while (sections.size > DETAILS_MAX) sections.delete(sections.keys().next().value);
        }
        return result;
    }

    // Einem Verweis aus einem Steckbrief folgen: Wikidata-Kennung -> Artikel (deutsch, Landessprache, englisch).
    // Ohne Artikel bleibt der Wikidata-Eintrag selbst (Name, Beschreibung, Steckbrief).
    const entities = new Map();
    function entity({qid, localLanguage = '', timeoutMs = 3000} = {}) {
        if (!/^Q\d+$/.test(qid || '')) return Promise.resolve({status: 'none'});
        if (entities.has(qid)) return entities.get(qid);
        const deadline = now() + timeoutMs;
        const languages = [...new Set(['de', /^[a-z]{2}$/.test(localLanguage) ? localLanguage : '', 'en'].filter(Boolean))];
        const promise = (async () => {
            const found = await queued(`${WIKIDATA_API}?${new URLSearchParams({action: 'wbgetentities', format: 'json', ids: qid,
                props: 'labels|descriptions|sitelinks', languages: languages.join('|'), sitefilter: languages.map(language => language + 'wiki').join('|')})}`, deadline - now());
            if (found.status !== 'ok') return {status: found.status};
            const item = found.data?.entities?.[qid];
            if (!item || item.missing !== undefined) return {status: 'none'};
            const language = languages.find(code => item.sitelinks?.[code + 'wiki']?.title);
            const label = facts.labelOf(item, languages);
            const description = facts.labelOf({labels: item.descriptions}, languages);
            if (language && deadline - now() > 300) {
                const page = await queued(`${api(language)}?${new URLSearchParams({action: 'query', format: 'json', titles: item.sitelinks[language + 'wiki'].title,
                    prop: 'extracts|pageprops|coordinates|description', ppprop: 'wikibase_item', exintro: '1', explaintext: '1', exchars: '800', redirects: '1'})}`, deadline - now());
                const row = Object.values(page.data?.query?.pages || {})[0];
                const text = row ? shorten(row.extract) : '';
                if (row && text.length >= 40) return {...pageResult(row, text, language), qid};
            }
            return label ? {status: 'ok', title: label, text: description, language: 'wikidata', qid, ...(description ? {description} : {})} : {status: 'none'};
        })();
        entities.set(qid, promise);
        promise.then(result => { if (result.status !== 'ok' && result.status !== 'none') entities.delete(qid); });
        while (entities.size > DETAILS_MAX) entities.delete(entities.keys().next().value);
        return promise;
    }

    // Wikipedia-Artikel mit Koordinaten im Umkreis (für „rausschauen“): Titel, Punkt, Koordinatentyp
    // (Gemeinde, Berg, Gebäude, Landkreis …), Kurzbeschreibung, Wikidata-Kennung, Artikellänge (als grobes
    // Maß für Bedeutung). Ein Abruf, kurz gemerkt; 500 Treffer, weil in Städten 100 keinen Kilometer reichen (Köln: Dom erst ab 500).
    const nearbyCache = new Map();
    function nearby({lat, lon, radiusM = 5000, language = 'de', timeoutMs = 3000} = {}) {
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return Promise.resolve({status: 'no_position', pages: []});
        const key = `${language}|${lat.toFixed(2)}|${lon.toFixed(2)}|${radiusM}`;
        const hit = nearbyCache.get(key);
        if (hit && now() - hit.at < CACHE_TTL_MS) return hit.promise;
        const started = now();
        const promise = queued(`${api(language)}?${new URLSearchParams({action: 'query', format: 'json', generator: 'geosearch',
            ggscoord: `${lat.toFixed(4)}|${lon.toFixed(4)}`, ggsradius: String(Math.min(10000, Math.round(radiusM))), ggslimit: '500',
            prop: 'coordinates|pageprops|description|info', coprop: 'type', ppprop: 'wikibase_item|disambiguation', colimit: '500'})}`, timeoutMs).then(found => {
            const pages = found.status !== 'ok' ? [] : Object.values(found.data?.query?.pages || {}).map(page => {
                const spot = page.coordinates?.[0];
                return spot && page.pageprops?.disambiguation === undefined ? {title: page.title, lat: spot.lat, lon: spot.lon, type: spot.type || '',
                    description: typeof page.description === 'string' ? page.description.slice(0, 120) : '', qid: page.pageprops?.wikibase_item || '',
                    length: Number(page.length) || 0} : null;
            }).filter(Boolean);
            report(`COMPANION_PLACE nearby status=${found.status} pages=${pages.length} ms=${Math.max(0, now() - started)}`);
            if (found.status !== 'ok') nearbyCache.delete(key);
            return {status: found.status, pages};
        });
        nearbyCache.set(key, {at: now(), promise});
        while (nearbyCache.size > DETAILS_MAX) nearbyCache.delete(nearbyCache.keys().next().value);
        return promise;
    }

    // Was schon da ist, ohne Abruf (für „rausschauen“).
    function known({name, kind = '', lat, lon} = {}) {
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
        const hit = find(String(name || '').trim(), kind, lat, lon);
        return hit?.result?.status === 'ok' ? hit.result : null;
    }

    return Object.freeze({lookup, known, details: detailsFor, section, entity, nearby});
}

module.exports = {createPlaceKnowledge, pick, shorten, norm, languageForIcao, editDistance};
