const precipitationCore = require('../mission-precipitation-core.js');
const { planPickupReception } = require('./tracker-arrival-reception-core.js');
if (process.argv.includes('--companion-planner') && typeof process.send === 'function') {
  require('./tracker-companion-planner.js').runWorker();
} else if (process.argv.includes('--mission-worker') && typeof process.send === 'function') {
  require('./tracker-mission-worker.js').runMissionWorker();
} else {
const missionTransferCore = require('../mission-transfer-core.js');
const { createFollowupCloud } = require('./tracker-mission-followup-cloud.js');
const { createCharterRecapWorker } = require('./tracker-mission-charter-recap.js');
const { createComplianceSanctions } = require('./tracker-compliance-sanctions.js');
const { createNavigationData } = require('./tracker-navigation-data.js');
const { createNavigationWarnings, extrapolateTraffic, TRAFFIC_MAX_AGE_MS } = require('./tracker-navigation-warnings.js');
const { createAudioControl, createAudioCloud } = require('./tracker-audio-control-core.js');
const { createAudioAssetCache } = require('./tracker-audio-asset-cache.js');
const { handleVoiceRelay } = require('./tracker-voice-relay-core.js');
const mediaBridge = require('./tracker-media-bridge').createMediaBridge();
const executeMediaRelay = require('./tracker-media-core').createMediaRelay(payload => mediaBridge.request(payload));
// Fernstart der Autostart-Kette ueber die Desktop-App (Web-App: Einstellungen -> Cloud & Mission).
const desktopAutostart = require('./tracker-desktop-autostart').createDesktopAutostart({ log: line => debugLog(line) });
const { open, SimConnectDataType, SimConnectPeriod, InitPosition, RawBuffer, Waypoint, SimConnectConstants, EventFlag } = require('node-simconnect');
const { createCameraTelemetry } = require('./tracker-camera-telemetry');
const { createClockTelemetry } = require('./tracker-clock-telemetry.js');
const { createWeatherExtraTelemetry } = require('./tracker-weather-extra-telemetry.js');
const { CARB_ICING_VARS, createCarbIcing } = require('./tracker-carb-icing.js');
const { paxWeatherFacts } = require('./tracker-pax-weather-facts.js');
const { createSarTargetScene } = require('./tracker-sar-target-scene.js');
const { createFireSiteScene } = require('./tracker-fire-site-scene.js');
const { createTurbulenceGustTracker } = require('./tracker-turbulence-gust-core.js');
const { createSlewTelemetry } = require('./tracker-slew-telemetry.js');
const { createStartReadinessSource } = require('./tracker-start-readiness-source.js');
const { createReadinessGapMonitor, createLoopDelayProbe } = require('./tracker-start-readiness-gap-monitor.js');
// One event-loop delay probe per tracker process (diagnostic for late readiness packets).
let trackerLoopDelayProbe;
const getTrackerLoopDelayProbe = () => (trackerLoopDelayProbe === undefined ? (trackerLoopDelayProbe = createLoopDelayProbe()) : trackerLoopDelayProbe);
const WebSocket = require('ws');
const readline = require('readline');
const fs = require('fs');
const path = require('path');
const { prepareTrackerStorage } = require('./tracker-storage.js');
const { createHomebaseObjectManager } = require('./homebase-object-manager.js');
const { createHomebasePackageService } = require('./homebase-package-service.js');
const homebaseAssetCatalog = require('./homebase-asset-catalog.js');
const {
  normalizeHomebaseFallbackCache,
  compatibleHomebaseFallbackCache,
  fallbackShouldBeActive
} = require('./homebase-fallback-cache.js');
const { createHomebaseCloudScene } = require('./tracker-homebase-cloud.js');
const { createHomebaseCrewScene } = require('./tracker-homebase-crew.js');
const { createCrewPresence } = require('./tracker-crew-presence.js');
const { createCrewLive } = require('./tracker-crew-live.js');
const { createAircraftIdentity } = require('./tracker-aircraft-identity.js');
const { createCrewFleetWatch } = require('./tracker-crew-fleet-watch.js');
// Crew status beats (online/current flight); fed by the telemetry loop.
let trackerCrewPresence = null;
let trackerCrewLive = null;
let trackerAircraftIcons = null;
let trackerCrewAuthority = null; // mission authority, for the own crew icon (aircraft of the mission)
let trackerCrewFleetWatch = null;
// Navigation warnings live in startTracker(); the SimConnect loop is a separate
// function and reads them only through this reference (pax lookout, 06.12.2026:
// a direct name there threw in flight and dropped every airborne mission sample).
let trackerNavigationWarnings = null;
// Ack type for a Homebase control command; used by startTracker() and the
// SimConnect loop (connectSimConnect), so it lives at module level.
const controlAckTypeFor = (type) => String(type || '') === 'homebase_v1.object.control.set'
  ? 'homebase_v1.object.control.set_ack'
  : String(type || '') === 'homebase_v1.door_automation.set'
    ? 'homebase_v1.door_automation.set_ack'
    : 'homebase_v1.hangar.animation.set_ack';
let trackerShutdownFlush = async () => {};
let trackerShuttingDown = null;
// Orderly end (desktop "stop", Ctrl+C, SIGTERM): crew fleet aircraft left, crew status offline,
// mission state and logs flushed. Windows kills without a signal, so the desktop app asks first.
// Crew aircraft first in every traffic list (never cut by the 20-contact limit),
// positions extrapolated to the list time so warnings and map agree.
// Pax-Ausguck (User 05.12.2026): Verkehr fuer den Missionsprozess, grob auf die Umgebung
// (~6 NM) vorgefiltert und auf jetzt hochgerechnet. alerting = Kontakte mit laufender Warnung.
function paxTrafficSample(list, listAt, lat, lon, at, alerting) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(listAt) || listAt <= 0) return null;
  const age = at - listAt;
  if (age < 0 || age > TRAFFIC_MAX_AGE_MS) return null;
  const lonSpan = 0.1 / Math.max(0.2, Math.cos(lat * Math.PI / 180));
  // Pax meldet nur Flugverkehr: langsam und tief (Schiffe auf dem Wasser melden nicht „am Boden“,
  // Testerflug Buenos Aires 16.12.2026) ist kein Flugzeug in der Luft. Schwebende Hubschrauber über 300 ft bleiben.
  const flying = ac => {
    const gs = Number(ac.gs), agl = Number(ac.agl);
    return !(Number.isFinite(gs) && gs < 40 && !(Number.isFinite(agl) && agl >= 300));
  };
  const contacts = extrapolateTraffic(Array.isArray(list) ? list : [], age)
    .filter(ac => ac && ac.id != null && !ac.gnd && flying(ac) && Number.isFinite(ac.lat) && Number.isFinite(ac.lon)
      && Math.abs(ac.lat - lat) <= 0.1 && Math.abs(ac.lon - lon) <= lonSpan)
    .slice(0, 40)
    .map(ac => ({ id: String(ac.id), lat: ac.lat, lon: ac.lon, alt: Number.isFinite(Number(ac.alt)) ? Math.round(Number(ac.alt)) : null, gnd: false }));
  return { contacts, alerting: Array.isArray(alerting) ? alerting.map(String).slice(0, 40) : [] };
}
function withCrewTraffic(list, listAt) {
  const base = Array.isArray(list) ? list : [];
  const crew = trackerCrewLive ? trackerCrewLive.contacts(listAt) : [];
  return crew.length ? crew.concat(base) : list;
}
// Symbol of the own aircraft for the crew: preset icon (mission aircraft or main-menu choice).
let ownCrewIconCache = { at: 0, kind: '' };
function ownCrewIconKind() {
  const t = Date.now();
  if (t - ownCrewIconCache.at < 10000) return ownCrewIconCache.kind;
  let kind = '';
  try {
    const icons = trackerAircraftIcons?.state?.();
    const run = trackerCrewAuthority ? readActiveRunView(trackerCrewAuthority, { includeBundle: true }) : null;
    const state = run?.resumeBundle?.missionState || {};
    const md = state.currentMissionData || {};
    const slot = md.cargoManifest?.aircraftSlot || state.cargoManifest?.aircraftSlot || md.aircraftSlot || '';
    const preset = icons?.presets?.[slot] || icons?.presets?.[icons?.selected];
    if (preset?.icon?.custom && preset.icon.kind) kind = preset.icon.kind;
  } catch (_) {}
  ownCrewIconCache = { at: t, kind };
  return kind;
}

const TRACKER_COMPANION_CLOSE_MS = 15000;
function shutdownTracker(reason) {
  if (trackerShuttingDown) return trackerShuttingDown;
  trackerShuttingDown = (async () => {
    try { debugLog(`TRACKER_SHUTDOWN reason=${reason}`); } catch (_) {}
    // Gedächtnis des Freiflug-Passagiers zuerst sichern (Umbauplan §23.6), höchstens TRACKER_COMPANION_CLOSE_MS.
    // Bleibt etwas liegen, holt es der nächste Start nach.
    try {
      if (trackerCompanion?.unsaved?.()) {
        const started = Date.now();
        const outcome = await Promise.race([
          Promise.resolve(trackerCompanion.close('tracker_quit')).then(() => 'saved', () => 'error'),
          new Promise(resolve => setTimeout(() => resolve('timeout'), TRACKER_COMPANION_CLOSE_MS))
        ]);
        debugLog(`TRACKER_SHUTDOWN companion_memory=${outcome} ms=${Date.now() - started}`);
      }
    } catch (_) {}
    trackerCrewFleetWatch?.stop();
    try { trackerCrewLive?.stop(); } catch (_) {}
    await Promise.race([trackerCrewPresence?.stop(), new Promise(resolve => setTimeout(resolve, 2500))]).catch(() => {});
    await trackerShutdownFlush().catch(() => {});
    await Promise.all([writeDebugLog.flush(), missionTestLog.flush()]).catch(() => {});
    process.exit(0);
  })();
  return trackerShuttingDown;
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { void shutdownTracker(signal); });
const { verifyTrackerCredentials } = require('./tracker-auth.js');
const { isValidPilotPin } = require('./desktop/lib/pilot-pin-policy.js');
const { createTrackerRelayHello } = require('./tracker-efb-relay-core.js');
const {
  DEFAULT_EFB_HTTP_PORT,
  createTrackerEfbHttpHello,
  createTrackerEfbHttpServer
} = require('./tracker-efb-http-server.js');
const { createMissionAuthorityManager } = require('./mission-authority-core.js');
const missionExecutionCore = require('../mission-execution-core.js');
const { createTrackerMissionShadow } = require('./tracker-mission-shadow.js');
const { createTrackerMissionProcess } = require('./tracker-mission-process.js');
const { createTrackerMissionExecutionRuntime } = require('./tracker-mission-execution-runtime.js');
const { createPilotWeightPreparation } = require('./tracker-pilot-weight.js');
const { createTrackerMissionPayloadHandler } = require('./tracker-mission-payload-handler.js');
const { createMissionVoiceScopeGuard, createMissionVoiceLanguage } = require('./tracker-mission-voice-scope.js');
const { createTrackerMissionBoardingVoice } = require('./tracker-mission-boarding-voice.js');
const { createTrackerMissionFarewellVoice } = require('./tracker-mission-farewell-voice.js');
const { createTrackerMissionComplianceVoice } = require('./tracker-mission-compliance-voice.js');
const {
  APT_MISSION_TEST_LOG_FILENAME,
  MISSION_TEST_LOG_SCHEMA,
  createMissionTestLog
} = require('./tracker-apt-mission-test-log.js');
const { projectTrackerMapSnapshot } = require('./tracker-efb-map-snapshot-core.js');
const { projectTrackerEfbMissionView } = require('./tracker-efb-mission-view-core.js');
const { createTrackerEfbChecklistStore } = require('./tracker-efb-checklist-library.js');
const { fetchTrackerEfbChecklistLibrary } = require('./tracker-efb-checklist-cloud.js');
const {
  CLOUD_MISSION_PENDING_RUN_ID,
  fetchTrackerCloudMission,
  pendingCloudMission,
  validateCloudMissionActivation
} = require('./tracker-mission-cloud.js');
const { createCloudMissionReconciler, cloudControlClearsFreeflight } = require('./tracker-cloud-mission-reconcile.js');
const groundComposerLog = require('./tracker-ground-composer-log.js');
const { createRotatingDebugLog } = require('./tracker-debug-log.js');
const { createTrackerVoiceService } = require('./tracker-voice-service.js');
const { createTrackerCockpitControl } = require('./tracker-cockpit-control-core.js');
const { createCockpitTools } = require('./tracker-cockpit-tools.js');
const { createTrackerFlightLogStore } = require('./tracker-flight-log-store.js');
const { createFreeFlightRuntime } = require('./tracker-free-flight-runtime.js');
const { createFlightLogbookCloud } = require('./tracker-flight-logbook-cloud.js');
const boardingLayoutCore = require('./tracker-mission-boarding-layout-core.js');
const {
  GROUP_VEHICLE_TITLES,
  evaluateGroupSequenceCompletion,
  groupLateralOffsetM,
  isGroupSceneDebugCommand,
  normalizeGroupSequenceCommand,
  resolveGroupVehicleSelection
} = require('./mission-scene-group-core.js');
const {
  TRACKER_RELAY_ENDPOINTS,
  buildTrackerRelayUrl,
  createRelayFanout,
  hasRelayCommandPin,
  isTrustedMissionIntentEnvelope
} = require('./tracker-relay-routing-core.js');
const {
  SIMULATOR_DISCONNECTED,
  classifyMissionCommandWithoutSimulator,
  buildMissionIntentAck,
  buildAuthorityAck
} = require('./tracker-mission-offline-command-core.js');
const {
  createTelemetryHibernateController,
  disconnectedTelemetryHibernateState,
  resolveSimPausedState,
  telemetryWakeReasonForCommand
} = require('./tracker-telemetry-hibernate-core.js');

/**
 * GA TRACKER CLIENT - MSFS 2024 Edition
 * Inklusive Auto-Save Config, PIN-Auth & 5-Sekunden Boot-Timer
 */

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const RUNTIME_DIR = process.pkg ? path.dirname(process.execPath) : __dirname;
const TRACKER_STORAGE = prepareTrackerStorage({ legacyDirectory: RUNTIME_DIR });
const TRACKER_DATA_DIR = TRACKER_STORAGE.dataDirectory;
const HOMEBASE_ENABLED = true;
const CONFIG_BASENAME = 'tracker-config.json';
const CONFIG_FILE = path.join(TRACKER_DATA_DIR, CONFIG_BASENAME);
const LEGACY_CONFIG_FILE = path.resolve(process.cwd(), CONFIG_BASENAME);
const TRACKER_VERSION = 'v766';
const TRACKER_VERSION_CODE = 766;
const TRACKER_DISPLAY_NAME = `GA Tracker ${TRACKER_VERSION} (build ${TRACKER_VERSION_CODE})`;
const EFB_HTTP_PORT_CONFLICT_EXIT_CODE = 12;
const TRACKER_RUNTIME_CHANNEL = process.env.VFR_MULTITOOL_TRACKER_CHANNEL === 'alpha' ? 'alpha' : 'stable';
// Wird fuer jeden Desktop-Start frisch erzeugt und nur ueber die private
// Parent→Child-Umgebung weitergereicht. Er ist weder Teil eines Snapshots noch
// einer Browser-/EFB-Session und schützt den lokalen Desktop-Recovery-Endpunkt.
const TRACKER_DESKTOP_CONTROL_TOKEN = String(process.env.VFR_MULTITOOL_DESKTOP_CONTROL_TOKEN || '').trim();
// Stable and Alpha execute supported recipes by default. Old desktops pass
// APT_EXECUTION=0 as their former opt-in default; only the new debug flag opts out.
const TRACKER_APT_EXECUTION_REQUESTED = process.env.VFR_MULTITOOL_MISSION_EXECUTION_DEBUG_DISABLED !== '1';
const TRACKER_APT_EXECUTION_ENABLED = TRACKER_APT_EXECUTION_REQUESTED
  && missionExecutionCore.TRACKER_AUTHORITY_READY === true;
const TRACKER_APT_EXECUTION_BLOCK_REASON = TRACKER_APT_EXECUTION_REQUESTED && !TRACKER_APT_EXECUTION_ENABLED
  ? `parity_pending:${(missionExecutionCore.TRACKER_AUTHORITY_PENDING || []).join(',')}`
  : '';
const TRACKER_NAVIGATION_PLAYER_READY = process.env.VFR_MULTITOOL_DESKTOP_NAVIGATION_PLAYER === '1';
// The desktop debug override controls every explicitly supported recipe.
// Keep the legacy APT setting/env name compatible with installed desktops.
const TRACKER_POI_EXECUTION_ENABLED = TRACKER_APT_EXECUTION_ENABLED;
const TRACKER_AUDIO_OUTPUT_ENABLED = TRACKER_APT_EXECUTION_ENABLED
  && Boolean(TRACKER_DESKTOP_CONTROL_TOKEN) && process.env.VFR_MULTITOOL_DESKTOP_AUDIO_PLAYER === '1';
// Older desktops cannot bind queued microphone audio to its original recipient.
const TRACKER_COMPANION_SUPPORTED = TRACKER_AUDIO_OUTPUT_ENABLED
  && process.env.VFR_MULTITOOL_DESKTOP_PAX_CAPTURE_TIME === '1';
const TRACKER_EXECUTION_CAPABILITIES = TRACKER_APT_EXECUTION_ENABLED
  ? ['mission.transfer.v1', 'mission.intent.v1', 'mission.boarding-layout.v1', 'flight.logbook.v1', 'mission.cloud-load.v1', 'mission.cloud-control.v1', 'mission.cloud-knock.v1', 'mission.cargo-batch.v1', 'mission.compliance-debug.v1', 'voice.relay.v1', ...(TRACKER_POI_EXECUTION_ENABLED ? ['mission.poi.v1', 'mission.sar-search.v2', 'mission.sar-search.v3', 'mission.bush-strip.v1', 'mission.bush-return.v1', 'mission.bush-narrative.v1'] : []), ...(TRACKER_AUDIO_OUTPUT_ENABLED ? ['audio.output.v1', ...(TRACKER_COMPANION_SUPPORTED ? ['companion.v1'] : []), ...(TRACKER_NAVIGATION_PLAYER_READY ? ['navigation.warnings.v1'] : [])] : [])] : [];
const TRACKER_PROTOCOL_HELLO = createTrackerRelayHello({
  trackerVersion: TRACKER_VERSION,
  trackerVersionCode: TRACKER_VERSION_CODE,
  runtimeChannel: TRACKER_RUNTIME_CHANNEL,
  clientId: 'ga-tracker',
  id: `tracker-hello-${TRACKER_VERSION}-${process.pid}`,
  timestamp: Date.now(),
  extraCapabilities: [...TRACKER_EXECUTION_CAPABILITIES, ...(TRACKER_COMPANION_SUPPORTED ? ['companion.ideas.v1'] : []), 'navigation.route.v1', 'navigation.detour.v1', 'radio.tuning.v1', ...(mediaBridge.available ? ['media.control.v1'] : [])]
});
const TRACKER_EFB_HTTP_HELLO = createTrackerEfbHttpHello({
  trackerVersion: TRACKER_VERSION,
  trackerVersionCode: TRACKER_VERSION_CODE,
  runtimeChannel: TRACKER_RUNTIME_CHANNEL,
  clientId: 'ga-tracker-local',
  id: `tracker-efb-http-hello-${TRACKER_VERSION}-${process.pid}`,
  timestamp: Date.now(),
  extraCapabilities: [...TRACKER_EXECUTION_CAPABILITIES, 'navigation.route.v1', 'navigation.detour.v1', 'radio.tuning.v1', ...(mediaBridge.available ? ['media.control.v1'] : [])]
});
const PA24_DEFAULT_FUEL_WEIGHT_PER_GALLON_LBS = 6;
const PA24_FUEL_TANK_LVARS = [
  { key: 'FuelLeftWingTank', name: 'L:FuelLeftWingTank' },
  { key: 'FuelRightWingTank', name: 'L:FuelRightWingTank' },
  { key: 'FuelLeftTipTank', name: 'L:FuelLeftTipTank' },
  { key: 'FuelRightTipTank', name: 'L:FuelRightTipTank' }
];

// Weitere A2A-Tank-LVars (Forum: Bonanza-Kapazitaeten; Rumpftank der Aerostar geraten). Nur Diagnose, bis
// Logs von Aerostar 600 und Legacy RG550 zeigen, welche Werte dort echt sind (11.12.2026).
const A2A_FUEL_DIAG_LVARS = [
  { key: 'FuelLeftWingTankCapacity', name: 'L:FuelLeftWingTankCapacity' },
  { key: 'FuelRightWingTankCapacity', name: 'L:FuelRightWingTankCapacity' },
  { key: 'FuelFuselageTank', name: 'L:FuelFuselageTank' },
  { key: 'FuelCenterTank', name: 'L:FuelCenterTank' }
];
const A2A_FUEL_DIAG_INTERVAL_MS = 300000;
// Eine Zeile alle 5 min, nur wenn eine A2A-Tank-LVar einen Wert hat (andere Flugzeuge bleiben bei 0).
function a2aFuelDiagLine(raw = {}) {
  const keys = [...PA24_FUEL_TANK_LVARS, ...A2A_FUEL_DIAG_LVARS].map(tank => tank.key);
  if (!keys.some(key => Number(raw[key]) > 0)) return '';
  const f = value => (Number.isFinite(Number(value)) ? Math.round(Number(value) * 10) / 10 : '-');
  return `FUEL_A2A_DIAG ${keys.map(key => `${key}=${f(raw[key])}`).join(' ')} stdLbs=${f(raw.fuelWeightLbs)} lbsPerGal=${f(raw.fuelWeightPerGallonLbs)}`
    + ` capGal=${f(raw.fuelCapacityGal)} leftGal=${f(raw.fuelLeftGal)} rightGal=${f(raw.fuelRightGal)} leftCap=${f(raw.fuelLeftCapacityGal)} rightCap=${f(raw.fuelRightCapacityGal)}`;
}

// Pax-Aufgaben (docs/Pax Tasks.md): Tankgroesse und linker/rechter Tank in Gallonen. Comanche: Fluegel- plus
// Spitzentank je Seite aus den Accu-Sim-LVars; Groessen aus den Standard-SimVars. Fehlt ein Wert, bleibt er null.
function resolveFuelTanks(raw = {}, isPa24 = false) {
  const gal = value => (Number.isFinite(Number(value)) && Number(value) >= 0 ? Math.round(Number(value) * 10) / 10 : null);
  const sum = (...values) => (values.every(value => gal(value) == null) ? null : gal(values.reduce((total, value) => total + (gal(value) || 0), 0)));
  const capacity = gal(raw.fuelCapacityGal);
  return {
    fuelCapacityGal: capacity > 0 ? capacity : null,
    fuelLeftGal: isPa24 ? sum(raw.FuelLeftWingTank, raw.FuelLeftTipTank) : gal(raw.fuelLeftGal),
    fuelRightGal: isPa24 ? sum(raw.FuelRightWingTank, raw.FuelRightTipTank) : gal(raw.fuelRightGal),
    fuelLeftCapacityGal: gal(raw.fuelLeftCapacityGal) > 0 ? gal(raw.fuelLeftCapacityGal) : null,
    fuelRightCapacityGal: gal(raw.fuelRightCapacityGal) > 0 ? gal(raw.fuelRightCapacityGal) : null,
    fuelDensityLbsPerGal: Number(raw.fuelWeightPerGallonLbs) > 0 ? Number(raw.fuelWeightPerGallonLbs) : null
  };
}

function resolveFuelWeightData(standardFuelWeightLbs, fuelWeightPerGallonLbs, pa24Raw = {}, isPa24 = false) {
  if (!isPa24) {
    const weight = Number(standardFuelWeightLbs);
    return {
      fuelWeightLbs: Number.isFinite(weight) && weight >= 0 ? Math.round(weight * 10) / 10 : null,
      fuelTotalGallons: null,
      fuelWeightPerGallonLbs: null,
      fuelSource: 'simconnect'
    };
  }
  const gallons = PA24_FUEL_TANK_LVARS.reduce(
    (sum, tank) => sum + Math.max(0, Number(pa24Raw?.[tank.key]) || 0),
    0
  );
  const reportedDensity = Number(fuelWeightPerGallonLbs);
  const density = Number.isFinite(reportedDensity) && reportedDensity > 0
    ? reportedDensity
    : PA24_DEFAULT_FUEL_WEIGHT_PER_GALLON_LBS;
  return {
    fuelWeightLbs: Math.round(gallons * density * 10) / 10,
    fuelTotalGallons: Math.round(gallons * 10) / 10,
    fuelWeightPerGallonLbs: Math.round(density * 100) / 100,
    fuelSource: 'pa24_accusim'
  };
}

const HEADLESS_MODE = process.env.VFR_MULTITOOL_TRACKER_HEADLESS === '1';
let credentialsProvidedByDesktop = false;
// Flights without a mission run (logbook + track). Created in main(), fed from SimConnect.
let trackerFreeFlight = null;
let trackerCompanion = null;
// Missions-Intercom v2 (tracker-mission-pax-turn.js); wie trackerCompanion auf Modulebene, weil die SimConnect-Schleife ihn braucht.
let missionPaxTurn = null;
const MISSION_SMOKE_DEFAULT_TITLE = 'Chimney_Smoke_V1';
const MISSION_FIRE_DEFAULT_TITLE = 'VO_Fire_R1_40';
const MISSION_SCENE_VEHICLE_TITLE = 'Car Bush Firefighting';
const MISSION_SCENE_PERSON_TITLE = 'Tarmac_Female_Summer_Asian';
const TRACKER_DEBUG_FILE = path.join(TRACKER_DATA_DIR, 'ga-tracker-debug.txt');
const APT_MISSION_TEST_FILE = path.join(TRACKER_DATA_DIR, APT_MISSION_TEST_LOG_FILENAME);
const missionTestLog = createMissionTestLog({ filename: APT_MISSION_TEST_FILE, async: true });
const writeDebugLog = createRotatingDebugLog({
  async: true,
  filename: TRACKER_DEBUG_FILE,
  maxBytes: 8 * 1024 * 1024,
  retainedTailBytes: 512 * 1024,
  maxLineBytes: 32 * 1024,
  dedupeWindowMs: 1500
});
const debugLog = (line) => {
  const written = writeDebugLog(line);
  missionTestLog.recordSystemLine(line);
  return written;
};
const environmentDiagnostics = require('./tracker-environment-diagnostics.js').createEnvironmentDiagnostics(debugLog);
// Raw simulator weather + nearest METAR in the log (diagnostics only, 26.11.2026).
const weatherDiagnostics = require('./tracker-weather-diagnostics.js').createWeatherDiagnostics({ log: debugLog });
const { LEVER_VARS, createAircraftLevers } = require('./tracker-aircraft-levers.js');
const carbIcing = createCarbIcing({ log: debugLog });
const logCostTimer = setInterval(() => {
  writeDebugLog(`TRACKER_LOG_COST totals=${JSON.stringify({ debug: writeDebugLog.metrics(), mission: missionTestLog.metrics() })}`);
}, 10000);
logCostTimer.unref();
const MISSION_AUTHORITY_FILE = path.join(TRACKER_DATA_DIR, 'mission-authority-v1.json');
const TRACKER_VOICE_CACHE_FILE = path.join(TRACKER_DATA_DIR, 'tracker-voice-cache-v1.json');
const EFB_CHECKLIST_LIBRARY_FILE = path.join(TRACKER_DATA_DIR, 'efb-checklists-v1.json');
const TRACKER_FLIGHT_LOG_DIR = path.join(TRACKER_DATA_DIR, 'flightlogs');
const TELEPORT_DEF_ID = 9361;
const WAYPOINT_DEF_ID = 9362;
const DOOR_OPEN_EVENT_ID = 9363;
const DOOR_CLOSE_EVENT_ID = 9364;
const DOOR_TOGGLE_EVENT_ID = 9365;
const DOOR_OPEN_SINGLE_EVENT_ID = 9369;
const DOOR_CLOSE_SINGLE_EVENT_ID = 9370;
const PARKING_BRAKE_DEF_ID = 9371;
const INPUT_EVENT_ENUM_REQUEST_ID = 9373;
const SCENE_GROUND_FREEZE_ALTITUDE_EVENT_ID = 9380;
const SCENE_GROUND_EVENT_GROUP_PRIORITY_HIGHEST = 1;
const SCENE_GROUND_EVENT_FLAG_GROUP_ID_IS_PRIORITY = 16;
const PA24_LATCH_INPUT_EVENTS = ['LEVER_door_latch_2States_Toggle', 'B:LEVER_door_latch_2States_Toggle'];
const CONSOLE_MODES = new Set(['status', 'full', 'quiet']);
let consoleMode = 'status';
let consoleStatusLine = '';

function normalizeConsoleMode(value) {
  const mode = String(value || '').trim().toLowerCase();
  return CONSOLE_MODES.has(mode) ? mode : 'status';
}

function consoleClearStatusLine() {
  if (!process.stdout.isTTY || !consoleStatusLine) return;
  try {
    readline.clearLine(process.stdout, 0);
    readline.cursorTo(process.stdout, 0);
  } catch (_) {}
}

function consoleRenderStatusLine(force = false) {
  if (consoleMode !== 'status' || !process.stdout.isTTY || !consoleStatusLine) return;
  try {
    readline.clearLine(process.stdout, 0);
    readline.cursorTo(process.stdout, 0);
    process.stdout.write(consoleStatusLine.slice(0, Math.max(20, process.stdout.columns || 180) - 1));
  } catch (_) {
    if (force) process.stdout.write(`\r${consoleStatusLine}`);
  }
}

function trackerLog(line = '') {
  consoleClearStatusLine();
  console.log(line);
  consoleRenderStatusLine(true);
}

function trackerWarn(line = '') {
  consoleClearStatusLine();
  console.warn(line);
  consoleRenderStatusLine(true);
}

function trackerError(...args) {
  consoleClearStatusLine();
  console.error(...args);
  consoleRenderStatusLine(true);
}

function trackerStatus(line = '') {
  if (consoleMode === 'quiet') return;
  if (consoleMode === 'full' || !process.stdout.isTTY) {
    console.log(line);
    return;
  }
  consoleStatusLine = line;
  consoleRenderStatusLine();
}

function toFiniteNumber(value, fallback = null) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function clampInt(value, min, max) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, Math.max(0, Number(ms) || 0)));
}

function buildInitPos(lat, lon, altFt, hdg, onGround = true) {
  const pos = new InitPosition();
  pos.latitude = lat;
  pos.longitude = lon;
  pos.altitude = altFt;
  pos.heading = hdg;
  pos.onGround = onGround;
  pos.airspeed = 0;
  return pos;
}

function offsetLatLonMeters(lat, lon, northM, eastM) {
  const earthRadiusM = 6371000;
  const latRad = lat * Math.PI / 180;
  const dLat = northM / earthRadiusM;
  const dLon = eastM / (earthRadiusM * Math.cos(latRad));
  return {
    lat: lat + dLat * 180 / Math.PI,
    lon: lon + dLon * 180 / Math.PI
  };
}

function geoDistanceM(lat1, lon1, lat2, lon2) {
  const aLat = Number(lat1), aLon = Number(lon1), bLat = Number(lat2), bLon = Number(lon2);
  if (![aLat, aLon, bLat, bLon].every(Number.isFinite)) return Infinity;
  const r = 6371000;
  const phi1 = aLat * Math.PI / 180;
  const phi2 = bLat * Math.PI / 180;
  const dPhi = (bLat - aLat) * Math.PI / 180;
  const dLam = (bLon - aLon) * Math.PI / 180;
  const h = Math.sin(dPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLam / 2) ** 2;
  return 2 * r * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

function buildSmokeFieldPositions(lat, lon, altFt, hdg, count, radiusM) {
  const n = clampInt(count, 1, 20);
  const radius = Math.max(0, Number(radiusM) || 0);
  const out = [{ index: 1, lat, lon, altFt, hdg, offsetNorthM: 0, offsetEastM: 0, radiusM: 0, bearingDeg: null }];
  if (n === 1 || radius <= 0) return out;
  for (let i = 1; i < n; i++) {
    const bearingDeg = (hdg + ((i - 1) * 360 / (n - 1))) % 360;
    const rad = bearingDeg * Math.PI / 180;
    const northM = Math.cos(rad) * radius;
    const eastM = Math.sin(rad) * radius;
    const p = offsetLatLonMeters(lat, lon, northM, eastM);
    out.push({
      index: i + 1,
      lat: p.lat,
      lon: p.lon,
      altFt,
      hdg,
      offsetNorthM: Math.round(northM * 10) / 10,
      offsetEastM: Math.round(eastM * 10) / 10,
      radiusM: radius,
      bearingDeg: Math.round(bearingDeg * 10) / 10
    });
  }
  return out;
}

function buildSpawnPlanForSite(site, defaults, kind, siteIndex) {
  const title = String(site?.objectTitle || site?.title || defaults.title || '').trim();
  const lat = toFiniteNumber(site?.lat, null);
  const lon = toFiniteNumber(site?.lon, null);
  const baseAltFt = toFiniteNumber(site?.altFt ?? site?.alt, defaults.altFt);
  const altOffsetFt = toFiniteNumber(site?.altOffsetFt, defaults.altOffsetFt || 0) || 0;
  const altFt = Number.isFinite(baseAltFt) ? baseAltFt + altOffsetFt : null;
  const hdg = toFiniteNumber(site?.hdg ?? site?.heading, defaults.hdg || 0);
  const count = clampInt(site?.count ?? defaults.count ?? 1, 1, kind === 'fire' ? 6 : 20);
  const radiusM = Math.max(0, toFiniteNumber(site?.radiusM ?? defaults.radiusM, 0) || 0);
  if (!title || !Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(altFt)) return [];
  return buildSmokeFieldPositions(lat, lon, altFt, hdg, count, radiusM).map((p) => ({
    ...p,
    title,
    kind,
    siteIndex,
    siteId: String(site?.siteId || `${kind}-${siteIndex}`),
    label: String(site?.label || `${kind} ${siteIndex}`),
    baseAltFt,
    altOffsetFt
  }));
}

function countByKind(items) {
  return items.reduce((acc, item) => {
    const key = item?.kind || 'object';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function buildRelativePosition(base, forwardM, rightM) {
  const hdgRad = Number(base.hdg || 0) * Math.PI / 180;
  const fwd = Number(forwardM) || 0;
  const right = Number(rightM) || 0;
  const northM = Math.cos(hdgRad) * fwd + (-Math.sin(hdgRad)) * right;
  const eastM = Math.sin(hdgRad) * fwd + Math.cos(hdgRad) * right;
  const p = offsetLatLonMeters(Number(base.lat), Number(base.lon), northM, eastM);
  return { ...p, northM, eastM };
}

function worldPointToRelativeScenePoint(base, point, fallback = {}) {
  const lat = toFiniteNumber(point?.worldLat ?? point?.lat, null);
  const lon = toFiniteNumber(point?.worldLon ?? point?.lon, null);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(Number(base?.lat)) || !Number.isFinite(Number(base?.lon))) {
    return null;
  }
  const earthRadiusM = 6371000;
  const northM = (lat - Number(base.lat)) * Math.PI / 180 * earthRadiusM;
  const eastM = (lon - Number(base.lon)) * Math.PI / 180 * earthRadiusM * Math.cos(Number(base.lat) * Math.PI / 180);
  const hdgRad = Number(base.hdg || 0) * Math.PI / 180;
  const forwardM = Math.cos(hdgRad) * northM + Math.sin(hdgRad) * eastM;
  const rightM = -Math.sin(hdgRad) * northM + Math.cos(hdgRad) * eastM;
  const altFt = toFiniteNumber(point?.worldAltFt ?? point?.altFt ?? point?.alt, toFiniteNumber(base.altFt, 0) + toFiniteNumber(fallback.altOffsetFt ?? fallback.altOffset, 0));
  return {
    forwardM,
    rightM,
    altOffsetFt: Number.isFinite(Number(base.altFt)) ? altFt - Number(base.altFt) : 0,
    lat,
    lon,
    altFt,
    hdg: normalizeHeading(base.hdg),
    northM,
    eastM
  };
}

function normalizeHeading(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return ((n % 360) + 360) % 360;
}

// Scene item heading. Items with randomYawDeg (loose luggage pieces) get a fresh
// random turn within ±randomYawDeg on every spawn so a group never stands in one row.
function sceneItemHeadingDeg(baseHdg, item = {}, random = Math.random) {
  const mode = String(item?.headingMode || '').trim().toLowerCase();
  if (mode === 'face_aircraft') return normalizeHeading(baseHdg + 180);
  const fixed = Number(item?.hdg ?? item?.heading);
  const heading = Number.isFinite(fixed) ? fixed : baseHdg + toFiniteNumber(item?.hdgOffsetDeg, 0);
  const randomYawDeg = Math.max(0, Math.min(180, toFiniteNumber(item?.randomYawDeg, 0) || 0));
  return normalizeHeading(heading + (randomYawDeg ? (random() * 2 - 1) * randomYawDeg : 0));
}

function uniqueStrings(values) {
  const out = [];
  for (const value of values || []) {
    const s = String(value || '').trim();
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

function buildTitleCandidates(title, extra = []) {
  const base = String(title || '').trim();
  const candidates = [base, ...(Array.isArray(extra) ? extra : [])];
  const paren = base.match(/\(([^)]+)\)/);
  if (paren) candidates.push(paren[1], base.replace(/\s*\([^)]+\)\s*/g, ' ').trim());
  if (/termac/i.test(base)) candidates.push(base.replace(/termac/ig, 'Tarmac'));
  if (/tarmac/i.test(base)) candidates.push(base.replace(/tarmac/ig, 'Termac'));
  return uniqueStrings(candidates);
}

// Frozen, cached view for read-only projections; falls back to a detached copy.
function readActiveRunView(manager, options = {}) {
  if (!manager) return null;
  return typeof manager.getActiveRunView === 'function' ? manager.getActiveRunView(options) : manager.getActiveRun?.(options) ?? null;
}

// Aufgebaute Szenenobjekte (Weltposition beim Aufbau) fuer die Abholpunkt-Diagnose GROUND_PICKUP;
// gesetzt vom Szenen-Controller, gelesen vom Missionsablauf (tracker-ground-spot.js).
let missionSceneObjectsProvider = null;
// Funk-Liste aus dem EFB fuer den Pax (v699): nur im Speicher, nie in Cloud oder Relay.
// Funk-Lage zentral im Tracker (v700, tracker-radio-service.js); der Pax liest daraus ueber den Mission-Worker.
let trackerRadioService = null;
const readPaxRadioList = () => (trackerRadioService
  ? require('./tracker-pax-lookups.js').normalizeRadioList(trackerRadioService.snapshot()) : null);
// Aktuell zustaendige Frequenz fuer Web (Statuspaket) und EFB (Kartenpaket), tracker-radio-service.js.
const trackerRadioWire = () => (trackerRadioService ? trackerRadioService.wire() : null);
const withTrackerRadioContext = projected => (trackerRadioService ? trackerRadioService.mapContext(projected) : projected);

function createMissionSmokeController(handle, getWs, syncId, pin, getLastGpsMsg = null, getGroundTrafficSnapshot = null, missionAuthority = null, missionShadow = null, onExecutionAck = null, onPayloadSnapshot = null, missionTransfer = null) {
  const missions = new Map();
  const scenes = new Map();
  missionSceneObjectsProvider = () => [...scenes.values()].flatMap(scene => (Array.isArray(scene.objects) ? scene.objects : [])
    .map(object => ({ kind: object.kind, role: object.role, lat: object.lat, lon: object.lon,
      sceneKind: scene.command?.targetSceneKind || '' })));
  let lastAuthorityMapProjectionSignature = '';
  let sceneOperationQueue = Promise.resolve();
  const sceneObjectOperationStates = new Map();
  const sceneObjectDesiredStates = new Map();
  let authorityReleasePending = false;
  const CREATE_EXCEPTION_GRACE_MS = 900;
  // Langsame Systeme vergeben Objekt-IDs erst nach 10-20 s. Solange keine
  // SimConnect-Exception kommt, auf den Originaltitel warten statt Ersatzobjekte
  // (Karton, Kaffeebecher) zusaetzlich anzufordern.
  const SCENE_SPAWN_SILENT_GRACE_MS = 17000;
  const LATE_ASSIGNED_RETENTION_MS = 30000;
  const pendingAssign = new Map();
  const lateAssignedRequests = new Map();
  const lateAssignedSceneObjects = new Map();
  const pendingPayloadReads = new Map();
  const pendingSceneGroundReads = new Map();
  const payloadReadDefCache = new Map();
  const payloadSetDefCache = new Map();
  const namedVarSetDefCache = new Map();
  const namedVarSetUnsupported = new Set();
  const trackedObjectIds = new Set();
  const activeBoardingScenes = new Set();
  const activeDeboardingScenes = new Set();
  const activeGroundVisitScenes = new Set();
  const activeManualPaxScenes = new Set();
  const pendingDeboardingContinuations = new Map();
  const pendingGroundVisitReleases = new Map();
  const lastExceptions = [];
  let nextReqId = 9300;
  let nextDefId = 9700;
  let teleportDefReady = false;
  let waypointDefReady = false;
  let parkingBrakeDefReady = false;
  let sceneGroundPositionDefId = null;
  let sceneGroundAltitudeDefId = null;
  let sarTargetReadDefId = null;
  const pendingSarTargetReads = new Map();
  let sceneGroundDefinitionsReady = false;
  let doorEventsReady = false;
  let inputEventsEnumerating = false;
  let inputEventsEnumerationDone = false;
  let doorLastAppliedState = null; // true=open, false=closed
  let doorLastAppliedAt = 0;
  let doorLastApplyOk = false;
  const inputEventHashCache = new Map();
  const pendingInputEventLookups = [];

  const enqueueSceneOperation = (sceneId, operation) => {
    const current = sceneOperationQueue.catch(() => {}).then(operation);
    sceneOperationQueue = current.catch(() => {});
    return current;
  };

  const deboardingContinuationKey = (commandId, sceneId = '') => String(commandId || sceneId || '').trim();

  const waitForDeboardingContinuation = (commandId, sceneId, timeoutMs = 150000) => {
    const key = deboardingContinuationKey(commandId, sceneId);
    if (!key) return Promise.resolve({ action: 'cancel', reason: 'missing_command_id' });
    return new Promise((resolve) => {
      const previous = pendingDeboardingContinuations.get(key);
      if (previous?.timer) clearTimeout(previous.timer);
      if (previous?.resolve) previous.resolve({ action: 'cancel', reason: 'replaced' });
      const timer = setTimeout(() => {
        pendingDeboardingContinuations.delete(key);
        resolve({ action: 'cancel', reason: 'farewell_timeout' });
      }, Math.max(10000, Number(timeoutMs) || 150000));
      pendingDeboardingContinuations.set(key, { key, sceneId: String(sceneId || ''), resolve, timer });
    });
  };

  const resolveDeboardingContinuation = (command, action = 'continue') => {
    const targetCommandId = String(command?.deboardingCommandId || command?.targetCommandId || '').trim();
    const sceneId = String(command?.sceneId || '').trim();
    const directKey = deboardingContinuationKey(targetCommandId, sceneId);
    let entry = pendingDeboardingContinuations.get(directKey) || null;
    if (!entry && !targetCommandId && sceneId) {
      entry = [...pendingDeboardingContinuations.values()].find(candidate => candidate.sceneId === sceneId) || null;
    }
    const ackType = action === 'cancel' ? 'mission_scene_deboarding_cancel_ack' : 'mission_scene_deboarding_continue_ack';
    if (!entry) {
      sendAck({ type: ackType, commandId: command?.commandId || null, sceneId, deboardingCommandId: targetCommandId, status: 'noop', error: 'no_pending_deboarding' });
      return false;
    }
    if (entry.timer) clearTimeout(entry.timer);
    pendingDeboardingContinuations.delete(entry.key);
    entry.resolve({ action, reason: command?.reason || action });
    sendAck({ type: ackType, commandId: command?.commandId || null, sceneId: entry.sceneId || sceneId, deboardingCommandId: targetCommandId || entry.key, status: 'ok' });
    return true;
  };

  const cancelDeboardingContinuationsForScene = (sceneId, reason = 'scene-clear') => {
    const keySceneId = String(sceneId || '');
    for (const entry of [...pendingDeboardingContinuations.values()]) {
      if (entry.sceneId !== keySceneId) continue;
      if (entry.timer) clearTimeout(entry.timer);
      pendingDeboardingContinuations.delete(entry.key);
      entry.resolve({ action: 'cancel', reason });
    }
  };

  const cancelAllDeboardingContinuations = (reason = 'scene-clear-all') => {
    for (const entry of [...pendingDeboardingContinuations.values()]) {
      if (entry.timer) clearTimeout(entry.timer);
      pendingDeboardingContinuations.delete(entry.key);
      entry.resolve({ action: 'cancel', reason });
    }
  };

  const groundVisitReleaseKey = (commandId, sceneId = '') => String(commandId || sceneId || '').trim();

  const waitForGroundVisitRelease = (commandId, sceneId, timeoutMs = 1800000) => {
    const key = groundVisitReleaseKey(commandId, sceneId);
    if (!key) return Promise.resolve({ action: 'cancel', reason: 'missing_command_id' });
    return new Promise((resolve) => {
      const previous = pendingGroundVisitReleases.get(key);
      if (previous?.timer) clearTimeout(previous.timer);
      if (previous?.resolve) previous.resolve({ action: 'cancel', reason: 'replaced' });
      const timer = setTimeout(() => {
        pendingGroundVisitReleases.delete(key);
        resolve({ action: 'cancel', reason: 'inspection_release_timeout' });
      }, clampInt(timeoutMs, 30000, 30 * 60 * 1000));
      pendingGroundVisitReleases.set(key, { key, sceneId: String(sceneId || ''), resolve, timer });
    });
  };

  const resolveGroundVisitRelease = (command, action = 'release') => {
    const targetCommandId = String(command?.visitCommandId || command?.targetCommandId || '').trim();
    const sceneId = String(command?.sceneId || '').trim();
    const directKey = groundVisitReleaseKey(targetCommandId, sceneId);
    let entry = pendingGroundVisitReleases.get(directKey) || null;
    if (!entry && !targetCommandId && sceneId) {
      entry = [...pendingGroundVisitReleases.values()].find(candidate => candidate.sceneId === sceneId) || null;
    }
    if (!entry) {
      sendAck({
        type: 'mission_scene_ground_visit_release_ack',
        commandId: command?.commandId || null,
        sceneId,
        visitCommandId: targetCommandId,
        status: 'noop',
        error: 'no_pending_ground_visit'
      });
      return false;
    }
    if (entry.timer) clearTimeout(entry.timer);
    pendingGroundVisitReleases.delete(entry.key);
    entry.resolve({ action, reason: command?.reason || action });
    sendAck({
      type: 'mission_scene_ground_visit_release_ack',
      commandId: command?.commandId || null,
      sceneId: entry.sceneId || sceneId,
      visitCommandId: targetCommandId || entry.key,
      status: 'ok'
    });
    return true;
  };

  const cancelGroundVisitReleasesForScene = (sceneId, reason = 'scene-clear') => {
    const keySceneId = String(sceneId || '');
    for (const entry of [...pendingGroundVisitReleases.values()]) {
      if (entry.sceneId !== keySceneId) continue;
      if (entry.timer) clearTimeout(entry.timer);
      pendingGroundVisitReleases.delete(entry.key);
      entry.resolve({ action: 'cancel', reason });
    }
  };

  const cancelAllGroundVisitReleases = (reason = 'scene-clear-all') => {
    for (const entry of [...pendingGroundVisitReleases.values()]) {
      if (entry.timer) clearTimeout(entry.timer);
      pendingGroundVisitReleases.delete(entry.key);
      entry.resolve({ action: 'cancel', reason });
    }
  };

  const ensureTeleportDefinition = () => {
    if (teleportDefReady) return true;
    try {
      handle.addToDataDefinition(TELEPORT_DEF_ID, 'PLANE LATITUDE', 'degrees', SimConnectDataType.FLOAT64);
      handle.addToDataDefinition(TELEPORT_DEF_ID, 'PLANE LONGITUDE', 'degrees', SimConnectDataType.FLOAT64);
      handle.addToDataDefinition(TELEPORT_DEF_ID, 'PLANE ALTITUDE', 'feet', SimConnectDataType.FLOAT64);
      handle.addToDataDefinition(TELEPORT_DEF_ID, 'PLANE HEADING DEGREES TRUE', 'degrees', SimConnectDataType.FLOAT64);
      teleportDefReady = true;
      debugLog('TELEPORT_DEF_READY');
      return true;
    } catch (err) {
      debugLog(`TELEPORT_DEF_ERROR ${err?.message || err}`);
      return false;
    }
  };

  const teleportObject = (objectId, pos) => {
    if (!ensureTeleportDefinition()) return false;
    try {
      const buf = new RawBuffer(32);
      buf.writeFloat64(Number(pos.lat));
      buf.writeFloat64(Number(pos.lon));
      buf.writeFloat64(Number(pos.altFt));
      buf.writeFloat64(Number(pos.hdg || 0));
      handle.setDataOnSimObject(TELEPORT_DEF_ID, objectId, { buffer: buf, arrayCount: 0, tagged: false });
      return true;
    } catch (err) {
      debugLog(`TELEPORT_ERROR objectId=${objectId} error=${err?.message || err}`);
      return false;
    }
  };

  const ensureSceneGroundDefinitions = () => {
    if (sceneGroundDefinitionsReady) return true;
    try {
      sceneGroundPositionDefId = nextDefId++;
      sceneGroundAltitudeDefId = nextDefId++;
      handle.addToDataDefinition(sceneGroundPositionDefId, 'Initial Position', null, SimConnectDataType.INITPOSITION);
      handle.addToDataDefinition(sceneGroundAltitudeDefId, 'Plane Altitude', 'feet', SimConnectDataType.FLOAT64, 0, SimConnectConstants.UNUSED);
      handle.mapClientEventToSimEvent(SCENE_GROUND_FREEZE_ALTITUDE_EVENT_ID, 'FREEZE_ALTITUDE_SET');
      sceneGroundDefinitionsReady = true;
      debugLog(`SCENE_GROUND_DEFS_READY positionDef=${sceneGroundPositionDefId} altitudeDef=${sceneGroundAltitudeDefId}`);
      return true;
    } catch (err) {
      debugLog(`SCENE_GROUND_DEFS_ERROR ${err?.message || err}`);
      return false;
    }
  };

  const requestSceneObjectGroundAltitude = (objectId, timeoutMs = 6000) => new Promise((resolve, reject) => {
    if (!ensureSceneGroundDefinitions()) return reject(new Error('scene_ground_definitions_unavailable'));
    const requestId = nextReqId++;
    const timer = setTimeout(() => {
      pendingSceneGroundReads.delete(requestId);
      reject(new Error('scene_ground_altitude_timeout'));
    }, Math.max(1500, Number(timeoutMs) || 6000));
    const pending = { resolve, reject, timer, objectId, sendId: null };
    pendingSceneGroundReads.set(requestId, pending);
    try {
      pending.sendId = handle.requestDataOnSimObject(
        requestId,
        sceneGroundAltitudeDefId,
        objectId,
        SimConnectPeriod.ONCE,
        0,
        0,
        0,
        0
      );
    } catch (err) {
      clearTimeout(timer);
      pendingSceneGroundReads.delete(requestId);
      reject(err);
    }
  });

  // Nur SAR-Fundstelle: Platz, Höhe und Bodenkontakt eines Objekts aus dem Sim lesen (objectId 0 = eigenes Flugzeug).
  const SAR_TARGET_READ_VARS = [['lat', 'PLANE LATITUDE', 'degrees'], ['lon', 'PLANE LONGITUDE', 'degrees'], ['altFt', 'PLANE ALTITUDE', 'feet'],
    ['aglFt', 'PLANE ALT ABOVE GROUND', 'feet'], ['onGround', 'SIM ON GROUND', 'Bool']];
  const readSarTargetObject = (objectId, timeoutMs = 4000) => new Promise((resolve, reject) => {
    const requestId = nextReqId++;
    const finish = (error, value) => {
      if (!pendingSarTargetReads.delete(requestId)) return;
      clearTimeout(pending.timer);
      if (error) reject(error); else resolve(value);
    };
    const pending = { objectId, sendId: null, finish, timer: setTimeout(() => finish(new Error('sar_target_read_timeout')), timeoutMs) };
    pendingSarTargetReads.set(requestId, pending);
    try {
      if (sarTargetReadDefId === null) {
        const definitionId = nextDefId++;
        for (const [, name, units] of SAR_TARGET_READ_VARS) handle.addToDataDefinition(definitionId, name, units, SimConnectDataType.FLOAT64);
        sarTargetReadDefId = definitionId;
      }
      pending.sendId = handle.requestDataOnSimObject(requestId, sarTargetReadDefId, objectId, SimConnectPeriod.ONCE, 0, 0, 0, 0);
    } catch (err) { finish(err); }
  });

  const stabilizeSceneGroundObject = async (objectId, title, plan = {}) => {
    const meta = homebaseAssetCatalog.objectDefinitionForTitle(title) || {};
    if (meta.liveGroundStabilization !== true) return { applied: false };
    if (!objectId || !ensureSceneGroundDefinitions()) return { applied: false, error: 'definitions_unavailable' };
    const userOffsetFt = toFiniteNumber(plan?.altOffsetFt, 0) || 0;
    const modelClearanceFt = toFiniteNumber(meta.groundClearanceFt, 0) || 0;
    try {
      // AssignedObjectID may arrive slightly before the object is fully writable.
      await sleep(180);
      handle.setDataOnSimObject(
        sceneGroundPositionDefId,
        objectId,
        [buildInitPos(plan.lat, plan.lon, plan.altFt, plan.hdg, true)]
      );
      await sleep(350);
      const groundAltitudeFt = await requestSceneObjectGroundAltitude(objectId);
      const altitudeFt = groundAltitudeFt + userOffsetFt + modelClearanceFt;
      handle.transmitClientEvent(
        objectId,
        SCENE_GROUND_FREEZE_ALTITUDE_EVENT_ID,
        1,
        SCENE_GROUND_EVENT_GROUP_PRIORITY_HIGHEST,
        SCENE_GROUND_EVENT_FLAG_GROUP_ID_IS_PRIORITY
      );
      const finalPosition = buildInitPos(plan.lat, plan.lon, altitudeFt, plan.hdg, false);
      handle.setDataOnSimObject(sceneGroundPositionDefId, objectId, [finalPosition]);
      await sleep(250);
      handle.setDataOnSimObject(sceneGroundPositionDefId, objectId, [finalPosition]);
      Object.assign(plan, {
        altitudeFt,
        altFt: altitudeFt,
        groundAltitudeFt,
        modelGroundClearanceFt: modelClearanceFt,
        groundStabilized: true
      });
      debugLog(`SCENE_GROUND_STABILIZED objectId=${objectId} title="${title}" groundAltFt=${groundAltitudeFt} userOffsetFt=${userOffsetFt} clearanceFt=${modelClearanceFt} finalAltFt=${altitudeFt}`);
      return { applied: true, altitudeFt, groundAltitudeFt, modelGroundClearanceFt: modelClearanceFt };
    } catch (err) {
      debugLog(`SCENE_GROUND_STABILIZE_ERROR objectId=${objectId} title="${title}" error=${err?.message || err}`);
      return { applied: false, error: err?.message || String(err) };
    }
  };

  const ensureWaypointDefinition = () => {
    if (waypointDefReady) return true;
    try {
      handle.addToDataDefinition(WAYPOINT_DEF_ID, 'AI WAYPOINT LIST', 'number', SimConnectDataType.WAYPOINT);
      waypointDefReady = true;
      debugLog('WAYPOINT_DEF_READY');
      return true;
    } catch (err) {
      debugLog(`WAYPOINT_DEF_ERROR ${err?.message || err}`);
      return false;
    }
  };

  const sendWaypointRoute = (objectId, points, speedKts = 5) => {
    if (!ensureWaypointDefinition()) return false;
    const route = (points || [])
      .filter(p => Number.isFinite(Number(p?.lat)) && Number.isFinite(Number(p?.lon)) && Number.isFinite(Number(p?.altFt)))
      .map((p) => {
        const wp = new Waypoint();
        wp.latitude = Number(p.lat);
        wp.longitude = Number(p.lon);
        wp.altitude = Number(p.altFt);
        wp.flags = SimConnectConstants.WAYPOINT_ON_GROUND | SimConnectConstants.WAYPOINT_SPEED_REQUESTED;
        wp.speed = Math.max(0.5, Number(speedKts) || 5);
        wp.throttle = 0;
        return wp;
      });
    if (route.length === 0) return false;
    try {
      handle.setDataOnSimObject(WAYPOINT_DEF_ID, objectId, route);
      const last = route[route.length - 1];
      debugLog(`WAYPOINT_ROUTE_SENT objectId=${objectId} points=${route.length} speedKts=${Math.max(0.5, Number(speedKts) || 5)} targetLat=${last?.latitude ?? ''} targetLon=${last?.longitude ?? ''}`);
      return true;
    } catch (err) {
      debugLog(`WAYPOINT_ROUTE_ERROR objectId=${objectId} points=${route.length} error=${err?.message || err}`);
      return false;
    }
  };

  // Personen-Figuren aus dem Pack laufen höchstens mit ihrem maxWalkKts (Katalog person-Block);
  // Tarmac und unbekannte Titel behalten das angeforderte Tempo.
  const personWalkSpeedKts = (obj, requestedKts) => {
    const requested = Math.max(0.5, Number(requestedKts) || 0.5);
    const title = String(obj?.title || obj?.requestedTitle || '').trim();
    const max = Number(homebaseAssetCatalog.personModelForTitle?.(title)?.maxWalkKts);
    return Number.isFinite(max) && max > 0 ? Math.min(requested, max) : requested;
  };

  const ensureParkingBrakeDefinition = () => {
    if (parkingBrakeDefReady) return true;
    try {
      handle.addToDataDefinition(PARKING_BRAKE_DEF_ID, 'BRAKE PARKING POSITION', 'Bool', SimConnectDataType.INT32);
      parkingBrakeDefReady = true;
      debugLog('PARKING_BRAKE_DEF_READY');
      return true;
    } catch (err) {
      debugLog(`PARKING_BRAKE_DEF_ERROR ${err?.message || err}`);
      return false;
    }
  };

  const setObjectParkingBrake = (objectId, engaged = true, reason = 'scene-vehicle-hold') => {
    if (!objectId || !ensureParkingBrakeDefinition()) return false;
    try {
      const buf = new RawBuffer(4);
      buf.writeInt32(engaged ? 1 : 0);
      handle.setDataOnSimObject(PARKING_BRAKE_DEF_ID, objectId, { buffer: buf, arrayCount: 0, tagged: false });
      debugLog(`SCENE_VEHICLE_BRAKE objectId=${objectId} engaged=${engaged ? 1 : 0} reason=${reason}`);
      return true;
    } catch (err) {
      debugLog(`SCENE_VEHICLE_BRAKE_ERROR objectId=${objectId} engaged=${engaged ? 1 : 0} reason=${reason} error=${err?.message || err}`);
      return false;
    }
  };

  const holdVehicleAtPoint = (objectId, point, reason = 'scene-vehicle-hold') => {
    const holdSent = sendWaypointRoute(objectId, [point], 0.5);
    const brakeSet = setObjectParkingBrake(objectId, true, reason);
    setTimeout(() => setObjectParkingBrake(objectId, true, `${reason}-retry1`), 350);
    setTimeout(() => setObjectParkingBrake(objectId, true, `${reason}-retry2`), 1200);
    debugLog(`SCENE_VEHICLE_HOLD objectId=${objectId} holdSent=${holdSent ? 1 : 0} brakeSet=${brakeSet ? 1 : 0} reason=${reason}`);
    return holdSent || brakeSet;
  };

  const ensureDoorEvents = () => {
    if (doorEventsReady) return true;
    try {
      handle.mapClientEventToSimEvent(DOOR_OPEN_EVENT_ID, 'OPEN_AIRCRAFT_DOORS');
      handle.mapClientEventToSimEvent(DOOR_CLOSE_EVENT_ID, 'CLOSE_AIRCRAFT_DOORS');
      handle.mapClientEventToSimEvent(DOOR_TOGGLE_EVENT_ID, 'TOGGLE_AIRCRAFT_EXIT');
      try {
        handle.mapClientEventToSimEvent(DOOR_OPEN_SINGLE_EVENT_ID, 'OPEN_AIRCRAFT_DOOR');
        handle.mapClientEventToSimEvent(DOOR_CLOSE_SINGLE_EVENT_ID, 'CLOSE_AIRCRAFT_DOOR');
      } catch (err) {
        debugLog(`DOOR_EVENTS_OPTIONAL_MAP_WARN ${err?.message || err}`);
      }
      doorEventsReady = true;
      debugLog('DOOR_EVENTS_READY');
      return true;
    } catch (err) {
      debugLog(`DOOR_EVENTS_ERROR ${err?.message || err}`);
      return false;
    }
  };

  const sendDoorClientEvent = (eventId, value, label, reason) => {
    try {
      if (typeof handle.transmitClientEventEx === 'function') {
        handle.transmitClientEventEx(
          SimConnectConstants.OBJECT_ID_USER,
          eventId,
          1,
          EventFlag.EVENT_FLAG_GROUPID_IS_PRIORITY,
          value,
          0,
          0,
          0,
          0
        );
      } else {
        handle.transmitClientEvent(
          SimConnectConstants.OBJECT_ID_USER,
          eventId,
          value,
          1,
          EventFlag.EVENT_FLAG_GROUPID_IS_PRIORITY
        );
      }
      trackerLog(`🚪 Door event: ${label}=${value} (${reason})`);
      debugLog(`DOOR_EVENT_SENT label=${label} value=${value} reason=${reason}`);
      return true;
    } catch (err) {
      debugLog(`DOOR_EVENT_ERROR label=${label} value=${value} reason=${reason} error=${err?.message || err}`);
      return false;
    }
  };

  const normalizeInputEventName = (name) => String(name || '').trim().replace(/^B:/i, '').toLowerCase();
  const compactInputEventName = (name) => normalizeInputEventName(name).replace(/[^a-z0-9]/g, '');

  const isInputEventFuzzyMatch = (cachedName, requestedName) => {
    const cached = normalizeInputEventName(cachedName);
    const requested = normalizeInputEventName(requestedName);
    const cachedCompact = compactInputEventName(cached);
    const requestedCompact = compactInputEventName(requested);
    if (!cachedCompact || !requestedCompact) return false;
    if (cachedCompact === requestedCompact || cachedCompact.includes(requestedCompact)) return true;
    const requestedWithoutLever = requestedCompact.replace(/^lever/, '');
    if (requestedWithoutLever && cachedCompact.includes(requestedWithoutLever)) return true;
    if (requestedCompact.includes('doorlatch')) {
      return ['door', 'latch', 'toggle'].every((token) => cached.includes(token) || cachedCompact.includes(token));
    }
    return false;
  };

  const findInputEventHash = (names = []) => {
    const list = Array.isArray(names) ? names : [names];
    for (const name of list) {
      const hash = inputEventHashCache.get(normalizeInputEventName(name));
      if (hash !== undefined && hash !== null) return hash;
    }
    for (const [cachedName, hash] of inputEventHashCache.entries()) {
      const requestedName = list.find((name) => isInputEventFuzzyMatch(cachedName, name));
      if (requestedName && hash !== undefined && hash !== null) {
        debugLog(`INPUT_EVENT_FUZZY_MATCH requested=${normalizeInputEventName(requestedName)} matched=${cachedName}`);
        return hash;
      }
    }
    return null;
  };

  const resolvePendingInputEventLookups = () => {
    for (let i = pendingInputEventLookups.length - 1; i >= 0; i -= 1) {
      const pending = pendingInputEventLookups[i];
      const hash = findInputEventHash(pending.names);
      if (hash !== null || inputEventsEnumerationDone) {
        pendingInputEventLookups.splice(i, 1);
        clearTimeout(pending.timer);
        pending.resolve(hash);
      }
    }
  };

  const cacheInputEventDescriptors = (descriptors = []) => {
    let added = 0;
    descriptors.forEach((descriptor) => {
      const name = String(descriptor?.name || '').trim();
      const hash = descriptor?.inputEventIdHash;
      if (!name || hash === undefined || hash === null) return;
      const key = normalizeInputEventName(name);
      if (!inputEventHashCache.has(key)) added++;
      inputEventHashCache.set(key, hash);
    });
    return added;
  };

  const requestInputEventEnumeration = (reason = 'input-event') => {
    if (inputEventsEnumerationDone || inputEventsEnumerating) return true;
    if (typeof handle.enumerateInputEvents !== 'function') {
      debugLog(`INPUT_EVENT_ENUM_UNSUPPORTED reason=${reason}`);
      inputEventsEnumerationDone = true;
      resolvePendingInputEventLookups();
      return false;
    }
    try {
      handle.enumerateInputEvents(INPUT_EVENT_ENUM_REQUEST_ID);
      inputEventsEnumerating = true;
      debugLog(`INPUT_EVENT_ENUM_REQUEST reason=${reason}`);
      setTimeout(() => {
        if (!inputEventsEnumerating) return;
        inputEventsEnumerating = false;
        inputEventsEnumerationDone = true;
        debugLog(`INPUT_EVENT_ENUM_TIMEOUT cached=${inputEventHashCache.size} reason=${reason}`);
        resolvePendingInputEventLookups();
      }, 1600);
      return true;
    } catch (err) {
      inputEventsEnumerating = false;
      inputEventsEnumerationDone = true;
      debugLog(`INPUT_EVENT_ENUM_ERROR reason=${reason} error=${err?.message || err}`);
      resolvePendingInputEventLookups();
      return false;
    }
  };

  const resolveInputEventHash = async (names = [], reason = 'input-event') => {
    const found = findInputEventHash(names);
    if (found !== null) return found;
    if (inputEventsEnumerationDone) return null;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        const index = pendingInputEventLookups.findIndex((pending) => pending.resolve === resolve);
        if (index >= 0) pendingInputEventLookups.splice(index, 1);
        resolve(findInputEventHash(names));
      }, 1650);
      pendingInputEventLookups.push({ names: Array.isArray(names) ? names : [names], resolve, timer });
      requestInputEventEnumeration(reason);
    });
  };

  const setInputEventByNameCandidates = async (names = [], value = 1, reason = 'input-event') => {
    if (typeof handle.setInputEvent !== 'function') {
      debugLog(`INPUT_EVENT_SET_UNSUPPORTED names=${(Array.isArray(names) ? names : [names]).join(',')} reason=${reason}`);
      return false;
    }
    const hash = await resolveInputEventHash(names, reason);
    if (hash === null || hash === undefined) {
      debugLog(`INPUT_EVENT_HASH_MISSING names=${(Array.isArray(names) ? names : [names]).join(',')} reason=${reason}`);
      return false;
    }
    try {
      handle.setInputEvent(hash, value);
      debugLog(`INPUT_EVENT_SET hash=${hash.toString()} value=${value} reason=${reason}`);
      return true;
    } catch (err) {
      debugLog(`INPUT_EVENT_SET_ERROR hash=${hash.toString()} value=${value} reason=${reason} error=${err?.message || err}`);
      return false;
    }
  };

  const ensureNamedVarSetDefinition = (name, units = 'number') => {
    const varName = String(name || '').trim();
    const unitName = String(units || 'number').trim() || 'number';
    if (!varName) return null;
    const key = `${varName}|${unitName}`;
    if (namedVarSetUnsupported.has(key)) return null;
    if (namedVarSetDefCache.has(key)) return namedVarSetDefCache.get(key);
    try {
      const defId = nextDefId++;
      const hr = handle.addToDataDefinition(defId, varName, unitName, SimConnectDataType.FLOAT64);
      if (typeof hr === 'number' && hr < 0) {
        namedVarSetUnsupported.add(key);
        debugLog(`A2A_VAR_DEF_UNSUPPORTED name=${varName} units=${unitName} hr=${hr}`);
        return null;
      }
      namedVarSetDefCache.set(key, defId);
      debugLog(`A2A_VAR_DEF_READY name=${varName} units=${unitName} defId=${defId}`);
      return defId;
    } catch (err) {
      namedVarSetUnsupported.add(key);
      debugLog(`A2A_VAR_DEF_ERROR name=${varName} units=${unitName} error=${err?.message || err}`);
      return null;
    }
  };

  const setNamedVarValue = (name, value, units = 'number', reason = 'door') => {
    const defId = ensureNamedVarSetDefinition(name, units);
    if (!defId) return false;
    try {
      const buf = new RawBuffer(8);
      buf.writeFloat64(Number(value) || 0);
      handle.setDataOnSimObject(defId, SimConnectConstants.OBJECT_ID_USER, { buffer: buf, arrayCount: 0, tagged: false });
      debugLog(`A2A_VAR_SET name=${name} units=${units} value=${Number(value) || 0} reason=${reason}`);
      return true;
    } catch (err) {
      debugLog(`A2A_VAR_SET_ERROR name=${name} units=${units} value=${Number(value) || 0} reason=${reason} error=${err?.message || err}`);
      return false;
    }
  };

  const setNamedVarFromCandidates = (candidates = [], value = 0, unitsList = ['number', 'Bool', 'bool'], reason = 'door') => {
    const names = uniqueStrings(Array.isArray(candidates) ? candidates : []);
    const units = uniqueStrings(Array.isArray(unitsList) ? unitsList : [unitsList]);
    for (const name of names) {
      for (const unit of units) {
        if (setNamedVarValue(name, value, unit || 'number', reason)) return true;
      }
    }
    return false;
  };

  const buildDoorVarCandidates = (doorIndex = 1, baseName = 'Door') => {
    const idx = clampInt(doorIndex, 1, 4);
    const useIndices = idx === 1 ? [1, 2] : [idx, 1, 2];
    const out = [];
    const nameVariants = (n) => {
      const cleanBaseName = String(baseName || '');
      const variants = [];
      // A2A Comanche often uses Door1Handle / Door1Latch (index in the middle).
      if (/^Door.*Handle$/i.test(cleanBaseName)) variants.push(`Door${n}Handle`);
      if (/^Door.*Latch$/i.test(cleanBaseName)) variants.push(`Door${n}Latch`);
      if (/^ExitOpen$/i.test(cleanBaseName)) variants.push(`Exit${n}Open`);
      variants.push(cleanBaseName + String(n));
      return uniqueStrings(variants);
    };
    useIndices.forEach((n) => {
      nameVariants(n).forEach((name) => {
        out.push(`L:${name}`);
        out.push(`L:1:${name}`);
        out.push(`Z:${name}`);
      });
    });
    return uniqueStrings(out);
  };

  const setA2aDoorByLVars = async (openDoor, doorIndex = 1, reason = 'boarding', profile = 'a2a', options = {}) => {
    const handleVars = buildDoorVarCandidates(doorIndex, 'DoorHandle');
    const latchVars = buildDoorVarCandidates(doorIndex, 'DoorLatch');
    const exitVars = buildDoorVarCandidates(doorIndex, 'ExitOpen');
    const openVars = buildDoorVarCandidates(doorIndex, 'DoorOpen').concat(buildDoorVarCandidates(doorIndex, 'CabinDoorOpen'));
    const action = openDoor ? 'OPEN' : 'CLOSE';
    const opts = options && typeof options === 'object' ? options : {};
    const isPa24Profile = /pa24|comanche/i.test(String(profile || ''));
    const writeOpenPosition = Object.prototype.hasOwnProperty.call(opts, 'writeOpenPosition')
      ? opts.writeOpenPosition !== false
      : true;
    const writeLatch = opts.writeLatch !== false;
    const latchUnlockValue = Number.isFinite(Number(opts.latchUnlockValue))
      ? Number(opts.latchUnlockValue)
      : (isPa24Profile ? 1 : 0);
    const latchLockValue = Number.isFinite(Number(opts.latchLockValue))
      ? Number(opts.latchLockValue)
      : (isPa24Profile ? 0 : 1);
    const handleOpenValue = Number.isFinite(Number(opts.handleOpenValue)) ? Number(opts.handleOpenValue) : 1;
    const handleCloseValue = Number.isFinite(Number(opts.handleCloseValue)) ? Number(opts.handleCloseValue) : 0;
    debugLog(`A2A_DOOR_LVAR_${action}_START profile=${profile} doorIndex=${doorIndex} writeOpenPosition=${writeOpenPosition ? 1 : 0} writeLatch=${writeLatch ? 1 : 0} handleOpen=${handleOpenValue} handleClose=${handleCloseValue} latchUnlock=${latchUnlockValue} latchLock=${latchLockValue} reason=${reason}`);

    let ok = false;
    if (openDoor) {
      if (writeLatch) ok = setNamedVarFromCandidates(latchVars, latchUnlockValue, ['number', 'Bool', 'bool'], `${reason}-latch-unlock`) || ok;
      await sleep(80);
      ok = setNamedVarFromCandidates(handleVars, handleOpenValue, ['Bool', 'bool', 'number'], `${reason}-handle-open`) || ok;
      if (writeOpenPosition) {
        ok = setNamedVarFromCandidates(openVars, 1, ['Bool', 'bool', 'number'], `${reason}-openvar-bool`) || ok;
        ok = setNamedVarFromCandidates(openVars, 100, ['percent'], `${reason}-openvar-percent`) || ok;
        await sleep(80);
        ok = setNamedVarFromCandidates(exitVars, 1, ['Bool', 'bool', 'number'], `${reason}-exit-open-bool`) || ok;
        ok = setNamedVarFromCandidates(exitVars, 100, ['percent'], `${reason}-exit-open-percent`) || ok;
      }
    } else {
      ok = setNamedVarFromCandidates(handleVars, handleCloseValue, ['Bool', 'bool', 'number'], `${reason}-handle-close`) || ok;
      if (writeOpenPosition) {
        ok = setNamedVarFromCandidates(openVars, 0, ['Bool', 'bool', 'number', 'percent'], `${reason}-openvar-0`) || ok;
        await sleep(70);
        ok = setNamedVarFromCandidates(exitVars, 0, ['percent', 'number', 'Bool', 'bool'], `${reason}-exit-close`) || ok;
        await sleep(70);
      }
      if (writeLatch) ok = setNamedVarFromCandidates(latchVars, latchLockValue, ['number', 'Bool', 'bool'], `${reason}-latch-lock`) || ok;
    }
    debugLog(`A2A_DOOR_LVAR_${action}_DONE profile=${profile} doorIndex=${doorIndex} status=${ok ? 'ok' : 'error'} reason=${reason}`);
    return ok;
  };

  const buildGenericExitOpenCandidates = (doorIndex = 1) => {
    const idx = clampInt(doorIndex, 0, 8);
    const indices = uniqueStrings([String(idx), '1', '0', '2']);
    const vars = [];
    indices.forEach((token) => {
      vars.push(`EXIT OPEN:${token}`);
      vars.push(`INTERACTIVE POINT OPEN:${token}`);
      vars.push(`INTERACTIVE POINT GOAL:${token}`);
    });
    if (idx === 1) vars.push('CANOPY OPEN');
    return uniqueStrings(vars);
  };

  const setGenericDoorBySimVars = async (openDoor, doorIndex = 1, reason = 'boarding') => {
    const valuePrimary = openDoor ? 100 : 0;
    const valueBool = openDoor ? 1 : 0;
    const candidates = buildGenericExitOpenCandidates(doorIndex);
    let ok = false;
    candidates.forEach((name) => {
      ok = setNamedVarValue(name, valueBool, 'number', `${reason}-simvar-number`) || ok;
      ok = setNamedVarValue(name, valueBool, 'Bool', `${reason}-simvar-bool`) || ok;
      ok = setNamedVarValue(name, valuePrimary, 'percent', `${reason}-simvar-percent`) || ok;
    });
    debugLog(`DOOR_GENERIC_SIMVAR_${openDoor ? 'OPEN' : 'CLOSE'} candidates=${candidates.join(',')} status=${ok ? 'ok' : 'error'} reason=${reason}`);
    await sleep(70);
    return ok;
  };

  const setGenericDoorByEvents = async (openDoor, doorIndex = 1, reason = 'boarding') => {
    if (!ensureDoorEvents()) return false;
    const idx = clampInt(doorIndex, 0, 8);
    const indices = [...new Set([idx, 1, 0, 2].filter(v => Number.isFinite(v) && v >= 0 && v <= 8))];
    const eventId = openDoor ? DOOR_OPEN_EVENT_ID : DOOR_CLOSE_EVENT_ID;
    const label = openDoor ? 'OPEN_AIRCRAFT_DOORS' : 'CLOSE_AIRCRAFT_DOORS';
    const singleEventId = openDoor ? DOOR_OPEN_SINGLE_EVENT_ID : DOOR_CLOSE_SINGLE_EVENT_ID;
    const singleLabel = openDoor ? 'OPEN_AIRCRAFT_DOOR' : 'CLOSE_AIRCRAFT_DOOR';
    const toggleLabel = 'TOGGLE_AIRCRAFT_EXIT';
    let ok = false;
    for (const eventIndex of indices) {
      ok = sendDoorClientEvent(eventId, eventIndex, label, `${reason}-idx-${eventIndex}`) || ok;
      await sleep(60);
      // Some default aircraft only react to singular open/close events.
      ok = sendDoorClientEvent(singleEventId, eventIndex, singleLabel, `${reason}-single-idx-${eventIndex}`) || ok;
      await sleep(60);
    }
    let toggleOk = false;
    // Toggle only as last resort for opening; toggling while closing can re-open doors.
    if (!ok && openDoor) {
      for (const eventIndex of indices) {
        toggleOk = sendDoorClientEvent(DOOR_TOGGLE_EVENT_ID, eventIndex, toggleLabel, `${reason}-toggle-idx-${eventIndex}`) || toggleOk;
        await sleep(60);
      }
    }
    const finalOk = ok || toggleOk;
    debugLog(`DOOR_GENERIC_EVENT_${openDoor ? 'OPEN' : 'CLOSE'} indices=${indices.join(',')} status=${finalOk ? 'ok' : 'error'} directOk=${ok ? 1 : 0} toggleOk=${toggleOk ? 1 : 0} reason=${reason}`);
    return finalOk;
  };

  const PA24_OPEN_HANDLE_DELAY_MS = 900;
  const PA24_CLOSE_LATCH_DELAY_MS = 3000;
  const PA24_LATCH_UNLOCK_VALUE = 0;
  const PA24_LATCH_LOCK_VALUE = 1;
  const PA24_HANDLE_OPEN_VALUE = 1;
  const PA24_HANDLE_CLOSE_VALUE = 0;

  const setPa24ExactLVar = (name, value, units, reason) => {
    return setNamedVarValue(name, value, units, reason);
  };

  const setPa24ComancheDoorByExactLVars = async (openDoor, doorIndex = 1, reason = 'boarding') => {
    const idx = clampInt(doorIndex, 1, 4);
    const latchName = `L:Door${idx}Latch`;
    const handleName = `L:Door${idx}Handle`;
    const action = openDoor ? 'OPEN' : 'CLOSE';
    debugLog(`PA24_DOOR_EXACT_${action}_START doorIndex=${idx} handleName=${handleName} latchName=${latchName} openHandleDelayMs=${PA24_OPEN_HANDLE_DELAY_MS} closeLatchDelayMs=${PA24_CLOSE_LATCH_DELAY_MS} handleOpen=${PA24_HANDLE_OPEN_VALUE} handleClose=${PA24_HANDLE_CLOSE_VALUE} latchUnlock=${PA24_LATCH_UNLOCK_VALUE} latchLock=${PA24_LATCH_LOCK_VALUE} reason=${reason}`);
    let ok = false;
    if (openDoor) {
      ok = setPa24ExactLVar(latchName, PA24_LATCH_UNLOCK_VALUE, 'number', `${reason}-latch-unlock`) || ok;
      await sleep(PA24_OPEN_HANDLE_DELAY_MS);
      ok = setPa24ExactLVar(handleName, PA24_HANDLE_OPEN_VALUE, 'Bool', `${reason}-handle-open`) || ok;
    } else {
      ok = setPa24ExactLVar(handleName, PA24_HANDLE_CLOSE_VALUE, 'Bool', `${reason}-handle-close`) || ok;
      await sleep(PA24_CLOSE_LATCH_DELAY_MS);
      ok = setPa24ExactLVar(latchName, PA24_LATCH_LOCK_VALUE, 'number', `${reason}-latch-lock`) || ok;
    }
    debugLog(`PA24_DOOR_EXACT_${action}_DONE doorIndex=${idx} status=${ok ? 'ok' : 'error'} reason=${reason}`);
    return ok;
  };

  const holdPa24ComancheDoorOpen = async (doorIndex = 1, reason = 'door-hold-open') => {
    const idx = clampInt(doorIndex, 1, 4);
    const handleName = `L:Door${idx}Handle`;
    debugLog(`PA24_DOOR_EXACT_HOLD_START doorIndex=${idx} handleName=${handleName} handleOpen=${PA24_HANDLE_OPEN_VALUE} reason=${reason}`);
    const ok = setPa24ExactLVar(handleName, PA24_HANDLE_OPEN_VALUE, 'Bool', `${reason}-handle-open`);
    debugLog(`PA24_DOOR_EXACT_HOLD_DONE doorIndex=${idx} status=${ok ? 'ok' : 'error'} reason=${reason}`);
    return ok;
  };

  const setPa24ComancheDoor = async (openDoor, doorIndex = 1, reason = 'boarding') => {
    const action = openDoor ? 'OPEN' : 'CLOSE';
    debugLog(`DOOR_PA24_${action}_START reason=${reason} doorIndex=${doorIndex}`);
    // PA24 door state is explicit via LVars. Do not send latch toggle/input
    // events here: they can flip an already-correct state back again.
    const lvarOk = await setPa24ComancheDoorByExactLVars(openDoor, doorIndex, reason);
    debugLog(`DOOR_PA24_${action}_DONE status=${lvarOk ? 'ok' : 'error'} inputLatchOk=0 eventOk=0 lvarOk=${lvarOk ? 1 : 0} reason=${reason}`);
    return lvarOk;
  };

  const setUserAircraftDoor = async (openDoor, doorIndex = 1, reason = 'boarding', doorProfile = 'default') => {
    const profile = String(doorProfile || 'default').trim().toLowerCase();
    const now = Date.now();
    // Duplicate-open suppression caused missed Comanche openings in practice.
    // Keep suppression only for repeated/early close commands.
    const sameCloseRecent = !openDoor
      && doorLastApplyOk
      && doorLastAppliedState === false
      && (now - doorLastAppliedAt) <= 5000;
    if (sameCloseRecent) {
      debugLog(`DOOR_SKIP_DUPLICATE_CLOSE profile=${profile} ageMs=${now - doorLastAppliedAt} reason=${reason}`);
      return true;
    }
    if (!openDoor && doorLastApplyOk && doorLastAppliedState === true && (now - doorLastAppliedAt) < 2200) {
      debugLog(`DOOR_SKIP_EARLY_CLOSE profile=${profile} ageMs=${now - doorLastAppliedAt} reason=${reason}`);
      return true;
    }
    trackerLog(`🚪 Door ${openDoor ? 'open' : 'close'} profile=${profile} index=${doorIndex} (${reason})`);
    const isComancheProfile = (profile === 'pa24_comanche' || profile === 'pa24' || profile === 'comanche');
    if (isComancheProfile) {
      const idx = clampInt(doorIndex, 1, 4);
      const pa24Ok = await setPa24ComancheDoor(openDoor, idx, `${reason}-idx-${idx}`);
      doorLastApplyOk = pa24Ok;
      if (pa24Ok) {
        doorLastAppliedState = !!openDoor;
        doorLastAppliedAt = Date.now();
      }
      debugLog(`DOOR_${openDoor ? 'OPEN' : 'CLOSE'}_DONE profile=${profile} index=${doorIndex} status=${pa24Ok ? 'ok' : 'error'} specificOk=${pa24Ok ? 1 : 0} genericOk=0 reason=${reason}`);
      return pa24Ok;
    }
    const tryIndices = [...new Set([
      clampInt(doorIndex, 0, 8),
      1,
      0,
      2
    ])];
    let anySpecificOk = false;
    let anyGenericOk = false;
    for (const idx of tryIndices) {
      const isA2aProfile = profile.includes('a2a');
      if (profile.includes('a2a')) {
        const lvarOk = await setA2aDoorByLVars(openDoor, idx, `${reason}-idx-${idx}`, profile);
        anySpecificOk = anySpecificOk || lvarOk;
      }
      // For A2A, generic door events can fight with custom LVar/event logic.
      // Use generic path only as fallback when specific handling did not succeed.
      if (isA2aProfile && anySpecificOk) {
        break;
      }
      // Default aircraft path: apply both SimVar set and key events to increase compatibility.
      const simVarOk = await setGenericDoorBySimVars(openDoor, idx, `${reason}-idx-${idx}`);
      const eventOk = await setGenericDoorByEvents(openDoor, idx, `${reason}-idx-${idx}`);
      anyGenericOk = anyGenericOk || simVarOk || eventOk;
      if (anyGenericOk) break;
    }
    const finalOk = anySpecificOk || anyGenericOk;
    doorLastApplyOk = finalOk;
    if (finalOk) {
      doorLastAppliedState = !!openDoor;
      doorLastAppliedAt = Date.now();
    }
    debugLog(`DOOR_${openDoor ? 'OPEN' : 'CLOSE'}_DONE profile=${profile} index=${doorIndex} status=${finalOk ? 'ok' : 'error'} specificOk=${anySpecificOk ? 1 : 0} genericOk=${anyGenericOk ? 1 : 0} reason=${reason}`);
    return finalOk;
  };

  const startUserAircraftDoorOpenHold = (doorIndex = 1, reason = 'door-hold-open', doorProfile = 'default', maxMs = 45000) => {
    const profile = String(doorProfile || 'default').trim().toLowerCase();
    const isComancheProfile = (profile === 'pa24_comanche' || profile === 'pa24' || profile === 'comanche');
    const isA2aProfile = profile.includes('a2a');
    if (!isComancheProfile && !isA2aProfile) return null;
    const idx = clampInt(doorIndex, 0, 8);
    const holdMaxMs = clampInt(maxMs, 5000, 90000);
    const startedAt = Date.now();
    const intervalMs = 1250;
    let active = true;
    let inFlight = false;
    let tick = 0;
    let timer = null;
    const runHold = async (why = 'interval') => {
      if (!active || inFlight) return;
      if ((Date.now() - startedAt) > holdMaxMs) {
        active = false;
        if (timer) clearInterval(timer);
        debugLog(`DOOR_HOLD_OPEN_TIMEOUT profile=${profile} index=${idx} ageMs=${Date.now() - startedAt} reason=${reason}`);
        return;
      }
      inFlight = true;
      tick++;
      try {
        if (isComancheProfile) {
          await holdPa24ComancheDoorOpen(idx, `${reason}-hold-${tick}-${why}`);
        } else {
          await setA2aDoorByLVars(true, idx, `${reason}-hold-${tick}-${why}`, profile);
        }
      } catch (err) {
        debugLog(`DOOR_HOLD_OPEN_ERROR profile=${profile} index=${idx} tick=${tick} reason=${reason} error=${err?.message || err}`);
      } finally {
        inFlight = false;
      }
    };
    timer = setInterval(() => {
      runHold('interval').catch(() => {});
    }, intervalMs);
    setTimeout(() => {
      runHold('initial').catch(() => {});
    }, 650);
    debugLog(`DOOR_HOLD_OPEN_START profile=${profile} index=${idx} intervalMs=${intervalMs} maxMs=${holdMaxMs} reason=${reason}`);
    return (stopReason = 'stop') => {
      if (!active && !timer) return;
      active = false;
      if (timer) clearInterval(timer);
      timer = null;
      debugLog(`DOOR_HOLD_OPEN_STOP profile=${profile} index=${idx} ticks=${tick} ageMs=${Date.now() - startedAt} reason=${reason} stopReason=${stopReason}`);
    };
  };

  const clampPayloadStationCount = (value, fallback = 12) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return Math.max(1, Math.min(20, Math.round(fallback)));
    return Math.max(1, Math.min(20, Math.round(n)));
  };

  const PA24_PAYLOAD_ADAPTER = 'pa24_accusim';
  const PA24_PAYLOAD_SEAT_SETTLE_MS = 220;
  const PA24_PAYLOAD_LVARS = [
    ...[1, 2, 3, 4].map((seat) => ({
      key: `Seat${seat}Character`,
      name: `L:Seat${seat}Character`,
      units: 'enum'
    })),
    ...[1, 2, 3, 4].map((character) => ({
      key: `Character${character}Weight`,
      name: `L:Character${character}Weight`,
      units: 'number'
    })),
    { key: 'BaggageWeight', name: 'L:BaggageWeight', units: 'pounds' },
    { key: 'BaggageAWeight', name: 'L:BaggageAWeight', units: 'pounds' },
    { key: 'BaggageBWeight', name: 'L:BaggageBWeight', units: 'pounds' },
    { key: 'BaggageCWeight', name: 'L:BaggageCWeight', units: 'pounds' },
    { key: 'PayloadWeight', name: 'L:PayloadWeight', units: 'pounds' },
    { key: 'TotalWeight', name: 'L:TotalWeight', units: 'pounds' },
    { key: 'GrossWeight', name: 'L:GrossWeight', units: 'pounds' },
    { key: 'EmptyWeight', name: 'L:EmptyWeight', units: 'pounds' },
    ...PA24_FUEL_TANK_LVARS.map((tank) => ({ ...tank, units: 'number' }))
  ];
  let currentPayloadAdapter = '';

  const detectPayloadAdapter = (aircraft = {}) => {
    const haystack = `${aircraft?.title || ''} ${aircraft?.model || ''} ${aircraft?.type || ''}`;
    return /(?:\bpa\s*-?\s*24\b|\bpa24\b|comanche)/i.test(haystack)
      ? PA24_PAYLOAD_ADAPTER
      : 'msfs_payload_stations';
  };

  const ensurePayloadReadDefinition = (stationCount) => {
    const count = clampPayloadStationCount(stationCount, 12);
    const cached = payloadReadDefCache.get(count);
    if (cached) return cached;
    const defId = nextDefId++;
    handle.addToDataDefinition(defId, 'TITLE', null, SimConnectDataType.STRING256);
    handle.addToDataDefinition(defId, 'ATC MODEL', null, SimConnectDataType.STRING256);
    handle.addToDataDefinition(defId, 'ATC TYPE', null, SimConnectDataType.STRING256);
    handle.addToDataDefinition(defId, 'TOTAL WEIGHT', 'pounds', SimConnectDataType.FLOAT64);
    handle.addToDataDefinition(defId, 'EMPTY WEIGHT', 'pounds', SimConnectDataType.FLOAT64);
    handle.addToDataDefinition(defId, 'FUEL TOTAL QUANTITY WEIGHT', 'pounds', SimConnectDataType.FLOAT64);
    handle.addToDataDefinition(defId, 'FUEL WEIGHT PER GALLON', 'pounds', SimConnectDataType.FLOAT64);
    handle.addToDataDefinition(defId, 'PAYLOAD STATION COUNT', 'number', SimConnectDataType.FLOAT64);
    for (let i = 1; i <= count; i += 1) {
      handle.addToDataDefinition(defId, `PAYLOAD STATION WEIGHT:${i}`, 'pounds', SimConnectDataType.FLOAT64);
    }
    handle.addToDataDefinition(defId, 'PAYLOAD STATION NAME:1', null, SimConnectDataType.STRING256);
    handle.addToDataDefinition(defId, 'SIM ON GROUND', 'Bool', SimConnectDataType.FLOAT64);
    handle.addToDataDefinition(defId, 'GROUND VELOCITY', 'knots', SimConnectDataType.FLOAT64);
    PA24_PAYLOAD_LVARS.forEach((entry) => {
      handle.addToDataDefinition(defId, entry.name, entry.units, SimConnectDataType.FLOAT64);
    });
    payloadReadDefCache.set(count, defId);
    return defId;
  };

  const ensurePayloadSetDefinition = (indices = []) => {
    const clean = [...new Set((indices || [])
      .map(v => Math.round(Number(v)))
      .filter(v => Number.isFinite(v) && v >= 1 && v <= 20))]
      .sort((a, b) => a - b);
    if (!clean.length) throw new Error('no_valid_station_indices');
    const key = clean.join(',');
    const cached = payloadSetDefCache.get(key);
    if (cached) return cached;
    const defId = nextDefId++;
    clean.forEach((idx) => {
      handle.addToDataDefinition(defId, `PAYLOAD STATION WEIGHT:${idx}`, 'pounds', SimConnectDataType.FLOAT64);
    });
    const entry = { defId, indices: clean };
    payloadSetDefCache.set(key, entry);
    return entry;
  };

  const requestPayloadSnapshot = async (maxStations = 12, options = {}) => {
    const stationCount = clampPayloadStationCount(maxStations, 12);
    const defId = ensurePayloadReadDefinition(stationCount);
    const requestId = nextReqId++;
    const startedAt = Date.now();
    const timeoutMs = Math.max(100, Math.min(5500, Number(options.timeoutMs) || 5500));
    const reason = String(options.reason || 'snapshot').replace(/\s+/g, '_');
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingPayloadReads.delete(requestId);
        debugLog(`PAYLOAD_READ_TIMEOUT requestId=${requestId} defId=${defId} stations=${stationCount} reason=${reason} elapsedMs=${Date.now() - startedAt} timeoutMs=${timeoutMs}`);
        reject(new Error('payload_read_timeout'));
      }, timeoutMs);
      pendingPayloadReads.set(requestId, { resolve, reject, timer, stationCount, startedAt, reason, defId });
      try {
        handle.requestDataOnSimObject(
          requestId,
          defId,
          SimConnectConstants.OBJECT_ID_USER,
          SimConnectPeriod.ONCE,
          0,
          0,
          0,
          0
        );
      } catch (err) {
        clearTimeout(timer);
        pendingPayloadReads.delete(requestId);
        reject(err);
      }
    }).then((snapshot) => {
      try { onPayloadSnapshot?.(snapshot); } catch (_) {}
      return snapshot;
    });
  };

  const applyPayloadStations = async (stations = []) => {
    const normalized = (Array.isArray(stations) ? stations : [])
      .map((row) => ({
        index: Math.round(Number(row?.index)),
        weightLbs: Math.max(0, Number(row?.weightLbs))
      }))
      .filter(row => Number.isFinite(row.index) && row.index >= 1 && row.index <= 20 && Number.isFinite(row.weightLbs));
    if (!normalized.length) throw new Error('no_valid_station_data');
    const { defId, indices } = ensurePayloadSetDefinition(normalized.map(row => row.index));
    const byIndex = new Map(normalized.map(row => [row.index, row.weightLbs]));
    const buf = new RawBuffer(indices.length * 8);
    indices.forEach((idx) => {
      buf.writeFloat64(Number(byIndex.get(idx) || 0));
    });
    handle.setDataOnSimObject(defId, SimConnectConstants.OBJECT_ID_USER, { buffer: buf, arrayCount: 0, tagged: false });
    return {
      changed: indices.length,
      stations: indices.map(idx => ({ index: idx, weightLbs: Math.round((Number(byIndex.get(idx) || 0)) * 10) / 10 }))
    };
  };

  const normalizePa24PayloadState = (raw = {}) => {
    const source = raw && typeof raw === 'object' ? raw : {};
    const seatsSource = source.seats && typeof source.seats === 'object' ? source.seats : {};
    const weightsSource = source.characterWeights && typeof source.characterWeights === 'object'
      ? source.characterWeights
      : {};
    const seats = {};
    const characterWeights = {};
    [2, 3, 4].forEach((seat) => {
      const character = Math.round(Number(seatsSource[seat] ?? seatsSource[String(seat)] ?? 0));
      if (!Number.isFinite(character) || character < 0 || character > 4) {
        throw new Error(`pa24_invalid_seat_character_${seat}`);
      }
      seats[seat] = character;
    });
    const pilotCharacter = Number(source.pilotCharacter || 0);
    if (pilotCharacter && (!Number.isInteger(pilotCharacter) || pilotCharacter < 2 || pilotCharacter > 4
        || Object.values(seats).includes(pilotCharacter))) {
      throw new Error('pa24_pilot_character_conflict');
    }
    const passengerCharacters = [2, 3, 4].filter(character => character !== pilotCharacter);
    if (pilotCharacter >= 2 && pilotCharacter <= 4 && Object.values(seats).includes(1)) passengerCharacters.push(1);
    passengerCharacters.forEach((character) => {
      const weight = Number(weightsSource[character] ?? weightsSource[String(character)] ?? 0);
      if (!Number.isFinite(weight) || weight < 0 || weight > 500) {
        throw new Error(`pa24_invalid_character_weight_${character}`);
      }
      characterWeights[character] = Math.round(weight * 10) / 10;
    });
    const baggageWeightLbs = Number(source.baggageWeightLbs);
    if (!Number.isFinite(baggageWeightLbs) || baggageWeightLbs < 0 || baggageWeightLbs > 200) {
      throw new Error('pa24_invalid_baggage_weight');
    }
    return {
      seats,
      characterWeights,
      baggageWeightLbs: Math.round(baggageWeightLbs * 10) / 10
    };
  };

  const applyPa24PayloadState = async (rawState = {}, previousRawState = null) => {
    const state = normalizePa24PayloadState(rawState);
    const previousState = previousRawState && typeof previousRawState === 'object'
      ? normalizePa24PayloadState({
        seats: previousRawState.seats,
        pilotCharacter: rawState.pilotCharacter,
        characterWeights: previousRawState.characterWeights,
        baggageWeightLbs: previousRawState.baggageWeightLbs
      })
      : null;
    let changed = 0;
    const changedSeats = [2, 3, 4].filter((seat) => (
      !previousState || previousState.seats[seat] !== state.seats[seat]
    ));
    let clearedSeats = 0;
    changedSeats.forEach((seat) => {
      if (previousState && previousState.seats[seat] === 0) return;
      if (!setNamedVarValue(`L:Seat${seat}Character`, 0, 'enum', 'pa24-payload-clear-seat')) {
        throw new Error(`pa24_seat_clear_failed_${seat}`);
      }
      changed += 1;
      clearedSeats += 1;
    });
    if (clearedSeats > 0) await sleep(PA24_PAYLOAD_SEAT_SETTLE_MS);
    Object.keys(state.characterWeights).map(Number).forEach((character) => {
      if (previousState
          && Math.abs(previousState.characterWeights[character] - state.characterWeights[character]) <= 0.05) {
        return;
      }
      if (!setNamedVarValue(
        `L:Character${character}Weight`,
        state.characterWeights[character],
        'number',
        'pa24-payload-character-weight'
      )) {
        throw new Error(`pa24_character_weight_failed_${character}`);
      }
      changed += 1;
    });
    if (!previousState || Math.abs(previousState.baggageWeightLbs - state.baggageWeightLbs) > 0.05) {
      if (!setNamedVarValue('L:BaggageWeight', state.baggageWeightLbs, 'pounds', 'pa24-payload-baggage')) {
        throw new Error('pa24_baggage_weight_failed');
      }
      changed += 1;
    }
    changedSeats.forEach((seat) => {
      if (state.seats[seat] === 0) return;
      if (!setNamedVarValue(
        `L:Seat${seat}Character`,
        state.seats[seat],
        'enum',
        'pa24-payload-occupy-seat'
      )) {
        throw new Error(`pa24_seat_occupy_failed_${seat}`);
      }
      changed += 1;
    });
    return { changed, changedSeats, state };
  };

  const reassertPa24PayloadSeats = async (rawState = {}, options = {}) => {
    const state = normalizePa24PayloadState(rawState);
    const applied = [];
    [2, 3, 4].forEach((seat) => {
      const character = Math.max(0, Math.min(4, Math.round(Number(state.seats[seat] || 0))));
      if (character <= 0) return;
      if (!setNamedVarValue(
        `L:Seat${seat}Character`,
        character,
        'enum',
        options.reason || 'pa24-payload-seat-reassert'
      )) {
        throw new Error(`pa24_seat_reassert_failed_${seat}`);
      }
      applied.push({ seat, character });
    });
    return { status: 'ok', applied };
  };

  const requestPilotProfile = require('./tracker-navcom-preferences').requestJson;
  const pilotWeightProfile = require('../cloud-sync-client').create({
    pilotId: syncId,
    pin,
    baseUrl: 'https://ga-proxy.einherjer.workers.dev/api/sync-v2/',
    request: (url, init) => requestPilotProfile(url, { ...init, timeoutMs: 2000 })
  });
  const preparePilotPayload = createPilotWeightPreparation({
    readWeightKg: async () => (await pilotWeightProfile.read(['field:pilotWeightKg'])).profile?.pilotWeightKg,
    readSnapshot: requestPayloadSnapshot,
    writePilot: (pilot, weightLbs) => {
      if (pilot.character === null) return applyPayloadStations([{ index: 1, weightLbs }]);
      if (!setNamedVarValue('L:Character' + pilot.character + 'Weight', weightLbs, 'number', 'pilot-weight')) {
        throw new Error('pa24_pilot_weight_write_failed');
      }
    },
    sleep,
    log: debugLog
  });
  const missionPayloadHandler = createTrackerMissionPayloadHandler({
    preparePilotPayload,
    replaceNonPilotPayload: true,
    readSnapshot: (maxStations, options) => requestPayloadSnapshot(maxStations, options),
    applyStations: stations => applyPayloadStations(stations),
    applyPa24State: (state, previousState) => applyPa24PayloadState(state, previousState),
    reassertPa24Seats: (state, options) => reassertPa24PayloadSeats(state, options),
    recordRecovery: missionAuthority?.recordExecutionPayloadRecovery
      ? request => missionAuthority.recordExecutionPayloadRecovery(request)
      : null,
    getRecovery: missionAuthority?.getExecutionPayloadRecovery
      ? request => missionAuthority.getExecutionPayloadRecovery(request)
      : null,
    getPreviousRecovery: missionAuthority?.getLastExecutionPayloadRecovery
      ? request => missionAuthority.getLastExecutionPayloadRecovery(request)
      : null,
    sleep,
    log: debugLog
  });

  const resolveDoorProfile = (command) => {
    const raw = String(command?.doorProfile || command?.aircraftDoorProfile || '').trim();
    const haystack = `${raw} ${command?.aircraftSlot || ''} ${command?.aircraftName || ''} ${command?.aircraftTitle || ''}`.toLowerCase();
    if (haystack.includes('pa-24') || haystack.includes('pa24') || haystack.includes('comanche')) return 'pa24_comanche';
    if (haystack.includes('a2a')) return 'a2a_generic';
    return raw || 'default';
  };

  const sendAck = (payload) => {
    try {
      const lastGps = typeof getLastGpsMsg === 'function' ? getLastGpsMsg() : null;
      const ackPayload = { ...(payload || {}) };
      if (!ackPayload.missionId && ackPayload.sceneId) {
        const rec = scenes.get(String(ackPayload.sceneId));
        if (rec?.missionId) ackPayload.missionId = rec.missionId;
      }
      if (missionAuthority?.recordEffectAck) Promise.resolve(missionAuthority.recordEffectAck(ackPayload))
        .catch(error => debugLog(`MISSION_EFFECT_RECORD_ACK_ERROR error=${error.message}`));
      if (typeof onExecutionAck === 'function') {
        try { onExecutionAck(ackPayload); } catch (error) {
          debugLog(`MISSION_EFFECT_ACK_CALLBACK_ERROR type=${ackPayload.type || 'unknown'} commandId=${ackPayload.commandId || ''} error=${error?.message || error}`);
        }
      }
      const ws = getWs();
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const msg = {
        type: 'gps',
        syncId,
        pin,
        trackerVersion: TRACKER_VERSION,
        trackerVersionCode: TRACKER_VERSION_CODE,
        commandAckOnly: true,
        trackerAck: {
          source: 'tracker',
          ...ackPayload,
          targetCheck: undefined, // SAR-Fundstelle bleibt im Tracker
          at: Date.now()
        }
      };
      if (lastGps && Number.isFinite(Number(lastGps.lat)) && Number.isFinite(Number(lastGps.lon))) {
        msg.lat = Number(lastGps.lat);
        msg.lon = Number(lastGps.lon);
        msg.alt = Number.isFinite(Number(lastGps.alt)) ? Math.round(Number(lastGps.alt)) : 0;
        msg.hdg = Number.isFinite(Number(lastGps.hdg)) ? Math.round(Number(lastGps.hdg)) : 0;
      }
      debugLog(`ACK ${ackPayload?.type || 'unknown'} mission=${ackPayload?.missionId || 'n/a'} status=${ackPayload?.status || 'n/a'} spawned=${ackPayload?.spawned ?? ''} cleared=${ackPayload?.cleared ?? ''} error=${ackPayload?.error || ''}`);
      let wire = JSON.stringify(msg);
      if (Buffer.byteLength(wire, 'utf8') > 512 * 1024) {
        if (ackPayload.missionTransferPeer && missionTransfer?.enqueue(msg, ackPayload.missionTransferPeer)) return;
        msg.trackerAck = { source: 'tracker', type: ackPayload.type, commandId: ackPayload.commandId,
          missionId: ackPayload.missionId, runId: ackPayload.runId, status: 'error', error: 'mission_relay_payload_too_large', at: Date.now() };
        wire = JSON.stringify(msg);
        debugLog('MISSION_RELAY_REJECTED error=mission_relay_payload_too_large');
      }
      ws.send(wire);
    } catch (_) {}
  };

  const commandSceneObjectKeys = (command = {}) => {
    const direct = [
      command?.objectKey,
      ...(Array.isArray(command?.objectKeys) ? command.objectKeys : [])
    ];
    const itemKeys = (Array.isArray(command?.items) ? command.items : [])
      .flatMap(item => [item?.objectKey, ...(Array.isArray(item?.objectKeys) ? item.objectKeys : [])]);
    return uniqueStrings([...direct, ...itemKeys].map(value => String(value || '').trim().toLowerCase()).filter(Boolean));
  };

  const commandSceneObjectItemIds = (command = {}) => uniqueStrings([
    command?.itemId,
    command?.cargoItemId,
    ...(Array.isArray(command?.itemIds) ? command.itemIds : []),
    ...(Array.isArray(command?.items) ? command.items.flatMap(item => [item?.itemId, item?.cargoItemId]) : [])
  ].map(value => String(value || '').trim().toLowerCase()).filter(Boolean));

  const sceneObjectCommandRevision = (command = {}) => {
    const revisions = [
      Number(command?.objectRevision),
      ...(Array.isArray(command?.items) ? command.items.map(item => Number(item?.objectRevision)) : [])
    ].filter(Number.isFinite);
    return revisions.length ? Math.max(0, Math.round(Math.max(...revisions))) : 0;
  };

  const markSceneObjectDesiredState = (command = {}, visible = false) => {
    const revision = sceneObjectCommandRevision(command);
    for (const objectKey of commandSceneObjectKeys(command)) {
      const previous = sceneObjectDesiredStates.get(objectKey);
      if (previous && Number(previous.revision || 0) > revision) continue;
      sceneObjectDesiredStates.set(objectKey, {
        visible: visible === true,
        revision,
        commandId: String(command?.commandId || ''),
        updatedAt: Date.now()
      });
    }
  };

  const sceneObjectOperationKey = (command = {}) => {
    const objectKeys = commandSceneObjectKeys(command);
    if (objectKeys.length) return `object:${objectKeys.join('|')}`;
    const itemIds = commandSceneObjectItemIds(command);
    if (itemIds.length) return `item:${String(command?.missionId || '')}:${itemIds.join('|')}`;
    return `scene:${String(command?.sceneId || 'mission-scene')}`;
  };

  const sceneObjectAckTypeForCommand = (command = {}) => String(command?.type || '') === 'mission_scene_object_spawn'
    ? 'mission_scene_object_spawn_ack'
    : 'mission_scene_object_remove_ack';

  const sendSceneObjectOperationAck = (command = {}, payload = {}) => {
    const objectKeys = commandSceneObjectKeys(command);
    const itemIds = commandSceneObjectItemIds(command);
    sendAck({
      type: sceneObjectAckTypeForCommand(command),
      commandId: command?.commandId || null,
      sceneId: String(command?.sceneId || 'mission-scene'),
      missionId: String(command?.missionId || ''),
      objectKey: objectKeys[0] || '',
      objectKeys,
      itemId: itemIds[0] || '',
      itemIds,
      objectRevision: sceneObjectCommandRevision(command),
      ...payload
    });
  };

  const enqueueSceneObjectOperation = (command = {}, operation) => {
    const key = sceneObjectOperationKey(command);
    let state = sceneObjectOperationStates.get(key);
    if (!state) {
      state = { running: false, activeCommandId: '', pending: null };
      sceneObjectOperationStates.set(key, state);
    }
    const commandId = String(command?.commandId || '');
    if (commandId && (commandId === state.activeCommandId || commandId === String(state.pending?.command?.commandId || ''))) {
      debugLog(`SCENE_OBJECT_COMMAND_DUPLICATE_SKIP key=${key} commandId=${commandId}`);
      return true;
    }
    if (state.pending?.command) {
      sendSceneObjectOperationAck(state.pending.command, {
        status: 'noop',
        spawned: 0,
        removed: 0,
        reason: 'superseded'
      });
      debugLog(`SCENE_OBJECT_COMMAND_SUPERSEDED key=${key} old=${state.pending.command.commandId || ''} next=${commandId}`);
    }
    state.pending = { command, operation };
    if (state.running) return true;
    state.running = true;
    const drain = async () => {
      try {
        while (state.pending) {
          const next = state.pending;
          state.pending = null;
          state.activeCommandId = String(next.command?.commandId || '');
          try {
            await next.operation();
          } catch (err) {
            trackerWarn(`⚠️  Scene object operation failed: ${err?.message || err}`);
            sendSceneObjectOperationAck(next.command, {
              status: 'error',
              error: err?.message || String(err)
            });
          } finally {
            state.activeCommandId = '';
          }
        }
      } finally {
        state.running = false;
        if (!state.pending) sceneObjectOperationStates.delete(key);
      }
    };
    drain().catch((err) => {
      state.running = false;
      sceneObjectOperationStates.delete(key);
      trackerWarn(`⚠️  Scene object queue failed: ${err?.message || err}`);
    });
    return true;
  };

  const sceneSummaryForMission = (missionId) => Array.from(scenes.values())
    .filter(rec => String(rec?.missionId || '') === String(missionId || ''))
    .map(rec => ({
      sceneId: rec.sceneId || '',
      objectCount: Array.isArray(rec.objects) ? rec.objects.length : 0,
      spawnedAt: Number(rec.spawnedAt || 0)
    }))
    .filter(row => row.sceneId);

  const enrichMissionStatusWithScenes = (status = null) => {
    if (!status?.missionId) return status;
    const sceneSummary = sceneSummaryForMission(status.missionId);
    return {
      ...status,
      sceneCount: sceneSummary.length,
      scenes: sceneSummary.slice(0, 12)
    };
  };

  const rememberMissionCommand = async (command) => {
    const missionId = String(command?.missionId || '').trim();
    if (!missionId) return;
    await missionAuthority?.recordCommand?.(command);
  };

  const sceneObjectIdentity = (sceneId, obj = {}) => {
    const objectKey = String(obj?.objectKey || '').trim().toLowerCase();
    if (objectKey) return `object:${objectKey}`;
    const itemId = String(obj?.cargoItemId || obj?.itemId || '').trim().toLowerCase();
    if (itemId) return `item:${String(sceneId || '').toLowerCase()}:${itemId}`;
    const kind = String(obj?.kind || '').trim().toLowerCase();
    const index = Number.isFinite(Number(obj?.index)) ? Math.round(Number(obj.index)) : 0;
    return kind ? `plan:${String(sceneId || '').toLowerCase()}:${kind}:${index}` : '';
  };

  const discardLateAssignedSceneObject = (sceneId, obj, reason = 'late-discard') => {
    if (!obj?.objectId) return false;
    try {
      handle.aIRemoveObject(obj.objectId, nextReqId++);
      forgetObjectId(obj.objectId);
      debugLog(`SCENE_LATE_ASSIGN_DISCARDED scene=${sceneId || ''} kind=${obj.kind || ''} objectId=${obj.objectId} objectKey=${obj.objectKey || ''} reason=${reason}`);
      return true;
    } catch (err) {
      debugLog(`SCENE_LATE_ASSIGN_DISCARD_ERROR scene=${sceneId || ''} objectId=${obj.objectId} reason=${reason} error=${err?.message || err}`);
      return false;
    }
  };

  const addLateAssignedSceneObject = (sceneId, obj) => {
    const key = String(sceneId || '').trim();
    if (!key || !obj?.objectId) return false;
    const explicitObjectKey = String(obj?.objectKey || '').trim().toLowerCase();
    const desired = explicitObjectKey ? sceneObjectDesiredStates.get(explicitObjectKey) : null;
    if (desired && (
      desired.visible !== true
      || Number(desired.revision || 0) > Number(obj?.objectRevision || 0)
    )) {
      return discardLateAssignedSceneObject(key, obj, desired.visible === true ? 'stale-revision' : 'desired-hidden');
    }
    const identity = sceneObjectIdentity(key, obj);
    const rec = scenes.get(key);
    if (rec && Array.isArray(rec.objects)) {
      if (identity && rec.objects.some(existing => sceneObjectIdentity(key, existing) === identity)) {
        return discardLateAssignedSceneObject(key, obj, 'semantic-duplicate');
      }
      if (!rec.objects.some(o => Number(o?.objectId) === Number(obj.objectId))) {
        rec.objects.push(obj);
        debugLog(`SCENE_LATE_ASSIGN_ATTACHED scene=${key} kind=${obj.kind || ''} objectId=${obj.objectId} title="${obj.title || ''}"`);
      }
      return true;
    }
    const list = lateAssignedSceneObjects.get(key) || [];
    if (identity && list.some(existing => sceneObjectIdentity(key, existing) === identity)) {
      return discardLateAssignedSceneObject(key, obj, 'buffered-semantic-duplicate');
    }
    if (!list.some(o => Number(o?.objectId) === Number(obj.objectId))) {
      list.push(obj);
      lateAssignedSceneObjects.set(key, list);
      debugLog(`SCENE_LATE_ASSIGN_BUFFERED scene=${key} kind=${obj.kind || ''} objectId=${obj.objectId} title="${obj.title || ''}"`);
    }
    return true;
  };

  const consumeLateAssignedSceneObjects = (sceneId) => {
    const key = String(sceneId || '').trim();
    if (!key) return [];
    const list = lateAssignedSceneObjects.get(key) || [];
    lateAssignedSceneObjects.delete(key);
    return list;
  };

  const rememberLateAssignableRequest = (requestId, pending, reason = 'failed') => {
    if (!pending) return;
    const expiresAt = Date.now() + LATE_ASSIGNED_RETENTION_MS;
    lateAssignedRequests.set(requestId, {
      ...(pending.meta || {}),
      title: pending.title,
      pos: pending.pos,
      reason,
      expiresAt
    });
    setTimeout(() => {
      const rec = lateAssignedRequests.get(requestId);
      if (rec && rec.expiresAt <= Date.now()) lateAssignedRequests.delete(requestId);
    }, LATE_ASSIGNED_RETENTION_MS + 1000);
  };

  const rejectPendingAssign = (requestId, pending, err, reason = 'exception') => {
    if (!pendingAssign.has(requestId)) return;
    pendingAssign.delete(requestId);
    clearTimeout(pending.timer);
    if (pending.exceptionTimer) clearTimeout(pending.exceptionTimer);
    rememberLateAssignableRequest(requestId, pending, reason);
    pending.reject(err instanceof Error ? err : new Error(String(err || reason)));
  };

  const waitForAssignedObject = (requestId, timeoutMs = 5000, meta = {}) => new Promise((resolve, reject) => {
    const giveUp = (pending) => {
      const hint = lastExceptions.length ? lastExceptions.splice(0).join(', ') : 'keine Antwort vom Sim';
      const error = new Error(hint);
      // Ohne SimConnect-Exception ist der Titel nicht falsch, sondern der Sim
      // nur langsam: die Anfrage laeuft weiter und darf spaet zugeordnet werden.
      if (!pending.lastException && !pending.exceptionTimer) error.code = 'sim_no_response';
      rejectPendingAssign(requestId, pending, error, 'timeout');
    };
    const timer = setTimeout(() => {
      const pending = pendingAssign.get(requestId);
      if (!pending) return;
      const graceMs = Math.max(0, Number(meta.silentGraceMs) || 0);
      if (graceMs > 0 && !pending.lastException && !pending.exceptionTimer) {
        debugLog(`SCENE_SPAWN_WAIT_EXTENDED requestId=${requestId} title="${meta.title || ''}" waitedMs=${timeoutMs} graceMs=${graceMs}`);
        pending.timer = setTimeout(() => {
          const stillPending = pendingAssign.get(requestId);
          if (stillPending) giveUp(stillPending);
        }, graceMs);
        return;
      }
      giveUp(pending);
    }, timeoutMs);
    pendingAssign.set(requestId, { resolve, reject, timer, exceptionTimer: null, title: meta.title || '', pos: meta.pos || null, meta });
  });

  const usesAltitudeSensitiveVfx = (title, pos = {}, meta = {}) => {
    const plan = meta?.plan || {};
    const altOffsetFt = toFiniteNumber(pos?.altOffsetFt ?? plan?.altOffsetFt, 0) || 0;
    if (Math.abs(altOffsetFt) < 0.5) return false;
    const text = [
      title,
      pos?.title,
      pos?.requestedTitle,
      pos?.kind,
      pos?.label,
      plan?.title,
      plan?.requestedTitle,
      plan?.kind,
      plan?.label
    ].filter(Boolean).join(' ').toLowerCase();
    return /(smoke|rauch|fire|feuer|vfx|vo_smoke|vo_fire|chimney_smoke|signal)/.test(text);
  };

  const isSceneAircraftSpawn = (title, pos = {}, meta = {}) => {
    const plan = meta?.plan || {};
    const text = [
      title,
      pos?.title,
      pos?.requestedTitle,
      pos?.kind,
      pos?.label,
      plan?.title,
      plan?.requestedTitle,
      plan?.kind,
      plan?.label
    ].filter(Boolean).join(' ').toLowerCase();
    return /(aircraft_wreck|aircraft\.wreck|kleinflugzeug|ul-wrack|flugzeug|skyhawk|cessna|savage cub|vl3|pipistrel|da40)/.test(text);
  };

  const spawnObject = async (title, pos, timeoutMs = 5000, meta = {}) => {
    const requestId = nextReqId++;
    lastExceptions.length = 0;
    const waitPromise = waitForAssignedObject(requestId, timeoutMs, { ...meta, title, pos });
    try {
      const onGround = !usesAltitudeSensitiveVfx(title, pos, meta);
      if (!onGround) debugLog(`SPAWN_CREATE_VFX_ALT title="${title}" altFt=${pos.altFt} altOffsetFt=${pos.altOffsetFt} onGround=0`);
      const initPos = buildInitPos(pos.lat, pos.lon, pos.altFt, pos.hdg, onGround);
      if (isSceneAircraftSpawn(title, pos, meta) && typeof handle.aICreateNonATCAircraft === 'function') {
        const tailNumber = `D-SAR${String(requestId % 1000).padStart(3, '0')}`;
        debugLog(`SPAWN_CREATE_NON_ATC_AIRCRAFT title="${title}" tail="${tailNumber}" onGround=${onGround ? 1 : 0}`);
        handle.aICreateNonATCAircraft(title, tailNumber, initPos, requestId);
      } else {
        handle.aICreateSimulatedObject(title, initPos, requestId);
      }
    } catch (err) {
      const pending = pendingAssign.get(requestId);
      if (pending) rejectPendingAssign(requestId, pending, err, 'create-throw');
    }
    return waitPromise;
  };

  const trackObjectId = (objectId) => {
    const id = Number(objectId);
    if (Number.isFinite(id) && id > 0) trackedObjectIds.add(id);
    return id;
  };

  const forgetObjectId = (objectId) => {
    const id = Number(objectId);
    if (Number.isFinite(id) && id > 0) trackedObjectIds.delete(id);
    return id;
  };

  const removeSceneObject = (rec, obj, reason = 'scene-remove') => {
    if (!obj || !obj.objectId) return false;
    try {
      handle.aIRemoveObject(obj.objectId, nextReqId++);
      forgetObjectId(obj.objectId);
      if (rec && Array.isArray(rec.objects)) {
        rec.objects = rec.objects.filter(o => o.objectId !== obj.objectId);
      }
      debugLog(`SCENE_OBJECT_REMOVE scene=${rec?.sceneId || 'n/a'} kind=${obj.kind || ''} objectId=${obj.objectId} reason=${reason}`);
      return true;
    } catch (err) {
      debugLog(`SCENE_OBJECT_REMOVE_ERROR scene=${rec?.sceneId || 'n/a'} kind=${obj.kind || ''} objectId=${obj.objectId} reason=${reason} error=${err?.message || err}`);
      return false;
    }
  };

  const dedupeSceneObjects = (sceneId, objects = [], reason = 'semantic-dedupe') => {
    const kept = [];
    const identities = new Set();
    const ordered = (Array.isArray(objects) ? objects : [])
      .slice()
      .sort((a, b) => Number(a?.lateAssigned === true) - Number(b?.lateAssigned === true));
    for (const obj of ordered) {
      const identity = sceneObjectIdentity(sceneId, obj);
      if (!identity || !identities.has(identity)) {
        if (identity) identities.add(identity);
        kept.push(obj);
        continue;
      }
      removeSceneObject({ sceneId, objects }, obj, reason);
    }
    return kept;
  };

  const spawnSceneObjectFromPlan = async (sceneId, plan, timeoutMs = 2600) => {
    const candidates = plan.titleCandidates?.length ? plan.titleCandidates : [plan.title];
    let lastError = null;
    for (const candidate of candidates) {
      try {
        debugLog(`SCENE_TRY scene=${sceneId} kind=${plan.kind} title="${candidate}"`);
        const objectId = await spawnObject(candidate, plan, timeoutMs, {
          sceneId,
          plan,
          requestedTitle: plan.title,
          silentGraceMs: SCENE_SPAWN_SILENT_GRACE_MS
        });
        await stabilizeSceneGroundObject(objectId, candidate, plan);
        trackObjectId(objectId);
        const spawnedObj = { objectId, ...plan, title: candidate, requestedTitle: plan.title };
        trackerLog(`  OK scene ${plan.kind}: objectId=${objectId} title="${candidate}"`);
        debugLog(`SCENE_SPAWN_OK scene=${sceneId} kind=${plan.kind} index=${plan.index} objectId=${objectId} title="${candidate}" requestedTitle="${plan.title}" lat=${plan.lat} lon=${plan.lon} altFt=${plan.altFt} hdg=${plan.hdg} forwardM=${plan.forwardM} rightM=${plan.rightM}`);
        return spawnedObj;
      } catch (err) {
        lastError = err;
        trackerWarn(`  ✗ scene ${plan.kind} title="${candidate}": ${err?.message || err}`);
        debugLog(`SCENE_TRY_ERROR scene=${sceneId} kind=${plan.kind} title="${candidate}" error=${err?.message || err}`);
        if (err?.code === 'sim_no_response') {
          debugLog(`SCENE_SPAWN_FALLBACK_SKIPPED scene=${sceneId} kind=${plan.kind} title="${candidate}" reason=sim_no_response lateAssign=1`);
          break;
        }
      }
    }
    debugLog(`SCENE_SPAWN_ERROR scene=${sceneId} kind=${plan.kind} title="${plan.title}" candidates=${JSON.stringify(candidates)} error=${lastError?.message || lastError || 'all candidates failed'}`);
    return null;
  };

  const defaultSceneItems = () => ([
    {
      kind: 'vehicle',
      label: 'Feuerwehrfahrzeug',
      objectTitle: MISSION_SCENE_VEHICLE_TITLE,
      titleCandidates: [
        MISSION_SCENE_VEHICLE_TITLE,
        'Car Bush Firefighting (FIREFIGHTING_DEFAULT)',
        'FIREFIGHTING_DEFAULT',
        'Car_Bush_Firefighting'
      ],
      forwardM: 22,
      rightM: -12,
      headingMode: 'face_aircraft',
      altOffsetFt: 0
    },
    {
      kind: 'person',
      label: 'Einweiserin',
      objectTitle: MISSION_SCENE_PERSON_TITLE,
      titleCandidates: [
        MISSION_SCENE_PERSON_TITLE,
        'Termac_Female_Summer_Asian',
        'Tarmac_Female_Summer_Asian'
      ],
      forwardM: 14,
      rightM: -5,
      headingMode: 'face_aircraft',
      altOffsetFt: 0
    }
  ]);

  const aptArrivalCandidatePoint = (candidate = null) => {
    const lat = toFiniteNumber(candidate?.lat ?? candidate?.point?.lat, null);
    const lon = toFiniteNumber(candidate?.lon ?? candidate?.point?.lon, null);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return {
      lat,
      lon,
      source: String(candidate?.source || candidate?.kind || ''),
      sourceId: String(candidate?.sourceId || ''),
      name: String(candidate?.name || '')
    };
  };

  const aptArrivalLiveTraffic = () => {
    try {
      const snapshot = typeof getGroundTrafficSnapshot === 'function' ? getGroundTrafficSnapshot() : [];
      return Array.isArray(snapshot) ? snapshot : [];
    } catch (_) {
      return [];
    }
  };

  const aptArrivalPointOccupied = (point, traffic, radiusM = 35) => {
    if (!point || !Array.isArray(traffic) || traffic.length === 0) return false;
    return traffic.some(ac => geoDistanceM(point.lat, point.lon, ac?.lat, ac?.lon) <= radiusM);
  };

  const resolveAptArrivalLivePlacement = (command) => {
    if (String(command?.targetSceneKind || '').toLowerCase() !== 'apt_arrival') return command;
    const candidates = command?.placementCandidates && typeof command.placementCandidates === 'object' ? command.placementCandidates : null;
    const parking = (Array.isArray(candidates?.parking) ? candidates.parking : []).map(aptArrivalCandidatePoint).filter(Boolean);
    const apron = (Array.isArray(candidates?.apron) ? candidates.apron : []).map(aptArrivalCandidatePoint).filter(Boolean);
    const selected = (candidates?.selected || []).map(aptArrivalCandidatePoint).filter(Boolean);
    const surface = (candidates?.surface || []).map(aptArrivalCandidatePoint).filter(Boolean);
    const hangarFront = (candidates?.hangarFront || []).map(aptArrivalCandidatePoint).filter(Boolean);
    if (!parking.length && !apron.length && !surface.length && !selected.length && !hangarFront.length) return command;
    const traffic = aptArrivalLiveTraffic();
    if (!traffic.length) return command;
    const ordered = [
      ...selected.map(p=>({...p,liveSource:command.snapStatus?.source || 'composer_selected',radiusM:35})),
      ...hangarFront.map(p => ({ ...p, liveSource: 'osm_hangar_front', radiusM: 35 })),
      ...parking.map(p => ({ ...p, liveSource: 'osm_parking_position', radiusM: 35 })),
      ...apron.map(p => ({ ...p, liveSource: 'osm_apron', radiusM: 45 })),
      ...surface.map(p => ({...p,liveSource:'osm_surface',radiusM:35}))
    ];
    const picked = ordered.find(p => !aptArrivalPointOccupied(p, traffic, p.radiusM));
    if (!picked) {
      debugLog(`APT_ARRIVAL_LIVE_SNAP_NO_CLEAR_POINT airport=${command?.airportIcao || ''} traffic=${traffic.length} candidates=${ordered.length}`);
      return {
        ...command,
        snapStatus: {
          ...(command.snapStatus || {}),
          liveOccupancy: 'all_candidates_occupied_or_too_close',
          liveTrafficCount: traffic.length,
          liveCheckedAt: Date.now()
        }
      };
    }
    if (Math.abs(Number(command.lat) - picked.lat) < 0.0000001 && Math.abs(Number(command.lon) - picked.lon) < 0.0000001) {
      return {
        ...command,
        snapStatus: {
          ...(command.snapStatus || {}),
          liveOccupancy: 'checked_clear',
          liveTrafficCount: traffic.length,
          liveCheckedAt: Date.now()
        }
      };
    }
    debugLog(`APT_ARRIVAL_LIVE_SNAP airport=${command?.airportIcao || ''} source=${picked.liveSource} sourceId=${picked.sourceId} traffic=${traffic.length} lat=${picked.lat} lon=${picked.lon}`);
    return {
      ...command,
      lat: picked.lat,
      lon: picked.lon,
      snapStatus: {
        ...(command.snapStatus || {}),
        source: picked.liveSource,
        reason: picked.liveSource === 'osm_apron' ? 'parking_candidates_occupied_use_apron' : 'live_unoccupied_parking_candidate',
        sourceId: picked.sourceId || '',
        name: picked.name || '',
        liveOccupancy: 'checked_clear',
        liveTrafficCount: traffic.length,
        liveCheckedAt: Date.now()
      },
      osmPlacement: {
        ...(command.osmPlacement || {}),
        source: picked.liveSource,
        point: { lat: picked.lat, lon: picked.lon },
        sourceId: picked.sourceId || '',
        name: picked.name || ''
      }
    };
  };

  const buildScenePlan = (command) => {
    command = resolveAptArrivalLivePlacement(command);
    if (command?.targetSceneKind === 'apt_arrival' && command?.snapStatus?.spawnAllowed === false) return [];
    // An unchecked airport offset (plans stored before the OSM placement) can
    // sit on the runway; only the bush strip side offset may spawn unchecked.
    if (command?.targetSceneKind === 'apt_arrival' && !command?.snapStatus
      && String(command?.planSource || 'airport-representative-offset') === 'airport-representative-offset') return [];
    const lastGps = typeof getLastGpsMsg === 'function' ? getLastGpsMsg() : null;
    const base = {
      lat: toFiniteNumber(command?.lat, toFiniteNumber(command?.aircraftLat, toFiniteNumber(lastGps?.lat, null))),
      lon: toFiniteNumber(command?.lon, toFiniteNumber(command?.aircraftLon, toFiniteNumber(lastGps?.lon, null))),
      altFt: toFiniteNumber(command?.altFt ?? command?.alt, toFiniteNumber(command?.aircraftAltFt ?? command?.aircraftAlt, toFiniteNumber(lastGps?.alt, null))),
      hdg: toFiniteNumber(command?.hdg ?? command?.heading, toFiniteNumber(command?.aircraftHdg ?? command?.aircraftHeading, toFiniteNumber(lastGps?.hdg, 0)))
    };
    if (!Number.isFinite(base.lat) || !Number.isFinite(base.lon) || !Number.isFinite(base.altFt)) return [];
    const items = Array.isArray(command?.items) && command.items.length > 0 ? command.items : defaultSceneItems();
    return items.map((item, idx) => {
      const title = String(item?.objectTitle || item?.title || '').trim();
      const titleCandidates = buildTitleCandidates(title, item?.titleCandidates || item?.objectTitleCandidates || item?.titles || []);
      const forwardM = toFiniteNumber(item?.forwardM ?? item?.forward, 0);
      const rightM = toFiniteNumber(item?.rightM ?? item?.right, 0);
      const rel = buildRelativePosition(base, forwardM, rightM);
      const altOffsetFt = toFiniteNumber(item?.altOffsetFt, 0) || 0;
      const hdg = sceneItemHeadingDeg(base.hdg, item);
      return {
        index: idx + 1,
        kind: String(item?.kind || `scene-${idx + 1}`),
        label: String(item?.label || item?.kind || `Scene ${idx + 1}`),
        title,
        titleCandidates,
        lat: rel.lat,
        lon: rel.lon,
        altFt: base.altFt + altOffsetFt,
        hdg,
        baseAltFt: base.altFt,
        altOffsetFt,
        forwardM,
        rightM,
        itemId: item?.itemId || item?.cargoItemId || '',
        cargoItemId: item?.cargoItemId || item?.itemId || '',
        cargoSceneKind: item?.cargoSceneKind || item?.sceneKind || item?.kind || '',
        departWithPickupVehicle: item?.departWithPickupVehicle === true,
        role: String(item?.role || '').slice(0, 40),
        objectKey: String(item?.objectKey || command?.objectKey || '').trim(),
        objectRevision: Math.max(0, Math.round(toFiniteNumber(item?.objectRevision ?? command?.objectRevision, 0) || 0)),
        northM: Math.round(rel.northM * 10) / 10,
        eastM: Math.round(rel.eastM * 10) / 10
      };
    }).filter(p => p.title && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Number.isFinite(p.altFt));
  };

  const sceneBoardingProfiles = {
    ga_right_cockpit_v1: [
      { forwardM: 16, rightM: -8 },
      { forwardM: 4.5, rightM: 8.5 }
    ]
  };

  const normalizeBoardingPathPoint = (point, fallback = {}) => {
    const src = point && typeof point === 'object' ? point : {};
    return {
      forwardM: toFiniteNumber(src.forwardM ?? src.forward ?? src.x, toFiniteNumber(fallback.forwardM ?? fallback.forward ?? fallback.x, 0)),
      rightM: toFiniteNumber(src.rightM ?? src.right ?? src.y, toFiniteNumber(fallback.rightM ?? fallback.right ?? fallback.y, 0)),
      altOffsetFt: toFiniteNumber(src.altOffsetFt ?? src.altOffset ?? src.z, toFiniteNumber(fallback.altOffsetFt ?? fallback.altOffset ?? fallback.z, 0))
    };
  };

  const commandBoardingPath = (command) => {
    const raw = Array.isArray(command?.path) ? command.path
      : (Array.isArray(command?.boardingPath) ? command.boardingPath
        : (Array.isArray(command?.waypoints) ? command.waypoints : null));
    return raw && raw.length >= 2 ? raw : null;
  };

  const sceneBaseFromCommand = (command, rec) => {
    const lastGps = typeof getLastGpsMsg === 'function' ? getLastGpsMsg() : null;
    const original = rec?.command || {};
    return {
      lat: toFiniteNumber(command?.lat, toFiniteNumber(command?.aircraftLat, toFiniteNumber(original?.lat, toFiniteNumber(lastGps?.lat, null)))),
      lon: toFiniteNumber(command?.lon, toFiniteNumber(command?.aircraftLon, toFiniteNumber(original?.lon, toFiniteNumber(lastGps?.lon, null)))),
      altFt: toFiniteNumber(command?.altFt ?? command?.alt, toFiniteNumber(command?.aircraftAltFt ?? command?.aircraftAlt, toFiniteNumber(original?.altFt ?? original?.alt, toFiniteNumber(lastGps?.alt, null)))),
      hdg: normalizeHeading(toFiniteNumber(command?.hdg ?? command?.heading, toFiniteNumber(command?.aircraftHdg ?? command?.aircraftHeading, toFiniteNumber(original?.hdg ?? original?.heading, toFiniteNumber(lastGps?.hdg, 0)))))
    };
  };

  const headingBetweenOffsets = (from, to, fallbackHdg = 0) => {
    const north = Number(to?.northM) - Number(from?.northM);
    const east = Number(to?.eastM) - Number(from?.eastM);
    if (!Number.isFinite(north) || !Number.isFinite(east) || (Math.abs(north) < 0.01 && Math.abs(east) < 0.01)) {
      return normalizeHeading(fallbackHdg);
    }
    return normalizeHeading(Math.atan2(east, north) * 180 / Math.PI);
  };

  const lerp = (a, b, t) => Number(a) + (Number(b) - Number(a)) * t;

  const pathDistanceM = (points) => {
    let total = 0;
    for (let i = 0; i < (points || []).length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      total += Math.hypot(Number(b?.northM) - Number(a?.northM), Number(b?.eastM) - Number(a?.eastM));
    }
    return Number.isFinite(total) ? total : 0;
  };

  const relativeScenePoint = (base, point, fallback = {}) => {
    const normalized = normalizeBoardingPathPoint(point, fallback);
    const rel = buildRelativePosition(base, normalized.forwardM, normalized.rightM);
    return {
      ...normalized,
      lat: rel.lat,
      lon: rel.lon,
      altFt: base.altFt + (Number(normalized.altOffsetFt) || 0),
      hdg: normalizeHeading(base.hdg),
      northM: rel.northM,
      eastM: rel.eastM
    };
  };

  const buildRelativeSceneRoute = (command, rec, rawPoints, fallbackPoints = []) => {
    const base = sceneBaseFromCommand(command, rec);
    const source = Array.isArray(rawPoints) && rawPoints.length >= 2 ? rawPoints : fallbackPoints;
    return source.map((point, index) => relativeScenePoint(base, point, fallbackPoints[index] || point));
  };

  const vehicleParkPoint = (command = {}) => normalizeBoardingPathPoint(command?.vehiclePoint || command?.vehicleParkPoint, { forwardM: 22, rightM: -12 });

  const defaultVehicleDeparturePath = (command = {}) => {
    const park = vehicleParkPoint(command);
    return [
      park,
      { forwardM: 10, rightM: -18 },
      { forwardM: -8, rightM: -18 },
      { forwardM: -22, rightM: -14 }
    ];
  };

  const startVehicleDeparture = (command, rec, sceneId) => {
    if (command?.vehicleDeparture === false) return false;
    const vehicle = rec?.objects?.find(o => String(o?.kind || '').toLowerCase() === 'vehicle' && o.objectId);
    if (!vehicle) {
      debugLog(`SCENE_VEHICLE_DEPART_NOOP scene=${sceneId} reason=no_vehicle`);
      return false;
    }
    const route = buildRelativeSceneRoute(command, rec, command?.vehicleDeparturePath, defaultVehicleDeparturePath(command));
    if (route.length < 2) {
      debugLog(`SCENE_VEHICLE_DEPART_NOOP scene=${sceneId} reason=invalid_route`);
      return false;
    }
    const base = sceneBaseFromCommand(command, rec);
    const boardVehiclePeople = rec.objects.filter(o => /^person_idle/i.test(String(o?.kind || '')) && o.objectId);
    const boardDelayMs = boardVehiclePeople.length ? clampInt(command?.vehicleBoardDelayMs ?? 2600, 800, 7000) : 0;
    if (boardVehiclePeople.length) {
      boardVehiclePeople.forEach((obj, index) => {
        const rearPoint = {
          forwardM: Number(obj.forwardM || 0) + 2,
          rightM: Number(obj.rightM || 0) + (index === 0 ? 0.2 : -0.2),
          altOffsetFt: Number(obj.altOffsetFt || 0)
        };
        const rearAbs = relativeScenePoint(base, rearPoint, rearPoint);
        const sent = sendWaypointRoute(obj.objectId, [rearAbs], personWalkSpeedKts(obj, Math.max(1.5, Math.min(3.5, Number(command?.walkSpeedKts || 2.6) || 2.6))));
        debugLog(`SCENE_VEHICLE_CREW_BOARD scene=${sceneId} objectId=${obj.objectId} status=${sent ? 'ok' : 'failed'} targetForwardM=${rearPoint.forwardM} targetRightM=${rearPoint.rightM}`);
        setTimeout(() => removeSceneObject(rec, obj, 'vehicle-crew-boarded'), Math.max(700, boardDelayMs - 250));
      });
    }
    const speedKts = Math.max(2, Math.min(12, Number(command?.vehicleSpeedKts || command?.vehicleDepartureSpeedKts || 7) || 7));
    let routeSent = false;
    const sendVehicleRoute = () => {
      setObjectParkingBrake(vehicle.objectId, false, 'scene-vehicle-depart');
      routeSent = sendWaypointRoute(vehicle.objectId, route.slice(1), speedKts);
      debugLog(`SCENE_VEHICLE_DEPART scene=${sceneId} objectId=${vehicle.objectId} status=${routeSent ? 'ok' : 'failed'} points=${route.length - 1} speedKts=${speedKts} boardDelayMs=${boardDelayMs}`);
    };
    if (boardDelayMs > 0) setTimeout(sendVehicleRoute, boardDelayMs);
    else sendVehicleRoute();
    const removeDelayMs = clampInt(boardDelayMs + (pathDistanceM(route) / Math.max(0.5, speedKts * 0.514444)) * 1000 + 1500, 2500, 28000);
    setTimeout(() => {
      removeSceneObject(rec, vehicle, 'vehicle-depart-hidden');
    }, removeDelayMs);
    return true;
  };

  const isPickupVehicleObject = (obj) => {
    const text = `${obj?.kind || ''} ${obj?.label || ''} ${obj?.title || ''} ${obj?.requestedTitle || ''}`.toLowerCase();
    return /vehicle|fahrzeug|van|shuttle|bus|minibus|car|auto|truck|medic|fire/.test(text)
      && !/person|pax|passenger|cargo|box|kit|equipment/.test(text);
  };

  const isGroupPickupVehicleObject = (obj, groupPlan) => {
    if (!isPickupVehicleObject(obj) || groupPlan?.valid !== true) return false;
    const allowed = GROUP_VEHICLE_TITLES[groupPlan.groupVehicleKind] || [];
    const titles = [obj?.title, obj?.requestedTitle].map(value => String(value || '').trim().toLowerCase());
    return allowed.some(title => titles.includes(title.toLowerCase()));
  };

  const buildBoardingPath = (command, rec, person, options = {}) => {
    const profileName = String(command?.profile || command?.pathProfile || 'ga_right_cockpit_v1').trim();
    const profile = sceneBoardingProfiles[profileName] || sceneBoardingProfiles.ga_right_cockpit_v1;
    const appPath = commandBoardingPath(command);
    const base = sceneBaseFromCommand(command, rec);
    if (!Number.isFinite(base.lat) || !Number.isFinite(base.lon) || !Number.isFinite(base.altFt)) return [];
    const defaultStart = {
      forwardM: toFiniteNumber(person?.forwardM, profile[0].forwardM),
      rightM: toFiniteNumber(person?.rightM, profile[0].rightM)
    };
    let points = appPath
      ? appPath.map((pt, index) => normalizeBoardingPathPoint(pt, index === 0 ? defaultStart : profile[Math.min(index, profile.length - 1)]))
      : [defaultStart, ...profile.slice(1).map(pt => normalizeBoardingPathPoint(pt))];
    if (options.startAtPerson && points[0]) {
      points[0] = normalizeBoardingPathPoint(defaultStart, points[0]);
    } else if (command?.spawnPoint && points[0]) {
      points[0] = normalizeBoardingPathPoint(command.spawnPoint, points[0]);
    }
    if (command?.targetPoint && points.length >= 2) {
      points[points.length - 1] = normalizeBoardingPathPoint(command.targetPoint, points[points.length - 1]);
    }
    return points.map((pt) => {
      const rel = buildRelativePosition(base, pt.forwardM, pt.rightM);
      return {
        ...rel,
        forwardM: Number(pt.forwardM) || 0,
        rightM: Number(pt.rightM) || 0,
        altFt: base.altFt + (toFiniteNumber(pt.altOffsetFt, toFiniteNumber(person?.altOffsetFt, 0)) || 0),
        hdg: base.hdg
      };
    });
  };

  const animateMissionSceneBoarding = async (command) => {
    const sceneId = String(command?.sceneId || 'mission-scene');
    const commandId = command?.commandId || null;
    const missionId = String(command?.missionId || '').trim();
    if (activeBoardingScenes.has(sceneId)) {
      debugLog(`SCENE_BOARDING_NOOP scene=${sceneId} reason=busy`);
      sendAck({ type: 'mission_scene_boarding_ack', commandId, sceneId, missionId, status: 'noop', error: 'busy' });
      return;
    }
    activeBoardingScenes.add(sceneId);
    let stopDoorOpenHold = null;
    const doorEnabled = command?.openDoor === true || command?.door === true;
    const doorIndex = clampInt(command?.doorIndex ?? 1, 0, 8);
    const doorProfile = resolveDoorProfile(command);
    let doorOpened = false;
    const stopDoorHold = (why = 'stop') => {
      if (stopDoorOpenHold) {
        stopDoorOpenHold(why);
        stopDoorOpenHold = null;
      }
    };
    try {
    const rec = scenes.get(sceneId);
    if (!rec || !Array.isArray(rec.objects) || rec.objects.length === 0) {
      debugLog(`SCENE_BOARDING_NOOP scene=${sceneId} reason=no_scene`);
      sendAck({ type: 'mission_scene_boarding_ack', commandId, sceneId, missionId, status: 'noop', error: 'no_scene' });
      return;
    }

    const groupPlan = normalizeGroupSequenceCommand(command);
    if (groupPlan.enabled && !groupPlan.valid) {
      debugLog(`SCENE_BOARDING_ERROR scene=${sceneId} reason=${groupPlan.error}`);
      sendAck({ type: 'mission_scene_boarding_ack', commandId, sceneId, missionId, status: 'error', error: groupPlan.error, boarded: 0 });
      return;
    }
    const requestedBoarders = groupPlan.enabled
      ? groupPlan.expectedPassengerCount
      : clampInt(command?.boarderCount ?? command?.passengerCount ?? 1, 0, 3);
    if (requestedBoarders <= 0) {
      debugLog(`SCENE_BOARDING_NOOP scene=${sceneId} reason=no_passengers`);
      sendAck({ type: 'mission_scene_boarding_ack', commandId, sceneId, missionId, status: 'noop', error: 'no_passengers', boarded: 0 });
      return;
    }
    const explicitBoarders = rec.objects
      .filter(o => /^person_boarder/i.test(String(o?.kind || '')) && o?.objectId)
      .sort((a, b) => String(a.kind || '').localeCompare(String(b.kind || '')));
    const fallbackPerson = rec.objects.find(o => String(o?.kind || '').toLowerCase() === 'person' && o?.objectId);
    const boarders = (groupPlan.enabled
      ? explicitBoarders
      : (explicitBoarders.length ? explicitBoarders : (fallbackPerson ? [fallbackPerson] : [])))
      .slice(0, requestedBoarders);
    if (groupPlan.enabled && boarders.length !== requestedBoarders) {
      debugLog(`SCENE_BOARDING_ERROR scene=${sceneId} reason=passenger_count_mismatch expected=${requestedBoarders} spawned=${boarders.length}`);
      sendAck({
        type: 'mission_scene_boarding_ack',
        commandId,
        sceneId,
        missionId,
        status: 'error',
        error: 'passenger_count_mismatch',
        expectedPassengerCount: requestedBoarders,
        spawned: boarders.length,
        boarded: 0
      });
      return;
    }
    if (!boarders.length) {
      debugLog(`SCENE_BOARDING_NOOP scene=${sceneId} reason=no_person`);
      sendAck({ type: 'mission_scene_boarding_ack', commandId, sceneId, missionId, status: 'noop', error: 'no_person' });
      return;
    }

    const boarderPlans = boarders.map((person, index) => ({
      person,
      path: buildBoardingPath(command, rec, person, { startAtPerson: index > 0 })
    })).filter(plan => Array.isArray(plan.path) && plan.path.length >= 2);
    if (groupPlan.enabled && boarderPlans.length !== requestedBoarders) {
      debugLog(`SCENE_BOARDING_ERROR scene=${sceneId} reason=invalid_path expected=${requestedBoarders} planned=${boarderPlans.length}`);
      sendAck({
        type: 'mission_scene_boarding_ack',
        commandId,
        sceneId,
        missionId,
        status: 'error',
        error: 'invalid_path',
        expectedPassengerCount: requestedBoarders,
        planned: boarderPlans.length,
        boarded: 0
      });
      return;
    }
    if (!boarderPlans.length) {
      debugLog(`SCENE_BOARDING_ERROR scene=${sceneId} reason=invalid_path`);
      sendAck({ type: 'mission_scene_boarding_ack', commandId, sceneId, missionId, status: 'error', error: 'invalid_path' });
      return;
    }

    const requestedDurationMs = clampInt(command?.durationMs ?? 18000, 3000, 45000);
    const finalHoldMs = clampInt(command?.finalHoldMs ?? 450, 0, 2000);
    const removePerson = command?.removePerson !== false;
    const removeCargoAtWaypoint = command?.removeCargoAtWaypoint !== false;
    const cargoHoldMs = clampInt(command?.cargoHoldMs ?? command?.cargoPauseMs ?? 0, 0, 9000);
    const speedKts = Math.max(0.5, toFiniteNumber(command?.speedKts ?? command?.walkSpeedKts, 3.1) || 3.1);
    const primaryPath = boarderPlans[0].path;
    const distanceM = Math.max(...boarderPlans.map(plan => pathDistanceM(plan.path)));
    // Laufzeit nach der langsamsten Figur, damit niemand vor der Tür verschwindet.
    const slowestBoarderKts = Math.min(speedKts, ...boarderPlans.map(plan => personWalkSpeedKts(plan.person, speedKts)));
    const speedMps = Math.max(0.25, slowestBoarderKts * 0.514444);
    const groupStaggerTotalMs = groupPlan.enabled
      ? Math.max(0, (requestedBoarders - 1) * groupPlan.boardingStaggerMs)
      : 0;
    const durationMs = clampInt(Math.max(requestedDurationMs, (distanceM / speedMps) * 1000 + cargoHoldMs + groupStaggerTotalMs + 8500), 3000, 45000);
    const pathSource = commandBoardingPath(command) ? 'app' : (command?.profile || command?.pathProfile || 'ga_right_cockpit_v1');
    const cargoKind = String(command?.cargoObjectKind || 'cargo').toLowerCase();
    const cargoObjects = rec.objects.filter((o) => {
      const kind = String(o?.kind || '').toLowerCase();
      const label = String(o?.label || o?.title || o?.requestedTitle || '').toLowerCase();
      return kind === cargoKind || kind.startsWith(`${cargoKind}_`) || /cargo|load|fracht|container|karton|palette|pallet/.test(kind) || /cargo|load|fracht|container|cardboard|pallet|drop_container/.test(label);
    });
    const cargo = cargoObjects[0] || null;
    let cargoRemoved = 0;
    const removeCargoObjects = (why = 'cargo-waypoint') => {
      if (!cargoObjects.length || cargoRemoved > 0) return 0;
      let removedCount = 0;
      const removedIds = new Set();
      for (const obj of cargoObjects) {
        if (!obj?.objectId || removedIds.has(obj.objectId)) continue;
        try {
          handle.aIRemoveObject(obj.objectId, nextReqId++);
          removedIds.add(obj.objectId);
          removedCount++;
          debugLog(`SCENE_CARGO_REMOVE_OK scene=${sceneId} kind=${obj.kind || ''} objectId=${obj.objectId} reason=${why}`);
        } catch (err) {
          debugLog(`SCENE_CARGO_REMOVE_ERROR scene=${sceneId} kind=${obj.kind || ''} objectId=${obj.objectId} reason=${why} error=${err?.message || err}`);
        }
      }
      if (removedIds.size && Array.isArray(rec.objects)) {
        rec.objects = rec.objects.filter(o => !removedIds.has(o.objectId));
      }
      cargoRemoved += removedCount;
      return removedCount;
    };
    const cargoPathIndex = clampInt(command?.cargoPathIndex ?? command?.cargoIndex ?? 1, 1, Math.max(1, primaryPath.length - 2));
    debugLog(`SCENE_BOARDING_START scene=${sceneId} boarders=${boarderPlans.length} expected=${requestedBoarders} group=${groupPlan.enabled ? 1 : 0} staggerMs=${groupPlan.enabled ? groupPlan.boardingStaggerMs : 0} objectIds=${boarderPlans.map(p => p.person.objectId).join(',')} path=${pathSource} durationMs=${durationMs} waypoints=${primaryPath.length - 1} speedKts=${speedKts} door=${doorEnabled ? 1 : 0} doorProfile=${doorProfile} aircraftSlot=${command?.aircraftSlot || ''} aircraftName="${command?.aircraftName || ''}" cargo=${cargoObjects.map(o => o.objectId).join(',') || 0} cargoPathIndex=${cargoPathIndex}`);
    trackerLog(`🚶 Scene ${sceneId}: Boarding-Animation startet (${boarderPlans.length} Pax, ${Math.round(durationMs / 1000)}s).`);

    if (doorEnabled) {
      await setUserAircraftDoor(true, doorIndex, 'boarding-open', doorProfile);
      doorOpened = true;
      stopDoorOpenHold = startUserAircraftDoorOpenHold(doorIndex, 'boarding-open', doorProfile, durationMs + 8000);
      await sleep(350);
    }

    const cargoRouteDistanceForPath = (path) => {
      let total = 0;
      for (let i = 0; i < cargoPathIndex && i < path.length - 1; i++) {
        total += Math.hypot(Number(path[i + 1]?.northM) - Number(path[i]?.northM), Number(path[i + 1]?.eastM) - Number(path[i]?.eastM));
      }
      return total;
    };
    const cargoRouteDistanceM = Math.max(...boarderPlans.map(plan => cargoRouteDistanceForPath(plan.path)));
    const cargoRouteMs = Math.max(0, (cargoRouteDistanceM / speedMps) * 1000);
    const cargoArrivalSlackMs = clampInt(command?.cargoArrivalSlackMs ?? 250, 0, 6000);
    const cargoTimingFactor = Math.max(0.7, Math.min(1.4, Number(command?.cargoTimingFactor || 1) || 1));
    const splitCargoRoute = command?.splitCargoRoute === true || command?.stopAtCargo === true;
    const canSplitAtCargo = splitCargoRoute && removeCargoAtWaypoint && cargoObjects.length > 0 && primaryPath.length >= 3 && cargoPathIndex < primaryPath.length - 1;
    let routeSent = false;
    let routeSentCount = 0;
    const sendBoarderRoutes = async (routeForPlan) => {
      let sentCount = 0;
      for (let index = 0; index < boarderPlans.length; index++) {
        if (groupPlan.enabled && index > 0) await sleep(groupPlan.boardingStaggerMs);
        const plan = boarderPlans[index];
        const sent = sendWaypointRoute(plan.person.objectId, routeForPlan(plan), personWalkSpeedKts(plan.person, speedKts));
        sentCount += sent ? 1 : 0;
      }
      return sentCount;
    };
    if (canSplitAtCargo) {
      routeSentCount = await sendBoarderRoutes(plan => plan.path.slice(1, cargoPathIndex + 1));
      routeSent = routeSentCount > 0;
      if (routeSent) {
        const cargoDelayMs = clampInt((cargoRouteMs * cargoTimingFactor) + cargoArrivalSlackMs + cargoHoldMs, 1200, Math.max(1500, durationMs - finalHoldMs - 500));
        setTimeout(() => {
          removeCargoObjects('route-cargo-hold');
          const restartDelayMs = clampInt(command?.cargoRestartDelayMs ?? 850, 250, 2500);
          const restartSpeedKts = Math.max(1, Math.min(speedKts, Number(command?.cargoRestartSpeedKts || 2.1) || 2.1));
          boarderPlans.forEach((plan, index) => {
            const continuePoints = plan.path.slice(cargoPathIndex + 1);
            if (!continuePoints.length) return;
            setTimeout(() => {
              const kickPoint = continuePoints[0];
              const kickSent = sendWaypointRoute(plan.person.objectId, [kickPoint], personWalkSpeedKts(plan.person, restartSpeedKts));
              debugLog(`SCENE_BOARDING_RESTART_KICK scene=${sceneId} objectId=${plan.person.objectId} status=${kickSent ? 'ok' : 'failed'} speedKts=${restartSpeedKts} delayMs=${restartDelayMs}`);
              setTimeout(() => {
                const continued = sendWaypointRoute(plan.person.objectId, continuePoints, personWalkSpeedKts(plan.person, speedKts));
                debugLog(`SCENE_BOARDING_CONTINUE scene=${sceneId} objectId=${plan.person.objectId} points=${continuePoints.length} status=${continued ? 'ok' : 'failed'}`);
              }, restartDelayMs);
            }, groupPlan.enabled ? index * groupPlan.boardingStaggerMs : 0);
          });
        }, cargoDelayMs);
        debugLog(`SCENE_CARGO_HOLD_SCHEDULED scene=${sceneId} objects=${cargoObjects.map(o => o.objectId).join(',')} routeMs=${Math.round(cargoRouteMs)} timingFactor=${cargoTimingFactor} slackMs=${cargoArrivalSlackMs} holdMs=${cargoHoldMs} delayMs=${cargoDelayMs} cargoPathIndex=${cargoPathIndex} routeSent=${routeSentCount}/${boarderPlans.length}`);
      }
    }
    if (!routeSent) {
      routeSentCount = await sendBoarderRoutes(plan => plan.path.slice(1));
      routeSent = routeSentCount > 0;
      if (routeSent && removeCargoAtWaypoint && cargoObjects.length > 0 && primaryPath.length >= 2) {
        const cargoDelayMs = clampInt((cargoRouteMs * cargoTimingFactor) + cargoArrivalSlackMs + cargoHoldMs, 400, Math.max(800, durationMs - finalHoldMs - 500));
        setTimeout(() => removeCargoObjects('route-cargo-waypoint'), cargoDelayMs);
        debugLog(`SCENE_CARGO_REMOVE_SCHEDULED scene=${sceneId} objects=${cargoObjects.map(o => o.objectId).join(',')} routeMs=${Math.round(cargoRouteMs)} timingFactor=${cargoTimingFactor} slackMs=${cargoArrivalSlackMs} holdMs=${cargoHoldMs} delayMs=${cargoDelayMs} splitCargoRoute=${splitCargoRoute ? 1 : 0}`);
      }
    }

    if (!groupPlan.enabled && !routeSent && command?.fallbackTeleport === true) {
      const plan = boarderPlans[0];
      const segments = [];
      let totalDist = 0;
      for (let i = 0; i < plan.path.length - 1; i++) {
        const from = plan.path[i];
        const to = plan.path[i + 1];
        const dist = Math.hypot(Number(to.northM) - Number(from.northM), Number(to.eastM) - Number(from.eastM));
        totalDist += dist;
        segments.push({ from, to, dist });
      }
      if (totalDist <= 0) totalDist = segments.length;
      const usableDuration = Math.max(500, durationMs - finalHoldMs);
      for (let segmentIndex = 0; segmentIndex < segments.length; segmentIndex++) {
        const segment = segments[segmentIndex];
        const segmentDuration = usableDuration * (segment.dist > 0 ? segment.dist / totalDist : 1 / segments.length);
        const steps = Math.max(1, Math.round(segmentDuration / 250));
        const hdg = headingBetweenOffsets(segment.from, segment.to, rec?.command?.hdg || 0);
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          teleportObject(plan.person.objectId, {
            lat: lerp(segment.from.lat, segment.to.lat, t),
            lon: lerp(segment.from.lon, segment.to.lon, t),
            altFt: lerp(segment.from.altFt, segment.to.altFt, t),
            hdg
          });
          await sleep(Math.max(40, Math.round(segmentDuration / steps)));
        }
        if (removeCargoAtWaypoint && !cargoRemoved && segmentIndex === cargoPathIndex - 1) {
          if (cargoHoldMs > 0) await sleep(cargoHoldMs);
          removeCargoObjects('fallback-cargo-waypoint');
        }
      }
    } else {
      await sleep(Math.max(500, durationMs - finalHoldMs - groupStaggerTotalMs));
    }
    if (finalHoldMs > 0) await sleep(finalHoldMs);

    let removed = 0;
    if (removePerson) {
      for (const plan of boarderPlans) {
        try {
          handle.aIRemoveObject(plan.person.objectId, nextReqId++);
          removed++;
          rec.objects = rec.objects.filter(o => o.objectId !== plan.person.objectId);
        } catch (err) {
          debugLog(`SCENE_BOARDING_REMOVE_ERROR scene=${sceneId} objectId=${plan.person.objectId} error=${err?.message || err}`);
        }
      }
    }
    const groupCompletion = evaluateGroupSequenceCompletion({
      expectedPassengerCount: requestedBoarders,
      spawnedCount: boarderPlans.length,
      routeSentCount
    });
    const boardingSucceeded = groupPlan.enabled ? groupCompletion.complete : routeSent;
    const boardedCount = boardingSucceeded ? (groupPlan.enabled ? requestedBoarders : boarderPlans.length) : 0;
    if (!groupPlan.enabled || boardingSucceeded) {
      sendAck({
        type: 'mission_scene_boarding_stage',
        commandId,
        sceneId,
        missionId,
        status: 'ok',
        stage: 'passenger_boarded',
        removed,
        boarded: boardedCount
      });
    }
    await sleep(clampInt(command?.boardingCueLeadMs ?? 500, 150, 1500));
    if (doorEnabled) {
      stopDoorHold('boarding-close');
      await sleep(300);
      await setUserAircraftDoor(false, doorIndex, 'boarding-close', doorProfile);
      doorOpened = false;
    }
    const vehicleDeparture = boardingSucceeded ? startVehicleDeparture(command, rec, sceneId) : false;
    const boardingError = boardingSucceeded ? '' : (groupPlan.enabled ? groupCompletion.error : 'waypoint_route_failed');
    debugLog(`SCENE_BOARDING_${boardingSucceeded ? 'OK' : 'ERROR'} scene=${sceneId} boarders=${boarderPlans.length} expected=${requestedBoarders} group=${groupPlan.enabled ? 1 : 0} routeSent=${boardingSucceeded ? 1 : 0} routeSentCount=${routeSentCount} removed=${removed} vehicleDeparture=${vehicleDeparture ? 1 : 0} error=${boardingError}`);
    sendAck({ type: 'mission_scene_boarding_ack', commandId, sceneId, missionId, status: boardingSucceeded ? 'ok' : 'error', routeSent: boardingSucceeded ? 1 : 0, routeSentCount, expectedPassengerCount: groupPlan.enabled ? requestedBoarders : undefined, removed, cargoRemoved, boarded: boardedCount, vehicleDeparture: vehicleDeparture ? 1 : 0, durationMs, error: boardingError });
    } finally {
      if (typeof stopDoorHold === 'function') stopDoorHold('boarding-finally');
      if (doorOpened) await setUserAircraftDoor(false, doorIndex, 'boarding-finally-close', doorProfile);
      activeBoardingScenes.delete(sceneId);
    }
  };

  const animateMissionSceneDeboarding = async (command) => {
    const sceneId = String(command?.sceneId || 'mission-scene');
    const commandId = command?.commandId || null;
    const missionId = String(command?.missionId || '').trim();
    if (activeDeboardingScenes.has(sceneId)) {
      debugLog(`SCENE_DEBOARDING_NOOP scene=${sceneId} reason=busy`);
      sendAck({ type: 'mission_scene_deboarding_ack', commandId, sceneId, missionId, status: 'noop', error: 'busy' });
      return;
    }
    activeDeboardingScenes.add(sceneId);
    let stopDoorOpenHold = null;
    const doorEnabled = command?.openDoor === true || command?.door === true;
    const doorProfile = resolveDoorProfile(command);
    const doorIndex = clampInt(command?.doorIndex ?? 1, 0, 8);
    let doorOpened = false;
    const stopDoorHold = (why = 'stop') => {
      if (stopDoorOpenHold) {
        stopDoorOpenHold(why);
        stopDoorOpenHold = null;
      }
    };
    try {
    const rec = scenes.get(sceneId) || { sceneId, command: { ...command }, objects: [], positions: [] };
    rec.sceneId = sceneId;
    rec.missionId = missionId || rec.missionId || '';
    rec.command = { ...(rec.command || {}), ...command };
    if (!Array.isArray(rec.objects)) rec.objects = [];
    scenes.set(sceneId, rec);

    const pathSource = commandBoardingPath(command) ? 'app' : (command?.profile || command?.pathProfile || 'ga_right_cockpit_v1');
    const normalPath = buildBoardingPath(command, rec, { forwardM: command?.spawnPoint?.forwardM ?? 16, rightM: command?.spawnPoint?.rightM ?? -8 });
    if (!Array.isArray(normalPath) || normalPath.length < 2) {
      debugLog(`SCENE_DEBOARDING_ERROR scene=${sceneId} reason=invalid_path`);
      sendAck({ type: 'mission_scene_deboarding_ack', commandId, sceneId, missionId, status: 'error', error: 'invalid_path' });
      return;
    }
    const reversePath = normalPath.slice().reverse();
    const groupPlan = normalizeGroupSequenceCommand(command);
    if (groupPlan.enabled && !groupPlan.valid) {
      debugLog(`SCENE_DEBOARDING_ERROR scene=${sceneId} reason=${groupPlan.error}`);
      sendAck({ type: 'mission_scene_deboarding_ack', commandId, sceneId, missionId, status: 'error', error: groupPlan.error, deboarded: 0 });
      return;
    }
    const requestedBoarders = groupPlan.enabled
      ? groupPlan.expectedPassengerCount
      : clampInt(command?.boarderCount ?? command?.passengerCount ?? 1, 0, 3);
    if (requestedBoarders <= 0) {
      debugLog(`SCENE_DEBOARDING_NOOP scene=${sceneId} reason=no_passengers`);
      sendAck({ type: 'mission_scene_deboarding_ack', commandId, sceneId, missionId, status: 'noop', error: 'no_passengers', deboarded: 0 });
      return;
    }
    const pickupSceneRec = command?.deboardingPickupSceneId
      ? scenes.get(String(command.deboardingPickupSceneId))
      : null;
    const stagedPickupVehicle = (pickupSceneRec?.objects || []).find(obj => obj?.objectId && (
      groupPlan.enabled ? isGroupPickupVehicleObject(obj, groupPlan) : isPickupVehicleObject(obj)
    )) || null;
    const vehicleArrivalEnabled = (command?.vehicleArrival !== false && command?.vehicleReturn !== false)
      || (!!command?.deboardingPickupSceneId && !stagedPickupVehicle);
    const vehiclePoint = vehicleParkPoint(command);
    const vehicleRouteForward = defaultVehicleDeparturePath(command);
    const vehicleReturnRoute = buildRelativeSceneRoute(command, rec, command?.vehicleReturnPath, vehicleRouteForward.slice().reverse());
    const vehiclePark = vehicleReturnRoute[vehicleReturnRoute.length - 1] || relativeScenePoint(sceneBaseFromCommand(command, rec), vehiclePoint, vehiclePoint);
    let vehicleRouteSent = false;
    let vehicleArrivalMs = 0;
    let arrivalVehicle = null;
    let vehicleArrival = Promise.resolve();
    trackerLog(`Scene ${sceneId}: Deboarding-Sequenz startet${vehicleArrivalEnabled ? ' mit Fahrzeug' : ' ohne Fahrzeug'} (${requestedBoarders} Pax${groupPlan.enabled ? ', Gruppe' : ''}).`);
    if (vehicleArrivalEnabled) {
      const vehicleStart = vehicleReturnRoute[0];
      const groupVehicle = groupPlan.enabled ? resolveGroupVehicleSelection(groupPlan, command) : null;
      const vehicleTitle = groupPlan.enabled
        ? groupVehicle.title
        : (String(command?.vehicleTitle || command?.vehicleObjectTitle || MISSION_SCENE_VEHICLE_TITLE).trim() || MISSION_SCENE_VEHICLE_TITLE);
      const vehiclePlan = {
        index: 1,
        kind: 'vehicle_return',
        label: 'Rueckkehr Fahrzeug',
        title: vehicleTitle,
        titleCandidates: groupPlan.enabled
          ? buildTitleCandidates(vehicleTitle, groupVehicle.candidates)
          : buildTitleCandidates(vehicleTitle, command?.vehicleTitleCandidates || ['Car Bush Firefighting', 'Car Bush Firefighting (FIREFIGHTING_DEFAULT)', 'FIREFIGHTING_DEFAULT', 'Car_Bush_Firefighting']),
        lat: vehicleStart.lat,
        lon: vehicleStart.lon,
        altFt: vehicleStart.altFt,
        hdg: headingBetweenOffsets(vehicleStart, vehicleReturnRoute[1] || vehiclePark, command?.hdg || 0),
        baseAltFt: sceneBaseFromCommand(command, rec).altFt,
        altOffsetFt: vehicleStart.altOffsetFt || 0,
        forwardM: vehicleStart.forwardM,
        rightM: vehicleStart.rightM,
        northM: vehicleStart.northM,
        eastM: vehicleStart.eastM
      };
      const vehicle = await spawnSceneObjectFromPlan(sceneId, vehiclePlan, 3000);
      if (!vehicle) {
        sendAck({ type: 'mission_scene_deboarding_ack', commandId, sceneId, status: 'error', error: 'vehicle_spawn_failed' });
        return;
      }
      rec.objects.push(vehicle);
      arrivalVehicle = vehicle;

      const vehicleSpeedKts = Math.max(2, Math.min(12, Number(command?.vehicleSpeedKts || command?.vehicleReturnSpeedKts || 7) || 7));
      vehicleRouteSent = sendWaypointRoute(vehicle.objectId, vehicleReturnRoute.slice(1), vehicleSpeedKts);
      vehicleArrivalMs = clampInt((pathDistanceM(vehicleReturnRoute) / Math.max(0.5, vehicleSpeedKts * 0.514444)) * 1000 + 1200, 2500, 24000);
      debugLog(`SCENE_DEBOARDING_VEHICLE scene=${sceneId} objectId=${vehicle.objectId} routeSent=${vehicleRouteSent ? 1 : 0} arrivalMs=${vehicleArrivalMs}`);
      if (!vehicleRouteSent) vehicleArrivalMs = 600;
      // Das Fahrzeug faehrt vor, waehrend Verabschiedung und Tuer schon beginnen
      // (Feldtest 26.12.2026: 14 s ohne Reaktion nach dem Klick). Ausgestiegen wird
      // erst, wenn es steht. Nach einem Abbruch kann die Szene schon geraeumt sein.
      vehicleArrival = sleep(vehicleArrivalMs).then(() => {
        if (scenes.get(sceneId) !== rec || !rec.objects.includes(vehicle)) return;
        // Einige Ground-SimObjects akzeptieren sporadisch keine AI-Waypoints.
        // Dann wenigstens sauber am Abholpunkt bereitstellen statt fernab zu warten.
        if (!vehicleRouteSent) teleportObject(vehicle.objectId, vehiclePark);
        holdVehicleAtPoint(vehicle.objectId, vehiclePark, 'scene-deboarding-arrival-park');
      }).catch(error => debugLog(`SCENE_DEBOARDING_VEHICLE_PARK_ERROR scene=${sceneId} error=${error?.message || error}`));
    } else {
      debugLog(`SCENE_DEBOARDING_NO_VEHICLE scene=${sceneId}`);
    }

    const farewellTimeoutMs = clampInt(command?.farewellTimeoutMs ?? 150000, 10000, 180000);
    const farewellGatePromise = command?.coordinateFarewell === true
      ? waitForDeboardingContinuation(commandId, sceneId, farewellTimeoutMs)
      : null;
    sendAck({
      type: 'mission_scene_deboarding_stage',
      commandId,
      sceneId,
      missionId,
      status: 'ok',
      stage: 'cue',
      reason: command?.reason || 'mission-end'
    });
    await sleep(clampInt(command?.deboardingCueLeadMs ?? 450, 150, 1500));
    if (doorEnabled) {
      await setUserAircraftDoor(true, doorIndex, 'deboarding-open', doorProfile);
      doorOpened = true;
      stopDoorOpenHold = startUserAircraftDoorOpenHold(
        doorIndex,
        'deboarding-open',
        doorProfile,
        command?.coordinateFarewell === true ? Math.min(190000, farewellTimeoutMs + 10000) : 50000
      );
      await sleep(450);
    }
    sendAck({
      type: 'mission_scene_deboarding_stage',
      commandId,
      sceneId,
      missionId,
      status: 'ok',
      stage: 'door_open',
      reason: command?.reason || 'mission-end'
    });
    if (farewellGatePromise) {
      const gate = await farewellGatePromise;
      if (gate?.action !== 'continue') {
        if (doorEnabled) {
          stopDoorHold('deboarding-close-cancelled');
          await setUserAircraftDoor(false, doorIndex, 'deboarding-close-cancelled', doorProfile);
          doorOpened = false;
        }
        sendAck({
          type: 'mission_scene_deboarding_ack',
          commandId,
          sceneId,
          missionId,
          status: 'error',
          error: gate?.reason || 'farewell_cancelled',
          deboarded: 0
        });
        return;
      }
    }
    const vehicleWaitStartedAt = Date.now();
    await vehicleArrival;
    if (arrivalVehicle) debugLog(`SCENE_DEBOARDING_VEHICLE_READY scene=${sceneId} waitedMs=${Date.now() - vehicleWaitStartedAt}`);

    const personTitles = Array.isArray(command?.personTitleCandidates) ? command.personTitleCandidates : [];
    const primaryPersonTitle = String(command?.personTitle || command?.personObjectTitle || MISSION_SCENE_PERSON_TITLE).trim() || MISSION_SCENE_PERSON_TITLE;
    const groupPersonTitles = buildTitleCandidates(primaryPersonTitle, personTitles.length
      ? personTitles
      : [MISSION_SCENE_PERSON_TITLE, 'Tarmac_Male_Summer_Asian', 'Termac_Female_Summer_Asian', 'Termac_Male_Summer_Asian']);
    const personPlans = [];
    const start = reversePath[0];
    for (let i = 0; i < requestedBoarders; i++) {
      const baseStart = groupPlan.enabled
        ? { ...start }
        : { ...start, rightM: Number(start.rightM || 0) + (i * 0.8) };
      const absStart = relativeScenePoint(sceneBaseFromCommand(command, rec), baseStart, start);
      const personTitle = groupPlan.enabled
        ? groupPersonTitles[i % groupPersonTitles.length]
        : primaryPersonTitle;
      const personTitleCandidates = groupPlan.enabled
        ? groupPersonTitles.slice(i).concat(groupPersonTitles.slice(0, i))
        : groupPersonTitles;
      personPlans.push({
        index: i + 2,
        kind: `person_deboard_${i + 1}`,
        label: `Deboarding Pax ${i + 1}`,
        title: personTitle,
        titleCandidates: personTitleCandidates,
        lat: absStart.lat,
        lon: absStart.lon,
        altFt: absStart.altFt,
        hdg: headingBetweenOffsets(reversePath[0], reversePath[1] || vehiclePark, command?.hdg || 0),
        baseAltFt: sceneBaseFromCommand(command, rec).altFt,
        altOffsetFt: absStart.altOffsetFt || 0,
        forwardM: absStart.forwardM,
        rightM: absStart.rightM,
        northM: absStart.northM,
        eastM: absStart.eastM
      });
    }

    const pickupPoint = stagedPickupVehicle
      ? {
          worldLat: Number(stagedPickupVehicle.lat),
          worldLon: Number(stagedPickupVehicle.lon),
          worldAltFt: Number(stagedPickupVehicle.altFt),
          lat: Number(stagedPickupVehicle.lat),
          lon: Number(stagedPickupVehicle.lon),
          altFt: Number(stagedPickupVehicle.altFt)
        }
      : (vehicleArrivalEnabled ? null : (command?.deboardingPickupPoint || command?.pickupPoint || null));
    const deboardingBase = sceneBaseFromCommand(command, rec);
    const pickupRoutePoint = pickupPoint
      ? (worldPointToRelativeScenePoint(deboardingBase, pickupPoint, vehiclePoint)
        || relativeScenePoint(deboardingBase, normalizeBoardingPathPoint(pickupPoint, vehiclePoint), vehiclePoint))
      : null;
    const walkOffRoute = (!pickupRoutePoint && !vehicleArrivalEnabled)
      ? buildRelativeSceneRoute(command, rec, command?.deboardingWalkOffPath, defaultVehicleDeparturePath(command))
      : [];
    const routeToExit = pickupRoutePoint
      ? reversePath.concat([pickupRoutePoint])
      : (vehicleArrivalEnabled ? reversePath.concat([vehiclePark]) : reversePath.concat(walkOffRoute));
    const walkSpeedKts = Math.max(2.8, Math.min(4.5, Number(command?.walkSpeedKts || 3.3) || 3.3));
    const people = [];
    let routeSentCount = 0;
    for (let index = 0; index < personPlans.length; index++) {
      if (groupPlan.enabled && index > 0) await sleep(groupPlan.boardingStaggerMs);
      const plan = personPlans[index];
      const obj = await spawnSceneObjectFromPlan(sceneId, plan, 3000);
      if (!obj) continue;
      rec.objects.push(obj);
      people.push(obj);
      const personRoute = (!groupPlan.enabled && index === 0) ? routeToExit : routeToExit.map((pt, ptIndex) => {
        if (ptIndex === 0) return pt;
        return {
          ...pt,
          rightM: Number(pt.rightM || 0) + (groupPlan.enabled
            ? groupLateralOffsetM(index, requestedBoarders, groupPlan.groupSpacingM)
            : (index * 0.8))
        };
      });
      const absRoute = buildRelativeSceneRoute(command, rec, personRoute, personRoute);
      const sent = sendWaypointRoute(obj.objectId, absRoute.slice(1), personWalkSpeedKts(obj, walkSpeedKts));
      routeSentCount += sent ? 1 : 0;
      debugLog(`SCENE_DEBOARDING_PERSON_START scene=${sceneId} index=${index + 1}/${personPlans.length} objectId=${obj.objectId} routeSent=${sent ? 1 : 0} staggerMs=${groupPlan.enabled ? groupPlan.boardingStaggerMs : 0}`);
    }
    if (!people.length || (groupPlan.enabled && people.length !== requestedBoarders)) {
      if (doorEnabled) {
        stopDoorHold('deboarding-close-no-pax');
        await setUserAircraftDoor(false, doorIndex, 'deboarding-close-no-pax', doorProfile);
        doorOpened = false;
      }
      people.forEach(person => removeSceneObject(rec, person, 'deboarding-partial-spawn-cleanup'));
      if (arrivalVehicle) removeSceneObject(rec, arrivalVehicle, 'deboarding-partial-spawn-vehicle-cleanup');
      const spawnError = groupPlan.enabled ? 'passenger_count_mismatch' : 'person_spawn_failed';
      sendAck({
        type: 'mission_scene_deboarding_ack',
        commandId,
        sceneId,
        missionId,
        status: 'error',
        error: spawnError,
        expectedPassengerCount: groupPlan.enabled ? requestedBoarders : undefined,
        spawned: people.length,
        deboarded: 0,
        vehicleRouteSent: vehicleRouteSent ? 1 : 0
      });
      return;
    }

    // Jede Person beginnt direkt nach ihrem Spawn zu laufen. Die Tuer bleibt
    // bis zum letzten seriellen Ausstieg offen und schliesst erst danach.
    if (doorEnabled) {
      await sleep(clampInt(command?.deboardingPostSpawnHoldMs ?? 500, 150, 1800));
      stopDoorHold('deboarding-close-after-last-exit');
      await setUserAircraftDoor(false, doorIndex, 'deboarding-close-after-last-exit', doorProfile);
      doorOpened = false;
    }
    const slowestDeboardKts = people.length ? Math.min(walkSpeedKts, ...people.map(obj => personWalkSpeedKts(obj, walkSpeedKts))) : walkSpeedKts;
    const walkMs = clampInt(
      (pathDistanceM(routeToExit) / Math.max(0.5, slowestDeboardKts * 0.514444)) * 1000 + 1200,
      3000,
      36000
    );
    const deboardingGroupStaggerMs = groupPlan.enabled
      ? Math.max(0, (requestedBoarders - 1) * groupPlan.boardingStaggerMs)
      : 0;
    debugLog(`SCENE_DEBOARDING_WALK scene=${sceneId} people=${people.length} routeSent=${routeSentCount}/${people.length} walkMs=${walkMs} path=${pathSource} pickupBound=${pickupRoutePoint ? 1 : 0} walkOff=${walkOffRoute.length}`);
    const reception = planPickupReception(pickupSceneRec, stagedPickupVehicle, walkSpeedKts)
      .map((plan) => {
        const kts = personWalkSpeedKts(plan.person, walkSpeedKts);
        return { ...plan, walkMs: Math.round(Number(plan.walkMs || 0) * walkSpeedKts / kts), sent: sendWaypointRoute(plan.person.objectId, [plan.target], kts) };
      });
    const receptionWalkMs = Math.min(36000, Math.max(0, ...reception.map(plan => plan.walkMs)));
    await sleep(Math.max(walkMs, receptionWalkMs));
    // A scene replacement/abort while walking must never remove newer actors.
    for (const plan of reception) {
      if (plan.sent && scenes.get(pickupSceneRec.sceneId) === pickupSceneRec
          && pickupSceneRec.objects.includes(plan.person)) {
        removeSceneObject(pickupSceneRec, plan.person, 'arrival-reception-vehicle-boarded');
      }
    }
    if (reception.length) debugLog(`SCENE_RECEPTION_BOARDING scene=${pickupSceneRec.sceneId} people=${reception.length} routeSent=${reception.filter(plan => plan.sent).length}`);
    const boardedPickup = !!pickupRoutePoint || !!vehicleArrivalEnabled;
    const groupCompletion = evaluateGroupSequenceCompletion({
      expectedPassengerCount: requestedBoarders,
      spawnedCount: people.length,
      routeSentCount
    });
    const allPersonRoutesSent = groupPlan.enabled
      ? groupCompletion.complete
      : routeSentCount === people.length;
    people.forEach(person => removeSceneObject(
      rec,
      person,
      allPersonRoutesSent
        ? (pickupRoutePoint ? 'deboarding-pickup-boarded' : (vehicleArrivalEnabled ? 'deboarding-vehicle-boarded' : 'deboarding-walkoff-hidden'))
        : 'deboarding-route-failed-cleanup'
    ));
    if (allPersonRoutesSent) {
      sendAck({
        type: 'mission_scene_deboarding_stage',
        commandId,
        sceneId,
        missionId,
        status: 'ok',
        stage: boardedPickup ? 'passenger_vehicle_boarded' : 'passenger_handoff_complete',
        deboarded: routeSentCount,
        pickupBound: boardedPickup ? 1 : 0,
        reason: command?.reason || 'mission-end'
      });
    }
    let pickupVehicleDeparture = false;
    let pickupVehicleDepartureMs = 0;
    if (boardedPickup && (!groupPlan.enabled || allPersonRoutesSent) && reception.every(plan => plan.sent)) {
      const departRoute = buildRelativeSceneRoute(command, rec, command?.vehicleDeparturePath, defaultVehicleDeparturePath(command));
      const departVehicle = (vehicleRec, vehicle, startPoint, reason) => {
        if (!vehicleRec || !vehicle?.objectId || departRoute.length < 2) return 0;
        const speedKts = Math.max(2, Math.min(12, Number(command?.vehicleSpeedKts || command?.vehicleDepartureSpeedKts || 7) || 7));
        setObjectParkingBrake(vehicle.objectId, false, 'scene-deboarding-pickup-depart');
        const sent = sendWaypointRoute(vehicle.objectId, departRoute.slice(1), speedKts);
        if (!sent) {
          const fallbackRemoveMs = 1200;
          debugLog(`SCENE_DEBOARDING_PICKUP_DEPART_FALLBACK scene=${vehicleRec.sceneId || sceneId} objectId=${vehicle.objectId} reason=${reason}`);
          setTimeout(() => removeSceneObject(vehicleRec, vehicle, `${reason}-route-failed`), fallbackRemoveMs);
          return fallbackRemoveMs;
        }
        const distancePath = [startPoint || departRoute[0]].concat(departRoute.slice(1));
        const removeDelayMs = clampInt((pathDistanceM(distancePath) / Math.max(0.5, speedKts * 0.514444)) * 1000 + 1500, 2500, 28000);
        debugLog(`SCENE_DEBOARDING_PICKUP_DEPART scene=${vehicleRec.sceneId || sceneId} objectId=${vehicle.objectId} removeDelayMs=${removeDelayMs} reason=${reason}`);
        setTimeout(() => removeSceneObject(vehicleRec, vehicle, reason), removeDelayMs);
        return removeDelayMs;
      };
      if (arrivalVehicle) {
        pickupVehicleDepartureMs = departVehicle(rec, arrivalVehicle, vehiclePark, 'deboarding-vehicle-depart-hidden');
        pickupVehicleDeparture = pickupVehicleDepartureMs > 0;
      } else if (pickupRoutePoint && command?.deboardingPickupSceneId) {
        pickupVehicleDepartureMs = departVehicle(pickupSceneRec, stagedPickupVehicle, pickupRoutePoint, 'deboarding-pickup-vehicle-depart-hidden');
        pickupVehicleDeparture = pickupVehicleDepartureMs > 0;
      }
    }
    if (pickupVehicleDepartureMs > 0) await sleep(pickupVehicleDepartureMs);
    // Eine Empfangsszene, die nicht als Abholfahrzeug übernommen wurde (zu weit entfernt,
    // falscher Fahrzeugtyp), bliebe sonst nach dem Abschluss stehen (Feldtest 13.11.2026).
    const unboundArrivalSceneId = String(command?.deboardingArrivalCleanupSceneId
      || (pickupSceneRec && !stagedPickupVehicle ? pickupSceneRec.sceneId : '') || '').trim();
    if (allPersonRoutesSent && !(stagedPickupVehicle && pickupRoutePoint) && unboundArrivalSceneId && unboundArrivalSceneId !== sceneId && scenes.has(unboundArrivalSceneId)) {
      debugLog(`SCENE_DEBOARDING_ARRIVAL_CLEANUP scene=${unboundArrivalSceneId} reason=unbound-reception`);
      await clearScene(unboundArrivalSceneId, 'deboarding-unbound-arrival-cleanup', null, { ack: false });
    }
    sendAck({
      type: 'mission_scene_deboarding_ack',
      commandId,
      sceneId,
      missionId,
      status: allPersonRoutesSent ? 'ok' : 'error',
      vehicleRouteSent: vehicleRouteSent ? 1 : 0,
      vehicleArrival: vehicleArrivalEnabled ? 1 : 0,
      pickupVehicleDeparture: pickupVehicleDeparture ? 1 : 0,
      routeSentCount,
      expectedPassengerCount: groupPlan.enabled ? requestedBoarders : undefined,
      deboarded: allPersonRoutesSent ? (groupPlan.enabled ? requestedBoarders : routeSentCount) : 0,
      durationMs: vehicleArrivalMs + walkMs + pickupVehicleDepartureMs + deboardingGroupStaggerMs,
      error: allPersonRoutesSent ? '' : (groupPlan.enabled ? groupCompletion.error : 'waypoint_route_failed')
    });
    } finally {
      if (typeof stopDoorHold === 'function') stopDoorHold('deboarding-finally');
      if (doorOpened) await setUserAircraftDoor(false, doorIndex, 'deboarding-finally-close', doorProfile);
      cancelDeboardingContinuationsForScene(sceneId, 'deboarding-finally');
      activeDeboardingScenes.delete(sceneId);
    }
  };

  const animateMissionSceneGroundVisit = async (command) => {
    const sceneId = String(command?.sceneId || 'mission-scene-ground-visit');
    const commandId = command?.commandId || null;
    const missionId = String(command?.missionId || '').trim();
    if (activeGroundVisitScenes.has(sceneId)) {
      sendAck({ type: 'mission_scene_ground_visit_ack', commandId, sceneId, missionId, status: 'noop', error: 'busy' });
      return;
    }
    activeGroundVisitScenes.add(sceneId);
    const rec = scenes.get(sceneId) || { sceneId, command: { ...command }, objects: [], positions: [] };
    rec.sceneId = sceneId;
    rec.missionId = missionId || rec.missionId || '';
    rec.command = { ...(rec.command || {}), ...command };
    if (!Array.isArray(rec.objects)) rec.objects = [];
    scenes.set(sceneId, rec);
    try {
      const arrivalRoute = buildRelativeSceneRoute(command, rec, command?.vehicleArrivalPath, [
        { forwardM: -24, rightM: 18 },
        { forwardM: 22, rightM: 12 }
      ]);
      if (arrivalRoute.length < 2) {
        sendAck({ type: 'mission_scene_ground_visit_ack', commandId, sceneId, missionId, status: 'error', error: 'invalid_vehicle_route' });
        return;
      }
      const vehicleTitle = String(command?.vehicleTitle || 'Microsoft_Car_EUR_04').trim() || 'Microsoft_Car_EUR_04';
      const vehicleStart = arrivalRoute[0];
      const vehiclePark = arrivalRoute[arrivalRoute.length - 1];
      const vehicle = await spawnSceneObjectFromPlan(sceneId, {
        index: 1,
        kind: 'ground_visit_vehicle',
        label: 'Behoerdenfahrzeug',
        title: vehicleTitle,
        titleCandidates: buildTitleCandidates(vehicleTitle, command?.vehicleTitleCandidates || [
          'Microsoft_Car_EUR_04',
          'Microsoft_Car_EUR_03',
          'Microsoft_Car_EUR_02',
          'Microsoft_Car_EUR_01'
        ]),
        lat: vehicleStart.lat,
        lon: vehicleStart.lon,
        altFt: vehicleStart.altFt,
        hdg: headingBetweenOffsets(vehicleStart, arrivalRoute[1] || vehiclePark, command?.hdg || 0),
        baseAltFt: sceneBaseFromCommand(command, rec).altFt,
        altOffsetFt: vehicleStart.altOffsetFt || 0,
        forwardM: vehicleStart.forwardM,
        rightM: vehicleStart.rightM,
        northM: vehicleStart.northM,
        eastM: vehicleStart.eastM
      }, 3200);
      if (!vehicle) {
        sendAck({ type: 'mission_scene_ground_visit_ack', commandId, sceneId, missionId, status: 'error', error: 'vehicle_spawn_failed' });
        return;
      }
      rec.objects.push(vehicle);
      const vehicleSpeedKts = Math.max(2, Math.min(12, Number(command?.vehicleSpeedKts || 7) || 7));
      const vehicleRouteSent = sendWaypointRoute(vehicle.objectId, arrivalRoute.slice(1), vehicleSpeedKts);
      const vehicleArrivalMs = clampInt(
        (pathDistanceM(arrivalRoute) / Math.max(0.5, vehicleSpeedKts * 0.514444)) * 1000 + 1200,
        2500,
        26000
      );
      if (vehicleRouteSent) {
        await sleep(vehicleArrivalMs);
      } else {
        await sleep(600);
        teleportObject(vehicle.objectId, vehiclePark);
      }
      holdVehicleAtPoint(vehicle.objectId, vehiclePark, 'ground-visit-park');
      sendAck({
        type: 'mission_scene_ground_visit_stage',
        commandId,
        sceneId,
        missionId,
        status: vehicleRouteSent ? 'ok' : 'fallback',
        stage: 'vehicle_parked'
      });

      const rawVisitors = Array.isArray(command?.visitorPaths) ? command.visitorPaths.slice(0, 2) : [];
      const visitors = [];
      for (let index = 0; index < rawVisitors.length; index++) {
        const visitor = rawVisitors[index] || {};
        const route = buildRelativeSceneRoute(command, rec, visitor.path, []);
        if (route.length < 2) continue;
        const start = route[0];
        const title = String(visitor.objectTitle || visitor.title || (index === 0 ? 'Tarmac_Male_Summer_Asian' : 'Termac_Female_Summer_Asian')).trim();
        const object = await spawnSceneObjectFromPlan(sceneId, {
          index: index + 2,
          kind: `ground_visit_person_${index + 1}`,
          label: String(visitor.label || `Kontrolleur ${index + 1}`),
          title,
          titleCandidates: buildTitleCandidates(title, visitor.titleCandidates || []),
          lat: start.lat,
          lon: start.lon,
          altFt: start.altFt,
          hdg: headingBetweenOffsets(start, route[1], command?.hdg || 0),
          baseAltFt: sceneBaseFromCommand(command, rec).altFt,
          altOffsetFt: start.altOffsetFt || 0,
          forwardM: start.forwardM,
          rightM: start.rightM,
          northM: start.northM,
          eastM: start.eastM
        }, 3200);
        if (!object) continue;
        rec.objects.push(object);
        visitors.push({ object, route });
      }
      if (visitors.length < 2) {
        sendAck({
          type: 'mission_scene_ground_visit_ack',
          commandId,
          sceneId,
          missionId,
          status: 'error',
          error: 'visitor_spawn_failed',
          spawned: visitors.length
        });
        return;
      }

      const walkSpeedKts = Math.max(2.5, Math.min(4.5, Number(command?.walkSpeedKts || 3.1) || 3.1));
      let visitorRouteSentCount = 0;
      let visitorArrivalMs = 0;
      visitors.forEach((visitor) => {
        const visitorKts = personWalkSpeedKts(visitor.object, walkSpeedKts);
        const sent = sendWaypointRoute(visitor.object.objectId, visitor.route.slice(1), visitorKts);
        visitor.routeSent = sent;
        visitorRouteSentCount += sent ? 1 : 0;
        visitorArrivalMs = Math.max(visitorArrivalMs, clampInt(
          (pathDistanceM(visitor.route) / Math.max(0.5, visitorKts * 0.514444)) * 1000 + 1000,
          2500,
          26000
        ));
      });
      await sleep(visitorArrivalMs);
      visitors.filter(visitor => !visitor.routeSent).forEach(visitor => {
        teleportObject(visitor.object.objectId, visitor.route[visitor.route.length - 1]);
      });
      sendAck({
        type: 'mission_scene_ground_visit_stage',
        commandId,
        sceneId,
        missionId,
        status: visitorRouteSentCount === visitors.length ? 'ok' : 'fallback',
        stage: 'visitors_at_aircraft',
        visitors: visitors.length,
        routeSentCount: visitorRouteSentCount
      });

      const gate = await waitForGroundVisitRelease(
        commandId,
        sceneId,
        Number(command?.releaseTimeoutMs || 30 * 60 * 1000)
      );
      if (gate?.action !== 'release') {
        sendAck({
          type: 'mission_scene_ground_visit_ack',
          commandId,
          sceneId,
          missionId,
          status: 'error',
          error: gate?.reason || 'ground_visit_cancelled'
        });
        return;
      }

      let visitorReturnSentCount = 0;
      let visitorReturnMs = 0;
      visitors.forEach((visitor) => {
        const reverseRoute = visitor.route.slice().reverse();
        const visitorKts = personWalkSpeedKts(visitor.object, walkSpeedKts);
        const sent = sendWaypointRoute(visitor.object.objectId, reverseRoute.slice(1), visitorKts);
        visitorReturnSentCount += sent ? 1 : 0;
        visitorReturnMs = Math.max(visitorReturnMs, clampInt(
          (pathDistanceM(reverseRoute) / Math.max(0.5, visitorKts * 0.514444)) * 1000 + 900,
          2500,
          26000
        ));
      });
      await sleep(visitorReturnMs);
      visitors.forEach(visitor => removeSceneObject(rec, visitor.object, 'ground-visit-person-boarded'));

      const departureRoute = buildRelativeSceneRoute(command, rec, command?.vehicleDeparturePath, arrivalRoute.slice().reverse());
      let vehicleDepartureSent = false;
      let vehicleDepartureMs = 900;
      if (departureRoute.length >= 2) {
        setObjectParkingBrake(vehicle.objectId, false, 'ground-visit-depart');
        vehicleDepartureSent = sendWaypointRoute(vehicle.objectId, departureRoute.slice(1), vehicleSpeedKts);
        vehicleDepartureMs = clampInt(
          (pathDistanceM(departureRoute) / Math.max(0.5, vehicleSpeedKts * 0.514444)) * 1000 + 1200,
          2500,
          26000
        );
      }
      await sleep(vehicleDepartureSent ? vehicleDepartureMs : 900);
      removeSceneObject(rec, vehicle, vehicleDepartureSent ? 'ground-visit-vehicle-departed' : 'ground-visit-vehicle-fallback-remove');
      sendAck({
        type: 'mission_scene_ground_visit_ack',
        commandId,
        sceneId,
        missionId,
        status: visitorReturnSentCount === visitors.length && vehicleDepartureSent ? 'ok' : 'fallback',
        visitors: visitors.length,
        routeSentCount: visitorReturnSentCount,
        vehicleDeparture: vehicleDepartureSent ? 1 : 0
      });
    } finally {
      cancelGroundVisitReleasesForScene(sceneId, 'ground-visit-finally');
      const leftovers = (rec.objects || []).filter(obj => /^ground_visit_/i.test(String(obj?.kind || '')));
      leftovers.forEach(obj => removeSceneObject(rec, obj, 'ground-visit-finally-cleanup'));
      activeGroundVisitScenes.delete(sceneId);
      if (!rec.objects.length) scenes.delete(sceneId);
    }
  };

  const clearScene = async (sceneId, reason = 'clear', commandId = null, options = {}) => {
    const key = String(sceneId || 'mission-scene');
    cancelDeboardingContinuationsForScene(key, reason || 'scene-clear');
    cancelGroundVisitReleasesForScene(key, reason || 'scene-clear');
    const ackEnabled = options?.ack !== false;
    const rec = scenes.get(key);
    const missionId = rec?.missionId || rec?.command?.missionId || '';
    const knownObjectKeys = uniqueStrings([
      ...(Array.isArray(rec?.objects) ? rec.objects.map(obj => obj?.objectKey) : []),
      ...(Array.isArray(rec?.positions) ? rec.positions.map(obj => obj?.objectKey) : []),
      ...((lateAssignedSceneObjects.get(key) || []).map(obj => obj?.objectKey))
    ].map(value => String(value || '').trim().toLowerCase()).filter(Boolean));
    knownObjectKeys.forEach((objectKey) => {
      const previous = sceneObjectDesiredStates.get(objectKey);
      sceneObjectDesiredStates.set(objectKey, {
        visible: false,
        revision: Number(previous?.revision || 0),
        commandId: String(commandId || ''),
        updatedAt: Date.now()
      });
    });
    const bufferedLateObjects = !rec ? consumeLateAssignedSceneObjects(key) : [];
    if (!rec || !Array.isArray(rec.objects) || rec.objects.length === 0) {
      if (bufferedLateObjects.length) {
        let lateCleared = 0;
        debugLog(`SCENE_CLEAR_LATE_START scene=${key} reason=${reason} objects=${bufferedLateObjects.length}`);
        for (const obj of bufferedLateObjects) {
          try {
            handle.aIRemoveObject(obj.objectId, nextReqId++);
            forgetObjectId(obj.objectId);
            lateCleared++;
          } catch (err) {
            debugLog(`SCENE_CLEAR_LATE_ERROR scene=${key} objectId=${obj.objectId} error=${err?.message || err}`);
          }
        }
        debugLog(`SCENE_CLEAR_LATE_OK scene=${key} cleared=${lateCleared} reason=${reason}`);
        if (ackEnabled) sendAck({ type: 'mission_scene_clear_ack', commandId, sceneId: key, missionId, status: lateCleared > 0 ? 'ok' : 'noop', cleared: lateCleared, reason });
        return { cleared: lateCleared };
      }
      debugLog(`SCENE_CLEAR_NOOP scene=${key} reason=${reason}`);
      if (ackEnabled) sendAck({ type: 'mission_scene_clear_ack', commandId, sceneId: key, missionId, status: 'noop', reason });
      return { cleared: 0 };
    }
    const lateObjects = consumeLateAssignedSceneObjects(key);
    if (lateObjects.length) {
      for (const obj of lateObjects) {
        if (!rec.objects.some(o => Number(o?.objectId) === Number(obj.objectId))) rec.objects.push(obj);
      }
      debugLog(`SCENE_CLEAR_LATE_MERGED scene=${key} objects=${lateObjects.length}`);
    }
    let cleared = 0;
    debugLog(`SCENE_CLEAR_START scene=${key} reason=${reason} objects=${rec.objects.length}`);
    for (const obj of rec.objects) {
      try {
        handle.aIRemoveObject(obj.objectId, nextReqId++);
        forgetObjectId(obj.objectId);
        cleared++;
      } catch (err) {
        debugLog(`SCENE_CLEAR_ERROR scene=${key} objectId=${obj.objectId} error=${err?.message || err}`);
      }
    }
    scenes.delete(key);
    trackerLog(`🚒 Scene ${key}: ${cleared} Objekte entfernt (${reason}).`);
    debugLog(`SCENE_CLEAR_OK scene=${key} cleared=${cleared} reason=${reason}`);
    if (ackEnabled) sendAck({ type: 'mission_scene_clear_ack', commandId, sceneId: key, missionId, status: 'ok', cleared, reason });
    return { cleared };
  };

  const sceneObjectMatchesSelector = (obj, command = {}) => {
    if (!obj || !obj.objectId) return false;
    const ids = Array.isArray(command.objectIds) ? command.objectIds.map(Number).filter(Number.isFinite) : [];
    if (ids.length) return ids.includes(Number(obj.objectId));
    const objectKeys = new Set((Array.isArray(command.objectKeys) ? command.objectKeys : [command.objectKey]).filter(Boolean).map(v => String(v).toLowerCase()));
    if (objectKeys.size) return objectKeys.has(String(obj.objectKey || '').toLowerCase());
    const itemIds = new Set((Array.isArray(command.itemIds) ? command.itemIds : [command.itemId]).filter(Boolean).map(v => String(v).toLowerCase()));
    if (itemIds.size) return itemIds.has(String(obj.cargoItemId || obj.itemId || '').toLowerCase());
    const cargoSceneKinds = new Set((Array.isArray(command.cargoSceneKinds) ? command.cargoSceneKinds : [command.cargoSceneKind]).filter(Boolean).map(v => String(v).toLowerCase()));
    if (cargoSceneKinds.size) return cargoSceneKinds.has(String(obj.cargoSceneKind || '').toLowerCase());
    const kinds = new Set((Array.isArray(command.kinds) ? command.kinds : [command.kind]).filter(Boolean).map(v => String(v).toLowerCase()));
    if (kinds.size) return kinds.has(String(obj.kind || '').toLowerCase());
    const labels = (Array.isArray(command.labels) ? command.labels : [command.label]).filter(Boolean).map(v => String(v).toLowerCase());
    if (labels.length) {
      const text = `${obj.label || ''} ${obj.title || ''} ${obj.requestedTitle || ''}`.toLowerCase();
      if (labels.some(label => label && text.includes(label))) return true;
    }
    return false;
  };

  const removeBufferedSceneObjectsBySelector = (command = {}, reason = 'object-remove') => {
    let removed = 0;
    const requestedSceneId = String(command?.sceneId || 'mission-scene');
    const sceneIds = command?.allScenes === true
      ? Array.from(lateAssignedSceneObjects.keys())
      : [requestedSceneId];
    for (const sceneId of sceneIds) {
      const buffered = lateAssignedSceneObjects.get(sceneId) || [];
      if (!buffered.length) continue;
      const keep = [];
      for (const obj of buffered) {
        if (!sceneObjectMatchesSelector(obj, command)) {
          keep.push(obj);
          continue;
        }
        removed += discardLateAssignedSceneObject(sceneId, obj, reason) ? 1 : 0;
      }
      if (keep.length) lateAssignedSceneObjects.set(sceneId, keep);
      else lateAssignedSceneObjects.delete(sceneId);
    }
    return removed;
  };

  const removeSceneObjectsMatchingCommand = (command = {}, reason = 'object-remove') => {
    const requestedSceneId = String(command?.sceneId || 'mission-scene');
    const records = command?.allScenes === true
      ? Array.from(scenes.values())
      : [scenes.get(requestedSceneId)].filter(Boolean);
    let removed = 0;
    for (const rec of records) {
      const targets = (rec?.objects || []).filter(obj => sceneObjectMatchesSelector(obj, command));
      for (const obj of targets) {
        removed += removeSceneObject(rec, obj, reason) ? 1 : 0;
      }
    }
    removed += removeBufferedSceneObjectsBySelector(command, reason);
    return removed;
  };

  const removeSceneObjectsBySelector = async (command) => {
    const sceneId = String(command?.sceneId || 'mission-scene');
    const commandId = command?.commandId || null;
    const missionId = String(command?.missionId || '').trim();
    const objectKeys = commandSceneObjectKeys(command);
    const itemIds = commandSceneObjectItemIds(command);
    const removed = removeSceneObjectsMatchingCommand(command, command?.reason || 'object-remove');
    const status = removed > 0 ? 'ok' : 'noop';
    debugLog(`SCENE_OBJECT_REMOVE_DONE scene=${sceneId} allScenes=${command?.allScenes === true ? 1 : 0} status=${status} removed=${removed} objectKey=${objectKeys[0] || ''}`);
    sendAck({
      type: 'mission_scene_object_remove_ack',
      commandId,
      sceneId,
      missionId,
      status,
      removed,
      reason: command?.reason || 'object-remove',
      objectKey: objectKeys[0] || '',
      objectKeys,
      itemId: itemIds[0] || '',
      itemIds,
      objectRevision: sceneObjectCommandRevision(command)
    });
    return { removed };
  };

  const spawnSceneObjectsAppend = async (command) => {
    const sceneId = String(command?.sceneId || 'mission-scene');
    const commandId = command?.commandId || null;
    const missionId = String(command?.missionId || '').trim();
    const positions = buildScenePlan(command);
    if (positions.length === 0) {
      debugLog(`SCENE_OBJECT_SPAWN_INVALID scene=${sceneId}`);
      sendAck({ type: 'mission_scene_object_spawn_ack', commandId, sceneId, missionId, status: 'error', error: 'invalid scene base/items' });
      return { spawned: 0 };
    }
    const rec = scenes.get(sceneId) || { sceneId, command: { ...command }, objects: [], positions: [] };
    rec.sceneId = sceneId;
    rec.missionId = missionId || String(rec.missionId || '').trim();
    rec.command = { ...(rec.command || {}), ...command };
    if (!Array.isArray(rec.objects)) rec.objects = [];
    if (!Array.isArray(rec.positions)) rec.positions = [];
    scenes.set(sceneId, rec);
    if (command?.replaceExisting === true) {
      const objectKeys = positions.map(position => position.objectKey).filter(Boolean);
      const itemIds = positions.flatMap(position => [position.itemId, position.cargoItemId]).filter(Boolean);
      const replaced = removeSceneObjectsMatchingCommand({
        sceneId,
        allScenes: true,
        objectKeys,
        itemIds: objectKeys.length ? [] : itemIds
      }, command?.reason || 'replace-existing-before-spawn');
      debugLog(`SCENE_OBJECT_REPLACE_EXISTING scene=${sceneId} removed=${replaced} objectKeys=${objectKeys.join(',')}`);
    }
    const objects = [];
    debugLog(`SCENE_OBJECT_SPAWN_START scene=${sceneId} count=${positions.length}`);
    for (const p of positions) {
      const obj = await spawnSceneObjectFromPlan(sceneId, p, 3000);
      if (obj) {
        rec.objects.push(obj);
        if (String(obj.kind || '').toLowerCase().includes('vehicle')) {
          await sleep(120);
          holdVehicleAtPoint(obj.objectId, obj, 'scene-object-append-park');
        }
        objects.push(obj);
      }
    }
    const deduped = dedupeSceneObjects(sceneId, rec.objects, 'scene-object-append-semantic-dedupe');
    rec.objects = deduped;
    const survivingObjectIds = new Set(deduped.map(obj => Number(obj?.objectId)));
    const acknowledgedObjects = objects.filter(obj => survivingObjectIds.has(Number(obj?.objectId)));
    rec.positions.push(...positions);
    const byKind = countByKind(acknowledgedObjects);
    const stabilized = acknowledgedObjects.filter((obj) => obj.groundStabilized === true).length;
    const objectKeys = commandSceneObjectKeys(command);
    const itemIds = commandSceneObjectItemIds(command);
    debugLog(`SCENE_OBJECT_SPAWN_DONE scene=${sceneId} spawned=${acknowledgedObjects.length} stabilized=${stabilized} byKind=${JSON.stringify(byKind)}`);
    sendAck({
      type: 'mission_scene_object_spawn_ack',
      commandId,
      sceneId,
      missionId,
      status: acknowledgedObjects.length ? 'ok' : 'error',
      spawned: acknowledgedObjects.length,
      stabilized,
      spawnedByKind: byKind,
      objectKey: objectKeys[0] || '',
      objectKeys,
      itemId: itemIds[0] || '',
      itemIds,
      objectRevision: sceneObjectCommandRevision(command),
      objects: acknowledgedObjects.map((obj) => ({
        objectId: obj.objectId,
        kind: obj.kind,
        title: obj.title,
        objectKey: obj.objectKey || '',
        itemId: obj.itemId || obj.cargoItemId || '',
        groundStabilized: obj.groundStabilized === true,
        groundAltitudeFt: Number.isFinite(Number(obj.groundAltitudeFt)) ? Number(obj.groundAltitudeFt) : null,
        modelGroundClearanceFt: Number.isFinite(Number(obj.modelGroundClearanceFt)) ? Number(obj.modelGroundClearanceFt) : null
      })),
      error: acknowledgedObjects.length ? '' : 'spawn_failed'
    });
    return { spawned: acknowledgedObjects.length };
  };

  const animateMissionSceneManualPax = async (command) => {
    const sceneId = String(command?.sceneId || 'mission-scene-manual-pax');
    const commandId = command?.commandId || null;
    const missionId = String(command?.missionId || '').trim();
    const action = String(command?.action || command?.mode || 'unload').trim().toLowerCase() === 'load' ? 'load' : 'unload';
    if (activeBoardingScenes.size || activeDeboardingScenes.size || activeManualPaxScenes.size) {
      debugLog(`SCENE_MANUAL_PAX_NOOP scene=${sceneId} action=${action} reason=busy`);
      sendAck({ type: 'mission_scene_manual_pax_ack', commandId, sceneId, missionId, status: 'error', action, error: 'busy' });
      return { spawned: 0, removed: 0 };
    }
    activeManualPaxScenes.add(sceneId);
    let stopDoorOpenHold = null;
    const doorEnabled = command?.openDoor !== false && command?.door !== false;
    const doorIndex = clampInt(command?.doorIndex ?? 1, 0, 8);
    const doorProfile = resolveDoorProfile(command);
    let doorOpened = false;
    const stopDoorHold = (why = 'stop') => {
      if (stopDoorOpenHold) {
        stopDoorOpenHold(why);
        stopDoorOpenHold = null;
      }
    };
    try {
      const rec = scenes.get(sceneId) || { sceneId, command: { ...command }, objects: [], positions: [] };
      rec.sceneId = sceneId;
      rec.missionId = missionId || rec.missionId || '';
      rec.command = { ...(rec.command || {}), ...command };
      if (!Array.isArray(rec.objects)) rec.objects = [];
      if (!Array.isArray(rec.positions)) rec.positions = [];
      scenes.set(sceneId, rec);

      const base = sceneBaseFromCommand(command, rec);
      if (!Number.isFinite(base.lat) || !Number.isFinite(base.lon) || !Number.isFinite(base.altFt)) {
        debugLog(`SCENE_MANUAL_PAX_ERROR scene=${sceneId} action=${action} reason=invalid_scene_base`);
        sendAck({ type: 'mission_scene_manual_pax_ack', commandId, sceneId, missionId, status: 'error', action, error: 'invalid_scene_base' });
        return { spawned: 0, removed: 0 };
      }

      const openWaitMs = clampInt(command?.doorOpenWaitMs ?? command?.openWaitMs ?? 2000, 0, 12000);
      const closeWaitMs = clampInt(command?.doorCloseWaitMs ?? command?.closeWaitMs ?? 1000, 0, 12000);
      const personKind = String(command?.personKind || command?.kind || 'manual_pax').trim() || 'manual_pax';
      const personLabel = String(command?.personLabel || command?.label || 'Passenger').trim() || 'Passenger';
      const personKinds = Array.isArray(command?.personKinds) ? command.personKinds : [];
      const personLabels = Array.isArray(command?.personLabels) ? command.personLabels : [];
      const selector = {
        kinds: uniqueStrings([personKind, ...personKinds].map(v => String(v || '').trim()).filter(Boolean)),
        labels: uniqueStrings([personLabel, command?.label, command?.storyName, ...personLabels].map(v => String(v || '').trim()).filter(Boolean))
      };
      const removeMatchingPax = (reason) => {
        const targets = rec.objects.filter(obj => sceneObjectMatchesSelector(obj, selector));
        let removed = 0;
        for (const obj of targets) {
          removed += removeSceneObject(rec, obj, reason) ? 1 : 0;
        }
        return removed;
      };

      trackerLog(`🚶 Scene ${sceneId}: manueller Pax ${action === 'load' ? 'steigt ein' : 'steigt aus'}.`);
      if (doorEnabled) {
        await setUserAircraftDoor(true, doorIndex, `manual-pax-${action}-open`, doorProfile);
        doorOpened = true;
        stopDoorOpenHold = startUserAircraftDoorOpenHold(doorIndex, `manual-pax-${action}-open`, doorProfile, openWaitMs + closeWaitMs + 6000);
      }
      if (openWaitMs > 0) await sleep(openWaitMs);

      let removed = 0;
      let spawned = 0;
      if (action === 'load') {
        removed = removeMatchingPax('manual-pax-load');
      } else {
        removed = removeMatchingPax('manual-pax-unload-refresh');
        const title = String(command?.personTitle || command?.personObjectTitle || command?.objectTitle || MISSION_SCENE_PERSON_TITLE).trim() || MISSION_SCENE_PERSON_TITLE;
        const titleCandidates = buildTitleCandidates(title, command?.personTitleCandidates || command?.titleCandidates || [MISSION_SCENE_PERSON_TITLE, 'Tarmac_Male_Summer_Asian', 'Termac_Female_Summer_Asian']);
        const boardingPoint = command?.boardingPoint || command?.targetPoint || command?.passengerPoint || { forwardM: 4.5, rightM: 8.5, altOffsetFt: 0 };
        const absPoint = relativeScenePoint(base, boardingPoint, { forwardM: 4.5, rightM: 8.5, altOffsetFt: 0 });
        const hdg = normalizeHeading(base.hdg + toFiniteNumber(command?.hdgOffsetDeg, 165));
        const plan = {
          index: rec.positions.length + 1,
          kind: personKind,
          label: personLabel,
          title,
          titleCandidates,
          lat: absPoint.lat,
          lon: absPoint.lon,
          altFt: absPoint.altFt,
          hdg,
          baseAltFt: base.altFt,
          altOffsetFt: absPoint.altOffsetFt || 0,
          forwardM: absPoint.forwardM,
          rightM: absPoint.rightM,
          northM: absPoint.northM,
          eastM: absPoint.eastM
        };
        const obj = await spawnSceneObjectFromPlan(sceneId, plan, 3000);
        if (obj) {
          rec.objects.push(obj);
          rec.positions.push(plan);
          spawned = 1;
        }
      }

      if (closeWaitMs > 0) await sleep(closeWaitMs);
      if (doorEnabled) {
        stopDoorHold(`manual-pax-${action}-close`);
        await setUserAircraftDoor(false, doorIndex, `manual-pax-${action}-close`, doorProfile);
        doorOpened = false;
      }
      const ok = action === 'load' ? true : spawned > 0;
      const status = ok ? (action === 'load' && removed === 0 ? 'noop' : 'ok') : 'error';
      debugLog(`SCENE_MANUAL_PAX_DONE scene=${sceneId} action=${action} status=${status} spawned=${spawned} removed=${removed}`);
      sendAck({
        type: 'mission_scene_manual_pax_ack',
        commandId,
        sceneId,
        missionId,
        status,
        action,
        spawned,
        removed,
        error: ok ? '' : 'spawn_failed'
      });
      return { spawned, removed };
    } finally {
      stopDoorHold('manual-pax-finally');
      if (doorOpened) await setUserAircraftDoor(false, doorIndex, 'manual-pax-finally-close', doorProfile);
      activeManualPaxScenes.delete(sceneId);
    }
  };

  const sarTargetScene = createSarTargetScene({
    buildScenePlan: command => buildScenePlan(command),
    spawn: async (plan, title, sceneId) => {
      const objectId = await spawnObject(title, plan, 2200, { sceneId, plan, requestedTitle: plan.title, silentGraceMs: SCENE_SPAWN_SILENT_GRACE_MS });
      trackObjectId(objectId);
      await stabilizeSceneGroundObject(objectId, title, plan);
      debugLog(`SCENE_SPAWN_OK scene=${sceneId} kind=${plan.kind} index=${plan.index} objectId=${objectId} title="${title}" requestedTitle="${plan.title}" lat=${plan.lat} lon=${plan.lon} altFt=${plan.altFt} hdg=${plan.hdg}`);
      if (String(plan.kind || '').toLowerCase().includes('vehicle')) { await sleep(250); holdVehicleAtPoint(objectId, plan, `scene-spawn-park-${sceneId}`); }
      return { objectId, ...plan, title, requestedTitle: plan.title };
    },
    read: readSarTargetObject,
    remove: (object, reason) => removeSceneObject(null, object, reason),
    log: debugLog,
    sleep
  });

  // Brandwache v3: einzelne Brandstellen und das Feuerwehrfahrzeug. Der bisherige Rauchweg (spawnMissionSmoke) bleibt davon getrennt.
  const fireSiteScene = createFireSiteScene({
    spawn: async (plan, title, onLate) => {
      const objectId = await spawnObject(title, plan, 2200, { plan, requestedTitle: plan.title, silentGraceMs: SCENE_SPAWN_SILENT_GRACE_MS, onLate });
      trackObjectId(objectId);
      await stabilizeSceneGroundObject(objectId, title, plan);
      if (plan.role === 'vehicle') { await sleep(250); holdVehicleAtPoint(objectId, plan, 'fire-site-park'); }
      return { objectId };
    },
    read: readSarTargetObject,
    remove: (object, reason) => removeSceneObject(null, object, reason),
    log: debugLog,
    sleep
  });

  // SAR-Fundstelle: geprüfter Aufbau mit Ersatzplätzen. Das Ergebnis geht an die Mission, nie an die Oberfläche.
  const spawnSarTargetScene = async (command) => {
    const sceneId = String(command.sceneId), missionId = String(command.missionId || '').trim();
    let result = command.targetCheck.mode === 'verify' ? await sarTargetScene.verify(command, scenes.get(sceneId)) : null;
    if (!result) {
      await clearScene(sceneId, 'replace-before-scene', null, { ack: false });
      markSceneObjectDesiredState(command, true);
      const built = await sarTargetScene.build(command);
      const objects = dedupeSceneObjects(sceneId, [...built.objects, ...consumeLateAssignedSceneObjects(sceneId)], 'scene-spawn-semantic-dedupe');
      scenes.set(sceneId, { sceneId, missionId, spawnedAt: Date.now(), command: { ...command }, objects, positions: built.positions });
      result = { status: built.status, placeId: built.placeId, title: built.title, reason: built.reason };
    }
    sendAck({ type: 'mission_scene_spawn_ack', commandId: command.commandId || null, sceneId, missionId, status: 'ok', targetCheck: result });
  };

  const spawnMissionScene = async (command) => {
    if (command?.targetCheck && command.sceneId) return spawnSarTargetScene(command);
    const sceneId = String(command?.sceneId || 'mission-scene');
    const commandId = command?.commandId || null;
    const missionId = String(command?.missionId || '').trim();
    const positions = buildScenePlan(command);
    if (positions.length === 0) {
      debugLog(`SCENE_SPAWN_INVALID scene=${sceneId}`);
      sendAck({ type: 'mission_scene_spawn_ack', commandId, sceneId, missionId, status: 'error', error: 'invalid scene base/items' });
      return;
    }
    await clearScene(sceneId, 'replace-before-scene', null, { ack: false });
    markSceneObjectDesiredState(command, true);
    const objects = [];
    trackerLog(`🚒 Scene ${sceneId}: spawn ${positions.length} Objekte (${JSON.stringify(countByKind(positions))})`);
    debugLog(`SCENE_SPAWN_START scene=${sceneId} count=${positions.length} byKind=${JSON.stringify(countByKind(positions))}`);
    for (const p of positions) {
      const candidates = p.titleCandidates?.length ? p.titleCandidates : [p.title];
      let spawned = false;
      let lastError = null;
      for (const candidate of candidates) {
        try {
          debugLog(`SCENE_TRY scene=${sceneId} kind=${p.kind} title="${candidate}"`);
          const objectId = await spawnObject(candidate, p, 2200, {
            sceneId,
            plan: p,
            requestedTitle: p.title,
            silentGraceMs: SCENE_SPAWN_SILENT_GRACE_MS
          });
          await stabilizeSceneGroundObject(objectId, candidate, p);
          const spawnedObj = { objectId, ...p, title: candidate, requestedTitle: p.title };
          objects.push(spawnedObj);
          trackerLog(`  OK scene ${p.kind}: objectId=${objectId} title="${candidate}"`);
          debugLog(`SCENE_SPAWN_OK scene=${sceneId} kind=${p.kind} index=${p.index} objectId=${objectId} title="${candidate}" requestedTitle="${p.title}" lat=${p.lat} lon=${p.lon} altFt=${p.altFt} hdg=${p.hdg} forwardM=${p.forwardM} rightM=${p.rightM}`);
          if (String(p.kind || '').toLowerCase().includes('vehicle')) {
            await sleep(250);
            holdVehicleAtPoint(objectId, p, `scene-spawn-park-${sceneId}`);
          }
          spawned = true;
          break;
        } catch (err) {
          lastError = err;
          trackerWarn(`  ✗ scene ${p.kind} title="${candidate}": ${err?.message || err}`);
          debugLog(`SCENE_TRY_ERROR scene=${sceneId} kind=${p.kind} title="${candidate}" error=${err?.message || err}`);
          if (err?.code === 'sim_no_response') {
            debugLog(`SCENE_SPAWN_FALLBACK_SKIPPED scene=${sceneId} kind=${p.kind} title="${candidate}" reason=sim_no_response lateAssign=1`);
            break;
          }
        }
      }
      if (!spawned) {
        debugLog(`SCENE_SPAWN_ERROR scene=${sceneId} kind=${p.kind} title="${p.title}" candidates=${JSON.stringify(candidates)} error=${lastError?.message || lastError || 'all candidates failed'}`);
      }
    }
    const lateObjects = consumeLateAssignedSceneObjects(sceneId);
    if (lateObjects.length) {
      for (const obj of lateObjects) {
        if (!objects.some(o => Number(o?.objectId) === Number(obj.objectId))) objects.push(obj);
      }
      debugLog(`SCENE_SPAWN_LATE_MERGED scene=${sceneId} objects=${lateObjects.length}`);
    }
    const dedupedObjects = dedupeSceneObjects(sceneId, objects, 'scene-spawn-semantic-dedupe');
    objects.splice(0, objects.length, ...dedupedObjects);
    scenes.set(sceneId, { sceneId, missionId, spawnedAt: Date.now(), command: { ...command }, objects, positions });
    sendAck({
      type: 'mission_scene_spawn_ack',
      commandId,
      sceneId,
      missionId,
      status: objects.length > 0 ? 'ok' : 'error',
      requested: positions.length,
      spawned: objects.length,
      requestedByKind: countByKind(positions),
      spawnedByKind: countByKind(objects),
      objects: objects.map(o => ({
        objectId: o.objectId,
        index: o.index,
        kind: o.kind,
        title: o.title,
        objectKey: o.objectKey || '',
        itemId: o.itemId || o.cargoItemId || '',
        groundStabilized: o.groundStabilized === true,
        groundAltitudeFt: Number.isFinite(Number(o.groundAltitudeFt)) ? Number(o.groundAltitudeFt) : null,
        modelGroundClearanceFt: Number.isFinite(Number(o.modelGroundClearanceFt)) ? Number(o.modelGroundClearanceFt) : null
      }))
    });
  };

  const clearMission = async (missionId, reason = 'clear', commandId = null) => {
    const key = String(missionId || 'active');
    const rec = missions.get(key);
    if (!rec || !Array.isArray(rec.objects) || rec.objects.length === 0) {
      debugLog(`CLEAR_NOOP mission=${key} reason=${reason}`);
      sendAck({ type: 'mission_smoke_clear_ack', commandId, missionId: key, status: 'noop', reason });
      return { cleared: 0 };
    }
    let cleared = 0;
    debugLog(`CLEAR_START mission=${key} reason=${reason} objects=${rec.objects.length}`);
    for (const obj of rec.objects) {
      try {
        handle.aIRemoveObject(obj.objectId, nextReqId++);
        forgetObjectId(obj.objectId);
        cleared++;
      } catch (err) {
        trackerWarn(`⚠️  Smoke clear objectId=${obj.objectId}: ${err?.message || err}`);
        debugLog(`CLEAR_ERROR mission=${key} objectId=${obj.objectId} error=${err?.message || err}`);
      }
    }
    missions.delete(key);
    trackerLog(`🔥 Smoke Mission ${key}: ${cleared} Objekte entfernt (${reason}).`);
    debugLog(`CLEAR_OK mission=${key} cleared=${cleared} reason=${reason}`);
    sendAck({ type: 'mission_smoke_clear_ack', commandId, missionId: key, status: 'ok', cleared, reason });
    return { cleared };
  };

  const clearTrackedObjects = async (reason = 'clear-all') => {
    fireSiteScene.clear(reason);
    const ids = [...trackedObjectIds.values()];
    if (!ids.length) {
      debugLog(`TRACKED_CLEAR_NOOP reason=${reason}`);
      return { cleared: 0 };
    }
    let cleared = 0;
    debugLog(`TRACKED_CLEAR_START reason=${reason} objects=${ids.length}`);
    for (const objectId of ids) {
      try {
        handle.aIRemoveObject(objectId, nextReqId++);
        cleared++;
      } catch (err) {
        debugLog(`TRACKED_CLEAR_ERROR objectId=${objectId} reason=${reason} error=${err?.message || err}`);
      } finally {
        forgetObjectId(objectId);
      }
    }
    activeBoardingScenes.clear();
    activeDeboardingScenes.clear();
    activeGroundVisitScenes.clear();
    activeManualPaxScenes.clear();
    cancelAllGroundVisitReleases(reason);
    debugLog(`TRACKED_CLEAR_OK reason=${reason} cleared=${cleared}`);
    return { cleared };
  };

  const applyAircraftVarSetCommand = async (command) => {
    const commandId = command?.commandId || null;
    const name = String(command?.name || command?.varName || command?.simVar || '').trim();
    const units = String(command?.units || command?.unit || 'number').trim() || 'number';
    const value = Number(command?.value ?? 0);
    const reason = String(command?.reason || 'aircraft-var-set').trim() || 'aircraft-var-set';
    if (!name || !Number.isFinite(value)) {
      sendAck({
        type: 'aircraft_var_set_ack',
        commandId,
        status: 'error',
        name,
        units,
        value: Number.isFinite(value) ? value : null,
        reason,
        error: !name ? 'missing_name' : 'invalid_value'
      });
      return false;
    }
    debugLog(`COMMAND aircraft_var_set name=${name} units=${units} value=${value} reason=${reason}`);
    const ok = setNamedVarValue(name, value, units, reason);
    sendAck({
      type: 'aircraft_var_set_ack',
      commandId,
      status: ok ? 'ok' : 'error',
      name,
      units,
      value,
      reason,
      error: ok ? '' : 'set_failed'
    });
    return ok;
  };

  const applyAircraftInputEventSetCommand = async (command) => {
    const commandId = command?.commandId || null;
    const names = uniqueStrings(
      (Array.isArray(command?.names) ? command.names : [command?.name || command?.eventName || command?.inputEvent])
        .map(v => String(v || '').trim())
        .filter(Boolean)
    );
    const value = Number(command?.value ?? 1);
    const reason = String(command?.reason || 'aircraft-input-event-set').trim() || 'aircraft-input-event-set';
    if (!names.length || !Number.isFinite(value)) {
      sendAck({
        type: 'aircraft_input_event_set_ack',
        commandId,
        status: 'error',
        names,
        value: Number.isFinite(value) ? value : null,
        reason,
        error: !names.length ? 'missing_name' : 'invalid_value'
      });
      return false;
    }
    debugLog(`COMMAND aircraft_input_event_set names=${names.join(',')} value=${value} reason=${reason}`);
    const ok = await setInputEventByNameCandidates(names, value, reason);
    sendAck({
      type: 'aircraft_input_event_set_ack',
      commandId,
      status: ok ? 'ok' : 'error',
      names,
      value,
      reason,
      error: ok ? '' : 'set_failed'
    });
    return ok;
  };

  const spawnMissionSmoke = async (command) => {
    const missionId = String(command?.missionId || 'active');
    const title = String(command?.objectTitle || command?.title || MISSION_SMOKE_DEFAULT_TITLE).trim() || MISSION_SMOKE_DEFAULT_TITLE;
    const fireTitle = String(command?.fireObjectTitle || MISSION_FIRE_DEFAULT_TITLE).trim() || MISSION_FIRE_DEFAULT_TITLE;
    const lat = toFiniteNumber(command?.lat, null);
    const lon = toFiniteNumber(command?.lon, null);
    const altFt = toFiniteNumber(command?.altFt ?? command?.alt, null);
    const hdg = toFiniteNumber(command?.hdg ?? command?.heading, 0);
    const count = clampInt(command?.count ?? 5, 1, 20);
    const radiusM = Math.max(0, toFiniteNumber(command?.radiusM ?? command?.['radius-m'], 120) || 0);
    const commandId = command?.commandId || null;
    const smokeSites = Array.isArray(command?.sites) ? command.sites : [];
    const fireSites = Array.isArray(command?.fireSites) ? command.fireSites : [];
    const spawnMode = String(command?.spawnMode || '').trim().toLowerCase();
    const prewarmLat = toFiniteNumber(command?.prewarmLat, null);
    const prewarmLon = toFiniteNumber(command?.prewarmLon, null);
    const prewarmAltFt = toFiniteNumber(command?.prewarmAltFt ?? command?.prewarmAlt, null);
    const prewarmHdg = toFiniteNumber(command?.prewarmHdg ?? command?.prewarmHeading, hdg);
    const usePrewarm = spawnMode === 'prewarm' && Number.isFinite(prewarmLat) && Number.isFinite(prewarmLon) && Number.isFinite(prewarmAltFt);
    const prewarmDelayMs = clampInt(command?.prewarmDelayMs ?? 1400, 100, 5000);
    let positions = [];

    if (smokeSites.length > 0) {
      smokeSites.forEach((site, idx) => {
        positions.push(...buildSpawnPlanForSite(site, { title, altFt, hdg, count, radiusM }, 'smoke', idx + 1));
      });
    } else if (Number.isFinite(lat) && Number.isFinite(lon) && Number.isFinite(altFt)) {
      positions = buildSpawnPlanForSite({ lat, lon, altFt, hdg, count, radiusM, objectTitle: title, siteId: 'smoke-1', label: 'Rauchentwicklung' }, { title, altFt, hdg, count, radiusM }, 'smoke', 1);
    }

    fireSites.forEach((site, idx) => {
      positions.push(...buildSpawnPlanForSite(site, { title: fireTitle, altFt, hdg, count: 1, radiusM: 0, altOffsetFt: 0 }, 'fire', idx + 1));
    });

    if (positions.length === 0) {
      debugLog(`SPAWN_INVALID mission=${missionId} title="${title}" lat=${lat} lon=${lon} altFt=${altFt} smokeSites=${smokeSites.length} fireSites=${fireSites.length}`);
      sendAck({ type: 'mission_smoke_spawn_ack', commandId, missionId, status: 'error', error: 'invalid spawn sites/lat/lon/altFt' });
      return;
    }

    await clearMission(missionId, 'replace-before-spawn');
    const objects = [];
    trackerLog(`🔥 Smoke Mission ${missionId}: spawn ${positions.length} Objekte (${JSON.stringify(countByKind(positions))}) mode=${usePrewarm ? 'prewarm' : 'target'}`);
    debugLog(`SPAWN_START mission=${missionId} extent=${command?.extent || 'n/a'} mode=${usePrewarm ? 'prewarm' : 'target'} title="${title}" fireTitle="${fireTitle}" count=${positions.length} byKind=${JSON.stringify(countByKind(positions))}`);

    for (const p of positions) {
      try {
        const spawnPos = usePrewarm
          ? { lat: prewarmLat, lon: prewarmLon, altFt: prewarmAltFt, hdg: prewarmHdg }
          : p;
        const objectId = await spawnObject(p.title, spawnPos, 5000, {
          missionId,
          plan: p,
          requestedTitle: p.title
        });
        trackObjectId(objectId);
        objects.push({ objectId, ...p, spawnedAt: { ...spawnPos }, teleported: !usePrewarm });
        trackerLog(`  OK ${p.kind} site=${p.siteIndex} obj=${p.index}: objectId=${objectId}`);
        debugLog(`SPAWN_OK mission=${missionId} kind=${p.kind} site=${p.siteIndex} index=${p.index} objectId=${objectId} title="${p.title}" spawnLat=${spawnPos.lat} spawnLon=${spawnPos.lon} targetLat=${p.lat} targetLon=${p.lon} targetAltFt=${p.altFt} baseAltFt=${p.baseAltFt} altOffsetFt=${p.altOffsetFt}`);
      } catch (err) {
        trackerWarn(`  ✗ ${p.kind} site=${p.siteIndex} obj=${p.index}: ${err?.message || err}`);
        debugLog(`SPAWN_ERROR mission=${missionId} kind=${p.kind} site=${p.siteIndex} index=${p.index} title="${p.title}" error=${err?.message || err}`);
      }
    }

    let teleported = 0;
    if (usePrewarm && objects.length > 0) {
      debugLog(`PREWARM_WAIT mission=${missionId} delayMs=${prewarmDelayMs} objects=${objects.length}`);
      await sleep(prewarmDelayMs);
      for (const obj of objects) {
        const ok = teleportObject(obj.objectId, obj);
        obj.teleported = ok;
        if (ok) teleported++;
        debugLog(`TELEPORT_${ok ? 'OK' : 'FAIL'} mission=${missionId} objectId=${obj.objectId} kind=${obj.kind} site=${obj.siteIndex} lat=${obj.lat} lon=${obj.lon} altFt=${obj.altFt}`);
      }
    }

    missions.set(missionId, { missionId, title, spawnedAt: Date.now(), command: { ...command }, objects, positions });
    sendAck({
      type: 'mission_smoke_spawn_ack',
      commandId,
      missionId,
      status: objects.length > 0 ? 'ok' : 'error',
      objectTitle: title,
      spawnMode: usePrewarm ? 'prewarm' : 'target',
      requested: positions.length,
      spawned: objects.length,
      teleported,
      requestedByKind: countByKind(positions),
      spawnedByKind: countByKind(objects),
      sites: [...new Set(positions.map(p => `${p.kind}:${p.siteId}`))],
      objects: objects.map(o => ({ objectId: o.objectId, index: o.index, kind: o.kind, siteIndex: o.siteIndex }))
    });
  };

  handle.on('assignedObjectID', (recv) => {
    const pending = pendingAssign.get(recv.requestID);
    if (pending) {
      pendingAssign.delete(recv.requestID);
      clearTimeout(pending.timer);
      if (pending.exceptionTimer) clearTimeout(pending.exceptionTimer);
      pending.resolve(recv.objectID);
      return;
    }
    const late = lateAssignedRequests.get(recv.requestID);
    if (late) {
      lateAssignedRequests.delete(recv.requestID);
      const objectId = trackObjectId(recv.objectID);
      const plan = late.plan || late.pos || {};
      if (typeof late.onLate === 'function') { late.onLate({ ...plan, objectId }); return; }
      const spawnedObj = {
        objectId,
        ...plan,
        title: late.title || plan.title,
        requestedTitle: late.requestedTitle || plan.title || late.title,
        lateAssigned: true
      };
      if (late.sceneId) addLateAssignedSceneObject(late.sceneId, spawnedObj);
      stabilizeSceneGroundObject(objectId, spawnedObj.title, spawnedObj).catch((err) => {
        debugLog(`SCENE_GROUND_LATE_ERROR objectId=${objectId} title="${spawnedObj.title || ''}" error=${err?.message || err}`);
      });
      debugLog(`ASSIGNED_LATE_TRACKED requestId=${recv.requestID} objectId=${objectId} scene=${late.sceneId || ''} kind=${spawnedObj.kind || ''} title="${spawnedObj.title || ''}" reason=${late.reason || ''}`);
    }
  });

  handle.on('simObjectData', (recv) => {
    const sarRead = pendingSarTargetReads.get(recv.requestID);
    if (sarRead) {
      try {
        const values = Object.fromEntries(SAR_TARGET_READ_VARS.map(([key]) => [key, Number(recv.data.readFloat64())]));
        sarRead.finish(null, { ...values, onGround: values.onGround === 1 });
      } catch (err) { sarRead.finish(err); }
      return;
    }
    const groundPending = pendingSceneGroundReads.get(recv.requestID);
    if (groundPending) {
      pendingSceneGroundReads.delete(recv.requestID);
      clearTimeout(groundPending.timer);
      try {
        const readFn = typeof recv?.data?.readFloat64 === 'function'
          ? recv.data.readFloat64.bind(recv.data)
          : recv.data.readDouble.bind(recv.data);
        const altitudeFt = Number(readFn());
        if (!Number.isFinite(altitudeFt)) throw new Error('scene_ground_altitude_invalid');
        groundPending.resolve(altitudeFt);
      } catch (err) {
        groundPending.reject(err);
      }
      return;
    }
    const pending = pendingPayloadReads.get(recv.requestID);
    if (!pending) return;
    pendingPayloadReads.delete(recv.requestID);
    clearTimeout(pending.timer);
    if (pending.reason?.startsWith('abort-')) debugLog(`PAYLOAD_READ_RECEIVED requestId=${recv.requestID} defId=${pending.defId} reason=${pending.reason} elapsedMs=${Date.now() - pending.startedAt}`);
    try {
      const readString = () => {
        if (typeof recv?.data?.readString256 === 'function') return String(recv.data.readString256() || '').trim();
        if (typeof recv?.data?.readString === 'function') return String(recv.data.readString(256) || '').trim();
        throw new Error('payload_read_string_fn_missing');
      };
      const readFn = (typeof recv?.data?.readFloat64 === 'function')
        ? (() => recv.data.readFloat64())
        : ((typeof recv?.data?.readDouble === 'function') ? (() => recv.data.readDouble()) : null);
      if (!readFn) throw new Error('payload_read_fn_missing');
      const aircraft = {
        title: readString(),
        model: readString(),
        type: readString()
      };
      const totalWeightLbs = Number(readFn());
      const emptyWeightLbs = Number(readFn());
      const standardFuelWeightLbs = Number(readFn());
      const fuelWeightPerGallonLbs = Number(readFn());
      const payloadStationCountReported = clampPayloadStationCount(Number(readFn()), pending.stationCount);
      const stations = [];
      for (let i = 1; i <= pending.stationCount; i += 1) {
        const weight = Number(readFn());
        stations.push({
          index: i,
          weightLbs: Number.isFinite(weight) ? Math.round(weight * 10) / 10 : null
        });
      }
      const pilotStationName = readString();
      const onGround = readFn() === 1;
      const groundSpeedKts = Number(readFn());
      const pa24Raw = {};
      PA24_PAYLOAD_LVARS.forEach((entry) => {
        pa24Raw[entry.key] = Number(readFn());
      });
      const knownStations = stations.filter(s => s.index <= payloadStationCountReported);
      const stationPayloadWeightLbs = knownStations.reduce((sum, s) => sum + (Number.isFinite(Number(s.weightLbs)) ? Number(s.weightLbs) : 0), 0);
      const payloadAdapter = detectPayloadAdapter(aircraft);
      currentPayloadAdapter = payloadAdapter;
      const isPa24 = payloadAdapter === PA24_PAYLOAD_ADAPTER;
      const fuelData = resolveFuelWeightData(
        standardFuelWeightLbs,
        fuelWeightPerGallonLbs,
        pa24Raw,
        isPa24
      );
      const pa24 = isPa24 ? {
        seats: {
          1: Math.round(Number(pa24Raw.Seat1Character) || 0),
          2: Math.round(Number(pa24Raw.Seat2Character) || 0),
          3: Math.round(Number(pa24Raw.Seat3Character) || 0),
          4: Math.round(Number(pa24Raw.Seat4Character) || 0)
        },
        characterWeights: {
          1: Math.round((Number(pa24Raw.Character1Weight) || 0) * 10) / 10,
          2: Math.round((Number(pa24Raw.Character2Weight) || 0) * 10) / 10,
          3: Math.round((Number(pa24Raw.Character3Weight) || 0) * 10) / 10,
          4: Math.round((Number(pa24Raw.Character4Weight) || 0) * 10) / 10
        },
        baggageWeightLbs: Math.round((Number(pa24Raw.BaggageWeight) || 0) * 10) / 10,
        baggageAWeightLbs: Math.round((Number(pa24Raw.BaggageAWeight) || 0) * 10) / 10,
        baggageBWeightLbs: Math.round((Number(pa24Raw.BaggageBWeight) || 0) * 10) / 10,
        baggageCWeightLbs: Math.round((Number(pa24Raw.BaggageCWeight) || 0) * 10) / 10,
        payloadWeightLbs: Math.round((Number(pa24Raw.PayloadWeight) || 0) * 10) / 10,
        totalWeightLbs: Math.round((Number(pa24Raw.TotalWeight) || 0) * 10) / 10,
        grossWeightLbs: Math.round((Number(pa24Raw.GrossWeight) || 0) * 10) / 10,
        emptyWeightLbs: Math.round((Number(pa24Raw.EmptyWeight) || 0) * 10) / 10,
        fuelTanksGallons: {
          leftWing: Math.round((Number(pa24Raw.FuelLeftWingTank) || 0) * 10) / 10,
          rightWing: Math.round((Number(pa24Raw.FuelRightWingTank) || 0) * 10) / 10,
          leftTip: Math.round((Number(pa24Raw.FuelLeftTipTank) || 0) * 10) / 10,
          rightTip: Math.round((Number(pa24Raw.FuelRightTipTank) || 0) * 10) / 10
        },
        fuelTotalGallons: fuelData.fuelTotalGallons,
        fuelWeightPerGallonLbs: fuelData.fuelWeightPerGallonLbs
      } : null;
      pending.resolve({
        payloadAdapter,
        aircraft,
        pa24,
        pilotStationName,
        onGround,
        groundSpeedKts,
        totalWeightLbs: isPa24 && Number.isFinite(pa24?.totalWeightLbs)
          ? pa24.totalWeightLbs
          : (Number.isFinite(totalWeightLbs) ? Math.round(totalWeightLbs * 10) / 10 : null),
        emptyWeightLbs: isPa24 && Number.isFinite(pa24?.emptyWeightLbs)
          ? pa24.emptyWeightLbs
          : (Number.isFinite(emptyWeightLbs) ? Math.round(emptyWeightLbs * 10) / 10 : null),
        fuelWeightLbs: fuelData.fuelWeightLbs,
        fuelTotalGallons: fuelData.fuelTotalGallons,
        fuelWeightPerGallonLbs: fuelData.fuelWeightPerGallonLbs,
        fuelSource: fuelData.fuelSource,
        payloadWeightLbs: isPa24 && Number.isFinite(pa24?.payloadWeightLbs)
          ? pa24.payloadWeightLbs
          : Math.round(stationPayloadWeightLbs * 10) / 10,
        stationPayloadWeightLbs: Math.round(stationPayloadWeightLbs * 10) / 10,
        payloadStationCount: payloadStationCountReported,
        sampledStationCount: pending.stationCount,
        stations: knownStations
      });
    } catch (err) {
      pending.reject(err);
    }
  });

  handle.on('inputEventsList', (recv) => {
    const added = cacheInputEventDescriptors(recv?.inputEventDescriptors || []);
    const entryNumber = Number(recv?.entryNumber);
    const outOf = Number(recv?.outOf);
    const done = Number.isFinite(entryNumber) && Number.isFinite(outOf)
      ? entryNumber >= outOf - 1
      : true;
    debugLog(`INPUT_EVENT_ENUM_RESULT requestId=${recv?.requestID ?? ''} added=${added} cached=${inputEventHashCache.size} entry=${recv?.entryNumber ?? ''}/${recv?.outOf ?? ''} done=${done ? 1 : 0}`);
    if (done) {
      inputEventsEnumerating = false;
      inputEventsEnumerationDone = true;
    }
    resolvePendingInputEventLookups();
  });

  handle.on('exception', (recv) => {
    const name = recv.exceptionName || String(recv.exception);
    const sarRead = [...pendingSarTargetReads.values()].find(pending => pending.sendId != null && Number(pending.sendId) === Number(recv.sendId));
    if (sarRead) {
      debugLog(`SAR_TARGET_READ_EXCEPTION objectId=${sarRead.objectId} error=${name}`);
      sarRead.finish(new Error(name));
      return;
    }
    const groundEntry = [...pendingSceneGroundReads.entries()]
      .find(([, pending]) => pending?.sendId != null && Number(pending.sendId) === Number(recv.sendId));
    if (groundEntry) {
      const [requestId, pending] = groundEntry;
      pendingSceneGroundReads.delete(requestId);
      clearTimeout(pending.timer);
      pending.reject(new Error(name));
      debugLog(`SCENE_GROUND_EXCEPTION objectId=${pending.objectId || ''} sendId=${recv.sendId ?? ''} error=${name}`);
      return;
    }
    lastExceptions.push(name);
    if (pendingAssign.size > 0) {
      trackerWarn(`[SimConnect Exception] ${name} sendId=${recv.sendId}`);
      const [requestId, pending] = pendingAssign.entries().next().value || [];
      if (pending && !pending.exceptionTimer) {
        pending.lastException = name;
        pending.exceptionTimer = setTimeout(() => {
          const stillPending = pendingAssign.get(requestId);
          if (stillPending) rejectPendingAssign(requestId, stillPending, new Error(name), 'exception');
        }, CREATE_EXCEPTION_GRACE_MS);
      }
    }
    if (pendingPayloadReads.size > 0) {
      const [requestId, pending] = pendingPayloadReads.entries().next().value || [];
      if (pending) {
        pendingPayloadReads.delete(requestId);
        clearTimeout(pending.timer);
        pending.reject(new Error(name));
      }
    }
  });

  const authorityAckType = (type) => {
    const normalized = String(type || '').trim().toLowerCase();
    if (normalized === 'mission_scene_clear_all') return 'mission_scene_clear_ack';
    return normalized ? `${normalized}_ack` : 'mission_authority_rejected_ack';
  };

  const missionProtocolTypes = new Set([
    'mission_authority_acquire',
    'mission_authority_takeover',
    'mission_authority_release',
    'mission_snapshot_request',
    'mission_snapshot_update',
    'mission_execution_authority_prepare',
    'mission_execution_authority_commit',
    'mission_execution_authority_rollback'
  ]);

  const missionProtocolToken = (value, fallback = 'none', maxLength = 100) => {
    const cleaned = String(value == null ? '' : value)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_.:-]+/g, '_')
      .slice(0, maxLength);
    return cleaned || fallback;
  };

  const missionProtocolBundleSummary = (value = null) => {
    const bundle = value && typeof value === 'object' ? value : null;
    return {
      bundle: bundle ? 1 : 0,
      adapter: missionProtocolToken(bundle?.adapter || bundle?.descriptor?.primaryAdapter),
      execution: bundle?.execution && typeof bundle.execution === 'object' ? 1 : 0,
      replay: bundle?.executionReplay && typeof bundle.executionReplay === 'object' ? 1 : 0
    };
  };

  const logMissionProtocolReceived = (type, command = {}) => {
    const summary = missionProtocolBundleSummary(command?.resumeBundle);
    const active = missionAuthority?.getActiveRun?.() || null;
    debugLog([
      'MISSION_PROTOCOL_RECEIVED',
      `type=${missionProtocolToken(type)}`,
      `mission=${command?.missionId ? 'set' : 'none'}`,
      `run=${command?.runId ? 'set' : 'none'}`,
      `authorityActive=${active?.runId ? 1 : 0}`,
      `bundle=${summary.bundle}`,
      `adapter=${summary.adapter}`,
      `execution=${summary.execution}`,
      `replay=${summary.replay}`
    ].join(' '));
  };

  const logMissionProtocolResult = (type, command = {}, result = {}) => {
    const bundle = command?.resumeBundle || result?.resumeBundle || null;
    const summary = missionProtocolBundleSummary(bundle);
    const run = result?.activeRun || result?.releasedRun || missionAuthority?.getActiveRun?.() || null;
    debugLog([
      'MISSION_PROTOCOL_RESULT',
      `type=${missionProtocolToken(type)}`,
      `status=${missionProtocolToken(result?.status || (result?.ok ? 'ok' : 'error'))}`,
      `error=${missionProtocolToken(result?.error)}`,
      `mission=${command?.missionId || run?.missionId ? 'set' : 'none'}`,
      `run=${command?.runId || run?.runId ? 'set' : 'none'}`,
      `bundle=${summary.bundle}`,
      `adapter=${summary.adapter}`,
      `execution=${summary.execution}`,
      `replay=${summary.replay}`
    ].join(' '));
  };

  const sendAuthorityResult = (type, command, result = {}) => {
    if (missionProtocolTypes.has(String(type || '').trim())) {
      logMissionProtocolResult(type, command, result);
    }
    sendAck({
      ...(result?.replayAck && typeof result.replayAck === 'object' ? result.replayAck : {}),
      missionTransferPeer: command?.missionTransferPeer || undefined,
      type: authorityAckType(type),
      commandId: command?.commandId || null,
      missionId: command?.missionId || result?.activeRun?.missionId || '',
      runId: command?.runId || result?.activeRun?.runId || '',
      status: result?.status || (result?.ok ? 'ok' : 'error'),
      error: result?.error || '',
      reason: result?.reason || command?.reason || '',
      previousOwnerClientId: result?.previousOwnerClientId || undefined,
      outcome: result?.outcome || undefined,
      resumed: result?.resumed === true,
      authoritativeRun: result?.activeRun || null,
      releasedRun: result?.releasedRun || null,
      resumeBundle: result?.resumeBundle || undefined,
      effect: result?.effect || undefined,
      handoff: result?.handoff || undefined,
      executionAuthority: result?.executionAuthority || result?.activeRun?.executionAuthority || undefined,
      deduplicated: result?.duplicate === true
    });
  };

  const clearAuthorityRunEffects = async (missionId, reason = 'mission-authority-release') => {
    const matchingSceneIds = [...scenes.values()]
      .filter(rec => String(rec?.missionId || '') === String(missionId || ''))
      .map(rec => String(rec?.sceneId || ''))
      .filter(Boolean);
    cancelAllDeboardingContinuations(reason);
    cancelAllGroundVisitReleases(reason);
    const results = await Promise.all([
      clearMission(missionId, reason),
      ...matchingSceneIds.map(sceneId => enqueueSceneOperation(sceneId, () => clearScene(sceneId, reason, null)))
    ]);
    return results.reduce((sum, item) => sum + Number(item?.cleared || 0), fireSiteScene.clear(reason, missionId));
  };

  const logAuthorityMapProjection = (command = {}, result = null) => {
    if (!result?.ok) return;
    const projected = projectTrackerMapSnapshot(
      readActiveRunView(missionAuthority, { includeBundle: true }),
      typeof getLastGpsMsg === 'function' ? getLastGpsMsg() : null
    );
    const signature = projected ? JSON.stringify({
      missionId: projected.missionId,
      runId: projected.runId,
      route: (projected.route?.waypoints || []).map(point => [point.lat, point.lon]),
      profileMode: projected.profile?.mode || 'none',
      profilePoints: projected.profile?.points?.length || 0
    }) : 'none';
    if (signature === lastAuthorityMapProjectionSignature) return;
    lastAuthorityMapProjectionSignature = signature;
    debugLog(`MISSION_MAP_AUTHORITY mission=${projected?.missionId || command?.missionId || ''} run=${projected?.runId || command?.runId || ''} revision=${projected?.revision || result?.activeRun?.revision || 0} routePoints=${projected?.route?.waypoints?.length || 0} profileMode=${projected?.profile?.mode || 'none'} profilePoints=${projected?.profile?.points?.length || 0} terrain=${projected?.profile?.terrainAvailable === true ? 1 : 0} reason=${command?.reason || command?.type || 'authority-update'}`);
  };

  const observeMissionShadow = (command = {}, result = null) => {
    if (!missionShadow) return null;
    const activeRun = readActiveRunView(missionAuthority, { includeBundle: true }) || null;
    try {
      return missionShadow.observeAuthorityResult(
        result,
        activeRun,
        command?.reason || command?.type || 'authority-update'
      );
    } catch (error) {
      debugLog(`MISSION_SHADOW_ERROR mission=${activeRun?.missionId || ''} run=${activeRun?.runId || ''} error=${error?.message || error}`);
      return null;
    }
  };

  const handleAuthorityCommand = async (type, command) => {
    if (!missionAuthority) return false;
    if (missionProtocolTypes.has(type)) logMissionProtocolReceived(type, command);
    if (authorityReleasePending && type !== 'mission_snapshot_request' && type !== 'mission_authority_release') {
      sendAuthorityResult(type, command, {
        ok: false,
        status: 'conflict',
        error: 'mission_authority_release_pending',
        activeRun: missionAuthority.getActiveRun()
      });
      return true;
    }
    if (type === 'mission_authority_acquire') {
      try {
        const result = await missionAuthority.acquire(command);
        logAuthorityMapProjection(command, result);
        observeMissionShadow(command, result);
        sendAuthorityResult(type, command, result);
      } catch (error) {
        sendAuthorityResult(type, command, { ok: false, status: 'error', error: error?.code || error?.message || String(error) });
      }
      return true;
    }
    if (type === 'mission_authority_takeover') {
      sendAuthorityResult(type, command, await missionAuthority.takeover(command));
      return true;
    }
    if (type === 'mission_snapshot_request') {
      sendAuthorityResult(type, command, await missionAuthority.requestSnapshot(command));
      return true;
    }
    if (type === 'mission_snapshot_update') {
      const result = await missionAuthority.updateSnapshot(command);
      logAuthorityMapProjection(command, result);
      observeMissionShadow(command, result);
      sendAuthorityResult(type, command, result);
      return true;
    }
    if (type === 'mission_execution_authority_prepare') {
      sendAuthorityResult(type, command, await missionAuthority.prepareExecutionAuthority(command));
      return true;
    }
    if (type === 'mission_execution_authority_commit') {
      sendAuthorityResult(type, command, await missionAuthority.commitExecutionAuthority(command));
      return true;
    }
    if (type === 'mission_execution_authority_rollback') {
      sendAuthorityResult(type, command, await missionAuthority.rollbackExecutionAuthority(command));
      return true;
    }
    if (type === 'mission_authority_release') {
      if (authorityReleasePending) {
        sendAuthorityResult(type, command, { ok: false, status: 'noop', error: 'release_pending', activeRun: missionAuthority.getActiveRun() });
        return true;
      }
      const validation = await missionAuthority.validate({ ...command, type: 'mission_lifecycle' });
      if (!validation.ok) {
        sendAuthorityResult(type, command, validation);
        return true;
      }
      if (authorityReleasePending) {
        sendAuthorityResult(type, command, { ok: false, status: 'noop', error: 'release_pending', activeRun: missionAuthority.getActiveRun() });
        return true;
      }
      authorityReleasePending = true;
      clearAuthorityRunEffects(command?.missionId, command?.reason || 'mission-authority-release')
        .then(async (cleared) => {
          const result = await missionAuthority.release(command);
          if (result?.ok && command?.resumeBundle && missionShadow) {
            try {
              missionShadow.observe({
                missionId: command.missionId,
                runId: command.runId,
                authorityRevision: result.releasedRun?.revision || 0,
                resumeBundle: command.resumeBundle,
                source: command.reason || 'mission-authority-release'
              });
            } catch (error) {
              debugLog(`MISSION_SHADOW_ERROR mission=${command?.missionId || ''} run=${command?.runId || ''} error=${error?.message || error}`);
            }
          }
          logMissionProtocolResult(type, command, result);
          sendAck({
            type: 'mission_authority_release_ack',
            commandId: command?.commandId || null,
            missionId: command?.missionId || '',
            runId: command?.runId || '',
            status: result?.status || (result?.ok ? 'ok' : 'error'),
            error: result?.error || '',
            outcome: result?.outcome || command?.outcome || '',
            cleared,
            releasedRun: result?.releasedRun || null,
            authoritativeRun: result?.activeRun || null
          });
        })
        .catch((error) => {
          sendAuthorityResult(type, command, { ok: false, status: 'error', error: error?.message || String(error), activeRun: missionAuthority.getActiveRun() });
        })
        .finally(() => { authorityReleasePending = false; });
      return true;
    }
    return false;
  };

  return {
    async syncExecutionPayload(request = {}) {
      const activeRun = missionAuthority?.getActiveRun?.() || null;
      const missionId = String(request?.missionId || '').trim();
      const runId = String(request?.runId || '').trim();
      if (!activeRun?.missionId || !activeRun?.runId) {
        return { ok: false, status: 'conflict', error: 'no_active_run', sideEffect: false };
      }
      if (activeRun.executionAuthority !== 'tracker') {
        return { ok: false, status: 'blocked', error: 'mission_execution_authority_web', sideEffect: false };
      }
      if (missionId !== activeRun.missionId || runId !== activeRun.runId) {
        return { ok: false, status: 'conflict', error: 'mission_run_conflict', sideEffect: false };
      }
      return missionPayloadHandler.syncBeforeStart(request);
    },
    async scheduleExecutionPayload(request = {}) {
      const activeRun = missionAuthority?.getActiveRun?.() || null;
      const missionId = String(request?.missionId || '').trim();
      const runId = String(request?.runId || '').trim();
      if (!activeRun?.missionId || !activeRun?.runId) {
        return { ok: false, status: 'conflict', error: 'no_active_run', sideEffect: false };
      }
      if (activeRun.executionAuthority !== 'tracker') {
        return { ok: false, status: 'blocked', error: 'mission_execution_authority_web', sideEffect: false };
      }
      if (missionId !== activeRun.missionId || runId !== activeRun.runId) {
        return { ok: false, status: 'conflict', error: 'mission_run_conflict', sideEffect: false };
      }
      return missionPayloadHandler.scheduleManifestSync(request);
    },
    cancelExecutionPayloadSync(reason = 'simulator-detached') {
      return missionPayloadHandler.cancelPayloadSyncQueue(reason);
    },
    // Resume after a simulator interruption: place the user aircraft at the
    // last airborne state. Only the interruption runtime calls this.
    async setUserAircraftPosition(request = {}) {
      const lat = Number(request.lat), lon = Number(request.lon), altFt = Number(request.altFt);
      const hdg = Number(request.hdg) || 0, airspeedKts = Number(request.airspeedKts) || 0;
      if (![lat, lon, altFt].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        return { ok: false, error: 'mission_resume_position_invalid' };
      }
      if (!ensureSceneGroundDefinitions()) return { ok: false, error: 'mission_resume_position_unavailable' };
      try {
        const position = buildInitPos(lat, lon, altFt, hdg, false);
        position.airspeed = Math.max(0, Math.min(250, Math.round(airspeedKts)));
        handle.setDataOnSimObject(sceneGroundPositionDefId, SimConnectConstants.OBJECT_ID_USER, [position]);
        debugLog(`MISSION_RESUME_AIRCRAFT_POSITION lat=${lat.toFixed(5)} lon=${lon.toFixed(5)} alt=${Math.round(altFt)} hdg=${Math.round(hdg)} kts=${position.airspeed}`);
        return { ok: true };
      } catch (error) {
        debugLog(`MISSION_RESUME_AIRCRAFT_POSITION_ERROR error=${error?.message || error}`);
        return { ok: false, error: 'mission_resume_teleport_failed' };
      }
    },
    // Abgeschlossene Mission (kein aktiver Run mehr), die die Cloud löscht – etwa nach dem
    // Debriefing: ausgeladene Fracht, Gepäck und übrige Szenenobjekte am Ziel abräumen.
    async clearClosedMissionScenes(missionId = '', reason = 'mission-closed-cleared') {
      const id = String(missionId || '').trim();
      const activeRun = missionAuthority?.getActiveRun?.() || null;
      if (!id || (activeRun?.missionId && activeRun.missionId === id)) return { ok: true, status: 'noop', cleared: 0 };
      const cleared = await clearAuthorityRunEffects(id, reason);
      debugLog(`MISSION_CLOSED_SCENES_CLEARED mission=${id} cleared=${cleared} reason=${reason}`);
      return { ok: true, status: cleared > 0 ? 'ok' : 'noop', cleared };
    },
    async cleanupExecutionRun(request = {}) {
      const activeRun = missionAuthority?.getActiveRun?.() || null;
      const missionId = String(request?.missionId || '').trim();
      const runId = String(request?.runId || '').trim();
      if (!activeRun?.missionId || !activeRun?.runId) {
        return { ok: false, status: 'conflict', error: 'no_active_run', cleared: 0, sideEffect: false };
      }
      if (activeRun.executionAuthority !== 'tracker' && request.allowLegacyCloudReplacement !== true) {
        return { ok: false, status: 'blocked', error: 'mission_execution_authority_web', cleared: 0, sideEffect: false };
      }
      if (missionId !== activeRun.missionId || runId !== activeRun.runId) {
        return { ok: false, status: 'conflict', error: 'mission_run_conflict', cleared: 0, sideEffect: false };
      }
      try {
        const executionSnapshot = missionAuthority?.getExecutionSnapshot?.() || null;
        const payloadRestore = await missionPayloadHandler.restoreForAbort({
          ...request,
          manifest: executionSnapshot?.state?.manifest || null
        });
        if (!payloadRestore?.ok) {
          return {
            ok: false,
            status: payloadRestore?.status || 'error',
            error: payloadRestore?.error || 'mission_payload_restore_failed',
            cleared: 0,
            sideEffect: payloadRestore?.sideEffect === true,
            payloadRestore
          };
        }
        const cleared = await clearAuthorityRunEffects(missionId, request?.reason || 'mission-execution-abort');
        return {
          ok: true,
          status: cleared > 0 || payloadRestore?.sideEffect === true ? 'ok' : 'noop',
          cleared,
          sideEffect: cleared > 0 || payloadRestore?.sideEffect === true,
          payloadRestore
        };
      } catch (error) {
        return { ok: false, status: 'error', error: error?.code || error?.message || String(error), cleared: 0, sideEffect: false };
      }
    },
    async dispatchExecutionCommand(command, options = {}) {
      const type = String(command?.type || '').trim().toLowerCase();
      const commandId = String(command?.commandId || '').trim();
      const missionId = String(command?.missionId || '').trim();
      const runId = String(command?.runId || '').trim();
      const activeRun = missionAuthority?.getActiveRun?.() || null;
      if (!commandId) return { ok: false, status: 'blocked', error: 'mission_effect_command_id_required', sideEffect: false };
      if (!activeRun?.missionId || !activeRun?.runId) return { ok: false, status: 'blocked', error: 'no_active_run', sideEffect: false };
      if (activeRun.executionAuthority !== 'tracker') {
        return { ok: false, status: 'blocked', error: 'mission_execution_authority_web', sideEffect: false };
      }
      if (missionId !== activeRun.missionId || runId !== activeRun.runId) {
        return { ok: false, status: 'conflict', error: 'mission_run_conflict', sideEffect: false };
      }
      // Der Mission-Worker legt die Freigabe selbst an, bevor er hierher ruft
      // (internes Argument, nicht ueber Relay erreichbar).
      const dispatchLease = options?.workerLease === true
        ? { ok: true, status: 'ok', sideEffect: false }
        : ((await missionAuthority?.beginExecutionEffectDispatch?.(command)) || {
          ok: false,
          status: 'blocked',
          error: 'mission_effect_dispatch_journal_unavailable',
          sideEffect: false
        });
      if (!dispatchLease.ok || dispatchLease.status === 'completed') return dispatchLease;
      const currentRun = missionAuthority?.getActiveRun?.();
      if (currentRun?.runId !== runId || currentRun?.missionId !== missionId || currentRun.executionAuthority !== 'tracker') {
        return { ok: false, status: 'conflict', error: 'mission_run_conflict', sideEffect: false };
      }
      if (dispatchLease.status === 'pending' && dispatchLease.duplicate === true) {
        return { ...dispatchLease, ok: true, status: 'pending', sideEffect: false };
      }
      if (type === 'mission_scene_spawn') {
        const sceneId = String(command?.sceneId || '').trim();
        if (!sceneId) return { ok: false, status: 'blocked', error: 'mission_scene_id_required', sideEffect: false };
        debugLog(`MISSION_EFFECT_DISPATCH type=${type} commandId=${commandId} scene=${sceneId}`);
        enqueueSceneOperation(sceneId, () => spawnMissionScene(command)).catch(error => {
          sendAck({ type: 'mission_scene_spawn_ack', commandId, sceneId, missionId, status: 'error', error: error?.message || String(error) });
        });
        return { ok: true, status: 'pending', sideEffect: true };
      }
      if (type === 'mission_scene_boarding') {
        const sceneId = String(command?.sceneId || '').trim();
        if (!sceneId) return { ok: false, status: 'blocked', error: 'mission_scene_id_required', sideEffect: false };
        debugLog(`MISSION_EFFECT_DISPATCH type=${type} commandId=${commandId} scene=${sceneId}`);
        enqueueSceneOperation(sceneId, () => animateMissionSceneBoarding(command)).catch(error => {
          sendAck({ type: 'mission_scene_boarding_ack', commandId, sceneId, missionId, status: 'error', error: error?.message || String(error) });
        });
        return { ok: true, status: 'pending', sideEffect: true };
      }
      if (type === 'mission_scene_deboarding_continue') {
        const sceneId = String(command?.sceneId || '').trim();
        const deboardingCommandId = String(command?.deboardingCommandId || '').trim();
        if (!sceneId || !deboardingCommandId) {
          return { ok: false, status: 'blocked', error: 'mission_deboarding_continuation_target_missing', sideEffect: false };
        }
        debugLog(`MISSION_EFFECT_DISPATCH type=${type} commandId=${commandId} scene=${sceneId} deboardingCommandId=${deboardingCommandId}`);
        const continued = resolveDeboardingContinuation(command, 'continue');
        return {
          ok: true,
          status: 'completed',
          sideEffect: continued === true,
          duplicate: continued !== true,
          commandId
        };
      }
      if (type === 'mission_scene_deboarding') {
        const sceneId = String(command?.sceneId || '').trim();
        if (!sceneId) return { ok: false, status: 'blocked', error: 'mission_scene_id_required', sideEffect: false };
        debugLog(`MISSION_EFFECT_DISPATCH type=${type} commandId=${commandId} scene=${sceneId}`);
        enqueueSceneOperation(sceneId, () => animateMissionSceneDeboarding(command)).catch(error => {
          sendAck({ type: 'mission_scene_deboarding_ack', commandId, sceneId, missionId, status: 'error', error: error?.message || String(error) });
        });
        return { ok: true, status: 'pending', sideEffect: true };
      }
      // Only the boarding marker preview of the run; mission scenes keep their own lifecycle.
      if (type === 'mission_scene_clear' && boardingLayoutCore.isMarkerSceneId(command?.sceneId)) {
        const sceneId = String(command.sceneId).trim();
        debugLog(`MISSION_EFFECT_DISPATCH type=${type} commandId=${commandId} scene=${sceneId}`);
        enqueueSceneOperation(sceneId, () => clearScene(sceneId, command?.reason || 'boarding-markers-clear', commandId)).catch(error => {
          sendAck({ type: 'mission_scene_clear_ack', commandId, sceneId, missionId, status: 'error', error: error?.message || String(error) });
        });
        return { ok: true, status: 'pending', sideEffect: true };
      }
      if (type === 'mission_scene_object_remove') {
        const sceneId = String(command?.sceneId || '').trim();
        if (!sceneId) return { ok: false, status: 'blocked', error: 'mission_scene_id_required', sideEffect: false };
        debugLog(`MISSION_EFFECT_DISPATCH type=${type} commandId=${commandId} scene=${sceneId}`);
        markSceneObjectDesiredState(command, false);
        enqueueSceneObjectOperation(command, () => removeSceneObjectsBySelector(command));
        return { ok: true, status: 'pending', sideEffect: true };
      }
      if (type === 'mission_scene_object_spawn') {
        const sceneId = String(command?.sceneId || '').trim();
        if (!sceneId) return { ok: false, status: 'blocked', error: 'mission_scene_id_required', sideEffect: false };
        debugLog(`MISSION_EFFECT_DISPATCH type=${type} commandId=${commandId} scene=${sceneId}`);
        markSceneObjectDesiredState(command, true);
        enqueueSceneObjectOperation(command, () => spawnSceneObjectsAppend(command));
        return { ok: true, status: 'pending', sideEffect: true };
      }
      if (type === 'mission_smoke_spawn') {
        debugLog(`MISSION_EFFECT_DISPATCH type=${type} commandId=${commandId} mission=${missionId}`);
        spawnMissionSmoke(command).catch(error => sendAck({ type: 'mission_smoke_spawn_ack', commandId, missionId, status: 'error', error: error?.message || String(error) }));
        return { ok: true, status: 'pending', sideEffect: true };
      }
      if (type === 'mission_smoke_clear') {
        debugLog(`MISSION_EFFECT_DISPATCH type=${type} commandId=${commandId} mission=${missionId}`);
        clearMission(missionId, command?.reason || 'tracker-execution:smoke.clear', commandId)
          .catch(error => sendAck({ type: 'mission_smoke_clear_ack', commandId, missionId, status: 'error', error: error?.message || String(error) }));
        return { ok: true, status: 'pending', sideEffect: true };
      }
      // Brandwache v3: { request } für eine Stelle oder { restore: [...] } für das ganze Verzeichnis. targetCheck bleibt im Tracker.
      if (type === 'mission_fire_site') {
        debugLog(`MISSION_EFFECT_DISPATCH type=${type} commandId=${commandId} mission=${missionId}`);
        const restoring = Array.isArray(command.restore);
        (restoring ? fireSiteScene.restore(command.restore, { missionId }) : fireSiteScene.request(command.request, { missionId }))
          .then(result => sendAck({ type: 'mission_fire_site_ack', commandId, missionId, status: 'ok', targetCheck: restoring ? { sites: result } : result }))
          .catch(error => sendAck({ type: 'mission_fire_site_ack', commandId, missionId, status: 'error', error: error?.message || String(error) }));
        return { ok: true, status: 'pending', sideEffect: true };
      }
      return { ok: false, status: 'blocked', error: 'mission_effect_command_not_allowed', sideEffect: false };
    },
    async handleCommand(command) {
      const type = String(command?.type || command?.command || '').trim();
      if (await handleAuthorityCommand(type, command)) return true;
      if (type === 'mission_lifecycle') logMissionProtocolReceived(type, command);
      const groupSceneDebugCommand = isGroupSceneDebugCommand(command);
      if (authorityReleasePending && !groupSceneDebugCommand && (/^mission_(scene|smoke)_/i.test(type) || type === 'mission_lifecycle')) {
        sendAuthorityResult(type, command, { ok: false, status: 'conflict', error: 'mission_authority_release_pending', activeRun: missionAuthority?.getActiveRun?.() || null });
        return true;
      }
      const authorityValidation = groupSceneDebugCommand || !/^mission_/i.test(type)
        ? { ok: true, debugScene: groupSceneDebugCommand }
        : await missionAuthority?.validate?.(command);
      if (authorityValidation?.legacyImplicit === true) {
        debugLog([
          'MISSION_PROTOCOL_LEGACY_ACQUIRE',
          `type=${missionProtocolToken(type)}`,
          `mission=${command?.missionId ? 'set' : 'none'}`,
          `run=${authorityValidation?.activeRun?.runId ? 'set' : 'none'}`,
          `owner=${command?.clientId ? 'identified' : 'legacy'}`,
          'bundle=0',
          'execution=0',
          'replay=0'
        ].join(' '));
      }
      if (authorityValidation && !authorityValidation.ok) {
        sendAuthorityResult(type, command, authorityValidation);
        return true;
      }
      if (!groupSceneDebugCommand && (/^mission_(scene|smoke)_/i.test(type) || type === 'mission_lifecycle')) await rememberMissionCommand(command);
      if (type === 'mission_lifecycle') {
        const lifecycleTerminal = /^(ended|closed|reset|cleared)$/i.test(String(command?.state || ''));
        if (lifecycleTerminal || /^closing$/i.test(String(command?.state || ''))) {
          cancelAllDeboardingContinuations(command?.reason || `mission-${command?.state || 'ended'}`);
          cancelAllGroundVisitReleases(command?.reason || `mission-${command?.state || 'ended'}`);
        }
        const legacyRelease = lifecycleTerminal && authorityValidation?.legacy === true
          ? await missionAuthority?.releaseLegacy?.(command)
          : null;
        sendAck({
          type: 'mission_lifecycle_ack',
          commandId: command?.commandId || null,
          missionId: command?.missionId || '',
          status: 'ok',
          state: command?.state || '',
          phase: command?.missionPhase || '',
          reason: command?.reason || 'mission-lifecycle',
          authorityReleased: legacyRelease?.ok === true,
          releasedRun: legacyRelease?.releasedRun || null
        });
        return true;
      }
      if (type === 'mission_smoke_spawn') {
        debugLog(`COMMAND mission_smoke_spawn mission=${command?.missionId || 'active'} title="${command?.objectTitle || command?.title || MISSION_SMOKE_DEFAULT_TITLE}" sites=${Array.isArray(command?.sites) ? command.sites.length : 0} fireSites=${Array.isArray(command?.fireSites) ? command.fireSites.length : 0}`);
        spawnMissionSmoke(command).catch(err => {
          trackerWarn(`⚠️  Smoke spawn failed: ${err?.message || err}`);
          sendAck({ type: 'mission_smoke_spawn_ack', commandId: command?.commandId || null, missionId: command?.missionId || 'active', status: 'error', error: err?.message || String(err) });
        });
        return true;
      }
      if (type === 'mission_smoke_clear') {
        debugLog(`COMMAND mission_smoke_clear mission=${command?.missionId || 'active'}`);
        clearMission(command?.missionId || 'active', 'command', command?.commandId || null).catch(err => {
          sendAck({ type: 'mission_smoke_clear_ack', commandId: command?.commandId || null, missionId: command?.missionId || 'active', status: 'error', error: err?.message || String(err) });
        });
        return true;
      }
      if (type === 'mission_scene_spawn') {
        const sceneId = command?.sceneId || 'mission-scene';
        debugLog(`COMMAND mission_scene_spawn scene=${sceneId} items=${Array.isArray(command?.items) ? command.items.length : 0}`);
        enqueueSceneOperation(sceneId, () => spawnMissionScene(command)).catch(err => {
          trackerWarn(`⚠️  Scene spawn failed: ${err?.message || err}`);
          sendAck({ type: 'mission_scene_spawn_ack', commandId: command?.commandId || null, sceneId: command?.sceneId || 'mission-scene', missionId: command?.missionId || '', status: 'error', error: err?.message || String(err) });
        });
        return true;
      }
      if (type === 'mission_scene_object_remove') {
        const sceneId = command?.sceneId || 'mission-scene';
        debugLog(`COMMAND mission_scene_object_remove scene=${sceneId} kinds=${Array.isArray(command?.kinds) ? command.kinds.join(',') : (command?.kind || '')}`);
        markSceneObjectDesiredState(command, false);
        enqueueSceneObjectOperation(command, () => removeSceneObjectsBySelector(command));
        return true;
      }
      if (type === 'mission_scene_object_spawn') {
        const sceneId = command?.sceneId || 'mission-scene';
        debugLog(`COMMAND mission_scene_object_spawn scene=${sceneId} items=${Array.isArray(command?.items) ? command.items.length : 0}`);
        markSceneObjectDesiredState(command, true);
        enqueueSceneObjectOperation(command, () => spawnSceneObjectsAppend(command));
        return true;
      }
      if (type === 'mission_scene_manual_pax') {
        const sceneId = command?.sceneId || 'mission-scene';
        debugLog(`COMMAND mission_scene_manual_pax scene=${sceneId} action=${command?.action || command?.mode || 'unload'} door=${command?.openDoor === false || command?.door === false ? 0 : 1} doorProfile=${command?.doorProfile || command?.aircraftDoorProfile || ''}`);
        enqueueSceneOperation(sceneId, () => animateMissionSceneManualPax(command)).catch(err => {
          trackerWarn(`⚠️  Scene manual pax failed: ${err?.message || err}`);
          sendAck({ type: 'mission_scene_manual_pax_ack', commandId: command?.commandId || null, sceneId: command?.sceneId || 'mission-scene', missionId: command?.missionId || '', status: 'error', action: command?.action || command?.mode || 'unload', error: err?.message || String(err) });
        });
        return true;
      }
      if (type === 'mission_scene_boarding') {
        const pathCount = Array.isArray(command?.path) ? command.path.length : (Array.isArray(command?.boardingPath) ? command.boardingPath.length : (Array.isArray(command?.waypoints) ? command.waypoints.length : 0));
        const sceneId = command?.sceneId || 'mission-scene';
        debugLog(`COMMAND mission_scene_boarding scene=${sceneId} profile=${command?.profile || command?.pathProfile || 'ga_right_cockpit_v1'} pathPoints=${pathCount} cargoPathIndex=${command?.cargoPathIndex ?? ''} door=${command?.openDoor === true || command?.door === true ? 1 : 0} doorProfile=${command?.doorProfile || command?.aircraftDoorProfile || ''} aircraftSlot=${command?.aircraftSlot || ''} aircraftName="${command?.aircraftName || ''}"`);
        enqueueSceneOperation(sceneId, () => animateMissionSceneBoarding(command)).catch(err => {
          trackerWarn(`⚠️  Scene boarding failed: ${err?.message || err}`);
          sendAck({ type: 'mission_scene_boarding_ack', commandId: command?.commandId || null, sceneId: command?.sceneId || 'mission-scene', missionId: command?.missionId || '', status: 'error', error: err?.message || String(err) });
        });
        return true;
      }
      if (type === 'mission_scene_deboarding_continue') {
        const sceneId = command?.sceneId || 'mission-scene';
        debugLog(`COMMAND mission_scene_deboarding_continue scene=${sceneId} deboardingCommandId=${command?.deboardingCommandId || ''}`);
        resolveDeboardingContinuation(command, 'continue');
        return true;
      }
      if (type === 'mission_scene_deboarding_cancel') {
        const sceneId = command?.sceneId || 'mission-scene';
        debugLog(`COMMAND mission_scene_deboarding_cancel scene=${sceneId} deboardingCommandId=${command?.deboardingCommandId || ''}`);
        resolveDeboardingContinuation(command, 'cancel');
        return true;
      }
      if (type === 'mission_scene_deboarding') {
        const pathCount = Array.isArray(command?.path) ? command.path.length : (Array.isArray(command?.boardingPath) ? command.boardingPath.length : (Array.isArray(command?.waypoints) ? command.waypoints.length : 0));
        const sceneId = command?.sceneId || 'mission-scene';
        debugLog(`COMMAND mission_scene_deboarding scene=${sceneId} profile=${command?.profile || command?.pathProfile || 'ga_right_cockpit_v1'} pathPoints=${pathCount} boarderCount=${command?.boarderCount ?? ''} door=${command?.openDoor === true || command?.door === true ? 1 : 0} doorProfile=${command?.doorProfile || command?.aircraftDoorProfile || ''} aircraftSlot=${command?.aircraftSlot || ''} aircraftName="${command?.aircraftName || ''}"`);
        enqueueSceneOperation(sceneId, () => animateMissionSceneDeboarding(command)).catch(err => {
          trackerWarn(`⚠️  Scene deboarding failed: ${err?.message || err}`);
          sendAck({ type: 'mission_scene_deboarding_ack', commandId: command?.commandId || null, sceneId: command?.sceneId || 'mission-scene', missionId: command?.missionId || '', status: 'error', error: err?.message || String(err) });
        });
        return true;
      }
      if (type === 'mission_scene_ground_visit_release') {
        const sceneId = command?.sceneId || 'mission-scene-ground-visit';
        debugLog(`COMMAND mission_scene_ground_visit_release scene=${sceneId} visitCommandId=${command?.visitCommandId || ''}`);
        resolveGroundVisitRelease(command, 'release');
        return true;
      }
      if (type === 'mission_scene_ground_visit') {
        const sceneId = command?.sceneId || 'mission-scene-ground-visit';
        debugLog(`COMMAND mission_scene_ground_visit scene=${sceneId} visitors=${Array.isArray(command?.visitorPaths) ? command.visitorPaths.length : 0}`);
        // Nicht in die globale Boarding-/Deboarding-Queue einreihen: Die
        // Kontrolleure duerfen waehrend Farewell und Deboarding schon anlaufen.
        animateMissionSceneGroundVisit(command).catch(err => {
          trackerWarn(`⚠️  Ground visit failed: ${err?.message || err}`);
          sendAck({
            type: 'mission_scene_ground_visit_ack',
            commandId: command?.commandId || null,
            sceneId,
            missionId: command?.missionId || '',
            status: 'error',
            error: err?.message || String(err)
          });
        });
        return true;
      }
      if (type === 'mission_scene_clear') {
        const sceneId = command?.sceneId || 'mission-scene';
        debugLog(`COMMAND mission_scene_clear scene=${sceneId}`);
        cancelDeboardingContinuationsForScene(sceneId, command?.reason || 'command');
        cancelGroundVisitReleasesForScene(sceneId, command?.reason || 'command');
        enqueueSceneOperation(sceneId, () => clearScene(sceneId, command?.reason || 'command', command?.commandId || null)).catch(err => {
          sendAck({ type: 'mission_scene_clear_ack', commandId: command?.commandId || null, sceneId: command?.sceneId || 'mission-scene', missionId: command?.missionId || '', status: 'error', error: err?.message || String(err) });
        });
        return true;
      }
      if (type === 'mission_scene_clear_all') {
        const commandId = command?.commandId || null;
        const missionId = command?.missionId || '';
        const ids = [...scenes.keys()];
        debugLog(`COMMAND mission_scene_clear_all scenes=${ids.length}`);
        cancelAllDeboardingContinuations(command?.reason || 'command-all');
        cancelAllGroundVisitReleases(command?.reason || 'command-all');
        Promise.all(ids.map(id => enqueueSceneOperation(id, () => clearScene(id, command?.reason || 'command-all', commandId))))
          .then(async (results) => {
            const sceneCleared = results.reduce((sum, item) => sum + Number(item?.cleared || 0), 0);
            const tracked = await clearTrackedObjects(command?.reason || 'command-all');
            const cleared = sceneCleared + Number(tracked?.cleared || 0);
            const status = cleared > 0 || ids.length > 0 ? 'ok' : 'noop';
            sendAck({ type: 'mission_scene_clear_ack', commandId, sceneId: 'all', missionId, status, cleared, reason: command?.reason || 'command-all' });
          })
          .catch(err => {
            sendAck({ type: 'mission_scene_clear_ack', commandId, sceneId: 'all', missionId, status: 'error', error: err?.message || String(err) });
        });
        return true;
      }
      if (type === 'aircraft_var_set') {
        applyAircraftVarSetCommand(command).catch((err) => {
          sendAck({
            type: 'aircraft_var_set_ack',
            commandId: command?.commandId || null,
            status: 'error',
            name: command?.name || command?.varName || command?.simVar || '',
            units: command?.units || command?.unit || 'number',
            value: Number.isFinite(Number(command?.value)) ? Number(command.value) : null,
            reason: command?.reason || 'aircraft-var-set',
            error: err?.message || String(err)
          });
        });
        return true;
      }
      if (type === 'aircraft_input_event_set') {
        applyAircraftInputEventSetCommand(command).catch((err) => {
          sendAck({
            type: 'aircraft_input_event_set_ack',
            commandId: command?.commandId || null,
            status: 'error',
            names: Array.isArray(command?.names) ? command.names : [command?.name || command?.eventName || command?.inputEvent || ''].filter(Boolean),
            value: Number.isFinite(Number(command?.value)) ? Number(command.value) : null,
            reason: command?.reason || 'aircraft-input-event-set',
            error: err?.message || String(err)
          });
        });
        return true;
      }
      if (type === 'aircraft_payload_get') {
        const commandId = command?.commandId || null;
        const maxStations = clampPayloadStationCount(command?.maxStations ?? command?.stationCount ?? 12, 12);
        debugLog(`COMMAND aircraft_payload_get maxStations=${maxStations}`);
        const read = command?.preparePilotWeight === true ? preparePilotPayload : requestPayloadSnapshot;
        read(maxStations)
          .then((snapshot) => {
            sendAck({
              type: 'aircraft_payload_get_ack',
              commandId,
              status: 'ok',
              ...snapshot
            });
          })
          .catch((err) => {
            sendAck({
              type: 'aircraft_payload_get_ack',
              commandId,
              status: 'error',
              error: err?.message || String(err)
            });
          });
        return true;
      }
      if (type === 'aircraft_payload_set') {
        const commandId = command?.commandId || null;
        const stations = Array.isArray(command?.stations) ? command.stations : [];
        const maxStations = clampPayloadStationCount(command?.maxStations ?? 12, 12);
        const requestedAdapter = String(command?.payloadAdapter || command?.adapter || '').trim();
        const pa24State = command?.pa24State && typeof command.pa24State === 'object' ? command.pa24State : null;
        debugLog(`COMMAND aircraft_payload_set adapter=${requestedAdapter || 'auto'} stations=${stations.length} maxStations=${maxStations}`);
        requestPayloadSnapshot(maxStations)
          .then((before) => {
            if (requestedAdapter === PA24_PAYLOAD_ADAPTER || pa24State) {
              if (before?.payloadAdapter !== PA24_PAYLOAD_ADAPTER) {
                throw new Error(`pa24_adapter_aircraft_mismatch:${before?.aircraft?.title || 'unknown'}`);
              }
              return applyPa24PayloadState(pa24State, before?.pa24).then(result => ({ result, before }));
            }
            if (before?.payloadAdapter === PA24_PAYLOAD_ADAPTER) {
              throw new Error('pa24_adapter_state_required');
            }
            return applyPayloadStations(stations).then(result => ({ result, before }));
          })
          .then(({ result, before }) => sleep(before?.payloadAdapter === PA24_PAYLOAD_ADAPTER ? 350 : 0)
            .then(() => requestPayloadSnapshot(maxStations))
            .then(snapshot => ({ result, snapshot })))
          .then(({ result, snapshot }) => {
            sendAck({
              type: 'aircraft_payload_set_ack',
              commandId,
              status: 'ok',
              payloadAdapter: snapshot?.payloadAdapter || requestedAdapter || 'msfs_payload_stations',
              changedStations: Array.isArray(result?.stations) ? result.stations.length : 0,
              appliedStations: result?.stations || [],
              appliedPa24State: result?.state || null,
              ...snapshot
            });
          })
          .catch((err) => {
            sendAck({
              type: 'aircraft_payload_set_ack',
              commandId,
              status: 'error',
              error: err?.message || String(err)
            });
          });
        return true;
      }
      return false;
    },
    getTrackerMissionStatus() {
      const activeRun = missionAuthority?.getActiveRun?.() || null;
      return activeRun?.missionId ? enrichMissionStatusWithScenes(activeRun) : null;
    },
    getMissionAuthoritySnapshot() {
      return missionAuthority?.getPublicSnapshot?.() || null;
    },
    getPayloadAdapter() {
      return currentPayloadAdapter;
    },
    refreshPayloadSnapshot(maxStations = 12) {
      return requestPayloadSnapshot(maxStations);
    },
    clearAll(reason = 'shutdown') {
      return Promise.all([
        ...[...missions.keys()].map(id => clearMission(id, reason)),
        ...[...scenes.keys()].map(id => clearScene(id, reason)),
        clearTrackedObjects(reason)
      ]);
    }
  };
}

async function startTracker(syncId, pin, voiceCredentials = null) {
  debugLog(`START ${TRACKER_DISPLAY_NAME} dataDir=${TRACKER_DATA_DIR} debugFile=${TRACKER_DEBUG_FILE}`);
  if (TRACKER_APT_EXECUTION_BLOCK_REASON) {
    debugLog(`MISSION_EXECUTION_AUTHORITY_BLOCKED requested=1 reason=${TRACKER_APT_EXECUTION_BLOCK_REASON}`);
    trackerLog('APT-Tracker-Ausführung bleibt bis zum vollständigen App-Paritätsnachweis im Legacy-/Shadow-Modus.');
  }
  missionTestLog.start({
    trackerVersion: TRACKER_VERSION,
    trackerVersionCode: TRACKER_VERSION_CODE,
    runtimeChannel: TRACKER_RUNTIME_CHANNEL,
    executionRuntimeEnabled: TRACKER_APT_EXECUTION_ENABLED
  });
  debugLog(`MISSION_TEST_LOG_READY file=${APT_MISSION_TEST_FILE} automatic=1 scope=all schema=${MISSION_TEST_LOG_SCHEMA}`);
  trackerLog(`🧪 Automatischer Missionstestmodus aktiv: ${APT_MISSION_TEST_LOG_FILENAME}`);
  for (const event of TRACKER_STORAGE.events) debugLog(event);
  const trackerMissionShadow = createTrackerMissionShadow({
    log: debugLog,
    onObservation: state => missionTestLog.observe(state)
  });
  let broadcastMissionAuthorityUpdate = () => false;
  // Rueckfall-Schalter fuer das alte Inline-Format des Missionsstands:
  // Umgebungsvariable VFR_MULTITOOL_MISSION_CHECKPOINT_BLOBS=0 oder eine Datei
  // mission-checkpoint-inline.flag im Tracker-Datenordner.
  const missionCheckpointBlobs = process.env.VFR_MULTITOOL_MISSION_CHECKPOINT_BLOBS !== '0'
    && !fs.existsSync(path.join(TRACKER_DATA_DIR, 'mission-checkpoint-inline.flag'));
  debugLog(`MISSION_CHECKPOINT_FORMAT format=${missionCheckpointBlobs ? 'blob-refs' : 'inline'}`);
  const authorityOptions = {
    storageFile: MISSION_AUTHORITY_FILE,
    checkpointBlobs: missionCheckpointBlobs,
    executionAuthorityEnabled: TRACKER_APT_EXECUTION_ENABLED,
    poiExecutionEnabled: TRACKER_POI_EXECUTION_ENABLED,
    poiLifecycleRequired: true,
    followupRecapEnabled: !!voiceCredentials?.apiKey
  };
  const complianceSanctions = createComplianceSanctions({
    storageFile: path.join(TRACKER_DATA_DIR, 'compliance-sanctions-v1.json'),
    pilotId: String(syncId), pin: String(pin), log: debugLog
  });
  // Geplante Aufgaben des Pax (docs/Pax Tasks.md): Funk-Standby lebt im Hauptprozess; er wird weiter unten
  // gesetzt (Cockpit-Werkzeuge) und erst im Flug aufgerufen.
  let paxTaskRadio = null;
  const tunePaxRadio = payload => (paxTaskRadio ? paxTaskRadio(payload) : Promise.resolve({ ok: false, error: 'radio_unavailable' }));
  // Missions-Intercom v2 (Umbauplan §26): mit Gemini beantwortet der Missionspassagier freie Fragen im Antwortzug des
  // Freiflug-Passagiers. Ohne Schlüssel gibt es keine KI-Antworten.
  const missionIntercom = require('./tracker-mission-pax-turn.js').missionIntercomCore({
    provider: voiceCredentials?.provider, apiKey: voiceCredentials?.apiKey, directory: TRACKER_DATA_DIR, log: debugLog });
  const playFarewellVoice = request => {
    // Abschied: der Gespraechszustand dieses Laufs ist vorbei.
    missionPaxTurn?.reset('farewell', { missionId: request?.missionId, runId: request?.runId });
    return missionFarewellVoice.dispatch(request);
  };
  const missionProcess = TRACKER_APT_EXECUTION_ENABLED ? await createTrackerMissionProcess({
    authority: authorityOptions, enabled: true, pilotId: syncId, requireCockpitReady: true, independentStartReadiness: true,
    flightLogDirectory: TRACKER_FLIGHT_LOG_DIR,
    getAudioSettings: () => trackerAudioControl?.snapshot().settings || null,
    playBoardingVoice: request => missionBoardingVoice.dispatch(request),
    prepareBoardingVoice: request => missionBoardingVoice.prepare(request),
    playFarewellVoice,
    missionIntercom,
    prepareFarewellVoice: request => prepareFarewellAndRecap(request),
    playComplianceVoice: request => missionComplianceVoice.dispatch(request),
    recordAuthoritySanction: complianceSanctions.record,
    getSceneObjects: () => (missionSceneObjectsProvider ? missionSceneObjectsProvider() : []),
    getPaxRadioList: readPaxRadioList,
    tunePaxRadio,
    onAuthorityChanged: (reason, snapshot) => broadcastMissionAuthorityUpdate(
      `execution:${reason}`, {}, { ok: true, status: snapshot?.state?.phase || 'updated' }),
    log: debugLog
  }) : null;
  const missionAuthorityManager = missionProcess?.authorityManager
    || createMissionAuthorityManager({ ...authorityOptions, log: debugLog });
  trackerCrewAuthority = missionAuthorityManager || null;
  const followupCloud = createFollowupCloud({ authorityManager: missionAuthorityManager, pilotId: String(syncId), pin: String(pin), log: debugLog });
  const followupSyncTimer = setInterval(() => { void followupCloud.flush(); }, 5000);
  followupSyncTimer.unref?.();
  void followupCloud.flush();
  // Return offers: stay retrospective written after landing, with the voice key; App writes it on accept otherwise.
  const charterRecap = createCharterRecapWorker({ authorityManager: missionAuthorityManager, pilotId: String(syncId),
    provider: voiceCredentials?.provider, apiKey: voiceCredentials?.apiKey, log: debugLog });
  const charterRecapTimer = charterRecap.configured ? setInterval(() => { void charterRecap.tick(); }, 5000) : null;
  charterRecapTimer?.unref?.();
  // Touchdown near the target: prewarm the farewell (restored for the mission process) and start the
  // stay retrospective of a return offer, with the farewell text as optional continuity once generated.
  const prepareFarewellAndRecap = request => {
    const prepared = missionFarewellVoice.prepare(request);
    if (charterRecap.configured) void charterRecap.onTouchdown({
      getFarewellText: () => prepared?.effectId ? trackerVoiceService.get?.(prepared.effectId)?.text : ''
    }).catch(error => debugLog(`MISSION_FOLLOWUP_RECAP_TOUCHDOWN_ERROR ${error?.message || error}`));
    return prepared;
  };
  const sanctionSyncTimer = setInterval(() => { void complianceSanctions.flush(); }, 5000);
  sanctionSyncTimer.unref?.();
  void complianceSanctions.flush();
  const trackerFlightLogStore = missionProcess?.flightLog || createTrackerFlightLogStore({
    directory: TRACKER_FLIGHT_LOG_DIR,
    log: debugLog
  });
  debugLog(`FLIGHT_LOG_READY directory=${TRACKER_FLIGHT_LOG_DIR} format=jsonl summary=compact-v1`);
  try {
    trackerFreeFlight = createFreeFlightRuntime({
      landingLog: writeDebugLog,
      directory: TRACKER_FLIGHT_LOG_DIR,
      log: debugLog,
      isMissionActive: () => !!(missionAuthorityManager.getActiveRunView || missionAuthorityManager.getActiveRun)
        .call(missionAuthorityManager)
    });
    trackerFreeFlight.installProcessHandlers();
    const recoveredFreeFlight = trackerFreeFlight.start();
    debugLog(`FREE_FLIGHT_READY recovered=${recoveredFreeFlight?.status || 'none'} pending=${trackerFreeFlight.pending().length}`);
    const flightLogbookCloud = createFlightLogbookCloud({
      store: trackerFreeFlight.store,
      pilotId: String(syncId),
      pin: String(pin),
      onUploaded: file => { if (file.kind === 'free') trackerFreeFlight?.acknowledge(file.completionId || file.runId); },
      log: debugLog
    });
    // Mission logbook entries come from the mission authority outbox (finished/aborted runs).
    let logbookDrainBusy = false;
    const drainLogbookOutbox = async () => {
      if (logbookDrainBusy || typeof missionAuthorityManager.getLogbookOutbox !== 'function') return;
      logbookDrainBusy = true;
      try {
        const entries = await missionAuthorityManager.getLogbookOutbox() || [];
        for (const entry of entries) {
          const stored = trackerFreeFlight?.store?.putEntry?.(entry.id, entry.record, entry.status);
          if (stored) await missionAuthorityManager.acknowledgeLogbookOutbox(entry.id);
          debugLog(`MISSION_LOGBOOK_ENTRY run=${entry.id} status=${entry.status || ''} stored=${stored ? 1 : 0}`);
        }
      } catch (error) {
        debugLog(`MISSION_LOGBOOK_ENTRY_ERROR error=${error?.message || error}`);
      } finally { logbookDrainBusy = false; }
    };
    const flightLogbookTimer = setInterval(() => { void drainLogbookOutbox().then(() => flightLogbookCloud.flush()); }, 10000);
    flightLogbookTimer.unref?.();
  } catch (error) {
    trackerFreeFlight = null;
    debugLog(`FREE_FLIGHT_START_ERROR error=${error.message}`);
  }
  const trackerAudioControl = TRACKER_AUDIO_OUTPUT_ENABLED ? createAudioControl({
    storageFile: path.join(TRACKER_DATA_DIR, 'audio-settings-' + require('node:crypto').createHash('sha256').update(String(syncId)).digest('hex').slice(0, 24) + '.json'),
    cloud: createAudioCloud({ pilotId: String(syncId), pin: String(pin) }),
    log: debugLog
  }) : null;
  const trackerAudioAssets = TRACKER_AUDIO_OUTPUT_ENABLED ? createAudioAssetCache({
    directory: path.join(TRACKER_DATA_DIR, 'audio-assets'), version: TRACKER_VERSION
  }) : null;
  if (trackerAudioControl) trackerAudioControl.restore().catch(error => debugLog('AUDIO_RESTORE_FAILED ' + error.message));
  const trackerVoiceService = createTrackerVoiceService({
    isMissionPlaybackAllowed: createMissionVoiceScopeGuard(missionAuthorityManager),
    // Passengers speak the language the mission was written in (Web: currentMissionData.outputLanguage).
    missionLanguage: createMissionVoiceLanguage(missionAuthorityManager),
    audioControl: trackerAudioControl,
    provider: voiceCredentials?.provider,
    apiKey: voiceCredentials?.apiKey,
    geminiPlan: voiceCredentials?.geminiPlan,
    // Testschalter: Erkennung fest auf Flash-Lite (VFR_MULTITOOL_PAX_STT_MODEL=lite), siehe tracker-gemini-model-router.js.
    sttPin: process.env.VFR_MULTITOOL_PAX_STT_MODEL,
    storageFile: TRACKER_VOICE_CACHE_FILE,
    // Missionsansagen sprechen gestreamt (Umbauplan §26.13).
    streamSpeech: require('./tracker-companion-speech-stream.js').streamSpeech,
    // Sofortansagen des Fluglehrers warten, solange der Pilot funkt oder die Intercom-Taste hält.
    pilotTalking: () => trackerCompanion?.activity?.pilotTalking?.() === true,
    log: debugLog
  });
  const trackerVoiceState = trackerVoiceService.publicState();
  if (trackerVoiceState.provider === 'gemini') debugLog(`VOICE_GEMINI_PLAN plan=${trackerVoiceService.geminiPlan()} source=start`);
  if (trackerVoiceState.provider === 'gemini' && trackerVoiceService.sttPin()) debugLog(`VOICE_STT_PIN model=${trackerVoiceService.sttPin()} source=env`);
  trackerLog(trackerVoiceState.configured
    ? `🔊 Zentrale Voice-Ausgabe bereit (${trackerVoiceState.provider}).`
    : '🔇 Zentrale Voice-Ausgabe nicht konfiguriert; Browser-Fallback bleibt aktiv.');
  let trackerCockpitControl = null;
  const submitPaxCommand = (request, clientId) => (TRACKER_APT_EXECUTION_ENABLED && typeof trackerCockpitControl?.submitTrustedIntent === 'function'
    ? trackerCockpitControl.submitTrustedIntent({ ...request, deferEffects: true }, { clientId, role: 'web', appVersion: 'desktop', capabilities: ['mission.intent.v1'] })
    : Promise.resolve({ ok: false, error: 'mission_execution_authority_not_enabled' }));
  missionPaxTurn = missionIntercom === 'v2' ? require('./tracker-mission-pax-turn.js').createMissionPaxTurn({
    authorityManager: missionAuthorityManager,
    radioList: () => readPaxRadioList(),
    radioCatalog: () => trackerRadioService?.airportCatalog?.() || [],
    createSurroundings: options => require('./tracker-surroundings.js').createSurroundings({ ...options, log: debugLog }),
    placeKnowledge: require('./tracker-place-knowledge').createPlaceKnowledge({ fetchRemote: globalThis.fetch, log: debugLog }),
    fetchRemote: globalThis.fetch,
    // Handeln (Umbauplan §26.17): Standby erst nach seinem Ja, Aufgaben in die Engine des Missionsprozesses.
    tuneRadio: tunePaxRadio,
    applyTask: info => missionExecutionRuntime?.paxTaskApply?.(info),
    // Trainingsbefehle des Fluglehrers nehmen denselben Weg wie der Knopf im Banner.
    submitTraining: request => submitPaxCommand(request, 'mission-instructor'),
    // Meldungen des Piloten an den Einsatzbeobachter der freien SAR-Suche: derselbe Weg wie die Suchknöpfe.
    submitSar: request => submitPaxCommand(request, 'mission-observer'),
    log: debugLog
  }) : null;
  const missionBoardingVoice = createTrackerMissionBoardingVoice({
    ...(missionPaxTurn ? { paxTurn: missionPaxTurn } : {}),
    authorityManager: missionAuthorityManager,
    voiceService: trackerVoiceService,
    getAudioSettings: () => trackerAudioControl?.snapshot().settings || null,
    getAudioPlaybackCandidates: (request = {}) => trackerAudioControl ? (trackerAudioControl.snapshot().settings.enabled && (trackerAudioControl.snapshot().settings.paxEnabled || (request.effects && trackerAudioControl.snapshot().settings.effectsEnabled)) ? 1 : 0) : Math.max(trackerCockpitControl?.publicState?.().audioPlaybackCandidates || 0,
      trackerVoiceService.publicState().audioPlaybackCandidates || 0),
    log: debugLog
  });
  const missionFarewellVoice = createTrackerMissionFarewellVoice({
    authorityManager: missionAuthorityManager,
    voiceService: trackerVoiceService,
    onSpoken: spoken => {
      const stored = trackerFreeFlight?.store?.putNote?.(spoken.runId, { farewellText: spoken.text, farewellSpeaker: spoken.speaker, farewellRole: spoken.role });
      debugLog(`MISSION_FAREWELL_NOTE run=${spoken.runId} chars=${spoken.text.length} stored=${stored ? 1 : 0} playback=${spoken.playback}`);
    },
    getAudioSettings: () => trackerAudioControl?.snapshot().settings || null,
    getAudioPlaybackCandidates: () => trackerAudioControl ? (trackerAudioControl.snapshot().settings.enabled && trackerAudioControl.snapshot().settings.paxEnabled ? 1 : 0) : Math.max(trackerCockpitControl?.publicState?.().audioPlaybackCandidates || 0,
      trackerVoiceService.publicState().audioPlaybackCandidates || 0),
    log: debugLog
  });
  const missionComplianceVoice = createTrackerMissionComplianceVoice({
    authorityManager: missionAuthorityManager,
    voiceService: trackerVoiceService,
    getAudioSettings: () => trackerAudioControl?.snapshot().settings || null,
    getAudioPlaybackCandidates: () => trackerAudioControl ? (trackerAudioControl.snapshot().settings.enabled && trackerAudioControl.snapshot().settings.paxEnabled ? 1 : 0) : Math.max(trackerCockpitControl?.publicState?.().audioPlaybackCandidates || 0,
      trackerVoiceService.publicState().audioPlaybackCandidates || 0),
    log: debugLog
  });
  const missionExecutionRuntime = missionProcess?.runtime || createTrackerMissionExecutionRuntime({
    getPilotId: () => syncId,
    syncInitialPayload: true,
    requireCockpitReady: true, independentStartReadiness: true,
    surroundings: require('./tracker-surroundings.js').createSurroundings({ log: debugLog }),
    getSceneObjects: () => (missionSceneObjectsProvider ? missionSceneObjectsProvider() : []),
    getPaxRadioList: readPaxRadioList,
    paxNotesDirectory: path.join(TRACKER_DATA_DIR, 'pax-notes'),
    paxTasksDirectory: path.join(TRACKER_DATA_DIR, 'pax-notes'),
    tunePaxRadio,
    getAudioSettings: () => trackerAudioControl?.snapshot().settings || null,
    authorityManager: missionAuthorityManager,
    enabled: TRACKER_APT_EXECUTION_ENABLED,
    playBoardingVoice: missionBoardingVoice.dispatch,
    prepareBoardingVoice: missionBoardingVoice.prepare,
    playFarewellVoice,
    missionIntercom,
    prepareFarewellVoice: request => prepareFarewellAndRecap(request),
    playComplianceVoice: missionComplianceVoice.dispatch,
    recordAuthoritySanction: complianceSanctions.record,
    flightLog: trackerFlightLogStore,
    onAuthorityChanged: (reason, snapshot) => broadcastMissionAuthorityUpdate(
      `execution:${reason}`,
      {},
      {
        ok: true,
        status: snapshot?.state?.phase || (missionAuthorityManager.getActiveRun() ? 'updated' : 'finalized')
      }
    ),
    log: debugLog
  });
  debugLog(`MISSION_EXECUTION_RUNTIME channel=${TRACKER_RUNTIME_CHANNEL} enabled=${missionExecutionRuntime.enabled ? 1 : 0} default=web`);
  if (TRACKER_POI_EXECUTION_ENABLED) {
    const flushPoi = async () => {
      try { await (missionProcess ? missionProcess.close() : missionExecutionRuntime.flush()); }
      catch (error) { debugLog(`MISSION_POI_SHUTDOWN_FLUSH_ERROR error=${error.message}`); }
    };
    trackerShutdownFlush = flushPoi;
  }
  const recoveredMissionRun = missionAuthorityManager.getActiveRun({ includeBundle: true });
  if (recoveredMissionRun?.resumeBundle) {
    trackerMissionShadow.observe({
      missionId: recoveredMissionRun.missionId,
      runId: recoveredMissionRun.runId,
      authorityRevision: recoveredMissionRun.revision,
      resumeBundle: recoveredMissionRun.resumeBundle,
      source: 'tracker-recovery'
    });
  }
  let _cloudMissionCandidate = null;
  let cloudMissionReconciler = null;
  let _cloudMissionControl = null;
  let _cloudMissionActivationInProgress = false;
  const cloudAuthoritySnapshot = () => ({
    ...missionAuthorityManager.getPublicSnapshot(),
    cloudMissionControl: _cloudMissionControl,
    cloudMissionSync: { status: _cloudMissionLastStatus, cloudMissionId: _cloudMissionControl?.missionId || _cloudMissionCandidate?.missionId || null },
    pendingCloudMission: _cloudMissionControl ? null : pendingCloudMission(_cloudMissionCandidate, missionAuthorityManager.getActiveRun())
  });
  let _cloudMissionSyncInProgress = false;
  const CLOUD_MISSION_RETRY_UNSETTLED_MS = 2000; // every 2.5 s poll tick
  const CLOUD_MISSION_RETRY_ERROR_MS = 10000;
  let _cloudMissionRetryGapMs = 0;
  let _cloudMissionLastAttemptAt = 0;
  let _cloudMissionLastSuccessAt = 0;
  let _cloudMissionErrorLog = { code: '', at: 0, repeats: 0 };
  let _cloudMissionLastStatus = TRACKER_APT_EXECUTION_ENABLED ? 'pending' : 'disabled';
  const refreshCloudMissionCandidate = async (reason = 'interval') => {
    if (!TRACKER_APT_EXECUTION_ENABLED) return null;
    if (_cloudMissionSyncInProgress) return _cloudMissionCandidate;
    _cloudMissionSyncInProgress = true;
    _cloudMissionLastAttemptAt = Date.now();
    _cloudMissionRetryGapMs = 0;
    try {
      const result = await fetchTrackerCloudMission(syncId, pin, { poiExecutionEnabled: TRACKER_POI_EXECUTION_ENABLED });
      if (!result.ok) {
        _cloudMissionRetryGapMs = CLOUD_MISSION_RETRY_ERROR_MS;
        _cloudMissionLastStatus = result.status || result.code || 'error';
        // Feldtest 10.12.2026: derselbe Fehler 583x in 95 min. Gleicher Code nur alle 10 min mit Wiederholungszahl.
        const errorCode = `${result.code || 'unknown'}|${result.message || 'unknown'}`;
        const errorNow = Date.now();
        if (errorCode !== _cloudMissionErrorLog.code || errorNow - _cloudMissionErrorLog.at >= 600000) {
          debugLog(`MISSION_CLOUD_SYNC_ERROR reason=${reason} code=${result.code || 'unknown'} error=${result.message || 'unknown'}${_cloudMissionErrorLog.code === errorCode && _cloudMissionErrorLog.repeats ? ` repeats=${_cloudMissionErrorLog.repeats}` : ''}`);
          _cloudMissionErrorLog = { code: errorCode, at: errorNow, repeats: 0 };
        } else _cloudMissionErrorLog.repeats += 1;
        return _cloudMissionCandidate;
      }
      if (result.missionControl) {
        const applied = cloudMissionReconciler.applied();
        if (applied?.epoch === result.missionControl.epoch && applied.revision > result.missionControl.revision) {
          _cloudMissionRetryGapMs = CLOUD_MISSION_RETRY_UNSETTLED_MS;
          _cloudMissionLastStatus = 'control-stale';
          return _cloudMissionCandidate;
        }
        _cloudMissionControl = result.missionControl;
        const reconciled = await cloudMissionReconciler.reconcile(result);
        if (!reconciled.ok && reconciled.status !== 'unversioned') _cloudMissionRetryGapMs = CLOUD_MISSION_RETRY_UNSETTLED_MS;
        if (!reconciled.ok && reconciled.status !== 'pending') {
          _cloudMissionLastStatus = 'control-' + reconciled.status;
          debugLog(`MISSION_CLOUD_CONTROL_WAIT revision=${result.missionControl.revision} status=${reconciled.status} error=${reconciled.error || 'none'}`);
          return _cloudMissionCandidate;
        }
        if (reconciled.ok && reconciled.status !== 'unchanged') broadcastMissionAuthorityUpdate('cloud-mission-reconciled');
        // A consumed activation must not return as a startable old candidate after abort/completion.
        if (reconciled.ok) result.candidate = null;
      }
      if (!result.missionControl && result.candidate?.bundle?.execution) {
        const reconciled = await cloudMissionReconciler.reconcileLegacy(result);
        if (!reconciled.ok && reconciled.status !== 'unversioned') _cloudMissionRetryGapMs = CLOUD_MISSION_RETRY_UNSETTLED_MS;
        if (!reconciled.ok) {
          _cloudMissionLastStatus = 'control-' + reconciled.status;
          debugLog(`MISSION_CLOUD_CONTROL_WAIT status=${reconciled.status} error=${reconciled.error || 'none'}`);
          return _cloudMissionCandidate;
        }
        result.candidate = null;
        if (reconciled.status !== 'unchanged') broadcastMissionAuthorityUpdate('cloud-mission-reconciled');
      }
      if (result.navigation) {
        const adopted = cockpitTools.adoptCloud(result.navigation);
        if (adopted.changed) broadcastNavigation();
        if (!adopted.ok && adopted.error !== 'mission_authority_conflict') debugLog(`FREEFLIGHT_CLOUD_ERROR error=${adopted.error}`);
      }
      const completedRun = missionAuthorityManager.getPublicSnapshot().lastRun;
      if (!result.missionControl && result.candidate
          && ['completed', 'aborted', 'ended'].includes(completedRun?.state)
          && completedRun.missionId === result.candidate.missionId
          && Number(completedRun.acquiredAt || completedRun.updatedAt || 0) >= Number(result.candidate.updatedAt || 0)) {
        result.candidate = null;
        result.status = 'consumed';
      }
      _cloudMissionLastStatus = result.status || 'empty';
      const previousKey = `${_cloudMissionCandidate?.missionId || ''}:${_cloudMissionCandidate?.updatedAt || 0}`;
      _cloudMissionCandidate = result.candidate || null;
      if (_cloudMissionCandidate?.missionId === missionAuthorityManager.getActiveRun()?.missionId) {
        _cloudMissionCandidate = null;
      }
      _cloudMissionLastSuccessAt = Date.now(); _cloudMissionErrorLog = { code: "", at: 0, repeats: 0 };
      const nextKey = `${_cloudMissionCandidate?.missionId || ''}:${_cloudMissionCandidate?.updatedAt || 0}`;
      if (previousKey !== nextKey || reason !== 'interval') {
        debugLog(`MISSION_CLOUD_SYNC reason=${reason} status=${_cloudMissionLastStatus} mission=${_cloudMissionCandidate?.missionId || 'none'} updatedAt=${_cloudMissionCandidate?.updatedAt || 0}`);
      }
      if (previousKey !== nextKey) broadcastMissionAuthorityUpdate('cloud-mission-detected');
      return _cloudMissionCandidate;
    } catch (error) {
      _cloudMissionRetryGapMs = CLOUD_MISSION_RETRY_ERROR_MS;
      _cloudMissionLastStatus = 'exception';
      debugLog(`MISSION_CLOUD_SYNC_ERROR reason=${reason} code=exception error=${error?.message || error}`);
      return _cloudMissionCandidate;
    } finally {
      _cloudMissionSyncInProgress = false;
    }
  };
  // The app knocks over the relay after it saved, cleared or replaced the cloud
  // mission; the tracker then reads the cloud at once instead of polling every
  // 2.5 s. Knocks arriving together share one read.
  let _cloudMissionKnockTimer = null;
  const requestCloudMissionRefresh = (reason) => {
    if (!TRACKER_APT_EXECUTION_ENABLED || _cloudMissionKnockTimer) return;
    const run = () => {
      if (_cloudMissionSyncInProgress) { _cloudMissionKnockTimer = setTimeout(run, 500); return; }
      _cloudMissionKnockTimer = null;
      refreshCloudMissionCandidate(reason);
    };
    // At most one knock-triggered read every 2 s, even when knocks pile up.
    _cloudMissionKnockTimer = setTimeout(run, Math.max(250, 2000 - (Date.now() - _cloudMissionLastAttemptAt)));
  };
  // Safety net when a knock is lost: every 30 s while a relay is connected,
  // every 5 s without relay (no knock can arrive then).
  // A reconcile that is not settled yet (sim cleanup, load or cloud change
  // pending) retries at the old 2.5 s pace; read errors after 10 s.
  const CLOUD_MISSION_POLL_RELAY_MS = 30000;
  const CLOUD_MISSION_POLL_NO_RELAY_MS = 5000;
  const cloudMissionPollDue = (now = Date.now()) => {
    const relayOpen = [..._relayStates.values()].some(state => state.socket?.readyState === 1);
    const gap = relayOpen ? CLOUD_MISSION_POLL_RELAY_MS : CLOUD_MISSION_POLL_NO_RELAY_MS;
    return now - _cloudMissionLastAttemptAt >= (_cloudMissionRetryGapMs ? Math.min(gap, _cloudMissionRetryGapMs) : gap);
  };
  let cleanupLegacyCloudRun = null;
  let clearClosedMissionScenes = null;
  let _cloudMissionReplacementCleanupInProgress = false;
  // Outside a loaded flight (MSFS menu/world map or no simulator at all) every
  // spawned object is already gone, and the next mission start writes its own
  // payload from the retained baseline of the released run. A paused flight
  // with a live cockpit camera or stale telemetry still waits for cleanup.
  const simulatorOutsideFlight = () => {
    const state = missionExecutionRuntime.publicState();
    if (!state.simulatorAttached) return true;
    const readiness = state.startReadiness;
    if (!readiness || readiness.worldReady || readiness.reason === 'telemetry_stale') return false;
    const camera = readiness.cameraState;
    return !Number.isInteger(camera) || camera < 2 || camera > 8;
  };
  const abortCloudReplacementRun = async (request, previousRun) => {
    if (_cloudMissionReplacementCleanupInProgress) return { ok: false, status: 'pending', error: 'cloud_mission_activation_pending', sideEffect: false };
    const readiness = missionExecutionRuntime.publicState().startReadiness;
    if (simulatorOutsideFlight()) {
      const voiceIds = (missionAuthorityManager.getActiveRun({ includeEffects: true })?.effects || [])
        .filter(effect => /^voice\./.test(effect.type || '')).map(effect => effect.effectId || effect.commandId).filter(Boolean);
      const released = await missionAuthorityManager.release({ missionId: previousRun.missionId, runId: previousRun.runId,
        clientId: previousRun.ownerClientId, commandId: `${request.commandId}:offline-release`,
        reason: request.payload?.reason || 'cloud-mission-replacement-offline' });
      debugLog(`MISSION_CLOUD_REPLACE_OFFLINE mission=${previousRun.missionId} run=${previousRun.runId} status=${released?.ok ? 'released' : (released?.error || 'error')}`);
      if (released?.ok) for (const id of voiceIds) { try { trackerVoiceService.cancel?.(id, 'cloud-mission-replacement'); } catch (_) {} }
      return released;
    }
    if (readiness && !readiness.worldReady) return { ok: false, status: 'pending', error: 'mission_simulator_not_ready', sideEffect: false };
    _cloudMissionReplacementCleanupInProgress = true;
    try {
    const oldEffects = missionAuthorityManager.getActiveRun({ includeEffects: true });
    if (oldEffects?.runId !== previousRun.runId) return { ok: false, status: 'conflict', error: 'mission_run_conflict' };
    const voiceEffectIds = (oldEffects.effects || []).filter(effect => /^voice\./.test(effect.type || '')).map(effect => effect.effectId || effect.commandId).filter(Boolean);
    let aborted;
      if (previousRun.executionAuthority === 'tracker') {
        aborted = await missionExecutionRuntime.executeIntent({
          ...request, commandId: request.commandId, intent: 'abort_mission',
          missionId: previousRun.missionId, runId: previousRun.runId, expectedRevision: previousRun.revision,
          payload: { reason: request.payload?.reason || 'cloud-mission-replacement' }
        });
      } else {
        if (!cleanupLegacyCloudRun) return { ok: false, status: 'blocked', error: 'mission_simulator_not_connected', sideEffect: false };
        const cleanup = await cleanupLegacyCloudRun({
          missionId: previousRun.missionId, runId: previousRun.runId,
          reason: request.payload?.reason || 'cloud-mission-replacement', allowLegacyCloudReplacement: true
        });
        if (!cleanup.ok) return cleanup;
        const current = missionAuthorityManager.getActiveRun();
        if (!current || current.runId !== previousRun.runId || current.revision !== previousRun.revision) {
          return { ok: false, status: 'conflict', error: 'mission_revision_conflict', sideEffect: cleanup.sideEffect === true };
        }
        aborted = await missionAuthorityManager.release({ missionId: previousRun.missionId, runId: previousRun.runId,
          clientId: previousRun.ownerClientId, commandId: `${request.commandId}:replace-release`,
          reason: request.payload?.reason || 'cloud-mission-replacement' });
      }
    if (aborted?.ok) for (const id of voiceEffectIds) { try { trackerVoiceService.cancel?.(id, 'cloud-mission-replacement'); } catch (_) {} }
    return aborted;
    } finally { _cloudMissionReplacementCleanupInProgress = false; }
  };
  const activateCloudMissionInternal = async (request = {}, options = {}) => {
    if (!TRACKER_APT_EXECUTION_ENABLED || !missionExecutionRuntime.enabled) {
      return { ok: false, status: 'blocked', error: 'mission_execution_authority_not_enabled', sideEffect: false };
    }
    if (!options.candidate && !missionExecutionRuntime.publicState().simulatorAttached) {
      return { ok: false, status: 'blocked', error: 'mission_simulator_not_connected', sideEffect: false };
    }
    // Re-read the cloud before releasing anything. A stale UI must never load
    // a candidate that has since been replaced or removed from the cloud.
    if (!options.candidate) await refreshCloudMissionCandidate('activation');
    if (!options.candidate && (_cloudMissionLastSuccessAt < _cloudMissionLastAttemptAt || _cloudMissionLastStatus !== 'ready')) {
      return { ok: false, status: 'blocked', error: 'sync_unavailable', sideEffect: false };
    }
    const candidate = options.candidate || _cloudMissionCandidate;
    const previousRun = missionAuthorityManager.getActiveRun();
    const validationError = validateCloudMissionActivation(candidate, request, previousRun);
    if (validationError) return { ok: false, status: 'conflict', error: validationError, sideEffect: false };
    if (previousRun) {
      const aborted = await abortCloudReplacementRun({ ...request, commandId: `${request.commandId}:replace-abort` }, previousRun);
      if (!aborted?.ok) return aborted;
      trackerMissionShadow.clear();
    }
    const ownerClientId = `tracker-cloud:${String(request.controllerSession?.clientId || 'efb').slice(0, 180)}`;
    const acquired = await missionAuthorityManager.acquire({
      missionId: candidate.missionId,
      clientId: ownerClientId,
      commandId: `${request.commandId}:acquire`,
      reason: 'efb-cloud-mission-activation',
      state: 'active',
      missionPhase: 'planned',
      stateHash: candidate.bundle.execution.stateHash,
      resumeBundle: candidate.bundle
    });
    if (!acquired.ok) return { ...acquired, sideEffect: false };
    let active = missionAuthorityManager.getActiveRun();
    const prepared = await missionAuthorityManager.prepareExecutionAuthority({
      missionId: active.missionId,
      runId: active.runId,
      clientId: ownerClientId,
      commandId: `${request.commandId}:handoff-prepare`,
      reason: 'efb-cloud-mission-activation',
      expectedRevision: active.revision,
      expectedStateHash: active.stateHash,
      expectedExecutionStateHash: active.executionStateHash
    });
    if (!prepared.ok) {
      await missionAuthorityManager.release({
        missionId: active.missionId,
        runId: active.runId,
        clientId: ownerClientId,
        commandId: `${request.commandId}:rollback-release`,
        reason: prepared.error || 'cloud-handoff-prepare-failed'
      });
      return { ...prepared, sideEffect: false };
    }
    active = missionAuthorityManager.getActiveRun();
    const committed = await missionAuthorityManager.commitExecutionAuthority({
      missionId: active.missionId,
      runId: active.runId,
      clientId: ownerClientId,
      commandId: `${request.commandId}:handoff-commit`,
      reason: 'efb-cloud-mission-activation',
      expectedRevision: active.revision,
      handoffId: prepared.handoff?.handoffId,
      expectedExecutionStateHash: prepared.handoff?.executionStateHash
    });
    if (!committed.ok) {
      await missionAuthorityManager.release({
        missionId: active.missionId,
        runId: active.runId,
        clientId: ownerClientId,
        commandId: `${request.commandId}:commit-release`,
        reason: committed.error || 'cloud-handoff-commit-failed'
      });
      return { ...committed, sideEffect: false };
    }
    active = missionAuthorityManager.getActiveRun({ includeBundle: true });
    trackerMissionShadow.observe({
      missionId: active.missionId,
      runId: active.runId,
      authorityRevision: active.revision,
      resumeBundle: active.resumeBundle,
      source: 'tracker-cloud-activation'
    });
    // Loading only commits the planned run. Scene, voice and boarding effects
    // require the separate user-authored prepare_mission intent.
    _cloudMissionCandidate = null;
    debugLog(`MISSION_CLOUD_ACTIVATE mission=${candidate.missionId} run=${active.runId} status=loaded phase=planned`);
    try { groundComposerLog.summarize(active.resumeBundle?.missionState, active.resumeBundle?.runtime?.cargoManifest).forEach(line => debugLog(`${line} mission=${candidate.missionId}`));
      if (!active.resumeBundle?.runtime?.cargoManifest?.items?.length) debugLog(`MISSION_CLOUD_MANIFEST_MISSING mission=${candidate.missionId} run=${active.runId}`); }
    catch (error) { debugLog(`GROUND_COMPOSER status=log-error error=${error?.message || error}`); }
    return { ok: true, status: 'ok', cloudActivated: true, sideEffect: false };
  };
  const activateCloudMission = async request => {
    if (cloudMissionReconciler?.busy() || _cloudMissionActivationInProgress) return { ok: false, status: 'pending', error: 'cloud_mission_activation_pending', sideEffect: false };
    _cloudMissionActivationInProgress = true;
    let result;
    try { result = await activateCloudMissionInternal(request); }
    catch (error) { result = { ok: false, status: 'error', error: error.code || error.message, sideEffect: false }; }
    finally { _cloudMissionActivationInProgress = false; }
    if (!result.ok) debugLog(`MISSION_CLOUD_ACTIVATE_REJECTED mission=${request?.missionId || 'none'} error=${result.error || result.status}`);
    return result;
  };
  cloudMissionReconciler = createCloudMissionReconciler({
    filename: path.join(TRACKER_DATA_DIR, 'cloud-mission-control-' + TRACKER_RUNTIME_CHANNEL + '-' + require('node:crypto').createHash('sha256').update(String(syncId)).digest('hex').slice(0,24) + '.json'),
    pilotId: String(syncId),
    getRun: () => missionAuthorityManager.getActiveRun({ includeBundle: true, includeEffects: true }),
    readLatest: () => fetchTrackerCloudMission(syncId, pin, { poiExecutionEnabled: TRACKER_POI_EXECUTION_ENABLED }),
    blocked: () => _cloudMissionActivationInProgress || _hardMissionResetInProgress,
    abort: (run, control) => abortCloudReplacementRun({
      commandId: `cloud-control:${control.epoch}:${control.revision}:abort:${run.runId}:${run.revision}`,
      payload: { reason: control.status === 'deleted' ? 'cloud-mission-cleared' : 'cloud-mission-replacement' },
      controllerSession: { clientId: 'tracker-cloud-control', role: 'cloud-sync', capabilities: ['mission.intent.v1'] }
    }, run),
    clear: async control => {
      // Die Mission ist schon geschlossen (z. B. Debriefing): ihre Szenen am Ziel stehen noch.
      // Abräumen vor dem Löschen des Missionsstands; ohne Simulator gibt es nichts abzuräumen.
      const closedMissionId = missionAuthorityManager.getPublicSnapshot?.()?.lastRun?.missionId || '';
      if (closedMissionId && clearClosedMissionScenes) {
        try { await clearClosedMissionScenes(closedMissionId, control.status === 'deleted' ? 'cloud-mission-cleared' : 'cloud-mission-replacement'); }
        catch (error) { debugLog(`MISSION_CLOSED_SCENES_CLEAR_ERROR mission=${closedMissionId} error=${error?.message || error}`); }
      }
      const recovery = await missionAuthorityManager.clearMissionRecoveryState({
        commandId: `cloud-control:${control.epoch}:${control.revision}:clear`, reason: 'cloud-mission-control', clientId: 'tracker-cloud-control'
      });
      if (recovery?.ok) { trackerMissionShadow.clear(); updateEfbState({ missionSnapshot: null, payloadSnapshot: null }); }
      // CLEAR in der App (operationId clear:…, sync.js gaClearSharedMission) räumt auch die Freiflug-Route ab, einmal je
      // Löschung (der Abgleich merkt sich die angewandte Revision dauerhaft). Der Abschluss einer Mission (completed:…)
      // lässt eine danach gelegte Route stehen.
      if (recovery?.ok && cloudControlClearsFreeflight(control)) {
        try {
          const cleared = cockpitTools.clearFreeflight();
          debugLog(`FREEFLIGHT_CLOUD_CLEARED revision=${control.revision} changed=${cleared.changed === true} status=${cleared.ok ? 'ok' : cleared.error}`);
          if (cleared.changed) broadcastNavigation();
        } catch (error) { debugLog(`FREEFLIGHT_CLOUD_CLEAR_ERROR error=${String(error?.message || error).slice(0, 120)}`); }
      }
      return recovery;
    },
    load: (candidate, control) => activateCloudMissionInternal({
      commandId: `cloud-control:${control.epoch}:${control.revision}:load:${Date.now().toString(36)}`, missionId: candidate.missionId,
      runId: CLOUD_MISSION_PENDING_RUN_ID, expectedRevision: 0,
      payload: { cloudUpdatedAt: candidate.updatedAt }, controllerSession: { clientId: 'tracker-cloud-control', role: 'cloud-sync' }
    }, { candidate }),
    checkpoint: async () => {
      const flushed = await missionExecutionRuntime.flush();
      if (flushed?.ok === false || (missionAuthorityManager.flushPersistence && !await missionAuthorityManager.flushPersistence())) throw Error('mission_checkpoint_failed');
    },
    log: debugLog
  });
  debugLog(`MISSION_CLOUD_CONTROL_READY channel=${TRACKER_RUNTIME_CHANNEL} revision=${cloudMissionReconciler.applied()?.revision || 0}`);
  let readCockpitPayload = null;
  let tuneCockpitRadio = null;
  const cockpitTools = createCockpitTools({
    filename: path.join(TRACKER_DATA_DIR, 'navigation-route-v1.json'),
    detourFilename: path.join(TRACKER_DATA_DIR, 'navigation-detour-v1.json'),
    getRun: () => readActiveRunView(missionAuthorityManager, { includeBundle: true }),
    editMissionRoute: request => missionAuthorityManager.editNavigationRoute(request),
    getCompliance: () => missionAuthorityManager.getPublicSnapshot()?.execution?.workflows?.complianceInspection,
    getRunSummary: () => missionAuthorityManager.getActiveRun(),
    getFlight: () => _lastEfbSnapshot,
    isSimulatorConnected: () => _simulatorConnected,
    tuneRadio: payload => tuneCockpitRadio ? tuneCockpitRadio(payload) : Promise.resolve({ok:false,error:'simulator_not_connected'}),
    readPayload: count => readCockpitPayload ? readCockpitPayload(count) : Promise.reject(new Error('simulator_not_connected')),
    openExternal: url => new Promise((resolve, reject) => {
      require('node:child_process').execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url], error => error ? reject(error) : resolve());
    })
  });
  const getCockpitMap = () => {
    if (missionAuthorityManager.getActiveRun()) cockpitTools.clear();
    return cockpitTools.snapshot();
  };

  const broadcastNavigation = () => sendHomebaseAck({ type: 'navigation_route_changed', navigation: cockpitTools.navigation() });
  const executeNavigationRelay = require('./tracker-cockpit-tools').createNavigationRelay(cockpitTools, broadcastNavigation);
  const executeRadioRelay = require('./tracker-radio-relay').createRadioRelay(payload => cockpitTools.execute({intent:'radio_tune',payload}));
  // Pax stellt nur den STANDBY-Slot ein, ueber denselben Weg wie das UI (mit Rueckmeldung).
  paxTaskRadio = payload => cockpitTools.execute({ intent: 'radio_tune', payload: { kind: 'COM', index: payload?.index === 2 ? 2 : 1, slot: 'standby', value: payload?.value } });
  trackerCockpitControl = createTrackerCockpitControl({
    executeTool: async request => {
      if (request.intent === 'refresh_checklists') {
        return refreshChecklistLibraryFromCloud(request.payload?.trigger === 'button' ? 'efb-button' : 'efb-open');
      }
      const result = await cockpitTools.execute(request);
      if (result.ok && request.intent !== 'navigation_get' && result.navigation) broadcastNavigation();
      return result;
    },
    executionAuthority: missionExecutionRuntime.executionAuthority,
    getExecutionAuthority: () => missionAuthorityManager.getActiveRun()?.executionAuthority || 'web',
    getMissionRun: () => missionAuthorityManager.getActiveRun(),
    validateIntentInExecutor: Boolean(missionProcess),
    // Freie Frage und „nicht verstanden“ haengen nicht am Missionsstand (Mission/Lauf prueft der Aufrufer).
    canRebaseIntentRevision: request => ['pax_free_question', 'pax_not_understood'].includes(request.intent)
      || missionAuthorityManager.canRebaseIntentRevision(request),
    executeIntent: async request => {
      const run = missionAuthorityManager.getActiveRun();
      const legacyCloudAbort = TRACKER_APT_EXECUTION_ENABLED && run && run.executionAuthority !== 'tracker'
        && request.intent === 'abort_mission' && request.payload?.reason === 'new-mission-replacement';
      if (legacyCloudAbort && (request.missionId !== run.missionId || request.runId !== run.runId || Number(request.expectedRevision) !== run.revision)) {
        return { ok: false, status: 'conflict', error: 'mission_revision_conflict', sideEffect: false };
      }
      const result = legacyCloudAbort ? await abortCloudReplacementRun(request, run) : await missionExecutionRuntime.executeIntent(request);
      if (result?.ok === true && result.resetToPlanned === true) {
        trackerMissionShadow.clear();
        updateEfbState({ missionSnapshot: null, payloadSnapshot: null });
      }
      if (result?.ok === true && result.resetToPlanned !== true && String(request?.intent || request?.action || '').toLowerCase() === 'abort_mission') {
        // Reset/abort removes the active authority immediately.  Refreshing
        // here avoids making EFB clients wait for the ten-second cloud poll
        // before the planned mission can be offered again.
        await refreshCloudMissionCandidate('cockpit-abort');
      }
      broadcastMissionAuthorityUpdate('cockpit-intent', request, result);
      return result;
    },
    activateMission: async request => {
      const result = await activateCloudMission(request);
      broadcastMissionAuthorityUpdate('cockpit-cloud-activation', request, result);
      return result;
    }
  });
  const efbChecklistStore = createTrackerEfbChecklistStore({
    storageFile: EFB_CHECKLIST_LIBRARY_FILE,
    log: debugLog
  });
  let _checklistCloudSyncInProgress = false;
  let _checklistCloudLastAttemptAt = 0;
  let _checklistCloudLastSuccessAt = 0;
  let _checklistCloudLastStatus = 'pending';
  let _checklistAppSnapshotAccepted = false;
  // Cloud checklists are fetched at startup and when the EFB checklist list is
  // opened (or its refresh button pressed), not on a timer: a missing CHKIDX_
  // otherwise cost a request every minute while the tracker runs alone.
  const CHECKLIST_CLOUD_MIN_GAP_MS = { 'efb-open': 2 * 60 * 1000, 'efb-button': 15 * 1000 };
  let _checklistCloudPending = null;
  const refreshChecklistLibraryFromCloud = (reason = 'startup') => {
    if (_checklistAppSnapshotAccepted) {
      _checklistCloudLastStatus = 'app-authority';
      return Promise.resolve({ ok: true, status: 'app-authority' });
    }
    if (_checklistCloudPending) return _checklistCloudPending;
    const minGap = CHECKLIST_CLOUD_MIN_GAP_MS[reason] || 0;
    if (minGap && Date.now() - _checklistCloudLastAttemptAt < minGap) {
      return Promise.resolve({ ok: true, status: 'recent', checkedAt: _checklistCloudLastAttemptAt });
    }
    _checklistCloudSyncInProgress = true;
    _checklistCloudLastAttemptAt = Date.now();
    _checklistCloudPending = (async () => {
      try {
        const result = await fetchTrackerEfbChecklistLibrary(syncId, pin);
        if (!result.ok) {
          _checklistCloudLastStatus = result.code || 'error';
          debugLog(`EFB_CHECKLIST_CLOUD_ERROR reason=${reason} code=${_checklistCloudLastStatus} error=${result.message || 'unknown'}`);
          return { ok: false, status: _checklistCloudLastStatus };
        }
        // Der Web-Client liefert die vollstaendige lokale Bibliothek. Wenn sie
        // waehrend des laufenden Cloud-Abrufs eingetroffen ist, darf ein aelterer
        // CHKIDX_-Stand sie nicht direkt wieder ueberschreiben.
        if (_checklistAppSnapshotAccepted) {
          _checklistCloudLastStatus = 'app-authority';
          debugLog(`EFB_CHECKLIST_CLOUD_DEFERRED reason=${reason} status=app-authority cloudChecklists=${result.library.checklists.length}`);
          return { ok: true, status: 'app-authority' };
        }
        const stored = efbChecklistStore.store(result.library);
        _checklistCloudLastStatus = stored.status;
        if (stored.ok) _checklistCloudLastSuccessAt = Date.now();
        debugLog(`EFB_CHECKLIST_CLOUD_SYNC reason=${reason} status=${_checklistCloudLastStatus} cloudStatus=${result.status} checklists=${result.library.checklists.length} revision=${stored.snapshot.revision}`);
        return { ok: stored.ok !== false, status: stored.status, count: result.library.checklists.length, checkedAt: _checklistCloudLastAttemptAt };
      } catch (error) {
        _checklistCloudLastStatus = 'exception';
        debugLog(`EFB_CHECKLIST_CLOUD_ERROR reason=${reason} code=exception error=${error?.message || error}`);
        return { ok: false, status: 'exception' };
      } finally {
        _checklistCloudSyncInProgress = false;
        _checklistCloudPending = null;
      }
    })();
    return _checklistCloudPending;
  };
  let _simStarted = false;
  const _relayStates = new Map(
    TRACKER_RELAY_ENDPOINTS.map(config => [config.key, {
      config: { ...config, resolvedUrl: buildTrackerRelayUrl(config, syncId) },
      socket: null,
      reconnectTimer: null,
      attempt: 0
    }])
  );
  let _homebaseRemoteCheckScheduled = false;
  let _trackerCommandHandler = null;
  let _trackerTelemetryWakeHandler = null;
  let _trackerCommandWakeFilter = null;
  const _pendingTrackerCommands = [];
  const MAX_PENDING_TRACKER_COMMANDS = 64;
  const DIRECT_HANGAR_FALLBACK_DELAY_MS = 750;
  const _pendingDirectHangarCommands = new Map();
  const _dispatchedHangarCommandIds = new Map();
  const _directHangarAckCommandIds = new Map();
  let _homebaseFallbackCache = null;
  let _relayConnected = false;
  let _simulatorConnected = false;
  let _telemetryHibernateState = disconnectedTelemetryHibernateState();
  let _lastEfbSnapshot = null;
  let _lastEfbMissionSnapshot = missionAuthorityManager.getActiveRun();
  let _lastPayloadSnapshot = null;
  let _efbHttpServer = null;
  const navigationData = createNavigationData({ directory: path.join(TRACKER_DATA_DIR, 'navigation-cache') });
  trackerRadioService = require('./tracker-radio-service.js').createTrackerRadioService({
    data: navigationData, getRoute: () => getCockpitMap(), log: debugLog });
  let warningRouteAt = 0, warningRoute = null;
  const navigationWarnings = TRACKER_AUDIO_OUTPUT_ENABLED && TRACKER_NAVIGATION_PLAYER_READY ? createNavigationWarnings({
    data: navigationData, voice: trackerVoiceService, getSettings: () => trackerAudioControl.snapshot().settings,
    getRoute: () => {
      if (Date.now() - warningRouteAt > 5000) {
        warningRouteAt = Date.now();
        const projected = getCockpitMap();
        warningRoute = projected ? { id: projected.routeId || projected.runId, points: projected.route.waypoints } : null;
      }
      return warningRoute;
    }, log: debugLog
  }) : null;
  trackerNavigationWarnings = navigationWarnings;
  const audioSnapshot = () => trackerAudioControl ? { ...trackerAudioControl.snapshot(), playback: trackerVoiceService.publicState(),
    companion: trackerCompanion?.publicStatus() || null,
    ...(navigationWarnings ? { warnings: navigationWarnings.snapshot() } : {}) } : null;
  const updateEfbState = (patch = {}) => {
    if (Object.hasOwn(patch, 'relayConnected')) _relayConnected = patch.relayConnected === true;
    if (typeof patch.readPayload === 'function') readCockpitPayload = patch.readPayload;
    if (Object.hasOwn(patch, 'tuneRadio')) tuneCockpitRadio = patch.tuneRadio;
    if (typeof patch.cleanupLegacyCloudRun === 'function') cleanupLegacyCloudRun = patch.cleanupLegacyCloudRun;
    if (typeof patch.clearClosedMissionScenes === 'function') clearClosedMissionScenes = patch.clearClosedMissionScenes;
    if (Object.hasOwn(patch, 'simulatorConnected')) {
      if (_simulatorConnected && patch.simulatorConnected !== true) { navigationWarnings?.reset(); trackerRadioService?.reset(); }
      _simulatorConnected = patch.simulatorConnected === true;
      if (!_simulatorConnected) { cleanupLegacyCloudRun = null; clearClosedMissionScenes = null; }
    }
    if (Object.hasOwn(patch, 'telemetryHibernate') && patch.telemetryHibernate && typeof patch.telemetryHibernate === 'object') {
      const previousKey = `${_telemetryHibernateState?.mode || ''}:${_telemetryHibernateState?.reason || ''}`;
      _telemetryHibernateState = patch.telemetryHibernate;
      const nextKey = `${_telemetryHibernateState?.mode || ''}:${_telemetryHibernateState?.reason || ''}`;
      if (previousKey !== nextKey) {
        debugLog(`TRACKER_TELEMETRY_MODE mode=${_telemetryHibernateState.mode || 'unknown'} reason=${_telemetryHibernateState.reason || 'none'} groundIdleMs=${Number(_telemetryHibernateState.idleForMs || 0)} pauseMs=${Number(_telemetryHibernateState.pauseForMs || 0)}`);
        trackerStatus(`TRACKER_UI_STATE telemetry=${_telemetryHibernateState.mode === 'hibernate' ? 'hibernate' : 'link'} reason=${_telemetryHibernateState.reason || 'none'}`);
      }
    }
    if (Object.hasOwn(patch, 'snapshot')) {
      _lastEfbSnapshot = patch.snapshot && typeof patch.snapshot === 'object' ? patch.snapshot : null;
      _efbHttpServer?.notifyFlight();
    }
    if (patch.snapshot && !patch.localOnly && trackerRadioService) {
      try {
        const point = patch.snapshot, flight = point.flight || {};
        trackerRadioService.observe({ lat: point.lat, lon: point.lon, alt: point.alt, agl: flight.aglFt });
      } catch (error) { debugLog(`RADIO_CURRENT error=${String(error?.message || error).slice(0, 120)}`); }
    }
    if (patch.snapshot && !patch.localOnly && navigationWarnings) {
      const run = missionAuthorityManager.getActiveRun();
      navigationWarnings.setEnabled(!run || run.executionAuthority === 'tracker');
      const point = patch.snapshot, flight = point.flight || {};
      navigationWarnings.observe({ lat: point.lat, lon: point.lon, alt: point.alt, hdg: point.hdg,
        gs: flight.gsKts, vs: flight.vsFpm, agl: flight.aglFt, pressureAltitudeFt: flight.pressureAltitudeFt,
        onGround: flight.onGround, paused: flight.simPaused || flight.simRunning === 0,
        traffic: Array.isArray(point.traffic) ? point.traffic : null, trafficAt: point.trafficAt });
    }
    if (Object.hasOwn(patch, 'missionSnapshot')) _lastEfbMissionSnapshot = patch.missionSnapshot && typeof patch.missionSnapshot === 'object' ? patch.missionSnapshot : null;
    if (Object.hasOwn(patch, 'payloadSnapshot')) _lastPayloadSnapshot = patch.payloadSnapshot && typeof patch.payloadSnapshot === 'object' ? patch.payloadSnapshot : null;
  };
  let _hardMissionResetInProgress = false;
  const hardResetTrackerMission = async () => {
    if (!TRACKER_APT_EXECUTION_ENABLED || !missionExecutionRuntime.enabled) {
      return { ok: false, status: 'blocked', error: 'mission_execution_authority_not_enabled', sideEffect: false };
    }
    if (_hardMissionResetInProgress) {
      return { ok: false, status: 'blocked', error: 'tracker_mission_reset_in_progress', sideEffect: false };
    }
    if (_cloudMissionSyncInProgress || cloudMissionReconciler.busy() || _cloudMissionActivationInProgress) {
      return { ok: false, status: 'pending', error: 'cloud_mission_activation_pending', sideEffect: false };
    }
    _hardMissionResetInProgress = true;
    let aborted, recovery, voiceCancelled = 0;
    const commandId = `desktop-hard-reset-${Date.now().toString(36)}`;
    try {
      const activeRun = missionAuthorityManager.getActiveRun({ includeBundle: true, includeEffects: true });
      if (activeRun && activeRun.executionAuthority !== 'tracker') {
        return { ok: false, status: 'blocked', error: 'mission_execution_authority_web', activeRun, sideEffect: false };
      }
      const voiceEffectIds = (Array.isArray(activeRun?.effects) ? activeRun.effects : [])
        .filter(effect => /^voice\./.test(String(effect?.type || '')))
        .map(effect => String(effect?.effectId || effect?.commandId || '').trim())
        .filter(Boolean);
      aborted = { ok: true, status: 'noop', activeRun: null, releasedRun: null, sideEffect: false };
      if (activeRun) {
        aborted = await missionExecutionRuntime.executeIntent({
          commandId,
          intent: 'abort_mission',
          missionId: activeRun.missionId,
          runId: activeRun.runId,
          expectedRevision: activeRun.revision,
          payload: { reason: 'desktop-hard-reset' },
          controllerSession: {
            clientId: 'tracker-desktop-recovery',
            role: 'desktop-recovery',
            capabilities: ['mission.snapshot.v2', 'mission.intent.v1']
          }
        });
        if (aborted?.ok !== true) {
          debugLog(`MISSION_DESKTOP_HARD_RESET_BLOCKED command=${commandId} mission=${activeRun.missionId} run=${activeRun.runId} status=${aborted?.status || 'error'} error=${aborted?.error || 'unknown'}`);
          broadcastMissionAuthorityUpdate('desktop-hard-reset-blocked', { commandId }, aborted);
          return { ...aborted, hardReset: false };
        }
      }
      for (const effectId of voiceEffectIds) {
        try {
          if (trackerVoiceService.cancel?.(effectId, 'desktop-hard-reset')?.cancelled === true) voiceCancelled += 1;
        } catch (_) {}
      }
      recovery = await missionAuthorityManager.clearMissionRecoveryState({
        commandId,
        clientId: 'tracker-desktop-recovery',
        reason: 'desktop-hard-reset'
      });
      if (recovery?.ok !== true) {
        debugLog(`MISSION_DESKTOP_HARD_RESET_CLEAR_ERROR command=${commandId} status=${recovery?.status || 'error'} error=${recovery?.error || 'unknown'}`);
        broadcastMissionAuthorityUpdate('desktop-hard-reset-clear-failed', { commandId }, recovery);
        return { ...recovery, hardReset: false, aborted, voiceCancelled };
      }
      trackerMissionShadow.clear();
      updateEfbState({ missionSnapshot: null, payloadSnapshot: null });
      _cloudMissionCandidate = null;
      broadcastMissionAuthorityUpdate('desktop-hard-reset', { commandId }, { ...aborted, status: 'ok' });
      await cloudMissionReconciler.requestReload();
    } finally {
      _hardMissionResetInProgress = false;
    }
    const cloudMission = await refreshCloudMissionCandidate('desktop-hard-reset');
    const result = {
      ok: true,
      status: 'ok',
      hardReset: true,
      activeRun: missionAuthorityManager.getActiveRun(),
      releasedRun: aborted?.releasedRun || null,
      cleanup: aborted?.cleanup || null,
      recovery,
      voiceCancelled,
      cloudMissionAvailable: Boolean(cloudMission || missionAuthorityManager.getActiveRun()),
      cloudMissionId: cloudMission?.missionId || missionAuthorityManager.getActiveRun()?.missionId || null,
      sideEffect: aborted?.sideEffect === true
    };
    debugLog(`MISSION_DESKTOP_HARD_RESET command=${commandId} cleared=${Math.max(0, Number(aborted?.cleanup?.cleared) || 0)} voiceCancelled=${voiceCancelled} cloud=${cloudMission?.missionId || 'none'}`);
    broadcastMissionAuthorityUpdate('desktop-hard-reset-cloud-sync', { commandId }, result);
    return result;
  };

  try {
    const configuredPort = Number(process.env.VFR_MULTITOOL_EFB_PORT || DEFAULT_EFB_HTTP_PORT);
    // Mission intercom must survive any companion setup failure (EFB server, desktop audio).
    const missionSpeechOptions = {
      voiceService: trackerVoiceService,
      getActiveRun: () => missionAuthorityManager.getActiveRun(),
      getExecutionView: () => {
        const execution = missionAuthorityManager.getPublicSnapshot()?.execution || {};
        return { allowedActions: execution.allowedActions, paxFreeQuestion: execution.paxFreeQuestion === true, paxAnswering: execution.paxAnswering === true, tools: !!missionPaxTurn };
      },
      // Wartet der Missionspassagier auf ein Ja, zählt auch „Ja“ oder „Ok“ als Beitrag.
      awaitingReply: () => missionPaxTurn?.awaitingReply?.() === true,
      getLanguage: createMissionVoiceLanguage(missionAuthorityManager),
      getTranscriptionHints: async language => {
        const speech = await missionAuthorityManager.getExecutionPaxSpeechContext?.();
        return speech ? require('../mission-pax-speech-core.js').transcriptionHints(speech.voice, language) : '';
      },
      submitIntent: request => (TRACKER_APT_EXECUTION_ENABLED && typeof trackerCockpitControl?.submitTrustedIntent === 'function'
        ? trackerCockpitControl.submitTrustedIntent({ ...request, deferEffects: true }, {
            clientId: 'desktop-pax-speech', role: 'web', appVersion: 'desktop', capabilities: ['mission.intent.v1'] })
        : Promise.resolve({ ok: false, error: 'mission_execution_authority_not_enabled' })),
      log: debugLog
    };
    // Neuer Gesprächskern (Umbauplan Etappe 2a/3) ist Standard (User 15.12.2026). Der alte Weg bleibt nur bis
    // zum Ende des Umbaus als Notausgang: Umgebungsvariable GA_COMPANION_CORE=legacy oder Datei
    // companion-core.json {"core":"legacy"} im Tracker-Datenordner. Wirkt ab dem nächsten Tracker-Start.
    const readCompanionCoreSwitch = () => {
      try {
        if (process.env.GA_COMPANION_CORE === 'legacy') return 'legacy';
        const file = path.join(TRACKER_DATA_DIR, 'companion-core.json');
        if (!fs.existsSync(file)) return 'v2';
        const stat = fs.statSync(file);
        if (!stat.isFile() || stat.size > 1024) return 'v2';
        return JSON.parse(fs.readFileSync(file, 'utf8'))?.core === 'legacy' ? 'legacy' : 'v2';
      } catch { return 'v2'; }
    };
    let paxSpeechHandler;
    try {
      // Spätere Ausflüge (Etappe 7): Cloud-Feld companionTrips, gelesen im Companion-Abgleich, geschrieben nach Ja/Landung.
      const companionCloudClient = TRACKER_COMPANION_SUPPORTED && voiceCredentials && syncId && pin
        ? require('./tracker-companion-cloud').createClient({ pilotId: String(syncId), pin: String(pin) }) : null;
      const companionTrips = companionCloudClient
        ? require('./tracker-companion-trips').createTripCloud({ client: companionCloudClient, log: writeDebugLog }) : null;
      trackerCompanion = require('./tracker-companion-intercom').createCompanionIntercom({
        pilotId: String(syncId),
        plannerProcess: TRACKER_COMPANION_SUPPORTED && voiceCredentials
          ? require('./tracker-companion-planner.js').createProcess() : null,
        selectionDirectory: TRACKER_COMPANION_SUPPORTED ? TRACKER_DATA_DIR : null,
        lookout: TRACKER_COMPANION_SUPPORTED && voiceCredentials
          ? require('./tracker-companion-lookout').createLookout({write:writeDebugLog}) : null,
        readRun: () => readActiveRunView(missionAuthorityManager),
        voice: TRACKER_COMPANION_SUPPORTED && voiceCredentials ? { ...voiceCredentials,
          audioControl: trackerAudioControl, fetchRemote: trackerVoiceService.geminiFetch, quotaNotice: trackerVoiceService.quotaNotice } : null,
        output: trackerVoiceService, previewLog: writeDebugLog,
        // Each companion opts into file access separately.
        memory: TRACKER_COMPANION_SUPPORTED && voiceCredentials
          ? require('./tracker-companion-memory').createCompanionMemory({pilotId:String(syncId),directory:path.join(TRACKER_DATA_DIR,'companion-memory')}) : null,
        missionSpeech: missionSpeechOptions,
        core: TRACKER_COMPANION_SUPPORTED ? readCompanionCoreSwitch() : '',
        // Werkzeugkasten des neuen Kerns: nur Abruffunktionen, gerechnet wird erst bei Bedarf.
        tools: TRACKER_COMPANION_SUPPORTED && voiceCredentials ? {
          radioList: () => readPaxRadioList(),
          // Plätze mit Frequenzen im Nearest-Umkreis: Standby einer Station, die nicht in der Funkliste steht (§23.6).
          radioCatalog: () => trackerRadioService?.airportCatalog?.() || [],
          tuneRadio: payload => tunePaxRadio(payload),
          createSurroundings: options => require('./tracker-surroundings.js').createSurroundings({ ...options, log: debugLog }),
          recallDirectory: path.join(TRACKER_DATA_DIR, 'companion-memory'),
          placeKnowledge: require('./tracker-place-knowledge').createPlaceKnowledge({ fetchRemote: globalThis.fetch, log: debugLog }),
          // Weitere Sicht für rausschauen: eigene Infra-Kacheln und Wikipedia-Umkreis (tracker-companion-sights).
          fetchRemote: globalThis.fetch,
          // Flug gestalten (Etappe 6): Ziel und Direct-To nur über die Navigation des Trackers, Plätze aus dem Katalog.
          airports: () => require('./tracker-companion-destinations').catalog(),
          trips: companionTrips,
          flightGoal: {
            get: () => cockpitTools.companionGoal(),
            set: goal => { const result = cockpitTools.setCompanionGoal(goal); if (result.ok) broadcastNavigation(); return result; },
            clear: () => { const result = cockpitTools.clearCompanionGoal(); broadcastNavigation(); return result; },
            directTo: goal => {
              const result = cockpitTools.directToPoint(goal);
              if (result.ok) { cockpitTools.setCompanionGoal(goal); broadcastNavigation(); }
              return result;
            },
            routeActive: () => (cockpitTools.navigation().points || []).length >= 2,
            // Ausflug (Umbauplan §22.3): Route mit Briefing setzen, ausdrücklich abräumen, Ziel der Route lesen.
            startTrip: trip => { const result = cockpitTools.companionRoute(trip); if (result.ok) broadcastNavigation(); return result; },
            clearRoute: info => { const result = cockpitTools.clearCompanionRoute(info); if (result.ok) broadcastNavigation(); return result; },
            // Zurücknehmen (Umbauplan §23.5): Stand vor einer Kartenaktion sichern und wiederherstellen.
            save: () => cockpitTools.companionState(),
            restore: saved => { const result = cockpitTools.restoreCompanionState(saved); if (result.ok) broadcastNavigation(); return result; },
            destination: () => {
              const nav = cockpitTools.navigation();
              return nav.runId || (nav.points || []).length < 2 ? '' : String(nav.context?.destinationIcao || '');
            }
          }
        } : null
      });
      paxSpeechHandler = trackerCompanion.handle;
      if (TRACKER_COMPANION_SUPPORTED && syncId && pin) {
        require('./tracker-companion-cloud').start({pilotId:String(syncId),pin:String(pin),companion:trackerCompanion,
          trips:companionTrips,client:companionCloudClient || undefined});
      }
    } catch (error) {
      trackerCompanion = null;
      debugLog(`COMPANION_START_ERROR error=${String(error?.message || error).replace(/\s+/g, " ").slice(0, 120)}`);
      const paxSpeech = require('./tracker-pax-speech').createPaxSpeech(missionSpeechOptions);
      paxSpeechHandler = (audio, options) => paxSpeech.handle(audio, options);
    }
    _efbHttpServer = createTrackerEfbHttpServer({
      port: configuredPort,
      hello: TRACKER_EFB_HTTP_HELLO,
      getStatus: () => ({
        crewFleetNotice: trackerCrewFleetWatch?.notice?.() || null,
        trackerVersion: TRACKER_VERSION,
        trackerVersionCode: TRACKER_VERSION_CODE,
        runtimeChannel: TRACKER_RUNTIME_CHANNEL,
        relayConnected: _relayConnected,
        simulatorConnected: _simulatorConnected,
        telemetryMode: _telemetryHibernateState.mode,
        telemetryHibernateReason: _telemetryHibernateState.reason || null,
        telemetryModeSince: Number(_telemetryHibernateState.since) || null,
        telemetryHibernateSince: _telemetryHibernateState.mode === 'hibernate'
          ? (Number(_telemetryHibernateState.since) || null)
          : null,
        telemetryGroundIdleSince: Number(_telemetryHibernateState.groundIdleSince) || null,
        telemetryIdleForMs: Number(_telemetryHibernateState.idleForMs) || 0,
        telemetryPauseIdleSince: Number(_telemetryHibernateState.pauseIdleSince) || null,
        telemetryPauseForMs: Number(_telemetryHibernateState.pauseForMs) || 0,
        telemetryAvailable: Boolean(_lastEfbSnapshot),
        lastSnapshotAt: Number(_lastEfbSnapshot?.capturedAt) || null,
        missionAvailable: Boolean(missionAuthorityManager.getActiveRun() || (TRACKER_APT_EXECUTION_ENABLED && _cloudMissionCandidate)),
        lastMissionSnapshotAt: Number(missionAuthorityManager.getActiveRun()?.updatedAt || (TRACKER_APT_EXECUTION_ENABLED ? _cloudMissionCandidate?.updatedAt : 0)) || null,
        cloudMissionStatus: _cloudMissionLastStatus,
        cloudMissionAvailable: Boolean(TRACKER_APT_EXECUTION_ENABLED && _cloudMissionCandidate),
        cloudMissionLastAttemptAt: _cloudMissionLastAttemptAt || null,
        cloudMissionLastSuccessAt: _cloudMissionLastSuccessAt || null,
        missionShadow: trackerMissionShadow.publicState(),
        missionExecution: missionExecutionRuntime.publicState(),
        flightLog: trackerFlightLogStore.publicState(),
        aptMissionTest: {
          enabled: true,
          automatic: true,
          scope: 'all',
          recipe: 'all',
          schema: MISSION_TEST_LOG_SCHEMA,
          filename: APT_MISSION_TEST_LOG_FILENAME,
          executionRuntimeEnabled: TRACKER_APT_EXECUTION_ENABLED
        },
        customChecklistCount: efbChecklistStore.getSnapshot().checklists.length,
        checklistLibraryRevision: efbChecklistStore.getSnapshot().revision,
        checklistCloudStatus: _checklistCloudLastStatus,
        checklistCloudLastAttemptAt: _checklistCloudLastAttemptAt || null,
        checklistCloudLastSuccessAt: _checklistCloudLastSuccessAt || null
      }),
      getSnapshot: () => _lastEfbSnapshot,
      getMapSnapshot: () => withTrackerRadioContext(getCockpitMap()),
      getCompanionGoal: () => cockpitTools.companionGoal(),
      getRadioList: () => (trackerRadioService ? trackerRadioService.routeList() : null),
      getMissionSnapshot: () => {
        const authoritySnapshot = cloudAuthoritySnapshot();
        const executionControl = authoritySnapshot.execution || null;
        const projected = projectTrackerEfbMissionView(
          readActiveRunView(missionAuthorityManager, { includeBundle: true }),
          _lastEfbSnapshot,
          _lastEfbMissionSnapshot,
          executionControl,
          _lastPayloadSnapshot,
          { pilotId: syncId }
        );
        if (projected) return {
          ...projected,
          authoritySnapshot,
          control: executionControl,
          executionShadow: trackerMissionShadow.publicState()
        };
        if (TRACKER_APT_EXECUTION_ENABLED && _cloudMissionCandidate) {
          const cloudProjected = projectTrackerEfbMissionView({
            missionId: _cloudMissionCandidate.missionId,
            runId: _cloudMissionCandidate.runId,
            authority: 'tracker',
            executionAuthority: 'tracker',
            active: false,
            state: 'cloud_ready',
            phase: 'planned',
            revision: 0,
            updatedAt: _cloudMissionCandidate.updatedAt,
            resumeBundle: _cloudMissionCandidate.bundle
          }, _lastEfbSnapshot, null, _cloudMissionCandidate.control, _lastPayloadSnapshot, { pilotId: syncId });
          if (cloudProjected) return {
            ...cloudProjected,
            cloudPending: true,
            authoritySnapshot,
            control: _cloudMissionCandidate.control,
            executionShadow: trackerMissionShadow.publicState()
          };
        }
        if (authoritySnapshot.activeRun) return { available: false, authoritySnapshot };
        return authoritySnapshot.lastExecution?.phase === 'closed' ? {
          available: false,
          authoritySnapshot,
          lastControl: authoritySnapshot.lastExecution,
          completedRun: authoritySnapshot.lastRun,
          executionShadow: trackerMissionShadow.publicState()
        } : null;
      },
      getChecklistSnapshot: () => efbChecklistStore.getSnapshot(),
      cockpitControl: trackerCockpitControl,
      mediaControl: mediaBridge.available ? executeMediaRelay : null,
      displayControl: require('./tracker-efb-display-settings').createDisplaySettingsControl({
        readConfig: readTrackerConfig,
        writeConfig: writeTrackerConfig,
        initialLanguage: String(process.env.VFR_MULTITOOL_UI_LANGUAGE || '').trim().toLowerCase()
      }),
      navcomPreferences: require('./tracker-navcom-preferences').createNavcomPreferences({
        pilotId: syncId, pin, readConfig: readTrackerConfig, writeConfig: writeTrackerConfig
      }),
      favoriteAirports: require('./tracker-favorite-airports').createFavoriteAirports({ pilotId: syncId, pin }),
      aircraftIcons: trackerAircraftIcons = require('./tracker-aircraft-icons').createAircraftIcons({ pilotId: syncId, pin }),
      voiceService: trackerVoiceService,
      audioControl: trackerAudioControl,
      audioAssets: trackerAudioAssets,
      getAudioSnapshot: audioSnapshot,
      navigationWarnings,
      mapContextProvider: navigationData.aviation,
      profileData: require('./tracker-profile-data').createProfileData(navigationData),
      desktopControlToken: TRACKER_DESKTOP_CONTROL_TOKEN,
      // Local map tile cache in LocalAppData (not the synced Documents folder).
      tileCacheDir: require('./tracker-efb-tile-proxy').defaultTileCacheDirectory(),
      hardResetMission: hardResetTrackerMission,
      // Desktop: Gemini-Tarif live umstellen (tracker-gemini-model-router.js).
      setVoicePlan: plan => trackerVoiceService.setGeminiPlan(plan),
      setVoiceSttPin: value => trackerVoiceService.setSttPin(value),
      paxSpeech: paxSpeechHandler,
      companion: trackerCompanion,
      shutdown: () => shutdownTracker('desktop-stop'),
      // Wartezeit, die der Desktop vor dem harten Beenden lässt: Gedächtnis sichern (Umbauplan §23.6).
      shutdownGraceMs: () => (trackerCompanion?.unsaved?.() ? TRACKER_COMPANION_CLOSE_MS + 5000 : 0),
      log: debugLog
    });
    _efbHttpServer.start().then((address) => {
      trackerLog(`📟 EFB-Schnittstelle bereit: http://127.0.0.1:${address.port}`);
    }).catch((error) => {
      _efbHttpServer = null;
      require('./tracker-efb-port-error').notifyEfbPortError(error, configuredPort, { log: debugLog });
      if (error?.code === 'EADDRINUSE') {
        trackerError(`❌ Lokaler EFB-Port ${configuredPort} ist bereits belegt. Wahrscheinlich laeuft noch eine andere Tracker-Instanz.`);
        trackerWarn('⚠️  Diese zweite Tracker-Instanz wird beendet, damit EFB- und Simulatorzustand nicht auseinanderlaufen.');
        debugLog(`EFB_HTTP_PORT_CONFLICT port=${configuredPort} exitCode=${EFB_HTTP_PORT_CONFLICT_EXIT_CODE}`);
        setTimeout(() => process.exit(EFB_HTTP_PORT_CONFLICT_EXIT_CODE), 250);
        return;
      }
      trackerWarn(`⚠️  Lokale EFB-Schnittstelle nicht verfügbar: ${error?.message || error}`);
      debugLog(`EFB_HTTP_START_ERROR error=${error?.message || error}`);
    });
  } catch (error) {
    trackerWarn(`⚠️  Lokale EFB-Schnittstelle konnte nicht vorbereitet werden: ${error?.message || error}`);
    debugLog(`EFB_HTTP_CONFIG_ERROR error=${error?.message || error}`);
  }
  const isHomebaseObjectControlType = (type) => [
    'homebase_v1.hangar.animation.set',
    'homebase_v1.object.control.set',
    'homebase_v1.door_automation.set'
  ].includes(String(type || '').trim());

  const relayFanout = createRelayFanout(
    () => _relayStates.values(),
    WebSocket,
    (error, state) => debugLog(`RELAY_SEND_ERROR relay=${state?.config?.key || 'unknown'} error=${error?.message || error}`)
  );
  const getWs = () => relayFanout;
  const missionTransfer = missionTransferCore.create({
    role: 'tracker',
    sendFrame: frame => {
      if (getWs().readyState !== WebSocket.OPEN) return false;
      // Do not queue large bursts behind a slow relay; retry after it drains.
      if ([..._relayStates.values()].some(state => state.socket?.readyState === WebSocket.OPEN && state.socket.bufferedAmount > 256 * 1024)) return false;
      getWs().send(JSON.stringify({ type: 'gps', syncId, pin, commandAckOnly: true, trackerAck: frame }));
      return true;
    },
    onError: (commandId, error, type) => {
      debugLog(`MISSION_TRANSFER_ERROR commandId=${commandId || ''} error=${error}`);
      if (getWs().readyState === WebSocket.OPEN) getWs().send(JSON.stringify({ type: 'gps', syncId, pin, commandAckOnly: true,
        trackerAck: { type, commandId, status: 'error', error } }));
    }
  });
  if (trackerAudioControl) {
    let lastAudioNotice = '';
    const audioNoticeTimer = setInterval(() => {
      if (relayFanout.readyState !== WebSocket.OPEN) return;
      const audio = audioSnapshot();
      const notice = audio.revision + ':' + audio.cloudState + ':' + audio.playback.notification + ':' + (audio.companion?.version || 0) + ':' + (audio.warnings?.revision || 0) + ':' + (audio.warnings?.status || '');
      if (notice === lastAudioNotice) return;
      lastAudioNotice = notice;
      relayFanout.send(JSON.stringify({ type: 'gps', syncId, pin, source: 'tracker', trackerStatusOnly: true,
        status: 'connected', trackerVersion: TRACKER_VERSION, trackerVersionCode: TRACKER_VERSION_CODE,
        trackerAudio: audio, sentAt: Date.now() }));
    }, 250);
    audioNoticeTimer.unref();
  }

  broadcastMissionAuthorityUpdate = (reason = 'mission-update', request = {}, result = {}) => {
    trackerCompanion?.refresh();
    if (!relayFanout || relayFanout.readyState !== WebSocket.OPEN) return false;
    try {
      relayFanout.send(JSON.stringify({
        type: 'gps',
        syncId,
        pin,
        trackerStatusOnly: true,
        source: 'tracker',
        status: 'connected',
        trackerVersion: TRACKER_VERSION,
        trackerVersionCode: TRACKER_VERSION_CODE,
        trackerProtocolHello: TRACKER_PROTOCOL_HELLO,
        telemetryMode: _telemetryHibernateState.mode,
        telemetryHibernateReason: _telemetryHibernateState.reason || null,
        telemetryModeSince: Number(_telemetryHibernateState.since) || null,
        trackerMissionAuthority: cloudAuthoritySnapshot(),
        trackerAudio: audioSnapshot(),
        missionUpdate: {
          reason: String(reason || 'mission-update').slice(0, 96),
          commandId: String(request?.commandId || '').slice(0, 220),
          status: String(result?.status || (result?.ok ? 'ok' : 'error')).slice(0, 40)
        },
        sentAt: Date.now()
      }));
      return true;
    } catch (error) {
      debugLog(`MISSION_AUTHORITY_BROADCAST_ERROR reason=${reason} error=${error?.message || error}`);
      return false;
    }
  };
  const readCurrentHomebaseFallback = () => {
    const config = readTrackerConfig();
    const candidate = config?.homebaseFallback;
    if (!candidate) {
      _homebaseFallbackCache = null;
      return null;
    }
    const result = compatibleHomebaseFallbackCache(candidate, { pilotId: syncId, trackerVersionCode: TRACKER_VERSION_CODE });
    if (result.ok) {
      _homebaseFallbackCache = result.cache;
      return _homebaseFallbackCache;
    }
    delete config.homebaseFallback;
    writeTrackerConfig(config);
    _homebaseFallbackCache = null;
    debugLog(`HOMEBASE_FALLBACK_DISCARD reason=${result.reason || 'incompatible'}`);
    return null;
  };
  readCurrentHomebaseFallback();
  const sendHomebaseAck = (payload = {}) => {
    const ws = getWs();
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      const commandId = String(payload?.commandId || '');
      const directHangarAck = commandId && _directHangarAckCommandIds.has(commandId);
      const message = {
        type: 'gps',
        syncId,
        pin,
        trackerVersion: TRACKER_VERSION,
        trackerVersionCode: TRACKER_VERSION_CODE,
        commandAckOnly: true,
        ...(payload.audioRecipientClientId ? { audioRecipientClientId: payload.audioRecipientClientId } : {}),
        trackerAck: { source: 'tracker', ...payload, at: Date.now() }
      };
      if (directHangarAck) {
        message.target = 'workbench';
        message.stabilizerAck = { ...payload, at: Date.now() };
      }
      ws.send(JSON.stringify(message));
      const errorDetails = payload?.status === 'error' ? JSON.stringify({
        error: payload?.error || payload?.message || '',
        failedObjects: Array.isArray(payload?.failedObjects) ? payload.failedObjects.slice(0, 5) : [],
        failedPeople: Array.isArray(payload?.failedPeople) ? payload.failedPeople.slice(0, 3) : []
      }).slice(0, 4000) : '';
      debugLog(`HOMEBASE_ACK type=${payload?.type || 'unknown'} status=${payload?.status || ''} commandId=${payload?.commandId || ''}${errorDetails ? ` details=${errorDetails}` : ''}`);
      if (directHangarAck) debugLog(`HANGAR_DIRECT_ACK type=${payload?.type || 'unknown'} commandId=${commandId}`);
      return true;
    } catch (error) {
      debugLog(`HOMEBASE_ACK_ERROR type=${payload?.type || 'unknown'} error=${error?.message || error}`);
      return false;
    }
  };
  const sendChecklistAck = (payload = {}) => {
    const ws = getWs();
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify({
        type: 'gps',
        syncId,
        pin,
        trackerVersion: TRACKER_VERSION,
        trackerVersionCode: TRACKER_VERSION_CODE,
        commandAckOnly: true,
        trackerAck: { source: 'tracker', ...payload, at: Date.now() }
      }));
      debugLog(`EFB_CHECKLIST_ACK status=${payload?.status || ''} commandId=${payload?.commandId || ''} revision=${payload?.revision || 0}`);
      return true;
    } catch (error) {
      debugLog(`EFB_CHECKLIST_ACK_ERROR error=${error?.message || error}`);
      return false;
    }
  };
  const sendTelemetryWakeAck = (payload = {}) => {
    const ws = getWs();
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify({
        type: 'gps',
        syncId,
        pin,
        trackerVersion: TRACKER_VERSION,
        trackerVersionCode: TRACKER_VERSION_CODE,
        commandAckOnly: true,
        trackerAck: { source: 'tracker', type: 'tracker_telemetry_wake_ack', ...payload, at: Date.now() }
      }));
      debugLog(`TRACKER_TELEMETRY_WAKE_ACK status=${payload?.status || ''} commandId=${payload?.commandId || ''} reason=${payload?.reason || payload?.blockedReason || ''}`);
      return true;
    } catch (error) {
      debugLog(`TRACKER_TELEMETRY_WAKE_ACK_ERROR error=${error?.message || error}`);
      return false;
    }
  };
  const handleAlwaysAvailableChecklistCommand = (command = {}) => {
    if (String(command?.type || '') !== 'efb_checklist_library.store') return false;
    try {
      const result = efbChecklistStore.store(command?.library);
      if (result.ok) {
        const firstAcceptedAppSnapshot = !_checklistAppSnapshotAccepted;
        _checklistAppSnapshotAccepted = true;
        _checklistCloudLastStatus = 'app-authority';
        if (firstAcceptedAppSnapshot) {
          debugLog(`EFB_CHECKLIST_APP_AUTHORITY status=${result.status} checklists=${result.snapshot?.checklists?.length || 0} revision=${result.snapshot?.revision || 0}`);
        }
      }
      sendChecklistAck({
        type: 'efb_checklist_library.store_ack',
        commandId: command?.commandId || null,
        status: result.status,
        error: result.error || '',
        revision: result.snapshot?.revision || 0,
        checklistCount: result.snapshot?.checklists?.length || 0
      });
    } catch (error) {
      sendChecklistAck({
        type: 'efb_checklist_library.store_ack',
        commandId: command?.commandId || null,
        status: 'error',
        error: error?.message || String(error)
      });
      debugLog(`EFB_CHECKLIST_LIBRARY_REJECT error=${error?.message || error}`);
    }
    return true;
  };
  const homebasePackageService = HOMEBASE_ENABLED
    ? createHomebasePackageService({
        runtimeDir: TRACKER_DATA_DIR,
        sendAck: (ack) => {
          sendHomebaseAck(ack);
          // Ein installierter oder entfernter Homebase-Mod aendert, welche Objekte
          // live ergaenzt werden: erst nach der Erfolgsmeldung neu aufbauen.
          if (['homebase_v1.package.install_ack', 'homebase_v1.package.uninstall_ack'].includes(ack?.type)
              && ['ok', 'noop'].includes(ack?.status) && homebaseCloud?.available) {
            void homebaseCloud.refresh(String(ack.type).replace(/^homebase_v1\.|_ack$/g, ''));
          }
        },
        log: debugLog
      })
    : null;
  // Gemeinsamer Speicherweg fuer den Homebase-Zwischenspeicher: von der App
  // (homebase_v1.fallback.store) oder vom Tracker selbst aus der Cloud.
  const storeHomebaseFallbackCache = (raw, meta = {}) => {
    try {
      const cache = normalizeHomebaseFallbackCache(raw, {
        pilotId: syncId,
        trackerVersionCode: TRACKER_VERSION_CODE,
        savedAt: Date.now()
      });
      const config = readTrackerConfig();
      config.homebaseFallback = cache;
      if (!writeTrackerConfig(config)) throw new Error('Tracker-Konfiguration konnte nicht geschrieben werden.');
      _homebaseFallbackCache = cache;
      debugLog(`HOMEBASE_FALLBACK_STORE source=${meta.source || 'app'} signature=${cache.sceneSignature} objects=${cache.objects.length} people=${cache.people.length}${meta.revision ? ` revision=${meta.revision}` : ''}`);
      return { ok: true, cache };
    } catch (error) {
      return { ok: false, error: error?.message || String(error) };
    }
  };
  // Tracker laedt die eigene Homebase selbst aus der Cloud (gemeinsamer
  // Szenen-Kern mit der App). Die App bearbeitet nur noch.
  let _homebaseFallbackSuppressed = false;
  // Ein ungespeicherter Workbench-Entwurf der App hat Vorrang: der Cloud-Abgleich
  // ueberschreibt ihn nicht, bis die App nach dem Speichern neu laden laesst.
  let _homebaseAppDraftActive = false;
  const homebaseCloud = HOMEBASE_ENABLED && homebasePackageService
    ? createHomebaseCloudScene({
        pilotId: syncId,
        pin,
        getPackageStatus: () => homebasePackageService.inspectInstalledScene(),
        getCurrentCache: () => _homebaseFallbackCache,
        storeCache: (payload, meta) => (_homebaseAppDraftActive
          ? { ok: true, skipped: true, reason: 'app_draft_active' }
          : storeHomebaseFallbackCache(payload, meta)),
        log: debugLog
      })
    : null;
  homebaseCloud?.start(1500);
  // Crew-Homebases der eigenen Gruppe ebenfalls ohne App (Gruppenname aus dem
  // Cloud-Profil, gemeinsamer Szenen-Kern).
  const homebaseCrew = HOMEBASE_ENABLED ? createHomebaseCrewScene({ pilotId: syncId, pin, log: debugLog }) : null;
  homebaseCrew?.start(2500);
  // Crew-Status: Tracker laeuft = online; aktueller Flug fuer das Crew-Brett.
  trackerCrewPresence = createCrewPresence({
    pilotId: syncId,
    pin,
    log: debugLog,
    getRoute: () => {
      const run = readActiveRunView(missionAuthorityManager, { includeBundle: true });
      if (run?.runId) {
        const state = run.resumeBundle?.missionState || {};
        const md = state.currentMissionData || state;
        const poi = String(state.currentDestICAO || '').toUpperCase() === 'POI';
        return {
          kind: 'mission', id: run.runId, startedAt: run.acquiredAt,
          title: md.mission || md.title || md.missionTitle || '',
          dep: state.currentStartICAO || md.start || '', depName: state.currentSName || '',
          dest: poi ? '' : (state.currentDestICAO || md.dest || ''),
          destName: poi ? (md.poiName || state.currentDName || '') : (state.currentDName || ''),
          waypoints: state.routeWaypoints || md.routeWaypoints || [],
          missionState: run.resumeBundle?.missionState || null
        };
      }
      const nav = cockpitTools.navigation();
      const points = Array.isArray(nav?.points) ? nav.points : [];
      return {
        kind: 'free', title: points.length >= 2 ? (nav.briefing?.title || 'Direct To') : '',
        dep: nav?.context?.departureIcao || '', depName: points[0]?.name || '',
        dest: nav?.context?.destinationIcao || '', destName: points.length >= 2 ? (points.at(-1)?.name || '') : '',
        waypoints: points
      };
    }
  });
  trackerCrewPresence.start();
  // Crew live traffic (crew room on the Cloudflare relay): MSFS 2024 hides multiplayer aircraft.
  trackerCrewLive = createCrewLive({
    pilotId: syncId, pin, WebSocketImpl: WebSocket, log: debugLog,
    getCrew: () => trackerCrewPresence?.groupName?.() || '',
    getShareFlight: () => trackerCrewPresence?.shareFlight?.() !== false
  });
  trackerCrewLive.start();
  // Vereinsflotte: Hinweis im EFB, wenn andere Piloten den Flottenstand aendern.
  trackerCrewFleetWatch = createCrewFleetWatch({
    pilotId: syncId,
    pin,
    request: require('./tracker-navcom-preferences').requestJson,
    WebSocket,
    getCrew: () => {
      const state = trackerCrewPresence?.publicState?.() || {};
      return { groupName: state.groupName, fleetShow: state.fleetShow };
    },
    log: debugLog
  });
  trackerCrewFleetWatch.start();
  const homebaseCrewAccess = homebaseCrew?.available ? {
    capability: homebaseCrew.capability,
    sceneFor: (position) => homebaseCrew.sceneFor(position),
    publicState: () => homebaseCrew.publicState()
  } : null;
  const homebaseCloudAccess = homebaseCloud ? {
    capability: homebaseCloud.capability,
    available: homebaseCloud.available,
    initialSettled: () => homebaseCloud.initialSettled(),
    suppressed: () => _homebaseFallbackSuppressed,
    clearSuppression: () => { _homebaseFallbackSuppressed = false; },
    publicState: () => ({ ...homebaseCloud.publicState(), suppressed: _homebaseFallbackSuppressed }),
    crew: homebaseCrewAccess
  } : null;
  const handleAlwaysAvailableHomebaseCommand = (command) => {
    if (!HOMEBASE_ENABLED || !homebasePackageService) return false;
    const type = String(command?.type || '');
    if (type === 'homebase_v1.cloud.refresh') {
      if (command?.clearSuppression === true) _homebaseFallbackSuppressed = false;
      if (command?.draftDirty !== true) _homebaseAppDraftActive = false;
      const respond = (cloudScene) => sendHomebaseAck({
        type: 'homebase_v1.cloud.refresh_ack',
        commandId: command?.commandId || null,
        status: homebaseCloud?.available ? 'ok' : 'error',
        error: homebaseCloud?.available ? undefined : 'homebase_cloud_unavailable',
        cloudScene: cloudScene ? { ...cloudScene, suppressed: _homebaseFallbackSuppressed } : null
      });
      if (!homebaseCloud?.available) respond(null);
      else homebaseCloud.refresh(String(command?.reason || 'app').slice(0, 60)).then(respond, () => respond(homebaseCloud.publicState()));
      return true;
    }
    if (type === 'homebase_v1.crew.refresh') {
      const respond = (crewScene) => sendHomebaseAck({
        type: 'homebase_v1.crew.refresh_ack',
        commandId: command?.commandId || null,
        status: homebaseCrew?.available ? 'ok' : 'error',
        error: homebaseCrew?.available ? undefined : 'homebase_crew_unavailable',
        crewScene
      });
      if (typeof command?.groupName === 'string') trackerCrewPresence?.setGroup(command.groupName);
      if (!homebaseCrew?.available) respond(null);
      else homebaseCrew.refresh(String(command?.reason || 'app').slice(0, 60), {
        forceGroup: true,
        ...(typeof command?.groupName === 'string' ? { groupName: command.groupName } : {})
      })
        .then(respond, () => respond(homebaseCrew.publicState()));
      return true;
    }
    if (type === 'homebase_v1.fallback.suppress') {
      _homebaseFallbackSuppressed = command?.suppressed !== false;
      debugLog(`HOMEBASE_FALLBACK_SUPPRESS suppressed=${_homebaseFallbackSuppressed ? 1 : 0}`);
      sendHomebaseAck({
        type: 'homebase_v1.fallback.suppress_ack',
        commandId: command?.commandId || null,
        status: 'ok',
        suppressed: _homebaseFallbackSuppressed
      });
      return true;
    }
    if (type === 'homebase_v1.fallback.store') {
      try {
        const stored = storeHomebaseFallbackCache(command?.cache, { source: command?.draftDirty === true ? 'app-draft' : 'app' });
        if (!stored.ok) throw new Error(stored.error);
        _homebaseAppDraftActive = command?.draftDirty === true;
        const cache = stored.cache;
        sendHomebaseAck({
          type: 'homebase_v1.fallback.store_ack',
          commandId: command?.commandId || null,
          status: 'ok',
          message: 'Homebase-Fallback wurde im Tracker gespeichert.',
          sceneSignature: cache.sceneSignature,
          savedAt: cache.savedAt
        });
      } catch (error) {
        sendHomebaseAck({
          type: 'homebase_v1.fallback.store_ack',
          commandId: command?.commandId || null,
          status: 'error',
          error: error?.message || String(error),
          message: error?.message || String(error)
        });
      }
      return true;
    }
    if (type === 'homebase_v1.fallback.clear') {
      const config = readTrackerConfig();
      delete config.homebaseFallback;
      const ok = writeTrackerConfig(config);
      _homebaseFallbackCache = null;
      sendHomebaseAck({
        type: 'homebase_v1.fallback.clear_ack',
        commandId: command?.commandId || null,
        status: ok ? 'ok' : 'error',
        message: ok ? 'Homebase-Fallback wurde aus dem Tracker entfernt.' : 'Homebase-Fallback konnte nicht entfernt werden.'
      });
      return true;
    }
    if (homebasePackageService.handleCommand(command)) return true;
    if (type === 'homebase_v1.capabilities' && typeof _trackerCommandHandler !== 'function') {
      sendHomebaseAck({
        type: 'homebase_v1.capabilities_ack',
        commandId: command?.commandId || null,
        status: 'ok',
        protocol: 1,
        simConnected: false,
        assetPackageVersion: homebaseAssetCatalog.assetPackageVersion,
        capabilities: [...homebasePackageService.capabilities, 'homebase-fallback-cache-v1', 'homebase-fallback-control-state-v1',
          ...(homebaseCloud?.available ? [homebaseCloud.capability] : []),
          ...(homebaseCrewAccess ? [homebaseCrewAccess.capability] : [])]
      });
      return true;
    }
    return false;
  };
  const setTrackerCommandHandler = (handler) => {
    _trackerCommandHandler = handler;
    if (typeof _trackerCommandHandler !== 'function' || !_pendingTrackerCommands.length) return;
    const queued = _pendingTrackerCommands.splice(0, _pendingTrackerCommands.length);
    debugLog(`COMMAND_QUEUE_FLUSH size=${queued.length}`);
    for (const command of queued) {
      try {
        _trackerCommandHandler(command);
      } catch (err) {
        debugLog(`COMMAND_QUEUE_FLUSH_ERROR type=${command?.type || 'unknown'} error=${err?.message || err}`);
      }
    }
  };
  const setTrackerTelemetryWakeHandler = (handler) => {
    _trackerTelemetryWakeHandler = typeof handler === 'function' ? handler : null;
  };
  const setTrackerCommandWakeFilter = (handler) => {
    _trackerCommandWakeFilter = typeof handler === 'function' ? handler : null;
  };
  const pruneHangarCommandState = (now = Date.now()) => {
    for (const [commandId, at] of _dispatchedHangarCommandIds) {
      if ((now - at) > 30000) _dispatchedHangarCommandIds.delete(commandId);
    }
    for (const [commandId, at] of _directHangarAckCommandIds) {
      if ((now - at) > 30000) _directHangarAckCommandIds.delete(commandId);
    }
  };
  const sendMissionAckWithoutSimulator = (trackerAck, extra = {}) => {
    const ws = getWs();
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      const msg = {
        type: 'gps',
        syncId,
        pin,
        trackerVersion: TRACKER_VERSION,
        trackerVersionCode: TRACKER_VERSION_CODE,
        commandAckOnly: true,
        ...extra,
        trackerAck: { source: 'tracker', ...trackerAck, at: Date.now() }
      };
      let wire = JSON.stringify(msg);
      if (Buffer.byteLength(wire, 'utf8') > 512 * 1024) {
        if (trackerAck.missionTransferPeer && missionTransfer?.enqueue(msg, trackerAck.missionTransferPeer)) return true;
        msg.trackerAck = { source: 'tracker', type: trackerAck.type, commandId: trackerAck.commandId,
          missionId: trackerAck.missionId, runId: trackerAck.runId, status: 'error', error: 'mission_relay_payload_too_large', at: Date.now() };
        wire = JSON.stringify(msg);
        debugLog('MISSION_RELAY_REJECTED error=mission_relay_payload_too_large source=no-simulator');
      }
      ws.send(wire);
      return true;
    } catch (error) {
      debugLog(`MISSION_NO_SIM_ACK_ERROR type=${trackerAck?.type || 'unknown'} commandId=${trackerAck?.commandId || ''} error=${error?.message || error}`);
      return false;
    }
  };
  // Mission runtime and authority do not depend on SimConnect. Without a
  // simulator, answer mission intents now instead of replaying them later.
  const handleMissionCommandWithoutSimulator = (command) => {
    const decision = classifyMissionCommandWithoutSimulator(command);
    if (decision.action === 'buffer') return false;
    const commandId = String(command?.commandId || '');
    if (decision.action === 'snapshot') {
      Promise.resolve(missionAuthorityManager.requestSnapshot(command)).then(result => {
        const ack = buildAuthorityAck('mission_snapshot_request', command, result);
        sendMissionAckWithoutSimulator(ack);
        debugLog(`MISSION_NO_SIM_SNAPSHOT status=${ack.status} commandId=${commandId || 'none'} run=${ack.runId || 'none'} error=${ack.error || 'none'}`);
      }).catch(error => {
        sendMissionAckWithoutSimulator(buildAuthorityAck('mission_snapshot_request', command,
          { ok: false, status: 'error', error: error?.code || error?.message || String(error) }));
      });
      return true;
    }
    const sendIntentAck = (result) => {
      const authoritySnapshot = cloudAuthoritySnapshot();
      const ack = buildMissionIntentAck(command, result, authoritySnapshot);
      sendMissionAckWithoutSimulator(ack, { trackerMissionAuthority: authoritySnapshot });
      debugLog(`MISSION_NO_SIM_INTENT_ACK intent=${decision.intent || 'unknown'} status=${ack.status} commandId=${commandId || 'none'} activeRun=${ack.activeRun?.runId || 'none'} error=${ack.error || 'none'}`);
    };
    if (decision.action === 'reject_intent') {
      sendIntentAck({ ok: false, status: 'blocked', error: decision.error || SIMULATOR_DISCONNECTED,
        sideEffect: false, activeRun: missionAuthorityManager.getActiveRun() || null });
      return true;
    }
    const execute = TRACKER_APT_EXECUTION_ENABLED && typeof trackerCockpitControl?.submitTrustedIntent === 'function'
      ? trackerCockpitControl.submitTrustedIntent({ ...command, deferEffects: true }, {
          clientId: String(command?.clientId || 'web-relay').slice(0, 220),
          role: 'web',
          appVersion: String(command?.appVersion || 'origin').slice(0, 80),
          capabilities: ['mission.snapshot.v2', 'mission.intent.v1']
        })
      : Promise.resolve({ ok: false, status: 'blocked', error: 'mission_execution_authority_not_enabled',
          sideEffect: false, activeRun: missionAuthorityManager.getActiveRun() || null });
    Promise.resolve(execute).then(sendIntentAck).catch(error => sendIntentAck({
      ok: false, status: 'error', error: error?.code || error?.message || String(error),
      sideEffect: false, activeRun: missionAuthorityManager.getActiveRun() || null
    }));
    return true;
  };
  const dispatchTrackerCommand = (command, source = 'tracker-relay') => {
    const type = String(command?.type || '');
    const commandId = String(command?.commandId || '');
    const isHangarDoor = isHomebaseObjectControlType(type);
    const wakeReason = telemetryWakeReasonForCommand(command);
    let wakeSuppressedReason = '';
    if (wakeReason && typeof _trackerCommandWakeFilter === 'function') {
      try {
        wakeSuppressedReason = String(_trackerCommandWakeFilter(command) || '');
      } catch (error) {
        debugLog(`TRACKER_TELEMETRY_WAKE_FILTER_ERROR type=${type || 'unknown'} commandId=${commandId || 'none'} error=${error?.message || error}`);
      }
    }
    let wakeResult = null;
    if (wakeSuppressedReason) {
      debugLog(`TRACKER_TELEMETRY_WAKE_SKIP source=${source} command=${type || 'unknown'} reason=${wakeSuppressedReason}`);
    } else if (wakeReason && typeof _trackerTelemetryWakeHandler === 'function') {
      try {
        wakeResult = _trackerTelemetryWakeHandler({ reason: wakeReason, command, source });
      } catch (error) {
        debugLog(`TRACKER_TELEMETRY_WAKE_ERROR type=${type || 'unknown'} commandId=${commandId || 'none'} error=${error?.message || error}`);
      }
    }
    if (type === 'tracker_telemetry_wake') {
      sendTelemetryWakeAck({
        commandId: commandId || null,
        status: wakeResult?.accepted === true ? 'ok' : 'blocked',
        reason: wakeReason || 'app-open',
        blockedReason: wakeResult?.blockedReason || (wakeResult ? '' : 'simconnect_not_ready'),
        telemetryMode: wakeResult?.state?.mode || _telemetryHibernateState.mode,
        telemetryHibernateReason: wakeResult?.state?.reason || _telemetryHibernateState.reason || null,
        timersReset: wakeResult?.accepted === true
      });
      return;
    }
    pruneHangarCommandState();
    if (isHangarDoor && commandId) {
      if (_dispatchedHangarCommandIds.has(commandId)) {
        debugLog(`HANGAR_COMMAND_DUPLICATE_SKIP source=${source} commandId=${commandId}`);
        return;
      }
      _dispatchedHangarCommandIds.set(commandId, Date.now());
      if (source === 'direct-stabilizer-fallback') _directHangarAckCommandIds.set(commandId, Date.now());
      debugLog(`HOMEBASE_CONTROL_DISPATCH source=${source} type=${type} commandId=${commandId} controlId=${command?.controlId || 'door'} state=${command?.state || ''}`);
    }
    if (type === 'cloud_mission_changed') {
      debugLog(`MISSION_CLOUD_KNOCK source=${source} reason=${String(command?.reason || 'app').slice(0, 40)}`);
      requestCloudMissionRefresh('knock');
      return;
    }
    if (type === 'radio_tuning_request') {
      executeRadioRelay(command).then(result => sendHomebaseAck({...result, type:'radio_tuning_ack', commandId:command.commandId, clientId:command.clientId, status:result.ok ? 'ok' : 'error'}));
      return;
    }
    if (type === 'media_control_request') {
      executeMediaRelay(command).then(result => sendHomebaseAck({...result,type:'media_control_ack',commandId:command.commandId,clientId:command.clientId,status:result.ok?'ok':'error'}));
      return;
    }
    if (type === 'desktop_autostart_request') {
      desktopAutostart.launch(command, { simConnected: Boolean(simConnectHandle) }).then(result => sendHomebaseAck({ ...result,
        type: 'desktop_autostart_ack', commandId: command.commandId, clientId: command.clientId,
        autostart: desktopAutostart.wire(Boolean(simConnectHandle)), status: result.ok ? 'ok' : 'error' }));
      return;
    }
    if (type === 'navigation_route_request') {
      executeNavigationRelay(command).then(result => sendHomebaseAck({ ...result,
        type: 'navigation_route_ack', commandId: command.commandId, clientId: command.clientId,
        status: result.ok ? 'ok' : (result.status || 'error') }));
      return;
    }
    if (type === 'mission_voice_playback') {
      try {
        if (!TRACKER_APT_EXECUTION_ENABLED) throw new Error('mission_execution_authority_not_enabled');
        if (command.deviceId === 'pc') throw new Error('desktop_audio_is_local');
        const payload = handleVoiceRelay(trackerVoiceService, command, trackerAudioControl, navigationWarnings, trackerCompanion);
        sendHomebaseAck({ type: 'mission_voice_playback_ack', audioRecipientClientId: command.clientId, commandId: command.commandId, status: 'ok', payload });
      } catch (error) {
        sendHomebaseAck({ type: 'mission_voice_playback_ack', audioRecipientClientId: command.clientId, commandId: command.commandId, status: 'error', error: error.code || error.message });
      }
      return;
    }
    if (handleAlwaysAvailableChecklistCommand(command)) return;
    if (handleAlwaysAvailableHomebaseCommand(command)) return;
    if (typeof _trackerCommandHandler === 'function') {
      try {
        const handled = _trackerCommandHandler(command);
        if (isHangarDoor && handled === false) {
          debugLog(`HANGAR_COMMAND_REJECT commandId=${commandId || 'none'} reason=no-handler-accepted-command`);
          sendHomebaseAck({
            type: controlAckTypeFor(type),
            commandId: commandId || null,
            status: 'error',
            error: 'Der Tracker konnte die Objektsteuerung keinem SimConnect-Handler zuordnen.',
            message: 'Der Tracker konnte die Objektsteuerung keinem SimConnect-Handler zuordnen.'
          });
        }
      } catch (error) {
        debugLog(`COMMAND_DISPATCH_ERROR type=${type || 'unknown'} commandId=${commandId || 'none'} error=${error?.message || error}`);
        if (isHangarDoor) {
          sendHomebaseAck({
            type: controlAckTypeFor(type),
            commandId: commandId || null,
            status: 'error',
            error: error?.message || String(error),
            message: error?.message || String(error)
          });
        }
      }
      return;
    }
    if (isHangarDoor) {
      debugLog(`HANGAR_COMMAND_REJECT commandId=${commandId || 'none'} reason=simconnect-handler-not-ready`);
      sendHomebaseAck({
        type: controlAckTypeFor(type),
        commandId: commandId || null,
        status: 'error',
        error: 'SimConnect ist für die Objektsteuerung noch nicht bereit.',
        message: 'SimConnect ist für die Objektsteuerung noch nicht bereit.'
      });
      return;
    }
    if (handleMissionCommandWithoutSimulator(command)) return;
    if (_pendingTrackerCommands.length >= MAX_PENDING_TRACKER_COMMANDS) _pendingTrackerCommands.shift();
    _pendingTrackerCommands.push(command);
    debugLog(`COMMAND_QUEUE_BUFFERED type=${command?.type || 'unknown'} size=${_pendingTrackerCommands.length}`);
  };
  const handleTrackerMessage = async (raw) => {
    let data = null;
    const rawText = String(raw || '');
    try {
      data = JSON.parse(rawText);
    } catch (error) {
      debugLog(`RELAY_MESSAGE_PARSE_REJECT bytes=${Buffer.byteLength(rawText)} error=${error?.message || error}`);
      return;
    }
    if (data?.trackerCommand?.type === missionTransferCore.TYPE) {
      if (String(data.syncId || '') !== String(syncId) || String(data.pin || '') !== String(pin)) return;
      const received = await missionTransfer.receive(data.trackerCommand);
      if (!received.message) return;
      data = received.message;
    }
    const parseEmbeddedCommand = (candidate) => {
      if (candidate && typeof candidate === 'object') return candidate;
      if (typeof candidate !== 'string' || !candidate.trim()) return null;
      try {
        const parsed = JSON.parse(candidate);
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch (_) {
        return null;
      }
    };
    const target = String(data?.target || '').trim().toLowerCase();
    const embeddedTrackerCommand = parseEmbeddedCommand(data?.trackerCommand);
    const trackerCommand = embeddedTrackerCommand || (target === 'tracker' && !data?.trackerCommand ? data : null);
    const embeddedStabilizerCommand = parseEmbeddedCommand(data?.stabilizerCommand);
    const stabilizerCommand = isHomebaseObjectControlType(embeddedStabilizerCommand?.type)
      ? embeddedStabilizerCommand
      : null;
    const command = trackerCommand || stabilizerCommand;
    if (!command || typeof command !== 'object') return;
    const commandType = String(command?.type || '').trim();
    const commandId = String(command?.commandId || '');
    const envelope = trackerCommand ? 'trackerCommand' : 'stabilizerCommand';
    debugLog(`RELAY_COMMAND_RX envelope=${envelope} target=${target || 'none'} type=${commandType || 'unknown'} commandId=${commandId || 'none'} outerPin=${data?.pin ? 'present' : 'none'} commandPin=${command?.pin ? 'present' : 'none'}`);
    if (data.syncId && String(data.syncId) !== String(syncId)) {
      debugLog(`RELAY_COMMAND_REJECT type=${commandType || 'unknown'} commandId=${commandId || 'none'} reason=sync-id-mismatch`);
      return;
    }
    if (data.pin && String(data.pin) !== String(pin)) {
      debugLog(`RELAY_COMMAND_REJECT type=${commandType || 'unknown'} commandId=${commandId || 'none'} reason=outer-pin-mismatch`);
      return;
    }
    if (command.pin && String(command.pin) !== String(pin)) {
      debugLog(`RELAY_COMMAND_REJECT type=${commandType || 'unknown'} commandId=${commandId || 'none'} reason=command-pin-mismatch`);
      return;
    }
    if (!hasRelayCommandPin(data, command, pin)) {
      debugLog(`RELAY_COMMAND_REJECT type=${commandType || 'unknown'} commandId=${commandId || 'none'} reason=pin-required`);
      return;
    }
    if (['radio_tuning_request','media_control_request','desktop_autostart_request'].includes(commandType) && !require('./tracker-radio-relay').hasRadioPin(data, command, pin)) {
      debugLog(`RELAY_COMMAND_REJECT type=${commandType} commandId=${commandId || 'none'} reason=radio-pin-required`);
      return;
    }
    if (!isTrustedMissionIntentEnvelope(data, command, pin)) {
      debugLog(`RELAY_COMMAND_REJECT type=${commandType} commandId=${commandId || 'none'} reason=mission-intent-pin-required`);
      return;
    }
    if (command.action === 'companion_ideas' && (commandType !== 'mission_voice_playback'
        || target !== 'tracker' || String(data.syncId) !== String(syncId) || !pin || String(command.pin) !== String(pin))) return;
    if (trackerCommand && commandType === 'companion_selection') {
      if (target === 'tracker' && String(data.syncId) === String(syncId)) {
        trackerCompanion?.configure(String(data.syncId), command);
      }
      return;
    }
    if (trackerCommand) {
      const pendingDirect = commandId ? _pendingDirectHangarCommands.get(commandId) : null;
      if (pendingDirect) {
        clearTimeout(pendingDirect);
        _pendingDirectHangarCommands.delete(commandId);
        debugLog(`HANGAR_DIRECT_FALLBACK_CANCEL relay=received commandId=${commandId}`);
      }
      if (isHomebaseObjectControlType(commandType)) {
        debugLog(`HOMEBASE_CONTROL_RELAY_RX type=${commandType} commandId=${commandId || 'none'} controlId=${command?.controlId || 'door'} state=${command?.state || ''} title=${command?.title || command?.objectTitle || ''}`);
        dispatchTrackerCommand(trackerCommand, 'tracker-relay');
        return;
      }
      dispatchTrackerCommand(trackerCommand, 'tracker-relay');
      return;
    }
    if (!commandId) {
      debugLog('HANGAR_DIRECT_FALLBACK_REJECT reason=missing-command-id');
      return;
    }
    if (_pendingDirectHangarCommands.has(commandId) || _dispatchedHangarCommandIds.has(commandId)) return;
    const timer = setTimeout(() => {
      _pendingDirectHangarCommands.delete(commandId);
      dispatchTrackerCommand(stabilizerCommand, 'direct-stabilizer-fallback');
    }, DIRECT_HANGAR_FALLBACK_DELAY_MS);
    _pendingDirectHangarCommands.set(commandId, timer);
    debugLog(`HANGAR_DIRECT_FALLBACK_WAIT commandId=${commandId} delayMs=${DIRECT_HANGAR_FALLBACK_DELAY_MS}`);
  };
  const refreshRelayConnectionState = () => {
    updateEfbState({
      relayConnected: Array.from(_relayStates.values()).some(
        state => state.socket?.readyState === WebSocket.OPEN
      )
    });
  };
  const startSimConnectOnce = () => {
    if (_simStarted) return;
    _simStarted = true;
    connectSimConnect(
      getWs,
      syncId,
      pin,
      setTrackerCommandHandler,
      setTrackerTelemetryWakeHandler,
      setTrackerCommandWakeFilter,
      (commandId) => _directHangarAckCommandIds.has(String(commandId || '')),
      () => _homebaseFallbackCache,
      updateEfbState,
      missionAuthorityManager,
      trackerMissionShadow,
      missionExecutionRuntime,
      trackerCockpitControl,
      missionTransfer,
      cloudAuthoritySnapshot,
      () => homebaseCloudAccess
    );
  };

  function scheduleRelayReconnect(state, reason, delayMs = 5000) {
    if (!state || state.reconnectTimer) return;
    if (reason) trackerWarn(`⚠️  ${state.config.label}-Relay: ${reason}`);
    state.reconnectTimer = setTimeout(() => {
      state.reconnectTimer = null;
      connectRelay(state);
    }, delayMs);
  }

  function connectRelay(state) {
    if (!state || state.socket?.readyState === WebSocket.OPEN || state.socket?.readyState === WebSocket.CONNECTING) return;
    state.attempt += 1;
    trackerLog(`\nVerbinde mit ${state.config.label}-Relay [${state.config.code}]... (Versuch ${state.attempt})`);
    const ws = new WebSocket(state.config.resolvedUrl, { handshakeTimeout: 10000 });
    state.socket = ws;
    let opened = false;
    let openedAt = 0;
    let relayRejectMessage = '';
    let awaitingPong = false;
    let pingInterval = null;
    let trackerStatusInterval = null;
    let trackerStatusStartTimer = null;
    const connectWatchdog = setTimeout(() => {
      if (!opened) {
        trackerWarn("⚠️  WebSocket-Handshake Timeout. Erzwinge Neuverbindung...");
        try { ws.terminate(); } catch (_) {}
      }
    }, 12000);

    const clearWsTimers = () => {
      clearTimeout(connectWatchdog);
      if (pingInterval) {
        clearInterval(pingInterval);
        pingInterval = null;
      }
      if (trackerStatusInterval) {
        clearInterval(trackerStatusInterval);
        trackerStatusInterval = null;
      }
      if (trackerStatusStartTimer) {
        clearTimeout(trackerStatusStartTimer);
        trackerStatusStartTimer = null;
      }
    };

    const sendTrackerStatus = () => {
      if (ws.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify({
        type: 'gps',
        syncId,
        pin,
        trackerStatusOnly: true,
        source: 'tracker',
        status: 'connected',
        trackerVersion: TRACKER_VERSION,
        trackerVersionCode: TRACKER_VERSION_CODE,
        trackerProtocolHello: TRACKER_PROTOCOL_HELLO,
        relaySource: state.config.code,
        telemetryMode: _telemetryHibernateState.mode,
        telemetryHibernateReason: _telemetryHibernateState.reason || null,
        telemetryModeSince: Number(_telemetryHibernateState.since) || null,
        telemetryHibernateSince: _telemetryHibernateState.mode === 'hibernate'
          ? (Number(_telemetryHibernateState.since) || null)
          : null,
        telemetryGroundIdleSince: Number(_telemetryHibernateState.groundIdleSince) || null,
        telemetryIdleForMs: Number(_telemetryHibernateState.idleForMs) || 0,
        telemetryPauseIdleSince: Number(_telemetryHibernateState.pauseIdleSince) || null,
        telemetryPauseForMs: Number(_telemetryHibernateState.pauseForMs) || 0,
        telemetryIntervalMs: _telemetryHibernateState.mode === 'hibernate' ? 5000 : 500,
        telemetryLastPosition: _telemetryHibernateState.mode === 'hibernate' && _lastEfbSnapshot
          ? _lastEfbSnapshot
          : null,
        trackerMissionAuthority: cloudAuthoritySnapshot(),
        trackerAudio: audioSnapshot(),
        trackerRadio: trackerRadioWire(),
        trackerNavigation: cockpitTools.version(),
        trackerDesktopAutostart: desktopAutostart.wire(Boolean(simConnectHandle)),
        sentAt: Date.now()
      }));
    };

    ws.on('open', () => {
      opened = true;
      openedAt = Date.now();
      state.attempt = 0;
      refreshRelayConnectionState();
      clearWsTimers();
      ws.send(JSON.stringify({ type: 'join', syncId, pin, relayRole: 'tracker' }));
      // Knocks sent while the relay was down are lost; read the cloud once.
      requestCloudMissionRefresh('relay-open');
      trackerLog(`📡 ${state.config.label}-Relay [${state.config.code}] verbunden für Pilot-ID: ${syncId}`);
      debugLog(`TRACKER_RELAY_OPEN relay=${state.config.key} version=${TRACKER_PROTOCOL_HELLO.protocolVersion} channel=${TRACKER_RUNTIME_CHANNEL} capabilities=${TRACKER_PROTOCOL_HELLO.payload.capabilities.join(',')}`);
      trackerStatusStartTimer = setTimeout(() => {
        trackerStatusStartTimer = null;
        sendTrackerStatus();
        trackerStatusInterval = setInterval(sendTrackerStatus, 5000);
      }, 250);
      if (homebasePackageService && !_homebaseRemoteCheckScheduled) {
        _homebaseRemoteCheckScheduled = true;
        setTimeout(() => {
          homebasePackageService.checkRemoteAssets({ notify: true }).then((status) => {
            debugLog(`HOMEBASE_ASSET_REMOTE_CHECK available=${status.remoteAvailable} update=${status.updateAvailable} installed=${status.installedVersion || 'none'} remote=${status.remoteVersion || 'none'} error=${status.remoteError || 'none'}`);
          }).catch((error) => {
            debugLog(`HOMEBASE_ASSET_REMOTE_CHECK_ERROR error=${error?.message || error}`);
          });
        }, 1200);
      }
      pingInterval = setInterval(() => {
        try {
          if (ws.readyState !== WebSocket.OPEN) return;
          if (awaitingPong) {
            trackerWarn("⚠️  WebSocket-Ping Timeout. Erzwinge Neuverbindung...");
            try { ws.terminate(); } catch (_) {}
            return;
          }
          awaitingPong = true;
          ws.ping();
        } catch (_) {}
      }, 25000);
      startSimConnectOnce();
    });
    ws.on('pong', () => { awaitingPong = false; });
    ws.on('message', (raw) => {
      // The relay explains a refused join (e.g. wrong PIN) with one error packet
      // before it closes; keep it so the reconnect notice names the reason.
      const text = String(raw || '');
      if (text.length < 2000 && text.includes('"type":"error"')) {
        try {
          const info = JSON.parse(text);
          if (info && info.type === 'error') {
            relayRejectMessage = String(info.message || '').slice(0, 200);
            debugLog(`TRACKER_RELAY_REJECT relay=${state.config.key} message=${relayRejectMessage}`);
            return;
          }
        } catch (_) {}
      }
      return handleTrackerMessage(raw);
    });

    ws.on('error', (err) => {
      trackerError(`❌ ${state.config.label}-Relay-Fehler:`, err.message);
      debugLog(`TRACKER_RELAY_ERROR relay=${state.config.key} opened=${opened ? 'yes' : 'no'} error=${err?.message || err}`);
    });

    ws.on('close', (code, reason) => {
      clearWsTimers();
      if (state.socket === ws) state.socket = null;
      refreshRelayConnectionState();
      const openedForSec = openedAt ? Math.round((Date.now() - openedAt) / 1000) : 0;
      debugLog(`TRACKER_RELAY_CLOSE relay=${state.config.key} code=${code ?? '-'} reason=${String(reason || '').replace(/\s+/g, ' ').slice(0, 80) || '-'} openSec=${openedForSec} otherOpen=${_relayConnected ? 'yes' : 'no'}`);
      if (/falscher pin/i.test(relayRejectMessage)) {
        scheduleRelayReconnect(state, `${relayRejectMessage} Bitte Pilot-ID und PIN im Tracker prüfen. Neuer Versuch in 30 Sekunden...`, 30000);
      } else if (relayRejectMessage) {
        scheduleRelayReconnect(state, `Verbindung abgelehnt: ${relayRejectMessage} Neuer Versuch in 5 Sekunden...`);
      } else {
        scheduleRelayReconnect(state, 'Verbindung getrennt. Neuer Versuch in 5 Sekunden...');
      }
    });
  }

  const checklistCloudStartTimer = setTimeout(() => refreshChecklistLibraryFromCloud('startup'), 600);
  const missionCloudStartTimer = TRACKER_APT_EXECUTION_ENABLED
    ? setTimeout(() => refreshCloudMissionCandidate('startup'), 800)
    : null;
  const missionCloudInterval = TRACKER_APT_EXECUTION_ENABLED
    ? setInterval(() => {
        if (cloudMissionPollDue()) refreshCloudMissionCandidate('interval');
      }, 2500)
    : null;
  if (typeof checklistCloudStartTimer.unref === 'function') checklistCloudStartTimer.unref();
  if (typeof missionCloudStartTimer?.unref === 'function') missionCloudStartTimer.unref();
  if (typeof missionCloudInterval?.unref === 'function') missionCloudInterval.unref();
  startSimConnectOnce();
  for (const state of _relayStates.values()) connectRelay(state);
}

// Only one SimConnect chain may run at a time. Field test 15.11.2026: after the
// simulator was restarted, two chains ran side by side in one tracker process
// (doubled camera/clock/hibernate telemetry, two start-readiness sources), so the
// start gate kept restarting its stillness check until the tracker was restarted.
// Every attempt gets a generation; an older chain neither reconnects nor touches
// shared state, and a handle whose setup failed is closed instead of kept alive.
let simConnectGeneration = 0, simConnectHandle = null, simConnectRetryTimer = null, simConnectLastError = '';
function connectSimConnect(getWs, syncId, pin, setTrackerCommandHandler = null, setTrackerTelemetryWakeHandler = null, setTrackerCommandWakeFilter = null, isDirectHangarAckCommand = null, getHomebaseFallback = null, updateEfbState = null, missionAuthorityManager = null, trackerMissionShadow = null, missionExecutionRuntime = null, trackerCockpitControl = null, missionTransfer = null, getCloudAuthoritySnapshot = null, getHomebaseCloud = null) {
  let independentReadiness = null, readinessGapMonitor = null, openedHandle = null;
  const generation = ++simConnectGeneration;
  const isCurrentChain = () => generation === simConnectGeneration;
  if (simConnectRetryTimer !== null) { clearTimeout(simConnectRetryTimer); simConnectRetryTimer = null; }
  if (simConnectHandle) {
    const stale = simConnectHandle;
    simConnectHandle = null;
    debugLog(`TRACKER_SIMCONNECT_STALE_CLOSE generation=${generation} reason=new-connect`);
    try { stale.close(); } catch (_) {}
  }
  const scheduleSimReconnect = () => {
    if (!isCurrentChain()) return;
    if (simConnectRetryTimer !== null) clearTimeout(simConnectRetryTimer);
    simConnectRetryTimer = setTimeout(() => {
      simConnectRetryTimer = null;
      if (isCurrentChain()) connectSimConnect(getWs, syncId, pin, setTrackerCommandHandler, setTrackerTelemetryWakeHandler, setTrackerCommandWakeFilter, isDirectHangarAckCommand, getHomebaseFallback, updateEfbState, missionAuthorityManager, trackerMissionShadow, missionExecutionRuntime, trackerCockpitControl, missionTransfer, getCloudAuthoritySnapshot, getHomebaseCloud);
    }, 5000);
  };
  // Timers and telemetry readers of this connection, torn down even when setup throws.
  const teardown = [];
  const runTeardown = () => { while (teardown.length) { try { teardown.pop()(); } catch (_) {} } };
  const simTimer = (fn, ms) => { const timer = setInterval(fn, ms); teardown.push(() => clearInterval(timer)); return timer; };
  open('VFR-Multitool-v206', 5)
    .then(({ handle }) => {
      openedHandle = handle;
      if (!isCurrentChain()) {
        debugLog(`TRACKER_SIMCONNECT_STALE_OPEN generation=${generation} current=${simConnectGeneration}`);
        try { handle.close(); } catch (_) {}
        return;
      }
      simConnectHandle = handle;
      simConnectLastError = '';
      debugLog(`TRACKER_SIMCONNECT_OPEN generation=${generation}`);
      const radioTuning = require('./tracker-radio-tuning').createRadioTuning(handle, {SimConnectDataType, SimConnectPeriod, SimConnectConstants, EventFlag});
      if (typeof updateEfbState === 'function') updateEfbState({ simulatorConnected: true, tuneRadio: payload => radioTuning.execute(payload) });
      trackerLog("✈️ MSFS gefunden! Warte auf Positionsdaten...");
      let lastGpsMsg = null;
      let latestGroundTrafficSnapshot = [];
      let missionSimulatorEffects = null;
      const missionSmokeController = createMissionSmokeController(
        handle,
        getWs,
        syncId,
        pin,
        () => independentReadiness?.position() || lastGpsMsg,
        () => latestGroundTrafficSnapshot,
        missionAuthorityManager,
        trackerMissionShadow,
        ack => missionSimulatorEffects?.handleAck?.(ack),
        payloadSnapshot => {
          if (typeof updateEfbState === 'function') updateEfbState({ payloadSnapshot });
        },
        missionTransfer
      );
      if (typeof updateEfbState === 'function') updateEfbState({ readPayload: count => missionSmokeController.refreshPayloadSnapshot(count),
        cleanupLegacyCloudRun: request => missionSmokeController.cleanupExecutionRun(request),
        clearClosedMissionScenes: (missionId, reason) => missionSmokeController.clearClosedMissionScenes(missionId, reason) });
      let payloadSnapshotRefreshPending = false;
      const refreshMissionPayloadSnapshot = () => {
        const execution = missionAuthorityManager?.getExecutionSnapshot?.();
        if (!execution || execution.executionAuthority !== 'tracker' || execution.recipe !== 'apt' || payloadSnapshotRefreshPending) return;
        payloadSnapshotRefreshPending = true;
        missionSmokeController.refreshPayloadSnapshot(12)
          .catch(() => null)
          .finally(() => { payloadSnapshotRefreshPending = false; });
      };
      const payloadSnapshotInterval = simTimer(refreshMissionPayloadSnapshot, 5000);
      refreshMissionPayloadSnapshot();
      missionSimulatorEffects = missionExecutionRuntime?.attachSimulator?.({
        getLivePosition: () => independentReadiness?.position() || lastGpsMsg,
        dispatchCommand: (command, options) => missionSmokeController.dispatchExecutionCommand(command, options),
        syncPayloadBeforeStart: request => missionSmokeController.syncExecutionPayload(request),
        syncPayloadManifestState: request => missionSmokeController.scheduleExecutionPayload(request),
        cancelPayloadSync: reason => missionSmokeController.cancelExecutionPayloadSync(reason),
        cleanupMission: request => missionSmokeController.cleanupExecutionRun(request),
        setAircraftPosition: request => missionSmokeController.setUserAircraftPosition(request)
      }) || null;
      if (missionExecutionRuntime?.enabled) {
        readinessGapMonitor = createReadinessGapMonitor({ log: debugLog, loopDelay: getTrackerLoopDelayProbe() });
        independentReadiness = createStartReadinessSource({
          open, float64Type: SimConnectDataType.FLOAT64, secondPeriod: SimConnectPeriod.SECOND,
          onSample: sample => missionExecutionRuntime.observeStartReadiness(sample), log: debugLog,
          gapMonitor: readinessGapMonitor
        });
      }
      const sendHomebaseAck = (payload = {}) => {
        const ws = getWs();
        if (!ws || ws.readyState !== WebSocket.OPEN) return;
        try {
          const msg = {
            type: 'gps',
            syncId,
            pin,
            trackerVersion: TRACKER_VERSION,
            trackerVersionCode: TRACKER_VERSION_CODE,
            commandAckOnly: true,
            trackerAck: { source: 'tracker', ...payload, at: Date.now() }
          };
          if (typeof isDirectHangarAckCommand === 'function' && isDirectHangarAckCommand(payload?.commandId)) {
            msg.target = 'workbench';
            msg.stabilizerAck = { ...payload, at: Date.now() };
            debugLog(`HANGAR_DIRECT_ACK type=${payload?.type || 'unknown'} commandId=${payload?.commandId || ''}`);
          }
          if (lastGpsMsg && Number.isFinite(Number(lastGpsMsg.lat)) && Number.isFinite(Number(lastGpsMsg.lon))) {
            msg.lat = Number(lastGpsMsg.lat);
            msg.lon = Number(lastGpsMsg.lon);
            msg.alt = Number.isFinite(Number(lastGpsMsg.alt)) ? Number(lastGpsMsg.alt) : 0;
            msg.hdg = Number.isFinite(Number(lastGpsMsg.hdg)) ? Number(lastGpsMsg.hdg) : 0;
          }
          ws.send(JSON.stringify(msg));
          const errorDetails = payload?.status === 'error' ? JSON.stringify({
            error: payload?.error || payload?.message || '',
            failedObjects: Array.isArray(payload?.failedObjects) ? payload.failedObjects.slice(0, 5) : [],
            failedPeople: Array.isArray(payload?.failedPeople) ? payload.failedPeople.slice(0, 3) : []
          }).slice(0, 4000) : '';
          debugLog(`HOMEBASE_ACK type=${payload?.type || 'unknown'} status=${payload?.status || ''} commandId=${payload?.commandId || ''}${errorDetails ? ` details=${errorDetails}` : ''}`);
        } catch (error) {
          debugLog(`HOMEBASE_ACK_ERROR type=${payload?.type || 'unknown'} error=${error?.message || error}`);
        }
      };
      const sendMissionIntentAck = (command = {}, result = {}) => {
        const ws = getWs();
        if (!ws || ws.readyState !== WebSocket.OPEN) return false;
        try {
          const authoritySnapshot = typeof getCloudAuthoritySnapshot === 'function'
            ? getCloudAuthoritySnapshot() : (missionAuthorityManager?.getPublicSnapshot?.() || null);
          const msg = {
            type: 'gps',
            syncId,
            pin,
            trackerVersion: TRACKER_VERSION,
            trackerVersionCode: TRACKER_VERSION_CODE,
            commandAckOnly: true,
            trackerMissionAuthority: authoritySnapshot,
            trackerAck: {
              source: 'tracker',
              type: 'mission_execution_intent_ack',
              commandId: command?.commandId || null,
              missionId: command?.missionId || result?.activeRun?.missionId || result?.releasedRun?.missionId || '',
              runId: command?.runId || result?.activeRun?.runId || result?.releasedRun?.runId || '',
              intent: command?.intent || '',
              ok: result?.ok === true,
              status: result?.status || (result?.ok ? 'ok' : 'error'),
              error: result?.error || '',
              sideEffect: result?.sideEffect === true,
              activeRun: result?.activeRun || authoritySnapshot?.activeRun || null,
              releasedRun: result?.releasedRun || null,
              duplicate: result?.duplicate === true,
              at: Date.now()
            }
          };
          ws.send(JSON.stringify(msg));
          debugLog(`MISSION_RELAY_INTENT_ACK intent=${command?.intent || 'unknown'} status=${msg.trackerAck.status} commandId=${command?.commandId || ''} requestRun=${command?.runId || 'none'} activeRun=${msg.trackerAck.activeRun?.runId || 'none'} revision=${msg.trackerAck.activeRun?.revision || 0} error=${msg.trackerAck.error || 'none'}`);
          return true;
        } catch (error) {
          debugLog(`MISSION_RELAY_INTENT_ACK_ERROR commandId=${command?.commandId || ''} error=${error?.message || error}`);
          return false;
        }
      };
      const homebaseManager = HOMEBASE_ENABLED
        ? createHomebaseObjectManager(handle, {
            sendAck: sendHomebaseAck,
            log: debugLog,
            getLastGps: () => lastGpsMsg,
            extraCapabilities: ['homebase-package-prepare', 'homebase-package-build', 'homebase-package-install', 'homebase-package-rollback', 'homebase-fallback-cache-v1']
          })
        : null;
      let homebaseSceneSignature = '';
      let homebaseFallbackInside = false;
      let homebaseAppAuthorityUntil = 0;
      const sceneMutationTypes = new Set([
        'homebase_v1.preview.set',
        'homebase_v1.preview.clear',
        'homebase_v1.preview.object.add',
        'homebase_v1.preview.object.remove',
        'homebase_v1.preview.object.move',
        'homebase_v1.preview.people.sync'
      ]);
      if (typeof setTrackerCommandWakeFilter === 'function') {
        setTrackerCommandWakeFilter((command) => {
          if (String(command?.type || '') !== 'homebase_v1.crew.set') return '';
          return homebaseManager?.isCrewSceneCurrent(command) ? 'crew-scene-unchanged' : '';
        });
      }
      if (typeof setTrackerCommandHandler === 'function') {
        setTrackerCommandHandler((command) => {
          const type = String(command?.type || '');
          if (type === 'mission_execution_intent') {
            const execute = TRACKER_APT_EXECUTION_ENABLED
              && trackerCockpitControl
              && typeof trackerCockpitControl.submitTrustedIntent === 'function'
              ? trackerCockpitControl.submitTrustedIntent({ ...command, deferEffects: true }, {
                  clientId: String(command?.clientId || 'web-relay').slice(0, 220),
                  role: 'web',
                  appVersion: String(command?.appVersion || 'origin').slice(0, 80),
                  capabilities: ['mission.snapshot.v2', 'mission.intent.v1']
                })
              : Promise.resolve({
                  ok: false,
                  status: 'blocked',
                  error: 'mission_execution_authority_not_enabled',
                  sideEffect: false,
                  activeRun: missionAuthorityManager?.getActiveRun?.() || null
                });
            execute.then(result => {
              if (typeof updateEfbState === 'function') {
                updateEfbState({ missionSnapshot: missionSmokeController.getTrackerMissionStatus() });
              }
              sendMissionIntentAck(command, result);
            }).catch(error => {
              sendMissionIntentAck(command, {
                ok: false,
                status: 'error',
                error: error?.code || error?.message || String(error),
                sideEffect: false,
                activeRun: missionAuthorityManager?.getActiveRun?.() || null
              });
            });
            return true;
          }
          if (sceneMutationTypes.has(type)) {
            homebaseAppAuthorityUntil = Date.now() + 5000;
            if (type === 'homebase_v1.preview.clear') homebaseSceneSignature = '';
            else if (command?.sceneSignature) homebaseSceneSignature = String(command.sceneSignature).slice(0, 96);
          }
          if (homebaseManager?.handleCommand(command)) return true;
          if (!/^mission_/i.test(type) && !['aircraft_var_set', 'aircraft_input_event_set', 'aircraft_payload_get', 'aircraft_payload_set'].includes(type)) return false;
          missionSmokeController.handleCommand(command).then(handled => {
            if (handled && typeof updateEfbState === 'function') {
              updateEfbState({ missionSnapshot: missionSmokeController.getTrackerMissionStatus() });
            }
          }).catch(error => sendHomebaseAck({ type: controlAckTypeFor(type), commandId: command?.commandId || null, status: 'error', error: error.message }));
          return true;
        });
      }

      const applyHomebaseFallback = (position) => {
        if (!homebaseManager || typeof getHomebaseFallback !== 'function' || Date.now() < homebaseAppAuthorityUntil) return;
        const homebaseCloud = typeof getHomebaseCloud === 'function' ? getHomebaseCloud() : null;
        // Beim Start erst den Cloud-Abruf abwarten (max. 8 s), sonst wird der alte
        // Zwischenspeicher gebaut und kurz danach durch den Cloud-Stand ersetzt.
        if (homebaseCloud && !homebaseCloud.initialSettled()) return;
        const cache = getHomebaseFallback();
        if (!cache) return;
        const shouldBeActive = fallbackShouldBeActive(cache, position, homebaseFallbackInside);
        if (shouldBeActive && homebaseCloud?.suppressed()) {
          // Workbench "Live-Ergaenzungen entfernen": bis zum Verlassen des Radius aus.
          homebaseFallbackInside = true;
          if (homebaseSceneSignature !== cache.sceneSignature) return;
          homebaseSceneSignature = '';
          homebaseManager.handleCommand({ type: 'homebase_v1.preview.clear', commandId: `homebase-fallback-suppress-${Date.now()}` });
          debugLog(`HOMEBASE_FALLBACK_SUPPRESSED signature=${cache.sceneSignature}`);
          return;
        }
        if (shouldBeActive) {
          homebaseFallbackInside = true;
          if (homebaseSceneSignature === cache.sceneSignature) return;
          const commandId = `homebase-fallback-${Date.now()}`;
          // Objekte stehen schon genau so (z. B. nach Workbench-Bearbeitung und
          // Speichern): Stand uebernehmen, nur Personen/Wege schonend angleichen.
          if (homebaseSceneSignature && typeof homebaseManager.previewObjectsMatch === 'function'
              && homebaseManager.previewObjectsMatch(cache.objects)) {
            homebaseSceneSignature = cache.sceneSignature;
            homebaseManager.handleCommand({
              type: 'homebase_v1.preview.people.sync',
              commandId,
              people: cache.people,
              navigation: cache.navigation,
              sceneSignature: cache.sceneSignature
            });
            debugLog(`HOMEBASE_FALLBACK_ADOPT signature=${cache.sceneSignature} objects=${cache.objects.length} people=${cache.people.length}`);
            return;
          }
          homebaseSceneSignature = cache.sceneSignature;
          homebaseManager.handleCommand({
            type: 'homebase_v1.preview.set',
            commandId,
            objects: cache.objects,
            people: cache.people,
            navigation: cache.navigation,
            controlStates: cache.controlStates,
            sceneSignature: cache.sceneSignature
          });
          homebaseManager.handleCommand({
            type: 'homebase_v1.door_automation.set',
            commandId: `${commandId}-doors`,
            enabled: cache.doorAutomationEnabled !== false,
            resetManualOverrides: false
          });
          debugLog(`HOMEBASE_FALLBACK_APPLY signature=${cache.sceneSignature} objects=${cache.objects.length} people=${cache.people.length}`);
          return;
        }
        homebaseFallbackInside = false;
        homebaseCloud?.clearSuppression();
        if (homebaseSceneSignature !== cache.sceneSignature) return;
        homebaseSceneSignature = '';
        homebaseManager.handleCommand({ type: 'homebase_v1.preview.clear', commandId: `homebase-fallback-clear-${Date.now()}` });
        debugLog(`HOMEBASE_FALLBACK_CLEAR signature=${cache.sceneSignature}`);
      };

      // Crew-Szene aus der Cloud: nur bei Aenderung an den Object-Manager (der
      // erkennt unveraenderte Crew-Szenen zusaetzlich selbst).
      let homebaseCrewSignature = null;
      const applyHomebaseCrew = (position) => {
        const crew = typeof getHomebaseCloud === 'function' ? getHomebaseCloud()?.crew : null;
        if (!homebaseManager || !crew) return;
        const objects = crew.sceneFor(position);
        if (!Array.isArray(objects)) return;
        const signature = JSON.stringify(objects);
        if (signature === homebaseCrewSignature) return;
        homebaseCrewSignature = signature;
        homebaseManager.handleCommand({ type: 'homebase_v1.crew.set', commandId: `homebase-crew-${Date.now()}`, objects });
        debugLog(`HOMEBASE_CREW_APPLY objects=${objects.length} group=${crew.publicState().groupName || '-'}`);
      };

      let lastSent = 0;
      let lastFlightLog = 0;
      const telemetryConnectedAt = Date.now();
      let lastTelemetrySourceAt = 0;
      let lastTelemetryProcessingMs = 0;
      let lastTelemetryReadErrorKey = '', lastTelemetryReadErrorAt = 0;
      let telemetryDiagnosticAt = Date.now();
      let telemetryDiagnosticLoggedAt = 0;
      const telemetryDiagnosticTimer = simTimer(() => {
        const at = Date.now();
        const loopLagMs = Math.max(0, at - telemetryDiagnosticAt - 1000);
        telemetryDiagnosticAt = at;
        const sourceGapMs = Math.max(0, at - (lastTelemetrySourceAt || telemetryConnectedAt));
        const unexpectedSourceGap = sourceGapMs >= 2500 && runtimeState.simRunning !== 0 && !runtimeState.pauseFlags;
        if ((loopLagMs >= 500 || unexpectedSourceGap || lastTelemetryProcessingMs >= 100)
            && at - telemetryDiagnosticLoggedAt >= 10000) {
          telemetryDiagnosticLoggedAt = at;
          const socket = getWs();
          debugLog(`TRACKER_TELEMETRY_DELAY loopLagMs=${loopLagMs} sourceGapMs=${sourceGapMs} processingMs=${lastTelemetryProcessingMs} relayQueuedBytes=${Number(socket?.bufferedAmount || 0)} simRunning=${runtimeState.simRunning} pauseFlags=${runtimeState.pauseFlags || 0}`);
        }
      }, 1000);
      telemetryDiagnosticTimer.unref?.();
      // Der Relay- und UI-Vertrag arbeitet mit 2 Hz. Eine dichtere Uebertragung
      // erhoeht nur Request-/Ingress-Last und liefert dem Browser keine
      // zusaetzlichen nutzbaren Frames.
      const SEND_INTERVAL_MS = 500;
      const GPS_SOURCE_INTERVAL_FRAMES = 3;
      const TRAFFIC_POLL_MS = 5000;
      const DEF_ID = 206;
      const REQ_ID = 206;
      const SLEW_DEF_ID = 209;
      const SLEW_REQ_ID = 209;
      const EVT_PAUSE_EX1 = 910;
      const EVT_PAUSE = 911;
      const EVT_SIM_START = 912;
      const EVT_SIM_STOP = 913;
      const EVT_POSITION_CHANGED = 914;
      const EVT_FLIGHT_LOADED = 915;
      const SYS_REQ_SIM = 920;
      const SYS_REQ_DIALOG = 921;
      const telemetryHibernateController = createTelemetryHibernateController();
      let currentTelemetryHibernateState = disconnectedTelemetryHibernateState();
      const wakeTelemetryFromSource = ({ reason = 'app-interaction', command = null, source = 'tracker-runtime' } = {}) => {
        const previousMode = currentTelemetryHibernateState.mode;
        const previousReason = currentTelemetryHibernateState.reason || '';
        const result = telemetryHibernateController.wake({ now: Date.now(), reason });
        currentTelemetryHibernateState = result.state;
        if (typeof updateEfbState === 'function') {
          updateEfbState({
            simulatorConnected: true,
            telemetryHibernate: currentTelemetryHibernateState
          });
        }
        debugLog(`TRACKER_TELEMETRY_WAKE source=${source} command=${command?.type || 'explicit'} accepted=${result.accepted === true} from=${previousMode}:${previousReason || 'none'} to=${currentTelemetryHibernateState.mode}:${currentTelemetryHibernateState.reason || 'none'} reason=${reason} blocked=${result.blockedReason || 'none'}`);
        return result;
      };
      if (typeof setTrackerTelemetryWakeHandler === 'function') {
        setTrackerTelemetryWakeHandler(({ reason = 'app-interaction', command = null, source = 'tracker-relay' } = {}) => {
          return wakeTelemetryFromSource({ reason, command, source });
        });
      }

      const runtimeState = {
        pauseFlags: 0,
        pauseFlagsUpdatedAt: 0,
        simRunning: null,
        dialogMode: 0,
        lastPositionChangedAt: 0,
        lastFlightLoadedAt: 0
      };
      const isInMenuOrMap = () => (runtimeState.simRunning === 0) || (runtimeState.dialogMode === 1);
      const requestRuntimeStates = () => {
        try { handle.requestSystemState(SYS_REQ_SIM, 'Sim'); } catch (_) {}
        try { handle.requestSystemState(SYS_REQ_DIALOG, 'DialogMode'); } catch (_) {}
      };

      const subscribeSystemEventSafe = (evtId, name) => {
        try {
          const hr = handle.subscribeToSystemEvent(evtId, name);
          if (typeof hr === 'number' && hr < 0) {
            trackerWarn(`ℹ️ SystemEvent nicht verfuegbar: ${name}`);
          }
        } catch (e) {
          trackerWarn(`ℹ️ SystemEvent Fehler (${name}): ${e?.message || e}`);
        }
      };
      subscribeSystemEventSafe(EVT_PAUSE_EX1, 'Pause_EX1');
      subscribeSystemEventSafe(EVT_PAUSE, 'Pause');
      subscribeSystemEventSafe(EVT_SIM_START, 'SimStart');
      subscribeSystemEventSafe(EVT_SIM_STOP, 'SimStop');
      subscribeSystemEventSafe(EVT_POSITION_CHANGED, 'PositionChanged');
      subscribeSystemEventSafe(EVT_FLIGHT_LOADED, 'FlightLoaded');
      requestRuntimeStates();
      const runtimePollInterval = simTimer(requestRuntimeStates, 3000);

      handle.on('eventEx1', (recvEventEx1) => {
        if (recvEventEx1.clientEventId === EVT_PAUSE_EX1) {
          const flags = Number(recvEventEx1?.data?.[0] || 0);
          runtimeState.pauseFlags = Number.isFinite(flags) ? flags : 0;
          runtimeState.pauseFlagsUpdatedAt = Date.now();
          if (runtimeState.pauseFlags === 0) {
            wakeTelemetryFromSource({ reason: 'sim-pause-ended', source: 'sim-event:Pause_EX1' });
          }
        }
      });

      handle.on('event', (recvEvent) => {
        switch (recvEvent.clientEventId) {
          case EVT_PAUSE:
            runtimeState.pauseFlags = Number(recvEvent.data) ? 1 : 0;
            runtimeState.pauseFlagsUpdatedAt = Date.now();
            if (runtimeState.pauseFlags === 0) {
              wakeTelemetryFromSource({ reason: 'sim-pause-ended', source: 'sim-event:Pause' });
            }
            break;
          case EVT_SIM_START:
            runtimeState.simRunning = 1;
            runtimeState.pauseFlags = 0;
            runtimeState.pauseFlagsUpdatedAt = Date.now();
            wakeTelemetryFromSource({ reason: 'sim-start', source: 'sim-event:SimStart' });
            break;
          case EVT_SIM_STOP:
            runtimeState.simRunning = 0;
            trackerCompanion?.disconnect();
            trackerFreeFlight?.simStopped(() => runtimeState.simRunning === 0);
            break;
          case EVT_POSITION_CHANGED:
            runtimeState.lastPositionChangedAt = Date.now();
            runtimeState.pauseFlags = 0;
            runtimeState.pauseFlagsUpdatedAt = runtimeState.lastPositionChangedAt;
            wakeTelemetryFromSource({ reason: 'sim-position-changed', source: 'sim-event:PositionChanged' });
            break;
          default:
            break;
        }
      });

      handle.on('eventFilename', (recvEventFilename) => {
        if (recvEventFilename.clientEventId === EVT_FLIGHT_LOADED) {
          runtimeState.lastFlightLoadedAt = Date.now();
          runtimeState.pauseFlags = 0;
          runtimeState.pauseFlagsUpdatedAt = runtimeState.lastFlightLoadedAt;
          wakeTelemetryFromSource({ reason: 'sim-flight-loaded', source: 'sim-event:FlightLoaded' });
        }
      });

      handle.on('systemState', (recvState) => {
        if (recvState.requestID === SYS_REQ_SIM) {
          runtimeState.simRunning = Number(recvState.dataInteger) ? 1 : 0;
        } else if (recvState.requestID === SYS_REQ_DIALOG) {
          runtimeState.dialogMode = Number(recvState.dataInteger) ? 1 : 0;
        }
      });

      const slewTelemetry = createSlewTelemetry({ handle, definitionId: SLEW_DEF_ID,
        requestId: SLEW_REQ_ID, int32Type: SimConnectDataType.INT32,
        period: SimConnectPeriod.VISUAL_FRAME, intervalFrames: GPS_SOURCE_INTERVAL_FRAMES,
        log: debugLog });
      const aircraftIdentity = createAircraftIdentity({ handle, definitionId: 212, requestId: 212,
        stringType256: SimConnectDataType.STRING256, stringType32: SimConnectDataType.STRING32,
        period: SimConnectPeriod.SECOND, log: debugLog,
        onChange: identity => trackerCrewPresence?.setAircraft(identity) });
      const cameraTelemetry = createCameraTelemetry({ handle, definitionId: 211, requestId: 211,
        int32Type: SimConnectDataType.INT32, period: SimConnectPeriod.VISUAL_FRAME,
        intervalFrames: GPS_SOURCE_INTERVAL_FRAMES, log: debugLog });
      const clockTelemetry = createClockTelemetry({handle, definitionId: 210,
        requestId: 210, float64Type: SimConnectDataType.FLOAT64,
        period: SimConnectPeriod.VISUAL_FRAME, intervalFrames: GPS_SOURCE_INTERVAL_FRAMES,
        log: debugLog});
      // Extra weather values for SIM_WEATHER, each in its own definition (ids 230-239).
      let lastPaxWeatherFactsKey = '';
      const weatherExtraTelemetry = createWeatherExtraTelemetry({ handle, firstId: 230,
        float64Type: SimConnectDataType.FLOAT64, period: SimConnectPeriod.SECOND, log: debugLog });
      // Vergaservorwärmung und Motorart für die Erinnerung des Fluglehrers, ebenfalls einzeln abgefragt (ids 240-242).
      const carbIcingTelemetry = createWeatherExtraTelemetry({ handle, firstId: 240, vars: CARB_ICING_VARS,
        float64Type: SimConnectDataType.FLOAT64, period: SimConnectPeriod.SECOND, log: debugLog });
      // Klappen, Fahrwerk und Autopilot für den Fluglehrer, ebenfalls einzeln (ids 250-255).
      const leverTelemetry = createWeatherExtraTelemetry({ handle, firstId: 250, vars: LEVER_VARS,
        float64Type: SimConnectDataType.FLOAT64, period: SimConnectPeriod.SECOND, log: debugLog });
      const aircraftLevers = createAircraftLevers({ log: debugLog });
      teardown.push(() => weatherExtraTelemetry.dispose(), () => carbIcingTelemetry.dispose(), () => leverTelemetry.dispose());
      // MSFS has neither AMBIENT TURBULENCE nor AMBIENT WIND GUST (User 04.12.2026): turbulence
      // is derived from fast G and vertical-wind swings, gusts from the wind of the last 15 s,
      // so the pax measures what the pilot feels (also on a motion platform).
      const turbulenceGust = createTurbulenceGustTracker();
      teardown.push(() => slewTelemetry.dispose(), () => clockTelemetry.dispose(),
        () => cameraTelemetry.dispose(), () => aircraftIdentity.dispose());
      const gpsDefinitionSends = new Map();
      const onGpsDefinitionException = recv => {
        const field = gpsDefinitionSends.get(recv?.sendId);
        if (!field) return;
        // A variable the simulator rejects is not part of the data packet. Drop it from the
        // read order, otherwise every later field reads its neighbour's value (04.12.2026:
        // turbulence read the simulator clock, parking brake read fuel weight per gallon).
        const position = simVarOrder.findIndex(entry => entry.key === field.key);
        const dropped = position >= 0 && simVarOrder[position].required !== true;
        if (dropped) simVarOrder.splice(position, 1);
        debugLog(`TRACKER_GPS_DEFINITION_ERROR data=${JSON.stringify({
          ...field, sendId: recv.sendId, error: recv.exceptionName || recv.exception,
          index: recv.index ?? null, dropped })}`);
      };
      handle.on('exception', onGpsDefinitionException);
      const simVarOrder = [];
      let shortReadWarned = false;
      const addRequiredVar = (name, units, key) => {
        const hr = handle.addToDataDefinition(DEF_ID, name, units, SimConnectDataType.FLOAT64);
        gpsDefinitionSends.set(hr, { name, units, key });
        if (typeof hr === 'number' && hr < 0) throw new Error(`SimVar nicht verfuegbar: ${name}`);
        simVarOrder.push({ key, required: true });
      };
      const addOptionalVar = (name, units, key) => {
        const hr = handle.addToDataDefinition(DEF_ID, name, units, SimConnectDataType.FLOAT64);
        gpsDefinitionSends.set(hr, { name, units, key });
        if (typeof hr === 'number' && hr < 0) {
          trackerWarn(`ℹ️ Optionaler SimVar nicht verfuegbar: ${name}`);
          return;
        }
        simVarOrder.push({ key, required: false, name });
      };

      addRequiredVar('PLANE LATITUDE', 'degrees', 'lat');
      addRequiredVar('PLANE LONGITUDE', 'degrees', 'lon');
      addRequiredVar('PLANE ALTITUDE', 'feet', 'alt');
      addRequiredVar('PLANE HEADING DEGREES TRUE', 'degrees', 'hdg');
      addRequiredVar('PLANE ALT ABOVE GROUND', 'feet', 'agl');
      addRequiredVar('PLANE BANK DEGREES', 'degrees', 'bank');
      addRequiredVar('G FORCE', 'GForce', 'gForce');
      addRequiredVar('VERTICAL SPEED', 'feet per minute', 'vsFpm');
      addRequiredVar('GENERAL ENG RPM:1', 'rpm', 'engRpm');
      addRequiredVar('SIM ON GROUND', 'Bool', 'onGround');
      addRequiredVar('PLANE TOUCHDOWN NORMAL VELOCITY', 'feet per second', 'touchdownFps');
      addRequiredVar('AMBIENT WIND VELOCITY', 'knots', 'windKts');
      addRequiredVar('AMBIENT WIND DIRECTION', 'degrees', 'windDeg');
      addRequiredVar('AMBIENT TEMPERATURE', 'celsius', 'tempC');
      addRequiredVar('AMBIENT VISIBILITY', 'meters', 'visMeters');
      addRequiredVar('INCIDENCE ALPHA', 'degrees', 'aoaDeg');
      addRequiredVar('STALL WARNING', 'Bool', 'stallState');
      // Wetter-Zusatzwerte (optional je nach SimConnect/Sim-Version)
      addOptionalVar('AIRSPEED INDICATED', 'knots', 'iasKts');
      addOptionalVar('PRESSURE ALTITUDE', 'feet', 'pressureAltitudeFt');
      addOptionalVar('PLANE PITCH DEGREES', 'degrees', 'pitchDeg');
      addOptionalVar('GROUND VELOCITY', 'knots', 'groundSpeedKts');
      addOptionalVar('AMBIENT PRECIP STATE', 'Enum', 'precipState');
      addOptionalVar('AMBIENT PRECIP RATE', 'millimeters of water', 'precipRateRaw');
      addOptionalVar('AMBIENT IN CLOUD', 'Bool', 'inCloud');
      // Retain the old packet layout only for comparison diagnostics.
      // Mission authority uses the independent INT32 request below.
      addOptionalVar('IS SLEW ACTIVE', 'Bool', 'slewActive');
      addOptionalVar('ABSOLUTE TIME', 'seconds', 'simAbsoluteTimeSeconds');
      addOptionalVar('LOCAL TIME', 'seconds', 'simLocalTimeSeconds');
      addOptionalVar('SIMULATION RATE', 'number', 'simulationRate');
      addOptionalVar('BRAKE PARKING POSITION', 'Bool', 'parkingBrake');
      addOptionalVar('TOTAL WEIGHT', 'pounds', 'totalWeightLbs');
      addOptionalVar('EMPTY WEIGHT', 'pounds', 'emptyWeightLbs');
      addOptionalVar('FUEL TOTAL QUANTITY WEIGHT', 'pounds', 'fuelWeightLbs');
      addOptionalVar('FUEL WEIGHT PER GALLON', 'pounds', 'fuelWeightPerGallonLbs');
      PA24_FUEL_TANK_LVARS.forEach((tank) => addOptionalVar(tank.name, 'number', tank.key));
      addOptionalVar('PAYLOAD STATION COUNT', 'number', 'payloadStationCount');
      // Last on purpose: if a simulator rejects it, no earlier field moves.
      addOptionalVar('AIRCRAFT WIND Y', 'knots', 'windYKts');
      // Piste oder Rollweg fuer den Pax-Lagezettel (User 04.12.2026); ebenfalls am Ende.
      addOptionalVar('ON ANY RUNWAY', 'Bool', 'onAnyRunway');
      // Pax-Aufgaben (v706): Tankgroesse und linker/rechter Tank; am Ende, damit kein frueheres Feld rutscht.
      addOptionalVar('FUEL TOTAL CAPACITY', 'gallons', 'fuelCapacityGal');
      addOptionalVar('FUEL LEFT QUANTITY', 'gallons', 'fuelLeftGal');
      addOptionalVar('FUEL RIGHT QUANTITY', 'gallons', 'fuelRightGal');
      addOptionalVar('FUEL LEFT CAPACITY', 'gallons', 'fuelLeftCapacityGal');
      addOptionalVar('FUEL RIGHT CAPACITY', 'gallons', 'fuelRightCapacityGal');
      // Diagnose A2A Accu-Sim 2.0 (Aerostar 600, Legacy RG550): Kandidaten nur fuers Log FUEL_A2A_DIAG.
      A2A_FUEL_DIAG_LVARS.forEach((tank) => addOptionalVar(tank.name, 'number', tank.key));
      addOptionalVar('PLANE TOUCHDOWN LATITUDE', 'degrees', 'touchdownLat');
      addOptionalVar('PLANE TOUCHDOWN LONGITUDE', 'degrees', 'touchdownLon');
      // Angezeigte Hoehe (Hoehenmesser nach QNH) fuer den Freiflug-Passagier (Umbauplan §23.8); am Ende,
      // lehnt ein Sim sie ab, rutscht kein frueheres Feld. Rueckfall bleibt PLANE ALTITUDE.
      addOptionalVar('INDICATED ALTITUDE', 'feet', 'indicatedAltFt');
      // Missweisender Kurs fuer die Flugschule (docs/Training Fluglehrer Plan.md §5); ebenfalls am Ende.
      addOptionalVar('PLANE HEADING DEGREES MAGNETIC', 'degrees', 'hdgMagDeg');
      const lookupLandingRunway = require('./tracker-landing-runways.js').createRunwayLookup(handle);
      const landingTouch = require('./tracker-landing-touch.js').createLandingTouch();
      teardown.push(lookupLandingRunway.dispose);

      handle.requestDataOnSimObject(
        REQ_ID,
        DEF_ID,
        0,
        SimConnectPeriod.VISUAL_FRAME,
        0,
        0,
        GPS_SOURCE_INTERVAL_FRAMES,
        0
      );

      handle.on('simObjectData', (recv) => {
        if (recv.requestID === REQ_ID) {
          const now = Date.now();
          lastTelemetrySourceAt = now;
          // Concrete SimConnect ID of the own aircraft (e.g. 540672); the request
          // selector USER=0 is not the ID that appears in traffic lists.
          if (Number(recv.objectID) > 0) ownObjectId = Number(recv.objectID);
          readinessGapMonitor?.noteMainTelemetry();
          {
            const telemetryProcessingStarted = process.hrtime.bigint();
            try {
              const readFn = typeof recv.data.readFloat64 === 'function'
                ? () => recv.data.readFloat64()
                : (typeof recv.data.readDouble === 'function' ? () => recv.data.readDouble() : null);
              if (!readFn) return;

              const raw = {};
              for (const entry of simVarOrder) raw[entry.key] = null;
              let readCount = 0;
              for (const entry of simVarOrder) {
                try {
                  raw[entry.key] = readFn();
                  readCount += 1;
                } catch (readErr) {
                  if (!shortReadWarned) {
                    shortReadWarned = true;
                    trackerWarn(
                      `ℹ️ SimConnect liefert kuerzeres Paket als erwartet (${readCount}/${simVarOrder.length} Werte). ` +
                      `Optionale Wetterwerte werden fuer diese Session deaktiviert.`
                    );
                  }
                  // Sobald der Buffer zu Ende ist, restliche optionale Felder null lassen.
                  // Bei required-Feldern brechen wir den Tick sauber ab.
                  if (entry.required) throw readErr;
                  break;
                }
              }

              const clockSample = clockTelemetry.diagnose(raw, now);
              raw.simAbsoluteTimeSeconds = clockSample.simAbsoluteTimeSeconds;
              raw.simLocalTimeSeconds = clockSample.simLocalTimeSeconds;
              raw.simulationRate = clockSample.simulationRate;
              const lat = raw.lat;
              const lon = raw.lon;
              const alt = raw.alt;
              const hdg = raw.hdg;
              const agl = raw.agl;
              const bank = raw.bank;
              const gForce = raw.gForce;
              const vsFpm = raw.vsFpm;
              const engRpm = raw.engRpm;
              const onGround = raw.onGround;
              const touchdownFps = raw.touchdownFps;
              const windKts = raw.windKts;
              const windDeg = raw.windDeg;
              const tempC = raw.tempC;
              const visMeters = raw.visMeters;
              const aoaDeg = raw.aoaDeg;
              const stallState = raw.stallState;
              const iasKts = raw.iasKts;
              const pitchDeg = raw.pitchDeg;
              const groundSpeedKts = raw.groundSpeedKts;
              const precipitation = precipitationCore.observe(raw);
              const inCloud = raw.inCloud;
              const slew = slewTelemetry.diagnose(raw.slewActive, now);
              // IS PAUSED / SIM IS PAUSED do not exist in MSFS; pause comes from the Pause events.
              // undefined (not null): resolveSimPausedState would read null as "not paused".
              const simPausedA = undefined;
              const simPausedB = undefined;
              const parkingBrake = raw.parkingBrake;
              const totalWeightLbs = raw.totalWeightLbs;
              const emptyWeightLbs = raw.emptyWeightLbs;
              const fuelData = resolveFuelWeightData(
                raw.fuelWeightLbs,
                raw.fuelWeightPerGallonLbs,
                raw,
                missionSmokeController.getPayloadAdapter() === 'pa24_accusim'
              );
              if (now - (runtimeState.a2aFuelDiagAt || 0) >= A2A_FUEL_DIAG_INTERVAL_MS) {
                const fuelDiag = a2aFuelDiagLine(raw);
                if (fuelDiag) { runtimeState.a2aFuelDiagAt = now; debugLog(`${fuelDiag} adapter=${missionSmokeController.getPayloadAdapter() || '-'}`); }
              }
              const payloadStationCount = raw.payloadStationCount;
              const payloadWeightLbs = (Number.isFinite(totalWeightLbs) && Number.isFinite(emptyWeightLbs))
                ? (totalWeightLbs - emptyWeightLbs)
                : null;
              const simPaused = resolveSimPausedState({
                now,
                simPausedA,
                simPausedB,
                pauseFlags: runtimeState.pauseFlags,
                pauseFlagsUpdatedAt: runtimeState.pauseFlagsUpdatedAt
              });
              const inMenuOrMap = isInMenuOrMap();
              const derivedMotion = turbulenceGust.observe({ t: now, gForce, windYKts: raw.windYKts, windKts,
                onGround: onGround === 1 || onGround === true, bankDeg: bank, paused: simPaused === true });
              const turbulencePct = derivedMotion.turbulencePct;
              const windGustKts = derivedMotion.windGustKts;
              environmentDiagnostics.observe({observedAt:now,weatherPreset:trackerCockpitControl?.weatherPreset?.()||null,
                simAbsoluteTimeSeconds:raw.simAbsoluteTimeSeconds,simLocalTimeSeconds:raw.simLocalTimeSeconds,
                simulationRate:raw.simulationRate,simPaused,inMenuOrMap:runtimeState.simRunning === 0,
                lat,lon,mslFt:alt,tempC:raw.tempC,windKts:raw.windKts,
                visKm:Number.isFinite(raw.visMeters)?raw.visMeters/1000:null,precipState:raw.precipState},
                {hasMission:!!missionAuthorityManager?.getActiveRun?.()});
              try {
                weatherDiagnostics.observe({ lat, lon, altFt: alt, aglFt: agl, onGround: onGround === 1 || onGround === true ? true : (onGround === 0 || onGround === false ? false : null),
                  visMeters: raw.visMeters, inCloud: Number.isFinite(raw.inCloud) ? raw.inCloud > 0.5 : null,
                  precipState: precipitation.precipState, precipLabel: precipitation.precipLabel, precipRateRaw: precipitation.precipRateRaw,
                  tempC: raw.tempC, windKts: raw.windKts, windDeg: raw.windDeg, windGustKts, turbulencePct,
                  weatherPreset: trackerCockpitControl?.weatherPreset?.() || null, hasMission: !!missionAuthorityManager?.getActiveRun?.(),
                  inMenu: runtimeState.simRunning !== 1 || inMenuOrMap === true,
                  extra: weatherExtraTelemetry.snapshot(now) });
              } catch (_) {}
              let carbIcingRisk = null;
              try {
                carbIcingRisk = onGround === 1 || onGround === true ? null : carbIcing.observe({ extra: carbIcingTelemetry.snapshot(now), tempC: raw.tempC, aglFt: agl,
                  inCloud: Number.isFinite(raw.inCloud) ? raw.inCloud > 0.5 : null, precipActive: precipitation.precipActive,
                  metar: weatherDiagnostics.metarNear({ lat, lon }), now });
              } catch (_) {}
              let levers = null;
              try {
                levers = aircraftLevers.observe({ extra: leverTelemetry.snapshot(now), onGround: Boolean(onGround),
                  surfaceType: weatherExtraTelemetry.snapshot(now).surfaceType,
                  parkingBrake: Number.isFinite(parkingBrake) ? parkingBrake > 0.5 : null, now });
              } catch (_) {}
              // Belegte Zusatzfakten fuer die Pax-Wetterzeile: Schnee/Eis/nass unter dem Flugzeug, nur aus
              // Sim-Werten (User 09./10.12.2026). Leer, wenn nichts belegt ist.
              let paxWeatherFactsText = '';
              try {
                const facts = paxWeatherFacts({ onGround: onGround === 1 || onGround === true,
                  extra: weatherExtraTelemetry.snapshot(now) });
                paxWeatherFactsText = facts.text;
                const factsKey = String(facts.text);
                if (factsKey !== lastPaxWeatherFactsKey) {
                  lastPaxWeatherFactsKey = factsKey;
                  debugLog(`PAX_WEATHER_FACTS ground=${facts.ground} chars=${facts.text.length}`);
                }
              } catch (_) {}
              // DialogMode also means an open cockpit EFB. Use explicit camera
              // menu/loading states alongside SimStop, never DialogMode alone.
              const cameraState = cameraTelemetry.snapshot();
              const missionTelemetryInMenu = runtimeState.simRunning !== 1
                || [9, 10, 11, 12, 13, 14, 19, 27, 29, 30, 33].includes(cameraState);

              const ws = getWs();
              currentTelemetryHibernateState = telemetryHibernateController.update({
                now,
                lat,
                lon,
                onGround,
                groundSpeedKts,
                paused: simPaused,
                menuDetected: missionTelemetryInMenu
              });
              const validPosition = currentTelemetryHibernateState.validPosition;
              if (missionTelemetryInMenu || !validPosition) trackerCompanion?.pause();
              if (isCurrentChain() && simConnectHandle === handle) {
              const landingSample = {
                observedAt: now, lat, lon, simPaused,
                onGround: onGround === 1 || onGround === true ? true : (onGround === 0 || onGround === false ? false : null),
                inMenuOrMap: missionTelemetryInMenu || !validPosition, slewActive: slew.active,
                touchdownLat: raw.touchdownLat, touchdownLon: raw.touchdownLon, touchdownFps
              };
              trackerFreeFlight?.observeLanding(landingSample, lookupLandingRunway);
              landingTouch.observe(landingSample, lookupLandingRunway);
              }
              if (missionExecutionRuntime?.enabled) {
                missionExecutionRuntime.observeMotionTelemetry?.({ observedAt: now,
                  gForce, bankDeg: bank, vsFpm, pitchDeg, simPaused, inMenuOrMap: missionTelemetryInMenu });
              }
              if (!validPosition && missionExecutionRuntime?.enabled
                  && now - lastSent >= SEND_INTERVAL_MS) {
                lastSent = now;
                missionExecutionRuntime.observeTelemetry({ observedAt: now, simPaused, inMenuOrMap: missionTelemetryInMenu, simRunning: runtimeState.simRunning, cameraState });
              }

              if (validPosition) {
                ownLat = lat; ownLon = lon; ownAltFt = alt; // für Traffic-Eigenfilter
                lastGpsMsg = { lat, lon, alt: Math.round(alt), hdg: Math.round(hdg) };

                if (typeof updateEfbState === 'function') {
                  updateEfbState({
                    simulatorConnected: true,
                    telemetryHibernate: currentTelemetryHibernateState,
                    localOnly: now - lastSent < SEND_INTERVAL_MS,
                    snapshot: {
                      traffic: withCrewTraffic(latestEfbTrafficSnapshot, latestEfbTrafficAt || now),
                      trafficAt: latestEfbTrafficAt || now,
                      capturedAt: now,
                      lat,
                      lon,
                      alt: Math.round(alt),
                      hdg: Math.round(hdg),
                      flight: {
                        pressureAltitudeFt: Number.isFinite(raw.pressureAltitudeFt) ? raw.pressureAltitudeFt : null,
                        vsFpm: Number.isFinite(vsFpm) ? vsFpm : null,
                        gsKts: Number.isFinite(groundSpeedKts) ? Math.round(groundSpeedKts * 10) / 10 : null,
                        iasKts: Number.isFinite(iasKts) ? Math.round(iasKts * 10) / 10 : null,
                        aglFt: Number.isFinite(agl) ? Math.round(agl) : null,
                        onGround: Boolean(onGround),
                        simPaused,
                        pauseFlags: runtimeState.pauseFlags || 0,
                        simRunning: runtimeState.simRunning,
                        dialogMode: runtimeState.dialogMode,
                        inMenuOrMap,
                        parkingBrake: Number.isFinite(parkingBrake) ? parkingBrake > 0.5 : null
                      }
                    }
                  });
                }
                // Local EFB receives every source sample. Mission processing and
                // Cloudflare relay retain their original 500-ms budget.
                if (now - lastSent < SEND_INTERVAL_MS) return;
                lastSent = now;
                applyHomebaseFallback(lastGpsMsg);
                applyHomebaseCrew(lastGpsMsg);
                const freeFlightResult = trackerFreeFlight?.observe({
                  observedAt: now,
                  lat,
                  lon,
                  altFt: Number.isFinite(alt) ? Math.round(alt) : null,
                  aglFt: Number.isFinite(agl) ? Math.round(agl) : null,
                  gsKts: Number.isFinite(groundSpeedKts) ? groundSpeedKts : null,
                  onGround: Boolean(onGround),
                  vsFpm: Number.isFinite(vsFpm) ? Math.round(vsFpm) : null,
                  bankDeg: Number.isFinite(bank) ? Math.round(bank * 10) / 10 : null,
                  gForce: Number.isFinite(gForce) ? Math.round(gForce * 100) / 100 : null,
                  touchdownFpm: Number.isFinite(touchdownFps) ? Math.round(touchdownFps * 60) : null,
                  simPaused,
                  inMenuOrMap: missionTelemetryInMenu
                }, {
                  // Nur fuer den lokalen Rohverlauf (tracker-free-flight-raw-log.js).
                  hdg: Number.isFinite(hdg) ? Math.round(hdg) : null,
                  windKts: Number.isFinite(windKts) ? Math.round(windKts * 10) / 10 : null,
                  windDeg: Number.isFinite(windDeg) ? Math.round(windDeg) : null,
                  windGustKts: Number.isFinite(windGustKts) ? Math.round(windGustKts * 10) / 10 : null,
                  tempC: Number.isFinite(tempC) ? Math.round(tempC * 10) / 10 : null,
                  visKm: Number.isFinite(visMeters) ? Math.round(visMeters / 100) / 10 : null,
                  ...precipitation,
                  inCloud: Number.isFinite(inCloud) ? inCloud > 0.5 : null,
                  turbulencePct: Number.isFinite(turbulencePct) ? Math.round(turbulencePct) : null,
                  parkingBrake: Number.isFinite(parkingBrake) ? parkingBrake > 0.5 : null
                });
                const completed = freeFlightResult?.status === 'recorded' ? freeFlightResult.entry : null;
                // Eine Probe fuer beide Passagiere: Freiflug und Missions-Intercom v2.
                if (trackerCompanion || missionPaxTurn) {
                const passengerSample = { observedAt: now, lat, lon, hdg, onGround: Boolean(onGround), slewActive: slew.active,
                  // Motor aus nach der Landung: Freiflug abgeschlossen, Gedächtnis sichern (Umbauplan §23.6).
                  engRpm: Number.isFinite(raw.engRpm) ? Math.round(raw.engRpm) : null,
                  aglFt: (onGround === 0 || onGround === false) ? agl : null,
                  bankDeg: bank, vsFpm, gsKts: groundSpeedKts,
                  // Reaktionen auf den Flug (Umbauplan §23.13): Übelkeit, Flugangst. Fehlt ein Messwert, bleibt er null.
                  gForce: Number.isFinite(gForce) ? Math.round(gForce * 100) / 100 : null,
                  turbulencePct: Number.isFinite(turbulencePct) ? Math.round(turbulencePct) : null,
                  touchdownFpm: Number.isFinite(touchdownFps) ? Math.round(touchdownFps * 60) : null, touch: landingTouch.current(),
                  // Werkzeugkasten des Freiflug-Passagiers (Umbauplan Etappe 3): Tank, Wetter, Verkehr auf Abruf.
                  altFt: Number.isFinite(alt) ? Math.round(alt) : null,
                  indicatedAltFt: Number.isFinite(raw.indicatedAltFt) ? Math.round(raw.indicatedAltFt) : null,
                  windKts: Number.isFinite(windKts) ? windKts : null, windDeg: Number.isFinite(windDeg) ? windDeg : null,
                  windGustKts: Number.isFinite(windGustKts) ? windGustKts : null, tempC: Number.isFinite(tempC) ? tempC : null,
                  visKm: Number.isFinite(visMeters) ? Math.round(visMeters / 100) / 10 : null,
                  precipLabel: precipitation.precipLabel || null, precipActive: precipitation.precipActive,
                  inCloud: Number.isFinite(inCloud) ? inCloud > 0.5 : null,
                  weatherFacts: paxWeatherFactsText,
                  fuelWeightLbs: fuelData.fuelWeightLbs, fuelTotalGallons: fuelData.fuelTotalGallons,
                  fuelWeightPerGallonLbs: fuelData.fuelWeightPerGallonLbs,
                  ...resolveFuelTanks(raw, missionSmokeController.getPayloadAdapter() === 'pa24_accusim'),
                  traffic: () => paxTrafficSample(withCrewTraffic(latestEfbTrafficSnapshot, latestEfbTrafficAt || Date.now()),
                    latestEfbTrafficAt, lat, lon, Date.now(), trackerNavigationWarnings ? trackerNavigationWarnings.trafficAlerting() : []),
                  simPaused, inMenuOrMap: missionTelemetryInMenu || !validPosition,
                  freeFlightReset: freeFlightResult?.status === 'reset',
                  completedFlight: completed && { kind: completed.kind, endReason: completed.endReason,
                    startTs: completed.startTs, endTs: completed.endTs, distanceNm: completed.distanceNm,
                    runwayCode: completed.landingAnalysis?.last?.runway?.icao ?? null,
                    lastContactAt: completed.landingAnalysis?.last?.at ?? null } };
                trackerCompanion?.observe(passengerSample);
                missionPaxTurn?.observe(passengerSample);
                }
                if (missionExecutionRuntime?.enabled) {
                  const executionTelemetry = missionExecutionRuntime.observeTelemetry({
                    observedAt: now,
                    weatherPreset: trackerCockpitControl?.weatherPreset?.() || null,
                    simAbsoluteTimeSeconds: Number.isFinite(raw.simAbsoluteTimeSeconds) && raw.simAbsoluteTimeSeconds > 0 ? raw.simAbsoluteTimeSeconds : null,
                    simLocalTimeSeconds: Number.isFinite(raw.simLocalTimeSeconds) && raw.simLocalTimeSeconds >= 0 && raw.simLocalTimeSeconds < 86400 ? raw.simLocalTimeSeconds : null,
                    simulationRate: Number.isFinite(raw.simulationRate) && raw.simulationRate > 0 && raw.simulationRate <= 128 ? raw.simulationRate : null,
                    lat,
                    lon,
                    onGround: Boolean(onGround),
                    onRunway: Number.isFinite(raw.onAnyRunway) ? raw.onAnyRunway > 0.5 : null,
                    paxTraffic: onGround ? null : paxTrafficSample(withCrewTraffic(latestEfbTrafficSnapshot, latestEfbTrafficAt || now),
                      latestEfbTrafficAt, lat, lon, now, trackerNavigationWarnings ? trackerNavigationWarnings.trafficAlerting() : []),
                    gsKts: Number.isFinite(groundSpeedKts) ? groundSpeedKts : null,
                    altFt: Number.isFinite(alt) ? Math.round(alt) : null,
                    aglFt: Number.isFinite(agl) ? Math.round(agl) : null,
                    hdg: Number.isFinite(hdg) ? Math.round(hdg) : null,
                    // Abgelesene Werte fuer die Flugschule; alle anderen Missionen rechnen weiter mit altFt und hdg.
                    indicatedAltFt: Number.isFinite(raw.indicatedAltFt) ? Math.round(raw.indicatedAltFt) : null,
                    hdgMagDeg: Number.isFinite(raw.hdgMagDeg) ? Math.round(raw.hdgMagDeg * 10) / 10 : null,
                    slewActive: slew.active,
                    slewTelemetryStatus: slew.status,
                    pitchDeg: Number.isFinite(pitchDeg) ? pitchDeg : null,
                    iasKts: Number.isFinite(iasKts) ? iasKts : null,
                    engRpm: Number.isFinite(raw.engRpm) ? Math.round(raw.engRpm) : null,
                    aoaDeg: Number.isFinite(aoaDeg) ? aoaDeg : null,
                    stallState: Number.isFinite(stallState) ? stallState > 0.5 : null,
                    bankDeg: Number.isFinite(bank) ? Math.round(bank * 10) / 10 : null,
                    gForce: Number.isFinite(gForce) ? Math.round(gForce * 100) / 100 : null,
                    vsFpm: Number.isFinite(vsFpm) ? Math.round(vsFpm) : null,
                    touchdownFpm: Number.isFinite(touchdownFps) ? Math.round(touchdownFps * 60) : null, touch: landingTouch.current(),
                    windKts: Number.isFinite(windKts) ? Math.round(windKts * 10) / 10 : null,
                    windDeg: Number.isFinite(windDeg) ? Math.round(windDeg) : null,
                    windGustKts: Number.isFinite(windGustKts) ? Math.round(windGustKts * 10) / 10 : null,
                    tempC: Number.isFinite(tempC) ? Math.round(tempC * 10) / 10 : null,
                    visKm: Number.isFinite(visMeters) ? Math.round(visMeters / 100) / 10 : null,
                    ...precipitation,
                    inCloud: Number.isFinite(inCloud) ? inCloud > 0.5 : null,
                    turbulencePct: Number.isFinite(turbulencePct) ? Math.round(turbulencePct) : null,
                    weatherFacts: paxWeatherFactsText,
                    carbIcing: carbIcingRisk,
                    levers,
                    icePct: weatherExtraTelemetry.snapshot(now).icePct,
                    // Geplante Aufgaben des Pax (docs/Pax Tasks.md): Kraftstoff-Schwelle und Restflugzeit.
                    fuelWeightLbs: fuelData.fuelWeightLbs,
                    fuelTotalGallons: fuelData.fuelTotalGallons,
                    fuelWeightPerGallonLbs: fuelData.fuelWeightPerGallonLbs,
                    ...resolveFuelTanks(raw, missionSmokeController.getPayloadAdapter() === 'pa24_accusim'),
                    simPaused,
                    simPausedA: Number.isFinite(Number(simPausedA)) ? Number(simPausedA) : null,
                    simPausedB: Number.isFinite(Number(simPausedB)) ? Number(simPausedB) : null,
                    pauseFlags: runtimeState.pauseFlags || 0,
                    simRunning: runtimeState.simRunning,
                    cameraState,
                    inMenuOrMap: missionTelemetryInMenu,
                    dialogMode: runtimeState.dialogMode,
                    parkingBrake: Number.isFinite(parkingBrake) ? parkingBrake > 0.5 : null
                  });
                  if (executionTelemetry?.acceptedEvent) {
                    debugLog(`MISSION_EXECUTION_TELEMETRY event=${executionTelemetry.acceptedEvent.type || ''} sequence=${executionTelemetry.acceptedEvent.sequence || 0} phase=${executionTelemetry.activeRun?.phase || ''}`);
                  }
                }
              } else if (typeof updateEfbState === 'function') {
                updateEfbState({
                  simulatorConnected: true,
                  telemetryHibernate: currentTelemetryHibernateState,
                  snapshot: null
                });
              }
              if (missionTelemetryInMenu) trackerCrewPresence?.observe({ inMenu: true });
              else if (lat !== 0) trackerCrewPresence?.observe({ lat, lon, altFt: alt, hdg, onGround: !!onGround, gsKts: groundSpeedKts, vsFpm, slewing: slew.active === true });
              trackerCrewLive?.observe(missionTelemetryInMenu || slew.active === true ? { inMenu: true }
                : { lat, lon, altFt: alt, hdg, onGround: !!onGround, gsKts: groundSpeedKts, vsFpm, aglFt: agl,
                  callsign: trackerCrewPresence?.aircraftTail?.() || '', iconKind: ownCrewIconKind() });
              if (ws && ws.readyState === WebSocket.OPEN && currentTelemetryHibernateState.shouldSendTelemetry) {
                // GPS-Paket senden; Traffic wird alle 2s als Feld eingebettet (Relay-kompatibler Weg)
                const flight = {
                  pressureAltitudeFt: Number.isFinite(raw.pressureAltitudeFt) ? raw.pressureAltitudeFt : null,
                  weatherPreset: trackerCockpitControl?.weatherPreset?.() || null,
                    simAbsoluteTimeSeconds: Number.isFinite(raw.simAbsoluteTimeSeconds) && raw.simAbsoluteTimeSeconds > 0 ? raw.simAbsoluteTimeSeconds : null,
                    simLocalTimeSeconds: Number.isFinite(raw.simLocalTimeSeconds) && raw.simLocalTimeSeconds >= 0 && raw.simLocalTimeSeconds < 86400 ? raw.simLocalTimeSeconds : null,
                    simulationRate: Number.isFinite(raw.simulationRate) && raw.simulationRate > 0 && raw.simulationRate <= 128 ? raw.simulationRate : null,
                  mslFt: Math.round(alt || 0),
                  aglFt: Math.round(agl || 0),
                  bankDeg: Number.isFinite(bank) ? Math.round(bank * 10) / 10 : 0,
                  gForce: Number.isFinite(gForce) ? Math.round(gForce * 100) / 100 : 1,
                  vsFpm: Math.round(vsFpm || 0),
                  gsKts: Number.isFinite(groundSpeedKts) ? Math.round(groundSpeedKts * 10) / 10 : null,
                  gs: Number.isFinite(groundSpeedKts) ? Math.round(groundSpeedKts * 10) / 10 : null,
                  engRpm: Math.round(engRpm || 0),
                  onGround: !!onGround,
                  onRunway: Number.isFinite(raw.onAnyRunway) ? raw.onAnyRunway > 0.5 : null,
                  touchdownFps: Number.isFinite(touchdownFps) ? Math.round(touchdownFps * 100) / 100 : null,
                  touchdownFpm: Number.isFinite(touchdownFps) ? Math.round(touchdownFps * 60) : null,
                  windKts:  Number.isFinite(windKts)  ? Math.round(windKts  * 10) / 10 : null,
                  windDeg:  Number.isFinite(windDeg)  ? Math.round(windDeg)          : null,
                  windGustKts: Number.isFinite(windGustKts) ? Math.round(windGustKts * 10) / 10 : null,
                  tempC:    Number.isFinite(tempC)    ? Math.round(tempC * 10) / 10   : null,
                  visKm:    Number.isFinite(visMeters) ? Math.round(visMeters / 100) / 10 : null,
                  ...precipitation,
                  inCloud: Number.isFinite(inCloud) ? (inCloud > 0.5) : null,
                  turbulencePct: Number.isFinite(turbulencePct) ? Math.round(turbulencePct) : null,
                  weatherFacts: paxWeatherFactsText,
                  simPaused,
                  pauseFlags: runtimeState.pauseFlags || 0,
                  simRunning: runtimeState.simRunning,
                  dialogMode: runtimeState.dialogMode,
                  inMenuOrMap,
                  parkingBrake: Number.isFinite(parkingBrake) ? parkingBrake > 0.5 : null,
                  totalWeightLbs: Number.isFinite(totalWeightLbs) ? Math.round(totalWeightLbs * 10) / 10 : null,
                  emptyWeightLbs: Number.isFinite(emptyWeightLbs) ? Math.round(emptyWeightLbs * 10) / 10 : null,
                  fuelWeightLbs: fuelData.fuelWeightLbs,
                  fuelTotalGallons: fuelData.fuelTotalGallons,
                  fuelWeightPerGallonLbs: fuelData.fuelWeightPerGallonLbs,
                  fuelSource: fuelData.fuelSource,
                  payloadWeightLbs: Number.isFinite(payloadWeightLbs) ? Math.round(payloadWeightLbs * 10) / 10 : null,
                  payloadStationCount: Number.isFinite(payloadStationCount) ? Math.max(0, Math.round(payloadStationCount)) : null,
                  iasKts: Number.isFinite(iasKts) ? Math.round(iasKts * 10) / 10 : null,
                  ias: Number.isFinite(iasKts) ? Math.round(iasKts * 10) / 10 : null,
                  pitchDeg: Number.isFinite(pitchDeg) ? Math.round(pitchDeg * 10) / 10 : null,
                  aoaDeg:   Number.isFinite(aoaDeg) ? Math.round(aoaDeg * 10) / 10 : null,
                  stallState: Number.isFinite(stallState) ? (stallState > 0.5) : false
                };
                const gpsMsg = {
                  type: 'gps',
                  syncId: syncId,
                  pin: pin,
                  trackerVersion: TRACKER_VERSION,
                  trackerVersionCode: TRACKER_VERSION_CODE,
                  telemetryMode: 'active',
                  telemetryHibernateReason: null,
                  lat: lat,
                  lon: lon,
                  alt: Math.round(alt),
                  hdg: Math.round(hdg),
                  flight
                };
                if (homebaseManager) {
                  const currentFallback = typeof getHomebaseFallback === 'function' ? getHomebaseFallback() : null;
                  const homebaseCloud = typeof getHomebaseCloud === 'function' ? getHomebaseCloud() : null;
                  gpsMsg.homebase = {
                    protocol: homebaseManager.protocol,
                    capabilities: [
                      ...homebaseManager.capabilities,
                      ...(homebaseCloud?.available ? [homebaseCloud.capability] : []),
                      ...(homebaseCloud?.crew ? [homebaseCloud.crew.capability] : [])
                    ],
                    sceneSignature: homebaseSceneSignature,
                    fallbackActive: homebaseFallbackInside && currentFallback?.sceneSignature === homebaseSceneSignature,
                    ...(homebaseCloud?.available ? { cloudScene: homebaseCloud.publicState() } : {}),
                    ...(homebaseCloud?.crew ? { crewScene: homebaseCloud.crew.publicState() } : {}),
                    ...homebaseManager.snapshot()
                  };
                }
                const trackerMissionStatus = missionSmokeController.getTrackerMissionStatus();
                const trackerMissionAuthority = typeof getCloudAuthoritySnapshot === 'function'
                  ? getCloudAuthoritySnapshot() : missionSmokeController.getMissionAuthoritySnapshot();
                if (typeof updateEfbState === 'function') {
                  updateEfbState({ missionSnapshot: trackerMissionStatus });
                }
                if (trackerMissionStatus?.missionId) {
                  gpsMsg.trackerMissionStatus = trackerMissionStatus;
                }
                if (trackerMissionAuthority) gpsMsg.trackerMissionAuthority = trackerMissionAuthority;
                if (Array.isArray(latestTrafficSnapshot)) {
                  // Auch eine leere Liste senden, damit verschwundene Kontakte im Web
                  // sofort entfallen statt als stehende Geister zu bleiben.
                  gpsMsg.traffic = withCrewTraffic(latestTrafficSnapshot, latestEfbTrafficAt || now);
                  latestTrafficSnapshot = null; // einmalig senden, dann löschen
                }
                ws.send(JSON.stringify(gpsMsg));
                if (now - lastFlightLog >= 1000) {
                  lastFlightLog = now;
                  trackerStatus(`GPS Lat ${lat.toFixed(4)} | Lon ${lon.toFixed(4)} | Alt ${Math.round(alt)}ft | Hdg ${Math.round(hdg)}° | AGL ${Math.round(agl || 0)}ft | GS ${flight.gsKts ?? '?'}kts | IAS ${flight.iasKts ?? '?'}kts | Pitch ${flight.pitchDeg ?? '?'}° | OnG ${flight.onGround ? 'Y' : 'N'} | Rwy ${flight.onRunway == null ? '?' : (flight.onRunway ? 'Y' : 'N')} | Park ${flight.parkingBrake == null ? '?' : (flight.parkingBrake ? 'Y' : 'N')} | Pause ${flight.simPaused ? 'Y' : 'N'}(${flight.pauseFlags ?? 0}) | Sim ${flight.simRunning ? 'RUN' : 'STOP'} | Menu ${flight.inMenuOrMap ? 'Y' : 'N'} | G ${flight.gForce.toFixed(2)} | Bank ${flight.bankDeg.toFixed(1)}° | Wind ${flight.windKts ?? '?'}kts/${flight.windDeg ?? '?'}° | Gust ${flight.windGustKts ?? '?'}kts | Temp ${flight.tempC ?? '?'}°C | Vis ${flight.visKm ?? '?'}km | Pcp ${flight.precipLabel ?? '?'} | Cloud ${flight.inCloud == null ? '?' : (flight.inCloud ? 'Y' : 'N')} | Turb ${flight.turbulencePct ?? '?'}%`);
                }
              } else if (lat === 0) {
                if (consoleMode === 'full') process.stdout.write(".");
                else trackerStatus("GPS wartet auf plausible Sim-Position ...");
              }
            } catch (e) {
              trackerError("❌ Lesefehler:", e.message);
              // Never silent: one debug line per distinct error and minute.
              const readErrorKey = String(e?.message || e);
              if (readErrorKey !== lastTelemetryReadErrorKey || now - lastTelemetryReadErrorAt >= 60000) {
                lastTelemetryReadErrorKey = readErrorKey; lastTelemetryReadErrorAt = now;
                debugLog(`TRACKER_TELEMETRY_READ_ERROR error=${readErrorKey.replace(/\s+/g, ' ').slice(0, 200)} stack=${String(e?.stack || '').split('\n')[1]?.trim().slice(0, 160) || ''}`);
              }
            }
            finally { lastTelemetryProcessingMs = Math.round(Number(process.hrtime.bigint() - telemetryProcessingStarted) / 1e6); }
          }
        }
      });
      // --- TRAFFIC: AI-Verkehr aus MSFS ---
      const TRAFFIC_DEF_ID = 208;
      const TRAFFIC_REQ_ID = 208;

      handle.addToDataDefinition(TRAFFIC_DEF_ID, 'PLANE LATITUDE', 'degrees', SimConnectDataType.FLOAT64);
      handle.addToDataDefinition(TRAFFIC_DEF_ID, 'PLANE LONGITUDE', 'degrees', SimConnectDataType.FLOAT64);
      handle.addToDataDefinition(TRAFFIC_DEF_ID, 'PLANE ALTITUDE', 'feet', SimConnectDataType.FLOAT64);
      handle.addToDataDefinition(TRAFFIC_DEF_ID, 'PLANE HEADING DEGREES TRUE', 'degrees', SimConnectDataType.FLOAT64);
      handle.addToDataDefinition(TRAFFIC_DEF_ID, 'GROUND VELOCITY', 'knots', SimConnectDataType.FLOAT64);
      handle.addToDataDefinition(TRAFFIC_DEF_ID, 'VERTICAL SPEED', 'feet per minute', SimConnectDataType.FLOAT64);
      handle.addToDataDefinition(TRAFFIC_DEF_ID, 'SIM ON GROUND', 'bool', SimConnectDataType.FLOAT64);
      // Fuer das Kartensymbol: 0 Kolben, 1 Jet, 2 keins, 3 Heli-Turbine, 5 Turboprop
      handle.addToDataDefinition(TRAFFIC_DEF_ID, 'ENGINE TYPE', 'enum', SimConnectDataType.FLOAT64);
      handle.addToDataDefinition(TRAFFIC_DEF_ID, 'NUMBER OF ENGINES', 'number', SimConnectDataType.FLOAT64);
      handle.addToDataDefinition(TRAFFIC_DEF_ID, 'ATC HEAVY', 'bool', SimConnectDataType.FLOAT64);
      // Height above the contact's own terrain: map shadow offset.
      handle.addToDataDefinition(TRAFFIC_DEF_ID, 'PLANE ALT ABOVE GROUND', 'feet', SimConnectDataType.FLOAT64);
      handle.addToDataDefinition(TRAFFIC_DEF_ID, 'CATEGORY', null, SimConnectDataType.STRING32);
      handle.addToDataDefinition(TRAFFIC_DEF_ID, 'ATC ID', null, SimConnectDataType.STRING32);
      handle.addToDataDefinition(TRAFFIC_DEF_ID, 'ATC MODEL', null, SimConnectDataType.STRING64);

      // Die Abfrage umfasst alle Sim-Objekte (Typ ALL), weil der Bodenverkehr fuer
      // freie Ankunftsplaetze auch Fahrzeuge braucht. Angezeigt werden davon nur
      // Flugzeuge und Hubschrauber (KI und Mitspieler); Boote, Fahrzeuge und
      // Szenenobjekte erschienen frueher als Geisterkontakte.
      const TRAFFIC_GROUND_RADIUS_NM = 5;
      const TRAFFIC_MAX_AIRBORNE = 20;
      const TRAFFIC_MAX_GROUND = 20;
      let trafficBuffer = {};
      let latestEfbTrafficSnapshot = []; // Retained for EFB polling; no additional relay traffic.
      let latestEfbTrafficAt = 0; // when the positions above were requested (traffic warnings extrapolate from it)
      let latestTrafficSnapshot = null; // wird beim nächsten GPS-Tick eingebettet (auch leer)
      let ownLat = 0, ownLon = 0, ownAltFt = null; // wird aus GPS-Tick aktualisiert
      let ownObjectId = 0; // concrete SimConnect ID of the own aircraft (main telemetry)
      let previousTrafficIds = new Set();
      let lastTrafficCountKey = '';
      let lastTrafficIdLogAt = 0;

      const trafficReadString32 = (d) => (typeof d.readString32 === 'function' ? String(d.readString32() || '').trim() : '');
      const trafficReadString64 = (d) => (typeof d.readString64 === 'function' ? String(d.readString64() || '').trim() : '');
      const trafficIsAircraft = (category) => !category || /^(airplane|helicopter)$/i.test(category);
      // Symbolklasse: heli, single, twin, jet (heavy = grosser Jet)
      const trafficKind = (category, engineType, engines, heavy) => {
        if (/^helicopter$/i.test(category) || engineType === 3) return 'heli';
        if (engineType === 1) return heavy ? 'heavy' : 'jet';
        if (engines >= 2) return 'twin';
        if (engines === 1) return 'single';
        return '';
      };
      // ATC MODEL kommt meist als "TT:ATCCOM.AC_MODEL_C172.0.text" oder direkt "C172".
      const trafficModelCode = (raw) => {
        const text = String(raw || '').trim();
        const m = text.match(/AC_MODEL[_ ]?([A-Z0-9]{2,5})\b/i);
        if (m) return m[1].toUpperCase();
        return /^[A-Z0-9]{2,5}$/i.test(text) ? text.toUpperCase() : '';
      };

      handle.on('simObjectDataByType', (recv) => {
        if (recv.requestID !== TRAFFIC_REQ_ID) return;
        try {
          const d = recv.data;
          const read = typeof d.readFloat64 === 'function' ? () => d.readFloat64()
            : typeof d.readDouble === 'function' ? () => d.readDouble() : null;
          if (!read) return;
          const tLat = read(), tLon = read(), tAlt = read(), tHdg = read(), tGs = read(), tVs = read(), tGnd = read();
          const tEngineType = Math.round(read()), tEngines = Math.round(read()), tHeavy = read() >= 0.5;
          const tAgl = read();
          const category = trafficReadString32(d);
          const callsign = trafficReadString32(d);
          const model = trafficModelCode(trafficReadString64(d));
          if (tLat === 0 && tLon === 0) return; // Skip invalid positions
          // SimConnect-Objekt-ID ist fuer die Lebensdauer eines Objekts stabil. Nur
          // wenn sie fehlt, dient die gerundete Position als Notbehelf.
          const objectId = Number(recv.objectID);
          const key = Number.isFinite(objectId) && objectId > 0
            ? `o${objectId}` : `p${Math.round(tLat * 1000)}_${Math.round(tLon * 1000)}`;
          trafficBuffer[key] = {
            id: key,
            lat: parseFloat(tLat.toFixed(5)),
            lon: parseFloat(tLon.toFixed(5)),
            alt: Math.round(tAlt),
            hdg: Math.round(tHdg),
            gs: Math.round(tGs),
            vs: Math.round(tVs),
            // Parked AI sometimes reports SIM ON GROUND 0 (false traffic warning at LOWZ,
            // 09.11.2026): close to the ground and slow counts as ground traffic.
            onGround: tGnd >= 0.5 || (Number.isFinite(tAgl) && tAgl < 20 && Number.isFinite(tGs) && tGs < 40),
            objectId: Number.isFinite(objectId) ? objectId : null,
            agl: Number.isFinite(tAgl) ? Math.round(tAgl) : null,
            category,
            callsign,
            model,
            kind: trafficKind(category, tEngineType, tEngines, tHeavy)
          };
        } catch(e) { /* Lesefehler ignorieren */ }
      });

      // Traffic bewusst moderat abfragen; andere SimConnect-Clients (z.B. Motion-Rigs)
      // reagieren empfindlich auf unnötig dichte Object-Enumeration.
      // Polling no longer depends on the relay: the EFB is local and needs traffic
      // without the web app. While hibernating (e.g. idle on the ground) it keeps
      // running for the EFB at half the rate; nothing goes to the relay then
      // (06.11.2026: a departing C182 vanished from the EFB after ground_idle).
      let lastHibernateTrafficPollAt = 0;
      const trafficInterval = simTimer(() => {
        if (currentTelemetryHibernateState.hibernating) {
          latestTrafficSnapshot = null;
          latestGroundTrafficSnapshot = []; // mission ground occupancy unchanged: empty while hibernating
          if (currentTelemetryHibernateState.reason === 'sim_disconnected') {
            trafficBuffer = {}; latestEfbTrafficSnapshot = []; latestEfbTrafficAt = 0;
            return;
          }
          if (Date.now() - lastHibernateTrafficPollAt < 2 * TRAFFIC_POLL_MS - 100) return;
          lastHibernateTrafficPollAt = Date.now();
        }
        trafficBuffer = {};
        const requestedAt = Date.now();
        // SIMCONNECT_SIMOBJECT_TYPE_ALL = 1, Radius 50 NM = 92600m
        handle.requestDataOnSimObjectType(TRAFFIC_REQ_ID, TRAFFIC_DEF_ID, 92600, 1);

        // 500ms warten damit alle simObjectDataByType-Events ankommen, dann filtern & als Snapshot merken
        setTimeout(() => {
          const all = Object.values(trafficBuffer);
          const cosLat = Math.cos(ownLat * Math.PI / 180);
          const distNm = (ac) => Math.hypot((ac.lat - ownLat) * 60, (ac.lon - ownLon) * 60 * cosLat);
          // The own aircraft by its SimConnect object ID from the own telemetry. Fallback: practically
          // the same position and height (about 30 m / 100 ft) instead of the former 0.1 NM box.
          const notOwnship = (ac) => {
            if (ownObjectId && ac.objectId === ownObjectId) return false;
            const dLat = Math.abs(ac.lat - ownLat), dLon = Math.abs(ac.lon - ownLon);
            const sameHeight = !Number.isFinite(ownAltFt) || Math.abs(ac.alt - ownAltFt) < 100;
            if (dLat < 0.0003 && dLon < 0.0004 && sameHeight) return false;
            return true;
          };
          // Bodenbelegung fuer Ankunftsplaetze: unveraendert alle Objekttypen.
          const stillHibernating = currentTelemetryHibernateState.hibernating;
          if (!stillHibernating) latestGroundTrafficSnapshot = all.filter(ac => ac.gs < 10 && notOwnship(ac)).slice(0, 80)
            .map(({ lat, lon, alt, hdg, gs, id }) => ({ id, lat, lon, alt, hdg, gs }));

          const aircraft = all.filter(ac => trafficIsAircraft(ac.category) && notOwnship(ac))
            .map(ac => ({ ac, d: distNm(ac) }))
            .sort((a, b) => a.d - b.d);
          const compact = ({ ac }) => {
            const out = { id: ac.id, lat: ac.lat, lon: ac.lon, alt: ac.alt, hdg: ac.hdg, gs: ac.gs };
            if (ac.vs) out.vs = ac.vs;
            if (ac.onGround) out.gnd = 1;
            if (ac.callsign) out.cs = ac.callsign.slice(0, 12);
            if (ac.kind) out.k = ac.kind;
            if (ac.model) out.m = ac.model;
            if (!ac.onGround && Number.isFinite(ac.agl) && ac.agl >= 0) out.agl = ac.agl;
            return out;
          };
          const airborne = aircraft.filter(x => !x.ac.onGround).slice(0, TRAFFIC_MAX_AIRBORNE).map(compact);
          const ground = aircraft.filter(x => x.ac.onGround && x.d <= TRAFFIC_GROUND_RADIUS_NM)
            .slice(0, TRAFFIC_MAX_GROUND).map(compact);
          const shown = airborne.concat(ground);

          if (!stillHibernating) latestTrafficSnapshot = shown; // relay only when telemetry is active
          latestEfbTrafficSnapshot = shown;
          latestEfbTrafficAt = requestedAt;

          const ids = new Set(shown.map(ac => ac.id));
          const now = Date.now();
          // Debug file too (field diagnosis): once a minute and whenever the count changes.
          const countKey = airborne.length + '/' + ground.length;
          if ((shown.length > 0 || lastTrafficCountKey !== countKey) && (now - lastTrafficIdLogAt >= 60000 || lastTrafficCountKey !== countKey)) {
            lastTrafficIdLogAt = now;
            lastTrafficCountKey = countKey;
            const kept = [...ids].filter(id => previousTrafficIds.has(id)).length;
            trackerLog(`[TRAFFIC] ${all.length} Objekte → ${aircraft.length} Luftfahrzeuge → ${airborne.length} in der Luft + ${ground.length} am Boden gesendet | IDs wie zuvor ${kept}/${ids.size}`);
            const nearest = aircraft.slice(0, 3).map(({ ac, d }) => `${ac.callsign || ac.id}:${d.toFixed(1)}nm/${ac.alt}ft${ac.onGround ? '/gnd' : ''}${Number.isFinite(ac.agl) ? '/agl' + ac.agl : ''}/${ac.kind || '?'}`).join(' ');
            // Welche Objektarten im Umkreis stecken (Gegenprobe Schiffe im Pax-Verkehr, 16.12.2026).
            const categories = {};
            for (const ac of all) { const c = String(ac.category || '-').slice(0, 16) || '-'; categories[c] = (categories[c] || 0) + 1; }
            const categoryText = Object.entries(categories).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c, n]) => `${c.replace(/[^A-Za-z0-9-]/g, '')}:${n}`).join(',');
            debugLog(`TRAFFIC_SNAPSHOT own=${ownObjectId} objects=${all.length} aircraft=${aircraft.length} airborne=${airborne.length} ground=${ground.length} sameIds=${kept}/${ids.size} nearest=${nearest || '-'} categories=${categoryText || '-'}`);
          }
          previousTrafficIds = ids;
        }, 500);
      }, TRAFFIC_POLL_MS);

      handle.on('close', () => {
        const current = isCurrentChain() && simConnectHandle === handle;
        if (simConnectHandle === handle) simConnectHandle = null;
        if (!current) {
          // An older chain was replaced: stop its readers, leave shared state to the current one.
          independentReadiness?.stop();
          handle.removeListener('exception', onGpsDefinitionException);
          runTeardown();
          debugLog(`TRACKER_SIMCONNECT_STALE_CLOSED generation=${generation} current=${simConnectGeneration}`);
          return;
        }
        trackerCompanion?.disconnect();
        trackerFreeFlight?.simClosed();
        independentReadiness?.stop();
        missionExecutionRuntime?.detachSimulator?.(missionSimulatorEffects);
        if (typeof updateEfbState === 'function') updateEfbState({
          simulatorConnected: false,
          tuneRadio: null,
          telemetryHibernate: disconnectedTelemetryHibernateState(),
          snapshot: null,
          payloadSnapshot: null
        });
        if (typeof setTrackerCommandHandler === 'function') setTrackerCommandHandler(null);
        if (typeof setTrackerTelemetryWakeHandler === 'function') setTrackerTelemetryWakeHandler(null);
        if (typeof setTrackerCommandWakeFilter === 'function') setTrackerCommandWakeFilter(null);
        slewTelemetry.dispose();
        clockTelemetry.dispose();
        cameraTelemetry.dispose();
        aircraftIdentity.dispose();
        trackerCrewPresence?.setAircraft(null); // sim closed: a used fleet aircraft is left
        handle.removeListener('exception', onGpsDefinitionException);
        clearInterval(telemetryDiagnosticTimer);
        clearInterval(runtimePollInterval);
        clearInterval(trafficInterval);
        clearInterval(payloadSnapshotInterval);
        runTeardown();
        debugLog(`TRACKER_SIMCONNECT_CLOSED generation=${generation}`);
        trackerWarn("⚠️  MSFS getrennt. Neuer SimConnect-Versuch in 5 Sekunden...");
        scheduleSimReconnect();
      });
    })
    .catch(err => {
      independentReadiness?.stop();
      const message = String(err?.message || err || 'unknown').slice(0, 240);
      if (openedHandle) {
        // Setup failed after the simulator accepted the connection: close it, or its
        // listeners keep feeding shared state next to the next attempt.
        if (simConnectHandle === openedHandle) simConnectHandle = null;
        runTeardown();
        debugLog(`TRACKER_SIMCONNECT_SETUP_ERROR generation=${generation} error=${message}`);
        try { openedHandle.close(); } catch (_) {}
      } else if (message !== simConnectLastError) {
        debugLog(`TRACKER_SIMCONNECT_OPEN_ERROR generation=${generation} error=${message}`);
      }
      simConnectLastError = message;
      if (!isCurrentChain()) return;
      if (typeof updateEfbState === 'function') updateEfbState({
        simulatorConnected: false,
        telemetryHibernate: disconnectedTelemetryHibernateState(),
        snapshot: null,
        payloadSnapshot: null
      });
      trackerWarn("⚠️  MSFS nicht gefunden / SimConnect-Fehler. Neuer Versuch in 5 Sekunden...");
      if (typeof setTrackerTelemetryWakeHandler === 'function') setTrackerTelemetryWakeHandler(null);
      if (typeof setTrackerCommandWakeFilter === 'function') setTrackerCommandWakeFilter(null);
      scheduleSimReconnect();
    });
}

function readTrackerConfig() {
  const candidates = uniqueStrings([CONFIG_FILE, LEGACY_CONFIG_FILE]);
  for (const file of candidates) {
    if (!file || !fs.existsSync(file)) continue;
    try {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (file !== CONFIG_FILE) debugLog(`CONFIG_LEGACY_READ file=${file}`);
      return data && typeof data === 'object' ? data : {};
    } catch (err) {
      debugLog(`CONFIG_READ_ERROR file=${file} error=${err?.message || err}`);
    }
  }
  return {};
}

function writeTrackerConfig(data = {}) {
  try {
    fs.mkdirSync(TRACKER_DATA_DIR, { recursive: true });
    fs.writeFileSync(CONFIG_FILE, JSON.stringify({ ...(data || {}) }, null, 2), 'utf8');
    return true;
  } catch (err) {
    trackerWarn(`⚠️  Konnte ${CONFIG_BASENAME} nicht im Tracker-Datenordner speichern: ${err?.message || err}`);
    debugLog(`CONFIG_WRITE_ERROR file=${CONFIG_FILE} error=${err?.message || err}`);
    return false;
  }
}

function askCredentials() {
  rl.question("Bitte gib deine Pilot-ID ein (z.B. Foxtrot-Mike-764): ", (idAnswer) => {
    const finalId = idAnswer.trim();
    if (!finalId) {
      trackerLog("❌ Keine Pilot-ID eingegeben.");
      return setTimeout(askCredentials, 50);
    }
    
    rl.question("Bitte gib deinen 4-stelligen PIN ein: ", (pinAnswer) => {
      const finalPin = pinAnswer.trim();
      if (!finalPin) {
        trackerLog("❌ Kein PIN eingegeben.");
        return setTimeout(askCredentials, 50);
      }
      verifyAndStartTracker(finalId, finalPin, { promptOnFailure: true });
    });
  });
}

async function verifyAndStartTracker(syncId, pin, { promptOnFailure = false, voiceCredentials = null } = {}) {
  const requestedId = String(syncId || '').trim();
  trackerLog(`🔐 Prüfe Pilot-Konto: ${requestedId} ...`);
  const auth = await verifyTrackerCredentials(requestedId, pin);
  if (!auth.ok) {
    debugLog(`AUTH_REJECT requestedId=${requestedId} code=${auth.code || 'unknown'}`);
    if (auth.code === 'pilot_not_found') {
      trackerError("❌ Pilot-ID nicht gefunden. Bitte Schreibweise und Eingabe prüfen.");
    } else if (auth.code === 'pin_invalid') {
      trackerError("❌ Der PIN für diese Pilot-ID ist falsch.");
    } else {
      trackerError(`❌ ${auth.message || 'Konto-Prüfung fehlgeschlagen.'}`);
    }
    trackerWarn("⚠️  Keine Anmeldung bestätigt; der Tracker sendet keine Sim-Daten.");
    if (promptOnFailure) setTimeout(askCredentials, 100);
    return false;
  }

  const canonicalId = String(auth.pilotId || requestedId).trim();
  if (canonicalId !== requestedId) {
    trackerLog(`ℹ️  Pilot-ID erkannt: ${requestedId} → ${canonicalId}`);
  }
  saveTrackerConfig(canonicalId, pin);
  debugLog(`AUTH_OK requestedId=${requestedId} canonicalId=${canonicalId}`);
  trackerLog(`✅ Angemeldet als ${canonicalId}`);
  await startTracker(canonicalId, pin, voiceCredentials);
  return true;
}

function saveTrackerConfig(syncId, pin, extra = {}) {
  const next = { ...readTrackerConfig(), syncId, consoleMode, ...extra };
  if (credentialsProvidedByDesktop) delete next.pin;
  else next.pin = pin;
  writeTrackerConfig(next);
}

function askConsoleMode(savedId, savedPin, afterSave) {
  trackerLog("\n--- Anzeige-Modus ---");
  trackerLog("1 = Statuszeile + Eventlog (empfohlen)");
  trackerLog("2 = Voller Verlauf wie bisher");
  trackerLog("3 = Leise, nur Events ohne GPS");
  rl.question("Auswahl [1]: ", (answer) => {
    const a = String(answer || '').trim().toLowerCase();
    if (a === '2' || a === 'full') consoleMode = 'full';
    else if (a === '3' || a === 'quiet') consoleMode = 'quiet';
    else consoleMode = 'status';
    if (savedId && savedPin) saveTrackerConfig(savedId, savedPin);
    trackerLog(`Anzeige-Modus: ${consoleMode}`);
    if (typeof afterSave === 'function') afterSave();
  });
}

function main() {
  trackerLog("=====================================");
  trackerLog(` ${TRACKER_DISPLAY_NAME}`);
  trackerLog("=====================================");

  let savedId = '';
  let savedPin = '';

  const data = readTrackerConfig();
  if (HEADLESS_MODE) {
    consoleMode = normalizeConsoleMode(data.consoleMode || data.displayMode || data.logMode);
    trackerLog(`🔒 Warte auf geschützte Zugangsdaten vom Desktop-Programm.`);
    rl.once('line', (line) => {
      let credentials = null;
      try { credentials = JSON.parse(String(line || '')); } catch (_) {}
      const syncId = String(credentials?.pilotId || '').trim();
      const pin = String(credentials?.pin || '').trim();
      const voiceProvider = String(credentials?.voice?.provider || '').trim().toLowerCase();
      const voiceApiKey = String(credentials?.voice?.apiKey || '').trim();
      // Nur Gemini. Der Schlüssel eines anderen Anbieters (früher OpenAI) wird verworfen und nie an Google geschickt.
      const voiceCredentials = voiceApiKey && voiceProvider === 'gemini'
        ? { provider: voiceProvider, apiKey: voiceApiKey, geminiPlan: String(credentials?.voice?.geminiPlan || '').trim().toLowerCase() }
        : null;
      if (!syncId || !isValidPilotPin(pin)) {
        trackerWarn("⚠️  Keine gültigen Zugangsdaten vom Desktop-Programm empfangen.");
        rl.close();
        return;
      }
      credentialsProvidedByDesktop = true;
      rl.close();
      trackerLog(`🔒 Zugangsdaten wurden über eine lokale Prozess-Pipe übernommen.`);
      if (voiceApiKey && voiceProvider === 'openai') trackerLog(`ℹ️  OpenAI wird nicht mehr unterstützt. Der Tracker läuft ohne KI-Stimme weiter. Bitte im Desktop-Programm einen Gemini-Schlüssel eintragen.`);
      if (voiceCredentials) trackerLog(`🔒 Voice-Zugang für ${voiceProvider} wurde geschützt in den Tracker-Speicher übernommen.`);
      verifyAndStartTracker(syncId, pin, { promptOnFailure: false, voiceCredentials });
    });
    return;
  }
  savedId = data.syncId || '';
  savedPin = data.pin || '';
  consoleMode = normalizeConsoleMode(data.consoleMode || data.displayMode || data.logMode);

  if (savedId && savedPin) {
    trackerLog("=====================================");
    trackerLog(` Gespeicherte Pilot-Daten gefunden:`);
    trackerLog(` Pilot-ID: [ ${savedId} ]`);
    trackerLog(` PIN: [ **** ]`);
    trackerLog(` Anzeige: [ ${consoleMode} ]`);
    trackerLog("=====================================\n");
    
    let timeLeft = 5;
    let timerCompleted = false;

    // Startet den Countdown
    const countdownInterval = setInterval(() => {
      if (timeLeft > 0) {
        // \r überschreibt die aktuelle Zeile im Terminal, so entsteht die Animation
        process.stdout.write(`\r🚀 Autostart in ${timeLeft} Sekunden... (ENTER: Pilot-ID/PIN, M+ENTER: Anzeige)   `);
        timeLeft--;
      } else {
        clearInterval(countdownInterval);
        if (!timerCompleted) {
          timerCompleted = true;
          trackerLog(`\n\n🚀 Autostart mit Pilot-ID: ${savedId}`);
          verifyAndStartTracker(savedId, savedPin, { promptOnFailure: !HEADLESS_MODE });
        }
      }
    }, 1000);
    process.stdout.write(`\r🚀 Autostart in 5 Sekunden... (ENTER: Pilot-ID/PIN, M+ENTER: Anzeige)   `);

    // Lauscht auf die ENTER Taste
    rl.once('line', (line) => {
      if (!timerCompleted) {
        timerCompleted = true;
        clearInterval(countdownInterval);
        const input = String(line || '').trim().toLowerCase();
        if (input === 'm' || input === 'menu' || input === 'modus' || input === 'display') {
          askConsoleMode(savedId, savedPin, () => verifyAndStartTracker(savedId, savedPin, { promptOnFailure: !HEADLESS_MODE }));
        } else {
          trackerLog(`\n\n--- Neueingabe gestartet ---`);
          askCredentials();
        }
      }
    });

  } else {
    if (HEADLESS_MODE) trackerWarn("⚠️  Keine geschützten Zugangsdaten vom Desktop-Programm empfangen.");
    else askCredentials();
  }
}

// Globale Fehlerbehandlung: Prozess darf nie durch unbehandelte Fehler sterben
// Also into the debug file: these were only on the console, so testers' logs hid them.
const errorSummary = error => String(error?.stack || error?.message || error || 'unknown').split('\n').slice(0, 3).map(line => line.trim()).join(' | ').slice(0, 600);
process.on('uncaughtException', (err) => {
  trackerError("💥 Unbehandelter Fehler (Prozess läuft weiter):", err?.message || err);
  try { debugLog(`TRACKER_UNCAUGHT_EXCEPTION error=${errorSummary(err)}`); } catch (_) {}
});
process.on('unhandledRejection', (reason) => {
  trackerError("💥 Unbehandelte Promise-Ablehnung (Prozess läuft weiter):", reason);
  try { debugLog(`TRACKER_UNHANDLED_REJECTION error=${errorSummary(reason)}`); } catch (_) {}
});

main();

}
