'use strict';
// Platz-Orientierung am Boden, Stufe 1 = nur Diagnose (User 10.12.2026, docs/Pax Persona Roadmap.md
// „Platz-Orientierung am Boden“). Aus den OSM-Rollfelddaten der Kartenkacheln (Ebene aeroway) wird bestimmt,
// auf welcher Struktur das Flugzeug steht oder rollt (Piste, Rollweg, Vorfeld), und wo ein Abholpunkt relativ
// zum Flugzeug liegt (Entfernung, Uhrzeit-Richtung). Noch nichts davon geht in Pax-Texte.
// Keine Koordinaten und keine Namen von Personen im Log: nur Struktur, Bezeichnung (Rollweg/Piste) und Abstaende.

const R_M = 6371000;
// Grenzen fuer die Diagnose (werden nach den ersten Flugprotokollen kalibriert):
// Pisten sind meist nur als Mittellinie erfasst (Breite unbekannt), Rollwege immer als Linie.
const RUNWAY_HALF_WIDTH_M = 22;
const TAXIWAY_HALF_WIDTH_M = 15;

function finite(value) { const n = Number(value); return value != null && value !== '' && Number.isFinite(n) ? n : null; }
const rad = deg => deg * Math.PI / 180;

// Ebene Naeherung um einen Bezugspunkt (genau genug fuer einige Kilometer).
function toXY(origin, point) {
  return [rad(point.lon - origin.lon) * R_M * Math.cos(rad(origin.lat)), rad(point.lat - origin.lat) * R_M];
}

function segmentDistance(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

function lineDistance(p, line) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) best = Math.min(best, segmentDistance(p, line[i - 1], line[i]));
  return line.length === 1 ? Math.hypot(p[0] - line[0][0], p[1] - line[0][1]) : best;
}

