'use strict';
// Funk-Lage zentral im Tracker (v700): Funk-Liste der aktiven Route und aktuell zustaendige Frequenz aus derselben
// Luftfahrt-Datenbank, die das Radio-Menue im EFB ueber den Tracker liest (radio-frequency-core.js). Laeuft ohne
// offenes Fenster; der Pax liest daraus. Keine Koordinaten im Log.
const radioCore = require('../radio-frequency-core.js');

const CURRENT_INTERVAL_MS = 5000;
const AIRSPACE_REFRESH_MS = 60000;
const AIRSPACE_MOVE_NM = 8;
const ROUTE_RETRY_MS = 30000;
// Naechste Plaetze wie das Nearest-Menue (50 NM), neu alle 30 s oder nach 2 NM.
const NEAREST_RADIUS_NM = 50;
const NEAREST_REFRESH_MS = 30000;
const NEAREST_MOVE_NM = 2;

function createTrackerRadioService(options = {}) {
  const data = options.data;
  const getRoute = typeof options.getRoute === 'function' ? options.getRoute : () => null;
  const log = typeof options.log === 'function' ? options.log : () => {};
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const state = { routeKey: '', wantedKey: '', list: null, routePending: null, routeFailedAt: 0, routeFailedKey: '',
    spaces: [], spacesAt: 0, spacesPoint: null, spacesPending: null,
    current: null, currentAt: 0, currentLogKey: '',
    nearest: [], nearestAll: [], nearestAt: 0, nearestPoint: null, nearestPending: null, nearestLogKey: '' };

  // Nach reset (Sim getrennt) verworfene Antworten nicht mehr uebernehmen.
  let generation = 0;
  const routeKeyOf = points => points.map(p => `${Number(p.lat).toFixed(4)},${Number(p.lon).toFixed(4)}`).join('|');

  async function loadRouteAviation(points) {
    const merged = { airspaces: [], airports: [], navaids: [] };
    const seen = new Set();
    for (const bounds of radioCore.routeQueryBounds(points)) {
      const payload = await data.aviation.getPopupSnapshot({ lat: (bounds.south + bounds.north) / 2, lon: (bounds.west + bounds.east) / 2,
        radiusNm: 30, bounds });
      for (const key of Object.keys(merged)) {
        for (const item of payload?.[key] || []) {
          const id = `${key}:${item?._id || item?.id || JSON.stringify(item?.geometry || item).slice(0, 120)}`;
          if (seen.has(id)) continue;
          seen.add(id); merged[key].push(item);
        }
      }
    }
    return merged;
  }

  function refreshRoute() {
    let projected = null;
    try { projected = getRoute(); } catch (_) {}
    const points = Array.isArray(projected?.route?.waypoints) ? projected.route.waypoints : [];
    const key = points.length >= 2 ? routeKeyOf(points) : '';
    // Gewuenschte Route merken: eine Antwort fuer eine inzwischen geloeschte oder geaenderte Route wird verworfen
    // (Fund 10.12.2026: sonst tauchte die alte Liste nach dem Loeschen kurz wieder auf).
    state.wantedKey = key;
    if (!key) { if (state.routeKey) { state.routeKey = ''; state.list = null; } return; }
    if (key === state.routeKey || state.routePending) return;
    if (key === state.routeFailedKey && now() - state.routeFailedAt < ROUTE_RETRY_MS) return;
    const context = projected.context || {};
    const startedAt = now();
    const gen = generation;
    state.routePending = loadRouteAviation(points).then(aviation => {
      if (gen !== generation) return;
      if (state.wantedKey !== key) { log(`RADIO_LIST source=tracker status=dropped reason=route_changed ms=${now() - startedAt}`); return; }
      const list = radioCore.buildRadioList({ route: points, aviation, depIcao: context.departureIcao, destIcao: context.destinationIcao, now: now() });
      state.routeKey = key; state.list = list; state.routeFailedKey = '';
      log(`RADIO_LIST source=tracker points=${points.length} enroute=${list.enroute.length} airports=${list.airports.length} navaids=${list.navaids.length} wpFreqs=${list.waypoints.filter(w => w.frequency).length} ms=${now() - startedAt}`);
    }).catch(error => {
      state.routeFailedKey = key; state.routeFailedAt = now();
      log(`RADIO_LIST source=tracker error=${String(error?.message || error).slice(0, 120)}`);
    }).finally(() => { state.routePending = null; });
  }

  function refreshAirspaces(point) {
    if (state.spacesPending) return;
    const moved = state.spacesPoint ? radioCore.distanceToRouteNm(point.lat, point.lon, [state.spacesPoint]) : Infinity;
    if (now() - state.spacesAt < AIRSPACE_REFRESH_MS && moved < AIRSPACE_MOVE_NM) return;
    const gen = generation;
    state.spacesPending = data.airspaces([{ lat: point.lat, lon: point.lon }]).then(spaces => {
      if (gen !== generation) return;
      state.spaces = Array.isArray(spaces) ? spaces : []; state.spacesAt = now(); state.spacesPoint = { lat: point.lat, lon: point.lon };
    }).catch(() => { state.spacesAt = now(); }).finally(() => { state.spacesPending = null; });
  }

  function refreshNearest(point) {
    if (state.nearestPending) return;
    const moved = state.nearestPoint ? radioCore.distanceToRouteNm(point.lat, point.lon, [state.nearestPoint]) : Infinity;
    if (now() - state.nearestAt < NEAREST_REFRESH_MS && moved < NEAREST_MOVE_NM) return;
    state.nearestAt = now();
    const padLat = NEAREST_RADIUS_NM / 60, padLon = NEAREST_RADIUS_NM / (60 * Math.max(0.25, Math.cos(point.lat * Math.PI / 180)));
    const bounds = { west: Math.max(-180, point.lon - padLon), east: Math.min(180, point.lon + padLon),
      south: Math.max(-89.5, point.lat - padLat), north: Math.min(89.5, point.lat + padLat) };
    const gen = generation;
    state.nearestPending = data.aviation.getPopupSnapshot({ lat: point.lat, lon: point.lon, radiusNm: NEAREST_RADIUS_NM, bounds }).then(payload => {
      if (gen !== generation) return;
      // Alle Plaetze im Umkreis bleiben fuer das Nachschlagen einer genannten Station (Umbauplan §23.6):
      // dieselbe Abfrage wie Nearest, die Liste selbst zeigt weiter die 16 naechsten.
      state.nearestAll = radioCore.nearestAirports(payload?.airports, point, { radiusNm: NEAREST_RADIUS_NM, limit: 400 });
      state.nearest = state.nearestAll.slice(0, 16);
      state.nearestPoint = { lat: point.lat, lon: point.lon };
      const first = state.nearest[0];
      const logKey = `${state.nearest.length}|${first?.icao || first?.name || ''}`;
      if (logKey !== state.nearestLogKey) {
        state.nearestLogKey = logKey;
        log(`RADIO_NEAREST count=${state.nearest.length} first=${String(first?.icao || '-').slice(0, 8)} nm=${first ? Math.round(first.distNm) : '-'}`);
      }
    }).catch(error => log(`RADIO_NEAREST error=${String(error?.message || error).slice(0, 120)}`))
      .finally(() => { state.nearestPending = null; });
  }

  // Telemetrie: lat, lon, alt (ft MSL), agl (ft). Rechnet hoechstens alle 5 s.
  function observe(point) {
    if (!data || !point || !Number.isFinite(Number(point.lat)) || !Number.isFinite(Number(point.lon))) return;
    refreshRoute();
    const lat = Number(point.lat), lon = Number(point.lon);
    refreshAirspaces({ lat, lon });
    refreshNearest({ lat, lon });
    if (now() - state.currentAt < CURRENT_INTERVAL_MS) return;
    state.currentAt = now();
    const alt = Number(point.alt), agl = Number(point.agl);
    const current = radioCore.currentFrequency({ airspaces: state.spaces, lat, lon,
      altFt: Number.isFinite(alt) ? alt : null, terrainFt: Number.isFinite(alt) && Number.isFinite(agl) ? alt - agl : null });
    state.current = current ? { ...current, at: now() } : null;
    const logKey = current ? `${current.kind}|${current.name}|${current.frequency}` : 'none';
    if (logKey !== state.currentLogKey) {
      state.currentLogKey = logKey;
      log(`RADIO_CURRENT kind=${current?.kind || 'none'} freq=${current?.frequency || '-'} space=${String(current?.name || '-').replace(/\s+/g, '_').slice(0, 40)}${current?.approx ? ' approx=1' : ''}`);
    }
  }

  // Liste fuer den Pax (und spaeter EFB/Web): Route + aktuell zustaendige Frequenz.
  // Ohne Route (Freiflug) zusaetzlich die Umgebung: Funkstellen der Luftraeume um die Position und
  // die Plaetze im Umkreis mit allen Frequenzen (Feldtest v715: sonst stand nur die FIS-Frequenz drin).
  const NEARBY_AIRPORT_NM = 30;
  function nearby() {
    const point = state.spacesPoint;
    const stations = point ? radioCore.nearbyAirspaceStations(state.spaces, point.lat, point.lon) : [];
    const airports = state.nearest.filter(apt => apt.distNm <= NEARBY_AIRPORT_NM && Array.isArray(apt.freqs) && apt.freqs.length).slice(0, 14)
      .map(apt => ({ icao: apt.icao, name: apt.name, distNm: Math.round(apt.distNm * 10) / 10, freqs: apt.freqs }));
    return stations.length || airports.length ? { stations, airports } : null;
  }
  function snapshot() {
    if (!state.list && !state.current && !state.nearest.length) return null;
    const base = state.list || { schema: radioCore.RADIO_LIST_SCHEMA, routeKey: '', generatedAt: now(), source: 'tracker',
      dep: null, dest: null, enroute: [], airports: [], navaids: [], waypoints: [] };
    return { ...base, current: state.current || null,
      nearest: state.nearest.length ? { at: state.nearestAt, airports: state.nearest } : null,
      ...(state.list ? {} : { nearby: nearby() }) };
  }

  // Fuer Web und EFB: nur frische Werte (Anzeige wie getCurrentFrequencyInfo in sync.js).
  function wire() {
    const current = state.current;
    if (!current || now() - Number(current.at || 0) > 30000) return null;
    return { current: { kind: current.kind, value: current.value, label: current.label, frequency: current.frequency, station: current.station || '',
      name: current.name || '', source: current.source || '', type: current.type, icaoClass: current.icaoClass, approx: current.approx === true } };
  }

  // EFB-Kartenpaket: Frequenzanzeige und Wegpunkt-Frequenzen aus der Funk-Lage. Wegpunkt-Frequenzen der Web-App
  // bleiben; fehlende (z. B. im EFB gesetzte Wegpunkte) fuellt der Tracker.
  function mapContext(projected) {
    if (!projected || typeof projected !== 'object') return projected;
    const radio = wire();
    const context = { ...(projected.context || {}) };
    if (radio) {
      context.frequency = String(radio.current.value || '').slice(0, 40);
      context.frequencySource = String(radio.current.source || '').slice(0, 80);
      context.radioCurrent = { frequency: radio.current.frequency, station: radio.current.station, name: radio.current.name,
        kind: radio.current.kind, approx: radio.current.approx };
    }
    const radioWaypoints = Array.isArray(state.list?.waypoints) ? state.list.waypoints : [];
    const points = Array.isArray(projected.route?.waypoints) ? projected.route.waypoints : [];
    if (radioWaypoints.length && points.length) {
      const labels = Array.isArray(context.waypointLabels) ? context.waypointLabels.slice() : [];
      const near = (a, b) => Math.abs(Number(a.lat) - Number(b.lat)) < 0.002 && Math.abs(Number(a.lon) - Number(b.lon)) < 0.002;
      points.slice(0, 128).forEach(point => {
        const found = radioWaypoints.find(wp => near(wp, point));
        if (!found?.frequency?.value) return;
        const text = found.frequency.label === 'FIS' ? `🌐 FIS ${found.frequency.value}` : `📻 ${found.frequency.value}`;
        const index = labels.findIndex(label => near(label, point));
        if (index < 0) labels.push({ lat: Number(point.lat), lon: Number(point.lon), name: String(point.name || ''), frequency: text });
        else if (!labels[index].frequency) labels[index] = { ...labels[index], frequency: text };
      });
      context.waypointLabels = labels.slice(0, 128);
    }
    return { ...projected, context };
  }

  function reset() {
    generation += 1;
    state.routeKey = ''; state.list = null; state.current = null; state.currentLogKey = '';
    state.spaces = []; state.spacesAt = 0; state.spacesPoint = null;
    state.nearest = []; state.nearestAll = []; state.nearestAt = 0; state.nearestPoint = null; state.nearestLogKey = '';
  }

  // Nur die Liste der aktuellen Route, fuer das Radio-Menue (v702).
  function routeList() { return state.list ? { ...state.list, current: wire()?.current || null } : null; }

  // Plaetze mit Frequenzen im Nearest-Umkreis, der naechste zuerst (Standby einer Station ausserhalb der Funk-Liste).
  function airportCatalog() { return state.nearestAll.filter(apt => Array.isArray(apt.freqs) && apt.freqs.length); }

  return { observe, snapshot, wire, mapContext, routeList, reset, airportCatalog };
}

module.exports = { createTrackerRadioService };
