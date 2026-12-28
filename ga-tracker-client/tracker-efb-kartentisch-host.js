(function () {
  'use strict';

  // UI language (i18n-core.js via the tracker's display setting ui.language). Without
  // GAI18n, or in German, the German text stays exactly as before. Mission texts follow later.
  function _hT(text) { return window.GAI18n ? window.GAI18n.phrase(text) : text; }
  // Mission texts: phrases plus the number sentences of the shared mission control core.
  function _mT(text) {
    var core = window.GAMissionControlUiCore;
    return core && typeof core.displayText === 'function' ? core.displayText(text) : _hT(text);
  }
  function _mDom(node) {
    var core = window.GAMissionControlUiCore;
    if (core && typeof core.translateDom === 'function') core.translateDom(node);
  }
  function _hK(key, german, vars) {
    if (window.GAI18n) return window.GAI18n.t(key, vars, german);
    return String(german).replace(/\{([a-zA-Z0-9_]+)\}/g, function (m, n) { return vars && Object.prototype.hasOwnProperty.call(vars, n) ? String(vars[n]) : m; });
  }
  var API = window.GAMapShellCore;
  var L = window.L;
  var presentation = window.GAMapLivePresentation;
  var PREFERENCES_KEY = 'ga_efb_tracker_kartentisch_v1';
  var INFO_BOX_STORAGE_KEY = 'ga_efb_tracker_info_boxes_v1';
  var map = null, warningProfileAirspace = null, warningProfileTimer = null;
  function positionAirspaceBanner() {
    var header = document.querySelector('#mapTableOverlay .pinboard-header');
    var bottom = header ? Math.max(0, window.GAEfbUiScale.delta(header.getBoundingClientRect().bottom)) : 0;
    var progress = byId('routeProgressBar');
    if (progress && progress.getBoundingClientRect().height > 0) {
      bottom = Math.max(bottom, window.GAEfbUiScale.delta(progress.getBoundingClientRect().bottom));
    }
    presentation.setStyle(document.body, '--ga-efb-warning-top', Math.ceil(bottom) + 'px');
    presentation.setStyle(document.body, '--ga-training-guidance-top', Math.ceil(bottom + 8) + 'px');
  }
  window.awmDisplayTrackerWarning = function(warning) {
    if (warning.kind !== 'airspace') return true;
    if (!byId('awmFreqBanner')) return false;
    var presentation = window.GANavigationWarningPresentation;
    positionAirspaceBanner();
    presentation.showFrequency(warning.airspace, presentation.style(warning.airspace).color);
    return true;
  };
  window.awmHighlightTrackerAirspace = function(airspace) {
    if (!map) return false;
    var presentation = window.GANavigationWarningPresentation;
    presentation.pulseOnMap(airspace, presentation.style(airspace).color, map, L);
    warningProfileAirspace = airspace;
    clearInterval(warningProfileTimer);
    var endAt = Date.now() + 6000;
    warningProfileTimer = setInterval(function() {
      if (Date.now() >= endAt) { clearInterval(warningProfileTimer); warningProfileAirspace = null; }
      renderProfile();
    }, 450);
    renderProfile();
    return true;
  };
  var flight = null;
  var mapSnapshot = null;
  var freeflightBriefingCard = null, freeflightBriefingDismissed = '';
  var missionSnapshot = null;
  var missionSignature = '';
  // Semantically unchanged mission polls must not reset banner/toolbar/cargo
  // DOM. Coherent otherwise renders a visible blink and loses scroll/touch.
  var missionPresentationSignature = '';
  var mapRevision = 0;
  var routeSignature = '';
  var planeMarker = null;
  var planeHeading = null, initialFollowCentered = false;
  var liveTrail = null;
  var liveTrailPoints = [];
  var liveTrailSession = '';
  var liveTrailSaveTimer = 0;
  var TRAIL_STORAGE_KEY = 'ga_efb_live_trail_v1';
  var routeLayer = null;
  var geometryLayer = null;
  var previewLayer = null;
  var routeRenderer = null;
  var geometryRenderer = null;
  var previewRenderer = null;
  var previewLine = null;
  var baseLayers = {};
  var overlayLayers = {};
  var openAipHandoffTiles = null;
  var aeroHideZoom = 15;
  var regionalLayers = {};
  var regionalStackCounter = 0;
  var baseDimValueNode = null;
  var layerControl = null;
  var firstRouteFit = false;
  var pollTimer = 0;
  var missionPollTimer = 0;
  var auxiliaryPollTimers = {};
  var pollingClosed = false;
  var trackerOnline = false;
  var contextPickActive = false;
  var mapContextPress = null;
  var mapContextSuppressClickUntil = 0;
  var routeProgressTarget = 'wpt';
  var previewWaypointIndex = null;
  var lastParentState = '';
  var hostSurface = window.GAEfbUiScale.normalizeSurface(new URLSearchParams(window.location.search).get('surface'));
  var displayMode = new URLSearchParams(window.location.search).get('vr') === '1' ? 'vr' : '2d';
  var displaySettingsReady = false, displaySettingsLoading = false, displaySettingsSaving = false;
  var displaySettingsPending = {}, displaySettingsRetry = null;
  var preferences = readPreferences();
  window.gaProfileModePreference = preferences.profileMode;
  var infoBoxState = readInfoBoxState();
  var lastProfileDiagnostic = '';
  var tileHealthReported = {};
  var trackerChecklistLibrary = { revision: 0, checklists: [] };
  var checklistLibrarySignature = '';
  var efbUiObserver = null;
  var drawerInteractionActive = false;
  var drawerInteractionTimer = 0;
  var drawerInputGeneration = 0;
  var drawerRefreshPending = false;
  var missionIntentPending = false;
  var missionIntentStatus = '';
  var missionIntentTone = '';
  var missionBannerDismissedKey = '';
  var flightPlanBridgeReadyUntil = 0;
  var flightPlanBridgeHost = '';
  var flightPlanAtcReadyUntil = 0;
  var flightPlanAtcKnownHost = '';
  var flightPlanJobs = {};
  var flightPlanStatusTimer = null;
  var flightPlanRequestPending = false;
  // Run whose route the simulator ATC changed on the World Map (field test 09.11.2026).
  var atcRouteChangedRun = '';
  // Reading simulator routes (EFB/Toolbar package 0.4.28+, capability flag "fetch").
  var flightPlanFetchSupported = false;
  var flightPlanAvionicsFetch = false;
  var flightPlanFetchJob = null;
  var flightPlanImport = null;
  var flightPlanImportPending = false;
  var FLIGHTPLAN_SOURCE_LABELS = { efb: 'EFB-Planung', atc: 'Flugsicherung', avionics: 'Avionik' };
  function flightPlanEscape(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function missionRunActive() {
    var control = missionSnapshot && missionSnapshot.control;
    return !!(control && control.runId && control.missionId && control.phase !== 'closed');
  }
  // The free navigation route (no mission); empty when no route exists yet.
  function freeNavigationRoute() {
    if (mapSnapshot && mapSnapshot.missionId) return null;
    var edit = mapSnapshot && mapSnapshot.routeEdit || {};
    var points = mapSnapshot && mapSnapshot.route && Array.isArray(mapSnapshot.route.waypoints) ? mapSnapshot.route.waypoints : [];
    return { id: String(edit.id || ''), revision: Number(edit.revision) || 0, points: points };
  }

  function flightPlanMessage(type, data) {
    window.parent.postMessage(Object.assign({ type: type, channel: window.__gaEfbChannel }, data || {}), '*');
  }
  function flightPlanStatus(text, result) {
    var node = byId('gaFlightPlanStatus');
    if (!node) {
      node = document.createElement('div'); node.id = 'gaFlightPlanStatus'; node.setAttribute('role', 'status');
      // On top of everything (field test 10.11.2026: the note was hidden under other panels);
      // a tap closes it.
      node.style.cssText = 'position:fixed;left:12px;right:12px;top:64px;z-index:2147483000;padding:12px 14px;background:#172536;color:white;'
        + 'border-radius:8px;border:2px solid #ffb000;box-shadow:0 6px 24px rgba(0,0,0,.55);font-weight:600;line-height:1.35;cursor:pointer;';
      node.onclick = function() { node.style.display = 'none'; };
      var host = byId('missionStartBanner');
      if (document.body) document.body.appendChild(node);
      else if (host && host.parentNode) host.parentNode.appendChild(node);
    }
    node.textContent = text; node.style.display = 'block';
    node.style.borderColor = result && result.ok ? '#30d158' : '#ffb000';
    clearTimeout(flightPlanStatusTimer); flightPlanStatusTimer = setTimeout(function() { node.style.display = 'none'; }, 45000);
    report(result && result.ok ? 'info' : 'warn', 'flightplan-export', 'result', text, JSON.stringify(result || {}).slice(0, 790));
  }
  window.addEventListener('message', function(event) {
    var data = event.data || {};
    var nativeParentFallback = event.source == null && ['coui://html_ui', 'null'].indexOf(event.origin) >= 0;
    if ((event.source !== window.parent && !nativeParentFallback) || !window.__gaEfbChannel || data.channel !== window.__gaEfbChannel) return;
    if (data.type === 'ga-flightplan-capabilities') {
      var wasReady = Date.now() < flightPlanBridgeReadyUntil;
      flightPlanBridgeHost = ['efb', 'toolbar'].indexOf(data.host) >= 0 ? data.host : '';
      flightPlanBridgeReadyUntil = data.ready === true && flightPlanBridgeHost ? Date.now() + 12000 : 0;
      flightPlanAtcReadyUntil = data.ready === true && data.atcReady === true && flightPlanBridgeHost ? Date.now() + 12000 : 0;
      if (flightPlanAtcReadyUntil) flightPlanAtcKnownHost = flightPlanBridgeHost;
      else if (flightPlanAtcKnownHost !== flightPlanBridgeHost) flightPlanAtcKnownHost = '';
      var fetchBefore = flightPlanFetchSupported + ':' + flightPlanAvionicsFetch;
      flightPlanFetchSupported = data.ready === true && data.fetch === true && !!flightPlanBridgeHost;
      flightPlanAvionicsFetch = flightPlanFetchSupported && data.avionicsFetch === true;
      if (fetchBefore !== flightPlanFetchSupported + ':' + flightPlanAvionicsFetch) requestSideDrawerRefresh();
      renderMissionActionBanner(missionSnapshot);
      if (wasReady !== (Date.now() < flightPlanBridgeReadyUntil)) requestSideDrawerRefresh();
    }
    if (data.type === 'ga-flightplan-fetched' && data.result && flightPlanFetchJob && data.result.jobId === flightPlanFetchJob.jobId) {
      handleFetchedFlightPlan(flightPlanFetchJob, data.result);
      return;
    }
    if (data.type === 'ga-flightplan-result' && data.result && flightPlanJobs[data.result.jobId]) {
      var pending = flightPlanJobs[data.result.jobId];
      var result = data.result;
      if (result.routeHash !== pending.routeHash) { report('warn', 'flightplan-export', 'reject-result', 'Routenhash der Antwort passt nicht', result.jobId); return; }
      clearTimeout(pending.timer); delete flightPlanJobs[data.result.jobId]; requestSideDrawerRefresh();
      if (pending.free) { flightPlanStatus(freeFlightPlanResultText(pending, result), result); return; }
      var current = missionSnapshot && missionSnapshot.control;
      if (!current || current.missionId !== pending.missionId || current.runId !== pending.runId) {
        report('warn', 'flightplan-export', 'stale-result', 'Antwort für früheren Missionslauf', JSON.stringify(result)); return;
      }
      if (mapSnapshot && mapSnapshot.missionId === pending.missionId && mapSnapshot.routeEdit && mapSnapshot.routeEdit.revision !== pending.navigationRevision) {
        flightPlanStatus('Die Route wurde inzwischen geändert. Aktuellen Flugplan bitte erneut übertragen.', {ok:false, jobId:result.jobId, error:'flightplan_route_changed'}); return;
      }
      if (result.atc === 'confirmed') {
        // The World Map send is done until the route (or the run) changes.
        if (pending.trigger === 'interruption-resume' && pending.resumeKey) { resumeTransferredKey = pending.resumeKey; renderMissionActionBanner(missionSnapshot); }
        // Regular World Map planning: the banner turns into the success note.
        if (pending.planningKey) {
          planningTransferredKey = pending.planningKey;
          missionBannerDismissedKey = ''; renderMissionActionBanner(missionSnapshot);
        }
        flightPlanStatus(pending.trigger === 'interruption-resume'
          ? 'Speicherstand geladen.'
          : 'Flugplan an die Flugsicherung übertragen und zurückgelesen. Mission wurde nicht begonnen.', result); return;
      }
      if (result.atc && result.atc !== 'not_requested') {
        if (result.error === 'flightplan_atc_readback_mismatch') {
          atcRouteChangedRun = pending.runId; renderMissionActionBanner(missionSnapshot);
          flightPlanStatus('Die Flugsicherung des Simulators hat die Route nicht vollständig übernommen; die Route auf der Weltkarte kann abweichen. '
            + 'Im Cockpit beim Missionsstart „Flugplan an den MSFS und Avionik senden“ wählen, dann lädt das GPS die richtige Route.', result); return;
        }
        if (result.error === 'flightplan_atc_airports_mismatch') {
          atcRouteChangedRun = pending.runId; renderMissionActionBanner(missionSnapshot);
          flightPlanStatus(atcAirportsText(result) + ' Mission wurde nicht begonnen.', result); return;
        }
        flightPlanStatus('Übernahme in die Simulator-Flugplanung nicht bestätigt. Mission wurde nicht begonnen.', result); return;
      }
      // The "Speicherstand geladen" confirmation is done once the plan is in the avionics.
      if (pending.trigger === 'resumed' && result.ok && result.avionics === 'sent') { resumedNoticeUntil = 0; renderMissionActionBanner(missionSnapshot); }
      flightPlanStatus(result.ok ? (result.avionics === 'sent' ? 'Flugplan an MSFS übertragen und an Avionik gesendet.' : 'Flugplan an MSFS übertragen.')
        : ['flightplan_timeout', 'flightplan_readback_mismatch'].indexOf(result.error) >= 0 ? 'Flugplanübertragung nicht bestätigt. Mission läuft unabhängig weiter.'
          : result.msfs === 'confirmed' ? 'Flugplan an MSFS übertragen; Senden an Avionik fehlgeschlagen. Mission läuft weiter.'
            : 'Flugplanübertragung fehlgeschlagen. Mission läuft unabhängig weiter.', result);
    }
  });
  setInterval(function() {
    if (window.parent !== window && window.__gaEfbChannel) flightPlanMessage('ga-flightplan-probe');
    renderMissionActionBanner(missionSnapshot);
    if (flightPlanBridgeReadyUntil && Date.now() > flightPlanBridgeReadyUntil) { flightPlanBridgeReadyUntil = 0; requestSideDrawerRefresh(); }
  }, 4000);

  // The World Map planning send, remembered per run and route revision.
  var planningTransferredKey = '';
  function planningTransferKey(control) {
    var revision = mapSnapshot && control && mapSnapshot.missionId === control.missionId && mapSnapshot.routeEdit ? mapSnapshot.routeEdit.revision : '';
    return control ? [control.missionId, control.runId, revision].join('|') : '';
  }
  function preflightPlanningModel(payload, allowWaiting) {
    var control = payload && payload.control, readiness = control && control.startReadiness;
    var sync = payload && payload.authoritySnapshot && payload.authoritySnapshot.cloudMissionSync;
    var selection = payload && payload.authoritySnapshot && payload.authoritySnapshot.cloudMissionControl;
    if (!control || control.executionAuthority !== 'tracker' || !control.runId || !control.missionId
      || control.phase !== 'planned' || payload.available === false || payload.cloudPending
      || sync && String(sync.status || '').indexOf('control-') === 0
      || selection && (selection.status !== 'active' || selection.missionId !== control.missionId)
      || !readiness || readiness.worldReady !== false || !Number.isFinite(readiness.observedAt)
      || [9,10,11,12,13,19,27,29,30,33].indexOf(readiness.cameraState) < 0) return null;
    var fresh = Date.now() - readiness.observedAt >= 0 && Date.now() - readiness.observedAt <= 5000;
    var available = fresh && Date.now() < flightPlanAtcReadyUntil;
    if (!available && !(allowWaiting === true && flightPlanAtcKnownHost && flightPlanAtcKnownHost === flightPlanBridgeHost)) return null;
    // Camera 12 also occurs on World Map (measured in MSFS 2024); it does not
    // uniquely identify that page. Offer pure planning throughout preflight.
    // Sent and confirmed for this route: say so instead of offering it again;
    // the toolbar "Flugplan" button brings the send back, a route edit too.
    if (available && planningTransferredKey && planningTransferredKey === planningTransferKey(control)) {
      return {key:'preflight-plan:' + control.runId, missionId:control.missionId, kind:'notice', target:'atc',
        kicker:'Flugplan übertragen', text:'Der Flugplan wurde erfolgreich an die Flugsicherung übertragen. Du kannst den Flug jetzt starten.',
        button:'', buttonHidden:true, closeHidden:false, recallable:true, transferred:true, disabled:true};
    }
    return {key:'preflight-plan:' + control.runId, missionId:control.missionId, kind:available ? 'flightplan' : 'wait', target:'atc',
      kicker:'Flugplanung', text:available ? 'Route an die Simulator-Flugplanung übertragen. Die Mission beginnt erst im geladenen Cockpit.'
        : 'Warte auf aktuelle Simulatordaten und die Verbindung zur Flugplanung.',
      // Dismissible on the World Map; the toolbar recall button reopens it for route changes.
      button:available ? 'Flugplan an Flugsicherung senden' : 'Bitte warten...', closeHidden:false, recallable:true,
      disabled:!available || flightPlanRequestPending || Object.keys(flightPlanJobs).length > 0};
  }
  function flightPlanButton(attrs, label, disabled) {
    return '<button type="button" class="checklist-action-btn" style="white-space:normal;min-height:44px;flex:0 0 auto;width:100%;line-height:1.3" '
      + attrs + (disabled ? ' disabled' : '') + '>' + label + '</button>';
  }
  function flightPlanWarningText(warning) {
    var text = String(warning || '');
    if (text.indexOf('procedure_skipped:') === 0) return 'Verfahren nicht übernommen: ' + text.slice(18);
    if (text.indexOf('airway_direct:') === 0) return 'Airway ' + text.slice(14) + ' als Direktstrecke';
    if (text.indexOf('fix_unresolved:') === 0) return 'Punkt nicht gefunden: ' + text.slice(15);
    if (text.indexOf('airport_unresolved:') === 0) return 'Flugplatz nicht gefunden: ' + text.slice(19);
    if (text === 'facility_lookup_unavailable') return 'Navigationsdatenbank nicht verfügbar, nur Koordinatenpunkte übernommen';
    if (text === 'departure_missing') return 'Kein Startplatz im geholten Flugplan. Er muss auf der Karte ergänzt werden.';
    if (text === 'ppos_skipped') return 'Punkt „aktuelle Position“ ausgelassen';
    return text;
  }
  // Without a mission: send the free route, or read a route planned in the simulator.
  function freeFlightPlanMarkup() {
    var nav = freeNavigationRoute();
    // The map still shows a (closed) mission route: wait for the free route.
    if (!nav) return '';
    var busy = flightPlanRequestPending || Object.keys(flightPlanJobs).length > 0 || !!flightPlanFetchJob || flightPlanImportPending;
    var html = '<section class="mission-flightplan-transfer" aria-label="Flugplan" style="margin-top:12px"><b>Flugplan</b>';
    if (nav.points.length >= 2) {
      html += '<p>Sendet die Route der Karte an den Simulator. Für die Avionik-Übernahme das Gerät vorher einschalten und hochfahren lassen.</p>'
        + '<div style="display:flex;flex-direction:column;gap:8px">'
        + flightPlanButton('data-action="mission-flightplan-transfer" data-target="msfs"', 'Flugplan an MSFS senden', busy)
        + flightPlanButton('data-action="mission-flightplan-transfer" data-target="avionics"', 'Flugplan an MSFS und Avionik senden', busy)
        + (Date.now() < flightPlanAtcReadyUntil ? flightPlanButton('data-action="mission-flightplan-transfer" data-target="atc"', 'Flugplan an Flugsicherung senden', busy) : '')
        + '</div>';
    } else {
      html += '<p>Noch keine Route auf der Karte. Eine im Simulator geplante Route kann unten geholt werden.</p>';
    }
    if (flightPlanFetchSupported) {
      html += '<p style="margin-top:12px">Holt eine im Simulator geplante Route und ersetzt nach Bestätigung die Route der Karte.</p>'
        + '<div style="display:flex;flex-direction:column;gap:8px">'
        + flightPlanButton('data-action="mission-flightplan-fetch" data-source="efb"', flightPlanFetchJob && flightPlanFetchJob.source === 'efb' ? 'Lese EFB-Planung ...' : 'Flugplan aus EFB-Planung holen', busy)
        + (Date.now() < flightPlanAtcReadyUntil ? flightPlanButton('data-action="mission-flightplan-fetch" data-source="atc"', flightPlanFetchJob && flightPlanFetchJob.source === 'atc' ? 'Lese Flugsicherung ...' : 'Flugplan von Flugsicherung holen', busy) : '')
        + (flightPlanAvionicsFetch ? flightPlanButton('data-action="mission-flightplan-fetch" data-source="avionics"', flightPlanFetchJob && flightPlanFetchJob.source === 'avionics' ? 'Lese Avionik ...' : 'Flugplan aus Avionik holen', busy) : '')
        + '</div>';
    }
    if (flightPlanImport) {
      var plan = flightPlanImport.plan, points = plan.points || [];
      var route = (plan.departureIcao || points[0] && points[0].name || '?') + ' → ' + (plan.destinationIcao || points[points.length - 1] && points[points.length - 1].name || '?');
      html += '<div class="mission-flightplan-import" style="margin-top:12px;padding:10px;border:1px solid #ffb000;border-radius:8px">'
        + '<b>Route aus ' + flightPlanEscape(FLIGHTPLAN_SOURCE_LABELS[flightPlanImport.source] || flightPlanImport.source) + '</b>'
        + '<p>' + flightPlanEscape(route) + ', ' + points.length + ' Punkte' + (plan.cruiseAltitudeFt ? ', ' + plan.cruiseAltitudeFt + ' ft' : '') + '</p>'
        + '<p style="font-size:12px">' + flightPlanEscape(points.map(function (point) { return point.name; }).join(' - ')) + '</p>'
        + (flightPlanImport.warnings.length ? '<ul style="font-size:12px;margin:6px 0 0 16px">' + flightPlanImport.warnings.slice(0, 8).map(function (warning) {
          return '<li>' + flightPlanEscape(flightPlanWarningText(warning)) + '</li>'; }).join('') + '</ul>' : '')
        + '<p>Die aktuelle Route der Karte wird ersetzt.</p>'
        + '<div style="display:flex;flex-direction:column;gap:8px">'
        + flightPlanButton('data-action="mission-flightplan-import" data-decision="adopt"', flightPlanImportPending ? 'Übernehme ...' : 'Route übernehmen', flightPlanImportPending)
        + flightPlanButton('data-action="mission-flightplan-import" data-decision="discard"', 'Verwerfen', flightPlanImportPending)
        + '</div></div>';
    }
    return html + '</section>';
  }
  function flightPlanTransferMarkup() {
    var control = missionSnapshot && missionSnapshot.control;
    // An interrupted run offers only its own resume route in the banner.
    if (interruptionView(missionSnapshot)) return '';
    if (Date.now() >= flightPlanBridgeReadyUntil || !window.gaCockpitSessionClient || !window.gaCockpitSessionClient.submitTool) return '';
    if (!missionRunActive()) return missionSnapshot && missionSnapshot.cloudPending ? '' : freeFlightPlanMarkup();
    if (!control || !control.runId || !control.missionId || control.phase === 'closed' || missionSnapshot.cloudPending) return '';
    var disabled = flightPlanRequestPending || Object.keys(flightPlanJobs).length > 0 || missionIntentPending;
    var attr = disabled ? ' disabled' : '';
    return '<section class="mission-flightplan-transfer" aria-label="Flugplan übertragen" style="margin-top:12px">'
      + '<b>Flugplan übertragen</b><p>Sendet die aktuelle Missionsroute. Für die Avionik-Übernahme das Gerät vorher einschalten und hochfahren lassen.</p>'
      + '<div style="display:flex;flex-direction:column;gap:8px">'
      + '<button type="button" class="checklist-action-btn" style="white-space:normal;min-height:44px;flex:0 0 auto;width:100%;line-height:1.3" data-action="mission-flightplan-transfer" data-target="msfs"' + attr + '>Flugplan an MSFS senden</button>'
      + '<button type="button" class="checklist-action-btn" style="white-space:normal;min-height:44px;flex:0 0 auto;width:100%;line-height:1.3" data-action="mission-flightplan-transfer" data-target="avionics"' + attr + '>Flugplan an MSFS und Avionik senden</button></div>'
      + (flightPlanFetchSupported ? '<p style="margin-top:10px;font-size:12px">Flugplan holen ist während einer Mission gesperrt, damit die Missionsroute erhalten bleibt.</p>' : '')
      + '</section>';
  }
  function fetchSimulatorFlightPlan(source) {
    if (['efb', 'atc', 'avionics'].indexOf(source) < 0 || flightPlanFetchJob || flightPlanImportPending) return Promise.resolve(false);
    if (missionRunActive()) {
      flightPlanStatus('Während einer Mission kann kein Flugplan geholt werden.', { ok: false, error: 'mission_authority_conflict' });
      return Promise.resolve(false);
    }
    if (!flightPlanFetchSupported || Date.now() >= flightPlanBridgeReadyUntil) {
      flightPlanStatus('Flugplan holen ist gerade nicht verfügbar.', { ok: false, error: 'flightplan_host_unavailable' });
      return Promise.resolve(false);
    }
    var jobId = 'fetch-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    var job = { jobId: jobId, source: source, timer: 0 };
    job.timer = setTimeout(function () {
      if (flightPlanFetchJob !== job) return;
      flightPlanFetchJob = null; requestSideDrawerRefresh();
      flightPlanStatus('Keine Antwort beim Lesen des Flugplans.', { ok: false, jobId: jobId, error: 'flightplan_timeout' });
    }, 20000);
    flightPlanFetchJob = job;
    flightPlanImport = null;
    report('info', 'flightplan-import', 'request', 'Flugplan aus Simulator holen', JSON.stringify({ jobId: jobId, source: source, host: flightPlanBridgeHost }));
    flightPlanMessage('ga-flightplan-fetch', { job: { jobId: jobId, source: source } });
    requestSideDrawerRefresh();
    return Promise.resolve(true);
  }
  function fetchedFlightPlanErrorText(result) {
    var label = FLIGHTPLAN_SOURCE_LABELS[result.source] || 'Simulator';
    var error = String(result.error || '');
    if (error === 'flightplan_import_empty') return 'In der ' + label + ' ist keine Route vorhanden.';
    if (error === 'flightplan_import_unresolved') return 'Die Route aus der ' + label + ' enthält keine auflösbaren Punkte.';
    if (error === 'flightplan_import_too_long') return 'Die Route aus der ' + label + ' hat mehr als 128 Punkte.';
    if (error === 'flightplan_avionics_no_reply' || error === 'flightplan_avionics_unavailable') return 'Die Avionik dieses Flugzeugs gibt ihren Flugplan nicht heraus.';
    return 'Flugplan aus der ' + label + ' konnte nicht gelesen werden.';
  }
  function unresolvedFlightPlanIdents(warnings) {
    return (Array.isArray(warnings) ? warnings : []).map(function (warning) {
      var match = /^(?:airport|fix)_unresolved:([A-Z]{2}[A-Z0-9]{2})$/.exec(String(warning));
      // WP01, WP02 ... are our own user waypoints, never airports.
      return match && !/^WP\d\d$/.test(match[1]) ? match[1] : '';
    }).filter(Boolean);
  }
  // Avionics and planner return airports as idents without coordinates. Without the simulator's
  // facility database (always in the toolbar panel) the bridge drops them, so start, destination
  // and airports on the way were missing (field test 26.12.2026). Known ICAO idents are put back
  // at their place from our airport list; other fixes stay a warning, nothing is guessed.
  function completeFetchedFlightPlan(result, airports) {
    var received = result.received || {}, warnings = result.warnings || [];
    var missing = unresolvedFlightPlanIdents(warnings), found = {};
    var plan = result.plan || { schema: 'ga.flightplan-import.v1', source: result.source, cruiseAltitudeFt: null, points: [] };
    var departure = String(plan.departureIcao || received.dep || ''), destination = String(plan.destinationIcao || received.dest || '');
    var queue = plan.points.slice(), points = [];
    function add(point) {
      var last = points[points.length - 1];
      if (last && Math.abs(last.lat - point.lat) < 1e-6 && Math.abs(last.lon - point.lon) < 1e-6) return;
      points.push(point);
    }
    function addAirport(ident) {
      var airport = missing.indexOf(ident) >= 0 && airports[ident];
      if (!airport) return false;
      found[ident] = true;
      add({ lat: Number(airport.lat), lon: Number(airport.lon), name: ident, icao: ident });
      return true;
    }
    function takeNamed(name) { if (queue.length && name && queue[0].name === name) add(queue.shift()); }
    if (!addAirport(departure)) takeNamed(departure);
    var legs = Array.isArray(received.legs) ? received.legs : [];
    // The bridge describes at most 16 legs; longer routes only get start and destination back.
    if (legs.length && legs.length === received.count) {
      legs.forEach(function (leg, index) {
        var name = leg[0] || leg[3] || 'WP' + (index + 1);
        if (typeof leg[1] === 'number' && typeof leg[2] === 'number') {
          if (queue.length && Math.abs(queue[0].lat - leg[1]) < 0.0002 && Math.abs(queue[0].lon - leg[2]) < 0.0002) add(queue.shift());
          else if (!result.plan) add({ lat: leg[1], lon: leg[2], name: name, icao: '' });
        } else if (!addAirport(leg[3])) takeNamed(leg[3] || name);
      });
    }
    queue.forEach(add);
    addAirport(destination);
    var open = warnings.filter(function (warning) {
      var match = /^(?:airport|fix)_unresolved:(.+)$/.exec(String(warning));
      return !(match && found[match[1]]);
    });
    if (!open.some(function (warning) { return /_unresolved:/.test(warning); })) {
      open = open.filter(function (warning) { return warning !== 'facility_lookup_unavailable'; });
    }
    if (!Object.keys(found).length || points.length < 2 || points.length > 128) return result;
    return Object.assign({}, result, { ok: true, error: undefined, warnings: open, completed: Object.keys(found),
      plan: Object.assign({}, plan, { departureIcao: departure, destinationIcao: destination, points: points }) });
  }
  function handleFetchedFlightPlan(job, result) {
    if (job.received) return;
    job.received = true;
    clearTimeout(job.timer);
    var idents = unresolvedFlightPlanIdents(result.warnings);
    // A failed read carries no warnings, only the idents the simulator returned.
    if (!result.ok && result.error === 'flightplan_import_unresolved' && result.received) {
      var unresolved = (result.received.legs || []).filter(function (leg) { return typeof leg[1] !== 'number' && (leg[3] || leg[0]); })
        .map(function (leg) { return 'fix_unresolved:' + (leg[3] || leg[0]); });
      if (result.received.dep) unresolved.unshift('airport_unresolved:' + result.received.dep);
      if (result.received.dest) unresolved.push('airport_unresolved:' + result.received.dest);
      result = Object.assign({}, result, { warnings: unresolved });
      idents = unresolvedFlightPlanIdents(result.warnings);
    }
    if (!idents.length || typeof window.gaAirportsByIcao !== 'function') { finishFetchedFlightPlan(job, result); return; }
    var done = false;
    function finish(value) { if (done) return; done = true; clearTimeout(job.timer); finishFetchedFlightPlan(job, value); }
    job.timer = setTimeout(function () { finish(result); }, 8000);
    window.gaAirportsByIcao(idents).then(function (airports) { finish(completeFetchedFlightPlan(result, airports || {})); })
      .catch(function () { finish(result); });
  }
  function finishFetchedFlightPlan(job, result) {
    flightPlanFetchJob = null;
    report(result.ok ? 'info' : 'warn', 'flightplan-import', 'result', result.ok ? 'Flugplan gelesen' : 'Flugplan nicht gelesen',
      JSON.stringify({ jobId: result.jobId, source: job.source, host: flightPlanBridgeHost, ok: result.ok, error: result.error, via: result.via,
        points: result.plan && result.plan.points ? result.plan.points.length : 0, completed: result.completed, warnings: result.warnings, received: result.received }).slice(0, 790));
    if (!result.ok || !result.plan || !Array.isArray(result.plan.points) || result.plan.points.length < 2) {
      requestSideDrawerRefresh();
      flightPlanStatus(fetchedFlightPlanErrorText(Object.assign({ source: job.source }, result)), result);
      return;
    }
    if (missionRunActive()) { requestSideDrawerRefresh(); flightPlanStatus('Während einer Mission kann kein Flugplan übernommen werden.', { ok: false, error: 'mission_authority_conflict' }); return; }
    var warnings = Array.isArray(result.warnings) ? result.warnings.slice() : [];
    // Say it first when the simulator itself names no start: the preview would look complete.
    if (!result.plan.departureIcao) warnings.unshift('departure_missing');
    flightPlanImport = { source: job.source, plan: result.plan, warnings: warnings, via: result.via || '' };
    requestSideDrawerRefresh();
  }
  function refreshMapAfterImport() {
    if (typeof fetchJson !== 'function' || typeof renderMapPayload !== 'function') return;
    fetchJson('/api/v1/map', 5000).then(function (value) { renderMapPayload(safePayload(value)); }).catch(function () {});
  }
  function decideFlightPlanImport(decision) {
    var pending = flightPlanImport;
    if (!pending || flightPlanImportPending) return Promise.resolve(false);
    if (decision !== 'adopt') { flightPlanImport = null; requestSideDrawerRefresh(); return Promise.resolve(true); }
    var nav = freeNavigationRoute();
    var client = window.gaCockpitSessionClient;
    if (missionRunActive() || !nav || !client || !client.submitTool) {
      flightPlanStatus('Flugplan kann gerade nicht übernommen werden.', { ok: false, error: 'navigation_import_unavailable' });
      return Promise.resolve(false);
    }
    var plan = pending.plan;
    var label = FLIGHTPLAN_SOURCE_LABELS[pending.source] || 'Simulator';
    flightPlanImportPending = true; requestSideDrawerRefresh();
    return client.submitTool({ commandId: 'nav-import-' + Date.now() + '-' + Math.random().toString(36).slice(2), intent: 'navigation_adopt',
      expectedRevision: nav.revision,
      payload: { routeId: nav.id, departureIcao: plan.departureIcao || '', destinationIcao: plan.destinationIcao || '',
        points: plan.points.map(function (point) { return { lat: point.lat, lng: point.lon, name: point.name, icao: point.icao || '' }; }) }
    }).then(function (result) {
      if (!result || !result.ok) throw new Error(result && result.error || 'navigation_import_failed');
      flightPlanImport = null;
      report('info', 'flightplan-import', 'adopted', 'Flugplan übernommen', JSON.stringify({ source: pending.source, points: plan.points.length }));
      flightPlanStatus('Flugplan aus der ' + label + ' übernommen: ' + plan.points.length + ' Punkte.', { ok: true });
      refreshMapAfterImport();
      return true;
    }).catch(function (error) {
      flightPlanStatus('Flugplan konnte nicht übernommen werden. Bitte die aktuelle Route prüfen.', { ok: false, error: String(error && error.message || error) });
      return false;
    }).then(function (value) { flightPlanImportPending = false; requestSideDrawerRefresh(); return value; });
  }
  // The ATC took the route but not every airport (EFB package 0.4.29+ compares both).
  function atcAirportsText(result) {
    var airports = result.atcAirports || {}, missing = airports.missing || [];
    var departure = missing.indexOf('departure') >= 0, destination = missing.indexOf('destination') >= 0;
    var names = [departure ? 'Startplatz ' + (airports.departure || '') : '', destination ? 'Zielflugplatz ' + (airports.destination || '') : '']
      .filter(Boolean).join(' und ').replace(/ +/g, ' ').trim();
    return 'Die Flugsicherung des Simulators hat nicht alle Flugplätze übernommen. Auf der Weltkarte bitte prüfen: ' + (names || 'Start und Ziel') + '.';
  }
  function freeFlightPlanResultText(pending, result) {
    var nav = freeNavigationRoute();
    if (nav && nav.revision !== pending.navigationRevision) return 'Die Route wurde inzwischen geändert. Aktuellen Flugplan bitte erneut übertragen.';
    if (result.atc === 'confirmed') return 'Flugplan an die Flugsicherung übertragen und zurückgelesen.';
    if (result.error === 'flightplan_atc_readback_mismatch') return 'Die Flugsicherung des Simulators hat die Route nicht vollständig übernommen. Für das GPS „Flugplan an MSFS und Avionik senden“ verwenden.';
    if (result.error === 'flightplan_atc_airports_mismatch') return atcAirportsText(result);
    if (result.atc && result.atc !== 'not_requested') return 'Übernahme in die Simulator-Flugplanung nicht bestätigt.';
    if (result.ok) return result.avionics === 'sent' ? 'Flugplan an MSFS übertragen und an Avionik gesendet.' : 'Flugplan an MSFS übertragen.';
    if (['flightplan_timeout', 'flightplan_readback_mismatch'].indexOf(result.error) >= 0) return 'Flugplanübertragung nicht bestätigt.';
    if (result.msfs === 'confirmed') return 'Flugplan an MSFS übertragen; Senden an Avionik fehlgeschlagen.';
    return 'Flugplanübertragung fehlgeschlagen.';
  }
  function transferFreeFlightPlan(target) {
    var nav = freeNavigationRoute();
    var client = window.gaCockpitSessionClient;
    var jobId = 'flightplan-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    if (!nav || nav.points.length < 2 || ['msfs', 'avionics', 'atc'].indexOf(target) < 0) return Promise.resolve(false);
    if (target === 'atc' && Date.now() >= flightPlanAtcReadyUntil) return Promise.resolve(false);
    if (!client || !client.submitTool || Date.now() >= flightPlanBridgeReadyUntil) {
      flightPlanStatus('Flugplanübertragung nicht verfügbar.', { ok: false, jobId: jobId, error: 'flightplan_host_unavailable' }); return Promise.resolve(false);
    }
    if (flightPlanRequestPending || Object.keys(flightPlanJobs).length || flightPlanFetchJob) return Promise.resolve(false);
    flightPlanRequestPending = true; requestSideDrawerRefresh();
    report('info', 'flightplan-export', 'request', 'Flugplan ohne Mission senden', JSON.stringify({ jobId: jobId, target: target, host: flightPlanBridgeHost, routeId: nav.id, revision: nav.revision }));
    return client.submitTool({ commandId: jobId, intent: 'flightplan_export', payload: { free: true, routeId: nav.id, navigationRevision: nav.revision } }).then(function (result) {
      if (!result || !result.ok || !result.plan) throw new Error(result && result.error || 'flightplan_export_unavailable');
      if (missionRunActive()) throw new Error('mission_authority_conflict');
      if (Date.now() >= flightPlanBridgeReadyUntil) throw new Error('flightplan_host_unavailable');
      var timer = setTimeout(function () {
        delete flightPlanJobs[jobId]; flightPlanBridgeReadyUntil = 0; requestSideDrawerRefresh();
        flightPlanStatus('Flugplanübertragung nicht bestätigt.', { ok: false, jobId: jobId, routeHash: result.plan.routeHash, error: 'flightplan_timeout' });
      }, 65000);
      flightPlanJobs[jobId] = { timer: timer, routeHash: result.plan.routeHash, missionId: '', runId: '', free: true,
        navigationRevision: result.plan.navigationRevision, trigger: 'manual', airStart: false, resumeKey: '', planningKey: '' };
      flightPlanMessage('ga-flightplan-send', { job: { jobId: jobId, target: target, plan: result.plan } });
      return true;
    }).catch(function (error) { flightPlanStatus('Flugplanübertragung fehlgeschlagen.', { ok: false, jobId: jobId, error: String(error.message || error) }); return false; })
      .then(function (value) { flightPlanRequestPending = false; requestSideDrawerRefresh(); return value; });
  }
  function transferCurrentMissionFlightPlan(target) {
    if (!missionRunActive()) return transferFreeFlightPlan(target);
    var control = missionSnapshot && missionSnapshot.control;
    if (!control || control.phase === 'closed' || missionSnapshot.cloudPending || missionIntentPending || ['msfs','avionics','atc'].indexOf(target) < 0) return Promise.resolve(false);
    if (target === 'atc' && !preflightPlanningModel(missionSnapshot)) return Promise.resolve(false);
    var revision = mapSnapshot && mapSnapshot.missionId === control.missionId && mapSnapshot.routeEdit ? mapSnapshot.routeEdit.revision : null;
    return transferStartedFlightPlan(target, control.missionId, revision, 'manual');
  }
  // After a simulator interruption. 'atc' prepares the World Map: an airborne
  // interruption sends the air start plan (save point + destination), a ground
  // one the complete mission plan. 'avionics' always gets the complete plan.
  function transferResumeFlightPlan(target, afterResume) {
    var control = missionSnapshot && missionSnapshot.control;
    var view = interruptionView(missionSnapshot);
    // afterResume: chained right after the confirmed resume intent, whose
    // queue bookkeeping may still be settling.
    if (!control || !view || (missionIntentPending && afterResume !== true) || ['avionics', 'atc'].indexOf(target) < 0) return Promise.resolve(false);
    if (target === 'atc' && Date.now() >= flightPlanAtcReadyUntil) return Promise.resolve(false);
    var revision = mapSnapshot && mapSnapshot.missionId === control.missionId && mapSnapshot.routeEdit ? mapSnapshot.routeEdit.revision : null;
    var startAt = target === 'atc' && view.zone && view.zone.airborne ? { lat: view.zone.lat, lon: view.zone.lon } : null;
    // Air start altitude from the tracker (save point, >= 500 ft AGL, rounded up).
    var airStartAltFt = control.interruption && control.interruption.zone && Number(control.interruption.zone.airStartAltFt);
    if (startAt && isFinite(airStartAltFt) && airStartAltFt > 0) startAt.altFt = airStartAltFt;
    return transferStartedFlightPlan(target, control.missionId, revision, 'interruption-resume', startAt, resumeTransferKey(control, view));
  }
  function transferStartedFlightPlan(target, missionId, navigationRevision, trigger, startAt, resumeKey) {
    var control = missionSnapshot && missionSnapshot.control;
    var client = window.gaCockpitSessionClient;
    var jobId = 'flightplan-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    if (!control || control.missionId !== missionId || !client || !client.submitTool || Date.now() >= flightPlanBridgeReadyUntil) {
      flightPlanStatus('Flugplanübertragung nicht verfügbar. Mission läuft unabhängig weiter.', { ok: false, jobId: jobId, error: 'flightplan_host_unavailable' }); return Promise.resolve(false);
    }
    if (flightPlanRequestPending || Object.keys(flightPlanJobs).length) return Promise.resolve(false);
    flightPlanRequestPending = true; requestSideDrawerRefresh();
    var runId = control.runId;
    report('info', 'flightplan-export', 'request', trigger === 'manual' ? 'Manuelle Flugplanübertragung' : 'Flugplanauftrag nach bestätigtem Missionsstart', JSON.stringify({jobId: jobId, missionId: missionId, runId: runId, target: target, host: flightPlanBridgeHost}));
    var exportPayload = {missionId: missionId, runId: runId, navigationRevision: navigationRevision};
    if (startAt) exportPayload.startAt = Object.assign({lat: startAt.lat, lon: startAt.lon}, startAt.altFt ? {altFt: startAt.altFt} : {});
    // World Map air start: the tracker sends only the interruption point and the destination.
    if (startAt && target === 'atc') exportPayload.airStart = true;
    return client.submitTool({ commandId: jobId, intent: 'flightplan_export', payload: exportPayload }).then(function(result) {
      var current = missionSnapshot && missionSnapshot.control;
      if (!result || !result.ok || !result.plan) throw new Error(result && result.error || 'flightplan_export_unavailable');
      if (!current || current.runId !== runId || current.missionId !== missionId) throw new Error('flightplan_run_changed');
      if (mapSnapshot && mapSnapshot.missionId === missionId && mapSnapshot.routeEdit && mapSnapshot.routeEdit.revision !== result.plan.navigationRevision) throw new Error('flightplan_route_changed');
      if (Date.now() >= flightPlanBridgeReadyUntil) throw new Error('flightplan_host_unavailable');
      if (target === 'atc' && trigger !== 'interruption-resume' && !preflightPlanningModel(missionSnapshot)) throw new Error('flightplan_planning_state_changed');
      var timer = setTimeout(function() {
        delete flightPlanJobs[jobId]; flightPlanBridgeReadyUntil = 0; requestSideDrawerRefresh();
        flightPlanStatus('Flugplanübertragung nicht bestätigt. Mission läuft unabhängig weiter.', {ok:false, jobId:jobId, routeHash:result.plan.routeHash, error:'flightplan_timeout'});
      }, 65000);
      flightPlanJobs[jobId] = {timer:timer, routeHash:result.plan.routeHash, missionId:missionId, runId:runId, navigationRevision:result.plan.navigationRevision, trigger:trigger, airStart:!!(startAt && target === 'atc'), resumeKey:target === 'atc' ? resumeKey || '' : '',
        planningKey:trigger === 'manual' && target === 'atc' ? planningTransferKey(current) : ''};
      flightPlanMessage('ga-flightplan-send', {job:{jobId:jobId, target:target, plan:result.plan}});
      return true;
    }).catch(function(error) { flightPlanStatus('Flugplanübertragung fehlgeschlagen. Mission läuft unabhängig weiter.', {ok:false, jobId:jobId, error:String(error.message || error)}); return false; })
      .then(function(value) { flightPlanRequestPending = false; requestSideDrawerRefresh(); return value; });
  }
  // Own aircraft icon from the Web app presets (read-only, via the tracker profile copy).
  // A mission flies its manifest aircraft, otherwise the preset chosen in the main menu.
  var aircraftIconData = { presets: {}, selected: '' }, aircraftIconKey = '', aircraftIconSlot = null;
  function activeAircraftIconSlot() {
    var mission = missionSnapshot && missionSnapshot.mission;
    var control = missionSnapshot && missionSnapshot.control;
    var slot = control && control.phase !== 'closed' && mission && mission.manifest && mission.manifest.aircraftSlot;
    return slot && aircraftIconData.presets[slot] ? slot : (aircraftIconData.selected || '');
  }
  window.gaActivePlaneIconProfile = function() {
    var id = activeAircraftIconSlot(), preset = id && aircraftIconData.presets[id];
    return preset && preset.icon ? { id: id, name: preset.name, icon: preset.icon } : null;
  };
  function syncOwnAircraftIcon(force) {
    var slot = activeAircraftIconSlot();
    if (!force && slot === aircraftIconSlot) return;
    aircraftIconSlot = slot;
    if (typeof window.applyOwnPlaneIcon === 'function') { try { window.applyOwnPlaneIcon(); } catch (_) {} }
  }
  function refreshAircraftIcons() {
    if (typeof fetch !== 'function') return;
    fetch('/api/v1/aircraft-icons', { cache: 'no-store' }).then(function(response) {
      return response && response.ok ? response.json() : null;
    }).then(function(data) {
      if (!data || !data.presets || typeof data.presets !== 'object') return;
      var key = JSON.stringify([data.presets, data.selected]);
      if (key === aircraftIconKey) return;
      aircraftIconKey = key;
      aircraftIconData = { presets: data.presets, selected: typeof data.selected === 'string' ? data.selected : '' };
      syncOwnAircraftIcon(true);
    }).catch(function() {});
  }
  if (typeof setTimeout === 'function') setTimeout(refreshAircraftIcons, 1500);
  if (typeof setInterval === 'function') setInterval(refreshAircraftIcons, 60000);

  var cargoManagerOpen = false;
  var cargoManagerSignature = '';
  var cargoSignatureAnimationEndsAt = 0;
  var cargoSignatureAnimationScope = '';
  var cargoSignatureAnimationTimer = 0;
  var EFB_OVERLAY_PANES = {
    aero: 'gaVfrPane',
    dfs: 'gaOfficialChartPane',
    faa: 'gaOfficialChartPane',
    dwd: 'gaWeatherPane'
  };
  function byId(id) { return document.getElementById(id); }
  function setText(id, value) {
    presentation.setText(byId(id), value);
  }
  function isFiniteNumber(value) { return typeof value === 'number' && isFinite(value); }
  function finite(value) { var number = Number(value); return isFiniteNumber(number) ? number : null; }
  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
  function safePayload(envelope) { return envelope && envelope.message && envelope.message.payload || null; }
  function formatNumber(value, digits) { var number = finite(value); return number == null ? '--' : number.toFixed(digits); }
  function leftPad(value, length) { var result = String(value); while (result.length < length) result = '0' + result; return result; }
  function pad2(value) { return leftPad(Math.max(0, Math.round(value)), 2); }
  function radians(value) { return Number(value) * Math.PI / 180; }
  function distanceNmBetween(a, b) {
    if (!a || !b) return null;
    if (map) return map.distance([a.lat, a.lon], [b.lat, b.lon]) / 1852;
    var lat1 = radians(a.lat);
    var lat2 = radians(b.lat);
    var dLat = lat2 - lat1;
    var dLon = radians(Number(b.lon) - Number(a.lon));
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 3440.065 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  }
  function bearingBetween(a, b) {
    if (!a || !b) return 0;
    var lat1 = radians(a.lat);
    var lat2 = radians(b.lat);
    var dLon = radians(Number(b.lon) - Number(a.lon));
    var y = Math.sin(dLon) * Math.cos(lat2);
    var x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  }
  function report(level, event, stage, message, details) {
    if (typeof window.__gaEfbReport === 'function') window.__gaEfbReport(level, event, stage, message, details);
  }
  // Read-only, bounded snapshots for Coherent field diagnosis. No UI writes.
  function captureLayoutDiagnostic() {
    var scale = window.GAEfbUiScale.state(), nodes = {};
    function n(value) { return typeof value === 'number' && isFinite(value) ? Math.round(value * 100) / 100 : null; }
    ['body','mapTableOverlay','mapArea','mapProfileStrip','mapProfileScroll','vpCanvasWrapper','mapProfileCanvas','mapProfileCanvasBg','compassRoseWrap','compassCdiSvg','compassHdgReadout'].forEach(function(id) {
      var node = id === 'body' ? document.body : byId(id); if (!node) return;
      try {
        var rect = node.getBoundingClientRect(), css = window.getComputedStyle(node);
        var value = { rect: [n(rect.left), n(rect.top), n(rect.width), n(rect.height)],
          client: [n(node.clientWidth), n(node.clientHeight)], css: [css.width, css.height],
          transform: css.transform, position: [css.position, css.top, css.bottom], display: css.display };
        if (typeof node.getBBox === 'function') {
          try { var box = node.getBBox(); value.svg = [n(box.x), n(box.y), n(box.width), n(box.height)]; }
          catch (svgError) { value.svgError = String(svgError.message || svgError).slice(0,80); }
        }
        if (node.tagName === 'CANVAS') value.pixels = [node.width, node.height];
        if (id === 'mapProfileScroll') value.scroll = [n(node.scrollLeft), n(node.scrollWidth), n(node.scrollHeight)];
        nodes[id] = value;
      } catch (error) { nodes[id] = { error: String(error.message || error).slice(0,80) }; }
    });
    var mapRect = nodes.mapArea && nodes.mapArea.rect, heading = nodes.compassHdgReadout && nodes.compassHdgReadout.rect;
    return { scale: scale, viewport: [window.innerWidth, window.innerHeight], dpr: window.devicePixelRatio || 1,
      profileMode: window.gaProfileModePreference, paint: window.vpMapProfilePaintMetrics || null,
      headingPastMap: mapRect && heading ? n(heading[1] + heading[3] - mapRect[1] - mapRect[3]) : null, nodes: nodes };
  }
  var layoutDiagnosticTimer = null, layoutDiagnosticSequence = 0;
  function reportLayoutDiagnostic(stage) {
    var data = captureLayoutDiagnostic(), sequence = ++layoutDiagnosticSequence;
    report('info','layout-geometry',stage,'EFB layout snapshot ' + sequence,
      JSON.stringify({sequence:sequence,scale:data.scale,viewport:data.viewport,dpr:data.dpr,profileMode:data.profileMode,paint:data.paint,headingPastMap:data.headingPastMap}));
    // Bundle element measurements without exceeding the existing transport limit.
    var group = {};
    function flush() {
      if (!Object.keys(group).length) return;
      report('info','layout-element',stage,'EFB element group',JSON.stringify({sequence:sequence,nodes:group}));
      group = {};
    }
    Object.keys(data.nodes).forEach(function(id) {
      var next = Object.assign({},group); next[id] = data.nodes[id];
      if (JSON.stringify({sequence:sequence,nodes:next}).length > 760) flush();
      group[id] = data.nodes[id];
    });
    flush();
    return data;
  }
  function scheduleLayoutDiagnostic() {
    if (layoutDiagnosticTimer !== null) window.clearTimeout(layoutDiagnosticTimer);
    layoutDiagnosticTimer = window.setTimeout(function() {
      layoutDiagnosticTimer = null;
      if (!pollingClosed) reportLayoutDiagnostic('settled');
    }, 350);
  }
  window.gaEfbLayoutDiagnostic = captureLayoutDiagnostic;
  function boot(stage, message, error) {
    if (typeof window.__gaEfbBoot === 'function') window.__gaEfbBoot(stage, message, error);
    else report(error ? 'error' : 'info', 'boot', stage, message);
  }
  function etaText(distanceNm, gsKts) {
    if (!(distanceNm >= 0) || !(gsKts > 1)) return '--:--';
    return window.GADisplayClock.eta(distanceNm / gsKts * 60);
  }
  function durationText(distanceNm, gsKts) {
    if (!(distanceNm >= 0) || !(gsKts > 1)) return '--';
    var minutes = Math.round(distanceNm / gsKts * 60);
    return minutes < 60 ? minutes + ' MIN' : Math.floor(minutes / 60) + ':' + pad2(minutes % 60) + ' H';
  }

  function readPreferences() {
    var source = {};
    var normalized;
    try { source = JSON.parse(localStorage.getItem(PREFERENCES_KEY) || '{}'); }
    catch (_) { source = {}; }
    normalized = API.normalizePreferences(source);
    normalized.theme = 'classic';
    normalized.profileMode = ['AUTO','ROUTE','HDG'].indexOf(source.profileMode) >= 0 ? source.profileMode : 'AUTO';
    var legacyScale = clamp(Number(source.fontScale) || 1, 0.5, 3);
    normalized.fontScale2d = clamp(Number(source.fontScale2d) || legacyScale, 0.5, 3);
    normalized.fontScaleVr = clamp(Number(source.fontScaleVr) || legacyScale, 0.5, 3);
    normalized.fontScale = normalized[displayMode === 'vr' ? 'fontScaleVr' : 'fontScale2d'];
    return normalized;
  }

  function savePreferences() {
    preferences.profileMode = window.gaProfileModePreference || preferences.profileMode || 'AUTO';
    try { localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences)); } catch (_) {}
  }

  function displaySettingsRequest(command) {
    var init = { cache: 'no-store' };
    if (command) {
      init.method = 'POST'; init.headers = { 'Content-Type': 'application/json' };
      init.body = JSON.stringify(command);
    }
    return window.GATrackerCockpitSessionClient.requestJson(fetch, '/api/v1/display/settings', init, 5000).then(function (result) {
      if (!result.response.ok || !result.body || !result.body.display) throw new Error('display_settings_unavailable');
      return result.body.display;
    });
  }


  var uiPreferenceKeys = ['telemetry','currentInfo','nextLeg','routeProgress','compass','lowFps','autoZoom','zoomControl','terrainAvoid','magentaLine','favoriteAirports'];
  var uiPending = {}, uiSaving = false, uiRetry = null, uiLoading = false, uiRevision = -1;
  function applyUiPreferences(display) {
    var ui = display && display.ui;
    if (!ui || (typeof display.uiRevision === 'number' && display.uiRevision < uiRevision)) return;
    if (typeof display.uiRevision === 'number') uiRevision = display.uiRevision;
    var changed = false;
    uiPreferenceKeys.forEach(function(key) {
      if (typeof ui[key] !== 'boolean' || Object.prototype.hasOwnProperty.call(uiPending,key)) return;
      if (window.mapHints[key] === ui[key]) return;
      window.mapHints[key] = ui[key];
      try { localStorage.setItem('ga_map_hint_' + key, String(ui[key])); } catch (_) {}
      window.gaMapDisplayAdapter.apply(key); changed = true;
    });
    if (typeof ui.clockSkin === 'string' && !Object.prototype.hasOwnProperty.call(uiPending,'clockSkin') && window.GAClockSkins) window.GAClockSkins.select(ui.clockSkin, false);
    // UI language comes from the tracker (set in the desktop app); the EFB never writes it.
    if ((ui.language === 'de' || ui.language === 'en') && window.GAI18n && window.GAI18n.getLanguage() !== ui.language) window.GAI18n.setLanguage(ui.language);
    var media = window.gaMediaPlayerClient;
    if (media && media.applyPreferences) {
      var mediaPatch = {};
      if (typeof ui.mediaEnabled === 'boolean' && !Object.prototype.hasOwnProperty.call(uiPending,'mediaEnabled')) mediaPatch.enabled = ui.mediaEnabled;
      if (typeof ui.mediaSkin === 'string' && !Object.prototype.hasOwnProperty.call(uiPending,'mediaSkin')) mediaPatch.skin = ui.mediaSkin;
      var instanceScales = ui.mediaScales && ui.mediaScales[mediaInstance()];
      if (instanceScales && !Object.prototype.hasOwnProperty.call(uiPending,'mediaScales')) mediaPatch.scales = instanceScales;
      media.applyPreferences(mediaPatch);
    }
    [['clockSource','source'],['clockZone','zone']].forEach(function(item) {
      if (typeof ui[item[0]] !== 'string' || Object.prototype.hasOwnProperty.call(uiPending,item[0])) return;
      if (window.GADisplayClock.settings()[item[1]] === ui[item[0]]) return;
      var patch = {}; patch[item[1]] = ui[item[0]]; window.GADisplayClock.set(patch, false);
    });
    ['profileVisible','toolbarCollapsed'].forEach(function(key) {
      if (typeof ui[key] !== 'boolean' || Object.prototype.hasOwnProperty.call(uiPending,key) || preferences[key] === ui[key]) return;
      preferences[key] = ui[key]; changed = true;
    });
    if (['AUTO','ROUTE','HDG'].indexOf(ui.profileMode) >= 0 && !Object.prototype.hasOwnProperty.call(uiPending,'profileMode') && window.gaProfileModePreference !== ui.profileMode) {
      window.gaProfileModePreference = ui.profileMode; changed = true;
    }
    [['profileAltitudeFt','ga_perf_alt','altMapInput'],['profileRateFpm','ga_perf_rate','rateMapInput']].forEach(function(item) {
      var key = item[0], value = ui[key];
      if (typeof value !== 'number' || Object.prototype.hasOwnProperty.call(uiPending,key)) return;
      var stored = null; try { stored = localStorage.getItem(item[1]); } catch (_) {}
      if (Number(stored) === value && Number(byId(item[2]).textContent) === value) return;
      try { localStorage.setItem(item[1], String(value)); } catch (_) {}
      presentation.setText(byId(item[2]), String(value));
      if (key === 'profileRateFpm') { vpClimbRate = value; vpDescentRate = value; }
      changed = true;
    });
    if (changed) {
      if (window.throttledRenderProfiles) window.throttledRenderProfiles();
      document.body.classList.toggle('profile-hidden', !preferences.profileVisible);
      syncProfileButton(); syncToolbarLayout(); savePreferences();
      refreshMapHintMenuUi(); renderProfile();
      if (map) map.invalidateSize(false);
    }
  }
  function retryUiPreferences() {
    if (uiRetry !== null || pollingClosed) return;
    uiRetry = window.setTimeout(function() { uiRetry = null; flushUiPreferences(); }, 4000);
  }
  function flushUiPreferences() {
    if (uiSaving || uiLoading || !Object.keys(uiPending).length) return;
    var sent = Object.assign({}, uiPending);
    uiSaving = true;
    displaySettingsRequest({ui: sent}).then(function(display) {
      Object.keys(sent).forEach(function(key) { if (uiPending[key] === sent[key]) delete uiPending[key]; });
      applyUiPreferences(display);
      uiSaving = false; flushUiPreferences();
    }).catch(function() { uiSaving = false; retryUiPreferences(); });
  }
  function queueUiPreference(key, value) { uiPending[key] = value; flushUiPreferences(); }
  window.gaPersistMapHintSetting = function(key, value) {
    if (uiPreferenceKeys.indexOf(key) >= 0) queueUiPreference(key, value);
  };
  window.gaPersistDisplayClockSetting = queueUiPreference;
  window.gaPersistMediaSetting = function(key, value) {
    if (key === 'mediaEnabled' || key === 'mediaSkin') queueUiPreference(key, value);
  };
  // Zoom belongs to this view only: tablet, popout and toolbar, each in 2D or VR.
  function mediaInstance() { return hostSurface + '-' + displayMode; }
  window.gaPersistMediaScale = function(skin, value) {
    if (['winamp','ipod','watch'].indexOf(skin) < 0 || typeof value !== 'number') return;
    // Fresh object per change, so a zoom during a running save stays pending.
    var instance = mediaInstance(), scales = Object.assign({}, uiPending.mediaScales);
    scales[instance] = Object.assign({}, scales[instance]); scales[instance][skin] = value;
    queueUiPreference('mediaScales', scales);
  };
  window.gaPersistProfileSetting = function(key, value) {
    if (key === 'profileAltitudeFt' || key === 'profileRateFpm') queueUiPreference(key, value);
  };
  // Weather/Höhenband choices of the shared map and profile code live only in localStorage, which the
  // simulator web view loses on restart. Changes are mirrored to the tracker (same list as
  // tracker-efb-display-settings.js UI_STORAGE_KEYS); the tracker seeds them into the page on the next load.
  var uiStorageKeys = ['ga_show_clouds','ga_weather_source','ga_weather_render_mode','ga_profile_faint_cloud_contours',
    'ga_profile_weather_timeline','ga_profile_weather_markers','ga_show_isobars','ga_show_wind_components',
    'ga_map_hint_weather','ga_map_hint_windBarbs','ga_map_hint_cloudFields','ga_map_hint_vfrIndex','ga_map_hint_metarAll',
    'ga_radar_active','ga_satellite_clouds_enabled','ga_satellite_clouds_mode','ga_map_weather_sat_radar_linked',
    'ga_map_weather_source','ga_vfr_index_model'];
  var uiStorageSeen = null, uiStorageTimer = null, uiStorageAtLoad = null;
  function readUiStorage() {
    var result = {};
    uiStorageKeys.forEach(function(key) {
      var value = null; try { value = localStorage.getItem(key); } catch (_) {}
      if (typeof value === 'string' && /^[A-Za-z0-9_.-]{1,32}$/.test(value)) result[key] = value;
    });
    return result;
  }
  function watchUiStorage() {
    var current = readUiStorage(), patch = null;
    Object.keys(current).forEach(function(key) {
      if (uiStorageSeen && uiStorageSeen[key] === current[key]) return;
      if (!patch) patch = {};
      patch[key] = current[key];
    });
    uiStorageSeen = current;
    // Fresh object per change, so a change during a running save stays pending.
    if (patch) queueUiPreference('storage', Object.assign({}, uiPending.storage, patch));
  }
  function loadUiPreferences() {
    var seed = {profileVisible: preferences.profileVisible, toolbarCollapsed: preferences.toolbarCollapsed, profileMode: window.gaProfileModePreference || 'AUTO'};
    var storageSeed = readUiStorage();
    if (!uiStorageAtLoad) uiStorageAtLoad = storageSeed;
    if (Object.keys(storageSeed).length) seed.storage = storageSeed;
    uiPreferenceKeys.forEach(function(key) { seed[key] = window.isMapHintEnabled(key); });
    var clockSettings = window.GADisplayClock.settings();
    seed.clockSource = clockSettings.source; seed.clockZone = clockSettings.zone;
    if (window.GAClockSkins) seed.clockSkin = window.GAClockSkins.selected();
    if (window.gaMediaPlayerClient && window.gaMediaPlayerClient.preferences) {
      var mediaPreferences = window.gaMediaPlayerClient.preferences();
      seed.mediaEnabled = mediaPreferences.enabled; seed.mediaSkin = mediaPreferences.skin;
    }
    uiLoading = true;
    displaySettingsRequest({initializeUi: seed}).then(function(display) {
      applyUiPreferences(display); uiLoading = false; flushUiPreferences();
      if (uiStorageTimer === null && !pollingClosed) {
        // Only what changed in this view since loading is sent. Comparing with the tracker instead would
        // write this page's old values over a newer choice made in another view (tablet, toolbar).
        uiStorageSeen = uiStorageAtLoad;
        watchUiStorage();
        uiStorageTimer = window.setInterval(watchUiStorage, 2000);
        // Save a switched button at once: the simulator may end the view before the next check.
        document.addEventListener('click', function() { if (!pollingClosed) window.setTimeout(watchUiStorage, 0); });
      }
    }).catch(function() {
      uiLoading = false;
      if (!pollingClosed) window.setTimeout(loadUiPreferences, 4000);
    });
  }

  function retryDisplaySettings() {
    if (displaySettingsRetry !== null || pollingClosed) return;
    displaySettingsRetry = window.setTimeout(function () {
      displaySettingsRetry = null;
      if (pollingClosed) return;
      if (displaySettingsReady) flushDisplaySettings(); else loadDisplaySettings();
    }, 4000);
  }

  function loadDisplaySettings() {
    if (displaySettingsLoading || displaySettingsReady) return;
    displaySettingsLoading = true;
    displaySettingsRequest().then(function (display) {
      if (display.configured === false || display.uiScaleVersion !== 1) return displaySettingsRequest({ initialize: {
        fontScale2d: preferences.fontScale2d, fontScaleVr: preferences.fontScaleVr
      } });
      return display;
    }).then(function (display) {
      ['2d', 'vr'].forEach(function (mode) {
        var key = mode === 'vr' ? 'fontScaleVr' : 'fontScale2d';
        if (!Object.prototype.hasOwnProperty.call(displaySettingsPending, mode)) preferences[key] = clamp(Number(display[key]) || 1, 0.5, 3);
      });
      displaySettingsReady = true;
      preferences.fontScale = preferences[displayMode === 'vr' ? 'fontScaleVr' : 'fontScale2d'];
      savePreferences(); applyEfbFontScale(); flushDisplaySettings();
    }).catch(function () {
      report('warn', 'display-settings', 'load', 'Schriftwahl lokal zwischengespeichert; Tracker-Konfiguration noch nicht erreichbar');
      retryDisplaySettings();
    }).then(function () { displaySettingsLoading = false; });
  }

  function flushDisplaySettings() {
    if (!displaySettingsReady || displaySettingsSaving) return;
    var modes = Object.keys(displaySettingsPending);
    if (!modes.length) return;
    var mode = modes[0], value = displaySettingsPending[mode];
    delete displaySettingsPending[mode];
    displaySettingsSaving = true;
    displaySettingsRequest({ mode: mode, fontScale: value }).then(function () {
      displaySettingsSaving = false; flushDisplaySettings();
    }).catch(function () {
      if (!Object.prototype.hasOwnProperty.call(displaySettingsPending, mode)) displaySettingsPending[mode] = value;
      displaySettingsSaving = false;
      report('warn', 'display-settings', 'save', 'Schriftwahl lokal zwischengespeichert; Speichern im Tracker wird wiederholt');
      retryDisplaySettings();
    });
  }

  function setDisplayMode(vr, surface) {
    var mode = vr ? 'vr' : '2d';
    var nextSurface = surface == null ? hostSurface : window.GAEfbUiScale.normalizeSurface(surface);
    if (mode === displayMode && nextSurface === hostSurface) return;
    hostSurface = nextSurface;
    displayMode = mode;
    preferences.fontScale = preferences[mode === 'vr' ? 'fontScaleVr' : 'fontScale2d'];
    savePreferences(); applyEfbFontScale();
    report('info', 'display-mode', mode, 'Gespeicherte Schriftgroesse automatisch angewendet');
  }

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.type !== 'ga-efb-display-mode' || typeof data.vr !== 'boolean') return;
    if (!window.__gaEfbChannel || data.channel !== window.__gaEfbChannel || window.parent === window) return;
    if (event.source != null && event.source !== window.parent) return;
    if (event.source == null && event.origin !== 'null' && !/^coui:\/\//.test(event.origin || '')) return;
    if (data.surface != null && ['physical', 'popout', 'toolbar', 'unknown'].indexOf(data.surface) < 0) return;
    setDisplayMode(data.vr, data.surface);
  });

  function readInfoBoxState() {
    var result = {};
    ['liveTelemetryBox', 'liveCurrentBox', 'liveNextWpBox'].forEach(function (id) {
      result[id] = { hidden: false, top: '', left: '', min: false };
    });
    try {
      var source = JSON.parse(localStorage.getItem(INFO_BOX_STORAGE_KEY) || '{}');
      Object.keys(result).forEach(function (id) {
        var item = source && source[id];
        if (!item || typeof item !== 'object') return;
        result[id].hidden = item.hidden === true;
        result[id].top = typeof item.top === 'string' ? item.top : '';
        result[id].left = typeof item.left === 'string' ? item.left : '';
        result[id].min = item.min === true;
      });
    } catch (_) {}
    return result;
  }

  function saveInfoBoxState() {
    try { localStorage.setItem(INFO_BOX_STORAGE_KEY, JSON.stringify(infoBoxState)); } catch (_) {}
  }

  function infoBoxVisible(id) {
    return window.isMapHintEnabled(infoBoxHintKey(id));
  }

  function updateInfoRestoreButton() { refreshMapHintMenuUi(); }

  var telemetryRetained = false;
  function setInfoBoxAvailability(id, available) {
    var node = byId(id);
    presentation.setStyle(node, 'display', available && infoBoxVisible(id) ? 'block' : 'none');
  }

  function resetInfoBoxPosition(node) {
    if (!node || !infoBoxState[node.id]) return;
    infoBoxState[node.id].top = '';
    infoBoxState[node.id].left = '';
    saveInfoBoxState();
    node.classList.remove('tele-dragged');
    var defaults = {
      liveTelemetryBox: { top: '10px', left: '50%', transform: 'translateX(-50%)' },
      liveCurrentBox: { top: '10px', left: 'calc(50% - 230px)', transform: 'none' },
      liveNextWpBox: { top: '10px', left: 'calc(50% + 128px)', transform: 'none' }
    };
    var initial = defaults[node.id];
    if (initial) {
      node.style.top = initial.top;
      node.style.left = initial.left;
      node.style.right = 'auto';
      node.style.transform = initial.transform;
    }
  }

  function infoBoxToggleTarget(target) {
    for (var el = target; el && el.nodeType === 1; el = el.parentElement) {
      var tag = String(el.tagName || '').toUpperCase();
      if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'SELECT') return false;
      if (el.classList && el.classList.contains('ga-radio-value')) return false;
      if (el.getAttribute && el.getAttribute('data-radio-value') != null) return false;
      if (el.classList && el.classList.contains('telemetry-box')) break;
    }
    return true;
  }

  function toggleInfoBoxMinimized(node) {
    var minimized = !node.classList.contains('ga-info-min');
    node.classList.toggle('ga-info-min', minimized);
    if (infoBoxState[node.id]) {
      infoBoxState[node.id].min = minimized;
      saveInfoBoxState();
    }
    if (window.GAEfbFloatingLayout && typeof window.GAEfbFloatingLayout.refresh === 'function') window.GAEfbFloatingLayout.refresh();
  }

  function tagInfoBoxParts(node) {
    function addClass(el, name) { if (el && el.classList) el.classList.add(name); }
    if (node.id === 'liveTelemetryBox') {
      Array.prototype.forEach.call(node.children, function (row) {
        if (row.querySelector('#teleVS')) addClass(row, 'ga-ib-vs');
        addClass(row.firstElementChild, 'ga-ib-label');
      });
      return;
    }
    if (node.id === 'liveCurrentBox') {
      addClass(node.firstElementChild, 'ga-ib-head');
      var freq = byId('currentFreqValue');
      if (freq && freq.parentElement) addClass(freq.parentElement.firstElementChild, 'ga-ib-label');
      return;
    }
    if (node.id === 'liveNextWpBox') {
      var head = node.firstElementChild;
      addClass(head && head.firstElementChild, 'ga-ib-head');
      ['nextWpCourse', 'nextWpDist'].forEach(function (id) {
        var value = byId(id);
        var row = value;
        while (row && row.parentElement && row.parentElement !== node) row = row.parentElement;
        if (row) addClass(row.firstElementChild, 'ga-ib-label');
      });
    }
  }

  function bindInfoBoxDrag(node) {
    if (!node || node.getAttribute('data-ga-drag-bound') === '1') return;
    node.setAttribute('data-ga-drag-bound', '1');
    var saved = infoBoxState[node.id];
    tagInfoBoxParts(node);
    if (saved && saved.min) node.classList.add('ga-info-min');
    if (saved && saved.top && saved.left) {
      node.style.top = saved.top;
      node.style.left = saved.left;
      node.style.right = 'auto';
      node.style.transform = 'none';
      node.classList.add('tele-dragged');
    }
    var dragging = false;
    var moved = false;
    var toggleCandidate = false;
    var startX = 0;
    var startY = 0;
    var startTop = 0;
    var startLeft = 0;
    function eventPoint(event) {
      var source = event && event.touches && event.touches.length ? event.touches[0] : event;
      return source ? { x: Number(source.clientX) || 0, y: Number(source.clientY) || 0 } : null;
    }
    function begin(event) {
      if (event.target && event.target.closest && event.target.closest('button')) return;
      if (event.button != null && event.button !== 0) return;
      var point = eventPoint(event);
      if (!point) return;
      if (event.preventDefault) event.preventDefault();
      if (event.stopPropagation) event.stopPropagation();
      dragging = true;
      moved = false;
      toggleCandidate = infoBoxToggleTarget(event.target);
      startX = point.x;
      startY = point.y;
      startTop = node.offsetTop;
      startLeft = node.offsetLeft;
      node.classList.add('tele-dragging');
      try { if (event.pointerId != null && node.setPointerCapture) node.setPointerCapture(event.pointerId); } catch (_) {}
    }
    function move(event) {
      if (!dragging) return;
      var point = eventPoint(event);
      if (!point) return;
      if (event.preventDefault) event.preventDefault();
      if (event.stopPropagation) event.stopPropagation();
      if (!moved && Math.abs(point.x - startX) < 4 && Math.abs(point.y - startY) < 4) return;
      moved = true;
      var parent = node.parentElement;
      var maxLeft = Math.max(5, parent.clientWidth - node.offsetWidth - 5);
      var maxTop = Math.max(5, parent.clientHeight - node.offsetHeight - 5);
      var left = clamp(startLeft + window.GAEfbUiScale.delta(point.x - startX), 5, maxLeft);
      var top = clamp(startTop + window.GAEfbUiScale.delta(point.y - startY), 5, maxTop);
      node.style.top = Math.round(top) + 'px';
      node.style.left = Math.round(left) + 'px';
      node.style.right = 'auto';
      node.style.transform = 'none';
      node.classList.add('tele-dragged');
    }
    function end(event) {
      if (!dragging) return;
      dragging = false;
      node.classList.remove('tele-dragging');
      if (!moved) {
        // A plain click (no drag, not on a button or frequency) toggles the compact view.
        if (toggleCandidate) toggleInfoBoxMinimized(node);
        try { if (event && event.pointerId != null && node.releasePointerCapture) node.releasePointerCapture(event.pointerId); } catch (_) {}
        return;
      }
      if (infoBoxState[node.id]) {
        infoBoxState[node.id].top = node.style.top;
        infoBoxState[node.id].left = node.style.left;
        saveInfoBoxState();
      }
      try { if (event && event.pointerId != null && node.releasePointerCapture) node.releasePointerCapture(event.pointerId); } catch (_) {}
    }
    if (window.PointerEvent) {
      node.addEventListener('pointerdown', begin, false);
      node.addEventListener('pointermove', move, false);
      node.addEventListener('pointerup', end, false);
      node.addEventListener('pointercancel', end, false);
    } else {
      node.addEventListener('mousedown', begin, false);
      window.addEventListener('mousemove', move, false);
      window.addEventListener('mouseup', end, false);
      node.addEventListener('touchstart', begin, false);
      window.addEventListener('touchmove', move, false);
      window.addEventListener('touchend', end, false);
    }
    node.addEventListener('dblclick', function (event) {
      if (event.target && event.target.closest && event.target.closest('button')) return;
      resetInfoBoxPosition(node);
    });
  }

  function setupInfoBoxes() {
    Object.keys(infoBoxState).forEach(function (id) {
      var node = byId(id);
      if (!node) return;
      bindInfoBoxDrag(node);
    });
    updateInfoRestoreButton();
  }

  function coherentText(value) {
    var text=String(value == null ? '' : value);
    return text.normalize ? text.normalize('NFC') : text;
  }

  function drawerEscape(value) {
    return coherentText(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function nodeInsideSvg(node) {
    var current = node && node.parentNode;
    while (current && current !== document.body) {
      if (String(current.nodeName || '').toLowerCase() === 'svg') return true;
      current = current.parentNode;
    }
    return false;
  }

  function normalizeCoherentGlyphs(root) {
    if (!root) return;
    var nodes = root.querySelectorAll ? root.querySelectorAll('*') : [];
    var elements = root.nodeType === 1 ? [root] : [];
    for (var index = 0; index < nodes.length; index += 1) elements.push(nodes[index]);
    elements.forEach(function (element) {
      var tag = String(element.nodeName || '').toUpperCase();
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'SVG' || nodeInsideSvg(element)) return;
      for (var child = element.firstChild; child; child = child.nextSibling) {
        if (child.nodeType !== 3 || !child.nodeValue) continue;
        // Shared UI labels and symbols must survive intact. Dynamic tracker
        // messages use coherentText at their explicit rendering boundary.
        var normalized = child.nodeValue.normalize ? child.nodeValue.normalize('NFC') : child.nodeValue;
        if (normalized !== child.nodeValue) child.nodeValue = normalized;
      }
    });
  }

  function syncFontScaleControls() {
    var displayMenu = byId('mapHintsMenu');
    if (displayMenu) { displayMenu.style.width = '210px'; displayMenu.style.maxWidth = 'calc(100% - 16px)'; }
    var label = document.querySelector('.ga-efb-font-size-hint');
    var text = _hK('efb.uiSize', 'UI-Größe ({mode}): {percent}%', { mode: displayMode === 'vr' ? 'VR' : '2D', percent: Math.round(preferences.fontScale * 100) });
    if (label && label.textContent !== text) label.textContent = text;
    var reset = byId('gaEfbFontReset');
    var percent = Math.round(preferences.fontScale * 100) + ' %';
    if (reset && reset.textContent !== percent) reset.textContent = percent;
    if (byId('gaEfbFontSmaller')) byId('gaEfbFontSmaller').disabled = preferences.fontScale <= 0.5;
    if (byId('gaEfbFontLarger')) byId('gaEfbFontLarger').disabled = preferences.fontScale >= 3;
  }

  function applyEfbFontScale() {
    syncFontScaleControls();
    window.GAEfbUiScale.apply(preferences.fontScale, hostSurface, displayMode === 'vr');
    document.body.setAttribute('data-ga-efb-font-scale', String(Math.round(preferences.fontScale * 100)));
    positionAirspaceBanner();
  }

  function setEfbFontScale(value) {
    if (layoutDiagnosticTimer === null) reportLayoutDiagnostic('before-scale');
    preferences.fontScale = clamp(Math.round((Number(value) || 1) * 10) / 10, 0.5, 3);
    preferences[displayMode === 'vr' ? 'fontScaleVr' : 'fontScale2d'] = preferences.fontScale;
    displaySettingsPending[displayMode] = preferences.fontScale;
    savePreferences();
    applyEfbFontScale();
    if (displaySettingsReady) flushDisplaySettings(); else loadDisplaySettings();
    report('info', 'font-scale', String(Math.round(preferences.fontScale * 100)), 'EFB-Schriftgroesse aktualisiert');
  }

  function setupEfbUiCompatibility() {
    normalizeCoherentGlyphs(document.body);
    applyEfbFontScale();
    if (typeof window.MutationObserver !== 'function' || efbUiObserver) return;
    efbUiObserver = new window.MutationObserver(function (mutations) {
      var hasTextContent = mutations.some(function (mutation) {
        for (var index = 0; index < mutation.addedNodes.length; index += 1) {
          var node = mutation.addedNodes[index];
          if (node.nodeType === 3 && String(node.nodeValue || '').trim()) return true;
          if (node.nodeType === 1 && String(node.textContent || '').trim()) return true;
        }
        return false;
      });
      // Normalize glyphs before paint; new elements inherit the root transform immediately.
      if (hasTextContent) {
        mutations.forEach(function (mutation) {
          for (var index = 0; index < mutation.addedNodes.length; index += 1) {
            var node = mutation.addedNodes[index];
            if (node.nodeType === 1) normalizeCoherentGlyphs(node);
            else if (node.nodeType === 3 && node.nodeValue && node.nodeValue.normalize && !nodeInsideSvg(node)) {
              var normalized = node.nodeValue.normalize('NFC');
              if (node.nodeValue !== normalized) node.nodeValue = normalized;
            }
          }
        });
        // Text inherits the existing root scale. Telemetry must not reapply
        // the complete layout every time a label changes.
      }
    });
    efbUiObserver.observe(document.body, { childList: true, subtree: true });
  }

  function requestMissionIntent(intent, payload) {
    if (intent === 'abort_mission') {
      var confirmed = false;
      try {
        var prompt = window.GAMissionControlUiCore && typeof window.GAMissionControlUiCore.abortConfirmation === 'function'
          ? window.GAMissionControlUiCore.abortConfirmation()
          : 'Mission wirklich abbrechen?';
        confirmed = window.confirm(prompt);
      } catch (_) {}
      if (!confirmed) return Promise.resolve(false);
    }
    return submitMissionIntent(intent, payload);
  }

  var missionIntentQueue = null;
  var missionResponseEpoch = 0;
  function submitMissionIntent(intent, payload) {
    if (!missionIntentQueue) missionIntentQueue = window.GAMissionControlUiCore.createIntentQueue(function () {
      missionIntentPending = missionIntentQueue.size() > 0;
      renderCargoManager();
      renderMissionToolbar(missionSnapshot);
    });
    var control = missionSnapshot && missionSnapshot.control;
    if (!control) return Promise.resolve(false);
    var runId = control.runId;
    var missionId = control.missionId;
    var data = payload || {};
    var queuedAt = Date.now();
    var key = [missionId, runId, intent, data.itemId || '', data.action || ''].join('|');
    var execute = function (value) {
      var current = missionSnapshot && missionSnapshot.control;
      if (!current || current.runId !== runId || current.missionId !== missionId) return false;
      return executeMissionIntent(intent, value, queuedAt);
    };
    // This host and the intent adapter ship together in the same tracker build.
    var batch = intent === 'set_manifest_item' && data.itemId
      && ['prepare', 'boarding', 'boarded', 'end_unloading', 'end_ready', 'on_task'].includes(control.phase)
      ? { group: [missionId, runId, control.phase].join('|'), value: data,
          execute: function (items) { return execute({ items: items }); } } : null;
    return missionIntentQueue.enqueue(key, data.itemId, function () { return execute(data); }, batch);
  }

  function executeMissionIntent(intent, payload, queuedAt) {
    var client = window.gaCockpitSessionClient;
    var control = missionSnapshot && missionSnapshot.control;
    if (!client || typeof client.submitIntent !== 'function' || !control) return Promise.resolve(false);
    missionIntentPending = true;
    window.gaMissionControlIntentPending = true;
    var pendingPresentation = window.GAMissionControlUiCore && typeof window.GAMissionControlUiCore.formatIntentResult === 'function'
      ? window.GAMissionControlUiCore.formatIntentResult({ pending: true })
      : { tone: 'info', text: 'Tracker verarbeitet die Aktion ...' };
    missionIntentStatus = pendingPresentation.text;
    missionIntentTone = pendingPresentation.tone;
    window.gaMissionControlIntentStatus = pendingPresentation;
    renderSideDrawer(true);
    renderCargoManager();
    renderMissionActionBanner(missionSnapshot);
    renderMissionToolbar(missionSnapshot);
    var commandId = 'efb-intent-' + String(intent || 'action').replace(/[^a-z0-9_-]/gi, '-') + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    var opensCargoAfterBoarding = intent === 'start_boarding';
    var intentSentAt = Date.now();
    report('info', 'mission-intent-send', intent, 'Missionsaktion gesendet', commandId + ' queueMs=' + (Date.now() - (queuedAt || Date.now())));
    return client.submitIntent({
      commandId: commandId,
      intent: intent,
      missionId: control.missionId,
      runId: control.runId,
      expectedRevision: Number(control.authorityRevision || 0),
      payload: intent === 'activate_cloud_mission' ? Object.assign({}, payload || {}, { cloudUpdatedAt: missionSnapshot.updatedAt || control.updatedAt }) : (payload || {})
    }).then(function (result) {
      var presentation = window.GAMissionControlUiCore && typeof window.GAMissionControlUiCore.formatIntentResult === 'function'
        ? window.GAMissionControlUiCore.formatIntentResult(result)
        : { tone: result && result.ok === true ? 'good' : 'danger', text: result && result.ok === true ? 'Aktion bestaetigt.' : 'Aktion abgelehnt.' };
      missionIntentStatus = presentation.text;
      missionIntentTone = presentation.tone;
      report(result && result.ok ? 'info' : 'warn', 'mission-intent-result', intent, presentation.text, result && result.error || '');
      // Passenger questions have no cargo or banner status line; answer in the PAX window.
      if (!(result && result.ok === true) && /^pax_/.test(String(intent || '')) && byId('paxVoiceText')) {
        byId('paxVoiceText').textContent = presentation.text;
        paxWidgetTextKey = '';
      }
      var finalize = function () {
        var ok = result && result.ok === true;
        // Mirror the App flow for the device that started boarding.  Opening
        // the manager is a local presentation choice; all cargo mutations
        // continue to use the authoritative tracker intent path.
        if (ok && opensCargoAfterBoarding && !(missionSnapshot && missionSnapshot.control && missionSnapshot.control.cargoWindowCloseId)) openCargoManager(true);
        return ok;
      };
      var responseEpoch = ++missionResponseEpoch;
      report('info', 'mission-intent-timing', intent, 'Tracker-Antwort empfangen', commandId + ' elapsedMs=' + (Date.now() - intentSentAt));
      if (result && result.missionSnapshot) {
        renderMissionPayload(result.missionSnapshot);
      } else {
        // Compatibility with older hosts: reconcile in the background. A slow
        // presentation GET must not hold subsequent validated commands hostage.
        fetchJson('/api/v1/mission', 5000).then(function (envelope) {
          if (responseEpoch === missionResponseEpoch) renderMissionPayload(safePayload(envelope));
        }).catch(function () {});
      }
      return finalize();
    }).catch(function (error) {
      var presentation = window.GAMissionControlUiCore && typeof window.GAMissionControlUiCore.formatIntentResult === 'function'
        ? window.GAMissionControlUiCore.formatIntentResult({ ok: false, error: error && error.message || 'mission_intent_failed' })
        : { tone: 'danger', text: 'Tracker-Aktion fehlgeschlagen.' };
      missionIntentStatus = presentation.text;
      missionIntentTone = presentation.tone;
      return false;
    }).then(function (ok) {
      missionIntentPending = false;
      window.gaMissionControlIntentPending = false;
      window.gaMissionControlIntentStatus = {text:missionIntentStatus,tone:missionIntentTone};
      renderSideDrawer(true);
      renderCargoManager();
      renderMissionActionBanner(missionSnapshot);
      renderMissionToolbar(missionSnapshot);
      return ok;
    });
  }

  function cargoStatusLabel(value) {
    var labels = {
      pending: 'offen',
      loaded: 'an Bord',
      unloaded: 'entladen',
      handed_off: 'übergeben',
      dropped: 'abgeworfen',
      lost: 'verloren'
    };
    return labels[String(value || '').toLowerCase()] || String(value || 'offen');
  }

  function cargoTypeLabel(item) {
    if (item && item.itemType === 'passenger') return 'PAX';
    if (item && (item.itemType === 'equipment' || item.persistentEquipment === true)) return 'Ausrüstung';
    return 'Fracht';
  }

  function cargoBlockerLabel(value) {
    var labels = {
      departure_manifest_incomplete: 'Pflichtladung für den Abflug noch offen',
      departure_signature_missing: 'Abflugmanifest noch nicht unterschrieben',
      boarding_not_confirmed: 'Boarding noch nicht bestätigt',
      load_not_confirmed: 'Verladung noch nicht bestätigt',
      pickup_manifest_incomplete: 'Pickup am Ziel noch offen',
      destination_unload_incomplete: 'Pflichtladung noch zu entladen',
      arrival_signature_missing: 'Ankunftsmanifest noch nicht unterschrieben',
      arrival_unload_not_confirmed: 'Entladung noch nicht bestätigt',
      compliance_inspection_active: 'Bordkontrolle noch aktiv',
      compliance_remediation_required: 'Beanstandung noch zu beheben',
      task_aborted: 'Auftrag wurde abgebrochen',
      cargo_failure: 'Ladungsschaden erkannt'
    };
    var key = String(value || '').toLowerCase();
    return labels[key] || key.replace(/_/g, ' ');
  }

  function cargoInteractionHint(phase) {
    var normalized = String(phase || '').toLowerCase();
    if (normalized === 'planned' && missionSnapshot && missionSnapshot.cloudPending === true) {
      return 'Mission zuerst ueber das Kartenbanner aus der Cloud beginnen. Danach gibt der Tracker die Verladung frei.';
    }
    if (normalized === 'planned') return 'Mission zuerst im Missionsmenü vorbereiten. Danach gibt der Tracker die Verladung frei.';
    if (normalized === 'boarded') return 'Die Verladung ist abgeschlossen. Starte die Mission im Missionsmenü.';
    if (/^(active|enroute|return_leg)$/.test(normalized)) {
      return 'Ladung ist während des Flugabschnitts gesperrt. Entladen wird erst nach erkannter Landung am Missionsziel und Stillstand freigegeben.';
    }
    if (normalized === 'on_task') return 'Der Tracker hat die Bodenaktion am Ziel noch nicht freigegeben. Position und Stillstand werden weiter geprüft.';
    if (normalized === 'closing') return 'Der Tracker schließt die Mission gerade ab. Ladungsaktionen sind gesperrt.';
    return 'Im aktuellen Tracker-Missionsstand ist keine Ladungsaktion freigegeben.';
  }

  function cargoManagerItems(mission, control) {
    var manifest = mission && mission.manifest && typeof mission.manifest === 'object' ? mission.manifest : {};
    if (Array.isArray(manifest.items) && manifest.items.length) return manifest.items;
    return control && control.cargo && Array.isArray(control.cargo.items) ? control.cargo.items : [];
  }

  function cargoDateLabel(value) {
    var timestamp = Number(value || 0);
    if (!timestamp) return '--';
    try {
      return new Intl.DateTimeFormat('de-DE', {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
      }).format(new Date(timestamp));
    } catch (_) {
      return new Date(timestamp).toLocaleString();
    }
  }

  function projectedCargoModel(mission) {
    var model = mission && mission.ui && ['ga.mission-apt-ui.v1', 'ga.mission-poi-ui.v1'].includes(mission.ui.schema)
      && mission.ui.cargo && mission.ui.cargo.presentation === 'app-cargo-dialog-v1'
      ? mission.ui.cargo
      : null;
    if (model && model.afterSignatureAnimation && model.signature
        && Date.now() >= Number(model.signature.at) + 1600) return model.afterSignatureAnimation;
    return model;
  }

  function cargoActionAttributes(action, kind) {
    if (!action || action.disabled === true || !action.intent) return '';
    if (missionIntentPending && (action.intent !== 'set_manifest_item'
      || (missionIntentQueue && missionIntentQueue.pendingItemIds().indexOf(action.itemId) >= 0))) return '';
    var attributes = ' data-efb-cargo-action="' + drawerEscape(kind || 'intent') + '" data-mission-intent="'
      + drawerEscape(action.intent) + '"';
    if (action.followupIntent) attributes += ' data-mission-followup-intent="' + drawerEscape(action.followupIntent) + '"';
    if (kind === 'item') {
      attributes += ' data-mission-item-id="' + drawerEscape(action.itemId || '') + '" data-mission-item-action="'
        + drawerEscape(action.action || '') + '"';
    }
    return attributes;
  }

  function appCargoPayloadMarkup(payload, mode) {
    var source = payload && typeof payload === 'object' ? payload : {};
    var summary = source.summary && typeof source.summary === 'object' ? source.summary : null;
    var status = source.message
      ? '<div class="mission-cargo-payload-message ' + drawerEscape(source.className || 'is-warn') + '">'
        + drawerEscape(source.message) + '</div>'
      : '';
    if (!summary || !summary.adapter) return status;
    var pounds = function (value) {
      return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
        ? Math.round(Number(value))
        : '&mdash;';
    };
    var pilotLabel = drawerEscape(_hK('mission.payload.pilotWeight', 'Pilotengewicht'));
    var pilotWeight = pounds(summary.pilotWeightLbs);
    var pilotWarning = summary.pilotWeightWarning;
    if (pilotWarning) status += '<div class="mission-cargo-payload-message is-warn">'
      + drawerEscape(_hK(pilotWarning.key, pilotWarning.text)) + '</div>';
    if (summary.isPa24 === true) {
      return '<div class="mission-cargo-payload-summary is-pa24"><div class="mission-cargo-payload-metrics">'
        + '<span><small>Max. Gewicht</small><strong>' + pounds(summary.maximumWeightLbs) + ' lbs</strong></span>'
        + (pilotWeight === '&mdash;' ? '' : '<span><small>' + pilotLabel + '</small><strong>' + pilotWeight + ' lbs</strong></span>')
        + '<span><small>PAX</small><strong>' + pounds(summary.paxWeightLbs) + ' lbs</strong></span>'
        + '<span><small>Payload</small><strong>' + pounds(summary.cargoWeightLbs) + ' lbs</strong></span>'
        + '<span><small>Fuel</small><strong>' + pounds(summary.fuelWeightLbs) + ' lbs</strong></span>'
        + '<span class="is-half"><small>Gesamt</small><strong>' + pounds(summary.totalWeightLbs) + ' lbs</strong></span>'
        + '<span class="is-half"><small>Leer</small><strong>' + pounds(summary.emptyWeightLbs) + ' lbs</strong></span>'
        + '</div>' + status + '</div>';
    }
    var stationList = (Array.isArray(summary.stations) ? summary.stations : []).map(function (row) {
      var hasBase = row.baselineWeightLbs !== null && row.baselineWeightLbs !== undefined && row.baselineWeightLbs !== '';
      var hasExtra = row.missionExtraLbs !== null && row.missionExtraLbs !== undefined && row.missionExtraLbs !== '';
      var hasWeight = row.weightLbs !== null && row.weightLbs !== undefined && row.weightLbs !== '';
      var detail = hasBase && hasExtra && Number.isFinite(Number(row.baselineWeightLbs)) && Number.isFinite(Number(row.missionExtraLbs))
        ? ' (Basis ' + Math.round(Number(row.baselineWeightLbs)) + ' + ' + Math.round(Number(row.missionExtraLbs)) + ' lbs)'
        : '';
      return 'S' + Math.round(Number(row.index) || 0) + ': ' + (hasWeight && Number.isFinite(Number(row.weightLbs)) ? Math.round(Number(row.weightLbs)) : '-') + ' lbs' + detail;
    }).join(' &middot; ');
    var list = function (values) {
      return (Array.isArray(values) ? values : []).length ? values.map(function (value) { return 'S' + value; }).join('/') : '-';
    };
    return '<div class="mission-cargo-payload-summary">'
      + '<div>Sim aktuell: Gesamt ' + pounds(summary.totalWeightLbs) + ' lbs &middot; Leer ' + pounds(summary.emptyWeightLbs)
      + ' lbs &middot; Fuel ' + pounds(summary.fuelWeightLbs) + ' lbs</div>'
      + (pilotWeight === '&mdash;' ? '' : '<div>' + pilotLabel + ' ' + pilotWeight + ' lbs</div>')
      + '<div>Nutzlaststationen: ' + drawerEscape(summary.payloadStationCount || 0) + ' &middot; Verteilung: Copilot S'
      + drawerEscape(summary.copilotIndex || '-') + ' &middot; Ruecksitze ' + drawerEscape(list(summary.rearSeatIndices))
      + ' &middot; Cargo ' + drawerEscape(list(summary.cargoIndices)) + '</div>'
      + '<div>Mission-Plan (' + (mode === 'unload' ? 'Entladen' : 'Verladen') + '): Pax ' + pounds(summary.paxWeightLbs)
      + ' lbs &middot; Cargo ' + pounds(summary.cargoWeightLbs) + ' lbs &middot; Zusatz ' + pounds(summary.missionWeightLbs) + ' lbs</div>'
      + '<div>Stationen: ' + (stationList || '-') + '</div>' + status + '</div>';
  }

  function appCargoManagerMarkup(mission, model) {
    var signature = model.signature && typeof model.signature === 'object' ? model.signature : {};
    // Use the committed signature time on every interface, including remote signing.
    var signatureAt = Number(signature.at) || 0;
    var signatureAge = Date.now() - signatureAt;
    var signatureEndsAt = signature.signed === true && signatureAt > 0
      && signatureAge >= -5000 && signatureAge < 1600 ? signatureAt + 1600 : 0;
    if (signatureEndsAt !== cargoSignatureAnimationEndsAt) {
      if (cargoSignatureAnimationTimer) window.clearTimeout(cargoSignatureAnimationTimer);
      cargoSignatureAnimationTimer = 0;
      cargoSignatureAnimationEndsAt = signatureEndsAt;
      cargoSignatureAnimationScope = String(signature.scope || '');
      if (signatureEndsAt) cargoSignatureAnimationTimer = window.setTimeout(function () {
        cargoSignatureAnimationTimer = 0;
        renderCargoManager();
      }, Math.max(0, signatureEndsAt - Date.now()));
    }
    var localSignatureAnimation = signature.signed === true && signatureEndsAt > Date.now();
    var rows = (Array.isArray(model.items) ? model.items : []).map(function (item) {
      var action = item && item.action && typeof item.action === 'object' ? Object.assign({ itemId: item.id }, item.action) : null;
      var stationAction = item && item.stationAction && typeof item.stationAction === 'object'
        ? Object.assign({ itemId: item.id }, item.stationAction)
        : null;
      var canInteract = action && action.disabled !== true && action.intent;
      var queued = missionIntentQueue && missionIntentQueue.pendingItemIds().indexOf(item.id) >= 0;
      if (queued) canInteract = false;
      var rowClasses = String(item && item.rowClasses || '');
      var attributes = canInteract ? cargoActionAttributes(action, 'item') : '';
      if (queued) rowClasses = rowClasses.replace(/\bis-interactive\b/g, '').trim();
      var disabled = queued || action && action.disabled === true ? ' aria-disabled="true"' : '';
      var title = action && action.label ? ' title="' + drawerEscape(action.label) + '"' : '';
      var expiryDetail = item && item.equipmentDetail && item.equipmentDetail.kind === 'expiry'
        ? '<span class="mission-cargo-sheet-item-date">Gültig bis ' + drawerEscape(String(item.equipmentDetail.text || '')
          .replace(/^Ablaufdatum:\s*/, '').split(' \u00b7 ')[0]) + '</span>'
        : '';
      var stationButton = stationAction
        ? '<button type="button" class="mission-cargo-sheet-action"'
          + ((missionIntentPending || stationAction.disabled === true) ? ' disabled' : '')
          + cargoActionAttributes(stationAction, 'item') + '>' + drawerEscape(stationAction.label || '') + '</button>'
        : '';
      return '<tr class="' + drawerEscape(rowClasses) + '"' + disabled + attributes + title + '>'
        + '<td>' + drawerEscape(item.index || 0) + '</td>'
        + '<td><span>' + drawerEscape(item.label || item.id || '') + '</span>' + expiryDetail + '</td>'
        + '<td>' + drawerEscape(item.typeLabel || '') + '</td>'
        + '<td>' + drawerEscape(item.weightLbs || 0) + ' lbs</td>'
        + '<td><span class="mission-cargo-sheet-station">' + drawerEscape(item.station || '-') + '</span>' + stationButton + '</td>'
        + '<td><div class="mission-cargo-sheet-status"><span>' + drawerEscape(item.statusLabel || 'offen') + '</span>'
        + (action && action.label ? '<span class="mission-cargo-sheet-status-hint">' + drawerEscape(action.label) + '</span>' : '')
        + '</div></td></tr>';
    }).join('') || '<tr><td colspan="6">Keine Ladung für diese Mission.</td></tr>';
    var signatureDate = signature.signed ? cargoDateLabel(signature.at) : 'noch offen';
    var signatureState = localSignatureAnimation ? 'wird eingetragen'
      : (signature.signed ? 'Klick: Signatur löschen' : String(signature.stateText || ''));
    var signatureAction = signature.clickable === true && !localSignatureAnimation && !missionIntentPending
      ? {
          intent: signature.action || (signature.signed ? 'clear_manifest_signature' : 'sign_manifest'),
          disabled: false
        }
      : null;
    var signatureMarkup = signature.visible === true
      ? '<div class="mission-cargo-signature' + (signature.signed ? ' is-signed' : '')
        + (localSignatureAnimation ? ' is-animating' : '')
        + (signatureAction ? ' is-clickable' : '') + '"' + cargoActionAttributes(signatureAction, 'intent') + '>'
        + '<div class="mission-cargo-signature-line">' + (signature.signed
          ? '<span class="mission-cargo-signature-name">' + drawerEscape(signature.name || 'Tracker') + '</span>'
          : '&nbsp;') + '</div>'
        + '<div class="mission-cargo-signature-meta">Unterschrift Pilot &middot; ' + drawerEscape(signatureDate) + ' &middot; '
        + drawerEscape(signatureState) + '</div></div>'
      : '';
    var primary = model.actions && model.actions.primary ? Object.assign({}, model.actions.primary) : null;
    if (primary && localSignatureAnimation) {
      primary.intent = '';
      primary.action = '';
      primary.label = 'Unterschrift wird eingetragen ...';
      primary.disabled = true;
    }
    var secondary = model.actions && model.actions.secondary ? model.actions.secondary : null;
    function actionButton(action) {
      if (!action) return '';
      var localClose = action.action === 'close' && !action.intent;
      var attributes = localClose
        ? ' data-efb-cargo-action="close"'
        : cargoActionAttributes(action, 'intent');
      // Closing only hides the window locally, like the X; a pending tracker
      // intent must not lock it.
      return '<button type="button" class="' + drawerEscape(action.className || 'mission-cargo-primary') + '"'
        + (((missionIntentPending && !localClose) || action.disabled === true) ? ' disabled' : '') + attributes + '>'
        + drawerEscape(action.label || '') + '</button>';
    }
    var payload = appCargoPayloadMarkup(model.payload, model.mode);
    var intentStatus = missionIntentTone === 'danger' && missionIntentStatus
      ? '<div class="mission-cargo-summary ' + (/abgelehnt|fehlgeschlagen/i.test(missionIntentStatus) ? 'mission-cargo-error' : '') + '">'
        + drawerEscape(missionIntentStatus) + '</div>'
      : '';
    var compliance = model.compliance && model.compliance.active === true
      ? '<div class="mission-cargo-summary mission-cargo-compliance-summary">'
        + drawerEscape(model.compliance.message || 'Behördenkontrolle läuft.') + '</div>'
      : '';
    return (model.modeHint ? '<div class="mission-cargo-summary ' + drawerEscape(model.modeHintClassName || '') + '">' + drawerEscape(model.modeHint) + '</div>' : '')
      + intentStatus
      + compliance
      + '<div class="mission-cargo-copy">' + drawerEscape(model.copy || '') + '</div>'
      + '<div class="mission-cargo-clipboard"><div class="mission-cargo-sheet-title">Frachtgutliste</div>'
      + '<div class="mission-cargo-sheet-meta"><span><b>Flugzeug Kennung:</b> ' + drawerEscape(model.meta && model.meta.aircraft || 'N/A') + '</span>'
      + '<span><b>Pilot-ID:</b> ' + drawerEscape(model.meta && model.meta.pilot || 'Tracker') + '</span>'
      + '<span><b>Datum:</b> ' + drawerEscape(cargoDateLabel(model.meta && model.meta.dateAt)) + '</span></div>'
      + '<table class="mission-cargo-sheet-table"><thead><tr><th>#</th><th>Position</th><th>Typ</th><th>Gewicht</th><th>Station</th><th>Status</th></tr></thead>'
      + '<tbody>' + rows + '</tbody></table>' + signatureMarkup + '</div>'
      + payload
      + '<div class="mission-cargo-summary"><span>' + drawerEscape(model.summary && model.summary.left || '') + '</span><span>'
      + drawerEscape(model.summary && model.summary.right || '') + '</span></div>'
      + '<div class="mission-cargo-actions">' + actionButton(secondary) + actionButton(primary) + '</div>';
  }

  function cargoPayloadStatusMarkup(control) {
    var payload = control && control.payload && typeof control.payload === 'object' ? control.payload : null;
    var presentation = payload && payload.presentation && typeof payload.presentation === 'object'
      ? payload.presentation
      : null;
    var message = presentation ? String(presentation.message || '').trim() : '';
    if (!message) return '';
    var className = ['is-pending', 'is-ok', 'is-warn'].indexOf(String(presentation.className || '')) >= 0
      ? String(presentation.className)
      : 'is-warn';
    return '<div class="mission-cargo-payload-message ' + className + '">' + drawerEscape(message) + '</div>';
  }

  function cargoItemAction(item, control, allowedActions) {
    if (!item || !control) return null;
    var phase = String(control.phase || '').toLowerCase();
    var status = String(item.status || 'pending').toLowerCase();
    if (item.itemType === 'passenger') {
      if (/^(end_unloading|end_ready)$/.test(phase) && status === 'loaded'
          && String(item.delivery || 'destination') === 'destination'
          && allowedActions.indexOf('request_pax_interaction') >= 0) {
        return { intent: 'request_pax_interaction', action: 'deboard', label: 'Aussteigen lassen' };
      }
      return null;
    }
    if (allowedActions.indexOf('set_manifest_item') < 0) return null;
    var departureItem = String(item.pickup || 'departure') !== 'target';
    var arrivalItem = String(item.delivery || 'destination') === 'destination';
    var equipmentItem = item.persistentEquipment === true;
    if (/^(prepare|boarding)$/.test(phase) && departureItem && (status === 'pending' || status === 'unloaded')) {
      return { intent: 'set_manifest_item', action: 'load', label: 'Verladen' };
    }
    if (/^(prepare|boarding)$/.test(phase) && departureItem && status === 'loaded') {
      return { intent: 'set_manifest_item', action: 'unload', label: 'Ausladen' };
    }
    if (/^(active|enroute|return_leg)$/.test(phase) && status === 'loaded') {
      return { intent: 'set_manifest_item', action: 'unload', label: 'Abwerfen' };
    }
    if (phase === 'on_task' && status === 'pending' && String(item.pickup || '') === 'target') {
      return { intent: 'set_manifest_item', action: 'load', label: 'Aufnehmen' };
    }
    if (/^(end_unloading|end_ready)$/.test(phase) && status === 'loaded' && (arrivalItem || equipmentItem)) {
      return { intent: 'set_manifest_item', action: 'unload', label: 'Entladen' };
    }
    if (/^(end_unloading|end_ready)$/.test(phase) && (status === 'pending' || status === 'unloaded') && (arrivalItem || equipmentItem)) {
      return { intent: 'set_manifest_item', action: 'load', label: 'Wieder laden' };
    }
    return null;
  }

  function cargoManagerMarkup() {
    var mission = missionSnapshot && missionSnapshot.available !== false ? missionSnapshot : null;
    var control = mission && mission.control && typeof mission.control === 'object' ? mission.control : null;
    if (!mission || !mission.missionId || !control) {
      return '<div class="mission-cargo-empty"><strong>Keine aktive Tracker-Mission</strong><br>Eine Frachtgutliste steht zur Verfügung, sobald der Tracker eine Mission übernommen hat.</div>';
    }
    var exactModel = projectedCargoModel(mission);
    if (exactModel) return appCargoManagerMarkup(mission, exactModel);
    var manifest = mission.manifest && typeof mission.manifest === 'object' ? mission.manifest : {};
    var items = cargoManagerItems(mission, control);
    var allowedActions = Array.isArray(control.allowedActions) ? control.allowedActions : [];
    var phase = String(control.phase || '').toLowerCase();
    var projectedCargo = mission.ui && ['ga.mission-apt-ui.v1', 'ga.mission-poi-ui.v1'].includes(mission.ui.schema)
      && mission.ui.cargo && typeof mission.ui.cargo === 'object'
      ? mission.ui.cargo
      : null;
    var projectedItemActions = new Map((projectedCargo && Array.isArray(projectedCargo.items) ? projectedCargo.items : []).map(function (item) {
      return [String(item && item.id || ''), item && item.action || null];
    }));
    var interactiveItems = 0;
    var rows = items.map(function (item, index) {
      var action = projectedCargo
        ? (projectedItemActions.get(String(item && item.id || '')) || null)
        : cargoItemAction(item, control, allowedActions);
      if (action) interactiveItems += 1;
      var label = item && (item.label || item.storyName || item.id) || 'Position ' + String(index + 1);
      var type = cargoTypeLabel(item);
      var weight = item && item.itemType === 'passenger'
        ? String(Math.max(1, Number(item.passengerCount) || 1)) + ' PAX'
        : (Number(item && item.weightLbs) > 0 ? Math.round(Number(item.weightLbs)) + ' lbs' : '--');
      var status = cargoStatusLabel(item && item.status);
      var rowClass = 'is-' + drawerEscape(String(item && item.status || 'pending').toLowerCase());
      if (action) rowClass += ' is-interactive';
      return '<tr class="' + rowClass + '"><td>' + String(index + 1) + '</td><td><strong>' + drawerEscape(label) + '</strong>'
        + (item && item.station ? '<span class="mission-cargo-sheet-station">' + drawerEscape(item.station) + '</span>' : '')
        + '</td><td>' + drawerEscape(type) + '</td><td>' + drawerEscape(weight) + '</td><td><span class="mission-cargo-sheet-status"><b>'
        + drawerEscape(status) + '</b>'
        + (action ? '<button type="button" class="mission-cargo-sheet-action" data-efb-cargo-action="item" data-mission-intent="'
          + drawerEscape(action.intent) + '" data-mission-item-id="' + drawerEscape(item.id) + '" data-mission-item-action="'
          + drawerEscape(action.action) + '"' + (missionIntentPending ? ' disabled' : '') + '>' + drawerEscape(action.label) + '</button>' : '')
        + '</span></td></tr>';
    }).join('');
    var directActions = projectedCargo && Array.isArray(projectedCargo.directActions) ? projectedCargo.directActions : [
      { intent: 'sign_manifest', label: 'Manifest unterschreiben', className: 'mission-cargo-secondary' },
      { intent: 'clear_manifest_signature', label: 'Zurück zur Liste', className: 'mission-cargo-secondary' },
      { intent: 'confirm_load', label: 'Verladung bestätigen', className: 'mission-cargo-primary' },
      { intent: 'confirm_pickup', label: 'Pickup bestätigen', className: 'mission-cargo-primary' },
      { intent: 'confirm_unload', label: 'Entladung bestätigen', className: 'mission-cargo-primary' }
    ].filter(function (action) { return allowedActions.indexOf(action.intent) >= 0; });
    var actions = directActions.map(function (action) {
      return '<button type="button" class="' + action.className + '" data-efb-cargo-action="intent" data-mission-intent="'
        + action.intent + '"' + (action.followupIntent ? ' data-mission-followup-intent="' + drawerEscape(action.followupIntent) + '"' : '')
        + (missionIntentPending ? ' disabled' : '') + '>' + action.label + '</button>';
    }).join('');
    var lockHint = projectedCargo
      ? String(projectedCargo.lockHint || '')
      : (interactiveItems === 0 && directActions.length === 0 ? cargoInteractionHint(phase) : '');
    var signatureScope = String(manifest.signatureScope || (control.cargo && control.cargo.signatureScope) || '');
    var signatureLabels = { departure: 'Abflugmanifest unterschrieben', pickup: 'Pickup-Manifest unterschrieben', arrival: 'Ankunftsmanifest unterschrieben' };
    var summary = control.cargo && control.cargo.summary || {};
    var payloadStatus = cargoPayloadStatusMarkup(control);
    var projectedBlockers = projectedCargo && Array.isArray(projectedCargo.blockingReasons) ? projectedCargo.blockingReasons : null;
    var blocker = projectedBlockers && projectedBlockers.length
      ? projectedBlockers.join(' | ')
      : (Array.isArray(control.blockingReasons) && control.blockingReasons.length
        ? control.blockingReasons.map(cargoBlockerLabel).join(' | ')
        : 'Keine offenen Tracker-Sperren');
    var mode = /^(prepare|boarding|boarded)$/.test(phase)
      ? 'Abflug und Boarding'
      : (phase === 'on_task' ? 'Auftrag am Ziel' : (/^(end_unloading|end_ready)$/.test(phase) ? 'Ankunft und Entladung' : 'Synchroner Missionsstand'));
    return '<div class="mission-cargo-copy">' + drawerEscape(mode) + '. Jede Änderung wird direkt an den Tracker gesendet und auf allen verbundenen Ansichten aktualisiert.</div>'
      + '<div class="mission-cargo-clipboard"><div class="mission-cargo-sheet-title">Frachtgutliste</div>'
      + '<div class="mission-cargo-sheet-meta"><span>Mission: ' + drawerEscape(mission.missionId) + '</span><span>Phase: ' + drawerEscape(phase || '--')
      + '</span><span>Stand: ' + drawerEscape(control.authorityRevision || mission.revision || 0) + '</span></div>'
      + '<table class="mission-cargo-sheet-table"><thead><tr><th>#</th><th>Position</th><th>Typ</th><th>Gewicht</th><th>Status</th></tr></thead><tbody>'
      + (rows || '<tr><td colspan="5">Keine Ladungspositionen für diese Mission.</td></tr>') + '</tbody></table>'
      + '<div class="mission-cargo-signature' + (signatureScope ? ' is-signed' : '') + '"><div class="mission-cargo-signature-line"><span class="mission-cargo-signature-name">'
      + drawerEscape(signatureLabels[signatureScope] || 'Unterschrift ausstehend') + '</span></div><div class="mission-cargo-signature-meta">Tracker-Manifest</div></div></div>'
      + '<div class="mission-cargo-summary"><span>' + drawerEscape(Number(summary.loaded || 0)) + ' geladen / '
      + drawerEscape(Number(summary.unloaded || 0)) + ' entladen</span><span>' + drawerEscape(blocker) + '</span></div>'
      + payloadStatus
      + (lockHint ? '<div class="ga-efb-cargo-lock-hint">' + drawerEscape(lockHint) + '</div>' : '')
      + (missionIntentStatus ? '<div class="mission-cargo-copy ga-efb-cargo-intent-status">' + drawerEscape(missionIntentStatus) + '</div>' : '')
      + (actions ? '<div class="mission-cargo-actions">' + actions + '</div>' : '');
  }

  function ensureCargoManager() {
    var existing = byId('gaEfbCargoManager');
    if (existing) return existing;
    var overlay = document.createElement('div');
    overlay.id = 'gaEfbCargoManager';
    overlay.className = 'mission-cargo-overlay ga-efb-cargo-manager';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML = '<div id="gaEfbCargoBody" class="mission-cargo-panel" role="dialog" aria-modal="true" aria-labelledby="gaEfbCargoTitle"></div>';
    overlay.addEventListener('click', function (event) {
      var actionNode = event.target && event.target.closest ? event.target.closest('[data-efb-cargo-action]') : null;
      if (!actionNode) {
        if (event.target === overlay) closeCargoManager();
        return;
      }
      var action = actionNode.getAttribute('data-efb-cargo-action');
      if (action === 'close') closeCargoManager();
      if (action === 'intent' || action === 'item') {
        var intent = actionNode.getAttribute('data-mission-intent') || '';
        var followupIntent = actionNode.getAttribute('data-mission-followup-intent') || '';
        var payload = {};
        if (action === 'item') {
          payload.itemId = actionNode.getAttribute('data-mission-item-id') || '';
          payload.action = actionNode.getAttribute('data-mission-item-action') || '';
        }
        if (intent === 'request_pax_interaction' && !payload.action) payload.action = 'deboard';
        if (intent === 'confirm_unload' && action !== 'item') {
          if (!window.confirm(_mT('Entladung abschließen und Mission beenden?\n\nDanach startet der Missionsabschluss mit Farewell/Endszene.'))) return;
        }
        var requested = requestMissionIntent(intent, payload);
        if (intent === 'clear_manifest_signature') {
          cargoSignatureAnimationEndsAt = 0;
          cargoSignatureAnimationScope = '';
        }
        if (followupIntent && requested && typeof requested.then === 'function') {
          requested.then(function (ok) {
            if (ok) return requestMissionIntent(followupIntent, {});
            return false;
          });
        }
      }
      event.preventDefault();
      event.stopPropagation();
    });
    ['pointerdown', 'mousedown', 'touchstart', 'dblclick', 'wheel'].forEach(function (type) {
      overlay.addEventListener(type, function (event) { event.stopPropagation(); }, false);
    });
    document.body.appendChild(overlay);
    return overlay;
  }

  function renderCargoManager() {
    var overlay = byId('gaEfbCargoManager');
    if (!overlay || !cargoManagerOpen) return;
    var body = byId('gaEfbCargoBody');
    if (!body) return;
    var exactModel = projectedCargoModel(missionSnapshot);
    var header = exactModel && exactModel.header || {};
    var markup = '<div class="mission-cargo-head"><div><div class="mission-cargo-kicker">'
      + drawerEscape(header.kicker || 'Bodenservice') + '</div><div id="gaEfbCargoTitle" class="mission-cargo-title">'
      + drawerEscape(header.title || 'Verladung') + '</div></div>'
      + '<button class="mission-cargo-close" data-efb-cargo-action="close" title="Schliessen">&times;</button></div>'
      + cargoManagerMarkup();
    if (markup === cargoManagerSignature) return;
    var scroll = [body, body.querySelector('.mission-cargo-clipboard'), body.querySelector('.mission-cargo-list')]
      .map(function (node) { return node ? { top: node.scrollTop, left: node.scrollLeft } : null; });
    cargoManagerSignature = markup;
    body.innerHTML = markup;
    _mDom(body);
    normalizeCoherentGlyphs(body);
    applyEfbFontScale();
    var signatureName = body.querySelector('.mission-cargo-signature.is-animating .mission-cargo-signature-name');
    if (signatureName && exactModel && exactModel.signature) {
      signatureName.style.animationDelay = '-' + Math.max(0, Date.now() - Number(exactModel.signature.at)) + 'ms';
    }
    [body, body.querySelector('.mission-cargo-clipboard'), body.querySelector('.mission-cargo-list')]
      .forEach(function (node, index) { if (node && scroll[index]) { node.scrollTop = scroll[index].top; node.scrollLeft = scroll[index].left; } });
  }

  function openCargoManager(fromTracker) {
    var worldControl = missionSnapshot && missionSnapshot.control;
    if (window.GAMissionControlUiCore && window.GAMissionControlUiCore.cargoWorldAvailable
      && !window.GAMissionControlUiCore.cargoWorldAvailable(worldControl)) {
      report('info', 'cargo-manager', 'blocked', 'Verlade-Manager im Sim-Menü/auf der Weltkarte gesperrt', String(worldControl && worldControl.startReadiness && worldControl.startReadiness.reason || ''));
      return;
    }
    var overlay = ensureCargoManager();
    if (!overlay) return;
    cargoManagerOpen = true;
    overlay.style.display = 'flex';
    overlay.setAttribute('aria-hidden', 'false');
    renderCargoManager();
    if (fromTracker !== true && missionSnapshot && missionSnapshot.control && missionSnapshot.control.executionAuthority === 'tracker') {
      var phase = missionSnapshot.control.phase;
      submitMissionIntent('open_cargo_window', { mode: /^(end_|closing)/.test(phase) ? 'unload' : 'load' });
    }
    report('info', 'cargo-manager', 'open', 'Eigenständiger Verlade-Manager geöffnet');
  }

  function closeCargoManager(fromTracker) {
    var control = missionSnapshot && missionSnapshot.control;
    if (fromTracker !== true && control && control.executionAuthority === 'tracker') {
      return submitMissionIntent('close_cargo_window', {});
    }
    var overlay = byId('gaEfbCargoManager');
    cargoManagerOpen = false;
    if (!overlay) return;
    overlay.style.display = 'none';
    overlay.setAttribute('aria-hidden', 'true');
    report('info', 'cargo-manager', 'close', 'Verlade-Manager geschlossen');
  }

  function renderSideDrawer() {
    if (window.gaChecklistRefresh) window.gaChecklistRefresh();
  }

  function flushPendingDrawerRefresh() {
    drawerInteractionActive = false;
    drawerInteractionTimer = 0;
    if (!drawerRefreshPending) return;
    drawerRefreshPending = false;
    renderSideDrawer(true);
  }

  function scheduleDrawerInteractionEnd() {
    if (drawerInteractionTimer) window.clearTimeout(drawerInteractionTimer);
    drawerInteractionTimer = window.setTimeout(flushPendingDrawerRefresh, 260);
  }

  function beginDrawerInteraction() {
    drawerInputGeneration += 1;
    drawerInteractionActive = true;
    if (drawerInteractionTimer) window.clearTimeout(drawerInteractionTimer);
    drawerInteractionTimer = 0;
  }

  function noteDrawerScroll() {
    drawerInteractionActive = true;
    scheduleDrawerInteractionEnd();
  }

  function requestSideDrawerRefresh() {
    if (drawerInteractionActive) {
      drawerRefreshPending = true;
      return;
    }
    renderSideDrawer(true);
  }

  function openSideDrawer(view) { window.gaChecklistOpen(view || 'home'); }

  window.gaRadioTune = function(payload) { return submitCockpitTool('radio_tune',payload); };

  function submitCockpitTool(intent, payload, expectedRevision) {
    var client = window.gaCockpitSessionClient;
    if (!client || !client.submitTool) return Promise.reject(new Error('Tracker nicht verbunden.'));
    return client.submitTool({ commandId: 'tool-' + intent + '-' + Date.now() + '-' + Math.random().toString(36).slice(2),
      intent: intent, expectedRevision: expectedRevision != null ? expectedRevision : (mapSnapshot && mapSnapshot.navigationOnly ? mapSnapshot.revision : 0),
      payload: payload || {} });
  }

  window.trackerPayloadGet = function() {
    window.aircraftPayloadStatus = window.aircraftPayloadStatus || {};
    window.aircraftPayloadStatus.error = null;
    return submitCockpitTool('read_payload').then(function(result) {
      if (!result || !result.ok || !result.snapshot) throw new Error(result && result.error || 'Gewichtsabruf fehlgeschlagen.');
      window.aircraftPayloadStatus.snapshot = result.snapshot;
      window.aircraftPayloadStatus.lastSnapshotAt = Date.now();
      return result;
    }).catch(function(error) { window.aircraftPayloadStatus.error = error.message; throw error; });
  };
  window.confirmAirportDirectTo = function(icao, lat, lon, encodedName) {
    var name = String(icao || '');
    try { if (encodedName) name = decodeURIComponent(encodedName); } catch (_) {}
    if (!window.confirm(_hK('efb.directTo.confirm', '{target} als Ziel übernehmen?', { target: String(icao || name) }))) return Promise.resolve(false);
    return window.applyAirportDirectTo({icao:icao,name:name,lat:Number(lat),lon:Number(lon)},
      {forceGpsStart:!!(flight && Date.now() - flight.capturedAt <= 15000)});
  };
  function directToDetour(airport, options) {
    var revision = mapSnapshot && mapSnapshot.routeEdit ? mapSnapshot.routeEdit.revision : 0;
    return submitCockpitTool('airport_direct_to', {airport: airport, keepMission: true, forceGpsStart: !!(options && options.forceGpsStart)}, revision).then(function(result) {
      if (!result || !result.ok) {
        var messages = { live_position_required: 'Für den Umweg brauche ich die aktuelle Position aus dem Simulator.',
          navigation_mission_locked: 'Die laufende Behördenkontrolle muss zuerst abgeschlossen werden.',
          navigation_revision_conflict: 'Die Route wurde in einer anderen Ansicht geändert. Bitte erneut auswählen.' };
        window.alert(_hT(messages[result && result.error] || 'Direct To nicht verfügbar.'));
        return false;
      }
      renderMapPayload(Object.assign({available: true}, result.map));
      return true;
    });
  }
  // After "discard" the run closes asynchronously; Direct-To follows as soon as the tracker allows it.
  function directToAfterAbort(airport, options, attempt) {
    return submitCockpitTool('airport_direct_to', {airport: airport, forceGpsStart: !!(options && options.forceGpsStart)}).then(function(result) {
      if (result && result.error === 'mission_authority_conflict' && attempt < 8) {
        return new Promise(function(resolve) { setTimeout(resolve, 750); }).then(function() { return directToAfterAbort(airport, options, attempt + 1); });
      }
      return result;
    });
  }
  window.applyAirportDirectTo = function(airport, options) {
    var control = missionSnapshot && missionSnapshot.control;
    var directToRequest = null;
    if (control && control.runId && control.phase !== 'closed' && !missionSnapshot.cloudPending) {
      if (control.executionAuthority !== 'tracker') {
        window.alert(_hT('Auf dem Tracker läuft eine andere Mission. Übernimm oder beende diese Mission, bevor du eine neue Route startest.'));
        return Promise.resolve(false);
      }
      // Ein weiterer Direct-To während eines Umwegs ersetzt nur den Umweg.
      if (mapSnapshot && mapSnapshot.detour) return directToDetour(airport, options);
      return window.GADirectToChoice.ask({
        title: _hT('Direct To während einer Mission'),
        body: _hK('efb.directTo.missionChoice', 'Mission {mission} läuft. Was soll mit ihr passieren?', { mission: control.missionId }),
        keep: _hT('↪ Mission erhalten'),
        keepHint: _hT('Direct To wird als Umweg geflogen. Die Mission läuft im Hintergrund weiter, ihre Route wird blass angezeigt. „Route zurücksetzen“ führt zurück zur Missionsroute.'),
        discard: _hT('✖ Mission verwerfen'),
        discardHint: _hT('Bricht die Mission ab und löscht Route, Szene und Ladung. „Route zurücksetzen“ führt danach auf den ersten Direct-To-Plan.'),
        cancel: _hT('Abbrechen')
      }).then(function(choice) {
        if (choice === 'keep') return directToDetour(airport, options);
        if (choice !== 'discard') return false;
        return submitMissionIntent('abort_mission', {}).then(function(ok) {
          if (!ok) return false;
          return directToAfterAbort(airport, options, 0).then(handleDirectToResult);
        });
      });
    }
    directToRequest = submitCockpitTool('airport_direct_to', {airport: airport, forceGpsStart: !!(options && options.forceGpsStart)});
    return directToRequest.then(handleDirectToResult);
  };
  function handleDirectToResult(result) {
    return Promise.resolve(result).then(function(result) {
      if (!result || !result.ok) {
        var messages = { live_position_required: 'Ohne bestehenden Flugplan brauche ich eine aktive Tracker-Verbindung, damit die aktuelle GPS-Position als Start gesetzt werden kann.',
          mission_authority_conflict: 'Auf dem Tracker läuft eine Mission. Beende diese Mission, bevor du eine neue Route startest.',
          navigation_revision_conflict: 'Die Route wurde in einer anderen Ansicht geändert. Bitte erneut auswählen.' };
        window.alert(_hT(messages[result && result.error] || 'Direct To nicht verfügbar.'));
        return false;
      }
      renderMapPayload(Object.assign({available: true}, result.map));
      return true;
    });
  }

  function setupSideDrawer() {
    var drawer = byId('mapSideDrawer'), body = byId('checklistDrawerBody');
    if (!drawer || !body) return;
    drawer.style.display = 'block';
    Object.assign(window.gaChecklistHost, {
      openAip: function(airport) { return submitCockpitTool('open_airport_aip', {icao: airport.icao, country: airport.country}).then(function(result) {
        if (!result || !result.ok) throw new Error('AIP konnte nicht geöffnet werden.');
      }); },
      checklists: function() { return trackerChecklistLibrary.checklists.map(function(list) {
        return { id:list.id, title:list.title, source:'tracker', editable:false, updatedAt:list.updatedAt,
          chapters:(list.sections || []).map(function(section) { return {id:section.id,title:section.title,items:section.items}; }) };
      }); },
      // Cloud checklists: the tracker fetches them on demand only (startup, list open, button).
      refreshChecklists: function(trigger) {
        return submitCockpitTool('refresh_checklists', {trigger: trigger === 'button' ? 'button' : 'open'}).then(function(result) {
          return fetchJson('/api/v1/checklists', 5000).then(function(envelope) {
            renderChecklistPayload(safePayload(envelope));
            return result;
          });
        });
      },
      flightPlanActions: flightPlanTransferMarkup,
      transferFlightPlan: transferCurrentMissionFlightPlan,
      fetchFlightPlan: fetchSimulatorFlightPlan,
      importFlightPlan: decideFlightPlanImport,
      missionView: function() { return missionSnapshot && missionSnapshot.available !== false && (missionSnapshot.view || missionSnapshot) || null; },
      missionSummary: function() { var view = missionSnapshot && missionSnapshot.view; return view && (view.taskText || view.title) || 'Keine aktive Mission'; },
      cargoAction: function(action, itemId, field) {
        if (action === 'cargo-boardbook-time') return submitMissionIntent('set_boardbook_time', {itemId:itemId,field:field});
        return submitMissionIntent('set_manifest_item', {itemId:itemId,action:action==='cargo-load'?'load':action==='cargo-replace'?'replace':'unload'});
      }
    });
    window.gaAirportPopupHost = {renderRunway: function(runway) {
      var heading = Number(runway.headingDeg) || 0;
      // One coordinate system for strip and numbers, no nested CSS/flex rotation.
      return '<svg class="ga-efb-runway-svg" viewBox="0 0 160 160" style="position:absolute;left:0;top:0;width:100%;height:100%;z-index:5;pointer-events:none">'
        + '<g transform="rotate(' + heading + ' 80 80)"><rect x="68" y="29" width="24" height="102" rx="3" fill="#444" stroke="#111"/>'
        + '<path d="M80 49 V111" stroke="#ddd" stroke-width="2" stroke-dasharray="6 6"/>'
        + '<g transform="translate(80 40) rotate(180)"><text x="0" y="3" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" font-weight="bold" fill="white">' + drawerEscape(runway.end2) + '</text></g>'
        + '<g transform="translate(80 120)"><text x="0" y="3" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" font-weight="bold" fill="white">' + drawerEscape(runway.end1) + '</text></g></g></svg>';
    }, openAip: window.gaChecklistHost.openAip,
      openWeather: function(data) { return submitCockpitTool('open_airport_weather', data).then(function(result) {
        if (!result || !result.ok) throw new Error('Browser nicht erreichbar');
        return result;
      }); }
    };
    window.gaTrackerExecutionSubmitIntent = submitMissionIntent;
    window.gaAbortTrackerMission = function() {return submitMissionIntent('abort_mission');};
    window.openMissionCargoDialog = function() { openCargoManager(); return true; };
    window.missionCargoGetManifestSnapshot = function() {
      var model = projectedCargoModel(missionSnapshot);
      return missionSnapshot && missionSnapshot.manifest || {items:[]};
    };
    window.missionCargoLoadItem = window.missionCargoUnloadItem = function() {return false;};
    window.missionComplianceBoardBookWriteAllowed = function(field) {
      var control=missionSnapshot && missionSnapshot.control;
      var manifest=missionSnapshot && missionSnapshot.manifest || {}, item=(manifest.items || []).find(function(row){return row.id==='bordbuch';});
      var action=window.GAMissionManifestCore.boardBookActionState(item, manifest, {missionAvailable:!!(control && control.missionId),currentFlightId:(control && control.flightEvents || {}).flightId});
      return !!(control && control.allowedActions && control.allowedActions.indexOf('set_boardbook_time')>=0 && action.allowed && action.field===field);
    };
    window.missionComplianceReplacementLocked = function() {return true;};
    window.missionComplianceCanMutateCargo = function(itemId, action) {
      var model=projectedCargoModel(missionSnapshot),item=model && model.items && model.items.find(function(row){return row.id===itemId;});
      return !!(item && item.action && !item.action.disabled && item.action.action===action);
    };
    ['pointerdown','mousedown','touchstart','click','dblclick','wheel'].forEach(function(type){drawer.addEventListener(type,function(event){event.stopPropagation();});});
    ['pointerdown','mousedown','touchstart','wheel'].forEach(function(type){body.addEventListener(type,function(){beginDrawerInteraction();if(type==='wheel')scheduleDrawerInteractionEnd();});});
    body.addEventListener('scroll',noteDrawerScroll);
    ['pointerup','pointercancel','mouseup','touchend','touchcancel'].forEach(function(type){window.addEventListener(type,scheduleDrawerInteractionEnd);});
  }

  function notifyParent(state, detail) {
    if (typeof window.__gaEfbNotifyParent === 'function') {
      window.__gaEfbNotifyParent(state, detail || {});
      return;
    }
    try {
      window.parent.postMessage({
        type: 'ga-efb-kartentisch',
        state: state,
        channel: String(window.__gaEfbChannel || '')
      }, '*');
    } catch (_) {}
  }

  function notifyParentState(state, detail) {
    if (lastParentState === state) return;
    lastParentState = state;
    notifyParent(state, detail || {});
  }

  function closeHost(reason) {
    // Das Original-Markup entfernt diese Klassen vor toggleMapTable(). Falls
    // der Parent die Nachricht nicht annimmt, darf die Seite nicht leer werden.
    if (document.body) document.body.classList.add('map-is-fullscreen');
    document.documentElement.classList.add('map-is-fullscreen');
    report('info', 'close', reason || 'button', 'Schliessen an EFB-Host gemeldet');
    notifyParent('close', { stage: reason || 'button' });
    return false;
  }

  function applyTheme() {
    ['classic', 'retro', 'navcom', 'ops1940', 'win95'].forEach(function (id) { document.body.classList.remove('theme-' + id); });
    var theme = mapSnapshot && mapSnapshot.context && mapSnapshot.context.theme || localStorage.getItem('ga_theme') || 'classic';
    if (['classic', 'retro', 'navcom', 'ops1940', 'win95'].indexOf(theme) < 0) theme = 'classic';
    document.body.classList.add('theme-' + theme);
    if (theme === 'navcom') document.body.classList.add('theme-retro');
    savePreferences();
    if (map) window.setTimeout(function () { map.invalidateSize(false); }, 50);
  }

  function setTrackerState(text, error) {
    var node = document.querySelector('.ga-efb-host-state');
    if (!node) return;
    presentation.setText(node, text);
    if (node.classList.contains('error') !== !!error) node.classList.toggle('error', !!error);
  }

  function makeButton(className, label, callback) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      callback();
    });
    return button;
  }

  function closeHostMenus() { window.toggleMapHintsMenu(false); }

  function toggleUtilityTool(tool) {
    if (typeof window.toggleMapUtilityTool === 'function') {
      return window.toggleMapUtilityTool(tool);
    }
    if (typeof window.isMapUtilityToolOpen === 'function' &&
        window.isMapUtilityToolOpen(tool) &&
        typeof window.closeMapUtilityTool === 'function') {
      window.closeMapUtilityTool(tool);
      return false;
    }
    if (typeof window.openMapUtilityTool === 'function') {
      window.openMapUtilityTool(tool);
      return true;
    }
    return false;
  }

  function infoBoxHintKey(id) {
    return { liveTelemetryBox: 'telemetry', liveCurrentBox: 'currentInfo', liveNextWpBox: 'nextLeg' }[id];
  }

  function configureDisplayControls() {
    var displayMenu = byId('mapHintsMenu');
    if (displayMenu && !byId('gaEfbFontControls')) {
      var fontControls = document.createElement('section');
      fontControls.id = 'gaEfbFontControls';
      fontControls.setAttribute('aria-label', _hT('Schriftgröße'));
      fontControls.innerHTML = '<div class="ga-efb-font-size-hint" role="status"></div>'
        + '<div class="ga-efb-font-buttons">'
        + '<button type="button" id="gaEfbFontSmaller" aria-label="Schrift verkleinern" data-i18n-aria-label="efb.fontSmaller">A-</button>'
        + '<button type="button" id="gaEfbFontReset" title="Auf 100 % zurücksetzen" aria-label="Schrift auf 100 Prozent zurücksetzen" data-i18n-title="efb.fontResetTitle" data-i18n-aria-label="efb.fontReset">100 %</button>'
        + '<button type="button" id="gaEfbFontLarger" aria-label="Schrift vergrößern" data-i18n-aria-label="efb.fontLarger">A+</button></div>';
      displayMenu.insertBefore(fontControls, displayMenu.firstChild);
      if (window.GAI18n) window.GAI18n.apply(fontControls);
      byId('gaEfbFontSmaller').onclick = function () { setEfbFontScale(preferences.fontScale - 0.1); };
      byId('gaEfbFontReset').onclick = function () { setEfbFontScale(1); };
      byId('gaEfbFontLarger').onclick = function () { setEfbFontScale(preferences.fontScale + 0.1); };
      syncFontScaleControls();
    }
    // Preserve existing EFB choices once; subsequent changes use the original keys.
    Object.keys(infoBoxState).forEach(function(id) {
      var key = infoBoxHintKey(id);
      if (key && localStorage.getItem('ga_map_hint_' + key) === null && infoBoxState[id].hidden) {
        localStorage.setItem('ga_map_hint_' + key, 'false');
      }
    });
    window.gaMapDisplayAdapter = {
      supports: function(key) {
        return ['magentaLine', 'telemetry', 'currentInfo', 'nextLeg', 'routeProgress', 'compass', 'lowFps', 'autoZoom', 'zoomControl', 'terrainAvoid', 'favoriteAirports', 'traffic', 'weather', 'windBarbs', 'cloudFields', 'vfrIndex'].indexOf(key) >= 0;
      },
      apply: function(key) {
        if (['telemetry', 'currentInfo', 'nextLeg'].indexOf(key) >= 0) {
          Object.keys(infoBoxState).forEach(function(id) {
            setInfoBoxAvailability(id, id === 'liveNextWpBox' ? !!(mapSnapshot && mapSnapshot.navigation) : (!!flight || (id === 'liveTelemetryBox' && telemetryRetained)));
          });
        }
        if (key === 'compass') byId('compassRoseWrap').classList.toggle('compass-hint-off', !window.isMapHintEnabled(key));
        if (key === 'routeProgress') {
          byId('routeProgressBar').classList.toggle('route-progress-hidden', !window.isMapHintEnabled(key));
          syncToolbarLayout();
          if (map) map.invalidateSize(false);
        }
        if (key === 'magentaLine') renderProgress();
        if (key === 'traffic') renderTraffic(true);
        if (key === 'favoriteAirports' && window.gaRenderFavoriteAirportStars) window.gaRenderFavoriteAirportStars();
        if (['weather', 'windBarbs', 'cloudFields', 'vfrIndex'].indexOf(key) >= 0 && window.gaRefreshEfbMapWeather) window.gaRefreshEfbMapWeather();
        if (key === 'autoZoom') {
          window.resetMapAutoZoomState();
          window.refreshMapAutoZoomUi();
        }
        if (key === 'terrainAvoid') window.setTerrainAvoidOverlayEnabled(window.isMapHintEnabled(key), { skipPersist: true, silent: true });
        if (key === 'lowFps') {
          var on = window.isMapHintEnabled(key);
          document.body.classList.toggle('low-fps-mode', on);
          if (routeLayer) routeLayer.eachLayer(function(layer) {
            if (layer instanceof L.Polyline) layer.setStyle({ dashArray: on ? null : '10,10' });
          });
          var element = planeMarker && planeMarker.getElement();
          if (element) element.classList.toggle('low-fps-plane', on);
          renderProfile();
        }
      },
      refreshUi: function() {
        var vfrOptions = byId('btnToggleVfrIndexMenu');
        if (vfrOptions) vfrOptions.style.display = 'none';
      }
    };
    ['windBarbs', 'cloudFields'].forEach(function(key) {
      if (localStorage.getItem('ga_map_hint_' + key) === null) localStorage.setItem('ga_map_hint_' + key, 'false');
    });
    loadMapHintSettings();
    loadTerrainAvoidSettings();
    initPlaneIconSettingsUi();
    ['telemetry', 'currentInfo', 'nextLeg', 'routeProgress', 'compass', 'lowFps', 'autoZoom', 'zoomControl', 'terrainAvoid'].forEach(window.gaMapDisplayAdapter.apply);
    refreshMapHintMenuUi();
  }

  function configureOriginalChrome() {
    document.body.classList.toggle('ga-efb-embedded', window.parent !== window);
    var overlay = byId('mapTableOverlay');
    if (overlay) overlay.classList.add('active');
    // The header scrolls at large scales/in floating hosts. Its protruding tab
    // would be clipped after collapse, so anchor it to the map content instead.
    var toolbarTab = byId('mapToolbarToggleRow');
    var scrollArea = overlay && overlay.querySelector('.pinboard-scroll-area');
    if (toolbarTab && scrollArea) overlay.insertBefore(toolbarTab, scrollArea);
    setText('navStationLabel', 'NAV STATION (KARTENTISCH) | HOST 0.7.8');

    var toolbarRow = byId('mapToolbarInner');
    var actions = toolbarRow && toolbarRow.lastElementChild;
    var profileButton = byId('vpToggleBtn');
    if (actions && profileButton) {
      actions.classList.add('ga-efb-host-actions');


    }
    setupMissionActionBanner();

    var reset = actions && actions.querySelector('button[onclick="resetMainRoute()"]');
    if (reset) { reset.disabled = true; reset.title = _hT('Zwischenwegpunkte zurücksetzen'); }
    var closeButtons = actions && actions.querySelectorAll('.pb-btn.close');
    if (closeButtons) Array.prototype.forEach.call(closeButtons, function (button) {
      if (button.parentNode) button.parentNode.removeChild(button);
    });
    syncToolbarLayout();

    document.body.classList.toggle('toolbar-collapsed', preferences.toolbarCollapsed);
    document.body.classList.toggle('profile-hidden', !preferences.profileVisible);
    syncProfileButton();
    var modeButton = byId('btnToggleVpMode');
    if (modeButton) modeButton.onclick = function() {
      var before = vpMode; vpToggleMode();
      if (vpMode !== before) { window.gaProfileModePreference = vpMode; savePreferences(); queueUiPreference('profileMode', vpMode); }
    };
    applyTheme();
    setupInfoBoxes();
    setupSideDrawer();
    setupProfileResize();
  }

  function tileTemplateUrl(template, layer, coords) {
    var data = {
      r: L.Browser && L.Browser.retina ? '@2x' : '',
      s: layer && typeof layer._getSubdomain === 'function' ? layer._getSubdomain(coords) : '',
      x: coords.x,
      y: coords.y,
      z: layer && typeof layer._getZoomForUrl === 'function' ? layer._getZoomForUrl() : coords.z
    };
    return L.Util.template(template, data);
  }

  function reportTileHealth(definition, state, sourceLabel, details) {
    var key = String(definition.id || 'layer') + ':' + state;
    var readyKey = String(definition.id || 'layer') + ':ready';
    if (state !== 'ready' && tileHealthReported[readyKey]) return;
    if (tileHealthReported[key]) return;
    tileHealthReported[key] = true;
    report(state === 'ready' ? 'info' : 'warn', 'map-tile', String(definition.id || 'layer'),
      state === 'ready' ? 'Kartenquelle sichtbar' : 'Kartenquelle nicht darstellbar',
      'source=' + String(sourceLabel || 'unknown') + (details ? ' ' + details : ''));
  }

  // Map tile cache (tracker disk cache, FSPM-style): with the setting on, the
  // tracker proxy is tried first and the direct HTTPS source is the fallback.
  // Loopback images stayed black in Coherent in August 2026 (v334); the switch
  // in the layer menu returns to the direct path if that happens again.
  function tileCachePreferred() {
    return typeof preferences === 'undefined' || !preferences || preferences.tileCache !== false;
  }

  function orderedTileSources(sources) {
    if (!tileCachePreferred()) return sources;
    var proxy = sources.filter(function (source) { return source.label === 'tracker-proxy'; });
    if (!proxy.length) return sources;
    return proxy.concat(sources.filter(function (source) { return source.label !== 'tracker-proxy'; }));
  }

  function createResilientTileLayer(definition, options) {
    var sources = [];
    // OSM community maps: only through the tracker (tile usage policy), regardless
    // of the map tile cache switch.
    (definition.proxyOnly === true ? [{ url: definition.localUrl, label: 'tracker-proxy' }] : [
      { url: definition.url, label: 'direct' },
      { url: definition.fallbackUrl, label: 'backup' },
      { url: definition.localUrl, label: 'tracker-proxy' }
    ]).forEach(function (candidate) {
      var source = String(candidate.url || '').trim();
      var duplicate = sources.some(function (entry) { return entry.url === source; });
      if (source && !duplicate) sources.push({ url: source, label: candidate.label });
    });
    if (sources.length < 2 || !L.TileLayer || typeof L.TileLayer.extend !== 'function') {
      return L.tileLayer(sources.length ? sources[0].url : definition.url, options);
    }
    var ResilientLayer = L.TileLayer.extend({
      createTile: function (coords, done) {
        var layer = this;
        var tile = document.createElement('img');
        // Order per tile: the map tile cache setting can change while the map runs.
        var tileSources = orderedTileSources(sources);
        // Resolve the native zoom now: the map can zoom again before a retry.
        var sourceUrls = tileSources.map(function (source, index) {
          return index === 0 && source === sources[0] ? layer.getTileUrl(coords) : tileTemplateUrl(source.url, layer, coords);
        });
        var sourceIndex = 0;
        var settled = false;
        var timeout = 0;
        tile.alt = '';
        tile.className = 'ga-efb-map-tile ga-efb-map-tile-' + String(definition.id || 'layer');
        tile.setAttribute('role', 'presentation');
        tile.setAttribute('decoding', 'async');
        if (layer.options.crossOrigin || layer.options.crossOrigin === '') {
          tile.crossOrigin = layer.options.crossOrigin === true ? '' : layer.options.crossOrigin;
        }
        if (typeof layer.options.referrerPolicy === 'string') tile.referrerPolicy = layer.options.referrerPolicy;
        // Panning/zooming must cancel obsolete fallback requests, not keep a
        // queue of invisible tiles competing with the current map and telemetry.
        tile._gaCancelTile = function () {
          if (settled) return;
          settled = true;
          clearTimer();
          tile.onload = null;
          tile.onerror = null;
          tile.src = L.Util.emptyImageUrl;
        };

        function clearTimer() {
          if (!timeout) return;
          window.clearTimeout(timeout);
          timeout = 0;
        }
        function finish(error) {
          if (settled) return;
          settled = true;
          clearTimer();
          tile.onload = null;
          tile.onerror = null;
          var source = tileSources[sourceIndex] || {};
          if (error) reportTileHealth(definition, 'failed', source.label, String(error.message || error));
          else reportTileHealth(definition, 'ready', source.label, 'fallbacks=' + sourceIndex);
          done(error, tile);
        }
        function loadSource(index) {
          if (settled) return;
          sourceIndex = index;
          clearTimer();
          tile.src = sourceUrls[sourceIndex];
          timeout = window.setTimeout(function () {
            if (sourceIndex + 1 < tileSources.length) loadSource(sourceIndex + 1);
            else finish(new Error('map_tile_timeout'));
          }, sourceIndex === 0 ? 4500 : 7000);
        }
        tile.onload = function () { finish(null); };
        tile.onerror = function () {
          if (settled) return;
          if (sourceIndex + 1 < tileSources.length) loadSource(sourceIndex + 1);
          else finish(new Error('map_tile_failed'));
        };
        loadSource(0);
        return tile;
      }
    });
    var resilient = new ResilientLayer(sources[0].url, options);
    function cancelTile(event) {
      if (event.tile && event.tile._gaCancelTile) event.tile._gaCancelTile();
    }
    resilient.on('tileunload', cancelTile);
    // Leaflet aborts in-flight tiles on zoom without emitting tileunload.
    resilient.on('tileabort', cancelTile);
    return resilient;
  }

  function createTileLayer(definition, paneName) {
    var options = {};
    Object.keys(definition.options || {}).forEach(function (key) { options[key] = definition.options[key]; });
    options.pane = paneName;
    options.updateWhenIdle = false;
    options.updateWhenZooming = true;
    options.keepBuffer = 2;
    options.className = 'ga-efb-map-tile ga-efb-map-tile-' + String(definition.id || 'layer');
    if (definition.kind === 'wms' && L.tileLayer.wms) return L.tileLayer.wms(definition.url, options);
    // The native EFB map renders direct HTTPS image tiles correctly, while the
    // same images served through the loopback proxy remain black in some
    // Coherent builds. Use the proven direct path first and retain the bounded
    // tracker proxy only as the final fallback.
    return createResilientTileLayer(definition, options);
  }

  function createStablePane(name, zIndex) {
    var pane = map.createPane(name);
    pane.style.zIndex = String(zIndex);
    pane.style.pointerEvents = 'none';
    return pane;
  }

  function overlayPaneName(definition) {
    var id = String(definition && definition.id || '').toLowerCase();
    return EFB_OVERLAY_PANES[id] || 'gaVfrPane';
  }

  // The global and the regional base maps share gaBasePane. Dimming the pane
  // as a whole keeps overlapping base maps from blending into each other; the
  // tile layers themselves stay fully opaque (no second opacity stage).
  function updateBaseOpacity() {
    var overlays = preferences.overlays.filter(function (id) { return id !== 'aero'; });
    if (map && map.getZoom() < aeroHideZoom && (map.hasLayer(overlayLayers.aero) ||
        (openAipHandoffTiles && map.hasLayer(openAipHandoffTiles)))) overlays.push('aero');
    var opacity = API.baseLayerOpacity(Object.assign({}, preferences, {overlays: overlays}));
    var pane = map ? map.getPane('gaBasePane') : null;
    if (pane) pane.style.opacity = opacity >= 1 ? '' : String(opacity);
    Object.keys(baseLayers).forEach(function (id) {
      if (map && map.hasLayer(baseLayers[id])) baseLayers[id].setOpacity(1);
    });
    if (baseDimValueNode) baseDimValueNode.textContent = String(preferences.baseDimPercent) + ' %';
  }

  function regionalDefinition(id) {
    var found = null;
    (API.REGIONAL_BASE_LAYERS || []).some(function (definition) {
      if (definition.id !== id) return false;
      found = definition;
      return true;
    });
    return found;
  }

  function regionalIdForLayer(layer) {
    var found = '';
    Object.keys(regionalLayers).some(function (id) {
      if (regionalLayers[id] !== layer) return false;
      found = id;
      return true;
    });
    return found;
  }

  // Higher priority always lies on top (basemap.de above swisstopo); equal
  // priorities stack by activation order. Global base maps keep zIndex 1.
  function stackRegionalLayer(id) {
    var definition = regionalDefinition(id);
    if (!definition || !regionalLayers[id]) return;
    regionalStackCounter += 1;
    regionalLayers[id].setZIndex((Number(definition.priority) || 0) * 1000 + regionalStackCounter);
  }

  function createLayerGroupTitle(text) {
    var node = document.createElement('div');
    node.className = 'ga-layer-group-title';
    node.textContent = _hT(text);
    return node;
  }

  // Group titles inside Leaflet's overlay list: regional base maps first,
  // then the real overlays. Leaflet rebuilds the list on _update().
  // Maps drawn by the desktop app (catalog flag desktopRender) are listed only
  // when the tracker was started by the desktop app with its renderer; a saved
  // selection falls back to the topographic map otherwise.
  function applyDesktopRenderAvailability() {
    var ids = API.BASE_LAYERS.filter(function (definition) { return definition.desktopRender === true; })
      .map(function (definition) { return definition.id; });
    if (!ids.length) return;
    function withdraw() {
      var colours = document.querySelector('.ga-vector-style-control');
      if (colours && colours.parentNode) colours.parentNode.removeChild(colours);
      ids.forEach(function (id) {
        var layer = baseLayers[id];
        if (!layer || !layerControl) return;
        layerControl.removeLayer(layer);
        if (map && map.hasLayer(layer)) {
          map.removeLayer(layer);
          if (baseLayers.topo) baseLayers.topo.addTo(map);
          preferences.baseLayer = 'topo';
          updateBaseOpacity();
          savePreferences();
        }
      });
      report('info', 'map-tile', 'desktop-render', 'Desktop-Vektorkarte nicht verfügbar', 'source=status');
    }
    if (typeof fetch !== 'function') { withdraw(); return; }
    fetch('/api/v1/map-render/status', { cache: 'no-store' }).then(function (response) {
      return response && response.ok ? response.json() : null;
    }).then(function (data) {
      var payload = data && data.message && data.message.payload;
      if (!payload || payload.vfrVector !== true) withdraw();
      else {
        desktopVectorAvailable = true;
        reportVectorMapView();
      }
    }).catch(function () { withdraw(); });
  }

  var desktopVectorAvailable = false;
  var vectorMapViewKey = '';
  var vectorMapViewRevision = 0;
  function reportVectorMapView() {
    if (!desktopVectorAvailable || !map) return;
    var client = window.gaCockpitSessionClient;
    var auth = client && client.authEnvelope();
    if (!auth) return;
    var active = !!baseLayers['vfr-vector'] && map.hasLayer(baseLayers['vfr-vector']);
    var key = auth.sessionId + ':' + active;
    if (key === vectorMapViewKey) return;
    vectorMapViewKey = key;
    var revision = ++vectorMapViewRevision;
    window.GATrackerCockpitSessionClient.requestJson(fetch, '/api/v1/map-render/view', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: auth.sessionId, sessionToken: auth.sessionToken,
        active: active, revision: revision })
    }, 3000).then(function (result) {
      if (!result.response.ok && revision === vectorMapViewRevision) vectorMapViewKey = '';
    }).catch(function () {
      if (revision === vectorMapViewRevision) vectorMapViewKey = '';
    });
  }

  function decorateLayerControlGroups(control) {
    if (!control || typeof control._update !== 'function') return;
    var container = control.getContainer ? control.getContainer() : control._container;
    if (container) container.classList.add('ga-layer-groups');
    var regionalStamps = {};
    Object.keys(regionalLayers).forEach(function (id) { regionalStamps[L.stamp(regionalLayers[id])] = true; });
    var originalUpdate = control._update;
    control._update = function () {
      var result = originalUpdate.apply(this, arguments);
      var list = this._overlaysList;
      if (!list) return result;
      Array.prototype.slice.call(list.querySelectorAll('.ga-layer-group-title')).forEach(function (node) {
        if (node.parentNode) node.parentNode.removeChild(node);
      });
      var regionalTitleDone = false;
      var overlayTitleDone = false;
      Array.prototype.slice.call(list.children).forEach(function (label) {
        var input = label.querySelector('input');
        if (!input) return;
        var isRegional = regionalStamps[input.layerId] === true;
        if (isRegional && !regionalTitleDone) {
          list.insertBefore(createLayerGroupTitle('Regionale Basiskarten'), label);
          regionalTitleDone = true;
        } else if (!isRegional && !overlayTitleDone) {
          list.insertBefore(createLayerGroupTitle('Overlays'), label);
          overlayTitleDone = true;
        }
      });
      if (this._gaOpenAipStylePanel && overlayLayers.openaip) {
        var overlayId = L.stamp(overlayLayers.openaip);
        Array.prototype.some.call(list.children, function (label) {
          var input = label.querySelector('input');
          if (!input || input.layerId !== overlayId) return false;
          list.insertBefore(control._gaOpenAipStylePanel, label.nextSibling);
          return true;
        });
      }
      return result;
    };
    control._update();
  }

  // Coherent-friendly dim control: stepped buttons instead of a range input.
  function installBaseDimControl(control) {
    var section = control && control._section;
    if (!section) return;
    var wrap = document.createElement('div');
    wrap.className = 'ga-base-dim-control';
    wrap.appendChild(createLayerGroupTitle('Basiskarte abblenden'));
    var row = document.createElement('div');
    row.className = 'ga-base-dim-row';
    function stepButton(text, delta, label) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'ga-base-dim-btn';
      button.textContent = text;
      button.setAttribute('aria-label', _hT(label));
      button.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        var next = Number(preferences.baseDimPercent) + delta;
        preferences.baseDimPercent = Math.max(0, Math.min(API.BASE_DIM_MAX_PERCENT, next));
        updateBaseOpacity();
        savePreferences();
      });
      return button;
    }
    baseDimValueNode = document.createElement('span');
    baseDimValueNode.className = 'ga-base-dim-value';
    row.appendChild(stepButton('-', -API.BASE_DIM_STEP_PERCENT, 'Weniger abblenden'));
    row.appendChild(baseDimValueNode);
    row.appendChild(stepButton('+', API.BASE_DIM_STEP_PERCENT, 'Stärker abblenden'));
    wrap.appendChild(row);
    var hint = document.createElement('div');
    hint.className = 'ga-base-dim-hint';
    hint.textContent = _hT('Wirkt, solange die VFR-Lufträume eingeblendet sind.');
    wrap.appendChild(hint);
    if (L.DomEvent) {
      L.DomEvent.disableClickPropagation(wrap);
      L.DomEvent.disableScrollPropagation(wrap);
    }
    section.appendChild(wrap);
    updateBaseOpacity();
    installTileCacheControl(section);
    installVectorStyleControl(section);
  }

  function installOpenAipOverlay(control, layer) {
    var style = window.gaOpenAipOverlayStyle;
    var pane = 'gaOpenAipPane';
    var renderer = presentation.createEfbSvgRenderer(L, {pane: pane});
    var polygons = L.layerGroup();
    var symbols = L.layerGroup();
    var reporting = L.layerGroup();
    var content = L.layerGroup([polygons, symbols, reporting]);
    var aeroDefinition = API.OVERLAY_LAYERS.filter(function (item) { return item.id === 'aero'; })[0];
    openAipHandoffTiles = createTileLayer(aeroDefinition, 'gaVfrPane');
    var airspaces = [];
    var airports = [];
    var storedAirports = [];
    var navaids = [];
    var reportingPoints = [];
    var loadedBand = 0;
    var styleDirty = false;
    var coverage = null;
    var loadedAt = 0;
    var pending = null;
    var timer = 0;
    var ttl = 5 * 60 * 1000;
    var status = document.createElement('div');
    status.className = 'ga-base-dim-hint';
    status.setAttribute('role', 'status');
    var mounted = observeMapWeatherVisibility(map, schedule);
    var panel = style.createPanel(function (text) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'ga-layer-group-title ga-layer-group-toggle';
      button.textContent = _hT(text);
      button.setAttribute('aria-expanded', 'false');
      button.addEventListener('click', function () {
        var body = button.nextElementSibling;
        body.hidden = !body.hidden;
        button.setAttribute('aria-expanded', String(!body.hidden));
      });
      return button;
    }, function () {
      styleDirty = true;
      schedule();
      if (coverage && layer.hasLayer(content)) draw();
    }, {stepControls: true});
    panel.querySelector('.ga-vfr-style-panel').hidden = true;
    panel.insertBefore(status, panel.firstChild);
    control._gaOpenAipStylePanel = panel;
    control._update();

    function draw() {
      var paths = [];
      airspaces.forEach(function (airspace) {
        var geometry = airspace && airspace.geometry;
        if (!geometry || style.RENDERED_TYPES.indexOf(Number(airspace.type)) < 0) return;
        var options = style.airspaceStyle(airspace);
        if (!options) return;
        var shapes = geometry.type === 'Polygon' ? [geometry.coordinates]
          : geometry.type === 'MultiPolygon' ? geometry.coordinates : [];
        var info = style.airspaceLabel(airspace, style.categoryFor(airspace));
        var tooltip = escapePopupText(info.title + ' ' + info.limits);
        (shapes || []).forEach(function (rings) {
          if (!Array.isArray(rings) || !Array.isArray(rings[0])) return;
          var coordinates = rings.map(function (ring) {
            return (Array.isArray(ring) ? ring : []).filter(function (point) {
              return point && Number.isFinite(point[0]) && Number.isFinite(point[1]);
            }).map(function (point) { return [point[1], point[0]]; });
          }).filter(function (ring) { return ring.length >= 3; });
          if (!coordinates.length) return;
          style.airspaceLayers(L, coordinates, options, pane, tooltip).forEach(function (path) {
            path.options.renderer = renderer;
            paths.push(path);
          });
        });
      });
      polygons.clearLayers();
      polygons._gaLabels = [];
      paths.forEach(function (path) { polygons.addLayer(path); });
      // draw() runs for new data or a style change: symbols are built afresh.
      symbols.clearLayers();
      symbols._gaKept = null;
      styleDirty = false;
      drawLabelsAndSymbols();
    }

    function loadStoredAirports() {
      if (!coverage || loadedBand < 8 || !globalAirports) return;
      var known = new Set(airports.map(function (item) { return item.point.icao; }));
      // Position check on the raw entry first: only the few hundred airfields in the coverage
      // are normalized and compared (was: all ~80k normalized and copied on every load).
      var south = coverage.getSouth() - .01, north = coverage.getNorth() + .01;
      var west = coverage.getWest() - .01, east = coverage.getEast() + .01;
      var entries = [];
      for (var icao in globalAirports) {
        var raw = globalAirports[icao];
        if (!raw) continue;
        var rawLat = Number(raw.lat);
        var rawLon = Number(raw.lon != null ? raw.lon : raw.lng);
        if (!(rawLat >= south && rawLat <= north && rawLon >= west && rawLon <= east)) continue;
        var copy = Object.assign({}, raw, {icao: icao});
        var point = normalizeOpenAipAirportForPopup(copy);
        if (point && !known.has(point.icao) && coverage.contains([point.lat, point.lon]) &&
            !airports.some(function (item) {
              return Math.abs(item.point.lat - point.lat) < .009 &&
                Math.abs(item.point.lon - point.lon) < .009 / Math.max(.2, Math.cos(point.lat * Math.PI / 180));
            })) entries.push({raw: copy, point: point});
      }
      storedAirports = entries;
    }

    function drawLabelsAndSymbols() {
      style.updateAirspaceLabels(L, map, polygons, airspaces, pane);
      var zoom = map.getZoom();
      // Symbols that stay in view are kept: a pan builds only airfields and navaids that came
      // into view and removes those that left (rebuilding every divIcon per pan is costly in
      // Coherent). Reused per data object and symbol size band; a style change rebuilds all.
      var band = zoom >= 12 ? 2 : zoom >= 10 ? 1 : 0;
      var previous = symbols._gaKept instanceof Map ? symbols._gaKept : new Map();
      var kept = new Map();
      function reuse(item) {
        var entry = previous.get(item);
        if (!entry || entry.band !== band || kept.has(item) || !symbols.hasLayer(entry.marker)) return false;
        kept.set(item, entry);
        return true;
      }
      function keep(item, marker) {
        kept.set(item, {marker: marker, band: band});
        symbols.addLayer(marker);
      }
      var view = map.getBounds().pad(.12);
      var center = map.getCenter();
      var drawnCoverage = coverage;
      function inView(point) { return view.contains([point.lat, point.lon]); }
      function distance(point) { return Math.abs(point.lat - center.lat) + Math.abs(point.lon - center.lng); }
      if (zoom >= 8) {
        airports.concat(storedAirports).filter(function (item) {
          return inView(item.point) && style.airportVisible(item.raw);
        }).sort(function (a, b) { return distance(a.point) - distance(b.point); })
          .slice(0, zoom >= 12 ? 260 : zoom >= 10 ? 200 : 140).forEach(function (item) {
            if (reuse(item)) return;
            var point = item.point;
            var marker = style.airportMarker(L, [point.lat, point.lon], item.raw, zoom, pane, 'ga-airport-overlay-marker');
            marker.bindTooltip(escapePopupText(point.name), {direction: 'top', className: 'airspace-tooltip'});
            marker.on('click', function (event) {
              if (event.originalEvent) L.DomEvent.stop(event.originalEvent);
              window.openAirportInfoPopup(point);
            });
            keep(item, marker);
          });
      }
      if (zoom >= 9) navaids.filter(inView).slice(0, zoom >= 11 ? 240 : 120).forEach(function (point) {
        if (reuse(point)) return;
        // ICAO symbol per navaid type from the shared style; null when hidden in the panel.
        var marker = typeof style.navaidMarker === 'function'
          ? style.navaidMarker(L, [point.lat, point.lon], point, zoom, pane)
          : L.circleMarker([point.lat, point.lon], {
            pane: pane, renderer: renderer, radius: zoom >= 12 ? 4 : 3, color: '#67e8f9',
            fillColor: '#083344', fillOpacity: .95, weight: 1.6, bubblingMouseEvents: false
          });
        if (!marker) return;
        marker.bindTooltip(escapePopupText([point.identifier, point.name, point.frequencyValue].filter(Boolean).join(' / ')),
          {sticky: true, className: 'airspace-tooltip'});
        marker.on('click', function (event) {
          if (event.originalEvent) L.DomEvent.stop(event.originalEvent);
          openNavaidInfoPopup(point.raw);
        });
        keep(point, marker);
      });
      var stillShown = new Set();
      kept.forEach(function (entry) { stillShown.add(entry.marker); });
      symbols.eachLayer(function (marker) { if (!stillShown.has(marker)) symbols.removeLayer(marker); });
      symbols._gaKept = kept;
      style.updateReportingPoints(L, map, reporting, pane, reportingPoints, {
        ofmUrl: '/efb/v1/assets/ofm-reporting-points.json',
        isActive: function () { return coverage === drawnCoverage && map.hasLayer(content) && mounted(); }
      });
    }

    function cancel() {
      if (!pending) return;
      pending.controller.abort();
      pending = null;
    }
    function clear() {
      coverage = null;
      airspaces = [];
      airports = [];
      storedAirports = [];
      navaids = [];
      reportingPoints = [];
      polygons.clearLayers();
      polygons._gaLabels = [];
      symbols.clearLayers();
      if (reporting._gaVrpLayer) {
        reporting.removeLayer(reporting._gaVrpLayer);
        reporting._gaVrpLayer = null;
      }
    }
    function schedule() {
      clearTimeout(timer);
      panel.hidden = !map.hasLayer(layer);
      var zoom = map.getZoom();
      var settings = style.settings();
      var handoff = !panel.hidden && mounted() && settings.vfrHandoff &&
        zoom >= settings.vfrHandoffZoom && zoom < aeroHideZoom;
      var manualAero = map.hasLayer(overlayLayers.aero);
      var needTiles = handoff && !manualAero;
      if (needTiles && !map.hasLayer(openAipHandoffTiles)) openAipHandoffTiles.addTo(map);
      if (!needTiles && map.hasLayer(openAipHandoffTiles)) map.removeLayer(openAipHandoffTiles);
      if (manualAero) overlayLayers.aero.setOpacity(zoom >= aeroHideZoom ? 0 : aeroDefinition.options.opacity);
      updateBaseOpacity();
      if (panel.hidden || !mounted()) {
        cancel();
        layer.removeLayer(content);
        clear();
        return;
      }
      if (handoff) {
        cancel();
        layer.removeLayer(content);
        status.textContent = _hT('VFR-Kacheln im Nahbereich aktiv.');
        return;
      }
      layer.addLayer(content);
      timer = setTimeout(refresh, 240);
    }
    function supported(bounds) {
      return bounds.getNorth() - bounds.getSouth() <= 8 && bounds.getEast() - bounds.getWest() <= 15 &&
        bounds.getSouth() >= -85.051128 && bounds.getNorth() <= 85.051128 &&
        bounds.getWest() >= -180 && bounds.getEast() <= 180;
    }
    function refresh() {
      var view = map.getBounds();
      var zoom = map.getZoom();
      var band = Math.min(zoom, 9);
      if (zoom < 7 || !supported(view)) {
        cancel();
        clear();
        status.textContent = _hT('Für OpenAIP-Lufträume näher heranzoomen.');
        return;
      }
      if (coverage && coverage.contains(view) && loadedBand >= band && Date.now() - loadedAt < ttl) {
        cancel();
        status.textContent = '';
        if (styleDirty) draw();
        else drawLabelsAndSymbols();
        timer = setTimeout(refresh, Math.max(0, ttl - (Date.now() - loadedAt)));
        return;
      }
      if (pending && pending.bounds.contains(view) && pending.band >= band) return;
      cancel();
      if (coverage && !coverage.contains(view)) clear();
      var padded = view.pad(.2);
      var bounds = supported(padded) ? padded : view;
      var controller = window.gaProfileDataProvider.createAbortController();
      var job = {bounds: bounds, band: band, controller: controller};
      pending = job;
      status.textContent = _hT('OpenAIP-Lufträume werden geladen \u2026');
      window.gaGetEfbMapAviation({
        west: bounds.getWest(), south: bounds.getSouth(), east: bounds.getEast(), north: bounds.getNorth()
      }, zoom, controller.signal).then(function (snapshot) {
        if (pending !== job) return;
        if (!snapshot || !Array.isArray(snapshot.airspaces)) throw new Error('invalid_map_airspaces');
        var seen = new Set();
        airspaces = snapshot.airspaces.filter(function (item) {
          var id = item && (item._id || item.id);
          if (!item || !item.geometry || !Array.isArray(item.geometry.coordinates)) return false;
          if (!id) return true;
          if (seen.has(id)) return false;
          seen.add(id);
          return true;
        });
        airports = (snapshot.airports || []).map(function (raw) {
          return {raw: raw, point: normalizeOpenAipAirportForPopup(raw)};
        }).filter(function (item) { return !!item.point; });
        navaids = (snapshot.navaids || []).map(function (raw) {
          var point = normalizeOpenAipNavaidForPopup(raw, 'openaip');
          if (point) point.raw = raw;
          return point;
        }).filter(Boolean);
        reportingPoints = (snapshot.reportingPoints || []).map(function (raw) {
          var coords = raw.geometry && raw.geometry.coordinates;
          return {lat: coords ? coords[1] : raw.lat, lon: coords ? coords[0] : raw.lon, name: raw.name};
        });
        coverage = bounds;
        loadedBand = band;
        loadedAt = Date.now();
        loadStoredAirports();
        draw();
        status.textContent = '';
        pending = null;
        timer = setTimeout(refresh, ttl);
        if (zoom >= 8 && !globalAirports) window.loadGlobalAirports().then(function () {
          if (coverage !== bounds || !map.hasLayer(content)) return;
          loadStoredAirports();
          drawLabelsAndSymbols();
        }).catch(function () {});
      }).catch(function (error) {
        if (pending !== job) return;
        pending = null;
        report('warn', 'aviation', 'map-airspaces', 'OpenAIP-Lufträume derzeit nicht verfügbar.', String(error && error.message || error));
        status.textContent = _hT('OpenAIP-Lufträume derzeit nicht verfügbar.');
        timer = setTimeout(refresh, 60000);
      });
    }
    layer.on('add remove', schedule);
    overlayLayers.aero.on('add remove', schedule);
    map.on('moveend zoomend', schedule);
    schedule();
  }

  // Colours of the desktop-rendered "VFR Vektor (OSM)" map, stored with the
  // EFB preferences on this device. Coherent has no colour input: a swatch
  // button steps through a small palette, numbers use -/+ buttons. Each colour
  // set is a ?s= variant of the tile URL with its own tracker cache folder.
  var vectorStyleTimer = 0;
  function vectorTileUrl() {
    var definition = API.BASE_LAYERS.filter(function (entry) { return entry.id === 'vfr-vector'; })[0];
    if (!definition) return '';
    var encoded = API.encodeVectorStyle ? API.encodeVectorStyle(preferences.vectorStyle) : '';
    return definition.localUrl + (encoded ? '?s=' + encoded : '');
  }
  function applyVectorStyleUrl(delayMs) {
    clearTimeout(vectorStyleTimer);
    vectorStyleTimer = setTimeout(function () {
      var layer = baseLayers['vfr-vector'];
      var url = vectorTileUrl();
      if (layer && url && typeof layer.setUrl === 'function' && layer._url !== url) layer.setUrl(url);
    }, delayMs || 0);
  }

  function installVectorStyleControl(section) {
    if (!baseLayers['vfr-vector'] || !API.VECTOR_STYLE_KEYS || !API.normalizeVectorStyle) return;
    preferences.vectorStyle = API.normalizeVectorStyle(preferences.vectorStyle);
    var wrap = document.createElement('div');
    wrap.className = 'ga-base-dim-control ga-vector-style-control';
    var header = document.createElement('div');
    header.className = 'ga-base-dim-row ga-vector-style-header';
    var title = createLayerGroupTitle('VFR Vektor: Farben');
    var toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'ga-base-dim-btn ga-vector-style-toggle';
    header.appendChild(title);
    header.appendChild(toggle);
    wrap.appendChild(header);
    var body = document.createElement('div');
    body.className = 'ga-vector-style-body';
    wrap.appendChild(body);
    var open = false;
    function showOpen() {
      body.style.display = open ? '' : 'none';
      toggle.textContent = open ? '-' : '+';
      toggle.setAttribute('aria-label', _hT(open ? 'Farben zuklappen' : 'Farben aufklappen'));
    }
    toggle.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      open = !open;
      showOpen();
    });
    var refreshers = [];
    function changed() {
      savePreferences();
      refreshers.forEach(function (refresh) { refresh(); });
      applyVectorStyleUrl(500);
    }
    function row(label) {
      var node = document.createElement('div');
      node.className = 'ga-base-dim-row ga-vector-style-row';
      var name = document.createElement('span');
      name.className = 'ga-vector-style-name';
      name.textContent = _hT(label);
      node.appendChild(name);
      body.appendChild(node);
      return node;
    }
    function colourRow(label, key) {
      var node = row(label);
      var swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = 'ga-base-dim-btn ga-vector-style-swatch';
      swatch.setAttribute('aria-label', _hT(label) + ': ' + _hT('nächste Farbe'));
      swatch.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        var palette = API.VECTOR_STYLE_PALETTES[key];
        var index = palette.indexOf(preferences.vectorStyle[key]);
        preferences.vectorStyle[key] = palette[(index + 1) % palette.length];
        changed();
      });
      node.appendChild(swatch);
      refreshers.push(function () { swatch.style.backgroundColor = preferences.vectorStyle[key]; });
    }
    function numberRow(label, key) {
      var range = API.VECTOR_STYLE_RANGES[key];
      var node = row(label);
      var value = document.createElement('span');
      value.className = 'ga-base-dim-value ga-vector-style-value';
      function step(text, delta, aria) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'ga-base-dim-btn';
        button.textContent = text;
        button.setAttribute('aria-label', _hT(label) + ' ' + _hT(aria));
        button.addEventListener('click', function (event) {
          event.preventDefault();
          event.stopPropagation();
          var next = Number(preferences.vectorStyle[key]) + delta * range.step;
          preferences.vectorStyle[key] = Math.max(range.min, Math.min(range.max, next));
          changed();
        });
        return button;
      }
      node.appendChild(step('-', -1, 'verringern'));
      node.appendChild(value);
      node.appendChild(step('+', 1, 'erhöhen'));
      refreshers.push(function () { value.textContent = preferences.vectorStyle[key] + ' %'; });
    }
    colourRow('Orte', 'settlement');
    numberRow('Orte Deckkraft', 'settlementOpacity');
    colourRow('Wald', 'wood');
    numberRow('Wald Deckkraft', 'woodOpacity');
    colourRow('Gewässer', 'water');
    colourRow('Autobahn', 'motorway');
    colourRow('Bundesstraße', 'trunk');
    colourRow('Bahn', 'rail');
    numberRow('Relief', 'hillshade');
    numberRow('Schriftgröße', 'labelSize');
    var resetRow = document.createElement('div');
    resetRow.className = 'ga-base-dim-row';
    var reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'ga-base-dim-btn ga-tile-cache-toggle';
    reset.textContent = _hT('Standardfarben');
    reset.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      preferences.vectorStyle = API.normalizeVectorStyle({});
      changed();
    });
    resetRow.appendChild(reset);
    body.appendChild(resetRow);
    var hint = document.createElement('div');
    hint.className = 'ga-base-dim-hint';
    hint.textContent = _hT('Nur für „VFR Vektor (OSM, über Desktop-App)“. Gespeichert auf diesem Gerät.');
    body.appendChild(hint);
    if (L.DomEvent) {
      L.DomEvent.disableClickPropagation(wrap);
      L.DomEvent.disableScrollPropagation(wrap);
    }
    section.appendChild(wrap);
    refreshers.forEach(function (refresh) { refresh(); });
    showOpen();
    applyVectorStyleUrl(0);
  }

  function redrawTileLayers() {
    if (openAipHandoffTiles && map.hasLayer(openAipHandoffTiles)) openAipHandoffTiles.redraw();
    [baseLayers, regionalLayers, overlayLayers].forEach(function (group) {
      Object.keys(group).forEach(function (id) {
        var layer = group[id];
        if (map && map.hasLayer(layer) && typeof layer.redraw === 'function') layer.redraw();
      });
    });
  }

  function installTileCacheControl(section) {
    var wrap = document.createElement('div');
    wrap.className = 'ga-base-dim-control ga-tile-cache-control';
    wrap.appendChild(createLayerGroupTitle('Kartenspeicher'));
    var row = document.createElement('div');
    row.className = 'ga-base-dim-row';
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'ga-base-dim-btn ga-tile-cache-toggle';
    var state = document.createElement('span');
    state.className = 'ga-base-dim-value';
    // State and action stay separate: the state reads "an/aus", the button names
    // what it does (field test 20.11.2026: "Aus" was read as the current state).
    function render() {
      var on = tileCachePreferred();
      button.textContent = on ? _hT('Ausschalten') : _hT('Einschalten');
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
      state.textContent = on ? _hT('An: Karten über den Tracker, auf dem PC gespeichert') : _hT('Aus: Karten direkt aus dem Internet');
    }
    button.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      preferences.tileCache = !tileCachePreferred();
      savePreferences();
      render();
      tileHealthReported = {};
      redrawTileLayers();
      report('info', 'map-tile', 'cache', preferences.tileCache ? 'Kartenspeicher eingeschaltet' : 'Kartenspeicher ausgeschaltet', '');
    });
    row.appendChild(state);
    row.appendChild(button);
    wrap.appendChild(row);
    var hint = document.createElement('div');
    hint.className = 'ga-base-dim-hint';
    hint.textContent = _hT('Bleiben Kacheln schwarz, hier ausschalten. OpenStreetMap-Karten laden immer über den Tracker.');
    wrap.appendChild(hint);
    if (L.DomEvent) {
      L.DomEvent.disableClickPropagation(wrap);
      L.DomEvent.disableScrollPropagation(wrap);
    }
    section.appendChild(wrap);
    render();
  }

  // window.gaMapMotionActive: true while the map pans or zooms. The shared height profile
  // (profile.js) then paints at most 4x/s and reuses its last strip measurement; one full
  // frame follows when the movement ends. A 2-s guard clears a flag whose end event is lost.
  function trackMapMotion(targetMap) {
    var guard = null;
    function stop() {
      clearTimeout(guard);
      if (!window.gaMapMotionActive) return;
      window.gaMapMotionActive = false;
      window.vpBgNeedsUpdate = true;
      if (typeof window.vpRequestMapProfileFrameNow === 'function') window.vpRequestMapProfileFrameNow();
    }
    targetMap.on('movestart zoomstart', function () {
      window.gaMapMotionActive = true;
      clearTimeout(guard);
      guard = setTimeout(stop, 2000);
    });
    targetMap.on('moveend zoomend', stop);
  }

  function initializeMap() {
    if (!L || !API || map) return;
    map = L.map('map', {
      center: [API.DEFAULT_CENTER.lat, API.DEFAULT_CENTER.lon],
      zoom: API.DEFAULT_CENTER.zoom,
      zoomControl: true,
      attributionControl: true,
      preferCanvas: true,
      maxZoom: 18,
      fadeAnimation: false,
      zoomAnimation: true,
      markerZoomAnimation: true
    });

    installMapDragZoomControl(map);
    trackMapMotion(map);

    // Coherent has no browser back button: credits must never navigate the EFB.
    if (map.attributionControl) {
      map.attributionControl.setPrefix('Leaflet');
      var attributionContainer = map.attributionControl.getContainer();
      if (attributionContainer) {
        attributionContainer.addEventListener('click', function (event) {
          event.preventDefault();
          event.stopPropagation();
        });
      }
    }

    createStablePane('gaBasePane', 200);
    createStablePane('gaVfrPane', 280);
    createStablePane('gaOpenAipPane', 285);
    createStablePane('gaOfficialChartPane', 310);
    createStablePane('gaSatelliteWeatherPane', 330);
    createStablePane('gaWeatherPane', 340);
    createStablePane('gaRoutePane', 430);
    createStablePane('gaGeometryPane', 440);
    createStablePane('gaPreviewPane', 445);
    createStablePane('gaDrawingPane', 450);
    createStablePane('gaWaypointPane', 460);
    createStablePane('gaAircraftPane', 500);
    routeRenderer = presentation.createEfbSvgRenderer(L, { pane: 'gaRoutePane' });
    geometryRenderer = presentation.createEfbSvgRenderer(L, { pane: 'gaGeometryPane' });
    previewRenderer = presentation.createEfbSvgRenderer(L, { pane: 'gaPreviewPane' });

    var baseControl = {};
    var overlayControl = {};
    API.BASE_LAYERS.forEach(function (definition) {
      var layer = createTileLayer(definition, 'gaBasePane');
      baseLayers[definition.id] = layer;
      baseControl[definition.label] = layer;
    });
    API.OVERLAY_LAYERS.forEach(function (definition) {
      var layer = createTileLayer(definition, overlayPaneName(definition));
      overlayLayers[definition.id] = layer;
      overlayControl[definition.label] = layer;
    });
    if (window.gaOpenAipOverlayStyle) {
      overlayLayers.openaip = L.layerGroup([], {attribution: 'OpenAIP / GA Aviation DB'});
      overlayControl[_hT('OpenAIP-Lufträume')] = overlayLayers.openaip;
    }
    overlayLayers.radar = createMapRadarOverlay(map, 'gaWeatherPane');
    // Regional base maps share the base pane and are listed before overlays.
    var layerMenuOverlays = {};
    (API.REGIONAL_BASE_LAYERS || []).forEach(function (definition) {
      var layer = createTileLayer(definition, 'gaBasePane');
      regionalLayers[definition.id] = layer;
      layerMenuOverlays[definition.label] = layer;
    });
    Object.keys(overlayControl).forEach(function (label) { layerMenuOverlays[label] = overlayControl[label]; });
    (baseLayers[preferences.baseLayer] || baseLayers.topo).addTo(map);
    preferences.regionalBases.forEach(function (id) {
      if (!regionalLayers[id]) return;
      stackRegionalLayer(id);
      regionalLayers[id].addTo(map);
    });
    preferences.overlays.forEach(function (id) {
      if (overlayLayers[id] && (id !== 'radar' || localStorage.getItem('ga_radar_active') !== 'false')) overlayLayers[id].addTo(map);
    });
    updateBaseOpacity();
    layerControl = L.control.layers(baseControl, layerMenuOverlays, { collapsed: true, position: 'topright' }).addTo(map);
    configureMapLayerControl(map, layerControl);
    var weatherRenderer = presentation.createEfbSvgRenderer(L, { pane: 'gaWeatherPane' });
    var weatherControls = window.gaInstallEfbMapWeather(map, weatherRenderer);
    installMapWeatherQuickControls(map, layerControl, overlayLayers.radar, 'gaSatelliteWeatherPane', weatherControls);
    // L.control.layers assigns its own auto zIndex to every listed layer;
    // restore the regional stacking afterwards in the saved order.
    preferences.regionalBases.forEach(function (id) { stackRegionalLayer(id); });
    decorateLayerControlGroups(layerControl);
    installBaseDimControl(layerControl);
    if (overlayLayers.openaip) installOpenAipOverlay(layerControl, overlayLayers.openaip);
    applyDesktopRenderAvailability();
    routeLayer = L.layerGroup().addTo(map);
    geometryLayer = L.layerGroup().addTo(map);
    previewLayer = L.layerGroup().addTo(map);
    map.on('baselayerchange', function (event) {
      Object.keys(baseLayers).some(function (id) {
        if (baseLayers[id] !== event.layer) return false;
        preferences.baseLayer = id;
        return true;
      });
      updateBaseOpacity();
      savePreferences();
      reportVectorMapView();
    });
    map.on('overlayadd overlayremove', function (event) {
      var regionalId = regionalIdForLayer(event && event.layer);
      if (regionalId) {
        preferences.regionalBases = preferences.regionalBases.filter(function (id) { return id !== regionalId; });
        if (event.type === 'overlayadd') {
          preferences.regionalBases.push(regionalId);
          stackRegionalLayer(regionalId);
        }
        savePreferences();
        return;
      }
      preferences.overlays = Object.keys(overlayLayers).filter(function (id) { return map.hasLayer(overlayLayers[id]); });
      updateBaseOpacity();
      savePreferences();
    });
    window.map = map;
    bindAutoFollowMapInteractionHandlers();
    map.on('moveend zoomend', function () { window.scheduleTerrainAvoidOverlayUpdate(true); clearTimeout(snapTimer); snapTimer = setTimeout(refreshSnapCandidates, 600); });
    setInterval(refreshSnapCandidates, 60000);
    refreshSnapCandidates();
    map.on('click', handleMapClick);
    map.on('contextmenu', function (event) {
      clearMapContextPress();
      mapContextSuppressClickUntil = Date.now() + 900;
      openMapContextInfo(event.latlng, 'contextmenu');
    });
    map.on('popupclose', window.gaMapContextPopupClosed);
    bindMapContextLongPress();
    window.map = map;
    window.renderMainRoute = function() { if(mapSnapshot) renderRoute(mapSnapshot); };
    window.gaMapDrawingHost = {
      pathOptions: {pane: 'gaDrawingPane', renderer: L.svg({pane:'gaDrawingPane'})},
      changed: function(active) {
        map.getPane('gaRoutePane').style.pointerEvents = active ? 'none' : '';
        if(active && contextPickActive) toggleMapContextPick();
      }
    };
    bindMapDrawEvents();
    ensureMapDrawLayer();
    initMapDrawFloatingButton();
    var warningHeader = document.querySelector('#mapTableOverlay .pinboard-header');
    if (warningHeader && window.ResizeObserver) new ResizeObserver(positionAirspaceBanner).observe(warningHeader);
    if (byId('routeProgressBar') && window.ResizeObserver) new ResizeObserver(positionAirspaceBanner).observe(byId('routeProgressBar'));
    positionAirspaceBanner();
    window.addEventListener('ga-efb-layout-change', function () {
      scheduleLayoutDiagnostic();
      window.requestAnimationFrame(function () {
        positionAirspaceBanner();
        [['mapHintsMenu','mapHintsBtn',false],['mapVoiceMenu','mapVoiceBtn',false],['vpSettingsMenu','btnVpSettings',true]].forEach(function(pair) {
          var menu = byId(pair[0]), button = byId(pair[1]);
          if (menu && button && menu.style.display === 'block') window._positionFloatingMenuInViewport(menu, button, pair[2]);
        });
        if (window.gaEfbRefreshDrawerLayout) window.gaEfbRefreshDrawerLayout();
        if (window.GAEfbFloatingLayout) window.GAEfbFloatingLayout.refresh();
        if (typeof window.throttledRenderProfiles === 'function') window.throttledRenderProfiles();
      });
    });
    window.addEventListener('resize', function () {
      syncToolbarLayout();
      positionAirspaceBanner();
      map.invalidateSize(false);
      renderProfile();
      positionMapHintsMenuInViewport();
      renderRouteLegLabels();
    });
    map.on('zoomend', function() { renderRouteLegLabels(); });
    buildCompass();
    scheduleLayoutDiagnostic();
    window.setTimeout(function () { map.invalidateSize(false); }, 60);
  }

  window.gaMapFollowChanged = function(value) {
    preferences.follow = value;
    savePreferences();
  };

  function setFollow(value) {
    toggleAutoFollow(!!value);
  }

  function planeIcon() {
    return L.divIcon({
      className: 'live-plane-marker',
      html: window.GAMapLivePresentation.aircraftHtml(window.gaOwnPlaneIconKind),
      iconSize: [0, 0],
      iconAnchor: [0, 0]
    });
  }

  // Own aircraft glow + height shadow on the rotated <svg> (ownPlaneSvgFilter),
  // set together with the rotation so the shadow keeps falling south-east.
  var lastOwnPlaneFilter = null, lastOwnPlaneSvg = null;
  function applyOwnPlaneFilter(svg, heading) {
    var pres = window.GAMapLivePresentation;
    if (!svg || !pres || !pres.ownPlaneSvgFilter) return;
    if (svg !== lastOwnPlaneSvg) { lastOwnPlaneSvg = svg; lastOwnPlaneFilter = null; }
    var data = window.lastLiveFlightData || {};
    var agl = data.onGround === true ? 0 : Number(data.aglFt);
    var filter = pres.ownPlaneSvgFilter(agl, window.getIconShadowSettings ? window.getIconShadowSettings() : null, (heading != null ? heading : planeHeading) || 0);
    if (filter !== lastOwnPlaneFilter) { lastOwnPlaneFilter = filter; svg.style.filter = filter; }
  }
  window.refreshOwnPlaneShadow = function() {
    lastOwnPlaneFilter = null;
    var element = planeMarker && planeMarker.getElement();
    applyOwnPlaneFilter(element && element.querySelector('svg'));
  };

  // Traffic on the EFB map: same symbols, warning colours, blinking and shadows
  // as the web app (traffic-map-layer.js). Map menu switch "Traffic".
  var trafficLayer = null, trafficMapData = [], trafficReceivedAt = 0, trafficRenderedAt = 0, trafficListAt = null, lastTrafficReportKey = '';
  function trafficVisible() { return window.isMapHintEnabled('traffic'); }
  function trafficOwnState() {
    var data = window.lastLiveFlightData || {};
    var agl = Number(data.aglFt);
    return flight ? { lat: flight.lat, lon: flight.lon, alt: flight.altFt, hdg: flight.headingDeg,
      gs: Number(data.gsKts) || 0, vs: Number(data.vsFpm) || 0, onGround: data.onGround === true,
      groundFt: isFinite(agl) ? flight.altFt - agl : null } : null;
  }
  function getTrafficLayer() {
    if (!map || !window.GATrafficMapLayer) return null;
    if (!trafficLayer) trafficLayer = window.GATrafficMapLayer.createTrafficMapLayer({ map: map, L: L, getOwn: trafficOwnState });
    return trafficLayer;
  }
  function clearTraffic() {
    trafficMapData = []; trafficReceivedAt = 0; trafficListAt = null;
    if (trafficLayer) trafficLayer.clear();
  }
  function renderTraffic(force) {
    var layer = getTrafficLayer();
    if (!layer) return;
    if (!trafficVisible()) {
      layer.clear();
      if (lastTrafficReportKey !== 'off') { lastTrafficReportKey = 'off'; report('info', 'traffic-map', 'hidden', 'Traffic-Schalter aus', 'received=' + trafficMapData.length); }
      return;
    }
    // At most once per second: levels follow the own position between lists.
    var now = Date.now();
    if (!force && now - trafficRenderedAt < 1000) return;
    trafficRenderedAt = now;
    layer.update(trafficMapData);
    // Field diagnosis: what arrived and what is on the map, only on change.
    var key = trafficMapData.length + '/' + layer.count() + '/' + Math.round(map.getZoom());
    if (key !== lastTrafficReportKey) {
      lastTrafficReportKey = key;
      report('info', 'traffic-map', 'render', 'Verkehr auf der Karte',
        'received=' + trafficMapData.length + ' markers=' + layer.count() + ' zoom=' + Math.round(map.getZoom() * 10) / 10
        + ' ground=' + trafficMapData.filter(function(ac) { return ac.gnd; }).length + ' switch=' + (trafficVisible() ? 'on' : 'off'));
    }
  }
  function receiveTraffic(payload) {
    var all = window.GAMapLivePresentation.filterTraffic(payload.traffic, payload);
    window.vpTrafficData = all.filter(function(ac) { return !ac.gnd; });
    var fresh = payload.trafficAt !== trafficListAt;
    if (fresh) { trafficListAt = payload.trafficAt; trafficReceivedAt = Date.now(); }
    // No new list for 15 s (tracker hibernating, sim paused): contacts disappear.
    if (Date.now() - trafficReceivedAt > 15000) { trafficMapData = []; if (trafficLayer) trafficLayer.clear(); return; }
    trafficMapData = all;
    renderTraffic(fresh);
  }
  window.refreshTrafficIcons = function() { if (trafficLayer && trafficVisible()) trafficLayer.refresh(trafficMapData); };
  window.gaEfbClearTraffic = clearTraffic;
  window.applyTrafficVisibility = function() { renderTraffic(true); };
  // The audio client reports the tracker's level per contact (single source).
  if (typeof window.awmTrackerTrafficLevels !== 'function') {
    window.awmTrackerTrafficLevels = function(levels) {
      var next = levels && typeof levels === 'object' ? levels : null;
      var same = JSON.stringify(next) === JSON.stringify(window.vpTrafficLevels == null ? null : window.vpTrafficLevels);
      window.vpTrafficLevels = next;
      if (!same) window.refreshTrafficIcons();
    };
  }
  // The audio client reports which contacts the tracker warns about (blinking).
  if (typeof window.awmTrackerTrafficAlerting !== 'function') {
    window.awmTrackerTrafficAlerting = function(ids) {
      var next = Array.isArray(ids) ? ids.map(String) : null;
      var prev = window.vpTrafficAlertingIds;
      var same = (prev == null && next == null) || (Array.isArray(prev) && Array.isArray(next) && prev.join() === next.join());
      window.vpTrafficAlertingIds = next;
      if (!same) window.refreshTrafficIcons();
    };
  }

  // Icon class chosen in the map menu: swap the marker in place.
  window.refreshOwnPlaneIcon = function() {
    if (!planeMarker) return;
    planeMarker.setIcon(planeIcon());
    var element = planeMarker.getElement();
    if (element) element.classList.toggle('low-fps-plane', window.isMapHintEnabled('lowFps'));
    if (planeHeading != null) rotatePlane(planeHeading);
  };

  function rotatePlane(heading) {
    var element = planeMarker && planeMarker.getElement();
    var svg = element && element.querySelector('svg');
    if (svg) svg.style.transform = 'rotate(' + heading + 'deg)';
    applyOwnPlaneFilter(svg, heading);
  }

  function saveLiveTrail() {
    window.clearTimeout(liveTrailSaveTimer);
    liveTrailSaveTimer = 0;
    if (!liveTrailSession) return;
    try { sessionStorage.setItem(TRAIL_STORAGE_KEY, JSON.stringify({sessionId: liveTrailSession, points: liveTrailPoints})); } catch (_) {}
  }

  function clearLiveTrail() {
    liveTrailPoints = [];
    if (liveTrail) liveTrail.setLatLngs([]);
    window.clearTimeout(liveTrailSaveTimer);
    liveTrailSaveTimer = 0;
    try { sessionStorage.removeItem(TRAIL_STORAGE_KEY); } catch (_) {}
  }

  function syncLiveTrailSession(payload) {
    var id = String(payload.viewSessionId || '');
    if (id !== liveTrailSession) {
      var saved = null;
      try { saved = JSON.parse(sessionStorage.getItem(TRAIL_STORAGE_KEY)); } catch (_) {}
      clearLiveTrail();
      liveTrailSession = id;
      liveTrailPoints = window.GAMapLivePresentation.restoreTrail(saved, id);
      if (liveTrail) liveTrail.setLatLngs(liveTrailPoints);
    }
    if (payload.available === false) clearLiveTrail();
  }

  function recordLiveTrail(lat, lon) {
    var next = window.GAMapLivePresentation.appendTrailPoint(liveTrailPoints, lat, lon, function(a,b) { return map.distance(a,b); });
    var trimmed = next && next !== liveTrailPoints;
    if (next) liveTrailPoints = next;
    if (!liveTrail && liveTrailPoints.length) liveTrail = L.polyline(liveTrailPoints,
      Object.assign({}, window.GAMapLivePresentation.TRAIL_STYLE, {pane:'gaRoutePane',renderer:routeRenderer || undefined})).addTo(map);
    else if (liveTrail && next) {
      if (trimmed) liveTrail.setLatLngs(liveTrailPoints);
      else liveTrail.addLatLng(liveTrailPoints[liveTrailPoints.length - 1]);
    }
    // Snapshot/render remains immediate. Bound synchronous storage work to once
    // per two seconds and flush on pagehide for a view reload.
    if (next && !liveTrailSaveTimer && liveTrailSession) liveTrailSaveTimer = window.setTimeout(saveLiveTrail, 2000);
  }

  var localNavigationState = {};
  function refreshLocalNavigation() {
    if (!mapSnapshot) return;
    var points = mapSnapshot.route.waypoints;
    localNavigationState.selectedIndex = previewWaypointIndex;
    mapSnapshot.navigation = flight ? window.GAMapNavigationGeometry.buildNavigation(flight, points,
      window.GAMapNavigationGeometry.buildLegs(points), localNavigationState) : null;
    if (mapSnapshot.navigation) previewWaypointIndex = localNavigationState.selectedIndex;
  }
  function renderFlight(payload) {
    if (!payload) { disconnectFlight(); return; }
    syncLiveTrailSession(payload);
    var normalized = API.normalizeFlightSnapshot(payload);
    if (!normalized || !normalized.capturedAt) { disconnectFlight(); return; }
    if (Date.now() - normalized.capturedAt > 15000) {
      disconnectFlight(true);
      return;
    }
    if (flight && flight.capturedAt === normalized.capturedAt) return;
    var previous = flight;
    telemetryRetained = false;
    if (byId('liveTelemetryBox').classList.contains('ga-telemetry-stale')) byId('liveTelemetryBox').classList.remove('ga-telemetry-stale');
    flight = normalized;
    refreshLocalNavigation();
    window.lastLiveFlightData = payload.flight || {};
    window.refreshOwnPlaneShadow();
    // The watch needs the position for sunrise/sunset, QNH and temperature;
    // the tracker sends it next to the flight values, not inside them.
    window.GADisplayClock.observe(payload.flight
      ? Object.assign({}, payload.flight, { lat: normalized.lat, lon: normalized.lon }) : null, normalized.capturedAt);
    window.lastLiveTerrainFt = Number.isFinite(Number(payload.flight && payload.flight.aglFt))
      ? flight.altFt - Number(payload.flight.aglFt) : null;
    if (Array.isArray(payload.traffic)) receiveTraffic(payload);
    recordLiveTrail(flight.lat, flight.lon);
    if (!planeMarker) {
      // "Zentrieren" was on before the EFB restarted: show the aircraft at once
      // instead of the zoomed-out start view.
      if (preferences.follow && !initialFollowCentered) {
        initialFollowCentered = true;
        map.setView([flight.lat, flight.lon], Math.max(map.getZoom(), 12), { animate: false });
      }
      planeMarker = L.marker([flight.lat, flight.lon], { icon: planeIcon(), pane: 'gaAircraftPane', zIndexOffset: 9999, interactive: false }).addTo(map);
      planeMarker.getElement().classList.toggle('low-fps-plane', window.isMapHintEnabled('lowFps'));
      planeHeading = flight.headingDeg;
      rotatePlane(flight.headingDeg);
    } else {
      var moved = !previous || map.distance([previous.lat, previous.lon], [flight.lat, flight.lon]) >= 0.5;
      if (moved) planeMarker.setLatLng([flight.lat, flight.lon]);
      var headingDelta = planeHeading == null ? 360 : Math.abs(((flight.headingDeg - planeHeading + 540) % 360) - 180);
      if (headingDelta >= 1) {
        rotatePlane(flight.headingDeg);
        planeHeading = flight.headingDeg;
      }
    }
    renderProfile();
    if (preferences.follow) {
      updateAutoFollowFromTelemetry(getAutoFollowLiveSample());
    }
    updateStandaloneTelemetry(flight);
    setText('currentPosRef', mapSnapshot && mapSnapshot.context.currentPosition || 'Position aktiv');
    var telemetry = byId('liveTelemetryBox');
    var current = byId('liveCurrentBox');
    setInfoBoxAvailability('liveTelemetryBox', !!telemetry);
    setInfoBoxAvailability('liveCurrentBox', !!current);
    updateCompass();
    renderProgress();
  }

  function targetIcon() {
    return L.divIcon({ className: 'ga-mission-target', html: 'T', iconSize: [22, 22], iconAnchor: [11, 11] });
  }

  var snapMode = true, snapCandidates = [], snapCoverage = null, snapLoadedAt = 0;
  var snapRequest = 0, snapPending = false, snapDirty = false, snapTimer = null;
  window.updateSnapButtonUI = function() {
    ['snapBtn', 'hintToggleSnapping'].forEach(function(id) {
      var button = byId(id); if (!button) return;
      button.disabled = false;
      button.innerText = snapMode ? _hT('🧲 Snapping (An)') : _hT('🧲 Snapping (Aus)');
      button.style.background = snapMode ? '#4da6ff' : '#444'; button.style.color = '#fff';
      button.title = _hT('Wegpunkte an Flugplätzen, Funkfeuern und Meldepunkten einrasten');
    });
  };
  window.toggleSnapMode = function() {
    snapMode = !snapMode; window.updateSnapButtonUI();
    if (!snapMode) { snapCandidates = []; snapCoverage = null; snapRequest++; }
    else refreshSnapCandidates();
  };
  function refreshSnapCandidates() {
    if (!map || !snapMode || map.getZoom() < 6) { snapCandidates = []; snapCoverage = null; return; }
    if (snapPending) { snapDirty = true; return; }
    var b = map.getBounds(), now = Date.now();
    if (snapCoverage && now - snapLoadedAt < 300000 && b.getWest() >= snapCoverage.west && b.getEast() <= snapCoverage.east &&
        b.getSouth() >= snapCoverage.south && b.getNorth() <= snapCoverage.north) return;
    var bounds = { west: Math.max(-180, b.getWest() - .1), east: Math.min(180, b.getEast() + .1),
      south: Math.max(-85, b.getSouth() - .1), north: Math.min(85, b.getNorth() + .1) };
    if (bounds.west >= bounds.east || bounds.south >= bounds.north) return;
    var sequence = ++snapRequest; snapPending = true;
    window.gaFetchNavpoints(bounds).then(function(entries) {
      if (sequence !== snapRequest || !snapMode) return;
      snapCandidates = Array.isArray(entries) ? entries : []; snapCoverage = bounds; snapLoadedAt = now;
    }).catch(function(error) { console.warn('[EFB Snapping]', error.message); })
      .then(function() { snapPending = false; if (snapDirty) { snapDirty = false; clearTimeout(snapTimer); snapTimer = setTimeout(refreshSnapCandidates, 600); } });
  }
  function snappedPoint(pos) {
    if (!snapMode || !map || map.getZoom() < 6) return null;
    return window.GAMapRouteEditCore.snap(pos, snapCandidates.filter(function(p) { return p.type === 'APT' || map.getZoom() >= 8; }),
      function(p) { return map.latLngToLayerPoint([p.lat, p.lng == null ? p.lon : p.lng]); });
  }
  var navigationDragging = false;
  var navigationClient = window.GAMapNavigationClient.create({
    request: function(intent, payload, revision) {
      return window.gaCockpitSessionClient.submitTool({ intent: intent, payload: payload, expectedRevision: revision,
        commandId: 'nav-' + Date.now() + '-' + Math.random().toString(36).slice(2) });
    },
    render: function(nav, pending) {
      if (!mapSnapshot || nav.id !== (mapSnapshot.routeEdit && mapSnapshot.routeEdit.id)) return;
      var next = Object.assign({}, mapSnapshot, { route: Object.assign({}, mapSnapshot.route, { waypoints: nav.points }) });
      var signature = mapRouteSignature(next);
      if (signature !== routeSignature) { mapSnapshot = next; renderRoute(next); routeSignature = signature; refreshLocalNavigation(); renderProgress(); updateCompass(); renderProfile(); }
    },
    error: function() { window.alert(_hT('Die Route wurde inzwischen geändert oder die Verbindung ist unterbrochen. Bitte die aktuelle Route prüfen.')); },
    refresh: function() { fetchJson('/api/v1/map', 5000).then(function(value) { renderMapPayload(safePayload(value)); }).catch(function() {}); }
  });
  function routeInsert(event) {
    if (mapDrawState.enabled || measureMode || navigationDragging || !mapSnapshot) return;
    var points = mapSnapshot.route.waypoints;
    var index = window.GAMapRouteEditCore.insertionIndex(points, event.latlng, function(a, b) {
      return map.distance([a.lat, a.lng == null ? a.lon : a.lng], [b.lat, b.lng == null ? b.lon : b.lng]);
    });
    navigationClient.edit({ action: 'insert', index: index, point: { lat: event.latlng.lat, lng: event.latlng.lng } });
    if (event.originalEvent) L.DomEvent.stopPropagation(event.originalEvent);
  }
  window.removeRouteWaypoint = function(index) { navigationClient.edit({ action: 'remove', index: index }); };

  function renderRoute(snapshot) {
    var previousRouteLayer = routeLayer;
    var previousGeometryLayer = geometryLayer;
    var previousPreviewLayer = previewLayer;
    var previousPreviewLine = previewLine;
    routeLayer = L.layerGroup();
    geometryLayer = L.layerGroup();
    previewLayer = L.layerGroup();
    previewLine = null;
    try {
      var waypoints = snapshot.route.waypoints;
      var latlngs = waypoints.map(function (point) { return [point.lat, point.lng == null ? point.lon : point.lng]; });
      // Umweg: blasse, nicht bedienbare Missionsroute hinter der cyanfarbenen Umweg-Route.
      var missionShadow = snapshot.detour && snapshot.missionRoute ? snapshot.missionRoute.waypoints : [];
      if (missionShadow.length > 1) {
        L.polyline(missionShadow.map(function (point) { return [point.lat, point.lng == null ? point.lon : point.lng]; }),
          { color: '#ff4444', opacity: 0.42, weight: 5, dashArray: '6,10', pane: 'gaGeometryPane', renderer: geometryRenderer || undefined, interactive: false }).addTo(geometryLayer);
        missionShadow.forEach(function (point, index) {
          L.circleMarker([point.lat, point.lng == null ? point.lon : point.lng], { pane: 'gaGeometryPane', radius: index === 0 || index === missionShadow.length - 1 ? 6 : 4,
            color: '#ff4444', weight: 2, opacity: 0.35, fillColor: point.isPOI ? '#b266ff' : '#ff4444', fillOpacity: 0.25, interactive: false, renderer: geometryRenderer || undefined }).addTo(geometryLayer);
        });
      }
      var routeLine = L.polyline(latlngs, { color: snapshot.detour ? '#00c8ff' : '#ff4444', opacity: 1, weight: 7, dashArray: window.isMapHintEnabled('lowFps') ? null : '10,10', pane: 'gaRoutePane', renderer: routeRenderer || undefined, interactive: false }).addTo(routeLayer);
      var routeHitbox = null;
      if (!measureMode && !mapDrawState.enabled && snapshot.routeEdit && snapshot.routeEdit.editable) {
        routeHitbox = L.polyline(latlngs, { weight: 44, opacity: 0, interactive: true, bubblingMouseEvents: false, pane: 'gaRoutePane', renderer: routeRenderer || undefined }).addTo(routeLayer).on('click', routeInsert);
      }
      waypoints.forEach(function (point, index) {
        var canDrag = !measureMode && !mapDrawState.enabled && snapshot.routeEdit && snapshot.routeEdit.editable && index > 0 && index < waypoints.length - 1 && !point.isPOI && !point.isPoiChainEndpoint && !point.isPoiChainReturnHome;
        var marker = L.marker([point.lat, point.lng == null ? point.lon : point.lng], { icon: L.divIcon(window.GAMapRouteEditCore.markerOptions(index, waypoints.length, point.isPOI)), pane: 'gaWaypointPane', interactive: !measureMode && !mapDrawState.enabled, draggable: !!canDrag }).addTo(routeLayer);
        if (canDrag) {

          marker.on('dragstart', function() { navigationDragging = true; });
          marker.on('drag', function(event) {
            var raw = event.latlng || marker.getLatLng(), closest = snappedPoint(raw);
            marker.setLatLng(closest ? [closest.lat, closest.lng] : raw);
            var line = waypoints.map(function(p) { return [p.lat, p.lng == null ? p.lon : p.lng]; });
            line[index] = marker.getLatLng(); routeLine.setLatLngs(line);
            if (routeHitbox) routeHitbox.setLatLngs(line);
          });
          marker.on('dragend', function() {
            navigationDragging = false;
            if (!mapSnapshot) return;
            var pos = marker.getLatLng(), closest = snappedPoint(pos);
            var point = closest ? { lat: closest.lat, lng: closest.lng, name: closest.name, radioKind: closest.radioKind || '', rppAirportIcao: closest.rppAirportIcao || '' } : { lat: pos.lat, lng: pos.lng };
            if (!navigationClient.edit({ action: 'move', index: index, point: point })) renderRoute(mapSnapshot);
          });
        }
        if (index === 0 || index === waypoints.length - 1) {
          window.bindRouteAirportPopup(marker, index === 0, marker.getLatLng());
        } else if (point.isPOI) {
          var poiPopup = document.createElement('strong');
          poiPopup.style.color = '#b266ff'; poiPopup.textContent = String(point.name || 'Missionsziel');
          marker.bindPopup(poiPopup);
        } else {
          marker.bindPopup('');
          marker.on('popupopen', function() {
            var info = window.gaMapContextHost.cachedFeature(marker.getLatLng());
            var airport = info && info.kind === 'airport' && window.getMapContextFeatureDistancePx(info, marker.getLatLng()) <= window.getAirportTapRadiusPx(18) ? info : null;
            var infoButton = airport ? '<button data-route-airport-info style="margin-top:5px; margin-right:4px; background:#235ea7; color:#fff; border:none; padding:4px 8px; cursor:pointer; border-radius:2px;">ℹ️ Info</button>' : '';
            var content = document.createElement('div');
            content.innerHTML = window.GAMapRouteEditCore.popup(point.name, index, infoButton);
            // Preserve the protected waypoint gate for routes this surface cannot edit.
            if (!canDrag) Array.from(content.querySelectorAll('[onclick]')).forEach(function(button){button.remove();});
            var infoControl = content.querySelector('[data-route-airport-info]');
            if(infoControl) infoControl.onclick = function(){window.openAirportInfoPopup({icao:airport.icao,name:airport.name,lat:airport.lat,lon:airport.lon,elevation:airport.elevationFt,country:airport.country});};
            marker.getPopup().setContent(content);
          });
        }
        marker.bindTooltip(point.name || ('WP ' + (index + 1)), { direction: 'top', offset: [0, -8], className: 'ga-route-label' });
      });
      var target = snapshot.missionGeometry && snapshot.missionGeometry.target;
      if (target) L.marker([target.lat, target.lon], { icon: targetIcon(), pane: 'gaGeometryPane' }).bindTooltip(target.name || 'Missionsziel').addTo(geometryLayer);
      // Abholpunkt der Empfangsszene, wie in der Web-App (oranger Punkt, „Abholteam“).
      var arrival = snapshot.missionGeometry && snapshot.missionGeometry.arrival;
      if (arrival) L.circleMarker([arrival.lat, arrival.lon], { pane: 'gaGeometryPane', radius: 5, color: '#111827', weight: 2, fillColor: '#ff9f1c', fillOpacity: 0.96, renderer: geometryRenderer || undefined })
        .bindTooltip(_hT('Abholteam'), { direction: 'top', opacity: 0.95 }).addTo(geometryLayer);
      var chain = snapshot.missionGeometry && snapshot.missionGeometry.poiChain || [];
      if (chain.length > 1) L.polyline(chain.map(function (point) { return [point.lat, point.lon]; }), { color: '#f2c12e', weight: 3, dashArray: '4,6', pane: 'gaGeometryPane', renderer: geometryRenderer || undefined }).addTo(geometryLayer);
      routeLayer.addTo(map);
      geometryLayer.addTo(map);
      previewLayer.addTo(map);
      if (!firstRouteFit && latlngs.length > 1 && !flight) {
        map.fitBounds(L.latLngBounds(latlngs), { padding: [35, 35] });
        firstRouteFit = true;
      }
      [previousRouteLayer, previousGeometryLayer, previousPreviewLayer].forEach(function (layer) {
        if (!layer || !map) return;
        try { layer.clearLayers(); } catch (_) {}
        try { map.removeLayer(layer); } catch (_) {}
      });
    } catch (error) {
      [routeLayer, geometryLayer, previewLayer].forEach(function (layer) {
        try { layer.clearLayers(); map.removeLayer(layer); } catch (_) {}
      });
      routeLayer = previousRouteLayer; geometryLayer = previousGeometryLayer; previewLayer = previousPreviewLayer; previewLine = previousPreviewLine;
      throw error;
    }
  }

  function mapRouteSignature(snapshot) {
    var parts = [String(snapshot.missionId || ''), String(snapshot.routeEdit && snapshot.routeEdit.id), String(snapshot.routeEdit && snapshot.routeEdit.editable), snapshot.detour ? 'detour' : ''];
    (snapshot.missionRoute && snapshot.missionRoute.waypoints || []).forEach(function (point) {
      parts.push(['m', point.lat, point.lng == null ? point.lon : point.lng].join(':'));
    });
    (snapshot.route && snapshot.route.waypoints || []).forEach(function (point) {
      parts.push(['w', point.id || '', point.name || '', point.lat, point.lng == null ? point.lon : point.lng, !!point.isPOI, !!point.isPoiChainEndpoint, !!point.isPoiChainReturnHome].join(':'));
    });
    var target = snapshot.missionGeometry && snapshot.missionGeometry.target;
    if (target) parts.push(['t', target.id || target.name || '', target.lat, target.lon].join(':'));
    var arrival = snapshot.missionGeometry && snapshot.missionGeometry.arrival;
    if (arrival) parts.push(['a', arrival.lat, arrival.lon].join(':'));
    (snapshot.missionGeometry && snapshot.missionGeometry.poiChain || []).forEach(function (point) {
      parts.push(['c', point.id || '', point.name || '', point.lat, point.lng == null ? point.lon : point.lng, !!point.isPOI, !!point.isPoiChainEndpoint, !!point.isPoiChainReturnHome].join(':'));
    });
    return parts.join('|');
  }

  function clearMapRoute() {
    if (!mapSnapshot) return;
    updateDetourBand(null);
    mapSnapshot = null; mapRevision = null; routeSignature = ''; localNavigationState = {};
    previewWaypointIndex = null; previewLine = null;
    [routeLayer, geometryLayer, previewLayer].forEach(function(layer){if(layer)layer.clearLayers();});
    navigationClient.receive({id:'',revision:0,editable:false,points:[],resetPoints:[]});
    var reset = document.querySelector('button[onclick="resetMainRoute()"]');
    if(reset)reset.disabled=true;
    updateFreeflightBriefing(null);
    renderProgress(); updateCompass(); renderProfile();
  }
  function updateFreeflightBriefing(snapshot) {
    var briefing = snapshot && snapshot.navigationOnly === true && snapshot.briefing && typeof snapshot.briefing === 'object'
      ? snapshot.briefing : null;
    var title = briefing ? String(briefing.title || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 1024) : '';
    var story = briefing ? String(briefing.story || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 32768) : '';
    // Weggeklickt (Schließknopf): bleibt zu, bis ein anderes Briefing kommt (Feldtest v733: Karte störte beim Ausflug).
    var signature = title + '|' + story;
    if ((!title && !story) || signature === freeflightBriefingDismissed) {
      if (freeflightBriefingCard) freeflightBriefingCard.style.display = 'none';
      return;
    }
    if (!freeflightBriefingCard) {
      freeflightBriefingCard = document.createElement('section');
      freeflightBriefingCard.id = 'trackerFreeflightBriefing';
      freeflightBriefingCard.setAttribute('aria-label', 'Freiflug-Briefing');
      freeflightBriefingCard.style.cssText = 'display:none; margin:8px 12px; padding:10px 14px; border:1px solid rgba(110,190,230,.42); border-radius:8px; background:rgba(5,18,28,.9); color:#e7f5ff; font:13px/1.45 Arial,sans-serif; max-height:150px; overflow:auto;';
      var heading = document.createElement('div');
      heading.setAttribute('data-role', 'freeflight-briefing-title');
      heading.style.cssText = 'font-weight:700; font-size:14px; margin-bottom:4px; padding-right:34px; color:#9edcff;';
      var close = document.createElement('button');
      close.type = 'button';
      close.setAttribute('data-role', 'freeflight-briefing-close');
      close.setAttribute('aria-label', _hT('Briefing schließen'));
      close.textContent = '\u00d7';
      close.style.cssText = 'position:absolute; top:4px; right:6px; width:30px; height:30px; border:0; border-radius:6px; background:rgba(110,190,230,.18); color:#e7f5ff; font:bold 18px/30px Arial,sans-serif; cursor:pointer; padding:0;';
      close.addEventListener('click', function () {
        freeflightBriefingDismissed = freeflightBriefingCard.getAttribute('data-signature') || '';
        freeflightBriefingCard.style.display = 'none';
      });
      freeflightBriefingCard.style.position = 'relative';
      var body = document.createElement('div');
      body.setAttribute('data-role', 'freeflight-briefing-story');
      body.style.whiteSpace = 'pre-wrap';
      freeflightBriefingCard.appendChild(heading);
      freeflightBriefingCard.appendChild(body);
      freeflightBriefingCard.appendChild(close);
      var container = document.querySelector('.maptable-content');
      var progress = byId('routeProgressBar');
      if (container && progress && progress.parentNode === container) container.insertBefore(freeflightBriefingCard, progress);
      else if (container) container.insertBefore(freeflightBriefingCard, container.firstChild);
    }
    freeflightBriefingCard.querySelector('[data-role="freeflight-briefing-title"]').textContent = title;
    freeflightBriefingCard.querySelector('[data-role="freeflight-briefing-story"]').textContent = story;
    freeflightBriefingCard.setAttribute('data-signature', signature);
    freeflightBriefingCard.style.display = 'block';
  }
  // Kein eigenes Band: Route Reset führt während eines Umwegs zurück zur Missionsroute.
  function updateDetourBand(snapshot) {
    var control = document.querySelector('button[onclick="resetMainRoute()"]');
    if (!control) return;
    var detour = !!(snapshot && snapshot.detour);
    if (detour) {
      if (control.getAttribute('data-ga-detour-title') == null) control.setAttribute('data-ga-detour-title', control.getAttribute('title') || '');
      control.setAttribute('title', _hT('Zurück zur Missionsroute (Umweg beenden)'));
      control.classList.add('route-reset--detour');
    } else if (control.getAttribute('data-ga-detour-title') != null) {
      control.classList.remove('route-reset--detour');
      var previous = control.getAttribute('data-ga-detour-title');
      if (previous) control.setAttribute('title', previous); else control.removeAttribute('title');
      control.removeAttribute('data-ga-detour-title');
    }
  }
  // Ziel des Freiflug-Passagiers (Etappe 6): eigene Markierung, unabhängig von Route und Mission.
  var companionGoalLayer = null, companionGoalKey = '';
  function renderCompanionGoal(goal) {
    var ok = goal && isFinite(goal.lat) && isFinite(goal.lon) && Math.abs(goal.lat) <= 90 && Math.abs(goal.lon) <= 180;
    var key = ok ? [goal.id || '', goal.name || '', goal.lat, goal.lon].join('|') : '';
    if (!map || key === companionGoalKey) return;
    companionGoalKey = key;
    if (companionGoalLayer) { try { map.removeLayer(companionGoalLayer); } catch (_) {} }
    companionGoalLayer = null;
    if (!key) return;
    var label = document.createElement('span');
    label.textContent = _hT('Ziel') + ': ' + String(goal.name || '').slice(0, 100);
    companionGoalLayer = L.marker([Number(goal.lat), Number(goal.lon)], { pane: 'gaGeometryPane', keyboard: false,
      icon: L.divIcon({ className: 'ga-companion-goal', html: '', iconSize: [20, 20], iconAnchor: [10, 10] }) })
      .bindTooltip(label, { direction: 'top', offset: [0, -10], className: 'ga-route-label' }).addTo(map);
  }
  function renderMapPayload(payload) {
    renderCompanionGoal(payload && payload.companionGoal);
    if (payload && payload.available === false) { clearMapRoute(); return; }
    if (!payload || payload.available !== true) return;
    var normalized = API.normalizeTrackerMapSnapshot(payload);
    if (!normalized) return;
    // Aktuell zustaendige Funkstelle vom Tracker (v700) fuer die Markierung im Radio-Menue.
    var radioCurrent = normalized.context && normalized.context.radioCurrent;
    var radioKey = function (c) { return c && c.frequency ? (c.name || '') + '|' + c.frequency : ''; };
    var radioBefore = radioKey(window.gaTrackerRadioCurrent);
    window.gaTrackerRadioCurrent = radioCurrent ? Object.assign({}, radioCurrent, { receivedAt: Date.now() }) : null;
    if (radioKey(radioCurrent) !== radioBefore && window.gaChecklistRadioCurrentChanged) window.gaChecklistRadioCurrentChanged();
    normalized.briefing = payload.navigationOnly === true && payload.briefing && typeof payload.briefing === 'object'
      ? { title: String(payload.briefing.title || '').slice(0, 1024), story: String(payload.briefing.story || '').slice(0, 32768) }
      : null;
    updateFreeflightBriefing(normalized);
    if (navigationDragging) return;
    if (normalized.routeEdit) navigationClient.receive({ id: normalized.routeEdit.id, revision: normalized.routeEdit.revision,
      editable: normalized.routeEdit.editable, resetPoints: normalized.routeEdit.resetPoints, points: normalized.route.waypoints, context: normalized.context,
      missionId: normalized.missionId, runId: normalized.runId });
    if (navigationClient.pending()) return;
    var resetControl = document.querySelector('button[onclick="resetMainRoute()"]');
    if (resetControl) resetControl.disabled = !(normalized.routeEdit && normalized.routeEdit.editable);
    updateDetourBand(normalized);
    var nextRouteSignature = mapRouteSignature(normalized);
    if (!mapSnapshot || nextRouteSignature !== routeSignature) {
      previewWaypointIndex = null;
      if (!mapSnapshot || (mapSnapshot.routeEdit && mapSnapshot.routeEdit.id) !== (normalized.routeEdit && normalized.routeEdit.id)) localNavigationState = {};
      mapSnapshot = normalized;
      mapRevision = normalized.revision;
      renderRoute(normalized);
      routeSignature = nextRouteSignature;
    } else {
      mapSnapshot = normalized;
      mapRevision = normalized.revision;
    }
    refreshLocalNavigation();
    var theme = normalized.context && normalized.context.theme;
    if (theme && !document.body.classList.contains('theme-' + theme)) applyTheme();
    renderProgress();
    updateCompass();
    renderProfile();
    var profile = normalized.profile;
    var profileDiagnostic = profile
      ? [profile.mode || 'unknown', profile.terrainAvailable ? 'terrain' : 'no-terrain', profile.points ? profile.points.length : 0,
        profile.obstacles ? profile.obstacles.length : 0, profile.airspaces ? profile.airspaces.length : 0].join(':')
      : 'missing';
    if (profileDiagnostic !== lastProfileDiagnostic) {
      lastProfileDiagnostic = profileDiagnostic;
      report(profile && profile.terrainAvailable ? 'info' : 'warn', 'map-profile', profile ? profile.mode || 'unknown' : 'missing',
        profile && profile.terrainAvailable ? 'Terrainprofil vom Tracker aktiv' : 'Trackerprofil enthaelt noch keine Terraindaten',
        profile ? 'points=' + (profile.points ? profile.points.length : 0) +
          ' obstacles=' + (profile.obstacles ? profile.obstacles.length : 0) +
          ' airspaces=' + (profile.airspaces ? profile.airspaces.length : 0) : '');
    }
  }

  var interruptionRecheckTimer = null;
  var interruptionPreviousStatus = '';
  var interruptionPreviousRun = '';
  var resumedNoticeUntil = 0;
  var resumedNoticeKey = '';
  // The World Map send of the save state, remembered until route or run change.
  var resumeTransferredKey = '';
  function resumeTransferKey(control, view) {
    var revision = typeof mapSnapshot !== 'undefined' && mapSnapshot && control && mapSnapshot.missionId === control.missionId && mapSnapshot.routeEdit ? mapSnapshot.routeEdit.revision : '';
    var zone = view && view.zone;
    return control && view ? [control.missionId, control.runId, revision, zone && zone.airborne ? zone.lat + ',' + zone.lon : 'route'].join('|') : '';
  }
  // Running cockpit: published readiness, or live flight when that lags.
  function interruptionCockpitRunning(payload) {
    var readiness = payload && payload.control && payload.control.startReadiness;
    var liveFlying = !!(flight && Date.now() - flight.capturedAt <= 5000 && flight.onGround === false && flight.gsKts >= 40);
    return !!(readiness && readiness.worldReady === true) || liveFlying;
  }
  function interruptionView(payload) {
    var control = payload && payload.control;
    var core = window.GAMissionControlUiCore;
    if (!control || !core || typeof core.interruptionModel !== 'function') return null;
    // The EFB only runs inside a running simulator and offers "Speicherstand laden".
    return core.interruptionModel(control, { now: Date.now(), simulatorConnected: true, canLoadSave: true,
      livePosition: flight && isFinite(flight.lat) && isFinite(flight.lon) ? { lat: flight.lat, lon: flight.lon } : null });
  }
  function scheduleInterruptionRecheck(delayMs) {
    if (interruptionRecheckTimer || !(delayMs > 0)) return;
    interruptionRecheckTimer = setTimeout(function () {
      interruptionRecheckTimer = null;
      missionPresentationSignature = '';
      renderMissionPayload(missionSnapshot);
    }, Math.min(60000, delayMs + 50));
  }
  window.gaTrackerMissionInterrupted = function () { return !!interruptionView(missionSnapshot); };
  window.gaTrackerInterruptionModel = function () {
    var view = interruptionView(missionSnapshot);
    return view && view.visible !== false ? view : null;
  };
  function trackInterruptionResume(payload) {
    var control = payload && payload.control;
    var view = interruptionView(payload);
    var run = control && control.runId ? control.missionId + ':' + control.runId : '';
    var open = control && control.phase !== 'closed' && !(control.flags && control.flags.closed);
    if (!view && run && run === interruptionPreviousRun && open
        && ['awaiting_decision', 'resuming', 'awaiting_zone'].indexOf(interruptionPreviousStatus) >= 0) {
      // Long enough to use "Flugplan laden" from the confirmation.
      resumedNoticeUntil = Date.now() + 30000;
      resumedNoticeKey = run + ':resumed:' + resumedNoticeUntil;
      setTimeout(function () { missionPresentationSignature = ''; renderMissionPayload(missionSnapshot); }, 8100);
      report('info', 'mission-interruption', 'resumed', 'Mission nach Simulator-Unterbrechung wieder aufgenommen', run);
    }
    interruptionPreviousStatus = view ? view.status : '';
    interruptionPreviousRun = run;
    return view;
  }

  function missionRenderSignature(payload) {
    if (!payload) return 'none';
    var view = payload.view && typeof payload.view === 'object' ? payload.view : {};
    var flightView = view.flight && typeof view.flight === 'object' ? view.flight : {};
    return JSON.stringify({
      missionId: payload.missionId || '',
      runId: payload.runId || '',
      state: payload.state || '',
      phase: payload.phase || '',
      sceneCount: payload.sceneCount || 0,
      title: view.title || payload.title || '',
      story: view.story || payload.story || '',
      status: view.status || '',
      detail: view.detail || '',
      currentTask: view.currentTask || '',
      taskTone: view.taskTone || '',
      active: view.active !== false,
      domain: view.domain || '',
      domainLabel: view.domainLabel || '',
      phaseView: view.phase || null,
      target: view.target && typeof view.target === 'object' ? {
        name: view.target.name || '',
        route: view.target.route || ''
      } : null,
      progress: view.progress || [],
      requirements: view.requirements || [],
      feedback: view.feedback || [],
      voice: payload.voice || null,
      comfort: view.comfort || null,
      cargo: view.cargo || null,
      manifest: payload.manifest || null,
      ui: payload.ui || null,
      control: payload.control && typeof payload.control === 'object' ? {
        missionId: payload.control.missionId || '',
        runId: payload.control.runId || '',
        executionAuthority: payload.control.executionAuthority || '',
        phase: payload.control.phase || '',
        subphase: payload.control.subphase || '',
        nextStep: payload.control.nextStep || '',
        flags: payload.control.flags || null,
        cargo: payload.control.cargo || null,
        payload: payload.control.payload || null,
        voice: payload.control.voice || null,
        blockingReasons: payload.control.blockingReasons || [],
        allowedActions: payload.control.allowedActions || [],
        interruption: payload.control.interruption || null,
        trainingGuidance: payload.control.trainingTask && payload.control.trainingTask.guidance || payload.control.poiTask && payload.control.poiTask.trainingGuidance || null
      } : null,
      trackerLive: flightView.trackerLive === true
    });
  }

  function missionActionBannerModel(payload) {
    var interruption = interruptionView(payload);
    if (interruption) {
      if (interruption.visible === false) { scheduleInterruptionRecheck(interruption.recheckInMs); return null; }
      var kicker = interruption.kicker, text = interruption.text;
      if (interruption.status === 'awaiting_decision' || interruption.status === 'resuming') {
        if (interruptionCockpitRunning(payload)) { kicker = 'Speicherstand wird geladen'; text = 'Szenen und Zuladung werden neu aufgebaut.'; }
        else if (resumeTransferredKey && resumeTransferredKey === resumeTransferKey(payload.control, interruption)) {
          kicker = 'Speicherstand geladen'; text = 'Flug jetzt starten.';
        }
      }
      return { key: interruption.key, missionId: String(payload.missionId || payload.control.missionId || ''),
        kicker: kicker, text: text,
        button: interruption.primary ? interruption.primary.label : '', buttonHidden: !interruption.primary,
        kind: interruption.primary ? 'intent' : 'interruption', intent: interruption.primary ? interruption.primary.intent : '',
        interruption: interruption, className: 'is-interrupted' };
    }
    if (resumedNoticeUntil > Date.now() && payload && payload.control) {
      return { key: resumedNoticeKey, missionId: String(payload.missionId || payload.control.missionId || ''),
        kicker: 'Speicherstand geladen', text: window.GAMissionControlUiCore.RESUMED_NOTICE_TEXT,
        button: '', buttonHidden: true, kind: 'notice', intent: '', className: 'is-resumed', resumed: true };
    }
    var pending = payload && payload.authoritySnapshot && payload.authoritySnapshot.pendingCloudMission;
    if (pending) return { key: 'cloud-replacement:' + pending.missionId, missionId: pending.missionId,
      kicker: 'Neue Cloud-Mission erkannt', text: '„' + (pending.title || pending.missionId) + '“ ist zum Laden bereit.',
      button: 'Neue Mission laden', kind: 'cloud-replacement', closeHidden: true, begin: true };
    if (!payload || payload.available === false || !payload.missionId) return null;
    var view = payload.view && typeof payload.view === 'object' ? payload.view : {};
    var control = payload.control && typeof payload.control === 'object' ? payload.control : null;
    if (!control || control.executionAuthority !== 'tracker') return null;
    // A canonical null banner is an explicit UI decision.  Falling back in
    // that case resurrected the old airborne "Verladung öffnen" banner even
    // though the shared App UI core intentionally hides it.
    if (payload.ui && ['ga.mission-apt-ui.v1', 'ga.mission-poi-ui.v1'].includes(payload.ui.schema)) {
      return payload.ui.banner && typeof payload.ui.banner === 'object'
        ? Object.assign({}, payload.ui.banner)
        : null;
    }
    var allowedActions = control && Array.isArray(control.allowedActions) ? control.allowedActions : [];
    var phase = String(control.phase || payload.phase || payload.state || '').toLowerCase();
    var task = String(view.currentTask || view.status || 'Mission fortsetzen');
    var model = null;
    if (allowedActions.indexOf('activate_cloud_mission') >= 0) {
      model = { kicker: 'Cloud-Mission bereit', text: task, button: 'Neue Mission laden', kind: 'intent', intent: 'activate_cloud_mission', className: 'is-begin-action' };
    } else if (allowedActions.indexOf('request_close') >= 0) {
      model = { kicker: 'Mission abschließen', text: task, button: 'Mission beenden', kind: 'intent', intent: 'request_close', className: 'is-final-action' };
    } else if (allowedActions.indexOf('prepare_mission') >= 0) {
      model = { kicker: 'Mission bereit', text: task, button: 'Mission beginnen', kind: 'intent', intent: 'prepare_mission', className: 'is-begin-action' };
    } else if (allowedActions.indexOf('start_mission') >= 0) {
      model = { kicker: 'Mission startbereit', text: task, button: 'Mission starten', kind: 'intent', intent: 'start_mission', className: 'is-begin-action' };
    } else {
      var cargoAction = ['set_manifest_item', 'sign_manifest', 'clear_manifest_signature', 'confirm_load', 'confirm_pickup', 'confirm_unload'].some(function (intent) {
        return allowedActions.indexOf(intent) >= 0;
      });
      var manifestItems = payload.manifest && Array.isArray(payload.manifest.items) ? payload.manifest.items : [];
      var hasArrivalPassenger = manifestItems.some(function (item) {
        return item && item.itemType === 'passenger' && item.status === 'loaded' && item.delivery === 'destination';
      });
      var arrivalPaxAction = /^(end_unloading|end_ready)$/.test(phase)
        && hasArrivalPassenger
        && allowedActions.indexOf('request_pax_interaction') >= 0;
      if (cargoAction || arrivalPaxAction) {
        var arrival = /^(end_unloading|end_ready)$/.test(phase);
        model = {
          kicker: arrival ? 'Ankunftsaktion bereit' : (phase === 'on_task' ? 'Aktion am Ziel' : 'Boarding und Verladung'),
          text: task,
          button: arrival ? 'Entladung öffnen' : 'Verladung öffnen',
          kind: 'cargo',
          intent: '',
          className: arrival ? 'is-end-ready' : 'is-begin-action'
        };
      }
    }
    if (!model) return null;
    model.missionId = String(payload.missionId);
    model.revision = Number(control.authorityRevision || payload.revision || 0);
    model.key = [model.missionId, model.revision, phase, model.kind, model.intent].join(':');
    return model;
  }

  function setupMissionActionBanner() {
    var banner = byId('missionStartBanner');
    if (!banner || banner.getAttribute('data-ga-tracker-bound') === '1') return banner;
    banner.setAttribute('data-ga-tracker-bound', '1');
    window.openMissionToolbarCargo = function () {
      if (missionIntentPending) return false;
      openCargoManager();
      return false;
    };
    window.requestMissionRuntimeReset = function (options) {
      if (missionIntentPending) return Promise.resolve(false);
      var settings = options && typeof options === 'object' ? options : {};
      if (byId('gaEfbResetConfirm')) return Promise.resolve(false);
      var target = missionSnapshot && missionSnapshot.control;
      if (!target) return Promise.resolve(false);
      var missionId = target.missionId, runId = target.runId;
      return new Promise(function (resolve) {
        var overlay = document.createElement('div');
        overlay.id = 'gaEfbResetConfirm';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-labelledby', 'gaEfbResetConfirmTitle');
        overlay.innerHTML = '<div class="ga-efb-reset-confirm-card"><strong id="gaEfbResetConfirmTitle">Mission wirklich zurücksetzen?</strong><p>Fortschritt und missionsspezifische Ladung werden zurückgesetzt. Der Auftrag bleibt zum Neustart erhalten.</p><div><button type="button" id="gaEfbResetCancel">Abbrechen</button><button type="button" id="gaEfbResetAccept">Mission zurücksetzen</button></div></div>';
        var previousFocus = document.activeElement;
        function finish(accepted) {
          document.removeEventListener('keydown', keydown);
          overlay.remove();
          if (previousFocus && previousFocus.focus) previousFocus.focus();
          var current = missionSnapshot && missionSnapshot.control;
          if (!accepted || !current || current.missionId !== missionId || current.runId !== runId) { resolve(false); return; }
          resolve(submitMissionIntent('abort_mission', { reason: String(settings.reason || 'efb-toolbar-reset'), resetToPlanned: true }));
        }
        function keydown(event) {
          if (event.key === 'Escape') { event.preventDefault(); finish(false); }
          if (event.key === 'Tab') {
            event.preventDefault();
            var cancel = byId('gaEfbResetCancel'), accept = byId('gaEfbResetAccept');
            (document.activeElement === cancel ? accept : cancel).focus();
          }
        }
        document.body.appendChild(overlay);
        byId('gaEfbResetCancel').onclick = function () { finish(false); };
        byId('gaEfbResetAccept').onclick = function () { finish(true); };
        document.addEventListener('keydown', keydown);
        byId('gaEfbResetCancel').focus();
      });
    };
    window.handleMissionStartBannerAction = function () {
      var model = banner._gaMissionActionModel;
      if (!model || missionIntentPending) return false;
      if (model.kind === 'interruption' || model.kind === 'notice') return false;
      if (model.kind === 'cloud-replacement') offerCloudMissionReplacement(missionSnapshot, true);
      else if (model.kind === 'flightplan') return transferCurrentMissionFlightPlan(model.target);
      else if (model.kind === 'cargo') openCargoManager();
      else if (model.intent) requestMissionIntent(model.intent, {});
      else return false;
      report('info', 'mission-action-banner', model.kind, 'Missionsaktion über Kartenbanner ausgelöst', model.intent || 'cargo');
      return false;
    };
    window.handleMissionStartFlightPlanAction = function(target) {
      if (['msfs','avionics'].indexOf(target) < 0) return false;
      var model = banner._gaMissionActionModel;
      if (!model || missionIntentPending || ['activate_cloud_mission', 'prepare_mission'].indexOf(model.intent) < 0) return false;
      var missionId = missionSnapshot && missionSnapshot.control && missionSnapshot.control.missionId;
      var navigationRevision = mapSnapshot && mapSnapshot.missionId === missionId && mapSnapshot.routeEdit ? mapSnapshot.routeEdit.revision : null;
      // Same intent and gates as the existing button. Export must never join its promise or mutate its result.
      requestMissionIntent(model.intent, {}).then(function(ok) {
        if (ok) transferStartedFlightPlan(target, missionId, navigationRevision);
      });
      return false;
    };
    window.dismissMissionStartBanner = function () {
      var model = banner._gaMissionActionModel;
      missionBannerDismissedKey = model ? model.key : '';
      banner.style.display = 'none';
      if (model && model.recallable) syncFlightPlanRecallButton(model);
      report('info', 'mission-action-banner', 'dismiss', 'Missionsbanner ausgeblendet', model ? model.key : '');
      return false;
    };
    return banner;
  }

  function missionToolbarProjection(payload) {
    var banner = missionActionBannerModel(payload);
    var interruption = interruptionView(payload);
    if (window.GAMissionControlUiCore && typeof window.GAMissionControlUiCore.missionToolbarModel === 'function') {
      return window.GAMissionControlUiCore.missionToolbarModel(payload, { banner: banner, interrupted: !!interruption,
        interruption: interruption && interruption.visible !== false ? interruption : null });
    }
    if (!payload || !payload.control || payload.control.executionAuthority !== 'tracker') return null;
    var allowed = Array.isArray(payload.control.allowedActions) ? payload.control.allowedActions : [];
    var active = !!(payload.missionId && payload.runId && allowed.indexOf('abort_mission') >= 0);
    return {
      primary: banner ? {
        kind: banner.kind,
        intent: banner.intent || '',
        label: banner.button || 'Mission fortsetzen',
        title: banner.text || banner.kicker || 'Aktuelle Missionsaktion ausführen',
        disabled: banner.disabled === true
      } : null,
      cargo: { visible: active, label: 'Verladung', title: 'Verlade-Manager mit dem aktuellen Tracker-Stand öffnen', disabled: false },
      reset: { visible: active, label: 'Mission Reset', title: 'Mission auf allen Ansichten zurücksetzen', disabled: false }
    };
  }

  var boardBookRemindersSeen = [], boardBookReminderTimer = null;
  function renderBoardBookReminder(control) {
    var reminder = window.GAMissionControlUiCore.boardBookReminder(control), host = window.GANavigationWarningPresentation.getBannerHost();
    if (!reminder || !host || boardBookRemindersSeen.indexOf(reminder.key) >= 0) return;
    var banner = byId('missionBoardBookReminder');
    if (!banner) {
      banner = document.createElement('section'); banner.id = 'missionBoardBookReminder';
      banner.className = 'awm-freq-entry mission-boardbook-reminder'; banner.setAttribute('role', 'status'); host.appendChild(banner);
    }
    banner.innerHTML = window.GAMissionControlUiCore.boardBookReminderMarkup(reminder.field);
    function dismiss() { banner.hidden = true; if (!Array.from(host.children).some(function(child) { return !child.hidden; })) host.style.display = 'none'; }
    banner.onclick = function(event) { event.stopPropagation(); if (!event.target.closest('button')) dismiss(); };
    banner.querySelector('button').onclick = function(event) {
      event.stopPropagation();
      submitMissionIntent('set_boardbook_time', { itemId: 'bordbuch', field: reminder.field, source: 'banner' }).then(function(ok) { if (ok) dismiss(); });
    };
    banner.hidden = false; host.style.display = 'block';
    boardBookRemindersSeen.push(reminder.key); boardBookRemindersSeen = boardBookRemindersSeen.slice(-32);
    clearTimeout(boardBookReminderTimer); boardBookReminderTimer = setTimeout(dismiss, 15000);
  }


  function initEfbPaxDrag(widget, button, panel) {
    var start = null, moved = false, ignoreUntil = 0, position = null;
    function place(x, y) {
      position = { x: Math.max(8, Math.min(window.GAEfbUiScale.viewport().width - 60, x)), y: Math.max(8, Math.min(window.GAEfbUiScale.viewport().height - 60, y)) };
      widget.style.setProperty('left', position.x + 'px', 'important');
      widget.style.setProperty('top', position.y + 'px', 'important');
      widget.style.setProperty('right', 'auto', 'important'); widget.style.setProperty('bottom', 'auto', 'important');
      panel.style.right = position.x > window.GAEfbUiScale.viewport().width / 2 ? '0' : 'auto';
      panel.style.left = position.x > window.GAEfbUiScale.viewport().width / 2 ? 'auto' : '0';
      panel.style.bottom = position.y > window.GAEfbUiScale.viewport().height / 2 ? '60px' : 'auto';
      panel.style.top = position.y > window.GAEfbUiScale.viewport().height / 2 ? 'auto' : '60px';
    }
    try { var saved = JSON.parse(localStorage.getItem('ga_efb_pax_position')); if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) place(saved.x, saved.y); } catch (_) {}
    function input(e) { var point = mapContextEventPoint(e); if (point) { point.x = window.GAEfbUiScale.delta(point.x); point.y = window.GAEfbUiScale.delta(point.y); } return point; }
    function begin(e) {
      var point = input(e);
      if (!point || start || (e.button != null && e.button !== 0)) return;
      var rect = button.getBoundingClientRect();
      start = {x:point.x,y:point.y,left:window.GAEfbUiScale.delta(rect.left),top:window.GAEfbUiScale.delta(rect.top),key:point.key}; moved = false;
      e.stopPropagation();
    }
    function move(e) {
      var point = input(e);
      if (!start || !point || start.key !== point.key) return;
      var dx = point.x - start.x, dy = point.y - start.y;
      if (!moved && dx * dx + dy * dy < 9) return;
      moved = true; panel.hidden = true; place(start.left + dx, start.top + dy); e.preventDefault();
    }
    function finish(e) {
      var point = input(e);
      if (!start || !point || start.key !== point.key) return;
      if (moved) { ignoreUntil = Date.now() + 500; try { localStorage.setItem('ga_efb_pax_position', JSON.stringify(position)); } catch (_) {} }
      start = null; moved = false;
    }
    // Coherent popouts may emit mouse/touch without Pointer Events.
    ['pointerdown','mousedown','touchstart'].forEach(function(type){button.addEventListener(type,begin);});
    ['pointermove','mousemove','touchmove'].forEach(function(type){window.addEventListener(type,move,{passive:false});});
    ['pointerup','pointercancel','mouseup','touchend','touchcancel'].forEach(function(type){window.addEventListener(type,finish);});
    button.addEventListener('click', function(e) { if (Date.now() < ignoreUntil) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    window.addEventListener('resize', function() { if (position) place(position.x, position.y); });
  }

  var paxWidgetRun = '', paxWidgetTextKey = '';
  function renderPaxWidget(payload) {
    var widget = byId('paxVoiceWidget');
    if (!widget) {
      widget = document.createElement('div'); widget.id = 'paxVoiceWidget';
      widget.className = 'ga-efb-pax-widget';
      var panel = document.createElement('section'); panel.id = 'paxVoicePanel'; panel.hidden = true;
      panel.setAttribute('aria-label', _hT('Intercom'));
      var close = document.createElement('button'); close.type = 'button'; close.textContent = _hT('Schließen');
      close.className = 'ga-efb-pax-close'; close.onclick = function () { panel.hidden = true; };
      var name = document.createElement('strong'); name.id = 'paxVoiceName';
      var text = document.createElement('div'); text.id = 'paxVoiceText';
      var actions = document.createElement('div'); actions.id = 'paxMissionActionMenu';
      panel.appendChild(close); panel.appendChild(name); panel.appendChild(text); panel.appendChild(actions);
      var button = document.createElement('button'); button.id = 'paxVoiceBtn'; button.type = 'button';
      // Pax-Kommunikation heisst Intercom (User-Entscheidung 2026-12-03); ICS = Intercom System.
      button.textContent = 'ICS'; button.title = _hT('Intercom'); button.setAttribute('aria-label', _hT('Intercom'));
      button.onclick = function () { panel.hidden = !panel.hidden; button.classList.remove('has-message'); byId('paxUnreadBadge').hidden = true; };
      var badge = document.createElement('span'); badge.id = 'paxUnreadBadge'; badge.textContent = 'NEU'; badge.hidden = true; button.appendChild(badge);
      widget.appendChild(panel); widget.appendChild(button);
      (byId('mapTableOverlay') || document.body).appendChild(widget);
      initEfbPaxDrag(widget, button, panel);
    }
    var control = payload && payload.control;
    var run = payload && payload.available !== false ? String(payload.runId || (control && control.runId) || payload.missionId || '') : '';
    if (run !== paxWidgetRun) {
      paxWidgetRun = run; paxWidgetTextKey = '';
      byId('paxVoiceName').textContent = _hT('Passagier');
      byId('paxVoiceText').textContent = _hT('Noch keine Nachricht.');
      byId('paxVoicePanel').hidden = true;
      byId('paxVoiceBtn').classList.remove('has-message'); byId('paxUnreadBadge').hidden = true;
    }
    widget.hidden = !run;
    var voice = payload && payload.voice;
    if (run && voice && voice.text) {
      var key = JSON.stringify([voice.text, voice.kind, voice.speaker]);
      if (key !== paxWidgetTextKey) {
        paxWidgetTextKey = key;
        var speaker = typeof voice.speaker === 'string' ? voice.speaker : voice.speaker && (voice.speaker.name || voice.speaker.role);
        byId('paxVoiceName').textContent = speaker || _hT(voice.label || 'Passagier');
        byId('paxVoiceText').textContent = String(voice.text);
        if (byId('paxVoicePanel').hidden) { byId('paxVoiceBtn').classList.add('has-message'); byId('paxUnreadBadge').hidden = false; }
      }
    }
  }

  var paxMenuButtons = {};
  var paxMenuOrderKey = '';
  function renderPaxMenu(menu, primaryButton) {
    var shown = {};
    var orderKey = menu ? menu.map(function(entry) { return entry && (entry.key || entry.id); }).join('|') : '';
    var reorder = orderKey !== paxMenuOrderKey;
    paxMenuOrderKey = orderKey;
    var container = byId('paxMissionActionMenu') || (primaryButton && primaryButton.parentNode);
    if (menu) {
      for (var i = 0; i < 12; i++) { var legacy = byId('gaEfbPoiAction' + i); if (legacy) legacy.style.display = 'none'; }
      menu.forEach(function(entry) {
        if (!entry || typeof entry.id !== 'string' || !container) return;
        var key = entry.key || entry.id;
        var button = paxMenuButtons[key];
        if (!button) {
          button = document.createElement('button'); button.type = 'button';
          button.className = primaryButton ? primaryButton.className : '';
          button.onclick = (function(intent, intentPayload) { return function(event) { event.stopPropagation(); requestMissionIntent(intent, intentPayload); }; })(entry.id, entry.payload || {});
          paxMenuButtons[key] = button;
        }
        if (reorder || button.parentNode !== container) container.appendChild(button);
        button.textContent = _hT(String(entry.label || entry.id));
        button.setAttribute('data-pax-kind', entry.kind === 'command' ? 'command' : 'question');
        button.style.display = 'inline-flex';
        button.disabled = missionIntentPending;
        shown[key] = true;
      });
    }
    Object.keys(paxMenuButtons).forEach(function(id) { if (!shown[id]) paxMenuButtons[id].style.display = 'none'; });
  }

  // Freie Frage an den Pax per Text, wie im Web (User 04.12.2026: einheitlich).
  // Der Tracker baut Lagezettel und Prompt; hier wird nur der Text gesendet.
  function renderPaxFreeQuestion(available) {
    var panel = byId('paxVoicePanel');
    if (!panel) return;
    var form = byId('paxFreeQuestionForm');
    if (!available) { if (form) form.style.display = 'none'; return; }
    if (!form) {
      form = document.createElement('form'); form.id = 'paxFreeQuestionForm';
      var input = document.createElement('input'); input.id = 'paxFreeQuestionInput'; input.type = 'text';
      input.maxLength = 240; input.setAttribute('autocomplete', 'off'); input.setAttribute('spellcheck', 'false');
      input.setAttribute('enterkeyhint', 'send');
      input.placeholder = _hT('Rede mit dem Passagier \u2026');
      var send = document.createElement('button'); send.type = 'submit'; send.id = 'paxFreeQuestionSend';
      send.textContent = _hT('Fragen');
      // Tippen darf keine Karten- oder Simulator-Kuerzel ausloesen.
      ['keydown', 'keyup', 'keypress', 'mousedown', 'touchstart'].forEach(function(type) {
        input.addEventListener(type, function(event) { event.stopPropagation(); });
      });
      form.onsubmit = function(event) {
        event.preventDefault(); event.stopPropagation();
        var text = String(input.value || '').replace(/^\s+|\s+$/g, '');
        if (text.length < 2 || missionIntentPending) return;
        input.value = '';
        // Lehnt der Tracker ab, bleibt die Frage zum erneuten Senden stehen.
        Promise.resolve(requestMissionIntent('pax_free_question', { text: text })).then(function(ok) {
          if (ok === false && !input.value) input.value = text;
        }, function() { if (!input.value) input.value = text; });
      };
      form.appendChild(input); form.appendChild(send);
      panel.appendChild(form);
    }
    form.style.display = 'flex';
    var sendButton = byId('paxFreeQuestionSend');
    if (sendButton) sendButton.disabled = missionIntentPending;
  }

  function renderMissionToolbar(payload) {
    renderPaxWidget(payload);
    var model = missionToolbarProjection(payload);
    var primaryButton = byId('mapMissionToggleBtn');
    var cargoButton = byId('mapGroundCargoBtn');
    var resetButton = byId('mapMissionResetBtn');
    var poiControl = payload && payload.control;
    // Pax-Menue aus der Tracker-Liste (Katalog + Flugzustand); ohne Liste der
    // bisherige feste Knopfsatz.
    var paxMenu = poiControl && Object.prototype.toString.call(poiControl.paxMenu) === '[object Array]' ? poiControl.paxMenu : null;
    renderPaxMenu(paxMenu, primaryButton);
    renderPaxFreeQuestion(!!(poiControl && poiControl.paxFreeQuestion === true));
    if (!paxMenu) ['poi_status', 'poi_orientation', 'pax_wellbeing', 'pax_cargo', 'pax_weather', 'poi_tell_more', 'fire_no_smoke', 'fire_smoke_visible', 'training_ready', 'training_abort', 'training_extra', 'poi_report_found'].forEach(function(intent, index) {
      var id = 'gaEfbPoiAction' + index;
      var button = byId(id);
      if (!button && primaryButton && primaryButton.parentNode) {
        button = document.createElement('button'); button.id = id; button.type = 'button';
        button.className = primaryButton.className;
        button.textContent = ['Missionsstatus','Orientierung','Wohlbefinden','Ladung','Wetter','Erzähl mal','Kein Rauch sichtbar','Sichtung / Wärmehinweis prüfen','Übung starten','Übung abbrechen','Zusatzübung','Fund melden'][index];
        button.onclick = function(event) { event.stopPropagation(); requestMissionIntent(intent, {}); };
        (byId('paxMissionActionMenu') || primaryButton.parentNode).appendChild(button);
      }
      if (!button) return;
      if (intent === 'poi_report_found') button.textContent = poiControl && poiControl.poiTask && poiControl.poiTask.sarSearch ? 'Sichtmeldung prüfen' : 'Fund melden';
      button.style.display = poiControl && (index < 2 ? poiControl.recipe === 'poi' && poiControl.phase !== 'closed' : (poiControl.allowedActions || []).indexOf(intent) >= 0) ? 'inline-flex' : 'none';
      button.disabled = missionIntentPending || !poiControl || (poiControl.allowedActions || []).indexOf(intent) < 0;
    });
    var primary = model && model.primary;
    if (primaryButton) {
      primaryButton.style.display = primary ? 'inline-flex' : 'none';
      if (primary) {
        var prefix = primary.kind === 'cargo' ? '📦 ' : (primary.intent === 'request_close' ? '■ ' : '▶ ');
        primaryButton.textContent = prefix + primary.label;
        primaryButton.title = primary.title;
        primaryButton.disabled = missionIntentPending || primary.disabled === true;
        primaryButton.classList.toggle('is-active', primary.intent === 'request_close');
      } else {
        primaryButton.classList.remove('is-active');
      }
    }
    if (cargoButton) {
      cargoButton.style.display = model && model.cargo && model.cargo.visible ? 'inline-flex' : 'none';
      cargoButton.disabled = missionIntentPending || !!(model && model.cargo && model.cargo.disabled);
      cargoButton.textContent = '📦 ' + String(model && model.cargo && model.cargo.label || 'Verladung');
      cargoButton.title = String(model && model.cargo && model.cargo.title || 'Verlade-Manager öffnen');
    }
    if (resetButton) {
      resetButton.style.display = model && model.reset && model.reset.visible ? 'inline-flex' : 'none';
      resetButton.disabled = missionIntentPending || !!(model && model.reset && model.reset.disabled);
      resetButton.textContent = '↺ ' + String(model && model.reset && model.reset.label || 'Mission Reset');
      resetButton.title = String(model && model.reset && model.reset.title || 'Mission zurücksetzen') + ' (mit Rückfrage)';
    }
  }

  // Toolbar entry for a dismissed World-Map planning banner. Only exists while the
  // preflight planning model does, so it never appears in the loaded cockpit.
  function syncFlightPlanRecallButton(planning) {
    var anchor = byId('mapGroundCargoBtn');
    var button = byId('gaEfbFlightPlanRecallBtn');
    if (!button && anchor && anchor.parentNode) {
      button = document.createElement('button'); button.id = 'gaEfbFlightPlanRecallBtn'; button.type = 'button';
      button.className = anchor.className;
      button.textContent = '🗺️ Flugplan';
      button.title = 'Flugplanungs-Banner wieder einblenden, um die Route an die Simulator-Flugplanung zu senden';
      button.onclick = function(event) {
        event.stopPropagation();
        missionBannerDismissedKey = '';
        planningTransferredKey = ''; // offer the send again
        report('info', 'mission-action-banner', 'recall', 'Flugplanungs-Banner über die Toolbar eingeblendet', '');
        renderMissionActionBanner(missionSnapshot);
      };
      anchor.parentNode.insertBefore(button, anchor);
    }
    if (!button) return;
    var show = !!(planning && planning.recallable && (planning.key === missionBannerDismissedKey || planning.transferred === true));
    button.style.display = show ? 'inline-flex' : 'none';
  }

  function renderMissionActionBanner(payload) {
    if (typeof syncOwnAircraftIcon === 'function') syncOwnAircraftIcon(false);
    var banner = setupMissionActionBanner();
    if (!banner) return;
    Object.keys(flightPlanJobs).forEach(function(jobId) {
      var job = flightPlanJobs[jobId], control = payload && payload.control;
      // A free route has no run: only a mission that started meanwhile ends it.
      if (job.free ? missionRunActive() : !control || control.missionId !== job.missionId || control.runId !== job.runId) {
        flightPlanMessage('ga-flightplan-cancel', {jobId:jobId}); clearTimeout(job.timer); delete flightPlanJobs[jobId];
        report('warn', 'flightplan-export', 'cancel', 'Missionslauf gewechselt; weitere Übertragungsschritte verwerfen', jobId);
      }
    });
    var interrupted = interruptionView(payload);
    var planning = interrupted ? null : preflightPlanningModel(payload, true);
    var model = planning || missionActionBannerModel(payload);
    syncFlightPlanRecallButton(planning);
    var readiness = payload && payload.control && payload.control.startReadiness;
    if (model && ['prepare_mission', 'start_boarding', 'confirm_load', 'start_mission'].indexOf(model.intent) >= 0
      && readiness && (!Number.isFinite(readiness.observedAt) || Date.now() - readiness.observedAt < 0 || Date.now() - readiness.observedAt > 6000)) {
      model = Object.assign({}, model, {kind:'wait', intent:'', disabled:true, closeHidden:true,
        text:'Warte auf aktuelle Simulatordaten und Startfreigabe.', button:'Bitte warten...'});
    }
    banner._gaMissionActionModel = model;
    var exportActions = byId('gaFlightPlanStartActions');
    if (!exportActions) {
      exportActions = document.createElement('div'); exportActions.id = 'gaFlightPlanStartActions';
      exportActions.style.cssText = 'display:none;flex-direction:column;gap:6px;flex:1 1 100%;';
      ['msfs', 'avionics'].forEach(function(target) {
        var action = document.createElement('button'); action.type = 'button'; action.className = 'mission-start-banner-btn';
        action.style.cssText = 'white-space:normal;text-align:left;width:100%;min-width:0;height:auto;min-height:44px;padding:8px;line-height:1.25;';
        action.textContent = target === 'msfs' ? 'Mission starten und Flugplan an den MSFS senden' : 'Mission starten sowie Flugplan an den MSFS und Avionik senden';
        action.setAttribute('data-target', target);
        action.onclick = function(event) { event.stopPropagation(); return window.handleMissionStartFlightPlanAction(target); };
        exportActions.appendChild(action);
      });
      banner.appendChild(exportActions);
    }
    var interruptionActions = byId('gaInterruptionActions');
    if (!interruptionActions) {
      interruptionActions = document.createElement('div'); interruptionActions.id = 'gaInterruptionActions';
      interruptionActions.style.cssText = 'display:none;flex-wrap:wrap;gap:6px;flex:1 1 100%;';
      banner.appendChild(interruptionActions);
    }
    var interruptionButtons = [];
    var interruptionModel = model && model.interruption;
    if (interruptionModel) {
      var arrivalZone = !!(interruptionModel.zone && interruptionModel.zone.kind === 'destination');
      // World Map / menu (no running cockpit): the flight is prepared through
      // the simulator flight planning ("Flugsicherung"), before and after the
      // decision. Avionics only in the running cockpit.
      var cockpitRunning = interruptionCockpitRunning(payload);
      // Cockpit: the complete mission plan to the avionics.
      if (!arrivalZone && cockpitRunning && Date.now() < flightPlanBridgeReadyUntil) {
        interruptionButtons.push({ id: 'avionics', label: 'Flugplan laden',
          run: function () { return transferResumeFlightPlan('avionics'); } });
      }
      // World Map: the save point as air start (or the mission plan after a
      // ground interruption). Hidden once transferred until the route changes.
      var transferred = resumeTransferredKey && resumeTransferredKey === resumeTransferKey(payload && payload.control, interruptionModel);
      if (!arrivalZone && !cockpitRunning && !transferred && Date.now() < flightPlanAtcReadyUntil) {
        var decide = interruptionModel.status === 'awaiting_decision';
        interruptionButtons.push({ id: decide ? 'atc-resume' : 'atc', primary: true,
          label: 'Speicherstand laden',
          run: function () {
            if (!decide) return transferResumeFlightPlan('atc');
            return Promise.resolve(submitMissionIntent('resume_mission', { reason: 'efb-interruption-resume-atc' })).then(function (result) {
              return result === true ? transferResumeFlightPlan('atc', true) : false;
            });
          } });
      }
      if (interruptionModel.resetAvailable) {
        interruptionButtons.push({ id: 'restart', label: 'Mission neustarten', run: function () { return window.requestMissionRuntimeReset({ reason: 'efb-interruption-restart' }); } });
        interruptionButtons.push({ id: 'abort', label: 'Mission abbrechen', run: function () {
          if (!window.confirm(window.GAMissionControlUiCore.abortConfirmation())) return false;
          return submitMissionIntent('abort_mission', { reason: 'efb-interruption-abort' });
        } });
      }
    } else if (model && model.resumed && Date.now() < flightPlanBridgeReadyUntil) {
      // Confirmation after the resume: offer the complete plan for the avionics.
      interruptionButtons.push({ id: 'avionics-resumed', primary: true, label: 'Flugplan laden', run: function () {
        var control = missionSnapshot && missionSnapshot.control;
        if (!control || missionIntentPending) return Promise.resolve(false);
        var revision = mapSnapshot && mapSnapshot.missionId === control.missionId && mapSnapshot.routeEdit ? mapSnapshot.routeEdit.revision : null;
        return transferStartedFlightPlan('avionics', control.missionId, revision, 'resumed');
      } });
    }
    interruptionButtons.sort(function (a, b) { return (b.primary ? 1 : 0) - (a.primary ? 1 : 0); });
    var interruptionSignature = interruptionButtons.map(function (entry) { return entry.id; }).join('|');
    if (interruptionActions.getAttribute('data-actions') !== interruptionSignature) {
      interruptionActions.innerHTML = '';
      interruptionButtons.forEach(function (entry) {
        var action = document.createElement('button'); action.type = 'button';
        action.className = entry.primary ? 'mission-start-banner-btn' : 'mission-start-banner-btn is-secondary';
        action.setAttribute('data-interruption-action', entry.id);
        action.style.cssText = 'white-space:normal;text-align:center;flex:1 1 140px;min-width:0;height:auto;min-height:40px;padding:6px 8px;line-height:1.25;';
        action.textContent = entry.label;
        action.onclick = function (event) { event.stopPropagation(); entry.run(); return false; };
        interruptionActions.appendChild(action);
      });
      interruptionActions.setAttribute('data-actions', interruptionSignature);
    }
    interruptionActions.style.display = interruptionButtons.length ? 'flex' : 'none';
    Array.from(interruptionActions.children).forEach(function (action) { action.disabled = missionIntentPending || flightPlanRequestPending; });
    if (interruptionButtons.length) banner.style.flexWrap = 'wrap';
    var showExport = !!(model && ['activate_cloud_mission', 'prepare_mission'].indexOf(model.intent) >= 0 && Date.now() < flightPlanBridgeReadyUntil);
    exportActions.style.display = showExport ? 'flex' : 'none';
    if (showExport) banner.style.flexWrap = 'wrap';
    Array.from(exportActions.children).forEach(function(action) { action.disabled = missionIntentPending || !!(model && model.disabled); });
    // After a changed ATC route, the avionics send is the recommended start.
    var atcChanged = !!(payload && payload.control && atcRouteChangedRun && atcRouteChangedRun === payload.control.runId);
    Array.from(exportActions.children).forEach(function(action) {
      if (action.getAttribute('data-target') !== 'avionics') return;
      var text = atcChanged ? 'Empfohlen: Mission starten und die richtige Route ins GPS laden (die Flugsicherung hat die Route nicht vollständig übernommen)'
        : 'Mission starten sowie Flugplan an den MSFS und Avionik senden';
      if (action.textContent !== text) action.textContent = text;
      action.style.outline = atcChanged ? '2px solid #ffb000' : '';
      if (atcChanged && exportActions.firstChild !== action) exportActions.insertBefore(action, exportActions.firstChild);
    });
    banner.classList.remove('is-begin-action');
    banner.classList.remove('is-end-ready');
    banner.classList.remove('is-final-action');
    banner.classList.remove('is-interrupted');
    banner.classList.remove('is-resumed');
    if (!model || model.key === missionBannerDismissedKey) {
      banner.style.display = 'none';
      return;
    }
    if (model.begin === true || model.className === 'is-begin-action') banner.classList.add('is-begin-action');
    if (model.endReady === true || model.className === 'is-end-ready') banner.classList.add('is-end-ready');
    if (model.final === true || model.className === 'is-final-action') banner.classList.add('is-final-action');
    if (model.className === 'is-interrupted') banner.classList.add('is-interrupted');
    if (model.className === 'is-resumed') banner.classList.add('is-resumed');
    banner.style.display = 'flex';
    banner.setAttribute('data-mission-id', model.missionId);
    banner.setAttribute('aria-label', _mT(model.kicker) + ': ' + _mT(model.text) + '. ' + _mT(model.button));
    setText('missionStartBannerKicker', _mT(model.kicker));
    setText('missionStartBannerText', _mT(missionIntentTone === 'danger' && missionIntentStatus ? missionIntentStatus : model.text));
    setText('missionStartBannerBtn', _mT(model.button));
    var button = byId('missionStartBannerBtn');
    if (button) {
      button.disabled = missionIntentPending || model.disabled === true;
      button.style.display = model.buttonHidden === true ? 'none' : '';
    }
    var close = banner.querySelector ? banner.querySelector('.mission-start-banner-close') : null;
    if (close) close.style.display = model.closeHidden === true ? 'none' : '';
    _mDom(byId('gaFlightPlanStartActions'));
    _mDom(byId('gaInterruptionActions'));
  }

  function updateMissionLiveFields(view) {
    if (!view || typeof view !== 'object') return;
    if (window.GAMissionControlUiCore && typeof window.GAMissionControlUiCore.projectLiveFields === 'function') {
      var shared = window.GAMissionControlUiCore.projectLiveFields(view);
      setText('gaEfbMissionTargetLine', coherentText(shared.targetLine));
      setText('gaEfbMissionAltitude', coherentText(shared.altitudeLine));
      setText('gaEfbMissionAltitudeDetail', coherentText(shared.altitudeDetail));
      return;
    }
    var target = view.target && typeof view.target === 'object' ? view.target : {};
    var live = view.flight && typeof view.flight === 'object' ? view.flight : {};
    var targetLine = target.distanceNm != null
      ? formatNumber(target.distanceNm, 1) + ' NM | ' + leftPad(Math.round(Number(target.bearingDeg) || 0), 3) + ' deg'
      : (live.trackerLive ? _hT('Zielposition offen') : _hT('Tracker wartet'));
    var altitudeLine = live.mslFt != null ? Math.round(Number(live.mslFt) || 0) + ' ft MSL' : _hT('Keine Live-Höhe');
    var altitudeDetail = live.aglFt != null
      ? Math.round(Number(live.aglFt) || 0) + ' ft AGL'
      : (live.gsKts != null ? Math.round(Number(live.gsKts) || 0) + ' kt GS' : _hT('Live-Daten offen'));
    setText('gaEfbMissionTargetLine', targetLine);
    setText('gaEfbMissionAltitude', altitudeLine);
    setText('gaEfbMissionAltitudeDetail', altitudeDetail);
  }

  function renderTrainingGuidance(control) {
    positionAirspaceBanner();
    if (!window.GATrainingGuidanceUi || typeof window.GATrainingGuidanceUi.render !== 'function') return;
    window.GATrainingGuidanceUi.render(control && control.executionAuthority === 'tracker' ? (control.trainingTask && control.trainingTask.guidance || control.poiTask && control.poiTask.trainingGuidance) : null, {
      id: 'trainingGuidanceBanner',
            allowedActions: control && Array.isArray(control.allowedActions) ? control.allowedActions : [],
      onRepeat: function () { return submitMissionIntent('training_repeat_instruction', {}); },
      onStart: function () { return submitMissionIntent('training_ready', {}); },
      onRestart: function () { return submitMissionIntent('training_abort', { restart: true }); },
      onAbort: function () { return submitMissionIntent('training_abort', {}); },
      onEnd: function () { return submitMissionIntent('training_end', {}); },
      onExtra: function () { return submitMissionIntent('training_extra', {}); },
      onRepeatExercise: function (exerciseId) { return submitMissionIntent('training_repeat_exercise', { exerciseId: exerciseId }); },
      onChooseExercise: function (exerciseId) { return submitMissionIntent('training_choose_exercise', { exerciseId: exerciseId }); }
    });
  }

  var cloudMissionOfferKey = '';
  var cloudMissionOfferPending = false;
  function offerCloudMissionReplacement(payload, force) {
    // No new mission while a run waits for its interruption decision.
    if (interruptionView(payload)) return;
    var authority = payload && payload.authoritySnapshot;
    var candidate = authority && authority.pendingCloudMission;
    var run = authority && authority.activeRun;
    if (!candidate || !run) return;
    var key = candidate.missionId + ':' + run.runId;
    if (cloudMissionOfferPending || (!force && key === cloudMissionOfferKey)) return;
    cloudMissionOfferKey = key;
    cloudMissionOfferPending = true;
    window.setTimeout(function () {
      if (!window.confirm('Neue Cloud-Mission „' + (candidate.title || candidate.missionId)
          + '“ erkannt.\n\nDie laufende Mission abbrechen und die neue Mission laden? Der bisherige Fortschritt geht verloren.')) { cloudMissionOfferPending = false; return; }
      var client = window.gaCockpitSessionClient;
      if (!client) { cloudMissionOfferPending = false; return; }
      client.submitIntent({ commandId: 'efb-cloud-load-' + Date.now(), intent: 'activate_cloud_mission',
        missionId: candidate.missionId, runId: candidate.control.runId, expectedRevision: 0,
        payload: { cloudUpdatedAt: candidate.updatedAt,
          replaceRun: { confirmed: true, missionId: run.missionId, runId: run.runId, revision: run.revision } }
      }).then(function (result) {
        if (!result || !result.ok) {
          window.alert('Die neue Mission konnte nicht geladen werden. Du kannst über den Ladebanner erneut versuchen.');
        }
      }).catch(function () { window.alert('Tracker-Verbindung prüfen und über den Ladebanner erneut versuchen.'); })
        .then(function () { cloudMissionOfferPending = false; renderMissionActionBanner(missionSnapshot); });
    }, 0);
  }

  var efbDebrief = null, efbDebriefKey = '';
  window.completeMissionCloseCleanup = function(record) {
    var debrief = efbDebrief, client = window.gaCockpitSessionClient;
    if (!debrief || !record || record.missionId !== debrief.missionId || record.runId !== debrief.runId
        || !client || !client.submitIntent) return false;
    return client.submitIntent({
      commandId: 'debrief-close-' + Date.now() + '-' + Math.random().toString(36).slice(2),
      intent: 'close_debrief', missionId: debrief.missionId, runId: debrief.runId,
      expectedRevision: debrief.revision, payload: {}
    }).then(function(result) {
      if (!result || !result.ok) {
        window.alert('Das Debrief konnte nicht geschlossen werden. Bitte Verbindung und aktuellen Missionsstand prüfen.');
        return false;
      }
      // The successful ACK is durable; ignore older polls still in flight.
      efbDebriefKey = debrief.runId + ':closed';
      window.hideFlightDebrief(debrief.missionId, debrief.runId);
      return true;
    });
  };

  function renderDebrief(payload) {
    var next = payload && payload.authoritySnapshot && payload.authoritySnapshot.debrief;
    if (!next) {
      if (efbDebrief) window.hideFlightDebrief(efbDebrief.missionId, efbDebrief.runId);
      efbDebrief = null;
      return;
    }
    efbDebrief = next;
    if (next.closedAt) {
      efbDebriefKey = next.runId + ':closed';
      window.hideFlightDebrief(next.missionId, next.runId);
    } else if (efbDebriefKey !== next.runId && efbDebriefKey !== next.runId + ':closed') {
      efbDebriefKey = next.runId;
      closeCargoManager(true);
      window.showFlightDebrief(next.record, { awaitingCleanup: true });
    }
  }

  function renderMissionPayload(payload) {
    renderDebrief(payload);
    offerCloudMissionReplacement(payload);
    var next = payload && (payload.available === true || (payload.authoritySnapshot && payload.authoritySnapshot.pendingCloudMission)) ? payload : null;
    var view = next && next.view && typeof next.view === 'object' ? next.view : {};
    var previousControl = missionSnapshot && missionSnapshot.control;
    var nextControl = next && next.control;
    if (!nextControl || !previousControl || previousControl.runId !== nextControl.runId) {
      cargoSignatureAnimationEndsAt = 0;
      cargoSignatureAnimationScope = '';
    }
    if (previousControl && nextControl && previousControl.runId === nextControl.runId
        && previousControl.missionId === nextControl.missionId
        && Number(nextControl.authorityRevision) < Number(previousControl.authorityRevision)) return;
    var interruptionNow = trackInterruptionResume(next);
    var openBoardingDialog = !interruptionNow && nextControl && !nextControl.cargoWindowCloseId && nextControl.executionAuthority === 'tracker' && nextControl.phase === 'boarding'
      && (!previousControl || previousControl.phase !== 'boarding' || previousControl.runId !== nextControl.runId);
    var signature = missionRenderSignature(next);
    var presentationSignature = JSON.stringify({
      mission: signature,
      interruption: interruptionNow ? [interruptionNow.status, interruptionNow.visible, interruptionNow.text] : null,
      resumedNotice: resumedNoticeUntil > Date.now() ? resumedNoticeKey : '',
      cloudPending: next && next.authoritySnapshot && next.authoritySnapshot.pendingCloudMission || null,
      intentPending: missionIntentPending === true,
      intentStatus: missionIntentStatus || '',
      intentTone: missionIntentTone || '',
      cargoManagerOpen: cargoManagerOpen === true
    });
    missionSnapshot = next;
    window.gaTrackerExecutionControl = next && next.control || null;
    if (window.MissionFireSearchMap) window.MissionFireSearchMap.render(map, window.L, window.MissionFireSearchMap.fromControl(nextControl));
    if (window.MissionResumeZoneMap) window.MissionResumeZoneMap.render(map, window.L, window.MissionResumeZoneMap.fromControl(nextControl));
    if (window.missionPoiChainRuntime) window.missionPoiChainRuntime.renderAuthorityProjection(nextControl && nextControl.chainSpec, nextControl && nextControl.poiTask && nextControl.poiTask.poiChain);
    if (window.missionSurveyPattern) window.missionSurveyPattern.renderAuthorityProjection(nextControl && nextControl.surveySpec, nextControl && nextControl.poiTask && nextControl.poiTask.surveyPattern);
    if (nextControl && nextControl.cargoWindowCloseId
        && (!previousControl || previousControl.cargoWindowCloseId !== nextControl.cargoWindowCloseId)) closeCargoManager(true);
    if (interruptionNow) {
      // An interrupted run shows no mission windows or prompts.
      if (cargoManagerOpen) closeCargoManager(true);
    } else if (nextControl && nextControl.cargoWindowOpenId && (!previousControl || previousControl.cargoWindowOpenId !== nextControl.cargoWindowOpenId)) openCargoManager(true);
    else if (openBoardingDialog) openCargoManager(true);
    if (!interruptionNow) renderBoardBookReminder(nextControl);
    renderPaxWidget(next);
    if (presentationSignature !== missionPresentationSignature) {
      missionPresentationSignature = presentationSignature;
      renderMissionActionBanner(next);
      renderTrainingGuidance(nextControl);
      renderMissionToolbar(next);
      renderCargoManager();
    }
    var drawer = byId('mapSideDrawer');
    var drawerOpen = drawer && drawer.classList.contains('is-open') && window.gaChecklistCurrentView() === 'mission';
    if (signature === missionSignature) {
      if (drawerOpen) updateMissionLiveFields(view);
      return;
    }
    missionSignature = signature;
    var button = document.querySelector('.ga-efb-host-mission');
    if (button) button.textContent = next && next.missionId ? 'Mission: ' + String(next.phase || next.state || 'aktiv').slice(0, 14) : 'Mission';
    if (drawerOpen) requestSideDrawerRefresh();
    report('info', 'mission-panel', next ? 'active' : 'empty', next ? 'Missionsstatus vom Tracker aktualisiert' : 'Keine aktive Tracker-Mission', next ? String(next.missionId || '') : '');
  }

  function renderChecklistPayload(payload) {
    var next = payload && payload.available === true && Array.isArray(payload.checklists)
      ? payload
      : { revision: 0, updatedAt: 0, checklists: [] };
    var signature = [next.revision || 0, JSON.stringify(next.checklists)].join('|');
    trackerChecklistLibrary = next;
    if (signature === checklistLibrarySignature) return;
    checklistLibrarySignature = signature;
    if (window.gaChecklistCurrentView && ['home','list','manager','viewer'].indexOf(window.gaChecklistCurrentView()) >= 0) requestSideDrawerRefresh();
    report('info', 'checklist-library', 'loaded', 'Eigene Checklisten vom Tracker geladen', 'count=' + next.checklists.length + ' revision=' + (next.revision || 0));
  }

  function automaticWaypointIndex() {
    var navigation = mapSnapshot && mapSnapshot.navigation;
    var route = mapSnapshot && mapSnapshot.route;
    if (!navigation || !route || !route.waypoints || !route.waypoints.length) return 0;
    return clamp(Math.round(Number(navigation.activeLegIndex) || 0) + 1, 0, route.waypoints.length - 1);
  }

  function selectedWaypointNavigation() {
    var route = mapSnapshot && mapSnapshot.route;
    var navigation = mapSnapshot && mapSnapshot.navigation;
    var waypoints = route && route.waypoints || [];
    if (!navigation || !waypoints.length) return null;
    var automaticIndex = automaticWaypointIndex();
    var selectedIndex = previewWaypointIndex == null ? automaticIndex : clamp(previewWaypointIndex, 0, waypoints.length - 1);
    var waypoint = waypoints[selectedIndex];
    var position = flight ? { lat: flight.lat, lon: flight.lon } : null;
    var distance = position ? distanceNmBetween(position, waypoint) : null;
    var bearing = position ? bearingBetween(position, waypoint) : null;
    if (selectedIndex === navigation.selectedWaypointIndex) {
      distance = navigation.distanceToNextNm;
      bearing = navigation.bearingToNextDeg;
    }
    return {
      automaticIndex: automaticIndex,
      selectedIndex: selectedIndex,
      waypoint: waypoint,
      distanceNm: distance == null ? 0 : distance,
      bearingDeg: bearing == null ? 0 : bearing,
      manual: previewWaypointIndex != null
    };
  }

  function renderPreviewLine(selected) {
    if (!previewLayer) return;
    if (!selected || !selected.waypoint || !flight || !window.isMapHintEnabled('magentaLine')) {
      if (previewLine) previewLayer.removeLayer(previewLine);
      previewLine = null;
      return;
    }
    var points = [
      [flight.lat, flight.lon],
      [selected.waypoint.lat, selected.waypoint.lon]
    ];
    if (!previewLine) {
      previewLine = L.polyline(points, Object.assign({}, window.GAMapLivePresentation.DIRECT_LINE_STYLE, {pane:'gaPreviewPane',renderer:previewRenderer || undefined})).addTo(previewLayer);
    } else {
      previewLine.setLatLngs(points);
    }
  }

  var telemetryPrevious = null;
  function updateStandaloneTelemetry(sample) {
    var altitude = Math.max(0, Math.round(sample.altFt));
    setText('teleAGL', altitude);
    var altitudeNode = byId('teleAGL');
    presentation.setStyle(altitudeNode, 'color', altitude < 1500 ? '#ff4444' : (altitude < 3000 ? '#ffcc44' : '#8ec5ff'));
    var timestamp = sample.capturedAt || Date.now();
    if (!telemetryPrevious || timestamp < telemetryPrevious.timestamp) {
      telemetryPrevious = { timestamp: timestamp, altitude: sample.altFt };
      return;
    }
    var dt = (timestamp - telemetryPrevious.timestamp) / 1000;
    if (dt <= 1) return;
    var vs = (sample.altFt - telemetryPrevious.altitude) / dt * 60;
    setText('teleGS', Number(sample.gsKts).toFixed(1));
    setText('teleVS', Math.round(vs));
    var node = byId('teleVS');
    presentation.setStyle(node, 'color', vs > 100 ? 'var(--green)' : (vs < -100 ? 'var(--red)' : '#fff'));
    telemetryPrevious = { timestamp: timestamp, altitude: sample.altFt };
  }

  function setRadioText(id, value, kind) {
    var node = byId(id); if (!node) return;
    var markup = GARadioTuningCore.text(value,kind);
    if (node._gaRadioMarkup !== markup || node.textContent !== String(value)) {
      node.innerHTML = markup; node._gaRadioMarkup = markup;
    }
  }

  function renderProgress() {
    var currentContext = mapSnapshot && mapSnapshot.context || {};
    setText('currentPosRef', currentContext.currentPosition || 'Position aktiv');
    setRadioText('currentFreqValue', currentContext.frequency || '\u2014', 'COM');
    setText('currentFreqSource', currentContext.frequencySource || '');
    var navigation = mapSnapshot && mapSnapshot.navigation;
    var route = mapSnapshot && mapSnapshot.route;
    var bar = byId('routeProgressBar');
    var next = byId('liveNextWpBox');
    if (!navigation || !route) {
      presentation.setStyle(bar, 'display', 'none');
      if (window.gaUpdateNextWaypointAirportInfo) window.gaUpdateNextWaypointAirportInfo(null, -1, 0);
      syncToolbarLayout();
      setInfoBoxAvailability('liveNextWpBox', false);
      if (previewLine && previewLayer) previewLayer.removeLayer(previewLine);
      previewLine = null;
      return;
    }
    var selected = selectedWaypointNavigation();
    presentation.setStyle(bar, 'display', 'grid');
    syncToolbarLayout();
    setInfoBoxAvailability('liveNextWpBox', !!next);
    var distance = routeProgressTarget === 'route' ? navigation.remainingDistanceNm : selected.distanceNm;
    var gs = flight ? flight.gsKts : 0;
    var context = mapSnapshot && mapSnapshot.context || {};
    setText('routeProgressPos', context.position || (formatNumber(navigation.routeDistanceNm, 1) + ' NM'));
    setText('routeProgressDst', formatNumber(distance, 1) + ' NM');
    setText('routeProgressEta', etaText(distance, gs));
    setText('routeProgressDur', durationText(distance, gs));
    setRadioText('routeProgressFreq', context.frequency || '--', 'COM');
    setRadioText('currentFreqValue', context.frequency || '\u2014', 'COM');
    setText('currentFreqSource', context.frequencySource || '');
    Array.prototype.forEach.call(document.querySelectorAll('.route-progress-target'), function (node) {
      presentation.setText(node, routeProgressTarget === 'route' ? 'RTE' : 'WPT');
    });
    var labels = context.waypointLabels || [];
    var label = labels.filter(function (item) { return item.lat === selected.waypoint.lat && item.lon === selected.waypoint.lon; })[0];
    var name = label && label.name || selected.waypoint.name || selected.waypoint.id || 'NEXT';
    var nameNode = byId('nextWpName');
    var airportDetails = window.gaUpdateNextWaypointAirportInfo && window.gaUpdateNextWaypointAirportInfo(selected.waypoint, selected.selectedIndex, route.waypoints.length);
    var frequency = !airportDetails && label && label.frequency ? String(label.frequency) : '';
    var radioKind = label && label.radioKind || selected.waypoint.radioKind || (selected.waypoint.kind === 'navaid' ? '' : 'COM');
    var nameKey = JSON.stringify([String(name), frequency, radioKind]);
    if (nameNode && frequency) {
      // Keep the frequency markup and glyph spans instead of clearing them
      // to plain name text before rebuilding the same markup each sample.
      if (nameNode._gaWaypointLabel !== nameKey || nameNode.textContent !== String(name) + frequency
          || !nameNode.querySelector('div') || nameNode.querySelector('div').textContent !== frequency) {
        nameNode.innerHTML = GARadioTuningCore.waypoint(name,radioKind) + '<div style="font-size:11px;color:#9fd3ff;margin-top:1px;line-height:1.1;">' + GARadioTuningCore.text(frequency, radioKind) + '</div>';
        nameNode._gaWaypointLabel = nameKey;
      }
    } else {
      if (nameNode && (nameNode._gaWaypointLabel !== nameKey || nameNode.textContent !== String(name))) {
        nameNode.innerHTML = GARadioTuningCore.waypoint(name, radioKind);
        nameNode._gaWaypointLabel = nameKey;
      }
    }
    setText('nextWpCourse', leftPad(Math.round(selected.bearingDeg || 0), 3) + '\u00b0');
    setText('nextWpDist', formatNumber(selected.distanceNm, 1));
    var previousButton = byId('nextLegPrevBtn');
    var nextButton = byId('nextLegNextBtn');
    if (previousButton && previousButton.disabled !== (selected.selectedIndex <= 0)) previousButton.disabled = selected.selectedIndex <= 0;
    if (nextButton && nextButton.disabled !== (selected.selectedIndex >= route.waypoints.length - 1)) nextButton.disabled = selected.selectedIndex >= route.waypoints.length - 1;
    renderPreviewLine(selected);
  }

  function createSvg(name, attributes) {
    var node = document.createElementNS('http://www.w3.org/2000/svg', name);
    Object.keys(attributes || {}).forEach(function (key) { node.setAttribute(key, String(attributes[key])); });
    return node;
  }

  var compassPresentation = window.GAMapLivePresentation.createCompass(document);
  function buildCompass() {
    compassPresentation.buildRose();
    compassPresentation.buildFixed();
    var wrap = byId('compassRoseWrap');
    if (wrap) { wrap.style.display = 'block'; wrap.addEventListener('click', function () { wrap.classList.toggle('compass-minimized'); }); }
  }

  function updateCompass() {
    compassPresentation.updateHeading(flight ? flight.headingDeg : 0);
    var navigation = mapSnapshot && mapSnapshot.navigation;
    if (navigation) {
      var selected = selectedWaypointNavigation();
      compassPresentation.updateInstruments(selected.bearingDeg, navigation.inboundBearingDeg, navigation.crossTrackNm);
    } else {
      var bug = byId('compassBugGroup');
      presentation.setStyle(bug, 'display', 'none');
      var cdi = byId('compassCdiGroup');
      presentation.setStyle(cdi, 'display', 'none');
    }
  }

  function ensureProfileEmpty(text) {
    var strip = byId('mapProfileStrip');
    if (!strip) return;
    var node = strip.querySelector('.ga-profile-empty');
    if (!node) { node = document.createElement('div'); node.className = 'ga-profile-empty'; strip.appendChild(node); }
    presentation.setText(node, text || '');
    presentation.setStyle(node, 'display', text ? 'flex' : 'none');
  }

  function setupProfileResize() {
    initProfileResize();
  }

  function renderProfile() {
    window.liveActiveWpIndex = previewWaypointIndex;
    if (window.gaEfbProfile) window.gaEfbProfile.update(mapSnapshot, flight, map);
  }

  function nearestProfilePoint(latlng) {
    var profile = mapSnapshot && mapSnapshot.profile;
    var points = profile && profile.points || [];
    var best = null;
    var bestDistance = Infinity;
    points.forEach(function (point) {
      if (!isFiniteNumber(point.lat) || !isFiniteNumber(point.lon)) return;
      var distance = map.distance(latlng, [point.lat, point.lon]);
      if (distance >= bestDistance) return;
      bestDistance = distance;
      best = point;
    });
    return best;
  }

  function openMapContextInfo(latlng, source) {
    if (!map || !latlng) return;
    window.gaOpenMapContextInfo(latlng, source);
  }

  function toggleMapContextPick() {
    contextPickActive = !contextPickActive;
    var button = document.querySelector('.ga-efb-host-context');
    if (button) {
      button.classList.toggle('active', contextPickActive);
      button.textContent = contextPickActive ? _hT('Was ist hier (An)') : _hT('Was ist hier');
    }
    if (contextPickActive) { toggleMapDrawMode(false); if (measureMode) toggleMeasureMode(); }
    if (map) map.getContainer().style.cursor = contextPickActive ? 'help' : '';
    report('info', 'map-context', contextPickActive ? 'enabled' : 'disabled', 'Was-ist-hier-Modus umgeschaltet');
  }

  function clearMapContextPress() {
    if (mapContextPress && mapContextPress.timer) window.clearTimeout(mapContextPress.timer);
    mapContextPress = null;
  }

  // Client coordinates are screen pixels. The EFB scales the whole body (GAEfbUiScale, CSS
  // transform), while Leaflet container points are unscaled. Same conversion as the other
  // EFB drag code; without the scale helper the plain offset stays as before.
  function mapContextPressContainerPoint(x, y, rect, uiScale) {
    var dx = x - rect.left;
    var dy = y - rect.top;
    if (uiScale && typeof uiScale.delta === 'function') return { x: uiScale.delta(dx), y: uiScale.delta(dy) };
    return { x: dx, y: dy };
  }

  function mapContextInputType(event) {
    var eventType = String(event && event.type || '');
    return eventType.indexOf('touch') === 0
      ? 'touch'
      : (eventType.indexOf('pointer') === 0 ? 'pointer' : 'mouse');
  }

  function mapContextEventPoint(event) {
    if (!event) return null;
    var inputType = mapContextInputType(event);
    var source = event;
    if (inputType === 'touch') {
      source = event.touches && event.touches.length
        ? event.touches[0]
        : (event.changedTouches && event.changedTouches.length ? event.changedTouches[0] : null);
    }
    if (!source) return null;
    var x = Number(source.clientX);
    var y = Number(source.clientY);
    if (!isFiniteNumber(x) || !isFiniteNumber(y)) return null;
    var inputId = inputType === 'touch'
      ? (source.identifier == null ? 0 : source.identifier)
      : (inputType === 'pointer' ? (event.pointerId == null ? 0 : event.pointerId) : 0);
    return { x: x, y: y, key: inputType + ':' + inputId, inputType: inputType };
  }

  function bindMapContextLongPress() {
    if (!map) return;
    var container = map.getContainer();
    if (!container || container.getAttribute('data-ga-context-longpress') === '1') return;
    container.setAttribute('data-ga-context-longpress', '1');
    function begin(event) {
      var input = mapContextEventPoint(event);
      if (!input) return;
      if (mapDrawState.enabled || measureMode || event.isPrimary === false) {
        clearMapContextPress();
        return;
      }
      if (input.inputType === 'touch' && event.touches && event.touches.length !== 1) {
        clearMapContextPress();
        return;
      }
      if (input.inputType !== 'touch' && event.button != null && event.button !== 0) return;
      if (event.target && event.target.closest && event.target.closest('.leaflet-popup, .leaflet-control, button, input, .map-draw-rail, .map-draw-menu')) return;
      if (mapContextPress
        && Date.now() - mapContextPress.startedAt < 80
        && Math.hypot(input.x - mapContextPress.x, input.y - mapContextPress.y) < 3) return;
      clearMapContextPress();
      var rect = container.getBoundingClientRect();
      var start = { x: input.x, y: input.y, key: input.key, inputType: input.inputType, startedAt: Date.now() };
      start.timer = window.setTimeout(function () {
        if (!mapContextPress || mapContextPress.key !== start.key) return;
        var offset = mapContextPressContainerPoint(start.x, start.y, rect, window.GAEfbUiScale);
        var point = L.point(offset.x, offset.y);
        mapContextSuppressClickUntil = Date.now() + 900;
        clearMapContextPress();
        openMapContextInfo(map.containerPointToLatLng(point), 'longpress');
      }, 650);
      mapContextPress = start;
    }
    function move(event) {
      if (event && event.touches && event.touches.length !== 1) {
        clearMapContextPress();
        return;
      }
      var input = mapContextEventPoint(event);
      if (!mapContextPress) return;
      if (!input) {
        if (mapContextPress.inputType === mapContextInputType(event)) clearMapContextPress();
        return;
      }
      if (mapContextPress.key !== input.key) return;
      if (Math.hypot(input.x - mapContextPress.x, input.y - mapContextPress.y) > 12) clearMapContextPress();
    }
    function end(event) {
      if (!mapContextPress) return;
      var input = mapContextEventPoint(event);
      if ((input && mapContextPress.key === input.key)
        || (!input && mapContextPress.inputType === mapContextInputType(event))) clearMapContextPress();
    }
    container.addEventListener('pointerdown', begin, true);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
    container.addEventListener('mousedown', begin, true);
    window.addEventListener('mousemove', move, true);
    window.addEventListener('mouseup', end, true);
    container.addEventListener('touchstart', begin, true);
    window.addEventListener('touchmove', move, true);
    window.addEventListener('touchend', end, true);
    window.addEventListener('touchcancel', end, true);
    container.addEventListener('click', function (event) {
      if (Date.now() >= mapContextSuppressClickUntil) return;
      if (event.target && event.target.closest && event.target.closest('.ga-map-context-popup')) return;
      if (event.preventDefault) event.preventDefault();
      if (event.stopImmediatePropagation) event.stopImmediatePropagation();
    }, true);
  }

  function handleMapClick(event) {
    if (Date.now() < mapContextSuppressClickUntil || isMapUiClickTarget(event.originalEvent)) return;
    if (handleMapDrawMapClick(event)) return;
    if (measureMode) { addMeasurePoint(event.latlng); return; }
    if (contextPickActive) { openMapContextInfo(event.latlng, 'pick-mode'); return; }
    dismissMapContextInfo({ clearHighlight: true });
    if (getMapSingleClickMode() !== 'off') {
      pendingMapInfoTapSeq += 1;
      if (!resolveMapSingleClickAt(event.latlng)) scheduleMapInfoTapResolution(event.latlng);
    }
  }

  function fetchJson(url, timeoutMs) {
    return window.GATrackerCockpitSessionClient.requestJson(fetch, url, { cache: 'no-store' }, timeoutMs || 15000).then(function (result) {
      if (!result.response.ok) throw new Error('HTTP ' + result.response.status);
      return result.body;
    });
  }

  // Funk-Liste der Route fertig aus dem Tracker (v702); das Radio-Menue zeigt sie sofort.
  window.gaTrackerRadioList = function () {
    return fetchJson('/api/v1/radio-list', 3000).then(function (value) {
      var list = safePayload(value);
      return list && list.available === true ? list : null;
    });
  };

  var localFlightRevision = null;
  function disconnectFlight(retainTelemetry) {
    telemetryRetained = !!retainTelemetry && (!!flight || telemetryRetained);
    var telemetry = byId('liveTelemetryBox');
    if (telemetry.classList.contains('ga-telemetry-stale') !== telemetryRetained) telemetry.classList.toggle('ga-telemetry-stale', telemetryRetained);
    flight = null;
    window.GADisplayClock.clear();
    telemetryPrevious = null;
    localNavigationState = {};
    window.lastLiveTerrainFt = null;
    window.gaEfbProfile.disconnected();
    refreshLocalNavigation();
    ['liveTelemetryBox','liveCurrentBox','liveNextWpBox'].forEach(function(id){setInfoBoxAvailability(id, id === 'liveTelemetryBox' && telemetryRetained);});
    if (planeMarker) { map.removeLayer(planeMarker); planeMarker = null; }
    if (typeof window.gaEfbClearTraffic === 'function') window.gaEfbClearTraffic();
    updateCompass();
    renderProgress();
  }
  // Vereinsflotte: another pilot changed the crew fleet (tracker-crew-fleet-watch.js).
  // Shown once per change for 30 s, closable with x.
  var fleetNoticeShownId = '';
  var fleetNoticeTimer = null;
  function hideFleetNotice() {
    var node = byId('gaFleetNotice');
    if (node) node.style.display = 'none';
    clearTimeout(fleetNoticeTimer);
  }
  function renderFleetNotice(notice) {
    if (!notice || !notice.id || !notice.text || notice.id === fleetNoticeShownId) return;
    fleetNoticeShownId = notice.id;
    var node = byId('gaFleetNotice');
    if (!node) {
      node = document.createElement('div');
      node.id = 'gaFleetNotice';
      node.setAttribute('role', 'status');
      node.style.cssText = 'position:fixed;left:50%;top:72px;transform:translateX(-50%);z-index:10007;display:none;align-items:flex-start;gap:10px;'
        + 'max-width:min(560px,calc(100% - 24px));padding:10px 12px;background:#172536;color:#fff;border:1px solid #3d6f9e;border-radius:8px;'
        + 'box-shadow:0 4px 14px rgba(0,0,0,.45);font:600 14px/1.35 system-ui,sans-serif;';
      var text = document.createElement('span');
      text.id = 'gaFleetNoticeText';
      text.style.cssText = 'flex:1;min-width:0;overflow-wrap:anywhere;';
      var close = document.createElement('button');
      close.type = 'button';
      close.setAttribute('aria-label', _hT('Hinweis schließen'));
      close.textContent = '\u00d7';
      close.style.cssText = 'flex:none;border:0;background:transparent;color:#fff;font:700 20px/1 system-ui,sans-serif;cursor:pointer;padding:0 2px;';
      close.addEventListener('click', hideFleetNotice);
      node.appendChild(text);
      node.appendChild(close);
      document.body.appendChild(node);
    }
    byId('gaFleetNoticeText').textContent = '\uD83D\uDEE9\uFE0F ' + notice.text;
    node.style.display = 'flex';
    clearTimeout(fleetNoticeTimer);
    fleetNoticeTimer = setTimeout(hideFleetNotice, 30000);
  }

  var flightPollFailures = 0, lastFlightPollSuccessAt = 0;
  function poll() {
    if (pollingClosed) return;
    fetchJson('/api/v1/snapshot' + (localFlightRevision == null ? '' : '?after=' + localFlightRevision), 5000).then(function (envelope) {
      if (pollingClosed) return;
      flightPollFailures = 0; lastFlightPollSuccessAt = Date.now();
      if (!trackerOnline) setTrackerState(_hT('Tracker verbunden'), false);
      trackerOnline = true;
      var payload = safePayload(envelope);
      localFlightRevision = !payload || payload.localRevision == null ? null : payload.localRevision;
      try {
        renderFlight(payload);
        notifyParentState('live');
      } catch (error) {
        // A successful HTTP response proves connectivity. A rendering exception
        // must not reset the plane or trigger the shell's connection recovery.
        report('error', 'render', 'flight-error', 'Fluganzeige konnte nicht aktualisiert werden', String(error && (error.stack || error.message) || error));
      }
      pollTimer = window.setTimeout(poll, localFlightRevision == null ? 1000 : 0);
    }, function (error) {
      if (pollingClosed) return;
      flightPollFailures++;
      var disconnected = !lastFlightPollSuccessAt || flightPollFailures >= 2 || Date.now() - lastFlightPollSuccessAt >= 10000;
      trackerOnline = false;
      if (disconnected) { disconnectFlight(true); notifyParentState('error'); }
      setTrackerState(disconnected ? _hT('Tracker nicht erreichbar') : _hT('Tracker antwortet verzögert'), true);
      report('warn', 'poll', disconnected ? 'tracker-unreachable' : 'tracker-delayed', 'Snapshot-Polling fehlgeschlagen', String(error && error.message || error));
      pollTimer = window.setTimeout(poll, 1000);
    });
  }

  function pollAuxiliary(url, receive, interval) {
    if (pollingClosed) return;
    fetchJson(url, 5000).then(function (envelope) {
      if (!pollingClosed) receive(safePayload(envelope));
    }).catch(function (error) {
      if (!pollingClosed) report('warn', 'poll', 'auxiliary-error', url, String(error && (error.stack || error.message) || error));
    }).then(function () {
      if (!pollingClosed) auxiliaryPollTimers[url] = window.setTimeout(function () { pollAuxiliary(url, receive, interval); }, interval);
    });
  }

  function pollMission() {
    if (pollingClosed) return;
    var responseEpoch = missionResponseEpoch;
    fetchJson('/api/v1/mission', 5000).then(function (envelope) {
      if (pollingClosed) return;
      if (responseEpoch === missionResponseEpoch) renderMissionPayload(safePayload(envelope));
      missionPollTimer = window.setTimeout(pollMission, missionIntentPending || cargoManagerOpen ? 300 : 550);
    }).catch(function () {
      if (pollingClosed) return;
      missionPollTimer = window.setTimeout(pollMission, 1000);
    });
  }

  function syncProfileButton() {
    var button = byId('vpToggleBtn');
    presentation.setText(button, '\uD83D\uDCCA ' + (preferences.profileVisible ? _hT('Profil (An)') : _hT('Profil (Aus)')));
  }

  function syncToolbarLayout() {
    var collapsed = !!preferences.toolbarCollapsed;
    var bar = byId('routeProgressBar');
    var visible = !!(bar && bar.style.display !== 'none' && mapSnapshot && mapSnapshot.navigation && mapSnapshot.route);
    if (document.body.classList.contains('toolbar-collapsed') !== collapsed) document.body.classList.toggle('toolbar-collapsed', collapsed);
    if (document.body.classList.contains('route-progress-visible') !== visible) document.body.classList.toggle('route-progress-visible', visible);
    positionAirspaceBanner();
    if (visible) presentation.setStyle(document.body, '--route-progress-height', Math.round(window.GAEfbUiScale.delta(bar.getBoundingClientRect().height)) + 'px');
    var button = byId('mapToolbarToggle');
    if (button) {
      presentation.setText(button, collapsed ? '\u25bc' : '\u25b2');
      presentation.setAttribute(button, 'aria-expanded', String(!collapsed));
      presentation.setAttribute(button, 'aria-label', collapsed ? _hT('Menüleiste einblenden') : _hT('Menüleiste ausblenden'));
    }
    if (window.GAEfbFloatingLayout) window.GAEfbFloatingLayout.refresh();
  }

  window.toggleMapToolbar = function () {
    preferences.toolbarCollapsed = !preferences.toolbarCollapsed;
    queueUiPreference('toolbarCollapsed', preferences.toolbarCollapsed);
    closeHostMenus();
    syncToolbarLayout();
    savePreferences();
    window.setTimeout(function () {
      syncToolbarLayout();
      if (map) map.invalidateSize(false);
    }, 310);
  };
  window.toggleMapProfile = function () {
    preferences.profileVisible = !preferences.profileVisible;
    queueUiPreference('profileVisible', preferences.profileVisible);
    document.body.classList.toggle('profile-hidden', !preferences.profileVisible);
    syncProfileButton();
    savePreferences();
    window.setTimeout(function () { if (map) map.invalidateSize(false); renderProfile(); }, 30);
  };
  window.showSettingsHelp = function (topic, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    var normalized = String(topic || '').toLowerCase();
    var text = normalized.indexOf('drawer') >= 0
      ? 'Mission und Checklisten kommen im EFB direkt vom Tracker. Änderungen erfolgen weiterhin in der verbundenen App.'
      : 'Der EFB-Kartentisch zeigt Route, Flugzeugposition und Tracker-Status. Layer und Anzeigen lassen sich über die obere Leiste umschalten.';
    var status = byId('checklistDrawerStatus');
    if (status) status.textContent = _hT(text);
    report('info', 'help', normalized || 'map', text);
    return false;
  };
  window.refreshRouteProgressBar = renderProgress;
  window.toggleRouteProgressTarget = function () { routeProgressTarget = routeProgressTarget === 'wpt' ? 'route' : 'wpt'; renderProgress(); };
  window.stepLiveNextLegPreview = function (delta, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    var route = mapSnapshot && mapSnapshot.route;
    var waypoints = route && route.waypoints || [];
    if (!waypoints.length) return;
    var current = previewWaypointIndex == null ? automaticWaypointIndex() : previewWaypointIndex;
    previewWaypointIndex = clamp(current + Number(delta || 0), 0, waypoints.length - 1);
    window.liveActiveWpIndex = previewWaypointIndex;
    // Like the App preview button, evaluate the selected waypoint immediately.
    localNavigationState.lastAdvanceAt = 0;
    refreshLocalNavigation();
    renderProgress(); updateCompass(); renderProfile();
    report('info', 'waypoint-preview', 'select', 'Wegpunktvorschau umgeschaltet', String(previewWaypointIndex));
  };
  window.resetMainRoute = function () {
    // Umweg: erst fragen, dann zurück zur Missionsroute (der Tracker löscht den Umweg).
    if (mapSnapshot && mapSnapshot.detour && !window.confirm(_hT('Umweg beenden und zurück zur Missionsroute?'))) return;
    navigationClient.edit({ action: 'reset' });
  };
  window.minimizeWin95OverlayWindow = function () {};
  window.closeWin95OverlayWindow = function () { return closeHost('window-close'); };
  window.toggleMapTable = function () { return closeHost('toggle-map-table'); };

  window.addEventListener('pagehide', saveLiveTrail);
  document.addEventListener('visibilitychange', function() { if (document.hidden) saveLiveTrail(); });

  // Language switch: redraw the labels this host writes itself (texts from the shared web
  // modules redraw on their own).
  if (window.GAI18n && typeof window.GAI18n.onChange === 'function') {
    window.GAI18n.onChange(function () {
      try { syncFontScaleControls(); } catch (_) {}
      try { if (typeof window.updateSnapButtonUI === 'function') window.updateSnapButtonUI(); } catch (_) {}
      try { syncProfileButton(); syncToolbarLayout(); } catch (_) {}
      var bootNode = byId('gaEfbBootStatus');
      if (bootNode && bootNode.hasAttribute('data-boot-message')) bootNode.textContent = _hT(bootNode.getAttribute('data-boot-message'));
      var contextButton = document.querySelector('.ga-efb-host-context');
      if (contextButton) contextButton.textContent = contextPickActive ? _hT('Was ist hier (An)') : _hT('Was ist hier');
      try { cargoManagerSignature = ''; renderCargoManager(); } catch (_) {}
      try { renderMissionActionBanner(missionSnapshot); } catch (_) {}
    });
  }

  function init() {
    boot('host-init', 'Kartentisch wird initialisiert', false);
    try {
      if (!API || !L) {
        setTrackerState(_hT('Kartentisch-Module fehlen'), true);
        boot('host-missing-modules', 'Kartentisch-Module fehlen', true);
        notifyParentState('error', { stage: 'host-missing-modules' });
        return;
      }
      configureOriginalChrome();
      boot('host-chrome', 'Kartentisch-Oberflaeche bereit', false);
      initializeMap();
      if (!map) throw new Error('Leaflet-Karte wurde nicht initialisiert.');
      configureDisplayControls();
      loadDisplaySettings();
      loadUiPreferences();
      setupEfbUiCompatibility();
      setFollow(preferences.follow);
      var bootStatus = byId('gaEfbBootStatus');
      if (bootStatus) bootStatus.style.display = 'none';
      report('info', 'boot', 'host-ready', 'Kartentisch und Karte bereit');
      notifyParentState('ready', { stage: 'host-ready' });
      poll();
      pollAuxiliary('/api/v1/status', function (status) {
        reportVectorMapView();
        if (status && status.display) applyUiPreferences(status.display);
        if (status) renderFleetNotice(status.crewFleetNotice);
        if (trackerOnline) setTrackerState(status && status.simulatorConnected ? 'Tracker + Simulator verbunden' : 'Tracker verbunden | warte auf Simulator', false);
      }, 1000);
      pollAuxiliary('/api/v1/map', renderMapPayload, 1000);
      pollAuxiliary('/api/v1/checklists', renderChecklistPayload, 10000);
      pollMission();
    } catch (error) {
      var message = error && error.message || String(error);
      setTrackerState(_hT('Kartentisch konnte nicht starten'), true);
      boot('host-init-error', message, true);
      report('error', 'host-init', 'exception', message, error && error.stack || '');
      notifyParentState('error', { stage: 'host-init-error', message: message });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  window.addEventListener('beforeunload', function () {
    Object.keys(flightPlanJobs).forEach(function(jobId) { flightPlanMessage('ga-flightplan-cancel', {jobId:jobId}); clearTimeout(flightPlanJobs[jobId].timer); });
    pollingClosed = true;
    if (uiStorageTimer !== null) { window.clearInterval(uiStorageTimer); watchUiStorage(); }
    if (layoutDiagnosticTimer !== null) window.clearTimeout(layoutDiagnosticTimer);
    Object.keys(auxiliaryPollTimers).forEach(function (url) { window.clearTimeout(auxiliaryPollTimers[url]); });
    if (pollTimer) window.clearTimeout(pollTimer);
    if (missionPollTimer) window.clearTimeout(missionPollTimer);
    if (efbUiObserver) efbUiObserver.disconnect();
  });
})();
