'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const store=require('./pax-companion-store');
const profiles=require('./pax-companion-profile-core');
const createLink=require('./pax-companion-link');

test('only explicitly saved authenticated selection travels, never guest or entire library',()=>{
  const data=new Map(), sent=[];
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const link={pilotId:'a',token:1,send:packet=>sent.push(packet)};
  let now=1000;
  const sync=createLink(store,storage,()=>link,()=>now);
  const guest=store.open(storage);
  guest.save(guest.state.profiles[0],{enabled:true});
  sync();
  storage.setItem('ga_saved_id','a');
  const library=store.open(storage);
  const lena=profiles.fromTemplate('lena');
  library.save(lena);
  sync();
  assert.equal(sent.length,0);
  library.save(lena,{enabled:true,makeDefault:true});
  sync();sync();
  assert.equal(sent.length,1);
  assert.equal(sent[0].helpRevision,require('./ga-tracker-client/tracker-companion-help').webRevision);
  assert.equal(sent[0].selection.profile.name,'Lena');
  assert.doesNotMatch(JSON.stringify(sent),/Maren/);
  link.token++;sync();
  now+=31000;sync();
  assert.equal(sent.length,3);
  assert.equal(sent[2].revision,sent[0].revision);
  library.remove(lena.id);sync();
  assert.ok(sent[3].revision>sent[2].revision);
  assert.equal(sent[3].selection.profile,null);
  assert.equal(sent[3].selection.enabled,false);
  sync();
  assert.equal(sent.length,4);
  now+=31000;sync();
  assert.deepEqual(sent[4],sent[3]);
  library.save(lena,{enabled:true});
  link.pilotId='b';sync();
  assert.equal(sent.length,5);
  const key=store.storageKey(storage);
  const old=JSON.parse(storage.getItem(key));
  delete old.revision;
  storage.setItem(key,JSON.stringify(old));
  link.pilotId='a';sync();
  assert.equal(sent.length,5);
});

test('changing the saved pilot between link lookup and library open never sends the next pilot’s profile',()=>{
  const data=new Map(), sent=[];
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  for(const [pilot,template] of [['a','maren'],['b','lena']]) {
    storage.setItem('ga_saved_id',pilot);
    store.open(storage).save(profiles.fromTemplate(template),{enabled:true,makeDefault:true});
    const key=store.storageKey(storage);
    storage.setItem(key,JSON.stringify({...JSON.parse(data.get(key)),revision:10}));
  }
  storage.setItem('ga_saved_id','a');
  const firstKey=store.storageKey(storage);
  storage.getItem=key=>{
    const value=data.get(key);
    if(key===firstKey) storage.setItem('ga_saved_id','b');
    return value;
  };
  createLink(store,storage,()=>({pilotId:'a',token:1,send:v=>sent.push(v)}))();
  assert.equal(sent.length,0);
});

test('filter changes travel on the same revision and a missing filter cannot block deselection',()=>{
  const data=new Map([['ga_saved_id','a']]),sent=[];
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const library=store.open(storage,'a');
  const profile=profiles.fromTemplate();
  library.save(profile,{enabled:true,makeDefault:true});
  let selected=['ga','ultralight'];
  const link={pilotId:'a',token:1,send:p=>sent.push(p)};
  const sync=createLink(store,storage,()=>link,()=>1000,()=>{
    if (!selected) throw Error('loading');
    return require('./pax-companion-outing-core')(selected);
  });
  sync();
  selected=['ga','heli'];
  sync();sync();
  assert.equal(sent.length,2);
  assert.equal(sent[0].revision,sent[1].revision);
  assert.deepEqual(sent[0].outing.categories,['ga','ultralight']);
  assert.deepEqual(sent[1].outing.categories,['ga','heli']);
  selected=null;
  library.save(profile,{enabled:false});
  sync();
  assert.equal(sent.at(-1).selection.enabled,false);
  assert.equal(sent.at(-1).outing,undefined);
});
