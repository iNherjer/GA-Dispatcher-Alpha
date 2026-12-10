'use strict';

const DEFAULT_CENTER = Object.freeze({ lat: 51.1657, lon: 10.4515, zoom: 6 });
// Match the Kartentisch: the basemap is deliberately subdued while the VFR
// chart remains strong enough for airspace boundaries and labels to lead.
const AERO_BASE_OPACITY = 0.5;
// The dim strength is adjustable in the layer menu (percent of the base maps
// hidden while the aero overlay is on); 50 % equals AERO_BASE_OPACITY.
const BASE_DIM_DEFAULT_PERCENT = 50;
const BASE_DIM_MAX_PERCENT = 90;
const BASE_DIM_STEP_PERCENT = 10;
const MISSION_EMPTY_DEBOUNCE_MS = 3000;
const MISSION_SNAPSHOT_GAP_GRACE_MS = 12000;
const MAP_SNAPSHOT_SCHEMA = 'ga.map-snapshot.v1';
const MAP_SNAPSHOT_VERSION = 1;

const THEMES = Object.freeze([
  Object.freeze({ id: 'classic', label: 'Modern' })
]);

const BASE_LAYERS = Object.freeze([
  Object.freeze({
    id: 'topo',
    label: 'OpenTopo / Text',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    fallbackUrl: 'https://backup.opentopomap.org/{z}/{x}/{y}.png',
    localUrl: '/api/v1/map-tile/topo/{z}/{x}/{y}.png',
    options: Object.freeze({
      attribution: '&copy; OpenStreetMap-Mitwirkende, Kartendarstellung &copy; OpenTopoMap',
      maxNativeZoom: 17,
      maxZoom: 18
    })
  }),
  Object.freeze({
    id: 'esri-topo',
    label: 'Esri Topo (Welt)',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    localUrl: '/api/v1/map-tile/esri-topo/{z}/{x}/{y}.png',
    options: Object.freeze({
      attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, USGS, &copy; OpenStreetMap-Mitwirkende',
      maxNativeZoom: 18,
      maxZoom: 18
    })
  }),
  // OpenStreetMap community servers: only through the tracker (own app
  // identification, disk cache of at least 7 days, no prefetching) as their
  // tile usage policies require; never fetched directly by Coherent.
  // "VFR Vektor (OSM)" of the web app, drawn by the desktop app with WebGL and
  // served as ordinary tiles by the tracker (Coherent has no WebGL). Listed in
  // the layer menu only while the tracker reports the desktop renderer.
  Object.freeze({
    id: 'vfr-vector',
    label: 'VFR Vektor (OSM, über Desktop-App)',
    proxyOnly: true,
    desktopRender: true,
    url: '/api/v1/map-tile/vfr-vector/{z}/{x}/{y}.png',
    localUrl: '/api/v1/map-tile/vfr-vector/{z}/{x}/{y}.png',
    options: Object.freeze({
      attribution: '&copy; OpenStreetMap-Mitwirkende, OpenMapTiles, OpenFreeMap, H&ouml;hen AWS Terrain Tiles',
      minNativeZoom: 3,
      maxNativeZoom: 16,
      maxZoom: 18
    })
  }),
  Object.freeze({
    id: 'osm',
    label: 'OpenStreetMap',
    proxyOnly: true,
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    localUrl: '/api/v1/map-tile/osm/{z}/{x}/{y}.png',
    options: Object.freeze({ attribution: '&copy; OpenStreetMap-Mitwirkende', maxNativeZoom: 19, maxZoom: 18 })
  }),
  Object.freeze({
    id: 'osm-de',
    label: 'OpenStreetMap.de',
    proxyOnly: true,
    url: 'https://tile.openstreetmap.de/{z}/{x}/{y}.png',
    localUrl: '/api/v1/map-tile/osm-de/{z}/{x}/{y}.png',
    options: Object.freeze({ attribution: '&copy; OpenStreetMap-Mitwirkende, Tiles openstreetmap.de', maxNativeZoom: 18, maxZoom: 18 })
  }),
  Object.freeze({
    id: 'osm-swiss',
    label: 'OSM Swiss Style (Europa)',
    proxyOnly: true,
    url: 'https://tile.osm.ch/osm-swiss-style/{z}/{x}/{y}.png',
    localUrl: '/api/v1/map-tile/osm-swiss/{z}/{x}/{y}.png',
    options: Object.freeze({ attribution: '&copy; OpenStreetMap-Mitwirkende, Tiles osm.ch', maxNativeZoom: 18, maxZoom: 18 })
  }),
  Object.freeze({
    id: 'cyclosm',
    label: 'CyclOSM (mit Relief)',
    proxyOnly: true,
    url: 'https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png',
    localUrl: '/api/v1/map-tile/cyclosm/{z}/{x}/{y}.png',
    options: Object.freeze({ attribution: '&copy; OpenStreetMap-Mitwirkende, CyclOSM', maxNativeZoom: 18, maxZoom: 18 })
  }),
  // NASA GIBS (public domain), native up to zoom 8.
  Object.freeze({
    id: 'nasa-bluemarble',
    label: 'NASA Blue Marble',
    url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg',
    localUrl: '/api/v1/map-tile/nasa-bluemarble/{z}/{x}/{y}.png',
    options: Object.freeze({ attribution: 'Imagery &copy; NASA Blue Marble (GIBS)', maxNativeZoom: 8, maxZoom: 18 })
  }),
  Object.freeze({
    id: 'nasa-night',
    label: 'NASA Earth at Night',
    url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png',
    localUrl: '/api/v1/map-tile/nasa-night/{z}/{x}/{y}.png',
    options: Object.freeze({ attribution: 'Imagery &copy; NASA Earth Observatory / VIIRS Black Marble (GIBS)', maxNativeZoom: 8, maxZoom: 18 })
  }),
  Object.freeze({
    id: 'terrain',
    label: 'Terrain',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}',
    localUrl: '/api/v1/map-tile/terrain/{z}/{x}/{y}.png',
    options: Object.freeze({ attribution: 'Tiles &copy; Esri', maxNativeZoom: 13, maxZoom: 18 })
  }),
  Object.freeze({
    id: 'satellite',
    label: 'Satellit',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    localUrl: '/api/v1/map-tile/satellite/{z}/{x}/{y}.png',
    options: Object.freeze({ attribution: 'Tiles &copy; Esri', maxNativeZoom: 18, maxZoom: 18 })
  }),
  Object.freeze({
    id: 'dark',
    label: 'Dunkel',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    localUrl: '/api/v1/map-tile/dark/{z}/{x}/{y}.png',
    options: Object.freeze({ attribution: '&copy; OpenStreetMap-Mitwirkende, &copy; CARTO', maxNativeZoom: 20, maxZoom: 20 })
  }),
  Object.freeze({
    id: 'light',
    label: 'Hell',
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    localUrl: '/api/v1/map-tile/light/{z}/{x}/{y}.png',
    options: Object.freeze({ attribution: '&copy; OpenStreetMap-Mitwirkende, &copy; CARTO', maxNativeZoom: 20, maxZoom: 20 })
  })
]);

