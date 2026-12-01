const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
const core=require('../mission-occasion-core.js'),charter=require('../mission-charter-ideas-core.js'),club=require('../mission-club-ideas-core.js');
const table=[{id:'a',label:'A',essence:'ea',weight:2},{id:'b',label:'B',essence:'eb'},{id:'c',label:'C',essence:'ec'}];
const share=(plan,recent,id)=>{let n=0;for(let i=0;i<4000;i++)if(plan.pick(recent,1)[0].id===id)n++;return n/4000;};
test('weights, damping by age, distinct kinds, exclusions',()=>{
 const plan=core.create(table,{field:'k'});
 assert.ok(Math.abs(share(plan,[],'a')-0.5)<0.05);
 const last=share(plan,[{k:'a'}],'a'),older=share(plan,[{k:'a'},{k:'b'},{k:'c'},{k:'b'},{k:'c'}].map(x=>x),'a');
 assert.ok(last<0.14,String(last));assert.ok(older>last,`${older} > ${last}`);
 assert.deepEqual(plan.pick([{k:{id:'a',label:'A'}}],3).map(e=>e.id).sort(),['a','b','c']);
 assert.equal(plan.pick([],9).length,3);assert.deepEqual(plan.pick([],3,Math.random,['a','b']).map(e=>e.id),['c']);
 for(const broken of [null,undefined,'x',[null],[{}],[{k:'unbekannt'}]])assert.equal(plan.pick(broken,1).length,1);
});
test('prompt sees essence without weight, an idea keeps id and label, unknown kinds are ignored',()=>{
 const plan=core.create(table);
 assert.deepEqual(plan.get({id:'a',essence:'vom Modell',weight:99}),{id:'a',label:'A',essence:'ea'});
 assert.deepEqual(plan.keep('b'),{id:'b',label:'B'});assert.equal(plan.get({id:'x'}),null);assert.equal(plan.keep(null),null);
 assert.equal(JSON.stringify(plan.entries).includes('weight'),false);
});
test('charter keeps its distribution: same random numbers, same draw as before the extraction',()=>{
 const old=(recent,count,random,exclude=[])=>{const weights={urlaub:1.6,vip:1.5,neuanfang:0.8,beruf:3};const used=recent.map(r=>r.occasion).filter(Boolean).reverse();
  const pool=charter.OCCASIONS.filter(o=>!exclude.includes(o.id)).map(o=>{const age=used.indexOf(o.id),weight=weights[o.id]??1;return {o,w:weight*(age<0?1:age<3?0.1:age<6?0.4:0.8)};}),out=[];
  while(out.length<Math.min(count,pool.length+out.length)&&pool.length){const total=pool.reduce((a,x)=>a+x.w,0);let r=random()*total,i=0;for(;i<pool.length-1;i++){r-=pool[i].w;if(r<0)break;}out.push(pool[i].o.id);pool.splice(i,1);}return out;};
 const seq=seed=>()=>((seed=(seed*9301+49297)%233280)/233280);
 const recent=['urlaub','vip','fest','beruf','paar','hobby','urlaub'].map(occasion=>({occasion}));
 for(let i=0;i<500;i++)assert.deepEqual(charter.pickOccasions(recent.slice(0,i%8),1+i%4,seq(i),i%3?[]:['kultur']).map(o=>o.id),old(recent.slice(0,i%8),1+i%4,seq(i),i%3?[]:['kultur']));
});
test('report names the drawn kind of any strand, free texts called occasion are no kind',()=>{
 assert.deepEqual(core.describe({charterIdea:{schema:'charter-idea.v1',occasion:{id:'vip',label:'VIP-Charter'}}}),{id:'vip',label:'VIP-Charter'});
 assert.deepEqual(core.describe({clubIdea:{schema:'club-idea.v1',occasion:'Ein Besuch.',occasionKind:{id:'gesellig',label:'Geselligkeit'}}}),{id:'gesellig',label:'Geselligkeit'});
 for(const none of [null,{},{clubIdea:{schema:'club-idea.v1',occasion:'Ein Besuch.'}},{privateOuting:{schema:'private-outing.v6',occasion:'x'}}])assert.equal(core.describe(none),null);
});
test('browser order: core loads before both strands and is part of the offline shell',()=>{
 const html=fs.readFileSync('index.html','utf8'),at=name=>html.indexOf(`src="${name}`);
 assert.ok(at('mission-occasion-core.js')>0&&at('mission-occasion-core.js')<at('mission-club-ideas-core.js')&&at('mission-occasion-core.js')<at('mission-charter-ideas-core.js'));
 assert.ok(fs.readFileSync('sw.js','utf8').includes("'./mission-occasion-core.js'"));
 const w={};const c=vm.createContext({window:w});vm.runInContext(fs.readFileSync('mission-occasion-core.js','utf8'),c);
 assert.equal(typeof w.GAMissionOccasionCore.create,'function');
 assert.equal(new Set(club.pickOccasionKinds([],6).map(k=>k.id)).size,6);
 assert.match(fs.readFileSync('profile.js','utf8'),/- Anlassart:/);
});
const cargo=require('../mission-cargo-ideas-core.js'),medical=require('../mission-medical-transfer-ideas-core.js');
const route={start:{name:'A',icao:'EDTQ',lat:48,lon:9},target:{name:'B',icao:'EDTW',lat:48.3,lon:8.4}};
const cargoIdea={purpose:'p',background:'b',sender:'s',recipient:'r',arrival:'a',character:'c',memory:'m',shipment:{label:'Kiste',weightLbs:20,packaging:'Karton',handling:''}};
const medicalIdea=kind=>({...cargoIdea,transportKind:'material_delivery',patientCount:0,patient:null,urgency:'normal',shipment:{...cargoIdea.shipment,handling:'h',fragility:'f'},passenger:{name:'Ada',role:'Kurierin',gender:'female',personality:'x',connection:'y'},...kind});
for(const [name,core,raw,aircraft] of [['Fracht',cargo,cargoIdea,{}],['Medizin',medical,medicalIdea(),{passengerCapacity:3,patientTransferEnabled:true}]])
test(name+': drawn kind reaches the idea prompt, the idea and the history, not the writer',()=>{
 const pick=n=>core===medical?core.pickOccasionKinds([],n,true):core.pickOccasionKinds([],n),kind=pick(1)[0],frame=core.frame(route,aircraft,[],kind);
 assert.ok(core.ideaPrompt([{candidateId:'x',...frame}]).includes(kind.essence));
 const idea=core.validate({...raw,occasionKind:{id:'vom-modell',label:'x'}},frame);assert.deepEqual(idea.occasionKind,{id:kind.id,label:kind.label});
 assert.doesNotMatch(core.writerPrompt(idea,{context:{},bindings:{}},[]),/occasionKind/);
 const data=new Map(),s={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};core.remember(s,'1',idea,{story:'s',memory:'m'});
 assert.equal(core.history(s)[0].occasionKind,kind.id);
 assert.equal(core.validate(raw,core.frame(route,aircraft,[])).occasionKind,undefined,'ältere Auswahl bleibt gültig');
 assert.equal(new Set(pick(3).map(k=>k.id)).size,3);
 assert.deepEqual(require('../mission-occasion-core.js').describe({someIdea:idea}),{id:kind.id,label:kind.label});
 assert.equal(JSON.stringify(core.OCCASION_KINDS).includes('weight'),false);
});
test('Medizin: without a patient seat no patient occasion is drawn or accepted; all limits stay in the prompt',()=>{
 const patients=['weiterbetreuung','heimatnah','neubeginn'];
 for(let i=0;i<300;i++)assert.equal(patients.includes(medical.pickOccasionKinds([],1,false)[0].id),false);
 for(const id of patients){assert.equal(medical.frame(route,{passengerCapacity:1,patientTransferEnabled:true},[],{id}).occasionKind,undefined);assert.equal(medical.frame(route,{passengerCapacity:2,patientTransferEnabled:true},[],{id}).occasionKind.id,id);}
 const p=medical.ideaPrompt([medical.frame(route,{passengerCapacity:3,patientTransferEnabled:true},[])]);
 for(const rule of ['Geplante Verlegung zur Weiterbehandlung oder Rehabilitation','keine akute Rettung, Intensivversorgung, Trage, Sauerstoff, Monitor oder medizinische Behandlung während des Fluges','Keine Notlage nur wegen des medizinischen Berufs','Keine Behandlung, Diagnosen, Dosierungen','nur bei zwei verfügbaren Passagierplätzen'])assert.ok(p.includes(rule),rule);
});
for(const [file,name,key,schema,raw,capacity] of [['mission-cargo-browser.js','MissionCargoBrowser','cargoProposal','cargo-proposal.v1',cargoIdea,0],['mission-medical-transfer-browser.js','MissionMedicalTransferBrowser','medicalTransferProposal','medical-transfer-proposal.v1',medicalIdea(),1]])
test(file+': three proposals carry three different kinds through the picker',async()=>{
 let prompt='';const core=capacity?medical:cargo,window={MissionCargoIdeasCore:cargo,MissionMedicalTransferIdeasCore:medical};
 const c=vm.createContext({window,localStorage:{getItem:()=>null},console,Date,getMissionAircraftCapabilitySnapshot:()=>({passengerCapacity:capacity}),getSelectedAiApiKey:()=>'',missionProposalCompactTarget:a=>a,missionProposalFormatRoute:()=>({label:''}),normalizeMissionProposalChoice:x=>x,
  fetchGeminiJsonWithFallback:async p=>{prompt=p;return {parsed:{ideas:[...p.matchAll(/"candidateId":"([^"]+)"/g)].map(m=>({candidateId:m[1],...raw}))}};}});
 vm.runInContext(fs.readFileSync(file,'utf8'),c);
 const airports=[1,2,3].map(i=>({n:'Z'+i,icao:'Z'+i,lat:48+i/10,lon:8}));
 const choices=await window[name].choices(airports,{start:{n:'A',lat:48,lon:9}});
 const ids=choices.map(x=>x[key].idea.occasionKind.id);assert.equal(new Set(ids).size,3);assert.deepEqual(choices.map(x=>x[key].input.occasionKind.id),ids);
 for(const choice of choices)assert.ok(prompt.includes(choice[key].input.occasionKind.essence));
 if(capacity)assert.ok(ids.every(id=>!['weiterbetreuung','heimatnah','neubeginn'].includes(id)));
});
