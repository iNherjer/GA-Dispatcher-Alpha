// Freie SAR-Suche (sar-search.v3) in der Web-App: Schalter, Tracker-Prüfung, Zutaten beim Erzeugen, Rezeptteil für den Tracker.
// Der v2-Block (sarScenario) bleibt immer vollständig; ein Tracker ohne v3 spielt damit den bisherigen Ablauf.
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.MissionSarFreeSearch=api;})(typeof globalThis!=='undefined'?globalThis:this,function(root){
'use strict';
const CAPABILITY='mission.sar-search.v3',SWITCH_KEY='ga_sar_free_search',TRACKER_KEY='ga_sar_free_search_tracker';
const SIZES={missing_hiker:'small',road_vehicle:'medium',overdue_boat:'medium',missing_aircraft:'large'};
const MAX_LANDMARKS=30,LANDMARK_GAP_M=700;
const read=key=>{try{return root.localStorage.getItem(key);}catch(_){return null;}};
/** Schalter: Standard an, `localStorage.ga_sar_free_search = 'off'` erzeugt wieder nur v2. */
const switchedOn=()=>read(SWITCH_KEY)!=='off';
const liveCapabilities=()=>Array.isArray(root.liveTrackerCapabilities)?root.liveTrackerCapabilities:[];
/** Merkt je Browser, ob der zuletzt verbundene Tracker v3 kann; so entsteht auch ohne laufenden Tracker der passende Auftrag. */
function rememberTracker(capabilities){const value=capabilities.includes(CAPABILITY)?'yes':'no';if(read(TRACKER_KEY)!==value)try{root.localStorage.setItem(TRACKER_KEY,value);}catch(_){}}
function trackerSupports(){const live=liveCapabilities();return live.length?live.includes(CAPABILITY):read(TRACKER_KEY)==='yes';}
// Benannte Straßen als Bezugspunkte für Hinweise der Leitstelle. Nur öffentliche Karte, kein Bezug zum Fundort.
function landmarks(geo,center){
 const picked=[],cos=Math.cos(center.lat*Math.PI/180);
 for(const road of geo?.roads||[]){
  if(!road.name||road.name==='kartierte Straße')continue;
  for(const p of road.points||[]){
   if(picked.length>=MAX_LANDMARKS)return picked.map(({x,y,...rest})=>rest);
   if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||picked.some(o=>o.name===road.name&&Math.hypot(o.x-p.x,o.y-p.y)<LANDMARK_GAP_M))continue;
   picked.push({name:String(road.name).slice(0,60),x:p.x,y:p.y,lat:center.lat+p.y/111320,lon:center.lon+p.x/(111320*cos)});
  }
 }
 return picked.map(({x,y,...rest})=>rest);
}
function seed(){const values=new Uint32Array(3);root.crypto.getRandomValues(values);return 'sar-'+Array.from(values,v=>v.toString(36)).join('-');}
/** Wird ein neuer Auftrag eine freie Suche? Nur dann fragt der Planer die verdeckten Fakten fürs Nachspiel ab. */
function planned(){return switchedOn()&&trackerSupports();}
/** Zutaten für einen neuen Auftrag; null = der Auftrag bleibt v2. Sie liegen nur im geheimen sarScenario. */
function ingredients({incident,scenario,geo}){
 if(!planned()||scenario?.schema!=='sar-search.v2'||!SIZES[incident])return null;
 return {schema:'sar-search.v3',seed:seed(),size:SIZES[incident],landmarks:landmarks(geo,scenario.center)};
}
/** Hat der Auftrag v3-Zutaten und kann der verbundene Tracker sie spielen? */
function active(sarScenario){const live=liveCapabilities();return sarScenario?.search?.schema==='sar-search.v3'&&!sarScenario.pending&&(!live.length||live.includes(CAPABILITY));}
/** Rezeptteil `sarSearchV3` für den Tracker, sonst null. */
function recipe(sarScenario,home){
 if(!active(sarScenario))return null;
 const {search,source}=sarScenario,point=p=>({lat:p.lat,lon:p.lon});
 return {schema:'sar-search.v3',seed:search.seed,center:point(sarScenario.center),radiusNm:sarScenario.radiusNm,truth:sarScenario.truth,landmarks:search.landmarks||[],
  ...(home&&Number.isFinite(home.lat)&&Number.isFinite(home.lon)?{home:point(home)}:{}),
  ...(sarScenario.truth==='incident'?{target:{...point(source),altFt:source.altFt,label:source.label,size:search.size}}:{})};
}
return {CAPABILITY,SWITCH_KEY,switchedOn,planned,rememberTracker,trackerSupports,landmarks,ingredients,active,recipe};
});
