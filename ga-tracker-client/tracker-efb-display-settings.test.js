const test = require('node:test');
const assert = require('node:assert/strict');
const { createDisplaySettingsControl } = require('./tracker-efb-display-settings');
const vr = require('./toolbar-panel/PackageSources/html_ui/InGamePanels/VfrMultitool/VrMode');

test('display settings preserve other config fields, merge modes and survive controller restart', () => {
  let config = { syncId: 'test-pilot', protectedPin: 'private', arbitrary: { unchanged: true } };
  const options = { readConfig: () => structuredClone(config), writeConfig: next => { config = next; return true; } };
  let control = createDisplaySettingsControl(options);
  assert.equal(control.snapshot().configured, false);
  assert.equal(control.update({ initialize: { fontScale2d: 1.3, fontScaleVr: 1.3 } }).ok, true);
  control.update({ mode: 'vr', fontScale: 3 });
  control.update({ mode: '2d', fontScale: 0.5 });
  control = createDisplaySettingsControl(options);
  assert.deepEqual(control.snapshot(), { fontScale2d: 0.5, fontScaleVr: 3, uiScaleVersion: 1, configured: true });
  control.update({ initialize: { fontScale2d: 1, fontScaleVr: 1 } });
  assert.equal(control.snapshot().fontScaleVr, 3);
  assert.equal(config.protectedPin, 'private');
  assert.deepEqual(config.arbitrary, { unchanged: true });
  assert.equal(Object.hasOwn(control.snapshot(), 'protectedPin'), false);
  for (const fontScale of [0.49, 3.1, NaN, Infinity, '1.5', null]) assert.equal(control.update({ mode: 'vr', fontScale }).ok, false);
  assert.equal(control.update({ mode: 'unknown', fontScale: 1 }).ok, false);
});

test('write failures do not pretend settings were persisted', () => {
  const control = createDisplaySettingsControl({ readConfig: () => ({}), writeConfig: () => false });
  assert.equal(control.update({ mode: 'vr', fontScale: 3 }).error, 'display_settings_write_failed');
  assert.equal(control.snapshot().configured, false);
});

test('native VR reader detects initial VR, events and missed changes; stop removes work', () => {
  let mode = 1, tick, event, stopped = false, cleared = false;
  const changes = [];
  const runtime = { SimVar: { GetSimVarValue(name, unit) { assert.equal(name, 'E:IS IN VR'); assert.equal(unit, 'boolean'); return mode; } },
    Coherent: { on(name, callback) { assert.equal(name, 'SwitchVRModeState'); event = callback; return { clear() { cleared = true; } }; } },
    setInterval(callback) { tick = callback; return 7; }, clearInterval(id) { assert.equal(id, 7); stopped = true; } };
  const watcher = vr.watch(runtime, value => changes.push(value));
  assert.deepEqual(changes, [true]);
  mode = 0; event(false); tick();
  assert.deepEqual(changes, [true, false]);
  mode = 1; tick();
  assert.deepEqual(changes, [true, false, true]);
  event('false'); assert.equal(changes.length, 3);
  watcher.stop(); mode = 0; event(false); tick();
  assert.equal(changes.length, 3); assert.equal(stopped && cleared, true);
  assert.equal(vr.read({}), null);
  assert.equal(vr.read({ globalVars: { vrMode: true } }), true);
});

