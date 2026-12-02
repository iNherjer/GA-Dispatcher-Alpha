// One viewport veil avoids CSS filters changing fixed positioning or map rendering.
// It is a root sibling of the scaled EFB body, so UI scale cannot crop it.
const DISPLAY_BRIGHTNESS_KEY = 'ga_display_brightness';
function normalizeDisplayBrightness(value) {
    const n = Number(value);
    return value === null || value === '' || !Number.isFinite(n)
        ? 100 : Math.max(20, Math.min(100, Math.round(n)));
}
function initDisplayBrightness() {
    let veil = document.getElementById('gaDisplayDimmer');
    if (!veil) {
        veil = document.createElement('div');
        veil.id = 'gaDisplayDimmer';
        veil.setAttribute('aria-hidden', 'true');
        veil.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:#000;pointer-events:none;z-index:2147483647;';
        document.documentElement.appendChild(veil);
    }
    let saved = null;
    try { saved = localStorage.getItem(DISPLAY_BRIGHTNESS_KEY); } catch (_) {}
    window.setDisplayBrightness(saved, false);
}
window.setDisplayBrightness = function(value, persist = true) {
    const brightness = normalizeDisplayBrightness(value);
    const veil = document.getElementById('gaDisplayDimmer');
    if (veil) veil.style.opacity = String(1 - brightness / 100);
    const slider = document.getElementById('displayBrightnessSlider');
    const output = document.getElementById('displayBrightnessValue');
    if (slider) slider.value = String(brightness);
    if (output) output.textContent = brightness + ' %';
    if (persist) {
        try { localStorage.setItem(DISPLAY_BRIGHTNESS_KEY, String(brightness)); } catch (_) {}
    }
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initDisplayBrightness);
else initDisplayBrightness();

// Original standalone display menu and aircraft settings, shared with the EFB.
const MAP_HINT_DEFAULTS = {
    magentaLine: true,
    weather: true,
    windBarbs: true,
    cloudFields: true,
    metarAll: false,
    vfrIndex: false,
    terrainAvoid: false,
    traffic: true,
    favoriteAirports: true,
    autoZoom: false,
    zoomControl: false,
    telemetry: true,
    currentInfo: true,
    nextLeg: true,
    routeProgress: true,
    compass: true,
    lowFps: false
};
const MAP_SINGLE_CLICK_MODE_KEY = 'ga_map_single_click_mode';
const MAP_SINGLE_CLICK_MODES = ['off', 'tooltip', 'panels'];
const MAP_SINGLE_CLICK_MODE_LABELS = {
    off: 'Aus',
    tooltip: 'Tooltip',
    panels: 'Tafeln'
};
let mapSingleClickMode = 'off';

// UI language (i18n-core.js, web only). In the EFB there is no GAI18n: the German text is used.
function _mdcText(key, german, vars) {
    if (typeof window !== 'undefined' && window.GAI18n) return window.GAI18n.t(key, vars, german);
    return String(german).replace(/\{([a-zA-Z0-9_]+)\}/g, (m, n) => (vars && Object.prototype.hasOwnProperty.call(vars, n) ? String(vars[n]) : m));
}
function _mdcOnOff(on) { return on ? _mdcText('map.on', 'An') : _mdcText('map.off', 'Aus'); }
function _mdcSingleClickLabel(mode) { return _mdcText(`map.singleClick.${mode}`, MAP_SINGLE_CLICK_MODE_LABELS[mode]); }
window.mapHints = window.mapHints || { ...MAP_HINT_DEFAULTS };
Object.keys(MAP_HINT_DEFAULTS).forEach((key) => {
    if (!(key in window.mapHints)) window.mapHints[key] = MAP_HINT_DEFAULTS[key];
});
const MAP_HINT_SUBMENU_DEFAULTS = {
    weatherMenu: false,
    vfrIndexMenu: false,
    terrainAvoidMenu: false,
    infoWindowsMenu: false,
    clockMenu: false
};
window.mapHintSubmenus = window.mapHintSubmenus || { ...MAP_HINT_SUBMENU_DEFAULTS };
function loadMapHintSettings() {
    Object.keys(MAP_HINT_DEFAULTS).forEach(key => {
        let saved = null;
        try { saved = localStorage.getItem(`ga_map_hint_${key}`); } catch (_) {}
        if (saved === null) window.mapHints[key] = MAP_HINT_DEFAULTS[key];
        else window.mapHints[key] = saved !== 'false';
    });
    // Wetter-/Traffic-Flags mit bestehenden Zuständen synchronisieren
    if (typeof window.vpShowMapMetar === 'boolean') window.mapHints.weather = window.vpShowMapMetar;
    if (typeof window.vpTrafficMapVisible === 'boolean') window.mapHints.traffic = window.vpTrafficMapVisible;
    const storedSingleClickMode = String(localStorage.getItem(MAP_SINGLE_CLICK_MODE_KEY) || '').trim().toLowerCase();
    if (MAP_SINGLE_CLICK_MODES.includes(storedSingleClickMode)) {
        mapSingleClickMode = storedSingleClickMode;
    } else {
        // Ein bereits aktivierter alter Ein/Aus-Schalter entspricht der
        // bisherigen Vollansicht; ansonsten bleibt Einzelklick standardmäßig aus.
        mapSingleClickMode = localStorage.getItem('ga_map_hint_airportSingleClick') === 'true'
            ? 'panels'
            : 'off';
        localStorage.setItem(MAP_SINGLE_CLICK_MODE_KEY, mapSingleClickMode);
    }
    window.mapSingleClickMode = mapSingleClickMode;
}

