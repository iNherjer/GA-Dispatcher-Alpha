// Extrahierte APT-Arrival-/Handoff-Planung aus app.js.

function buildAptArrivalSceneItems(role = {}) {
    const roleId = String(role?.role || '').toLowerCase();
    const personRole = String(role?.personRole || 'person.ground_crew');
    const vehicleRole = String(role?.vehicleRole || '');
    const equipmentRole = String(role?.equipmentRole || '');
    const explicitEquipmentLabel = String(role?.equipmentLabel || '').trim();
    const isBushStripRole = /^bush_strip_/.test(roleId);
    const explicitVehicleLabel = String(role?.vehicleLabel || '').trim();
    const vehicleLabel = roleId === 'media_pickup'
        ? 'Medien-Van'
        : (roleId === 'medical_handoff'
            ? 'Medizinisches Empfangsfahrzeug'
            : (roleId === 'cargo_handoff'
                ? 'Fracht-Van'
                : (roleId === 'animal_handoff'
                    ? 'Tierpflege-Van'
                    : (explicitVehicleLabel || (isBushStripRole ? 'Bush-Fahrzeug' : 'Abholfahrzeug')))));
    const out = [];
    if (vehicleRole) {
        out.push({
            kind: 'arrival_vehicle',
            label: vehicleLabel,
            role: vehicleRole,
            objectTitle: vehicleLabel,
            forwardM: isBushStripRole ? 6 : -7,
            rightM: isBushStripRole ? 8 : 5,
            hdgOffsetDeg: isBushStripRole ? 150 : 205
        });
    }
    if (roleId === 'media_pickup') {
        out.push(
            {
                kind: 'arrival_person_editor',
                departWithPickupVehicle: true,
                label: 'Redaktionsteam',
                role: personRole,
                objectTitle: 'Redaktionsteam',
                forwardM: 1,
                rightM: 3,
                hdgOffsetDeg: 190
            },
            {
                kind: 'arrival_person_camera',
                departWithPickupVehicle: true,
                label: 'Kamerateam',
                role: personRole,
                objectTitle: 'Kamerateam',
                forwardM: 3,
                rightM: 4,
                hdgOffsetDeg: 215
            }
        );
        if (equipmentRole) {
            out.push({
                kind: 'arrival_equipment_camera',
                label: 'Kameraausruestung',
                role: equipmentRole,
                objectTitle: 'Kameraausruestung',
                forwardM: 0,
                rightM: 5
            });
        }
        return out;
    }
    out.push({
        kind: 'arrival_person_1',
        label: role.expectedBy || 'Empfangskontakt',
        role: personRole,
        objectTitle: role.expectedBy || 'Empfangskontakt',
        forwardM: isBushStripRole ? 0 : 2,
        rightM: isBushStripRole ? 5 : 3,
        hdgOffsetDeg: isBushStripRole ? 165 : 200
    });
    if (equipmentRole) {
        const animalSpec = roleId === 'animal_handoff'
            ? (role.animalSpec || pickAnimalTransportSceneSpec(`${role.expectedBy || ''} ${role.visibleCue || ''}`))
            : null;
        const equipmentLabel = roleId === 'cargo_handoff'
            ? 'Frachtuebergabe'
            : (roleId === 'medical_handoff'
                ? 'Medizinische Uebergabekiste'
                : (roleId === 'animal_handoff'
                    ? (animalSpec?.cargoLabel || 'Tiertransportbox')
                    : (explicitEquipmentLabel || 'Uebergabeausruestung')));
        const fixedBoxEquipment = roleId === 'medical_handoff' || roleId === 'animal_handoff';
        const equipmentTitle = roleId === 'animal_handoff'
            ? (animalSpec?.cargoTitle || 'Cardboard')
            : (fixedBoxEquipment ? 'Cardboard' : equipmentLabel);
        const equipmentCandidates = fixedBoxEquipment
            ? (roleId === 'animal_handoff' ? [equipmentTitle, 'Cardboard', 'Pallet01_03'] : ['Cardboard'])
            : undefined;
        out.push({
            kind: 'arrival_equipment_1',
            label: equipmentLabel,
            role: equipmentRole,
            objectTitle: equipmentTitle,
            titleCandidates: equipmentCandidates,
            forwardM: isBushStripRole ? -2 : 0,
            rightM: isBushStripRole ? 10 : 5,
            altOffsetFt: 1
        });
    }
    return out;
}

function offsetAptArrivalLatLon(originLat, originLon, hdgDeg, forwardM = 0, rightM = 0) {
    const lat = Number(originLat);
    const lon = Number(originLon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const hdg = (Number.isFinite(Number(hdgDeg)) ? Number(hdgDeg) : 0) * Math.PI / 180;
    const f = Number.isFinite(Number(forwardM)) ? Number(forwardM) : 0;
    const r = Number.isFinite(Number(rightM)) ? Number(rightM) : 0;
    const northM = f * Math.cos(hdg) - r * Math.sin(hdg);
    const eastM = f * Math.sin(hdg) + r * Math.cos(hdg);
    const metersPerDegLat = 111320;
    const metersPerDegLon = Math.max(1, metersPerDegLat * Math.cos(lat * Math.PI / 180));
    return {
        lat: lat + northM / metersPerDegLat,
        lon: lon + eastM / metersPerDegLon
    };
}

function representativeAptArrivalAnchor(lat, lon, hdg) {
    const offset = { forwardM: -28, rightM: 32 };
    const shifted = offsetAptArrivalLatLon(lat, lon, hdg, offset.forwardM, offset.rightM);
    return {
        lat: Number.isFinite(Number(shifted?.lat)) ? shifted.lat : lat,
        lon: Number.isFinite(Number(shifted?.lon)) ? shifted.lon : lon,
        offset
    };
}

function representativeBushStripArrivalAnchor(lat, lon, hdg) {
    const offset = { forwardM: 0, rightM: 18 };
    const shifted = offsetAptArrivalLatLon(lat, lon, hdg, offset.forwardM, offset.rightM);
    return {
        lat: Number.isFinite(Number(shifted?.lat)) ? shifted.lat : lat,
        lon: Number.isFinite(Number(shifted?.lon)) ? shifted.lon : lon,
        offset
    };
}

function buildAptArrivalPlan({ isPOI = false, dest = null, mission = null, passenger = null, paxText = '', cargoText = '', profileId = '', heading = 0, missionPlanV2 = null, missionType = '', bushSpec = null } = {}) {
    if (!isPOI && (profileId === 'private_return' || window.MissionPrivateReturnCore?.context(mission || {}))) return null;
    if (isPOI) return null;
    const lat = Number(dest?.lat);
    const lon = Number(dest?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const role = normalizeAptArrivalRole({ profileId, passenger, paxText, cargoText, mission, missionPlanV2, missionType, bushSpec, dest });
    if (!role || role.role === 'none') return null;
    const normalizedMissionType = normalizeMissionType(missionType || mission?.missionType || passenger?.missionType || '', false);
    const bush = normalizedMissionType === 'bush'
        ? sanitizeBushMissionSpec(bushSpec || mission?.bush || passenger?.bush || null)
        : null;
    const isBushStripRole = normalizedMissionType === 'bush' && /^bush_strip_/.test(String(role.role || ''));
    const icao = String(dest?.icao || (typeof currentDestICAO !== 'undefined' ? currentDestICAO : '') || '').trim();
    const airportName = String(dest?.n || dest?.name || icao || 'Zielflugplatz').trim();
    const airportElev = (icao && typeof globalAirports !== 'undefined' && globalAirports && globalAirports[icao])
        ? globalAirports[icao].elevation
        : null;
    const rawElev = dest?.elevFt ?? dest?.elevationFt ?? dest?.elevation ?? airportElev ?? (typeof currentDestElev !== 'undefined' ? currentDestElev : null);
    const altFt = Number.isFinite(Number(rawElev)) ? Math.round(Number(rawElev)) : null;
    const hdg = Number.isFinite(Number(heading)) ? Math.round(Number(heading)) : 0;
    const anchor = isBushStripRole
        ? representativeBushStripArrivalAnchor(lat, lon, hdg)
        : representativeAptArrivalAnchor(lat, lon, hdg);
    const cues = [
        role.visibleCue,
        isBushStripRole ? 'seitlich versetzt zur Bahnmitte / Grasrand' : 'Vorfeld oder sicherer Parking-Bereich',
        isBushStripRole ? 'nicht direkt auf der aktiven Bahn oder in Hindernissen' : 'nicht auf Runway, Taxiway oder Gebaeuden'
    ].filter(Boolean);
    return {
        version: 1,
        status: 'planned',
        source: isBushStripRole ? 'remote_strip_side_offset' : 'airport-representative-offset',
        confidence: 0.5,
        icao,
        airportName,
        anchorType: isBushStripRole ? 'remote_strip_side_offset' : 'airport_representative',
        semantic: isBushStripRole ? 'strip_side_handoff' : 'apron_or_parking',
        lat: anchor.lat,
        lon: anchor.lon,
        airportLat: lat,
        airportLon: lon,
        runwayReference: window.MissionAirportInformationCore?.ownAirport(dest || {}) || null,
        representativeOffsetM: anchor.offset,
        footprintRadiusM: isBushStripRole ? 34 : 55,
        altFt,
        hdg,
        role: role.role,
        roleLabel: role.roleLabel,
        expectedBy: role.expectedBy,
        visibleCue: role.visibleCue,
        cues,
        roles: [role.personRole, role.vehicleRole, role.equipmentRole].filter(Boolean),
        items: buildAptArrivalSceneItems(role),
        narrativeHint: role.narrativeHint,
        snapPolicy: {
            prefer: isBushStripRole ? ['parking_position', 'apron', 'pavement'] : ['taxi_parking', 'apron', 'pavement', 'parking_position'],
            avoid: ['occupied', 'runway', 'taxiway', 'building', 'water'],
            liveResolver: 'simconnect_facility_or_osm_apron'
        },
        snapStatus: { status: 'pending', spawnAllowed: isBushStripRole, reason: 'awaiting_placement_resolution' },
        bushProfileId: bush?.profileId || '',
        debug: isBushStripRole
            ? 'Bush-Strip-Fallback seitlich der Bahnmitte, bis ein Live-Snap auf OSM-Parking/Apron verfuegbar ist.'
            : 'Kompakter repraesentativer Zielflugplatzpunkt bis ein Live-Snap auf SimConnect-Parking/OSM-Apron verfuegbar ist.'
    };
}

const APT_ARRIVAL_GEO_CONTEXT_RADIUS_M = 1400;
const APT_ARRIVAL_GEO_CONTEXT_TTL_MS = 12 * 60 * 60 * 1000;
const APT_ARRIVAL_GEO_CONTEXT_CACHE_PREFIX = 'ga_apt_arrival_geo_context_v2_';
const APT_ARRIVAL_GEO_CONTEXT_SESSION_MAX_ENTRIES = 8;
const aptArrivalGeoContextInflight = new Map();
const APT_ARRIVAL_OVERPASS_ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const APT_ARRIVAL_OSM_MAP_RADII_M = [1400, 900, 600];
const APT_ARRIVAL_GEO_COOLDOWN_MS = 2 * 60 * 1000;
// Geduld je Overpass-Server und Staffelung (siehe mission-source-race-core.js).
const APT_ARRIVAL_OVERPASS_PATIENCE_MS = 45000;
const APT_ARRIVAL_SECOND_SERVER_DELAY_MS = 4000;
const APT_ARRIVAL_MAP_DELAY_MS = 6000;
const APT_ARRIVAL_FULL_ANSWER_AGE_MS = 9500;
const aptArrivalGeoCooldowns = new Map();
const aptArrivalPrefetchFailed = new Set();
let aptArrivalGeoLastFailure = null;
// gzip fuer Sitzungsspeicher und Upload (EDDS: 2,1 MB roh, sessionStorage fasst nur ~5 MB).
// Ohne CompressionStream (alte Browser, Tests) bleibt alles unkomprimiert.
const aptArrivalGzipReady = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function'
    && typeof Blob === 'function' && typeof Response === 'function';
async function aptArrivalGzip(text) {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function aptArrivalGunzip(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).text();
}
function aptArrivalBytesToBase64(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(out);
}
function aptArrivalBase64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}
async function aptArrivalSessionPut(key, context) {
    let value = JSON.stringify(context);
    if (aptArrivalGzipReady()) {
        try { value = JSON.stringify({ fetchedAt: context.fetchedAt || Date.now(), gz: aptArrivalBytesToBase64(await aptArrivalGzip(value)) }); } catch (_) {}
    }
    try { sessionStorage.setItem(key, value); } catch (_) {}
    aptArrivalPruneSessionGeoContextCache(key);
}

// Gemeinsamer Platzvorrat im Worker (tools/cloudflare-worker/airport-geo.mjs, 16.11.2026).
const APT_ARRIVAL_CLOUD_GEO_URL = 'https://ga-proxy.einherjer.workers.dev/api/airport-geo-v1/';
const APT_ARRIVAL_CLOUD_GEO_TIMEOUT_MS = 4000;
const aptArrivalGeoOrigins = new Map();
function aptArrivalCloudGeoKey(lat, lon, strip = false) {
    return `${strip ? 'strip' : 'airport'}_${Number(lat).toFixed(4)}_${Number(lon).toFixed(4)}`;
}
async function aptArrivalCloudGeoRequest(cloudKey, init = undefined) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), APT_ARRIVAL_CLOUD_GEO_TIMEOUT_MS * (init ? 3 : 1));
    try {
        const res = await fetch(APT_ARRIVAL_CLOUD_GEO_URL + encodeURIComponent(cloudKey), { ...(init || {}), signal: controller.signal });
        const data = await res.json().catch(() => null);
        return { status: res.status, data };
    } finally { clearTimeout(timeoutId); }
}
// Liest den Cloud-Eintrag; nie ein Fehler nach aussen – ohne Cloud laeuft alles wie bisher ueber OSM.
async function aptArrivalCloudGeoRead(cloudKey) {
    try {
        const { status, data } = await aptArrivalCloudGeoRequest(cloudKey);
        if (status !== 200 || !data?.ok) return { context: null, summary: { status: 'error', error: data?.error || `http_${status}` } };
        if (!data.found) return { context: null, summary: { status: 'miss' } };
        const context = data.context && data.context.schema === 'apt-arrival-geometry.v2' ? data.context : null;
        return {
            context,
            refreshToken: data.refresh?.token || '',
            summary: { status: context ? (data.stale ? 'hit-stale' : 'hit') : 'error', error: context ? '' : 'context_invalid',
                ageDays: Number(data.ageDays) || 0, stale: data.stale === true, version: Number(data.version) || 0,
                storedAt: Number(data.storedAt) || 0, refreshedAt: Number(data.refreshedAt) || 0, pending: data.pending === true, empty: data.empty === true,
                refreshLease: !!data.refresh?.token, origin: String(data.context?.source || '') }
        };
    } catch (err) {
        return { context: null, summary: { status: 'error', error: err?.name === 'AbortError' ? 'timeout' : String(err?.message || err || 'error') } };
    }
}
async function aptArrivalCloudGeoWrite(cloudKey, context, icao = '', leaseToken = '') {
    try {
        const { cloud, ...clean } = context || {};
        const json = JSON.stringify({ context: clean, icao, leaseToken });
        const gz = aptArrivalGzipReady() ? await aptArrivalGzip(json).catch(() => null) : null;
        const { status, data } = await aptArrivalCloudGeoRequest(cloudKey, {
            method: 'POST', headers: gz ? { 'Content-Type': 'application/json', 'X-Body-Encoding': 'gzip' } : { 'Content-Type': 'application/json' },
            body: gz || json
        });
        return status === 200 && data?.ok ? String(data.result || 'ok') : `error:${data?.error || 'http_' + status}`;
    } catch (err) {
        return `error:${err?.name === 'AbortError' ? 'timeout' : String(err?.message || err || 'error')}`;
    }
}
// Herkunft je Flugplatz fuer den Diagnosebericht (Cloud/OSM, Alter, Upload, Hintergrund-Erneuerung).
function aptArrivalGeoOriginStart(cloudKey, icao = '') {
    return { key: cloudKey, icao, at: Date.now(), source: '', cloud: null, osm: null, upload: null, refresh: null, lastUse: 'fetch' };
}
function aptArrivalGeoOriginSave(origin) {
    aptArrivalGeoOrigins.set(origin.key, { ...origin });
}
function aptArrivalGeoOriginSessionHit(cloudKey, cached) {
    const known = aptArrivalGeoOrigins.get(cloudKey);
    aptArrivalGeoOrigins.set(cloudKey, known ? { ...known, lastUse: 'session' }
        : { ...aptArrivalGeoOriginStart(cloudKey), source: cached?.cloud ? 'cloud' : String(cached?.source || ''), cloud: cached?.cloud || null, lastUse: 'session' });
}
function aptArrivalGeoOrigin(cloudKey) {
    const origin = aptArrivalGeoOrigins.get(cloudKey);
    return origin ? JSON.parse(JSON.stringify(origin)) : null;
}
if (typeof window !== 'undefined') window.gaAptArrivalGeoOrigin = aptArrivalGeoOrigin;