test('UI preferences survive restart, initialize only missing fields and merge concurrent views', () => {
  let writes = 0, config = { private: 'preserved' };
  const options = { readConfig: () => structuredClone(config), writeConfig(next) { writes++; config = next; return true; } };
  let control = createDisplaySettingsControl(options);
  assert.equal(control.update({initializeUi:{telemetry:false,currentInfo:false,profileVisible:false,profileMode:'ROUTE'}}).ok,true);
  const revision = control.snapshot().uiRevision;
  control.update({initializeUi:{telemetry:true,currentInfo:true,profileVisible:true,profileMode:'AUTO'}});
  assert.equal(writes,1);assert.equal(control.snapshot().uiRevision,revision);
  control.update({ui:{nextLeg:false,profileAltitudeFt:5500,profileRateFpm:600}});control.update({mode:'vr',fontScale:2});
  control=createDisplaySettingsControl(options);
  assert.deepEqual(control.snapshot().ui,{telemetry:false,currentInfo:false,nextLeg:false,profileVisible:false,profileAltitudeFt:5500,profileRateFpm:600,profileMode:'ROUTE'});
  assert.equal(control.snapshot().fontScaleVr,2);assert.equal(config.private,'preserved');
  // Jets (Web v2663): FL410 bleibt gespeichert.
  assert.equal(control.update({ui:{profileAltitudeFt:41000}}).ok,true);assert.equal(control.snapshot().ui.profileAltitudeFt,41000);
  control.update({ui:{profileAltitudeFt:5500}});
  for(const ui of [{telemetry:'false'},{token:false},{profileMode:'wrong'},{telemetry:false,private:true},{profileAltitudeFt:46000},{profileRateFpm:'600'},[]])assert.equal(control.update({ui}).ok,false);
});


test('UI initialization cannot swallow the independent legacy scale migration', () => {
  let config = {};
  const control = createDisplaySettingsControl({ readConfig: () => config, writeConfig(next) { config = next; return true; } });
  control.update({initializeUi:{telemetry:false}});
  assert.equal(control.snapshot().uiScaleVersion,0);
  control.update({initialize:{fontScale2d:1.3,fontScaleVr:1.8}});
  assert.equal(control.snapshot().fontScale2d,1.3);assert.equal(control.snapshot().fontScaleVr,1.8);
  assert.equal(control.snapshot().ui.telemetry,false);
});


test('status polling uses RAM; a successful control update refreshes the shared snapshot', () => {
  let reads = 0, config = {};
  const control = createDisplaySettingsControl({ readConfig() { reads++; return config; }, writeConfig(next) { config = next; return true; } });
  for (let i = 0; i < 100; i++) control.publicState();
  assert.equal(reads,1);
  control.update({ui:{telemetry:false}});
  const afterUpdate = reads;
  for (let i = 0; i < 100; i++) assert.equal(control.publicState().ui.telemetry,false);
  assert.equal(reads,afterUpdate);
});

test('clock selection is presentation-only, persisted and shared across EFB views', () => {
  let config = { pilot:'private', efbDisplay:{ui:{telemetry:false}} };
  const control = createDisplaySettingsControl({readConfig:()=>config,writeConfig:value=>{config=value;return true;}});
  assert.equal(control.update({initializeUi:{clockSource:'simulator',clockZone:'utc'}}).ok,true);
  assert.equal(control.update({ui:{clockSource:'device',clockZone:'local'}}).ok,true);
  assert.equal(config.pilot,'private');
  assert.deepEqual(control.snapshot().ui,{telemetry:false,clockSource:'device',clockZone:'local'});
  for(const patch of [{clockSource:'bad'},{clockZone:'bad'},{clockSource:true}]) assert.equal(control.update({ui:patch}).ok,false);
  const restored=createDisplaySettingsControl({readConfig:()=>config,writeConfig:()=>false});
  assert.equal(restored.snapshot().ui.clockZone,'local');
});


test('drag zoom preference persists across controller restart and concurrent view patches', () => {
  let config = { efbDisplay: { ui: { autoZoom: true, compass: false } } };
  const options = { readConfig: () => config, writeConfig: value => { config = value; return true; } };
  const control = createDisplaySettingsControl(options);
  assert.equal(control.update({ ui: { zoomControl: true } }).ok, true);
  control.update({ ui: { telemetry: false } });
  const restored = createDisplaySettingsControl(options);
  assert.deepEqual(restored.snapshot().ui, { autoZoom: true, compass: false, zoomControl: true, telemetry: false });
  assert.equal(restored.update({ ui: { zoomControl: 'true' } }).ok, false);
  assert.equal(restored.update({ ui: { zoomControl: false } }).ok, true);
  assert.equal(config.efbDisplay.ui.zoomControl, false);
});

