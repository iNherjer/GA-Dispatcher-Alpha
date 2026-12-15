'use strict';

// One runtime, one current profile. No file, cloud or tool interface.
const lifetime=15*60*1000;
function maskAddress(text,address) {
    if (!address) return text;
    // Literal punctuation-delimited vocatives only. Preserve ordinary mentions and substrings.
    const literal=address.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    return text.replace(new RegExp('(^|[,.!?]\\s*)'+literal+'(?=\\s*[,!.?]|$)','giu'),
        (_,prefix)=>prefix+'…');
}

function createConversation(now) {
    let rows=[],timer,last,remaining=0,until=0;
    function clearHistory() {
        clearTimeout(timer);
        rows=[];
        last=timer=undefined;
    }
    function clear() { clearHistory(); remaining=until=0; }
    function expire(t) {
        if (last!==undefined && (t<last || t-last>=lifetime)) clearHistory();
    }
    function recent(capturedAt) {
        const t=now();
        expire(t);
        if (!rows.length || !Number.isSafeInteger(capturedAt) || capturedAt>t || capturedAt<=last) return [];
        const selected=[];
        let size=0;
        for (const row of rows.slice(-4).reverse()) {
            size+=row.pilot.length+row.begleitung.length;
            if (size>1200) break;
            selected.unshift(row);
        }
        return selected;
    }
    function heard(reply,address) {
        if (address && maskAddress(reply,address)!==reply) {
            remaining=6;
            until=now()+10*60000;
        } else if (remaining) remaining--;
    }
    function remember(pilot,reply,address) {
        expire(now());
        rows.push({pilot,begleitung:maskAddress(reply,address)});
        if (rows.length>8) rows.shift();
        last=now();
        clearTimeout(timer);
        timer=setTimeout(clearHistory,lifetime);
        timer.unref?.();
    }
    return {clear,clearHistory,heard,remember,recent,allowAddress:()=>!remaining || now()>=until};
}
module.exports={createConversation,maskAddress};
