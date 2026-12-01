'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const code=app.slice(app.indexOf('const MISSION_GENERATION_PROGRESS_PHASES'),app.indexOf("function setDispatchLampState("));
function page(){
 const style={setProperty(){}},classList={add(){},remove(){},toggle(){}};
 const el={missionGenerationProgress:{dataset:{},style,classList,hidden:true,setAttribute(){}},searchIndicator:{innerText:''}};
 let now=0,id=0;const timers=new Map(),busy={on:true};
 class D extends Date{static now(){return now;}}
 const c={window:{gaIsDispatchBusy:()=>busy.on},document:{getElementById:k=>el[k]||null},Date:D,Math,
  setInterval:fn=>{timers.set(++id,fn);return id;},clearInterval:t=>timers.delete(t)};
 vm.createContext(c);vm.runInContext(code,c);
 const run=s=>{for(let i=0;i<s;i++){now+=1000;for(const fn of [...timers.values()])fn();}};
 return {c,run,timers,busy,text:()=>el.searchIndicator.innerText,share:()=>Number(el.missionGenerationProgress.dataset.progress)};
}
test('a long AI wait changes its line every few seconds and the bar keeps moving',()=>{
 const p=page();p.c.setMissionGenerationProgress('writer_strand');
 p.c.startMissionAiStep('Plane drei Dinge','cargo-v1');assert.match(p.text(),/Anlass/);
 const seen=new Set(),from=p.share();for(let i=0;i<15;i++){p.run(1);seen.add(p.text());}
 assert.ok(seen.size>=4);assert.ok(p.share()>from+5);const mid=p.share();
 p.c.startMissionAiStep('Schreibe flightBriefing','cargo-v1');assert.match(p.text(),/Geschichte zu deinem Flug/);
 p.c.startMissionAiStep('x','ground-visual-cargo-v1');assert.match(p.text(),/Geschichte zu deinem Flug/);
 p.run(60);assert.ok(p.share()>mid&&p.share()<90);assert.equal(p.timers.size,1);
 p.c.setMissionGenerationProgress('writer_strand',{completed:true});assert.equal(p.timers.size,0);assert.equal(Math.round(p.share()),90);
});
test('end, error, abort and foreign AI requests leave no running line',()=>{
 for(const end of [c=>c.setMissionGenerationProgress('error',{error:true}),c=>c.setMissionGenerationProgress({visible:false}),c=>c.setMissionGenerationProgress('assemble_mission')]){
  const p=page();p.c.setMissionGenerationProgress('writer_v4_main');p.c.startMissionAiStep('flightBriefing','x');end(p.c);assert.equal(p.timers.size,0);
 }
 const p=page();p.c.setMissionGenerationProgress('writer_v4_main');p.c.startMissionAiStep('flightBriefing','x');p.busy.on=false;p.run(1);assert.equal(p.timers.size,0);
 const q=page();q.c.startMissionAiStep('flightBriefing','x');assert.equal(q.timers.size,0);assert.equal(q.text(),'');
});
test('every line has an English text',()=>{
 const en={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../i18n/en-phrases.js'),'utf8'),{GAI18n:{registerPhrases:(l,e)=>Object.assign(en,e)},globalThis:{GAI18n:{registerPhrases:(l,e)=>Object.assign(en,e)}}});
 const p=page(),lines=vm.runInContext('Object.values(MISSION_AI_STEP_LINES).flat()',p.c);
 for(const line of lines)assert.ok(en[line],line);
});
