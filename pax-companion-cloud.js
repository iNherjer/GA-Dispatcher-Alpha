'use strict';
(function(root, factory) {
    if (typeof module==='object' && module.exports) module.exports=factory;
    else root.GACompanionSync=factory(root.GAPaxCompanionStore);
})(globalThis, function createSync(store) {
    // The tracker revision only changes for the onboard profile. Compare the
    // complete validated library against the last common snapshot on the web.
    async function reconcile({storage, pilot, client, current, resolve, readLegacy}) {
        const key=store.storageKey(storage);
        const baseKey='ga.companion-base.v1:'+key;
        const raw=storage.getItem(key);
        const local=raw===null ? null : store.open(storage,pilot).state;
        const base=storage.getItem(baseKey);
        const unchanged=()=>current() && storage.getItem(key)===raw && storage.getItem(baseKey)===base;
        const result=await client.read(['field:companionLibrary','field:companionStomach']);
        if (!unchanged()) return 'retry';
        if (!result.migrated) {
            if (!local) return 'empty';
            if (!readLegacy || base) return 'pending';
            // Same guarded first migration as pilot weight. Never create an
            // empty mission in place of an existing legacy pilot account.
            const legacy=await readLegacy();
            if (!legacy || typeof legacy!=='object' || Array.isArray(legacy)) return 'pending';
            if (!unchanged()) return 'retry';
            await client.write(legacy,{expectedRevision:0,legacyTime:legacy.lastModified || 0});
            return 'retry';
        }
        const remote=result.profile.companionLibrary==null ? null : store.validate(result.profile.companionLibrary);
        // Regler „Empfindlicher Magen“: eigenes Feld, ältere Web-Stände lassen es unberührt.
        const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
        const remoteStomach=store.mergeStomach({},result.profile.companionStomach);
        const adopt=prefer=>{
            const mine=store.readStomach(storage), merged=store.mergeStomach(mine,remoteStomach,prefer);
            if (!same(mine,merged)) store.writeStomach(storage,merged);
            return merged;
        };
        const a=local && JSON.stringify(local), b=remote && JSON.stringify(remote);
        if (a===b) {
            if (a && a!==base) storage.setItem(baseKey,a);
            if (!a) return 'empty';
            const stomach=adopt(null);
            if (!same(stomach,remoteStomach)) {
                const saved=await client.write({companionStomach:stomach},{fieldPatch:true,expectedRevision:result.revision});
                if (!current()) return 'retry';
                if (client.knownRevision()===result.revision) client.acknowledge(saved.revision);
            }
            return 'synced';
        }
        let choice=null;
        if (a && a!==base && b!==base) {
            choice=resolve?.(remote);
            if (!choice || !unchanged()) return 'conflict';
        }
        if (remote && (!local || a===base || choice==='remote')) {
            adopt(choice);
            storage.setItem(key,b);
            storage.setItem(baseKey,b);
            return 'loaded';
        }
        if (!local || (!remote && base && choice!=='local')) return 'pending';
        // Never allow an older device clock to invalidate a confirmed switch.
        let next=local;
        if (remote && local.revision<=remote.revision && choice==='local') {
            next={...local,revision:Math.max(Date.now(),remote.revision+1)};
        }
        const profile=next.enabled ? next.profiles.find(p=>p.id===next.defaultId) : null;
        const stomach=adopt(choice), value=profile ? stomach[profile.id]?.value : undefined;
        const command=next.revision ? {revision:next.revision,helpRevision:'companion-web.de.1',
            selection:{schema:'ga.companion-selection.v1',enabled:next.enabled,profile,...(value===undefined ? {} : {stomach:value})}} : null;
        const saved=await client.write({companionLibrary:next,companionSelection:command,
                ...(same(stomach,remoteStomach) ? {} : {companionStomach:stomach})},
            {fieldPatch:true,expectedRevision:result.revision});
        if (!current()) return 'retry';
        if (client.knownRevision()===result.revision) client.acknowledge(saved.revision);
        if (storage.getItem(baseKey)!==base) return 'retry';
        const sent=JSON.stringify(next);
        if (storage.getItem(key)!==raw) {
            storage.setItem(baseKey,sent);
            return 'retry';
        }
        if (next!==local) storage.setItem(key,sent);
        storage.setItem(baseKey,sent);
        return 'synced';
    }
    return {reconcile};
});
