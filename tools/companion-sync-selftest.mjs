// Reproducible request/key-operation accounting; synthetic data, no live account calls.
import { createRequire } from 'node:module';
import worker from './cloudflare-worker/worker-merged-full.js';
import { ProfileSync } from './cloudflare-worker/profile-sync.mjs';
const require = createRequire(import.meta.url);
const { create } = require('../cloud-sync-client.js');
let counters;
const reset = () => { counters = { http: 0, kvReads: 0, kvWrites: 0, kvLists: 0, doRequests: 0, storageKeysRead: 0, storageKeysWritten: 0, alarmReads: 0, alarmWrites: 0, requestBodyBytes: 0, responseBodyBytes: 0 }; };
reset();
const values = new Map(); let alarm = null;
const storage = {
  get: async key => { counters.storageKeysRead += Array.isArray(key) ? key.length : 1; return Array.isArray(key) ? new Map(key.filter(k => values.has(k)).map(k => [k, values.get(k)])) : values.get(key); },
  put: async (key, value) => { const pairs = typeof key === 'object' ? Object.entries(key) : [[key, value]]; counters.storageKeysWritten += pairs.length; for (const [k,v] of pairs) values.set(k, structuredClone(v)); },
  getAlarm: async () => { counters.alarmReads++; return alarm; }, setAlarm: async time => { counters.alarmWrites++; alarm = time; }
};
const coordinator = new ProfileSync({ storage, blockConcurrencyWhile: fn => fn() });
const kv = new Map([['AUDIT', JSON.stringify({ pin: 'synthetic-test-only', lastModified: 1 })]]);
const env = {
  GA_SYNC_KV: {
    get: async key => { counters.kvReads++; return kv.get(key) || null; },
    put: async (key, value) => { counters.kvWrites++; kv.set(key, value); },
    list: async () => { counters.kvLists++; return { keys: [...kv.keys()].map(name => ({ name })), list_complete: true }; }
  },
  GA_PROFILE_SYNC: { idFromName: id => id, get: () => ({ fetch: (request, init) => { counters.doRequests++; return coordinator.fetch(request instanceof Request ? request : new Request(request, init)); } }) }
};
const request = async (url, init = {}) => {
  counters.http++; counters.requestBodyBytes += Buffer.byteLength(init.body || '');
  const response = await worker.fetch(new Request(url, init), env, {});
  counters.responseBodyBytes += Buffer.byteLength(await response.clone().text());
  return response;
};
let revision = null;
const client = create({ request, baseUrl: 'https://audit/api/sync-v2/', pilotId: 'AUDIT', pin: 'synthetic-test-only', getRevision: () => revision, setRevision: value => { revision = value; } });
const assert=require('node:assert/strict');
const store=require('../pax-companion-store');
const core=require('../pax-companion-profile-core');
const sync=require('../pax-companion-cloud')(store);
const canonical=require('../cloud-sync-core').stringify;
const device=()=>{
    const map=new Map([['ga_saved_id','AUDIT']]);
    return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
};
const pc=device(),phone=device();
const match=(storage,resolve,current=()=>true)=>sync.reconcile({storage,pilot:'AUDIT',client,current,resolve});
const initial={activeMission:{missionId:'unchanged'},activeMissionTrackerSeed:{seed:42},lastModified:10};
await client.write(initial,{legacyTime:1});
let book=store.open(pc);
book.save(book.state.profiles[0],{enabled:true});
book.save(core.fromTemplate('lena'));
assert.equal(await match(pc),'synced');
assert.equal(await match(phone),'loaded');
assert.equal(await match(phone),'synced');
assert.equal(await match(pc),'synced');
assert.equal(store.open(phone).state.profiles.length,2);
const rev=book.state.revision;
book.save(core.update(book.state.profiles[1],{name:'Lina'}));
assert.equal(book.state.revision,rev);
assert.equal(await match(pc),'synced');
assert.equal(await match(phone),'loaded');
assert.equal(store.open(phone).state.profiles[1].name,'Lina');
const mobile=store.open(phone);
mobile.save(mobile.state.profiles[1],{makeDefault:true});
assert.equal(await match(phone),'synced');
const tracker=require('../ga-tracker-client/tracker-companion-cloud');
const router=require('../ga-tracker-client/tracker-companion-intercom').createCompanionIntercom({
    pilotId:'AUDIT',readRun:()=>null,voice:{provider:'gemini',apiKey:'mock',fetchRemote:()=>assert.fail('unexpected AI call')}
});
let seen;
let offline=false;
const start=()=>tracker.start({pilotId:'AUDIT',pin:'synthetic-test-only',
  client:{read:async names=>{assert.deepEqual(names,['field:companionSelection']);if (offline) throw Error();return client.read(names);}},
  companion:{configureCloud:(id,command)=>{assert.equal(id,'AUDIT');if (router.configureCloud(id,command)) seen=command;}}});
