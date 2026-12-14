'use strict';
// Synthetic traces only. No tracker process, user data, network or speech.
const {createInitiative}=require('../ga-tracker-client/tracker-companion-initiative');
const profiles=require('../pax-companion-profile-core');
const cruise={sessionId:'a',freeFlight:true,simPaused:false,muted:false,inMenuOrMap:false,
  onGround:false,aglFt:3000,bankDeg:2,vsFpm:20,gsKts:105,
  speaking:false,recording:false,confirmation:false,radio:false,warning:false,audioBusy:false};
const scenarios={
  circuit:[[60,{onGround:true}],[60,{vsFpm:700}],[180,{aglFt:1000}],[60,{vsFpm:-600}],[60,{onGround:true}]],
  long:[[1200,{}],[10,{bankDeg:18}],[2390,{}]],
  conversation:[[100,{}],[15,{recording:true}],[12,{speaking:true}],[600,{}]],
  interruption:[[124,{}],[10,{warning:true}],[400,{}]],
  changing:[[70,{}],[60,{freeFlight:false}],[200,{sessionId:'b'}],[200,{sessionId:'c'}]],
  stages:[[900,{}],[60,{vsFpm:600}],[900,{}],[60,{bankDeg:20}],[900,{}],
    [60,{vsFpm:-600}],[900,{}],[60,{vsFpm:600}],[300,{}]]
};
function simulate(scenario,initiative,draw=0.5) {
  let ms=0;
  const policy=createInitiative({now:()=>ms,random:()=>draw});
  const events=[];
  let pending;
  for (const [seconds,patch] of scenario) {
    for(let i=0;i<seconds*2;i++,ms+=500) {
      const row=policy.observe({...cruise,...patch,initiative,observedAt:ms});
      if (row.event || row.cancelled) events.push({seconds:ms/1000,event:row.event || 'cancel',reason:row.reason});
      if (row.opportunity) pending={token:row.opportunity,at:ms};
      if (pending && ms-pending.at>=6000) {
        policy.finish(pending.token);
        pending=null;
      }
    }
  }
  return events;
}
if (require.main===module) {
  for(const name of ['michael','maren','julia']) {
    const {traits:{initiative},name:label}=profiles.fromTemplate(name);
    console.log(label,initiative);
    for(const [key,scenario] of Object.entries(scenarios)) {
      console.log(key,simulate(scenario,initiative).map(s=>s.seconds+'s '+s.event+' '+s.reason).join(', ') || '—');
    }
    const grid=Array.from({length:100},(_,i)=>simulate([[121,{}]],initiative,(i+.5)/100));
    console.log('eligible/100 (uniform grid)',grid.filter(rows=>rows[0]?.reason==='eligible').length);
  }
}
module.exports={simulate,scenarios,cruise};