// Zwischenstand fuer den Piloten (Erstellen/Akzeptieren/Neuversuch): erst nach einem Fehler,
// damit ein normaler Abruf die Fortschrittsanzeige nicht ueberschreibt.
function aptArrivalGeoReportStatus(stage, text) {
    try {
        if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function' || typeof CustomEvent !== 'function') return;
        window.dispatchEvent(new CustomEvent('ga-apt-arrival-geo-status', { detail: { stage, text, at: Date.now() } }));
    } catch (_) {}
}
function aptArrivalGeoHost(url) { return String(url || '').replace(/^https?:\/\//, '').split('/')[0]; }
function aptArrivalGeoCooldownActive(url) { return (aptArrivalGeoCooldowns.get(url) || 0) > Date.now(); }
function aptArrivalGeoCooldownSet(url) { aptArrivalGeoCooldowns.set(url, Date.now() + APT_ARRIVAL_GEO_COOLDOWN_MS); }
function aptArrivalGeoCooldownClear(url) { aptArrivalGeoCooldowns.delete(url); }

function aptArrivalClearPersistentGeoContextCache() {
    if (typeof localStorage === 'undefined' || typeof localStorage.key !== 'function') return 0;
    let removed = 0;
    try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const key = localStorage.key(i);
            if (key && key.startsWith(APT_ARRIVAL_GEO_CONTEXT_CACHE_PREFIX)) {
                localStorage.removeItem(key);
                removed++;
            }
        }
    } catch (err) {
        try { console.warn('[APT ARRIVAL GEO] Persistenter Cache konnte nicht vollstaendig entfernt werden.', err); } catch (_) {}
    }
    if (removed > 0) {
        try { console.info(`[APT ARRIVAL GEO] ${removed} persistente Cache-Eintraege entfernt.`); } catch (_) {}
    }
    return removed;
}

function aptArrivalPruneSessionGeoContextCache(keepKey = '') {
    if (typeof sessionStorage === 'undefined' || typeof sessionStorage.key !== 'function') return 0;
    const entries = [];
    try {
        for (let i = 0; i < sessionStorage.length; i++) {
            const key = sessionStorage.key(i);
            if (!key || !key.startsWith(APT_ARRIVAL_GEO_CONTEXT_CACHE_PREFIX)) continue;
            let fetchedAt = 0;
            try { fetchedAt = Number(JSON.parse(sessionStorage.getItem(key) || 'null')?.fetchedAt || 0); } catch (_) {}
            entries.push({ key, fetchedAt });
        }
        entries.sort((a, b) => {
            if (a.key === keepKey) return -1;
            if (b.key === keepKey) return 1;
            return b.fetchedAt - a.fetchedAt;
        });
        let removed = 0;
        entries.slice(APT_ARRIVAL_GEO_CONTEXT_SESSION_MAX_ENTRIES).forEach(entry => {
            sessionStorage.removeItem(entry.key);
            removed++;
        });
        return removed;
    } catch (_) {
        return 0;
    }
}

try { window.gaAptArrivalPersistentCacheRemoved = aptArrivalClearPersistentGeoContextCache(); } catch (_) {}

function aptArrivalGeoContextCacheKey(icao = '', lat = null, lon = null, radiusM = APT_ARRIVAL_GEO_CONTEXT_RADIUS_M) {
    const code = String(icao || '').trim().toUpperCase() || 'APT';
    const la = Math.round(Number(lat) * 1000) / 1000;
    const lo = Math.round(Number(lon) * 1000) / 1000;
    return `${APT_ARRIVAL_GEO_CONTEXT_CACHE_PREFIX}${code}_${la}_${lo}_${Math.round(Number(radiusM) || radiusM)}`;
}

function aptArrivalRoundPoint(point = null) {
    const lat = Number(point?.lat);
    const lon = Number(point?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return {
        lat: Math.round(lat * 1000000) / 1000000,
        lon: Math.round(lon * 1000000) / 1000000
    };
}

function aptArrivalNavM(lat1, lon1, lat2, lon2) {
    const aLat = Number(lat1), aLon = Number(lon1), bLat = Number(lat2), bLon = Number(lon2);
    if (![aLat, aLon, bLat, bLon].every(Number.isFinite)) return null;
    try {
        const nav = calcNav(aLat, aLon, bLat, bLon);
        const distM = Number(nav?.dist) * 1852;
        const bearingDeg = Number(nav?.brng);
        if (Number.isFinite(distM) && Number.isFinite(bearingDeg)) return { distM, bearingDeg };
    } catch (_) {}
    const r = 6371000;
    const phi1 = aLat * Math.PI / 180;
    const phi2 = bLat * Math.PI / 180;
    const dPhi = (bLat - aLat) * Math.PI / 180;
    const dLam = (bLon - aLon) * Math.PI / 180;
    const h = Math.sin(dPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLam / 2) ** 2;
    const distM = 2 * r * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
    const y = Math.sin(dLam) * Math.cos(phi2);
    const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLam);
    const bearingDeg = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
    return { distM, bearingDeg };
}

function aptArrivalGeoCategory(tags = {}) {
    const aeroway = String(tags.aeroway || '').toLowerCase();
    if (aeroway === 'parking_position') return 'parking_position';
    if (aeroway === 'apron') return 'apron';
    if (aeroway === 'runway') return 'runway';
    if (aeroway === 'taxiway') return 'taxiway';
    if (aeroway === 'aerodrome') return 'airport_boundary';
    if (aeroway === 'hangar' || tags.building) return 'building';
    if (tags.amenity === 'parking') return 'parking_area';
    if (['grass', 'meadow'].includes(String(tags.landuse || '')) || tags.natural === 'grassland') return 'grass_area';
    if (tags.highway && tags.tunnel !== 'yes') return 'road';
    if (tags.waterway || tags.water || /water|reservoir|basin/.test(String(tags.natural || tags.landuse || '').toLowerCase())) return 'water';
    return '';
}

function aptArrivalTagSummary(tags = {}) {
    return [
        tags.name,
        tags.ref,
        tags.aeroway,
        tags.operator,
        tags.description,
        tags.note,
        tags.parking,
        tags.service,
        tags.access,
        tags.surface
    ].filter(Boolean).join(' ').toLowerCase();
}

function aptArrivalGeoElementPoint(el = {}) {
    const lat = Number(el.lat ?? el.center?.lat);
    const lon = Number(el.lon ?? el.center?.lon);
    if (Number.isFinite(lat) && Number.isFinite(lon)) return { lat, lon };
    const geom = Array.isArray(el?.geometry) ? el.geometry : [];
    const clean = geom.map(aptArrivalRoundPoint).filter(Boolean);
    if (!clean.length) return null;
    const sum = clean.reduce((acc, p) => ({ lat: acc.lat + p.lat, lon: acc.lon + p.lon }), { lat: 0, lon: 0 });
    return { lat: sum.lat / clean.length, lon: sum.lon / clean.length };
}

function aptArrivalGeoRing(points = [], maxPoints = 80) {
    const clean = (Array.isArray(points) ? points : [])
        .map(aptArrivalRoundPoint)
        .filter(Boolean);
    if (clean.length < 4) return [];
    const first = clean[0];
    const last = clean[clean.length - 1];
    if (Math.abs(first.lat - last.lat) > 0.000001 || Math.abs(first.lon - last.lon) > 0.000001) return [];
    if (clean.length <= maxPoints) return clean;
    const step = Math.ceil((clean.length - 1) / (maxPoints - 1));
    const out = [];
    for (let i = 0; i < clean.length - 1; i += step) out.push(clean[i]);
    out.push(first);
    return out;
}

function aptArrivalGeoLine(points = [], maxPoints = 80) {
    const clean = (Array.isArray(points) ? points : [])
        .map(aptArrivalRoundPoint)
        .filter(Boolean);
    if (clean.length < 2) return [];
    if (clean.length <= maxPoints) return clean;
    const step = Math.ceil(clean.length / maxPoints);
    const out = [];
    for (let i = 0; i < clean.length; i += step) out.push(clean[i]);
    const last = clean[clean.length - 1];
    if (out[out.length - 1]?.lat !== last.lat || out[out.length - 1]?.lon !== last.lon) out.push(last);
    return out;
}

function aptArrivalGeoCentroid(points = []) {
    const clean = (Array.isArray(points) ? points : []).map(aptArrivalRoundPoint).filter(Boolean);
    if (!clean.length) return null;
    const usable = clean.length > 1 && clean[0].lat === clean[clean.length - 1].lat && clean[0].lon === clean[clean.length - 1].lon
        ? clean.slice(0, -1)
        : clean;
    const sum = usable.reduce((acc, p) => ({ lat: acc.lat + p.lat, lon: acc.lon + p.lon }), { lat: 0, lon: 0 });
    return { lat: sum.lat / usable.length, lon: sum.lon / usable.length };
}