test('clock skin choice is additive, validated and persisted across views',()=>{
 let config={efbDisplay:{ui:{clockSource:'device',clockZone:'utc'}}};
 const control=createDisplaySettingsControl({readConfig:()=>config,writeConfig:value=>{config=value;return true;}});
 assert.equal(control.update({ui:{clockSkin:'watch'}}).ok,true);
 assert.equal(control.snapshot().ui.clockSkin,'watch');assert.equal(control.snapshot().ui.clockZone,'utc');
 assert.equal(control.update({ui:{clockSkin:'invalid'}}).ok,false);
 assert.equal(createDisplaySettingsControl({readConfig:()=>config,writeConfig:()=>false}).snapshot().ui.clockSkin,'watch');
});

test('EFB media player choice survives a simulator restart via Tracker config',()=>{
 let config={efbDisplay:{ui:{clockSkin:'watch'}}};
 const options={readConfig:()=>config,writeConfig:value=>{config=value;return true;}};
 const control=createDisplaySettingsControl(options);
 assert.equal(control.update({ui:{mediaEnabled:true,mediaSkin:'ipod'}}).ok,true);
 // A fresh view seeds defaults after its storage was wiped; stored choice wins.
 const restored=createDisplaySettingsControl(options);
 assert.equal(restored.update({initializeUi:{mediaEnabled:false,mediaSkin:'winamp'}}).ok,true);
 assert.equal(restored.snapshot().ui.mediaEnabled,true);assert.equal(restored.snapshot().ui.mediaSkin,'ipod');
 assert.equal(restored.snapshot().ui.clockSkin,'watch');
 assert.equal(restored.update({ui:{mediaSkin:'invalid'}}).ok,false);
 assert.equal(restored.update({ui:{mediaEnabled:'yes'}}).ok,false);
});

test('EFB media player zoom is kept per view instance and skin, never shared',()=>{
 let config={};
 const control=createDisplaySettingsControl({readConfig:()=>config,writeConfig:value=>{config=value;return true;}});
 assert.equal(control.update({ui:{mediaScales:{'physical-2d':{ipod:1.3}}}}).ok,true);
 assert.equal(control.update({ui:{mediaScales:{'toolbar-vr':{ipod:0.7}}}}).ok,true);
 assert.equal(control.update({ui:{mediaScales:{'physical-2d':{watch:1.1}}}}).ok,true);
 assert.deepEqual(control.snapshot().ui.mediaScales,{'physical-2d':{ipod:1.3,watch:1.1},'toolbar-vr':{ipod:0.7}});
 const revision=control.snapshot().uiRevision;
 assert.equal(control.update({ui:{mediaScales:{'physical-2d':{ipod:1.3}}}}).ok,true);
 assert.equal(control.snapshot().uiRevision,revision);
 for (const bad of [{'physical-2d':{ipod:2}},{'physical-2d':{ipod:'1.2'}},{'cockpit-2d':{ipod:1}},{'physical-2d':{classic:1}}]) assert.equal(control.update({ui:{mediaScales:bad}}).ok,false);
 assert.deepEqual(createDisplaySettingsControl({readConfig:()=>config,writeConfig:()=>false}).snapshot().ui.mediaScales,{'physical-2d':{ipod:1.3,watch:1.1},'toolbar-vr':{ipod:0.7}});
});

test('UI language is a display setting: de/en only, start value from the desktop app, other ui keys kept', () => {
  let config = { efbDisplay: { fontScale2d: 1, fontScaleVr: 1, uiScaleVersion: 1, ui: { lowFps: true }, uiRevision: 4 } };
  const options = { readConfig: () => structuredClone(config), writeConfig: next => { config = next; return true; } };
  let control = createDisplaySettingsControl(options);
  assert.equal(control.update({ ui: { language: 'en' } }).ok, true);
  assert.deepEqual(control.snapshot().ui, { lowFps: true, language: 'en' });
  assert.equal(control.snapshot().uiRevision, 5);
  for (const language of ['fr', 'EN', '', null, 1]) assert.equal(control.update({ ui: { language } }).ok, false);
  control = createDisplaySettingsControl({ ...options, initialLanguage: 'de' });
  assert.equal(control.snapshot().ui.language, 'de');
  assert.equal(control.snapshot().uiRevision, 6);
  control = createDisplaySettingsControl({ ...options, initialLanguage: 'de' });
  assert.equal(control.snapshot().uiRevision, 6, 'same start language writes nothing');
  control = createDisplaySettingsControl({ ...options, initialLanguage: 'xx' });
  assert.equal(control.snapshot().ui.language, 'de', 'invalid start value is ignored');
});

