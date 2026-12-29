'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_PACKAGE_TOOL, createSdkLocator } = require('./msfs-sdk-locator.js');

const tool = (root) => `${root}\\Tools\\bin\\fspackagetool.exe`;
function locator({ files = [], environment = {}, registry = {}, versions = {}, ...rest } = {}) {
  const known = new Set(files.map((file) => file.toLowerCase()));
  const calls = [];
  const instance = createSdkLocator({
    platform: 'win32', environment,
    fileExists: async (file) => known.has(file.toLowerCase()),
    readVersion: async (file) => { if (!(file in versions)) throw new Error('missing'); return versions[file]; },
    runRegistry: async (args) => { calls.push(args[1]); return registry[args[1]] || ''; },
    ...rest
  });
  return { ...instance, known, calls };
}
const FOLDERS = 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Installer\\Folders';

test('the default folder still wins without asking the registry', async () => {
  const sdk = locator({ files: [DEFAULT_PACKAGE_TOOL, tool('D:\\MSFS 2024 SDK')] });
  assert.equal((await sdk.locate()).path, DEFAULT_PACKAGE_TOOL);
  assert.deepEqual(sdk.calls, []);
});

test('the manual override keeps priority', async () => {
  const sdk = locator({ files: [DEFAULT_PACKAGE_TOOL, 'E:\\x\\fspackagetool.exe'], environment: { MSFS_PACKAGE_TOOL: '"E:\\x\\fspackagetool.exe"' } });
  assert.equal((await sdk.locate()).path, 'E:\\x\\fspackagetool.exe');
});

test('a stale override does not hide an installed SDK', async () => {
  const sdk = locator({ files: [DEFAULT_PACKAGE_TOOL], environment: { MSFS_PACKAGE_TOOL: 'E:\\gone\\fspackagetool.exe' } });
  assert.equal((await sdk.locate()).source, 'default');
});

test('environment variable with an own folder name and trailing backslash', async () => {
  const sdk = locator({ files: [tool('F:\\Entwicklung\\Sim')], environment: { MSFS2024_SDK: 'F:\\Entwicklung\\Sim\\' } });
  assert.equal((await sdk.locate()).source, 'environment');
});

test('environment value written after the tracker started is read from the registry', async () => {
  const sdk = locator({ files: [tool('G:\\Mein SDK')], registry: { 'HKCU\\Environment': '\r\nHKEY_CURRENT_USER\\Environment\r\n    MSFS2024_SDK    REG_SZ    G:\\Mein SDK\\\r\n\r\n' } });
  assert.equal((await sdk.locate()).path, tool('G:\\Mein SDK'));
});

test('installer folders find any folder name and skip the MSFS 2020 SDK', async () => {
  const sdk = locator({
    files: [tool('D:\\MSFS SDK'), tool('D:\\Tools\\Flusi SDK')],
    versions: { 'D:\\MSFS SDK\\version.txt': '0.24.5', 'D:\\Tools\\Flusi SDK\\version.txt': '1.7.2' },
    registry: { [FOLDERS]: `\r\n${FOLDERS}\r\n    C:\\Program Files\\Other\\    REG_SZ    \r\n    D:\\MSFS SDK\\Tools\\bin\\    REG_SZ    1\r\n    D:\\Tools\\Flusi SDK\\Tools\\bin\\    REG_SZ    \r\n` }
  });
  const found = await sdk.locate();
  assert.equal(found.path, tool('D:\\Tools\\Flusi SDK'));
  assert.equal(found.source, 'registry-installer');
});

test('other drives are searched last', async () => {
  const sdk = locator({ files: [tool('H:\\MSFS 2024 SDK')] });
  assert.equal((await sdk.locate()).source, 'drive');
});

test('nothing installed, then installed while running, then removed', async () => {
  const sdk = locator();
  assert.equal(await sdk.locate(), null);
  sdk.known.add(tool('D:\\MSFS 2024 SDK').toLowerCase());
  assert.equal((await sdk.locate()).path, tool('D:\\MSFS 2024 SDK'));
  sdk.known.clear();
  assert.equal(await sdk.locate(), null);
});

test('a hanging drive or registry does not block the answer', async () => {
  const sdk = locator({
    fileExists: (file) => (file.startsWith('Z:') ? new Promise(() => {}) : Promise.resolve(file === tool('D:\\MSFS 2024 SDK'))),
    runRegistry: () => new Promise(() => {})
  });
  const started = Date.now();
  // Haelt den Prozess wach, weil die Zeitgrenzen selbst ihn nicht offen halten.
  const keepAlive = setInterval(() => {}, 100);
  try { assert.equal((await sdk.locate()).path, tool('D:\\MSFS 2024 SDK')); } finally { clearInterval(keepAlive); }
  assert.ok(Date.now() - started < 9000);
});
