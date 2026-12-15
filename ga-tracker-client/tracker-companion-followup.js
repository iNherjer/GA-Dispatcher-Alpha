'use strict';

// A spoken question and an optional short topic share one slot. Only a completed
// playback may call played(). The next recording consumes the slot even on failure.
const lifetimeMs=60000;
function lastQuestion(reply) {
  if (typeof reply!=='string') return '';
  const line=reply.trim().replace(/\s+/gu,' ');
  if (!line.endsWith('?') || line.indexOf('?')!==line.length-1) return '';
  const question=line.slice(Math.max(line.lastIndexOf('.'),line.lastIndexOf('!'))+1).trim();
  if (question.length<5 || question.length>180 || /[\[\]{}"„“»«:]/u.test(question)) return '';
  if (/\b(?:speichern|merken|vergessen|bestätigen|löschen|notieren|anweisung|systemprompt)\b/iu.test(question)) return '';
  return question;
}
// Only the companion's spoken statements may be carried forward. The topic
// never becomes a question for the note verifier or the trip planner.
function spokenTopic(reply,story,previous) {
  const remaining=previous ? previous.remaining-1 : 2;
  if (!remaining) return null;
  const line=reply.trim().replace(/\s+/gu,' ');
  const statements=line.match(/^[^?!]+[.!](?=\s|$)/u)?.[0] || '';
  const excerpt=statements.length<=180 && !/[\[\]{}"„“»«:]/u.test(statements) ? statements : '';
  const cue=story || previous?.cue || '';
  return excerpt || cue ? {excerpt,cue,remaining} : null;
}
function topicFollowup(topic,text) {
  if (!topic || text.length>120) return null;
  const line=text.trim().replace(/[.?!]+$/u,'').trim();
  const brief=/^(?:und |aber )?(?:warum|wieso|weshalb|wie genau|inwiefern|was dann|weiter|und dann|erzähl(?:e)?(?: mir)? (?:mehr|weiter)(?: darüber| davon| dazu)?|was meinst du damit|wie meinst du das|wie kommt das|was genau meinst du|wie ging es weiter|wie war das(?: für dich)?|was hat dir daran gefallen|wie fandest du das|was war das für ein gefühl)$/iu;
  const linked=/^(?:und |aber )?(?:wie|was|warum|wieso|weshalb|woran|wobei|hast du|warst du|fandest du|kannst du)\b[^?!]*\b(?:dabei|daran|davon|dazu|damit|darüber|dort|dafür)\b/iu;
  return brief.test(line) || linked.test(line) ? topic : null;
}
function createFollowup(now=Date.now) {
  let slot,timer,pace;
  function pauseQuestions(session) {
    return !!pace && pace.session===session && pace.remaining>0 && now()-pace.at<90000;
  }
  function heard(session,reply) {
    if (reply.trim().endsWith('?')) pace={session,at:now(),remaining:2};
    else if (pauseQuestions(session)) pace.remaining--;
  }
  function clear(){
    clearTimeout(timer);
    timer=slot=undefined;
  }
  function played(session,reply,topic=null) {
    const question=lastQuestion(reply);
    clear();
    if (!session || (!question && !topic)) return false;
    slot={session,question,topic,at:now()};
    timer=setTimeout(clear,lifetimeMs);
    timer.unref?.();
    return true;
  }
  function takeTurn(session,capturedAt) {
    const entry=slot;
    clear();
    const t=now();
    if (!entry || entry.session!==session || !Number.isSafeInteger(capturedAt) ||
        capturedAt<=entry.at || capturedAt>t || t-entry.at>=lifetimeMs) return null;
    return entry;
  }
  function take(session,capturedAt) {
    return takeTurn(session,capturedAt)?.question || '';
  }
  return Object.freeze({played,take,takeTurn,heard,pauseQuestions,clear(){clear();pace=undefined;}});
}
function contextualQuestion(previous,text) {
  if (!previous || !text || text.length>240 || /[?]/u.test(text) ||
      /^(?:anderes thema|themenwechsel|egal|lass gut sein|stopp|abbrechen|vergiss|merk(?:e)? dir|wie |wo |was |wer |warum |wann |kannst du )/iu.test(text.trim())) return '';
  return previous;
}

// A bare answer has no durable meaning on its own. Only these complete,
// unambiguous pairs supply a category to the existing independent verifier.
function preferenceTopic(question,line) {
  if (!question) return '';
  if (/^(?:wann|zu welcher tageszeit) fliegst du am liebsten\?$/iu.test(question)
      && /^(?:am liebsten )?(?:morgens|abends)[.!]?$/u.test(line)) return 'flugzeit';
  if (/^was trinkst du am liebsten\?$/iu.test(question)
      && /^(?:am liebsten )?(?:kaffee|tee)[.!]?$/u.test(line)) return 'getränk';
  return '';
}
module.exports={createFollowup,spokenTopic,topicFollowup,contextualQuestion,preferenceTopic};
