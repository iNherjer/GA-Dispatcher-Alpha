'use strict';
// Intercom Variante B (User 06.12.2026): Die freie Frage bekommt dieselben Daten wie die
// festen Menuefragen (Befinden, Ladung, Wetter) und den Blick des Pax auf den Verkehr.
// Die KI entscheidet selbst, was davon zur Aeusserung des Piloten passt; Stichwoerter
// lenken nichts mehr um. Hier entstehen nur die Datenzeilen, keine Anweisungen.

const comfortCore = require('./mission-comfort-core.js');
const queryCore = require('./mission-pax-query-core.js');

const text = (value, max = 400) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
const decimal = value => (Number.isFinite(Number(value)) ? String(Math.round(Number(value) * 100) / 100).replace('.', ',') : '?');

function wellbeingPool(comfortState, context = {}, feeling = '', beforeTakeoff = false) {
  // Vor dem Start gibt es noch keinen Flug zu bewerten (Feldtest 10.12.2026: „bei dem Geruckel“ am Boden).
  if (beforeTakeoff) return 'Befinden: Ihr steht noch am Boden, geflogen seid ihr noch nicht; wie sich der Flug anfuehlt, weisst du erst in der Luft.';
  const summary = comfortCore.evaluate(comfortState || null, null, context).summary || {};
  // Uebelkeit jetzt (tracker-pax-nausea-core, erholt sich) neben der Flugbewertung, die nie heilt.
  const now = text(feeling, 120);
  return `Befinden bisher: Stimmung ${summary.mood || 'unbekannt'}${now ? `; jetzt: ${now}` : ''}; Pilot-Events ${summary.pilotEvents ?? 0}, davon schwer ${summary.pilotSevere ?? 0}; `
    + `Wetter-Events ${summary.weatherEvents ?? 0}, davon schwer ${summary.weatherSevere ?? 0}; max G ${decimal(summary.maxG)}, `
    + `max Querlage ${Math.round(Number(summary.maxBankDeg) || 0)} Grad, max Sinken ${Math.round(Number(summary.maxDescentFpm) || 0)} ft/min. Turbulenzen, Boeen und Regen nicht dem Piloten anlasten; harte G-Last, steile Kurven oder starker Sinkflug darfst du humorvoll bewerten.`;
}

function cargoPool(context = {}, manifestItems = [], missingRequired = [], comfortState = null) {
  // POI ohne Passagier bleibt ohne Ladungsblock. Mit Passagier (Inspektion, SAR, Brandwache) gehoert die Ladung
  // dazu (Feldtest 10.12.2026: geladene Messprotokolle fehlten). Ausgaenge (hiddenMissionOutcome) liest dieser
  // Block nicht: nur Frachttext und Manifest (Gegenstand, Ladezustand, Zustand, Gewicht).
  if (context.isPoi === true && context.hasPassenger !== true) return '';
  const cargo = text(queryCore.cargoWithoutWeight(context.cargoText), 200);
  const missing = (Array.isArray(missingRequired) ? missingRequired : []).map(name => text(name, 80)).filter(Boolean).slice(0, 3);
  const lines = queryCore.cargoConditionLines(manifestItems);
  if (!cargo && !lines.length && !missing.length) return '';
  const summary = comfortCore.evaluate(comfortState || null, null, context).summary || {};
  const condition = lines.length ? lines.map(item => `${item.name}${item.required ? ' (Pflicht)' : ''}: ${item.condition}`).join('; ') : 'keine Einzelangaben';
  return `Ladung: ${cargo || 'siehe Zustand'}. Zustand je Gegenstand: ${condition}.`
    + `${missing.length ? ` Nicht an Bord, obwohl Pflicht: ${missing.join(', ')}.` : ''} Cargo-Risiko bisher ${summary.cargoRiskEvents ?? 0}.`;
}

