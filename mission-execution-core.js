(function (root, factory) {
    'use strict';
    var manifestCore = typeof module === 'object' && module.exports
        ? require('./mission-manifest-core.js')
        : (root && root.GAMissionManifestCore);
    var startCore = typeof module === 'object' && module.exports
        ? require('./mission-start-core.js')
        : (root && root.GAMissionStartCore);
    var payloadCore = typeof module === 'object' && module.exports
        ? require('./mission-payload-core.js')
        : (root && root.GAMissionPayloadCore);
    var complianceCore = typeof module === 'object' && module.exports
        ? require('./mission-compliance-domain-core.js')
        : (root && root.GAMissionComplianceDomainCore);
    var poiTaskCore = typeof module === 'object' && module.exports
        ? require('./mission-poi-task-core.js')
        : (root && root.GAMissionPoiTaskCore);
    var poiVoiceCore = typeof module === 'object' && module.exports
        ? require('./mission-poi-voice-core.js')
        : (root && root.GAMissionPoiVoiceCore);
    var routeVoiceCore = typeof module === 'object' && module.exports ? require('./mission-route-voice-core.js') : (root && root.GAMissionRouteVoiceCore);
    var bushCore = typeof module === 'object' && module.exports ? require('./mission-bush-execution-core.js') : (root && root.GAMissionBushExecutionCore);
    var bushPickupVoiceCore = typeof module === 'object' && module.exports ? require('./mission-bush-pickup-voice-core.js') : (root && root.GAMissionBushPickupVoiceCore);
    var api = factory(manifestCore, startCore, payloadCore, complianceCore, poiTaskCore, poiVoiceCore, routeVoiceCore, bushCore, bushPickupVoiceCore);
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root && typeof root === 'object') root.GAMissionExecutionCore = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function (manifestCore, startCore, payloadCore, complianceCore, poiTaskCore, poiVoiceCore, routeVoiceCore, bushCore, bushPickupVoiceCore) {
    'use strict';

    var CORE_VERSION = 1;
    var BUNDLE_SCHEMA = 'ga.mission-execution-bundle.v1';
    var STATE_SCHEMA = 'ga.mission-execution-state.v1';
    var SHADOW_SCHEMA = 'ga.mission-execution-shadow.v1';
    var MAX_EVENTS = 160;
    var MAX_EFFECTS = 48;
    // The shared APT policies and local effect chain have reached the parity
    // level required for an explicit Alpha field test. This gate only becomes
    // effective together with the Alpha runtime channel and the desktop
    // VFR_MULTITOOL_APT_EXECUTION opt-in. It is not a Stable promotion signal;
    // the remaining real In-Sim and multi-instance checks are tracked
    // separately below.
    var TRACKER_AUTHORITY_READY = true;
    var TRACKER_AUTHORITY_PENDING = Object.freeze([]);
    var TRACKER_AUTHORITY_FIELD_VALIDATION_PENDING = Object.freeze([
        'standard_apt_end_to_end',
        'app_efb_multi_instance',
        'reload_and_duplicate_intents',
        'voice_playback_lease',
        'abort_clear_new_mission',
        'forced_compliance'
    ]);
    var KNOWN_PHASES = Object.freeze([
        'planned', 'prepare', 'boarding', 'boarded', 'active', 'enroute',
        'on_task', 'return_leg', 'end_unloading', 'end_ready', 'closing', 'closed'
    ]);
    var KNOWN_EVENT_TYPES = Object.freeze([
        'CARGO_WINDOW_OPENED', 'CARGO_WINDOW_CLOSED', 'MISSION_ACCEPTED', 'PREPARE_REQUESTED', 'BOARDING_STARTED',
        'BOARDING_SCENE_CONFIRMED', 'BOARDING_CONFIRMED',
        'LOAD_CONFIRMATION_REQUESTED', 'LOAD_CONFIRMED', 'MISSION_STARTED', 'AIRBORNE',
        'BUSH_VOICE_REQUESTED', 'BUSH_PICKUP_SCENE_REQUESTED', 'BUSH_PICKUP_BOARDING_REQUESTED', 'BUSH_TASK_OBSERVED', 'APT_TRAINING_OBSERVED', 'APT_TRAINING_ACTION_OBSERVED', 'TRAINING_ACTION_OBSERVED', 'FIRE_SCENE_RECOVERY_REQUESTED', 'FIRE_ACTION_OBSERVED', 'SAR_TARGET_SCENE_REQUESTED', 'SAR_TARGET_SCENE_RESOLVED', 'SAR_REPORT_OBSERVED', 'SAR_ACTION_OBSERVED', 'POI_ACTION_VOICE_REQUESTED', 'POI_LIFECYCLE_OBSERVED', 'POI_TASK_OBSERVED', 'POI_VOICE_TEXT_READY', 'APT_FLIGHT_VOICE_REQUESTED', 'APT_APPROACH_VOICE_REQUESTED', 'TARGET_ENTERED', 'TASK_PROGRESS', 'TOUCHDOWN', 'GROUND_STILL', 'GROUND_HANDLING_INVALIDATED', 'PREFLIGHT_GROUND_OBSERVED',
        'PICKUP_CONFIRMED', 'UNLOAD_CONFIRMED', 'FAREWELL_STARTED', 'FAREWELL_COMPLETED',
        'PAX_DEBOARDING_REQUESTED', 'PAX_DEBOARDING_CONFIRMED',
        'CARGO_STATE_CHANGED', 'COMPLIANCE_DEBUG_FORCED', 'COMPLIANCE_EVENT', 'COMPLIANCE_INSPECTORS_WAITING',
        'COMPLIANCE_REQUEST_COMPLETED', 'COMPLIANCE_RESULT_COMPLETED', 'COMPLIANCE_RELEASED',
        'EFFECT_ACKNOWLEDGED', 'CLOSE_REQUESTED', 'MISSION_CLOSED',
        'AUTHORITATIVE_SNAPSHOT_IMPORTED'
    ]);
    var EVENT_SET = new Set(KNOWN_EVENT_TYPES);
    var PHASE_SET = new Set(KNOWN_PHASES);
    var CARGO_STATUSES = new Set(['pending', 'loaded', 'unloaded', 'dropped', 'lost', 'handed_off']);

    function object(value) {
        return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    }

    function text(value, maxLength) {
        var limit = Number.isFinite(Number(maxLength)) ? Math.max(0, Math.round(Number(maxLength))) : 180;
        return String(value == null ? '' : value)
            .replace(/[\u0000-\u001f\u007f]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, limit);
    }

    function finite(value, fallback) {
        var number = Number(value);
        return Number.isFinite(number) ? number : fallback;
    }

    function integer(value, fallback) {
        var number = Number(value);
        return Number.isFinite(number) ? Math.round(number) : fallback;
    }

    function round(value, digits, fallback) {
        var number = Number(value);
        if (!Number.isFinite(number)) return fallback;
        var factor = Math.pow(10, Math.max(0, Math.min(6, integer(digits, 0))));
        return Math.round(number * factor) / factor;
    }

    function clone(value, fallback) {
        try {
            return JSON.parse(JSON.stringify(value));
        } catch (_) {
            return fallback;
        }
    }

    function canonicalValue(value) {
        if (value == null) return null;
        if (typeof value === 'string' || typeof value === 'boolean') return value;
        if (typeof value === 'number') return Number.isFinite(value) ? value : null;
        if (Array.isArray(value)) return value.map(canonicalValue);
        if (typeof value !== 'object') return null;
        var result = {};
        Object.keys(value).sort().forEach(function (key) {
            var item = value[key];
            if (typeof item !== 'undefined' && typeof item !== 'function') result[key] = canonicalValue(item);
        });
        return result;
    }

    function canonicalStringify(value) {
        return JSON.stringify(canonicalValue(value));
    }

    function hashValue(value) {
        var raw = canonicalStringify(value);
        var hash = 2166136261;
        for (var index = 0; index < raw.length; index += 1) {
            hash ^= raw.charCodeAt(index);
            hash = Math.imul(hash, 16777619);
        }
        return 'mex1-' + (hash >>> 0).toString(16).padStart(8, '0') + '-' + raw.length;
    }

    function normalizeManifest(raw) {
        var source = object(raw);
        var manifest = canonicalValue(source);
        if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) manifest = {};
        manifest.items = (Array.isArray(source.items) ? source.items : [])
            .slice(0, 160)
            .filter(function (item) { return item && typeof item === 'object' && !Array.isArray(item); })
            .map(function (item) { return canonicalValue(item); });
        manifest.dispatchSignature = source.dispatchSignature && typeof source.dispatchSignature === 'object'
            && !Array.isArray(source.dispatchSignature)
            ? canonicalValue(source.dispatchSignature)
            : null;
        return manifest;
    }

    function normalizeFlightEvents(raw) {
        var source = object(raw);
        return {
            flightId: text(source.flightId, 220) || null,
            startAt: Math.max(0, integer(source.startAt, 0)) || null,
            landingAt: Math.max(0, integer(source.landingAt, 0)) || null
        };
    }

    function currentFlightEvents(state) {
        var events = normalizeFlightEvents(state && state.flightEvents);
        var manifestEvents = normalizeFlightEvents(object(state && state.manifest).flightEvents);
        if (!events.flightId) events.flightId = manifestEvents.flightId;
        if (!events.startAt) events.startAt = manifestEvents.startAt;
        if (!events.landingAt) events.landingAt = manifestEvents.landingAt;
        if (!events.flightId) {
            var manifestKey = text(object(state && state.manifest).key, 180) || text(state && state.missionId, 180);
            events.flightId = manifestKey ? manifestKey + '|' + (events.startAt || 'flight') : null;
        }
        return events;
    }

    function manifestFromCargo(raw) {
        var source = object(raw);
        return normalizeManifest({
            version: source.schemaVersion,
            key: source.manifestKey,
            dispatchSignature: source.signatureScope ? { scope: source.signatureScope } : null,
            items: (Array.isArray(source.items) ? source.items : []).map(function (item) {
                var entry = object(item);
                return {
                    id: entry.id,
                    itemType: entry.itemType,
                    status: entry.status,
                    required: entry.required === true,
                    pickupLocation: entry.pickup === 'target' ? 'target' : undefined,
                    deliverAtHome: entry.delivery === 'home',
                    deliverAtDestination: entry.delivery === 'destination',
                    persistentEquipment: entry.persistentEquipment === true,
                    passengerCount: entry.passengerCount,
                    weightLbs: entry.weightLbs,
                    healthPct: entry.healthPct,
                    handoffComplete: entry.status === 'handed_off'
                };
            })
        });
    }

    function normalizePhase(value, fallback) {
        var phase = text(value, 80).toLowerCase().replace(/[\s-]+/g, '_');
        var aliases = {
            idle: 'planned',
            accepted: 'planned',
            preparation: 'prepare',
            preparing: 'prepare',
            loading: 'boarding',
            started: 'active',
            airborne: 'enroute',
            task: 'on_task',
            target: 'on_task',
            pickup: 'on_task',
            rtb: 'return_leg',
            inspection: 'end_ready',
            ready_to_close: 'end_ready',
            completed: 'closed',
            ended: 'closed'
        };
        phase = aliases[phase] || phase;
        if (PHASE_SET.has(phase)) return phase;
        return PHASE_SET.has(fallback) ? fallback : 'planned';
    }

    function phaseIndex(phase) {
        var index = KNOWN_PHASES.indexOf(normalizePhase(phase, 'planned'));
        return index >= 0 ? index : 0;
    }

    function normalizeCargoItem(raw, index) {
        var source = object(raw);
        var id = text(source.id || source.cargoItemId || ('item-' + (index + 1)), 120).toLowerCase()
            .replace(/[^a-z0-9_.:-]+/g, '-')
            .replace(/^-+|-+$/g, '') || ('item-' + (index + 1));
        var itemType = text(source.itemType, 30).toLowerCase() === 'passenger' ? 'passenger' : 'cargo';
        var status = text(source.status || 'pending', 30).toLowerCase();
        if (source.handoffComplete === true || Number(source.handedOffAt || 0) > 0) status = 'handed_off';
        if (!CARGO_STATUSES.has(status)) status = 'pending';
        var pickup = source.pickup === 'target' || source.pickupLocation === 'target' ? 'target' : 'departure';
        var delivery = source.delivery === 'home' || source.deliverAtHome === true
            ? 'home'
            : (source.delivery === 'none' || source.deliverAtDestination === false ? 'none' : 'destination');
        return {
            id: id,
            itemType: itemType,
            status: status,
            required: source.required === true,
            pickup: pickup,
            delivery: delivery,
            persistentEquipment: source.persistentEquipment === true,
            passengerCount: itemType === 'passenger'
                ? Math.max(1, Math.min(6, integer(source.passengerCount, 1)))
                : 0,
            weightLbs: Math.max(0, round(source.weightLbs, 1, 0)),
            healthPct: Math.max(0, Math.min(100, integer(source.healthPct, 100)))
        };
    }

    function normalizeCargo(raw) {
        var source = object(raw);
        var items = (Array.isArray(source.items) ? source.items : [])
            .slice(0, 160)
            .map(normalizeCargoItem)
            .sort(function (left, right) {
                if (left.id < right.id) return -1;
                if (left.id > right.id) return 1;
                return 0;
            });
        var signature = object(source.dispatchSignature);
        var rawSignatureScope = text(source.signatureScope || signature.scope, 20).toLowerCase();
        var signatureScope = ['departure', 'pickup', 'arrival'].includes(rawSignatureScope)
            ? rawSignatureScope
            : null;
        var requiredItems = items.filter(function (item) { return item.required; });
        var departureItems = requiredItems.filter(function (item) { return item.pickup !== 'target'; });
        var pickupItems = requiredItems.filter(function (item) { return item.pickup === 'target'; });
        var destinationItems = requiredItems.filter(function (item) { return item.delivery === 'destination'; });
        var homeItems = requiredItems.filter(function (item) { return item.delivery === 'home'; });
        var countStatus = function (status) {
            return items.filter(function (item) { return item.status === status; }).length;
        };
        var manifestKey = text(source.manifestKey || source.key, 160);
        var gateManifest = normalizeManifest({
            dispatchSignature: signatureScope ? { scope: signatureScope } : null,
            items: items.map(function (item) {
                return {
                    id: item.id,
                    itemType: item.itemType,
                    status: item.status,
                    required: item.required,
                    pickupLocation: item.pickup === 'target' ? 'target' : undefined,
                    deliverAtHome: item.delivery === 'home',
                    deliverAtDestination: item.delivery === 'destination',
                    handoffComplete: item.status === 'handed_off',
                    persistentEquipment: item.persistentEquipment,
                    passengerCount: item.passengerCount,
                    weightLbs: item.weightLbs,
                    healthPct: item.healthPct
                };
            })
        });
        var manifestGates = manifestCore && typeof manifestCore.deriveGateState === 'function'
            ? manifestCore.deriveGateState(gateManifest, { atHome: false })
            : null;
        var requiredDestinationRemaining = manifestGates
            ? manifestGates.requiredUnloadBlockingItems.length
            : destinationItems.filter(function (item) {
                return item.itemType !== 'passenger' && item.status === 'loaded';
            }).length;
        var destinationPassengerRemaining = destinationItems.filter(function (item) {
            return item.itemType === 'passenger' && item.status === 'loaded';
        }).length;
        return {
            schemaVersion: Math.max(0, integer(source.schemaVersion || source.version, 0)),
            manifestKeyHash: text(source.manifestKeyHash, 180) || (manifestKey ? hashValue(manifestKey) : null),
            signatureScope: signatureScope,
            items: items,
            summary: {
                total: items.length,
                requiredTotal: requiredItems.length,
                loaded: countStatus('loaded'),
                unloaded: countStatus('unloaded') + countStatus('handed_off'),
                pending: countStatus('pending'),
                dropped: countStatus('dropped'),
                lost: countStatus('lost'),
                departureTotal: departureItems.length,
                departureMissing: departureItems.filter(function (item) { return item.status !== 'loaded'; }).length,
                pickupTotal: pickupItems.length,
                pickupMissing: pickupItems.filter(function (item) { return item.status !== 'loaded'; }).length,
                destinationTotal: destinationItems.length,
                destinationRemaining: requiredDestinationRemaining,
                destinationPassengerRemaining: destinationPassengerRemaining,
                homeTotal: homeItems.length,
                homeRemaining: homeItems.filter(function (item) { return item.status === 'loaded'; }).length,
                departureReady: departureItems.every(function (item) { return item.status === 'loaded'; }),
                pickupReady: pickupItems.every(function (item) { return item.status === 'loaded'; }),
                failed: requiredItems.some(function (item) {
                    return item.status === 'dropped' || item.status === 'lost' || item.healthPct <= 35;
                })
            }
        };
    }

    function normalizeCompliance(raw) {
        var source = object(raw);
        var sourceRemediation = object(source.remediation);
        var domainSource = Object.keys(sourceRemediation).length
            ? source
            : {
                ...source,
                remediation: {
                    required: source.remediationRequired === true,
                    missingFields: Array.isArray(source.missingFields) ? source.missingFields : []
                }
            };
        var normalized = complianceCore && typeof complianceCore.normalizeState === 'function'
            ? complianceCore.normalizeState(domainSource, {
                missionKey: text(source.missionKey, 180),
                flightId: text(source.flightId, 220)
            })
            : null;
        if (!normalized) {
            var remediation = object(source.remediation);
            var phase = text(source.phase || 'none', 60).toLowerCase().replace(/[\s-]+/g, '_') || 'none';
            normalized = {
                selected: source.selected === true ? true : (source.selected === false ? false : null),
                phase: phase,
                revision: Math.max(0, integer(source.revision, 0)),
                inspectorsWaiting: source.inspectorsWaiting === true,
                farewellComplete: source.farewellComplete === true,
                remediation: {
                    required: source.remediationRequired === true || remediation.required === true,
                    missingFields: (Array.isArray(source.missingFields) ? source.missingFields : remediation.missingFields || [])
                        .filter(function (field) { return field === 'start' || field === 'landing'; })
                },
                result: source.result && typeof source.result === 'object' ? clone(source.result, null) : null,
                releasedAt: Math.max(0, integer(source.releasedAt, 0))
            };
        }
        var legacyResult = text(
            typeof source.result === 'string'
                ? source.result
                : (object(source.result).status || object(source.result).result),
            60
        ).toLowerCase() || null;
        normalized.remediationRequired = normalized.remediation && normalized.remediation.required === true;
        normalized.missingFields = clone(object(normalized.remediation).missingFields, []);
        normalized.resultStatus = legacyResult;
        normalized.released = source.released === true
            || normalized.phase === 'released'
            || Number(normalized.releasedAt || 0) > 0;
        return normalized;
    }

    function normalizePaxConversation(rows) {
        return (Array.isArray(rows) ? rows : []).filter(function (row) { return row && typeof row === 'object' && row.answer; })
            .slice(-24).map(function (row) {
                var actions = (Array.isArray(row.actions) ? row.actions : []).map(function (id) { return text(id, 40); })
                    .filter(function (id) { return /^[a-z_]+$/.test(id); }).slice(0, 8);
                var normalized = { effectId: text(row.effectId, 220), question: text(row.question, 240), answer: text(row.answer, 600),
                    at: Math.max(0, integer(row.at, 0)) };
                // Intercom Variante B: Aktionen, die die KI aus der freien Frage gewaehlt hat (z. B. watch_airspace).
                if (actions.length) normalized.actions = actions;
                return normalized;
            });
    }

    function normalizeVoiceOutcome(raw) {
        var source = object(raw);
        var speaker = object(source.speaker);
        var rawStatus = text(source.status || 'idle', 40).toLowerCase();
        var statuses = ['idle', 'pending', 'ok', 'warning', 'failed', 'skipped'];
        return {
            schema: 'ga.mission-voice-outcome.v1',
            kind: text(source.kind || 'boarding', 40).toLowerCase() || 'boarding',
            status: statuses.includes(rawStatus) ? rawStatus : 'idle',
            text: text(source.text, 4000),
            ...(['poi','bush_story'].includes(source.kind) && source.label ? { label: text(source.label, 80) } : {}),
            ...(source.wrongStartActive === true ? { wrongStartActive: true } : {}),
            ...(source.weatherMismatchUsed === true ? { weatherMismatchUsed: true } : {}),
            speaker: {
                name: text(speaker.name, 120),
                role: text(speaker.role, 160),
                gender: text(speaker.gender, 20).toLowerCase() === 'male' ? 'male' : 'female',
                roleProfile: text(speaker.roleProfile, 120),
                taskDomain: text(speaker.taskDomain, 120).toLowerCase(),
                ...(Number.isInteger(Number(speaker.age)) && Number(speaker.age) > 0 ? { age: Number(speaker.age) } : {}),
                ...(['sightseeing-idea.v1','apt-news-idea.v1'].includes(speaker.narrativeSchema) ? {narrativeSchema:speaker.narrativeSchema} : {})
            },
            provider: text(source.provider, 40).toLowerCase(),
            textModel: text(source.textModel, 100),
            model: text(source.model, 100),
            voiceName: text(source.voiceName, 80),
            playback: text(source.playback, 80).toLowerCase() || null,
            error: text(source.error, 180) || null,
            updatedAt: Math.max(0, integer(source.updatedAt, 0)) || null
        };
    }

    function normalizeProgress(runtimeRoot) {
        var root = object(runtimeRoot);
        var poi = object(root.poiProgress);
        var bush = object(root.bushProgress);
        var recorder = object(root.flightRecorder);
        return {
            targetSatisfied: poi.satisfied === true || bush.targetSatisfied === true || bush.targetCompleted === true,
            taskAborted: poi.aborted === true || bush.aborted === true,
            manualConfirmed: poi.manualConfirmed === true || bush.manualConfirmed === true,
            atTargetDone: poi.atTargetDone === true || bush.atTargetDone === true,
            pickupCompleted: bush.pickupCompleted === true || bush.pickupConfirmed === true,
            returnLeg: bush.returnLeg === true || text(bush.status, 60).toLowerCase() === 'return_leg',
            airborneSeen: recorder.hadAirbornePhase === true || Number(recorder.airborneEvidenceSec || 0) > 0,
            dwellSec: Math.max(0, round(poi.dwellSec, 1, 0)),
            attempts: Math.max(0, integer(poi.attempts, 0))
        };
    }

    function baseState(missionId, recipe) {
        return {
            schema: STATE_SCHEMA,
            version: CORE_VERSION,
            missionId: text(missionId, 180),
            recipe: text(recipe || 'apt', 80).toLowerCase() || 'apt',
            phase: 'planned',
            subphase: 'accepted',
            revision: 0,
            flags: {
                accepted: true,
                prepared: false,
                boardingSceneConfirmed: false,
                boardingVoiceComplete: false,
                boardingConfirmed: false,
                payloadSyncRequested: false,
                loadConfirmed: false,
                unloadConfirmed: false,
                started: false,
                active: false,
                closingPending: false,
                closed: false,
                onGround: null,
                groundStill: false,
                farewellStarted: false,
                farewellCompleted: false,
                deboardingCompleted: false
            },
            progress: normalizeProgress(null),
            manifest: normalizeManifest(null),
            flightEvents: normalizeFlightEvents(null),
            cargo: normalizeCargo(null),
            payload: payloadCore && typeof payloadCore.normalizeOutcome === 'function'
                ? payloadCore.normalizeOutcome(null)
                : { schema: 'ga.mission-payload-outcome.v1', status: 'idle', override: false, adapter: null, error: null, plan: null, verification: null, updatedAt: null },
            voice: {
                boarding: normalizeVoiceOutcome(null),
                farewell: normalizeVoiceOutcome({ kind: 'farewell' })
            },
            workflows: { complianceInspection: normalizeCompliance(null) },
            effects: [],
            processedEventIds: []
        };
    }

    function projectLegacyBundle(rawBundle) {
        var bundle = object(rawBundle);
        var runtimeRoot = object(bundle.runtime);
        var runtime = object(runtimeRoot.runtime);
        var missionId = text(bundle.missionId || runtimeRoot.missionId || runtime.missionId, 180);
        if (!missionId) return null;
        var state = baseState(missionId, ((bundle.adapter === 'survey_pattern' && bundle.executionPoiRecipe?.taskDomain === 'mapping_survey') || (bundle.adapter === 'poi_chain' && bundle.executionPoiRecipe?.taskDomain === 'infra_chain_recon')) ? 'poi' : (bundle.adapter === 'bush_pickup' && bushCore && !bushCore.validateBundle(bundle) ? (bundle.executionBushRecipe.kind==='recon_return'?'poi':'apt') : (bundle.adapter || 'apt')));
        var startPhase = normalizePhase(runtimeRoot.startPhase, 'planned');
        var phase = normalizePhase(runtime.phase || startPhase, startPhase);
        var active = runtime.active === true;
        var closing = runtime.closingPending === true || phase === 'closing';
        var closed = phase === 'closed';
        var progress = normalizeProgress(runtimeRoot);
        var manifest = normalizeManifest(runtimeRoot.cargoManifest);
        var cargo = normalizeCargo(manifest);
        var liveFlight = object(runtimeRoot.lastLiveFlightData);
        var onGround = typeof liveFlight.onGround === 'boolean' ? liveFlight.onGround : null;
        var groundSpeed = finite(liveFlight.gsKts, null);
        var groundStill = onGround === true
            && (groundSpeed == null || groundSpeed <= 5)
            && liveFlight.simPaused !== true
            && liveFlight.inMenuOrMap !== true;
        if (active && phase === 'active' && progress.airborneSeen && onGround !== true) phase = 'enroute';
        if (phase === 'end_ready' && cargo.summary.destinationRemaining > 0) phase = 'end_unloading';
        var phaseAtLeastBoarded = phaseIndex(phase) >= phaseIndex('boarded');
        var phaseAtLeastActive = phaseIndex(phase) >= phaseIndex('active');
        state.phase = phase;
        var subphases = {
            prepare: 'ground_preparation',
            boarding: 'boarding',
            boarded: 'start_ready',
            active: 'departure',
            enroute: onGround === true ? (groundStill ? 'ground_still' : 'touchdown') : 'outbound_flight',
            end_unloading: 'ground_still',
            end_ready: cargo.summary.destinationTotal > 0 ? 'unload_complete' : 'ground_still',
            closing: 'close_requested',
            closed: 'closed'
        };
        state.subphase = runtime.deboardingAfterFarewellStarted === true
            ? 'farewell_complete'
            : (runtime.waitingFarewellDeboarding === true ? 'farewell_wait' : (subphases[phase] || phase));
        state.flags = {
            accepted: true,
            prepared: phaseIndex(phase) >= phaseIndex('prepare'),
            boardingSceneConfirmed: phaseAtLeastBoarded || runtimeRoot.missionSceneStatus?.boardingComplete === true,
            boardingVoiceComplete: phaseAtLeastBoarded || runtimeRoot.missionSceneStatus?.boardingVoiceComplete === true,
            boardingConfirmed: phaseAtLeastBoarded,
            payloadSyncRequested: false,
            loadConfirmed: phaseAtLeastBoarded,
            unloadConfirmed: closing || closed || (
                phase === 'end_ready'
                && cargo.summary.destinationTotal > 0
                && cargo.summary.destinationRemaining === 0
                && cargo.signatureScope === 'arrival'
            ),
            started: active || phaseAtLeastActive || Number(runtime.startedAt || runtimeRoot.startedAt || 0) > 0,
            active: active,
            closingPending: closing,
            closed: closed,
            onGround: onGround,
            groundStill: groundStill,
            farewellStarted: runtime.farewellSpeechStarted === true,
            farewellCompleted: runtime.deboardingAfterFarewellStarted === true
                || runtime.farewellSpeechComplete === true,
            deboardingCompleted: runtime.endDeboardingCompleted === true
        };
        if (bundle.executionBushRecipe && ['apt','poi'].includes(state.recipe) && bushCore && !bushCore.validateBundle(bundle)) {
            state.bushTask = {schema:'ga.tracker-bush-task.v1',missionId,profileId:bundle.executionBushRecipe.spec.profileId,
                kind:bundle.executionBushRecipe.kind,progress:canonicalValue(runtimeRoot.bushProgress || {status:bundle.executionBushRecipe.kind==='pickup_return'?'outbound_empty':'enroute'}),canEndHere:false,pickupReady:false};
        }
        state.progress = progress;
        state.manifest = manifest;
        state.cargo = cargo;
        state.payload = payloadCore && typeof payloadCore.normalizeOutcome === 'function'
            ? payloadCore.normalizeOutcome(runtimeRoot.missionCargoPayloadOutcome)
            : state.payload;
        state.workflows = {
            complianceInspection: normalizeCompliance(runtimeRoot.complianceInspection)
        };
        return normalizeState(state);
    }

    function normalizeEffect(raw, index) {
        var source = object(raw);
        return {
            effectId: text(source.effectId || ('effect-' + (index + 1)), 220),
            type: text(source.type, 100).toLowerCase(),
            status: text(source.status || 'requested', 40).toLowerCase(),
            sourceEventId: text(source.sourceEventId, 220) || null,
            payload: canonicalValue(object(source.payload))
        };
    }

    function validPoiObservation(poi, missionId) {
        return poi && poi.schema === 'ga.tracker-poi-runtime.v1' && poi.missionId === missionId
            && Number.isSafeInteger(poi.sequence) && poi.sequence > 0
            && typeof poi.observedAt === 'number' && Number.isFinite(poi.observedAt) && poi.observedAt >= 0
            && (poi.suspendedAt === null || (typeof poi.suspendedAt === 'number'
                && Number.isFinite(poi.suspendedAt) && poi.suspendedAt >= 0 && poi.suspendedAt <= poi.observedAt))
            && poiTaskCore?.isState(poi.detector) === true;
    }

    // Private Lage der SAR-Fundstelle: fehlt bei Läufen, deren Szene noch beim Start entstand.
    function validSarScene(scene) {
        return !!scene && scene.schema === 'ga.sar-scene.v1' && ['waiting', 'requested', 'built', 'unavailable'].includes(scene.status);
    }

    function normalizeState(raw) {
        var source = object(raw);
        var state = baseState(source.missionId, source.recipe);
        state.phase = normalizePhase(source.phase, 'planned');
        state.subphase = text(source.subphase || state.phase, 80).toLowerCase().replace(/[\s-]+/g, '_') || state.phase;
        state.revision = Math.max(0, integer(source.revision, 0));
        var flags = object(source.flags);
        Object.keys(state.flags).forEach(function (key) {
            if (key === 'onGround') {
                state.flags.onGround = typeof flags.onGround === 'boolean' ? flags.onGround : null;
            } else {
                state.flags[key] = flags[key] === true;
            }
        });
        var progress = object(source.progress);
        state.progress = {
            targetSatisfied: progress.targetSatisfied === true,
            taskAborted: progress.taskAborted === true,
            manualConfirmed: progress.manualConfirmed === true,
            atTargetDone: progress.atTargetDone === true,
            pickupCompleted: progress.pickupCompleted === true,
            returnLeg: progress.returnLeg === true,
            airborneSeen: progress.airborneSeen === true,
            dwellSec: Math.max(0, round(progress.dwellSec, 1, 0)),
            attempts: Math.max(0, integer(progress.attempts, 0))
        };
        if (['apt','poi'].includes(state.recipe) && source.bushTask?.schema === 'ga.tracker-bush-task.v1' && source.bushTask.missionId === state.missionId) state.bushTask = canonicalValue(source.bushTask);
        if (state.recipe === 'poi' && validPoiObservation(source.poiTask, state.missionId)) state.poiTask = canonicalValue(source.poiTask);
        if (state.recipe === 'poi' && validSarScene(source.sarScene)) state.sarScene = canonicalValue(source.sarScene);
        if (state.recipe === 'apt' && source.trainingTask?.schema === 'ga.tracker-apt-training.v1' && source.trainingTask.missionId === state.missionId) state.trainingTask = canonicalValue(source.trainingTask);
        if (state.recipe === 'poi' && source.poiLifecycle) state.poiLifecycle = canonicalValue(source.poiLifecycle);
        var sourceCargo = object(source.cargo);
        var cargoLooksLikeManifest = Object.prototype.hasOwnProperty.call(sourceCargo, 'dispatchSignature')
            || Object.prototype.hasOwnProperty.call(sourceCargo, 'key')
            || (Array.isArray(sourceCargo.items) && sourceCargo.items.some(function (item) {
                return item && (Object.prototype.hasOwnProperty.call(item, 'pickupLocation')
                    || Object.prototype.hasOwnProperty.call(item, 'deliverAtDestination')
                    || Object.prototype.hasOwnProperty.call(item, 'deliverAtHome'));
            }));
        state.manifest = Object.prototype.hasOwnProperty.call(source, 'manifest')
            ? normalizeManifest(source.manifest)
            : (cargoLooksLikeManifest ? normalizeManifest(sourceCargo) : manifestFromCargo(sourceCargo));
        state.flightEvents = normalizeFlightEvents(
            Object.prototype.hasOwnProperty.call(source, 'flightEvents')
                ? source.flightEvents
                : state.manifest.flightEvents
        );
        if (source.cargoWindowOpenId) {
            state.cargoWindowOpenId = text(source.cargoWindowOpenId, 220);
            state.cargoWindowMode = ['load', 'unload', 'pickup', 'equipment'].includes(source.cargoWindowMode) ? source.cargoWindowMode : 'load';
        }
        if (source.cargoWindowCloseId) state.cargoWindowCloseId = text(source.cargoWindowCloseId, 220);
        state.cargo = executionCargo(state.manifest,state.bushTask);
        state.payload = payloadCore && typeof payloadCore.normalizeOutcome === 'function'
            ? payloadCore.normalizeOutcome(source.payload)
            : clone(source.payload, state.payload);
        state.voice = {
            boarding: normalizeVoiceOutcome(object(source.voice).boarding),
            farewell: normalizeVoiceOutcome({
                ...object(object(source.voice).farewell),
                kind: 'farewell'
            })
        };
        if (state.bushTask?.kind === 'pickup_return' && object(source.voice).bush) state.voice.bush = normalizeVoiceOutcome(source.voice.bush);
        if (Array.isArray(object(source.voice).bushChapters)) state.voice.bushChapters = source.voice.bushChapters
            .filter(row => row && row.text && row.speakerName).slice(-12).map(row => ({
                id: text(row.id, 80), kind: text(row.kind, 20), place: text(row.place, 140),
                text: text(row.text, 1200), speakerName: text(row.speakerName, 120) }));
        if (Array.isArray(object(source.voice).bushHistory)) state.voice.bushHistory = object(source.voice).bushHistory
            .filter(row => row && typeof row === 'object' && row.text)
            .slice(-8).map(row => ({ effectId: text(row.effectId, 220), stage: text(row.stage, 60),
                text: text(row.text, 4000), at: Math.max(0, integer(row.at, 0)) }));
        if (routeVoiceCore && Array.isArray(object(source.voice).privateReturnHistory)) state.voice.privateReturnHistory = routeVoiceCore.speechHistory(source.voice.privateReturnHistory).slice(-4).map(function(row) { return { ...row, text: row.text.slice(0,600) }; });
        if (routeVoiceCore && Array.isArray(object(source.voice).clubHistory)) state.voice.clubHistory = routeVoiceCore.speechHistory(source.voice.clubHistory);
        if (Array.isArray(object(source.voice).paxConversation)) state.voice.paxConversation = normalizePaxConversation(source.voice.paxConversation);
        if (state.bushTask?.kind === 'pickup_return' && object(source.voice).bushMemory) state.voice.bushMemory = bushPickupVoiceCore?.normalizeMemory?.(source.voice.bushMemory) || clone(source.voice.bushMemory, {});
        if (object(source.voice).flight) state.voice.flight = normalizeVoiceOutcome(source.voice.flight);
        if (state.recipe === 'poi' && object(source.voice).poiMemory && poiVoiceCore) {
            state.voice.poiMemory = poiVoiceCore.normalizeMemory(source.voice.poiMemory);
        }
        if (state.recipe === 'poi' && object(source.voice).poi) state.voice.poi = normalizeVoiceOutcome(source.voice.poi);
        if (object(source.voice).approach) state.voice.approach = normalizeVoiceOutcome({
            ...object(source.voice.approach), kind: 'approach'
        });
        var workflows = object(source.workflows);
        state.workflows = { complianceInspection: normalizeCompliance(workflows.complianceInspection) };
        state.effects = retainEffects((Array.isArray(source.effects) ? source.effects : []).map(normalizeEffect));
        state.processedEventIds = (Array.isArray(source.processedEventIds) ? source.processedEventIds : [])
            .map(function (value) { return text(value, 220); })
            .filter(Boolean)
            .slice(-MAX_EVENTS);
        return state;
    }

    function normalizeEvent(raw, fallbackSequence) {
        var source = object(raw);
        var type = text(source.type, 100).toUpperCase().replace(/[\s.-]+/g, '_');
        if (!EVENT_SET.has(type)) return null;
        var sequence = Math.max(0, integer(source.sequence, integer(fallbackSequence, 0)));
        var occurredAt = Math.max(0, integer(source.occurredAt || source.at, 0));
        var payload = canonicalValue(object(source.payload));
        var eventId = text(source.eventId || source.id, 220);
        if (!eventId) eventId = 'evt-' + hashValue({ type: type, sequence: sequence, occurredAt: occurredAt, payload: payload });
        return {
            schema: 'ga.mission-execution-event.v1',
            version: CORE_VERSION,
            eventId: eventId,
            type: type,
            sequence: sequence,
            occurredAt: occurredAt,
            payload: payload
        };
    }

    function createEffect(state, event, type, payload) {
        var effectType = text(type, 100).toLowerCase();
        return {
            effectId: 'mfx-' + hashValue({ missionId: state.missionId, eventId: event.eventId, type: effectType,
                ...(event.effectDiscriminator ? { itemId: event.effectDiscriminator } : {}) }),
            type: effectType,
            status: 'requested',
            sourceEventId: event.eventId,
            payload: canonicalValue(object(payload))
        };
    }

    function retainEffects(effects) {
        var keepFrom = Math.max(0, effects.length - MAX_EFFECTS);
        return effects.filter(function (effect, index) { return index >= keepFrom || effect.status === 'requested'; });
    }

    function appendEffect(state, effect) {
        if (!effect || !effect.effectId) return;
        if (state.effects.some(function (item) { return item.effectId === effect.effectId; })) return;
        state.effects.push(effect);
        state.effects = retainEffects(state.effects);
    }

    function appendPayloadManifestSyncEffect(state, event, transition, collector) {
        var transitionSource = object(transition);
        var detachedSource = object(transitionSource.detachedInheritedEquipment);
        var transitionAction = text(transitionSource.action, 40).toLowerCase() || null;
        var transitionItemId = text(transitionSource.itemId, 120) || null;
        var detachedId = text(detachedSource.id, 120) || null;
        state.payload = payloadCore && typeof payloadCore.normalizeOutcome === 'function'
            ? payloadCore.normalizeOutcome({ status: 'pending' }, { updatedAt: event.occurredAt })
            : state.payload;
        var effect = createEffect(state, event, 'payload.sync_manifest_state', {
            operation: 'payload_sync_manifest_state',
            manifestStateHash: hashValue(state.manifest),
            transition: transitionAction || transitionItemId || detachedId ? {
                action: transitionAction,
                itemId: transitionItemId,
                detachedInheritedEquipment: detachedId ? {
                    id: detachedId,
                    weightLbs: Math.max(0, round(detachedSource.weightLbs, 1, 0)),
                    label: text(detachedSource.label, 180) || null,
                    storyName: text(detachedSource.storyName, 180) || null,
                    objectTitle: text(detachedSource.objectTitle, 180) || null,
                    itemType: text(detachedSource.itemType, 40).toLowerCase() || 'cargo',
                    persistentEquipment: true,
                    persistentEquipmentInherited: true
                } : null
            } : null
        });
        if (collector) collector.push(effect);
        else appendEffect(state, effect);
    }

    function appendCargoVisualTransitionEffect(state, event, transition) {
        var transitionSource = object(transition);
        var action = text(transitionSource.action, 40).toLowerCase();
        var itemId = text(transitionSource.itemId, 120);
        if (!action || !itemId) return;
        var item = (Array.isArray(state.manifest.items) ? state.manifest.items : []).find(function (candidate) {
            return text(candidate && candidate.id, 120) === itemId;
        });
        if (!item) return;
        if (text(item.itemType, 40).toLowerCase() === 'passenger') {
            if (transitionSource.manualPassenger === true) appendEffect(state, createEffect(state, event, 'scene.manual_pax', {
                operation: action, itemId: itemId, position: canonicalValue(transitionSource.position), previousItem: canonicalValue(transitionSource.previousItem),
                requestedAt: transitionSource.requestedAt || event.occurredAt
            }));
            return;
        }
        appendEffect(state, createEffect(state, event, 'scene.cargo_item_transition', {
            operation: 'cargo_item_transition',
            ...(Array.isArray(object(event.payload).payloadTransitions) ? { coalesced: true } : {}),
            action: action,
            itemId: itemId,
            manifestKey: text(state.manifest.key || state.manifest.manifestKey, 180) || state.missionId,
            aircraftSlot: text(state.manifest.aircraftSlot, 80),
            position: canonicalValue(transitionSource.position),
            item: canonicalValue(item)
        }));
    }

    function applyCargoFromEvent(state, event) {
        var payload = object(event.payload);
        var manifest = payload.manifest;
        var cargo = payload.cargo;
        if (manifest && typeof manifest === 'object' && !Array.isArray(manifest)) {
            state.manifest = normalizeManifest(manifest);
            var manifestFlightEvents = normalizeFlightEvents(state.manifest.flightEvents);
            if (manifestFlightEvents.flightId || manifestFlightEvents.startAt || manifestFlightEvents.landingAt) {
                state.flightEvents = manifestFlightEvents;
            }
            state.cargo = executionCargo(state.manifest,state.bushTask);
        } else if (cargo && typeof cargo === 'object' && !Array.isArray(cargo)) {
            state.manifest = manifestFromCargo(cargo);
            state.cargo = executionCargo(state.manifest,state.bushTask);
        }
    }

    function commitManifestItemTransition(state, event, itemId, action, context) {
        var manifest = normalizeManifest(state.manifest);
        if (manifestCore && typeof manifestCore.planItemTransition === 'function'
            && typeof manifestCore.commitItemTransition === 'function') {
            var plan = manifestCore.planItemTransition(manifest, { action: action, itemId: itemId }, context);
            if (!plan || plan.ok !== true) return false;
            var committed = manifestCore.commitItemTransition(manifest, plan);
            if (!committed || committed.ok !== true) return false;
        } else {
            var item = manifest.items.find(function (candidate) { return candidate.id === itemId; });
            if (!item) return false;
            item.status = action === 'load' ? 'loaded' : 'unloaded';
        }
        state.manifest = manifest;
        state.cargo = executionCargo(manifest,state.bushTask);
        return true;
    }

    // Home delivery uses the existing arrival gates without rewriting manifest roles.
    function executionCargo(manifest, bushTask) {
        if(bushTask?.kind!=='pickup_return')return normalizeCargo(manifest);
        const projected={...manifest,items:(manifest.items||[]).map(item=>item.deliverAtHome===true
            ? {...item,deliverAtHome:false,deliverAtDestination:true,delivery:'destination'}:item)};
        return normalizeCargo(projected);
    }

    function hasDeparturePassenger(state) {
        return state.cargo.items.some(function (item) {
            return item.itemType === 'passenger' && item.pickup !== 'target';
        });
    }

    function hasBoardingVoiceContext(state) {
        return state.cargo.items.some(function (item) {
            return item.pickup !== 'target';
        });
    }

    function applyStartReadiness(state) {
        var readiness = startCore && typeof startCore.deriveStartReadiness === 'function'
            ? startCore.deriveStartReadiness({
                loadConfirmed: state.flags.loadConfirmed,
                dispatchSigned: state.cargo.signatureScope === 'departure',
                loadInteractionReady: state.flags.boardingSceneConfirmed,
                boardingVoiceComplete: state.flags.boardingVoiceComplete,
                alreadyBoarded: state.phase === 'boarded'
            })
            : { ready: state.flags.loadConfirmed && state.flags.boardingConfirmed };
        if (readiness.ready) {
            state.flags.boardingConfirmed = true;
            state.phase = 'boarded';
            state.subphase = 'start_ready';
            return true;
        }
        state.phase = 'boarding';
        if (!state.flags.boardingSceneConfirmed) state.subphase = 'awaiting_boarding_confirmation';
        else if (!state.flags.boardingVoiceComplete) state.subphase = 'awaiting_boarding_voice';
        else if (!state.flags.loadConfirmed) state.subphase = 'awaiting_load_confirmation';
        return false;
    }

    function requestMissionCloseAfterFarewell(state, event, reason) {
        var compliance = state.workflows.complianceInspection;
        if (compliance.selected === true && !compliance.released) {
            compliance.farewellComplete = true;
            compliance.revision += 1;
            if (compliance.inspectorsWaiting && (compliance.phase === 'approach_started'
                || compliance.phase === 'inspectors_waiting')) {
                compliance.phase = 'request_playing';
                compliance.phaseAt = event.occurredAt;
                compliance.requestText = compliance.requestText
                    || (complianceCore && complianceCore.REQUEST_TEXT)
                    || '';
                appendEffect(state, createEffect(state, event, 'voice.compliance_request', {
                    operation: 'compliance_request',
                    text: compliance.requestText,
                    speaker: complianceCore && complianceCore.INSPECTOR_SPEAKER
                }));
            }
            state.phase = 'end_ready';
            state.subphase = 'inspection_wait';
            state.flags.active = true;
            state.flags.closingPending = false;
            return false;
        }
        if (compliance.remediationRequired) {
            state.phase = 'end_ready';
            state.subphase = 'inspection_remediation';
            state.flags.active = true;
            state.flags.closingPending = false;
            return false;
        }
        state.phase = 'closing';
        state.subphase = 'close_requested';
        state.flags.active = false;
        state.flags.closingPending = true;
        // App parity: _setMissionClosePending() clears the transient Farewell /
        // deboarding runtime markers once the close hand-off has completed.
        // The completed effect history remains available for diagnostics, but
        // these flags must describe the new closing phase rather than the
        // preceding ground sequence.
        state.flags.farewellStarted = false;
        state.flags.farewellCompleted = false;
        state.flags.deboardingCompleted = false;
        appendEffect(state, createEffect(state, event, 'mission.close_requested', {
            operation: 'close',
            reason: text(reason || 'farewell_deboarding_complete', 120)
        }));
        return true;
    }

    function startComplianceArrival(state, event) {
        var compliance = normalizeCompliance(state.workflows.complianceInspection);
        if (compliance.selected == null && complianceCore && typeof complianceCore.decide === 'function') {
            compliance = normalizeCompliance(complianceCore.decide(compliance, {
                roll: finite(object(event.payload).complianceRoll, 0),
                force: object(event.payload).complianceForced === true,
                now: event.occurredAt,
                missionKey: state.missionId,
                flightId: currentFlightEvents(state).flightId
            }));
        }
        // Retain the arrival inventory even at 0 %, so a later debug request
        // evaluates what was carried then, rather than already unloaded items.
        if (!compliance.snapshot && complianceCore && typeof complianceCore.createSnapshot === 'function') {
            compliance.snapshot = complianceCore.createSnapshot(compliance, state.manifest, {
                now: event.occurredAt,
                flightId: currentFlightEvents(state).flightId
            });
        }
        if (compliance.selected !== true || compliance.phase === 'released') {
            state.workflows.complianceInspection = compliance;
            return false;
        }
        if (compliance.phase === 'selected') {
            compliance.phase = 'approach_started';
            compliance.phaseAt = event.occurredAt;
            compliance.requestText = compliance.requestText
                || (complianceCore && complianceCore.REQUEST_TEXT)
                || '';
            compliance.revision += 1;
            appendEffect(state, createEffect(state, event, 'scene.compliance_visit', {
                operation: 'authority_inspection',
                approachFallbackMs: 75000
            }));
        }
        state.workflows.complianceInspection = normalizeCompliance(compliance);
        return true;
    }

    function beginComplianceRequest(state, event) {
        var compliance = normalizeCompliance(state.workflows.complianceInspection);
        if (compliance.selected !== true || compliance.phase === 'released'
            || !compliance.inspectorsWaiting || !compliance.farewellComplete) return false;
        if (compliance.phase === 'request_playing' || compliance.phase === 'evidence_open'
            || compliance.phase === 'result_playing' || compliance.phase === 'departing') return true;
        compliance.phase = 'request_playing';
        compliance.phaseAt = event.occurredAt;
        compliance.requestText = compliance.requestText
            || (complianceCore && complianceCore.REQUEST_TEXT)
            || '';
        compliance.revision += 1;
        state.workflows.complianceInspection = normalizeCompliance(compliance);
        appendEffect(state, createEffect(state, event, 'voice.compliance_request', {
            operation: 'compliance_request',
            text: compliance.requestText,
            speaker: complianceCore && complianceCore.INSPECTOR_SPEAKER
        }));
        return true;
    }

    function eventAllowed(state, event) {
        var phase = state.phase;
        var eventPayload = object(event.payload);
        var eventCargo = eventPayload.manifest && typeof eventPayload.manifest === 'object'
            ? executionCargo(eventPayload.manifest,state.bushTask)
            : (eventPayload.cargo && typeof eventPayload.cargo === 'object'
                ? normalizeCargo(eventPayload.cargo)
                : state.cargo);
        var compliance = state.workflows.complianceInspection;
        if (event.type === 'MISSION_ACCEPTED' || event.type === 'AUTHORITATIVE_SNAPSHOT_IMPORTED') return true;
        if (event.type === 'CARGO_WINDOW_CLOSED' || event.type === 'CARGO_WINDOW_OPENED') return !state.flags.closed;
        if (state.flags.closed && event.type !== 'MISSION_CLOSED' && event.type !== 'EFFECT_ACKNOWLEDGED') return false;
        if (event.type === 'PREFLIGHT_GROUND_OBSERVED') return !state.flags.started
            && (eventPayload.onGround === null || typeof eventPayload.onGround === 'boolean')
            && typeof eventPayload.groundStill === 'boolean'
            && (!eventPayload.groundStill || eventPayload.onGround === true);
        if (event.type === 'GROUND_HANDLING_INVALIDATED') return state.flags.started === true;
        if (event.type === 'CARGO_STATE_CHANGED') return true;
        if (event.type === 'PREPARE_REQUESTED') return phase === 'planned';
        if (event.type === 'BOARDING_STARTED') {
            return phase === 'prepare' && state.effects.some(function (effect) {
                return effect.type === 'scene.prepare' && effect.status === 'completed';
            });
        }
        if (event.type === 'BOARDING_SCENE_CONFIRMED') {
            return phase === 'boarding' && !state.flags.boardingSceneConfirmed;
        }
        if (event.type === 'BOARDING_CONFIRMED') {
            // Retained for deterministic replay of pre-migration App bundles.
            // Tracker authority itself can only reach this event through the
            // scene/voice effect chain enforced by its adapter.
            return phase === 'boarding' || phase === 'prepare';
        }
        if (event.type === 'LOAD_CONFIRMATION_REQUESTED') {
            var departureGate = startCore && typeof startCore.deriveDepartureConfirmationGate === 'function'
                ? startCore.deriveDepartureConfirmationGate({
                    requiredMissingCount: eventCargo.summary.departureMissing,
                    signatureMatches: eventCargo.signatureScope === 'departure',
                    signatureAnimating: false,
                    payloadFinalizeRunning: state.flags.payloadSyncRequested
                })
                : { ok: eventCargo.summary.departureReady && (eventCargo.summary.departureTotal === 0 || eventCargo.signatureScope === 'departure') };
            return (phase === 'prepare' || phase === 'boarding') && !state.flags.loadConfirmed && departureGate.ok === true;
        }
        if (event.type === 'LOAD_CONFIRMED') {
            return (phase === 'prepare' || phase === 'boarding' || phase === 'boarded')
                && eventCargo.summary.departureReady
                && eventCargo.signatureScope === 'departure';
        }
        if (event.type === 'MISSION_STARTED') return phase === 'boarded' && state.flags.loadConfirmed && state.flags.boardingConfirmed;
        if (event.type === 'AIRBORNE') return state.flags.started || phase === 'active' || phase === 'enroute';
        if(event.type==='BUSH_PICKUP_SCENE_REQUESTED')return state.bushTask?.kind==='pickup_return' && state.flags.active && !state.progress.returnLeg
            && !state.effects.some(e=>e.type==='scene.arrival');
        if(event.type==='BUSH_PICKUP_BOARDING_REQUESTED')return state.bushTask?.kind==='pickup_return' && state.flags.active && state.flags.groundStill
            && state.phase==='on_task' && state.bushTask.pickupReady && state.manifest.items.some(i=>i.id===eventPayload.itemId && i.itemType==='passenger' && i.pickupLocation==='target' && i.status!=='loaded')
            && !state.effects.some(e=>e.type==='scene.manual_pax'&&e.status==='requested');
        if (event.type === 'BUSH_TASK_OBSERVED') return !!state.bushTask && state.flags.active && !state.flags.closed
            && !state.flags.closingPending && eventPayload.bushTask?.schema === state.bushTask.schema
            && eventPayload.bushTask.missionId === state.missionId && eventPayload.bushTask.profileId === state.bushTask.profileId
            && typeof eventPayload.bushTask.canEndHere === 'boolean' && !!eventPayload.bushTask.progress;
        if (event.type === 'POI_LIFECYCLE_OBSERVED') return state.recipe === 'poi' && state.flags.started && !state.flags.closed
            && ['flightEligible', 'canEndHere', 'endedAtHome', 'needsRideHome'].every(function (key) { return typeof object(eventPayload.poiLifecycle)[key] === 'boolean'; });
        if (event.type === 'POI_ACTION_VOICE_REQUESTED') return poiActionAllowed(state)
            && ['poi_status', 'poi_orientation', 'poi_tell_more'].includes(eventPayload.action)
            && (eventPayload.action !== 'poi_tell_more' || (state.flags.active && eventPayload.resolvedRecipe?.taskDomain === 'poi_learning_guide'))
            && eventPayload.resolvedRecipe?.schema === 'ga.mission-poi-voice-recipe.v1'
            && eventPayload.resolvedRecipe.missionId === state.missionId;
        if (event.type === 'POI_VOICE_TEXT_READY') return (state.recipe === 'poi' || !!state.trainingTask) && (state.flags.active
            || state.effects.some(function (effect) { return effect.effectId === eventPayload.effectId && !!effect.payload.action; }))
            && !state.flags.closingPending && !state.flags.farewellStarted
            && typeof eventPayload.text === 'string' && eventPayload.text.length > 0 && eventPayload.text.length <= 4000
            && state.effects.some(function (effect) { return effect.effectId === eventPayload.effectId
                && effect.type === 'voice.poi' && effect.status === 'requested' && !effect.payload.resolvedText; });
        if (event.type === 'SAR_TARGET_SCENE_REQUESTED') return !!state.sarScene && state.flags.active && !state.flags.closed
            && !state.effects.some(function (effect) { return effect.type === 'scene.target' && effect.status === 'requested'; })
            && (eventPayload.check === 'build' ? state.sarScene.status === 'waiting'
                : eventPayload.check === 'entry' && state.sarScene.status !== 'waiting' && state.sarScene.entryChecked !== true);
        if (event.type === 'SAR_TARGET_SCENE_RESOLVED') return !!state.sarScene && state.sarScene.status !== 'waiting' && !state.flags.closed
            && (eventPayload.status === 'unavailable' || (eventPayload.status === 'built' && !!text(eventPayload.placeId, 40)));
        if (event.type === 'FIRE_SCENE_RECOVERY_REQUESTED') return state.recipe === 'poi' && state.flags.active && !state.flags.closed
            && state.effects.some(effect => effect.type === 'smoke.spawn');
        if (event.type === 'APT_TRAINING_OBSERVED' || event.type === 'APT_TRAINING_ACTION_OBSERVED') {
            var trainingTask = eventPayload.trainingTask;
            return state.recipe === 'apt' && state.flags.active && !state.flags.closingPending && !state.flags.farewellStarted
                && trainingTask?.schema === 'ga.tracker-apt-training.v1' && trainingTask.missionId === state.missionId
                && trainingTask.sequence === Number(state.trainingTask?.sequence || 0) + 1
                && Number.isFinite(trainingTask.observedAt) && trainingTask.observedAt > Number(state.trainingTask?.observedAt || 0)
                && !!trainingTask.state?.checkpoint?.procedureState && !!trainingTask.state?.progress
                && (event.type !== 'APT_TRAINING_ACTION_OBSERVED' || allowedActions(state).includes(eventPayload.action));
        }
        if (event.type === 'TRAINING_ACTION_OBSERVED') return (eventPayload.action === 'training_end' ? trainingEndAllowed(state) : poiActionAllowed(state)) && state.flags.active
            && !!state.poiTask?.trainingState && ['training_end','training_ready','training_abort','training_extra','training_repeat_exercise','training_choose_exercise','training_repeat_instruction','poi_status'].includes(eventPayload.action)
            && validPoiObservation(eventPayload.poiTask, state.missionId)
            && eventPayload.poiTask.sequence === state.poiTask.sequence + 1
            && eventPayload.poiTask.observedAt > state.poiTask.observedAt;
        if (event.type === 'SAR_REPORT_OBSERVED') return poiActionAllowed(state) && state.flags.active
            && state.poiTask?.sarReport === true && !state.poiTask.sarV3 && !state.poiTask.detector.satisfied && !state.poiTask.detector.aborted
            && eventPayload.action === 'poi_report_found' && validPoiObservation(eventPayload.poiTask,state.missionId)
            && eventPayload.poiTask.sequence === state.poiTask.sequence + 1
            && eventPayload.poiTask.observedAt > state.poiTask.observedAt;
        // Freie SAR-Suche (v3): Knopf und Sprache, auch waehrend der Beobachter spricht.
        if (event.type === 'SAR_ACTION_OBSERVED') return sarActionAllowed(state)
            && !!eventPayload.action && validPoiObservation(eventPayload.poiTask, state.missionId) && !!eventPayload.poiTask.sarV3
            && eventPayload.poiTask.sequence === state.poiTask.sequence + 1
            && eventPayload.poiTask.observedAt > state.poiTask.observedAt;
        if (event.type === 'FIRE_ACTION_OBSERVED') return poiActionAllowed(state) && state.flags.active
            && !!state.poiTask?.fireState && ['fire_position', 'fire_no_smoke', 'fire_smoke_visible'].includes(eventPayload.action)
            && validPoiObservation(eventPayload.poiTask, state.missionId)
            && eventPayload.poiTask.sequence === state.poiTask.sequence + 1
            && eventPayload.poiTask.observedAt > state.poiTask.observedAt;
        if (event.type === 'POI_TASK_OBSERVED') {
            var poi = object(eventPayload.poiTask);
            return state.recipe === 'poi' && state.flags.active && !state.flags.closingPending
                && !state.flags.farewellStarted
                && validPoiObservation(poi, state.missionId)
                && poi.sequence === Number(state.poiTask?.sequence || 0) + 1
                && (!state.poiTask || (poi.observedAt > state.poiTask.observedAt
                    && (!state.poiTask.detector.satisfied || !!state.poiTask.trainingState || !!state.poiTask.sarV3) && !state.poiTask.detector.aborted));
        }
        if (event.type === 'TARGET_ENTERED' || event.type === 'TASK_PROGRESS') return state.flags.active;
        if (event.type === 'TOUCHDOWN' || event.type === 'GROUND_STILL') return state.flags.started || state.flags.active;
        if (event.type === 'PICKUP_CONFIRMED') {
            return state.flags.active
                && state.flags.groundStill
                && !state.progress.returnLeg
                && (state.bushTask?.kind !== 'pickup_return' || state.bushTask.pickupReady === true)
                && eventCargo.summary.pickupTotal > 0
                && eventCargo.summary.pickupMissing === 0
                && eventCargo.signatureScope === 'pickup';
        }
        if (event.type === 'UNLOAD_CONFIRMED') {
            return state.flags.active
                && state.flags.groundStill
                && !state.flags.unloadConfirmed
                && eventCargo.summary.destinationTotal > 0
                && eventCargo.summary.destinationRemaining === 0
                && eventCargo.signatureScope === 'arrival';
        }
        if (event.type === 'PAX_DEBOARDING_REQUESTED') {
            return state.flags.active
                && state.flags.groundStill
                && (phase === 'end_unloading' || phase === 'end_ready')
                && state.cargo.items.some(function (item) {
                    return item.itemType === 'passenger' && item.status === 'loaded' && item.delivery === 'destination';
                });
        }
        if (event.type === 'PAX_DEBOARDING_CONFIRMED') {
            return state.flags.active
                && state.flags.groundStill
                && (phase === 'end_unloading' || phase === 'end_ready')
                && (
                    state.cargo.items.some(function (item) {
                        return item.itemType === 'passenger' && item.status === 'loaded' && item.delivery === 'destination';
                    })
                    || state.effects.some(function (effect) {
                        return effect.type === 'scene.deboarding' && effect.status === 'requested';
                    })
                );
        }
        if (event.type === 'BUSH_VOICE_REQUESTED') return state.bushTask?.kind === 'pickup_return' && state.flags.active && !state.flags.closingPending && !!event.payload.resolvedRecipe;
        // Rolling away before the mission is ready (tracker-mission-premature-taxi-core): the only
        // flight remark that is spoken before the start, in prepare and boarding only.
        if (event.type === 'APT_FLIGHT_VOICE_REQUESTED' && object(event.payload).kind === 'premature_taxi') {
            return (phase === 'prepare' || phase === 'boarding') && !state.flags.active && !state.flags.closingPending;
        }
        // Freie Intercom-Frage ab dem echten Einsteigen (v691 boarded; seit 09.12.2026 schon in boarding, sobald
        // der Pax sitzt und begruesst hat): nur die freie Frage, vor dem Start. Seit v706 auch eine faellige
        // Pax-Aufgabe (Timer am Boden, User 11.12.2026; docs/Pax Tasks.md).
        if (event.type === 'APT_FLIGHT_VOICE_REQUESTED' && object(event.payload).kind === 'pax_query'
            && ['pax_free_question', 'pax_task_due'].indexOf(object(event.payload).action) !== -1 && !state.flags.active
            && (phase === 'boarded' || (phase === 'boarding' && state.flags.boardingSceneConfirmed && state.flags.boardingVoiceComplete))) {
            return !state.flags.closingPending && !state.flags.farewellStarted && !state.flags.farewellCompleted;
        }
        if (event.type === 'APT_FLIGHT_VOICE_REQUESTED') return state.flags.active && !state.flags.closingPending
            && !state.flags.farewellStarted && !state.flags.farewellCompleted && phase !== 'closing';
        if (event.type === 'APT_APPROACH_VOICE_REQUESTED') {
            return state.flags.active && phase !== 'closing' && !state.flags.closingPending && !state.flags.farewellStarted
                && !state.flags.farewellCompleted && !state.flags.unloadConfirmed
                && !state.voice.approach && !state.effects.some(function (effect) {
                    return effect.type === 'voice.approach' || effect.type === 'scene.deboarding';
                });
        }
        if (event.type === 'FAREWELL_STARTED') {
            return !state.flags.farewellStarted
                && (phase === 'end_ready' || phase === 'end_unloading' || phase === 'closing')
                && state.effects.some(function (effect) {
                    return effect.type === 'scene.deboarding' && effect.status === 'requested';
                });
        }
        if (event.type === 'FAREWELL_COMPLETED') {
            return state.flags.farewellStarted
                && !state.flags.farewellCompleted
                && (phase === 'end_ready' || phase === 'end_unloading' || phase === 'closing')
                && state.effects.some(function (effect) {
                    return effect.type === 'voice.farewell' && effect.status === 'requested';
                });
        }
        if (event.type === 'COMPLIANCE_DEBUG_FORCED') return state.flags.started && state.flags.active
            && ['active', 'enroute', 'on_task', 'return_leg', 'end_unloading', 'end_ready'].includes(phase)
            && compliance.phase !== 'released';
        if (event.type === 'COMPLIANCE_EVENT') return !state.flags.closed;
        if (event.type === 'COMPLIANCE_INSPECTORS_WAITING') {
            return compliance.selected === true
                && (compliance.phase === 'approach_started' || compliance.phase === 'inspectors_waiting');
        }
        if (event.type === 'COMPLIANCE_REQUEST_COMPLETED') {
            return compliance.selected === true
                && compliance.phase === 'request_playing'
                && state.effects.some(function (effect) {
                    return effect.type === 'voice.compliance_request' && effect.status === 'requested';
                });
        }
        if (event.type === 'COMPLIANCE_RESULT_COMPLETED') {
            return compliance.selected === true
                && compliance.phase === 'result_playing'
                && state.effects.some(function (effect) {
                    return effect.type === 'voice.compliance_result' && effect.status === 'requested';
                });
        }
        if (event.type === 'COMPLIANCE_RELEASED') {
            return compliance.selected === true && compliance.phase === 'departing';
        }
        if (event.type === 'EFFECT_ACKNOWLEDGED') {
            var effectId = text(object(event.payload).effectId, 220);
            var effectStatus = text(object(event.payload).status, 40).toLowerCase();
            return !!effectId
                && (effectStatus === 'completed' || effectStatus === 'failed')
                && state.effects.some(function (effect) {
                    return effect.effectId === effectId && effect.status === 'requested';
                });
        }
        if (event.type === 'CLOSE_REQUESTED') {
            var closeDeboardingPending = state.effects.some(function (effect) {
                return (effect.type === 'scene.deboarding'
                    || effect.type === 'voice.farewell'
                    || effect.type === 'scene.deboarding_continue')
                    && effect.status === 'requested';
            });
            return (phase === 'end_ready' || phase === 'closing')
                && !closeDeboardingPending
                && eventCargo.summary.destinationRemaining === 0
                && (eventCargo.summary.destinationTotal === 0
                    || (eventCargo.signatureScope === 'arrival' && state.flags.unloadConfirmed))
                && (!(compliance.selected === true && !compliance.released)
                    || ['selected', 'approach_started', 'inspectors_waiting'].includes(compliance.phase))
                && !compliance.remediationRequired;
        }
        if (event.type === 'MISSION_CLOSED') return phase === 'closing' || phase === 'end_ready';
        return false;
    }

    function reduce(rawState, rawEvent) {
        var state = normalizeState(rawState);
        var event = normalizeEvent(rawEvent, state.revision + 1);
        if (!event || state.processedEventIds.includes(event.eventId) || !eventAllowed(state, event)) return state;
        if (event.type === 'AUTHORITATIVE_SNAPSHOT_IMPORTED') {
            var imported = projectLegacyBundle(object(event.payload).resumeBundle);
            if (!imported || imported.missionId !== state.missionId) return state;
            imported.revision = state.revision + 1;
            imported.processedEventIds = state.processedEventIds.concat(event.eventId).slice(-MAX_EVENTS);
            return normalizeState(imported);
        }
        if (event.type === 'CARGO_WINDOW_OPENED') {
            state.cargoWindowOpenId = event.eventId;
            state.cargoWindowMode = object(event.payload).mode;
            delete state.cargoWindowCloseId;
        } else if (event.type === 'CARGO_WINDOW_CLOSED') {
            state.cargoWindowCloseId = event.eventId;
            delete state.cargoWindowOpenId;
            delete state.cargoWindowMode;
        } else if (event.type === 'MISSION_ACCEPTED') {
            state.phase = 'planned';
            state.subphase = 'accepted';
            state.flags.accepted = true;
        } else if (event.type === 'PREPARE_REQUESTED') {
            state.phase = 'prepare';
            state.subphase = 'ground_preparation';
            state.flags.prepared = true;
            if (event.payload.syncInitialPayload === true) appendPayloadManifestSyncEffect(state, event, null);
            appendEffect(state, createEffect(state, event, 'scene.prepare', { operation: 'prepare' }));
        } else if (event.type === 'BOARDING_STARTED') {
            delete state.cargoWindowCloseId;
            state.phase = 'boarding';
            state.subphase = 'boarding';
            state.flags.prepared = true;
            state.flags.boardingSceneConfirmed = false;
            state.flags.boardingVoiceComplete = false;
            state.flags.boardingConfirmed = false;
            appendEffect(state, createEffect(state, event, 'scene.boarding', { operation: 'boarding' }));
        } else if (event.type === 'BOARDING_SCENE_CONFIRMED') {
            applyCargoFromEvent(state, event);
            var boardingScenePayloadChanged = false;
            state.manifest.items.forEach(function (item) {
                if (!item || String(item.itemType || '').toLowerCase() !== 'passenger'
                    || String(item.status || 'pending') !== 'pending'
                    || item.pickupLocation === 'target') return;
                boardingScenePayloadChanged = commitManifestItemTransition(state, event, item.id, 'load', {
                    now: event.occurredAt,
                    groundHandlingAllowed: true,
                    complianceAllowed: true,
                    missionActive: false,
                    atTarget: false,
                    reloadAllowed: true,
                    effectAcknowledged: 'passenger.board'
                }) || boardingScenePayloadChanged;
            });
            if (boardingScenePayloadChanged) appendPayloadManifestSyncEffect(state, event, { action: 'passenger_load' });
            state.flags.boardingSceneConfirmed = true;
            var boardingPlan = startCore && typeof startCore.deriveBoardingAckPlan === 'function'
                ? startCore.deriveBoardingAckPlan({
                    sceneConfirmed: true,
                    hasBoardingPassenger: hasDeparturePassenger(state),
                    hasBoardingVoiceContext: hasBoardingVoiceContext(state),
                    boardingVoiceComplete: false
                })
                : { action: hasBoardingVoiceContext(state) ? 'play_boarding_voice' : 'complete_boarding' };
            if (boardingPlan.action === 'play_boarding_voice') {
                state.subphase = 'awaiting_boarding_voice';
                state.voice.boarding = normalizeVoiceOutcome({ status: 'pending', kind: 'boarding' });
                appendEffect(state, createEffect(state, event, 'voice.boarding', { operation: 'boarding_voice' }));
            } else {
                state.flags.boardingVoiceComplete = true;
                state.flags.boardingConfirmed = true;
                applyStartReadiness(state);
            }
        } else if (event.type === 'BUSH_VOICE_REQUESTED') {
            state.voice.bushMemory = bushPickupVoiceCore?.normalizeMemory?.(event.payload.bushMemory) || clone(event.payload.bushMemory, {});
            state.voice.bush = normalizeVoiceOutcome({ kind: event.payload.stage || event.payload.kind || 'bush', status: 'pending' });
            appendEffect(state, createEffect(state, event, 'voice.bush', canonicalValue(event.payload)));
        } else if (event.type === 'APT_FLIGHT_VOICE_REQUESTED') {
            appendEffect(state, createEffect(state, event, 'voice.flight', canonicalValue(event.payload)));
        } else if (event.type === 'APT_APPROACH_VOICE_REQUESTED') {
            state.voice.approach = normalizeVoiceOutcome({ status: 'pending', kind: 'approach' });
            appendEffect(state, createEffect(state, event, 'voice.approach', { flightData: clone(event.payload.flightData, {}), weatherMismatchUsed: event.payload.weatherMismatchUsed === true }));
        } else if (event.type === 'BOARDING_CONFIRMED') {
            applyCargoFromEvent(state, event);
            var boardingPayloadChanged = false;
            state.manifest.items.forEach(function (item) {
                if (!item || String(item.itemType || '').toLowerCase() !== 'passenger'
                    || String(item.status || 'pending') !== 'pending'
                    || item.pickupLocation === 'target') return;
                boardingPayloadChanged = commitManifestItemTransition(state, event, item.id, 'load', {
                    now: event.occurredAt,
                    groundHandlingAllowed: true,
                    complianceAllowed: true,
                    missionActive: false,
                    atTarget: false,
                    reloadAllowed: true,
                    effectAcknowledged: 'passenger.board'
                }) || boardingPayloadChanged;
            });
            if (boardingPayloadChanged) appendPayloadManifestSyncEffect(state, event, { action: 'passenger_load' });
            state.flags.boardingSceneConfirmed = true;
            state.flags.boardingVoiceComplete = true;
            state.flags.boardingConfirmed = true;
            applyStartReadiness(state);
        } else if (event.type === 'LOAD_CONFIRMATION_REQUESTED') {
            applyCargoFromEvent(state, event);
            state.flags.payloadSyncRequested = true;
            state.subphase = 'payload_sync';
            state.payload = payloadCore && typeof payloadCore.normalizeOutcome === 'function'
                ? payloadCore.normalizeOutcome({ status: 'pending' }, { updatedAt: event.occurredAt })
                : state.payload;
            var payloadSyncContext = object(event.payload).payloadContext;
            appendEffect(state, createEffect(state, event, 'payload.sync_before_start', {
                operation: 'payload_sync_before_start',
                manifestStateHash: hashValue(state.manifest),
                payloadContext: payloadSyncContext ? {
                    fallbackPaxCount: Math.max(0, Math.min(6, integer(payloadSyncContext.fallbackPaxCount, 0))),
                    fallbackPaxWeightLbs: Math.max(1, round(payloadSyncContext.fallbackPaxWeightLbs, 1, 180))
                } : null
            }));
        } else if (event.type === 'LOAD_CONFIRMED') {
            applyCargoFromEvent(state, event);
            if (object(event.payload).payloadOutcome && payloadCore && typeof payloadCore.normalizeOutcome === 'function') {
                state.payload = payloadCore.normalizeOutcome(object(event.payload).payloadOutcome);
            }
            state.flags.payloadSyncRequested = false;
            state.flags.loadConfirmed = true;
            applyStartReadiness(state);
        } else if (event.type === 'MISSION_STARTED') {
            state.flightEvents = normalizeFlightEvents(state.flightEvents);
            if (!state.flightEvents.startAt) state.flightEvents.startAt = event.occurredAt || null;
            if (!state.flightEvents.flightId) {
                var flightManifestKey = text(state.manifest.key, 180) || state.missionId;
                state.flightEvents.flightId = flightManifestKey + '|' + (state.flightEvents.startAt || 'flight');
            }
            state.phase = 'active';
            state.subphase = 'departure';
            if (object(event.payload).arrivalScene === true) {
                appendEffect(state, createEffect(state, event, 'scene.arrival', { operation: 'arrival' }));
            }
            if (state.recipe === 'poi' && object(event.payload).targetScene === true) {
                appendEffect(state, createEffect(state, event, 'scene.target', { operation: 'target' }));
            }
            if (state.recipe === 'poi' && object(event.payload).sarScene === true) state.sarScene = { schema: 'ga.sar-scene.v1', status: 'waiting' };
            if (state.recipe === 'poi' && object(event.payload).smokeScene === true) {
                appendEffect(state, createEffect(state, event, 'smoke.spawn', { operation: 'fire_watch' }));
            }
            state.flags.started = true;
            state.flags.active = true;
        } else if (event.type === 'AIRBORNE') {
            state.phase = state.progress.returnLeg ? 'return_leg' : 'enroute';
            state.subphase = state.progress.returnLeg ? 'return_flight' : 'outbound_flight';
            state.flags.started = true;
            state.flags.active = true;
            state.flags.onGround = false;
            state.flags.groundStill = false;
            state.progress.airborneSeen = true;
        } else if (event.type === 'SAR_TARGET_SCENE_REQUESTED') {
            if (event.payload.check === 'entry') state.sarScene.entryChecked = true;
            else state.sarScene.status = 'requested';
            appendEffect(state, createEffect(state, event, 'scene.target', { operation: event.payload.check === 'entry' ? 'target_check' : 'target' }));
        } else if (event.type === 'SAR_TARGET_SCENE_RESOLVED') {
            Object.assign(state.sarScene, { status: event.payload.status, placeId: text(event.payload.placeId, 40) || null,
                title: text(event.payload.title, 180) || null, reason: text(event.payload.reason, 60) || null });
        } else if (event.type === 'FIRE_SCENE_RECOVERY_REQUESTED') {
            appendEffect(state, createEffect(state, event, 'smoke.spawn', { operation: 'fire_watch_recovery' }));
        } else if (event.type === 'BUSH_TASK_OBSERVED') {
            state.bushTask = canonicalValue(event.payload.bushTask);
            if(state.bushTask.kind==='pickup_return' && state.bushTask.pickupReady && !state.progress.returnLeg) {
                state.phase='on_task';state.subphase=state.bushTask.progress.status;
            }
        } else if(event.type==='BUSH_PICKUP_SCENE_REQUESTED') {
            appendEffect(state,createEffect(state,event,'scene.arrival',{operation:'arrival'}));
        } else if(event.type==='BUSH_PICKUP_BOARDING_REQUESTED') {
            appendEffect(state,createEffect(state,event,'scene.manual_pax',{operation:'load',itemId:event.payload.itemId,
                position:event.payload.position,requestedAt:event.occurredAt,bushPickup:true,
                previousItem:canonicalValue(state.manifest.items.find(i=>i.id===event.payload.itemId))}));
        } else if (event.type === 'POI_LIFECYCLE_OBSERVED') {
            state.poiLifecycle = canonicalValue(event.payload.poiLifecycle);
        } else if (event.type === 'POI_ACTION_VOICE_REQUESTED') {
            if (event.payload.action === 'poi_tell_more' && poiVoiceCore) state.voice.poiMemory = poiVoiceCore.normalizeMemory(event.payload.memory);
            appendEffect(state, createEffect(state, event, 'voice.poi', canonicalValue(event.payload)));
        } else if (event.type === 'POI_VOICE_TEXT_READY') {
            var speakingEffect = state.effects.find(function (effect) { return effect.effectId === event.payload.effectId; });
            speakingEffect.payload.resolvedText = event.payload.text;
            speakingEffect.payload.resolvedTextAt = event.occurredAt;
            state.voice.poi = normalizeVoiceOutcome({ kind: 'poi', label: speakingEffect.payload.label, status: 'pending', text: event.payload.text,
                speaker: speakingEffect.payload.resolvedRecipe?.speaker, updatedAt: event.occurredAt, playback: 'pending' });
            if (poiVoiceCore) state.voice.poiMemory = poiVoiceCore.captureMemory(
                state.voice.poiMemory || {}, speakingEffect.payload.label, event.payload.text, speakingEffect.payload.resolvedRecipe?.taskDomain);
        } else if (event.type === 'APT_TRAINING_OBSERVED' || event.type === 'APT_TRAINING_ACTION_OBSERVED') {
            state.trainingTask = canonicalValue(event.payload.trainingTask);
            (event.payload.voiceEffects || []).forEach(function(cue,index) {
                appendEffect(state,createEffect(state,{...event,eventId:event.eventId+':voice:'+index},'voice.poi',canonicalValue({...cue,aptTraining:true})));
            });
        } else if (event.type === 'POI_TASK_OBSERVED' || event.type === 'SAR_REPORT_OBSERVED' || event.type === 'SAR_ACTION_OBSERVED' || event.type === 'FIRE_ACTION_OBSERVED' || event.type === 'TRAINING_ACTION_OBSERVED') {
            state.poiTask = canonicalValue(event.payload.poiTask);
            var detector = state.poiTask.detector;
            state.progress.targetSatisfied = detector.satisfied === true;
            state.progress.taskAborted = detector.aborted === true;
            state.progress.manualConfirmed = detector.manualConfirmed === true;
            state.progress.atTargetDone = detector.atTargetDone === true;
            state.progress.dwellSec = Number(detector.dwellSec) || 0;
            state.progress.attempts = Number(detector.attempts) || 0;
            if (state.poiTask.suspendedAt === null
                && !['end_unloading', 'end_ready', 'closing', 'closed'].includes(state.phase)) {
                if (detector.satisfied || detector.aborted) {
                    state.progress.returnLeg = true;
                    state.phase = 'return_leg';
                    state.subphase = detector.aborted ? 'task_aborted' : 'task_satisfied';
                } else if (detector.inRadius) {
                    state.phase = 'on_task';
                    state.subphase = 'task_progress';
                } else if (state.phase === 'on_task') {
                    state.phase = 'enroute';
                    state.subphase = 'outbound_flight';
                }
            }
            (Array.isArray(event.payload.voiceEffects) ? event.payload.voiceEffects : []).forEach(function (cue, index) {
                if (['found','not_found'].includes(cue.sarSearchOutcome) && poiVoiceCore) state.voice.poiMemory = poiVoiceCore.normalizeMemory({...object(state.voice.poiMemory),sarSearchOutcome:cue.sarSearchOutcome});
                if (cue.inspectionOutcome && poiVoiceCore) state.voice.poiMemory = poiVoiceCore.normalizeMemory({
                    ...object(state.voice.poiMemory), inspectionOutcome: cue.inspectionOutcome
                });
                appendEffect(state, createEffect(state, { ...event, eventId: event.eventId + ':voice:' + index }, 'voice.poi', canonicalValue(cue)));
            });
        } else if (event.type === 'TARGET_ENTERED') {
            state.phase = 'on_task';
            state.subphase = 'target_entered';
            state.progress.atTargetDone = true;
        } else if (event.type === 'TASK_PROGRESS') {
            state.progress.targetSatisfied = object(event.payload).satisfied === true || state.progress.targetSatisfied;
            state.progress.taskAborted = object(event.payload).aborted === true || state.progress.taskAborted;
            state.progress.manualConfirmed = object(event.payload).manualConfirmed === true || state.progress.manualConfirmed;
            state.progress.dwellSec = Math.max(state.progress.dwellSec, Math.max(0, round(object(event.payload).dwellSec, 1, 0)));
            state.progress.attempts = Math.max(state.progress.attempts, Math.max(0, integer(object(event.payload).attempts, 0)));
            state.subphase = state.progress.targetSatisfied ? 'task_satisfied' : 'task_progress';
        } else if (event.type === 'GROUND_HANDLING_INVALIDATED') {
            state.flags.groundStill = false;
        } else if (event.type === 'PREFLIGHT_GROUND_OBSERVED') {
            state.flags.onGround = event.payload.onGround;
            state.flags.groundStill = event.payload.groundStill;
        } else if (event.type === 'TOUCHDOWN') {
            state.flags.onGround = true;
            state.flags.groundStill = false;
            state.subphase = 'touchdown';
            if (object(event.payload).recordLandingEvent === true) {
                state.flightEvents = currentFlightEvents(state);
                if (!state.flightEvents.landingAt) state.flightEvents.landingAt = event.occurredAt || null;
            }
        } else if (event.type === 'GROUND_STILL') {
            state.flags.onGround = true;
            state.flags.groundStill = true;
            if ((state.bushTask ? state.bushTask.canEndHere : state.recipe === 'poi' && state.poiLifecycle ? state.poiLifecycle.canEndHere
                : object(event.payload).atDestination === true && state.progress.airborneSeen)) {
                state.flightEvents = currentFlightEvents(state);
                if (!state.flightEvents.landingAt) state.flightEvents.landingAt = event.occurredAt || null;
                state.phase = state.cargo.summary.destinationRemaining > 0 ? 'end_unloading' : 'end_ready';
                startComplianceArrival(state, event);
            }
            state.subphase = 'ground_still';
        } else if (event.type === 'PICKUP_CONFIRMED') {
            applyCargoFromEvent(state, event);
            state.phase = 'return_leg';
            state.subphase = 'pickup_complete';
            state.progress.pickupCompleted = true;
            state.progress.returnLeg = true;
            if(state.bushTask?.kind==='pickup_return'){
                state.bushTask.pickupReady=false;
                Object.assign(state.bushTask.progress,{pickupReady:false,pickupCompleted:true,pickupConfirmed:true,targetReached:true,status:'return_leg'});
                appendEffect(state,createEffect(state,event,'scene.bush_pickup_clear',{operation:'pickup_clear'}));
            }
            appendEffect(state, createEffect(state, event, 'cargo.pickup_confirmed', { operation: 'pickup' }));
        } else if (event.type === 'UNLOAD_CONFIRMED') {
            applyCargoFromEvent(state, event);
            state.phase = 'end_ready';
            state.subphase = 'unload_complete';
            state.flags.unloadConfirmed = true;
            appendEffect(state, createEffect(state, event, 'cargo.unload_confirmed', { operation: 'unload' }));
        } else if (event.type === 'PAX_DEBOARDING_REQUESTED') {
            state.subphase = 'pax_deboarding';
            appendEffect(state, createEffect(state, event, 'scene.deboarding', {
                operation: 'pax_deboarding',
                coordinateFarewell: false,
                position: object(event.payload).position
            }));
        } else if (event.type === 'PAX_DEBOARDING_CONFIRMED') {
            var deboardingEffect = state.effects.find(function (effect) {
                return effect.type === 'scene.deboarding' && effect.status === 'requested';
            });
            var deboardingPosition = object(deboardingEffect && deboardingEffect.payload).position;
            // This ACK completes the passenger handoff already covered by the
            // confirmed arrival signature; it is not a new user cargo edit.
            var confirmedArrivalSignature = state.flags.unloadConfirmed && state.manifest.dispatchSignature?.scope === 'arrival'
                ? canonicalValue(state.manifest.dispatchSignature) : null;
            var deboardingPayloadChanged = false;
            state.manifest.items.forEach(function (item) {
                if (!item || String(item.itemType || '').toLowerCase() !== 'passenger'
                    || String(item.status || '') !== 'loaded'
                    || (item.deliverAtDestination === false && !(state.bushTask?.kind === 'pickup_return' && state.progress.returnLeg && item.deliverAtHome === true))) return;
                deboardingPayloadChanged = commitManifestItemTransition(state, event, item.id, 'unload', {
                    now: event.occurredAt,
                    groundHandlingAllowed: true,
                    complianceAllowed: true,
                    atHome: state.bushTask?.kind === 'pickup_return' && state.progress.returnLeg,
                    effectAcknowledged: 'passenger.deboard',
                    position: deboardingPosition
                }) || deboardingPayloadChanged;
            });
            if (confirmedArrivalSignature) {
                state.manifest.dispatchSignature = confirmedArrivalSignature;
                state.cargo = executionCargo(state.manifest,state.bushTask);
            }
            if (deboardingPayloadChanged) appendPayloadManifestSyncEffect(state, event, { action: 'passenger_unload' });
            state.flags.deboardingCompleted = true;
            state.phase = state.cargo.summary.destinationRemaining > 0 ? 'end_unloading' : 'end_ready';
            state.subphase = 'pax_deboarded';
            if (state.phase === 'end_ready'
                && state.flags.unloadConfirmed
                && state.flags.farewellCompleted) {
                requestMissionCloseAfterFarewell(state, event, 'passenger_handoff_complete');
            }
        } else if (event.type === 'FAREWELL_STARTED') {
            state.flags.farewellStarted = true;
            state.subphase = 'farewell_wait';
            appendEffect(state, createEffect(state, event, 'voice.farewell', { operation: 'farewell' }));
        } else if (event.type === 'FAREWELL_COMPLETED') {
            state.flags.farewellCompleted = true;
            state.subphase = 'farewell_complete';
            var pendingFarewellDeboarding = state.effects.find(function (effect) {
                return effect.type === 'scene.deboarding' && effect.status === 'requested';
            }) || null;
            if (pendingFarewellDeboarding) {
                appendEffect(state, createEffect(state, event, 'scene.deboarding_continue', {
                    operation: 'farewell',
                    deboardingEffectId: pendingFarewellDeboarding.effectId
                }));
            } else if (state.flags.deboardingCompleted || state.cargo.summary.destinationPassengerRemaining === 0) {
                requestMissionCloseAfterFarewell(state, event, 'farewell_complete');
            }
        } else if (event.type === 'CARGO_STATE_CHANGED') {
            applyCargoFromEvent(state, event);
            var cargoCompliance = normalizeCompliance(state.workflows.complianceInspection);
            if (cargoCompliance.selected === true && cargoCompliance.phase !== 'released'
                && cargoCompliance.phase !== 'result_playing' && cargoCompliance.phase !== 'departing') {
                cargoCompliance.revision += 1;
                if (cargoCompliance.phase === 'evidence_open'
                    && complianceCore && typeof complianceCore.remediationState === 'function') {
                    cargoCompliance.remediation = complianceCore.remediationState(cargoCompliance, state.manifest, {
                        flightId: currentFlightEvents(state).flightId
                    });
                }
                state.workflows.complianceInspection = normalizeCompliance(cargoCompliance);
            }
            var cargoPayloadTransitions = Array.isArray(object(event.payload).payloadTransitions)
                ? event.payload.payloadTransitions : [object(event.payload).payloadTransition];
            var cargoPayloadEffects = [];
            var cargoVoiceEffects = [];
            cargoPayloadTransitions.forEach(function (cargoPayloadTransition) {
                if (text(object(cargoPayloadTransition).action, 40)) {
                    var cargoEvent = cargoPayloadTransitions.length > 1
                        ? { ...event, effectDiscriminator: cargoPayloadTransition.itemId } : event;
                    appendCargoVisualTransitionEffect(state, cargoEvent, cargoPayloadTransition);
                    appendPayloadManifestSyncEffect(state, event, cargoPayloadTransition, cargoPayloadEffects);
                    var audioItem = state.manifest.items.find(function (item) { return item.id === cargoPayloadTransition.itemId; });
                    if (audioItem) cargoVoiceEffects.push(createEffect(state, cargoEvent, 'voice.cargo', {
                        action: cargoPayloadTransition.action, item: canonicalValue(audioItem)
                    }));
                    if (audioItem && audioItem.required && cargoPayloadTransition.action === 'drop') cargoVoiceEffects.push(createEffect(state, cargoEvent, 'voice.flight', { kind: 'cargo_event', item: canonicalValue(audioItem), delayMs: 0 }));
                }
            });
            if (cargoPayloadEffects.length === 1) appendEffect(state, cargoPayloadEffects[0]);
            else if (cargoPayloadEffects.length > 1) appendEffect(state, createEffect(state, event, 'payload.sync_manifest_state', {
                operation: 'payload_sync_manifest_state', manifestStateHash: hashValue(state.manifest),
                transitions: cargoPayloadEffects.map(function (effect) { return effect.payload.transition; })
            }));
            cargoVoiceEffects.forEach(function (effect) { appendEffect(state, effect); });
            if ((state.phase === 'prepare' || state.phase === 'boarding' || state.phase === 'boarded') && state.cargo.signatureScope !== 'departure') {
                state.flags.loadConfirmed = false;
                state.flags.payloadSyncRequested = false;
                if (state.phase === 'boarded') state.phase = 'boarding';
            }
            if ((state.phase === 'end_unloading' || state.phase === 'end_ready') && state.cargo.signatureScope !== 'arrival') {
                state.flags.unloadConfirmed = false;
            }
        } else if (event.type === 'COMPLIANCE_DEBUG_FORCED') {
            if (state.workflows.complianceInspection.selected !== true) {
                state.workflows.complianceInspection = normalizeCompliance(complianceCore.decide(
                    state.workflows.complianceInspection, { force: true, roll: 0, now: event.occurredAt,
                        missionKey: state.missionId, flightId: currentFlightEvents(state).flightId }));
                state.workflows.complianceInspection.revision += 1;
                // Selection during flight has no scene/snapshot side effects.
                // A late request at the final stop enters the same arrival chain.
                if (state.flags.groundStill && ['end_unloading', 'end_ready'].includes(state.phase)) {
                    startComplianceArrival(state, event);
                }
            }
        } else if (event.type === 'COMPLIANCE_EVENT') {
            var compliancePayload = object(event.payload);
            var complianceStatePayload = object(compliancePayload.state);
            var compliance = Object.keys(complianceStatePayload).length ? complianceStatePayload : compliancePayload;
            var previousCompliance = state.workflows.complianceInspection;
            var remediationPayload = object(compliance.remediation);
            var nextCompliance = {
                ...previousCompliance,
                ...compliance,
                revision: Object.prototype.hasOwnProperty.call(compliance, 'revision')
                    ? Math.max(0, integer(compliance.revision, 0))
                    : previousCompliance.revision + 1,
                remediation: Object.keys(remediationPayload).length
                    ? remediationPayload
                    : {
                        required: compliance.remediationRequired === true
                            || previousCompliance.remediationRequired === true,
                        missingFields: Array.isArray(compliance.missingFields)
                            ? compliance.missingFields
                            : previousCompliance.missingFields
                    },
                releasedAt: compliance.released === true
                    ? (Number(compliance.releasedAt || 0) || event.occurredAt || 1)
                    : Number(compliance.releasedAt || previousCompliance.releasedAt || 0)
            };
            if (compliance.released === true && !compliance.phase) nextCompliance.phase = 'released';
            state.workflows.complianceInspection = normalizeCompliance(nextCompliance);
            if (text(compliancePayload.action, 80).toLowerCase() === 'evidence_complete'
                && state.workflows.complianceInspection.phase === 'result_playing') {
                var sanction = object(compliancePayload.sanction);
                if (sanction.type === 'authority_sanction' && text(sanction.flightId, 220)) {
                    appendEffect(state, createEffect(state, event, 'crewboard.authority_sanction', {
                        operation: 'authority_sanction',
                        record: sanction
                    }));
                }
                appendEffect(state, createEffect(state, event, 'voice.compliance_result', {
                    operation: 'compliance_result',
                    text: state.workflows.complianceInspection.resultText,
                    speaker: complianceCore && complianceCore.INSPECTOR_SPEAKER,
                    label: Number(object(state.workflows.complianceInspection.result).entryCount || 0) > 0
                        ? 'Kontrolle: Beanstandung'
                        : (Number(object(state.workflows.complianceInspection.result).warningCount || 0) > 0
                            ? 'Kontrolle: Verwarnung'
                            : 'Kontrolle abgeschlossen')
                }));
            }
            if (state.phase === 'end_ready'
                && state.flags.farewellCompleted
                && state.flags.deboardingCompleted
                && state.workflows.complianceInspection.released
                && !state.workflows.complianceInspection.remediationRequired) {
                requestMissionCloseAfterFarewell(state, event, 'compliance_released');
            }
        } else if (event.type === 'COMPLIANCE_INSPECTORS_WAITING') {
            var waitingCompliance = normalizeCompliance(state.workflows.complianceInspection);
            waitingCompliance.inspectorsWaiting = true;
            waitingCompliance.sceneFallback = object(event.payload).sceneFallback === true || waitingCompliance.sceneFallback;
            waitingCompliance.phase = 'inspectors_waiting';
            waitingCompliance.phaseAt = event.occurredAt;
            waitingCompliance.revision += 1;
            state.workflows.complianceInspection = normalizeCompliance(waitingCompliance);
            beginComplianceRequest(state, event);
        } else if (event.type === 'COMPLIANCE_REQUEST_COMPLETED') {
            var evidenceCompliance = normalizeCompliance(state.workflows.complianceInspection);
            evidenceCompliance.requestSpokenAt = event.occurredAt;
            evidenceCompliance.phase = 'evidence_open';
            evidenceCompliance.phaseAt = event.occurredAt;
            evidenceCompliance.revision += 1;
            evidenceCompliance.remediation = complianceCore && typeof complianceCore.remediationState === 'function'
                ? complianceCore.remediationState(evidenceCompliance, state.manifest, {
                    flightId: currentFlightEvents(state).flightId
                })
                : { required: false, missingFields: [] };
            state.workflows.complianceInspection = normalizeCompliance(evidenceCompliance);
            state.phase = 'end_ready';
            state.subphase = 'inspection_evidence';
        } else if (event.type === 'COMPLIANCE_RESULT_COMPLETED') {
            var departingCompliance = normalizeCompliance(state.workflows.complianceInspection);
            departingCompliance.resultSpokenAt = event.occurredAt;
            departingCompliance.phase = 'departing';
            departingCompliance.phaseAt = event.occurredAt;
            departingCompliance.revision += 1;
            state.workflows.complianceInspection = normalizeCompliance(departingCompliance);
            state.phase = 'end_ready';
            state.subphase = 'inspection_departing';
            if (departingCompliance.sceneFallback) {
                appendEffect(state, createEffect(state, event, 'compliance.logical_release', {
                    operation: 'compliance_release',
                    delayMs: 900
                }));
            } else {
                appendEffect(state, createEffect(state, event, 'scene.compliance_departure', {
                    operation: 'authority_inspection_departure'
                }));
            }
        } else if (event.type === 'COMPLIANCE_RELEASED') {
            var releasedCompliance = normalizeCompliance(state.workflows.complianceInspection);
            releasedCompliance.phase = 'released';
            releasedCompliance.phaseAt = event.occurredAt;
            releasedCompliance.releasedAt = event.occurredAt || 1;
            releasedCompliance.inspectorsWaiting = false;
            releasedCompliance.revision += 1;
            state.workflows.complianceInspection = normalizeCompliance(releasedCompliance);
            if (state.phase === 'end_ready'
                && state.flags.farewellCompleted
                && (state.flags.deboardingCompleted || state.cargo.summary.destinationPassengerRemaining === 0)
                && !state.workflows.complianceInspection.remediationRequired) {
                requestMissionCloseAfterFarewell(state, event, 'compliance_released');
            }
        } else if (event.type === 'EFFECT_ACKNOWLEDGED') {
            var acknowledgedEffectId = text(object(event.payload).effectId, 220);
            var acknowledgedStatus = text(object(event.payload).status, 40).toLowerCase();
            var acknowledgedEffect = state.effects.find(function (effect) {
                return effect.effectId === acknowledgedEffectId && effect.status === 'requested';
            }) || null;
            state.effects = state.effects.map(function (effect) {
                if (effect.effectId !== acknowledgedEffectId || effect.status !== 'requested') return effect;
                return {
                    effectId: effect.effectId,
                    type: effect.type,
                    status: acknowledgedStatus,
                    sourceEventId: effect.sourceEventId,
                    payload: effect.payload
                };
            });
            if(acknowledgedEffect?.type==='scene.manual_pax' && acknowledgedEffect.payload.bushPickup && acknowledgedStatus==='completed') {
                const item=state.manifest.items.find(i=>i.id===acknowledgedEffect.payload.itemId);
                if(item && commitManifestItemTransition(state,event,item.id,'load',{now:event.occurredAt,groundHandlingAllowed:true,complianceAllowed:true,missionActive:true,reloadAllowed:true,atTarget:true,effectAcknowledged:'passenger.board_at_target',skipPassengerEffect:true,position:acknowledgedEffect.payload.position}))appendPayloadManifestSyncEffect(state,event,{action:'passenger_load',itemId:item.id});
            }
            if (acknowledgedEffect && acknowledgedEffect.type === 'scene.manual_pax' && acknowledgedStatus === 'failed') {
                var previousPassenger = object(acknowledgedEffect.payload.previousItem);
                var passengerIndex = state.manifest.items.findIndex(function (item) { return item.id === previousPassenger.id; });
                if (passengerIndex >= 0) {
                    // Match standalone rollback: restore the item, not the invalidated signature.
                    state.manifest.items[passengerIndex] = canonicalValue(previousPassenger);
                    state.cargo = executionCargo(state.manifest,state.bushTask);
                    appendPayloadManifestSyncEffect(state, event, { action: 'manual_passenger_rollback', itemId: previousPassenger.id });
                }
            }
            if (acknowledgedEffect && (acknowledgedEffect.type === 'payload.sync_before_start'
                || acknowledgedEffect.type === 'payload.sync_manifest_state')
                && payloadCore && typeof payloadCore.normalizeOutcome === 'function') {
                var payloadResult = object(event.payload).result;
                if (payloadResult || acknowledgedEffect.type === 'payload.sync_before_start') {
                    state.payload = payloadCore.normalizeOutcome(payloadResult || {
                        status: acknowledgedStatus === 'completed' ? 'ok' : 'error',
                        error: acknowledgedStatus === 'failed' ? 'payload_sync_failed' : null
                    }, { updatedAt: event.occurredAt });
                }
            }
            var spokenOutcome = object(object(event.payload).result);
            // Intercom-Gespraech (E6): Frage des Piloten und tatsaechliche Pax-Antwort, damit
            // der Pax an seine eigenen Antworten anknuepft. Nur Pax-Fragen, nur der Text.
            if (acknowledgedEffect && acknowledgedEffect.type === 'voice.flight' && object(acknowledgedEffect.payload).kind === 'pax_query'
                && acknowledgedStatus === 'completed' && spokenOutcome.text) {
                state.voice.paxConversation = normalizePaxConversation((state.voice.paxConversation || []).filter(function (row) {
                    return row.effectId !== acknowledgedEffectId;
                }).concat({ effectId: acknowledgedEffectId,
                    question: object(acknowledgedEffect.payload).question || object(acknowledgedEffect.payload).label,
                    answer: spokenOutcome.text, actions: spokenOutcome.paxActions, at: event.occurredAt }));
            }
            if(acknowledgedEffect?.type==='voice.flight' && acknowledgedEffect.payload?.kind==='bush_story' && spokenOutcome.text && spokenOutcome.playback==='completed'){
                var chapters=Array.isArray(state.voice.bushChapters)?state.voice.bushChapters:[];
                state.voice.bushChapters=chapters.concat({id:acknowledgedEffect.payload.narrativeEventId,kind:acknowledgedEffect.payload.narrativeKind,
                    place:object(acknowledgedEffect.payload.geo).name||'',text:text(spokenOutcome.text,1200),speakerName:object(spokenOutcome.speaker).name||''}).slice(-12);
            }

            if (state.bushTask?.kind === 'pickup_return' && acknowledgedStatus === 'completed'
                && ['voice.approach', 'voice.farewell'].includes(acknowledgedEffect?.type)
                && spokenOutcome.text && bushPickupVoiceCore?.captureMemory) {
                state.voice.bushMemory = bushPickupVoiceCore.captureMemory({ pickupKind: state.bushTask.profileId === 'bush_pickup_cargo' ? 'cargo' : 'passenger' },
                    state.voice.bushMemory, acknowledgedEffect.type === 'voice.approach' ? 'arrival' : 'farewell', spokenOutcome.text);
            }
            if (acknowledgedEffect && acknowledgedEffect.type === 'voice.bush' && acknowledgedStatus === 'completed'
                && spokenOutcome.text && bushPickupVoiceCore?.captureMemory) {
                var bushPickupKind = String(acknowledgedEffect.payload.stage || acknowledgedEffect.payload.kind || '').startsWith('cargo_') ? 'cargo' : 'passenger';
                state.voice.bushMemory = bushPickupVoiceCore.captureMemory({ pickupKind: bushPickupKind },
                    state.voice.bushMemory, acknowledgedEffect.payload.stage || acknowledgedEffect.payload.kind || '', spokenOutcome.text);
                state.voice.bush = normalizeVoiceOutcome({ ...spokenOutcome,
                    kind: acknowledgedEffect.payload.stage || acknowledgedEffect.payload.kind || 'bush', updatedAt: event.occurredAt });
                state.voice.bushHistory = [...(state.voice.bushHistory || []), {
                    effectId: acknowledgedEffectId, stage: text(acknowledgedEffect.payload.stage || acknowledgedEffect.payload.kind, 60),
                    text: text(spokenOutcome.text, 4000), at: event.occurredAt
                }].slice(-8);
            } else if (acknowledgedEffect && acknowledgedEffect.type === 'voice.bush') {
                state.voice.bush = normalizeVoiceOutcome({ ...spokenOutcome,
                    kind: acknowledgedEffect.payload.stage || acknowledgedEffect.payload.kind || 'bush',
                    status: spokenOutcome.status || (acknowledgedStatus === 'completed' ? 'ok' : 'failed'), updatedAt: event.occurredAt });
            }
            if (routeVoiceCore && acknowledgedEffect && acknowledgedEffect.type.indexOf('voice.') === 0
                && acknowledgedStatus === 'completed' && spokenOutcome.playback === 'completed'
                && (object(spokenOutcome.speaker).taskDomain === 'club_utility' || ['charter-idea.v1','sightseeing-idea.v1','apt-news-idea.v1'].includes(object(spokenOutcome.speaker).narrativeSchema))) {
                state.voice.clubHistory = routeVoiceCore.rememberSpeech(state.voice.clubHistory,
                    acknowledgedEffectId, spokenOutcome.text);
            }
            if (routeVoiceCore && acknowledgedEffect && acknowledgedEffect.type.indexOf('voice.') === 0
                && acknowledgedStatus === 'completed' && spokenOutcome.playback === 'completed'
                && object(spokenOutcome.speaker).taskDomain === 'private_return') {
                state.voice.privateReturnHistory = routeVoiceCore.rememberSpeech(state.voice.privateReturnHistory,
                    acknowledgedEffectId, String(spokenOutcome.text || '').slice(0,600)).slice(-4);
            }
            if (state.recipe === 'poi' && poiVoiceCore && acknowledgedEffect && acknowledgedEffect.type !== 'voice.poi'
                && acknowledgedEffect.type.indexOf('voice.') === 0 && spokenOutcome.text
                && ['sightseeing_tour', 'poi_learning_guide'].indexOf(object(spokenOutcome.speaker).taskDomain) >= 0) {
                state.voice.poiMemory = poiVoiceCore.captureMemory(state.voice.poiMemory || {},
                    acknowledgedEffect.type, spokenOutcome.text, object(spokenOutcome.speaker).taskDomain);
            }
            if (acknowledgedEffect && acknowledgedEffect.type === 'voice.boarding') {
                state.voice.boarding = normalizeVoiceOutcome({
                    ...object(object(event.payload).result),
                    kind: 'boarding',
                    status: object(object(event.payload).result).status
                        || (acknowledgedStatus === 'completed' ? 'ok' : 'failed'),
                    error: object(object(event.payload).result).error
                        || (acknowledgedStatus === 'failed' ? 'boarding_voice_failed' : null),
                    updatedAt: event.occurredAt
                });
            }
            if (acknowledgedEffect && acknowledgedEffect.type === 'voice.flight') {
                state.voice.flight = normalizeVoiceOutcome({ ...object(object(event.payload).result),
                    kind: acknowledgedEffect.payload.kind, updatedAt: event.occurredAt });
            }
            if (acknowledgedEffect && acknowledgedEffect.type === 'voice.poi' && poiVoiceCore) {
                state.voice.poi = normalizeVoiceOutcome({ ...object(object(event.payload).result),
                    kind: 'poi', label: acknowledgedEffect.payload.label, text: acknowledgedEffect.payload.resolvedText || object(object(event.payload).result).text,
                    updatedAt: acknowledgedEffect.payload.resolvedTextAt || event.occurredAt });
                if (state.voice.poi.text && !acknowledgedEffect.payload.resolvedText) state.voice.poiMemory = poiVoiceCore.captureMemory(
                    state.voice.poiMemory || {}, acknowledgedEffect.payload.label, state.voice.poi.text, acknowledgedEffect.payload.resolvedRecipe?.taskDomain);
            }
            if (acknowledgedEffect && acknowledgedEffect.type === 'voice.approach') {
                state.voice.approach = normalizeVoiceOutcome({
                    ...object(object(event.payload).result), kind: 'approach',
                    status: object(object(event.payload).result).status || (acknowledgedStatus === 'completed' ? 'ok' : 'failed'),
                    updatedAt: event.occurredAt
                });
            }
            if (acknowledgedEffect && acknowledgedEffect.type === 'voice.farewell') {
                state.voice.farewell = normalizeVoiceOutcome({
                    ...object(object(event.payload).result),
                    kind: 'farewell',
                    status: object(object(event.payload).result).status
                        || (acknowledgedStatus === 'completed' ? 'ok' : 'failed'),
                    error: object(object(event.payload).result).error
                        || (acknowledgedStatus === 'failed' ? 'farewell_voice_failed' : null),
                    updatedAt: event.occurredAt
                });
            }
            if (acknowledgedStatus === 'failed' && acknowledgedEffect) {
                if (acknowledgedEffect.type === 'payload.sync_before_start') {
                    state.flags.payloadSyncRequested = false;
                    state.flags.loadConfirmed = false;
                    state.phase = 'boarding';
                    state.subphase = 'payload_sync_failed';
                } else if (acknowledgedEffect.type === 'voice.boarding') {
                    // App parity: paxVoicePlayBoarding() is best effort. Its
                    // failure is caught and the boarding voice gate is still
                    // completed, so a muted/offline voice service cannot lock
                    // the mission start forever.
                    state.flags.boardingVoiceComplete = true;
                    state.flags.boardingConfirmed = true;
                    applyStartReadiness(state);
                } else if (acknowledgedEffect.type === 'voice.farewell') {
                    // App parity: a failed or disabled Farewell is best effort
                    // and must release the waiting deboarding gate.
                    state.flags.farewellCompleted = true;
                } else if (acknowledgedEffect.type === 'scene.boarding') {
                    state.phase = 'prepare';
                    state.subphase = 'boarding_failed';
                    state.flags.boardingSceneConfirmed = false;
                    state.flags.boardingVoiceComplete = false;
                    state.flags.boardingConfirmed = false;
                }
            }
        } else if (event.type === 'CLOSE_REQUESTED') {
            var loadedDestinationPax = state.cargo.summary.destinationPassengerRemaining > 0;
            state.flags.farewellStarted = false;
            state.flags.farewellCompleted = false;
            // A manual passenger handoff may already have completed. Farewell
            // alone must not be projected as another running deboarding scene.
            if (loadedDestinationPax) state.flags.deboardingCompleted = false;
            if (loadedDestinationPax) {
                state.subphase = 'deboarding_prepare';
                appendEffect(state, createEffect(state, event, 'scene.deboarding', {
                    operation: 'pax_deboarding',
                    coordinateFarewell: true,
                    position: object(event.payload).position
                }));
            } else {
                state.flags.farewellStarted = true;
                state.subphase = 'farewell_wait';
                appendEffect(state, createEffect(state, event, 'voice.farewell', { operation: 'farewell' }));
            }
        } else if (event.type === 'MISSION_CLOSED') {
            if (state.effects.some(effect => effect.type === 'smoke.spawn')) appendEffect(state, createEffect(state, event, 'smoke.clear', { operation: 'fire_watch_end' }));
            state.phase = 'closed';
            state.subphase = 'closed';
            state.flags.active = false;
            state.flags.closingPending = false;
            state.flags.closed = true;
        }
        state.revision += 1;
        state.processedEventIds.push(event.eventId);
        state.processedEventIds = state.processedEventIds.slice(-MAX_EVENTS);
        return normalizeState(state);
    }

    function blockingReasons(state) {
        var result = [];
        var phase = state.phase;
        if (phase === 'boarding' && !state.cargo.summary.departureReady) result.push('departure_manifest_incomplete');
        if (phase === 'boarding' && state.cargo.signatureScope !== 'departure') result.push('departure_signature_missing');
        if (phase === 'boarding' && !state.flags.boardingConfirmed) result.push('boarding_not_confirmed');
        if (phase === 'boarding' && !state.flags.loadConfirmed) result.push('load_not_confirmed');
        if (phase === 'on_task' && state.cargo.summary.pickupMissing > 0) result.push('pickup_manifest_incomplete');
        if ((phase === 'end_unloading' || phase === 'end_ready') && state.cargo.summary.destinationRemaining > 0) result.push('destination_unload_incomplete');
        if ((phase === 'end_unloading' || phase === 'end_ready')
            && state.cargo.summary.destinationTotal > 0
            && state.cargo.summary.destinationRemaining === 0
            && state.cargo.signatureScope !== 'arrival') result.push('arrival_signature_missing');
        if (phase === 'end_ready'
            && state.cargo.summary.destinationTotal > 0
            && !state.flags.unloadConfirmed) result.push('arrival_unload_not_confirmed');
        var compliance = state.workflows.complianceInspection;
        if (compliance.selected === true && !compliance.released) result.push('compliance_inspection_active');
        if (compliance.remediationRequired) result.push('compliance_remediation_required');
        // Standard POI may close as failed; success is an outcome, not a lock.
        if (!(state.recipe === 'poi' && state.poiLifecycle)) {
            if (state.progress.taskAborted) result.push('task_aborted');
            if (state.cargo.summary.failed) result.push('cargo_failure');
        }
        return Array.from(new Set(result)).sort();
    }

    function poiActionAllowed(state) {
        return state.recipe === 'poi' && !state.flags.closed && !state.flags.closingPending
            && !state.flags.farewellStarted && !state.flags.farewellCompleted && !state.flags.unloadConfirmed
            && !state.effects.some(function (effect) { return effect.type === 'voice.poi' && effect.status === 'requested' && effect.payload.action; });
    }

    // Die freie SAR-Suche nimmt Befehle an, bis ihr Kern sie beendet hat.
    function sarActionAllowed(state) {
        return state.recipe === 'poi' && !!state.poiTask?.sarV3 && state.flags.active && state.poiTask.suspendedAt === null
            && state.poiTask.sarV3.state?.phase !== 'return' && !state.flags.closed && !state.flags.closingPending
            && !state.flags.farewellStarted && !state.flags.farewellCompleted && !state.flags.unloadConfirmed;
    }

    // Training beenden geht im Flug immer: auch in der Pause, bei fehlenden Messwerten und waehrend einer Ansage.
    function trainingEndAllowed(state) {
        var progress = state.recipe === 'apt' ? state.trainingTask?.state?.progress : state.poiTask?.trainingState?.progress;
        return !!progress && progress.ended !== true && state.flags.active && state.progress.airborneSeen === true
            && !state.flags.closed && !state.flags.closingPending && !state.flags.farewellStarted
            && !state.flags.farewellCompleted && !state.flags.unloadConfirmed;
    }

    function allowedActions(rawState) {
        var state = normalizeState(rawState);
        var actions = [];
        if (trainingEndAllowed(state)) actions.push('training_end');
        if (state.recipe === 'apt' && state.trainingTask && state.flags.active && !state.flags.closingPending
            && !state.flags.farewellStarted && !state.flags.farewellCompleted
            && !state.effects.some(e=>e.type==='voice.poi' && e.status==='requested' && e.payload.action)) {
            var aptTraining=state.trainingTask.state.progress;
            if(!aptTraining.ended) actions.push('training_repeat_instruction');
            if(!state.trainingTask.suspended) {
                if(!aptTraining.ready && aptTraining.readyPrompted && aptTraining.startAvailable && (!aptTraining.requiredComplete || aptTraining.optionalRequested)) actions.push('training_ready');
                if(aptTraining.activeExercise?.status==='active' || aptTraining.repeating) actions.push('training_abort');
                if(aptTraining.repeatable?.length) actions.push('training_repeat_exercise');
                if(aptTraining.selectable?.length) actions.push('training_choose_exercise');
                if(aptTraining.requiredComplete && aptTraining.optionalAvailable && !aptTraining.optionalRequested && aptTraining.activeExercise?.status!=='active') actions.push('training_extra');
            }
        }
        if (sarActionAllowed(state)) actions.push('sar_action');
        if (poiActionAllowed(state)) {
            actions.push('poi_status', 'poi_orientation');
            if (state.flags.active) actions.push('poi_tell_more');
            if (state.flags.active && state.poiTask?.trainingState && !state.poiTask.trainingState.progress?.ended) actions.push('training_repeat_instruction');
            if (state.flags.active && state.poiTask?.trainingState && state.poiTask.suspendedAt === null) {
                var training = state.poiTask.trainingState.progress || {};
                if (!training.ready && training.readyPrompted && training.startAvailable && (!training.requiredComplete || training.optionalRequested)) actions.push('training_ready');
                if (training.activeExercise?.status === 'active' || training.repeating) actions.push('training_abort');
                if (training.repeatable?.length) actions.push('training_repeat_exercise');
                if (training.selectable?.length) actions.push('training_choose_exercise');
                if (training.requiredComplete && training.optionalAvailable && !training.optionalRequested && training.activeExercise?.status !== 'active') actions.push('training_extra');
            }
            if (state.flags.active && state.poiTask?.sarReport && !state.poiTask.sarV3 && !state.poiTask.detector.satisfied && !state.poiTask.detector.aborted) actions.push('poi_report_found');
            if (state.flags.active && state.poiTask?.fireState) actions.push('fire_position', 'fire_no_smoke', 'fire_smoke_visible');
        }
        if (state.flags.active && !state.flags.closingPending && !state.flags.farewellStarted
            && !state.flags.farewellCompleted && !state.flags.unloadConfirmed && state.phase !== 'closing'
            && !state.effects.some(function(effect) { return effect.type === 'voice.flight' && effect.status === 'requested' && effect.payload.kind === 'pax_query'; }))
            actions.push('pax_wellbeing', 'pax_cargo', 'pax_weather');
        var phase = state.phase;
        if (phase === 'planned') actions.push('prepare_mission');
        if (phase === 'prepare' && state.effects.some(function (effect) {
            return effect.type === 'scene.prepare' && effect.status === 'completed';
        })) actions.push('start_boarding');
        if (phase === 'boarding') {
            if (!state.flags.payloadSyncRequested) {
                actions.push('set_manifest_item');
                if (state.cargo.summary.departureReady && state.cargo.signatureScope !== 'departure') actions.push('sign_manifest');
                if (state.cargo.signatureScope === 'departure') actions.push('clear_manifest_signature');
                if (state.cargo.summary.departureReady && state.cargo.signatureScope === 'departure' && !state.flags.loadConfirmed) actions.push('confirm_load');
            }
        }
        if (phase === 'boarded') {
            actions.push('start_mission');
            if (state.flags.groundStill && !state.flags.payloadSyncRequested) {
                actions.push('set_manifest_item');
                if (state.cargo.signatureScope === 'departure') actions.push('clear_manifest_signature');
            }
        }
        if (state.flags.active) {
            if (state.flags.onGround === false
                && (phase === 'active' || phase === 'enroute' || phase === 'return_leg' || (state.recipe === 'poi' && phase === 'on_task'))) {
                actions.push('set_manifest_item');
            }
            if (state.flags.groundStill && state.phase === 'on_task' && state.cargo.summary.pickupTotal > 0) {
                actions.push('set_manifest_item');
                if (state.cargo.summary.pickupMissing === 0) actions.push('sign_manifest');
                if (state.cargo.summary.pickupMissing === 0 && state.cargo.signatureScope === 'pickup') actions.push('confirm_pickup');
            }
            if (state.flags.groundStill && (state.recipe === 'poi' && state.poiLifecycle ? state.poiLifecycle.canEndHere : state.progress.airborneSeen) && state.cargo.summary.destinationTotal > 0) {
                actions.push('set_manifest_item');
                var deboardingPending = state.effects.some(function (effect) {
                    return effect.type === 'scene.deboarding' && effect.status === 'requested';
                });
                var arrivalTransitionPending = state.flags.payloadSyncRequested === true || state.effects.some(function (effect) {
                    return effect.status === 'requested' && (effect.type === 'scene.deboarding'
                        || effect.type === 'scene.deboarding_continue'
                        || effect.type === 'voice.farewell');
                });
                var loadedDestinationPax = state.cargo.items.some(function (item) {
                    return item.itemType === 'passenger' && item.status === 'loaded' && item.delivery === 'destination';
                });
                if ((phase === 'end_unloading' || phase === 'end_ready') && loadedDestinationPax && !deboardingPending) {
                    actions.push('request_pax_interaction');
                }
                if (!arrivalTransitionPending && state.cargo.summary.destinationRemaining === 0 && state.cargo.signatureScope !== 'arrival') actions.push('sign_manifest');
                if (!arrivalTransitionPending && state.cargo.signatureScope === 'arrival') actions.push('clear_manifest_signature');
                if (!arrivalTransitionPending && state.cargo.summary.destinationRemaining === 0 && state.cargo.signatureScope === 'arrival' && !state.flags.unloadConfirmed) actions.push('confirm_unload');
            }
        }
        var closeDeboardingPending = state.effects.some(function (effect) {
            return (effect.type === 'scene.deboarding'
                || effect.type === 'voice.farewell'
                || effect.type === 'scene.deboarding_continue')
                && effect.status === 'requested';
        });
        var compliance = state.workflows.complianceInspection;
        var boardBook = state.manifest.items.find(function (item) {
            return /bordbuch/i.test(String(item && item.id || '') + ' ' + String(item && item.label || '') + ' ' + String(item && item.storyName || ''));
        }) || null;
        if (!state.flags.closed && boardBook && (boardBook.status === 'loaded' || boardBook.status === 'unloaded')) {
            var currentFlightId = currentFlightEvents(state).flightId;
            var boardBookInitial = manifestCore && typeof manifestCore.boardBookActionState === 'function'
                ? manifestCore.boardBookActionState(boardBook, state.manifest, { currentFlightId: currentFlightId, missionAvailable: true })
                : null;
            var boardBookField = boardBookInitial && boardBookInitial.field;
            var boardBookComplianceAllowed = compliance.selected !== true || compliance.released === true
                || !['request_playing', 'evidence_open', 'result_playing', 'departing'].includes(compliance.phase)
                || (compliance.phase === 'evidence_open'
                    && compliance.remediationRequired
                    && compliance.missingFields.includes(boardBookField));
            if (!boardBookInitial || (boardBookInitial.allowed && boardBookComplianceAllowed)) actions.push('set_boardbook_time');
        }
        if (!state.flags.closed && (compliance.selected !== true || compliance.released === true)
            && state.manifest.items.some(function (item) {
                return item && (item.id === 'first-aid' || item.id === 'fire-extinguisher')
                    && item.equipmentType === 'expiry' && item.status === 'unloaded';
            })) actions.push('replace_equipment');
        if (!state.flags.closed && state.flags.groundStill && compliance.selected === true
            && ['inspectors_waiting', 'evidence_open'].includes(compliance.phase)
            && ['end_unloading', 'end_ready'].includes(phase)) actions.push('set_manifest_item');
        if (!state.flags.closed && state.flags.groundStill && compliance.selected === true && compliance.phase === 'evidence_open') {
            actions.push('submit_compliance_evidence');
        }
        if (state.flags.started && state.flags.active && !state.flags.closed && compliance.phase !== 'released'
            && ['active', 'enroute', 'on_task', 'return_leg', 'end_unloading', 'end_ready'].includes(phase)) {
            actions.push('debug_force_compliance');
        }
        var closeReasons = blockingReasons(state);
        var complianceCloseStart = compliance.selected === true
            && !compliance.released
            && ['selected', 'approach_started', 'inspectors_waiting'].includes(compliance.phase)
            && closeReasons.every(function (reason) { return reason === 'compliance_inspection_active'; });
        if (phase === 'end_ready' && (closeReasons.length === 0 || complianceCloseStart) && !closeDeboardingPending) {
            actions.push('request_close');
        }
        // The visible reset control is deliberately mapped to abort_mission by
        // the shared UI core. Do not publish a second reset intent until its
        // own transactional semantics exist in the tracker runtime.
        var passengerAnimationPending = state.effects.some(function (effect) {
            return effect.status === 'requested' && (effect.type === 'scene.manual_pax'
                || (effect.type === 'scene.boarding' && !state.flags.boardingSceneConfirmed)
                || (effect.type === 'scene.deboarding' && !state.flags.deboardingCompleted));
        });
        if (!state.flags.closed && !state.flags.closingPending && !state.flags.unloadConfirmed && !state.flags.farewellStarted
            && state.flags.groundStill && !passengerAnimationPending && !state.flags.payloadSyncRequested
            && ((phase === 'boarding' && state.flags.boardingSceneConfirmed) || phase === 'boarded' || state.flags.active)) {
            actions.push('request_pax_interaction');
        }
        if (state.effects.some(function (effect) { return effect.type === 'scene.manual_pax' && effect.status === 'requested'; })) actions = actions.filter(function (action) {
            return !['request_pax_interaction', 'sign_manifest', 'clear_manifest_signature', 'confirm_load', 'confirm_unload', 'start_mission', 'request_close'].includes(action);
        });
        if (!state.flags.closed) actions.push('abort_mission');
        return Array.from(new Set(actions)).sort();
    }

    function nextStep(state) {
        if (state.phase === 'planned') return 'prepare';
        if (state.phase === 'prepare') return 'start_boarding';
        if (state.phase === 'boarding') {
            if (state.flags.payloadSyncRequested) return 'await_payload_sync';
            if (!state.cargo.summary.departureReady) return 'complete_departure_manifest';
            if (state.cargo.signatureScope !== 'departure') return 'sign_departure_manifest';
            if (!state.flags.loadConfirmed) return 'confirm_load';
            if (!state.flags.boardingConfirmed) return 'await_boarding';
            return 'start_mission';
        }
        if (state.phase === 'boarded') return 'start_mission';
        if (state.phase === 'active' || state.phase === 'enroute') return 'fly_to_target';
        if (state.phase === 'on_task') return state.cargo.summary.pickupMissing > 0 ? 'complete_pickup' : 'complete_task';
        if (state.phase === 'return_leg') return 'return_and_land';
        if (state.phase === 'end_unloading' || state.phase === 'end_ready') {
            if (state.flags.farewellStarted && !state.flags.farewellCompleted) return 'await_farewell';
            if (state.flags.farewellCompleted && !state.flags.deboardingCompleted) return 'await_deboarding';
            if (state.cargo.summary.destinationRemaining > 0) return 'complete_unload';
            if (state.cargo.summary.destinationTotal > 0 && state.cargo.signatureScope !== 'arrival') return 'sign_arrival_manifest';
            if (state.cargo.summary.destinationTotal > 0 && !state.flags.unloadConfirmed) return 'confirm_unload';
            return 'close_mission';
        }
        if (state.phase === 'closing') return 'await_close';
        return 'complete';
    }

    function deriveView(rawState) {
        var state = normalizeState(rawState);
        return {
            phase: state.phase,
            subphase: state.subphase,
            nextStep: nextStep(state),
            allowedActions: allowedActions(state),
            blockingReasons: blockingReasons(state),
            cargo: clone(state.cargo.summary, {}),
            flightEvents: currentFlightEvents(state),
            payload: payloadCore && typeof payloadCore.projectOutcome === 'function'
                ? payloadCore.projectOutcome(state.payload)
                : clone(state.payload, {}),
            voice: clone(state.voice, {}),
            workflows: clone(state.workflows, {})
        };
    }

    function stateForHash(rawState) {
        var state = normalizeState(rawState);
        return {
            schema: state.schema,
            version: state.version,
            missionId: state.missionId,
            recipe: state.recipe,
            ...(state.poiTask ? { poiTask: canonicalValue(state.poiTask) } : {}),
            ...(state.sarScene ? { sarScene: canonicalValue(state.sarScene) } : {}),
            ...(state.trainingTask ? { trainingTask: canonicalValue(state.trainingTask) } : {}),
            ...(state.poiLifecycle ? { poiLifecycle: canonicalValue(state.poiLifecycle) } : {}),
            phase: state.phase,
            subphase: state.subphase,
            revision: state.revision,
            flags: state.flags,
            progress: state.progress,
            manifest: state.manifest,
            flightEvents: currentFlightEvents(state),
            cargo: state.cargo,
            payload: state.payload,
            voice: state.voice,
            workflows: state.workflows,
            effects: state.effects,
            processedEventIds: state.processedEventIds
        };
    }

    function stateHash(rawState) {
        return hashValue(stateForHash(rawState));
    }

    function semanticState(rawState) {
        var state = normalizeState(rawState);
        return {
            missionId: state.missionId,
            recipe: state.recipe,
            ...(state.poiTask ? { poiTask: canonicalValue(state.poiTask) } : {}),
            ...(state.trainingTask ? { trainingTask: canonicalValue(state.trainingTask) } : {}),
            ...(state.poiLifecycle ? { poiLifecycle: canonicalValue(state.poiLifecycle) } : {}),
            phase: state.phase,
            subphase: state.subphase,
            flags: {
                accepted: state.flags.accepted,
                prepared: state.flags.prepared,
                boardingSceneConfirmed: state.flags.boardingSceneConfirmed,
                boardingVoiceComplete: state.flags.boardingVoiceComplete,
                boardingConfirmed: state.flags.boardingConfirmed,
                payloadSyncRequested: state.flags.payloadSyncRequested,
                loadConfirmed: state.flags.loadConfirmed,
                unloadConfirmed: state.flags.unloadConfirmed,
                started: state.flags.started,
                active: state.flags.active,
                closingPending: state.flags.closingPending,
                closed: state.flags.closed,
                onGround: state.flags.onGround,
                groundStill: state.flags.groundStill,
                farewellStarted: state.flags.farewellStarted,
                farewellCompleted: state.flags.farewellCompleted,
                deboardingCompleted: state.flags.deboardingCompleted
            },
            progress: state.progress,
            manifest: state.manifest,
            cargo: state.cargo,
            payload: state.payload,
            voice: state.voice,
            workflows: state.workflows
        };
    }

    function semanticHash(rawState) {
        return hashValue(semanticState(rawState));
    }

    function semanticDriftFields(leftState, rightState) {
        var left = semanticState(leftState);
        var right = semanticState(rightState);
        return Object.keys(left).filter(function (field) {
            return canonicalStringify(left[field]) !== canonicalStringify(right[field]);
        });
    }

    function createExecutionBundle(resumeBundle, options) {
        var config = object(options);
        var initialState = projectLegacyBundle(resumeBundle);
        if (!initialState) return null;
        var events = (Array.isArray(config.events) ? config.events : [])
            .slice(0, MAX_EVENTS)
            .map(function (event, index) { return normalizeEvent(event, index + 1); })
            .filter(Boolean);
        return {
            schema: BUNDLE_SCHEMA,
            version: CORE_VERSION,
            missionId: initialState.missionId,
            recipe: initialState.recipe,
            initialState: initialState,
            events: events
        };
    }

    function normalizeBundle(raw) {
        var source = object(raw);
        if (source.schema !== BUNDLE_SCHEMA || Number(source.version) !== CORE_VERSION) return null;
        var state = normalizeState(source.initialState);
        if (!state.missionId || text(source.missionId, 180) !== state.missionId) return null;
        return {
            schema: BUNDLE_SCHEMA,
            version: CORE_VERSION,
            missionId: state.missionId,
            recipe: state.recipe,
            initialState: state,
            events: (Array.isArray(source.events) ? source.events : [])
                .slice(0, MAX_EVENTS)
                .map(function (event, index) { return normalizeEvent(event, index + 1); })
                .filter(Boolean)
        };
    }

    function validateBundle(raw) {
        var bundle = normalizeBundle(raw);
        return bundle
            ? { ok: true, bundle: bundle }
            : { ok: false, error: 'mission_execution_bundle_invalid' };
    }

    function replay(rawBundle, extraEvents) {
        var bundle = normalizeBundle(rawBundle);
        if (!bundle) return { ok: false, error: 'mission_execution_bundle_invalid' };
        var state = normalizeState(bundle.initialState);
        var events = bundle.events.concat(Array.isArray(extraEvents) ? extraEvents : []);
        var accepted = [];
        var rejected = [];
        events.slice(0, MAX_EVENTS).forEach(function (rawEvent, index) {
            var event = normalizeEvent(rawEvent, index + 1);
            if (!event) {
                rejected.push({ type: text(object(rawEvent).type, 100).toUpperCase() || 'INVALID', reason: 'invalid_event' });
                return;
            }
            var beforeHash = stateHash(state);
            var next = reduce(state, event);
            if (stateHash(next) === beforeHash) {
                rejected.push({ type: event.type, eventId: event.eventId, reason: state.processedEventIds.includes(event.eventId) ? 'duplicate_event' : 'transition_blocked' });
            } else {
                accepted.push({ type: event.type, eventId: event.eventId, sequence: event.sequence });
                state = next;
            }
        });
        return {
            ok: true,
            state: state,
            view: deriveView(state),
            effects: clone(state.effects, []),
            stateHash: stateHash(state),
            acceptedEvents: accepted,
            rejectedEvents: rejected
        };
    }

    function createShadowEnvelope(resumeBundle, options) {
        var config = object(options);
        var bundle = createExecutionBundle(resumeBundle, { events: config.events });
        if (!bundle) return null;
        var result = replay(bundle);
        if (!result.ok) return null;
        return createReplayShadowEnvelope(bundle, {
            sourceRevision: config.sourceRevision,
            legacyBundle: resumeBundle
        });
    }

    function createReplayShadowEnvelope(rawBundle, options) {
        var config = object(options);
        var bundle = normalizeBundle(rawBundle);
        if (!bundle) return null;
        var result = replay(bundle);
        if (!result.ok) return null;
        return createStateShadowEnvelope(result.state, Object.assign({}, config, {
            eventTrace: result.acceptedEvents.slice(-32).map(function (event) {
                return { type: event.type, traceId: hashValue(event.eventId), sequence: event.sequence };
            })
        }));
    }

    // Trusted reducer output only. External bundles still use the full replay
    // above; live tracker events already reduced their authoritative state.
    function createStateShadowEnvelope(rawState, options) {
        var config = object(options);
        var state = normalizeState(rawState);
        var result = { state: state, view: deriveView(state), effects: clone(state.effects, []), stateHash: stateHash(state) };
        var legacyComparison = text(config.legacyComparison, 60).toLowerCase()
            || (config.legacyBundle ? 'compared' : 'unavailable');
        var legacyState = legacyComparison === 'compared' && config.legacyBundle
            ? projectLegacyBundle(config.legacyBundle)
            : null;
        var legacyDrift = legacyState ? semanticDriftFields(result.state, legacyState) : [];
        return {
            schema: SHADOW_SCHEMA,
            version: CORE_VERSION,
            coreVersion: CORE_VERSION,
            missionId: result.state.missionId,
            recipe: result.state.recipe,
            sourceRevision: Math.max(0, integer(config.sourceRevision, 0)),
            stateRevision: result.state.revision,
            phase: result.state.phase,
            subphase: result.state.subphase,
            allowedActions: result.view.allowedActions,
            blockingReasons: result.view.blockingReasons,
            cargo: result.state.cargo,
            voice: result.state.voice,
            workflows: result.state.workflows,
            effects: result.effects,
            stateHash: result.stateHash,
            replaySemanticHash: semanticHash(result.state),
            legacyStateHash: legacyState ? semanticHash(legacyState) : null,
            legacyDriftFields: legacyDrift,
            legacyComparison: legacyComparison,
            eventTrace: clone(Array.isArray(config.eventTrace) ? config.eventTrace.slice(-32) : [], [])
        };
    }

    function serializeState(rawState) {
        return canonicalStringify(normalizeState(rawState));
    }

    function deserializeState(raw) {
        try {
            var parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (!parsed || parsed.schema !== STATE_SCHEMA || Number(parsed.version) !== CORE_VERSION) return null;
            return normalizeState(parsed);
        } catch (_) {
            return null;
        }
    }

    return Object.freeze({
        CORE_VERSION: CORE_VERSION,
        BUNDLE_SCHEMA: BUNDLE_SCHEMA,
        STATE_SCHEMA: STATE_SCHEMA,
        SHADOW_SCHEMA: SHADOW_SCHEMA,
        KNOWN_EVENT_TYPES: KNOWN_EVENT_TYPES,
        TRACKER_AUTHORITY_READY: TRACKER_AUTHORITY_READY,
        TRACKER_AUTHORITY_PENDING: TRACKER_AUTHORITY_PENDING,
        TRACKER_AUTHORITY_FIELD_VALIDATION_PENDING: TRACKER_AUTHORITY_FIELD_VALIDATION_PENDING,
        canonicalStringify: canonicalStringify,
        hashValue: hashValue,
        normalizeManifest: normalizeManifest,
        normalizeEvent: normalizeEvent,
        normalizeState: normalizeState,
        projectLegacyBundle: projectLegacyBundle,
        createExecutionBundle: createExecutionBundle,
        normalizeBundle: normalizeBundle,
        validateBundle: validateBundle,
        reduce: reduce,
        replay: replay,
        deriveView: deriveView,
        allowedActions: allowedActions,
        stateHash: stateHash,
        semanticState: semanticState,
        semanticHash: semanticHash,
        semanticDriftFields: semanticDriftFields,
        createShadowEnvelope: createShadowEnvelope,
        createReplayShadowEnvelope: createReplayShadowEnvelope,
        createStateShadowEnvelope: createStateShadowEnvelope,
        serializeState: serializeState,
        deserializeState: deserializeState
    });
}));