function aptArrivalPointInPolygon(point = null, polygon = []) {
    const lat = Number(point?.lat);
    const lon = Number(point?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Array.isArray(polygon) || polygon.length < 4) return false;
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const yi = Number(polygon[i]?.lat), xi = Number(polygon[i]?.lon);
        const yj = Number(polygon[j]?.lat), xj = Number(polygon[j]?.lon);
        if (![yi, xi, yj, xj].every(Number.isFinite)) continue;
        const crosses = ((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-12) + xi);
        if (crosses) inside = !inside;
    }
    return inside;
}

const aptArrivalMetricLines = new WeakMap();
function aptArrivalPointLineDistanceM(point = null, line = []) {
    if (!point || !Number.isFinite(Number(point.lat)) || !Number.isFinite(Number(point.lon)) || line.length < 2) return Infinity;
    let metric = aptArrivalMetricLines.get(line);
    if (!metric) {
        const origin = line[0], scale = 111320 * Math.cos(Number(origin.lat) * Math.PI / 180);
        metric = { origin, scale, points: line.map(q => ({ x:(q.lon-origin.lon)*scale, y:(q.lat-origin.lat)*111320 })) };
        aptArrivalMetricLines.set(line,metric);
    }
    const px=(point.lon-metric.origin.lon)*metric.scale, py=(point.lat-metric.origin.lat)*111320;
    let best2=Infinity;
    for(let i=1;i<metric.points.length;i++) {
        const a=metric.points[i-1],b=metric.points[i],dx=b.x-a.x,dy=b.y-a.y;
        const len2=dx*dx+dy*dy,t=len2?Math.max(0,Math.min(1,((px-a.x)*dx+(py-a.y)*dy)/len2)):0;
        const x=a.x+dx*t-px,y=a.y+dy*t-py;
        best2=Math.min(best2,x*x+y*y);
    }
    return Math.sqrt(best2);
}

function aptArrivalGeoZone(el = {}, category = '', airportLat = null, airportLon = null) {
    const tags = el?.tags || {};
    const widthM = Number.isFinite(Number(tags.width)) ? Math.max(0,Number(tags.width)) : 0;
    const center = aptArrivalGeoElementPoint(el);
    if (!center) return null;
    const ring = aptArrivalGeoRing(el?.geometry || []);
    const line = ring.length ? [] : aptArrivalGeoLine(el?.geometry || []);
    const nav = aptArrivalNavM(airportLat, airportLon, center.lat, center.lon);
    let radiusM = 0;
    (ring.length ? ring : line).forEach(p => {
        const d = aptArrivalNavM(center.lat, center.lon, p.lat, p.lon)?.distM;
        if (Number.isFinite(d)) radiusM = Math.max(radiusM, d);
    });
    return {
        type: category,
        id: `${el.type || 'el'}/${el.id || ''}`,
        buildingType: tags.aeroway === 'hangar' ? 'hangar' : (tags.building || ''),
        name: String(tags.name || tags.ref || tags.aeroway || tags.building || tags.natural || tags.landuse || '').slice(0, 80),
        center: aptArrivalRoundPoint(center),
        radiusM: Math.round(radiusM),
        distM: Number.isFinite(Number(nav?.distM)) ? Math.round(Number(nav.distM)) : null,
        bearingDeg: Number.isFinite(Number(nav?.bearingDeg)) ? Math.round(Number(nav.bearingDeg)) : null,
        polygon: ring,
        line,
        widthM,
        // Name, operator and access stay available for narrative scoring and
        // the composer (e.g. a rescue hangar or a private airside lane).
        tags: {
            name: String(tags.name || '').slice(0, 80),
            shortName: String(tags.short_name || '').slice(0, 40),
            ref: String(tags.ref || '').slice(0, 40),
            aeroway: String(tags.aeroway || ''),
            operator: String(tags.operator || '').slice(0, 80),
            highway: String(tags.highway || ''),
            service: String(tags.service || ''),
            access: String(tags.access || ''),
            surface: String(tags.surface || '')
        },
        // A mapped runway width gives its own margin; unmapped widths keep the
        // conservative 45 m from the centreline.
        bufferM: category === 'runway' ? (widthM > 0 ? widthM / 2 + 20 : 45)
            : (category === 'taxiway' ? 18 : (category === 'road' ? Math.max(3, widthM / 2 + 1) : 6))
    };
}

