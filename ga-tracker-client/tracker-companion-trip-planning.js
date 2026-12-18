'use strict';
// Ausflug planen (Freiflug-Passagier Etappe 7, Umbauplan §21/§22). Teil des Werkzeugkastens:
// - ausflug_planen (act): Strecke auflösen, feste Rückfrage, nach dem Ja Eintrag „in Planung“ im Cloud-Feld.
// - ausflug_ergaenzen (direct, User 17.12.2026): Vorhaben ergänzen oder ersetzen, ehrlich gemeldet.
// - ausfluege_ansehen (read).
// - Sucher: nach dem Anlegen Bodenziele am Zielplatz (tracker-companion-trip-scout). Ein Treffer wird einmal je Ausflug
//   als Eigeninitiative angeboten; erst das Ja zur festen Rückfrage nimmt ihn in den Plan.
// - Abschluss automatisch: ruht die Planung 5 Minuten, endet der Flug oder die Sitzung, schreibt Maren still das
//   Briefing (tracker-companion-trip-briefing), der Ausflug wird „bereit“ und erscheint bei den Missionsanfragen.
// - Angenommen (✓ in der App oder ausflug_starten, Umbauplan §22.3): startedAt im Cloud-Feld, die Route mit Briefing
//   setzt der Tracker (App und EFB folgen). Maren kennt Ziel, Vorhaben, Bodenziele und Briefing als Daten.
// - Flugbeginn ohne Ziel: Maren schlägt einen geplanten Ausflug vor (trip_offer, feste Frage); ein Nein führt zur
//   gewohnten Frage nach dem Wohin. Ändert die App die Route eines angenommenen Ausflugs, fragt sie einmal nach.
// - ausflug_verschieben (act): stellt ihn nach Ja zurück, nicht geflogen, im Gedächtnis vermerkt, Karte leer;
//   er bleibt bei den Missionsanfragen. Ein Direct-To des Passagiers stellt ihn in derselben Frage zurück.
// - Landung: am Zielplatz des angenommenen Ausflugs (Zwischenlandungen zählen nicht) oder Startplatz am Abhebepunkt und
//   Landeplatz genau wie ein Ausflug → Ausflug gelöscht, Erlebnis ins Gedächtnis.
// Gesprächsinhalte (Vorhaben) nie ins Log.

const {randomUUID} = require('node:crypto');
const tripsCore = require('../pax-companion-trips-core.js');
const {pick} = require('./tracker-companion-trip-scout');
const {fallback} = require('./tracker-companion-trip-briefing');

const S = (properties = {}, required = []) => ({type: 'object', properties, required});
const clean = (value, max) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
const SETTLE_MS = 5 * 60 * 1000;        // Planung ruht so lange → Briefing
const SCAN_MS = 30 * 1000;              // Prüftakt für ruhende Planungen
const SCOUT_DELAY_MS = 10 * 1000;       // Vorschlag frühestens so lange nach dem Anlegen (nächste Gesprächspause)
const ROUTE_ADOPT_MS = 15 * 60 * 1000;  // in der App angenommen: so lange übernimmt der Tracker die Route noch
const OFFER_HINT_MS = 15 * 60 * 1000;   // Hinweis nach dem Vorschlag zu Flugbeginn (Nein → „Wohin dann?“)

function distanceNm(a, b) {
    const dLat = (b.lat - a.lat) * 60, dLon = (b.lon - a.lon) * 60 * Math.cos(a.lat * Math.PI / 180);
    return Math.hypot(dLat, dLon);
}
function duration(minutes) {
    if (minutes < 60) return `${minutes} Minuten`;
    const h = Math.floor(minutes / 60), m = Math.round((minutes % 60) / 5) * 5;
    return `${h} ${h === 1 ? 'Stunde' : 'Stunden'}${m ? ` ${m}` : ''}`;
}
const spokenField = row => row?.label && row.label !== row.code ? row.label : row?.code || '';

/**
 * trips: tracker-companion-trips; airports(): Promise<Katalog-Index>; outing(): {gs, categories}|null;
 * scout: tracker-companion-trip-scout; briefing: tracker-companion-trip-briefing; onFlown(row), onPostponed(row): Gedächtnisnotiz.
 * sample(): letzte Telemetrie (für Startplatz am Boden). route: Navigation des Trackers {startTrip, clearRoute,
 * destination, routeActive} (Werkzeugkasten flightGoal); ohne sie kein Starten aus dem Gespräch.
 */