function inRing(p, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

function cleanRef(value) { return String(value || '').replace(/[^A-Za-z0-9/ .-]/g, '').trim().slice(0, 12); }

// features: [{ cls, ref, type: 'line'|'polygon'|'point', parts: [[{lat,lon}...]], outer: [bool]|null }]
// Ergebnis: { kind: 'runway'|'taxiway'|'apron'|'none', ref, distM, runwayM, taxiwayM, apron, features }
function classify(features, position) {
  const lat = finite(position && position.lat), lon = finite(position && position.lon);
  if (lat === null || lon === null) return null;
  const origin = { lat, lon }, p = [0, 0];
  let runway = { distM: Infinity, ref: '' }, taxiway = { distM: Infinity, ref: '' }, apron = false, inRunwayArea = '';
  for (const feature of Array.isArray(features) ? features : []) {
    const parts = (feature.parts || []).map(part => part.map(point => toXY(origin, point)));
    if (feature.type === 'line') {
      for (const part of parts) {
        const d = lineDistance(p, part);
        if (feature.cls === 'runway' && d < runway.distM) runway = { distM: d, ref: cleanRef(feature.ref) };
        if (feature.cls === 'taxiway' && (d < taxiway.distM - 0.5 || (Math.abs(d - taxiway.distM) <= 0.5 && !taxiway.ref && feature.ref))) {
          taxiway = { distM: d, ref: cleanRef(feature.ref) };
        }
      }
    } else if (feature.type === 'polygon') {
      // Aussenringe zaehlen; ein Loch (innerer Ring) hebt die Flaeche wieder auf.
      let inside = false;
      parts.forEach((ring, index) => {
        if (!inRing(p, ring)) return;
        inside = feature.outer && feature.outer[index] === false ? false : true;
      });
      if (!inside) continue;
      if (feature.cls === 'apron') apron = true;
      if (feature.cls === 'runway') inRunwayArea = cleanRef(feature.ref) || inRunwayArea || '?';
      if (feature.cls === 'taxiway' && taxiway.distM > 0) taxiway = { distM: 0, ref: cleanRef(feature.ref) || taxiway.ref };
    }
  }
  let kind = 'none', ref = '', distM = null;
  if (inRunwayArea || runway.distM <= RUNWAY_HALF_WIDTH_M) {
    kind = 'runway'; ref = inRunwayArea && inRunwayArea !== '?' ? inRunwayArea : runway.ref; distM = inRunwayArea ? 0 : runway.distM;
  } else if (taxiway.distM <= TAXIWAY_HALF_WIDTH_M) {
    kind = 'taxiway'; ref = taxiway.ref; distM = taxiway.distM;
  } else if (apron) {
    kind = 'apron'; distM = 0;
  }
  const round = v => Number.isFinite(v) ? Math.round(v) : null;
  return { kind, ref, distM: round(distM), runwayM: round(runway.distM), taxiwayM: round(taxiway.distM), apron,
    features: Array.isArray(features) ? features.length : 0 };
}

// Lage eines Punkts relativ zum Flugzeug: Entfernung, Uhrzeit (12 = voraus) und grobe Seite.
function relative(position, hdg, point) {
  const lat = finite(position && position.lat), lon = finite(position && position.lon), heading = finite(hdg);
  const plat = finite(point && point.lat), plon = finite(point && point.lon);
  if (lat === null || lon === null || plat === null || plon === null) return null;
  const [x, y] = toXY({ lat, lon }, { lat: plat, lon: plon });
  const distM = Math.hypot(x, y);
  if (heading === null) return { distM: Math.round(distM), clock: null, side: '' };
  const bearing = (Math.atan2(x, y) * 180 / Math.PI + 360) % 360;
  const rel = (bearing - heading + 360) % 360;
  const clock = Math.round(rel / 30) % 12 || 12;
  const fore = rel <= 60 || rel >= 300 ? 'vorn' : rel >= 120 && rel <= 240 ? 'hinten' : '';
  const lr = rel >= 20 && rel <= 160 ? 'rechts' : rel >= 200 && rel <= 340 ? 'links' : '';
  return { distM: Math.round(distM), clock, side: [lr, fore].filter(Boolean).join('-') || 'voraus' };
}

// Weltpunkt aus Anker (lat/lon/hdg) und Versatz nach vorn/rechts (wie buildRelativePosition in tracker.js).
function offsetPoint(anchor, forwardM, rightM) {
  const lat = finite(anchor && anchor.lat), lon = finite(anchor && anchor.lon);
  if (lat === null || lon === null) return null;
  const h = rad(finite(anchor.hdg) || 0), f = finite(forwardM) || 0, r = finite(rightM) || 0;
  const north = f * Math.cos(h) - r * Math.sin(h), east = f * Math.sin(h) + r * Math.cos(h);
  return { lat: lat + north / R_M * 180 / Math.PI, lon: lon + east / (R_M * Math.cos(rad(lat))) * 180 / Math.PI };
}

// Abholpunkte aus dem Ausfuehrungsplan (Ankunftsszene, geplant) und aus aufgebauten Szenen (Weltposition beim Aufbau).
// Nur Fahrzeuge; die Art kommt aus role/kind, nie aus label (kann Namen enthalten).
function vehicleKind(item) {
  const role = String((item && item.role) || '').toLowerCase();
  const match = /^vehicle\.([a-z_]+)$/.exec(role);
  if (match) return match[1].slice(0, 16);
  const kind = String((item && item.kind) || '').toLowerCase();
  return /vehicle/.test(kind) ? kind.replace(/[^a-z_]/g, '').slice(0, 24) : '';
}

function pickupPoints({ plan, sceneObjects } = {}) {
  const points = [];
  for (const object of Array.isArray(sceneObjects) ? sceneObjects : []) {
    const kind = vehicleKind(object);
    if (!kind || finite(object.lat) === null || finite(object.lon) === null) continue;
    points.push({ src: 'scene', scene: String(object.sceneKind || '').replace(/[^a-z_]/gi, '').slice(0, 24), kind,
      lat: finite(object.lat), lon: finite(object.lon) });
  }
  const arrival = plan && plan.effects && plan.effects['scene.arrival'] && plan.effects['scene.arrival'].command;
  if (arrival && finite(arrival.lat) !== null && !points.some(point => point.scene === 'apt_arrival')) {
    const items = Array.isArray(arrival.items) ? arrival.items : [];
    const vehicle = items.find(item => vehicleKind(item));
    const at = vehicle ? offsetPoint(arrival, vehicle.forwardM, vehicle.rightM) : offsetPoint(arrival, 0, 0);
    if (at) points.push({ src: 'arrival_plan', scene: 'apt_arrival', kind: vehicle ? vehicleKind(vehicle) : 'anchor', ...at });
  }
  return points;
}

module.exports = { classify, relative, offsetPoint, pickupPoints, vehicleKind, RUNWAY_HALF_WIDTH_M, TAXIWAY_HALF_WIDTH_M };
