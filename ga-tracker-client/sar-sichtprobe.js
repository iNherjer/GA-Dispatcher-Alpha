'use strict';
// Sichtprobe der SAR-Ziele im echten Sim (Anleitung: docs/SAR Sichtprobe.md).
//   node ga-tracker-client/sar-sichtprobe.js                  Fahrzeug, Person und Wrack voraus aufstellen
//   node ga-tracker-client/sar-sichtprobe.js --nur boot       ein Ziel (fahrzeug, person, wrack, boot)
//   Weitere Schalter: --erstes-nm 1.5  --abstand-nm 1  --modelle (nur Modellliste, nichts bleibt stehen)
// Prüft zuerst, welche Modelle der Rechner hat, und schreibt alles nach sar-sichtprobe-ergebnis.txt.
const fs = require('node:fs'), path = require('node:path');
const { GROUP, BASE_SIM_FALLBACK_TITLES, OWN_EQUIPMENT, definition } = require('../mission-sar-scene-core.js');

const ZIELE = { fahrzeug: 'road_vehicle', person: 'missing_hiker', wrack: 'missing_aircraft', boot: 'overdue_boat' };
const SETZEN_MS = 2500, LESEN_MS = 1500;
const warte = ms => new Promise(resolve => setTimeout(resolve, ms));
const versetzt = (p, kurs, m) => ({ lat: p.lat + m * Math.cos(kurs * Math.PI / 180) / 111320, lon: p.lon + m * Math.sin(kurs * Math.PI / 180) / (111320 * Math.cos(p.lat * Math.PI / 180)) });

// Dieselben Modelle wie in der Mission: eigene Figuren und Objekte, Hauptrolle des Merkmals, danach die bestätigte Grundausstattung.
function modelle(assets, merkmal) {
  const f = assets.targetSceneFeatures[merkmal], rolle = f.primaryRole || f.roles[0];
  const eigene = merkmal === 'small_equipment' ? Object.values(OWN_EQUIPMENT).flat()
    : merkmal === 'missing_person' ? (assets.personen || []).filter(p => p.source === 'pack' && ((p.uses || []).includes('patient') || p.look === 'outdoor')).map(p => p.title) : [];
  return [...new Set([...eigene, ...(assets.roles[rolle] || []), ...(BASE_SIM_FALLBACK_TITLES[merkmal] || [])])];
}
function ladeAssets() {
  const quelle = fs.readFileSync(path.join(__dirname, '../data/mission-scene-assets.js'), 'utf8'), fenster = {};
  new Function('window', 'globalThis', quelle)(fenster, fenster);
  new Function('window', 'globalThis', fs.readFileSync(path.join(__dirname, '../data/mission-person-assets.js'), 'utf8'))(fenster, fenster);
  return { ...fenster.MISSION_SCENE_ASSETS, personen: fenster.MISSION_PERSON_ASSETS?.figures };
}

function verbindung(handle, { InitPosition, SimConnectDataType, SimConnectPeriod }) {
  let nummer = 7000;
  const setzt = new Map(), liest = new Map();
  const VARS = [['PLANE LATITUDE', 'degrees'], ['PLANE LONGITUDE', 'degrees'], ['PLANE ALTITUDE', 'feet'], ['PLANE ALT ABOVE GROUND', 'feet'], ['PLANE HEADING DEGREES TRUE', 'degrees'], ['SIM ON GROUND', 'Bool']];
  for (const [name, einheit] of VARS) handle.addToDataDefinition(7000, name, einheit, SimConnectDataType.FLOAT64);
  handle.on('assignedObjectID', r => setzt.get(r.requestID)?.({ id: r.objectID }));
  handle.on('simObjectData', r => { const f = liest.get(r.requestID); if (f) { const [lat, lon, altFt, aglFt, hdg, boden] = VARS.map(() => r.data.readFloat64()); f({ lat, lon, altFt, aglFt, hdg, boden: boden === 1 }); } });
  handle.on('exception', r => { for (const f of [...setzt.values(), ...liest.values()]) if (f.sendId === r.sendId) f({ fehler: r.exceptionName || String(r.exception) }); });
  const frage = (offen, ms, senden) => new Promise(resolve => {
    const id = ++nummer, uhr = setTimeout(() => fertig({ fehler: 'keine Antwort' }), ms);
    const fertig = wert => { clearTimeout(uhr); offen.delete(id); resolve(wert); };
    offen.set(id, fertig);
    fertig.sendId = senden(id);
  });
  return {
    lies: objekt => frage(liest, LESEN_MS, id => handle.requestDataOnSimObject(id, 7000, objekt, SimConnectPeriod.ONCE, 0, 0, 0, 0)),
    setze: (titel, ort, flugzeug) => frage(setzt, SETZEN_MS, id => {
      const p = Object.assign(new InitPosition(), { latitude: ort.lat, longitude: ort.lon, altitude: ort.altFt, pitch: 0, bank: 0, heading: ort.hdg || 0, onGround: true, airspeed: 0 });
      return flugzeug ? handle.aICreateNonATCAircraft(titel, 'SAR', p, id) : handle.aICreateSimulatedObject(titel, p, id);
    }),
    entferne: objekt => handle.aIRemoveObject(objekt, ++nummer)
  };
}

