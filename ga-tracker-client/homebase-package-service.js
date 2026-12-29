'use strict';

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, execFileSync, spawn } = require('child_process');
const catalog = require('./homebase-asset-catalog.js');
const { compareVersions, createHomebaseAssetUpdater } = require('./homebase-asset-updater.js');
const { DEFAULT_PACKAGE_TOOL, createSdkLocator } = require('./msfs-sdk-locator.js');

// The MSFS package schema accepts a numeric dotted version here. The test
// identity belongs in the tracker/build filename, not in AssetPackage.Version.
const SCENE_PACKAGE_VERSION = '0.5.0';
const DEFAULT_ASSET_CHANNEL_URL = 'https://raw.githubusercontent.com/iNherjer/GA-Dispatcher-Alpha/main/homebase/assets/channel/stable.json';
const ALLOWED_OBJECT_TITLES = new Set([
  ...catalog.stockObjects.map((entry) => entry.title),
  ...catalog.assets.filter((entry) => (entry.kind === 'object' || entry.kind === 'hangar') && entry.homebasePlaceable !== false).map((entry) => entry.title)
]);
const HANGAR_TITLES = new Set(catalog.assets.filter((entry) => entry.kind === 'hangar').map((entry) => entry.title));
const DEFAULT_HANGAR = catalog.assets.find((entry) => entry.key === 'hangar')?.title;

function existingDirectory(value) {
  try { return Boolean(value && fs.statSync(value).isDirectory()); } catch (_) { return false; }
}

function existingFile(value) {
  try { return Boolean(value && fs.statSync(value).isFile()); } catch (_) { return false; }
}

function uniquePaths(values) {
  const seen = new Set();
  const result = [];
  for (const value of values) {
    if (!value) continue;
    const resolved = path.resolve(String(value));
    const key = process.platform === 'win32' ? resolved.toLowerCase() : resolved;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(resolved);
  }
  return result;
}

function samePath(left, right) {
  const a = path.resolve(String(left || ''));
  const b = path.resolve(String(right || ''));
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
}

function expandEnvironmentPath(value, environment = process.env) {
  return String(value || '').replace(/%([^%]+)%/g, (_match, name) => environment[name] || environment[String(name).toUpperCase()] || _match);
}

function parseInstalledPackagesPath(userCfgPath, environment = process.env) {
  try {
    const text = fs.readFileSync(userCfgPath, 'utf8').replace(/^\uFEFF/, '');
    const match = text.match(/InstalledPackagesPath\s+"([^"]+)"/i);
    if (!match) return '';
    const configured = expandEnvironmentPath(match[1], environment);
    return path.isAbsolute(configured) ? path.normalize(configured) : path.resolve(path.dirname(userCfgPath), configured);
  } catch (_) {
    return '';
  }
}

function candidateUserCfgFiles(options = {}) {
  if (Array.isArray(options.userCfgFiles)) return uniquePaths(options.userCfgFiles);
  const appData = options.appData || process.env.APPDATA || '';
  const localAppData = options.localAppData || process.env.LOCALAPPDATA || '';
  const candidates = [];
  if (appData) {
    candidates.push(path.join(appData, 'Microsoft Flight Simulator 2024', 'UserCfg.opt'));
  }
  if (localAppData) {
    const packagesDir = path.join(localAppData, 'Packages');
    try {
      for (const name of fs.readdirSync(packagesDir)) {
        if (/^Microsoft\.Limitless(?:_|$)/i.test(name)) {
          candidates.push(path.join(packagesDir, name, 'LocalCache', 'UserCfg.opt'));
        }
      }
    } catch (_) {}
  }
  return uniquePaths(candidates);
}

function communityEntriesForPackageRoot(packageRoot, source) {
  if (!existingDirectory(packageRoot)) return [];
  return ['Community2024', 'Community']
    .map((name) => ({ path: path.join(packageRoot, name), packageRoot, source, name }))
    .filter((entry) => existingDirectory(entry.path));
}

function discoverCommunityFolders(options = {}) {
  const environment = options.environment || process.env;
  const manualCommunity = options.communityPath || environment.VFR_MSFS_COMMUNITY_PATH || '';
  if (manualCommunity) {
    const manualPath = path.resolve(expandEnvironmentPath(manualCommunity, environment));
    return existingDirectory(manualPath)
      ? { entries: [{ path: manualPath, packageRoot: path.dirname(manualPath), source: 'manual', name: path.basename(manualPath) }], userCfgFiles: [], configuredPackageRoots: [], error: '' }
      : { entries: [], userCfgFiles: [], configuredPackageRoots: [], error: `Der manuell konfigurierte Community-Ordner wurde nicht gefunden: ${manualPath}` };
  }

  const configuredPackageRoots = [];
  const validUserCfgFiles = [];
  for (const userCfgPath of candidateUserCfgFiles(options)) {
    if (!existingFile(userCfgPath)) continue;
    const packageRoot = parseInstalledPackagesPath(userCfgPath, environment);
    if (!packageRoot) continue;
    validUserCfgFiles.push(userCfgPath);
    configuredPackageRoots.push(packageRoot);
  }

  const explicitPackageRoot = options.packagesPath || environment.MSFS2024_PACKAGES || '';
  const configuredRoots = uniquePaths((explicitPackageRoot ? [explicitPackageRoot] : configuredPackageRoots)
    .map((value) => expandEnvironmentPath(value, environment)));
  if (configuredRoots.length) {
    const entries = configuredRoots.flatMap((root) => communityEntriesForPackageRoot(root, 'UserCfg.opt'));
    return {
      entries,
      userCfgFiles: validUserCfgFiles,
      configuredPackageRoots: configuredRoots,
      error: entries.length ? '' : `Der in UserCfg.opt konfigurierte MSFS-Paketpfad enthält weder Community2024 noch Community: ${configuredRoots.join(', ')}`
    };
  }

  const appData = options.appData || environment.APPDATA || '';
  const localAppData = options.localAppData || environment.LOCALAPPDATA || '';
  const fallbackPackageRoots = [];
  if (appData) fallbackPackageRoots.push(path.join(appData, 'Microsoft Flight Simulator 2024', 'Packages'));
  if (localAppData) {
    const packagesDir = path.join(localAppData, 'Packages');
    try {
      for (const name of fs.readdirSync(packagesDir)) {
        if (/^Microsoft\.Limitless(?:_|$)/i.test(name)) {
          fallbackPackageRoots.push(path.join(packagesDir, name, 'LocalCache', 'Packages'));
        }
      }
    } catch (_) {}
  }
  const entries = uniquePaths(fallbackPackageRoots).flatMap((root) => communityEntriesForPackageRoot(root, 'existing fallback'));
  return {
    entries,
    userCfgFiles: validUserCfgFiles,
    configuredPackageRoots: [],
    error: entries.length ? '' : 'Der aktive MSFS-2024-Community-Ordner wurde nicht gefunden. Bitte MSFS einmal starten und den Paketpfad in UserCfg.opt prüfen.'
  };
}

function selectCommunityFolder(discovery, packageNames = []) {
  const entries = Array.isArray(discovery?.entries) ? discovery.entries : [];
  if (!entries.length) {
    const error = new Error(discovery?.error || 'Der aktive MSFS-2024-Community-Ordner wurde nicht gefunden.');
    error.code = 'COMMUNITY_NOT_FOUND';
    throw error;
  }
  const activePackageRoots = uniquePaths(entries.map((entry) => entry.packageRoot));
  if (activePackageRoots.length > 1) {
    const error = new Error(`Mehrere aktive MSFS-Paketpfade wurden erkannt. Bitte einen Community-Ordner über VFR_MSFS_COMMUNITY_PATH festlegen: ${entries.map((entry) => entry.path).join(', ')}`);
    error.code = 'COMMUNITY_AMBIGUOUS';
    error.communityPaths = entries.map((entry) => entry.path);
    throw error;
  }
  const installed = entries.filter((entry) => packageNames.some((name) => existingDirectory(path.join(entry.path, name))));
  const candidates = installed.length ? installed : entries;
  return candidates[0].path;
}

