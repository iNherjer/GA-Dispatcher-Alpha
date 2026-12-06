'use strict';
// Pax-Ausguck (User 05.12.2026): Der Pax meldet von sich aus anderen Verkehr, den er sieht.
// - Sichtfeld: Der Pax sitzt rechts. Er sieht nach vorne und rechts, etwa 10 Uhr bis 4 Uhr
//   (relative Peilung -60 bis +120 Grad). Nach links (10 bis 11:30 Uhr) nur bedingt, nach
//   hinten links gar nicht.
// - Reichweite 5 NM, begrenzt durch die Sicht; in Wolken sieht er nichts.
// - Entdeckung je Sekunde mit einer Rate, die mit der Naehe steigt (5 NM ~ 2 min mittlere
//   Suchzeit, 2 NM ~ 30 s, unter 1 NM fast sofort). Grosser Hoehenunterschied erschwert es.
// - Bittet der Pilot ihn, den Luftraum zu beobachten, ist die Rate 10 Minuten lang dreifach.
// - Jeder Kontakt hoechstens einmal; zwischen zwei Meldungen mindestens 60 s (beim
//   Beobachten 30 s). Kontakte, vor denen gerade gewarnt wird, meldet er nicht nach.
// - Fragt der Pilot im Gespraech nach Verkehr, schaut der Pax gezielt hin (glance): Fuer jeden
//   Kontakt im Sichtfeld wird mit derselben Rate wie beim Beobachten fuer einige Sekunden
//   gewuerfelt. Er kann also etwas uebersehen, wie ein echter Mensch. Schon gemeldete Kontakte
//   im Sichtfeld kennt er sicher. Der Blick laeuft bei jeder freien Frage mit (die KI nutzt ihn nur,
//   wenn die Frage passt) und veraendert deshalb nichts am spaeteren Melden.
// Reine Berechnung; Zufall und Zeit kommen von aussen (Tests).

const RANGE_NM = 5;
const FOV_LEFT_DEG = -60;     // 10 Uhr
const FOV_RIGHT_DEG = 120;    // 4 Uhr
const LEFT_LIMITED_DEG = -15; // links von ~11:30 Uhr nur bedingt
const LEFT_FACTOR = 0.35;
const HIGH_ALT_DIFF_FT = 3000;
const HIGH_ALT_FACTOR = 0.15;
const WATCH_MS = 10 * 60 * 1000;
const WATCH_FACTOR = 3;
const COOLDOWN_MS = 60 * 1000;
const WATCH_COOLDOWN_MS = 30 * 1000;
const MAX_STEP_MS = 3000;
const GLANCE_SECONDS = 6;
// Mittlere Suchzeit in Sekunden ueber der Entfernung in NM (stueckweise linear).
const SEARCH_SECONDS = [[0.5, 3], [1, 8], [2, 30], [3.5, 70], [5, 120]];

const finite = value => (value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));

function searchSeconds(nm) {
  if (nm <= SEARCH_SECONDS[0][0]) return SEARCH_SECONDS[0][1];
  for (let i = 1; i < SEARCH_SECONDS.length; i++) {
    const [x0, y0] = SEARCH_SECONDS[i - 1], [x1, y1] = SEARCH_SECONDS[i];
    if (nm <= x1) return y0 + (y1 - y0) * (nm - x0) / (x1 - x0);
  }
  return SEARCH_SECONDS[SEARCH_SECONDS.length - 1][1];
}

function geometry(own, contact) {
  const lat1 = own.lat * Math.PI / 180, lat2 = contact.lat * Math.PI / 180;
  const dLat = lat2 - lat1, dLon = (contact.lon - own.lon) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  const nm = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 3440.065;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  const bearing = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  let rel = bearing - own.hdg;
  while (rel > 180) rel -= 360;
  while (rel <= -180) rel += 360;
  return { nm, rel };
}

function clockOf(rel) {
  const hour = Math.round(((rel % 360) + 360) % 360 / 30) % 12;
  return hour === 0 ? 12 : hour;
}

// Sichtbarkeitsfaktor 0..1 fuer die Richtung (0 = ausserhalb des Sichtfelds).
function directionFactor(rel) {
  if (rel < FOV_LEFT_DEG || rel > FOV_RIGHT_DEG) return 0;
  return rel < LEFT_LIMITED_DEG ? LEFT_FACTOR : 1;
}

function relationOf(altDiff) {
  return altDiff === null ? 'unknown' : (altDiff > 300 ? 'higher' : (altDiff < -300 ? 'lower' : 'level'));
}