function normalizeAptArrivalGeoContext(raw = null, airportLat = null, airportLon = null, radiusM = APT_ARRIVAL_GEO_CONTEXT_RADIUS_M, options = {}) {
    const lat = Number(airportLat);
    const lon = Number(airportLon);
    if (!raw || raw.remark || !Array.isArray(raw.elements) || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const parkingPositions = [];
    const aprons = [];
    const avoidZones = [];
    const surfaces = [];
    const airportBoundaries = [];
    raw.elements.forEach(el => {
        const tags = el?.tags || {};
        const category = aptArrivalGeoCategory(tags);
        if (!category) return;
        const center = aptArrivalGeoElementPoint(el);
        if (!center) return;
        const nav = aptArrivalNavM(lat, lon, center.lat, center.lon);
        const common = {
            id: `${el.type || 'el'}/${el.id || ''}`,
            name: String(tags.name || tags.ref || tags.aeroway || '').slice(0, 80),
            lat: Math.round(center.lat * 1000000) / 1000000,
            lon: Math.round(center.lon * 1000000) / 1000000,
            distM: Number.isFinite(Number(nav?.distM)) ? Math.round(Number(nav.distM)) : null,
            bearingDeg: Number.isFinite(Number(nav?.bearingDeg)) ? Math.round(Number(nav.bearingDeg)) : null,
            tags: {
                ref: tags.ref || '',
                name: tags.name || '',
                shortName: tags.short_name || '',
                aeroway: tags.aeroway || '',
                operator: tags.operator || '',
                service: tags.service || '',
                access: tags.access || '',
                surface: tags.surface || '',
                parking: tags.parking || '',
                summary: aptArrivalTagSummary(tags)
            }
        };
        if (category === 'parking_position') {
            parkingPositions.push(common);
            return;
        }
        if (category === 'apron') {
            const polygon = aptArrivalGeoRing(el?.geometry || []);
            if (polygon.length >= 4) aprons.push({ ...common, polygon, center: { lat: common.lat, lon: common.lon } });
            return;
        }
        if (['parking_area', 'grass_area', 'airport_boundary'].includes(category)) {
            const polygon = aptArrivalGeoRing(el?.geometry || []);
            if (polygon.length >= 4) {
                const surface = { ...common, type: category, polygon, center: { lat: common.lat, lon: common.lon } };
                (category === 'airport_boundary' ? airportBoundaries : surfaces).push(surface);
            }
            return;
        }
        if (['building', 'runway', 'taxiway', 'water', 'road'].includes(category)) {
            const zone = aptArrivalGeoZone(el, category, lat, lon);
            if (zone && ((zone.polygon && zone.polygon.length >= 4) || (zone.line && zone.line.length >= 2))) avoidZones.push(zone);
        }
    });
    parkingPositions.sort((a, b) => Number(a.distM ?? 999999) - Number(b.distM ?? 999999));
    aprons.sort((a, b) => Number(a.distM ?? 999999) - Number(b.distM ?? 999999));
    avoidZones.sort((a, b) => Number(a.distM ?? 999999) - Number(b.distM ?? 999999));
    const boundaries = airportBoundaries.filter(a => aptArrivalPointInPolygon({lat,lon},a.polygon));
    const hangars = avoidZones.filter(z => z.type === 'building' && z.buildingType === 'hangar');
    const eligibleSurfaces = surfaces.filter(a => a.tags.access !== 'no'
        && (boundaries.some(b => [a.center,...a.polygon].some(p => aptArrivalPointInPolygon(p,b.polygon)))
            || hangars.some(h => aptArrivalPointLineDistanceM(a.center,h.polygon) <= 120)
            || (options.stripHandoff === true && (aptArrivalPointInPolygon({lat,lon},a.polygon)
                || (a.distM <= 350 && avoidZones.some(z=>z.type==='building'&&aptArrivalPointLineDistanceM(a.center,z.polygon)<=120))))));
    const regions = [...aprons, ...eligibleSurfaces].map(a => ({ center:a.center,
        radiusM:Math.max(...a.polygon.map(p=>aptArrivalNavM(a.center.lat,a.center.lon,p.lat,p.lon)?.distM || 0)) }));
    avoidZones.filter(z=>z.type==='runway').forEach(z=>regions.push({center:z.center,radiusM:z.radiusM}));
    parkingPositions.slice(0,80).forEach(p=>regions.push({center:p,radiusM:0}));
    // Keep every blocker near any usable site, including whole runways crossing
    // the region. Distant town geometry is not carried into each mission copy.
    const relevantBlockers = avoidZones.filter(z => regions.some(r =>
        aptArrivalNavM(r.center.lat,r.center.lon,z.center.lat,z.center.lon)?.distM <= r.radiusM+z.radiusM+100));
    return {
        schema: 'apt-arrival-geometry.v2',
        stripHandoff: options.stripHandoff === true,
        source: 'overpass',
        radiusM: Math.round(Number(radiusM) || APT_ARRIVAL_GEO_CONTEXT_RADIUS_M),
        center: { lat: Math.round(lat * 100000) / 100000, lon: Math.round(lon * 100000) / 100000 },
        parkingPositions: parkingPositions.slice(0, 80),
        aprons: aprons.slice(0, 30),
        surfaces: eligibleSurfaces.sort((a, b) => Number(a.distM) - Number(b.distM)).slice(0, 40),
        airportBoundaries: boundaries,
        // Keep all blockers: truncation could silently remove a runway/building.
        avoidZones: relevantBlockers,
        summary: `${parkingPositions.length} parking_position, ${aprons.length} apron, ${surfaces.length} surface, ${avoidZones.length} avoid`,
        fetchedAt: Date.now()
    };
}

// fresh: nur OSM, ohne Sitzungsspeicher, Cloud-Abruf und Upload (Platz-Workbench, tools/airport-geo-workbench).
async function fetchAptArrivalGeoContext(plan = null, { force = false, fresh = false, prefetch = false } = {}) {
    const airportLat = Number(plan?.airportLat ?? plan?.targetLat);
    const airportLon = Number(plan?.airportLon ?? plan?.targetLon);
    if (!Number.isFinite(airportLat) || !Number.isFinite(airportLon)) return null;
    const radiusM = APT_ARRIVAL_GEO_CONTEXT_RADIUS_M;
    const stripHandoff = /^bush_strip_/.test(String(plan?.role || ''));
    const key = aptArrivalGeoContextCacheKey(plan?.icao || plan?.airportIcao || '', airportLat, airportLon, radiusM)
        + (stripHandoff ? '_strip' : '_airport');
    const readCache = async (store) => {
        try {
            const raw = store?.getItem?.(key);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || (Date.now() - Number(parsed.fetchedAt || 0)) > APT_ARRIVAL_GEO_CONTEXT_TTL_MS) {
                try { store?.removeItem?.(key); } catch (_) {}
                return null;
            }
            return parsed.gz ? JSON.parse(await aptArrivalGunzip(aptArrivalBase64ToBytes(parsed.gz))) : parsed;
        } catch (_) {
            try { store?.removeItem?.(key); } catch (_) {}
            return null;
        }
    };
    const cached = fresh ? null : await readCache(sessionStorage);
    if (cached) {
        aptArrivalGeoOriginSessionHit(aptArrivalCloudGeoKey(airportLat, airportLon, stripHandoff), cached);
        return cached;
    }
    let entry = fresh ? null : aptArrivalGeoContextInflight.get(key);
    // Ein gescheiterter Vorabruf zaehlt nicht als Versuch des Piloten: hier noch einmal ohne Pause fragen.
    if (!prefetch && !entry && aptArrivalPrefetchFailed.has(key)) force = true;
    const query = `[out:json][timeout:8];
(
  node(around:${radiusM},${airportLat},${airportLon})["aeroway"="parking_position"];
  way(around:${radiusM},${airportLat},${airportLon})["aeroway"="parking_position"];
  relation(around:${radiusM},${airportLat},${airportLon})["aeroway"="parking_position"];
  way(around:${radiusM},${airportLat},${airportLon})["aeroway"="apron"];
  relation(around:${radiusM},${airportLat},${airportLon})["aeroway"="apron"];
  way(around:${radiusM},${airportLat},${airportLon})["aeroway"~"runway|taxiway"];
  relation(around:${radiusM},${airportLat},${airportLon})["aeroway"~"runway|taxiway"];
  way(around:${radiusM},${airportLat},${airportLon})["building"];
  relation(around:${radiusM},${airportLat},${airportLon})["building"];
  way(around:${radiusM},${airportLat},${airportLon})["natural"~"water"];
  relation(around:${radiusM},${airportLat},${airportLon})["natural"~"water"];
  way(around:${radiusM},${airportLat},${airportLon})["aeroway"~"aerodrome|hangar"];
  way(around:${radiusM},${airportLat},${airportLon})["amenity"="parking"];
  way(around:${radiusM},${airportLat},${airportLon})["landuse"~"^(grass|meadow)$"];
  way(around:${radiusM},${airportLat},${airportLon})["natural"="grassland"];
  way(around:${radiusM},${airportLat},${airportLon})["highway"];
);
out tags center geom;`;
    const cloudKey = aptArrivalCloudGeoKey(airportLat, airportLon, stripHandoff);
    const icao = String(plan?.icao || plan?.airportIcao || '').trim().toUpperCase();
    const store = normalized => {
        const saved = aptArrivalSessionPut(key, normalized);
        return { normalized, saved };
    };
    // OSM-Quellen gestaffelt (01.12.2026): Overpass ist oft ueberlastet, antwortet aber teils nach
    // ueber 30 s doch noch. Deshalb laeuft der zweite Server bzw. die OSM-Karten-API daneben an, ohne
    // die langsame Anfrage abzubrechen; eine spaete volle Antwort ersetzt die Karte.
    // `report` meldet dem Piloten Zwischenstaende, sobald er wartet; der Vorabruf bleibt stumm.
    const osmOpen = (errors, report, onBetter = null) => {
        const sources = [];
        for (const endpoint of APT_ARRIVAL_OVERPASS_ENDPOINTS) {
            if (!force && aptArrivalGeoCooldownActive(endpoint)) { errors.push(`${aptArrivalGeoHost(endpoint)}:cooldown`); continue; }
            const name = aptArrivalGeoHost(endpoint);
            sources.push({ name, level: 0, delayMs: APT_ARRIVAL_SECOND_SERVER_DELAY_MS, run: async signal => {
                const controller = new AbortController(), stop = () => controller.abort();
                signal?.addEventListener?.('abort', stop);
                const timeoutId = setTimeout(stop, APT_ARRIVAL_OVERPASS_PATIENCE_MS);
                try {
                    const res = await fetch(endpoint, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
                        body: `data=${encodeURIComponent(query)}`,
                        signal: controller.signal
                    });
                    if (!res.ok) throw new Error(`overpass_http_${res.status}`);
                    const normalized = normalizeAptArrivalGeoContext(await res.json(), airportLat, airportLon, radiusM, {stripHandoff});
                    if (!normalized) throw new Error('overpass_geometry_incomplete');
                    aptArrivalGeoCooldownClear(endpoint);
                    if (errors.length) report('done', 'Kartendaten gefunden, weiter geht’s.');
                    return normalized;
                } catch (err) {
                    if (signal?.aborted) return null;
                    const message = err?.name === 'AbortError' ? 'timeout' : String(err?.message || err || 'error');
                    errors.push(`${name}:${message}`);
                    if (message !== 'overpass_geometry_incomplete') aptArrivalGeoCooldownSet(endpoint);
                    console.warn('[APT ARRIVAL GEO] Overpass context unavailable', endpoint, err);
                    report('retry', endpoint === APT_ARRIVAL_OVERPASS_ENDPOINTS[APT_ARRIVAL_OVERPASS_ENDPOINTS.length - 1]
                        ? 'OSM antwortet nicht. Ich lade die Karte des Zielflugplatzes auf anderem Weg, bitte hab etwas Geduld …'
                        : 'OSM antwortet nicht. Ich versuche es bei einem anderen Server, bitte hab etwas Geduld …');
                    return null;
                } finally {
                    clearTimeout(timeoutId);
                    signal?.removeEventListener?.('abort', stop);
                }
            } });
        }
        // Ersatz: OSM-Karten-API (alle Wege/Knoten im Ausschnitt). Sie liefert hoechstens
        // 50 000 Knoten; an Stadtflughaefen (Freiburg) wird der Ausschnitt dann verkleinert.
        const mapEndpoint = 'https://api.openstreetmap.org/api/0.6/map';
        if (!force && aptArrivalGeoCooldownActive(mapEndpoint)) errors.push('osm-map:cooldown');
        else sources.push({ name: 'osm-map', level: 1, delayMs: APT_ARRIVAL_MAP_DELAY_MS, run: async signal => {
            for (const mapRadiusM of APT_ARRIVAL_OSM_MAP_RADII_M) {
                const mapController = new AbortController(); const stopMap = () => mapController.abort(); signal?.addEventListener?.('abort', stopMap);
                const mapTimeout = setTimeout(() => mapController.abort(), 12000);
                try {
                    const dy = mapRadiusM / 111320, dx = dy / Math.max(0.1, Math.cos(airportLat * Math.PI / 180));
                    const bbox = [airportLon - dx, airportLat - dy, airportLon + dx, airportLat + dy].map(v => v.toFixed(6)).join(',');
                    const response = await fetch(`${mapEndpoint}?bbox=${bbox}`, {signal: mapController.signal});
                    if (!response.ok) {
                        const body = response.status === 400 ? await response.text().catch(() => '') : '';
                        if (/too many nodes/i.test(body)) {
                            errors.push(`osm-map:${mapRadiusM}m:too_many_nodes`);
                            report('retry', 'Der Kartenausschnitt ist OSM zu groß. Ich versuche einen kleineren, einen Moment …');
                            continue;
                        }
                        throw new Error(`osm_map_http_${response.status}`);
                    }
                    const raw = aptArrivalParseOsmMapXml(await response.text());
                    const normalized = normalizeAptArrivalGeoContext(raw, airportLat, airportLon, mapRadiusM, {stripHandoff});
                    if (!normalized) throw new Error('osm_map_geometry_incomplete');
                    normalized.source = 'osm-map';
                    normalized.osmMapRadiusM = mapRadiusM;
                    aptArrivalGeoCooldownClear(mapEndpoint);
                    if (errors.length) report('done', 'Kartendaten gefunden, weiter geht’s.');
                    return normalized;
                } catch (error) {
                    if (signal?.aborted) return null;
                    const message = error?.name === 'AbortError' ? 'timeout' : String(error?.message || error || 'error');
                    errors.push(`osm-map:${mapRadiusM}m:${message}`);
                    console.warn('[APT ARRIVAL GEO] OSM map fallback unavailable', error);
                    // Zu grosser Ausschnitt laeuft oft in die Zeitgrenze: kleiner weiterversuchen.
                    if (message === 'timeout' && mapRadiusM !== APT_ARRIVAL_OSM_MAP_RADII_M[APT_ARRIVAL_OSM_MAP_RADII_M.length - 1]) {
                        report('retry', 'OSM antwortet sehr langsam. Ich versuche einen kleineren Kartenausschnitt, bitte hab etwas Geduld …');
                        continue;
                    }
                    if (message !== 'osm_map_geometry_incomplete') aptArrivalGeoCooldownSet(mapEndpoint);
                    break;
                } finally { clearTimeout(mapTimeout); signal?.removeEventListener?.('abort', stopMap); }
            }
            return null;
        } });
        return globalThis.MissionSourceRace.open(sources, { onBetter });
    };
    const load = async state => {
        const origin = aptArrivalGeoOriginStart(cloudKey, icao);
        const errors = [];
        await null;
        // Gemeinsamer Vorrat im Worker zuerst: ein Treffer erspart OSM ganz (auch veraltet).
        const cloud = fresh ? { context: null, summary: { status: 'skipped' } } : await aptArrivalCloudGeoRead(cloudKey);
        origin.cloud = cloud.summary;
        if (cloud.context) {
            const ctx = { ...cloud.context, cloud: cloud.summary };
            origin.source = 'cloud';
            if (cloud.refreshToken) {
                // Faelliger Eintrag: dieser Pilot hat den Erneuerungsauftrag; OSM im Hintergrund.
                origin.refresh = { status: 'running', at: Date.now() };
                aptArrivalGeoOriginSave(origin);
                (async () => {
                    const bgErrors = [];
                    const renewed = await osmOpen(bgErrors, () => {}).finished;
                    origin.refresh = renewed
                        ? { status: await aptArrivalCloudGeoWrite(cloudKey, renewed, icao, cloud.refreshToken), at: Date.now(), osmSource: renewed.source }
                        : { status: 'osm_failed', at: Date.now(), errors: bgErrors.slice(0, 8) };
                    aptArrivalGeoOriginSave(origin);
                })();
            }
            aptArrivalGeoOriginSave(origin);
            store(ctx);
            return { context: ctx, errors };
        }
        const race = osmOpen(errors, (stage, text) => { if (state.foreground) aptArrivalGeoReportStatus(stage, text); },
            normalized => { origin.late = { at: Date.now(), source: normalized.source }; });
        const ended = race.finished.then(normalized => {
            origin.osm = { ok: !!normalized, errors: errors.slice(0, 8), source: normalized?.source || '', trace: race.trace };
            origin.source = normalized ? normalized.source : 'none';
            aptArrivalGeoOriginSave(origin);
            if (!normalized && prefetch && !state.foreground) aptArrivalPrefetchFailed.add(key);
            if (!normalized || fresh) return;
            // Erst die beste Antwort geht in den gemeinsamen Vorrat: der naechste Pilot bekommt diesen Platz ohne OSM.
            origin.upload = { status: 'running', at: Date.now() };
            aptArrivalCloudGeoWrite(cloudKey, normalized, icao, '').then(status => {
                origin.upload = { status, at: Date.now() };
                aptArrivalGeoOriginSave(origin);
            });
            aptArrivalGeoOriginSave(origin);
            const { saved } = store(normalized);
            if (origin.late) return Promise.resolve(saved).then(() => {
                try { window.dispatchEvent(new CustomEvent('ga-apt-arrival-geo-better', { detail: { airportLat, airportLon, source: normalized.source } })); } catch (_) {}
            });
        });
        return { race, ended, errors, origin };
    };
    if (!entry) {
        entry = { foreground: false, task: null };
        entry.task = load(entry);
        if (!fresh) {
            aptArrivalGeoContextInflight.set(key, entry);
            const own = entry, drop = () => { if (aptArrivalGeoContextInflight.get(key) === own) aptArrivalGeoContextInflight.delete(key); };
            entry.task.then(result => (result.ended ? result.ended.then(drop, drop) : drop()), drop);
        }
    }
    if (prefetch) { entry.task.catch(() => {}); return null; }
    entry.foreground = true;
    aptArrivalPrefetchFailed.delete(key);
    try {
        const { context, race, ended, errors, origin } = await entry.task;
        if (context) return context;
        if (fresh) return await race.finished;
        const normalized = await race.need({ minAgeMs: APT_ARRIVAL_FULL_ANSWER_AGE_MS, minWaitMs: 1500 });
        if (normalized) {
            origin.source = normalized.source;
            // Voll beantwortet: ended speichert und laedt hoch. Nur Ersatz: schon speichern, Overpass laeuft weiter.
            if (race.isDone()) { await ended; return normalized; }
            origin.osm = { ok: true, errors: errors.slice(0, 8), source: normalized.source, trace: race.trace, pending: true };
            aptArrivalGeoOriginSave(origin);
            store(normalized);
            return normalized;
        }
        await ended;
        aptArrivalGeoLastFailure = { key, errors, at: Date.now() };
        aptArrivalGeoReportStatus('failed', errors.every(e => e.endsWith(':cooldown'))
            ? 'OSM hat eben nicht geantwortet. Die Empfangsszene wird vorerst ohne Kartendaten geplant.'
            : 'OSM antwortet nicht. Die Empfangsszene wird vorerst ohne Kartendaten geplant.');
        return null;
    } catch (err) {
        aptArrivalGeoLastFailure = { key, errors: [String(err?.message || err || 'error')], at: Date.now() };
        return null;
    } finally { entry.foreground = false; }
}

// Vorabruf, sobald das Ziel feststeht: OSM arbeitet, waehrend die KI schreibt. Nur Daten holen, nichts entscheiden.
function prefetchAptArrivalGeoContext({ lat, lon, icao = '', strip = false } = {}) {
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) return;
    fetchAptArrivalGeoContext({ airportLat: Number(lat), airportLon: Number(lon), icao, role: strip ? 'bush_strip_handoff' : 'airport' }, { prefetch: true }).catch(() => {});
}

