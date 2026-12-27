const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { TrackerConfigStore, normalizeUpdatePolicy } = require('../lib/config-store');
const { DEFAULTS } = require('../lib/radio-hold');

const secureStorage = {
  isEncryptionAvailable: () => true,
  encryptString: (value) => Buffer.from(`protected:${value}`, 'utf8'),
  decryptString: (value) => String(value).replace(/^protected:/, '')
};

function createStore() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vfr-tracker-desktop-'));
  return new TrackerConfigStore({
    documentsDirectory: path.join(root, 'Documents'),
    applicationDataDirectory: path.join(root, 'LocalAppData', 'VFR Multitool', 'Desktop'),
    secureStorage
  });
}

test('update policy defaults to ask and accepts automatic', () => {
  assert.equal(normalizeUpdatePolicy(''), 'ask');
  assert.equal(normalizeUpdatePolicy('invalid'), 'ask');
  assert.equal(normalizeUpdatePolicy('automatic'), 'automatic');
});

test('credentials are encrypted in app data while personal tracker config is preserved', () => {
  const store = createStore();
  store.write({ homebaseFallback: { schemaVersion: 1 }, consoleMode: 'status', pin: '9999' });
  store.saveCredentials('Foxtrot-Mike-764', '123456');
  store.setRuntimeChannel('alpha');
  store.setModuleUpdatePolicy('desktop', 'automatic');
  store.setUpdatePolicy('automatic');
  store.setModuleUpdatePolicy('homebase', 'automatic');
  store.setModuleUpdatePolicy('efb', 'automatic');
  store.setModuleUpdatePolicy('bridge', 'automatic');
  store.setStartupPreferences({
    autoStartTracker: false,
    startMinimized: true,
    autoStartBridge: true,
    stopBridgeWithTracker: false
  });

  const trackerConfig = store.read();
  const desktopConfig = store.readDesktop();
  assert.equal(trackerConfig.syncId, 'Foxtrot-Mike-764');
  assert.equal(trackerConfig.pin, undefined);
  assert.equal(trackerConfig.consoleMode, 'status');
  assert.deepEqual(trackerConfig.homebaseFallback, { schemaVersion: 1 });
  assert.equal(desktopConfig.encryptedPin, Buffer.from('protected:123456').toString('base64'));
  assert.deepEqual(store.credentials(), { pilotId: 'Foxtrot-Mike-764', pin: '123456' });
  assert.deepEqual(store.publicSettings(), {
    pilotId: 'Foxtrot-Mike-764',
    hasPin: true,
    audioOutputDeviceId: '',
    radioHold: DEFAULTS,
    paxTalk: { enabled: false, bindings: [], micDeviceId: '', micLevelMode: 'auto', micGainDb: 0, sttModel: '', saveRecordings: false },
    mediaDuck: { enabled: true, factor: 0.2 },
    voiceProvider: 'gemini',
    geminiPlan: 'free',
    hasVoiceApiKey: false,
    retiredVoiceKey: false,
    runtimeChannel: 'alpha',
    desktopUpdatePolicy: 'automatic',
    updatePolicy: 'automatic',
    homebaseUpdatePolicy: 'automatic',
    efbUpdatePolicy: 'automatic',
    bridgeUpdatePolicy: 'automatic',
    autoStartTracker: false,
    startMinimized: true,
    autoStartBridge: true,
    stopBridgeWithTracker: false,
    uiLanguage: 'de',
    windowView: 'full',
    onboarding: ''
  });
});

test('legacy plaintext credentials are removed only after successful verification', async () => {
  const store = createStore();
  store.write({
    syncId: 'legacy-id',
    pin: '654321',
    trackerDesktop: { updatePolicy: 'automatic', autoStartTracker: true, startMinimized: true },
    homebaseFallback: { keep: true }
  });

  const failed = await store.migrateLegacyCredentials(async () => ({ ok: false, message: 'offline' }));
  assert.equal(failed.verificationFailed, true);
  assert.equal(store.read().pin, '654321');

  const migrated = await store.migrateLegacyCredentials(async (pilotId, pin) => {
    assert.equal(pilotId, 'legacy-id');
    assert.equal(pin, '654321');
    return { ok: true, pilotId: 'Legacy-ID' };
  });
  assert.equal(migrated.migrated, true);
  assert.equal(store.read().pin, undefined);
  assert.deepEqual(store.read().homebaseFallback, { keep: true });
  assert.deepEqual(store.credentials(), { pilotId: 'Legacy-ID', pin: '654321' });
  assert.equal(store.publicSettings().startMinimized, true);
});

