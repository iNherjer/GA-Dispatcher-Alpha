// Training banner in the real page: every action must stay reachable, in the web app and in the EFB host,
// on small panes, with a saved position and height, with a large font and while collapsed.
const {app,BrowserWindow,session}=require('electron');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const efb=require('../ga-tracker-client/tracker-efb-web-client');
const root=path.resolve(__dirname,'..'),output=process.env.GA_UI_PROOF||'';if(output)fs.mkdirSync(output,{recursive:true});
// Return flight: the altitude exercise is scheduled again, but the aircraft is below the minimum.
const guidance=require('./fixtures/training-guidance-views.json');
const ACTIONS=['training_repeat_instruction','training_ready','training_abort','training_repeat_exercise','training_extra','training_end'];
const SIZES=[[1280,800],[820,1180],[440,894],[500,360],[360,560],[320,400]];
const STORED=[null,{position:{left:'8px',top:'9999px'}},{position:{left:'8px',top:'520px'},height:640},{height:90},{height:1400}];
let mode='web';
app.whenReady().then(async()=>{
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/'){
   res.setHeader('Content-Type','text/html');
   res.end(mode==='web'?'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/source/styles.css"></head><body><script src="/source/mission-training-guidance-ui.js"></script></body></html>'
    :efb.createTrackerEfbWebClientPage());return;
  }
  if(pathname.startsWith('/source/')){res.setHeader('Content-Type',pathname.endsWith('.css')?'text/css':'text/javascript');res.end(fs.readFileSync(path.join(root,path.basename(pathname))));return;}
  const asset=efb.getTrackerEfbWebClientAsset(pathname);
  if(asset){res.setHeader('Content-Type',asset.contentType);let body=asset.body;
   if(pathname.endsWith('/host.js'))body=body.toString().replace(/\}\)\(\);\s*$/,'pollingClosed=true;window.__trainingTest={render:renderTrainingGuidance,scale:setEfbFontScale};})();');
   res.end(body);return;}
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({payload:{available:false},items:[],ok:true}));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 session.defaultSession.webRequest.onBeforeRequest((d,cb)=>cb({cancel:!d.url.startsWith(base)&&!d.url.startsWith('data:')}));
 const win=new BrowserWindow({width:440,height:894,show:false,useContentSize:true,webPreferences:{nodeIntegration:false,contextIsolation:true}});
 const failures=[];let checked=0;
 for(mode of ['web','efb']) {
  await win.webContents.session.clearStorageData();win.setContentSize(1280,800);await win.loadURL(base);
  if(mode==='efb')await new Promise(r=>setTimeout(r,600));
  await win.webContents.insertCSS('.training-guidance,.training-guidance *{animation:none !important;transition:none !important}');
  for(const [width,height] of SIZES) {
   win.setContentSize(width,height);
   await win.webContents.executeJavaScript(`(async function(){for(var i=0;i<100&&(innerWidth!==${width}||innerHeight!==${height});i++)await new Promise(function(r){setTimeout(r,10);});})()`);
   for(const scale of mode==='efb'?[1,1.6]:[1]) {
    // A fresh banner per case: removing the node lets the UI restore the stored position and height again.
    const cases=[];
    for(const [index,stored] of STORED.entries()) for(const collapsed of [false,true]) for(const name of Object.keys(guidance)) cases.push({index,stored,collapsed,name});
    for(const item of cases) {
     const view=guidance[item.name],needed=view.needed;
     const result=await win.webContents.executeJavaScript(`(function(){
      var view=${JSON.stringify(view)},actions=${JSON.stringify(ACTIONS)},s=${JSON.stringify(item.stored)};
      var old=document.getElementById('trainingGuidanceBanner');if(old)old.remove();
      localStorage.removeItem('ga_training_guidance_position_v2');localStorage.removeItem('ga_training_guidance_height');
      if(s&&s.position)localStorage.setItem('ga_training_guidance_position_v2',JSON.stringify(s.position));
      if(s&&s.height)localStorage.setItem('ga_training_guidance_height',String(s.height));
      function draw(){ if(${mode==='efb'}) __trainingTest.render({executionAuthority:'tracker',poiTask:{trainingGuidance:view},allowedActions:actions});
        else GATrainingGuidanceUi.render(view,{id:'trainingGuidanceBanner',allowedActions:actions}); }
      if(${mode==='efb'}) __trainingTest.scale(${scale});
      draw();var node=document.getElementById('trainingGuidanceBanner');
      if(${item.collapsed}) node.querySelector('[data-training-action="collapse"]').click();
      view.history=view.history.concat({at:1,text:'Neue Ansage'});draw();
      var hidden=[],buttons=[].slice.call(node.querySelectorAll('button[data-training-action]'));
      buttons.forEach(function(b){var body=b.closest('.training-guidance-body');if(body)body.scrollTop=b.offsetTop-body.offsetTop;var r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=r.width&&document.elementFromPoint(x,y);
        if(!hit||(hit!==b&&!b.contains(hit))||r.bottom>innerHeight+1||r.top<-1||r.left<-1||r.right>innerWidth+1)hidden.push(b.getAttribute('data-training-action'));});
      return {hidden:hidden,buttons:buttons.map(function(b){return b.getAttribute('data-training-action');})};
     })()`);
     checked++;
     // Folded in, the main actions stay; the list of flown exercises comes back with the details.
     const missing=needed.filter(action=>!(item.collapsed&&action==='again')).filter(action=>!result.buttons.includes(action)||result.hidden.includes(action));
     const label=[mode,scale,width+'x'+height,'stored'+item.index,item.collapsed?'collapsed':'open',item.name].join(' ');
     if(missing.length)failures.push(label+': '+missing.join(', '));
     if(output&&item.index===0)fs.writeFileSync(path.join(output,label.replace(/ /g,'_')+'.png'),(await win.webContents.capturePage()).toPNG());
    }
   }
  }
 }
 server.close();
 console.log('checked',checked,'failures',failures.length);failures.slice(0,Number(process.env.GA_UI_LINES)||60).forEach(line=>console.log(line));
 assert.equal(failures.length,0);
 console.log('TRAINING_GUIDANCE_UI_SELFTEST_OK');app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});