function finite(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function heading(value) {
  return ((finite(value) % 360) + 360) % 360;
}

function xml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function guid() {
  return `{${crypto.randomUUID().toUpperCase()}}`;
}

function offsetLatLon(lat, lon, distanceM, bearingDeg) {
  const radiusM = 6378137;
  const angularDistance = distanceM / radiusM;
  const bearing = heading(bearingDeg) * Math.PI / 180;
  const lat1 = lat * Math.PI / 180;
  const lon1 = lon * Math.PI / 180;
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angularDistance)
      + Math.cos(lat1) * Math.sin(angularDistance) * Math.cos(bearing)
  );
  const lon2 = lon1 + Math.atan2(
    Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(lat1),
    Math.cos(angularDistance) - Math.sin(lat1) * Math.sin(lat2)
  );
  return { lat: lat2 * 180 / Math.PI, lon: lon2 * 180 / Math.PI };
}

function runwayNumber(value) {
  const number = Math.round(heading(value) / 10) || 36;
  return String(Math.min(36, number)).padStart(2, '0');
}

function normalizeConfig(input) {
  if (!input || typeof input !== 'object') throw new Error('Keine gültige Homebase-Konfiguration empfangen.');
  const spawn = input.spawn || {};
  const hangar = input.hangar || {};
  const normalized = {
    protocol: 2,
    name: 'VFR Multitool Homebase',
    compileMode: input.compileMode === 'spawn-only' ? 'spawn-only' : 'full',
    doorAutomationEnabled: input.doorAutomationEnabled !== false,
    spawn: {
      lat: finite(spawn.lat, NaN),
      lon: finite(spawn.lon, NaN),
      altFt: finite(spawn.altFt),
      heading: heading(spawn.heading),
      mode: 'airport_parking'
    },
    hangar: {
      lat: finite(hangar.lat, NaN),
      lon: finite(hangar.lon, NaN),
      altFt: finite(hangar.altFt),
      heightOffsetFt: Math.max(-20, Math.min(200, finite(hangar.heightOffsetFt))),
      heading: heading(hangar.heading),
      widthM: finite(hangar.widthM, 18),
      depthM: finite(hangar.depthM, 22),
      objectTitle: (() => {
        const title = String(hangar.objectTitle || '');
        const definition = catalog.objectDefinitionForTitle(title);
        return HANGAR_TITLES.has(title) || (definition?.runtimeAsset === true && definition.kind === 'hangar') ? title : DEFAULT_HANGAR;
      })()
    },
    objects: (Array.isArray(input.objects) ? input.objects : []).slice(0, 100).map((item, index) => ({
      id: String(item?.id || `object-${index + 1}`),
      title: String(item?.title || ''),
      label: String(item?.label || item?.title || `Objekt ${index + 1}`),
      lat: finite(item?.lat, NaN),
      lon: finite(item?.lon, NaN),
      altFt: finite(item?.altFt),
      heightOffsetFt: Math.max(-20, Math.min(200, finite(item?.heightOffsetFt))),
      heading: heading(item?.heading),
      scale: Math.max(0.1, Math.min(10, finite(item?.scale, 1)))
    }))
  };
  if (!Number.isFinite(normalized.spawn.lat) || !Number.isFinite(normalized.spawn.lon)) throw new Error('Der Spawnpunkt enthält keine gültigen Koordinaten.');
  if (!Number.isFinite(normalized.hangar.lat) || !Number.isFinite(normalized.hangar.lon)) throw new Error('Der Hangar enthält keine gültigen Koordinaten.');
  for (const item of normalized.objects) {
    const definition = catalog.objectDefinitionForTitle(item.title);
    if (!ALLOWED_OBJECT_TITLES.has(item.title) && !(definition?.runtimeAsset === true && ['object', 'hangar'].includes(definition.kind) && definition.homebasePlaceable !== false)) {
      throw new Error(`Objekttitel ist nicht für den Paketgenerator freigegeben: ${item.title}`);
    }
    if (!Number.isFinite(item.lat) || !Number.isFinite(item.lon)) throw new Error(`${item.label} enthält keine gültigen Koordinaten.`);
  }
  return normalized;
}

function sceneryObject(item, title, child) {
  const meta = catalog.objectDefinitionForTitle(title) || {};
  const offsetFt = finite(item.heightOffsetFt) + finite(meta.groundClearanceFt);
  const offsetM = offsetFt * 0.3048;
  const snap = Math.abs(offsetFt) < 0.005;
  const altitudeStabilizer = meta.lowResAltitude === true ? '    <LowResAltitude/>\n' : '';
  return `  <SceneryObject instanceId="${guid()}" lat="${item.lat.toFixed(8)}" lon="${item.lon.toFixed(8)}" alt="${offsetM.toFixed(3)}" altitudeIsAgl="TRUE" snapToGround="${snap ? 'TRUE' : 'FALSE'}" snapToNormal="FALSE" pitch="0" bank="0" heading="${heading(item.heading).toFixed(3)}" imageComplexity="VERY_SPARSE">\n${altitudeStabilizer}    ${child}\n  </SceneryObject>`;
}

function collisionCompanion(item, title, scale = 1) {
  const profile = catalog.objectDefinitionForTitle(title)?.collisionProfile;
  const modelGuid = String(profile?.modelLibGuid || profile?.modelGuid || '').trim().toUpperCase();
  if (!['static-model-lib', 'static-scenery-companion'].includes(profile?.mode) || !/^\{[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}\}$/.test(modelGuid)) return '';
  return sceneryObject(item, title, `<LibraryObject name="${modelGuid}" scale="${Math.max(0.1, Math.min(10, finite(scale, 1))).toFixed(3)}"/>`);
}

function vegetationExclusionPolygon(item, title, altitudeM, groupIndex) {
  const exclusion = catalog.objectDefinitionForTitle(title)?.vegetationExclusion;
  const radiusM = Number(exclusion?.radiusM);
  if (exclusion?.shape !== 'circle' || !Number.isFinite(radiusM) || radiusM < 1 || radiusM > 250) return '';
  const falloffM = Math.max(0, Math.min(50, finite(exclusion.falloffM, 0.5)));
  const vertices = [];
  for (let index = 0; index < 24; index += 1) {
    const point = offsetLatLon(item.lat, item.lon, radiusM, index * 15);
    vertices.push(`    <Vertex lat="${point.lat.toFixed(8)}" lon="${point.lon.toFixed(8)}"/>`);
  }
  return [
    `  <Polygon displayName="${xml(title)} Vegetation" parentGroupID="1" groupIndex="${groupIndex}" altitude="${finite(altitudeM).toFixed(3)}">`,
    `    <Attribute name="UniqueGUID" guid="{359C73E8-06BE-4FB2-ABCB-EC942F7761D0}" type="GUID" value="${guid()}"/>`,
    '    <Attribute name="VegetationScale" guid="{6A043F59-E6F2-4117-A2E4-D510E7317C29}" type="UINT32" value="0"/>',
    '    <Attribute name="VegetationDensity" guid="{41EFF715-C392-4B31-A457-50A504353A90}" type="UINT32" value="0"/>',
    `    <Attribute name="VegetationFalloff" guid="{E82ABE17-FB4C-4F67-A28C-ED41969AEAD6}" type="FLOAT32" value="${falloffM.toFixed(3)}"/>`,
    ...vertices,
    '  </Polygon>'
  ].join('\n');
}

