// Gemeinsam geplante spätere Ausflüge (Freiflug-Passagier Etappe 7, Umbauplan §21/§22).
// Profilfeld companionTrips in der Cloud: Der Tracker legt nach dem Ja an, ergänzt Vorhaben und Bodenziele,
// schreibt das Briefing und löscht den Ausflug nach der zugeordneten Landung. Die Web-App zeigt bereite
// Ausflüge bei den Missionsanfragen und kann sie verwerfen.
// Reine Daten: keine Anweisungen, keine Netzwerkzugriffe. Web und Tracker nutzen denselben Baustein.
(function(root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.GACompanionTripsCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
    'use strict';
    const SCHEMA = 'ga.companion-trips.v1';
    const MAX_PER_PROFILE = 12;
    const MAX_ITEMS = 36;
    const MAX_ACTIVITIES = 6;
    const MAX_PLACES = 3;
    const code = value => typeof value === 'string' && /^[A-Z0-9-]{2,12}$/.test(value);
    const stamp = value => Number.isSafeInteger(value) && value > 0 && value <= 8640000000000000;
    const clean = value => String(value).trim().replace(/\s+/g, ' ');
    const text = (value, max) => typeof value === 'string' && value.length <= max * 2 && !/[\u0000-\u001f\u007f<>{}\[\]]/.test(value)
        && clean(value).length <= max ? clean(value) : '';
    const fold = value => clean(value || '').toLocaleLowerCase('de');
    const coord = (value, limit) => Number.isFinite(value) && Math.abs(value) <= limit;

    function place(row) {
        const name = text(row?.name, 60);
        if (!name || !coord(row.lat, 90) || !coord(row.lon, 180)) return null;
        const art = text(row.art, 30);
        return {name, ...(art ? {art} : {}), lat: Math.round(row.lat * 1e5) / 1e5, lon: Math.round(row.lon * 1e5) / 1e5};
    }
    // Ein ungültiger Eintrag fällt einzeln heraus, die übrigen bleiben.
    function item(row) {
        if (!row || typeof row !== 'object' || typeof row.id !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(row.id)
            || typeof row.profileId !== 'string' || !row.profileId || row.profileId.length > 80
            || !stamp(row.at) || !code(row.from) || !code(row.to) || row.from === row.to) return null;
        const out = {id: row.id, profileId: row.profileId, at: row.at, updatedAt: stamp(row.updatedAt) && row.updatedAt >= row.at ? row.updatedAt : row.at,
            status: row.status === 'ready' ? 'ready' : 'planning', from: row.from, to: row.to};
        const activities = [];
        for (const value of Array.isArray(row.activities) ? row.activities : []) {
            const entry = text(value, 80);
            if (entry && !activities.some(other => fold(other) === fold(entry))) activities.push(entry);
        }
        if (activities.length) out.activities = activities.slice(0, MAX_ACTIVITIES);
        const places = [];
        for (const value of Array.isArray(row.places) ? row.places : []) {
            const entry = place(value);
            if (entry && !places.some(other => fold(other.name) === fold(entry.name))) places.push(entry);
        }
        if (places.length) out.places = places.slice(0, MAX_PLACES);
        const story = text(row.story, 300);
        if (story) out.story = story;
        const briefing = text(row.briefing, 700);
        if (briefing) out.briefing = briefing;
        // Angenommen (✓ in der App, heute geflogen) und zurückgestellt (Maren im Flug, nach Ja).
        if (stamp(row.startedAt)) out.startedAt = row.startedAt;
        if (stamp(row.postponedAt)) out.postponedAt = row.postponedAt;
        if (Number.isInteger(row.postponements) && row.postponements > 0 && row.postponements < 100) out.postponements = row.postponements;
        if (Number.isInteger(row.gs) && row.gs >= 1 && row.gs <= 999 && Number.isFinite(row.dist) && row.dist > 0 && row.dist < 11000
            && Number.isInteger(row.minutes) && row.minutes >= 1) {
            out.gs = row.gs; out.dist = Math.round(row.dist); out.minutes = row.minutes;
        }
        return out;
    }
    function validate(value) {
        if (!value || typeof value !== 'object' || value.schema !== SCHEMA || !Array.isArray(value.items)) return {schema: SCHEMA, items: []};
        const seen = new Set();
        const items = [];
        for (const row of value.items.slice(0, MAX_ITEMS * 2)) {
            const ok = item(row);
            if (!ok || seen.has(ok.id)) continue;
            seen.add(ok.id);
            items.push(ok);
        }
        return {schema: SCHEMA, items: items.slice(0, MAX_ITEMS)};
    }
    const forProfile = (doc, profileId) => validate(doc).items.filter(row => row.profileId === profileId);
    // Doppelt: dasselbe Profil mit derselben Strecke, solange sie nicht geflogen ist. Vorhaben ergänzt man.
    const same = (a, b) => a.profileId === b.profileId && a.from === b.from && a.to === b.to;

    function check(doc, draft) {
        const rows = forProfile(doc, draft.profileId);
        if (rows.some(row => same(row, draft))) return 'duplicate';
        if (rows.length >= MAX_PER_PROFILE || validate(doc).items.length >= MAX_ITEMS) return 'full';
        return 'ok';
    }
    // Neuester Eintrag vorn.
    function add(doc, draft) {
        const row = item(draft);
        if (!row) return {status: 'invalid', doc: validate(doc)};
        const status = check(doc, row);
        if (status !== 'ok') return {status, row: forProfile(doc, row.profileId).find(other => same(other, row)), doc: validate(doc)};
        const next = validate(doc);
        return {status: 'added', row, doc: {schema: SCHEMA, items: [row, ...next.items]}};
    }
    function remove(doc, id) {
        const next = validate(doc);
        const items = next.items.filter(row => row.id !== id);
        return {removed: items.length !== next.items.length, doc: {schema: SCHEMA, items}};
    }
    // Änderung eines Eintrags über eine Funktion, die den Entwurf bekommt; ungültig → unverändert.
    function update(doc, id, change) {
        const next = validate(doc);
        const index = next.items.findIndex(row => row.id === id);
        if (index < 0) return {status: 'missing', doc: next};
        const draft = JSON.parse(JSON.stringify(next.items[index]));
        const result = change(draft);
        if (result === false) return {status: 'unchanged', row: next.items[index], doc: next};
        const row = item(draft);
        if (!row || JSON.stringify(row) === JSON.stringify(next.items[index])) return {status: 'unchanged', row: next.items[index], doc: next};
        next.items[index] = row;
        return {status: 'updated', row, doc: next};
    }
    // Vorhaben ergänzen oder ersetzen; Planung wieder offen.
    function addActivity(draft, value, replace, at) {
        const entry = text(value, 80);
        if (!entry) return false;
        // Enthält der neue Text bisherige Vorhaben wörtlich, ersetzt er sie (das Modell wiederholt sie gern mit).
        if (!replace && (draft.activities || []).some(other => fold(other).includes(fold(entry)))) return false;
        const list = replace ? [] : (draft.activities || []).filter(other => !fold(entry).includes(fold(other)));
        if (list.length >= MAX_ACTIVITIES) return false;
        draft.activities = [...list, entry];
        draft.status = 'planning';
        draft.updatedAt = at;
        return true;
    }
    function addPlace(draft, value, at) {
        const entry = place(value);
        if (!entry || (draft.places || []).some(other => fold(other.name) === fold(entry.name))) return false;
        if ((draft.places || []).length >= MAX_PLACES) return false;
        draft.places = [...(draft.places || []), entry];
        draft.status = 'planning';
        draft.updatedAt = at;
        return true;
    }
    // Zuordnung einer Landung: genau dieser Start- und Zielplatz im Profil. Kein Namensvergleich, nur Kennungen.
    function matchFlight(doc, profileId, from, to) {
        if (!code(from) || !code(to) || from === to) return null;
        return forProfile(doc, profileId).find(row => row.from === from && row.to === to) || null;
    }
    // Heute angenommener Ausflug: mit ✓ geöffnet und noch nicht zu alt (eine Ergänzung im Flug öffnet nur die Planung
    // wieder, der Ausflug bleibt angenommen). Neuester zuerst.
    const ACTIVE_MS = 12 * 60 * 60 * 1000;
    function active(doc, profileId, at) {
        return forProfile(doc, profileId).filter(row => row.startedAt && at - row.startedAt >= -60000
            && at - row.startedAt < ACTIVE_MS).sort((a, b) => b.startedAt - a.startedAt)[0] || null;
    }
    // Annehmen geht auch mitten in der Planung (Maren startet ihn im Gespräch); das Briefing folgt dann aus den Daten.
    function start(draft, at) {
        if (draft.startedAt === at) return false;
        draft.startedAt = at;
        return true;
    }
    function postpone(draft, at) {
        if (!draft.startedAt) return false;
        delete draft.startedAt;
        draft.postponedAt = at;
        draft.postponements = Math.min(99, (draft.postponements || 0) + 1);
        return true;
    }
    return {SCHEMA, MAX_PER_PROFILE, ACTIVE_MS, active, start, postpone, MAX_ITEMS, MAX_ACTIVITIES, MAX_PLACES, validate, forProfile, check, add, remove, update,
        addActivity, addPlace, matchFlight};
});
