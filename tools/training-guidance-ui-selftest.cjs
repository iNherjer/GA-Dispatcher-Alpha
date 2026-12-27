// Training banner in the real page: every action must stay reachable, in the web app and in the EFB host,
// on small panes, with a saved position and height, with a large font and while collapsed.
// GA_UI_MODE=web or efb checks one side only, so both can run at the same time.
const {app,BrowserWindow,session}=require('electron');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const efb=require('../ga-tracker-client/tracker-efb-web-client');
const root=path.resolve(__dirname,'..'),output=process.env.GA_UI_PROOF||'';if(output)fs.mkdirSync(output,{recursive:true});
// Return flight: the altitude exercise is scheduled again, but the aircraft is below the minimum.
const guidance=require('./fixtures/training-guidance-views.json');
const ACTIONS=['training_repeat_instruction','training_ready','training_abort','training_repeat_exercise','training_choose_exercise','training_extra','training_end'];
const SIZES=[[1280,800],[820,1180],[440,894],[500,360],[360,560],[320,400]];
const STORED=[null,{position:{left:'8px',top:'9999px'}},{position:{left:'8px',top:'520px'},height:640},{height:90},{height:1400}];
const MODES=process.env.GA_UI_MODE?[process.env.GA_UI_MODE]:['web','efb'];
let mode='web';
if(process.env.GA_UI_MODE)app.setPath('userData',fs.mkdtempSync(path.join(require('node:os').tmpdir(),'training-ui-')));
// Real mouse clicks while the values keep changing: every click acts exactly once.
async function clicks(win) {
 const view=guidance['t6-hold'],ready=guidance['t6-ready'],done=guidance['t6-done'];
 const js=code=>win.webContents.executeJavaScript(code),wait=ms=>new Promise(r=>setTimeout(r,ms));
 win.setContentSize(820,900);await wait(150);
 await js(`(function(){var old=document.getElementById('trainingGuidanceBanner');if(old)old.remove();localStorage.clear();${mode==='efb'?'__trainingTest.scale(1);':''}
  window.__log=[];window.__seen={};['mousedown','mouseup'].forEach(function(n){document.addEventListener(n,function(){__seen[n]=(__seen[n]||0)+1;},true);});window.__n=0;window.__draw=function(view){__view=view;__n++;view=JSON.parse(JSON.stringify(view));
   if(view.step){view.step.rest='Noch '+(60-__n%50)+' s';if(view.step.values[0])view.step.values[0].now=(3900+__n)+' ft';}
   view.notice=__n%3?'':'Eine Meldung, die kommt und geht und die Knöpfe verschiebt.';view.history=view.history.concat({at:__n,text:'Ansage '+__n});
   function note(name){return function(v){__log.push(name+(v?':'+v:''));return new Promise(function(r){setTimeout(r,120);});};}
   GATrainingGuidanceUi.render(view,{id:'trainingGuidanceBanner',allowedActions:${JSON.stringify(ACTIONS)},onStart:note('start'),onRepeat:note('repeat'),onAbort:note('abort'),onRestart:note('restart'),onEnd:note('end'),onExtra:note('extra'),onRepeatExercise:note('again'),onChooseExercise:note('choose')});};
  __draw(${JSON.stringify(view)});window.__timer=setInterval(function(){__draw(__view);},25);})();0`);
 // A hidden window now and then gets its input late or never. Go on only when the page has seen the mouse:
 // a press and release that arrived without a click still counts as a lost click.
 const mouse=async(type,at)=>{
  const seen=()=>js(`__seen['${type.toLowerCase()}']||0`),before=await seen();
  for(let attempt=0;attempt<4;attempt++){
   win.webContents.sendInputEvent({type,button:'left',clickCount:1,...at});
   for(let i=0;i<50;i++){if(await seen()>before)return;await wait(10);}
  }
  throw new Error(mode+' '+type+' never reached the page');
 };
 const press=async(name,hold=90)=>{
  // Measure and press while the layout holds still for the pointer, as a finger on the screen would.
  const at=await js(`(function(){clearInterval(__timer);var b=document.querySelector('#trainingGuidanceBanner [data-training-action="${name}"]');if(!b)return null;b.scrollIntoView({block:'nearest'});var r=b.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()`);
  assert.ok(at,mode+' button missing: '+name);
  await mouse('mouseDown',at);
  await js(`__timer=setInterval(function(){__draw(__view);},25);0`);await wait(hold);
  await mouse('mouseUp',at);await wait(60);
 };
 const take=()=>js('__log.splice(0)');
 for(let i=0;i<12;i++){await press('repeat',i%2?90:20);await wait(140);assert.deepEqual(await take(),['repeat'],mode+' repeat click '+i);}
 for(const name of ['abort','end']) {
  await press(name);assert.deepEqual(await take(),[],name+' asks first');
  await press('yes',20);assert.deepEqual(await take(),[],name+': second half of a double click is no answer');
  await wait(400);await press('yes');await wait(140);assert.deepEqual(await take(),[name]);
  await press(name);await wait(420);await press('no');await wait(140);assert.deepEqual(await take(),[],name+' declined');
 }
 // An open question about an exercise that has ended meanwhile disappears.
 await press('abort');await js(`__draw(${JSON.stringify(ready)});0`);await wait(500);
 assert.equal(await js(`document.querySelector('#trainingGuidanceBanner .training-guidance-question').hidden`),true,'question of the finished attempt is gone');
 await press('start');await wait(140);assert.deepEqual(await take(),['start']);
 await js(`__draw(${JSON.stringify(done)});0`);await wait(400);
 await press('choose');await wait(420);await press('again');await wait(140);assert.deepEqual(await take(),['again:'+done.repeatable[0].id]);
 await press('choose');await wait(420);await press('extra');await wait(140);assert.deepEqual(await take(),['extra']);
 await js(`__draw(${JSON.stringify(guidance['t7-choose'])});0`);await wait(400);
 await press('choose');await wait(420);await press('pick');await wait(140);assert.deepEqual(await take(),['choose:'+guidance['t7-choose'].selectable[0].id]);
 await js('clearInterval(__timer);0');console.log(mode,'clicks ok');
}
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
 for(mode of MODES) {
  await win.webContents.session.clearStorageData();win.setContentSize(1280,800);await win.loadURL(base);
  if(mode==='efb')await new Promise(r=>setTimeout(r,600));
  await win.webContents.insertCSS('.training-guidance,.training-guidance *{animation:none !important;transition:none !important}');
  for(const [width,height] of process.env.GA_UI_CLICKS_ONLY?[]:SIZES) {
   win.setContentSize(width,height);
   await win.webContents.executeJavaScript(`(async function(){for(var i=0;i<100&&(innerWidth!==${width}||innerHeight!==${height});i++)await new Promise(function(r){setTimeout(r,10);});})()`);
   for(const scale of mode==='efb'?[1,1.6]:[1]) {
    // A fresh banner per case: removing the node lets the UI restore the stored position and height again.
    const cases=[];
    for(const [index,stored] of STORED.entries()) for(const collapsed of [false,true]) for(const name of Object.keys(guidance)) cases.push({index,stored,collapsed,name});
    for(const item of cases) {
     const view=guidance[item.name],needed=view.needed;
     const result=await win.webContents.executeJavaScript(`(function(){
      var view=${JSON.stringify(view)},actions=${JSON.stringify(ACTIONS.filter(action=>action!=='training_extra'||view.repeatable))},s=${JSON.stringify(item.stored)};
      var old=document.getElementById('trainingGuidanceBanner');if(old)old.remove();
      localStorage.removeItem('ga_training_guidance_position_v2');localStorage.removeItem('ga_training_guidance_height');
      if(s&&s.position)localStorage.setItem('ga_training_guidance_position_v2',JSON.stringify(s.position));
      if(s&&s.height)localStorage.setItem('ga_training_guidance_height',String(s.height));
      function draw(){ if(${mode==='efb'}) __trainingTest.render({executionAuthority:'tracker',poiTask:{trainingGuidance:view},allowedActions:actions});
        else GATrainingGuidanceUi.render(view,{id:'trainingGuidanceBanner',allowedActions:actions}); }
      if(${mode==='efb'}) __trainingTest.scale(${scale});
      draw();var node=document.getElementById('trainingGuidanceBanner');
      if(${!item.collapsed}) node.querySelector('[data-training-action="collapse"]').click();
      view.history=view.history.concat({at:1,text:'Neue Ansage'});draw();
      var step=node.querySelector('.training-guidance-step'),off=[];
      // The active step is complete on screen, unscrolled and not covered.
      ['action','values','rest'].forEach(function(name){var part=step.querySelector('.training-guidance-'+name),r=part.getBoundingClientRect();if(!r.height||(name==='rest'&&!part.textContent))return;
        var hit=document.elementFromPoint(r.left+Math.min(r.width/2,20),r.top+r.height/2);
        if(!hit||!step.contains(hit)||r.top<-1||r.bottom>innerHeight+1||r.left<-1||r.right>innerWidth+1||name==='values'&&part.scrollWidth>part.clientWidth+1)off.push('step:'+name);});
      if(!step.querySelector('.training-guidance-action').textContent)off.push('step:empty');
      function covered(selector){return [].slice.call(node.querySelectorAll(selector)).filter(function(b){b.scrollIntoView({block:'nearest'});var r=b.getBoundingClientRect(),h=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return !(h===b&&r.bottom<=innerHeight+1&&r.top>=-1);});}
      var hidden=[],buttons=[].slice.call(node.querySelectorAll('button[data-training-action]'));
      buttons.forEach(function(b){var body=b.closest('.training-guidance-body');if(body)body.scrollTop=b.offsetTop-body.offsetTop;var r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=r.width&&document.elementFromPoint(x,y);
        if(!hit||(hit!==b&&!b.contains(hit))||r.bottom>innerHeight+1||r.top<-1||r.left<-1||r.right>innerWidth+1)hidden.push(b.getAttribute('data-training-action'));});
      // Each question opens its card with every answer in reach.
      ['abort','end','choose'].forEach(function(name){var b=node.querySelector('.training-guidance-actions [data-training-action="'+name+'"]');if(!b)return;b.click();
        var card=node.querySelector('.training-guidance-question');if(card.hidden||!card.getBoundingClientRect().height){off.push('card:'+name);return;}
        covered('.training-guidance-choices button').forEach(function(x){off.push('card:'+name+':'+x.textContent);});node.querySelector('[data-training-action="no"]').click();if(!card.hidden)off.push('card stays:'+name);});
      return {off:off,hidden:hidden,buttons:buttons.map(function(b){return b.getAttribute('data-training-action');})};
     })()`);
     checked++;
     const missing=needed.filter(action=>!result.buttons.includes(action)||result.hidden.includes(action)).concat(result.off);
     const label=[mode,scale,width+'x'+height,'stored'+item.index,item.collapsed?'collapsed':'open',item.name].join(' ');
     if(missing.length)failures.push(label+': '+missing.join(', '));
     if(output&&item.index===0)await new Promise(r=>setTimeout(r,120));
     if(output&&item.index===0)fs.writeFileSync(path.join(output,label.replace(/ /g,'_')+'.png'),(await win.webContents.capturePage()).toPNG());
    }
   }
  }
  await clicks(win);
 }
 server.close();
 console.log('checked',checked,'failures',failures.length);failures.slice(0,Number(process.env.GA_UI_LINES)||60).forEach(line=>console.log(line));
 assert.equal(failures.length,0);
 console.log('TRAINING_GUIDANCE_UI_SELFTEST_OK');app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});