const handle=start();
for(let i=0;i<100&&!seen;i++) await new Promise(resolve=>setTimeout(resolve,10));
assert.equal(seen?.selection.profile.name,'Lina');
assert.equal(router.publicStatus().name,'Lina');
assert.equal(router.configureCloud('OTHER',seen),false);
assert.equal(router.configureCloud('AUDIT',{...seen,revision:1}),false);
assert(!JSON.stringify(seen).includes('Maren'));
book.save(core.update(book.state.profiles[0],{name:'Mara'}));
assert.equal(await match(pc),'conflict');
assert.equal(await match(pc,()=> 'remote'),'loaded');
mobile.save(mobile.state.profiles[1],{enabled:false});
assert.equal(await match(phone),'synced');
offline=true;
await handle.refresh();
assert(seen.selection.enabled);
offline=false;
await handle.refresh();
assert.equal(seen.selection.enabled,false);
assert.equal(seen.selection.profile,null);
assert.equal(router.publicStatus().reason,'disabled');
handle.stop();
assert.equal(await match(pc,null,()=>false),'retry');
assert.equal(await match(pc),'loaded');
assert(!store.open(pc).state.enabled);
assert.equal(store.open(pc).state.defaultId,mobile.state.defaultId);
const remote=(await client.read()).profile;
for (const k in initial) assert.equal(canonical(remote[k]),canonical(initial[k]));
assert.equal(remote.companionLibrary.profiles.length,2);

// „Empfindlicher Magen“ (Umbauplan §23.13): eigenes Feld neben der Bibliothek. Ein älterer Web-Stand kennt es nicht,
// schreibt Bibliothek und Auswahl ohne den Wert zurück und darf ihn trotzdem nirgends verlieren oder daran scheitern.
// Mit OLD_COMPANION_ROOT=<entpackter alter Stand> läuft der Gegentest gegen echten alten Code.
const older=process.env.OLD_COMPANION_ROOT;
const oldStore=older && require(older+'/pax-companion-store.js');
const oldSync=older ? require(older+'/pax-companion-cloud.js')(oldStore) : null;
const cloudField=async name=>(await client.read(['field:'+name])).profile?.[name];
book=store.open(pc);
const own=book.state.profiles.find(p=>p.id===book.state.defaultId), idle=book.state.profiles.find(p=>p.id!==own.id);
book.save(own,{enabled:true,stomach:8});
assert.equal(await match(pc),'synced');
assert.equal((await cloudField('companionSelection')).selection.stomach,8);
assert.deepEqual(Object.keys((await cloudField('companionLibrary')).profiles[0].traits).sort(),Object.keys(core.fromTemplate().traits).sort());
assert.equal(await match(phone),'loaded');
assert.equal(store.open(phone).stomach(own.id),8);
// Nicht das gewählte Profil: Bibliothek und Auswahl bleiben gleich, nur das eigene Feld reist.
book.save(idle,{stomach:0});
assert.equal(await match(pc),'synced');
assert.equal((await cloudField('companionStomach'))[idle.id].value,0);
assert.equal(await match(phone),'synced');
assert.equal(store.open(phone).stomach(idle.id),0);
if (oldSync) {
    const oldWeb=device(), oldMatch=()=>oldSync.reconcile({storage:oldWeb,pilot:'AUDIT',client,current:()=>true});
    assert.equal(await oldMatch(),'loaded');
    const oldBook=oldStore.open(oldWeb);
    oldBook.save(require(older+'/pax-companion-profile-core.js').update(oldBook.state.profiles.find(p=>p.id===own.id),{name:'Alt'}));
    assert.equal(await oldMatch(),'synced');
    assert.equal((await cloudField('companionSelection')).selection.stomach,undefined);
    assert.equal((await cloudField('companionStomach'))[own.id].value,8);
    const oldTracker=require(older+'/ga-tracker-client/tracker-companion-selection.js');
    assert.equal(await match(pc),'loaded');
    book=store.open(pc);
    assert.equal(book.stomach(own.id),8);
    assert.equal(book.state.profiles.find(p=>p.id===own.id).name,'Alt');
    book.save(book.state.profiles.find(p=>p.id===own.id),{stomach:3});
    assert.equal(await match(pc),'synced');
    const command=await cloudField('companionSelection');
    assert.equal(command.selection.stomach,3);
    const read=oldTracker.normalizeCommand(command);
    assert.equal(read.selection.profile.name,'Alt');
    assert.equal(read.selection.stomach,undefined);
    // Auch der alte Router nimmt sie vollständig an.
    const oldRouter=require(older+'/ga-tracker-client/tracker-companion-intercom.js').createCompanionIntercom({
        pilotId:'AUDIT',readRun:()=>null,voice:{provider:'gemini',apiKey:'mock',fetchRemote:()=>assert.fail('unexpected AI call')}});
    assert.equal(oldRouter.configure('AUDIT',command),true);
    assert.equal(oldRouter.publicStatus().name,'Alt');
    console.log('Older web and tracker accepted the profile, stomach value kept');
}
console.log('Companion cloud round trip passed');