test('a Gemini plan stored by 1.7.7/1.7.8 is switched to the free default once', () => {
  const store = createStore();
  store.saveVoiceCredentials('gemini', 'AIza-test-key');
  const desktop = store.readDesktop();
  store.writeDesktop({ ...desktop, voice: { ...desktop.voice, geminiPlan: 'paid' } });
  assert.equal(store.publicSettings().geminiPlan, 'free');
  assert.equal(store.voiceCredentials().geminiPlan, 'free');
  store.setGeminiPlan('paid');
  assert.equal(store.publicSettings().geminiPlan, 'paid');
  assert.equal(store.setGeminiPlan('paid_lite'), 'free', 'the old middle choice falls back to Standard');
  assert.equal(store.publicSettings().geminiPlan, 'free');
});

test('startup preferences default to automatic tracker start and visible window', () => {
  const store = createStore();
  assert.deepEqual(store.publicSettings(), {
    pilotId: '',
    hasPin: false,
    audioOutputDeviceId: '',
    radioHold: DEFAULTS,
    paxTalk: { enabled: false, bindings: [], micDeviceId: '', micLevelMode: 'auto', micGainDb: 0, sttModel: '', saveRecordings: false },
    mediaDuck: { enabled: true, factor: 0.2 },
    voiceProvider: 'gemini',
    geminiPlan: 'free',
    hasVoiceApiKey: false,
    retiredVoiceKey: false,
    runtimeChannel: 'stable',
    desktopUpdatePolicy: 'ask',
    updatePolicy: 'ask',
    homebaseUpdatePolicy: 'ask',
    efbUpdatePolicy: 'ask',
    bridgeUpdatePolicy: 'ask',
    autoStartTracker: true,
    startMinimized: false,
    autoStartBridge: false,
    stopBridgeWithTracker: true,
    uiLanguage: 'de',
    windowView: 'full',
    onboarding: ''
  });
});

test('UI language is de or en, survives other preference changes and defaults to German', () => {
  const store = createStore();
  assert.equal(store.publicSettings().uiLanguage, 'de');
  store.setUiLanguage('en');
  assert.equal(store.publicSettings().uiLanguage, 'en');
  store.setStartupPreferences({ autoStartTracker: false });
  assert.equal(store.publicSettings().uiLanguage, 'en');
  store.setUiLanguage('fr');
  assert.equal(store.publicSettings().uiLanguage, 'de');
});

test('module update policies reject unknown modules', () => {
  const store = createStore();
  assert.throws(() => store.setModuleUpdatePolicy('unknown', 'automatic'), /Unbekanntes Update-Modul/);
});

test('PIN validation and unavailable OS encryption are rejected', () => {
  const store = createStore();
  assert.throws(() => store.saveCredentials('Pilot', '123'), /4 bis 8 Ziffern/);
  assert.throws(() => store.saveCredentials('Pilot', '123456789'), /4 bis 8 Ziffern/);
  assert.throws(() => store.saveCredentials('Pilot', '12ab56'), /4 bis 8 Ziffern/);
  const unavailable = new TrackerConfigStore({
    documentsDirectory: path.join(os.tmpdir(), 'documents'),
    applicationDataDirectory: path.join(os.tmpdir(), 'appdata'),
    secureStorage: { isEncryptionAvailable: () => false }
  });
  assert.throws(() => unavailable.saveCredentials('Pilot', '1234'), /Windows-Schutz/);
});

test('an OpenAI key saved by an earlier version stays stored, counts as no key and never reaches the tracker', () => {
  const store = createStore();
  store.saveVoiceCredentials('gemini', 'sk-old-openai');
  const old = store.readDesktop();
  store.writeDesktop({ ...old, voice: { ...old.voice, provider: 'openai' } });
  const before = store.readDesktop().voice.encryptedApiKey;
  assert.equal(store.voiceCredentials(), null);
  assert.deepEqual([store.publicSettings().voiceProvider, store.publicSettings().hasVoiceApiKey, store.publicSettings().retiredVoiceKey], ['gemini', false, true]);
  store.setGeminiPlan('paid');
  assert.equal(store.voiceCredentials(), null, 'changing the plan does not revive it');
  assert.equal(store.readDesktop().voice.encryptedApiKey, before, 'never deleted silently');
  assert.throws(() => store.saveVoiceCredentials('openai', 'sk-new'), /Gemini/);
  store.saveVoiceCredentials('gemini', 'gemini-key');
  assert.equal(store.voiceCredentials().apiKey, 'gemini-key');
  assert.equal(store.publicSettings().retiredVoiceKey, false);
});

