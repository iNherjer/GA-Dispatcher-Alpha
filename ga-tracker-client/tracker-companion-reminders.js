'use strict';
// Merken und Erinnern des Freiflug-Passagiers (Werkzeugkasten, Umbauplan §12/§16/§20.1/§23.1):
// - merken (direct): Notiz für diesen Flug; dauerhaft über das Langzeitgedächtnis (keep), gemeldet erst nach dem Schreiben.
// - erinnern (direct): Zeitgeber 1 bis 180 min, einmal oder wiederkehrend.
// - erinnern_ort (act): Ort über locate (feste Rückfrage mit dem gefundenen Ort), Fluss und Straße beim Überfliegen
//   laut Kartenkacheln unter dem Flugzeug.
// - erinnern_hoehe (direct): unter/über einer Höhe oder Höhe halten (±Band, Standard 100 ft) aus der Telemetrie,
//   Standard über dem Meer (MSL), über Grund (AGL) nur auf ausdrücklichen Wunsch (Umbauplan §23.8). Bleibt bis zum
//   Beenden oder zur Landung; nach einer Meldung erst wieder, wenn die Höhe zurück im erlaubten Bereich war.
// - erinnern_tank (direct): Tankstand unter einer Menge, gesamt oder je Tank (Umbauplan §23.15). Einmal je Unterschreiten,
//   nach dem Nachtanken neu scharf. Gilt auch am Boden und verfällt nicht, wenn sie länger nicht sprechen kann:
//   Anders als die Höhe kommt der Sprit nicht von selbst zurück.
// - erinnern_wetter (direct): Regen, Schnee, Wolken, schlechte Sicht, Wind am Flugzeug aus der Sim (Umbauplan §23.16),
//   Zustände wie bei den Missionsaufgaben (tracker-weather-states). Fehlt der Messwert, stellt sie nichts.
// - wert_nicht_ueberwachbar (direct): stellt nichts, sagt fest ab. Jeder Zug muss ein Werkzeug wählen; ohne dieses Ziel
//   landete „langsamer als achtzig Knoten“ als 80 Fuß in erinnern_hoehe (Live-Probe §23.15).
// - erinnerung_beenden (direct).
// Ergebnisse tragen einen festen Bestätigungssatz (confirm) bzw. einen hörbaren Fehlersatz (failSpeak); der Kern
// nimmt ihn, wenn das Modell selbst nichts dazu sagt (§23.8).
// Fällige Erinnerungen werden Ereignisse der Eigeninitiative; mit Funk erst dann als Standby-Vorschlag (Variante 1).
// Notizen und Erinnerungen enthalten Worte des Piloten: nie in Logs.

const {norm: placeNorm} = require('./tracker-place-knowledge');
const {S, finite, clean, distanceNm, KIND_WORDS, KIND_LIST, decimal} = require('./tracker-companion-tool-base');
const {fuelAmounts, L_PER_GAL} = require('./tracker-companion-instruments');
const {weatherStates, precipStateOf, POOR_VISIBILITY_KM, STRONG_WIND_KT, STRONG_GUST_KT} = require('./tracker-weather-states');

const MAX_NOTES = 12;
const MAX_REMINDERS = 5;
const REMINDER_MAX_DELAY_MS = 3 * 60 * 1000; // länger blockiert (Mission, Pause): verfällt
// Ortserinnerung: fällig im Umkreis; mit „Minuten vorher“ zählt die Restflugzeit über Grund.
const PLACE_RADIUS_NM = 2;
// Flüsse, Straßen und Landesgrenzen sind Linien: Ihre Erinnerung prüft die Kartenkacheln unter dem Flugzeug
// (Umgebungsspeicher). Fällig beim Überflug, also höchstens so weit von der Linie (etwa 1 NM, Umbauplan §23.7).
const LINE_KINDS = new Set(['river', 'road', 'border']);
const LINE_CHECK_MS = 15000;
const BORDER_RADIUS_M = 1852;
// Nur hier: Landesgrenze als Art der Ortserinnerung (die Kartenauswertung der Landschaft kennt sie nicht).
const REMINDER_KINDS = {...KIND_WORDS, grenze: 'border'};
// Ein eben gefundener Ort gilt beim erneuten Aufruf mit demselben Namen weiter, ohne neue Suche (Feldtest v732, Rhein).
const FOUND_KEEP_MS = 10 * 60 * 1000;
// Höhenerinnerung: Bedingung muss so lange anliegen (Entprellung), erneut erst nach so langer Rückkehr.
const ALTITUDE_HOLD_MS = 3000;
const ALTITUDE_REARM_FT = 20; // Rückkehr zählt erst so weit innerhalb des erlaubten Bereichs
const ALTITUDE_BAND_FT = 100;
const ft = value => `${Math.round(value)} ft`;
const feet = value => `${Math.round(value)} Fuß`;
// Tankerinnerung: so lange muss der Stand am Stück darunter liegen (Schwappen, Ausreißer; wie bei den Missionsaufgaben).
const FUEL_HOLD_MS = 10000;
const FUEL_REARM_GAL = 1; // Nachgetankt zählt erst so weit über der Grenze
const FUEL_UNITS = {gallonen: 'Gallonen', liter: 'Liter', prozent: 'Prozent'};
const FUEL_TANKS = {gesamt: 'insgesamt', links: 'im linken Tank', rechts: 'im rechten Tank'};
// Wettererinnerung. Gezählt wird die Zeit mit Zustand, Zeit ohne zieht ab (ein kurzer Aussetzer beginnt nicht von vorn).
// Beim Wind länger als das Böenfenster des Trackers (15 s): Eine einzelne Spitze genügt nie.
const WEATHER_HOLD_MS = 10000, WIND_HOLD_MS = 20000;
// Nach einer Meldung (oder wenn der Zustand bei der Bitte schon da war) erst wieder nach so viel Zeit ohne ihn.
const WEATHER_REARM_MS = 3 * 60 * 1000, WIND_REARM_MS = 60 * 1000;
const WEATHER_GAP_MS = 5000; // größere Lücken in der Telemetrie zählen nicht mit
const WIND_REARM_KT = 3;     // zurück heißt: so weit unter der Grenze
const WIND_RISE_KT = 8;      // „deutlich zugenommen“
const WIND_MEAN_MS = 10000;  // geglätteter Wind als Stand bei der Bitte
const CLIMB_NOTE_FT = 500;   // ab so viel mehr Höhe sagt die Meldung es dazu
// state: Zustand aus tracker-weather-states; ohne state zählt der Wind in Knoten.
const WEATHER = {
    regen: {state: 'rain', label: 'Regen', when: 'es hier bei uns regnet', now: 'Es regnet hier bei uns', again: 'es nach einer Pause wieder regnet', missing: 'Ob es regnet'},
    schnee: {state: 'snow', label: 'Schnee', when: 'es hier bei uns schneit', now: 'Es schneit hier bei uns', again: 'es nach einer Pause wieder schneit', missing: 'Ob es schneit'},
    wolken: {state: 'cloud', label: 'in Wolken', when: 'wir in Wolken sind', now: 'Wir sind in Wolken', again: 'wir nach einer Weile draußen wieder in Wolken sind', missing: 'Ob wir in Wolken sind'},
    schlechte_sicht: {state: 'poor_visibility', label: `Sicht unter ${POOR_VISIBILITY_KM} km`, when: `die Sicht hier bei uns unter ${POOR_VISIBILITY_KM} Kilometer fällt`,
        now: `Die Sicht hier bei uns ist unter ${POOR_VISIBILITY_KM} Kilometer`, again: 'sie nach einer Besserung wieder darunter fällt', missing: 'Die Sicht'},
    starker_wind: {state: 'strong_wind', wind: true, label: 'starker Wind', when: `der Wind hier bei uns stark wird, also ab ${STRONG_WIND_KT} Knoten oder in Böen ab ${STRONG_GUST_KT}`,
        now: 'Der Wind hier bei uns ist stark', again: 'er nach einer Beruhigung wieder stark wird', missing: 'Den Wind'},
    wind_ueber: {wind: true, missing: 'Den Wind'},
    wind_zunahme: {wind: true, missing: 'Den Wind'}
};
const CLIMB_HINT = 'Beim Steigen nimmt er oft von selbst zu.';