function createTripPlanning({trips, airports, route = null, outing = () => null, scout = null, briefing = null, onFlown = () => {}, onPostponed = () => {},
    sample = () => null, now = Date.now, log = () => {}} = {}) {
    const usable = !!(trips && typeof trips.add === 'function' && typeof airports === 'function');
    let profile = null, takeoff = null, planningId = null, scanAt = -Infinity;
    // Nach jedem await neu prüfen (Codex-Audit v728, Vorbild Gedächtnis): profileGen wechselt mit dem Profil,
    // sessionGen zusätzlich mit Mission und Sim-Ende. Späte Antworten schreiben dann nichts mehr in den neuen Stand.
    let profileGen = 0, sessionGen = 0;
    let idea = null; // {tripId, item, readyAt}
    let acceptedId = null; // zuletzt gesehener angenommener Ausflug (nur für Log und Namen)
    let ixCache = null;    // Katalog, sobald geladen (Vorschlag zu Flugbeginn braucht ihn synchron)
    let offered = null;    // {id, to, at}: zu Flugbeginn vorgeschlagener Ausflug
    let changeEvent = null; // Rückfrage, wenn die App die Route eines angenommenen Ausflugs ändert
    const routed = new Set(), tried = new Set(), askedChange = new Set(); // Schlüssel id:startedAt
    const ideasMade = new Set(); // tripId: Sucher-Vorschlag schon gemacht (je Sitzung)
    const writing = new Set(); // tripId: Briefing läuft
    const profileId = () => (typeof profile?.id === 'string' ? profile.id : '');
    const report = line => { try { log(line); } catch { /* Diagnose darf nichts stören. */ } };

    async function index() {
        try { const value = await airports(); if (typeof value?.lookup === 'function') { ixCache = value; return value; } return null; } catch { return null; }
    }
    // Gesprochene Platznamen je Kennung, einmal aus dem Katalog aufgelöst.
    const labels = new Map();
    const nameOf = (ix, code) => {
        const name = spokenField(ix?.byCode?.(code)) || labels.get(code) || code;
        if (name !== code) labels.set(code, name);
        return name;
    };
    const label = code => labels.get(code) || code;

    // ---- Werkzeuge --------------------------------------------------------------------------
    const TOOLS = [
        {name: 'ausflug_planen', kind: 'act', description: 'Wenn der Pilot einen gemeinsamen Flug für ein anderes Mal anspricht: hält ihn als Ausflug fest. Das Werkzeug sucht die Flugplätze und fragt selbst, ob ihr ihn festhaltet. Nicht für diesen Flug, dafür ist ziel_setzen.',
            parameters: S({nach: {type: 'string', description: 'Zielflugplatz (Name oder Kennung) oder Ort, dann der nächste Platz dort'},
                von: {type: 'string', description: 'Startplatz; leer heißt hier am Platz oder wo ihr heute gestartet seid'},
                gedanke: {type: 'string', description: 'Ein persönlicher Satz von dir zu diesem Ausflug'}}, ['nach'])},
        {name: 'ausflug_ergaenzen', kind: 'direct', description: 'Schreibt zu einem geplanten Ausflug dazu, was ihr dort vorhabt, sobald der Pilot etwas dazu sagt. Ohne ausflug der, den ihr gerade plant.',
            parameters: S({vorhaben: {type: 'string', description: 'Nur das Neue, kurz; Bisheriges bleibt stehen'},
                ersetzen: {type: 'boolean', description: 'true, wenn es das bisherige Vorhaben ersetzt statt ergänzt'},
                ausflug: {type: 'string', description: 'Zielflugplatz oder Ort des Ausflugs, wenn es nicht der gerade geplante ist'}}, ['vorhaben'])},
        {name: 'ausfluege_ansehen', kind: 'read', description: 'Schaut in die Liste eurer gemeinsam geplanten Ausflüge mit Vorhaben und Stand.'},
        {name: 'ausflug_starten', kind: 'act', description: 'Wenn der Pilot einen geplanten Ausflug heute fliegen will: legt Route und Briefing auf die Karte. Das Werkzeug fragt selbst nach.',
            parameters: S({ausflug: {type: 'string', description: 'Zielflugplatz oder Ort des Ausflugs; leer heißt der passendste aus der Liste'}})},
        {name: 'ausflug_verschieben', kind: 'act', description: 'Wenn der Pilot den Ausflug, den ihr heute fliegt, nicht mehr machen will (vertagen, abbrechen, ohne Ziel weiter): stellt ihn für ein anderes Mal zurück und räumt die Karte ab. Für ein anderes Ziel nimm direct_to, für einen anderen Ausflug ausflug_starten. Das Werkzeug fragt selbst nach.',
            parameters: S({grund: {type: 'string', description: 'Kurz, warum, wenn er es gesagt hat'}})}
    ];
    // Starten nur mit Navigation und einem Ausflug, der nicht schon läuft; Verschieben nur mit angenommenem.
    function declarations() {
        if (!usable || !profileId()) return [];
        const today = current();
        const startable = canRoute() && trips.list(profileId()).some(row => row.id !== today?.id);
        return TOOLS.filter(tool => (tool.name !== 'ausflug_verschieben' || today) && (tool.name !== 'ausflug_starten' || startable));
    }
    const canRoute = () => typeof route?.startTrip === 'function';
    function current() {
        try { return typeof trips.active === 'function' ? trips.active(profileId(), now()) : null; } catch { return null; }
    }
    const names = new Set(TOOLS.map(tool => tool.name));

    async function plan(a) {
        const ix = await index();
        if (!ix) return {response: {fehler: 'Flugplatzliste gerade nicht verfügbar'}};
        const settings = outing() || null;
        const fromText = clean(a.von, 60), toText = clean(a.nach, 60);
        if (!toText) return {response: {fehler: 'Wohin?', hinweis: 'frag ihn nach dem Ziel'}};
        const last = sample();
        const here = last && Number.isFinite(last.lat) && Number.isFinite(last.lon) ? {lat: last.lat, lon: last.lon} : null;
        // Ohne Angabe: der Platz, an dem ihr steht, oder der Startplatz dieses Flugs. Nie geraten.
        const origin = fromText ? null : (takeoff || (last?.onGround === true ? here : null));
        const from = fromText || origin ? ix.lookup(fromText, settings, origin) : null;
        if (!from) return {response: fromText
            ? {fehler: 'Startplatz nicht sicher gefunden', hinweis: 'sag ehrlich, dass du den Platz nicht findest; er kann die Kennung nennen'}
            : {fehler: 'Startplatz unklar', hinweis: 'frag ihn, von wo ihr starten wollt'}};
        const to = ix.lookup(toText, settings, null, from.code);
        if (!to) return {response: {fehler: 'Zielplatz nicht sicher gefunden', hinweis: 'sag ehrlich, dass du keinen passenden Platz findest; er kann die Kennung nennen'}};
        if (to.code === from.code) return {response: {fehler: 'Start und Ziel sind derselbe Platz'}};
        const gs = Number.isInteger(settings?.gs) ? settings.gs : 100;
        const dist = Math.max(1, Math.round(distanceNm(from, to)));
        const minutes = Math.max(1, Math.round(dist * 60 / gs));
        // Das Vorhaben kommt nur über ausflug_ergaenzen: Ein eigenes Feld hier füllte das Modell mit Erfundenem (Live 17.12.2026).
        const draft = {profileId: profileId(), from: from.code, to: to.code, gs, dist, minutes, story: clean(a.gedanke, 300)};
        const known = trips.check(draft);
        if (known === 'duplicate') {
            // Schon geplant: daran weiterplanen statt doppelt anlegen.
            const row = trips.list(profileId()).find(other => other.from === draft.from && other.to === draft.to);
            if (row) planningId = row.id;
            return {response: {status: 'diesen Ausflug habt ihr schon geplant, ihr plant daran weiter', vorhaben: row?.activities || []}};
        }
        if (known === 'full') return {response: {fehler: 'die Ausflugsliste ist voll', hinweis: 'er kann in der App einen Ausflug verwerfen'}};
        labels.set(from.code, spokenField(from)); labels.set(to.code, spokenField(to));
        const route = `von ${spokenField(from)} nach ${spokenField(to)}`;
        return {proposal: {
            key: `trip|${from.code}|${to.code}`,
            label: `Ausflug ${route}`,
            question: `Ein Ausflug ${route}, etwa ${duration(minutes)} Flug: Soll ich uns das für später festhalten?`,
            apply: async () => {
                const at = now(), gen = sessionGen;
                const result = await trips.add({...draft, id: randomUUID(), at, updatedAt: at, status: 'planning'});
                const same = gen === sessionGen;
                if (result?.status === 'duplicate' && result.row) { if (same) planningId = result.row.id; return {status: 'stand schon auf der Liste'}; }
                if (result?.status !== 'added') throw new Error(`trip_${result?.status || 'failed'}`);
                if (same) { planningId = result.row.id; startScout(result.row, to); }
                return {festgehalten: `Ausflug ${route}`, hinweis: 'hat er schon gesagt, was ihr dort vorhabt, schreib es mit ausflug_ergaenzen dazu; sonst frag ihn danach'};
            }
        }};
    }

    async function targetTrip(name) {
        const rows = trips.list(profileId());
        const text = clean(name, 60);
        if (text) {
            const ix = await index();
            const field = ix?.lookup(text, outing() || null, null);
            const row = field && rows.find(other => other.to === field.code);
            return row || null;
        }
        return rows.find(other => other.id === planningId) || (rows.length === 1 ? rows[0] : null);
    }
    async function extend(a) {
        const gen = sessionGen;
        const row = await targetTrip(a.ausflug);
        if (gen !== sessionGen) return {response: {fehler: 'gerade nicht möglich'}};
        if (!row) return {response: {fehler: a.ausflug ? 'diesen Ausflug finde ich nicht' : 'welcher Ausflug?', hinweis: 'frag ihn, welchen Ausflug er meint'}, final: false};
        const result = await trips.update(row.id, draft => tripsCore.addActivity(draft, clean(a.vorhaben, 80), a.ersetzen === true, now()), 'extend');
        if (result.status === 'missing') return {response: {fehler: 'diesen Ausflug gibt es nicht mehr'}};
        if (gen === sessionGen) planningId = row.id;
        if (result.status !== 'updated') return {response: {status: 'stand schon so drin', vorhaben: row.activities || []}, final: true};
        return {response: {status: 'dazugeschrieben', vorhaben: result.row.activities || []}, final: true};
    }
    // Geplante Ausflüge als mögliche Ziele (gemischte Zielvorschläge, Feldtest v732); der heutige nicht.
    async function plannedGoals() {
        if (!usable || !profileId()) return [];
        const today = current();
        const ix = await index();
        if (!ix) return [];
        return trips.list(profileId()).filter(row => row.id !== today?.id).map(row => {
            const field = ix.byCode?.(row.to);
            return field && Number.isFinite(field.lat) && Number.isFinite(field.lon)
                ? {icao: row.to, name: nameOf(ix, row.to), lat: field.lat, lon: field.lon} : null;
        }).filter(Boolean);
    }
    async function overview() {
        const rows = trips.list(profileId());
        if (!rows.length) return {status: 'noch keine Ausflüge geplant'};
        const ix = await index();
        return {ausfluege: rows.map(row => ({von: nameOf(ix, row.from), nach: nameOf(ix, row.to),
            ...(row.activities ? {vorhaben: row.activities} : {}), ...(row.places ? {bodenziele: row.places.map(p => p.name)} : {}),
            stand: row.status === 'ready' ? 'fertig geplant' : 'in Planung'}))};
    }
    // Zurückstellen: nicht geflogen markieren, Gedächtnis, auf Wunsch Route und Ziel abräumen (Karte leer).
    async function shelve(row, {clear = false, reason = ''} = {}) {
        const result = await trips.update(row.id, draft => tripsCore.postpone(draft, now()), 'postpone');
        if (result.status === 'missing') throw new Error('trip_missing');
        if (clear && typeof route?.clearRoute === 'function') {
            const done = await route.clearRoute({reason: 'companion_trip', to: row.to, trip: row.id});
            report(`COMPANION_TOOL trip_route_cleared ok=${done?.ok === true}${done?.kept ? ' kept=foreign' : ''}`);
        }
        if (result.status !== 'updated') return false;
        report(`COMPANION_TOOL trip_postponed to=${row.to}`);
        try { onPostponed({from: label(row.from), to: label(row.to), activities: row.activities || [], reason: clean(reason, 120)}); }
        catch { /* Gedächtnis darf nie stören. */ }
        return true;
    }
    function postpone(a) {
        const row = current();
        if (!row) return {response: {fehler: 'heute ist kein Ausflug angenommen'}};
        const place = label(row.to);
        return {proposal: {
            key: `postpone|${row.id}`,
            label: `Ausflug nach ${place} zurückstellen`,
            question: `Dann stellen wir den Ausflug nach ${place} für ein anderes Mal zurück, er bleibt gespeichert. Einverstanden?`,
            apply: async () => {
                const changed = await shelve(row, {clear: true, reason: a.grund});
                if (!changed) return {status: 'war schon zurückgestellt'};
                return {zurueckgestellt: `Ausflug nach ${place}`, karte: 'Route und Ziel sind weg', hinweis: 'fliegt ihr woanders hin, setzt ihr das wie sonst'};
            }
        }};
    }

    // ---- Ausflug heute fliegen -------------------------------------------------------------------
    function fieldOf(ix, code) {
        const row = ix?.byCode?.(code);
        return row && Number.isFinite(row.lat) && Number.isFinite(row.lon) ? {icao: code, lat: row.lat, lon: row.lon, name: nameOf(ix, code)} : null;
    }
    // Route mit Briefing über die Navigation des Trackers. key: id:startedAt dieser Annahme.
    async function launch(row, at) {
        const gen = profileGen;
        const ix = await index();
        if (gen !== profileGen) throw new Error('profile_changed');
        const from = fieldOf(ix, row.from), to = fieldOf(ix, row.to);
        if (!from || !to) throw new Error('trip_fields');
        const data = {von: from.name, nach: to.name, ...(row.minutes ? {minuten: row.minutes} : {}), vorhaben: row.activities || [],
            bodenziele: (row.places || []).map(p => ({name: p.name, art: p.art}))};
        const who = clean(profile?.name, 40);
        const done = await route.startTrip({id: row.id, from, to, briefing: {title: `Ausflug${who ? ` mit ${who}` : ''}: ${from.name} → ${to.name}`,
            story: row.briefing || fallback(data)}});
        report(`COMPANION_TOOL trip_route ok=${done?.ok === true}${done?.ok ? '' : ` error=${clean(done?.error, 40) || 'failed'}`}`);
        if (done?.ok !== true) throw new Error(done?.error || 'route_failed');
        routed.add(`${row.id}:${at}`);
    }
    // Feste Frage zum Starten; ein anderer angenommener Ausflug wird in derselben Frage zurückgestellt.
    function startAction(row) {
        const today = current();
        const place = label(row.to);
        let replaces = false;
        try { replaces = !today && route?.routeActive?.() === true; } catch { replaces = false; }
        const question = today ? `Dann stellen wir den Ausflug nach ${label(today.to)} zurück und fliegen heute nach ${place}?`
            : `Sollen wir heute den Ausflug von ${label(row.from)} nach ${place} fliegen?${replaces ? ' Deine bisherige Route wird dabei ersetzt.' : ''}`;
        return {key: `start|${row.id}`, label: `Ausflug nach ${place} heute fliegen`, question, apply: async () => {
            const at = now();
            // Erst der Cloud-Eintrag, dann die Route (Codex-Audit v728): Scheitert das Schreiben, liegt keine
            // Ausflugsroute ohne angenommenen Ausflug auf der Karte.
            const result = await trips.update(row.id, draft => tripsCore.start(draft, at), 'start');
            if (result.status === 'missing') throw new Error('trip_missing');
            if (result.status !== 'updated') throw new Error(`trip_${result.status || 'failed'}`);
            if (today && today.id !== row.id) await shelve(today, {reason: 'anderer Ausflug'});
            if (offered?.id === row.id) offered = null;
            report(`COMPANION_TOOL trip_started to=${row.to}`);
            tried.add(`${row.id}:${at}`); // die Übernahme im Abgleich versucht es nicht noch einmal
            try { await launch(row, at); }
            catch { return {gestartet: `Ausflug nach ${place}`, karte: 'Route konnte ich nicht auf die Karte legen', hinweis: 'sag es ehrlich; er kann den Ausflug in der App öffnen'}; }
            return {gestartet: `Ausflug nach ${place}`, karte: 'Route und Briefing liegen auf der Karte'};
        }};
    }
    // Passendster Ausflug: einer, der hier am Platz beginnt, sonst der zuletzt geplante. Nie der laufende.
    function bestTrip(ix) {
        const today = current();
        const rows = trips.list(profileId()).filter(row => row.id !== today?.id);
        if (!rows.length) return null;
        const last = sample();
        const here = last?.onGround === true && Number.isFinite(last.lat) ? ix?.fieldAt?.({lat: last.lat, lon: last.lon}) : null;
        const newest = list => [...list].sort((a, b) => b.updatedAt - a.updatedAt)[0];
        return newest(rows.filter(row => row.from === here)) || newest(rows);
    }
    async function startTool(a) {
        if (!canRoute()) return {response: {fehler: 'Karte gerade nicht erreichbar'}};
        const ix = await index();
        const row = clean(a.ausflug, 60) ? await targetTrip(a.ausflug) : bestTrip(ix);
        if (!row) return {response: {fehler: a.ausflug ? 'diesen Ausflug finde ich nicht in der Liste' : 'keine geplanten Ausflüge', hinweis: 'schau mit ausfluege_ansehen nach'}};
        if (row.id === current()?.id) return {response: {status: 'diesen Ausflug fliegt ihr heute schon'}};
        nameOf(ix, row.from); nameOf(ix, row.to);
        const today = current();
        if (today) nameOf(ix, today.to);
        return {proposal: startAction(row)};
    }
    // Flugbeginn ohne Ziel (vom Werkzeugkasten statt der Frage nach dem Wohin): einen Ausflug vorschlagen.
    function offerEvent() {
        if (!usable || !profileId() || !canRoute() || !ixCache || current()) return null;
        const row = bestTrip(ixCache);
        if (!row) return null;
        nameOf(ixCache, row.from); nameOf(ixCache, row.to);
        offered = {id: row.id, to: row.to, at: now()};
        report(`COMPANION_TOOL trip_offer to=${row.to}`);
        const action = startAction(row);
        return {kind: 'trip_offer', facts: {von: label(row.from), nach: label(row.to), ...(row.minutes ? {minuten: row.minutes} : {}),
            vorhaben: row.activities || [], bodenziele: (row.places || []).map(p => p.name)},
        action: {name: 'ausflug_starten', args: {ausflug: row.to}, ...action, question: `Wollen wir den Ausflug nach ${label(row.to)} heute fliegen?`}};
    }
    async function run(name, a = {}) {
        if (!names.has(name)) return undefined;
        if (!usable || !profileId()) return {response: {fehler: 'Ausflugsliste gerade nicht erreichbar'}};
        if (name === 'ausflug_planen') return plan(a);
        if (name === 'ausflug_ergaenzen') return extend(a);
        if (name === 'ausflug_verschieben') return postpone(a);
        if (name === 'ausflug_starten') return startTool(a);
        return {response: await overview()};
    }

    // ---- Sucher -----------------------------------------------------------------------------
    function startScout(row, field) {
        if (!scout || !field || !Number.isFinite(field.lat)) return;
        const owner = profileId();
        const createdAt = now();
        void scout.around(row.to, {lat: field.lat, lon: field.lon}).then(list => {
            const current = trips.get(row.id);
            if (!current || owner !== profileId() || planningId !== row.id || ideasMade.has(row.id)) return;
            const item = pick(list, {taken: [...(current.places || []).map(p => p.name), ...(current.activities || [])]});
            if (!item) return;
            idea = {tripId: row.id, item, readyAt: Math.max(now(), createdAt + SCOUT_DELAY_MS)};
            report(`COMPANION_TRIP_SCOUT idea field=${row.to}`);
        }).catch(() => {});
    }
    function ideaFor(state) {
        if (!idea || now() < idea.readyAt || !state.available || state.quiet || state.open) return null;
        const row = trips.get(idea.tripId);
        if (!row || planningId !== row.id || ideasMade.has(row.id)) { idea = null; return null; }
        const {item} = idea;
        const place = label(row.to);
        const tripId = row.id;
        return {kind: 'trip_idea', facts: {ausflug_nach: place, ort: item.name, art: item.art, entfernung_km: item.distanceKm,
            ...(row.activities ? {bisheriges_vorhaben: row.activities} : {})},
        action: {name: 'ausflug_ergaenzen', args: {ort: item.name}, label: `${item.name} zum Ausflug nach ${place}`, key: `idea|${tripId}|${item.qid}`,
            question: 'Sollen wir das mit einplanen?',
            apply: async () => {
                const result = await trips.update(tripId, draft => tripsCore.addPlace(draft, {name: item.name, art: item.art, lat: item.lat, lon: item.lon}, now()), 'idea');
                if (result.status === 'missing') throw new Error('trip_missing');
                return {status: 'eingeplant', bodenziele: (result.row?.places || []).map(p => p.name)};
            }}};
    }
    function done(event) {
        if (event?.kind === 'trip_route_changed') { if (changeEvent === event) changeEvent = null; return true; }
        if (event?.kind === 'trip_offer') return true;
        if (event?.kind !== 'trip_idea') return false;
        if (idea) ideasMade.add(idea.tripId);
        idea = null;
        return true;
    }

    // ---- Abschluss: Briefing, wenn die Planung ruht ----------------------------------------------
    async function summarize(row) {
        if (!row || writing.has(row.id) || !briefing) return;
        writing.add(row.id);
        const gen = profileGen, persona = profile;
        try {
            const ix = await index();
            if (gen !== profileGen) return;
            const data = {von: nameOf(ix, row.from), nach: nameOf(ix, row.to), ...(row.minutes ? {minuten: row.minutes} : {}),
                vorhaben: row.activities || [], bodenziele: (row.places || []).map(p => ({name: p.name, art: p.art})),
                ...(row.story ? {gedanke: row.story} : {})};
            let text;
            try { text = (await briefing.write(data, persona)).briefing; } catch { text = fallback(data); }
            if (gen !== profileGen) return; // anderes Profil inzwischen: Briefing in dessen nächster Runde
            const result = await trips.update(row.id, draft => {
                if (draft.updatedAt !== row.updatedAt) return false; // inzwischen ergänzt: nächste Runde
                draft.briefing = text;
                draft.status = 'ready';
                return true;
            }, 'ready');
            if (result.status === 'updated' && gen === profileGen && planningId === row.id) planningId = null;
        } catch { report('COMPANION_TRIPS ready failed'); }
        finally { writing.delete(row.id); }
    }
    function settle(force = false) {
        if (!usable || !profileId()) return;
        for (const row of trips.list(profileId())) {
            if (row.status !== 'planning') continue;
            if (force ? row.id === planningId || now() - row.updatedAt >= SETTLE_MS : now() - row.updatedAt >= SETTLE_MS) void summarize(row);
        }
    }

    // ---- Landung ----------------------------------------------------------------------------
    function landing(input, start) {
        const flight = input.completedFlight;
        if (!usable || !profileId() || !start || flight?.kind !== 'free' || flight.endReason !== 'landed'
            || typeof flight.runwayCode !== 'string' || !Number.isSafeInteger(flight.lastContactAt)) return;
        const owner = profileId(), gen = profileGen;
        void (async () => {
            const ix = await index();
            if (gen !== profileGen || owner !== profileId()) return;
            const from = ix?.fieldAt?.(start);
            const accepted = current();
            const row = accepted?.to === flight.runwayCode ? accepted
                : from ? trips.match(owner, from, flight.runwayCode) : null;
            if (!row || row.profileId !== owner) return;
            const result = await trips.remove(row.id, 'flown');
            if (result?.status !== 'removed') return;
            // Profil inzwischen gewechselt: Der Eintrag ist zu Recht weg, aber die Notiz gehört nicht ins neue Gedächtnis.
            if (gen !== profileGen) { report('COMPANION_TOOL trip_flown stale=profile'); return; }
            if (planningId === row.id) planningId = null;
            report(`COMPANION_TOOL trip_flown from=${row.from} to=${row.to}`);
            try { onFlown({from: nameOf(ix, row.from), to: nameOf(ix, row.to), activities: row.activities || [], places: (row.places || []).map(p => p.name)}); }
            catch { /* Gedächtnis darf nie stören. */ }
        })().catch(() => report('COMPANION_TOOL trip_flown failed'));
    }

    // Angenommenen Ausflug bemerken: Namen für Maren aus dem Katalog, eine Logzeile ohne Inhalt.
    function watchAccepted() {
        const today = profileId() ? current() : null;
        if ((today?.id || null) !== acceptedId) {
            acceptedId = today?.id || null;
            if (today) {
                report(`COMPANION_TRIPS accepted to=${today.to}`);
                void index().then(ix => { if (ix) { nameOf(ix, today.from); nameOf(ix, today.to); } }).catch(() => {});
            }
        }
        if (!today || !canRoute()) return;
        const key = `${today.id}:${today.startedAt}`;
        // In der App angenommen (✓): Route mit Briefing vom Tracker, damit Maren, EFB und App dasselbe fliegen.
        // Nur frisch angenommen und ein Versuch je Annahme (etwa nicht während einer Mission).
        if (!routed.has(key)) {
            if (tried.has(key) || now() - today.startedAt > ROUTE_ADOPT_MS) return;
            tried.add(key);
            void launch(today, today.startedAt).catch(() => report('COMPANION_TRIPS route failed'));
            return;
        }
        // Route geändert (App, anderes Gerät): einmal je Annahme nachfragen, Route bleibt, wie sie ist.
        if (askedChange.has(key)) return;
        let destination = null;
        try { destination = route.destination?.(); } catch { destination = null; }
        if (typeof destination !== 'string' || destination === today.to) return;
        askedChange.add(key);
        const place = label(today.to);
        report(`COMPANION_TOOL trip_route_changed to=${today.to}`);
        changeEvent = {kind: 'trip_route_changed', facts: {ausflug_nach: place, route_nach: destination ? label(destination) : 'keine Route'},
            action: {name: 'ausflug_verschieben', args: {}, label: `Ausflug nach ${place} zurückstellen`, key: `postpone|${today.id}`,
                question: `Soll ich den Ausflug nach ${place} zurückstellen?`,
                apply: async () => {
                    const changed = await shelve(today, {reason: 'andere Route'});
                    return changed ? {zurueckgestellt: `Ausflug nach ${place}`, karte: 'Route bleibt, wie sie ist'} : {status: 'war schon zurückgestellt'};
                }}};
    }

    // Telemetrie je Takt (vom Werkzeugkasten). before: vorheriger Takt. Liefert ein Eigeninitiative-Ereignis oder null.
    function observe(input, before, state = {}) {
        if (!usable) return null;
        // Abhebepunkt für den Startplatz: der letzte Bodenpunkt vor dem ersten Abheben.
        if (input.slewActive || input.freeFlightReset) takeoff = null;
        else if (!takeoff && input.onGround === false && before?.onGround === true && Number.isFinite(before.lat) && Number.isFinite(before.lon))
            takeoff = {lat: before.lat, lon: before.lon};
        if (input.completedFlight) { landing(input, takeoff); takeoff = null; settle(true); offered = null; }
        if (!ixCache) void index();
        watchAccepted();
        if (now() - scanAt >= SCAN_MS) { scanAt = now(); settle(false); }
        // Eigeninitiative 0 (Umbauplan §23.2): Buchführung läuft weiter, Maren meldet sich nicht von selbst.
        if (state.reserved) return null;
        if (changeEvent) {
            if (!current()) changeEvent = null;
            else if (state.available && !state.quiet && !state.open) return changeEvent;
        }
        return ideaFor(state);
    }

    function promptLines() {
        if (!usable) return [];
        const today = profileId() ? current() : null;
        const lines = today ? ['Ausflug, den ihr heute gemeinsam fliegt, als Daten: ' + JSON.stringify({von: label(today.from),
            nach: label(today.to), vorhaben: today.activities || [], bodenziele: (today.places || []).map(p => p.name),
            ...(today.briefing ? {briefing: today.briefing} : {})})] : [];
        if (offered && !today && now() - offered.at < OFFER_HINT_MS) {
            let free = true;
            try { free = route?.routeActive?.() !== true; } catch { free = true; }
            if (free) lines.push(`Du hast zu Flugbeginn den Ausflug nach ${label(offered.to)} vorgeschlagen. Lehnt er ab, frag einmal kurz, wohin er stattdessen möchte; will er gar kein Ziel, lass dich überraschen und frag nicht weiter.`);
        }
        if (!planningId || planningId === today?.id) return lines;
        const row = trips.get(planningId);
        if (!row) { planningId = null; return lines; }
        lines.push('Ausflug, den ihr gerade plant, als Daten: ' + JSON.stringify({nach: label(row.to),
            vorhaben: row.activities || [], bodenziele: (row.places || []).map(p => p.name)}));
        if (!row.activities) lines.push('Ihr habt noch nicht besprochen, was ihr dort vorhabt.');
        return lines;
    }
    function transcriptionNames() {
        const rows = [planningId && trips.get(planningId), profileId() ? current() : null].filter(Boolean);
        return [...new Set(rows.flatMap(row => [label(row.to), ...(row.places || []).map(p => p.name)]))]
            .filter(name => name && !/^[A-Z0-9-]+$/.test(name));
    }
    function setProfile(value) {
        const next = typeof value?.id === 'string' ? value.id : '';
        if (next !== profileId()) { profileGen++; sessionGen++; takeoff = null; planningId = null; idea = null; ideasMade.clear(); offered = null; changeEvent = null; }
        profile = value || null;
    }
    // Mission, Profilwechsel: offene Planung der Sitzung endet (ihr Briefing folgt über den Prüftakt).
    function reset() { settle(true); sessionGen++; planningId = null; idea = null; takeoff = null; offered = null; changeEvent = null; }
    // Sim-Ende: Planung abschließen.
    function flush() { settle(true); sessionGen++; planningId = null; idea = null; }
    // Zurücknehmen (Umbauplan §23.5): Annahme-Stand der Ausflüge dieses Profils sichern und wiederherstellen.
    // Nur startedAt/postponedAt/postponements; Vorhaben, Orte und ein Gedächtnisvermerk bleiben, wie sie sind.
    const FIELDS = ['startedAt', 'postponedAt', 'postponements'];
    function saveState() {
        if (!usable || !profileId()) return null;
        const rows = trips.list(profileId()).map(row => ({id: row.id, ...Object.fromEntries(FIELDS.filter(f => row[f] !== undefined).map(f => [f, row[f]]))}));
        return {profile: profileId(), active: current()?.id || '', rows,
            stamp: rows.map(row => FIELDS.map(f => row[f] || '').join(',')).join(';')};
    }
    async function restoreState(saved) {
        if (!usable || !saved || saved.profile !== profileId()) return {ok: false, error: 'profile_changed'};
        let changed = 0;
        for (const before of saved.rows || []) {
            const row = trips.get(before.id);
            if (!row || FIELDS.every(f => row[f] === before[f])) continue;
            const result = await trips.update(before.id, draft => {
                for (const f of FIELDS) { if (before[f] === undefined) delete draft[f]; else draft[f] = before[f]; }
            }, 'undo');
            if (result.status === 'updated') changed++;
            // Der wieder angenommene Ausflug liegt schon samt Route vor: kein zweites Legen, keine Nachfrage.
            if (before.startedAt) { routed.add(`${before.id}:${before.startedAt}`); tried.add(`${before.id}:${before.startedAt}`); }
        }
        if (offered && !saved.active) offered = null;
        changeEvent = null;
        report(`COMPANION_TOOL trip_undo changed=${changed}`);
        return {ok: true, changed};
    }
    return {declarations, run, observe, done, promptLines, transcriptionNames, setProfile, reset, flush, names,
        active: () => (usable && profileId() ? current() : null), shelve, offerEvent, label, saveState, restoreState, plannedGoals};
}

module.exports = {createTripPlanning, SETTLE_MS};