function aptArrivalParseOsmMapXml(xml) {
    const doc=new DOMParser().parseFromString(xml,'application/xml');
    if(doc.getElementsByTagName('parsererror').length) throw new Error('osm_map_xml_invalid');
    const nodes=new Map(), elements=[];
    const tagsOf=el=>Object.fromEntries(Array.from(el.getElementsByTagName('tag'),t=>[t.getAttribute('k'),t.getAttribute('v')]));
    for(const node of Array.from(doc.getElementsByTagName('node'))) {
        const lat=Number(node.getAttribute('lat')),lon=Number(node.getAttribute('lon'));
        if(!Number.isFinite(lat)||!Number.isFinite(lon)) throw new Error('osm_map_coordinate_invalid');
        nodes.set(node.getAttribute('id'),{lat,lon});
        const tags=tagsOf(node);
        if(tags.aeroway==='parking_position') elements.push({type:'node',id:node.getAttribute('id'),lat,lon,tags});
    }
    for(const way of Array.from(doc.getElementsByTagName('way'))) {
        const tags=tagsOf(way);
        if(!aptArrivalGeoCategory(tags)) continue;
        const geometry=Array.from(way.getElementsByTagName('nd'),nd=>nodes.get(nd.getAttribute('ref')));
        if(geometry.some(p=>!p)) throw new Error('osm_map_geometry_incomplete');
        elements.push({type:'way',id:way.getAttribute('id'),tags,geometry});
    }
    return {elements};
}

// Large airports carry thousands of buildings and roads. A coarse grid keeps
// each point check to the zones that can reach it (center, radius, buffer and
// up to APT_ARRIVAL_ZONE_GRID_CLEARANCE_M of scene clearance).
const APT_ARRIVAL_ZONE_GRID_CELL_M = 60;
const APT_ARRIVAL_ZONE_GRID_CLEARANCE_M = 25;
const aptArrivalZoneGridCache = new WeakMap();
function aptArrivalZonesNear(ctx = null, point = null, clearanceM = 0) {
    const zones = Array.isArray(ctx?.avoidZones) ? ctx.avoidZones : [];
    if (!point || zones.length < 200 || clearanceM > APT_ARRIVAL_ZONE_GRID_CLEARANCE_M - 5) return zones;
    let grid = aptArrivalZoneGridCache.get(zones);
    if (!grid) {
        const lat0 = Number(ctx.center?.lat ?? zones[0]?.center?.lat ?? point.lat);
        const cellLat = APT_ARRIVAL_ZONE_GRID_CELL_M / 111320;
        const cellLon = cellLat / Math.max(0.1, Math.cos(lat0 * Math.PI / 180));
        const cells = new Map(), always = [];
        zones.forEach((zone, index) => {
            if (!zone?.center || !Number.isFinite(Number(zone.radiusM))) { always.push(index); return; }
            const reachM = Number(zone.radiusM) + Math.max(Number(zone.bufferM || 8), 8) + APT_ARRIVAL_ZONE_GRID_CLEARANCE_M;
            const dLat = reachM / 111320, dLon = dLat * cellLon / cellLat;
            for (let a = Math.floor((zone.center.lat - dLat) / cellLat); a <= Math.floor((zone.center.lat + dLat) / cellLat); a++) {
                for (let b = Math.floor((zone.center.lon - dLon) / cellLon); b <= Math.floor((zone.center.lon + dLon) / cellLon); b++) {
                    const key = a + ':' + b;
                    if (!cells.has(key)) cells.set(key, []);
                    cells.get(key).push(index);
                }
            }
        });
        grid = { cellLat, cellLon, cells, always };
        aptArrivalZoneGridCache.set(zones, grid);
    }
    const key = Math.floor(point.lat / grid.cellLat) + ':' + Math.floor(point.lon / grid.cellLon);
    const indexes = (grid.cells.get(key) || []).concat(grid.always);
    if (grid.always.length) indexes.sort((a, b) => a - b);
    return indexes.map(i => zones[i]);
}

function aptArrivalBlockedZone(ctx = null, point = null, clearanceM = 0) {
    const p = aptArrivalRoundPoint(point);
    if (!ctx || !p) return null;
    const zones = aptArrivalZonesNear(ctx, p, clearanceM);
    const eastScale = 111320*Math.cos(p.lat*Math.PI/180);
    for (const zone of zones) {
        if (zone.center && Number.isFinite(zone.radiusM)) {
            const d = Math.hypot((zone.center.lat-p.lat)*111320,(zone.center.lon-p.lon)*eastScale);
            if (d > zone.radiusM + Number(zone.bufferM || 8) + clearanceM + 2) continue;
        }
        if (Array.isArray(zone?.polygon) && zone.polygon.length >= 4 && aptArrivalPointInPolygon(p, zone.polygon)) return zone;
        if (Array.isArray(zone?.polygon) && zone.polygon.length >= 4
            && aptArrivalPointLineDistanceM(p, zone.polygon) <= Number(zone.bufferM || 6) + clearanceM) return zone;
        if (Array.isArray(zone?.line) && zone.line.length >= 2 && aptArrivalPointLineDistanceM(p, zone.line) <= Number(zone.bufferM || 8) + clearanceM) return zone;
    }
    return null;
}

// Released areas: a mapped apron and the zone in front of a hangar are places
// where vehicles and people normally stand. There only the runway surface,
// buildings and (on an apron) the taxiway centre block; lanes, service roads or
// taxiways mapped across a hangar front do not.
const APT_ARRIVAL_HANGAR_FRONT_DEPTH_M = 40;
const APT_ARRIVAL_GA_PATTERN = /general\s*aviation|allgemeine\s*luftfahrt|\bGAT\b|business\s*aviation|\bFBO\b|executive\s*aviation/i;
const APT_ARRIVAL_APRON_TAXIWAY_CLEARANCE_M = 4;

function aptArrivalZoneGeometry(zone = null) {
    return Array.isArray(zone?.polygon) && zone.polygon.length >= 4 ? zone.polygon : (zone?.line || []);
}

// Hangars and runways are indexed once per geometry context; candidate search
// evaluates many points against the same context.
const aptArrivalReleaseIndexCache = new WeakMap();
function aptArrivalReleaseIndex(ctx = null) {
    if (!ctx || typeof ctx !== 'object') return { runways: [], hangars: [] };
    const cached = aptArrivalReleaseIndexCache.get(ctx);
    if (cached) return cached;
    const runways = (ctx.avoidZones || []).filter(z => z.type === 'runway')
        .map(zone => ({ zone, geometry: aptArrivalZoneGeometry(zone) })).filter(r => r.geometry.length >= 2);
    const runwayDistanceM = point => runways.length
        ? Math.min(...runways.map(r => aptArrivalPointLineDistanceM(point, r.geometry))) : null;
    const boundaries = Array.isArray(ctx.airportBoundaries) ? ctx.airportBoundaries : [];
    const hangars = (ctx.avoidZones || []).filter(z => z.type === 'building' && z.buildingType === 'hangar'
        && Array.isArray(z.polygon) && z.polygon.length >= 4
        && (!boundaries.length || boundaries.some(b => aptArrivalPointInPolygon(z.center || z.polygon[0], b.polygon))))
        .map(zone => {
            const lats = zone.polygon.map(p => p.lat), lons = zone.polygon.map(p => p.lon);
            const padLat = APT_ARRIVAL_HANGAR_FRONT_DEPTH_M / 111320;
            const padLon = padLat / Math.max(0.1, Math.cos(lats[0] * Math.PI / 180));
            return { zone, runwayM: runwayDistanceM(zone.center || zone.polygon[0]),
                box: [Math.min(...lats) - padLat, Math.max(...lats) + padLat, Math.min(...lons) - padLon, Math.max(...lons) + padLon] };
        });
    const taxiways = (ctx.avoidZones || []).filter(z => z.type === 'taxiway')
        .map(zone => aptArrivalZoneGeometry(zone)).filter(g => g.length >= 2);
    const taxiwayDistanceM = point => taxiways.length
        ? Math.min(...taxiways.map(g => aptArrivalPointLineDistanceM(point, g))) : null;
    // General aviation anchors (GAT, GA aprons/stands, FBO or business aviation
    // operators): at larger airports pickups belong to this area.
    const gaText = t => [t?.name, t?.shortName, t?.ref, t?.operator].filter(Boolean).join(' ');
    const isGa = t => APT_ARRIVAL_GA_PATTERN.test(gaText(t)) || /^GA\s*\d*$/i.test(String(t?.ref || '').trim());
    const gaAnchors = [
        ...(ctx.avoidZones || []).filter(z => z.type === 'building' && isGa(z.tags))
            .map(z => ({ polygon: z.polygon, line: z.line })),
        ...(ctx.aprons || []).filter(a => isGa(a.tags)).map(a => ({ polygon: a.polygon })),
        ...(ctx.parkingPositions || []).filter(p => isGa(p.tags)).map(p => ({ point: { lat: p.lat, lon: p.lon } }))
    ];
    const gaDistanceM = point => {
        if (!gaAnchors.length || !point) return null;
        return Math.min(...gaAnchors.map(a => {
            if (a.point) return aptArrivalNavM(point.lat, point.lon, a.point.lat, a.point.lon)?.distM ?? Infinity;
            if (Array.isArray(a.polygon) && a.polygon.length >= 4) {
                return aptArrivalPointInPolygon(point, a.polygon) ? 0 : aptArrivalPointLineDistanceM(point, a.polygon);
            }
            return Array.isArray(a.line) && a.line.length >= 2 ? aptArrivalPointLineDistanceM(point, a.line) : Infinity;
        }));
    };
    const index = { runways, hangars, runwayDistanceM, taxiwayDistanceM, gaAnchors, gaDistanceM };
    aptArrivalReleaseIndexCache.set(ctx, index);
    return index;
}

function aptArrivalRunwayDistanceM(ctx = null, point = null) {
    if (!point) return null;
    return aptArrivalReleaseIndex(ctx).runwayDistanceM(point);
}

function aptArrivalHangars(ctx = null) {
    return aptArrivalReleaseIndex(ctx).hangars.map(h => h.zone);
}

// The door is not mapped. The runway-facing side is taken as the front; the
// land side towards public roads stays excluded.
function aptArrivalHangarFrontOf(ctx = null, point = null) {
    const p = aptArrivalRoundPoint(point);
    if (!p) return null;
    const index = aptArrivalReleaseIndex(ctx);
    let pointRunwayM;
    for (const { zone: hangar, box, runwayM } of index.hangars) {
        if (p.lat < box[0] || p.lat > box[1] || p.lon < box[2] || p.lon > box[3]) continue;
        if (aptArrivalPointInPolygon(p, hangar.polygon)) continue;
        if (aptArrivalPointLineDistanceM(p, hangar.polygon) > APT_ARRIVAL_HANGAR_FRONT_DEPTH_M) continue;
        if (pointRunwayM === undefined) pointRunwayM = index.runwayDistanceM(p);
        if (pointRunwayM === null || runwayM === null || pointRunwayM < runwayM - 2) return hangar;
    }
    return null;
}

function aptArrivalReleasedArea(ctx = null, point = null) {
    const hangar = aptArrivalHangarFrontOf(ctx, point);
    if (hangar) return { kind: 'hangar_front', zone: hangar };
    const apron = (ctx?.aprons || []).find(a => aptArrivalPointInPolygon(point, a.polygon));
    return apron ? { kind: 'apron', zone: apron } : null;
}

function aptArrivalReleasedAreaBlock(ctx = null, point = null, clearanceM = 0, kind = 'apron') {
    const eastScale = 111320 * Math.cos(Number(point?.lat) * Math.PI / 180);
    for (const zone of aptArrivalZonesNear(ctx, point, clearanceM)) {
        if (zone.type !== 'runway' && zone.type !== 'building' && !(zone.type === 'taxiway' && kind === 'apron')) continue;
        if (zone.center && Number.isFinite(Number(zone.radiusM))) {
            const marginM = (zone.type === 'runway' ? (Number(zone.widthM) > 0 ? Number(zone.widthM) / 2 : 10) + 3 : 4) + clearanceM + 2;
            if (Math.hypot((zone.center.lat - point.lat) * 111320, (zone.center.lon - point.lon) * eastScale) > Number(zone.radiusM) + marginM) continue;
        }
        const geometry = aptArrivalZoneGeometry(zone);
        if (!geometry.length) continue;
        if (zone.type === 'runway') {
            const halfWidthM = Number(zone.widthM) > 0 ? Number(zone.widthM) / 2 : 10;
            if (aptArrivalPointLineDistanceM(point, geometry) <= halfWidthM + 3 + clearanceM) return zone;
        } else if (zone.type === 'building') {
            if ((Array.isArray(zone.polygon) && zone.polygon.length >= 4 && aptArrivalPointInPolygon(point, zone.polygon))
                || aptArrivalPointLineDistanceM(point, geometry) <= 1.5 + clearanceM) return zone;
        } else if (zone.type === 'taxiway' && kind === 'apron') {
            if (aptArrivalPointLineDistanceM(point, geometry) <= APT_ARRIVAL_APRON_TAXIWAY_CLEARANCE_M + clearanceM) return zone;
        }
    }
    return null;
}

