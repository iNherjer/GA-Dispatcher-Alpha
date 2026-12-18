'use strict';
// Etappe 7 (Umbauplan §22): fertig geplante Ausflüge aus dem Cloud-Feld companionTrips im Missionsmenü des Seitenmenüs
// und im Banner der Folgemissionen (wieder seit 18.12.2026). Echte Direct-To-Übernahme; das Seitenmenü
// (checklists.js) als schlanke Attrappe mit derselben Anbindung, Cloud-Client und Flugplatzdaten als Attrappen. Nur Chromium.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require(process.env.GA_PLAYWRIGHT_MODULE ||
  require('node:os').homedir()+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const map=read('map.js'),app=read('app.js'),checklists=read('checklists.js');
// Anbindung im echten Seitenmenü: Mission Control plus Abschnitt, auch im Sekundentakt.
assert.match(checklists,/function renderMissionView\(\) \{\s*renderMissionTool\(\);[\s\S]{0,200}gaCompanionTripOffers\.renderSection\(\)/);
assert.match(checklists,/else if \(state\.view === 'mission'\) renderMissionView\(\);/);
assert.match(read('mission-followup.js'),/gaCompanionTripOffers\?\.items/,'the banner lists trips again (user 18.12.2026)');
function extract(source,start,end) {
  const a=source.indexOf(start),b=source.indexOf(end,a);
  assert.ok(a>=0 && b>a);
  return source.slice(a,b);
}
const adoption=extract(map,'window.gaAdoptCompanionIdea =','function endFreeflightModeSilently');
const nav=extract(app,'function calcNav(','function getDestinationPoint(');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage({viewport:{width:390,height:700}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',d=>d.accept());
    page.setDefaultTimeout(4000);
    await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<div id="followupRequestBanner" hidden></div><div id="drawer"></div>'}));
    await page.goto('http://localhost:8663/');
    for (const f of ['pax-companion-profile-core.js','pax-companion-store.js','pax-companion-trips-core.js'])
      await page.addScriptTag({content:read(f)});
    await page.addScriptTag({content:nav+adoption});
    await page.evaluate(()=>{
      localStorage.setItem('ga_saved_id','pilot');
      localStorage.setItem('gaFollowupBannerOpen','1');
      const library=GAPaxCompanionStore.open(localStorage,'pilot');
      library.save(library.state.profiles[0],{enabled:true});
      const profileId=GAPaxCompanionStore.open(localStorage,'pilot').state.defaultId;
      const none=()=>{};
      const ready={id:'trip-0001-aaaa',profileId,at:Date.UTC(2026,11,17),updatedAt:Date.UTC(2026,11,17),status:'ready',from:'EDTL',to:'EDTF',
        activities:['Kaffee trinken'],places:[{name:'Mundenhof',art:'Park',lat:48.0,lon:7.8}],
        briefing:'Wir fliegen nach Freiburg, trinken Kaffee und schauen beim Mundenhof vorbei.',gs:110,dist:20,minutes:11};
      const planning={...ready,id:'trip-0002-bbbb',to:'EDNY',status:'planning',briefing:undefined};
      window.cloud={revision:7,value:{schema:'ga.companion-trips.v1',items:[ready,planning]},writes:[]};
      window.cloudClient={
        read:async()=>({migrated:true,revision:cloud.revision,profile:{companionTrips:cloud.value}}),
        write:async(fields,options)=>{
          if (options.expectedRevision!==cloud.revision) { const e=Error('conflict'); e.status=409; throw e; }
          cloud.writes.push({fields,options}); cloud.value=fields.companionTrips; cloud.revision++; return {revision:cloud.revision};
        }
      };
      const airports={EDTL:{name:'Lahr',lat:48.37,lon:7.83},EDTF:{name:'Freiburg',lat:48.02,lon:7.83}};
      Object.assign(window,{
        getSyncId:()=>'pilot',_syncProfileClient:()=>cloudClient,
        getAirportData:async code=>airports[code] ? {icao:code,...airports[code]} : null,
        map:{},ffWaypoints:[],freeflightMode:false,ffContextPopup:null,ffMissionChoice:null,
        currentStartICAO:'',currentDestICAO:'',polyline:null,routeWaypoints:[],
        markDirectToFreeflightMissionData:md=>{md.freeflightOnly=true;},
        syncDirectToFreeflightRouteState:none,populateBriefingUI:(title,story)=>{window.story=story;},
        endFreeflightModeSilently:none,refreshDirectToRouteLikeDispatch:none,fitMapToRouteWaypoints:none,showMapToast:none,
        // Seitenmenü-Attrappe: Missionsansicht offen, Neuzeichnen wie renderMissionView.
        gaChecklistCurrentView:()=>'mission',
        gaChecklistRefresh:()=>{ const drawer=document.getElementById('drawer'); drawer.replaceChildren();
          const section=gaCompanionTripOffers.renderSection(); if (section) drawer.append(section); }
      });
    });
    await page.addScriptTag({content:read('companion-trip-offers.js')});
    await page.addScriptTag({content:read('mission-followup.js')});
    const banner=page.locator('#followupRequestBanner');
    const box=page.locator('#drawer');
    // Erst der Cloud-Abgleich bringt die Ausflüge; nur fertig geplante erscheinen, im Seitenmenü und im Banner.
    await page.evaluate(()=>{ missionFollowupRender(); gaApplyCloudCompanionTrips(undefined); });
    assert.equal(await box.locator('.companion-trip-offer').count(),0);
    await page.evaluate(()=>gaApplyCloudCompanionTrips(cloud.value));
    await box.locator('.companion-trip-offer').waitFor({state:'visible'});
    assert.equal(await box.locator('.companion-trip-offer').count(),1);
    await page.evaluate(()=>missionFollowupRender());
    assert.equal(await banner.isHidden(),false,'trips are offered in the follow-up banner too');
    assert.match(await banner.innerText(),/EDTL → EDTF/);
    const text=await box.innerText();
    assert.match(text,/Geplante Ausflüge \(1\)/);
    assert.match(text,/Ausflug mit Maren: EDTL → EDTF/);
    assert.match(text,/Kaffee trinken · Mundenhof · ~11 min/);
    assert.match(text,/trinken Kaffee und schauen beim Mundenhof vorbei/);
    // ✓ öffnet den Freiflug mit Ziel und Briefing und markiert den Ausflug als angenommen; er bleibt bis nach dem Flug.
    await box.locator('.companion-trip-offer .accept').click();
    await page.waitForFunction(()=>routeWaypoints.length===2);
    assert.deepEqual(await page.evaluate(()=>routeWaypoints.map(p=>p.icao)),['EDTL','EDTF']);
    assert.ok(await page.evaluate(()=>story.includes('Mundenhof vorbei') && story.includes('Maren')));
    assert.equal(await box.locator('.companion-trip-offer').count(),1);
    await page.waitForFunction(()=>cloud.writes.length===1);
    const started=await page.evaluate(()=>cloud.writes[0]);
    assert.deepEqual([started.options.fieldPatch,started.options.expectedRevision],[true,7]);
    const mark=started.fields.companionTrips.items.find(row=>row.status==='ready');
    assert.ok(Number.isSafeInteger(mark.startedAt));
    assert.equal(started.fields.companionTrips.items.length,2);
    await page.waitForFunction(()=>document.querySelector('.companion-trip-offer')?.textContent.includes('heute angenommen'));
    // CLEAR (echtes resetApp): Dialog nennt den Ausflug, nach dem Löschen wird er zurückgestellt, nicht gelöscht.
    // Vorhaben, Orte und Briefing bleiben; ein zweites CLEAR schreibt nichts mehr.
    await page.addScriptTag({content:extract(app,'async function resetApp()','/* =====')});
    const cleared=await page.evaluate(async()=>{
      const asked=[];
      Object.assign(window,{_abortDispatchRun:()=>{},_dispatchRunId:0,_appUiPhrase:t=>t,_appUiText:(k,v,t)=>t,
        confirm:q=>{asked.push(q);return true;},gaClearSharedMission:async()=>({ok:true})});
      const before=gaCompanionTripAcceptedToday();
      const ok=await resetApp();
      return {before,ok,asked,after:gaCompanionTripAcceptedToday(),again:await gaCompanionTripShelveAccepted()};
    });
    assert.deepEqual([cleared.before,cleared.ok,cleared.after,cleared.again],[true,true,false,{ok:true,changed:false}]);
    assert.match(cleared.asked[0],/Aktuelle Mission wirklich löschen\?[\s\S]*Ausflug wird zurückgestellt und bleibt im Seitenmenü geplant/);
    assert.equal(await page.evaluate(()=>cloud.writes.length),2);
    const shelved=await page.evaluate(()=>cloud.writes[1]);
    assert.deepEqual([shelved.options.fieldPatch,shelved.options.expectedRevision],[true,8]);
    const back=shelved.fields.companionTrips.items.find(row=>row.id==='trip-0001-aaaa');
    assert.equal(back.startedAt,undefined);
    assert.ok(Number.isSafeInteger(back.postponedAt));
    assert.equal(back.postponements,1);
    assert.deepEqual([back.status,back.activities,back.places.map(p=>p.name),back.briefing.includes('Mundenhof')],['ready',['Kaffee trinken'],['Mundenhof'],true]);
    assert.equal(shelved.fields.companionTrips.items.length,2);
    await page.waitForFunction(()=>document.querySelector('.companion-trip-offer')?.textContent.includes('zurückgestellt am'));
    // Ein in Planung gestarteter Ausflug (ohne Briefing) bleibt nach CLEAR sichtbar.
    await page.evaluate(async()=>{
      const doc=JSON.parse(JSON.stringify(cloud.value));
      doc.items.find(row=>row.id==='trip-0002-bbbb').startedAt=Date.now();
      cloud.value=doc; gaApplyCloudCompanionTrips(doc);
      await gaCompanionTripShelveAccepted();
    });
    await page.waitForFunction(()=>document.querySelectorAll('#drawer .companion-trip-offer').length===2);
    assert.match(await box.innerText(),/EDTL → EDNY/);
    assert.match(await banner.innerText(),/EDTL → EDNY/,'also in the follow-up banner');
    assert.equal(await page.evaluate(()=>cloud.value.items.find(row=>row.id==='trip-0002-bbbb').status),'planning');
    // Ohne angenommenen Ausflug fragt der Dialog wie bisher.
    assert.doesNotMatch(await page.evaluate(async()=>{ let q=''; window.confirm=t=>{q=t;return false;}; await resetApp(); window.confirm=()=>true; return q; }),/Ausflug/);
    // Tracker setzt die Route (Maren hat gestartet): Briefing ins Fenster. Abräumen nur für genau dieses Ziel.
    assert.equal(await page.evaluate(()=>{
      gaCompanionTripRouteApplied({id:'r1',points:[{lat:48.37,lng:7.83,icao:'EDTL',name:'Lahr'},{lat:48.02,lng:7.83,icao:'EDTF',name:'Freiburg'}],
        briefing:{title:'Ausflug mit Maren: Lahr → Freiburg',story:'Neu aus dem Tracker.',companionTrip:'trip-0001-aaaa'}});
      return story;
    }),'Neu aus dem Tracker.');
    assert.deepEqual(await page.evaluate(()=>{
      window.clearAppMissionState=options=>{ window.clearedWith=options; currentDestICAO=''; return true; };
      const at=Date.now();
      return [currentDestICAO,gaCompanionTripCleared({id:'c1',reason:'companion_trip',to:'EDNY',at}),
        gaCompanionTripCleared({id:'c2',reason:'companion_trip',to:'EDTF',at}),gaCompanionTripCleared({id:'c2',reason:'companion_trip',to:'EDTF',at}),
        window.clearedWith.reason,window.clearedWith.skipRuntimeReset];
    }),['EDTF',false,true,false,'companion-route-cleared',true]);
    // ✗ schreibt nur das Feld gegen die gelesene Revision; der Eintrag in Planung bleibt in der Cloud.
    await box.locator('.companion-trip-offer .dismiss').first().click();
    await page.waitForFunction(()=>cloud.writes.length===4);
    const write=await page.evaluate(()=>cloud.writes[3]);
    assert.deepEqual(Object.keys(write.fields),['companionTrips']);
    assert.deepEqual([write.options.fieldPatch,write.options.expectedRevision],[true,10]);
    assert.deepEqual(write.fields.companionTrips.items.map(row=>row.id),['trip-0002-bbbb']);
    await page.waitForFunction(()=>document.querySelectorAll('#drawer .companion-trip-offer').length===1);
    assert.deepEqual(errors,[]);
    console.log('chromium companion trips passed');
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
