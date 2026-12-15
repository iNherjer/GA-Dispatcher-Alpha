'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../pax-companion-profile-core');
const store = require('../pax-companion-store');
const {pcmToWav} = require('./tracker-voice-service');
const {createCompanionRuntime} = require('./tracker-companion-runtime');

const wav=pcmToWav(Buffer.alloc(32000,4),16000);
const answer=text=>({ok:true,status:200,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]})});
function setup({hold,report,reply='Ich sitze schon neben dir.'}={}) {
    const data=new Map([['ga_saved_id','pilot']]);
    const library=store.open({getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)});
    const maren=library.state.profiles[0];
    const state={now:10000,mission:false,settings:{enabled:true,paxEnabled:true}};
    const calls=[],plays=[];
    let release,started;
    const waiting=new Promise(resolve=>{started=resolve;});
    const latch=new Promise(resolve=>{release=resolve;});
    const pause=async(stage,signal)=>{
        if (hold===stage) { started(signal); await latch; }
    };
    const rt=createCompanionRuntime({report,pilotId:'pilot',missionActive:()=>{if(state.failed) throw Error('offline');return state.mission;},now:()=>state.now,
        voice:{provider:'gemini',apiKey:'mock',audioControl:{snapshot:()=>({settings:state.settings,target:state.target})},
            fetchRemote:async(url,request)=>{
                const body=JSON.parse(request.body);
                const stage=body.generationConfig?.speechConfig?'tts':
                    body.contents[0].parts.some(p=>p.inline_data)?'stt':'text';
                calls.push({stage,body});
                await pause(stage,request.signal);
                if (stage==='stt') return answer('Bist du schon da?');
                if (stage==='text') return answer(reply);
                const inlineData={data:'AQIDBA==',mimeType:'audio/L16;rate=24000'};
                return {ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{inlineData}]}}]})};
            }},
        play:async(audio,signal)=>{
            await pause('play',signal);
            if (signal.aborted) return false;
            plays.push(audio);return true;
        }});
    const configure=()=>rt.configure('pilot',JSON.parse(JSON.stringify(library.selection())));
    const observe=(patch={})=>rt.observe({observedAt:state.now,lat:48,lon:8,onGround:true,gsKts:0,
        simPaused:false,inMenuOrMap:false,...patch});
    const start=()=>{
        library.save(maren,{enabled:true});configure();observe();
        return rt.state().sessionId;
    };
    return {state,rt,calls,plays,observe,start,configure,library,waiting,release,maren};
}

test('disabled by default, selection excludes other profiles and rejects stale pilot state',()=>{
    const {library,rt,observe,configure,maren}=setup();
    observe();
    assert.equal(library.selection().profile,null);
    assert.equal(rt.state().reason,'disabled');
    library.save(core.fromTemplate('max'),{enabled:true});
    const selection=library.selection();
    assert.deepEqual(Object.keys(selection),['schema','enabled','profile']);
    assert.equal(selection.profile.id,maren.id);
    assert.equal(rt.configure('other',selection).error,'wrong_pilot');
    assert.equal(rt.configure('pilot',{...selection,profile:{...maren,taskDomain:'private_return'}}).error,'invalid_profile');
    assert.equal(rt.state().available,false);
    configure();
    assert.ok(rt.state().available);
    library.save(maren,{enabled:false});configure();
    assert.equal(rt.state().available,false);
});

test('parked from first sample, continuous through flight and landing, no invented mission context',async()=>{
    const {start,rt,calls,plays,observe,state}=setup();
    const id=start();
    assert.ok(id);
    assert.deepEqual(await rt.ask(id,wav),{ok:true,transcript:'Bist du schon da?'});
    assert.deepEqual(calls.map(c=>c.stage),['stt','text','tts']);
    const prompt=calls[1].body.contents[0].parts[0].text;
    assert.match(prompt,/Maren/);
    assert.match(prompt,/am Boden/);
    assert.doesNotMatch(prompt,/eurem Ziel|Rollbahn|AUFTRAG|Multitool|pilotId/);
    assert.equal(calls[2].body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName,'Kore');
    assert.equal(plays.length,1);
    assert.ok(plays[0].body.length>0);
    observe({onGround:false});
    assert.ok((await rt.ask(id,'Wie geht es dir?')).ok);
    assert.match(calls[3].body.contents[0].parts[0].text,/in der Luft/);
    for(let i=0;i<50;i++){state.now+=500;observe();}
    assert.equal(rt.state().sessionId,id);
    assert.doesNotMatch(JSON.stringify(rt.state()),/Maren|Bist du|Wie geht/);
});

test('all missions take priority and require fresh flight data after completion',async()=>{
    const {start,rt,state,calls,observe}=setup();
    const id=start();
    state.mission=true;
    assert.equal((await rt.ask(id,wav)).error,'mission');
    state.mission=false;
    assert.equal(rt.state().reason,'no_flight');
    observe();
    assert.notEqual(rt.state().sessionId,id);
    assert.equal((await rt.ask(id,wav)).error,'stale_session');
    assert.equal(calls.length,0);
});

