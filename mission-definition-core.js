// Extrahierte Bush-/APT-Missionsdefinitionen aus app.js.

function _sanitizeBushMissionRef(raw = null) {
    if (!raw || typeof raw !== 'object') return null;
    const kindRaw = String(raw.kind || '').trim().toLowerCase();
    const kind = ['airport', 'poi', 'area', 'route_point'].includes(kindRaw) ? kindRaw : '';
    if (!kind) return null;
    const out = {
        kind
    };
    if (raw.icao) out.icao = String(raw.icao).trim().toUpperCase();
    if (raw.name) out.name = String(raw.name).trim().slice(0, 120);
    if (Number.isFinite(Number(raw.lat))) out.lat = Number(raw.lat);
    if (Number.isFinite(Number(raw.lon))) out.lon = Number(raw.lon);
    if (Number.isFinite(Number(raw.radiusNm))) out.radiusNm = Math.max(0, Number(raw.radiusNm));
    if (raw.surface) out.surface = String(raw.surface).trim().toLowerCase().slice(0, 40);
    if (Object.prototype.hasOwnProperty.call(raw, 'isRemoteStrip')) out.isRemoteStrip = !!raw.isRemoteStrip;
    if (raw.poiCategory) out.poiCategory = String(raw.poiCategory).trim().toLowerCase().slice(0, 40);
    if (Array.isArray(raw.visualRefs)) out.visualRefs = raw.visualRefs.map(v => String(v || '').trim().toLowerCase()).filter(Boolean).slice(0, 12);
    return out;
}

function _sanitizeBushMissionSuccess(raw = null) {
    const src = (raw && typeof raw === 'object') ? raw : {};
    return {
        minGroundTimeSec: Math.max(0, Number(src.minGroundTimeSec) || 0),
        minAreaTimeSec: Math.max(0, Number(src.minAreaTimeSec) || 0),
        minAreaTrackNm: Math.max(0, Number(src.minAreaTrackNm) || 0),
        cargoMustBeDelivered: !!src.cargoMustBeDelivered,
        passengerMustDeboard: !!src.passengerMustDeboard,
        waypointsRequired: Math.max(0, Math.round(Number(src.waypointsRequired) || 0))
    };
}

function _normalizeBushPickupStoryText(text = '') {
    return String(text || '')
        .replace(/\bfuer\b/g, 'für')
        .replace(/\bFuer\b/g, 'Für')
        .replace(/\bzurueck\b/g, 'zurück')
        .replace(/\bZurueck\b/g, 'Zurück')
        .replace(/\bRueck/g, 'Rück')
        .replace(/\brueck/g, 'rück')
        .replace(/\bnaechst/g, 'nächst')
        .replace(/\bNaechst/g, 'Nächst')
        .replace(/\bGelaende/g, 'Gelände')
        .replace(/\bgelaende/g, 'gelände')
        .replace(/\bGelaendewagen\b/g, 'Geländewagen')
        .replace(/\bPruef/g, 'Prüf')
        .replace(/\bpruef/g, 'prüf')
        .replace(/\bgeprueft\b/g, 'geprüft')
        .replace(/\bMaengel/g, 'Mängel')
        .replace(/\bmaengel/g, 'mängel')
        .replace(/\bUeber/g, 'Über')
        .replace(/\bueber/g, 'über')
        .replace(/\bAusruestung\b/g, 'Ausrüstung')
        .replace(/\bausruestung\b/g, 'ausrüstung')
        .replace(/\bdraussen\b/g, 'draußen')
        .replace(/\bDraussen\b/g, 'Draußen')
        .replace(/\bGeraet/g, 'Gerät')
        .replace(/\bgeraet/g, 'gerät')
        .replace(/geraet\b/g, 'gerät')
        .replace(/\bHandgeraet/g, 'Handgerät')
        .replace(/\bLuecken\b/g, 'Lücken')
        .replace(/\bluecken\b/g, 'lücken')
        .replace(/Lueck/g, 'Lück')
        .replace(/lueck/g, 'lück')
        .replace(/\bGaeste/g, 'Gäste')
        .replace(/\bgaeste/g, 'gäste');
}

function _sanitizeBushPickupStory(raw = null) {
    if (!raw || typeof raw !== 'object') return null;
    const out = {};
    const add = (key, maxLen = 260) => {
        const value = _normalizeBushPickupStoryText(raw[key]).trim().replace(/\s+/g, ' ');
        if (value) out[key] = value.slice(0, maxLen);
    };
    add('personName', 120);
    add('role', 120);
    add('exactWhere', 260);
    add('whyThere', 320);
    add('returnReason', 320);
    add('briefingText', 620);
    add('boardingCue', 320);
    add('departureCue', 360);
    return Object.keys(out).length ? out : null;
}

function _bushRecipeIdFromProfileId(profileId = '') {
    switch (String(profileId || '').trim().toLowerCase()) {
        case 'bush_supply_strip':
        case 'bush_charter_strip':
        case 'bush_scenic_hopper':
            return 'strip_target';
        case 'bush_pickup_strip':
        case 'bush_pickup_cargo':
            return 'pickup_return';
        case 'bush_recon_return':
            return 'poi_on_task_return';
        default:
            return '';
    }
}

function _bushRecipeIdFromSpec(spec = null) {
    if (!spec || typeof spec !== 'object') return '';
    const fromProfile = _bushRecipeIdFromProfileId(spec.profileId);
    if (fromProfile) return fromProfile;
    const targetMode = String(spec.targetMode || '').trim().toLowerCase();
    const completionMode = String(spec.completionMode || '').trim().toLowerCase();
    const pickupKind = String(spec.pickupKind || '').trim().toLowerCase();
    if (targetMode === 'area_then_return' && completionMode === 'return_home') return 'poi_on_task_return';
    if (targetMode === 'strip_then_return' && completionMode === 'return_home' && ['passenger', 'cargo'].includes(pickupKind)) return 'pickup_return';
    if (targetMode === 'strip' && ['unload_at_target', 'passenger_dropoff', 'land_at_target'].includes(completionMode)) return 'strip_target';
    return '';
}

function _warnBushRecipeGuardrail(profileId = '', messages = [], before = null, after = null) {
    const notes = Array.isArray(messages) ? messages.filter(Boolean) : [];
    if (!notes.length || typeof console === 'undefined' || typeof console.warn !== 'function') return;
    try {
        console.warn('[BushRecipeGuardrail]', {
            profileId: String(profileId || '').trim().toLowerCase() || 'unknown',
            messages: notes,
            before,
            after
        });
    } catch (_) {}
}

function _applyBushRecipeGuardrails(spec = null) {
    if (!spec || typeof spec !== 'object') return spec;
    const recipeId = _bushRecipeIdFromSpec(spec);
    if (!recipeId) return spec;
    const next = { ...spec };
    const before = {
        targetMode: next.targetMode,
        completionMode: next.completionMode,
        requiresReturnHome: !!next.requiresReturnHome,
        pickupKind: next.pickupKind,
        allowedEndLocations: Array.isArray(next.allowedEndLocations) ? [...next.allowedEndLocations] : []
    };
    const messages = [];
    if (recipeId === 'strip_target') {
        if (next.targetMode !== 'strip') {
            next.targetMode = 'strip';
            messages.push('targetMode -> strip');
        }
        if (!['unload_at_target', 'passenger_dropoff', 'land_at_target'].includes(String(next.completionMode || '').toLowerCase())) {
            next.completionMode = 'land_at_target';
            messages.push('completionMode -> land_at_target (Fallback fuer strip_target)');
        }
        if (next.requiresReturnHome) {
            next.requiresReturnHome = false;
            messages.push('requiresReturnHome -> false');
        }
        if (next.pickupKind) {
            next.pickupKind = '';
            messages.push('pickupKind entfernt');
        }
        const ends = Array.isArray(next.allowedEndLocations) ? next.allowedEndLocations : [];
        if (!(ends.length === 1 && ends[0] === 'target')) {
            next.allowedEndLocations = ['target'];
            messages.push('allowedEndLocations -> [target]');
        }
    } else if (recipeId === 'pickup_return') {
        if (next.targetMode !== 'strip_then_return') {
            next.targetMode = 'strip_then_return';
            messages.push('targetMode -> strip_then_return');
        }
        if (next.completionMode !== 'return_home') {
            next.completionMode = 'return_home';
            messages.push('completionMode -> return_home');
        }
        if (!next.requiresReturnHome) {
            next.requiresReturnHome = true;
            messages.push('requiresReturnHome -> true');
        }
        const expectedPickupKind = String(next.profileId || '').trim().toLowerCase() === 'bush_pickup_cargo' ? 'cargo' : 'passenger';
        if (next.pickupKind !== expectedPickupKind) {
            next.pickupKind = expectedPickupKind;
            messages.push(`pickupKind -> ${expectedPickupKind}`);
        }
        const ends = Array.isArray(next.allowedEndLocations) ? next.allowedEndLocations : [];
        if (!(ends.length === 1 && ends[0] === 'home')) {
            next.allowedEndLocations = ['home'];
            messages.push('allowedEndLocations -> [home]');
        }
    } else if (recipeId === 'poi_on_task_return') {
        if (next.targetMode !== 'area_then_return') {
            next.targetMode = 'area_then_return';
            messages.push('targetMode -> area_then_return');
        }
        if (next.completionMode !== 'return_home') {
            next.completionMode = 'return_home';
            messages.push('completionMode -> return_home');
        }
        if (!next.requiresReturnHome) {
            next.requiresReturnHome = true;
            messages.push('requiresReturnHome -> true');
        }
        if (next.pickupKind) {
            next.pickupKind = '';
            messages.push('pickupKind entfernt');
        }
        const ends = Array.isArray(next.allowedEndLocations) ? next.allowedEndLocations : [];
        if (!(ends.length === 1 && ends[0] === 'home')) {
            next.allowedEndLocations = ['home'];
            messages.push('allowedEndLocations -> [home]');
        }
        if (!next.areaRef && next.targetRef?.lat != null && next.targetRef?.lon != null) {
            messages.push('areaRef fehlt fuer poi_on_task_return und sollte beim Missionsbau gesetzt werden');
        }
    }
    _warnBushRecipeGuardrail(next.profileId, messages, before, {
        targetMode: next.targetMode,
        completionMode: next.completionMode,
        requiresReturnHome: !!next.requiresReturnHome,
        pickupKind: next.pickupKind,
        allowedEndLocations: Array.isArray(next.allowedEndLocations) ? [...next.allowedEndLocations] : []
    });
    return next;
}

