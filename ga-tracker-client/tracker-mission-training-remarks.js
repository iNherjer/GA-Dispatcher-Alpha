'use strict';
// Bemerkungen des Fluglehrers zwischen den Übungen (docs/Training Fluglehrer Plan.md §7c, Pakete T7 und T9).
// Eine Zeile je Situation, die wichtigste zuerst. Allein Messwerte lösen aus, die Sätze sind fest. Die gemeinsamen Regeln
// stehen nur in next(): nie in einer Übung, Sprechpause, Abstand zwischen zwei Bemerkungen, höchstens times je Flug und
// MAX zusammen. safety: zählt nicht zu MAX und wartet nicht auf den Abstand zu anderen Bemerkungen, nur auf den eigenen (againMs).
// ground: nur am Boden vor dem ersten Abheben, alle anderen nur in der Luft. still: der Satz liegt fertig auf dem PC und
// verfällt, wenn der Grund beim Sprechen nicht mehr besteht.
// Behauptet wird nur, was belegt ist. Ist ein Wert zweifelhaft, fragt der Lehrer; ist nur die Gefahr belegt, warnt er vor ihr.
// Fehlt ein Messwert, schweigt der Lehrer dazu. Die Grenzen sind Startwerte und bewusst vorsichtig.
const { distanceNm } = require('../mission-poi-task-core.js');
const approach = require('./tracker-mission-training-approach.js');
const { POOR_VISIBILITY_KM } = require('./tracker-weather-states.js');

const MAX = 5, GAP_MS = 60000, DATA_GAP_MS = 5000;
const ICE = { pct: 0.05, cleanPct: 0.01, maxTempC: 2 }, ICING = { tempC: [-20, 0] };
const CLEAR_MS = 60000, GOOD_VISIBILITY_KM = 10;
const LOW = { aglFt: 500, seenAglFt: 1000, levelFt: 150, fieldNm: 3, askedMs: 300000 };
const GUST = { kts: 20, briefSpreadKts: 4, aglFt: [500, 2500] };
const FINAL = { nm: 3, aglFt: [250, 500], dueAglFt: 150 };
const TAKEOFF = { ms: 180000, aglFt: [50, 1000] };
const GEAR = { nm: 3, aglFt: 1000, lowAglFt: 500 };
const STEEP = { nm: 3, aglFt: [100, 800], bankDeg: 35, dueAglFt: 50 };
const BRAKE = { gsKts: [3, 25] };
const TAXI = { gsKts: [25, 40] };
const LINEUP = { gsKts: 5, tailKts: 7, crossKts: 12 };
const FLAPS_OUT = { nm: 2, backNm: 0.2 }, FLAPS_IN = { nm: 2, aglFt: [300, 600] };
const STRAIGHT = { altFt: 80, hdgDeg: 6, aglFt: 1000 };
const CARB = { sinkFpm: -300, sinkMs: 15000, minAglFt: 1000, landingMs: 20000 };
const CARB_WHEN = { low_power: 'bevor du die Leistung zurücknimmst', descent: 'solange du mit wenig Leistung sinkst', landing: 'bevor du in den Sinkflug gehst' };
const CARB_CAUSE = { precipitation: 'es regnet oder schneit', cloud: 'ihr in Wolken seid', humid: 'die Luft feucht ist' };

const finite = value => typeof value === 'number' && Number.isFinite(value);
const between = (value, [low, high]) => finite(value) && value >= low && value <= high;
function toPlace(sample, place) {
    const lon = place?.lon ?? place?.lng;
    return [sample.lat, sample.lon, place?.lat, lon].every(finite) ? distanceNm(sample.lat, sample.lon, place.lat, lon) : null;
}
const iced = x => !!x.m.iceFree && finite(x.s.icePct) && x.s.icePct >= ICE.pct && finite(x.s.tempC) && x.s.tempC <= ICE.maxTempC;
const near = (x, nm) => x.homeward && x.toLanding !== null && x.toLanding <= nm;
const steep = s => finite(s?.bankDeg) && Math.abs(s.bankDeg) > STEEP.bankDeg;
const sinking = s => finite(s?.vsFpm) && s.vsFpm < -approach.SINK_FPM;

