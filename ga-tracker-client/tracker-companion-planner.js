'use strict';

const {catalog,createIndex}=require('./tracker-companion-destinations');

// Same great-circle and rounding convention as app.js calcNav. Still-air estimate.
function direct(a,b,gs) {
  if (!a || !b || !Number.isInteger(gs) || gs<1 || gs>999) throw Error('route');
  const rad=Math.PI/180;
  const h=Math.sin((b.lat-a.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lon-a.lon)*rad/2)**2;
  const dist=Math.round(68800*Math.atan2(Math.sqrt(h),Math.sqrt(Math.max(0,1-h))))/10;
  if (!(dist>0)) throw Error('distance');
  return {dist,gs,minutes:Math.max(1,Math.round(dist*60/gs))};
}

async function execute(op,input,voice) {
  if (op==='story' || op==='select' || op==='experience') {
    const timeout=new AbortController();
    const timer=setTimeout(()=>timeout.abort(),6000);
    try {
      const service=require('./tracker-voice-service').createTrackerVoiceService({
        ...voice,audioCueDirectory:false,
        fetchRemote:(url,opts)=>{
          if (timeout.signal.aborted) throw Error('deadline');
          const ctrl=new AbortController(),abort=()=>ctrl.abort();
          timeout.signal.addEventListener('abort',abort,{once:true});
          opts.signal?.addEventListener('abort',abort,{once:true});
          if (opts.signal?.aborted) abort();
          return (voice.fetchRemote || globalThis.fetch)(url,{...opts,signal:ctrl.signal});
        }
      });
      const stopped=new Promise(resolve=>timeout.signal.addEventListener('abort',()=>resolve(null),{once:true}));
      const answer=await Promise.race([service.generateText({prompt:input.prompt,memoryDraft:true}),stopped]);
      const result=JSON.parse(answer?.text || '{}');
      if (op!=='story') return result;
      const options=[result?.story,result?.variante].filter(v=>typeof v==='string');
      return options.length ? options : null;
    } catch { return null; }
    finally {clearTimeout(timer);timeout.abort();}
  }
  const index=await catalog();
  const {from,to,settings,origin,gs}=input;
  switch(op) {
    case 'resolve': {
      const a=index.lookup(from,settings,from?null:origin);
      const b=to && index.lookup(to,settings,null,a?.code);
      return {a,b};
    }
    case 'research': return require('./tracker-companion-research').research(index.byCode(to),input);
    case 'route': return {...direct(index.byCode(from),index.byCode(to),gs),destination:index.label(to)};
    case 'trip': return index.endpoints(from,to);
    case 'labels': return input.codes.map(code=>index.label(code));
    default: throw Error('unknown');
  }
}

// The child owns neither the idea library nor any simulator or audio controls.
function runWorker() {
  process.on('disconnect',()=>process.exit(0));
  process.on('message',async ({id,op,input,voice})=>{
    let result;
    try { result={id,ok:true,value:await execute(op,input,voice)}; }
    catch { result={id,ok:false}; }
    if (process.connected) process.send(result,()=>{});
  });
}

function createProcess({fork=require('node:child_process').fork}={}) {
  let active,sequence=0,idle;
  const pending=new Map();
  function stop(child=active) {
    if (!child || child!==active) return;
    active=null;
    clearTimeout(idle);
    for(const job of pending.values()) {clearTimeout(job.timer);job.reject(Error('planner_unavailable'));}
    pending.clear();
    try { child.kill(); } catch {}
  }
  function ensure() {
    clearTimeout(idle);
    if (active) return active;
    const child=fork(require.resolve('./tracker.js'),['--companion-planner'],{
      stdio:['ignore','ignore','ignore','ipc'],windowsHide:true,execArgv:[]
    });
    active=child;
    for(const event of ['error','exit','disconnect']) child.on(event,()=>stop(child));
    child.on('message',msg=>{
      const job=pending.get(msg?.id);
      if (child!==active || !job) return;
      pending.delete(msg.id);
      clearTimeout(job.timer);
      if (msg.ok) job.resolve(msg.value); else job.reject(Error('planner_failed'));
      if (!pending.size) {
        idle=setTimeout(()=>stop(child),90000);
        idle.unref();
        child.unref();
        child.channel?.unref();
      }
    });
    return child;
  }
  function request(op,input,voice) {
    return new Promise((resolve,reject)=>{
      const child=ensure(),id=++sequence;
      child.ref();
      child.channel?.ref();
      const timer=setTimeout(()=>stop(child),12000);
      pending.set(id,{resolve,reject,timer});
      const credentials=['story','select','experience'].includes(op) ? {provider:voice.provider,apiKey:voice.apiKey,geminiPlan:voice.geminiPlan} : undefined;
      try { child.send({id,op,input,voice:credentials},err=>{if(err) stop(child);}); }
      catch { stop(child); }
    });
  }
  return {request,stop:()=>stop()};
}

function createPlanner(backend,voice) {
  const request=backend ? backend.request : execute;
  return {
    resolve:(from,to,settings,origin)=>request('resolve',{from,to,settings,origin}),
    trip(from,to) {
      if (!backend) return catalog();
      return request('trip',{from,to}).then(createIndex);
    },
    async labels(codes) {
      const names=await request('labels',{codes});
      return new Map(codes.map((code,i)=>[code,names[i]]));
    },
    research:input=>backend ? request('research',input) : Promise.resolve([]),
    experience:prompt=>request('experience',{prompt},voice),
    select:prompt=>request('select',{prompt},voice),
    route:({from,to,gs})=>request('route',{from,to,gs}),
    story:prompt=>request('story',{prompt},voice)
  };
}
module.exports={createPlanner,createProcess,runWorker,direct};