function saveMapHintSetting(key) {
    if (!(key in MAP_HINT_DEFAULTS)) return;
    try { localStorage.setItem(`ga_map_hint_${key}`, String(Boolean(window.mapHints[key]))); } catch (_) {}
    if (window.gaPersistMapHintSetting) window.gaPersistMapHintSetting(key, Boolean(window.mapHints[key]));
}

window.isMapHintEnabled = function(key) {
    if (!(key in MAP_HINT_DEFAULTS)) return true;
    return window.mapHints[key] !== false;
};

function getMapSingleClickMode() {
    return MAP_SINGLE_CLICK_MODES.includes(mapSingleClickMode) ? mapSingleClickMode : 'off';
}

function setMapHintSubmenuOpen(key, open) {
    const ids = {
        weatherMenu: { btn: 'btnToggleWeatherMenu', panel: 'weatherMenuBlock', label: 'Wetter' },
        vfrIndexMenu: { btn: 'btnToggleVfrIndexMenu', panel: 'vfrIndexMenuBlock', label: 'VFR-Index' },
        terrainAvoidMenu: { btn: 'btnToggleTerrainAvoidMenu', panel: 'terrainAvoidMenuBlock', label: 'Terrain Avoid' },
        infoWindowsMenu: { btn: 'btnToggleInfoWindowsMenu', panel: 'infoWindowsMenuBlock', label: 'Info Fenster' },
        clockMenu: { btn: 'btnToggleClockMenu', panel: 'clockMenuBlock', label: 'Zeit' }
    };
    const meta = ids[key];
    if (!meta) return;
    const panel = document.getElementById(meta.panel);
    const btn = document.getElementById(meta.btn);
    const isOpen = !!open;
    if (window.mapHintSubmenus) window.mapHintSubmenus[key] = isOpen;
    if (panel) panel.style.display = isOpen ? 'block' : 'none';
    if (btn) {
        btn.textContent = isOpen ? '▾' : '▸';
        btn.classList.toggle('active', isOpen);
        btn.setAttribute('aria-expanded', String(isOpen));
    }
}

function closeAllMapHintSubmenus() {
    Object.keys(MAP_HINT_SUBMENU_DEFAULTS).forEach(k => setMapHintSubmenuOpen(k, false));
}

function positionMapHintsMenuInViewport() {
    const menu = document.getElementById('mapHintsMenu');
    const btn = document.getElementById('mapHintsBtn');
    if (!menu || !btn || menu.style.display !== 'block') return;
    const openInViewport = (typeof window._positionFloatingMenuInViewport === 'function')
        ? window._positionFloatingMenuInViewport
        : (typeof window._openFloatingMenuInViewport === 'function') ? window._openFloatingMenuInViewport
        : (typeof _openFloatingMenuInViewport === 'function' ? _openFloatingMenuInViewport : null);
    if (openInViewport) {
        openInViewport(menu, btn, false);
    }
}

window.toggleMapHintSubmenu = function(key, evt) {
    if (evt && typeof evt.stopPropagation === 'function') evt.stopPropagation();
    if (!(key in MAP_HINT_SUBMENU_DEFAULTS)) return;
    const nowOpen = !!(window.mapHintSubmenus && window.mapHintSubmenus[key]);
    Object.keys(MAP_HINT_SUBMENU_DEFAULTS).forEach(k => {
        let nextOpen = k === key ? !nowOpen : false;
        if (key === 'vfrIndexMenu' && k === 'weatherMenu') nextOpen = true;
        if (key === 'weatherMenu' && nowOpen && k === 'vfrIndexMenu') nextOpen = false;
        setMapHintSubmenuOpen(k, nextOpen);
    });
    positionMapHintsMenuInViewport();
};

