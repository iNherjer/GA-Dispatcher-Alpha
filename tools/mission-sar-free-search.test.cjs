'use strict';
// Web-Seite der freien SAR-Suche: Schalter, Tracker-Prüfung, Zutaten beim Erzeugen, Rezept für den Tracker, Knöpfe.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const core = require('../mission-sar-search-v3-core.js'), menu = require('../mission-pax-intent-core.js');
const root = path.join(__dirname, '..'), read = name => fs.readFileSync(path.join(root, name), 'utf8');

function browser({capabilities = [], store = {}} = {}) {
    const window = {liveTrackerCapabilities: capabilities, crypto: globalThis.crypto,
        localStorage: {getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }}};
    const env = {window, globalThis: window};
    vm.runInNewContext(read('mission-sar-free-search-browser.js'), env);
    return {window, store, api: window.MissionSarFreeSearch};
}
const V3 = 'mission.sar-search.v3', center = {lat: 48.3, lon: 8.5};
const incident = {schema: 'sar-search.v2', center, radiusNm: 1.5, truth: 'incident', pending: false, source: {id: 'sar-contact-1', lat: 48.306, lon: 8.5, altFt: 940, label: 'ein Fahrzeug'}};
const geo = {roads: [{name: 'Seestraße', points: [{x: 0, y: 0}, {x: 100, y: 0}, {x: 1500, y: 0}]}, {name: 'kartierte Straße', points: [{x: 5, y: 5}]}]};
const plain = value => JSON.parse(JSON.stringify(value));

