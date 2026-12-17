'use strict';

const {readFile}=require('node:fs/promises');
const path=require('node:path');
const {setImmediate:yieldFrame}=require('node:timers/promises');
const {delta,valid}=require('./tracker-landing-analysis');
const preferences=require('../pax-companion-outing-core');
const normalize=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  .replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,' ').trim();

// Local landmarks from datenbank.js. A named point anchors the radius,
// never a claim about a border, a runway or a flight clearance.
const anchors=[
  ['Bodensee',47.705,9.195],['Titisee',47.896,8.148],['Schluchsee',47.818,8.181],
  ['Mummelsee',48.597,8.2],['Zugspitze',47.421,10.985],['Brocken',51.799,10.615],
  ['Loreley',50.139,7.728],['Matterhorn',45.976,7.658],['Mont Blanc',45.832,6.865],
  ['Rheinfall',47.677,8.615],['Schloss Neuschwanstein',47.557,10.75]
].map(([name,lat,lon])=>({name,lat,lon}));
function namedLake(name) {
  return anchors.slice(0,4).find(a=>normalize(a.name)===normalize(name))?.name;
}

async function makeCatalog(data,cities,types) {
  const rows=[],byCode=new Map(),towns=new Map();
  for (const city of cities) if (valid(city)) {
    const k=normalize(city.name);
    towns.set(k,towns.has(k)?null:city);
  }
  let i=0;
  for (const code of Object.keys(data)) {
    if (++i%1500===0) await yieldFrame();
    const a=data[code];
    if (!valid(a) || a.aliasOf || !/^[A-Z0-9-]{2,12}$/.test(code)) continue;
    const category=types.classify(a);
    const row={code,lat:a.lat,lon:a.lon,category,name:normalize(a.name),city:normalize(a.city),
      label:String(a.name||a.city||code).replace(/\s+(Airport|Airfield)$/iu,'').trim(),
      limited:a.private || a.ppr,aipType:Number.isInteger(a.type)?a.type:null};
    rows.push(row);
    byCode.set(code,row);
  }
  return createIndex(rows,towns,byCode);
}

// Only the endpoints and nearby alternatives are needed by live fieldAt checks.
function createIndex(rows,towns=new Map(),byCode=new Map(rows.map(row=>[row.code,row]))) {
  function lookup(text,settings,origin,exclude) {
    const {categories}=preferences(settings?.categories);
    const allowed=r=>categories.includes(r.category);
    const key=normalize(text);
    if (!key) {
      if (!valid(origin)) return null;
      const nearby=near(origin,2200).filter(p=>!['closed','heli'].includes(p.row.category) || allowed(p.row));
      const first=nearby[0];
      if (!first || !allowed(first.row) || (nearby[1] && nearby[1].distance-first.distance<700)) return null;
      return first.row;
    }
    const exact=byCode.get(text.toUpperCase());
    if (exact) return allowed(exact)?exact:null;
    const region=anchors.find(a=>normalize(a.name)===key);
    if (!region) {
      const match=rows.filter(r=>allowed(r) && (r.name===key || r.city===key ||
        (key.length>=4 && (r.name.startsWith(key+' ') || r.city.startsWith(key+' ')))));
      if (match.length===1) return match[0];
      if (match.length>1) return null;
    }
    const center=region || towns.get(key);
    if (!center) return null;
    const candidates=near(center,40000).filter(({row})=>row.code!==exclude && allowed(row) && !row.limited);
    const pick=candidates[0]?.row;
    return pick?{...pick,region:center.name}:null;
  }
  function near(center,radius) {
    const result=[];
    for (const row of rows) {
      if (Math.abs(row.lat-center.lat)>radius/110000) continue;
      const distance=delta(center,row).meters;
      if (distance<=radius) result.push({row,distance});
    }
    return result.sort((a,b)=>a.distance-b.distance);
  }
  function label(code) {
    const name=byCode.get(code)?.label;
    return name && name!==code ? name+' ('+code+')' : code;
  }
  // The trip can qualify an already relevant POI, never create one.
  function outingTarget(code,position,poi) {
    const target=byCode.get(code);
    if (!target || !valid(position)) return '';
    const meters=delta(target,position).meters;
    if (poi.kind==='lake' && namedLake(poi.region) && meters<=40000) return label(code);
    if (poi.kind!=='airfield' || !valid(poi.field) || meters>6500) return '';
    return fieldAt(poi.field)===code ? label(code) : '';
  }
  function fieldAt(point) {
    if (!valid(point)) return;
    const [first,second]=near(point,2200).filter(p=>p.row.category!=='closed');
    if (first && (!second || second.distance-first.distance>=700)) return first.row.code;
  }
  function tripRegion(code,reason) {
    const field=byCode.get(code);
    const words=normalize(reason).split(' ');
    return field && anchors.slice(0,4).find(a=>words.includes(normalize(a.name)) &&
      delta(a,field).meters<=40000)?.name;
  }
  function endpoints(from,to) {
    const points=[byCode.get(from),byCode.get(to)].filter(Boolean);
    return rows.filter(r=>points.some(p=>delta(p,r).meters<=5000));
  }
  // Zielvorrat (tracker-companion-goals): Plätze im Umkreis, nächste zuerst.
  const nearby=(center,radius)=>valid(center)?near(center,radius).map(p=>p.row):[];
  return {lookup,label,outingTarget,fieldAt,tripRegion,endpoints,nearby,byCode:code=>byCode.get(code)};
}

let ready;
function catalog() {
  if (!ready) {
    require('../airport-type-filter.js');
    const load=name=>readFile(path.join(__dirname,'..',name),'utf8').then(JSON.parse);
    ready=Promise.all([load('airports.json'),load('cities.json')])
      .then(([airports,cities])=>makeCatalog(airports,cities,globalThis.gaAirportTypes))
      .catch(error=>{ready=null;throw error;});
  }
  return ready;
}
module.exports={makeCatalog,catalog,namedLake,createIndex};
