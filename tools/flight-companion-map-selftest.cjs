'use strict';
// Web relay mocked at the transport boundary. Real menu, audio client and tracker control.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium,webkit}=require(process.env.GA_PLAYWRIGHT_MODULE ||
  require('node:os').homedir()+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {createCompanionIntercom}=require('../ga-tracker-client/tracker-companion-intercom');
const {handleVoiceRelay}=require('../ga-tracker-client/tracker-voice-relay-core');
const profiles=require('../pax-companion-profile-core');
const read=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');

async function test(browser) {
  const page=await browser.newPage({viewport:{width:320,height:640},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',route=>route.abort());
  await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1">');
  await page.addStyleTag({content:read('styles.css').replace(/^@import .*$/gm,'')});
  await page.evaluate(html=>{
    const host=new DOMParser().parseFromString(html,'text/html').getElementById('mapVoiceMenu');
    document.body.append(host);
    Object.assign(host.style,{display:'block',top:'0',right:'0',maxHeight:'95vh',overflowY:'auto'});
    window.gaCockpitSessionClient={role:'web',clientId:'phone'};
    window.liveTrackerConnected=true;
    window.liveTrackerCapabilities=['companion.v1'];
    window.GATrackerAudioPlayer={createPlayer:()=>({update(){},stop(){}})};
  },read('index.html'));
  const router=createCompanionIntercom({pilotId:'a',readRun:()=>null,
    voice:{provider:'gemini',fetchRemote:async()=>{throw Error('offline');}}});
  const select=(profile,revision)=>router.configure('a',{revision,selection:{schema:'ga.companion-selection.v1',enabled:!!profile,profile}});
  const report=()=>page.evaluate(companion=>window.gaTrackerAudioClient.apply({schema:'ga.audio-control.v1',
    revision:1,updatedAt:1,settings:{enabled:true,paxEnabled:true,audioStyle:'clear'},target:{mode:'pc',deviceId:'pc'},companion}),router.publicStatus());
  await page.exposeFunction('gaTrackerAudioRelayRequest',command=>handleVoiceRelay(null,command,null,null,router));
  await page.addScriptTag({content:read('ga-tracker-client/tracker-audio-client.js')});
  await report();
  assert.equal(await page.locator('#gaCompanionPanel').count(),0);
  select(profiles.fromTemplate(),1);
  router.observe({lat:48,lon:8,onGround:true,inMenuOrMap:false,simPaused:false,observedAt:Date.now()});
  await report();
  const panel=page.locator('#gaCompanionPanel');
  assert.match(await panel.innerText(),/Maren/);
  const stale=router.snapshot();
  for (const mode of ['off','on','quiet']) {
    const selector='#gaCompanion-'+mode;
    const rect=await page.locator(selector).boundingBox();
    assert.ok(rect.height>=44 && rect.x>=0 && rect.x+rect.width<=320,JSON.stringify(rect));
    await page.tap(selector);
    await page.waitForSelector(selector+'[aria-pressed=true]');
    assert.equal(router.snapshot().mode,mode);
  }
  await page.evaluate(old=>window.gaTrackerAudioClient.apply({schema:'ga.audio-control.v1',revision:1,updatedAt:1,
    settings:{enabled:true,audioStyle:'clear'},target:{mode:'pc',deviceId:'pc'},companion:old}),stale);
  assert.equal(await page.locator('#gaCompanion-quiet').getAttribute('aria-pressed'),'true');
  select(profiles.fromTemplate('lena'),2);
  await report();
  assert.doesNotMatch(await panel.innerText(),/Maren/);
  select(null,3);
  await report();
  assert.equal(await panel.isVisible(),false);
  await page.evaluate(old=>window.gaTrackerAudioClient.apply({schema:'ga.audio-control.v1',revision:1,updatedAt:1,
    settings:{enabled:true,audioStyle:'clear'},target:{mode:'pc',deviceId:'pc'},companion:old}),stale);
  assert.equal(await panel.isVisible(),false);
  assert.doesNotMatch(await panel.textContent(),/Maren|Lena/);
  assert.deepEqual(errors,[]);
  console.log(browser.browserType().name()+' phone companion checks passed');
}
(async()=>{
  for (const engine of [chromium,webkit]) {
    const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});
    try { await test(browser); } finally { await browser.close(); }
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