// when(x) liefert den Grund oder ''; er muss holdMs lang derselbe bleiben. x: {s Messwerte, m Gedächtnis, now, held, homeward, c, raw, ex, fromStart, toLanding}
const REMARKS = [
    // Kurz nach dem Abheben zählt allein die Überziehwarnung des Flugzeugs; eine Fahrt in Knoten ist je Muster verschieden.
    { id: 'speed', times: 2, safety: true, againMs: 15000, holdMs: 1000,
        when: x => (x.m.liftoffAt && x.now - x.m.liftoffAt <= TAKEOFF.ms && between(x.s.aglFt, TAKEOFF.aglFt) && x.s.stallState === true ? 'stall' : ''),
        still: s => s.stallState === true,
        text: () => 'Anstellwinkel reduzieren.',
        fact: () => 'Fahrt: Kurz nach dem Start hast du ihn gewarnt, weil die Überziehwarnung des Flugzeugs an war.' },
    // Kein Verlass auf die Landevorbereitung: Auch wer nach einer kurzen Runde sinkend zum Platz kommt, braucht das Fahrwerk.
    { id: 'gear', times: 2, safety: true, againMs: 15000, holdMs: 3000,
        when: x => ((near(x, GEAR.nm) || x.toLanding !== null && x.toLanding <= GEAR.nm && x.m.liftoffAt && x.now - x.m.liftoffAt > TAKEOFF.ms && x.s.vsFpm < -200)
            && finite(x.s.aglFt) && x.s.aglFt <= GEAR.aglFt && x.s.levers?.gearUp === true
            && (!x.m.said.gear || x.s.aglFt <= GEAR.lowAglFt) ? 'up' : ''),
        still: s => s.levers?.gearUp === true,
        text: () => 'Das Fahrwerk ist noch eingefahren.',
        fact: () => 'Fahrwerk: Im Anflug hast du ihn erinnert, weil das Fahrwerk noch eingefahren gemeldet wurde.' },
    { id: 'steep', times: 2, safety: true, againMs: 30000, holdMs: 2000,
        when: x => (near(x, STEEP.nm) && between(x.s.aglFt, STEEP.aglFt) && steep(x.s) ? 'steep' : ''),
        still: s => steep(s) && finite(s.aglFt) && s.aglFt >= STEEP.dueAglFt,
        text: () => 'Etwas weniger Querneigung.',
        fact: () => `Steile Kurve: Kurz vor der Landung hast du ihn darauf hingewiesen, weil die Querneigung über ${STEEP.bankDeg} Grad lag.` },
    { id: 'sink', times: 2, safety: true, againMs: GAP_MS, holdMs: approach.SINK_MS,
        when: x => (near(x, FINAL.nm) && between(x.s.aglFt, FINAL.aglFt) && sinking(x.s) ? 'final' : ''),
        still: s => sinking(s) && finite(s.aglFt) && s.aglFt >= FINAL.dueAglFt,
        text: () => 'Sinkrate etwas reduzieren.',
        fact: () => `Sinkrate: Im Endteil hast du ihn darauf hingewiesen, weil ihr mit mehr als ${approach.SINK_FPM} Fuß pro Minute gesunken seid.` },
    // Eis am Flugzeug gilt erst als belegt, wenn der Wert in diesem Flug vorher eisfrei war; sonst bleibt es bei der Gefahr (icing).
    { id: 'ice', times: 1, safety: true, holdMs: 20000,
        when: x => (iced(x) ? 'ice' : ''),
        text: () => 'Am Flugzeug setzt sich Eis an. Lass uns hier raus, am besten dorthin zurück, wo es frei war.',
        fact: () => 'Eisansatz: Du hast ihn gewarnt, weil der Simulator Eis am Flugzeug meldet. Ob und wie das Flugzeug enteist werden kann, steht im Flughandbuch.' },
    // Nur die Bedingungen: Frost und Wolke oder Niederschlag. Der Satz sagt, was passieren kann, nicht, dass Eis da ist.
    { id: 'icing', times: 1, safety: true, holdMs: 10000,
        when: x => (x.m.said.ice || iced(x) || !between(x.s.tempC, ICING.tempC) ? '' : x.s.precipActive === true ? 'precipitation' : x.s.inCloud === true ? 'cloud' : ''),
        text: cause => `Bei diesen Temperaturen kann sich ${cause === 'cloud' ? 'in Wolken' : 'im Niederschlag'} Eis am Flugzeug ansetzen. Schau auf die Tragflächen und halte uns einen Weg hinaus offen. Falls du eine Pitotheizung hast, schalte sie ein.`,
        fact: entry => `Vereisungsgefahr: Du hast ihn gewarnt, weil es null Grad oder kälter war und ihr ${entry.cause === 'cloud' ? 'in Wolken' : 'im Niederschlag'} wart. Das ist eine Gefahr aus den Bedingungen; ob dabei wirklich Eis entstanden ist, weißt du daraus nicht. Was das Flugzeug darf und welche Enteisung es hat, steht im Flughandbuch.` },
    // Meldet der Simulator Wolke und zugleich gute Sicht, ist eins davon falsch; dann fragt der Lehrer. 0 heißt: kein Wert (Menü).
    { id: 'weather', times: 1, holdMs: 15000,
        when: x => {
            const { s, m } = x;
            if (x.held('clear', s.inCloud === false, CLEAR_MS)) m.clear = true;
            if (s.inCloud === false && finite(s.visKm) && s.visKm >= GOOD_VISIBILITY_KM) m.goodVisibility = true;
            if (s.inCloud === true) return !m.clear || m.said.icing?.cause === 'cloud' ? '' : finite(s.visKm) && s.visKm >= GOOD_VISIBILITY_KM ? 'maybe' : 'cloud';
            return m.goodVisibility && finite(s.visKm) && s.visKm > 0 && s.visKm < POOR_VISIBILITY_KM ? 'visibility' : '';
        },
        text: cause => (cause === 'cloud' ? 'Wir sind in den Wolken. Achte auf deine Instrumente und such uns einen sicheren Weg hinaus.'
            : cause === 'maybe' ? 'Ich glaube, wir kommen in die Wolken. Siehst du noch genug nach draußen? Wenn nicht, such uns einen sicheren Weg hinaus.'
            : 'Die Sicht ist deutlich schlechter geworden. Überleg rechtzeitig, ob wir umkehren oder ausweichen.'),
        fact: entry => `Wetter: Du hast ihn darauf hingewiesen, weil ${entry.cause === 'cloud' ? 'ihr in Wolken geflogen seid' : entry.cause === 'maybe' ? 'es nach Wolken aussah; sicher bist du dir nicht' : `die gemeldete Sicht unter ${POOR_VISIBILITY_KM} km gefallen ist`}. Die Entscheidung trifft er.` },
    // Hat die Anzeige noch nie gewechselt, kann sie festhängen; dann fragt er nur.
    { id: 'brake', times: 1, ground: true, holdMs: 3000,
        when: x => (x.s.parkingBrake === true && between(x.s.gsKts, BRAKE.gsKts) ? x.s.levers?.brakeProven ? 'set' : 'ask' : ''),
        still: s => s.parkingBrake === true,
        text: cause => (cause === 'set' ? 'Die Parkbremse ist noch gesetzt.' : 'Ist die Parkbremse gelöst?'),
        fact: entry => `Parkbremse: Du hast ${entry.cause === 'set' ? 'ihn beim Rollen darauf hingewiesen, weil sie noch gesetzt gemeldet wurde' : 'beim Rollen nachgefragt; ob sie gesetzt war, weißt du nicht sicher'}.` },
    // Die 10 s trennen schnelles Rollen vom Startlauf: Der ist nach wenigen Sekunden aus diesem Bereich heraus.
    { id: 'taxi', times: 1, ground: true, holdMs: 10000,
        when: x => (x.s.onRunway === false && between(x.s.gsKts, TAXI.gsKts) ? 'taxi' : ''),
        text: () => 'Wir rollen ziemlich schnell. Nimm lieber etwas Tempo raus.',
        fact: () => `Rollen: Du hast ihn darauf hingewiesen, weil ihr abseits der Bahn länger schneller als ${TAXI.gsKts[0]} Knoten gerollt seid.` },
    { id: 'wind', times: 1, ground: true, holdMs: 3000,
        when: x => {
            const { s } = x;
            if (s.onRunway !== true || !finite(s.gsKts) || s.gsKts > LINEUP.gsKts || ![s.windKts, s.windDeg, s.hdg].every(finite)) return '';
            const angle = (s.windDeg - s.hdg) * Math.PI / 180;
            return -s.windKts * Math.cos(angle) >= LINEUP.tailKts ? 'tail' : Math.abs(s.windKts * Math.sin(angle)) >= LINEUP.crossKts ? 'cross' : '';
        },
        text: cause => (cause === 'tail' ? 'Wir haben hier ziemlich viel Rückenwind. Passt die Startrichtung?'
            : 'Der Wind kommt kräftig von der Seite. Stell dich beim Start darauf ein.'),
        fact: entry => `Wind beim Aufstellen: Du hast ihn auf viel ${entry.cause === 'tail' ? 'Rückenwind' : 'Seitenwind'} hingewiesen. Welche Grenze gilt, steht im Flughandbuch.` },
    // „Länger tief“ heißt: annähernd gleiche Höhe. Wer steigt oder zur Landung sinkt, verlässt das Band vorher.
    { id: 'low', times: 1, holdMs: 45000,
        when: x => {
            const { s, m } = x;
            if (finite(s.aglFt) && s.aglFt >= LOW.seenAglFt) m.high = true;
            const away = [x.fromStart, x.toLanding].every(nm => nm !== null && nm > LOW.fieldNm);
            const asked = x.c.heightAsk?.at != null && x.now - x.c.heightAsk.at < LOW.askedMs;
            if (!m.high || !away || asked || !finite(s.aglFt) || s.aglFt >= LOW.aglFt || !finite(s.altFt)) { m.lowAltFt = null; return ''; }
            if (m.lowAltFt === null || m.lowAltFt === undefined || Math.abs(s.altFt - m.lowAltFt) > LOW.levelFt) { m.lowAltFt = s.altFt; return ''; }
            return 'low';
        },
        text: () => 'Wir fliegen schon eine Weile ziemlich tief. Steig lieber etwas, dann haben wir mehr Reserve.',
        fact: () => `Höhe: Du hast ihn erinnert, weil ihr länger unter ${LOW.aglFt} Fuß über Grund wart, weit weg vom Start- und vom Landeplatz.` },
    // Nur auf dem Weg vom Platz weg: Wer umkehrt oder anfliegt, braucht die Klappen vielleicht.
    { id: 'flaps_out', times: 1, holdMs: 15000,
        when: x => {
            if (x.fromStart === null) return '';
            x.m.farthestNm = Math.max(x.m.farthestNm || 0, x.fromStart);
            return !x.homeward && x.m.liftoffAt && x.fromStart > FLAPS_OUT.nm && x.m.farthestNm - x.fromStart <= FLAPS_OUT.backNm
                && x.s.levers?.flaps === 'set' && x.s.levers.flapsProven ? 'set' : '';
        },
        text: () => 'Die Klappen sind noch gesetzt. Brauchst du sie noch?',
        fact: () => 'Klappen: Nach dem Start hast du ihn erinnert, weil sie weit weg vom Platz noch gesetzt waren.' },
    // Hat sich der Hebel noch nie bewegt, kann die Meldung falsch sein; dann behauptet der Lehrer nichts, sondern fragt nur.
    { id: 'flaps_in', times: 1, holdMs: 3000,
        when: x => (near(x, FLAPS_IN.nm) && between(x.s.aglFt, FLAPS_IN.aglFt) && x.s.levers?.flaps === 'up' ? x.s.levers.flapsProven ? 'up' : 'ask' : ''),
        text: cause => (cause === 'up' ? 'Die Klappen sind noch eingefahren. Soll das so bleiben?' : 'Hast du an die Klappen gedacht?'),
        fact: entry => `Klappen: Im Anflug hast du nachgefragt${entry.cause === 'up' ? ', weil sie noch eingefahren waren' : '; ob sie gesetzt sind, weißt du nicht sicher'}. Ohne Klappen zu landen kann Absicht sein; Stufen und Fahrt stehen im Flughandbuch.` },
    // Hat die Landevorbereitung die Böen schon genannt, folgt keine zweite Ansage. Böen misst der Tracker über 15 Sekunden,
    // deshalb braucht es mehr als eine Spitze.
    { id: 'gust', times: 1, holdMs: 20000,
        when: x => {
            const { s, m } = x;
            if (x.homeward && m.briefedGust === undefined) m.briefedGust = finite(s.windGustKts) && (!finite(s.windKts) || s.windGustKts - s.windKts >= GUST.briefSpreadKts);
            return x.homeward && !m.briefedGust && between(s.aglFt, GUST.aglFt) && finite(s.windGustKts) && s.windGustKts >= GUST.kts ? 'gust' : '';
        },
        text: () => 'Der Wind ist böig. Behalte im Anflug deine Fahrt gut im Blick und richte dich nach dem Flughandbuch.',
        fact: () => 'Böen: Du hast ihn vor der Landung darauf hingewiesen. Ob und wie viel Zuschlag auf die Anfluggeschwindigkeit gehört, steht im Flughandbuch; nenne keine Zahl.' },
    // Ob das Wetter danach ist, sagt sample.carbIcing (tracker-carb-icing.js); hier zählt, ob wenig Leistung oder ein Sinkflug ansteht.
    { id: 'carb', times: 1, holdMs: 0,
        when: x => {
            const { s, m, raw, ex } = x;
            if (!x.homeward) m.homeSince = null; else m.homeSince ??= x.now;
            const high = finite(s.aglFt) && s.aglFt > CARB.minAglFt;
            const descent = x.held('descent', high && finite(s.vsFpm) && s.vsFpm <= CARB.sinkFpm, CARB.sinkMs);
            const lowPower = ex && (ex.type === 'stall_recovery' || (ex.type === 'altitude_step_hold' && ex.direction === 'descent'))
                && raw.readyPrompted && !raw.ready && (!raw.requiredComplete || raw.optionalRequested);
            const when = descent ? 'descent' : x.homeward ? (high && x.now - m.homeSince >= CARB.landingMs ? 'landing' : '') : lowPower ? 'low_power' : '';
            return when && ['heat', 'ask'].includes(s.carbIcing?.heat) ? when : '';
        },
        text: (cause, s) => (s.carbIcing.heat === 'heat' ? `Bei diesem Wetter kann der Vergaser vereisen. Denk an die Vergaservorwärmung, ${CARB_WHEN[cause]}.`
            : `Bei diesem Wetter kann ein Vergaser vereisen. Hat dein Flugzeug eine Vergaservorwärmung? Dann denk daran, ${CARB_WHEN[cause]}.`),
        note: s => ({ heat: s.carbIcing.heat, weather: s.carbIcing.cause }),
        fact: entry => `Vergaservereisung: Du hast ihn daran erinnert, weil ${CARB_CAUSE[entry.weather] || 'das Wetter danach ist'} und die Temperatur dafür passt. ${entry.heat === 'heat'
            ? 'Das Flugzeug hat eine Vergaservorwärmung.' : 'Ob das Flugzeug eine Vergaservorwärmung hat, weißt du nicht; das sagt er dir. Einspritzmotoren brauchen keine.'} Wann und wie lange er sie zieht, steht im Flughandbuch.` },
    // Lob nur von Hand geflogen und nur, solange der Lehrer sich noch kaum gemeldet hat.
    { id: 'praise', times: 1, max: 2, holdMs: 240000,
        when: x => {
            const { s, m } = x, ref = m.straight;
            if (x.homeward || s.levers?.autopilot !== false || ![s.altFt, s.hdg, s.aglFt].every(finite) || s.aglFt < STRAIGHT.aglFt) { m.straight = null; return ''; }
            if (!ref || Math.abs(s.altFt - ref.altFt) > STRAIGHT.altFt || Math.abs((s.hdg - ref.hdg + 540) % 360 - 180) > STRAIGHT.hdgDeg) { m.straight = { altFt: s.altFt, hdg: s.hdg }; return ''; }
            return 'steady';
        },
        text: () => 'Kurs und Höhe hältst du richtig ruhig. Schön geflogen.',
        fact: () => 'Lob: Du hast ihn gelobt, weil er Kurs und Höhe mehrere Minuten von Hand gehalten hat.' }
];

