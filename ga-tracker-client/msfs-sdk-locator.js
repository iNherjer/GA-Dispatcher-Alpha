'use strict';

// Findet das MSFS-2024-SDK auch ausserhalb von C:. Mehrere unabhaengige Quellen, jede wird am
// vorhandenen Programm geprueft; keine davon ist Voraussetzung.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const win = path.win32;
const DEFAULT_SDK_ROOT = 'C:\\MSFS 2024 SDK';
const TOOL_PARTS = ['Tools', 'bin', 'fspackagetool.exe'];
const DEFAULT_PACKAGE_TOOL = win.join(DEFAULT_SDK_ROOT, ...TOOL_PARTS);
const PROBE_TIMEOUT_MS = 2500;
const REGISTRY_QUERIES = [
  { source: 'registry-env', args: ['query', 'HKCU\\Environment', '/v', 'MSFS2024_SDK'] },
  { source: 'registry-env', args: ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment', '/v', 'MSFS2024_SDK'] },
  // Der Windows Installer fuehrt hier alle Ordner, die MSI-Pakete angelegt haben.
  { source: 'registry-installer', args: ['query', 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Installer\\Folders', '/reg:64'] }
];

const clean = (value) => String(value || '').trim().replace(/^"+|"+$/g, '').trim();

function toolFromRoot(value) {
  const root = clean(value);
  if (!/^[a-z]:[\\/]/i.test(root)) return '';
  if (/[\\/]fspackagetool\.exe$/i.test(root)) return win.normalize(root);
  if (/[\\/]tools[\\/]bin[\\/]?$/i.test(root)) return win.join(root, 'fspackagetool.exe');
  return win.join(root, ...TOOL_PARTS);
}

function parseRegistry(source, output) {
  return String(output || '').split(/\r?\n/).flatMap((line) => {
    if (source === 'registry-env') {
      const match = line.match(/^\s+MSFS2024_SDK\s+REG_(?:EXPAND_)?SZ\s+(.+?)\s*$/i);
      return match ? [match[1]] : [];
    }
    const match = line.match(/^\s+([a-z]:\\.*?\\tools\\bin\\?)\s+REG_(?:EXPAND_)?SZ\b/i);
    return match ? [match[1]] : [];
  });
}

function withTimeout(promise, fallback, timeoutMs = PROBE_TIMEOUT_MS) {
  let timer = null;
  const limit = new Promise((resolve) => { timer = setTimeout(() => resolve(fallback), timeoutMs); timer.unref?.(); });
  return Promise.race([Promise.resolve(promise).catch(() => fallback), limit]).finally(() => clearTimeout(timer));
}

function runRegistry(args) {
  return new Promise((resolve) => {
    execFile('reg.exe', args, { encoding: 'utf8', windowsHide: true, timeout: PROBE_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024 },
      (error, output) => resolve(error ? '' : output));
  });
}

async function fileExists(file) {
  return (await fs.promises.stat(file)).isFile();
}

async function readVersion(file) {
  return fs.promises.readFile(file, 'utf8');
}

function createSdkLocator(options = {}) {
  const environment = options.environment || process.env;
  const platform = options.platform || process.platform;
  const registry = options.runRegistry || runRegistry;
  const exists = options.fileExists || fileExists;
  const version = options.readVersion || readVersion;
  const log = options.log || (() => {});
  let found = null;
  let inFlight = null;

  // Das SDK fuer MSFS 2020 (Version 0.x) hat dasselbe Programm, baut aber keine 2024er Pakete.
  async function usable(tool, explicit = false) {
    if (!tool || !await withTimeout(exists(tool), false)) return false;
    if (explicit) return true;
    const text = await withTimeout(version(win.join(win.dirname(tool), '..', '..', 'version.txt')), '');
    return !/^\D*0\./.test(String(text || ''));
  }

  async function firstUsable(entries) {
    const checked = await Promise.all(entries.map(async (entry) => (await usable(entry.path, entry.explicit) ? entry : null)));
    return checked.find(Boolean) || null;
  }

  async function search() {
    const override = clean(environment.MSFS_PACKAGE_TOOL);
    const direct = await firstUsable([
      ...(override ? [{ source: 'override', path: override, explicit: true }] : []),
      { source: 'environment', path: toolFromRoot(environment.MSFS2024_SDK) },
      { source: 'default', path: DEFAULT_PACKAGE_TOOL }
    ]);
    if (direct || platform !== 'win32') return direct;
    const outputs = await Promise.all(REGISTRY_QUERIES.map(async (query) =>
      parseRegistry(query.source, await withTimeout(registry(query.args), '', PROBE_TIMEOUT_MS + 500))
        .map((value) => ({ source: query.source, path: toolFromRoot(value) }))));
    const registered = await firstUsable(outputs.flat());
    if (registered) return registered;
    const drives = 'DEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    const folders = ['MSFS 2024 SDK', 'MSFS\\MSFS 2024 SDK', 'Program Files\\MSFS 2024 SDK', 'Games\\MSFS 2024 SDK', 'SDK\\MSFS 2024 SDK'];
    return firstUsable([...folders.slice(1).map((folder) => `C:\\${folder}`), ...drives.flatMap((drive) => folders.map((folder) => `${drive}:\\${folder}`))]
      .map((root) => ({ source: 'drive', path: toolFromRoot(root) })));
  }

  function locate() {
    if (inFlight) return inFlight;
    inFlight = (async () => {
      if (found && await usable(found.path, true)) return found;
      const previous = found;
      found = await search().catch(() => null);
      if (found) log(`HOMEBASE_SDK_FOUND source=${found.source} path="${found.path}"`);
      else if (previous) log(`HOMEBASE_SDK_LOST path="${previous.path}"`);
      return found;
    })().finally(() => { inFlight = null; });
    return inFlight;
  }

  return { locate };
}

module.exports = { DEFAULT_PACKAGE_TOOL, createSdkLocator, parseRegistry, toolFromRoot };
