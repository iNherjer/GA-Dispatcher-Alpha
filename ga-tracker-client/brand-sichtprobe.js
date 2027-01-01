'use strict';
// Sichtprobe der Brandstellen im echten Sim (Anleitung: docs/Brandwache Sichtprobe.md).
//   node ga-tracker-client/brand-sichtprobe.js                 Fahrzeug, harmlose Stelle und drei Rauchstufen voraus
//   Weitere Schalter: --nm 8  --rauch VO_Smoke_R1_115_Black  --flammen VO_Fire_R1_150  --modelle (nur Modellliste)
// Benutzt dasselbe Szenenmodul wie der Tracker und schreibt alles nach brand-sichtprobe-ergebnis.txt.
const fs = require('node:fs'), path = require('node:path');
const { verbindung } = require('./sar-sichtprobe.js');
const { createFireSiteScene, TITLES } = require('./tracker-fire-site-scene.js');

const warte = ms => new Promise(resolve => setTimeout(resolve, ms));
const versetzt = (p, kurs, m) => ({ lat: p.lat + m * Math.cos(kurs * Math.PI / 180) / 111320, lon: p.lon + m * Math.sin(kurs * Math.PI / 180) / (111320 * Math.cos(p.lat * Math.PI / 180)) });
const nm = (a, b) => Math.hypot((b.lat - a.lat) * 60, (b.lon - a.lon) * 60 * Math.cos(a.lat * Math.PI / 180));
const STUFE = ['nichts', 'wenig Rauch', 'viel Rauch', 'Rauch mit Flammen'];
const WECHSEL = [1, 2, 3, 2, 1, 0];

// Wind am Flugzeug, für den Vergleich mit der Rauchrichtung. Eigene Nummern, damit `verbindung` ungestört bleibt.
function windleser(handle, { SimConnectDataType, SimConnectPeriod }) {
  let offen = null, nummer = 9000;
  handle.addToDataDefinition(7100, 'AMBIENT WIND DIRECTION', 'degrees', SimConnectDataType.FLOAT64);
  handle.addToDataDefinition(7100, 'AMBIENT WIND VELOCITY', 'knots', SimConnectDataType.FLOAT64);
  handle.on('simObjectData', r => { if (offen && r.requestID === offen.id) { offen.fertig({ aus: r.data.readFloat64(), kt: r.data.readFloat64() }); } });
  return () => new Promise(resolve => {
    const uhr = setTimeout(() => { offen = null; resolve(null); }, 1500), id = ++nummer;
    offen = { id, fertig: wert => { clearTimeout(uhr); offen = null; resolve(wert); } };
    handle.requestDataOnSimObject(id, 7100, 0, SimConnectPeriod.ONCE, 0, 0, 0, 0);
  });
}

