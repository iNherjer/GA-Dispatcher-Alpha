'use strict';

const {catalog,namedLake}=require('./tracker-companion-destinations');
const maxBytes=128*1024;
const code=value=>typeof value==='string' && /^[A-Z0-9-]{2,12}$/.test(value);
const timestamp=value=>Number.isSafeInteger(value) && value>0 && value<=8640000000000000;
function validate(rows) {
  if (!Array.isArray(rows) || Buffer.byteLength(JSON.stringify({outings:rows},null,2))+1>maxBytes) throw Error('invalid_outings');
  for (const row of rows) {
    if (!code(row?.from) || !code(row.to) || row.from===row.to || !timestamp(row.at)
        || (row.region!==undefined && namedLake(row.region)!==row.region)
        || Object.keys(row).some(k=>!['from','to','at','region'].includes(k))) throw Error('invalid_outing');
  }
  return rows;
}

// Only the first takeoff and final touchdown of an uninterrupted shared trip count.
// Positions live in this session only. Never infer a landing from parking or proximity.
function createOutings(notes,now,planner,options) {
  // Resolve the saved idea at completion. A discarded draft or rejected POI is
  // never a source, even if an old briefing still mentions it.
  async function remember(row,id) {
    const {profile,idea,current}=options;
    const stories=require('./tracker-companion-experiences');
    const entry=stories.plan(row,idea(id));
    if (!entry || !current() || !notes.attachExperience(row,entry)) return;
    let answer;
    try { answer=await planner.experience(stories.prompt(profile,entry)); }
    catch { /* The confirmed activity remains useful on its own. */ }
    if (!current() || JSON.stringify(stories.plan(row,idea(id)))!==JSON.stringify(entry)) return;
    if (stories.fiction(answer?.anekdote)) notes.attachExperience(row,{...entry,fiction:answer.anekdote},entry);
  }
  let active,last,start,landing;
  function reset() { active=last=start=landing=undefined; }
  function observe(trip,s) {
    if (!trip || active!==trip) reset();
    if (!trip) return;
    if (!active && (trip.airborne || !s.onGround)) return;
    active=trip;
    if (last && last.onGround!==s.onGround) {
      if (!s.onGround) {
        start ||= last;
        landing=undefined;
      } else landing={lat:s.lat,lon:s.lon,at:s.observedAt};
    }
    last={lat:s.lat,lon:s.lon,at:s.observedAt,onGround:s.onGround};
    const e=s.completedFlight;
    if (!e) return;
    try {
      if (!start || !landing || !trip.index || e.kind!=='free' || e.endReason!=='landed'
          || !timestamp(e.startTs) || !timestamp(e.endTs) || !timestamp(e.lastContactAt)
          // The recorder can arm three seconds after an airborne start.
          || e.startTs>start.at+5000 || e.startTs>=e.lastContactAt || start.at>=e.lastContactAt || e.lastContactAt>e.endTs
          || e.endTs>now() || Math.abs(e.lastContactAt-landing.at)>1000
          || !Number.isFinite(e.distanceNm) || e.distanceNm<=0) return;
      if (trip.index.fieldAt(start)!==trip.from || (e.runwayCode ? e.runwayCode!==trip.to :
          trip.index.fieldAt(landing)!==trip.to)) return;
      const region=trip.index.tripRegion(trip.to,trip.region || trip.reason);
      const row={from:trip.from,to:trip.to,at:e.lastContactAt,...(region?{region}:{})};
      if (notes.recordOuting(row) && trip.id && options?.profile.contextualRecall && notes.persistent) {
        void remember(row,trip.id).catch(()=>{});
      }
    } finally { reset(); }
  }
  async function recall(text) {
    const years=new Set(text.match(/\b(?:19|20)\d{2}\b/gu));
    if (years.size>1) return null;
    const rows=notes.outings().filter(row=>!years.size || years.has(String(new Date(row.at).getUTCFullYear())));
    if (!rows.length) return null;
    let index;
    try {
      if (planner) {
        const labels=await planner.labels([...new Set(rows.flatMap(r=>[r.from,r.to]))]);
        index={label:code=>labels.get(code) || code};
      } else index=await catalog();
    } catch { return null; }
    const words=new Set(text.toLowerCase().match(/[\p{L}\d]+/gu));
    const named=code=>words.has(code.toLowerCase()) ||
      index.label(code).toLowerCase().split(/[ (]/u)[0].split('-').some(v=>v.length>=4 && words.has(v));
    // A flight to the right destination from a different field cannot
    // substantiate the specific route mentioned by the pilot.
    const from=/\b(?:von|ab) ([\p{L}\d -]{2,45}?) (?:aus )?(?:nach|zum|zur|an den)\b/iu.exec(text)?.[1];
    const candidates=rows.filter(row=>(!from || index.label(row.from).toLowerCase().startsWith(from.toLowerCase()+' ')
      || row.from===from.toUpperCase() || index.label(row.from).toLowerCase().startsWith(from.toLowerCase()+'-'))
      && (named(row.to) || (row.region && words.has(row.region.toLowerCase()))));
    const latest=/\bletzte[rsnm]? (?:gemeinsame[rsnm]? )?ausflug[es]*[?.!]*$/iu.test(text.trim());
    const matches=(!from || candidates.length) && notes.mentionedExperience?.(
      candidates.length ? candidates : rows,text,!candidates.length);
    const row=matches || candidates.find(r=>named(r.from) && named(r.to)) || candidates.find(r=>named(r.to))
      || candidates[0] || (latest ? rows[0] : null);
    if (!row) return null;
    const episode=notes.experience?.(row);
    const hint=JSON.stringify({start:index.label(row.from),ziel:index.label(row.to),region:row.region,
      datumUTC:new Date(row.at).toISOString().slice(0,10)});
    return {hint,row,episode,valid:()=>JSON.stringify(notes.experience?.(row))===JSON.stringify(episode) &&
      notes.outings().some(item=>item.at===row.at && item.from===row.from &&
      item.to===row.to && item.region===row.region)};
  }
  // Only an exact, previously confirmed lake region can introduce a
  // spontaneous recollection. No proximity guessing from a nearby airfield.
  function nearby(region) {
    if (!region || !notes.experience) return null;
    const row=notes.outings().find(r=>r.region===region);
    const episode=row && notes.experience(row);
    if (!episode?.fiktiveAnekdote) return null;
    return {episode,valid:()=>JSON.stringify(notes.experience(row))===JSON.stringify(episode)};
  }
  return {observe,reset,recall,nearby};
}

// A retrospective mention cannot supply consent or start extraction. A separate
// future clause still goes through the normal parallel intent and quote checks.
function retrospective(text) {
  const past=/\b(?:damals|gestern|früher|war|waren|hatten|geflogen|gelandet|erinnerst|erinnere|wei(?:ß|ss)t du (?:eigentlich )?noch|letzte[rsnm]? (?:gemeinsame[rsnm]? )?ausflug|zurückdenken|zurückdenke|denke (?:ich )?(?:gern[e]? )?(?:noch )?an|zurückblicken|erinnerung an)\b/iu;
  const future=/\b(?:könnten|sollten|wollen|möchte\w*|lass uns|würde\w*|fliegen wir)\b.{0,65}\b(?:wieder|noch ?mal|erneut|morgen|demnächst|hinfliegen|fliegen|planen)\b/iu;
  return past.test(text) && !future.test(text);
}

// Only a question about a shared experience needs this fallback. General
// knowledge, support and personal preferences have their own answer paths.
function recallQuestion(text, specificOnly=false) {
  const cue=/\b(?:wei(?:ß|ss)t du (?:eigentlich )?noch|erinnerst du dich|kannst du dich (?:noch )?(?=.{0,150}erinnern))\b/iu;
  const event=/\b(?:ausflug|flüge|gelandet|geflogen|landung|gestartet|damals|damalig\w*|waren|wir (?:mal |schon )?(?:waren|sind|hatten))\b/iu;
  const broad=/\b(?:flug|war)\b/iu;
  const shared=/\b(?:waren wir|sind wir .{0,80}(?:geflogen|gelandet|gestartet)|wann war (?:das|unser)|wie war unser|wann haben wir .{0,60}gemacht)\b/iu;
  if (shared.test(text) || /\b(?:wie lange ist (?:es|das) her|wann (?:sind|waren) wir)\b/iu.test(text) && (event.test(text) || broad.test(text))) return true;
  if (!cue.test(text)) return false;
  const rest=text.split(cue).at(-1).replace(/^[\s,?!.-]+/u,'').replace(/^erinnern[\s,?!.-]*/iu,'');
  if (specificOnly) return !broad.test(rest) || event.test(rest);
  return !rest || event.test(rest) || broad.test(rest) || /^(?:am|in|an (?:den|dem|die)|als wir|wie wir|wo wir|letztes jahr|den|die|das)\b/iu.test(rest)
    || /^[\p{L}\d-]+[.?!]*$/u.test(rest);
}
function missingReply(text,traits,previous) {
  const time=/\b(?:wann|datum|wie lange|welche[ms] (?:tag|jahr))\b/iu.test(text);
  const options=time ? [
    'Wann das gewesen sein könnte, weiß ich leider nicht mehr.',
    'Das kriege ich zeitlich nicht mehr zusammen.',
    'Ich weiß es nicht mehr genau.'] : [
    'Daran kann ich mich gerade nicht erinnern.',
    'Da bin ich mir ehrlich gesagt nicht sicher.',
    'Das hab ich nicht mehr richtig im Kopf.'];
  if (traits.curiosity>=6 && traits.talkativeness>=6) options.push('Da muss ich passen. Was ist dir denn davon im Kopf geblieben?');
  const choices=options.filter(value=>value!==previous);
  return choices[Math.floor(Math.random()*choices.length)];
}

module.exports={validate,maxBytes,createOutings,retrospective,recallQuestion,missingReply};