// Regional base maps sit above the global base map and below every overlay.
// They can be combined; a higher priority always lies on top (basemap.de is
// transparent outside Germany, swisstopo delivers opaque tiles reaching into
// the neighbouring countries), equal priorities stack by activation order.
const REGIONAL_BASE_LAYERS = Object.freeze([
  Object.freeze({
    id: 'basemap-de',
    label: 'basemap.de (Deutschland)',
    priority: 20,
    url: 'https://sgx.geodatenzentrum.de/wmts_basemapde/tile/1.0.0/de_basemapde_web_raster_farbe/default/GLOBAL_WEBMERCATOR/{z}/{y}/{x}.png',
    localUrl: '/api/v1/map-tile/basemap-de/{z}/{x}/{y}.png',
    options: Object.freeze({
      attribution: '&copy; basemap.de / BKG (CC BY 4.0)',
      maxNativeZoom: 18,
      maxZoom: 18,
      bounds: Object.freeze([[47.2, 5.8], [55.1, 15.1]])
    })
  }),
  Object.freeze({
    id: 'swisstopo',
    label: 'swisstopo Landeskarte (Schweiz)',
    priority: 10,
    url: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg',
    localUrl: '/api/v1/map-tile/swisstopo/{z}/{x}/{y}.png',
    options: Object.freeze({
      attribution: '&copy; swisstopo',
      maxNativeZoom: 18,
      maxZoom: 18,
      bounds: Object.freeze([[45.4, 5.1], [48.3, 11.5]])
    })
  })
]);