function createProbe(sim, { sage, wind = async () => null, pause = warte, entfernungNm = 8, titel = TITLES }) {
  const stehen = new Map(); let nummer = 0, schritt = -1, auftrag = 0, wechselort = null;
  const lesen = async id => { const w = await sim.lies(id); if (w.fehler) throw new Error(w.fehler); return { lat: w.lat, lon: w.lon, altFt: w.altFt, aglFt: w.aglFt, onGround: w.boden, hdg: w.hdg }; };
  const szene = createFireSiteScene({ sleep: pause, titles: titel, log: zeile => sage(`    ${zeile}`), read: lesen,
    remove: object => { sim.entferne(object.objectId); return true; },
    spawn: async (plan, title) => {
      const objekt = await sim.setze(title, plan);
      if (!objekt.id) throw Object.assign(new Error(objekt.fehler), objekt.fehler === 'keine Antwort' ? { code: 'sim_no_response' } : {});
      return { objectId: objekt.id };
    } });

  const modelle = async () => {
    const eigen = await lesen(0), ort = { ...versetzt(eigen, eigen.hdg + 180, 400), altFt: eigen.altFt - eigen.aglFt };
    sage('Modelle auf diesem Rechner:');
    for (const [gruppe, liste] of Object.entries(titel)) for (const title of liste) {
      const objekt = await sim.setze(title, ort);
      if (objekt.id) sim.entferne(objekt.id);
      sage(`  ${objekt.id ? 'ja  ' : 'nein'} ${gruppe.padEnd(12)} ${title}${objekt.fehler ? `  (${objekt.fehler})` : ''}`);
    }
  };
  // Die Höhe am fernen Platz kommt aus einem kurz gesetzten Karton, weil hier keine Höhenkarte bereitsteht.
  const boden = async ort => {
    const eigen = await lesen(0), karton = await sim.setze('Cardboard', { ...ort, altFt: eigen.altFt - eigen.aglFt });
    if (!karton.id) return eigen.altFt - eigen.aglFt;
    await pause(1500);
    const wert = await sim.lies(karton.id);
    sim.entferne(karton.id);
    return wert.fehler ? eigen.altFt - eigen.aglFt : wert.altFt;
  };
  const setze = async (siteId, name, ort, kind, level, extra = {}) => {
    const altFt = stehen.get(siteId)?.altFt ?? await boden(ort);
    const antwort = await szene.request({ requestId: `probe-${++auftrag}`, siteId, kind, ...ort, altFt, level, ...extra });
    sage(`${antwort.status === 'built' ? 'STEHT  ' : 'FEHLT  '} ${name}: Stufe ${antwort.level} (${antwort.reason}), ${ort.lat.toFixed(5)}, ${ort.lon.toFixed(5)}, Grund ${Math.round(altFt)} ft`);
    if (szene.snapshot().some(s => s.siteId === siteId)) stehen.set(siteId, { ...ort, altFt, name }); else stehen.delete(siteId);
    return antwort;
  };
  const aufbau = async () => {
    const eigen = await lesen(0), voraus = (grad, weit) => versetzt(eigen, eigen.hdg + grad, weit * 1852);
    await setze('fahrzeug', 'Feuerwehrfahrzeug', voraus(0, 1.5), 'vehicle', 1, { hdg: (eigen.hdg + 90) % 360 });
    await setze('harmlos', 'Harmlose Stelle mit Person', voraus(0, 2.5), 'harmless', 1, { companion: 'person' });
    for (const [i, grad] of [-12, 0, 12].entries()) await setze(`stufe${i + 1}`, `Stufe ${i + 1}, ${STUFE[i + 1]}, ${['links', 'Mitte', 'rechts'][i]}`, voraus(grad, entfernungNm), 'fire', i + 1);
  };
  // Lage jetzt: Entfernung je Stelle, ob die Objekte noch lesbar sind, und wohin der Rauch ziehen müsste.
  const lage = async (anlass = 'Lage') => {
    const eigen = await lesen(0), w = await wind();
    sage(`${anlass}: ${Math.round(eigen.aglFt)} ft über Grund, ${w ? `Wind aus ${Math.round(w.aus)} Grad mit ${Math.round(w.kt)} kt, Rauch müsste nach ${Math.round(w.aus + 180) % 360} Grad ziehen` : 'Wind nicht lesbar'}`);
    for (const s of stehen.values()) sage(`  ${nm(eigen, s).toFixed(1)} NM  ${s.name}`);
  };
  // Liest alle Objekte erneut; was fehlt, wird ersetzt. Die FIRE_SITE_CHECK-Zeilen zeigen, was noch stand.
  const nachpruefen = async () => {
    sage('Nachprüfung:');
    for (const [siteId, s] of [...stehen]) {
      const alt = szene.snapshot().find(x => x.siteId === siteId); if (!alt) continue;
      await setze(siteId, s.name, { lat: alt.lat, lon: alt.lon }, alt.kind, alt.level, { hdg: alt.hdg, companion: alt.companion });
    }
  };
  const wechsel = async () => {
    if (schritt < 0) { const eigen = await lesen(0); nummer++; wechselort = versetzt(eigen, eigen.hdg, 2 * 1852); }
    schritt++;
    const stufe = WECHSEL[schritt];
    await setze(`wechsel${nummer}`, `Wechselstelle → ${STUFE[stufe]}`, wechselort, 'fire', stufe);
    if (schritt === WECHSEL.length - 1) schritt = -1;
  };
  const taste = async eingabe => {
    const t = String(eingabe).trim().toLowerCase();
    if (['1', '2', '3'].includes(t)) { const s = stehen.get(`stufe${t}`); sage(`GESEHEN Stufe ${t}${s ? ` aus ${nm(await lesen(0), s).toFixed(1)} NM` : ''}`); await lage(); }
    else if (t === 'h' || t === 'f') { const s = stehen.get(t === 'h' ? 'harmlos' : 'fahrzeug'); sage(`GESEHEN ${s ? `${s.name} aus ${nm(await lesen(0), s).toFixed(1)} NM` : 'steht nicht'}`); }
    else if (t === 'w') await wechsel();
    else if (t === 'p') await nachpruefen();
    else if (t === 'e') { sage(`Entfernt: ${szene.clear('probe-ende')} Objekte`); return 'ende'; }
    else await lage();
    return null;
  };
  return { modelle, aufbau, lage, taste, szene };
}

async function main() {
  const args = process.argv.slice(2), wert = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
  const simconnect = require('node-simconnect'), datei = path.join(process.cwd(), 'brand-sichtprobe-ergebnis.txt');
  const sage = zeile => { const text = `${new Date().toTimeString().slice(0, 8)} ${zeile}`; console.log(text); fs.appendFileSync(datei, text + '\n'); };
  const titel = { ...TITLES, ...(wert('--rauch') ? { smoke: [wert('--rauch')] } : {}), ...(wert('--flammen') ? { fire: [wert('--flammen')] } : {}) };
  const { handle } = await simconnect.open('GA-Brand-Sichtprobe', simconnect.Protocol.KittyHawk);
  const probe = createProbe(verbindung(handle, simconnect), { sage, wind: windleser(handle, simconnect), titel, entfernungNm: Number(wert('--nm')) || 8 });
  if (args.includes('--modelle')) { await probe.modelle(); process.exit(0); }
  await probe.aufbau();
  await probe.lage('Aufgebaut');
  console.log('\nLosfliegen. Eingaben (je mit Eingabetaste): 1 2 3 = Stufe gesehen, h = harmlose Stelle gesehen, f = Fahrzeug gesehen,\nw = nächster Stufenwechsel, p = alles nachprüfen, leer = Entfernungen und Wind, e = alles entfernen und beenden');
  let kette = Promise.resolve();
  require('node:readline').createInterface({ input: process.stdin }).on('line', zeile => {
    kette = kette.then(() => probe.taste(zeile)).then(async ergebnis => { if (ergebnis === 'ende') { await warte(800); process.exit(0); } })
      .catch(error => sage(`Fehler: ${error.message}`));
  });
}

module.exports = { createProbe };
if (require.main === module) main().catch(error => { console.error(`Sichtprobe abgebrochen: ${error.message}`); process.exitCode = 1; });