function memory(state) { return state.coaching.remarks ||= { said: {}, since: {}, lastAt: null, sampleAt: null }; }
/** Der fällige Satz oder ''. resting: Der Lehrer hat gerade erst gesprochen. */
function next(recipe, state, sample, now, resting) {
    const m = memory(state), c = state.coaching, raw = state.checkpoint.procedureState.activeState, flight = state.flight || {};
    // In einer Übung gelten nur deren Ansagen; danach und nach einer Datenlücke beginnt jede Dauer neu.
    if (raw.active || (m.sampleAt !== null && now - m.sampleAt > DATA_GAP_MS)) { m.since = {}; m.lowAltFt = null; m.straight = null; }
    m.sampleAt = now;
    if (finite(sample.icePct) && sample.icePct >= 0 && sample.icePct < ICE.cleanPct) m.iceFree = true;
    if (raw.active) return '';
    const ground = sample.onGround === true;
    if (ground) m.wasOnGround = true;
    else if (m.wasOnGround && !m.liftoffAt && sample.onGround === false) m.liftoffAt = now;
    const held = (key, on, ms) => {
        if (!on) { delete m.since[key]; return false; }
        m.since[key] ??= now;
        return now - m.since[key] >= ms;
    };
    const route = recipe.voiceContext?.routeWaypoints || [];
    const x = { s: sample, m, c, raw, now, held, ex: recipe.trainingRecipe.exercises[raw.activeIndex],
        homeward: !!(flight.landingBriefDone || flight.aptLandingBriefDone), fromStart: toPlace(sample, route[0]), toLanding: toPlace(sample, route.at(-1)) };
    const others = REMARKS.reduce((sum, remark) => sum + (remark.safety ? 0 : m.said[remark.id]?.count || 0), 0);
    const open = remark => {
        const said = m.said[remark.id], count = said?.count || 0;
        if (count >= remark.times) return false;
        if (remark.safety) return !count || now - said.at >= remark.againMs;
        return others < (remark.max || MAX) && (m.lastAt === null || now - m.lastAt >= GAP_MS);
    };
    let due = null;
    for (const remark of REMARKS) {
        if (ground !== !!remark.ground || (ground && m.liftoffAt)) continue;
        const cause = remark.when(x), key = `${remark.id}:`;
        for (const old of Object.keys(m.since)) if (old.startsWith(key) && old !== key + cause) delete m.since[old];
        if (cause && held(key + cause, true, remark.holdMs) && !due && open(remark)) due = { remark, cause };
    }
    if (!due || resting) return '';
    const { remark, cause } = due;
    m.lastAt = now;
    m.said[remark.id] = { count: (m.said[remark.id]?.count || 0) + 1, cause, at: now, ...remark.note?.(sample) };
    if (remark.still) c.speech.watch = { kind: 'remark', key: remark.id };
    return remark.text(cause, sample);
}
/** Besteht der Grund für die vorbereitete Sofortansage noch? */
function holds(state, id) {
    const s = state.coaching?.sample, remark = REMARKS.find(item => item.id === id);
    return !!s && !!remark?.still && (s.onGround === true) === !!remark.ground && remark.still(s);
}
/** Was der Lehrer schon bemerkt hat, für Rückfragen im Gespräch. */
function facts(coaching) {
    const said = coaching?.remarks?.said || {};
    return REMARKS.filter(remark => said[remark.id]).map(remark => remark.fact(said[remark.id]));
}
module.exports = { REMARKS, next, holds, facts };