// One scene point: released areas use their own rule, everything else keeps the
// conservative blocker buffers and, for a chosen surface, its outline.
function aptArrivalScenePointIssue(ctx = null, point = null, radiusM = 0, surface = null) {
    if (!point) return { outside: true };
    const released = aptArrivalReleasedArea(ctx, point);
    if (released) {
        const zone = aptArrivalReleasedAreaBlock(ctx, point, radiusM, released.kind);
        return zone ? { zone } : null;
    }
    const zone = aptArrivalBlockedZone(ctx, point, radiusM);
    if (zone) return { zone };
    if (surface && (!aptArrivalPointInPolygon(point, surface.polygon)
        || aptArrivalPointLineDistanceM(point, surface.polygon) <= radiusM)) return { outside: true };
    return null;
}

function aptArrivalScenePoints(point, plan = {}, heading = plan.hdg) {
    return [{ point, radiusM: 2 }].concat((plan.items || []).map(item => ({
        point: offsetAptArrivalLatLon(point.lat, point.lon, heading, Number(item.forwardM || 0), Number(item.rightM || 0)),
        radiusM: /^vehicle\./.test(item.role || '') || /vehicle/.test(item.kind || '') ? 5
            : (/^person\./.test(item.role || '') || /person/.test(item.kind || '') ? 1.5 : 3)
    })));
}

function aptArrivalSceneFits(ctx, point, plan = {}, apron = null) {
    if (!point) return false;
    return aptArrivalScenePoints(point, plan).every(({ point: p, radiusM }) => p
        && !aptArrivalScenePointIssue(ctx, p, radiusM, apron));
}

// Spots in front of hangars, best first: about 10 m from the wall, near the
// operating area (apron), not hugging the runway, fitting the mission context.
function aptArrivalHangarFrontCandidates(ctx = {}, plan = {}) {
    const hangars = aptArrivalReleaseIndex(ctx).hangars
        .sort((a, b) => Number(a.zone.distM ?? 999999) - Number(b.zone.distM ?? 999999)).slice(0, 16);
    const out = [];
    const stepM = 5;
    const index = aptArrivalReleaseIndex(ctx);
    const narratives = new Map();
    const narrativeOf = hangar => {
        if (!narratives.has(hangar.id)) narratives.set(hangar.id, aptArrivalNarrativeScore(plan, hangar, 'osm_hangar_front'));
        return narratives.get(hangar.id);
    };
    const medical = String(plan?.role || '').toLowerCase() === 'medical_handoff';
    for (const { zone: hangar, box } of hangars) {
        const eastScale = 111320 * Math.cos(hangar.polygon[0].lat * Math.PI / 180);
        const front = [];
        for (let lat = box[0]; lat <= box[1]; lat += stepM / 111320) {
            for (let lon = box[2]; lon <= box[3]; lon += stepM / eastScale) {
                const point = aptArrivalRoundPoint({ lat, lon });
                if (aptArrivalHangarFrontOf(ctx, point)?.id !== hangar.id) continue;
                // The spot belongs to the nearest hangar; its operator decides the fit
                // (a front zone often reaches the neighbouring hangar's door).
                let nearest = hangar, hangarM = aptArrivalPointLineDistanceM(point, hangar.polygon);
                for (const other of index.hangars) {
                    const b = other.box;
                    if (other.zone === hangar || point.lat < b[0] || point.lat > b[1] || point.lon < b[2] || point.lon > b[3]) continue;
                    const d = aptArrivalPointLineDistanceM(point, other.zone.polygon);
                    if (d < hangarM) { nearest = other.zone; hangarM = d; }
                }
                const narrative = narrativeOf(nearest);
                const onApron = (ctx.aprons || []).some(a => aptArrivalPointInPolygon(point, a.polygon));
                const apronM = onApron ? 0 : ((ctx.aprons || []).length
                    ? Math.min(...ctx.aprons.map(a => aptArrivalPointLineDistanceM(point, a.polygon))) : 150);
                const runwayM = index.runwayDistanceM(point);
                const taxiwayM = index.taxiwayDistanceM(point);
                const emergency = !medical && narrative.hits.includes('emergency_service');
                const gaM = index.gaDistanceM(point);
                // Reachable from the movement area: on the apron and close to a taxiway.
                const score = Math.abs(hangarM - 10) * 0.6 + Math.min(apronM, 150) * 0.3
                    + Math.min(taxiwayM ?? 100, 100) * 0.4 - Math.min(runwayM ?? 120, 120) * 0.05
                    + narrative.adjustmentM * 0.2 + (emergency ? 80 : 0)
                    + (gaM === null ? 0 : Math.min(gaM, 400) * 0.15);
                front.push({ point, hangar: nearest, narrative, hangarM, runwayM, taxiwayM, score });
            }
        }
        // The full scene check is the expensive part: test the best-rated
        // points first and stop once this hangar has enough fitting spots.
        front.sort((a, b) => a.score - b.score);
        const found = [];
        for (const f of front.slice(0, 160)) {
            if (found.some(p => aptArrivalNavM(p.lat, p.lon, f.point.lat, f.point.lon)?.distM < 12)) continue;
            if (!aptArrivalSceneFits(ctx, f.point, plan, null)) continue;
            found.push(f.point);
            out.push({ lat: f.point.lat, lon: f.point.lon, source: 'osm_hangar_front', sourceId: f.hangar.id,
                name: f.hangar.tags?.name || f.hangar.tags?.operator || 'hangar', contextMatch: f.narrative.hits,
                hangarM: Math.round(f.hangarM), runwayM: f.runwayM === null ? null : Math.round(f.runwayM),
                taxiwayM: f.taxiwayM === null ? null : Math.round(f.taxiwayM), score: f.score });
            if (found.length >= 6) break;
        }
    }
    out.sort((a, b) => a.score - b.score);
    // Offer the composer distinct spots rather than neighbouring grid points.
    const distinct = [];
    for (const c of out) {
        if (!distinct.some(d => aptArrivalNavM(d.lat, d.lon, c.lat, c.lon)?.distM < 12)) distinct.push(c);
        if (distinct.length >= 24) break;
    }
    return distinct;
}

function aptArrivalSurfaceCandidates(ctx = {}, plan = {}) {
    const buildings = (ctx.avoidZones || []).filter(zone => zone.type === 'building');
    const surfaces = [...(ctx.aprons || []).map(a => ({ ...a, type: 'apron' })), ...(ctx.surfaces || [])];
    const out = [];
    for (const surface of surfaces) {
        if (surface.tags?.access === 'no') continue;
        const source = `osm_${surface.type}`;
        for (const point of aptArrivalApronCandidatePoints(surface)) {
            const inAirport = (ctx.airportBoundaries || []).some(a => aptArrivalPointInPolygon(point, a.polygon));
            let nearby = null;
            const eastScale = 111320*Math.cos(point.lat*Math.PI/180);
            for (const building of buildings) {
                if (building.center && Math.hypot((building.center.lat-point.lat)*111320,
                    (building.center.lon-point.lon)*eastScale) > Number(building.radiusM || 0)+150) continue;
                const distanceM=aptArrivalPointLineDistanceM(point,building.polygon || building.line || []);
                if(!nearby || distanceM<nearby.distanceM) nearby={building,distanceM};
            }
            // An arbitrary town meadow/parking lot is not an airport handoff site.
            if (surface.type !== 'apron' && !inAirport
                && !(nearby?.building.buildingType === 'hangar' && nearby.distanceM <= 120)
                && !ctx.stripHandoff) continue;
            if (!aptArrivalSceneFits(ctx, point, plan, surface)) continue;
            out.push({ lat: point.lat, lon: point.lon, source, sourceId: surface.id,
                name: surface.name || surface.type,
                surface: surface.tags?.surface || 'unknown',
                nearBuilding: nearby && nearby.distanceM <= 150 ? {
                    id: nearby.building.id, name: nearby.building.name, type: nearby.building.buildingType,
                    distanceM: Math.round(nearby.distanceM) } : null,
                score: Number(aptArrivalNavM(plan.airportLat, plan.airportLon, point.lat, point.lon)?.distM || 0)
                    + (surface.type === 'apron' ? 0 : 100)
                    + Math.min(150, nearby?.distanceM ?? 150) });
        }
    }
    return out.sort((a,b) => a.score - b.score);
}

function aptArrivalPlacementSurface(ctx, candidate) {
    return [...(ctx?.aprons || []), ...(ctx?.surfaces || [])].find(a => a.id === candidate?.sourceId)
        || (candidate?.source === 'osm_parking_position' ? aptArrivalContainingApron(ctx,candidate) : null);
}

function aptArrivalComposerGeometry(ctx = {}, plan = {}) {
    const local = p => ({ eastM: Math.round((p.lon-Number(plan.airportLon))*111320*Math.cos(Number(plan.airportLat)*Math.PI/180)),
        northM: Math.round((p.lat-Number(plan.airportLat))*111320) });
    const candidates = plan.placementCandidates || {};
    const points = [...(candidates.hangarFront || []), ...(candidates.parking || []), ...(candidates.apron || []), ...(candidates.surface || [])];
    const ids = new Set(points.map(p => p.sourceId));
    const hangarIds = new Set((candidates.hangarFront || []).map(p => p.sourceId));
    return { schema: 'apt-arrival-composer.v2', source: ctx.source || '', summary: ctx.summary || '',
        origin: { lat: plan.airportLat, lon: plan.airportLon },
        axes: 'eastM/northM ab Flughafenbezug; bei headingDeg=0 gilt forwardM=northM, rightM=eastM',
        areas: [...(ctx.aprons || []).map(a=>({...a,type:'apron'})), ...(ctx.surfaces || [])]
            .filter(a=>ids.has(a.id)).map(a=>({ id:a.id, type:a.type, name:a.name,
                surface:a.tags?.surface || 'unknown', polygonMeters:a.polygon.map(local) })),
        hangars: aptArrivalHangars(ctx).filter(h => hangarIds.has(h.id)).map(h => ({ id:h.id, name:h.tags?.name || '',
            operator:h.tags?.operator || '', polygonMeters:h.polygon.map(local),
            frontZone:`bahnseitig bis ${APT_ARRIVAL_HANGAR_FRONT_DEPTH_M} m vor der Wand; freigegeben, auch wenn Rollweg oder Wege darueber kartiert sind` })),
        releasedAreas: 'Vorfeld: frei bis 4 m zur Rollweg-Mitte. Hangar-Vorzone: frei. Gesperrt bleiben Bahnflaeche und Gebaeude.',
        generalAviation: aptArrivalReleaseIndex(ctx).gaAnchors.length
            ? 'Kartierter General-Aviation-Bereich (GAT/GA-Vorfeld/FBO) vorhanden; Kandidaten sind nach Naehe dazu sortiert. Abholungen dort bevorzugen.'
            : 'Kein General-Aviation-Bereich kartiert.',
        blockers: (ctx.avoidZones || []).filter(z=>points.some(p=>
            !z.center || aptArrivalNavM(p.lat,p.lon,z.center.lat,z.center.lon)?.distM <= Number(z.radiusM || 0)+Number(z.bufferM || 8)+90))
            .slice(0,48).map(z=>({ id:z.id, type:z.type, name:z.name, bufferM:z.bufferM,
                polygonMeters:(z.polygon || []).map(local), lineMeters:(z.line || []).map(local) })),
        note: 'Kartierte Nutzung und Gebaeude belegen keine freie Belegung oder befahrbare Zufahrt. Der finale Plan wird gegen die vollstaendige gespeicherte Geometrie geprueft.' };
}

function aptArrivalFinalPlacementIssues(plan = null) {
    if (!plan?.placementGeometry) return [];
    if (!Number.isFinite(Number(plan.lat)) || !Number.isFinite(Number(plan.lon))) return ['ungueltiger Anker'];
    const ctx = plan.placementGeometry;
    const selected = { lat:plan.lat,lon:plan.lon,source:plan.source,sourceId: plan.osmPlacement?.sourceId || plan.snapStatus?.sourceId };
    const surface = aptArrivalPlacementSurface(ctx, selected);
    if (!['osm_parking_position','osm_runway_side','osm_hangar_front'].includes(plan.source) && !surface) return ['gewaehlte Stellflaeche fehlt'];
    const issues = [];
    for (const [i, entry] of aptArrivalScenePoints({ lat: plan.lat, lon: plan.lon }, plan).entries()) {
        const issue = aptArrivalScenePointIssue(ctx, entry.point, entry.radiusM, surface);
        const label = i ? plan.items[i-1].kind : 'Anker';
        if (issue?.zone) issues.push(`${label}: Abstand zu ${issue.zone.type} (${issue.zone.name || issue.zone.id || ''}) zu klein`);
        else if (issue?.outside) issues.push(`${label}: ausserhalb der gewaehlten Stellflaeche`);
    }
    const items=plan.items || [],vehicle=items.find(i=>i.kind==='arrival_vehicle');
    for(let i=0;i<items.length;i++) {
        for(let j=0;j<i;j++) if(Math.hypot(Number(items[i].forwardM||0)-Number(items[j].forwardM||0),
            Number(items[i].rightM||0)-Number(items[j].rightM||0))<1) issues.push(`${items[i].kind}: Aufstellpunkt mit ${items[j].kind} ueberlagert`);
        if(vehicle && items[i].departWithPickupVehicle && Math.hypot(Number(items[i].forwardM||0)-Number(vehicle.forwardM||0),
            Number(items[i].rightM||0)-Number(vehicle.rightM||0))>45) issues.push(`${items[i].kind}: Gehweg zum Abholfahrzeug ist zu lang`);
    }
    return issues;
}

