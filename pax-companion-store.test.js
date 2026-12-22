'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const core=require('./pax-companion-profile-core');
const store=require('./pax-companion-store');

function storage() {
    const data=new Map();
    return {getItem:key=>data.get(key)??null,setItem:(key,val)=>data.set(key,val),data};
}
test('first open is read only, profiles and default survive reopen and duplication',()=>{
    const s=storage(), a=store.open(s);
    assert.equal(s.data.size,0);
    const maren=a.state.profiles[0];
    assert.equal(maren.name,'Maren');
    assert.equal(a.state.enabled,false);
    const lena=core.fromTemplate('lena');
    a.save(lena,{enabled:true,makeDefault:true});
    a.save(core.update(lena,{name:'Léna',traits:{humor:0},knowsMultitool:true}));
    a.save(core.duplicate(lena));
    assert.deepEqual(store.open(s).state,a.state);
    assert.equal(a.state.profiles.length,3);
    assert.equal(a.state.defaultId,lena.id);
    a.remove(maren.id);
    assert.equal(a.state.enabled,true);
    a.remove(lena.id);
    assert.equal(a.state.enabled,false);
    a.remove(a.state.defaultId);
    assert.deepEqual(store.open(s).state.profiles,[]);
    a.save(maren);
    assert.equal(a.state.defaultId,maren.id);
});
test('stale tab, guest and pilot switch never overwrite another library',()=>{
    const s=storage(), guest=store.open(s);
    const p=core.fromTemplate('max');
    guest.save(p);
    s.setItem('ga_saved_id','a');
    assert.throws(()=>guest.remove(p.id),/conflict/);
    const a=store.open(s), b=store.open(s);
    a.save(p);
    assert.throws(()=>b.save(core.fromTemplate()),/conflict/);
    s.setItem('ga_saved_id','b');
    assert.throws(()=>a.save(p),/conflict/);
    assert.equal(store.open(s).state.profiles.length,1);
    s.setItem('ga_saved_id','a');
    assert.deepEqual(store.open(s).state,a.state);
    s.setItem('ga_saved_id','');
    assert.deepEqual(store.open(s).state,guest.state);
});
test('invalid data is preserved, storage failure never advances in-memory state',()=>{
    const s=storage(), a=store.open(s);
    const before=a.state;
    const p=before.profiles[0];
    assert.throws(()=>a.save({...p,knowsMultitool:'false'}));
    assert.equal(s.data.size,0);
    a.save(p);
    const key=[...s.data.keys()][0];
    for (const raw of ['{','null',JSON.stringify({...before,schema:'future'}),
        JSON.stringify({...before,defaultId:'other'}),JSON.stringify({...before,profiles:[p,p]})]) {
        s.setItem(key,raw);
        assert.throws(()=>store.open(s));
        assert.equal(s.getItem(key),raw);
    }
    const clean=storage(), b=store.open(clean);
    const previous=b.state;
    clean.setItem=()=>{throw Error('quota')};
    assert.throws(()=>b.save(p),/quota/);
    assert.equal(b.state,previous);
});
test('LAN without randomUUID can create distinct restorable profiles and voice lists are isolated',()=>{
    const vm=require('node:vm');
    const env=vm.createContext({crypto:{getRandomValues:array=>globalThis.crypto.getRandomValues(array)}});
    vm.runInContext(require('node:fs').readFileSync(require.resolve('./pax-companion-profile-core'),'utf8'),env);
    const first=env.GAPaxCompanionProfile.fromTemplate();
    assert.notEqual(first.id,env.GAPaxCompanionProfile.fromTemplate().id);
    assert.equal(core.restore(JSON.parse(JSON.stringify(first))).id,first.id);
    core.voiceOptions('female').gemini.length=0;
    assert.ok(core.voiceOptions('female').gemini.length);
});
test('a stale pilot selection cannot be handed off after another tab disables it',()=>{
    const s=storage(), a=store.open(s);
    a.save(a.state.profiles[0],{enabled:true});
    const b=store.open(s);
    b.save(b.state.profiles[0],{enabled:false});
    assert.throws(()=>a.selection(),/conflict/);
    assert.equal(b.selection().profile,null);
    s.setItem('ga_saved_id','another');
    assert.throws(()=>b.selection(),/conflict/);
});