test('silence, disabled voice, invalid position, menu, stale telemetry and pause never call provider',async()=>{
    const {start,rt,state,calls,observe}=setup();
    const id=start();
    for(const input of [Buffer.alloc(10),pcmToWav(Buffer.alloc(32000),16000),'','Du Idiot']) {
        assert.equal((await rt.ask(id,input)).ok,false);
    }
    state.settings.paxEnabled=false;
    assert.equal((await rt.ask(id,wav)).error,'audio_disabled');
    state.settings.paxEnabled=true;
    for(const patch of [{lat:NaN},{lon:182},{inMenuOrMap:true},{simPaused:true}]) {
        observe(patch);assert.equal(rt.state().available,false);
    }
    observe();state.now+=6000;
    assert.equal(rt.state().reason,'no_flight');
    observe();
    assert.notEqual(rt.state().sessionId,id);
    rt.disconnect();
    observe({observedAt:state.now-100});
    assert.equal(rt.state().available,false);
    assert.equal(calls.length,0);
});

for (const stage of ['stt','text','tts','play']) {
    test('cancel during '+stage+' prevents stale delivery and releases the turn',async()=>{
        const {start,rt,waiting,release,plays,state,configure,library,observe}=setup({hold:stage});
        const id=start();
        const result=rt.ask(id,wav);
        const signal=await waiting;
        assert.equal((await rt.ask(id,'Noch da?')).error,'busy');
        if (stage==='stt') {state.mission=true;observe();}
        if (stage==='text') {library.save(core.fromTemplate('lena'),{makeDefault:true});configure();}
        if (stage==='tts') rt.mute(true);
        if (stage==='play') rt.disconnect();
        assert.equal(signal.aborted,true);
        assert.equal((await result).error,'stale_turn');
        release();
        await new Promise(resolve=>setImmediate(resolve));
        assert.equal(rt.state().busy,false);
        assert.equal(plays.length,0);
    });
}

test('model action markers cannot invoke a tool or be read aloud',async()=>{
    const {rt,start,calls}=setup({reply:'Gerne. [AKTION: remember]'});
    assert.equal((await rt.ask(start(),'Hallo Maren')).error,'invalid_reply');
    assert.deepEqual(calls.map(c=>c.stage),['text']);
});

test('interrupted telemetry cancels an outstanding request without new data or status reads',async()=>{
    const {rt,start,waiting,release,state,calls}=setup({hold:'text'});
    const result=rt.ask(start(),'Hallo Maren');
    const signal=await waiting;
    state.now+=6000;
    try {
        assert.equal((await result).error,'stale_turn');
        assert.equal(signal.aborted,true);
        assert.equal(calls.length,1);
        assert.equal(rt.state().reason,'no_flight');
    } finally {release();}
});

test('missing mission status fails closed and cannot reuse a stale recording',async()=>{
    const {rt,start,state,observe,calls}=setup();
    const id=start();
    state.failed=true;
    assert.equal((await rt.ask(id,wav)).error,'status_unavailable');
    state.failed=false;
    assert.equal(rt.state().reason,'no_flight');
    observe();
    assert.equal((await rt.ask(id,wav)).error,'stale_session');
    state.mission=undefined;
    assert.equal(rt.state().available,false);
    assert.equal(calls.length,0);
});

test('reapplying unchanged profile keeps the session, disabling rejects a late response',async()=>{
    const {rt,start,library,configure,waiting,release,maren,plays}=setup({hold:'text'});
    const id=start();
    const result=rt.ask(id,'Hallo');
    await waiting;
    configure();
    assert.equal(rt.state().sessionId,id);
    library.save(maren,{enabled:false});
    configure();
    release();
    assert.equal((await result).error,'stale_turn');
    assert.equal(rt.state().reason,'disabled');
    assert.equal(plays.length,0);
});

test('OpenAI text and audio path keeps the configured voice and never forwards service logs',async()=>{
    const {library,maren}=setup();
    library.save(core.update(maren,{voices:{openai:'coral'}}),{enabled:true});
    const requests=[],logs=[];
    const rt=createCompanionRuntime({pilotId:'pilot',missionActive:()=>false,now:()=>1000,
        voice:{provider:'openai',apiKey:'mock',log:line=>logs.push(line),fetchRemote:async(url,options)=>{
            requests.push(JSON.parse(options.body));
            if (url.endsWith('chat/completions')) return {ok:true,json:async()=>({choices:[{message:{content:'Hallo!'}}]})};
            return {ok:true,status:200,arrayBuffer:async()=>Buffer.from('mock')};
        }},play:async audio=>audio.body.toString()==='mock'});
    rt.configure('pilot',library.selection());
    rt.observe({observedAt:1000,lat:50,lon:9,onGround:true,inMenuOrMap:false,simPaused:false});
    assert.deepEqual(await rt.ask(rt.state().sessionId,'Hallo Maren'),{ok:true});
    assert.equal(requests.length,2);
    assert.equal(requests[1].voice,'coral');
    assert.deepEqual(logs,[]);
});