const OVERLAY_LAYERS = Object.freeze([
  Object.freeze({
    id: 'aero',
    label: 'VFR-Lufträume / Aero',
    kind: 'tile',
    url: 'https://nwy-tiles-api.prod.newaydata.com/tiles/{z}/{x}/{y}.png?path=latest/aero/latest',
    localUrl: '/api/v1/map-tile/aero/{z}/{x}/{y}.png',
    options: Object.freeze({ attribution: 'AeroData / NewayData', opacity: 0.65, maxNativeZoom: 12, maxZoom: 18 })
  }),
  Object.freeze({
    id: 'dfs',
    label: 'DFS ICAO 1:500k',
    kind: 'tile',
    url: 'https://secais.dfs.de/static-maps/icao500/tiles/{z}/{x}/{y}.png',
    localUrl: '/api/v1/map-tile/dfs/{z}/{x}/{y}.png',
    options: Object.freeze({ attribution: '&copy; DFS Deutsche Flugsicherung', opacity: 1, maxNativeZoom: 11, maxZoom: 18 })
  }),
  Object.freeze({
    id: 'faa',
    label: 'FAA VFR Sectional',
    kind: 'tile',
    url: 'https://tiles.arcgis.com/tiles/ssFJjBXIUyZDrSYZ/arcgis/rest/services/VFR_Sectional/MapServer/tile/{z}/{y}/{x}',
    options: Object.freeze({
      attribution: 'FAA VFR Sectional via ArcGIS',
      opacity: 0.92,
      minZoom: 8,
      minNativeZoom: 8,
      maxNativeZoom: 12,
      maxZoom: 18,
      bounds: Object.freeze([[15, -170], [72, -60]]),
      noWrap: true
    })
  }),
  Object.freeze({
    id: 'dwd',
    label: 'DWD Warnungen',
    kind: 'wms',
    url: 'https://maps.dwd.de/geoproxy_warnungen/service',
    options: Object.freeze({
      attribution: 'Warnungen &copy; Deutscher Wetterdienst',
      layers: 'Warnungen_Gemeinden_vereinigt',
      styles: '',
      format: 'image/png',
      transparent: true,
      version: '1.3.0',
      opacity: 0.62
    })
  })
]);

// Colours of the desktop-rendered "VFR Vektor (OSM)" map, set and stored in
// the EFB itself (defaults equal the web app's VFR vector style). Colours are
// picked from small palettes (no colour input in Coherent), the numbers in
// steps. The encoded form travels as ?s= on the tile URL, so every colour set
// gets its own tiles in the tracker cache.
const VECTOR_STYLE_DEFAULTS = Object.freeze({
  settlement: '#f2cf4a',
  settlementOpacity: 100,
  wood: '#8fc67a',
  woodOpacity: 100,
  water: '#9cc3ee',
  motorway: '#d9472b',
  trunk: '#ee7a3c',
  rail: '#555555',
  hillshade: 100,
  labelSize: 100
});
const VECTOR_STYLE_KEYS = Object.freeze(['settlement', 'settlementOpacity', 'wood', 'woodOpacity', 'water',
  'motorway', 'trunk', 'rail', 'hillshade', 'labelSize']);
