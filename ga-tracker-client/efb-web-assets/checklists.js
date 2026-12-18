// Generated from checklists.js by sync-efb-web-assets.js. Do not edit.
function _regeneratorValues(e) { if (null != e) { var t = e["function" == typeof Symbol && Symbol.iterator || "@@iterator"], r = 0; if (t) return t.call(e); if ("function" == typeof e.next) return e; if (!isNaN(e.length)) return { next: function next() { return e && r >= e.length && (e = void 0), { value: e && e[r++], done: !e }; } }; } throw new TypeError(typeof e + " is not iterable"); }
function _regenerator() { /*! regenerator-runtime -- Copyright (c) 2014-present, Facebook, Inc. -- license (MIT): https://github.com/babel/babel/blob/main/packages/babel-helpers/LICENSE */ var e, t, r = "function" == typeof Symbol ? Symbol : {}, n = r.iterator || "@@iterator", o = r.toStringTag || "@@toStringTag"; function i(r, n, o, i) { var c = n && n.prototype instanceof Generator ? n : Generator, u = Object.create(c.prototype); return _regeneratorDefine2(u, "_invoke", function (r, n, o) { var i, c, u, f = 0, p = o || [], y = !1, G = { p: 0, n: 0, v: e, a: d, f: d.bind(e, 4), d: function d(t, r) { return i = t, c = 0, u = e, G.n = r, a; } }; function d(r, n) { for (c = r, u = n, t = 0; !y && f && !o && t < p.length; t++) { var o, i = p[t], d = G.p, l = i[2]; r > 3 ? (o = l === n) && (u = i[(c = i[4]) ? 5 : (c = 3, 3)], i[4] = i[5] = e) : i[0] <= d && ((o = r < 2 && d < i[1]) ? (c = 0, G.v = n, G.n = i[1]) : d < l && (o = r < 3 || i[0] > n || n > l) && (i[4] = r, i[5] = n, G.n = l, c = 0)); } if (o || r > 1) return a; throw y = !0, n; } return function (o, p, l) { if (f > 1) throw TypeError("Generator is already running"); for (y && 1 === p && d(p, l), c = p, u = l; (t = c < 2 ? e : u) || !y;) { i || (c ? c < 3 ? (c > 1 && (G.n = -1), d(c, u)) : G.n = u : G.v = u); try { if (f = 2, i) { if (c || (o = "next"), t = i[o]) { if (!(t = t.call(i, u))) throw TypeError("iterator result is not an object"); if (!t.done) return t; u = t.value, c < 2 && (c = 0); } else 1 === c && (t = i.return) && t.call(i), c < 2 && (u = TypeError("The iterator does not provide a '" + o + "' method"), c = 1); i = e; } else if ((t = (y = G.n < 0) ? u : r.call(n, G)) !== a) break; } catch (t) { i = e, c = 1, u = t; } finally { f = 1; } } return { value: t, done: y }; }; }(r, o, i), !0), u; } var a = {}; function Generator() {} function GeneratorFunction() {} function GeneratorFunctionPrototype() {} t = Object.getPrototypeOf; var c = [][n] ? t(t([][n]())) : (_regeneratorDefine2(t = {}, n, function () { return this; }), t), u = GeneratorFunctionPrototype.prototype = Generator.prototype = Object.create(c); function f(e) { return Object.setPrototypeOf ? Object.setPrototypeOf(e, GeneratorFunctionPrototype) : (e.__proto__ = GeneratorFunctionPrototype, _regeneratorDefine2(e, o, "GeneratorFunction")), e.prototype = Object.create(u), e; } return GeneratorFunction.prototype = GeneratorFunctionPrototype, _regeneratorDefine2(u, "constructor", GeneratorFunctionPrototype), _regeneratorDefine2(GeneratorFunctionPrototype, "constructor", GeneratorFunction), GeneratorFunction.displayName = "GeneratorFunction", _regeneratorDefine2(GeneratorFunctionPrototype, o, "GeneratorFunction"), _regeneratorDefine2(u), _regeneratorDefine2(u, o, "Generator"), _regeneratorDefine2(u, n, function () { return this; }), _regeneratorDefine2(u, "toString", function () { return "[object Generator]"; }), (_regenerator = function _regenerator() { return { w: i, m: f }; })(); }
function _regeneratorDefine2(e, r, n, t) { var i = Object.defineProperty; try { i({}, "", {}); } catch (e) { i = 0; } _regeneratorDefine2 = function _regeneratorDefine(e, r, n, t) { function o(r, n) { _regeneratorDefine2(e, r, function (e) { return this._invoke(r, n, e); }); } r ? i ? i(e, r, { value: n, enumerable: !t, configurable: !t, writable: !t }) : e[r] = n : (o("next", 0), o("throw", 1), o("return", 2)); }, _regeneratorDefine2(e, r, n, t); }
function asyncGeneratorStep(n, t, e, r, o, a, c) { try { var i = n[a](c), u = i.value; } catch (n) { return void e(n); } i.done ? t(u) : Promise.resolve(u).then(r, o); }
function _asyncToGenerator(n) { return function () { var t = this, e = arguments; return new Promise(function (r, o) { var a = n.apply(t, e); function _next(n) { asyncGeneratorStep(a, r, o, _next, _throw, "next", n); } function _throw(n) { asyncGeneratorStep(a, r, o, _next, _throw, "throw", n); } _next(void 0); }); }; }
function _slicedToArray(r, e) { return _arrayWithHoles(r) || _iterableToArrayLimit(r, e) || _unsupportedIterableToArray(r, e) || _nonIterableRest(); }
function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }
function _iterableToArrayLimit(r, l) { var t = null == r ? null : "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"]; if (null != t) { var e, n, i, u, a = [], f = !0, o = !1; try { if (i = (t = t.call(r)).next, 0 === l) { if (Object(t) !== t) return; f = !1; } else for (; !(f = (e = i.call(t)).done) && (a.push(e.value), a.length !== l); f = !0); } catch (r) { o = !0, n = r; } finally { try { if (!f && null != t.return && (u = t.return(), Object(u) !== u)) return; } finally { if (o) throw n; } } return a; } }
function _arrayWithHoles(r) { if (Array.isArray(r)) return r; }
function _toConsumableArray(r) { return _arrayWithoutHoles(r) || _iterableToArray(r) || _unsupportedIterableToArray(r) || _nonIterableSpread(); }
function _nonIterableSpread() { throw new TypeError("Invalid attempt to spread non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }
function _iterableToArray(r) { if ("undefined" != typeof Symbol && null != r[Symbol.iterator] || null != r["@@iterator"]) return Array.from(r); }
function _arrayWithoutHoles(r) { if (Array.isArray(r)) return _arrayLikeToArray(r); }
function _createForOfIteratorHelper(r, e) { var t = "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"]; if (!t) { if (Array.isArray(r) || (t = _unsupportedIterableToArray(r)) || e && r && "number" == typeof r.length) { t && (r = t); var _n = 0, F = function F() {}; return { s: F, n: function n() { return _n >= r.length ? { done: !0 } : { done: !1, value: r[_n++] }; }, e: function e(r) { throw r; }, f: F }; } throw new TypeError("Invalid attempt to iterate non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); } var o, a = !0, u = !1; return { s: function s() { t = t.call(r); }, n: function n() { var r = t.next(); return a = r.done, r; }, e: function e(r) { u = !0, o = r; }, f: function f() { try { a || null == t.return || t.return(); } finally { if (u) throw o; } } }; }
function _unsupportedIterableToArray(r, a) { if (r) { if ("string" == typeof r) return _arrayLikeToArray(r, a); var t = {}.toString.call(r).slice(8, -1); return "Object" === t && r.constructor && (t = r.constructor.name), "Map" === t || "Set" === t ? Array.from(r) : "Arguments" === t || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(t) ? _arrayLikeToArray(r, a) : void 0; } }
function _arrayLikeToArray(r, a) { (null == a || a > r.length) && (a = r.length); for (var e = 0, n = Array(a); e < a; e++) n[e] = r[e]; return n; }
function ownKeys(e, r) { var t = Object.keys(e); if (Object.getOwnPropertySymbols) { var o = Object.getOwnPropertySymbols(e); r && (o = o.filter(function (r) { return Object.getOwnPropertyDescriptor(e, r).enumerable; })), t.push.apply(t, o); } return t; }
function _objectSpread(e) { for (var r = 1; r < arguments.length; r++) { var t = null != arguments[r] ? arguments[r] : {}; r % 2 ? ownKeys(Object(t), !0).forEach(function (r) { _defineProperty(e, r, t[r]); }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys(Object(t)).forEach(function (r) { Object.defineProperty(e, r, Object.getOwnPropertyDescriptor(t, r)); }); } return e; }
function _defineProperty(e, r, t) { return (r = _toPropertyKey(r)) in e ? Object.defineProperty(e, r, { value: t, enumerable: !0, configurable: !0, writable: !0 }) : e[r] = t, e; }
function _toPropertyKey(t) { var i = _toPrimitive(t, "string"); return "symbol" == typeof i ? i : i + ""; }
function _toPrimitive(t, r) { if ("object" != typeof t || !t) return t; var e = t[Symbol.toPrimitive]; if (void 0 !== e) { var i = e.call(t, r || "default"); if ("object" != typeof i) return i; throw new TypeError("@@toPrimitive must return a primitive value."); } return ("string" === r ? String : Number)(t); }
(function () {
  'use strict';

  var CUSTOM_STORAGE_KEY = 'ga_checklists_custom_v1';
  var PROGRESS_STORAGE_KEY = 'ga_checklist_progress_v1';
  var UI_STORAGE_KEY = 'ga_checklist_ui_v1';
  var VISIBLE_STORAGE_KEY = 'ga_checklist_visible_v1';
  var ORDER_STORAGE_KEY = 'ga_checklist_order_v1';
  var COMMUNITY_SUBS_KEY = 'ga_checklist_community_subs_v1';
  var COMMUNITY_META_KEY = 'ga_checklist_community_meta_v1';
  var COMMUNITY_CACHE_KEY = 'ga_checklist_community_cache_v1';
  var COMMUNITY_POLL_LOCK_KEY = 'ga_checklist_community_poll_lock_v1';
  var SHARE_PREFIX = 'GA-CHECKLIST-v1:';
  var MAX_CHAPTERS = 20;
  var MAX_ITEMS = 300;
  var MAX_TEXT_LENGTH = 220;
  var ROUTE_TOOLS_PROXY = 'https://ga-proxy.einherjer.workers.dev';
  var TOOL_CACHE_TTL_MS = 4 * 60 * 1000;
  var WEATHER_METAR_RADIUS_NM = 70;
  var NEAREST_CACHE_TTL_MS = 2 * 60 * 1000;
  var NEAREST_RADIUS_NM = 50;
  var NEAREST_MOVE_REFRESH_NM = 3;
  var PLACE_MAP_MODE_KEY = 'ga_route_tool_place_map_mode';
  var DRAWER_FAVORITES_KEY = 'ga_map_drawer_favorites_v1';
  var DRAWER_FAVORITES_MAX = 4;
  var COMMUNITY_POLL_INTERVAL_MS = 30 * 60 * 1000;
  var COMMUNITY_POLL_TIMER_MS = 60 * 1000;
  var COMMUNITY_POLL_LOCK_TTL_MS = 2 * 60 * 1000;
  var COMMUNITY_TAB_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  var TRACKER_CHECKLIST_CAPABILITY = 'checklist.library.v1';
  var BUILTIN_CHECKLISTS = [{
    id: 'builtin-vfr-briefing',
    title: 'VFR Briefing',
    source: 'builtin',
    editable: false,
    createdAt: 0,
    updatedAt: 0,
    chapters: [{
      id: 'route',
      title: 'Route',
      items: [{
        id: 'route-start-dest',
        text: 'Start, Ziel und Ausweichplatz geprüft'
      }, {
        id: 'route-track',
        text: 'Kurs, Strecke und ETE plausibel'
      }, {
        id: 'route-altitude',
        text: 'Reiseflughöhe, Mindesthöhen und Terrain geprüft'
      }, {
        id: 'route-airspace',
        text: 'Lufträume, RMZ/TMZ/CTR und ED-R entlang der Route geprüft'
      }, {
        id: 'route-frequencies',
        text: 'Frequenzen und Meldepunkte notiert'
      }]
    }, {
      id: 'weather',
      title: 'Wetter',
      items: [{
        id: 'weather-metar',
        text: 'METAR/TAF für Start, Ziel und Alternates geprüft'
      }, {
        id: 'weather-wind',
        text: 'Wind, Sicht, Wolkenuntergrenzen und Niederschlag bewertet'
      }, {
        id: 'weather-gafor',
        text: 'VFR-Index/GAFOR und Trend entlang der Route geprüft'
      }, {
        id: 'weather-daylight',
        text: 'Tageslicht, Sonnenstand und Reserven berücksichtigt'
      }]
    }, {
      id: 'aircraft',
      title: 'Aircraft',
      items: [{
        id: 'aircraft-fuel',
        text: 'Fuel, Reserve und Verbrauch gerechnet'
      }, {
        id: 'aircraft-wb',
        text: 'Beladung, Schwerpunkt und Performance geprüft'
      }, {
        id: 'aircraft-docs',
        text: 'Dokumente, Karten und Flugplan/Briefing bereit'
      }, {
        id: 'aircraft-emergency',
        text: 'Notverfahren und kritische Frequenzen im Kopf'
      }]
    }]
  }, {
    id: 'builtin-sep-normal-sim',
    title: 'SEP Normal Procedures (Sim)',
    source: 'builtin',
    editable: false,
    createdAt: 0,
    updatedAt: 0,
    chapters: [{
      id: 'before-start',
      title: 'Before Start',
      items: [{
        id: 'before-parking',
        text: 'Parking brake set'
      }, {
        id: 'before-fuel',
        text: 'Fuel selector and quantity checked'
      }, {
        id: 'before-mixture',
        text: 'Mixture rich or as required'
      }, {
        id: 'before-avionics',
        text: 'Avionics off, circuit breakers checked'
      }, {
        id: 'before-brief',
        text: 'Departure brief complete'
      }]
    }, {
      id: 'runup',
      title: 'Run-up',
      items: [{
        id: 'runup-brakes',
        text: 'Brakes hold'
      }, {
        id: 'runup-engine',
        text: 'Engine instruments in green'
      }, {
        id: 'runup-mags',
        text: 'Magnetos checked'
      }, {
        id: 'runup-controls',
        text: 'Flight controls free and correct'
      }, {
        id: 'runup-trim',
        text: 'Trim and flaps set for takeoff'
      }]
    }, {
      id: 'takeoff',
      title: 'Takeoff',
      items: [{
        id: 'takeoff-lights',
        text: 'Lights and transponder set'
      }, {
        id: 'takeoff-runway',
        text: 'Runway, heading and wind confirmed'
      }, {
        id: 'takeoff-power',
        text: 'Full power and engine indications checked'
      }, {
        id: 'takeoff-speed',
        text: 'Airspeed alive'
      }, {
        id: 'takeoff-after',
        text: 'After takeoff climb configuration set'
      }]
    }, {
      id: 'cruise',
      title: 'Cruise',
      items: [{
        id: 'cruise-power',
        text: 'Power, mixture and trim set'
      }, {
        id: 'cruise-nav',
        text: 'Navigation cross-checked'
      }, {
        id: 'cruise-fuel',
        text: 'Fuel and endurance monitored'
      }, {
        id: 'cruise-weather',
        text: 'Weather and terrain escape options reviewed'
      }]
    }]
  }, {
    id: 'builtin-arrival-landing',
    title: 'Arrival/Landing Briefing',
    source: 'builtin',
    editable: false,
    createdAt: 0,
    updatedAt: 0,
    chapters: [{
      id: 'arrival',
      title: 'Arrival',
      items: [{
        id: 'arrival-airport',
        text: 'Airport elevation, runway and circuit direction checked'
      }, {
        id: 'arrival-frequency',
        text: 'Frequency and reporting points ready'
      }, {
        id: 'arrival-weather',
        text: 'Wind, QNH, visibility and cloud base checked'
      }, {
        id: 'arrival-noise',
        text: 'Noise abatement and local restrictions reviewed'
      }]
    }, {
      id: 'approach',
      title: 'Approach',
      items: [{
        id: 'approach-speed',
        text: 'Approach speed and flap plan briefed'
      }, {
        id: 'approach-missed',
        text: 'Go-around path and safe altitude briefed'
      }, {
        id: 'approach-traffic',
        text: 'Traffic scan and radio picture updated'
      }, {
        id: 'approach-landing',
        text: 'Landing distance and runway condition acceptable'
      }]
    }, {
      id: 'after-landing',
      title: 'After Landing',
      items: [{
        id: 'after-runway',
        text: 'Runway vacated and transponder as required'
      }, {
        id: 'after-flaps',
        text: 'Flaps retracted'
      }, {
        id: 'after-lights',
        text: 'Lights and avionics set'
      }, {
        id: 'after-taxi',
        text: 'Taxi route and parking plan confirmed'
      }]
    }]
  }];
  var drawerEl = null;
  var handleEl = null;
  var bodyEl = null;
  var titleEl = null;
  var statusEl = null;
  var customLists = [];
  var progressByChecklist = {};
  var visibilityPrefs = {};
  var checklistOrderPrefs = [];
  var communitySubscriptions = {};
  var communityMeta = [];
  var communityCache = {};
  var kvPullInProgress = false;
  var lastKvPullAt = 0;
  var communityPullInProgress = false;
  var lastCommunityPullAt = 0;
  var trackerPublishTimer = null;
  var trackerLastPublishedHash = '';
  var trackerConnectionToken = '';
  var state = {
    view: 'home',
    selectedId: '',
    activeChapterId: '',
    editorDraft: null,
    editorMode: '',
    statusText: '',
    statusTone: '',
    actionMenuOpen: false,
    nearestMenuKey: '',
    radioAirportMenuKey: '',
    placeInfoAirport: null,
    placeInfoReturn: 'place',
    cargoExpandedItemId: '',
    cargoPayloadRequestedAt: 0,
    cargoPayloadLoading: false,
    missionStoryExpanded: false
  };
  var toolState = {
    weather: {
      key: '',
      updatedAt: 0,
      loading: false,
      data: null,
      error: '',
      controller: null,
      aiController: null
    },
    radio: {
      key: '',
      updatedAt: 0,
      loading: false,
      data: null,
      error: '',
      controller: null
    },
    warnings: {
      key: '',
      updatedAt: 0,
      loading: false,
      data: null,
      error: '',
      controller: null
    },
    place: {
      key: '',
      updatedAt: 0,
      loading: false,
      data: null,
      error: '',
      controller: null
    },
    nearest: {
      key: '',
      updatedAt: 0,
      loading: false,
      data: null,
      error: '',
      controller: null,
      origin: null
    },
    airportInfo: {
      key: '',
      updatedAt: 0,
      loading: false,
      data: null,
      error: '',
      controller: null
    }
  };
  var DRAWER_IDLE_MS = 45000;
  var drawerIdleTimer = null;
  var drawerPinned = false;
  var placeRenderKey = '';
  var miniMaps = new Map();
  var expandedPlaceMap = null;
  var expandedPlaceMapEl = null;
  function readJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return parsed === null || parsed === undefined ? fallback : parsed;
    } catch (_) {
      return fallback;
    }
  }
  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) {
      return false;
    }
  }
  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }
  function makeId(prefix) {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return `${prefix}_${window.crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`;
    }
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
  function cleanText(value) {
    var max = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : MAX_TEXT_LENGTH;
    return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
  }
  function safeId(value, prefix) {
    var raw = String(value || '').trim().replace(/[^\w:-]/g, '').slice(0, 96);
    return raw || makeId(prefix);
  }
  function escapeHtml(value) {
    return String(value !== null && value !== void 0 ? value : '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function escapeAttr(value) {
    return escapeHtml(value);
  }

  // UI language (i18n-core.js, web only). In the EFB there is no GAI18n: the German text is used.
  function tx(key, german, vars) {
    var i18n = window.GAI18n;
    if (i18n) return i18n.t(key, vars, german);
    return String(german).replace(/\{([a-zA-Z0-9_]+)\}/g, (m, n) => vars && Object.prototype.hasOwnProperty.call(vars, n) ? String(vars[n]) : m);
  }
  function txPhrase(text) {
    return window.GAI18n ? window.GAI18n.phrase(text) : text;
  }
  function uiLang() {
    return window.GAI18n ? window.GAI18n.getLanguage() : 'de';
  }

  // Built-in lists in the UI language. Ids (and with them the ticks) stay the same.
  var localizedBuiltinCache = {
    lang: 'de',
    lists: null
  };
  function localizedBuiltins() {
    var lang = uiLang();
    if (lang === 'de') return BUILTIN_CHECKLISTS;
    if (localizedBuiltinCache.lang === lang && localizedBuiltinCache.lists) return localizedBuiltinCache.lists;
    var lists = BUILTIN_CHECKLISTS.map(list => _objectSpread(_objectSpread({}, list), {}, {
      title: tx(`cl.builtin.${list.id}.title`, list.title),
      chapters: list.chapters.map(chapter => _objectSpread(_objectSpread({}, chapter), {}, {
        title: tx(`cl.builtin.${list.id}.${chapter.id}`, chapter.title),
        items: chapter.items.map(item => _objectSpread(_objectSpread({}, item), {}, {
          text: tx(`cl.builtin.${item.id}`, item.text)
        }))
      }))
    }));
    localizedBuiltinCache = {
      lang,
      lists
    };
    return lists;
  }
  function itemCount(checklist) {
    return ((checklist === null || checklist === void 0 ? void 0 : checklist.chapters) || []).reduce((sum, chapter) => sum + (chapter.items || []).length, 0);
  }
  function sourceLabel(checklist) {
    if ((checklist === null || checklist === void 0 ? void 0 : checklist.source) === 'tracker') return 'Tracker';
    if ((checklist === null || checklist === void 0 ? void 0 : checklist.source) === 'builtin') return tx('cl.source.builtin', 'Standard');
    if ((checklist === null || checklist === void 0 ? void 0 : checklist.source) === 'community') return 'Community';
    return checklist !== null && checklist !== void 0 && checklist.published ? tx('cl.source.ownPublished', 'Eigene Liste · Veröffentlicht') : tx('cl.source.own', 'Eigene Liste');
  }
  function normalizeChapter(chapter, index, preserveIds) {
    var rawItems = Array.isArray(chapter === null || chapter === void 0 ? void 0 : chapter.items) ? chapter.items : [];
    var items = [];
    var _iterator = _createForOfIteratorHelper(rawItems),
      _step;
    try {
      for (_iterator.s(); !(_step = _iterator.n()).done;) {
        var item = _step.value;
        if (items.length >= MAX_ITEMS) break;
        var text = cleanText(item === null || item === void 0 ? void 0 : item.text);
        if (!text) continue;
        items.push({
          id: preserveIds ? safeId(item === null || item === void 0 ? void 0 : item.id, 'item') : makeId('item'),
          text
        });
      }
    } catch (err) {
      _iterator.e(err);
    } finally {
      _iterator.f();
    }
    return {
      id: preserveIds ? safeId(chapter === null || chapter === void 0 ? void 0 : chapter.id, 'chap') : makeId('chap'),
      title: cleanText(chapter === null || chapter === void 0 ? void 0 : chapter.title, 64) || `Kapitel ${index + 1}`,
      items
    };
  }
  function sanitizeChecklist(input) {
    var options = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : {};
    var preserveIds = options.preserveIds !== false;
    var now = Date.now();
    var chapters = [];
    var total = 0;
    var rawChapters = Array.isArray(input === null || input === void 0 ? void 0 : input.chapters) ? input.chapters : [];
    for (var i = 0; i < rawChapters.length && chapters.length < MAX_CHAPTERS; i += 1) {
      var chapter = normalizeChapter(rawChapters[i], chapters.length, preserveIds);
      var room = MAX_ITEMS - total;
      if (room <= 0) break;
      chapter.items = chapter.items.slice(0, room);
      if (!chapter.items.length) continue;
      total += chapter.items.length;
      chapters.push(chapter);
    }
    return {
      id: options.id || (preserveIds ? safeId(input === null || input === void 0 ? void 0 : input.id, 'custom') : makeId('custom')),
      title: cleanText(input === null || input === void 0 ? void 0 : input.title, 96) || 'Checkliste',
      source: options.source || (input === null || input === void 0 ? void 0 : input.source) || 'custom',
      editable: options.editable !== undefined ? !!options.editable : (input === null || input === void 0 ? void 0 : input.editable) !== false,
      createdAt: Number((input === null || input === void 0 ? void 0 : input.createdAt) || now),
      updatedAt: Number((input === null || input === void 0 ? void 0 : input.updatedAt) || now),
      published: !!(input !== null && input !== void 0 && input.published),
      communityId: input !== null && input !== void 0 && input.communityId ? safeId(input.communityId, 'community') : '',
      communityUpdatedAt: Number((input === null || input === void 0 ? void 0 : input.communityUpdatedAt) || 0),
      chapters
    };
  }
  function sanitizeCustomList(input) {
    var sanitized = sanitizeChecklist(input, {
      id: safeId(input === null || input === void 0 ? void 0 : input.id, 'custom'),
      source: 'custom',
      editable: true,
      preserveIds: true
    });
    if (sanitized.published && !sanitized.communityId) sanitized.communityId = sanitized.id;
    return sanitized.chapters.length ? sanitized : null;
  }
  function sanitizeCommunityMeta(input) {
    if (!input || typeof input !== 'object') return null;
    var id = safeId(input.id, 'community');
    var title = cleanText(input.title, 96);
    if (!id || !title) return null;
    return {
      id,
      title,
      updatedAt: Number(input.updatedAt || 0),
      version: Number(input.version || 1),
      chapterCount: Math.max(0, Number(input.chapterCount || 0)),
      itemCount: Math.max(0, Number(input.itemCount || 0))
    };
  }
  function communityChecklistFromRecord(record) {
    var meta = sanitizeCommunityMeta(record);
    if (!meta) return null;
    var sanitized = sanitizeChecklist(record, {
      id: `community:${meta.id}`,
      source: 'community',
      editable: false,
      preserveIds: true
    });
    if (!sanitized.chapters.length) return null;
    sanitized.communityId = meta.id;
    sanitized.updatedAt = meta.updatedAt || sanitized.updatedAt;
    sanitized.communityUpdatedAt = meta.updatedAt || sanitized.updatedAt;
    sanitized.published = true;
    return sanitized;
  }
  function customCommunityIds() {
    return new Set(customLists.filter(c => c.published).map(c => c.communityId || c.id));
  }
  function subscribedCommunityLists() {
    var ownIds = customCommunityIds();
    return Object.keys(communitySubscriptions).filter(id => communitySubscriptions[id] && !ownIds.has(id)).map(id => communityCache[id]).filter(Boolean).sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
  }
  function baseChecklists() {
    var _window$gaChecklistHo, _window$gaChecklistHo2;
    return [].concat(_toConsumableArray(localizedBuiltins()), _toConsumableArray((((_window$gaChecklistHo = window.gaChecklistHost) === null || _window$gaChecklistHo === void 0 || (_window$gaChecklistHo2 = _window$gaChecklistHo.checklists) === null || _window$gaChecklistHo2 === void 0 ? void 0 : _window$gaChecklistHo2.call(_window$gaChecklistHo)) || []).filter(c => !customLists.some(own => own.id === c.id))), _toConsumableArray(customLists.slice().sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))), _toConsumableArray(subscribedCommunityLists()));
  }
  function orderedChecklistIds() {
    var list = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : baseChecklists();
    var ids = list.map(checklist => checklist.id);
    var valid = new Set(ids);
    var ordered = checklistOrderPrefs.filter(id => valid.has(id));
    ids.forEach(id => {
      if (!ordered.includes(id)) ordered.push(id);
    });
    return ordered;
  }
  function sortChecklistsByPreference(list) {
    var order = orderedChecklistIds(list);
    var rank = new Map(order.map((id, index) => [id, index]));
    return list.slice().sort((a, b) => {
      var _rank$get, _rank$get2;
      return ((_rank$get = rank.get(a.id)) !== null && _rank$get !== void 0 ? _rank$get : 9999) - ((_rank$get2 = rank.get(b.id)) !== null && _rank$get2 !== void 0 ? _rank$get2 : 9999);
    });
  }
  function allChecklists() {
    return sortChecklistsByPreference(baseChecklists());
  }
  function visibleChecklists() {
    return allChecklists().filter(isChecklistVisible);
  }
  function getChecklist(id) {
    return allChecklists().find(checklist => checklist.id === id) || null;
  }
  function isChecklistVisible(checklist) {
    if (!checklist) return false;
    if (checklist.source === 'community') return !!communitySubscriptions[checklist.communityId];
    if (Object.prototype.hasOwnProperty.call(visibilityPrefs, checklist.id)) return !!visibilityPrefs[checklist.id];
    return true;
  }
  function setChecklistVisible(id, visible) {
    visibilityPrefs[id] = !!visible;
    writeJson(VISIBLE_STORAGE_KEY, visibilityPrefs);
    saveChecklistOrder();
  }
  function saveChecklistOrder() {
    var ids = orderedChecklistIds();
    checklistOrderPrefs = ids;
    writeJson(ORDER_STORAGE_KEY, checklistOrderPrefs);
  }
  function moveChecklistOrder(id, dir) {
    var ids = orderedChecklistIds();
    var index = ids.indexOf(id);
    var next = index + dir;
    if (index < 0 || next < 0 || next >= ids.length) return false;
    var _ids$splice = ids.splice(index, 1),
      _ids$splice2 = _slicedToArray(_ids$splice, 1),
      item = _ids$splice2[0];
    ids.splice(next, 0, item);
    checklistOrderPrefs = ids;
    writeJson(ORDER_STORAGE_KEY, checklistOrderPrefs);
    return true;
  }
  function loadStateFromStorage() {
    var rawCustom = readJson(CUSTOM_STORAGE_KEY, []);
    customLists = Array.isArray(rawCustom) ? rawCustom.map(sanitizeCustomList).filter(Boolean) : [];
    progressByChecklist = readJson(PROGRESS_STORAGE_KEY, {});
    if (!progressByChecklist || typeof progressByChecklist !== 'object') progressByChecklist = {};
    visibilityPrefs = readJson(VISIBLE_STORAGE_KEY, {});
    if (!visibilityPrefs || typeof visibilityPrefs !== 'object') visibilityPrefs = {};
    var rawOrder = readJson(ORDER_STORAGE_KEY, []);
    checklistOrderPrefs = Array.isArray(rawOrder) ? rawOrder.map(id => String(id || '')).filter(Boolean) : [];
    communitySubscriptions = readJson(COMMUNITY_SUBS_KEY, {});
    if (!communitySubscriptions || typeof communitySubscriptions !== 'object') communitySubscriptions = {};
    var rawMeta = readJson(COMMUNITY_META_KEY, []);
    communityMeta = Array.isArray(rawMeta) ? rawMeta.map(sanitizeCommunityMeta).filter(Boolean) : [];
    var rawCache = readJson(COMMUNITY_CACHE_KEY, {});
    communityCache = {};
    if (rawCache && typeof rawCache === 'object') {
      Object.keys(rawCache).forEach(id => {
        var checklist = communityChecklistFromRecord(rawCache[id]);
        if (checklist) communityCache[id] = checklist;
      });
    }
    var savedUi = readJson(UI_STORAGE_KEY, {});
    state.selectedId = savedUi.selectedId || '';
    state.activeChapterId = savedUi.activeChapterId || '';
  }
  function saveCustomLists() {
    writeJson(CUSTOM_STORAGE_KEY, customLists);
    scheduleCustomChecklistsForTracker();
  }
  function trackerCustomChecklistSnapshot() {
    var checklists = customLists.map(checklist => ({
      id: checklist.id,
      title: checklist.title,
      updatedAt: Number(checklist.updatedAt || 0),
      chapters: (checklist.chapters || []).map(chapter => ({
        id: chapter.id,
        title: chapter.title,
        items: (chapter.items || []).map(item => ({
          id: item.id,
          text: item.text
        }))
      }))
    }));
    return {
      revision: checklists.reduce((latest, checklist) => Math.max(latest, Number(checklist.updatedAt || 0)), 0),
      updatedAt: Date.now(),
      checklists
    };
  }
  function publishCustomChecklistsToTracker() {
    var capabilities = Array.isArray(window.liveTrackerCapabilities) ? window.liveTrackerCapabilities : [];
    if (!capabilities.includes(TRACKER_CHECKLIST_CAPABILITY) || typeof window.sendTrackerCommand !== 'function') return false;
    var library = trackerCustomChecklistSnapshot();
    var contentHash = JSON.stringify(library.checklists);
    if (contentHash === trackerLastPublishedHash) return true;
    var commandId = window.sendTrackerCommand({
      type: 'efb_checklist_library.store',
      library
    });
    if (!commandId) return false;
    trackerLastPublishedHash = contentHash;
    return true;
  }
  function scheduleCustomChecklistsForTracker() {
    var delayMs = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : 180;
    if (trackerPublishTimer) clearTimeout(trackerPublishTimer);
    trackerPublishTimer = setTimeout(() => {
      trackerPublishTimer = null;
      publishCustomChecklistsToTracker();
    }, Math.max(0, Number(delayMs) || 0));
  }
  window.gaGetCustomChecklistTrackerSnapshot = trackerCustomChecklistSnapshot;
  function saveProgress() {
    writeJson(PROGRESS_STORAGE_KEY, progressByChecklist);
  }
  function saveCommunityState() {
    writeJson(COMMUNITY_SUBS_KEY, communitySubscriptions);
    writeJson(COMMUNITY_META_KEY, communityMeta);
    var rawCache = {};
    Object.keys(communityCache).forEach(id => {
      var checklist = communityCache[id];
      if (!checklist) return;
      rawCache[id] = {
        id: checklist.communityId || id,
        title: checklist.title,
        updatedAt: checklist.communityUpdatedAt || checklist.updatedAt || Date.now(),
        version: checklist.version || 1,
        chapters: checklist.chapters
      };
    });
    writeJson(COMMUNITY_CACHE_KEY, rawCache);
  }
  function persistUiState() {
    writeJson(UI_STORAGE_KEY, {
      selectedId: state.selectedId,
      activeChapterId: state.activeChapterId
    });
  }
  function setStatus(text) {
    var tone = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : '';
    state.statusText = text || '';
    state.statusTone = tone || '';
    renderStatus();
  }
  function renderStatus() {
    if (!statusEl) return;
    statusEl.className = `map-side-drawer-status${state.statusTone ? ` is-${state.statusTone}` : ''}`;
    // Callers pass German sentences; the web translates exact matches (i18n/en-phrases.js).
    statusEl.textContent = txPhrase(state.statusText || '');
  }
  function setTitle(text) {
    if (titleEl) titleEl.textContent = txPhrase(text || 'Kartenwerkzeuge');
  }
  function getRoutePoints() {
    try {
      if (typeof routeWaypoints !== 'undefined' && Array.isArray(routeWaypoints)) {
        return routeWaypoints.map(wp => {
          var _wp$lng;
          return {
            lat: Number(wp === null || wp === void 0 ? void 0 : wp.lat),
            lon: Number((_wp$lng = wp === null || wp === void 0 ? void 0 : wp.lng) !== null && _wp$lng !== void 0 ? _wp$lng : wp === null || wp === void 0 ? void 0 : wp.lon),
            name: (wp === null || wp === void 0 ? void 0 : wp.name) || '',
            icao: (wp === null || wp === void 0 ? void 0 : wp.icao) || (wp === null || wp === void 0 ? void 0 : wp.airportIcao) || ''
          };
        }).filter(wp => Number.isFinite(wp.lat) && Number.isFinite(wp.lon));
      }
    } catch (_) {}
    return [];
  }
  function getRouteKey() {
    var pts = getRoutePoints();
    if (pts.length < 1) return 'no-route';
    return pts.map(p => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`).join('|');
  }
  function getLiveAircraftPosition() {
    var maxAgeMs = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : 30000;
    var pos = window.lastLiveGpsPos;
    if (!pos || !Number.isFinite(Number(pos.lat)) || !Number.isFinite(Number(pos.lon))) return null;
    var t = Number(pos.t || 0);
    if (t && Date.now() - t > maxAgeMs) return null;
    return {
      lat: Number(pos.lat),
      lon: Number(pos.lon),
      t
    };
  }
  function navBetween(lat1, lon1, lat2, lon2) {
    try {
      if (typeof calcNav === 'function') return calcNav(lat1, lon1, lat2, lon2);
    } catch (_) {}
    var r = 3440.065;
    var toRad = d => d * Math.PI / 180;
    var p1 = toRad(lat1),
      p2 = toRad(lat2);
    var dLat = toRad(lat2 - lat1),
      dLon = toRad(lon2 - lon1);
    var a = Math.pow(Math.sin(dLat / 2), 2) + Math.cos(p1) * Math.cos(p2) * Math.pow(Math.sin(dLon / 2), 2);
    var dist = Math.round(r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
    var y = Math.sin(dLon) * Math.cos(p2);
    var x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dLon);
    var brng = Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360);
    return {
      dist,
      brng
    };
  }
  function fmtNm(value) {
    try {
      if (typeof formatNm === 'function') return formatNm(value);
    } catch (_) {}
    var n = Number(value);
    return Number.isFinite(n) ? (Math.round(n * 10) / 10).toFixed(1) : '0.0';
  }
  function compassFromBearing(brng) {
    var dirs = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
    var n = Number(brng);
    if (!Number.isFinite(n)) return '';
    return dirs[Math.round((n % 360 + 360) % 360 / 45) % 8];
  }
  function routeBounds(points) {
    var padNm = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : 8;
    var pts = Array.isArray(points) ? points : getRoutePoints();
    if (!pts.length) return null;
    var minLat = Infinity,
      maxLat = -Infinity,
      minLon = Infinity,
      maxLon = -Infinity;
    pts.forEach(p => {
      minLat = Math.min(minLat, p.lat);
      maxLat = Math.max(maxLat, p.lat);
      minLon = Math.min(minLon, p.lon);
      maxLon = Math.max(maxLon, p.lon);
    });
    var midLat = (minLat + maxLat) * 0.5;
    var padLat = padNm / 60;
    var padLon = padNm / (60 * Math.max(0.25, Math.cos(midLat * Math.PI / 180)));
    return {
      minLat: Math.max(-89.5, minLat - padLat),
      maxLat: Math.min(89.5, maxLat + padLat),
      minLon: Math.max(-180, minLon - padLon),
      maxLon: Math.min(180, maxLon + padLon)
    };
  }
  function airportFromGlobal(icao) {
    var code = String(icao || '').trim().toUpperCase();
    if (!code || code === 'GPS' || code === 'POI') return null;
    try {
      var apt = typeof globalAirports !== 'undefined' && globalAirports ? globalAirports[code] : null;
      if (!apt) return {
        icao: code,
        name: code,
        lat: NaN,
        lon: NaN
      };
      return normalizeToolAirport(_objectSpread(_objectSpread({}, apt), {}, {
        icao: code
      }));
    } catch (_) {
      return {
        icao: code,
        name: code,
        lat: NaN,
        lon: NaN
      };
    }
  }
  function normalizeToolAirport(input) {
    var _input$geometry, _ref, _input$lat, _ref2, _ref3, _input$lon;
    if (!input) return null;
    var coords = (_input$geometry = input.geometry) === null || _input$geometry === void 0 ? void 0 : _input$geometry.coordinates;
    var lat = Number((_ref = (_input$lat = input.lat) !== null && _input$lat !== void 0 ? _input$lat : input.latitude) !== null && _ref !== void 0 ? _ref : Array.isArray(coords) ? coords[1] : NaN);
    var lon = Number((_ref2 = (_ref3 = (_input$lon = input.lon) !== null && _input$lon !== void 0 ? _input$lon : input.lng) !== null && _ref3 !== void 0 ? _ref3 : input.longitude) !== null && _ref2 !== void 0 ? _ref2 : Array.isArray(coords) ? coords[0] : NaN);
    var icao = String(input.icao || input.icaoCode || input.ident || input.code || input.designator || '').trim().toUpperCase();
    var elevRaw = input.elevation;
    var elev = typeof elevRaw === 'object' && elevRaw ? elevRaw.unit === 1 ? Number(elevRaw.value) : Math.round(Number(elevRaw.value) * 3.28084) : elevRaw == null ? NaN : Number(elevRaw);
    return {
      icao,
      name: input.name || input.n || input.title || icao || 'Flugplatz',
      lat,
      lon,
      elevation: Number.isFinite(elev) ? elev : null,
      country: input.country || input.iso_country || input.cc || '',
      // Display-only source details from the existing airport response.
      runways: Array.isArray(input.runways) ? input.runways : [],
      frequencies: Array.isArray(input.frequencies) ? input.frequencies : []
    };
  }
  function getCurrentAirport(kind) {
    var _fromDb$elevation;
    var isDest = kind === 'dest';
    var icao = '';
    try {
      var rawIcao = isDest ? currentDestICAO : currentStartICAO;
      icao = rawIcao == null ? '' : String(rawIcao).trim().toUpperCase();
      if (icao === 'UNDEFINED' || icao === 'NULL') icao = '';
    } catch (_) {}
    var route = getRoutePoints();
    var wp = isDest ? route[route.length - 1] : route[0];
    var fromDb = airportFromGlobal(icao);
    if (fromDb && Number.isFinite(fromDb.lat) && Number.isFinite(fromDb.lon)) return fromDb;
    var name = '';
    try {
      var rawName = isDest ? currentDName : currentSName;
      name = rawName == null ? '' : String(rawName).trim();
      if (/^(undefined|null)$/i.test(name)) name = '';
    } catch (_) {}
    return {
      icao: icao || '',
      name: name || (wp === null || wp === void 0 ? void 0 : wp.name) || icao || (isDest ? 'Ziel' : 'Start'),
      lat: Number(wp === null || wp === void 0 ? void 0 : wp.lat),
      lon: Number(wp === null || wp === void 0 ? void 0 : wp.lon),
      elevation: (_fromDb$elevation = fromDb === null || fromDb === void 0 ? void 0 : fromDb.elevation) !== null && _fromDb$elevation !== void 0 ? _fromDb$elevation : null,
      country: (fromDb === null || fromDb === void 0 ? void 0 : fromDb.country) || ''
    };
  }
  function getFreqLines(icao) {
    var code = String(icao || '').trim().toUpperCase();
    if (!code) return [];
    try {
      var cached = typeof freqCache !== 'undefined' && freqCache ? freqCache[code] : null;
      if (Array.isArray(cached)) {
        return cached.filter(f => f && (f.value || typeof f === 'string')).map(f => typeof f === 'string' ? {
          label: 'Freq',
          value: f
        } : {
          label: f.label || f.name || 'Freq',
          value: f.value
        });
      }
    } catch (_) {}
    return [];
  }
  function radioAirportNeedsFrequencyLoad(icao) {
    var code = String(icao || '').trim().toUpperCase();
    if (!code) return false;
    if (!getFreqLines(code).length) return true;
    var cached = typeof freqCache !== 'undefined' && freqCache ? freqCache[code] : null;
    // Persisted legacy labels lost ATIS source type. Re-read the source;
    // INFO frequencies must never be guessed into ATIS by their number.
    return Array.isArray(cached) && cached.some(f => f && f.label === 'Information' && f.labelVersion !== 2);
  }
  function loadRadioAirportFrequencies(_x) {
    return _loadRadioAirportFrequencies.apply(this, arguments);
  }
  function _loadRadioAirportFrequencies() {
    _loadRadioAirportFrequencies = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee(icao) {
      var type,
        code,
        previous,
        _args = arguments,
        _t2;
      return _regenerator().w(function (_context) {
        while (1) switch (_context.p = _context.n) {
          case 0:
            type = _args.length > 1 && _args[1] !== undefined ? _args[1] : null;
            code = String(icao || '').trim().toUpperCase();
            previous = typeof freqCache !== 'undefined' && Array.isArray(freqCache[code]) ? freqCache[code].slice() : null;
            _context.p = 1;
            _context.n = 2;
            return fetchAirportFreq(code, null, type);
          case 2:
            _context.n = 4;
            break;
          case 3:
            _context.p = 3;
            _t2 = _context.v;
          case 4:
            // A failed label refresh must not erase usable saved radio frequencies.
            if (previous !== null && previous !== void 0 && previous.length && !getFreqLines(code).length) freqCache[code] = previous;
          case 5:
            return _context.a(2);
        }
      }, _callee, null, [[1, 3]]);
    }));
    return _loadRadioAirportFrequencies.apply(this, arguments);
  }
  function getRunwayText(icao) {
    var code = String(icao || '').trim().toUpperCase();
    if (!code) return '';
    try {
      var raw = typeof runwayCache !== 'undefined' && runwayCache ? runwayCache[code] : '';
      return String(raw || '').replace(/<br\s*\/?>/ig, '\n');
    } catch (_) {
      return '';
    }
  }
  function parseRunwayRows(text) {
    return String(text || '').split(/\s*(?:\n|\|)\s*/).map(line => line.trim()).filter(Boolean).slice(0, 6).map(line => {
      var parts = line.split(/\s+[–-]\s+/);
      return {
        ident: parts[0] || line,
        detail: parts.slice(1).join(' – ') || ''
      };
    });
  }
  function getAipUrlForAirport(apt) {
    if (!(apt !== null && apt !== void 0 && apt.icao) || apt.icao === 'GPS' || apt.icao === 'POI') return '';
    try {
      if (typeof getAipPopupUrl === 'function') return getAipPopupUrl(apt.icao, apt.country || '');
    } catch (_) {}
    return '';
  }
  function abortToolRequest(name) {
    var entry = toolState[name];
    if (entry !== null && entry !== void 0 && entry.controller) {
      try {
        entry.controller.abort();
      } catch (_) {}
    }
    if (entry) {
      var _entry$aiController, _entry$data;
      entry.controller = null;
      (_entry$aiController = entry.aiController) === null || _entry$aiController === void 0 || _entry$aiController.abort();
      if (entry.aiController) entry.aiController = null;
      if ((_entry$data = entry.data) !== null && _entry$data !== void 0 && (_entry$data = _entry$data.ai) !== null && _entry$data !== void 0 && _entry$data.loading) entry.data.ai.loading = false;
    }
  }
  function abortOtherToolRequests(activeName) {
    Object.keys(toolState).forEach(name => {
      if (name !== activeName) abortToolRequest(name);
    });
  }
  function isCacheFresh(entry, key) {
    var ttl = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : TOOL_CACHE_TTL_MS;
    return !!(entry && entry.key === key && entry.data && Date.now() - entry.updatedAt < ttl);
  }
  function fetchJson(_x2, _x3) {
    return _fetchJson.apply(this, arguments);
  }
  function _fetchJson() {
    _fetchJson = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee2(url, signal) {
      var _window$gaChecklistHo16;
      var request, res;
      return _regenerator().w(function (_context2) {
        while (1) switch (_context2.n) {
          case 0:
            request = ((_window$gaChecklistHo16 = window.gaChecklistHost) === null || _window$gaChecklistHo16 === void 0 ? void 0 : _window$gaChecklistHo16.fetch) || fetch;
            _context2.n = 1;
            return request(url, {
              signal,
              cache: 'no-store'
            });
          case 1:
            res = _context2.v;
            if (res.ok) {
              _context2.n = 2;
              break;
            }
            throw new Error(`HTTP ${res.status}`);
          case 2:
            return _context2.a(2, res.json());
        }
      }, _callee2);
    }));
    return _fetchJson.apply(this, arguments);
  }
  function resetDrawerIdleTimer() {
    clearTimeout(drawerIdleTimer);
    drawerIdleTimer = null;
    if (!isDrawerOpen() || drawerPinned) return;
    drawerIdleTimer = setTimeout(() => {
      // Do not remove a form while the pilot is entering data.
      if (drawerEl.contains(document.activeElement) && document.activeElement.matches('input, textarea, select, [contenteditable="true"]')) {
        resetDrawerIdleTimer();
        return;
      }
      setDrawerOpen(false);
    }, DRAWER_IDLE_MS);
  }
  function syncDrawerPin() {
    var pin = document.getElementById('mapSideDrawerPin');
    if (!pin) return;
    pin.setAttribute('aria-pressed', String(drawerPinned));
    pin.classList.toggle('is-active', drawerPinned);
    pin.title = drawerPinned ? tx('cl.drawer.pinned', 'Menü bleibt offen') : tx('cl.drawer.pin', 'Menü offen halten');
  }

  // Favourite menus: up to four extra tabs at the map edge below the main menu tab.
  var DRAWER_FAVORITE_TOOLS = {
    checklists: {
      icon: '✅',
      key: 'cl.drawer.fav.checklists',
      label: 'Checklist'
    },
    mission: {
      icon: '🎯',
      key: 'cl.drawer.fav.mission',
      label: 'Mission'
    },
    weather: {
      icon: '🌦️',
      key: 'cl.tool.weather',
      label: 'Wetter'
    },
    radio: {
      icon: '📻',
      key: 'cl.drawer.fav.radio',
      label: 'Radio'
    },
    warnings: {
      icon: '⚠️',
      key: 'cl.tool.warnings',
      label: 'Warnungen'
    },
    place: {
      icon: '🛬',
      key: 'cl.tool.place',
      label: 'Platz'
    },
    nearest: {
      icon: '📍',
      key: 'cl.drawer.fav.nearest',
      label: 'Nearest'
    },
    cargo: {
      icon: 'LDG',
      key: 'cl.tool.cargo',
      label: 'Ladung',
      text: true
    }
  };
  var CHECKLIST_VIEWS = new Set(['list', 'viewer', 'editor', 'manager', 'import']);
  function readDrawerFavorites() {
    var raw = readJson(DRAWER_FAVORITES_KEY, []);
    var list = Array.isArray(raw) ? raw : [];
    var out = [];
    list.forEach(id => {
      if (DRAWER_FAVORITE_TOOLS[id] && out.indexOf(id) < 0 && out.length < DRAWER_FAVORITES_MAX) out.push(id);
    });
    return out;
  }
  function favoriteIdForView(view) {
    if (CHECKLIST_VIEWS.has(view)) return 'checklists';
    return DRAWER_FAVORITE_TOOLS[view] ? view : '';
  }
  function toggleDrawerFavorite(id) {
    if (!DRAWER_FAVORITE_TOOLS[id]) return;
    var list = readDrawerFavorites();
    var index = list.indexOf(id);
    if (index >= 0) {
      list.splice(index, 1);
    } else if (list.length >= DRAWER_FAVORITES_MAX) {
      setStatus(tx('cl.drawer.favLimit', 'Maximal 4 Favoriten – erst einen anderen Stern lösen.'), 'warn');
      return;
    } else {
      list.push(id);
    }
    writeJson(DRAWER_FAVORITES_KEY, list);
    syncDrawerFavorites();
    // Web: personal profile sync (field mapDrawerFavorites in sync.js).
    if (!window.gaChecklistHost && typeof window.triggerCloudSave === 'function') {
      try {
        window.triggerCloudSave();
      } catch (_) {}
    }
  }
  window.GAMapDrawerFavorites = {
    list: () => readDrawerFavorites(),
    forSync: () => {
      var list = readDrawerFavorites();
      return list.length ? list : null;
    },
    // Cloud data replaces the local choice without echoing a save.
    replace: (list, source) => {
      var next = [];
      (Array.isArray(list) ? list : []).forEach(id => {
        if (DRAWER_FAVORITE_TOOLS[id] && next.indexOf(id) < 0 && next.length < DRAWER_FAVORITES_MAX) next.push(id);
      });
      if (JSON.stringify(next) === JSON.stringify(readDrawerFavorites())) return false;
      writeJson(DRAWER_FAVORITES_KEY, next);
      syncDrawerFavorites();
      return true;
    }
  };
  window.addEventListener('storage', event => {
    if (event.key === DRAWER_FAVORITES_KEY) syncDrawerFavorites();
  });
  function syncDrawerFavorites() {
    var favorites = readDrawerFavorites();
    var currentId = favoriteIdForView(state.view);
    var open = isDrawerOpen();
    var star = document.getElementById('mapSideDrawerFav');
    if (star) {
      var active = !!currentId && favorites.indexOf(currentId) >= 0;
      star.hidden = !currentId;
      var icon = star.querySelector('svg');
      if (icon) icon.setAttribute('fill', active ? 'currentColor' : 'none');
      star.classList.toggle('is-active', active);
      star.setAttribute('aria-pressed', String(active));
      var label = active ? tx('cl.drawer.favRemove', 'Favorit vom Kartenrand entfernen') : tx('cl.drawer.favAdd', 'Als Favorit an den Kartenrand');
      star.title = label;
      star.setAttribute('aria-label', label);
    }
    var tabs = document.getElementById('mapSideDrawerTabs');
    if (!tabs) return;
    tabs.querySelectorAll('.map-side-drawer-fav-tab').forEach(el => {
      if (favorites.indexOf(el.dataset.favTool) < 0) el.remove();
    });
    favorites.forEach(id => {
      var tool = DRAWER_FAVORITE_TOOLS[id];
      var tab = tabs.querySelector(`.map-side-drawer-fav-tab[data-fav-tool="${id}"]`);
      if (!tab) {
        tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'map-side-drawer-handle map-side-drawer-fav-tab';
        tab.dataset.favTool = id;
        tab.innerHTML = `<span class="map-side-drawer-tab-icon${tool.text ? ' is-text' : ''}" aria-hidden="true"></span><span class="map-side-drawer-tab-label"></span>`;
      }
      tabs.appendChild(tab); // keeps the stored order below the main tab
      var label = tx(tool.key, tool.label);
      tab.querySelector('.map-side-drawer-tab-icon').textContent = tool.icon;
      tab.querySelector('.map-side-drawer-tab-label').textContent = label;
      tab.title = label;
      tab.setAttribute('aria-label', label);
      var isCurrent = open && currentId === id;
      tab.classList.toggle('is-current', isCurrent);
      tab.setAttribute('aria-pressed', String(isCurrent));
    });
    tabs.classList.toggle('has-favorites', favorites.length > 0);
    positionDrawerTabs();
  }

  // The drawer reaches below the visible map (profile panel), so centre the tab
  // stack on the visible map and let it shrink to that height.
  function positionDrawerTabs() {
    var tabs = document.getElementById('mapSideDrawerTabs');
    var mapEl = document.getElementById('map');
    if (!tabs || !drawerEl || !mapEl) return;
    var drawerRect = drawerEl.getBoundingClientRect();
    var mapRect = mapEl.getBoundingClientRect();
    var top = Math.max(drawerRect.top, mapRect.top);
    var bottom = Math.min(drawerRect.bottom, mapRect.bottom);
    if (!(bottom - top > 120)) {
      tabs.style.top = '';
      tabs.style.maxHeight = '';
      return;
    }
    var logical = value => window.GAEfbUiScale ? window.GAEfbUiScale.delta(value) : value;
    tabs.style.top = `${Math.round(logical((top + bottom) / 2 - drawerRect.top))}px`;
    tabs.style.maxHeight = `${Math.round(logical(bottom - top) - 16)}px`;
  }
  function openDrawerFavorite(id) {
    if (!DRAWER_FAVORITE_TOOLS[id]) return;
    if (isDrawerOpen() && favoriteIdForView(state.view) === id) {
      setDrawerOpen(false);
      return;
    }
    window.gaChecklistOpen(id);
  }
  function setDrawerOpen(open) {
    if (!drawerEl) return;
    if (!open) closeExpandedPlaceMap();
    // Reopening the drawer on the list counts as opening the list again.
    if (!open) lastRenderedView = '';
    if (!isDrawerOpen() || !open) drawerPinned = false;
    drawerEl.classList.toggle('is-open', !!open);
    syncDrawerPin();
    syncDrawerFavorites();
    resetDrawerIdleTimer();
    if (open && typeof window.gaBringMapOverlayToFront === 'function') {
      window.gaBringMapOverlayToFront(drawerEl);
    }
    if (handleEl) handleEl.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  function isDrawerOpen() {
    return !!(drawerEl && drawerEl.classList.contains('is-open'));
  }
  function isCommunityUiActive() {
    return isDrawerOpen() && (state.view === 'list' || state.view === 'manager' || state.view === 'home');
  }
  function isNetworkSleeping(label) {
    return typeof window.gaShouldPauseNetwork === 'function' && window.gaShouldPauseNetwork(label);
  }
  function acquireCommunityPollLock() {
    var force = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : false;
    var now = Date.now();
    try {
      var current = JSON.parse(localStorage.getItem(COMMUNITY_POLL_LOCK_KEY) || 'null');
      var owner = current && typeof current.owner === 'string' ? current.owner : '';
      var expiresAt = Number(current && current.expiresAt || 0);
      var lockedByOther = owner && owner !== COMMUNITY_TAB_ID && expiresAt > now;
      if (lockedByOther && !force) return false;
      if (lockedByOther && force && !document.hasFocus()) return false;
      localStorage.setItem(COMMUNITY_POLL_LOCK_KEY, JSON.stringify({
        owner: COMMUNITY_TAB_ID,
        expiresAt: now + COMMUNITY_POLL_LOCK_TTL_MS,
        updatedAt: now
      }));
      return true;
    } catch (_) {
      return true;
    }
  }
  var lastRenderedView = ''; // var: setDrawerOpen may run before this line
  function render() {
    var _window$gaChecklistHo3, _window$gaChecklistHo4, _window$gaChecklistHo5, _window$gaChecklistHo6;
    if (!bodyEl) return;
    bodyEl.classList.toggle('is-route-weather-loading', state.view === 'weather' && !!toolState.weather.loading);
    if (state.view === 'list' && lastRenderedView !== 'list') refreshHostChecklists('open');
    lastRenderedView = state.view;
    if (((_window$gaChecklistHo3 = window.gaChecklistHost) === null || _window$gaChecklistHo3 === void 0 || (_window$gaChecklistHo4 = _window$gaChecklistHo3.supportsTool) === null || _window$gaChecklistHo4 === void 0 ? void 0 : _window$gaChecklistHo4.call(_window$gaChecklistHo3, state.view)) === false) {
      setTitle(state.view === 'weather' ? 'Wetter' : 'Kartenwerkzeuge');
      bodyEl.innerHTML = toolTopline(state.view) + renderToolEmpty(tx('cl.efb.notAvailable', 'Diese Funktion ist im EFB noch nicht verfügbar. Niederschlagsradar ist im Layer-Menü wählbar.'));
      return;
    }
    if (state.view !== 'place' && state.view !== 'airport-info') {
      destroyPlaceMiniMaps();
      placeRenderKey = '';
    }
    if (state.view === 'home') renderHome();else if (state.view === 'list') renderList();else if (state.view === 'manager') renderManager();else if (state.view === 'viewer') renderViewer();else if (state.view === 'editor') renderEditor();else if (state.view === 'import') renderImport();else if (state.view === 'weather') renderWeatherTool();else if (state.view === 'radio') renderRadioTool();else if (state.view === 'warnings') renderWarningsTool();else if (state.view === 'place') renderPlaceTool();else if (state.view === 'nearest') renderNearestTool();else if (state.view === 'airport-info') renderAirportInfoTool();else if (state.view === 'cargo') renderCargoTool();else if (state.view === 'mission') renderMissionView();else renderHome();
    if (state.view === 'mission' && (_window$gaChecklistHo5 = window.gaChecklistHost) !== null && _window$gaChecklistHo5 !== void 0 && _window$gaChecklistHo5.flightPlanActions) {
      bodyEl.insertAdjacentHTML('beforeend', window.gaChecklistHost.flightPlanActions());
    }
    renderStatus();
    if ((_window$gaChecklistHo6 = window.gaChecklistHost) !== null && _window$gaChecklistHo6 !== void 0 && _window$gaChecklistHo6.supportsAction) {
      bodyEl.querySelectorAll('[data-action]').forEach(button => {
        if (window.gaChecklistHost.supportsAction(button.dataset.action) !== false) return;
        button.disabled = true;
        button.title = tx('cl.efb.actionNotAvailable', 'Diese Aktion ist im EFB noch nicht verfügbar.');
      });
    }
    syncDrawerFavorites();
  }
  function renderHome() {
    setTitle('Kartenwerkzeuge');
    var count = visibleChecklists().length;
    var live = getLiveAircraftPosition();
    var route = getRoutePoints();
    bodyEl.innerHTML = `
            <div class="checklist-tool-grid">
                <button class="checklist-tool-tile" type="button" data-action="open-list">
                    <span class="checklist-tool-icon" aria-hidden="true">✅</span>
                    <span>
                        <span class="checklist-tool-name">Checklist</span>
                        <span class="checklist-tool-count">${tx('cl.home.listCount', '{count} sichtbar · {community} Community', {
      count,
      community: communityMeta.length
    })}</span>
                    </span>
                    <span class="checklist-tool-arrow" aria-hidden="true">›</span>
                </button>
                <button class="checklist-tool-tile mission-tool-home-tile" type="button" data-action="open-tool" data-tool="mission">
                    <span class="checklist-tool-icon" aria-hidden="true">🎯</span>
                    <span>
                        <span class="checklist-tool-name">Mission</span>
                        <span class="checklist-tool-count">${escapeHtml(missionHomeSummary())}</span>
                    </span>
                    <span class="checklist-tool-arrow" aria-hidden="true">›</span>
                </button>
                <button class="checklist-tool-tile compact" type="button" data-action="open-tool" data-tool="weather">
                    <span class="checklist-tool-icon" aria-hidden="true">🌦️</span>
                    <span>
                        <span class="checklist-tool-name">${tx('cl.tool.weather', 'Wetter')}</span>
                        <span class="checklist-tool-count">${route.length >= 2 ? tx('cl.home.weatherRoute', 'Übersicht • Route') : live ? tx('cl.home.weatherFree', 'Hier und voraus') : tx('cl.home.weatherNoRoute', 'Route planen für Enroute-Wetter')}</span>
                    </span>
                    <span class="checklist-tool-arrow" aria-hidden="true">›</span>
                </button>
                <button class="checklist-tool-tile compact" type="button" data-action="open-tool" data-tool="radio">
                    <span class="checklist-tool-icon" aria-hidden="true">📻</span>
                    <span>
                        <span class="checklist-tool-name">Radio</span>
                        <span class="checklist-tool-count">${route.length >= 2 ? tx('cl.home.radioRoute', 'Start · Enroute · Ziel') : live ? tx('cl.home.radioFree', 'Umgebung · Plätze · FIS') : tx('cl.home.radioNoRoute', 'Frequenzen nach Route')}</span>
                    </span>
                    <span class="checklist-tool-arrow" aria-hidden="true">›</span>
                </button>
                <button class="checklist-tool-tile compact" type="button" data-action="open-tool" data-tool="warnings">
                    <span class="checklist-tool-icon" aria-hidden="true">⚠️</span>
                    <span>
                        <span class="checklist-tool-name">${tx('cl.tool.warnings', 'Warnungen')}</span>
                        <span class="checklist-tool-count">${route.length >= 2 ? tx('cl.home.warningsRoute', '{count} · Lufträume', {
      count: getProblemAirspaces().length || 'Route'
    }) : live ? tx('cl.home.warningsFree', 'Lufträume voraus') : tx('cl.home.warningsNoRoute', 'Route planen für Lufträume')}</span>
                    </span>
                    <span class="checklist-tool-arrow" aria-hidden="true">›</span>
                </button>
                <button class="checklist-tool-tile compact" type="button" data-action="open-tool" data-tool="place">
                    <span class="checklist-tool-icon" aria-hidden="true">🛬</span>
                    <span>
                        <span class="checklist-tool-name">${tx('cl.tool.place', 'Platz')}</span>
                        <span class="checklist-tool-count">${tx('cl.home.placeSub', 'Start und Ziel · AIP Links')}</span>
                    </span>
                    <span class="checklist-tool-arrow" aria-hidden="true">›</span>
                </button>
                <button class="checklist-tool-tile compact" type="button" data-action="open-tool" data-tool="nearest">
                    <span class="checklist-tool-icon" aria-hidden="true">📍</span>
                    <span>
                        <span class="checklist-tool-name">Nearest</span>
                        <span class="checklist-tool-count">${live ? tx('cl.home.nearestLive', '50 NM um Flugzeug') : tx('cl.home.nearestNoLive', 'braucht Live-Position')}</span>
                    </span>
                    <span class="checklist-tool-arrow" aria-hidden="true">›</span>
                </button>
                <button class="checklist-tool-tile compact" type="button" data-action="open-tool" data-tool="cargo">
                    <span class="checklist-tool-icon is-text" aria-hidden="true">LDG</span>
                    <span>
                        <span class="checklist-tool-name">${tx('cl.tool.cargo', 'Ladung')}</span>
                        <span class="checklist-tool-count">${cargoHomeSummary()}</span>
                    </span>
                    <span class="checklist-tool-arrow" aria-hidden="true">›</span>
                </button>
            </div>
        `;
  }
  function toolTopline(tool) {
    var label = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : tx('cl.back', 'Zurück');
    return `
            <div class="checklist-topline route-tool-topline">
                <button class="checklist-back-btn" type="button" data-action="home">${label}</button>
            </div>
        `;
  }
  function renderToolEmpty(text) {
    return `<div class="route-tool-empty">${escapeHtml(txPhrase(text))}</div>`;
  }

  // Weather values stay German in the data: weatherRiskRank() scans r.wx for METAR-like
  // codes and the Gemini prompt uses the rows. Only the shown text is translated here.
  function wxShow(value) {
    var text = txPhrase(String(value || ''));
    if (uiLang() === 'de') return text;
    return text.replace(/0\/8 keine relevanten Wolken/g, '0/8 no relevant clouds').replace(/0\/8 kaum Wolken/g, '0/8 hardly any clouds').replace(/ ca\. /g, ' approx. ');
  }
  function missionText(value) {
    var max = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : 560;
    var text = String(value || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
    return Number.isFinite(max) ? text.slice(0, Math.max(0, max)) : text;
  }
  function missionGlobalData() {
    var _md, _md2;
    var md = null;
    try {
      md = typeof currentMissionData !== 'undefined' && currentMissionData && typeof currentMissionData === 'object' ? currentMissionData : null;
    } catch (_) {}
    if (!md && window.currentMissionData && typeof window.currentMissionData === 'object') md = window.currentMissionData;
    var contract = window.activeMissionContract && typeof window.activeMissionContract === 'object' ? window.activeMissionContract : (_md = md) !== null && _md !== void 0 && _md.missionContract && typeof md.missionContract === 'object' ? md.missionContract : null;
    var passenger = window.activePassenger && typeof window.activePassenger === 'object' ? window.activePassenger : (_md2 = md) !== null && _md2 !== void 0 && _md2.passenger && typeof md.passenger === 'object' ? md.passenger : contract !== null && contract !== void 0 && contract.passenger && typeof contract.passenger === 'object' ? contract.passenger : null;
    var freeflightOnly = false;
    try {
      freeflightOnly = typeof window.missionIsFreeflightOnly === 'function' ? !!window.missionIsFreeflightOnly({
        currentMissionData: md,
        activeMissionContract: contract
      }) : false;
    } catch (_) {}
    var accepted = false;
    try {
      accepted = typeof window.isAcceptedOrActiveMissionPresent === 'function' ? !!window.isAcceptedOrActiveMissionPresent() : !!(md && md.sceneAccepted !== false);
    } catch (_) {
      accepted = !!(md && md.sceneAccepted !== false);
    }
    return {
      md,
      contract,
      passenger,
      freeflightOnly,
      accepted,
      exists: !!(md && !freeflightOnly)
    };
  }
  function missionRuntimeText(id) {
    var _document$getElementB;
    var fallback = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : '';
    var text = missionText(((_document$getElementB = document.getElementById(id)) === null || _document$getElementB === void 0 ? void 0 : _document$getElementB.textContent) || '', 360);
    return text || fallback;
  }
  function missionPoiProgress() {
    try {
      if (typeof window.paxVoiceGetPoiMissionProgress === 'function') {
        var progress = window.paxVoiceGetPoiMissionProgress();
        return progress && typeof progress === 'object' ? progress : null;
      }
    } catch (_) {}
    return null;
  }
  function missionRuntimePhaseSnapshot() {
    try {
      if (typeof window.missionRuntimeGetPhaseSnapshot === 'function') {
        var snapshot = window.missionRuntimeGetPhaseSnapshot();
        return snapshot && typeof snapshot === 'object' ? snapshot : null;
      }
    } catch (_) {}
    return null;
  }

  // Tracker-run missions: the tracker's values, identical to the EFB.
  function missionTrackerLiveCondition() {
    try {
      if (typeof window.gaTrackerLiveCondition === 'function') {
        var live = window.gaTrackerLiveCondition();
        return live && typeof live === 'object' ? live : null;
      }
    } catch (_) {}
    return null;
  }
  function missionComfortSummary() {
    var live = missionTrackerLiveCondition();
    if (live) return live.comfort && typeof live.comfort === 'object' ? _objectSpread({}, live.comfort) : null;
    try {
      if (typeof window.paxVoiceGetComfortSummary === 'function') {
        var summary = window.paxVoiceGetComfortSummary();
        return summary && typeof summary === 'object' ? summary : null;
      }
    } catch (_) {}
    return null;
  }
  function missionCargoOutcome() {
    var _outcome$conditionPct, _cargoLive$conditionP;
    var outcome = null;
    try {
      if (typeof window.missionCargoEvaluateOutcome === 'function') {
        var result = window.missionCargoEvaluateOutcome();
        outcome = result && result.status !== 'none' ? result : null;
      }
    } catch (_) {}
    var live = outcome ? missionTrackerLiveCondition() : null;
    if (!live) return outcome;
    var cargoLive = live.cargoLive && typeof live.cargoLive === 'object' ? live.cargoLive : null;
    var conditionPct = live.cargoConditionPct != null && Number.isFinite(Number(live.cargoConditionPct)) ? Number(live.cargoConditionPct) : Math.min(Number((_outcome$conditionPct = outcome.conditionPct) !== null && _outcome$conditionPct !== void 0 ? _outcome$conditionPct : 100), Number((_cargoLive$conditionP = cargoLive === null || cargoLive === void 0 ? void 0 : cargoLive.conditionPct) !== null && _cargoLive$conditionP !== void 0 ? _cargoLive$conditionP : 100));
    var broken = Array.isArray(cargoLive === null || cargoLive === void 0 ? void 0 : cargoLive.requiredBroken) ? cargoLive.requiredBroken : [];
    return _objectSpread(_objectSpread({}, outcome), {}, {
      conditionPct,
      damagedRequired: _toConsumableArray(new Set([].concat(_toConsumableArray(outcome.damagedRequired || []), _toConsumableArray(broken))))
    });
  }
  function missionSurveySpec(data) {
    var _data$md, _data$contract;
    try {
      var _window$missionSurvey;
      if (typeof ((_window$missionSurvey = window.missionSurveyPattern) === null || _window$missionSurvey === void 0 ? void 0 : _window$missionSurvey.getActiveSpec) === 'function') {
        var spec = window.missionSurveyPattern.getActiveSpec(data.md, data.passenger);
        if (spec && typeof spec === 'object') return spec;
      }
    } catch (_) {}
    return ((_data$md = data.md) === null || _data$md === void 0 ? void 0 : _data$md.surveyPattern) || ((_data$contract = data.contract) === null || _data$contract === void 0 ? void 0 : _data$contract.surveyPattern) || null;
  }
  function missionPoiChainSpec(data) {
    var _data$md2, _data$contract2;
    try {
      var _window$missionPoiCha;
      if (typeof ((_window$missionPoiCha = window.missionPoiChainRuntime) === null || _window$missionPoiCha === void 0 ? void 0 : _window$missionPoiCha.getActiveSpec) === 'function') {
        var spec = window.missionPoiChainRuntime.getActiveSpec(data.md, data.passenger);
        if (spec && typeof spec === 'object') return spec;
      }
    } catch (_) {}
    return ((_data$md2 = data.md) === null || _data$md2 === void 0 ? void 0 : _data$md2.poiChain) || ((_data$contract2 = data.contract) === null || _data$contract2 === void 0 ? void 0 : _data$contract2.poiChain) || null;
  }
  function missionTaskDomain(data) {
    var _data$passenger, _data$contract3, _data$md3;
    return String(((_data$passenger = data.passenger) === null || _data$passenger === void 0 ? void 0 : _data$passenger.taskDomain) || ((_data$contract3 = data.contract) === null || _data$contract3 === void 0 ? void 0 : _data$contract3.taskDomain) || ((_data$md3 = data.md) === null || _data$md3 === void 0 ? void 0 : _data$md3.taskDomain) || '').trim().toLowerCase();
  }
  function missionDomainLabel() {
    var domain = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : '';
    var labels = {
      inspection_infra: 'Infrastruktur-Inspektion',
      infra_chain_recon: 'Infrastruktur-Kette',
      mapping_survey: 'Mapping / Survey',
      search_and_rescue: 'Suche und Rettung',
      fire_watch: 'Feuerbeobachtung',
      training: 'Training',
      club_training_basic: 'Basistraining',
      club_training_advanced: 'Aufbautraining',
      sightseeing_tour: 'Sightseeing',
      news_coverage: 'Reportage',
      science_bio: 'Umweltbeobachtung',
      science_geo: 'Geländebeobachtung',
      cargo_fragile: 'Sensible Fracht',
      medical_transfer: 'Medizintransfer',
      animal_transport: 'Tiertransport',
      charter: 'Charter',
      club_utility: 'Vereinsflug'
    };
    return labels[domain] || missionText(domain.replace(/_/g, ' '), 80) || 'Flugauftrag';
  }
  function missionLiveState() {
    var _ref4, _fd$mslFt, _ref5, _fd$gsKts;
    var fd = window.lastLiveFlightData || {};
    var pos = getLiveAircraftPosition(45000);
    var mslFt = Number((_ref4 = (_fd$mslFt = fd.mslFt) !== null && _fd$mslFt !== void 0 ? _fd$mslFt : fd.altFt) !== null && _ref4 !== void 0 ? _ref4 : pos === null || pos === void 0 ? void 0 : pos.altFt);
    var aglFt = Number(fd.aglFt);
    var gsKts = Number((_ref5 = (_fd$gsKts = fd.gsKts) !== null && _fd$gsKts !== void 0 ? _fd$gsKts : fd.gs) !== null && _ref5 !== void 0 ? _ref5 : pos === null || pos === void 0 ? void 0 : pos.gs);
    var onGround = typeof fd.onGround === 'boolean' ? fd.onGround : Number.isFinite(aglFt) && Number.isFinite(gsKts) ? aglFt < 80 && gsKts < 30 : null;
    return {
      pos,
      mslFt: Number.isFinite(mslFt) ? Math.round(mslFt) : null,
      aglFt: Number.isFinite(aglFt) ? Math.round(aglFt) : null,
      gsKts: Number.isFinite(gsKts) ? Math.round(gsKts) : null,
      onGround,
      trackerLive: !!(pos && (window.liveTrackerConnected || window.simModeActive))
    };
  }
  function missionTargetNav(data, live) {
    var _ref6, _data$md$targetLat, _data$md4, _data$md5, _data$contract4, _ref7, _ref8, _data$md$targetLon, _data$md6, _data$md7, _data$md8, _data$contract5;
    var lat = Number((_ref6 = (_data$md$targetLat = (_data$md4 = data.md) === null || _data$md4 === void 0 ? void 0 : _data$md4.targetLat) !== null && _data$md$targetLat !== void 0 ? _data$md$targetLat : (_data$md5 = data.md) === null || _data$md5 === void 0 || (_data$md5 = _data$md5.bush) === null || _data$md5 === void 0 || (_data$md5 = _data$md5.targetRef) === null || _data$md5 === void 0 ? void 0 : _data$md5.lat) !== null && _ref6 !== void 0 ? _ref6 : (_data$contract4 = data.contract) === null || _data$contract4 === void 0 || (_data$contract4 = _data$contract4.bush) === null || _data$contract4 === void 0 || (_data$contract4 = _data$contract4.targetRef) === null || _data$contract4 === void 0 ? void 0 : _data$contract4.lat);
    var lon = Number((_ref7 = (_ref8 = (_data$md$targetLon = (_data$md6 = data.md) === null || _data$md6 === void 0 ? void 0 : _data$md6.targetLon) !== null && _data$md$targetLon !== void 0 ? _data$md$targetLon : (_data$md7 = data.md) === null || _data$md7 === void 0 ? void 0 : _data$md7.targetLng) !== null && _ref8 !== void 0 ? _ref8 : (_data$md8 = data.md) === null || _data$md8 === void 0 || (_data$md8 = _data$md8.bush) === null || _data$md8 === void 0 || (_data$md8 = _data$md8.targetRef) === null || _data$md8 === void 0 ? void 0 : _data$md8.lon) !== null && _ref7 !== void 0 ? _ref7 : (_data$contract5 = data.contract) === null || _data$contract5 === void 0 || (_data$contract5 = _data$contract5.bush) === null || _data$contract5 === void 0 || (_data$contract5 = _data$contract5.targetRef) === null || _data$contract5 === void 0 ? void 0 : _data$contract5.lon);
    if (!live.pos || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    var nav = navBetween(live.pos.lat, live.pos.lon, lat, lon);
    return Number.isFinite(Number(nav === null || nav === void 0 ? void 0 : nav.dist)) ? nav : null;
  }
  function missionTargetName(data) {
    var _data$md9, _data$md0, _data$md1, _data$contract6, _data$md10;
    return missionText(((_data$md9 = data.md) === null || _data$md9 === void 0 ? void 0 : _data$md9.targetName) || ((_data$md0 = data.md) === null || _data$md0 === void 0 ? void 0 : _data$md0.poiName) || ((_data$md1 = data.md) === null || _data$md1 === void 0 || (_data$md1 = _data$md1.bush) === null || _data$md1 === void 0 || (_data$md1 = _data$md1.targetRef) === null || _data$md1 === void 0 ? void 0 : _data$md1.name) || ((_data$contract6 = data.contract) === null || _data$contract6 === void 0 || (_data$contract6 = _data$contract6.bush) === null || _data$contract6 === void 0 || (_data$contract6 = _data$contract6.targetRef) === null || _data$contract6 === void 0 ? void 0 : _data$contract6.name) || ((_data$md10 = data.md) === null || _data$md10 === void 0 ? void 0 : _data$md10.dest) || 'Missionsziel', 120);
  }
  function missionFormatDuration(sec) {
    var value = Math.max(0, Math.round(Number(sec) || 0));
    var min = Math.floor(value / 60);
    var rest = value % 60;
    return `${min}:${String(rest).padStart(2, '0')}`;
  }
  function missionClampPct(value) {
    return Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  }
  function missionProgressRow(label, value, detail) {
    var tone = arguments.length > 3 && arguments[3] !== undefined ? arguments[3] : '';
    var pct = missionClampPct(value);
    return `
            <div class="mission-control-progress-row">
                <div class="mission-control-progress-head">
                    <span>${escapeHtml(label)}</span>
                    <b>${escapeHtml(detail)}</b>
                </div>
                <div class="mission-control-progress-track is-${escapeAttr(tone || (pct >= 100 ? 'good' : 'active'))}">
                    <span style="width:${pct}%"></span>
                </div>
            </div>
        `;
  }
  function missionWorkProgressRows(runtimeSnapshot, progress, cargoOutcome) {
    var _runtimeSnapshot$flag;
    var rows = [];
    var runtimeMetrics = Array.isArray(runtimeSnapshot === null || runtimeSnapshot === void 0 ? void 0 : runtimeSnapshot.workProgress) ? runtimeSnapshot.workProgress : [];
    runtimeMetrics.forEach(metric => {
      var tone = metric.satisfied ? 'good' : progress !== null && progress !== void 0 && progress.aborted ? 'danger' : '';
      if (metric.kind === 'count') {
        var activeText = Number(metric.activePct || 0) > 0 && Number(metric.completed || 0) < Number(metric.total || 0) ? ` · aktueller Abschnitt ${Math.round(Number(metric.activePct))}%` : '';
        rows.push(missionProgressRow(metric.label, metric.percent, `${Math.round(Number(metric.completed || 0))} von ${Math.round(Number(metric.total || 0))} erfolgreich${activeText}`, tone));
      } else if (metric.kind === 'duration') {
        rows.push(missionProgressRow(metric.label, metric.percent, `${missionFormatDuration(metric.completedSec)} / ${missionFormatDuration(metric.requiredSec)}${metric.satisfied ? ' · erfüllt' : ''}`, tone));
      } else if (metric.kind === 'distance') {
        rows.push(missionProgressRow(metric.label, metric.percent, `${Number(metric.completedNm || 0).toFixed(1)} / ${Number(metric.requiredNm || 0).toFixed(1)} NM${metric.satisfied ? ' · erfüllt' : ''}`, tone));
      }
    });
    if ((cargoOutcome === null || cargoOutcome === void 0 ? void 0 : cargoOutcome.requiredTotal) > 0) {
      var cargoHasHardFailure = (cargoOutcome.droppedRequired || []).length > 0 || (cargoOutcome.damagedRequired || []).length > 0;
      rows.push(missionProgressRow('Pflichtmanifest', Number(cargoOutcome.requiredLoaded || 0) / Number(cargoOutcome.requiredTotal || 1) * 100, `${cargoOutcome.requiredLoaded || 0}/${cargoOutcome.requiredTotal} an Bord`, cargoHasHardFailure ? 'danger' : ''));
    }
    if (!rows.length && runtimeSnapshot !== null && runtimeSnapshot !== void 0 && (_runtimeSnapshot$flag = runtimeSnapshot.flags) !== null && _runtimeSnapshot$flag !== void 0 && _runtimeSnapshot$flag.taskSatisfied) {
      rows.push(missionProgressRow('Arbeitsauftrag', 100, 'erfolgreich abgeschlossen', 'good'));
    }
    return rows;
  }
  function missionWorkProgressData(runtimeSnapshot, progress, cargoOutcome) {
    var _runtimeSnapshot$flag2;
    var rows = [];
    var runtimeMetrics = Array.isArray(runtimeSnapshot === null || runtimeSnapshot === void 0 ? void 0 : runtimeSnapshot.workProgress) ? runtimeSnapshot.workProgress : [];
    runtimeMetrics.forEach(metric => {
      var tone = metric.satisfied ? 'good' : progress !== null && progress !== void 0 && progress.aborted ? 'danger' : '';
      if (metric.kind === 'count') {
        var activeText = Number(metric.activePct || 0) > 0 && Number(metric.completed || 0) < Number(metric.total || 0) ? ` · aktueller Abschnitt ${Math.round(Number(metric.activePct))}%` : '';
        rows.push({
          label: metric.label,
          percent: metric.percent,
          detail: `${Math.round(Number(metric.completed || 0))} von ${Math.round(Number(metric.total || 0))} erfolgreich${activeText}`,
          tone
        });
      } else if (metric.kind === 'duration') {
        rows.push({
          label: metric.label,
          percent: metric.percent,
          detail: `${missionFormatDuration(metric.completedSec)} / ${missionFormatDuration(metric.requiredSec)}${metric.satisfied ? ' · erfüllt' : ''}`,
          tone
        });
      } else if (metric.kind === 'distance') {
        rows.push({
          label: metric.label,
          percent: metric.percent,
          detail: `${Number(metric.completedNm || 0).toFixed(1)} / ${Number(metric.requiredNm || 0).toFixed(1)} NM${metric.satisfied ? ' · erfüllt' : ''}`,
          tone
        });
      }
    });
    if ((cargoOutcome === null || cargoOutcome === void 0 ? void 0 : cargoOutcome.requiredTotal) > 0) {
      var cargoHasHardFailure = (cargoOutcome.droppedRequired || []).length > 0 || (cargoOutcome.damagedRequired || []).length > 0;
      rows.push({
        label: 'Pflichtmanifest',
        percent: Number(cargoOutcome.requiredLoaded || 0) / Number(cargoOutcome.requiredTotal || 1) * 100,
        detail: `${cargoOutcome.requiredLoaded || 0}/${cargoOutcome.requiredTotal} an Bord`,
        tone: cargoHasHardFailure ? 'danger' : ''
      });
    }
    if (!rows.length && runtimeSnapshot !== null && runtimeSnapshot !== void 0 && (_runtimeSnapshot$flag2 = runtimeSnapshot.flags) !== null && _runtimeSnapshot$flag2 !== void 0 && _runtimeSnapshot$flag2.taskSatisfied) {
      rows.push({
        label: 'Arbeitsauftrag',
        percent: 100,
        detail: 'erfolgreich abgeschlossen',
        tone: 'good'
      });
    }
    return rows;
  }
  function missionCurrentTask(data, active, progress, live) {
    var _progress$surveyPatte, _progress$poiChain, _window$paxVoiceGetDe, _window;
    var runtimeNext = missionRuntimeText('missionRuntimeNextStep');
    if (runtimeNext) return runtimeNext.replace(/^Nächster Schritt:\s*/i, '');
    if (!data.accepted) return 'Mission im Briefing annehmen';
    if (!active) return 'Mission vorbereiten und starten';
    if (progress !== null && progress !== void 0 && progress.aborted) return 'Sicher landen und Mission mit Abweichung abschließen';
    if (progress !== null && progress !== void 0 && progress.satisfied) return 'Zum vorgesehenen Landeplatz zurückkehren und landen';
    if (progress !== null && progress !== void 0 && (_progress$surveyPatte = progress.surveyPattern) !== null && _progress$surveyPatte !== void 0 && _progress$surveyPatte.startedAt) return 'Offenen Mapping-Sektor im Höhenband sauber abfliegen';
    if (progress !== null && progress !== void 0 && (_progress$poiChain = progress.poiChain) !== null && _progress$poiChain !== void 0 && _progress$poiChain.startedAt) return 'Nächsten markierten Inspektionspunkt anfliegen';
    if (progress !== null && progress !== void 0 && progress.hasSignal && (_window$paxVoiceGetDe = (_window = window).paxVoiceGetDebugState) !== null && _window$paxVoiceGetDe !== void 0 && _window$paxVoiceGetDe.call(_window).poiInRadius) return 'Arbeitsprofil im Zielgebiet halten';
    var target = missionTargetName(data);
    if (live.onGround === true) return `Startfreigabe herstellen und nach ${target} abfliegen`;
    return `${target} anfliegen`;
  }
  function missionPhaseModel(runtimeSnapshot, active) {
    if (runtimeSnapshot && Array.isArray(runtimeSnapshot.stages) && runtimeSnapshot.stages.length) {
      return {
        stages: runtimeSnapshot.stages.map(stage => String((stage === null || stage === void 0 ? void 0 : stage.label) || (stage === null || stage === void 0 ? void 0 : stage.id) || 'Phase')),
        current: Math.max(0, Math.min(runtimeSnapshot.stages.length - 1, Number(runtimeSnapshot.currentIndex || 0)))
      };
    }
    return {
      stages: ['Vorbereitung', 'Reiseflug', 'Ankunft', 'Abschluss'],
      current: active ? 1 : 0
    };
  }
  function missionRequirementRows(data, runtimeSnapshot, progress, surveySpec, chainSpec, live, targetNav, cargoOutcome) {
    var _data$md11, _data$md12, _data$md13, _data$md14, _data$md15, _data$md16, _data$contract7, _data$passenger2, _data$passenger3, _data$passenger4, _data$md17, _data$md18, _data$passenger5;
    var rows = [];
    var target = missionTargetName(data);
    var domain = missionTaskDomain(data);
    var start = missionText(((_data$md11 = data.md) === null || _data$md11 === void 0 ? void 0 : _data$md11.start) || '', 12);
    var dest = missionText(((_data$md12 = data.md) === null || _data$md12 === void 0 ? void 0 : _data$md12.dest) || '', 12);
    var isPoi = !!((_data$md13 = data.md) !== null && _data$md13 !== void 0 && _data$md13.isPOI || (_data$md14 = data.md) !== null && _data$md14 !== void 0 && _data$md14.poiName || (_data$md15 = data.md) !== null && _data$md15 !== void 0 && _data$md15.poiPresentation);
    var requiresReturn = runtimeSnapshot ? !!runtimeSnapshot.requiresReturnHome : !!((_data$md16 = data.md) !== null && _data$md16 !== void 0 && (_data$md16 = _data$md16.bush) !== null && _data$md16 !== void 0 && _data$md16.requiresReturnHome || (_data$contract7 = data.contract) !== null && _data$contract7 !== void 0 && (_data$contract7 = _data$contract7.bush) !== null && _data$contract7 !== void 0 && _data$contract7.requiresReturnHome);
    var altitude = Math.max(0, Number((surveySpec === null || surveySpec === void 0 ? void 0 : surveySpec.targetAltFt) || ((_data$passenger2 = data.passenger) === null || _data$passenger2 === void 0 ? void 0 : _data$passenger2.targetAltFt) || 0));
    var altitudeTolerance = Math.max(0, Number((surveySpec === null || surveySpec === void 0 ? void 0 : surveySpec.altitudeToleranceFt) || 0));
    var radius = Math.max(0, Number(((_data$passenger3 = data.passenger) === null || _data$passenger3 === void 0 ? void 0 : _data$passenger3.targetRadiusNm) || 0));
    var dwellMin = Math.max(0, Number(((_data$passenger4 = data.passenger) === null || _data$passenger4 === void 0 ? void 0 : _data$passenger4.targetDwellMin) || 0));
    var add = function add(label, value) {
      var state = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : '';
      return rows.push({
        label,
        value,
        state
      });
    };
    add('Auftrag', `${missionDomainLabel(domain)} · ${target}`);
    if (start || dest) {
      var routeLabels = isPoi ? [start, target, requiresReturn ? start : ''] : [start, dest || target, requiresReturn && start !== (dest || target) ? start : ''];
      add('Route', routeLabels.filter(Boolean).join(' → '));
    }
    if (radius > 0) {
      var within = Number.isFinite(Number(targetNav === null || targetNav === void 0 ? void 0 : targetNav.dist)) && Number(targetNav.dist) <= radius;
      add('Arbeitsbereich', `Radius ${radius.toFixed(1)} NM${Number.isFinite(Number(targetNav === null || targetNav === void 0 ? void 0 : targetNav.dist)) ? ` · aktuell ${Number(targetNav.dist).toFixed(1)} NM` : ''}`, within ? 'good' : '');
    }
    if (altitude > 0) {
      var deviation = live.mslFt !== null ? live.mslFt - altitude : null;
      var _within = deviation !== null && (altitudeTolerance > 0 ? Math.abs(deviation) <= altitudeTolerance : Math.abs(deviation) <= 150);
      var band = altitudeTolerance > 0 ? ` ±${Math.round(altitudeTolerance)} ft` : '';
      add('Arbeitshöhe', `${Math.round(altitude)} ft MSL${band}${deviation !== null ? ` · ${Math.abs(deviation) <= 50 ? 'im Soll' : `${Math.abs(Math.round(deviation))} ft ${deviation > 0 ? 'zu hoch' : 'zu niedrig'}`}` : ''}`, _within ? 'good' : deviation !== null ? 'warn' : '');
    }
    if (dwellMin > 0 && !surveySpec && !chainSpec) add('Verweilzeit', `${dwellMin} Min. laut Briefing${progress !== null && progress !== void 0 && progress.dwellSec ? ` · ${missionFormatDuration(progress.dwellSec)} erfasst` : ''}`);
    if (surveySpec) {
      var _surveySpec$orbit, _surveySpec$scan, _surveySpec$scan2, _progress$surveyPatte2;
      var surveyLabel = String(surveySpec.type || '').toLowerCase() === 'orbit' ? `${Math.max(1, Number(((_surveySpec$orbit = surveySpec.orbit) === null || _surveySpec$orbit === void 0 ? void 0 : _surveySpec$orbit.requiredTurns) || 3))} vollständige Orbits` : `${Array.isArray((_surveySpec$scan = surveySpec.scan) === null || _surveySpec$scan === void 0 ? void 0 : _surveySpec$scan.lines) ? surveySpec.scan.lines.length : Math.max(1, Number(((_surveySpec$scan2 = surveySpec.scan) === null || _surveySpec$scan2 === void 0 ? void 0 : _surveySpec$scan2.lineCount) || 1))} Mapping-Linien`;
      add('Aufnahmemuster', surveyLabel, progress !== null && progress !== void 0 && (_progress$surveyPatte2 = progress.surveyPattern) !== null && _progress$surveyPatte2 !== void 0 && _progress$surveyPatte2.satisfied ? 'good' : '');
    }
    if (chainSpec) {
      var _progress$poiChain2;
      var total = Array.isArray(chainSpec.points) ? chainSpec.points.filter(point => (point === null || point === void 0 ? void 0 : point.required) !== false).length : 0;
      if (total) add('Inspektionskette', `${total} Pflichtpunkte`, progress !== null && progress !== void 0 && (_progress$poiChain2 = progress.poiChain) !== null && _progress$poiChain2 !== void 0 && _progress$poiChain2.satisfied ? 'good' : '');
    }
    if ((cargoOutcome === null || cargoOutcome === void 0 ? void 0 : cargoOutcome.requiredTotal) > 0) {
      var _cargoOutcome$conditi;
      var cargoHasHardFailure = (cargoOutcome.droppedRequired || []).length > 0 || (cargoOutcome.damagedRequired || []).length > 0;
      var cargoState = cargoHasHardFailure ? 'danger' : Number(cargoOutcome.requiredLoaded || 0) < Number(cargoOutcome.requiredTotal || 0) ? 'warn' : 'good';
      add('Pflichtladung', `${cargoOutcome.requiredLoaded || 0}/${cargoOutcome.requiredTotal} an Bord · Zustand ${(_cargoOutcome$conditi = cargoOutcome.conditionPct) !== null && _cargoOutcome$conditi !== void 0 ? _cargoOutcome$conditi : 100}%`, cargoState);
    }
    var temporal = ((_data$md17 = data.md) === null || _data$md17 === void 0 ? void 0 : _data$md17.missionTemporalContext) || ((_data$md18 = data.md) === null || _data$md18 === void 0 || (_data$md18 = _data$md18.followUpProspect) === null || _data$md18 === void 0 ? void 0 : _data$md18.temporalContext) || ((_data$passenger5 = data.passenger) === null || _data$passenger5 === void 0 ? void 0 : _data$passenger5.missionTemporalContext);
    var stayText = missionText((temporal === null || temporal === void 0 ? void 0 : temporal.stayText) || '', 100);
    if (stayText) add('Zeitkontext', stayText);
    return rows;
  }
  function missionFeedbackItems(data, progress, comfort, cargoOutcome, live, targetNav, surveySpec, active) {
    var _data$passenger6, _data$passenger7;
    var items = [];
    var altitude = Math.max(0, Number((surveySpec === null || surveySpec === void 0 ? void 0 : surveySpec.targetAltFt) || ((_data$passenger6 = data.passenger) === null || _data$passenger6 === void 0 ? void 0 : _data$passenger6.targetAltFt) || 0));
    var tolerance = Math.max(150, Number((surveySpec === null || surveySpec === void 0 ? void 0 : surveySpec.altitudeToleranceFt) || 300));
    var radius = Math.max(0, Number(((_data$passenger7 = data.passenger) === null || _data$passenger7 === void 0 ? void 0 : _data$passenger7.targetRadiusNm) || 0));
    var inWorkArea = radius > 0 && Number.isFinite(Number(targetNav === null || targetNav === void 0 ? void 0 : targetNav.dist)) && Number(targetNav.dist) <= radius;
    if (progress !== null && progress !== void 0 && progress.aborted) items.push({
      tone: 'danger',
      text: 'Der Arbeitsauftrag wurde als fehlgeschlagen markiert. Sicher landen; das Debriefing erklärt die Abweichung.'
    });
    if (inWorkArea && altitude > 0 && live.mslFt !== null && Math.abs(live.mslFt - altitude) > tolerance) {
      var diff = live.mslFt - altitude;
      items.push({
        tone: 'warn',
        text: `Die Arbeitshöhe passt noch nicht: ${Math.abs(Math.round(diff))} ft ${diff > 0 ? 'zu hoch' : 'zu niedrig'}. In dieser Lage zählt die Arbeitszeit nicht zuverlässig weiter.`
      });
    }
    if (Number((progress === null || progress === void 0 ? void 0 : progress.attempts) || 0) > 0) {
      items.push({
        tone: 'warn',
        text: `${Math.round(Number(progress.attempts))} Missionshinweis${Number(progress.attempts) === 1 ? '' : 'e'} wurden bereits ausgelöst. Profil jetzt stabilisieren.`
      });
    }
    var cargoProblems = [].concat(_toConsumableArray((cargoOutcome === null || cargoOutcome === void 0 ? void 0 : cargoOutcome.droppedRequired) || []), _toConsumableArray((cargoOutcome === null || cargoOutcome === void 0 ? void 0 : cargoOutcome.damagedRequired) || [])).filter(Boolean);
    if (cargoProblems.length) items.push({
      tone: 'danger',
      text: `Pflichtladung kritisch: ${cargoProblems.join(', ')}.`
    });else if (((cargoOutcome === null || cargoOutcome === void 0 ? void 0 : cargoOutcome.missingRequired) || []).length) {
      var missing = (cargoOutcome.missingRequired || []).filter(Boolean);
      items.push({
        tone: active ? 'danger' : 'warn',
        text: `${active ? 'Pflichtladung fehlt an Bord' : 'Vor dem Start noch laden'}: ${missing.join(', ')}.`
      });
    } else if (cargoOutcome && Number(cargoOutcome.conditionPct) < 75) items.push({
      tone: 'warn',
      text: `Die Ladung hat Belastung abbekommen und liegt nur noch bei ${Math.round(Number(cargoOutcome.conditionPct))}%. Ruhiger weiterfliegen.`
    });
    if (comfort && Number(comfort.pilotSevere || 0) > 0) {
      items.push({
        tone: 'danger',
        text: `${comfort.pilotSevere} harte${Number(comfort.pilotSevere) === 1 ? 's' : ''} Flugereignis${Number(comfort.pilotSevere) === 1 ? '' : 'se'} hat den Pax-Komfort deutlich belastet.`
      });
    } else if (comfort && Number(comfort.pilotEvents || 0) > 0) {
      items.push({
        tone: 'warn',
        text: `Der Passagier hat ${comfort.pilotEvents} auffällige Flugbewegung${Number(comfort.pilotEvents) === 1 ? '' : 'en'} registriert. Ruhige Kurven und Sinkraten helfen.`
      });
    }
    if (comfort && Number(comfort.weatherEvents || 0) > 0) {
      items.push({
        tone: 'info',
        text: `Das Wetter war spürbar (${comfort.weatherEvents} Ereignis${Number(comfort.weatherEvents) === 1 ? '' : 'se'}), wird aber nicht als Pilotenfehler gewertet.`
      });
    }
    if (!items.length) items.push({
      tone: 'good',
      text: 'Der Auftrag läuft sauber. Keine kritische Abweichung erkannt.'
    });
    return items.slice(0, 4);
  }
  function missionHomeSummary() {
    var _window$gaChecklistHo7;
    if ((_window$gaChecklistHo7 = window.gaChecklistHost) !== null && _window$gaChecklistHo7 !== void 0 && _window$gaChecklistHo7.missionSummary) return window.gaChecklistHost.missionSummary();
    var data = missionGlobalData();
    var trips = 0;
    try {
      var _window$gaCompanionTr, _window$gaCompanionTr2;
      trips = ((_window$gaCompanionTr = window.gaCompanionTripOffers) === null || _window$gaCompanionTr === void 0 || (_window$gaCompanionTr2 = _window$gaCompanionTr.items) === null || _window$gaCompanionTr2 === void 0 ? void 0 : _window$gaCompanionTr2.call(_window$gaCompanionTr).length) || 0;
    } catch (_) {
      trips = 0;
    }
    if (!data.exists) return trips ? tx('cl.mission.tripsWaiting', 'Keine aktive Mission · {count} Ausflug geplant', {
      count: trips
    }) : 'Keine aktive Mission';
    var runtimeSnapshot = missionRuntimePhaseSnapshot();
    var active = runtimeSnapshot ? !!runtimeSnapshot.active : typeof window.missionRuntimeIsActive === 'function' && window.missionRuntimeIsActive();
    var next = missionRuntimeText('missionRuntimeNextStep');
    if (next) return next.replace(/^Nächster Schritt:\s*/i, '').slice(0, 88);
    if (!data.accepted) return 'Entwurf · im Briefing annehmen';
    return active ? `${missionDomainLabel(missionTaskDomain(data))} läuft` : 'Mission liegt bereit';
  }

  // Mission Control plus geplante Ausflüge mit dem Freiflug-Passagier (companion-trip-offers.js, nur Web;
  // Feldtest v732: raus aus dem schwebenden Banner der Missionsanfragen).
  function renderMissionView() {
    renderMissionTool();
    var section = null;
    try {
      section = window.gaCompanionTripOffers && window.gaCompanionTripOffers.renderSection ? window.gaCompanionTripOffers.renderSection() : null;
    } catch (_) {
      section = null;
    }
    if (section) bodyEl.appendChild(section);
  }
  function renderMissionTool() {
    var _window$gaChecklistHo8, _window$gaTrackerExec, _window$GAMissionCont, _data$md19, _data$md20, _data$md21, _data$md22, _data$md23, _data$md24, _data$contract8, _cargoOutcome$conditi2, _data$passenger8;
    setTitle('Mission Control');
    var data = missionGlobalData();
    if ((_window$gaChecklistHo8 = window.gaChecklistHost) !== null && _window$gaChecklistHo8 !== void 0 && _window$gaChecklistHo8.missionView && window.GAMissionControlUiCore) {
      var view = window.gaChecklistHost.missionView();
      if (view) {
        var _window$gaTrackerMiss, _window2, _window$gaTrackerInte, _window3, _window$gaMissionCont, _window$gaMissionCont2;
        bodyEl.innerHTML = toolTopline('mission') + window.GAMissionControlUiCore.render(view, {
          storyExpanded: state.missionStoryExpanded,
          control: window.gaTrackerExecutionControl,
          interrupted: ((_window$gaTrackerMiss = (_window2 = window).gaTrackerMissionInterrupted) === null || _window$gaTrackerMiss === void 0 ? void 0 : _window$gaTrackerMiss.call(_window2)) === true,
          interruption: ((_window$gaTrackerInte = (_window3 = window).gaTrackerInterruptionModel) === null || _window$gaTrackerInte === void 0 ? void 0 : _window$gaTrackerInte.call(_window3)) || null,
          intentPending: window.gaMissionControlIntentPending === true,
          intentStatus: ((_window$gaMissionCont = window.gaMissionControlIntentStatus) === null || _window$gaMissionCont === void 0 ? void 0 : _window$gaMissionCont.text) || '',
          intentTone: ((_window$gaMissionCont2 = window.gaMissionControlIntentStatus) === null || _window$gaMissionCont2 === void 0 ? void 0 : _window$gaMissionCont2.tone) || ''
        });
        return;
      }
    }
    if (!data.exists) {
      bodyEl.innerHTML = `
                ${toolTopline('mission')}
                <div class="mission-control-empty">
                    <span aria-hidden="true">🎯</span>
                    <b>Keine aktive Mission</b>
                    <p>Nach dem Annehmen eines Auftrags erscheinen hier Aufgabe, Bedingungen, Live-Fortschritt, Pax-Stimmung und Ladungszustand.</p>
                </div>
            `;
      return;
    }
    var sharedView = typeof window.gaGetEfbMissionViewSnapshot === 'function' ? window.gaGetEfbMissionViewSnapshot() : null;
    if (sharedView && ((_window$gaTrackerExec = window.gaTrackerExecutionControl) === null || _window$gaTrackerExec === void 0 ? void 0 : _window$gaTrackerExec.executionAuthority) === 'tracker' && typeof ((_window$GAMissionCont = window.GAMissionControlUiCore) === null || _window$GAMissionCont === void 0 ? void 0 : _window$GAMissionCont.render) === 'function') {
      var _window$gaTrackerMiss2, _window4, _window$gaTrackerInte2, _window5, _window$gaMissionCont3, _window$gaMissionCont4;
      bodyEl.innerHTML = `${toolTopline('mission')}${window.GAMissionControlUiCore.render(sharedView, {
        storyExpanded: state.missionStoryExpanded,
        control: window.gaTrackerExecutionControl || null,
        interrupted: ((_window$gaTrackerMiss2 = (_window4 = window).gaTrackerMissionInterrupted) === null || _window$gaTrackerMiss2 === void 0 ? void 0 : _window$gaTrackerMiss2.call(_window4)) === true,
        interruption: ((_window$gaTrackerInte2 = (_window5 = window).gaTrackerInterruptionModel) === null || _window$gaTrackerInte2 === void 0 ? void 0 : _window$gaTrackerInte2.call(_window5)) || null,
        intentPending: window.gaMissionControlIntentPending === true,
        intentStatus: ((_window$gaMissionCont3 = window.gaMissionControlIntentStatus) === null || _window$gaMissionCont3 === void 0 ? void 0 : _window$gaMissionCont3.text) || '',
        intentTone: ((_window$gaMissionCont4 = window.gaMissionControlIntentStatus) === null || _window$gaMissionCont4 === void 0 ? void 0 : _window$gaMissionCont4.tone) || ''
      })}`;
      return;
    }
    var runtimeSnapshot = missionRuntimePhaseSnapshot();
    var active = runtimeSnapshot ? !!runtimeSnapshot.active : typeof window.missionRuntimeIsActive === 'function' && window.missionRuntimeIsActive();
    var progress = missionPoiProgress();
    var comfort = missionComfortSummary();
    var cargoOutcome = missionCargoOutcome();
    var live = missionLiveState();
    var targetNav = missionTargetNav(data, live);
    var surveySpec = missionSurveySpec(data);
    var chainSpec = missionPoiChainSpec(data);
    var title = missionText(((_data$md19 = data.md) === null || _data$md19 === void 0 ? void 0 : _data$md19.missionTitle) || ((_data$md20 = data.md) === null || _data$md20 === void 0 ? void 0 : _data$md20.mission) || ((_data$md21 = data.md) === null || _data$md21 === void 0 ? void 0 : _data$md21.title) || 'Aktive Mission', 150);
    var story = missionText(((_data$md22 = data.md) === null || _data$md22 === void 0 ? void 0 : _data$md22.missionStory) || ((_data$md23 = data.md) === null || _data$md23 === void 0 ? void 0 : _data$md23.story) || ((_data$md24 = data.md) === null || _data$md24 === void 0 ? void 0 : _data$md24.s) || ((_data$contract8 = data.contract) === null || _data$contract8 === void 0 ? void 0 : _data$contract8.summary) || '', Infinity);
    var runtimeStatus = missionRuntimeText('missionRuntimeStatus', active ? 'Mission aktiv' : data.accepted ? 'Mission liegt bereit' : 'Missionsentwurf');
    var runtimeDetail = missionRuntimeText('missionRuntimeDetail', data.accepted ? 'Missionsdaten geladen.' : 'Mission muss noch angenommen werden.');
    var storyText = story || runtimeDetail;
    var storyExpandable = storyText.length > 160;
    var currentTask = (runtimeSnapshot === null || runtimeSnapshot === void 0 ? void 0 : runtimeSnapshot.nextStep) || missionCurrentTask(data, active, progress, live);
    var phase = missionPhaseModel(runtimeSnapshot, active);
    var progressRows = missionWorkProgressRows(runtimeSnapshot, progress, cargoOutcome);
    var requirements = missionRequirementRows(data, runtimeSnapshot, progress, surveySpec, chainSpec, live, targetNav, cargoOutcome);
    var feedback = missionFeedbackItems(data, progress, comfort, cargoOutcome, live, targetNav, surveySpec, active);
    var cargoHasHardFailure = ((cargoOutcome === null || cargoOutcome === void 0 ? void 0 : cargoOutcome.droppedRequired) || []).length > 0 || ((cargoOutcome === null || cargoOutcome === void 0 ? void 0 : cargoOutcome.damagedRequired) || []).length > 0;
    var taskTone = progress !== null && progress !== void 0 && progress.aborted || active && cargoHasHardFailure ? 'danger' : progress !== null && progress !== void 0 && progress.satisfied ? 'good' : 'active';
    var targetLine = Number.isFinite(Number(targetNav === null || targetNav === void 0 ? void 0 : targetNav.dist)) ? `${Number(targetNav.dist).toFixed(1)} NM · ${String(Math.round(Number(targetNav.brng) || 0)).padStart(3, '0')}°` : live.trackerLive ? 'Zielposition offen' : 'Tracker wartet';
    var altitudeLine = live.mslFt !== null ? `${live.mslFt.toLocaleString('de-DE')} ft MSL` : 'Keine Live-Höhe';
    var comfortScore = comfort ? missionClampPct(comfort.comfortScore) : null;
    var comfortTone = comfortScore === null ? 'muted' : comfortScore >= 72 ? 'good' : comfortScore >= 55 ? 'warn' : 'danger';
    var cargoCondition = cargoOutcome ? missionClampPct((_cargoOutcome$conditi2 = cargoOutcome.conditionPct) !== null && _cargoOutcome$conditi2 !== void 0 ? _cargoOutcome$conditi2 : 100) : null;
    var cargoTone = cargoCondition === null ? 'muted' : cargoHasHardFailure || cargoCondition <= 35 ? 'danger' : Number((cargoOutcome === null || cargoOutcome === void 0 ? void 0 : cargoOutcome.requiredLoaded) || 0) < Number((cargoOutcome === null || cargoOutcome === void 0 ? void 0 : cargoOutcome.requiredTotal) || 0) || cargoCondition < 75 ? 'warn' : 'good';
    var phaseHtml = phase.stages.map((label, index) => `
            <div class="mission-control-phase ${index < phase.current ? 'is-done' : ''} ${index === phase.current ? 'is-current' : ''}">
                <span>${index < phase.current ? '✓' : index + 1}</span>
                <b>${escapeHtml(label)}</b>
            </div>
        `).join('');
    var requirementHtml = requirements.map(row => `
            <div class="mission-control-requirement is-${escapeAttr(row.state || 'neutral')}">
                <span>${escapeHtml(row.label)}</span>
                <b>${escapeHtml(row.value)}</b>
            </div>
        `).join('');
    var feedbackHtml = feedback.map(item => `
            <div class="mission-control-feedback is-${escapeAttr(item.tone)}">
                <span aria-hidden="true">${item.tone === 'danger' ? '!' : item.tone === 'warn' ? '△' : item.tone === 'good' ? '✓' : 'i'}</span>
                <p>${escapeHtml(item.text)}</p>
            </div>
        `).join('');
    bodyEl.innerHTML = `
            ${toolTopline('mission')}
            <section class="mission-control-hero is-${escapeAttr(taskTone)}">
                <div class="mission-control-hero-top">
                    <span class="mission-control-live ${live.trackerLive ? 'is-live' : ''}">${live.trackerLive ? '● LIVE' : '○ STANDBY'}</span>
                    <span>${escapeHtml(runtimeStatus)}</span>
                </div>
                <h3>${escapeHtml(title)}</h3>
                <div class="mission-control-story ${storyExpandable ? state.missionStoryExpanded ? 'is-expanded' : 'is-collapsed' : 'is-static'}">
                    <p id="missionControlStory">${escapeHtml(storyText)}</p>
                    ${storyExpandable ? `
                        <button class="mission-control-story-toggle" type="button" data-action="toggle-mission-story" aria-controls="missionControlStory" aria-expanded="${state.missionStoryExpanded ? 'true' : 'false'}">
                            <span>${state.missionStoryExpanded ? 'Missionstext einklappen' : 'Gesamten Missionstext lesen'}</span>
                            <b aria-hidden="true">${state.missionStoryExpanded ? '⌃' : '⌄'}</b>
                        </button>
                    ` : ''}
                </div>
            </section>
            <section class="mission-control-order is-${escapeAttr(taskTone)}">
                <div class="mission-control-section-kicker">AKTUELLER AUFTRAG</div>
                <div class="mission-control-order-text">${escapeHtml(currentTask)}</div>
                <div class="mission-control-order-detail">${escapeHtml(runtimeDetail)}</div>
            </section>
            <section class="mission-control-card">
                <div class="mission-control-section-kicker">MISSIONSVERLAUF</div>
                <div class="mission-control-phase-rail">${phaseHtml}</div>
            </section>
            <div class="mission-control-metrics">
                <div class="mission-control-metric">
                    <span>ZIEL</span>
                    <b>${escapeHtml(targetLine)}</b>
                    <small>${escapeHtml(missionTargetName(data))}</small>
                </div>
                <div class="mission-control-metric">
                    <span>FLUGHÖHE</span>
                    <b>${escapeHtml(altitudeLine)}</b>
                    <small>${live.aglFt !== null ? `${live.aglFt.toLocaleString('de-DE')} ft AGL` : live.gsKts !== null ? `${live.gsKts} kt GS` : 'Live-Daten offen'}</small>
                </div>
            </div>
            ${progressRows.length ? `
                <section class="mission-control-card">
                    <div class="mission-control-section-kicker">LIVE-FORTSCHRITT</div>
                    ${progressRows.join('')}
                </section>
            ` : ''}
            <section class="mission-control-card">
                <div class="mission-control-section-kicker">BEDINGUNGEN</div>
                <div class="mission-control-requirements">${requirementHtml}</div>
            </section>
            <div class="mission-control-condition-grid">
                <section class="mission-control-condition is-${escapeAttr(comfortTone)}">
                    <span>PAX-STIMMUNG</span>
                    <strong>${comfortScore === null ? '—' : `${comfortScore}%`}</strong>
                    <b>${escapeHtml((comfort === null || comfort === void 0 ? void 0 : comfort.mood) || (data.passenger ? 'Noch ohne Wertung' : 'Kein Pax an Bord'))}</b>
                    <small>${comfort ? `${comfort.pilotEvents || 0} Pilot · ${comfort.weatherEvents || 0} Wetter` : ((_data$passenger8 = data.passenger) === null || _data$passenger8 === void 0 ? void 0 : _data$passenger8.role) || 'Unbegleiteter Auftrag'}</small>
                </section>
                <section class="mission-control-condition is-${escapeAttr(cargoTone)}">
                    <span>LADUNGSZUSTAND</span>
                    <strong>${cargoCondition === null ? '—' : `${cargoCondition}%`}</strong>
                    <b>${cargoOutcome ? cargoHasHardFailure ? 'kritisch' : Number(cargoOutcome.requiredLoaded || 0) < Number(cargoOutcome.requiredTotal || 0) ? 'noch offen' : 'gesichert' : 'Keine Ladung'}</b>
                    <small>${cargoOutcome ? `${cargoOutcome.loadedWeightLbs || 0}/${cargoOutcome.totalWeightLbs || 0} lbs erfasst` : cargoHomeSummary()}</small>
                </section>
            </div>
            <section class="mission-control-card">
                <div class="mission-control-section-kicker">LAGEBERICHT</div>
                <div class="mission-control-feedback-list">${feedbackHtml}</div>
            </section>
            <div class="mission-control-updated">Stand ${new Date().toLocaleTimeString('de-DE', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })} · aktualisiert sich automatisch</div>
        `;
  }
  window.gaGetEfbMissionViewSnapshot = function () {
    var _data$md25, _data$md26, _data$md27, _data$md28, _data$md29, _data$md30, _data$contract9, _cargoOutcome$conditi3, _data$md31, _data$md32, _data$passenger9;
    var data = missionGlobalData();
    if (!data.exists) return null;
    var runtimeSnapshot = missionRuntimePhaseSnapshot();
    var active = runtimeSnapshot ? !!runtimeSnapshot.active : typeof window.missionRuntimeIsActive === 'function' && window.missionRuntimeIsActive();
    var progress = missionPoiProgress();
    var comfort = missionComfortSummary();
    var cargoOutcome = missionCargoOutcome();
    var live = missionLiveState();
    var targetNav = missionTargetNav(data, live);
    var surveySpec = missionSurveySpec(data);
    var chainSpec = missionPoiChainSpec(data);
    var title = missionText(((_data$md25 = data.md) === null || _data$md25 === void 0 ? void 0 : _data$md25.missionTitle) || ((_data$md26 = data.md) === null || _data$md26 === void 0 ? void 0 : _data$md26.mission) || ((_data$md27 = data.md) === null || _data$md27 === void 0 ? void 0 : _data$md27.title) || 'Aktive Mission', 150);
    var story = missionText(((_data$md28 = data.md) === null || _data$md28 === void 0 ? void 0 : _data$md28.missionStory) || ((_data$md29 = data.md) === null || _data$md29 === void 0 ? void 0 : _data$md29.story) || ((_data$md30 = data.md) === null || _data$md30 === void 0 ? void 0 : _data$md30.s) || ((_data$contract9 = data.contract) === null || _data$contract9 === void 0 ? void 0 : _data$contract9.summary) || '', Infinity);
    var runtimeStatus = missionRuntimeText('missionRuntimeStatus', active ? 'Mission aktiv' : data.accepted ? 'Mission liegt bereit' : 'Missionsentwurf');
    var runtimeDetail = missionRuntimeText('missionRuntimeDetail', data.accepted ? 'Missionsdaten geladen.' : 'Mission muss noch angenommen werden.');
    var currentTask = (runtimeSnapshot === null || runtimeSnapshot === void 0 ? void 0 : runtimeSnapshot.nextStep) || missionCurrentTask(data, active, progress, live);
    var phase = missionPhaseModel(runtimeSnapshot, active);
    var requirements = missionRequirementRows(data, runtimeSnapshot, progress, surveySpec, chainSpec, live, targetNav, cargoOutcome);
    var feedback = missionFeedbackItems(data, progress, comfort, cargoOutcome, live, targetNav, surveySpec, active);
    var cargoHasHardFailure = ((cargoOutcome === null || cargoOutcome === void 0 ? void 0 : cargoOutcome.droppedRequired) || []).length > 0 || ((cargoOutcome === null || cargoOutcome === void 0 ? void 0 : cargoOutcome.damagedRequired) || []).length > 0;
    var taskTone = progress !== null && progress !== void 0 && progress.aborted || active && cargoHasHardFailure ? 'danger' : progress !== null && progress !== void 0 && progress.satisfied ? 'good' : 'active';
    var comfortScore = comfort ? missionClampPct(comfort.comfortScore) : null;
    var comfortTone = comfortScore === null ? 'muted' : comfortScore >= 72 ? 'good' : comfortScore >= 55 ? 'warn' : 'danger';
    var cargoCondition = cargoOutcome ? missionClampPct((_cargoOutcome$conditi3 = cargoOutcome.conditionPct) !== null && _cargoOutcome$conditi3 !== void 0 ? _cargoOutcome$conditi3 : 100) : null;
    var cargoTone = cargoCondition === null ? 'muted' : cargoHasHardFailure || cargoCondition <= 35 ? 'danger' : Number((cargoOutcome === null || cargoOutcome === void 0 ? void 0 : cargoOutcome.requiredLoaded) || 0) < Number((cargoOutcome === null || cargoOutcome === void 0 ? void 0 : cargoOutcome.requiredTotal) || 0) || cargoCondition < 75 ? 'warn' : 'good';
    var domain = missionTaskDomain(data);
    var route = [missionText(((_data$md31 = data.md) === null || _data$md31 === void 0 ? void 0 : _data$md31.start) || '', 12), missionText(((_data$md32 = data.md) === null || _data$md32 === void 0 ? void 0 : _data$md32.dest) || '', 12)].filter(Boolean).join(' -> ');
    return {
      schema: 'ga.efb-mission-view.v1',
      version: 1,
      capturedAt: Date.now(),
      title,
      story,
      status: runtimeStatus,
      detail: runtimeDetail,
      currentTask,
      taskTone,
      active,
      domain,
      domainLabel: missionDomainLabel(domain),
      phase: {
        current: phase.current,
        stages: phase.stages.map((label, index) => ({
          id: `phase-${index + 1}`,
          label
        }))
      },
      target: {
        name: missionTargetName(data),
        distanceNm: Number.isFinite(Number(targetNav === null || targetNav === void 0 ? void 0 : targetNav.dist)) ? Number(targetNav.dist) : null,
        bearingDeg: Number.isFinite(Number(targetNav === null || targetNav === void 0 ? void 0 : targetNav.brng)) ? Number(targetNav.brng) : null,
        route
      },
      flight: live,
      progress: missionWorkProgressData(runtimeSnapshot, progress, cargoOutcome),
      requirements,
      feedback,
      comfort: {
        available: !!comfort,
        score: comfortScore,
        tone: comfortTone,
        state: (comfort === null || comfort === void 0 ? void 0 : comfort.mood) || (data.passenger ? 'Noch ohne Wertung' : 'Kein Pax an Bord'),
        detail: comfort ? `${comfort.pilotEvents || 0} Pilot · ${comfort.weatherEvents || 0} Wetter` : ((_data$passenger9 = data.passenger) === null || _data$passenger9 === void 0 ? void 0 : _data$passenger9.role) || 'Unbegleiteter Auftrag'
      },
      cargo: {
        available: !!cargoOutcome,
        conditionPct: cargoCondition,
        tone: cargoTone,
        state: cargoOutcome ? cargoHasHardFailure ? 'kritisch' : Number(cargoOutcome.requiredLoaded || 0) < Number(cargoOutcome.requiredTotal || 0) ? 'noch offen' : 'gesichert' : 'Keine Ladung',
        detail: cargoOutcome ? `${cargoOutcome.loadedWeightLbs || 0}/${cargoOutcome.totalWeightLbs || 0} lbs erfasst` : cargoHomeSummary(),
        requiredLoaded: Number((cargoOutcome === null || cargoOutcome === void 0 ? void 0 : cargoOutcome.requiredLoaded) || 0),
        requiredTotal: Number((cargoOutcome === null || cargoOutcome === void 0 ? void 0 : cargoOutcome.requiredTotal) || 0)
      }
    };
  };
  function cargoManifestSnapshot() {
    try {
      if (typeof window.missionCargoGetManifestSnapshot === 'function') return window.missionCargoGetManifestSnapshot();
    } catch (_) {}
    try {
      var _window$activeMission;
      var md = typeof currentMissionData !== 'undefined' && currentMissionData ? currentMissionData : null;
      return (md === null || md === void 0 ? void 0 : md.cargoManifest) || ((_window$activeMission = window.activeMissionContract) === null || _window$activeMission === void 0 ? void 0 : _window$activeMission.cargoManifest) || null;
    } catch (_) {
      return null;
    }
  }
  function cargoItems() {
    var manifest = cargoManifestSnapshot();
    return Array.isArray(manifest === null || manifest === void 0 ? void 0 : manifest.items) ? manifest.items : [];
  }
  function cargoHomeSummary() {
    var items = cargoItems();
    if (!items.length) return 'Keine aktive Missionsladung';
    var loaded = items.filter(item => item.status === 'loaded').length;
    var open = items.filter(item => item.status === 'pending').length;
    var dropped = items.filter(item => item.status === 'dropped').length;
    return `${loaded} geladen · ${open} offen${dropped ? ` · ${dropped} abgeworfen` : ''}`;
  }
  function cargoPayloadSnapshot() {
    var _window$aircraftPaylo;
    var snap = (_window$aircraftPaylo = window.aircraftPayloadStatus) === null || _window$aircraftPaylo === void 0 ? void 0 : _window$aircraftPaylo.snapshot;
    if (snap && typeof snap === 'object') return snap;
    var fd = window.lastLiveFlightData || {};
    if (!fd || typeof fd !== 'object') return null;
    if (!Number.isFinite(Number(fd.totalWeightLbs)) && !Number.isFinite(Number(fd.payloadWeightLbs)) && !Number.isFinite(Number(fd.fuelWeightLbs))) return null;
    return {
      totalWeightLbs: Number(fd.totalWeightLbs),
      emptyWeightLbs: Number(fd.emptyWeightLbs),
      payloadWeightLbs: Number(fd.payloadWeightLbs),
      fuelWeightLbs: Number(fd.fuelWeightLbs),
      payloadStationCount: Number(fd.payloadStationCount),
      stations: []
    };
  }
  function cargoPayloadRequest() {
    var _window$aircraftPaylo2, _window$aircraftPaylo3;
    var force = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : false;
    if (state.cargoPayloadLoading) return 'busy';
    if (typeof window.trackerPayloadGet !== 'function') return 'unsupported';
    if (!window.liveTrackerConnected) return 'tracker_offline';
    if (window.simModeActive) return 'sim_mode';
    var fd = window.lastLiveFlightData || {};
    if (Number(fd === null || fd === void 0 ? void 0 : fd.simRunning) === 0) return 'sim_offline';
    var ageMs = Date.now() - Number(((_window$aircraftPaylo2 = window.aircraftPayloadStatus) === null || _window$aircraftPaylo2 === void 0 ? void 0 : _window$aircraftPaylo2.lastSnapshotAt) || 0);
    if (!force && ageMs >= 0 && ageMs < 5000 && (_window$aircraftPaylo3 = window.aircraftPayloadStatus) !== null && _window$aircraftPaylo3 !== void 0 && _window$aircraftPaylo3.snapshot) return 'cached';
    state.cargoPayloadLoading = true;
    state.cargoPayloadRequestedAt = Date.now();
    Promise.resolve(window.trackerPayloadGet({
      maxStations: 12,
      timeoutMs: 12000
    })).catch(() => null).finally(() => {
      state.cargoPayloadLoading = false;
      if (state.view === 'cargo') render();
    });
    return 'started';
  }
  function cargoPayloadSummaryHtml() {
    var snap = cargoPayloadSnapshot();
    if (!snap) {
      var _window$aircraftPaylo4;
      var err = String(((_window$aircraftPaylo4 = window.aircraftPayloadStatus) === null || _window$aircraftPaylo4 === void 0 ? void 0 : _window$aircraftPaylo4.error) || '').trim();
      var fd = window.lastLiveFlightData || {};
      var waiting = state.cargoPayloadLoading;
      var msg = 'Sim-Gewichte: keine Daten.';
      if (!window.liveTrackerConnected) msg = 'Sim-Gewichte: Tracker nicht verbunden.';else if (window.simModeActive) msg = 'Sim-Gewichte: im Sim-Mode deaktiviert.';else if (Number(fd === null || fd === void 0 ? void 0 : fd.simRunning) === 0) msg = 'Sim-Gewichte: Simulator liefert keine Live-Daten.';else if (waiting) msg = 'Sim-Gewichte werden abgerufen ...';else if (err) msg = `Sim-Gewichte: Abruf fehlgeschlagen (${err}).`;else if (state.cargoPayloadRequestedAt > 0 && Date.now() - state.cargoPayloadRequestedAt > 14000) msg = 'Sim-Gewichte: Abruf abgelaufen.';
      return `<div class="route-tool-empty">${escapeHtml(msg)}</div>`;
    }
    var total = Number(snap.totalWeightLbs);
    var empty = Number(snap.emptyWeightLbs);
    var payload = Number(snap.payloadWeightLbs);
    var fuel = Number(snap.fuelWeightLbs);
    var stationCount = Math.max(0, Math.round(Number(snap.payloadStationCount) || 0));
    var stations = Array.isArray(snap.stations) ? snap.stations : [];
    var stationLine = stations.length ? stations.map(row => `S${Math.round(Number(row === null || row === void 0 ? void 0 : row.index) || 0)}:${Math.round(Number(row === null || row === void 0 ? void 0 : row.weightLbs) || 0)}lbs`).join(' · ') : '-';
    return `
            <div class="cargo-tool-summary">
                Sim: Total ${Number.isFinite(total) ? Math.round(total) : '-'} lbs · Leer ${Number.isFinite(empty) ? Math.round(empty) : '-'} lbs · Fuel ${Number.isFinite(fuel) ? Math.round(fuel) : '-'} lbs · Payload ${Number.isFinite(payload) ? Math.round(payload) : '-'} lbs
            </div>
            <div class="cargo-tool-summary">Stationen: ${stationCount || '-'} · ${escapeHtml(stationLine)}</div>
        `;
  }
  function cargoStatusLabel(item) {
    if (item.status === 'loaded') return 'geladen';
    if (item.status === 'unloaded') return 'ausgeladen';
    if (item.status === 'dropped') return 'abgeworfen';
    return 'offen';
  }
  function cargoHealthTone(health) {
    var n = Number(health !== null && health !== void 0 ? health : 100);
    if (n <= 35) return 'danger';
    if (n <= 70) return 'warn';
    return 'good';
  }
  function cargoIsAirborne() {
    try {
      var _ref9, _ref0, _fd$gsKts2, _window$lastLiveGpsPo;
      var fd = window.lastLiveFlightData || {};
      if (typeof fd.onGround === 'boolean') return !fd.onGround;
      var agl = Number(fd.aglFt);
      var gs = Number((_ref9 = (_ref0 = (_fd$gsKts2 = fd.gsKts) !== null && _fd$gsKts2 !== void 0 ? _fd$gsKts2 : fd.gs) !== null && _ref0 !== void 0 ? _ref0 : (_window$lastLiveGpsPo = window.lastLiveGpsPos) === null || _window$lastLiveGpsPo === void 0 ? void 0 : _window$lastLiveGpsPo.gs) !== null && _ref9 !== void 0 ? _ref9 : 0);
      return Number.isFinite(agl) && agl > 80 || typeof window.missionRuntimeIsActive === 'function' && window.missionRuntimeIsActive() && Number.isFinite(gs) && gs > 35;
    } catch (_) {
      return false;
    }
  }
  function cargoIsPassengerItem(item) {
    return !!item && String(item.itemType || '').toLowerCase() === 'passenger';
  }
  function cargoPassengerSceneBusy() {
    var status = window.missionSceneStatus || {};
    return !!(status.boardingPreparing || status.boardingRequested || status.boardingActive || status.deboardingRequested || status.deboardingActive || status.manualPaxRequested || status.manualPaxActive);
  }
  function cargoDetailHtml(item) {
    var _item$healthPct, _window$missionCompli, _window6, _window$missionCompli2, _window7, _window$missionCompli4, _window9, _window$missionCompli5, _window0;
    var health = Math.max(0, Math.min(100, Math.round(Number((_item$healthPct = item.healthPct) !== null && _item$healthPct !== void 0 ? _item$healthPct : 100))));
    var tone = cargoHealthTone(health);
    var isBoardBook = /bordbuch/i.test(`${item.id || ''} ${item.label || ''} ${item.storyName || ''}`);
    var isPassenger = cargoIsPassengerItem(item);
    var passengerBusy = isPassenger && cargoPassengerSceneBusy();
    var airborne = cargoIsAirborne();
    var isUnloaded = item.status === 'unloaded';
    var canComplianceLoad = ((_window$missionCompli = (_window6 = window).missionComplianceCanMutateCargo) === null || _window$missionCompli === void 0 ? void 0 : _window$missionCompli.call(_window6, item.id, 'load')) !== false;
    var canComplianceUnload = ((_window$missionCompli2 = (_window7 = window).missionComplianceCanMutateCargo) === null || _window$missionCompli2 === void 0 ? void 0 : _window$missionCompli2.call(_window7, item.id, 'unload')) !== false;
    var canLoad = canComplianceLoad && !passengerBusy && !airborne && (item.status === 'pending' || isUnloaded) && typeof window.missionCargoLoadItem === 'function';
    var canUnload = canComplianceUnload && !passengerBusy && item.status === 'loaded' && typeof window.missionCargoUnloadItem === 'function';
    var dropMode = canUnload && airborne;
    var expiry = '';
    if (isUnloaded && item.equipmentType === 'expiry') {
      var _window$missionCompli3, _window8;
      var match = String(item.expiresAt || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      var expiryDay = match ? Math.floor(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86400000) : NaN;
      var now = new Date();
      var todayDay = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
      var daysRemaining = Number.isFinite(expiryDay) ? expiryDay - todayDay : NaN;
      var replaceEligible = !Number.isFinite(daysRemaining) || daysRemaining < 5;
      var replaceLocked = ((_window$missionCompli3 = (_window8 = window).missionComplianceReplacementLocked) === null || _window$missionCompli3 === void 0 ? void 0 : _window$missionCompli3.call(_window8)) === true;
      var relative = Number.isFinite(daysRemaining) ? daysRemaining < 0 ? `seit ${Math.abs(daysRemaining)} ${Math.abs(daysRemaining) === 1 ? 'Tag' : 'Tagen'} abgelaufen` : `noch ${daysRemaining} ${daysRemaining === 1 ? 'Tag' : 'Tage'} gültig` : 'Datum fehlt';
      expiry = `
                <div class="cargo-detail-line">Ablaufdatum: <b>${escapeHtml(item.expiresAt || '--')}</b> · ${escapeHtml(relative)}</div>
                ${replaceEligible ? `<div class="cargo-detail-actions"><button class="checklist-mini-btn" type="button" data-action="cargo-replace" data-item-id="${escapeAttr(item.id)}" ${replaceLocked ? 'disabled aria-disabled="true"' : ''}>${replaceLocked ? 'Austausch gesperrt' : 'Gegen neuen ersetzen'}</button></div>` : ''}
            `;
    }
    var log = item.log || {};
    var startAllowed = ((_window$missionCompli4 = (_window9 = window).missionComplianceBoardBookWriteAllowed) === null || _window$missionCompli4 === void 0 ? void 0 : _window$missionCompli4.call(_window9, 'start', {
      source: 'side-menu'
    })) !== false;
    var landingAllowed = ((_window$missionCompli5 = (_window0 = window).missionComplianceBoardBookWriteAllowed) === null || _window$missionCompli5 === void 0 ? void 0 : _window$missionCompli5.call(_window0, 'landing', {
      source: 'side-menu'
    })) !== false;
    var boardBook = isBoardBook && isUnloaded ? `
            <div class="cargo-detail-actions">
                <button class="checklist-mini-btn" type="button" data-action="cargo-boardbook-time" data-item-id="${escapeAttr(item.id)}" data-field="start" ${startAllowed ? '' : 'disabled aria-disabled="true"'}>Startzeit eintragen</button>
                <button class="checklist-mini-btn" type="button" data-action="cargo-boardbook-time" data-item-id="${escapeAttr(item.id)}" data-field="landing" ${landingAllowed ? '' : 'disabled aria-disabled="true"'}>Landezeit eintragen</button>
            </div>
            <div class="cargo-detail-line">Start: <b>${escapeHtml(log.startTime || '--')}</b> · Landung: <b>${escapeHtml(log.landingTime || '--')}</b></div>
        ` : '';
    var actions = `
            <div class="cargo-detail-actions">
                ${passengerBusy ? '<button class="checklist-mini-btn is-disabled" type="button" disabled aria-disabled="true">... Szene</button>' : ''}
                ${canLoad ? `<button class="checklist-mini-btn primary" type="button" data-action="cargo-load" data-item-id="${escapeAttr(item.id)}">${item.status === 'unloaded' ? 'Wieder laden' : 'Laden'}</button>` : ''}
                ${canUnload ? `<button class="checklist-mini-btn ${dropMode ? 'danger' : 'primary'}" type="button" data-action="cargo-unload" data-item-id="${escapeAttr(item.id)}">${dropMode ? 'Abwerfen' : 'Entladen'}</button>` : ''}
            </div>
        `;
    return `
            <div class="cargo-detail">
                <div class="cargo-health-row">
                    <span>Zustand</span>
                    <span>${health}%</span>
                </div>
                <div class="cargo-health-bar is-${tone}"><span style="width:${health}%"></span></div>
                <div class="cargo-detail-line">Status: <b>${escapeHtml(cargoStatusLabel(item))}</b> · ${item.required ? 'Pflicht' : 'Optional'} · ${Math.round(Number(item.weightLbs) || 0)} lbs</div>
                ${expiry}
                ${boardBook}
                ${actions}
            </div>
        `;
  }
  function renderCargoTool() {
    setTitle('Ladung');
    cargoPayloadRequest(false);
    try {
      if (typeof window.missionCargoApplyCurrentStress === 'function') window.missionCargoApplyCurrentStress();
    } catch (_) {}
    var manifest = cargoManifestSnapshot();
    var items = Array.isArray(manifest === null || manifest === void 0 ? void 0 : manifest.items) ? manifest.items : [];
    var outcome = typeof window.missionCargoEvaluateOutcome === 'function' ? window.missionCargoEvaluateOutcome() : null;
    var summary = outcome ? `${outcome.loadedWeightLbs || 0}/${outcome.totalWeightLbs || 0} lbs · ${outcome.failed ? 'kritisch' : 'ok'}` : cargoHomeSummary();
    if (!items.length) {
      bodyEl.innerHTML = `
                ${toolTopline('cargo')}
                <div class="checklist-topline">
                    <button class="checklist-action-btn" type="button" data-action="cargo-open-modal">Bordbestand verwalten</button>
                </div>
                ${renderToolEmpty('Keine aktive Missionsladung gefunden. Der Bordbestand kann am Boden trotzdem verwaltet werden.')}
            `;
      return;
    }
    var rows = items.map(item => {
      var _item$healthPct2;
      var expanded = state.cargoExpandedItemId === item.id;
      var health = Math.max(0, Math.min(100, Math.round(Number((_item$healthPct2 = item.healthPct) !== null && _item$healthPct2 !== void 0 ? _item$healthPct2 : 100))));
      var passengerBusy = cargoIsPassengerItem(item) && cargoPassengerSceneBusy();
      return `
                <div class="cargo-tool-row ${item.required ? 'is-required' : ''} ${item.status === 'loaded' ? 'is-loaded' : ''} ${item.status === 'dropped' ? 'is-dropped' : ''} ${passengerBusy ? 'is-disabled' : ''}">
                    <button class="cargo-tool-main" type="button" data-action="cargo-toggle-detail" data-item-id="${escapeAttr(item.id)}">
                        <span>
                            <span class="cargo-tool-name">${escapeHtml(item.storyName || item.label || item.id)}</span>
                            <span class="cargo-tool-meta">${item.required ? 'Pflicht' : 'Optional'} · ${Math.round(Number(item.weightLbs) || 0)} lbs · ${cargoStatusLabel(item)} · ${health}%${passengerBusy ? ' · Szene läuft' : ''}</span>
                        </span>
                        <span class="checklist-tool-arrow" aria-hidden="true">${expanded ? '⌃' : '›'}</span>
                    </button>
                    ${expanded ? cargoDetailHtml(item) : ''}
                </div>
            `;
    }).join('');
    var failLine = outcome !== null && outcome !== void 0 && outcome.failed ? `<div class="route-tool-empty cargo-fail-note">Mission wuerde mit Cargo-Fehlschlag enden: ${escapeHtml([].concat(_toConsumableArray(outcome.missingRequired || []), _toConsumableArray(outcome.droppedRequired || []), _toConsumableArray(outcome.notDeliveredRequired || []), _toConsumableArray(outcome.damagedRequired || [])).filter(Boolean).join(', ') || 'Pflichtladung nicht erfuellt')}</div>` : '';
    bodyEl.innerHTML = `
            ${toolTopline('cargo')}
            <div class="checklist-topline">
                <button class="checklist-action-btn" type="button" data-action="cargo-open-modal">Verladefenster öffnen</button>
                <button class="checklist-action-btn" type="button" data-action="cargo-refresh-payload">${state.cargoPayloadLoading ? 'Sim-Gewichte ...' : 'Sim-Gewichte holen'}</button>
            </div>
            <div class="cargo-tool-summary">${escapeHtml(summary)}</div>
            ${cargoPayloadSummaryHtml()}
            ${failLine}
            <div class="cargo-tool-list">${rows}</div>
        `;
  }
  function openTool(tool) {
    var _window$gaChecklistHo9, _window$gaChecklistHo0;
    var force = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : false;
    var valid = new Set(['weather', 'radio', 'warnings', 'place', 'nearest', 'cargo', 'mission']);
    if (!valid.has(tool)) return;
    abortOtherToolRequests(tool);
    state.view = tool;
    state.actionMenuOpen = false;
    state.nearestMenuKey = '';
    state.radioAirportMenuKey = '';
    state.cargoExpandedItemId = '';
    state.placeInfoAirport = null;
    state.placeInfoReturn = tool;
    setStatus('');
    render();
    if (((_window$gaChecklistHo9 = window.gaChecklistHost) === null || _window$gaChecklistHo9 === void 0 || (_window$gaChecklistHo0 = _window$gaChecklistHo9.supportsTool) === null || _window$gaChecklistHo0 === void 0 ? void 0 : _window$gaChecklistHo0.call(_window$gaChecklistHo9, tool)) === false) return;
    if (tool === 'weather') ensureWeatherTool(force);
    if (tool === 'radio') ensureRadioTool(force);
    if (tool === 'warnings') ensureWarningsTool(force);
    if (tool === 'place') ensurePlaceTool(force);
    if (tool === 'nearest') ensureNearestTool(force);
  }

  // Freiflug (keine Route, Live-Position): Punkte hier und voraus in Flugrichtung (Tracker v719).
  function freeFlightOrigin() {
    var _window$lastLiveGpsPo2;
    if (getRoutePoints().length >= 2) return null;
    var live = getLiveAircraftPosition();
    if (!live) return null;
    var hdg = Number((_window$lastLiveGpsPo2 = window.lastLiveGpsPos) === null || _window$lastLiveGpsPo2 === void 0 ? void 0 : _window$lastLiveGpsPo2.hdg);
    return _objectSpread(_objectSpread({}, live), {}, {
      hdg: Number.isFinite(hdg) ? (hdg % 360 + 360) % 360 : 0
    });
  }
  function pointAhead(origin, nm) {
    var r = nm / 3440.065,
      brg = origin.hdg * Math.PI / 180;
    var la1 = origin.lat * Math.PI / 180,
      lo1 = origin.lon * Math.PI / 180;
    var la2 = Math.asin(Math.sin(la1) * Math.cos(r) + Math.cos(la1) * Math.sin(r) * Math.cos(brg));
    var lo2 = lo1 + Math.atan2(Math.sin(brg) * Math.sin(r) * Math.cos(la1), Math.cos(r) - Math.sin(la1) * Math.sin(la2));
    return {
      lat: la2 * 180 / Math.PI,
      lon: (lo2 * 180 / Math.PI + 540) % 360 - 180
    };
  }
  function freeFlightKey(origin) {
    return `free:${origin.lat.toFixed(1)},${origin.lon.toFixed(1)},${Math.round(origin.hdg / 30) % 12}`;
  }
  function freeWeatherPoints(origin) {
    var here = tx('cl.free.here', 'Hier');
    return [{
      lat: origin.lat,
      lon: origin.lon,
      name: here,
      label: here
    }].concat(_toConsumableArray([15, 30].map(nm => _objectSpread(_objectSpread({}, pointAhead(origin, nm)), {}, {
      name: tx('cl.free.ahead', 'Voraus {nm} NM', {
        nm
      }),
      label: tx('cl.free.ahead', 'Voraus {nm} NM', {
        nm
      })
    }))));
  }
  function pickRouteSamplePoints() {
    var maxSamples = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : 5;
    var pts = getRoutePoints();
    if (pts.length <= maxSamples) return pts;
    var out = [pts[0]];
    var interiorSlots = maxSamples - 2;
    for (var i = 1; i <= interiorSlots; i += 1) {
      var idx = Math.round(i / (interiorSlots + 1) * (pts.length - 1));
      out.push(pts[idx]);
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  function metarToWeather(metar) {
    var _metar$dewp;
    var fallbackCode = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : '';
    var distNm = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : null;
    if (!metar || typeof metar !== 'object') return null;
    var code = String(metar.icaoId || fallbackCode || '').trim().toUpperCase();
    var raw = metar.rawOb || metar.raw || '';
    var temp = awNumber(metar.temp);
    var dew = awNumber((_metar$dewp = metar.dewp) !== null && _metar$dewp !== void 0 ? _metar$dewp : metar.dewpoint);
    var rh = Number.isFinite(temp) && Number.isFinite(dew) ? relativeHumidityFromTempDew(temp, dew) : null;
    var hasWindDir = metar.wdir !== undefined && metar.wdir !== null && String(metar.wdir).trim() !== '';
    var windDir = hasWindDir ? String(metar.wdir).toUpperCase() : '';
    var wind = windDir ? `${windDir === 'VRB' ? 'VRB' : `${metar.wdir}°`}/${metar.wspd || 0}${metar.wgst ? `G${metar.wgst}` : ''} kt` : '';
    var source = Number.isFinite(distNm) ? `METAR nahe ${fmtNm(distNm)} NM` : 'METAR';
    return _objectSpread(_objectSpread({
      source,
      station: code,
      raw,
      cat: metar.fltCat || metar.fltcat || '',
      observedAt: metar.obsTime || metar.reportTime || metar.receiptTime || Date.now(),
      wind,
      vis: awMetarVisibility(metar),
      clouds: formatMetarClouds(raw) || metar.cover || ''
    }, awMetarCloudHeights(metar)), {}, {
      windDeg: awNumber(metar.wdir),
      windKt: awNumber(metar.wspd),
      symbols: awWeatherSymbols(null, metar.wxString),
      wx: metar.wxString || 'NIL',
      temp: Number.isFinite(temp) ? `${Math.round(temp)}°C` : '',
      dew: Number.isFinite(dew) ? `${Math.round(dew)}°C` : '',
      rh: Number.isFinite(rh) ? `${rh}%` : '',
      pressure: parseQnhFromMetar(raw) || formatMetarPressure(metar)
    });
  }
  function weatherFromMetarCache(icao, point) {
    var code = String(icao || '').trim().toUpperCase();
    if (!code) return null;
    try {
      var _gpsState;
      var entry = typeof gpsState !== 'undefined' && (_gpsState = gpsState) !== null && _gpsState !== void 0 && _gpsState.metarCache ? gpsState.metarCache[code] : null;
      var metar = Array.isArray(entry === null || entry === void 0 ? void 0 : entry.data) ? entry.data[0] : null;
      if (!metar || metar.icaoId && metar.icaoId !== code) {
        var lat = awNumber(metar === null || metar === void 0 ? void 0 : metar.lat),
          lon = awNumber(metar === null || metar === void 0 ? void 0 : metar.lon);
        if (lat === null || lon === null) return null;
        var distance = navBetween(point.lat, point.lon, lat, lon).dist;
        return distance <= WEATHER_METAR_RADIUS_NM ? metarToWeather(metar, code, distance) : null;
      }
      return metarToWeather(metar, code);
    } catch (_) {
      return null;
    }
  }
  function parseMetarPayload(payload) {
    if (Array.isArray(payload)) return payload;
    if (payload && Array.isArray(payload.data)) return payload.data;
    if (payload && Array.isArray(payload.results)) return payload.results;
    if (payload && typeof payload.contents === 'string') {
      try {
        var nested = JSON.parse(payload.contents);
        if (Array.isArray(nested)) return nested;
        if (nested && Array.isArray(nested.data)) return nested.data;
      } catch (_) {}
    }
    return [];
  }
  function cacheMetarsForWidgets(metars) {
    var _gpsState2;
    if (!Array.isArray(metars) || typeof gpsState === 'undefined' || !((_gpsState2 = gpsState) !== null && _gpsState2 !== void 0 && _gpsState2.metarCache)) return;
    metars.forEach(m => {
      var code = String((m === null || m === void 0 ? void 0 : m.icaoId) || '').trim().toUpperCase();
      if (!code) return;
      gpsState.metarCache[code] = {
        data: [m],
        isFallback: false,
        foundIcao: code,
        updatedAt: Date.now()
      };
    });
  }
  function fetchRouteMetarsForWeather(_x4, _x5) {
    return _fetchRouteMetarsForWeather.apply(this, arguments);
  }
  function _fetchRouteMetarsForWeather() {
    _fetchRouteMetarsForWeather = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee3(points, signal) {
      var bounds, src, stored, payload, metars, _t3, _t4;
      return _regenerator().w(function (_context3) {
        while (1) switch (_context3.n) {
          case 0:
            bounds = routeBounds(points, WEATHER_METAR_RADIUS_NM);
            if (bounds) {
              _context3.n = 1;
              break;
            }
            return _context3.a(2, []);
          case 1:
            src = `https://aviationweather.gov/api/data/metar?bbox=${bounds.minLat},${bounds.minLon},${bounds.maxLat},${bounds.maxLon}&format=json`; // Own METAR store first (airport-weather.js), then the proxy as before.
            if (!(typeof _fetchMetarStoreRows === 'function')) {
              _context3.n = 3;
              break;
            }
            _context3.n = 2;
            return _fetchMetarStoreRows(src);
          case 2:
            _t3 = _context3.v;
            _context3.n = 4;
            break;
          case 3:
            _t3 = null;
          case 4:
            stored = _t3;
            if (!(signal !== null && signal !== void 0 && signal.aborted)) {
              _context3.n = 5;
              break;
            }
            throw new DOMException('Aborted', 'AbortError');
          case 5:
            _t4 = stored;
            if (_t4) {
              _context3.n = 7;
              break;
            }
            _context3.n = 6;
            return fetchJson(`${ROUTE_TOOLS_PROXY}/api/metar?src=${encodeURIComponent(src)}`, signal);
          case 6:
            _t4 = _context3.v;
          case 7:
            payload = _t4;
            metars = parseMetarPayload(payload).filter(m => m && Number.isFinite(Number(m.lat)) && Number.isFinite(Number(m.lon)));
            cacheMetarsForWidgets(metars);
            return _context3.a(2, metars);
        }
      }, _callee3);
    }));
    return _fetchRouteMetarsForWeather.apply(this, arguments);
  }
  function cachedMetarList() {
    try {
      var _gpsState3;
      if (typeof gpsState === 'undefined' || !((_gpsState3 = gpsState) !== null && _gpsState3 !== void 0 && _gpsState3.metarCache)) return [];
      var out = [];
      Object.values(gpsState.metarCache).forEach(entry => {
        var data = Array.isArray(entry === null || entry === void 0 ? void 0 : entry.data) ? entry.data : [];
        data.forEach(m => {
          if (m && Number.isFinite(Number(m.lat)) && Number.isFinite(Number(m.lon))) out.push(m);
        });
      });
      return out;
    } catch (_) {
      return [];
    }
  }
  function nearestMetarWeatherPoint(lat, lon) {
    var metars = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : [];
    var maxNm = arguments.length > 3 && arguments[3] !== undefined ? arguments[3] : WEATHER_METAR_RADIUS_NM;
    var all = [];
    var seen = new Set();
    [].concat(_toConsumableArray(Array.isArray(metars) ? metars : []), _toConsumableArray(cachedMetarList())).forEach(m => {
      var key = String((m === null || m === void 0 ? void 0 : m.icaoId) || (m === null || m === void 0 ? void 0 : m.rawOb) || (m === null || m === void 0 ? void 0 : m.raw) || `${m === null || m === void 0 ? void 0 : m.lat},${m === null || m === void 0 ? void 0 : m.lon}`).trim();
      if (!key || seen.has(key)) return;
      seen.add(key);
      all.push(m);
    });
    var best = null;
    var bestDist = Infinity;
    all.forEach(m => {
      var mLat = Number(m === null || m === void 0 ? void 0 : m.lat),
        mLon = Number(m === null || m === void 0 ? void 0 : m.lon);
      if (!Number.isFinite(mLat) || !Number.isFinite(mLon)) return;
      var nav = navBetween(lat, lon, mLat, mLon);
      if (nav.dist < bestDist) {
        bestDist = nav.dist;
        best = m;
      }
    });
    if (!best || bestDist > maxNm) return null;
    return metarToWeather(best, best.icaoId, bestDist);
  }
  function cloudCoverToOctas(cover) {
    var c = String(cover || '').toUpperCase();
    if (c === 'SKC' || c === 'CLR' || c === 'NSC' || c === 'NCD') return '0/8';
    if (c === 'FEW') return '1-2/8';
    if (c === 'SCT') return '3-4/8';
    if (c === 'BKN') return '5-7/8';
    if (c === 'OVC' || c === 'VV') return '8/8';
    return '';
  }
  function relativeHumidityFromTempDew(tempC, dewC) {
    var t = Number(tempC);
    var d = Number(dewC);
    if (!Number.isFinite(t) || !Number.isFinite(d)) return null;
    var saturation = Math.exp(17.625 * t / (243.04 + t));
    var actual = Math.exp(17.625 * d / (243.04 + d));
    return Math.max(0, Math.min(100, Math.round(actual / saturation * 100)));
  }
  function parseQnhFromMetar(raw) {
    var text = String(raw || '');
    var qnh = text.match(/\bQ(\d{4})\b/);
    if (qnh) return `${Number(qnh[1])} hPa`;
    var alt = text.match(/\bA(\d{4})\b/);
    if (!alt) return '';
    var inHg = Number(alt[1]) / 100;
    if (!Number.isFinite(inHg)) return '';
    return `${Math.round(inHg * 33.8639)} hPa`;
  }
  function formatMetarPressure(metar) {
    var _ref1, _metar$mslp;
    var p = Number((_ref1 = (_metar$mslp = metar === null || metar === void 0 ? void 0 : metar.mslp) !== null && _metar$mslp !== void 0 ? _metar$mslp : metar === null || metar === void 0 ? void 0 : metar.slp) !== null && _ref1 !== void 0 ? _ref1 : metar === null || metar === void 0 ? void 0 : metar.altim);
    if (!Number.isFinite(p)) return '';
    if (p >= 850 && p <= 1100) return `${Math.round(p)} hPa`;
    if (p >= 25 && p <= 33) return `${Math.round(p * 33.8639)} hPa`;
    return '';
  }
  function formatMetarClouds(raw) {
    var text = String(raw || '');
    var layers = [];
    var re = /\b(FEW|SCT|BKN|OVC|VV)(\d{3})\b/g;
    var match;
    while ((match = re.exec(text)) !== null && layers.length < 3) {
      var cover = match[1].toUpperCase();
      var ft = Number(match[2]) * 100;
      layers.push(`${cover} ${cloudCoverToOctas(cover)} ${ft} ft AGL`);
    }
    if (!layers.length && /\b(SKC|CLR|NSC|NCD)\b/.test(text)) return '0/8 keine relevanten Wolken';
    return layers.join(' · ');
  }
  function weatherRiskRank(sample) {
    var cat = String((sample === null || sample === void 0 ? void 0 : sample.cat) || '').toUpperCase();
    if (cat === 'LIFR' || cat === 'IFR') return 3;
    var codes = ((sample === null || sample === void 0 ? void 0 : sample.symbols) || []).map(item => item.name);
    if (codes.some(code => /^(TS|FZ|FG|SN|FC|GR)/.test(code))) return 3;
    if (codes.some(code => /^(RA|SH|BR|HZ|DZ)/.test(code))) return 2;
    var raw = `${(sample === null || sample === void 0 ? void 0 : sample.wx) || ''} ${(sample === null || sample === void 0 ? void 0 : sample.raw) || ''}`.toUpperCase();
    if (/TS|FZ|SN|FG|BKN00|OVC00/.test(raw)) return 3;
    if (cat === 'MVFR' || /RA|SH|BR|HZ|BKN0[0-2]|OVC0[0-2]/.test(raw)) return 2;
    if (/BKN|OVC|SCT0[0-3]/.test(raw)) return 1;
    return 0;
  }
  function buildWeatherAssessment(rows) {
    var ranks = rows.map(weatherRiskRank);
    var worst = Math.max.apply(Math, [0].concat(_toConsumableArray(ranks)));
    var missing = rows.filter(r => !r.source || r.source === 'Keine Daten').length;
    if (!rows.length) return {
      tone: 'warn',
      label: 'Keine Route',
      text: 'Plane zuerst eine Route, dann kann ich das Wetter entlang der Strecke zusammenfassen.'
    };
    if (worst >= 3) return {
      tone: 'bad',
      label: 'Anspruchsvoll',
      text: 'Es gibt deutliche Warnzeichen wie IFR/LIFR, Gewitter, Nebel oder sehr tiefe Wolken. Für VFR wäre das keine entspannte Lage.'
    };
    if (worst === 2) return {
      tone: 'warn',
      label: 'Genau prüfen',
      text: 'Die Lage ist gemischt: Sicht, Wolken oder Niederschlag können einzelne Abschnitte schwierig machen. Plane Ausweichoptionen ein.'
    };
    if (worst === 1) return {
      tone: 'watch',
      label: 'Beobachten',
      text: 'Grundsätzlich wirkt die Lage brauchbar, aber Wolken oder lokale Wetterzeichen verdienen Aufmerksamkeit.'
    };
    if (missing >= Math.ceil(rows.length / 2)) return {
      tone: 'warn',
      label: 'Daten dünn',
      text: 'Es sind nur wenige automatische Wetterpunkte entlang der Route vorhanden. Für die Simulation lieber konservativ planen.'
    };
    return {
      tone: 'good',
      label: 'Unauffällig',
      text: 'Die automatisch gefundenen Daten zeigen keine groben roten Flaggen. Für die Simulation wirkt die Lage gut planbar.'
    };
  }
  function weatherDateMs(value) {
    if (!value) return 0;
    if (typeof value === 'number') return value > 1e12 ? value : value * 1000;
    if (/^\d+$/.test(String(value))) {
      var numeric = Number(value);
      return numeric > 1e12 ? numeric : numeric * 1000;
    }
    var parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  function formatUtcWeatherTime(value) {
    var ms = weatherDateMs(value) || Date.now();
    var date = new Date(ms);
    if (!Number.isFinite(date.getTime())) return '';
    return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')} Z`;
  }
  function formatWeatherAge(value) {
    var ms = weatherDateMs(value);
    if (!ms) return '';
    var ageMin = Math.max(0, Math.round((Date.now() - ms) / 60000));
    if (ageMin < 90) return tx('cl.wx.ageMin', '{n} min alt', {
      n: ageMin
    });
    var ageHours = Math.round(ageMin / 60);
    return tx('cl.wx.ageHours', '{n} h alt', {
      n: ageHours
    });
  }
  function weatherCardTone(row) {
    if (!(row !== null && row !== void 0 && row.source) || row.source === 'Keine Daten') return 'warn';
    var rank = weatherRiskRank(row);
    if (rank >= 3) return 'bad';
    if (rank === 2) return 'warn';
    if (rank === 1) return 'watch';
    return 'good';
  }
  function weatherStationTitle(row) {
    var station = String((row === null || row === void 0 ? void 0 : row.station) || '').trim().toUpperCase();
    var name = txPhrase(String((row === null || row === void 0 ? void 0 : row.name) || (row === null || row === void 0 ? void 0 : row.label) || station || tx('cl.wx.point', 'Wetterpunkt')).trim());
    if (station && !name.toUpperCase().includes(station)) return `${name} (${station})`;
    return name || station || tx('cl.wx.point', 'Wetterpunkt');
  }
  function weatherSourceTitle(row) {
    var source = String((row === null || row === void 0 ? void 0 : row.source) || 'Wetter').split('+')[0].trim().toUpperCase();
    var label = source.includes('METAR') ? 'METAR' : source.includes('OPEN') ? tx('cl.wx.model', 'Modell') : source || tx('cl.tool.weather', 'Wetter');
    if (!(row !== null && row !== void 0 && row.observedAt)) return (row === null || row === void 0 ? void 0 : row.source) || 'Keine Daten';
    return `${source.includes('METAR') ? label : row.source} · ${formatUtcWeatherTime(row.observedAt)}`;
  }
  function renderWeatherFact(label, value) {
    var options = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : {};
    if (!value) return '';
    var className = options.danger ? ' route-weather-value is-danger' : ' route-weather-value';
    return `
            <div class="route-weather-row">
                <span class="route-weather-label">${escapeHtml(label)}</span>
                <span class="${className.trim()}">${escapeHtml(value)}</span>
            </div>
        `;
  }
  function renderWeatherStation(row) {
    var tone = weatherCardTone(row);
    var observedAt = (row === null || row === void 0 ? void 0 : row.observedAt) || (row === null || row === void 0 ? void 0 : row.generatedAt);
    var tempParts = [row === null || row === void 0 ? void 0 : row.temp, row === null || row === void 0 ? void 0 : row.dew].filter(Boolean).join(' / ');
    var tempLine = [tempParts, row === null || row === void 0 ? void 0 : row.rh].filter(Boolean).join(', ');
    var wxDanger = weatherRiskRank(row) >= 2;
    return `
            <section class="route-weather-station">
                <h3 class="route-weather-station-title">${escapeHtml(weatherStationTitle(row))}</h3>
                <article class="route-weather-card is-${escapeAttr(tone)}">
                    <div class="route-weather-card-head">
                        <div>
                            ${awWeatherSourceControl(weatherDateMs(row.observedAt))}
                            ${awWeatherSource() !== 'dwd' || row.fallback || !row.observedAt ? `<div class="route-weather-card-title">${escapeHtml(weatherSourceTitle(row))}</div>` : ''}
                            ${formatWeatherAge(observedAt) ? `<div class="route-weather-card-age">${escapeHtml(formatWeatherAge(observedAt))}</div>` : ''}
                        </div>
                        ${awFlightCategoryBadge(row.cat, row.model, row.ceilingCategory)}
                    </div>
                    <div class="ga-briefing-weather-layout">
                        <div class="route-weather-facts">
                            ${renderWeatherFact('Wind', row === null || row === void 0 ? void 0 : row.wind)}
                            ${renderWeatherFact(tx('cl.wx.temperature', 'Temperatur'), tempLine)}
                            ${renderWeatherFact(tx('cl.wx.pressure', 'Luftdruck'), row === null || row === void 0 ? void 0 : row.pressure)}
                            ${renderWeatherFact(tx('cl.wx.visibility', 'Sichtweite'), row === null || row === void 0 ? void 0 : row.vis)}
                            ${renderWeatherFact(row !== null && row !== void 0 && row.model ? 'Wolken L/M/H' : tx('cl.wx.clouds', 'Wolken'), wxShow((row === null || row === void 0 ? void 0 : row.clouds) || ''), {
      danger: wxDanger
    })}
                            ${renderWeatherFact(tx('airportWx.precipitation', 'Niederschlag'), row.precipitation)}
                            ${renderWeatherFact('WX', row !== null && row !== void 0 && row.wx && row.wx !== 'NIL' ? wxShow(row.wx) : '')}
                        </div>
                        ${row !== null && row !== void 0 && row.wind || row !== null && row !== void 0 && row.runwayText ? awBriefingWindRose(row.windDeg, row.windKt, row.runwayText, row.wind) : ''}
                    </div>
                    ${awCloudHeightBlock(row)}
                    ${awWeatherWarnings(row.symbols, row.sigmets)}
                    <div class="route-weather-source">${escapeHtml(txPhrase((row === null || row === void 0 ? void 0 : row.source) || 'Keine Daten'))}${row !== null && row !== void 0 && row.station ? ` · ${escapeHtml(row.station)}` : ''}${row.fallback ? ' · Fallback' : ''}</div>
                </article>
            </section>
        `;
  }
  function getGeminiApiKey() {
    try {
      var input = document.getElementById('apiKeyInput');
      return String((input === null || input === void 0 ? void 0 : input.value) || localStorage.getItem('ga_gemini_key') || '').trim();
    } catch (_) {
      return '';
    }
  }
  function weatherAiPrompt(rows, assessment, validAt) {
    var formatTerm = value => {
      var time = weatherDateMs(value);
      return time ? new Date(time).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : 'unbekannt';
    };
    var routeLines = rows.map(r => `${r.label} ${r.name || ''}: Quelle ${r.source || 'keine'}, Station ${r.station || '-'}, ${r.model ? 'Vorhersage gültig' : 'Beobachtung von'} ${formatTerm(r.observedAt)}, Wind ${r.wind || '-'}, Sicht ${r.vis || '-'}, Wolken ${r.clouds || '-'}, Wolkenbasis ${awCloudHeightText(r.base) || '-'}, Ceiling ${awCloudHeightText(r.ceiling) || '-'}, Niederschlag ${r.precipitation || '-'}, Wx ${r.wx || '-'}, Kategorie ${r.cat || '-'}`).join('\n');
    return `Du bist der Wetter-Briefer in einem VFR-Flugsimulator. Schreibe auf Deutsch ein kompaktes, pilotisch klingendes Sim-Wetterbriefing entlang der geplanten Route.

Zeitauswahl: ${validAt === null ? 'Live-Ansicht mit den unten genannten Beobachtungs- und Prognosezeiten.' : 'Modellvorhersage für ' + formatTerm(validAt) + '.'}

Regeln:
- 4 bis 6 kurze Sätze, keine Markdown-Liste. Beginne direkt mit der Wetterlage, ohne Gruß oder Anrede.
- Formuliere Modellwerte als Vorhersage für den genannten Gültigkeitstermin und METAR-Werte als Beobachtung. Verwende den gewählten UTC-Termin im Text und leite daraus keine Ankunftszeit ab.
- Klinge wie ein Briefing vor dem virtuellen Abflug: Gesamtbild, Start, Enroute, Ziel, Auffälligkeiten.
- Nenne konkrete fliegerische Punkte: Wind, Sicht, Wolkenbasis/Bedeckung, Niederschlag/WX, kritische Abschnitte.
- Gib eine einfache Sim-Empfehlung, z.B. Route entspannt, Wolken/Schauer im Auge behalten, Ausweichplatz im Kopf behalten, Höhe anpassen.
- Wenn Daten fehlen oder widersprüchlich sind, sage das deutlich.
- Kein Hinweis auf offizielle Wetterdaten, Behördenbriefing, Rechtslage oder reale Flugfreigabe.
- Nutze einfache Sprache, aber fachlich korrekt und cockpitnah.

Regelbasierte Vorbewertung: ${(assessment === null || assessment === void 0 ? void 0 : assessment.label) || '-'}: ${(assessment === null || assessment === void 0 ? void 0 : assessment.text) || '-'}

Daten:
${routeLines}`;
  }
  function fetchGeminiWeatherText(_x6, _x7, _x8, _x9) {
    return _fetchGeminiWeatherText.apply(this, arguments);
  }
  function _fetchGeminiWeatherText() {
    _fetchGeminiWeatherText = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee4(rows, assessment, validAt, signal) {
      var apiKey, payload, options, models, _i, _models, model, _data$candidates, res, data, text, _t5;
      return _regenerator().w(function (_context4) {
        while (1) switch (_context4.p = _context4.n) {
          case 0:
            apiKey = getGeminiApiKey();
            if (!(!apiKey || !(rows !== null && rows !== void 0 && rows.length))) {
              _context4.n = 1;
              break;
            }
            return _context4.a(2, null);
          case 1:
            payload = {
              contents: [{
                parts: [{
                  text: weatherAiPrompt(rows, assessment, validAt)
                }]
              }],
              generationConfig: {
                maxOutputTokens: 260,
                // Denken zaehlt in dieses Limit; beide Modelle unterstuetzen minimal.
                thinkingConfig: {
                  thinkingLevel: 'minimal'
                }
              }
            };
            options = {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json'
              },
              body: JSON.stringify(payload)
            };
            if (signal) options.signal = signal;
            models = ['gemini-3.5-flash-lite', 'gemini-3.6-flash'];
            _i = 0, _models = models;
          case 2:
            if (!(_i < _models.length)) {
              _context4.n = 10;
              break;
            }
            model = _models[_i];
            _context4.p = 3;
            _context4.n = 4;
            return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, options);
          case 4:
            res = _context4.v;
            if (res.ok) {
              _context4.n = 5;
              break;
            }
            return _context4.a(3, 9);
          case 5:
            _context4.n = 6;
            return res.json();
          case 6:
            data = _context4.v;
            text = String((data === null || data === void 0 || (_data$candidates = data.candidates) === null || _data$candidates === void 0 || (_data$candidates = _data$candidates[0]) === null || _data$candidates === void 0 || (_data$candidates = _data$candidates.content) === null || _data$candidates === void 0 || (_data$candidates = _data$candidates.parts) === null || _data$candidates === void 0 || (_data$candidates = _data$candidates[0]) === null || _data$candidates === void 0 ? void 0 : _data$candidates.text) || '').trim().replace(/^Hallo[,]?\s+Pilot(?:in)?\s*[!,.–—:\-]+\s*/i, '');
            if (!text) {
              _context4.n = 7;
              break;
            }
            if (typeof incrementApiUsage === 'function') {
              try {
                incrementApiUsage(model.includes('lite') ? 'lite' : 'flash');
              } catch (_) {}
            }
            return _context4.a(2, {
              text: text.replace(/\s+/g, ' '),
              source: model
            });
          case 7:
            _context4.n = 9;
            break;
          case 8:
            _context4.p = 8;
            _t5 = _context4.v;
            if (!((_t5 === null || _t5 === void 0 ? void 0 : _t5.name) === 'AbortError')) {
              _context4.n = 9;
              break;
            }
            throw _t5;
          case 9:
            _i++;
            _context4.n = 2;
            break;
          case 10:
            return _context4.a(2, null);
        }
      }, _callee4, null, [[3, 8]]);
    }));
    return _fetchGeminiWeatherText.apply(this, arguments);
  }
  function weatherAiMatchesSelection(data) {
    return data && data.source === awWeatherSource() && data.validAt === awWeatherValidAt();
  }
  function refreshWeatherAi() {
    return _refreshWeatherAi.apply(this, arguments);
  }
  function _refreshWeatherAi() {
    _refreshWeatherAi = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee5() {
      var _window$gaChecklistHo17, _window$gaChecklistHo18;
      var entry, data, rows, controller, current, result, _data$ai, _t6;
      return _regenerator().w(function (_context5) {
        while (1) switch (_context5.p = _context5.n) {
          case 0:
            entry = toolState.weather;
            data = entry.data;
            if (!(entry.aiController || !getGeminiApiKey() || !weatherAiMatchesSelection(data))) {
              _context5.n = 1;
              break;
            }
            return _context5.a(2);
          case 1:
            rows = data.rows.filter(row => row.source && row.source !== 'Keine Daten');
            if (rows.length) {
              _context5.n = 2;
              break;
            }
            return _context5.a(2);
          case 2:
            controller = ((_window$gaChecklistHo17 = window.gaChecklistHost) === null || _window$gaChecklistHo17 === void 0 || (_window$gaChecklistHo18 = _window$gaChecklistHo17.createAbortController) === null || _window$gaChecklistHo18 === void 0 ? void 0 : _window$gaChecklistHo18.call(_window$gaChecklistHo17)) || new AbortController();
            entry.aiController = controller;
            current = () => entry.aiController === controller && entry.data === data && !controller.signal.aborted && weatherAiMatchesSelection(data);
            data.ai = {
              loading: true
            };
            if (state.view === 'weather') render();
            _context5.p = 3;
            _context5.n = 4;
            return fetchGeminiWeatherText(rows, data.assessment, data.validAt, controller.signal);
          case 4:
            result = _context5.v;
            if (current()) {
              data.ai = result !== null && result !== void 0 && result.text ? result : {
                error: 'KI-Einschätzung nicht verfügbar.'
              };
            }
            _context5.n = 6;
            break;
          case 5:
            _context5.p = 5;
            _t6 = _context5.v;
            if (current()) data.ai = {
              error: 'KI-Einschätzung konnte nicht geladen werden.'
            };
          case 6:
            _context5.p = 6;
            if (entry.aiController === controller) {
              entry.aiController = null;
              if ((_data$ai = data.ai) !== null && _data$ai !== void 0 && _data$ai.loading) data.ai = null;
              if (entry.data === data && state.view === 'weather') render();
            }
            return _context5.f(6);
          case 7:
            return _context5.a(2);
        }
      }, _callee5, null, [[3, 5, 6, 7]]);
    }));
    return _refreshWeatherAi.apply(this, arguments);
  }
  function hasBriefingWeather() {
    return typeof awWeatherValidAt === 'function' && typeof awWeatherSourceControl === 'function';
  }
  function ensureWeatherTool() {
    return _ensureWeatherTool.apply(this, arguments);
  }
  function _ensureWeatherTool() {
    _ensureWeatherTool = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee7() {
      var _entry$data4, _window$gaChecklistHo19, _window$gaChecklistHo20, _entry$data5;
      var force,
        autoAi,
        source,
        route,
        dep,
        dest,
        validAt,
        freeOrigin,
        routeKey,
        key,
        entry,
        generateLiveBriefing,
        controller,
        signal,
        _bodyEl,
        samples,
        points,
        sigmets,
        hasPoints,
        weather,
        rows,
        assessment,
        _data,
        display,
        enrich,
        _args7 = arguments,
        _t7,
        _t8,
        _t9;
      return _regenerator().w(function (_context7) {
        while (1) switch (_context7.p = _context7.n) {
          case 0:
            force = _args7.length > 0 && _args7[0] !== undefined ? _args7[0] : false;
            autoAi = _args7.length > 1 && _args7[1] !== undefined ? _args7[1] : true;
            if (hasBriefingWeather()) {
              _context7.n = 1;
              break;
            }
            return _context7.a(2);
          case 1:
            source = awWeatherSource();
            route = getRoutePoints();
            dep = getCurrentAirport('dep'), dest = getCurrentAirport('dest');
            validAt = awWeatherValidAt();
            freeOrigin = freeFlightOrigin();
            routeKey = freeOrigin ? freeFlightKey(freeOrigin) : [getRouteKey(), dep.icao, dest.icao, route.map(p => p.icao).join(',')].join('|');
            key = [source, validAt, routeKey].join('|');
            entry = toolState.weather;
            if (!(!force && ((_entry$data4 = entry.data) === null || _entry$data4 === void 0 ? void 0 : _entry$data4.key) === key && isCacheFresh(entry, key))) {
              _context7.n = 2;
              break;
            }
            return _context7.a(2);
          case 2:
            generateLiveBriefing = autoAi && validAt === null && !entry.key;
            if (!(entry.loading && entry.controller && entry.key === key && !force)) {
              _context7.n = 3;
              break;
            }
            return _context7.a(2);
          case 3:
            abortToolRequest('weather');
            controller = ((_window$gaChecklistHo19 = window.gaChecklistHost) === null || _window$gaChecklistHo19 === void 0 || (_window$gaChecklistHo20 = _window$gaChecklistHo19.createAbortController) === null || _window$gaChecklistHo20 === void 0 ? void 0 : _window$gaChecklistHo20.call(_window$gaChecklistHo19)) || new AbortController();
            signal = controller.signal;
            entry.controller = controller;
            entry.loading = true;
            if (((_entry$data5 = entry.data) === null || _entry$data5 === void 0 ? void 0 : _entry$data5.routeKey) !== routeKey) entry.data = null;
            entry.key = key;
            entry.error = '';
            if (state.view === 'weather') {
              if (entry.data) (_bodyEl = bodyEl) === null || _bodyEl === void 0 || _bodyEl.classList.add('is-route-weather-loading');else render();
            }
            _context7.p = 4;
            samples = freeOrigin ? freeWeatherPoints(freeOrigin) : pickRouteSamplePoints(5);
            points = freeOrigin ? samples.map(p => _objectSpread(_objectSpread({}, p), {}, {
              icao: '',
              airport: null
            })) : samples.map((p, idx) => {
              var endpoint = idx === 0 ? dep : idx === samples.length - 1 ? dest : null;
              var candidate = String((endpoint === null || endpoint === void 0 ? void 0 : endpoint.icao) || p.icao || '').toUpperCase();
              var apt = endpoint || airportFromGlobal(candidate) || airportFromGlobal(p.name);
              var icao = /^[A-Z0-9]{4}$/.test(candidate) ? candidate : apt !== null && apt !== void 0 && apt.icao && Number.isFinite(apt.lat) && navBetween(p.lat, p.lon, apt.lat, apt.lon).dist < 1 ? apt.icao : '';
              return _objectSpread(_objectSpread({}, p), {}, {
                icao,
                airport: apt,
                label: idx === 0 ? 'Start' : idx === samples.length - 1 ? 'Ziel' : `WP ${idx + 1}`
              });
            });
            sigmets = validAt === null ? awReadPointSigmets(points) : Promise.resolve([]);
            hasPoints = points.length > 0;
            if (hasPoints) {
              _context7.n = 5;
              break;
            }
            _t7 = [];
            _context7.n = 10;
            break;
          case 5:
            if (!(source === 'metar')) {
              _context7.n = 7;
              break;
            }
            _context7.n = 6;
            return fetchRouteMetarsForWeather(points, signal).catch(() => []);
          case 6:
            _t8 = _context7.v;
            _context7.n = 9;
            break;
          case 7:
            _context7.n = 8;
            return awReadModelWeather(source, points, signal, validAt);
          case 8:
            _t8 = _context7.v;
          case 9:
            _t7 = _t8;
          case 10:
            weather = _t7;
            if (!(entry.controller !== controller || signal.aborted || source !== awWeatherSource() || validAt !== awWeatherValidAt())) {
              _context7.n = 11;
              break;
            }
            return _context7.a(2);
          case 11:
            rows = points.map((p, idx) => {
              var _p$airport, _weather$idx;
              var report = source === 'metar' ? weatherFromMetarCache(p.icao, p) || nearestMetarWeatherPoint(p.lat, p.lon, weather) : weather[idx] && awModelFields(weather[idx], (_p$airport = p.airport) === null || _p$airport === void 0 ? void 0 : _p$airport.elevation);
              return _objectSpread(_objectSpread({
                label: p.label,
                name: p.name || p.icao || p.label,
                generatedAt: Date.now(),
                source: 'Keine Daten'
              }, report), {}, {
                model: source !== 'metar',
                fallback: source === 'dwd' && ((_weather$idx = weather[idx]) === null || _weather$idx === void 0 ? void 0 : _weather$idx.source) === 'openmeteo',
                runwayText: awBriefingRunwayText(p.icao, p.airport)
              });
            });
            assessment = buildWeatherAssessment(rows);
            _data = {
              key,
              routeKey,
              rows,
              assessment,
              source,
              validAt,
              generatedAt: Date.now(),
              ai: null
            };
            entry.data = _data;
            entry.updatedAt = Date.now();
            entry.loading = false;
            display = () => {
              if (entry.data === _data && state.view === 'weather') render();
            };
            display();
            enrich = [sigmets.then(matches => {
              rows.forEach((row, i) => {
                row.sigmets = matches[i];
              });
              display();
            })].concat(_toConsumableArray(points.map(/*#__PURE__*/function () {
              var _ref12 = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee6(p, i) {
                var row, result;
                return _regenerator().w(function (_context6) {
                  while (1) switch (_context6.n) {
                    case 0:
                      row = rows[i];
                      if (!(!p.icao || row.runwayText)) {
                        _context6.n = 1;
                        break;
                      }
                      return _context6.a(2);
                    case 1:
                      _context6.n = 2;
                      return readAirportRunwayDetails(p.lat, p.lon, p.icao);
                    case 2:
                      result = _context6.v;
                      if ((result === null || result === void 0 ? void 0 : result.status) === 'ok') {
                        row.runwayText = result.text;
                        display();
                      }
                    case 3:
                      return _context6.a(2);
                  }
                }, _callee6);
              }));
              return function (_x42, _x43) {
                return _ref12.apply(this, arguments);
              };
            }())));
            if (generateLiveBriefing) enrich.push(refreshWeatherAi());
            _context7.n = 12;
            return Promise.all(enrich.map(task => task.catch(() => {})));
          case 12:
            _context7.n = 14;
            break;
          case 13:
            _context7.p = 13;
            _t9 = _context7.v;
            if (entry.controller === controller && !signal.aborted) {
              entry.data = null;
              entry.error = 'Wetterdaten konnten nicht geladen werden.';
            }
          case 14:
            _context7.p = 14;
            if (entry.controller === controller) {
              entry.loading = false;
              entry.controller = null;
              if (state.view === 'weather') render();
            }
            return _context7.f(14);
          case 15:
            return _context7.a(2);
        }
      }, _callee7, null, [[4, 13, 14, 15]]);
    }));
    return _ensureWeatherTool.apply(this, arguments);
  }
  window.addEventListener('ga:briefing-weather-source', () => {
    if (state.view === 'weather') void ensureWeatherTool(false, false);
  });
  window.gaChecklistRefreshRouteWeather = function () {
    var force = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : false;
    if (isDrawerOpen() && state.view === 'weather') void ensureWeatherTool(force, false);
  };
  function renderWeatherTool() {
    setTitle('Wetter');
    if (!hasBriefingWeather()) {
      bodyEl.innerHTML = toolTopline('weather') + renderToolEmpty('Wetteransicht konnte nicht vollständig geladen werden. Lade die App neu.');
      return;
    }
    var entry = toolState.weather;
    var data = entry.data;
    var rows = (data === null || data === void 0 ? void 0 : data.rows) || [];
    var assessment = data === null || data === void 0 ? void 0 : data.assessment;
    var ai = weatherAiMatchesSelection(data) ? data.ai : null;
    var aiReady = weatherAiMatchesSelection(data) && rows.some(row => row.source && row.source !== 'Keine Daten');
    var hasApiKey = Boolean(getGeminiApiKey());
    var aiTitle = (data === null || data === void 0 ? void 0 : data.validAt) != null ? tx('cl.wx.aiForecast', 'KI-Prognose · {time}', {
      time: formatUtcWeatherTime(data.validAt)
    }) : tx('cl.wx.aiTitle', 'KI-Einschätzung');
    var body = rows.length ? rows.map(row => renderWeatherStation(row)).join('') : renderToolEmpty(entry.loading ? 'Wetter wird geladen…' : entry.error || 'Keine Route für Wetterübersicht gefunden.');
    var scrollTop = bodyEl.scrollTop;
    bodyEl.innerHTML = `
            ${toolTopline('weather')}
            ${rows.length ? '' : awWeatherSourceControl()}
            ${assessment ? `
                <div class="route-tool-summary is-${escapeAttr(assessment.tone)}">
                    <div class="route-tool-summary-label">${escapeHtml(txPhrase(assessment.label))}</div>
                    <div class="route-tool-summary-text">${escapeHtml(txPhrase(assessment.text))}</div>
                </div>
            ` : ''}
            ${aiReady ? `
                <div class="route-tool-ai">
                    <div class="route-tool-ai-head">
                        <div class="route-tool-summary-label">${escapeHtml(aiTitle)}</div>
                        <button type="button" class="checklist-action-btn" data-action="weather-ai-refresh"
                            ${!hasApiKey || ai !== null && ai !== void 0 && ai.loading ? 'disabled' : ''}
                            ${!hasApiKey ? `title="${escapeAttr(tx('cl.wx.aiKeyMissing', 'Gemini-API-Key fehlt'))}"` : ''}>
                            ${escapeHtml(tx('cl.wx.aiRefresh', 'Briefing aktualisieren'))}
                        </button>
                    </div>
                    ${ai && (ai.loading || ai.text || ai.error) ? `
                        <div class="route-tool-summary-text">${escapeHtml(ai.loading ? tx('cl.wx.aiLoading', 'KI formuliert die Lage...') : ai.text || txPhrase(ai.error || ''))}</div>
                        ${ai.source ? `<div class="route-tool-row-meta">${escapeHtml(ai.source)}</div>` : ''}
                    ` : ''}
                </div>
            ` : ''}
            <div class="route-tool-list">${body}</div>
        `;
    bodyEl.scrollTop = scrollTop;
  }
  function radioCtrAirport(as) {
    var _window$GANavigationW;
    if (typeof pickAirportForAirspaceFallback === 'function') return pickAirportForAirspaceFallback(as);
    if ((_window$GANavigationW = window.GANavigationWarnings) !== null && _window$GANavigationW !== void 0 && _window$GANavigationW.pickAirportForAirspaceFallback) {
      return window.GANavigationWarnings.pickAirportForAirspaceFallback(as, typeof globalAirports !== 'undefined' ? globalAirports : null);
    }
    return null;
  }

  // Radio-only route selection/order. Do not change warning/profile authority.
  function radioAirspaceRouteOrder(airspace, route) {
    if (!Array.isArray(route) || route.length < 2) return null;
    var geometry = airspace === null || airspace === void 0 ? void 0 : airspace.geometry;
    var polygons = (geometry === null || geometry === void 0 ? void 0 : geometry.type) === 'Polygon' ? [geometry.coordinates] : (geometry === null || geometry === void 0 ? void 0 : geometry.type) === 'MultiPolygon' ? geometry.coordinates : [];
    if (!Array.isArray(polygons)) return null;
    var epsilon = 1e-10;
    var cross = (a, b) => a[0] * b[1] - a[1] * b[0];
    var subtract = (a, b) => [a[0] - b[0], a[1] - b[1]];
    var onEdge = (point, a, b) => Math.abs(cross(subtract(point, a), subtract(b, a))) < epsilon && point[0] >= Math.min(a[0], b[0]) - epsilon && point[0] <= Math.max(a[0], b[0]) + epsilon && point[1] >= Math.min(a[1], b[1]) - epsilon && point[1] <= Math.max(a[1], b[1]) + epsilon;
    function inRing(point, ring) {
      var inside = false;
      for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        var a = ring[j],
          b = ring[i];
        if (onEdge(point, a, b)) return true;
        if (a[1] > point[1] !== b[1] > point[1] && point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
      }
      return inside;
    }
    function inPolygon(point, polygon) {
      return inRing(point, polygon[0]) && !polygon.slice(1).some(ring => inRing(point, ring));
    }
    var _loop = function _loop() {
        var _route$leg$lon, _route$lon;
        var a = [Number((_route$leg$lon = route[leg].lon) !== null && _route$leg$lon !== void 0 ? _route$leg$lon : route[leg].lng), Number(route[leg].lat)];
        var b = [Number((_route$lon = route[leg + 1].lon) !== null && _route$lon !== void 0 ? _route$lon : route[leg + 1].lng), Number(route[leg + 1].lat)];
        if (![].concat(a, b).every(Number.isFinite)) return 0; // continue
        var direction = subtract(b, a);
        var first = null;
        var _iterator2 = _createForOfIteratorHelper(polygons),
          _step2;
        try {
          for (_iterator2.s(); !(_step2 = _iterator2.n()).done;) {
            var polygon = _step2.value;
            if (!Array.isArray(polygon) || !polygon.length || polygon.some(ring => !Array.isArray(ring) || ring.length < 3 || ring.some(point => !Array.isArray(point) || point.length < 2 || !Number.isFinite(point[0]) || !Number.isFinite(point[1])))) continue;
            if (inPolygon(a, polygon)) {
              first = 0;
              break;
            }
            var hits = [];
            var _iterator3 = _createForOfIteratorHelper(polygon),
              _step3;
            try {
              for (_iterator3.s(); !(_step3 = _iterator3.n()).done;) {
                var ring = _step3.value;
                var _loop2 = function _loop2() {
                  var edge = subtract(ring[i], ring[j]);
                  var offset = subtract(ring[j], a);
                  var denominator = cross(direction, edge);
                  if (Math.abs(denominator) < epsilon) {
                    // A route running on the boundary still touches it.
                    var lengthSquared = Math.pow(direction[0], 2) + Math.pow(direction[1], 2);
                    if (lengthSquared > epsilon && Math.abs(cross(offset, direction)) < epsilon) {
                      var ts = [ring[j], ring[i]].map(point => {
                        var v = subtract(point, a);
                        return (v[0] * direction[0] + v[1] * direction[1]) / lengthSquared;
                      });
                      if (Math.max.apply(Math, _toConsumableArray(ts)) >= 0 && Math.min.apply(Math, _toConsumableArray(ts)) <= 1) hits.push(Math.max(0, Math.min.apply(Math, _toConsumableArray(ts))));
                    }
                  } else {
                    var _t = cross(offset, edge) / denominator;
                    var u = cross(offset, direction) / denominator;
                    if (_t >= -epsilon && _t <= 1 + epsilon && u >= -epsilon && u <= 1 + epsilon) hits.push(Math.max(0, Math.min(1, _t)));
                  }
                };
                for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
                  _loop2();
                }
              }
              // A leg wholly inside a polygon hole has neither containment
              // nor boundary hits, and is correctly excluded.
            } catch (err) {
              _iterator3.e(err);
            } finally {
              _iterator3.f();
            }
            if (hits.length) {
              var t = Math.min.apply(Math, hits);
              if (first === null || t < first) first = t;
            }
          }
        } catch (err) {
          _iterator2.e(err);
        } finally {
          _iterator2.f();
        }
        if (first !== null) return {
          v: leg + first
        };
      },
      _ret;
    for (var leg = 0; leg < route.length - 1; leg++) {
      _ret = _loop();
      if (_ret === 0) continue;
      if (_ret) return _ret.v;
    }
    return null;
  }
  function airspaceFreqRows() {
    var spaces = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : activeAirspaces;
    var route = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : getRoutePoints();
    try {
      if (!Array.isArray(spaces)) return [];
      var rows = [];
      var groups = new Map();
      spaces.forEach((as, idx) => {
        if (!as) return;
        var routeOrder = radioAirspaceRouteOrder(as, route);
        if (routeOrder === null) return;
        var isCtr = Number(as.type) === 4 || /\bCTR\b/i.test(as.name || '');
        var freqs = Array.isArray(as.frequencies) ? as.frequencies.slice() : [];
        if (isCtr) {
          var airport = radioCtrAirport(as);
          getFreqLines(airport === null || airport === void 0 ? void 0 : airport.icao).filter(f => {
            var _as$frequencies;
            return !((_as$frequencies = as.frequencies) !== null && _as$frequencies !== void 0 && _as$frequencies.length) || /\bATIS\b/i.test(f.label);
          }).forEach(f => {
            if (!freqs.some(existing => String(existing.value) === String(f.value))) freqs.push(f);
          });
        }
        if (!freqs.length) return;
        var cls = Number(as.icaoClass);
        var groupable = !isCtr && [0, 7, 26].includes(Number(as.type)) && [2, 3].includes(cls);
        var frequencyKey = freqs.map(f => String(f.value).trim().replace(/\s*MHz$/i, '').trim().replace(',', '.')).sort().join('|');
        var name = as.name || tx('cl.airspace', 'Luftraum');
        var key = groupable ? `${name.trim().toUpperCase()}|${frequencyKey}` : `row:${idx}`;
        var existing = groups.get(key);
        if (existing) {
          existing.count++;
          if (routeOrder < existing.routeOrder) {
            existing.routeOrder = routeOrder;
            existing.idx = idx;
          }
          if (!existing.classes.includes(cls === 2 ? 'C' : 'D')) existing.classes.push(cls === 2 ? 'C' : 'D');
          return;
        }
        var row = {
          idx,
          routeOrder,
          title: name,
          frequencies: freqs,
          count: 1,
          classes: groupable ? [cls === 2 ? 'C' : 'D'] : [],
          meta: `Enroute · ${Number(as.type) === 33 ? 'FIS' : isCtr ? 'CTR' : tx('cl.airspace', 'Luftraum')}`,
          values: freqs.map(f => `${f.name || f.label || 'INFO'} ${f.value}`).join(' · ')
        };
        groups.set(key, row);
        rows.push(row);
      });
      return rows.sort((a, b) => a.routeOrder - b.routeOrder || a.idx - b.idx).map(row => _objectSpread(_objectSpread({}, row), {}, {
        meta: row.classes.length ? `Enroute · ${row.classes.sort().join('/')} · ${row.count === 1 ? tx('cl.airspace.count1', '1 Luftraum') : tx('cl.airspace.countN', '{count} Luftraumsektoren', {
          count: row.count
        })}` : row.meta
      }));
    } catch (_) {
      return [];
    }
  }
  function getProblemAirspaces() {
    try {
      if (typeof activeAirspaces === 'undefined' || !Array.isArray(activeAirspaces)) return [];
      return activeAirspaces.map((as, idx) => ({
        as,
        idx
      })).filter(row => row.as && row.as.type !== 33);
    } catch (_) {
      return [];
    }
  }
  function airspaceStyleForDrawer(as) {
    if (typeof getAirspaceStyle === 'function') return getAirspaceStyle(as);
    return {
      color: 'var(--drawer-warn)',
      icon: '⚠️',
      category: 'Luftraum'
    };
  }
  function airspaceNameForDrawer(as) {
    if (typeof getAirspaceDisplayName === 'function') return getAirspaceDisplayName(as);
    return (as === null || as === void 0 ? void 0 : as.name) || tx('cl.airspace', 'Luftraum');
  }
  function formatAirspaceLimit(lim) {
    if (!lim) return '?';
    var value = lim.value;
    if (lim.referenceDatum === 0 && Number(value) === 0) return 'GND';
    if (lim.unit === 6) return `FL ${value}`;
    var unit = lim.unit === 1 ? 'FT' : lim.unit === 0 ? 'M' : '';
    var datum = lim.referenceDatum === 1 ? ' MSL' : lim.referenceDatum === 0 ? ' AGL' : '';
    return `${value} ${unit}${datum}`.trim();
  }
  function airspaceLimitText(as) {
    if (!(as !== null && as !== void 0 && as.lowerLimit) && !(as !== null && as !== void 0 && as.upperLimit)) return '';
    return `${formatAirspaceLimit(as.lowerLimit)} – ${formatAirspaceLimit(as.upperLimit)}`;
  }
  function airspaceFrequencyText(as) {
    var freqs = Array.isArray(as === null || as === void 0 ? void 0 : as.frequencies) ? as.frequencies : [];
    return freqs.slice(0, 3).map(f => `${f.name || f.label || 'INFO'} ${f.value}`).join(' · ');
  }
  function locateButton(action) {
    var attrs = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : '';
    var label = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : 'Auf Karte zeigen';
    return `<button class="route-tool-locate-btn" type="button" data-action="${escapeAttr(action)}" ${attrs} title="${escapeAttr(txPhrase(label))}" aria-label="${escapeAttr(txPhrase(label))}"><svg class="route-tool-locate-icon" width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><circle cx="11" cy="11" r="7"></circle><path d="M16 16 L24 24"></path></svg></button>`;
  }

  // Freiflug: Lufträume auf den naechsten 20 NM in Flugrichtung, eigene Abfrage. Die Routen-Lufträume
  // (activeAirspaces, Karte) bleiben unberuehrt.
  var FREE_WARNINGS_AHEAD_NM = 20;
  function ensureFreeWarnings(_x0, _x1, _x10) {
    return _ensureFreeWarnings.apply(this, arguments);
  }
  function _ensureFreeWarnings() {
    _ensureFreeWarnings = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee8(entry, origin, force) {
      var key, _window$GANavigationW2, ahead, items, prepared, rows, _t0;
      return _regenerator().w(function (_context8) {
        while (1) switch (_context8.p = _context8.n) {
          case 0:
            key = `warnings:${freeFlightKey(origin)}`;
            if (!(!force && isCacheFresh(entry, key))) {
              _context8.n = 1;
              break;
            }
            return _context8.a(2);
          case 1:
            if (!(entry.loading && entry.key === key && !force)) {
              _context8.n = 2;
              break;
            }
            return _context8.a(2);
          case 2:
            entry.loading = true;
            entry.key = key;
            entry.error = '';
            if (state.view === 'warnings') render();
            _context8.p = 3;
            ahead = [{
              lat: origin.lat,
              lon: origin.lon
            }, pointAhead(origin, FREE_WARNINGS_AHEAD_NM)];
            _context8.n = 4;
            return fetchRouteOpenAip('airspaces', routeBounds(ahead, 3), 400);
          case 4:
            items = _context8.v;
            prepared = Array.isArray(items) && (_window$GANavigationW2 = window.GANavigationWarnings) !== null && _window$GANavigationW2 !== void 0 && _window$GANavigationW2.prepareAirspaces ? window.GANavigationWarnings.prepareAirspaces(items) : Array.isArray(items) ? items : [];
            rows = prepared.map(as => ({
              as,
              order: Number(as === null || as === void 0 ? void 0 : as.type) === 33 ? null : radioAirspaceRouteOrder(as, ahead)
            })).filter(row => row.order !== null).sort((a, b) => a.order - b.order).slice(0, 12);
            if (!(entry.key !== key)) {
              _context8.n = 5;
              break;
            }
            return _context8.a(2);
          case 5:
            entry.data = {
              free: true,
              rows,
              generatedAt: Date.now()
            };
            entry.updatedAt = Date.now();
            _context8.n = 7;
            break;
          case 6:
            _context8.p = 6;
            _t0 = _context8.v;
            entry.error = 'Luftraum-Warnungen konnten nicht geladen werden.';
          case 7:
            _context8.p = 7;
            if (entry.key === key) entry.loading = false;
            if (state.view === 'warnings') render();
            return _context8.f(7);
          case 8:
            return _context8.a(2);
        }
      }, _callee8, null, [[3, 6, 7, 8]]);
    }));
    return _ensureFreeWarnings.apply(this, arguments);
  }
  function ensureWarningsTool() {
    return _ensureWarningsTool.apply(this, arguments);
  }
  function _ensureWarningsTool() {
    _ensureWarningsTool = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee9() {
      var force,
        route,
        entry,
        freeOrigin,
        key,
        hasAirspaces,
        _args9 = arguments,
        _t1;
      return _regenerator().w(function (_context9) {
        while (1) switch (_context9.p = _context9.n) {
          case 0:
            force = _args9.length > 0 && _args9[0] !== undefined ? _args9[0] : false;
            route = getRoutePoints();
            entry = toolState.warnings;
            freeOrigin = freeFlightOrigin();
            if (!freeOrigin) {
              _context9.n = 1;
              break;
            }
            return _context9.a(2, ensureFreeWarnings(entry, freeOrigin, force));
          case 1:
            key = `warnings:${getRouteKey()}:${window._activeAirspacesVersion || 0}`;
            if (!(!route.length || route.length < 2)) {
              _context9.n = 2;
              break;
            }
            entry.data = null;
            entry.error = 'Keine Route. Warnungen werden entlang der geplanten Route bewertet.';
            entry.loading = false;
            if (state.view === 'warnings') render();
            return _context9.a(2);
          case 2:
            if (!(!force && isCacheFresh(entry, key))) {
              _context9.n = 3;
              break;
            }
            return _context9.a(2);
          case 3:
            if (!(entry.loading && !force)) {
              _context9.n = 4;
              break;
            }
            return _context9.a(2);
          case 4:
            abortToolRequest('warnings');
            entry.loading = true;
            entry.key = key;
            entry.error = '';
            if (state.view === 'warnings') render();
            _context9.p = 5;
            hasAirspaces = typeof activeAirspaces !== 'undefined' && Array.isArray(activeAirspaces) && activeAirspaces.length;
            if (!((force || !hasAirspaces) && typeof fetchRouteAirspaces === 'function')) {
              _context9.n = 6;
              break;
            }
            _context9.n = 6;
            return fetchRouteAirspaces(route.map(p => ({
              lat: p.lat,
              lng: p.lon
            })));
          case 6:
            entry.data = {
              count: getProblemAirspaces().length,
              generatedAt: Date.now()
            };
            entry.updatedAt = Date.now();
            entry.key = `warnings:${getRouteKey()}:${window._activeAirspacesVersion || 0}`;
            _context9.n = 8;
            break;
          case 7:
            _context9.p = 7;
            _t1 = _context9.v;
            entry.error = 'Luftraum-Warnungen konnten nicht geladen werden.';
          case 8:
            _context9.p = 8;
            entry.loading = false;
            if (state.view === 'warnings') render();
            return _context9.f(8);
          case 9:
            return _context9.a(2);
        }
      }, _callee9, null, [[5, 7, 8, 9]]);
    }));
    return _ensureWarningsTool.apply(this, arguments);
  }
  function renderWarningsTool() {
    var _entry$data2;
    setTitle('Warnungen');
    var entry = toolState.warnings;
    var free = ((_entry$data2 = entry.data) === null || _entry$data2 === void 0 ? void 0 : _entry$data2.free) === true && !!freeFlightOrigin();
    var rows = free ? entry.data.rows : getProblemAirspaces();
    var list = rows.length ? rows.map(row => {
      var style = airspaceStyleForDrawer(row.as);
      var limit = airspaceLimitText(row.as);
      var freqs = airspaceFrequencyText(row.as);
      return `
                <div class="route-tool-row route-tool-warning-row" style="--airspace-color:${escapeAttr(style.color || 'var(--drawer-warn)')}">
                    <div class="route-tool-row-main">
                        <div class="route-tool-row-title"><span class="route-tool-airspace-dot"></span>${escapeHtml(style.icon || '⚠️')} ${escapeHtml(airspaceNameForDrawer(row.as))}</div>
                        <div class="route-tool-row-meta">${escapeHtml(txPhrase(style.category || 'Luftraum'))}${limit ? ` · ${escapeHtml(limit)}` : ''}</div>
                        ${freqs ? `<div class="route-tool-row-value">${GARadioTuningCore.text(freqs, 'COM')}</div>` : ''}
                    </div>
                    ${free ? '' : `<div class="route-tool-row-actions">
                        ${locateButton('locate-airspace', `data-as-idx="${escapeAttr(row.idx)}"`, 'Luftraum auf Karte zeigen')}
                    </div>`}
                </div>
            `;
    }).join('') : renderToolEmpty(entry.loading ? 'Lufträume werden geladen...' : free ? tx('cl.free.noAirspaceAhead', 'Keine Lufträume auf den nächsten {nm} NM voraus.', {
      nm: FREE_WARNINGS_AHEAD_NM
    }) : 'Keine problematischen Lufträume entlang der Route gefunden.');
    bodyEl.innerHTML = `
            ${toolTopline('warnings')}
            ${free ? `<div class="route-tool-row-meta">${escapeHtml(tx('cl.free.warningsHint', 'Keine Route geplant: Lufträume auf den nächsten {nm} NM in Flugrichtung, ohne Höhenbewertung.', {
      nm: FREE_WARNINGS_AHEAD_NM
    }))}</div>` : ''}
            ${entry.error && !entry.loading ? `<div class="route-tool-warning">${escapeHtml(txPhrase(entry.error))}</div>` : ''}
            <div class="route-tool-list">${list}</div>
        `;
  }
  function distancePointToRouteNm(lat, lon, routePts) {
    if (!routePts.length) return Infinity;
    var best = Infinity;
    routePts.forEach(p => {
      best = Math.min(best, navBetween(lat, lon, p.lat, p.lon).dist);
    });
    for (var i = 1; i < routePts.length; i++) {
      var a = routePts[i - 1],
        b = routePts[i];
      var cos = Math.cos((a.lat + b.lat) * Math.PI / 360);
      var dx = (b.lon - a.lon) * cos,
        dy = b.lat - a.lat;
      var lengthSquared = dx * dx + dy * dy;
      if (!lengthSquared) continue;
      var t = Math.max(0, Math.min(1, ((lon - a.lon) * cos * dx + (lat - a.lat) * dy) / lengthSquared));
      best = Math.min(best, navBetween(lat, lon, a.lat + t * (b.lat - a.lat), a.lon + t * (b.lon - a.lon)).dist);
    }
    return best;
  }
  function fetchRouteOpenAip(_x11, _x12, _x13, _x14) {
    return _fetchRouteOpenAip.apply(this, arguments);
  } // Funk-Liste fertig aus dem Tracker (v702, EFB): gleiche Regeln wie unten (radio-frequency-core.js), aber
  // sofort da. Passt sie nicht zur aktuellen Route oder fehlt sie, rechnet das Menue wie bisher selbst.
  function _fetchRouteOpenAip() {
    _fetchRouteOpenAip = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee0(path, bounds, limit, signal) {
      var bbox, data;
      return _regenerator().w(function (_context0) {
        while (1) switch (_context0.n) {
          case 0:
            if (bounds) {
              _context0.n = 1;
              break;
            }
            return _context0.a(2, []);
          case 1:
            if (!(['airspaces', 'navaids', 'airports'].includes(path) && typeof window.gaGetAviationCollectionForBounds === 'function')) {
              _context0.n = 2;
              break;
            }
            return _context0.a(2, window.gaGetAviationCollectionForBounds(path, {
              west: bounds.minLon,
              south: bounds.minLat,
              east: bounds.maxLon,
              north: bounds.maxLat
            }));
          case 2:
            bbox = `${bounds.minLon},${bounds.minLat},${bounds.maxLon},${bounds.maxLat}`;
            _context0.n = 3;
            return fetchJson(`${ROUTE_TOOLS_PROXY}/api/${path}?bbox=${encodeURIComponent(bbox)}&limit=${limit}&t=${Date.now()}`, signal);
          case 3:
            data = _context0.v;
            return _context0.a(2, Array.isArray(data === null || data === void 0 ? void 0 : data.items) ? data.items : []);
        }
      }, _callee0);
    }));
    return _fetchRouteOpenAip.apply(this, arguments);
  }
  function radioRouteKey(route) {
    return route.map(p => `${Number(p.lat).toFixed(4)},${Number(p.lon).toFixed(4)}`).join('|').slice(0, 400);
  }
  function radioDataFromTracker(list, route) {
    var seed = apt => {
      if (!(apt !== null && apt !== void 0 && apt.icao) || !Array.isArray(apt.freqs) || !apt.freqs.length) return;
      try {
        if (typeof freqCache !== 'undefined' && freqCache && !Array.isArray(freqCache[apt.icao])) {
          freqCache[apt.icao] = apt.freqs.map(f => ({
            name: f.label,
            label: f.label,
            value: f.value
          }));
        }
      } catch (_) {}
    };
    var place = (apt, fallback) => apt !== null && apt !== void 0 && apt.icao ? _objectSpread(_objectSpread({}, fallback), {}, {
      icao: apt.icao,
      name: apt.name || (fallback === null || fallback === void 0 ? void 0 : fallback.name) || ''
    }, Number.isFinite(apt.lat) && Number.isFinite(apt.lon) ? {
      lat: apt.lat,
      lon: apt.lon
    } : {}) : fallback;
    [list.dep, list.dest].concat(_toConsumableArray(list.airports || [])).forEach(seed);
    var enroute = (list.enroute || []).map(row => ({
      title: row.title,
      frequencies: row.freqs || [],
      count: row.count || 1,
      meta: Array.isArray(row.classes) && row.classes.length ? `Enroute · ${row.classes.slice().sort().join('/')} · ${row.count === 1 ? tx('cl.airspace.count1', '1 Luftraum') : tx('cl.airspace.countN', '{count} Luftraumsektoren', {
        count: row.count
      })}` : `Enroute · ${Number(row.type) === 33 ? 'FIS' : /\bCTR\b/i.test(row.meta || '') ? 'CTR' : tx('cl.airspace', 'Luftraum')}`
    }));
    return {
      dep: place(list.dep, getCurrentAirport('dep')),
      dest: place(list.dest, getCurrentAirport('dest')),
      airports: (list.airports || []).filter(a => Number.isFinite(a.lat) && Number.isFinite(a.lon)).map(a => ({
        icao: a.icao,
        name: a.name,
        lat: a.lat,
        lon: a.lon,
        routeDist: a.routeDistNm
      })),
      navaids: (list.navaids || []).filter(n => Number.isFinite(n.lat) && Number.isFinite(n.lon)).map(n => ({
        name: n.name,
        ident: n.ident,
        lat: n.lat,
        lon: n.lon,
        freq: n.freq,
        typeLabel: n.type,
        radioKind: n.kind || GARadioTuningCore.navaidKind(n.type),
        routeDist: n.routeDistNm
      })),
      trackerEnroute: enroute,
      radioAirspaces: null,
      generatedAt: Number(list.generatedAt) || Date.now(),
      source: 'tracker'
    };
  }
  function ensureRadioTool() {
    return _ensureRadioTool.apply(this, arguments);
  } // Freiflug (keine Route, aber Live-Position): Funk der Umgebung statt der Route. Der Schluessel wechselt
  // nach etwa 6 NM, dann laedt das Menue die Umgebung neu (Tracker v716).
  function _ensureRadioTool() {
    _ensureRadioTool = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee1() {
      var _window$gaChecklistHo21, _window$gaChecklistHo22;
      var force,
        key,
        entry,
        controller,
        commitAllowed,
        freeOrigin,
        route,
        list,
        dep,
        dest,
        hasAirspaces,
        ctrAirports,
        bounds,
        airports,
        navaids,
        radioAirspaces,
        _window$GANavigationW3,
        _yield$Promise$all,
        _yield$Promise$all2,
        aptItems,
        navItems,
        airspaceItems,
        airportsForRadio,
        _args1 = arguments,
        _t10,
        _t11;
      return _regenerator().w(function (_context1) {
        while (1) switch (_context1.p = _context1.n) {
          case 0:
            force = _args1.length > 0 && _args1[0] !== undefined ? _args1[0] : false;
            key = radioToolKey();
            entry = toolState.radio;
            if (!(!force && isCacheFresh(entry, key))) {
              _context1.n = 1;
              break;
            }
            return _context1.a(2);
          case 1:
            if (!(entry.loading && entry.key === key && !force)) {
              _context1.n = 2;
              break;
            }
            return _context1.a(2);
          case 2:
            abortToolRequest('radio');
            entry.loading = true;
            // Im Freiflug bleibt die alte Liste stehen, bis die der neuen Position fertig ist (sonst baut sie sich
            // beim Weiterfliegen jedes Mal leer und dann neu auf).
            if (entry.key !== key && !(String(entry.key || '').startsWith('free:') && key.startsWith('free:'))) entry.data = null;
            entry.key = key;
            entry.error = '';
            entry.controller = ((_window$gaChecklistHo21 = window.gaChecklistHost) === null || _window$gaChecklistHo21 === void 0 || (_window$gaChecklistHo22 = _window$gaChecklistHo21.createAbortController) === null || _window$gaChecklistHo22 === void 0 ? void 0 : _window$gaChecklistHo22.call(_window$gaChecklistHo21)) || new AbortController();
            controller = entry.controller;
            commitAllowed = () => entry.key === key && entry.controller === controller && radioToolKey() === key;
            if (state.view === 'radio') render();
            _context1.p = 3;
            freeOrigin = radioFreeOrigin();
            if (!freeOrigin) {
              _context1.n = 5;
              break;
            }
            _context1.n = 4;
            return ensureFreeRadioTool(entry, freeOrigin, key, controller, commitAllowed);
          case 4:
            return _context1.a(2);
          case 5:
            route = getRoutePoints();
            if (!(!force && route.length >= 2 && typeof window.gaTrackerRadioList === 'function')) {
              _context1.n = 8;
              break;
            }
            _context1.n = 6;
            return window.gaTrackerRadioList().catch(() => null);
          case 6:
            list = _context1.v;
            if (!(list && list.routeKey === radioRouteKey(route))) {
              _context1.n = 8;
              break;
            }
            if (commitAllowed()) {
              _context1.n = 7;
              break;
            }
            return _context1.a(2);
          case 7:
            entry.data = radioDataFromTracker(list, route);
            entry.updatedAt = Date.now();
            return _context1.a(2);
          case 8:
            dep = getCurrentAirport('dep');
            dest = getCurrentAirport('dest');
            if (!(typeof fetchAirportFreq === 'function')) {
              _context1.n = 9;
              break;
            }
            _context1.n = 9;
            return Promise.all([{
              airport: dep,
              type: 'dep'
            }, {
              airport: dest,
              type: 'dest'
            }].filter(row => radioAirportNeedsFrequencyLoad(row.airport.icao)).map(row => loadRadioAirportFrequencies(row.airport.icao, row.type)));
          case 9:
            if (!(route.length >= 2 && typeof fetchRouteAirspaces === 'function')) {
              _context1.n = 13;
              break;
            }
            _context1.p = 10;
            hasAirspaces = typeof activeAirspaces !== 'undefined' && Array.isArray(activeAirspaces) && activeAirspaces.length;
            if (!(force || !hasAirspaces)) {
              _context1.n = 11;
              break;
            }
            _context1.n = 11;
            return fetchRouteAirspaces(route.map(p => ({
              lat: p.lat,
              lng: p.lon
            })));
          case 11:
            _context1.n = 13;
            break;
          case 12:
            _context1.p = 12;
            _t10 = _context1.v;
          case 13:
            if (!(typeof activeAirspaces !== 'undefined' && Array.isArray(activeAirspaces) && typeof fetchAirportFreq === 'function')) {
              _context1.n = 15;
              break;
            }
            if (!(typeof globalAirports !== 'undefined' && !globalAirports && typeof loadGlobalAirports === 'function')) {
              _context1.n = 14;
              break;
            }
            _context1.n = 14;
            return loadGlobalAirports();
          case 14:
            ctrAirports = new Set(activeAirspaces.filter(as => Number(as === null || as === void 0 ? void 0 : as.type) === 4 || /\bCTR\b/i.test((as === null || as === void 0 ? void 0 : as.name) || '')).map(as => {
              var _radioCtrAirport;
              return (_radioCtrAirport = radioCtrAirport(as)) === null || _radioCtrAirport === void 0 ? void 0 : _radioCtrAirport.icao;
            }).filter(Boolean));
            _context1.n = 15;
            return Promise.all(Array.from(ctrAirports).filter(icao => radioAirportNeedsFrequencyLoad(icao)).map(icao => loadRadioAirportFrequencies(icao)));
          case 15:
            bounds = routeBounds(route, 10);
            airports = [];
            navaids = [];
            radioAirspaces = null;
            if (!(bounds && route.length >= 2)) {
              _context1.n = 18;
              break;
            }
            _context1.n = 16;
            return Promise.all([fetchRouteOpenAip('airports', bounds, 120, controller.signal).catch(() => []), fetchRouteOpenAip('navaids', bounds, 120, controller.signal).catch(() => []), fetchRouteOpenAip('airspaces', bounds, 800, controller.signal).catch(() => null)]);
          case 16:
            _yield$Promise$all = _context1.v;
            _yield$Promise$all2 = _slicedToArray(_yield$Promise$all, 3);
            aptItems = _yield$Promise$all2[0];
            navItems = _yield$Promise$all2[1];
            airspaceItems = _yield$Promise$all2[2];
            if (!(Array.isArray(airspaceItems) && (_window$GANavigationW3 = window.GANavigationWarnings) !== null && _window$GANavigationW3 !== void 0 && _window$GANavigationW3.prepareAirspaces)) {
              _context1.n = 17;
              break;
            }
            radioAirspaces = window.GANavigationWarnings.prepareAirspaces(airspaceItems.filter(as => radioAirspaceRouteOrder(as, route) !== null));
            if (!(typeof fetchAirportFreq === 'function')) {
              _context1.n = 17;
              break;
            }
            airportsForRadio = new Set(radioAirspaces.filter(as => Number(as === null || as === void 0 ? void 0 : as.type) === 4 || /\bCTR\b/i.test((as === null || as === void 0 ? void 0 : as.name) || '')).map(as => {
              var _radioCtrAirport2;
              return (_radioCtrAirport2 = radioCtrAirport(as)) === null || _radioCtrAirport2 === void 0 ? void 0 : _radioCtrAirport2.icao;
            }).filter(Boolean));
            _context1.n = 17;
            return Promise.all(Array.from(airportsForRadio).filter(icao => radioAirportNeedsFrequencyLoad(icao)).map(icao => loadRadioAirportFrequencies(icao)));
          case 17:
            airports = aptItems.map(normalizeToolAirport).filter(a => (a === null || a === void 0 ? void 0 : a.icao) && Number.isFinite(a.lat) && Number.isFinite(a.lon) && a.icao !== dep.icao && a.icao !== dest.icao).map(a => _objectSpread(_objectSpread({}, a), {}, {
              routeDist: distancePointToRouteNm(a.lat, a.lon, route)
            })).filter(a => a.routeDist <= 8).sort((a, b) => a.routeDist - b.routeDist).slice(0, 10);
            airports.forEach(a => {
              if (typeof fetchAirportFreq === 'function' && radioAirportNeedsFrequencyLoad(a.icao)) {
                loadRadioAirportFrequencies(a.icao).then(() => {
                  var _window$gaChecklistRe, _window11;
                  if (state.view === 'radio') (_window$gaChecklistRe = (_window11 = window).gaChecklistRefresh) === null || _window$gaChecklistRe === void 0 || _window$gaChecklistRe.call(_window11);
                });
              }
            });
            if (airports.length) setTimeout(() => {
              if (state.view === 'radio') render();
            }, 1100);
            navaids = navItems.filter(n => {
              var _n$geometry;
              return n === null || n === void 0 || (_n$geometry = n.geometry) === null || _n$geometry === void 0 ? void 0 : _n$geometry.coordinates;
            }).map(n => {
              var _n$frequency, _n$frequencies;
              var lat = Number(n.geometry.coordinates[1]),
                lon = Number(n.geometry.coordinates[0]);
              var freq = ((_n$frequency = n.frequency) === null || _n$frequency === void 0 ? void 0 : _n$frequency.value) || n.frequency || ((_n$frequencies = n.frequencies) === null || _n$frequencies === void 0 || (_n$frequencies = _n$frequencies[0]) === null || _n$frequencies === void 0 ? void 0 : _n$frequencies.value) || '';
              return {
                name: n.name || n.identifier || 'Funkfeuer',
                ident: n.identifier || n.designator || '',
                lat,
                lon,
                freq,
                typeLabel: typeof getOpenAipNavaidTypeLabel === 'function' ? getOpenAipNavaidTypeLabel(n.type) : 'Funkfeuer',
                radioKind: GARadioTuningCore.navaidKind(typeof getOpenAipNavaidTypeLabel === 'function' ? getOpenAipNavaidTypeLabel(n.type) : ''),
                routeDist: distancePointToRouteNm(lat, lon, route)
              };
            }).filter(n => n.radioKind && Number.isFinite(n.lat) && Number.isFinite(n.lon) && n.routeDist <= 12).sort((a, b) => a.routeDist - b.routeDist);
          case 18:
            if (commitAllowed()) {
              _context1.n = 19;
              break;
            }
            return _context1.a(2);
          case 19:
            entry.data = {
              dep,
              dest,
              airports,
              navaids,
              radioAirspaces,
              generatedAt: Date.now()
            };
            entry.updatedAt = Date.now();
            _context1.n = 21;
            break;
          case 20:
            _context1.p = 20;
            _t11 = _context1.v;
            if (commitAllowed() && (_t11 === null || _t11 === void 0 ? void 0 : _t11.name) !== 'AbortError') entry.error = 'Radio-Daten konnten nicht geladen werden.';
          case 21:
            _context1.p = 21;
            if (commitAllowed()) {
              entry.loading = false;
              entry.controller = null;
              if (state.view === 'radio') render();
            }
            return _context1.f(21);
          case 22:
            return _context1.a(2);
        }
      }, _callee1, null, [[10, 12], [3, 20, 21, 22]]);
    }));
    return _ensureRadioTool.apply(this, arguments);
  }
  var RADIO_FREE_AIRPORT_NM = 30,
    RADIO_FREE_NAVAID_NM = 40;
  function radioFreeOrigin() {
    return getRoutePoints().length < 2 ? getLiveAircraftPosition() : null;
  }
  function radioToolKey() {
    var origin = radioFreeOrigin();
    return origin ? `free:${origin.lat.toFixed(1)},${origin.lon.toFixed(1)}` : getRouteKey();
  }
  var RADIO_FREE_FREQ_WAIT_MS = 2500;
  function ensureFreeRadioTool(_x15, _x16, _x17, _x18, _x19) {
    return _ensureFreeRadioTool.apply(this, arguments);
  }
  function _ensureFreeRadioTool() {
    _ensureFreeRadioTool = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee10(entry, origin, key, controller, commitAllowed) {
      var _window$GANavigationW4;
      var area, _yield$Promise$all3, _yield$Promise$all4, aptItems, navItems, airspaceItems, radioAirspaces, ctrAirports, airports, loads, settled, all, navaids;
      return _regenerator().w(function (_context10) {
        while (1) switch (_context10.n) {
          case 0:
            // Kurzes Stueck um die Position: dieselbe Luftraum-Auswahl wie entlang einer Route ergibt die
            // Lufträume, in denen das Flugzeug gerade ist (FIS, CTR, TMZ ...).
            area = [{
              lat: origin.lat,
              lon: origin.lon - 0.002
            }, {
              lat: origin.lat,
              lon: origin.lon + 0.002
            }];
            _context10.n = 1;
            return Promise.all([fetchRouteOpenAip('airports', routeBounds([origin], RADIO_FREE_AIRPORT_NM), 250, controller.signal).catch(() => []), fetchRouteOpenAip('navaids', routeBounds([origin], RADIO_FREE_NAVAID_NM), 120, controller.signal).catch(() => []), fetchRouteOpenAip('airspaces', routeBounds([origin], 5), 400, controller.signal).catch(() => null)]);
          case 1:
            _yield$Promise$all3 = _context10.v;
            _yield$Promise$all4 = _slicedToArray(_yield$Promise$all3, 3);
            aptItems = _yield$Promise$all4[0];
            navItems = _yield$Promise$all4[1];
            airspaceItems = _yield$Promise$all4[2];
            radioAirspaces = null;
            if (!(Array.isArray(airspaceItems) && (_window$GANavigationW4 = window.GANavigationWarnings) !== null && _window$GANavigationW4 !== void 0 && _window$GANavigationW4.prepareAirspaces)) {
              _context10.n = 2;
              break;
            }
            radioAirspaces = window.GANavigationWarnings.prepareAirspaces(airspaceItems.filter(as => radioAirspaceRouteOrder(as, area) !== null));
            if (!(typeof fetchAirportFreq === 'function')) {
              _context10.n = 2;
              break;
            }
            ctrAirports = new Set(radioAirspaces.filter(as => Number(as === null || as === void 0 ? void 0 : as.type) === 4 || /\bCTR\b/i.test((as === null || as === void 0 ? void 0 : as.name) || '')).map(as => {
              var _radioCtrAirport3;
              return (_radioCtrAirport3 = radioCtrAirport(as)) === null || _radioCtrAirport3 === void 0 ? void 0 : _radioCtrAirport3.icao;
            }).filter(Boolean));
            _context10.n = 2;
            return Promise.all(Array.from(ctrAirports).filter(icao => radioAirportNeedsFrequencyLoad(icao)).map(icao => loadRadioAirportFrequencies(icao)));
          case 2:
            airports = aptItems.map(normalizeToolAirport).filter(a => (a === null || a === void 0 ? void 0 : a.icao) && Number.isFinite(a.lat) && Number.isFinite(a.lon)).map(a => _objectSpread(_objectSpread({}, a), {}, {
              routeDist: navBetween(origin.lat, origin.lon, a.lat, a.lon).dist
            })).filter(a => a.routeDist <= RADIO_FREE_AIRPORT_NM).sort((a, b) => a.routeDist - b.routeDist).slice(0, 12); // Frequenzen der Plätze kurz abwarten, damit die Liste einmal vollständig erscheint statt Platz für
            // Platz zu wachsen. Was später kommt, zeichnet die Liste gesammelt noch einmal.
            loads = typeof fetchAirportFreq === 'function' ? airports.filter(a => radioAirportNeedsFrequencyLoad(a.icao)).map(a => loadRadioAirportFrequencies(a.icao).catch(() => null)) : [];
            if (!loads.length) {
              _context10.n = 4;
              break;
            }
            settled = false;
            all = Promise.all(loads).then(() => {
              settled = true;
            });
            _context10.n = 3;
            return Promise.race([all, new Promise(resolve => setTimeout(resolve, RADIO_FREE_FREQ_WAIT_MS))]);
          case 3:
            if (!settled) all.then(() => {
              var _window$gaChecklistRe2, _window12;
              if (state.view === 'radio' && commitAllowed()) (_window$gaChecklistRe2 = (_window12 = window).gaChecklistRefresh) === null || _window$gaChecklistRe2 === void 0 || _window$gaChecklistRe2.call(_window12);
            });
          case 4:
            navaids = navItems.filter(n => {
              var _n$geometry2;
              return n === null || n === void 0 || (_n$geometry2 = n.geometry) === null || _n$geometry2 === void 0 ? void 0 : _n$geometry2.coordinates;
            }).map(n => {
              var _n$frequency2, _n$frequencies2;
              var lat = Number(n.geometry.coordinates[1]),
                lon = Number(n.geometry.coordinates[0]);
              var typeLabel = typeof getOpenAipNavaidTypeLabel === 'function' ? getOpenAipNavaidTypeLabel(n.type) : 'Funkfeuer';
              return {
                name: n.name || n.identifier || 'Funkfeuer',
                ident: n.identifier || n.designator || '',
                lat,
                lon,
                freq: ((_n$frequency2 = n.frequency) === null || _n$frequency2 === void 0 ? void 0 : _n$frequency2.value) || n.frequency || ((_n$frequencies2 = n.frequencies) === null || _n$frequencies2 === void 0 || (_n$frequencies2 = _n$frequencies2[0]) === null || _n$frequencies2 === void 0 ? void 0 : _n$frequencies2.value) || '',
                typeLabel,
                radioKind: GARadioTuningCore.navaidKind(typeLabel),
                routeDist: navBetween(origin.lat, origin.lon, lat, lon).dist
              };
            }).filter(n => n.radioKind && Number.isFinite(n.lat) && Number.isFinite(n.lon) && n.routeDist <= RADIO_FREE_NAVAID_NM).sort((a, b) => a.routeDist - b.routeDist).slice(0, 8);
            if (commitAllowed()) {
              _context10.n = 5;
              break;
            }
            return _context10.a(2);
          case 5:
            entry.data = {
              free: true,
              origin,
              area,
              dep: null,
              dest: null,
              airports,
              navaids,
              radioAirspaces,
              generatedAt: Date.now()
            };
            entry.updatedAt = Date.now();
          case 6:
            return _context10.a(2);
        }
      }, _callee10);
    }));
    return _ensureFreeRadioTool.apply(this, arguments);
  }
  function renderAirportContext(key, apt) {
    if (!(apt !== null && apt !== void 0 && apt.icao)) return '';
    var encoded = encodeURIComponent(JSON.stringify(apt));
    return state.radioAirportMenuKey === key ? `
            <div class="route-tool-context">
                <button class="checklist-mini-btn primary" type="button" data-action="nearest-direct" data-airport="${escapeAttr(encoded)}">Direct To</button>
                <button class="checklist-mini-btn" type="button" data-action="airport-info" data-airport="${escapeAttr(encoded)}">Info</button>
                <button class="checklist-mini-btn" type="button" data-action="locate-airport" data-airport="${escapeAttr(encoded)}">${tx('cl.radio.mapButton', '🔎 Karte')}</button>
            </div>
        ` : '';
  }
  function radioFrequencyHtml(value, kind) {
    // Unit suffixes belong to display fields, never to the simulator intent.
    var display = String(value == null ? '' : value).trim();
    var suffix = kind === 'ADF' ? /\s*kHz$/i : kind === 'COM' || kind === 'NAV' ? /\s*MHz$/i : null;
    var numeric = suffix ? display.replace(suffix, '').trim() : display;
    return GARadioTuningCore.html(numeric, kind, numeric);
  }
  function renderRadioFrequencyRows(freqs) {
    var kind = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : 'COM';
    return freqs.map(f => {
      var label = f.label || f.name || tx('cl.radio.frequency', 'Frequenz');
      var target = /XPDR|SQK|SQUAWK|TRANSP/i.test(label) ? 'XPDR' : kind;
      return `<div class="route-tool-freq"><span>${escapeHtml(label)}</span><b>${radioFrequencyHtml(f.value, target)}</b></div>`;
    }).join('');
  }
  function radioNavigationBadge(target) {
    var _globalAirports, _airport$lat, _ref10, _ref11, _airport$lon;
    var airport = typeof globalAirports !== 'undefined' && target !== null && target !== void 0 && target.icao ? (_globalAirports = globalAirports) === null || _globalAirports === void 0 ? void 0 : _globalAirports[target.icao] : null;
    var lat = (_airport$lat = airport === null || airport === void 0 ? void 0 : airport.lat) !== null && _airport$lat !== void 0 ? _airport$lat : target === null || target === void 0 ? void 0 : target.lat,
      lon = (_ref10 = (_ref11 = (_airport$lon = airport === null || airport === void 0 ? void 0 : airport.lon) !== null && _airport$lon !== void 0 ? _airport$lon : airport === null || airport === void 0 ? void 0 : airport.lng) !== null && _ref11 !== void 0 ? _ref11 : target === null || target === void 0 ? void 0 : target.lon) !== null && _ref10 !== void 0 ? _ref10 : target === null || target === void 0 ? void 0 : target.lng;
    if (lat == null || lon == null || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) return '';
    return `<span class="radio-target-nav" data-target-lat="${Number(lat)}" data-target-lon="${Number(lon)}"><span class="radio-target-distance">– NM</span><svg width="22" height="22" viewBox="0 0 20 20" aria-hidden="true" hidden><g><path d="M10 18 V2 M6.5 6 L10 2 L13.5 6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"></path></g></svg></span>`;
  }
  function updateRadioNavigationBadges() {
    if (!bodyEl) return;
    var position = getLiveAircraftPosition();
    Array.prototype.forEach.call(bodyEl.querySelectorAll('.radio-target-nav'), node => {
      var nav = position ? navBetween(position.lat, position.lon, Number(node.dataset.targetLat), Number(node.dataset.targetLon)) : null;
      var valid = nav && Number.isFinite(Number(nav.dist)) && Number.isFinite(Number(nav.brng));
      var distance = node.querySelector('.radio-target-distance');
      var text = valid ? fmtNm(nav.dist) + ' NM' : '– NM';
      if (distance.textContent !== text) distance.textContent = text;
      var arrow = node.querySelector('svg');
      arrow.style.display = valid && Number(nav.dist) > 0 ? 'block' : 'none';
      arrow.removeAttribute('hidden');
      if (valid) {
        var bearing = (Number(nav.brng) % 360 + 360) % 360;
        arrow.querySelector('g').setAttribute('transform', 'rotate(' + bearing + ' 10 10)');
        node.title = tx('cl.radio.bearing', '{deg}° zum Ziel · Norden oben', {
          deg: Math.round(bearing)
        });
      } else node.title = tx('cl.radio.noPosition', 'Keine aktuelle Flugzeugposition');
    });
  }
  function renderFreqBlock(label, apt) {
    var menuKey = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : '';
    var freqs = getFreqLines(apt === null || apt === void 0 ? void 0 : apt.icao);
    var heading = apt !== null && apt !== void 0 && apt.icao ? `${txPhrase(label)} · ${apt.icao}` : txPhrase(label);
    var key = menuKey || `radio_${String(label || '').toLowerCase()}_${(apt === null || apt === void 0 ? void 0 : apt.icao) || 'none'}`;
    var canOpenMenu = !!(apt !== null && apt !== void 0 && apt.icao);
    return `
            <div class="route-tool-section">
                ${canOpenMenu ? `
                    <button class="route-tool-airport-main route-tool-airport-main-heading" type="button" data-action="radio-airport-menu" data-key="${escapeAttr(key)}">
                        <span>
                            <span class="route-tool-section-title">${escapeHtml(heading)}</span>
                            <span class="route-tool-section-sub">${escapeHtml(txPhrase((apt === null || apt === void 0 ? void 0 : apt.name) || ''))}</span>
                        </span>
                        ${radioNavigationBadge(apt)}<span class="checklist-tool-arrow" aria-hidden="true">›</span>
                    </button>
                    ${renderAirportContext(key, apt)}
                ` : `
                    <div class="route-tool-section-title">${escapeHtml(heading)}</div>
                    <div class="route-tool-section-sub">${escapeHtml(txPhrase((apt === null || apt === void 0 ? void 0 : apt.name) || ''))}</div>
                `}
                ${freqs.length ? renderRadioFrequencyRows(freqs) : renderToolEmpty('Frequenzen werden automatisch geladen.')}
            </div>
        `;
  }

  // Aktuell zustaendige Stelle (v700): vom Tracker (EFB und Web mit Tracker), sonst aus der Web-Rechnung.
  function radioCurrentStation() {
    var _window$lastLiveGpsPo3;
    var tracker = window.gaTrackerRadioCurrent;
    if (tracker !== null && tracker !== void 0 && tracker.frequency && Date.now() - (Number(tracker.receivedAt) || 0) < 20000) return tracker;
    var pos = getLiveAircraftPosition();
    if (!pos || typeof getCurrentFrequencyInfo !== 'function') return null;
    var info = getCurrentFrequencyInfo(pos.lat, pos.lon, Number((_window$lastLiveGpsPo3 = window.lastLiveGpsPos) === null || _window$lastLiveGpsPo3 === void 0 ? void 0 : _window$lastLiveGpsPo3.alt));
    var match = /(\d{3}[.,]\d{1,3})/.exec(String((info === null || info === void 0 ? void 0 : info.value) || ''));
    return match ? {
      frequency: match[1].replace(',', '.'),
      name: ''
    } : null;
  }
  function radioRowIsCurrent(row, current) {
    if (!current) return false;
    var same = (a, b) => Number(String(a).replace(',', '.').replace(/\s*MHz$/i, '')) === Number(String(b).replace(',', '.'));
    if (!(row.frequencies || []).some(f => same(f.value, current.frequency))) return false;
    return !current.name || String(row.title || '').trim().toUpperCase() === String(current.name).trim().toUpperCase();
  }
  window.gaChecklistRadioCurrentChanged = function () {
    if (isDrawerOpen() && state.view === 'radio') render();
  };
  function renderRadioTool() {
    var _data$dep, _data$airports, _data$navaids, _data$dest;
    setTitle('Radio');
    var entry = toolState.radio;
    var data = entry.data;
    var free = (data === null || data === void 0 ? void 0 : data.free) === true;
    var airRows = (data === null || data === void 0 ? void 0 : data.trackerEnroute) || (free ? airspaceFreqRows(data.radioAirspaces || [], data.area) : airspaceFreqRows((data === null || data === void 0 ? void 0 : data.radioAirspaces) || activeAirspaces));
    // Im Freiflug zeigt das Abstandsschild rechts schon die Entfernung vom Flugzeug; keine zweite Zeile.
    var distMeta = nm => free ? '' : tx('cl.radio.offRoute', '{nm} NM neben Route', {
      nm
    });
    var currentStation = radioCurrentStation();
    bodyEl.innerHTML = `
            <div class="route-tool-radio-page">
            ${toolTopline('radio')}
            ${entry.error ? `<div class="route-tool-warning">${escapeHtml(entry.error)}</div>` : ''}
            ${free ? `<div class="route-tool-row-meta">${escapeHtml(tx('cl.radio.freeHint', 'Keine Route geplant: Frequenzen rund um das Flugzeug.'))}</div>` : ''}
            ${data && !free ? renderFreqBlock('Start', data.dep, `radio_start_${((_data$dep = data.dep) === null || _data$dep === void 0 ? void 0 : _data$dep.icao) || 'none'}`) : ''}
            <div class="route-tool-section">
                <div class="route-tool-section-title">${free ? escapeHtml(tx('cl.radio.airspacesHere', 'Lufträume hier / FIS')) : 'Enroute / FIS'}</div>
                ${airRows.length ? airRows.map(r => `
                    <div class="route-tool-row route-tool-radio-airspace${radioRowIsCurrent(r, currentStation) ? ' route-tool-radio-current' : ''}">
                        <div class="radio-airspace-heading">
                            <div class="route-tool-row-main">
                                <div class="route-tool-row-title">${escapeHtml(r.title)}</div>
                                <div class="route-tool-row-meta">${radioRowIsCurrent(r, currentStation) ? `<b class="route-tool-radio-now">${escapeHtml(tx('cl.radio.now', 'Jetzt zuständig'))}</b> · ` : ''}${escapeHtml(r.meta)}</div>
                            </div>
                            ${locateButton('locate-radio-airspace', `data-as-idx="${escapeAttr(r.idx)}"`, 'Luftraum auf Karte zeigen')}
                        </div>
                        <div class="route-tool-radio-freqs">${renderRadioFrequencyRows(r.frequencies)}</div>
                    </div>
                `).join('') : renderToolEmpty(entry.loading ? 'Lufträume/FIS werden geladen...' : 'Keine Enroute-Frequenzen gefunden.')}
            </div>
            <div class="route-tool-section">
                <div class="route-tool-section-title">${free ? tx('cl.radio.airportsNear', 'Plätze in der Umgebung') : tx('cl.radio.airportsAlong', 'Plätze entlang der Route')}</div>
                ${data !== null && data !== void 0 && (_data$airports = data.airports) !== null && _data$airports !== void 0 && _data$airports.length ? data.airports.map(a => {
      var freqs = getFreqLines(a.icao);
      var key = `radio_${a.icao}_${Math.round(a.routeDist * 10)}`;
      var open = state.radioAirportMenuKey === key;
      return `<div class="route-tool-row route-tool-radio-airport">
                        <button class="route-tool-airport-main" type="button" data-action="radio-airport-menu" data-key="${escapeAttr(key)}">
                            <span>
                                <span class="route-tool-row-title">${escapeHtml(a.icao)} · ${escapeHtml(a.name)}</span>
                                ${free ? '' : `<span class="route-tool-row-meta">${distMeta(fmtNm(a.routeDist))}</span>`}
                            </span>
                            ${radioNavigationBadge(a)}<span class="checklist-tool-arrow" aria-hidden="true">›</span>
                        </button>
                        ${freqs.length ? `<div class="route-tool-radio-freqs">${renderRadioFrequencyRows(freqs)}</div>` : `<div class="route-tool-row-meta">${tx('cl.radio.freqOnDemand', 'Frequenzen werden bei Bedarf geladen.')}</div>`}
                        ${open ? renderAirportContext(key, a) : ''}
                    </div>`;
    }).join('') : renderToolEmpty(entry.loading ? 'Nahe Plätze werden geladen...' : 'Keine nahen Plätze gefunden.')}
            </div>
            <div class="route-tool-section">
                <div class="route-tool-section-title">${tx('cl.radio.navaids', 'Funkfeuer')}</div>
                ${data !== null && data !== void 0 && (_data$navaids = data.navaids) !== null && _data$navaids !== void 0 && _data$navaids.length ? data.navaids.map(n => `<div class="route-tool-row"><div class="route-tool-row-title radio-target-title"><span>${escapeHtml((n.typeLabel || tx('cl.radio.navaid', 'Funkfeuer')).replace(/^DVOR/, 'VOR'))} ${escapeHtml(n.ident || '')} ${escapeHtml(n.name)}</span>${radioNavigationBadge(n)}</div>${free ? '' : `<div class="route-tool-row-meta">${distMeta(fmtNm(n.routeDist))}</div>`}${n.freq ? renderRadioFrequencyRows([{
      label: tx('cl.radio.frequency', 'Frequenz'),
      value: n.freq
    }], n.radioKind) : ''}</div>`).join('') : renderToolEmpty(entry.loading ? 'Funkfeuer werden geladen...' : 'Keine Funkfeuer entlang der Route gefunden.')}
            </div>
            ${data ? free ? '' : renderFreqBlock('Ziel', data.dest, `radio_dest_${((_data$dest = data.dest) === null || _data$dest === void 0 ? void 0 : _data$dest.icao) || 'none'}`) : renderToolEmpty(entry.loading ? 'Radio-Daten werden geladen...' : 'Keine Radio-Daten.')}
            </div>
        `;
    updateRadioNavigationBadges();
  }
  function refreshVisiblePlaceDetails() {
    if (isDrawerOpen() && (state.view === 'place' || state.view === 'airport-info')) render();
  }
  function ensurePlaceTool() {
    var force = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : false;
    var key = `${getCurrentAirport('dep').icao}|${getCurrentAirport('dest').icao}|${getRouteKey()}`;
    var entry = toolState.place;
    if (!force && isCacheFresh(entry, key, TOOL_CACHE_TTL_MS)) return;
    entry.key = key;
    entry.updatedAt = Date.now();
    entry.data = {
      dep: getCurrentAirport('dep'),
      dest: getCurrentAirport('dest')
    };
    var airports = [entry.data.dep, entry.data.dest].filter(a => (a === null || a === void 0 ? void 0 : a.icao) && /^[A-Z0-9]{4}$/.test(a.icao));
    airports.forEach((apt, idx) => {
      if (typeof fetchAirportFreq === 'function' && !getFreqLines(apt.icao).length) fetchAirportFreq(apt.icao, null, idx === 0 ? 'dep' : 'dest').catch(() => null).then(() => refreshVisiblePlaceDetails());
      if (typeof fetchRunwayDetails === 'function' && !getRunwayText(apt.icao) && Number.isFinite(apt.lat) && Number.isFinite(apt.lon)) {
        var id = `routeToolHiddenRwy_${apt.icao}`;
        var hidden = document.getElementById(id);
        if (!hidden) {
          hidden = document.createElement('div');
          hidden.id = id;
          hidden.style.display = 'none';
          document.body.appendChild(hidden);
        }
        fetchRunwayDetails(apt.lat, apt.lon, id, apt.icao).catch(() => null).then(() => refreshVisiblePlaceDetails());
      }
    });
  }
  function placeMapId(label, apt) {
    var raw = `${label}_${(apt === null || apt === void 0 ? void 0 : apt.icao) || (apt === null || apt === void 0 ? void 0 : apt.name) || ''}_${Number((apt === null || apt === void 0 ? void 0 : apt.lat) || 0).toFixed(3)}_${Number((apt === null || apt === void 0 ? void 0 : apt.lon) || 0).toFixed(3)}`;
    return `routeToolMap_${raw.replace(/[^\w-]/g, '_')}`;
  }
  function placeWeatherId(label, apt) {
    var raw = `${label}_${(apt === null || apt === void 0 ? void 0 : apt.icao) || (apt === null || apt === void 0 ? void 0 : apt.name) || ''}_${Number((apt === null || apt === void 0 ? void 0 : apt.lat) || 0).toFixed(3)}_${Number((apt === null || apt === void 0 ? void 0 : apt.lon) || 0).toFixed(3)}`;
    return `routeToolWx_${raw.replace(/[^\w-]/g, '_')}`;
  }
  function getPlaceMapState() {
    var fallback = {
      sat: false,
      vfr: true
    };
    try {
      var value = localStorage.getItem(PLACE_MAP_MODE_KEY);
      if (!value) return fallback;
      if (value === 'sat') return {
        sat: true,
        vfr: true
      };
      if (value === 'vfr') return fallback;
      var parsed = JSON.parse(value);
      return {
        sat: !!(parsed !== null && parsed !== void 0 && parsed.sat),
        vfr: (parsed === null || parsed === void 0 ? void 0 : parsed.vfr) !== false
      };
    } catch (_) {
      return fallback;
    }
  }
  function setPlaceMapState(nextState) {
    var state = {
      sat: !!(nextState !== null && nextState !== void 0 && nextState.sat),
      vfr: (nextState === null || nextState === void 0 ? void 0 : nextState.vfr) !== false
    };
    try {
      localStorage.setItem(PLACE_MAP_MODE_KEY, JSON.stringify(state));
    } catch (_) {}
    miniMaps.forEach(entry => setPlaceMapEntryState(entry, state));
    if (expandedPlaceMap) setPlaceMapEntryState(expandedPlaceMap, state);
    updatePlaceMapModeButtons(state);
  }
  function togglePlaceMapLayer(layer) {
    var state = getPlaceMapState();
    if (layer === 'sat') state.sat = !state.sat;else state.vfr = !state.vfr;
    setPlaceMapState(state);
  }
  function updatePlaceMapModeButtons() {
    var state = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : getPlaceMapState();
    if (!bodyEl) return;
    bodyEl.querySelectorAll('[data-action="place-map-layer"]').forEach(btn => {
      var active = btn.dataset.layer === 'sat' ? !!state.sat : !!state.vfr;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    if (expandedPlaceMapEl) {
      expandedPlaceMapEl.querySelectorAll('[data-place-map-modal-layer]').forEach(btn => {
        var active = btn.dataset.placeMapModalLayer === 'sat' ? !!state.sat : !!state.vfr;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
  }
  function makePlaceMapLayers() {
    if (typeof L === 'undefined') return null;
    return {
      topo: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
        attribution: 'OpenTopoMap',
        maxZoom: 17
      }),
      sat: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Esri',
        maxZoom: 18
      }),
      aero: L.tileLayer('https://nwy-tiles-api.prod.newaydata.com/tiles/{z}/{x}/{y}.png?path=latest/aero/latest', {
        attribution: 'AeroData / NewayData',
        opacity: 0.68,
        maxNativeZoom: 12,
        maxZoom: 17
      })
    };
  }
  function setPlaceMapEntryState(entry) {
    var state = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : getPlaceMapState();
    if (!(entry !== null && entry !== void 0 && entry.map) || !entry.layers) return;
    var map = entry.map,
      layers = entry.layers;
    [layers.topo, layers.sat, layers.aero].forEach(layer => {
      if (layer && map.hasLayer(layer)) map.removeLayer(layer);
    });
    if (state.sat) {
      layers.sat.addTo(map);
    } else {
      layers.topo.addTo(map);
    }
    if (state.vfr) {
      layers.aero.addTo(map);
    }
    entry.state = {
      sat: !!state.sat,
      vfr: !!state.vfr
    };
  }
  function destroyPlaceMiniMaps() {
    miniMaps.forEach(entry => {
      try {
        entry.map.remove();
      } catch (_) {}
    });
    miniMaps.clear();
  }
  function buildPlaceLeafletMap(el, apt) {
    var _apt$lat, _apt$lon;
    var options = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : {};
    if (!el || typeof L === 'undefined') return null;
    var lat = Number((_apt$lat = apt === null || apt === void 0 ? void 0 : apt.lat) !== null && _apt$lat !== void 0 ? _apt$lat : el.dataset.lat);
    var lon = Number((_apt$lon = apt === null || apt === void 0 ? void 0 : apt.lon) !== null && _apt$lon !== void 0 ? _apt$lon : el.dataset.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      el.textContent = tx('cl.place.noMapPosition', 'Keine Kartenposition');
      return null;
    }
    var interactive = !!options.interactive;
    el.textContent = '';
    var map = L.map(el, {
      zoomControl: interactive,
      dragging: interactive,
      scrollWheelZoom: interactive,
      doubleClickZoom: interactive,
      boxZoom: interactive,
      keyboard: interactive,
      tap: interactive,
      attributionControl: false,
      zoomAnimation: false,
      fadeAnimation: false
    });
    var layers = makePlaceMapLayers();
    if (!layers) {
      el.textContent = tx('cl.place.mapUnavailable', 'Karte nicht verfügbar');
      return null;
    }
    var entry = {
      map,
      layers,
      state: getPlaceMapState(),
      apt
    };
    setPlaceMapEntryState(entry, getPlaceMapState());
    L.circleMarker([lat, lon], {
      radius: options.markerRadius || 6,
      color: '#101820',
      weight: 2,
      fillColor: '#ffda3a',
      fillOpacity: 1
    }).addTo(map);
    map.setView([lat, lon], options.zoom || 13);
    var resizeTimer = setTimeout(() => {
      if (el.isConnected) map.invalidateSize({
        animate: false,
        pan: false
      });
    }, 80);
    map.once('unload', () => clearTimeout(resizeTimer));
    return entry;
  }
  function initPlaceMiniMaps() {
    if (!bodyEl) return;
    bodyEl.querySelectorAll('.route-tool-place-map-host[data-airport]').forEach(el => {
      if (!el.id || miniMaps.has(el.id)) return;
      var apt = decodeAirportDataset(el);
      var entry = buildPlaceLeafletMap(el, apt, {
        zoom: 13,
        markerRadius: 5
      });
      if (entry) miniMaps.set(el.id, entry);
    });
    updatePlaceMapModeButtons();
  }
  function closeExpandedPlaceMap() {
    if (expandedPlaceMap) {
      try {
        expandedPlaceMap.map.remove();
      } catch (_) {}
    }
    expandedPlaceMap = null;
    if (expandedPlaceMapEl) expandedPlaceMapEl.remove();
    expandedPlaceMapEl = null;
  }
  function openExpandedPlaceMap(apt) {
    if (!apt) return;
    closeExpandedPlaceMap();
    var title = `${apt.icao || tx('cl.tool.place', 'Platz')} · ${apt.name || tx('cl.place.map', 'Karte')}`;
    var wrapper = document.createElement('div');
    wrapper.className = 'route-tool-map-modal';
    wrapper.innerHTML = `
            <div class="route-tool-map-modal-panel" role="dialog" aria-modal="true" aria-label="${escapeAttr(title)}">
                <div class="route-tool-map-modal-head">
                    <div>
                        <div class="route-tool-place-label">${tx('cl.place.mapSection', 'Kartenausschnitt')}</div>
                        <div class="route-tool-place-title">${escapeHtml(title)}</div>
                    </div>
                    <div class="route-tool-map-modal-actions">
                        <button class="route-tool-map-toggle" type="button" data-place-map-modal-layer="vfr">VFR</button>
                        <button class="route-tool-map-toggle" type="button" data-place-map-modal-layer="sat">Sat</button>
                        <button class="route-tool-map-close" type="button" aria-label="${tx('cl.place.closeMap', 'Karte schließen')}">${tx('cl.close', 'Schließen')}</button>
                    </div>
                </div>
                <div id="routeToolExpandedPlaceMap" class="route-tool-expanded-map"></div>
            </div>
        `;
    document.body.appendChild(wrapper);
    expandedPlaceMapEl = wrapper;
    var mapHost = wrapper.querySelector('#routeToolExpandedPlaceMap');
    expandedPlaceMap = buildPlaceLeafletMap(mapHost, apt, {
      interactive: true,
      zoom: 14,
      markerRadius: 7
    });
    ['pointerdown', 'wheel', 'keydown'].forEach(type => wrapper.addEventListener(type, resetDrawerIdleTimer, {
      passive: true
    }));
    wrapper.addEventListener('click', event => {
      if (event.target === wrapper || event.target.closest('.route-tool-map-close')) {
        closeExpandedPlaceMap();
        return;
      }
      var layerButton = event.target.closest('[data-place-map-modal-layer]');
      if (layerButton) {
        togglePlaceMapLayer(layerButton.dataset.placeMapModalLayer);
      }
    });
    updatePlaceMapModeButtons();
  }
  function placeCard(label, apt) {
    var detailAction = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : true;
    var coords = Number.isFinite(apt === null || apt === void 0 ? void 0 : apt.lat) && Number.isFinite(apt === null || apt === void 0 ? void 0 : apt.lon) ? `${apt.lat.toFixed(4)}, ${apt.lon.toFixed(4)}` : '—';
    var freqs = airportDisplayFrequencies(apt).slice(0, 5);
    var rwy = airportDisplayRunways(apt);
    var rwyRows = parseRunwayRows(rwy);
    var aip = getAipUrlForAirport(apt);
    var mapId = placeMapId(label, apt);
    var wxId = placeWeatherId(label, apt);
    var hasCoords = Number.isFinite(apt === null || apt === void 0 ? void 0 : apt.lat) && Number.isFinite(apt === null || apt === void 0 ? void 0 : apt.lon);
    var encoded = encodeURIComponent(JSON.stringify(apt || {}));
    var mapState = getPlaceMapState();
    return `
            <div class="route-tool-place-card">
                <div class="route-tool-place-head">
                    <div>
                        <div class="route-tool-place-label">${escapeHtml(txPhrase(label))}</div>
                        <div class="route-tool-place-title">${escapeHtml((apt === null || apt === void 0 ? void 0 : apt.icao) || '—')} · ${escapeHtml(txPhrase((apt === null || apt === void 0 ? void 0 : apt.name) || '—'))}</div>
                    </div>
                    ${detailAction && apt !== null && apt !== void 0 && apt.icao ? `<button class="checklist-mini-btn route-tool-inline-btn" type="button" data-action="airport-info" data-airport="${escapeAttr(encoded)}">Info</button>` : ''}
                </div>
                <div class="route-tool-place-visual">
                    <div class="route-tool-place-map-shell">
                        <div class="route-tool-place-map-toolbar">
                            <button class="route-tool-map-toggle ${mapState.vfr ? 'is-active' : ''}" type="button" data-action="place-map-layer" data-layer="vfr" aria-pressed="${mapState.vfr ? 'true' : 'false'}">VFR</button>
                            <button class="route-tool-map-toggle ${mapState.sat ? 'is-active' : ''}" type="button" data-action="place-map-layer" data-layer="sat" aria-pressed="${mapState.sat ? 'true' : 'false'}">Sat</button>
                            ${hasCoords ? `<button class="route-tool-map-expand" type="button" data-action="place-map-expand" data-airport="${escapeAttr(encoded)}" aria-label="${tx('cl.place.enlargeMap', 'Karte vergrößern')}">⛶</button>` : ''}
                        </div>
                        <div id="${escapeAttr(mapId)}" class="route-tool-mini-map route-tool-place-map-host" data-airport="${escapeAttr(encoded)}" data-lat="${escapeAttr(apt === null || apt === void 0 ? void 0 : apt.lat)}" data-lon="${escapeAttr(apt === null || apt === void 0 ? void 0 : apt.lon)}">
                            <span>${hasCoords ? tx('cl.place.mapLoading', 'Karte lädt…') : tx('cl.place.noMapPosition', 'Keine Kartenposition')}</span>
                        </div>
                    </div>
                </div>
                <div data-place-details>
                <div class="route-tool-place-block">
                    <div class="route-tool-place-block-title">${tx('cl.place.frequencies', 'Frequenzen')}</div>
                    ${freqs.length ? `<div class="route-tool-frequency-chips">${freqs.map(f => `<span>${escapeHtml(f.label)} <b>${GARadioTuningCore.html(f.value, /XPDR|SQK|SQUAWK|TRANSP/i.test(f.label) ? 'XPDR' : 'COM')}</b></span>`).join('')}</div>` : renderToolEmpty('Keine Frequenzen im Cache.')}
                </div>
                <div class="route-tool-place-block">
                    <div class="route-tool-place-block-title">${tx('cl.place.runways', 'Pisten')}</div>
                    ${rwyRows.length ? rwyRows.map(row => `<div class="route-tool-runway-row"><span>${escapeHtml(row.ident)}</span><b>${escapeHtml(row.detail || tx('cl.place.detailsOpen', 'Details offen'))}</b></div>`).join('') : renderToolEmpty('Keine Pistendaten im Cache.')}
                </div>
                </div>
                    <div class="route-tool-place-facts">
                        <div class="route-tool-place-chip"><span>${tx('cl.place.coordinates', 'Koordinaten')}</span><b>${escapeHtml(coords)}</b></div>
                        <div class="route-tool-place-chip"><span>Elevation</span><b>${(apt === null || apt === void 0 ? void 0 : apt.elevation) != null ? `${Math.round(apt.elevation)} ft` : '—'}</b></div>
                    </div>
                <div class="route-tool-place-block">
                    <div class="route-tool-place-block-title">${tx('cl.tool.weather', 'Wetter')}</div>
                    <div id="${escapeAttr(wxId)}" class="route-tool-weather-widget" data-airport="${escapeAttr(encoded)}">${tx('cl.place.weatherOnDemand', 'Wetter lädt bei Bedarf…')}</div>
                </div>
                ${aip ? `<a class="route-tool-link" data-action="airport-aip" data-airport="${escapeAttr(encoded)}" href="${escapeAttr(aip)}" target="_blank" rel="noopener noreferrer">${tx('cl.place.openAip', 'AIP öffnen ↗')}</a>` : ''}
            </div>
        `;
  }
  function renderPlaceEnhancements() {
    initPlaceMiniMaps();
    Array.from(bodyEl.querySelectorAll('.route-tool-weather-widget')).forEach(el => {
      if (el.dataset.loaded === 'true') return;
      var airport = decodeAirportDataset(el);
      if (typeof loadMetarWidget === 'function') {
        el.dataset.loaded = 'true';
        loadMetarWidget((airport === null || airport === void 0 ? void 0 : airport.icao) || null, el.id, airport === null || airport === void 0 ? void 0 : airport.lat, airport === null || airport === void 0 ? void 0 : airport.lon, true, {
          airport,
          responsiveEmbed: true,
          skipRunwayWait: true
        });
      }
    });
  }
  function renderPlaceBody(html) {
    var draft = document.createElement('div');
    draft.innerHTML = html;
    var key = state.view + '|' + Array.from(draft.querySelectorAll('.route-tool-mini-map')).map(el => el.id).join('|');
    if (placeRenderKey !== key || !bodyEl.querySelector('.route-tool-place-card')) {
      destroyPlaceMiniMaps();
      bodyEl.innerHTML = html;
      placeRenderKey = key;
      return;
    }
    var oldCards = bodyEl.querySelectorAll('.route-tool-place-card');
    draft.querySelectorAll('.route-tool-place-card').forEach((card, index) => {
      var current = oldCards[index];
      ['.route-tool-place-head', '.route-tool-place-facts', '[data-place-details]'].forEach(selector => {
        var oldNode = current.querySelector(selector),
          newNode = card.querySelector(selector);
        if (oldNode && newNode && oldNode.innerHTML !== newNode.innerHTML) oldNode.innerHTML = newNode.innerHTML;
      });
    });
  }
  function renderPlaceTool() {
    setTitle('Platz');
    ensurePlaceTool(false);
    var data = toolState.place.data || {
      dep: getCurrentAirport('dep'),
      dest: getCurrentAirport('dest')
    };
    // Freiflug: der naechste Platz zum Flugzeug vorn, aus Nearest (gleiche Abfrage, gleicher Speicher).
    var nearestCard = '';
    if (freeFlightOrigin()) {
      var _toolState$nearest$da, _data$dep2;
      var nearest = (_toolState$nearest$da = toolState.nearest.data) === null || _toolState$nearest$da === void 0 || (_toolState$nearest$da = _toolState$nearest$da.airports) === null || _toolState$nearest$da === void 0 ? void 0 : _toolState$nearest$da[0];
      if (!nearest) ensureNearestTool(false).then(() => {
        if (state.view === 'place') render();
      });else if (nearest.icao !== ((_data$dep2 = data.dep) === null || _data$dep2 === void 0 ? void 0 : _data$dep2.icao)) nearestCard = placeCard('Nächster Platz', nearest);
    }
    renderPlaceBody(`
            ${toolTopline('place')}
            ${nearestCard}
            ${placeCard('Start', data.dep)}
            ${placeCard('Ziel', data.dest)}
        `);
    setTimeout(renderPlaceEnhancements, 0);
  }
  function ensureNearestTool() {
    return _ensureNearestTool.apply(this, arguments);
  }
  function _ensureNearestTool() {
    _ensureNearestTool = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee11() {
      var _window$gaChecklistHo23, _window$gaChecklistHo24;
      var force,
        origin,
        entry,
        originKey,
        movedNm,
        key,
        b,
        items,
        airports,
        _args11 = arguments,
        _t12;
      return _regenerator().w(function (_context11) {
        while (1) switch (_context11.p = _context11.n) {
          case 0:
            force = _args11.length > 0 && _args11[0] !== undefined ? _args11[0] : false;
            origin = getLiveAircraftPosition();
            entry = toolState.nearest;
            if (origin) {
              _context11.n = 1;
              break;
            }
            abortToolRequest('nearest');
            entry.data = null;
            entry.error = 'Keine frische Live-Position. Nearest nutzt bewusst nicht die Karte als Ersatz für das Flugzeug.';
            entry.loading = false;
            if (state.view === 'nearest') render();
            return _context11.a(2);
          case 1:
            originKey = `${origin.lat.toFixed(2)},${origin.lon.toFixed(2)}`;
            movedNm = entry.origin ? navBetween(entry.origin.lat, entry.origin.lon, origin.lat, origin.lon).dist : Infinity;
            key = `nearest:${originKey}`;
            if (!(!force && isCacheFresh(entry, entry.key, NEAREST_CACHE_TTL_MS) && movedNm < NEAREST_MOVE_REFRESH_NM)) {
              _context11.n = 2;
              break;
            }
            return _context11.a(2);
          case 2:
            if (!(entry.loading && !force)) {
              _context11.n = 3;
              break;
            }
            return _context11.a(2);
          case 3:
            abortToolRequest('nearest');
            entry.loading = true;
            entry.key = key;
            entry.origin = origin;
            entry.error = '';
            entry.controller = ((_window$gaChecklistHo23 = window.gaChecklistHost) === null || _window$gaChecklistHo23 === void 0 || (_window$gaChecklistHo24 = _window$gaChecklistHo23.createAbortController) === null || _window$gaChecklistHo24 === void 0 ? void 0 : _window$gaChecklistHo24.call(_window$gaChecklistHo23)) || new AbortController();
            if (state.view === 'nearest') render();
            _context11.p = 4;
            b = routeBounds([{
              lat: origin.lat,
              lon: origin.lon
            }], NEAREST_RADIUS_NM);
            _context11.n = 5;
            return fetchRouteOpenAip('airports', b, 250, entry.controller.signal);
          case 5:
            items = _context11.v;
            airports = items.map(normalizeToolAirport).filter(a => (a === null || a === void 0 ? void 0 : a.icao) && Number.isFinite(a.lat) && Number.isFinite(a.lon)).map(a => _objectSpread(_objectSpread({}, a), {}, {
              nav: navBetween(origin.lat, origin.lon, a.lat, a.lon)
            })).filter(a => a.nav.dist <= NEAREST_RADIUS_NM).sort((a, b) => a.nav.dist - b.nav.dist).slice(0, 30);
            entry.data = {
              origin,
              airports,
              generatedAt: Date.now()
            };
            entry.updatedAt = Date.now();
            _context11.n = 7;
            break;
          case 6:
            _context11.p = 6;
            _t12 = _context11.v;
            if ((_t12 === null || _t12 === void 0 ? void 0 : _t12.name) !== 'AbortError') entry.error = 'Nearest konnte nicht geladen werden.';
          case 7:
            _context11.p = 7;
            entry.loading = false;
            entry.controller = null;
            if (state.view === 'nearest') render();
            return _context11.f(7);
          case 8:
            return _context11.a(2);
        }
      }, _callee11, null, [[4, 6, 7, 8]]);
    }));
    return _ensureNearestTool.apply(this, arguments);
  }
  function airportDisplayRunways(apt) {
    return (typeof formatOpenAipAirportRunways === 'function' ? formatOpenAipAirportRunways(apt) : '') || getRunwayText(apt === null || apt === void 0 ? void 0 : apt.icao);
  }
  function airportDisplayFrequencies(apt) {
    var cached = getFreqLines(apt === null || apt === void 0 ? void 0 : apt.icao);
    return cached.length ? cached : ((apt === null || apt === void 0 ? void 0 : apt.frequencies) || []).filter(f => f && f.value).map(f => ({
      label: f.name || f.label || 'Freq',
      value: f.value
    }));
  }
  function nearestAirportDetails(apt) {
    var rows = parseRunwayRows(airportDisplayRunways(apt));
    var runways = rows.map(row => {
      var match = row.ident.match(/^(0?[1-9]|[12]\d|3[0-6])([LRC]?)(?:\/(0?[1-9]|[12]\d|3[0-6])([LRC]?))?$/i);
      if (!match) return `<span>${escapeHtml(row.ident)}</span>`;
      var number = Number(match[1]);
      var first = ('0' + number).slice(-2) + match[2].toUpperCase();
      var label = match[3] ? first + '/' + ('0' + Number(match[3])).slice(-2) + (match[4] || '').toUpperCase() : first;
      // Approximate magnetic axis from the designator; north is up.
      var radians = number * 10 * Math.PI / 180;
      var dx = Math.sin(radians) * 13,
        dy = Math.cos(radians) * 13;
      return `<span class="route-tool-nearest-runway"><svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><line x1="${16 - dx}" y1="${16 + dy}" x2="${16 + dx}" y2="${16 - dy}" stroke="currentColor" stroke-width="1.5" /></svg><b>${escapeHtml(label)}</b></span>`;
    }).join('');
    var freqs = airportDisplayFrequencies(apt);
    return `<span class="route-tool-nearest-details"><span class="route-tool-nearest-runways">${runways || tx('cl.nearest.noRunways', 'Pisten: keine Angaben')}</span><span class="route-tool-nearest-frequencies">${freqs.length ? freqs.map(f => `<span class="route-tool-nearest-frequency">${escapeHtml(f.label)} <b>${GARadioTuningCore.html(f.value, /XPDR|SQK|SQUAWK|TRANSP/i.test(f.label) ? 'XPDR' : 'COM')}</b></span>`).join('') : tx('cl.nearest.noFrequency', 'Frequenz: keine Angaben')}</span></span>`;
  }
  var nextAirportSelection = null;
  var nextAirportRequests = new Map();
  function requestNextAirportDetails(apt) {
    var request = (kind, load) => {
      var key = kind + ':' + apt.icao;
      if (Date.now() - (nextAirportRequests.get(key) || 0) < TOOL_CACHE_TTL_MS) return;
      nextAirportRequests.set(key, Date.now());
      Promise.resolve().then(load).catch(() => null).then(() => {
        var _window1;
        if (nextAirportSelection) (_window1 = window).gaUpdateNextWaypointAirportInfo.apply(_window1, _toConsumableArray(nextAirportSelection));
      });
    };
    if (!airportDisplayFrequencies(apt).length && typeof fetchAirportFreq === 'function') {
      request('freq', () => fetchAirportFreq(apt.icao, null, null));
    }
    if (!airportDisplayRunways(apt) && typeof fetchRunwayDetails === 'function') {
      request('runways', () => {
        var id = 'routeToolHiddenRwy_' + apt.icao;
        if (!document.getElementById(id)) {
          var hidden = document.createElement('div');
          hidden.id = id;
          hidden.hidden = true;
          document.body.appendChild(hidden);
        }
        return fetchRunwayDetails(apt.lat, apt.lon, id, apt.icao);
      });
    }
  }

  // Shared by standalone telemetry and tracker-hosted EFB/Toolbar telemetry.
  // The first departure and final destination qualify; enroute airports do not.
  window.gaUpdateNextWaypointAirportInfo = function (wp, index, count) {
    var _wp$lon;
    var box = document.getElementById('liveNextWpBox');
    var node = document.getElementById('nextWpAirportDetails');
    if (!box || !node) return false;
    var apt = getCurrentAirport(index === 0 ? 'dep' : 'dest');
    var lon = Number((_wp$lon = wp === null || wp === void 0 ? void 0 : wp.lon) !== null && _wp$lon !== void 0 ? _wp$lon : wp === null || wp === void 0 ? void 0 : wp.lng);
    var waypointCode = String((wp === null || wp === void 0 ? void 0 : wp.icao) || (wp === null || wp === void 0 ? void 0 : wp.icaoCode) || (wp === null || wp === void 0 ? void 0 : wp.name) || (wp === null || wp === void 0 ? void 0 : wp.id) || '').trim().toUpperCase();
    var matchesAirport = waypointCode === apt.icao || Math.abs(Number(wp === null || wp === void 0 ? void 0 : wp.lat) - apt.lat) < 0.0001 && Math.abs(lon - apt.lon) < 0.0001;
    var eligible = !!wp && count >= 2 && (index === 0 || index === count - 1) && /^[A-Z0-9]{4}$/.test(apt.icao) && Number.isFinite(apt.lat) && Number.isFinite(apt.lon) && matchesAirport;
    nextAirportSelection = eligible ? [wp, index, count] : null;
    node.hidden = !eligible;
    box.classList.toggle('has-airport-details', eligible);
    if (!eligible) {
      if (node.innerHTML) node.innerHTML = '';
      node._gaAirportDetailsHtml = '';
      return false;
    }
    var html = nearestAirportDetails(apt);
    if (node._gaAirportDetailsHtml !== html) {
      node.innerHTML = html;
      node._gaAirportDetailsHtml = html;
    }
    requestNextAirportDetails(apt);
    return true;
  };
  function renderNearestTool() {
    var _entry$data3;
    setTitle('Nearest');
    var entry = toolState.nearest;
    var airports = ((_entry$data3 = entry.data) === null || _entry$data3 === void 0 ? void 0 : _entry$data3.airports) || [];
    var list = entry.error && !entry.loading ? '' : airports.length ? airports.map((apt, index) => {
      var key = `${apt.icao}_${index}`;
      var open = state.nearestMenuKey === key;
      var encoded = encodeURIComponent(JSON.stringify(apt));
      return `
                <div class="route-tool-nearest">
                    <button class="route-tool-nearest-main" type="button" data-action="nearest-menu" data-key="${escapeAttr(key)}">
                        <span>
                            <span class="route-tool-row-title">${escapeHtml(apt.icao)} · ${escapeHtml(apt.name)}</span>
                            <span class="route-tool-row-meta">${fmtNm(apt.nav.dist)} NM · ${apt.nav.brng}° ${compassFromBearing(apt.nav.brng)}</span>
                            ${nearestAirportDetails(apt)}
                        </span>
                        <span class="checklist-tool-arrow" aria-hidden="true">›</span>
                    </button>
                    ${open ? `
                        <div class="route-tool-context">
                            <button class="checklist-mini-btn primary" type="button" data-action="nearest-direct" data-airport="${escapeAttr(encoded)}">Direct To</button>
                            <button class="checklist-mini-btn" type="button" data-action="airport-info" data-airport="${escapeAttr(encoded)}">Info</button>
                            <button class="checklist-mini-btn" type="button" data-action="locate-airport" data-airport="${escapeAttr(encoded)}">${tx('cl.radio.mapButton', '🔎 Karte')}</button>
                        </div>
                    ` : ''}
                </div>
            `;
    }).join('') : renderToolEmpty(entry.loading ? 'Nearest wird geladen...' : 'Keine Flugplätze im Umkreis von 50 NM gefunden.');
    bodyEl.innerHTML = `
            ${toolTopline('nearest')}
            ${entry.error && !entry.loading ? `<div class="route-tool-warning">${escapeHtml(txPhrase(entry.error))}</div>` : ''}
            <div class="route-tool-list">${list}</div>
        `;
  }
  function decodeAirportDataset(button) {
    try {
      return normalizeToolAirport(JSON.parse(decodeURIComponent(button.dataset.airport || '')));
    } catch (_) {
      return null;
    }
  }
  function renderAirportInfoTool() {
    setTitle('Platz Info');
    var apt = state.placeInfoAirport;
    if (!apt) {
      state.view = 'place';
      renderPlaceTool();
      return;
    }
    ensurePlaceTool(false);
    renderPlaceBody(`
            <div class="checklist-topline route-tool-topline">
                <button class="checklist-back-btn" type="button" data-action="open-tool" data-tool="${escapeAttr(state.placeInfoReturn || 'place')}">${tx('cl.back', 'Zurück')}</button>
                <button class="checklist-action-btn" type="button" data-action="nearest-direct" data-airport="${escapeAttr(encodeURIComponent(JSON.stringify(apt)))}">Direct To</button>
            </div>
            ${placeCard('Info', apt, false)}
        `);
    setTimeout(renderPlaceEnhancements, 0);
  }

  // EFB only: the tracker fetches cloud checklists when the list opens or on the button.
  var hostChecklistRefreshAt = 0;
  function refreshHostChecklists(trigger) {
    var host = window.gaChecklistHost;
    if (!(host !== null && host !== void 0 && host.refreshChecklists)) return;
    var now = Date.now();
    if (trigger !== 'button' && now - hostChecklistRefreshAt < 2 * 60 * 1000) return;
    hostChecklistRefreshAt = now;
    if (trigger === 'button') setStatus('Checklisten werden aus der Cloud geholt …');
    Promise.resolve(host.refreshChecklists(trigger)).then(result => {
      if (trigger !== 'button') return;
      if (!(result !== null && result !== void 0 && result.ok)) setStatus('Cloud-Abruf fehlgeschlagen. Der letzte Stand bleibt erhalten.', 'warn');else if (result.status === 'app-authority') setStatus('Checklisten kommen gerade direkt aus der verbundenen App.', 'good');else if (result.status === 'recent') setStatus('Gerade erst aktualisiert.', 'good');else setStatus('Checklisten aktualisiert.', 'good');
    }).catch(() => {
      if (trigger === 'button') setStatus('Tracker nicht erreichbar.', 'warn');
    });
  }
  function renderList() {
    var _window$gaChecklistHo1;
    setTitle('Checklists');
    var cards = visibleChecklists().map(checklist => {
      var progress = checkedCount(checklist.id);
      var total = itemCount(checklist);
      var badge = checklist.published && checklist.source === 'custom' ? '<span class="checklist-badge">PUBLIC</span>' : checklist.source === 'community' ? '<span class="checklist-badge">LIVE</span>' : '';
      return `
                <div class="checklist-list-card ${checklist.source === 'builtin' ? 'is-builtin' : ''}">
                    <button class="checklist-list-main" type="button" data-action="open-checklist" data-id="${escapeAttr(checklist.id)}">
                        <span class="checklist-list-title">${escapeHtml(checklist.title)}${badge}</span>
                        <span class="checklist-list-meta">${sourceLabel(checklist)} · ${tx('cl.list.meta', '{chapters} Kapitel · {items} Punkte', {
        chapters: checklist.chapters.length,
        items: itemCount(checklist)
      })} · ${progress}/${total}</span>
                    </button>
                </div>
            `;
    }).join('') || `<div class="checklist-manager-empty">${tx('cl.list.empty', 'Keine Checklisten sichtbar. Im Zahnrad-Menü kannst du Listen einblenden.')}</div>`;
    bodyEl.innerHTML = `
            <div class="checklist-topline">
                <button class="checklist-back-btn" type="button" data-action="home">${tx('cl.back', 'Zurück')}</button>
                <button class="checklist-action-btn primary" type="button" data-action="new">${tx('cl.list.new', 'Neue Checkliste')}</button>
                <button class="checklist-action-btn" type="button" data-action="import-open">Import</button>
                <button class="checklist-icon-btn" type="button" data-action="manager" title="${tx('cl.list.manage', 'Checklists verwalten')}">⚙</button>
                ${(_window$gaChecklistHo1 = window.gaChecklistHost) !== null && _window$gaChecklistHo1 !== void 0 && _window$gaChecklistHo1.refreshChecklists ? `<button class="checklist-icon-btn" type="button" data-action="checklist-cloud-refresh" title="${tx('cl.list.cloudRefresh', 'Checklisten aus der Cloud aktualisieren')}">↻</button>` : ''}
            </div>
            <div class="checklist-list">${cards}</div>
        `;
    maybePullCommunity(false);
  }
  function renderManager() {
    setTitle('Checklist Auswahl');
    var builtinRows = localizedBuiltins().map(checklist => managerRow(checklist, 'toggle-visible')).join('');
    var ownRows = customLists.length ? customLists.map(checklist => managerRow(checklist, 'toggle-visible')).join('') : `<div class="checklist-manager-empty">${tx('cl.manager.noOwn', 'Noch keine eigenen Checklisten.')}</div>`;
    var visibleRows = visibleChecklists().map((checklist, index, arr) => reorderRow(checklist, index, arr.length)).join('') || `<div class="checklist-manager-empty">${tx('cl.manager.noVisible', 'Keine sichtbaren Checklisten.')}</div>`;
    var ownIds = customCommunityIds();
    var communityRows = communityMeta.filter(meta => !ownIds.has(meta.id)).map(meta => {
      var subscribed = !!communitySubscriptions[meta.id];
      return `
                <div class="checklist-manager-row">
                    <input type="checkbox" data-action="toggle-community-sub" data-id="${escapeAttr(meta.id)}" ${subscribed ? 'checked' : ''}>
                    <div class="checklist-manager-main">
                        <div class="checklist-manager-name">${escapeHtml(meta.title)}</div>
                        <div class="checklist-manager-meta">Community · ${tx('cl.list.meta', '{chapters} Kapitel · {items} Punkte', {
        chapters: meta.chapterCount,
        items: meta.itemCount
      })}</div>
                    </div>
                    <button class="checklist-mini-btn" type="button" data-action="copy-community" data-id="${escapeAttr(meta.id)}">${tx('cl.manager.copy', 'Kopie')}</button>
                </div>
            `;
    }).join('') || `<div class="checklist-manager-empty">${tx('cl.manager.noCommunity', 'Keine Community-Listen gefunden.')}</div>`;
    bodyEl.innerHTML = `
            <div class="checklist-topline">
                <button class="checklist-back-btn" type="button" data-action="open-list">${tx('cl.back', 'Zurück')}</button>
                <button class="checklist-action-btn" type="button" data-action="refresh-community">${tx('cl.manager.refreshCommunity', 'Community aktualisieren')}</button>
            </div>
            <div class="checklist-manager-section">
                <div class="checklist-manager-title">${tx('cl.manager.order', 'REIHENFOLGE')}</div>
                ${visibleRows}
            </div>
            <div class="checklist-manager-section">
                <div class="checklist-manager-title">${tx('cl.manager.builtin', 'STANDARD')}</div>
                ${builtinRows}
            </div>
            <div class="checklist-manager-section">
                <div class="checklist-manager-title">${tx('cl.manager.own', 'EIGENE')}</div>
                ${ownRows}
            </div>
            <div class="checklist-manager-section">
                <div class="checklist-manager-title">COMMUNITY</div>
                ${communityRows}
            </div>
        `;
    maybePullCommunity(false);
  }
  function reorderRow(checklist, index, total) {
    return `
            <div class="checklist-manager-row checklist-order-row">
                <div class="checklist-manager-main">
                    <div class="checklist-manager-name">${escapeHtml(checklist.title)}</div>
                    <div class="checklist-manager-meta">${sourceLabel(checklist)} · Position ${index + 1}/${total}</div>
                </div>
                <div class="checklist-order-buttons">
                    <button class="checklist-mini-btn" type="button" data-action="move-checklist-order" data-id="${escapeAttr(checklist.id)}" data-dir="-1" ${index === 0 ? 'disabled' : ''}>↑</button>
                    <button class="checklist-mini-btn" type="button" data-action="move-checklist-order" data-id="${escapeAttr(checklist.id)}" data-dir="1" ${index === total - 1 ? 'disabled' : ''}>↓</button>
                </div>
            </div>
        `;
  }
  function managerRow(checklist, action) {
    var checked = isChecklistVisible(checklist);
    var badge = checklist.published ? ' · ' + tx('cl.manager.published', 'veröffentlicht') : '';
    return `
            <div class="checklist-manager-row">
                <input type="checkbox" data-action="${action}" data-id="${escapeAttr(checklist.id)}" ${checked ? 'checked' : ''}>
                <div class="checklist-manager-main">
                    <div class="checklist-manager-name">${escapeHtml(checklist.title)}</div>
                    <div class="checklist-manager-meta">${sourceLabel(checklist)}${badge} · ${tx('cl.manager.items', '{items} Punkte', {
      items: itemCount(checklist)
    })}</div>
                </div>
            </div>
        `;
  }
  function checkedCount(checklistId) {
    var progress = progressByChecklist[checklistId] || {};
    return Object.values(progress).filter(Boolean).length;
  }
  function activeChapter(checklist) {
    if (!checklist || !checklist.chapters.length) return null;
    return checklist.chapters.find(chapter => chapter.id === state.activeChapterId) || checklist.chapters[0];
  }
  function renderViewer() {
    var checklist = getChecklist(state.selectedId);
    if (!checklist) {
      state.view = 'list';
      renderList();
      return;
    }
    var chapter = activeChapter(checklist);
    if (!chapter) {
      state.view = 'list';
      renderList();
      return;
    }
    pruneProgress(checklist);
    state.activeChapterId = chapter.id;
    persistUiState();
    setTitle('Checkliste');
    var total = itemCount(checklist);
    var done = checkedCount(checklist.id);
    var tabs = checklist.chapters.map(ch => `
            <button class="checklist-tab ${ch.id === chapter.id ? 'is-active' : ''}" type="button" data-action="tab" data-id="${escapeAttr(ch.id)}">
                ${escapeHtml(ch.title)}
            </button>
        `).join('');
    var rows = chapter.items.map(item => {
      var checked = !!(progressByChecklist[checklist.id] && progressByChecklist[checklist.id][item.id]);
      return `
                <label class="checklist-row ${checked ? 'is-checked' : ''}">
                    <input type="checkbox" data-action="toggle-item" data-item-id="${escapeAttr(item.id)}" ${checked ? 'checked' : ''}>
                    <span class="checklist-row-text">${escapeHtml(item.text)}</span>
                </label>
            `;
    }).join('');
    bodyEl.innerHTML = `
            <div class="checklist-viewer-title">${escapeHtml(checklist.title)}${checklist.published && checklist.source === 'custom' ? '<span class="checklist-badge">PUBLIC</span>' : ''}</div>
            <span class="checklist-progress-meta">${sourceLabel(checklist)} · ${tx('cl.viewer.done', '{done}/{total} erledigt', {
      done,
      total
    })}</span>
            <div class="checklist-viewer-controls">
                <button class="checklist-mini-btn" type="button" data-action="open-list">${tx('cl.back', 'Zurück')}</button>
                <button class="checklist-mini-btn" type="button" data-action="reset-progress" data-id="${escapeAttr(checklist.id)}">Reset</button>
                <button class="checklist-icon-btn" type="button" data-action="toggle-actions" title="${tx('cl.viewer.actions', 'Aktionen')}">⚙</button>
            </div>
            ${state.actionMenuOpen ? viewerActionMenu(checklist) : ''}
            <div class="checklist-tabs">${tabs}</div>
            <div class="checklist-rows">${rows}</div>
        `;
  }
  function viewerActionMenu(checklist) {
    var edit = checklist.editable ? `<button class="checklist-mini-btn" type="button" data-action="edit" data-id="${escapeAttr(checklist.id)}">${tx('cl.viewer.edit', 'Bearbeiten')}</button>` : '';
    var del = checklist.editable ? `<button class="checklist-mini-btn danger" type="button" data-action="delete" data-id="${escapeAttr(checklist.id)}">${tx('cl.viewer.delete', 'Löschen')}</button>` : '';
    var unsub = checklist.source === 'community' ? `<button class="checklist-mini-btn danger" type="button" data-action="unsubscribe-community" data-id="${escapeAttr(checklist.communityId)}">${tx('cl.viewer.unsubscribe', 'Abbestellen')}</button>` : '';
    var publish = checklist.source === 'custom' ? `
            <label class="checklist-publish-row">
                <input type="checkbox" data-action="toggle-publish-viewer" data-id="${escapeAttr(checklist.id)}" ${checklist.published ? 'checked' : ''}>
                ${tx('cl.publish', 'Veröffentlichen')}
            </label>
        ` : '';
    return `
            <div class="checklist-action-menu">
                ${publish}
                ${edit}
                <button class="checklist-mini-btn" type="button" data-action="copy" data-id="${escapeAttr(checklist.id)}">${tx('cl.viewer.copy', 'Als Kopie hinzufügen')}</button>
                <button class="checklist-mini-btn" type="button" data-action="export" data-id="${escapeAttr(checklist.id)}">Export</button>
                ${unsub}
                ${del}
            </div>
        `;
  }
  function renderEditor() {
    var draft = state.editorDraft;
    if (!draft) {
      state.view = 'list';
      renderList();
      return;
    }
    setTitle(state.editorMode === 'edit' ? 'Checklist bearbeiten' : 'Neue Checkliste');
    var publishRow = `
            <label class="checklist-publish-row">
                <input type="checkbox" data-field="published" ${draft.published ? 'checked' : ''}>
                ${tx('cl.publish', 'Veröffentlichen')}
            </label>
        `;
    var chapters = draft.chapters.map((chapter, chapterIndex) => {
      var items = chapter.items.map((item, itemIndex) => `
                <div class="checklist-editor-item">
                    <textarea class="checklist-editor-textarea" maxlength="${MAX_TEXT_LENGTH}" data-field="item-text" data-chapter-index="${chapterIndex}" data-item-index="${itemIndex}">${escapeHtml(item.text)}</textarea>
                    <div class="checklist-editor-buttons">
                        <button class="checklist-mini-btn" type="button" data-action="move-item" data-chapter-index="${chapterIndex}" data-item-index="${itemIndex}" data-dir="-1" ${itemIndex === 0 ? 'disabled' : ''}>↑</button>
                        <button class="checklist-mini-btn" type="button" data-action="move-item" data-chapter-index="${chapterIndex}" data-item-index="${itemIndex}" data-dir="1" ${itemIndex === chapter.items.length - 1 ? 'disabled' : ''}>↓</button>
                        <button class="checklist-mini-btn" type="button" data-action="duplicate-item" data-chapter-index="${chapterIndex}" data-item-index="${itemIndex}">+</button>
                        <button class="checklist-mini-btn danger" type="button" data-action="delete-item" data-chapter-index="${chapterIndex}" data-item-index="${itemIndex}">×</button>
                    </div>
                </div>
            `).join('');
      return `
                <div class="checklist-editor-chapter">
                    <div class="checklist-editor-chapter-head">
                        <input class="checklist-editor-input" maxlength="64" value="${escapeAttr(chapter.title)}" data-field="chapter-title" data-chapter-index="${chapterIndex}">
                        <div class="checklist-editor-buttons">
                            <button class="checklist-mini-btn" type="button" data-action="move-chapter" data-chapter-index="${chapterIndex}" data-dir="-1" ${chapterIndex === 0 ? 'disabled' : ''}>↑</button>
                            <button class="checklist-mini-btn" type="button" data-action="move-chapter" data-chapter-index="${chapterIndex}" data-dir="1" ${chapterIndex === draft.chapters.length - 1 ? 'disabled' : ''}>↓</button>
                            <button class="checklist-mini-btn" type="button" data-action="duplicate-chapter" data-chapter-index="${chapterIndex}">+</button>
                            <button class="checklist-mini-btn danger" type="button" data-action="delete-chapter" data-chapter-index="${chapterIndex}">×</button>
                        </div>
                    </div>
                    ${items}
                    <button class="checklist-editor-btn checklist-editor-add-row" type="button" data-action="add-item" data-chapter-index="${chapterIndex}">${tx('cl.editor.addItem', 'Punkt hinzufügen')}</button>
                </div>
            `;
    }).join('');
    bodyEl.innerHTML = `
            <div class="checklist-editor-field">
                <label class="checklist-editor-label" for="checklistEditorTitle">${tx('cl.editor.title', 'Titel')}</label>
                <input id="checklistEditorTitle" class="checklist-editor-input" maxlength="96" value="${escapeAttr(draft.title)}" data-field="title">
            </div>
            ${publishRow}
            <div class="checklist-editor-actions">
                <button class="checklist-editor-btn primary" type="button" data-action="save-editor">${tx('cl.editor.save', 'Speichern')}</button>
                <button class="checklist-editor-btn" type="button" data-action="add-chapter">${tx('cl.editor.addChapter', 'Kapitel hinzufügen')}</button>
                <button class="checklist-editor-btn" type="button" data-action="cancel-editor">${tx('cl.back', 'Zurück')}</button>
            </div>
            <div class="checklist-editor-chapters">${chapters}</div>
        `;
  }
  function renderImport() {
    setTitle('Checklist Import');
    bodyEl.innerHTML = `
            <textarea id="checklistImportText" class="checklist-import-textarea" spellcheck="false"></textarea>
            <div class="checklist-import-actions">
                <button class="checklist-editor-btn primary" type="button" data-action="import-run">${tx('cl.import.run', 'Importieren')}</button>
                <button class="checklist-editor-btn" type="button" data-action="open-list">${tx('cl.back', 'Zurück')}</button>
            </div>
        `;
  }
  function openList() {
    state.view = 'list';
    state.editorDraft = null;
    state.actionMenuOpen = false;
    setStatus('');
    render();
    maybePullKvChecklists();
    maybePullCommunity(false);
  }
  function openChecklist(_x20) {
    return _openChecklist.apply(this, arguments);
  }
  function _openChecklist() {
    _openChecklist = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee12(id) {
      var _checklist$chapters$;
      var chapterId,
        communityId,
        checklist,
        _args12 = arguments;
      return _regenerator().w(function (_context12) {
        while (1) switch (_context12.n) {
          case 0:
            chapterId = _args12.length > 1 && _args12[1] !== undefined ? _args12[1] : '';
            if (!String(id).startsWith('community:')) {
              _context12.n = 1;
              break;
            }
            communityId = String(id).slice('community:'.length);
            _context12.n = 1;
            return ensureCommunityDetail(communityId);
          case 1:
            checklist = getChecklist(id);
            if (checklist) {
              _context12.n = 2;
              break;
            }
            return _context12.a(2);
          case 2:
            state.selectedId = checklist.id;
            state.activeChapterId = chapterId || state.activeChapterId || ((_checklist$chapters$ = checklist.chapters[0]) === null || _checklist$chapters$ === void 0 ? void 0 : _checklist$chapters$.id) || '';
            state.view = 'viewer';
            state.editorDraft = null;
            state.actionMenuOpen = false;
            persistUiState();
            setStatus('');
            render();
          case 3:
            return _context12.a(2);
        }
      }, _callee12);
    }));
    return _openChecklist.apply(this, arguments);
  }
  function makeBlankChecklist() {
    var now = Date.now();
    return {
      id: makeId('custom'),
      title: tx('cl.list.newTitle', 'Neue Checkliste'),
      source: 'custom',
      editable: true,
      published: false,
      communityId: '',
      createdAt: now,
      updatedAt: now,
      chapters: [{
        id: makeId('chap'),
        title: 'Kapitel 1',
        items: [{
          id: makeId('item'),
          text: ''
        }]
      }]
    };
  }
  function copyChecklistForEditing(source) {
    var now = Date.now();
    return {
      id: makeId('custom'),
      title: tx('cl.copyTitle', '{title} Kopie', {
        title: source.title
      }).slice(0, 96),
      source: 'custom',
      editable: true,
      published: false,
      communityId: '',
      createdAt: now,
      updatedAt: now,
      chapters: source.chapters.map(chapter => ({
        id: makeId('chap'),
        title: chapter.title,
        items: chapter.items.map(item => ({
          id: makeId('item'),
          text: item.text
        }))
      }))
    };
  }
  function openNewEditor() {
    state.editorDraft = makeBlankChecklist();
    state.editorMode = 'new';
    state.view = 'editor';
    state.actionMenuOpen = false;
    setStatus('');
    render();
  }
  function openEditEditor(id) {
    var checklist = getChecklist(id);
    if (!checklist) return;
    state.editorDraft = checklist.editable ? clone(checklist) : copyChecklistForEditing(checklist);
    state.editorMode = checklist.editable ? 'edit' : 'copy';
    state.view = 'editor';
    state.actionMenuOpen = false;
    setStatus('');
    render();
  }
  function validateDraft(draft) {
    var title = cleanText(draft === null || draft === void 0 ? void 0 : draft.title, 96);
    if (!title) return 'Titel fehlt.';
    if (draft !== null && draft !== void 0 && draft.published && !getCredentials()) return 'Veröffentlichen braucht Pilot-ID/PIN Login.';
    var chapters = Array.isArray(draft === null || draft === void 0 ? void 0 : draft.chapters) ? draft.chapters : [];
    if (!chapters.length) return 'Mindestens ein Kapitel nötig.';
    if (chapters.length > MAX_CHAPTERS) return tx('cl.validate.maxChapters', 'Maximal {max} Kapitel.', {
      max: MAX_CHAPTERS
    });
    var total = 0;
    for (var i = 0; i < chapters.length; i += 1) {
      var _chapters$i, _chapters$i2;
      if (!cleanText((_chapters$i = chapters[i]) === null || _chapters$i === void 0 ? void 0 : _chapters$i.title, 64)) return tx('cl.validate.chapterTitle', 'Kapitel {n}: Titel fehlt.', {
        n: i + 1
      });
      var items = Array.isArray((_chapters$i2 = chapters[i]) === null || _chapters$i2 === void 0 ? void 0 : _chapters$i2.items) ? chapters[i].items : [];
      var nonEmpty = items.filter(item => cleanText(item === null || item === void 0 ? void 0 : item.text));
      if (!nonEmpty.length) return tx('cl.validate.chapterItem', 'Kapitel {n}: Mindestens ein Punkt nötig.', {
        n: i + 1
      });
      total += nonEmpty.length;
    }
    if (total < 1) return 'Mindestens ein Punkt nötig.';
    if (total > MAX_ITEMS) return tx('cl.validate.maxItems', 'Maximal {max} Punkte.', {
      max: MAX_ITEMS
    });
    return '';
  }
  function saveEditorDraft() {
    return _saveEditorDraft.apply(this, arguments);
  }
  function _saveEditorDraft() {
    _saveEditorDraft = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee13() {
      var _sanitized$chapters$;
      var draft, error, previous, now, sanitized, result, _t13;
      return _regenerator().w(function (_context13) {
        while (1) switch (_context13.p = _context13.n) {
          case 0:
            draft = state.editorDraft;
            if (draft) {
              _context13.n = 1;
              break;
            }
            return _context13.a(2);
          case 1:
            error = validateDraft(draft);
            if (!error) {
              _context13.n = 2;
              break;
            }
            setStatus(error, 'error');
            return _context13.a(2);
          case 2:
            previous = customLists.find(item => item.id === draft.id);
            now = Date.now();
            sanitized = sanitizeChecklist(draft, {
              id: safeId(draft.id, 'custom'),
              source: 'custom',
              editable: true,
              preserveIds: true
            });
            sanitized.createdAt = Number(draft.createdAt || now);
            sanitized.updatedAt = now;
            if (sanitized.published && !sanitized.communityId) sanitized.communityId = (previous === null || previous === void 0 ? void 0 : previous.communityId) || sanitized.id;
            upsertCustom(sanitized);
            state.selectedId = sanitized.id;
            state.activeChapterId = ((_sanitized$chapters$ = sanitized.chapters[0]) === null || _sanitized$chapters$ === void 0 ? void 0 : _sanitized$chapters$.id) || '';
            state.view = 'viewer';
            state.editorDraft = null;
            state.editorMode = '';
            state.actionMenuOpen = false;
            persistUiState();
            setStatus('Lokal gespeichert.', 'good');
            render();
            _context13.p = 3;
            if (!sanitized.published) {
              _context13.n = 5;
              break;
            }
            _context13.n = 4;
            return publishCommunityChecklist(sanitized);
          case 4:
            _context13.n = 6;
            break;
          case 5:
            if (!(previous !== null && previous !== void 0 && previous.published)) {
              _context13.n = 6;
              break;
            }
            _context13.n = 6;
            return unpublishCommunityChecklist(previous);
          case 6:
            _context13.n = 7;
            return backupChecklistToKv(sanitized);
          case 7:
            result = _context13.v;
            if (result === 'synced') setStatus(sanitized.published ? 'Gespeichert und veröffentlicht.' : 'Gespeichert und gesichert.', 'good');
            _context13.n = 9;
            break;
          case 8:
            _context13.p = 8;
            _t13 = _context13.v;
            setStatus(`${txPhrase('Lokal gespeichert.')} ${txPhrase(communityStatusMessage(_t13))}`, 'warn');
          case 9:
            return _context13.a(2);
        }
      }, _callee13, null, [[3, 8]]);
    }));
    return _saveEditorDraft.apply(this, arguments);
  }
  function upsertCustom(checklist) {
    var idx = customLists.findIndex(item => item.id === checklist.id);
    if (idx >= 0) customLists[idx] = checklist;else customLists.push(checklist);
    saveCustomLists();
  }
  function deleteChecklist(_x21) {
    return _deleteChecklist.apply(this, arguments);
  }
  function _deleteChecklist() {
    _deleteChecklist = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee14(id) {
      var checklist, _t14, _t15;
      return _regenerator().w(function (_context14) {
        while (1) switch (_context14.p = _context14.n) {
          case 0:
            checklist = getChecklist(id);
            if (!(!checklist || !checklist.editable)) {
              _context14.n = 1;
              break;
            }
            return _context14.a(2);
          case 1:
            if (confirm(tx('cl.confirmDelete', 'Checkliste "{title}" löschen?', {
              title: checklist.title
            }))) {
              _context14.n = 2;
              break;
            }
            return _context14.a(2);
          case 2:
            customLists = customLists.filter(item => item.id !== id);
            delete progressByChecklist[id];
            delete visibilityPrefs[id];
            saveCustomLists();
            saveProgress();
            writeJson(VISIBLE_STORAGE_KEY, visibilityPrefs);
            if (!checklist.published) {
              _context14.n = 6;
              break;
            }
            _context14.p = 3;
            _context14.n = 4;
            return unpublishCommunityChecklist(checklist);
          case 4:
            _context14.n = 6;
            break;
          case 5:
            _context14.p = 5;
            _t14 = _context14.v;
          case 6:
            if (state.selectedId === id) {
              state.selectedId = '';
              state.activeChapterId = '';
              state.view = 'list';
              persistUiState();
            }
            setStatus('Gelöscht.', 'good');
            render();
            _context14.p = 7;
            _context14.n = 8;
            return saveKvIndex();
          case 8:
            _context14.n = 10;
            break;
          case 9:
            _context14.p = 9;
            _t15 = _context14.v;
            setStatus('Lokal gelöscht, Cloud-Index nicht aktualisiert.', 'warn');
          case 10:
            return _context14.a(2);
        }
      }, _callee14, null, [[7, 9], [3, 5]]);
    }));
    return _deleteChecklist.apply(this, arguments);
  }
  function resetProgress(id) {
    delete progressByChecklist[id];
    saveProgress();
    setStatus('Fortschritt zurückgesetzt.', 'good');
    render();
  }
  function pruneProgress(checklist) {
    var progress = progressByChecklist[checklist.id];
    if (!progress) return;
    var valid = new Set();
    checklist.chapters.forEach(chapter => chapter.items.forEach(item => valid.add(item.id)));
    var changed = false;
    Object.keys(progress).forEach(id => {
      if (!valid.has(id)) {
        delete progress[id];
        changed = true;
      }
    });
    if (changed) saveProgress();
  }
  function toggleItem(itemId, checked) {
    var checklist = getChecklist(state.selectedId);
    if (!checklist) return;
    if (!progressByChecklist[checklist.id]) progressByChecklist[checklist.id] = {};
    if (checked) progressByChecklist[checklist.id][itemId] = true;else delete progressByChecklist[checklist.id][itemId];
    saveProgress();
    render();
  }
  function moveInArray(arr, index, dir) {
    var nextIndex = index + dir;
    if (!Array.isArray(arr) || index < 0 || nextIndex < 0 || index >= arr.length || nextIndex >= arr.length) return false;
    var _arr$splice = arr.splice(index, 1),
      _arr$splice2 = _slicedToArray(_arr$splice, 1),
      item = _arr$splice2[0];
    arr.splice(nextIndex, 0, item);
    return true;
  }
  function duplicateChapter(index) {
    var _draft$chapters;
    var draft = state.editorDraft;
    var chapter = draft === null || draft === void 0 || (_draft$chapters = draft.chapters) === null || _draft$chapters === void 0 ? void 0 : _draft$chapters[index];
    if (!draft || !chapter || draft.chapters.length >= MAX_CHAPTERS) return;
    draft.chapters.splice(index + 1, 0, {
      id: makeId('chap'),
      title: `${chapter.title} Kopie`.slice(0, 64),
      items: chapter.items.map(item => ({
        id: makeId('item'),
        text: item.text
      }))
    });
    render();
  }
  function duplicateItem(chapterIndex, itemIndex) {
    var _state$editorDraft;
    var items = (_state$editorDraft = state.editorDraft) === null || _state$editorDraft === void 0 || (_state$editorDraft = _state$editorDraft.chapters) === null || _state$editorDraft === void 0 || (_state$editorDraft = _state$editorDraft[chapterIndex]) === null || _state$editorDraft === void 0 ? void 0 : _state$editorDraft.items;
    if (!items || !items[itemIndex]) return;
    items.splice(itemIndex + 1, 0, {
      id: makeId('item'),
      text: items[itemIndex].text
    });
    render();
  }
  function addChapter() {
    var draft = state.editorDraft;
    if (!draft || draft.chapters.length >= MAX_CHAPTERS) {
      setStatus(tx('cl.validate.maxChapters', 'Maximal {max} Kapitel.', {
        max: MAX_CHAPTERS
      }), 'error');
      return;
    }
    draft.chapters.push({
      id: makeId('chap'),
      title: `Kapitel ${draft.chapters.length + 1}`,
      items: [{
        id: makeId('item'),
        text: ''
      }]
    });
    render();
  }
  function addItem(chapterIndex) {
    var _state$editorDraft2;
    var chapter = (_state$editorDraft2 = state.editorDraft) === null || _state$editorDraft2 === void 0 || (_state$editorDraft2 = _state$editorDraft2.chapters) === null || _state$editorDraft2 === void 0 ? void 0 : _state$editorDraft2[chapterIndex];
    if (!chapter) return;
    chapter.items.push({
      id: makeId('item'),
      text: ''
    });
    render();
  }
  function deleteChapter(index) {
    var draft = state.editorDraft;
    if (!draft || draft.chapters.length <= 1) {
      setStatus('Mindestens ein Kapitel bleibt nötig.', 'error');
      return;
    }
    draft.chapters.splice(index, 1);
    render();
  }
  function deleteItem(chapterIndex, itemIndex) {
    var _state$editorDraft3;
    var items = (_state$editorDraft3 = state.editorDraft) === null || _state$editorDraft3 === void 0 || (_state$editorDraft3 = _state$editorDraft3.chapters) === null || _state$editorDraft3 === void 0 || (_state$editorDraft3 = _state$editorDraft3[chapterIndex]) === null || _state$editorDraft3 === void 0 ? void 0 : _state$editorDraft3.items;
    if (!items || items.length <= 1) {
      setStatus('Mindestens ein Punkt bleibt nötig.', 'error');
      return;
    }
    items.splice(itemIndex, 1);
    render();
  }
  function encodeUtf8Base64(text) {
    var binary = encodeURIComponent(text).replace(/%([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    return btoa(binary);
  }
  function decodeUtf8Base64(text) {
    var binary = atob(text);
    var encoded = '';
    for (var i = 0; i < binary.length; i += 1) encoded += `%${binary.charCodeAt(i).toString(16).padStart(2, '0')}`;
    return decodeURIComponent(encoded);
  }
  function sharePayload(checklist) {
    return {
      version: 1,
      checklist: {
        title: checklist.title,
        chapters: checklist.chapters.map(chapter => ({
          title: chapter.title,
          items: chapter.items.map(item => ({
            text: item.text
          }))
        }))
      }
    };
  }
  function exportChecklist(_x22) {
    return _exportChecklist.apply(this, arguments);
  }
  function _exportChecklist() {
    _exportChecklist = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee15(id) {
      var checklist, code, _t16;
      return _regenerator().w(function (_context15) {
        while (1) switch (_context15.p = _context15.n) {
          case 0:
            checklist = getChecklist(id);
            if (checklist) {
              _context15.n = 1;
              break;
            }
            return _context15.a(2);
          case 1:
            code = SHARE_PREFIX + encodeUtf8Base64(JSON.stringify(sharePayload(checklist)));
            _context15.p = 2;
            if (!(!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function')) {
              _context15.n = 3;
              break;
            }
            throw new Error('clipboard_unavailable');
          case 3:
            _context15.n = 4;
            return navigator.clipboard.writeText(code);
          case 4:
            setStatus('Share-Code kopiert.', 'good');
            _context15.n = 6;
            break;
          case 5:
            _context15.p = 5;
            _t16 = _context15.v;
            window.prompt(txPhrase('Share-Code'), code);
            setStatus('Share-Code bereit.', 'good');
          case 6:
            return _context15.a(2);
        }
      }, _callee15, null, [[2, 5]]);
    }));
    return _exportChecklist.apply(this, arguments);
  }
  function decodeShareCode(raw) {
    var code = String(raw || '').trim();
    if (!code) throw new Error('empty');
    if (code.startsWith('{')) {
      var _payload = JSON.parse(code);
      return (_payload === null || _payload === void 0 ? void 0 : _payload.checklist) || _payload;
    }
    if (code.startsWith(SHARE_PREFIX)) code = code.slice(SHARE_PREFIX.length);
    code = code.replace(/\s+/g, '');
    var payload = JSON.parse(decodeUtf8Base64(code));
    return (payload === null || payload === void 0 ? void 0 : payload.checklist) || payload;
  }
  function importChecklist() {
    return _importChecklist.apply(this, arguments);
  }
  function _importChecklist() {
    _importChecklist = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee16() {
      var textarea, _fresh$chapters$, incoming, now, fresh, result, _t17, _t18;
      return _regenerator().w(function (_context16) {
        while (1) switch (_context16.p = _context16.n) {
          case 0:
            textarea = document.getElementById('checklistImportText');
            _context16.p = 1;
            incoming = decodeShareCode((textarea === null || textarea === void 0 ? void 0 : textarea.value) || '');
            now = Date.now();
            fresh = sanitizeChecklist(incoming, {
              id: makeId('custom'),
              source: 'custom',
              editable: true,
              preserveIds: false
            });
            fresh.createdAt = now;
            fresh.updatedAt = now;
            fresh.published = false;
            fresh.communityId = '';
            if (fresh.chapters.length) {
              _context16.n = 2;
              break;
            }
            throw new Error('empty_checklist');
          case 2:
            upsertCustom(fresh);
            state.selectedId = fresh.id;
            state.activeChapterId = ((_fresh$chapters$ = fresh.chapters[0]) === null || _fresh$chapters$ === void 0 ? void 0 : _fresh$chapters$.id) || '';
            state.view = 'viewer';
            persistUiState();
            setStatus('Importiert.', 'good');
            render();
            _context16.p = 3;
            _context16.n = 4;
            return backupChecklistToKv(fresh);
          case 4:
            result = _context16.v;
            if (result === 'synced') setStatus('Importiert und gesichert.', 'good');
            _context16.n = 6;
            break;
          case 5:
            _context16.p = 5;
            _t17 = _context16.v;
            setStatus('Importiert, Cloud nicht erreichbar.', 'warn');
          case 6:
            _context16.n = 8;
            break;
          case 7:
            _context16.p = 7;
            _t18 = _context16.v;
            setStatus('Import-Code ungültig.', 'error');
          case 8:
            return _context16.a(2);
        }
      }, _callee16, null, [[3, 5], [1, 7]]);
    }));
    return _importChecklist.apply(this, arguments);
  }
  function getSyncBaseUrl() {
    try {
      if (typeof SYNC_URL !== 'undefined' && SYNC_URL) return SYNC_URL;
    } catch (_) {}
    return 'https://ga-proxy.einherjer.workers.dev/api/sync/';
  }
  function getProxyBaseUrl() {
    return getSyncBaseUrl().replace(/\/api\/sync\/?$/, '').replace(/\/$/, '');
  }
  function getCommunityApiUrl() {
    var path = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : '';
    return `${getProxyBaseUrl()}/api/checklists/community${path}`;
  }
  function getCredentials() {
    var id = typeof window.getSyncId === 'function' ? window.getSyncId() : localStorage.getItem('ga_sync_id') || localStorage.getItem('ga_saved_id') || '';
    var pin = typeof window.getSyncPin === 'function' ? window.getSyncPin() : localStorage.getItem('ga_sync_pin') || localStorage.getItem('ga_saved_pin') || '';
    var cleanId = String(id || '').trim();
    var cleanPin = String(pin || '').trim();
    if (!cleanId || !cleanPin) return null;
    return {
      id: cleanId,
      pin: cleanPin
    };
  }
  function encodedSyncId(id) {
    return encodeURIComponent(id).replace(/%/g, '_');
  }
  function kvIndexKey() {
    var credentials = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : getCredentials();
    return credentials ? `CHKIDX_${encodedSyncId(credentials.id)}` : '';
  }
  function kvChecklistKey(checklistId) {
    var credentials = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : getCredentials();
    return credentials ? `CHK_${encodedSyncId(credentials.id)}_${safeId(checklistId, 'custom')}` : '';
  }
  function kvFetch(_x23, _x24) {
    return _kvFetch.apply(this, arguments);
  }
  function _kvFetch() {
    _kvFetch = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee17(key, credentials) {
      var url;
      return _regenerator().w(function (_context17) {
        while (1) switch (_context17.n) {
          case 0:
            url = `${getSyncBaseUrl()}${encodeURIComponent(key)}?pin=${encodeURIComponent(credentials.pin)}`;
            return _context17.a(2, fetch(url, {
              headers: {
                'X-Pilot-PIN': credentials.pin
              }
            }));
        }
      }, _callee17);
    }));
    return _kvFetch.apply(this, arguments);
  }
  function kvGet(_x25, _x26) {
    return _kvGet.apply(this, arguments);
  }
  function _kvGet() {
    _kvGet = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee18(key, credentials) {
      var res;
      return _regenerator().w(function (_context18) {
        while (1) switch (_context18.n) {
          case 0:
            _context18.n = 1;
            return kvFetch(key, credentials);
          case 1:
            res = _context18.v;
            if (!(res.status === 404)) {
              _context18.n = 2;
              break;
            }
            return _context18.a(2, null);
          case 2:
            if (res.ok) {
              _context18.n = 3;
              break;
            }
            throw new Error(`kv_get_${res.status}`);
          case 3:
            return _context18.a(2, res.json());
        }
      }, _callee18);
    }));
    return _kvGet.apply(this, arguments);
  }
  function kvPut(_x27, _x28, _x29) {
    return _kvPut.apply(this, arguments);
  }
  function _kvPut() {
    _kvPut = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee19(key, payload, credentials) {
      var url, res;
      return _regenerator().w(function (_context19) {
        while (1) switch (_context19.n) {
          case 0:
            url = `${getSyncBaseUrl()}${encodeURIComponent(key)}?pin=${encodeURIComponent(credentials.pin)}`;
            _context19.n = 1;
            return fetch(url, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Pilot-PIN': credentials.pin
              },
              body: JSON.stringify(_objectSpread(_objectSpread({}, payload), {}, {
                pin: credentials.pin
              })),
              keepalive: true
            });
          case 1:
            res = _context19.v;
            if (res.ok) {
              _context19.n = 2;
              break;
            }
            throw new Error(`kv_put_${res.status}`);
          case 2:
            return _context19.a(2, res.json());
        }
      }, _callee19);
    }));
    return _kvPut.apply(this, arguments);
  }
  function kvIndexPayload(credentials) {
    return {
      kind: 'checklist-index-v1',
      syncId: credentials.id,
      lastModified: Date.now(),
      entries: customLists.map(checklist => ({
        id: checklist.id,
        title: checklist.title,
        updatedAt: checklist.updatedAt,
        chapterCount: checklist.chapters.length,
        itemCount: itemCount(checklist),
        published: !!checklist.published,
        communityId: checklist.communityId || ''
      }))
    };
  }
  function saveKvIndex() {
    return _saveKvIndex.apply(this, arguments);
  }
  function _saveKvIndex() {
    _saveKvIndex = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee20() {
      var credentials;
      return _regenerator().w(function (_context20) {
        while (1) switch (_context20.n) {
          case 0:
            credentials = getCredentials();
            if (credentials) {
              _context20.n = 1;
              break;
            }
            return _context20.a(2, 'local');
          case 1:
            _context20.n = 2;
            return kvPut(kvIndexKey(credentials), kvIndexPayload(credentials), credentials);
          case 2:
            return _context20.a(2, 'synced');
        }
      }, _callee20);
    }));
    return _saveKvIndex.apply(this, arguments);
  }
  function backupChecklistToKv(_x30) {
    return _backupChecklistToKv.apply(this, arguments);
  }
  function _backupChecklistToKv() {
    _backupChecklistToKv = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee21(checklist) {
      var credentials;
      return _regenerator().w(function (_context21) {
        while (1) switch (_context21.n) {
          case 0:
            credentials = getCredentials();
            if (credentials) {
              _context21.n = 1;
              break;
            }
            return _context21.a(2, 'local');
          case 1:
            _context21.n = 2;
            return kvPut(kvChecklistKey(checklist.id, credentials), {
              kind: 'checklist-v1',
              checklist,
              lastModified: Date.now()
            }, credentials);
          case 2:
            _context21.n = 3;
            return saveKvIndex();
          case 3:
            return _context21.a(2, 'synced');
        }
      }, _callee21);
    }));
    return _backupChecklistToKv.apply(this, arguments);
  }
  function maybePullKvChecklists() {
    return _maybePullKvChecklists.apply(this, arguments);
  }
  function _maybePullKvChecklists() {
    _maybePullKvChecklists = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee22() {
      var force,
        credentials,
        now,
        index,
        remoteLists,
        fetchedRemoteIds,
        failedRemoteIds,
        _iterator4,
        _step4,
        _entry,
        payload,
        checklist,
        changed,
        remoteEntries,
        pendingUploads,
        _iterator5,
        _step5,
        _checklist,
        entrySignature,
        nextIndex,
        _args22 = arguments,
        _t19,
        _t20,
        _t21,
        _t22,
        _t23;
      return _regenerator().w(function (_context22) {
        while (1) switch (_context22.p = _context22.n) {
          case 0:
            force = _args22.length > 0 && _args22[0] !== undefined ? _args22[0] : false;
            if (!window.gaChecklistHost) {
              _context22.n = 1;
              break;
            }
            return _context22.a(2);
          case 1:
            credentials = getCredentials();
            if (!(!credentials || kvPullInProgress)) {
              _context22.n = 2;
              break;
            }
            return _context22.a(2);
          case 2:
            now = Date.now();
            if (!(!force && now - lastKvPullAt < 60000)) {
              _context22.n = 3;
              break;
            }
            return _context22.a(2);
          case 3:
            kvPullInProgress = true;
            lastKvPullAt = now;
            _context22.p = 4;
            _context22.n = 5;
            return kvGet(kvIndexKey(credentials), credentials);
          case 5:
            _t19 = _context22.v;
            if (_t19) {
              _context22.n = 6;
              break;
            }
            _t19 = {
              kind: 'checklist-index-v1',
              lastModified: 0,
              entries: []
            };
          case 6:
            index = _t19;
            if (Array.isArray(index.entries)) {
              _context22.n = 7;
              break;
            }
            return _context22.a(2);
          case 7:
            remoteLists = [];
            fetchedRemoteIds = new Set();
            failedRemoteIds = new Set();
            _iterator4 = _createForOfIteratorHelper(index.entries.slice(0, 80));
            _context22.p = 8;
            _iterator4.s();
          case 9:
            if ((_step4 = _iterator4.n()).done) {
              _context22.n = 14;
              break;
            }
            _entry = _step4.value;
            _context22.p = 10;
            _context22.n = 11;
            return kvGet(kvChecklistKey(_entry.id, credentials), credentials);
          case 11:
            payload = _context22.v;
            checklist = sanitizeCustomList((payload === null || payload === void 0 ? void 0 : payload.checklist) || payload);
            if (checklist) {
              remoteLists.push(checklist);
              fetchedRemoteIds.add(checklist.id);
            }
            _context22.n = 13;
            break;
          case 12:
            _context22.p = 12;
            _t20 = _context22.v;
            failedRemoteIds.add(String((_entry === null || _entry === void 0 ? void 0 : _entry.id) || ''));
          case 13:
            _context22.n = 9;
            break;
          case 14:
            _context22.n = 16;
            break;
          case 15:
            _context22.p = 15;
            _t21 = _context22.v;
            _iterator4.e(_t21);
          case 16:
            _context22.p = 16;
            _iterator4.f();
            return _context22.f(16);
          case 17:
            changed = false;
            remoteLists.forEach(remote => {
              var idx = customLists.findIndex(local => local.id === remote.id);
              if (idx < 0) {
                customLists.push(remote);
                changed = true;
              } else if (Number(remote.updatedAt || 0) > Number(customLists[idx].updatedAt || 0)) {
                customLists[idx] = remote;
                changed = true;
              }
            });
            if (changed) {
              saveCustomLists();
              if (state.view === 'list' || state.view === 'manager' || state.view === 'home') render();
              setStatus('Cloud-Listen aktualisiert.', 'good');
            }

            // Der Cloud-Index war historisch nicht fuer alle bereits lokal
            // vorhandenen Listen vollstaendig. Nach dem nicht-destruktiven Pull
            // wird deshalb nur das hochgeladen, was fehlt oder lokal neuer ist.
            // Fehlgeschlagene Remote-Abrufe werden dabei nie ueberschrieben.
            remoteEntries = new Map(index.entries.map(entry => [String((entry === null || entry === void 0 ? void 0 : entry.id) || ''), entry]));
            pendingUploads = customLists.filter(checklist => {
              var remote = remoteEntries.get(checklist.id);
              if (failedRemoteIds.has(checklist.id)) return false;
              if (!remote || !fetchedRemoteIds.has(checklist.id)) return true;
              return Number(checklist.updatedAt || 0) > Number(remote.updatedAt || 0);
            });
            _iterator5 = _createForOfIteratorHelper(pendingUploads);
            _context22.p = 18;
            _iterator5.s();
          case 19:
            if ((_step5 = _iterator5.n()).done) {
              _context22.n = 21;
              break;
            }
            _checklist = _step5.value;
            _context22.n = 20;
            return kvPut(kvChecklistKey(_checklist.id, credentials), {
              kind: 'checklist-v1',
              checklist: _checklist,
              lastModified: Date.now()
            }, credentials);
          case 20:
            _context22.n = 19;
            break;
          case 21:
            _context22.n = 23;
            break;
          case 22:
            _context22.p = 22;
            _t22 = _context22.v;
            _iterator5.e(_t22);
          case 23:
            _context22.p = 23;
            _iterator5.f();
            return _context22.f(23);
          case 24:
            entrySignature = entries => JSON.stringify((entries || []).map(entry => ({
              id: String((entry === null || entry === void 0 ? void 0 : entry.id) || ''),
              updatedAt: Number((entry === null || entry === void 0 ? void 0 : entry.updatedAt) || 0),
              chapterCount: Number((entry === null || entry === void 0 ? void 0 : entry.chapterCount) || 0),
              itemCount: Number((entry === null || entry === void 0 ? void 0 : entry.itemCount) || 0),
              published: !!(entry !== null && entry !== void 0 && entry.published),
              communityId: String((entry === null || entry === void 0 ? void 0 : entry.communityId) || '')
            })).sort((a, b) => a.id.localeCompare(b.id)));
            nextIndex = kvIndexPayload(credentials);
            if (!(pendingUploads.length || entrySignature(index.entries) !== entrySignature(nextIndex.entries))) {
              _context22.n = 26;
              break;
            }
            _context22.n = 25;
            return kvPut(kvIndexKey(credentials), nextIndex, credentials);
          case 25:
            if (!changed && (state.view === 'list' || state.view === 'manager')) {
              setStatus('Lokale Listen in der Cloud ergänzt.', 'good');
            }
          case 26:
            _context22.n = 28;
            break;
          case 27:
            _context22.p = 27;
            _t23 = _context22.v;
            if (state.view === 'list' || state.view === 'manager') setStatus('Cloud-Listen nicht erreichbar.', 'warn');
          case 28:
            _context22.p = 28;
            kvPullInProgress = false;
            return _context22.f(28);
          case 29:
            return _context22.a(2);
        }
      }, _callee22, null, [[18, 22, 23, 24], [10, 12], [8, 15, 16, 17], [4, 27, 28, 29]]);
    }));
    return _maybePullKvChecklists.apply(this, arguments);
  }
  function maybePullCommunity() {
    return _maybePullCommunity.apply(this, arguments);
  }
  function _maybePullCommunity() {
    _maybePullCommunity = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee23() {
      var force,
        now,
        _window$gaRunWhenAwak,
        _window13,
        res,
        _data2,
        nextMeta,
        known,
        _args23 = arguments,
        _t24;
      return _regenerator().w(function (_context23) {
        while (1) switch (_context23.p = _context23.n) {
          case 0:
            force = _args23.length > 0 && _args23[0] !== undefined ? _args23[0] : false;
            if (!window.gaChecklistHost) {
              _context23.n = 1;
              break;
            }
            return _context23.a(2);
          case 1:
            if (!communityPullInProgress) {
              _context23.n = 2;
              break;
            }
            return _context23.a(2);
          case 2:
            now = Date.now();
            if (!(!force && !isCommunityUiActive())) {
              _context23.n = 3;
              break;
            }
            return _context23.a(2);
          case 3:
            if (!isNetworkSleeping('checklists.community')) {
              _context23.n = 4;
              break;
            }
            (_window$gaRunWhenAwak = (_window13 = window).gaRunWhenAwake) === null || _window$gaRunWhenAwak === void 0 || _window$gaRunWhenAwak.call(_window13, 'checklists-community', () => maybePullCommunity(true));
            return _context23.a(2);
          case 4:
            if (!(!force && now - lastCommunityPullAt < COMMUNITY_POLL_INTERVAL_MS)) {
              _context23.n = 5;
              break;
            }
            return _context23.a(2);
          case 5:
            if (acquireCommunityPollLock(force)) {
              _context23.n = 6;
              break;
            }
            return _context23.a(2);
          case 6:
            communityPullInProgress = true;
            lastCommunityPullAt = now;
            _context23.p = 7;
            _context23.n = 8;
            return fetch(`${getCommunityApiUrl()}?limit=120&t=${Date.now()}`, {
              cache: 'no-store'
            });
          case 8:
            res = _context23.v;
            if (res.ok) {
              _context23.n = 9;
              break;
            }
            throw new Error(`community_${res.status}`);
          case 9:
            _context23.n = 10;
            return res.json();
          case 10:
            _data2 = _context23.v;
            nextMeta = Array.isArray(_data2.items) ? _data2.items.map(sanitizeCommunityMeta).filter(Boolean) : [];
            known = new Set(nextMeta.map(meta => meta.id));
            Object.keys(communitySubscriptions).forEach(id => {
              if (!known.has(id)) {
                delete communitySubscriptions[id];
                delete communityCache[id];
              }
            });
            communityMeta = nextMeta;
            saveCommunityState();
            _context23.n = 11;
            return refreshSubscribedCommunityContent(false);
          case 11:
            if (state.view === 'manager' || state.view === 'list' || state.view === 'home') render();
            _context23.n = 13;
            break;
          case 12:
            _context23.p = 12;
            _t24 = _context23.v;
            if (state.view === 'manager') setStatus('Community nicht erreichbar.', 'warn');
          case 13:
            _context23.p = 13;
            communityPullInProgress = false;
            return _context23.f(13);
          case 14:
            return _context23.a(2);
        }
      }, _callee23, null, [[7, 12, 13, 14]]);
    }));
    return _maybePullCommunity.apply(this, arguments);
  }
  function ensureCommunityDetail(_x31) {
    return _ensureCommunityDetail.apply(this, arguments);
  }
  function _ensureCommunityDetail() {
    _ensureCommunityDetail = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee24(id) {
      var meta, cached, res, data, checklist;
      return _regenerator().w(function (_context24) {
        while (1) switch (_context24.n) {
          case 0:
            meta = communityMeta.find(item => item.id === id);
            cached = communityCache[id];
            if (!(cached && (!meta || Number(cached.communityUpdatedAt || 0) >= Number(meta.updatedAt || 0)))) {
              _context24.n = 1;
              break;
            }
            return _context24.a(2, cached);
          case 1:
            _context24.n = 2;
            return fetch(`${getCommunityApiUrl(`/${encodeURIComponent(id)}`)}?t=${Date.now()}`, {
              cache: 'no-store'
            });
          case 2:
            res = _context24.v;
            if (res.ok) {
              _context24.n = 3;
              break;
            }
            throw new Error(`community_detail_${res.status}`);
          case 3:
            _context24.n = 4;
            return res.json();
          case 4:
            data = _context24.v;
            checklist = communityChecklistFromRecord(data.checklist || data);
            if (checklist) {
              _context24.n = 5;
              break;
            }
            throw new Error('community_detail_invalid');
          case 5:
            communityCache[id] = checklist;
            saveCommunityState();
            pruneProgress(checklist);
            return _context24.a(2, checklist);
        }
      }, _callee24);
    }));
    return _ensureCommunityDetail.apply(this, arguments);
  }
  function refreshSubscribedCommunityContent() {
    return _refreshSubscribedCommunityContent.apply(this, arguments);
  }
  function _refreshSubscribedCommunityContent() {
    _refreshSubscribedCommunityContent = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee25() {
      var force,
        ids,
        _iterator6,
        _step6,
        _loop3,
        _args26 = arguments,
        _t26;
      return _regenerator().w(function (_context26) {
        while (1) switch (_context26.p = _context26.n) {
          case 0:
            force = _args26.length > 0 && _args26[0] !== undefined ? _args26[0] : false;
            ids = Object.keys(communitySubscriptions).filter(id => communitySubscriptions[id]);
            _iterator6 = _createForOfIteratorHelper(ids);
            _context26.p = 1;
            _loop3 = /*#__PURE__*/_regenerator().m(function _loop3() {
              var id, meta, cached, _t25;
              return _regenerator().w(function (_context25) {
                while (1) switch (_context25.p = _context25.n) {
                  case 0:
                    id = _step6.value;
                    meta = communityMeta.find(item => item.id === id);
                    cached = communityCache[id];
                    if (!(!force && cached && meta && Number(cached.communityUpdatedAt || 0) >= Number(meta.updatedAt || 0))) {
                      _context25.n = 1;
                      break;
                    }
                    return _context25.a(2, 1);
                  case 1:
                    _context25.p = 1;
                    _context25.n = 2;
                    return ensureCommunityDetail(id);
                  case 2:
                    _context25.n = 4;
                    break;
                  case 3:
                    _context25.p = 3;
                    _t25 = _context25.v;
                  case 4:
                    return _context25.a(2);
                }
              }, _loop3, null, [[1, 3]]);
            });
            _iterator6.s();
          case 2:
            if ((_step6 = _iterator6.n()).done) {
              _context26.n = 5;
              break;
            }
            return _context26.d(_regeneratorValues(_loop3()), 3);
          case 3:
            if (!_context26.v) {
              _context26.n = 4;
              break;
            }
            return _context26.a(3, 4);
          case 4:
            _context26.n = 2;
            break;
          case 5:
            _context26.n = 7;
            break;
          case 6:
            _context26.p = 6;
            _t26 = _context26.v;
            _iterator6.e(_t26);
          case 7:
            _context26.p = 7;
            _iterator6.f();
            return _context26.f(7);
          case 8:
            return _context26.a(2);
        }
      }, _callee25, null, [[1, 6, 7, 8]]);
    }));
    return _refreshSubscribedCommunityContent.apply(this, arguments);
  }
  function setCommunitySubscribed(_x32, _x33) {
    return _setCommunitySubscribed.apply(this, arguments);
  }
  function _setCommunitySubscribed() {
    _setCommunitySubscribed = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee26(id, subscribed) {
      var _t27;
      return _regenerator().w(function (_context27) {
        while (1) switch (_context27.p = _context27.n) {
          case 0:
            if (!subscribed) {
              _context27.n = 5;
              break;
            }
            communitySubscriptions[id] = true;
            setStatus('Lade Community-Liste...', '');
            _context27.p = 1;
            _context27.n = 2;
            return ensureCommunityDetail(id);
          case 2:
            setStatus('Community-Liste abonniert.', 'good');
            _context27.n = 4;
            break;
          case 3:
            _context27.p = 3;
            _t27 = _context27.v;
            delete communitySubscriptions[id];
            setStatus('Community-Liste nicht erreichbar.', 'error');
          case 4:
            _context27.n = 6;
            break;
          case 5:
            delete communitySubscriptions[id];
            delete communityCache[id];
            setStatus('Community-Liste abbestellt.', 'good');
          case 6:
            saveCommunityState();
            render();
          case 7:
            return _context27.a(2);
        }
      }, _callee26, null, [[1, 3]]);
    }));
    return _setCommunitySubscribed.apply(this, arguments);
  }
  function copyCommunity(_x34) {
    return _copyCommunity.apply(this, arguments);
  }
  function _copyCommunity() {
    _copyCommunity = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee27(id) {
      var checklist, _t28;
      return _regenerator().w(function (_context28) {
        while (1) switch (_context28.p = _context28.n) {
          case 0:
            _context28.p = 0;
            _context28.n = 1;
            return ensureCommunityDetail(id);
          case 1:
            checklist = _context28.v;
            _context28.n = 2;
            return copyChecklistToCustom(checklist);
          case 2:
            _context28.n = 4;
            break;
          case 3:
            _context28.p = 3;
            _t28 = _context28.v;
            setStatus('Community-Kopie nicht möglich.', 'error');
          case 4:
            return _context28.a(2);
        }
      }, _callee27, null, [[0, 3]]);
    }));
    return _copyCommunity.apply(this, arguments);
  }
  function copyChecklistToCustom(_x35) {
    return _copyChecklistToCustom.apply(this, arguments);
  }
  function _copyChecklistToCustom() {
    _copyChecklistToCustom = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee28(source) {
      var _copy$chapters$;
      var copy, _t29;
      return _regenerator().w(function (_context29) {
        while (1) switch (_context29.p = _context29.n) {
          case 0:
            if (source) {
              _context29.n = 1;
              break;
            }
            return _context29.a(2);
          case 1:
            copy = copyChecklistForEditing(source);
            upsertCustom(copy);
            state.selectedId = copy.id;
            state.activeChapterId = ((_copy$chapters$ = copy.chapters[0]) === null || _copy$chapters$ === void 0 ? void 0 : _copy$chapters$.id) || '';
            state.view = 'viewer';
            state.actionMenuOpen = false;
            persistUiState();
            setStatus('Als eigene Kopie hinzugefügt.', 'good');
            render();
            _context29.p = 2;
            _context29.n = 3;
            return backupChecklistToKv(copy);
          case 3:
            _context29.n = 5;
            break;
          case 4:
            _context29.p = 4;
            _t29 = _context29.v;
          case 5:
            return _context29.a(2);
        }
      }, _callee28, null, [[2, 4]]);
    }));
    return _copyChecklistToCustom.apply(this, arguments);
  }
  function publicChecklistPayload(checklist) {
    return {
      id: checklist.communityId || checklist.id,
      title: checklist.title,
      updatedAt: checklist.updatedAt,
      chapters: checklist.chapters.map(chapter => ({
        id: chapter.id,
        title: chapter.title,
        items: chapter.items.map(item => ({
          id: item.id,
          text: item.text
        }))
      }))
    };
  }
  function communityResponseError(_x36, _x37) {
    return _communityResponseError.apply(this, arguments);
  }
  function _communityResponseError() {
    _communityResponseError = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee29(res, fallback) {
      var message, _data3, text, error, _t30, _t31;
      return _regenerator().w(function (_context30) {
        while (1) switch (_context30.p = _context30.n) {
          case 0:
            message = fallback || `community_${res.status}`;
            _context30.p = 1;
            _context30.n = 2;
            return res.json();
          case 2:
            _data3 = _context30.v;
            message = (_data3 === null || _data3 === void 0 ? void 0 : _data3.error) || (_data3 === null || _data3 === void 0 ? void 0 : _data3.message) || message;
            _context30.n = 7;
            break;
          case 3:
            _context30.p = 3;
            _t30 = _context30.v;
            _context30.p = 4;
            _context30.n = 5;
            return res.text();
          case 5:
            text = _context30.v;
            if (text) message = text.slice(0, 180);
            _context30.n = 7;
            break;
          case 6:
            _context30.p = 6;
            _t31 = _context30.v;
          case 7:
            error = new Error(message);
            error.status = res.status;
            return _context30.a(2, error);
        }
      }, _callee29, null, [[4, 6], [1, 3]]);
    }));
    return _communityResponseError.apply(this, arguments);
  }
  function communityStatusMessage(error) {
    var status = Number((error === null || error === void 0 ? void 0 : error.status) || 0);
    var message = String((error === null || error === void 0 ? void 0 : error.message) || '');
    if (status === 401) return 'Community: Pilot-ID/PIN nicht bestätigt.';
    if (status === 403) return 'Community: Nur der Ersteller darf das ändern.';
    if (status === 404 || /not found|unexpected token/i.test(message)) return 'Community-Worker noch nicht aktualisiert.';
    if (status === 503) return 'Community: KV-Binding fehlt im Worker.';
    if (status >= 500) return 'Community-Serverfehler.';
    if (/failed to fetch|network/i.test(message)) return 'Community nicht erreichbar.';
    return 'Community-Änderung fehlgeschlagen.';
  }
  function publishCommunityChecklist(_x38) {
    return _publishCommunityChecklist.apply(this, arguments);
  }
  function _publishCommunityChecklist() {
    _publishCommunityChecklist = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee30(checklist) {
      var credentials, res, data, communityId, idx;
      return _regenerator().w(function (_context31) {
        while (1) switch (_context31.n) {
          case 0:
            credentials = getCredentials();
            if (credentials) {
              _context31.n = 1;
              break;
            }
            throw new Error('publish_requires_login');
          case 1:
            _context31.n = 2;
            return fetch(getCommunityApiUrl(), {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Pilot-ID': credentials.id,
                'X-Pilot-PIN': credentials.pin
              },
              body: JSON.stringify({
                action: 'publish',
                checklist: publicChecklistPayload(checklist)
              })
            });
          case 2:
            res = _context31.v;
            if (res.ok) {
              _context31.n = 4;
              break;
            }
            _context31.n = 3;
            return communityResponseError(res, `publish_${res.status}`);
          case 3:
            throw _context31.v;
          case 4:
            _context31.n = 5;
            return res.json();
          case 5:
            data = _context31.v;
            communityId = data.id || checklist.communityId || checklist.id;
            idx = customLists.findIndex(item => item.id === checklist.id);
            if (idx >= 0) {
              customLists[idx].published = true;
              customLists[idx].communityId = communityId;
              customLists[idx].communityUpdatedAt = data.updatedAt ? Number(data.updatedAt) : Date.now();
              saveCustomLists();
            }
            _context31.n = 6;
            return maybePullCommunity(true);
          case 6:
            return _context31.a(2, data);
        }
      }, _callee30);
    }));
    return _publishCommunityChecklist.apply(this, arguments);
  }
  function unpublishCommunityChecklist(_x39) {
    return _unpublishCommunityChecklist.apply(this, arguments);
  }
  function _unpublishCommunityChecklist() {
    _unpublishCommunityChecklist = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee31(checklist) {
      var credentials, id, res;
      return _regenerator().w(function (_context32) {
        while (1) switch (_context32.n) {
          case 0:
            credentials = getCredentials();
            if (!(!credentials || !(checklist.communityId || checklist.id))) {
              _context32.n = 1;
              break;
            }
            throw new Error('unpublish_requires_login');
          case 1:
            id = checklist.communityId || checklist.id;
            _context32.n = 2;
            return fetch(getCommunityApiUrl(), {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Pilot-ID': credentials.id,
                'X-Pilot-PIN': credentials.pin
              },
              body: JSON.stringify({
                action: 'unpublish',
                id
              })
            });
          case 2:
            res = _context32.v;
            if (res.ok) {
              _context32.n = 4;
              break;
            }
            _context32.n = 3;
            return communityResponseError(res, `unpublish_${res.status}`);
          case 3:
            throw _context32.v;
          case 4:
            delete communitySubscriptions[id];
            delete communityCache[id];
            communityMeta = communityMeta.filter(meta => meta.id !== id);
            saveCommunityState();
            return _context32.a(2, res.json());
        }
      }, _callee31);
    }));
    return _unpublishCommunityChecklist.apply(this, arguments);
  }
  function setCustomPublished(_x40, _x41) {
    return _setCustomPublished.apply(this, arguments);
  }
  function _setCustomPublished() {
    _setCustomPublished = _asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee32(id, published) {
      var checklist, idx, previous, _t32;
      return _regenerator().w(function (_context33) {
        while (1) switch (_context33.p = _context33.n) {
          case 0:
            checklist = getChecklist(id);
            if (!(!checklist || checklist.source !== 'custom')) {
              _context33.n = 1;
              break;
            }
            return _context33.a(2);
          case 1:
            if (!(published && !getCredentials())) {
              _context33.n = 2;
              break;
            }
            setStatus('Veröffentlichen braucht Pilot-ID/PIN Login.', 'error');
            render();
            return _context33.a(2);
          case 2:
            idx = customLists.findIndex(item => item.id === id);
            if (!(idx < 0)) {
              _context33.n = 3;
              break;
            }
            return _context33.a(2);
          case 3:
            previous = clone(customLists[idx]);
            customLists[idx].published = !!published;
            if (published && !customLists[idx].communityId) customLists[idx].communityId = customLists[idx].id;
            customLists[idx].updatedAt = Date.now();
            saveCustomLists();
            _context33.p = 4;
            if (!published) {
              _context33.n = 6;
              break;
            }
            _context33.n = 5;
            return publishCommunityChecklist(customLists[idx]);
          case 5:
            setStatus('Veröffentlicht.', 'good');
            _context33.n = 8;
            break;
          case 6:
            _context33.n = 7;
            return unpublishCommunityChecklist(previous);
          case 7:
            customLists[idx].published = false;
            saveCustomLists();
            setStatus('Veröffentlichung entfernt.', 'good');
          case 8:
            _context33.n = 9;
            return backupChecklistToKv(customLists[idx]);
          case 9:
            _context33.n = 11;
            break;
          case 10:
            _context33.p = 10;
            _t32 = _context33.v;
            customLists[idx] = previous;
            saveCustomLists();
            setStatus(communityStatusMessage(_t32), 'error');
          case 11:
            render();
          case 12:
            return _context33.a(2);
        }
      }, _callee32, null, [[4, 10]]);
    }));
    return _setCustomPublished.apply(this, arguments);
  }
  function handleClick(event) {
    var _window$gaChecklistHo10, _window$gaChecklistHo11, _window$gaChecklistHo12, _window$gaChecklistHo13;
    var button = event.target.closest('[data-action]');
    if (!button || !bodyEl.contains(button)) return;
    if (button.disabled || button.getAttribute('aria-disabled') === 'true') return;
    var action = button.dataset.action;
    if (action === 'weather-ai-refresh') {
      void refreshWeatherAi();
      return;
    }
    if (action === 'checklist-cloud-refresh') {
      refreshHostChecklists('button');
      return;
    }
    if (action === 'mission-flightplan-transfer' && (_window$gaChecklistHo10 = window.gaChecklistHost) !== null && _window$gaChecklistHo10 !== void 0 && _window$gaChecklistHo10.transferFlightPlan) {
      window.gaChecklistHost.transferFlightPlan(button.dataset.target);
      return;
    }
    // EFB/Toolbar: read a route planned in the simulator, then confirm or discard it.
    if (action === 'mission-flightplan-fetch' && (_window$gaChecklistHo11 = window.gaChecklistHost) !== null && _window$gaChecklistHo11 !== void 0 && _window$gaChecklistHo11.fetchFlightPlan) {
      window.gaChecklistHost.fetchFlightPlan(button.dataset.source);
      return;
    }
    if (action === 'mission-flightplan-import' && (_window$gaChecklistHo12 = window.gaChecklistHost) !== null && _window$gaChecklistHo12 !== void 0 && _window$gaChecklistHo12.importFlightPlan) {
      window.gaChecklistHost.importFlightPlan(button.dataset.decision);
      return;
    }
    if ((_window$gaChecklistHo13 = window.gaChecklistHost) !== null && _window$gaChecklistHo13 !== void 0 && _window$gaChecklistHo13.cargoAction && ['cargo-load', 'cargo-unload', 'cargo-replace', 'cargo-boardbook-time'].includes(action)) {
      var itemId = button.dataset.itemId || '';
      button.disabled = true;
      setStatus('Tracker verarbeitet die Aktion …');
      Promise.resolve(window.gaChecklistHost.cargoAction(action, itemId, button.dataset.field)).then(ok => setStatus(ok ? 'Aktion bestätigt.' : 'Aktion konnte nicht ausgeführt werden.', ok ? 'good' : 'warn')).catch(() => setStatus('Tracker-Aktion fehlgeschlagen.', 'warn')).finally(() => render());
      return;
    }
    var id = button.dataset.id || '';
    var chapterIndex = Number(button.dataset.chapterIndex);
    var itemIndex = Number(button.dataset.itemIndex);
    var dir = Number(button.dataset.dir || 0);
    if (action === 'home') {
      abortOtherToolRequests('');
      state.view = 'home';
      state.editorDraft = null;
      state.actionMenuOpen = false;
      state.nearestMenuKey = '';
      state.placeInfoAirport = null;
      setStatus('');
      render();
    } else if (action === 'open-tool') {
      openTool(button.dataset.tool || '', false);
    } else if (action === 'refresh-tool') {
      openTool(button.dataset.tool || state.view, true);
    } else if (action === 'toggle-mission-story') {
      state.missionStoryExpanded = !state.missionStoryExpanded;
      render();
    } else if (action === 'mission-control-open-cargo') {
      var _window$gaTrackerExec2;
      var phase = String(((_window$gaTrackerExec2 = window.gaTrackerExecutionControl) === null || _window$gaTrackerExec2 === void 0 ? void 0 : _window$gaTrackerExec2.phase) || '').toLowerCase();
      var cargoMode = phase === 'on_task' ? 'pickup' : /^(arrival|end_unloading|end_ready|closing)$/.test(phase) ? 'unload' : 'load';
      if (typeof window.openMissionCargoDialog === 'function') window.openMissionCargoDialog(cargoMode);
    } else if (action === 'mission-control-intent') {
      var _window$gaTrackerExec3, _window10;
      var intent = String(button.dataset.missionIntent || '');
      if (!intent || window.gaMissionControlIntentPending === true) return;
      var confirmed = true;
      if (intent === 'abort_mission') {
        var _window$GAMissionCont2;
        var prompt = typeof ((_window$GAMissionCont2 = window.GAMissionControlUiCore) === null || _window$GAMissionCont2 === void 0 ? void 0 : _window$GAMissionCont2.abortConfirmation) === 'function' ? window.GAMissionControlUiCore.abortConfirmation() : 'Mission wirklich abbrechen?';
        try {
          confirmed = window.confirm(prompt);
        } catch (_) {
          confirmed = false;
        }
      }
      if (!confirmed) return;
      var submit = intent === 'abort_mission' && typeof window.gaAbortTrackerMission === 'function' ? window.gaAbortTrackerMission({
        skipConfirm: true,
        reason: 'mission-control'
      }) : (_window$gaTrackerExec3 = (_window10 = window).gaTrackerExecutionSubmitIntent) === null || _window$gaTrackerExec3 === void 0 ? void 0 : _window$gaTrackerExec3.call(_window10, intent);
      Promise.resolve(submit).finally(() => {
        if (state.view === 'mission') render();
      });
    } else if (action === 'open-list') {
      abortOtherToolRequests('');
      openList();
    } else if (action === 'open-checklist') {
      openChecklist(id).catch(() => setStatus('Checkliste nicht erreichbar.', 'error'));
    } else if (action === 'manager') {
      state.view = 'manager';
      state.actionMenuOpen = false;
      setStatus('');
      render();
    } else if (action === 'refresh-community') {
      maybePullCommunity(true);
    } else if (action === 'move-checklist-order') {
      if (moveChecklistOrder(id, dir)) {
        setStatus('Reihenfolge gespeichert.', 'good');
        render();
      }
    } else if (action === 'tab') {
      state.activeChapterId = id;
      persistUiState();
      render();
    } else if (action === 'new') {
      openNewEditor();
    } else if (action === 'edit') {
      openEditEditor(id);
    } else if (action === 'copy') {
      copyChecklistToCustom(getChecklist(id));
    } else if (action === 'copy-community') {
      copyCommunity(id);
    } else if (action === 'delete') {
      deleteChecklist(id);
    } else if (action === 'reset-progress') {
      resetProgress(id);
    } else if (action === 'export') {
      exportChecklist(id);
    } else if (action === 'import-open') {
      state.view = 'import';
      state.actionMenuOpen = false;
      setStatus('');
      render();
    } else if (action === 'import-run') {
      importChecklist();
    } else if (action === 'toggle-actions') {
      state.actionMenuOpen = !state.actionMenuOpen;
      render();
    } else if (action === 'unsubscribe-community') {
      setCommunitySubscribed(id, false);
    } else if (action === 'cancel-editor') {
      if (state.selectedId) openChecklist(state.selectedId);else openList();
    } else if (action === 'save-editor') {
      saveEditorDraft();
    } else if (action === 'add-chapter') {
      addChapter();
    } else if (action === 'move-chapter') {
      var _state$editorDraft4;
      if (moveInArray((_state$editorDraft4 = state.editorDraft) === null || _state$editorDraft4 === void 0 ? void 0 : _state$editorDraft4.chapters, chapterIndex, dir)) render();
    } else if (action === 'duplicate-chapter') {
      duplicateChapter(chapterIndex);
    } else if (action === 'delete-chapter') {
      deleteChapter(chapterIndex);
    } else if (action === 'add-item') {
      addItem(chapterIndex);
    } else if (action === 'move-item') {
      var _state$editorDraft5;
      var items = (_state$editorDraft5 = state.editorDraft) === null || _state$editorDraft5 === void 0 || (_state$editorDraft5 = _state$editorDraft5.chapters) === null || _state$editorDraft5 === void 0 || (_state$editorDraft5 = _state$editorDraft5[chapterIndex]) === null || _state$editorDraft5 === void 0 ? void 0 : _state$editorDraft5.items;
      if (moveInArray(items, itemIndex, dir)) render();
    } else if (action === 'duplicate-item') {
      duplicateItem(chapterIndex, itemIndex);
    } else if (action === 'delete-item') {
      deleteItem(chapterIndex, itemIndex);
    } else if (action === 'nearest-menu') {
      state.nearestMenuKey = state.nearestMenuKey === button.dataset.key ? '' : button.dataset.key || '';
      render();
    } else if (action === 'radio-airport-menu') {
      state.radioAirportMenuKey = state.radioAirportMenuKey === button.dataset.key ? '' : button.dataset.key || '';
      render();
    } else if (action === 'place-map-layer') {
      togglePlaceMapLayer(button.dataset.layer || 'vfr');
    } else if (action === 'place-map-expand') {
      var apt = decodeAirportDataset(button);
      if (!apt) return;
      openExpandedPlaceMap(apt);
    } else if (action === 'nearest-direct') {
      var _apt = decodeAirportDataset(button);
      if (!_apt) return;
      setStatus(`Direct To ${_apt.icao}...`);
      Promise.resolve().then(() => {
        if (typeof applyAirportDirectTo === 'function') {
          var forceGpsStart = typeof isGpsLive === 'function' ? isGpsLive() : !!getLiveAircraftPosition();
          return applyAirportDirectTo(_apt, {
            forceGpsStart
          });
        }
        if (typeof window.confirmAirportDirectTo === 'function') {
          return window.confirmAirportDirectTo(_apt.icao, _apt.lat, _apt.lon, encodeURIComponent(_apt.name || _apt.icao));
        }
        throw new Error('direct_to_unavailable');
      }).then(ok => setStatus(ok === false ? 'Direct To abgebrochen.' : `Direct To ${_apt.icao} aktiv.`, ok === false ? 'warn' : 'good')).catch(() => setStatus('Direct To nicht verfügbar.', 'error'));
    } else if (action === 'locate-airport') {
      var _apt2 = decodeAirportDataset(button);
      if (!_apt2) return;
      if (typeof window.gaFocusAirportOnMap === 'function') {
        window.gaFocusAirportOnMap(_apt2);
        setStatus(tx('cl.place.marked', '{name} auf Karte markiert.', {
          name: _apt2.icao || tx('cl.tool.place', 'Platz')
        }), 'good');
      } else {
        setStatus('Kartenfokus nicht verfügbar.', 'error');
      }
    } else if (action === 'locate-radio-airspace') {
      var _toolState$radio$data;
      var idx = Number(button.dataset.asIdx);
      var spaces = ((_toolState$radio$data = toolState.radio.data) === null || _toolState$radio$data === void 0 ? void 0 : _toolState$radio$data.radioAirspaces) || activeAirspaces;
      var airspace = Number.isInteger(idx) ? spaces === null || spaces === void 0 ? void 0 : spaces[idx] : null;
      if (!airspace || typeof window.gaFocusAirspaceOnMap !== 'function') return;
      var ok = window.gaFocusAirspaceOnMap(null, airspace);
      setStatus(ok === false ? 'Luftraum nicht verfügbar.' : 'Luftraum auf Karte markiert.', ok === false ? 'error' : 'good');
    } else if (action === 'locate-airspace') {
      var _idx = Number(button.dataset.asIdx);
      if (!Number.isInteger(_idx)) return;
      if (typeof window.gaFocusAirspaceOnMap === 'function') {
        var _ok = window.gaFocusAirspaceOnMap(_idx);
        setStatus(_ok === false ? 'Luftraum nicht verfügbar.' : 'Luftraum auf Karte markiert.', _ok === false ? 'error' : 'good');
      } else if (typeof toggleAirspaceHighlight === 'function') {
        toggleAirspaceHighlight(_idx);
        setStatus('Luftraum markiert.', 'good');
      } else {
        setStatus('Kartenfokus nicht verfügbar.', 'error');
      }
    } else if (action === 'airport-aip') {
      var _window$gaChecklistHo14;
      if ((_window$gaChecklistHo14 = window.gaChecklistHost) !== null && _window$gaChecklistHo14 !== void 0 && _window$gaChecklistHo14.openAip) {
        event.preventDefault();
        var _apt3 = decodeAirportDataset(button);
        if (_apt3) Promise.resolve(window.gaChecklistHost.openAip(_apt3)).then(() => setStatus('AIP im Browser geöffnet.', 'good')).catch(() => setStatus('AIP konnte nicht geöffnet werden.', 'warn'));
      }
    } else if (action === 'airport-info') {
      var _apt4 = decodeAirportDataset(button);
      if (!_apt4) return;
      state.placeInfoAirport = _apt4;
      state.placeInfoReturn = state.view === 'nearest' || state.view === 'radio' ? state.view : 'place';
      state.view = 'airport-info';
      state.nearestMenuKey = '';
      state.radioAirportMenuKey = '';
      setStatus('');
      if (typeof fetchAirportFreq === 'function' && _apt4.icao && !getFreqLines(_apt4.icao).length) {
        fetchAirportFreq(_apt4.icao, null, null).catch(() => null).then(() => refreshVisiblePlaceDetails());
      }
      if (typeof fetchRunwayDetails === 'function' && _apt4.icao && !getRunwayText(_apt4.icao) && Number.isFinite(_apt4.lat) && Number.isFinite(_apt4.lon)) {
        var rid = `routeToolHiddenRwy_${_apt4.icao}`;
        var hidden = document.getElementById(rid);
        if (!hidden) {
          hidden = document.createElement('div');
          hidden.id = rid;
          hidden.style.display = 'none';
          document.body.appendChild(hidden);
        }
        fetchRunwayDetails(_apt4.lat, _apt4.lon, rid, _apt4.icao).catch(() => null).then(() => refreshVisiblePlaceDetails());
      }
      render();
    } else if (action === 'cargo-toggle-detail') {
      var _itemId = button.dataset.itemId || '';
      state.cargoExpandedItemId = state.cargoExpandedItemId === _itemId ? '' : _itemId;
      render();
    } else if (action === 'cargo-load') {
      var _itemId2 = button.dataset.itemId || '';
      var _ok2 = typeof window.missionCargoLoadItem === 'function' && window.missionCargoLoadItem(_itemId2, {
        render: false
      });
      setStatus(_ok2 ? 'Ladung als geladen markiert.' : 'Ladung konnte nicht geladen werden.', _ok2 ? 'good' : 'warn');
      render();
    } else if (action === 'cargo-unload') {
      var _itemId3 = button.dataset.itemId || '';
      var airborne = cargoIsAirborne();
      var _ok3 = typeof window.missionCargoUnloadItem === 'function' && window.missionCargoUnloadItem(_itemId3, {
        render: false,
        drop: airborne
      });
      setStatus(_ok3 ? airborne ? 'Ladung abgeworfen.' : 'Ladung entladen und am Cargo-Spot abgestellt.' : 'Ladung konnte nicht entladen werden.', _ok3 ? 'good' : 'warn');
      render();
    } else if (action === 'cargo-replace') {
      var _itemId4 = button.dataset.itemId || '';
      var _ok4 = typeof window.missionCargoReplaceEquipment === 'function' && window.missionCargoReplaceEquipment(_itemId4);
      setStatus(_ok4 ? 'Gegenstand durch ein neues Exemplar ersetzt.' : 'Austausch derzeit nicht moeglich.', _ok4 ? 'good' : 'warn');
      render();
    } else if (action === 'cargo-open-modal') {
      if (typeof window.openMissionGroundCargoDialog === 'function') {
        var _window$missionCargoS;
        var opened = window.openMissionGroundCargoDialog();
        setStatus(opened ? 'Verladefenster geöffnet.' : String(((_window$missionCargoS = window.missionCargoStatus) === null || _window$missionCargoS === void 0 ? void 0 : _window$missionCargoS.error) || '').trim() || 'Verladefenster ist nur am Boden und im Stillstand verfügbar.', opened ? 'good' : 'warn');
      } else if (typeof window.openMissionCargoDialog === 'function') {
        window.openMissionCargoDialog('load');
        setStatus('Verladefenster geöffnet.', 'good');
      } else {
        setStatus('Verladefenster nicht verfügbar.', 'error');
      }
    } else if (action === 'cargo-refresh-payload') {
      var req = cargoPayloadRequest(true);
      if (req === 'started') setStatus('Sim-Gewichte werden aktualisiert ...');else if (req === 'tracker_offline') setStatus('Tracker nicht verbunden.', 'warn');else if (req === 'sim_offline') setStatus('Simulator liefert keine Live-Daten.', 'warn');else if (req === 'sim_mode') setStatus('Im Sim-Mode nicht verfügbar.', 'warn');else if (req === 'busy') setStatus('Abruf läuft bereits ...');else if (req === 'cached') setStatus('Sim-Gewichte sind aktuell.', 'good');else setStatus('Sim-Gewichte aktuell nicht verfügbar.', 'warn');
    } else if (action === 'cargo-boardbook-time') {
      var _itemId5 = button.dataset.itemId || '';
      var field = button.dataset.field || 'start';
      var _ok5 = typeof window.missionCargoSetBoardBookTime === 'function' && window.missionCargoSetBoardBookTime(_itemId5, field, {
        source: 'side-menu'
      });
      setStatus(_ok5 ? 'Bordbuch aktualisiert.' : 'Bordbuch konnte nicht aktualisiert werden.', _ok5 ? 'good' : 'warn');
      render();
    }
  }
  function handleInput(event) {
    var field = event.target.dataset.field;
    var draft = state.editorDraft;
    if (!field || !draft) return;
    if (field === 'title') draft.title = event.target.value;
    if (field === 'chapter-title') {
      var chapter = draft.chapters[Number(event.target.dataset.chapterIndex)];
      if (chapter) chapter.title = event.target.value;
    }
    if (field === 'item-text') {
      var _chapter$items;
      var _chapter = draft.chapters[Number(event.target.dataset.chapterIndex)];
      var item = _chapter === null || _chapter === void 0 || (_chapter$items = _chapter.items) === null || _chapter$items === void 0 ? void 0 : _chapter$items[Number(event.target.dataset.itemIndex)];
      if (item) item.text = event.target.value;
    }
  }
  function handleChange(event) {
    var action = event.target.dataset.action;
    var field = event.target.dataset.field;
    if (action === 'toggle-item') {
      toggleItem(event.target.dataset.itemId, event.target.checked);
    } else if (action === 'toggle-visible') {
      setChecklistVisible(event.target.dataset.id, event.target.checked);
      render();
    } else if (action === 'toggle-community-sub') {
      setCommunitySubscribed(event.target.dataset.id, event.target.checked);
    } else if (action === 'toggle-publish-viewer') {
      setCustomPublished(event.target.dataset.id, event.target.checked);
    } else if (field === 'published' && state.editorDraft) {
      state.editorDraft.published = event.target.checked;
    }
  }
  function initDrawerEvents() {
    if (!drawerEl) return;
    ['pointerdown', 'mousedown', 'touchstart', 'click', 'dblclick', 'wheel'].forEach(type => {
      drawerEl.addEventListener(type, event => event.stopPropagation(), {
        passive: true
      });
    });
    ['pointerdown', 'click', 'wheel', 'input', 'change', 'keydown', 'scroll'].forEach(type => {
      drawerEl.addEventListener(type, resetDrawerIdleTimer, {
        passive: true,
        capture: true
      });
    });
    var pin = document.getElementById('mapSideDrawerPin');
    if (pin) pin.addEventListener('click', () => {
      drawerPinned = !drawerPinned;
      syncDrawerPin();
      resetDrawerIdleTimer();
    });
    var star = document.getElementById('mapSideDrawerFav');
    if (star) star.addEventListener('click', () => {
      toggleDrawerFavorite(favoriteIdForView(state.view));
      resetDrawerIdleTimer();
    });
    var tabs = document.getElementById('mapSideDrawerTabs');
    if (tabs) tabs.addEventListener('click', event => {
      var tab = event.target.closest('.map-side-drawer-fav-tab');
      if (tab) openDrawerFavorite(tab.dataset.favTool);
    });
    var mapEl = document.getElementById('map');
    if (tabs && mapEl && typeof ResizeObserver === 'function') {
      new ResizeObserver(() => positionDrawerTabs()).observe(mapEl);
    }
    window.addEventListener('resize', positionDrawerTabs);
    window.addEventListener('ga-efb-layout-change', positionDrawerTabs);
    bodyEl.addEventListener('click', handleClick);
    bodyEl.addEventListener('input', handleInput);
    bodyEl.addEventListener('change', handleChange);
  }
  function init() {
    drawerEl = document.getElementById('mapSideDrawer');
    handleEl = document.getElementById('mapSideDrawerHandle');
    bodyEl = document.getElementById('checklistDrawerBody');
    titleEl = document.getElementById('checklistDrawerTitle');
    statusEl = document.getElementById('checklistDrawerStatus');
    if (!drawerEl || !bodyEl) return;
    loadStateFromStorage();
    initDrawerEvents();
    render();
    scheduleCustomChecklistsForTracker(600);
    maybePullKvChecklists(true);
    setInterval(() => {
      if (document.visibilityState === 'visible') maybePullCommunity(false);
    }, COMMUNITY_POLL_TIMER_MS);
  }
  window.gaChecklistToggleDrawer = function (force) {
    if (!drawerEl) return;
    var nextOpen = typeof force === 'boolean' ? force : !isDrawerOpen();
    setDrawerOpen(nextOpen);
    if (nextOpen) {
      if (state.view === 'list' || state.view === 'manager') maybePullCommunity(false);
      if (state.view === 'list') maybePullKvChecklists();
      if (state.view === 'weather') ensureWeatherTool(false);
      if (state.view === 'radio') ensureRadioTool(false);
      if (state.view === 'place') ensurePlaceTool(false);
      if (state.view === 'nearest') ensureNearestTool(false);
      if (state.view === 'cargo') render();
      if (state.view === 'mission') render();
    }
  };
  window.gaChecklistCloseDrawer = function () {
    setDrawerOpen(false);
  };
  window.gaChecklistPullKv = function () {
    return maybePullKvChecklists(true);
  };
  window.gaChecklistPullCommunity = function () {
    return maybePullCommunity(true);
  };
  window.addEventListener('missioncargochange', () => {
    if (state.view === 'cargo' || state.view === 'mission') render();
  });
  window.addEventListener('missioncargopayloadchange', () => {
    if (state.view === 'cargo') render();
  });
  window.addEventListener('missioncontrolchange', () => {
    if (state.view === 'mission') render();
  });
  window.addEventListener('ga-sleepchange', event => {
    var _event$detail;
    if (event !== null && event !== void 0 && (_event$detail = event.detail) !== null && _event$detail !== void 0 && _event$detail.sleeping) return;
    if (isDrawerOpen()) {
      if (state.view === 'list') maybePullKvChecklists(true);
      if (state.view === 'list' || state.view === 'manager' || state.view === 'home') maybePullCommunity(true);
    }
  });
  window.addEventListener('gatrackercapabilitieschange', event => {
    var _event$detail2;
    var nextToken = String((event === null || event === void 0 || (_event$detail2 = event.detail) === null || _event$detail2 === void 0 ? void 0 : _event$detail2.connectionToken) || '');
    if (nextToken && nextToken !== trackerConnectionToken) {
      trackerConnectionToken = nextToken;
      trackerLastPublishedHash = '';
    }
    scheduleCustomChecklistsForTracker(120);
  });
  setInterval(() => {
    var _window$gaChecklistHo15;
    if (document.visibilityState !== 'visible' || !isDrawerOpen() || !bodyEl) return;
    if (state.view === 'radio') {
      if (toolState.radio.key !== radioToolKey()) ensureRadioTool(false);
      updateRadioNavigationBadges();
      return;
    }
    if (state.view !== 'mission') return;
    // The EFB host refreshes semantic changes and live fields from tracker
    // snapshots. Replacing its entire menu here causes a one-second blink.
    if ((_window$gaChecklistHo15 = window.gaChecklistHost) !== null && _window$gaChecklistHo15 !== void 0 && _window$gaChecklistHo15.missionView) return;
    var scrollTop = bodyEl.scrollTop;
    renderMissionView();
    bodyEl.scrollTop = scrollTop;
  }, 1000);
  window.gaChecklistRefresh = function () {
    if (!bodyEl || !isDrawerOpen() || state.view === 'editor' || state.view === 'import') return;
    var scroll = bodyEl.scrollTop;
    render();
    bodyEl.scrollTop = scroll;
  };
  window.gaChecklistCurrentView = function () {
    return state.view;
  };
  window.gaChecklistOpen = function (view) {
    setDrawerOpen(true);
    if (view === 'checklists') openList();else if (view === 'home' || !view) {
      state.view = 'home';
      render();
    } else openTool(view);
  };

  // Language switch (web): redraw the open drawer. gaChecklistRefresh skips editor and import,
  // so typed text is never lost.
  if (window.GAI18n && typeof window.GAI18n.onChange === 'function') {
    window.GAI18n.onChange(() => {
      try {
        window.gaChecklistRefresh();
        syncDrawerFavorites();
      } catch (_) {}
    });
  }
  document.addEventListener('DOMContentLoaded', init);
})();
