const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { LOGIN_ITEM_NAME, LOGIN_START_ARG, loginItemState, setLoginItem, startedAtLogin } = require('../lib/login-item');

function fakeApp({ packaged = true, approved = true } = {}) {
  const calls = { get: [], set: [] };
  let open = false;
  return {
    calls,
    isPackaged: packaged,
    getLoginItemSettings(query) {
      calls.get.push(query);
      return { openAtLogin: open, executableWillLaunchAtLogin: open && approved };
    },
    setLoginItemSettings(settings) {
      calls.set.push(settings);
      open = settings.openAtLogin === true;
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
  const result = setLoginItem(app, true, 'win32');
  assert.equal(result.ok, true);
  assert.deepEqual(result.loginItem, { supported: true, enabled: true, blockedByWindows: false });
  assert.deepEqual(app.calls.set[0], { name: LOGIN_ITEM_NAME, args: [LOGIN_START_ARG], openAtLogin: true });
  // Abfrage mit denselben Argumenten, sonst meldet Windows den Eintrag nicht als vorhanden.
  for (const query of app.calls.get) assert.deepEqual(query, { name: LOGIN_ITEM_NAME, args: [LOGIN_START_ARG] });
  assert.equal(setLoginItem(app, false, 'win32').loginItem.enabled, false);
});

test('an entry switched off in Task Manager is reported as blocked', () => {
  const app = fakeApp({ approved: false });
  assert.equal(setLoginItem(app, true, 'win32').loginItem.blockedByWindows, true);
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