const VECTOR_STYLE_PALETTES = Object.freeze({
  settlement: Object.freeze(['#f2cf4a', '#f7e08a', '#e8b23a', '#f4a3a3', '#d6d6d6']),
  wood: Object.freeze(['#8fc67a', '#b5dca5', '#6aa35a', '#c9d9b2']),
  water: Object.freeze(['#9cc3ee', '#7fb1e8', '#b9d6f5', '#5c9bd9']),
  motorway: Object.freeze(['#d9472b', '#c2185b', '#8e44ad', '#f39c12']),
  trunk: Object.freeze(['#ee7a3c', '#f1c40f', '#d35400', '#8a8f94']),
  rail: Object.freeze(['#555555', '#222222', '#8a8a8a', '#8e44ad'])
});
const VECTOR_STYLE_RANGES = Object.freeze({
  settlementOpacity: Object.freeze({ min: 0, max: 150, step: 25 }),
  woodOpacity: Object.freeze({ min: 0, max: 150, step: 25 }),
  hillshade: Object.freeze({ min: 0, max: 200, step: 25 }),
  labelSize: Object.freeze({ min: 60, max: 180, step: 20 })
});

function normalizeVectorStyle(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const result = {};
  VECTOR_STYLE_KEYS.forEach((key) => {
    const fallback = VECTOR_STYLE_DEFAULTS[key];
    const raw = source[key];
    if (typeof fallback === 'string') {
      result[key] = typeof raw === 'string' && /^#[0-9a-f]{6}$/i.test(raw) ? raw.toLowerCase() : fallback;
      return;
    }
    const range = VECTOR_STYLE_RANGES[key];
    const number = finite(raw);
    result[key] = number === null ? fallback : Math.max(range.min, Math.min(range.max, Math.round(number)));
  });
  return result;
}

// '' for the default style, otherwise the values in key order joined by '.'
// (colours without '#'), e.g. f2cf4a.100.8fc67a.100.9cc3ee.d9472b.ee7a3c.555555.100.100
function encodeVectorStyle(value) {
  const style = normalizeVectorStyle(value);
  const isDefault = VECTOR_STYLE_KEYS.every((key) => style[key] === VECTOR_STYLE_DEFAULTS[key]);
  if (isDefault) return '';
  return VECTOR_STYLE_KEYS.map((key) => String(style[key]).replace('#', '')).join('.');
}

const BASE_IDS = new Set(BASE_LAYERS.map((layer) => layer.id));
const OVERLAY_IDS = new Set(OVERLAY_LAYERS.map((layer) => layer.id).concat('openaip'));
const REGIONAL_BASE_IDS = new Set(REGIONAL_BASE_LAYERS.map((layer) => layer.id));
const THEME_IDS = new Set(THEMES.map((theme) => theme.id));

function finite(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function normalizeHeading(value) {
  const heading = finite(value);
  if (heading === null) return 0;
  return ((heading % 360) + 360) % 360;
}

function normalizePreferences(value = {}) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const requestedBase = String(source.baseLayer || '').trim().toLowerCase();
  const requestedOverlays = Array.isArray(source.overlays) ? source.overlays : ['aero'];
  const requestedRegional = Array.isArray(source.regionalBases) ? source.regionalBases : [];
  const dimValue = finite(source.baseDimPercent);
  return {
    baseLayer: BASE_IDS.has(requestedBase) ? requestedBase : 'topo',
    overlays: Array.from(new Set(requestedOverlays
      .map((entry) => String(entry || '').trim().toLowerCase())
      .filter((entry) => OVERLAY_IDS.has(entry)))),
    // Activation order, most recent last.
    regionalBases: Array.from(new Set(requestedRegional
      .map((entry) => String(entry || '').trim().toLowerCase())
      .filter((entry) => REGIONAL_BASE_IDS.has(entry)))),
    baseDimPercent: dimValue === null
      ? BASE_DIM_DEFAULT_PERCENT
      : Math.max(0, Math.min(BASE_DIM_MAX_PERCENT, Math.round(dimValue))),
    // Load tiles through the tracker disk cache first (switchable in the layer menu).
    tileCache: source.tileCache !== false,
    vectorStyle: normalizeVectorStyle(source.vectorStyle),
    follow: source.follow !== false,
    theme: 'classic',
    toolbarCollapsed: source.toolbarCollapsed === true,
    profileVisible: source.profileVisible !== false
  };
}

