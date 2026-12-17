const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { LOGIN_ITEM_NAME, LOGIN_START_ARG, loginItemState, setLoginItem, startedAtLogin } = require('../lib/login-item');

// Verhalten wie Electron 43 unter Windows (shell/browser/browser_win.cc):
// - getLoginItemSettings ignoriert einen eigenen Namen, `openAtLogin` bleibt false;
// - launchItems enthaelt Run-Eintraege, deren Programm zum Suchpfad passt. Der Suchpfad ist
//   `options.path` oder - ohne path - der UNGEQUOTETE eigene EXE-Pfad, beide per
//   CommandLine::FromString zerlegt: ohne Anfuehrungszeichen endet das Programm am ersten Leerzeichen.
const EXE = 'C:\\Users\\pilot\\AppData\\Local\\Programs\\VFR Multitool Tracker\\VFR Multitool Tracker.exe';

function programOf(commandLine) {
  const text = String(commandLine || '').trim();
  if (text.startsWith('"')) return text.slice(1, text.indexOf('"', 1));
  const space = text.indexOf(' ');
  return space < 0 ? text : text.slice(0, space);
}

function fakeApp({ packaged = true, approved = true, exe = EXE } = {}) {
  const calls = { get: [], set: [] };
  const run = new Map();
  return {
    calls,
    isPackaged: packaged,
    getLoginItemSettings(query) {
      calls.get.push(query);
      const lookup = programOf(query?.path || exe).toLowerCase();
      const launchItems = [...run.entries()]
        .filter(([, value]) => programOf(value).toLowerCase() === lookup)
        .map(([name, value]) => ({ name, path: programOf(value), args: [], scope: 'user', enabled: approved }));
      return { openAtLogin: false, executableWillLaunchAtLogin: launchItems.length > 0 && approved, launchItems };
    },
    setLoginItemSettings(settings) {
      calls.set.push(settings);
      // Beim Schreiben quotet Electron den Pfad korrekt (FormatCommandLineString).
      if (settings.openAtLogin) run.set(settings.name, `"${exe}" ${settings.args.join(' ')}`);
      else run.delete(settings.name);
    }
  };
}

test('login item is only offered in the installed Windows app', () => {
  assert.equal(loginItemState(fakeApp(), 'darwin').supported, false);
  assert.equal(loginItemState(fakeApp({ packaged: false }), 'win32').supported, false);
  const unsupported = setLoginItem(fakeApp({ packaged: false }), true, 'win32');
  assert.equal(unsupported.ok, false);
  assert.equal(loginItemState(fakeApp(), 'win32').supported, true);
});

test('switching on writes the named entry with the login argument and reads it back', () => {
  const app = fakeApp();
  const result = setLoginItem(app, true, 'win32', EXE);
  assert.equal(result.ok, true);
  assert.deepEqual(result.loginItem, { supported: true, enabled: true, blockedByWindows: false });
  assert.deepEqual(app.calls.set[0], { name: LOGIN_ITEM_NAME, args: [LOGIN_START_ARG], openAtLogin: true });
  // Ein fremder Eintrag mit anderem Namen zaehlt nicht.
  assert.equal(loginItemState({ isPackaged: true, getLoginItemSettings: () => ({ openAtLogin: true, launchItems: [{ name: 'Other', scope: 'user', enabled: true }] }) }, 'win32').enabled, false);
  assert.equal(setLoginItem(app, false, 'win32', EXE).loginItem.enabled, false);
  // Gelesen wird mit gequotetem eigenen Pfad, sonst findet Electron bei Leerzeichen nichts.
  assert.equal(app.calls.get[0].path, `"${EXE}"`);
});

test('an entry switched off in Task Manager is reported as blocked', () => {
  const app = fakeApp({ approved: false });
  assert.equal(setLoginItem(app, true, 'win32', EXE).loginItem.blockedByWindows, true);
});

test('an install path with spaces is found (Desktop 1.7.21 field bug)', () => {
  const app = fakeApp();
  app.setLoginItemSettings({ name: LOGIN_ITEM_NAME, args: [LOGIN_START_ARG], openAtLogin: true });
  // Ohne eigenen Pfad (Verhalten bis 1.7.21) bleibt der Eintrag unsichtbar.
  assert.equal(app.getLoginItemSettings({ args: [LOGIN_START_ARG] }).launchItems.length, 0);
  assert.equal(loginItemState(app, 'win32', EXE).enabled, true);
  // Bereits gequotete Pfade werden nicht doppelt gequotet.
  assert.equal(loginItemState(app, 'win32', `"${EXE}"`).enabled, true);
});

test('login start is recognised from the command line', () => {
  assert.equal(startedAtLogin(['app.exe', LOGIN_START_ARG]), true);
  assert.equal(startedAtLogin(['app.exe']), false);
});

test('uninstaller removes the same entry, but not during updates', () => {
  const desktopRoot = path.resolve(__dirname, '..');
  const pkg = JSON.parse(fs.readFileSync(path.join(desktopRoot, 'package.json'), 'utf8'));
  const script = fs.readFileSync(path.join(desktopRoot, pkg.build.nsis.include), 'utf8');
  assert.match(script, /\$\{ifNot\} \$\{isUpdated\}/);
  assert.ok(script.includes(`CurrentVersion\\Run" "${LOGIN_ITEM_NAME}"`));
});