test('C17 baseline: the same session routes a plan question and an unverified overflight to missing',async()=>{
    const lines=[];
    const {rt,start,state,calls}=setup({report:line=>lines.push(line),reply:'Eine kleine Runde!'});
    state.target={deviceId:"pc"};
    const session=start();
    const turn=async text=>{
        state.now+=100;
        assert.ok((await rt.ask(session,text,undefined,state.now)).ok);
    };
    await turn('Sollen wir einfach über Wolfach fliegen?');
    await turn('Wohin wollten wir fliegen?');
    await turn('Weißt du noch, was unser Plan für den Flug war?');
    await turn('Sind wir schon über Wolfach geflogen?');
    assert.deepEqual(lines.filter(line=>line.includes('route=')).map(line=>line.split('route=')[1]),
        ['conversation','conversation','missing','missing']);
    const generated=calls.filter(c=>c.stage==='text');
    assert.equal(generated.length,2);
    assert.match(JSON.stringify(generated[0]),/Wolfach/);
    assert.doesNotMatch(JSON.stringify(generated[1]),/Wolfach/);
    assert.ok(lines.some(line=>line.includes('turn=2 event=recognized') && line.endsWith('previous=available')));
    assert.doesNotMatch(lines.join(' '),/Wolfach|Runde|Maren|pilot|mock/i);
});

test('C17 diagnostics failures never block playback',async()=>{
    const {rt,start,plays}=setup({report:()=>{throw Error('offline');}});
    assert.ok((await rt.ask(start(),wav)).ok);
    assert.equal(plays.length,1);
});

test('C17 interrupted recognition ends without an answer or a retained follow-up',async()=>{
    const lines=[];
    const {rt,start,waiting,release}=setup({hold:'stt',report:line=>lines.push(line)});
    const result=rt.ask(start(),wav);
    await waiting;
    rt.mute(true);
    release();
    assert.equal((await result).error,'stale_turn');
    assert.equal(lines.length,3);
    assert.match(lines.at(-1),/event=aborted ms=0 after=transcribing reason=stale_turn$/);
});

test('blocked turns identify the actual reason without the utterance',async()=>{
    for(const reason of ['muted','mission','no_flight']){
        const lines=[];
        const {rt,start,state,calls}=setup({report:line=>lines.push(line)});
        const id=start();
        if(reason==='mission')state.mission=true;
        if(reason==='muted')rt.mute(true);
        if(reason==='no_flight')state.now+=6000;
        assert.equal((await rt.ask(id,'Privater Dialog')).error,reason);
        assert.ok(lines.at(-1).endsWith('reason='+reason));
        assert.doesNotMatch(lines.join(' '),/Privater/);
        assert.equal(calls.length,0);
    }
});

test('schema timeout aborts the request and only retries for the same live turn',async()=>{
    const {createTrackerVoiceService}=require('./tracker-voice-service');
    const {createGeminiModelRouter}=require('./tracker-gemini-model-router');
    for(const switchProfile of [false,true]){
        let active=true;
        const calls=[];
        const service=createTrackerVoiceService({provider:'gemini',apiKey:'mock',audioCueDirectory:false,
            modelRouter:createGeminiModelRouter({paxAttemptMs:30}),
            fetchRemote:async(url,{signal,body})=>{
                calls.push({signal,body});
                if(calls.length===1){
                    signal.addEventListener('abort',()=>{active=!switchProfile;});
                    return new Promise(()=>{});
                }
                return answer('Hallo.');
            }});
        const result=await service.companionAnswer({prompt:'Schema',plainPrompt:'Text',schema:{type:'OBJECT'},valid:()=>active});
        assert.ok(calls[0].signal.aborted);
        assert.equal(calls.length,switchProfile?1:2);
        assert.deepEqual(result,switchProfile?null:{plain:'Hallo.'});
    }
});

test('Etappe 0: model diagnostics pass only fixed key=value lines, never words or effect ids',async()=>{
    const lines=[];
    const {rt,start,state}=setup({report:line=>lines.push(line),reply:'Heute ist es herrlich ruhig.'});
    state.target={deviceId:'pc'};
    const result=await rt.ask(start(),wav,undefined,state.now);
    assert.equal(result.ok,true);
    const api=lines.filter(line=>line.startsWith('COMPANION_API '));
    assert.ok(api.some(line=>/^COMPANION_API PAX_TEXT model=\S+ status=200 ms=\d+$/.test(line)),api.join('\n'));
    assert.ok(api.every(line=>/^COMPANION_API [A-Z_]+(?: [A-Za-z]+=[\w.:-]+)*$/.test(line)));
    assert.doesNotMatch(lines.join(' '),/Bist du|herrlich|companion:|mock/i);
});

test('Etappe 0: the recognized text returns to the desktop on success and after a later failure',async()=>{
    const ok=setup();
    assert.equal((await ok.rt.ask(ok.start(),wav)).transcript,'Bist du schon da?');
    const failed=setup({reply:''});
    const result=await failed.rt.ask(failed.start(),wav);
    assert.equal(result.ok,false);
    assert.equal(result.transcript,'Bist du schon da?');
    const typed=setup();
    assert.deepEqual(await typed.rt.ask(typed.start(),'Hallo'),{ok:true});
});