// Recon planning uses the existing zone/time contract; no extra runtime phase.
function normalizeBushReconPlan(raw = null, aircraft = {}) {
    if (!raw || typeof raw !== 'object') return null;
    const radius = Number(raw.radiusNm), dwell = Number(raw.observationSeconds);
    if (!Number.isFinite(radius) || radius <= 0 || !Number.isFinite(dwell) || dwell < 3) return null;
    const speedKts = Math.max(60, Math.min(250, Number(aircraft.cruiseSpeedKts) || 110));
    const observationSeconds = Math.max(3, Math.min(300, Math.round(dwell)));
    const turnRadiusNm = (speedKts * 0.514444) ** 2 / (9.80665 * Math.tan(15 * Math.PI / 180)) / 1852;
    // A long observation must accommodate a gentle orbit plus entry/drift reserve.
    const minimumRadiusNm = observationSeconds > 20 ? turnRadiusNm * 1.5 + 0.15 : Math.max(0.1, speedKts * observationSeconds / 7200 * 1.25);
    const radiusNm = Math.ceil(Math.max(minimumRadiusNm, Math.min(8, radius)) * 100) / 100;
    return {schema:'bush-recon-plan.v1', radiusNm, observationSeconds,
        minAreaTrackNm:0, planningSpeedKts:speedKts, comfortBankDeg:15,
        minimumRadiusNm:Math.ceil(minimumRadiusNm*100)/100,
        requestedRadiusNm:radius, requestedObservationSeconds:dwell,
        rationale:String(raw.rationale || '').trim().slice(0,800)};
}

function applyBushReconPlan(spec, plan) {
    if (spec?.profileId !== 'bush_recon_return' || plan?.schema !== 'bush-recon-plan.v1') return spec;
    return sanitizeBushMissionSpec({...spec, reconPlan:plan,
        areaRef:{...spec.areaRef,radiusNm:plan.radiusNm},
        success:{...spec.success,minAreaTimeSec:plan.observationSeconds,minAreaTrackNm:0}});
}

function sanitizeBushMissionSpec(raw = null) {
    if (!raw || typeof raw !== 'object') return null;
    const targetModeRaw = String(raw.targetMode || '').trim().toLowerCase();
    const completionModeRaw = String(raw.completionMode || '').trim().toLowerCase();
    const pickupKind = ['passenger', 'cargo'].includes(String(raw.pickupKind || '').trim().toLowerCase())
        ? String(raw.pickupKind || '').trim().toLowerCase()
        : '';
    const targetMode = ['strip', 'area', 'route', 'strip_then_return', 'area_then_return'].includes(targetModeRaw) ? targetModeRaw : '';
    const completionMode = ['land_at_target', 'unload_at_target', 'passenger_dropoff', 'recon_in_area', 'visit_waypoints', 'return_home'].includes(completionModeRaw) ? completionModeRaw : '';
    if (!targetMode || !completionMode) return null;
    const pickupCargoLabel = String(
        raw.pickupCargoLabel
        || (pickupKind === 'passenger' ? 'Persönliche Ausrüstung und Unterlagen' : '')
    ).trim().replace(/\s+/g, ' ').slice(0, 180);
    return _applyBushRecipeGuardrails({
        profileId: String(raw.profileId || 'bush_generic').trim().toLowerCase().slice(0, 80),
        targetMode,
        completionMode,
        ...(raw.reconPlan?.schema === 'bush-recon-plan.v1' ? {reconPlan:raw.reconPlan} : {}),
        reconFocus: String(raw.reconFocus || '').trim().slice(0, 240),
        reconFocusLabel: String(raw.reconFocusLabel || '').trim().slice(0, 120),
        requiresReturnHome: !!raw.requiresReturnHome,
        pickupKind,
        pickupLabel: String(raw.pickupLabel || '').trim().slice(0, 120),
        pickupRole: String(raw.pickupRole || '').trim().slice(0, 120),
        pickupCargoLabel,
        pickupCargoWeightLbs: pickupCargoLabel
            ? Math.max(1, Math.min(250, Math.round(Number(raw.pickupCargoWeightLbs) || 18)))
            : 0,
        pickupGreetingText: String(raw.pickupGreetingText || '').trim().slice(0, 520),
        pickupStory: _sanitizeBushPickupStory(raw.pickupStory),
        pickupPassengerCount: Math.max(0, Math.min(6, Math.round(Number(raw.pickupPassengerCount) || 0))),
        homeRef: _sanitizeBushMissionRef(raw.homeRef),
        targetRef: _sanitizeBushMissionRef(raw.targetRef),
        areaRef: _sanitizeBushMissionRef(raw.areaRef),
        routeRefs: Array.isArray(raw.routeRefs) ? raw.routeRefs.map(_sanitizeBushMissionRef).filter(Boolean).slice(0, 12) : [],
        success: _sanitizeBushMissionSuccess(raw.success),
        allowedEndLocations: Array.isArray(raw.allowedEndLocations)
            ? raw.allowedEndLocations.map(v => String(v || '').trim().toLowerCase()).filter(v => v === 'target' || v === 'home').slice(0, 2)
            : [],
        narrativeMode: String(raw.narrativeMode || raw.profileId || 'bush_generic').trim().toLowerCase().slice(0, 80),
        riskFlags: Array.isArray(raw.riskFlags) ? raw.riskFlags.map(v => String(v || '').trim().toLowerCase()).filter(Boolean).slice(0, 16) : [],
        opsNotes: Array.isArray(raw.opsNotes) ? raw.opsNotes.map(v => String(v || '').trim()).filter(Boolean).slice(0, 12) : []
    });
}

function buildInitialBushMissionProgress(spec = null) {
    return {
        status: spec?.targetMode === 'strip_then_return' ? 'outbound_empty' : 'enroute',
        targetReached: false,
        areaEnteredAt: 0,
        areaQualified: false,
        groundStopQualified: false,
        cargoDelivered: false,
        passengerDropped: false,
        returnHomeQualified: false,
        pickupReady: false,
        pickupCompleted: false,
        pickupConfirmed: false,
        areaDwellSec: 0,
        areaTrackNm: 0,
        lastAreaSampleLat: NaN,
        lastAreaSampleLon: NaN,
        lastAreaSampleTs: 0,
        visitedRouteRefs: []
    };
}

const BUSH_DISPATCH_PROFILES = {
    bush_supply_strip: {
        id: 'bush_supply_strip',
        label: 'Backcountry Supply',
        icon: '📦',
        category: 'bush_supply',
        completionMode: 'unload_at_target',
        narrativeMode: 'backcountry_supply',
        cargoPool: [
            'Versorgungskisten und Werkzeug (86 lbs)',
            'Medkits und Funkbatterien (54 lbs)',
            'Camp-Proviant und Ersatzteile (92 lbs)',
            'Treibstoffkanister und Wartungskit (118 lbs)',
            'Solarlader, Wasserfilter und Ersatzfunk (64 lbs)',
            'Generatorriemen, Schraubensatz und Oelpack (72 lbs)',
            'Ranger-Kuehlbox, Batterien und Papierkarten (58 lbs)',
            'Trail-Crew-Proviant und Markierungsset (76 lbs)'
        ],
        opsNotes: [
            'Stabiler Short-Field-Anflug, kein Hektik-Pattern.',
            'Abladefreigabe erst nach vollem Stillstand am Zielstrip.'
        ]
    },
    bush_charter_strip: {
        id: 'bush_charter_strip',
        label: 'Bush Charter',
        icon: '🧭',
        category: 'bush_charter',
        completionMode: 'passenger_dropoff',
        narrativeMode: 'backcountry_charter',
        cargoPool: [
            'Duffelbags und Kameraausruestung (42 lbs)',
            'Campingausruestung und Tagesrucksaecke (58 lbs)',
            'Arbeitskoffer und Funkgeraet (26 lbs)',
            'Lodge-Duffel, Jacken und kleine Werkzeugrolle (38 lbs)',
            'Feldtasche, Tabletcase und Probenbox leer (30 lbs)',
            'Angelrohr, Trockenbeutel und leichter Kuehlbeutel (44 lbs)'
        ],
        opsNotes: [
            'Ruhiger Tal-/Gelandeanflug fuer einen kontrollierten Ausstieg am Strip.',
            'Passagier-Dropoff erst nach gesichertem Stillstand.'
        ]
    },
    bush_scenic_hopper: {
        id: 'bush_scenic_hopper',
        label: 'Bush Adventure Hopper',
        icon: '🏔️',
        category: 'bush_adventure',
        completionMode: 'land_at_target',
        narrativeMode: 'backcountry_adventure',
        cargoPool: [
            'Tagesrucksaecke und Fotoequipment (24 lbs)',
            'Outdoor-Kit und Kartenrolle (18 lbs)',
            'Angel- und Camptaschen (34 lbs)',
            'Trailrucksack, Fernglas und Regenjacken (28 lbs)',
            'Kamerarucksack, Stativtasche und Filtercase (31 lbs)',
            'Lodge-Daypack und leichte Provianttasche (22 lbs)',
            'Packraft-Zubehoer und Trockenbeutel (36 lbs)'
        ],
        opsNotes: [
            'Backcountry-Charakter: Strecke ruhig lesen, Terrain bewusst managen.',
            'Am Zielstrip nach der Landung kurz stabil stehen und den Adventure-Leg sauber auslaufen lassen.'
        ]
    },
    bush_recon_return: {
        id: 'bush_recon_return',
        label: 'Bush Recon and Return',
        icon: '🗺️',
        category: 'bush_recon',
        completionMode: 'return_home',
        narrativeMode: 'backcountry_recon_return',
        cargoPool: [
            'Strip-Checkliste, Kamera und Funkmappe (18 lbs)',
            'Inspektionskoffer, Markierspray und Tablet (24 lbs)',
            'Werkzeugrolle, Foto-Kit und Betriebsunterlagen (21 lbs)',
            'Windsack-Leine, Messband und Fototafel (16 lbs)',
            'Drainage-Mappe, GPS-Marker und Ersatzfunk (20 lbs)',
            'Betriebsflaechen-Checkset und Warnflaggen (23 lbs)'
        ],
        opsNotes: [
            'Ziel ist ein kurzer Recon-Run ueber Strip, Vorfeld oder Anflugraum, nicht nur die Landung am Platz.',
            'Nach dem Lagebild direkt zum Heimatplatz zurueckkehren und dort gesichert abstellen.'
        ]
    },
    bush_pickup_strip: {
        id: 'bush_pickup_strip',
        label: 'Bush Pickup and Return',
        icon: '🛻',
        category: 'bush_pickup',
        completionMode: 'return_home',
        narrativeMode: 'backcountry_pickup_return',
        cargoPool: [
            'Leichter Rueckflug-Survival-Kit und Funkmappe (12 lbs)',
            'Basis-Werkzeug und Lash-Straps fuer den Leerflug (18 lbs)',
            'Nur Bordunterlagen und Notfallausruestung fuer den Pickup-Leg (8 lbs)',
            'Ersatzheadset, Wasserflasche und Pickup-Manifest (10 lbs)',
            'Lash-Straps, Decke und kleine Erste-Hilfe-Tasche (14 lbs)'
        ],
        opsNotes: [
            'Outbound bewusst leer halten, Pickup erst am Zielstrip aufnehmen.',
            'Nach dem Pickup zum Heimatplatz zurueckfliegen und den Ausstieg dort abschliessen.'
        ]
    },
    bush_pickup_cargo: {
        id: 'bush_pickup_cargo',
        label: 'Bush-Cargo-Pickup und Rueckkehr',
        icon: '📦',
        category: 'bush_pickup_cargo',
        completionMode: 'return_home',
        narrativeMode: 'backcountry_pickup_return',
        cargoPool: [
            'Ersatzteilkiste und Werkzeugtasche fuer den Rueckflug (46 lbs)',
            'Funkakku-Case und Wartungsunterlagen fuer die Heimholung (34 lbs)',
            'Versiegelte Utility-Kiste mit Betriebsbedarf fuer den RTB-Leg (58 lbs)',
            'Generatorstarter, Riemensatz und Pruefmappe fuer die Basis (52 lbs)',
            'Kuehlbox mit Probenbeuteln und Ranger-Notizen (40 lbs)',
            'Leichte Materialkiste, Lash-Straps und Rueckgabeschein (36 lbs)',
            'Defektes Funkrelais im Alukoffer und Antennentasche (48 lbs)'
        ],
        opsNotes: [
            'Outbound bewusst leer halten, Pickup-Fracht erst am Zielstrip aufnehmen.',
            'Nach der Frachtaufnahme zum Heimatplatz zurueckfliegen und dort ausladen.'
        ]
    }
};

