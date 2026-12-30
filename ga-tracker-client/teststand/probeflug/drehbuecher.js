'use strict';
// Die festen Testflüge. Was am Ende gelten muss, steht in `erwartet`; Stufe, Hüpfer und Ablage jeder Landung rechnet der
// Prüfer selbst aus dem Drehbuch. Landungen, zu denen sie schweigen soll, tragen `still` mit dem Grund.
const {ROUTE} = require('../../fixtures/companion-remark-flight');
const EDTF = {lat: 48.0208, lon: 7.8342}, EDTL = {lat: 48.3693, lon: 7.8277};

const STARTEN = [['stand', {s: 20, motor: true}], ['rollen', {s: 40}], ['start']];
const SCHLUSS = [['ausrollen'], ['stand', {s: 30}]];
const frei = (abschnitte, extra) => ({flug: {ort: ROUTE[0], kurs: 120, abschnitte}, ...extra});
// Kurzer Hüpfer bis 1200 ft und wieder herunter.
const landung = (p, extra) => frei([...STARTEN, ['steigen', {hoehe: 1200}], ['reise', {s: 30, hoehe: 1200}], ['anflug'], ['landung', p], ...SCHLUSS], extra);
const RUNDE = [['start'], ['steigen', {hoehe: 1000}], ['platzrunde'], ['anflug']];
const reise = (s, unruhe) => [...STARTEN, ['steigen', {hoehe: 2500}], ['reise', {s, hoehe: 2500, strecke: ROUTE.slice(1), unruhe}]];
const mission = (unruhe, p, extra = {}, unterwegs = []) => ({mission: {start: EDTF, ziel: EDTL}, flug: {ort: EDTF, kurs: 0, abschnitte: [
    ['stand', {s: 20, motor: false}], ['melden', {typ: 'befehl', schritt: 'einsteigen'}], ['warte', {auf: 'einsteigen'}], ['stand', {s: 5, motor: true}],
    ['rollen'], ['start', {unruhe}], ['steigen', {hoehe: 2500, ziel: EDTL}], ...unterwegs, ['reise', {ziel: EDTL, bisM: 14000, hoehe: 2500}], ['anflug', {ziel: EDTL}],
    ['landung', p], ['ausrollen'], ['rollen', {ziel: EDTL}], ['stand', {s: 15}], ['stand', {s: 3, motor: false}],
    ['melden', {typ: 'befehl', schritt: 'aussteigen'}], ['warte', {auf: 'aussteigen'}]]}, erwartet: {verabschiedung: 1}, ...extra});
// Übungsflug mit einer Kursumkehr.
const uebung = (kurve, extra = {}) => ({mission: {training: true, start: EDTF, uebungen: [{id: 'turn1', type: 'turn_180', targetBankDeg: 30, stableSec: 1}]}, flug: {ort: EDTF, kurs: 0, abschnitte: [
    ['stand', {s: 20, motor: false}], ['melden', {typ: 'befehl', schritt: 'einsteigenTraining'}], ['warte', {auf: 'einsteigenTraining'}], ['stand', {s: 5, motor: true}],
    ['rollen'], ['start', {unruhe: 'ruhig'}], ['steigen', {hoehe: 2000, fpm: 1300}], ['reise', {s: 40, hoehe: 2000}], ['melden', {typ: 'befehl', schritt: 'uebung'}], ['reise', {s: 6, hoehe: 2000}],
    ...kurve, ['reise', {s: 40, hoehe: 2000}], ['anflug', {ziel: EDTF}],
    ['landung', {fpm: 160}], ['ausrollen'], ['rollen', {ziel: EDTF}], ['stand', {s: 15}], ['stand', {s: 3, motor: false}],
    ['melden', {typ: 'befehl', schritt: 'aussteigenTraining'}], ['warte', {auf: 'aussteigenTraining'}]]}, erwartet: {verabschiedung: 1}, ...extra});
