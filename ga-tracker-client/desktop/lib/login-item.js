// "Mit Windows starten": Eintrag im Windows-Autostart des angemeldeten Benutzers
// (HKCU\...\CurrentVersion\Run). Windows selbst ist die Wahrheit, nicht die Konfiguration:
// schaltet der Nutzer den Eintrag im Task-Manager ab, zeigt die App das an.
// Der Wertname ist fest, damit der Deinstaller denselben Eintrag entfernen kann
// (installer/uninstall-login-item.nsh).

const LOGIN_ITEM_NAME = 'VFR Multitool Tracker';
const LOGIN_START_ARG = '--login-start';

function loginItemQuery() {
  return { name: LOGIN_ITEM_NAME, args: [LOGIN_START_ARG] };
}

// Windows: getLoginItemSettings kennt keinen eigenen Wertnamen. `openAtLogin` prueft nur den
// Eintrag unter der AppUserModelId und bleibt fuer unseren Namen immer false (Desktop 1.7.20:
// Schalter sprang zurueck). Deshalb den eigenen Eintrag in `launchItems` suchen.
function ownLaunchItem(settings) {
  const items = Array.isArray(settings?.launchItems) ? settings.launchItems : [];
  const wanted = LOGIN_ITEM_NAME.toLowerCase();
  return items.find((item) => String(item?.name || '').toLowerCase() === wanted
    && String(item?.scope || 'user') === 'user') || null;
}

function loginItemState(app, platform = process.platform) {
  // Nur die installierte Windows-App: im Entwicklungsstart wuerde electron.exe eingetragen.
  if (platform !== 'win32' || !app?.isPackaged) {
    return { supported: false, enabled: false, blockedByWindows: false };
  }
  try {
    const settings = app.getLoginItemSettings({ args: [LOGIN_START_ARG] }) || {};
    const item = ownLaunchItem(settings);
    const enabled = Boolean(item);
    return {
      supported: true,
      enabled,
      // Eintrag vorhanden, aber im Task-Manager bzw. in den Windows-Einstellungen deaktiviert.
      blockedByWindows: enabled && item.enabled === false
    };
  } catch (_) {
    return { supported: false, enabled: false, blockedByWindows: false };
  }
}

function setLoginItem(app, enabled, platform = process.platform) {
  const before = loginItemState(app, platform);
  if (!before.supported) return { ok: false, message: 'Mit Windows starten gibt es nur in der installierten Windows-App.', loginItem: before };
  app.setLoginItemSettings({ ...loginItemQuery(), openAtLogin: enabled === true });
  const after = loginItemState(app, platform);
  const ok = after.enabled === (enabled === true);
  return {
    ok,
    message: ok ? '' : 'Windows hat den Autostart-Eintrag nicht übernommen.',
    loginItem: after
  };
}

function startedAtLogin(argv = process.argv) {
  return Array.isArray(argv) && argv.includes(LOGIN_START_ARG);
}

module.exports = { LOGIN_ITEM_NAME, LOGIN_START_ARG, loginItemState, setLoginItem, startedAtLogin };
