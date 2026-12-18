(function() {
    'use strict';

    const CUSTOM_STORAGE_KEY = 'ga_checklists_custom_v1';
    const PROGRESS_STORAGE_KEY = 'ga_checklist_progress_v1';
    const UI_STORAGE_KEY = 'ga_checklist_ui_v1';
    const VISIBLE_STORAGE_KEY = 'ga_checklist_visible_v1';
    const ORDER_STORAGE_KEY = 'ga_checklist_order_v1';
    const COMMUNITY_SUBS_KEY = 'ga_checklist_community_subs_v1';
    const COMMUNITY_META_KEY = 'ga_checklist_community_meta_v1';
    const COMMUNITY_CACHE_KEY = 'ga_checklist_community_cache_v1';
    const COMMUNITY_POLL_LOCK_KEY = 'ga_checklist_community_poll_lock_v1';
    const SHARE_PREFIX = 'GA-CHECKLIST-v1:';
    const MAX_CHAPTERS = 20;
    const MAX_ITEMS = 300;
    const MAX_TEXT_LENGTH = 220;
    const ROUTE_TOOLS_PROXY = 'https://ga-proxy.einherjer.workers.dev';
    const TOOL_CACHE_TTL_MS = 4 * 60 * 1000;
    const WEATHER_METAR_RADIUS_NM = 70;
    const NEAREST_CACHE_TTL_MS = 2 * 60 * 1000;
    const NEAREST_RADIUS_NM = 50;
    const NEAREST_MOVE_REFRESH_NM = 3;
    const PLACE_MAP_MODE_KEY = 'ga_route_tool_place_map_mode';
    const DRAWER_FAVORITES_KEY = 'ga_map_drawer_favorites_v1';
    const DRAWER_FAVORITES_MAX = 4;
    const COMMUNITY_POLL_INTERVAL_MS = 30 * 60 * 1000;
    const COMMUNITY_POLL_TIMER_MS = 60 * 1000;
    const COMMUNITY_POLL_LOCK_TTL_MS = 2 * 60 * 1000;
    const COMMUNITY_TAB_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const TRACKER_CHECKLIST_CAPABILITY = 'checklist.library.v1';

    const BUILTIN_CHECKLISTS = [
        {
            id: 'builtin-vfr-briefing',
            title: 'VFR Briefing',
            source: 'builtin',
            editable: false,
            createdAt: 0,
            updatedAt: 0,
            chapters: [
                { id: 'route', title: 'Route', items: [
                    { id: 'route-start-dest', text: 'Start, Ziel und Ausweichplatz geprüft' },
                    { id: 'route-track', text: 'Kurs, Strecke und ETE plausibel' },
                    { id: 'route-altitude', text: 'Reiseflughöhe, Mindesthöhen und Terrain geprüft' },
                    { id: 'route-airspace', text: 'Lufträume, RMZ/TMZ/CTR und ED-R entlang der Route geprüft' },
                    { id: 'route-frequencies', text: 'Frequenzen und Meldepunkte notiert' }
                ] },
                { id: 'weather', title: 'Wetter', items: [
                    { id: 'weather-metar', text: 'METAR/TAF für Start, Ziel und Alternates geprüft' },
                    { id: 'weather-wind', text: 'Wind, Sicht, Wolkenuntergrenzen und Niederschlag bewertet' },
                    { id: 'weather-gafor', text: 'VFR-Index/GAFOR und Trend entlang der Route geprüft' },
                    { id: 'weather-daylight', text: 'Tageslicht, Sonnenstand und Reserven berücksichtigt' }
                ] },
                { id: 'aircraft', title: 'Aircraft', items: [
                    { id: 'aircraft-fuel', text: 'Fuel, Reserve und Verbrauch gerechnet' },
                    { id: 'aircraft-wb', text: 'Beladung, Schwerpunkt und Performance geprüft' },
                    { id: 'aircraft-docs', text: 'Dokumente, Karten und Flugplan/Briefing bereit' },
                    { id: 'aircraft-emergency', text: 'Notverfahren und kritische Frequenzen im Kopf' }
                ] }
            ]
        },
        {
            id: 'builtin-sep-normal-sim',
            title: 'SEP Normal Procedures (Sim)',
            source: 'builtin',
            editable: false,
            createdAt: 0,
            updatedAt: 0,
            chapters: [
                { id: 'before-start', title: 'Before Start', items: [
                    { id: 'before-parking', text: 'Parking brake set' },
                    { id: 'before-fuel', text: 'Fuel selector and quantity checked' },
                    { id: 'before-mixture', text: 'Mixture rich or as required' },
                    { id: 'before-avionics', text: 'Avionics off, circuit breakers checked' },
                    { id: 'before-brief', text: 'Departure brief complete' }
                ] },
                { id: 'runup', title: 'Run-up', items: [
                    { id: 'runup-brakes', text: 'Brakes hold' },
                    { id: 'runup-engine', text: 'Engine instruments in green' },
                    { id: 'runup-mags', text: 'Magnetos checked' },
                    { id: 'runup-controls', text: 'Flight controls free and correct' },
                    { id: 'runup-trim', text: 'Trim and flaps set for takeoff' }
                ] },
                { id: 'takeoff', title: 'Takeoff', items: [
                    { id: 'takeoff-lights', text: 'Lights and transponder set' },
                    { id: 'takeoff-runway', text: 'Runway, heading and wind confirmed' },
                    { id: 'takeoff-power', text: 'Full power and engine indications checked' },
                    { id: 'takeoff-speed', text: 'Airspeed alive' },
                    { id: 'takeoff-after', text: 'After takeoff climb configuration set' }
                ] },
                { id: 'cruise', title: 'Cruise', items: [
                    { id: 'cruise-power', text: 'Power, mixture and trim set' },
                    { id: 'cruise-nav', text: 'Navigation cross-checked' },
                    { id: 'cruise-fuel', text: 'Fuel and endurance monitored' },
                    { id: 'cruise-weather', text: 'Weather and terrain escape options reviewed' }
                ] }
            ]
        },
        {
            id: 'builtin-arrival-landing',
            title: 'Arrival/Landing Briefing',
            source: 'builtin',
            editable: false,
            createdAt: 0,
            updatedAt: 0,
            chapters: [
                { id: 'arrival', title: 'Arrival', items: [
                    { id: 'arrival-airport', text: 'Airport elevation, runway and circuit direction checked' },
                    { id: 'arrival-frequency', text: 'Frequency and reporting points ready' },
                    { id: 'arrival-weather', text: 'Wind, QNH, visibility and cloud base checked' },
                    { id: 'arrival-noise', text: 'Noise abatement and local restrictions reviewed' }
                ] },
                { id: 'approach', title: 'Approach', items: [
                    { id: 'approach-speed', text: 'Approach speed and flap plan briefed' },
                    { id: 'approach-missed', text: 'Go-around path and safe altitude briefed' },
                    { id: 'approach-traffic', text: 'Traffic scan and radio picture updated' },
                    { id: 'approach-landing', text: 'Landing distance and runway condition acceptable' }
                ] },
                { id: 'after-landing', title: 'After Landing', items: [
                    { id: 'after-runway', text: 'Runway vacated and transponder as required' },
                    { id: 'after-flaps', text: 'Flaps retracted' },
                    { id: 'after-lights', text: 'Lights and avionics set' },
                    { id: 'after-taxi', text: 'Taxi route and parking plan confirmed' }
                ] }
            ]
        }
    ];

    let drawerEl = null;
    let handleEl = null;
    let bodyEl = null;
    let titleEl = null;
    let statusEl = null;
    let customLists = [];
    let progressByChecklist = {};
    let visibilityPrefs = {};
    let checklistOrderPrefs = [];
    let communitySubscriptions = {};
    let communityMeta = [];
    let communityCache = {};
    let kvPullInProgress = false;
    let lastKvPullAt = 0;
    let communityPullInProgress = false;
    let lastCommunityPullAt = 0;
    let trackerPublishTimer = null;
    let trackerLastPublishedHash = '';
    let trackerConnectionToken = '';

    const state = {
        view: 'home',
        selectedId: '',
        activeChapterId: '',
        editorDraft: null,
        editorMode: '',
        statusText: '',
        statusTone: '',
        actionMenuOpen: false,
        nearestMenuKey: '',
        radioAirportMenuKey: '',
        placeInfoAirport: null,
        placeInfoReturn: 'place',
        cargoExpandedItemId: '',
        cargoPayloadRequestedAt: 0,
        cargoPayloadLoading: false,
        missionStoryExpanded: false
    };

    const toolState = {
        weather: { key: '', updatedAt: 0, loading: false, data: null, error: '', controller: null, aiController: null },
        radio: { key: '', updatedAt: 0, loading: false, data: null, error: '', controller: null },
        warnings: { key: '', updatedAt: 0, loading: false, data: null, error: '', controller: null },
        place: { key: '', updatedAt: 0, loading: false, data: null, error: '', controller: null },
        nearest: { key: '', updatedAt: 0, loading: false, data: null, error: '', controller: null, origin: null },
        airportInfo: { key: '', updatedAt: 0, loading: false, data: null, error: '', controller: null }
    };
    const DRAWER_IDLE_MS = 45000;
    let drawerIdleTimer = null;
    let drawerPinned = false;
    let placeRenderKey = '';
    const miniMaps = new Map();
    let expandedPlaceMap = null;
    let expandedPlaceMapEl = null;

    function readJson(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return fallback;
            const parsed = JSON.parse(raw);
            return parsed === null || parsed === undefined ? fallback : parsed;
        } catch (_) {
            return fallback;
        }
    }

    function writeJson(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
            return true;
        } catch (_) {
            return false;
        }
    }

    function clone(value) {
        return JSON.parse(JSON.stringify(value));
    }

    function makeId(prefix) {
        if (window.crypto && typeof window.crypto.randomUUID === 'function') {
            return `${prefix}_${window.crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`;
        }
        return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    }

    function cleanText(value, max = MAX_TEXT_LENGTH) {
        return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
    }

    function safeId(value, prefix) {
        const raw = String(value || '').trim().replace(/[^\w:-]/g, '').slice(0, 96);
        return raw || makeId(prefix);
    }

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function escapeAttr(value) {
        return escapeHtml(value);
    }

    // UI language (i18n-core.js, web only). In the EFB there is no GAI18n: the German text is used.
    function tx(key, german, vars) {
        const i18n = window.GAI18n;
        if (i18n) return i18n.t(key, vars, german);
        return String(german).replace(/\{([a-zA-Z0-9_]+)\}/g, (m, n) => (vars && Object.prototype.hasOwnProperty.call(vars, n) ? String(vars[n]) : m));
    }
    function txPhrase(text) { return window.GAI18n ? window.GAI18n.phrase(text) : text; }
    function uiLang() { return window.GAI18n ? window.GAI18n.getLanguage() : 'de'; }

    // Built-in lists in the UI language. Ids (and with them the ticks) stay the same.
    let localizedBuiltinCache = { lang: 'de', lists: null };
    function localizedBuiltins() {
        const lang = uiLang();
        if (lang === 'de') return BUILTIN_CHECKLISTS;
        if (localizedBuiltinCache.lang === lang && localizedBuiltinCache.lists) return localizedBuiltinCache.lists;
        const lists = BUILTIN_CHECKLISTS.map(list => ({
            ...list,
            title: tx(`cl.builtin.${list.id}.title`, list.title),
            chapters: list.chapters.map(chapter => ({
                ...chapter,
                title: tx(`cl.builtin.${list.id}.${chapter.id}`, chapter.title),
                items: chapter.items.map(item => ({ ...item, text: tx(`cl.builtin.${item.id}`, item.text) }))
            }))
        }));
        localizedBuiltinCache = { lang, lists };
        return lists;
    }

    function itemCount(checklist) {
        return (checklist?.chapters || []).reduce((sum, chapter) => sum + (chapter.items || []).length, 0);
    }

    function sourceLabel(checklist) {
        if (checklist?.source === 'tracker') return 'Tracker';
        if (checklist?.source === 'builtin') return tx('cl.source.builtin', 'Standard');
        if (checklist?.source === 'community') return 'Community';
        return checklist?.published ? tx('cl.source.ownPublished', 'Eigene Liste · Veröffentlicht') : tx('cl.source.own', 'Eigene Liste');
    }

    function normalizeChapter(chapter, index, preserveIds) {
        const rawItems = Array.isArray(chapter?.items) ? chapter.items : [];
        const items = [];
        for (const item of rawItems) {
            if (items.length >= MAX_ITEMS) break;
            const text = cleanText(item?.text);
            if (!text) continue;
            items.push({ id: preserveIds ? safeId(item?.id, 'item') : makeId('item'), text });
        }
        return {
            id: preserveIds ? safeId(chapter?.id, 'chap') : makeId('chap'),
            title: cleanText(chapter?.title, 64) || `Kapitel ${index + 1}`,
            items
        };
    }

    function sanitizeChecklist(input, options = {}) {
        const preserveIds = options.preserveIds !== false;
        const now = Date.now();
        const chapters = [];
        let total = 0;
        const rawChapters = Array.isArray(input?.chapters) ? input.chapters : [];
        for (let i = 0; i < rawChapters.length && chapters.length < MAX_CHAPTERS; i += 1) {
            const chapter = normalizeChapter(rawChapters[i], chapters.length, preserveIds);
            const room = MAX_ITEMS - total;
            if (room <= 0) break;
            chapter.items = chapter.items.slice(0, room);
            if (!chapter.items.length) continue;
            total += chapter.items.length;
            chapters.push(chapter);
        }
        return {
            id: options.id || (preserveIds ? safeId(input?.id, 'custom') : makeId('custom')),
            title: cleanText(input?.title, 96) || 'Checkliste',
            source: options.source || input?.source || 'custom',
            editable: options.editable !== undefined ? !!options.editable : input?.editable !== false,
            createdAt: Number(input?.createdAt || now),
            updatedAt: Number(input?.updatedAt || now),
            published: !!input?.published,
            communityId: input?.communityId ? safeId(input.communityId, 'community') : '',
            communityUpdatedAt: Number(input?.communityUpdatedAt || 0),
            chapters
        };
    }

    function sanitizeCustomList(input) {
        const sanitized = sanitizeChecklist(input, {
            id: safeId(input?.id, 'custom'),
            source: 'custom',
            editable: true,
            preserveIds: true
        });
        if (sanitized.published && !sanitized.communityId) sanitized.communityId = sanitized.id;
        return sanitized.chapters.length ? sanitized : null;
    }

    function sanitizeCommunityMeta(input) {
        if (!input || typeof input !== 'object') return null;
        const id = safeId(input.id, 'community');
        const title = cleanText(input.title, 96);
        if (!id || !title) return null;
        return {
            id,
            title,
            updatedAt: Number(input.updatedAt || 0),
            version: Number(input.version || 1),
            chapterCount: Math.max(0, Number(input.chapterCount || 0)),
            itemCount: Math.max(0, Number(input.itemCount || 0))
        };
    }

    function communityChecklistFromRecord(record) {
        const meta = sanitizeCommunityMeta(record);
        if (!meta) return null;
        const sanitized = sanitizeChecklist(record, {
            id: `community:${meta.id}`,
            source: 'community',
            editable: false,
            preserveIds: true
        });
        if (!sanitized.chapters.length) return null;
        sanitized.communityId = meta.id;
        sanitized.updatedAt = meta.updatedAt || sanitized.updatedAt;
        sanitized.communityUpdatedAt = meta.updatedAt || sanitized.updatedAt;
        sanitized.published = true;
        return sanitized;
    }

    function customCommunityIds() {
        return new Set(customLists.filter(c => c.published).map(c => c.communityId || c.id));
    }

    function subscribedCommunityLists() {
        const ownIds = customCommunityIds();
        return Object.keys(communitySubscriptions)
            .filter(id => communitySubscriptions[id] && !ownIds.has(id))
            .map(id => communityCache[id])
            .filter(Boolean)
            .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
    }

    function baseChecklists() {
        return [
            ...localizedBuiltins(),
            ...(window.gaChecklistHost?.checklists?.() || []).filter(c => !customLists.some(own => own.id === c.id)),
            ...customLists.slice().sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0)),
            ...subscribedCommunityLists()
        ];
    }

    function orderedChecklistIds(list = baseChecklists()) {
        const ids = list.map(checklist => checklist.id);
        const valid = new Set(ids);
        const ordered = checklistOrderPrefs.filter(id => valid.has(id));
        ids.forEach(id => {
            if (!ordered.includes(id)) ordered.push(id);
        });
        return ordered;
    }

    function sortChecklistsByPreference(list) {
        const order = orderedChecklistIds(list);
        const rank = new Map(order.map((id, index) => [id, index]));
        return list.slice().sort((a, b) => (rank.get(a.id) ?? 9999) - (rank.get(b.id) ?? 9999));
    }

    function allChecklists() {
        return sortChecklistsByPreference(baseChecklists());
    }

    function visibleChecklists() {
        return allChecklists().filter(isChecklistVisible);
    }

    function getChecklist(id) {
        return allChecklists().find(checklist => checklist.id === id) || null;
    }

    function isChecklistVisible(checklist) {
        if (!checklist) return false;
        if (checklist.source === 'community') return !!communitySubscriptions[checklist.communityId];
        if (Object.prototype.hasOwnProperty.call(visibilityPrefs, checklist.id)) return !!visibilityPrefs[checklist.id];
        return true;
    }

    function setChecklistVisible(id, visible) {
        visibilityPrefs[id] = !!visible;
        writeJson(VISIBLE_STORAGE_KEY, visibilityPrefs);
        saveChecklistOrder();
    }

    function saveChecklistOrder() {
        const ids = orderedChecklistIds();
        checklistOrderPrefs = ids;
        writeJson(ORDER_STORAGE_KEY, checklistOrderPrefs);
    }

    function moveChecklistOrder(id, dir) {
        const ids = orderedChecklistIds();
        const index = ids.indexOf(id);
        const next = index + dir;
        if (index < 0 || next < 0 || next >= ids.length) return false;
        const [item] = ids.splice(index, 1);
        ids.splice(next, 0, item);
        checklistOrderPrefs = ids;
        writeJson(ORDER_STORAGE_KEY, checklistOrderPrefs);
        return true;
    }

    function loadStateFromStorage() {
        const rawCustom = readJson(CUSTOM_STORAGE_KEY, []);
        customLists = Array.isArray(rawCustom) ? rawCustom.map(sanitizeCustomList).filter(Boolean) : [];
        progressByChecklist = readJson(PROGRESS_STORAGE_KEY, {});
        if (!progressByChecklist || typeof progressByChecklist !== 'object') progressByChecklist = {};
        visibilityPrefs = readJson(VISIBLE_STORAGE_KEY, {});
        if (!visibilityPrefs || typeof visibilityPrefs !== 'object') visibilityPrefs = {};
        const rawOrder = readJson(ORDER_STORAGE_KEY, []);
        checklistOrderPrefs = Array.isArray(rawOrder) ? rawOrder.map(id => String(id || '')).filter(Boolean) : [];
        communitySubscriptions = readJson(COMMUNITY_SUBS_KEY, {});
        if (!communitySubscriptions || typeof communitySubscriptions !== 'object') communitySubscriptions = {};
        const rawMeta = readJson(COMMUNITY_META_KEY, []);
        communityMeta = Array.isArray(rawMeta) ? rawMeta.map(sanitizeCommunityMeta).filter(Boolean) : [];
        const rawCache = readJson(COMMUNITY_CACHE_KEY, {});
        communityCache = {};
        if (rawCache && typeof rawCache === 'object') {
            Object.keys(rawCache).forEach(id => {
                const checklist = communityChecklistFromRecord(rawCache[id]);
                if (checklist) communityCache[id] = checklist;
            });
        }
        const savedUi = readJson(UI_STORAGE_KEY, {});
        state.selectedId = savedUi.selectedId || '';
        state.activeChapterId = savedUi.activeChapterId || '';
    }

    function saveCustomLists() {
        writeJson(CUSTOM_STORAGE_KEY, customLists);
        scheduleCustomChecklistsForTracker();
    }

    function trackerCustomChecklistSnapshot() {
        const checklists = customLists.map(checklist => ({
            id: checklist.id,
            title: checklist.title,
            updatedAt: Number(checklist.updatedAt || 0),
            chapters: (checklist.chapters || []).map(chapter => ({
                id: chapter.id,
                title: chapter.title,
                items: (chapter.items || []).map(item => ({ id: item.id, text: item.text }))
            }))
        }));
        return {
            revision: checklists.reduce((latest, checklist) => Math.max(latest, Number(checklist.updatedAt || 0)), 0),
            updatedAt: Date.now(),
            checklists
        };
    }

    function publishCustomChecklistsToTracker() {
        const capabilities = Array.isArray(window.liveTrackerCapabilities) ? window.liveTrackerCapabilities : [];
        if (!capabilities.includes(TRACKER_CHECKLIST_CAPABILITY) || typeof window.sendTrackerCommand !== 'function') return false;
        const library = trackerCustomChecklistSnapshot();
        const contentHash = JSON.stringify(library.checklists);
        if (contentHash === trackerLastPublishedHash) return true;
        const commandId = window.sendTrackerCommand({
            type: 'efb_checklist_library.store',
            library
        });
        if (!commandId) return false;
        trackerLastPublishedHash = contentHash;
        return true;
    }

    function scheduleCustomChecklistsForTracker(delayMs = 180) {
        if (trackerPublishTimer) clearTimeout(trackerPublishTimer);
        trackerPublishTimer = setTimeout(() => {
            trackerPublishTimer = null;
            publishCustomChecklistsToTracker();
        }, Math.max(0, Number(delayMs) || 0));
    }

    window.gaGetCustomChecklistTrackerSnapshot = trackerCustomChecklistSnapshot;

    function saveProgress() {
        writeJson(PROGRESS_STORAGE_KEY, progressByChecklist);
    }

    function saveCommunityState() {
        writeJson(COMMUNITY_SUBS_KEY, communitySubscriptions);
        writeJson(COMMUNITY_META_KEY, communityMeta);
        const rawCache = {};
        Object.keys(communityCache).forEach(id => {
            const checklist = communityCache[id];
            if (!checklist) return;
            rawCache[id] = {
                id: checklist.communityId || id,
                title: checklist.title,
                updatedAt: checklist.communityUpdatedAt || checklist.updatedAt || Date.now(),
                version: checklist.version || 1,
                chapters: checklist.chapters
            };
        });
        writeJson(COMMUNITY_CACHE_KEY, rawCache);
    }

    function persistUiState() {
        writeJson(UI_STORAGE_KEY, {
            selectedId: state.selectedId,
            activeChapterId: state.activeChapterId
        });
    }

    function setStatus(text, tone = '') {
        state.statusText = text || '';
        state.statusTone = tone || '';
        renderStatus();
    }

    function renderStatus() {
        if (!statusEl) return;
        statusEl.className = `map-side-drawer-status${state.statusTone ? ` is-${state.statusTone}` : ''}`;
        // Callers pass German sentences; the web translates exact matches (i18n/en-phrases.js).
        statusEl.textContent = txPhrase(state.statusText || '');
    }

    function setTitle(text) {
        if (titleEl) titleEl.textContent = txPhrase(text || 'Kartenwerkzeuge');
    }

    function getRoutePoints() {
        try {
            if (typeof routeWaypoints !== 'undefined' && Array.isArray(routeWaypoints)) {
                return routeWaypoints
                    .map(wp => ({
                        lat: Number(wp?.lat),
                        lon: Number(wp?.lng ?? wp?.lon),
                        name: wp?.name || '',
                        icao: wp?.icao || wp?.airportIcao || ''
                    }))
                    .filter(wp => Number.isFinite(wp.lat) && Number.isFinite(wp.lon));
            }
        } catch (_) {}
        return [];
    }

    function getRouteKey() {
        const pts = getRoutePoints();
        if (pts.length < 1) return 'no-route';
        return pts.map(p => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`).join('|');
    }

    function getLiveAircraftPosition(maxAgeMs = 30000) {
        const pos = window.lastLiveGpsPos;
        if (!pos || !Number.isFinite(Number(pos.lat)) || !Number.isFinite(Number(pos.lon))) return null;
        const t = Number(pos.t || 0);
        if (t && Date.now() - t > maxAgeMs) return null;
        return { lat: Number(pos.lat), lon: Number(pos.lon), t };
    }

    function navBetween(lat1, lon1, lat2, lon2) {
        try {
            if (typeof calcNav === 'function') return calcNav(lat1, lon1, lat2, lon2);
        } catch (_) {}
        const r = 3440.065;
        const toRad = d => d * Math.PI / 180;
        const p1 = toRad(lat1), p2 = toRad(lat2);
        const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dLon / 2) ** 2;
        const dist = Math.round(r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
        const y = Math.sin(dLon) * Math.cos(p2);
        const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dLon);
        const brng = Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360);
        return { dist, brng };
    }

    function fmtNm(value) {
        try {
            if (typeof formatNm === 'function') return formatNm(value);
        } catch (_) {}
        const n = Number(value);
        return Number.isFinite(n) ? (Math.round(n * 10) / 10).toFixed(1) : '0.0';
    }

    function compassFromBearing(brng) {
        const dirs = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
        const n = Number(brng);
        if (!Number.isFinite(n)) return '';
        return dirs[Math.round((((n % 360) + 360) % 360) / 45) % 8];
    }

    function routeBounds(points, padNm = 8) {
        const pts = Array.isArray(points) ? points : getRoutePoints();
        if (!pts.length) return null;
        let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
        pts.forEach(p => {
            minLat = Math.min(minLat, p.lat); maxLat = Math.max(maxLat, p.lat);
            minLon = Math.min(minLon, p.lon); maxLon = Math.max(maxLon, p.lon);
        });
        const midLat = (minLat + maxLat) * 0.5;
        const padLat = padNm / 60;
        const padLon = padNm / (60 * Math.max(0.25, Math.cos(midLat * Math.PI / 180)));
        return {
            minLat: Math.max(-89.5, minLat - padLat),
            maxLat: Math.min(89.5, maxLat + padLat),
            minLon: Math.max(-180, minLon - padLon),
            maxLon: Math.min(180, maxLon + padLon)
        };
    }

    function airportFromGlobal(icao) {
        const code = String(icao || '').trim().toUpperCase();
        if (!code || code === 'GPS' || code === 'POI') return null;
        try {
            const apt = (typeof globalAirports !== 'undefined' && globalAirports) ? globalAirports[code] : null;
            if (!apt) return { icao: code, name: code, lat: NaN, lon: NaN };
            return normalizeToolAirport({ ...apt, icao: code });
        } catch (_) {
            return { icao: code, name: code, lat: NaN, lon: NaN };
        }
    }

    function normalizeToolAirport(input) {
        if (!input) return null;
        const coords = input.geometry?.coordinates;
        const lat = Number(input.lat ?? input.latitude ?? (Array.isArray(coords) ? coords[1] : NaN));
        const lon = Number(input.lon ?? input.lng ?? input.longitude ?? (Array.isArray(coords) ? coords[0] : NaN));
        const icao = String(input.icao || input.icaoCode || input.ident || input.code || input.designator || '').trim().toUpperCase();
        const elevRaw = input.elevation;
        const elev = typeof elevRaw === 'object' && elevRaw
            ? (elevRaw.unit === 1 ? Number(elevRaw.value) : Math.round(Number(elevRaw.value) * 3.28084))
            : elevRaw == null ? NaN : Number(elevRaw);
        return {
            icao,
            name: input.name || input.n || input.title || icao || 'Flugplatz',
            lat,
            lon,
            elevation: Number.isFinite(elev) ? elev : null,
            country: input.country || input.iso_country || input.cc || '',
            // Display-only source details from the existing airport response.
            runways: Array.isArray(input.runways) ? input.runways : [],
            frequencies: Array.isArray(input.frequencies) ? input.frequencies : []
        };
    }

    function getCurrentAirport(kind) {
        const isDest = kind === 'dest';
        let icao = '';
        try {
            const rawIcao = isDest ? currentDestICAO : currentStartICAO;
            icao = rawIcao == null ? '' : String(rawIcao).trim().toUpperCase();
            if (icao === 'UNDEFINED' || icao === 'NULL') icao = '';
        } catch (_) {}
        const route = getRoutePoints();
        const wp = isDest ? route[route.length - 1] : route[0];
        const fromDb = airportFromGlobal(icao);
        if (fromDb && Number.isFinite(fromDb.lat) && Number.isFinite(fromDb.lon)) return fromDb;
        let name = '';
        try {
            const rawName = isDest ? currentDName : currentSName;
            name = rawName == null ? '' : String(rawName).trim();
            if (/^(undefined|null)$/i.test(name)) name = '';
        } catch (_) {}
        return {
            icao: icao || '',
            name: name || wp?.name || icao || (isDest ? 'Ziel' : 'Start'),
            lat: Number(wp?.lat),
            lon: Number(wp?.lon),
            elevation: fromDb?.elevation ?? null,
            country: fromDb?.country || ''
        };
    }

    function getFreqLines(icao) {
        const code = String(icao || '').trim().toUpperCase();
        if (!code) return [];
        try {
            const cached = (typeof freqCache !== 'undefined' && freqCache) ? freqCache[code] : null;
            if (Array.isArray(cached)) {
                return cached
                    .filter(f => f && (f.value || typeof f === 'string'))
                    .map(f => typeof f === 'string' ? { label: 'Freq', value: f } : { label: f.label || f.name || 'Freq', value: f.value });
            }
        } catch (_) {}
        return [];
    }

    function radioAirportNeedsFrequencyLoad(icao) {
        const code = String(icao || '').trim().toUpperCase();
        if (!code) return false;
        if (!getFreqLines(code).length) return true;
        const cached = typeof freqCache !== 'undefined' && freqCache ? freqCache[code] : null;
        // Persisted legacy labels lost ATIS source type. Re-read the source;
        // INFO frequencies must never be guessed into ATIS by their number.
        return Array.isArray(cached) && cached.some(f => f && f.label === 'Information' && f.labelVersion !== 2);
    }

    async function loadRadioAirportFrequencies(icao, type = null) {
        const code = String(icao || '').trim().toUpperCase();
        const previous = typeof freqCache !== 'undefined' && Array.isArray(freqCache[code]) ? freqCache[code].slice() : null;
        try { await fetchAirportFreq(code, null, type); } catch (_) {}
        // A failed label refresh must not erase usable saved radio frequencies.
        if (previous?.length && !getFreqLines(code).length) freqCache[code] = previous;
    }

    function getRunwayText(icao) {
        const code = String(icao || '').trim().toUpperCase();
        if (!code) return '';
        try {
            const raw = (typeof runwayCache !== 'undefined' && runwayCache) ? runwayCache[code] : '';
            return String(raw || '').replace(/<br\s*\/?>/ig, '\n');
        } catch (_) {
            return '';
        }
    }

    function parseRunwayRows(text) {
        return String(text || '')
            .split(/\s*(?:\n|\|)\s*/)
            .map(line => line.trim())
            .filter(Boolean)
            .slice(0, 6)
            .map(line => {
                const parts = line.split(/\s+[–-]\s+/);
                return {
                    ident: parts[0] || line,
                    detail: parts.slice(1).join(' – ') || ''
                };
            });
    }

    function getAipUrlForAirport(apt) {
        if (!apt?.icao || apt.icao === 'GPS' || apt.icao === 'POI') return '';
        try {
            if (typeof getAipPopupUrl === 'function') return getAipPopupUrl(apt.icao, apt.country || '');
        } catch (_) {}
        return '';
    }

    function abortToolRequest(name) {
        const entry = toolState[name];
        if (entry?.controller) {
            try { entry.controller.abort(); } catch (_) {}
        }
        if (entry) {
            entry.controller = null;
            entry.aiController?.abort();
            if (entry.aiController) entry.aiController = null;
            if (entry.data?.ai?.loading) entry.data.ai.loading = false;
        }
    }

    function abortOtherToolRequests(activeName) {
        Object.keys(toolState).forEach(name => {
            if (name !== activeName) abortToolRequest(name);
        });
    }

    function isCacheFresh(entry, key, ttl = TOOL_CACHE_TTL_MS) {
        return !!(entry && entry.key === key && entry.data && Date.now() - entry.updatedAt < ttl);
    }

    async function fetchJson(url, signal) {
        const request = window.gaChecklistHost?.fetch || fetch;
        const res = await request(url, { signal, cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
    }

    function resetDrawerIdleTimer() {
        clearTimeout(drawerIdleTimer);
        drawerIdleTimer = null;
        if (!isDrawerOpen() || drawerPinned) return;
        drawerIdleTimer = setTimeout(() => {
            // Do not remove a form while the pilot is entering data.
            if (drawerEl.contains(document.activeElement) && document.activeElement.matches('input, textarea, select, [contenteditable="true"]')) {
                resetDrawerIdleTimer();
                return;
            }
            setDrawerOpen(false);
        }, DRAWER_IDLE_MS);
    }

    function syncDrawerPin() {
        const pin = document.getElementById('mapSideDrawerPin');
        if (!pin) return;
        pin.setAttribute('aria-pressed', String(drawerPinned));
        pin.classList.toggle('is-active', drawerPinned);
        pin.title = drawerPinned ? tx('cl.drawer.pinned', 'Menü bleibt offen') : tx('cl.drawer.pin', 'Menü offen halten');
    }

    // Favourite menus: up to four extra tabs at the map edge below the main menu tab.
    const DRAWER_FAVORITE_TOOLS = {
        checklists: { icon: '✅', key: 'cl.drawer.fav.checklists', label: 'Checklist' },
        mission: { icon: '🎯', key: 'cl.drawer.fav.mission', label: 'Mission' },
        weather: { icon: '🌦️', key: 'cl.tool.weather', label: 'Wetter' },
        radio: { icon: '📻', key: 'cl.drawer.fav.radio', label: 'Radio' },
        warnings: { icon: '⚠️', key: 'cl.tool.warnings', label: 'Warnungen' },
        place: { icon: '🛬', key: 'cl.tool.place', label: 'Platz' },
        nearest: { icon: '📍', key: 'cl.drawer.fav.nearest', label: 'Nearest' },
        cargo: { icon: 'LDG', key: 'cl.tool.cargo', label: 'Ladung', text: true }
    };
    const CHECKLIST_VIEWS = new Set(['list', 'viewer', 'editor', 'manager', 'import']);

    function readDrawerFavorites() {
        const raw = readJson(DRAWER_FAVORITES_KEY, []);
        const list = Array.isArray(raw) ? raw : [];
        const out = [];
        list.forEach(id => {
            if (DRAWER_FAVORITE_TOOLS[id] && out.indexOf(id) < 0 && out.length < DRAWER_FAVORITES_MAX) out.push(id);
        });
        return out;
    }

    function favoriteIdForView(view) {
        if (CHECKLIST_VIEWS.has(view)) return 'checklists';
        return DRAWER_FAVORITE_TOOLS[view] ? view : '';
    }

    function toggleDrawerFavorite(id) {
        if (!DRAWER_FAVORITE_TOOLS[id]) return;
        const list = readDrawerFavorites();
        const index = list.indexOf(id);
        if (index >= 0) {
            list.splice(index, 1);
        } else if (list.length >= DRAWER_FAVORITES_MAX) {
            setStatus(tx('cl.drawer.favLimit', 'Maximal 4 Favoriten – erst einen anderen Stern lösen.'), 'warn');
            return;
        } else {
            list.push(id);
        }
        writeJson(DRAWER_FAVORITES_KEY, list);
        syncDrawerFavorites();
        // Web: personal profile sync (field mapDrawerFavorites in sync.js).
        if (!window.gaChecklistHost && typeof window.triggerCloudSave === 'function') {
            try { window.triggerCloudSave(); } catch (_) {}
        }
    }

    window.GAMapDrawerFavorites = {
        list: () => readDrawerFavorites(),
        forSync: () => {
            const list = readDrawerFavorites();
            return list.length ? list : null;
        },
        // Cloud data replaces the local choice without echoing a save.
        replace: (list, source) => {
            const next = [];
            (Array.isArray(list) ? list : []).forEach(id => {
                if (DRAWER_FAVORITE_TOOLS[id] && next.indexOf(id) < 0 && next.length < DRAWER_FAVORITES_MAX) next.push(id);
            });
            if (JSON.stringify(next) === JSON.stringify(readDrawerFavorites())) return false;
            writeJson(DRAWER_FAVORITES_KEY, next);
            syncDrawerFavorites();
            return true;
        }
    };
    window.addEventListener('storage', event => {
        if (event.key === DRAWER_FAVORITES_KEY) syncDrawerFavorites();
    });

    function syncDrawerFavorites() {
        const favorites = readDrawerFavorites();
        const currentId = favoriteIdForView(state.view);
        const open = isDrawerOpen();
        const star = document.getElementById('mapSideDrawerFav');
        if (star) {
            const active = !!currentId && favorites.indexOf(currentId) >= 0;
            star.hidden = !currentId;
            const icon = star.querySelector('svg');
            if (icon) icon.setAttribute('fill', active ? 'currentColor' : 'none');
            star.classList.toggle('is-active', active);
            star.setAttribute('aria-pressed', String(active));
            const label = active
                ? tx('cl.drawer.favRemove', 'Favorit vom Kartenrand entfernen')
                : tx('cl.drawer.favAdd', 'Als Favorit an den Kartenrand');
            star.title = label;
            star.setAttribute('aria-label', label);
        }
        const tabs = document.getElementById('mapSideDrawerTabs');
        if (!tabs) return;
        tabs.querySelectorAll('.map-side-drawer-fav-tab').forEach(el => {
            if (favorites.indexOf(el.dataset.favTool) < 0) el.remove();
        });
        favorites.forEach(id => {
            const tool = DRAWER_FAVORITE_TOOLS[id];
            let tab = tabs.querySelector(`.map-side-drawer-fav-tab[data-fav-tool="${id}"]`);
            if (!tab) {
                tab = document.createElement('button');
                tab.type = 'button';
                tab.className = 'map-side-drawer-handle map-side-drawer-fav-tab';
                tab.dataset.favTool = id;
                tab.innerHTML = `<span class="map-side-drawer-tab-icon${tool.text ? ' is-text' : ''}" aria-hidden="true"></span><span class="map-side-drawer-tab-label"></span>`;
            }
            tabs.appendChild(tab); // keeps the stored order below the main tab
            const label = tx(tool.key, tool.label);
            tab.querySelector('.map-side-drawer-tab-icon').textContent = tool.icon;
            tab.querySelector('.map-side-drawer-tab-label').textContent = label;
            tab.title = label;
            tab.setAttribute('aria-label', label);
            const isCurrent = open && currentId === id;
            tab.classList.toggle('is-current', isCurrent);
            tab.setAttribute('aria-pressed', String(isCurrent));
        });
        tabs.classList.toggle('has-favorites', favorites.length > 0);
        positionDrawerTabs();
    }

    // The drawer reaches below the visible map (profile panel), so centre the tab
    // stack on the visible map and let it shrink to that height.
    function positionDrawerTabs() {
        const tabs = document.getElementById('mapSideDrawerTabs');
        const mapEl = document.getElementById('map');
        if (!tabs || !drawerEl || !mapEl) return;
        const drawerRect = drawerEl.getBoundingClientRect();
        const mapRect = mapEl.getBoundingClientRect();
        const top = Math.max(drawerRect.top, mapRect.top);
        const bottom = Math.min(drawerRect.bottom, mapRect.bottom);
        if (!(bottom - top > 120)) {
            tabs.style.top = '';
            tabs.style.maxHeight = '';
            return;
        }
        const logical = value => window.GAEfbUiScale ? window.GAEfbUiScale.delta(value) : value;
        tabs.style.top = `${Math.round(logical((top + bottom) / 2 - drawerRect.top))}px`;
        tabs.style.maxHeight = `${Math.round(logical(bottom - top) - 16)}px`;
    }

    function openDrawerFavorite(id) {
        if (!DRAWER_FAVORITE_TOOLS[id]) return;
        if (isDrawerOpen() && favoriteIdForView(state.view) === id) {
            setDrawerOpen(false);
            return;
        }
        window.gaChecklistOpen(id);
    }

    function setDrawerOpen(open) {
        if (!drawerEl) return;
        if (!open) closeExpandedPlaceMap();
        // Reopening the drawer on the list counts as opening the list again.
        if (!open) lastRenderedView = '';
        if (!isDrawerOpen() || !open) drawerPinned = false;
        drawerEl.classList.toggle('is-open', !!open);
        syncDrawerPin();
        syncDrawerFavorites();
        resetDrawerIdleTimer();
        if (open && typeof window.gaBringMapOverlayToFront === 'function') {
            window.gaBringMapOverlayToFront(drawerEl);
        }
        if (handleEl) handleEl.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    function isDrawerOpen() {
        return !!(drawerEl && drawerEl.classList.contains('is-open'));
    }

    function isCommunityUiActive() {
        return isDrawerOpen() && (state.view === 'list' || state.view === 'manager' || state.view === 'home');
    }

    function isNetworkSleeping(label) {
        return typeof window.gaShouldPauseNetwork === 'function' && window.gaShouldPauseNetwork(label);
    }

    function acquireCommunityPollLock(force = false) {
        const now = Date.now();
        try {
            const current = JSON.parse(localStorage.getItem(COMMUNITY_POLL_LOCK_KEY) || 'null');
            const owner = current && typeof current.owner === 'string' ? current.owner : '';
            const expiresAt = Number(current && current.expiresAt || 0);
            const lockedByOther = owner && owner !== COMMUNITY_TAB_ID && expiresAt > now;
            if (lockedByOther && !force) return false;
            if (lockedByOther && force && !document.hasFocus()) return false;
            localStorage.setItem(COMMUNITY_POLL_LOCK_KEY, JSON.stringify({
                owner: COMMUNITY_TAB_ID,
                expiresAt: now + COMMUNITY_POLL_LOCK_TTL_MS,
                updatedAt: now
            }));
            return true;
        } catch (_) {
            return true;
        }
    }

    var lastRenderedView = ''; // var: setDrawerOpen may run before this line
    function render() {
        if (!bodyEl) return;
        bodyEl.classList.toggle('is-route-weather-loading', state.view === 'weather' && !!toolState.weather.loading);
        if (state.view === 'list' && lastRenderedView !== 'list') refreshHostChecklists('open');
        lastRenderedView = state.view;
        if (window.gaChecklistHost?.supportsTool?.(state.view) === false) {
            setTitle(state.view === 'weather' ? 'Wetter' : 'Kartenwerkzeuge');
            bodyEl.innerHTML = toolTopline(state.view) + renderToolEmpty(tx('cl.efb.notAvailable', 'Diese Funktion ist im EFB noch nicht verfügbar. Niederschlagsradar ist im Layer-Menü wählbar.'));
            return;
        }
        if (state.view !== 'place' && state.view !== 'airport-info') {
            destroyPlaceMiniMaps();
            placeRenderKey = '';
        }
        if (state.view === 'home') renderHome();
        else if (state.view === 'list') renderList();
        else if (state.view === 'manager') renderManager();
        else if (state.view === 'viewer') renderViewer();
        else if (state.view === 'editor') renderEditor();
        else if (state.view === 'import') renderImport();
        else if (state.view === 'weather') renderWeatherTool();
        else if (state.view === 'radio') renderRadioTool();
        else if (state.view === 'warnings') renderWarningsTool();
        else if (state.view === 'place') renderPlaceTool();
        else if (state.view === 'nearest') renderNearestTool();
        else if (state.view === 'airport-info') renderAirportInfoTool();
        else if (state.view === 'cargo') renderCargoTool();
        else if (state.view === 'mission') renderMissionView();
        else renderHome();
        if (state.view === 'mission' && window.gaChecklistHost?.flightPlanActions) {
            bodyEl.insertAdjacentHTML('beforeend', window.gaChecklistHost.flightPlanActions());
        }
        renderStatus();
        if (window.gaChecklistHost?.supportsAction) {
            bodyEl.querySelectorAll('[data-action]').forEach(button => {
                if (window.gaChecklistHost.supportsAction(button.dataset.action) !== false) return;
                button.disabled = true;
                button.title = tx('cl.efb.actionNotAvailable', 'Diese Aktion ist im EFB noch nicht verfügbar.');
            });
        }
        syncDrawerFavorites();
    }

    function renderHome() {
        setTitle('Kartenwerkzeuge');
        const count = visibleChecklists().length;
        const live = getLiveAircraftPosition();
        const route = getRoutePoints();
        bodyEl.innerHTML = `
            <div class="checklist-tool-grid">
                <button class="checklist-tool-tile" type="button" data-action="open-list">
                    <span class="checklist-tool-icon" aria-hidden="true">✅</span>
                    <span>
                        <span class="checklist-tool-name">Checklist</span>
                        <span class="checklist-tool-count">${tx('cl.home.listCount', '{count} sichtbar · {community} Community', { count, community: communityMeta.length })}</span>
                    </span>
                    <span class="checklist-tool-arrow" aria-hidden="true">›</span>
                </button>
                <button class="checklist-tool-tile mission-tool-home-tile" type="button" data-action="open-tool" data-tool="mission">
                    <span class="checklist-tool-icon" aria-hidden="true">🎯</span>
                    <span>
                        <span class="checklist-tool-name">Mission</span>
                        <span class="checklist-tool-count">${escapeHtml(missionHomeSummary())}</span>
                    </span>
                    <span class="checklist-tool-arrow" aria-hidden="true">›</span>
                </button>
                <button class="checklist-tool-tile compact" type="button" data-action="open-tool" data-tool="weather">
                    <span class="checklist-tool-icon" aria-hidden="true">🌦️</span>
                    <span>
                        <span class="checklist-tool-name">${tx('cl.tool.weather', 'Wetter')}</span>
                        <span class="checklist-tool-count">${route.length >= 2 ? tx('cl.home.weatherRoute', 'Übersicht • Route') : (live ? tx('cl.home.weatherFree', 'Hier und voraus') : tx('cl.home.weatherNoRoute', 'Route planen für Enroute-Wetter'))}</span>
                    </span>
                    <span class="checklist-tool-arrow" aria-hidden="true">›</span>
                </button>
                <button class="checklist-tool-tile compact" type="button" data-action="open-tool" data-tool="radio">
                    <span class="checklist-tool-icon" aria-hidden="true">📻</span>
                    <span>
                        <span class="checklist-tool-name">Radio</span>
                        <span class="checklist-tool-count">${route.length >= 2 ? tx('cl.home.radioRoute', 'Start · Enroute · Ziel') : (live ? tx('cl.home.radioFree', 'Umgebung · Plätze · FIS') : tx('cl.home.radioNoRoute', 'Frequenzen nach Route'))}</span>
                    </span>
                    <span class="checklist-tool-arrow" aria-hidden="true">›</span>
                </button>
                <button class="checklist-tool-tile compact" type="button" data-action="open-tool" data-tool="warnings">
                    <span class="checklist-tool-icon" aria-hidden="true">⚠️</span>
                    <span>
                        <span class="checklist-tool-name">${tx('cl.tool.warnings', 'Warnungen')}</span>
                        <span class="checklist-tool-count">${route.length >= 2 ? tx('cl.home.warningsRoute', '{count} · Lufträume', { count: getProblemAirspaces().length || 'Route' }) : (live ? tx('cl.home.warningsFree', 'Lufträume voraus') : tx('cl.home.warningsNoRoute', 'Route planen für Lufträume'))}</span>
                    </span>
                    <span class="checklist-tool-arrow" aria-hidden="true">›</span>
                </button>
                <button class="checklist-tool-tile compact" type="button" data-action="open-tool" data-tool="place">
                    <span class="checklist-tool-icon" aria-hidden="true">🛬</span>
                    <span>
                        <span class="checklist-tool-name">${tx('cl.tool.place', 'Platz')}</span>
                        <span class="checklist-tool-count">${tx('cl.home.placeSub', 'Start und Ziel · AIP Links')}</span>
                    </span>
                    <span class="checklist-tool-arrow" aria-hidden="true">›</span>
                </button>
                <button class="checklist-tool-tile compact" type="button" data-action="open-tool" data-tool="nearest">
                    <span class="checklist-tool-icon" aria-hidden="true">📍</span>
                    <span>
                        <span class="checklist-tool-name">Nearest</span>
                        <span class="checklist-tool-count">${live ? tx('cl.home.nearestLive', '50 NM um Flugzeug') : tx('cl.home.nearestNoLive', 'braucht Live-Position')}</span>
                    </span>
                    <span class="checklist-tool-arrow" aria-hidden="true">›</span>
                </button>
                <button class="checklist-tool-tile compact" type="button" data-action="open-tool" data-tool="cargo">
                    <span class="checklist-tool-icon is-text" aria-hidden="true">LDG</span>
                    <span>
                        <span class="checklist-tool-name">${tx('cl.tool.cargo', 'Ladung')}</span>
                        <span class="checklist-tool-count">${cargoHomeSummary()}</span>
                    </span>
                    <span class="checklist-tool-arrow" aria-hidden="true">›</span>
                </button>
            </div>
        `;
    }

    function toolTopline(tool, label = tx('cl.back', 'Zurück')) {
        return `
            <div class="checklist-topline route-tool-topline">
                <button class="checklist-back-btn" type="button" data-action="home">${label}</button>
            </div>
        `;
    }

    function renderToolEmpty(text) {
        return `<div class="route-tool-empty">${escapeHtml(txPhrase(text))}</div>`;
    }

    // Weather values stay German in the data: weatherRiskRank() scans r.wx for METAR-like
    // codes and the Gemini prompt uses the rows. Only the shown text is translated here.
    function wxShow(value) {
        const text = txPhrase(String(value || ''));
        if (uiLang() === 'de') return text;
        return text
            .replace(/0\/8 keine relevanten Wolken/g, '0/8 no relevant clouds')
            .replace(/0\/8 kaum Wolken/g, '0/8 hardly any clouds')
            .replace(/ ca\. /g, ' approx. ');
    }

    function missionText(value, max = 560) {
        const text = String(value || '')
            .replace(/<[^>]*>/g, ' ')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/gi, '&')
            .replace(/\s+/g, ' ')
            .trim();
        return Number.isFinite(max) ? text.slice(0, Math.max(0, max)) : text;
    }

    function missionGlobalData() {
        let md = null;
        try {
            md = (typeof currentMissionData !== 'undefined' && currentMissionData && typeof currentMissionData === 'object')
                ? currentMissionData
                : null;
        } catch (_) {}
        if (!md && window.currentMissionData && typeof window.currentMissionData === 'object') md = window.currentMissionData;
        const contract = (window.activeMissionContract && typeof window.activeMissionContract === 'object')
            ? window.activeMissionContract
            : ((md?.missionContract && typeof md.missionContract === 'object') ? md.missionContract : null);
        const passenger = (window.activePassenger && typeof window.activePassenger === 'object')
            ? window.activePassenger
            : ((md?.passenger && typeof md.passenger === 'object')
                ? md.passenger
                : ((contract?.passenger && typeof contract.passenger === 'object') ? contract.passenger : null));
        let freeflightOnly = false;
        try {
            freeflightOnly = typeof window.missionIsFreeflightOnly === 'function'
                ? !!window.missionIsFreeflightOnly({ currentMissionData: md, activeMissionContract: contract })
                : false;
        } catch (_) {}
        let accepted = false;
        try {
            accepted = typeof window.isAcceptedOrActiveMissionPresent === 'function'
                ? !!window.isAcceptedOrActiveMissionPresent()
                : !!(md && md.sceneAccepted !== false);
        } catch (_) {
            accepted = !!(md && md.sceneAccepted !== false);
        }
        return {
            md,
            contract,
            passenger,
            freeflightOnly,
            accepted,
            exists: !!(md && !freeflightOnly)
        };
    }

    function missionRuntimeText(id, fallback = '') {
        const text = missionText(document.getElementById(id)?.textContent || '', 360);
        return text || fallback;
    }

    function missionPoiProgress() {
        try {
            if (typeof window.paxVoiceGetPoiMissionProgress === 'function') {
                const progress = window.paxVoiceGetPoiMissionProgress();
                return progress && typeof progress === 'object' ? progress : null;
            }
        } catch (_) {}
        return null;
    }

    function missionRuntimePhaseSnapshot() {
        try {
            if (typeof window.missionRuntimeGetPhaseSnapshot === 'function') {
                const snapshot = window.missionRuntimeGetPhaseSnapshot();
                return snapshot && typeof snapshot === 'object' ? snapshot : null;
            }
        } catch (_) {}
        return null;
    }

    // Tracker-run missions: the tracker's values, identical to the EFB.
    function missionTrackerLiveCondition() {
        try {
            if (typeof window.gaTrackerLiveCondition === 'function') {
                const live = window.gaTrackerLiveCondition();
                return live && typeof live === 'object' ? live : null;
            }
        } catch (_) {}
        return null;
    }

    function missionComfortSummary() {
        const live = missionTrackerLiveCondition();
        if (live) return live.comfort && typeof live.comfort === 'object' ? { ...live.comfort } : null;
        try {
            if (typeof window.paxVoiceGetComfortSummary === 'function') {
                const summary = window.paxVoiceGetComfortSummary();
                return summary && typeof summary === 'object' ? summary : null;
            }
        } catch (_) {}
        return null;
    }

    function missionCargoOutcome() {
        let outcome = null;
        try {
            if (typeof window.missionCargoEvaluateOutcome === 'function') {
                const result = window.missionCargoEvaluateOutcome();
                outcome = result && result.status !== 'none' ? result : null;
            }
        } catch (_) {}
        const live = outcome ? missionTrackerLiveCondition() : null;
        if (!live) return outcome;
        const cargoLive = live.cargoLive && typeof live.cargoLive === 'object' ? live.cargoLive : null;
        const conditionPct = live.cargoConditionPct != null && Number.isFinite(Number(live.cargoConditionPct))
            ? Number(live.cargoConditionPct)
            : Math.min(Number(outcome.conditionPct ?? 100), Number(cargoLive?.conditionPct ?? 100));
        const broken = Array.isArray(cargoLive?.requiredBroken) ? cargoLive.requiredBroken : [];
        return { ...outcome, conditionPct,
            damagedRequired: [...new Set([...(outcome.damagedRequired || []), ...broken])] };
    }

    function missionSurveySpec(data) {
        try {
            if (typeof window.missionSurveyPattern?.getActiveSpec === 'function') {
                const spec = window.missionSurveyPattern.getActiveSpec(data.md, data.passenger);
                if (spec && typeof spec === 'object') return spec;
            }
        } catch (_) {}
        return data.md?.surveyPattern || data.contract?.surveyPattern || null;
    }

    function missionPoiChainSpec(data) {
        try {
            if (typeof window.missionPoiChainRuntime?.getActiveSpec === 'function') {
                const spec = window.missionPoiChainRuntime.getActiveSpec(data.md, data.passenger);
                if (spec && typeof spec === 'object') return spec;
            }
        } catch (_) {}
        return data.md?.poiChain || data.contract?.poiChain || null;
    }

    function missionTaskDomain(data) {
        return String(
            data.passenger?.taskDomain
            || data.contract?.taskDomain
            || data.md?.taskDomain
            || ''
        ).trim().toLowerCase();
    }

    function missionDomainLabel(domain = '') {
        const labels = {
            inspection_infra: 'Infrastruktur-Inspektion',
            infra_chain_recon: 'Infrastruktur-Kette',
            mapping_survey: 'Mapping / Survey',
            search_and_rescue: 'Suche und Rettung',
            fire_watch: 'Feuerbeobachtung',
            training: 'Training',
            club_training_basic: 'Basistraining',
            club_training_advanced: 'Aufbautraining',
            sightseeing_tour: 'Sightseeing',
            news_coverage: 'Reportage',
            science_bio: 'Umweltbeobachtung',
            science_geo: 'Geländebeobachtung',
            cargo_fragile: 'Sensible Fracht',
            medical_transfer: 'Medizintransfer',
            animal_transport: 'Tiertransport',
            charter: 'Charter',
            club_utility: 'Vereinsflug'
        };
        return labels[domain] || missionText(domain.replace(/_/g, ' '), 80) || 'Flugauftrag';
    }

    function missionLiveState() {
        const fd = window.lastLiveFlightData || {};
        const pos = getLiveAircraftPosition(45000);
        const mslFt = Number(fd.mslFt ?? fd.altFt ?? pos?.altFt);
        const aglFt = Number(fd.aglFt);
        const gsKts = Number(fd.gsKts ?? fd.gs ?? pos?.gs);
        const onGround = typeof fd.onGround === 'boolean'
            ? fd.onGround
            : (Number.isFinite(aglFt) && Number.isFinite(gsKts) ? aglFt < 80 && gsKts < 30 : null);
        return {
            pos,
            mslFt: Number.isFinite(mslFt) ? Math.round(mslFt) : null,
            aglFt: Number.isFinite(aglFt) ? Math.round(aglFt) : null,
            gsKts: Number.isFinite(gsKts) ? Math.round(gsKts) : null,
            onGround,
            trackerLive: !!(pos && (window.liveTrackerConnected || window.simModeActive))
        };
    }

    function missionTargetNav(data, live) {
        const lat = Number(
            data.md?.targetLat
            ?? data.md?.bush?.targetRef?.lat
            ?? data.contract?.bush?.targetRef?.lat
        );
        const lon = Number(
            data.md?.targetLon
            ?? data.md?.targetLng
            ?? data.md?.bush?.targetRef?.lon
            ?? data.contract?.bush?.targetRef?.lon
        );
        if (!live.pos || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
        const nav = navBetween(live.pos.lat, live.pos.lon, lat, lon);
        return Number.isFinite(Number(nav?.dist)) ? nav : null;
    }

    function missionTargetName(data) {
        return missionText(
            data.md?.targetName
            || data.md?.poiName
            || data.md?.bush?.targetRef?.name
            || data.contract?.bush?.targetRef?.name
            || data.md?.dest
            || 'Missionsziel',
            120
        );
    }

    function missionFormatDuration(sec) {
        const value = Math.max(0, Math.round(Number(sec) || 0));
        const min = Math.floor(value / 60);
        const rest = value % 60;
        return `${min}:${String(rest).padStart(2, '0')}`;
    }

    function missionClampPct(value) {
        return Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
    }

    function missionProgressRow(label, value, detail, tone = '') {
        const pct = missionClampPct(value);
        return `
            <div class="mission-control-progress-row">
                <div class="mission-control-progress-head">
                    <span>${escapeHtml(label)}</span>
                    <b>${escapeHtml(detail)}</b>
                </div>
                <div class="mission-control-progress-track is-${escapeAttr(tone || (pct >= 100 ? 'good' : 'active'))}">
                    <span style="width:${pct}%"></span>
                </div>
            </div>
        `;
    }

    function missionWorkProgressRows(runtimeSnapshot, progress, cargoOutcome) {
        const rows = [];
        const runtimeMetrics = Array.isArray(runtimeSnapshot?.workProgress)
            ? runtimeSnapshot.workProgress
            : [];
        runtimeMetrics.forEach(metric => {
            const tone = metric.satisfied ? 'good' : (progress?.aborted ? 'danger' : '');
            if (metric.kind === 'count') {
                const activeText = Number(metric.activePct || 0) > 0 && Number(metric.completed || 0) < Number(metric.total || 0)
                    ? ` · aktueller Abschnitt ${Math.round(Number(metric.activePct))}%`
                    : '';
                rows.push(missionProgressRow(
                    metric.label,
                    metric.percent,
                    `${Math.round(Number(metric.completed || 0))} von ${Math.round(Number(metric.total || 0))} erfolgreich${activeText}`,
                    tone
                ));
            } else if (metric.kind === 'duration') {
                rows.push(missionProgressRow(
                    metric.label,
                    metric.percent,
                    `${missionFormatDuration(metric.completedSec)} / ${missionFormatDuration(metric.requiredSec)}${metric.satisfied ? ' · erfüllt' : ''}`,
                    tone
                ));
            } else if (metric.kind === 'distance') {
                rows.push(missionProgressRow(
                    metric.label,
                    metric.percent,
                    `${Number(metric.completedNm || 0).toFixed(1)} / ${Number(metric.requiredNm || 0).toFixed(1)} NM${metric.satisfied ? ' · erfüllt' : ''}`,
                    tone
                ));
            }
        });
        if (cargoOutcome?.requiredTotal > 0) {
            const cargoHasHardFailure = (cargoOutcome.droppedRequired || []).length > 0 || (cargoOutcome.damagedRequired || []).length > 0;
            rows.push(missionProgressRow(
                'Pflichtmanifest',
                (Number(cargoOutcome.requiredLoaded || 0) / Number(cargoOutcome.requiredTotal || 1)) * 100,
                `${cargoOutcome.requiredLoaded || 0}/${cargoOutcome.requiredTotal} an Bord`,
                cargoHasHardFailure ? 'danger' : ''
            ));
        }
        if (!rows.length && runtimeSnapshot?.flags?.taskSatisfied) {
            rows.push(missionProgressRow('Arbeitsauftrag', 100, 'erfolgreich abgeschlossen', 'good'));
        }
        return rows;
    }

    function missionWorkProgressData(runtimeSnapshot, progress, cargoOutcome) {
        const rows = [];
        const runtimeMetrics = Array.isArray(runtimeSnapshot?.workProgress)
            ? runtimeSnapshot.workProgress
            : [];
        runtimeMetrics.forEach(metric => {
            const tone = metric.satisfied ? 'good' : (progress?.aborted ? 'danger' : '');
            if (metric.kind === 'count') {
                const activeText = Number(metric.activePct || 0) > 0 && Number(metric.completed || 0) < Number(metric.total || 0)
                    ? ` · aktueller Abschnitt ${Math.round(Number(metric.activePct))}%`
                    : '';
                rows.push({ label: metric.label, percent: metric.percent, detail: `${Math.round(Number(metric.completed || 0))} von ${Math.round(Number(metric.total || 0))} erfolgreich${activeText}`, tone });
            } else if (metric.kind === 'duration') {
                rows.push({ label: metric.label, percent: metric.percent, detail: `${missionFormatDuration(metric.completedSec)} / ${missionFormatDuration(metric.requiredSec)}${metric.satisfied ? ' · erfüllt' : ''}`, tone });
            } else if (metric.kind === 'distance') {
                rows.push({ label: metric.label, percent: metric.percent, detail: `${Number(metric.completedNm || 0).toFixed(1)} / ${Number(metric.requiredNm || 0).toFixed(1)} NM${metric.satisfied ? ' · erfüllt' : ''}`, tone });
            }
        });
        if (cargoOutcome?.requiredTotal > 0) {
            const cargoHasHardFailure = (cargoOutcome.droppedRequired || []).length > 0 || (cargoOutcome.damagedRequired || []).length > 0;
            rows.push({
                label: 'Pflichtmanifest',
                percent: (Number(cargoOutcome.requiredLoaded || 0) / Number(cargoOutcome.requiredTotal || 1)) * 100,
                detail: `${cargoOutcome.requiredLoaded || 0}/${cargoOutcome.requiredTotal} an Bord`,
                tone: cargoHasHardFailure ? 'danger' : ''
            });
        }
        if (!rows.length && runtimeSnapshot?.flags?.taskSatisfied) {
            rows.push({ label: 'Arbeitsauftrag', percent: 100, detail: 'erfolgreich abgeschlossen', tone: 'good' });
        }
        return rows;
    }

    function missionCurrentTask(data, active, progress, live) {
        const runtimeNext = missionRuntimeText('missionRuntimeNextStep');
        if (runtimeNext) return runtimeNext.replace(/^Nächster Schritt:\s*/i, '');
        if (!data.accepted) return 'Mission im Briefing annehmen';
        if (!active) return 'Mission vorbereiten und starten';
        if (progress?.aborted) return 'Sicher landen und Mission mit Abweichung abschließen';
        if (progress?.satisfied) return 'Zum vorgesehenen Landeplatz zurückkehren und landen';
        if (progress?.surveyPattern?.startedAt) return 'Offenen Mapping-Sektor im Höhenband sauber abfliegen';
        if (progress?.poiChain?.startedAt) return 'Nächsten markierten Inspektionspunkt anfliegen';
        if (progress?.hasSignal && window.paxVoiceGetDebugState?.().poiInRadius) return 'Arbeitsprofil im Zielgebiet halten';
        const target = missionTargetName(data);
        if (live.onGround === true) return `Startfreigabe herstellen und nach ${target} abfliegen`;
        return `${target} anfliegen`;
    }

    function missionPhaseModel(runtimeSnapshot, active) {
        if (runtimeSnapshot && Array.isArray(runtimeSnapshot.stages) && runtimeSnapshot.stages.length) {
            return {
                stages: runtimeSnapshot.stages.map(stage => String(stage?.label || stage?.id || 'Phase')),
                current: Math.max(0, Math.min(
                    runtimeSnapshot.stages.length - 1,
                    Number(runtimeSnapshot.currentIndex || 0)
                ))
            };
        }
        return {
            stages: ['Vorbereitung', 'Reiseflug', 'Ankunft', 'Abschluss'],
            current: active ? 1 : 0
        };
    }

    function missionRequirementRows(data, runtimeSnapshot, progress, surveySpec, chainSpec, live, targetNav, cargoOutcome) {
        const rows = [];
        const target = missionTargetName(data);
        const domain = missionTaskDomain(data);
        const start = missionText(data.md?.start || '', 12);
        const dest = missionText(data.md?.dest || '', 12);
        const isPoi = !!(data.md?.isPOI || data.md?.poiName || data.md?.poiPresentation);
        const requiresReturn = runtimeSnapshot
            ? !!runtimeSnapshot.requiresReturnHome
            : !!(data.md?.bush?.requiresReturnHome || data.contract?.bush?.requiresReturnHome);
        const altitude = Math.max(0, Number(surveySpec?.targetAltFt || data.passenger?.targetAltFt || 0));
        const altitudeTolerance = Math.max(0, Number(surveySpec?.altitudeToleranceFt || 0));
        const radius = Math.max(0, Number(data.passenger?.targetRadiusNm || 0));
        const dwellMin = Math.max(0, Number(data.passenger?.targetDwellMin || 0));
        const add = (label, value, state = '') => rows.push({ label, value, state });
        add('Auftrag', `${missionDomainLabel(domain)} · ${target}`);
        if (start || dest) {
            const routeLabels = isPoi
                ? [start, target, requiresReturn ? start : '']
                : [start, dest || target, requiresReturn && start !== (dest || target) ? start : ''];
            add('Route', routeLabels.filter(Boolean).join(' → '));
        }
        if (radius > 0) {
            const within = Number.isFinite(Number(targetNav?.dist)) && Number(targetNav.dist) <= radius;
            add('Arbeitsbereich', `Radius ${radius.toFixed(1)} NM${Number.isFinite(Number(targetNav?.dist)) ? ` · aktuell ${Number(targetNav.dist).toFixed(1)} NM` : ''}`, within ? 'good' : '');
        }
        if (altitude > 0) {
            const deviation = live.mslFt !== null ? live.mslFt - altitude : null;
            const within = deviation !== null && (altitudeTolerance > 0 ? Math.abs(deviation) <= altitudeTolerance : Math.abs(deviation) <= 150);
            const band = altitudeTolerance > 0 ? ` ±${Math.round(altitudeTolerance)} ft` : '';
            add('Arbeitshöhe', `${Math.round(altitude)} ft MSL${band}${deviation !== null ? ` · ${Math.abs(deviation) <= 50 ? 'im Soll' : `${Math.abs(Math.round(deviation))} ft ${deviation > 0 ? 'zu hoch' : 'zu niedrig'}`}` : ''}`, within ? 'good' : (deviation !== null ? 'warn' : ''));
        }
        if (dwellMin > 0 && !surveySpec && !chainSpec) add('Verweilzeit', `${dwellMin} Min. laut Briefing${progress?.dwellSec ? ` · ${missionFormatDuration(progress.dwellSec)} erfasst` : ''}`);
        if (surveySpec) {
            const surveyLabel = String(surveySpec.type || '').toLowerCase() === 'orbit'
                ? `${Math.max(1, Number(surveySpec.orbit?.requiredTurns || 3))} vollständige Orbits`
                : `${Array.isArray(surveySpec.scan?.lines) ? surveySpec.scan.lines.length : Math.max(1, Number(surveySpec.scan?.lineCount || 1))} Mapping-Linien`;
            add('Aufnahmemuster', surveyLabel, progress?.surveyPattern?.satisfied ? 'good' : '');
        }
        if (chainSpec) {
            const total = Array.isArray(chainSpec.points) ? chainSpec.points.filter(point => point?.required !== false).length : 0;
            if (total) add('Inspektionskette', `${total} Pflichtpunkte`, progress?.poiChain?.satisfied ? 'good' : '');
        }
        if (cargoOutcome?.requiredTotal > 0) {
            const cargoHasHardFailure = (cargoOutcome.droppedRequired || []).length > 0 || (cargoOutcome.damagedRequired || []).length > 0;
            const cargoState = cargoHasHardFailure
                ? 'danger'
                : (Number(cargoOutcome.requiredLoaded || 0) < Number(cargoOutcome.requiredTotal || 0) ? 'warn' : 'good');
            add('Pflichtladung', `${cargoOutcome.requiredLoaded || 0}/${cargoOutcome.requiredTotal} an Bord · Zustand ${cargoOutcome.conditionPct ?? 100}%`, cargoState);
        }
        const temporal = data.md?.missionTemporalContext || data.md?.followUpProspect?.temporalContext || data.passenger?.missionTemporalContext;
        const stayText = missionText(temporal?.stayText || '', 100);
        if (stayText) add('Zeitkontext', stayText);
        return rows;
    }

    function missionFeedbackItems(data, progress, comfort, cargoOutcome, live, targetNav, surveySpec, active) {
        const items = [];
        const altitude = Math.max(0, Number(surveySpec?.targetAltFt || data.passenger?.targetAltFt || 0));
        const tolerance = Math.max(150, Number(surveySpec?.altitudeToleranceFt || 300));
        const radius = Math.max(0, Number(data.passenger?.targetRadiusNm || 0));
        const inWorkArea = radius > 0 && Number.isFinite(Number(targetNav?.dist)) && Number(targetNav.dist) <= radius;
        if (progress?.aborted) items.push({ tone: 'danger', text: 'Der Arbeitsauftrag wurde als fehlgeschlagen markiert. Sicher landen; das Debriefing erklärt die Abweichung.' });
        if (inWorkArea && altitude > 0 && live.mslFt !== null && Math.abs(live.mslFt - altitude) > tolerance) {
            const diff = live.mslFt - altitude;
            items.push({ tone: 'warn', text: `Die Arbeitshöhe passt noch nicht: ${Math.abs(Math.round(diff))} ft ${diff > 0 ? 'zu hoch' : 'zu niedrig'}. In dieser Lage zählt die Arbeitszeit nicht zuverlässig weiter.` });
        }
        if (Number(progress?.attempts || 0) > 0) {
            items.push({ tone: 'warn', text: `${Math.round(Number(progress.attempts))} Missionshinweis${Number(progress.attempts) === 1 ? '' : 'e'} wurden bereits ausgelöst. Profil jetzt stabilisieren.` });
        }
        const cargoProblems = [
            ...(cargoOutcome?.droppedRequired || []),
            ...(cargoOutcome?.damagedRequired || [])
        ].filter(Boolean);
        if (cargoProblems.length) items.push({ tone: 'danger', text: `Pflichtladung kritisch: ${cargoProblems.join(', ')}.` });
        else if ((cargoOutcome?.missingRequired || []).length) {
            const missing = (cargoOutcome.missingRequired || []).filter(Boolean);
            items.push({
                tone: active ? 'danger' : 'warn',
                text: `${active ? 'Pflichtladung fehlt an Bord' : 'Vor dem Start noch laden'}: ${missing.join(', ')}.`
            });
        }
        else if (cargoOutcome && Number(cargoOutcome.conditionPct) < 75) items.push({ tone: 'warn', text: `Die Ladung hat Belastung abbekommen und liegt nur noch bei ${Math.round(Number(cargoOutcome.conditionPct))}%. Ruhiger weiterfliegen.` });
        if (comfort && Number(comfort.pilotSevere || 0) > 0) {
            items.push({ tone: 'danger', text: `${comfort.pilotSevere} harte${Number(comfort.pilotSevere) === 1 ? 's' : ''} Flugereignis${Number(comfort.pilotSevere) === 1 ? '' : 'se'} hat den Pax-Komfort deutlich belastet.` });
        } else if (comfort && Number(comfort.pilotEvents || 0) > 0) {
            items.push({ tone: 'warn', text: `Der Passagier hat ${comfort.pilotEvents} auffällige Flugbewegung${Number(comfort.pilotEvents) === 1 ? '' : 'en'} registriert. Ruhige Kurven und Sinkraten helfen.` });
        }
        if (comfort && Number(comfort.weatherEvents || 0) > 0) {
            items.push({ tone: 'info', text: `Das Wetter war spürbar (${comfort.weatherEvents} Ereignis${Number(comfort.weatherEvents) === 1 ? '' : 'se'}), wird aber nicht als Pilotenfehler gewertet.` });
        }
        if (!items.length) items.push({ tone: 'good', text: 'Der Auftrag läuft sauber. Keine kritische Abweichung erkannt.' });
        return items.slice(0, 4);
    }

    function missionHomeSummary() {
        if (window.gaChecklistHost?.missionSummary) return window.gaChecklistHost.missionSummary();
        const data = missionGlobalData();
        let trips = 0;
        try { trips = window.gaCompanionTripOffers?.items?.().length || 0; } catch (_) { trips = 0; }
        if (!data.exists) return trips ? tx('cl.mission.tripsWaiting', 'Keine aktive Mission · {count} Ausflug geplant', { count: trips }) : 'Keine aktive Mission';
        const runtimeSnapshot = missionRuntimePhaseSnapshot();
        const active = runtimeSnapshot
            ? !!runtimeSnapshot.active
            : (typeof window.missionRuntimeIsActive === 'function' && window.missionRuntimeIsActive());
        const next = missionRuntimeText('missionRuntimeNextStep');
        if (next) return next.replace(/^Nächster Schritt:\s*/i, '').slice(0, 88);
        if (!data.accepted) return 'Entwurf · im Briefing annehmen';
        return active ? `${missionDomainLabel(missionTaskDomain(data))} läuft` : 'Mission liegt bereit';
    }

    // Mission Control plus geplante Ausflüge mit dem Freiflug-Passagier (companion-trip-offers.js, nur Web;
    // Feldtest v732: raus aus dem schwebenden Banner der Missionsanfragen).
    function renderMissionView() {
        renderMissionTool();
        let section = null;
        try { section = window.gaCompanionTripOffers && window.gaCompanionTripOffers.renderSection ? window.gaCompanionTripOffers.renderSection() : null; } catch (_) { section = null; }
        if (section) bodyEl.appendChild(section);
    }

    function renderMissionTool() {
        setTitle('Mission Control');
        const data = missionGlobalData();
        if (window.gaChecklistHost?.missionView && window.GAMissionControlUiCore) {
            const view = window.gaChecklistHost.missionView();
            if (view) {
                bodyEl.innerHTML = toolTopline('mission') + window.GAMissionControlUiCore.render(view, {
                    storyExpanded: state.missionStoryExpanded, control: window.gaTrackerExecutionControl,
                    interrupted: window.gaTrackerMissionInterrupted?.() === true,
                    interruption: window.gaTrackerInterruptionModel?.() || null,
                    intentPending: window.gaMissionControlIntentPending === true,
                    intentStatus: window.gaMissionControlIntentStatus?.text || '', intentTone: window.gaMissionControlIntentStatus?.tone || ''
                });
                return;
            }
        }
        if (!data.exists) {
            bodyEl.innerHTML = `
                ${toolTopline('mission')}
                <div class="mission-control-empty">
                    <span aria-hidden="true">🎯</span>
                    <b>Keine aktive Mission</b>
                    <p>Nach dem Annehmen eines Auftrags erscheinen hier Aufgabe, Bedingungen, Live-Fortschritt, Pax-Stimmung und Ladungszustand.</p>
                </div>
            `;
            return;
        }
        const sharedView = typeof window.gaGetEfbMissionViewSnapshot === 'function'
            ? window.gaGetEfbMissionViewSnapshot()
            : null;
        if (sharedView
            && window.gaTrackerExecutionControl?.executionAuthority === 'tracker'
            && typeof window.GAMissionControlUiCore?.render === 'function') {
            bodyEl.innerHTML = `${toolTopline('mission')}${window.GAMissionControlUiCore.render(sharedView, {
                storyExpanded: state.missionStoryExpanded,
                control: window.gaTrackerExecutionControl || null,
                interrupted: window.gaTrackerMissionInterrupted?.() === true,
                    interruption: window.gaTrackerInterruptionModel?.() || null,
                intentPending: window.gaMissionControlIntentPending === true,
                intentStatus: window.gaMissionControlIntentStatus?.text || '',
                intentTone: window.gaMissionControlIntentStatus?.tone || ''
            })}`;
            return;
        }
        const runtimeSnapshot = missionRuntimePhaseSnapshot();
        const active = runtimeSnapshot
            ? !!runtimeSnapshot.active
            : (typeof window.missionRuntimeIsActive === 'function' && window.missionRuntimeIsActive());
        const progress = missionPoiProgress();
        const comfort = missionComfortSummary();
        const cargoOutcome = missionCargoOutcome();
        const live = missionLiveState();
        const targetNav = missionTargetNav(data, live);
        const surveySpec = missionSurveySpec(data);
        const chainSpec = missionPoiChainSpec(data);
        const title = missionText(data.md?.missionTitle || data.md?.mission || data.md?.title || 'Aktive Mission', 150);
        const story = missionText(data.md?.missionStory || data.md?.story || data.md?.s || data.contract?.summary || '', Infinity);
        const runtimeStatus = missionRuntimeText('missionRuntimeStatus', active ? 'Mission aktiv' : (data.accepted ? 'Mission liegt bereit' : 'Missionsentwurf'));
        const runtimeDetail = missionRuntimeText('missionRuntimeDetail', data.accepted ? 'Missionsdaten geladen.' : 'Mission muss noch angenommen werden.');
        const storyText = story || runtimeDetail;
        const storyExpandable = storyText.length > 160;
        const currentTask = runtimeSnapshot?.nextStep || missionCurrentTask(data, active, progress, live);
        const phase = missionPhaseModel(runtimeSnapshot, active);
        const progressRows = missionWorkProgressRows(runtimeSnapshot, progress, cargoOutcome);
        const requirements = missionRequirementRows(data, runtimeSnapshot, progress, surveySpec, chainSpec, live, targetNav, cargoOutcome);
        const feedback = missionFeedbackItems(data, progress, comfort, cargoOutcome, live, targetNav, surveySpec, active);
        const cargoHasHardFailure = (cargoOutcome?.droppedRequired || []).length > 0 || (cargoOutcome?.damagedRequired || []).length > 0;
        const taskTone = progress?.aborted || (active && cargoHasHardFailure) ? 'danger' : (progress?.satisfied ? 'good' : 'active');
        const targetLine = Number.isFinite(Number(targetNav?.dist))
            ? `${Number(targetNav.dist).toFixed(1)} NM · ${String(Math.round(Number(targetNav.brng) || 0)).padStart(3, '0')}°`
            : (live.trackerLive ? 'Zielposition offen' : 'Tracker wartet');
        const altitudeLine = live.mslFt !== null ? `${live.mslFt.toLocaleString('de-DE')} ft MSL` : 'Keine Live-Höhe';
        const comfortScore = comfort ? missionClampPct(comfort.comfortScore) : null;
        const comfortTone = comfortScore === null ? 'muted' : (comfortScore >= 72 ? 'good' : (comfortScore >= 55 ? 'warn' : 'danger'));
        const cargoCondition = cargoOutcome ? missionClampPct(cargoOutcome.conditionPct ?? 100) : null;
        const cargoTone = cargoCondition === null
            ? 'muted'
            : (cargoHasHardFailure || cargoCondition <= 35
                ? 'danger'
                : (Number(cargoOutcome?.requiredLoaded || 0) < Number(cargoOutcome?.requiredTotal || 0) || cargoCondition < 75 ? 'warn' : 'good'));
        const phaseHtml = phase.stages.map((label, index) => `
            <div class="mission-control-phase ${index < phase.current ? 'is-done' : ''} ${index === phase.current ? 'is-current' : ''}">
                <span>${index < phase.current ? '✓' : (index + 1)}</span>
                <b>${escapeHtml(label)}</b>
            </div>
        `).join('');
        const requirementHtml = requirements.map(row => `
            <div class="mission-control-requirement is-${escapeAttr(row.state || 'neutral')}">
                <span>${escapeHtml(row.label)}</span>
                <b>${escapeHtml(row.value)}</b>
            </div>
        `).join('');
        const feedbackHtml = feedback.map(item => `
            <div class="mission-control-feedback is-${escapeAttr(item.tone)}">
                <span aria-hidden="true">${item.tone === 'danger' ? '!' : (item.tone === 'warn' ? '△' : (item.tone === 'good' ? '✓' : 'i'))}</span>
                <p>${escapeHtml(item.text)}</p>
            </div>
        `).join('');
        bodyEl.innerHTML = `
            ${toolTopline('mission')}
            <section class="mission-control-hero is-${escapeAttr(taskTone)}">
                <div class="mission-control-hero-top">
                    <span class="mission-control-live ${live.trackerLive ? 'is-live' : ''}">${live.trackerLive ? '● LIVE' : '○ STANDBY'}</span>
                    <span>${escapeHtml(runtimeStatus)}</span>
                </div>
                <h3>${escapeHtml(title)}</h3>
                <div class="mission-control-story ${storyExpandable ? (state.missionStoryExpanded ? 'is-expanded' : 'is-collapsed') : 'is-static'}">
                    <p id="missionControlStory">${escapeHtml(storyText)}</p>
                    ${storyExpandable ? `
                        <button class="mission-control-story-toggle" type="button" data-action="toggle-mission-story" aria-controls="missionControlStory" aria-expanded="${state.missionStoryExpanded ? 'true' : 'false'}">
                            <span>${state.missionStoryExpanded ? 'Missionstext einklappen' : 'Gesamten Missionstext lesen'}</span>
                            <b aria-hidden="true">${state.missionStoryExpanded ? '⌃' : '⌄'}</b>
                        </button>
                    ` : ''}
                </div>
            </section>
            <section class="mission-control-order is-${escapeAttr(taskTone)}">
                <div class="mission-control-section-kicker">AKTUELLER AUFTRAG</div>
                <div class="mission-control-order-text">${escapeHtml(currentTask)}</div>
                <div class="mission-control-order-detail">${escapeHtml(runtimeDetail)}</div>
            </section>
            <section class="mission-control-card">
                <div class="mission-control-section-kicker">MISSIONSVERLAUF</div>
                <div class="mission-control-phase-rail">${phaseHtml}</div>
            </section>
            <div class="mission-control-metrics">
                <div class="mission-control-metric">
                    <span>ZIEL</span>
                    <b>${escapeHtml(targetLine)}</b>
                    <small>${escapeHtml(missionTargetName(data))}</small>
                </div>
                <div class="mission-control-metric">
                    <span>FLUGHÖHE</span>
                    <b>${escapeHtml(altitudeLine)}</b>
                    <small>${live.aglFt !== null ? `${live.aglFt.toLocaleString('de-DE')} ft AGL` : (live.gsKts !== null ? `${live.gsKts} kt GS` : 'Live-Daten offen')}</small>
                </div>
            </div>
            ${progressRows.length ? `
                <section class="mission-control-card">
                    <div class="mission-control-section-kicker">LIVE-FORTSCHRITT</div>
                    ${progressRows.join('')}
                </section>
            ` : ''}
            <section class="mission-control-card">
                <div class="mission-control-section-kicker">BEDINGUNGEN</div>
                <div class="mission-control-requirements">${requirementHtml}</div>
            </section>
            <div class="mission-control-condition-grid">
                <section class="mission-control-condition is-${escapeAttr(comfortTone)}">
                    <span>PAX-STIMMUNG</span>
                    <strong>${comfortScore === null ? '—' : `${comfortScore}%`}</strong>
                    <b>${escapeHtml(comfort?.mood || (data.passenger ? 'Noch ohne Wertung' : 'Kein Pax an Bord'))}</b>
                    <small>${comfort ? `${comfort.pilotEvents || 0} Pilot · ${comfort.weatherEvents || 0} Wetter` : (data.passenger?.role || 'Unbegleiteter Auftrag')}</small>
                </section>
                <section class="mission-control-condition is-${escapeAttr(cargoTone)}">
                    <span>LADUNGSZUSTAND</span>
                    <strong>${cargoCondition === null ? '—' : `${cargoCondition}%`}</strong>
                    <b>${cargoOutcome ? (cargoHasHardFailure ? 'kritisch' : (Number(cargoOutcome.requiredLoaded || 0) < Number(cargoOutcome.requiredTotal || 0) ? 'noch offen' : 'gesichert')) : 'Keine Ladung'}</b>
                    <small>${cargoOutcome ? `${cargoOutcome.loadedWeightLbs || 0}/${cargoOutcome.totalWeightLbs || 0} lbs erfasst` : cargoHomeSummary()}</small>
                </section>
            </div>
            <section class="mission-control-card">
                <div class="mission-control-section-kicker">LAGEBERICHT</div>
                <div class="mission-control-feedback-list">${feedbackHtml}</div>
            </section>
            <div class="mission-control-updated">Stand ${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · aktualisiert sich automatisch</div>
        `;
    }

    window.gaGetEfbMissionViewSnapshot = function() {
        const data = missionGlobalData();
        if (!data.exists) return null;
        const runtimeSnapshot = missionRuntimePhaseSnapshot();
        const active = runtimeSnapshot
            ? !!runtimeSnapshot.active
            : (typeof window.missionRuntimeIsActive === 'function' && window.missionRuntimeIsActive());
        const progress = missionPoiProgress();
        const comfort = missionComfortSummary();
        const cargoOutcome = missionCargoOutcome();
        const live = missionLiveState();
        const targetNav = missionTargetNav(data, live);
        const surveySpec = missionSurveySpec(data);
        const chainSpec = missionPoiChainSpec(data);
        const title = missionText(data.md?.missionTitle || data.md?.mission || data.md?.title || 'Aktive Mission', 150);
        const story = missionText(data.md?.missionStory || data.md?.story || data.md?.s || data.contract?.summary || '', Infinity);
        const runtimeStatus = missionRuntimeText('missionRuntimeStatus', active ? 'Mission aktiv' : (data.accepted ? 'Mission liegt bereit' : 'Missionsentwurf'));
        const runtimeDetail = missionRuntimeText('missionRuntimeDetail', data.accepted ? 'Missionsdaten geladen.' : 'Mission muss noch angenommen werden.');
        const currentTask = runtimeSnapshot?.nextStep || missionCurrentTask(data, active, progress, live);
        const phase = missionPhaseModel(runtimeSnapshot, active);
        const requirements = missionRequirementRows(data, runtimeSnapshot, progress, surveySpec, chainSpec, live, targetNav, cargoOutcome);
        const feedback = missionFeedbackItems(data, progress, comfort, cargoOutcome, live, targetNav, surveySpec, active);
        const cargoHasHardFailure = (cargoOutcome?.droppedRequired || []).length > 0 || (cargoOutcome?.damagedRequired || []).length > 0;
        const taskTone = progress?.aborted || (active && cargoHasHardFailure) ? 'danger' : (progress?.satisfied ? 'good' : 'active');
        const comfortScore = comfort ? missionClampPct(comfort.comfortScore) : null;
        const comfortTone = comfortScore === null ? 'muted' : (comfortScore >= 72 ? 'good' : (comfortScore >= 55 ? 'warn' : 'danger'));
        const cargoCondition = cargoOutcome ? missionClampPct(cargoOutcome.conditionPct ?? 100) : null;
        const cargoTone = cargoCondition === null
            ? 'muted'
            : (cargoHasHardFailure || cargoCondition <= 35
                ? 'danger'
                : (Number(cargoOutcome?.requiredLoaded || 0) < Number(cargoOutcome?.requiredTotal || 0) || cargoCondition < 75 ? 'warn' : 'good'));
        const domain = missionTaskDomain(data);
        const route = [missionText(data.md?.start || '', 12), missionText(data.md?.dest || '', 12)].filter(Boolean).join(' -> ');
        return {
            schema: 'ga.efb-mission-view.v1',
            version: 1,
            capturedAt: Date.now(),
            title,
            story,
            status: runtimeStatus,
            detail: runtimeDetail,
            currentTask,
            taskTone,
            active,
            domain,
            domainLabel: missionDomainLabel(domain),
            phase: { current: phase.current, stages: phase.stages.map((label, index) => ({ id: `phase-${index + 1}`, label })) },
            target: {
                name: missionTargetName(data),
                distanceNm: Number.isFinite(Number(targetNav?.dist)) ? Number(targetNav.dist) : null,
                bearingDeg: Number.isFinite(Number(targetNav?.brng)) ? Number(targetNav.brng) : null,
                route
            },
            flight: live,
            progress: missionWorkProgressData(runtimeSnapshot, progress, cargoOutcome),
            requirements,
            feedback,
            comfort: {
                available: !!comfort,
                score: comfortScore,
                tone: comfortTone,
                state: comfort?.mood || (data.passenger ? 'Noch ohne Wertung' : 'Kein Pax an Bord'),
                detail: comfort ? `${comfort.pilotEvents || 0} Pilot · ${comfort.weatherEvents || 0} Wetter` : (data.passenger?.role || 'Unbegleiteter Auftrag')
            },
            cargo: {
                available: !!cargoOutcome,
                conditionPct: cargoCondition,
                tone: cargoTone,
                state: cargoOutcome ? (cargoHasHardFailure ? 'kritisch' : (Number(cargoOutcome.requiredLoaded || 0) < Number(cargoOutcome.requiredTotal || 0) ? 'noch offen' : 'gesichert')) : 'Keine Ladung',
                detail: cargoOutcome ? `${cargoOutcome.loadedWeightLbs || 0}/${cargoOutcome.totalWeightLbs || 0} lbs erfasst` : cargoHomeSummary(),
                requiredLoaded: Number(cargoOutcome?.requiredLoaded || 0),
                requiredTotal: Number(cargoOutcome?.requiredTotal || 0)
            }
        };
    };

    function cargoManifestSnapshot() {
        try {
            if (typeof window.missionCargoGetManifestSnapshot === 'function') return window.missionCargoGetManifestSnapshot();
        } catch (_) {}
        try {
            const md = (typeof currentMissionData !== 'undefined' && currentMissionData) ? currentMissionData : null;
            return md?.cargoManifest || window.activeMissionContract?.cargoManifest || null;
        } catch (_) {
            return null;
        }
    }

    function cargoItems() {
        const manifest = cargoManifestSnapshot();
        return Array.isArray(manifest?.items) ? manifest.items : [];
    }

    function cargoHomeSummary() {
        const items = cargoItems();
        if (!items.length) return 'Keine aktive Missionsladung';
        const loaded = items.filter(item => item.status === 'loaded').length;
        const open = items.filter(item => item.status === 'pending').length;
        const dropped = items.filter(item => item.status === 'dropped').length;
        return `${loaded} geladen · ${open} offen${dropped ? ` · ${dropped} abgeworfen` : ''}`;
    }

    function cargoPayloadSnapshot() {
        const snap = window.aircraftPayloadStatus?.snapshot;
        if (snap && typeof snap === 'object') return snap;
        const fd = window.lastLiveFlightData || {};
        if (!fd || typeof fd !== 'object') return null;
        if (!Number.isFinite(Number(fd.totalWeightLbs)) && !Number.isFinite(Number(fd.payloadWeightLbs)) && !Number.isFinite(Number(fd.fuelWeightLbs))) return null;
        return {
            totalWeightLbs: Number(fd.totalWeightLbs),
            emptyWeightLbs: Number(fd.emptyWeightLbs),
            payloadWeightLbs: Number(fd.payloadWeightLbs),
            fuelWeightLbs: Number(fd.fuelWeightLbs),
            payloadStationCount: Number(fd.payloadStationCount),
            stations: []
        };
    }

    function cargoPayloadRequest(force = false) {
        if (state.cargoPayloadLoading) return 'busy';
        if (typeof window.trackerPayloadGet !== 'function') return 'unsupported';
        if (!window.liveTrackerConnected) return 'tracker_offline';
        if (window.simModeActive) return 'sim_mode';
        const fd = window.lastLiveFlightData || {};
        if (Number(fd?.simRunning) === 0) return 'sim_offline';
        const ageMs = Date.now() - Number(window.aircraftPayloadStatus?.lastSnapshotAt || 0);
        if (!force && ageMs >= 0 && ageMs < 5000 && window.aircraftPayloadStatus?.snapshot) return 'cached';
        state.cargoPayloadLoading = true;
        state.cargoPayloadRequestedAt = Date.now();
        Promise.resolve(window.trackerPayloadGet({ maxStations: 12, timeoutMs: 12000 }))
            .catch(() => null)
            .finally(() => {
                state.cargoPayloadLoading = false;
                if (state.view === 'cargo') render();
            });
        return 'started';
    }

    function cargoPayloadSummaryHtml() {
        const snap = cargoPayloadSnapshot();
        if (!snap) {
            const err = String(window.aircraftPayloadStatus?.error || '').trim();
            const fd = window.lastLiveFlightData || {};
            const waiting = state.cargoPayloadLoading;
            let msg = 'Sim-Gewichte: keine Daten.';
            if (!window.liveTrackerConnected) msg = 'Sim-Gewichte: Tracker nicht verbunden.';
            else if (window.simModeActive) msg = 'Sim-Gewichte: im Sim-Mode deaktiviert.';
            else if (Number(fd?.simRunning) === 0) msg = 'Sim-Gewichte: Simulator liefert keine Live-Daten.';
            else if (waiting) msg = 'Sim-Gewichte werden abgerufen ...';
            else if (err) msg = `Sim-Gewichte: Abruf fehlgeschlagen (${err}).`;
            else if (state.cargoPayloadRequestedAt > 0 && (Date.now() - state.cargoPayloadRequestedAt) > 14000) msg = 'Sim-Gewichte: Abruf abgelaufen.';
            return `<div class="route-tool-empty">${escapeHtml(msg)}</div>`;
        }
        const total = Number(snap.totalWeightLbs);
        const empty = Number(snap.emptyWeightLbs);
        const payload = Number(snap.payloadWeightLbs);
        const fuel = Number(snap.fuelWeightLbs);
        const stationCount = Math.max(0, Math.round(Number(snap.payloadStationCount) || 0));
        const stations = Array.isArray(snap.stations) ? snap.stations : [];
        const stationLine = stations.length
            ? stations.map(row => `S${Math.round(Number(row?.index) || 0)}:${Math.round(Number(row?.weightLbs) || 0)}lbs`).join(' · ')
            : '-';
        return `
            <div class="cargo-tool-summary">
                Sim: Total ${Number.isFinite(total) ? Math.round(total) : '-'} lbs · Leer ${Number.isFinite(empty) ? Math.round(empty) : '-'} lbs · Fuel ${Number.isFinite(fuel) ? Math.round(fuel) : '-'} lbs · Payload ${Number.isFinite(payload) ? Math.round(payload) : '-'} lbs
            </div>
            <div class="cargo-tool-summary">Stationen: ${stationCount || '-'} · ${escapeHtml(stationLine)}</div>
        `;
    }

    function cargoStatusLabel(item) {
        if (item.status === 'loaded') return 'geladen';
        if (item.status === 'unloaded') return 'ausgeladen';
        if (item.status === 'dropped') return 'abgeworfen';
        return 'offen';
    }

    function cargoHealthTone(health) {
        const n = Number(health ?? 100);
        if (n <= 35) return 'danger';
        if (n <= 70) return 'warn';
        return 'good';
    }

    function cargoIsAirborne() {
        try {
            const fd = window.lastLiveFlightData || {};
            if (typeof fd.onGround === 'boolean') return !fd.onGround;
            const agl = Number(fd.aglFt);
            const gs = Number(fd.gsKts ?? fd.gs ?? window.lastLiveGpsPos?.gs ?? 0);
            return (Number.isFinite(agl) && agl > 80) || (typeof window.missionRuntimeIsActive === 'function' && window.missionRuntimeIsActive() && Number.isFinite(gs) && gs > 35);
        } catch (_) {
            return false;
        }
    }

    function cargoIsPassengerItem(item) {
        return !!item && String(item.itemType || '').toLowerCase() === 'passenger';
    }

    function cargoPassengerSceneBusy() {
        const status = window.missionSceneStatus || {};
        return !!(
            status.boardingPreparing
            || status.boardingRequested
            || status.boardingActive
            || status.deboardingRequested
            || status.deboardingActive
            || status.manualPaxRequested
            || status.manualPaxActive
        );
    }

    function cargoDetailHtml(item) {
        const health = Math.max(0, Math.min(100, Math.round(Number(item.healthPct ?? 100))));
        const tone = cargoHealthTone(health);
        const isBoardBook = /bordbuch/i.test(`${item.id || ''} ${item.label || ''} ${item.storyName || ''}`);
        const isPassenger = cargoIsPassengerItem(item);
        const passengerBusy = isPassenger && cargoPassengerSceneBusy();
        const airborne = cargoIsAirborne();
        const isUnloaded = item.status === 'unloaded';
        const canComplianceLoad = window.missionComplianceCanMutateCargo?.(item.id, 'load') !== false;
        const canComplianceUnload = window.missionComplianceCanMutateCargo?.(item.id, 'unload') !== false;
        const canLoad = canComplianceLoad && !passengerBusy && !airborne && (item.status === 'pending' || isUnloaded) && typeof window.missionCargoLoadItem === 'function';
        const canUnload = canComplianceUnload && !passengerBusy && item.status === 'loaded' && typeof window.missionCargoUnloadItem === 'function';
        const dropMode = canUnload && airborne;
        let expiry = '';
        if (isUnloaded && item.equipmentType === 'expiry') {
            const match = String(item.expiresAt || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
            const expiryDay = match ? Math.floor(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86400000) : NaN;
            const now = new Date();
            const todayDay = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
            const daysRemaining = Number.isFinite(expiryDay) ? expiryDay - todayDay : NaN;
            const replaceEligible = !Number.isFinite(daysRemaining) || daysRemaining < 5;
            const replaceLocked = window.missionComplianceReplacementLocked?.() === true;
            const relative = Number.isFinite(daysRemaining)
                ? (daysRemaining < 0
                    ? `seit ${Math.abs(daysRemaining)} ${Math.abs(daysRemaining) === 1 ? 'Tag' : 'Tagen'} abgelaufen`
                    : `noch ${daysRemaining} ${daysRemaining === 1 ? 'Tag' : 'Tage'} gültig`)
                : 'Datum fehlt';
            expiry = `
                <div class="cargo-detail-line">Ablaufdatum: <b>${escapeHtml(item.expiresAt || '--')}</b> · ${escapeHtml(relative)}</div>
                ${replaceEligible ? `<div class="cargo-detail-actions"><button class="checklist-mini-btn" type="button" data-action="cargo-replace" data-item-id="${escapeAttr(item.id)}" ${replaceLocked ? 'disabled aria-disabled="true"' : ''}>${replaceLocked ? 'Austausch gesperrt' : 'Gegen neuen ersetzen'}</button></div>` : ''}
            `;
        }
        const log = item.log || {};
        const startAllowed = window.missionComplianceBoardBookWriteAllowed?.('start', { source: 'side-menu' }) !== false;
        const landingAllowed = window.missionComplianceBoardBookWriteAllowed?.('landing', { source: 'side-menu' }) !== false;
        const boardBook = isBoardBook && isUnloaded ? `
            <div class="cargo-detail-actions">
                <button class="checklist-mini-btn" type="button" data-action="cargo-boardbook-time" data-item-id="${escapeAttr(item.id)}" data-field="start" ${startAllowed ? '' : 'disabled aria-disabled="true"'}>Startzeit eintragen</button>
                <button class="checklist-mini-btn" type="button" data-action="cargo-boardbook-time" data-item-id="${escapeAttr(item.id)}" data-field="landing" ${landingAllowed ? '' : 'disabled aria-disabled="true"'}>Landezeit eintragen</button>
            </div>
            <div class="cargo-detail-line">Start: <b>${escapeHtml(log.startTime || '--')}</b> · Landung: <b>${escapeHtml(log.landingTime || '--')}</b></div>
        ` : '';
        const actions = `
            <div class="cargo-detail-actions">
                ${passengerBusy ? '<button class="checklist-mini-btn is-disabled" type="button" disabled aria-disabled="true">... Szene</button>' : ''}
                ${canLoad ? `<button class="checklist-mini-btn primary" type="button" data-action="cargo-load" data-item-id="${escapeAttr(item.id)}">${item.status === 'unloaded' ? 'Wieder laden' : 'Laden'}</button>` : ''}
                ${canUnload ? `<button class="checklist-mini-btn ${dropMode ? 'danger' : 'primary'}" type="button" data-action="cargo-unload" data-item-id="${escapeAttr(item.id)}">${dropMode ? 'Abwerfen' : 'Entladen'}</button>` : ''}
            </div>
        `;
        return `
            <div class="cargo-detail">
                <div class="cargo-health-row">
                    <span>Zustand</span>
                    <span>${health}%</span>
                </div>
                <div class="cargo-health-bar is-${tone}"><span style="width:${health}%"></span></div>
                <div class="cargo-detail-line">Status: <b>${escapeHtml(cargoStatusLabel(item))}</b> · ${item.required ? 'Pflicht' : 'Optional'} · ${Math.round(Number(item.weightLbs) || 0)} lbs</div>
                ${expiry}
                ${boardBook}
                ${actions}
            </div>
        `;
    }

    function renderCargoTool() {
        setTitle('Ladung');
        cargoPayloadRequest(false);
        try {
            if (typeof window.missionCargoApplyCurrentStress === 'function') window.missionCargoApplyCurrentStress();
        } catch (_) {}
        const manifest = cargoManifestSnapshot();
        const items = Array.isArray(manifest?.items) ? manifest.items : [];
        const outcome = (typeof window.missionCargoEvaluateOutcome === 'function') ? window.missionCargoEvaluateOutcome() : null;
        const summary = outcome
            ? `${outcome.loadedWeightLbs || 0}/${outcome.totalWeightLbs || 0} lbs · ${outcome.failed ? 'kritisch' : 'ok'}`
            : cargoHomeSummary();
        if (!items.length) {
            bodyEl.innerHTML = `
                ${toolTopline('cargo')}
                <div class="checklist-topline">
                    <button class="checklist-action-btn" type="button" data-action="cargo-open-modal">Bordbestand verwalten</button>
                </div>
                ${renderToolEmpty('Keine aktive Missionsladung gefunden. Der Bordbestand kann am Boden trotzdem verwaltet werden.')}
            `;
            return;
        }
        const rows = items.map(item => {
            const expanded = state.cargoExpandedItemId === item.id;
            const health = Math.max(0, Math.min(100, Math.round(Number(item.healthPct ?? 100))));
            const passengerBusy = cargoIsPassengerItem(item) && cargoPassengerSceneBusy();
            return `
                <div class="cargo-tool-row ${item.required ? 'is-required' : ''} ${item.status === 'loaded' ? 'is-loaded' : ''} ${item.status === 'dropped' ? 'is-dropped' : ''} ${passengerBusy ? 'is-disabled' : ''}">
                    <button class="cargo-tool-main" type="button" data-action="cargo-toggle-detail" data-item-id="${escapeAttr(item.id)}">
                        <span>
                            <span class="cargo-tool-name">${escapeHtml(item.storyName || item.label || item.id)}</span>
                            <span class="cargo-tool-meta">${item.required ? 'Pflicht' : 'Optional'} · ${Math.round(Number(item.weightLbs) || 0)} lbs · ${cargoStatusLabel(item)} · ${health}%${passengerBusy ? ' · Szene läuft' : ''}</span>
                        </span>
                        <span class="checklist-tool-arrow" aria-hidden="true">${expanded ? '⌃' : '›'}</span>
                    </button>
                    ${expanded ? cargoDetailHtml(item) : ''}
                </div>
            `;
        }).join('');
        const failLine = outcome?.failed
            ? `<div class="route-tool-empty cargo-fail-note">Mission wuerde mit Cargo-Fehlschlag enden: ${escapeHtml([...(outcome.missingRequired || []), ...(outcome.droppedRequired || []), ...(outcome.notDeliveredRequired || []), ...(outcome.damagedRequired || [])].filter(Boolean).join(', ') || 'Pflichtladung nicht erfuellt')}</div>`
            : '';
        bodyEl.innerHTML = `
            ${toolTopline('cargo')}
            <div class="checklist-topline">
                <button class="checklist-action-btn" type="button" data-action="cargo-open-modal">Verladefenster öffnen</button>
                <button class="checklist-action-btn" type="button" data-action="cargo-refresh-payload">${state.cargoPayloadLoading ? 'Sim-Gewichte ...' : 'Sim-Gewichte holen'}</button>
            </div>
            <div class="cargo-tool-summary">${escapeHtml(summary)}</div>
            ${cargoPayloadSummaryHtml()}
            ${failLine}
            <div class="cargo-tool-list">${rows}</div>
        `;
    }

    function openTool(tool, force = false) {
        const valid = new Set(['weather', 'radio', 'warnings', 'place', 'nearest', 'cargo', 'mission']);
        if (!valid.has(tool)) return;
        abortOtherToolRequests(tool);
        state.view = tool;
        state.actionMenuOpen = false;
        state.nearestMenuKey = '';
        state.radioAirportMenuKey = '';
        state.cargoExpandedItemId = '';
        state.placeInfoAirport = null;
        state.placeInfoReturn = tool;
        setStatus('');
        render();
        if (window.gaChecklistHost?.supportsTool?.(tool) === false) return;
        if (tool === 'weather') ensureWeatherTool(force);
        if (tool === 'radio') ensureRadioTool(force);
        if (tool === 'warnings') ensureWarningsTool(force);
        if (tool === 'place') ensurePlaceTool(force);
        if (tool === 'nearest') ensureNearestTool(force);
    }

    // Freiflug (keine Route, Live-Position): Punkte hier und voraus in Flugrichtung (Tracker v719).
    function freeFlightOrigin() {
        if (getRoutePoints().length >= 2) return null;
        const live = getLiveAircraftPosition();
        if (!live) return null;
        const hdg = Number(window.lastLiveGpsPos?.hdg);
        return { ...live, hdg: Number.isFinite(hdg) ? ((hdg % 360) + 360) % 360 : 0 };
    }
    function pointAhead(origin, nm) {
        const r = nm / 3440.065, brg = origin.hdg * Math.PI / 180;
        const la1 = origin.lat * Math.PI / 180, lo1 = origin.lon * Math.PI / 180;
        const la2 = Math.asin(Math.sin(la1) * Math.cos(r) + Math.cos(la1) * Math.sin(r) * Math.cos(brg));
        const lo2 = lo1 + Math.atan2(Math.sin(brg) * Math.sin(r) * Math.cos(la1), Math.cos(r) - Math.sin(la1) * Math.sin(la2));
        return { lat: la2 * 180 / Math.PI, lon: ((lo2 * 180 / Math.PI + 540) % 360) - 180 };
    }
    function freeFlightKey(origin) {
        return `free:${origin.lat.toFixed(1)},${origin.lon.toFixed(1)},${Math.round(origin.hdg / 30) % 12}`;
    }
    function freeWeatherPoints(origin) {
        const here = tx('cl.free.here', 'Hier');
        return [{ lat: origin.lat, lon: origin.lon, name: here, label: here },
            ...[15, 30].map(nm => ({ ...pointAhead(origin, nm), name: tx('cl.free.ahead', 'Voraus {nm} NM', { nm }), label: tx('cl.free.ahead', 'Voraus {nm} NM', { nm }) }))];
    }

    function pickRouteSamplePoints(maxSamples = 5) {
        const pts = getRoutePoints();
        if (pts.length <= maxSamples) return pts;
        const out = [pts[0]];
        const interiorSlots = maxSamples - 2;
        for (let i = 1; i <= interiorSlots; i += 1) {
            const idx = Math.round((i / (interiorSlots + 1)) * (pts.length - 1));
            out.push(pts[idx]);
        }
        out.push(pts[pts.length - 1]);
        return out;
    }

    function metarToWeather(metar, fallbackCode = '', distNm = null) {
        if (!metar || typeof metar !== 'object') return null;
        const code = String(metar.icaoId || fallbackCode || '').trim().toUpperCase();
        const raw = metar.rawOb || metar.raw || '';
        const temp = awNumber(metar.temp);
        const dew = awNumber(metar.dewp ?? metar.dewpoint);
        const rh = Number.isFinite(temp) && Number.isFinite(dew) ? relativeHumidityFromTempDew(temp, dew) : null;
        const hasWindDir = metar.wdir !== undefined && metar.wdir !== null && String(metar.wdir).trim() !== '';
        const windDir = hasWindDir ? String(metar.wdir).toUpperCase() : '';
        const wind = windDir
            ? `${windDir === 'VRB' ? 'VRB' : `${metar.wdir}°`}/${metar.wspd || 0}${metar.wgst ? `G${metar.wgst}` : ''} kt`
            : '';
        const source = Number.isFinite(distNm) ? `METAR nahe ${fmtNm(distNm)} NM` : 'METAR';
        return {
            source,
            station: code,
            raw,
            cat: metar.fltCat || metar.fltcat || '',
            observedAt: metar.obsTime || metar.reportTime || metar.receiptTime || Date.now(),
            wind,
            vis: awMetarVisibility(metar),
            clouds: formatMetarClouds(raw) || metar.cover || '',
            ...awMetarCloudHeights(metar),
            windDeg: awNumber(metar.wdir), windKt: awNumber(metar.wspd),
            symbols: awWeatherSymbols(null, metar.wxString),
            wx: metar.wxString || 'NIL',
            temp: Number.isFinite(temp) ? `${Math.round(temp)}°C` : '',
            dew: Number.isFinite(dew) ? `${Math.round(dew)}°C` : '',
            rh: Number.isFinite(rh) ? `${rh}%` : '',
            pressure: parseQnhFromMetar(raw) || formatMetarPressure(metar)
        };
    }

    function weatherFromMetarCache(icao, point) {
        const code = String(icao || '').trim().toUpperCase();
        if (!code) return null;
        try {
            const entry = (typeof gpsState !== 'undefined' && gpsState?.metarCache) ? gpsState.metarCache[code] : null;
            const metar = Array.isArray(entry?.data) ? entry.data[0] : null;
            if (!metar || (metar.icaoId && metar.icaoId !== code)) {
                const lat = awNumber(metar?.lat), lon = awNumber(metar?.lon);
                if (lat === null || lon === null) return null;
                const distance = navBetween(point.lat,point.lon,lat,lon).dist;
                return distance <= WEATHER_METAR_RADIUS_NM ? metarToWeather(metar,code,distance) : null;
            }
            return metarToWeather(metar,code);
        } catch (_) {
            return null;
        }
    }

    function parseMetarPayload(payload) {
        if (Array.isArray(payload)) return payload;
        if (payload && Array.isArray(payload.data)) return payload.data;
        if (payload && Array.isArray(payload.results)) return payload.results;
        if (payload && typeof payload.contents === 'string') {
            try {
                const nested = JSON.parse(payload.contents);
                if (Array.isArray(nested)) return nested;
                if (nested && Array.isArray(nested.data)) return nested.data;
            } catch (_) {}
        }
        return [];
    }

    function cacheMetarsForWidgets(metars) {
        if (!Array.isArray(metars) || typeof gpsState === 'undefined' || !gpsState?.metarCache) return;
        metars.forEach(m => {
            const code = String(m?.icaoId || '').trim().toUpperCase();
            if (!code) return;
            gpsState.metarCache[code] = { data: [m], isFallback: false, foundIcao: code, updatedAt: Date.now() };
        });
    }

    async function fetchRouteMetarsForWeather(points, signal) {
        const bounds = routeBounds(points, WEATHER_METAR_RADIUS_NM);
        if (!bounds) return [];
        const src = `https://aviationweather.gov/api/data/metar?bbox=${bounds.minLat},${bounds.minLon},${bounds.maxLat},${bounds.maxLon}&format=json`;
        // Own METAR store first (airport-weather.js), then the proxy as before.
        const stored = typeof _fetchMetarStoreRows === 'function' ? await _fetchMetarStoreRows(src) : null;
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        const payload = stored || await fetchJson(`${ROUTE_TOOLS_PROXY}/api/metar?src=${encodeURIComponent(src)}`, signal);
        const metars = parseMetarPayload(payload)
            .filter(m => m && Number.isFinite(Number(m.lat)) && Number.isFinite(Number(m.lon)));
        cacheMetarsForWidgets(metars);
        return metars;
    }

    function cachedMetarList() {
        try {
            if (typeof gpsState === 'undefined' || !gpsState?.metarCache) return [];
            const out = [];
            Object.values(gpsState.metarCache).forEach(entry => {
                const data = Array.isArray(entry?.data) ? entry.data : [];
                data.forEach(m => {
                    if (m && Number.isFinite(Number(m.lat)) && Number.isFinite(Number(m.lon))) out.push(m);
                });
            });
            return out;
        } catch (_) {
            return [];
        }
    }

    function nearestMetarWeatherPoint(lat, lon, metars = [], maxNm = WEATHER_METAR_RADIUS_NM) {
        const all = [];
        const seen = new Set();
        [...(Array.isArray(metars) ? metars : []), ...cachedMetarList()].forEach(m => {
            const key = String(m?.icaoId || m?.rawOb || m?.raw || `${m?.lat},${m?.lon}`).trim();
            if (!key || seen.has(key)) return;
            seen.add(key);
            all.push(m);
        });
        let best = null;
        let bestDist = Infinity;
        all.forEach(m => {
            const mLat = Number(m?.lat), mLon = Number(m?.lon);
            if (!Number.isFinite(mLat) || !Number.isFinite(mLon)) return;
            const nav = navBetween(lat, lon, mLat, mLon);
            if (nav.dist < bestDist) {
                bestDist = nav.dist;
                best = m;
            }
        });
        if (!best || bestDist > maxNm) return null;
        return metarToWeather(best, best.icaoId, bestDist);
    }

    function cloudCoverToOctas(cover) {
        const c = String(cover || '').toUpperCase();
        if (c === 'SKC' || c === 'CLR' || c === 'NSC' || c === 'NCD') return '0/8';
        if (c === 'FEW') return '1-2/8';
        if (c === 'SCT') return '3-4/8';
        if (c === 'BKN') return '5-7/8';
        if (c === 'OVC' || c === 'VV') return '8/8';
        return '';
    }

    function relativeHumidityFromTempDew(tempC, dewC) {
        const t = Number(tempC);
        const d = Number(dewC);
        if (!Number.isFinite(t) || !Number.isFinite(d)) return null;
        const saturation = Math.exp((17.625 * t) / (243.04 + t));
        const actual = Math.exp((17.625 * d) / (243.04 + d));
        return Math.max(0, Math.min(100, Math.round((actual / saturation) * 100)));
    }

    function parseQnhFromMetar(raw) {
        const text = String(raw || '');
        const qnh = text.match(/\bQ(\d{4})\b/);
        if (qnh) return `${Number(qnh[1])} hPa`;
        const alt = text.match(/\bA(\d{4})\b/);
        if (!alt) return '';
        const inHg = Number(alt[1]) / 100;
        if (!Number.isFinite(inHg)) return '';
        return `${Math.round(inHg * 33.8639)} hPa`;
    }

    function formatMetarPressure(metar) {
        const p = Number(metar?.mslp ?? metar?.slp ?? metar?.altim);
        if (!Number.isFinite(p)) return '';
        if (p >= 850 && p <= 1100) return `${Math.round(p)} hPa`;
        if (p >= 25 && p <= 33) return `${Math.round(p * 33.8639)} hPa`;
        return '';
    }

    function formatMetarClouds(raw) {
        const text = String(raw || '');
        const layers = [];
        const re = /\b(FEW|SCT|BKN|OVC|VV)(\d{3})\b/g;
        let match;
        while ((match = re.exec(text)) !== null && layers.length < 3) {
            const cover = match[1].toUpperCase();
            const ft = Number(match[2]) * 100;
            layers.push(`${cover} ${cloudCoverToOctas(cover)} ${ft} ft AGL`);
        }
        if (!layers.length && /\b(SKC|CLR|NSC|NCD)\b/.test(text)) return '0/8 keine relevanten Wolken';
        return layers.join(' · ');
    }

    function weatherRiskRank(sample) {
        const cat = String(sample?.cat || '').toUpperCase();
        if (cat === 'LIFR' || cat === 'IFR') return 3;
        const codes = (sample?.symbols || []).map(item => item.name);
        if (codes.some(code => /^(TS|FZ|FG|SN|FC|GR)/.test(code))) return 3;
        if (codes.some(code => /^(RA|SH|BR|HZ|DZ)/.test(code))) return 2;
        const raw = `${sample?.wx || ''} ${sample?.raw || ''}`.toUpperCase();
        if (/TS|FZ|SN|FG|BKN00|OVC00/.test(raw)) return 3;
        if (cat === 'MVFR' || /RA|SH|BR|HZ|BKN0[0-2]|OVC0[0-2]/.test(raw)) return 2;
        if (/BKN|OVC|SCT0[0-3]/.test(raw)) return 1;
        return 0;
    }

    function buildWeatherAssessment(rows) {
        const ranks = rows.map(weatherRiskRank);
        const worst = Math.max(0, ...ranks);
        const missing = rows.filter(r => !r.source || r.source === 'Keine Daten').length;
        if (!rows.length) return { tone: 'warn', label: 'Keine Route', text: 'Plane zuerst eine Route, dann kann ich das Wetter entlang der Strecke zusammenfassen.' };
        if (worst >= 3) return { tone: 'bad', label: 'Anspruchsvoll', text: 'Es gibt deutliche Warnzeichen wie IFR/LIFR, Gewitter, Nebel oder sehr tiefe Wolken. Für VFR wäre das keine entspannte Lage.' };
        if (worst === 2) return { tone: 'warn', label: 'Genau prüfen', text: 'Die Lage ist gemischt: Sicht, Wolken oder Niederschlag können einzelne Abschnitte schwierig machen. Plane Ausweichoptionen ein.' };
        if (worst === 1) return { tone: 'watch', label: 'Beobachten', text: 'Grundsätzlich wirkt die Lage brauchbar, aber Wolken oder lokale Wetterzeichen verdienen Aufmerksamkeit.' };
        if (missing >= Math.ceil(rows.length / 2)) return { tone: 'warn', label: 'Daten dünn', text: 'Es sind nur wenige automatische Wetterpunkte entlang der Route vorhanden. Für die Simulation lieber konservativ planen.' };
        return { tone: 'good', label: 'Unauffällig', text: 'Die automatisch gefundenen Daten zeigen keine groben roten Flaggen. Für die Simulation wirkt die Lage gut planbar.' };
    }

    function weatherDateMs(value) {
        if (!value) return 0;
        if (typeof value === 'number') return value > 1e12 ? value : value * 1000;
        if (/^\d+$/.test(String(value))) {
            const numeric = Number(value);
            return numeric > 1e12 ? numeric : numeric * 1000;
        }
        const parsed = Date.parse(value);
        return Number.isFinite(parsed) ? parsed : 0;
    }

    function formatUtcWeatherTime(value) {
        const ms = weatherDateMs(value) || Date.now();
        const date = new Date(ms);
        if (!Number.isFinite(date.getTime())) return '';
        return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')} Z`;
    }

    function formatWeatherAge(value) {
        const ms = weatherDateMs(value);
        if (!ms) return '';
        const ageMin = Math.max(0, Math.round((Date.now() - ms) / 60000));
        if (ageMin < 90) return tx('cl.wx.ageMin', '{n} min alt', { n: ageMin });
        const ageHours = Math.round(ageMin / 60);
        return tx('cl.wx.ageHours', '{n} h alt', { n: ageHours });
    }

    function weatherCardTone(row) {
        if (!row?.source || row.source === 'Keine Daten') return 'warn';
        const rank = weatherRiskRank(row);
        if (rank >= 3) return 'bad';
        if (rank === 2) return 'warn';
        if (rank === 1) return 'watch';
        return 'good';
    }

    function weatherStationTitle(row) {
        const station = String(row?.station || '').trim().toUpperCase();
        const name = txPhrase(String(row?.name || row?.label || station || tx('cl.wx.point', 'Wetterpunkt')).trim());
        if (station && !name.toUpperCase().includes(station)) return `${name} (${station})`;
        return name || station || tx('cl.wx.point', 'Wetterpunkt');
    }

    function weatherSourceTitle(row) {
        const source = String(row?.source || 'Wetter').split('+')[0].trim().toUpperCase();
        const label = source.includes('METAR') ? 'METAR' : (source.includes('OPEN') ? tx('cl.wx.model', 'Modell') : source || tx('cl.tool.weather', 'Wetter'));
        if (!row?.observedAt) return row?.source || 'Keine Daten';
        return `${source.includes('METAR') ? label : row.source} · ${formatUtcWeatherTime(row.observedAt)}`;
    }

    function renderWeatherFact(label, value, options = {}) {
        if (!value) return '';
        const className = options.danger ? ' route-weather-value is-danger' : ' route-weather-value';
        return `
            <div class="route-weather-row">
                <span class="route-weather-label">${escapeHtml(label)}</span>
                <span class="${className.trim()}">${escapeHtml(value)}</span>
            </div>
        `;
    }

    function renderWeatherStation(row) {
        const tone = weatherCardTone(row);
        const observedAt = row?.observedAt || row?.generatedAt;
        const tempParts = [row?.temp, row?.dew].filter(Boolean).join(' / ');
        const tempLine = [tempParts, row?.rh].filter(Boolean).join(', ');
        const wxDanger = weatherRiskRank(row) >= 2;
        return `
            <section class="route-weather-station">
                <h3 class="route-weather-station-title">${escapeHtml(weatherStationTitle(row))}</h3>
                <article class="route-weather-card is-${escapeAttr(tone)}">
                    <div class="route-weather-card-head">
                        <div>
                            ${awWeatherSourceControl(weatherDateMs(row.observedAt))}
                            ${(awWeatherSource() !== 'dwd' || row.fallback || !row.observedAt)
                                ? `<div class="route-weather-card-title">${escapeHtml(weatherSourceTitle(row))}</div>` : ''}
                            ${formatWeatherAge(observedAt) ? `<div class="route-weather-card-age">${escapeHtml(formatWeatherAge(observedAt))}</div>` : ''}
                        </div>
                        ${awFlightCategoryBadge(row.cat,row.model,row.ceilingCategory)}
                    </div>
                    <div class="ga-briefing-weather-layout">
                        <div class="route-weather-facts">
                            ${renderWeatherFact('Wind', row?.wind)}
                            ${renderWeatherFact(tx('cl.wx.temperature', 'Temperatur'), tempLine)}
                            ${renderWeatherFact(tx('cl.wx.pressure', 'Luftdruck'), row?.pressure)}
                            ${renderWeatherFact(tx('cl.wx.visibility', 'Sichtweite'), row?.vis)}
                            ${renderWeatherFact(row?.model ? 'Wolken L/M/H' : tx('cl.wx.clouds','Wolken'), wxShow(row?.clouds || ''), { danger: wxDanger })}
                            ${renderWeatherFact(tx('airportWx.precipitation','Niederschlag'),row.precipitation)}
                            ${renderWeatherFact('WX', row?.wx && row.wx !== 'NIL' ? wxShow(row.wx) : '')}
                        </div>
                        ${(row?.wind || row?.runwayText) ? awBriefingWindRose(row.windDeg,row.windKt,row.runwayText,row.wind) : ''}
                    </div>
                    ${awCloudHeightBlock(row)}
                    ${awWeatherWarnings(row.symbols,row.sigmets)}
                    <div class="route-weather-source">${escapeHtml(txPhrase(row?.source || 'Keine Daten'))}${row?.station ? ` · ${escapeHtml(row.station)}` : ''}${row.fallback ? ' · Fallback' : ''}</div>
                </article>
            </section>
        `;
    }

    function getGeminiApiKey() {
        try {
            const input = document.getElementById('apiKeyInput');
            return String(input?.value || localStorage.getItem('ga_gemini_key') || '').trim();
        } catch (_) {
            return '';
        }
    }

    function weatherAiPrompt(rows, assessment, validAt) {
        const formatTerm = value => {
            const time = weatherDateMs(value);
            return time ? new Date(time).toISOString().slice(0,16).replace('T',' ') + ' UTC' : 'unbekannt';
        };
        const routeLines = rows.map(r => (
            `${r.label} ${r.name || ''}: Quelle ${r.source || 'keine'}, Station ${r.station || '-'}, ${r.model ? 'Vorhersage gültig' : 'Beobachtung von'} ${formatTerm(r.observedAt)}, Wind ${r.wind || '-'}, Sicht ${r.vis || '-'}, Wolken ${r.clouds || '-'}, Wolkenbasis ${awCloudHeightText(r.base) || '-'}, Ceiling ${awCloudHeightText(r.ceiling) || '-'}, Niederschlag ${r.precipitation || '-'}, Wx ${r.wx || '-'}, Kategorie ${r.cat || '-'}`
        )).join('\n');
        return `Du bist der Wetter-Briefer in einem VFR-Flugsimulator. Schreibe auf Deutsch ein kompaktes, pilotisch klingendes Sim-Wetterbriefing entlang der geplanten Route.

Zeitauswahl: ${validAt === null ? 'Live-Ansicht mit den unten genannten Beobachtungs- und Prognosezeiten.' : 'Modellvorhersage für ' + formatTerm(validAt) + '.'}

Regeln:
- 4 bis 6 kurze Sätze, keine Markdown-Liste. Beginne direkt mit der Wetterlage, ohne Gruß oder Anrede.
- Formuliere Modellwerte als Vorhersage für den genannten Gültigkeitstermin und METAR-Werte als Beobachtung. Verwende den gewählten UTC-Termin im Text und leite daraus keine Ankunftszeit ab.
- Klinge wie ein Briefing vor dem virtuellen Abflug: Gesamtbild, Start, Enroute, Ziel, Auffälligkeiten.
- Nenne konkrete fliegerische Punkte: Wind, Sicht, Wolkenbasis/Bedeckung, Niederschlag/WX, kritische Abschnitte.
- Gib eine einfache Sim-Empfehlung, z.B. Route entspannt, Wolken/Schauer im Auge behalten, Ausweichplatz im Kopf behalten, Höhe anpassen.
- Wenn Daten fehlen oder widersprüchlich sind, sage das deutlich.
- Kein Hinweis auf offizielle Wetterdaten, Behördenbriefing, Rechtslage oder reale Flugfreigabe.
- Nutze einfache Sprache, aber fachlich korrekt und cockpitnah.

Regelbasierte Vorbewertung: ${assessment?.label || '-'}: ${assessment?.text || '-'}

Daten:
${routeLines}`;
    }

    async function fetchGeminiWeatherText(rows, assessment, validAt, signal) {
        const apiKey = getGeminiApiKey();
        if (!apiKey || !rows?.length) return null;
        const payload = {
            contents: [{ parts: [{ text: weatherAiPrompt(rows, assessment, validAt) }] }],
            generationConfig: {
                maxOutputTokens: 260,
                // Denken zaehlt in dieses Limit; beide Modelle unterstuetzen minimal.
                thinkingConfig: { thinkingLevel: 'minimal' }
            }
        };
        const options = {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        };
        if (signal) options.signal = signal;
        const models = ['gemini-3.5-flash-lite', 'gemini-3.6-flash'];
        for (const model of models) {
            try {
                const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, options);
                if (!res.ok) continue;
                const data = await res.json();
                const text = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim()
                    .replace(/^Hallo[,]?\s+Pilot(?:in)?\s*[!,.–—:\-]+\s*/i, '');
                if (text) {
                    if (typeof incrementApiUsage === 'function') {
                        try { incrementApiUsage(model.includes('lite') ? 'lite' : 'flash'); } catch (_) {}
                    }
                    return { text: text.replace(/\s+/g, ' '), source: model };
                }
            } catch (error) {
                if (error?.name === 'AbortError') throw error;
            }
        }
        return null;
    }

    function weatherAiMatchesSelection(data) {
        return data && data.source === awWeatherSource() && data.validAt === awWeatherValidAt();
    }

    async function refreshWeatherAi() {
        const entry = toolState.weather;
        const data = entry.data;
        if (entry.aiController || !getGeminiApiKey() || !weatherAiMatchesSelection(data)) return;
        const rows = data.rows.filter(row => row.source && row.source !== 'Keine Daten');
        if (!rows.length) return;
        const controller = window.gaChecklistHost?.createAbortController?.() || new AbortController();
        entry.aiController = controller;
        const current = () => entry.aiController === controller && entry.data === data &&
            !controller.signal.aborted && weatherAiMatchesSelection(data);
        data.ai = {loading:true};
        if (state.view === 'weather') render();
        try {
            const result = await fetchGeminiWeatherText(rows,data.assessment,data.validAt,controller.signal);
            if (current()) {
                data.ai = result?.text ? result : {error:'KI-Einschätzung nicht verfügbar.'};
            }
        } catch (_) {
            if (current()) data.ai = {error:'KI-Einschätzung konnte nicht geladen werden.'};
        } finally {
            if (entry.aiController === controller) {
                entry.aiController = null;
                if (data.ai?.loading) data.ai = null;
                if (entry.data === data && state.view === 'weather') render();
            }
        }
    }

    function hasBriefingWeather() {
        return typeof awWeatherValidAt === 'function' && typeof awWeatherSourceControl === 'function';
    }

    async function ensureWeatherTool(force = false, autoAi = true) {
        if (!hasBriefingWeather()) return;
        const source = awWeatherSource();
        const route = getRoutePoints();
        const dep = getCurrentAirport('dep'), dest = getCurrentAirport('dest');
        const validAt = awWeatherValidAt();
        const freeOrigin = freeFlightOrigin();
        const routeKey = freeOrigin ? freeFlightKey(freeOrigin) : [getRouteKey(), dep.icao, dest.icao, route.map(p => p.icao).join(',')].join('|');
        const key = [source, validAt, routeKey].join('|');
        const entry = toolState.weather;
        if (!force && entry.data?.key === key && isCacheFresh(entry,key)) return;
        const generateLiveBriefing = autoAi && validAt === null && !entry.key;
        if (entry.loading && entry.controller && entry.key === key && !force) return;
        abortToolRequest('weather');
        const controller = window.gaChecklistHost?.createAbortController?.() || new AbortController();
        const {signal} = controller;
        entry.controller = controller;
        entry.loading = true;
        if (entry.data?.routeKey !== routeKey) entry.data = null;
        entry.key = key;
        entry.error = '';
        if (state.view === 'weather') {
            if (entry.data) bodyEl?.classList.add('is-route-weather-loading');
            else render();
        }
        try {
            const samples = freeOrigin ? freeWeatherPoints(freeOrigin) : pickRouteSamplePoints(5);
            const points = freeOrigin ? samples.map(p => ({ ...p, icao: '', airport: null })) : samples.map((p,idx) => {
                const endpoint = idx === 0 ? dep : idx === samples.length - 1 ? dest : null;
                const candidate = String(endpoint?.icao || p.icao || '').toUpperCase();
                const apt = endpoint || airportFromGlobal(candidate) || airportFromGlobal(p.name);
                const icao = /^[A-Z0-9]{4}$/.test(candidate) ? candidate
                    : (apt?.icao && Number.isFinite(apt.lat) && navBetween(p.lat,p.lon,apt.lat,apt.lon).dist < 1 ? apt.icao : '');
                return { ...p, icao, airport:apt, label:idx === 0 ? 'Start' : idx === samples.length - 1 ? 'Ziel' : `WP ${idx + 1}` };
            });
            const sigmets = validAt === null ? awReadPointSigmets(points) : Promise.resolve([]);
            const hasPoints = points.length > 0;
            const weather = !hasPoints ? [] : source === 'metar'
                ? await fetchRouteMetarsForWeather(points,signal).catch(() => [])
                : await awReadModelWeather(source,points,signal,validAt);
            if (entry.controller !== controller || signal.aborted || source !== awWeatherSource() ||
                validAt !== awWeatherValidAt()) return;
            const rows = points.map((p,idx) => {
                const report = source === 'metar'
                    ? weatherFromMetarCache(p.icao,p) || nearestMetarWeatherPoint(p.lat,p.lon,weather)
                    : (weather[idx] && awModelFields(weather[idx],p.airport?.elevation));
                return {
                    label:p.label, name:p.name || p.icao || p.label, generatedAt:Date.now(),
                    source:'Keine Daten', ...report, model:source !== 'metar',
                    fallback:source === 'dwd' && weather[idx]?.source === 'openmeteo',
                    runwayText:awBriefingRunwayText(p.icao,p.airport)
                };
            });
            const assessment = buildWeatherAssessment(rows);
            const data = {key,routeKey,rows,assessment,source,validAt,generatedAt:Date.now(),ai:null};
            entry.data = data;
            entry.updatedAt = Date.now();
            entry.loading = false;
            const display = () => { if (entry.data === data && state.view === 'weather') render(); };
            display();
            const enrich = [
                sigmets.then(matches => { rows.forEach((row,i) => { row.sigmets = matches[i]; }); display(); }),
                ...points.map(async (p,i) => {
                    const row = rows[i];
                    if (!p.icao || row.runwayText) return;
                    const result = await readAirportRunwayDetails(p.lat,p.lon,p.icao);
                    if (result?.status === 'ok') { row.runwayText = result.text; display(); }
                })
            ];
            if (generateLiveBriefing) enrich.push(refreshWeatherAi());
            await Promise.all(enrich.map(task => task.catch(() => {})));
        } catch (error) {
            if (entry.controller === controller && !signal.aborted) {
                entry.data = null;
                entry.error = 'Wetterdaten konnten nicht geladen werden.';
            }
        } finally {
            if (entry.controller === controller) {
                entry.loading = false;
                entry.controller = null;
                if (state.view === 'weather') render();
            }
        }
    }

    window.addEventListener('ga:briefing-weather-source', () => {
        if (state.view === 'weather') void ensureWeatherTool(false,false);
    });

    window.gaChecklistRefreshRouteWeather = function(force = false) {
        if (isDrawerOpen() && state.view === 'weather') void ensureWeatherTool(force,false);
    };

    function renderWeatherTool() {
        setTitle('Wetter');
        if (!hasBriefingWeather()) {
            bodyEl.innerHTML = toolTopline('weather') + renderToolEmpty('Wetteransicht konnte nicht vollständig geladen werden. Lade die App neu.');
            return;
        }
        const entry = toolState.weather;
        const data = entry.data;
        const rows = data?.rows || [];
        const assessment = data?.assessment;
        const ai = weatherAiMatchesSelection(data) ? data.ai : null;
        const aiReady = weatherAiMatchesSelection(data) && rows.some(row => row.source && row.source !== 'Keine Daten');
        const hasApiKey = Boolean(getGeminiApiKey());
        const aiTitle = data?.validAt != null
            ? tx('cl.wx.aiForecast','KI-Prognose · {time}',{time:formatUtcWeatherTime(data.validAt)})
            : tx('cl.wx.aiTitle','KI-Einschätzung');
        const body = rows.length
            ? rows.map(row => renderWeatherStation(row)).join('')
            : renderToolEmpty(entry.loading ? 'Wetter wird geladen…' : entry.error || 'Keine Route für Wetterübersicht gefunden.');
        const scrollTop = bodyEl.scrollTop;
        bodyEl.innerHTML = `
            ${toolTopline('weather')}
            ${rows.length ? '' : awWeatherSourceControl()}
            ${assessment ? `
                <div class="route-tool-summary is-${escapeAttr(assessment.tone)}">
                    <div class="route-tool-summary-label">${escapeHtml(txPhrase(assessment.label))}</div>
                    <div class="route-tool-summary-text">${escapeHtml(txPhrase(assessment.text))}</div>
                </div>
            ` : ''}
            ${aiReady ? `
                <div class="route-tool-ai">
                    <div class="route-tool-ai-head">
                        <div class="route-tool-summary-label">${escapeHtml(aiTitle)}</div>
                        <button type="button" class="checklist-action-btn" data-action="weather-ai-refresh"
                            ${!hasApiKey || ai?.loading ? 'disabled' : ''}
                            ${!hasApiKey ? `title="${escapeAttr(tx('cl.wx.aiKeyMissing','Gemini-API-Key fehlt'))}"` : ''}>
                            ${escapeHtml(tx('cl.wx.aiRefresh','Briefing aktualisieren'))}
                        </button>
                    </div>
                    ${ai && (ai.loading || ai.text || ai.error) ? `
                        <div class="route-tool-summary-text">${escapeHtml(ai.loading ? tx('cl.wx.aiLoading', 'KI formuliert die Lage...') : (ai.text || txPhrase(ai.error || '')))}</div>
                        ${ai.source ? `<div class="route-tool-row-meta">${escapeHtml(ai.source)}</div>` : ''}
                    ` : ''}
                </div>
            ` : ''}
            <div class="route-tool-list">${body}</div>
        `;
        bodyEl.scrollTop = scrollTop;
    }

    function radioCtrAirport(as) {
        if (typeof pickAirportForAirspaceFallback === 'function') return pickAirportForAirspaceFallback(as);
        if (window.GANavigationWarnings?.pickAirportForAirspaceFallback) {
            return window.GANavigationWarnings.pickAirportForAirspaceFallback(as,
                typeof globalAirports !== 'undefined' ? globalAirports : null);
        }
        return null;
    }

    // Radio-only route selection/order. Do not change warning/profile authority.
    function radioAirspaceRouteOrder(airspace, route) {
        if (!Array.isArray(route) || route.length < 2) return null;
        const geometry = airspace?.geometry;
        const polygons = geometry?.type === 'Polygon' ? [geometry.coordinates]
            : (geometry?.type === 'MultiPolygon' ? geometry.coordinates : []);
        if (!Array.isArray(polygons)) return null;
        const epsilon = 1e-10;
        const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
        const subtract = (a, b) => [a[0] - b[0], a[1] - b[1]];
        const onEdge = (point, a, b) => Math.abs(cross(subtract(point, a), subtract(b, a))) < epsilon
            && point[0] >= Math.min(a[0], b[0]) - epsilon && point[0] <= Math.max(a[0], b[0]) + epsilon
            && point[1] >= Math.min(a[1], b[1]) - epsilon && point[1] <= Math.max(a[1], b[1]) + epsilon;
        function inRing(point, ring) {
            let inside = false;
            for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
                const a = ring[j], b = ring[i];
                if (onEdge(point, a, b)) return true;
                if ((a[1] > point[1]) !== (b[1] > point[1])
                    && point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
            }
            return inside;
        }
        function inPolygon(point, polygon) {
            return inRing(point, polygon[0]) && !polygon.slice(1).some(ring => inRing(point, ring));
        }
        for (let leg = 0; leg < route.length - 1; leg++) {
            const a = [Number(route[leg].lon ?? route[leg].lng), Number(route[leg].lat)];
            const b = [Number(route[leg + 1].lon ?? route[leg + 1].lng), Number(route[leg + 1].lat)];
            if (![...a, ...b].every(Number.isFinite)) continue;
            const direction = subtract(b, a);
            let first = null;
            for (const polygon of polygons) {
                if (!Array.isArray(polygon) || !polygon.length || polygon.some(ring => !Array.isArray(ring)
                    || ring.length < 3 || ring.some(point => !Array.isArray(point) || point.length < 2
                        || !Number.isFinite(point[0]) || !Number.isFinite(point[1])))) continue;
                if (inPolygon(a, polygon)) { first = 0; break; }
                const hits = [];
                for (const ring of polygon) {
                    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
                        const edge = subtract(ring[i], ring[j]);
                        const offset = subtract(ring[j], a);
                        const denominator = cross(direction, edge);
                        if (Math.abs(denominator) < epsilon) {
                            // A route running on the boundary still touches it.
                            const lengthSquared = direction[0] ** 2 + direction[1] ** 2;
                            if (lengthSquared > epsilon && Math.abs(cross(offset, direction)) < epsilon) {
                                const ts = [ring[j], ring[i]].map(point => {
                                    const v = subtract(point, a);
                                    return (v[0] * direction[0] + v[1] * direction[1]) / lengthSquared;
                                });
                                if (Math.max(...ts) >= 0 && Math.min(...ts) <= 1) hits.push(Math.max(0, Math.min(...ts)));
                            }
                        } else {
                            const t = cross(offset, edge) / denominator;
                            const u = cross(offset, direction) / denominator;
                            if (t >= -epsilon && t <= 1 + epsilon && u >= -epsilon && u <= 1 + epsilon) hits.push(Math.max(0, Math.min(1, t)));
                        }
                    }
                }
                // A leg wholly inside a polygon hole has neither containment
                // nor boundary hits, and is correctly excluded.
                if (hits.length) {
                    const t = Math.min(...hits);
                    if (first === null || t < first) first = t;
                }
            }
            if (first !== null) return leg + first;
        }
        return null;
    }

    function airspaceFreqRows(spaces = activeAirspaces, route = getRoutePoints()) {
        try {
            if (!Array.isArray(spaces)) return [];
            const rows = [];
            const groups = new Map();
            spaces.forEach((as, idx) => {
                if (!as) return;
                const routeOrder = radioAirspaceRouteOrder(as, route);
                if (routeOrder === null) return;
                const isCtr = Number(as.type) === 4 || /\bCTR\b/i.test(as.name || '');
                const freqs = Array.isArray(as.frequencies) ? as.frequencies.slice() : [];
                if (isCtr) {
                    const airport = radioCtrAirport(as);
                    getFreqLines(airport?.icao).filter(f => !as.frequencies?.length || /\bATIS\b/i.test(f.label)).forEach(f => {
                        if (!freqs.some(existing => String(existing.value) === String(f.value))) freqs.push(f);
                    });
                }
                if (!freqs.length) return;
                const cls = Number(as.icaoClass);
                const groupable = !isCtr && [0, 7, 26].includes(Number(as.type)) && [2, 3].includes(cls);
                const frequencyKey = freqs.map(f => String(f.value).trim().replace(/\s*MHz$/i, '').trim().replace(',', '.')).sort().join('|');
                const name = as.name || tx('cl.airspace', 'Luftraum');
                const key = groupable ? `${name.trim().toUpperCase()}|${frequencyKey}` : `row:${idx}`;
                const existing = groups.get(key);
                if (existing) {
                    existing.count++;
                    if (routeOrder < existing.routeOrder) { existing.routeOrder = routeOrder; existing.idx = idx; }
                    if (!existing.classes.includes(cls === 2 ? 'C' : 'D')) existing.classes.push(cls === 2 ? 'C' : 'D');
                    return;
                }
                const row = {
                    idx, routeOrder, title: name, frequencies: freqs, count: 1, classes: groupable ? [cls === 2 ? 'C' : 'D'] : [],
                    meta: `Enroute · ${Number(as.type) === 33 ? 'FIS' : (isCtr ? 'CTR' : tx('cl.airspace', 'Luftraum'))}`,
                    values: freqs.map(f => `${f.name || f.label || 'INFO'} ${f.value}`).join(' · ')
                };
                groups.set(key, row);
                rows.push(row);
            });
            return rows.sort((a, b) => a.routeOrder - b.routeOrder || a.idx - b.idx).map(row => ({ ...row,
                meta: row.classes.length ? `Enroute · ${row.classes.sort().join('/')} · ${row.count === 1 ? tx('cl.airspace.count1', '1 Luftraum') : tx('cl.airspace.countN', '{count} Luftraumsektoren', { count: row.count })}` : row.meta
            }));
        } catch (_) {
            return [];
        }
    }

    function getProblemAirspaces() {
        try {
            if (typeof activeAirspaces === 'undefined' || !Array.isArray(activeAirspaces)) return [];
            return activeAirspaces
                .map((as, idx) => ({ as, idx }))
                .filter(row => row.as && row.as.type !== 33);
        } catch (_) {
            return [];
        }
    }

    function airspaceStyleForDrawer(as) {
        if (typeof getAirspaceStyle === 'function') return getAirspaceStyle(as);
        return { color: 'var(--drawer-warn)', icon: '⚠️', category: 'Luftraum' };
    }

    function airspaceNameForDrawer(as) {
        if (typeof getAirspaceDisplayName === 'function') return getAirspaceDisplayName(as);
        return as?.name || tx('cl.airspace', 'Luftraum');
    }

    function formatAirspaceLimit(lim) {
        if (!lim) return '?';
        const value = lim.value;
        if (lim.referenceDatum === 0 && Number(value) === 0) return 'GND';
        if (lim.unit === 6) return `FL ${value}`;
        const unit = lim.unit === 1 ? 'FT' : (lim.unit === 0 ? 'M' : '');
        const datum = lim.referenceDatum === 1 ? ' MSL' : (lim.referenceDatum === 0 ? ' AGL' : '');
        return `${value} ${unit}${datum}`.trim();
    }

    function airspaceLimitText(as) {
        if (!as?.lowerLimit && !as?.upperLimit) return '';
        return `${formatAirspaceLimit(as.lowerLimit)} – ${formatAirspaceLimit(as.upperLimit)}`;
    }

    function airspaceFrequencyText(as) {
        const freqs = Array.isArray(as?.frequencies) ? as.frequencies : [];
        return freqs.slice(0, 3).map(f => `${f.name || f.label || 'INFO'} ${f.value}`).join(' · ');
    }

    function locateButton(action, attrs = '', label = 'Auf Karte zeigen') {
        return `<button class="route-tool-locate-btn" type="button" data-action="${escapeAttr(action)}" ${attrs} title="${escapeAttr(txPhrase(label))}" aria-label="${escapeAttr(txPhrase(label))}"><svg class="route-tool-locate-icon" width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><circle cx="11" cy="11" r="7"></circle><path d="M16 16 L24 24"></path></svg></button>`;
    }

    // Freiflug: Lufträume auf den naechsten 20 NM in Flugrichtung, eigene Abfrage. Die Routen-Lufträume
    // (activeAirspaces, Karte) bleiben unberuehrt.
    const FREE_WARNINGS_AHEAD_NM = 20;
    async function ensureFreeWarnings(entry, origin, force) {
        const key = `warnings:${freeFlightKey(origin)}`;
        if (!force && isCacheFresh(entry, key)) return;
        if (entry.loading && entry.key === key && !force) return;
        entry.loading = true; entry.key = key; entry.error = '';
        if (state.view === 'warnings') render();
        try {
            const ahead = [{ lat: origin.lat, lon: origin.lon }, pointAhead(origin, FREE_WARNINGS_AHEAD_NM)];
            const items = await fetchRouteOpenAip('airspaces', routeBounds(ahead, 3), 400);
            const prepared = Array.isArray(items) && window.GANavigationWarnings?.prepareAirspaces
                ? window.GANavigationWarnings.prepareAirspaces(items) : (Array.isArray(items) ? items : []);
            const rows = prepared.map(as => ({ as, order: Number(as?.type) === 33 ? null : radioAirspaceRouteOrder(as, ahead) }))
                .filter(row => row.order !== null).sort((a, b) => a.order - b.order).slice(0, 12);
            if (entry.key !== key) return;
            entry.data = { free: true, rows, generatedAt: Date.now() };
            entry.updatedAt = Date.now();
        } catch (_) {
            entry.error = 'Luftraum-Warnungen konnten nicht geladen werden.';
        } finally {
            if (entry.key === key) entry.loading = false;
            if (state.view === 'warnings') render();
        }
    }

    async function ensureWarningsTool(force = false) {
        const route = getRoutePoints();
        const entry = toolState.warnings;
        const freeOrigin = freeFlightOrigin();
        if (freeOrigin) return ensureFreeWarnings(entry, freeOrigin, force);
        const key = `warnings:${getRouteKey()}:${window._activeAirspacesVersion || 0}`;
        if (!route.length || route.length < 2) {
            entry.data = null;
            entry.error = 'Keine Route. Warnungen werden entlang der geplanten Route bewertet.';
            entry.loading = false;
            if (state.view === 'warnings') render();
            return;
        }
        if (!force && isCacheFresh(entry, key)) return;
        if (entry.loading && !force) return;
        abortToolRequest('warnings');
        entry.loading = true;
        entry.key = key;
        entry.error = '';
        if (state.view === 'warnings') render();
        try {
            const hasAirspaces = typeof activeAirspaces !== 'undefined' && Array.isArray(activeAirspaces) && activeAirspaces.length;
            if ((force || !hasAirspaces) && typeof fetchRouteAirspaces === 'function') {
                await fetchRouteAirspaces(route.map(p => ({ lat: p.lat, lng: p.lon })));
            }
            entry.data = { count: getProblemAirspaces().length, generatedAt: Date.now() };
            entry.updatedAt = Date.now();
            entry.key = `warnings:${getRouteKey()}:${window._activeAirspacesVersion || 0}`;
        } catch (_) {
            entry.error = 'Luftraum-Warnungen konnten nicht geladen werden.';
        } finally {
            entry.loading = false;
            if (state.view === 'warnings') render();
        }
    }

    function renderWarningsTool() {
        setTitle('Warnungen');
        const entry = toolState.warnings;
        const free = entry.data?.free === true && !!freeFlightOrigin();
        const rows = free ? entry.data.rows : getProblemAirspaces();
        const list = rows.length ? rows.map(row => {
            const style = airspaceStyleForDrawer(row.as);
            const limit = airspaceLimitText(row.as);
            const freqs = airspaceFrequencyText(row.as);
            return `
                <div class="route-tool-row route-tool-warning-row" style="--airspace-color:${escapeAttr(style.color || 'var(--drawer-warn)')}">
                    <div class="route-tool-row-main">
                        <div class="route-tool-row-title"><span class="route-tool-airspace-dot"></span>${escapeHtml(style.icon || '⚠️')} ${escapeHtml(airspaceNameForDrawer(row.as))}</div>
                        <div class="route-tool-row-meta">${escapeHtml(txPhrase(style.category || 'Luftraum'))}${limit ? ` · ${escapeHtml(limit)}` : ''}</div>
                        ${freqs ? `<div class="route-tool-row-value">${GARadioTuningCore.text(freqs, 'COM')}</div>` : ''}
                    </div>
                    ${free ? '' : `<div class="route-tool-row-actions">
                        ${locateButton('locate-airspace', `data-as-idx="${escapeAttr(row.idx)}"`, 'Luftraum auf Karte zeigen')}
                    </div>`}
                </div>
            `;
        }).join('') : renderToolEmpty(entry.loading ? 'Lufträume werden geladen...' : (free
            ? tx('cl.free.noAirspaceAhead', 'Keine Lufträume auf den nächsten {nm} NM voraus.', { nm: FREE_WARNINGS_AHEAD_NM })
            : 'Keine problematischen Lufträume entlang der Route gefunden.'));
        bodyEl.innerHTML = `
            ${toolTopline('warnings')}
            ${free ? `<div class="route-tool-row-meta">${escapeHtml(tx('cl.free.warningsHint', 'Keine Route geplant: Lufträume auf den nächsten {nm} NM in Flugrichtung, ohne Höhenbewertung.', { nm: FREE_WARNINGS_AHEAD_NM }))}</div>` : ''}
            ${entry.error && !entry.loading ? `<div class="route-tool-warning">${escapeHtml(txPhrase(entry.error))}</div>` : ''}
            <div class="route-tool-list">${list}</div>
        `;
    }

    function distancePointToRouteNm(lat, lon, routePts) {
        if (!routePts.length) return Infinity;
        let best = Infinity;
        routePts.forEach(p => { best = Math.min(best, navBetween(lat, lon, p.lat, p.lon).dist); });
        for (let i = 1; i < routePts.length; i++) {
            const a = routePts[i - 1], b = routePts[i];
            const cos = Math.cos((a.lat + b.lat) * Math.PI / 360);
            const dx = (b.lon - a.lon) * cos, dy = b.lat - a.lat;
            const lengthSquared = dx * dx + dy * dy;
            if (!lengthSquared) continue;
            const t = Math.max(0, Math.min(1, (((lon - a.lon) * cos) * dx + (lat - a.lat) * dy) / lengthSquared));
            best = Math.min(best, navBetween(lat, lon, a.lat + t * (b.lat - a.lat), a.lon + t * (b.lon - a.lon)).dist);
        }
        return best;
    }

    async function fetchRouteOpenAip(path, bounds, limit, signal) {
        if (!bounds) return [];
        // Plätze ebenfalls aus der gehosteten Luftfahrt-Datenbank: Die OpenAIP-bbox-Abfrage ist seit Web v2439
        // stillgelegt (HTTP 410), Nearest und „Plätze entlang der Route“ blieben sonst leer (Befund 15.12.2026).
        if (['airspaces', 'navaids', 'airports'].includes(path) && typeof window.gaGetAviationCollectionForBounds === 'function') {
            return window.gaGetAviationCollectionForBounds(path, {
                west: bounds.minLon, south: bounds.minLat, east: bounds.maxLon, north: bounds.maxLat
            });
        }
        const bbox = `${bounds.minLon},${bounds.minLat},${bounds.maxLon},${bounds.maxLat}`;
        const data = await fetchJson(`${ROUTE_TOOLS_PROXY}/api/${path}?bbox=${encodeURIComponent(bbox)}&limit=${limit}&t=${Date.now()}`, signal);
        return Array.isArray(data?.items) ? data.items : [];
    }

    // Funk-Liste fertig aus dem Tracker (v702, EFB): gleiche Regeln wie unten (radio-frequency-core.js), aber
    // sofort da. Passt sie nicht zur aktuellen Route oder fehlt sie, rechnet das Menue wie bisher selbst.
    function radioRouteKey(route) {
        return route.map(p => `${Number(p.lat).toFixed(4)},${Number(p.lon).toFixed(4)}`).join('|').slice(0, 400);
    }
    function radioDataFromTracker(list, route) {
        const seed = apt => {
            if (!apt?.icao || !Array.isArray(apt.freqs) || !apt.freqs.length) return;
            try {
                if (typeof freqCache !== 'undefined' && freqCache && !Array.isArray(freqCache[apt.icao])) {
                    freqCache[apt.icao] = apt.freqs.map(f => ({ name: f.label, label: f.label, value: f.value }));
                }
            } catch (_) {}
        };
        const place = (apt, fallback) => apt?.icao ? { ...fallback, icao: apt.icao, name: apt.name || fallback?.name || '',
            ...(Number.isFinite(apt.lat) && Number.isFinite(apt.lon) ? { lat: apt.lat, lon: apt.lon } : {}) } : fallback;
        [list.dep, list.dest, ...(list.airports || [])].forEach(seed);
        const enroute = (list.enroute || []).map(row => ({ title: row.title, frequencies: row.freqs || [], count: row.count || 1,
            meta: Array.isArray(row.classes) && row.classes.length
                ? `Enroute · ${row.classes.slice().sort().join('/')} · ${row.count === 1 ? tx('cl.airspace.count1', '1 Luftraum') : tx('cl.airspace.countN', '{count} Luftraumsektoren', { count: row.count })}`
                : `Enroute · ${Number(row.type) === 33 ? 'FIS' : (/\bCTR\b/i.test(row.meta || '') ? 'CTR' : tx('cl.airspace', 'Luftraum'))}` }));
        return {
            dep: place(list.dep, getCurrentAirport('dep')), dest: place(list.dest, getCurrentAirport('dest')),
            airports: (list.airports || []).filter(a => Number.isFinite(a.lat) && Number.isFinite(a.lon))
                .map(a => ({ icao: a.icao, name: a.name, lat: a.lat, lon: a.lon, routeDist: a.routeDistNm })),
            navaids: (list.navaids || []).filter(n => Number.isFinite(n.lat) && Number.isFinite(n.lon)).map(n => ({ name: n.name, ident: n.ident,
                lat: n.lat, lon: n.lon, freq: n.freq, typeLabel: n.type, radioKind: n.kind || GARadioTuningCore.navaidKind(n.type), routeDist: n.routeDistNm })),
            trackerEnroute: enroute, radioAirspaces: null, generatedAt: Number(list.generatedAt) || Date.now(), source: 'tracker'
        };
    }

    async function ensureRadioTool(force = false) {
        const key = radioToolKey();
        const entry = toolState.radio;
        if (!force && isCacheFresh(entry, key)) return;
        if (entry.loading && entry.key === key && !force) return;
        abortToolRequest('radio');
        entry.loading = true;
        // Im Freiflug bleibt die alte Liste stehen, bis die der neuen Position fertig ist (sonst baut sie sich
        // beim Weiterfliegen jedes Mal leer und dann neu auf).
        if (entry.key !== key && !(String(entry.key || '').startsWith('free:') && key.startsWith('free:'))) entry.data = null;
        entry.key = key;
        entry.error = '';
        entry.controller = window.gaChecklistHost?.createAbortController?.() || new AbortController();
        const controller = entry.controller;
        const commitAllowed = () => entry.key === key && entry.controller === controller && radioToolKey() === key;
        if (state.view === 'radio') render();
        try {
            const freeOrigin = radioFreeOrigin();
            if (freeOrigin) {
                await ensureFreeRadioTool(entry, freeOrigin, key, controller, commitAllowed);
                return;
            }
            const route = getRoutePoints();
            if (!force && route.length >= 2 && typeof window.gaTrackerRadioList === 'function') {
                const list = await window.gaTrackerRadioList().catch(() => null);
                if (list && list.routeKey === radioRouteKey(route)) {
                    if (!commitAllowed()) return;
                    entry.data = radioDataFromTracker(list, route);
                    entry.updatedAt = Date.now();
                    return;
                }
            }
            const dep = getCurrentAirport('dep');
            const dest = getCurrentAirport('dest');
            if (typeof fetchAirportFreq === 'function') {
                await Promise.all([{airport:dep,type:'dep'},{airport:dest,type:'dest'}]
                    .filter(row => radioAirportNeedsFrequencyLoad(row.airport.icao))
                    .map(row => loadRadioAirportFrequencies(row.airport.icao, row.type)));
            }
            if (route.length >= 2 && typeof fetchRouteAirspaces === 'function') {
                try {
                    const hasAirspaces = typeof activeAirspaces !== 'undefined' && Array.isArray(activeAirspaces) && activeAirspaces.length;
                    if (force || !hasAirspaces) await fetchRouteAirspaces(route.map(p => ({ lat: p.lat, lng: p.lon })));
                } catch (_) {}
            }
            // Load airport ATIS for CTR display without changing airspace/warning data.
            if (typeof activeAirspaces !== 'undefined' && Array.isArray(activeAirspaces)
                && typeof fetchAirportFreq === 'function') {
                if (typeof globalAirports !== 'undefined' && !globalAirports && typeof loadGlobalAirports === 'function') await loadGlobalAirports();
                const ctrAirports = new Set(activeAirspaces
                    .filter(as => Number(as?.type) === 4 || /\bCTR\b/i.test(as?.name || ''))
                    .map(as => radioCtrAirport(as)?.icao).filter(Boolean));
                await Promise.all(Array.from(ctrAirports).filter(icao => radioAirportNeedsFrequencyLoad(icao))
                    .map(icao => loadRadioAirportFrequencies(icao)));
            }
            const bounds = routeBounds(route, 10);
            let airports = [];
            let navaids = [];
            let radioAirspaces = null;
            if (bounds && route.length >= 2) {
                const [aptItems, navItems, airspaceItems] = await Promise.all([
                    fetchRouteOpenAip('airports', bounds, 120, controller.signal).catch(() => []),
                    fetchRouteOpenAip('navaids', bounds, 120, controller.signal).catch(() => []),
                    fetchRouteOpenAip('airspaces', bounds, 800, controller.signal).catch(() => null)
                ]);
                // Radio uses the same route-area query in App and EFB. The
                // warning/profile selection stays independent and untouched.
                if (Array.isArray(airspaceItems) && window.GANavigationWarnings?.prepareAirspaces) {
                    radioAirspaces = window.GANavigationWarnings.prepareAirspaces(airspaceItems
                        .filter(as => radioAirspaceRouteOrder(as, route) !== null));
                    if (typeof fetchAirportFreq === 'function') {
                        const airportsForRadio = new Set(radioAirspaces
                            .filter(as => Number(as?.type) === 4 || /\bCTR\b/i.test(as?.name || ''))
                            .map(as => radioCtrAirport(as)?.icao).filter(Boolean));
                        await Promise.all(Array.from(airportsForRadio).filter(icao => radioAirportNeedsFrequencyLoad(icao))
                            .map(icao => loadRadioAirportFrequencies(icao)));
                    }
                }
                airports = aptItems.map(normalizeToolAirport)
                    .filter(a => a?.icao && Number.isFinite(a.lat) && Number.isFinite(a.lon) && a.icao !== dep.icao && a.icao !== dest.icao)
                    .map(a => ({ ...a, routeDist: distancePointToRouteNm(a.lat, a.lon, route) }))
                    .filter(a => a.routeDist <= 8)
                    .sort((a, b) => a.routeDist - b.routeDist)
                    .slice(0, 10);
                airports.forEach(a => {
                    if (typeof fetchAirportFreq === 'function' && radioAirportNeedsFrequencyLoad(a.icao)) {
                        loadRadioAirportFrequencies(a.icao).then(() => {
                            if (state.view === 'radio') window.gaChecklistRefresh?.();
                        });
                    }
                });
                if (airports.length) setTimeout(() => { if (state.view === 'radio') render(); }, 1100);
                navaids = navItems
                    .filter(n => n?.geometry?.coordinates)
                    .map(n => {
                        const lat = Number(n.geometry.coordinates[1]), lon = Number(n.geometry.coordinates[0]);
                        const freq = n.frequency?.value || n.frequency || n.frequencies?.[0]?.value || '';
                        return { name: n.name || n.identifier || 'Funkfeuer', ident: n.identifier || n.designator || '', lat, lon, freq, typeLabel: typeof getOpenAipNavaidTypeLabel === 'function' ? getOpenAipNavaidTypeLabel(n.type) : 'Funkfeuer', radioKind: GARadioTuningCore.navaidKind(typeof getOpenAipNavaidTypeLabel === 'function' ? getOpenAipNavaidTypeLabel(n.type) : ''), routeDist: distancePointToRouteNm(lat, lon, route) };
                    })
                    .filter(n => n.radioKind && Number.isFinite(n.lat) && Number.isFinite(n.lon) && n.routeDist <= 12)
                    .sort((a, b) => a.routeDist - b.routeDist);
            }
            if (!commitAllowed()) return;
            entry.data = { dep, dest, airports, navaids, radioAirspaces, generatedAt: Date.now() };
            entry.updatedAt = Date.now();
        } catch (error) {
            if (commitAllowed() && error?.name !== 'AbortError') entry.error = 'Radio-Daten konnten nicht geladen werden.';
        } finally {
            if (commitAllowed()) {
                entry.loading = false;
                entry.controller = null;
                if (state.view === 'radio') render();
            }
        }
    }

    // Freiflug (keine Route, aber Live-Position): Funk der Umgebung statt der Route. Der Schluessel wechselt
    // nach etwa 6 NM, dann laedt das Menue die Umgebung neu (Tracker v716).
    const RADIO_FREE_AIRPORT_NM = 30, RADIO_FREE_NAVAID_NM = 40;
    function radioFreeOrigin() {
        return getRoutePoints().length < 2 ? getLiveAircraftPosition() : null;
    }
    function radioToolKey() {
        const origin = radioFreeOrigin();
        return origin ? `free:${origin.lat.toFixed(1)},${origin.lon.toFixed(1)}` : getRouteKey();
    }

    const RADIO_FREE_FREQ_WAIT_MS = 2500;
    async function ensureFreeRadioTool(entry, origin, key, controller, commitAllowed) {
        // Kurzes Stueck um die Position: dieselbe Luftraum-Auswahl wie entlang einer Route ergibt die
        // Lufträume, in denen das Flugzeug gerade ist (FIS, CTR, TMZ ...).
        const area = [{ lat: origin.lat, lon: origin.lon - 0.002 }, { lat: origin.lat, lon: origin.lon + 0.002 }];
        const [aptItems, navItems, airspaceItems] = await Promise.all([
            fetchRouteOpenAip('airports', routeBounds([origin], RADIO_FREE_AIRPORT_NM), 250, controller.signal).catch(() => []),
            fetchRouteOpenAip('navaids', routeBounds([origin], RADIO_FREE_NAVAID_NM), 120, controller.signal).catch(() => []),
            fetchRouteOpenAip('airspaces', routeBounds([origin], 5), 400, controller.signal).catch(() => null)
        ]);
        let radioAirspaces = null;
        if (Array.isArray(airspaceItems) && window.GANavigationWarnings?.prepareAirspaces) {
            radioAirspaces = window.GANavigationWarnings.prepareAirspaces(airspaceItems.filter(as => radioAirspaceRouteOrder(as, area) !== null));
            if (typeof fetchAirportFreq === 'function') {
                const ctrAirports = new Set(radioAirspaces.filter(as => Number(as?.type) === 4 || /\bCTR\b/i.test(as?.name || ''))
                    .map(as => radioCtrAirport(as)?.icao).filter(Boolean));
                await Promise.all(Array.from(ctrAirports).filter(icao => radioAirportNeedsFrequencyLoad(icao))
                    .map(icao => loadRadioAirportFrequencies(icao)));
            }
        }
        const airports = aptItems.map(normalizeToolAirport)
            .filter(a => a?.icao && Number.isFinite(a.lat) && Number.isFinite(a.lon))
            .map(a => ({ ...a, routeDist: navBetween(origin.lat, origin.lon, a.lat, a.lon).dist }))
            .filter(a => a.routeDist <= RADIO_FREE_AIRPORT_NM)
            .sort((a, b) => a.routeDist - b.routeDist)
            .slice(0, 12);
        // Frequenzen der Plätze kurz abwarten, damit die Liste einmal vollständig erscheint statt Platz für
        // Platz zu wachsen. Was später kommt, zeichnet die Liste gesammelt noch einmal.
        const loads = typeof fetchAirportFreq === 'function'
            ? airports.filter(a => radioAirportNeedsFrequencyLoad(a.icao)).map(a => loadRadioAirportFrequencies(a.icao).catch(() => null)) : [];
        if (loads.length) {
            let settled = false;
            const all = Promise.all(loads).then(() => { settled = true; });
            await Promise.race([all, new Promise(resolve => setTimeout(resolve, RADIO_FREE_FREQ_WAIT_MS))]);
            if (!settled) all.then(() => { if (state.view === 'radio' && commitAllowed()) window.gaChecklistRefresh?.(); });
        }
        const navaids = navItems.filter(n => n?.geometry?.coordinates).map(n => {
            const lat = Number(n.geometry.coordinates[1]), lon = Number(n.geometry.coordinates[0]);
            const typeLabel = typeof getOpenAipNavaidTypeLabel === 'function' ? getOpenAipNavaidTypeLabel(n.type) : 'Funkfeuer';
            return { name: n.name || n.identifier || 'Funkfeuer', ident: n.identifier || n.designator || '', lat, lon,
                freq: n.frequency?.value || n.frequency || n.frequencies?.[0]?.value || '', typeLabel,
                radioKind: GARadioTuningCore.navaidKind(typeLabel), routeDist: navBetween(origin.lat, origin.lon, lat, lon).dist };
        }).filter(n => n.radioKind && Number.isFinite(n.lat) && Number.isFinite(n.lon) && n.routeDist <= RADIO_FREE_NAVAID_NM)
            .sort((a, b) => a.routeDist - b.routeDist).slice(0, 8);
        if (!commitAllowed()) return;
        entry.data = { free: true, origin, area, dep: null, dest: null, airports, navaids, radioAirspaces, generatedAt: Date.now() };
        entry.updatedAt = Date.now();
    }

    function renderAirportContext(key, apt) {
        if (!apt?.icao) return '';
        const encoded = encodeURIComponent(JSON.stringify(apt));
        return state.radioAirportMenuKey === key ? `
            <div class="route-tool-context">
                <button class="checklist-mini-btn primary" type="button" data-action="nearest-direct" data-airport="${escapeAttr(encoded)}">Direct To</button>
                <button class="checklist-mini-btn" type="button" data-action="airport-info" data-airport="${escapeAttr(encoded)}">Info</button>
                <button class="checklist-mini-btn" type="button" data-action="locate-airport" data-airport="${escapeAttr(encoded)}">${tx('cl.radio.mapButton', '🔎 Karte')}</button>
            </div>
        ` : '';
    }

    function radioFrequencyHtml(value, kind) {
        // Unit suffixes belong to display fields, never to the simulator intent.
        const display = String(value == null ? '' : value).trim();
        const suffix = kind === 'ADF' ? /\s*kHz$/i : (kind === 'COM' || kind === 'NAV' ? /\s*MHz$/i : null);
        const numeric = suffix ? display.replace(suffix, '').trim() : display;
        return GARadioTuningCore.html(numeric, kind, numeric);
    }

    function renderRadioFrequencyRows(freqs, kind = 'COM') {
        return freqs.map(f => {
            const label = f.label || f.name || tx('cl.radio.frequency', 'Frequenz');
            const target = /XPDR|SQK|SQUAWK|TRANSP/i.test(label) ? 'XPDR' : kind;
            return `<div class="route-tool-freq"><span>${escapeHtml(label)}</span><b>${radioFrequencyHtml(f.value, target)}</b></div>`;
        }).join('');
    }

    function radioNavigationBadge(target) {
        const airport = typeof globalAirports !== 'undefined' && target?.icao ? globalAirports?.[target.icao] : null;
        const lat = airport?.lat ?? target?.lat, lon = airport?.lon ?? airport?.lng ?? target?.lon ?? target?.lng;
        if (lat == null || lon == null || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) return '';
        return `<span class="radio-target-nav" data-target-lat="${Number(lat)}" data-target-lon="${Number(lon)}"><span class="radio-target-distance">– NM</span><svg width="22" height="22" viewBox="0 0 20 20" aria-hidden="true" hidden><g><path d="M10 18 V2 M6.5 6 L10 2 L13.5 6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"></path></g></svg></span>`;
    }

    function updateRadioNavigationBadges() {
        if (!bodyEl) return;
        const position = getLiveAircraftPosition();
        Array.prototype.forEach.call(bodyEl.querySelectorAll('.radio-target-nav'), node => {
            const nav = position ? navBetween(position.lat, position.lon, Number(node.dataset.targetLat), Number(node.dataset.targetLon)) : null;
            const valid = nav && Number.isFinite(Number(nav.dist)) && Number.isFinite(Number(nav.brng));
            const distance = node.querySelector('.radio-target-distance');
            const text = valid ? fmtNm(nav.dist) + ' NM' : '– NM';
            if (distance.textContent !== text) distance.textContent = text;
            const arrow = node.querySelector('svg');
            arrow.style.display = valid && Number(nav.dist) > 0 ? 'block' : 'none';
            arrow.removeAttribute('hidden');
            if (valid) {
                const bearing = (Number(nav.brng) % 360 + 360) % 360;
                arrow.querySelector('g').setAttribute('transform', 'rotate(' + bearing + ' 10 10)');
                node.title = tx('cl.radio.bearing', '{deg}° zum Ziel · Norden oben', { deg: Math.round(bearing) });
            } else node.title = tx('cl.radio.noPosition', 'Keine aktuelle Flugzeugposition');
        });
    }

    function renderFreqBlock(label, apt, menuKey = '') {
        const freqs = getFreqLines(apt?.icao);
        const heading = apt?.icao ? `${txPhrase(label)} · ${apt.icao}` : txPhrase(label);
        const key = menuKey || `radio_${String(label || '').toLowerCase()}_${apt?.icao || 'none'}`;
        const canOpenMenu = !!apt?.icao;
        return `
            <div class="route-tool-section">
                ${canOpenMenu ? `
                    <button class="route-tool-airport-main route-tool-airport-main-heading" type="button" data-action="radio-airport-menu" data-key="${escapeAttr(key)}">
                        <span>
                            <span class="route-tool-section-title">${escapeHtml(heading)}</span>
                            <span class="route-tool-section-sub">${escapeHtml(txPhrase(apt?.name || ''))}</span>
                        </span>
                        ${radioNavigationBadge(apt)}<span class="checklist-tool-arrow" aria-hidden="true">›</span>
                    </button>
                    ${renderAirportContext(key, apt)}
                ` : `
                    <div class="route-tool-section-title">${escapeHtml(heading)}</div>
                    <div class="route-tool-section-sub">${escapeHtml(txPhrase(apt?.name || ''))}</div>
                `}
                ${freqs.length ? renderRadioFrequencyRows(freqs) : renderToolEmpty('Frequenzen werden automatisch geladen.')}
            </div>
        `;
    }

    // Aktuell zustaendige Stelle (v700): vom Tracker (EFB und Web mit Tracker), sonst aus der Web-Rechnung.
    function radioCurrentStation() {
        const tracker = window.gaTrackerRadioCurrent;
        if (tracker?.frequency && Date.now() - (Number(tracker.receivedAt) || 0) < 20000) return tracker;
        const pos = getLiveAircraftPosition();
        if (!pos || typeof getCurrentFrequencyInfo !== 'function') return null;
        const info = getCurrentFrequencyInfo(pos.lat, pos.lon, Number(window.lastLiveGpsPos?.alt));
        const match = /(\d{3}[.,]\d{1,3})/.exec(String(info?.value || ''));
        return match ? { frequency: match[1].replace(',', '.'), name: '' } : null;
    }
    function radioRowIsCurrent(row, current) {
        if (!current) return false;
        const same = (a, b) => Number(String(a).replace(',', '.').replace(/\s*MHz$/i, '')) === Number(String(b).replace(',', '.'));
        if (!(row.frequencies || []).some(f => same(f.value, current.frequency))) return false;
        return !current.name || String(row.title || '').trim().toUpperCase() === String(current.name).trim().toUpperCase();
    }
    window.gaChecklistRadioCurrentChanged = function() {
        if (isDrawerOpen() && state.view === 'radio') render();
    };

    function renderRadioTool() {
        setTitle('Radio');
        const entry = toolState.radio;
        const data = entry.data;
        const free = data?.free === true;
        const airRows = data?.trackerEnroute || (free ? airspaceFreqRows(data.radioAirspaces || [], data.area)
            : airspaceFreqRows(data?.radioAirspaces || activeAirspaces));
        // Im Freiflug zeigt das Abstandsschild rechts schon die Entfernung vom Flugzeug; keine zweite Zeile.
        const distMeta = nm => free ? '' : tx('cl.radio.offRoute', '{nm} NM neben Route', { nm });
        const currentStation = radioCurrentStation();
        bodyEl.innerHTML = `
            <div class="route-tool-radio-page">
            ${toolTopline('radio')}
            ${entry.error ? `<div class="route-tool-warning">${escapeHtml(entry.error)}</div>` : ''}
            ${free ? `<div class="route-tool-row-meta">${escapeHtml(tx('cl.radio.freeHint', 'Keine Route geplant: Frequenzen rund um das Flugzeug.'))}</div>` : ''}
            ${data && !free ? renderFreqBlock('Start', data.dep, `radio_start_${data.dep?.icao || 'none'}`) : ''}
            <div class="route-tool-section">
                <div class="route-tool-section-title">${free ? escapeHtml(tx('cl.radio.airspacesHere', 'Lufträume hier / FIS')) : 'Enroute / FIS'}</div>
                ${airRows.length ? airRows.map(r => `
                    <div class="route-tool-row route-tool-radio-airspace${radioRowIsCurrent(r, currentStation) ? ' route-tool-radio-current' : ''}">
                        <div class="radio-airspace-heading">
                            <div class="route-tool-row-main">
                                <div class="route-tool-row-title">${escapeHtml(r.title)}</div>
                                <div class="route-tool-row-meta">${radioRowIsCurrent(r, currentStation) ? `<b class="route-tool-radio-now">${escapeHtml(tx('cl.radio.now', 'Jetzt zuständig'))}</b> · ` : ''}${escapeHtml(r.meta)}</div>
                            </div>
                            ${locateButton('locate-radio-airspace', `data-as-idx="${escapeAttr(r.idx)}"`, 'Luftraum auf Karte zeigen')}
                        </div>
                        <div class="route-tool-radio-freqs">${renderRadioFrequencyRows(r.frequencies)}</div>
                    </div>
                `).join('') : renderToolEmpty(entry.loading ? 'Lufträume/FIS werden geladen...' : 'Keine Enroute-Frequenzen gefunden.')}
            </div>
            <div class="route-tool-section">
                <div class="route-tool-section-title">${free ? tx('cl.radio.airportsNear', 'Plätze in der Umgebung') : tx('cl.radio.airportsAlong', 'Plätze entlang der Route')}</div>
                ${data?.airports?.length ? data.airports.map(a => {
                    const freqs = getFreqLines(a.icao);
                    const key = `radio_${a.icao}_${Math.round(a.routeDist * 10)}`;
                    const open = state.radioAirportMenuKey === key;
                    return `<div class="route-tool-row route-tool-radio-airport">
                        <button class="route-tool-airport-main" type="button" data-action="radio-airport-menu" data-key="${escapeAttr(key)}">
                            <span>
                                <span class="route-tool-row-title">${escapeHtml(a.icao)} · ${escapeHtml(a.name)}</span>
                                ${free ? '' : `<span class="route-tool-row-meta">${distMeta(fmtNm(a.routeDist))}</span>`}
                            </span>
                            ${radioNavigationBadge(a)}<span class="checklist-tool-arrow" aria-hidden="true">›</span>
                        </button>
                        ${freqs.length ? `<div class="route-tool-radio-freqs">${renderRadioFrequencyRows(freqs)}</div>` : `<div class="route-tool-row-meta">${tx('cl.radio.freqOnDemand', 'Frequenzen werden bei Bedarf geladen.')}</div>`}
                        ${open ? renderAirportContext(key, a) : ''}
                    </div>`;
                }).join('') : renderToolEmpty(entry.loading ? 'Nahe Plätze werden geladen...' : 'Keine nahen Plätze gefunden.')}
            </div>
            <div class="route-tool-section">
                <div class="route-tool-section-title">${tx('cl.radio.navaids', 'Funkfeuer')}</div>
                ${data?.navaids?.length ? data.navaids.map(n => `<div class="route-tool-row"><div class="route-tool-row-title radio-target-title"><span>${escapeHtml((n.typeLabel || tx('cl.radio.navaid', 'Funkfeuer')).replace(/^DVOR/, 'VOR'))} ${escapeHtml(n.ident || '')} ${escapeHtml(n.name)}</span>${radioNavigationBadge(n)}</div>${free ? '' : `<div class="route-tool-row-meta">${distMeta(fmtNm(n.routeDist))}</div>`}${n.freq ? renderRadioFrequencyRows([{label: tx('cl.radio.frequency', 'Frequenz'), value: n.freq}], n.radioKind) : ''}</div>`).join('') : renderToolEmpty(entry.loading ? 'Funkfeuer werden geladen...' : 'Keine Funkfeuer entlang der Route gefunden.')}
            </div>
            ${data ? (free ? '' : renderFreqBlock('Ziel', data.dest, `radio_dest_${data.dest?.icao || 'none'}`)) : renderToolEmpty(entry.loading ? 'Radio-Daten werden geladen...' : 'Keine Radio-Daten.')}
            </div>
        `;
        updateRadioNavigationBadges();
    }

    function refreshVisiblePlaceDetails() {
        if (isDrawerOpen() && (state.view === 'place' || state.view === 'airport-info')) render();
    }

    function ensurePlaceTool(force = false) {
        const key = `${getCurrentAirport('dep').icao}|${getCurrentAirport('dest').icao}|${getRouteKey()}`;
        const entry = toolState.place;
        if (!force && isCacheFresh(entry, key, TOOL_CACHE_TTL_MS)) return;
        entry.key = key;
        entry.updatedAt = Date.now();
        entry.data = { dep: getCurrentAirport('dep'), dest: getCurrentAirport('dest') };
        const airports = [entry.data.dep, entry.data.dest].filter(a => a?.icao && /^[A-Z0-9]{4}$/.test(a.icao));
        airports.forEach((apt, idx) => {
            if (typeof fetchAirportFreq === 'function' && !getFreqLines(apt.icao).length) fetchAirportFreq(apt.icao, null, idx === 0 ? 'dep' : 'dest').catch(() => null).then(() => refreshVisiblePlaceDetails());
            if (typeof fetchRunwayDetails === 'function' && !getRunwayText(apt.icao) && Number.isFinite(apt.lat) && Number.isFinite(apt.lon)) {
                const id = `routeToolHiddenRwy_${apt.icao}`;
                let hidden = document.getElementById(id);
                if (!hidden) {
                    hidden = document.createElement('div');
                    hidden.id = id;
                    hidden.style.display = 'none';
                    document.body.appendChild(hidden);
                }
                fetchRunwayDetails(apt.lat, apt.lon, id, apt.icao).catch(() => null).then(() => refreshVisiblePlaceDetails());
            }
        });
    }

    function placeMapId(label, apt) {
        const raw = `${label}_${apt?.icao || apt?.name || ''}_${Number(apt?.lat || 0).toFixed(3)}_${Number(apt?.lon || 0).toFixed(3)}`;
        return `routeToolMap_${raw.replace(/[^\w-]/g, '_')}`;
    }

    function placeWeatherId(label, apt) {
        const raw = `${label}_${apt?.icao || apt?.name || ''}_${Number(apt?.lat || 0).toFixed(3)}_${Number(apt?.lon || 0).toFixed(3)}`;
        return `routeToolWx_${raw.replace(/[^\w-]/g, '_')}`;
    }

    function getPlaceMapState() {
        const fallback = { sat: false, vfr: true };
        try {
            const value = localStorage.getItem(PLACE_MAP_MODE_KEY);
            if (!value) return fallback;
            if (value === 'sat') return { sat: true, vfr: true };
            if (value === 'vfr') return fallback;
            const parsed = JSON.parse(value);
            return {
                sat: !!parsed?.sat,
                vfr: parsed?.vfr !== false
            };
        } catch (_) {
            return fallback;
        }
    }

    function setPlaceMapState(nextState) {
        const state = {
            sat: !!nextState?.sat,
            vfr: nextState?.vfr !== false
        };
        try { localStorage.setItem(PLACE_MAP_MODE_KEY, JSON.stringify(state)); } catch (_) {}
        miniMaps.forEach(entry => setPlaceMapEntryState(entry, state));
        if (expandedPlaceMap) setPlaceMapEntryState(expandedPlaceMap, state);
        updatePlaceMapModeButtons(state);
    }

    function togglePlaceMapLayer(layer) {
        const state = getPlaceMapState();
        if (layer === 'sat') state.sat = !state.sat;
        else state.vfr = !state.vfr;
        setPlaceMapState(state);
    }

    function updatePlaceMapModeButtons(state = getPlaceMapState()) {
        if (!bodyEl) return;
        bodyEl.querySelectorAll('[data-action="place-map-layer"]').forEach(btn => {
            const active = btn.dataset.layer === 'sat' ? !!state.sat : !!state.vfr;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        if (expandedPlaceMapEl) {
            expandedPlaceMapEl.querySelectorAll('[data-place-map-modal-layer]').forEach(btn => {
                const active = btn.dataset.placeMapModalLayer === 'sat' ? !!state.sat : !!state.vfr;
                btn.classList.toggle('is-active', active);
                btn.setAttribute('aria-pressed', active ? 'true' : 'false');
            });
        }
    }

    function makePlaceMapLayers() {
        if (typeof L === 'undefined') return null;
        return {
            topo: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
                attribution: 'OpenTopoMap',
                maxZoom: 17
            }),
            sat: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
                attribution: 'Esri',
                maxZoom: 18
            }),
            aero: L.tileLayer('https://nwy-tiles-api.prod.newaydata.com/tiles/{z}/{x}/{y}.png?path=latest/aero/latest', {
                attribution: 'AeroData / NewayData',
                opacity: 0.68,
                maxNativeZoom: 12,
                maxZoom: 17
            })
        };
    }

    function setPlaceMapEntryState(entry, state = getPlaceMapState()) {
        if (!entry?.map || !entry.layers) return;
        const { map, layers } = entry;
        [layers.topo, layers.sat, layers.aero].forEach(layer => {
            if (layer && map.hasLayer(layer)) map.removeLayer(layer);
        });
        if (state.sat) {
            layers.sat.addTo(map);
        } else {
            layers.topo.addTo(map);
        }
        if (state.vfr) {
            layers.aero.addTo(map);
        }
        entry.state = { sat: !!state.sat, vfr: !!state.vfr };
    }

    function destroyPlaceMiniMaps() {
        miniMaps.forEach(entry => {
            try { entry.map.remove(); } catch (_) {}
        });
        miniMaps.clear();
    }

    function buildPlaceLeafletMap(el, apt, options = {}) {
        if (!el || typeof L === 'undefined') return null;
        const lat = Number(apt?.lat ?? el.dataset.lat);
        const lon = Number(apt?.lon ?? el.dataset.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
            el.textContent = tx('cl.place.noMapPosition', 'Keine Kartenposition');
            return null;
        }
        const interactive = !!options.interactive;
        el.textContent = '';
        const map = L.map(el, {
            zoomControl: interactive,
            dragging: interactive,
            scrollWheelZoom: interactive,
            doubleClickZoom: interactive,
            boxZoom: interactive,
            keyboard: interactive,
            tap: interactive,
            attributionControl: false,
            zoomAnimation: false,
            fadeAnimation: false
        });
        const layers = makePlaceMapLayers();
        if (!layers) {
            el.textContent = tx('cl.place.mapUnavailable', 'Karte nicht verfügbar');
            return null;
        }
        const entry = { map, layers, state: getPlaceMapState(), apt };
        setPlaceMapEntryState(entry, getPlaceMapState());
        L.circleMarker([lat, lon], {
            radius: options.markerRadius || 6,
            color: '#101820',
            weight: 2,
            fillColor: '#ffda3a',
            fillOpacity: 1
        }).addTo(map);
        map.setView([lat, lon], options.zoom || 13);
        const resizeTimer = setTimeout(() => { if (el.isConnected) map.invalidateSize({ animate: false, pan: false }); }, 80);
        map.once('unload', () => clearTimeout(resizeTimer));
        return entry;
    }

    function initPlaceMiniMaps() {
        if (!bodyEl) return;
        bodyEl.querySelectorAll('.route-tool-place-map-host[data-airport]').forEach(el => {
            if (!el.id || miniMaps.has(el.id)) return;
            const apt = decodeAirportDataset(el);
            const entry = buildPlaceLeafletMap(el, apt, { zoom: 13, markerRadius: 5 });
            if (entry) miniMaps.set(el.id, entry);
        });
        updatePlaceMapModeButtons();
    }

    function closeExpandedPlaceMap() {
        if (expandedPlaceMap) {
            try { expandedPlaceMap.map.remove(); } catch (_) {}
        }
        expandedPlaceMap = null;
        if (expandedPlaceMapEl) expandedPlaceMapEl.remove();
        expandedPlaceMapEl = null;
    }

    function openExpandedPlaceMap(apt) {
        if (!apt) return;
        closeExpandedPlaceMap();
        const title = `${apt.icao || tx('cl.tool.place', 'Platz')} · ${apt.name || tx('cl.place.map', 'Karte')}`;
        const wrapper = document.createElement('div');
        wrapper.className = 'route-tool-map-modal';
        wrapper.innerHTML = `
            <div class="route-tool-map-modal-panel" role="dialog" aria-modal="true" aria-label="${escapeAttr(title)}">
                <div class="route-tool-map-modal-head">
                    <div>
                        <div class="route-tool-place-label">${tx('cl.place.mapSection', 'Kartenausschnitt')}</div>
                        <div class="route-tool-place-title">${escapeHtml(title)}</div>
                    </div>
                    <div class="route-tool-map-modal-actions">
                        <button class="route-tool-map-toggle" type="button" data-place-map-modal-layer="vfr">VFR</button>
                        <button class="route-tool-map-toggle" type="button" data-place-map-modal-layer="sat">Sat</button>
                        <button class="route-tool-map-close" type="button" aria-label="${tx('cl.place.closeMap', 'Karte schließen')}">${tx('cl.close', 'Schließen')}</button>
                    </div>
                </div>
                <div id="routeToolExpandedPlaceMap" class="route-tool-expanded-map"></div>
            </div>
        `;
        document.body.appendChild(wrapper);
        expandedPlaceMapEl = wrapper;
        const mapHost = wrapper.querySelector('#routeToolExpandedPlaceMap');
        expandedPlaceMap = buildPlaceLeafletMap(mapHost, apt, { interactive: true, zoom: 14, markerRadius: 7 });
        ['pointerdown', 'wheel', 'keydown'].forEach(type => wrapper.addEventListener(type, resetDrawerIdleTimer, { passive: true }));
        wrapper.addEventListener('click', (event) => {
            if (event.target === wrapper || event.target.closest('.route-tool-map-close')) {
                closeExpandedPlaceMap();
                return;
            }
            const layerButton = event.target.closest('[data-place-map-modal-layer]');
            if (layerButton) {
                togglePlaceMapLayer(layerButton.dataset.placeMapModalLayer);
            }
        });
        updatePlaceMapModeButtons();
    }

    function placeCard(label, apt, detailAction = true) {
        const coords = Number.isFinite(apt?.lat) && Number.isFinite(apt?.lon) ? `${apt.lat.toFixed(4)}, ${apt.lon.toFixed(4)}` : '—';
        const freqs = airportDisplayFrequencies(apt).slice(0, 5);
        const rwy = airportDisplayRunways(apt);
        const rwyRows = parseRunwayRows(rwy);
        const aip = getAipUrlForAirport(apt);
        const mapId = placeMapId(label, apt);
        const wxId = placeWeatherId(label, apt);
        const hasCoords = Number.isFinite(apt?.lat) && Number.isFinite(apt?.lon);
        const encoded = encodeURIComponent(JSON.stringify(apt || {}));
        const mapState = getPlaceMapState();
        return `
            <div class="route-tool-place-card">
                <div class="route-tool-place-head">
                    <div>
                        <div class="route-tool-place-label">${escapeHtml(txPhrase(label))}</div>
                        <div class="route-tool-place-title">${escapeHtml(apt?.icao || '—')} · ${escapeHtml(txPhrase(apt?.name || '—'))}</div>
                    </div>
                    ${detailAction && apt?.icao ? `<button class="checklist-mini-btn route-tool-inline-btn" type="button" data-action="airport-info" data-airport="${escapeAttr(encoded)}">Info</button>` : ''}
                </div>
                <div class="route-tool-place-visual">
                    <div class="route-tool-place-map-shell">
                        <div class="route-tool-place-map-toolbar">
                            <button class="route-tool-map-toggle ${mapState.vfr ? 'is-active' : ''}" type="button" data-action="place-map-layer" data-layer="vfr" aria-pressed="${mapState.vfr ? 'true' : 'false'}">VFR</button>
                            <button class="route-tool-map-toggle ${mapState.sat ? 'is-active' : ''}" type="button" data-action="place-map-layer" data-layer="sat" aria-pressed="${mapState.sat ? 'true' : 'false'}">Sat</button>
                            ${hasCoords ? `<button class="route-tool-map-expand" type="button" data-action="place-map-expand" data-airport="${escapeAttr(encoded)}" aria-label="${tx('cl.place.enlargeMap', 'Karte vergrößern')}">⛶</button>` : ''}
                        </div>
                        <div id="${escapeAttr(mapId)}" class="route-tool-mini-map route-tool-place-map-host" data-airport="${escapeAttr(encoded)}" data-lat="${escapeAttr(apt?.lat)}" data-lon="${escapeAttr(apt?.lon)}">
                            <span>${hasCoords ? tx('cl.place.mapLoading', 'Karte lädt…') : tx('cl.place.noMapPosition', 'Keine Kartenposition')}</span>
                        </div>
                    </div>
                </div>
                <div data-place-details>
                <div class="route-tool-place-block">
                    <div class="route-tool-place-block-title">${tx('cl.place.frequencies', 'Frequenzen')}</div>
                    ${freqs.length ? `<div class="route-tool-frequency-chips">${freqs.map(f => `<span>${escapeHtml(f.label)} <b>${GARadioTuningCore.html(f.value, /XPDR|SQK|SQUAWK|TRANSP/i.test(f.label) ? 'XPDR' : 'COM')}</b></span>`).join('')}</div>` : renderToolEmpty('Keine Frequenzen im Cache.')}
                </div>
                <div class="route-tool-place-block">
                    <div class="route-tool-place-block-title">${tx('cl.place.runways', 'Pisten')}</div>
                    ${rwyRows.length ? rwyRows.map(row => `<div class="route-tool-runway-row"><span>${escapeHtml(row.ident)}</span><b>${escapeHtml(row.detail || tx('cl.place.detailsOpen', 'Details offen'))}</b></div>`).join('') : renderToolEmpty('Keine Pistendaten im Cache.')}
                </div>
                </div>
                    <div class="route-tool-place-facts">
                        <div class="route-tool-place-chip"><span>${tx('cl.place.coordinates', 'Koordinaten')}</span><b>${escapeHtml(coords)}</b></div>
                        <div class="route-tool-place-chip"><span>Elevation</span><b>${apt?.elevation != null ? `${Math.round(apt.elevation)} ft` : '—'}</b></div>
                    </div>
                <div class="route-tool-place-block">
                    <div class="route-tool-place-block-title">${tx('cl.tool.weather', 'Wetter')}</div>
                    <div id="${escapeAttr(wxId)}" class="route-tool-weather-widget" data-airport="${escapeAttr(encoded)}">${tx('cl.place.weatherOnDemand', 'Wetter lädt bei Bedarf…')}</div>
                </div>
                ${aip ? `<a class="route-tool-link" data-action="airport-aip" data-airport="${escapeAttr(encoded)}" href="${escapeAttr(aip)}" target="_blank" rel="noopener noreferrer">${tx('cl.place.openAip', 'AIP öffnen ↗')}</a>` : ''}
            </div>
        `;
    }

    function renderPlaceEnhancements() {
        initPlaceMiniMaps();
        Array.from(bodyEl.querySelectorAll('.route-tool-weather-widget')).forEach(el => {
            if (el.dataset.loaded === 'true') return;
            const airport = decodeAirportDataset(el);
            if (typeof loadMetarWidget === 'function') {
                el.dataset.loaded = 'true';
                loadMetarWidget(airport?.icao || null, el.id, airport?.lat, airport?.lon, true,
                    { airport, responsiveEmbed:true, skipRunwayWait:true });
            }
        });
    }

    function renderPlaceBody(html) {
        const draft = document.createElement('div');
        draft.innerHTML = html;
        const key = state.view + '|' + Array.from(draft.querySelectorAll('.route-tool-mini-map')).map(el => el.id).join('|');
        if (placeRenderKey !== key || !bodyEl.querySelector('.route-tool-place-card')) {
            destroyPlaceMiniMaps();
            bodyEl.innerHTML = html;
            placeRenderKey = key;
            return;
        }
        const oldCards = bodyEl.querySelectorAll('.route-tool-place-card');
        draft.querySelectorAll('.route-tool-place-card').forEach((card, index) => {
            const current = oldCards[index];
            ['.route-tool-place-head', '.route-tool-place-facts', '[data-place-details]'].forEach(selector => {
                const oldNode = current.querySelector(selector), newNode = card.querySelector(selector);
                if (oldNode && newNode && oldNode.innerHTML !== newNode.innerHTML) oldNode.innerHTML = newNode.innerHTML;
            });
        });
    }

    function renderPlaceTool() {
        setTitle('Platz');
        ensurePlaceTool(false);
        const data = toolState.place.data || { dep: getCurrentAirport('dep'), dest: getCurrentAirport('dest') };
        // Freiflug: der naechste Platz zum Flugzeug vorn, aus Nearest (gleiche Abfrage, gleicher Speicher).
        let nearestCard = '';
        if (freeFlightOrigin()) {
            const nearest = toolState.nearest.data?.airports?.[0];
            if (!nearest) ensureNearestTool(false).then(() => { if (state.view === 'place') render(); });
            else if (nearest.icao !== data.dep?.icao) nearestCard = placeCard('Nächster Platz', nearest);
        }
        renderPlaceBody(`
            ${toolTopline('place')}
            ${nearestCard}
            ${placeCard('Start', data.dep)}
            ${placeCard('Ziel', data.dest)}
        `);
        setTimeout(renderPlaceEnhancements, 0);
    }

    async function ensureNearestTool(force = false) {
        const origin = getLiveAircraftPosition();
        const entry = toolState.nearest;
        if (!origin) {
            abortToolRequest('nearest');
            entry.data = null;
            entry.error = 'Keine frische Live-Position. Nearest nutzt bewusst nicht die Karte als Ersatz für das Flugzeug.';
            entry.loading = false;
            if (state.view === 'nearest') render();
            return;
        }
        const originKey = `${origin.lat.toFixed(2)},${origin.lon.toFixed(2)}`;
        const movedNm = entry.origin ? navBetween(entry.origin.lat, entry.origin.lon, origin.lat, origin.lon).dist : Infinity;
        const key = `nearest:${originKey}`;
        if (!force && isCacheFresh(entry, entry.key, NEAREST_CACHE_TTL_MS) && movedNm < NEAREST_MOVE_REFRESH_NM) return;
        if (entry.loading && !force) return;
        abortToolRequest('nearest');
        entry.loading = true;
        entry.key = key;
        entry.origin = origin;
        entry.error = '';
        entry.controller = window.gaChecklistHost?.createAbortController?.() || new AbortController();
        if (state.view === 'nearest') render();
        try {
            const b = routeBounds([{ lat: origin.lat, lon: origin.lon }], NEAREST_RADIUS_NM);
            const items = await fetchRouteOpenAip('airports', b, 250, entry.controller.signal);
            const airports = items.map(normalizeToolAirport)
                .filter(a => a?.icao && Number.isFinite(a.lat) && Number.isFinite(a.lon))
                .map(a => ({ ...a, nav: navBetween(origin.lat, origin.lon, a.lat, a.lon) }))
                .filter(a => a.nav.dist <= NEAREST_RADIUS_NM)
                .sort((a, b) => a.nav.dist - b.nav.dist)
                .slice(0, 30);
            entry.data = { origin, airports, generatedAt: Date.now() };
            entry.updatedAt = Date.now();
        } catch (error) {
            if (error?.name !== 'AbortError') entry.error = 'Nearest konnte nicht geladen werden.';
        } finally {
            entry.loading = false;
            entry.controller = null;
            if (state.view === 'nearest') render();
        }
    }

    function airportDisplayRunways(apt) {
        return (typeof formatOpenAipAirportRunways === 'function' ? formatOpenAipAirportRunways(apt) : '') || getRunwayText(apt?.icao);
    }

    function airportDisplayFrequencies(apt) {
        const cached = getFreqLines(apt?.icao);
        return cached.length ? cached : (apt?.frequencies || []).filter(f => f && f.value).map(f => ({ label: f.name || f.label || 'Freq', value: f.value }));
    }

    function nearestAirportDetails(apt) {
        const rows = parseRunwayRows(airportDisplayRunways(apt));
        const runways = rows.map(row => {
            const match = row.ident.match(/^(0?[1-9]|[12]\d|3[0-6])([LRC]?)(?:\/(0?[1-9]|[12]\d|3[0-6])([LRC]?))?$/i);
            if (!match) return `<span>${escapeHtml(row.ident)}</span>`;
            const number = Number(match[1]);
            const first = ('0' + number).slice(-2) + match[2].toUpperCase();
            const label = match[3] ? first + '/' + ('0' + Number(match[3])).slice(-2) + (match[4] || '').toUpperCase() : first;
            // Approximate magnetic axis from the designator; north is up.
            const radians = number * 10 * Math.PI / 180;
            const dx = Math.sin(radians) * 13, dy = Math.cos(radians) * 13;
            return `<span class="route-tool-nearest-runway"><svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><line x1="${16-dx}" y1="${16+dy}" x2="${16+dx}" y2="${16-dy}" stroke="currentColor" stroke-width="1.5" /></svg><b>${escapeHtml(label)}</b></span>`;
        }).join('');
        const freqs = airportDisplayFrequencies(apt);
        return `<span class="route-tool-nearest-details"><span class="route-tool-nearest-runways">${runways || tx('cl.nearest.noRunways', 'Pisten: keine Angaben')}</span><span class="route-tool-nearest-frequencies">${freqs.length ? freqs.map(f => `<span class="route-tool-nearest-frequency">${escapeHtml(f.label)} <b>${GARadioTuningCore.html(f.value, /XPDR|SQK|SQUAWK|TRANSP/i.test(f.label) ? 'XPDR' : 'COM')}</b></span>`).join('') : tx('cl.nearest.noFrequency', 'Frequenz: keine Angaben')}</span></span>`;
    }

    let nextAirportSelection = null;
    const nextAirportRequests = new Map();

    function requestNextAirportDetails(apt) {
        const request = (kind, load) => {
            const key = kind + ':' + apt.icao;
            if (Date.now() - (nextAirportRequests.get(key) || 0) < TOOL_CACHE_TTL_MS) return;
            nextAirportRequests.set(key, Date.now());
            Promise.resolve().then(load).catch(() => null).then(() => {
                if (nextAirportSelection) window.gaUpdateNextWaypointAirportInfo(...nextAirportSelection);
            });
        };
        if (!airportDisplayFrequencies(apt).length && typeof fetchAirportFreq === 'function') {
            request('freq', () => fetchAirportFreq(apt.icao, null, null));
        }
        if (!airportDisplayRunways(apt) && typeof fetchRunwayDetails === 'function') {
            request('runways', () => {
                const id = 'routeToolHiddenRwy_' + apt.icao;
                if (!document.getElementById(id)) {
                    const hidden = document.createElement('div');
                    hidden.id = id;
                    hidden.hidden = true;
                    document.body.appendChild(hidden);
                }
                return fetchRunwayDetails(apt.lat, apt.lon, id, apt.icao);
            });
        }
    }

    // Shared by standalone telemetry and tracker-hosted EFB/Toolbar telemetry.
    // The first departure and final destination qualify; enroute airports do not.
    window.gaUpdateNextWaypointAirportInfo = function(wp, index, count) {
        const box = document.getElementById('liveNextWpBox');
        const node = document.getElementById('nextWpAirportDetails');
        if (!box || !node) return false;
        const apt = getCurrentAirport(index === 0 ? 'dep' : 'dest');
        const lon = Number(wp?.lon ?? wp?.lng);
        const waypointCode = String(wp?.icao || wp?.icaoCode || wp?.name || wp?.id || '').trim().toUpperCase();
        const matchesAirport = waypointCode === apt.icao
            || (Math.abs(Number(wp?.lat) - apt.lat) < 0.0001 && Math.abs(lon - apt.lon) < 0.0001);
        const eligible = !!wp && count >= 2 && (index === 0 || index === count - 1)
            && /^[A-Z0-9]{4}$/.test(apt.icao)
            && Number.isFinite(apt.lat) && Number.isFinite(apt.lon)
            && matchesAirport;
        nextAirportSelection = eligible ? [wp, index, count] : null;
        node.hidden = !eligible;
        box.classList.toggle('has-airport-details', eligible);
        if (!eligible) {
            if (node.innerHTML) node.innerHTML = '';
            node._gaAirportDetailsHtml = '';
            return false;
        }
        const html = nearestAirportDetails(apt);
        if (node._gaAirportDetailsHtml !== html) {
            node.innerHTML = html;
            node._gaAirportDetailsHtml = html;
        }
        requestNextAirportDetails(apt);
        return true;
    };

    function renderNearestTool() {
        setTitle('Nearest');
        const entry = toolState.nearest;
        const airports = entry.data?.airports || [];
        const list = entry.error && !entry.loading ? ''
            : airports.length ? airports.map((apt, index) => {
            const key = `${apt.icao}_${index}`;
            const open = state.nearestMenuKey === key;
            const encoded = encodeURIComponent(JSON.stringify(apt));
            return `
                <div class="route-tool-nearest">
                    <button class="route-tool-nearest-main" type="button" data-action="nearest-menu" data-key="${escapeAttr(key)}">
                        <span>
                            <span class="route-tool-row-title">${escapeHtml(apt.icao)} · ${escapeHtml(apt.name)}</span>
                            <span class="route-tool-row-meta">${fmtNm(apt.nav.dist)} NM · ${apt.nav.brng}° ${compassFromBearing(apt.nav.brng)}</span>
                            ${nearestAirportDetails(apt)}
                        </span>
                        <span class="checklist-tool-arrow" aria-hidden="true">›</span>
                    </button>
                    ${open ? `
                        <div class="route-tool-context">
                            <button class="checklist-mini-btn primary" type="button" data-action="nearest-direct" data-airport="${escapeAttr(encoded)}">Direct To</button>
                            <button class="checklist-mini-btn" type="button" data-action="airport-info" data-airport="${escapeAttr(encoded)}">Info</button>
                            <button class="checklist-mini-btn" type="button" data-action="locate-airport" data-airport="${escapeAttr(encoded)}">${tx('cl.radio.mapButton', '🔎 Karte')}</button>
                        </div>
                    ` : ''}
                </div>
            `;
        }).join('') : renderToolEmpty(entry.loading ? 'Nearest wird geladen...' : 'Keine Flugplätze im Umkreis von 50 NM gefunden.');
        bodyEl.innerHTML = `
            ${toolTopline('nearest')}
            ${entry.error && !entry.loading ? `<div class="route-tool-warning">${escapeHtml(txPhrase(entry.error))}</div>` : ''}
            <div class="route-tool-list">${list}</div>
        `;
    }

    function decodeAirportDataset(button) {
        try {
            return normalizeToolAirport(JSON.parse(decodeURIComponent(button.dataset.airport || '')));
        } catch (_) {
            return null;
        }
    }

    function renderAirportInfoTool() {
        setTitle('Platz Info');
        const apt = state.placeInfoAirport;
        if (!apt) {
            state.view = 'place';
            renderPlaceTool();
            return;
        }
        ensurePlaceTool(false);
        renderPlaceBody(`
            <div class="checklist-topline route-tool-topline">
                <button class="checklist-back-btn" type="button" data-action="open-tool" data-tool="${escapeAttr(state.placeInfoReturn || 'place')}">${tx('cl.back', 'Zurück')}</button>
                <button class="checklist-action-btn" type="button" data-action="nearest-direct" data-airport="${escapeAttr(encodeURIComponent(JSON.stringify(apt)))}">Direct To</button>
            </div>
            ${placeCard('Info', apt, false)}
        `);
        setTimeout(renderPlaceEnhancements, 0);
    }

    // EFB only: the tracker fetches cloud checklists when the list opens or on the button.
    let hostChecklistRefreshAt = 0;
    function refreshHostChecklists(trigger) {
        const host = window.gaChecklistHost;
        if (!host?.refreshChecklists) return;
        const now = Date.now();
        if (trigger !== 'button' && now - hostChecklistRefreshAt < 2 * 60 * 1000) return;
        hostChecklistRefreshAt = now;
        if (trigger === 'button') setStatus('Checklisten werden aus der Cloud geholt …');
        Promise.resolve(host.refreshChecklists(trigger)).then(result => {
            if (trigger !== 'button') return;
            if (!result?.ok) setStatus('Cloud-Abruf fehlgeschlagen. Der letzte Stand bleibt erhalten.', 'warn');
            else if (result.status === 'app-authority') setStatus('Checklisten kommen gerade direkt aus der verbundenen App.', 'good');
            else if (result.status === 'recent') setStatus('Gerade erst aktualisiert.', 'good');
            else setStatus('Checklisten aktualisiert.', 'good');
        }).catch(() => {
            if (trigger === 'button') setStatus('Tracker nicht erreichbar.', 'warn');
        });
    }

    function renderList() {
        setTitle('Checklists');
        const cards = visibleChecklists().map(checklist => {
            const progress = checkedCount(checklist.id);
            const total = itemCount(checklist);
            const badge = checklist.published && checklist.source === 'custom'
                ? '<span class="checklist-badge">PUBLIC</span>'
                : (checklist.source === 'community' ? '<span class="checklist-badge">LIVE</span>' : '');
            return `
                <div class="checklist-list-card ${checklist.source === 'builtin' ? 'is-builtin' : ''}">
                    <button class="checklist-list-main" type="button" data-action="open-checklist" data-id="${escapeAttr(checklist.id)}">
                        <span class="checklist-list-title">${escapeHtml(checklist.title)}${badge}</span>
                        <span class="checklist-list-meta">${sourceLabel(checklist)} · ${tx('cl.list.meta', '{chapters} Kapitel · {items} Punkte', { chapters: checklist.chapters.length, items: itemCount(checklist) })} · ${progress}/${total}</span>
                    </button>
                </div>
            `;
        }).join('') || `<div class="checklist-manager-empty">${tx('cl.list.empty', 'Keine Checklisten sichtbar. Im Zahnrad-Menü kannst du Listen einblenden.')}</div>`;
        bodyEl.innerHTML = `
            <div class="checklist-topline">
                <button class="checklist-back-btn" type="button" data-action="home">${tx('cl.back', 'Zurück')}</button>
                <button class="checklist-action-btn primary" type="button" data-action="new">${tx('cl.list.new', 'Neue Checkliste')}</button>
                <button class="checklist-action-btn" type="button" data-action="import-open">Import</button>
                <button class="checklist-icon-btn" type="button" data-action="manager" title="${tx('cl.list.manage', 'Checklists verwalten')}">⚙</button>
                ${window.gaChecklistHost?.refreshChecklists ? `<button class="checklist-icon-btn" type="button" data-action="checklist-cloud-refresh" title="${tx('cl.list.cloudRefresh', 'Checklisten aus der Cloud aktualisieren')}">↻</button>` : ''}
            </div>
            <div class="checklist-list">${cards}</div>
        `;
        maybePullCommunity(false);
    }

    function renderManager() {
        setTitle('Checklist Auswahl');
        const builtinRows = localizedBuiltins().map(checklist => managerRow(checklist, 'toggle-visible')).join('');
        const ownRows = customLists.length
            ? customLists.map(checklist => managerRow(checklist, 'toggle-visible')).join('')
            : `<div class="checklist-manager-empty">${tx('cl.manager.noOwn', 'Noch keine eigenen Checklisten.')}</div>`;
        const visibleRows = visibleChecklists().map((checklist, index, arr) => reorderRow(checklist, index, arr.length)).join('')
            || `<div class="checklist-manager-empty">${tx('cl.manager.noVisible', 'Keine sichtbaren Checklisten.')}</div>`;
        const ownIds = customCommunityIds();
        const communityRows = communityMeta.filter(meta => !ownIds.has(meta.id)).map(meta => {
            const subscribed = !!communitySubscriptions[meta.id];
            return `
                <div class="checklist-manager-row">
                    <input type="checkbox" data-action="toggle-community-sub" data-id="${escapeAttr(meta.id)}" ${subscribed ? 'checked' : ''}>
                    <div class="checklist-manager-main">
                        <div class="checklist-manager-name">${escapeHtml(meta.title)}</div>
                        <div class="checklist-manager-meta">Community · ${tx('cl.list.meta', '{chapters} Kapitel · {items} Punkte', { chapters: meta.chapterCount, items: meta.itemCount })}</div>
                    </div>
                    <button class="checklist-mini-btn" type="button" data-action="copy-community" data-id="${escapeAttr(meta.id)}">${tx('cl.manager.copy', 'Kopie')}</button>
                </div>
            `;
        }).join('') || `<div class="checklist-manager-empty">${tx('cl.manager.noCommunity', 'Keine Community-Listen gefunden.')}</div>`;
        bodyEl.innerHTML = `
            <div class="checklist-topline">
                <button class="checklist-back-btn" type="button" data-action="open-list">${tx('cl.back', 'Zurück')}</button>
                <button class="checklist-action-btn" type="button" data-action="refresh-community">${tx('cl.manager.refreshCommunity', 'Community aktualisieren')}</button>
            </div>
            <div class="checklist-manager-section">
                <div class="checklist-manager-title">${tx('cl.manager.order', 'REIHENFOLGE')}</div>
                ${visibleRows}
            </div>
            <div class="checklist-manager-section">
                <div class="checklist-manager-title">${tx('cl.manager.builtin', 'STANDARD')}</div>
                ${builtinRows}
            </div>
            <div class="checklist-manager-section">
                <div class="checklist-manager-title">${tx('cl.manager.own', 'EIGENE')}</div>
                ${ownRows}
            </div>
            <div class="checklist-manager-section">
                <div class="checklist-manager-title">COMMUNITY</div>
                ${communityRows}
            </div>
        `;
        maybePullCommunity(false);
    }

    function reorderRow(checklist, index, total) {
        return `
            <div class="checklist-manager-row checklist-order-row">
                <div class="checklist-manager-main">
                    <div class="checklist-manager-name">${escapeHtml(checklist.title)}</div>
                    <div class="checklist-manager-meta">${sourceLabel(checklist)} · Position ${index + 1}/${total}</div>
                </div>
                <div class="checklist-order-buttons">
                    <button class="checklist-mini-btn" type="button" data-action="move-checklist-order" data-id="${escapeAttr(checklist.id)}" data-dir="-1" ${index === 0 ? 'disabled' : ''}>↑</button>
                    <button class="checklist-mini-btn" type="button" data-action="move-checklist-order" data-id="${escapeAttr(checklist.id)}" data-dir="1" ${index === total - 1 ? 'disabled' : ''}>↓</button>
                </div>
            </div>
        `;
    }

    function managerRow(checklist, action) {
        const checked = isChecklistVisible(checklist);
        const badge = checklist.published ? ' · ' + tx('cl.manager.published', 'veröffentlicht') : '';
        return `
            <div class="checklist-manager-row">
                <input type="checkbox" data-action="${action}" data-id="${escapeAttr(checklist.id)}" ${checked ? 'checked' : ''}>
                <div class="checklist-manager-main">
                    <div class="checklist-manager-name">${escapeHtml(checklist.title)}</div>
                    <div class="checklist-manager-meta">${sourceLabel(checklist)}${badge} · ${tx('cl.manager.items', '{items} Punkte', { items: itemCount(checklist) })}</div>
                </div>
            </div>
        `;
    }

    function checkedCount(checklistId) {
        const progress = progressByChecklist[checklistId] || {};
        return Object.values(progress).filter(Boolean).length;
    }

    function activeChapter(checklist) {
        if (!checklist || !checklist.chapters.length) return null;
        return checklist.chapters.find(chapter => chapter.id === state.activeChapterId) || checklist.chapters[0];
    }

    function renderViewer() {
        const checklist = getChecklist(state.selectedId);
        if (!checklist) {
            state.view = 'list';
            renderList();
            return;
        }
        const chapter = activeChapter(checklist);
        if (!chapter) {
            state.view = 'list';
            renderList();
            return;
        }
        pruneProgress(checklist);
        state.activeChapterId = chapter.id;
        persistUiState();
        setTitle('Checkliste');
        const total = itemCount(checklist);
        const done = checkedCount(checklist.id);
        const tabs = checklist.chapters.map(ch => `
            <button class="checklist-tab ${ch.id === chapter.id ? 'is-active' : ''}" type="button" data-action="tab" data-id="${escapeAttr(ch.id)}">
                ${escapeHtml(ch.title)}
            </button>
        `).join('');
        const rows = chapter.items.map(item => {
            const checked = !!(progressByChecklist[checklist.id] && progressByChecklist[checklist.id][item.id]);
            return `
                <label class="checklist-row ${checked ? 'is-checked' : ''}">
                    <input type="checkbox" data-action="toggle-item" data-item-id="${escapeAttr(item.id)}" ${checked ? 'checked' : ''}>
                    <span class="checklist-row-text">${escapeHtml(item.text)}</span>
                </label>
            `;
        }).join('');
        bodyEl.innerHTML = `
            <div class="checklist-viewer-title">${escapeHtml(checklist.title)}${checklist.published && checklist.source === 'custom' ? '<span class="checklist-badge">PUBLIC</span>' : ''}</div>
            <span class="checklist-progress-meta">${sourceLabel(checklist)} · ${tx('cl.viewer.done', '{done}/{total} erledigt', { done, total })}</span>
            <div class="checklist-viewer-controls">
                <button class="checklist-mini-btn" type="button" data-action="open-list">${tx('cl.back', 'Zurück')}</button>
                <button class="checklist-mini-btn" type="button" data-action="reset-progress" data-id="${escapeAttr(checklist.id)}">Reset</button>
                <button class="checklist-icon-btn" type="button" data-action="toggle-actions" title="${tx('cl.viewer.actions', 'Aktionen')}">⚙</button>
            </div>
            ${state.actionMenuOpen ? viewerActionMenu(checklist) : ''}
            <div class="checklist-tabs">${tabs}</div>
            <div class="checklist-rows">${rows}</div>
        `;
    }

    function viewerActionMenu(checklist) {
        const edit = checklist.editable ? `<button class="checklist-mini-btn" type="button" data-action="edit" data-id="${escapeAttr(checklist.id)}">${tx('cl.viewer.edit', 'Bearbeiten')}</button>` : '';
        const del = checklist.editable ? `<button class="checklist-mini-btn danger" type="button" data-action="delete" data-id="${escapeAttr(checklist.id)}">${tx('cl.viewer.delete', 'Löschen')}</button>` : '';
        const unsub = checklist.source === 'community' ? `<button class="checklist-mini-btn danger" type="button" data-action="unsubscribe-community" data-id="${escapeAttr(checklist.communityId)}">${tx('cl.viewer.unsubscribe', 'Abbestellen')}</button>` : '';
        const publish = checklist.source === 'custom' ? `
            <label class="checklist-publish-row">
                <input type="checkbox" data-action="toggle-publish-viewer" data-id="${escapeAttr(checklist.id)}" ${checklist.published ? 'checked' : ''}>
                ${tx('cl.publish', 'Veröffentlichen')}
            </label>
        ` : '';
        return `
            <div class="checklist-action-menu">
                ${publish}
                ${edit}
                <button class="checklist-mini-btn" type="button" data-action="copy" data-id="${escapeAttr(checklist.id)}">${tx('cl.viewer.copy', 'Als Kopie hinzufügen')}</button>
                <button class="checklist-mini-btn" type="button" data-action="export" data-id="${escapeAttr(checklist.id)}">Export</button>
                ${unsub}
                ${del}
            </div>
        `;
    }

    function renderEditor() {
        const draft = state.editorDraft;
        if (!draft) {
            state.view = 'list';
            renderList();
            return;
        }
        setTitle(state.editorMode === 'edit' ? 'Checklist bearbeiten' : 'Neue Checkliste');
        const publishRow = `
            <label class="checklist-publish-row">
                <input type="checkbox" data-field="published" ${draft.published ? 'checked' : ''}>
                ${tx('cl.publish', 'Veröffentlichen')}
            </label>
        `;
        const chapters = draft.chapters.map((chapter, chapterIndex) => {
            const items = chapter.items.map((item, itemIndex) => `
                <div class="checklist-editor-item">
                    <textarea class="checklist-editor-textarea" maxlength="${MAX_TEXT_LENGTH}" data-field="item-text" data-chapter-index="${chapterIndex}" data-item-index="${itemIndex}">${escapeHtml(item.text)}</textarea>
                    <div class="checklist-editor-buttons">
                        <button class="checklist-mini-btn" type="button" data-action="move-item" data-chapter-index="${chapterIndex}" data-item-index="${itemIndex}" data-dir="-1" ${itemIndex === 0 ? 'disabled' : ''}>↑</button>
                        <button class="checklist-mini-btn" type="button" data-action="move-item" data-chapter-index="${chapterIndex}" data-item-index="${itemIndex}" data-dir="1" ${itemIndex === chapter.items.length - 1 ? 'disabled' : ''}>↓</button>
                        <button class="checklist-mini-btn" type="button" data-action="duplicate-item" data-chapter-index="${chapterIndex}" data-item-index="${itemIndex}">+</button>
                        <button class="checklist-mini-btn danger" type="button" data-action="delete-item" data-chapter-index="${chapterIndex}" data-item-index="${itemIndex}">×</button>
                    </div>
                </div>
            `).join('');
            return `
                <div class="checklist-editor-chapter">
                    <div class="checklist-editor-chapter-head">
                        <input class="checklist-editor-input" maxlength="64" value="${escapeAttr(chapter.title)}" data-field="chapter-title" data-chapter-index="${chapterIndex}">
                        <div class="checklist-editor-buttons">
                            <button class="checklist-mini-btn" type="button" data-action="move-chapter" data-chapter-index="${chapterIndex}" data-dir="-1" ${chapterIndex === 0 ? 'disabled' : ''}>↑</button>
                            <button class="checklist-mini-btn" type="button" data-action="move-chapter" data-chapter-index="${chapterIndex}" data-dir="1" ${chapterIndex === draft.chapters.length - 1 ? 'disabled' : ''}>↓</button>
                            <button class="checklist-mini-btn" type="button" data-action="duplicate-chapter" data-chapter-index="${chapterIndex}">+</button>
                            <button class="checklist-mini-btn danger" type="button" data-action="delete-chapter" data-chapter-index="${chapterIndex}">×</button>
                        </div>
                    </div>
                    ${items}
                    <button class="checklist-editor-btn checklist-editor-add-row" type="button" data-action="add-item" data-chapter-index="${chapterIndex}">${tx('cl.editor.addItem', 'Punkt hinzufügen')}</button>
                </div>
            `;
        }).join('');
        bodyEl.innerHTML = `
            <div class="checklist-editor-field">
                <label class="checklist-editor-label" for="checklistEditorTitle">${tx('cl.editor.title', 'Titel')}</label>
                <input id="checklistEditorTitle" class="checklist-editor-input" maxlength="96" value="${escapeAttr(draft.title)}" data-field="title">
            </div>
            ${publishRow}
            <div class="checklist-editor-actions">
                <button class="checklist-editor-btn primary" type="button" data-action="save-editor">${tx('cl.editor.save', 'Speichern')}</button>
                <button class="checklist-editor-btn" type="button" data-action="add-chapter">${tx('cl.editor.addChapter', 'Kapitel hinzufügen')}</button>
                <button class="checklist-editor-btn" type="button" data-action="cancel-editor">${tx('cl.back', 'Zurück')}</button>
            </div>
            <div class="checklist-editor-chapters">${chapters}</div>
        `;
    }

    function renderImport() {
        setTitle('Checklist Import');
        bodyEl.innerHTML = `
            <textarea id="checklistImportText" class="checklist-import-textarea" spellcheck="false"></textarea>
            <div class="checklist-import-actions">
                <button class="checklist-editor-btn primary" type="button" data-action="import-run">${tx('cl.import.run', 'Importieren')}</button>
                <button class="checklist-editor-btn" type="button" data-action="open-list">${tx('cl.back', 'Zurück')}</button>
            </div>
        `;
    }

    function openList() {
        state.view = 'list';
        state.editorDraft = null;
        state.actionMenuOpen = false;
        setStatus('');
        render();
        maybePullKvChecklists();
        maybePullCommunity(false);
    }

    async function openChecklist(id, chapterId = '') {
        if (String(id).startsWith('community:')) {
            const communityId = String(id).slice('community:'.length);
            await ensureCommunityDetail(communityId);
        }
        const checklist = getChecklist(id);
        if (!checklist) return;
        state.selectedId = checklist.id;
        state.activeChapterId = chapterId || state.activeChapterId || checklist.chapters[0]?.id || '';
        state.view = 'viewer';
        state.editorDraft = null;
        state.actionMenuOpen = false;
        persistUiState();
        setStatus('');
        render();
    }

    function makeBlankChecklist() {
        const now = Date.now();
        return {
            id: makeId('custom'),
            title: tx('cl.list.newTitle', 'Neue Checkliste'),
            source: 'custom',
            editable: true,
            published: false,
            communityId: '',
            createdAt: now,
            updatedAt: now,
            chapters: [{ id: makeId('chap'), title: 'Kapitel 1', items: [{ id: makeId('item'), text: '' }] }]
        };
    }

    function copyChecklistForEditing(source) {
        const now = Date.now();
        return {
            id: makeId('custom'),
            title: tx('cl.copyTitle', '{title} Kopie', { title: source.title }).slice(0, 96),
            source: 'custom',
            editable: true,
            published: false,
            communityId: '',
            createdAt: now,
            updatedAt: now,
            chapters: source.chapters.map(chapter => ({
                id: makeId('chap'),
                title: chapter.title,
                items: chapter.items.map(item => ({ id: makeId('item'), text: item.text }))
            }))
        };
    }

    function openNewEditor() {
        state.editorDraft = makeBlankChecklist();
        state.editorMode = 'new';
        state.view = 'editor';
        state.actionMenuOpen = false;
        setStatus('');
        render();
    }

    function openEditEditor(id) {
        const checklist = getChecklist(id);
        if (!checklist) return;
        state.editorDraft = checklist.editable ? clone(checklist) : copyChecklistForEditing(checklist);
        state.editorMode = checklist.editable ? 'edit' : 'copy';
        state.view = 'editor';
        state.actionMenuOpen = false;
        setStatus('');
        render();
    }

    function validateDraft(draft) {
        const title = cleanText(draft?.title, 96);
        if (!title) return 'Titel fehlt.';
        if (draft?.published && !getCredentials()) return 'Veröffentlichen braucht Pilot-ID/PIN Login.';
        const chapters = Array.isArray(draft?.chapters) ? draft.chapters : [];
        if (!chapters.length) return 'Mindestens ein Kapitel nötig.';
        if (chapters.length > MAX_CHAPTERS) return tx('cl.validate.maxChapters', 'Maximal {max} Kapitel.', { max: MAX_CHAPTERS });
        let total = 0;
        for (let i = 0; i < chapters.length; i += 1) {
            if (!cleanText(chapters[i]?.title, 64)) return tx('cl.validate.chapterTitle', 'Kapitel {n}: Titel fehlt.', { n: i + 1 });
            const items = Array.isArray(chapters[i]?.items) ? chapters[i].items : [];
            const nonEmpty = items.filter(item => cleanText(item?.text));
            if (!nonEmpty.length) return tx('cl.validate.chapterItem', 'Kapitel {n}: Mindestens ein Punkt nötig.', { n: i + 1 });
            total += nonEmpty.length;
        }
        if (total < 1) return 'Mindestens ein Punkt nötig.';
        if (total > MAX_ITEMS) return tx('cl.validate.maxItems', 'Maximal {max} Punkte.', { max: MAX_ITEMS });
        return '';
    }

    async function saveEditorDraft() {
        const draft = state.editorDraft;
        if (!draft) return;
        const error = validateDraft(draft);
        if (error) {
            setStatus(error, 'error');
            return;
        }
        const previous = customLists.find(item => item.id === draft.id);
        const now = Date.now();
        const sanitized = sanitizeChecklist(draft, {
            id: safeId(draft.id, 'custom'),
            source: 'custom',
            editable: true,
            preserveIds: true
        });
        sanitized.createdAt = Number(draft.createdAt || now);
        sanitized.updatedAt = now;
        if (sanitized.published && !sanitized.communityId) sanitized.communityId = previous?.communityId || sanitized.id;
        upsertCustom(sanitized);
        state.selectedId = sanitized.id;
        state.activeChapterId = sanitized.chapters[0]?.id || '';
        state.view = 'viewer';
        state.editorDraft = null;
        state.editorMode = '';
        state.actionMenuOpen = false;
        persistUiState();
        setStatus('Lokal gespeichert.', 'good');
        render();
        try {
            if (sanitized.published) await publishCommunityChecklist(sanitized);
            else if (previous?.published) await unpublishCommunityChecklist(previous);
            const result = await backupChecklistToKv(sanitized);
            if (result === 'synced') setStatus(sanitized.published ? 'Gespeichert und veröffentlicht.' : 'Gespeichert und gesichert.', 'good');
        } catch (error) {
            setStatus(`${txPhrase('Lokal gespeichert.')} ${txPhrase(communityStatusMessage(error))}`, 'warn');
        }
    }

    function upsertCustom(checklist) {
        const idx = customLists.findIndex(item => item.id === checklist.id);
        if (idx >= 0) customLists[idx] = checklist;
        else customLists.push(checklist);
        saveCustomLists();
    }

    async function deleteChecklist(id) {
        const checklist = getChecklist(id);
        if (!checklist || !checklist.editable) return;
        if (!confirm(tx('cl.confirmDelete', 'Checkliste "{title}" löschen?', { title: checklist.title }))) return;
        customLists = customLists.filter(item => item.id !== id);
        delete progressByChecklist[id];
        delete visibilityPrefs[id];
        saveCustomLists();
        saveProgress();
        writeJson(VISIBLE_STORAGE_KEY, visibilityPrefs);
        if (checklist.published) {
            try { await unpublishCommunityChecklist(checklist); } catch (_) {}
        }
        if (state.selectedId === id) {
            state.selectedId = '';
            state.activeChapterId = '';
            state.view = 'list';
            persistUiState();
        }
        setStatus('Gelöscht.', 'good');
        render();
        try {
            await saveKvIndex();
        } catch (_) {
            setStatus('Lokal gelöscht, Cloud-Index nicht aktualisiert.', 'warn');
        }
    }

    function resetProgress(id) {
        delete progressByChecklist[id];
        saveProgress();
        setStatus('Fortschritt zurückgesetzt.', 'good');
        render();
    }

    function pruneProgress(checklist) {
        const progress = progressByChecklist[checklist.id];
        if (!progress) return;
        const valid = new Set();
        checklist.chapters.forEach(chapter => chapter.items.forEach(item => valid.add(item.id)));
        let changed = false;
        Object.keys(progress).forEach(id => {
            if (!valid.has(id)) {
                delete progress[id];
                changed = true;
            }
        });
        if (changed) saveProgress();
    }

    function toggleItem(itemId, checked) {
        const checklist = getChecklist(state.selectedId);
        if (!checklist) return;
        if (!progressByChecklist[checklist.id]) progressByChecklist[checklist.id] = {};
        if (checked) progressByChecklist[checklist.id][itemId] = true;
        else delete progressByChecklist[checklist.id][itemId];
        saveProgress();
        render();
    }

    function moveInArray(arr, index, dir) {
        const nextIndex = index + dir;
        if (!Array.isArray(arr) || index < 0 || nextIndex < 0 || index >= arr.length || nextIndex >= arr.length) return false;
        const [item] = arr.splice(index, 1);
        arr.splice(nextIndex, 0, item);
        return true;
    }

    function duplicateChapter(index) {
        const draft = state.editorDraft;
        const chapter = draft?.chapters?.[index];
        if (!draft || !chapter || draft.chapters.length >= MAX_CHAPTERS) return;
        draft.chapters.splice(index + 1, 0, {
            id: makeId('chap'),
            title: `${chapter.title} Kopie`.slice(0, 64),
            items: chapter.items.map(item => ({ id: makeId('item'), text: item.text }))
        });
        render();
    }

    function duplicateItem(chapterIndex, itemIndex) {
        const items = state.editorDraft?.chapters?.[chapterIndex]?.items;
        if (!items || !items[itemIndex]) return;
        items.splice(itemIndex + 1, 0, { id: makeId('item'), text: items[itemIndex].text });
        render();
    }

    function addChapter() {
        const draft = state.editorDraft;
        if (!draft || draft.chapters.length >= MAX_CHAPTERS) {
            setStatus(tx('cl.validate.maxChapters', 'Maximal {max} Kapitel.', { max: MAX_CHAPTERS }), 'error');
            return;
        }
        draft.chapters.push({ id: makeId('chap'), title: `Kapitel ${draft.chapters.length + 1}`, items: [{ id: makeId('item'), text: '' }] });
        render();
    }

    function addItem(chapterIndex) {
        const chapter = state.editorDraft?.chapters?.[chapterIndex];
        if (!chapter) return;
        chapter.items.push({ id: makeId('item'), text: '' });
        render();
    }

    function deleteChapter(index) {
        const draft = state.editorDraft;
        if (!draft || draft.chapters.length <= 1) {
            setStatus('Mindestens ein Kapitel bleibt nötig.', 'error');
            return;
        }
        draft.chapters.splice(index, 1);
        render();
    }

    function deleteItem(chapterIndex, itemIndex) {
        const items = state.editorDraft?.chapters?.[chapterIndex]?.items;
        if (!items || items.length <= 1) {
            setStatus('Mindestens ein Punkt bleibt nötig.', 'error');
            return;
        }
        items.splice(itemIndex, 1);
        render();
    }

    function encodeUtf8Base64(text) {
        const binary = encodeURIComponent(text).replace(/%([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
        return btoa(binary);
    }

    function decodeUtf8Base64(text) {
        const binary = atob(text);
        let encoded = '';
        for (let i = 0; i < binary.length; i += 1) encoded += `%${binary.charCodeAt(i).toString(16).padStart(2, '0')}`;
        return decodeURIComponent(encoded);
    }

    function sharePayload(checklist) {
        return {
            version: 1,
            checklist: {
                title: checklist.title,
                chapters: checklist.chapters.map(chapter => ({
                    title: chapter.title,
                    items: chapter.items.map(item => ({ text: item.text }))
                }))
            }
        };
    }

    async function exportChecklist(id) {
        const checklist = getChecklist(id);
        if (!checklist) return;
        const code = SHARE_PREFIX + encodeUtf8Base64(JSON.stringify(sharePayload(checklist)));
        try {
            if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') throw new Error('clipboard_unavailable');
            await navigator.clipboard.writeText(code);
            setStatus('Share-Code kopiert.', 'good');
        } catch (_) {
            window.prompt(txPhrase('Share-Code'), code);
            setStatus('Share-Code bereit.', 'good');
        }
    }

    function decodeShareCode(raw) {
        let code = String(raw || '').trim();
        if (!code) throw new Error('empty');
        if (code.startsWith('{')) {
            const payload = JSON.parse(code);
            return payload?.checklist || payload;
        }
        if (code.startsWith(SHARE_PREFIX)) code = code.slice(SHARE_PREFIX.length);
        code = code.replace(/\s+/g, '');
        const payload = JSON.parse(decodeUtf8Base64(code));
        return payload?.checklist || payload;
    }

    async function importChecklist() {
        const textarea = document.getElementById('checklistImportText');
        try {
            const incoming = decodeShareCode(textarea?.value || '');
            const now = Date.now();
            const fresh = sanitizeChecklist(incoming, {
                id: makeId('custom'),
                source: 'custom',
                editable: true,
                preserveIds: false
            });
            fresh.createdAt = now;
            fresh.updatedAt = now;
            fresh.published = false;
            fresh.communityId = '';
            if (!fresh.chapters.length) throw new Error('empty_checklist');
            upsertCustom(fresh);
            state.selectedId = fresh.id;
            state.activeChapterId = fresh.chapters[0]?.id || '';
            state.view = 'viewer';
            persistUiState();
            setStatus('Importiert.', 'good');
            render();
            try {
                const result = await backupChecklistToKv(fresh);
                if (result === 'synced') setStatus('Importiert und gesichert.', 'good');
            } catch (_) {
                setStatus('Importiert, Cloud nicht erreichbar.', 'warn');
            }
        } catch (_) {
            setStatus('Import-Code ungültig.', 'error');
        }
    }

    function getSyncBaseUrl() {
        try {
            if (typeof SYNC_URL !== 'undefined' && SYNC_URL) return SYNC_URL;
        } catch (_) {}
        return 'https://ga-proxy.einherjer.workers.dev/api/sync/';
    }

    function getProxyBaseUrl() {
        return getSyncBaseUrl().replace(/\/api\/sync\/?$/, '').replace(/\/$/, '');
    }

    function getCommunityApiUrl(path = '') {
        return `${getProxyBaseUrl()}/api/checklists/community${path}`;
    }

    function getCredentials() {
        const id = typeof window.getSyncId === 'function'
            ? window.getSyncId()
            : (localStorage.getItem('ga_sync_id') || localStorage.getItem('ga_saved_id') || '');
        const pin = typeof window.getSyncPin === 'function'
            ? window.getSyncPin()
            : (localStorage.getItem('ga_sync_pin') || localStorage.getItem('ga_saved_pin') || '');
        const cleanId = String(id || '').trim();
        const cleanPin = String(pin || '').trim();
        if (!cleanId || !cleanPin) return null;
        return { id: cleanId, pin: cleanPin };
    }

    function encodedSyncId(id) {
        return encodeURIComponent(id).replace(/%/g, '_');
    }

    function kvIndexKey(credentials = getCredentials()) {
        return credentials ? `CHKIDX_${encodedSyncId(credentials.id)}` : '';
    }

    function kvChecklistKey(checklistId, credentials = getCredentials()) {
        return credentials ? `CHK_${encodedSyncId(credentials.id)}_${safeId(checklistId, 'custom')}` : '';
    }

    async function kvFetch(key, credentials) {
        const url = `${getSyncBaseUrl()}${encodeURIComponent(key)}?pin=${encodeURIComponent(credentials.pin)}`;
        return fetch(url, { headers: { 'X-Pilot-PIN': credentials.pin } });
    }

    async function kvGet(key, credentials) {
        const res = await kvFetch(key, credentials);
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`kv_get_${res.status}`);
        return res.json();
    }

    async function kvPut(key, payload, credentials) {
        const url = `${getSyncBaseUrl()}${encodeURIComponent(key)}?pin=${encodeURIComponent(credentials.pin)}`;
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Pilot-PIN': credentials.pin },
            body: JSON.stringify({ ...payload, pin: credentials.pin }),
            keepalive: true
        });
        if (!res.ok) throw new Error(`kv_put_${res.status}`);
        return res.json();
    }

    function kvIndexPayload(credentials) {
        return {
            kind: 'checklist-index-v1',
            syncId: credentials.id,
            lastModified: Date.now(),
            entries: customLists.map(checklist => ({
                id: checklist.id,
                title: checklist.title,
                updatedAt: checklist.updatedAt,
                chapterCount: checklist.chapters.length,
                itemCount: itemCount(checklist),
                published: !!checklist.published,
                communityId: checklist.communityId || ''
            }))
        };
    }

    async function saveKvIndex() {
        const credentials = getCredentials();
        if (!credentials) return 'local';
        await kvPut(kvIndexKey(credentials), kvIndexPayload(credentials), credentials);
        return 'synced';
    }

    async function backupChecklistToKv(checklist) {
        const credentials = getCredentials();
        if (!credentials) return 'local';
        await kvPut(kvChecklistKey(checklist.id, credentials), { kind: 'checklist-v1', checklist, lastModified: Date.now() }, credentials);
        await saveKvIndex();
        return 'synced';
    }

    async function maybePullKvChecklists(force = false) {
        if (window.gaChecklistHost) return;
        const credentials = getCredentials();
        if (!credentials || kvPullInProgress) return;
        const now = Date.now();
        if (!force && now - lastKvPullAt < 60000) return;
        kvPullInProgress = true;
        lastKvPullAt = now;
        try {
            const index = await kvGet(kvIndexKey(credentials), credentials) || {
                kind: 'checklist-index-v1',
                lastModified: 0,
                entries: []
            };
            if (!Array.isArray(index.entries)) return;
            const remoteLists = [];
            const fetchedRemoteIds = new Set();
            const failedRemoteIds = new Set();
            for (const entry of index.entries.slice(0, 80)) {
                try {
                    const payload = await kvGet(kvChecklistKey(entry.id, credentials), credentials);
                    const checklist = sanitizeCustomList(payload?.checklist || payload);
                    if (checklist) {
                        remoteLists.push(checklist);
                        fetchedRemoteIds.add(checklist.id);
                    }
                } catch (_) {
                    failedRemoteIds.add(String(entry?.id || ''));
                }
            }
            let changed = false;
            remoteLists.forEach(remote => {
                const idx = customLists.findIndex(local => local.id === remote.id);
                if (idx < 0) {
                    customLists.push(remote);
                    changed = true;
                } else if (Number(remote.updatedAt || 0) > Number(customLists[idx].updatedAt || 0)) {
                    customLists[idx] = remote;
                    changed = true;
                }
            });
            if (changed) {
                saveCustomLists();
                if (state.view === 'list' || state.view === 'manager' || state.view === 'home') render();
                setStatus('Cloud-Listen aktualisiert.', 'good');
            }

            // Der Cloud-Index war historisch nicht fuer alle bereits lokal
            // vorhandenen Listen vollstaendig. Nach dem nicht-destruktiven Pull
            // wird deshalb nur das hochgeladen, was fehlt oder lokal neuer ist.
            // Fehlgeschlagene Remote-Abrufe werden dabei nie ueberschrieben.
            const remoteEntries = new Map(index.entries.map(entry => [String(entry?.id || ''), entry]));
            const pendingUploads = customLists.filter(checklist => {
                const remote = remoteEntries.get(checklist.id);
                if (failedRemoteIds.has(checklist.id)) return false;
                if (!remote || !fetchedRemoteIds.has(checklist.id)) return true;
                return Number(checklist.updatedAt || 0) > Number(remote.updatedAt || 0);
            });
            for (const checklist of pendingUploads) {
                await kvPut(
                    kvChecklistKey(checklist.id, credentials),
                    { kind: 'checklist-v1', checklist, lastModified: Date.now() },
                    credentials
                );
            }
            const entrySignature = entries => JSON.stringify((entries || []).map(entry => ({
                id: String(entry?.id || ''),
                updatedAt: Number(entry?.updatedAt || 0),
                chapterCount: Number(entry?.chapterCount || 0),
                itemCount: Number(entry?.itemCount || 0),
                published: !!entry?.published,
                communityId: String(entry?.communityId || '')
            })).sort((a, b) => a.id.localeCompare(b.id)));
            const nextIndex = kvIndexPayload(credentials);
            if (pendingUploads.length || entrySignature(index.entries) !== entrySignature(nextIndex.entries)) {
                await kvPut(kvIndexKey(credentials), nextIndex, credentials);
                if (!changed && (state.view === 'list' || state.view === 'manager')) {
                    setStatus('Lokale Listen in der Cloud ergänzt.', 'good');
                }
            }
        } catch (_) {
            if (state.view === 'list' || state.view === 'manager') setStatus('Cloud-Listen nicht erreichbar.', 'warn');
        } finally {
            kvPullInProgress = false;
        }
    }

    async function maybePullCommunity(force = false) {
        if (window.gaChecklistHost) return;
        if (communityPullInProgress) return;
        const now = Date.now();
        if (!force && !isCommunityUiActive()) return;
        if (isNetworkSleeping('checklists.community')) {
            window.gaRunWhenAwake?.('checklists-community', () => maybePullCommunity(true));
            return;
        }
        if (!force && now - lastCommunityPullAt < COMMUNITY_POLL_INTERVAL_MS) return;
        if (!acquireCommunityPollLock(force)) return;
        communityPullInProgress = true;
        lastCommunityPullAt = now;
        try {
            const res = await fetch(`${getCommunityApiUrl()}?limit=120&t=${Date.now()}`, { cache: 'no-store' });
            if (!res.ok) throw new Error(`community_${res.status}`);
            const data = await res.json();
            const nextMeta = Array.isArray(data.items) ? data.items.map(sanitizeCommunityMeta).filter(Boolean) : [];
            const known = new Set(nextMeta.map(meta => meta.id));
            Object.keys(communitySubscriptions).forEach(id => {
                if (!known.has(id)) {
                    delete communitySubscriptions[id];
                    delete communityCache[id];
                }
            });
            communityMeta = nextMeta;
            saveCommunityState();
            await refreshSubscribedCommunityContent(false);
            if (state.view === 'manager' || state.view === 'list' || state.view === 'home') render();
        } catch (_) {
            if (state.view === 'manager') setStatus('Community nicht erreichbar.', 'warn');
        } finally {
            communityPullInProgress = false;
        }
    }

    async function ensureCommunityDetail(id) {
        const meta = communityMeta.find(item => item.id === id);
        const cached = communityCache[id];
        if (cached && (!meta || Number(cached.communityUpdatedAt || 0) >= Number(meta.updatedAt || 0))) return cached;
        const res = await fetch(`${getCommunityApiUrl(`/${encodeURIComponent(id)}`)}?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`community_detail_${res.status}`);
        const data = await res.json();
        const checklist = communityChecklistFromRecord(data.checklist || data);
        if (!checklist) throw new Error('community_detail_invalid');
        communityCache[id] = checklist;
        saveCommunityState();
        pruneProgress(checklist);
        return checklist;
    }

    async function refreshSubscribedCommunityContent(force = false) {
        const ids = Object.keys(communitySubscriptions).filter(id => communitySubscriptions[id]);
        for (const id of ids) {
            const meta = communityMeta.find(item => item.id === id);
            const cached = communityCache[id];
            if (!force && cached && meta && Number(cached.communityUpdatedAt || 0) >= Number(meta.updatedAt || 0)) continue;
            try { await ensureCommunityDetail(id); } catch (_) {}
        }
    }

    async function setCommunitySubscribed(id, subscribed) {
        if (subscribed) {
            communitySubscriptions[id] = true;
            setStatus('Lade Community-Liste...', '');
            try {
                await ensureCommunityDetail(id);
                setStatus('Community-Liste abonniert.', 'good');
            } catch (_) {
                delete communitySubscriptions[id];
                setStatus('Community-Liste nicht erreichbar.', 'error');
            }
        } else {
            delete communitySubscriptions[id];
            delete communityCache[id];
            setStatus('Community-Liste abbestellt.', 'good');
        }
        saveCommunityState();
        render();
    }

    async function copyCommunity(id) {
        try {
            const checklist = await ensureCommunityDetail(id);
            await copyChecklistToCustom(checklist);
        } catch (_) {
            setStatus('Community-Kopie nicht möglich.', 'error');
        }
    }

    async function copyChecklistToCustom(source) {
        if (!source) return;
        const copy = copyChecklistForEditing(source);
        upsertCustom(copy);
        state.selectedId = copy.id;
        state.activeChapterId = copy.chapters[0]?.id || '';
        state.view = 'viewer';
        state.actionMenuOpen = false;
        persistUiState();
        setStatus('Als eigene Kopie hinzugefügt.', 'good');
        render();
        try { await backupChecklistToKv(copy); } catch (_) {}
    }

    function publicChecklistPayload(checklist) {
        return {
            id: checklist.communityId || checklist.id,
            title: checklist.title,
            updatedAt: checklist.updatedAt,
            chapters: checklist.chapters.map(chapter => ({
                id: chapter.id,
                title: chapter.title,
                items: chapter.items.map(item => ({ id: item.id, text: item.text }))
            }))
        };
    }

    async function communityResponseError(res, fallback) {
        let message = fallback || `community_${res.status}`;
        try {
            const data = await res.json();
            message = data?.error || data?.message || message;
        } catch (_) {
            try {
                const text = await res.text();
                if (text) message = text.slice(0, 180);
            } catch (_) {}
        }
        const error = new Error(message);
        error.status = res.status;
        return error;
    }

    function communityStatusMessage(error) {
        const status = Number(error?.status || 0);
        const message = String(error?.message || '');
        if (status === 401) return 'Community: Pilot-ID/PIN nicht bestätigt.';
        if (status === 403) return 'Community: Nur der Ersteller darf das ändern.';
        if (status === 404 || /not found|unexpected token/i.test(message)) return 'Community-Worker noch nicht aktualisiert.';
        if (status === 503) return 'Community: KV-Binding fehlt im Worker.';
        if (status >= 500) return 'Community-Serverfehler.';
        if (/failed to fetch|network/i.test(message)) return 'Community nicht erreichbar.';
        return 'Community-Änderung fehlgeschlagen.';
    }

    async function publishCommunityChecklist(checklist) {
        const credentials = getCredentials();
        if (!credentials) throw new Error('publish_requires_login');
        const res = await fetch(getCommunityApiUrl(), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Pilot-ID': credentials.id,
                'X-Pilot-PIN': credentials.pin
            },
            body: JSON.stringify({ action: 'publish', checklist: publicChecklistPayload(checklist) })
        });
        if (!res.ok) throw await communityResponseError(res, `publish_${res.status}`);
        const data = await res.json();
        const communityId = data.id || checklist.communityId || checklist.id;
        const idx = customLists.findIndex(item => item.id === checklist.id);
        if (idx >= 0) {
            customLists[idx].published = true;
            customLists[idx].communityId = communityId;
            customLists[idx].communityUpdatedAt = data.updatedAt ? Number(data.updatedAt) : Date.now();
            saveCustomLists();
        }
        await maybePullCommunity(true);
        return data;
    }

    async function unpublishCommunityChecklist(checklist) {
        const credentials = getCredentials();
        if (!credentials || !(checklist.communityId || checklist.id)) throw new Error('unpublish_requires_login');
        const id = checklist.communityId || checklist.id;
        const res = await fetch(getCommunityApiUrl(), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Pilot-ID': credentials.id,
                'X-Pilot-PIN': credentials.pin
            },
            body: JSON.stringify({ action: 'unpublish', id })
        });
        if (!res.ok) throw await communityResponseError(res, `unpublish_${res.status}`);
        delete communitySubscriptions[id];
        delete communityCache[id];
        communityMeta = communityMeta.filter(meta => meta.id !== id);
        saveCommunityState();
        return res.json();
    }

    async function setCustomPublished(id, published) {
        const checklist = getChecklist(id);
        if (!checklist || checklist.source !== 'custom') return;
        if (published && !getCredentials()) {
            setStatus('Veröffentlichen braucht Pilot-ID/PIN Login.', 'error');
            render();
            return;
        }
        const idx = customLists.findIndex(item => item.id === id);
        if (idx < 0) return;
        const previous = clone(customLists[idx]);
        customLists[idx].published = !!published;
        if (published && !customLists[idx].communityId) customLists[idx].communityId = customLists[idx].id;
        customLists[idx].updatedAt = Date.now();
        saveCustomLists();
        try {
            if (published) {
                await publishCommunityChecklist(customLists[idx]);
                setStatus('Veröffentlicht.', 'good');
            } else {
                await unpublishCommunityChecklist(previous);
                customLists[idx].published = false;
                saveCustomLists();
                setStatus('Veröffentlichung entfernt.', 'good');
            }
            await backupChecklistToKv(customLists[idx]);
        } catch (error) {
            customLists[idx] = previous;
            saveCustomLists();
            setStatus(communityStatusMessage(error), 'error');
        }
        render();
    }

    function handleClick(event) {
        const button = event.target.closest('[data-action]');
        if (!button || !bodyEl.contains(button)) return;
        if (button.disabled || button.getAttribute('aria-disabled') === 'true') return;
        const action = button.dataset.action;
        if (action === 'weather-ai-refresh') {
            void refreshWeatherAi();
            return;
        }
        if (action === 'checklist-cloud-refresh') {
            refreshHostChecklists('button');
            return;
        }
        if (action === 'mission-flightplan-transfer' && window.gaChecklistHost?.transferFlightPlan) {
            window.gaChecklistHost.transferFlightPlan(button.dataset.target);
            return;
        }
        // EFB/Toolbar: read a route planned in the simulator, then confirm or discard it.
        if (action === 'mission-flightplan-fetch' && window.gaChecklistHost?.fetchFlightPlan) {
            window.gaChecklistHost.fetchFlightPlan(button.dataset.source);
            return;
        }
        if (action === 'mission-flightplan-import' && window.gaChecklistHost?.importFlightPlan) {
            window.gaChecklistHost.importFlightPlan(button.dataset.decision);
            return;
        }
        if (window.gaChecklistHost?.cargoAction && ['cargo-load', 'cargo-unload', 'cargo-replace', 'cargo-boardbook-time'].includes(action)) {
            const itemId = button.dataset.itemId || '';
            button.disabled = true;
            setStatus('Tracker verarbeitet die Aktion …');
            Promise.resolve(window.gaChecklistHost.cargoAction(action, itemId, button.dataset.field))
                .then(ok => setStatus(ok ? 'Aktion bestätigt.' : 'Aktion konnte nicht ausgeführt werden.', ok ? 'good' : 'warn'))
                .catch(() => setStatus('Tracker-Aktion fehlgeschlagen.', 'warn'))
                .finally(() => render());
            return;
        }
        const id = button.dataset.id || '';
        const chapterIndex = Number(button.dataset.chapterIndex);
        const itemIndex = Number(button.dataset.itemIndex);
        const dir = Number(button.dataset.dir || 0);
        if (action === 'home') {
            abortOtherToolRequests('');
            state.view = 'home';
            state.editorDraft = null;
            state.actionMenuOpen = false;
            state.nearestMenuKey = '';
            state.placeInfoAirport = null;
            setStatus('');
            render();
        } else if (action === 'open-tool') {
            openTool(button.dataset.tool || '', false);
        } else if (action === 'refresh-tool') {
            openTool(button.dataset.tool || state.view, true);
        } else if (action === 'toggle-mission-story') {
            state.missionStoryExpanded = !state.missionStoryExpanded;
            render();
        } else if (action === 'mission-control-open-cargo') {
            const phase = String(window.gaTrackerExecutionControl?.phase || '').toLowerCase();
            const cargoMode = phase === 'on_task'
                ? 'pickup'
                : (/^(arrival|end_unloading|end_ready|closing)$/.test(phase) ? 'unload' : 'load');
            if (typeof window.openMissionCargoDialog === 'function') window.openMissionCargoDialog(cargoMode);
        } else if (action === 'mission-control-intent') {
            const intent = String(button.dataset.missionIntent || '');
            if (!intent || window.gaMissionControlIntentPending === true) return;
            let confirmed = true;
            if (intent === 'abort_mission') {
                const prompt = typeof window.GAMissionControlUiCore?.abortConfirmation === 'function'
                    ? window.GAMissionControlUiCore.abortConfirmation()
                    : 'Mission wirklich abbrechen?';
                try { confirmed = window.confirm(prompt); } catch (_) { confirmed = false; }
            }
            if (!confirmed) return;
            const submit = intent === 'abort_mission' && typeof window.gaAbortTrackerMission === 'function'
                ? window.gaAbortTrackerMission({ skipConfirm: true, reason: 'mission-control' })
                : window.gaTrackerExecutionSubmitIntent?.(intent);
            Promise.resolve(submit).finally(() => {
                if (state.view === 'mission') render();
            });
        } else if (action === 'open-list') {
            abortOtherToolRequests('');
            openList();
        } else if (action === 'open-checklist') {
            openChecklist(id).catch(() => setStatus('Checkliste nicht erreichbar.', 'error'));
        } else if (action === 'manager') {
            state.view = 'manager';
            state.actionMenuOpen = false;
            setStatus('');
            render();
        } else if (action === 'refresh-community') {
            maybePullCommunity(true);
        } else if (action === 'move-checklist-order') {
            if (moveChecklistOrder(id, dir)) {
                setStatus('Reihenfolge gespeichert.', 'good');
                render();
            }
        } else if (action === 'tab') {
            state.activeChapterId = id;
            persistUiState();
            render();
        } else if (action === 'new') {
            openNewEditor();
        } else if (action === 'edit') {
            openEditEditor(id);
        } else if (action === 'copy') {
            copyChecklistToCustom(getChecklist(id));
        } else if (action === 'copy-community') {
            copyCommunity(id);
        } else if (action === 'delete') {
            deleteChecklist(id);
        } else if (action === 'reset-progress') {
            resetProgress(id);
        } else if (action === 'export') {
            exportChecklist(id);
        } else if (action === 'import-open') {
            state.view = 'import';
            state.actionMenuOpen = false;
            setStatus('');
            render();
        } else if (action === 'import-run') {
            importChecklist();
        } else if (action === 'toggle-actions') {
            state.actionMenuOpen = !state.actionMenuOpen;
            render();
        } else if (action === 'unsubscribe-community') {
            setCommunitySubscribed(id, false);
        } else if (action === 'cancel-editor') {
            if (state.selectedId) openChecklist(state.selectedId);
            else openList();
        } else if (action === 'save-editor') {
            saveEditorDraft();
        } else if (action === 'add-chapter') {
            addChapter();
        } else if (action === 'move-chapter') {
            if (moveInArray(state.editorDraft?.chapters, chapterIndex, dir)) render();
        } else if (action === 'duplicate-chapter') {
            duplicateChapter(chapterIndex);
        } else if (action === 'delete-chapter') {
            deleteChapter(chapterIndex);
        } else if (action === 'add-item') {
            addItem(chapterIndex);
        } else if (action === 'move-item') {
            const items = state.editorDraft?.chapters?.[chapterIndex]?.items;
            if (moveInArray(items, itemIndex, dir)) render();
        } else if (action === 'duplicate-item') {
            duplicateItem(chapterIndex, itemIndex);
        } else if (action === 'delete-item') {
            deleteItem(chapterIndex, itemIndex);
        } else if (action === 'nearest-menu') {
            state.nearestMenuKey = state.nearestMenuKey === button.dataset.key ? '' : (button.dataset.key || '');
            render();
        } else if (action === 'radio-airport-menu') {
            state.radioAirportMenuKey = state.radioAirportMenuKey === button.dataset.key ? '' : (button.dataset.key || '');
            render();
        } else if (action === 'place-map-layer') {
            togglePlaceMapLayer(button.dataset.layer || 'vfr');
        } else if (action === 'place-map-expand') {
            const apt = decodeAirportDataset(button);
            if (!apt) return;
            openExpandedPlaceMap(apt);
        } else if (action === 'nearest-direct') {
            const apt = decodeAirportDataset(button);
            if (!apt) return;
            setStatus(`Direct To ${apt.icao}...`);
            Promise.resolve()
                .then(() => {
                    if (typeof applyAirportDirectTo === 'function') {
                        const forceGpsStart = typeof isGpsLive === 'function' ? isGpsLive() : !!getLiveAircraftPosition();
                        return applyAirportDirectTo(apt, { forceGpsStart });
                    }
                    if (typeof window.confirmAirportDirectTo === 'function') {
                        return window.confirmAirportDirectTo(apt.icao, apt.lat, apt.lon, encodeURIComponent(apt.name || apt.icao));
                    }
                    throw new Error('direct_to_unavailable');
                })
                .then(ok => setStatus(ok === false ? 'Direct To abgebrochen.' : `Direct To ${apt.icao} aktiv.`, ok === false ? 'warn' : 'good'))
                .catch(() => setStatus('Direct To nicht verfügbar.', 'error'));
        } else if (action === 'locate-airport') {
            const apt = decodeAirportDataset(button);
            if (!apt) return;
            if (typeof window.gaFocusAirportOnMap === 'function') {
                window.gaFocusAirportOnMap(apt);
                setStatus(tx('cl.place.marked', '{name} auf Karte markiert.', { name: apt.icao || tx('cl.tool.place', 'Platz') }), 'good');
            } else {
                setStatus('Kartenfokus nicht verfügbar.', 'error');
            }
        } else if (action === 'locate-radio-airspace') {
            const idx = Number(button.dataset.asIdx);
            const spaces = toolState.radio.data?.radioAirspaces || activeAirspaces;
            const airspace = Number.isInteger(idx) ? spaces?.[idx] : null;
            if (!airspace || typeof window.gaFocusAirspaceOnMap !== 'function') return;
            const ok = window.gaFocusAirspaceOnMap(null, airspace);
            setStatus(ok === false ? 'Luftraum nicht verfügbar.' : 'Luftraum auf Karte markiert.', ok === false ? 'error' : 'good');
        } else if (action === 'locate-airspace') {
            const idx = Number(button.dataset.asIdx);
            if (!Number.isInteger(idx)) return;
            if (typeof window.gaFocusAirspaceOnMap === 'function') {
                const ok = window.gaFocusAirspaceOnMap(idx);
                setStatus(ok === false ? 'Luftraum nicht verfügbar.' : 'Luftraum auf Karte markiert.', ok === false ? 'error' : 'good');
            } else if (typeof toggleAirspaceHighlight === 'function') {
                toggleAirspaceHighlight(idx);
                setStatus('Luftraum markiert.', 'good');
            } else {
                setStatus('Kartenfokus nicht verfügbar.', 'error');
            }
        } else if (action === 'airport-aip') {
            if (window.gaChecklistHost?.openAip) {
                event.preventDefault();
                const apt = decodeAirportDataset(button);
                if (apt) Promise.resolve(window.gaChecklistHost.openAip(apt))
                    .then(() => setStatus('AIP im Browser geöffnet.', 'good'))
                    .catch(() => setStatus('AIP konnte nicht geöffnet werden.', 'warn'));
            }
        } else if (action === 'airport-info') {
            const apt = decodeAirportDataset(button);
            if (!apt) return;
            state.placeInfoAirport = apt;
            state.placeInfoReturn = (state.view === 'nearest' || state.view === 'radio') ? state.view : 'place';
            state.view = 'airport-info';
            state.nearestMenuKey = '';
            state.radioAirportMenuKey = '';
            setStatus('');
            if (typeof fetchAirportFreq === 'function' && apt.icao && !getFreqLines(apt.icao).length) {
                fetchAirportFreq(apt.icao, null, null).catch(() => null).then(() => refreshVisiblePlaceDetails());
            }
            if (typeof fetchRunwayDetails === 'function' && apt.icao && !getRunwayText(apt.icao) && Number.isFinite(apt.lat) && Number.isFinite(apt.lon)) {
                const rid = `routeToolHiddenRwy_${apt.icao}`;
                let hidden = document.getElementById(rid);
                if (!hidden) {
                    hidden = document.createElement('div');
                    hidden.id = rid;
                    hidden.style.display = 'none';
                    document.body.appendChild(hidden);
                }
                fetchRunwayDetails(apt.lat, apt.lon, rid, apt.icao).catch(() => null).then(() => refreshVisiblePlaceDetails());
            }
            render();
        } else if (action === 'cargo-toggle-detail') {
            const itemId = button.dataset.itemId || '';
            state.cargoExpandedItemId = state.cargoExpandedItemId === itemId ? '' : itemId;
            render();
        } else if (action === 'cargo-load') {
            const itemId = button.dataset.itemId || '';
            const ok = typeof window.missionCargoLoadItem === 'function' && window.missionCargoLoadItem(itemId, { render: false });
            setStatus(ok ? 'Ladung als geladen markiert.' : 'Ladung konnte nicht geladen werden.', ok ? 'good' : 'warn');
            render();
        } else if (action === 'cargo-unload') {
            const itemId = button.dataset.itemId || '';
            const airborne = cargoIsAirborne();
            const ok = typeof window.missionCargoUnloadItem === 'function'
                && window.missionCargoUnloadItem(itemId, { render: false, drop: airborne });
            setStatus(
                ok
                    ? (airborne ? 'Ladung abgeworfen.' : 'Ladung entladen und am Cargo-Spot abgestellt.')
                    : 'Ladung konnte nicht entladen werden.',
                ok ? 'good' : 'warn'
            );
            render();
        } else if (action === 'cargo-replace') {
            const itemId = button.dataset.itemId || '';
            const ok = typeof window.missionCargoReplaceEquipment === 'function'
                && window.missionCargoReplaceEquipment(itemId);
            setStatus(ok ? 'Gegenstand durch ein neues Exemplar ersetzt.' : 'Austausch derzeit nicht moeglich.', ok ? 'good' : 'warn');
            render();
        } else if (action === 'cargo-open-modal') {
            if (typeof window.openMissionGroundCargoDialog === 'function') {
                const opened = window.openMissionGroundCargoDialog();
                setStatus(
                    opened ? 'Verladefenster geöffnet.'
                        : (String(window.missionCargoStatus?.error || '').trim() || 'Verladefenster ist nur am Boden und im Stillstand verfügbar.'),
                    opened ? 'good' : 'warn'
                );
            } else if (typeof window.openMissionCargoDialog === 'function') {
                window.openMissionCargoDialog('load');
                setStatus('Verladefenster geöffnet.', 'good');
            } else {
                setStatus('Verladefenster nicht verfügbar.', 'error');
            }
        } else if (action === 'cargo-refresh-payload') {
            const req = cargoPayloadRequest(true);
            if (req === 'started') setStatus('Sim-Gewichte werden aktualisiert ...');
            else if (req === 'tracker_offline') setStatus('Tracker nicht verbunden.', 'warn');
            else if (req === 'sim_offline') setStatus('Simulator liefert keine Live-Daten.', 'warn');
            else if (req === 'sim_mode') setStatus('Im Sim-Mode nicht verfügbar.', 'warn');
            else if (req === 'busy') setStatus('Abruf läuft bereits ...');
            else if (req === 'cached') setStatus('Sim-Gewichte sind aktuell.', 'good');
            else setStatus('Sim-Gewichte aktuell nicht verfügbar.', 'warn');
        } else if (action === 'cargo-boardbook-time') {
            const itemId = button.dataset.itemId || '';
            const field = button.dataset.field || 'start';
            const ok = typeof window.missionCargoSetBoardBookTime === 'function'
                && window.missionCargoSetBoardBookTime(itemId, field, { source: 'side-menu' });
            setStatus(ok ? 'Bordbuch aktualisiert.' : 'Bordbuch konnte nicht aktualisiert werden.', ok ? 'good' : 'warn');
            render();
        }
    }

    function handleInput(event) {
        const field = event.target.dataset.field;
        const draft = state.editorDraft;
        if (!field || !draft) return;
        if (field === 'title') draft.title = event.target.value;
        if (field === 'chapter-title') {
            const chapter = draft.chapters[Number(event.target.dataset.chapterIndex)];
            if (chapter) chapter.title = event.target.value;
        }
        if (field === 'item-text') {
            const chapter = draft.chapters[Number(event.target.dataset.chapterIndex)];
            const item = chapter?.items?.[Number(event.target.dataset.itemIndex)];
            if (item) item.text = event.target.value;
        }
    }

    function handleChange(event) {
        const action = event.target.dataset.action;
        const field = event.target.dataset.field;
        if (action === 'toggle-item') {
            toggleItem(event.target.dataset.itemId, event.target.checked);
        } else if (action === 'toggle-visible') {
            setChecklistVisible(event.target.dataset.id, event.target.checked);
            render();
        } else if (action === 'toggle-community-sub') {
            setCommunitySubscribed(event.target.dataset.id, event.target.checked);
        } else if (action === 'toggle-publish-viewer') {
            setCustomPublished(event.target.dataset.id, event.target.checked);
        } else if (field === 'published' && state.editorDraft) {
            state.editorDraft.published = event.target.checked;
        }
    }

    function initDrawerEvents() {
        if (!drawerEl) return;
        ['pointerdown', 'mousedown', 'touchstart', 'click', 'dblclick', 'wheel'].forEach(type => {
            drawerEl.addEventListener(type, event => event.stopPropagation(), { passive: true });
        });
        ['pointerdown', 'click', 'wheel', 'input', 'change', 'keydown', 'scroll'].forEach(type => {
            drawerEl.addEventListener(type, resetDrawerIdleTimer, { passive: true, capture: true });
        });
        const pin = document.getElementById('mapSideDrawerPin');
        if (pin) pin.addEventListener('click', () => {
            drawerPinned = !drawerPinned;
            syncDrawerPin();
            resetDrawerIdleTimer();
        });
        const star = document.getElementById('mapSideDrawerFav');
        if (star) star.addEventListener('click', () => {
            toggleDrawerFavorite(favoriteIdForView(state.view));
            resetDrawerIdleTimer();
        });
        const tabs = document.getElementById('mapSideDrawerTabs');
        if (tabs) tabs.addEventListener('click', event => {
            const tab = event.target.closest('.map-side-drawer-fav-tab');
            if (tab) openDrawerFavorite(tab.dataset.favTool);
        });
        const mapEl = document.getElementById('map');
        if (tabs && mapEl && typeof ResizeObserver === 'function') {
            new ResizeObserver(() => positionDrawerTabs()).observe(mapEl);
        }
        window.addEventListener('resize', positionDrawerTabs);
        window.addEventListener('ga-efb-layout-change', positionDrawerTabs);
        bodyEl.addEventListener('click', handleClick);
        bodyEl.addEventListener('input', handleInput);
        bodyEl.addEventListener('change', handleChange);
    }

    function init() {
        drawerEl = document.getElementById('mapSideDrawer');
        handleEl = document.getElementById('mapSideDrawerHandle');
        bodyEl = document.getElementById('checklistDrawerBody');
        titleEl = document.getElementById('checklistDrawerTitle');
        statusEl = document.getElementById('checklistDrawerStatus');
        if (!drawerEl || !bodyEl) return;
        loadStateFromStorage();
        initDrawerEvents();
        render();
        scheduleCustomChecklistsForTracker(600);
        maybePullKvChecklists(true);
        setInterval(() => {
            if (document.visibilityState === 'visible') maybePullCommunity(false);
        }, COMMUNITY_POLL_TIMER_MS);
    }

    window.gaChecklistToggleDrawer = function(force) {
        if (!drawerEl) return;
        const nextOpen = typeof force === 'boolean' ? force : !isDrawerOpen();
        setDrawerOpen(nextOpen);
        if (nextOpen) {
            if (state.view === 'list' || state.view === 'manager') maybePullCommunity(false);
            if (state.view === 'list') maybePullKvChecklists();
            if (state.view === 'weather') ensureWeatherTool(false);
            if (state.view === 'radio') ensureRadioTool(false);
            if (state.view === 'place') ensurePlaceTool(false);
            if (state.view === 'nearest') ensureNearestTool(false);
            if (state.view === 'cargo') render();
            if (state.view === 'mission') render();
        }
    };

    window.gaChecklistCloseDrawer = function() {
        setDrawerOpen(false);
    };

    window.gaChecklistPullKv = function() {
        return maybePullKvChecklists(true);
    };

    window.gaChecklistPullCommunity = function() {
        return maybePullCommunity(true);
    };

    window.addEventListener('missioncargochange', () => {
        if (state.view === 'cargo' || state.view === 'mission') render();
    });
    window.addEventListener('missioncargopayloadchange', () => {
        if (state.view === 'cargo') render();
    });
    window.addEventListener('missioncontrolchange', () => {
        if (state.view === 'mission') render();
    });
    window.addEventListener('ga-sleepchange', (event) => {
        if (event?.detail?.sleeping) return;
        if (isDrawerOpen()) {
            if (state.view === 'list') maybePullKvChecklists(true);
            if (state.view === 'list' || state.view === 'manager' || state.view === 'home') maybePullCommunity(true);
        }
    });
    window.addEventListener('gatrackercapabilitieschange', (event) => {
        const nextToken = String(event?.detail?.connectionToken || '');
        if (nextToken && nextToken !== trackerConnectionToken) {
            trackerConnectionToken = nextToken;
            trackerLastPublishedHash = '';
        }
        scheduleCustomChecklistsForTracker(120);
    });
    setInterval(() => {
        if (document.visibilityState !== 'visible' || !isDrawerOpen() || !bodyEl) return;
        if (state.view === 'radio') {
            if (toolState.radio.key !== radioToolKey()) ensureRadioTool(false);
            updateRadioNavigationBadges();
            return;
        }
        if (state.view !== 'mission') return;
        // The EFB host refreshes semantic changes and live fields from tracker
        // snapshots. Replacing its entire menu here causes a one-second blink.
        if (window.gaChecklistHost?.missionView) return;
        const scrollTop = bodyEl.scrollTop;
        renderMissionView();
        bodyEl.scrollTop = scrollTop;
    }, 1000);

    window.gaChecklistRefresh = function() {
        if (!bodyEl || !isDrawerOpen() || state.view === 'editor' || state.view === 'import') return;
        const scroll = bodyEl.scrollTop;
        render(); bodyEl.scrollTop = scroll;
    };
    window.gaChecklistCurrentView = function() { return state.view; };
    window.gaChecklistOpen = function(view) {
        setDrawerOpen(true);
        if (view === 'checklists') openList();
        else if (view === 'home' || !view) { state.view = 'home'; render(); }
        else openTool(view);
    };

    // Language switch (web): redraw the open drawer. gaChecklistRefresh skips editor and import,
    // so typed text is never lost.
    if (window.GAI18n && typeof window.GAI18n.onChange === 'function') {
        window.GAI18n.onChange(() => { try { window.gaChecklistRefresh(); syncDrawerFavorites(); } catch (_) {} });
    }

    document.addEventListener('DOMContentLoaded', init);
})();