// Suchflug: 10 NM Anflug, Kreise an `ort`, zurück zum Startplatz. Gesucht wird in 3000 ft; die Suche zählt nur bei ±600 ft.
const SUCHSTART = {lat: 48.12, lon: 8.5}, HAUPTPLATZ = {lat: 48.306, lon: 8.5}, ERSATZ1 = {lat: 48.292, lon: 8.5};
const suche = (sar, {ort = HAUPTPLATZ, kreise = 4, ...extra} = {}) => ({mission: {sar: true, start: SUCHSTART}, flug: {ort: SUCHSTART, kurs: 0, abschnitte: [
    ['stand', {s: 20, motor: false}], ['melden', {typ: 'befehl', schritt: 'einsteigenTraining'}], ['warte', {auf: 'einsteigenTraining'}], ['stand', {s: 5, motor: true}],
    ['rollen'], ['start', {unruhe: 'ruhig'}], ['steigen', {hoehe: 2500, ziel: ort}], ['reise', {ziel: ort, bisM: 300, hoehe: 2500}],
    ...Array.from({length: kreise}, () => ['kurve', {grad: 360, bank: 25}]), ['reise', {ziel: SUCHSTART, bisM: 9000, hoehe: 2500}], ['anflug', {ziel: SUCHSTART}],
    ['landung', {fpm: 160}], ['ausrollen'], ['rollen', {ziel: SUCHSTART}], ['stand', {s: 15}], ['stand', {s: 3, motor: false}],
    ['melden', {typ: 'befehl', schritt: 'aussteigenTraining'}], ['warte', {auf: 'aussteigenTraining'}]]}, erwartet: {verabschiedung: 1, sar}, ...extra});
// Freie Suche (v3), Sichtflug in 1500 ft über Grund. `imGebiet` sind die Abschnitte zwischen Anflug und Heimflug.
const tu = schritt => ['melden', {typ: 'befehl', schritt}], NACH = (lat, lon, bisM = 250) => ['reise', {ziel: {lat, lon}, bisM, hoehe: 1500, gs: 90}];
const freieSuche = (sar3, imGebiet, {ziel = true, anflug = [NACH(48.288, 8.5)], ...extra} = {}) => ({mission: {sar: true, frei: {ziel}, start: SUCHSTART}, flug: {ort: SUCHSTART, kurs: 0, abschnitte: [
    ['stand', {s: 20, motor: false}], tu('einsteigenTraining'), ['warte', {auf: 'einsteigenTraining'}], ['stand', {s: 5, motor: true}],
    ['rollen'], ['start', {unruhe: 'ruhig'}], ['steigen', {hoehe: 1500, ziel: HAUPTPLATZ}], tu('wohin'), ...anflug, ...imGebiet, ['reise', {ziel: SUCHSTART, bisM: 9000, hoehe: 1500}], ['anflug', {ziel: SUCHSTART}],
    ['landung', {fpm: 160}], ['ausrollen'], ['rollen', {ziel: SUCHSTART}], ['stand', {s: 15}], ['stand', {s: 3, motor: false}],
    tu('aussteigenTraining'), ['warte', {auf: 'aussteigenTraining'}]]}, erwartet: {verabschiedung: 1, sar3}, ...extra});
// Gespräch: je Eintrag Satz des Piloten, Werkzeug der nachgestellten KI und dessen Angaben; `SAGEN` spricht den nächsten Satz.
const SAGEN = ['melden', {typ: 'sprich'}], rede = zeilen => ({gespraech: zeilen.map(([satz, werkzeug, angaben]) => ({satz, werkzeug, angaben}))});
const SUCHLINIEN = [[48.318, 8.488], [48.318, 8.512], [48.282, 8.512], [48.282, 8.488], [48.3, 8.475], [48.3, 8.525]].map(p => NACH(...p));
const EMPFINDLICH = {traits: {anxiety: 8}, stomach: 9};

