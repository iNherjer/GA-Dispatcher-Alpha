'use strict';
// Local UI, real catalog matching and Direct-To adoption code with deterministic airport/relay fixtures.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium,webkit}=require(process.env.GA_PLAYWRIGHT_MODULE ||
  require('node:os').homedir()+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const map=read('map.js'),app=read('app.js');
function extract(source,start,end) {
  const a=source.indexOf(start),b=source.indexOf(end,a);
  assert.ok(a>=0 && b>a);
  return source.slice(a,b);
}
const adoption=extract(map,'window.gaAdoptCompanionIdea =','function endFreeflightModeSilently');
const nav=extract(app,'function calcNav(','function getDestinationPoint(');
const normalize=extract(app,'function normalizeAirportSearchText(','function getAirportSearchCodes(');
async function run(browser) {
  const page=await browser.newPage({viewport:{width:320,height:680},isMobile:true,hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>d.accept());
  page.setDefaultTimeout(4000);
  await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width,initial-scale=1"><section id="companionIdeas" hidden></section>'}));
  await page.goto('http://localhost:8662/');
  for (const f of ['styles.css','pax-companion-settings.css']) await page.addStyleTag({content:read(f).replace(/^@import.*$/gm,'')});
  for (const f of ['i18n-core.js','i18n/de.js','i18n/en.js','pax-companion-profile-core.js','pax-companion-store.js','airport-type-filter.js','pax-companion-outing-core.js']) await page.addScriptTag({content:read(f)});
  await page.addScriptTag({content:nav+normalize+adoption});
  await page.evaluate(()=>{
    localStorage.setItem('ga_saved_id','pilot');
    const library=GAPaxCompanionStore.open(localStorage,'pilot');
    library.save(library.state.profiles[0],{enabled:true});
    const none=()=>{};
    const item={id:'a',from:'EDTL',to:'EDNY',plan:{status:'ready',gs:115,dist:79.5,minutes:41},reason:'Bodensee',extra:'Ufergarten',story:'Ich freue mich auf unseren Badetag am See!'};
    let items=[item];
    Object.assign(window,{
      socketId:1,liveTrackerCapabilities:['companion.ideas.v1'],gaCompanionConnection:()=>({pilotId:'pilot',token:window.socketId}),
      gaTrackerAudioRelayClientId:()=>'a',
      gaTrackerAudioRelayRequest:async cmd=>{
        if (cmd.operation==='start') {
          window.started=cmd;
          return {ok:true,profileId:cmd.profileId,revision:cmd.revision,token:'trip',bound:true};
        }
        if (cmd.operation==='stop') window.stopped=cmd.token;
        if (cmd.operation==='remove') items=[];
        const stamp=String(items.length);
        return {ok:true,profileId:cmd.profileId,revision:cmd.revision,stamp,items:cmd.stamp===stamp?undefined:items};
      },
      searchAirportCatalogCandidates:async()=>[
        {code:'EDTL',name:'Lahr',city:'Doppelt',apt:{lat:48.37,lon:7.82}},
        {code:'TEST',name:'UL',apt:{type:6,lat:47,lon:8}},
        {code:'EDTF',name:'Freiburg',city:'Freiburg',apt:{lat:48.02,lon:7.83}},
        {code:'EDNY',name:'Friedrichshafen',city:'Doppelt',apt:{lat:47.67,lon:9.51}}],
      map:{},ffWaypoints:[],freeflightMode:false,ffContextPopup:null,ffMissionChoice:null,
      currentStartICAO:'',currentDestICAO:'',polyline:null,routeWaypoints:[],
      markDirectToFreeflightMissionData:md=>{md.freeflightOnly=true;},
      syncDirectToFreeflightRouteState:none,populateBriefingUI:(title,story)=>{window.story=story;},
      endFreeflightModeSilently:none,refreshDirectToRouteLikeDispatch:none,fitMapToRouteWaypoints:none,showMapToast:none
    });
  });
  await page.addScriptTag({content:read('pax-companion-ideas.js')});
  await page.evaluate(()=>dispatchEvent(new Event('gatrackercapabilitieschange')));
  const box=page.locator('#companionIdeas');
  await box.locator('summary').tap();
  const buttons=box.locator('button'), inputs=box.locator('input');
  assert.equal(await buttons.nth(1).isDisabled(),true);
  assert.match(await box.innerText(),/Gemeinsamer Ausflug mit Maren/);
  assert.match(await box.locator('summary').innerText(),/79.5 NM.*41 Min/);
  assert.equal(await inputs.nth(2).inputValue(),'115');
  assert.match(await box.locator('blockquote').innerText(),/Badetag.*[\s\S]*Maren/);
  await inputs.nth(1).fill('EDTF');
  await buttons.first().tap();
  assert.equal(await buttons.nth(1).isDisabled(),false);
  assert.doesNotMatch(await box.innerText(),/Badetag|Bodensee|Ufergarten/);
  await inputs.nth(1).fill('Doppelt');
  await buttons.first().tap();
  assert.match(await box.innerText(),/nicht eindeutig/);
  assert.equal(await buttons.nth(1).isDisabled(),true);
  await inputs.nth(1).fill('TEST');
  await buttons.first().tap();
  assert.equal(await buttons.nth(1).isDisabled(),true);
  await inputs.nth(1).fill('Friedrichshafen');
  await buttons.first().tap();
  assert.match(await box.innerText(),/EDTL.*EDNY.*NM/);
  assert.match(await box.innerText(),/Badetag/);
  assert.equal(await page.evaluate(()=>routeWaypoints.length),0);
  for(const width of [320,390,768,1280]) {
    await page.setViewportSize({width,height:700});
    assert.ok(await box.evaluate(b=>b.scrollWidth<=b.clientWidth+1 && [...b.querySelectorAll('input,button')].every(e=>e.getBoundingClientRect().height>=43)));
  }
  await page.evaluate(()=>{gaAirportTypes.setSelected(['traffic','ga','ultralight']);});
  await buttons.nth(1).click();
  assert.equal(await buttons.nth(1).isDisabled(),true);
  await buttons.first().click();
  await page.evaluate(()=>{window.freeflightMode=true;});
  await buttons.nth(1).click();
  assert.equal(await page.evaluate(()=>routeWaypoints.length),0);
  await page.evaluate(()=>{window.freeflightMode=false;});
  await buttons.nth(1).click();
  await page.waitForFunction(()=>window.started);
  assert.deepEqual(await page.evaluate(()=>[started.from,started.to,started.ideaId]),['EDTL','EDNY','a']);
  assert.deepEqual(await page.evaluate(()=>routeWaypoints.map(p=>p.icao)),['EDTL','EDNY']);
  assert.ok(await page.evaluate(()=>currentMissionData.freeflightOnly && story.includes('Bodensee') && story.includes('Badetag') && story.includes('Ufergarten')));
  await page.evaluate(()=>{
    window.socketId++;
    dispatchEvent(new Event('gatrackercapabilitieschange'));
    window.currentMissionData=null;
    dispatchEvent(new Event('gatrackercapabilitieschange'));
    window.lastTrackerMissionAuthority={activeRun:{runId:'new'}};
    dispatchEvent(new Event('gatrackercapabilitieschange'));
  });
  assert.equal(await page.evaluate(()=>window.stopped),'trip');
  assert.equal(await box.isHidden(),true);
  assert.equal(await box.textContent(),'');
  await page.evaluate(()=>{
    window.lastTrackerMissionAuthority=null;
    dispatchEvent(new Event('gatrackercapabilitieschange'));
  });
  await box.locator('summary').click();
  await page.evaluate(()=>{
    localStorage.setItem('ga_saved_id','another');
    dispatchEvent(new Event('storage'));
  });
  assert.equal(await box.isHidden(),true);
  assert.equal(await box.textContent(),'');
  await page.evaluate(()=>{
    localStorage.setItem('ga_saved_id','pilot');
    window.GAI18n.setLanguage('en');
    dispatchEvent(new Event('storage'));
  });
  await box.locator('summary').click();
  assert.match(await box.innerText(),/Shared trip with Maren/);
  await buttons.nth(3).click();
  await box.waitFor({state:'hidden'});
  const attempts=await page.evaluate(async()=>{
    let n=0;
    window.gaTrackerAudioRelayRequest=async()=>{n++;throw Error('offline');};
    window.socketId++;
    const notify=()=>dispatchEvent(new Event('gatrackercapabilitieschange'));
    notify();
    await new Promise(resolve=>setTimeout(resolve,20));
    notify();
    return n;
  });
  assert.equal(attempts,1,'same connection respects retry delay');
  assert.deepEqual(errors,[]);
  console.log(browser.browserType().name()+' flight ideas passed');
}
(async()=>{
  for(const engine of [chromium,webkit]) {
    const browser=await engine.launch(engine===chromium?{channel:'chrome',headless:true}:{headless:true});
    try { await run(browser); } finally { await browser.close(); }
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