function refreshMapHintMenuUi() {
    document.body.classList.toggle('map-drag-zoom-enabled', window.mapHints.zoomControl === true);
    const labels = {
        magentaLine: '🟣 Direkt-Linie',
        weather: '🌤️ Wetter',
        windBarbs: '🪁 Windbarben',
        cloudFields: '☁️ Wolkenfelder',
        metarAll: '📍 Alle METAR-Stationen',
        vfrIndex: '🧭 VFR-Index',
        terrainAvoid: '🏔️ Terrain Avoid',
        traffic: '✈️ Traffic',
        favoriteAirports: '⭐ Favoriten',
        autoZoom: '🔍 Autozoom',
        zoomControl: '🔎 Zoomsteuerung',
        telemetry: '📟 Telemetrie',
        currentInfo: '📍 Aktuell',
        nextLeg: '🧭 Wegpunkt-Info',
        routeProgress: '⏱ Route-Leiste',
        compass: '🔵 Kompassscheibe',
        lowFps: '🐢 Low FPS Mode'
    };
    const ids = {
        magentaLine: 'hintToggleMagentaLine',
        weather: 'hintToggleWeather',
        windBarbs: 'hintToggleWindBarbs',
        cloudFields: 'hintToggleCloudFields',
        metarAll: 'hintToggleMetarAll',
        vfrIndex: 'hintToggleVfrIndex',
        terrainAvoid: 'hintToggleTerrainAvoid',
        traffic: 'hintToggleTraffic',
        favoriteAirports: 'hintToggleFavoriteAirports',
        autoZoom: 'hintToggleAutoZoom',
        zoomControl: 'hintToggleZoomControl',
        telemetry: 'hintToggleTelemetry',
        currentInfo: 'hintToggleCurrentInfo',
        nextLeg: 'hintToggleNextLeg',
        routeProgress: 'hintToggleRouteProgress',
        compass: 'hintToggleCompass',
        lowFps: 'hintToggleLowFps'
    };
    Object.keys(ids).forEach(key => {
        const btn = document.getElementById(ids[key]);
        if (!btn) return;
        const on = window.mapHints[key] !== false;
        btn.textContent = `${_mdcText(`map.hint.${key}`, labels[key])} (${_mdcOnOff(on)})`;
        btn.style.background = on ? '#2E8B57' : '#444';
        btn.style.color = '#fff';
    });
    const singleClickButton = document.getElementById('hintToggleAirportSingleClick');
    if (singleClickButton) {
        const singleClickMode = getMapSingleClickMode();
        singleClickButton.textContent = _mdcText('map.singleClick.button', '🛩️ Einzelklick: {mode}', { mode: _mdcSingleClickLabel(singleClickMode) });
        singleClickButton.style.background = singleClickMode === 'panels'
            ? '#2E8B57'
            : (singleClickMode === 'tooltip' ? '#8a6717' : '#444');
        singleClickButton.style.color = '#fff';
        singleClickButton.setAttribute(
            'aria-label',
            _mdcText('map.singleClick.aria', 'Einzelklick für Flugplätze, VRPs und Navaids: {mode}', { mode: _mdcSingleClickLabel(singleClickMode) })
        );
    }
    if (typeof updateSnapButtonUI === 'function') updateSnapButtonUI();
    Object.keys(MAP_HINT_SUBMENU_DEFAULTS).forEach(k => {
        const isOpen = !!(window.mapHintSubmenus && window.mapHintSubmenus[k]);
        setMapHintSubmenuOpen(k, isOpen);
    });
    if (typeof vpUpdateVfrUi === 'function') vpUpdateVfrUi();
    if (typeof updateTerrainAvoidThresholdUi === 'function') updateTerrainAvoidThresholdUi();
    if (typeof updateMapWeatherSourceBtn === 'function') updateMapWeatherSourceBtn();
    if (typeof updateRouteLegLabelModeButton === 'function') updateRouteLegLabelModeButton();
    if (typeof window.refreshMapAutoZoomUi === 'function') window.refreshMapAutoZoomUi();
    if (window.gaMapDisplayAdapter) window.gaMapDisplayAdapter.refreshUi();
    window.refreshMapWeatherQuickControls?.();
    positionMapHintsMenuInViewport();
}

window.toggleMapHint = function(key) {
    if (!(key in MAP_HINT_DEFAULTS)) return;
    if (window.gaMapDisplayAdapter && !window.gaMapDisplayAdapter.supports(key)) return;
    window.mapHints[key] = !(window.mapHints[key] !== false);
    saveMapHintSetting(key);
    if (key === 'zoomControl') window.dispatchEvent(new Event('ga-map-zoom-control-changed'));
    if (key === 'favoriteAirports' && typeof window.gaRenderFavoriteAirportStars === 'function') window.gaRenderFavoriteAirportStars();
    if (window.gaMapDisplayAdapter) window.gaMapDisplayAdapter.apply(key);
    else applyMapHintEffects(key);
    refreshMapHintMenuUi();
};

window.toggleMapHintsMenu = function(force) {
    const menu = document.getElementById('mapHintsMenu');
    const btn = document.getElementById('mapHintsBtn');
    if (!menu) return;
    const isOpen = menu.style.display === 'block';
    const nextOpen = typeof force === 'boolean' ? force : !isOpen;
    if (nextOpen) {
        refreshMapHintMenuUi();
        if (btn) {
            const open = window._openFloatingMenuInViewport;
            if (typeof open === 'function') open(menu, btn, false);
            else { menu.style.display = 'block'; positionMapHintsMenuInViewport(); }
        } else {
            menu.style.display = 'block';
        }
        if (typeof window.gaBringMapOverlayToFront === 'function') window.gaBringMapOverlayToFront(menu);
    } else {
        menu.style.display = 'none';
    }
    if (typeof window.gaSetMapFloatingMenuButtonOpen === 'function') {
        window.gaSetMapFloatingMenuButtonOpen('mapHintsBtn', nextOpen);
    } else if (btn) {
        btn.classList.toggle('map-menu-open', nextOpen);
        btn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    }
    if (!nextOpen) {
        closeAllMapHintSubmenus();
        const planeMenu = document.getElementById('vpPlaneIconMenu');
        if (planeMenu) planeMenu.style.display = 'none';
        const planeBtn = document.getElementById('btnTogglePlaneIconMenu');
        if (planeBtn) planeBtn.classList.remove('active');
        const trafficMenu = document.getElementById('vpTrafficIconMenu');
        if (trafficMenu) trafficMenu.style.display = 'none';
        const trafficBtn = document.getElementById('btnToggleTrafficIconMenu');
        if (trafficBtn) trafficBtn.classList.remove('active');
    }
};