const FLUEGE = {
    'reise-ruhig': {text: 'Freiflug mit Maren, 30 min ruhiger Reiseflug', ...frei([...reise(1800), ['anflug'], ['landung', {fpm: 160, ablage: 3.8}], ...SCHLUSS], {erwartet: {bemerkungen: 1}})},
    'landung-weich': {text: 'sehr weich, 60 ft/min', ...landung({fpm: 60})},
    'landung-normal': {text: '160 ft/min, 3,8 m rechts auf 16 m Bahn', ...landung({fpm: 160, ablage: 3.8})},
    'landung-hart': {text: '560 ft/min', ...landung({fpm: 560})},
    'landung-huepfer': {text: '90 ft/min, 1,5 s Hüpfer, dann 260 ft/min', ...landung({fpm: 90, huepfer: {s: 1.5, fpm: 260}})},
    'landung-daneben': {text: '200 ft/min, 6 m links auf 16 m Bahn', ...landung({fpm: 200, ablage: -6})},
    'landung-bahn-unbekannt': {text: 'Platz ohne Bahndaten im Sim', ...landung({fpm: 200, ablage: 6, bahn: 'leer'})},
    'landung-bahn-stumm': {text: 'Sim beantwortet die Bahnabfrage nicht', ...landung({fpm: 200, ablage: 6, bahn: 'stumm'})},
    'platzrunden': {text: 'Landung, gleich noch eine, nach 16 min die dritte', ...frei([...STARTEN, ['steigen', {hoehe: 1200}], ['anflug'], ['landung', {fpm: 160}], ['ausrollen', {s: 5}],
        ...RUNDE, ['landung', {fpm: 420, ablage: 7}], ['ausrollen', {s: 5}], ['start'], ['steigen', {hoehe: 1400}], ['reise', {s: 960, hoehe: 1400}], ['anflug'], ['landung', {fpm: 60}], ...SCHLUSS])},
    'durchstarten': {text: 'Durchstarten in 60 ft, dann Aufsetzen und wieder los, dann Landung', ...frei([...STARTEN, ['steigen', {hoehe: 1000}], ['anflug'], ['durchstarten'], ['steigen', {hoehe: 1000}],
        ['platzrunde'], ['anflug'], ['landung', {fpm: 300, still: 'gleich wieder gestartet'}], ['durchstarten'], ['steigen', {hoehe: 1000}], ['platzrunde'], ['anflug'], ['landung', {fpm: 160}], ...SCHLUSS])},
    'manoever': {text: 'harte Manöver, empfindlicher Magen, Gespräch davor', maren: EMPFINDLICH, ...frei([...STARTEN, ['steigen', {hoehe: 3000}], ['reise', {s: 60, hoehe: 3000}],
        ['melden', {typ: 'sprich'}], ['reise', {s: 4, hoehe: 3000}], ['toben', {s: 150}], ['reise', {s: 240, hoehe: 3000, unruhe: 'ruhig'}], ['anflug'], ['landung', {fpm: 160}], ...SCHLUSS],
        {erwartet: {uebelkeit: true, angst: true, pilotAntwort: true}})},
    'unruhige-luft': {text: '20 min Böen, danach ruhig', maren: EMPFINDLICH, ...frei([...reise(1200, 'boeig'), ['reise', {s: 900, unruhe: 'ruhig'}], ['anflug'], ['landung', {fpm: 160}], ...SCHLUSS])},
    'mission-ruhig': {text: 'Passagier A nach B, ruhig', ...mission('normal', {fpm: 160, ablage: 3.8})},
    'mission-boeig': {text: 'Passagier A nach B, böig, harte Landung mit Hüpfer', ...mission('boeig', {fpm: 520, huepfer: {s: 1.5, fpm: 200}})},
    'mission-manoever': {text: 'Passagier A nach B, 90 s harte Manöver, danach ein steiler Sinkflug', ...mission('normal', {fpm: 160}, {}, [['toben', {s: 90}], ['sturz', {s: 20}]])},
    'training-frage': {text: 'Frage kurz vor dem Ausleiten, die Antwort läuft noch', langeAntwort: true, ...uebung([['kurve', {grad: 180, bank: 30, dabei: [[18, {typ: 'sprich'}]]}]], {ausleiten: 2})},
    'training-funk': {text: 'Pilot funkt, während „Gleich ausleiten“ fällig wird', ...uebung([['kurve', {grad: 180, bank: 30, dabei: [[23, {typ: 'funk', s: 4}]]}]], {ausleiten: 2})},
    'sar-suche': {text: 'Suchflug, Fundstelle steht am Hauptplatz', ...suche({platz: 'main', fund: true})},
    'sar-ersatzplatz': {text: 'Suchflug, erstes Modell fehlt, Hauptplatz falsch hoch: Ersatzplatz', szene: {fehlt: ['Suchwagen A'], schwebt: [{...HAUPTPLATZ, ft: 900}]}, ...suche({platz: 'spare-1', fund: true}, {ort: ERSATZ1})},
    'sar-ohne-ziel': {text: 'Suchflug, kein Modell vorhanden: still ohne Fund', szene: {fehlt: ['Suchwagen A', 'Suchwagen B']}, ...suche({platz: null, fund: false}, {kreise: 9})},
    'sar3-fund': {text: 'Freie Suche: Sichtung gemeldet, überflogen, bestätigt', ...freieSuche({ergebnis: 'contact_reported'}, [tu('sichtungVorn'), NACH(48.306, 8.5, 60), tu('drueber'), ['kurve', {grad: 360, bank: 25}], ['kurve', {grad: 360, bank: 25}]])},
    'sar3-verwechslung': {text: 'Freie Suche: erste Sichtung ist nichts, danach der echte Fund', ...freieSuche({ergebnis: 'contact_reported', stellen: 1}, [tu('sichtungVorn'), NACH(48.29, 8.488, 60), tu('drueber'), ['kurve', {grad: 180, bank: 25}], NACH(48.29, 8.488, 60), tu('drueber'), tu('wasFehlt'),
        NACH(48.3, 8.5), tu('sichtungVorn'), NACH(48.306, 8.5, 60), ['kurve', {grad: 360, bank: 25}], ['kurve', {grad: 360, bank: 25}]])},
    'sar3-ohne-ziel': {text: 'Freie Suche ohne Ziel: Suchlinien, dann beendet der Pilot', ...freieSuche({ergebnis: 'no_contact', grund: 'pilot'}, [...SUCHLINIEN, tu('beenden')], {ziel: false})},
    'sar3-stumm': {text: 'Freie Suche ohne Ziel, der Pilot sagt nichts und fliegt heim', ...freieSuche({ergebnis: 'no_contact', grund: 'left_area'}, SUCHLINIEN, {ziel: false})},
    'sar3-abbruch': {text: 'Freie Suche: Abbruch vor dem Gebiet', ...freieSuche({ergebnis: 'not_searched', grund: 'pilot'}, [tu('beenden')], {anflug: [NACH(48.2, 8.5)]})},
    'sar3-gespraech': {text: 'Freie Suche mit Sprache: falsche Meldung, Fund, Neuigkeiten auf dem Rückflug', ...rede([['Wo ist das Gebiet?'], ['Da vorn ist was.', 'sichtung_melden', {seite: 'voraus'}], ['Jetzt drüber.', 'stelle_markieren'], ['Gib das trotzdem durch.', 'stelle_melden'],
        ['Da vorn schon wieder.', 'sichtung_melden', {seite: 'voraus'}], ['Gibt es was Neues?']]), ...freieSuche({ergebnis: 'contact_reported', stellen: 1, gesprochen: 6, nachrichten: 1}, [SAGEN, NACH(48.29, 8.488, 60), SAGEN, ['kurve', {grad: 360, bank: 25}], SAGEN, NACH(48.3, 8.5),
        SAGEN, NACH(48.306, 8.5, 60), ['kurve', {grad: 360, bank: 25}], ['kurve', {grad: 360, bank: 25}], NACH(48.22, 8.5), SAGEN], {anflug: [NACH(48.2, 8.5), SAGEN, NACH(48.288, 8.5)]})},
    'sar3-gespraech-ende': {text: 'Freie Suche ohne Ziel mit Sprache: Sektor, Ausweichen, Beenden mit Rückfrage', ...rede([['Wir nehmen den Norden.', 'sektor_waehlen', {sektor: 'norden'}], ['Muss um die Wolke.', 'ausweichen', {an: true}], ['Wieder da.', 'ausweichen', {an: false}], ['Schluss für heute.', 'suche_beenden'], ['Ja, mach.', 'bestaetigen']]),
        ...freieSuche({ergebnis: 'no_contact', grund: 'pilot', gesprochen: 5}, [SAGEN, ...SUCHLINIEN.slice(0, 2), SAGEN, SUCHLINIEN[2], SAGEN, ...SUCHLINIEN.slice(3), SAGEN, ['kurve', {grad: 120, bank: 20}], SAGEN, NACH(48.25, 8.5)], {ziel: false})},
    'sar3-neustart': {text: 'Freie Suche: Tracker stürzt im Gebiet ab, danach Fund', neustart: {bei: 660, pause: 20}, ...freieSuche({ergebnis: 'contact_reported'}, [...SUCHLINIEN.slice(2, 5), NACH(48.306, 8.5, 60), tu('drueber'), ['kurve', {grad: 360, bank: 25}]])},
    'sar-neustart': {text: 'Suchflug, Tracker stürzt im Suchgebiet ab', neustart: {bei: 600, pause: 20}, ...suche({platz: 'main', fund: true}, {kreise: 6})},
    'luecke-lang': {text: '8 s ohne Pakete kurz vor dem Aufsetzen', ...frei([...STARTEN, ['steigen', {hoehe: 1200}], ['anflug', {luecke: 8}], ['landung', {fpm: 160, still: 'Datenlücke im Endanflug'}], ...SCHLUSS])},
    'luecke-kurz': {text: '3 s ohne Pakete kurz vor dem Aufsetzen', ...frei([...STARTEN, ['steigen', {hoehe: 1200}], ['anflug', {luecke: 3}], ['landung', {fpm: 160}], ...SCHLUSS])},
    'neustart-reiseflug': {text: 'Tracker stürzt im Reiseflug ab, 20 s später wieder da', neustart: {bei: 500, pause: 20}, ...frei([...reise(900), ['anflug'], ['landung', {fpm: 160}], ...SCHLUSS])},
    'neustart-mission': {text: 'Tracker stürzt mit Passagier an Bord ab', neustart: {bei: 500, pause: 20}, ...mission('normal', {fpm: 160})},
    'ki-aus': {text: 'KI-Dienst antwortet von 5 min an 15 min lang nicht', kiAus: [[300, 1200]], ...frei([...reise(1500), ['anflug'], ['landung', {fpm: 160}], ...SCHLUSS], {erwartet: {bemerkungen: 1}})}
};
// Langer Satz: viele Zufallsverläufe und lange Flüge.
const LANG = {
    'reise-3h': {text: '3 Stunden Reiseflug', ...frei([...reise(5400), ['reise', {s: 5400, strecke: [...ROUTE].reverse()}], ['anflug'], ['landung', {fpm: 160}], ...SCHLUSS], {erwartet: {bemerkungen: 4}})},
    'sturm': {text: '40 min starke Turbulenz', maren: EMPFINDLICH, ...frei([...reise(2400, 'sturm'), ['anflug', {unruhe: 'boeig'}], ['landung', {fpm: 380, ablage: 4}], ...SCHLUSS])}
};
for (let i = 2; i <= 6; i++) {
    LANG[`reise-ruhig-${i}`] = {...FLUEGE['reise-ruhig'], startwert: i};
    LANG[`unruhige-luft-${i}`] = {...FLUEGE['unruhige-luft'], startwert: i};
    LANG[`mission-boeig-${i}`] = {...FLUEGE['mission-boeig'], startwert: i};
}
for (const [i, fpm] of [30, 119, 121, 349, 351, 499, 501, 800].entries()) LANG[`landung-${fpm}`] = {text: `${fpm} ft/min, Zufall ${i + 1}`, startwert: i + 1, ...landung({fpm, ablage: i % 2 ? 0 : 3})};
module.exports = {FLUEGE, LANG};