function finalizeAptArrivalComposerPlan(plan) {
    if (!plan?.placementGeometry) return plan;
    const issues = aptArrivalFinalPlacementIssues(plan);
    if (issues.length) throw new Error(`apt_arrival_scene_invalid: ${issues.join('; ')}`);
    const candidates = plan.placementCandidates || {};
    const ctx = plan.placementGeometry;
    const fits = c => aptArrivalSceneFits(ctx, c, plan, aptArrivalPlacementSurface(ctx,c));
    const selected = { lat: plan.lat, lon: plan.lon, source: plan.source,
        sourceId: plan.osmPlacement?.sourceId || plan.snapStatus?.sourceId || '', name: plan.snapStatus?.name || '' };
    return { ...plan,
        placementCandidates: {
            selected: [selected],
            parking: (candidates.parking || []).filter(fits),
            apron: (candidates.apron || []).filter(fits),
            surface: (candidates.surface || []).filter(fits),
            hangarFront: (candidates.hangarFront || []).filter(fits)
        },
        snapStatus: { ...(plan.snapStatus || {}), status: 'resolved', spawnAllowed: true,
            finalLayoutValidated: true, validatedAt: Date.now() }
    };
}

function aptArrivalRunwayAxis(zone = null) {
    const raw = Array.isArray(zone?.polygon) && zone.polygon.length >= 4
        ? zone.polygon.slice(0, -1)
        : (Array.isArray(zone?.line) ? zone.line : []);
    const points = raw.map(aptArrivalRoundPoint).filter(Boolean);
    if (points.length < 2) return null;
    let best = null;
    for (let i = 0; i < points.length - 1; i++) {
        for (let j = i + 1; j < points.length; j++) {
            const nav = aptArrivalNavM(points[i].lat, points[i].lon, points[j].lat, points[j].lon);
            if (!nav || !Number.isFinite(nav.distM) || nav.distM <= Number(best?.lengthM || 0)) continue;
            best = {
                start: points[i],
                end: points[j],
                lengthM: nav.distM,
                hdg: nav.bearingDeg
            };
        }
    }
    if (!best || best.lengthM < 20) return null;
    const center = aptArrivalRoundPoint(zone?.center)
        || aptArrivalGeoCentroid(points)
        || offsetAptArrivalLatLon(best.start.lat, best.start.lon, best.hdg, best.lengthM / 2, 0);
    if (!center) return null;
    let halfWidthM = 0;
    points.forEach(point => {
        const nav = aptArrivalNavM(center.lat, center.lon, point.lat, point.lon);
        if (!nav || !Number.isFinite(nav.distM) || !Number.isFinite(nav.bearingDeg)) return;
        const deltaRad = (nav.bearingDeg - best.hdg) * Math.PI / 180;
        halfWidthM = Math.max(halfWidthM, Math.abs(Math.sin(deltaRad) * nav.distM));
    });
    return {
        ...best,
        center,
        halfWidthM
    };
}

function pickAptArrivalBushRunwaySidePlacement(ctx = null, plan = null) {
    if (!ctx || typeof ctx !== 'object' || !plan) return null;
    if (!/^bush_strip_/.test(String(plan.role || '').toLowerCase())) return null;
    const runwayZones = (Array.isArray(ctx.avoidZones) ? ctx.avoidZones : [])
        .filter(zone => String(zone?.type || '').toLowerCase() === 'runway')
        .sort((a, b) => Number(a?.distM ?? 999999) - Number(b?.distM ?? 999999));
    const candidates = [];
    const buildings = (Array.isArray(ctx.avoidZones) ? ctx.avoidZones : []).filter(zone => zone?.type === 'building');
    runwayZones.forEach(zone => {
        const axis = aptArrivalRunwayAxis(zone);
        if (!axis) return;
        const clearanceM = Math.max(
            52,
            Math.min(110, Number(zone?.bufferM || 45) + 12),
            Number(axis.halfWidthM || 0) + Number(zone?.bufferM || 45) + 16
        );
        // Search along both sides instead of four fixed points: creeks, tracks
        // or service roads often block one exact spot. Never on the extended
        // centreline, only abeam the runway.
        const endInsetM = Math.min(60, axis.lengthM * 0.2);
        for (let insetM = endInsetM; insetM <= axis.lengthM / 2; insetM += 20) {
            [1, -1].forEach(end => [1, -1].forEach(side => {
                for (let lateralM = clearanceM; lateralM <= clearanceM + 60; lateralM += 5) {
                    const alongM = end * (axis.lengthM / 2 - insetM);
                    const point = offsetAptArrivalLatLon(axis.center.lat, axis.center.lon, axis.hdg, alongM, side * lateralM);
                    if (!point) continue;
                    const items = (Array.isArray(plan.items) ? plan.items : []).map(item => ({
                        ...item,
                        rightM: side * Math.abs(Number.isFinite(Number(item?.rightM)) ? Number(item.rightM) : 0)
                    }));
                    const blocked = aptArrivalScenePoints(point, { ...plan, hdg: axis.hdg, items })
                        .map(entry => aptArrivalBlockedZone(ctx, entry.point, entry.radiusM)).find(Boolean) || null;
                    if (blocked) continue;
                    // Right at the edge of the runway clearance, by a hut or
                    // station where people actually wait; near the end otherwise.
                    const buildingM = buildings.length
                        ? Math.min(...buildings.map(b => aptArrivalPointLineDistanceM(point, aptArrivalZoneGeometry(b)))) : null;
                    candidates.push({
                        point: aptArrivalRoundPoint(point),
                        hdg: Math.round(axis.hdg),
                        items,
                        side,
                        clearanceM: Math.round(lateralM),
                        runwayName: String(zone?.name || ''),
                        runwayLengthM: Math.round(axis.lengthM),
                        end,
                        endInsetM: Math.round(insetM),
                        buildingM: buildingM === null ? null : Math.round(buildingM),
                        // Ties (no buildings) keep the previous choice: the end/side
                        // closest to the planned representative point.
                        score: (lateralM - clearanceM) * 1.5 + (buildingM === null ? 0 : Math.min(buildingM, 400) * 0.4) + insetM * 0.05
                            + (Number(aptArrivalNavM(point.lat, point.lon, Number(plan.lat), Number(plan.lon))?.distM) || 0) * 0.02
                    });
                    break;
                }
            }));
        }
    });
    candidates.sort((a, b) => a.score - b.score);
    if (!candidates.length) return null;
    const best = candidates[0];
    return {
        source: 'osm_runway_side',
        anchorType: 'osm_runway_side',
        point: best.point,
        hdg: best.hdg,
        items: best.items,
        confidence: 0.68,
        reason: 'bush_strip_runway_axis_side_clearance_near_end',
        sourceId: best.runwayName || '',
        name: best.runwayName || 'Runway side',
        contextMatch: ['runway_axis', `clearance_${best.clearanceM}m`].concat(best.buildingM !== null && best.buildingM <= 80 ? ['by_building'] : []),
        counts: {
            parking: Array.isArray(ctx.parkingPositions) ? ctx.parkingPositions.length : 0,
            aprons: Array.isArray(ctx.aprons) ? ctx.aprons.length : 0,
            avoidZones: Array.isArray(ctx.avoidZones) ? ctx.avoidZones.length : 0
        },
        alternates: {
            runwaySide: candidates.filter((candidate, index) => !candidates.slice(0, index).some(other =>
                aptArrivalNavM(other.point.lat, other.point.lon, candidate.point.lat, candidate.point.lon)?.distM < 12)).slice(0, 4).map(candidate => ({
                lat: candidate.point.lat,
                lon: candidate.point.lon,
                source: 'osm_runway_side',
                runwayName: candidate.runwayName,
                clearanceM: candidate.clearanceM,
                runwayEnd: candidate.end,
                endInsetM: candidate.endInsetM,
                side: candidate.side
            }))
        }
    };
}

function aptArrivalContainingApron(ctx = null, point = null) {
    const p = aptArrivalRoundPoint(point);
    if (!ctx || !p) return null;
    return (Array.isArray(ctx.aprons) ? ctx.aprons : []).find(apron => aptArrivalPointInPolygon(p, apron.polygon)) || null;
}

function aptArrivalApronCandidatePoints(apron = null) {
    const polygon = Array.isArray(apron?.polygon) ? apron.polygon : [];
    const centroid = aptArrivalGeoCentroid(polygon) || apron?.center || null;
    const out = [];
    if (centroid) out.push(centroid);
    const vertices = polygon.slice(0, -1);
    const stride = Math.max(1, Math.floor(vertices.length / 18));
    for (let i = 0; i < vertices.length; i += stride) {
        const v = vertices[i];
        if (!v || !centroid) continue;
        out.push({
            lat: centroid.lat + (Number(v.lat) - centroid.lat) * 0.35,
            lon: centroid.lon + (Number(v.lon) - centroid.lon) * 0.35
        });
    }
    // Centroids alone miss concave or large aprons. Offer real interior points.
    if (vertices.length) {
        const lats = vertices.map(p => p.lat), lons = vertices.map(p => p.lon);
        const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLon = Math.min(...lons), maxLon = Math.max(...lons);
        const rows = Math.max(1, Math.min(20, Math.ceil((maxLat-minLat)*111320/12)));
        const cols = Math.max(1, Math.min(20, Math.ceil((maxLon-minLon)*111320*Math.cos(minLat*Math.PI/180)/12)));
        for (let row=0; row<rows; row++) for (let col=0; col<cols; col++) {
            const p = { lat: minLat+(maxLat-minLat)*(row+0.5)/rows, lon: minLon+(maxLon-minLon)*(col+0.5)/cols };
            if (aptArrivalPointInPolygon(p, polygon)) out.push(p);
        }
    }
    return out.map(aptArrivalRoundPoint).filter(Boolean);
}

function aptArrivalNarrativeScore(plan = null, candidate = null, source = '') {
    const role = String(plan?.role || '').toLowerCase();
    const haystack = [
        candidate?.name,
        candidate?.sourceId,
        candidate?.tags?.summary,
        candidate?.tags?.name,
        candidate?.tags?.ref,
        candidate?.tags?.operator,
        candidate?.tags?.service,
        candidate?.tags?.parking,
        candidate?.tags?.access
    ].filter(Boolean).join(' ').toLowerCase();
    let bonusM = 0;
    let penaltyM = 0;
    const hits = [];
    const hit = (label, re, bonus = 0, penalty = 0) => {
        if (!re.test(haystack)) return;
        hits.push(label);
        bonusM += bonus;
        penaltyM += penalty;
    };
    if (source === 'osm_parking_position') {
        bonusM += 70;
        hits.push('parking_position');
    }
    if (role === 'medical_handoff') {
        hit('medical_or_emergency', /medical|medizin|ambulance|rettung|rescue|emergency|hospital|clinic|helipad|heli/, 140);
        hit('general_apron', /ga|general|visitor|terminal|apron|parking|stand/, 45);
        hit('maintenance_or_fuel', /fuel|maintenance|workshop|run.?up|holding|engine/, 0, 80);
    } else if (role === 'cargo_handoff') {
        hit('cargo_or_logistics', /cargo|fracht|freight|logistic|delivery|courier|goods|hangar|service/, 130);
        hit('vehicle_access', /parking|stand|apron|access|service|delivery/, 55);
        hit('passenger_terminal', /terminal|visitor|club/, 15);
        hit('fuel_or_runup', /fuel|run.?up|holding|engine/, 0, 90);
    } else if (role === 'animal_handoff') {
        hit('quiet_or_club', /club|visitor|ga|general|parking|stand|apron|hangar|service/, 115);
        hit('animal_context', /animal|tier|veterinary|veterinaer|rescue|verein/, 160);
        hit('fuel_or_runup', /fuel|run.?up|holding|engine/, 0, 110);
    } else if (role === 'media_pickup') {
        hit('visitor_or_terminal', /visitor|terminal|club|ga|general|parking|stand|apron/, 115);
        hit('media_context', /media|press|presse|tv|news|crew/, 150);
        hit('cargo_or_fuel', /cargo|freight|fuel|maintenance|run.?up|holding/, 0, 70);
    } else if (role === 'tour_pickup') {
        hit('visitor_or_club', /visitor|terminal|club|ga|general|parking|stand|apron/, 130);
        hit('industrial', /cargo|freight|fuel|maintenance|run.?up|holding/, 0, 80);
    } else {
        hit('ga_or_club', /club|ga|general|visitor|parking|stand|apron/, 100);
        hit('utility_bad_fit', /fuel|run.?up|holding|engine/, 0, 70);
    }
    if (role !== 'medical_handoff') hit('emergency_service', /luftrettung|drf|rettung|rescue|polizei|police|feuerwehr|fire.?brigade/, 0, 90);
    if (!haystack.trim()) penaltyM += 20;
    return {
        adjustmentM: Math.max(-180, Math.min(160, penaltyM - bonusM)),
        hits: hits.slice(0, 5)
    };
}