// Blick aufs Ladungsmanifest (User 10.12.2026, Aktion check_manifest): die ganze Liste wie auf dem Blatt,
// auch Bordausruestung (Feuerloescher, Bordbuch, Chocks), je mit Pflicht/optional, Ladezustand, Zustand, Gewicht.
const LOAD_STATE = Object.freeze({ loaded: 'geladen', unloaded: 'ausgeladen', dropped: 'abgeworfen', lost: 'verloren' });
function manifestPool(manifestItems = []) {
  const items = (Array.isArray(manifestItems) ? manifestItems : [])
    .filter(item => item && String(item.itemType || '').toLowerCase() !== 'passenger').slice(0, 24);
  if (!items.length) return 'Ladungsmanifest: keine Ladung und keine Ausruestung eingetragen.';
  const lines = items.map(item => {
    const status = String(item.status || '').toLowerCase();
    const kind = item.persistentEquipment === true ? 'Bordausruestung' : item.required === true ? 'Pflicht' : 'optional';
    const health = Number(item.healthPct ?? 100);
    const condition = ['dropped', 'lost'].includes(status) ? '' : status === 'loaded' || status === 'unloaded'
      ? (!Number.isFinite(health) || health >= 95 ? 'unversehrt' : health >= 75 ? 'leichte Gebrauchsspuren' : health > 35 ? 'sichtbar beschaedigt' : 'schwer beschaedigt')
      : '';
    return [text(item.storyName || item.label || item.id || 'Gegenstand', 80), kind, LOAD_STATE[status] || 'nicht geladen', condition]
      .filter(Boolean).join(', ');
  });
  // Gewichte getrennt (Feldtest 10.12.2026: in jeder Zeile genannt, kam das Gewicht bei jeder Ladungsfrage mit).
  const weights = items.filter(item => Number(item.weightLbs) > 0)
    .map(item => `${text(item.storyName || item.label || item.id || 'Gegenstand', 80)} ${Math.max(1, Math.round(Number(item.weightLbs) * 0.4536))} kg`);
  return `Ladungsmanifest (${items.length} Eintraege): ${lines.join('; ')}.${weights.length ? `\nGewichte laut Manifest (nur, wenn er nach dem Gewicht fragt): ${weights.join('; ')}.` : ''}`;
}

// Wind, Sicht und Temperatur stehen schon in der LAGE der freien Frage; hier nur, was spuerbar ist.
function weatherPool(weatherLine = '', beforeTakeoff = false) {
  if (!weatherLine) return '';
  // Am Boden vor dem Start blickt der Pax voraus auf den Flug (User 10.12.2026), statt Geschaukel zu spueren.
  return beforeTakeoff ? `Wetter fuer den Flug (ihr steht noch am Boden, du blickst voraus): ${weatherLine}. Keine Schuld beim Piloten fuer Wetter.`
    : `Wetter spuerbar: ${weatherLine}. Keine Schuld beim Piloten fuer Wetter.`;
}

const RELATION = Object.freeze({ higher: 'hoeher als ihr', lower: 'tiefer als ihr', level: 'etwa auf eurer Hoehe', unknown: 'Hoehe unklar' });
function distanceWords(nm) {
  return nm < 1.2 ? 'ziemlich nah' : (nm < 3 ? 'in mittlerer Entfernung' : 'weit weg, nur ein Punkt');
}

// glance: Ergebnis von tracker-pax-traffic-spotter-core glance().
function trafficPool(glance) {
  if (!glance || glance.status === 'ground' || glance.status === 'unknown') return '';
  if (glance.status === 'cloud') return 'Verkehr: Ihr seid in Wolken, draussen siehst du gerade nichts.';
  const seen = Array.isArray(glance.seen) ? glance.seen : [];
  if (!seen.length) return 'Verkehr: Du hast gerade hinausgeschaut und siehst kein anderes Flugzeug.';
  return `Verkehr: Du hast gerade hinausgeschaut und siehst ${seen.map(item =>
    `ein Flugzeug auf ${item.clock} Uhr, ${RELATION[item.relation] || RELATION.unknown}, ${distanceWords(Number(item.distNm) || 5)}`).join('; ')}.`;
}

// Alle Datenzeilen fuer die freie Frage; leere Pakete fallen weg.
function build(input = {}) {
  const context = input.context || {};
  const flightData = input.flightData || {};
  const weatherLine = text(queryCore.weatherReactionLine(flightData), 200);
  const beforeTakeoff = input.state === 'boarding' || input.state === 'taxi_out';
  const pools = [
    context.hasPassenger === true ? wellbeingPool(input.comfortState, context, input.feeling, beforeTakeoff) : '',
    cargoPool(context, input.manifestItems, input.missingRequired, input.comfortState),
    weatherPool(weatherLine, beforeTakeoff),
    trafficPool(input.glance)
  ].filter(Boolean);
  return pools;
}

module.exports = { build, wellbeingPool, cargoPool, manifestPool, weatherPool, trafficPool };