const BUSH_PERSONA_LIBRARY = {
    bush_charter_strip: [
        {
            name: 'Maya Brooks',
            role: 'Rangerin',
            gender: 'female',
            storySeed: '{name} muss von {homeName} zum abgelegenen Strip bei {targetName}, weil dort eine Ranger-Crew Material, Funkcheck und kurze Lagebesprechung fuer den naechsten Gelaendetag vorbereitet.',
            greetingText: 'Danke fuers Fliegen. Bei {targetName} wartet die Crew am Strip; wir laden ruhig aus und gehen danach direkt ins Gelaende.'
        },
        {
            name: 'Cole Mercer',
            role: 'Lodge Manager',
            gender: 'male',
            storySeed: '{name} bringt Lodge-Unterlagen und kleine Ausruestung nach {targetName}, wo vor dem Abend noch Vorrat, Gaesteliste und Bootssteg abgestimmt werden muessen.',
            greetingText: 'Danke fuers Mitnehmen. Bei {targetName} wartet die Lodge-Crew; eine ruhige Landung macht den ganzen Uebergang einfacher.'
        },
        {
            name: 'Nora Vale',
            role: 'Feldbiologin',
            gender: 'female',
            storySeed: '{name} reist zum Strip bei {targetName}, um von dort aus eine kurze Feldrunde zu starten; Probenbox und Tablet muessen nach der Landung direkt ins Camp.',
            greetingText: 'Hi, meine Feldtasche ist hinten. Bei {targetName} geht es direkt weiter ins Camp, also bitte ruhig und sauber rein.'
        },
        {
            name: 'Eli Turner',
            role: 'Generator-Techniker',
            gender: 'male',
            storySeed: '{name} wird bei {targetName} an der Aussenstelle erwartet, weil Generator, Batteriebox oder Relais noch vor der Nacht geprueft werden sollen.',
            greetingText: 'Moin, am Strip bei {targetName} wartet jemand mit dem kleinen Generatorproblem. Ruhig hin, Werkzeug raus, dann kann ich direkt anfangen.'
        },
        {
            name: 'Sophie Grant',
            role: 'Backcountry-Paramedic',
            gender: 'female',
            storySeed: '{name} bringt ein kleines Bereitschafts- und Funkpaket zur Station bei {targetName}, damit die Crew fuer die naechsten Tage wieder komplett ist.',
            greetingText: 'Hallo, das Med- und Funkpaket bleibt griffbereit. Bei {targetName} nimmt die Station uns direkt am Strip auf.'
        },
        {
            name: 'Owen Brooks',
            role: 'Trail-Crew-Leiter',
            gender: 'male',
            storySeed: '{name} fliegt mit Markierungsset und Crew-Mappe nach {targetName}, wo eine Trail-Mannschaft ihren naechsten Abschnitt vom Strip aus startet.',
            greetingText: 'Hi, die Crew wartet bei {targetName} mit der Trailkarte. Wir brauchen keine Eile, nur eine saubere Landung und einen kurzen Ausstieg.'
        }
    ],
    bush_scenic_hopper: [
        {
            name: 'Evan Holt',
            role: 'Outdoor Guide',
            gender: 'male',
            storySeed: '{name} nutzt den Bush-Hop nach {targetName} als Start fuer eine kleine Wildnisroute; nach der Landung sollen Rucksack, Karte und erster Trail direkt bereitliegen.',
            greetingText: 'Heute geht es bei {targetName} wirklich raus in die Wildnis. Ein ruhiger Bush-Hop zum Strip reicht uns voellig.'
        },
        {
            name: 'Leah Carter',
            role: 'Fotografin',
            gender: 'female',
            storySeed: '{name} bleibt nach der Landung bei {targetName} fuer ein Foto- und Lichtfenster draussen; der Flug ist der Auftakt zum eigentlichen Aufenthalt am Strip.',
            greetingText: 'Perfekt, danke. Ich will ruhig bei {targetName} ankommen und danach ein paar Tage draussen fotografieren.'
        },
        {
            name: 'Mira Stone',
            role: 'Lodge-Gast',
            gender: 'female',
            storySeed: '{name} wird bei {targetName} von einer kleinen Lodge-Crew abgeholt; der Reiz ist nicht Sightseeing aus dem Cockpit, sondern das Ankommen an einem abgelegenen Ort.',
            greetingText: 'Hi, ich freue mich auf den Moment, wenn wir bei {targetName} wirklich aussteigen. Bitte eher weich als sportlich.'
        },
        {
            name: 'Cal Reed',
            role: 'Angler',
            gender: 'male',
            storySeed: '{name} fliegt mit Angelrohr und Trockenbeutel nach {targetName}, weil der Fluss- oder Seezugang dort vom Strip aus am besten erreichbar ist.',
            greetingText: 'Moin, die Angeltasche ist gesichert. Bring uns ruhig nach {targetName}, danach gehoert der Tag dem Wasser.'
        },
        {
            name: 'Anna Brooks',
            role: 'Trekking-Gast',
            gender: 'female',
            storySeed: '{name} startet bei {targetName} eine kurze Huetten- oder Trailnacht; Rucksack, Regenjacke und Karte sind der eigentliche Grund fuer den Flug.',
            greetingText: 'Hi, ich habe Rucksack und Karte dabei. Bei {targetName} faengt der Trail an, also einfach ruhig ankommen.'
        },
        {
            name: 'Noah Fields',
            role: 'Naturfilmer',
            gender: 'male',
            storySeed: '{name} braucht bei {targetName} einen abgelegenen Einstiegspunkt fuer eine kleine Naturfilm-Session; Kamera und Stativ sollen nach der Landung direkt raus.',
            greetingText: 'Hallo, die Kamera bleibt bis zur Landung verpackt. Bei {targetName} brauche ich dann nur Zeit, Licht und einen ruhigen Start vom Strip.'
        }
    ],
    bush_recon_return: [
        {
            name: 'Nora Hale',
            role: 'Airstrip-Inspektorin',
            gender: 'female',
            storySeed: '{name} prueft bei {targetName} aus der Luft Bahn, Randstreifen und Anflugraum, damit die Basis den naechsten Verkehr nicht blind einplant.',
            greetingText: 'Wir schauen uns dort draussen heute den Zustand von Strip, Vorfeld und Anflugraum an. Wenn das Lagebild sauber ist, drehen wir ohne Umweg wieder heim.'
        },
        {
            name: 'Grant Mercer',
            role: 'Ranger-Koordinator',
            gender: 'male',
            storySeed: '{name} braucht bei {targetName} einen kurzen Recon-Run fuer Rangerbetrieb, Zufahrt und moegliche Sperrpunkte, danach geht der Bericht zurueck nach {homeName}.',
            greetingText: 'Ich brauche nur einen ruhigen Kontrollflug ueber den Platz und die direkte Umgebung. Danach haben wir genug fuer den Bericht und gehen direkt wieder zurueck.'
        },
        {
            name: 'Elena Brooks',
            role: 'Backcountry-Operationsleiterin',
            gender: 'female',
            storySeed: '{name} will bei {targetName} aus der Luft klaeren, ob Bahn, Vorfeld und Materialbereich fuer den naechsten Einsatz sauber wirken.',
            greetingText: 'Vor dem naechsten Einsatz wollen wir dort unten keine Ueberraschungen auf dem Strip haben. Ein sauberer Ueberflug, ein kurzer Check aus der Luft und dann direkt wieder heim.'
        },
        {
            name: 'Mason Reed',
            role: 'Forst-Ranger',
            gender: 'male',
            storySeed: '{name} achtet bei {targetName} auf Treibholz, Spurrinnen, Zufahrtsbereich und Hindernisse, damit die Forstcrew ihre naechste Bodenrunde planen kann.',
            greetingText: 'Am Platz gab es zuletzt Hinweise auf Treibholz, tiefe Spurrinnen und moegliche Hindernisse im Zufahrtsbereich. Wir machen die Runde sauber, notieren alles und fliegen dann ohne Stop wieder raus.'
        },
        {
            name: 'Kara Milton',
            role: 'Drainage-Inspektorin',
            gender: 'female',
            storySeed: '{name} begleitet den Recon bei {targetName}, weil Wasserlaeufe, weiche Randzonen oder Unterspuelungen nach Regen aus der Luft zuerst grob eingeordnet werden sollen.',
            greetingText: 'Hi, ich schaue auf Drainage, Kanten und weiche Stellen. Wir brauchen nur einen ruhigen Run und danach die direkte Rueckkehr.'
        },
        {
            name: 'Sam Ortega',
            role: 'Materialplatz-Koordinator',
            gender: 'male',
            storySeed: '{name} prueft bei {targetName}, ob Materiallager, Zufahrt und Abstellflaeche frei genug fuer den naechsten Supply-Flug sind.',
            greetingText: 'Hallo, ich achte auf Vorfeld, Zufahrt und lose Gegenstaende. Wenn das Bild klar ist, drehen wir nach {homeName} zurueck.'
        },
        {
            name: 'Lena Cross',
            role: 'Windsack- und Markierungsprueferin',
            gender: 'female',
            storySeed: '{name} kontrolliert bei {targetName} Windsack, Markierungen, Bahnenden und moegliche Hindernisse, bevor der Strip wieder in die Planung kommt.',
            greetingText: 'Hi, ich brauche den Blick auf Windsack, Bahnenden und Markierungen. Bitte gleichmaessig, danach reicht uns der Rueckflug.'
        }
    ],
    bush_pickup_strip: [
        {
            name: 'Tessa Rowan',
            role: 'USFS-Rangerin',
            gender: 'female',
            greetingText: 'Gut, dass du da bist. Ich habe seit gestern den oberen Talabschnitt bei {targetName} kontrolliert, die Markierungen am Bachlauf gesetzt und will vor dem Wetterwechsel wieder runter nach {homeName}. Wenn wir hier weg sind, erzähle ich dir unterwegs, was die Rangerstation diese Woche draußen eingesammelt hat.',
            pickupStory: {
                exactWhere: 'am Striprand bei {targetName}, neben dem kleinen Geländewagen am kurzen Bahnende',
                whyThere: 'Sie hat seit gestern den oberen Talabschnitt kontrolliert, frische Wildwechsel markiert und nach der Regenfront Wasserstände sowie umgestürzte Äste notiert',
                returnReason: 'Dort gehen ihre Sperrnotizen in die Ranger-Funkrunde und in die Planung der nächsten Crew',
                boardingCue: 'Ich habe die letzten Markierungen am Bachlauf gesetzt und bin fertig für den Rückflug.',
                departureCue: 'Die Rangerstation braucht die Wasserstandsnotizen, damit die nächste Crew die Sperrungen sauber setzen kann.'
            }
        },
        {
            name: 'Jonah Pierce',
            role: 'USFS-Technikinspektor',
            gender: 'male',
            greetingText: 'Danke fürs Rauskommen. Ich habe bei {targetName} die technische Begehung am Strip abgeschlossen: Windsack, Zufahrtsgatter, Notfallfunk-Kasten und Generatoranschluss sind dokumentiert. Bring mich bitte zurück nach {homeName}, dann kann ich die Freigaben in der Basis eintragen.',
            pickupStory: {
                exactWhere: 'am Pistenrand bei {targetName}, neben einem kleinen Geländewagen mit Prüfmappe, Werkzeugtasche und zwei leichten Kisten',
                whyThere: 'Er hat für den United States Forest Service die technische Begehung am Strip abgeschlossen, die Windsackbefestigung, das Zufahrtsgatter, den Notfallfunk-Kasten und den Generatoranschluss geprüft und die Fotos für die Betriebsakte gesichert',
                returnReason: 'In {homeName} trägt er die Freigabe- und Mängelnotizen ein, damit der nächste Versorgungsflug für den Strip geplant werden kann',
                boardingCue: 'Der Strip ist dokumentiert, die Fotos sind im Tablet, und die kleinen Kisten können mit zurück.',
                departureCue: 'Die Prüfmappe ist vollständig; in {homeName} geht es vor allem um Freigabe, Mängelliste und den nächsten Versorgungsflug.'
            }
        },
        {
            name: 'Luke Mercer',
            role: 'USFS-Funktechniker',
            gender: 'male',
            greetingText: 'Perfektes Timing. Ich war hier draußen bei {targetName} an den Funkrelais oberhalb des Salmon River und am Generator der USFS-Außenstelle. Bring mich bitte zurück nach {homeName}; die Technikleitung übernimmt dort die Messdaten für die nächste Crewplanung.',
            pickupStory: {
                exactWhere: 'am Striprand bei {targetName}, bei einem kleinen Geländewagen mit zwei Alukoffern, Werkzeugtasche und Tablet',
                whyThere: 'Er hat für den United States Forest Service die saisonale Wartung der Funkrelais oberhalb des Salmon River abgeschlossen, Batterien getauscht, Antennen geprüft und die Messdaten für die Einsatzleitung gesichert',
                returnReason: 'In {homeName} übernimmt die Technikleitung seine Relaisdaten, Ersatzteilnotizen und den Frequenzplan für die nächste Crew',
                boardingCue: 'Die Relais laufen wieder, die Messdaten sind im Tablet, und die kalte Nacht hier draußen spare ich mir gern.',
                departureCue: 'Der Antennencheck ist sauber abgeschlossen; in {homeName} warten Relaisdaten, Frequenzplan und Ersatzteilentscheidung.'
            }
        },
        {
            name: 'Mira Coleman',
            role: 'Backcountry-Medizinerin',
            gender: 'female',
            greetingText: 'Danke, dass du rauskommst. Ich habe bei {targetName} die kleine Versorgungsschicht abgeschlossen, Material gezählt und die medizinische Box neu versiegelt. Bring mich bitte zurück nach {homeName}; dort wartet die Übergabe an die nächste Crew.',
            pickupStory: {
                exactWhere: 'am Striprand bei {targetName}, neben einer roten Medizintasche, einer versiegelten kleinen Box und einem zusammengefalteten Campstuhl',
                whyThere: 'Sie hat an der Außenstelle bei {targetName} eine kurze medizinische Bereitschaftsschicht beendet, Verbrauchsmaterial gezählt, die Funknotizen abgeglichen und die versiegelte Box für die Basis vorbereitet',
                returnReason: 'In {homeName} uebergibt sie Verbrauchsliste, Funknotizen und die versiegelte Box an die naechste Bereitschaftscrew',
                boardingCue: 'Die Med-Box ist versiegelt, die Liste ist fertig, und ich bin bereit fuer den Rueckflug.',
                departureCue: 'Die Basis braucht die Verbrauchsliste und die Box, damit die naechste Crew wieder vollstaendig rausgehen kann.'
            }
        },
        {
            name: 'Caleb Stone',
            role: 'Trail-Crew-Vermesser',
            gender: 'male',
            greetingText: 'Gutes Timing. Ich habe bei {targetName} die Markierungen am Trailkopf gesetzt und die weiche Stelle am Bach vermessen. Zurück in {homeName} muessen die Werte in die Crewplanung, bevor morgen Material rausgeht.',
            pickupStory: {
                exactWhere: 'am kurzen Bahnende bei {targetName}, neben einem Rucksack, Vermessungsstab, GPS-Tablet und zwei kleinen Markierungsbeuteln',
                whyThere: 'Er hat am Trailkopf bei {targetName} Markierungen gesetzt, eine weiche Bachquerung vermessen und die Materialpunkte fuer die naechste Trail-Crew dokumentiert',
                returnReason: 'In {homeName} werden seine GPS-Punkte und Materialnotizen fuer den morgigen Supply- und Crewplan gebraucht',
                boardingCue: 'Die Markierungen sitzen, die GPS-Punkte sind gespeichert, und die Beutel koennen mit zurueck.',
                departureCue: 'Die Trail-Crew wartet auf die Messpunkte; ohne die Werte geht morgen das falsche Material raus.'
            }
        }
    ]
};

