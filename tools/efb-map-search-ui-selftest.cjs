'use strict';
// Map search in the EFB: the open panel must be fully visible on tablet, toolbar and popout at every scale.
// Run with Electron; GA_EFB_SHOTS=<folder> writes screenshots.
const {app,BrowserWindow,session}=require('electron');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=process.env.GA_EFB_SHOTS||'';if(out)fs.mkdirSync(out,{recursive:true});let failed=false;
const efb=require(path.join(root,'ga-tracker-client/tracker-efb-web-client'));
app.whenReady().then(async()=>{
  const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://localhost');
  if(u.pathname==='/'){r.setHeader('Content-Type','text/html');r.end(efb.createTrackerEfbWebClientPage());return;}
  const a=efb.getTrackerEfbWebClientAsset(u.pathname);if(a){r.setHeader('Content-Type',a.contentType);r.end(a.body);return;}
  r.setHeader('Content-Type','application/json');r.end(JSON.stringify({available:false,ok:true,items:[]}));});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+srv.address().port;
 session.defaultSession.webRequest.onBeforeRequest((d,cb)=>cb({cancel:!d.url.startsWith(base)&&!d.url.startsWith('data:')}));
 app.on('window-all-closed',()=>{});for(const [surface,scale,w,h] of [['physical',1,1000,740],['physical',1.5,1000,740],['toolbar',1,640,800],['popout',1,420,700],['toolbar',1.5,900,600]]){
  const win=new BrowserWindow({width:w,height:h,show:false,webPreferences:{contextIsolation:true}});
  await win.loadURL(base);await new Promise(r=>setTimeout(r,700));
  const res=await win.webContents.executeJavaScript(`(async()=>{
   const api=window.GAEfbUiScale||window.GATrackerEfbUiScale;api.apply(${scale},'${surface}',false);
   window.gaMapSearchAirports=async()=>['EDTL','EDTF','EDTO','EDTW','EDTS','EDTY'].map(c=>({code:c,name:'Testplatz '+c,city:'Ort',country:'DE',lat:48,lon:8}));
   gaToggleMapSearch();const i=document.getElementById('mapSearchInput');i.value='EDT';i.dispatchEvent(new Event('input'));
   await new Promise(r=>setTimeout(r,900));
   const p=document.getElementById('mapSearchPanel'),r=p.getBoundingClientRect(),h=document.querySelector('.pinboard-header').getBoundingClientRect();
   const at=(x,y)=>{const e=document.elementFromPoint(x,y);return !!(e&&p.contains(e));};
   return {header:Math.round(h.bottom),panel:[r.left,r.top,r.right,r.bottom].map(Math.round),win:[innerWidth,innerHeight],overflow:getComputedStyle(document.querySelector('.pinboard-header')).overflowY,topHit:at(r.left+30,r.top+15),midHit:at(r.left+30,(r.top+r.bottom)/2),bottomHit:at(r.left+30,r.bottom-12),options:p.querySelectorAll('.map-search-option').length};
  })()`).catch(e=>String(e));
  console.log(surface,scale,JSON.stringify(res));
  if(!res.topHit||!res.midHit||!res.bottomHit||res.panel[3]>res.win[1]||res.panel[2]>res.win[0])failed=true;
  if(out)fs.writeFileSync(path.join(out,surface+'-'+scale+'-'+w+'.png'),(await win.webContents.capturePage()).toPNG());win.destroy();
 }
 console.log(failed?'EFB map search: FAILED':'EFB map search: passed');app.exit(failed?1:0);
}).catch(e=>{console.error(e);app.exit(1)});
