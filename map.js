/* === MAP, ROUTING & LEAFLET ENGINE === */
if (!document.getElementById('route-anim-style')) {
    const style = document.createElement('style');
    style.id = 'route-anim-style';
    // -20 lässt die Striche der Linie vorwärts (Richtung Ziel) fließen
    style.innerHTML = `
        @keyframes routeDashAnim { to { stroke-dashoffset: -20; } }
        .animated-route-line { animation: routeDashAnim 1.5s linear infinite; }
        .mission-arrival-guide-line { animation: routeDashAnim 1.5s linear infinite; }
        .low-fps-mode .animated-route-line { animation: none !important; stroke-dasharray: none !important; }
        .low-fps-mode .mission-arrival-guide-line { animation: none !important; }
        .low-fps-mode .live-plane-marker .live-plane-inner,
        .low-fps-mode .live-plane-marker .live-plane-inner > svg { filter: none !important; }
        .mission-target-location-label {
            background: rgba(17, 24, 39, 0.92);
            border: 1px solid rgba(255, 159, 28, 0.88);
            color: #fff7ed;
            font-weight: 700;
            box-shadow: 0 2px 8px rgba(0,0,0,0.35);
        }
    `;
    document.head.appendChild(style);
}
/* =========================================================
   7. KARTE (LEAFLET, KARTENTISCH & MESS-WERKZEUG)
   ========================================================= */
const hitBoxHtml = (color) => `<div class="pin-hitbox"><div class="pin-dot" style="background-color: ${color};"></div></div>`;
const hitBoxIcon = (color) => L.divIcon({ className: 'custom-pin', html: hitBoxHtml(color), iconSize: [34, 34], iconAnchor: [17, 17] });

const startIcon = L.divIcon(window.GAMapRouteEditCore.markerOptions(0, 2)), destIcon = L.divIcon(window.GAMapRouteEditCore.markerOptions(1, 2));
const wpIcon = L.divIcon(window.GAMapRouteEditCore.markerOptions(1, 3));
const poiIcon = L.divIcon({ className: 'custom-pin', html: `<div class="pin-hitbox" style="cursor: move;"><div class="pin-dot" style="background-color: #b266ff; border: 2px solid #fff;"></div></div>`, iconSize: [34, 34], iconAnchor: [17, 17] });
const VP_VFR_INDEX_MIN_UPDATE_MS = 30 * 60 * 1000;
const VP_VFR_INDEX_MAX_POINTS = 72;
const VP_VFR_INDEX_MIN_VISIBLE_ZOOM = 8;
const VP_VFR_OVERLAY_AUTO_HIDE_ZOOM = 15;
const VP_VFR_INDEX_MAX_VISIBLE_ZOOM = VP_VFR_OVERLAY_AUTO_HIDE_ZOOM;
const VP_VFR_SECTOR_BORDER_MIN_VISIBLE_ZOOM = Math.max(0, VP_VFR_INDEX_MIN_VISIBLE_ZOOM - 2);
const VP_VFR_SECTOR_AMPEL_MIN_VISIBLE_ZOOM = VP_VFR_INDEX_MIN_VISIBLE_ZOOM;
const VP_VFR_AMPEL_MODE_DEFAULT = 'sun';
const VP_GAFOR_REF_TERRAIN_Z = 10;
const VP_GAFOR_REF_MAX_SAMPLES = 1400;
const VP_GAFOR_REF_CACHE_MAX = 420;
const VP_MOSMIX_PROXY_URL = 'https://ga-proxy.einherjer.workers.dev/api/mosmix';
const VP_MOSMIX_ACTIVE_COUNTRIES = new Set(['DE']);
const VP_GAFOR_SECTOR_MODE_COUNTRIES = new Set(['DE']);
const VP_GAFOR_SECTOR_PROJ_COS_LAT_DE = Math.cos((51.2 * Math.PI) / 180);
const VP_GAFOR_SECTOR_DOMAIN_DE = [
    [55.05, 8.20],
    [54.80, 14.90],
    [52.20, 15.00],
    [48.00, 13.80],
    [47.40, 12.00],
    [47.45, 7.45],
    [47.95, 7.40],
    [48.85, 7.32],
    [49.70, 7.05],
    [50.55, 6.18],
    [51.55, 6.06],
    [52.70, 6.28],
    [53.80, 6.70],
    [55.05, 8.20]
];
const VP_GAFOR_SECTOR_META_DE = {
    '02': { name: 'Nordfriesland-Dithmarschen', refFt: 100 },
    '03': { name: 'Schleswig-Holsteinische Geest', refFt: 200 },
    '04': { name: 'Schleswig-Holsteinisches Huegelland', refFt: 300 },
    '05': { name: 'Nordwestliches Niedersachsen', refFt: 200 },
    '06': { name: 'Lueneburger Heide', refFt: 400 },
    '07': { name: 'Westliches Niedersachsen', refFt: 300 },
    '08': { name: 'Hannover und Braunschweig', refFt: 600 },
    '11': { name: 'Mecklenburgisches Tiefland', refFt: 300 },
    '12': { name: 'Vorpommern', refFt: 200 },
    '13': { name: 'Westliche Meckl. Seenplatte und Prignitz', refFt: 400 },
    '14': { name: 'Oestliche Meckl. Seenplatte und Uckermark', refFt: 400 },
    '15': { name: 'Altmark', refFt: 400 },
    '16': { name: 'Flaeming', refFt: 600 },
    '17': { name: 'Havelland', refFt: 300 },
    '18': { name: 'Barnim und Oderbruch', refFt: 400 },
    '20': { name: 'Magdeburger Boerde und noerdl. Harzvorland', refFt: 700 },
    '22': { name: 'Leipziger Tieflandsbucht/Elbe-Elster', refFt: 600 },
    '23': { name: 'Niederlausitzer Heiden', refFt: 600 },
    '24': { name: 'Thueringer Becken', refFt: 1400 },
    '25': { name: 'Mittelsaechsisches Huegelland', refFt: 1300 },
    '26': { name: 'Oberlausitz und Lausitzer Gebirge', refFt: 1500 },
    '32': { name: 'Muensterland', refFt: 500 },
    '33': { name: 'Ruhrgebiet und Ostwestfalen', refFt: 800 },
    '34': { name: 'Niederrheinische Bucht', refFt: 700 },
    '36': { name: 'Sauerland', refFt: 2400 },
    '44': { name: 'Rheinpfalz und Saarland', refFt: 1900 },
    '45': { name: 'Rhein-Main Gebiet und Wetterau', refFt: 800 },
    '50': { name: 'Suedlicher Oberrheingraben', refFt: 1100 },
    '53': { name: 'Oberer/mittlerer Neckarraum', refFt: 1700 },
    '56': { name: 'Mittelfranken', refFt: 1700 },
    '61': { name: 'Schwarzwald', refFt: 4000 },
    '62': { name: 'Schwaebische Alb', refFt: 3000 },
    '64': { name: 'Oberpfaelzer Wald', refFt: 2400 },
    '71': { name: 'Westliches Alpenvorland', refFt: 2100 },
    '73': { name: 'Westliche Donauniederung', refFt: 1700 },
    '75': { name: 'Oestliche Donau-/Naabniederung', refFt: 1600 },
    '83': { name: 'Alpenrand Ost', refFt: 3000 },
    '84': { name: 'Suedostbayerischer Alpenrand', refFt: 3200 }
};
const VP_GAFOR_SECTOR_SEEDS_DE = [
    { id: '02', lat: 54.72, lon: 8.65 },
    { id: '03', lat: 54.34, lon: 10.05 },
    { id: '04', lat: 54.35, lon: 11.55 },
    { id: '12', lat: 54.60, lon: 14.00 },
    { id: '05', lat: 53.30, lon: 8.00 },
    { id: '06', lat: 53.00, lon: 10.05 },
    { id: '11', lat: 53.72, lon: 12.45 },
    { id: '13', lat: 53.25, lon: 12.40 },
    { id: '14', lat: 53.08, lon: 14.15 },
    { id: '07', lat: 52.38, lon: 7.70 },
    { id: '08', lat: 52.20, lon: 10.05 },
    { id: '15', lat: 52.23, lon: 11.65 },
    { id: '17', lat: 52.05, lon: 13.05 },
    { id: '18', lat: 52.00, lon: 14.55 },
    { id: '32', lat: 51.70, lon: 7.05 },
    { id: '33', lat: 51.35, lon: 8.65 },
    { id: '20', lat: 51.18, lon: 11.05 },
    { id: '22', lat: 51.00, lon: 12.65 },
    { id: '23', lat: 50.85, lon: 14.10 },
    { id: '34', lat: 50.48, lon: 6.88 },
    { id: '36', lat: 50.26, lon: 8.44 },
    { id: '24', lat: 50.35, lon: 10.75 },
    { id: '25', lat: 50.18, lon: 12.70 },
    { id: '26', lat: 50.05, lon: 14.48 },
    { id: '44', lat: 49.58, lon: 7.15 },
    { id: '45', lat: 49.68, lon: 8.85 },
    { id: '53', lat: 49.20, lon: 10.05 },
    { id: '56', lat: 49.18, lon: 11.55 },
    { id: '64', lat: 49.16, lon: 13.20 },
    { id: '50', lat: 48.55, lon: 7.92 },
    { id: '61', lat: 48.05, lon: 8.75 },
    { id: '62', lat: 48.20, lon: 10.18 },
    { id: '71', lat: 47.72, lon: 9.05 },
    { id: '73', lat: 48.55, lon: 11.65 },
    { id: '75', lat: 48.64, lon: 13.20 },
    { id: '83', lat: 47.78, lon: 12.35 },
    { id: '84', lat: 47.74, lon: 13.38 },
    { id: '16', lat: 51.52, lon: 14.02 }
];
const VP_GAFOR_SECTOR_WEIGHT_SCALE_DE = 0.00018;
const VP_GAFOR_SECTOR_POLY_OVERRIDE_KEY = 'ga_gafor_sector_poly_overrides_v1';
const VP_GAFOR_SECTOR_DATASET_URL_DE = './data/gafor-sector-dataset-de.json';
const VP_GAFOR_SECTOR_DATASET_ERROR_RETRY_MS = 15000;
const VP_GAFOR_SECTOR_ID_COLLATOR = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });
const VP_GAFOR_SECTOR_BIAS_FT_DE = {
    // Berg- und Mittelgebirgsregionen bewusst etwas hervorheben.
    '61': 520, '62': 700, '64': 550, '36': 450, '44': 40,
    '53': 300, '56': 280, '24': 220, '25': 200, '26': 240,
    '71': 260, '73': 220, '75': 250, '83': 520, '84': 680,
    // Tiefland- und Beckenbereiche leicht zuruecknehmen.
    '50': 350, '45': -180, '34': -180, '32': -120, '05': -100,
    '06': -90, '11': -80, '12': -100, '13': -70, '14': -70
};

// UI language (i18n-core.js). Without GAI18n, or with German selected, the German text is used.
function _mapUiPhrase(text) {
    return (typeof window !== 'undefined' && window.GAI18n) ? window.GAI18n.phrase(text) : text;
}
function _mapUiText(key, german, vars) {
    if (typeof window !== 'undefined' && window.GAI18n) return window.GAI18n.t(key, vars, german);
    return String(german).replace(/\{([a-zA-Z0-9_]+)\}/g, (m, n) => (vars && Object.prototype.hasOwnProperty.call(vars, n) ? String(vars[n]) : m));
}
// VFR index tooltips: data stays German, only the displayed text is translated.
function _vpVfrModelLabelText(value) {
    const key = vpNormalizeVfrModel(value);
    const meta = vpGetVfrModelMeta(value);
    return _mapUiText(`map.vfrModel.${VP_VFR_MODEL_META[key] ? key : 'robust_sector'}.label`, meta.label);
}
function _vpVfrCatLabelText(label) {
    if (_mapUiLang() === 'de') return String(label || '');
    return String(label || '')
        .replace(/VFR-Index unklar/g, () => _mapUiPhrase('VFR-Index unklar'))
        .replace(/VFR-Index/g, 'VFR index')
        .replace(/\(([^()]+)\)/g, (m, word) => `(${_mapUiPhrase(word)})`);
}
function _vpVfrWarningText(text) {
    if (_mapUiLang() === 'de') return String(text || '');
    return String(text || '').split(' • ').map(part => {
        const lead = part.match(/^(Niederschlag|Ref-Faktor) (.*)$/);
        return lead ? `${_mapUiPhrase(lead[1])} ${lead[2]}` : _mapUiPhrase(part);
    }).join(' • ');
}
function _mapUiOnOff(on) { return on ? _mapUiText('map.on', 'An') : _mapUiText('map.off', 'Aus'); }
function _mapUiLang() { return (typeof window !== 'undefined' && window.GAI18n) ? window.GAI18n.getLanguage() : 'de'; }
// Country names: German list below; in English the browser's own region names.
function _mapUiCountryName(item) {
    if (_mapUiLang() === 'de' || !item) return item ? item.name : '';
    try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(item.code) || item.name; } catch (_) { return item.name; }
}

const VP_VFR_MODEL_META = {
    internal: {
        label: 'Eigenes Modell (Kacheln)',
        summary: 'Eigene Logik auf C/O/D/M/X mit robusten Open-Meteo/MOSMIX-Daten.',
        pros: 'Konsistente Buchstabenklassen bei stabiler Datenbasis.',
        cons: 'Optionaler METAR-Einfluss nur, wenn lokale METAR-Daten vorliegen.'
    },
    internal_sector: {
        label: 'Eigenes Modell (Sektoren)',
        summary: 'Eigene C/O/D/M/X-Logik auf einem Messpunkt pro Sektor.',
        pros: 'Sektoransicht mit worker-schonender, konsistenter Einstufung.',
        cons: 'METAR wird nur als Zusatz genutzt, wenn bereits lokal verfuegbar.'
    },
    gafor_like: {
        label: 'VFR-Index klassisch (Kacheln)',
        summary: 'Nutzt primaer Sicht + Wolkenbasis.',
        pros: 'Gut mit klassischer VFR-Logik vergleichbar.',
        cons: 'Keine amtliche Quelle, nur modellbasierte Naeherung.'
    },
    gafor_sector: {
        label: 'VFR-Index klassisch (Sektoren)',
        summary: 'Eigene grobe DE-Sektoren mit fixer Bezugshoehe je Gebiet.',
        pros: 'Naeher am sektorbasierten Verhalten, worker-schonend.',
        cons: 'Polygone vereinfacht, weiterhin keine amtliche Quelle.'
    },
    robust_sector: {
        label: 'VFR-Index robust (Sektoren)',
        summary: 'Klassische Matrix plus konservative Ereignisregeln aus Open-Meteo und MOSMIX.',
        pros: 'Reagiert strenger auf Schauer, Gewitter und Niederschlag.',
        cons: 'Modellnaeherung, keine amtliche Einstufung.'
    }
};
const VP_VFR_INDEX_COUNTRIES = [
    { code: 'DE', name: 'Deutschland' },
    { code: 'AT', name: 'Oesterreich' },
    { code: 'CH', name: 'Schweiz' },
    { code: 'FR', name: 'Frankreich' },
    { code: 'IT', name: 'Italien' },
    { code: 'ES', name: 'Spanien' },
    { code: 'PT', name: 'Portugal' },
    { code: 'NL', name: 'Niederlande' },
    { code: 'BE', name: 'Belgien' },
    { code: 'DK', name: 'Daenemark' },
    { code: 'PL', name: 'Polen' },
    { code: 'CZ', name: 'Tschechien' },
    { code: 'SK', name: 'Slowakei' },
    { code: 'HU', name: 'Ungarn' },
    { code: 'SI', name: 'Slowenien' },
    { code: 'HR', name: 'Kroatien' },
    { code: 'RO', name: 'Rumaenien' },
    { code: 'BG', name: 'Bulgarien' },
    { code: 'GR', name: 'Griechenland' },
    { code: 'SE', name: 'Schweden' },
    { code: 'NO', name: 'Norwegen' },
    { code: 'FI', name: 'Finnland' },
    { code: 'IE', name: 'Irland' },
    { code: 'GB', name: 'Grossbritannien' },
    { code: 'IS', name: 'Island' }
];
const VP_VFR_COUNTRY_FALLBACK_BOUNDS = {
    DE: { minLat: 47.2, maxLat: 55.2, minLon: 5.3, maxLon: 15.6 },
    AT: { minLat: 46.2, maxLat: 49.1, minLon: 9.4, maxLon: 17.3 },
    CH: { minLat: 45.7, maxLat: 47.9, minLon: 5.8, maxLon: 10.7 },
    FR: { minLat: 42.0, maxLat: 51.2, minLon: -5.8, maxLon: 8.7 },
    IT: { minLat: 36.5, maxLat: 47.2, minLon: 6.1, maxLon: 18.7 },
    ES: { minLat: 36.0, maxLat: 43.9, minLon: -9.5, maxLon: 3.6 },
    PT: { minLat: 36.8, maxLat: 42.3, minLon: -9.6, maxLon: -6.0 },
    NL: { minLat: 50.7, maxLat: 53.8, minLon: 3.2, maxLon: 7.3 },
    BE: { minLat: 49.4, maxLat: 51.8, minLon: 2.4, maxLon: 6.4 },
    DK: { minLat: 54.4, maxLat: 57.9, minLon: 8.0, maxLon: 12.8 },
    PL: { minLat: 48.8, maxLat: 54.9, minLon: 14.0, maxLon: 24.4 },
    CZ: { minLat: 48.4, maxLat: 51.2, minLon: 12.0, maxLon: 18.9 },
    SK: { minLat: 47.7, maxLat: 49.7, minLon: 16.8, maxLon: 22.8 },
    HU: { minLat: 45.7, maxLat: 48.7, minLon: 16.0, maxLon: 22.9 },
    SI: { minLat: 45.3, maxLat: 46.9, minLon: 13.2, maxLon: 16.7 },
    HR: { minLat: 42.3, maxLat: 46.7, minLon: 13.4, maxLon: 19.4 },
    RO: { minLat: 43.6, maxLat: 48.4, minLon: 20.1, maxLon: 29.8 },
    BG: { minLat: 41.1, maxLat: 44.3, minLon: 22.3, maxLon: 28.8 },
    GR: { minLat: 34.7, maxLat: 41.9, minLon: 19.3, maxLon: 28.3 },
    SE: { minLat: 55.1, maxLat: 69.2, minLon: 11.0, maxLon: 24.3 },
    NO: { minLat: 57.8, maxLat: 71.5, minLon: 4.0, maxLon: 31.5 },
    FI: { minLat: 59.5, maxLat: 70.2, minLon: 19.0, maxLon: 31.8 },
    IE: { minLat: 51.3, maxLat: 55.5, minLon: -10.8, maxLon: -5.2 },
    GB: { minLat: 49.8, maxLat: 59.3, minLon: -8.8, maxLon: 2.1 },
    IS: { minLat: 63.1, maxLat: 66.7, minLon: -24.8, maxLon: -13.0 }
};
const vpVfrCountryBoundsCache = new Map();
const vpGaforSectorRefCache = new Map();
const vpGaforSectorDefsCache = new Map();
const vpGaforSectorDatasetCache = Object.create(null);
let vpVfrIndexLayer = null;
// v2: every entry gzip-compressed (base64), only valid entries kept. An entry (68 sectors plus
// the raw weather timeline of ~1000 points) is ~1.8 MB as JSON, ~90 KB packed; v1 kept it raw
// and never dropped expired entries, which filled the iPhone localStorage (quota exceeded).
const VP_VFR_PERSIST_CACHE_KEY = 'ga_vfr_overlay_cache_v2';
const VP_VFR_PERSIST_LEGACY_KEY = 'ga_vfr_overlay_cache_v1';
const VP_VFR_PERSIST_MAX_AGE_MS = 30 * 60 * 1000;
const VP_VFR_PERSIST_MAX_ENTRIES = 3;
try { localStorage.removeItem(VP_VFR_PERSIST_LEGACY_KEY); } catch (_) {}
const vpVfrIndexState = {
    selectedCountry: localStorage.getItem('ga_vfr_index_country') || 'auto',
    vfrModel: localStorage.getItem('ga_vfr_index_model') || 'robust_sector',
    showSectorAmpel: localStorage.getItem('ga_vfr_sector_ampel') !== 'false',
    sectorLineWidthPx: Number(localStorage.getItem('ga_vfr_sector_line_width_px') || 20),
    ampelWindowMode: localStorage.getItem('ga_vfr_ampel_window_mode') || VP_VFR_AMPEL_MODE_DEFAULT,
    plannedCountry: '',
    activeCountry: '',
    inFlight: false,
    lastFetchAtByCountry: {},
    lastUpdatedAt: 0,
    lastPointCount: 0,
    lastError: '',
    timeline: null,
    timelineCooldownUntilMs: 0,
    timelineLastErrorAt: 0,
    lastRenderedSamples: [],
    lastRenderedSectors: [],
    lastRenderMode: 'grid',
    lastGridLatStep: 0.4,
    lastGridLonStep: 0.4
};
window.vpVfrIndexState = vpVfrIndexState;
let vpVfrAutoTimer = null;
let vpVfrOverlayTimer = null;
let vpVfrOverlayScheduledForce = false;
let vpObsTileDebugLayer = null;
window.vpObsTileOverlayEnabled = localStorage.getItem('ga_debug_obs_tile_overlay') === 'true';
let vpMissionSceneDebugLayer = null;
let vpMissionSceneTargetLayer = null;
let vpMissionArrivalGuideLine = null;
window.vpMissionSceneDebugOverlayEnabled = localStorage.getItem('ga_debug_mission_scene_overlay') === 'true';
const VP_OBS_TILE_USED_RECENT_MS = 5 * 60 * 1000;
window.vpObsTileLoadingKeys = window.vpObsTileLoadingKeys || new Set();
window.vpObsTileDeferredKeys = window.vpObsTileDeferredKeys || new Set();
vpVfrIndexState.sectorLineWidthPx = Math.max(2, Math.min(40, Number.isFinite(Number(vpVfrIndexState.sectorLineWidthPx)) ? Number(vpVfrIndexState.sectorLineWidthPx) : 20));

function vpBuildPersistVfrCacheKey(country, model, ampelMode) {
    const c = String(country || '').toUpperCase();
    const m = vpNormalizeVfrModel(model || vpVfrIndexState.vfrModel);
    const a = vpNormalizeVfrAmpelWindowMode(ampelMode || vpVfrIndexState.ampelWindowMode);
    return `${c}|${m}|${a}`;
}

function vpVfrPersistCompressionAvailable() {
    return typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
}

async function vpVfrGzipBase64(text) {
    const bytes = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    return btoa(binary);
}

async function vpVfrGunzipBase64(data) {
    const bytes = Uint8Array.from(atob(String(data || '')), c => c.charCodeAt(0));
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

// Store: { savedAt, entries: { key: { ts, gz } } }; expired entries are dropped on every write.
function vpReadPersistVfrStore() {
    try {
        const parsed = JSON.parse(localStorage.getItem(VP_VFR_PERSIST_CACHE_KEY) || '{}');
        const entries = parsed && typeof parsed.entries === 'object' && parsed.entries ? parsed.entries : {};
        return { entries };
    } catch (_) {
        return { entries: {} };
    }
}

function vpWritePersistVfrStore(store) {
    const now = Date.now();
    const valid = Object.entries((store && store.entries && typeof store.entries === 'object') ? store.entries : {})
        .filter(([, e]) => e && typeof e.gz === 'string' && Number(e.ts) > 0 && now - Number(e.ts) <= VP_VFR_PERSIST_MAX_AGE_MS)
        .sort((a, b) => Number(b[1].ts) - Number(a[1].ts))
        .slice(0, VP_VFR_PERSIST_MAX_ENTRIES);
    if (!valid.length) { localStorage.removeItem(VP_VFR_PERSIST_CACHE_KEY); return; }
    localStorage.setItem(VP_VFR_PERSIST_CACHE_KEY, JSON.stringify({ savedAt: now, entries: Object.fromEntries(valid) }));
}

async function vpPersistCurrentVfrOverlay(activeCountry, model, ampelMode) {
    if (!vpVfrPersistCompressionAvailable()) return;
    const key = vpBuildPersistVfrCacheKey(activeCountry, model, ampelMode);
    if (!key) return;
    const entry = {
        ts: Date.now(),
        country: String(activeCountry || '').toUpperCase(),
        model: vpNormalizeVfrModel(model || vpVfrIndexState.vfrModel),
        ampelMode: vpNormalizeVfrAmpelWindowMode(ampelMode || vpVfrIndexState.ampelWindowMode),
        lastFetchAt: Number(vpVfrIndexState.lastFetchAtByCountry[activeCountry] || Date.now()),
        lastUpdatedAt: Number(vpVfrIndexState.lastUpdatedAt || Date.now()),
        lastPointCount: Number(vpVfrIndexState.lastPointCount || 0),
        lastRenderMode: String(vpVfrIndexState.lastRenderMode || 'grid'),
        lastGridLatStep: Number(vpVfrIndexState.lastGridLatStep || 0.4),
        lastGridLonStep: Number(vpVfrIndexState.lastGridLonStep || 0.4),
        timeline: vpVfrIndexState.timeline || null,
        lastRenderedSamples: Array.isArray(vpVfrIndexState.lastRenderedSamples) ? vpVfrIndexState.lastRenderedSamples : [],
        lastRenderedSectors: Array.isArray(vpVfrIndexState.lastRenderedSectors) ? vpVfrIndexState.lastRenderedSectors : []
    };
    try {
        const gz = await vpVfrGzipBase64(JSON.stringify(entry));
        const store = vpReadPersistVfrStore();
        store.entries[key] = { ts: entry.ts, gz };
        try {
            vpWritePersistVfrStore(store);
        } catch (_) {
            // Quota: keep only this entry.
            vpWritePersistVfrStore({ entries: { [key]: store.entries[key] } });
        }
    } catch (_) {
        // persist optional
    }
}

async function vpTryHydrateVfrOverlayFromPersist(activeCountry, model, ampelMode) {
    const key = vpBuildPersistVfrCacheKey(activeCountry, model, ampelMode);
    if (!key || !vpVfrPersistCompressionAvailable()) return false;
    const stored = vpReadPersistVfrStore().entries[key];
    if (!stored || typeof stored.gz !== 'string') return false;
    const storedTs = Number(stored.ts || 0);
    if (!Number.isFinite(storedTs) || storedTs <= 0 || (Date.now() - storedTs) > VP_VFR_PERSIST_MAX_AGE_MS) return false;
    let entry;
    try { entry = JSON.parse(await vpVfrGunzipBase64(stored.gz)); } catch (_) { return false; }
    if (!entry || typeof entry !== 'object') return false;
    const ts = Number(entry.ts || storedTs);
    const isSector = String(entry.lastRenderMode || '') === 'gafor_sector';
    const hasPayload = isSector
        ? (Array.isArray(entry.lastRenderedSectors) && entry.lastRenderedSectors.length > 0)
        : (Array.isArray(entry.lastRenderedSamples) && entry.lastRenderedSamples.length > 0);
    if (!hasPayload) return false;
    vpVfrIndexState.lastRenderedSamples = Array.isArray(entry.lastRenderedSamples) ? entry.lastRenderedSamples : [];
    vpVfrIndexState.lastRenderedSectors = Array.isArray(entry.lastRenderedSectors) ? entry.lastRenderedSectors : [];
    vpVfrIndexState.lastRenderMode = isSector ? 'gafor_sector' : 'grid';
    vpVfrIndexState.lastGridLatStep = Number(entry.lastGridLatStep || 0.4);
    vpVfrIndexState.lastGridLonStep = Number(entry.lastGridLonStep || 0.4);
    vpVfrIndexState.timeline = entry.timeline || null;
    vpVfrIndexState.lastPointCount = Number(entry.lastPointCount || (isSector ? vpVfrIndexState.lastRenderedSectors.length : vpVfrIndexState.lastRenderedSamples.length));
    vpVfrIndexState.lastUpdatedAt = Number(entry.lastUpdatedAt || ts);
    vpVfrIndexState.lastFetchAtByCountry[activeCountry] = Number(entry.lastFetchAt || ts);
    vpVfrIndexState.lastError = '';
    return true;
}

function updateObsTileOverlayButtonUi() {
    const btn = document.getElementById('btnToggleObsTileOverlay');
    if (!btn) return;
    const on = !!window.vpObsTileOverlayEnabled;
    btn.textContent = `Tiles Overlay ${_mapUiOnOff(on)}`;
    btn.style.background = on ? '#245a8f' : '#1b334a';
    btn.style.borderColor = on ? '#5ea8ff' : '#3a6388';
    btn.style.color = on ? '#dff0ff' : '#9fd0ff';
}
window.vpUpdateObsTileOverlayButtonUi = updateObsTileOverlayButtonUi;

function updateMissionSceneDebugOverlayButtonUi() {
    const btn = document.getElementById('btnToggleMissionSceneOverlay');
    if (!btn) return;
    const on = !!window.vpMissionSceneDebugOverlayEnabled;
    btn.textContent = `Scene Punkte ${on ? 'Ein' : 'Aus'}`;
    btn.style.background = on ? '#213b24' : '#1b334a';
    btn.style.borderColor = on ? '#4f9a55' : '#3a6388';
    btn.style.color = on ? '#a8ffb4' : '#9fd0ff';
}
window.vpUpdateMissionSceneDebugOverlayButtonUi = updateMissionSceneDebugOverlayButtonUi;

function getObsTileDebugConfig() {
    const cfg = window.vpObsTileConfig || {};
    return {
        storageKey: cfg.storageKey || 'ga_obs_tile_cov_v1',
        stepLat: Number(cfg.stepLat || 0.25),
        stepLon: Number(cfg.stepLon || 0.25)
    };
}

function getObsTileFailDebugConfig() {
    const cfg = window.vpObsTileFailConfig || {};
    return {
        storageKey: cfg.storageKey || 'ga_obs_tile_failed_v1'
    };
}

function parseObsTileCoverageEntries() {
    const cfg = getObsTileDebugConfig();
    try {
        const raw = localStorage.getItem(cfg.storageKey);
        const parsed = JSON.parse(raw || '[]');
        return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
        return [];
    }
}

function parseObsTileFailedEntries() {
    const cfg = getObsTileFailDebugConfig();
    try {
        const raw = localStorage.getItem(cfg.storageKey);
        const parsed = JSON.parse(raw || '[]');
        return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
        return [];
    }
}

function tileBoundsFromKey(key, stepLat, stepLon) {
    const parts = String(key || '').split('|');
    if (parts.length < 2) return null;
    const latI = Number(parts[0]);
    const lonI = Number(parts[1]);
    if (!Number.isFinite(latI) || !Number.isFinite(lonI)) return null;
    const south = (latI * stepLat) - 90;
    const west = (lonI * stepLon) - 180;
    return {
        south,
        west,
        north: south + stepLat,
        east: west + stepLon
    };
}

function addSplitStripeOverlay(layerGroup, b, color = '#ffd400') {
    if (!layerGroup || !b) return;
    const h = Number(b.north) - Number(b.south);
    const w = Number(b.east) - Number(b.west);
    if (!(h > 0) || !(w > 0)) return;
    const stripes = [0.16, 0.34, 0.52, 0.70, 0.88];
    for (const f of stripes) {
        const latA = b.south + (h * Math.max(0, Math.min(1, f - 0.22)));
        const lonA = b.west + (w * Math.max(0, Math.min(1, f - 0.22)));
        const latB = b.south + (h * Math.max(0, Math.min(1, f + 0.22)));
        const lonB = b.west + (w * Math.max(0, Math.min(1, f + 0.22)));
        L.polyline([[latA, lonA], [latB, lonB]], {
            color,
            weight: 3,
            opacity: 0.95,
            dashArray: '8,5',
            interactive: false
        }).addTo(layerGroup);
    }
}

function renderObsTileOverlay() {
    if (!map) return;
    if (!vpObsTileDebugLayer) vpObsTileDebugLayer = L.layerGroup();
    vpObsTileDebugLayer.clearLayers();
    if (!window.vpObsTileOverlayEnabled) {
        if (map.hasLayer(vpObsTileDebugLayer)) map.removeLayer(vpObsTileDebugLayer);
        return;
    }

    const cfg = getObsTileDebugConfig();
    const entries = parseObsTileCoverageEntries();
    const entryByKey = new Map();
    for (const item of entries) {
        const key = item && item.k;
        if (typeof key !== 'string' || !key) continue;
        entryByKey.set(key, item);
    }
    const failedEntries = parseObsTileFailedEntries();
    const failedByKey = new Map();
    for (const item of failedEntries) {
        const key = item && item.k;
        if (typeof key !== 'string' || !key) continue;
        failedByKey.set(key, item);
    }
    const now = Date.now();
    const loadingKeys = (window.vpObsTileLoadingKeys instanceof Set) ? window.vpObsTileLoadingKeys : new Set();
    const deferredKeys = (window.vpObsTileDeferredKeys instanceof Set) ? window.vpObsTileDeferredKeys : new Set();
    const bounds = map.getBounds().pad(0.35);
    const mergedKeys = new Set();
    entries.forEach(item => { if (item && item.k) mergedKeys.add(item.k); });
    failedEntries.forEach(item => { if (item && item.k) mergedKeys.add(item.k); });
    loadingKeys.forEach(k => { if (k) mergedKeys.add(k); });
    deferredKeys.forEach(k => { if (k) mergedKeys.add(k); });
    for (const key of mergedKeys) {
        const item = entryByKey.get(key) || { k: key };
        const b = tileBoundsFromKey(key, cfg.stepLat, cfg.stepLon);
        if (!b) continue;
        if (b.east < bounds.getWest() || b.west > bounds.getEast() || b.north < bounds.getSouth() || b.south > bounds.getNorth()) continue;
        const loadedTs = Number((item && item.ts) || 0);
        const usedTs = Number((item && item.usedTs) || 0);
        const src = String((item && item.src) || '').toLowerCase();
        const failMeta = failedByKey.get(key);
        const failedTs = Number((failMeta && failMeta.ts) || 0);
        const isLoading = loadingKeys.has(key);
        const isDeferred = deferredKeys.has(key);
        const wasUsed = usedTs > 0 && (now - usedTs) <= VP_OBS_TILE_USED_RECENT_MS;
        const hasFailure = failedTs > 0 && (!loadedTs || failedTs >= loadedTs);
        const isHostedTile = src.includes('hosted') || src.includes('github');
        const isCoreTile = src.includes('core');
        const wantsMagentaStripe = isHostedTile || isCoreTile;
        const color = isLoading
            ? '#ff9a3d'
            : (hasFailure ? '#b71c1c' : (isDeferred ? '#ffd54f' : (wantsMagentaStripe ? '#d500f9' : (wasUsed ? '#4fcd73' : '#4da2ff'))));
        const fillOpacity = isLoading ? 0.26 : (hasFailure ? 0.28 : (isDeferred ? 0.22 : (wantsMagentaStripe ? 0.2 : (wasUsed ? 0.14 : 0.1))));
        const strokeWeight = isLoading ? 2 : (hasFailure ? 2 : (isDeferred ? 2 : 1));
        const rect = L.rectangle([[b.south, b.west], [b.north, b.east]], {
            color,
            weight: strokeWeight,
            fillColor: color,
            fillOpacity,
            interactive: false
        });
        rect.addTo(vpObsTileDebugLayer);
        if (!isLoading && !hasFailure && wantsMagentaStripe) {
            addSplitStripeOverlay(vpObsTileDebugLayer, b, '#ffd400');
        }
    }
    if (!map.hasLayer(vpObsTileDebugLayer)) vpObsTileDebugLayer.addTo(map);
}
window.vpRenderObsTileOverlay = renderObsTileOverlay;
window.vpNotifyObsTileCoverageChanged = function() {
    if (window.vpObsTileOverlayEnabled) renderObsTileOverlay();
};
window.vpSetObsTileLoading = function(tileKey, isLoading) {
    if (typeof tileKey !== 'string' || !tileKey) return;
    if (!(window.vpObsTileLoadingKeys instanceof Set)) window.vpObsTileLoadingKeys = new Set();
    if (isLoading) window.vpObsTileLoadingKeys.add(tileKey);
    else window.vpObsTileLoadingKeys.delete(tileKey);
    if (window.vpObsTileOverlayEnabled) renderObsTileOverlay();
};
window.vpSetObsTileDeferred = function(tileKeys, isDeferred) {
    if (!(window.vpObsTileDeferredKeys instanceof Set)) window.vpObsTileDeferredKeys = new Set();
    if (tileKeys === '__RESET__') {
        window.vpObsTileDeferredKeys.clear();
        if (window.vpObsTileOverlayEnabled) renderObsTileOverlay();
        return;
    }
    const keys = Array.isArray(tileKeys) ? tileKeys : [tileKeys];
    for (const key of keys) {
        if (typeof key !== 'string' || !key) continue;
        if (isDeferred) window.vpObsTileDeferredKeys.add(key);
        else window.vpObsTileDeferredKeys.delete(key);
    }
    if (window.vpObsTileOverlayEnabled) renderObsTileOverlay();
};

window.vpToggleObsTileOverlay = function(forceState) {
    const next = (typeof forceState === 'boolean') ? forceState : !window.vpObsTileOverlayEnabled;
    window.vpObsTileOverlayEnabled = !!next;
    localStorage.setItem('ga_debug_obs_tile_overlay', String(window.vpObsTileOverlayEnabled));
    updateObsTileOverlayButtonUi();
    renderObsTileOverlay();
};

function missionScenePointColor(point = {}) {
    const kind = String(point.kind || '').toLowerCase();
    const sourceType = String(point.sourceType || '').toLowerCase();
    if (kind.includes('fire')) return '#ff3b30';
    if (kind.includes('smoke')) return '#b7c0c9';
    if (kind.includes('person')) return '#7bdcff';
    if (kind.includes('vehicle') || kind.includes('car') || kind.includes('truck')) return '#ffcc4d';
    if (kind.includes('cargo') || kind.includes('equipment') || kind.includes('material')) return '#c084fc';
    if (kind.includes('apt_arrival') || sourceType.includes('apt_arrival')) return '#22d3ee';
    if (sourceType.includes('end') || kind.includes('end')) return '#34d399';
    if (sourceType.includes('target')) return '#ff9f1c';
    return '#4da6ff';
}

function missionScenePointClass(point = {}) {
    const sourceType = String(point.sourceType || '').toLowerCase();
    const sceneId = String(point.sceneId || '').toLowerCase();
    if (sourceType.includes('smoke')) return 'Smoke/Fire';
    if (sourceType.includes('apt_arrival') || sceneId.includes('apt-arrival')) return 'APT Arrival';
    if (sourceType.includes('end') || sceneId.includes('-end-')) return 'Endszene';
    if (sourceType.includes('start') || sceneId.includes('-start-')) return 'Startszene';
    if (point.targetSceneKind || sceneId.includes('-target')) return 'Zielszene';
    return 'Startszene';
}

function missionScenePointPriority(point = {}) {
    const sourceType = String(point.sourceType || '').toLowerCase();
    const sceneId = String(point.sceneId || '').toLowerCase();
    const kind = String(point.kind || '').toLowerCase();
    if (sourceType.includes('smoke')) return 40;
    if (kind.includes('item') || kind.includes('vehicle') || kind.includes('person') || kind.includes('cargo') || kind.includes('equipment')) return 30;
    if (sourceType.includes('apt_arrival') || sceneId.includes('apt-arrival')) return 25;
    if (sourceType.includes('target') || sceneId.includes('-target')) return 20;
    if (sourceType.includes('start') || sourceType.includes('end') || sceneId.includes('-start-') || sceneId.includes('-end-')) return 5;
    return 10;
}

function collectMissionSceneDebugMapPoints() {
    const dbg = (window.gaMissionSceneDebug && typeof window.gaMissionSceneDebug === 'object') ? window.gaMissionSceneDebug : {};
    const targetCommandHasMapPoints = Array.isArray(dbg.lastTargetSceneCommand?.mapPoints) && dbg.lastTargetSceneCommand.mapPoints.length > 0;
    const preview = (!targetCommandHasMapPoints && typeof window.missionTargetSceneDebugPreview === 'function')
        ? window.missionTargetSceneDebugPreview('map-overlay-preview')?.command
        : null;
    const startEndPreview = (typeof window.missionStartEndSceneDebugPreview === 'function')
        ? window.missionStartEndSceneDebugPreview('map-overlay-preview')
        : null;
    const aptArrivalPreview = (typeof window.missionAptArrivalDebugPreview === 'function')
        ? window.missionAptArrivalDebugPreview('map-overlay-preview')
        : null;
    const commands = [
        startEndPreview?.start,
        startEndPreview?.end,
        aptArrivalPreview?.command,
        preview,
        dbg.lastTargetSceneCommand,
        dbg.lastSmokeCommand
    ].filter(cmd => cmd && typeof cmd === 'object' && Array.isArray(cmd.mapPoints) && cmd.mapPoints.length);
    const points = [];
    commands.forEach(cmd => {
        cmd.mapPoints.forEach(point => {
            const lat = Number(point?.lat);
            const lon = Number(point?.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
            points.push({
                ...point,
                commandId: cmd.commandId || null,
                sourceType: point.sourceType || cmd.type || '',
                sceneId: point.sceneId || cmd.sceneId || null,
                targetSceneKind: point.targetSceneKind || cmd.targetSceneKind || null,
                lat,
                lon
            });
        });
    });
    return points.sort((a, b) => missionScenePointPriority(a) - missionScenePointPriority(b));
}

function ensureMissionSceneDebugPane() {
    if (!map || typeof L === 'undefined') return null;
    const name = 'missionSceneDebugPane';
    let pane = map.getPane(name);
    if (!pane && typeof map.createPane === 'function') pane = map.createPane(name);
    if (pane) {
        pane.style.zIndex = '780';
        pane.style.pointerEvents = 'auto';
    }
    return name;
}

function renderMissionSceneDebugOverlay() {
    if (!map || typeof L === 'undefined') return;
    const paneName = ensureMissionSceneDebugPane();
    if (!vpMissionSceneDebugLayer) vpMissionSceneDebugLayer = L.layerGroup();
    vpMissionSceneDebugLayer.clearLayers();
    if (!window.vpMissionSceneDebugOverlayEnabled) {
        if (map.hasLayer(vpMissionSceneDebugLayer)) map.removeLayer(vpMissionSceneDebugLayer);
        return;
    }
    const points = collectMissionSceneDebugMapPoints();
    points.forEach((point, idx) => {
        const color = missionScenePointColor(point);
        const marker = L.circleMarker([point.lat, point.lon], {
            pane: paneName || undefined,
            radius: 5,
            color: '#101820',
            weight: 2,
            fillColor: color,
            fillOpacity: 0.95,
            interactive: true,
            bubblingMouseEvents: false
        });
        const label = point.label || point.kind || `Objekt ${idx + 1}`;
        const title = point.title ? ` | ${point.title}` : '';
        const rel = (Number.isFinite(Number(point.forwardM)) && Number.isFinite(Number(point.rightM)))
            ? `\nrel: v ${Number(point.forwardM).toFixed(1)}m / r ${Number(point.rightM).toFixed(1)}m`
            : '';
        marker.bindTooltip(
            `${idx + 1}. ${missionScenePointClass(point)}: ${label}${title}\n${point.lat.toFixed(6)}, ${point.lon.toFixed(6)}${rel}`,
            { sticky: true, direction: 'top', opacity: 0.96 }
        );
        marker.addTo(vpMissionSceneDebugLayer);
        if (typeof marker.bringToFront === 'function') marker.bringToFront();
    });
    if (!map.hasLayer(vpMissionSceneDebugLayer)) vpMissionSceneDebugLayer.addTo(map);
}
window.vpRenderMissionSceneDebugOverlay = renderMissionSceneDebugOverlay;

function collectMissionAptArrivalLocation() {
    const dbg = (window.gaMissionSceneDebug && typeof window.gaMissionSceneDebug === 'object') ? window.gaMissionSceneDebug : {};
    const status = window.missionAptArrivalSceneStatus || {};
    const resolvedScene = dbg.appResolvedAptArrivalScene && typeof dbg.appResolvedAptArrivalScene === 'object' ? dbg.appResolvedAptArrivalScene : null;
    const resolvedPoint = resolvedScene && resolvedScene.point;
    const command = dbg.lastAptArrivalSceneCommand || null;
    const preview = (!resolvedScene && !command && typeof window.missionAptArrivalDebugPreview === 'function')
        ? window.missionAptArrivalDebugPreview('map-apt-arrival-marker-preview')
        : null;
    const pickupPoint = (typeof window.missionAptArrivalPickupPointForMap === 'function')
        ? window.missionAptArrivalPickupPointForMap()
        : null;
    const candidates = [];

    if (pickupPoint && Number.isFinite(Number(pickupPoint.worldLat)) && Number.isFinite(Number(pickupPoint.worldLon))) {
        candidates.push({
            point: {
                lat: pickupPoint.worldLat,
                lon: pickupPoint.worldLon,
                altFt: pickupPoint.worldAltFt
            }
        });
    }
    if (resolvedScene && resolvedPoint && (!status.sceneId || String(status.sceneId) === String(resolvedScene.sceneId || ''))) {
        candidates.push({
            point: resolvedPoint
        });
    }
    if (command) {
        candidates.push({
            point: command
        });
    }
    if (preview && preview.plan) {
        candidates.push({
            point: preview.plan
        });
    }
    if (preview && preview.command) {
        candidates.push({
            point: preview.command
        });
    }

    for (const candidate of candidates) {
        const point = candidate && candidate.point;
        const lat = Number(point && point.lat);
        const lon = Number(point && (point.lon ?? point.lng));
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        return {
            lat,
            lon,
            altFt: Number.isFinite(Number(point.altFt)) ? Number(point.altFt) : null
        };
    }
    return null;
}

function ensureMissionSceneTargetPane() {
    if (!map || typeof L === 'undefined') return null;
    const name = 'missionSceneTargetPane';
    let pane = map.getPane(name);
    if (!pane && typeof map.createPane === 'function') pane = map.createPane(name);
    if (pane) {
        pane.style.zIndex = '770';
        pane.style.pointerEvents = 'auto';
    }
    return name;
}

function renderMissionSceneTargetMarker() {
    if (!map || typeof L === 'undefined') return;
    const paneName = ensureMissionSceneTargetPane();
    if (!vpMissionSceneTargetLayer) vpMissionSceneTargetLayer = L.layerGroup();
    vpMissionSceneTargetLayer.clearLayers();

    const loc = collectMissionAptArrivalLocation();
    if (!loc) {
        if (map.hasLayer(vpMissionSceneTargetLayer)) map.removeLayer(vpMissionSceneTargetLayer);
        return;
    }

    const marker = L.circleMarker([loc.lat, loc.lon], {
        pane: paneName || undefined,
        radius: 5,
        color: '#111827',
        weight: 2,
        fillColor: '#ff9f1c',
        fillOpacity: 0.96,
        interactive: true,
        bubblingMouseEvents: false
    });
    marker.bindTooltip('Abholteam', { direction: 'top', opacity: 0.95 });
    marker.on('click', () => marker.openTooltip());
    marker.addTo(vpMissionSceneTargetLayer);
    if (!map.hasLayer(vpMissionSceneTargetLayer)) vpMissionSceneTargetLayer.addTo(map);
    if (typeof marker.bringToFront === 'function') marker.bringToFront();
}
window.vpRenderMissionSceneTargetMarker = renderMissionSceneTargetMarker;

const MISSION_ARRIVAL_GUIDE_MAX_NM = 1.0;

function clearMissionArrivalGuideLine() {
    if (!vpMissionArrivalGuideLine) return false;
    try {
        if (map && map.hasLayer(vpMissionArrivalGuideLine)) map.removeLayer(vpMissionArrivalGuideLine);
    } catch (_) {}
    vpMissionArrivalGuideLine = null;
    return true;
}

function ensureMissionArrivalGuidePane() {
    if (!map || typeof L === 'undefined') return null;
    const name = 'missionArrivalGuidePane';
    let pane = map.getPane(name);
    if (!pane && typeof map.createPane === 'function') pane = map.createPane(name);
    if (pane) {
        pane.style.zIndex = '765';
        pane.style.pointerEvents = 'none';
    }
    return name;
}

function updateMissionArrivalGuideLine(options = {}) {
    if (!map || typeof L === 'undefined') return false;
    const lat = Number(options.lat ?? window.lastLiveGpsPos?.lat);
    const lon = Number(options.lon ?? window.lastLiveGpsPos?.lon);
    const missionActive = options.missionActive === true;
    const onGround = options.onGround === true;
    const target = collectMissionAptArrivalLocation();
    if (!missionActive || !onGround || !Number.isFinite(lat) || !Number.isFinite(lon) || !target) {
        clearMissionArrivalGuideLine();
        return false;
    }

    const distanceNm = map.distance([lat, lon], [target.lat, target.lon]) / 1852;
    if (!Number.isFinite(distanceNm) || distanceNm > MISSION_ARRIVAL_GUIDE_MAX_NM) {
        clearMissionArrivalGuideLine();
        return false;
    }

    const points = [[lat, lon], [target.lat, target.lon]];
    if (!vpMissionArrivalGuideLine) {
        vpMissionArrivalGuideLine = L.polyline(points, {
            pane: ensureMissionArrivalGuidePane() || undefined,
            color: '#ff9f1c',
            opacity: 0.96,
            weight: 2,
            lineCap: 'round',
            lineJoin: 'round',
            dashArray: '6,8',
            className: 'mission-arrival-guide-line',
            interactive: false
        }).addTo(map);
    } else {
        vpMissionArrivalGuideLine.setLatLngs(points);
        if (!map.hasLayer(vpMissionArrivalGuideLine)) vpMissionArrivalGuideLine.addTo(map);
    }
    return true;
}
window.vpUpdateMissionArrivalGuideLine = updateMissionArrivalGuideLine;
window.vpClearMissionArrivalGuideLine = clearMissionArrivalGuideLine;

window.vpToggleMissionSceneDebugOverlay = function(forceState) {
    const next = (typeof forceState === 'boolean') ? forceState : !window.vpMissionSceneDebugOverlayEnabled;
    window.vpMissionSceneDebugOverlayEnabled = !!next;
    localStorage.setItem('ga_debug_mission_scene_overlay', String(window.vpMissionSceneDebugOverlayEnabled));
    updateMissionSceneDebugOverlayButtonUi();
    renderMissionSceneDebugOverlay();
    if (typeof window.vpRefreshWeatherDebugReport === 'function') {
        try { window.vpRefreshWeatherDebugReport(); } catch (_) {}
    }
};

window.addEventListener('storage', function(e) {
    if (!e || (e.key !== 'ga_obs_tile_cov_v1' && e.key !== 'ga_obs_tile_failed_v1')) return;
    if (window.vpObsTileOverlayEnabled) renderObsTileOverlay();
});


function refreshCompassHintVisibility() {
    const wrap = document.getElementById('compassRoseWrap');
    if (!wrap) return;
    const enabled = window.mapHints.compass !== false;
    wrap.classList.toggle('compass-hint-off', !enabled);
    if (!enabled) return;

    const hdg = Number(window.lastLiveGpsPos?.hdg ?? window.lastLiveFlightData?.hdg ?? window.lastLiveFlightData?.headingDeg ?? window.lastLiveFlightData?.heading);
    if (Number.isFinite(hdg) && typeof window.updateCompassHeading === 'function') {
        window.updateCompassHeading(hdg);
    }
}

function isMapWeatherMasterEnabled() {
    return !(window.mapHints && window.mapHints.weather === false);
}
window.isMapWeatherMasterEnabled = isMapWeatherMasterEnabled;

function isVfrIndexWeatherLayerEnabled() {
    return isMapWeatherMasterEnabled() && !(window.mapHints && window.mapHints.vfrIndex === false);
}
window.isVfrIndexWeatherLayerEnabled = isVfrIndexWeatherLayerEnabled;

window.isLowFpsMode = function() {
    return window.isMapHintEnabled('lowFps');
};

function applyLowFpsModeUi() {
    const on = window.isLowFpsMode();
    document.body.classList.toggle('low-fps-mode', on);
    if (typeof polyline !== 'undefined' && polyline && typeof polyline.setStyle === 'function') {
        polyline.setStyle({ dashArray: on ? null : '10,10' });
    }
    if (typeof window.updateLivePlanePerformanceMode === 'function') {
        window.updateLivePlanePerformanceMode(on);
    }
}

function normalizeMapWeatherSource(value) {
    return vpNormalizeWeatherSource(value);
}

function getMapWeatherSource() {
    return window.vpMapWeatherSource ? normalizeMapWeatherSource(window.vpMapWeatherSource) : vpInitialWeatherSource(true);
}

function updateMapWeatherSourceBtn() {
    const btn = document.getElementById('btnToggleMapWeatherSource');
    if (!btn) return;
    const source = getMapWeatherSource();
    btn.classList.toggle('active', source !== 'metar');
    btn.textContent = _mapUiText('map.weatherSource.button', '🌐 Kartenquelle: {source}', { source: vpWeatherSourceLabel(source) });
    btn.title = _mapUiText('map.weatherSource.next', 'Klicken für {source}', { source: vpWeatherSourceLabel(vpNextWeatherSource(source)) });
    const allBtn = document.getElementById('hintToggleMetarAll');
    if (allBtn) allBtn.style.display = source === 'metar' ? 'block' : 'none';
}

window.toggleMapWeatherSource = function() {
    const next = vpNextWeatherSource(getMapWeatherSource());
    window.vpMapWeatherSource = next;
    localStorage.setItem('ga_map_weather_source', next);
    wxMapWeatherData = null;
    wxMapWeatherLastKey = '';
    wxMapWeatherLastFetchAt = 0;
    updateMapWeatherSourceBtn();
    if (typeof window.resetMapWeatherVisualsForSourceSwitch === 'function') window.resetMapWeatherVisualsForSourceSwitch();
    if (typeof renderWeatherMarkers === 'function') renderWeatherMarkers(true);
    if (typeof window.scheduleMapWeatherOverlayUpdate === 'function') window.scheduleMapWeatherOverlayUpdate(true);
    refreshMapHintMenuUi();
};

function applyMapHintEffects(key) {
    if (key === 'weather') {
        const weatherOn = isMapWeatherMasterEnabled();
        window.vpShowMapMetar = weatherOn;
        localStorage.setItem('ga_show_map_metar', window.vpShowMapMetar);
        if (!weatherOn) {
            try {
                if (wxOverlayFetchTimer) {
                    clearTimeout(wxOverlayFetchTimer);
                    wxOverlayFetchTimer = null;
                }
                if (wxOverlayFetchController) {
                    wxOverlayFetchController.abort();
                    wxOverlayFetchController = null;
                }
                resetMapMetarRequests();
            } catch (_) {}
            if (typeof clearMapOpenMeteoOverlays === 'function') clearMapOpenMeteoOverlays();
            if (typeof vpClearVfrLayer === 'function') vpClearVfrLayer();
        }
        if (typeof renderWeatherMarkers === 'function') renderWeatherMarkers();
        if (typeof window.scheduleMapWeatherOverlayUpdate === 'function') window.scheduleMapWeatherOverlayUpdate(true);
        if (weatherOn && isVfrIndexWeatherLayerEnabled()) vpScheduleVfrOverlayUpdate(false);
        if (typeof vpUpdateVfrUi === 'function') vpUpdateVfrUi();
    }
    if (key === 'metarAll' && typeof renderWeatherMarkers === 'function') renderWeatherMarkers(false);
    if (key === 'vfrIndex') {
        if (window.mapHints.vfrIndex === false) {
            vpClearVfrLayer();
            vpVfrIndexState.timeline = null;
        } else if (isVfrIndexWeatherLayerEnabled()) vpScheduleVfrOverlayUpdate(false);
        vpUpdateVfrUi();
    }
    if (key === 'terrainAvoid') {
        if (typeof window.setTerrainAvoidOverlayEnabled === 'function') {
            window.setTerrainAvoidOverlayEnabled(window.mapHints.terrainAvoid !== false, { skipPersist: true, silent: true });
        }
    }
    if (key === 'windBarbs' || key === 'cloudFields') {
        // Sofortige visuelle Reaktion ohne zusätzlichen Quellen-Toggle.
        if (typeof renderWeatherMarkers === 'function') renderWeatherMarkers();
        if (typeof clearMapOpenMeteoOverlays === 'function') clearMapOpenMeteoOverlays();
        wxOverlayFetchController?.abort();
        wxOverlayFetchController = null;
        wxOverlayLastKey = '';
        wxOverlayLastFetchAt = 0;
        if (wxOverlayFetchTimer) {
            clearTimeout(wxOverlayFetchTimer);
            wxOverlayFetchTimer = null;
        }
        if (typeof window.renderMapWeatherOverlays === 'function') window.renderMapWeatherOverlays(true);
    }
    if (key === 'traffic') {
        window.vpTrafficMapVisible = window.mapHints.traffic !== false;
        if (typeof window.applyTrafficVisibility === 'function') window.applyTrafficVisibility();
    }
    if (key === 'autoZoom') {
        if (typeof window.resetMapAutoZoomState === 'function') window.resetMapAutoZoomState();
        if (typeof window.refreshMapAutoZoomUi === 'function') window.refreshMapAutoZoomUi();
    }
    if (key === 'telemetry') {
        const box = document.getElementById('liveTelemetryBox');
        if (box) box.classList.toggle('tele-hint-off', !window.mapHints.telemetry);
    }
    if (key === 'currentInfo') {
        const box = document.getElementById('liveCurrentBox');
        const on = window.mapHints.currentInfo !== false;
        if (box) {
            box.classList.toggle('tele-hint-off', !on);
            if (!on) box.style.display = 'none';
        }
    }
    if (key === 'nextLeg') {
        const box = document.getElementById('liveNextWpBox');
        if (box) box.classList.toggle('tele-hint-off', !window.mapHints.nextLeg);
    }
    if (key === 'routeProgress') {
        const bar = document.getElementById('routeProgressBar');
        if (bar) bar.classList.toggle('route-progress-hidden', !window.mapHints.routeProgress);
        if (typeof window.refreshRouteProgressBar === 'function') window.refreshRouteProgressBar();
    }
    if (key === 'compass') {
        refreshCompassHintVisibility();
    }
    if (key === 'magentaLine' && window.mapHints.magentaLine === false) {
        if (typeof window.clearLiveToWpLine === 'function') window.clearLiveToWpLine();
    }
    if (key === 'lowFps') {
        applyLowFpsModeUi();
    }
}

// Shared Terrain Avoid renderer: map-terrain-avoid.js.

function vpGetVfrCountryMeta(code) {
    const key = String(code || '').toUpperCase();
    return VP_VFR_INDEX_COUNTRIES.find(c => c.code === key) || null;
}

function vpNormalizeVfrCountrySelection(value) {
    const raw = String(value || 'auto').trim().toUpperCase();
    if (!raw || raw === 'AUTO') return 'auto';
    return vpGetVfrCountryMeta(raw) ? raw : 'auto';
}

function vpNormalizeVfrModel(value) {
    const raw = String(value || 'robust_sector').trim().toLowerCase();
    if (raw === 'internal') return 'internal';
    if (raw === 'gafor_sector') return 'gafor_sector';
    if (raw === 'robust_sector') return 'robust_sector';
    // Legacy-Mappings fuer alte Auswahlwerte.
    if (raw === 'gafor_like') return 'gafor_sector';
    if (raw === 'internal_sector') return 'robust_sector';
    return 'robust_sector';
}

function vpIsSectorRenderModel(mode = null) {
    const m = vpNormalizeVfrModel(mode || vpVfrIndexState.vfrModel);
    return m === 'gafor_sector' || m === 'robust_sector';
}

function vpGetVfrMinVisibleZoomForModel(mode = null) {
    return vpIsSectorRenderModel(mode) ? VP_VFR_SECTOR_BORDER_MIN_VISIBLE_ZOOM : VP_VFR_INDEX_MIN_VISIBLE_ZOOM;
}

function vpIsVfrIndexHiddenByHighZoom() {
    if (!map || typeof map.getZoom !== 'function') return false;
    const zoom = Number(map.getZoom());
    return Number.isFinite(zoom) && zoom >= VP_VFR_INDEX_MAX_VISIBLE_ZOOM;
}

function vpNormalizeVfrSectorLineWidth(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 20;
    return Math.max(2, Math.min(40, Math.round(n)));
}

function vpGetVfrModelMeta(value) {
    const key = vpNormalizeVfrModel(value);
    return VP_VFR_MODEL_META[key] || VP_VFR_MODEL_META.robust_sector;
}

function vpIcaoPrefixToCountry(icao) {
    const key = String(icao || '').trim().toUpperCase();
    if (key.length < 2) return '';
    const p2 = key.slice(0, 2);
    const map2 = {
        ED: 'DE', ET: 'DE', LO: 'AT', LS: 'CH', LF: 'FR', LI: 'IT',
        LE: 'ES', LP: 'PT', EH: 'NL', EB: 'BE', EK: 'DK', EP: 'PL',
        LK: 'CZ', LZ: 'SK', LH: 'HU', LJ: 'SI', LD: 'HR', LR: 'RO',
        LB: 'BG', LG: 'GR', EN: 'NO', ES: 'SE', EF: 'FI', EI: 'IE',
        EG: 'GB', BI: 'IS'
    };
    return map2[p2] || '';
}

function vpComputeCountryBoundsFromAirports(countryCode) {
    const code = String(countryCode || '').toUpperCase();
    if (!code) return null;
    if (vpVfrCountryBoundsCache.has(code)) return vpVfrCountryBoundsCache.get(code);

    let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
    let count = 0;
    if (typeof globalAirports === 'object' && globalAirports) {
        for (const icao in globalAirports) {
            const apt = globalAirports[icao];
            if (!apt) continue;
            const cc = String(apt.country || '').toUpperCase();
            if (cc !== code) continue;
            const lat = Number(apt.lat);
            const lon = Number(apt.lon ?? apt.lng);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
            minLat = Math.min(minLat, lat);
            maxLat = Math.max(maxLat, lat);
            minLon = Math.min(minLon, lon);
            maxLon = Math.max(maxLon, lon);
            count += 1;
        }
    }

    let bounds = null;
    if (count >= 3 && Number.isFinite(minLat) && Number.isFinite(minLon)) {
        const padLat = 0.35;
        const midLat = (minLat + maxLat) * 0.5;
        const cosLat = Math.max(0.25, Math.abs(Math.cos((midLat * Math.PI) / 180)));
        const padLon = Math.min(1.1, Math.max(0.35, 0.35 / cosLat));
        bounds = {
            minLat: Math.max(-89.5, minLat - padLat),
            maxLat: Math.min(89.5, maxLat + padLat),
            minLon: Math.max(-179.5, minLon - padLon),
            maxLon: Math.min(179.5, maxLon + padLon)
        };
    } else {
        bounds = VP_VFR_COUNTRY_FALLBACK_BOUNDS[code] || null;
    }

    vpVfrCountryBoundsCache.set(code, bounds || null);
    return bounds || null;
}

function vpGetVfrCountryBounds(countryCode) {
    const code = String(countryCode || '').toUpperCase();
    if (!code) return null;
    return vpComputeCountryBoundsFromAirports(code);
}

function vpInferPlanningCountryCode() {
    const dep = vpIcaoPrefixToCountry(typeof currentStartICAO !== 'undefined' ? currentStartICAO : '');
    const dest = vpIcaoPrefixToCountry(typeof currentDestICAO !== 'undefined' ? currentDestICAO : '');
    if (dep && dest && dep === dest) return dep;
    if (dep && vpGetVfrCountryMeta(dep)) return dep;

    if (Array.isArray(routeWaypoints) && routeWaypoints.length > 0) {
        let sumLat = 0, sumLon = 0, n = 0;
        routeWaypoints.forEach(p => {
            const lat = Number(p && p.lat);
            const lon = Number(p && (p.lng ?? p.lon));
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
            sumLat += lat;
            sumLon += lon;
            n += 1;
        });
        if (n > 0) {
            const cLat = sumLat / n;
            const cLon = sumLon / n;
            for (const item of VP_VFR_INDEX_COUNTRIES) {
                const b = vpGetVfrCountryBounds(item.code);
                if (!b) continue;
                if (cLat >= b.minLat && cLat <= b.maxLat && cLon >= b.minLon && cLon <= b.maxLon) return item.code;
            }
        }
    }

    if (dest && vpGetVfrCountryMeta(dest)) return dest;
    return 'DE';
}

function vpResolveActiveVfrCountry() {
    const sel = vpNormalizeVfrCountrySelection(vpVfrIndexState.selectedCountry);
    if (sel !== 'auto') return sel;
    const planned = vpInferPlanningCountryCode();
    return vpGetVfrCountryMeta(planned) ? planned : 'DE';
}

function vpBuildVfrGridPoints(bounds) {
    if (!bounds) return { points: [], latStep: 0.4, lonStep: 0.4 };
    const latSpan = Math.max(0.4, Math.abs(bounds.maxLat - bounds.minLat));
    const lonSpan = Math.max(0.4, Math.abs(bounds.maxLon - bounds.minLon));
    const midLat = (bounds.minLat + bounds.maxLat) * 0.5;
    const cosLat = Math.max(0.25, Math.abs(Math.cos((midLat * Math.PI) / 180)));
    const lonSpanAdj = lonSpan * cosLat;
    const target = VP_VFR_INDEX_MAX_POINTS;
    const rows = Math.max(4, Math.round(Math.sqrt(target * (latSpan / Math.max(0.2, lonSpanAdj)))));
    const cols = Math.max(4, Math.round(target / rows));
    let latStep = Math.max(0.24, latSpan / rows);
    let lonStep = Math.max(0.24, lonSpan / cols);
    const pts = [];
    for (let lat = bounds.minLat + (latStep * 0.5); lat <= bounds.maxLat + 1e-9; lat += latStep) {
        const clampedLat = Math.max(-89.5, Math.min(89.5, lat));
        for (let lon = bounds.minLon + (lonStep * 0.5); lon <= bounds.maxLon + 1e-9; lon += lonStep) {
            const normLon = Math.max(-179.5, Math.min(179.5, lon));
            pts.push({ lat: Number(clampedLat.toFixed(4)), lon: Number(normLon.toFixed(4)) });
        }
    }
    const reduced = pts.length > target
        ? pts.filter((_, idx) => (idx % Math.ceil(pts.length / target)) === 0).slice(0, target)
        : pts;
    return { points: reduced, latStep, lonStep };
}

function vpNormalizeSectorPolygon(poly) {
    if (!Array.isArray(poly) || poly.length < 3) return null;
    const out = [];
    poly.forEach((p) => {
        const lat = Number(Array.isArray(p) ? p[0] : p && p.lat);
        const lon = Number(Array.isArray(p) ? p[1] : p && (p.lon ?? p.lng));
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
        out.push([Number(lat.toFixed(4)), Number(lon.toFixed(4))]);
    });
    if (out.length < 3) return null;
    const dedup = [];
    out.forEach((p) => {
        const prev = dedup[dedup.length - 1];
        if (!prev || Math.abs(prev[0] - p[0]) > 1e-5 || Math.abs(prev[1] - p[1]) > 1e-5) dedup.push(p);
    });
    if (dedup.length > 2) {
        const first = dedup[0];
        const last = dedup[dedup.length - 1];
        if (Math.abs(first[0] - last[0]) < 1e-5 && Math.abs(first[1] - last[1]) < 1e-5) dedup.pop();
    }
    return dedup.length >= 3 ? dedup : null;
}

function vpReadGaforSectorPolygonOverrides() {
    let parsed = null;
    try {
        parsed = JSON.parse(localStorage.getItem(VP_GAFOR_SECTOR_POLY_OVERRIDE_KEY) || '{}');
    } catch (_) {
        parsed = {};
    }
    const src = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed.sectors && typeof parsed.sectors === 'object' ? parsed.sectors : parsed)
        : {};
    const out = Object.create(null);
    Object.keys(src).forEach((id) => {
        const norm = vpNormalizeSectorPolygon(src[id]);
        if (norm) out[String(id)] = norm;
    });
    return out;
}

function vpWriteGaforSectorPolygonOverrides(overrides) {
    const clean = Object.create(null);
    const src = overrides && typeof overrides === 'object' ? overrides : {};
    Object.keys(src).forEach((id) => {
        const norm = vpNormalizeSectorPolygon(src[id]);
        if (norm) clean[String(id)] = norm;
    });
    localStorage.setItem(VP_GAFOR_SECTOR_POLY_OVERRIDE_KEY, JSON.stringify({
        version: 1,
        updatedAt: new Date().toISOString(),
        sectors: clean
    }));
    vpGaforSectorDefsCache.clear();
}

function vpGaforSectorOverrideSignature(overrides) {
    const src = overrides && typeof overrides === 'object' ? overrides : {};
    const keys = Object.keys(src).sort();
    if (!keys.length) return 'none';
    return keys.map((id) => {
        const poly = src[id];
        return `${id}:${Array.isArray(poly) ? poly.length : 0}:${JSON.stringify(poly)}`;
    }).join('|');
}

function vpComputeSectorCenterFromPolygon(poly) {
    const pts = Array.isArray(poly) ? poly : [];
    if (pts.length < 3) return null;
    const toX = (lon) => Number(lon) * VP_GAFOR_SECTOR_PROJ_COS_LAT_DE;
    let twiceArea = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const ay = Number(a && a[0]);
        const ax = toX(Number(a && a[1]));
        const by = Number(b && b[0]);
        const bx = toX(Number(b && b[1]));
        if (!Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(bx) || !Number.isFinite(by)) continue;
        const cross = (ax * by) - (bx * ay);
        twiceArea += cross;
        cx += (ax + bx) * cross;
        cy += (ay + by) * cross;
    }
    if (Math.abs(twiceArea) < 1e-10) {
        let sLat = 0;
        let sLon = 0;
        let n = 0;
        pts.forEach((p) => {
            const lat = Number(p && p[0]);
            const lon = Number(p && p[1]);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
            sLat += lat;
            sLon += lon;
            n += 1;
        });
        if (n < 1) return null;
        return {
            lat: Number((sLat / n).toFixed(4)),
            lon: Number((sLon / n).toFixed(4))
        };
    }
    const centerX = cx / (3 * twiceArea);
    const centerY = cy / (3 * twiceArea);
    return {
        lat: Number(centerY.toFixed(4)),
        lon: Number((centerX / VP_GAFOR_SECTOR_PROJ_COS_LAT_DE).toFixed(4))
    };
}

function vpIsNumericSectorId(id) {
    return /^\d+$/.test(String(id || ''));
}

function vpSortSectorIds(ids) {
    const cmp = (a, b) => {
        const an = vpIsNumericSectorId(a);
        const bn = vpIsNumericSectorId(b);
        if (an !== bn) return an ? -1 : 1;
        return VP_GAFOR_SECTOR_ID_COLLATOR.compare(String(a), String(b));
    };
    return [...(Array.isArray(ids) ? ids : [])].sort((a, b) => {
        return cmp(a, b);
    });
}

function vpCompareSectorIds(a, b) {
    const an = vpIsNumericSectorId(a);
    const bn = vpIsNumericSectorId(b);
    if (an !== bn) return an ? -1 : 1;
    return VP_GAFOR_SECTOR_ID_COLLATOR.compare(String(a), String(b));
}

function vpNormalizeSectorProbePoint(probe, fallbackCenter = null) {
    const pLat = Number(probe && (probe.lat ?? probe[0]));
    const pLon = Number(probe && (probe.lon ?? probe.lng ?? probe[1]));
    if (Number.isFinite(pLat) && Number.isFinite(pLon)) {
        return {
            lat: Number(pLat.toFixed(4)),
            lon: Number(pLon.toFixed(4))
        };
    }
    if (fallbackCenter && Number.isFinite(Number(fallbackCenter.lat)) && Number.isFinite(Number(fallbackCenter.lon))) {
        return {
            lat: Number(Number(fallbackCenter.lat).toFixed(4)),
            lon: Number(Number(fallbackCenter.lon).toFixed(4))
        };
    }
    return null;
}

function vpNormalizeGaforSectorDataset(raw, countryCode = 'DE') {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const cc = String(countryCode || '').toUpperCase();
    const metaSrc = raw.sectorMeta && typeof raw.sectorMeta === 'object' && !Array.isArray(raw.sectorMeta)
        ? raw.sectorMeta
        : {};
    const source = raw.sectors;
    const byId = Object.create(null);

    const upsert = (idRaw, itemRaw) => {
        const id = String(idRaw || '').trim();
        if (!id) return;
        const item = itemRaw && typeof itemRaw === 'object' && !Array.isArray(itemRaw)
            ? itemRaw
            : { polygon: itemRaw };
        const poly = vpNormalizeSectorPolygon(item && item.polygon);
        if (!poly) return;
        const center = vpComputeSectorCenterFromPolygon(poly)
            || { lat: Number(poly[0][0]), lon: Number(poly[0][1]) };
        const datasetMeta = metaSrc[id] && typeof metaSrc[id] === 'object' ? metaSrc[id] : {};
        const defaultMeta = cc === 'DE' ? (VP_GAFOR_SECTOR_META_DE[id] || {}) : {};
        const name = String(
            item.name
            || datasetMeta.name
            || defaultMeta.name
            || (`Sektor ${id}`)
        );
        const refCandidate = Number(item.refFt ?? datasetMeta.refFt ?? defaultMeta.refFt);
        const refFt = Number.isFinite(refCandidate) ? refCandidate : 900;
        const probe = vpNormalizeSectorProbePoint(
            item.probe ?? datasetMeta.probe,
            center
        ) || { lat: Number(center.lat), lon: Number(center.lon) };
        byId[id] = {
            id,
            name,
            refFt: Number(refFt),
            polygon: poly.map((p) => [p[0], p[1]]),
            center: { lat: Number(center.lat), lon: Number(center.lon) },
            probe: { lat: Number(probe.lat), lon: Number(probe.lon) }
        };
    };

    if (Array.isArray(source)) {
        source.forEach((item) => {
            if (!item || typeof item !== 'object') return;
            upsert(item.id, item);
        });
    } else if (source && typeof source === 'object') {
        Object.keys(source).forEach((id) => upsert(id, source[id]));
    } else {
        return null;
    }

    const ids = vpSortSectorIds(Object.keys(byId));
    if (!ids.length) return null;
    const signature = [
        String(raw.version || ''),
        String(raw.updatedAt || raw.generatedAt || ''),
        ids.join(',')
    ].join('|');
    return {
        signature,
        sectors: ids.map((id) => byId[id])
    };
}

async function vpEnsureGaforSectorDataset(countryCode) {
    const cc = String(countryCode || '').toUpperCase();
    if (cc !== 'DE') return null;
    const now = Date.now();
    const current = vpGaforSectorDatasetCache[cc];
    if (current && current.status === 'ready') return current.data;
    if (current && current.status === 'error') {
        const age = Math.max(0, now - Number(current.errorAt || 0));
        if (age < VP_GAFOR_SECTOR_DATASET_ERROR_RETRY_MS) return null;
    }
    if (current && current.status === 'loading' && current.promise) return current.promise;

    const entry = { status: 'loading', data: null, promise: null, errorAt: 0 };
    entry.promise = (async () => {
        try {
            const res = await fetch(VP_GAFOR_SECTOR_DATASET_URL_DE, {
                method: 'GET',
                cache: 'no-store',
                credentials: 'same-origin'
            });
            if (!res || !res.ok) throw new Error(`dataset_http_${res ? res.status : 'no_response'}`);
            const parsed = await res.json();
            const normalized = vpNormalizeGaforSectorDataset(parsed, cc);
            if (!normalized || !Array.isArray(normalized.sectors) || normalized.sectors.length < 1) {
                throw new Error('dataset_empty_or_invalid');
            }
            entry.status = 'ready';
            entry.data = normalized;
            vpGaforSectorDefsCache.clear();
            return normalized;
        } catch (err) {
            entry.status = 'error';
            entry.data = null;
            entry.errorAt = Date.now();
            console.warn('[VFR-Index] Dataset nicht verfuegbar, nutze internes Modell:', err && err.message ? err.message : err);
            return null;
        }
    })();
    vpGaforSectorDatasetCache[cc] = entry;
    return entry.promise;
}

function vpBuildGaforSectorDefs(countryCode) {
    const cc = String(countryCode || '').toUpperCase();
    if (cc !== 'DE') return [];
    const overrides = vpReadGaforSectorPolygonOverrides();
    const datasetEntry = vpGaforSectorDatasetCache[cc];
    const dataset = datasetEntry && datasetEntry.status === 'ready' ? datasetEntry.data : null;
    const datasetSignature = dataset && dataset.signature ? dataset.signature : 'internal';
    const cacheKey = `${cc}|${datasetSignature}|${vpGaforSectorOverrideSignature(overrides)}`;
    const cached = vpGaforSectorDefsCache.get(cacheKey);
    if (Array.isArray(cached) && cached.length) {
        return cached.map((item) => ({
            ...item,
            polygon: Array.isArray(item.polygon) ? item.polygon.map((p) => [p[0], p[1]]) : []
        }));
    }

    const toXY = (lat, lon) => ({
        x: Number(lon) * VP_GAFOR_SECTOR_PROJ_COS_LAT_DE,
        y: Number(lat)
    });
    const toLatLon = (xy) => ([
        Number(Number(xy && xy.y).toFixed(4)),
        Number((Number(xy && xy.x) / VP_GAFOR_SECTOR_PROJ_COS_LAT_DE).toFixed(4))
    ]);
    const clipPolygonByHalfPlane = (poly, nx, ny, c) => {
        const pts = Array.isArray(poly) ? poly : [];
        if (pts.length < 3) return [];
        const out = [];
        const eps = 1e-9;
        const signedDistance = (p) => ((nx * p.x) + (ny * p.y) - c);
        for (let i = 0; i < pts.length; i++) {
            const s = pts[i];
            const e = pts[(i + 1) % pts.length];
            const ds = signedDistance(s);
            const de = signedDistance(e);
            const sIn = ds <= eps;
            const eIn = de <= eps;
            if (sIn && eIn) {
                out.push({ x: e.x, y: e.y });
            } else if (sIn && !eIn) {
                const den = ds - de;
                if (Math.abs(den) > 1e-12) {
                    const t = ds / den;
                    out.push({
                        x: s.x + ((e.x - s.x) * t),
                        y: s.y + ((e.y - s.y) * t)
                    });
                }
            } else if (!sIn && eIn) {
                const den = ds - de;
                if (Math.abs(den) > 1e-12) {
                    const t = ds / den;
                    out.push({
                        x: s.x + ((e.x - s.x) * t),
                        y: s.y + ((e.y - s.y) * t)
                    });
                }
                out.push({ x: e.x, y: e.y });
            }
        }
        return out;
    };
    const polygonAreaAbs = (poly) => {
        const pts = Array.isArray(poly) ? poly : [];
        if (pts.length < 3) return 0;
        let sum = 0;
        for (let i = 0; i < pts.length; i++) {
            const a = pts[i];
            const b = pts[(i + 1) % pts.length];
            sum += (a.x * b.y) - (b.x * a.y);
        }
        return Math.abs(sum) * 0.5;
    };
    const cleanupPolygon = (poly) => {
        const pts = Array.isArray(poly) ? poly : [];
        if (pts.length < 3) return [];
        const out = [];
        const eps2 = 1e-10;
        pts.forEach((p) => {
            const last = out[out.length - 1];
            if (!last) {
                out.push({ x: p.x, y: p.y });
                return;
            }
            const dx = p.x - last.x;
            const dy = p.y - last.y;
            if ((dx * dx) + (dy * dy) > eps2) out.push({ x: p.x, y: p.y });
        });
        if (out.length > 1) {
            const first = out[0];
            const last = out[out.length - 1];
            const dx = first.x - last.x;
            const dy = first.y - last.y;
            if ((dx * dx) + (dy * dy) <= eps2) out.pop();
        }
        return out.length >= 3 ? out : [];
    };
    const polygonCentroidXY = (poly) => {
        const pts = Array.isArray(poly) ? poly : [];
        if (pts.length < 3) return null;
        let twiceArea = 0;
        let cx = 0;
        let cy = 0;
        for (let i = 0; i < pts.length; i++) {
            const a = pts[i];
            const b = pts[(i + 1) % pts.length];
            const cross = (a.x * b.y) - (b.x * a.y);
            twiceArea += cross;
            cx += (a.x + b.x) * cross;
            cy += (a.y + b.y) * cross;
        }
        if (Math.abs(twiceArea) < 1e-10) {
            let sx = 0;
            let sy = 0;
            let n = 0;
            pts.forEach((p) => {
                if (!p) return;
                sx += Number(p.x);
                sy += Number(p.y);
                n += 1;
            });
            if (n < 1) return null;
            return { x: sx / n, y: sy / n };
        }
        return {
            x: cx / (3 * twiceArea),
            y: cy / (3 * twiceArea)
        };
    };
    const pointInPolygonXY = (point, poly) => {
        if (!point || !Array.isArray(poly) || poly.length < 3) return false;
        const x = Number(point.x);
        const y = Number(point.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
        let inside = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            const xi = Number(poly[i] && poly[i].x);
            const yi = Number(poly[i] && poly[i].y);
            const xj = Number(poly[j] && poly[j].x);
            const yj = Number(poly[j] && poly[j].y);
            if (!Number.isFinite(xi) || !Number.isFinite(yi) || !Number.isFinite(xj) || !Number.isFinite(yj)) continue;
            const intersects = ((yi > y) !== (yj > y))
                && (x < (((xj - xi) * (y - yi)) / ((yj - yi) || 1e-12)) + xi);
            if (intersects) inside = !inside;
        }
        return inside;
    };

    const out = [];
    if (dataset && Array.isArray(dataset.sectors) && dataset.sectors.length > 0) {
        dataset.sectors.forEach((ds) => {
            if (!ds || !ds.id) return;
            const norm = vpNormalizeSectorPolygon(ds.polygon);
            if (!norm) return;
            const center = vpComputeSectorCenterFromPolygon(norm)
                || (ds.center && Number.isFinite(Number(ds.center.lat)) && Number.isFinite(Number(ds.center.lon))
                    ? { lat: Number(ds.center.lat), lon: Number(ds.center.lon) }
                    : { lat: Number(norm[0][0]), lon: Number(norm[0][1]) });
            const probe = vpNormalizeSectorProbePoint(ds.probe, center) || { lat: Number(center.lat), lon: Number(center.lon) };
            const meta = VP_GAFOR_SECTOR_META_DE[String(ds.id)] || {};
            const refFt = Number(ds.refFt);
            out.push({
                key: `${ds.id}_dataset`,
                id: String(ds.id),
                name: String(ds.name || meta.name || (`Sektor ${ds.id}`)),
                refFt: Number.isFinite(refFt) ? Number(refFt) : Number(meta.refFt || 900),
                polygon: norm.map((p) => [p[0], p[1]]),
                center: { lat: Number(center.lat), lon: Number(center.lon) },
                probe: { lat: Number(probe.lat), lon: Number(probe.lon) }
            });
        });
    } else {
        const domain = VP_GAFOR_SECTOR_DOMAIN_DE
            .map((p) => toXY(p[0], p[1]));
        const seeds = VP_GAFOR_SECTOR_SEEDS_DE
            .map((seed) => {
                const meta = VP_GAFOR_SECTOR_META_DE[String(seed && seed.id || '')] || null;
                if (!meta) return null;
                const id = String(seed.id);
                const lat = Number(seed && seed.lat);
                const lon = Number(seed && seed.lon);
                if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
                const xy = toXY(lat, lon);
                const refFt = Number(meta.refFt);
                const manualBiasFt = Number(VP_GAFOR_SECTOR_BIAS_FT_DE[id] || 0);
                const terrainWeight = ((refFt - 900) + manualBiasFt) * VP_GAFOR_SECTOR_WEIGHT_SCALE_DE;
                return {
                    id,
                    name: meta.name,
                    refFt,
                    lat,
                    lon,
                    x: xy.x,
                    y: xy.y,
                    weight: Number.isFinite(terrainWeight) ? terrainWeight : 0
                };
            })
            .filter(Boolean);

        seeds.forEach((seedA) => {
            let cell = domain.map((p) => ({ x: p.x, y: p.y }));
            for (let i = 0; i < seeds.length; i++) {
                const seedB = seeds[i];
                if (!seedB || seedB.id === seedA.id) continue;
                const nx = 2 * (seedB.x - seedA.x);
                const ny = 2 * (seedB.y - seedA.y);
                const c = (
                    (seedB.x * seedB.x) + (seedB.y * seedB.y) - (seedA.x * seedA.x) - (seedA.y * seedA.y)
                    + Number(seedA.weight || 0)
                    - Number(seedB.weight || 0)
                );
                cell = clipPolygonByHalfPlane(cell, nx, ny, c);
                if (cell.length < 3) break;
            }
            cell = cleanupPolygon(cell);
            if (cell.length < 3 || polygonAreaAbs(cell) < 1e-5) return;
            const polygon = cell.map(toLatLon);
            const centroidXY = polygonCentroidXY(cell) || { x: seedA.x, y: seedA.y };
            const centroidLL = toLatLon(centroidXY);
            const useSeedProbe = pointInPolygonXY({ x: seedA.x, y: seedA.y }, cell);
            const probeLL = useSeedProbe ? [seedA.lat, seedA.lon] : centroidLL;
            const center = {
                lat: Number(centroidLL[0]),
                lon: Number(centroidLL[1])
            };
            out.push({
                key: `${seedA.id}_own`,
                id: seedA.id,
                name: seedA.name,
                refFt: Number(seedA.refFt),
                polygon,
                center,
                probe: {
                    lat: Number(Number(probeLL[0]).toFixed(4)),
                    lon: Number(Number(probeLL[1]).toFixed(4))
                }
            });
        });
    }

    if (overrides && Object.keys(overrides).length > 0) {
        const byId = Object.create(null);
        out.forEach((entry) => { byId[entry.id] = entry; });
        Object.keys(overrides).forEach((id) => {
            const norm = vpNormalizeSectorPolygon(overrides[id]);
            const meta = VP_GAFOR_SECTOR_META_DE[id];
            if (!norm) return;
            const center = vpComputeSectorCenterFromPolygon(norm)
                || (byId[id] && byId[id].center)
                || { lat: Number(norm[0][0]), lon: Number(norm[0][1]) };
            const base = byId[id] || {
                key: `${id}_manual`,
                id,
                name: `Sektor ${id}`,
                refFt: 900
            };
            const mergedName = String((meta && meta.name) || base.name || `Sektor ${id}`);
            const mergedRef = Number((meta && meta.refFt) ?? base.refFt ?? 900);
            byId[id] = {
                ...base,
                name: mergedName,
                refFt: Number.isFinite(mergedRef) ? mergedRef : 900,
                polygon: norm.map((p) => [p[0], p[1]]),
                center: { lat: Number(center.lat), lon: Number(center.lon) },
                probe: { lat: Number(center.lat), lon: Number(center.lon) }
            };
        });
        out.length = 0;
        vpSortSectorIds(Object.keys(byId)).forEach((id) => out.push(byId[id]));
    }

    out.sort((a, b) => vpCompareSectorIds(a && a.id, b && b.id));
    if (vpGaforSectorDefsCache.size > 16) vpGaforSectorDefsCache.clear();
    vpGaforSectorDefsCache.set(cacheKey, out.map((item) => ({
        ...item,
        polygon: Array.isArray(item.polygon) ? item.polygon.map((p) => [p[0], p[1]]) : []
    })));
    return out;
}

function vpBuildGaforSectorProbePoints(sectors) {
    return vpBuildGaforSectorProbePointsByModel(sectors, null);
}

function vpVfrSectorUseMultiPoint(mode = null) {
    const m = vpNormalizeVfrModel(mode || vpVfrIndexState.vfrModel);
    return m === 'internal_sector' || m === 'robust_sector';
}

function vpGetSectorSamplePoints(sector, modelMode = null) {
    const useMulti = vpVfrSectorUseMultiPoint(modelMode);
    const probe = sector && sector.probe;
    if (!probe || !Number.isFinite(Number(probe.lat)) || !Number.isFinite(Number(probe.lon))) return [];
    if (!useMulti) return [{ lat: Number(probe.lat), lon: Number(probe.lon), role: 'probe' }];

    const points = [];
    const push = (lat, lon, role = 'aux') => {
        const a = Number(lat);
        const b = Number(lon);
        if (!Number.isFinite(a) || !Number.isFinite(b)) return;
        const key = vpPointKey(a, b);
        if (points.some(p => vpPointKey(p.lat, p.lon) === key)) return;
        points.push({ lat: a, lon: b, role });
    };

    push(probe.lat, probe.lon, 'probe');
    const center = sector && sector.center;
    if (center && Number.isFinite(Number(center.lat)) && Number.isFinite(Number(center.lon))) {
        push(center.lat, center.lon, 'center');
    }
    const poly = Array.isArray(sector && sector.polygon) ? sector.polygon : [];
    if (poly.length > 0) {
        const pLat = Number(probe.lat);
        const pLon = Number(probe.lon);
        let best = null;
        let bestDist = -1;
        poly.forEach((v) => {
            const lat = Number(v && v[0]);
            const lon = Number(v && v[1]);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
            const nav = calcNav(pLat, pLon, lat, lon);
            const d = Number(nav && nav.dist);
            if (!Number.isFinite(d)) return;
            if (d > bestDist) {
                bestDist = d;
                best = { lat, lon };
            }
        });
        if (best) {
            // Nicht direkt auf die Kante, sondern etwas Richtung Sektor-Innenraum.
            const edgeMix = 0.62;
            const edgeLat = (pLat * (1 - edgeMix)) + (best.lat * edgeMix);
            const edgeLon = (pLon * (1 - edgeMix)) + (best.lon * edgeMix);
            push(edgeLat, edgeLon, 'edge');
        }
    }
    return points.slice(0, 3);
}

function vpBuildGaforSectorProbePointsByModel(sectors, modelMode = null) {
    if (!Array.isArray(sectors)) return [];
    const out = [];
    const seen = new Set();
    sectors.forEach((s) => {
        const samples = vpGetSectorSamplePoints(s, modelMode);
        samples.forEach((p) => {
            const key = vpPointKey(p.lat, p.lon);
            if (seen.has(key)) return;
            seen.add(key);
            out.push({ lat: Number(p.lat), lon: Number(p.lon) });
        });
    });
    return out;
}

function vpPickWorstCategory(cats, mode = null) {
    const list = Array.isArray(cats) ? cats.filter(Boolean) : [];
    if (!list.length) return null;
    const activeMode = vpNormalizeVfrModel(mode || vpVfrIndexState.vfrModel);
    const isCodeMode = (activeMode === 'gafor_like' || activeMode === 'gafor_sector' || activeMode === 'robust_sector');
    if (isCodeMode) {
        return list.reduce((worst, cur) => {
            if (!worst) return cur;
            return vpCodeRank(cur && cur.code) > vpCodeRank(worst && worst.code) ? cur : worst;
        }, null);
    }
    return list.reduce((worst, cur) => {
        if (!worst) return cur;
        return Number(cur && cur.score) < Number(worst && worst.score) ? cur : worst;
    }, null);
}

function vpCodeRank(code) {
    const c = String(code || '').toUpperCase();
    const rank = {
        C: 0, O: 1, D1: 2, D3: 3, D4: 4,
        M2: 5, M5: 6, M6: 7, M7: 8, M8: 9, X: 10, '?': 11
    };
    return Object.prototype.hasOwnProperty.call(rank, c) ? rank[c] : 11;
}

function vpParseMetarVisibilityM(rawText) {
    const raw = String(rawText || '').toUpperCase();
    if (!raw) return null;
    if (/\bCAVOK\b/.test(raw)) return 10000;
    if (/\bP6SM\b/.test(raw)) return 10000;
    const smFrac = raw.match(/\b(?:(\d+)\s+)?(\d\/\d)SM\b/);
    if (smFrac) {
        const whole = Number(smFrac[1] || 0);
        const [a, b] = String(smFrac[2] || '').split('/').map(Number);
        const frac = (Number.isFinite(a) && Number.isFinite(b) && b > 0) ? (a / b) : 0;
        const miles = whole + frac;
        if (Number.isFinite(miles) && miles > 0) return Math.round(miles * 1609.34);
    }
    const smWhole = raw.match(/\b(\d+)SM\b/);
    if (smWhole) {
        const miles = Number(smWhole[1]);
        if (Number.isFinite(miles) && miles >= 0) return Math.round(miles * 1609.34);
    }
    // ICAO-Sichtweite als eigenes Token (z. B. 9999, 4500, 0800NDV).
    // Wichtig: Keine generische 4-stellige Zahl verwenden (QNH/Temp/Zeit o. ae.).
    const tokens = raw.split(/\s+/).map(t => t.trim()).filter(Boolean);
    for (const tok of tokens) {
        const m = tok.match(/^(\d{4})(?:NDV)?$/);
        if (!m) continue;
        const vis = Number(m[1]);
        if (Number.isFinite(vis) && vis >= 0) return vis;
    }
    return null;
}

function vpCollectMetarCandidates() {
    const candidates = [];
    const seen = new Set();
    const pushCandidate = (cand) => {
        if (!cand) return;
        const icao = String(cand.icao || '').trim().toUpperCase();
        const lat = Number(cand.lat);
        const lon = Number(cand.lon);
        if (!icao || !Number.isFinite(lat) || !Number.isFinite(lon)) return;
        if (/^OM\d+$/i.test(icao)) return;
        if (seen.has(icao)) return;
        seen.add(icao);
        candidates.push({
            icao,
            lat,
            lon,
            fltCat: String(cand.fltCat || '').toUpperCase(),
            clouds: Array.isArray(cand.clouds) ? cand.clouds : [],
            raw: String(cand.raw || '')
        });
    };

    if (Array.isArray(window.vpWeatherData)) {
        window.vpWeatherData.forEach((zone) => {
            if (!zone) return;
            pushCandidate({
                icao: zone.icao,
                lat: zone.stnLat,
                lon: zone.stnLon,
                fltCat: zone.fltCat,
                clouds: zone.clouds,
                raw: zone.raw
            });
        });
    }

    if (typeof gpsState !== 'undefined' && gpsState && gpsState.metarCache && typeof gpsState.metarCache === 'object') {
        Object.keys(gpsState.metarCache).forEach((key) => {
            const entry = gpsState.metarCache[key];
            const data = entry && Array.isArray(entry.data) ? entry.data[0] : null;
            if (!data) return;
            const clouds = [];
            const raw = String(data.rawOb || '');
            const cloudRegex = /(FEW|SCT|BKN|OVC|VV)(\d{3})/gi;
            let match;
            while ((match = cloudRegex.exec(raw)) !== null) {
                clouds.push({ type: String(match[1] || '').toUpperCase(), baseAgl: Number(match[2]) * 100 });
            }
            pushCandidate({
                icao: data.icaoId || key,
                lat: data.lat,
                lon: data.lon,
                fltCat: data.fltcat || data.fltCat,
                clouds,
                raw
            });
        });
    }
    return candidates;
}

function vpMetarCeilingFtFromClouds(clouds) {
    let metarCeilingFtAgl = null;
    (Array.isArray(clouds) ? clouds : []).forEach((c) => {
        if (!c) return;
        const type = String(c.type || '').toUpperCase();
        if (!['BKN', 'OVC', 'VV'].includes(type)) return;
        const base = Number(c.baseAgl);
        if (!Number.isFinite(base) || base < 0) return;
        if (!Number.isFinite(metarCeilingFtAgl) || base < metarCeilingFtAgl) metarCeilingFtAgl = base;
    });
    return Number.isFinite(metarCeilingFtAgl) ? metarCeilingFtAgl : null;
}

function vpBuildMetarPointHints(point, maxDistNm = 35) {
    const lat = Number(point && point.lat);
    const lon = Number(point && point.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return {};
    const maxNm = Math.max(10, Number(maxDistNm) || 70);
    const candidates = vpCollectMetarCandidates();

    let best = null;
    let bestDistNm = Infinity;
    candidates.forEach((cand) => {
        const cLat = Number(cand.lat);
        const cLon = Number(cand.lon);
        if (!Number.isFinite(cLat) || !Number.isFinite(cLon)) return;
        const nav = calcNav(lat, lon, cLat, cLon);
        const distNm = Number(nav && nav.dist);
        if (!Number.isFinite(distNm) || distNm > maxNm) return;
        if (distNm < bestDistNm) {
            best = cand;
            bestDistNm = distNm;
        }
    });
    if (!best) return {};

    const metarCeilingFtAgl = vpMetarCeilingFtFromClouds(best.clouds);

    const metarVisibilityM = vpParseMetarVisibilityM(best.raw);
    return {
        metarFlightCat: String(best.fltCat || '').toUpperCase(),
        metarCeilingFtAgl: Number.isFinite(metarCeilingFtAgl) ? metarCeilingFtAgl : null,
        metarVisibilityM: Number.isFinite(metarVisibilityM) ? metarVisibilityM : null,
        metarStation: String(best.icao || ''),
        metarDistKm: Number.isFinite(bestDistNm) ? (bestDistNm * 1.852) : null
    };
}

function vpCategoryMajor(cat) {
    const code = String(cat && (cat.code || cat.displayCode || cat.letter) || '').toUpperCase();
    if (code === 'C' || code === 'O' || code === 'X') return code;
    if (code.startsWith('D')) return 'D';
    if (code.startsWith('M')) return 'M';
    return '?';
}

function vpBuildSectorMetarGuardrail(samplePoints, mode = null, sectorRefFt = null) {
    const activeMode = vpNormalizeVfrModel(mode || vpVfrIndexState.vfrModel);
    if (!(activeMode === 'internal_sector' || activeMode === 'robust_sector')) return null;
    const points = Array.isArray(samplePoints) ? samplePoints.filter(Boolean) : [];
    if (!points.length) return null;
    const candidates = vpCollectMetarCandidates();
    if (!candidates.length) return null;
    const refRaw = Number(sectorRefFt);
    const refFactor = vpSectorRegionalRefFactor(sectorRefFt);
    const isFlatland = Number.isFinite(refRaw) && refRaw <= 900;
    const isVeryLowland = Number.isFinite(refRaw) && refRaw <= 400;
    const isHighland = Number.isFinite(refRaw) && refRaw >= 2400;

    const stationAgg = new Map();
    candidates.forEach((cand) => {
        let bestNm = Infinity;
        points.forEach((p) => {
            const nav = calcNav(Number(p.lat), Number(p.lon), Number(cand.lat), Number(cand.lon));
            const d = Number(nav && nav.dist);
            if (Number.isFinite(d) && d < bestNm) bestNm = d;
        });
        if (!Number.isFinite(bestNm) || bestNm > 45) return;
        const visibilityM = vpParseMetarVisibilityM(cand.raw);
        const ceilingFtAgl = vpMetarCeilingFtFromClouds(cand.clouds);
        const byCat = vpInternalMajorFromMetarFlightCat(cand.fltCat);
        const byVis = (Number.isFinite(visibilityM) && visibilityM > 0) ? vpInternalMajorFromVisKm(visibilityM / 1000) : null;
        const byCeiling = vpInternalMajorFromCeilingFt(ceilingFtAgl);
        const major = vpWorstInternalMajor([byCat, byVis, byCeiling]);
        if (!major) return;
        stationAgg.set(cand.icao, {
            icao: cand.icao,
            distNm: bestNm,
            major,
            visKm: (Number.isFinite(visibilityM) && visibilityM > 0) ? (visibilityM / 1000) : null
        });
    });

    const rows = Array.from(stationAgg.values())
        .sort((a, b) => Number(a.distNm) - Number(b.distNm))
        .slice(0, 4);
    if (!rows.length) return null;

    let floorMajor = null;
    const nearest = rows[0];
    const nearestVisKm = Number(nearest && nearest.visKm);
    const nearestVisGood = Number.isFinite(nearestVisKm) && nearestVisKm >= 8;
    const nearestVisPoor = Number.isFinite(nearestVisKm) && nearestVisKm < 5;
    const strongCount = rows.filter(r => vpInternalMajorRank(r.major) >= vpInternalMajorRank('M')).length;
    const moderateCount = rows.filter(r => vpInternalMajorRank(r.major) >= vpInternalMajorRank('D')).length;
    const needModerateCount = isVeryLowland ? 3 : (isFlatland ? 2 : (isHighland ? 2 : (refFactor >= 0.6 ? 1 : 2)));
    const nearDnm = (isHighland ? 24 : (isVeryLowland ? 20 : 28)) + (8 * refFactor);

    // Sehr defensiv: M nur bei klarer METAR-Haeufung, D bei wiederholten D-/M-/X-Signalen.
    if (nearest && nearest.major === 'X' && Number(nearest.distNm) <= 10 && strongCount >= (isVeryLowland ? 3 : 2)) {
        floorMajor = 'M';
    } else if (nearest && vpInternalMajorRank(nearest.major) >= vpInternalMajorRank('M') && Number(nearest.distNm) <= 18 && strongCount >= (isVeryLowland ? 3 : 2) && (!isVeryLowland || nearestVisPoor)) {
        floorMajor = 'M';
    } else if (nearest && vpInternalMajorRank(nearest.major) >= vpInternalMajorRank('D') && Number(nearest.distNm) <= nearDnm && moderateCount >= needModerateCount && (!isVeryLowland || !nearestVisGood)) {
        floorMajor = 'D';
    }

    if (!floorMajor) return null;
    return {
        floorMajor,
        nearestIcao: nearest && nearest.icao ? String(nearest.icao) : '',
        nearestKm: nearest ? (Number(nearest.distNm) * 1.852) : null
    };
}

function vpApplySectorMetarGuardrail(cat, guardrail, mode = null) {
    if (!cat || !guardrail || !guardrail.floorMajor) return cat;
    const activeMode = vpNormalizeVfrModel(mode || vpVfrIndexState.vfrModel);
    const floorRank = vpInternalMajorRank(guardrail.floorMajor);
    const curMajor = vpCategoryMajor(cat);
    const curRank = vpInternalMajorRank(curMajor);
    if (!Number.isFinite(floorRank) || !Number.isFinite(curRank) || curRank >= floorRank) return cat;
    const boundedRank = Math.min(floorRank, Math.min(4, curRank + 1));
    if (boundedRank <= curRank) return cat;
    const rankToMajor = ['C', 'O', 'D', 'M', 'X'];
    const floorMajor = rankToMajor[Math.max(0, Math.min(4, boundedRank))] || guardrail.floorMajor;

    let next = { ...cat };
    if (activeMode === 'robust_sector') {
        const colors = { C: '#6aaeff', O: '#8ecb4b', D: '#e0c93b', M: '#e08a3b', X: '#d14a4a' };
        const code = vpRepresentativeCodeFromMajor(floorMajor);
        next = {
            ...next,
            key: `robust_${String(floorMajor || 'd').toLowerCase()}`,
            letter: floorMajor,
            code,
            displayCode: code,
            color: colors[floorMajor] || next.color,
            label: `VFR-Index ${floorMajor} (robust)`
        };
    } else if (activeMode === 'internal_sector') {
        const colors = { C: '#6aaeff', O: '#8ecb4b', D: '#e0c93b', M: '#e08a3b', X: '#d14a4a' };
        next = {
            ...next,
            key: `vfr_${String(floorMajor || 'd').toLowerCase()}`,
            letter: floorMajor,
            code: floorMajor,
            displayCode: floorMajor,
            color: colors[floorMajor] || next.color,
            label: `VFR-Index ${floorMajor} (intern)`
        };
    }
    const note = `METAR-Guardrail ${guardrail.floorMajor}${guardrail.nearestIcao ? ` (${guardrail.nearestIcao})` : ''}`;
    next.dataWarning = (next.dataWarning ? `${next.dataWarning} • ` : '') + note;
    return next;
}

function vpGetTimelineRecordForPoint(timelines, point) {
    if (!timelines || !timelines.byKey || !point) return null;
    const keys = vpBuildTimelineKeyCandidates(point.lat, point.lon);
    for (const k of keys) {
        if (timelines.byKey[k]) return timelines.byKey[k];
    }
    return null;
}

function vpBuildGaforSectorEntries(sectors, samplesByKey, timelines, nowRatio, modelMode = null, terrainRefsByPoint = null) {
    const out = [];
    const safeNowRatio = Number.isFinite(Number(nowRatio)) ? Number(nowRatio) : 0.5;
    const nowIdx = Math.max(0, Math.min(2, Math.round(safeNowRatio * 2)));
    const activeMode = vpNormalizeVfrModel(modelMode || vpVfrIndexState.vfrModel);
    sectors.forEach((sector) => {
        const samplePoints = vpGetSectorSamplePoints(sector, activeMode);
        if (!samplePoints.length) return;
        const metarGuardrail = vpBuildSectorMetarGuardrail(samplePoints, activeMode, Number(sector && sector.refFt));
        const perPoint = samplePoints.map((point) => {
            const pKey = vpPointKey(point.lat, point.lon);
            const sample = samplesByKey[pKey] || null;
            const metarHints = vpBuildMetarPointHints(point);
            let terrainPointFt = Number(sector.refFt);
            const terrainRef = terrainRefsByPoint && terrainRefsByPoint[pKey];
            if (terrainRef && Number.isFinite(Number(terrainRef.terrainPointFt))) {
                terrainPointFt = Number(terrainRef.terrainPointFt);
            }
            const baseParts = vpSampleToParts({
                ...(sample || {}),
                ...metarHints,
                sectorId: String(sector && sector.id || ''),
                countryCode: String(vpVfrIndexState && vpVfrIndexState.country || ''),
                sectorRefFt: Number(sector.refFt),
                terrainPointFt
            });
            let tl = vpGetTimelineRecordForPoint(timelines, point);
            if (!tl || !Array.isArray(tl.slots) || tl.slots.length !== 3) {
                const fb = vpBuildAmpelSlotFallback(vpVfrIndexState.ampelWindowMode, baseParts);
                tl = { slots: fb.slots };
            }
            const slots = (tl.slots || []).map((slot) => {
                const parts = {
                    ...baseParts,
                    ...(slot && slot.parts ? slot.parts : {}),
                    sectorId: String(sector && sector.id || ''),
                    countryCode: String(vpVfrIndexState && vpVfrIndexState.country || ''),
                    sectorRefFt: Number(sector.refFt),
                    terrainPointFt
                };
                const catRaw = vpClassifyVfrByModel(parts, activeMode);
                const cat = vpApplySectorMetarGuardrail(catRaw, metarGuardrail, activeMode);
                return { slot, parts, cat };
            });
            return { point, baseParts, slots };
        });
        const slotCount = Math.max(0, ...perPoint.map(p => Array.isArray(p.slots) ? p.slots.length : 0));
        const slots = [];
        for (let i = 0; i < slotCount; i++) {
            const candidates = [];
            perPoint.forEach((pp) => {
                const rec = pp && pp.slots && pp.slots[i];
                if (!rec || !rec.cat) return;
                candidates.push({ ...rec, point: pp.point });
            });
            const worstCat = vpPickWorstCategory(candidates.map(c => c.cat), activeMode);
            let worstRec = null;
            if (worstCat) {
                worstRec = candidates.find(c => c.cat === worstCat)
                    || candidates.sort((a, b) => vpCodeRank(b.cat && b.cat.code) - vpCodeRank(a.cat && a.cat.code))[0]
                    || null;
            }
            if (worstRec) {
                slots.push({
                    slot: worstRec.slot,
                    parts: worstRec.parts,
                    cat: worstRec.cat,
                    point: worstRec.point
                });
            }
        }
        let current = slots[nowIdx] && slots[nowIdx].cat ? slots[nowIdx].cat : null;
        if (!current) {
            current = vpPickWorstCategory(slots.map(s => s.cat).filter(Boolean), activeMode);
        }
        if (!current) {
            const fallbackBase = perPoint[0] && perPoint[0].baseParts ? perPoint[0].baseParts : vpSampleToParts({});
            current = vpClassifyVfrByModel(fallbackBase, activeMode);
        }
        current = vpApplySectorMetarGuardrail(current, metarGuardrail, activeMode);
        const currentRec = slots.find(s => s && s.cat === current) || null;
        const baseParts = currentRec && currentRec.parts
            ? currentRec.parts
            : (perPoint[0] && perPoint[0].baseParts ? perPoint[0].baseParts : vpSampleToParts({}));
        out.push({
            sector,
            baseParts,
            currentCat: current,
            samplePoints,
            timeline: {
                slots: slots.map(({ slot, parts }) => ({
                    ...(slot || {}),
                    parts
                }))
            }
        });
    });
    return out;
}

function vpGaforCacheSet(cache, key, value, maxSize = VP_GAFOR_REF_CACHE_MAX) {
    cache.set(key, value);
    if (cache.size > maxSize) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
    }
}

function vpWrapLon(lon) {
    let out = Number(lon);
    if (!Number.isFinite(out)) out = 0;
    while (out < -180) out += 360;
    while (out >= 180) out -= 360;
    return out;
}

function vpClampMercatorLat(lat) {
    const v = Number(lat);
    if (!Number.isFinite(v)) return 0;
    return Math.max(-85.05112878, Math.min(85.05112878, v));
}

function vpWorldXFromLon(lon, z) {
    const worldPx = (1 << z) * 256;
    return ((vpWrapLon(lon) + 180) / 360) * worldPx;
}

function vpWorldYFromLat(lat, z) {
    const clamped = vpClampMercatorLat(lat);
    const rad = clamped * (Math.PI / 180);
    const sin = Math.sin(rad);
    const worldPx = (1 << z) * 256;
    const merc = Math.log((1 + sin) / Math.max(1e-12, 1 - sin));
    return (0.5 - (merc / (4 * Math.PI))) * worldPx;
}

function vpTerrariumFtAtPixel(imageData, px, py) {
    const src = imageData && imageData.data;
    if (!src) return null;
    const x = Math.max(0, Math.min(255, Math.floor(px)));
    const y = Math.max(0, Math.min(255, Math.floor(py)));
    const idx = (y * 256 + x) * 4;
    const r = src[idx];
    const g = src[idx + 1];
    const b = src[idx + 2];
    if (![r, g, b].every(Number.isFinite)) return null;
    const elevM = (r * 256 + g + b / 256) - 32768;
    return Math.max(0, elevM * 3.28084);
}

async function vpComputeSectorTerrainReferenceFt(lat, lon, latStep, lonStep, z = VP_GAFOR_REF_TERRAIN_Z) {
    const cacheKey = `${Number(lat).toFixed(4)}|${Number(lon).toFixed(4)}|${Number(latStep).toFixed(4)}|${Number(lonStep).toFixed(4)}|${z}`;
    const cached = vpGaforSectorRefCache.get(cacheKey);
    if (cached) return cached;

    const promise = (async () => {
        const halfLat = Math.max(0.12, Number(latStep || 0.4) * 0.48);
        const halfLon = Math.max(0.12, Number(lonStep || 0.4) * 0.48);
        const south = Math.max(-85.0, Number(lat) - halfLat);
        const north = Math.min(85.0, Number(lat) + halfLat);
        const west = vpWrapLon(Number(lon) - halfLon);
        const east = vpWrapLon(Number(lon) + halfLon);

        const westX = vpWorldXFromLon(west, z);
        const eastX = vpWorldXFromLon(east, z);
        const northY = vpWorldYFromLat(north, z);
        const southY = vpWorldYFromLat(south, z);
        const worldPx = (1 << z) * 256;
        const xSegments = (eastX >= westX)
            ? [{ minX: westX, maxX: eastX }]
            : [{ minX: westX, maxX: worldPx - 1e-6 }, { minX: 0, maxX: eastX }];
        const minY = Math.max(0, Math.min(northY, southY));
        const maxY = Math.min(worldPx - 1e-6, Math.max(northY, southY));
        const spanX = xSegments.reduce((sum, seg) => sum + Math.max(0, (seg.maxX - seg.minX)), 0);
        const spanY = Math.max(1, maxY - minY);
        const totalPixels = Math.max(1, spanX * spanY);
        const stride = Math.max(1, Math.ceil(Math.sqrt(totalPixels / VP_GAFOR_REF_MAX_SAMPLES)));

        let maxFt = null;
        const tileCache = new Map();
        const readTile = async (tileX, tileY) => {
            const n = 1 << z;
            if (tileY < 0 || tileY >= n) return null;
            const xNorm = ((tileX % n) + n) % n;
            const k = `${xNorm}|${tileY}`;
            if (tileCache.has(k)) return tileCache.get(k);
            const img = await terrainAvoidLoadTileImageData(z, xNorm, tileY).catch(() => null);
            tileCache.set(k, img);
            return img;
        };

        for (const seg of xSegments) {
            const tMinX = Math.floor(seg.minX / 256);
            const tMaxX = Math.floor((seg.maxX - 1e-6) / 256);
            const tMinY = Math.floor(minY / 256);
            const tMaxY = Math.floor((maxY - 1e-6) / 256);
            for (let ty = tMinY; ty <= tMaxY; ty++) {
                const rowStartY = Math.max(0, Math.floor(ty === tMinY ? (minY - ty * 256) : 0));
                const rowEndY = Math.min(255, Math.floor(ty === tMaxY ? (maxY - ty * 256) : 255));
                for (let tx = tMinX; tx <= tMaxX; tx++) {
                    const colStartX = Math.max(0, Math.floor(tx === tMinX ? (seg.minX - tx * 256) : 0));
                    const colEndX = Math.min(255, Math.floor(tx === tMaxX ? (seg.maxX - tx * 256) : 255));
                    const img = await readTile(tx, ty);
                    if (!img) continue;
                    for (let py = rowStartY; py <= rowEndY; py += stride) {
                        for (let px = colStartX; px <= colEndX; px += stride) {
                            const ft = vpTerrariumFtAtPixel(img, px, py);
                            if (!Number.isFinite(ft)) continue;
                            if (!Number.isFinite(maxFt) || ft > maxFt) maxFt = ft;
                        }
                    }
                }
            }
        }

        const centerTileX = Math.floor(vpWorldXFromLon(lon, z) / 256);
        const centerTileY = Math.floor(vpWorldYFromLat(lat, z) / 256);
        const centerImg = await readTile(centerTileX, centerTileY);
        let terrainFtAtPoint = null;
        if (centerImg) {
            const centerPx = Math.floor(vpWorldXFromLon(lon, z) - (centerTileX * 256));
            const centerPy = Math.floor(vpWorldYFromLat(lat, z) - (centerTileY * 256));
            terrainFtAtPoint = vpTerrariumFtAtPixel(centerImg, centerPx, centerPy);
        }

        return {
            sectorRefFt: Number.isFinite(maxFt) ? Math.max(0, Math.round(maxFt)) : null,
            terrainPointFt: Number.isFinite(terrainFtAtPoint) ? Math.max(0, Math.round(terrainFtAtPoint)) : null
        };
    })();

    vpGaforCacheSet(vpGaforSectorRefCache, cacheKey, promise);
    try {
        const resolved = await promise;
        vpGaforCacheSet(vpGaforSectorRefCache, cacheKey, resolved);
        return resolved;
    } catch (e) {
        vpGaforSectorRefCache.delete(cacheKey);
        throw e;
    }
}

async function vpRunLimited(items, limit, worker) {
    const list = Array.isArray(items) ? items : [];
    const max = Math.max(1, Math.min(Number(limit) || 1, list.length || 1));
    let cursor = 0;
    const runners = [];
    for (let i = 0; i < max; i++) {
        runners.push((async () => {
            while (cursor < list.length) {
                const idx = cursor++;
                await worker(list[idx], idx);
            }
        })());
    }
    await Promise.all(runners);
}

async function vpBuildSectorReferenceMap(points, latStep, lonStep, options = {}) {
    const out = Object.create(null);
    if (!Array.isArray(points) || points.length === 0) return out;
    const signal = options && options.signal;
    const maxConcurrency = Math.max(1, Math.min(Number(options && options.maxConcurrency) || 4, 6));
    await vpRunLimited(points, maxConcurrency, async (p) => {
        if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
        if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) return;
        const ref = await vpComputeSectorTerrainReferenceFt(p.lat, p.lon, latStep, lonStep).catch(() => null);
        if (!ref) return;
        const keys = vpBuildTimelineKeyCandidates(p.lat, p.lon);
        keys.forEach(k => { out[k] = ref; });
    });
    return out;
}

function vpComputeVfrIndexScore(sample) {
    if (!sample) return 0;
    return vpComputeVfrIndexScoreFromParts({
        cloudLow: sample.cloudLowPct,
        cloudMid: sample.cloudMidPct,
        precipitation: sample.precipitationMm,
        rain: sample.rainMm,
        snow: sample.snowfallCm,
        wind: sample.wspd,
        visibility: sample.visibilityM,
        weatherCode: sample.weatherCode
    });
}















function vpMajorFromSeverity(level) {
    const n = Math.max(0, Math.min(4, Math.round(Number(level) || 0)));
    const arr = ['C', 'O', 'D', 'M', 'X'];
    return arr[n] || 'D';
}

function vpSectorRefTuneFactor(refFt) {
    const ref = Number(refFt);
    if (!Number.isFinite(ref)) return 0;
    const norm = (ref - 800) / 2400;
    return Math.max(0, Math.min(1, norm));
}

function vpSectorRegionalRefFactor(refFt) {
    const ref = Number(refFt);
    let f = vpSectorRefTuneFactor(refFt);
    if (Number.isFinite(ref)) {
        if (ref <= 900) f += 0.22;          // Flachland etwas strenger kalibrieren.
        else if (ref <= 1400) f += 0.10;    // leichtes Huegelland moderat strenger.
        else if (ref >= 2800) f -= 0.10;    // hohe Berglagen nicht ueberziehen.
        else if (ref >= 2200) f -= 0.05;
    }
    return Math.max(0, Math.min(1, f));
}



function vpClassifyRobustSector(parts = {}) {
    const base = vpClassifyGaforLike(parts);
    const labels = {
        C: { key: 'robust_c', label: 'VFR-Index C (robust)', color: '#6aaeff', letter: 'C' },
        O: { key: 'robust_o', label: 'VFR-Index O (robust)', color: '#8ecb4b', letter: 'O' },
        D: { key: 'robust_d', label: 'VFR-Index D (robust)', color: '#e0c93b', letter: 'D' },
        M: { key: 'robust_m', label: 'VFR-Index M (robust)', color: '#e08a3b', letter: 'M' },
        X: { key: 'robust_x', label: 'VFR-Index X (robust)', color: '#d14a4a', letter: 'X' },
        '?': { key: 'robust_unknown', label: 'VFR-Index unklar (robust)', color: '#9aa3ad', letter: '?', code: '?' }
    };

    const baseMajor = vpMajorFromGaforCode(base && (base.code || base.displayCode || base.letter));
    if (baseMajor === '?') {
        return {
            ...base,
            mode: 'robust_sector',
            key: labels['?'].key,
            label: labels['?'].label,
            color: labels['?'].color,
            letter: '?',
            code: '?',
            displayCode: '?',
            score: Number.isFinite(Number(base.score)) ? Number(base.score) : null,
            dataQuality: base && base.dataQuality ? base.dataQuality : 'unknown'
        };
    }

    const wxCandidates = [Number(parts.weatherCode), Number(parts.mosmixWeatherCode)].filter(Number.isFinite);
    const wxWorst = wxCandidates.length ? Math.max(...wxCandidates) : null;
    const precipOm = Number(parts.precipitation || parts.rain || 0);
    const precipMx = Number(parts.mosmixPrecipitationMm || 0);
    const precipMax = Math.max(0, Number.isFinite(precipOm) ? precipOm : 0, Number.isFinite(precipMx) ? precipMx : 0);
    const visKm = Number(base && base.visKm);
    const n05 = Number(parts.mosmixN05Pct);
    const lowCloud = Number(parts.mosmixLowCloudPct);
    const lowCloudFallback = Number(parts.cloudLow || 0);
    const lowCover = Number.isFinite(lowCloud) ? lowCloud : lowCloudFallback;
    const refFactor = vpSectorRegionalRefFactor(vpAdjustedSectorRefFt(parts));
    const metarFlightCat = String(parts.metarFlightCat || '').trim().toUpperCase();
    const metarByCat = vpInternalMajorFromMetarFlightCat(metarFlightCat);
    const metarVisibilityM = Number(parts.metarVisibilityM);
    const metarByVis = (Number.isFinite(metarVisibilityM) && metarVisibilityM > 0)
        ? vpInternalMajorFromVisKm(metarVisibilityM / 1000)
        : null;
    const metarByCeiling = vpInternalMajorFromCeilingFt(parts.metarCeilingFtAgl);
    const metarMajor = vpWorstInternalMajor([metarByCat, metarByVis, metarByCeiling]);
    const metarDistKm = Number(parts.metarDistKm);
    const mosmixSignalsMissing = (
        !Number.isFinite(Number(parts.mosmixVisibilityM))
        && !Number.isFinite(Number(parts.mosmixN05Pct))
        && !Number.isFinite(Number(parts.mosmixWeatherCode))
        && !Number.isFinite(Number(parts.mosmixPrecipitationMm))
    );

    let downgrade = 0;
    const reasons = [];
    const pushReason = (txt) => { if (txt && reasons.length < 3) reasons.push(txt); };

    if (wxCandidates.some(c => c === 95 || c === 96 || c === 99)) {
        downgrade = Math.max(downgrade, 2);
        pushReason('Gewitter-Hinweis');
    } else if (wxCandidates.some(c => [82, 86, 67, 65, 75].includes(c))) {
        downgrade = Math.max(downgrade, 2);
        pushReason('starker Schauer/Niederschlag');
    } else if (wxCandidates.some(c => [80, 81, 61, 63, 71, 73, 51, 53, 55, 56, 57, 66].includes(c))) {
        downgrade = Math.max(downgrade, 1);
        pushReason('Schauer-/Niederschlags-Signal');
    } else if (Number.isFinite(wxWorst) && wxWorst >= 45 && wxWorst <= 48) {
        downgrade = Math.max(downgrade, 1);
        pushReason('Nebel-Signal');
    }

    if (precipMax >= 1.8) {
        downgrade = Math.max(downgrade, 2);
        pushReason(`Niederschlag ${precipMax.toFixed(1)} mm`);
    } else if (precipMax >= 0.3) {
        downgrade = Math.max(downgrade, 1);
        pushReason(`Niederschlag ${precipMax.toFixed(1)} mm`);
    }

    const n05Threshold = Math.max(50, 62.5 - (refFactor * 8));
    if (Number.isFinite(n05) && n05 >= n05Threshold) {
        downgrade = Math.max(downgrade, 1);
        pushReason(`N05 ${Math.round(n05)}%`);
    }
    if (Number.isFinite(lowCover) && lowCover >= 92 && Number.isFinite(visKm) && visKm <= 8) {
        downgrade = Math.max(downgrade, 2);
        pushReason('tiefe Bewoelkung + eingeschraenkte Sicht');
    }

    // Referenzhoehe nur als sanfter Abstimmfaktor: max +1 Klasse.
    if (refFactor >= 0.45 && ['C', 'O'].includes(baseMajor)) {
        const hasModerateSignal = (
            (Number.isFinite(precipMax) && precipMax >= 0.2)
            || (Number.isFinite(n05) && n05 >= n05Threshold)
            || wxCandidates.some(c => [80, 81, 61, 63, 71, 73, 51, 53, 55, 56, 57, 66].includes(c))
        );
        if (hasModerateSignal) {
            downgrade = Math.max(downgrade, 1);
            pushReason(`Ref-Faktor ${Math.round(refFactor * 100)}%`);
        }
    }

    let forcedMajor = null;
    if (Number.isFinite(visKm)) {
        if (visKm < 2.0) forcedMajor = 'X';
        else if (visKm < (4.5 + (0.4 * refFactor))) forcedMajor = 'M';
        else if (visKm < (6.5 + (0.6 * refFactor))) forcedMajor = 'D';
    }
    // X-Risk Gate: Wenn MOSMIX fuer den Punkt fehlt, METAR in der Naehe aber klar
    // schlechter ist, nicht auf C/O stehen bleiben.
    if (mosmixSignalsMissing && metarMajor && Number.isFinite(metarDistKm)) {
        const mRank = vpInternalMajorRank(metarMajor);
        if (metarDistKm <= 20 && mRank >= vpInternalMajorRank('X')) {
            downgrade = Math.max(downgrade, 2);
            forcedMajor = vpWorstInternalMajor([forcedMajor, 'M']) || 'M';
            pushReason(`X-Risk METAR ${Math.round(metarDistKm)}km`);
        } else if (metarDistKm <= 25 && mRank >= vpInternalMajorRank('M')) {
            downgrade = Math.max(downgrade, 1);
            forcedMajor = vpWorstInternalMajor([forcedMajor, 'M']) || 'M';
            pushReason(`METAR-Risk ${Math.round(metarDistKm)}km`);
        } else if (metarDistKm <= 35 && mRank >= vpInternalMajorRank('D')) {
            downgrade = Math.max(downgrade, 1);
            pushReason(`METAR-Hinweis ${Math.round(metarDistKm)}km`);
        }
    }

    const baseSeverity = vpMajorSeverity(baseMajor);
    const downgradedSeverity = Math.min(4, baseSeverity + downgrade);
    let finalSeverity = downgradedSeverity;
    if (forcedMajor) finalSeverity = Math.max(finalSeverity, vpMajorSeverity(forcedMajor));
    const hasHarshWxSignal = wxCandidates.some(c => [95, 96, 99, 65, 67, 75, 82, 86].includes(c)) || precipMax >= 1.8;

    // D -> M nur bei belastbaren M-Signalen. Bei guter Sicht und schwachen Signalen
    // bleibt die Klasse auf D, um M-Ueberhaeufigkeit zu vermeiden.
    const weakMContext = (
        baseSeverity <= 2
        && finalSeverity >= 3
        && Number.isFinite(visKm) && visKm >= 8
        && downgrade <= 1
        && !hasHarshWxSignal
        && precipMax < 0.8
        && (!Number.isFinite(n05) || n05 < 55)
        && (!Number.isFinite(lowCover) || lowCover < 85)
        && forcedMajor !== 'M'
    );
    if (weakMContext) {
        finalSeverity = 2;
        pushReason('M auf D begrenzt (schwaches M-Signal)');
    }

    // Wenn ein naher METAR klar VFR meldet, vermeiden wir ein schwaches M-Overtriggern.
    // Das greift bewusst nur ohne starke Risiko-Signale.
    const metarSupportsVfr = (
        metarMajor
        && vpInternalMajorRank(metarMajor) <= vpInternalMajorRank('O')
        && Number.isFinite(metarDistKm)
        && metarDistKm <= 30
    );
    const weakMWithGoodMetar = (
        finalSeverity >= 3
        && finalSeverity < 4
        && Number.isFinite(visKm) && visKm >= 7
        && precipMax < 0.3
        && !hasHarshWxSignal
        && (!Number.isFinite(n05) || n05 < 70)
        && (!Number.isFinite(lowCover) || lowCover < 92)
    );
    if (metarSupportsVfr && weakMWithGoodMetar) {
        finalSeverity = 2;
        pushReason(`METAR-VFR stabilisiert (${Math.round(metarDistKm)}km)`);
    }

    if (finalSeverity >= 4 && Number.isFinite(visKm) && visKm >= 4.5 && !hasHarshWxSignal) {
        finalSeverity = 3;
        pushReason('X auf M begrenzt (kein starkes X-Signal)');
    }
    const finalMajor = vpMajorFromSeverity(finalSeverity);
    const strongMSignal = (
        hasHarshWxSignal
        || precipMax >= 0.8
        || (Number.isFinite(n05) && n05 >= 70)
        || (Number.isFinite(lowCover) && lowCover >= 90 && Number.isFinite(visKm) && visKm <= 6)
        || (Number.isFinite(visKm) && visKm < 4.5)
        || (forcedMajor === 'M' && Number.isFinite(visKm) && visKm < 5.5)
    );
    const finalCode = (finalMajor === 'M')
        ? (strongMSignal ? 'M5' : 'M2')
        : vpRepresentativeCodeFromMajor(finalMajor);
    const style = labels[finalMajor] || labels.D;

    return {
        ...base,
        ...style,
        code: finalCode,
        displayCode: finalCode,
        score: Math.max(0, 100 - (finalSeverity * 25)),
        mode: 'robust_sector',
        dataQuality: base && base.dataQuality ? base.dataQuality : 'valid',
        dataWarning: reasons.length
            ? `${String(base && base.dataWarning || '').trim()}${base && base.dataWarning ? ' • ' : ''}${reasons.join(' • ')}`
            : (base && base.dataWarning ? base.dataWarning : '')
    };
}

function vpClassifyVfrByModel(parts = {}, mode = null) {
    const activeMode = vpNormalizeVfrModel(mode || vpVfrIndexState.vfrModel);
    if (activeMode === 'gafor_like' || activeMode === 'gafor_sector') return vpClassifyGaforLike(parts);
    if (activeMode === 'robust_sector') return vpClassifyRobustSector(parts);
    if (activeMode === 'internal_sector') return vpClassifyInternalVfr(parts);
    return vpClassifyInternalVfr(parts);
}


function vpEnsureVfrLayer() {
    if (!map) return null;
    if (!vpVfrIndexLayer) vpVfrIndexLayer = L.layerGroup();
    return vpVfrIndexLayer;
}

function vpClearVfrLayer() {
    if (!map || !vpVfrIndexLayer) return;
    vpVfrIndexLayer.clearLayers();
    if (map.hasLayer(vpVfrIndexLayer)) map.removeLayer(vpVfrIndexLayer);
}

function vpFormatVfrRemaining(ms) {
    const left = Math.max(0, Number(ms || 0));
    const min = Math.ceil(left / 60000);
    return `${min}m`;
}

function vpPickNearestTimeIndex(unixTimes, targetSec) {
    if (!Array.isArray(unixTimes) || unixTimes.length === 0) return 0;
    let best = 0;
    let diff = Infinity;
    for (let i = 0; i < unixTimes.length; i++) {
        const t = Number(unixTimes[i]);
        if (!Number.isFinite(t)) continue;
        const d = Math.abs(t - targetSec);
        if (d < diff) {
            diff = d;
            best = i;
        }
    }
    return best;
}

function vpFormatHm(ts) {
    try {
        return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (_) {
        return '--:--';
    }
}

function vpPointKey(lat, lon) {
    return `${Number(lat).toFixed(4)}|${Number(lon).toFixed(4)}`;
}

function vpRoundToStep(value, step) {
    const s = Number(step);
    if (!Number.isFinite(s) || s <= 0) return Number(value || 0);
    return Math.round((Number(value || 0) / s)) * s;
}

function vpBuildTimelineKeyCandidates(lat, lon) {
    const out = [];
    const push = (a, b) => out.push(vpPointKey(a, b));
    push(lat, lon);
    push(Number(lat).toFixed(3), Number(lon).toFixed(3));
    // Open-Meteo sample cache quantisiert auf 0.05° (siehe profile.js),
    // deshalb bieten wir zusätzlich den 0.05-Grid-Key an.
    push(vpRoundToStep(lat, 0.05), vpRoundToStep(lon, 0.05));
    return Array.from(new Set(out));
}

function vpMosmixTargetsFromTimeline(timelines) {
    const nowSec = Math.round(Date.now() / 1000);
    const targets = [nowSec];
    if (timelines && Array.isArray(timelines.slotsMeta)) {
        timelines.slotsMeta.forEach(s => {
            const t = Number(s && s.targetSec);
            if (Number.isFinite(t)) targets.push(Math.round(t));
        });
    }
    return Array.from(new Set(targets)).slice(0, 4);
}

async function vpFetchMosmixGridForecast(points, timelines, countryCode) {
    const cc = String(countryCode || '').toUpperCase();
    if (!VP_MOSMIX_ACTIVE_COUNTRIES.has(cc)) return null;
    if (!Array.isArray(points) || points.length === 0) return null;
    const targets = vpMosmixTargetsFromTimeline(timelines);
    const cleanPoints = points
        .map(p => ({ lat: Number(p && p.lat), lon: Number(p && p.lon) }))
        .filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lon));
    if (!cleanPoints.length) return null;

    async function fetchBatch(batchPoints, attempt = 0) {
        const res = await fetch(VP_MOSMIX_PROXY_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: JSON.stringify({ points: batchPoints, targets })
        });
        if (!res.ok) {
            if (attempt < 1 && (res.status === 429 || res.status >= 500)) {
                await new Promise(r => setTimeout(r, 220 + (attempt * 260)));
                return fetchBatch(batchPoints, attempt + 1);
            }
            throw new Error(`MOSMIX HTTP ${res.status}`);
        }
        const data = await res.json();
        if (!data || data.ok !== true || !Array.isArray(data.points)) {
            if (attempt < 1) {
                await new Promise(r => setTimeout(r, 220 + (attempt * 260)));
                return fetchBatch(batchPoints, attempt + 1);
            }
            return null;
        }
        return data;
    }

    const batchSize = 28;
    const datasets = [];
    for (let i = 0; i < cleanPoints.length; i += batchSize) {
        const batch = cleanPoints.slice(i, i + batchSize);
        try {
            const data = await fetchBatch(batch, 0);
            if (data) datasets.push(data);
        } catch (e) {
            console.warn('[VFR-Index] MOSMIX-Batch fehlgeschlagen:', e);
        }
    }
    if (!datasets.length) return null;

    const byKey = Object.create(null);
    let attr = '';
    datasets.forEach((data) => {
        if (!attr && data && data.attribution) attr = String(data.attribution);
        (Array.isArray(data && data.points) ? data.points : []).forEach((item) => {
            if (!item || item.ok !== true || !Number.isFinite(Number(item.lat)) || !Number.isFinite(Number(item.lon))) return;
            const current = item.current && typeof item.current === 'object' ? item.current : null;
            const station = item.station && typeof item.station === 'object' ? item.station : null;
            const rec = {
                station,
                current,
                targets: Array.isArray(item.targets) ? item.targets : []
            };
            vpBuildTimelineKeyCandidates(item.lat, item.lon).forEach(k => { byKey[k] = rec; });
        });
    });
    return {
        byKey,
        attribution: attr || 'Datenbasis: Deutscher Wetterdienst (DWD), MOSMIX_L; eigene Verarbeitung'
    };
}

function vpMosmixPartsFromValue(value, rec) {
    if (!value || typeof value !== 'object') return {};
    return {
        mosmixVisibilityM: Number(value.visibilityM),
        mosmixN05Pct: Number(value.n05Pct),
        mosmixLowCloudPct: Number(value.lowCloudPct),
        mosmixMidCloudPct: Number(value.midCloudPct),
        mosmixTotalCloudPct: Number(value.totalCloudPct),
        mosmixPrecipitationMm: Number(value.precipitationMm),
        mosmixWeatherCode: Number(value.weatherCode),
        mosmixStation: rec && rec.station ? String(rec.station.icao || rec.station.id || rec.station.name || '') : '',
        mosmixStationDistKm: rec && rec.station ? Number(rec.station.distKm) : null,
        mosmixTime: Number(value.time)
    };
}

function vpNearestMosmixTarget(rec, targetSec) {
    if (!rec || !Array.isArray(rec.targets) || rec.targets.length === 0) return rec && rec.current;
    const target = Number(targetSec);
    if (!Number.isFinite(target)) return rec.current || rec.targets[0];
    let best = rec.targets[0];
    let bestDiff = Infinity;
    rec.targets.forEach(item => {
        const t = Number(item && (item.target || item.time));
        if (!Number.isFinite(t)) return;
        const d = Math.abs(t - target);
        if (d < bestDiff) {
            best = item;
            bestDiff = d;
        }
    });
    return best || rec.current || null;
}

function vpMergeMosmixIntoSamples(samples, mosmix) {
    if (!mosmix || !mosmix.byKey || !Array.isArray(samples)) return samples;
    return samples.map(sample => {
        if (!sample || !Number.isFinite(Number(sample.lat)) || !Number.isFinite(Number(sample.lon))) return sample;
        let rec = null;
        const keys = vpBuildTimelineKeyCandidates(sample.lat, sample.lon);
        for (const k of keys) {
            if (mosmix.byKey[k]) { rec = mosmix.byKey[k]; break; }
        }
        if (!rec) return sample;
        return {
            ...sample,
            ...vpMosmixPartsFromValue(rec.current, rec)
        };
    });
}

function vpBuildSamplesFromMosmix(points, mosmix) {
    if (!mosmix || !mosmix.byKey || !Array.isArray(points)) return [];
    const out = [];
    points.forEach(p => {
        const lat = Number(p && p.lat);
        const lon = Number(p && p.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
        let rec = null;
        const keys = vpBuildTimelineKeyCandidates(lat, lon);
        for (const k of keys) {
            if (mosmix.byKey[k]) {
                rec = mosmix.byKey[k];
                break;
            }
        }
        const current = rec && rec.current;
        if (!current) return;
        const parts = vpMosmixPartsFromValue(current, rec);
        out.push({
            lat,
            lon,
            cloudLowPct: Number(current.lowCloudPct),
            cloudMidPct: Number(current.midCloudPct),
            cloudTotalPct: Number(current.totalCloudPct),
            precipitationMm: Number(current.precipitationMm),
            visibilityM: Number(current.visibilityM),
            weatherCode: Number(current.weatherCode),
            ...parts,
            source: 'mosmix'
        });
    });
    return out;
}

function vpMergeMosmixIntoTimelines(timelines, mosmix) {
    if (!timelines || !timelines.byKey || !mosmix || !mosmix.byKey) return;
    Object.keys(timelines.byKey).forEach(key => {
        const rec = mosmix.byKey[key];
        const tl = timelines.byKey[key];
        if (!rec || !tl || !Array.isArray(tl.slots)) return;
        tl.slots.forEach((slot, idx) => {
            if (!slot || !slot.parts) return;
            const meta = Array.isArray(timelines.slotsMeta) ? timelines.slotsMeta[idx] : null;
            const targetSec = Number(meta && meta.targetSec);
            Object.assign(slot.parts, vpMosmixPartsFromValue(vpNearestMosmixTarget(rec, targetSec), rec));
        });
    });
}

function vpNormalizeVfrAmpelWindowMode(value) {
    const v = String(value || '').trim().toLowerCase();
    if (v === 'utc6') return 'utc6';
    return 'sun';
}

function vpGetVfrAmpelWindowModeLabel(mode) {
    const m = vpNormalizeVfrAmpelWindowMode(mode);
    if (m === 'utc6') return 'UTC 6h-Block';
    return 'SR/SS';
}

function vpGetNextVfrAmpelWindowMode(mode) {
    return vpNormalizeVfrAmpelWindowMode(mode) === 'utc6' ? 'sun' : 'utc6';
}

function vpFormatHmUtc(ts) {
    try {
        return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
    } catch (_) {
        return '--:--';
    }
}

function vpBuildUtc6AmpelPlan(nowMs = Date.now()) {
    const now = new Date(nowMs);
    const y = now.getUTCFullYear();
    const mon = now.getUTCMonth();
    const d = now.getUTCDate();
    const hour = now.getUTCHours();
    const blockStartHour = Math.floor(hour / 6) * 6;
    const blockStartMs = Date.UTC(y, mon, d, blockStartHour, 0, 0, 0);
    const blockEndMs = blockStartMs + (6 * 3600 * 1000);
    const slots = [];
    for (let i = 0; i < 3; i++) {
        const sMs = blockStartMs + (i * 2 * 3600 * 1000);
        const eMs = sMs + (2 * 3600 * 1000);
        slots.push({
            key: `utc6_${i}`,
            label: `${String((blockStartHour + i * 2) % 24).padStart(2, '0')}-${String((blockStartHour + i * 2 + 2) % 24).padStart(2, '0')}Z`,
            targetMs: sMs + (3600 * 1000),
            timeLabel: `${vpFormatHmUtc(sMs)}-${vpFormatHmUtc(eMs)}Z`
        });
    }
    const nowRatio = Math.max(0, Math.min(1, (nowMs - blockStartMs) / Math.max(1, blockEndMs - blockStartMs)));
    return {
        mode: 'utc6',
        slots,
        nowRatio,
        blockStartMs,
        blockEndMs,
        queryTimezone: 'GMT',
        queryPastHours: 6,
        queryForecastHours: 6
    };
}

function vpBuildSunAmpelPlan(srMs, ssMs, nowMs = Date.now()) {
    const dayMs = Math.max(2 * 3600 * 1000, ssMs - srMs);
    const slots = [
        { key: 'morning', label: 'Morgen', targetMs: srMs + dayMs * 0.2 },
        { key: 'noon', label: 'Mittag', targetMs: srMs + dayMs * 0.5 },
        { key: 'evening', label: 'Abend', targetMs: srMs + dayMs * 0.8 }
    ].map(s => ({ ...s, timeLabel: vpFormatHm(s.targetMs) }));
    const minTargetMs = Math.min(...slots.map(s => Number(s.targetMs)));
    const maxTargetMs = Math.max(...slots.map(s => Number(s.targetMs)));
    // Plus 1h Puffer, damit der naechste Stundenstempel sicher im Datensatz liegt.
    const dynPastHours = Math.max(0, Math.min(36, Math.ceil((nowMs - minTargetMs) / (3600 * 1000)) + 1));
    const dynForecastHours = Math.max(0, Math.min(36, Math.ceil((maxTargetMs - nowMs) / (3600 * 1000)) + 1));
    const nowRatio = Math.max(0, Math.min(1, (nowMs - srMs) / Math.max(1, (ssMs - srMs))));
    return {
        mode: 'sun',
        slots,
        nowRatio,
        queryTimezone: 'auto',
        queryPastHours: dynPastHours,
        queryForecastHours: dynForecastHours,
        sunriseMs: srMs,
        sunsetMs: ssMs
    };
}

function vpBuildAmpelSlotFallback(mode, parts = {}) {
    const activeMode = vpNormalizeVfrAmpelWindowMode(mode || vpVfrIndexState.ampelWindowMode);
    if (activeMode === 'utc6') {
        const plan = vpBuildUtc6AmpelPlan(Date.now());
        return {
            slots: plan.slots.map(s => ({ label: s.label, parts, timeLabel: s.timeLabel })),
            nowRatio: plan.nowRatio
        };
    }
    return {
        slots: [
            { label: 'Morgen', parts, timeLabel: '--:--' },
            { label: 'Mittag', parts, timeLabel: '--:--' },
            { label: 'Abend', parts, timeLabel: '--:--' }
        ],
        nowRatio: 0.5
    };
}

function vpRefreshTimelineClockInPlace(timeline) {
    if (!timeline || typeof timeline !== 'object') return { blockChanged: false };
    const mode = vpNormalizeVfrAmpelWindowMode(timeline.ampelMode || vpVfrIndexState.ampelWindowMode);
    if (mode === 'utc6') {
        const plan = vpBuildUtc6AmpelPlan(Date.now());
        const oldStart = Number(timeline.blockStartMs);
        timeline.nowRatio = plan.nowRatio;
        const changed = Number.isFinite(oldStart) && oldStart !== plan.blockStartMs;
        return { blockChanged: changed };
    }
    const sr = Number(timeline.sunriseMs);
    const ss = Number(timeline.sunsetMs);
    if (Number.isFinite(sr) && Number.isFinite(ss) && ss > sr) {
        const now = Date.now();
        timeline.nowRatio = Math.max(0, Math.min(1, (now - sr) / Math.max(1, ss - sr)));
    }
    return { blockChanged: false };
}

function vpBuildSectorAmpelHtml(sectorTl, nowRatio, currentCat = null) {
    if (!sectorTl || !Array.isArray(sectorTl.slots) || sectorTl.slots.length !== 3) return '';
    const slots = sectorTl.slots;
    const nowNorm = Math.max(0, Math.min(1, Number(nowRatio || 0)));
    const pointerLeft = 10 + (nowNorm * 80);
    const pointerIdx = Math.max(0, Math.min(2, Math.round(nowNorm * 2)));
    const mk = (s, fallback, forcedCat = null) => {
        const cat = vpClassifyVfrByModel((s && s.parts) || {}, vpVfrIndexState.vfrModel);
        const viewCat = forcedCat || cat;
        const letter = String((viewCat && (viewCat.displayCode || viewCat.code || viewCat.letter)) || fallback || '?').slice(0, 2);
        const color = (viewCat && viewCat.color) || '#9a9a9a';
        const uncertain = viewCat && viewCat.dataQuality && viewCat.dataQuality !== 'valid';
        const modelLabel = _vpVfrModelLabelText(vpVfrIndexState.vfrModel);
        const score = Number(viewCat && viewCat.score);
        const scoreTxt = Number.isFinite(score) ? ` • Score ${Math.round(score)}` : '';
        const warnTxt = (viewCat && viewCat.dataWarning) ? ` • ${_vpVfrWarningText(viewCat.dataWarning)}` : '';
        const title = `${(s && s.label) || ''} ${(s && s.timeLabel) || ''} • ${_vpVfrCatLabelText(viewCat && viewCat.label)}${scoreTxt} • ${modelLabel}${warnTxt}`;
        const bg = uncertain ? 'rgba(238,242,247,0.82)' : color;
        const borderStyle = uncertain ? 'dashed' : 'solid';
        return `<div title="${escapePopupText(title)}" style="width:22px; height:14px; border:1px ${borderStyle} ${color}; border-radius:3px; background:${bg}; color:#111; display:flex; align-items:center; justify-content:center; font-size:9px; font-weight:700; line-height:1;">${escapePopupText(letter)}</div>`;
    };
    const forced = [null, null, null];
    if (currentCat && typeof currentCat === 'object') {
        const slotNowCat = vpClassifyVfrByModel((slots[pointerIdx] && slots[pointerIdx].parts) || {}, vpVfrIndexState.vfrModel);
        const curCode = String(currentCat.displayCode || currentCat.code || currentCat.letter || '').slice(0, 2);
        const slotCode = String((slotNowCat && (slotNowCat.displayCode || slotNowCat.code || slotNowCat.letter)) || '').slice(0, 2);
        if (curCode && slotCode && curCode !== slotCode) forced[pointerIdx] = currentCat;
    }
    return `<div style="pointer-events:none; width:84px; height:26px; border-radius:4px; background:rgba(12,17,24,0.38); box-shadow:0 1px 5px rgba(0,0,0,0.32); backdrop-filter:blur(1.5px);">
        <div style="position:relative; height:8px;">
            <div style="position:absolute; left:10%; right:10%; top:3px; height:1px; background:rgba(208,220,236,0.45);"></div>
            <div style="position:absolute; left:${pointerLeft.toFixed(1)}%; top:1px; transform:translateX(-50%); width:0; height:0; border-left:4px solid transparent; border-right:4px solid transparent; border-top:6px solid rgba(228,239,252,0.95);"></div>
        </div>
        <div style="display:flex; align-items:center; justify-content:center; gap:4px; padding:0 4px;">
            ${mk(slots[0], 'M', forced[0])}
            ${mk(slots[1], 'M', forced[1])}
            ${mk(slots[2], 'A', forced[2])}
        </div>
    </div>`;
}

function vpExtractHourlyLocations(tlData) {
    let locations = [];
    if (Array.isArray(tlData)) {
        locations = tlData;
    } else if (tlData && tlData.hourly && Array.isArray(tlData.hourly.time) && Array.isArray(tlData.hourly.time[0])) {
        const count = tlData.hourly.time.length;
        for (let i = 0; i < count; i++) {
            locations.push({
                latitude: Array.isArray(tlData.latitude) ? tlData.latitude[i] : tlData.latitude,
                longitude: Array.isArray(tlData.longitude) ? tlData.longitude[i] : tlData.longitude,
                hourly: {
                    time: tlData.hourly.time[i] || [],
                    cloud_cover_low: tlData.hourly.cloud_cover_low && tlData.hourly.cloud_cover_low[i],
                    cloud_cover_mid: tlData.hourly.cloud_cover_mid && tlData.hourly.cloud_cover_mid[i],
                    cloud_cover: tlData.hourly.cloud_cover && tlData.hourly.cloud_cover[i],
                    precipitation: tlData.hourly.precipitation && tlData.hourly.precipitation[i],
                    rain: tlData.hourly.rain && tlData.hourly.rain[i],
                    snowfall: tlData.hourly.snowfall && tlData.hourly.snowfall[i],
                    wind_speed_10m: tlData.hourly.wind_speed_10m && tlData.hourly.wind_speed_10m[i],
                    temperature_2m: tlData.hourly.temperature_2m && tlData.hourly.temperature_2m[i],
                    dew_point_2m: tlData.hourly.dew_point_2m && tlData.hourly.dew_point_2m[i],
                    relative_humidity_2m: tlData.hourly.relative_humidity_2m && tlData.hourly.relative_humidity_2m[i],
                    pressure_msl: tlData.hourly.pressure_msl && tlData.hourly.pressure_msl[i],
                    visibility: tlData.hourly.visibility && tlData.hourly.visibility[i],
                    weather_code: tlData.hourly.weather_code && tlData.hourly.weather_code[i]
                }
            });
        }
    } else {
        locations = [tlData];
    }
    return locations;
}

async function vpFetchVfrSectorTimelines(bounds, gridPoints, ampelMode = null) {
    if (!bounds || !Array.isArray(gridPoints) || gridPoints.length === 0) return null;
    const activeAmpelMode = vpNormalizeVfrAmpelWindowMode(ampelMode || vpVfrIndexState.ampelWindowMode);
    const centerLat = (bounds.minLat + bounds.maxLat) * 0.5;
    const centerLon = (bounds.minLon + bounds.maxLon) * 0.5;
    let slotPlan = null;
    if (activeAmpelMode === 'utc6') {
        slotPlan = vpBuildUtc6AmpelPlan(Date.now());
    } else {
        const sunriseUrl = `https://api.open-meteo.com/v1/forecast?latitude=${centerLat.toFixed(4)}&longitude=${centerLon.toFixed(4)}&daily=${encodeURIComponent('sunrise,sunset')}&forecast_days=1&timezone=auto`;
        const sunRes = await fetch(sunriseUrl);
        if (!sunRes.ok) {
            if (sunRes.status === 429 && typeof window.vpRecordOpenMeteo429FromResponse === 'function') {
                await window.vpRecordOpenMeteo429FromResponse(sunRes, 'vfr sunrise');
            }
            throw new Error(`sunrise HTTP ${sunRes.status}`);
        }
        const sunData = await sunRes.json();
        const srIso = sunData?.daily?.sunrise?.[0];
        const ssIso = sunData?.daily?.sunset?.[0];
        let srMs = Date.parse(srIso || '');
        let ssMs = Date.parse(ssIso || '');
        if (!Number.isFinite(srMs) || !Number.isFinite(ssMs) || ssMs <= srMs) {
            const now = new Date();
            const y = now.getFullYear();
            const m = now.getMonth();
            const d = now.getDate();
            srMs = new Date(y, m, d, 6, 0, 0).getTime();
            ssMs = new Date(y, m, d, 18, 0, 0).getTime();
        }
        slotPlan = vpBuildSunAmpelPlan(srMs, ssMs, Date.now());
    }
    const slots = (slotPlan && Array.isArray(slotPlan.slots)) ? slotPlan.slots : [];
    if (slots.length !== 3) throw new Error('ungueltiger Ampel-Zeitplan');
    const slotTargetsSec = slots.map(s => Math.round(s.targetMs / 1000));
    const slotLabels = slots.map(s => s.label);
    const hourlyVars = [
        'cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'precipitation', 'rain',
        'snowfall', 'wind_speed_10m', 'temperature_2m', 'dew_point_2m',
        'relative_humidity_2m', 'pressure_msl', 'visibility', 'weather_code'
    ];
    const byKey = Object.create(null);
    const chunkSize = 16;
    for (let start = 0; start < gridPoints.length; start += chunkSize) {
        const chunk = gridPoints.slice(start, start + chunkSize);
        const latArg = chunk.map(p => Number(p.lat).toFixed(4)).join(',');
        const lonArg = chunk.map(p => Number(p.lon).toFixed(4)).join(',');
        let timelineUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(latArg)}&longitude=${encodeURIComponent(lonArg)}&hourly=${encodeURIComponent(hourlyVars.join(','))}&timezone=${encodeURIComponent(slotPlan.queryTimezone || 'auto')}&timeformat=unixtime&wind_speed_unit=kn`;
        const pastHours = Math.max(0, Math.round(Number(slotPlan.queryPastHours || 0)));
        const forecastHours = Math.max(0, Math.round(Number(slotPlan.queryForecastHours || 0)));
        if (pastHours > 0) timelineUrl += `&past_hours=${pastHours}`;
        if (forecastHours > 0) timelineUrl += `&forecast_hours=${forecastHours}`;
        const tlRes = await fetch(timelineUrl);
        if (!tlRes.ok) {
            if (tlRes.status === 429 && typeof window.vpRecordOpenMeteo429FromResponse === 'function') {
                await window.vpRecordOpenMeteo429FromResponse(tlRes, 'vfr timeline');
            }
            throw new Error(`timeline HTTP ${tlRes.status}`);
        }
        const tlData = await tlRes.json();
        const locations = vpExtractHourlyLocations(tlData);
        for (let i = 0; i < chunk.length; i++) {
            const p = chunk[i];
            const loc = locations[i] || locations[0];
            const hourly = loc && loc.hourly;
            const times = hourly && hourly.time;
            if (!Array.isArray(times) || times.length === 0) continue;
            const slotOut = slotTargetsSec.map((targetSec, slotIdx) => {
                const hIdx = vpPickNearestTimeIndex(times, targetSec);
                const parts = {
                    cloudLow: hourly.cloud_cover_low && hourly.cloud_cover_low[hIdx],
                    cloudMid: hourly.cloud_cover_mid && hourly.cloud_cover_mid[hIdx],
                    cloudTotal: hourly.cloud_cover && hourly.cloud_cover[hIdx],
                    precipitation: hourly.precipitation && hourly.precipitation[hIdx],
                    rain: hourly.rain && hourly.rain[hIdx],
                    snow: hourly.snowfall && hourly.snowfall[hIdx],
                    wind: hourly.wind_speed_10m && hourly.wind_speed_10m[hIdx],
                    temp2mC: hourly.temperature_2m && hourly.temperature_2m[hIdx],
                    dewPoint2mC: hourly.dew_point_2m && hourly.dew_point_2m[hIdx],
                    rh2mPct: hourly.relative_humidity_2m && hourly.relative_humidity_2m[hIdx],
                    mslPressureHpa: hourly.pressure_msl && hourly.pressure_msl[hIdx],
                    visibility: hourly.visibility && hourly.visibility[hIdx],
                    weatherCode: hourly.weather_code && hourly.weather_code[hIdx],
                    cloudBaseM: null
                };
                return {
                    label: slotLabels[slotIdx],
                    parts,
                    timeLabel: String(slots[slotIdx].timeLabel || vpFormatHm(slots[slotIdx].targetMs))
                };
            });
            const keys = vpBuildTimelineKeyCandidates(p.lat, p.lon);
            const latFromResp = Number(loc && loc.latitude);
            const lonFromResp = Number(loc && loc.longitude);
            if (Number.isFinite(latFromResp) && Number.isFinite(lonFromResp)) {
                vpBuildTimelineKeyCandidates(latFromResp, lonFromResp).forEach(k => keys.push(k));
            }
            Array.from(new Set(keys)).forEach(k => { byKey[k] = { slots: slotOut }; });
        }
    }
    const nowRatio = Number.isFinite(Number(slotPlan && slotPlan.nowRatio)) ? Number(slotPlan.nowRatio) : 0.5;
    return {
        byKey,
        sunriseMs: Number(slotPlan && slotPlan.sunriseMs),
        sunsetMs: Number(slotPlan && slotPlan.sunsetMs),
        blockStartMs: Number(slotPlan && slotPlan.blockStartMs),
        blockEndMs: Number(slotPlan && slotPlan.blockEndMs),
        ampelMode: activeAmpelMode,
        nowRatio,
        slotsMeta: slots.map(s => ({ label: s.label, timeLabel: s.timeLabel, targetSec: Math.round(Number(s.targetMs || 0) / 1000) }))
    };
}

function vpGetTimelineHttpStatus(err) {
    const msg = String(err && err.message || '');
    const m = msg.match(/\bHTTP\s+(\d{3})\b/i);
    if (!m) return null;
    const code = Number(m[1]);
    return Number.isFinite(code) ? code : null;
}

function vpPopulateVfrCountrySelect() {
    const select = document.getElementById('vfrCountrySelect');
    if (!select) return;
    const expected = VP_VFR_INDEX_COUNTRIES.length + 1;
    if (select.options.length === expected && (select.dataset.lang || 'de') === _mapUiLang()) return;
    const keep = select.value;
    select.innerHTML = '';
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = _mapUiText('map.vfr.countryAuto', 'Auto (Planungsland)');
    select.appendChild(autoOpt);
    VP_VFR_INDEX_COUNTRIES.forEach(item => {
        const opt = document.createElement('option');
        opt.value = item.code;
        opt.textContent = `${item.code} - ${_mapUiCountryName(item)}`;
        select.appendChild(opt);
    });
    select.dataset.lang = _mapUiLang();
    if (keep) select.value = keep;
}

function vpUpdateVfrUi() {
    vpPopulateVfrCountrySelect();
    vpVfrIndexState.vfrModel = vpNormalizeVfrModel(vpVfrIndexState.vfrModel);
    vpVfrIndexState.ampelWindowMode = vpNormalizeVfrAmpelWindowMode(vpVfrIndexState.ampelWindowMode);
    vpVfrIndexState.plannedCountry = vpInferPlanningCountryCode();
    const plannedMeta = vpGetVfrCountryMeta(vpVfrIndexState.plannedCountry);
    const active = vpResolveActiveVfrCountry();
    vpVfrIndexState.activeCountry = active;

    const select = document.getElementById('vfrCountrySelect');
    if (select) {
        select.value = vpNormalizeVfrCountrySelection(vpVfrIndexState.selectedCountry);
    }
    const planningLabel = document.getElementById('vfrPlanningCountryLabel');
    if (planningLabel) {
        const plannedName = plannedMeta ? `${plannedMeta.code} - ${_mapUiCountryName(plannedMeta)}` : 'unbekannt';
        planningLabel.textContent = _mapUiText('map.vfr.planningCountry', 'Planungsland: {name}', { name: plannedMeta ? plannedName : _mapUiText('map.vfr.unknown', 'unbekannt') });
    }
    const modelSelect = document.getElementById('vfrModelSelect');
    if (modelSelect) modelSelect.value = vpVfrIndexState.vfrModel;
    const sectorWidthSlider = document.getElementById('vfrSectorLineWidthSlider');
    const sectorWidthLabel = document.getElementById('vfrSectorLineWidthValue');
    if (sectorWidthSlider) sectorWidthSlider.value = String(vpNormalizeVfrSectorLineWidth(vpVfrIndexState.sectorLineWidthPx));
    if (sectorWidthLabel) sectorWidthLabel.textContent = `${vpNormalizeVfrSectorLineWidth(vpVfrIndexState.sectorLineWidthPx)} px`;
    const modelInfo = document.getElementById('vfrModelInfo');
    if (modelInfo) {
        const meta = vpGetVfrModelMeta(vpVfrIndexState.vfrModel);
        const metaKey = Object.keys(VP_VFR_MODEL_META).find(k => VP_VFR_MODEL_META[k] === meta) || 'robust_sector';
        const metaText = field => _mapUiText(`map.vfrModel.${metaKey}.${field}`, meta[field]);
        modelInfo.innerHTML = `<span style="color:#c6d8ea;">${escapePopupText(metaText('summary'))}</span><br>+ ${escapePopupText(metaText('pros'))}<br>- ${escapePopupText(metaText('cons'))}`;
    }
    const ampelWindowSelect = document.getElementById('vfrAmpelWindowSelect');
    if (ampelWindowSelect) ampelWindowSelect.value = vpVfrIndexState.ampelWindowMode;
    const ampelWindowBtn = document.getElementById('vfrAmpelWindowCycleBtn');
    if (ampelWindowBtn) {
        ampelWindowBtn.textContent = _mapUiText('map.vfr.window', 'Zeitfenster: {mode}', { mode: vpGetVfrAmpelWindowModeLabel(vpVfrIndexState.ampelWindowMode) });
        ampelWindowBtn.style.background = vpNormalizeVfrAmpelWindowMode(vpVfrIndexState.ampelWindowMode) === 'utc6' ? '#2f5f94' : '#2E8B57';
        ampelWindowBtn.style.color = '#fff';
    }

    const status = document.getElementById('vfrIndexStatus');
    if (status) {
        if (!isMapWeatherMasterEnabled()) {
            status.textContent = _mapUiText('map.vfr.statusWeatherOff', 'Status: Wetter Aus');
            status.style.color = '#9bb5d1';
        } else if (window.mapHints.vfrIndex === false) {
            status.textContent = _mapUiText('map.vfr.statusOff', 'Status: Aus');
            status.style.color = '#9bb5d1';
        } else if (map && Number(map.getZoom()) < vpGetVfrMinVisibleZoomForModel(vpVfrIndexState.vfrModel)) {
            status.textContent = _mapUiText('map.vfr.statusHiddenLow', 'Status: ausgeblendet (Zoom < {zoom})', { zoom: vpGetVfrMinVisibleZoomForModel(vpVfrIndexState.vfrModel) });
            status.style.color = '#9bb5d1';
        } else if (vpIsVfrIndexHiddenByHighZoom()) {
            status.textContent = _mapUiText('map.vfr.statusHiddenHigh', 'Status: ausgeblendet (Zoom >= {zoom})', { zoom: VP_VFR_INDEX_MAX_VISIBLE_ZOOM });
            status.style.color = '#9bb5d1';
        } else if (vpVfrIndexState.inFlight) {
            status.textContent = _mapUiText('map.vfr.statusLoading', 'Status: Lade {country}...', { country: active });
            status.style.color = '#f1c64a';
        } else if (vpVfrIndexState.lastError) {
            status.textContent = _mapUiText('map.vfr.statusError', 'Status: Fehler - {error}', { error: vpVfrIndexState.lastError });
            status.style.color = '#f38f8f';
        } else if (vpVfrIndexState.lastUpdatedAt > 0) {
            const t = new Date(vpVfrIndexState.lastUpdatedAt).toLocaleTimeString();
            const countLabel = vpVfrIndexState.lastRenderMode === 'gafor_sector' ? _mapUiText('map.vfr.sectors', 'Sektoren') : _mapUiText('map.vfr.points', 'Punkte');
            status.textContent = `${active} - ${vpVfrIndexState.lastPointCount} ${countLabel} (${t})`;
            status.style.color = '#95d89d';
        } else {
            status.textContent = _mapUiText('map.vfr.statusReady', 'Status: {country} bereit', { country: active });
            status.style.color = '#9bb5d1';
        }
    }

    const nextHint = document.getElementById('vfrNextFetchHint');
    const lastFetch = Number(vpVfrIndexState.lastFetchAtByCountry[active] || 0);
    const rem = Math.max(0, VP_VFR_INDEX_MIN_UPDATE_MS - (Date.now() - lastFetch));
    if (nextHint) nextHint.textContent = rem > 0 ? _mapUiText('map.vfr.autoIn', 'auto in {time}', { time: vpFormatVfrRemaining(rem) }) : _mapUiText('map.vfr.autoReady', 'auto bereit');

    const refreshBtn = document.getElementById('vfrRefreshBtn');
    if (refreshBtn) refreshBtn.disabled = !!vpVfrIndexState.inFlight;
    const ampelBtn = document.getElementById('vfrAmpelToggleBtn');
    if (ampelBtn) {
        const on = vpVfrIndexState.showSectorAmpel !== false;
        ampelBtn.textContent = _mapUiText('map.vfr.ampel', 'Ampel ({state})', { state: _mapUiOnOff(on) });
        ampelBtn.style.background = on ? '#2E8B57' : '#444';
        ampelBtn.style.color = '#fff';
    }
    const block = document.getElementById('vfrIndexMenuBlock');
    if (block) block.style.opacity = (!isVfrIndexWeatherLayerEnabled()) ? '0.72' : '1';
}
window.vpUpdateVfrUi = vpUpdateVfrUi;

window.vpToggleVfrAmpel = function() {
    vpVfrIndexState.showSectorAmpel = !(vpVfrIndexState.showSectorAmpel !== false);
    localStorage.setItem('ga_vfr_sector_ampel', String(vpVfrIndexState.showSectorAmpel !== false));
    vpUpdateVfrUi();
    if (isVfrIndexWeatherLayerEnabled() && map) {
        vpRefreshVfrLayerFromCache();
    }
};

window.vpSetVfrModel = function(value) {
    vpVfrIndexState.vfrModel = vpNormalizeVfrModel(value);
    localStorage.setItem('ga_vfr_index_model', vpVfrIndexState.vfrModel);
    vpUpdateVfrUi();
    if (isVfrIndexWeatherLayerEnabled() && map) {
        const needsSectorSource = (
            vpVfrIndexState.vfrModel === 'gafor_sector'
            || vpVfrIndexState.vfrModel === 'internal_sector'
            || vpVfrIndexState.vfrModel === 'robust_sector'
        );
        const needsTerrainRefs = vpVfrIndexState.vfrModel === 'gafor_like'
            && Array.isArray(vpVfrIndexState.lastRenderedSamples)
            && vpVfrIndexState.lastRenderedSamples.some(s => s && !Number.isFinite(Number(s.sectorRefFt)));
        if ((needsTerrainRefs || needsSectorSource) && typeof window.renderVfrIndexOverlay === 'function') {
            window.renderVfrIndexOverlay(true);
        } else {
            vpRefreshVfrLayerFromCache();
        }
    }
};

window.vpSetVfrSectorLineWidth = function(value) {
    vpVfrIndexState.sectorLineWidthPx = vpNormalizeVfrSectorLineWidth(value);
    localStorage.setItem('ga_vfr_sector_line_width_px', String(vpVfrIndexState.sectorLineWidthPx));
    vpUpdateVfrUi();
    if (isVfrIndexWeatherLayerEnabled() && map) {
        vpRefreshVfrLayerFromCache();
    }
};

window.vpSetVfrAmpelWindowMode = async function(value) {
    vpVfrIndexState.ampelWindowMode = vpNormalizeVfrAmpelWindowMode(value);
    localStorage.setItem('ga_vfr_ampel_window_mode', vpVfrIndexState.ampelWindowMode);
    vpUpdateVfrUi();
    if (isVfrIndexWeatherLayerEnabled() && typeof window.renderVfrIndexOverlay === 'function') {
        await window.renderVfrIndexOverlay(true);
    } else if (map) {
        vpRefreshVfrLayerFromCache();
    }
};

window.vpCycleVfrAmpelWindowMode = async function() {
    const next = vpGetNextVfrAmpelWindowMode(vpVfrIndexState.ampelWindowMode);
    await window.vpSetVfrAmpelWindowMode(next);
};

function vpRenderVfrCells(samples, latStep, lonStep, timelines = null) {
    const perf = window.gaPerfStart ? window.gaPerfStart('VFR render grid cells', {
        count: Array.isArray(samples) ? samples.length : 0
    }) : null;
    if (!map) {
        if (window.gaPerfEnd) window.gaPerfEnd(perf, { status: 'no-map' });
        return;
    }
    const layer = vpEnsureVfrLayer();
    if (!layer) {
        if (window.gaPerfEnd) window.gaPerfEnd(perf, { status: 'no-layer' });
        return;
    }
    vpVfrIndexState.lastRenderedSamples = Array.isArray(samples) ? samples.slice() : [];
    vpVfrIndexState.lastRenderedSectors = [];
    vpVfrIndexState.lastRenderMode = 'grid';
    vpVfrIndexState.lastGridLatStep = Number(latStep || 0.4);
    vpVfrIndexState.lastGridLonStep = Number(lonStep || 0.4);
    layer.clearLayers();
    if (vpIsVfrIndexHiddenByHighZoom()) {
        if (map.hasLayer(layer)) map.removeLayer(layer);
        if (window.gaPerfEnd) window.gaPerfEnd(perf, { status: 'hidden-by-high-zoom', zoom: map.getZoom() });
        return;
    }
    if (Number(map.getZoom()) < VP_VFR_INDEX_MIN_VISIBLE_ZOOM) {
        if (map.hasLayer(layer)) map.removeLayer(layer);
        if (window.gaPerfEnd) window.gaPerfEnd(perf, { status: 'hidden-by-zoom', zoom: map.getZoom() });
        return;
    }
    const halfLat = Math.max(0.12, latStep * 0.48);
    const halfLon = Math.max(0.12, lonStep * 0.48);
    const nowRatio = Number(timelines && timelines.nowRatio);
    const fallbackNowRatio = Number(vpBuildAmpelSlotFallback(vpVfrIndexState.ampelWindowMode, {}).nowRatio || 0.5);
    const byKey = (timelines && timelines.byKey) ? timelines.byKey : null;
    samples.forEach(sample => {
        if (!sample || !Number.isFinite(sample.lat) || !Number.isFinite(sample.lon)) return;
        const parts = vpSampleToParts(sample);
        const scoreOverride = Number(sample.vfrScoreOverride);
        let cat = vpClassifyVfrByModel(parts, vpVfrIndexState.vfrModel);
        if (Number.isFinite(scoreOverride) && vpNormalizeVfrModel(vpVfrIndexState.vfrModel) === 'internal') {
            const forced = vpMapVfrCategory(Math.max(0, Math.min(100, Math.round(scoreOverride))));
            cat = { ...forced, score: Math.max(0, Math.min(100, Math.round(scoreOverride))), mode: 'internal' };
        }
        let sectorCat = cat;
        let tl = null;
        if (byKey) {
            const cands = vpBuildTimelineKeyCandidates(sample.lat, sample.lon);
            for (const key of cands) {
                if (byKey[key]) { tl = byKey[key]; break; }
            }
        }
        // Im klassischen Modell soll die Sektorfarbe am aktuellen (Jetzt-)Wert haengen.
        if (vpNormalizeVfrModel(vpVfrIndexState.vfrModel) === 'gafor_like') {
            sectorCat = cat;
        }

        const south = Math.max(-89.5, sample.lat - halfLat);
        const north = Math.min(89.5, sample.lat + halfLat);
        const west = Math.max(-179.5, sample.lon - halfLon);
        const east = Math.min(179.5, sample.lon + halfLon);
        const latSpan = Math.max(1e-6, north - south);
        const lonSpan = Math.max(1e-6, east - west);
        // Randring mit ca. 12% Flaechenanteil:
        // innerArea ~= 88% => inset ~3.1% je Seite (1 - (1-2t)^2 = 0.12).
        const insetRatio = 0.031;
        const insetLat = Math.max(0.0008, latSpan * insetRatio);
        const insetLon = Math.max(0.0008, lonSpan * insetRatio);
        const iSouth = Math.min(north, south + insetLat);
        const iNorth = Math.max(south, north - insetLat);
        const iWest = Math.min(east, west + insetLon);
        const iEast = Math.max(west, east - insetLon);
        const outerRing = [[south, west], [south, east], [north, east], [north, west]];
        const innerRing = [[iSouth, iWest], [iNorth, iWest], [iNorth, iEast], [iSouth, iEast]];
        const cell = L.polygon([outerRing, innerRing], {
            stroke: true,
            color: sectorCat.color,
            weight: 1.2,
            opacity: sectorCat.dataQuality && sectorCat.dataQuality !== 'valid' ? 0.78 : 1,
            fillColor: sectorCat.color,
            fillOpacity: sectorCat.dataQuality && sectorCat.dataQuality !== 'valid' ? 0.20 : 0.45,
            fillRule: 'evenodd',
            dashArray: sectorCat.dataQuality && sectorCat.dataQuality !== 'valid' ? '4 4' : null,
            interactive: false
        });
        const windNum = Number(sample.wspd);
        const windTxt = Number.isFinite(windNum) ? `${Math.round(windNum)} kt` : '--';
        const modelName = _vpVfrModelLabelText(vpVfrIndexState.vfrModel);
        const scoreTxt = Number.isFinite(Number(cat.score)) ? ` • Score ${Math.round(Number(cat.score))}` : '';
        const catVisKm = Number(sectorCat && sectorCat.visKm);
        const visM = Number.isFinite(catVisKm) ? catVisKm * 1000 : Number(parts.visibility);
        const visTxt = Number.isFinite(visM) ? `${(visM / 1000).toFixed(1)} km` : '--';
        const cbm = Number(parts.cloudBaseM);
        const cbTxt = Number.isFinite(cbm) ? `${Math.round(cbm * 3.28084)} ft AGL` : '--';
        const codeTxt = sectorCat && (sectorCat.displayCode || sectorCat.code) ? ` (${sectorCat.displayCode || sectorCat.code})` : '';
        const refFt = Number(sectorCat && sectorCat.sectorRefFt);
        const cbRefFt = Number(sectorCat && sectorCat.cloudAboveRefFt);
        const refTxt = Number.isFinite(refFt) ? `${Math.round(refFt)} ft` : '--';
        const cbRefTxt = Number.isFinite(cbRefFt) ? `${Math.round(cbRefFt)} ft` : '--';
        const mxN05 = Number(parts.mosmixN05Pct);
        const mxLow = Number(parts.mosmixLowCloudPct);
        const mxStation = String(parts.mosmixStation || '').trim();
        const mxDist = Number(parts.mosmixStationDistKm);
        const mxTxt = (Number.isFinite(mxN05) || Number.isFinite(mxLow) || mxStation)
            ? ` • MOSMIX ${mxStation || ''}${Number.isFinite(mxDist) ? ` ${Math.round(mxDist)}km` : ''} N05 ${Number.isFinite(mxN05) ? `${Math.round(mxN05)}%` : '--'} Low ${Number.isFinite(mxLow) ? `${Math.round(mxLow)}%` : '--'}`
            : '';
        const qualityTxt = sectorCat && sectorCat.dataWarning ? ` • ${_vpVfrWarningText(sectorCat.dataWarning)}` : '';
        const pop = `${_vpVfrCatLabelText(sectorCat.label)}${codeTxt}${scoreTxt} • Wind ${windTxt} • VIS ${visTxt} • Base ${cbTxt} • ${_mapUiPhrase('Base ueber Ref')} ${cbRefTxt} • Ref ${refTxt} • ${modelName}${mxTxt}${qualityTxt}`;
        cell.bindTooltip(pop, { sticky: false, direction: 'top', opacity: 0.9 });
        cell.addTo(layer);

        if (!tl) {
            // Fallback: Ampel trotzdem anzeigen, auf Basis des aktuellen Zell-Scores.
            const fb = vpBuildAmpelSlotFallback(vpVfrIndexState.ampelWindowMode, parts);
            tl = { slots: fb.slots };
        }
        // Fehlende Timeline-Felder robust mit aktuellem Zell-Sample auffuellen,
        // damit die Boxen nicht auf neutrale D4-Klassen kippen.
        const tlForAmpel = {
            slots: (Array.isArray(tl.slots) ? tl.slots : []).map((slot) => ({
                ...slot,
                parts: {
                    ...parts,
                    ...(slot && slot.parts ? slot.parts : {})
                }
            }))
        };
        const ampelNowRatio = Number.isFinite(nowRatio) ? nowRatio : fallbackNowRatio;
        const ampelHtml = vpBuildSectorAmpelHtml(tlForAmpel, ampelNowRatio, sectorCat);
        if (ampelHtml && vpVfrIndexState.showSectorAmpel !== false) {
            const marker = L.marker([sample.lat, sample.lon], {
                icon: L.divIcon({
                    className: 'vp-vfr-sector-ampel',
                    html: ampelHtml,
                    iconSize: [84, 26],
                    iconAnchor: [42, 13]
                }),
                interactive: false,
                keyboard: false,
                zIndexOffset: 1250
            });
            marker.addTo(layer);
        }
    });
    if (!map.hasLayer(layer)) layer.addTo(map);
    if (window.gaPerfEnd) window.gaPerfEnd(perf, { layerCount: layer && layer.getLayers ? layer.getLayers().length : null });
}

function vpRenderGaforSectorCells(sectorEntries, nowRatio = 0.5) {
    const perf = window.gaPerfStart ? window.gaPerfStart('VFR render sector cells', {
        count: Array.isArray(sectorEntries) ? sectorEntries.length : 0,
        zoom: map && map.getZoom ? map.getZoom() : null
    }) : null;
    const layer = vpEnsureVfrLayer();
    if (!layer || !map) {
        if (window.gaPerfEnd) window.gaPerfEnd(perf, { status: !map ? 'no-map' : 'no-layer' });
        return;
    }
    layer.clearLayers();
    const zoom = Number(map.getZoom());
    if (vpIsVfrIndexHiddenByHighZoom()) {
        if (map.hasLayer(layer)) map.removeLayer(layer);
        if (window.gaPerfEnd) window.gaPerfEnd(perf, { status: 'hidden-by-high-zoom', zoom });
        return;
    }
    if (!Number.isFinite(zoom) || zoom < VP_VFR_SECTOR_BORDER_MIN_VISIBLE_ZOOM) {
        if (map.hasLayer(layer)) map.removeLayer(layer);
        if (window.gaPerfEnd) window.gaPerfEnd(perf, { status: 'hidden-by-zoom', zoom });
        return;
    }
    const showAmpelForZoom = zoom >= VP_VFR_SECTOR_AMPEL_MIN_VISIBLE_ZOOM;
    const entries = Array.isArray(sectorEntries) ? sectorEntries : [];
    vpVfrIndexState.lastRenderedSectors = entries.map(e => ({ ...e }));
    vpVfrIndexState.lastRenderMode = 'gafor_sector';
    const modelName = _vpVfrModelLabelText(vpVfrIndexState.vfrModel);
    const ampelNowRatio = Number.isFinite(Number(nowRatio)) ? Number(nowRatio) : 0.5;
    const lineWidthPx = vpNormalizeVfrSectorLineWidth(vpVfrIndexState.sectorLineWidthPx);
    const insetPolygonByPixels = (poly, insetPx) => {
        const inset = Math.max(0, Number(insetPx) || 0);
        if (!Array.isArray(poly) || poly.length < 3 || inset <= 0) return Array.isArray(poly) ? poly.slice() : [];
        const latLngs = poly
            .map((p) => L.latLng(Number(p && p[0]), Number(p && p[1])))
            .filter((ll) => Number.isFinite(ll.lat) && Number.isFinite(ll.lng));
        if (latLngs.length < 3) return poly.slice();

        const pts = latLngs.map((ll) => map.latLngToLayerPoint(ll));
        const center = pts.reduce((acc, pt) => {
            acc.x += pt.x;
            acc.y += pt.y;
            return acc;
        }, { x: 0, y: 0 });
        center.x /= pts.length;
        center.y /= pts.length;

        const insetPts = pts.map((pt) => {
            const dx = center.x - pt.x;
            const dy = center.y - pt.y;
            const dist = Math.hypot(dx, dy);
            if (!Number.isFinite(dist) || dist <= 1) return pt;
            const move = Math.min(inset, Math.max(0, dist - 1));
            const t = move / dist;
            return L.point(pt.x + dx * t, pt.y + dy * t);
        });

        return insetPts
            .map((pt) => map.layerPointToLatLng(pt))
            .map((ll) => [Number(ll.lat), Number(ll.lng)]);
    };

    entries.forEach((entry) => {
        const sector = entry && entry.sector;
        const cat = entry && entry.currentCat;
        const timeline = entry && entry.timeline;
        if (!sector || !Array.isArray(sector.polygon) || !cat) return;
        const color = cat.color || '#9a9a9a';
        const uncertain = cat.dataQuality && cat.dataQuality !== 'valid';
        const baseOpacity = uncertain ? 0.16 : 0.22;
        const coreOpacity = uncertain ? 0.24 : 0.34;
        const coreWeight = Math.max(2, Math.round(lineWidthPx * 0.55));
        const innerBase = insetPolygonByPixels(sector.polygon, lineWidthPx);
        const innerCore = insetPolygonByPixels(sector.polygon, coreWeight);
        const polyBase = L.polygon([sector.polygon, innerBase], {
            stroke: false,
            fill: true,
            fillColor: color,
            fillOpacity: baseOpacity,
            fillRule: 'evenodd',
            interactive: false
        });
        const polyCore = L.polygon([sector.polygon, innerCore], {
            stroke: false,
            fill: true,
            fillColor: color,
            fillOpacity: coreOpacity,
            fillRule: 'evenodd',
            interactive: false
        });

        const codeTxt = cat && (cat.displayCode || cat.code) ? ` (${cat.displayCode || cat.code})` : '';
        const visTxt = Number.isFinite(Number(cat.visKm)) ? `${Number(cat.visKm).toFixed(1)} km` : '--';
        const mxN05 = Number(entry && entry.baseParts && entry.baseParts.mosmixN05Pct);
        const mxLow = Number(entry && entry.baseParts && entry.baseParts.mosmixLowCloudPct);
        const mxStation = String(entry && entry.baseParts && entry.baseParts.mosmixStation || '').trim();
        const mxDist = Number(entry && entry.baseParts && entry.baseParts.mosmixStationDistKm);
        const mxTxt = (Number.isFinite(mxN05) || Number.isFinite(mxLow) || mxStation)
            ? ` • MOSMIX ${mxStation || ''}${Number.isFinite(mxDist) ? ` ${Math.round(mxDist)}km` : ''} N05 ${Number.isFinite(mxN05) ? `${Math.round(mxN05)}%` : '--'} Low ${Number.isFinite(mxLow) ? `${Math.round(mxLow)}%` : '--'}`
            : '';
        const qualityTxt = cat.dataWarning ? ` • ${_vpVfrWarningText(cat.dataWarning)}` : '';
        const pop = `${sector.id} ${sector.name} • Ref ${Math.round(Number(sector.refFt) || 0)} ft • ${_vpVfrCatLabelText(cat.label)}${codeTxt} • VIS ${visTxt} • ${modelName}${mxTxt}${qualityTxt}`;
        polyBase.addTo(layer);
        polyCore.bindTooltip(pop, { sticky: false, direction: 'top', opacity: 0.9 });
        polyCore.addTo(layer);

        if (showAmpelForZoom && vpVfrIndexState.showSectorAmpel !== false && timeline && Array.isArray(timeline.slots) && timeline.slots.length === 3) {
            const ampelHtml = vpBuildSectorAmpelHtml(timeline, ampelNowRatio, cat);
            if (ampelHtml) {
                const marker = L.marker([sector.center.lat, sector.center.lon], {
                    icon: L.divIcon({
                        className: 'vp-vfr-sector-ampel',
                        html: ampelHtml,
                        iconSize: [84, 26],
                        iconAnchor: [42, 13]
                    }),
                    interactive: false,
                    keyboard: false,
                    zIndexOffset: 1260
                });
                marker.addTo(layer);
            }
        }
    });
    if (!map.hasLayer(layer)) layer.addTo(map);
    if (window.gaPerfEnd) window.gaPerfEnd(perf, { layerCount: layer && layer.getLayers ? layer.getLayers().length : null });
}

window.vpRefreshVfrIndex = async function() {
    if (typeof window.renderVfrIndexOverlay === 'function') {
        await window.renderVfrIndexOverlay(true);
    }
};

window.vpSetVfrCountry = async function(value) {
    vpVfrIndexState.selectedCountry = vpNormalizeVfrCountrySelection(value);
    localStorage.setItem('ga_vfr_index_country', vpVfrIndexState.selectedCountry);
    vpUpdateVfrUi();
    if (isVfrIndexWeatherLayerEnabled() && typeof window.renderVfrIndexOverlay === 'function') {
        await window.renderVfrIndexOverlay(true);
    }
};

window.renderVfrIndexOverlay = async function(forceFetch = false) {
    const renderPerf = window.gaPerfStart ? window.gaPerfStart('VFR render overlay', { forceFetch: !!forceFetch }) : null;
    let renderPerfDone = false;
    const finishRenderPerf = (status, extra = {}) => {
        if (renderPerfDone) return;
        renderPerfDone = true;
        if (window.gaPerfEnd) window.gaPerfEnd(renderPerf, { status, ...extra });
    };
    if (!map) {
        finishRenderPerf('no-map');
        return;
    }
    vpUpdateVfrUi();
    if (!isVfrIndexWeatherLayerEnabled()) {
        vpClearVfrLayer();
        vpUpdateVfrUi();
        finishRenderPerf('disabled');
        return;
    }
    if (vpIsVfrIndexHiddenByHighZoom()) {
        vpClearVfrLayer();
        vpUpdateVfrUi();
        finishRenderPerf('hidden-by-high-zoom', { zoom: map.getZoom() });
        return;
    }
    const active = vpResolveActiveVfrCountry();
    const bounds = vpGetVfrCountryBounds(active);
    if (!bounds) {
        vpVfrIndexState.lastError = 'keine Landesgrenzen';
        vpClearVfrLayer();
        vpUpdateVfrUi();
        finishRenderPerf('no-bounds', { active });
        return;
    }
    const activeVfrModel = vpNormalizeVfrModel(vpVfrIndexState.vfrModel);
    const sectorMode = (
        activeVfrModel === 'gafor_sector'
        || activeVfrModel === 'internal_sector'
        || activeVfrModel === 'robust_sector'
    );
    if (!forceFetch) {
        const hydrated = await vpTryHydrateVfrOverlayFromPersist(active, activeVfrModel, vpVfrIndexState.ampelWindowMode);
        if (hydrated) {
            vpRefreshVfrLayerFromCache();
        }
    }

    const lastFetch = Number(vpVfrIndexState.lastFetchAtByCountry[active] || 0);
    const elapsed = Date.now() - lastFetch;
    const hasCachedSamples = sectorMode
        ? (Array.isArray(vpVfrIndexState.lastRenderedSectors) && vpVfrIndexState.lastRenderedSectors.length > 0)
        : (Array.isArray(vpVfrIndexState.lastRenderedSamples) && vpVfrIndexState.lastRenderedSamples.length > 0);
    const cachedClock = vpRefreshTimelineClockInPlace(vpVfrIndexState.timeline);
    const cacheBlockChanged = !!(cachedClock && cachedClock.blockChanged);
    if (!forceFetch && !cacheBlockChanged && lastFetch > 0 && elapsed < VP_VFR_INDEX_MIN_UPDATE_MS && hasCachedSamples) {
        if (sectorMode) {
            vpRenderGaforSectorCells(
                vpVfrIndexState.lastRenderedSectors,
                Number(vpVfrIndexState.timeline && vpVfrIndexState.timeline.nowRatio)
            );
        } else if (Array.isArray(vpVfrIndexState.lastRenderedSamples) && vpVfrIndexState.lastRenderedSamples.length > 0) {
            vpRenderVfrCells(
                vpVfrIndexState.lastRenderedSamples,
                Number(vpVfrIndexState.lastGridLatStep || 0.4),
                Number(vpVfrIndexState.lastGridLonStep || 0.4),
                vpVfrIndexState.timeline || null
            );
        }
        vpUpdateVfrUi();
        finishRenderPerf('cache-hit', { active, model: activeVfrModel, elapsedMs: elapsed });
        return;
    }
    if (vpVfrIndexState.inFlight) {
        finishRenderPerf('already-in-flight', { active, model: activeVfrModel });
        return;
    }
    vpVfrIndexState.inFlight = true;
    vpVfrIndexState.lastError = '';
    vpUpdateVfrUi();

    try {
        if (sectorMode && !VP_GAFOR_SECTOR_MODE_COUNTRIES.has(active)) {
            throw new Error('Sektor-Modell aktuell nur fuer DE verfuegbar');
        }
        if (window.gaDebugPush) window.gaDebugPush('vfr', '[VFR] render start', { active, model: activeVfrModel, forceFetch: !!forceFetch });
        if (sectorMode) {
            const datasetPerf = window.gaPerfStart ? window.gaPerfStart('VFR sector dataset', { active }) : null;
            await vpEnsureGaforSectorDataset(active);
            if (window.gaPerfEnd) window.gaPerfEnd(datasetPerf);
        }
        const sectors = sectorMode ? vpBuildGaforSectorDefs(active) : [];
        const grid = sectorMode
            ? { points: vpBuildGaforSectorProbePoints(sectors), latStep: 0.6, lonStep: 0.8 }
            : vpBuildVfrGridPoints(bounds);
        if (!grid.points.length) throw new Error('keine Rasterpunkte');
        if (window.gaDebugPush) window.gaDebugPush('vfr', '[VFR] grid ready', { active, model: activeVfrModel, points: grid.points.length, sectors: sectors.length });
        const samplesPerf = window.gaPerfStart ? window.gaPerfStart('VFR Open-Meteo samples', { points: grid.points.length }) : null;
        const samples = await window.fetchOpenMeteoWeatherPoints(grid.points, {
            includePressure: false,
            maxConcurrency: 3
        });
        if (window.gaPerfEnd) window.gaPerfEnd(samplesPerf, { samples: Array.isArray(samples) ? samples.length : 0 });
        const needsGaforLikeRefs = activeVfrModel === 'gafor_like';
        const needsSectorProbeTerrain = sectorMode;
        const refPerf = window.gaPerfStart ? window.gaPerfStart('VFR terrain references', { needsGaforLikeRefs, needsSectorProbeTerrain }) : null;
        const sectorRefs = needsGaforLikeRefs
            ? await vpBuildSectorReferenceMap(grid.points, grid.latStep, grid.lonStep, { maxConcurrency: 4 })
            : Object.create(null);
        const sectorProbeTerrainRefs = needsSectorProbeTerrain
            ? await vpBuildSectorReferenceMap(grid.points, 0.08, 0.08, { maxConcurrency: 2 })
            : Object.create(null);
        if (window.gaPerfEnd) window.gaPerfEnd(refPerf, {
            sectorRefs: sectorRefs ? Object.keys(sectorRefs).length : 0,
            probeRefs: sectorProbeTerrainRefs ? Object.keys(sectorProbeTerrainRefs).length : 0
        });
        let timelines = null;
        const prevTimeline = (vpVfrIndexState.timeline && vpVfrIndexState.timeline.byKey) ? vpVfrIndexState.timeline : null;
        const nowMs = Date.now();
        const cooldownUntilMs = Number(vpVfrIndexState.timelineCooldownUntilMs || 0);
        const openMeteoCooldownActive = typeof window.vpIsOpenMeteoCoolingDown === 'function' && window.vpIsOpenMeteoCoolingDown(nowMs);
        const timelineCooldownActive = (Number.isFinite(cooldownUntilMs) && cooldownUntilMs > nowMs) || openMeteoCooldownActive;
        if (!timelineCooldownActive) {
            const timelinePerf = window.gaPerfStart ? window.gaPerfStart('VFR timeline forecast', { points: grid.points.length }) : null;
            try {
                timelines = await vpFetchVfrSectorTimelines(bounds, grid.points, vpVfrIndexState.ampelWindowMode);
                vpVfrIndexState.timelineCooldownUntilMs = 0;
                if (window.gaPerfEnd) window.gaPerfEnd(timelinePerf, { ok: true });
            } catch (timelineErr) {
                const status = vpGetTimelineHttpStatus(timelineErr);
                vpVfrIndexState.timelineLastErrorAt = nowMs;
                if (status === 429) {
                    // API-Drosselung: fuer kurze Zeit nicht erneut anfragen und zuletzt gueltige Timeline nutzen.
                    vpVfrIndexState.timelineCooldownUntilMs = nowMs + (4 * 60 * 1000);
                }
                console.warn('[VFR-Index] Timeline-Forecast fehlgeschlagen, nutze Fallback:', timelineErr);
                timelines = null;
                if (window.gaPerfEnd) window.gaPerfEnd(timelinePerf, { ok: false, status });
            }
        } else if (window.gaDebugPush) {
            window.gaDebugPush('vfr', '[VFR] timeline cooldown active', {
                remainingMs: Math.max(0, Math.round(cooldownUntilMs - nowMs)),
                openMeteoCooldown: !!openMeteoCooldownActive
            });
        }
        if (!timelines && prevTimeline) {
            timelines = vpRefreshTimelineClockInPlace(prevTimeline) || prevTimeline;
        }
        let mosmix = null;
        const mosmixPerf = window.gaPerfStart ? window.gaPerfStart('VFR MOSMIX forecast', { points: grid.points.length }) : null;
        try {
            mosmix = await vpFetchMosmixGridForecast(grid.points, timelines, active);
            if (window.gaPerfEnd) window.gaPerfEnd(mosmixPerf, { ok: !!mosmix });
        } catch (mosmixErr) {
            console.warn('[VFR-Index] MOSMIX-Zusatzdaten nicht verfuegbar:', mosmixErr);
            mosmix = null;
            if (window.gaPerfEnd) window.gaPerfEnd(mosmixPerf, { ok: false });
        }
        if (timelines && timelines.byKey && !sectorMode) {
            grid.points.forEach((p) => {
                const keys = vpBuildTimelineKeyCandidates(p.lat, p.lon);
                let ref = null;
                for (const k of keys) {
                    if (sectorRefs[k]) { ref = sectorRefs[k]; break; }
                }
                if (!ref) return;
                for (const k of keys) {
                    const rec = timelines.byKey[k];
                    if (!rec || !Array.isArray(rec.slots)) continue;
                    rec.slots.forEach((slot) => {
                        if (!slot || !slot.parts) return;
                        slot.parts.sectorRefFt = ref.sectorRefFt;
                        slot.parts.terrainPointFt = ref.terrainPointFt;
                    });
                }
            });
        }
        if (timelines && timelines.byKey) vpMergeMosmixIntoTimelines(timelines, mosmix);
        let valid = Array.isArray(samples) ? samples.filter(s => s && Number.isFinite(s.lat) && Number.isFinite(s.lon)) : [];
        if (!sectorMode) {
            valid = valid.map((s) => {
                const keys = vpBuildTimelineKeyCandidates(s.lat, s.lon);
                let ref = null;
                for (const k of keys) {
                    if (sectorRefs[k]) { ref = sectorRefs[k]; break; }
                }
                if (!ref) return s;
                return {
                    ...s,
                    sectorRefFt: ref.sectorRefFt,
                    terrainPointFt: ref.terrainPointFt
                };
            });
        }
        valid = vpMergeMosmixIntoSamples(valid, mosmix);
        if (valid.length === 0 && mosmix && mosmix.byKey) {
            valid = vpBuildSamplesFromMosmix(grid.points, mosmix);
            if (window.gaDebugPush && valid.length) {
                window.gaDebugPush('vfr', '[VFR] using MOSMIX-only fallback samples', { points: valid.length });
            }
        }
        if (!sectorMode && valid.length === 0 && timelines && timelines.byKey) {
            const fallback = [];
            const nowRatio = Number(timelines.nowRatio);
            const slotIdx = Number.isFinite(nowRatio) ? Math.max(0, Math.min(2, Math.round(nowRatio * 2))) : 1;
            grid.points.forEach(p => {
                const cands = vpBuildTimelineKeyCandidates(p.lat, p.lon);
                let tl = null;
                for (const key of cands) {
                    if (timelines.byKey[key]) {
                        tl = timelines.byKey[key];
                        break;
                    }
                }
                if (!tl || !Array.isArray(tl.slots) || tl.slots.length < 1) return;
                const slot = tl.slots[Math.min(slotIdx, tl.slots.length - 1)] || tl.slots[0];
                const slotCat = vpClassifyVfrByModel((slot && slot.parts) || {}, vpVfrIndexState.vfrModel);
                const slotScore = Number(slotCat && slotCat.score);
                fallback.push({
                    lat: p.lat,
                    lon: p.lon,
                    cloudBaseM: Number(slot && slot.parts && slot.parts.cloudBaseM),
                    visibilityM: Number(slot && slot.parts && slot.parts.visibility),
                    weatherCode: Number(slot && slot.parts && slot.parts.weatherCode),
                    cloudLowPct: Number(slot && slot.parts && slot.parts.cloudLow),
                    cloudMidPct: Number(slot && slot.parts && slot.parts.cloudMid),
                    cloudTotalPct: Number(slot && slot.parts && slot.parts.cloudTotal),
                    mosmixVisibilityM: Number(slot && slot.parts && slot.parts.mosmixVisibilityM),
                    mosmixN05Pct: Number(slot && slot.parts && slot.parts.mosmixN05Pct),
                    mosmixLowCloudPct: Number(slot && slot.parts && slot.parts.mosmixLowCloudPct),
                    mosmixStation: slot && slot.parts && slot.parts.mosmixStation,
                    mosmixStationDistKm: Number(slot && slot.parts && slot.parts.mosmixStationDistKm),
                    precipitationMm: Number(slot && slot.parts && slot.parts.precipitation),
                    rainMm: Number(slot && slot.parts && slot.parts.rain),
                    snowfallCm: Number(slot && slot.parts && slot.parts.snow),
                    wspd: Number(slot && slot.parts && slot.parts.wind),
                    temp2mC: Number(slot && slot.parts && slot.parts.temp2mC),
                    dewPoint2mC: Number(slot && slot.parts && slot.parts.dewPoint2mC),
                    rh2mPct: Number(slot && slot.parts && slot.parts.rh2mPct),
                    mslPressureHpa: Number(slot && slot.parts && slot.parts.mslPressureHpa),
                    vfrScoreOverride: Number.isFinite(slotScore) ? slotScore : 60
                });
            });
            valid = fallback;
        }
        if (sectorMode) {
            const sectorBuildPerf = window.gaPerfStart ? window.gaPerfStart('VFR build sector entries', { sectors: sectors.length }) : null;
            const byPoint = Object.create(null);
            valid.forEach(v => {
                if (!v || !Number.isFinite(Number(v.lat)) || !Number.isFinite(Number(v.lon))) return;
                byPoint[vpPointKey(v.lat, v.lon)] = v;
            });
            const sectorEntries = vpBuildGaforSectorEntries(
                sectors,
                byPoint,
                timelines,
                Number(timelines && timelines.nowRatio),
                activeVfrModel,
                sectorProbeTerrainRefs
            );
            if (window.gaPerfEnd) window.gaPerfEnd(sectorBuildPerf, { entries: sectorEntries.length });
            if (!sectorEntries.length) throw new Error('keine Sektordaten verfuegbar');
            vpRenderGaforSectorCells(sectorEntries, Number(timelines && timelines.nowRatio));
            vpVfrIndexState.lastRenderedSamples = [];
            vpVfrIndexState.lastRenderMode = 'gafor_sector';
            vpVfrIndexState.lastPointCount = sectorEntries.length;
        } else {
            if (valid.length === 0) throw new Error('keine Wetterdaten fuer Raster');
            vpRenderVfrCells(valid, grid.latStep, grid.lonStep, timelines);
            vpVfrIndexState.lastPointCount = valid.length;
        }
        vpVfrIndexState.lastFetchAtByCountry[active] = Date.now();
        vpVfrIndexState.lastUpdatedAt = Date.now();
        vpVfrIndexState.lastError = '';
        if (timelines && timelines.byKey) {
            vpVfrIndexState.timeline = timelines;
        }
        void vpPersistCurrentVfrOverlay(active, activeVfrModel, vpVfrIndexState.ampelWindowMode);
        finishRenderPerf('done', { active, model: activeVfrModel, pointCount: vpVfrIndexState.lastPointCount });
    } catch (e) {
        vpVfrIndexState.lastError = (e && e.message) ? e.message : 'unknown';
        vpClearVfrLayer();
        if (!(vpVfrIndexState.timeline && vpVfrIndexState.timeline.byKey)) {
            vpVfrIndexState.timeline = null;
        }
        if (window.gaDebugPush) window.gaDebugPush('vfr-error', '[VFR] render failed', { message: vpVfrIndexState.lastError });
        finishRenderPerf('error', { active, model: activeVfrModel, message: vpVfrIndexState.lastError });
    } finally {
        vpVfrIndexState.inFlight = false;
        if (!isVfrIndexWeatherLayerEnabled()) vpClearVfrLayer();
        vpUpdateVfrUi();
        finishRenderPerf('finally', { active, model: activeVfrModel });
    }
};

function vpScheduleVfrOverlayUpdate(forceFetch = false) {
    if (!isVfrIndexWeatherLayerEnabled()) return;
    if (typeof window.gaShouldPauseNetwork === 'function' && window.gaShouldPauseNetwork('vfr-overlay')) {
        window.gaRunWhenAwake?.('vfr-overlay', () => vpScheduleVfrOverlayUpdate(true));
        return;
    }
    if (vpIsVfrIndexHiddenByHighZoom()) {
        vpClearVfrLayer();
        vpUpdateVfrUi();
        return;
    }
    vpVfrOverlayScheduledForce = vpVfrOverlayScheduledForce || !!forceFetch;
    if (vpVfrOverlayTimer) clearTimeout(vpVfrOverlayTimer);
    vpVfrOverlayTimer = setTimeout(() => {
        vpVfrOverlayTimer = null;
        const scheduledForce = !!vpVfrOverlayScheduledForce;
        vpVfrOverlayScheduledForce = false;
        if (typeof window.renderVfrIndexOverlay === 'function') {
            window.renderVfrIndexOverlay(scheduledForce);
        }
    }, forceFetch ? 120 : 650);
}

function vpEnsureVfrAutoTimer() {
    if (vpVfrAutoTimer) return;
    vpVfrAutoTimer = setInterval(() => {
        if (!isVfrIndexWeatherLayerEnabled()) return;
        if (typeof window.gaShouldPauseNetwork === 'function' && window.gaShouldPauseNetwork('vfr-auto')) {
            window.gaRunWhenAwake?.('vfr-overlay', () => vpScheduleVfrOverlayUpdate(true));
            return;
        }
        if (!map) return;
        vpScheduleVfrOverlayUpdate(false);
        vpUpdateVfrUi();
    }, 60 * 1000);
}

function vpRefreshVfrLayerFromCache() {
    if (!map || !isVfrIndexWeatherLayerEnabled()) return;
    if (vpIsVfrIndexHiddenByHighZoom()) {
        vpClearVfrLayer();
        vpUpdateVfrUi();
        return;
    }
    vpRefreshTimelineClockInPlace(vpVfrIndexState.timeline);
    if (vpVfrIndexState.lastRenderMode === 'gafor_sector') {
        vpRenderGaforSectorCells(
            Array.isArray(vpVfrIndexState.lastRenderedSectors) ? vpVfrIndexState.lastRenderedSectors : [],
            Number(vpVfrIndexState.timeline && vpVfrIndexState.timeline.nowRatio)
        );
    } else {
        vpRenderVfrCells(
            Array.isArray(vpVfrIndexState.lastRenderedSamples) ? vpVfrIndexState.lastRenderedSamples : [],
            Number(vpVfrIndexState.lastGridLatStep || 0.4),
            Number(vpVfrIndexState.lastGridLonStep || 0.4),
            vpVfrIndexState.timeline || null
        );
    }
    vpUpdateVfrUi();
}

window.gaRunVfrFreezeProbe = async function(iterations = 1) {
    if (!map) return false;
    const cycles = Math.max(1, Math.min(4, Math.round(Number(iterations) || 1)));
    const originalZoom = map.getZoom ? map.getZoom() : null;
    const originalCenter = map.getCenter ? map.getCenter() : null;
    const zooms = [6, 8, 10, 7, 9];
    if (window.gaDebugPush) window.gaDebugPush('probe', '[PROBE] VFR freeze probe start', { cycles, originalZoom });
    const probePerf = window.gaPerfStart ? window.gaPerfStart('VFR freeze probe', { cycles }) : null;
    try {
        for (let c = 0; c < cycles; c++) {
            for (const z of zooms) {
                const stepPerf = window.gaPerfStart ? window.gaPerfStart('VFR freeze probe step', { cycle: c + 1, zoom: z }) : null;
                if (map.setZoom && Number.isFinite(z)) map.setZoom(z, { animate: false });
                if (map.invalidateSize) map.invalidateSize(false);
                if (isVfrIndexWeatherLayerEnabled()) vpRefreshVfrLayerFromCache();
                await new Promise(r => setTimeout(r, 120));
                if (window.gaPerfEnd) window.gaPerfEnd(stepPerf, {
                    layerCount: vpVfrIndexLayer && vpVfrIndexLayer.getLayers ? vpVfrIndexLayer.getLayers().length : null
                });
            }
        }
    } finally {
        if (originalCenter && map.setView && Number.isFinite(Number(originalZoom))) {
            map.setView(originalCenter, originalZoom, { animate: false });
            if (isVfrIndexWeatherLayerEnabled()) vpRefreshVfrLayerFromCache();
        }
        if (window.gaPerfEnd) window.gaPerfEnd(probePerf, {
            layerCount: vpVfrIndexLayer && vpVfrIndexLayer.getLayers ? vpVfrIndexLayer.getLayers().length : null
        });
        if (window.gaDebugPush) window.gaDebugPush('probe', '[PROBE] VFR freeze probe done');
    }
    return true;
};

const AIP_PROXY_BASE = 'https://ga-proxy.einherjer.workers.dev';
const AIP_CHART_STORAGE_KEY = 'ga_aip_chart_settings_v1';
const AIP_CHART_UI_ENABLED = false;
const AIP_CHART_OPACITY_MIN = 0.15;
const AIP_CHART_OPACITY_MAX = 1.0;
const AIP_CHART_OPACITY_DEFAULT = 0.65;
const AIP_CHART_CAL_MARKER_STYLE = [
    { color: '#2ec4ff', fillColor: '#2ec4ff' },
    { color: '#ffd166', fillColor: '#ffd166' }
];
const AIP_PDFJS_CDN = {
    lib: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
    worker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
};

let aipChartOverlayLayer = null;
let aipChartOverlayMeta = null;
let aipChartBusy = false;
let aipPrevClosePopupOnClick = null;
let aipChartCalibration = {
    active: false,
    targetIcao: '',
    step: 0,
    imagePoints: [],
    mapPoints: [],
    mapMarkers: []
};

function getAipStorageData() {
    try {
        const raw = localStorage.getItem(AIP_CHART_STORAGE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function saveAipStorageData(data) {
    try {
        localStorage.setItem(AIP_CHART_STORAGE_KEY, JSON.stringify(data || {}));
    } catch (e) { }
}

function getAipChartSettings(icao) {
    const key = sanitizeAipIcaoKey(icao);
    if (!key) return null;
    const all = getAipStorageData();
    const obj = all[key];
    return (obj && typeof obj === 'object') ? obj : null;
}

function patchAipChartSettings(icao, patch) {
    const key = sanitizeAipIcaoKey(icao);
    if (!key || !patch || typeof patch !== 'object') return;
    const all = getAipStorageData();
    const prev = (all[key] && typeof all[key] === 'object') ? all[key] : {};
    all[key] = { ...prev, ...patch };
    saveAipStorageData(all);
}

function normalizeAipOpacity(value) {
    let v = Number(value);
    if (!Number.isFinite(v)) return AIP_CHART_OPACITY_DEFAULT;
    if (v > 1) v = v / 100;
    v = Math.max(AIP_CHART_OPACITY_MIN, Math.min(AIP_CHART_OPACITY_MAX, v));
    return Math.round(v * 1000) / 1000;
}

function getAipCurrentOpacity(icao) {
    const key = sanitizeAipIcaoKey(icao);
    if (!key) return AIP_CHART_OPACITY_DEFAULT;
    if (aipChartOverlayMeta && aipChartOverlayMeta.icao === key) return normalizeAipOpacity(aipChartOverlayMeta.opacity);
    const saved = getAipChartSettings(key);
    if (saved && saved.opacity != null) return normalizeAipOpacity(saved.opacity);
    return AIP_CHART_OPACITY_DEFAULT;
}

function decodeAipStoredBounds(bounds) {
    if (!bounds || typeof bounds !== 'object') return null;
    const south = Number(bounds.south);
    const west = Number(bounds.west);
    const north = Number(bounds.north);
    const east = Number(bounds.east);
    if (![south, west, north, east].every(Number.isFinite)) return null;
    const s = Math.min(south, north);
    const n = Math.max(south, north);
    const w = Math.min(west, east);
    const e = Math.max(west, east);
    if (n - s < 0.00001 || e - w < 0.00001) return null;
    return L.latLngBounds([s, w], [n, e]);
}

function encodeAipBounds(bounds) {
    if (!bounds || typeof bounds.getSouth !== 'function') return null;
    return {
        south: bounds.getSouth(),
        west: bounds.getWest(),
        north: bounds.getNorth(),
        east: bounds.getEast()
    };
}

function ensureAipOverlayPane() {
    if (!map) return null;
    let pane = map.getPane('aipChartPane');
    if (!pane) pane = map.createPane('aipChartPane');
    pane.style.zIndex = '320';
    pane.style.pointerEvents = 'none';
    return pane;
}

function getAipOverlayImageEl() {
    if (!aipChartOverlayLayer || typeof aipChartOverlayLayer.getElement !== 'function') return null;
    return aipChartOverlayLayer.getElement();
}

function setAipOverlayPointerEvents(enabled) {
    const pane = map && map.getPane ? map.getPane('aipChartPane') : null;
    if (pane) pane.style.pointerEvents = enabled ? 'auto' : 'none';
    const img = getAipOverlayImageEl();
    if (img) img.style.pointerEvents = enabled ? 'auto' : 'none';
}

function getAipStatusElementsForIcao(icao) {
    const key = sanitizeAipIcaoKey(icao);
    if (!key) return [];
    return Array.from(document.querySelectorAll(`.aip-overlay-status[data-aip-icao="${key}"]`));
}

function setAipOverlayStatus(icao, text, isError = false) {
    const targets = getAipStatusElementsForIcao(icao);
    targets.forEach(el => {
        el.textContent = String(text || '');
        el.style.color = isError ? '#b91c1c' : '#444';
    });
}

function refreshAipOverlayPopupUi(icao) {
    const key = sanitizeAipIcaoKey(icao);
    if (!key) return;
    const opacityPct = Math.round(getAipCurrentOpacity(key) * 100);
    const statusText = aipChartOverlayMeta && aipChartOverlayMeta.icao === key
        ? `Overlay aktiv (${Math.round((aipChartOverlayMeta.opacity || AIP_CHART_OPACITY_DEFAULT) * 100)}%)`
        : 'Overlay aus';

    const statusEls = getAipStatusElementsForIcao(key);
    statusEls.forEach(el => {
        if (!el.textContent || el.textContent.trim() === '' || /Overlay (aktiv|aus)/i.test(el.textContent.trim())) {
            el.textContent = statusText;
            el.style.color = '#444';
        }
    });

    Array.from(document.querySelectorAll(`.aip-opacity-slider[data-aip-icao="${key}"]`)).forEach(slider => {
        slider.value = String(opacityPct);
    });
    Array.from(document.querySelectorAll(`.aip-opacity-value[data-aip-icao="${key}"]`)).forEach(el => {
        el.textContent = `${opacityPct}%`;
    });
    Array.from(document.querySelectorAll(`.aip-calibrate-btn[data-aip-icao="${key}"]`)).forEach(btn => {
        btn.textContent = aipChartCalibration.active && aipChartCalibration.targetIcao === key
            ? '❌ Kalibrierung abbrechen'
            : '🎯 Kalibrieren (2 Punkte)';
    });
}

function clearAipCalibrationMarkers() {
    if (!map || !Array.isArray(aipChartCalibration.mapMarkers)) return;
    aipChartCalibration.mapMarkers.forEach(m => {
        try { map.removeLayer(m); } catch (e) { }
    });
    aipChartCalibration.mapMarkers = [];
}

function resetAipCalibrationState() {
    clearAipCalibrationMarkers();
    if (map && aipPrevClosePopupOnClick !== null) {
        map.options.closePopupOnClick = aipPrevClosePopupOnClick;
    }
    aipPrevClosePopupOnClick = null;
    aipChartCalibration = {
        active: false,
        targetIcao: '',
        step: 0,
        imagePoints: [],
        mapPoints: [],
        mapMarkers: []
    };
    setAipOverlayPointerEvents(false);
}

function addAipCalibrationMapMarker(latlng, idx) {
    if (!map || !latlng) return;
    const style = AIP_CHART_CAL_MARKER_STYLE[idx] || AIP_CHART_CAL_MARKER_STYLE[0];
    const marker = L.circleMarker(latlng, {
        radius: 5,
        color: style.color,
        fillColor: style.fillColor,
        fillOpacity: 0.9,
        weight: 2,
        interactive: false
    }).addTo(map);
    aipChartCalibration.mapMarkers.push(marker);
}

function getAipCalibrationInstruction() {
    switch (aipChartCalibration.step) {
        case 0: return 'Kalibrierung: Punkt 1 auf dem Blatt anklicken.';
        case 1: return 'Kalibrierung: zugehörigen Punkt 1 auf der Karte anklicken.';
        case 2: return 'Kalibrierung: Punkt 2 auf dem Blatt anklicken.';
        case 3: return 'Kalibrierung: zugehörigen Punkt 2 auf der Karte anklicken.';
        default: return 'Kalibrierung läuft…';
    }
}

function readAipImagePointFromEvent(evt) {
    const img = getAipOverlayImageEl();
    const oe = evt && evt.originalEvent;
    if (!img || !oe || !Number.isFinite(oe.clientX) || !Number.isFinite(oe.clientY)) return null;
    const rect = img.getBoundingClientRect();
    const x = oe.clientX - rect.left;
    const y = oe.clientY - rect.top;
    const inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
    if (!inside || rect.width < 2 || rect.height < 2) return null;

    const naturalW = aipChartOverlayMeta?.naturalWidth || img.naturalWidth || rect.width;
    const naturalH = aipChartOverlayMeta?.naturalHeight || img.naturalHeight || rect.height;
    return {
        x: (x / rect.width) * naturalW,
        y: (y / rect.height) * naturalH
    };
}

function finishAipCalibration(successMsg = '') {
    const key = sanitizeAipIcaoKey(aipChartCalibration.targetIcao);
    resetAipCalibrationState();
    if (key) refreshAipOverlayPopupUi(key);
    if (key && successMsg) setAipOverlayStatus(key, successMsg, false);
}

function abortAipCalibration(errorMsg = '') {
    const key = sanitizeAipIcaoKey(aipChartCalibration.targetIcao || aipChartOverlayMeta?.icao || '');
    resetAipCalibrationState();
    if (key) {
        refreshAipOverlayPopupUi(key);
        if (errorMsg) setAipOverlayStatus(key, errorMsg, true);
    }
}

function finalizeAipCalibration() {
    if (!aipChartOverlayLayer || !aipChartOverlayMeta) {
        abortAipCalibration('Kalibrierung nicht möglich: Kein Overlay aktiv.');
        return;
    }
    if (aipChartCalibration.imagePoints.length !== 2 || aipChartCalibration.mapPoints.length !== 2) {
        abortAipCalibration('Kalibrierung unvollständig.');
        return;
    }
    const w = Number(aipChartOverlayMeta.naturalWidth);
    const h = Number(aipChartOverlayMeta.naturalHeight);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 2 || h < 2) {
        abortAipCalibration('Kalibrierung fehlgeschlagen (Bildgröße ungültig).');
        return;
    }

    const ip1 = aipChartCalibration.imagePoints[0];
    const ip2 = aipChartCalibration.imagePoints[1];
    const mp1 = aipChartCalibration.mapPoints[0];
    const mp2 = aipChartCalibration.mapPoints[1];
    const dx = ip2.x - ip1.x;
    const dy = ip2.y - ip1.y;
    if (Math.abs(dx) < 8 || Math.abs(dy) < 8) {
        abortAipCalibration('Kalibrierung: Punkte liegen zu nah beieinander.');
        return;
    }

    const lonScale = (mp2.lng - mp1.lng) / dx;
    const lonOffset = mp1.lng - lonScale * ip1.x;
    const latScale = (mp2.lat - mp1.lat) / dy;
    const latOffset = mp1.lat - latScale * ip1.y;

    const west = lonOffset;
    const east = lonScale * w + lonOffset;
    const north = latOffset;
    const south = latScale * h + latOffset;

    const s = Math.min(south, north);
    const n = Math.max(south, north);
    const wst = Math.min(west, east);
    const est = Math.max(west, east);
    if (n - s < 0.00001 || est - wst < 0.00001) {
        abortAipCalibration('Kalibrierung: Ergebnis unplausibel.');
        return;
    }

    const bounds = L.latLngBounds([s, wst], [n, est]);
    aipChartOverlayLayer.setBounds(bounds);
    patchAipChartSettings(aipChartOverlayMeta.icao, { bounds: encodeAipBounds(bounds) });
    finishAipCalibration('Kalibrierung gespeichert.');
}

function handleAipCalibrationMapClick(evt) {
    if (!aipChartCalibration.active) return false;
    const key = sanitizeAipIcaoKey(aipChartCalibration.targetIcao || aipChartOverlayMeta?.icao || '');
    if (!key) return true;
    if (!aipChartOverlayLayer || !aipChartOverlayMeta || aipChartOverlayMeta.icao !== key) {
        abortAipCalibration('Kalibrierung abgebrochen: Overlay nicht mehr aktiv.');
        return true;
    }
    const expectImagePoint = aipChartCalibration.step % 2 === 0;
    if (expectImagePoint) {
        const imgPoint = readAipImagePointFromEvent(evt);
        if (!imgPoint) {
            setAipOverlayStatus(key, 'Bitte direkt auf das Anflugblatt klicken.', true);
            return true;
        }
        aipChartCalibration.imagePoints.push(imgPoint);
        aipChartCalibration.step += 1;
        setAipOverlayStatus(key, getAipCalibrationInstruction(), false);
        return true;
    }

    if (!evt || !evt.latlng) {
        setAipOverlayStatus(key, 'Ungültiger Kartenpunkt.', true);
        return true;
    }
    const pairIdx = aipChartCalibration.mapPoints.length;
    aipChartCalibration.mapPoints.push({ lat: evt.latlng.lat, lng: evt.latlng.lng });
    addAipCalibrationMapMarker(evt.latlng, pairIdx);
    aipChartCalibration.step += 1;

    if (aipChartCalibration.step >= 4) {
        finalizeAipCalibration();
    } else {
        setAipOverlayStatus(key, getAipCalibrationInstruction(), false);
    }
    return true;
}

function computeAipFallbackBounds(naturalWidth, naturalHeight) {
    const center = (map && typeof map.getCenter === 'function') ? map.getCenter() : { lat: 51.0, lng: 10.0 };
    const h = Number(naturalHeight) > 0 ? Number(naturalHeight) : 1000;
    const w = Number(naturalWidth) > 0 ? Number(naturalWidth) : 1000;
    const ratio = Math.max(0.35, Math.min(4.0, w / h));
    const halfLat = 0.11;
    const lonScale = Math.max(0.2, Math.cos((center.lat || 0) * Math.PI / 180));
    const halfLon = (halfLat * ratio) / lonScale;
    return L.latLngBounds(
        [center.lat - halfLat, center.lng - halfLon],
        [center.lat + halfLat, center.lng + halfLon]
    );
}

function applyAipChartOverlay(dataUrl, bounds, opacity) {
    if (!map || !dataUrl) return;
    ensureAipOverlayPane();
    if (aipChartOverlayLayer) {
        try { map.removeLayer(aipChartOverlayLayer); } catch (e) { }
        aipChartOverlayLayer = null;
    }
    aipChartOverlayLayer = L.imageOverlay(dataUrl, bounds, {
        pane: 'aipChartPane',
        opacity: normalizeAipOpacity(opacity),
        interactive: false
    }).addTo(map);
    setAipOverlayPointerEvents(false);
}

async function ensurePdfJsReady() {
    if (window.pdfjsLib) {
        if (window.pdfjsLib.GlobalWorkerOptions) {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = AIP_PDFJS_CDN.worker;
        }
        return window.pdfjsLib;
    }
    await new Promise((resolve, reject) => {
        const existing = document.querySelector('script[data-aip-pdfjs="1"]');
        if (existing) {
            existing.addEventListener('load', () => resolve(), { once: true });
            existing.addEventListener('error', () => reject(new Error('PDF.js konnte nicht geladen werden.')), { once: true });
            return;
        }
        const script = document.createElement('script');
        script.src = AIP_PDFJS_CDN.lib;
        script.async = true;
        script.dataset.aipPdfjs = '1';
        script.onload = resolve;
        script.onerror = () => reject(new Error('PDF.js konnte nicht geladen werden.'));
        document.head.appendChild(script);
    });
    if (!window.pdfjsLib) throw new Error('PDF.js steht nicht zur Verfügung.');
    if (window.pdfjsLib.GlobalWorkerOptions) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = AIP_PDFJS_CDN.worker;
    }
    return window.pdfjsLib;
}

async function fetchAipFileViaProxy(fileUrl) {
    const proxyUrl = `${AIP_PROXY_BASE}/api/aip-chart/file?url=${encodeURIComponent(fileUrl)}`;
    const res = await fetch(proxyUrl);
    if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`Dateiabruf fehlgeschlagen (${res.status}) ${body || ''}`.trim());
    }
    const blob = await res.blob();
    const contentType = String(res.headers.get('content-type') || blob.type || '').toLowerCase();
    return { blob, contentType };
}

function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden.'));
        reader.readAsDataURL(blob);
    });
}

function readImageSizeFromDataUrl(dataUrl) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve({ width: img.naturalWidth || img.width, height: img.naturalHeight || img.height });
        img.onerror = () => reject(new Error('Bildgröße konnte nicht gelesen werden.'));
        img.src = dataUrl;
    });
}

async function renderPdfBlobToImageData(pdfBlob) {
    const lib = await ensurePdfJsReady();
    const bytes = new Uint8Array(await pdfBlob.arrayBuffer());
    const loadingTask = lib.getDocument({ data: bytes });
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 2.0 });
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    const dataUrl = canvas.toDataURL('image/png');
    return { dataUrl, width: canvas.width, height: canvas.height };
}

async function resolveAipChartSource(icao, countryCode = '') {
    const key = sanitizeAipIcaoKey(icao);
    if (!key) throw new Error('ICAO fehlt.');
    const url = `${AIP_PROXY_BASE}/api/aip-chart/resolve?icao=${encodeURIComponent(key)}&country=${encodeURIComponent(String(countryCode || '').toUpperCase())}`;
    const res = await fetch(url);
    let payload = null;
    try { payload = await res.json(); } catch (e) { }
    if (!res.ok || !payload || payload.ok !== true) {
        const errCode = payload?.errorCode || `http_${res.status}`;
        throw new Error(`AIP-Quelle nicht verfügbar (${errCode}).`);
    }
    if (!payload.chartUrl || !payload.chartKind) {
        throw new Error(`AIP-Quelle ohne Chart-Link (${payload.errorCode || 'not_found'}).`);
    }
    return payload;
}

function persistAipOverlayState(icao, patch) {
    const key = sanitizeAipIcaoKey(icao);
    if (!key) return;
    patchAipChartSettings(key, patch);
}

window.loadAipChartOverlay = async function(icao, countryCode = '') {
    if (!map) return;
    const key = sanitizeAipIcaoKey(icao);
    if (!key) return;
    if (aipChartBusy) {
        setAipOverlayStatus(key, 'AIP-Overlay lädt bereits…', false);
        return;
    }
    if (aipChartCalibration.active) abortAipCalibration('');
    aipChartBusy = true;
    setAipOverlayStatus(key, 'AIP-Overlay wird geladen…', false);

    try {
        const resolved = await resolveAipChartSource(key, countryCode);
        const fetched = await fetchAipFileViaProxy(resolved.chartUrl);

        let imageData = null;
        if (resolved.chartKind === 'image' || fetched.contentType.startsWith('image/')) {
            const dataUrl = await blobToDataUrl(fetched.blob);
            const size = await readImageSizeFromDataUrl(dataUrl);
            imageData = { dataUrl, width: size.width, height: size.height, chartKind: 'image' };
        } else if (resolved.chartKind === 'pdf' || fetched.contentType.includes('pdf')) {
            const rendered = await renderPdfBlobToImageData(fetched.blob);
            imageData = { ...rendered, chartKind: 'pdf' };
        } else {
            throw new Error('Unbekanntes AIP-Format.');
        }

        const saved = getAipChartSettings(key);
        const savedBounds = decodeAipStoredBounds(saved?.bounds);
        const bounds = savedBounds || computeAipFallbackBounds(imageData.width, imageData.height);
        const opacity = getAipCurrentOpacity(key);

        applyAipChartOverlay(imageData.dataUrl, bounds, opacity);
        aipChartOverlayMeta = {
            icao: key,
            countryCode: String(countryCode || '').toUpperCase(),
            chartKind: imageData.chartKind,
            chartUrl: resolved.chartUrl,
            sourcePage: resolved.sourcePage || '',
            dfsLink: resolved.dfsLink || '',
            title: resolved.title || '',
            naturalWidth: imageData.width,
            naturalHeight: imageData.height,
            opacity: normalizeAipOpacity(opacity)
        };

        persistAipOverlayState(key, {
            opacity: aipChartOverlayMeta.opacity,
            chartKind: aipChartOverlayMeta.chartKind,
            chartUrl: aipChartOverlayMeta.chartUrl,
            sourcePage: aipChartOverlayMeta.sourcePage,
            dfsLink: aipChartOverlayMeta.dfsLink
        });
        refreshAipOverlayPopupUi(key);
        setAipOverlayStatus(key, `Overlay aktiv (${Math.round(aipChartOverlayMeta.opacity * 100)}%)`, false);
    } catch (e) {
        const msg = (e && e.message) ? e.message : 'Overlay konnte nicht geladen werden.';
        setAipOverlayStatus(key, msg, true);
    } finally {
        aipChartBusy = false;
    }
};

window.setAipChartOpacity = function(value, icao = '') {
    const opacity = normalizeAipOpacity(value);
    const requestedKey = sanitizeAipIcaoKey(icao);
    const key = requestedKey || sanitizeAipIcaoKey(aipChartOverlayMeta?.icao || '');
    if (aipChartOverlayLayer && typeof aipChartOverlayLayer.setOpacity === 'function') {
        if (!requestedKey || (aipChartOverlayMeta && aipChartOverlayMeta.icao === requestedKey)) {
            aipChartOverlayLayer.setOpacity(opacity);
        }
    }
    if (aipChartOverlayMeta && (!requestedKey || aipChartOverlayMeta.icao === requestedKey)) {
        aipChartOverlayMeta.opacity = opacity;
    }
    if (key) persistAipOverlayState(key, { opacity });
    if (key) {
        refreshAipOverlayPopupUi(key);
        if (aipChartOverlayMeta && aipChartOverlayMeta.icao === key) {
            setAipOverlayStatus(key, `Overlay aktiv (${Math.round(opacity * 100)}%)`, false);
        } else {
            setAipOverlayStatus(key, `Transparenz gespeichert (${Math.round(opacity * 100)}%)`, false);
        }
    }
};

window.clearAipChartOverlay = function() {
    const key = sanitizeAipIcaoKey(aipChartOverlayMeta?.icao || aipChartCalibration.targetIcao || '');
    if (aipChartOverlayLayer && map) {
        try { map.removeLayer(aipChartOverlayLayer); } catch (e) { }
    }
    aipChartOverlayLayer = null;
    aipChartOverlayMeta = null;
    abortAipCalibration('');
    if (key) {
        refreshAipOverlayPopupUi(key);
        setAipOverlayStatus(key, 'Overlay aus', false);
    }
};

window.startAipChartCalibration = function(icao = '') {
    const key = sanitizeAipIcaoKey(icao || aipChartOverlayMeta?.icao || '');
    if (aipChartCalibration.active) {
        abortAipCalibration('Kalibrierung abgebrochen.');
        return;
    }
    if (!aipChartOverlayLayer || !aipChartOverlayMeta || !key || aipChartOverlayMeta.icao !== key) {
        setAipOverlayStatus(key || '---', 'Bitte zuerst Overlay laden.', true);
        return;
    }
    aipChartCalibration.active = true;
    aipChartCalibration.targetIcao = key;
    aipChartCalibration.step = 0;
    aipChartCalibration.imagePoints = [];
    aipChartCalibration.mapPoints = [];
    clearAipCalibrationMarkers();
    if (map) {
        aipPrevClosePopupOnClick = map.options.closePopupOnClick;
        map.options.closePopupOnClick = false;
    }
    setAipOverlayPointerEvents(true);
    refreshAipOverlayPopupUi(key);
    setAipOverlayStatus(key, getAipCalibrationInstruction(), false);
};

// for…in on the ~80k-key airport object enumerates every key in Safari before the first
// iteration: remember a non-empty database by identity (it is only replaced or nulled).
let gaNonEmptyAirportDb = null;
function hasGlobalAirportsForMapClicks() {
    if (typeof globalAirports !== 'object' || !globalAirports) return false;
    if (globalAirports === gaNonEmptyAirportDb) return true;
    for (const _airportKey in globalAirports) { gaNonEmptyAirportDb = globalAirports; return true; }
    return false;
}

// 1° grid over an airport database, so viewport lookups touch a few hundred entries instead
// of every airport on each pan (Safari recording 26.11.2026). Rebuilt when the database object
// changes or app.js adds entries in place (window.gaInvalidateAirportGridIndex).
const GA_AIRPORT_GRID_MAX_PAD_DEG = 0.4;
const GA_AIRPORT_GRID_MAX_CELLS = 2500;
let gaAirportGrid = { db: null, version: -1, cells: null };
let gaAirportGridVersion = 0;
window.gaInvalidateAirportGridIndex = function() { gaAirportGridVersion += 1; };
function gaAirportGridFor(database) {
    if (gaAirportGrid.db === database && gaAirportGrid.version === gaAirportGridVersion) return gaAirportGrid.cells;
    const cells = new Map();
    let rank = 0;
    for (const key in database) {
        const airport = database[key];
        const lat = Number(airport?.lat);
        const lon = Number(airport?.lon ?? airport?.lng);
        rank += 1;
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        const cellKey = `${Math.floor(lat)}|${Math.floor(lon)}`;
        let cell = cells.get(cellKey);
        if (!cell) cells.set(cellKey, cell = []);
        cell.push([rank, key]);
    }
    gaAirportGrid = { db: database, version: gaAirportGridVersion, cells };
    return cells;
}
// Subset of the database around the bounds, keys in the database's own order (the callers'
// first-wins de-duplication stays the same). Falls back to the full database for huge views.
function gaAirportsNearBounds(database, bounds) {
    if (!database || typeof database !== 'object' || !bounds) return database;
    const west = Number(bounds.west), south = Number(bounds.south);
    const east = Number(bounds.east), north = Number(bounds.north);
    if (![west, south, east, north].every(Number.isFinite) || east <= west || north <= south) return database;
    const lat0 = Math.floor(south - GA_AIRPORT_GRID_MAX_PAD_DEG), lat1 = Math.floor(north + GA_AIRPORT_GRID_MAX_PAD_DEG);
    const lon0 = Math.floor(west - GA_AIRPORT_GRID_MAX_PAD_DEG), lon1 = Math.floor(east + GA_AIRPORT_GRID_MAX_PAD_DEG);
    if ((lat1 - lat0 + 1) * (lon1 - lon0 + 1) > GA_AIRPORT_GRID_MAX_CELLS) return database;
    const cells = gaAirportGridFor(database);
    const hits = [];
    for (let la = lat0; la <= lat1; la++) {
        for (let lo = lon0; lo <= lon1; lo++) {
            const cell = cells.get(`${la}|${lo}`);
            if (cell) for (const hit of cell) hits.push(hit);
        }
    }
    hits.sort((x, y) => x[0] - y[0]);
    const subset = {};
    for (const hit of hits) subset[hit[1]] = database[hit[1]];
    return subset;
}

function getAirportDatabaseForMapClicks() {
    if (hasGlobalAirportsForMapClicks()) return globalAirports;
    if (
        storedAirportOverlayState?.items
        && typeof storedAirportOverlayState.items === 'object'
    ) {
        for (const _airportKey in storedAirportOverlayState.items) {
            return storedAirportOverlayState.items;
        }
    }
    return null;
}

async function ensureGlobalAirportsForMapClicks() {
    if (hasGlobalAirportsForMapClicks()) {
        if (snapMode && map) mergeGlobalAirportSnapEntries();
        return true;
    }
    if (typeof loadGlobalAirports !== 'function') return false;
    try {
        await loadGlobalAirports();
    } catch (_) {
        return false;
    }
    if (hasGlobalAirportsForMapClicks() && snapMode && map) {
        mergeGlobalAirportSnapEntries();
    }
    return hasGlobalAirportsForMapClicks();
}

window.removeRouteWaypoint = function(index) {
    if (window.gaNavigationEdit?.({ action: 'remove', index })) return;
    // POI-specific legacy editing remains in its existing path.
    routeWaypoints.splice(index, 1); renderMainRoute();
};
window.gaGetNavigationRoute = () => routeWaypoints;
// Ziel des Freiflug-Passagiers vom Tracker (Etappe 6): nur Anzeige, keine Route, kein Cloud-Feld.
let companionGoalLayer = null;
let companionGoalKey = '';
window.gaRenderCompanionGoal = function(goal) {
    const ok = goal && Number.isFinite(Number(goal.lat)) && Number.isFinite(Number(goal.lon));
    const key = ok ? [goal.id || '', goal.name || '', goal.lat, goal.lon].join('|') : '';
    if (typeof map === 'undefined' || !map || key === companionGoalKey) return;
    companionGoalKey = key;
    if (companionGoalLayer) { try { map.removeLayer(companionGoalLayer); } catch (_) {} }
    companionGoalLayer = null;
    if (!key) return;
    const at = [Number(goal.lat), Number(goal.lon)];
    const label = document.createElement('span');
    label.textContent = `${_mapUiPhrase('Ziel')}: ${String(goal.name || '').slice(0, 100)}`;
    const ring = L.circleMarker(at, { radius: 9, color: '#ffffff', weight: 3, fillColor: '#1fa45a', fillOpacity: 1, bubblingMouseEvents: false });
    const core = L.circleMarker(at, { radius: 3, color: '#ffffff', weight: 0, fillColor: '#ffffff', fillOpacity: 1, interactive: false });
    ring.bindTooltip(label, { direction: 'top', opacity: 0.95, offset: [0, -8] });
    ring.on('click', () => ring.openTooltip());
    companionGoalLayer = L.layerGroup([ring, core]).addTo(map);
};
let navigationApplying = false;
window.gaApplyNavigationRoute = function(nav) {
    if (navigationApplying) return;
    const detour = mapDetourState();
    // Tracker-Umweg: im Vordergrund fliegen, Missionsroute blass dahinter.
    if (nav.detour === true) {
        if (nav.points.length < 2) return;
        const next = normalizeMapRouteWaypoints(nav.points);
        const missionRoute = Array.isArray(nav.missionPoints) && nav.missionPoints.length >= 2 ? nav.missionPoints : null;
        if (detour?.id === nav.id && JSON.stringify(normalizeMapRouteWaypoints(routeWaypoints)) === JSON.stringify(next)
            && (!missionRoute || JSON.stringify(detour.missionRoute) === JSON.stringify(mapDetourClone(missionRoute)))) return;
        navigationApplying = true;
        try {
            enterMapDetour(next, { id: nav.id, source: 'tracker', missionId: nav.missionId || undefined,
                missionRoute: missionRoute || undefined, fit: detour?.id !== nav.id });
        } finally { navigationApplying = false; }
        return;
    }
    if (detour && nav.runId) {
        navigationApplying = true;
        try {
            // Tracker hat den Umweg beendet (Route Reset, anderes Gerät): zurück zur Missionsroute.
            if (detour.source === 'tracker') leaveMapDetour({ missionRoute: nav.points.length >= 2 ? nav.points : undefined });
            // Lokaler Umweg: Änderungen der Missionsroute landen nur in der blassen Route.
            else if (nav.points.length >= 2) {
                window.gaSetMissionRouteWaypoints(nav.points);
                if (window.gaNavigationDetourAvailable?.()) pushLocalDetourToTracker();
            }
        } finally { navigationApplying = false; }
        return;
    }
    if (nav.points.length < 2) return;
    let next = normalizeMapRouteWaypoints(nav.points);
    // Kennt der Tracker die Hoehen der Teilstrecken noch nicht, bleiben die bisherigen erhalten.
    if (window.GAMapRouteEditCore?.carryLegAlts) next = window.GAMapRouteEditCore.carryLegAlts(routeWaypoints, next);
    if (JSON.stringify(normalizeMapRouteWaypoints(routeWaypoints)) === JSON.stringify(next)) return;
    navigationApplying = true;
    try {
        routeWaypoints = next;
        if (!nav.runId) {
            currentStartICAO = nav.context.departureIcao;
            currentDestICAO = nav.context.destinationIcao;
            currentSName = next[0].name || currentStartICAO;
            currentDName = next[next.length - 1].name || currentDestICAO;
            if (!currentMissionData) currentMissionData = { mission: 'Privater Flug', freeflightOnly: true, routeOnly: true, noMissionRuntime: true };
            currentMissionData.start = currentStartICAO; currentMissionData.dest = currentDestICAO;
        }
        renderMainRoute();
        // Ausflug mit dem Passagier: Briefing ins Briefing-Fenster (companion-trip-offers.js).
        if (!nav.runId && nav.briefing?.companionTrip) window.gaCompanionTripRouteApplied?.(nav);
    } finally { navigationApplying = false; }
};

function normalizeMapRouteWaypoint(point) {
    if (!point) return null;
    const lat = Array.isArray(point) ? Number(point[0]) : Number(point.lat);
    const lng = Array.isArray(point)
        ? Number(point[1])
        : Number(point.lng ?? point.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    const out = { lat, lng };
    if (typeof point.name === 'string' && point.name.trim()) out.name = point.name.trim();
    if (typeof point.icao === 'string' && point.icao.trim()) out.icao = point.icao.trim().toUpperCase();
    if (point.isPOI === true) out.isPOI = true;
    if (point.isPoiChainEndpoint === true) out.isPoiChainEndpoint = true;
    if (point.isPoiChainReturnHome === true) out.isPoiChainReturnHome = true;
    if (point.poiChainPointId) out.poiChainPointId = String(point.poiChainPointId).trim();
    if (typeof point.rppAirportIcao === 'string' && point.rppAirportIcao.trim()) out.rppAirportIcao = point.rppAirportIcao.trim();
    const legAlt = window.GAMapRouteEditCore?.legAltFt?.(point.legAltFt);
    if (legAlt !== null && legAlt !== undefined) out.legAltFt = legAlt;
    return out;
}

function normalizeMapRouteWaypoints(points) {
    if (!Array.isArray(points)) return [];
    return points.map(normalizeMapRouteWaypoint).filter(Boolean);
}

function routeBoundsFromWaypoints(points = routeWaypoints) {
    if (typeof L === 'undefined') return null;
    const latLngs = normalizeMapRouteWaypoints(points).map(p => [p.lat, p.lng]);
    return latLngs.length >= 1 ? L.latLngBounds(latLngs) : null;
}

function fitMapToRouteWaypoints(padding = [40, 40]) {
    if (!map) initMapBase();
    if (!map) return false;
    const bounds = routeBoundsFromWaypoints(routeWaypoints);
    if (!bounds || !bounds.isValid()) return false;
    map.fitBounds(bounds, { padding });
    return true;
}

function handleRouteHitBoxClick(e) {
    if (measureMode) return;
    const bestIndex = window.GAMapRouteEditCore.insertionIndex(routeWaypoints, e.latlng, (a, b) =>
        map.distance([a.lat, a.lng ?? a.lon], [b.lat, b.lng ?? b.lon]));
    const edit = { action: 'insert', index: bestIndex, point: { lat: e.latlng.lat, lng: e.latlng.lng } };
    if (window.gaNavigationEdit?.(edit)) return;
    routeWaypoints = window.GAMapRouteEditCore.apply(routeWaypoints, edit);
    renderMainRoute();
}

function ensureMainRoutePane() {
    if (!map || typeof L === 'undefined') return null;
    const name = 'mainRoutePane';
    let pane = map.getPane(name);
    if (!pane && typeof map.createPane === 'function') pane = map.createPane(name);
    if (pane) {
        pane.style.zIndex = '590';
        pane.style.pointerEvents = 'auto';
    }
    return name;
}

function mainRouteRenderer() {
    if (!map || typeof L === 'undefined' || typeof L.svg !== 'function') return null;
    const paneName = ensureMainRoutePane();
    if (!window._gaMainRouteSvgRenderer || window._gaMainRouteSvgRenderer._map !== map) {
        window._gaMainRouteSvgRenderer = L.svg({ pane: paneName || undefined, padding: 0.5 });
    }
    return window._gaMainRouteSvgRenderer;
}

function mainRouteLineOptions(lowFpsMode = false) {
    const paneName = ensureMainRoutePane();
    const renderer = mainRouteRenderer();
    return {
        pane: paneName || undefined,
        renderer: renderer || undefined,
        color: mapDetourState() ? '#00c8ff' : '#ff4444',
        opacity: 1,
        weight: 7,
        lineCap: 'round',
        lineJoin: 'round',
        dashArray: lowFpsMode ? null : '10,10',
        className: 'animated-route-line',
        interactive: false
    };
}

function mainRouteHitBoxOptions() {
    const paneName = ensureMainRoutePane();
    const renderer = mainRouteRenderer();
    return {
        pane: paneName || undefined,
        renderer: renderer || undefined,
        color: '#ff4444',
        weight: 44,
        opacity: 0,
        interactive: true,
        bubblingMouseEvents: false
    };
}

function resetMainRouteVectorLayers() {
    if (!map) return;
    if (polyline) {
        try { map.removeLayer(polyline); } catch (_) {}
        polyline = null;
    }
    if (window.hitBoxPolyline) {
        try { map.removeLayer(window.hitBoxPolyline); } catch (_) {}
        window.hitBoxPolyline = null;
    }
}

function buildMainRoutePolylineLatLngs(points = routeWaypoints) {
    const list = Array.isArray(points) ? points : [];
    if (list.length < 2) return list;
    const segments = [];
    let current = [];
    for (let idx = 0; idx < list.length - 1; idx++) {
        const p1 = list[idx];
        const p2 = list[idx + 1];
        if (!routeLegShouldRenderOnMainMap(p1, p2)) {
            if (current.length >= 2) segments.push(current);
            current = [];
            continue;
        }
        if (!current.length) current.push(p1);
        current.push(p2);
    }
    if (current.length >= 2) segments.push(current);
    if (!segments.length) return list;
    return segments.length === 1 ? segments[0] : segments;
}

function rebuildMainRouteVectorLayers() {
    if (!map) initMapBase();
    if (!map || !Array.isArray(routeWaypoints) || routeWaypoints.length < 2) return;
    routeWaypoints = normalizeMapRouteWaypoints(routeWaypoints);
    resetMainRouteVectorLayers();
    const lowFpsMode = window.isLowFpsMode && window.isLowFpsMode();
    const visualRoute = buildMainRoutePolylineLatLngs(routeWaypoints);
    polyline = L.polyline(visualRoute, mainRouteLineOptions(lowFpsMode)).addTo(map);
    window.hitBoxPolyline = L.polyline(visualRoute, mainRouteHitBoxOptions()).addTo(map);
    window.hitBoxPolyline.on('click', handleRouteHitBoxClick);
    if (typeof polyline.bringToFront === 'function') polyline.bringToFront();
    if (polyline && typeof polyline.redraw === 'function') polyline.redraw();
    if (window.hitBoxPolyline && typeof window.hitBoxPolyline.redraw === 'function') window.hitBoxPolyline.redraw();
}

window.gaScheduleRouteMapLayoutRefresh = function(reason = 'route', options = {}) {
    const delays = [0, 120, 420, 900, 1600];
    const fitRoute = !(options && options.fitRoute === false);
    const preserveView = !fitRoute || !!(options && options.preserveView === true);
    if (typeof window.vpResumeMapProfile === 'function') {
        window.vpResumeMapProfile(`route:${reason}`);
    }
    if (Array.isArray(window._routeMapLayoutRefreshTimers)) {
        window._routeMapLayoutRefreshTimers.forEach(timerId => clearTimeout(timerId));
    }
    window._routeMapLayoutRefreshTimers = delays.map(delay => (
        setTimeout(() => {
            try {
                if (!map) initMapBase();
                if (!map) return;
                if (typeof map.stop === 'function') map.stop();
                const originalCenter = preserveView && typeof map.getCenter === 'function' ? map.getCenter() : null;
                const originalZoom = preserveView && typeof map.getZoom === 'function' ? map.getZoom() : null;
                map.invalidateSize({ pan: !preserveView, animate: false });
                if (fitRoute) fitMapToRouteWaypoints([40, 40]);
                rebuildMainRouteVectorLayers();
                if (fitRoute) fitMapToRouteWaypoints([40, 40]);
                if (preserveView && originalCenter && Number.isFinite(Number(originalZoom)) && typeof map.setView === 'function') {
                    map.setView(originalCenter, originalZoom, { animate: false });
                }
                if (typeof renderMapProfile === 'function' && typeof vpMapProfileVisible !== 'undefined' && vpMapProfileVisible) {
                    renderMapProfile();
                }
            } catch (err) {
                console.warn('[RouteMap] Layout refresh failed', reason, err);
            }
        }, delay)
    ));
    if (typeof updateMiniMap === 'function') updateMiniMap();
};

// Zielroute für Route Reset: die Dispatch-Route; ohne gemerkte Route nur Start und Ziel.
function routeResetTargetPoints() {
    const baseline = window.gaGetRouteResetBaseline?.();
    if (baseline) return normalizeMapRouteWaypoints(baseline);
    if (!Array.isArray(routeWaypoints) || routeWaypoints.length < 2) return null;
    return [routeWaypoints[0], routeWaypoints[routeWaypoints.length - 1]];
}

function routeResetConfirmText(current, target) {
    const key = p => `${Number(p?.lat).toFixed(5)},${Number(p?.lng ?? p?.lon).toFixed(5)}`;
    const targetKeys = new Set(target.map(key));
    const removed = current.filter(p => !targetKeys.has(key(p))).length;
    const detail = removed === 1
        ? _mapUiPhrase('1 eigener Wegpunkt wird entfernt.')
        : (removed > 1 ? _mapUiText('map.routeReset.removedMany', '{removed} eigene Wegpunkte werden entfernt.', { removed }) : _mapUiPhrase('Verschobene Wegpunkte werden zurückgesetzt.'));
    return `${_mapUiPhrase('Route auf den Dispatch-Stand zurücksetzen?')}\n${detail}`;
}

function resetMainRoute() {
    // Umweg: Route Reset beendet nur den Umweg, die Missionsroute wird wieder normal.
    const detour = mapDetourState();
    if (detour) {
        if (!window.confirm(_mapUiPhrase('Umweg beenden und zurück zur Missionsroute?'))) return;
        if (detour.source === 'tracker' && window.gaNavigationEdit?.({ action: 'reset' })) return;
        leaveMapDetour();
        if (typeof showMapToast === 'function') showMapToast(_mapUiPhrase('Zurück zur Missionsroute'));
        return;
    }
    const target = routeResetTargetPoints();
    const current = Array.isArray(routeWaypoints) ? routeWaypoints : [];
    if (!target || mainRouteProfileRefreshKey(target) === mainRouteProfileRefreshKey(current)) {
        fitMapToRouteWaypoints([40, 40]);
        if (typeof showMapToast === 'function') showMapToast('Route entspricht dem Dispatch-Stand');
        return;
    }
    if (!window.confirm(routeResetConfirmText(current, target))) return;
    if (window.gaNavigationEdit?.({ action: 'reset', points: target })) return;
    if (typeof window.clearPinnedFlightReplay === 'function') window.clearPinnedFlightReplay();
    routeWaypoints = target;
    renderMainRoute();
    fitMapToRouteWaypoints([40, 40]);
}

function mainRouteProfileRefreshKey(points = routeWaypoints) {
    if (!Array.isArray(points)) return '';
    return points
        .map(p => [
            (Number(p?.lat) || 0).toFixed(6),
            (Number(p?.lng ?? p?.lon) || 0).toFixed(6),
            String(p?.icao || '').trim().toUpperCase(),
            String(p?.name || '').trim(),
            Number.isFinite(Number(p?.altFt ?? p?.alt)) ? Math.round(Number(p?.altFt ?? p?.alt)) : '',
            p?.isPOI === true ? 'poi' : '',
            String(p?.poiChainPointId || '').trim()
        ].join(','))
        .join('|');
}

function scheduleMainRouteProfileReload(reason = 'route-render') {
    if (window.routeProfileRefreshTimeout) {
        clearTimeout(window.routeProfileRefreshTimeout);
        window.routeProfileRefreshTimeout = null;
    }
    if (window._mainRouteProfileRefreshTimeout) clearTimeout(window._mainRouteProfileRefreshTimeout);

    window._mainRouteProfileRefreshTimeout = setTimeout(() => {
        window._mainRouteProfileRefreshTimeout = null;
        const board = document.getElementById('mapTableOverlay');
        const boardActive = !!(board && board.classList.contains('active'));

        if (typeof window.vpHardReloadRouteProfile === 'function') {
            window.vpHardReloadRouteProfile(reason);
        } else if (boardActive && typeof window.vpEnsureMapProfileVisible === 'function') {
            window.vpEnsureMapProfileVisible(reason);
        } else if (typeof triggerVerticalProfileUpdate === 'function') {
            triggerVerticalProfileUpdate();
        } else if (typeof renderMapProfile === 'function') {
            renderMapProfile();
        }
        if (boardActive && typeof window.gaScheduleRouteMapLayoutRefresh === 'function') {
            window.gaScheduleRouteMapLayoutRefresh(reason, { fitRoute: false, preserveView: true });
        } else if (boardActive && typeof renderMapProfile === 'function') {
            renderMapProfile();
        }
        if (window.gaDebugPush) {
            window.gaDebugPush('profile', 'Main route profile reload fired', { reason, hardReload: typeof window.vpHardReloadRouteProfile === 'function' });
        }
    }, 120);
}

function reloadRouteProfileNow(reason = 'route-update') {
    if (typeof window.vpHardReloadRouteProfile === 'function') {
        window.vpHardReloadRouteProfile(reason);
    } else if (typeof triggerVerticalProfileUpdate === 'function') {
        triggerVerticalProfileUpdate();
    } else if (typeof renderMapProfile === 'function') {
        renderMapProfile();
    }
}

function ensureRouteProfileVisibleAndReload(reason = 'route-update') {
    const board = document.getElementById('mapTableOverlay');
    const boardActive = !!(board && board.classList.contains('active'));
    if (boardActive && typeof window.vpEnsureMapProfileVisible === 'function' && typeof window.vpHardReloadRouteProfile !== 'function') {
        window.vpEnsureMapProfileVisible(reason);
    } else {
        reloadRouteProfileNow(reason);
    }
    if (boardActive && typeof window.gaScheduleRouteMapLayoutRefresh === 'function') {
        window.gaScheduleRouteMapLayoutRefresh(reason);
    } else if (typeof renderMapProfile === 'function') {
        renderMapProfile();
    }
}

function scheduleRouteProfileReloadSoon(reason = 'route-update') {
    if (window._mainRouteProfileRefreshTimeout) {
        clearTimeout(window._mainRouteProfileRefreshTimeout);
    }
    window._mainRouteProfileRefreshTimeout = setTimeout(() => {
        window._mainRouteProfileRefreshTimeout = null;
        ensureRouteProfileVisibleAndReload(reason);
    }, 120);
}

function runMainRoutePostUpdate(label, fn) {
    try {
        fn();
    } catch (err) {
        console.warn(`[RouteMap] ${label} update failed`, err);
    }
}

function notifyMainRouteChanged(reason = 'route-render') {
    if (!Array.isArray(routeWaypoints)) return;
    const routeKey = mainRouteProfileRefreshKey(routeWaypoints);
    const routeChanged = window._lastMainRouteProfileRefreshKey !== routeKey;
    window._lastMainRouteProfileRefreshKey = routeKey;
    if (typeof _syncCurrentMissionRouteFromMap === 'function') {
        try {
            _syncCurrentMissionRouteFromMap();
        } catch (err) {
            console.warn('[RouteMap] Mission route sync failed', err);
        }
    }
    window.vpBgNeedsUpdate = true;
    if (routeChanged) {
        window._lastVpRouteKey = null;
        window._lastLmRouteKey = null;
        window._lastObsRouteKey = null;
        window._lastWetterRouteKey = null;
        window._lastWetterCoverageKey = null;
        window._lastWetterRouteNm = 0;
        if (typeof window.gaPushMissionAuthorityRoute === 'function') {
            window.gaPushMissionAuthorityRoute(reason);
        }
    }
    if (routeWaypoints.length < 2) return;
    scheduleMainRouteProfileReload(reason);
    if (typeof scheduleRouteDerivedDataRefresh === 'function') {
        scheduleRouteDerivedDataRefresh({ profileDelayMs: 900, airspaceDelayMs: 800, profileDuringBusy: true });
    }
    if (window.gaDebugPush) {
        window.gaDebugPush('profile', 'Main route render scheduled profile refresh', { reason, routeKey, routeChanged, fallbackProfileDelayMs: 900 });
    }
}

function renderMainRoute() {
    if (!map) initMapBase();
    routeWaypoints = normalizeMapRouteWaypoints(routeWaypoints);
    const _routeKey = Array.isArray(routeWaypoints)
        ? routeWaypoints.map(p => `${(p.lat || 0).toFixed(5)},${((p.lng || p.lon) || 0).toFixed(5)}`).join('|')
        : '';
    if (window._lastReplayRouteKey !== _routeKey) {
        if (typeof window.clearPinnedFlightReplay === 'function') window.clearPinnedFlightReplay();
        window._lastReplayRouteKey = _routeKey;
    }
    window.vpBgNeedsUpdate = true;
    routeMarkers.forEach(m => map.removeLayer(m));
    routeMarkers = [];
    clearRouteLegLabels();

    if (routeWaypoints.length === 0) {
        if (polyline) { map.removeLayer(polyline); polyline = null; }
        if (window.hitBoxPolyline) { map.removeLayer(window.hitBoxPolyline); window.hitBoxPolyline = null; }
        refreshMapDetourDecor();
        return;
    }

    const lowFpsMode = window.isLowFpsMode && window.isLowFpsMode();
    const expectedRenderer = mainRouteRenderer();
    if (polyline && expectedRenderer && polyline.options?.renderer !== expectedRenderer) {
        resetMainRouteVectorLayers();
    }
    if (!polyline) {
        polyline = L.polyline(buildMainRoutePolylineLatLngs(routeWaypoints), mainRouteLineOptions(lowFpsMode)).addTo(map);
    } else {
        polyline.setLatLngs(buildMainRoutePolylineLatLngs(routeWaypoints));
        if (typeof polyline.setStyle === 'function') {
            polyline.setStyle(mainRouteLineOptions(lowFpsMode));
        }
    }
    if (typeof polyline.bringToFront === 'function') polyline.bringToFront();

    if (!window.hitBoxPolyline) {
        window.hitBoxPolyline = L.polyline(buildMainRoutePolylineLatLngs(routeWaypoints), mainRouteHitBoxOptions()).addTo(map);
        window.hitBoxPolyline.on('click', handleRouteHitBoxClick);
    } else {
        window.hitBoxPolyline.setLatLngs(buildMainRoutePolylineLatLngs(routeWaypoints));
        if (typeof window.hitBoxPolyline.setStyle === 'function') {
            window.hitBoxPolyline.setStyle(mainRouteHitBoxOptions());
        }
    }

    routeWaypoints.forEach((latlng, index) => {
        let isStart = (index === 0), isDest = (index === routeWaypoints.length - 1 && routeWaypoints.length > 1);
        let isPOI = routeWaypoints[index].isPOI === true;

        let icon = isStart ? startIcon : (isDest ? destIcon : (isPOI ? poiIcon : wpIcon));
        // Wir erlauben das Draggen von POIs und Wegpunkten. Start/Dest bleiben fix.
        let draggable = (!isStart && !isDest && !measureMode);
        // POI Marker immer nach vorne holen (Z-Index), damit er nicht hinter der Linie verschwindet
        let marker = L.marker(latlng, {
            icon: icon,
            draggable: draggable,
            interactive: !measureMode,
            riseOnHover: true,
            zIndexOffset: isPOI ? 3500 : 3000
        }).addTo(map);

        if (isStart || isDest) {
            bindRouteAirportPopup(marker, isStart, latlng);
        } else if (isPOI) {
            // POIs bekommen ein spezielles lila Popup ohne Löschen-Button (da es das Missionsziel ist)
            marker.bindPopup(`<div style="text-align:center; color:#b266ff;"><b>${gaEscapeHtml(routeWaypoints[index].name)}</b></div>`);
        } else {
            let wpName = routeWaypoints[index].name ? `<b>${gaEscapeHtml(routeWaypoints[index].name)}</b>` : `<b>Wegpunkt</b>`;
            const wpAirport = findNearestAirport(L.latLng(latlng.lat, latlng.lng || latlng.lon), getAirportTapRadiusPx(18));
            const infoBtn = wpAirport
                ? `<button onclick="openRouteWaypointAirportInfo(${index})" style="margin-top:5px; margin-right:4px; background:#235ea7; color:#fff; border:none; padding:4px 8px; cursor:pointer; border-radius:2px;">ℹ️ Info</button>`
                : '';
            marker.bindPopup(window.GAMapRouteEditCore.popup(routeWaypoints[index].name, index, infoBtn));
        }

        if (draggable) {
            marker.on('dragstart', () => { window.gaNavigationDragging = true; });
            marker.on('drag', function (e) {
                if (snapMode) {
                    const closest = window.GAMapRouteEditCore.snap(e.latlng, cachedNavData,
                        p => map.latLngToLayerPoint([p.lat, p.lng ?? p.lon]));
                    marker.setLatLng(closest ? [closest.lat, closest.lng] : e.latlng);
                }
            });

        marker.on('drag', function (e) {
            if (polyline) {
                const latlngs = polyline.getLatLngs();
                const isSegmentedRoute = Array.isArray(latlngs?.[0]);
                if (isSegmentedRoute) {
                    renderMainRoute();
                } else {
                    latlngs[index] = marker.getLatLng();
                    polyline.setLatLngs(latlngs);
                    if (typeof window.hitBoxPolyline !== 'undefined' && window.hitBoxPolyline) {
                        window.hitBoxPolyline.setLatLngs(latlngs);
                    }
                }
                scheduleWeatherMarkerDodging(true);
            }
        });

            marker.on('dragend', function (e) {
                window.gaNavigationDragging = false;
                let dropLatLng = marker.getLatLng();
                const routeWaypoint = Array.isArray(routeWaypoints) ? routeWaypoints[index] : null;
                if (!routeWaypoint) {
                    // Der Cloud-/Restore-Pfad kann die Route zwischen Marker-Aufbau
                    // und Touch-Ende ersetzen. Alte Marker duerfen dann weder werfen
                    // noch einen inzwischen anderen Wegpunkt veraendern.
                    renderMainRoute();
                    return;
                }
                const origLatLng = { lat: routeWaypoint.lat, lng: routeWaypoint.lng || routeWaypoint.lon };
                if (window.missionComplianceBlockReset?.()) {
                    marker.setLatLng(origLatLng);
                    renderMainRoute();
                    try { alert(_mapUiPhrase('Die laufende Behoerdenkontrolle muss zuerst abgeschlossen werden.')); } catch (_) {}
                    return;
                }

                // === NEU: SPEZIELLE POI LOGIK (Auto-Name & Fallback) ===
                if (isPOI) {
                    if (confirm(_mapUiPhrase('Möchtest du das Ziel für den Rundflug an diese Position verschieben?'))) {

                        const mDestName = document.getElementById("mDestName");
                        if (mDestName) mDestName.innerText = "Ermittle Ort...";

                        setTimeout(async () => {
                            if (!Array.isArray(routeWaypoints) || routeWaypoints[index] !== routeWaypoint) {
                                renderMainRoute();
                                return;
                            }
                            let newName = "Neuer Wendepunkt";

                            // 1. Ort via Wikipedia (Geosearch) ermitteln
                            try {
                                const geoRes = await fetch(`https://de.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${dropLatLng.lat}|${dropLatLng.lng}&gsradius=10000&gslimit=1&format=json&origin=*`);
                                const geoData = await geoRes.json();
                                if (geoData?.query?.geosearch?.length > 0) {
                                    newName = geoData.query.geosearch[0].title;
                                } else {
                                    // Fallback auf Nominatim (OSM) wenn kein Wiki-Artikel in der Nähe ist
                                    const nomRes = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${dropLatLng.lat}&lon=${dropLatLng.lng}&zoom=10`);
                                    const nomData = await nomRes.json();
                                    if (nomData && nomData.name) newName = nomData.name;
                                }
                            } catch(e) {}

                            // 2. POI aktualisieren
                            routeWaypoint.lat = dropLatLng.lat;
                            routeWaypoint.lng = dropLatLng.lng;
                            routeWaypoint.name = "🎯 " + newName;

                            if (typeof currentMissionData !== 'undefined' && currentMissionData) {
                                currentMissionData.poiName = newName;
                            }

                            // 3. Das dynamische Dreieck anpassen
                            const returnNav = calcNav(dropLatLng.lat, dropLatLng.lng, routeWaypoints[0].lat, routeWaypoints[0].lng || routeWaypoints[0].lon);
                            const offsetBearing = (returnNav.brng + 20) % 360;
                            const returnWp = getDestinationPoint(dropLatLng.lat, dropLatLng.lng, returnNav.dist * 0.45, offsetBearing);

                            if (routeWaypoints.length > 2) {
                                routeWaypoints[2].lat = returnWp.lat;
                                routeWaypoints[2].lng = returnWp.lon;
                            }

                            // 4. UI aktualisieren
                            if (mDestName) mDestName.innerText = newName;
                            const wikiDestNameEl = document.getElementById('wikiDestNameDisplay');
                            if (wikiDestNameEl) wikiDestNameEl.innerText = `POI – ${newName}`;

                            // 5. Wiki-Daten live laden
                            if (typeof fetchAreaDescription === 'function') {
                                const descEl = document.getElementById("wikiDestDescText");
                                if (descEl) descEl.innerText = "Lade neue Ziel-Info...";
                                fetchAreaDescription(dropLatLng.lat, dropLatLng.lng, 'wikiDestDescText', newName, null, 'wikiDestImageContainer', 'wikiDestImage');
                            }

                            // 6. KI-Briefing Story umschreiben (Live Dispatch)
                            renderMainRoute(); // Aktualisiert die Distanzen im Hintergrund

                            const paxText = document.getElementById("mPay") ? document.getElementById("mPay").innerText : "0 PAX";
                            const cargoText = document.getElementById("mWeight") ? document.getElementById("mWeight").innerText : "0 lbs";
                            const totalDist = currentMissionData.dist;

                            const titleEl = document.getElementById("mTitle");
                            const storyEl = document.getElementById("mStory");

                            // Freiflug-/Planungsmodus: POI verschieben, aber KEINE neue Mission erzeugen.
                            const selectedTypeRaw = String(
                                document.getElementById('targetType')?.value ||
                                localStorage.getItem('ga_target_type') ||
                                ''
                            ).toLowerCase();
                            let isPlanningOnlyMode = selectedTypeRaw.includes('+freeflight_planning');
                            if (!isPlanningOnlyMode && typeof parseMissionPickerValue === 'function') {
                                const parsed = parseMissionPickerValue(selectedTypeRaw);
                                isPlanningOnlyMode = String(parsed?.profile || '').toLowerCase() === 'freeflight_planning';
                            }
                            if (isPlanningOnlyMode) {
                                if (typeof window.confirmMissionAuthorityReplacement === 'function'
                                    && !window.confirmMissionAuthorityReplacement('die POI-Freiflugplanung', 'poi-freeflight-planning')) return;
                                if (titleEl) titleEl.innerHTML = '🧭 Freiflug · POI-Ziel';
                                if (storyEl) storyEl.innerText = 'Kein Missionsauftrag erstellt. Das POI-Ziel wurde im Freiflug-/Planungsmodus verschoben.';
                                if (typeof currentMissionData !== 'undefined' && currentMissionData) {
                                    currentMissionData.mission = 'Freiflug · POI-Ziel';
                                    markDirectToFreeflightMissionData(currentMissionData, 'poi-freeflight-planning', false);
                                }
                                window.debouncedSaveMissionState();
                                return;
                            }

                            if (titleEl) titleEl.innerHTML = "🔄 Auftrag wird umgeschrieben...";
                            if (storyEl) storyEl.innerText = "Dispatcher passt die Story an das neue Ziel an...";

                            // Die Gemini-Funktion gibt intern sofort 'null' zurück, wenn API aus/offline ist
                            let m = await fetchGeminiMission(currentSName, newName, totalDist, true, paxText, cargoText);

                            if (m) {
                                if (titleEl) titleEl.textContent = gaHtmlToPlainText(`${m.i ? m.i + ' ' : ''}${m.t}`);
                                if (storyEl) storyEl.innerText = m.s;
                                currentMissionData.mission = m.t;
                            } else {
                                // Offline / Fallback Modus aus der lokalen Datenbank
                                let fallbackM;
                                if (typeof generateDynamicPOIMission === 'function') {
                                    const maxSeats = parseInt(document.getElementById("maxSeats")?.value || 4);
                                    fallbackM = generateDynamicPOIMission(newName, maxSeats);

                                    // Aktualisiert auch die Passagiere und Fracht passend zur Offline-Story
                                    if (document.getElementById("mPay")) document.getElementById("mPay").innerText = fallbackM.payloadText || paxText;
                                    if (document.getElementById("mWeight")) document.getElementById("mWeight").innerText = fallbackM.cargoText || cargoText;
                                } else if (typeof missions !== 'undefined') {
                                    fallbackM = missions[Math.floor(Math.random() * missions.length)];
                                } else {
                                    fallbackM = { t: "Privater Rundflug", s: `Umgeleiteter Flugpunkt: ${newName}`, i: "📋" };
                                }

                                if (titleEl) titleEl.textContent = gaHtmlToPlainText(`${fallbackM.i ? fallbackM.i + ' ' : '📋 '}${fallbackM.t}`);
                                if (storyEl) storyEl.innerText = fallbackM.s;
                                currentMissionData.mission = fallbackM.t;
                            }

                            window.debouncedSaveMissionState();
                        }, 50);

                        return;
                    } else {
                        // Abbruch: Marker schnipst an Original-Position zurück
                        routeWaypoint.lat = origLatLng.lat;
                        routeWaypoint.lng = origLatLng.lng;
                    }
                    renderMainRoute();
                    return;
                }
                // === ENDE POI LOGIK ===

                const closest = snapMode ? window.GAMapRouteEditCore.snap(dropLatLng, cachedNavData,
                    p => map.latLngToLayerPoint([p.lat, p.lng ?? p.lon])) : null;
                const point = closest ? { lat: closest.lat, lng: closest.lng, name: closest.name, radioKind: closest.radioKind || '', rppAirportIcao: closest.rppAirportIcao || '' }
                    : { lat: dropLatLng.lat, lng: dropLatLng.lng };
                if (window.gaNavigationEdit?.({ action: 'move', index, point })) return;
                routeWaypoints = window.GAMapRouteEditCore.apply(routeWaypoints, { action: 'move', index, point });
                renderMainRoute();
            });
        }
        routeMarkers.push(marker);
    });

    notifyMainRouteChanged('route-render');
    runMainRoutePostUpdate('detour decor', () => refreshMapDetourDecor());
    runMainRoutePostUpdate('route leg labels', () => renderRouteLegLabels());
    runMainRoutePostUpdate('route performance/minimap', () => {
        if (typeof updateRoutePerformance === 'function') updateRoutePerformance();
        if (typeof updateMiniMap === 'function') updateMiniMap();
    });
    runMainRoutePostUpdate('weather marker dodging', () => {
        if (typeof scheduleWeatherMarkerDodging === 'function') scheduleWeatherMarkerDodging(true);
    });
    runMainRoutePostUpdate('VFR UI', () => {
        if (typeof vpUpdateVfrUi === 'function') vpUpdateVfrUi();
    });
    runMainRoutePostUpdate('VFR overlay refresh', () => {
        if (
            typeof isVfrIndexWeatherLayerEnabled === 'function'
            && typeof vpNormalizeVfrCountrySelection === 'function'
            && typeof vpScheduleVfrOverlayUpdate === 'function'
            && isVfrIndexWeatherLayerEnabled()
            && vpNormalizeVfrCountrySelection(vpVfrIndexState.selectedCountry) === 'auto'
        ) {
            vpScheduleVfrOverlayUpdate(false);
        }
    });
}

window.openRouteWaypointAirportInfo = function (index) {
    if (!map || !Array.isArray(routeWaypoints)) return;
    const wp = routeWaypoints[index];
    if (!wp) return;
    const latlng = L.latLng(wp.lat, wp.lng || wp.lon);
    const apt = findNearestAirport(latlng, getAirportTapRadiusPx(18));
    if (!apt) return;
    openAirportInfoPopup(apt);
};

function findNearestEditableWaypoint(latlng, maxPixels = 28) {
    if (!map || !Array.isArray(routeWaypoints) || routeWaypoints.length < 3) return null;
    const tapPx = map.latLngToLayerPoint(latlng);
    let bestIndex = -1;
    let bestDist = maxPixels + 1;
    for (let i = 1; i < routeWaypoints.length - 1; i++) {
        const wp = routeWaypoints[i];
        if (!wp || wp.isPOI) continue;
        const wpPx = map.latLngToLayerPoint([wp.lat, wp.lng || wp.lon]);
        const d = tapPx.distanceTo(wpPx);
        if (d < bestDist) {
            bestDist = d;
            bestIndex = i;
        }
    }
    return bestIndex >= 0 ? bestIndex : null;
}

function hasActiveBriefingRoute() {
    const briefingBox = document.getElementById('briefingBox');
    return Boolean(briefingBox && briefingBox.style.display === 'block' && routeWaypoints && routeWaypoints.length > 0);
}

function getDirectToPrivateStoryText() {
    return 'Direct-To Modus aktiv: Story-Briefing ausgesetzt.';
}

function markDirectToFreeflightMissionData(md, reason = 'direct-to', directTo = true) {
    if (!md || typeof md !== 'object') return md;
    if (typeof window.prepareFreeflightBriefingState === 'function') {
        return window.prepareFreeflightBriefingState(md, { reason, directTo });
    }
    md.freeflightOnly = true;
    md.efbOnly = true;
    md.noMissionRuntime = true;
    md.directToEfbOnly = directTo !== false;
    md.routeOnly = true;
    md.taskDomain = md.taskDomain || 'freeflight_planning';
    md.missionType = md.missionType || 'freeflight';
    md._requestedProfile = md._requestedProfile || 'freeflight_planning';
    md._appliedProfile = md._appliedProfile || 'freeflight_planning';
    md.sceneAccepted = null;
    md.sceneCompositionStatus = 'freeflight';
    delete md.missionContract;
    delete md.passenger;
    try { window.activePassenger = null; } catch (_) {}
    try { window.activeMissionContract = null; } catch (_) {}
    try { localStorage.removeItem('ga_active_passenger'); } catch (_) {}
    try { localStorage.removeItem('ga_active_mission_contract'); } catch (_) {}
    try { localStorage.removeItem('ga_active_mission_runtime'); } catch (_) {}
    return md;
}

function syncDirectToFreeflightRouteState() {
    if (!Array.isArray(routeWaypoints) || routeWaypoints.length < 2) return;
    const storedRoute = (typeof cloneRouteWaypointsForStorage === 'function')
        ? cloneRouteWaypointsForStorage(routeWaypoints)
        : JSON.parse(JSON.stringify(routeWaypoints));
    window._missionRouteWaypoints = JSON.parse(JSON.stringify(storedRoute));
    if (currentMissionData && typeof currentMissionData === 'object') {
        currentMissionData.routeWaypoints = JSON.parse(JSON.stringify(storedRoute));
        currentMissionData.missionRouteWaypoints = JSON.parse(JSON.stringify(storedRoute));
    }
}

function refreshDirectToRouteLikeDispatch(startPoint, destPoint, startLabel, destLabel, reason = 'direct-to') {
    const startLat = Number(startPoint?.lat);
    const startLon = Number(startPoint?.lng ?? startPoint?.lon);
    const destLat = Number(destPoint?.lat);
    const destLon = Number(destPoint?.lng ?? destPoint?.lon);
    if (![startLat, startLon, destLat, destLon].every(Number.isFinite)) return false;

    if (typeof updateMap === 'function') {
        updateMap(startLat, startLon, destLat, destLon, startLabel || currentStartICAO || 'Start', destLabel || currentDestICAO || 'Ziel');
    } else {
        renderMainRoute();
        if (typeof updateRoutePerformance === 'function') updateRoutePerformance();
        if (typeof scheduleRouteDerivedDataRefresh === 'function') {
            scheduleRouteDerivedDataRefresh({ skipProfile: true, airspaceDelayMs: 800, profileDuringBusy: true });
        }
    }
    syncDirectToFreeflightRouteState();
    if (map) fitMapToRouteWaypoints([60, 60]);
    if (typeof updateMiniMap === 'function') updateMiniMap();
    scheduleRouteProfileReloadSoon(reason);
    return true;
}

function renderGpsStartBriefing(destAirport, startPoint) {
    const nav = calcNav(startPoint.lat, startPoint.lng, destAirport.lat, destAirport.lon);
    const tas = getTasForRouteEstimate();
    const eteMinutes = Math.max(1, Math.round((nav.dist / Math.max(1, tas)) * 60));
    const depLinks = document.getElementById('wikiDepLinks');
    const destLinks = document.getElementById('wikiDestLinks');
    const destSwitchRow = document.getElementById('destSwitchRow');

    document.getElementById('mTitle').innerHTML = '👤 Privater Flug';
    document.getElementById('mStory').innerText = getDirectToPrivateStoryText();
    document.getElementById('mDepICAO').innerText = 'GPS';
    document.getElementById('mDepName').innerText = 'Live GPS Position';
    document.getElementById('mDepCoords').innerText = `${startPoint.lat.toFixed(4)}, ${startPoint.lng.toFixed(4)}`;
    document.getElementById('mDepRwy').innerText = 'Live-Start';
    document.getElementById('destIcon').innerText = '🛬';
    document.getElementById('mDestICAO').innerText = destAirport.icao;
    document.getElementById('mDestName').innerText = destAirport.name;
    document.getElementById('mDestCoords').innerText = `${destAirport.lat.toFixed(4)}, ${destAirport.lon.toFixed(4)}`;
    document.getElementById('mPay').innerText = 'N/A';
    document.getElementById('mWeight').innerText = 'N/A';
    document.getElementById('mDistNote').innerText = `${formatNm(nav.dist)} NM`;
    document.getElementById('mHeadingNote').innerText = `${nav.brng}°`;
    document.getElementById('mETENote').innerText = `${eteMinutes} min`;
    if (typeof setDrumCounter === 'function') setDrumCounter('distDrum', parseFloat(formatNm(nav.dist)));
    if (typeof recalculatePerformance === 'function') recalculatePerformance();
    const indicator = document.getElementById('searchIndicator');
    if (indicator) indicator.innerText = 'Direct-To Flug bereit.';
    document.getElementById('briefingBox').style.display = 'block';
    document.getElementById('destRwyContainer').style.display = 'block';
    if (document.getElementById('wikiDestRwyText')) document.getElementById('wikiDestRwyText').style.display = 'block';
    if (destSwitchRow) destSwitchRow.style.display = 'flex';
    if (depLinks) depLinks.style.display = 'none';
    if (destLinks) destLinks.style.display = 'block';

    const wikiDepNameEl = document.getElementById('wikiDepNameDisplay');
    const wikiDestNameEl = document.getElementById('wikiDestNameDisplay');
    if (wikiDepNameEl) wikiDepNameEl.innerText = 'GPS – Live Position';
    if (wikiDestNameEl) wikiDestNameEl.innerText = `${destAirport.icao} – ${destAirport.name}`;

    const depFreq = document.getElementById('wikiDepFreqText');
    const destFreq = document.getElementById('wikiDestFreqText');
    if (depFreq) depFreq.innerHTML = '<span style="color:#888;">Live GPS Start</span>';
    if (destFreq) destFreq.innerHTML = 'Lade Frequenzen...';

    const depDesc = document.getElementById('wikiDepDescText');
    const destDesc = document.getElementById('wikiDestDescText');
    if (depDesc) depDesc.innerText = 'Live-Startpunkt vom Tracker. Umgebung wird geladen...';
    if (destDesc) destDesc.innerText = 'Ziel-Informationen werden geladen...';

    if (typeof fetchAreaDescription === 'function') {
        fetchAreaDescription(startPoint.lat, startPoint.lng, 'wikiDepDescText', 'Live GPS Position', null, 'wikiDepImageContainer', 'wikiDepImage');
        fetchAreaDescription(destAirport.lat, destAirport.lon, 'wikiDestDescText', null, destAirport.icao, 'wikiDestImageContainer', 'wikiDestImage');
    }
    if (typeof fetchAirportFreq === 'function') {
        fetchAirportFreq(destAirport.icao, 'wikiDestFreqText', 'dest');
    }
    if (typeof fetchRunwayDetails === 'function') {
        fetchRunwayDetails(destAirport.lat, destAirport.lon, 'mDestRwy', destAirport.icao);
    }
    if (typeof loadMetarWidget === 'function') {
        loadMetarWidget(null, 'metarContainerDep', startPoint.lat, startPoint.lng);
        loadMetarWidget(destAirport.icao, 'metarContainerDest', destAirport.lat, destAirport.lon);
    }
}

async function applyAirportDirectTo(airport, options = {}) {
    if (window.missionComplianceBlockReset?.()) {
        try { alert(_mapUiPhrase('Die laufende Behoerdenkontrolle muss zuerst abgeschlossen werden.')); } catch (_) {}
        return false;
    }
    const destAirport = normalizeAirportForMap(airport);
    if (!destAirport || !destAirport.icao || !Number.isFinite(destAirport.lat) || !Number.isFinite(destAirport.lon)) return false;
    // Vorhandene Mission: verwerfen oder als Umweg erhalten.
    const missionStart = Array.isArray(routeWaypoints) && routeWaypoints[0] ? { ...routeWaypoints[0] } : null;
    const missionStartIcao = currentStartICAO;
    const choice = typeof window.gaDirectToMissionChoice === 'function'
        ? await window.gaDirectToMissionChoice('airport-direct-to')
        : 'none';
    if (choice === 'cancel') return false;
    if (choice === 'keep') {
        const gps = isGpsLive() ? window.lastLiveGpsPos : null;
        const from = gps ? { lat: gps.lat, lng: gps.lon, name: 'GPS' } : routeWaypoints[0];
        if (!from) return false;
        return startDetour(buildDetourPoints(from, destAirport), destAirport.icao);
    }
    if (typeof window.confirmMissionAuthorityReplacement === 'function'
        && !window.confirmMissionAuthorityReplacement('Direct-to', 'airport-direct-to')) return false;
    // Nach dem Verwerfen ohne GPS: vom bisherigen Missionsstart aus planen.
    const discardStart = choice === 'discard' && !isGpsLive() && missionStart && missionStartIcao && missionStartIcao !== 'GPS'
        ? missionStart : null;
    if (discardStart) currentStartICAO = missionStartIcao;

    let sharedNavigation = null;
    if (window.gaNavigationAvailable?.()) {
        try { sharedNavigation = await window.gaNavigationDirectTo(destAirport, options); }
        catch (_) { alert(_mapUiPhrase('Tracker nicht erreichbar.')); return false; }
        if (!sharedNavigation) return false;
    }
    const forceGpsStart = Boolean(options.forceGpsStart);
    const hadFlightPlan = hasActiveBriefingRoute() || !!discardStart;
    const useExistingStart = sharedNavigation ? sharedNavigation.context.departureIcao !== 'GPS' : hadFlightPlan && !forceGpsStart;
    const gpsLive = isGpsLive();
    const selectedStart = window.GAMapDirectToCore.selectStart({ route: discardStart ? [discardStart, discardStart] : (hadFlightPlan ? routeWaypoints : []), forceGpsStart, gpsLive, position: window.lastLiveGpsPos });
    let startPoint = sharedNavigation ? { lat: sharedNavigation.points[0].lat, lng: sharedNavigation.points[0].lng ?? sharedNavigation.points[0].lon }
        : selectedStart && { lat: selectedStart.lat, lng: selectedStart.lng };
    if (sharedNavigation) currentStartICAO = sharedNavigation.context.departureIcao;
    let startData = null;

    if (useExistingStart) {
        if (currentStartICAO && currentStartICAO !== 'GPS' && typeof getAirportData === 'function') {
            startData = await getAirportData(currentStartICAO);
        }
    } else if (!startPoint) {
        alert(_mapUiPhrase('Ohne bestehenden Flugplan brauche ich eine aktive Tracker-Verbindung, damit die aktuelle GPS-Position als Start gesetzt werden kann.'));
        return false;
    }

    const nav = calcNav(startPoint.lat, startPoint.lng, destAirport.lat, destAirport.lon);

    currentDestICAO = destAirport.icao;
    currentDName = destAirport.name;
    currentDestElev = destAirport.elevation ?? (globalAirports?.[destAirport.icao]?.elevation ?? null);

    if (useExistingStart) {
        currentSName = startData?.n || currentSName || currentStartICAO || 'Start';
        currentDepElev = currentStartICAO && globalAirports?.[currentStartICAO]
            ? (globalAirports[currentStartICAO].elevation ?? null)
            : currentDepElev;
    } else {
        currentStartICAO = 'GPS';
        currentSName = 'Live GPS Position';
        currentDepElev = null;
    }
    routeWaypoints = window.GAMapDirectToCore.buildRoute(startPoint, destAirport, currentSName, currentStartICAO);

    currentMissionData = {
        start: currentStartICAO || 'GPS',
        dest: currentDestICAO,
        poiName: null,
        mission: 'Privater Flug',
        dist: nav.dist,
        ac: typeof selectedAC !== 'undefined' ? selectedAC : 'N/A',
        heading: nav.brng
    };
    markDirectToFreeflightMissionData(currentMissionData, 'airport-direct-to');
    syncDirectToFreeflightRouteState();
    currentDepFreq = '';
    currentDestFreq = '';

    if (currentStartICAO === 'GPS') {
        window.syncAirportFieldValue?.('startLoc', '', { resolved: false });
        const startLocRadioEl = document.getElementById('startLocRadio');
        if (startLocRadioEl) startLocRadioEl.value = 'GPS';
    } else {
        window.syncAirportFieldValue?.('startLoc', currentStartICAO || '', {
            resolved: !!currentStartICAO,
            record: startData
        });
    }
    window.syncAirportFieldValue?.('destLoc', currentDestICAO || '', {
        resolved: !!currentDestICAO,
        record: destAirport
    });

    if (useExistingStart && typeof populateBriefingUI === 'function') {
        const title = '👤 Privater Flug';
        const story = getDirectToPrivateStoryText();
        const pax = 'N/A';
        const cargo = 'N/A';
        const destData = { icao: destAirport.icao, n: destAirport.name, lat: destAirport.lat, lon: destAirport.lon };
        currentMissionData.mission = 'Privater Flug';
        populateBriefingUI(title, story, pax, cargo, false, routeWaypoints, startData, destData);
        refreshDirectToRouteLikeDispatch(startPoint, destAirport, currentSName || currentStartICAO, destAirport.name || destAirport.icao, 'airport-direct-to-existing-start');
    } else {
        renderGpsStartBriefing(destAirport, startPoint);
        refreshDirectToRouteLikeDispatch(startPoint, destAirport, currentSName || currentStartICAO, destAirport.name || destAirport.icao, 'airport-direct-to');
        if (typeof refreshGPSAfterDispatch === 'function') refreshGPSAfterDispatch();
        if (typeof window.debouncedSaveMissionState === 'function') window.debouncedSaveMissionState();
    }

    if (useExistingStart && typeof refreshGPSAfterDispatch === 'function') refreshGPSAfterDispatch();

    if (sharedNavigation) window.gaNavigationReceive(sharedNavigation);
    else window.gaNavigationShareRoute?.();
    showMapToast('Direct to ' + destAirport.icao);
    return true;
}

window.confirmAirportDirectTo = async function(icao, lat, lon, encodedName = '') {
    const name = encodedName ? decodeURIComponent(encodedName) : icao;
    if (!confirm(_mapUiText('map.directTo.confirm', '{icao} als Ziel übernehmen?', { icao }))) return false;

    // Wenn Live-GPS vorhanden ist, wird automatisch GPS als Start priorisiert.
    const forceGpsStart = isGpsLive();
    return applyAirportDirectTo({ icao, name, lat, lon }, { forceGpsStart });
};

window.createCrewHomebaseVisitRoute = async function(homebase = {}) {
    if (window.missionComplianceBlockReset?.()) {
        try { alert(_mapUiPhrase('Die laufende Behoerdenkontrolle muss zuerst abgeschlossen werden.')); } catch (_) {}
        return false;
    }
    const missionChoice = typeof window.gaDirectToMissionChoice === 'function'
        ? await window.gaDirectToMissionChoice('crew-homebase-visit')
        : 'none';
    if (missionChoice === 'cancel') return false;
    if (missionChoice !== 'keep' && typeof window.confirmMissionAuthorityReplacement === 'function'
        && !window.confirmMissionAuthorityReplacement('den Homebase-Besuch', 'crew-homebase-visit')) return false;
    const lat = Number(homebase.lat ?? homebase.spawn?.lat);
    const lon = Number(homebase.lon ?? homebase.spawn?.lon);
    const departureIcao = window.getAirportFieldCanonicalValue?.('startLoc')
        || String(document.getElementById('startLoc')?.value || document.getElementById('startLocRadio')?.value || '').trim().toUpperCase();
    if (!departureIcao) {
        alert(_mapUiPhrase('Bitte zuerst im DEP-Feld einen Startflugplatz eintragen.'));
        return false;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        alert(_mapUiPhrase('Für diese Homebase fehlen gültige Koordinaten.'));
        return false;
    }
    const startData = await getAirportData(departureIcao);
    if (!startData || !Number.isFinite(Number(startData.lat)) || !Number.isFinite(Number(startData.lon))) {
        alert(_mapUiText('dialog.map.startflugplatzWurdeNichtGefunden', 'Startflugplatz {departureIcao} wurde nicht gefunden.', { departureIcao: departureIcao }));
        return false;
    }

    const owner = String(homebase.nick || homebase.pilotId || 'Crew').trim().slice(0, 64);
    const targetName = `Homebase von ${owner}`;
    if (missionChoice === 'keep') {
        const startIcao = String(startData.icao || departureIcao).toUpperCase();
        return startDetour(buildDetourPoints(
            { lat: Number(startData.lat), lng: Number(startData.lon), name: startIcao, icao: startIcao },
            { lat, lon, name: `🏠 ${targetName}` }
        ), targetName);
    }
    currentStartICAO = String(startData.icao || departureIcao).toUpperCase();
    currentDestICAO = 'HOMEBASE';
    currentSName = startData.n || startData.name || currentStartICAO;
    currentDName = targetName;
    currentDepElev = startData.elevation ?? globalAirports?.[currentStartICAO]?.elevation ?? null;
    currentDestElev = null;
    const nav = calcNav(Number(startData.lat), Number(startData.lon), lat, lon);
    routeWaypoints = [
        { lat: Number(startData.lat), lng: Number(startData.lon), lon: Number(startData.lon), name: currentSName, icao: currentStartICAO },
        { lat, lng: lon, lon, name: `🏠 ${targetName}`, isPOI: true, isCrewHomebase: true }
    ];
    currentMissionData = {
        start: currentStartICAO,
        dest: currentDestICAO,
        poiName: targetName,
        mission: 'Privater Homebase-Besuch',
        dist: nav.dist,
        ac: typeof selectedAC !== 'undefined' ? selectedAC : 'N/A',
        heading: nav.brng
    };
    markDirectToFreeflightMissionData(currentMissionData, 'crew-homebase-visit');
    syncDirectToFreeflightRouteState();
    currentDepFreq = '';
    currentDestFreq = '';
    window.syncAirportFieldValue?.('startLoc', currentStartICAO, { resolved: true, record: startData });
    window.syncAirportFieldValue?.('destLoc', '', { resolved: false });

    if (!map && typeof initMapBase === 'function') initMapBase();
    if (typeof populateBriefingUI === 'function') {
        populateBriefingUI('🏠 Privater Homebase-Besuch', `Private Route zu ${targetName}.`, 'N/A', 'N/A', true, routeWaypoints, startData, { lat, lon, n: targetName });
    }
    refreshDirectToRouteLikeDispatch(
        { lat: Number(startData.lat), lng: Number(startData.lon) },
        { lat, lng: lon },
        currentSName,
        targetName,
        'crew-homebase-visit'
    );
    window.gaNavigationShareRoute?.();
    showMapToast(_mapUiText('map.toast.routeTo', 'Route zu {name}', { name: targetName }));
    return true;
};

function scheduleRouteDerivedDataRefresh(options = {}) {
    const profileDelayMs = Number.isFinite(Number(options.profileDelayMs)) ? Number(options.profileDelayMs) : 2200;
    const airspaceDelayMs = Number.isFinite(Number(options.airspaceDelayMs)) ? Number(options.airspaceDelayMs) : 2800;
    const profileDuringBusy = options.profileDuringBusy === true;
    const skipProfile = options.skipProfile === true;
    const deferWhileBusyMs = 700;
    const routeUiBusy = () => {
        const mapMoving = !!(
            window.vpMapInteractionActive ||
            (map && map.dragging && map.dragging._draggable && map.dragging._draggable._moving) ||
            (map && map._panAnim && map._panAnim._inProgress)
        );
        return !!(window.vpUIInteractionActive || mapMoving);
    };

    if (!skipProfile) {
        if (window.routeProfileRefreshTimeout) clearTimeout(window.routeProfileRefreshTimeout);
        const runProfileRefresh = () => {
            if (!profileDuringBusy && routeUiBusy()) {
                window.routeProfileRefreshTimeout = setTimeout(runProfileRefresh, deferWhileBusyMs);
                return;
            }
            window.routeProfileRefreshTimeout = null;
            if (typeof triggerVerticalProfileUpdate === 'function') triggerVerticalProfileUpdate();
        };
        window.routeProfileRefreshTimeout = setTimeout(runProfileRefresh, profileDelayMs);
    }

    if (window.airspaceFetchTimeout) clearTimeout(window.airspaceFetchTimeout);
    const runAirspaceRefresh = () => {
        if (routeUiBusy()) {
            window.airspaceFetchTimeout = setTimeout(runAirspaceRefresh, deferWhileBusyMs);
            return;
        }
        window.airspaceFetchTimeout = null;
        if (typeof fetchRouteAirspaces === 'function') fetchRouteAirspaces(routeWaypoints);
    };
    window.airspaceFetchTimeout = setTimeout(runAirspaceRefresh, airspaceDelayMs);
}

function updateRoutePerformance() {
    if (routeWaypoints.length < 2 || !currentMissionData) return;
    let totalNM = 0, wpHTML = '';
    const tas = parseInt(document.getElementById("tasSlider").value) || 160;
    const gph = parseInt(document.getElementById("gphSlider").value) || 14;

    let totalTime = 0;
    let totalFuel = 0;

    let blHTML = '<table style="width:100%; border-collapse:collapse; text-align:left; font-size:14px; font-family:\'Courier New\', monospace; font-weight:bold; color:var(--navlog-text); margin-top:5px;">';
    blHTML += '<colgroup><col style="width:30%;"><col style="width:20%;"><col style="width:16%;"><col style="width:10%;"><col style="width:10%;"><col style="width:14%;"></colgroup>';
    blHTML += '<tr style="border-bottom:2px solid var(--navlog-border); color:var(--navlog-heading);"><th>Route</th><th>FREQ</th><th>HDG</th><th>NM</th><th>Min</th><th>Gal</th></tr>';

    for (let i = 0; i < routeWaypoints.length - 1; i++) {
        let p1 = routeWaypoints[i], p2 = routeWaypoints[i + 1], nav = calcNav(p1.lat, p1.lng || p1.lon, p2.lat, p2.lng || p2.lon);
        totalNM += nav.dist;

        let isStart = (i === 0);
        let isEnd = (i === routeWaypoints.length - 2);

        let name1 = isStart
            ? (currentStartICAO || routeWaypoints[i].name || 'START')
            : (routeWaypoints[i].name || `WP ${i}`);

        let name2;
        if (isEnd) {
            // Bei einem Rundflug (POI-Mission) ist das Endziel der Startplatz
            const finalWp = routeWaypoints[i + 1] || {};
            const isSarHeliFinal = !!(
                finalWp.isSarHeliHospital
                || (
                    typeof missionIsSarHeliMission === 'function'
                    && currentMissionData
                    && missionIsSarHeliMission(currentMissionData)
                )
            );
            name2 = isSarHeliFinal
                ? (finalWp.name || currentMissionData?.sarHeli?.hospitalRef?.name || currentDestICAO || 'HOSP')
                : ((currentMissionData && currentMissionData.poiName)
                    ? (currentStartICAO || finalWp.name || 'START')
                    : (currentDestICAO || finalWp.name || 'ZIEL'));
        } else {
            name2 = routeWaypoints[i + 1].name || `WP ${i + 1}`;
        }

        let cleanName1 = String(name1 ?? '').replace(/^RPP\s+/i, '').replace(/^APT\s+/i, '');
        let cleanName2 = String(name2 ?? '').replace(/^RPP\s+/i, '').replace(/^APT\s+/i, '');

        // Frequenz aus Namen extrahieren
        let f1 = "";
        let m1 = cleanName1.match(/\(([^)]+)\)/);
        if (m1) { f1 = m1[1]; cleanName1 = cleanName1.replace(/\s*\([^)]+\)/, ''); }
        else if (isStart && currentDepFreq) { f1 = currentDepFreq; }

        let f2 = "";
        let m2 = cleanName2.match(/\(([^)]+)\)/);
        if (m2) { f2 = m2[1]; cleanName2 = cleanName2.replace(/\s*\([^)]+\)/, ''); }
        else if (isEnd && currentDestFreq) { f2 = currentDestFreq; }

        // VOR Klammern erhalten - nur Kennung nutzen wenn vorhanden
        let v1 = cleanName1.match(/\[([^\]]+)\]/);
        let isV1 = !!v1;
        if (v1) cleanName1 = `[${v1[1].trim().split(/\s+/)[0]}]`;
        else cleanName1 = cleanName1.trim();

        let v2 = cleanName2.match(/\[([^\]]+)\]/);
        let isV2 = !!v2;
        if (v2) cleanName2 = `[${v2[1].trim().split(/\s+/)[0]}]`;
        else cleanName2 = cleanName2.trim();

        let legTime = Math.round((nav.dist / tas) * 60);
        let legFuel = parseFloat((nav.dist / tas * gph).toFixed(1));

        totalTime += legTime;
        totalFuel += legFuel;

        const c1 = isV1 ? 'var(--navlog-text)' : 'var(--navlog-freq)';
        const c2 = isV2 ? 'var(--navlog-text)' : 'var(--navlog-freq)';

        blHTML += `<tr style="border-bottom:1px dashed var(--navlog-border);">`;
        blHTML += `<td style="padding:8px 0 8px 8px; color:var(--navlog-text); line-height: 1.4;"><span style="display:inline-block; min-width:20px; text-align:right;">${i + 1}.</span> ${gaEscapeHtml(cleanName1)}<br><span style="display:inline-block; min-width:20px; text-align:left;">➔</span> ${gaEscapeHtml(cleanName2)}</td>`;
        blHTML += `<td style="padding:8px 0 8px 4px; font-size:14px; line-height: 1.6;"><span style="color:${c1}">${f1}</span><br><span style="color:${c2}">${f2}</span></td>`;
        blHTML += `<td style="padding:8px 0 8px 16px; color:var(--navlog-data); vertical-align:middle;">${nav.brng}°</td>`;
        blHTML += `<td style="padding:8px 0; color:var(--navlog-data); vertical-align:middle;">${formatNm(nav.dist)}</td>`;
        blHTML += `<td style="padding:8px 0; color:var(--navlog-data); vertical-align:middle;">${legTime}</td>`;
        blHTML += `<td style="padding:8px 0; color:var(--navlog-data); vertical-align:middle;">${legFuel.toFixed(1)}</td>`;
        blHTML += `</tr>`;

        wpHTML += `<div class="wp-row"><span class="wp-name">${gaEscapeHtml(cleanName1.replace(/<[^>]+>/g, '').trim())} ➔ ${gaEscapeHtml(cleanName2.replace(/<[^>]+>/g, '').trim())}</span><span class="wp-data">${nav.brng}° | ${formatNm(nav.dist)} NM</span></div>`;
    }

    const totalNmDisplay = formatNm(totalNM);
    blHTML += `<tr style="border-top:2px solid var(--navlog-border); color:var(--navlog-heading); font-size:15px;"><td style="padding-top:8px;">TOTAL</td><td style="padding-top:8px;"></td><td style="padding-top:8px;"></td><td style="padding-top:8px;">${totalNmDisplay}</td><td style="padding-top:8px;">${totalTime}</td><td style="padding-top:8px;">${totalFuel.toFixed(1)}</td></tr>`;
    blHTML += '</table>';

    const blDiv = document.getElementById('briefingNavLog');
    if (blDiv) blDiv.innerHTML = blHTML;

    let initialNav = calcNav(routeWaypoints[0].lat, routeWaypoints[0].lng || routeWaypoints[0].lon, routeWaypoints[1].lat, routeWaypoints[1].lng || routeWaypoints[1].lon);

    if (currentMissionData) {
        currentMissionData.dist = parseFloat(totalNmDisplay);
        currentMissionData.heading = initialNav.brng;
    }

    setDrumCounter('distDrum', parseFloat(totalNmDisplay));
    const mHeadingNote = document.getElementById("mHeadingNote"); if (mHeadingNote) mHeadingNote.innerText = `${initialNav.brng}°`;
    const wpListContainer = document.getElementById("waypointList"); if (wpListContainer) wpListContainer.innerHTML = wpHTML;

    recalculatePerformance();
    const mDistNote = document.getElementById("mDistNote"); if (mDistNote) mDistNote.innerText = `${totalNmDisplay} NM`;
    const hrs = Math.floor(totalTime / 60), mins = totalTime % 60;
    const mETENote = document.getElementById("mETENote"); if (mETENote) mETENote.innerText = hrs > 0 ? `${hrs}h ${mins}m` : `${mins} Min.`;

    scheduleRouteDerivedDataRefresh();

    if (!window._suppressRouteStateSave) window.debouncedSaveMissionState();
    if (gpsState.visible && gpsState.mode === 'FPL') renderGPS();
}

const OPENAIP_PROXY_BASE = 'https://ga-proxy.einherjer.workers.dev';
const OPENAIP_OVERLAY_LABEL = '🧭 OpenAIP Lufträume & Navaids';
const USA_VFR_OVERLAY_LABEL = '🇺🇸 USA VFR Sectional';
const USA_VFR_SECTIONAL_TILE_URL = 'https://tiles.arcgis.com/tiles/ssFJjBXIUyZDrSYZ/arcgis/rest/services/VFR_Sectional/MapServer/tile/{z}/{y}/{x}';
const USA_VFR_SECTIONAL_BOUNDS = [[15, -170], [72, -60]];
const USA_VFR_OVERLAY_MIN_ZOOM = 8;
const OPENAIP_OVERLAY_MIN_ZOOM = 7;
const GLOBAL_AIRPORT_SNAP_MIN_ZOOM = 6;
const OPENAIP_OVERLAY_AIRPORT_MIN_ZOOM = 8;
const OPENAIP_OVERLAY_NAVAID_MIN_ZOOM = 9;
const OPENAIP_OVERLAY_CACHE_MS = 90 * 1000;
const OPEN_TOPO_PRIMARY_TILE_URL = 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png';
const OPEN_TOPO_BACKUP_TILE_URL = 'https://backup.opentopomap.org/{z}/{x}/{y}.png';
const OPEN_TOPO_PRIMARY_TIMEOUT_MS = 4500;
const OPEN_TOPO_BACKUP_TIMEOUT_MS = 7000;
// Hard limit per load attempt; afterwards the tile counts as failed and is retried later.
const OPEN_TOPO_TILE_DEADLINE_MS = 25000;
// When the primary servers stop answering, every tile would wait the primary timeout
// before the backup is asked. After a few failures in a row the backup is used directly
// for a while; then a single tile tries the primary again.
const OPEN_TOPO_BYPASS_AFTER_FAILURES = 3;
const OPEN_TOPO_BYPASS_MS = 5 * 60 * 1000;
const OPENAIP_DATA_MODE_STORAGE_KEY = 'ga_aviation_data_mode_v3';
const OPENAIP_LEGACY_DATA_MODE_STORAGE_KEY = 'ga_openaip_data_mode';
const OPENAIP_DATA_MODE_HOSTED = 'hosted';
const OPENAIP_DATA_MODE_REGION = 'region';
const OPENAIP_DATA_MODE_LEGACY = 'legacy';
// OpenAIP-bbox-Abfragen (V2-Regionscache, Legacy-Modus) gibt es seit
// 17.11.2026 nicht mehr; nur die gehostete Datenbank liefert Ausschnitte.
const OPENAIP_BBOX_RETIRED = true;
const OPENAIP_REGION_GRID_DEG = 0.5;
const OPENAIP_REGION_MAX_SPAN_DEG = 5;
const OPENAIP_VIEWPORT_MAX_SPAN_DEG = 20;
const OPENAIP_STATIC_NAVAIDS_URL = './data/openaip-navaids.json';
const OPENAIP_STATIC_NAVAIDS_MIN_COUNT = 1000;
const OPENAIP_STATIC_REPORTING_POINTS_URL = './data/openaip-reporting-points.json';
const OPENAIP_STATIC_REPORTING_POINTS_MIN_COUNT = 1000;
const GA_MAP_OVERLAY_PANES = Object.freeze({
    localAviation: Object.freeze({ name: 'ga-local-aviation-pane', zIndex: 250 }),
    vfr: Object.freeze({ name: 'ga-vfr-overlay-pane', zIndex: 280 }),
    officialChart: Object.freeze({ name: 'ga-official-chart-pane', zIndex: 310 }),
    satellite: Object.freeze({ name: 'ga-satellite-overlay-pane', zIndex: 330 }),
    weather: Object.freeze({ name: 'ga-weather-overlay-pane', zIndex: 340 })
});
let openAipOverlayLayer = null;
let openAipAirspaceLayer = null;
let openAipAirportLayer = null;
let openAipNavaidLayer = null;
let airportTooltipRenderTimer = null;
let openAipOverlayAirportSource = [];
const storedAirportOverlayState = {
    items: null,
    loadPromise: null,
    lastError: ''
};
let openAipOverlayFetchSeq = 0;
const openTopoTileState = {
    primaryLoaded: 0,
    primaryErrors: 0,
    primaryTimeouts: 0,
    fallbackRequests: 0,
    fallbackLoaded: 0,
    fallbackErrors: 0,
    directBackupRequests: 0,
    primaryFailureStreak: 0,
    bypassUntil: 0,
    bypassCount: 0,
    probeActive: false
};

function noteOpenTopoPrimaryResult(ok) {
    openTopoTileState.probeActive = false;
    if (ok) {
        openTopoTileState.primaryFailureStreak = 0;
        openTopoTileState.bypassUntil = 0;
        return;
    }
    openTopoTileState.primaryFailureStreak += 1;
    if (openTopoTileState.primaryFailureStreak >= OPEN_TOPO_BYPASS_AFTER_FAILURES
        && Date.now() >= openTopoTileState.bypassUntil) {
        openTopoTileState.bypassUntil = Date.now() + OPEN_TOPO_BYPASS_MS;
        openTopoTileState.bypassCount += 1;
    }
}

function openTopoUseBackupDirect() {
    if (openTopoTileState.primaryFailureStreak < OPEN_TOPO_BYPASS_AFTER_FAILURES) return false;
    if (Date.now() < openTopoTileState.bypassUntil) return true;
    // Bypass expired: let exactly one tile probe the primary, the rest stay on the backup.
    if (openTopoTileState.probeActive) return true;
    openTopoTileState.probeActive = true;
    return false;
}
const openAipOverlayRenderState = {
    airspaceKey: '',
    airspaceToken: '',
    airportKey: '',
    airportToken: '',
    airportZoomBand: '',
    navaidKey: '',
    navaidToken: '',
    navaidZoomBand: ''
};
const OPENAIP_AUX_CACHE_MS = 5 * 60 * 1000;
const OPENAIP_ROUTE_TILE_SPAN_DEG = 4;
const OPENAIP_ROUTE_MAX_REGIONS = 12;
const openAipAuxSnapshotCache = new Map();
const openAipAuxSnapshotInflight = new Map();
const openAipOverlayState = {
    inFlight: false,
    lastKey: '',
    lastFetchedAt: 0
};
const openAipRegionState = {
    coverage: null,
    key: '',
    payload: null,
    inFlight: null,
    requestSeq: 0,
    lastFetchedAt: 0,
    lastError: '',
    retryAfter: 0,
    consecutiveFailures: 0,
    partial: false,
    activeSource: 'none'
};
const openAipStaticNavaidState = {
    items: null,
    byId: null,
    loadPromise: null,
    loadedAt: 0,
    generatedAt: '',
    lastError: '',
    activeSource: 'none',
    activeCount: 0
};
const openAipStaticReportingPointState = {
    items: null,
    loadPromise: null,
    loadedAt: 0,
    generatedAt: '',
    lastError: '',
    activeSource: 'none',
    activeCount: 0
};

function getOpenAipDataMode() {
    // V2 und Legacy brauchten OpenAIP-bbox-Abfragen, die es nicht mehr gibt;
    // ein früher gespeicherter Modus fällt deshalb auf Hosted zurück.
    if (OPENAIP_BBOX_RETIRED) return OPENAIP_DATA_MODE_HOSTED;
    const stored = localStorage.getItem(OPENAIP_DATA_MODE_STORAGE_KEY);
    if (stored === OPENAIP_DATA_MODE_LEGACY) return OPENAIP_DATA_MODE_LEGACY;
    if (stored === OPENAIP_DATA_MODE_REGION) return OPENAIP_DATA_MODE_REGION;
    if (stored === OPENAIP_DATA_MODE_HOSTED) return OPENAIP_DATA_MODE_HOSTED;
    // Ein bewusst gewählter alter Legacy-Modus bleibt erhalten. Der frühere
    // Default "region" wird dagegen einmalig auf Hosted-first migriert.
    return localStorage.getItem(OPENAIP_LEGACY_DATA_MODE_STORAGE_KEY) === OPENAIP_DATA_MODE_LEGACY
        ? OPENAIP_DATA_MODE_LEGACY
        : OPENAIP_DATA_MODE_HOSTED;
}

function isOpenAipRegionMode() {
    return getOpenAipDataMode() !== OPENAIP_DATA_MODE_LEGACY;
}

function isOpenAipHostedMode() {
    return getOpenAipDataMode() === OPENAIP_DATA_MODE_HOSTED;
}

function isValidOpenAipStaticNavaidDataset(parsed) {
    if (!parsed || Number(parsed.schemaVersion) !== 1 || !Array.isArray(parsed.navaids)) return false;
    if (parsed.navaids.length < OPENAIP_STATIC_NAVAIDS_MIN_COUNT) return false;
    const sample = parsed.navaids.find(item => item?.identifier === 'SUL') || parsed.navaids[0];
    return !!(
        sample
        && typeof sample.name === 'string'
        && Number.isFinite(Number(sample.lat))
        && Number.isFinite(Number(sample.lon))
    );
}

async function loadOpenAipStaticNavaids() {
    if (Array.isArray(openAipStaticNavaidState.items)) return openAipStaticNavaidState.items;
    if (openAipStaticNavaidState.loadPromise) return openAipStaticNavaidState.loadPromise;

    const tryParseResponse = async (response) => {
        if (!response?.ok) return null;
        try {
            const parsed = await response.json();
            return isValidOpenAipStaticNavaidDataset(parsed) ? parsed : null;
        } catch (_) {
            return null;
        }
    };
    const urls = [
        OPENAIP_STATIC_NAVAIDS_URL,
        'data/openaip-navaids.json',
        '/data/openaip-navaids.json',
        `${OPENAIP_STATIC_NAVAIDS_URL}?t=${Date.now()}`
    ];

    openAipStaticNavaidState.loadPromise = (async () => {
        let dataset = null;
        if (typeof caches !== 'undefined' && caches && typeof caches.match === 'function') {
            for (const url of urls) {
                try {
                    dataset = await tryParseResponse(await caches.match(url, { ignoreSearch: true }));
                    if (dataset) break;
                } catch (_) { }
            }
        }
        if (!dataset) {
            for (const url of urls) {
                try {
                    dataset = await tryParseResponse(await fetch(url, { cache: 'default' }));
                    if (dataset) break;
                } catch (_) { }
            }
        }
        if (!dataset) {
            for (const url of urls) {
                try {
                    dataset = await tryParseResponse(await fetch(url, { cache: 'reload' }));
                    if (dataset) break;
                } catch (_) { }
            }
        }
        if (!dataset) throw new Error('static_navaids_unavailable');

        openAipStaticNavaidState.items = dataset.navaids;
        openAipStaticNavaidState.byId = new Map(
            dataset.navaids
                .map(item => [String(item?.id || '').trim(), item])
                .filter(([id]) => id)
        );
        openAipStaticNavaidState.loadedAt = Date.now();
        openAipStaticNavaidState.generatedAt = String(dataset.generatedAt || '');
        openAipStaticNavaidState.lastError = '';
        console.info(
            '[OpenAIP Navaids] Statischer Fallback geladen:',
            dataset.navaids.length,
            'Einträge, Stand',
            openAipStaticNavaidState.generatedAt || 'unbekannt'
        );
        if (snapMode && map) refreshCachedNavDataWithStaticNavaids();
        if (isOpenAipOverlayEnabled() && openAipRegionState.payload) {
            openAipOverlayRenderState.navaidToken = '';
            renderOpenAipOverlayData(openAipRegionState.payload);
        }
        return openAipStaticNavaidState.items;
    })().catch((error) => {
        openAipStaticNavaidState.lastError = String(error?.message || error);
        console.warn('[OpenAIP Navaids] Statischer Fallback konnte nicht geladen werden:', openAipStaticNavaidState.lastError);
        return [];
    }).finally(() => {
        openAipStaticNavaidState.loadPromise = null;
    });

    return openAipStaticNavaidState.loadPromise;
}

window.gaGetOpenAipStaticNavaidStatus = function() {
    return {
        loaded: Array.isArray(openAipStaticNavaidState.items),
        count: Array.isArray(openAipStaticNavaidState.items) ? openAipStaticNavaidState.items.length : 0,
        loadedAt: openAipStaticNavaidState.loadedAt,
        generatedAt: openAipStaticNavaidState.generatedAt,
        lastError: openAipStaticNavaidState.lastError,
        activeSource: openAipStaticNavaidState.activeSource,
        activeCount: openAipStaticNavaidState.activeCount
    };
};

function isValidOpenAipStaticReportingPointDataset(parsed) {
    if (!parsed || Number(parsed.schema) !== 1 || !Array.isArray(parsed.points)) return false;
    if (parsed.points.length < OPENAIP_STATIC_REPORTING_POINTS_MIN_COUNT) return false;
    const sample = parsed.points[0];
    return !!(
        sample
        && typeof sample.name === 'string'
        && Number.isFinite(Number(sample.lat))
        && Number.isFinite(Number(sample.lon))
    );
}

async function loadOpenAipStaticReportingPoints() {
    if (Array.isArray(openAipStaticReportingPointState.items)) return openAipStaticReportingPointState.items;
    if (openAipStaticReportingPointState.loadPromise) return openAipStaticReportingPointState.loadPromise;

    const tryParseResponse = async (response) => {
        if (!response?.ok) return null;
        try {
            const parsed = await response.json();
            return isValidOpenAipStaticReportingPointDataset(parsed) ? parsed : null;
        } catch (_) {
            return null;
        }
    };
    const urls = [
        OPENAIP_STATIC_REPORTING_POINTS_URL,
        'data/openaip-reporting-points.json',
        '/data/openaip-reporting-points.json',
        `${OPENAIP_STATIC_REPORTING_POINTS_URL}?t=${Date.now()}`
    ];

    openAipStaticReportingPointState.loadPromise = (async () => {
        let dataset = null;
        if (typeof caches !== 'undefined' && caches && typeof caches.match === 'function') {
            for (const url of urls) {
                try {
                    dataset = await tryParseResponse(await caches.match(url, { ignoreSearch: true }));
                    if (dataset) break;
                } catch (_) { }
            }
        }
        if (!dataset) {
            for (const url of urls) {
                try {
                    dataset = await tryParseResponse(await fetch(url, { cache: 'default' }));
                    if (dataset) break;
                } catch (_) { }
            }
        }
        if (!dataset) {
            for (const url of urls) {
                try {
                    dataset = await tryParseResponse(await fetch(url, { cache: 'reload' }));
                    if (dataset) break;
                } catch (_) { }
            }
        }
        if (!dataset) throw new Error('static_reporting_points_unavailable');

        openAipStaticReportingPointState.items = dataset.points;
        openAipStaticReportingPointState.loadedAt = Date.now();
        openAipStaticReportingPointState.generatedAt = String(dataset.generatedAt || '');
        openAipStaticReportingPointState.lastError = '';
        console.info(
            '[OpenAIP VRPs] Statischer Fallback geladen:',
            dataset.points.length,
            'Einträge, Stand',
            openAipStaticReportingPointState.generatedAt || 'unbekannt'
        );
        if (snapMode && map) refreshCachedNavDataWithStaticNavaids();
        return openAipStaticReportingPointState.items;
    })().catch((error) => {
        openAipStaticReportingPointState.lastError = String(error?.message || error);
        console.warn('[OpenAIP VRPs] Statischer Fallback konnte nicht geladen werden:', openAipStaticReportingPointState.lastError);
        return [];
    }).finally(() => {
        openAipStaticReportingPointState.loadPromise = null;
    });

    return openAipStaticReportingPointState.loadPromise;
}

window.gaGetOpenAipStaticReportingPointStatus = function() {
    return {
        loaded: Array.isArray(openAipStaticReportingPointState.items),
        count: Array.isArray(openAipStaticReportingPointState.items) ? openAipStaticReportingPointState.items.length : 0,
        loadedAt: openAipStaticReportingPointState.loadedAt,
        generatedAt: openAipStaticReportingPointState.generatedAt,
        lastError: openAipStaticReportingPointState.lastError,
        activeSource: openAipStaticReportingPointState.activeSource,
        activeCount: openAipStaticReportingPointState.activeCount
    };
};

function updateOpenAipDataModeButtonUi() {
    const btn = document.getElementById('btnDebugAviationDataMode');
    if (!btn) return;
    const mode = getOpenAipDataMode();
    const regionMode = mode !== OPENAIP_DATA_MODE_LEGACY;
    const coolingDown = regionMode && openAipRegionState.retryAfter > Date.now();
    btn.textContent = mode === OPENAIP_DATA_MODE_HOSTED
        ? (coolingDown ? '🗃️ Aviation DB: Hosted (wartet)' : '🗃️ Aviation DB: Hosted')
        : (mode === OPENAIP_DATA_MODE_REGION
            ? (coolingDown ? '🧭 OpenAIP: V2 (wartet)' : '🧭 OpenAIP: V2')
            : '🧭 OpenAIP: Legacy');
    btn.style.background = mode === OPENAIP_DATA_MODE_HOSTED
        ? (coolingDown ? '#8a5a20' : '#2E8B57')
        : (mode === OPENAIP_DATA_MODE_REGION ? '#2563a8' : '#8a5a20');
    btn.style.color = '#fff';
    btn.title = mode === OPENAIP_DATA_MODE_HOSTED
        ? (coolingDown
            ? 'Die gehostete Datenquelle und OpenAIP V2 sind vorübergehend im Cooldown. Vorhandene Daten bleiben sichtbar. Antippen wechselt direkt zu V2.'
            : 'Primäre, vierwöchig aktualisierte Datenbank. Bei Fehlern wird automatisch OpenAIP V2 verwendet. Antippen wechselt direkt zu V2.')
        : (mode === OPENAIP_DATA_MODE_REGION
            ? 'OpenAIP V2 Regionscache ohne gehostete Primärquelle. Antippen wechselt zum alten Abrufmodell.'
            : 'Altes OpenAIP-Abrufmodell mit getrennten Requests. Antippen aktiviert wieder die gehostete Datenbank.');
}
window.updateOpenAipDataModeButtonUi = updateOpenAipDataModeButtonUi;

function getOpenAipVisibleBounds() {
    if (!map) return null;
    const b = map.getBounds();
    const west = Math.max(-180, Number(b.getWest()));
    const south = Math.max(-90, Number(b.getSouth()));
    const east = Math.min(180, Number(b.getEast()));
    const north = Math.min(90, Number(b.getNorth()));
    if (![west, south, east, north].every(Number.isFinite) || east <= west || north <= south) return null;
    return { west, south, east, north };
}

function fitOpenAipRegionRange(center, span, min, max) {
    let low = center - (span / 2);
    let high = center + (span / 2);
    if (low < min) {
        high += min - low;
        low = min;
    }
    if (high > max) {
        low -= high - max;
        high = max;
    }
    return { low: Math.max(min, low), high: Math.min(max, high) };
}

function buildOpenAipRegionCoverage(view, options = {}) {
    if (!view) return null;
    const maxSpanDeg = Number.isFinite(Number(options.maxSpanDeg))
        ? Math.max(OPENAIP_REGION_GRID_DEG, Number(options.maxSpanDeg))
        : OPENAIP_REGION_MAX_SPAN_DEG;
    const width = view.east - view.west;
    const height = view.north - view.south;
    if (width <= 0 || height <= 0 || width > maxSpanDeg || height > maxSpanDeg) {
        return null;
    }

    const lonPadding = Math.max(0.5, Math.min(0.9, width * 0.3));
    const latPadding = Math.max(0.4, Math.min(0.75, height * 0.3));
    const roundSpan = value => Math.ceil(value / OPENAIP_REGION_GRID_DEG) * OPENAIP_REGION_GRID_DEG;
    const targetWidth = Math.min(maxSpanDeg, roundSpan(width + (2 * lonPadding)));
    const targetHeight = Math.min(maxSpanDeg, roundSpan(height + (2 * latPadding)));
    if (targetWidth < width || targetHeight < height) return null;

    const centerLon = Math.round(((view.west + view.east) / 2) / OPENAIP_REGION_GRID_DEG) * OPENAIP_REGION_GRID_DEG;
    const centerLat = Math.round(((view.south + view.north) / 2) / OPENAIP_REGION_GRID_DEG) * OPENAIP_REGION_GRID_DEG;
    let lonRange = fitOpenAipRegionRange(centerLon, targetWidth, -180, 180);
    let latRange = fitOpenAipRegionRange(centerLat, targetHeight, -90, 90);

    if (view.west < lonRange.low) lonRange = fitOpenAipRegionRange(view.west + (targetWidth / 2), targetWidth, -180, 180);
    if (view.east > lonRange.high) lonRange = fitOpenAipRegionRange(view.east - (targetWidth / 2), targetWidth, -180, 180);
    if (view.south < latRange.low) latRange = fitOpenAipRegionRange(view.south + (targetHeight / 2), targetHeight, -90, 90);
    if (view.north > latRange.high) latRange = fitOpenAipRegionRange(view.north - (targetHeight / 2), targetHeight, -90, 90);

    const coverage = {
        west: Number(lonRange.low.toFixed(3)),
        south: Number(latRange.low.toFixed(3)),
        east: Number(lonRange.high.toFixed(3)),
        north: Number(latRange.high.toFixed(3))
    };
    coverage.key = `${coverage.west.toFixed(3)},${coverage.south.toFixed(3)},${coverage.east.toFixed(3)},${coverage.north.toFixed(3)}`;
    return coverage;
}

function openAipRegionContainsView(coverage, view) {
    if (!coverage || !view) return false;
    const viewWidth = view.east - view.west;
    const viewHeight = view.north - view.south;
    const coverageWidth = Number(coverage.east) - Number(coverage.west);
    const coverageHeight = Number(coverage.north) - Number(coverage.south);
    const lonGuardRoom = Math.max(0, ((coverageWidth - viewWidth) / 2) - 0.01);
    const latGuardRoom = Math.max(0, ((coverageHeight - viewHeight) / 2) - 0.01);
    const lonGuard = Math.min(0.15, Math.max(0.04, viewWidth * 0.08), lonGuardRoom);
    const latGuard = Math.min(0.12, Math.max(0.04, viewHeight * 0.08), latGuardRoom);
    return view.west - lonGuard >= coverage.west
        && view.east + lonGuard <= coverage.east
        && view.south - latGuard >= coverage.south
        && view.north + latGuard <= coverage.north;
}

function openAipCoverageContainsBounds(coverage, bounds) {
    if (!coverage || !bounds) return false;
    return bounds.west >= coverage.west
        && bounds.east <= coverage.east
        && bounds.south >= coverage.south
        && bounds.north <= coverage.north;
}

function normalizeOpenAipBounds(bounds) {
    const west = Math.max(-180, Number(bounds?.west));
    const south = Math.max(-90, Number(bounds?.south));
    const east = Math.min(180, Number(bounds?.east));
    const north = Math.min(90, Number(bounds?.north));
    if (![west, south, east, north].every(Number.isFinite) || east <= west || north <= south) return null;
    return { west, south, east, north };
}

function isOpenAipSnapshotCollectionAvailable(payload, collectionKey) {
    if (!payload || !Array.isArray(payload[collectionKey])) return false;
    const collectionMeta = payload?.meta?.collections?.[collectionKey];
    return !collectionMeta || Number(collectionMeta.errorStatus) === 0;
}

function isOpenAipSnapshotSufficient(payload, requiredCollection = '') {
    if (requiredCollection) {
        return isOpenAipSnapshotCollectionAvailable(payload, requiredCollection);
    }
    return ['airspaces', 'airports', 'navaids', 'reportingPoints']
        .every(collection => isOpenAipSnapshotCollectionAvailable(payload, collection));
}

function rememberOpenAipAuxSnapshot(key, payload) {
    openAipAuxSnapshotCache.delete(key);
    openAipAuxSnapshotCache.set(key, { payload, storedAt: Date.now() });
    while (openAipAuxSnapshotCache.size > OPENAIP_ROUTE_MAX_REGIONS) {
        const oldestKey = openAipAuxSnapshotCache.keys().next().value;
        if (!oldestKey) break;
        openAipAuxSnapshotCache.delete(oldestKey);
    }
}

async function fetchOpenAipV2SnapshotCoverage(coverage) {
    // Seit 17.11.2026 stillgelegt: OpenAIP (API v1.1) kennt keine bbox-Abfragen
    // mehr und sperrt sie; der Worker antwortet darauf nur noch mit 410.
    // Ohne Netzabruf sofort ablehnen – die gehostete GA Aviation DB ist die
    // einzige Quelle für Ausschnitte.
    if (OPENAIP_BBOX_RETIRED) {
        const error = new Error('openaip_bbox_retired');
        error.status = 410;
        error.retryAfterMs = 0;
        throw error;
    }
    const url = `${OPENAIP_PROXY_BASE}/api/openaip/snapshot?bbox=${encodeURIComponent(coverage.key)}`;
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) {
        const error = new Error(`snapshot_http_${response.status}`);
        error.status = response.status;
        const retryAfterSeconds = Number(response.headers.get('Retry-After'));
        error.retryAfterMs = Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
            ? retryAfterSeconds * 1000
            : 0;
        throw error;
    }
    const payload = await response.json();
    if (!payload
        || !Array.isArray(payload.airports)
        || !Array.isArray(payload.airspaces)
        || !Array.isArray(payload.navaids)
        || !Array.isArray(payload.reportingPoints)) {
        throw new Error('snapshot_invalid_payload');
    }
    payload.meta = {
        ...(payload.meta && typeof payload.meta === 'object' ? payload.meta : {}),
        source: 'v2'
    };
    return payload;
}

async function fetchOpenAipSnapshotCoverage(coverage, requiredCollection = '') {
    if (!coverage?.key) throw new Error('openaip_region_invalid_coverage');
    if (openAipRegionState.payload
        && openAipRegionState.key === coverage.key
        && isOpenAipSnapshotSufficient(openAipRegionState.payload, requiredCollection)) {
        return openAipRegionState.payload;
    }

    const sourceMode = isOpenAipHostedMode() ? OPENAIP_DATA_MODE_HOSTED : OPENAIP_DATA_MODE_REGION;
    const requestKey = `${sourceMode}|${coverage.key}|${requiredCollection || 'all'}`;
    const cached = openAipAuxSnapshotCache.get(requestKey);
    if (cached && (Date.now() - cached.storedAt) < OPENAIP_AUX_CACHE_MS) {
        if (isOpenAipSnapshotSufficient(cached.payload, requiredCollection)) {
            return cached.payload;
        }
        // Ein Teilstand ohne die für diesen Verbraucher nötige Sammlung darf
        // einen späteren Retry nicht fünf Minuten lang aus dem RAM beantworten.
        openAipAuxSnapshotCache.delete(requestKey);
    }
    const existing = openAipAuxSnapshotInflight.get(requestKey);
    if (existing) return existing;

    const request = (async () => {
        let payload = null;
        if (isOpenAipHostedMode() && window.gaHostedAviationData?.fetchSnapshot) {
            try {
                payload = await window.gaHostedAviationData.fetchSnapshot(coverage, {
                    collections: requiredCollection ? [requiredCollection] : undefined
                });
            } catch (hostedError) {
                window.gaHostedAviationData.recordFallback?.(hostedError);
                console.warn(
                    '[Aviation Data Hosted] Abruf fehlgeschlagen (kein OpenAIP-Ausschnitt mehr als Rückfall):',
                    String(hostedError?.message || hostedError)
                );
            }
        }
        if (!payload) {
            payload = await fetchOpenAipV2SnapshotCoverage(coverage);
        }
        if (!isOpenAipSnapshotSufficient(payload, requiredCollection)) {
            throw new Error(`openaip_${requiredCollection || 'snapshot'}_temporarily_unavailable`);
        }
        rememberOpenAipAuxSnapshot(requestKey, payload);
        return payload;
    })();
    openAipAuxSnapshotInflight.set(requestKey, request);
    try {
        return await request;
    } finally {
        if (openAipAuxSnapshotInflight.get(requestKey) === request) {
            openAipAuxSnapshotInflight.delete(requestKey);
        }
    }
}

function buildOpenAipCoveragesForBounds(bounds) {
    const normalized = normalizeOpenAipBounds(bounds);
    if (!normalized) return [];
    const width = normalized.east - normalized.west;
    const height = normalized.north - normalized.south;
    const columns = Math.max(1, Math.ceil(width / OPENAIP_ROUTE_TILE_SPAN_DEG));
    const rows = Math.max(1, Math.ceil(height / OPENAIP_ROUTE_TILE_SPAN_DEG));
    if ((columns * rows) > OPENAIP_ROUTE_MAX_REGIONS) {
        throw new Error('openaip_route_too_many_regions');
    }

    const coverages = [];
    const seenKeys = new Set();
    for (let row = 0; row < rows; row += 1) {
        const cellSouth = normalized.south + ((height * row) / rows);
        const cellNorth = normalized.south + ((height * (row + 1)) / rows);
        for (let column = 0; column < columns; column += 1) {
            const cellWest = normalized.west + ((width * column) / columns);
            const cellEast = normalized.west + ((width * (column + 1)) / columns);
            const coverage = buildOpenAipRegionCoverage({
                west: cellWest,
                south: cellSouth,
                east: cellEast,
                north: cellNorth
            });
            if (!coverage || seenKeys.has(coverage.key)) continue;
            seenKeys.add(coverage.key);
            coverages.push(coverage);
        }
    }
    if (!coverages.length) throw new Error('openaip_region_invalid_coverage');
    return coverages;
}

async function getOpenAipSnapshotsForBounds(bounds, requiredCollection = '') {
    const normalized = normalizeOpenAipBounds(bounds);
    if (!normalized) throw new Error('openaip_region_invalid_bounds');

    if (openAipRegionState.payload
        && openAipCoverageContainsBounds(openAipRegionState.coverage, normalized)
        && (!requiredCollection || isOpenAipSnapshotCollectionAvailable(openAipRegionState.payload, requiredCollection))) {
        return [openAipRegionState.payload];
    }

    const payloads = [];
    const coverages = buildOpenAipCoveragesForBounds(normalized);
    // Bewusst nacheinander: Lange Routen dürfen beim Worker keinen Burst aus
    // mehreren Regionssnapshots auslösen.
    for (const coverage of coverages) {
        const payload = await fetchOpenAipSnapshotCoverage(coverage, requiredCollection);
        if (requiredCollection && !isOpenAipSnapshotCollectionAvailable(payload, requiredCollection)) {
            openAipAuxSnapshotCache.delete(coverage.key);
            const error = new Error(`openaip_${requiredCollection}_temporarily_unavailable`);
            const collectionStatus = Number(payload?.meta?.collections?.[requiredCollection]?.errorStatus) || 0;
            const retryAfterSeconds = Number(payload?.meta?.retryAfterSeconds);
            error.status = collectionStatus;
            error.retryAfterMs = Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
                ? retryAfterSeconds * 1000
                : 0;
            throw error;
        }
        payloads.push(payload);
    }
    return payloads;
}

async function getOpenAipV2SnapshotsForBounds(bounds, requiredCollections = '') {
    const normalized = normalizeOpenAipBounds(bounds);
    if (!normalized) throw new Error('openaip_region_invalid_bounds');
    const coverages = buildOpenAipCoveragesForBounds(normalized);
    if (!coverages.length) throw new Error('openaip_region_invalid_coverage');
    const required = Array.isArray(requiredCollections)
        ? requiredCollections
        : (requiredCollections ? [requiredCollections] : []);
    const payloads = [];
    for (const coverage of coverages) {
        const payload = await fetchOpenAipV2SnapshotCoverage(coverage);
        const sufficient = required.length
            ? required.every(collection => isOpenAipSnapshotCollectionAvailable(payload, collection))
            : isOpenAipSnapshotSufficient(payload);
        if (!sufficient) {
            throw new Error(`openaip_${required.join('_') || 'snapshot'}_temporarily_unavailable`);
        }
        payloads.push(payload);
    }
    return payloads;
}

window.gaGetAviationSnapshotForBounds = async function(bounds, collections = []) {
    const knownCollections = ['airspaces', 'airports', 'navaids', 'reportingPoints'];
    const requestedCollections = Array.isArray(collections) && collections.length
        ? [...new Set(collections.map(value => String(value || '').trim()).filter(Boolean))]
        : knownCollections;
    if (!requestedCollections.length || requestedCollections.some(name => !knownCollections.includes(name))) {
        throw new Error('aviation_collections_invalid');
    }
    const normalized = normalizeOpenAipBounds(bounds);
    if (!normalized) throw new Error('aviation_bounds_invalid');

    let payloads = null;
    let hostedFailed = false;
    if (isOpenAipHostedMode() && window.gaHostedAviationData?.fetchSnapshot) {
        try {
            payloads = [await window.gaHostedAviationData.fetchSnapshot(normalized, {
                collections: requestedCollections
            })];
        } catch (hostedError) {
            hostedFailed = true;
            window.gaHostedAviationData.recordFallback?.(hostedError);
            console.warn(
                `[Aviation Data Hosted] ${requestedCollections.join(', ')} nicht verfügbar (kein OpenAIP-Ausschnitt mehr als Rückfall):`,
                String(hostedError?.message || hostedError)
            );
        }
    }
    if (!payloads) {
        if (requestedCollections.length > 1) {
            payloads = await getOpenAipV2SnapshotsForBounds(normalized, requestedCollections);
        } else {
            const requiredCollection = requestedCollections[0];
            payloads = hostedFailed
                ? await getOpenAipV2SnapshotsForBounds(normalized, requiredCollection)
                : await getOpenAipSnapshotsForBounds(normalized, requiredCollection);
        }
    }

    const payloadSources = [...new Set(
        payloads.map(payload => String(payload?.meta?.source || 'v2'))
    )];
    const result = {
        bbox: [normalized.west, normalized.south, normalized.east, normalized.north],
        airspaces: [],
        airports: [],
        navaids: [],
        reportingPoints: [],
        meta: {
            source: payloadSources.length === 1 ? payloadSources[0] : 'combined',
            fetchedAtMs: Date.now(),
            partial: false,
            collections: Object.fromEntries(
                knownCollections.map(collection => [
                    collection,
                    requestedCollections.includes(collection)
                        ? { errorStatus: 0 }
                        : { errorStatus: 204, skipped: true }
                ])
            )
        }
    };
    const byCollection = Object.fromEntries(
        requestedCollections.map(collection => [collection, new Map()])
    );
    payloads.forEach((payload) => {
        requestedCollections.forEach((collection) => {
            const items = Array.isArray(payload?.[collection]) ? payload[collection] : [];
            items.forEach((item, index) => {
                const key = String(item?._id || item?.id || `${item?.name || collection}:${index}`);
                if (!byCollection[collection].has(key)) byCollection[collection].set(key, item);
            });
        });
    });
    requestedCollections.forEach((collection) => {
        result[collection] = [...byCollection[collection].values()];
    });
    return result;
};

window.gaGetAviationCollectionForBounds = async function(collection, bounds) {
    const collectionName = String(collection || '').trim();
    const payload = await window.gaGetAviationSnapshotForBounds(bounds, [collectionName]);
    return payload[collectionName];
};

window.gaGetOpenAipRouteAirspaces = async function(bounds) {
    return window.gaGetAviationCollectionForBounds('airspaces', bounds);
};



function seedOpenAipAirportFrequencies(airports) {
    if (typeof freqCache === 'undefined' || !Array.isArray(airports)) return;
    const labels = {
        TWR: 'Turm', TOWER: 'Turm',
        GND: 'Rollkontrolle', GROUND: 'Rollkontrolle',
        ATIS: 'ATIS', INFO: 'Information', INFORMATION: 'Information',
        RADIO: 'Radio', CTAF: 'Radio', UNICOM: 'Radio', MULTICOM: 'Radio',
        APP: 'Anflug', APPROACH: 'Anflug',
        DEP: 'Abflug', DEPARTURE: 'Abflug',
        FIS: 'FIS', APRON: 'Vorfeld', AWOS: 'AWOS'
    };
    airports.forEach((airport) => {
        const icao = String(airport?.icaoCode || airport?.icao || airport?.designator || '').trim().toUpperCase();
        if (!icao || Object.prototype.hasOwnProperty.call(freqCache, icao)) return;
        const frequencies = Array.isArray(airport?.frequencies) ? airport.frequencies : [];
        freqCache[icao] = frequencies
            .filter(f => f && f.value !== undefined && f.value !== null)
            .map((f) => {
                const rawName = String(f.name || '').trim();
                return {
                    label: f.type === 15 || /\bATIS\b/i.test(rawName) ? 'ATIS' : (labels[rawName.toUpperCase()] || rawName || 'Freq'),
                    value: f.value
                };
            });
    });
}

function getOpenAipNavaidCacheBounds(payload = null) {
    const bbox = payload?.bbox;
    if (Array.isArray(bbox) && bbox.length === 4) {
        const [west, south, east, north] = bbox.map(Number);
        const normalized = normalizeOpenAipBounds({ west, south, east, north });
        if (normalized) return normalized;
    }
    const view = getOpenAipVisibleBounds();
    if (!view) return null;
    return buildOpenAipRegionCoverage(view);
}

function buildOpenAipNavaidCacheEntry(item, source = 'live') {
    return window.GAMapNavpointCore.navaid(item, source, openAipStaticNavaidState.byId);
}

function getStaticOpenAipNavaidEntries(bounds) {
    if (!bounds || !Array.isArray(openAipStaticNavaidState.items)) return [];
    const entries = [];
    for (const item of openAipStaticNavaidState.items) {
        const lat = Number(item?.lat);
        const lon = Number(item?.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        if (lat < bounds.south || lat > bounds.north || lon < bounds.west || lon > bounds.east) continue;
        const entry = buildOpenAipNavaidCacheEntry(item, 'static');
        if (entry) entries.push(entry);
    }
    return entries;
}

function setOpenAipActiveNavaidSource(source, count) {
    openAipStaticNavaidState.activeSource = String(source || 'none');
    openAipStaticNavaidState.activeCount = Math.max(0, Number(count) || 0);
}

function buildOpenAipReportingPointCacheEntry(item, source = 'live') {
    return window.GAMapNavpointCore.reportingPoint(item, source);
}

function getStaticOpenAipReportingPointEntries(bounds) {
    if (!bounds || !Array.isArray(openAipStaticReportingPointState.items)) return [];
    const entries = [];
    for (const item of openAipStaticReportingPointState.items) {
        const lat = Number(item?.lat);
        const lon = Number(item?.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        if (lat < bounds.south || lat > bounds.north || lon < bounds.west || lon > bounds.east) continue;
        const entry = buildOpenAipReportingPointCacheEntry(item, 'static');
        if (entry) entries.push(entry);
    }
    return entries;
}

function setOpenAipActiveReportingPointSource(source, count) {
    openAipStaticReportingPointState.activeSource = String(source || 'none');
    openAipStaticReportingPointState.activeCount = Math.max(0, Number(count) || 0);
}

function buildGlobalAirportSnapEntries(bounds) {
    const database = typeof globalAirports === 'object' ? globalAirports : null;
    return window.GAMapNavpointCore.globalAirports(bounds, gaAirportsNearBounds(database, bounds));
}

function mergeGlobalAirportSnapEntries(bounds = null) {
    if (!snapMode || !map || !hasGlobalAirportsForMapClicks()) return 0;
    const zoom = Number(map.getZoom && map.getZoom());
    const retained = Array.isArray(cachedNavData)
        ? cachedNavData.filter(item => item?.airportSnapSource !== 'global-fallback')
        : [];
    if (!Number.isFinite(zoom) || zoom < GLOBAL_AIRPORT_SNAP_MIN_ZOOM) {
        cachedNavData = retained;
        return 0;
    }
    const targetBounds = bounds || getOpenAipVisibleBounds();
    const fallbackEntries = buildGlobalAirportSnapEntries(targetBounds);
    const existingAirports = new Set(retained
        .filter(item => item?.type === 'APT' || String(item?.name || '').startsWith('APT '))
        .map(item => String(item?.airportIcao || item?.sourceId || `${Number(item?.lat).toFixed(5)},${Number(item?.lng).toFixed(5)}`).trim().toUpperCase())
        .filter(Boolean));
    const additions = fallbackEntries.filter(item => {
        const key = String(item.airportIcao || `${Number(item.lat).toFixed(5)},${Number(item.lng).toFixed(5)}`).trim().toUpperCase();
        if (!key || existingAirports.has(key)) return false;
        existingAirports.add(key);
        return true;
    });
    cachedNavData = retained.concat(additions);
    return additions.length;
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('ga:global-airports-ready', () => {
        if (snapMode && map) mergeGlobalAirportSnapEntries();
        openAipOverlayRenderState.airportKey = '';
        renderKnownAirportOverlaySources();
    });
}

function replaceCachedNavDataWithStaticFallback() {
    if (!snapMode || !map) return;
    const bounds = getOpenAipNavaidCacheBounds();
    if (!bounds) return;
    const retained = Array.isArray(cachedNavData)
        ? cachedNavData.filter(item => item?.type !== 'NAVAID' && item?.type !== 'RPP')
        : [];
    const fallbackEntries = getStaticOpenAipNavaidEntries(bounds);
    const reportingPointEntries = getStaticOpenAipReportingPointEntries(bounds);
    cachedNavData = [
        ...fallbackEntries,
        ...reportingPointEntries,
        ...retained
    ];
    setOpenAipActiveNavaidSource('static', fallbackEntries.length);
    setOpenAipActiveReportingPointSource('static', reportingPointEntries.length);
    mergeGlobalAirportSnapEntries(bounds);
}

function refreshCachedNavDataWithStaticNavaids() {
    if (!snapMode || !map) return;
    const view = getOpenAipVisibleBounds();
    if (
        openAipRegionState.payload
        && openAipCoverageContainsBounds(openAipRegionState.coverage, view)
    ) {
        replaceCachedNavDataFromOpenAip(openAipRegionState.payload);
        return;
    }
    replaceCachedNavDataWithStaticFallback();
}

function replaceCachedNavDataFromOpenAip(payload) {
    const next = [];
    const navArray = Array.isArray(payload?.navaids) ? payload.navaids : [];
    const repArray = Array.isArray(payload?.reportingPoints) ? payload.reportingPoints : [];
    const aptArray = Array.isArray(payload?.airports) ? payload.airports : [];
    const liveNavaidsAvailable = isOpenAipSnapshotCollectionAvailable(payload, 'navaids');
    const liveReportingPointsAvailable = isOpenAipSnapshotCollectionAvailable(payload, 'reportingPoints');
    const liveAirportsAvailable = isOpenAipSnapshotCollectionAvailable(payload, 'airports');
    const payloadSource = payload?.meta?.source === 'hosted' ? 'hosted' : 'live';
    const navaidEntries = liveNavaidsAvailable
        ? navArray.map(item => buildOpenAipNavaidCacheEntry(item, payloadSource)).filter(Boolean)
        : getStaticOpenAipNavaidEntries(getOpenAipNavaidCacheBounds(payload));
    next.push(...navaidEntries);
    setOpenAipActiveNavaidSource(liveNavaidsAvailable ? payloadSource : 'static', navaidEntries.length);
    const reportingPointEntries = liveReportingPointsAvailable
        ? repArray.map(item => buildOpenAipReportingPointCacheEntry(item, payloadSource)).filter(Boolean)
        : getStaticOpenAipReportingPointEntries(getOpenAipNavaidCacheBounds(payload));
    next.push(...reportingPointEntries);
    setOpenAipActiveReportingPointSource(
        liveReportingPointsAvailable ? payloadSource : 'static',
        reportingPointEntries.length
    );
    if (liveAirportsAvailable) {
        aptArray.forEach((i) => {
            const entry = window.GAMapNavpointCore.airport(i);
            if (entry) next.push(entry);
        });
    }
    seedOpenAipAirportFrequencies(aptArray);
    seedOpenAipAirportRunways(aptArray);
    cachedNavData = next;
    // Ein erfolgreicher OpenAIP-Airport-Abruf kann trotzdem leer oder unvollständig
    // sein. Deshalb den sichtbaren Ausschnitt der bereits geladenen globalen
    // Flugplatzdatei immer ergänzen; echte OpenAIP-Treffer behalten beim Deduplizieren
    // Vorrang. So kann ein später Snapshot das funktionierende APT-Snapping nicht
    // wieder aus dem gemeinsamen Pool entfernen.
    mergeGlobalAirportSnapEntries();
}

function getOpenAipViewportCollections(zoom) {
    const requested = [];
    if (isOpenAipOverlayEnabled()) {
        requested.push('airspaces');
        if (zoom >= OPENAIP_OVERLAY_NAVAID_MIN_ZOOM) requested.push('navaids');
        if (zoom >= OPENAIP_OVERLAY_AIRPORT_MIN_ZOOM) requested.push('airports');
    }
    // Unterhalb Zoom 8 bleiben fürs Snapping die statischen Navaid-/VRP-Daten
    // und die globale Flughafenbasis aktiv. Dadurch muss ein weiter
    // Desktop-Ausschnitt nicht alle vier Hosted-Sammlungen auf einmal laden.
    if (snapMode && zoom >= 8) {
        requested.push('airports', 'navaids', 'reportingPoints');
    }
    return [...new Set(requested)];
}

function openAipPayloadHasCollections(payload, collections = []) {
    return collections.every(collection => isOpenAipSnapshotCollectionAvailable(payload, collection));
}

async function ensureOpenAipRegionSnapshot() {
    if (!map || !isOpenAipRegionMode() || (!snapMode && !isOpenAipOverlayEnabled())) return;
    if (typeof window.gaShouldPauseNetwork === 'function' && window.gaShouldPauseNetwork('openaip-region')) {
        window.gaRunWhenAwake?.('openaip-region', () => ensureOpenAipRegionSnapshot());
        return;
    }
    const zoom = Number(map.getZoom && map.getZoom());
    if (!Number.isFinite(zoom) || zoom < OPENAIP_OVERLAY_MIN_ZOOM) {
        if (isOpenAipOverlayEnabled()) setOpenAipOverlayContentVisible(false);
        if (snapMode) refreshCachedNavDataWithStaticNavaids();
        return;
    }
    const view = getOpenAipVisibleBounds();
    if (!view) return;
    const requestedCollections = getOpenAipViewportCollections(zoom);
    if (!requestedCollections.length) {
        if (snapMode) refreshCachedNavDataWithStaticNavaids();
        return openAipRegionState.payload;
    }
    const currentPayloadHasCollections = openAipPayloadHasCollections(
        openAipRegionState.payload,
        requestedCollections
    );
    if (openAipRegionState.payload && openAipRegionContainsView(openAipRegionState.coverage, view)) {
        if (snapMode && cachedNavData.length === 0) replaceCachedNavDataFromOpenAip(openAipRegionState.payload);
        if (isOpenAipOverlayEnabled()) {
            renderOpenAipOverlayData(openAipRegionState.payload);
        }
        if (currentPayloadHasCollections && (!openAipRegionState.partial || openAipRegionState.retryAfter > Date.now())) {
            return openAipRegionState.payload;
        }
    } else if (openAipRegionState.retryAfter > Date.now()) {
        if (snapMode) refreshCachedNavDataWithStaticNavaids();
        return openAipRegionState.payload;
    }
    if (openAipRegionState.inFlight) return openAipRegionState.inFlight;

    const coverage = buildOpenAipRegionCoverage(view, {
        maxSpanDeg: OPENAIP_VIEWPORT_MAX_SPAN_DEG
    });
    if (!coverage) {
        console.warn(
            `[OpenAIP Region] Kartenausschnitt ist breiter als die zulässige ${OPENAIP_VIEWPORT_MAX_SPAN_DEG}°-Viewport-Abdeckung. `
            + 'Bitte etwas hineinzoomen.'
        );
        return openAipRegionState.payload;
    }
    if (
        openAipRegionState.payload
        && openAipRegionState.key === coverage.key
        && currentPayloadHasCollections
        && !openAipRegionState.partial
    ) {
        if (isOpenAipOverlayEnabled()) {
            renderOpenAipOverlayData(openAipRegionState.payload);
        }
        return openAipRegionState.payload;
    }

    const requestSeq = ++openAipRegionState.requestSeq;
    const requestPromise = (async () => {
        try {
            const payload = typeof window.gaGetAviationSnapshotForBounds === 'function'
                ? await window.gaGetAviationSnapshotForBounds(coverage, requestedCollections)
                : await fetchOpenAipSnapshotCoverage(
                    coverage,
                    requestedCollections.length === 1 ? requestedCollections[0] : ''
                );
            if (requestSeq !== openAipRegionState.requestSeq || !isOpenAipRegionMode()) return payload;
            openAipRegionState.coverage = coverage;
            openAipRegionState.key = coverage.key;
            openAipRegionState.payload = payload;
            openAipRegionState.lastFetchedAt = Date.now();
            openAipRegionState.lastError = '';
            openAipRegionState.partial = !!payload?.meta?.partial;
            openAipRegionState.activeSource = String(payload?.meta?.source || 'v2');
            const partialRetrySeconds = Number(payload?.meta?.retryAfterSeconds);
            openAipRegionState.retryAfter = openAipRegionState.partial
                ? Date.now() + Math.max(
                    15 * 1000,
                    (Number.isFinite(partialRetrySeconds) && partialRetrySeconds > 0 ? partialRetrySeconds : 60) * 1000
                )
                : 0;
            openAipRegionState.consecutiveFailures = 0;
            updateOpenAipDataModeButtonUi();
            if (snapMode) replaceCachedNavDataFromOpenAip(payload);
            const currentView = getOpenAipVisibleBounds();
            if (isOpenAipOverlayEnabled() && openAipRegionContainsView(coverage, currentView)) {
                renderOpenAipOverlayData(payload);
            }
            if (payload?.meta?.stale) {
                console.warn('[OpenAIP Region] Letzten erfolgreichen Cache-Stand verwendet; Aktualisierung war nicht möglich.');
            }
            if (openAipRegionState.partial) {
                const missingCollections = Object.entries(payload?.meta?.collections || {})
                    .filter(([, meta]) => Number(meta?.errorStatus) > 0)
                    .map(([key]) => key);
                console.warn(
                    '[OpenAIP Region] Teilstand geladen; fehlende Sammlungen werden später erneut versucht:',
                    missingCollections.join(', ') || 'unbekannt'
                );
            }
            return payload;
        } catch (err) {
            if (requestSeq === openAipRegionState.requestSeq) {
                openAipRegionState.lastError = String(err?.message || err);
                openAipRegionState.consecutiveFailures += 1;
                const status = Number(err?.status) || 0;
                const baseDelayMs = status === 429 ? 60 * 1000 : (status >= 500 ? 30 * 1000 : 15 * 1000);
                const exponentialDelayMs = baseDelayMs * Math.pow(2, Math.min(3, openAipRegionState.consecutiveFailures - 1));
                openAipRegionState.retryAfter = Date.now() + Math.max(
                    Number(err?.retryAfterMs) || 0,
                    Math.min(5 * 60 * 1000, exponentialDelayMs)
                );
                updateOpenAipDataModeButtonUi();
                console.warn('[OpenAIP Region] Laden fehlgeschlagen; vorhandene Kartendaten bleiben sichtbar:', openAipRegionState.lastError);
                if (snapMode) refreshCachedNavDataWithStaticNavaids();
            }
            return openAipRegionState.payload;
        }
    })();
    openAipRegionState.inFlight = requestPromise;
    try {
        return await requestPromise;
    } finally {
        if (openAipRegionState.inFlight === requestPromise) {
            openAipRegionState.inFlight = null;
            const latestView = getOpenAipVisibleBounds();
            const latestZoom = Number(map?.getZoom?.());
            const latestCollections = Number.isFinite(latestZoom)
                ? getOpenAipViewportCollections(latestZoom)
                : [];
            const missingLatestCollections = !openAipPayloadHasCollections(
                openAipRegionState.payload,
                latestCollections
            );
            if (isOpenAipRegionMode()
                && latestView
                && openAipRegionState.payload
                && openAipRegionState.key === coverage.key
                && (
                    !openAipRegionContainsView(openAipRegionState.coverage, latestView)
                    || missingLatestCollections
                )) {
                setTimeout(ensureOpenAipRegionSnapshot, 0);
            }
        }
    }
}

window.setOpenAipDataMode = function(mode) {
    if (OPENAIP_BBOX_RETIRED) mode = OPENAIP_DATA_MODE_HOSTED;
    const nextMode = mode === OPENAIP_DATA_MODE_LEGACY
        ? OPENAIP_DATA_MODE_LEGACY
        : (mode === OPENAIP_DATA_MODE_REGION ? OPENAIP_DATA_MODE_REGION : OPENAIP_DATA_MODE_HOSTED);
    if (nextMode === getOpenAipDataMode()) {
        updateOpenAipDataModeButtonUi();
        return;
    }
    localStorage.setItem(OPENAIP_DATA_MODE_STORAGE_KEY, nextMode);
    ++openAipRegionState.requestSeq;
    ++openAipOverlayFetchSeq;
    openAipRegionState.coverage = null;
    openAipRegionState.key = '';
    openAipRegionState.payload = null;
    openAipRegionState.inFlight = null;
    openAipRegionState.lastError = '';
    openAipRegionState.retryAfter = 0;
    openAipRegionState.consecutiveFailures = 0;
    openAipRegionState.partial = false;
    openAipRegionState.activeSource = 'none';
    openAipAuxSnapshotCache.clear();
    openAipAuxSnapshotInflight.clear();
    openAipOverlayState.inFlight = false;
    openAipOverlayState.lastKey = '';
    openAipOverlayState.lastFetchedAt = 0;
    cachedNavData = [];
    setOpenAipActiveNavaidSource('none', 0);
    setOpenAipActiveReportingPointSource('none', 0);
    clearOpenAipOverlayLayer();
    updateOpenAipDataModeButtonUi();
    if (nextMode !== OPENAIP_DATA_MODE_LEGACY) {
        ensureOpenAipRegionSnapshot();
    } else {
        if (snapMode) fetchOpenAIPDataLegacy();
        if (isOpenAipOverlayEnabled()) refreshOpenAipOverlayLegacy(true);
    }
};

window.toggleOpenAipDataMode = function() {
    const current = getOpenAipDataMode();
    window.setOpenAipDataMode(
        current === OPENAIP_DATA_MODE_HOSTED
            ? OPENAIP_DATA_MODE_REGION
            : (current === OPENAIP_DATA_MODE_REGION
                ? OPENAIP_DATA_MODE_LEGACY
                : OPENAIP_DATA_MODE_HOSTED)
    );
};

window.getOpenAipDataMode = getOpenAipDataMode;
window.gaGetAviationDataStatus = function() {
    const hosted = window.gaHostedAviationData?.getStatus?.() || null;
    const view = getOpenAipVisibleBounds();
    const coverage = openAipRegionState.coverage;
    const zoom = Number(map?.getZoom?.());
    return {
        mode: getOpenAipDataMode(),
        activeSource: openAipRegionState.activeSource,
        regionKey: openAipRegionState.key,
        regionFetchedAt: openAipRegionState.lastFetchedAt,
        regionLastError: openAipRegionState.lastError,
        regionRetryAfter: openAipRegionState.retryAfter,
        regionPartial: openAipRegionState.partial,
        overlay: {
            enabled: isOpenAipOverlayEnabled(),
            zoom: Number.isFinite(zoom) ? zoom : null,
            minZoom: OPENAIP_OVERLAY_MIN_ZOOM,
            viewWidthDeg: view ? Math.max(0, Number(view.east) - Number(view.west)) : null,
            viewHeightDeg: view ? Math.max(0, Number(view.north) - Number(view.south)) : null,
            coverageWidthDeg: coverage ? Math.max(0, Number(coverage.east) - Number(coverage.west)) : null,
            coverageHeightDeg: coverage ? Math.max(0, Number(coverage.north) - Number(coverage.south)) : null,
            payloadAirspaces: Array.isArray(openAipRegionState.payload?.airspaces)
                ? openAipRegionState.payload.airspaces.length
                : 0,
            renderedAirspaceLayers: Number(openAipAirspaceLayer?.getLayers?.().length) || 0
        },
        hosted
    };
};

function ensureOpenAipOverlayLayer() {
    if (!openAipAirspaceLayer) openAipAirspaceLayer = L.layerGroup();
    if (!openAipAirportLayer) openAipAirportLayer = L.layerGroup();
    if (!openAipNavaidLayer) openAipNavaidLayer = L.layerGroup();
    if (!openAipOverlayLayer) {
        // Flugplatzmarker bleiben technisch eigenständig, damit die lokalen
        // Airport-Daten auch ohne OpenAIP für Einzelklicks verfügbar sind.
        // Sichtbar werden die Marker selbst aber nur mit aktivem Overlay.
        openAipOverlayLayer = L.layerGroup([openAipAirspaceLayer, openAipNavaidLayer]);
    }
    return openAipOverlayLayer;
}

function ensureGaMapOverlayPanes(targetMap) {
    if (!targetMap || typeof targetMap.createPane !== 'function') return;
    Object.values(GA_MAP_OVERLAY_PANES).forEach((spec) => {
        let pane = targetMap.getPane?.(spec.name);
        if (!pane) pane = targetMap.createPane(spec.name);
        if (!pane?.style) return;
        pane.style.zIndex = String(spec.zIndex);
    });
}

function isOpenAipOverlayEnabled() {
    return !!(map && openAipOverlayLayer && map.hasLayer(openAipOverlayLayer));
}

function clearOpenAipOverlayLayer() {
    openAipAirspaceLayer?.clearLayers();
    openAipNavaidLayer?.clearLayers();
    setAirportTooltipLayerVisible(false);
    openAipOverlayRenderState.airspaceKey = '';
    openAipOverlayRenderState.airspaceToken = '';
    openAipOverlayRenderState.navaidKey = '';
    openAipOverlayRenderState.navaidToken = '';
    openAipOverlayRenderState.navaidZoomBand = '';
    // Der Flughafenpuffer bleibt für unsichtbare Einzelklick-Treffer erhalten;
    // nur seine gelben Kartenmarker werden mit dem Overlay ausgeblendet.
    scheduleAirportTooltipRender();
}

function setOpenAipOverlaySublayerVisible(layer, visible) {
    if (!openAipOverlayLayer || !layer) return;
    const isVisible = openAipOverlayLayer.hasLayer(layer);
    if (visible && !isVisible) openAipOverlayLayer.addLayer(layer);
    if (!visible && isVisible) openAipOverlayLayer.removeLayer(layer);
}

function setAirportTooltipLayerVisible(visible) {
    if (!map || !openAipAirportLayer) return;
    const isVisible = map.hasLayer(openAipAirportLayer);
    if (visible && !isVisible) openAipAirportLayer.addTo(map);
    if (!visible && isVisible) map.removeLayer(openAipAirportLayer);
}

function scheduleAirportTooltipRender(delayMs = 80) {
    if (airportTooltipRenderTimer) clearTimeout(airportTooltipRenderTimer);
    airportTooltipRenderTimer = setTimeout(() => {
        airportTooltipRenderTimer = null;
        renderKnownAirportOverlaySources();
    }, Math.max(0, Number(delayMs) || 0));
}

function setOpenAipOverlayContentVisible(visible) {
    setOpenAipOverlaySublayerVisible(openAipAirspaceLayer, visible);
    if (!visible) {
        setOpenAipOverlaySublayerVisible(openAipNavaidLayer, false);
    }
}

function getOpenAipOverlayBBoxString() {
    if (!map) return '';
    const b = map.getBounds().pad(0.08);
    const w = Math.max(-180, b.getWest());
    const s = Math.max(-90, b.getSouth());
    const e = Math.min(180, b.getEast());
    const n = Math.min(90, b.getNorth());
    return `${w.toFixed(4)},${s.toFixed(4)},${e.toFixed(4)},${n.toFixed(4)}`;
}

function getOpenAipOverlayStyle(airspace) {
    // Customisable in the layer menu (map-aviation-overlay-style.js); null = hidden category.
    if (window.gaOpenAipOverlayStyle) return window.gaOpenAipOverlayStyle.airspaceStyle(airspace);
    const t = Number(airspace && airspace.type);
    if (t === 3) return { color: '#ef4444', fillOpacity: 0.16, weight: 2 };
    if (t === 1 || t === 2) return { color: '#f97316', fillOpacity: 0.12, weight: 2 };
    if (t === 4 || t === 0) return { color: '#3b82f6', fillOpacity: 0.10, weight: 2 };
    if (t === 7 || t === 26) return { color: '#0ea5e9', fillOpacity: 0.08, weight: 1.6 };
    if (t === 5 || t === 6 || t === 27 || t === 28) return { color: '#a855f7', fillOpacity: 0.08, weight: 1.6, dashArray: '5,4' };
    return { color: '#94a3b8', fillOpacity: 0.05, weight: 1.4 };
}

function getOpenAipOverlayAirspaceLabel(airspace) {
    const name = String(airspace && airspace.name || 'Airspace').trim();
    const cls = Number(airspace && airspace.icaoClass);
    const type = Number(airspace && airspace.type);
    const lower = airspace?.lowerLimit?.value;
    const lowerUnit = String(airspace?.lowerLimit?.unit || '').trim();
    const suffix = [];
    if (Number.isFinite(cls)) suffix.push(`Class ${cls}`);
    if (Number.isFinite(type)) suffix.push(`Type ${type}`);
    if (lower !== undefined && lower !== null && lower !== '') suffix.push(`Lower ${lower}${lowerUnit ? ` ${lowerUnit}` : ''}`);
    return suffix.length ? `${name} · ${suffix.join(' · ')}` : name;
}

function getOpenAipAirportLabel(airport) {
    const icao = String(airport?.icaoCode || airport?.icao || '').trim().toUpperCase();
    const name = String(airport?.name || icao || 'Airport').trim();
    return icao ? `${icao} · ${name}` : name;
}

function getOpenAipAirportOverlayCoordinates(airport) {
    const coords = airport?.geometry?.coordinates;
    const lat = Number(airport?.lat ?? coords?.[1]);
    const lon = Number(airport?.lon ?? airport?.lng ?? coords?.[0]);
    return [lat, lon].every(Number.isFinite) ? { lat, lon } : null;
}

function getOpenAipAirportOverlayIdentity(airport) {
    const position = getOpenAipAirportOverlayCoordinates(airport);
    const icao = String(
        airport?.icaoCode
        || airport?.icao
        || airport?.designator
        || ''
    ).trim().toUpperCase();
    if (icao) return `icao:${icao}`;
    const sourceId = String(airport?._id || airport?.id || '').trim();
    if (sourceId) return `source:${sourceId}`;
    return position ? `pos:${position.lat.toFixed(5)},${position.lon.toFixed(5)}` : '';
}

function buildStoredAirportOverlayEntries(bounds) {
    const fullDatabase = hasGlobalAirportsForMapClicks() ? globalAirports : storedAirportOverlayState.items;
    if (!bounds || !fullDatabase || typeof fullDatabase !== 'object') return [];
    const database = gaAirportsNearBounds(fullDatabase, bounds);
    const west = Number(bounds.west);
    const south = Number(bounds.south);
    const east = Number(bounds.east);
    const north = Number(bounds.north);
    if (![west, south, east, north].every(Number.isFinite) || east <= west || north <= south) return [];

    const padLon = Math.min(0.35, Math.max(0.08, (east - west) * 0.12));
    const padLat = Math.min(0.35, Math.max(0.08, (north - south) * 0.12));
    const byIdentity = new Map();
    for (const key in database) {
        const airport = database[key];
        const lat = Number(airport?.lat);
        const lon = Number(airport?.lon ?? airport?.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        if (
            lat < south - padLat
            || lat > north + padLat
            || lon < west - padLon
            || lon > east + padLon
        ) continue;

        const icao = String(
            airport?.icao
            || airport?.icao_code
            || airport?.gps_code
            || key
            || ''
        ).trim().toUpperCase();
        const name = String(airport?.name || airport?.n || airport?.city || icao || 'Flugplatz').trim();
        const identity = icao ? `icao:${icao}` : `pos:${lat.toFixed(5)},${lon.toFixed(5)}`;
        if (byIdentity.has(identity)) continue;
        const elevationFt = Number(airport?.elevation);
        byIdentity.set(identity, {
            _id: `stored:${icao || `${lat.toFixed(5)},${lon.toFixed(5)}`}`,
            _gaAirportOverlaySource: 'stored',
            icaoCode: icao,
            name,
            // OpenAIP code or OurAirports name; the overlay symbol set maps both.
            type: airport?.type,
            country: String(airport?.country || airport?.iso_country || '').trim().toUpperCase(),
            elevation: Number.isFinite(elevationFt) ? { value: elevationFt, unit: 1 } : null,
            geometry: { type: 'Point', coordinates: [lon, lat] }
        });
    }
    return [...byIdentity.values()];
}

async function loadStoredAirportOverlayDatabase() {
    if (
        typeof globalAirports === 'object'
        && globalAirports
        && Object.keys(globalAirports).length > 0
    ) {
        storedAirportOverlayState.items = globalAirports;
        storedAirportOverlayState.lastError = '';
        return globalAirports;
    }
    if (storedAirportOverlayState.items && Object.keys(storedAirportOverlayState.items).length > 0) {
        return storedAirportOverlayState.items;
    }
    if (storedAirportOverlayState.loadPromise) return storedAirportOverlayState.loadPromise;

    storedAirportOverlayState.loadPromise = (async () => {
        try {
            // Share the app-wide load: one ~19 MB download and one parse instead of two.
            if (typeof loadGlobalAirports === 'function') {
                try { await loadGlobalAirports(); } catch (_) { }
                if (typeof globalAirports === 'object' && globalAirports && Object.keys(globalAirports).length > 0) {
                    storedAirportOverlayState.items = globalAirports;
                    storedAirportOverlayState.lastError = '';
                    openAipOverlayRenderState.airportKey = '';
                    renderKnownAirportOverlaySources();
                    return globalAirports;
                }
            }
            const response = await fetch('./airports.json', { cache: 'default' });
            if (!response.ok) throw new Error(`airports_json_http_${response.status}`);
            const parsed = await response.json();
            const keys = parsed && typeof parsed === 'object' ? Object.keys(parsed) : [];
            const sanityAirport = parsed?.EDDS || parsed?.EDDM || parsed?.EDDF || parsed?.LOWW;
            if (
                keys.length < 1000
                || !sanityAirport
                || !Number.isFinite(Number(sanityAirport.lat))
                || !Number.isFinite(Number(sanityAirport.lon))
            ) {
                throw new Error('airports_json_invalid');
            }
            storedAirportOverlayState.items = parsed;
            storedAirportOverlayState.lastError = '';
            openAipOverlayRenderState.airportKey = '';
            renderKnownAirportOverlaySources();
            return parsed;
        } catch (error) {
            storedAirportOverlayState.lastError = String(error?.message || error);
            console.warn('[Airport Overlay] Gespeicherte Airport-Basis nicht verfügbar:', storedAirportOverlayState.lastError);
            return null;
        } finally {
            storedAirportOverlayState.loadPromise = null;
        }
    })();
    return storedAirportOverlayState.loadPromise;
}

// moveend schedules the airfield render and the region snapshot renders again shortly after:
// same source, same view, same database → reuse the merge instead of building it twice.
let openAipAirportMergeMemo = null;
function mergeOpenAipAirportOverlayEntries(airports, bounds = getOpenAipVisibleBounds()) {
    const database = hasGlobalAirportsForMapClicks() ? globalAirports : storedAirportOverlayState.items;
    const boundsKey = bounds ? [bounds.west, bounds.south, bounds.east, bounds.north].join(',') : '';
    const memo = openAipAirportMergeMemo;
    if (memo && memo.airports === airports && memo.boundsKey === boundsKey
        && memo.database === database && memo.version === gaAirportGridVersion) return memo.result.slice();
    const result = buildMergedOpenAipAirportOverlayEntries(airports, bounds);
    openAipAirportMergeMemo = { airports, boundsKey, database, version: gaAirportGridVersion, result };
    return result.slice();
}

function buildMergedOpenAipAirportOverlayEntries(airports, bounds) {
    const merged = new Map();
    (Array.isArray(airports) ? airports : []).forEach((airport) => {
        const identity = getOpenAipAirportOverlayIdentity(airport);
        if (identity && !merged.has(identity)) merged.set(identity, airport);
    });
    // Stored entries (airports.json) only fill gaps: one within ~1 km of an
    // OpenAIP airfield is the same place under another identifier.
    const live = [...merged.values()].map(getOpenAipAirportOverlayCoordinates).filter(Boolean);
    buildStoredAirportOverlayEntries(bounds).forEach((airport) => {
        const identity = getOpenAipAirportOverlayIdentity(airport);
        if (!identity || merged.has(identity)) return;
        const position = getOpenAipAirportOverlayCoordinates(airport);
        if (position && live.some(p => Math.abs(p.lat - position.lat) < 0.009
            && Math.abs(p.lon - position.lon) < 0.009 / Math.max(0.2, Math.cos(position.lat * Math.PI / 180)))) return;
        merged.set(identity, airport);
    });
    return [...merged.values()];
}

function renderKnownAirportOverlaySources() {
    if (!map || !openAipAirportLayer) return 0;
    if (
        !isOpenAipOverlayEnabled()
        || map.getZoom() < OPENAIP_OVERLAY_AIRPORT_MIN_ZOOM
    ) {
        setAirportTooltipLayerVisible(false);
        return 0;
    }
    setAirportTooltipLayerVisible(true);
    return renderOpenAipAirports(
        mergeOpenAipAirportOverlayEntries(openAipOverlayAirportSource, getOpenAipVisibleBounds()),
        openAipAirportLayer
    );
}

window.gaGetAirportTooltipStatus = function() {
    const storedCount = storedAirportOverlayState.items && typeof storedAirportOverlayState.items === 'object'
        ? Object.keys(storedAirportOverlayState.items).length
        : 0;
    return {
        zoom: Number(map?.getZoom?.()) || 0,
        minZoom: OPENAIP_OVERLAY_AIRPORT_MIN_ZOOM,
        layerOnMap: Boolean(map && openAipAirportLayer && map.hasLayer(openAipAirportLayer)),
        renderedMarkers: Number(openAipAirportLayer?.getLayers?.().length) || 0,
        liveSourceCount: openAipOverlayAirportSource.length,
        storedCount,
        storedError: storedAirportOverlayState.lastError || '',
        openAipOverlay: isOpenAipOverlayEnabled()
    };
};

async function fetchOpenAipOverlayCollection(kind, bbox, limit = 250, maxPages = 1) {
    const items = [];
    for (let page = 1; page <= Math.max(1, maxPages); page++) {
        const url = `${OPENAIP_PROXY_BASE}/api/${kind}?bbox=${bbox}&limit=${limit}&page=${page}&t=${Date.now()}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`${kind}_http_${res.status}`);
        const data = await res.json();
        const pageItems = Array.isArray(data && data.items) ? data.items : [];
        items.push(...pageItems);
        const totalPages = Math.max(1, Number(data && data.totalPages) || 1);
        if (page >= totalPages) break;
    }
    return items;
}

function getOpenAipPayloadRenderKey(payload) {
    const bbox = Array.isArray(payload?.bbox) ? payload.bbox : [];
    return bbox.length === 4
        ? bbox.map(value => Number(value).toFixed(3)).join(',')
        : String(openAipRegionState.key || openAipOverlayState.lastKey || 'legacy');
}

function getOpenAipPayloadRenderToken(payload) {
    return String(payload?.meta?.fetchedAtMs || payload?.meta?.fetchedAt || '');
}

function renderOpenAipAirspaces(airspaces, layer) {
    const relevantTypes = new Set(window.gaOpenAipOverlayStyle ? window.gaOpenAipOverlayStyle.RENDERED_TYPES : [0, 1, 2, 3, 4, 5, 6, 7, 26, 27, 28, 33]);
    const seenAirspaceIds = new Set();
    const nextLayers = [];
    airspaces.forEach((airspace, index) => {
        const airspaceId = String(airspace?._id || airspace?.id || `${airspace?.name || 'airspace'}:${index}`);
        if (!airspace || seenAirspaceIds.has(airspaceId)) return;
        if (!relevantTypes.has(Number(airspace.type))) return;
        const geometry = airspace.geometry;
        if (!geometry || (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon')) return;
        const style = getOpenAipOverlayStyle(airspace);
        if (!style) return;
        const tooltip = getOpenAipOverlayAirspaceLabel(airspace);
        const coords = geometry.type === 'Polygon'
            ? [geometry.coordinates]
            : geometry.coordinates;
        coords.forEach((poly) => {
            const ring = Array.isArray(poly) ? poly[0] : null;
            if (!Array.isArray(ring) || ring.length < 3) return;
            const latlngs = ring
                .map((p) => [Number(p[1]), Number(p[0])])
                .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
            if (latlngs.length < 3) return;
            // Outline plus optional inner border band (map-aviation-overlay-style.js).
            if (window.gaOpenAipOverlayStyle) {
                nextLayers.push(...window.gaOpenAipOverlayStyle.airspaceLayers(L, latlngs, style, GA_MAP_OVERLAY_PANES.localAviation.name, tooltip));
                return;
            }
            const polygonLayer = L.polygon(latlngs, {
                pane: GA_MAP_OVERLAY_PANES.localAviation.name,
                color: style.color,
                opacity: style.opacity ?? 1,
                weight: style.weight,
                fillColor: style.fillColor || style.color,
                fillOpacity: style.fillOpacity,
                dashArray: style.dashArray || null,
                interactive: false
            }).bindTooltip(tooltip, { sticky: true, className: 'airspace-tooltip' });
            nextLayers.push(polygonLayer);
        });
        seenAirspaceIds.add(airspaceId);
    });
    // Erst nach vollständig erfolgreichem Aufbau austauschen. Ein beschädigtes
    // Polygon oder ein Renderfehler darf den letzten gültigen Layer nicht leeren.
    layer.clearLayers();
    layer._gaLabels = [];
    nextLayers.forEach(polygonLayer => polygonLayer.addTo(layer));
    layer._gaAirspaces = airspaces;
    window.gaOpenAipOverlayStyle?.updateAirspaceLabels(L, map, layer, airspaces, GA_MAP_OVERLAY_PANES.localAviation.name);
    return nextLayers.length;
}

function renderOpenAipAirports(airports, layer) {
    if (!map || map.getZoom() < OPENAIP_OVERLAY_AIRPORT_MIN_ZOOM) return;
    const zoom = Number(map.getZoom());
    const maxAirports = zoom >= 12 ? 260 : (zoom >= 10 ? 200 : 140);
    const center = map.getCenter();
    const visibleBounds = map.getBounds().pad(0.12);
    const nextLayers = [];
    const candidates = (Array.isArray(airports) ? airports : [])
        .map((airport) => ({ airport, position: getOpenAipAirportOverlayCoordinates(airport) }))
        .filter(({ position }) => position && visibleBounds.contains([position.lat, position.lon]))
        // Airfield kinds hidden in the layer menu (heliports, water etc.).
        .filter(({ airport }) => !window.gaOpenAipOverlayStyle?.airportVisible || window.gaOpenAipOverlayStyle.airportVisible(airport))
        .sort((a, b) => {
            const aLat = a.position.lat - center.lat;
            const aLon = (a.position.lon - center.lng) * Math.cos(center.lat * Math.PI / 180);
            const bLat = b.position.lat - center.lat;
            const bLon = (b.position.lon - center.lng) * Math.cos(center.lat * Math.PI / 180);
            return ((aLat * aLat) + (aLon * aLon)) - ((bLat * bLat) + (bLon * bLon));
        })
        .slice(0, maxAirports);
    // Markers that stay in view are kept: on a pan only new airfields are built and those that
    // left are removed (rebuilding all ~200 divIcons per pan cost ~10 % main thread in Safari).
    // A marker is reused for the same airfield and symbol size band; OpenAIP entries must also be
    // the same object (stored entries are rebuilt per view, so their identity is enough).
    const zoomBand = zoom >= 12 ? 'z12' : (zoom >= 10 ? 'z10' : 'z0');
    const previous = layer._gaAirportMarkers instanceof Map ? layer._gaAirportMarkers : new Map();
    const next = new Map();
    const keepLayers = [];
    candidates.forEach(({ airport, position }) => {
        const { lat, lon } = position;
        const airportSource = airport?._gaAirportOverlaySource === 'stored' ? 'stored' : 'openaip';
        const reuseKey = `${airportSource}|${getOpenAipAirportOverlayIdentity(airport)}|${lat.toFixed(5)},${lon.toFixed(5)}|${zoomBand}`;
        const cached = previous.get(reuseKey);
        if (cached && !next.has(reuseKey) && layer.hasLayer(cached.marker)
            && (airportSource === 'stored' || cached.airport === airport)) {
            next.set(reuseKey, cached);
            keepLayers.push(cached.marker);
            return;
        }
        const airportLabel = getOpenAipAirportLabel(airport);
        const airportIcao = String(airport?.icaoCode || airport?.icao || airport?.designator || '').trim().toUpperCase();
        // ICAO symbol set or the previous dots (layer menu "OpenAIP: Darstellung anpassen").
        const marker = (window.gaOpenAipOverlayStyle
            ? window.gaOpenAipOverlayStyle.airportMarker(L, [lat, lon], airport, zoom,
                GA_MAP_OVERLAY_PANES.localAviation.name, `ga-airport-overlay-marker is-${airportSource}`)
            : L.circleMarker([lat, lon], {
                pane: GA_MAP_OVERLAY_PANES.localAviation.name,
                radius: zoom >= 12 ? 7 : (zoom >= 10 ? 6.2 : 5.5),
                color: '#fde047',
                fillColor: '#07131d',
                fillOpacity: 0.96,
                weight: 2,
                className: `ga-airport-overlay-marker is-${airportSource}`,
                gaAirportSource: airportSource,
                interactive: true,
                bubblingMouseEvents: false
            // Built when shown: kept markers pick up runway/frequency data loaded later.
            })).bindTooltip(() => getOpenAipAirportTooltip(airport), {
            sticky: true,
            direction: 'top',
            offset: [0, -5],
            opacity: 1,
            className: 'airspace-tooltip ga-airport-tooltip-shell'
        });
        marker.on('add', () => {
            const element = marker.getElement?.();
            if (!element) return;
            if (airportIcao) element.setAttribute('data-ga-airport-icao', airportIcao);
            element.setAttribute('data-ga-airport-source', airportSource);
            element.setAttribute('aria-label', `Flugplatz ${airportLabel}`);
        });
        marker.on('click', (event) => {
            const singleClickMode = getMapSingleClickMode();
            if (singleClickMode === 'off') return;
            if (event?.originalEvent) L.DomEvent.stop(event.originalEvent);
            if (singleClickMode === 'tooltip') {
                openMapPointSingleClickTooltip({ kind: 'airport', data: airport });
                return;
            }
            const normalized = normalizeOpenAipAirportForPopup(airport);
            if (normalized) openAirportInfoPopup(normalized);
        });
        nextLayers.push(marker);
        if (!next.has(reuseKey)) next.set(reuseKey, { marker, airport });
    });
    // Den letzten gültigen Satz erst ersetzen, nachdem alle Marker aufgebaut
    // wurden. So bleibt der Layer bei einem Renderfehler oder während eines
    // verspäteten Hosted-Packs vollständig sichtbar.
    const keep = new Set(keepLayers);
    layer.eachLayer((existing) => { if (!keep.has(existing)) layer.removeLayer(existing); });
    nextLayers.forEach(marker => marker.addTo(layer));
    layer._gaAirportMarkers = next;
    return nextLayers.length + keepLayers.length;
}

function renderOpenAipNavaids(navaids, layer) {
    layer.clearLayers();
    if (!map || map.getZoom() < OPENAIP_OVERLAY_NAVAID_MIN_ZOOM) return;
    const maxNavaids = map.getZoom() >= 11 ? 240 : 120;
    navaids.slice(0, maxNavaids).forEach((navaid) => {
        const nav = normalizeOpenAipNavaidForPopup(navaid);
        if (!nav) return;
        const typeLabel = getOpenAipNavaidTypeLabel(nav.type);
        const frequency = nav.frequencyValue
            ? ` · ${nav.frequencyValue}${nav.frequencyUnit ? ` ${nav.frequencyUnit}` : ''}`
            : '';
        // ICAO symbol per navaid type (map-aviation-overlay-style.js); null when hidden in the panel.
        const style = window.gaOpenAipOverlayStyle;
        const symbol = style && typeof style.navaidMarker === 'function'
            ? style.navaidMarker(L, [nav.lat, nav.lon], nav, map.getZoom(), GA_MAP_OVERLAY_PANES.localAviation.name)
            : L.circleMarker([nav.lat, nav.lon], {
                pane: GA_MAP_OVERLAY_PANES.localAviation.name,
                radius: map.getZoom() >= 12 ? 4 : 3,
                color: '#67e8f9',
                fillColor: '#083344',
                fillOpacity: 0.95,
                weight: 1.6,
                interactive: true,
                bubblingMouseEvents: false
            });
        if (!symbol) return;
        const marker = symbol.bindTooltip(
            `${nav.identifier ? `${nav.identifier} · ` : ''}${nav.name} · ${typeLabel}${frequency}`,
            { sticky: true, className: 'airspace-tooltip' }
        );
        marker.on('click', (event) => {
            const singleClickMode = getMapSingleClickMode();
            if (singleClickMode === 'off') return;
            if (event?.originalEvent) L.DomEvent.stop(event.originalEvent);
            if (singleClickMode === 'tooltip') {
                openMapPointSingleClickTooltip({ kind: 'navaid', data: navaid });
                return;
            }
            openNavaidInfoPopup(navaid);
        });
        marker.addTo(layer);
    });
}

// VFR reporting points (open flightmaps, OpenAIP as fallback) in the OpenAIP overlay.
function refreshOpenAipReportingPointSymbols() {
    if (!window.gaOpenAipOverlayStyle || !openAipOverlayLayer) return;
    const draw = () => window.gaOpenAipOverlayStyle.updateReportingPoints(L, map, openAipOverlayLayer,
        GA_MAP_OVERLAY_PANES.localAviation.name, openAipStaticReportingPointState.items);
    if (!Array.isArray(openAipStaticReportingPointState.items)) {
        void loadOpenAipStaticReportingPoints().then(draw).catch(() => draw());
    }
    draw();
}

let openAipLastOverlayPayload = null;
// Settings changed in the layer menu: redraw airspaces and airfields from the last data.
window.gaOpenAipOverlayRestyle = function () {
    if (openAipAirportLayer) openAipAirportLayer._gaAirportMarkers = null;
    openAipOverlayRenderState.airspaceKey = '';
    openAipOverlayRenderState.airportKey = '';
    openAipOverlayRenderState.navaidKey = '';
    openAipOverlayRenderState.navaidZoomBand = '';
    if (openAipLastOverlayPayload) renderOpenAipOverlayData(openAipLastOverlayPayload);
    else renderKnownAirportOverlaySources();
    refreshOpenAipReportingPointSymbols();
    window.gaUpdateOpenAipVfrHandoff?.();
};

function renderOpenAipOverlayData(payload) {
    if (!ensureOpenAipOverlayLayer()) return;
    openAipLastOverlayPayload = payload;
    setOpenAipOverlaySublayerVisible(openAipAirspaceLayer, true);
    const airspaces = Array.isArray(payload?.airspaces) ? payload.airspaces : [];
    const airports = Array.isArray(payload?.airports) ? payload.airports : [];
    if (isOpenAipSnapshotCollectionAvailable(payload, 'airports')) {
        openAipOverlayAirportSource = airports;
    }
    const airportOverlayEntries = mergeOpenAipAirportOverlayEntries(
        openAipOverlayAirportSource,
        getOpenAipVisibleBounds()
    );
    const liveNavaidsAvailable = isOpenAipSnapshotCollectionAvailable(payload, 'navaids');
    const navaids = liveNavaidsAvailable
        ? (Array.isArray(payload?.navaids) ? payload.navaids : [])
        : getStaticOpenAipNavaidEntries(getOpenAipNavaidCacheBounds(payload));
    const renderKey = getOpenAipPayloadRenderKey(payload);
    const renderToken = getOpenAipPayloadRenderToken(payload);
    const collectionMeta = payload?.meta?.collections || {};

    const airspacesAvailable = isOpenAipSnapshotCollectionAvailable(payload, 'airspaces');
    const shouldUpdateAirspaces = airspacesAvailable && (
        openAipOverlayRenderState.airspaceKey !== renderKey
        || openAipOverlayRenderState.airspaceToken !== renderToken
        || openAipAirspaceLayer.getLayers().length === 0
    ) && !(
        collectionMeta.airspaces?.reused
        && openAipOverlayRenderState.airspaceKey === renderKey
        && openAipAirspaceLayer.getLayers().length > 0
    );
    if (shouldUpdateAirspaces) {
        renderOpenAipAirspaces(airspaces, openAipAirspaceLayer);
        openAipOverlayRenderState.airspaceKey = renderKey;
        openAipOverlayRenderState.airspaceToken = renderToken;
    }

    const airportRenderKey = `${renderKey}|view:${getOpenAipOverlayBBoxString()}`;
    const zoomBand = (
        !map
        || !isOpenAipOverlayEnabled()
        || map.getZoom() < OPENAIP_OVERLAY_AIRPORT_MIN_ZOOM
    )
        ? 'hidden'
        : (map.getZoom() >= 12 ? '260' : (map.getZoom() >= 10 ? '200' : '140'));
    if (zoomBand === 'hidden') {
        // Nicht leeren: Ein kurzer Zoomsprung soll den bereits geladenen
        // Airport-Pack behalten und beim Zurückzoomen sofort wieder zeigen.
        setAirportTooltipLayerVisible(false);
        openAipOverlayRenderState.airportZoomBand = zoomBand;
    } else {
        setAirportTooltipLayerVisible(true);
        const airportsAvailable = (
            isOpenAipSnapshotCollectionAvailable(payload, 'airports')
            || airportOverlayEntries.length > 0
        );
        const shouldUpdateAirports = airportsAvailable && (
            openAipOverlayRenderState.airportKey !== airportRenderKey
            || openAipOverlayRenderState.airportToken !== renderToken
            || openAipOverlayRenderState.airportZoomBand !== zoomBand
            || openAipAirportLayer.getLayers().length === 0
        ) && !(
            collectionMeta.airports?.reused
            && openAipOverlayRenderState.airportKey === airportRenderKey
            && openAipOverlayRenderState.airportZoomBand === zoomBand
            && openAipAirportLayer.getLayers().length > 0
        );
        if (shouldUpdateAirports) {
            seedOpenAipAirportFrequencies(airports);
            seedOpenAipAirportRunways(airports);
            renderOpenAipAirports(airportOverlayEntries, openAipAirportLayer);
            openAipOverlayRenderState.airportKey = airportRenderKey;
            openAipOverlayRenderState.airportToken = renderToken;
            openAipOverlayRenderState.airportZoomBand = zoomBand;
        }
    }

    const navaidZoomBand = !map || map.getZoom() < OPENAIP_OVERLAY_NAVAID_MIN_ZOOM
        ? 'hidden'
        : (map.getZoom() >= 11 ? '240' : '120');
    if (navaidZoomBand === 'hidden') {
        setOpenAipOverlaySublayerVisible(openAipNavaidLayer, false);
        openAipOverlayRenderState.navaidZoomBand = navaidZoomBand;
    } else {
        setOpenAipOverlaySublayerVisible(openAipNavaidLayer, true);
        const navaidSourceToken = liveNavaidsAvailable
            ? renderToken
            : `static:${openAipStaticNavaidState.loadedAt || 0}`;
        const shouldUpdateNavaids = (
            openAipOverlayRenderState.navaidKey !== renderKey
            || openAipOverlayRenderState.navaidToken !== navaidSourceToken
            || openAipOverlayRenderState.navaidZoomBand !== navaidZoomBand
            || (navaids.length > 0 && openAipNavaidLayer.getLayers().length === 0)
        );
        if (shouldUpdateNavaids) {
            renderOpenAipNavaids(navaids, openAipNavaidLayer);
            openAipOverlayRenderState.navaidKey = renderKey;
            openAipOverlayRenderState.navaidToken = navaidSourceToken;
            openAipOverlayRenderState.navaidZoomBand = navaidZoomBand;
        }
    }
}

async function refreshOpenAipOverlayLegacy(forceFetch = false) {
    if (!map || !isOpenAipOverlayEnabled()) return;
    if (typeof window.gaShouldPauseNetwork === 'function' && window.gaShouldPauseNetwork('openaip-overlay')) {
        window.gaRunWhenAwake?.('openaip-overlay', () => refreshOpenAipOverlay(true));
        return;
    }
    const zoom = Number(map.getZoom && map.getZoom());
    if (!Number.isFinite(zoom) || zoom < OPENAIP_OVERLAY_MIN_ZOOM) {
        setOpenAipOverlayContentVisible(false);
        return;
    }
    const bbox = getOpenAipOverlayBBoxString();
    const key = `${zoom}|${bbox}`;
    const now = Date.now();
    if (!forceFetch && openAipOverlayState.lastKey === key && (now - openAipOverlayState.lastFetchedAt) < OPENAIP_OVERLAY_CACHE_MS) {
        return;
    }
    if (openAipOverlayState.inFlight) return;
    openAipOverlayState.inFlight = true;
    const fetchSeq = ++openAipOverlayFetchSeq;
    try {
        const [airspaces, airports] = await Promise.all([
            fetchOpenAipOverlayCollection('airspaces', bbox, 200, 3),
            fetchOpenAipOverlayCollection('airports', bbox, 250, 1)
        ]);
        if (fetchSeq !== openAipOverlayFetchSeq || !isOpenAipOverlayEnabled()) return;
        renderOpenAipOverlayData({
            bbox: bbox.split(',').map(Number),
            airspaces,
            airports,
            meta: { fetchedAtMs: Date.now() }
        });
        openAipOverlayState.lastKey = key;
        openAipOverlayState.lastFetchedAt = now;
    } catch (err) {
        console.warn('[OpenAIP Overlay] Laden fehlgeschlagen:', err && err.message ? err.message : err);
    } finally {
        if (fetchSeq === openAipOverlayFetchSeq) openAipOverlayState.inFlight = false;
    }
}

async function refreshOpenAipOverlay(forceFetch = false) {
    if (isOpenAipRegionMode()) return ensureOpenAipRegionSnapshot();
    return refreshOpenAipOverlayLegacy(forceFetch);
}

function configureMapAttributionControl(targetMap) {
    if (!targetMap || !targetMap.attributionControl) return;
    targetMap.attributionControl.setPrefix?.(false);
    const container = targetMap.attributionControl.getContainer?.();
    if (!container) return;
    container.classList.add('ga-map-attribution');
    container.setAttribute('tabindex', '0');
    container.setAttribute('role', 'group');
    container.setAttribute('aria-label', _mapUiText('map.attribution.aria', 'Kartenquellen und Lizenzen anzeigen'));
    container.setAttribute('title', _mapUiText('map.attribution.title', 'Kartenquellen und Lizenzen'));
    const collapse = () => {
        container.classList.remove('is-expanded');
        container.setAttribute('aria-expanded', 'false');
    };
    const toggle = () => {
        const expanded = container.classList.toggle('is-expanded');
        container.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    };
    collapse();
    container.addEventListener('click', (event) => {
        if (container.classList.contains('is-expanded') && event.target && event.target.closest?.('a')) return;
        toggle();
    });
    container.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            toggle();
        } else if (event.key === 'Escape') {
            collapse();
        }
    });
    document.addEventListener('click', (event) => {
        if (!container.contains(event.target)) collapse();
    });
}

// Raster tiles that failed once are never requested again by Leaflet (it marks them as
// done), so a short network hiccup left permanent holes in base maps and overlays
// (25.11.2026). Failed tiles are retried after 2/6/15 s; tiles still missing are
// retried again when the map moves, the browser comes back online or the tab is shown.
const GA_TILE_RETRY_DELAYS_MS = [2000, 6000, 15000];
const GA_TILE_RETRY_SWEEP_MIN_GAP_MS = 10000;
const gaTileRetryState = {
    errors: 0,
    retries: 0,
    recovered: 0,
    gaveUp: 0,
    sweeps: 0
};

function gaTileCanRetry(el) {
    return !!el && (typeof el._gaRetryLoad === 'function' || el.tagName === 'IMG');
}

function gaRetryTile(layer, el, coords) {
    if (!layer || !el) return false;
    el._gaTileRetryTimer = null;
    if (!layer._map || !layer._tiles || typeof layer._tileCoordsToKey !== 'function') return false;
    const entry = layer._tiles[layer._tileCoordsToKey(coords)];
    if (!entry || entry.el !== el) return false;
    el._gaTileRetryCount = (Number(el._gaTileRetryCount) || 0) + 1;
    el._gaTileRetryPending = true;
    gaTileRetryState.retries += 1;
    if (typeof el._gaRetryLoad === 'function') {
        el._gaRetryLoad();
    } else if (typeof layer.getTileUrl === 'function') {
        el.src = layer.getTileUrl(coords);
    } else {
        el._gaTileRetryPending = false;
        return false;
    }
    return true;
}

function gaEnableTileRetry(targetMap) {
    if (!targetMap || targetMap._gaTileRetryEnabled || typeof L === 'undefined' || !L.GridLayer) return;
    targetMap._gaTileRetryEnabled = true;

    const onTileError = (event) => {
        const layer = event.target;
        const el = event.tile;
        if (!gaTileCanRetry(el) || !event.coords) return;
        gaTileRetryState.errors += 1;
        el._gaTileError = true;
        el._gaTileCoords = event.coords;
        el._gaTileRetryPending = false;
        const attempt = Number(el._gaTileRetryCount) || 0;
        if (el._gaTileRetryTimer) clearTimeout(el._gaTileRetryTimer);
        el._gaTileRetryTimer = null;
        if (attempt >= GA_TILE_RETRY_DELAYS_MS.length) {
            gaTileRetryState.gaveUp += 1;
            return;
        }
        el._gaTileRetryTimer = setTimeout(
            () => gaRetryTile(layer, el, event.coords),
            GA_TILE_RETRY_DELAYS_MS[attempt]
        );
    };
    const onTileLoad = (event) => {
        const el = event.tile;
        if (!el) return;
        if (el._gaTileError) gaTileRetryState.recovered += 1;
        el._gaTileError = false;
        el._gaTileRetryPending = false;
        el._gaTileRetryCount = 0;
        if (el._gaTileRetryTimer) clearTimeout(el._gaTileRetryTimer);
        el._gaTileRetryTimer = null;
    };
    const attach = (layer) => {
        if (!layer || !(layer instanceof L.GridLayer) || layer._gaTileRetryBound) return;
        layer._gaTileRetryBound = true;
        layer.on('tileerror', onTileError);
        layer.on('tileload', onTileLoad);
    };
    // Tiles that ran out of timed retries get another try when something suggests the
    // network may work again; `force` (online/visible) also restarts the timed retries.
    const sweep = (force) => {
        const now = Date.now();
        gaTileRetryState.sweeps += 1;
        targetMap.eachLayer((layer) => {
            if (!(layer instanceof L.GridLayer) || !layer._tiles) return;
            Object.keys(layer._tiles).forEach((key) => {
                const entry = layer._tiles[key];
                const el = entry && entry.el;
                if (!el || !el._gaTileError || el._gaTileRetryPending || !entry.current) return;
                if (el._gaTileRetryTimer && !force) return;
                if (!force && now - (Number(el._gaTileLastSweep) || 0) < GA_TILE_RETRY_SWEEP_MIN_GAP_MS) return;
                el._gaTileLastSweep = now;
                if (el._gaTileRetryTimer) clearTimeout(el._gaTileRetryTimer);
                el._gaTileRetryTimer = null;
                if (force) el._gaTileRetryCount = 0;
                gaRetryTile(layer, el, entry.coords || el._gaTileCoords);
            });
        });
    };

    targetMap.eachLayer(attach);
    targetMap.on('layeradd', (event) => attach(event.layer));
    targetMap.on('moveend', () => sweep(false));
    window.addEventListener('online', () => sweep(true));
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') sweep(true);
    });
}

// Raster tiles while panning (25.11.2026): Leaflet keeps only 2 tile rows beyond the view
// and loads nothing ahead, so fast panning and direction changes showed short gaps.
// For all L.TileLayer raster maps: one ring of tiles around the view is preloaded once the
// visible tiles are complete (start and zoom stay as fast as before), and tiles are kept a
// little longer. Retention = preload ring + keepBuffer: 4 rows on desktop, 3 on phones.
// Phones keep Leaflet's "load after the swipe" behaviour (battery); desktop checks for new
// tiles every 150 ms while dragging instead of 200 ms. Canvas grid layers (terrain, SIGMET)
// and vector maps are not affected.
const GA_RASTER_PRELOAD_RING = 1;
// Safari (Report 26.11.2026): whole rectangles of loaded tiles were not painted although
// Leaflet held every visible tile loaded and fully opaque (gap check 0/0/0). Safari keeps
// Leaflet's default buffer, no preload ring and synchronous image decoding; other browsers
// keep the tuning. localStorage ga_tile_tuning = 'full' re-enables it in Safari for comparison.
function gaTileTuningMode() {
    let forced = '';
    try { forced = String(localStorage.getItem('ga_tile_tuning') || ''); } catch (_) {}
    if (forced === 'full' || forced === 'safe') return forced;
    const safari = typeof L !== 'undefined' && L.Browser && L.Browser.safari && !L.Browser.chrome;
    return safari ? 'safe' : 'full';
}
let gaRasterTileTuningApplied = false;

// window.gaMapMotionActive: true while the main map pans or zooms. The height profile paints
// less often meanwhile and gets one frame when the movement ends. A 2-s guard clears the flag
// if an end event never arrives.
function gaTrackMapMotion(targetMap) {
    if (!targetMap || targetMap._gaMotionTracked) return;
    targetMap._gaMotionTracked = true;
    let guard = null;
    const start = () => {
        window.gaMapMotionActive = true;
        clearTimeout(guard);
        guard = setTimeout(stop, 2000);
    };
    const stop = () => {
        clearTimeout(guard);
        if (!window.gaMapMotionActive) return;
        window.gaMapMotionActive = false;
        window.vpBgNeedsUpdate = true;
        if (typeof window.vpRequestMapProfileFrameNow === 'function') window.vpRequestMapProfileFrameNow();
    };
    targetMap.on('movestart zoomstart', start);
    targetMap.on('moveend zoomend', stop);
}

function gaApplyRasterTileTuning() {
    if (gaRasterTileTuningApplied || typeof L === 'undefined' || !L.TileLayer || !L.GridLayer) return;
    gaRasterTileTuningApplied = true;
    const mobile = !!(L.Browser && L.Browser.mobile);
    const safe = gaTileTuningMode() === 'safe';
    gaTileRetryState.tuning = safe ? 'safari-schonend' : 'voll';
    const tuning = { keepBuffer: mobile || safe ? 2 : 3 };
    if (!mobile) tuning.updateInterval = 150;
    // Preload ring off in the safe mode (one more ring of decoded images per layer).
    if (safe) tuning.gaPreload = false;
    L.TileLayer.mergeOptions(tuning);

    const originalTiledPixelBounds = L.GridLayer.prototype._getTiledPixelBounds;
    L.TileLayer.include({
        _getTiledPixelBounds(center) {
            const bounds = originalTiledPixelBounds.call(this, center);
            if (!this._gaPreloadArmed || this.options.gaPreload === false || !bounds) return bounds;
            // Bounds are already in pixels of the tile zoom level: one ring = one tile size.
            const tileSize = this.getTileSize();
            const pad = L.point(tileSize.x, tileSize.y).multiplyBy(GA_RASTER_PRELOAD_RING);
            return L.bounds(bounds.min.subtract(pad), bounds.max.add(pad));
        }
    });
    L.TileLayer.addInitHook(function() {
        this._gaPreloadArmed = false;
        // Ring is requested only after the visible tiles are complete; a zoom disarms it,
        // so the new zoom level again loads what is visible first.
        this.on('load', () => {
            if (this._gaPreloadArmed || this.options.gaPreload === false || !this._map) return;
            if (this._map._animatingZoom) return;
            this._gaPreloadArmed = true;
            if (typeof this._update === 'function') this._update();
        });
        this.on('add', () => {
            this._gaPreloadArmed = false;
        });
    });
    // Leaflet fades a loaded tile in only while it is "current". A tile that finished
    // loading just before a zoom/pan made it non-current keeps opacity 0 (or a partial
    // fade); when it becomes current again no new tile loads, so nothing restarts the
    // fade and the area stays empty without any request (Safari recording 26.11.2026,
    // OpenTopoMap after fast zooming). After every grid update, finish such fades.
    const originalGridUpdate = L.GridLayer.prototype._update;
    L.GridLayer.include({
        _update(center) {
            const result = originalGridUpdate.call(this, center);
            this._gaKickStuckFade();
            return result;
        },
        _gaKickStuckFade() {
            if (!this._map || !this._tiles || typeof this._updateOpacity !== 'function') return;
            const now = Date.now();
            let pending = false;
            let stuck = 0;
            for (const key in this._tiles) {
                const tile = this._tiles[key];
                if (!tile.current || !tile.loaded || tile.active) continue;
                pending = true;
                // A normal fade takes 200 ms; tiles loaded over a second ago were left behind.
                if (now - tile.loaded > 1000) stuck += 1;
            }
            if (!pending) return;
            if (stuck) gaTileRetryState.fadeRescued = (gaTileRetryState.fadeRescued || 0) + stuck;
            if (this._fadeFrame) L.Util.cancelAnimFrame(this._fadeFrame);
            this._fadeFrame = L.Util.requestAnimFrame(this._updateOpacity, this);
        }
    });
    // Disarm on zoom for every raster layer of the map the layer belongs to.
    L.Map.addInitHook(function() {
        this.on('zoomstart', () => {
            this.eachLayer((layer) => {
                if (layer instanceof L.TileLayer) layer._gaPreloadArmed = false;
            });
        });
        // Gap check (Safari report 26.11.2026: whole rectangles of a raster layer stayed
        // empty although every request succeeded and no tile was stuck in its fade).
        // Shortly after the map comes to rest, every tile of the visible area must exist,
        // be loaded and be shown; missing, invisible and detached tiles are repaired and
        // counted separately so the debug report tells which case Safari hits.
        let gapTimers = [];
        const scheduleGapCheck = () => {
            gapTimers.forEach(clearTimeout);
            gapTimers = [1200, 4000].map(delay => setTimeout(() => gaRepairTileGaps(this, originalTiledPixelBounds), delay));
        };
        this.on('moveend zoomend resize', scheduleGapCheck);
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') scheduleGapCheck();
        });
    });
}

function gaRepairTileGaps(map, visibleBoundsFn) {
    if (!map || !map._loaded || map._animatingZoom || document.visibilityState === 'hidden') return;
    map.eachLayer(layer => {
        if (!(layer instanceof L.TileLayer) || !layer._map || !layer._tiles || layer._tileZoom == null) return;
        if (layer._tileZoom !== layer._clampZoom(map.getZoom())) return;
        let bounds;
        try { bounds = visibleBoundsFn.call(layer, map.getCenter()); } catch (_) { return; }
        const range = layer._pxBoundsToTileRange(bounds);
        let missing = 0;
        let hidden = 0;
        let detached = 0;
        for (let y = range.min.y; y <= range.max.y; y++) {
            for (let x = range.min.x; x <= range.max.x; x++) {
                const coords = new L.Point(x, y);
                coords.z = layer._tileZoom;
                if (!layer._isValidTile(coords)) continue;
                const tile = layer._tiles[layer._tileCoordsToKey(coords)];
                if (!tile) { missing += 1; continue; }
                if (!tile.loaded || !tile.el) continue;
                const level = layer._levels && layer._levels[layer._tileZoom];
                if (level && tile.el.parentNode !== level.el) {
                    level.el.appendChild(tile.el);
                    detached += 1;
                }
                const opacity = parseFloat(tile.el.style.opacity);
                if (!tile.active || (Number.isFinite(opacity) && opacity < 1) || tile.el.style.display === 'none') {
                    tile.current = true;
                    tile.active = true;
                    tile.el.style.display = '';
                    L.DomUtil.setOpacity(tile.el, 1);
                    hidden += 1;
                }
            }
        }
        if (missing) gaTileRetryState.gapMissing = (gaTileRetryState.gapMissing || 0) + missing;
        if (hidden) gaTileRetryState.gapHidden = (gaTileRetryState.gapHidden || 0) + hidden;
        if (detached) gaTileRetryState.gapDetached = (gaTileRetryState.gapDetached || 0) + detached;
        // Missing tiles: let Leaflet request the visible area again.
        if (missing && typeof layer._update === 'function') layer._update();
    });
}

window.getGaTileRetryStatus = function() {
    return { ...gaTileRetryState };
};

function createResilientOpenTopoLayer(options = {}) {
    const ResilientOpenTopoLayer = L.TileLayer.extend({
        createTile(coords, done) {
            const tile = document.createElement('img');
            tile.alt = '';
            if (gaTileTuningMode() !== 'safe') tile.decoding = 'async';
            tile.setAttribute('role', 'presentation');
            const crossOrigin = (this.options.crossOrigin || this.options.crossOrigin === '')
                ? (this.options.crossOrigin === true ? '' : this.options.crossOrigin)
                : null;
            const referrerPolicy = typeof this.options.referrerPolicy === 'string' ? this.options.referrerPolicy : null;
            if (crossOrigin !== null) tile.crossOrigin = crossOrigin;
            if (referrerPolicy) tile.referrerPolicy = referrerPolicy;

            const primaryUrl = this.getTileUrl(coords);
            const backupUrl = L.Util.template(OPEN_TOPO_BACKUP_TILE_URL, {
                z: typeof this._getZoomForUrl === 'function' ? this._getZoomForUrl() : coords.z,
                x: coords.x,
                y: coords.y
            });
            let run = 0;

            // The primary request is never cut off: on a busy page it may only be queued
            // in the browser. After the timeout the backup is fetched alongside it and the
            // first one to arrive is shown. The tile fails only when both have failed or
            // the overall limit is reached; the map-wide retry then tries again later.
            const load = () => {
                run += 1;
                const thisRun = run;
                let settled = false;
                let primaryFailed = false;
                let backupFailed = false;
                let backupStarted = false;
                let backupImg = null;
                let primaryTimer = null;
                let backupTimer = null;
                let deadlineTimer = null;
                const cleanup = () => {
                    clearTimeout(primaryTimer);
                    clearTimeout(backupTimer);
                    clearTimeout(deadlineTimer);
                    if (backupImg) {
                        backupImg.onload = null;
                        backupImg.onerror = null;
                    }
                };
                const finish = (error, source) => {
                    if (settled || thisRun !== run) return;
                    settled = true;
                    cleanup();
                    tile.onload = null;
                    tile.onerror = null;
                    if (error) openTopoTileState.fallbackErrors += backupStarted ? 1 : 0;
                    else if (source === 'backup') openTopoTileState.fallbackLoaded += 1;
                    else openTopoTileState.primaryLoaded += 1;
                    done(error, tile);
                };
                const failIfBothFailed = () => {
                    if (primaryFailed && backupStarted && backupFailed) {
                        finish(new Error('opentopo_tile_failed'));
                    }
                };
                const startBackup = (reason) => {
                    if (backupStarted || settled || thisRun !== run) return;
                    backupStarted = true;
                    if (reason === 'timeout') openTopoTileState.primaryTimeouts += 1;
                    else openTopoTileState.primaryErrors += 1;
                    noteOpenTopoPrimaryResult(false);
                    openTopoTileState.fallbackRequests += 1;
                    backupImg = new Image();
                    if (crossOrigin !== null) backupImg.crossOrigin = crossOrigin;
                    if (referrerPolicy) backupImg.referrerPolicy = referrerPolicy;
                    backupImg.onload = () => {
                        if (settled || thisRun !== run) return;
                        // Backup arrived first: show it (served from memory cache now).
                        tile.dataset.gaTopoSource = 'backup';
                        tile.onload = () => finish(null, 'backup');
                        tile.onerror = () => {
                            primaryFailed = true;
                            backupFailed = true;
                            failIfBothFailed();
                        };
                        tile.src = backupUrl;
                    };
                    backupImg.onerror = () => {
                        backupFailed = true;
                        failIfBothFailed();
                    };
                    backupTimer = setTimeout(() => {
                        backupFailed = true;
                        failIfBothFailed();
                    }, OPEN_TOPO_BACKUP_TIMEOUT_MS);
                    backupImg.src = backupUrl;
                };

                deadlineTimer = setTimeout(
                    () => finish(new Error('opentopo_tile_deadline')),
                    OPEN_TOPO_TILE_DEADLINE_MS
                );
                if (openTopoUseBackupDirect()) {
                    // Primary is known to be down: ask the backup first, the primary
                    // only if the backup fails for this tile.
                    openTopoTileState.directBackupRequests += 1;
                    tile.dataset.gaTopoSource = 'backup';
                    tile.onload = () => finish(null, 'backup');
                    tile.onerror = () => {
                        if (settled || thisRun !== run) return;
                        tile.dataset.gaTopoSource = 'primary';
                        tile.onload = () => {
                            noteOpenTopoPrimaryResult(true);
                            finish(null, 'primary');
                        };
                        tile.onerror = () => finish(new Error('opentopo_tile_failed'));
                        tile.src = primaryUrl;
                    };
                    tile.src = backupUrl;
                    return;
                }
                tile.onload = () => {
                    noteOpenTopoPrimaryResult(true);
                    finish(null, 'primary');
                };
                tile.onerror = () => {
                    primaryFailed = true;
                    if (!backupStarted) startBackup('error');
                    else failIfBothFailed();
                };
                tile.dataset.gaTopoSource = 'primary';
                tile.src = primaryUrl;
                primaryTimer = setTimeout(() => startBackup('timeout'), OPEN_TOPO_PRIMARY_TIMEOUT_MS);
            };

            tile._gaRetryLoad = load;
            load();
            return tile;
        }
    });
    return new ResilientOpenTopoLayer(OPEN_TOPO_PRIMARY_TILE_URL, options);
}

window.getOpenTopoTileStatus = function() {
    return { ...openTopoTileState };
};

function initMapBase() {
    if (map) return;
    gaApplyRasterTileTuning();
    const dwdWarningsActive = localStorage.getItem('ga_dwd_warnings_active') === 'true';
    const awcSigmetActive = localStorage.getItem('ga_awc_sigmet_active') === 'true';
    const openAipOverlayActive = localStorage.getItem('ga_openaip_overlay_active') === 'true';
    const usaVfrOverlayActive = localStorage.getItem('ga_usa_vfr_overlay_active') === 'true';
    // VFR overlay tiles: on by default, the user's choice in the layer menu is remembered.
    const aeroOverlayActive = localStorage.getItem('ga_vfr_tile_overlay_active') !== 'false';

    // Base Maps
    const osmAttribution = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>';
    const topoMap = createResilientOpenTopoLayer({
        attribution: `${osmAttribution}, <a href="https://opentopomap.org" target="_blank" rel="noopener noreferrer">OpenTopoMap</a>`
    });
    const topoLightMap = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}', { attribution: 'Tiles &copy; Esri' });
    const satMap = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { attribution: 'Tiles &copy; Esri' });
    const positronMap = createOpenFreeMapLayer('positron');
    const darkMap = createOpenFreeMapLayer('dark');
    const fiordMap = createOpenFreeMapLayer('fiord');
    const vfrVectorMap = createOpenFreeMapLayer('vfr');
    const libertyMap = createOpenFreeMapLayer('liberty');
    const brightMap = createOpenFreeMapLayer('bright');
    // Vector maps first, then tile maps (grouped and collapsible in the layer menu).
    const globalBaseEntries = [
        { id: 'vfr-vector', kind: 'vector', label: "✈️ VFR Vektor (OSM)", layer: vfrVectorMap },
        { id: 'liberty', kind: 'vector', label: "🗺️ Liberty", layer: libertyMap },
        { id: 'bright', kind: 'vector', label: "🗺️ Bright", layer: brightMap },
        { id: 'positron', kind: 'vector', label: "📝 Positron (Hell)", layer: positronMap },
        { id: 'dark', kind: 'vector', label: "🌑 Dark", layer: darkMap },
        { id: 'fiord', kind: 'vector', label: "🌊 Fiord", layer: fiordMap },
        { id: 'topo', kind: 'raster', label: "⛰️ Topografie (Mit Text)", layer: topoMap },
        ...createGaExtraGlobalBaseMaps(osmAttribution).map(entry => ({ ...entry, kind: 'raster' })),
        { id: 'relief', kind: 'raster', label: "🗺️ Terrain (Ohne Text)", layer: topoLightMap },
        { id: 'satellite', kind: 'raster', label: "🛰️ Satellit", layer: satMap }
    ];
    const initialGlobalBaseId = gaReadStoredGlobalBaseId(globalBaseEntries, 'topo');
    const initialGlobalBaseLayer = globalBaseEntries.find(entry => entry.id === initialGlobalBaseId).layer;
    const regionalBaseEntries = createGaRegionalBaseMaps();
    assignGaGlobalBaseMapsToGroup(globalBaseEntries);

    // Overlays
    const aeroOverlay = L.tileLayer('https://nwy-tiles-api.prod.newaydata.com/tiles/{z}/{x}/{y}.png?path=latest/aero/latest', {
        pane: GA_MAP_OVERLAY_PANES.vfr.name,
        attribution: 'AeroData / NewayData', opacity: 0.65, maxNativeZoom: 12
    });
    const usaVfrSectionalOverlay = L.tileLayer(USA_VFR_SECTIONAL_TILE_URL, {
        pane: GA_MAP_OVERLAY_PANES.officialChart.name,
        attribution: 'FAA VFR Sectional via ArcGIS',
        opacity: 0.92,
        minZoom: USA_VFR_OVERLAY_MIN_ZOOM,
        minNativeZoom: 8,
        maxNativeZoom: 12,
        bounds: USA_VFR_SECTIONAL_BOUNDS,
        noWrap: true
    });
    const openAipVectorOverlay = ensureOpenAipOverlayLayer();

    // NEU: Die offizielle DFS ICAO 1:500.000 Karte vom Secais Server
    const dfsIcaoOverlay = L.tileLayer('https://secais.dfs.de/static-maps/icao500/tiles/{z}/{x}/{y}.png', {
        pane: GA_MAP_OVERLAY_PANES.officialChart.name,
        attribution: '© DFS Deutsche Flugsicherung', maxNativeZoom: 11, opacity: 1.0
    });
    const dwdWarningsOverlay = L.tileLayer.wms('https://maps.dwd.de/geoproxy_warnungen/service', {
        pane: GA_MAP_OVERLAY_PANES.weather.name,
        layers: 'Warnungen_Gemeinden_vereinigt',
        styles: '',
        format: 'image/png',
        transparent: true,
        version: '1.3.0',
        opacity: 0.62,
        attribution: 'Warnungen © Deutscher Wetterdienst'
    });
    const AwcArcgisOverlay = L.GridLayer.extend({
        createTile(coords) {
            const tile = L.DomUtil.create('img', 'leaflet-tile');
            const size = this.getTileSize();
            const bounds = this._tileCoordsToBounds(coords);
            const crs = (this._map && this._map.options && this._map.options.crs) || L.CRS.EPSG3857;
            const sw = crs.project(bounds.getSouthWest());
            const ne = crs.project(bounds.getNorthEast());
            const params = new URLSearchParams({
                bbox: [sw.x, sw.y, ne.x, ne.y].join(','),
                bboxSR: '3857',
                imageSR: '3857',
                size: `${size.x},${size.y}`,
                dpi: '96',
                format: 'png32',
                transparent: 'true',
                layers: this.options.arcgisLayers,
                f: 'image',
                t: String(Math.floor(Date.now() / (10 * 60 * 1000)))
            });
            tile.alt = '';
            tile.decoding = 'async';
            tile.referrerPolicy = 'no-referrer-when-downgrade';
            tile.src = `${this.options.serviceUrl}/export?${params.toString()}`;
            return tile;
        }
    });
    const awcSigmetOverlay = new AwcArcgisOverlay({
        pane: GA_MAP_OVERLAY_PANES.weather.name,
        serviceUrl: 'https://mapservices.weather.noaa.gov/vector/rest/services/aviation/awc_aviation_weather/MapServer',
        arcgisLayers: 'show:112',
        opacity: 0.72,
        attribution: 'SIGMET © NOAA/NWS Aviation Weather Center'
    });
    ensureTerrainAvoidOverlayLayer();

    map = L.map('map', { attributionControl: true, maxZoom: 18, tapHold: false }).setView([51.1657, 10.4515], 6);
    gaEnableTileRetry(map);
    gaTrackMapMotion(map);
    // Basiskarten liegen in einer gemeinsamen Gruppe, die beim VFR-Overlay
    // als Ganzes abgeblendet wird (map-basemap-catalog.js).
    ensureGaBaseMapPanes(map);
    initialGlobalBaseLayer.addTo(map);
    let baseMapDimmer = null;
    installMapDragZoomControl(map);
    ensureGaMapOverlayPanes(map);
    setAirportTooltipLayerVisible(
        isOpenAipOverlayEnabled()
        && map.getZoom() >= OPENAIP_OVERLAY_AIRPORT_MIN_ZOOM
    );
    // Der Kartentisch selbst ist der Lade-Trigger. So ist die gespeicherte
    // Airport-Basis auch dann bereit, wenn ein zuvor aktiver Overlay-Layer erst
    // nach der Leaflet-Initialisierung wiederhergestellt wird.
    void loadStoredAirportOverlayDatabase();
    if (aeroOverlayActive) aeroOverlay.addTo(map);
    if (dwdWarningsActive) dwdWarningsOverlay.addTo(map);
    if (awcSigmetActive) awcSigmetOverlay.addTo(map);
    if (usaVfrOverlayActive) usaVfrSectionalOverlay.addTo(map);
    if (openAipOverlayActive && openAipVectorOverlay) {
        openAipVectorOverlay.addTo(map);
        // Beim wiederhergestellten Kartentisch ist der Overlay-Layer bereits
        // aktiv, bevor Leaflets overlayadd-Handler registriert werden. Deshalb
        // die gespeicherte Airport-Basis auch in diesem Startpfad laden.
        void ensureGlobalAirportsForMapClicks().then(() => {
            openAipOverlayRenderState.airportKey = '';
            renderKnownAirportOverlaySources();
        });
        void loadStoredAirportOverlayDatabase();
    }
    configureMapAttributionControl(map);
    const updateAeroOverlayZoomVisibility = () => {
        if (!map || !aeroOverlay || !map.hasLayer(aeroOverlay)) return;
        const zoom = Number(map.getZoom && map.getZoom());
        const hiddenForZoom = Number.isFinite(zoom) && zoom >= VP_VFR_OVERLAY_AUTO_HIDE_ZOOM;
        aeroOverlay.setOpacity(hiddenForZoom ? 0 : 0.65);
        baseMapDimmer?.update();
    };
    window.updateAeroOverlayZoomVisibility = updateAeroOverlayZoomVisibility;
    const markMapInteraction = () => {
        window.vpMapInteractionActive = true;
        if (window._vpMapInteractionTimeout) clearTimeout(window._vpMapInteractionTimeout);
    };
    const clearMapInteractionSoon = () => {
        if (window._vpMapInteractionTimeout) clearTimeout(window._vpMapInteractionTimeout);
        window._vpMapInteractionTimeout = setTimeout(() => {
            window.vpMapInteractionActive = false;
        }, 450);
    };
    map.on('dragstart zoomstart movestart', markMapInteraction);
    map.on('dragend zoomend moveend', clearMapInteractionSoon);

    const baseMaps = Object.fromEntries(globalBaseEntries.map(entry => [entry.label, entry.layer]));

    const radarOverlay = createMapRadarOverlay(map, GA_MAP_OVERLAY_PANES.weather.name);

    // Regionale Basiskarten stehen zuerst in der Liste; installGaRegionalBaseMaps
    // setzt die Gruppenueberschriften und legt sie unter alle Overlays.
    const overlayMaps = {
        ...Object.fromEntries(regionalBaseEntries.map(entry => [entry.label, entry.layer])),
        [OPENAIP_OVERLAY_LABEL]: openAipVectorOverlay,
        "🛩️ VFR Lufträume (Overlay)": aeroOverlay,
        "🗺️ DFS ICAO Karte 1:500k": dfsIcaoOverlay,
        [USA_VFR_OVERLAY_LABEL]: usaVfrSectionalOverlay,
        "⚠️ DWD Warnungen (Test)": dwdWarningsOverlay,
        "🌩️ AWC SIGMET (Test)": awcSigmetOverlay,
        "🏔️ Terrain Avoid (Live)": terrainAvoidOverlayLayer
    };

    const layerControl = L.control.layers(baseMaps, overlayMaps, { collapsed: true }).addTo(map);
    configureMapLayerControl(map, layerControl);
    installMapWeatherQuickControls(map, layerControl, radarOverlay, GA_MAP_OVERLAY_PANES.satellite.name, {
        isVfrOn: isVfrIndexWeatherLayerEnabled,
        toggleVfr() {
            if (!isMapWeatherMasterEnabled()) {
                if (!window.isMapHintEnabled('vfrIndex')) window.toggleMapHint('vfrIndex');
                window.toggleMapHint('weather');
            } else {
                window.toggleMapHint('vfrIndex');
            }
        },
        fieldsState() {
            if (!isMapWeatherMasterEnabled()) return false;
            const wind = window.isMapHintEnabled('windBarbs');
            const clouds = window.isMapHintEnabled('cloudFields');
            return wind === clouds ? wind : 'mixed';
        },
        toggleFields() {
            const enabled = !this.fieldsState();
            for (const key of ['windBarbs', 'cloudFields']) {
                window.mapHints[key] = enabled;
                saveMapHintSetting(key);
            }
            if (!isMapWeatherMasterEnabled()) window.toggleMapHint('weather');
            else {
                applyMapHintEffects('windBarbs');
                refreshMapHintMenuUi();
            }
        }
    });
    installGaGlobalBaseMapMemory(map, globalBaseEntries);
    installGaRegionalBaseMaps(map, layerControl, regionalBaseEntries);
    installGaBaseMapMenu(layerControl, globalBaseEntries, window.gaOpenAipOverlayStyle && openAipVectorOverlay ? [{
        layer: openAipVectorOverlay,
        panel: window.gaOpenAipOverlayStyle.createPanel(createGaLayerGroupTitle, () => window.gaOpenAipOverlayRestyle())
    }] : []);
    // OpenAIP -> VFR overlay handoff: from the set zoom level the OpenAIP
    // drawing (own pane) is hidden and the VFR overlay tiles, which show
    // circuits and approach routes, take over. A separate tile layer keeps the
    // user's VFR overlay choice in the layer menu untouched. Above the VFR
    // overlay's own auto-hide zoom, OpenAIP comes back.
    const vfrHandoffOverlay = L.tileLayer('https://nwy-tiles-api.prod.newaydata.com/tiles/{z}/{x}/{y}.png?path=latest/aero/latest', {
        pane: GA_MAP_OVERLAY_PANES.vfr.name,
        attribution: 'AeroData / NewayData', opacity: 0.65, maxNativeZoom: 12
    });
    const isOpenAipVfrHandoffActive = () => {
        const style = window.gaOpenAipOverlayStyle?.settings?.();
        if (!style || !style.vfrHandoff || !isOpenAipOverlayEnabled()) return false;
        const zoom = Number(map.getZoom());
        return Number.isFinite(zoom) && zoom >= style.vfrHandoffZoom && zoom < VP_VFR_OVERLAY_AUTO_HIDE_ZOOM;
    };
    const updateOpenAipVfrHandoff = () => {
        const active = isOpenAipVfrHandoffActive();
        map.getPane(GA_MAP_OVERLAY_PANES.localAviation.name)?.classList.toggle('ga-openaip-handoff-hidden', active);
        const needTiles = active && !map.hasLayer(aeroOverlay);
        if (needTiles && !map.hasLayer(vfrHandoffOverlay)) vfrHandoffOverlay.addTo(map);
        if (!needTiles && map.hasLayer(vfrHandoffOverlay)) map.removeLayer(vfrHandoffOverlay);
        baseMapDimmer?.update();
    };
    window.gaUpdateOpenAipVfrHandoff = updateOpenAipVfrHandoff;
    map.on('zoomend overlayadd overlayremove', updateOpenAipVfrHandoff);

    baseMapDimmer = installGaBaseMapDimming(map, layerControl, () => {
        if (map.hasLayer(vfrHandoffOverlay)) return true;
        if (!map.hasLayer(aeroOverlay)) return false;
        const zoom = Number(map.getZoom());
        return !(Number.isFinite(zoom) && zoom >= VP_VFR_OVERLAY_AUTO_HIDE_ZOOM);
    });
    updateOpenAipVfrHandoff();

    map.on('overlayadd', function (e) {
        if (e.name === "🛩️ VFR Lufträume (Overlay)") {
            localStorage.setItem('ga_vfr_tile_overlay_active', 'true');
            updateAeroOverlayZoomVisibility();
        }
        if (e.name === "⚠️ DWD Warnungen (Test)") localStorage.setItem('ga_dwd_warnings_active', 'true');
        if (e.name === "🌩️ AWC SIGMET (Test)") localStorage.setItem('ga_awc_sigmet_active', 'true');
        if (e.name === USA_VFR_OVERLAY_LABEL) localStorage.setItem('ga_usa_vfr_overlay_active', 'true');
        if (e.name === OPENAIP_OVERLAY_LABEL) {
            localStorage.setItem('ga_openaip_overlay_active', 'true');
            void loadOpenAipStaticNavaids();
            void ensureGlobalAirportsForMapClicks().then(() => {
                openAipOverlayRenderState.airportKey = '';
                renderKnownAirportOverlaySources();
            });
            void loadStoredAirportOverlayDatabase();
            refreshOpenAipOverlay(true);
        }
        if (e.name === "🏔️ Terrain Avoid (Live)") {
            if (typeof window.setTerrainAvoidOverlayEnabled === 'function') {
                window.setTerrainAvoidOverlayEnabled(true);
            }
            if (typeof window.scheduleTerrainAvoidOverlayUpdate === 'function') window.scheduleTerrainAvoidOverlayUpdate(true);
        }
    });

    map.on('overlayremove', function (e) {
        if (e.name === "🛩️ VFR Lufträume (Overlay)") {
            localStorage.setItem('ga_vfr_tile_overlay_active', 'false');
            // Leaflet hat den Tile-Layer zu diesem Zeitpunkt bereits entfernt;
            // setOpacity() würde auf dessen nicht mehr existierenden Container
            // zugreifen und in Safari als "null ... t.style" abbrechen.
            aeroOverlay.options.opacity = 0.65;
            baseMapDimmer?.update();
        }
        if (e.name === "⚠️ DWD Warnungen (Test)") localStorage.setItem('ga_dwd_warnings_active', 'false');
        if (e.name === "🌩️ AWC SIGMET (Test)") localStorage.setItem('ga_awc_sigmet_active', 'false');
        if (e.name === USA_VFR_OVERLAY_LABEL) localStorage.setItem('ga_usa_vfr_overlay_active', 'false');
        if (e.name === OPENAIP_OVERLAY_LABEL) {
            localStorage.setItem('ga_openaip_overlay_active', 'false');
            clearOpenAipOverlayLayer();
        }
        if (e.name === "🏔️ Terrain Avoid (Live)") {
            if (typeof window.setTerrainAvoidOverlayEnabled === 'function') {
                window.setTerrainAvoidOverlayEnabled(false);
            }
        }
    });

    let snapFetchTimeout = null;
    let openAipOverlayFetchTimeout = null;
    let openAipRegionFetchTimeout = null;
    map.on('moveend', function () {
        // Airspace labels follow the view (size filter and anchors depend on zoom).
        if (openAipAirspaceLayer?._gaAirspaces && isOpenAipOverlayEnabled()) {
            window.gaOpenAipOverlayStyle?.updateAirspaceLabels(L, map, openAipAirspaceLayer, openAipAirspaceLayer._gaAirspaces, GA_MAP_OVERLAY_PANES.localAviation.name);
        }
        if (isOpenAipOverlayEnabled()) refreshOpenAipReportingPointSymbols();
        scheduleAirportTooltipRender();
        if (snapMode) void ensureGlobalAirportsForMapClicks();
        if (isOpenAipRegionMode()) {
            if (snapMode || isOpenAipOverlayEnabled()) {
                clearTimeout(openAipRegionFetchTimeout);
                openAipRegionFetchTimeout = setTimeout(ensureOpenAipRegionSnapshot, 600);
            }
        } else {
            if (snapMode) {
                clearTimeout(snapFetchTimeout);
                snapFetchTimeout = setTimeout(fetchOpenAIPDataLegacy, 600);
            }
            if (isOpenAipOverlayEnabled()) {
                clearTimeout(openAipOverlayFetchTimeout);
                openAipOverlayFetchTimeout = setTimeout(() => refreshOpenAipOverlayLegacy(false), 600);
            }
        }
        if (typeof window.scheduleMapWeatherOverlayUpdate === 'function') window.scheduleMapWeatherOverlayUpdate(false);
        if (window.vpObsTileOverlayEnabled) renderObsTileOverlay();
        if (window.vpMissionSceneDebugOverlayEnabled) renderMissionSceneDebugOverlay();
        renderMissionSceneTargetMarker();
        updateAeroOverlayZoomVisibility();
    });
    map.on('zoomend', function() {
        scheduleAirportTooltipRender();
        if (typeof window.scheduleMapWeatherOverlayUpdate === 'function') window.scheduleMapWeatherOverlayUpdate(false);
        if (window.vpObsTileOverlayEnabled) renderObsTileOverlay();
        if (window.vpMissionSceneDebugOverlayEnabled) renderMissionSceneDebugOverlay();
        renderMissionSceneTargetMarker();
        updateAeroOverlayZoomVisibility();
        if (isOpenAipOverlayEnabled()) refreshOpenAipOverlay(false);
        if (isVfrIndexWeatherLayerEnabled()) {
            vpRefreshVfrLayerFromCache();
            vpScheduleVfrOverlayUpdate(false);
        }
    });

    const fsControl = L.control({ position: 'topleft' });
    fsControl.onAdd = function () {
        const btn = L.DomUtil.create('button', 'leaflet-bar leaflet-control');
        btn.innerHTML = '⛶'; btn.title = 'Vollbildmodus'; btn.style.width = '30px'; btn.style.height = '30px';
        btn.style.lineHeight = '30px'; btn.style.backgroundColor = '#fff'; btn.style.border = '1px solid #ccc';
        btn.style.cursor = 'pointer'; btn.style.fontSize = '18px'; btn.style.fontWeight = 'bold'; btn.style.textAlign = 'center'; btn.style.padding = '0';
        btn.onclick = function (e) {
            e.preventDefault();
            const willBeFs = !document.body.classList.contains('map-is-fullscreen');
            document.body.classList.toggle('map-is-fullscreen');
            document.documentElement.classList.toggle('map-is-fullscreen', willBeFs);
            if (document.body.classList.contains('map-is-fullscreen')) { btn.innerHTML = '✖'; } else { btn.innerHTML = '⛶'; }
            setTimeout(() => {
                if (map) map.invalidateSize();
                updateMiniMap();
                if (typeof renderMapProfile === 'function') renderMapProfile();
            }, 300);
        };
        return btn;
    };
    fsControl.addTo(map);
    bindMapDrawEvents();
    bindMapContextInteractions();
    ensureMapDrawLayer();
    syncMapDrawUi();
    if (window.mapHints && window.mapHints.terrainAvoid !== false && terrainAvoidCanRenderNow() && terrainAvoidOverlayLayer) {
        terrainAvoidOverlayLayer.addTo(map);
        if (typeof window.scheduleTerrainAvoidOverlayUpdate === 'function') window.scheduleTerrainAvoidOverlayUpdate(true);
    }
    map.on('click', function (e) {
        if (Date.now() < mapContextSuppressClickUntil) return;
        if (handleAipCalibrationMapClick(e)) return;
        if (isMapUiClickTarget(e.originalEvent)) return;
        dismissMapContextInfo({ clearHighlight: true });
        if (handleMapDrawMapClick(e)) return;
        if (typeof window.gaClearRouteToolMapFocus === 'function') window.gaClearRouteToolMapFocus();
        if (freeflightMode) { handleFreeflightMapClick(e); return; }
        if (measureMode) { addMeasurePoint(e.latlng); return; }

        const wpIndex = findNearestEditableWaypoint(e.latlng, 30);
        if (wpIndex !== null && routeMarkers[wpIndex]) {
            routeMarkers[wpIndex].openPopup();
            return;
        }

        if (getMapSingleClickMode() !== 'off') {
            pendingMapInfoTapSeq += 1;
            if (!resolveMapSingleClickAt(e.latlng)) scheduleMapInfoTapResolution(e.latlng);
        }
    });
    if (!map._routeLegLabelsBound) {
        map.on('zoomend moveend', () => {
            if (routeWaypoints && routeWaypoints.length >= 2) renderRouteLegLabels();
        });
        map._routeLegLabelsBound = true;
    }
    if (typeof window.scheduleMapWeatherOverlayUpdate === 'function') window.scheduleMapWeatherOverlayUpdate(true);
    vpUpdateVfrUi();
    if (isVfrIndexWeatherLayerEnabled()) vpScheduleVfrOverlayUpdate(false);
    updateMissionSceneDebugOverlayButtonUi();
    if (window.vpMissionSceneDebugOverlayEnabled) renderMissionSceneDebugOverlay();
    renderMissionSceneTargetMarker();
    updateAeroOverlayZoomVisibility();
    if (openAipOverlayActive) refreshOpenAipOverlay(true);
}

function _missionPoiChainRoutePointsForMap() {
    const md = (typeof currentMissionData !== 'undefined' && currentMissionData) ? currentMissionData : null;
    const chain = md?.poiChain || null;
    const points = Array.isArray(chain?.points) ? chain.points : [];
    const normalized = points
        .map((point, idx) => {
            const lat = Number(point?.lat);
            const lon = Number(point?.lon ?? point?.lng);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
            return {
                lat,
                lng: lon,
                lon,
                name: String(point?.name || `Kettenpunkt ${idx + 1}`).replace(/\s+/g, ' ').trim(),
                isPOI: idx === 0,
                isPoiChainEndpoint: true,
                poiChainPointId: String(point?.id || `chain-point-${idx + 1}`)
            };
        })
        .filter(Boolean);
    if (normalized.length < 2) return normalized;
    const first = {
        ...normalized[0],
        name: `Korridor Einstieg: ${normalized[0].name || 'Punkt 1'}`
    };
    const last = {
        ...normalized[normalized.length - 1],
        name: `Korridor Ende: ${normalized[normalized.length - 1].name || `Punkt ${normalized.length}`}`,
        isPOI: false
    };
    return [first, last];
}

function _missionRouteDistanceNmForMap(points = []) {
    if (!Array.isArray(points) || points.length < 2 || typeof calcNav !== 'function') return null;
    let total = 0;
    for (let i = 0; i < points.length - 1; i++) {
        const a = points[i];
        const b = points[i + 1];
        const aLon = a?.lng ?? a?.lon;
        const bLon = b?.lng ?? b?.lon;
        if (![a?.lat, aLon, b?.lat, bLon].every(v => Number.isFinite(Number(v)))) return null;
        const nav = calcNav(Number(a.lat), Number(aLon), Number(b.lat), Number(bLon));
        if (!Number.isFinite(Number(nav?.dist))) return null;
        total += Number(nav.dist);
    }
    return total;
}

// Route Reset springt auf die Route zurück, wie sie beim Dispatch (oder Direct To,
// Missions-Laden) entstanden ist. Kartenänderungen überschreiben diese Route nie.
function setRouteResetBaseline(points) {
    window._routeResetWaypoints = Array.isArray(points) && points.length >= 2
        ? JSON.parse(JSON.stringify(points))
        : null;
}
window.gaSetRouteResetBaseline = setRouteResetBaseline;
window.gaGetRouteResetBaseline = function() {
    const points = window._routeResetWaypoints;
    return Array.isArray(points) && points.length >= 2 ? JSON.parse(JSON.stringify(points)) : null;
};

/* --- UMWEG: Direct-To mit erhaltener Mission ---
   routeWaypoints ist immer die Route im Vordergrund (Karte, Editor, Fortschritt, Profil, Export).
   Während eines Umwegs liegt die Missionsroute in window._gaMapDetour.missionRoute; alle
   Missions-Leser holen sie über gaMissionRouteWaypoints(). Der Umweg gehört genau einer
   Mission und verschwindet mit ihr. Mit Tracker-Run (navigation.detour.v1) ist der Tracker
   die Quelle (source 'tracker'), sonst hält die App den Umweg lokal (source 'local'). */
const MAP_DETOUR_STORAGE_KEY = 'ga_detour_route_v1';
let mapDetourShadowLayers = [];

function mapDetourState() { return window._gaMapDetour || null; }
function mapDetourMissionId() { return window.gaActiveMissionId?.() || ''; }
function mapDetourClone(points) { return JSON.parse(JSON.stringify(normalizeMapRouteWaypoints(points))); }

window.gaDetourActive = () => !!mapDetourState();
window.gaDetourSource = () => mapDetourState()?.source || '';
window.gaMissionRouteWaypoints = function() {
    const detour = mapDetourState();
    return detour ? detour.missionRoute : routeWaypoints;
};
// Missionslogik (z. B. SAR-Wechsel zum Krankenhaus), die ihre Route während eines Umwegs ändert.
window.gaSetMissionRouteWaypoints = function(points) {
    const detour = mapDetourState();
    if (!detour) return false;
    detour.missionRoute = mapDetourClone(points);
    persistMapDetour();
    renderMapDetourShadow();
    return true;
};

let mapDetourPersistKey = '';
function persistMapDetour() {
    const detour = mapDetourState();
    if (detour?.suspended) return; // Missionsstand wird gerade eingespielt.
    if (detour) detour.points = mapDetourClone(routeWaypoints);
    const key = detour ? JSON.stringify([detour.id, detour.source, detour.points]) : '';
    if (key === mapDetourPersistKey) return;
    mapDetourPersistKey = key;
    try {
        if (!detour || detour.source !== 'local') localStorage.removeItem(MAP_DETOUR_STORAGE_KEY);
        else localStorage.setItem(MAP_DETOUR_STORAGE_KEY, JSON.stringify({
            schema: 'ga.web-detour.v1', id: detour.id, missionId: detour.missionId,
            points: detour.points, missionRoute: detour.missionRoute, updatedAt: Date.now()
        }));
    } catch (_) {}
    // Umweg gehört zum Missionsstand und geht mit ihm in die Cloud.
    if (typeof window.debouncedSaveMissionState === 'function') window.debouncedSaveMissionState();
}

// Feld „detour“ im Missionsstand (Cloud): null heißt ausdrücklich kein Umweg.
window.gaDetourStateForSave = function() {
    const detour = mapDetourState();
    if (!detour) return null;
    return { schema: 'ga.web-detour.v1', id: detour.id, missionId: detour.missionId,
        points: mapDetourClone(detour.suspended ? detour.points : routeWaypoints) };
};
// Vor dem Einspielen eines Missionsstands: Umweg-Punkte sichern, nichts schreiben.
window.gaSuspendDetourForRestore = function() {
    const detour = mapDetourState();
    if (!detour || detour.suspended) return;
    detour.points = mapDetourClone(routeWaypoints);
    detour.suspended = true;
    detour.suspendedAt = Date.now();
}

function clearMapDetourShadow() {
    if (map) mapDetourShadowLayers.forEach(layer => { try { map.removeLayer(layer); } catch (_) {} });
    mapDetourShadowLayers = [];
    mapDetourShadowKey = '';
}

let mapDetourShadowKey = '';
function renderMapDetourShadow() {
    const detour = mapDetourState();
    const shadowKey = detour && map ? JSON.stringify(detour.missionRoute) : '';
    // Beim Bearbeiten des Umwegs bleibt die blasse Missionsroute stehen.
    if (shadowKey && shadowKey === mapDetourShadowKey && mapDetourShadowLayers.length && mapDetourShadowLayers[0]._map === map) return;
    clearMapDetourShadow();
    mapDetourShadowKey = shadowKey;
    if (!detour || !map || typeof L === 'undefined') return;
    const points = normalizeMapRouteWaypoints(detour.missionRoute);
    if (points.length < 2) return;
    const paneName = ensureMainRoutePane();
    const latLngs = points.map(p => [p.lat, p.lng]);
    // Blass und nicht bedienbar: die Mission läuft weiter, wird hier aber nicht bearbeitet.
    mapDetourShadowLayers.push(L.polyline(latLngs, {
        pane: paneName || undefined, color: '#ff4444', opacity: 0.42, weight: 5,
        dashArray: '6,10', lineCap: 'round', interactive: false
    }).addTo(map));
    points.forEach((p, index) => {
        const isEnd = index === 0 || index === points.length - 1;
        mapDetourShadowLayers.push(L.circleMarker([p.lat, p.lng], {
            pane: paneName || undefined, radius: isEnd ? 6 : 4, color: '#ff4444', weight: 2,
            opacity: 0.35, fillColor: p.isPOI ? '#b266ff' : '#ff4444', fillOpacity: 0.25, interactive: false
        }).addTo(map));
    });
    if (typeof polyline?.bringToFront === 'function') polyline.bringToFront();
}

// Hervorhebung direkt am Element: Skins setzen Knopffarben mit höherer Spezifität.
function setMapButtonHighlight(btn, on) {
    if (!btn) return;
    const props = { background: '#00a6d6', color: '#fff', 'box-shadow': '0 0 0 2px #fff, 0 0 12px 3px rgba(0, 200, 255, 0.85)' };
    Object.keys(props).forEach(k => { if (on) btn.style.setProperty(k, props[k], 'important'); else btn.style.removeProperty(k); });
}

// Kein eigenes Band: Route Reset führt während eines Umwegs zurück zur Missionsroute.
function updateMapDetourBand() {
    const detour = mapDetourState();
    document.querySelectorAll('button[onclick="resetMainRoute()"]').forEach(btn => {
        if (detour) {
            if (!btn.dataset.gaDetourTitle) btn.dataset.gaDetourTitle = btn.getAttribute('title') || '';
            btn.setAttribute('title', _mapUiPhrase('Zurück zur Missionsroute (Umweg beenden)'));
            btn.classList.add('route-reset--detour');
            setMapButtonHighlight(btn, true);
        } else if (btn.classList.contains('route-reset--detour')) {
            btn.classList.remove('route-reset--detour');
            setMapButtonHighlight(btn, false);
            if (btn.dataset.gaDetourTitle) btn.setAttribute('title', btn.dataset.gaDetourTitle); else btn.removeAttribute('title');
            delete btn.dataset.gaDetourTitle;
        }
    });
}

function refreshMapDetourDecor() {
    const detour = mapDetourState();
    // Eine andere oder beendete Mission nimmt den Umweg mit.
    if (detour && detour.missionId && detour.missionId !== mapDetourMissionId()) {
        window._gaMapDetour = null;
        persistMapDetour();
    }
    const current = mapDetourState();
    // Abgebrochenes Einspielen: nach 10 s wieder normal weiterführen.
    if (current?.suspended && Date.now() - (current.suspendedAt || 0) > 10000) current.suspended = false;
    if (current?.suspended) return;
    if (mapDetourState()) { renderMapDetourShadow(); persistMapDetour(); }
    else clearMapDetourShadow();
    updateMapDetourBand();
}

// Höhenprofil der Mission (Höhenpunkte, Teilstrecken-Höhen, Gelände) während des Umwegs beiseitelegen.
function mapDetourCloneOrNull(value) {
    try { return value == null ? null : JSON.parse(JSON.stringify(value)); } catch (_) { return null; }
}
function stashMissionProfileForDetour(detour) {
    detour.missionProfile = {
        altWaypoints: mapDetourCloneOrNull(typeof vpAltWaypoints !== 'undefined' ? vpAltWaypoints : []) || [],
        segmentAlts: mapDetourCloneOrNull(typeof vpSegmentAlts !== 'undefined' ? vpSegmentAlts : []) || [],
        anchors: mapDetourCloneOrNull(window._vpRouteAltAnchors),
        elevation: typeof vpElevationData !== 'undefined' ? vpElevationData : null
    };
    resetRouteProfileForRouteSwitch(null);
}
// Profil neu aufbauen lassen; mit gemerkten Höhenpunkten werden sie nach dem Geländeladen wieder angelegt.
function resetRouteProfileForRouteSwitch(anchors) {
    try { vpAltWaypoints = []; } catch (_) {}
    try { vpSegmentAlts = []; } catch (_) {}
    window._vpRouteAltAnchors = anchors || null;
    try { vpElevationData = null; } catch (_) {}
    window.vpElevationData = null;
    window._lastVpRouteKey = null;
    window.vpBgNeedsUpdate = true;
}
window.gaMissionProfileState = () => mapDetourState()?.missionProfile || null;

// Beschriftung von Start und Ziel: während eines Umwegs dessen Endpunkte statt der Missionsplätze.
window.gaDetourEndpointLabel = function(index, point) {
    if (!mapDetourState() || !Array.isArray(routeWaypoints) || routeWaypoints.length < 2) return null;
    const last = routeWaypoints.length - 1;
    if (index !== 0 && index !== last) return null;
    const wp = point || routeWaypoints[index] || {};
    const icao = String(wp.icao || '').trim().toUpperCase();
    if (icao === 'GPS') return 'GPS';
    if (icao) return icao;
    return String(wp.name || (index === 0 ? 'DEP' : 'DEST')).trim();
};

function enterMapDetour(points, options = {}) {
    const next = normalizeMapRouteWaypoints(points);
    if (next.length < 2) return false;
    const detour = mapDetourState();
    if (!detour) {
        window._gaMapDetour = {
            id: options.id || ('detour-' + Date.now().toString(36)),
            missionId: options.missionId || mapDetourMissionId(),
            source: options.source || 'local',
            missionRoute: mapDetourClone(options.missionRoute || routeWaypoints)
        };
        stashMissionProfileForDetour(window._gaMapDetour);
    } else {
        if (options.source) detour.source = options.source;
        if (options.id) detour.id = options.id;
        if (options.missionRoute) detour.missionRoute = mapDetourClone(options.missionRoute);
    }
    if (typeof window.clearPinnedFlightReplay === 'function') window.clearPinnedFlightReplay();
    routeWaypoints = next;
    renderMainRoute();
    if (options.fit !== false) fitMapToRouteWaypoints([60, 60]);
    if (typeof scheduleRouteDerivedDataRefresh === 'function') {
        scheduleRouteDerivedDataRefresh({ skipProfile: true, airspaceDelayMs: 800, profileDuringBusy: true });
    }
    return true;
}
window.gaEnterDetour = enterMapDetour;

// Ein lokal begonnener Umweg zieht zum Tracker um, sobald dort der Run läuft.
let mapDetourPushPending = false;
function pushLocalDetourToTracker() {
    const detour = mapDetourState();
    if (!detour || detour.source !== 'local' || mapDetourPushPending) return;
    const points = mapDetourClone(routeWaypoints);
    mapDetourPushPending = true;
    Promise.resolve(window.gaNavigationDetourSet?.(points, {
        departureIcao: points[0]?.icao || '', destinationIcao: points[points.length - 1]?.icao || ''
    })).catch(() => null).finally(() => { mapDetourPushPending = false; });
}

// restore:false beim Missionsende: die Route wird dort ohnehin geleert.
function leaveMapDetour(options = {}) {
    const detour = mapDetourState();
    if (!detour) return false;
    window._gaMapDetour = null;
    persistMapDetour();
    clearMapDetourShadow();
    updateMapDetourBand();
    if (options.restore !== false) {
        // Missionsprofil zurück: Höhenpunkte werden nach dem Geländeladen wieder auf die Route gelegt.
        resetRouteProfileForRouteSwitch(detour.missionProfile?.anchors || null);
        routeWaypoints = mapDetourClone(options.missionRoute || detour.missionRoute);
        renderMainRoute();
        if (options.fit !== false) fitMapToRouteWaypoints([40, 40]);
        if (typeof scheduleRouteDerivedDataRefresh === 'function') {
            scheduleRouteDerivedDataRefresh({ skipProfile: true, airspaceDelayMs: 800, profileDuringBusy: true });
        }
    }
    return true;
}
window.gaLeaveDetour = leaveMapDetour;
window.gaClearDetour = () => leaveMapDetour({ restore: false });

// Nach dem Einspielen eines Missionsstands (Start, Cloud-Abgleich, anderes Gerät): Umweg derselben
// Mission wieder darüberlegen. Quelle: Feld „detour“ im Stand, sonst der gesicherte lokale Umweg.
// Ein Stand mit detour:null beendet den Umweg (auf einem anderen Gerät beendet); ältere Stände
// ohne das Feld lassen den lokalen Umweg stehen.
window.gaRestoreDetour = function(state = null) {
    const missionId = mapDetourMissionId();
    const active = mapDetourState();
    const hasField = !!(state && Object.prototype.hasOwnProperty.call(state, 'detour'));
    let source = null;
    if (hasField && state.detour && state.detour.schema === 'ga.web-detour.v1') source = state.detour;
    else if (!hasField && active?.points?.length >= 2) source = { id: active.id, missionId: active.missionId, points: active.points };
    else if (!hasField && !active) {
        try {
            const saved = JSON.parse(localStorage.getItem(MAP_DETOUR_STORAGE_KEY) || 'null');
            if (saved && saved.schema === 'ga.web-detour.v1') source = saved;
        } catch (_) {}
    }
    const valid = !!(source && missionId && source.missionId === missionId && Array.isArray(source.points) && source.points.length >= 2);
    if (!valid) {
        if (active) {
            // Missionsstand ist bereits eingespielt: nur den Umweg-Zustand fallen lassen.
            window._gaMapDetour = null;
            persistMapDetour();
            clearMapDetourShadow();
            updateMapDetourBand();
            if (typeof renderMainRoute === 'function') renderMainRoute();
        } else {
            try { localStorage.removeItem(MAP_DETOUR_STORAGE_KEY); } catch (_) {}
        }
        return false;
    }
    // Frisch eingespielte Missionsroute und ihr Höhenprofil werden zur blassen Missionsseite.
    window._gaMapDetour = null;
    clearMapDetourShadow();
    return enterMapDetour(source.points, {
        id: source.id, missionId, source: active?.source || 'local', missionRoute: routeWaypoints, fit: false
    });
};

function _syncCurrentMissionRouteFromMap() {
    // Während eines Umwegs bleibt die Missionsroute unverändert im Missionsstand.
    const missionRoute = window.gaMissionRouteWaypoints ? window.gaMissionRouteWaypoints() : routeWaypoints;
    const storedRoute = JSON.parse(JSON.stringify(missionRoute || []));
    window._missionRouteWaypoints = storedRoute;
    if (typeof currentMissionData !== 'undefined' && currentMissionData && typeof currentMissionData === 'object') {
        currentMissionData.routeWaypoints = JSON.parse(JSON.stringify(storedRoute));
        currentMissionData.missionRouteWaypoints = JSON.parse(JSON.stringify(storedRoute));
        const routeDist = _missionRouteDistanceNmForMap(missionRoute);
        if (Number.isFinite(routeDist) && routeDist > 0) {
            currentMissionData.dist = Math.round(routeDist * 10) / 10;
        }
    }
}

function updateMap(lat1, lon1, lat2, lon2, s, d) {
    if (!map) initMapBase();
    if (window.MissionFireSearchMap) {
        const control = window.gaTrackerExecutionControl;
        const area = control?.executionAuthority === 'tracker' ? window.MissionFireSearchMap.fromControl(control) : window.MissionFireSearchMap.fromScenario(typeof currentMissionData !== 'undefined' ? currentMissionData?.sarScenario || currentMissionData?.fireScenario : null, typeof missionRuntime !== 'undefined' ? missionRuntime.phase : null);
        window.MissionFireSearchMap.render(map, window.L, area);
    }
    currentSName = s || "Start"; currentDName = d || "Ziel";

    const missionLikePoi = !!(
        typeof currentMissionData !== 'undefined'
        && currentMissionData
        && (
            currentMissionData.poiName
            || currentMissionData.poiPresentation
            || (typeof missionUsesPoiTaskRecipe === 'function' && missionUsesPoiTaskRecipe(currentMissionData))
        )
    );

    if (
        typeof missionIsSarHeliMission === 'function'
        && typeof currentMissionData !== 'undefined'
        && missionIsSarHeliMission(currentMissionData)
    ) {
        const sarSpec = (typeof missionSarHeliSpecFromMission === 'function')
            ? missionSarHeliSpecFromMission(currentMissionData)
            : (currentMissionData.sarHeli || null);
        const hospital = sarSpec?.hospitalRef || null;
        const hospitalLat = Number(hospital?.lat);
        const hospitalLon = Number(hospital?.lon);
        if (Number.isFinite(hospitalLat) && Number.isFinite(hospitalLon)) {
            const builtRoute = (typeof missionSarHeliBuildRouteWaypoints === 'function')
                ? missionSarHeliBuildRouteWaypoints({
                    start: { lat: lat1, lon: lon1, icao: currentStartICAO, name: currentSName || currentStartICAO || 'Start' },
                    target: { lat: lat2, lon: lon2, name: currentMissionData?.poiName || currentMissionData?.targetName || currentDName || 'SAR' },
                    hospital,
                    mission: currentMissionData,
                    startName: currentSName || currentStartICAO || 'Start',
                    startIcao: currentStartICAO || '',
                    targetName: currentMissionData?.poiName || currentMissionData?.targetName || currentDName || 'SAR',
                    targetTerrainFt: sarSpec?.targetRef?.terrainFt ?? currentMissionData?.poiTerrainFt ?? currentMissionData?.targetAltFt
                })
                : [];
            routeWaypoints = builtRoute.length >= 3 ? builtRoute : [
                { lat: lat1, lng: lon1, name: currentSName || currentStartICAO || 'Start' },
                { lat: lat2, lng: lon2, name: "🚁 Fundstelle " + (currentMissionData?.poiName || currentMissionData?.targetName || currentDName || 'SAR'), isPOI: true, isSarHeliIncident: true, simHoldSec: 22, simHoldAction: 'sar_heli_recovery' },
                { lat: hospitalLat, lng: hospitalLon, name: "🏥 " + String(hospital.name || hospital.icao || 'Krankenhaus-Helipad').trim(), isSarHeliHospital: true, icao: String(hospital.icao || 'HOSP').toUpperCase() }
            ];
            const storedRoute = (typeof cloneRouteWaypointsForStorage === 'function')
                ? cloneRouteWaypointsForStorage(routeWaypoints)
                : JSON.parse(JSON.stringify(routeWaypoints));
            window._missionRouteWaypoints = JSON.parse(JSON.stringify(storedRoute));
            if (currentMissionData && typeof currentMissionData === 'object') {
                currentMissionData.routeWaypoints = JSON.parse(JSON.stringify(storedRoute));
                currentMissionData.missionRouteWaypoints = JSON.parse(JSON.stringify(storedRoute));
            }
            setRouteResetBaseline(storedRoute);
            renderMainRoute();
            if (typeof updateRoutePerformance === 'function') updateRoutePerformance();
            if (typeof updateMiniMap === 'function') updateMiniMap();
            if (typeof scheduleRouteDerivedDataRefresh === 'function') {
                scheduleRouteDerivedDataRefresh({ skipProfile: true, airspaceDelayMs: 800, profileDuringBusy: true });
            }
            const board = document.getElementById('mapTableOverlay');
            if (board && board.classList.contains('active') && typeof window.gaScheduleRouteMapLayoutRefresh === 'function') {
                window.gaScheduleRouteMapLayoutRefresh('route-update');
            }
            return;
        }
    }

    // POI-Check: Wenn ein Zielgebiet als Arbeitswegpunkt genutzt wird, bauen wir ein Rundflug-Dreieck
    if (typeof currentMissionData !== 'undefined' && (currentMissionData?.aptNewsIdea || currentMissionData?.charterIdea)?.continuation?.pickupRequired
        && currentMissionData?.bush?.homeRef) {
        const home=currentMissionData.bush.homeRef;
        routeWaypoints=[
            {lat:lat1,lng:lon1,lon:lon1,name:currentSName,icao:currentStartICAO},
            {lat:lat2,lng:lon2,lon:lon2,name:currentDName,icao:currentDestICAO},
            {lat:home.lat,lng:home.lon,lon:home.lon,name:home.name,icao:home.icao}
        ];
    } else if (missionLikePoi) {
        const chainRoutePoints = _missionPoiChainRoutePointsForMap();
        if (chainRoutePoints.length >= 2) {
            const homeName = currentSName || currentStartICAO || 'Start';
            routeWaypoints = [
                { lat: lat1, lng: lon1, lon: lon1, name: homeName },
                ...chainRoutePoints,
                { lat: lat1, lng: lon1, lon: lon1, name: `Rückkehr: ${homeName}`, isPoiChainReturnHome: true }
            ];
            _syncCurrentMissionRouteFromMap();
            setRouteResetBaseline(routeWaypoints);
            renderMainRoute();
            if (typeof updateRoutePerformance === 'function') updateRoutePerformance();
            if (typeof updateMiniMap === 'function') updateMiniMap();
            if (typeof refreshMissionPoiChainOverlaySoon === 'function') {
                refreshMissionPoiChainOverlaySoon(currentMissionData, window.activePassenger || null, 'map-chain-route');
            }
            if (typeof scheduleRouteDerivedDataRefresh === 'function') {
                scheduleRouteDerivedDataRefresh({ skipProfile: true, airspaceDelayMs: 800, profileDuringBusy: true });
            }
            const board = document.getElementById('mapTableOverlay');
            if (board && board.classList.contains('active') && typeof window.gaScheduleRouteMapLayoutRefresh === 'function') {
                window.gaScheduleRouteMapLayoutRefresh('route-update');
            }
            return;
        }
        // Berechnung des direkten Rückwegs (vom POI zurück zum Start)
        const returnNav = calcNav(lat2, lon2, lat1, lon1);
        // Wir biegen den Rückflug um 20 Grad ab und legen den Wegpunkt auf ~45% der Strecke
        const offsetBearing = (returnNav.brng + 20) % 360;
        const returnWp = getDestinationPoint(lat2, lon2, returnNav.dist * 0.45, offsetBearing);
        const poiLabel = String(
            (typeof currentMissionData !== 'undefined' && currentMissionData
                ? (currentMissionData.poiName || currentMissionData.targetName || currentDName)
                : currentDName) || 'POI'
        );

        routeWaypoints = [
            { lat: lat1, lng: lon1 },
            { lat: lat2, lng: lon2, name: "🎯 " + poiLabel, isPOI: true },
            { lat: returnWp.lat, lng: returnWp.lon, name: "Return Leg" },
            { lat: lat1, lng: lon1, name: currentSName }
        ];
    } else {
        const startIcao = String(typeof currentStartICAO !== 'undefined' ? (currentStartICAO || '') : '').trim().toUpperCase();
        const destIcao = String(typeof currentDestICAO !== 'undefined' ? (currentDestICAO || '') : '').trim().toUpperCase();
        routeWaypoints = [
            { lat: lat1, lng: lon1, lon: lon1, name: currentSName || startIcao || 'Start', icao: startIcao || undefined },
            { lat: lat2, lng: lon2, lon: lon2, name: currentDName || destIcao || 'Ziel', icao: destIcao || undefined }
        ];
    }
    _syncCurrentMissionRouteFromMap();
    setRouteResetBaseline(routeWaypoints);

    renderMainRoute();
    if (typeof updateRoutePerformance === 'function') updateRoutePerformance();
    if (typeof scheduleRouteDerivedDataRefresh === 'function') {
        scheduleRouteDerivedDataRefresh({ skipProfile: true, airspaceDelayMs: 800, profileDuringBusy: true });
    }
    const board = document.getElementById('mapTableOverlay');
    if (board && board.classList.contains('active') && typeof window.gaScheduleRouteMapLayoutRefresh === 'function') {
        window.gaScheduleRouteMapLayoutRefresh('route-update');
    }
}

async function updateMapFromInputs() {
    if (!document.getElementById('mapTableOverlay').classList.contains('active')) return;
    const sIcao = window.getAirportFieldCanonicalValue?.('startLoc') || document.getElementById('startLoc').value.toUpperCase();
    const dIcao = window.getAirportFieldCanonicalValue?.('destLoc') || document.getElementById('destLoc').value.toUpperCase();
    if (!sIcao) return;
    if (!map) initMapBase();
    let sData = await getAirportData(sIcao), dData = dIcao ? await getAirportData(dIcao) : null;
    const hasRouteOnlyFlightPlan = !!(
        currentMissionData
        && Array.isArray(routeWaypoints)
        && routeWaypoints.length >= 2
        && (
            currentMissionData.routeOnly
            || currentMissionData.directToEfbOnly
            || (typeof window.missionIsFreeflightOnly === 'function' && window.missionIsFreeflightOnly(currentMissionData))
        )
    );
    if (!dIcao && hasRouteOnlyFlightPlan) {
        if (typeof fitMapToRouteWaypoints === 'function') fitMapToRouteWaypoints([40, 40]);
        return;
    }
    if (sData && dData) {
        currentSName = sData.icao; currentDName = dData.icao;
        if (!currentMissionData) {
            map.fitBounds(L.latLngBounds([sData.lat, sData.lon], [dData.lat, dData.lon]), { padding: [40, 40] });
        } else {
            routeWaypoints = [{ lat: sData.lat, lng: sData.lon }, { lat: dData.lat, lng: dData.lon }];
            renderMainRoute();
            if (typeof scheduleRouteDerivedDataRefresh === 'function') {
                scheduleRouteDerivedDataRefresh({ skipProfile: true, airspaceDelayMs: 800, profileDuringBusy: true });
            }
            map.fitBounds(L.latLngBounds([sData.lat, sData.lon], [dData.lat, dData.lon]), { padding: [40, 40] });
        }
    } else if (sData) {
        currentSName = sData.icao;
        if (!currentMissionData) {
            map.panTo([sData.lat, sData.lon]); if (map.getZoom() < 8) map.setZoom(9);
        } else {
            routeWaypoints = [{ lat: sData.lat, lng: sData.lon }];
            renderMainRoute();
            map.panTo([sData.lat, sData.lon]); if (map.getZoom() < 8) map.setZoom(9);
        }
    }
}

let _scrollLockY = 0;
let _drawerTransitionInProgress = false;
let _drawerTransitionStartedAt = 0;
const DRAWER_STATE = {
    OPENING: 'opening',
    OPEN: 'open',
    CLOSING: 'closing',
    CLOSED: 'closed'
};

function lockBodyScroll() {
    if (window.innerWidth >= 1250) return;
    _scrollLockY = window.scrollY;
    document.body.style.position = 'fixed';
    document.body.style.top = '-' + _scrollLockY + 'px';
    document.body.style.width = '100%';
    document.body.style.overflow = 'hidden';
}
function unlockBodyScroll() {
    if (window.innerWidth >= 1250) return;
    if (document.body.style.position !== 'fixed') return;
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.width = '';
    document.body.style.overflow = '';
    window.scrollTo(0, _scrollLockY);
}

function setDrawerTransitionBusy(isBusy) {
    _drawerTransitionInProgress = !!isBusy;
    _drawerTransitionStartedAt = _drawerTransitionInProgress ? Date.now() : 0;
}

function isDrawerTransitionBusy() {
    if (_drawerTransitionInProgress) {
        const staleLimit = Math.max(1500, getDrawerDurationMs() + 1100);
        if ((Date.now() - _drawerTransitionStartedAt) > staleLimit) {
            _drawerTransitionInProgress = false;
            _drawerTransitionStartedAt = 0;
        }
    }
    return _drawerTransitionInProgress;
}

function parseDurationMs(rawDuration) {
    if (!rawDuration) return 360;
    const value = String(rawDuration).trim();
    if (!value) return 360;
    if (value.endsWith('ms')) return Math.max(0, parseFloat(value));
    if (value.endsWith('s')) return Math.max(0, parseFloat(value) * 1000);
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.max(0, parsed) : 360;
}

function getDrawerDurationMs() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 1;
    const raw = getComputedStyle(document.documentElement).getPropertyValue('--drawer-duration');
    const parsed = parseDurationMs(raw);
    return parsed > 0 ? parsed : 360;
}

function nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(resolve));
}

function waitMs(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function setDrawerState(overlay, state) {
    if (!overlay) return;
    overlay.dataset.drawerState = state;
}

function getDrawerState(overlay) {
    if (!overlay) return DRAWER_STATE.CLOSED;
    if (overlay.dataset.drawerState) return overlay.dataset.drawerState;
    return overlay.classList.contains('active') ? DRAWER_STATE.OPEN : DRAWER_STATE.CLOSED;
}

function waitForOverlayTransition(overlay) {
    const timeoutMs = Math.max(80, getDrawerDurationMs() + 220);
    return new Promise((resolve) => {
        let settled = false;
        const done = () => {
            if (settled) return;
            settled = true;
            overlay.removeEventListener('transitionend', onEnd);
            clearTimeout(timer);
            resolve();
        };
        const onEnd = (event) => {
            if (event.target !== overlay) return;
            if (event.propertyName !== 'transform' && event.propertyName !== 'opacity') return;
            done();
        };
        const timer = setTimeout(done, timeoutMs);
        overlay.addEventListener('transitionend', onEnd);
    });
}

async function animateDrawerOverlay(overlay, shouldOpen) {
    if (!overlay) return;
    overlay.classList.remove('is-opening', 'is-closing');

    if (shouldOpen) {
        setDrawerState(overlay, DRAWER_STATE.OPENING);
        overlay.classList.add('is-opening');
        await nextFrame();
        overlay.classList.add('active');
        await waitForOverlayTransition(overlay);
        overlay.classList.remove('is-opening');
        setDrawerState(overlay, DRAWER_STATE.OPEN);
        return;
    }

    setDrawerState(overlay, DRAWER_STATE.CLOSING);
    overlay.classList.add('is-closing');
    await nextFrame();
    overlay.classList.remove('active');
    await waitForOverlayTransition(overlay);
    overlay.classList.remove('is-closing');
    setDrawerState(overlay, DRAWER_STATE.CLOSED);
}

function enterMapFullscreenMode() {
    document.body.classList.add('map-is-fullscreen');
    document.documentElement.classList.add('map-is-fullscreen');
    document.body.style.overflow = 'hidden';
}

function exitMapFullscreenMode() {
    document.body.classList.remove('map-is-fullscreen');
    document.documentElement.classList.remove('map-is-fullscreen');
    document.body.style.overflow = '';
}

async function refreshMapTableLayout() {
    if (!map) initMapBase();
    await nextFrame();
    await nextFrame();
    resetMapDrawFloatingButtonPosition();

    if (map) {
        map.invalidateSize();
        if (routeWaypoints && routeWaypoints.length >= 2) fitMapToRouteWaypoints([40, 40]);
        else updateMapFromInputs();

        updateSnapButtonUI();
        if (snapMode) fetchOpenAIPData();
        window.scheduleMapWeatherOverlayUpdate?.();
    }
    if (typeof initProfileResize === 'function') initProfileResize();
    if (typeof vpMapProfileVisible !== 'undefined' && vpMapProfileVisible && typeof renderMapProfile === 'function') renderMapProfile();
}

function toggleMapToolbar() {
    const collapsed = document.body.classList.toggle('toolbar-collapsed');
    const btn = document.getElementById('mapToolbarToggle');
    if (btn) btn.textContent = collapsed ? '▼' : '▲';
    localStorage.setItem('ga_toolbar_collapsed', collapsed ? '1' : '');
}

// Restore toolbar state on load
document.addEventListener('DOMContentLoaded', function() {
    if (localStorage.getItem('ga_toolbar_collapsed')) {
        document.body.classList.add('toolbar-collapsed');
        const btn = document.getElementById('mapToolbarToggle');
        if (btn) btn.textContent = '▼';
    }
    initMapDrawFloatingButton();
});

function toggleMapTable(forceInternal) {
    const board = document.getElementById('mapTableOverlay');
    const pinBoard = document.getElementById('pinboardOverlay');
    if (!board || !pinBoard) return;

    const force = !!forceInternal;
    const win95WindowMode = typeof window.canFloatWin95Windows === 'function'
        ? window.canFloatWin95Windows()
        : document.body.classList.contains('theme-win95') && !(window.matchMedia && window.matchMedia('(max-width: 899px)').matches);
    if (isDrawerTransitionBusy() && !force) return;
    if (!force) setDrawerTransitionBusy(true);

    try {
        if (!win95WindowMode && pinBoard.classList.contains('active') && typeof togglePinboard === 'function') {
            togglePinboard(true);
        }

        board.classList.toggle('active');
        document.body.classList.toggle('maptable-open');
        setDrawerState(board, board.classList.contains('active') ? DRAWER_STATE.OPEN : DRAWER_STATE.CLOSED);
        if (typeof _closeFloatingMenus === 'function') _closeFloatingMenus();

        if (board.classList.contains('active')) {
            if (typeof window.requestTrackerTelemetryWake === 'function') {
                window.requestTrackerTelemetryWake('mission-map-open');
            }
            if (typeof window.reconcileMissionGroundState === 'function') {
                window.reconcileMissionGroundState('mission-map-open');
            } else if (typeof window.refreshMissionRuntimeUi === 'function') {
                window.refreshMissionRuntimeUi();
            }
            // Die große Airport-Datei erst laden, wenn der Kartentisch wirklich
            // geöffnet wird. Verdeckte Karten-/Routeninitialisierung bleibt leicht.
            void ensureGlobalAirportsForMapClicks();
            // Der weltweite Navaid-Fallback bleibt ebenfalls aus dem App-Start
            // heraus und wird nur für Kartentisch/Snapping in den HTTP-/SW-Cache geladen.
            if (snapMode) {
                void loadOpenAipStaticNavaids();
                void loadOpenAipStaticReportingPoints();
            }
            if (typeof window.vpResumeMapProfile === 'function') {
                window.vpResumeMapProfile('map-open');
            }
            if (typeof window.resetMissionStartBannerDismiss === 'function') {
                window.resetMissionStartBannerDismiss();
            }
            const autoFs = shouldAutoStartMapFullscreen();
            if (autoFs) {
                enterMapFullscreenMode();
            } else if (!win95WindowMode) {
                lockBodyScroll();
            }
            if (!map) initMapBase();
            if (typeof window.gaRequestLiveMapVisualRefresh === 'function') {
                window.gaRequestLiveMapVisualRefresh('map-open');
            }

            setTimeout(() => {
                if (typeof window.reconcileMissionGroundState === 'function') {
                    window.reconcileMissionGroundState('mission-map-open-layout');
                } else if (typeof window.refreshMissionRuntimeUi === 'function') {
                    window.refreshMissionRuntimeUi();
                }
                refreshMapTableLayout().catch((error) => {
                    console.error('Map table refresh failed:', error);
                });
                if (typeof window.refreshMissionSurveyOverlaySoon === 'function') {
                    window.refreshMissionSurveyOverlaySoon(currentMissionData, window.activePassenger || null, 'map-open');
                }
                if (typeof window.refreshMissionPoiChainOverlaySoon === 'function') {
                    window.refreshMissionPoiChainOverlaySoon(currentMissionData, window.activePassenger || null, 'map-open');
                }
                if (typeof window.gaRequestLiveMapVisualRefresh === 'function') {
                    window.gaRequestLiveMapVisualRefresh('map-open-layout');
                }
                if (typeof window.gaScheduleRouteMapLayoutRefresh === 'function') {
                    window.gaScheduleRouteMapLayoutRefresh('map-open');
                }
                if (routeWaypoints && routeWaypoints.length >= 2 && typeof triggerVerticalProfileUpdate === 'function') {
                    triggerVerticalProfileUpdate();
                }
            }, 500);
        } else {
            if (typeof window.vpPauseMapProfile === 'function') {
                window.vpPauseMapProfile('map-close');
            }
            if (typeof window.closeMapUtilityTool === 'function') window.closeMapUtilityTool('e6b');
            if (typeof window.gaChecklistCloseDrawer === 'function') window.gaChecklistCloseDrawer();
            if (!win95WindowMode) unlockBodyScroll();
            exitMapFullscreenMode();
            if (typeof _closeFloatingMenus === 'function') _closeFloatingMenus();
        }

        if (typeof window.persistMainViewFromOverlays === 'function') {
            window.persistMainViewFromOverlays();
        }
        if (board.classList.contains('active') && win95WindowMode && typeof window.focusWin95OverlayWindow === 'function') {
            window.focusWin95OverlayWindow('map');
        }
    } catch (error) {
        console.error('Map table toggle failed:', error);
        unlockBodyScroll();
        exitMapFullscreenMode();
    } finally {
        if (!force) {
            const releaseDelay = Math.max(120, getDrawerDurationMs() + 80);
            setTimeout(() => setDrawerTransitionBusy(false), releaseDelay);
        }
    }
}

function shouldAutoStartMapFullscreen() {
    if (typeof window.canFloatWin95Windows === 'function' && window.canFloatWin95Windows()) return false;
    if (document.body.classList.contains('theme-win95') && !(window.matchMedia && window.matchMedia('(max-width: 899px)').matches)) return false;
    return window.innerWidth < 1250;
}

/* =========================================================
   8. POLAROID MINIMAP
   ========================================================= */
function routeWaypointDistanceNmForMap(a = null, b = null) {
    const lat1 = Number(a?.lat);
    const lon1 = Number(a?.lng ?? a?.lon);
    const lat2 = Number(b?.lat);
    const lon2 = Number(b?.lng ?? b?.lon);
    if (![lat1, lon1, lat2, lon2].every(Number.isFinite)) return Infinity;
    if (typeof calcNav === 'function') {
        try {
            const nav = calcNav(lat1, lon1, lat2, lon2);
            if (Number.isFinite(Number(nav?.dist))) return Number(nav.dist);
        } catch (_) {}
    }
    const avgLat = ((lat1 + lat2) / 2) * Math.PI / 180;
    const dx = (lon2 - lon1) * Math.cos(avgLat) * 60;
    const dy = (lat2 - lat1) * 60;
    return Math.sqrt(dx * dx + dy * dy);
}

function miniMapRouteLooksLikePoiReturn(points = []) {
    const list = Array.isArray(points) ? points : [];
    if (list.length < 3) return false;
    const last = list[list.length - 1];
    return !!(
        last?.isPoiChainReturnHome
        || /^Rückkehr:/i.test(String(last?.name || ''))
        || routeWaypointDistanceNmForMap(list[0], last) <= 0.2
    );
}

function miniMapDestinationWaypoint(points = routeWaypoints) {
    const list = normalizeMapRouteWaypoints(points);
    if (!list.length) return null;
    const md = (typeof currentMissionData !== 'undefined' && currentMissionData) ? currentMissionData : null;
    const missionLikePoi = !!(
        md
        && (
            md.poiChain
            || md.poiName
            || md.poiPresentation
            || (typeof missionUsesPoiTaskRecipe === 'function' && missionUsesPoiTaskRecipe(md))
        )
    );
    if (missionLikePoi) {
        const chainEntry = list.find((point, idx) => idx > 0 && (
            point.isPOI === true
            || point.isPoiChainEndpoint === true
            || /^Korridor\s+Einstieg\b/i.test(String(point.name || ''))
        ));
        if (chainEntry) return chainEntry;
        if (miniMapRouteLooksLikePoiReturn(list) && list[1]) return list[1];
    }
    return list[list.length - 1] || list[0] || null;
}

function miniMapBoundsWaypoints(points = routeWaypoints, destPoint = null) {
    const list = normalizeMapRouteWaypoints(points);
    if (list.length >= 2) return list;
    if (list.length === 1 && destPoint && routeWaypointDistanceNmForMap(list[0], destPoint) > 0.02) {
        return [list[0], destPoint];
    }
    return list;
}

function updateMiniMap(attempt = 0) {
    const miniContainer = document.getElementById('miniMap');
    if (!miniContainer) return;

    const scheduleRetry = (attempt = 0) => {
        if (attempt >= 8) return;
        if (window._miniMapRetryTimeout) clearTimeout(window._miniMapRetryTimeout);
        window._miniMapRetryTimeout = setTimeout(() => updateMiniMap(attempt + 1), 120);
    };

    const hasLayout = miniContainer.offsetParent !== null && miniContainer.clientWidth > 0 && miniContainer.clientHeight > 0;
    if (typeof L === 'undefined' || !hasLayout) {
        scheduleRetry(Number(attempt) || 0);
        return;
    }

    // Verzögerung + Debounce, um Route-Edits nicht mit MiniMap-Arbeit zu stapeln.
    if (window._miniMapUpdateTimeout) clearTimeout(window._miniMapUpdateTimeout);
    window._miniMapUpdateTimeout = setTimeout(() => {
        window._miniMapUpdateTimeout = null;
        const ready = miniContainer.offsetParent !== null && miniContainer.clientWidth > 0 && miniContainer.clientHeight > 0;
        if (typeof L === 'undefined' || !ready) {
            scheduleRetry(Number(attempt) || 0);
            return;
        }

        if (!miniMap) {
            miniMap = L.map('miniMap', { zoomControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, attributionControl: false });
            gaApplyRasterTileTuning();
            gaEnableTileRetry(miniMap);
            createResilientOpenTopoLayer().addTo(miniMap);
            L.tileLayer('https://nwy-tiles-api.prod.newaydata.com/tiles/{z}/{x}/{y}.png?path=latest/aero/latest', {
                opacity: 0.65,
                maxNativeZoom: 12
            }).addTo(miniMap);
        }

        if (routeWaypoints && routeWaypoints.length > 0) {
            if (!miniRoutePolyline) {
                miniRoutePolyline = L.polyline(routeWaypoints, { color: '#d93829', weight: 4 }).addTo(miniMap);
            } else {
                miniRoutePolyline.setLatLngs(routeWaypoints);
            }
            miniMapMarkers.forEach(m => miniMap.removeLayer(m)); miniMapMarkers = [];

            const startMarker = L.circleMarker(routeWaypoints[0], { radius: 5, color: '#111', weight: 2, fillColor: '#44ff44', fillOpacity: 1 }).addTo(miniMap);
            const destPoint = miniMapDestinationWaypoint(routeWaypoints);
            const destMarker = destPoint && routeWaypointDistanceNmForMap(routeWaypoints[0], destPoint) > 0.02
                ? L.circleMarker(destPoint, { radius: 5, color: '#111', weight: 2, fillColor: '#ff4444', fillOpacity: 1 }).addTo(miniMap)
                : null;
            const boundsPoints = miniMapBoundsWaypoints(routeWaypoints, destPoint);

            miniMapMarkers.push(...[startMarker, destMarker].filter(Boolean));
            requestAnimationFrame(() => {
                miniMap.invalidateSize();
                const bounds = routeBoundsFromWaypoints(boundsPoints);
                if (bounds && bounds.isValid()) miniMap.fitBounds(bounds, { padding: [15, 15] });
                setTimeout(() => {
                    if (miniMap) {
                        miniMap.invalidateSize();
                        const nextBounds = routeBoundsFromWaypoints(boundsPoints);
                        if (nextBounds && nextBounds.isValid()) miniMap.fitBounds(nextBounds, { padding: [15, 15] });
                    }
                }, 250);
            });
        }
    }, 100); // Kurze Verzögerung vor dem Start
}

/* =========================================================
   19. OPENAIP SNAPPING (NAVAIDS & REP-POINTS)
   ========================================================= */
let snapMode = true;
let cachedNavData = [];

function extractRppAirportIcao(rppItem) {
    return window.GAMapNavpointCore.extractRppAirportIcao(rppItem);
}

/* --- DIRECT TO STATE --- */
let freeflightMode = false;
let ffWaypoints = [];
let ffPolyline = null;
let ffMarkers = [];
let ffContextPopup = null;
let ffNeedsStart = false;
// Antwort aus dem Missionsdialog beim Einschalten: 'none' | 'keep' | 'discard' (wird erst beim Ziel ausgeführt).
let ffMissionChoice = null;
let ffOwnPositionMarker = null;
let ffOwnPositionTimer = null;

function toggleSnapMode() {
    snapMode = !snapMode;
    updateSnapButtonUI();
    updateObsTileOverlayButtonUi();
    if (window.vpObsTileOverlayEnabled) renderObsTileOverlay();
    if (snapMode && map) {
        void loadOpenAipStaticNavaids();
        void loadOpenAipStaticReportingPoints();
        void ensureGlobalAirportsForMapClicks();
        fetchOpenAIPData();
    } else {
        cachedNavData = [];
        setOpenAipActiveNavaidSource('none', 0);
        setOpenAipActiveReportingPointSource('none', 0);
    }
}

function updateSnapButtonUI() {
    const btn = document.getElementById('snapBtn');
    const hintBtn = document.getElementById('hintToggleSnapping');
    [btn, hintBtn].forEach((el) => {
        if (!el) return;
        if (snapMode) {
            el.innerText = `🧲 Snapping (${_mapUiOnOff(true)})`;
            el.style.background = '#4da6ff';
            el.style.color = '#fff';
        } else {
            el.innerText = `🧲 Snapping (${_mapUiOnOff(false)})`;
            el.style.background = '#444';
            el.style.color = '#fff';
        }
    });
    updateOpenAipDataModeButtonUi();
}

async function fetchOpenAIPDataLegacy() {
    if (!map || !snapMode) return;

    // 1. Schutz: Nicht laden, wenn man zu weit rausgezoomt ist (verhindert "Box too large" 500er Fehler)
    if (map.getZoom() < 8) {
        cachedNavData = [];
        mergeGlobalAirportSnapEntries(getOpenAipVisibleBounds());
        return;
    }
    const b = map.getBounds();

    // 2. Schutz: Koordinaten auf die reale Weltkarte limitieren (-180 bis 180 / -90 bis 90)
    const w = Math.max(-180, b.getWest());
    const s = Math.max(-90, b.getSouth());
    const e = Math.min(180, b.getEast());
    const n = Math.min(90, b.getNorth());

    const bbox = `${w},${s},${e},${n}`;
    const proxy = 'https://ga-proxy.einherjer.workers.dev';
    try {
        const [navRes, repRes, aptRes] = await Promise.all([
            fetch(`${proxy}/api/navaids?bbox=${bbox}&limit=250&t=${Date.now()}`),
            fetch(`${proxy}/api/reporting-points?bbox=${bbox}&limit=250&t=${Date.now()}`),
            fetch(`${proxy}/api/airports?bbox=${bbox}&limit=250&t=${Date.now()}`)
        ]);
        const navJson = navRes.ok ? await navRes.json() : { items: [] };
        const repJson = repRes.ok ? await repRes.json() : { items: [] };
        const aptJson = aptRes.ok ? await aptRes.json() : { items: [] };
        cachedNavData = [];
        let navArray = navJson.items || [];
        let repArray = repJson.items || [];
        let aptArray = aptJson.items || [];
        if (navRes.ok) {
            let liveNavaidCount = 0;
            navArray.forEach(i => {
                const entry = buildOpenAipNavaidCacheEntry(i, 'live-legacy');
                if (entry) {
                    cachedNavData.push(entry);
                    liveNavaidCount += 1;
                }
            });
            setOpenAipActiveNavaidSource('live-legacy', liveNavaidCount);
        } else {
            const fallbackEntries = getStaticOpenAipNavaidEntries({ west: w, south: s, east: e, north: n });
            cachedNavData.push(...fallbackEntries);
            setOpenAipActiveNavaidSource('static', fallbackEntries.length);
        }
        const reportingPointEntries = repRes.ok
            ? repArray.map(item => buildOpenAipReportingPointCacheEntry(item, 'live-legacy')).filter(Boolean)
            : getStaticOpenAipReportingPointEntries({ west: w, south: s, east: e, north: n });
        cachedNavData.push(...reportingPointEntries);
        setOpenAipActiveReportingPointSource(
            repRes.ok ? 'live-legacy' : 'static',
            reportingPointEntries.length
        );
        aptArray.forEach(i => {
            if (!i.geometry) return;
            let freq = (i.frequencies && i.frequencies.length > 0 && i.frequencies[0].value) ? ` (${i.frequencies[0].value})` : '';
            const airportIcao = String(i.icaoCode || i.icao || i.designator || '').trim().toUpperCase();
            const displayName = airportIcao || i.name;
            cachedNavData.push({
                name: `APT ${displayName}${freq}`,
                lat: i.geometry.coordinates[1],
                lng: i.geometry.coordinates[0],
                type: 'APT',
                airportIcao: airportIcao || String(i.name || '').trim(),
                airportName: String(i.name || displayName || '').trim(),
                sourceId: String(i._id || i.id || '').trim(),
                country: String(i.country || i.countryCode || i.isoCountry || '').trim()
            });
        });
        mergeGlobalAirportSnapEntries({ west: w, south: s, east: e, north: n });
    } catch (e) {
        // Bei einem vollständigen Netzfehler bleiben wenigstens die statischen
        // Navaids des aktuellen Kartenausschnitts für das Snapping verfügbar.
        replaceCachedNavDataWithStaticFallback();
    }
}

async function fetchOpenAIPData() {
    if (isOpenAipRegionMode()) return ensureOpenAipRegionSnapshot();
    return fetchOpenAIPDataLegacy();
}
/* =========================================================
   WETTER MARKER AUF DER KARTE (VFR / IFR)
   ========================================================= */
window.vpShowMapMetar = localStorage.getItem('ga_show_map_metar') !== 'false';
window.vpMapWeatherSource = vpInitialWeatherSource(true);
let wxMapWeatherData = null;
let wxMapMetarRequest = null;
let wxMapMetarRetry = null;
let wxMapWeatherLastKey = '';
let wxMapWeatherLastFetchAt = 0;
const WX_MAP_METAR_CACHE_TTL_MS = 10 * 60 * 1000;
const WX_MAP_METAR_RETRY_MS = 45 * 1000;

function resetMapMetarRequests() {
    wxMapMetarRequest?.controller.abort();
    wxMapMetarRequest = null;
    if (wxMapMetarRetry) clearTimeout(wxMapMetarRetry.timer);
    wxMapMetarRetry = null;
}

// All stations in the map view (option "metarAll"), from the own METAR store with the usual fallback.
// Not at wide zoom levels: there the map would only show a carpet of labels.
const WX_ALL_METAR_MIN_ZOOM = 7;
const WX_ALL_METAR_TTL_MS = 5 * 60 * 1000;
const WX_ALL_METAR_FAIL_MS = 60 * 1000;
const WX_ALL_METAR_MAX = 300;
// Below this zoom the station markers are compact (identifier in the category frame, on the airfield, no
// dodging) and a marker that would cover another one is left out; route stations come first.
const WX_MARKER_DETAIL_ZOOM = 9;
const wxAllMetar = { key: '', rows: null, at: 0, request: null, failKey: '', failAt: 0, renderedKey: '', moveTimer: null };

function wxAllMetarViewKey() {
    if (!map || window.mapHints?.metarAll !== true || getMapWeatherSource() !== 'metar') return '';
    if (!isMapWeatherMasterEnabled() || !window.vpShowMapMetar || map.getZoom() < WX_ALL_METAR_MIN_ZOOM) return '';
    const b = map.getBounds();
    const down = v => Math.floor(v * 2) / 2 - 0.5;
    const up = v => Math.ceil(v * 2) / 2 + 0.5;
    const box = [Math.max(-90, down(b.getSouth())), Math.max(-180, down(b.getWest())),
        Math.min(90, up(b.getNorth())), Math.min(180, up(b.getEast()))];
    return box.map(v => v.toFixed(1)).join(',');
}

async function wxLoadAllMetarRows(key) {
    if (typeof _fetchMetarArrayViaVariants !== 'function' || wxAllMetar.request?.key === key) return;
    if (window.gaShouldPauseNetwork?.('map-weather')) return;
    const request = { key };
    wxAllMetar.request = request;
    let rows = null;
    try {
        rows = await _fetchMetarArrayViaVariants(`https://aviationweather.gov/api/data/metar?format=json&bbox=${key}`, { timeoutMs: 4000 });
    } catch (_) {}
    if (wxAllMetar.request !== request) return;
    wxAllMetar.request = null;
    if (!Array.isArray(rows)) {
        wxAllMetar.failKey = key;
        wxAllMetar.failAt = Date.now();
        return;
    }
    Object.assign(wxAllMetar, { key, rows, at: Date.now(), failKey: '' });
    if (wxAllMetarViewKey() === key && typeof renderWeatherMarkers === 'function') renderWeatherMarkers(false);
}

function wxAllMetarRowsForView() {
    const key = wxAllMetarViewKey();
    wxAllMetar.renderedKey = key;
    if (!key) return [];
    const now = Date.now();
    const fresh = key === wxAllMetar.key && now - wxAllMetar.at < WX_ALL_METAR_TTL_MS;
    const failedRecently = key === wxAllMetar.failKey && now - wxAllMetar.failAt < WX_ALL_METAR_FAIL_MS;
    if (!fresh && !failedRecently) void wxLoadAllMetarRows(key);
    // Older rows of a neighbouring view stay until the new box arrives.
    if (!Array.isArray(wxAllMetar.rows)) return [];
    const view = map.getBounds().pad(0.1);
    return wxAllMetar.rows
        .filter(row => Number.isFinite(Number(row?.lat)) && Number.isFinite(Number(row?.lon)) && view.contains([Number(row.lat), Number(row.lon)]))
        .slice(0, WX_ALL_METAR_MAX);
}

function wxZoneFromMetarRow(row) {
    const raw = String(row.rawOb || '');
    const clouds = [];
    const cloudRegex = /\b(FEW|SCT|BKN|OVC|VV)(\d{3})/g;
    let match;
    while ((match = cloudRegex.exec(raw)) !== null) clouds.push({ type: match[1], baseAgl: parseInt(match[2], 10) * 100 });
    return {
        icao: row.icaoId, stnLat: Number(row.lat), stnLon: Number(row.lon), fltCat: row.fltCat || '',
        wdir: row.wdir, wspd: row.wspd, clouds, raw, wxSource: 'metar'
    };
}

function wxBindAllMetarMove() {
    if (!map || map._wxAllMetarBound) return;
    map._wxAllMetarBound = true;
    map.on('moveend', () => {
        clearTimeout(wxAllMetar.moveTimer);
        wxAllMetar.moveTimer = setTimeout(() => {
            if (wxAllMetarViewKey() === wxAllMetar.renderedKey && map.getZoom() === wxAllMetar.renderedZoom) return;
            // An open station popup pans the map; rebuilding the markers would close it.
            if (wxMapMarkers.some(marker => marker.isPopupOpen?.())) return;
            if (typeof renderWeatherMarkers === 'function') renderWeatherMarkers(false);
        }, 350);
    });
}

window.toggleMapMetars = function() {
    const next = !window.vpShowMapMetar;
    window.vpShowMapMetar = next;
    window.mapHints.weather = next;
    localStorage.setItem('ga_show_map_metar', window.vpShowMapMetar);
    saveMapHintSetting('weather');
    const btn = document.getElementById('mapMetarBtn');
    if (btn) {
        btn.innerText = `🌤️ METARs (${_mapUiOnOff(!!window.vpShowMapMetar)})`;
        btn.style.background = window.vpShowMapMetar ? '#4da6ff' : '#444';
        btn.style.color = window.vpShowMapMetar ? '#111' : '#fff';
    }
    applyMapHintEffects('weather');
    refreshMapHintMenuUi();
    // API triggern falls Wetter gebraucht wird.
    if (window.vpShowMapMetar && typeof window._lastVpRouteKey !== 'undefined') {
        if (typeof triggerVerticalProfileUpdate === 'function') triggerVerticalProfileUpdate();
    }
};

document.addEventListener('DOMContentLoaded', () => {
    loadMapHintSettings();
    loadTerrainAvoidSettings();
    updateRouteLegLabelModeButton();
    vpEnsureVfrAutoTimer();
    vpVfrIndexState.selectedCountry = vpNormalizeVfrCountrySelection(localStorage.getItem('ga_vfr_index_country') || 'auto');
    vpVfrIndexState.vfrModel = vpNormalizeVfrModel(localStorage.getItem('ga_vfr_index_model') || 'robust_sector');
    vpVfrIndexState.ampelWindowMode = vpNormalizeVfrAmpelWindowMode(localStorage.getItem('ga_vfr_ampel_window_mode') || VP_VFR_AMPEL_MODE_DEFAULT);
    // Bestehenden Wetter-Status übernehmen, falls vorhanden
    window.vpShowMapMetar = window.mapHints.weather !== false;
    // Traffic-Status übernehmen
    window.vpTrafficMapVisible = window.mapHints.traffic !== false;
    refreshMapHintMenuUi();
    applyMapHintEffects('weather');
    applyMapHintEffects('windBarbs');
    applyMapHintEffects('cloudFields');
    applyMapHintEffects('vfrIndex');
    applyMapHintEffects('terrainAvoid');
    applyMapHintEffects('traffic');
    applyMapHintEffects('autoZoom');
    applyMapHintEffects('routeProgress');
    applyMapHintEffects('compass');
    applyMapHintEffects('lowFps');
    vpUpdateVfrUi();


});

let wxMapMarkers = [];
let wxWindBarbMarkers = [];
let wxCloudFieldMarkers = [];
let wxDodgingRafQueued = false;
let wxDodgingTimer = null;
let wxDodgingLastRun = 0;

function scheduleWeatherMarkerDodging(force = false) {
    if (!map || typeof window.updateWeatherMarkerDodging !== 'function') return;
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const minGapMs = force ? 0 : 90;

    const queueRaf = () => {
        if (wxDodgingRafQueued) return;
        wxDodgingRafQueued = true;
        requestAnimationFrame(() => {
            wxDodgingRafQueued = false;
            wxDodgingLastRun = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
            if (typeof window.updateWeatherMarkerDodging === 'function') window.updateWeatherMarkerDodging();
        });
    };

    if ((now - wxDodgingLastRun) >= minGapMs) {
        queueRaf();
        return;
    }
    if (wxDodgingTimer) return;
    const waitMs = Math.max(10, minGapMs - (now - wxDodgingLastRun));
    wxDodgingTimer = setTimeout(() => {
        wxDodgingTimer = null;
        queueRaf();
    }, waitMs);
}

let wxOverlayFetchController = null;
let wxOverlayFetchTimer = null;
let wxOverlayLastKey = '';
let wxOverlayLastFetchAt = 0;
const WX_OVERLAY_MIN_INTERVAL_MS = 12 * 1000;
const WX_OVERLAY_MIN_INTERVAL_FORCE_MS = 3 * 1000;

window.resetMapWeatherVisualsForSourceSwitch = function() {
    resetMapMetarRequests();
    try {
        if (wxOverlayFetchTimer) {
            clearTimeout(wxOverlayFetchTimer);
            wxOverlayFetchTimer = null;
        }
        if (wxOverlayFetchController) {
            wxOverlayFetchController.abort();
            wxOverlayFetchController = null;
        }
    } catch (_) {}
    wxOverlayLastKey = '';
    wxOverlayLastFetchAt = 0;
    wxMapWeatherLastKey = '';
    clearMapOpenMeteoOverlays();
    if (Array.isArray(wxMapMarkers)) {
        wxMapMarkers.forEach(m => { try { map && map.removeLayer(m); } catch (_) {} });
        wxMapMarkers = [];
    }
};

function clearMapOpenMeteoOverlays() {
    if (!map) return;
    wxWindBarbMarkers.forEach(m => map.removeLayer(m));
    wxCloudFieldMarkers.forEach(m => map.removeLayer(m));
    wxWindBarbMarkers = [];
    wxCloudFieldMarkers = [];
}
















function buildMapWeatherRouteKey() {
    if (typeof routeWaypoints === 'undefined' || !Array.isArray(routeWaypoints) || routeWaypoints.length < 2) return '';
    const src = getMapWeatherSource();
    const routeKey = (typeof vpBuildElevationRouteKey === 'function')
        ? vpBuildElevationRouteKey(routeWaypoints, 5)
        : routeWaypoints.map(p => `${Number(p.lat || 0).toFixed(3)},${Number((p.lng ?? p.lon) || 0).toFixed(3)}`).join('|');
    return `${src}:${routeKey}`;
}

async function ensureMapWeatherData(forceFetch = false) {
    if (getMapWeatherSource() !== 'metar') return null;
    if (!window.vpShowMapMetar || window.mapHints.weather === false) return null;
    if (typeof routeWaypoints === 'undefined' || !Array.isArray(routeWaypoints) || routeWaypoints.length < 2) return null;
    if (typeof fetchRouteWeatherMetar !== 'function') return null;

    const key = buildMapWeatherRouteKey();
    const hasFreshMapData = () => key === wxMapWeatherLastKey && wxMapWeatherData?.length
        && (Date.now() - wxMapWeatherLastFetchAt) < WX_MAP_METAR_CACHE_TTL_MS;
    if (!forceFetch && hasFreshMapData()) {
        return wxMapWeatherData;
    }
    if (wxMapMetarRequest?.key === key || wxMapMetarRetry?.key === key) return wxMapWeatherData;
    if (window.gaShouldPauseNetwork?.('map-weather')) {
        window.gaRunWhenAwake?.('map-weather', () => window.scheduleMapWeatherOverlayUpdate(false));
        return wxMapWeatherData;
    }

    resetMapMetarRequests();
    const request = { key, controller: new AbortController() };
    wxMapMetarRequest = request;
    const { signal } = request.controller;
    let next = null;
    try {
        // The map needs route coordinates, not terrain or the profile's source/fallback state.
        const points = routeWaypoints.map(p => ({ lat: p.lat, lon: p.lng ?? p.lon }));
        const { samplePts } = vpBuildInterpolatedRoutePoints(points);
        const cacheKey = vpBuildMetarRouteCacheKey(routeWaypoints, samplePts);
        const cached = vpGetMetarRouteCache(cacheKey);
        next = await (cached ?? fetchRouteWeatherMetar(routeWaypoints, samplePts, signal, { fastFail: true }));
        if (!cached && !signal.aborted) vpSetMetarRouteCache(cacheKey, next);
    } catch (e) {
        if (!e || e.name !== 'AbortError') console.warn('[MapWX] METAR Kartenwetter fehlgeschlagen:', e);
    } finally {
        if (wxMapMetarRequest === request) wxMapMetarRequest = null;
    }
    if (signal.aborted || key !== buildMapWeatherRouteKey()) return wxMapWeatherData;

    if (Array.isArray(next) && next.length > 0) {
        wxMapWeatherLastKey = key;
        wxMapWeatherData = next;
        wxMapWeatherLastFetchAt = Date.now();
    } else {
        if (!hasFreshMapData()) wxMapWeatherData = null;
        const timer = setTimeout(() => {
            wxMapMetarRetry = null;
            if (document.getElementById('mapTableOverlay')?.classList.contains('active')) {
                window.scheduleMapWeatherOverlayUpdate(true);
            }
        }, WX_MAP_METAR_RETRY_MS);
        wxMapMetarRetry = { key, timer };
    }
    if (typeof renderWeatherMarkers === 'function') renderWeatherMarkers(false);
    return wxMapWeatherData;
}

window.scheduleMapWeatherOverlayUpdate = function(forceFetch = false) {
    if (typeof window.gaShouldPauseNetwork === 'function' && window.gaShouldPauseNetwork('map-weather')) {
        window.gaRunWhenAwake?.('map-weather', () => window.scheduleMapWeatherOverlayUpdate(true));
        return;
    }
    if (wxOverlayFetchTimer) clearTimeout(wxOverlayFetchTimer);
    wxOverlayFetchTimer = setTimeout(() => {
        if (typeof window.gaShouldPauseNetwork === 'function' && window.gaShouldPauseNetwork('map-weather')) {
            window.gaRunWhenAwake?.('map-weather', () => window.scheduleMapWeatherOverlayUpdate(true));
            return;
        }
        if (typeof renderWeatherMarkers === 'function') renderWeatherMarkers(forceFetch);
        if (typeof window.renderMapWeatherOverlays === 'function') window.renderMapWeatherOverlays(forceFetch);
    }, forceFetch ? 180 : 900);
};

window.renderMapWeatherOverlays = async function(forceFetch = false) {
    if (!map) return;
    if (typeof window.gaShouldPauseNetwork === 'function' && window.gaShouldPauseNetwork('map-weather')) {
        window.gaRunWhenAwake?.('map-weather', () => window.renderMapWeatherOverlays(true));
        return;
    }
    const source = getMapWeatherSource();
    if (source === 'metar') {
        clearMapOpenMeteoOverlays();
        return;
    }
    if (window.mapHints.weather === false) {
        clearMapOpenMeteoOverlays();
        return;
    }
    const showWind = window.mapHints.windBarbs !== false;
    const showCloud = window.mapHints.cloudFields !== false;
    if (!showWind && !showCloud) {
        clearMapOpenMeteoOverlays();
        return;
    }
    if (source === 'openmeteo' && typeof window.vpIsOpenMeteoCoolingDown === 'function' && window.vpIsOpenMeteoCoolingDown()) return;

    const grid = getMapWeatherGridPoints(8, 6);
    const points = grid.points;
    if (!points.length) {
        clearMapOpenMeteoOverlays();
        return;
    }
    const gridKey = `${source}:${grid.key}|${showWind ? 1 : 0}|${showCloud ? 1 : 0}`;
    if (!forceFetch && gridKey === wxOverlayLastKey) return;
    const now = Date.now();
    const minInterval = forceFetch ? WX_OVERLAY_MIN_INTERVAL_FORCE_MS : WX_OVERLAY_MIN_INTERVAL_MS;
    if (!forceFetch && (now - wxOverlayLastFetchAt) < minInterval) return;
    if (forceFetch && (now - wxOverlayLastFetchAt) < WX_OVERLAY_MIN_INTERVAL_FORCE_MS) return;
    wxOverlayLastKey = gridKey;

    if (wxOverlayFetchController) wxOverlayFetchController.abort();
    wxOverlayFetchController = new AbortController();
    const signal = wxOverlayFetchController.signal;

    try {
        if (window.vpWeatherDebug) window.vpWeatherDebug.mapOverlayFetches += 1;
        const { source: activeSource, samples } = await vpFetchWeatherModelPoints(source, points,
            { signal, includePressure: false, maxConcurrency: 4 }, true);
        if (signal.aborted) return;
        if (!isMapWeatherMasterEnabled() || getMapWeatherSource() !== source) {
            clearMapOpenMeteoOverlays();
            return;
        }
        wxOverlayLastFetchAt = Date.now();
        if (source === 'dwd') {
            updateMapWeatherSourceBtn();
            const first = samples.find(sample => sample && Number.isFinite(sample.contourValidAt));
            const button = document.getElementById('btnToggleMapWeatherSource');
            if (button && activeSource === 'openmeteo') {
                button.title += ' ' + _mapUiText('map.weatherSource.dwdFallback', 'DWD ICON-EU nicht verfügbar · Open-Meteo aktiv');
            } else if (button && first) button.title += ' ' + vpModelForecastTime(first);
        }

        clearMapOpenMeteoOverlays();
        const z = map.getZoom ? map.getZoom() : 8;
        const cloudIconSize = Math.max(37, Math.min(56, Math.round((50 + (z - 6) * 2.4) * 0.8)));

        samples.forEach((sample, idx) => {
            if (!sample || !Number.isFinite(sample.lat) || !Number.isFinite(sample.lon)) return;
            const lat = sample.lat, lon = sample.lon;

            if (showCloud && (activeSource !== 'dwd' || [sample.cloudLowPct, sample.cloudMidPct, sample.cloudHighPct].every(Number.isFinite))) {
                const low = Number(sample.cloudLowPct || 0);
                const mid = Number(sample.cloudMidPct || 0);
                const high = Number(sample.cloudHighPct || 0);
                const cloudMarker = createCloudFieldMarker(lat, lon, low, mid, high, cloudIconSize);
                if (cloudMarker) wxCloudFieldMarkers.push(cloudMarker.addTo(map));
            }

            if (showWind) {
                const dir = activeSource === 'dwd' ? sample.wdir : Number(sample.wdir);
                const spd = activeSource === 'dwd' ? sample.wspd : Number(sample.wspd);
                if (Number.isFinite(dir) && Number.isFinite(spd)) {
                    const icon = buildWindBarbIcon(dir, spd);
                    const m = L.marker([lat, lon], { icon, interactive: false, keyboard: false, opacity: 1 }).addTo(map);
                    wxWindBarbMarkers.push(m);
                }
            }
        });
    } catch (e) {
        if (signal.aborted || (e && e.name === 'AbortError')) return;
        if (source === 'dwd') {
            wxOverlayLastKey = '';
            wxOverlayLastFetchAt = Date.now();
            const button = document.getElementById('btnToggleMapWeatherSource');
            if (button) button.title = _mapUiText('map.weatherSource.dwdUnavailable', 'DWD ICON-EU derzeit nicht verfügbar');
            console.warn('[MapWX] DWD ICON-EU:', e);
            return;
        }
        console.warn('[MapWX] Open-Meteo Overlay Fehler:', e);
        if (window.vpWeatherDebug && typeof window.vpWeatherDebugSetError === 'function') {
            window.vpWeatherDebugSetError(e, 'map overlay');
        } else if (window.vpWeatherDebug) {
            window.vpWeatherDebug.openMeteoErrors = (window.vpWeatherDebug.openMeteoErrors || 0) + 1;
            window.vpWeatherDebug.lastErrorAt = Date.now();
            window.vpWeatherDebug.lastErrorMsg = `map overlay: ${e && (e.message || String(e))}`;
        }
        clearMapOpenMeteoOverlays();
    }
};

    window.updateWeatherMarkerDodging = function() {
        if (!map || typeof wxMapMarkers === 'undefined' || wxMapMarkers.length === 0) return;

        // FIX: Verhindere NaN, wenn die Karte versteckt ist (Leaflet liefert dann 0,0 für alles)
        const mapTable = document.getElementById('mapTableOverlay');
        if (!mapTable || !mapTable.classList.contains('active')) {
            wxMapMarkers.forEach(marker => {
                const wrap = marker._icon ? marker._icon.querySelector('.wx-marker-wrap') : null;
                if (wrap) wrap.style.transform = `translate(0px, 0px)`;
            });
            return;
        }

        // Echtzeit-Koordinaten direkt aus der sichtbaren roten Linie holen
        let pts = [];
    if (typeof polyline !== 'undefined' && polyline) {
        const routeLatLngs = polyline.getLatLngs();
        const flatLatLngs = Array.isArray(routeLatLngs?.[0])
            ? routeLatLngs.flat()
            : routeLatLngs;
        pts = flatLatLngs.map(ll => map.latLngToLayerPoint(ll));
    } else if (typeof routeWaypoints !== 'undefined' && routeWaypoints && routeWaypoints.length >= 2) {
        pts = routeWaypoints.map(wp => map.latLngToLayerPoint([wp.lat, wp.lng || wp.lon]));
    } else return;

    wxMapMarkers.forEach(marker => {
        const wrap = marker._icon ? marker._icon.querySelector('.wx-marker-wrap') : null;
        if (!wrap) return;

        const mPx = map.latLngToLayerPoint(marker.getLatLng());
        let minDist = Infinity;
        let pushVec = { x: 0, y: 0 };

        // Abstand zu den Liniensegmenten
        for (let i = 0; i < pts.length - 1; i++) {
            const p1 = pts[i], p2 = pts[i+1];
            const l2 = Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2);
            let t = 0;
            if (l2 > 0) t = Math.max(0, Math.min(1, ((mPx.x - p1.x) * (p2.x - p1.x) + (mPx.y - p1.y) * (p2.y - p1.y)) / l2));
            const projX = p1.x + t * (p2.x - p1.x);
            const projY = p1.y + t * (p2.y - p1.y);

            const dist = Math.sqrt(Math.pow(mPx.x - projX, 2) + Math.pow(mPx.y - projY, 2));
            if (dist < minDist) {
                minDist = dist;
                if (dist > 0) pushVec = { x: (mPx.x - projX) / dist, y: (mPx.y - projY) / dist };
                else pushVec = { x: 1, y: 1 };
            }
        }

        // Abstand zu den Wegpunkten selbst prüfen
        pts.forEach(p => {
            const dist = Math.sqrt(Math.pow(mPx.x - p.x, 2) + Math.pow(mPx.y - p.y, 2));
            if (dist < minDist) {
                minDist = dist;
                if (dist > 0) pushVec = { x: (mPx.x - p.x) / dist, y: (mPx.y - p.y) / dist };
                else pushVec = { x: 1, y: 1 };
            }
        });

        const THRESHOLD = 45;
        if (minDist < THRESHOLD) {
            const force = THRESHOLD - minDist + 15;
            wrap.style.transition = 'transform 0.1s linear';
            wrap.style.transform = `translate(${pushVec.x * force}px, ${pushVec.y * force}px)`;
        } else {
            wrap.style.transition = 'transform 0.2s ease-out';
            wrap.style.transform = `translate(0px, 0px)`;
        }
    });
};

window.renderWeatherMarkers = function(forceFetch = false) {
    if (!map) return;
    // A station with an open popup stays as it is: rebuilding it would close the popup (reloads, panning).
    const weatherWanted = getMapWeatherSource() === 'metar' && window.vpShowMapMetar && window.mapHints?.weather !== false;
    const keptMarker = weatherWanted ? wxMapMarkers.find(m => m.isPopupOpen?.()) : null;
    wxMapMarkers.forEach(m => { if (m !== keptMarker) map.removeLayer(m); });
    wxMapMarkers = keptMarker ? [keptMarker] : [];

    const mapWeatherSource = getMapWeatherSource();
    if (mapWeatherSource !== 'metar') {
        wxAllMetar.renderedKey = '';
        return;
    }

    wxBindAllMetarMove();
    if (!window.vpShowMapMetar) { wxAllMetar.renderedKey = ''; return; }
    if (window.mapHints && window.mapHints.weather === false) { wxAllMetar.renderedKey = ''; return; }
    const routeData = wxMapWeatherLastKey === buildMapWeatherRouteKey() ? wxMapWeatherData : null;
    void ensureMapWeatherData(forceFetch);
    const sourceData = (Array.isArray(routeData) ? routeData : []).concat(wxAllMetarRowsForView().map(wxZoneFromMetarRow));
    if (!sourceData.length) return;
    const cloudsToggleEnabled = (typeof localStorage !== 'undefined')
        ? (localStorage.getItem('ga_show_clouds') !== 'false')
        : true;
    const cloudDiscEnabled = (window.mapHints && window.mapHints.cloudFields !== false) && cloudsToggleEnabled;

    let seenIcao = new Set();
    const zoom = map.getZoom();
    wxAllMetar.renderedZoom = zoom;
    const compact = zoom < WX_MARKER_DETAIL_ZOOM;
    const placedBoxes = [];
    const coversPlaced = (px, w, h) => {
        const box = { x0: px.x - w / 2, x1: px.x + w / 2, y0: px.y - h / 2, y1: px.y + h / 2 };
        if (placedBoxes.some(b => box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0)) return true;
        placedBoxes.push(box);
        return false;
    };
    if (keptMarker) {
        seenIcao.add(keptMarker._wxIcao);
        const keptEl = keptMarker._icon?.firstElementChild;
        coversPlaced(map.latLngToLayerPoint(keptMarker.getLatLng()), keptEl?.offsetWidth || 50, keptEl?.offsetHeight || 20);
    }

    sourceData.forEach((zone, markerIndex) => {
        if (/^OM\d+$/i.test(String(zone && zone.icao || ''))) return;
        const zLat = Number(zone && zone.stnLat);
        const zLon = Number(zone && zone.stnLon);
        if (!zone.icao || !Number.isFinite(zLat) || !Number.isFinite(zLon) || seenIcao.has(zone.icao)) return;
        seenIcao.add(zone.icao);

        let catColor = "#fff";
        let catText = zone.fltCat || "VFR";
        if (catText === "VFR") catColor = "#33ff33";
        else if (catText === "MVFR") catColor = "#4da6ff";
        else if (catText === "IFR") catColor = "#ff4444";
        else if (catText === "LIFR") catColor = "#ff33ff";

        const stnPos = L.latLng(zLat, zLon);
        let icon;
        if (compact) {
            const w = String(zone.icao).length * 7 + 12;
            if (coversPlaced(map.latLngToLayerPoint(stnPos), w + 4, 20)) return;
            icon = L.divIcon({
                className: 'custom-pin',
                html: `<div class="wx-marker-compact" title="${zone.icao} ${catText}" style="box-sizing:border-box; width:${w}px; height:16px; line-height:12px; text-align:center; background:rgba(10,10,10,0.85); border:2px solid ${catColor}; border-radius:3px; color:#fff; font-family:monospace; font-size:10px; font-weight:bold; box-shadow:0 1px 3px rgba(0,0,0,0.6);">${zone.icao}</div>`,
                iconSize: [w, 16],
                iconAnchor: [w / 2, 8]
            });
        }

        if (!icon) {
        let windHtml = '';
        let wdir = zone.wdir;
        let wspd = zone.wspd || 0;

        if (window.isMapHintEnabled('windBarbs') && wdir && wdir !== 'VRB' && wspd > 0) {
            let rotDir = (parseInt(wdir) + 180) % 360;
            windHtml = `
            <div style="margin-top: 4px; background: rgba(10,10,10,0.85); border: 1px solid #4da6ff; border-radius: 4px; padding: 2px 6px; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 4px rgba(0,0,0,0.5);">
                <svg width="12" height="12" viewBox="0 0 24 24" style="transform: rotate(${rotDir}deg); margin-right: 4px; overflow: visible;">
                    <path d="M12 2L12 22M12 2L5 9M12 2L19 9" stroke="#4da6ff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                <span style="color:#4da6ff; font-family:monospace; font-size:11px; font-weight:bold;">${wspd}kt</span>
            </div>`;
        }

        const coverageByType = { FEW: 25, SCT: 50, BKN: 80, OVC: 100, VV: 100 };
        let lowCloud = 0, midCloud = 0, highCloud = 0;
        if (Array.isArray(zone.clouds) && zone.clouds.length > 0) {
            zone.clouds.forEach((c) => {
                if (!c) return;
                const t = String(c.type || '').toUpperCase();
                const cov = Number(coverageByType[t] || 0);
                const baseAgl = Number(c.baseAgl || 0);
                if (baseAgl > 0 && baseAgl < 3500) lowCloud = Math.max(lowCloud, cov);
                else if (baseAgl > 0 && baseAgl < 10000) midCloud = Math.max(midCloud, cov);
                else highCloud = Math.max(highCloud, cov);
            });
        }
        if (lowCloud === 0 && midCloud === 0 && highCloud === 0) {
            if (catText === 'LIFR') { lowCloud = 95; midCloud = 70; highCloud = 55; }
            else if (catText === 'IFR') { lowCloud = 80; midCloud = 55; highCloud = 40; }
            else if (catText === 'MVFR') { lowCloud = 55; midCloud = 35; highCloud = 25; }
            else { lowCloud = 25; midCloud = 15; highCloud = 10; }
        }
        const lowA = (0.10 + (lowCloud / 100) * 0.42).toFixed(3);
        const midA = (0.10 + (midCloud / 100) * 0.42).toFixed(3);
        const highA = (0.10 + (highCloud / 100) * 0.42).toFixed(3);
        const cloudDiscBg = `linear-gradient(to bottom,
            rgba(124,144,168,${highA}) 0%,
            rgba(124,144,168,${highA}) 33.333%,
            rgba(146,168,192,${midA}) 33.333%,
            rgba(146,168,192,${midA}) 66.666%,
            rgba(172,192,214,${lowA}) 66.666%,
            rgba(172,192,214,${lowA}) 100%
        )`;
        const cloudDiscHtml = cloudDiscEnabled ? `
                    <div style="position:absolute; left:50%; top:50%; width:120%; aspect-ratio:1 / 1; height:auto; transform:translate(-50%,-50%); border-radius:999px; z-index:1; pointer-events:none; overflow:hidden; background:${cloudDiscBg}; box-shadow: 0 0 0 1px rgba(216,229,242,0.52), 0 3px 12px rgba(12,18,26,0.30), inset 0 0 8px rgba(255,255,255,0.22);">
                        <div style="position:absolute; inset:0; border-radius:999px; background: radial-gradient(circle at 35% 32%, rgba(255,255,255,0.25) 0%, rgba(255,255,255,0.10) 38%, rgba(255,255,255,0.00) 72%);"></div>
                    </div>
        ` : '';

        const html = `
            <div class="wx-marker-wrap" style="position:relative; transition: transform 0.2s ease-out; display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: visible;">
                <div style="position: relative; display: inline-flex; align-items: center; justify-content: center;">
                    ${cloudDiscHtml}
                    <div style="background: rgba(10,10,10,0.85); border: 2px solid ${catColor}; border-radius: 4px; padding: 2px 5px; color: ${catColor}; font-family: monospace; font-size: 11px; font-weight: bold; white-space: nowrap; box-shadow: 0 2px 6px rgba(0,0,0,0.6); position:relative; z-index:2;">
                        <span style="color:#fff; margin-right:4px;">${zone.icao}</span> ${catText}
                    </div>
                </div>
                ${windHtml}
            </div>
        `;

        // The offset sits in the icon anchor (pixels), so it does not drift while zooming.
        const angle = (markerIndex % 8) * (Math.PI / 4);
        const offsetX = Math.round(Math.cos(angle) * 14), offsetY = Math.round(Math.sin(angle) * 14) - 10;
        icon = L.divIcon({ className: 'custom-pin', html: html, iconSize: [92, 58], iconAnchor: [46 - offsetX, 21 - offsetY] });
        }
        const marker = L.marker(stnPos, { icon: icon, interactive: !measureMode }).addTo(map);
        marker._wxIcao = zone.icao;

        // Kompaktes Popup-Container
        const popupId = `wxPopup_${zone.icao}`;
        marker.bindPopup(`<div id="${popupId}" style="width: 250px; min-height: 120px; display: flex; align-items: center; justify-content: center; color: #888; font-family: Arial, sans-serif; margin: -5px;">Lade METAR...</div>`, { maxWidth: 300 });

        // Rendert das moderne, kompakte Widget (forceModern=true) beim Klick
        marker.on('popupopen', () => {
            if (measureMode) {
                marker.closePopup();
                return;
            }
            if (typeof loadMetarWidget === 'function') loadMetarWidget(zone.icao, popupId, zLat, zLon, true);
        });
        // A marker kept for its popup may belong to an older view or zoom: bring it up to date afterwards.
        marker.on('popupclose', () => setTimeout(() => {
            if (wxMapMarkers.includes(marker) && typeof renderWeatherMarkers === 'function') renderWeatherMarkers(false);
        }, 0));

        wxMapMarkers.push(marker);
    });

    if (!map._wxDodgingBound) {
        map.on('move zoom moveend zoomend', () => scheduleWeatherMarkerDodging(false));
        map._wxDodgingBound = true;
    }
    setTimeout(() => scheduleWeatherMarkerDodging(true), 50);
};

/* =========================================================
   DIRECT TO MODUS
   ========================================================= */

const ffStartIcon = hitBoxIcon('#00e5ff');
const ffDestIcon = L.divIcon({
    className: 'custom-pin',
    html: `<div class="pin-hitbox"><div class="pin-dot" style="background-color: #00e5ff; border: 2px solid #fff;"></div></div>`,
    iconSize: [34, 34], iconAnchor: [17, 17]
});

function isGpsLive(maxAgeMs = 15000) {
    const pos = window.lastLiveGpsPos;
    if (!pos) return false;
    if (!Number.isFinite(pos.lat) || !Number.isFinite(pos.lon)) return false;

    const ts = Number(pos.t) || 0;
    if (!ts || (Date.now() - ts) > maxAgeMs) return false;

    // Indicator kann zeitweise auf WAIT/WAKE stehen, obwohl wir eine frische Position haben.
    // Nur bei explizitem OFF blockieren wir den GPS-Start.
    const ind = document.getElementById('liveGpsIndicator');
    if (ind && typeof ind.innerHTML === 'string' && ind.innerHTML.includes('OFF')) return false;

    return true;
}

async function toggleFreeflightMode() {
    if (!freeflightMode) {
        // Vorhandene Mission: erst fragen (verwerfen / erhalten), verworfen wird erst beim Ziel.
        const choice = typeof window.gaDirectToAskMissionChoice === 'function'
            ? await window.gaDirectToAskMissionChoice()
            : 'none';
        if (choice === 'cancel' || freeflightMode) return;
        ffMissionChoice = choice;
    }
    freeflightMode = !freeflightMode;
    const btn = document.getElementById('freeflightBtn');
    if (freeflightMode) {
        if (mapDrawState.enabled) toggleMapDrawMode(false);
        btn.innerText = `✈️ Direct To (${_mapUiOnOff(true)})`;
        btn.classList.add('active');
        if (measureMode) toggleMeasureMode();
        document.getElementById('map').style.cursor = 'crosshair';
        // Start wählen: eigene Position (Knopf am Flugzeug), Kartenpunkt oder Suchtreffer.
        ffWaypoints = [];
        ffNeedsStart = true;
        renderFreeflightRoute();
        updateFreeflightOwnPositionButton();
        document.getElementById('mapSearchBtn')?.classList.add('map-search-btn--pick'); setMapButtonHighlight(document.getElementById('mapSearchBtn'), true);
        showMapToast(isGpsLive()
            ? _mapUiPhrase('Start wählen: 📍 am Flugzeug, Punkt auf der Karte oder Suche 🔍')
            : _mapUiPhrase('Start wählen: Punkt auf der Karte oder Suche 🔍'));
        // Missions-Route abdimmen
        if (polyline) polyline.setStyle({ opacity: 0.15 });
        routeMarkers.forEach(m => { if (m.getElement) { const el = m.getElement(); if (el) el.style.opacity = '0.15'; } });
    } else {
        btn.innerText = `✈️ Direct To (${_mapUiOnOff(false)})`;
        btn.classList.remove('active');
        btn.style.background = '#444';
        btn.style.color = '#fff';
        document.getElementById('map').style.cursor = '';
        clearFreeflightRoute();
        ffWaypoints = [];
        ffNeedsStart = false;
        ffMissionChoice = null;
        updateFreeflightOwnPositionButton();
        document.getElementById('mapSearchBtn')?.classList.remove('map-search-btn--pick'); setMapButtonHighlight(document.getElementById('mapSearchBtn'), false);
        // Missions-Route wiederherstellen
        if (polyline) polyline.setStyle({ opacity: 1 });
        routeMarkers.forEach(m => { if (m.getElement) { const el = m.getElement(); if (el) el.style.opacity = '1'; } });
    }
}

// Kleiner Knopf neben dem eigenen Flugzeug: eigene Position als Direct-To-Start.
function updateFreeflightOwnPositionButton() {
    const show = !!(freeflightMode && ffNeedsStart && map && isGpsLive());
    if (!show) {
        if (ffOwnPositionMarker) { try { map.removeLayer(ffOwnPositionMarker); } catch (_) {} ffOwnPositionMarker = null; }
        if (!freeflightMode && ffOwnPositionTimer) { clearInterval(ffOwnPositionTimer); ffOwnPositionTimer = null; }
        if (freeflightMode && ffNeedsStart && !ffOwnPositionTimer) ffOwnPositionTimer = setInterval(updateFreeflightOwnPositionButton, 1000);
        return;
    }
    const gps = window.lastLiveGpsPos;
    if (!ffOwnPositionMarker) {
        const icon = L.divIcon({
            className: 'ff-own-position-btn',
            html: `<button type="button" title="${gaEscapeHtml(_mapUiPhrase('Eigene Position als Start'))}" style="display:flex;align-items:center;gap:4px;white-space:nowrap;padding:4px 8px;border:1px solid #fff;border-radius:14px;background:#00a6d6;color:#fff;font:700 12px Arial,sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.4);">📍 ${gaEscapeHtml(_mapUiPhrase('Start hier'))}</button>`,
            iconSize: [0, 0],
            iconAnchor: [-28, 14]
        });
        ffOwnPositionMarker = L.marker([gps.lat, gps.lon], { icon, zIndexOffset: 10050, keyboard: false, bubblingMouseEvents: false }).addTo(map);
        ffOwnPositionMarker.on('click', event => {
            if (event?.originalEvent) L.DomEvent.stop(event.originalEvent);
            setFreeflightStartFromGps();
        });
    } else {
        ffOwnPositionMarker.setLatLng([gps.lat, gps.lon]);
    }
    if (!ffOwnPositionTimer) ffOwnPositionTimer = setInterval(updateFreeflightOwnPositionButton, 1000);
}

function setFreeflightStartFromGps() {
    if (!freeflightMode || !isGpsLive()) return false;
    const gps = window.lastLiveGpsPos;
    ffWaypoints = [{ lat: gps.lat, lng: gps.lon, name: 'GPS' }];
    ffNeedsStart = false;
    updateFreeflightOwnPositionButton();
    renderFreeflightRoute();
    showMapToast(_mapUiPhrase('Start: eigene Position. Jetzt Ziel wählen: Punkt auf der Karte oder Suche 🔍'));
    return true;
}

function setFreeflightStartPoint(point) {
    ffWaypoints = [point];
    ffNeedsStart = false;
    updateFreeflightOwnPositionButton();
    renderFreeflightRoute();
    showMapToast(_mapUiText('map.toast.startThenDest', 'Start: {name}. Jetzt Ziel wählen: Punkt auf der Karte oder Suche 🔍', { name: point.icao ? point.icao + (point.name && point.name !== point.icao ? ' — ' + point.name : '') : (point.name || 'Start') }));
}

// Suchtreffer der Lupe (map-search.js) als Start oder Ziel, solange Direct To an ist.
window.gaMapSearchPick = function(result) {
    if (!freeflightMode || !result) return false;
    const lat = Number(result.lat), lon = Number(result.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
    const isAirport = result.kind === 'airport' && /^[A-Z0-9]{3,4}$/.test(String(result.code || '').toUpperCase());
    const code = isAirport ? String(result.code).toUpperCase() : '';
    const name = String(result.name || result.code || 'Suchpunkt').trim();
    if (ffNeedsStart) {
        setFreeflightStartPoint(code ? { lat, lng: lon, name: code, icao: code } : { lat, lng: lon, name });
        if (map) map.panTo([lat, lon]);
        return true;
    }
    if (!ffWaypoints.length) return false;
    freeflightDirectTo(code || 'MAP', lat, lon, code ? name : (result.code ? `${result.code} ${name}`.trim() : name));
    return true;
};

function clearFreeflightRoute() {
    if (ffPolyline) { map.removeLayer(ffPolyline); ffPolyline = null; }
    ffMarkers.forEach(m => map.removeLayer(m));
    ffMarkers = [];
    if (ffContextPopup) { map.closePopup(ffContextPopup); ffContextPopup = null; }
}

function isMapContextGestureBlocked(event) {
    return Boolean(
        mapDrawState?.enabled
        || aipChartCalibration?.active
        || isMapUiClickTarget(event)
    );
}

function bindMapContextInteractions() {
    if (!map || map._gaMapContextInteractionsBound) return;
    const container = map.getContainer?.();
    if (!container) return;

    const clearNativeMapSelection = () => {
        const selection = typeof window.getSelection === 'function' ? window.getSelection() : null;
        if (selection?.rangeCount) selection.removeAllRanges();
    };
    const preventNativeMapSelection = (event) => {
        if (event?.cancelable) event.preventDefault();
        clearNativeMapSelection();
    };
    const suppressClickAfterLongPress = (event) => {
        if (Date.now() >= mapContextSuppressClickUntil) return;
        if (event.target?.closest?.('.ga-map-context-popup')) return;
        if (event.cancelable) event.preventDefault();
        event.stopImmediatePropagation();
    };
    const onNativeContextMenu = (event) => {
        preventNativeMapSelection(event);
        if (isMapContextGestureBlocked(event)) return;
        // Leaflet converts client pixels with the container's own scale (page size / body zoom).
        openMapContextInfo(map.mouseEventToLatLng(event), 'contextmenu');
    };
    const cancel = () => clearMapContextPress();
    const onPointerDown = (event) => {
        clearNativeMapSelection();
        if (mapContextPressState && mapContextPressState.pointerId !== event.pointerId) {
            clearMapContextPress();
            return;
        }
        if (event.isPrimary === false || (event.pointerType === 'mouse' && event.button !== 0)) return;
        if (isMapContextGestureBlocked(event)) return;
        const start = { x: event.clientX, y: event.clientY };
        const pointerId = event.pointerId;
        const timer = setTimeout(() => {
            if (!mapContextPressState || mapContextPressState.pointerId !== pointerId) return;
            // Leaflet converts client pixels with the container's own scale (page size / body zoom).
            const latlng = map.mouseEventToLatLng({ clientX: start.x, clientY: start.y });
            clearMapContextPress();
            clearNativeMapSelection();
            openMapContextInfo(latlng, 'longpress');
        }, MAP_CONTEXT_LONG_PRESS_MS);
        mapContextPressState = { pointerId, start, timer };
    };
    const onPointerMove = (event) => {
        const press = mapContextPressState;
        if (!press || press.pointerId !== event.pointerId) return;
        const distance = Math.hypot(event.clientX - press.start.x, event.clientY - press.start.y);
        if (distance > MAP_CONTEXT_MOVE_TOLERANCE_PX || (event.pointerType === 'mouse' && event.buttons === 0)) {
            clearMapContextPress();
        }
    };
    const onPointerEnd = (event) => {
        if (mapContextPressState?.pointerId === event.pointerId) clearMapContextPress();
    };

    container.addEventListener('pointerdown', onPointerDown, { passive: true });
    container.addEventListener('pointermove', onPointerMove, { passive: true });
    container.addEventListener('pointerup', onPointerEnd, { passive: true });
    container.addEventListener('pointercancel', onPointerEnd, { passive: true });
    container.addEventListener('lostpointercapture', onPointerEnd, { passive: true });
    container.addEventListener('touchstart', clearNativeMapSelection, { capture: true, passive: true });
    container.addEventListener('touchend', clearNativeMapSelection, { capture: true, passive: true });
    container.addEventListener('selectstart', preventNativeMapSelection, { capture: true });
    container.addEventListener('contextmenu', onNativeContextMenu, { capture: true });
    container.addEventListener('dragstart', preventNativeMapSelection, { capture: true });
    container.addEventListener('click', suppressClickAfterLongPress, { capture: true });
    document.addEventListener('selectionchange', () => {
        const selection = typeof window.getSelection === 'function' ? window.getSelection() : null;
        if (!selection?.rangeCount) return;
        const anchor = selection.anchorNode?.nodeType === 1
            ? selection.anchorNode
            : selection.anchorNode?.parentElement;
        if (mapContextPressState || (anchor && container.contains(anchor))) {
            selection.removeAllRanges();
        }
    });
    map.on('dragstart zoomstart', cancel);
    map.on('resize', () => {
        const state = mapContextInfoState;
        if (!state || mapContextPopupLayer?._map !== map) return;
        renderMapContextInfoPopup(state);
        state.popupPositioned = false;
        state.popupPositionScheduled = false;
        positionMapContextPopupBesideAnchor(state);
    });
    map.on('contextmenu', (event) => {
        clearMapContextPress();
        clearNativeMapSelection();
        if (isMapContextGestureBlocked(event?.originalEvent)) return;
        if (event?.originalEvent) L.DomEvent.preventDefault(event.originalEvent);
        openMapContextInfo(event.latlng, 'contextmenu');
    });
    map.on('popupclose', window.gaMapContextPopupClosed);
    window.addEventListener('blur', cancel);
    map._gaMapContextInteractionsBound = true;
}

function handleFreeflightMapClick(e) {
    if (isMapUiClickTarget(e.originalEvent)) return;
    if (ffContextPopup) { map.closePopup(ffContextPopup); ffContextPopup = null; }

    if (ffNeedsStart) {
        const apt = findNearestAirport(e.latlng, getAirportTapRadiusPx(34));
        setFreeflightStartPoint(apt
            ? { lat: apt.lat, lng: apt.lon, name: apt.icao, icao: apt.icao }
            : { lat: e.latlng.lat, lng: e.latlng.lng, name: 'Start' });
        return;
    }

    if (ffWaypoints.length === 0) return;

    const apt = findNearestAirport(e.latlng, getAirportTapRadiusPx(34));
    if (apt) {
        freeflightDirectTo(apt.icao, apt.lat, apt.lon, apt.name);
    } else {
        freeflightDirectTo('MAP', e.latlng.lat, e.latlng.lng, 'Kartenpunkt');
    }
}

window.gaAdoptCompanionIdea = function(idea) {
    if (!idea?.from || !idea.to || !map || freeflightMode || ffWaypoints.length ||
        window.missionAuthorityState?.runId || (typeof _readMissionAuthorityState==='function' && _readMissionAuthorityState()?.runId) ||
        window.gaActiveMissionId?.() || window.gaDetourActive?.() || window.lastTrackerMissionAuthority?.activeRun ||
        window.missionRuntimeResumeConflict?.trackerActive || window.simModeActive) return false;
    const {icao,lat,lon}=idea.to;
    return window.freeflightDirectTo(icao,lat,lon,icao,idea);
};

window.freeflightDirectTo = async function(icao, lat, lon, destName = '', idea = null) {
    if (!idea && !ffWaypoints.length) return false;
    if (window.missionComplianceBlockReset?.()) {
        try { alert(_mapUiPhrase('Die laufende Behoerdenkontrolle muss zuerst abgeschlossen werden.')); } catch (_) {}
        return false;
    }
    // Als Start gewählte eigene Position auf den aktuellen Stand bringen.
    if (ffWaypoints[0]?.name === 'GPS' && isGpsLive()) {
        const gps = window.lastLiveGpsPos;
        ffWaypoints[0] = { lat: gps.lat, lng: gps.lon, name: 'GPS' };
    }
    let choice = idea ? 'none' : ffMissionChoice;
    if (!choice && typeof window.gaDirectToAskMissionChoice === 'function') choice = await window.gaDirectToAskMissionChoice();
    if (choice === 'cancel') return false;
    if (choice === 'keep' && (window.gaActiveMissionId?.() || window.gaDetourActive?.())) {
        return freeflightDetourTo(icao, lat, lon, destName);
    }
    if (choice === 'discard' && window.gaDirectToDiscardMission
        && !(await window.gaDirectToDiscardMission('freeflight-direct-to'))) return false;
    if (typeof window.confirmMissionAuthorityReplacement === 'function'
        && !window.confirmMissionAuthorityReplacement('Direct-to', 'freeflight-direct-to')) return false;
    if (ffContextPopup) { map.closePopup(ffContextPopup); ffContextPopup = null; }
    // Freier Kartenpunkt: bewusst länger als eine Flugplatz-Kennung, sonst hält der Flugplan-Export „MAP“ für einen Platz.
    const isMapPoint = icao === 'MAP';
    if (isMapPoint) icao = 'PUNKT';
    const startWp = idea ? {icao:idea.from.icao,lat:idea.from.lat,lng:idea.from.lon} : ffWaypoints[0];
    const startName = startWp.icao || startWp.name || 'Start';

    const isLiveGpsStart = startWp.name === 'GPS';
    const isAirportStart = Boolean(startWp.icao);
    currentSName = isLiveGpsStart ? 'Live GPS Position' : (isAirportStart ? startName : 'Kartenstart');
    currentDName = destName || icao;
    if (typeof currentStartICAO !== 'undefined') {
        currentStartICAO = isAirportStart ? startWp.icao : 'GPS';
    }
    if (typeof currentDestICAO !== 'undefined') currentDestICAO = icao;
    // FF-Route in die Hauptroute uebertragen
    routeWaypoints = [
        {
            lat: startWp.lat,
            lng: startWp.lng,
            lon: startWp.lng,
            name: currentSName,
            icao: currentStartICAO || (isLiveGpsStart ? 'GPS' : undefined)
        },
        {
            lat: lat,
            lng: lon,
            lon: lon,
            name: currentDName,
            icao: currentDestICAO || icao
        }
    ];
    const directNav = calcNav(startWp.lat, startWp.lng, lat, lon);
    currentMissionData = {
        start: currentStartICAO || 'GPS',
        dest: currentDestICAO,
        poiName: null,
        mission: 'Privater Flug',
        dist: directNav.dist,
        ac: typeof selectedAC !== 'undefined' ? selectedAC : 'N/A',
        heading: directNav.brng
    };
    markDirectToFreeflightMissionData(currentMissionData, 'freeflight-direct-to');
    syncDirectToFreeflightRouteState();
    if (typeof populateBriefingUI === 'function') {
        const startData = { lat: startWp.lat, lon: startWp.lng, n: currentSName, icao: currentStartICAO };
        const destData = { lat: lat, lon: lon, n: currentDName, icao: currentDestICAO };
        populateBriefingUI(
            '👤 Privater Flug',
            idea ? idea.briefing : getDirectToPrivateStoryText(),
            'N/A',
            'N/A',
            false,
            routeWaypoints,
            startData,
            destData
        );
    }

    // Freeflight-Modus sauber beenden (ohne Route wiederherzustellen)
    endFreeflightModeSilently();

    // Hauptroute rendern (regulaerer Bearbeitungsmodus)
    if (polyline) polyline.setStyle({ opacity: 1 });
    refreshDirectToRouteLikeDispatch(
        { lat: startWp.lat, lng: startWp.lng },
        { lat, lng: lon },
        currentSName || currentStartICAO,
        currentDName || currentDestICAO,
        'freeflight-direct-to'
    );

    // Lufträume, Landmarks, Hindernisse/Flüsse explizit nachladen.
    const _ffCacheKey = routeWaypoints.map(p =>
        `${(p.lat || 0).toFixed(4)},${((p.lng || p.lon) || 0).toFixed(4)}`).join('|');
    // Cache-Keys zurücksetzen damit ein voller Neu-Fetch stattfindet
    if (window._lastLmRouteKey  !== _ffCacheKey) window._lastLmRouteKey  = null;
    if (window._lastObsRouteKey !== _ffCacheKey) window._lastObsRouteKey = null;

    // Elevation, Frequenz & Pisten für beide Airports via OpenAIP laden
    const startIcao = startWp.icao || null;
    if (startIcao && startIcao !== 'GPS' && typeof fetchAirportFreq === 'function') {
        fetchAirportFreq(startIcao, 'wikiDepFreqText', 'dep');
    }
    if (typeof fetchAirportFreq === 'function') {
        fetchAirportFreq(icao, 'wikiDestFreqText', 'dest');
    }
    if (startIcao && startIcao !== 'GPS' && typeof fetchRunwayDetails === 'function') {
        fetchRunwayDetails(startWp.lat, startWp.lng, 'mDepRwy', startIcao);
    }
    if (typeof fetchRunwayDetails === 'function') {
        fetchRunwayDetails(lat, lon, 'mDestRwy', icao);
    }

    // Karte auf Route einpassen
    fitMapToRouteWaypoints([60, 60]);

    showMapToast('Direct to ' + (isMapPoint ? currentDName : icao));
    window.gaNavigationShareRoute?.();
    if (idea) return true;
};

function endFreeflightModeSilently() {
    clearFreeflightRoute();
    ffWaypoints = [];
    ffNeedsStart = false;
    ffMissionChoice = null;
    freeflightMode = false;
    updateFreeflightOwnPositionButton();
    document.getElementById('mapSearchBtn')?.classList.remove('map-search-btn--pick'); setMapButtonHighlight(document.getElementById('mapSearchBtn'), false);
    const btn = document.getElementById('freeflightBtn');
    if (btn) { btn.innerText = `✈️ Direct To (${_mapUiOnOff(false)})`; btn.classList.remove('active'); btn.style.background = '#444'; btn.style.color = '#fff'; }
    const mapEl = document.getElementById('map');
    if (mapEl) mapEl.style.cursor = '';
}

// Direct-To-Punkte (Start + Ziel) für einen Umweg; Missionsdaten bleiben unberührt.
function buildDetourPoints(startWp, dest) {
    const isGps = startWp.name === 'GPS';
    return [
        { lat: Number(startWp.lat), lng: Number(startWp.lng ?? startWp.lon), lon: Number(startWp.lng ?? startWp.lon),
            name: isGps ? 'Live GPS Position' : (startWp.icao || startWp.name || 'Start'),
            icao: isGps ? 'GPS' : (startWp.icao || undefined) },
        { lat: Number(dest.lat), lng: Number(dest.lon), lon: Number(dest.lon),
            name: dest.name || dest.icao || 'Ziel', icao: dest.icao && dest.icao !== 'MAP' ? dest.icao : undefined }
    ];
}

async function startDetour(points, label) {
    if (window.gaNavigationDetourAvailable?.()) {
        // Tracker-Run: der Tracker führt den Umweg, EFB und Sim-GPS folgen ihm.
        const nav = await window.gaNavigationDetourSet(points, {
            departureIcao: points[0].icao || '', destinationIcao: points[points.length - 1].icao || ''
        });
        if (!nav) return false;
        window.gaNavigationReceive?.(nav);
    } else if (!enterMapDetour(points, { source: 'local' })) {
        return false;
    }
    const efbNote = mapDetourState()?.source === 'local' && window.gaTrackerExecutionHandlesMission?.()
        ? ' ' + _mapUiPhrase('(EFB und Sim-GPS zeigen weiter die Missionsroute)') : '';
    showMapToast(_mapUiText('map.toast.detourTo', 'Umweg: Direct to {name} – Mission läuft weiter', { name: label }) + efbNote);
    return true;
}

async function freeflightDetourTo(icao, lat, lon, destName = '') {
    if (ffContextPopup) { map.closePopup(ffContextPopup); ffContextPopup = null; }
    const points = buildDetourPoints(ffWaypoints[0], { lat, lon, icao, name: destName || icao });
    endFreeflightModeSilently();
    return startDetour(points, icao && icao !== 'MAP' ? icao : (destName || 'Kartenpunkt'));
}

function renderFreeflightRoute() {
    clearFreeflightRoute();
    if (ffWaypoints.length === 0) return;

    // Marker zeichnen
    ffWaypoints.forEach((wp, i) => {
        const icon = i === 0 ? ffStartIcon : ffDestIcon;
        const marker = L.marker([wp.lat, wp.lng], { icon: icon, interactive: false, zIndexOffset: 900 }).addTo(map);
        if (wp.name) marker.bindTooltip(wp.name, { permanent: true, direction: 'top', offset: [0, -12],
            className: 'ff-tooltip' });
        ffMarkers.push(marker);
    });

    // Polyline zeichnen
    if (ffWaypoints.length >= 2) {
        const coords = ffWaypoints.map(w => [w.lat, w.lng]);
        ffPolyline = L.polyline(coords, {
            color: '#00e5ff', weight: 6, dashArray: '12,8', opacity: 0.9, interactive: false
        }).addTo(map);

        // Nav-Info Tooltip am Mittelpunkt
        const p1 = ffWaypoints[0], p2 = ffWaypoints[1];
        const nav = calcNav(p1.lat, p1.lng, p2.lat, p2.lng);
        const midLat = (p1.lat + p2.lat) / 2, midLng = (p1.lng + p2.lng) / 2;
        const infoTooltip = L.tooltip({ permanent: true, direction: 'center', className: 'ff-nav-tooltip',
            offset: [0, -15] })
            .setLatLng([midLat, midLng])
            .setContent(`<b>${Math.round(nav.brng)}° / ${nav.dist.toFixed(1)} NM</b>`)
            .addTo(map);
        ffMarkers.push(infoTooltip);
    }
}

// Language switch (web): redraw toggle labels and the VFR index panel. Display only.
if (typeof window !== 'undefined' && window.GAI18n && typeof window.GAI18n.onChange === 'function') {
    window.GAI18n.onChange(() => {
        try { updateSnapButtonUI(); } catch (_) {}
        try { updateMapWeatherSourceBtn(); } catch (_) {}
        try { vpPopulateVfrCountrySelect(); vpUpdateVfrUi(); } catch (_) {}
        try {
            const metarBtn = document.getElementById('mapMetarBtn');
            if (metarBtn) metarBtn.innerText = `🌤️ METARs (${_mapUiOnOff(!!window.vpShowMapMetar)})`;
            const ffBtn = document.getElementById('freeflightBtn');
            if (ffBtn) ffBtn.innerText = `✈️ Direct To (${_mapUiOnOff(!!freeflightMode)})`;
        } catch (_) {}
    });
}