const PLANE_ICON_COLOR_KEY = 'ga_plane_color';
const PLANE_ICON_SIZE_KEY = 'ga_plane_size';
const PLANE_ICON_DEFAULT_COLOR = '#f2c12e';
const PLANE_ICON_DEFAULT_SIZE = 40;
const PLANE_ICON_MIN_SIZE = 20;
const PLANE_ICON_MAX_SIZE = 100;
function normalizePlaneIconColor(value) {
    const v = String(value || '').trim();
    return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v) ? v : null;
}

function normalizePlaneIconSize(value) {
    const n = parseInt(value, 10);
    if (!Number.isFinite(n)) return null;
    return Math.min(PLANE_ICON_MAX_SIZE, Math.max(PLANE_ICON_MIN_SIZE, n));
}

const PLANE_ICON_KIND_KEY = 'ga_plane_icon_kind';
const PLANE_ICON_KINDS = ['classic', 'single', 'twin', 'jet', 'heavy', 'heli'];
const PLANE_ICON_KIND_LABELS = { classic: 'Klassik', single: '1-mot', twin: '2-mot', jet: 'Jet', heavy: 'Heavy', heli: 'Heli' };

function normalizePlaneIconKind(value) {
    return PLANE_ICON_KINDS.includes(value) ? value : null;
}

function readGlobalPlaneIcon() {
    let color = null, size = null, kind = null;
    try {
        color = normalizePlaneIconColor(localStorage.getItem(PLANE_ICON_COLOR_KEY));
        size = normalizePlaneIconSize(localStorage.getItem(PLANE_ICON_SIZE_KEY));
        kind = normalizePlaneIconKind(localStorage.getItem(PLANE_ICON_KIND_KEY));
    } catch (_) {}
    return { color: color || PLANE_ICON_DEFAULT_COLOR, size: size || PLANE_ICON_DEFAULT_SIZE, kind: kind || 'classic' };
}

window.getGlobalPlaneIcon = readGlobalPlaneIcon;

// The aircraft profile (preset) may bring its own icon. app.js provides it:
// window.gaActivePlaneIconProfile() -> { id, name, icon: { custom, kind, color, size } } | null
function activePlaneIconProfile() {
    try {
        const profile = typeof window.gaActivePlaneIconProfile === 'function' ? window.gaActivePlaneIconProfile() : null;
        return profile && profile.icon && profile.icon.custom === true ? profile : null;
    } catch (_) { return null; }
}

// Icon, colour and size that apply right now, and where they come from.
window.getOwnPlaneIcon = function() {
    const global = readGlobalPlaneIcon();
    const profile = activePlaneIconProfile();
    if (!profile) return { ...global, source: 'global' };
    return {
        color: normalizePlaneIconColor(profile.icon.color) || global.color,
        size: normalizePlaneIconSize(profile.icon.size) || global.size,
        kind: normalizePlaneIconKind(profile.icon.kind) || global.kind,
        source: 'profile', profileId: profile.id, profileName: profile.name
    };
};