test('editing a passenger at home leaves the onboard selection revision unchanged',()=>{
    const s=storage(), library=store.open(s);
    const maren=library.state.profiles[0],lena=core.fromTemplate('lena');
    library.save(maren,{enabled:true});
    const rev=library.state.revision;
    library.save(lena);
    library.save(core.update(lena,{name:'Léna'}));
    library.remove(lena.id);
    assert.equal(store.open(s).state.revision,rev);
    library.save(core.update(maren,{name:'Marie'}));
    assert.ok(library.state.revision>rev);
});
test('stomach slider lives beside the profile: default 5, own key per pilot, older data untouched',()=>{
    const s=storage();
    s.setItem('ga_saved_id','a');
    const a=store.open(s), p=a.state.profiles[0];
    a.save(p,{enabled:true});
    const revision=a.state.revision;
    assert.equal(a.stomach(p.id),5);
    assert.equal('stomach' in a.selection(),false);
    a.save(p,{stomach:5});
    assert.equal(a.state.revision,revision,'unchanged value is not a change');
    a.save(p,{stomach:8});
    assert.ok(a.state.revision>revision);
    assert.equal(a.selection().stomach,8);
    assert.equal(store.open(s).stomach(p.id),8);
    // The profile and library stay exactly what older versions accept.
    assert.doesNotMatch(s.getItem(store.storageKey(s)),/stomach/);
    assert.doesNotMatch(JSON.stringify(a.selection().profile),/stomach/);
    for (const bad of [11,-1,2.5,'5',NaN]) assert.throws(()=>a.save(p,{stomach:bad}),RangeError);
    s.setItem('ga_saved_id','b');
    assert.equal(store.open(s).stomach(p.id),5);
    s.setItem('ga_saved_id','a');
    const other=core.fromTemplate('lena'), before=a.state.revision;
    a.save(other,{stomach:2});
    assert.equal(a.state.revision,before,'not the onboard profile');
    s.setItem([...s.data.keys()].find(key=>key.includes('stomach')),'{broken');
    assert.equal(store.open(s).stomach(p.id),5);
    assert.equal(a.selection().stomach,undefined);
});
test('stomach values merge per profile by time, a chosen side wins, invalid rows are dropped',()=>{
    const [x,y,z]=[1,2,3].map(()=>core.fromTemplate().id);
    const local={[x]:{value:1,at:10},[y]:{value:2,at:30}}, remote={[x]:{value:9,at:20},[y]:{value:8,at:20},[z]:{value:4,at:5}};
    const values=map=>[x,y,z].map(id=>map[id]?.value);
    assert.deepEqual(values(store.mergeStomach(local,remote)),[9,2,4]);
    assert.deepEqual(store.mergeStomach(local,remote),store.mergeStomach(remote,local));
    assert.deepEqual(values(store.mergeStomach(local,remote,'remote')),[9,8,4]);
    assert.deepEqual(values(store.mergeStomach(local,remote,'local')),[1,2,4]);
    assert.deepEqual(store.mergeStomach({[x]:{value:11,at:1},[y]:{value:1},nope:{value:1,at:1}},null),{});
});
test('a failed library write takes the stomach value back',()=>{
    const s=storage(), a=store.open(s), p=a.state.profiles[0];
    a.save(p,{stomach:7});
    const real=s.setItem, key=store.storageKey(s);
    s.setItem=(k,v)=>{ if (k===key) throw Error('full'); real(k,v); };
    assert.throws(()=>a.save(core.update(p,{name:'X'}),{stomach:1}),/full/);
    s.setItem=real;
    assert.equal(store.open(s).stomach(p.id),7);
});