function pickAptArrivalOsmPlacement(ctx = null, plan = null) {
    if (!ctx || typeof ctx !== 'object' || !plan) return null;
    const airportLat = Number(plan.airportLat);
    const airportLon = Number(plan.airportLon);
    const baseHdg = Number.isFinite(Number(plan.hdg)) ? Number(plan.hdg) : 0;
    const parking = Array.isArray(ctx.parkingPositions) ? ctx.parkingPositions : [];
    const apronCount = Array.isArray(ctx.aprons) ? ctx.aprons.length : 0;
    const parkingCandidates = parking.map(p => {
        const point = aptArrivalRoundPoint(p);
        const apron = aptArrivalContainingApron(ctx, point);
        const blocked = !aptArrivalSceneFits(ctx, point, plan, apron);
        const distM = aptArrivalReleaseIndex(ctx).gaDistanceM(point) ?? aptArrivalNavM(airportLat, airportLon, point?.lat, point?.lon)?.distM;
        const narrative = aptArrivalNarrativeScore(plan, p, 'osm_parking_position');
        return {
            point,
            sourceId: p.id || '',
            name: p.name || p.tags?.ref || '',
            tags: p.tags || {},
            blocked,
            apron,
            contextMatch: narrative.hits,
            score: (Number.isFinite(distM) ? distM : 999999) + (apron ? 0 : 180) + narrative.adjustmentM + (blocked ? 999999 : 0)
        };
    }).filter(c => c.point && !c.blocked).sort((a, b) => a.score - b.score);
    const apronCandidates = [];
    (Array.isArray(ctx.aprons) ? ctx.aprons : []).forEach(apron => {
        aptArrivalApronCandidatePoints(apron).forEach(point => {
            if (!aptArrivalPointInPolygon(point, apron.polygon)) return;
            if (!aptArrivalSceneFits(ctx, point, plan, apron)) return;
            // With a mapped GA area the distance to it replaces the airport reference.
            const distM = aptArrivalReleaseIndex(ctx).gaDistanceM(point) ?? aptArrivalNavM(airportLat, airportLon, point.lat, point.lon)?.distM;
            const narrative = aptArrivalNarrativeScore(plan, apron, 'osm_apron');
            apronCandidates.push({
                point,
                sourceId: apron.id || '',
                name: apron.name || '',
                tags: apron.tags || {},
                contextMatch: narrative.hits,
                score: (Number.isFinite(distM) ? distM : 999999) + narrative.adjustmentM
            });
        });
    });
    apronCandidates.sort((a, b) => a.score - b.score);
    const alternates = {
        parking: parkingCandidates.slice(0, 24).map(c => ({
            lat: c.point.lat,
            lon: c.point.lon,
            sourceId: c.sourceId || '',
            name: c.name || '',
            source: 'osm_parking_position',
            contextMatch: Array.isArray(c.contextMatch) ? c.contextMatch : []
        })),
        apron: apronCandidates.slice(0, 18).map(c => ({
            lat: c.point.lat,
            lon: c.point.lon,
            sourceId: c.sourceId || '',
            name: c.name || '',
            source: 'osm_apron',
            contextMatch: Array.isArray(c.contextMatch) ? c.contextMatch : []
        }))
    };
    const surfaceCandidates = aptArrivalSurfaceCandidates({ ...ctx, aprons: [] }, plan);
    const perSurface = new Map();
    alternates.surface = surfaceCandidates.filter(c => {
        if (c.source === 'osm_apron') return false;
        const count = perSurface.get(c.sourceId) || 0;
        perSurface.set(c.sourceId,count+1);
        return count < 6;
    }).slice(0, 24);
    const hangarFront = aptArrivalHangarFrontCandidates(ctx, plan);
    alternates.hangarFront = hangarFront.map(({ score, hangarM, runwayM, taxiwayM, ...c }) => c);
    if (hangarFront.length) {
        const best = hangarFront[0];
        return { source: 'osm_hangar_front', anchorType: 'osm_hangar_front', point: { lat: best.lat, lon: best.lon },
            hdg: baseHdg, confidence: 0.86, reason: 'released_hangar_front',
            sourceId: best.sourceId, name: best.name, contextMatch: best.contextMatch || [],
            counts: { parking: parking.length, aprons: apronCount, hangarFront: hangarFront.length,
                avoidZones: Array.isArray(ctx.avoidZones) ? ctx.avoidZones.length : 0 },
            alternates };
    }
    if (!parkingCandidates.length && !apronCandidates.length && surfaceCandidates.length) {
        const best = surfaceCandidates[0];
        return { source: best.source, anchorType: best.source, point: { lat: best.lat, lon: best.lon },
            hdg: baseHdg, confidence: 0.7, reason: 'mapped_airport_handoff_surface',
            sourceId: best.sourceId, name: best.name, contextMatch: [], alternates };
    }
    if (parkingCandidates.length) {
        const best = parkingCandidates[0];
        return {
            source: 'osm_parking_position',
            anchorType: 'osm_parking_position',
            point: best.point,
            hdg: baseHdg,
            confidence: best.apron ? 0.84 : 0.76,
            reason: best.apron ? 'nearest_osm_parking_position_on_apron' : 'nearest_osm_parking_position',
            sourceId: best.sourceId,
            name: best.name,
            contextMatch: best.contextMatch || [],
            counts: { parking: parking.length, aprons: apronCount, avoidZones: Array.isArray(ctx.avoidZones) ? ctx.avoidZones.length : 0 },
            alternates
        };
    }
    if (apronCandidates.length) {
        const best = apronCandidates[0];
        return {
            source: 'osm_apron',
            anchorType: 'osm_apron',
            point: best.point,
            hdg: baseHdg,
            confidence: 0.72,
            reason: parking.length ? 'all_osm_parking_positions_blocked_use_apron' : 'no_osm_parking_position_use_apron',
            sourceId: best.sourceId,
            name: best.name,
            contextMatch: best.contextMatch || [],
            counts: { parking: parking.length, aprons: apronCount, avoidZones: Array.isArray(ctx.avoidZones) ? ctx.avoidZones.length : 0 },
            alternates
        };
    }
    return null;
}

async function resolveAptArrivalPlanPlacement(plan = null, { force = false } = {}) {
    if (!plan || typeof plan !== 'object') return plan || null;
    let ctx = await fetchAptArrivalGeoContext(plan, { force });
    const geoFetchErrors = !ctx && aptArrivalGeoLastFailure ? aptArrivalGeoLastFailure.errors.slice(0, 8) : [];
    // Sparse strips may have no OSM runway. Reuse normalized airport runway
    // dimensions; the airport reference is only an estimated runway centre.
    if (/^bush_strip_/.test(String(plan.role || '')) && !(ctx?.avoidZones || []).some(z => z.type === 'runway')) {
        const reference = plan.runwayReference;
        const zones = (reference?.runways || []).filter(r => Number.isFinite(r.trueHeadingDeg)
            && Number.isFinite(r.lengthM) && r.lengthM >= 40).map(r => {
            const center = {lat:plan.airportLat,lon:plan.airportLon};
            return { type:'runway', id:'airport-runway/' + r.designator, name:r.designator,
                center, line:[-1,1].map(sign=>offsetAptArrivalLatLon(center.lat,center.lon,r.trueHeadingDeg,sign*r.lengthM/2,0)),
                polygon:[], bufferM:Math.max(45,Number(r.widthM || 0)/2+20), distM:0 };
        });
        if (zones.length) ctx = {...(ctx || {}), source:ctx?.source || 'airport-runway-reference',
            runwayCenterEstimated:true, avoidZones:[...(ctx?.avoidZones || []),...zones]};
    }
    const placement = pickAptArrivalOsmPlacement(ctx, plan)
        || pickAptArrivalBushRunwaySidePlacement(ctx, plan);
    if (!placement?.point) {
        return {
            ...plan,
            snapStatus: {
                status: ctx ? 'fallback' : 'unavailable',
                spawnAllowed: /^bush_strip_/.test(String(plan.role || '')),
                source: plan.source || 'airport-representative-offset',
                reason: /^bush_strip_/.test(String(plan.role || ''))
                    ? 'runway_end_unresolved_representative_side_only'
                    : (ctx ? 'no_safe_osm_parking_or_apron_candidate' : 'overpass_unavailable'),
                runwayEndResolved: false,
                osmContextSummary: ctx?.summary || '',
                ...(ctx ? {} : { geoFetchFailed: true, geoFetchErrors }),
                geoOrigin: aptArrivalGeoOrigin(aptArrivalCloudGeoKey(plan.airportLat ?? plan.targetLat, plan.airportLon ?? plan.targetLon, /^bush_strip_/.test(String(plan.role || '')))),
                resolvedAt: Date.now()
            }
        };
    }
    const snapStatus = {
        status: 'resolved',
        spawnAllowed: true,
        source: placement.source,
        reason: placement.reason,
        sourceId: placement.sourceId || '',
        name: placement.name || '',
        contextMatch: Array.isArray(placement.contextMatch) ? placement.contextMatch : [],
        counts: placement.counts || null,
        liveOccupancy: 'pending_tracker_or_simconnect',
        osmContextSummary: ctx?.summary || '',
        runwayCenterEstimated: ctx?.runwayCenterEstimated === true,
        runwayEndResolved: placement.source === 'osm_runway_side',
        ...(ctx?.osmMapRadiusM ? { osmMapRadiusM: ctx.osmMapRadiusM } : {}),
        geoOrigin: aptArrivalGeoOrigin(aptArrivalCloudGeoKey(plan.airportLat ?? plan.targetLat, plan.airportLon ?? plan.targetLon, /^bush_strip_/.test(String(plan.role || '')))),
        resolvedAt: Date.now()
    };
    return {
        ...plan,
        source: placement.source,
        confidence: placement.confidence,
        anchorType: placement.anchorType,
        semantic: placement.source === 'osm_apron'
            ? 'safe_osm_apron'
            : (placement.source === 'osm_hangar_front' ? 'safe_osm_hangar_front'
                : (placement.source === 'osm_runway_side' ? 'strip_side_handoff' : 'safe_osm_parking_position')),
        lat: placement.point.lat,
        lon: placement.point.lon,
        hdg: placement.hdg,
        footprintRadiusM: placement.source === 'osm_apron' ? 42 : 34,
        items: Array.isArray(placement.items) ? placement.items : plan.items,
        osmPlacement: {
            source: placement.source,
            point: placement.point,
            reason: placement.reason,
            sourceId: placement.sourceId || '',
            name: placement.name || '',
            contextMatch: Array.isArray(placement.contextMatch) ? placement.contextMatch : []
        },
        placementCandidates: placement.alternates || null,
        placementGeometry: ctx,
        snapStatus,
        snapPolicy: {
            ...(plan.snapPolicy || {}),
            resolvedBy: 'app_osm_preflight',
            resolvedAt: snapStatus.resolvedAt,
            requiresLiveOccupancyCheck: true
        },
        debug: `APT placement via ${placement.source}: ${placement.reason}.`
    };
}

function attachAptArrivalPlanToMissionTruth(missionTruth = null, aptArrivalPlan = null) {
    if (!aptArrivalPlan || typeof aptArrivalPlan !== 'object') return missionTruth || null;
    const base = (missionTruth && typeof missionTruth === 'object') ? { ...missionTruth } : {};
    base.arrivalScene = {
        type: 'apt_arrival_plan',
        role: aptArrivalPlan.role || '',
        roleLabel: aptArrivalPlan.roleLabel || '',
        expectedBy: aptArrivalPlan.expectedBy || '',
        anchorType: aptArrivalPlan.anchorType || '',
        source: aptArrivalPlan.source || '',
        confidence: aptArrivalPlan.confidence ?? null,
        lat: aptArrivalPlan.lat,
        lon: aptArrivalPlan.lon,
        altFt: aptArrivalPlan.altFt,
        snapPolicy: aptArrivalPlan.snapPolicy || null,
        snapStatus: aptArrivalPlan.snapStatus || null,
        osmPlacement: aptArrivalPlan.osmPlacement || null,
        placementCandidates: aptArrivalPlan.placementCandidates || null,
        items: Array.isArray(aptArrivalPlan.items) ? aptArrivalPlan.items : []
    };
    const cues = Array.isArray(base.visibleCues) ? base.visibleCues.slice() : [];
    (Array.isArray(aptArrivalPlan.cues) ? aptArrivalPlan.cues : []).forEach(cue => {
        const s = String(cue || '').trim();
        if (s && !cues.includes(s)) cues.push(s);
    });
    if (cues.length) base.visibleCues = cues;
    return base;
}