const BUSH_RECON_OBJECTIVES = [
    {
        label: 'Runway-Zustandscheck',
        focus: 'am Zielstrip Schlagloecher, Auswaschungen und weiche Stellen auf Bahn und Randstreifen kontrollieren',
        story: 'Vor Ort braucht ihr einen ruhigen Kontrollflug ueber Bahn, Randstreifen und Anflugsektoren, um Spurrinnen, Auswaschungen oder weiche Stellen frueh zu erkennen.'
    },
    {
        label: 'Anlagen-Zustandscheck',
        focus: 'Vorfeld, Windsack, Zaunlinie und abgestellte Geraete auf sichtbare Schaeden und Auffaelligkeiten pruefen',
        story: 'Im Zielgebiet sollt ihr den aktuellen sichtbaren Zustand bewerten und dokumentieren, ob Windsack, Vorfeld oder Randbereiche fuer den Betrieb eingeschraenkt sind.'
    },
    {
        label: 'Hindernis- und Sicherheitscheck',
        focus: 'nach liegengebliebenem Fahrzeug, abgestelltem Flugzeug oder sonstigen Hindernissen nahe Strip und Rollweg suchen',
        story: 'Der Einsatz dreht sich heute um ein klares Lagebild zu moeglichen Hindernissen am Strip, im Rollbereich und in den unmittelbaren Ausweichflaechen.'
    },
    {
        label: 'Drainage- und Randbereichskontrolle',
        focus: 'Entwaesserung, Wasserlaeufe, Unterspuelungen und weiche Randzonen rund um den Platz aus der Luft abschaetzen',
        story: 'Im Fokus stehen heute Drainage, Randzonen und moegliche Unterspuelungen, als Grundlage fuer die weitere Wartungsplanung am Platz.'
    },
    {
        label: 'Betriebsflaechen-Check',
        focus: 'Abstellflaeche, Vorfeldkante, Zufahrt und Materiallager auf Stoerungen oder lose Gegenstaende kontrollieren',
        story: 'Ihr fliegt ein kurzes Backcountry-Lagebild fuer die Betriebsflaechen und pruft, ob Vorfeld, Zufahrt und Materialzonen fuer den naechsten Verkehr sauber nutzbar sind.'
    }
];

function _bushReconTargetKind(target = null) {
    const t = target || {};
    if (Array.isArray(t.runways) && t.runways.length) return 'airport';
    if (t.man_made || t.natural) return 'poi';
    const icao = String(t.icao || '').trim().toUpperCase();
    if (icao && icao !== 'POI') return 'airport';
    if (t.poiSource || t.poiCategory) return 'poi';
    const ident = String(t.icao || t.ident || '').trim().toUpperCase();
    return ident && ident !== 'POI' ? 'airport' : 'poi';
}

function _pickBushReconObjective(target = null) {
    if (target && _bushReconTargetKind(target) === 'poi') return {
        label:'Objekt- und Umfeldaufklaerung',
        focus:'das ausgewaehlte Objekt und seine unmittelbare Umgebung auf die konkrete Beobachtungsfrage und sichtbare Auffaelligkeiten untersuchen',
        story:'Der Luftblick liefert ein Lagebild zum ausgewaehlten Objekt und seinen sichtbaren Bezugspunkten; danach wird der Befund an der Basis uebergeben.'
    };
    return { ...(BUSH_RECON_OBJECTIVES[Math.floor(Math.random() * BUSH_RECON_OBJECTIVES.length)] || BUSH_RECON_OBJECTIVES[0]) };
}

function _getBushProfileDefinition(profileId = 'auto') {
    const id = String(profileId || 'auto').trim().toLowerCase();
    if (id && id !== 'auto' && BUSH_DISPATCH_PROFILES[id]) return BUSH_DISPATCH_PROFILES[id];
    return BUSH_DISPATCH_PROFILES.bush_supply_strip;
}

