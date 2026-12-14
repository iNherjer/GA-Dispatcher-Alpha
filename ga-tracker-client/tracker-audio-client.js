(function (root) {
  'use strict';
  if (!root.document || !root.GATrackerAudioPlayer || !root.gaCockpitSessionClient) return;
  var cockpit = root.gaCockpitSessionClient, local = cockpit.role !== 'web';
  // UI language (i18n-core.js). Without GAI18n, or in German, the text stays as before.
  function _aT(text) { return root.GAI18n ? root.GAI18n.phrase(text) : text; }
  var relabelMenu = function () {};
  var deviceId;
  try {
    deviceId = root.localStorage.getItem('ga_audio_device_id_v1');
    if (!deviceId) {
      deviceId = 'app-' + (root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
      root.localStorage.setItem('ga_audio_device_id_v1', deviceId);
    }
  } catch (_) { deviceId = cockpit.clientId; }
  var retiredWarningSessions = [], styleMigration = false;
  var state = null, enabled = false, menu = null, saving = Promise.resolve(), closed = false, lastError = '', volumeTimer = null, tickTimer = null, lifecycleEpoch = 0;
  var pendingSettings = {}, changeSequence = 0;
  function visibleSetting(name) {
    var value = pendingSettings[name] ? pendingSettings[name].value : state.settings[name];
    return name === 'enabled' || name === 'paxEnabled' ? value !== false : value;
  }
  var base = cockpit.baseUrl, captionEffect = '';
  function caption(job) {
    if (job && (job.clips || ['airspace', 'airspaceVertical', 'terrain', 'waypoint', 'traffic'].indexOf(job.kind) >= 0)) return;
    if (!job || captionEffect === job.effectId) return;
    captionEffect = job.effectId;
    root.dispatchEvent(new root.CustomEvent('ga:tracker-voice-playback', { detail: job }));
  }
  async function request(payload) {
    payload = Object.assign({}, payload, { deviceId: deviceId, clientId: cockpit.clientId });
    if (!local) return root.gaTrackerAudioRelayRequest(payload);
    var result = await root.GATrackerCockpitSessionClient.requestJson(root.fetch.bind(root), base + '/audio/playback',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }, 2500);
    if (!result.response.ok) throw new Error(result.body.error || 'Tracker nicht erreichbar.');
    return result.body;
  }
  async function fetchClip(job, stage, signal, pack) {
    function checkCancelled() { if (signal && signal.aborted) throw new Error('audio_download_cancelled'); }
    checkCancelled();
    if (job.clips && /^warning:/.test(stage)) {
      var key = job.clips[Number(stage.split(':')[1])], core = root.GANavigationWarningAudio;
      if (key === 'taws-whoop') return core.whoopWav();
      async function asset(clip) {
        var assetPath = core.assetPath(clip, pack), address = local ? base + '/audio/assets/' + encodeURIComponent(assetPath)
          : 'https://inherjer.github.io/GA-Dispatcher-Alpha/' + assetPath;
        var result = await root.fetch(address, { cache: 'force-cache', signal: signal });
        if (!result.ok) throw new Error('Warnclip konnte nicht geladen werden.');
        return result.arrayBuffer();
      }
      try { return await asset(key); }
      catch (error) { if (key === 'aw-zwo') return asset('aw-d2'); throw error; }
    }
    var sequenceMatch = /^(before|after):([0-7])$/.exec(stage || '');
    var sequenceCue = sequenceMatch && job.cueSequence && job.cueSequence[sequenceMatch[1]] && job.cueSequence[sequenceMatch[1]][Number(sequenceMatch[2])];
    var url = base + '/voice/jobs/' + encodeURIComponent(job.effectId) + '/' + stage;
    var asset = String((sequenceCue || job.cue || {}).assetName || '');
    if (!local && (stage === 'cue' || sequenceMatch) && /^[a-zA-Z0-9_-]+\.mp3$/.test(asset)) {
      url = 'https://inherjer.github.io/GA-Dispatcher-Alpha/audio-cues/' + asset;
    } else if (!local) {
      var part = await request({ action: stage, effectId: job.effectId, offset: 0 });
      if (!Number.isSafeInteger(part.total) || part.total < 1 || part.total > 8 * 1024 * 1024) throw new Error('Ungültige Audiodaten.');
      var bytes = new Uint8Array(part.total);
      function copy(chunk, expectedOffset) {
        checkCancelled();
        if (chunk.offset !== expectedOffset || chunk.total !== bytes.length) throw new Error('Unvollständige Audiodaten.');
        var decoded = root.atob(chunk.data);
        if (decoded.length !== Math.min(24 * 1024, bytes.length - expectedOffset)) throw new Error('Ungültige Audiodaten.');
        for (var i = 0; i < decoded.length; i++) bytes[expectedOffset + i] = decoded.charCodeAt(i);
      }
      copy(part, 0);
      // Bound concurrency: avoid one complete relay round trip for every 24 KiB.
      for (var offset = 24 * 1024; offset < bytes.length; offset += 4 * 24 * 1024) {
        checkCancelled();
        var batch = [];
        for (var index = 0; index < 4 && offset + index * 24 * 1024 < bytes.length; index++) {
          (function (chunkOffset) {
            batch.push(request({ action: stage, effectId: job.effectId, offset: chunkOffset }).then(function (chunk) { copy(chunk, chunkOffset); }));
          })(offset + index * 24 * 1024);
        }
        await Promise.all(batch);
      }
      return bytes.buffer;
    }
    var response = await root.fetch(url, { cache: (stage === 'cue' || sequenceMatch) ? 'force-cache' : 'no-store', signal: signal });
    if (!response.ok) throw new Error('Audio konnte nicht geladen werden.');
    return response.arrayBuffer();
  }
  // Coherent native controls must retain their paint/input state between polls.
  // Compare against the current node, so external changes and replacement nodes
  // still receive the next authoritative value.
  function uiProperty(node, name, value) {
    if (!node) return;
    if (name === 'value') {
      value = String(value);
      if (root.document.activeElement === node) return;
    }
    if (node[name] !== value) node[name] = value;
  }
  function uiStyle(node, name, value) {
    if (node && node.style[name] !== value) node.style[name] = value;
  }
  function message(text) { uiProperty(root.document.getElementById('gaAudioOutputStatus'), 'textContent', text); }
  function createPlayer() { return root.GATrackerAudioPlayer.createPlayer({ deviceId: deviceId, clientId: cockpit.clientId,
    request: request, fetchClip: fetchClip, AudioContext: root.AudioContext || root.webkitAudioContext,
    onAudible: function(active,job,stage) {
      root.dispatchEvent(new root.CustomEvent('ga:media-audible',{detail:{active:active&&!!state&&state.settings.volume>0,effectId:job.effectId,stage:stage}}));
    },
    onError: function (error) { lastError = error; message(error); }, onPlayback: function (job) {
      if (job) lastError = '';
      if (job) caption(job);
    } }); }
  var player = createPlayer();
  function isActive() { return !!state && (local || !!(state.warnings && state.warnings.active) || (typeof root.gaTrackerExecutionHandlesMission === 'function' && root.gaTrackerExecutionHandlesMission())); }
  function apply(value) {
    if (value && value.schema !== 'ga.audio-control.v1') return;
    if (value && state && (value.revision < state.revision || value.updatedAt < state.updatedAt)) return;
    if (value && value.warnings && state && state.warnings && value.warnings.session !== state.warnings.session) {
      if (retiredWarningSessions.indexOf(value.warnings.session) >= 0) value = Object.assign({}, value, { warnings: state.warnings });
      else { retiredWarningSessions.push(state.warnings.session); retiredWarningSessions = retiredWarningSessions.slice(-8); }
    }
    if (value && value.warnings && state && state.warnings
        && value.warnings.session === state.warnings.session && value.warnings.revision < state.warnings.revision) {
      value = Object.assign({}, value, { warnings: state.warnings });
    }
    if (value && value.warnings && value.warnings.active && !(state && state.warnings && state.warnings.active)
        && typeof root.awmStopLocalWarnings === 'function') root.awmStopLocalWarnings();
    if (value && value.companion && state && state.companion && value.companion.instance === state.companion.instance
        && value.companion.version < state.companion.version) value = Object.assign({},value,{companion:state.companion});
    if (!value || !value.companion || !state || !state.companion || value.companion.instance !== state.companion.instance
        || value.companion.version !== state.companion.version) companionError = '';
    state = value;
    if (state && Object.prototype.hasOwnProperty.call(state.settings, 'audioStyle') && !state.settings.audioStyle && !local && !styleMigration) {
      styleMigration = true;
      var savedStyle = 'intercom_noise';
      try { savedStyle = root.localStorage.getItem('awm_pax_audio_style') || savedStyle; } catch (_) {}
      if (['clear', 'intercom', 'intercom_noise'].indexOf(savedStyle) < 0) savedStyle = 'intercom_noise';
      var migrated = { audioStyle: savedStyle };
      if (state.revision === 0) {
        [['awm_warn_terrain','terrain'],['awm_warn_airspace','airspace'],['awm_warn_airspace_vertical','airspaceVertical'],['awm_warn_traffic','traffic'],['awm_read_freq','readFreq'],['awm_warn_wp','waypoint'],['awm_pax_voice','paxEnabled'],['awm_audio_effects','effectsEnabled']].forEach(function(entry) {
          try { var value = root.localStorage.getItem(entry[0]); if (value !== null && (entry[1] !== 'paxEnabled' || value === '0' || value === '1')) migrated[entry[1]] = value === '1'; } catch (_) {}
        });
      }
      change({ settings: migrated }, { migrationRevision: state.revision }).then(function() {
        if (!state || !state.settings.audioStyle) styleMigration = false;
      });
    }
    enabled = isActive();
    var verticalAvailable = state && state.warnings && state.warnings.verticalActive;
    // Web-authoritative missions retain their original audio paths. Only the
    // new tracker-owned vertical category may play through this extra path.
    var verticalOnly = verticalAvailable ? Object.assign({}, state, { settings: Object.assign({}, state.settings,
      { paxEnabled: false, effectsEnabled: false, terrain: false, airspace: false, waypoint: false }) }) : null;
    player.update(enabled ? state : verticalOnly);

    if (enabled && state.playback) caption(state.playback.nowPlaying);
    displayWarnings(value && value.warnings);
    render();
  }
  function change(patch, options) {
    lastError = '';
    var sequence = ++changeSequence;
    Object.keys(patch.settings || {}).forEach(function(name) { pendingSettings[name] = {value:patch.settings[name], sequence:sequence}; });
    render();
    saving = saving.catch(function () {}).then(async function () {
      if (!state || (options && options.migrationRevision !== state.revision)) return;
      var epoch = lifecycleEpoch;
      var result = await request(Object.assign({}, patch, { action: 'settings_update', expectedRevision: state.revision }));
      if (!closed && epoch === lifecycleEpoch && !result.ok && result.error === 'audio_revision_conflict' && result.audio) {
        apply(Object.assign({}, result.audio, { playback: state && state.playback, warnings: state && state.warnings, companion: state && state.companion }));
        if (options && Object.prototype.hasOwnProperty.call(options, 'migrationRevision')) result.ok = true;
        else result = await request(Object.assign({}, patch, { action: 'settings_update', expectedRevision: state.revision }));
      }
      if (closed || epoch !== lifecycleEpoch) return;
      if (result.audio) apply(Object.assign({}, result.audio, { playback: state && state.playback, warnings: state && state.warnings, companion: state && state.companion }));
      if (!result.ok) throw new Error(result.error === 'audio_revision_conflict' ? _aT('Audioeinstellung wurde auf einem anderen Gerät geändert. Bitte erneut wählen.') : _aT('Audioeinstellung konnte nicht gespeichert werden.'));
    }).catch(function (error) { lastError = error.message; }).then(function() {
      Object.keys(patch.settings || {}).forEach(function(name) { if (pendingSettings[name] && pendingSettings[name].sequence === sequence) delete pendingSettings[name]; });
      render();
    });
    return saving;
  }
  if (root.GAI18n && typeof root.GAI18n.onChange === 'function') root.GAI18n.onChange(function () { relabelMenu(); render(); });
  // Only tracker-confirmed state changes the buttons. A delayed response must
  // never turn a tap on one passenger into a command for the next one.
  var companionPanel, companionTitle, companionStatus, companionButtons = {};
  var companionPending = null, companionError = '';
  function installCompanionPanel() {
    companionPanel = root.document.createElement('div');
    companionPanel.id = 'gaCompanionPanel';
    companionPanel.style.cssText = 'display:none;margin-top:8px;padding-top:6px;border-top:1px solid #556575;overflow-wrap:anywhere';
    companionTitle = root.document.createElement('strong');
    companionPanel.appendChild(companionTitle);
    companionStatus = root.document.createElement('div');
    companionStatus.id = 'gaCompanionStatus';
    companionStatus.setAttribute('role','status');
    companionStatus.style.cssText = 'font-size:12px;line-height:1.4;margin:3px 0 6px';
    companionPanel.appendChild(companionStatus);
    var row = root.document.createElement('div');
    row.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px';
    ['on','quiet','off'].forEach(function(mode) {
      var button = root.document.createElement('button');
      button.type = 'button';
      button.id = 'gaCompanion-' + mode;
      button.style.cssText = 'flex:1 1 auto;min-height:44px;min-width:44px;padding:4px 7px;border:1px solid #678;border-radius:5px;color:#fff;cursor:pointer;font:inherit';
      button.onclick = function() { setCompanion(mode); };
      row.appendChild(button);
      companionButtons[mode] = button;
    });
    companionPanel.appendChild(row);
    menu.appendChild(companionPanel);
  }
  async function setCompanion(mode) {
    var before = state && state.companion;
    if (!before || companionPending || before.reason === 'disabled' || before.reason === 'mission' || before.mode === mode) return;
    var epoch = lifecycleEpoch;
    companionPending = before;
    companionError = '';
    renderCompanion();
    try {
      var result = await request({ action:'companion_control', instance:before.instance, version:before.version, mode:mode });
      var current = state && state.companion;
      if (closed || epoch !== lifecycleEpoch || !current || current.instance !== before.instance || current.version !== before.version) return;
      if (!result || !result.companion || result.companion.instance !== before.instance) throw Error();
      state = Object.assign({}, state, { companion:result.companion });
      if (!result.ok) companionError = 'Auswahl geändert. Bitte erneut wählen.';
    } catch (_) {
      if (epoch === lifecycleEpoch && state && state.companion && state.companion.instance === before.instance
          && state.companion.version === before.version) companionError = 'Keine Bestätigung vom Tracker.';
    } finally {
      if (companionPending === before) companionPending = null;
      renderCompanion();
    }
  }
  function renderCompanion() {
    var info = state && state.companion;
    if (!companionPanel && info && info.reason !== 'disabled' && menu) installCompanionPanel();
    if (!companionPanel) return;
    var show = info && info.reason !== 'disabled' && !closed && (local || (root.liveTrackerConnected
      && (root.liveTrackerCapabilities || []).indexOf('companion.v1') >= 0));
    uiStyle(companionPanel,'display',show ? 'block' : 'none');
    if (!show) { uiProperty(companionTitle,'textContent',''); return; }
    var mission = info.reason === 'mission';
    var text = mission ? 'Während der Mission pausiert' :
      info.mode === 'off' ? 'Aus bis zum Einschalten' :
      info.mode === 'quiet' ? 'Ruhe für 10 Minuten' :
      info.reason === 'audio_disabled' ? 'Audio oder PAX-Stimmen deaktiviert' :
      info.reason === 'paused' ? 'Simulator pausiert' :
      info.reason === 'ready' ? 'Über die Sprechtaste erreichbar' : 'Wartet auf Freiflug';
    uiProperty(companionTitle,'textContent',_aT('Freiflugbegleitung') + (info.name ? ' · ' + info.name : ''));
    uiProperty(companionStatus,'textContent',_aT(companionError || text));
    var labels = {on:'Ein',quiet:'10 Min. Ruhe',off:'Aus'};
    Object.keys(companionButtons).forEach(function(mode) {
      var button = companionButtons[mode], selected = mode === info.mode;
      uiProperty(button,'textContent',(selected ? '✓ ' : '') + _aT(labels[mode]));
      uiProperty(button,'disabled',mission || !!companionPending);
      if (button.getAttribute('aria-pressed') !== String(selected)) button.setAttribute('aria-pressed',String(selected));
      uiStyle(button,'backgroundColor',selected ? 'rgb(25, 102, 91)' : 'rgb(26, 42, 58)');
      uiStyle(button,'opacity',mission || companionPending ? '0.55' : '1');
    });
  }
  function installMenu() {
    var host = root.document.getElementById('mapVoiceMenu');
    if (!host || menu) return;
    menu = root.document.createElement('div'); menu.id = 'gaTrackerAudioOutput';
    menu.style.cssText = 'box-sizing:border-box;min-width:0;max-width:100%;overflow-wrap:anywhere;padding:6px 2px 10px;margin-bottom:8px;border-bottom:1px solid #444;';
    var label = root.document.createElement('label'); var labelText = root.document.createTextNode('Audioausgabe '); label.appendChild(labelText);
    var select = root.document.createElement('select'); select.id = 'gaAudioOutputSelect'; select.style.cssText = 'box-sizing:border-box;min-width:0;max-width:100%;width:100%;padding:6px;background:#1a2a3a;color:#d0e8ff;border:1px solid #456;border-radius:5px';
    [['pc','PC'],['this','Diese App'],['other','Andere App']].forEach(function (entry) { var option = root.document.createElement('option'); option.value = entry[0]; option.textContent = entry[1]; option.disabled = entry[0] === 'other'; select.appendChild(option); });
    select.onchange = function () {
      if (select.value === 'this') player.unlock();
      change({ target: select.value === 'pc' ? { mode: 'pc' } : { mode: 'app', deviceId: deviceId, name: local ? 'EFB' : 'App (' + (root.navigator.platform || 'Browser') + ')' } });
    };
    label.appendChild(select); menu.appendChild(label);
    if (local) {
      // A direct touch action also works in Coherent without opening a native select.
      var pcButton = root.document.createElement('button'); pcButton.type = 'button';
      pcButton.id = 'gaAudioTakeOnPc'; pcButton.textContent = _aT('Audio auf PC ausgeben');
      pcButton.style.cssText = select.style.cssText + ';margin-top:6px;cursor:pointer';
      pcButton.onclick = function () { change({ target: { mode: 'pc' } }); };
      menu.appendChild(pcButton);
    }

    var status = root.document.createElement('div'); status.id = 'gaAudioOutputStatus'; status.style.cssText = 'font-size:11px;margin-top:5px;color:#a6b7c8'; status.setAttribute('role','status'); menu.appendChild(status);
    var muteLabel = root.document.createElement('label'); muteLabel.style.cssText = 'display:block;margin-top:6px';
    var mute = root.document.createElement('input'); mute.type = 'checkbox'; mute.id = 'gaAudioMasterEnabled';
    mute.onchange = function () { change({ settings: { enabled: mute.checked } }); };
    var muteText = root.document.createTextNode(' Multitool-Audio aktivieren');
    muteLabel.appendChild(mute); muteLabel.appendChild(muteText); menu.appendChild(muteLabel);
    var help = root.document.createElement('div'); help.id = 'gaAudioMasterHelp';
    help.textContent = 'Aus = alle Multitool-Warnungen, Missions-/Story-Stimmen und Audioeffekte stumm. Gilt gemeinsam f\u00fcr alle verbundenen Ger\u00e4te; Ausgabe auf dem gew\u00e4hlten Ger\u00e4t.';
    muteLabel.title = help.textContent;
    muteLabel.setAttribute('aria-describedby', help.id);
    help.style.display = 'none'; menu.appendChild(help);
    var helpGerman = help.textContent;
    relabelMenu = function () {
      labelText.nodeValue = _aT('Audioausgabe ');
      muteText.nodeValue = _aT(' Multitool-Audio aktivieren');
      help.textContent = _aT(helpGerman); muteLabel.title = help.textContent;
      Array.prototype.forEach.call(select.options || [], function (option) {
        if (option.value === 'this') option.textContent = _aT('Diese App');
        if (option.value === 'other') option.textContent = _aT('Andere App');
      });
      var takeOnPc = root.document.getElementById('gaAudioTakeOnPc');
      if (takeOnPc) takeOnPc.textContent = _aT('Audio auf PC ausgeben');
      var packs = root.document.getElementById('gaWarningVoiceSelect');
      if (packs) packs.setAttribute('aria-label', _aT('Warnstimme'));
    };
    relabelMenu();
    host.insertBefore(menu, host.firstChild);
    // The EFB uses the shared markup without the App's inline voice-list builder.
    var voices = local && root.document.getElementById('awmVoiceList');
    if (voices) {
      var packs = root.document.createElement('select'); packs.id = 'gaWarningVoiceSelect';
      packs.style.cssText = select.style.cssText;
      packs.setAttribute('aria-label', _aT('Warnstimme'));
      function option(id, text) { var item = root.document.createElement('option'); item.value = id; item.textContent = text; packs.appendChild(item); }
      option('', 'Anna (DE)'); voices.replaceChildren(packs);
      packs.onchange = function() { change({ settings: { voicePack: packs.value } }); };
      root.fetch('/efb/v1/assets/warning-voices.json').then(function(response) { if (!response.ok) throw new Error('voice_catalog_unavailable'); return response.json(); })
        .then(function(catalog) { (catalog.packs || []).forEach(function(p) { if (/^[a-z0-9-]+$/.test(p.id)) option(p.id, p.label); }); render(); }).catch(function() {});
    }
  }
  var bindings = { awmSetVolume: ['volume', function (v) { return Number(v) / 100; }],
    paxVoiceSetAudioStyle: ['audioStyle', String], paxVoiceSetEnabled: ['paxEnabled', Boolean], paxVoiceSetAudioEffectsEnabled: ['effectsEnabled', Boolean] };
  Object.assign(bindings, { awmSetVoice: ['voicePack', String], awmSetReadFreq: ['readFreq', Boolean],
    awmSetTerrainWarn: ['terrain', Boolean], awmSetAirspaceWarn: ['airspace', Boolean], awmSetVerticalAirspaceWarn: ['airspaceVertical', Boolean], awmSetTrafficWarn: ['traffic', Boolean], awmSetWpAlert: ['waypoint', Boolean] });
  var seenWarnings = new Set(), warningGeometry = new Map();
  async function highlightWarning(warning) {
    var previous = warningGeometry.get(warning.id);
    if (previous === true || previous > Date.now() || typeof root.awmHighlightTrackerAirspace !== 'function') return;
    warningGeometry.set(warning.id, true);
    try {
      var data = '', total = null;
      do {
        var chunk = await request({ action: 'warning_geometry', effectId: warning.id, offset: data.length });
        if (chunk.offset !== data.length || !Number.isSafeInteger(chunk.total) || chunk.total < 1 || chunk.total > 4 * 1024 * 1024
            || (total !== null && total !== chunk.total) || typeof chunk.data !== 'string' || !chunk.data.length
            || chunk.data.length > 12000 || data.length + chunk.data.length > chunk.total) throw new Error('warning_geometry_invalid');
        total = chunk.total; data += chunk.data;
      } while (data.length < total);
      if (warning.expiresAt < Date.now() || (!root.gaTrackerWarningsActive()
          && !(warning.kind === 'airspaceVertical' && state && state.warnings && state.warnings.verticalActive))) return;
      if (root.awmHighlightTrackerAirspace(Object.assign({}, warning.airspace, { geometry: JSON.parse(data) })) === false) warningGeometry.delete(warning.id);
    } catch (_) { warningGeometry.set(warning.id, Date.now() + 5000); }
    while (warningGeometry.size > 32) warningGeometry.delete(warningGeometry.keys().next().value);
  }
  function displayWarnings(snapshot) {
    if (!snapshot || snapshot.schema !== 'ga.navigation-warnings.v1') return;
    // Map/profile blinking follows the tracker's alerting contacts, also with sound off.
    if (typeof root.awmTrackerTrafficAlerting === 'function') root.awmTrackerTrafficAlerting(snapshot.capabilities && snapshot.capabilities.traffic ? (snapshot.trafficAlerting || []) : null);
    if (typeof root.awmTrackerTrafficLevels === 'function') root.awmTrackerTrafficLevels(snapshot.capabilities && snapshot.capabilities.trafficLevels ? (snapshot.trafficLevels || {}) : null);
    if (!snapshot.active && !snapshot.verticalActive && !snapshot.trafficActive) return;
    (snapshot.events || []).forEach(function(warning) {
      // Vertical airspace and traffic warnings stay tracker-owned during web-authoritative missions.
      if (!snapshot.active && warning.kind !== 'airspaceVertical' && warning.kind !== 'traffic') return;
      if (warning.expiresAt < Date.now()) return;
      if (!seenWarnings.has(warning.id)) {
        if (typeof root.awmDisplayTrackerWarning !== 'function' || root.awmDisplayTrackerWarning(warning) === false) return;
        seenWarnings.add(warning.id);
        if (seenWarnings.size > 128) seenWarnings.delete(seenWarnings.values().next().value);
      }
      if (['airspace','airspaceVertical'].indexOf(warning.kind) >= 0 && warning.hasGeometry) highlightWarning(warning);
    });
  }
  root.gaTrackerWarningsActive = function() { return !root.simModeActive && !!(state && state.warnings && state.warnings.active && state.warnings.schema === 'ga.navigation-warnings.v1'); };
  var originals = {};
  Object.keys(bindings).forEach(function (name) {
    originals[name] = root[name];
    root[name] = function (value) {
      var verticalControl = name === 'awmSetVerticalAirspaceWarn' && state && state.warnings && state.warnings.capabilities && state.warnings.capabilities.verticalAirspace;
      var trafficControl = name === 'awmSetTrafficWarn' && state && state.warnings && state.warnings.capabilities && state.warnings.capabilities.traffic;
      if (!isActive() && !verticalControl && !trafficControl) return typeof originals[name] === 'function' ? originals[name].apply(this, arguments) : undefined;
      var settings = {}; settings[bindings[name][0]] = bindings[name][1](value);
      if (name === 'awmSetVolume') {
        // Keep the existing local warning gain in sync while warning triggers remain in the App.
        if (typeof originals[name] === 'function') originals[name](value);
        clearTimeout(volumeTimer); volumeTimer = setTimeout(function () { change({ settings: settings }); }, 200); return; }
      return change({ settings: settings });
    };
  });
  function renderCheckbox(id, checked) {
    var input = root.document.getElementById(id);
    uiProperty(input, 'checked', !!checked);
    if (!input || !local || !input.parentNode) return;
    var button = root.document.getElementById(id + 'Toggle');
    if (!button) {
      button = root.document.createElement('button'); button.id = id + 'Toggle'; button.type = 'button';
      button.className = 'ga-audio-checkbox'; button.setAttribute('role', 'checkbox');
      button.setAttribute('aria-label', input.parentNode.textContent.trim());
      if (input.parentNode.title) button.title = input.parentNode.title;
      if (input.parentNode.getAttribute('aria-describedby')) button.setAttribute('aria-describedby', input.parentNode.getAttribute('aria-describedby'));
      var mark = root.document.createElement('span'); mark.className = 'ga-audio-checkmark';
      mark.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8l3 3 7-7" fill="none" stroke="white" stroke-width="2.5"/></svg>'; button.appendChild(mark);
      input.parentNode.insertBefore(button, input); input.style.display = 'none';
      button.onclick = function(event) {
        event.preventDefault(); event.stopPropagation();
        input.checked = button.getAttribute('aria-checked') !== 'true';
        button.setAttribute('aria-checked', input.checked ? 'true' : 'false');
        renderCheckbox(id, input.checked);
        if (typeof input.onchange === 'function') input.onchange();
      };
    }
    uiProperty(button, 'disabled', !!input.disabled);
    var value = checked ? 'true' : 'false';
    if (button.getAttribute('aria-checked') !== value) button.setAttribute('aria-checked', value);
    var mark = button.querySelector('.ga-audio-checkmark');
    if (mark) mark.style.display = checked ? 'block' : 'none';
  }
  if (local) root.gaRefreshLocalAudioCheckboxes = function() {
    root.document.querySelectorAll('#mapVoiceMenu input[type="checkbox"]').forEach(function(input) { if (input.id) renderCheckbox(input.id, input.checked); });
  };
  function renderVolume(slider) {
    if (!local || !slider || !slider.parentNode) return;
    var track = root.document.getElementById('gaAudioVolumeTrack');
    if (!track) {
      var wrapper = root.document.createElement('span'); wrapper.className = 'ga-audio-volume';
      track = root.document.createElement('span'); track.id = 'gaAudioVolumeTrack'; track.className = 'ga-audio-volume-track';
      track.setAttribute('aria-hidden', 'true');
      var thumb = root.document.createElement('span'); thumb.id = 'gaAudioVolumeThumb'; thumb.className = 'ga-audio-volume-thumb'; track.appendChild(thumb);
      slider.parentNode.classList.add('ga-audio-volume-row');
      slider.parentNode.insertBefore(wrapper, slider); wrapper.appendChild(track); wrapper.appendChild(slider);
      slider.style.cssText = 'box-sizing:border-box;display:block;width:100%;min-width:0;height:28px;margin:0;padding:0;opacity:0;cursor:pointer;';
      slider.addEventListener('input', function() { renderVolume(slider); });
    }
    var thumb = root.document.getElementById('gaAudioVolumeThumb');
    var value = Math.max(0, Math.min(100, Number(slider.value) || 0));
    uiStyle(thumb, 'left', value + '%');
  }
  function render() {
    installMenu(); if (!menu) return;
    renderCompanion();
    uiStyle(menu, 'display', state ? 'block' : 'none');
    var old = root.document.getElementById('awmPlayOnThisDeviceCheck');
    if (old && old.parentNode) uiStyle(old.parentNode, 'display', enabled ? 'none' : 'flex');
    var oldStatus = root.document.getElementById('awmPlayOnThisDeviceStatus'); if (oldStatus) uiStyle(oldStatus, 'display', enabled ? 'none' : '');
    if (!state) return;
    uiProperty(root.document.getElementById('gaAudioOutputSelect'), 'value', state.target.mode === 'pc' ? 'pc' : state.target.deviceId === deviceId ? 'this' : 'other');
    renderCheckbox('gaAudioMasterEnabled', visibleSetting('enabled'));
    var statusText = lastError || _aT('Ausgabe: ') + state.target.name + (state.cloudState === 'pending' ? _aT(' · Cloud-Speicherung ausstehend') : '');
    if (!lastError && enabled && state.warnings && ['partial','stale'].indexOf(state.warnings.status) >= 0) statusText = _aT('Ausgabe: ') + state.target.name + ' · ' + (state.warnings.health || _aT('Warnungsdaten veraltet'));
    message(statusText);
    // Apply the existing voice flag to the App's runtime without replaying old text.
    try {
      if (typeof originals.paxVoiceSetEnabled === 'function') originals.paxVoiceSetEnabled(state.settings.paxEnabled !== false, { sync: true });
      else root.localStorage.setItem('awm_pax_voice', state.settings.paxEnabled !== false ? '1' : '0');
    } catch (_) {}
    var verticalToggle = root.document.getElementById('awmVerticalAirspaceWarnCheck');
    uiProperty(verticalToggle, 'disabled', !(state.warnings && state.warnings.capabilities && state.warnings.capabilities.verticalAirspace));
    uiProperty(verticalToggle, 'checked', state.settings.airspaceVertical !== false);
    uiProperty(verticalToggle, 'title', _aT('Benötigt einen Tracker mit vertikalen Luftraumwarnungen.'));
    var trafficToggle = root.document.getElementById('awmTrafficWarnCheck');
    uiProperty(trafficToggle, 'disabled', !(state.warnings && state.warnings.capabilities && state.warnings.capabilities.traffic));
    uiProperty(trafficToggle, 'checked', state.settings.traffic !== false);
    uiProperty(trafficToggle, 'title', _aT('Benötigt Tracker v617 oder neuer.'));
    if (!enabled) return;
    // Keep standalone state/diagnostics aligned with the authoritative toggles,
    // without starting another warning detector or changing the selected output.
    [['awmSetTerrainWarn','terrain','awm_warn_terrain'],['awmSetAirspaceWarn','airspace','awm_warn_airspace'],['awmSetVerticalAirspaceWarn','airspaceVertical','awm_warn_airspace_vertical'],['awmSetTrafficWarn','traffic','awm_warn_traffic'],['awmSetReadFreq','readFreq','awm_read_freq'],['awmSetWpAlert','waypoint','awm_warn_wp']].forEach(function(entry) {
      try { if (typeof originals[entry[0]] === 'function' && root.localStorage.getItem(entry[2]) !== (state.settings[entry[1]] ? '1' : '0')) originals[entry[0]](state.settings[entry[1]]); } catch (_) {}
    });
    var styleSelect = root.document.getElementById('awmPaxAudioStyleSelect');
    uiProperty(styleSelect, 'value', state.settings.audioStyle || 'intercom_noise');
    var packs = root.document.getElementById('gaWarningVoiceSelect'); uiProperty(packs, 'value', state.settings.voicePack || '');
    root.document.querySelectorAll('[id^="awmVoiceBtn_"]').forEach(function(btn) {
      var selected = btn.id === 'awmVoiceBtn_' + (state.settings.voicePack || 'anna');
      btn.style.border = '1px solid ' + (selected ? '#4da6ff' : '#444');
      btn.style.background = selected ? '#1a3a5c' : '#1e1e1e'; btn.style.color = selected ? '#4da6ff' : '#ccc';
    });
    [['awmPaxVoiceCheck','paxEnabled'],['awmAudioEffectsCheck','effectsEnabled'],['awmReadFreqCheck','readFreq'],['awmTerrainWarnCheck','terrain'],['awmAirspaceWarnCheck','airspace'],['awmVerticalAirspaceWarnCheck','airspaceVertical'],['awmTrafficWarnCheck','traffic'],['awmWpAlertCheck','waypoint']].forEach(function (entry) { renderCheckbox(entry[0], visibleSetting(entry[1])); });
    if (local) root.document.querySelectorAll('#mapVoiceMenu input[type="checkbox"]').forEach(function(input) { if (input.id) renderCheckbox(input.id, input.checked); });
    var slider = root.document.getElementById('awmVolumeSlider'), label = root.document.getElementById('awmVolumeLabel');
    uiProperty(slider, 'value', Math.round(state.settings.volume * 100));
    uiProperty(label, 'textContent', Math.round(state.settings.volume * 100) + '%');
    renderVolume(slider);
  }
  root.gaPaxVoiceEnabled = function() {
    if (state && isActive()) return !!visibleSetting('enabled') && !!visibleSetting('paxEnabled');
    try { return root.localStorage.getItem('awm_pax_voice') !== '0'; } catch (_) { return true; }
  };
  root.gaTrackerAudioClient = { active: isActive, deviceId: deviceId, apply: apply, change: change };
  root.addEventListener('gatrackercapabilitieschange', function(event) {
    var caps = event.detail && event.detail.capabilities;
    if (companionPanel) renderCompanion();
    if (state && state.warnings && caps && caps.length && caps.indexOf('navigation.warnings.v1') < 0) {
      apply(Object.assign({}, state, { warnings: null }));
    }
  });
  root.addEventListener('ga:tracker-audio-state', function (event) { apply(event.detail); });
  function unlockFromGesture() {
    // Unlock on the initiating touch, before an asynchronous mission handoff.
    if (!closed && state && state.target.deviceId === deviceId) {
      player.unlock().then(function () { if (isActive()) player.pump(); });
    }
  }
  root.addEventListener('pointerdown', unlockFromGesture, true);
  root.addEventListener('touchend', unlockFromGesture, true);
  root.addEventListener('click', unlockFromGesture, true);
  async function tick() {
    if (closed) return;
    var epoch = lifecycleEpoch;
    if (local) {
      try {
        var result = await root.GATrackerCockpitSessionClient.requestJson(root.fetch.bind(root), base + '/audio/settings', { cache: 'no-store' }, 2500);
        var value = result.response.ok ? result.body.audio : null;
        if (!closed && epoch === lifecycleEpoch) apply(value);
      } catch (_) { if (!closed && epoch === lifecycleEpoch) apply(null); }
    } else {
      enabled = isActive(); player.update(enabled ? state : null); render();
    }
    // Web ohne Tracker-Audiostand: nichts zu aktualisieren, seltener pruefen (Akku); der Stand
    // kommt per ga:tracker-audio-state und wird sofort angewendet.
    if (!closed && epoch === lifecycleEpoch) tickTimer = setTimeout(tick, local || state ? 1000 : 5000);
  }
  root.addEventListener('pagehide', function () {
    companionPending = null;
    closed = true; lifecycleEpoch++; clearTimeout(volumeTimer); clearTimeout(tickTimer);
    player.stop();
  });
  root.addEventListener('pageshow', function () {
    if (!closed) return;
    closed = false;
    player = createPlayer();
    tick();
  });
  tick();
})(typeof window !== 'undefined' ? window : {});
