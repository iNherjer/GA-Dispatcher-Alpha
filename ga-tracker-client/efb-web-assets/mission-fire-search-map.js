// Generated from mission-fire-search-map.js by sync-efb-web-assets.js. Do not edit.
function _createForOfIteratorHelper(r, e) { var t = "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"]; if (!t) { if (Array.isArray(r) || (t = _unsupportedIterableToArray(r)) || e && r && "number" == typeof r.length) { t && (r = t); var _n = 0, F = function F() {}; return { s: F, n: function n() { return _n >= r.length ? { done: !0 } : { done: !1, value: r[_n++] }; }, e: function e(r) { throw r; }, f: F }; } throw new TypeError("Invalid attempt to iterate non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); } var o, a = !0, u = !1; return { s: function s() { t = t.call(r); }, n: function n() { var r = t.next(); return a = r.done, r; }, e: function e(r) { u = !0, o = r; }, f: function f() { try { a || null == t.return || t.return(); } finally { if (u) throw o; } } }; }
function _unsupportedIterableToArray(r, a) { if (r) { if ("string" == typeof r) return _arrayLikeToArray(r, a); var t = {}.toString.call(r).slice(8, -1); return "Object" === t && r.constructor && (t = r.constructor.name), "Map" === t || "Set" === t ? Array.from(r) : "Arguments" === t || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(t) ? _arrayLikeToArray(r, a) : void 0; } }
function _arrayLikeToArray(r, a) { (null == a || a > r.length) && (a = r.length); for (var e = 0, n = Array(a); e < a; e++) n[e] = r[e]; return n; }
function ownKeys(e, r) { var t = Object.keys(e); if (Object.getOwnPropertySymbols) { var o = Object.getOwnPropertySymbols(e); r && (o = o.filter(function (r) { return Object.getOwnPropertyDescriptor(e, r).enumerable; })), t.push.apply(t, o); } return t; }
function _objectSpread(e) { for (var r = 1; r < arguments.length; r++) { var t = null != arguments[r] ? arguments[r] : {}; r % 2 ? ownKeys(Object(t), !0).forEach(function (r) { _defineProperty(e, r, t[r]); }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys(Object(t)).forEach(function (r) { Object.defineProperty(e, r, Object.getOwnPropertyDescriptor(t, r)); }); } return e; }
function _defineProperty(e, r, t) { return (r = _toPropertyKey(r)) in e ? Object.defineProperty(e, r, { value: t, enumerable: !0, configurable: !0, writable: !0 }) : e[r] = t, e; }
function _toPropertyKey(t) { var i = _toPrimitive(t, "string"); return "symbol" == typeof i ? i : i + ""; }
function _toPrimitive(t, r) { if ("object" != typeof t || !t) return t; var e = t[Symbol.toPrimitive]; if (void 0 !== e) { var i = e.call(t, r || "default"); if ("object" != typeof i) return i; throw new TypeError("@@toPrimitive must return a primitive value."); } return ("string" === r ? String : Number)(t); }
// Shared display only: draws the search area and explicitly revealed findings.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;else root.MissionFireSearchMap = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var layers = new WeakMap();
  var say = text => {
    var i18n = typeof globalThis !== 'undefined' ? globalThis.GAI18n : typeof window !== 'undefined' ? window.GAI18n : null;
    return i18n && i18n.phrase ? i18n.phrase(text) : text;
  };
  function area(target, radiusNm) {
    if (!target || !Number.isFinite(target.lat) || !Number.isFinite(target.lon) || Math.abs(target.lat) > 90 || Math.abs(target.lon) > 180 || !Number.isFinite(radiusNm) || radiusNm <= 0 || radiusNm > 50) return null;
    return {
      center: {
        lat: target.lat,
        lon: target.lon
      },
      radiusM: radiusNm * 1852
    };
  }
  function fromScenario(fs, phase) {
    var _fs$search;
    if ((fs === null || fs === void 0 ? void 0 : fs.schema) === 'sar-search.v2') return ['closing', 'closed'].includes(phase) ? null : _objectSpread(_objectSpread({}, area(fs.center, fs.radiusNm)), {}, {
      findings: []
    });
    var spec = !['closing', 'closed'].includes(phase) && fs !== null && fs !== void 0 && fs.enabled && fs.type === 'fire_watch' ? area(fs.target, Number(fs.targetAreaNm || 1.5)) : null;
    return spec ? _objectSpread(_objectSpread({}, spec), {}, {
      findings: ((_fs$search = fs.search) === null || _fs$search === void 0 ? void 0 : _fs$search.findings) || []
    }) : null;
  }
  function fromControl(c) {
    var _c$flags, _c$poiTask, _c$poiTask2;
    return (c === null || c === void 0 ? void 0 : c.recipe) === 'poi' && c.phase !== 'closed' && ((_c$flags = c.flags) === null || _c$flags === void 0 ? void 0 : _c$flags.closed) !== true ? ((_c$poiTask = c.poiTask) === null || _c$poiTask === void 0 || (_c$poiTask = _c$poiTask.sarSearch) === null || _c$poiTask === void 0 ? void 0 : _c$poiTask.searchArea) || ((_c$poiTask2 = c.poiTask) === null || _c$poiTask2 === void 0 || (_c$poiTask2 = _c$poiTask2.fireWatch) === null || _c$poiTask2 === void 0 ? void 0 : _c$poiTask2.searchArea) || null : null;
  }
  // Stable, smooth hand-drawn variation; no jitter on polling or session restore.
  function waxPath(spec) {
    var offset = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : 0;
    var closed = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : false;
    var phase = (spec.center.lat * 17 + spec.center.lon * 23) % 6.283185307;
    var points = [],
      count = closed ? 144 : 156;
    for (var i = 0; i <= count; i++) {
      var angle = 0.55 + (closed ? Math.PI * 2 : Math.PI * 2 + 0.52) * i / count - (closed ? 0 : 0.13);
      var wobble = 0.012 * Math.sin(3 * angle + phase) + 0.007 * Math.sin(7 * angle - phase) + 0.003 * Math.sin(13 * angle + phase);
      var end = closed ? 0 : 0.014 * Math.pow(Math.abs(i / count - 0.5) * 2, 8);
      var distance = spec.radiusM * (1 + wobble + offset + end) / 6371008.8;
      var lat = spec.center.lat * Math.PI / 180,
        lon = spec.center.lon * Math.PI / 180;
      var nextLat = Math.asin(Math.sin(lat) * Math.cos(distance) + Math.cos(lat) * Math.sin(distance) * Math.cos(angle));
      var nextLon = lon + Math.atan2(Math.sin(angle) * Math.sin(distance) * Math.cos(lat), Math.cos(distance) - Math.sin(lat) * Math.sin(nextLat));
      points.push([nextLat * 180 / Math.PI, (nextLon * 180 / Math.PI + 540) % 360 - 180]);
    }
    return points;
  }
  // Freie SAR-Suche: Mitte = innerer Kreis (ein Drittel), außen acht Sektoren. Gleiche Aufteilung wie im Suchkern.
  var OUTER = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'],
    NAMES = {
      center: 'Mitte',
      n: 'Norden',
      ne: 'Nordosten',
      e: 'Osten',
      se: 'Südosten',
      s: 'Süden',
      sw: 'Südwesten',
      w: 'Westen',
      nw: 'Nordwesten'
    };
  var LEVELS = {
    none: 'noch nicht abgesucht',
    partial: 'teilweise abgesucht',
    thorough: 'gründlich abgesucht'
  };
  function offsetPoint(center, distanceM, bearingDeg) {
    var angle = bearingDeg * Math.PI / 180;
    return [center.lat + distanceM * Math.cos(angle) / 111195, center.lon + distanceM * Math.sin(angle) / (111195 * Math.cos(center.lat * Math.PI / 180))];
  }
  function arc(center, radiusM, from, to, steps) {
    return Array.from({
      length: steps + 1
    }, (_, i) => offsetPoint(center, radiusM, from + (to - from) * i / steps));
  }
  function sectorPath(spec, id) {
    var inner = spec.radiusM / 3;
    if (id === 'center') return arc(spec.center, inner, 0, 360, 36);
    var middle = OUTER.indexOf(id) * 45;
    return arc(spec.center, spec.radiusM, middle - 22.5, middle + 22.5, 12).concat(arc(spec.center, inner, middle + 22.5, middle - 22.5, 8));
  }
  function drawSectors(L, layer, spec, sectors) {
    var _iterator = _createForOfIteratorHelper(sectors),
      _step;
    try {
      for (_iterator.s(); !(_step = _iterator.n()).done;) {
        var sector = _step.value;
        var seen = sector.level !== 'none';
        L.polygon(sectorPath(spec, sector.id), {
          stroke: true,
          color: sector.suggested ? '#ffb300' : '#b84a40',
          weight: sector.suggested ? 2.4 : 0.8,
          opacity: sector.suggested ? 0.85 : 0.35,
          dashArray: sector.suggested ? '6,6' : '3,7',
          fill: true,
          fillColor: '#2e9d5b',
          fillOpacity: sector.level === 'thorough' ? 0.26 : seen ? 0.12 : 0,
          interactive: false
        }).bindTooltip(say(NAMES[sector.id]) + ' · ' + say(LEVELS[sector.level]), {
          permanent: false
        }).addTo(layer);
      }
    } catch (err) {
      _iterator.e(err);
    } finally {
      _iterator.f();
    }
  }
  function drawSuspect(L, layer, finding) {
    var point = [finding.lat, finding.lon],
      open = finding.kind === 'sar_suspect',
      label = !open ? 'Geprüfte Stelle' : finding.exact ? 'Dein Verdachtspunkt' : 'Verdacht ungefähr hier';
    if (open) L.circleMarker(point, {
      radius: finding.exact ? 13 : 18,
      color: '#ffb300',
      weight: 2.5,
      opacity: 0.9,
      dashArray: finding.exact ? null : '5,6',
      fillColor: '#ffb300',
      fillOpacity: 0.1,
      interactive: false
    }).addTo(layer);
    L.circleMarker(point, {
      radius: open ? 4 : 5,
      color: open ? '#ffb300' : '#7a7a7a',
      weight: 2,
      fillColor: '#fff',
      fillOpacity: open ? 1 : 0.6,
      interactive: false
    }).bindTooltip(say(label), {
      permanent: false
    }).addTo(layer);
  }
  function render(map, L, spec) {
    if (!map || !L) return;
    var valid = spec && area(spec.center, spec.radiusM / 1852),
      findings = ((spec === null || spec === void 0 ? void 0 : spec.findings) || []).filter(p => area(p, 1) && ['smoke', 'heat_suspicion', 'sar_contact'].includes(p.kind)).map(p => ({
        id: p.id,
        lat: p.lat,
        lon: p.lon,
        kind: p.kind
      })),
      marks = ((spec === null || spec === void 0 ? void 0 : spec.findings) || []).filter(p => area(p, 1) && ['sar_suspect', 'sar_site'].includes(p.kind)).map(p => ({
        id: p.id,
        lat: p.lat,
        lon: p.lon,
        kind: p.kind,
        exact: p.exact === true
      })),
      sectors = ((spec === null || spec === void 0 ? void 0 : spec.sectors) || []).filter(s => NAMES[s.id] && LEVELS[s.level]).map(s => ({
        id: s.id,
        level: s.level,
        suggested: s.suggested === true
      })),
      signature = JSON.stringify({
        valid,
        findings,
        marks,
        sectors
      }),
      previous = layers.get(map);
    if ((previous === null || previous === void 0 ? void 0 : previous.signature) === signature) return;
    if (previous) map.removeLayer(previous.layer);
    layers.delete(map);
    if (!valid) return;
    var layer = L.layerGroup(),
      point = [valid.center.lat, valid.center.lon],
      label = 'Verdachts-Suchgebiet · ' + (valid.radiusM / 1852).toFixed(1).replace('.', ',') + ' NM Radius';
    L.polygon(waxPath(valid, 0, true), {
      stroke: false,
      fillColor: '#e53935',
      fillOpacity: 0.045,
      interactive: false
    }).addTo(layer);
    drawSectors(L, layer, valid, sectors);
    var options = {
      interactive: false,
      lineCap: 'round',
      lineJoin: 'round',
      smoothFactor: 0.3
    };
    L.polyline(waxPath(valid), _objectSpread(_objectSpread({}, options), {}, {
      color: '#d83430',
      weight: 8,
      opacity: 0.17
    })).addTo(layer);
    L.polyline(waxPath(valid, 0.002), _objectSpread(_objectSpread({}, options), {}, {
      color: '#e53935',
      weight: 3.8,
      opacity: 0.85
    })).bindTooltip(label, {
      permanent: false
    }).addTo(layer);
    L.polyline(waxPath(valid, -0.002), _objectSpread(_objectSpread({}, options), {}, {
      color: '#b82023',
      weight: 1.2,
      opacity: 0.42,
      dashArray: '7,3,2,6'
    })).addTo(layer);
    L.polyline(waxPath(valid, 0.002), _objectSpread(_objectSpread({}, options), {}, {
      color: '#ffd4bc',
      weight: 0.9,
      opacity: 0.55,
      dashArray: '1,9,2,13'
    })).addTo(layer);
    L.circleMarker(point, {
      radius: 4,
      color: '#e53935',
      weight: 2,
      fillColor: '#fff',
      fillOpacity: 1,
      interactive: false
    }).bindTooltip('Bezugspunkt des Suchgebiets', {
      permanent: false
    }).addTo(layer);
    var _iterator2 = _createForOfIteratorHelper(marks),
      _step2;
    try {
      for (_iterator2.s(); !(_step2 = _iterator2.n()).done;) {
        var mark = _step2.value;
        drawSuspect(L, layer, mark);
      }
    } catch (err) {
      _iterator2.e(err);
    } finally {
      _iterator2.f();
    }
    var _iterator3 = _createForOfIteratorHelper(findings),
      _step3;
    try {
      var _loop = function _loop() {
        var finding = _step3.value;
        var latScale = 111195,
          lonScale = 111195 * Math.cos(finding.lat * Math.PI / 180),
          size = Math.max(35, Math.min(90, valid.radiusM * 0.025));
        var _loop2 = function _loop2() {
          var direction = _arr[_i];
          var path = Array.from({
            length: 13
          }, (_, i) => {
            var t = (i / 12 - 0.5) * 2;
            return [finding.lat + (t * size + Math.sin(i * 0.7) * size * 0.025) / latScale, finding.lon + (direction * t * size + Math.sin(i * 0.9) * size * 0.02) / lonScale];
          });
          L.polyline(path, _objectSpread(_objectSpread({}, options), {}, {
            color: '#d83430',
            weight: 8,
            opacity: 0.17
          })).addTo(layer);
          L.polyline(path, _objectSpread(_objectSpread({}, options), {}, {
            color: '#e53935',
            weight: 3.8,
            opacity: 0.9
          })).bindTooltip(finding.kind === 'sar_contact' ? 'SAR-Sichtkontakt gemeldet' : finding.kind === 'smoke' ? 'Rauchquelle erkannt' : 'Wärmeverdacht · Brand nicht bestätigt', {
            permanent: false
          }).addTo(layer);
          L.polyline(path, _objectSpread(_objectSpread({}, options), {}, {
            color: '#ffd4bc',
            weight: 0.9,
            opacity: 0.55,
            dashArray: '1,9,2,13'
          })).addTo(layer);
        };
        for (var _i = 0, _arr = [-1, 1]; _i < _arr.length; _i++) {
          _loop2();
        }
      };
      for (_iterator3.s(); !(_step3 = _iterator3.n()).done;) {
        _loop();
      }
    } catch (err) {
      _iterator3.e(err);
    } finally {
      _iterator3.f();
    }
    layer.addTo(map);
    layers.set(map, {
      signature,
      layer
    });
  }
  return {
    sectorPath,
    area,
    fromScenario,
    fromControl,
    waxPath,
    render
  };
});