let appliedPlaneIconKind = null;
function renderPlaneIconUi(icon) {
    const colorPicker = document.getElementById('vpPlaneColorPicker');
    if (colorPicker && colorPicker.value !== icon.color) colorPicker.value = icon.color;
    const sizeSlider = document.getElementById('vpPlaneSizeSlider');
    if (sizeSlider) sizeSlider.value = String(icon.size);
    const sizeLabel = document.getElementById('vpPlaneSizeValue');
    if (sizeLabel) sizeLabel.textContent = `${icon.size} px`;
    document.querySelectorAll('#vpPlaneKindOptions [data-plane-kind]').forEach(btn => {
        const active = btn.dataset.planeKind === icon.kind;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const source = document.getElementById('vpPlaneIconSource');
    if (source) {
        const text = icon.source === 'profile'
            ? (typeof window.GAI18n?.phrase === 'function' ? window.GAI18n.phrase('Profil-Icon') : 'Profil-Icon') + ` · ${icon.profileName || ''}`
            : (typeof window.GAI18n?.phrase === 'function' ? window.GAI18n.phrase('Globales Icon') : 'Globales Icon');
        source.textContent = text;
        source.dataset.source = icon.source;
        source.title = icon.source === 'profile'
            ? (window.GAI18n?.phrase?.('Änderungen werden im Flugzeug-Profil gespeichert.') || 'Änderungen werden im Flugzeug-Profil gespeichert.')
            : (window.GAI18n?.phrase?.('Gilt für alle Profile ohne eigenes Icon.') || 'Gilt für alle Profile ohne eigenes Icon.');
    }
}

// Apply the icon that applies right now (call after a profile change).
window.applyOwnPlaneIcon = function() {
    const icon = window.getOwnPlaneIcon();
    document.documentElement.style.setProperty('--plane-color', icon.color);
    document.documentElement.style.setProperty('--plane-size', `${icon.size}px`);
    window.gaOwnPlaneIconKind = icon.kind;
    renderPlaneIconUi(icon);
    if (appliedPlaneIconKind !== icon.kind) {
        appliedPlaneIconKind = icon.kind;
        if (typeof window.refreshOwnPlaneIcon === 'function') window.refreshOwnPlaneIcon();
    }
    window.vpBgNeedsUpdate = true;
    return icon;
};

// Changes from the map menu go to the profile when it uses its own icon,
// otherwise to the global setting.
function applyPlaneIconSettings({ color, size, kind, persist = false } = {}) {
    const patch = {};
    if (normalizePlaneIconColor(color)) patch.color = normalizePlaneIconColor(color);
    if (normalizePlaneIconSize(size)) patch.size = normalizePlaneIconSize(size);
    if (normalizePlaneIconKind(kind)) patch.kind = normalizePlaneIconKind(kind);
    if (persist && Object.keys(patch).length) {
        const profile = activePlaneIconProfile();
        if (profile && typeof window.gaSavePlaneIconProfile === 'function') {
            window.gaSavePlaneIconProfile(profile.id, patch);
        } else {
            try {
                if (patch.color) localStorage.setItem(PLANE_ICON_COLOR_KEY, patch.color);
                if (patch.size) localStorage.setItem(PLANE_ICON_SIZE_KEY, String(patch.size));
                if (patch.kind) localStorage.setItem(PLANE_ICON_KIND_KEY, patch.kind);
            } catch (_) {}
        }
    }
    return window.applyOwnPlaneIcon();
}

function buildPlaneKindOptions() {
    const box = document.getElementById('vpPlaneKindOptions');
    const pres = window.GAMapLivePresentation;
    if (!box || box.dataset.built === '1' || !pres || typeof pres.aircraftHtml !== 'function') return;
    box.dataset.built = '1';
    box.innerHTML = PLANE_ICON_KINDS.map(kind => {
        const label = window.GAI18n?.phrase?.(PLANE_ICON_KIND_LABELS[kind]) || PLANE_ICON_KIND_LABELS[kind];
        return `<button type="button" class="vp-plane-kind" data-plane-kind="${kind}" aria-pressed="false" title="${label}">`
            + `<span class="vp-plane-kind-preview" style="--plane-size:26px">${pres.aircraftHtml(kind)}</span>`
            + `<span class="vp-plane-kind-label">${label}</span></button>`;
    }).join('');
    box.querySelectorAll('[data-plane-kind]').forEach(btn => btn.addEventListener('click', (e) => {
        e.stopPropagation();
        applyPlaneIconSettings({ kind: btn.dataset.planeKind, persist: true });
    }));
}

function initPlaneIconSettingsUi() {
    buildPlaneKindOptions();
    window.applyOwnPlaneIcon();

    const colorPicker = document.getElementById('vpPlaneColorPicker');
    if (colorPicker && !colorPicker.dataset.boundPlaneIcon) {
        colorPicker.dataset.boundPlaneIcon = '1';
        colorPicker.addEventListener('input', (e) => {
            applyPlaneIconSettings({ color: e.target.value, persist: true });
        });
    }

    const sizeSlider = document.getElementById('vpPlaneSizeSlider');
    if (sizeSlider && !sizeSlider.dataset.boundPlaneIcon) {
        sizeSlider.dataset.boundPlaneIcon = '1';
        sizeSlider.addEventListener('input', (e) => {
            applyPlaneIconSettings({ size: e.target.value, persist: true });
        });
    }
    initTrafficIconSettingsUi();
    initIconShadowSettingsUi();
}

// Traffic icons: size and black outline, shown next to the aircraft icon menu.
const TRAFFIC_ICON_SIZE_KEY = 'ga_traffic_icon_size';
const TRAFFIC_ICON_OUTLINE_KEY = 'ga_traffic_icon_outline';
const TRAFFIC_ICON_DEFAULT_SIZE = 28;
const TRAFFIC_ICON_DEFAULT_OUTLINE = 1.5;
const TRAFFIC_ICON_MIN_SIZE = 16;
const TRAFFIC_ICON_MAX_SIZE = 56;
const TRAFFIC_ICON_MAX_OUTLINE = 3;
let trafficIconSettings = { size: TRAFFIC_ICON_DEFAULT_SIZE, outline: TRAFFIC_ICON_DEFAULT_OUTLINE };

function normalizeTrafficIconSize(value) {
    const n = parseInt(value, 10);
    if (!Number.isFinite(n)) return null;
    return Math.min(TRAFFIC_ICON_MAX_SIZE, Math.max(TRAFFIC_ICON_MIN_SIZE, n));
}

function normalizeTrafficIconOutline(value) {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    if (!Number.isFinite(n)) return null;
    return Math.min(TRAFFIC_ICON_MAX_OUTLINE, Math.max(0, Math.round(n * 2) / 2));
}

window.getTrafficIconSettings = function() {
    return { size: trafficIconSettings.size, outline: trafficIconSettings.outline };
};

function applyTrafficIconSettings({ size, outline, persist = false } = {}) {
    const nextSize = normalizeTrafficIconSize(size) ?? trafficIconSettings.size;
    const nextOutline = normalizeTrafficIconOutline(outline) ?? trafficIconSettings.outline;
    const changed = nextSize !== trafficIconSettings.size || nextOutline !== trafficIconSettings.outline;
    trafficIconSettings = { size: nextSize, outline: nextOutline };
    if (persist) {
        try {
            localStorage.setItem(TRAFFIC_ICON_SIZE_KEY, String(nextSize));
            localStorage.setItem(TRAFFIC_ICON_OUTLINE_KEY, String(nextOutline));
        } catch (_) {}
    }
    const sizeSlider = document.getElementById('vpTrafficSizeSlider');
    if (sizeSlider) sizeSlider.value = String(nextSize);
    const sizeLabel = document.getElementById('vpTrafficSizeValue');
    if (sizeLabel) sizeLabel.textContent = `${nextSize} px`;
    const outlineSlider = document.getElementById('vpTrafficOutlineSlider');
    if (outlineSlider) outlineSlider.value = String(nextOutline);
    const outlineLabel = document.getElementById('vpTrafficOutlineValue');
    if (outlineLabel) outlineLabel.textContent = `${nextOutline.toFixed(1)} px`;
    if (changed && typeof window.refreshTrafficIcons === 'function') window.refreshTrafficIcons();
}

function initTrafficIconSettingsUi() {
    let storedSize = null, storedOutline = null;
    try {
        storedSize = normalizeTrafficIconSize(localStorage.getItem(TRAFFIC_ICON_SIZE_KEY));
        storedOutline = normalizeTrafficIconOutline(localStorage.getItem(TRAFFIC_ICON_OUTLINE_KEY));
    } catch (_) {}
    applyTrafficIconSettings({
        size: storedSize ?? TRAFFIC_ICON_DEFAULT_SIZE,
        outline: storedOutline ?? TRAFFIC_ICON_DEFAULT_OUTLINE
    });
    const sizeSlider = document.getElementById('vpTrafficSizeSlider');
    if (sizeSlider && !sizeSlider.dataset.boundTrafficIcon) {
        sizeSlider.dataset.boundTrafficIcon = '1';
        sizeSlider.addEventListener('input', (e) => applyTrafficIconSettings({ size: e.target.value, persist: true }));
    }
    const outlineSlider = document.getElementById('vpTrafficOutlineSlider');
    if (outlineSlider && !outlineSlider.dataset.boundTrafficIcon) {
        outlineSlider.dataset.boundTrafficIcon = '1';
        outlineSlider.addEventListener('input', (e) => applyTrafficIconSettings({ outline: e.target.value, persist: true }));
    }
}

// Shadow of the aircraft icons (own and traffic): on/off, darkest value, sharpness.
const ICON_SHADOW_KEY = 'ga_icon_shadow_v2'; // slider positions, 0.5 = calibrated default
const ICON_SHADOW_DEFAULT = { on: true, dark: 0.5, sharp: 0.5, reach: 0.5 };
let iconShadowSettings = { ...ICON_SHADOW_DEFAULT };

function normalizeIconShadow(value) {
    const v = value && typeof value === 'object' ? value : {};
    const unit = (n, d) => Number.isFinite(Number(n)) ? Math.min(1, Math.max(0, Math.round(Number(n) * 100) / 100)) : d;
    return { on: v.on !== false, dark: unit(v.dark, ICON_SHADOW_DEFAULT.dark), sharp: unit(v.sharp, ICON_SHADOW_DEFAULT.sharp), reach: unit(v.reach, ICON_SHADOW_DEFAULT.reach) };
}

window.getIconShadowSettings = function() { return { ...iconShadowSettings }; };

function applyIconShadowSettings(patch = {}, persist = false) {
    iconShadowSettings = normalizeIconShadow({ ...iconShadowSettings, ...patch });
    if (persist) { try { localStorage.setItem(ICON_SHADOW_KEY, JSON.stringify(iconShadowSettings)); } catch (_) {} }
    // A toggle button like the other display switches (Coherent draws no custom checkbox here).
    const on = document.getElementById('vpIconShadowToggle');
    if (on) {
        on.textContent = `${_mdcText('map.menu.shadowButton', '🌗 Schattenwurf')} (${_mdcOnOff(iconShadowSettings.on)})`;
        on.style.background = iconShadowSettings.on ? '#2E8B57' : '#444';
        on.style.color = '#fff';
        on.setAttribute('aria-pressed', iconShadowSettings.on ? 'true' : 'false');
    }
    const dark = document.getElementById('vpIconShadowDark');
    if (dark) { dark.value = String(Math.round(iconShadowSettings.dark * 100)); dark.disabled = !iconShadowSettings.on; }
    const darkLabel = document.getElementById('vpIconShadowDarkValue');
    if (darkLabel) darkLabel.textContent = `${Math.round(iconShadowSettings.dark * 100)} %`;
    const sharp = document.getElementById('vpIconShadowSharp');
    if (sharp) { sharp.value = String(Math.round(iconShadowSettings.sharp * 100)); sharp.disabled = !iconShadowSettings.on; }
    const sharpLabel = document.getElementById('vpIconShadowSharpValue');
    if (sharpLabel) sharpLabel.textContent = `${Math.round(iconShadowSettings.sharp * 100)} %`;
    const reach = document.getElementById('vpIconShadowReach');
    if (reach) { reach.value = String(Math.round(iconShadowSettings.reach * 100)); reach.disabled = !iconShadowSettings.on; }
    const reachLabel = document.getElementById('vpIconShadowReachValue');
    if (reachLabel) reachLabel.textContent = `${Math.round(iconShadowSettings.reach * 100)} %`;
    if (typeof window.refreshOwnPlaneShadow === 'function') window.refreshOwnPlaneShadow();
    if (typeof window.refreshTrafficIcons === 'function') window.refreshTrafficIcons();
}

function initIconShadowSettingsUi() {
    let stored = null;
    try { stored = JSON.parse(localStorage.getItem(ICON_SHADOW_KEY) || 'null'); } catch (_) {}
    applyIconShadowSettings(stored || {});
    const on = document.getElementById('vpIconShadowToggle');
    if (on && !on.dataset.boundShadow) {
        on.dataset.boundShadow = '1';
        on.addEventListener('click', (e) => { e.stopPropagation(); applyIconShadowSettings({ on: !iconShadowSettings.on }, true); });
    }
    for (const [id, key] of [['vpIconShadowDark', 'dark'], ['vpIconShadowSharp', 'sharp'], ['vpIconShadowReach', 'reach']]) {
        const input = document.getElementById(id);
        if (input && !input.dataset.boundShadow) {
            input.dataset.boundShadow = '1';
            input.addEventListener('input', (e) => applyIconShadowSettings({ [key]: Number(e.target.value) / 100 }, true));
        }
    }
}

    function toggleVpTrafficIconMenu(e) {
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
        const menu = document.getElementById('vpTrafficIconMenu');
        const btn = document.getElementById('btnToggleTrafficIconMenu');
        if (!menu || !btn) return;
        const open = menu.style.display === 'block';
        menu.style.display = open ? 'none' : 'block';
        btn.classList.toggle('active', !open);
    }

    function toggleVpPlaneIconMenu(e) {
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
        const menu = document.getElementById('vpPlaneIconMenu');
        const btn = document.getElementById('btnTogglePlaneIconMenu');
        if (!menu || !btn) return;
        const open = menu.style.display === 'block';
        menu.style.display = open ? 'none' : 'block';
        btn.classList.toggle('active', !open);
    }

    document.addEventListener('click', (e) => {
        const menu = document.getElementById('mapHintsMenu');
        if (!menu || menu.style.display !== 'block') return;
        const t = e.target;
        if (t && t.closest && (t.closest('#mapHintsMenu') || t.closest('#mapHintsBtn'))) return;
        window.toggleMapHintsMenu(false);
    }, true);

// Original route leg labels: angle, size, distance and planned-speed duration.
let routeLegLabelMarkers = [];
const ROUTE_LEG_LABEL_MODE_KEY = 'ga_route_leg_label_mode';
const ROUTE_LEG_LABEL_MODES = ['distance', 'duration', 'both'];
let routeLegLabelMode = ROUTE_LEG_LABEL_MODES.includes(localStorage.getItem(ROUTE_LEG_LABEL_MODE_KEY))
    ? localStorage.getItem(ROUTE_LEG_LABEL_MODE_KEY)
    : 'distance';
function ensureRouteLegLabelPane() {
    if (!map) return;
    if (map.getPane('routeLegLabelPane')) return;
    const pane = map.createPane('routeLegLabelPane');
    pane.style.zIndex = '350'; // Unter der Route (Overlay-Pane ~400)
    pane.style.pointerEvents = 'none';
}

function clearRouteLegLabels() {
    if (!map || !routeLegLabelMarkers.length) return;
    routeLegLabelMarkers.forEach(m => map.removeLayer(m));
    routeLegLabelMarkers = [];
}

function getLegScreenAngle(p1, p2) {
    const a = map.latLngToLayerPoint([p1.lat, p1.lng || p1.lon]);
    const b = map.latLngToLayerPoint([p2.lat, p2.lng || p2.lon]);
    let angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    if (angle > 90) angle -= 180;
    if (angle < -90) angle += 180;
    return angle;
}

function formatNm(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return '0.0';
    return (Math.round(n * 10) / 10).toFixed(1);
}

function formatLegDurationMinutes(distNm) {
    const speedKts = Math.max(1, getTasForRouteEstimate());
    const dist = Number(distNm);
    if (!Number.isFinite(dist) || dist <= 0) return '0 min';
    const minutes = Math.max(1, Math.round((dist / speedKts) * 60));
    return `${minutes} min`;
}

function getRouteLegLabelDetail(nav) {
    const distText = `${formatNm(nav.dist)} NM`;
    const durationText = formatLegDurationMinutes(nav.dist);
    if (routeLegLabelMode === 'duration') return durationText;
    if (routeLegLabelMode === 'both') return `${distText} / ${durationText}`;
    return distText;
}

function getRouteLegLabelWidthPx(detailText, fontSize) {
    const minWidth = routeLegLabelMode === 'both' ? 108 : 68;
    const textWidth = Math.ceil(String(detailText || '').length * fontSize * 0.62) + 18;
    return Math.max(minWidth, textWidth);
}

function updateRouteLegLabelModeButton() {
    const btn = document.getElementById('routeLegLabelModeBtn');
    if (!btn) return;
    const labels = {
        distance: 'Distanz',
        duration: 'Dauer',
        both: 'Distanz + Dauer'
    };
    const mode = labels[routeLegLabelMode] ? routeLegLabelMode : 'distance';
    btn.textContent = _mdcText('map.legs.button', '📏 Legs: {mode}', { mode: _mdcText(`map.legs.${mode}`, labels[mode]) });
    btn.title = _mdcText('map.legs.title', 'Leg-Anzeige wechseln: Distanz, Dauer oder beides. Dauer basiert auf dem Speed-Setting im Hauptmenü.');
}

window.cycleRouteLegLabelMode = function() {
    const currentIdx = ROUTE_LEG_LABEL_MODES.indexOf(routeLegLabelMode);
    routeLegLabelMode = ROUTE_LEG_LABEL_MODES[(currentIdx + 1) % ROUTE_LEG_LABEL_MODES.length] || 'distance';
    localStorage.setItem(ROUTE_LEG_LABEL_MODE_KEY, routeLegLabelMode);
    updateRouteLegLabelModeButton();
    renderRouteLegLabels();
};

function renderRouteLegLabels() {
    clearRouteLegLabels();
    if (!map || !routeWaypoints || routeWaypoints.length < 2) return;
    ensureRouteLegLabelPane();
    const zoom = map.getZoom ? map.getZoom() : 10;
    const fontSize = Math.max(9, Math.min(14, Math.round(9 + ((zoom - 6) / 7) * 5)));
    const gap = Math.max(7, Math.round(fontSize * 0.4) + 4);

    for (let i = 0; i < routeWaypoints.length - 1; i++) {
        const p1 = routeWaypoints[i];
        const p2 = routeWaypoints[i + 1];
        if (!routeLegShouldRenderOnMainMap(p1, p2)) continue;
        const nav = calcNav(p1.lat, p1.lng || p1.lon, p2.lat, p2.lng || p2.lon);

        const midLat = (p1.lat + p2.lat) / 2;
        const midLng = ((p1.lng || p1.lon) + (p2.lng || p2.lon)) / 2;
        const angle = getLegScreenAngle(p1, p2).toFixed(1);
        const detailText = getRouteLegLabelDetail(nav);
        const labelWidth = getRouteLegLabelWidthPx(detailText, fontSize);

        const html = `
            <div class="route-leg-label" style="transform: translate(-50%, -50%) rotate(${angle}deg); --leg-fz:${fontSize}px; --leg-gap:${gap}px; --leg-w:${labelWidth}px;">
                <div class="route-leg-course">${nav.brng}°</div>
                <div class="route-leg-detail">${detailText}</div>
            </div>
        `;

        const labelIcon = L.divIcon({
            className: 'route-leg-label-icon',
            html,
            iconSize: [0, 0],
            iconAnchor: [0, 0]
        });

        const marker = L.marker([midLat, midLng], {
            icon: labelIcon,
            interactive: false,
            pane: 'routeLegLabelPane'
        }).addTo(map);

        routeLegLabelMarkers.push(marker);
    }
}

function routeLegShouldRenderOnMainMap(p1 = null, p2 = null) {
    const hasPoiChain = !!(
        typeof currentMissionData !== 'undefined'
        && currentMissionData
        && currentMissionData.poiChain
    );
    if (!hasPoiChain) return true;
    return true;
}

function getTasForRouteEstimate() {
    if (window.gaProfileDataProvider && Number.isFinite(window.gaProfileDataProvider.tasKts)) return window.gaProfileDataProvider.tasKts;
    return parseInt(document.getElementById('tasSlider')?.value || 160, 10) || 160;
}

// Language switch (web): redraw the menu labels. Display only.
if (typeof window !== 'undefined' && window.GAI18n && typeof window.GAI18n.onChange === 'function') {
    window.GAI18n.onChange(() => {
        try { refreshMapHintMenuUi(); } catch (_) {}
        try { updateRouteLegLabelModeButton(); } catch (_) {}
    });
}
