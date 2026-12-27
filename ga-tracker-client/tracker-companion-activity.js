'use strict';

// Desktop messages and playback polls share one sequence. Silence of the
// desktop hold is not evidence that an external radio channel is clear.
function createCompanionActivity({now=Date.now,output}) {
  let sequence=0,seen=-Infinity,pressed=false,hold=false,lastRelease=-Infinity,lastPress=0;
  const listeners=new Set();
  function accept(value) {
    if (typeof value!=='string') return false;
    const match=/^([1-9]\d{0,15}),(\d{1,15}),([01]),([01]),(\d{1,15})$/.exec(value);
    if (!match) return false;
    const [,id,at,key,radio,press]=match.map(Number);
    const t=now();
    if (!Number.isSafeInteger(id) || id<=sequence || at>t || t-at>5000 || at<seen || press>at || press<lastPress) return false;
    sequence=id;
    seen=at;
    // A rapid release may overtake the press on another loopback connection.
    const missedPress=press>lastPress && !key && t-press<=5000;
    lastPress=press;
    if ((pressed && !key) || missedPress) lastRelease=t;
    pressed=!!key;
    hold=!!radio;
    if (pressed || hold || missedPress) for (const stop of [...listeners]) {
      try { stop(); } catch { /* Never break a normal desktop playback poll. */ }
    }
    return true;
  }
  function inputState() {
    const t=now();
    const fresh=t>=seen && t-seen<=5000;
    return {
      recording:fresh ? pressed || t-lastRelease<3000 : undefined,
      radioHold:fresh ? hold : undefined
    };
  }
  // Taste gedrückt oder Funkpause, ohne den Nachlauf von inputState: ab jetzt würde eine Ansage dazwischenreden.
  function pilotTalking() {
    const t=now();
    return t>=seen && t-seen<=5000 && (pressed || hold);
  }
  function snapshot(ownId) {
    let audio;
    try { audio=output?.companionAudioState?.(ownId); } catch { /* Unknown blocks initiative. */ }
    return {...inputState(),audioBusy:audio?.audioBusy,warning:audio?.warning};
  }
  function watch(ownId,stop) {
    listeners.add(stop);
    const unsubscribe=output?.watchCompanionAudio?.(ownId,stop);
    return ()=>{listeners.delete(stop);unsubscribe?.();};
  }
  return Object.freeze({accept,inputState,pilotTalking,snapshot,watch});
}
module.exports={createCompanionActivity};