function createSceneXml(input) {
  const config = normalizeConfig(input);
  const spawnAltM = config.spawn.altFt * 0.3048;
  const technicalRunway = offsetLatLon(config.spawn.lat, config.spawn.lon, 35, config.spawn.heading + 90);
  const lines = ['<?xml version="1.0" encoding="utf-8"?>', '<FSData version="9.0">'];
  lines.push(`  <Airport name="Homebase" ident="VFHB" lat="${config.spawn.lat.toFixed(8)}" lon="${config.spawn.lon.toFixed(8)}" alt="${spawnAltM.toFixed(3)}" altType="GEOID" airportTestRadius="500" applyFlatten="FALSE" starAirport="TRUE">`);
  lines.push(`    <Runway lat="${technicalRunway.lat.toFixed(8)}" lon="${technicalRunway.lon.toFixed(8)}" alt="${spawnAltM.toFixed(3)}" altType="GEOID" surface="UNKNOWN" transparent="TRUE" heading="${config.spawn.heading.toFixed(3)}" length="1" width="1" number="${runwayNumber(config.spawn.heading)}" designator="NONE" groundMerging="FALSE" excludeVegetationAround="FALSE" excludeBuildingAround="FALSE"></Runway>`);
  lines.push(`    <TaxiwayParking index="0" type="RAMP_GA_SMALL" name="PARKING" number="1" radius="7.6" heading="${config.spawn.heading.toFixed(3)}" lat="${config.spawn.lat.toFixed(8)}" lon="${config.spawn.lon.toFixed(8)}"/>`);
  lines.push('  </Airport>');
  if (config.compileMode !== 'spawn-only') {
    lines.push(sceneryObject(config.hangar, config.hangar.objectTitle, `<SimObject containerTitle="${xml(config.hangar.objectTitle)}" scale="1.000"/>`));
    const hangarCollision = collisionCompanion(config.hangar, config.hangar.objectTitle, 1);
    if (hangarCollision) lines.push(hangarCollision);
    const vegetationPolygons = [];
    const hangarVegetation = vegetationExclusionPolygon(config.hangar, config.hangar.objectTitle, spawnAltM, vegetationPolygons.length + 1);
    if (hangarVegetation) vegetationPolygons.push(hangarVegetation);
    for (const item of config.objects) {
      if (item.title === 'Windsock') {
        lines.push(sceneryObject(item, item.title, '<Windsock poleHeight="5.000" sockLength="2.500" lighted="TRUE" containerTitle="Windsock"/>'));
      } else {
        lines.push(sceneryObject(item, item.title, `<SimObject containerTitle="${xml(item.title)}" scale="${item.scale.toFixed(3)}"/>`));
      }
      const companion = collisionCompanion(item, item.title, item.scale);
      if (companion) lines.push(companion);
      const vegetation = vegetationExclusionPolygon(item, item.title, spawnAltM, vegetationPolygons.length + 1);
      if (vegetation) vegetationPolygons.push(vegetation);
    }
    lines.push(...vegetationPolygons);
  }
  lines.push('</FSData>', '');
  return { config, content: lines.join('\n') };
}

function tasklistHasSimulatorProcess(output) {
  return String(output || '').split(/\r?\n/).some((line) => {
    const trimmed = line.trim();
    if (!trimmed) return false;
    const csvImageName = trimmed.match(/^"([^"]+)"/i)?.[1];
    const imageName = csvImageName || trimmed.split(/\s+/)[0];
    return String(imageName || '').toLowerCase() === 'flightsimulator2024.exe';
  });
}