// Sichtbare Kontakte mit Rate (1/s) je Kontakt; leer bei Boden, Wolke oder fehlender Position.
function visibleContacts(own = {}, contacts = []) {
  const lat = finite(own.lat), lon = finite(own.lon), hdg = finite(own.hdg), alt = finite(own.altFt);
  if (own.onGround === true || own.inCloud === true || lat === null || lon === null || hdg === null) return [];
  const vis = finite(own.visKm);
  const range = Math.min(RANGE_NM, vis === null ? RANGE_NM : vis / 1.852);
  const out = [];
  for (const contact of Array.isArray(contacts) ? contacts : []) {
    if (!contact || contact.id == null || contact.gnd === true) continue;
    const cLat = finite(contact.lat), cLon = finite(contact.lon);
    if (cLat === null || cLon === null) continue;
    const { nm, rel } = geometry({ lat, lon, hdg }, { lat: cLat, lon: cLon });
    if (!(nm <= range)) continue;
    const direction = directionFactor(rel);
    if (!direction) continue;
    const cAlt = finite(contact.alt);
    const altDiff = cAlt === null || alt === null ? null : cAlt - alt;
    const altFactor = altDiff !== null && Math.abs(altDiff) > HIGH_ALT_DIFF_FT ? HIGH_ALT_FACTOR : 1;
    out.push({ id: String(contact.id), nm, rel, altDiff, rate: (1 / searchSeconds(nm)) * direction * altFactor });
  }
  return out;
}

function createPaxTrafficSpotter(options = {}) {
  const random = typeof options.random === 'function' ? options.random : Math.random;
  let runId = '', seen = new Set(), lastReportAt = -Infinity, watchUntil = -Infinity, lastT = null;

  function forRun(id) {
    const key = String(id || '');
    if (key !== runId) { runId = key; seen = new Set(); lastReportAt = -Infinity; watchUntil = -Infinity; lastT = null; }
  }
  function watch(id, t) { forRun(id); watchUntil = t + WATCH_MS; }
  function watching(id, t) { forRun(id); return t < watchUntil; }

  // input: { runId, t, own: { lat, lon, altFt, hdg, onGround, inCloud, visKm }, contacts: [{ id, lat, lon, alt, gnd }],
  //          alerting: [id], ready: bool }
  // Ergebnis: Sichtung { id, clock, relDeg, distNm, altDiffFt, relation, watching } oder null.
  function observe(input = {}) {
    forRun(input.runId);
    const t = finite(input.t);
    if (t === null) return null;
    const dtMs = lastT === null || t <= lastT ? 0 : Math.min(MAX_STEP_MS, t - lastT);
    lastT = t;
    const own = input.own || {};
    const contacts = Array.isArray(input.contacts) ? input.contacts : [];
    // Kontakte mit laufender Verkehrswarnung gelten als bekannt: der Pax wiederholt sie nicht.
    for (const id of Array.isArray(input.alerting) ? input.alerting : []) seen.add(String(id));
    if (input.ready !== true || dtMs <= 0) return null;
    const isWatching = t < watchUntil;
    if (t - lastReportAt < (isWatching ? WATCH_COOLDOWN_MS : COOLDOWN_MS)) return null;
    let best = null;
    for (const c of visibleContacts(own, contacts)) {
      if (seen.has(c.id)) continue;
      const rate = c.rate * (isWatching ? WATCH_FACTOR : 1);
      const chance = 1 - Math.exp(-rate * dtMs / 1000);
      if (random() < chance && (!best || c.nm < best.distNm)) {
        best = { id: c.id, clock: clockOf(c.rel), relDeg: Math.round(c.rel), distNm: Math.round(c.nm * 10) / 10,
          altDiffFt: c.altDiff === null ? null : Math.round(c.altDiff), relation: relationOf(c.altDiff), watching: isWatching };
      }
    }
    if (!best) return null;
    seen.add(best.id);
    lastReportAt = t;
    return best;
  }

  // Gezielter Blick auf Frage des Piloten: { status, seen: [{ clock, relation, distNm }] }.
  // status: 'looked' | 'ground' | 'cloud' | 'unknown' (keine Position).
  function glance(input = {}) {
    forRun(input.runId);
    const own = input.own || {};
    if (own.onGround === true) return { status: 'ground', seen: [] };
    if (own.inCloud === true) return { status: 'cloud', seen: [] };
    if (finite(own.lat) === null || finite(own.lon) === null || finite(own.hdg) === null) return { status: 'unknown', seen: [] };
    const seenNow = [];
    for (const c of visibleContacts(own, input.contacts)) {
      const known = seen.has(c.id);
      if (!known && !(random() < 1 - Math.exp(-c.rate * WATCH_FACTOR * GLANCE_SECONDS))) continue;
      seenNow.push({ clock: clockOf(c.rel), relation: relationOf(c.altDiff), distNm: Math.round(c.nm * 10) / 10 });
    }
    seenNow.sort((a, b) => a.distNm - b.distNm);
    return { status: 'looked', seen: seenNow.slice(0, 3) };
  }

  return { observe, watch, watching, glance };
}

module.exports = { createPaxTrafficSpotter, searchSeconds, clockOf, directionFactor, geometry,
  RANGE_NM, GLANCE_SECONDS, WATCH_MS, COOLDOWN_MS, WATCH_COOLDOWN_MS, FOV_LEFT_DEG, FOV_RIGHT_DEG };