test('weather and Höhenband choices are kept per key and seeded into the EFB page', () => {
  const fs = require('node:fs');
  const { UI_STORAGE_KEYS } = require('./tracker-efb-display-settings');
  const { createTrackerEfbWebClientPage } = require('./tracker-efb-web-client');
  let config = {};
  const control = createDisplaySettingsControl({ readConfig: () => structuredClone(config), writeConfig: next => { config = next; return true; } });
  assert.equal(control.update({ initializeUi: { telemetry: true, storage: { ga_weather_source: 'metar', ga_show_clouds: 'true' } } }).ok, true);
  // Changing one switch keeps the others; a later initializeUi never overwrites stored choices.
  assert.equal(control.update({ ui: { storage: { ga_weather_source: 'dwd' } } }).ok, true);
  assert.equal(control.update({ initializeUi: { storage: { ga_weather_source: 'metar', ga_radar_active: 'true' } } }).ok, true);
  assert.deepEqual(control.snapshot().ui.storage, { ga_weather_source: 'dwd', ga_show_clouds: 'true', ga_radar_active: 'true' });
  // Unknown keys and odd values are rejected.
  assert.equal(control.update({ ui: { storage: { ga_sync_id: 'x' } } }).ok, false);
  assert.equal(control.update({ ui: { storage: { ga_weather_source: '<script>' } } }).ok, false);
  // The page writes them into localStorage before any other script.
  const page = createTrackerEfbWebClientPage({ storage: control.snapshot().ui.storage });
  const seed = page.indexOf('localStorage.setItem(k,s[k])');
  assert.ok(seed > 0 && seed < page.indexOf('<script src='));
  assert.match(page, /"ga_weather_source":"dwd"/);
  assert.doesNotMatch(createTrackerEfbWebClientPage({ storage: { x: '</script><b>' } }), /<\/script><b>/);
  // The EFB host mirrors exactly the same keys.
  const host = fs.readFileSync(require.resolve('./tracker-efb-kartentisch-host.js'), 'utf8');
  const hostKeys = JSON.parse(host.match(/var uiStorageKeys = (\[[^\]]+\])/)[1].replace(/'/g, '"'));
  assert.deepEqual(hostKeys, UI_STORAGE_KEYS);
});

test('a stored DWD choice is checked again until DWD answers or another source is chosen', async () => {
  const fs = require('node:fs');
  const bridge = fs.readFileSync(require.resolve('./tracker-efb-profile-bridge.js'), 'utf8');
  const code = bridge.match(/var dwdRestoreDelays[\s\S]*?restoreStoredDwd\(0\);/)[0];
  async function run(answers, { stored = 'dwd', onCheck = () => {} } = {}) {
    const timers = [];
    const store = { ga_weather_source: stored };
    const window = {};
    let checks = 0;
    window.gaCheckDwdWeather = () => {
      const ok = answers[checks++] === true;
      if (ok) window.GA_DWD_WEATHER_URL = '/dwd';
      onCheck(checks, store);
      return Promise.resolve(ok);
    };
    new Function('window', 'localStorage', 'setTimeout', code)(window, { getItem: key => store[key] ?? null }, (fn, ms) => timers.push([fn, ms]));
    const delays = [];
    while (timers.length && delays.length < 8) {
      const [fn, ms] = timers.shift();
      delays.push(ms); fn();
      await new Promise(resolve => setImmediate(resolve));
    }
    return { checks, delays };
  }
  assert.deepEqual(await run([false, false, true]), { checks: 3, delays: [1500, 5000, 15000] });
  // Offline: keeps asking, at most once a minute.
  assert.deepEqual((await run([])).delays, [1500, 5000, 15000, 30000, 60000, 60000, 60000, 60000]);
  assert.equal((await run([], { stored: 'metar' })).checks, 0);
  assert.equal((await run([], { onCheck: (n, store) => { if (n === 2) store.ga_weather_source = 'openmeteo'; } })).checks, 2);
});

test('a switched weather button is saved at once and survives the view being killed right after', async () => {
  const host = require('node:fs').readFileSync(require.resolve('./tracker-efb-kartentisch-host.js'), 'utf8');
  const code = host.slice(host.indexOf('  function queueUiPreference('), host.indexOf('  function retryDisplaySettings()'));
  const flush = host.slice(host.indexOf('  function flushUiPreferences()'), host.indexOf('  function queueUiPreference('));
  let config = {};
  const control = createDisplaySettingsControl({ readConfig: () => structuredClone(config), writeConfig: next => { config = next; return true; } });
  const store = {}, clicks = [];
  const window = { GADisplayClock: { settings: () => ({ source: 'device', zone: 'utc' }) }, isMapHintEnabled: () => true,
    setInterval: () => 1, setTimeout: fn => { fn(); return 1; } };
  const request = async command => { const result = control.update(command); if (!result.ok) throw Error(result.error); return result.display; };
  new Function('window', 'localStorage', 'document', 'displaySettingsRequest', `
    var pollingClosed=false,uiPending={},uiSaving=false,uiLoading=false,uiPreferenceKeys=['telemetry'],hostSurface='toolbar',displayMode='2d';
    var preferences={profileVisible:true,toolbarCollapsed:false};
    function applyUiPreferences(){} function retryUiPreferences(){}
    ${flush}${code} loadUiPreferences();`)(window, { getItem: key => store[key] ?? null },
    { addEventListener: (name, fn) => { if (name === 'click') clicks.push(fn); } }, request);
  const settle = () => new Promise(resolve => setImmediate(resolve));
  await settle();
  store.ga_weather_source = 'dwd'; store.ga_weather_render_mode = 'kontur';
  clicks.forEach(fn => fn()); await settle(); // the 2 s check never runs
  assert.deepEqual(control.snapshot().ui.storage, { ga_weather_source: 'dwd', ga_weather_render_mode: 'kontur' });
});

test('a view that connects late does not write its old values over a newer choice of another view', async () => {
  const host = require('node:fs').readFileSync(require.resolve('./tracker-efb-kartentisch-host.js'), 'utf8');
  const code = host.slice(host.indexOf('  function queueUiPreference('), host.indexOf('  function retryDisplaySettings()'));
  const flush = host.slice(host.indexOf('  function flushUiPreferences()'), host.indexOf('  function queueUiPreference('));
  let config = {}, offline = true, retry = null;
  const control = createDisplaySettingsControl({ readConfig: () => structuredClone(config), writeConfig: next => { config = next; return true; } });
  control.update({ ui: { storage: { ga_weather_render_mode: 'classic', ga_show_isobars: 'true' } } });
  const store = { ga_weather_render_mode: 'classic', ga_show_isobars: 'true' };
  const window = { GADisplayClock: { settings: () => ({ source: 'device', zone: 'utc' }) }, isMapHintEnabled: () => true,
    setInterval: () => 1, setTimeout: fn => { retry = fn; return 1; } };
  const request = async command => { if (offline) throw Error('offline'); const result = control.update(command); if (!result.ok) throw Error(result.error); return result.display; };
  new Function('window', 'localStorage', 'document', 'displaySettingsRequest', `
    var pollingClosed=false,uiPending={},uiSaving=false,uiLoading=false,uiPreferenceKeys=['telemetry'],hostSurface='toolbar',displayMode='2d';
    var preferences={profileVisible:true,toolbarCollapsed:false};
    function applyUiPreferences(){} function retryUiPreferences(){}
    ${flush}${code} loadUiPreferences();`)(window, { getItem: key => store[key] ?? null }, { addEventListener: () => {} }, request);
  const settle = () => new Promise(resolve => setImmediate(resolve));
  await settle();
  control.update({ ui: { storage: { ga_weather_render_mode: 'kontur' } } }); // the other view
  store.ga_show_isobars = 'false'; // this view, while the tracker did not answer
  offline = false; retry(); await settle(); await settle();
  assert.deepEqual(control.snapshot().ui.storage, { ga_weather_render_mode: 'kontur', ga_show_isobars: 'false' });
});