function _normalizeBushPersonaHint(text = '') {
    const raw = (typeof normalizeMissionText === 'function')
        ? normalizeMissionText(text)
        : String(text || '').toLowerCase();
    return String(raw || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function _pickBushPersona(profileId = 'bush_charter_strip', context = {}) {
    const pool = Array.isArray(BUSH_PERSONA_LIBRARY[profileId]) ? BUSH_PERSONA_LIBRARY[profileId] : [];
    if (!pool.length) return null;
    const hint = _normalizeBushPersonaHint([
        context?.storyHint,
        context?.missionStory,
        context?.targetName,
        context?.targetRef?.name
    ].filter(Boolean).join(' '));
    if (profileId === 'bush_pickup_strip' && hint) {
        const radioTechHint = /funk|radio|relais|antenne|frequenz|messdaten/.test(hint);
        const generalTechHint = /technik|technisch|techniker|inspektor|wartung|maintenance|generator|batterie|werkzeug|pruf|pruef/.test(hint);
        const rangerHint = /ranger|usfs|forest|forst|wild|talabschnitt|bachlauf|wasserstand|sperrnotiz|feldarbeit|proben/.test(hint);
        if (radioTechHint) {
            const tech = pool.find(p => /luke|funktechniker|funkrelais|relais/i.test(`${p.name || ''} ${p.role || ''}`));
            if (tech) return { ...tech };
        }
        if (generalTechHint) {
            const inspector = pool.find(p => /jonah|technikinspektor/i.test(`${p.name || ''} ${p.role || ''}`));
            if (inspector) return { ...inspector };
        }
        if (rangerHint) {
            const ranger = pool.find(p => /tessa|ranger|talabschnitt|wild/i.test(`${p.name || ''} ${p.role || ''} ${p.pickupStory?.whyThere || ''}`));
            if (ranger) return { ...ranger };
        }
    }
    return { ...pool[Math.floor(Math.random() * pool.length)] };
}

function _normalizeBushPlaceName(name = '') {
    return String(name || '')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\bMc\s+([A-ZÄÖÜ][A-Za-zÄÖÜäöüß]+)/g, 'Mc$1');
}

function _bushTemplateContext(context = {}) {
    const homeRef = context?.homeRef || null;
    const targetRef = context?.targetRef || null;
    return {
        homeName: _normalizeBushPlaceName(context?.homeName || homeRef?.name || homeRef?.icao || 'dem Heimatplatz'),
        targetName: _normalizeBushPlaceName(context?.targetName || targetRef?.name || targetRef?.icao || 'dem Zielstrip')
    };
}

function _applyBushTemplateText(text = '', context = {}) {
    const ctx = _bushTemplateContext(context);
    return String(text || '')
        .replace(/\{homeName\}/g, ctx.homeName)
        .replace(/\{targetName\}/g, ctx.targetName)
        .replace(/\s+/g, ' ')
        .trim();
}

function _buildBushPickupStory(persona = null, context = {}) {
    if (!persona || typeof persona !== 'object') return null;
    const raw = persona.pickupStory && typeof persona.pickupStory === 'object' ? persona.pickupStory : {};
    const story = {
        personName: String(persona.name || '').trim(),
        role: String(persona.role || '').trim(),
        exactWhere: _applyBushTemplateText(raw.exactWhere || 'am Treffpunkt am Striprand bei {targetName}', context),
        whyThere: _applyBushTemplateText(raw.whyThere || 'Der Pickup-Gast war dort draußen für einen kurzen Backcountry-Auftrag unterwegs', context),
        returnReason: _applyBushTemplateText(raw.returnReason || 'Am Heimatplatz wird der Gast für die nächste Lagebesprechung gebraucht', context),
        boardingCue: _applyBushTemplateText(raw.boardingCue || '', context),
        departureCue: _applyBushTemplateText(raw.departureCue || '', context)
    };
    return _sanitizeBushPickupStory(story);
}

function _bushPassengerPronoun(passenger = null, fallbackName = '') {
    const gender = String(passenger?.gender || '').toLowerCase();
    if (gender === 'female') return 'sie';
    if (gender === 'male') return 'ihn';
    return String(fallbackName || passenger?.name || 'den Pickup-Gast').trim();
}

function _buildBushPickupBriefingStory({ passenger = null, bushSpec = null, homeName = '', targetName = '' } = {}) {
    const story = _sanitizeBushPickupStory(bushSpec?.pickupStory || passenger?.pickupStory || null) || {};
    const name = String(story.personName || passenger?.name || bushSpec?.pickupLabel || 'Der Pickup-Gast').replace(/\s*\([^)]*\)\s*$/, '').trim();
    const role = String(story.role || passenger?.role || bushSpec?.pickupRole || 'Pickup-Gast').trim();
    const where = String(story.exactWhere || `am Treffpunkt am Striprand bei ${targetName || 'dem Zielstrip'}`).trim();
    const why = String(story.whyThere || `${name} war dort draußen für einen kurzen Backcountry-Auftrag unterwegs`).trim();
    const back = String(story.returnReason || `Zurück am Heimatplatz wird ${name} für die nächste Lagebesprechung gebraucht`).trim();
    const pronoun = _bushPassengerPronoun(passenger, name);
    const roleLine = role ? `${name}, ${role}, wartet heute ${where}.` : `${name} wartet heute ${where}.`;
    const home = _normalizeBushPlaceName(homeName || 'deinem Heimatplatz');
    return `${roleLine} ${why}. Flieg leer von ${home} hinaus, setz die Maschine sauber am Zielstrip ab und such den Treffpunkt am Rand der Piste. Nimm ${pronoun} nach der Landung auf und bring ${pronoun} zurück nach ${home}. ${back}.`;
}

function _buildBushPassenger(profileId = 'bush_charter_strip', context = {}) {
    const pickedPersona = _pickBushPersona(profileId, context);
    const persona = profileId === 'bush_recon_return' && context.targetKind === 'poi' && pickedPersona
        ? {...pickedPersona,role:'Backcountry-Beobachter',
            storySeed:'{name} braucht einen Luftblick auf {targetName}, um eine konkrete Auffaelligkeit am Objekt oder im Umfeld fuer die weitere Bodenplanung zu dokumentieren.',
            greetingText:'Wir sehen uns heute das Objekt und seine Umgebung aus der Luft an. Danach nehmen wir die Beobachtungen mit zur Basis.'}
        : pickedPersona;
    if (!persona) return null;
    const storySeed = _applyBushTemplateText(persona.storySeed || persona.personalStoryCue || '', context);
    const templatedPersona = {
        ...persona,
        storySeed: storySeed || ' ',
        personalStoryCue: storySeed || ' ',
        greetingText: _applyBushTemplateText(persona.greetingText || '', context)
    };
    const passenger = buildCharterPassenger(templatedPersona, templatedPersona);
    if (!passenger || typeof passenger !== 'object') return null;
    passenger.role = String(templatedPersona.role || passenger.role || 'Bush Passenger').trim();
    passenger.greetingText = String(templatedPersona.greetingText || passenger.greetingText || '').trim();
    passenger.roleProfile = profileId === 'bush_scenic_hopper'
        ? 'bush_adventure_guest_v1'
        : (profileId === 'bush_recon_return'
            ? 'technical_inspector_v1'
            : (profileId === 'bush_pickup_strip' ? 'bush_pickup_guest_v1' : 'bush_charter_guest_v1'));
    passenger.taskDomain = profileId === 'bush_scenic_hopper'
        ? 'bush_adventure'
        : (profileId === 'bush_recon_return'
            ? 'inspection_infra'
            : (profileId === 'bush_pickup_strip' ? 'bush_pickup_return' : 'charter'));
    if (profileId === 'bush_pickup_strip') passenger.pickupStory = _buildBushPickupStory(templatedPersona, context);
    return passenger;
}

function pickAutoBushProfileId({ destAirport = null } = {}) {
    const bushScore = Number(destAirport?.bushScore || 0);
    const weighted = [];
    const pushMany = (id, n) => { for (let i = 0; i < n; i++) weighted.push(id); };
    pushMany('bush_supply_strip', bushScore >= 5 ? 4 : 3);
    pushMany('bush_charter_strip', bushScore >= 5 ? 3 : 2);
    pushMany('bush_scenic_hopper', bushScore >= 4 ? 3 : 2);
    pushMany('bush_recon_return', bushScore >= 4 ? 2 : 1);
    pushMany('bush_pickup_strip', bushScore >= 4 ? 2 : 1);
    pushMany('bush_pickup_cargo', bushScore >= 4 ? 2 : 1);
    return _pickFromWeightedWithRecentGuard(weighted, 'ga_bush_auto_profile_history', {
        fallback: 'bush_supply_strip',
        recentLimit: 2
    });
}

