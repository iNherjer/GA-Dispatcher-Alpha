/* Shared occasion planning: the code decides what kind of occasion carries an idea, the model writes freely in it.
 * Left alone, models return to the same few patterns (work assignments, field tests 15.11. and 01.12.2026) and
 * their own history confirms them. A strand supplies only its table; it needs no additional prompt rules.
 *   entry: {id, label, essence, weight} — essence says what the story lives from, never an example. */
(function(root){
'use strict';
// How often a kind used n missions ago may return: hardly, rarely, almost freely.
const DAMPING=[[3,0.1],[6,0.4],[Infinity,0.8]];
// field: name under which history rows keep the id of the kind.
function create(table,{field='occasion'}={}){
 const entries=table.map(e=>({...e}));
 const byId=id=>entries.find(e=>e.id===id)||null;
 // What prompt and proposal see: never the weight.
 const open=e=>e?{id:e.id,label:e.label,essence:e.essence}:null;
 const get=value=>open(byId(typeof value==='string'?value:value?.id));
 // What an accepted idea keeps: the model cannot override the drawn kind.
 const keep=value=>{const e=byId(typeof value==='string'?value:value?.id);return e?{id:e.id,label:e.label}:null;};
 const used=recent=>(Array.isArray(recent)?recent:[]).map(r=>{const v=r&&r[field];return v&&typeof v==='object'?v.id:v;}).filter(Boolean).reverse();
 // Different kinds per call; kinds used lately are damped.
 function pick(recent=[],count=1,random=Math.random,exclude=[]){
  const last=used(recent),out=[];
  const pool=entries.filter(e=>!exclude.includes(e.id)).map(e=>{const age=last.indexOf(e.id);return {e,w:(e.weight||1)*(age<0?1:DAMPING.find(([limit])=>age<limit)[1])};});
  while(out.length<count&&pool.length){let r=random()*pool.reduce((sum,x)=>sum+x.w,0),i=0;for(;i<pool.length-1;i++){r-=pool[i].w;if(r<0)break;}out.push(open(pool[i].e));pool.splice(i,1);}
  return out;
 }
 return {entries:entries.map(open),pick,get,keep};
}
// Kind of a finished mission for the diagnosis report, independent of the strand.
function describe(mission){
 for(const idea of Object.values(mission&&typeof mission==='object'?mission:{})){
  const kind=idea&&typeof idea==='object'&&/-idea\.v\d+$/.test(String(idea.schema||''))?idea.occasion&&typeof idea.occasion==='object'?idea.occasion:idea.occasionKind:null;
  if(kind&&typeof kind==='object'&&kind.id)return {id:String(kind.id),label:String(kind.label||kind.id)};
 }
 return null;
}
const api={create,describe};root.GAMissionOccasionCore=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