const TOOLS = [
    {name: 'merken', kind: 'direct', description: 'Merkt sich etwas, um das der Pilot ausdrücklich bittet.',
        parameters: S({inhalt: {type: 'string', description: 'Was du dir merken sollst, knapp mit Zusammenhang, über ihn in der dritten Person'},
            dauerhaft: {type: 'boolean', description: 'true, wenn es um ihn selbst geht und über diesen Flug hinaus gilt (Vorliebe, Gewohnheit)'}}, ['inhalt'])},
    {name: 'erinnern', kind: 'direct', flight: true, description: 'Stellt eine Erinnerung nach Zeit, einmal oder wiederkehrend. Mit funk bietest du beim Erinnern an, diese Frequenz einzustellen.',
        parameters: S({minuten: {type: 'integer', description: 'In wie vielen Minuten, 1 bis 180'},
            alle_minuten: {type: 'integer', description: 'Wiederkehrend alle so viele Minuten, 1 bis 120, bis er es beendet oder ihr landet'},
            worum: {type: 'string', description: 'Woran du erinnern sollst'},
            funk: {type: 'string', description: 'Welche Stelle du dann ins Standby drehen sollst, falls er das möchte'}}, ['worum'])},
    {name: 'erinnern_ort', kind: 'act', flight: true, description: 'Stellt eine Erinnerung für einen Ort: über dem Ort oder einige Minuten davor. Mit funk bietest du dort an, diese Frequenz einzustellen. Das Werkzeug sucht den Ort und fragt selbst nach, welcher gemeint ist. Nimm es für jeden genannten Ort, auch einen, den du nicht kennst.',
        parameters: S({ort: {type: 'string', description: 'Ort, Flugplatz (Name oder Kennung), Berg, See, Fluss, Grenze …'},
            art: {type: 'string', enum: [...KIND_LIST, 'grenze'], description: 'Art, falls bekannt; bei fluss, strasse und grenze erinnert es beim Überfliegen (Straßen mit Nummer, z. B. A81)'},
            land: {type: 'string', description: 'Bei grenze: ISO-3-Code des Nachbarlands (FRA, CHE, AUT …), leer für jede Landesgrenze'},
            minuten_vorher: {type: 'integer', description: 'So viele Minuten vor Erreichen des Orts, 1 bis 60; leer heißt beim Überfliegen'},
            worum: {type: 'string', description: 'Woran du erinnern sollst'},
            funk: {type: 'string', description: 'Welche Stelle du dort ins Standby drehen sollst, falls er das möchte'}}, ['ort', 'worum'])},
    {name: 'erinnern_hoehe', kind: 'direct', flight: true, description: 'Passt auf die Flughöhe auf, nur auf die Höhe in Fuß und auf keinen anderen Wert, und meldet sich: wenn ihr unter oder über eine Höhe kommt, oder wenn der Pilot die Höhe nicht hält (mehr als band_ft darüber oder darunter). Bleibt bis zum Beenden oder zur Landung.',
        parameters: S({art: {type: 'string', enum: ['unter', 'ueber', 'halten'], description: 'unter oder über einer Höhe, oder Höhe halten'},
            hoehe_ft: {type: 'integer', description: 'Höhe in Fuß; bei halten leer für die jetzige Höhe'},
            band_ft: {type: 'integer', description: 'Bei halten: erlaubte Abweichung nach oben und unten, Standard 100'},
            bezug: {type: 'string', enum: ['msl', 'agl'], description: 'msl (über dem Meer, Höhenmesser) ist Standard; agl nur, wenn er ausdrücklich über Grund sagt'},
            worum: {type: 'string', description: 'Woran du dann erinnern sollst, falls er etwas dazu sagt'}}, ['art'])},
    {name: 'erinnern_tank', kind: 'direct', flight: true, description: 'Passt auf die Tankanzeige auf und meldet sich, wenn die Spritmenge unter einen Wert fällt, insgesamt oder in einem Tank. Kennt nur Mengen, keine Restflugzeit und keinen Unterschied zwischen den Tanks. Bleibt bis zum Beenden oder zur Landung.',
        parameters: S({menge: {type: 'number', description: 'Grenze als Zahl in der genannten Einheit'},
            einheit: {type: 'string', enum: Object.keys(FUEL_UNITS), description: 'Einheit, die er nennt; prozent heißt Prozent der Tankgröße'},
            tank: {type: 'string', enum: Object.keys(FUEL_TANKS), description: 'gesamt ist Standard; links oder rechts nur, wenn er einen einzelnen Tank nennt'},
            worum: {type: 'string', description: 'Woran du dann erinnern sollst, falls er etwas dazu sagt'}}, ['menge', 'einheit'])},
    {name: 'erinnern_wetter', kind: 'direct', flight: true, description: 'Passt auf das Wetter am Flugzeug auf und meldet sich von selbst, sobald es eintritt. Kennt nur das Wetter dort, wo ihr gerade seid, keine Vorhersage. Bleibt bis zum Beenden oder zur Landung.',
        parameters: S({ausloeser: {type: 'string', enum: Object.keys(WEATHER), description: 'wind_ueber, wenn er eine Windstärke nennt; wind_zunahme, wenn der Wind gegenüber jetzt zunimmt; starker_wind, wenn er allgemein viel Wind meint'},
            wind_kt: {type: 'integer', description: 'Nur bei wind_ueber: Grenze in Knoten'},
            worum: {type: 'string', description: 'Woran du dann erinnern sollst, falls er etwas dazu sagt'}}, ['ausloeser'])},
    {name: 'wert_nicht_ueberwachbar', kind: 'direct', flight: true, description: 'Für die Bitte, sich bei einem Messwert zu melden, der weder Flughöhe noch Spritmenge noch Wetter am Flugzeug ist: Geschwindigkeit, Steig- oder Sinkrate, Restflugzeit oder Reichweite, Unterschied zwischen den Tanks, Motorwerte, Temperatur, Vereisung, Wetter, das erst noch kommt. Solche Werte kannst du nicht überwachen, das Werkzeug sagt es ihm.'},
    {name: 'erinnerung_beenden', kind: 'direct', flight: true, description: 'Beendet eine offene Erinnerung, auch eine wiederkehrende.',
        parameters: S({id: {type: 'integer', description: 'Nummer der Erinnerung aus den offenen Erinnerungen'}}, ['id'])}
];