async function sichtprobe(sim, { ziele, erstesNm = 1.5, abstandNm = 1, nurModelle = false, sage }) {
  const assets = ladeAssets(), eigen = await sim.lies(0);
  if (eigen.fehler) throw new Error(`Eigenes Flugzeug nicht lesbar: ${eigen.fehler}`);
  const grund = { lat: eigen.lat, lon: eigen.lon, altFt: eigen.altFt - eigen.aglFt }, vorhanden = {}, stehen = [];
  sage('Modelle auf diesem Rechner:');
  for (const merkmal of new Set(ziele.flatMap(z => [definition(ZIELE[z]).primary, ...GROUP[ZIELE[z]]]))) {
    vorhanden[merkmal] = [];
    for (const titel of modelle(assets, merkmal)) {
      const objekt = await sim.setze(titel, { ...versetzt(grund, eigen.hdg + 180, 400), altFt: grund.altFt }, merkmal === 'aircraft_wreck');
      if (objekt.id) { vorhanden[merkmal].push(titel); sim.entferne(objekt.id); }
      sage(`  ${objekt.id ? 'ja  ' : 'nein'} ${merkmal.padEnd(16)} ${titel}${objekt.fehler ? `  (${objekt.fehler})` : ''}`);
    }
  }
  if (nurModelle) return { vorhanden, stehen };
  for (const [i, ziel] of ziele.entries()) {
    const mitte = versetzt(grund, eigen.hdg, (erstesNm + i * abstandNm) * 1852), merkmale = [definition(ZIELE[ziel]).primary, ...GROUP[ZIELE[ziel]]];
    sage(`${ziel}: ${(erstesNm + i * abstandNm).toFixed(1)} NM voraus, ${mitte.lat.toFixed(5)}, ${mitte.lon.toFixed(5)}`);
    for (const [k, merkmal] of merkmale.entries()) {
      const titel = vorhanden[merkmal][0];
      if (!titel) { sage(`  ${merkmal}: kein Modell vorhanden`); continue; }
      const ort = { ...(k ? versetzt(mitte, (k - 1) * 135, 12) : mitte), altFt: grund.altFt, hdg: k * 70 };
      const objekt = await sim.setze(titel, ort, merkmal === 'aircraft_wreck');
      if (!objekt.id) { sage(`  ${merkmal}: ${titel} nicht gesetzt (${objekt.fehler})`); continue; }
      stehen.push(objekt.id);
      await warte(300);
      const w = await sim.lies(objekt.id);
      sage(`  ${merkmal}: ${titel} steht${w.fehler ? ', Höhe nicht lesbar' : `, Höhe ${Math.round(w.altFt)} ft, über Grund ${Math.round(w.aglFt)} ft, Bodenkontakt ${w.boden ? 'ja' : 'nein'}`}`);
    }
  }
  return { vorhanden, stehen };
}

async function main() {
  const args = process.argv.slice(2), wert = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
  const nurModelle = args.includes('--modelle'), nur = wert('--nur')?.split(',');
  const ziele = nur || (nurModelle ? Object.keys(ZIELE) : ['fahrzeug', 'person', 'wrack']);
  if (ziele.some(z => !ZIELE[z])) throw new Error(`Unbekanntes Ziel. Möglich: ${Object.keys(ZIELE).join(', ')}`);
  const simconnect = require('node-simconnect'), datei = path.join(process.cwd(), 'sar-sichtprobe-ergebnis.txt');
  const sage = zeile => { console.log(zeile); fs.appendFileSync(datei, zeile + '\n'); };
  const { handle } = await simconnect.open('GA-SAR-Sichtprobe', simconnect.Protocol.KittyHawk);
  const sim = verbindung(handle, simconnect);
  const { stehen } = await sichtprobe(sim, { ziele, nurModelle, erstesNm: Number(wert('--erstes-nm')) || 1.5, abstandNm: Number(wert('--abstand-nm')) || 1, sage });
  if (nurModelle) process.exit(0);
  console.log('\nZiele stehen. Jetzt losfliegen. Mit der Eingabetaste wird alles wieder entfernt.');
  process.stdin.once('data', async () => { for (const id of stehen) sim.entferne(id); await warte(800); process.exit(0); });
}

module.exports = { sichtprobe, verbindung, modelle, ladeAssets, ZIELE };
if (require.main === module) main().catch(error => { console.error(`Sichtprobe abgebrochen: ${error.message}`); process.exitCode = 1; });
