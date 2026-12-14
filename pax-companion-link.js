'use strict';
(function(root,factory){
    if (typeof module==='object' && module.exports) module.exports=factory;
    else {
        let storage;
        try { storage=root.localStorage; } catch { return; }
        const sync=factory(root.GAPaxCompanionStore,storage,
            ()=>root.gaCompanionConnection?.(),Date.now,()=>{
                if (!root.liveTrackerCapabilities?.includes('companion.ideas.v1') || !root.gaAirportTypes) return;
                let gs;
                try { gs=Math.round(Number(root.getAircraftPresetData?.()?.tas)); } catch {}
                return root.GACompanionOuting(root.gaAirportTypes.getSelected(),gs);
            });
        root.addEventListener('gacompanionconfirmed',sync);
        root.addEventListener('gatrackercapabilitieschange',sync);
        root.addEventListener('gacompanionsaved',sync);
        root.addEventListener('storage',sync);
        root.addEventListener('ga:airport-types-changed',sync);
        root.addEventListener('ga:aircraft-preset-changed',sync);
    }
})(globalThis,function createLink(store,storage,connection,now=Date.now,readOuting=()=>undefined){
    let previous='', renewed=0;
    return function sync(){
        try {
            const link=connection();
            const id=storage.getItem('ga_saved_id')?.trim();
            if (!id || link?.pilotId!==id) return;
            const key=store.storageKey(storage);
            const raw=storage.getItem(key);
            if (!raw || globalThis.gaCompanionCanRelay?.(key,raw)===false) return;
            const revision=JSON.parse(raw).revision;
            // Original preview-only libraries require a fresh save before sharing.
            if (!revision) return;
            let outing;
            try { outing=readOuting(); } catch { /* Filters may still be loading. */ }
            const stamp=JSON.stringify([id,link.token,revision,outing]);
            if (stamp===previous && now()<renewed+30000) return;
            const library=store.open(storage,id);
            if (library.state.revision!==revision) return;
            const selection=library.selection();
            // A missed deselection must also converge after a tracker restart.
            link.send({type:'companion_selection',revision,selection,...(selection.enabled && outing ? {outing}:{}),helpRevision:'companion-web.de.1'});
            previous=stamp;
            renewed=now();
        } catch { /* No fallback to a guest, another pilot or an earlier profile. */ }
    };
});