test('ingredients are only made with the switch on and a tracker that can play them', () => {
    const make = options => browser(options).api.ingredients({incident: 'road_vehicle', scenario: incident, geo});
    assert.equal(make({capabilities: ['mission.sar-search.v2']}), null);
    assert.equal(make(), null, 'unknown tracker');
    assert.equal(make({capabilities: [V3], store: {ga_sar_free_search: 'off'}}), null, 'switched off');
    assert.ok(make({store: {ga_sar_free_search_tracker: 'yes'}}), 'last connected tracker could do it');
    assert.equal(make({capabilities: ['mission.sar-search.v2'], store: {ga_sar_free_search_tracker: 'yes'}}), null, 'the connected one decides');
    const search = plain(make({capabilities: [V3]}));
    assert.equal(search.size, 'medium');
    assert.deepEqual(search.landmarks.map(l => l.name), ['Seestraße', 'Seestraße'], 'named roads only, spaced');
    assert.notEqual(search.seed, make({capabilities: [V3]}).seed);
});
test('the tracker recipe is valid for the core; an old tracker gets none', () => {
    const {api, window, store} = browser({capabilities: [V3]});
    for (const scenario of [incident, {...incident, truth: 'no_contact', source: undefined}]) {
        const md = {...scenario, search: api.ingredients({incident: 'missing_hiker', scenario, geo})};
        const recipe = plain(api.recipe(md, {lat: 48.1, lon: 8.4, name: 'EDXX'}));
        assert.equal(core.validate(recipe), null);
        assert.equal(!!recipe.target, scenario.truth === 'incident');
        window.liveTrackerCapabilities = ['mission.sar-search.v2'];
        assert.equal(api.recipe(md, null), null); assert.equal(api.active(md), false);
        window.liveTrackerCapabilities = [V3];
    }
    assert.equal(api.recipe(incident, null), null, 'v2 orders stay v2');
    api.rememberTracker(['x']); assert.equal(store.ga_sar_free_search_tracker, 'no');
    api.rememberTracker([V3]); assert.equal(store.ga_sar_free_search_tracker, 'yes');
});
test('app seed carries the v3 part next to the full v2 order and the tracker accepts it', async () => {
    const {extractOriginalFunction} = await import('./extract-original-function.mjs');
    const poi = require('../ga-tracker-client/tracker-mission-poi-runtime.js'), r = require('../ga-tracker-client/tracker-mission-sar-search-fixture.js').bundle().executionPoiRecipe;
    const seedOf = capabilities => {
        const {api} = browser({capabilities}), made = browser({capabilities: [V3]}).api;
        const sarScenario = {...r.sarScenario, search: made.ingredients({incident: 'road_vehicle', scenario: r.sarScenario, geo})};
        const context = structuredClone(r.voiceContext);
        context.sarReport.confirmCoords = api.active(sarScenario) ? {...sarScenario.center} : r.sarReport.confirmCoords;
        const sandbox = {currentMissionData: {sarScenario}, window: {MissionSarFreeSearch: api, activePassenger: r.passenger, paxVoiceBuildPoiAuthorityContext: () => context, paxVoiceGetPoiMissionProgress: () => ({trackingActive: true})},
            _activeMissionRuntimeId: () => r.missionId, _targetPointForMission: () => r.target, _missionHomePointForRuntime: () => r.home, _safeCloneJson: v => JSON.parse(JSON.stringify(v)),
            _buildMissionAptExecutionEffectPlan: () => ({effects: {}}), _missionTargetSceneKind: () => 'sar_land', _missionTargetSceneItems: () => [{id: 'car'}], _missionTargetScenePoint: () => ({...center, altFt: 940, hdg: 0}), _missionTargetSceneId: () => 'sar-target'};
        vm.createContext(sandbox); vm.runInContext(extractOriginalFunction(read('sync.js'), '_buildMissionPoiExecutionSeed'), sandbox);
        return plain(sandbox._buildMissionPoiExecutionSeed().executionPoiRecipe);
    };
    const v3 = seedOf([V3]), v2 = seedOf(['mission.sar-search.v2']);
    assert.equal(poi.validateRecipe(v3), null); assert.ok(poi.createState(v3).sarV3); assert.ok(v3.sarScenario.source);
    assert.equal(poi.validateRecipe(v2), null); assert.equal(v2.sarSearchV3, undefined); assert.ok(poi.createState(v2).sarSearchState);
    assert.match(read('passenger-voice.js'), /confirmCoords:window\.MissionSarFreeSearch\?\.active\(md\.sarScenario\) \? \{lat:md\.sarScenario\.center\.lat/);
});
test('scripts are loaded in order and every button has an English text', () => {
    const index = read('index.html');
    assert.ok(index.indexOf('mission-sar-free-search-browser.js') > 0 && index.indexOf('mission-sar-free-search-browser.js') < index.indexOf('src="mission-sar-briefing-browser.js'));
    assert.ok(read('sw.js').includes("'./mission-sar-free-search-browser.js'"));
    const view = extra => ({situation: {}, phase: 'search', sites: [], suspect: null, endQuestion: null, guidance: null, ...extra});
    const allowed = ['sar_action', 'poi_status', 'poi_orientation'], labels = new Set(), phrases = read('i18n/en-phrases.js');
    for (const v of [view(), view({endQuestion: {}}), view({phase: 'suspect', suspect: {overflightQuestionOpen: true}}), view({guidance: 'area', sites: [{id: 'site-1', position: center, result: 'dismissed'}]})])
        for (const entry of menu.menu(allowed, 'enroute', {sarView: v})) labels.add(entry.label);
    assert.ok(labels.size >= 15);
    for (const label of labels) assert.ok(phrases.includes(`"${label}":`), label);
    assert.deepEqual(menu.menu(allowed, 'enroute', {sarView: view({ended: {}})}).map(e => e.id), ['poi_status', 'poi_orientation']);
    const keys = menu.menu(allowed, 'enroute', {sarView: view()}).map(e => e.key || e.id);
    assert.equal(new Set(keys).size, keys.length);
});
test('hidden planner facts are asked for the free search only and never go to the scene AI', async () => {
    const {window, api, store} = browser({capabilities: [V3]}), briefing = require('../mission-sar-briefing-core.js'), prompts = [], scenes = [];
    assert.equal(api.planned(), true);
    const context = {id: 'poi-1', target: {name: 'Seedorf', ...center}, allowedIncidents: ['missing_hiker'], targetFacts: [], environmentFacts: []};
    Object.assign(window, {MissionSarBriefingCore: briefing, MissionSarSceneCore: {definition: () => ({primary: 'person', kind: 'sar_land', allowed: ['person']}), accept: () => null},
        MissionPoiBriefingSharedCore: {samePoint: () => true}});
    const src = read('mission-sar-briefing-browser.js');
    assert.equal((src.match(/history\(localStorage\),planning\(\)\)/g) || []).length, 2, 'both planner calls');
    assert.match(src, /aftermath:\{incident:i\.incident,facts:core\(\)\.aftermathFacts\(i\),language:/);
    const env = {window, globalThis: window, localStorage: window.localStorage, AbortSignal, fetch: async () => { throw Error('offline'); }, console};
    vm.runInNewContext(src, env);
    const sarScenario = {...incident, aftermath: {incident: 'missing_hiker', language: 'de', facts: {incident: {condition: 'well', cause: 'GEHEIM'}}}};
    await assert.rejects(window.MissionSarBriefingBrowser.composeScene({missionData: {sarBriefing: {idea: {incident: 'missing_hiker', alarm: 'a', factIds: []}}, sarScenario}, missionContract: {sarScenario}, passenger: {},
        geometry: {sarCandidates: [{incident: 'missing_hiker', x: 0, y: 0}], roads: []}, terrain: async () => 1, compose: async order => { scenes.push(order); return {targetScene: {}}; }}), /belegten Geografie/);
    assert.equal(scenes.length, 1); assert.ok(!JSON.stringify(scenes).includes('GEHEIM') && !JSON.stringify(scenes).includes('"truth"'));
    store.ga_sar_free_search = 'off'; assert.equal(api.planned(), false);
    const index = read('index.html');
    assert.ok(index.indexOf('src="mission-sar-aftermath-core.js') > 0 && index.indexOf('src="mission-sar-aftermath-core.js') < index.indexOf('src="mission-sar-briefing-core.js'));
    assert.ok(read('sw.js').includes("'./mission-sar-aftermath-core.js'"));
});