function buildBushMissionRefFromAirport(airport = null) {
    if (!airport || typeof airport !== 'object') return null;
    const lat = Number(airport.lat);
    const lon = Number(airport.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return {
        kind: 'airport',
        icao: String(airport.icao || '').trim().toUpperCase(),
        name: _normalizeBushPlaceName(airport.n || airport.name || airport.city || airport.icao || 'Bush Strip'),
        lat,
        lon,
        surface: String(airport.surface || 'unknown').trim().toLowerCase(),
        isRemoteStrip: !!(airport.isRemoteStrip || Number(airport.bushScore || 0) >= 4)
    };
}

function buildBushAreaRefFromAirport(airport = null, radiusNm = 0) {
    const base = buildBushMissionRefFromAirport(airport);
    if (!base) return null;
    const visualRefs = [];
    const terrainHint = normalizeMissionText(base.name || airport?.name || airport?.n || '');
    if (/lake|river|creek/.test(terrainHint)) visualRefs.push('water');
    if (/mountain|ridge|peak|canyon|valley/.test(terrainHint)) visualRefs.push('terrain');
    if (/forest|meadow|prairie/.test(terrainHint)) visualRefs.push('wildland');
    return {
        kind: 'area',
        name: `${base.name} Recon Area`,
        lat: base.lat,
        lon: base.lon,
        radiusNm: Math.max(1.5, Number(radiusNm) || 3),
        visualRefs
    };
}

function buildBushMissionSpec({ profileId = 'bush_supply_strip', startAirport = null, destAirport = null, distNm = 0, pickupPassenger = null, storyHint = '' } = {}) {
    const profile = _getBushProfileDefinition(profileId);
    const homeRef = buildBushMissionRefFromAirport(startAirport);
    const targetRef = buildBushMissionRefFromAirport(destAirport);
    if (!homeRef || !targetRef) return null;
    const riskFlags = [];
    if (targetRef.isRemoteStrip) riskFlags.push('remote_strip');
    if (Number.isFinite(Number(destAirport?.elevation)) && Number(destAirport.elevation) >= 4500) riskFlags.push('high_density_altitude');
    if (Number.isFinite(Number(distNm)) && Number(distNm) >= 90) riskFlags.push('range_management');
    const terrainHint = normalizeMissionText(destAirport?.n || destAirport?.name || '');
    if (/mountain|ridge|peak|creek|canyon|valley|forest|river|lake/.test(terrainHint)) riskFlags.push('terrain_awareness');
    if (profile.id === 'bush_recon_return') {
        const areaRadiusNm = Number(distNm) >= 80 ? 4.5 : 3.2;
        const areaRef = buildBushAreaRefFromAirport(destAirport, areaRadiusNm);
        const targetKind = _bushReconTargetKind(destAirport);
        const reconObjective = _pickBushReconObjective(destAirport);
        if (targetKind === 'poi' && targetRef) {targetRef.kind='poi';targetRef.poiCategory=String(destAirport?.poiCategory || destAirport?.man_made || destAirport?.natural || 'generic');}
        if (targetKind === 'poi' && areaRef) areaRef.poiCategory=targetRef?.poiCategory || 'generic';
        return sanitizeBushMissionSpec({
            profileId: profile.id,
            targetMode: 'area_then_return',
            completionMode: 'return_home',
            reconFocus: reconObjective.focus,
            reconFocusLabel: reconObjective.label,
            requiresReturnHome: true,
            homeRef,
            targetRef,
            areaRef,
            routeRefs: targetRef ? [targetRef] : [],
            success: {
                minGroundTimeSec: 8,
                minAreaTimeSec: 120,
                minAreaTrackNm: 2.5,
                cargoMustBeDelivered: false,
                passengerMustDeboard: false,
                waypointsRequired: 0
            },
            allowedEndLocations: ['home'],
            narrativeMode: profile.narrativeMode,
            riskFlags: [...riskFlags, 'return_leg_required'],
            opsNotes: targetKind === 'poi' ? ['Das konkrete Objekt und seine Umgebung aus der Luft beobachten.', 'Keine Landung am Objekt; Befund an der Basis uebergeben.'] : profile.opsNotes
        });
    }
    if (profile.id === 'bush_pickup_strip') {
        const passengerForPickup = (pickupPassenger && typeof pickupPassenger === 'object')
            ? pickupPassenger
            : _buildBushPassenger(profile.id, { homeRef, targetRef, storyHint });
        return sanitizeBushMissionSpec({
            profileId: profile.id,
            targetMode: 'strip_then_return',
            completionMode: 'return_home',
            requiresReturnHome: true,
            pickupKind: 'passenger',
            pickupLabel: passengerForPickup?.name ? `${passengerForPickup.name} (${passengerForPickup.role || 'Bush Pickup'})` : 'Bush Pickup Passenger',
            pickupRole: String(passengerForPickup?.role || 'Bush Pickup Passenger').trim(),
            pickupCargoLabel: 'Persönliche Ausrüstung und Unterlagen',
            pickupCargoWeightLbs: 18,
            pickupGreetingText: String(passengerForPickup?.greetingText || '').trim(),
            pickupStory: _sanitizeBushPickupStory(passengerForPickup?.pickupStory || null),
            pickupPassengerCount: 1,
            homeRef,
            targetRef,
            areaRef: null,
            routeRefs: targetRef ? [targetRef] : [],
            success: {
                minGroundTimeSec: 8,
                minAreaTimeSec: 0,
                minAreaTrackNm: 0,
                cargoMustBeDelivered: false,
                passengerMustDeboard: true,
                waypointsRequired: 0
            },
            allowedEndLocations: ['home'],
            narrativeMode: profile.narrativeMode,
            riskFlags: [...riskFlags, 'pickup_required', 'return_leg_required'],
            opsNotes: profile.opsNotes
        });
    }
    if (profile.id === 'bush_pickup_cargo') {
        const pickupCargo = profile.cargoPool[Math.floor(Math.random() * profile.cargoPool.length)] || 'Rueckholfracht am Bush-Strip';
        return sanitizeBushMissionSpec({
            profileId: profile.id,
            targetMode: 'strip_then_return',
            completionMode: 'return_home',
            requiresReturnHome: true,
            pickupKind: 'cargo',
            pickupLabel: String(pickupCargo).trim(),
            pickupRole: 'Frachtkontakt am Strip',
            pickupGreetingText: '',
            pickupPassengerCount: 0,
            homeRef,
            targetRef,
            areaRef: null,
            routeRefs: targetRef ? [targetRef] : [],
            success: {
                minGroundTimeSec: 8,
                minAreaTimeSec: 0,
                minAreaTrackNm: 0,
                cargoMustBeDelivered: true,
                passengerMustDeboard: false,
                waypointsRequired: 0
            },
            allowedEndLocations: ['home'],
            narrativeMode: profile.narrativeMode,
            riskFlags: [...riskFlags, 'pickup_required', 'return_leg_required'],
            opsNotes: profile.opsNotes
        });
    }
    return sanitizeBushMissionSpec({
        profileId: profile.id,
        targetMode: 'strip',
        completionMode: profile.completionMode,
        requiresReturnHome: false,
        homeRef,
        targetRef,
        areaRef: null,
        routeRefs: [],
        success: {
            minGroundTimeSec: profile.completionMode === 'land_at_target' ? 5 : 8,
            minAreaTimeSec: 0,
            minAreaTrackNm: 0,
            cargoMustBeDelivered: profile.completionMode === 'unload_at_target',
            passengerMustDeboard: profile.completionMode === 'passenger_dropoff',
            waypointsRequired: 0
        },
        allowedEndLocations: ['target'],
        narrativeMode: profile.narrativeMode,
        riskFlags,
        opsNotes: profile.opsNotes
    });
}

function buildBushMissionEnvelope({ profileId = 'bush_supply_strip', startAirport = null, destAirport = null, distNm = 0, storyHint = '' } = {}) {
    const profile = _getBushProfileDefinition(profileId);
    const targetName = _normalizeBushPlaceName(destAirport?.n || destAirport?.name || destAirport?.icao || 'Remote Strip');
    const homeName = _normalizeBushPlaceName(startAirport?.n || startAirport?.name || startAirport?.icao || 'Startplatz');
    const pickupPassengerForSpec = profile.id === 'bush_pickup_strip'
        ? _buildBushPassenger(profile.id, { homeName, targetName, storyHint })
        : null;
    const bushSpec = buildBushMissionSpec({ profileId: profile.id, startAirport, destAirport, distNm, pickupPassenger: pickupPassengerForSpec, storyHint });
    let passenger = null;
    let paxText = '0 PAX';
    let cargoText = profile.cargoPool[Math.floor(Math.random() * profile.cargoPool.length)] || 'Bush Load';
    let title = `Bush-Hopper nach ${targetName}`;
    let story = `Ein kurzer Backcountry-Transfer fuehrt dich heute von ${homeName} nach ${targetName}. Flugweg, Energie und Landung sollen bewusst konservativ bleiben.`;
    if (profile.id === 'bush_supply_strip') {
        title = `Backcountry Supply: ${targetName}`;
        story = `Ein abgelegener Strip bei ${targetName} braucht heute ${cargoText} aus ${homeName}. Die Ladung passt zum lokalen Betrieb draussen: sauber navigieren, das Gelaende lesen und erst nach vollem Stillstand am Ziel entladen.`;
        paxText = '0 PAX';
    } else if (profile.id === 'bush_charter_strip') {
        passenger = _buildBushPassenger(profile.id, { homeName, targetName });
        const paxCue = String(passenger?.storySeed || '').trim();
        title = `Bush Charter: ${targetName}`;
        story = `${paxCue || `${passenger?.name || 'Ein Chartergast'} muss von ${homeName} zu einem abgelegenen Strip bei ${targetName}.`} Gepaeck/Fracht: ${cargoText}. Der Auftrag lebt von ruhiger Flugfuehrung, sauberem Terrain-Management und einem kontrollierten Ausstieg direkt am Ziel.`;
        paxText = passenger?.role ? `1 PAX (${passenger.role})` : '1 PAX';
    } else if (profile.id === 'bush_scenic_hopper') {
        passenger = _buildBushPassenger(profile.id, { homeName, targetName });
        const paxCue = String(passenger?.storySeed || '').trim();
        title = `Bush Adventure: ${targetName}`;
        story = `${paxCue || `${passenger?.name || 'Ein Gast'} nutzt den Flug von ${homeName} nach ${targetName} als echten Backcountry-Hop.`} Mit an Bord: ${cargoText}. Der kurze Hinflug bringt den Gast an einen abgelegenen Strip, wo nach der sauberen Landung der Aufenthalt oder Outdoor-Plan beginnt.`;
        paxText = passenger?.role ? `1 PAX (${passenger.role})` : '1 PAX';
    } else if (profile.id === 'bush_recon_return') {
        passenger = _buildBushPassenger(profile.id, { homeName, targetName, targetKind:_bushReconTargetKind(destAirport) });
        const paxCue = String(passenger?.storySeed || '').trim();
        const reconFocusLabel = String(bushSpec?.reconFocusLabel || 'Recon-Check').trim();
        const reconStory = String(bushSpec?.reconFocus || '').trim();
        title = `Bush Recon RTB: ${targetName}`;
        story = `${paxCue || `${passenger?.name || 'Ein Beobachter'} fliegt heute mit dir von ${homeName} nach ${targetName}, um dort einen ${reconFocusLabel} durchzufuehren.`} Ausruestung: ${cargoText}. Vor Ort braucht ihr einen kurzen sauberen Recon-Run ueber dem Zielbereich; konkret sollt ihr ${reconStory || 'das ausgewaehlte Ziel und sein Umfeld bewerten'}. Danach geht es ohne Zwischenstopp wieder zurueck an den Heimatplatz.`;
        paxText = passenger?.role ? `1 PAX (${passenger.role})` : '1 PAX';
    } else if (profile.id === 'bush_pickup_strip') {
        passenger = pickupPassengerForSpec || _buildBushPassenger(profile.id, { homeName, targetName });
        title = `Bush Pickup RTB: ${targetName}`;
        story = _buildBushPickupBriefingStory({ passenger, bushSpec, homeName, targetName });
        paxText = passenger?.role ? `0 PAX am Start · 1 PAX Pickup (${passenger.role})` : '0 PAX am Start · 1 PAX Pickup';
        cargoText = '-';
    } else if (profile.id === 'bush_pickup_cargo') {
        const pickupLabel = String(bushSpec?.pickupLabel || 'Rueckholfracht am Bush-Strip').trim();
        title = `Bush-Cargo-Rueckholung: ${targetName}`;
        story = `An einem abgelegenen Strip bei ${targetName} wartet heute ${pickupLabel} auf Abholung. Du fliegst leer von ${homeName} raus, nimmst die bereitliegende Ladung nach der Landung direkt am Treffpunkt auf und bringst sie ohne Zwischenstopp wieder zum Heimatplatz.`;
        paxText = '0 PAX';
        cargoText = `Pickup am Ziel: ${pickupLabel}`;
    }
    return {
        mission: {
            i: profile.icon,
            t: title,
            s: story,
            cat: profile.category,
            passenger,
            missionType: 'bush',
            bush: bushSpec,
            _source: 'Lokaler Bush-Generator',
            _requestedProfile: profile.id,
            _appliedProfile: profile.id
        },
        paxText,
        cargoText
    };
}

function pickBushArrivalVehicleSpec({ bush = null, dest = null, mission = null, profileId = '' } = {}) {
    const completionMode = String(bush?.completionMode || '').toLowerCase();
    const seedText = [
        bush?.profileId,
        profileId,
        dest?.icao,
        dest?.n,
        dest?.name,
        mission?.t
    ].filter(Boolean).join('|');
    let hash = 0;
    for (let i = 0; i < seedText.length; i += 1) hash = ((hash * 31) + seedText.charCodeAt(i)) >>> 0;
    const terrainText = normalizeMissionText([
        dest?.n,
        dest?.name,
        mission?.t,
        mission?.s
    ].filter(Boolean).join(' '));
    const remoteBias = !!(bush?.targetRef?.isRemoteStrip || bush?.riskFlags?.includes?.('remote_strip'));
    const roughBias = /ranch|camp|creek|backcountry|river|lake|forest|canyon|valley|ridge|mountain|mesa|wilderness|lodge/.test(terrainText);
    let choices;
    if (completionMode === 'unload_at_target') {
        choices = roughBias || remoteBias
            ? [
                { role: 'vehicle.truck', label: 'Bush-Pickup', cue: 'Pickup oder Utility-Fahrzeug seitlich der Bahn' },
                { role: 'vehicle.quad', label: 'Bush-Quad', cue: 'Quad oder Utility-Fahrzeug seitlich der Bahn' },
                { role: 'vehicle.car', label: 'Geländewagen', cue: 'kleiner Geländewagen am Striprand' }
            ]
            : [
                { role: 'vehicle.truck', label: 'Bush-Pickup', cue: 'Pickup oder Utility-Fahrzeug seitlich der Bahn' },
                { role: 'vehicle.car', label: 'Geländewagen', cue: 'kleiner Geländewagen am Striprand' },
                { role: 'vehicle.quad', label: 'Bush-Quad', cue: 'Quad oder Utility-Fahrzeug seitlich der Bahn' }
            ];
    } else if (completionMode === 'passenger_dropoff') {
        choices = [
            { role: 'vehicle.car', label: 'Geländewagen', cue: 'Geländewagen oder lokaler Kontakt seitlich der Bahn' },
            { role: 'vehicle.quad', label: 'Bush-Quad', cue: 'Quad oder lokaler Kontakt seitlich der Bahn' },
            { role: 'vehicle.truck', label: 'Bush-Pickup', cue: 'Pickup oder lokaler Kontakt am Striprand' }
        ];
    } else {
        choices = [
            { role: 'vehicle.quad', label: 'Bush-Quad', cue: 'kleines Bush-Fahrzeug am Striprand' },
            { role: 'vehicle.car', label: 'Geländewagen', cue: 'kleiner Geländewagen am Striprand' },
            { role: 'vehicle.truck', label: 'Bush-Pickup', cue: 'Pickup am Striprand' }
        ];
    }
    return choices[hash % choices.length] || choices[0] || { role: 'vehicle.car', label: 'Geländewagen', cue: 'lokaler Kontakt seitlich der Bahn' };
}

// Nothing waits on the apron when a club visit hands nothing over.
function clubArrivalEquipmentRole(mission = null) {
    const idea = mission?.clubIdea;
    return idea?.schema === 'club-idea.v1' && !idea.delivery ? '' : 'cargo.small_box';
}

function privateOutingAptArrivalRole() {
    return {
        role: 'tour_pickup',
        roleLabel: 'Ausflug-Abholung',
        expectedBy: 'lokaler Kontakt oder private Mitfahrgelegenheit',
        visibleCue: 'kleines Abholfahrzeug am Vorfeld',
        vehicleRole: 'vehicle.car',
        personRole: 'person.ground_crew',
        equipmentRole: '',
        narrativeHint: 'Am Ziel ist ein kurzer privater Treffpunkt am Vorfeld vorgesehen; danach beginnt der Ausflug.'
    };
}

function normalizeAptArrivalRole({ profileId = '', passenger = null, paxText = '', cargoText = '', mission = null, missionPlanV2 = null, missionType = '', bushSpec = null, dest = null } = {}) {
    const normalizedMissionType = normalizeMissionType(missionType || mission?.missionType || passenger?.missionType || '', false);
    const bush = normalizedMissionType === 'bush'
        ? sanitizeBushMissionSpec(bushSpec || mission?.bush || passenger?.bush || null)
        : null;
    if (bush && bush.targetMode === 'strip_then_return' && ['passenger', 'cargo'].includes(String(bush.pickupKind || '').toLowerCase())) {
        const bushTargetName = String(bush?.targetRef?.name || dest?.n || dest?.name || dest?.icao || 'Remote Strip').trim();
        const bushVehicle = pickBushArrivalVehicleSpec({ bush, dest, mission, profileId });
        const pickupKind = String(bush.pickupKind || '').toLowerCase();
        return {
            role: 'bush_strip_pickup',
            roleLabel: pickupKind === 'cargo' ? 'Bush-Cargo-Pickup' : 'Bush-Pickup',
            expectedBy: bush.pickupRole || (pickupKind === 'cargo' ? 'lokaler Frachtkontakt' : 'lokaler Pickup-Gast'),
            visibleCue: bushVehicle.cue,
            vehicleRole: bushVehicle.role,
            vehicleLabel: bushVehicle.label,
            personRole: 'person.ground_crew',
            equipmentRole: pickupKind === 'cargo' ? 'cargo.small_box' : 'cargo.equipment_case',
            equipmentLabel: pickupKind === 'cargo'
                ? String(bush.pickupLabel || 'Rueckholfracht').trim()
                : String(bush.pickupCargoLabel || 'Persönliche Ausrüstung und Unterlagen').trim(),
            narrativeHint: pickupKind === 'cargo'
                ? `Am Zielstrip wartet eine Bush-Frachtaufnahme fuer ${bushTargetName}. Die Rueckholfracht liegt am Treffpunkt fuer den Heimflug bereit.`
                : `Am Zielstrip wartet ein Bush-Pickup fuer ${bushTargetName}. Der Gast und seine Begleitfracht stehen am Treffpunkt fuer den Rueckflug bereit.`
        };
    }
    if (bush && !bush.requiresReturnHome) {
        const bushTargetName = String(bush?.targetRef?.name || dest?.n || dest?.name || dest?.icao || 'Remote Strip').trim();
        const bushVehicle = pickBushArrivalVehicleSpec({ bush, dest, mission, profileId });
        if (bush.completionMode === 'unload_at_target') {
            return {
                role: 'bush_strip_handoff',
                roleLabel: 'Bush-Versorgungsuebergabe',
                expectedBy: 'Platzkontakt oder Lodge-/Camp-Crew',
                visibleCue: bushVehicle.cue,
                vehicleRole: bushVehicle.role,
                vehicleLabel: bushVehicle.label,
                personRole: 'person.ground_crew',
                equipmentRole: 'cargo.small_box',
                narrativeHint: `Am Zielstrip wartet eine kurze Uebergabe am Bahnrand fuer ${bushTargetName}.`
            };
        }
        if (bush.completionMode === 'passenger_dropoff') {
            return {
                role: 'bush_strip_dropoff',
                roleLabel: 'Bush-Dropoff',
                expectedBy: 'Lodge-/Backcountry-Kontakt',
                visibleCue: bushVehicle.cue,
                vehicleRole: bushVehicle.role,
                vehicleLabel: bushVehicle.label,
                personRole: 'person.ground_crew',
                equipmentRole: '',
                narrativeHint: `Am Zielstrip ist ein kurzer Bush-Dropoff fuer ${bushTargetName} vorgesehen.`
            };
        }
        return {
            role: 'bush_strip_meet',
            roleLabel: 'Bush-Treffpunkt',
            expectedBy: 'lokaler Platz- oder Backcountry-Kontakt',
            visibleCue: bushVehicle.cue,
            vehicleRole: bushVehicle.role,
            vehicleLabel: bushVehicle.label,
            personRole: 'person.ground_crew',
            equipmentRole: '',
            narrativeHint: `Am Zielstrip ist ein kurzer Treffpunkt am Bahnrand bei ${bushTargetName} vorgesehen.`
        };
    }
    const plan = getMissionPlanV2Plan(missionPlanV2);
    // Die Idee bestimmt die Art der Abhol-Szene vor Plan und Stichwortsuche (Feldtest 15.11.2026:
    // Charter mit „Laborassistent“ in der Story wurde über das Textmuster zur Frachtübergabe).
    const ideaTask = [
        ['medicalTransferIdea', 'medical-transfer-idea.v1', 'medical_transfer'],
        ['cargoIdea', 'cargo-idea.v1', 'cargo'],
        ['fragileCargoIdea', 'fragile-cargo-idea.v1', 'fragile_cargo'],
        ['animalTransportIdea', 'animal-transport-idea.v1', 'animal_transport'],
        ['aptNewsIdea', 'apt-news-idea.v1', 'media'],
        ['sightseeingIdea', 'sightseeing-idea.v1', 'sightseeing'],
        ['clubIdea', 'club-idea.v1', 'club'],
        ['privateOuting', '', 'private_outing'],
        ['charterIdea', 'charter-idea.v1', 'charter']
    ].find(([key, schema]) => {
        const idea = mission?.[key] || mission?.missionContract?.[key];
        return !!idea && typeof idea === 'object' && (!schema || idea.schema === schema);
    })?.[2] || '';
    const planTask = ideaTask || String(plan?.taskDomain || plan?.lockedFields?.taskDomain || '').toLowerCase();
    if (planTask) {
        if (/training|instructor/.test(planTask)) {
            return { role: 'none' };
        }
        if (/medical|medevac|patient/.test(planTask)) {
            return {
                role: 'medical_handoff',
                roleLabel: 'medizinische Uebergabe',
                expectedBy: mission?.medicalTransferIdea?.schema === 'medical-transfer-idea.v1' ? mission.medicalTransferIdea.recipient : 'medizinisches Empfangsteam',
                visibleCue: mission?.medicalTransferIdea?.schema === 'medical-transfer-idea.v1' ? (mission.medicalTransferIdea.transportKind === 'patient_transfer' ? 'Krankenwagen zur Patientenübernahme' : 'Abholfahrzeug des medizinischen Empfangskontakts') : 'Rettungswagen oder medizinisches Empfangsteam',
                vehicleRole: mission?.medicalTransferIdea?.schema === 'medical-transfer-idea.v1' && mission.medicalTransferIdea.transportKind !== 'patient_transfer' ? 'vehicle.van' : 'vehicle.emergency.medical',
                personRole: 'person.ground_crew',
                equipmentRole: 'cargo.medical_kit',
                narrativeHint: mission?.medicalTransferIdea?.schema === 'medical-transfer-idea.v1' ? mission.medicalTransferIdea.arrival : 'Am Ziel ist eine ruhige medizinische Uebergabe am Vorfeld geplant.'
            };
        }
        if (/cargo|logistic|fragile/.test(planTask)) {
            return {
                role: 'cargo_handoff',
                roleLabel: 'Frachtuebergabe',
                expectedBy: 'Frachtkontakt am Vorfeld',
                visibleCue: 'Fracht-Van oder Abholfahrzeug',
                vehicleRole: 'vehicle.van',
                personRole: 'person.ground_crew',
                equipmentRole: 'cargo.small_box',
                narrativeHint: 'Am Ziel wartet die Frachtuebergabe an einem sicheren Vorfeld- oder Parkingbereich.'
            };
        }
        if (/animal/.test(planTask)) {
            const animalIdea = mission?.animalTransportIdea?.schema === 'animal-transport-idea.v1' ? mission.animalTransportIdea : null;
            const animalCargoText = [
                mission?._missionContractV4?.animalTransportBrief?.cargoText,
                mission?.missionContractV4?.animalTransportBrief?.cargoText,
                mission?.animalTransportBrief?.cargoText,
                cargoText
            ].filter(Boolean).join(' ');
            let animalSpec = pickAnimalTransportSceneSpec(animalIdea
                ? (animalIdea.shipment.kind === 'live_animal' ? animalIdea.shipment.species + ' ' + animalIdea.shipment.label : 'Tierarztmaterial')
                : [
                animalCargoText,
                mission?.s,
                mission?.t,
                paxText
            ].filter(Boolean).join(' '));
            if (animalIdea) {
                animalSpec = {...animalSpec, visible:false,cargoLabel:animalIdea.shipment.label,cargoTitle:animalIdea.shipment.kind === 'live_animal' ? 'VFR Multitool Mission Pet Carrier Cargo' : 'Cardboard'};
            }
            const handoffLabel = animalTransportBoxLabel(animalSpec);
            return {
                role: 'animal_handoff',
                roleLabel: 'Tiertransport-Uebergabe',
                expectedBy: animalIdea?.recipient || 'Tierpflege- oder Vereinskontakt',
                visibleCue: `${handoffLabel} am Tierpflege-Van`,
                vehicleRole: 'vehicle.van',
                personRole: 'person.ground_crew',
                equipmentRole: 'cargo.animal_transport_box',
                animalSpec,
                narrativeHint: animalIdea?.arrival || `Am Ziel ist eine stressarme Uebergabe fuer ${handoffLabel} am Vorfeld vorgesehen.`
            };
        }
        if (/private_outing|outing|ausflug|burger|flugplatzcaf|kaffee|kuchen|wellness|wander|familienbesuch|tagesausflug|staedtetrip|städtetrip|stadtetrip|spaziergang|wochenend/.test(planTask)) {
            return privateOutingAptArrivalRole();
        }
        if (/charter|business|vip/.test(planTask)) {
            return {
                role: 'charter_pickup',
                roleLabel: 'Charter-Abholung',
                expectedBy: 'Shuttle oder lokaler Empfangskontakt',
                visibleCue: 'kleines Shuttle- oder Abholfahrzeug',
                vehicleRole: 'vehicle.car',
                personRole: 'person.ground_crew',
                equipmentRole: '',
                narrativeHint: 'Am Ziel wartet die vorbereitete Abholung fuer den Chartergast an einem sicheren Vorfeldbereich.'
            };
        }
        if (/media|news/.test(planTask)) {
            return {
                role: 'media_pickup',
                roleLabel: 'Medien-Abholung',
                expectedBy: mission?.aptNewsIdea?.schema === 'apt-news-idea.v1' ? mission.aptNewsIdea.recipient : 'Redaktions- und Kamerateam',
                visibleCue: 'kleiner Medien-Van mit Kamerateam',
                vehicleRole: 'vehicle.van',
                personRole: 'person.ground_crew',
                equipmentRole: 'cargo.small_box',
                narrativeHint: mission?.aptNewsIdea?.schema === 'apt-news-idea.v1' ? mission.aptNewsIdea.arrival : 'Am Ziel wartet ein kleines Redaktions- und Kamerateam mit Medien-Van am Vorfeld.'
            };
        }
        if (/sightseeing|tour|learning|historian/.test(planTask)) {
            return {
                role: 'tour_pickup',
                roleLabel: 'Tour-Abholung',
                expectedBy: 'lokaler Kontakt oder Shuttle',
                visibleCue: 'kleines Shuttle- oder Abholfahrzeug',
                vehicleRole: 'vehicle.car',
                personRole: 'person.ground_crew',
                equipmentRole: '',
                narrativeHint: 'Am Ziel ist ein lokaler Kontakt am Vorfeld als Treffpunkt vorgesehen.'
            };
        }
        if (/club|utility/.test(planTask)) {
            return {
                role: 'club_meetup',
                roleLabel: 'Vereins-/Utility-Treffpunkt',
                expectedBy: 'Vereinskollege oder Platzkontakt',
                visibleCue: 'Vereinskontakt am Vorfeld',
                vehicleRole: 'vehicle.car',
                personRole: 'person.ground_crew',
                equipmentRole: clubArrivalEquipmentRole(mission),
                narrativeHint: 'Am Ziel wartet ein Platz- oder Vereinskontakt an einem sicheren Vorfeldbereich.'
            };
        }
    }
    const id = String(profileId || passenger?.taskDomain || passenger?.roleProfile || '').toLowerCase();
    const text = [
        id,
        passenger?.role,
        passenger?.taskDomain,
        passenger?.roleProfile,
        paxText,
        cargoText,
        mission?.t,
        mission?.s
    ].filter(Boolean).join(' ').toLowerCase();
    if (!text.trim() || /freeflight|freiflug|kein\s+pax|0\s*pax|\bnone\b/.test(text)) {
        return { role: 'none' };
    }
    if (/training|fluglehrer|instruktor|instructor|uebung|übung|airwork|platzrunde/.test(text)) {
        return { role: 'none' };
    }
    if (/medical|medizin|notarzt|blut|notfall/.test(text)) {
        return {
            role: 'medical_handoff',
            roleLabel: 'medizinische Uebergabe',
            expectedBy: 'medizinisches Empfangsteam',
            visibleCue: 'Rettungswagen oder medizinisches Empfangsteam',
            vehicleRole: 'vehicle.emergency.medical',
            personRole: 'person.ground_crew',
            equipmentRole: 'cargo.medical_kit',
            narrativeHint: 'Am Ziel ist eine ruhige medizinische Uebergabe am Vorfeld geplant.'
        };
    }
    if (/cargo|fracht|logistik|kurier|labor|praezisionsoptik|schutzverpackung/.test(text)) {
        return {
            role: 'cargo_handoff',
            roleLabel: 'Frachtuebergabe',
            expectedBy: 'Frachtkontakt am Vorfeld',
            visibleCue: 'Fracht-Van oder Abholfahrzeug',
            vehicleRole: 'vehicle.van',
            personRole: 'person.ground_crew',
            equipmentRole: 'cargo.small_box',
            narrativeHint: 'Am Ziel wartet die Frachtuebergabe an einem sicheren Vorfeld- oder Parkingbereich.'
        };
    }
    if (/(^|[^a-zäöüß])(animal|animal_transport|tier|tiertransport|veterinaer|tierschutz|transportbox|ziege|reh|hirsch|möwe|moewe|gans|ente|enten|schwan|pferd|wildvogel|auffangstation)(?=$|[^a-zäöüß])/.test(text)) {
        const animalSpec = pickAnimalTransportSceneSpec(text);
        const handoffLabel = animalTransportBoxLabel(animalSpec);
        return {
            role: 'animal_handoff',
            roleLabel: 'Tiertransport-Uebergabe',
            expectedBy: 'Tierpflege- oder Vereinskontakt',
            visibleCue: `${handoffLabel} am Tierpflege-Van`,
            vehicleRole: 'vehicle.van',
            personRole: 'person.ground_crew',
            equipmentRole: 'cargo.animal_transport_box',
            animalSpec,
            narrativeHint: `Am Ziel ist eine stressarme Uebergabe fuer ${handoffLabel} am Vorfeld vorgesehen.`
        };
    }
    if (/private_outing|privater\s+ausflug|burger|flugplatzcaf|kaffee|kuchen|wellness|wandern|wanderung|familienbesuch|tagesausflug|staedtetrip|städtetrip|stadtetrip|spaziergang|wochenend/.test(text)) {
        return privateOutingAptArrivalRole();
    }
    if (/charter|business|vip|kundentermin|notartermin|projektleiter|unternehmensberater|rechtsanwalt|eventkoordinator|kongressreferent|servicetechniker/.test(text)) {
        return {
            role: 'charter_pickup',
            roleLabel: 'Charter-Abholung',
            expectedBy: 'Shuttle oder lokaler Empfangskontakt',
            visibleCue: 'kleines Shuttle- oder Abholfahrzeug',
            vehicleRole: 'vehicle.car',
            personRole: 'person.ground_crew',
            equipmentRole: '',
            narrativeHint: 'Am Ziel wartet die vorbereitete Abholung fuer den Chartergast an einem sicheren Vorfeldbereich.'
        };
    }
    if (/news|report|presse|tv|kamera|live/.test(text)) {
        return {
            role: 'media_pickup',
            roleLabel: 'Medien-Abholung',
            expectedBy: 'Redaktions- und Kamerateam',
            visibleCue: 'kleiner Medien-Van mit Kamerateam',
            vehicleRole: 'vehicle.van',
            personRole: 'person.ground_crew',
            equipmentRole: 'cargo.small_box',
            narrativeHint: 'Am Ziel wartet ein kleines Redaktions- und Kamerateam mit Medien-Van am Vorfeld.'
        };
    }
    if (/sightseeing|tour|guide|stadtfuehrer|stadtführer|gaeste|gäste/.test(text)) {
        return {
            role: 'tour_pickup',
            roleLabel: 'Tour-Abholung',
            expectedBy: 'lokaler Kontakt oder Shuttle',
            visibleCue: 'kleines Shuttle- oder Abholfahrzeug',
            vehicleRole: 'vehicle.car',
            personRole: 'person.ground_crew',
            equipmentRole: '',
            narrativeHint: 'Am Ziel ist ein lokaler Kontakt am Vorfeld als Treffpunkt vorgesehen.'
        };
    }
    return {
        role: 'club_meetup',
        roleLabel: 'Vereins-/Utility-Treffpunkt',
        expectedBy: 'Vereinskollege oder Platzkontakt',
        visibleCue: 'Vereinskontakt am Vorfeld',
        vehicleRole: 'vehicle.car',
        personRole: 'person.ground_crew',
        equipmentRole: clubArrivalEquipmentRole(mission),
        narrativeHint: 'Am Ziel wartet ein Platz- oder Vereinskontakt an einem sicheren Vorfeldbereich.'
    };
}
