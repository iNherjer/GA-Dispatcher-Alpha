// Spätere Ausflüge mit dem Companion bei den Missionsanfragen (Freiflug-Passagier Etappe 7, Umbauplan §22).
// Der Tracker plant und schreibt das Cloud-Feld companionTrips; fertig geplante Ausflüge (Status „ready“) erscheinen
// im Banner der Folgemissionen (mission-followup.js) und zusätzlich im Missionsmenü des Seitenmenüs (checklists.js). ✓ öffnet den Ausflug als Freiflug mit Ziel und Briefing und markiert ihn als
// angenommen (startedAt): Daran erkennt der Tracker den heutigen Ausflug, Maren kennt dann Ziel und Vorhaben.
// ✗ verwirft ihn (feldweise, gegen die gelesene Revision). Nach dem Flug löscht ihn der Tracker; stellt Maren ihn im
// Flug zurück, steht er wieder ohne Markierung hier.
(function () {
    'use strict';
    const core = window.GACompanionTripsCore;
    if (!core) return;
    const KEY = 'ga.companion-trips.v1:';
    const busy = new Set();
    const text = (de, en) => (window.MissionOutputLanguage ? window.MissionOutputLanguage.text(de, en) : de);
    const pilot = () => (typeof getSyncId === 'function' ? String(getSyncId() || '').toUpperCase() : '');
    // Banner der Folgemissionen und Seitenmenü (wenn dort gerade Mission oder die Übersicht mit dem Zähler offen ist) neu zeichnen.
    const redraw = () => {
        try { window.missionFollowupRender?.(); } catch (_) { /* Banner zeichnet beim nächsten Mal. */ }
        try {
            const view = window.gaChecklistCurrentView?.();
            if (view === 'mission' || view === 'home') window.gaChecklistRefresh?.();
        } catch (_) { /* Menü zeichnet beim nächsten Mal. */ }
    };

    function read() {
        const id = pilot();
        if (!id) return core.validate(null);
        try { return core.validate(JSON.parse(localStorage.getItem(KEY + id) || 'null')); } catch (_) { return core.validate(null); }
    }
    function store(doc) {
        const id = pilot();
        if (!id) return;
        try { localStorage.setItem(KEY + id, JSON.stringify(core.validate(doc))); } catch (_) { /* Speicher voll: nur Anzeige fehlt. */ }
    }
    // Cloud-Abgleich (sync.js): undefined = Feld nicht gelesen, null = leer.
    window.gaApplyCloudCompanionTrips = function (value) {
        if (value === undefined) return;
        const next = core.validate(value);
        if (JSON.stringify(next) === JSON.stringify(read())) return;
        store(next);
        redraw();
    };

    function profileName(profileId) {
        try {
            const state = window.GAPaxCompanionStore.open(localStorage, String(getSyncId() || '')).state;
            return state.profiles.find(p => p.id === profileId)?.name || '';
        } catch (_) { return ''; }
    }
    function items() {
        // Auch zurückgestellte in Planung (Maren hat sie vor dem Briefing gestartet, dann CLEAR oder Verschieben):
        // sonst wären sie unsichtbar, bis der Tracker das Briefing nachschreibt.
        return read().items.filter(row => row.status === 'ready' || row.startedAt || row.postponedAt).map(row => ({id: 'trip:' + row.id, row}));
    }

    // Feldweise Änderung gegen die gelesene Revision (bis 3 Versuche). change(doc) → {doc, write}.
    async function patch(change) {
        const client = window._syncProfileClient?.();
        if (!client) throw new Error('no_sync');
        for (let attempt = 0; attempt < 3; attempt++) {
            const result = await client.read(['field:companionTrips']);
            if (!result.migrated) throw new Error('not_migrated');
            const next = change(result.profile.companionTrips);
            if (!next.write) { store(next.doc); return false; }
            try {
                await client.write({companionTrips: next.doc}, {fieldPatch: true, expectedRevision: result.revision});
                store(next.doc);
                return true;
            } catch (error) { if (error?.status !== 409) throw error; }
        }
        throw new Error('conflict');
    }

    async function airport(code) {
        try {
            const apt = typeof getAirportData === 'function' ? await getAirportData(code) : null;
            if (apt && Number.isFinite(apt.lat) && Number.isFinite(apt.lon)) return {icao: code, lat: apt.lat, lon: apt.lon, name: apt.name || code};
        } catch (_) { /* unten gemeldet */ }
        return null;
    }
    async function accept(row) {
        if (busy.has(row.id)) return;
        busy.add(row.id); redraw();
        try {
            const [from, to] = await Promise.all([airport(row.from), airport(row.to)]);
            if (!from || !to) { alert(text('Start oder Ziel des Ausflugs nicht gefunden.', 'Departure or destination of the trip not found.')); return; }
            const name = profileName(row.profileId);
            const briefing = [row.briefing || '', name ? '— ' + name : ''].filter(Boolean).join('\n');
            const ok = typeof window.gaAdoptCompanionIdea === 'function' && await window.gaAdoptCompanionIdea({from, to, briefing});
            if (!ok) { alert(text('Der Ausflug lässt sich gerade nicht öffnen. Läuft noch eine Mission oder ein Freiflug?',
                'The trip cannot be opened right now. Is a mission or free flight still active?')); return; }
            // Angenommen markieren; ohne Cloud fliegt der Freiflug trotzdem, nur Maren weiß dann nichts davon.
            try {
                await patch(doc => {
                    const next = core.update(doc, row.id, draft => core.start(draft, Date.now()));
                    return {doc: next.doc, write: next.status === 'updated'};
                });
            } catch (_) { /* Freiflug steht; Markierung beim nächsten ✓. */ }
        } finally { busy.delete(row.id); redraw(); }
    }
    async function discard(row) {
        if (busy.has(row.id) || !confirm(text('Diesen Ausflug verwerfen? Er verschwindet auf allen Geräten.', 'Discard this trip? It will disappear on all devices.'))) return;
        if (!window._syncProfileClient?.()) { alert(text('Ohne Cloud-Sync lässt sich der Ausflug nicht verwerfen.', 'The trip can only be discarded with cloud sync.')); return; }
        busy.add(row.id); redraw();
        try {
            await patch(doc => {
                const next = core.remove(doc, row.id);
                return {doc: next.doc, write: next.removed};
            });
        } catch (_) {
            alert(text('Der Ausflug konnte nicht verworfen werden. Bitte später noch einmal.', 'The trip could not be discarded. Please try again later.'));
        } finally { busy.delete(row.id); redraw(); }
    }

    function renderItem({row}) {
        const item = document.createElement('div');
        item.className = 'followup-request-item companion-trip-offer';
        const body = document.createElement('div');
        body.className = 'followup-request-text';
        const title = document.createElement('div');
        title.className = 'followup-request-item-title';
        const name = profileName(row.profileId);
        title.textContent = name ? text(`Ausflug mit ${name}: ${row.from} → ${row.to}`, `Trip with ${name}: ${row.from} → ${row.to}`)
            : text(`Ausflug: ${row.from} → ${row.to}`, `Trip: ${row.from} → ${row.to}`);
        const sub = document.createElement('div');
        sub.className = 'followup-request-item-subtitle';
        const day = at => { try { return new Date(at).toLocaleDateString(undefined, {day: 'numeric', month: 'numeric'}); } catch (_) { return ''; } };
        const state = row.startedAt && Date.now() - row.startedAt < core.ACTIVE_MS ? text('heute angenommen', 'accepted today')
            : row.postponedAt ? text(`zurückgestellt am ${day(row.postponedAt)}`, `postponed on ${day(row.postponedAt)}`) : '';
        const parts = [state, row.activities?.join(', '), row.places?.map(p => p.name).join(', '), row.minutes ? `~${row.minutes} min` : ''].filter(Boolean);
        sub.textContent = parts.join(' · ') || text('Freiflug', 'Free flight');
        const preview = document.createElement('div');
        preview.className = 'followup-request-preview';
        preview.textContent = row.briefing || '';
        body.append(title, sub, preview);
        const actions = document.createElement('div');
        actions.className = 'followup-request-actions';
        const yes = document.createElement('button');
        yes.type = 'button';
        yes.className = 'followup-request-action accept';
        yes.textContent = '✓';
        yes.title = text('Ausflug als Freiflug öffnen', 'Open trip as free flight');
        yes.disabled = busy.has(row.id);
        yes.addEventListener('click', () => accept(row));
        const no = document.createElement('button');
        no.type = 'button';
        no.className = 'followup-request-action dismiss';
        no.textContent = '×';
        no.title = text('Ausflug verwerfen', 'Discard trip');
        no.disabled = busy.has(row.id);
        no.addEventListener('click', () => discard(row));
        actions.append(yes, no);
        item.append(body, actions);
        return item;
    }

    // Route eines Ausflugs vom Tracker (Maren hat ihn gestartet oder ✓ hier): Briefing ins Briefing-Fenster.
    let shownBriefing = '';
    window.gaCompanionTripRouteApplied = function (nav) {
        const briefing = nav?.briefing;
        if (!briefing?.companionTrip || !briefing.story || nav.runId || !Array.isArray(nav.points) || nav.points.length < 2) return;
        const key = `${briefing.companionTrip}|${nav.id}`;
        if (key === shownBriefing) return;
        shownBriefing = key;
        try {
            if (typeof currentMissionData !== 'undefined' && currentMissionData && typeof markDirectToFreeflightMissionData === 'function') {
                currentMissionData.mission = 'Privater Flug';
                markDirectToFreeflightMissionData(currentMissionData, 'companion-trip');
            }
        } catch (_) { /* Briefing kommt trotzdem. */ }
        const point = p => ({lat: p.lat, lon: p.lng ?? p.lon, n: p.name || p.icao || '', icao: p.icao || ''});
        try {
            if (typeof populateBriefingUI === 'function') populateBriefingUI(String(briefing.title || '👤 Privater Flug'), String(briefing.story),
                'N/A', 'N/A', false, routeWaypoints, point(nav.points[0]), point(nav.points[nav.points.length - 1]));
        } catch (_) { /* Karte steht, nur das Fenster fehlt. */ }
    };
    // Tracker hat Route und Ziel für den Passagier abgeräumt: privater Flug zurück auf Anfang, aber nur ohne
    // Mission und nur, wenn die App noch genau dorthin fliegt (sonst gehört die Route dem Piloten).
    const cleared = new Set();
    window.gaCompanionTripCleared = function (info) {
        if (!info?.id || cleared.has(info.id)) return false;
        cleared.add(info.id);
        if (Date.now() - Number(info.at || 0) > 5 * 60 * 1000) return false;
        if (!info.to || typeof currentDestICAO === 'undefined' || currentDestICAO !== info.to) return false;
        if (window.gaActiveMissionId?.() || window.lastTrackerMissionAuthority?.activeRun || window.simModeActive) return false;
        const md = typeof currentMissionData !== 'undefined' ? currentMissionData : null;
        if (md && md.freeflightOnly !== true && md.routeOnly !== true) return false;
        const done = typeof window.clearAppMissionState === 'function' && window.clearAppMissionState({skipRuntimeReset: true, abortDispatch: false,
            complianceReleased: true, reason: 'companion-route-cleared'});
        if (done === false) return false;
        shownBriefing = '';
        try { triggerCloudSave?.(true); } catch (_) { /* nächster Abgleich */ }
        try { showMapToast?.(text('Freiflug ohne Ziel', 'Free flight without destination')); } catch (_) { /* nur Hinweis */ }
        return true;
    };

    // CLEAR (Mission löschen, app.js resetApp): Ein heute angenommener Ausflug wird zurückgestellt wie „Ausflug
    // verschieben“, nicht gelöscht. Vorhaben, Orte und Briefing bleiben, er steht wieder geplant hier. Der Tracker
    // übernimmt das beim nächsten Companion-Abgleich (90 s), danach fliegt Maren ohne Ausflug.
    const acceptedNow = (doc, at) => doc.items.filter(row => row.startedAt && at - row.startedAt >= -60000 && at - row.startedAt < core.ACTIVE_MS);
    window.gaCompanionTripAcceptedToday = () => acceptedNow(read(), Date.now()).length > 0;
    window.gaCompanionTripShelveAccepted = async function () {
        // Ohne Cloud kennt auch der Tracker keinen Ausflug; nur ein lokal sichtbarer gilt dann als nicht zurückgestellt.
        if (!window._syncProfileClient?.()) return window.gaCompanionTripAcceptedToday() ? {ok: false, error: 'no_sync'} : {ok: true, changed: false};
        try {
            // Gegen den Cloud-Stand, nicht die lokale Kopie: Maren kann den Ausflug im Tracker gestartet haben.
            const changed = await patch(doc => {
                const at = Date.now();
                let next = core.validate(doc), write = false;
                for (const row of acceptedNow(next, at)) {
                    const result = core.update(next, row.id, draft => core.postpone(draft, at));
                    next = result.doc;
                    if (result.status === 'updated') write = true;
                }
                return {doc: next, write};
            });
            return {ok: true, changed};
        } catch (error) {
            return {ok: false, error: String(error?.message || error)};
        } finally { redraw(); }
    };

    // Abschnitt fürs Missionsmenü: Überschrift und je Ausflug eine Karte; ohne Ausflug nichts.
    function renderSection() {
        const list = items();
        if (!list.length) return null;
        const section = document.createElement('section');
        section.className = 'companion-trip-section';
        const head = document.createElement('div');
        head.className = 'companion-trip-section-title';
        head.textContent = text(`Geplante Ausflüge (${list.length})`, `Planned trips (${list.length})`);
        const body = document.createElement('div');
        body.className = 'followup-request-list';
        list.forEach(entry => { try { body.appendChild(renderItem(entry)); } catch (_) { /* ein kaputter Eintrag stört die anderen nicht */ } });
        section.append(head, body);
        return section;
    }

    window.gaCompanionTripOffers = {items, renderItem, renderSection};
})();
