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
    if (plain || (kind && kind !== 'river')) return plain || null;
    // Ohne Art und bei Flüssen: gleichnamige mit Klammer („Kinzig (Rhein)“), der nächstgelegene.
    return best(exact);
}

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

    // Immer nur ein Abruf zur Zeit (Wikimedia: Abrufe in Reihe, nicht parallel).
    function fetchPages(...args) {
        const run = line.then(() => (now() < coolUntil ? {status: 'busy'} : fetchOnce(...args)));
        line = run.catch(() => {});
        return run;
    }
    async function fetchOnce(language, name, lat, lon, radiusKm, timeoutMs) {
        const params = new URLSearchParams({action: 'query', format: 'json', generator: 'search',
            gsrsearch: radiusKm ? `nearcoord:${radiusKm}km,${lat.toFixed(4)},${lon.toFixed(4)} ${name}` : name, gsrlimit: '20',
            prop: 'extracts|pageprops|coordinates|description', ppprop: 'disambiguation', colimit: '20', exintro: '1', explaintext: '1', exchars: '800', exlimit: '20'});
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const response = await fetchRemote(`${api(language)}?${params}`, {signal: controller.signal,
                headers: {'User-Agent': USER_AGENT, 'Api-User-Agent': USER_AGENT}});
            if (response?.status === 429) {
                const after = Number(response.headers?.get?.('retry-after')) * 1000;
                coolUntil = now() + Math.min(MAX_COOLDOWN_MS, Number.isFinite(after) && after > 0 ? after : COOLDOWN_MS);
                report('COMPANION_PLACE lookup status=busy http=429');
                return {status: 'busy'};
            }
            if (!response?.ok) return {status: 'error'};
            const data = await response.json();
            return {status: 'ok', pages: Object.values(data?.query?.pages || {})};
        } catch {
            return {status: controller.signal.aborted ? 'timeout' : 'error'};
        } finally { clearTimeout(timer); }
    }

    // {status:'ok', title, text} | {status:'none'} | {status:'timeout'|'error'|'busy'|'no_position'}
    // farKm: weiteste Entfernung eines Treffers (Erinnerungen an ein Ziel dürfen weiter weg liegen).
    // lat/lon: wo gesucht wird. Für ein gesehenes Objekt dessen Punkt am Boden: Bei mehreren gleich
    // guten Artikeln gewinnt der nächstgelegene, also der zum besprochenen Objekt.
    function lookup({name, kind = '', lat, lon, radiusKm = 30, timeoutMs = 2500, localLanguage = '', farKm = FAR_KM} = {}) {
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
        const attempt = async (language, radius) => {
            const found = await fetchPages(language, clean, lat, lon, radius, Math.max(300, deadline - now()));
            if (found.status !== 'ok') return {status: found.status};
            const page = pick(found.pages, clean, kind, {lat, lon}, farKm);
            const text = page ? shorten(page.extract) : '';
            if (!page || text.length < 40) return {status: 'none'};
            const spot = page.coordinates?.[0];
            return {status: 'ok', title: page.title, text, language,
                ...(Number.isFinite(spot?.lat) && Number.isFinite(spot?.lon) ? {at: {lat: spot.lat, lon: spot.lon}} : {}),
                ...(typeof page.description === 'string' && page.description.trim() ? {description: page.description.trim().slice(0, 120)} : {})};
        };
        // Reihenfolge: deutsch im Umkreis, englisch im Umkreis, dann ohne Umkreis (Flüsse haben die
        // Artikel-Koordinate an Quelle oder Mündung, der Pilot fragt auch nach Fernerem wie „die Burg
        // Hohenzollern“). Jeder Schritt nur, solange Zeit bleibt und der vorige ehrlich nichts fand.
        const local = /^[a-z]{2}$/.test(localLanguage) && localLanguage !== 'de' ? localLanguage : '';
        // Im deutschsprachigen Raum ist die deutsche Wikipedia dicht genug; Englisch kostet dort nur Zeit.
        const near = ['de', local, localLanguage === 'de' ? '' : 'en'].filter((language, index, all) => language && all.indexOf(language) === index);
        const wide = radiusKm ? ['de', local].filter(Boolean) : [];
        const steps = [...near.map(language => [language, radiusKm]), ...wide.map(language => [language, 0])];
        const promise = (async () => {
            let result = {status: 'none'};
            for (const [index, [language, radius]] of steps.entries()) {
                if (index && (result.status !== 'none' || deadline - now() <= 300)) break;
                result = await attempt(language, radius);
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

    // Was schon da ist, ohne Abruf (für „rausschauen“).
    function known({name, kind = '', lat, lon} = {}) {
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
        const hit = find(String(name || '').trim(), kind, lat, lon);
        return hit?.result?.status === 'ok' ? hit.result : null;
    }

    return Object.freeze({lookup, known});
}

module.exports = {createPlaceKnowledge, pick, shorten, norm, languageForIcao};
