/* Local data/telemetry adapter for the unmodified standalone profile renderer.
 * No warning emitters or mission state machine run in this surface. */
var map = null, routeWaypoints = [], activeAirspaces = [], globalAirports = null;
var currentDepElev = null, currentDestElev = null, currentStartICAO = '', currentDestICAO = '';
var freqCache = {}, runwayCache = {}, currentDepFreq = '', currentDestFreq = '', currentSName = '', currentDName = '';
window.gaChecklistHost = {};
var vpProfileLockIdx = -1, vpProfileLockSig = '';
var currentMissionData = null, smoothedGS = 0, smoothedVS = 0, gpsState = 'connected';
var isAutoFollow = true, lastAutoFollowPanAt = 0, lastAutoFollowPanPos = null;
var liveNextLegIndex = 0, liveActiveWpIndex = null;
function clampLiveWpIndex(idx) {
    return Math.max(0, Math.min(Number(idx) || 0, Math.max(0, routeWaypoints.length - 1)));
}
function isGpsLive(maxAgeMs) {
    return !!(window.lastLiveGpsPos && Date.now() - window.lastLiveGpsPos.t < (maxAgeMs || 30000));
}
window.gaTerrainAvoidTileUrl = function(z,x,y) { return '/api/v1/terrain-tiles/' + z + '/' + x + '/' + y + '.png'; };
// Coherent kann kein getImageData: der Tracker liefert Terrain-Avoid-Kacheln fertig eingefärbt.
window.gaTerrainAvoidColoredTileUrl = function(z,x,y,alt,warn,safe) { return '/api/v1/terrain-avoid-tiles/' + z + '/' + x + '/' + y + '.png?alt=' + alt + '&warn=' + warn + '&safe=' + safe; };
var calcNav = window.GANavigationWarnings.calcNav;
var getDestinationPoint = window.GANavigationWarnings.getDestinationPoint;
var applyAirspaceLimitHeuristics = window.GANavigationWarnings.applyAirspaceLimitHeuristics;
var getAirspaceStyle = window.GANavigationWarningPresentation.style;
var getAirspaceDisplayName = window.GANavigationWarningPresentation.displayName;
function formatAsLimit(lim) {
    if (!lim) return '?';
    if (lim.referenceDatum === 0 && lim.value === 0) return 'GND';
    if (lim.unit === 6) return 'FL ' + lim.value;
    var u = lim.unit === 1 ? 'FT' : 'M';
    var r = lim.referenceDatum === 1 ? ' MSL' : (lim.referenceDatum === 0 ? ' AGL' : '');
    return lim.value + ' ' + u + r;
}
(function () {
    var profileAltRangeKey = '';
    var routeKey = '', lastMotion = null, airspaceKey = '', airspacePending = false, spaceRetryAt = 0;
    var airportPromise = null, airportLoadedAt = 0, predictionPending = false, predictionAt = 0, predictionLayer = null;
    // Coherent may have fetch but no AbortController or ReadableStream. Local
    // JSON transport uses XHR so profile cancellation works there as well.
    function createAbortController() {
        if (typeof AbortController === 'function') return new AbortController();
        var listeners=[];
        var signal={aborted:false,
            addEventListener:function(type,fn){if(type==='abort')listeners.push(fn);},
            removeEventListener:function(type,fn){listeners=listeners.filter(function(item){return item!==fn;});}};
        return {signal:signal,abort:function(){if(signal.aborted)return;signal.aborted=true;listeners.slice().forEach(function(fn){fn();});listeners=[];}};
    }
    function localResponse(payload, signal) {
        return new Promise(function(resolve,reject){
            var xhr=new XMLHttpRequest(), settled=false;
            function finish(error,value){
                if(settled)return;settled=true;
                if(signal)signal.removeEventListener('abort',abort);
                if(error)reject(error);else resolve(value);
            }
            function abort(){var error=new Error('Aborted');error.name='AbortError';finish(error);xhr.abort();}
            if(signal&&signal.aborted){abort();return;}
            xhr.open('POST','/api/v1/profile-data',true);
            xhr.timeout=payload.kind === 'resource' && /^\/api\/v1\/dwd-icon-eu\?/.test(payload.url) ? 35000 : 20000;
            xhr.setRequestHeader('Content-Type','application/json');
            xhr.onload=function(){finish(null,{ok:xhr.status>=200&&xhr.status<300,status:xhr.status,
                headers:{get:function(name){return xhr.getResponseHeader(name);}},
                text:function(){return Promise.resolve(xhr.responseText);},
                clone:function(){return this;},
                json:function(){return Promise.resolve().then(function(){return JSON.parse(xhr.responseText);});}});};
            xhr.onerror=function(){finish(new Error('Profil-Daten nicht verfügbar'));};
            xhr.ontimeout=function(){finish(new Error('Profil-Daten Zeitüberschreitung'));};
            if(signal)signal.addEventListener('abort',abort);
            xhr.send(JSON.stringify(payload));
        });
    }
    function request(kind, payload, signal) {
        return localResponse(Object.assign({kind:kind},payload),signal).then(function(res){
            if(!res.ok)throw new Error('Profil-Daten nicht verfügbar ('+res.status+')');
            return res.json();
        });
    }
    function refreshAirspaces(points, mode, areaKey) {
        if(mode !== vpMode) return;
        if (!points || points.length < 2 || airspacePending || Date.now() < spaceRetryAt) return;
        var key = mode + ':' + (areaKey || points.map(function(p){return p.lat.toFixed(2)+','+p.lon.toFixed(2)}).join('|'));
        if (key === airspaceKey) return;
        airspacePending = true;
        var requestedRoute = routeKey;
        request('airspaces', { points: points }).then(function(value) {
            if(mode !== vpMode || requestedRoute !== routeKey) return;
            activeAirspaces = Array.isArray(value) ? value : [];
            airspaceKey = key; window._activeAirspacesVersion = (window._activeAirspacesVersion || 0) + 1;
            window._vpAsCache = null; renderMapProfile();
        }).catch(function(error) { spaceRetryAt = Date.now() + 10000; console.warn('[EFB Profile]', error.message); })
          .then(function(){airspacePending=false;});
    }
    window.gaProfileDataProvider = {
        createAbortController:createAbortController,
        planningAltitudeFt:function(){return Number(document.getElementById('altMapInput').textContent);},
        fetch: function(url, options) {
            return localResponse({kind:'resource',url:String(url),body:options && options.body},options && options.signal);
        },
        terrain: function(points, signal, mode) {
            refreshAirspaces(points, mode);
            return request('terrain', {points: points}, signal);
        }
    };
    window.gaChecklistHost.airportUpdated = function() {
        if (window.gaChecklistCurrentView && ['radio','place','airport-info'].indexOf(window.gaChecklistCurrentView()) >= 0) window.gaChecklistRefresh();
    };
    var navpointLoadSeq=0;
    window.gaFetchNavpoints = function(bounds) { var seq=++navpointLoadSeq; return request('navpoints', { points: [
        {lat: bounds.south, lon: bounds.west, distNM: 0}, {lat: bounds.north, lon: bounds.east, distNM: 0}
    ]}).then(function(points){if(seq===navpointLoadSeq)cachedNavData=points;return points;}); };
    window.gaAirportDetailsHost = {
        snapshots: function(bounds) { return request('airports', {points: [
            {lat: bounds.south, lon: bounds.west, distNM: 0}, {lat: bounds.north, lon: bounds.east, distNM: 0}
        ]}); },
        fetchWithTimeout: function(url, timeoutMs) {
            var controller = createAbortController();
            var timer = setTimeout(function(){controller.abort();}, timeoutMs);
            return window.gaProfileDataProvider.fetch(url, {signal: controller.signal}).then(function(value){clearTimeout(timer);return value;}, function(error){clearTimeout(timer);throw error;});
        }
    };
    window.gaAirportWeatherHost = {cache: {}, fetchWithTimeout: window.gaAirportDetailsHost.fetchWithTimeout};
    window.gaMapContextHost = {
        pane: 'gaGeometryPane',
        cachedFeature: function(latlng) {
            var candidates = Object.keys(globalAirports || {}).map(function(icao) {
                var apt = globalAirports[icao];
                if (Math.abs(apt.lat-latlng.lat) > 0.5 || Math.abs(apt.lon-latlng.lng) > 0.5) return null;
                // airports.json elevation is already feet, unlike OpenAIP's quantity.
                return normalizeMapContextAirportFeature(Object.assign({}, apt, {icao:icao,
                    elevation: apt.elevation == null ? null : {value:apt.elevation,unit:1}}));
            });
            return findNearestMapContextFeature(candidates,latlng);
        },
        terrain: function(latlng) { return request('terrain', {points:[{lat:latlng.lat,lon:latlng.lng,distNM:0}]}).then(function(rows){return rows[0] && rows[0].elevFt;}); }
    };
    // Point popups request the same raw snapshot for both independent sections;
    // coalesce them locally instead of fetching/normalizing separate UI models.
    var popupSnapshotPending = {};
    window.gaGetEfbMapAviation = function(bounds, zoom, signal) {
        return request('mapAviation', {body:{zoom:zoom},points:[
            {lat:bounds.south,lon:bounds.west,distNM:0},{lat:bounds.north,lon:bounds.east,distNM:0}
        ]}, signal);
    };
    window.gaGetAviationSnapshotForBounds = function(bounds) {
        var key = JSON.stringify(bounds);
        if (!popupSnapshotPending[key]) popupSnapshotPending[key] = request('aviation', {points:[
            {lat:bounds.south,lon:bounds.west,distNM:0},{lat:bounds.north,lon:bounds.east,distNM:0}
        ]}).then(function(value){delete popupSnapshotPending[key];return value;},function(error){delete popupSnapshotPending[key];throw error;});
        return popupSnapshotPending[key];
    };
    window.gaGetAviationCollectionForBounds = function(collection,bounds) {
        return window.gaGetAviationSnapshotForBounds(bounds).then(function(value){return value[collection] || [];});
    };
    window.gaChecklistHost.fetch = window.gaProfileDataProvider.fetch;
    window.gaChecklistHost.createAbortController = createAbortController;
    window.gaMapRadarFetch = window.gaProfileDataProvider.fetch;
    window.gaMapSatelliteFetch = window.gaProfileDataProvider.fetch;
    window.gaMapSatelliteTileUrl = function(mode, time, z, x, y) {
        return '/api/v1/weather-satellite/' + mode + '/' + z + '/' + x + '/' + y + '.png?time=' + encodeURIComponent(time);
    };
    window.gaCheckDwdWeather = function() {
        var url = '/api/v1/dwd-icon-eu';
        return request('resource', {url: url + '?points=0,0'}).then(function(data) {
            if (data && typeof window.gaRememberDwdTermWindow === 'function') window.gaRememberDwdTermWindow(data);
            if (data && data.source === 'dwd-icon-eu' && data.available === true) {
                var firstDwdAccess = !window.GA_DWD_WEATHER_URL;
                window.GA_DWD_WEATHER_URL = url;
                if (firstDwdAccess && typeof awWeatherSource === 'function' && awWeatherSource() === 'dwd' &&
                    window.gaChecklistRefreshRouteWeather) window.gaChecklistRefreshRouteWeather(true);
                if (localStorage.getItem('ga_weather_source') === 'dwd' && vpWeatherSource !== 'dwd') {
                    vpWeatherSource = window.vpWeatherSource = 'dwd';
                    updateWeatherSourceBtn();
                    if (routeWaypoints.length >= 2) triggerVerticalProfileUpdate();
                }
            }
            return !!window.GA_DWD_WEATHER_URL;
        }, function() { return false; });
    };
    // A stored DWD choice for the Höhenband shows as METAR until DWD is confirmed; the map only checks while
    // it is visible. Check early and repeat until DWD answers or another source is chosen, so one failed
    // check after a simulator restart does not leave the Höhenband on METAR.
    var dwdRestoreDelays = [1500, 5000, 15000, 30000, 60000];
    function restoreStoredDwd(attempt) {
        setTimeout(function() {
            var wanted = false;
            try { wanted = localStorage.getItem('ga_weather_source') === 'dwd'; } catch (_) {}
            if (!wanted || window.GA_DWD_WEATHER_URL) return;
            window.gaCheckDwdWeather().then(function(available) {
                if (!available) restoreStoredDwd(attempt + 1);
            });
        }, dwdRestoreDelays[Math.min(attempt, dwdRestoreDelays.length - 1)]);
    }
    restoreStoredDwd(0);
    window.fetchRouteAirspaces = function(points) {
        return request('airspaces', {points: points.map(function(p,i) {return {lat:p.lat,lon:p.lon == null ? p.lng : p.lon,distNM:i};})})
            .then(function(value) {activeAirspaces=Array.isArray(value)?value:[];window._activeAirspacesVersion=(window._activeAirspacesVersion||0)+1;window._vpAsCache=null;});
    };
    window.loadGlobalAirports = function() {
        if (globalAirports && Date.now() - airportLoadedAt < 3600000) return Promise.resolve();
        if (!airportPromise) airportPromise = request('resource', {url:'./airports.json'}).then(function(value){globalAirports=value;airportLoadedAt=Date.now();airportPromise=null;})
            .catch(function(error){airportPromise=null;throw error;});
        return airportPromise;
    };
    // Exact ICAO lookup for airports a fetched simulator flight plan names without coordinates.
    window.gaAirportsByIcao = function(idents) {
        return window.loadGlobalAirports().then(function() {
            var result = {};
            idents.forEach(function(ident) {
                var airport = Object.prototype.hasOwnProperty.call(globalAirports || {}, ident) && globalAirports[ident];
                if (airport && Number.isFinite(airport.lat) && Number.isFinite(airport.lon)) result[ident] = {lat:airport.lat, lon:airport.lon};
            });
            return result;
        });
    };
    // Map search (map-search.js): the EFB has no app.js airport catalog and no map.js navaid
    // loader. Airfields come from the same airports.json (ICAO list), navaids from the
    // bundled OpenAIP file, reporting points from the bundled open flightmaps file.
    window.GA_MAP_SEARCH_OFM_URL = '/efb/v1/assets/ofm-reporting-points.json';
    function mapSearchNorm(value) {
        return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/\u00df/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();
    }
    function mapSearchWordStart(text, needle) {
        var hay = mapSearchNorm(text);
        return !!needle && !!hay && (hay.indexOf(needle) === 0 || (' ' + hay).indexOf(' ' + needle) !== -1);
    }
    window.gaMapSearchAirports = function(query, limit) {
        var code = String(query || '').trim().toUpperCase().replace(/\s+/g, '');
        var needle = mapSearchNorm(query);
        if (needle.length < 2) return Promise.resolve([]);
        return window.loadGlobalAirports().then(function() {
            var favorites = window.GAFavoriteAirports;
            var scored = [];
            Object.keys(globalAirports || {}).forEach(function(key) {
                var apt = globalAirports[key];
                if (!apt) return;
                var icao = String(apt.icao || key).toUpperCase();
                var score = 0;
                if (icao === code) score = 100;
                else if (apt.iata && String(apt.iata).toUpperCase() === code) score = 80;
                else if (code.length >= 2 && icao.indexOf(code) === 0) score = 60;
                else if (needle.length >= 3 && mapSearchWordStart(apt.name, needle)) score = 40;
                else if (needle.length >= 3 && mapSearchWordStart(apt.city, needle)) score = 30;
                if (!score) return;
                var favorite = !!(favorites && favorites.has && favorites.has(icao));
                scored.push({score: score + (favorite ? 10 : 0), item: {
                    code: icao, name: apt.name || icao, city: apt.city || '', country: apt.country || '',
                    lat: apt.lat, lon: apt.lon, favorite: favorite
                }});
            });
            scored.sort(function(a, b) { return b.score - a.score || (a.item.code < b.item.code ? -1 : 1); });
            return scored.slice(0, limit || 6).map(function(entry) { return entry.item; });
        });
    };
    var mapSearchNavaids = null, mapSearchNavaidPromise = null;
    window.gaMapSearchLoadNavaids = function() {
        if (mapSearchNavaids) return Promise.resolve(mapSearchNavaids);
        if (!mapSearchNavaidPromise) mapSearchNavaidPromise = fetch('/efb/v1/assets/openaip-navaids.json')
            .then(function(response) { return response.ok ? response.json() : null; })
            .then(function(data) {
                mapSearchNavaidPromise = null;
                mapSearchNavaids = data && Array.isArray(data.navaids) ? data.navaids : [];
                return mapSearchNavaids;
            }, function(error) { mapSearchNavaidPromise = null; throw error; });
        return mapSearchNavaidPromise;
    };
    // Shared buttons require the same explicit, coalesced invalidation as the App.
    window.throttledRenderProfiles = function() { window.vpBgNeedsUpdate = true; vpRequestMapProfileFrameNow(); };
    window.handleSliderChange = function(kind,value) {
        if(kind==='alt') {
            localStorage.setItem('ga_perf_alt',value);
            if (window.gaPersistProfileSetting) window.gaPersistProfileSetting('profileAltitudeFt', Number(value));
            window.scheduleTerrainAvoidOverlayUpdate(true);
        }
        window.activateFastRender(); renderMapProfile();
    };
    window.handleRateChange = function(value) {
        vpClimbRate=value;vpDescentRate=value;localStorage.setItem('ga_perf_rate',value);
        if (window.gaPersistProfileSetting) window.gaPersistProfileSetting('profileRateFpm', Number(value));
        window.activateFastRender();renderMapProfile();
    };
    function editProfileNumber(id, label, min, max, step, apply) {
        var existing = document.getElementById('gaEfbProfileNumber');
        if (existing) existing.remove();
        var panel = document.createElement('div'); panel.id = 'gaEfbProfileNumber';
        label = window.GAI18n ? window.GAI18n.phrase(label) : label;
        panel.setAttribute('role','dialog'); panel.setAttribute('aria-label',label);
        panel.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483000;background:rgba(0,0,0,.78);display:flex;align-items:center;justify-content:center;padding:12px;';
        var card = document.createElement('form'); card.className = 'ga-efb-reset-confirm-card';
        var title = document.createElement('label'); title.textContent = label; title.htmlFor = 'gaEfbProfileNumberInput';
        var input = document.createElement('input'); input.id = title.htmlFor; input.type = 'number';
        input.min = min; input.max = max; input.step = step; input.value = document.getElementById(id).textContent;
        input.style.cssText = 'display:block;width:100%;box-sizing:border-box;font:inherit;padding:8px;margin:12px 0;';
        var accept = document.createElement('button'); accept.type = 'submit'; accept.textContent = (window.GAI18n ? window.GAI18n.phrase('Übernehmen') : 'Übernehmen');
        var cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = (window.GAI18n ? window.GAI18n.phrase('Abbrechen') : 'Abbrechen');
        function close() { panel.remove(); document.getElementById(id).focus(); }
        cancel.onclick = close;
        card.onsubmit = function(event) { event.preventDefault(); var value = Number(input.value); if(input.value.trim() && Number.isFinite(value)) { apply(Math.round(Math.max(min,Math.min(max,value)))); close(); } };
        panel.addEventListener('keydown',function(event) { if(event.key==='Escape') close(); });
        card.appendChild(title); card.appendChild(input); card.appendChild(accept); card.appendChild(cancel);
        panel.appendChild(card); document.body.appendChild(panel); input.focus();
    }
    document.addEventListener('DOMContentLoaded', function() {
    window.promptForAlt = function() {
        var range = typeof window.vpProfileAltRange === 'function' ? window.vpProfileAltRange() : [1500, 45000];
        editProfileNumber('altMapInput','Reiseflughöhe (ft MSL)',range[0],range[1],500,syncAltFromInput);
    };
    window.promptForRate = function() { editProfileNumber('rateMapInput','Steig- und Sinkrate (ft/min)',200,1500,100,syncRateFromInput); };
    });
    window.gaEfbProfile = {
        disconnected:function(){
            window._hdgAutoActivated=false;window.lastLiveGpsPos=null;
            window.liveTrackerConnected=false;window.lastLiveFlightData=null;
            if(window.gaUpdateMapContextOwnAltitude)window.gaUpdateMapContextOwnAltitude(null);
            window.resetMapAutoZoomState();window.terrainAvoidHandleFlightState();
            if(predictionLayer)predictionLayer.clear();
            window.vpPredictionData=[];window.vpTrafficData=[];lastMotion=null;smoothedGS=0;smoothedVS=0;
            window.vpEnsureRouteMode();
        },
        update: function(snapshot, flight, leafletMap) {
            map=leafletMap;
            liveNextLegIndex=Number(snapshot && snapshot.navigation && snapshot.navigation.activeLegIndex) || 0;
            vpMapProfileVisible = !document.body.classList.contains('profile-hidden');
            var context=snapshot && snapshot.context || {};
            if(Number.isFinite(context.tasKts)&&context.tasKts>0)gaProfileDataProvider.tasKts=context.tasKts;
            // Hoehenbereich je Gattung aus der Web-App (v700); bei Wechsel die Reiseflughoehe hineinholen.
            if(Number.isFinite(context.profileAltMinFt)&&Number.isFinite(context.profileAltMaxFt)&&context.profileAltMaxFt>=context.profileAltMinFt) {
                var rangeKey=context.profileAltMinFt+'-'+context.profileAltMaxFt;
                if(rangeKey!==profileAltRangeKey) {
                    profileAltRangeKey=rangeKey;window.gaProfileAltRange=[context.profileAltMinFt,context.profileAltMaxFt];
                    var altNode=document.getElementById('altMapInput'), altNow=altNode&&parseInt(altNode.textContent,10);
                    if(altNow&&typeof vpClampGlobalAlt==='function'&&vpClampGlobalAlt(altNow)!==altNow)syncAltFromInput(vpClampGlobalAlt(altNow));
                }
            }
            var route=snapshot && snapshot.route, points=route && route.waypoints || [];
            var key=[context.departureIcao,context.destinationIcao,points.map(function(p){return p.lat+','+p.lon+','+airportElevation(p,p.icao || p.name);}).join('|')].join(':');
            if(key!==routeKey) {
                routeKey=key;routeWaypoints=points;
                renderRouteLegLabels();
                currentStartICAO=context.departureIcao || points[0] && points[0].name || '';currentDestICAO=context.destinationIcao || points.length && points[points.length-1].name || '';
                currentSName=points[0] && points[0].name || '';currentDName=points.length && points[points.length-1].name || '';
                currentDepElev=airportElevation(points[0],currentStartICAO);currentDestElev=airportElevation(points[points.length-1],currentDestICAO);
                if(window.gaChecklistRefreshRouteWeather)window.gaChecklistRefreshRouteWeather();
                var planned=snapshot && snapshot.profile;
                var alt=document.getElementById('altMapInput');
                var altStart=Number(localStorage.getItem('ga_perf_alt')) || context.profileCruiseFt || planned && planned.cruiseAltitudeFt || 4500;
                if(alt)alt.textContent=typeof vpClampGlobalAlt==='function'?vpClampGlobalAlt(altStart):altStart;
                vpClimbRate=Number(localStorage.getItem('ga_perf_rate')) || context.profileClimbFpm || 500;
                vpDescentRate=Number(localStorage.getItem('ga_perf_rate')) || context.profileDescentFpm || 500;
                document.getElementById('rateMapInput').textContent=vpClimbRate;
                if(points.length>=2)triggerVerticalProfileUpdate();
                else {
                    if(window.vpFetchController)window.vpFetchController.abort();
                    clearTimeout(vpProfileFastTimeout);clearTimeout(vpProfileSlowTimeout);
                    vpElevationData=null;window.vpElevationData=null;window._lastVpRouteKey=null;
                    vpHighResData=null;vpAltWaypoints=[];vpSegmentAlts=[];
                    clearTimeout(vpHighResFetchTimeout);
                    vpProfileLockIdx=-1;vpProfileLockSig='';vpLiveGpsFraction=-1;
                    if(vpMode!=='HDG') ['mapProfileCanvas','mapProfileCanvasBg'].forEach(function(id){
                        var canvas=document.getElementById(id);if(canvas)canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
                    });
                }
            }
            if(flight) {
                var at=Number(flight.capturedAt) || Date.now();
                var gps={lat:flight.lat,lon:flight.lon,alt:flight.altFt,hdg:flight.headingDeg,t:at,gs:flight.gsKts};
                window.lastLiveGpsPos=gps;
                if(window.gaUpdateMapContextOwnAltitude)window.gaUpdateMapContextOwnAltitude(gps.alt);
                window.liveTrackerConnected=true;
                // Same one-second altitude-derived V/S and EMA as sync.js.
                if(!lastMotion || at-lastMotion.t>15000 || calcNav(gps.lat,gps.lon,lastMotion.lat,lastMotion.lon).dist>10) {lastMotion=gps;smoothedGS=Number(flight.gsKts)||0;smoothedVS=0;}
                else if(at-lastMotion.t>1000) {
                    var vs=(gps.alt-lastMotion.alt)*60000/(at-lastMotion.t),gs=Number(flight.gsKts)||0;
                    smoothedGS=smoothedGS===0?gs:smoothedGS*.7+gs*.3;
                    smoothedVS=smoothedVS===0?vs:smoothedVS*.7+vs*.3;lastMotion=gps;
                }
                var choice = window.gaProfileModePreference || 'AUTO';
                // Ohne Route (Freiflug) zeigt der Routenmodus nichts: dann immer HDG, auch gegen die gespeicherte Wahl.
                var noRoute=!(routeWaypoints&&routeWaypoints.length>=2);
                if(choice==='ROUTE'&&!noRoute) { window._hdgAutoActivated=true; window.vpEnsureRouteMode(); }
                else if(smoothedGS>20&&vpMode==='ROUTE'&&(noRoute||choice==='HDG'||!window._hdgAutoActivated)) {window._hdgAutoActivated=true;vpToggleMode();}
                vpUpdateLiveProfilePosition(flight.lat,flight.lon,flight.altFt,flight.headingDeg,true);
                if(smoothedGS<=30) {
                    if(predictionLayer)predictionLayer.clear();
                    window.vpPredictionData=[];
                } else if(Date.now()-predictionAt>1000) {
                    predictionAt=Date.now();
                    var predictions=window.GAMapPrediction.points(gps,smoothedGS,smoothedVS);
                    window.vpPredictionData=predictions;
                    if(!predictionLayer)predictionLayer=window.GAMapPrediction.createLayer(L,map,{pane:'gaPreviewPane',renderer:window.GAMapLivePresentation.createEfbSvgRenderer(L,{pane:'gaPreviewPane'})});
                    predictionLayer.render(gps,predictions);
                    // Map predictions need airspaces even with the profile hidden.
                    if(!vpMapProfileVisible && (vpMode==='HDG'||!window._lastVpRouteKey)) refreshAirspaces([gps].concat(predictions),vpMode,
                        gps.lat.toFixed(1)+'_'+gps.lon.toFixed(1));
                    if(!predictionPending) {
                        predictionPending=true;
                        request('terrain',{points:predictions}).then(function(terrain){
                            if(window.vpPredictionData!==predictions)return;
                            var results=predictions.map(function(p,i){
                                var elevation=terrain[i] && terrain[i].elevFt;
                                return {terrainFt:elevation,threat:window.GANavigationWarnings.terrainThreat(elevation,p.alt)};
                            });
                            window.GAMapPrediction.applyTerrain(predictions,results,_getAirspaceColorForPredPoint);
                            predictionLayer.colorize(predictions,_getAirspaceColorForPredPoint);
                            vpRequestMapProfileFrameNow();
                        }).catch(function(error){console.warn('[EFB Profile prediction]',error.message);})
                          .then(function(){predictionPending=false;});
                    }
                }
                // Identical spatial/time gates to standalone's GPS cache refresh.
                if(smoothedGS>30 && vpMapProfileVisible && (vpMode==='HDG'||!window._lastVpRouteKey)) {
                    var obsKey=gps.lat.toFixed(1)+'_'+gps.lon.toFixed(1),now=Date.now();
                    if(window._lastGpsObsKey!==obsKey||!window._lastGpsObsTime||now-window._lastGpsObsTime>120000) {
                        window._lastGpsObsKey=obsKey;window._lastGpsObsTime=now;
                        fetchGpsObstacles(gps.lat,gps.lon).catch(function(error){console.warn('[EFB Profile obstacles]',error.message);});
                    }
                    var cityKey=gps.lat.toFixed(2)+'_'+gps.lon.toFixed(2);
                    if(window._lastGpsCityKey!==cityKey) {
                        window._lastGpsCityKey=cityKey;
                        updateGpsCities(gps.lat,gps.lon).catch(function(error){console.warn('[EFB Profile cities]',error.message);});
                    }
                } else {window._lastGpsObsKey=null;window._lastGpsCityKey=null;}

            }
            window.terrainAvoidHandleFlightState();
            window.scheduleTerrainAvoidOverlayUpdate();
            if(vpMapProfileVisible) vpRequestMapProfileFrameNow();else vpPauseMapProfile('profile-hidden');
        }
    };
    document.addEventListener('DOMContentLoaded', function(){
        var rate=Number(localStorage.getItem('ga_perf_rate'))||500;
        vpClimbRate=rate;vpDescentRate=rate;document.getElementById('rateMapInput').textContent=rate;
    });
})();

var mapClickLoadSeq = 0;
var cachedNavData = [], openAipRegionState = {payload: {}}, storedAirportOverlayState = {};
function getAirportDatabaseForMapClicks() { return globalAirports; }
function getOpenAipNavaidCacheBounds() { return map && map.getBounds(); }
function getStaticOpenAipNavaidEntries() { return []; }
function getStaticOpenAipReportingPointEntries() { return []; }
function airportElevation(point, icao) {
    var value = point && point.elevationFt;
    if(value == null) value = globalAirports && globalAirports[icao] && globalAirports[icao].elevation;
    return value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
}
window.gaMapSingleClickHost = {
    load: function(tap) {
        var bounds = {south:tap.lat-.1,north:tap.lat+.1,west:tap.lng-.1,east:tap.lng+.1};
        var seq=++mapClickLoadSeq;
        return Promise.all([loadGlobalAirports(),
            gaGetAviationSnapshotForBounds(bounds).then(function(value){if(seq===mapClickLoadSeq)openAipRegionState.payload=value;}),
            gaFetchNavpoints(bounds).then(function(value){if(seq===mapClickLoadSeq)cachedNavData=value;})
        ].map(function(task){return task.catch(function(){return null;});}));
    }
};