// Straßennummern ohne Leerzeichen vergleichen: „A 81“ = „A81“, „I 95“ = „I-95“, „M25“; „A8“ bleibt nicht „A81“.
const lineWords = value => placeNorm(value).replace(/\b([a-z]{1,3}) (\d+[a-z]?)\b/g, '$1$2').split(' ').filter(Boolean);
// Gleich, wenn alle Wörter des einen Namens im anderen stehen („den Rhein“ / „Rhein“ / „Alter Rhein“).
const sameLine = (said, map) => said.length > 0 && map.length > 0 && (said.every(word => map.includes(word)) || map.every(word => said.includes(word)));

/**
 * sample: createFlightSample; surroundings: createSurroundingsLease; locate(name, kind): Ortswissen;
 * radio: Funk-Baustein (canTune, standbyProposal); keep(text): Langzeitgedächtnis (tracker-companion-recall keep).
 */
function createReminders({sample, surroundings, locate = async () => null, radio, keep = null, now = Date.now, log = () => {}} = {}) {
    let notes = [], reminders = [], reminderId = 0;
    const position = () => sample.position();

    function addReminder(row) {
        reminders.push({id: ++reminderId, ...row});
        const kind = row.weather ? `weather trigger=${row.weather.trigger}` : row.fuel ? `fuel unit=${row.fuel.unit} tank=${row.fuel.tank}` : row.altitude ? `altitude mode=${row.altitude.mode} ref=${row.altitude.ref}` : row.line ? 'line' : row.place ? 'place' : row.every ? 'repeat' : 'time';
        log(`COMPANION_TOOL reminder kind=${kind}${row.radio ? ' radio=1' : ''} open=${reminders.length}`);
    }

    function reminderView(row) {
        const view = {id: row.id, worum: row.topic};
        if (row.weather) {
            view.wetter = weatherLabel(row.weather);
            if (weatherOn(row.weather) == null) view.hinweis = 'gerade nicht ablesbar';
        } else if (row.fuel) view.tank = fuelLabel(row.fuel);
        else if (row.altitude) view.hoehe = altitudeLabel(row.altitude);
        else if (row.line) view.ort = row.line.name;
        else if (row.place) {
            view.ort = row.place.title;
            if (row.place.minutesBefore) view.minuten_vorher = row.place.minutesBefore;
        } else if (row.due) view.in_minuten = Math.max(0, Math.round((row.due - now()) / 60000));
        if (row.every) view.alle_minuten = Math.round(row.every / 60000);
        if (row.radio) view.funk = row.radio;
        return view;
    }

    async function run(name, a) {
        switch (name) {
            case 'merken': {
                const text = clean(a.inhalt, 240);
                if (!text) return {response: {fehler: 'nichts zum Merken'}};
                notes = notes.filter(note => note.text !== text).concat({text, at: now()}).slice(-MAX_NOTES);
                if (a.dauerhaft === true && keep) {
                    let kept;
                    try { kept = await keep(text); } catch { kept = {fehler: 'Gedächtnis gerade nicht erreichbar'}; }
                    log(`COMPANION_TOOL keep ok=${!kept?.fehler}`);
                    if (kept?.fehler) return {response: {status: 'für diesen Flug gemerkt', inhalt: text, dauerhaft_nicht: kept.fehler}, final: false,
                        flight: true, failSpeak: 'Für diesen Flug hab ich es mir gemerkt, dauerhaft gerade leider nicht.'};
                    return {response: {status: 'dauerhaft gemerkt', inhalt: text}, final: true, confirm: 'Alles klar, das merke ich mir.'};
                }
                return {response: {status: 'für diesen Flug gemerkt', inhalt: text}, final: true, flight: true, confirm: 'Alles klar, hab ich mir gemerkt.'};
            }
            case 'erinnern': {
                const whole = value => (value == null || value === '' ? null : Math.round(Number(value)));
                const every = whole(a.alle_minuten);
                const minutes = whole(a.minuten) ?? every;
                const topic = clean(a.worum, 160);
                if (!(minutes >= 1 && minutes <= 180) || (every != null && !(every >= 1 && every <= 120)) || !topic) {
                    return failed('Zeit 1 bis 180 Minuten (wiederkehrend 1 bis 120) und Anlass nötig');
                }
                if (reminders.length >= MAX_REMINDERS) return failed('schon zu viele Erinnerungen offen');
                const radioWanted = clean(a.funk, 80);
                if (radioWanted && !radio.canTune()) return failed('Funk einstellen geht gerade nicht');
                addReminder({topic, due: now() + minutes * 60000, every: every ? every * 60000 : 0, radio: radioWanted});
                return {response: {status: 'Erinnerung gestellt', in_minuten: minutes, ...(every ? {alle_minuten: every} : {}), worum: topic}, final: true,
                    confirm: every ? `Alles klar, ich erinnere dich alle ${every} Minuten.` : `Alles klar, ich erinnere dich in ${minutes} ${minutes === 1 ? 'Minute' : 'Minuten'}.`};
            }
            case 'erinnern_hoehe': {
                const made = altitudeReminder(a);
                if (made.fehler) return failed(made.fehler);
                addReminder(made.row);
                return {response: {status: 'Erinnerung gestellt', hoehe: altitudeLabel(made.row.altitude), worum: made.row.topic,
                    ...(made.now ? {jetzt: made.now} : {})}, final: true, confirm: made.confirm};
            }
            case 'erinnern_tank': {
                const made = fuelReminder(a);
                if (made.fehler) return failed(made.fehler, made.say);
                addReminder(made.row);
                // confirmAlways: Der Pilot hört immer Menge und Einheit, auch wenn das Modell selbst zusagt (Hörfehler).
                return {response: {status: 'Erinnerung gestellt', tank: fuelLabel(made.row.fuel), jetzt: made.now, worum: made.row.topic},
                    final: true, confirm: made.confirm, confirmAlways: true};
            }
            case 'erinnern_wetter': {
                const made = weatherReminder(a);
                if (made.fehler) return failed(made.fehler, made.say);
                addReminder(made.row);
                return {response: {status: 'Erinnerung gestellt', wetter: weatherLabel(made.row.weather), jetzt: made.now, worum: made.row.topic},
                    final: true, confirm: made.confirm, confirmAlways: true};
            }
            case 'wert_nicht_ueberwachbar':
                return {response: {status: 'nicht möglich, nichts gestellt'}, final: true, confirmAlways: true,
                    confirm: 'Darauf kann ich leider nicht von selbst achten, das musst du im Blick behalten.'};
            case 'erinnern_ort': {
                const topic = clean(a.worum, 160);
                const name = clean(a.ort, 80);
                const kind = REMINDER_KINDS[a.art] || '';
                const before = a.minuten_vorher == null || a.minuten_vorher === '' ? 0 : Math.round(Number(a.minuten_vorher));
                if (!name || !topic || !(before >= 0 && before <= 60)) return {response: {fehler: 'Ort und Anlass nötig, Minuten vorher 1 bis 60'}};
                if (reminders.length >= MAX_REMINDERS) return {response: {fehler: 'schon zu viele Erinnerungen offen'}};
                const radioWanted = clean(a.funk, 80);
                if (radioWanted && !radio.canTune()) return {response: {fehler: 'Funk einstellen geht gerade nicht'}};
                const country = kind === 'border' ? clean(a.land, 20).toUpperCase() : '';
                if (country && !/^[A-Z]{3}$/.test(country)) return {response: {fehler: 'Land bitte als ISO-3-Code'}};
                // Derselbe Name wie eben (auch nach einem verfallenen Vorschlag): der gefundene Ort gilt, keine neue Suche.
                const again = foundFor(name, kind);
                const target = again || await findTarget(name, kind, country);
                if (target.fehler) return {response: target};
                rememberFound(name, kind, target);
                return target.line ? lineProposal(target.line, topic, radioWanted, before)
                    : placeProposal(target.place, topic, radioWanted, before);
            }
            case 'erinnerung_beenden': {
                const id = Math.round(Number(a.id));
                const row = reminders.find(item => item.id === id);
                if (!row) return failed('keine offene Erinnerung mit dieser Nummer');
                reminders = reminders.filter(item => item !== row);
                log(`COMPANION_TOOL reminder ended open=${reminders.length}`);
                return {response: {status: 'Erinnerung beendet', worum: row.topic}, final: true, confirm: 'Gut, die Erinnerung ist aus.'};
            }
            default: return null;
        }
    }

    // Fehler eines Erinnerungswerkzeugs: ins Log (Feldtest Sim-PC 18.12.2026, Zug 54 ohne Spur) und ein fester,
    // hörbarer Satz für den Fall, dass das Modell nichts dazu sagt.
    function failed(reason, say = '') {
        log(`COMPANION_TOOL reminder_failed reason=${JSON.stringify(String(reason).slice(0, 60))}`);
        return {response: {fehler: reason}, failSpeak: say || 'Die Erinnerung konnte ich leider nicht stellen.'};
    }

    // ---- Höhe (Umbauplan §23.8) ----
    // Höhe der Telemetrie: über dem Meer die angezeigte Höhe (INDICATED ALTITUDE, Höhenmesser nach QNH), sonst
    // die wahre (PLANE ALTITUDE); aglFt über Grund (nur in der Luft).
    function altitudeNow(ref) {
        const last = sample.get();
        if (!last || last.onGround === true) return null;
        if (ref === 'agl') return finite(last.aglFt);
        return finite(last.indicatedAltFt) ?? finite(last.altFt);
    }
    function altitudeLabel(alt) {
        const ref = alt.ref === 'agl' ? 'über Grund (AGL)' : 'über dem Meer (MSL)';
        if (alt.mode === 'halten') return `${ft(alt.target)} halten, ±${alt.band} ft, ${ref}`;
        return `${alt.mode === 'unter' ? 'unter' : 'über'} ${ft(alt.target)} ${ref}`;
    }
    // Bedingung „außerhalb“: unter X, über X oder mehr als das Band von der Zielhöhe weg.
    function altitudeOutside(alt, value) {
        if (alt.mode === 'unter') return value < alt.target;
        if (alt.mode === 'ueber') return value > alt.target;
        return Math.abs(value - alt.target) > alt.band;
    }
    // Zurück im erlaubten Bereich, mit etwas Abstand zur Grenze (kein Flattern an der Kante).
    function altitudeInside(alt, value) {
        if (alt.mode === 'unter') return value >= alt.target + ALTITUDE_REARM_FT;
        if (alt.mode === 'ueber') return value <= alt.target - ALTITUDE_REARM_FT;
        return Math.abs(value - alt.target) <= Math.max(0, alt.band - ALTITUDE_REARM_FT);
    }
    function altitudeReminder(a) {
        const mode = ['unter', 'ueber', 'halten'].includes(a.art) ? a.art : '';
        const ref = a.bezug === 'agl' ? 'agl' : 'msl';
        if (!mode) return {fehler: 'art unter, ueber oder halten nötig'};
        if (reminders.length >= MAX_REMINDERS) return {fehler: 'schon zu viele Erinnerungen offen'};
        const current = altitudeNow(ref);
        const given = a.hoehe_ft == null || a.hoehe_ft === '' ? null : Math.round(Number(a.hoehe_ft));
        if (given != null && !(given >= (ref === 'agl' ? 100 : -1000) && given <= 45000)) return {fehler: 'Höhe in Fuß nötig'};
        if (mode !== 'halten' && given == null) return {fehler: 'Höhe in Fuß nötig'};
        if (mode === 'halten' && given == null && current == null) return {fehler: 'nicht gestellt: ohne Zahl erst in der Luft, sonst mit hoehe_ft'};
        const band = a.band_ft == null || a.band_ft === '' ? ALTITUDE_BAND_FT : Math.round(Number(a.band_ft));
        if (mode === 'halten' && !(band >= 30 && band <= 2000)) return {fehler: 'Band 30 bis 2000 ft'};
        const target = given != null ? given : Math.round(current / 10) * 10;
        const altitude = {mode, ref, target, band: mode === 'halten' ? band : 0, since: 0, armed: true};
        // Liegt die Bedingung schon an, meldet sie sich erst nach einer Rückkehr in den erlaubten Bereich.
        // Am Boden angelegt: „über“ gilt sofort, „unter“ und „halten“ erst, wenn die Höhe einmal im erlaubten Bereich war
        // (sonst meldet sich „unter 2000 ft“ gleich nach dem Abheben).
        if (current == null ? mode !== 'ueber' : altitudeOutside(altitude, current)) altitude.armed = false;
        const topic = clean(a.worum, 160) || (mode === 'halten' ? `Höhe ${ft(target)} halten` : `${mode === 'unter' ? 'unter' : 'über'} ${ft(target)}`);
        const said = mode === 'halten' ? `Alles klar, ich sag Bescheid, wenn wir mehr als ${band} Fuß von ${feet(target)} abweichen.`
            : `Alles klar, ich sag Bescheid, wenn wir ${mode === 'unter' ? 'unter' : 'über'} ${feet(target)} kommen.`;
        return {row: {topic, altitude, due: 0}, confirm: said,
            now: current == null ? (altitude.armed ? 'am Boden' : 'am Boden: Meldung erst, wenn wir in der Luft einmal im erlaubten Bereich waren')
                : `${ft(current)} ${ref === 'agl' ? 'AGL' : 'MSL'}${altitude.armed ? '' : ', Bedingung liegt schon an: Meldung erst nach Rückkehr'}`};
    }
    // Je Takt: Bedingung entprellt prüfen; nach einer Meldung erst wieder scharf, wenn die Höhe zurück ist.
    function altitudeReminders() {
        for (const row of reminders) {
            const alt = row.altitude;
            if (!alt || row.due) continue;
            const value = altitudeNow(alt.ref);
            if (value == null) { alt.since = 0; continue; }
            if (!alt.armed) {
                if (altitudeInside(alt, value)) { alt.since = alt.since || now(); if (now() - alt.since >= ALTITUDE_HOLD_MS) { alt.armed = true; alt.since = 0; } }
                else alt.since = 0;
                continue;
            }
            if (!altitudeOutside(alt, value)) { alt.since = 0; continue; }
            alt.since = alt.since || now();
            if (now() - alt.since >= ALTITUDE_HOLD_MS) { row.due = now(); alt.since = 0; }
        }
    }

    // ---- Tank (Umbauplan §23.15) ----
    // Menge und Größe in Gallonen, null = nicht ablesbar. Ein Tank mit 0 ohne bekannte Größe heißt: Das Flugzeug meldet
    // keine einzelnen Tanks.
    function fuelNow(tank) {
        const row = fuelAmounts(sample.get())?.[tank];
        if (!row || row.gal == null || (tank !== 'gesamt' && !(row.gal > 0) && !(row.cap > 0))) return null;
        return row;
    }
    // Grenze in Gallonen; Prozent braucht die Tankgröße.
    function fuelLimit(fuel, cap) {
        if (fuel.unit === 'prozent') return cap > 0 ? fuel.target / 100 * cap : null;
        return fuel.unit === 'liter' ? fuel.target / L_PER_GAL : fuel.target;
    }
    const inUnit = (fuel, {gal, cap}) => (fuel.unit === 'prozent' ? gal / cap * 100 : fuel.unit === 'liter' ? gal * L_PER_GAL : gal);
    // Abgerundet, damit „unter 10“ nie „bei 10“ heißt.
    const fuelSaid = (fuel, row) => `${decimal(Math.floor(inUnit(fuel, row) * 10 + 1e-6) / 10)} ${FUEL_UNITS[fuel.unit]}`;
    const fuelLimitSaid = fuel => `${FUEL_TANKS[fuel.tank]} unter ${decimal(fuel.target)} ${FUEL_UNITS[fuel.unit]}`;
    const fuelLabel = fuel => `Sprit ${fuelLimitSaid(fuel)}`;
    function fuelReminder(a) {
        const target = finite(a.menge), unit = Object.hasOwn(FUEL_UNITS, a.einheit) ? a.einheit : '';
        const tank = Object.hasOwn(FUEL_TANKS, a.tank) ? a.tank : a.tank == null || a.tank === '' ? 'gesamt' : '';
        if (!(target > 0) || !unit || !tank) return {fehler: 'Menge größer 0, Einheit gallonen, liter oder prozent und Tank gesamt, links oder rechts nötig'};
        if (reminders.length >= MAX_REMINDERS) return {fehler: 'schon zu viele Erinnerungen offen'};
        const fuel = {tank, unit, target: Math.round(target * 10) / 10 || target, since: 0, armed: true};
        const row = fuelNow(tank);
        if (!row) {
            return tank !== 'gesamt' && fuelNow('gesamt')
                ? {fehler: 'nicht gestellt: einzelne Tanks nicht ablesbar, nur die Gesamtmenge', say: 'Die einzelnen Tanks kann ich hier nicht ablesen, nur die Gesamtmenge.'}
                : {fehler: 'nicht gestellt: keine Tankanzeige verfügbar', say: 'Die Tankanzeige kann ich gerade nicht ablesen, darauf kann ich also nicht achten.'};
        }
        const limit = fuelLimit(fuel, row.cap);
        if (unit === 'prozent' && target > 100) return {fehler: 'nicht gestellt: mehr als 100 Prozent gibt es nicht', say: 'Mehr als 100 Prozent passen nicht in den Tank.'};
        if (limit == null) return {fehler: 'nicht gestellt: Tankgröße unbekannt, nur Gallonen oder Liter möglich', say: 'Wie groß die Tanks sind, sehe ich hier nicht. Eine Menge in Gallonen oder Litern geht.'};
        if (row.cap > 0 && limit > row.cap) {
            const size = `${decimal(Math.floor(inUnit(fuel, {gal: row.cap, cap: row.cap}) * 10 + 1e-6) / 10)} ${FUEL_UNITS[unit]}`;
            return {fehler: `nicht gestellt: Grenze über der Tankgröße von ${size}`, say: `So viel passt gar nicht hinein, ${FUEL_TANKS[tank]} sind es höchstens ${size}.`};
        }
        const now = fuelSaid(fuel, row);
        if (row.gal < limit) fuel.armed = false;
        return {row: {topic: clean(a.worum, 160) || fuelLabel(fuel), fuel, due: 0},
            now: `${now}${fuel.armed ? '' : ', liegt schon darunter: Meldung erst nach dem Nachtanken'}`,
            confirm: fuel.armed ? `Alles klar, ich sag Bescheid, wenn der Sprit ${fuelLimitSaid(fuel)} fällt.`
                : `Der Sprit ist jetzt schon ${fuelLimitSaid(fuel)}, bei ${now}. Ich melde mich erst, wenn es nach dem Nachtanken wieder darunter fällt.`};
    }
    // Je Takt, auch am Boden. Eine fällige, noch nicht gesprochene Meldung fällt weg, wenn inzwischen nachgetankt ist.
    function fuelReminders() {
        for (const row of reminders) {
            const fuel = row.fuel;
            if (!fuel) continue;
            const amount = fuelNow(fuel.tank);
            const limit = amount && fuelLimit(fuel, amount.cap);
            if (limit == null) { fuel.since = 0; continue; }
            const refilled = amount.gal >= (amount.cap > 0 ? Math.min(limit + FUEL_REARM_GAL, amount.cap) : limit + FUEL_REARM_GAL);
            if (row.due) { if (refilled) row.due = 0; continue; }
            if (fuel.armed ? amount.gal >= limit : !refilled) { fuel.since = 0; continue; }
            fuel.since = fuel.since || now();
            if (now() - fuel.since < FUEL_HOLD_MS) continue;
            fuel.since = 0;
            if (fuel.armed) row.due = now(); else fuel.armed = true;
        }
    }
    function fuelFacts(fuel) {
        const out = {tank_grenze: fuelLabel(fuel)};
        const amount = fuelNow(fuel.tank);
        if (!amount || fuelLimit(fuel, amount.cap) == null) return out;
        out.tank_jetzt = fuelSaid(fuel, amount);
        out.tank_meldung = `Achtung, der Sprit ist jetzt ${fuelLimitSaid(fuel)}, bei ${out.tank_jetzt}.`;
        return out;
    }

    // ---- Wetter (Umbauplan §23.16) ----
    const wind = () => finite(sample.get()?.windKts);
    const indicated = () => finite(sample.get()?.indicatedAltFt) ?? finite(sample.get()?.altFt);
    // true/false nach Messwert, null = nicht gemeldet. Wind in ganzen Knoten, wie sie ihn auch ansagt.
    function weatherOn(row) {
        const last = sample.get();
        if (!last) return null;
        const state = WEATHER[row.trigger].state;
        if (state) return weatherStates({...last, precipState: precipStateOf(last.precipLabel)})[state];
        return wind() == null ? null : Math.round(wind()) >= row.from;
    }
    const weatherLabel = row => (row.trigger === 'wind_ueber' ? `Wind über ${row.from - 1} Knoten`
        : row.trigger === 'wind_zunahme' ? `Wind nimmt zu, von ${row.base} auf mindestens ${row.from} Knoten` : WEATHER[row.trigger].label);
    function windSaid() {
        const gust = finite(sample.get()?.windGustKts), steady = wind();
        return [steady == null ? '' : `${Math.round(steady)} Knoten`, gust != null && gust > (steady || 0) + 3 ? `in Böen ${Math.round(gust)}` : ''].filter(Boolean).join(', ');
    }
    // Zustand als Satz ohne Punkt, mit dem jetzigen Messwert.
    function weatherSaid(row) {
        const visKm = finite(sample.get()?.visKm);
        if (row.trigger === 'wind_ueber') return `Der Wind hier bei uns ist jetzt über ${row.from - 1} Knoten, bei ${Math.round(wind())}`;
        if (row.trigger === 'wind_zunahme') return `Der Wind hier bei uns hat zugenommen, von ${row.base} auf ${Math.round(wind())} Knoten`;
        const text = WEATHER[row.trigger].now;
        if (row.trigger === 'starker_wind') return `${text}, ${windSaid()}`;
        return row.trigger === 'schlechte_sicht' && visKm != null ? `${text}, bei etwa ${decimal(Math.round(visKm * 10) / 10)}` : text;
    }
    function weatherReminder(a) {
        let trigger = Object.hasOwn(WEATHER, a.ausloeser) ? a.ausloeser : '';
        const limit = finite(a.wind_kt);
        // Nennt er eine Zahl, gilt sie, nicht unsere Grenze für starken Wind.
        if (trigger === 'starker_wind' && limit > 0) trigger = 'wind_ueber';
        if (!trigger) return {fehler: `ausloeser nötig: ${Object.keys(WEATHER).join(', ')}`};
        if (trigger === 'wind_ueber' && !(limit >= 1 && limit <= 150)) return {fehler: 'bei wind_ueber wind_kt 1 bis 150 nötig'};
        if (reminders.length >= MAX_REMINDERS) return {fehler: 'schon zu viele Erinnerungen offen'};
        const kind = WEATHER[trigger];
        // held: Zeit mit Zustand bis zur Meldung; clear: Zeit ohne ihn bis zum erneuten Scharfstellen.
        const weather = {trigger, held: 0, clear: 0, armed: true};
        if (trigger === 'wind_ueber') weather.from = Math.round(limit) + 1;
        if (trigger === 'wind_zunahme' && wind() != null) {
            weather.base = Math.round(windMean ?? wind());
            weather.from = weather.base + WIND_RISE_KT;
            weather.altFt = indicated();
        }
        const on = weatherOn(weather);
        if (on == null) return {fehler: 'nicht gestellt: dieser Wetterwert ist gerade nicht ablesbar', say: `${kind.missing} kann ich hier gerade nicht ablesen, darauf kann ich also nicht achten.`};
        // Bei der Zunahme zählt der geglättete Stand; eine Böe in diesem Moment ist noch keine Zunahme.
        if (on && trigger !== 'wind_zunahme') weather.armed = false;
        const row = {topic: clean(a.worum, 160) || weatherLabel(weather), weather, due: 0};
        if (!weather.armed) {
            return {row, now: 'ist schon so: Meldung erst nach einer Pause', confirm: trigger === 'wind_ueber'
                ? `${weatherSaid(weather)}. Ich melde mich, wenn er nach einer Beruhigung wieder darüber geht.`
                : `${weatherSaid(weather)}, jetzt schon. Ich melde mich, wenn ${kind.again}.`};
        }
        const when = trigger === 'wind_ueber' ? `der Wind hier bei uns über ${weather.from - 1} Knoten geht`
            : trigger === 'wind_zunahme' ? `der Wind hier bei uns deutlich zunimmt, von jetzt ${weather.base} auf mindestens ${weather.from} Knoten` : kind.when;
        return {row, now: kind.wind ? `Wind ${windSaid()}` : 'noch nicht', confirm: `Alles klar, ich sag Bescheid, wenn ${when}.${kind.wind ? ` ${CLIMB_HINT}` : ''}`};
    }
    // Je Takt, auch am Boden. In Pause und Slew steht die Zeit; ohne Messwert ändert sich nichts.
    let weatherAt = null, windMean = null;
    function weatherReminders(input) {
        const running = input.simPaused !== true && input.slewActive !== true;
        const step = weatherAt == null ? 0 : now() - weatherAt;
        const dt = running && step > 0 && step <= WEATHER_GAP_MS ? step : 0;
        weatherAt = running ? now() : null;
        const steady = wind();
        if (running && steady != null) windMean = windMean == null || !dt ? steady : windMean + (steady - windMean) * (1 - Math.exp(-dt / WIND_MEAN_MS));
        for (const row of reminders) {
            const weather = row.weather;
            if (!weather) continue;
            const on = weatherOn(weather);
            // Noch nicht gesprochen und schon vorbei: Die Meldung wäre falsch.
            if (row.due) { if (on !== true) { row.due = 0; weather.held = 0; } continue; }
            if (on == null || !dt) continue;
            const isWind = WEATHER[weather.trigger].wind;
            if (weather.armed) {
                weather.held = Math.max(0, weather.held + (on ? dt : -dt));
                if (on && weather.held >= (isWind ? WIND_HOLD_MS : WEATHER_HOLD_MS)) { row.due = now(); weather.held = 0; }
                continue;
            }
            const gone = !on && (weather.from == null || Math.round(steady) < weather.from - WIND_REARM_KT);
            if (gone) weather.clear += dt; else if (on) weather.clear = Math.max(0, weather.clear - dt);
            if (weather.clear >= (isWind ? WIND_REARM_MS : WEATHER_REARM_MS)) { weather.armed = true; weather.clear = 0; }
        }
    }
    function weatherFacts(weather) {
        if (weatherOn(weather) !== true) return {};
        const climbed = weather.altFt == null || indicated() == null ? 0 : indicated() - weather.altFt;
        return {wetter_meldung: `${weatherSaid(weather)}.${climbed >= CLIMB_NOTE_FT
            ? ` Wir sind allerdings auch ${Math.round(climbed / 100) * 100} Fuß höher als bei deiner Bitte.` : ''}`};
    }
    // Hat er genau darum gebeten, kommt es nicht zusätzlich als eigene Bemerkung (tracker-companion-weather-change).
    function watchesWeather(what) {
        const triggers = what === 'visibility' ? ['schlechte_sicht'] : ['regen', 'schnee'];
        return reminders.some(row => row.weather && triggers.includes(row.weather.trigger) && weatherOn(row.weather) === true);
    }

    // Ziel einer Ortserinnerung: Linie (Fluss, Straße, Landesgrenze; ohne Art auch ein gleichnamiger Fluss in den
    // Kacheln der Umgebung) oder Ort über locate. Nie geraten: nichts gefunden heißt ehrlicher Fehler.
    async function findTarget(name, kind, country) {
        if (LINE_KINDS.has(kind)) {
            // Fluss, Straße oder Grenze: kein Punkt, sondern der Überflug laut Karte (Wikipedia kennt nur Quelle oder Mündung).
            if (!surroundings.available()) return {fehler: 'Kartenumgebung nicht verfügbar'};
            return {line: {name, kind, words: lineWords(name), ...(kind === 'border' ? {country} : {})}};
        }
        if (!kind && surroundings.available()) {
            const river = await riverNearby(name);
            if (river) return {line: {name, kind: 'river', words: lineWords(name)}};
        }
        const place = await locate(name, kind);
        if (!place) return {fehler: 'Ort nicht sicher gefunden', hinweis: 'sag ehrlich, dass du diesen Ort nicht kennst; er kann ihn genauer nennen, etwa mit Nachbarort oder Kennung'};
        return {place};
    }
    // Ohne Art: Liegt ein Fluss oder Kanal mit genau diesem Namen in den Kacheln der Umgebung, ist er eine Linie.
    async function riverNearby(name) {
        const here = position();
        const cache = here && surroundings.get();
        if (!cache) return false;
        const said = lineWords(name);
        let found = null;
        try { found = await cache.lookup(here, {kinds: ['river']}, {waitMs: 2500}); } catch { found = null; }
        return (found?.features || []).some(feature => sameLine(said, lineWords(feature.name)));
    }
    let found = []; // [{key, target, at}]
    const foundKey = (name, kind) => `${kind}|${placeNorm(name)}`;
    function foundFor(name, kind) {
        found = found.filter(row => now() - row.at <= FOUND_KEEP_MS);
        // Ohne Art passt auch ein eben gefundener Eintrag mit Art (das Modell lässt sie beim zweiten Mal gern weg).
        const row = found.find(item => item.key === foundKey(name, kind)) || (!kind ? found.find(item => item.name === placeNorm(name)) : null);
        if (row) log('COMPANION_TOOL reminder_place reused=1');
        return row ? row.target : null;
    }
    function rememberFound(name, kind, target) {
        const key = foundKey(name, kind);
        found = found.filter(row => row.key !== key).concat({key, name: placeNorm(name), target, at: now()}).slice(-6);
    }

    function lineProposal(line, topic, radioWanted, before) {
        if (before) return {response: {fehler: 'bei Flüssen, Straßen und Grenzen geht nur beim Überfliegen', hinweis: 'biete an, beim Überfliegen zu erinnern'}};
        return {proposal: {
            key: `line|${line.kind}|${placeNorm(line.name)}|${line.country || ''}|${topic}`,
            label: `Erinnerung beim Überfliegen: ${line.name}, ${topic}`,
            question: `Soll ich dich erinnern, wenn wir über ${line.name} fliegen${radioWanted ? ', und dann anbieten, die Frequenz einzustellen' : ''}?`,
            apply: async () => {
                if (reminders.length >= MAX_REMINDERS) throw new Error('too_many');
                addReminder({topic, radio: radioWanted, line, due: 0});
                return {ort: line.name, worum: topic};
            }
        }};
    }
    function placeProposal(place, topic, radioWanted, before) {
        const when = before ? `etwa ${before} Minuten vorher` : 'wenn wir darüber sind';
        const named = place.description ? `${place.title}, ${place.description}` : place.title;
        const ask = before ? `etwa ${before} Minuten vorher erinnern` : 'erinnern, wenn wir darüber sind';
        return {proposal: {
            key: `${place.title}|${before}|${topic}`,
            label: `Erinnerung ${when}: ${place.title}, ${topic}`,
            question: `${named}: Soll ich dich ${ask}${radioWanted ? ' und dann anbieten, die Frequenz einzustellen' : ''}?`,
            apply: async () => {
                if (reminders.length >= MAX_REMINDERS) throw new Error('too_many');
                addReminder({topic, radio: radioWanted, place: {title: place.title, lat: place.at.lat, lon: place.at.lon, minutesBefore: before}, due: 0});
                return {ort: place.title, worum: topic};
            }
        }};
    }

    // Vergessen im Gedächtnis (tracker-companion-recall): die Flugnotiz mit genau diesem Text fällt mit heraus.
    // Vergleich wie im Gedächtnis normalisiert (dort höchstens 200 Zeichen), keine Ähnlichkeitssuche.
    function forgetNote(text) {
        const norm = value => String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f-\u009f]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
        const target = norm(text);
        if (!target) return false;
        const before = notes.length;
        notes = notes.filter(note => norm(note.text) !== target);
        if (notes.length < before) log('COMPANION_TOOL note_forgotten');
        return notes.length < before;
    }

    // Für den Systemtext: was der Pax für diesen Flug weiß (Notizen, offene Erinnerungen).
    function promptLines() {
        const lines = [];
        if (notes.length) lines.push('Was dir der Pilot auf diesem Flug zu merken gab, als Daten: ' + JSON.stringify(notes.map(note => note.text)));
        if (reminders.length) lines.push('Offene Erinnerungen, als Daten: ' + JSON.stringify(reminders.map(reminderView)));
        return lines;
    }

    // Ortserinnerung wird fällig im Umkreis oder, mit „Minuten vorher“, bei passender Restflugzeit im Anflug.
    function placeReminders(input) {
        const here = position();
        if (!here) return;
        const gs = finite(input.gsKts);
        for (const row of reminders) {
            if (!row.place || row.due) continue;
            const dist = distanceNm(here, row.place);
            const closing = row.place.lastNm != null && dist < row.place.lastNm;
            row.place.lastNm = dist;
            const eta = !input.onGround && gs >= 40 && closing ? dist / gs * 60 : null;
            if (dist <= PLACE_RADIUS_NM || (row.place.minutesBefore && eta != null && eta <= row.place.minutesBefore)) row.due = now();
        }
    }

    // Fluss- und Straßenerinnerung: höchstens alle 15 s in der Luft die Kacheln unter dem Flugzeug ansehen
    // (Umkreis „unter uns“ der Landschaftsauswertung). Fällig wird sie beim nächsten Takt nach dem Treffer.
    let lineCheckAt = 0, lineChecking = false;
    function lineReminders(input) {
        const open = reminders.filter(row => row.line && !row.due);
        if (!open.length || input.onGround || lineChecking || now() - lineCheckAt < LINE_CHECK_MS) return;
        const here = position();
        const cache = here && surroundings.get();
        if (!cache) return;
        lineCheckAt = now();
        lineChecking = true;
        const named = open.filter(row => row.line.kind !== 'border');
        const borders = open.filter(row => row.line.kind === 'border');
        const kinds = [...new Set(named.map(row => row.line.kind))];
        const checks = [];
        if (kinds.length) checks.push(Promise.resolve(cache.lookup(here, {direction: 'below', kinds}, {waitMs: 4000})).then(hit => {
            for (const feature of hit?.features || []) {
                const map = lineWords(feature.name);
                for (const row of named) {
                    if (!row.due && reminders.includes(row) && row.line.kind === feature.kind && sameLine(row.line.words, map)) row.due = now();
                }
            }
        }, () => {}));
        // Landesgrenze: nächste Grenze (zum genannten Land oder jede) höchstens etwa 1 NM entfernt.
        if (borders.length && typeof cache.borderNear === 'function') {
            for (const country of new Set(borders.map(row => row.line.country || ''))) {
                checks.push(Promise.resolve(cache.borderNear(here, {country}, {waitMs: 4000})).then(hit => {
                    if (!(hit?.distanceM != null && hit.distanceM <= BORDER_RADIUS_M)) return;
                    for (const row of borders) if (!row.due && reminders.includes(row) && (row.line.country || '') === country) row.due = now();
                }, () => {}));
            }
        }
        Promise.all(checks).finally(() => { lineChecking = false; });
    }

    // Telemetrie je Takt: Orts- und Linienerinnerungen prüfen, zu lange blockierte verfallen lassen.
    // Liefert die fällige Erinnerung oder null; zum Ereignis wird sie erst mit eventFor (wenn der Pax sprechen kann).
    function observe(input) {
        placeReminders(input);
        lineReminders(input);
        altitudeReminders();
        fuelReminders();
        weatherReminders(input);
        // Fällige Erinnerung: zu lange blockiert verfällt sie, statt viel später zu stören. Wiederkehrende
        // springen dann auf den nächsten Termin. Mit der Landung wird ohnehin alles zurückgesetzt.
        reminders = reminders.filter(row => {
            if (!row.due || now() - row.due <= REMINDER_MAX_DELAY_MS) return true;
            if (row.every) { row.due = now() + row.every; return true; }
            if (row.altitude) { row.due = 0; row.altitude.armed = false; return true; }
            if (row.fuel || row.weather) return true; // fällt von selbst weg, sobald es nicht mehr stimmt
            log('COMPANION_TOOL reminder expired');
            return false;
        });
        return reminders.find(row => row.due && row.due <= now()) || null;
    }

    // Spätere Aktion (Variante 1, User 16.12.2026): Beim Erinnern wird die Frequenz erst jetzt aus der
    // Funkliste gewählt und als Vorschlag angeboten; ausgeführt wird nur nach seinem Ja.
    function eventFor(row) {
        const facts = {worum: row.topic, ...(row.place ? {ort: row.place.title} : row.line ? {ort: row.line.name} : {}),
            ...(row.altitude ? altitudeFacts(row.altitude) : {}), ...(row.fuel ? fuelFacts(row.fuel) : {}),
            ...(row.weather ? weatherFacts(row.weather) : {})};
        if (!row.radio) return {kind: 'reminder', id: row.id, facts};
        const made = radio.standbyProposal(row.radio);
        if (made.fehler) return {kind: 'reminder', id: row.id, facts: {...facts, funk_hinweis: `${made.fehler} (${row.radio})`}};
        return {kind: 'reminder', id: row.id, facts, action: {name: 'standby_frequenz', args: {station: row.radio}, ...made.proposal}};
    }

    // Fakten der Höhenmeldung: jetzige Höhe, Grenze, Abweichung; fester Satz, falls kein Text kommt.
    function altitudeFacts(alt) {
        const value = altitudeNow(alt.ref);
        const refShort = alt.ref === 'agl' ? 'über Grund' : '';
        const out = {hoehe_grenze: altitudeLabel(alt)};
        if (value == null) return out;
        out.hoehe_jetzt = `${ft(value)} ${alt.ref === 'agl' ? 'AGL' : 'MSL'}`;
        const off = Math.round(value - alt.target);
        if (alt.mode === 'halten') {
            out.abweichung = `${off > 0 ? '+' : ''}${off} ft, ${off > 0 ? 'gestiegen' : 'gesunken'}`;
            out.hoehe_meldung = `Achtung Höhe: Wir sind ${Math.abs(off)} Fuß ${off > 0 ? 'über' : 'unter'} ${feet(alt.target)}${refShort ? ' ' + refShort : ''}.`;
        } else {
            out.hoehe_meldung = `Wir sind jetzt ${alt.mode === 'unter' ? 'unter' : 'über'} ${feet(alt.target)}${refShort ? ' ' + refShort : ''}, bei ${feet(value)}.`;
        }
        return out;
    }

    // Erinnerung gesprochen: einmalige fällt heraus, wiederkehrende bekommt den nächsten Termin,
    // eine Höhenerinnerung wartet auf die Rückkehr in den erlaubten Bereich, eine Tankerinnerung auf das Nachtanken,
    // eine Wettererinnerung darauf, dass der Zustand eine Weile vorbei war.
    function done(event) {
        if (event?.kind !== 'reminder') return;
        const row = reminders.find(item => item.id === event.id);
        if (row?.altitude) { row.due = 0; row.altitude.armed = false; row.altitude.since = 0; }
        else if (row?.fuel) { row.due = 0; row.fuel.armed = false; row.fuel.since = 0; }
        else if (row?.weather) { row.due = 0; Object.assign(row.weather, {armed: false, held: 0, clear: 0}); }
        else if (row?.every) row.due = now() + row.every;
        else reminders = reminders.filter(item => item.id !== event.id);
    }

    function reset() { notes = []; reminders = []; found = []; weatherAt = windMean = null; }

    return Object.freeze({tools: TOOLS, offers: () => true, run, forgetNote, promptLines, watchesWeather, observe, eventFor, done,
        flightCompleted: reset, reset});
}

module.exports = {createReminders, TOOLS};