test('voice API key is OS-encrypted, never exposed through public settings, and can be removed', () => {
  const store = createStore();
  store.saveVoiceCredentials('gemini', 'sk-secret-voice-value');

  const desktopConfig = store.readDesktop();
  const serialized = JSON.stringify(desktopConfig);
  assert.equal(desktopConfig.voice.provider, 'gemini');
  assert.equal(desktopConfig.voice.encryptedApiKey, Buffer.from('protected:sk-secret-voice-value').toString('base64'));
  assert.equal(serialized.includes('sk-secret-voice-value'), false);
  assert.deepEqual(store.voiceCredentials(), { provider: 'gemini', apiKey: 'sk-secret-voice-value', geminiPlan: 'free' });
  assert.equal(store.setGeminiPlan('paid'), 'paid');
  assert.equal(store.publicSettings().geminiPlan, 'paid', 'a choice made from 1.7.9 on is kept');
  assert.equal(store.voiceCredentials().geminiPlan, 'paid');
  assert.equal(store.setGeminiPlan('free'), 'free');
  assert.equal(store.publicSettings().geminiPlan, 'free');
  assert.equal(store.voiceCredentials().geminiPlan, 'free', 'the plan travels with the key to the tracker');
  assert.equal(store.setGeminiPlan('bogus'), 'free');
  assert.equal(store.readDesktop().voice.encryptedApiKey, Buffer.from('protected:sk-secret-voice-value').toString('base64'), 'changing the plan keeps the key');
  assert.equal(store.publicSettings().voiceProvider, 'gemini');
  assert.equal(store.publicSettings().hasVoiceApiKey, true);
  assert.equal(Object.hasOwn(store.publicSettings(), 'apiKey'), false);
  assert.equal(Object.hasOwn(store.publicSettings(), 'encryptedApiKey'), false);

  store.clearVoiceCredentials();
  assert.equal(store.voiceCredentials(), null);
  assert.equal(store.publicSettings().hasVoiceApiKey, false);
  assert.equal(store.readDesktop().voice.encryptedApiKey, undefined);
});

test('voice API key requires OS encryption and a bounded non-empty value', () => {
  const store = createStore();
  assert.throws(() => store.saveVoiceCredentials('gemini', ''), /API-Key fehlt/);
  assert.throws(() => store.saveVoiceCredentials('gemini', 'x'.repeat(1025)), /API-Key fehlt oder ist zu lang/);
  const unavailable = new TrackerConfigStore({
    documentsDirectory: path.join(os.tmpdir(), 'voice-documents'),
    applicationDataDirectory: path.join(os.tmpdir(), 'voice-appdata'),
    secureStorage: { isEncryptionAvailable: () => false }
  });
  assert.throws(() => unavailable.saveVoiceCredentials('gemini', 'secret'), /Windows-Schutz/);
});

test('physical audio output is stored locally without changing pilot or voice credentials', () => {
  const store = createStore();
  store.saveCredentials('Audio-Pilot', '1234');
  const before = store.readDesktop();
  store.setAudioOutputDeviceId('headset-123');
  assert.equal(store.publicSettings().audioOutputDeviceId, 'headset-123');
  assert.equal(store.readDesktop().encryptedPin, before.encryptedPin);
  store.setAudioOutputDeviceId('');
  assert.equal(store.publicSettings().audioOutputDeviceId, '');
});

test('radio hold settings merge, persist and keep credentials untouched', () => {
  const store = createStore();
  store.saveCredentials('Radio-Pilot', '1234');
  const before = store.readDesktop();
  store.setRadioHold({ enabled: true, bindings: [{ type: 'key', vk: 0x70 }] });
  const saved = store.setRadioHold({ resumeSeconds: 60, musicMode: 'pause', voiceMode: 'nonsense' });
  assert.equal(saved.enabled, true);
  assert.equal(saved.bindings[0].vk, 0x70);
  assert.equal(saved.resumeSeconds, 60);
  assert.equal(saved.musicMode, 'pause');
  assert.equal(saved.voiceMode, 'pause');
  assert.deepEqual(store.publicSettings().radioHold, saved);
  assert.equal(store.readDesktop().encryptedPin, before.encryptedPin);
});


test('a stored mission debug opt-out no longer exists in the settings', () => {
  const store = createStore();
  store.writeDesktop({ preferences: { runtimeChannel: 'stable', aptMissionExecutionEnabled: false, missionExecutionDebugDisabled: true } });
  assert.equal('aptMissionExecutionEnabled' in store.publicSettings(), false);
  assert.equal(typeof store.setAptMissionExecutionEnabled, 'undefined');
});
