'use strict';
const {selected,selectionPrompt,safeName}=require('./tracker-companion-research');

// One private, session-local question. A persisted idea is never a prompt to
// re-run research on startup. A new outing supersedes any unanswered offer.
function createSuggestion({store,now,planner,jobs,profile,eligible,preferences}) {
  let latest,queued,answer;
  function clear() { latest=queued=answer=undefined; }
  function removed(id) {
    if (latest?.id!==id) return false;
    clear();
    return true;
  }
  async function saved(row,targetName) {
    clear();
    try {
      if (!profile.traits.initiative || !eligible()) return;
      latest=row;
      const topics=preferences();
      if (!profile.interests.length && !topics.length && !row.reason) return;
      const rows=await planner.research({to:row.to,reason:row.reason,interests:profile.interests,preferences:topics});
      if (latest!==row || !eligible() || !Array.isArray(rows) || !rows.length || !store.available(row)) return;
      const result=await planner.select(selectionPrompt(rows,profile,row.reason));
      const pick=selected(rows,result);
      if (latest!==row || !eligible() || !pick || !store.available(row)) return;
      const destination=safeName(targetName)?targetName:row.to;
      queued={id:'outing:'+row.id,kind:'outing',requested:true,row,hit:pick.name,
        text:(pick.thought ? pick.thought+' ' : '')+'Sollen wir uns bei unserem Ausflug nach '+destination+' auch „'+pick.name+'“ anschauen?'};
    } catch { /* Optional research never changes a confirmed itinerary. */ }
  }
  function valid(event) {
    return event===queued && latest===event.row && eligible() && store.available(event.row);
  }
  function finish(event,heard) {
    if (heard && valid(event)) answer={...event,at:now()};
    if (queued===event) queued=undefined;
  }
  function take(at) {
    const heard=answer;
    answer=undefined;
    if (!heard || !Number.isSafeInteger(at) || at<=heard.at || at>now() || at-heard.at>60000) return;
    return text=>{
      const valid=()=>heard.row===latest && eligible() && store.available(heard.row);
      if (now()-heard.at>60000 || !valid()) return;
      const phrase=text.trim().replace(/\s+/gu,' ').replace(/[.!]+$/u,'');
      const reply=message=>({privateAudio:true,reply:message});
      if (/^(?:nein|nee|lieber nicht|nein danke|nein, danke|lass es)$/iu.test(phrase))
        return reply('Dann bleibt unser Ausflug so, wie wir ihn geplant haben.');
      const agrees=/^(?:(?:oh )?ja(?:,? (?:bitte|unbedingt|gerne?|mach das|auf jeden fall))?|unbedingt|gerne?|sehr gerne?|auf jeden fall|gute idee)$/iu.test(phrase);
      // A late answer may still introduce a new draft, never approve an old one.
      if (agrees && (at-heard.at>30000 || now()-heard.at>30000)) return;
      if (agrees && heard.contextOnly) {
        const message=heard.reason ? heard.text : 'Soll ich „'+heard.hit+'“ jetzt in unseren Ausflugsplan aufnehmen?';
        return {privateAudio:true,valid,reply:message,played() {
          if (valid()) answer={...heard,text:message,contextOnly:false,at:now()};
        }};
      }
      if (!agrees) {
        // A model result can only prepare a readback. A question about the
        // proposal may keep the topic alive, never its original permission.
        const row=heard.row;
        const basis=heard.reason || row.reason;
        const conversation={anlass:basis,vorschlag:heard.text};
        return {conversation,valid,privateAudio:true,consider(result) {
          if (!valid()) return;
          if (result.bezug==='nachfrage' && !heard.contextOnly) {
            return {privateAudio:true,valid,played() {
              if (valid()) answer={...heard,contextOnly:true,at:now()};
            }};
          }
          const activity=result.aktivitaet;
          if (!['ersetzen','ergänzen'].includes(result.bezug) || !safeName(activity) ||
              activity.trim()!==activity || !require('./tracker-companion-ideas').quoted(text,activity)) return;
          const reason=result.bezug==='ergänzen' && basis ? basis+' - '+activity : activity;
          if (reason.length>100 || /[&–]/u.test(reason) || reason.toLowerCase()===row.reason.toLowerCase()) return;
          const message='Soll ich für unseren Ausflug nach '+row.to+' als Anlass „'+reason+'“ festhalten?';
          return {privateAudio:true,valid,reply:message,played() {
            if (valid()) answer={row,text:message,reason,at:now()};
          }};
        }};
      }
      try {
        if (heard.reason) {
          if (!store.revise(heard.row,heard.reason)) return reply('Der Ausflugsplan bleibt unverändert.');
          jobs.wake(heard.row.id);
          return reply('Den Anlass habe ich geändert. Das Briefing wird aktualisiert.');
        }
        if (store.accept(heard.row,heard.hit)) return reply('„'+heard.hit+'“ steht jetzt auch in unserem Ausflugsplan.');
      } catch {}
      return reply('Ich konnte den Ausflugsplan nicht ergänzen.');
    };
  }
  return {saved,clear,removed,valid,finish,take,event:()=>queued,waiting:()=>!!answer && now()-answer.at<=30000};
}
module.exports={createSuggestion};