function isSimulatorRunning() {
  if (process.platform !== 'win32') return false;
  try {
    const output = execFileSync('tasklist.exe', ['/FI', 'IMAGENAME eq FlightSimulator2024.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true });
    return tasklistHasSimulatorProcess(output);
  } catch (_) {
    return false;
  }
}

// Statusabfragen (Feldtest 10.12.2026): tasklist blockierte den Tracker unter Last bis zu 17,6 s. Hier laeuft es
// im Hintergrund mit Zeitlimit; Bau und Installation pruefen weiter synchron.
function isSimulatorRunningAsync(timeoutMs = 4000) {
  if (process.platform !== 'win32') return Promise.resolve(false);
  return new Promise((resolve) => {
    try {
      execFile('tasklist.exe', ['/FI', 'IMAGENAME eq FlightSimulator2024.exe', '/FO', 'CSV', '/NH'],
        { encoding: 'utf8', windowsHide: true, timeout: timeoutMs }, (error, output) => resolve(error ? null : tasklistHasSimulatorProcess(output)));
    } catch (_) { resolve(null); }
  });
}

function validateLayoutPackage(root) {
  const manifestPath = path.join(root, 'manifest.json');
  const layoutPath = path.join(root, 'layout.json');
  if (!fs.existsSync(manifestPath) || !fs.existsSync(layoutPath)) throw new Error(`Unvollständiges Paket: ${root}`);
  const layout = JSON.parse(fs.readFileSync(layoutPath, 'utf8'));
  for (const entry of Array.isArray(layout.content) ? layout.content : []) {
    const file = path.join(root, ...String(entry.path || '').split('/'));
    if (!fs.existsSync(file)) throw new Error(`Layout-Datei fehlt: ${entry.path}`);
    if (Number(fs.statSync(file).size) !== Number(entry.size)) throw new Error(`Layout-Größe stimmt nicht: ${entry.path}`);
  }
  return { manifest: JSON.parse(fs.readFileSync(manifestPath, 'utf8')), layout };
}

function copyRecursive(source, target) {
  const stat = fs.statSync(source);
  if (stat.isDirectory()) {
    fs.mkdirSync(target, { recursive: true });
    for (const entry of fs.readdirSync(source)) {
      copyRecursive(path.join(source, entry), path.join(target, entry));
    }
    return;
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  // Copy file contents explicitly so package sources and real Community folders
  // use the same verified installation path.
  fs.writeFileSync(target, fs.readFileSync(source));
}

async function waitForSimulatorExit(isRunning, options = {}) {
  const maxChecks = Math.max(1, Math.min(60, Math.round(Number(options.maxChecks) || 16)));
  const delayMs = Math.max(0, Math.min(10000, Math.round(Number(options.delayMs) || 2000)));
  const wait = typeof options.wait === 'function' ? options.wait : (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
  const onRetry = typeof options.onRetry === 'function' ? options.onRetry : () => {};
  for (let check = 1; check <= maxChecks; check += 1) {
    if (!isRunning()) return { checks: check, retries: check - 1, waitedMs: (check - 1) * delayMs };
    if (check >= maxChecks) break;
    onRetry({ retry: check, maxRetries: maxChecks - 1, delayMs });
    await wait(delayMs);
  }
  const waitedSeconds = Math.round(((maxChecks - 1) * delayMs) / 1000);
  const error = new Error(`MSFS läuft nach ${waitedSeconds} Sekunden noch. Der SDK-Build wurde sicher pausiert; bitte MSFS vollständig schließen und erneut starten.`);
  error.code = 'SIM_RUNNING';
  error.checks = maxChecks;
  error.waitedMs = (maxChecks - 1) * delayMs;
  throw error;
}

function createHomebasePackageService(options = {}) {
  const runtimeDir = path.resolve(options.runtimeDir || process.cwd());
  const sendAck = typeof options.sendAck === 'function' ? options.sendAck : () => {};
  const log = typeof options.log === 'function' ? options.log : () => {};
  const simulatorRunning = typeof options.isSimulatorRunning === 'function' ? options.isSimulatorRunning : isSimulatorRunning;
  // Fuer Statusabfragen: eigene Pruefung (Tests) direkt, sonst im Hintergrund; bei Zeitueberschreitung der letzte Wert.
  let lastSimulatorRunning = false;
  const simulatorRunningForStatus = async () => {
    if (typeof options.isSimulatorRunning === 'function') return options.isSimulatorRunning();
    const value = await isSimulatorRunningAsync();
    if (value === null) { log('HOMEBASE_SIM_STATUS_SLOW fallback=last'); return lastSimulatorRunning; }
    lastSimulatorRunning = value;
    return value;
  };
  const appData = options.appData || process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const localAppData = options.localAppData || process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const communityDiscovery = () => discoverCommunityFolders({
    appData,
    localAppData,
    userCfgFiles: options.userCfgFiles,
    packagesPath: options.packagesPath,
    communityPath: options.communityPath,
    environment: options.environment || process.env
  });
  const generatedRoot = path.join(runtimeDir, 'homebase-generated');
  const project = path.join(generatedRoot, 'vfr-multitool-homebase');
  const projectXmlPath = path.join(project, 'HomebaseProject.xml');
  const outputPackage = path.join(project, 'Packages', catalog.scenePackageName);
  const stateRoot = path.join(runtimeDir, 'homebase-state');
  const installedStatePath = path.join(stateRoot, 'installed-homebase-state.json');
  const sdkLocator = options.sdkLocator || createSdkLocator({ environment: options.environment || process.env, log });
  const assetCacheRoot = path.join(runtimeDir, 'homebase-asset-cache');
  const activeAssetIndexPath = path.join(stateRoot, 'active-package-index.json');
  const assetChannelUrl = options.assetChannelUrl || process.env.VFR_HOMEBASE_ASSET_CHANNEL_URL || DEFAULT_ASSET_CHANNEL_URL;
  const simulatorExitMaxChecks = Math.max(1, Math.min(60, Math.round(Number(options.simulatorExitMaxChecks) || 60)));
  const simulatorExitRetryDelayMs = Math.max(0, Math.min(10000, Math.round(Number(options.simulatorExitRetryDelayMs) || 2000)));
  const simulatorExitWait = typeof options.simulatorExitWait === 'function' ? options.simulatorExitWait : undefined;
  let queue = Promise.resolve();
  let remoteUpdater = null;

  const removeDirectoryIfEmpty = (target) => {
    if (!fs.existsSync(target) || fs.readdirSync(target).length) return false;
    fs.rmdirSync(target);
    return true;
  };

  const migrateLegacyStateFile = (source, target) => {
    if (!fs.existsSync(source)) return false;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (!fs.existsSync(target) || fs.statSync(source).mtimeMs > fs.statSync(target).mtimeMs) {
      fs.copyFileSync(source, target);
    }
    fs.rmSync(source, { force: true });
    log(`HOMEBASE_STATE_MIGRATED from="${source}" to="${target}"`);
    return true;
  };

  migrateLegacyStateFile(path.join(generatedRoot, 'installed-homebase-state.json'), installedStatePath);
  migrateLegacyStateFile(path.join(assetCacheRoot, 'active-package-index.json'), activeAssetIndexPath);
  removeDirectoryIfEmpty(generatedRoot);

  const cleanupAssetStaging = () => {
    if (!fs.existsSync(assetCacheRoot)) return [];
    const removed = [];
    for (const name of fs.readdirSync(assetCacheRoot)) {
      if (!/^release-[a-z0-9._-]+-[0-9a-f-]{20,}$/i.test(name) && !/\.tmp$/i.test(name)) continue;
      const target = path.join(assetCacheRoot, name);
      fs.rmSync(target, { recursive: true, force: true });
      removed.push(name);
    }
    removeDirectoryIfEmpty(assetCacheRoot);
    if (removed.length) log(`HOMEBASE_CACHE_CLEANUP removed="${removed.join(',')}"`);
    return removed;
  };

  cleanupAssetStaging();

  const publicAssetCatalog = (assets) => assets.map((asset) => {
    const definition = catalog.objectDefinitionForTitle(asset?.title) || asset || {};
    const personModel = typeof catalog.personModelForTitle === 'function' ? catalog.personModelForTitle(asset?.title) : null;
    return {
      ...(personModel ? { person: { gender: personModel.gender, maxWalkKts: personModel.maxWalkKts } } : {}),
      key: String(definition?.key || ''), folder: String(definition?.folder || ''), title: String(definition?.title || ''),
      label: String(definition?.label || ''), version: String(asset?.version || ''), kind: String(definition?.kind || ''),
      group: String(definition?.group || ''), workbenchVisible: definition?.workbenchVisible !== false && definition?.homebasePlaceable !== false,
      homebasePlaceable: definition?.homebasePlaceable !== false,
      missionSpawnable: definition?.missionSpawnable === true,
      missionTags: Array.isArray(definition?.missionTags) ? definition.missionTags.map(String).slice(0, 20) : [],
      missionRoles: Array.isArray(definition?.missionRoles) ? definition.missionRoles.map(String).slice(0, 20) : [],
      ...(Number.isFinite(Number(definition?.headingCorrectionDeg)) ? { headingCorrectionDeg: Number(definition.headingCorrectionDeg) } : {}),
      ...(definition?.footprint ? { footprint: definition.footprint } : {}),
      ...(definition?.animation ? { animation: definition.animation } : {}),
      ...(Array.isArray(definition?.controls) ? { controls: definition.controls } : {}),
      ...(definition?.vegetationExclusion ? { vegetationExclusion: definition.vegetationExclusion } : {}),
      ...(definition?.collisionProfile ? { collisionProfile: definition.collisionProfile } : {})
    };
  });

  const readActiveAssetCatalog = (installed = inspectAssets()) => {
    let assets = [];
    try {
      const index = JSON.parse(fs.readFileSync(activeAssetIndexPath, 'utf8'));
      if (index?.packageName === catalog.assetPackageName
        && index?.packageVersion === installed.packageVersion
        && installed.packageComplete) {
        assets = Array.isArray(index.assets) ? index.assets : [];
      }
    } catch (_) {}
    if (!assets.length
      && installed.packageComplete
      && installed.packageVersion === catalog.assetPackageVersion) {
      assets = catalog.assets;
    }
    if (!assets.length) return [];
    catalog.registerRuntimeAssets(assets);
    return publicAssetCatalog(assets);
  };

  const ack = (command, suffix, payload = {}) => sendAck({
    type: `homebase_v1.${suffix}_ack`,
    commandId: command?.commandId || null,
    ...payload
  });

  const packageFingerprint = (packagePath) => {
    const manifest = fs.readFileSync(path.join(packagePath, 'manifest.json'));
    const layout = fs.readFileSync(path.join(packagePath, 'layout.json'));
    return crypto.createHash('sha256').update(manifest).update(layout).digest('hex');
  };

  // Installed configs may use titles from the downloaded asset package. Register that
  // catalog from the local index first; otherwise the first check after a tracker
  // start rejects those titles and reports the snapshot as missing.
  let runtimeCatalogPrimed = false;
  let lastSnapshotReadError = '';
  const primeRuntimeCatalog = () => {
    if (runtimeCatalogPrimed) return;
    runtimeCatalogPrimed = true;
    try { readActiveAssetCatalog(); } catch (_) {}
  };

  const readInstalledState = () => {
    try {
      const raw = JSON.parse(fs.readFileSync(installedStatePath, 'utf8'));
      if (raw?.schemaVersion !== 1 || !raw.config) return null;
      primeRuntimeCatalog();
      return { ...raw, config: normalizeConfig(raw.config) };
    } catch (error) {
      const message = error?.code === 'ENOENT' ? '' : String(error?.message || error);
      if (message && message !== lastSnapshotReadError) log(`HOMEBASE_INSTALLED_SNAPSHOT_UNREADABLE error=${message}`);
      lastSnapshotReadError = message;
      return null;
    }
  };

  const inspectInstalledScene = () => {
    const discovery = communityDiscovery();
    let installedPath = '';
    let fingerprint = '';
    for (const root of discovery.entries.map((entry) => entry.path)) {
      const candidate = path.join(root, catalog.scenePackageName);
      if (!fs.existsSync(candidate)) continue;
      try {
        validateLayoutPackage(candidate);
        installedPath = candidate;
        fingerprint = packageFingerprint(candidate);
        break;
      } catch (_) {}
    }
    if (!installedPath) {
      return {
        sceneInstalled: false,
        installedScenePath: '',
        snapshotTrusted: false,
        installedSnapshot: null
      };
    }
    const state = readInstalledState();
    const snapshotTrusted = !!state
      && samePath(state.packagePath, installedPath)
      && state.packageFingerprint === fingerprint;
    return {
      sceneInstalled: true,
      installedScenePath: installedPath,
      snapshotTrusted,
      installedSnapshot: snapshotTrusted ? state : null
    };
  };

  const writeInstalledState = (packagePath, communityPath, config) => {
    const state = {
      schemaVersion: 1,
      installedAt: Date.now(),
      packagePath,
      communityPath,
      packageFingerprint: packageFingerprint(packagePath),
      config: normalizeConfig(config)
    };
    fs.mkdirSync(path.dirname(installedStatePath), { recursive: true });
    const temporaryPath = `${installedStatePath}.tmp`;
    const backupPath = `${installedStatePath}.backup`;
    fs.rmSync(temporaryPath, { force: true });
    fs.rmSync(backupPath, { force: true });
    fs.writeFileSync(temporaryPath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
    let previousMoved = false;
    try {
      if (fs.existsSync(installedStatePath)) {
        fs.renameSync(installedStatePath, backupPath);
        previousMoved = true;
      }
      fs.renameSync(temporaryPath, installedStatePath);
      fs.rmSync(backupPath, { force: true });
    } catch (error) {
      fs.rmSync(installedStatePath, { force: true });
      if (previousMoved && fs.existsSync(backupPath)) fs.renameSync(backupPath, installedStatePath);
      fs.rmSync(temporaryPath, { force: true });
      throw error;
    }
    return state;
  };

  const status = async (running = simulatorRunning()) => {
    const sdk = await sdkLocator.locate();
    const discovery = communityDiscovery();
    return {
      installed: !!sdk,
      sdkInstalled: !!sdk,
      sdkPath: sdk?.path || DEFAULT_PACKAGE_TOOL,
      simulatorRunning: running,
      built: fs.existsSync(path.join(outputPackage, 'manifest.json')) && fs.existsSync(path.join(outputPackage, 'layout.json')),
      outputPath: outputPackage,
      communityPaths: discovery.entries.map((entry) => entry.path),
      communityDetectionError: discovery.error || '',
      ...inspectInstalledScene()
    };
  };

  const prepare = (rawConfig) => {
    const { config, content } = createSceneXml(rawConfig);
    const relative = path.relative(generatedRoot, project);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Unsicherer Homebase-Projektpfad.');
    fs.rmSync(project, { recursive: true, force: true });
    fs.mkdirSync(path.join(project, 'PackageDefinitions'), { recursive: true });
    fs.mkdirSync(path.join(project, 'PackageSources', 'scenery'), { recursive: true });
    const projectXml = `<?xml version="1.0" encoding="utf-8"?>\n<Project Version="2" Name="VFR-Multitool-Homebase" FolderName="Packages" MetadataFolderName="PackagesMetadata">\n  <OutputDirectory>.</OutputDirectory>\n  <TemporaryOutputDirectory>_PackageInt</TemporaryOutputDirectory>\n  <Packages><Package>PackageDefinitions\\${catalog.scenePackageName}.xml</Package></Packages>\n  <PublishingGroups/>\n</Project>\n`;
    const packageXml = `<?xml version="1.0" encoding="utf-8"?>\n<AssetPackage Version="${SCENE_PACKAGE_VERSION}">\n  <PackageOrderHint>CUSTOM_AIRPORT</PackageOrderHint>\n  <ItemSettings>\n    <ContentType>SCENERY</ContentType>\n    <Title>VFR Multitool Homebase</Title>\n    <Creator>VFR Multitool</Creator>\n    <Description>Generated Homebase scenery by VFR Multitool.</Description>\n  </ItemSettings>\n  <Flags><VisibleInStore>false</VisibleInStore><CanBeReferenced>false</CanBeReferenced></Flags>\n  <AssetGroups>\n    <AssetGroup Name="homebase-scenery">\n      <Type>BGL</Type>\n      <Flags><FSXCompatibility>false</FSXCompatibility></Flags>\n      <AssetDir>PackageSources\\scenery</AssetDir>\n      <OutputDir>Scenery\\${catalog.scenePackageName}\\Scenery</OutputDir>\n    </AssetGroup>\n  </AssetGroups>\n</AssetPackage>\n`;
    fs.writeFileSync(projectXmlPath, projectXml, 'utf8');
    fs.writeFileSync(path.join(project, 'PackageDefinitions', `${catalog.scenePackageName}.xml`), packageXml, 'utf8');
    fs.writeFileSync(path.join(project, 'PackageSources', 'scenery', 'homebase.xml'), content, 'utf8');
    fs.writeFileSync(path.join(project, 'homebase-config.json'), `${JSON.stringify(config, null, 2)}\n`, 'utf8');
    return { path: project, objectCount: config.compileMode === 'spawn-only' ? 0 : config.objects.length, compileMode: config.compileMode };
  };

  const runPackageTool = (packageTool) => new Promise((resolve, reject) => {
    const args = [projectXmlPath, '-outputdir', project, '-tempdir', project, '-rebuild', '-forcesteam', '-nopause'];
    const child = spawn(packageTool, args, { cwd: project, windowsHide: false });
    let output = '';
    child.stdout?.on('data', (chunk) => { output += chunk; });
    child.stderr?.on('data', (chunk) => { output += chunk; });
    child.once('error', reject);
    child.once('exit', (code) => resolve({ code, output, args }));
  });

  const build = async (rawConfig) => {
    const simulatorExit = await waitForSimulatorExit(simulatorRunning, {
      maxChecks: simulatorExitMaxChecks,
      delayMs: simulatorExitRetryDelayMs,
      wait: simulatorExitWait,
      onRetry({ retry, maxRetries, delayMs }) {
        log(`HOMEBASE_SIM_EXIT_WAIT retry=${retry}/${maxRetries} delayMs=${delayMs}`);
      }
    });
    log(`HOMEBASE_SIM_EXIT_CONFIRMED checks=${simulatorExit.checks} waitedMs=${simulatorExit.waitedMs}`);
    const packageTool = (await sdkLocator.locate())?.path;
    if (!packageTool) {
      const error = new Error('Das MSFS 2024 SDK wurde auf keinem Laufwerk gefunden (fspackagetool.exe).');
      error.code = 'SDK_MISSING';
      throw error;
    }
    prepare(rawConfig);
    const result = await runPackageTool(packageTool);
    fs.writeFileSync(path.join(project, 'last-build.log'), `Tool: ${packageTool}\nArgs: ${result.args.join(' ')}\nExit: ${result.code}\n\n${result.output}`, 'utf8');
    if (result.code !== 0) throw new Error(`Package Tool wurde mit Exit-Code ${result.code} beendet.`);
    validateLayoutPackage(outputPackage);
    return { path: outputPackage, logPath: path.join(project, 'last-build.log'), simulatorExit };
  };

  const assertCommunityChild = (target, root) => {
    const relative = path.relative(path.resolve(root), path.resolve(target));
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error(`Unsicherer Community-Zielpfad: ${target}`);
  };

  const install = () => {
    if (simulatorRunning()) {
      const error = new Error('MSFS läuft noch. Vor der Installation bitte den Simulator schließen.');
      error.code = 'SIM_RUNNING';
      throw error;
    }
    validateLayoutPackage(outputPackage);
    const discovery = communityDiscovery();
    const communityRoot = selectCommunityFolder(discovery, [catalog.scenePackageName, catalog.assetPackageName]);
    const target = path.join(communityRoot, catalog.scenePackageName);
    const staging = path.join(communityRoot, `${catalog.scenePackageName}.__staging`);
    const backup = path.join(communityRoot, `${catalog.scenePackageName}.__backup`);
    assertCommunityChild(target, communityRoot);
    assertCommunityChild(staging, communityRoot);
    assertCommunityChild(backup, communityRoot);
    fs.rmSync(staging, { recursive: true, force: true });
    fs.rmSync(backup, { recursive: true, force: true });
    copyRecursive(outputPackage, staging);
    validateLayoutPackage(staging);
    let previousMoved = false;
    try {
      if (fs.existsSync(target)) {
        fs.renameSync(target, backup);
        previousMoved = true;
      }
      fs.renameSync(staging, target);
      validateLayoutPackage(target);
      fs.rmSync(backup, { recursive: true, force: true });
    } catch (error) {
      fs.rmSync(target, { recursive: true, force: true });
      if (previousMoved && fs.existsSync(backup)) fs.renameSync(backup, target);
      fs.rmSync(staging, { recursive: true, force: true });
      throw new Error(`Homebase-Installation zurückgerollt: ${error?.message || error}`);
    }
    const selectedEntry = discovery.entries.find((entry) => samePath(entry.path, communityRoot));
    const siblingRoots = discovery.entries.filter((entry) => (
      selectedEntry && samePath(entry.packageRoot, selectedEntry.packageRoot) && !samePath(entry.path, communityRoot)
    ));
    for (const stale of siblingRoots.map((entry) => path.join(entry.path, catalog.scenePackageName))) {
      try { fs.rmSync(stale, { recursive: true, force: true }); } catch (_) {}
    }
    let installedSnapshot = null;
    let snapshotError = '';
    try {
      const config = JSON.parse(fs.readFileSync(path.join(project, 'homebase-config.json'), 'utf8'));
      installedSnapshot = writeInstalledState(target, communityRoot, config);
    } catch (error) {
      snapshotError = error?.message || String(error);
      try { fs.rmSync(installedStatePath, { force: true }); } catch (_) {}
      log(`HOMEBASE_INSTALLED_SNAPSHOT_ERROR error=${snapshotError}`);
    }
    if (installedSnapshot) {
      fs.rmSync(project, { recursive: true, force: true });
      removeDirectoryIfEmpty(generatedRoot);
      log(`HOMEBASE_BUILD_WORKSPACE_CLEANUP path="${project}"`);
    }
    return {
      path: target,
      communityPath: communityRoot,
      snapshotTrusted: !!installedSnapshot,
      installedSnapshot,
      snapshotError,
      workspaceCleaned: !!installedSnapshot
    };
  };

  const uninstall = () => {
    const removedPaths = [];
    const discovery = communityDiscovery();
    for (const root of discovery.entries.map((entry) => entry.path)) {
      for (const name of [catalog.scenePackageName]) {
        const target = path.join(root, name);
        assertCommunityChild(target, root);
        if (!fs.existsSync(target)) continue;
        fs.rmSync(target, { recursive: true, force: true });
        removedPaths.push(target);
      }
    }
    try { fs.rmSync(installedStatePath, { force: true }); } catch (_) {}
    return { removedPaths };
  };

  const inspectAssetPackage = (packagePath, expectations = {}) => {
    const { manifest, layout } = validateLayoutPackage(packagePath);
    const paths = new Set((layout.content || []).map((entry) => String(entry.path || '').toLowerCase()));
    const requiredAssets = Array.isArray(expectations.assets) ? expectations.assets : catalog.assets;
    const filesComplete = requiredAssets.every((entry) => paths.has(`simobjects/misc/${String(entry.folder || '').toLowerCase()}/sim.cfg`));
    const packageVersion = String(manifest.package_version || '');
    const expectedVersion = String(expectations.packageVersion || '');
    const versionMatches = !expectedVersion || packageVersion === expectedVersion;
    return {
      packagePath,
      packageComplete: filesComplete && versionMatches,
      packageFilesComplete: filesComplete,
      packageVersion,
      expectedPackageVersion: expectedVersion || catalog.assetPackageVersion,
      packageVersionMatches: versionMatches,
      assetCount: requiredAssets.length
    };
  };

  const inspectEmbeddedAssets = () => {
    return {
      deliveryMode: 'online-only',
      embeddedAvailable: false,
      embeddedPath: '',
      embeddedPackageComplete: false,
      embeddedPackageVersion: '',
      embeddedError: ''
    };
  };

  const inspectAssets = () => {
    const discovery = communityDiscovery();
    const communityInfo = {
      communityPaths: discovery.entries.map((entry) => entry.path),
      communityDetectionError: discovery.error || ''
    };
    let fallback = null;
    for (const root of discovery.entries.map((entry) => entry.path)) {
      const packagePath = path.join(root, catalog.assetPackageName);
      if (!fs.existsSync(packagePath)) continue;
      try {
        const result = { ...communityInfo, communityFound: true, communityPath: root, ...inspectAssetPackage(packagePath) };
        if (result.packageComplete) return result;
        if (!fallback) fallback = result;
      } catch (error) {
        if (!fallback) {
          fallback = {
            ...communityInfo,
            communityFound: true,
            communityPath: root,
            packagePath,
            packageComplete: false,
            packageFilesComplete: false,
            packageVersion: '',
            expectedPackageVersion: catalog.assetPackageVersion,
            assetCount: catalog.assets.length,
            packageError: error?.message || String(error)
          };
        }
      }
    }
    return fallback || {
      ...communityInfo,
      communityFound: false,
      packageComplete: false,
      packageFilesComplete: false,
      packageVersion: '',
      expectedPackageVersion: catalog.assetPackageVersion,
      assetCount: catalog.assets.length
    };
  };

  remoteUpdater = createHomebaseAssetUpdater({
    packageName: catalog.assetPackageName,
    channelUrl: assetChannelUrl,
    cacheRoot: assetCacheRoot,
    requiredAssets: catalog.assets,
    requestBuffer: options.remoteRequestBuffer,
    allowHttpForTests: options.allowHttpForTests === true,
    cacheTtlMs: options.remoteCacheTtlMs,
    onProgress(progress = {}) {
      sendAck({
        type: 'homebase_v1.assets.update.progress',
        commandId: null,
        status: 'progress',
        phase: progress.phase || '',
        message: progress.message || '',
        remoteVersion: progress.remoteVersion || ''
      });
    }
  });

  const inspectAssetState = () => {
    const installed = inspectAssets();
    return { ...installed, ...inspectEmbeddedAssets(), ...remoteUpdater.snapshot(installed), assetCatalog: readActiveAssetCatalog(installed) };
  };

  const atomicallyInstallAssetPackage = (sourcePackage, expectedVersion, installOptions = {}) => {
    const source = inspectAssetPackage(sourcePackage, { packageVersion: expectedVersion, assets: catalog.assets });
    if (!source.packageComplete) throw new Error(`Assetquelle ${expectedVersion} ist unvollständig oder hat die falsche Version.`);
    const discovery = communityDiscovery();
    const communityRoot = selectCommunityFolder(discovery, [catalog.assetPackageName, catalog.scenePackageName]);
    const target = path.join(communityRoot, catalog.assetPackageName);
    const staging = path.join(communityRoot, `${catalog.assetPackageName}.__staging`);
    const backup = path.join(communityRoot, `${catalog.assetPackageName}.__backup`);
    assertCommunityChild(target, communityRoot);
    assertCommunityChild(staging, communityRoot);
    assertCommunityChild(backup, communityRoot);
    fs.rmSync(staging, { recursive: true, force: true });
    if (!fs.existsSync(target) && fs.existsSync(backup)) {
      fs.renameSync(backup, target);
      log(`HOMEBASE_ASSETS_RECOVERED path="${target}"`);
    } else {
      fs.rmSync(backup, { recursive: true, force: true });
    }
    const previous = inspectAssets();
    const sameTarget = samePath(previous.packagePath, target);
    if (installOptions.skipIfSameOrNewer && previous.packageComplete && sameTarget && compareVersions(previous.packageVersion, expectedVersion) >= 0) {
      return { path: target, communityPath: communityRoot, packageVersion: previous.packageVersion, unchanged: true, previousVersion: previous.packageVersion, source: installOptions.source || 'embedded' };
    }
    copyRecursive(sourcePackage, staging);
    const staged = inspectAssetPackage(staging, { packageVersion: expectedVersion, assets: catalog.assets });
    if (!staged.packageComplete) throw new Error(`Vorbereitete Assetversion ${staged.packageVersion || '(ohne Version)'} ist unvollständig.`);
    let previousMoved = false;
    try {
      if (fs.existsSync(target)) {
        fs.renameSync(target, backup);
        previousMoved = true;
      }
      fs.renameSync(staging, target);
      const installed = inspectAssetPackage(target, { packageVersion: expectedVersion, assets: catalog.assets });
      if (!installed.packageComplete) throw new Error('Installiertes Assetpaket konnte nicht vollständig validiert werden.');
      fs.rmSync(backup, { recursive: true, force: true });
    } catch (error) {
      fs.rmSync(target, { recursive: true, force: true });
      if (previousMoved && fs.existsSync(backup)) fs.renameSync(backup, target);
      fs.rmSync(staging, { recursive: true, force: true });
      throw new Error(`Asset-Installation zurückgerollt: ${error?.message || error}`);
    }
    const selectedEntry = discovery.entries.find((entry) => samePath(entry.path, communityRoot));
    const siblingRoots = discovery.entries.filter((entry) => (
      selectedEntry && samePath(entry.packageRoot, selectedEntry.packageRoot) && !samePath(entry.path, communityRoot)
    ));
    for (const stale of siblingRoots.map((entry) => path.join(entry.path, catalog.assetPackageName))) {
      try { fs.rmSync(stale, { recursive: true, force: true }); } catch (_) {}
    }
    log(`HOMEBASE_ASSETS_INSTALLED source=${installOptions.source || 'embedded'} version=${expectedVersion} previous=${previous.packageVersion || 'none'} path="${target}"`);
    return {
      path: target,
      communityPath: communityRoot,
      packageVersion: expectedVersion,
      previousVersion: previous.packageVersion || '',
      unchanged: false,
      source: installOptions.source || 'embedded'
    };
  };

  // The asset package may arrive without this tracker installing it (other tool or
  // computer). Keep the local index in step so the next start knows its titles at once.
  const persistActiveAssetIndex = (packageVersion, assets) => {
    if (!packageVersion || !Array.isArray(assets) || !assets.length) return false;
    try {
      const current = JSON.parse(fs.readFileSync(activeAssetIndexPath, 'utf8'));
      if (current?.packageName === catalog.assetPackageName && current?.packageVersion === packageVersion) return false;
    } catch (_) {}
    try {
      fs.mkdirSync(stateRoot, { recursive: true });
      const temporary = `${activeAssetIndexPath}.tmp`;
      fs.writeFileSync(temporary, `${JSON.stringify({ packageName: catalog.assetPackageName, packageVersion, assets }, null, 2)}\n`, 'utf8');
      fs.renameSync(temporary, activeAssetIndexPath);
      log(`HOMEBASE_ASSET_INDEX_UPDATED version=${packageVersion} assets=${assets.length}`);
      return true;
    } catch (error) {
      log(`HOMEBASE_ASSET_INDEX_WRITE_ERROR error=${error?.message || error}`);
      return false;
    }
  };

  const checkRemoteAssets = async (checkOptions = {}) => {
    const installed = inspectAssets();
    const remote = await remoteUpdater.check(installed, { force: checkOptions.force === true });
    if (installed.packageComplete && installed.packageVersion === remote.remoteVersion) {
      catalog.registerRuntimeAssets(remote.remoteAssets);
      persistActiveAssetIndex(remote.remoteVersion, remote.remoteAssets);
    }
    if (checkOptions.notify === true) {
      sendAck({
        type: 'homebase_v1.assets.update.status',
        commandId: null,
        status: 'ok',
        ...remote
      });
    }
    return remote;
  };

  const installRemoteAssets = async (installOptions = {}) => {
    if (simulatorRunning()) {
      const error = new Error('MSFS läuft noch. Vor dem Asset-Update bitte den Simulator schließen.');
      error.code = 'SIM_RUNNING';
      throw error;
    }
    const previous = inspectAssets();
    let prepared = null;
    try {
      prepared = await remoteUpdater.prepare(installOptions.force === true ? {} : previous);
      if (prepared.unchanged) {
        return { path: previous.packagePath || '', communityPath: previous.communityPath || '', packageVersion: previous.packageVersion, previousVersion: previous.packageVersion, unchanged: true, source: 'remote' };
      }
      const version = prepared.release.stable.packageVersion;
      const result = atomicallyInstallAssetPackage(prepared.packageRoot, version, { source: 'remote', skipIfSameOrNewer: false });
      fs.mkdirSync(stateRoot, { recursive: true });
      const temporary = `${activeAssetIndexPath}.tmp`;
      fs.writeFileSync(temporary, `${JSON.stringify(prepared.release.index, null, 2)}\n`, 'utf8');
      fs.renameSync(temporary, activeAssetIndexPath);
      catalog.registerRuntimeAssets(prepared.release.index.assets);
      sendAck({
        type: 'homebase_v1.assets.update.status',
        commandId: null,
        status: 'ok',
        ...remoteUpdater.snapshot(inspectAssets())
      });
      return result;
    } finally {
      prepared?.cleanup?.();
      cleanupAssetStaging();
    }
  };

  const uninstallAssets = () => {
    if (simulatorRunning()) {
      const error = new Error('MSFS läuft noch. Vor der Asset-Deinstallation bitte den Simulator schließen.');
      error.code = 'SIM_RUNNING';
      throw error;
    }
    const removedPaths = [];
    const discovery = communityDiscovery();
    for (const root of discovery.entries.map((entry) => entry.path)) {
      const target = path.join(root, catalog.assetPackageName);
      assertCommunityChild(target, root);
      if (!fs.existsSync(target)) continue;
      fs.rmSync(target, { recursive: true, force: true });
      removedPaths.push(target);
    }
    try { fs.rmSync(activeAssetIndexPath, { force: true }); } catch (_) {}
    try { fs.rmSync(assetCacheRoot, { recursive: true, force: true }); } catch (_) {}
    remoteUpdater.invalidate();
    log(`HOMEBASE_ASSETS_UNINSTALLED removed="${removedPaths.join(',')}"`);
    return { removedPaths };
  };

  // Compatibility alias for older app versions. Future tracker builds no
  // longer contain an offline copy and always use the verified release channel.
  const installAssets = async () => installRemoteAssets();

  readActiveAssetCatalog();

  const stopSimulator = () => {
    if (!simulatorRunning()) return { message: 'MSFS war bereits geschlossen.' };
    execFileSync('taskkill.exe', ['/IM', 'FlightSimulator2024.exe', '/T'], { windowsHide: true, timeout: 15000 });
    return { message: 'Das Beenden von MSFS wurde angefordert. Der Build wartet, bis der Prozess vollständig geschlossen ist.' };
  };

  const execute = async (command) => {
    const type = String(command?.type || '');
    if (type === 'homebase_v1.assets.status') {
      ack(command, 'assets.status', { status: 'ok', ...inspectAssetState() });
      return;
    }
    if (type === 'homebase_v1.assets.install') {
      if (command?.confirmed !== true) throw Object.assign(new Error('Ausdrückliche Bestätigung zur Asset-Installation fehlt.'), { code: 'CONFIRMATION_REQUIRED' });
      const result = await installAssets();
      ack(command, 'assets.install', {
        status: 'ok',
        message: result.unchanged
          ? `Homebase-Assetpaket ${result.packageVersion} ist bereits auf dem Serverstand.`
          : `Homebase-Assetpaket ${result.packageVersion} wurde vom Releasekanal geladen, geprüft und sicher installiert.`,
        ...result
      });
      return;
    }
    if (type === 'homebase_v1.assets.update.check') {
      const result = await checkRemoteAssets({ force: command?.force === true });
      ack(command, 'assets.update.check', { status: 'ok', ...inspectAssetState(), ...result });
      return;
    }
    if (type === 'homebase_v1.assets.update.install') {
      if (command?.confirmed !== true) throw Object.assign(new Error('Ausdrückliche Bestätigung zum Asset-Download und zur Installation fehlt.'), { code: 'CONFIRMATION_REQUIRED' });
      const result = await installRemoteAssets();
      ack(command, 'assets.update.install', {
        status: 'ok',
        message: result.unchanged
          ? `Homebase-Assetpaket ${result.packageVersion} ist bereits auf dem Serverstand.`
          : `Homebase-Assetpaket ${result.packageVersion} wurde vom Releasekanal geladen, geprüft und sicher installiert.`,
        ...result
      });
      return;
    }
    if (type === 'homebase_v1.assets.uninstall') {
      if (command?.confirmed !== true) throw Object.assign(new Error('Ausdrückliche Bestätigung zur Asset-Deinstallation fehlt.'), { code: 'CONFIRMATION_REQUIRED' });
      const result = uninstallAssets();
      ack(command, 'assets.uninstall', {
        status: 'ok',
        message: result.removedPaths.length
          ? 'Das gemeinsame Homebase-Assetpaket wurde entfernt. Persönliche Homebase-Daten und Szenen bleiben erhalten.'
          : 'Das gemeinsame Homebase-Assetpaket war nicht installiert.',
        ...result
      });
      return;
    }
    if (type === 'homebase_v1.package.status') {
      ack(command, 'package.status', { status: 'ok', ...await status(await simulatorRunningForStatus()) });
      return;
    }
    if (type === 'homebase_v1.simulator.status') {
      ack(command, 'simulator.status', { status: 'ok', running: await simulatorRunningForStatus() });
      return;
    }
    if (type === 'homebase_v1.simulator.stop') {
      if (command?.confirmed !== true) throw Object.assign(new Error('Ausdrückliche Bestätigung zum Beenden von MSFS fehlt.'), { code: 'CONFIRMATION_REQUIRED' });
      ack(command, 'simulator.stop', { status: 'ok', ...stopSimulator() });
      return;
    }
    if (type === 'homebase_v1.package.prepare') {
      const result = prepare(command?.config);
      ack(command, 'package.prepare', {
        status: 'ok',
        message: result.compileMode === 'spawn-only' ? 'SDK-Projekt nur mit dem startbaren Parkplatz erzeugt.' : `SDK-Projekt mit ${result.objectCount} Objekt(en) erzeugt.`,
        ...result
      });
      return;
    }
    if (type === 'homebase_v1.package.build') {
      const result = await build(command?.config);
      ack(command, 'package.build', { status: 'ok', message: 'Homebase-Szenenpaket wurde mit dem offiziellen SDK gebaut.', ...result });
      return;
    }
    if (type === 'homebase_v1.package.install') {
      if (command?.confirmed !== true) throw Object.assign(new Error('Ausdrückliche Bestätigung zur Installation fehlt.'), { code: 'CONFIRMATION_REQUIRED' });
      const result = install();
      ack(command, 'package.install', { status: 'ok', message: 'Homebase wurde atomar installiert und geprüft.', ...result });
      return;
    }
    if (type === 'homebase_v1.package.uninstall') {
      if (command?.confirmed !== true) throw Object.assign(new Error('Ausdrückliche Bestätigung zur Deinstallation fehlt.'), { code: 'CONFIRMATION_REQUIRED' });
      const result = uninstall();
      ack(command, 'package.uninstall', { status: 'ok', message: result.removedPaths.length ? 'Homebase wurde aus den Community-Ordnern entfernt.' : 'Homebase war nicht installiert.', ...result });
      return;
    }
    throw new Error(`Unbekannter Homebase-Paketbefehl: ${type}`);
  };

  return {
    capabilities: ['homebase-assets-install', 'homebase-assets-online-only-v1', 'homebase-assets-remote-update', 'homebase-assets-uninstall', 'homebase-package-prepare', 'homebase-package-build', 'homebase-package-install', 'homebase-package-rollback'],
    handleCommand(command) {
      const type = String(command?.type || '');
      if (!/^homebase_v1\.(assets|package|simulator)\./.test(type)) return false;
      queue = queue.catch(() => {}).then(() => execute(command)).catch((error) => {
        const suffix = type.replace(/^homebase_v1\./, '');
        ack(command, suffix, {
          status: 'error',
          code: error?.code || '',
          error: error?.message || String(error),
          message: error?.message || String(error)
        });
        log(`HOMEBASE_PACKAGE_ERROR type=${type} error=${error?.message || error}`);
      });
      return true;
    },
    status,
    inspectAssets,
    inspectEmbeddedAssets,
    inspectAssetState,
    inspectInstalledScene,
    installAssets,
    checkRemoteAssets,
    installRemoteAssets,
    uninstallAssets
  };
}

module.exports = {
  createHomebasePackageService,
  createSceneXml,
  normalizeConfig,
  tasklistHasSimulatorProcess,
  validateLayoutPackage,
  waitForSimulatorExit,
  candidateUserCfgFiles,
  parseInstalledPackagesPath,
  discoverCommunityFolders,
  selectCommunityFolder
};
