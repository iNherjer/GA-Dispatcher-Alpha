'use strict';
// Kleiner Decoder fuer Mapbox-Vektorkacheln (MVT, Protobuf) ohne Abhaengigkeiten.
// Liefert je Ebene Objekte mit Eigenschaften und Geometrie in Grad (lat/lon).
// Genutzt vom Umgebungsspeicher (tracker-surroundings.js), Quelle OpenFreeMap (OpenMapTiles-Schema).

function reader(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let pos = 0;
  function varint() {
    let result = 0, shift = 0, byte;
    do {
      if (pos >= bytes.length) throw new Error('mvt_truncated');
      byte = bytes[pos++];
      if (shift < 28) result |= (byte & 0x7f) << shift;
      else result += (byte & 0x7f) * Math.pow(2, shift);
      shift += 7;
    } while (byte & 0x80);
    return result;
  }
  function varint64() {
    let low = 0, high = 0, shift = 0, byte;
    do {
      if (pos >= bytes.length) throw new Error('mvt_truncated');
      byte = bytes[pos++];
      if (shift < 32) low += (byte & 0x7f) * Math.pow(2, shift);
      else high += (byte & 0x7f) * Math.pow(2, shift - 32);
      shift += 7;
    } while (byte & 0x80);
    return low + high * 4294967296;
  }
  function skip(wire) {
    if (wire === 0) varint64();
    else if (wire === 1) pos += 8;
    else if (wire === 2) { const length = varint(); pos += length; }
    else if (wire === 5) pos += 4;
    else throw new Error('mvt_wire');
  }
  function sub() { const length = varint(); const start = pos; pos += length; return bytes.subarray(start, start + length); }
  function packed() { const view = reader(sub()); const list = []; while (!view.done()) list.push(view.varint()); return list; }
  const decoder = typeof TextDecoder === 'function' ? new TextDecoder('utf-8') : null;
  function string() { const view = sub(); return decoder ? decoder.decode(view) : Buffer.from(view).toString('utf8'); }
  return {
    done: () => pos >= bytes.length,
    tag() { const key = varint(); return [key >>> 3, key & 7]; },
    varint, varint64, skip, sub, packed, string,
    double() { const view = new DataView(bytes.buffer, bytes.byteOffset + pos, 8); pos += 8; return view.getFloat64(0, true); },
    float() { const view = new DataView(bytes.buffer, bytes.byteOffset + pos, 4); pos += 4; return view.getFloat32(0, true); }
  };
}

function readValue(bytes) {
  const view = reader(bytes);
  let value = null;
  while (!view.done()) {
    const [field, wire] = view.tag();
    if (field === 1 && wire === 2) value = view.string();
    else if (field === 2 && wire === 5) value = view.float();
    else if (field === 3 && wire === 1) value = view.double();
    else if ((field === 4 || field === 5) && wire === 0) value = view.varint64();
    else if (field === 6 && wire === 0) { const raw = view.varint64(); value = raw % 2 ? -(raw + 1) / 2 : raw / 2; }
    else if (field === 7 && wire === 0) value = Boolean(view.varint());
    else view.skip(wire);
  }
  return value;
}

// Geometrie-Befehle (MoveTo 1, LineTo 2, ClosePath 7) zu Ringen/Linien in Kachel-Koordinaten.
function decodeGeometry(commands) {
  const parts = [];
  let x = 0, y = 0, current = null, i = 0;
  while (i < commands.length) {
    const command = commands[i] & 7, count = commands[i] >>> 3;
    i++;
    if (command === 7) { if (current && current.length) current.push(current[0]); continue; }
    for (let n = 0; n < count && i + 1 < commands.length + 1; n++) {
      const dx = commands[i++], dy = commands[i++];
      x += (dx >>> 1) ^ -(dx & 1);
      y += (dy >>> 1) ^ -(dy & 1);
      if (command === 1) { current = [[x, y]]; parts.push(current); }
      else if (command === 2 && current) current.push([x, y]);
    }
  }
  return parts;
}

function tileToLatLon(z, tx, ty, extent) {
  const scale = Math.pow(2, z);
  return (px, py) => {
    const lon = (tx + px / extent) / scale * 360 - 180;
    const n = Math.PI * (1 - 2 * (ty + py / extent) / scale);
    return { lat: Math.atan(Math.sinh(n)) * 180 / Math.PI, lon };
  };
}
function ringArea(ring) {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) sum += (ring[j][0] - ring[i][0]) * (ring[i][1] + ring[j][1]);
  return sum;
}

// layers: Liste der gewuenschten Ebenen (andere werden uebersprungen, spart Zeit).
// Ergebnis: [{ layer, type: 'point'|'line'|'polygon', props, parts: [[{lat,lon}...]...], outer: [bool] }]
function decodeTile(buffer, z, tx, ty, layers = null) {
  const wanted = Array.isArray(layers) ? new Set(layers) : null;
  const tile = reader(buffer);
  const features = [];
  while (!tile.done()) {
    const [field, wire] = tile.tag();
    if (field !== 3 || wire !== 2) { tile.skip(wire); continue; }
    const layer = reader(tile.sub());
    let name = '', extent = 4096;
    const keys = [], values = [], raw = [];
    while (!layer.done()) {
      const [lf, lw] = layer.tag();
      if (lf === 1 && lw === 2) name = layer.string();
      else if (lf === 2 && lw === 2) raw.push(layer.sub());
      else if (lf === 3 && lw === 2) keys.push(layer.string());
      else if (lf === 4 && lw === 2) values.push(readValue(layer.sub()));
      else if (lf === 5 && lw === 0) extent = layer.varint();
      else layer.skip(lw);
    }
    if (wanted && !wanted.has(name)) continue;
    const toLatLon = tileToLatLon(z, tx, ty, extent);
    for (const bytes of raw) {
      const feature = reader(bytes);
      let type = 0, tags = [], geometry = [];
      while (!feature.done()) {
        const [ff, fw] = feature.tag();
        if (ff === 2 && fw === 2) tags = feature.packed();
        else if (ff === 3 && fw === 0) type = feature.varint();
        else if (ff === 4 && fw === 2) geometry = feature.packed();
        else feature.skip(fw);
      }
      const props = {};
      for (let i = 0; i + 1 < tags.length; i += 2) props[keys[tags[i]]] = values[tags[i + 1]];
      const tileParts = decodeGeometry(geometry);
      if (!tileParts.length) continue;
      features.push({
        layer: name,
        type: type === 1 ? 'point' : type === 2 ? 'line' : 'polygon',
        props,
        parts: tileParts.map(part => part.map(([px, py]) => toLatLon(px, py))),
        outer: type === 3 ? tileParts.map(part => ringArea(part) > 0) : null
      });
    }
  }
  return features;
}

function tileFor(lat, lon, z) {
  const scale = Math.pow(2, z);
  const x = Math.floor((lon + 180) / 360 * scale);
  const rad = lat * Math.PI / 180;
  const y = Math.floor((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2 * scale);
  return { x: Math.max(0, Math.min(scale - 1, x)), y: Math.max(0, Math.min(scale - 1, y)) };
}

module.exports = { decodeTile, tileFor };