function normalizeMapPoint(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const lat = finite(source.lat);
  const lon = finite(source.lon);
  if (lat === null || lon === null || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  const result = {
    id: String(source.id || '').slice(0, 80),
    name: String(source.name || '').slice(0, 100),
    lat,
    lon,
    elevationFt: source.elevationFt == null || source.elevationFt === '' ? null : finite(source.elevationFt),
    kind: String(source.kind || '').slice(0, 40),
    required: source.required !== false
  };
  if (typeof source.icao === 'string') result.icao = source.icao.slice(0, 12);
  if (typeof source.rppAirportIcao === 'string') result.rppAirportIcao = source.rppAirportIcao.slice(0, 12);
  ['isPOI', 'isPoiChainEndpoint', 'isPoiChainReturnHome'].forEach(function(key) { if (source[key] === true) result[key] = true; });
  return result;
}

function normalizeTrackerMapSnapshot(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  if (source.schema !== MAP_SNAPSHOT_SCHEMA || Number(source.version) !== MAP_SNAPSHOT_VERSION) return null;
  const rawRoute = source.route && typeof source.route === 'object' ? source.route : {};
  const waypoints = (Array.isArray(rawRoute.waypoints) ? rawRoute.waypoints : [])
    .slice(0, 128)
    .map(normalizeMapPoint)
    .filter(Boolean);
  if (waypoints.length < 2) return null;
  const profileSource = source.profile && typeof source.profile === 'object' ? source.profile : null;
  const profilePoints = (profileSource && Array.isArray(profileSource.points) ? profileSource.points : [])
    .slice(0, 128)
    .map((point) => {
      const item = point && typeof point === 'object' ? point : {};
      return {
        waypointId: String(item.waypointId || '').slice(0, 80),
        name: String(item.name || '').slice(0, 100),
        lat: finite(item.lat),
        lon: finite(item.lon),
        distanceNm: Math.max(0, finite(item.distanceNm) || 0),
        terrainFt: finite(item.terrainFt),
        plannedAltFt: Math.max(0, finite(item.plannedAltFt) || 0)
      };
    });
  const profileObstacles = (profileSource && Array.isArray(profileSource.obstacles) ? profileSource.obstacles : [])
    .slice(0, 64)
    .map((entry) => {
      const item = entry && typeof entry === 'object' ? entry : {};
      return {
        distanceNm: Math.max(0, finite(item.distanceNm) || 0),
        heightFt: Math.max(0, finite(item.heightFt) || 0),
        type: String(item.type || 'obstacle').slice(0, 32)
      };
    });
  const profileAirspaces = (profileSource && Array.isArray(profileSource.airspaces) ? profileSource.airspaces : [])
    .slice(0, 48)
    .map((entry) => {
      const item = entry && typeof entry === 'object' ? entry : {};
      return {
        name: String(item.name || 'Luftraum').slice(0, 80),
        type: String(item.type || '').slice(0, 32),
        startDistanceNm: Math.max(0, finite(item.startDistanceNm) || 0),
        endDistanceNm: Math.max(0, finite(item.endDistanceNm) || 0),
        lowerFt: Math.max(0, finite(item.lowerFt) || 0),
        upperFt: Math.max(0, finite(item.upperFt) || 0),
        lowerAgl: item.lowerAgl === true,
        upperAgl: item.upperAgl === true,
        color: String(item.color || '#4da6ff').slice(0, 16),
        frequencies: (Array.isArray(item.frequencies) ? item.frequencies : []).slice(0, 3).map((value) => String(value || '').slice(0, 20))
      };
    })
    .filter((item) => item.endDistanceNm > item.startDistanceNm);
  const navigationSource = source.navigation && typeof source.navigation === 'object' ? source.navigation : null;
  const geometrySource = source.missionGeometry && typeof source.missionGeometry === 'object' ? source.missionGeometry : {};
  const contextSource = source.context && typeof source.context === 'object' ? source.context : {};
  return {
    schema: MAP_SNAPSHOT_SCHEMA,
    version: MAP_SNAPSHOT_VERSION,
    routeEdit: source.routeEdit || null,
    navigationOnly: source.navigationOnly === true,
    // Direct-To mit erhaltener Mission: Umweg im Vordergrund, Missionsroute nur blass.
    detour: source.detour === true,
    missionRoute: source.detour === true && source.missionRoute && Array.isArray(source.missionRoute.waypoints)
      ? { waypoints: source.missionRoute.waypoints.slice(0, 128).map(normalizeMapPoint).filter(Boolean) }
      : null,
    routeId: String(source.routeId || '').slice(0, 100),
    missionId: String(source.missionId || '').slice(0, 180),
    runId: String(source.runId || '').slice(0, 220),
    revision: Math.max(1, Math.round(finite(source.revision) || 1)),
    route: {
      totalDistanceNm: Math.max(0, finite(rawRoute.totalDistanceNm) || 0),
      waypoints
    },
    navigation: navigationSource ? {
      activeLegIndex: Math.max(0, Math.round(finite(navigationSource.activeLegIndex) || 0)),
      nextWaypointId: String(navigationSource.nextWaypointId || '').slice(0, 80),
      nextWaypointName: String(navigationSource.nextWaypointName || '').slice(0, 100),
      bearingToNextDeg: normalizeHeading(navigationSource.bearingToNextDeg),
      distanceToNextNm: Math.max(0, finite(navigationSource.distanceToNextNm) || 0),
      crossTrackNm: finite(navigationSource.crossTrackNm) || 0,
      routeDistanceNm: Math.max(0, finite(navigationSource.routeDistanceNm) || 0),
      remainingDistanceNm: Math.max(0, finite(navigationSource.remainingDistanceNm) || 0),
      progress: Math.max(0, Math.min(1, finite(navigationSource.progress) || 0))
    } : null,
    profile: profileSource ? {
      mode: String(profileSource.mode || 'planned-only'),
      terrainAvailable: profileSource.terrainAvailable === true,
      totalDistanceNm: Math.max(0, finite(profileSource.totalDistanceNm) || 0),
      cruiseAltitudeFt: Math.max(0, finite(profileSource.cruiseAltitudeFt) || 0),
      obstacles: profileObstacles,
      airspaces: profileAirspaces,
      points: profilePoints
    } : null,
    context: {
      theme: ['classic', 'retro', 'navcom', 'ops1940', 'win95'].includes(contextSource.theme) ? contextSource.theme : null,
      departureIcao: String(contextSource.departureIcao || '').slice(0, 20),
      destinationIcao: String(contextSource.destinationIcao || '').slice(0, 20),
      tasKts: finite(contextSource.tasKts),
      profileCruiseFt: finite(contextSource.profileCruiseFt),
      profileAltMinFt: finite(contextSource.profileAltMinFt),
      profileAltMaxFt: finite(contextSource.profileAltMaxFt),
      profileClimbFpm: finite(contextSource.profileClimbFpm),
      profileDescentFpm: finite(contextSource.profileDescentFpm),
      position: String(contextSource.position || '').slice(0, 60),
      currentPosition: String(contextSource.currentPosition || '').slice(0, 100),
      waypointLabels: (Array.isArray(contextSource.waypointLabels) ? contextSource.waypointLabels : []).slice(0, 128)
        .filter(item => item && Number.isFinite(item.lat) && Number.isFinite(item.lon))
        .map(item => ({ lat: item.lat, lon: item.lon, name: String(item.name || '').slice(0, 100), frequency: String(item.frequency || '').slice(0, 100) })),
      frequency: String(contextSource.frequency || '').slice(0, 40),
      frequencySource: String(contextSource.frequencySource || '').slice(0, 80),
      // Aktuell zustaendige Stelle vom Tracker (v700), fuer die Markierung im Radio-Menue.
      radioCurrent: contextSource.radioCurrent && contextSource.radioCurrent.frequency ? {
        frequency: String(contextSource.radioCurrent.frequency).slice(0, 30), station: String(contextSource.radioCurrent.station || '').slice(0, 60),
        name: String(contextSource.radioCurrent.name || '').slice(0, 80), kind: contextSource.radioCurrent.kind === 'airspace' ? 'airspace' : 'fis',
        approx: contextSource.radioCurrent.approx === true } : null
    },
    missionGeometry: {
      target: normalizeMapPoint(geometrySource.target),
      poiChain: (Array.isArray(geometrySource.poiChain) ? geometrySource.poiChain : [])
        .slice(0, 96)
        .map(normalizeMapPoint)
        .filter(Boolean)
    }
  };
}

function normalizeCalcExpression(expression) {
  return String(expression || '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/,/g, '.')
    .replace(/\s+/g, '');
}

function evaluateCalculatorExpression(rawExpression) {
  const source = normalizeCalcExpression(rawExpression);
  if (!source || source.length > 160) throw new Error('invalid-expression');
  let index = 0;
  const peek = () => source[index] || '';
  const match = (character) => {
    if (source[index] !== character) return false;
    index += 1;
    return true;
  };
  const parseExpression = () => {
    let value = parseTerm();
    while (index < source.length) {
      if (match('+')) value += parseTerm();
      else if (match('-')) value -= parseTerm();
      else break;
    }
    return value;
  };
  const parseTerm = () => {
    let value = parseUnary();
    while (index < source.length) {
      if (match('*')) value *= parseUnary();
      else if (match('/')) {
        const divisor = parseUnary();
        value = divisor === 0 ? NaN : value / divisor;
      } else break;
    }
    return value;
  };
  const parseUnary = () => {
    if (match('+')) return parseUnary();
    if (match('-')) return -parseUnary();
    return parsePostfix();
  };
  const parsePostfix = () => {
    let value = parsePrimary();
    while (match('%')) value /= 100;
    return value;
  };
  const parsePrimary = () => {
    const character = peek();
    if (match('(')) {
      const value = parseExpression();
      if (!match(')')) throw new Error('missing-parenthesis');
      return value;
    }
    if (/\d|\./.test(character)) {
      const start = index;
      while (/\d|\./.test(peek())) index += 1;
      const numberText = source.slice(start, index);
      if ((numberText.match(/\./g) || []).length > 1) throw new Error('invalid-number');
      const number = Number(numberText);
      if (!Number.isFinite(number)) throw new Error('invalid-number');
      return number;
    }
    throw new Error('unexpected-token');
  };
  const result = parseExpression();
  if (index !== source.length || !Number.isFinite(result)) throw new Error('invalid-result');
  return result;
}

function baseLayerOpacity(value = {}) {
  const preferences = normalizePreferences(value);
  if (!preferences.overlays.includes('aero')) return 1;
  return Math.round((1 - preferences.baseDimPercent / 100) * 100) / 100;
}

function advanceMissionDisplay(incoming, previous = {}, now = Date.now()) {
  const currentAt = Math.max(0, Math.round(finite(now) || 0));
  const previousState = previous && typeof previous === 'object' ? previous : {};
  const lastSnapshot = previousState.lastSnapshot && typeof previousState.lastSnapshot === 'object'
    && previousState.lastSnapshot.available === true
    && String(previousState.lastSnapshot.missionId || '').trim()
    ? previousState.lastSnapshot
    : null;
  const lastSeenAt = Math.max(0, Math.round(finite(previousState.lastSeenAt) || 0));
  const emptySince = Math.max(0, Math.round(finite(previousState.emptySince) || 0));
  const source = incoming && typeof incoming === 'object' && !Array.isArray(incoming) ? incoming : null;
  const hasMission = source && source.available === true && String(source.missionId || '').trim();

  if (hasMission) {
    return {
      mode: 'mission',
      snapshot: source,
      lastSnapshot: source,
      lastSeenAt: currentAt,
      emptySince: 0
    };
  }

  const withinGapGrace = lastSnapshot
    && lastSeenAt > 0
    && currentAt >= lastSeenAt
    && (currentAt - lastSeenAt) <= MISSION_SNAPSHOT_GAP_GRACE_MS;
  if (withinGapGrace) {
    return {
      mode: 'mission',
      snapshot: lastSnapshot,
      lastSnapshot,
      lastSeenAt,
      emptySince: 0
    };
  }

  if (source && source.available === false) {
    const nextEmptySince = emptySince > 0 ? emptySince : currentAt;
    const pending = currentAt >= nextEmptySince
      && (currentAt - nextEmptySince) < MISSION_EMPTY_DEBOUNCE_MS;
    return {
      mode: pending ? 'pending' : 'empty',
      snapshot: null,
      lastSnapshot: pending ? lastSnapshot : null,
      lastSeenAt: pending ? lastSeenAt : 0,
      emptySince: nextEmptySince
    };
  }

  return {
    mode: 'unsupported',
    snapshot: null,
    lastSnapshot: null,
    lastSeenAt: 0,
    emptySince: 0
  };
}

function normalizeFlightSnapshot(value) {
  if (!value || typeof value !== 'object' || value.available !== true) return null;
  const lat = finite(value.lat);
  const lon = finite(value.lon);
  if (lat === null || lon === null || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  const flight = value.flight && typeof value.flight === 'object' ? value.flight : {};
  const capturedAt = finite(value.capturedAt);
  return {
    lat,
    lon,
    altFt: Math.round(finite(value.alt) || 0),
    headingDeg: normalizeHeading(value.hdg),
    gsKts: Math.max(0, finite(flight.gsKts) || 0),
    iasKts: Math.max(0, Math.round(finite(flight.iasKts) || 0)),
    onGround: flight.onGround === true,
    capturedAt: capturedAt === null ? 0 : Math.max(0, Math.round(capturedAt))
  };
}

function formatCoordinateLine(snapshot) {
  if (!snapshot) return 'Keine Position';
  return `${snapshot.lat.toFixed(5)}, ${snapshot.lon.toFixed(5)} | ${snapshot.altFt} ft | ${Math.round(snapshot.headingDeg)} deg`;
}

function formatFlightLine(snapshot) {
  if (!snapshot) return 'Warte auf Flugdaten';
  return `GS ${snapshot.gsKts} kt | IAS ${snapshot.iasKts} kt | ${snapshot.onGround ? 'Am Boden' : 'In der Luft'}`;
}

const mapShellCoreApi = Object.freeze({
  AERO_BASE_OPACITY,
  BASE_DIM_DEFAULT_PERCENT,
  BASE_DIM_MAX_PERCENT,
  BASE_DIM_STEP_PERCENT,
  BASE_LAYERS,
  REGIONAL_BASE_LAYERS,
  DEFAULT_CENTER,
  MISSION_EMPTY_DEBOUNCE_MS,
  MISSION_SNAPSHOT_GAP_GRACE_MS,
  OVERLAY_LAYERS,
  THEMES,
  VECTOR_STYLE_DEFAULTS,
  VECTOR_STYLE_KEYS,
  VECTOR_STYLE_PALETTES,
  VECTOR_STYLE_RANGES,
  advanceMissionDisplay,
  encodeVectorStyle,
  normalizeVectorStyle,
  baseLayerOpacity,
  formatCoordinateLine,
  formatFlightLine,
  normalizeFlightSnapshot,
  normalizeHeading,
  normalizePreferences,
  normalizeTrackerMapSnapshot,
  evaluateCalculatorExpression
});

if (typeof module === 'object' && module && module.exports) {
  module.exports = mapShellCoreApi;
}
if (typeof window !== 'undefined') {
  window.GAMapShellCore = mapShellCoreApi;
}
