(function (root, factory) {
    'use strict';
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./pax-companion-profile-core.js'));
    else root.GAPaxCompanionStore = factory(root.GAPaxCompanionProfile);
})(globalThis, function (core) {
    'use strict';
    const schema = 'ga.companion-library.v1';

    function storageKey(storage) {
        const id = (storage.getItem('ga_saved_id') || '').trim();
        return schema + (id ? '.pilot.' + encodeURIComponent(id) : '.guest');
    }

    // „Empfindlicher Magen“ je Profil: {profilId: {value, at}} in eigenem Schlüssel und eigenem Cloud-Feld.
    // Ältere Web-Stände schreiben die Bibliothek ohne ihnen unbekannte Felder zurück; hier bleibt der Wert erhalten.
    const stomachKey = storage => storageKey(storage).replace(schema,'ga.companion-stomach.v1');
    function normalizeStomach(map) {
        const rows=map && typeof map==='object' && !Array.isArray(map) ? Object.entries(map) : [];
        return Object.fromEntries(rows.filter(([id,row])=>/^[0-9a-f-]{36}$/.test(id) && core.stomachValue(row?.value)!==null
            && Number.isSafeInteger(row.at) && row.at>0).sort(([a],[b])=>a<b?-1:1).map(([id,{value,at}])=>[id,{value,at}]));
    }
    function readStomach(storage) {
        try { return normalizeStomach(JSON.parse(storage.getItem(stomachKey(storage)))); } catch { return {}; }
    }
    function writeStomach(storage,map) { storage.setItem(stomachKey(storage),JSON.stringify(normalizeStomach(map))); }
    // Je Profil gewinnt der neuere Wert; bei bewusster Wahl einer Seite deren Wert.
    function mergeStomach(local,remote,prefer=null) {
        const a=normalizeStomach(local), b=normalizeStomach(remote);
        if (prefer) return normalizeStomach(prefer==='remote' ? {...a,...b} : {...b,...a});
        const newer=(x,y)=>x.at!==y.at ? x.at>y.at : x.value>=y.value;
        return normalizeStomach({...b,...Object.fromEntries(Object.entries(a).filter(([id,row])=>!b[id] || newer(row,b[id])))});
    }

    function validate(data) {
        if (data?.schema !== schema || !Array.isArray(data.profiles) || typeof data.enabled !== 'boolean') {
            throw new TypeError('Invalid library');
        }
        const profiles = data.profiles.map(core.restore);
        const ids = new Set(profiles.map(p => p.id));
        if (ids.size !== profiles.length || (profiles.length ? !ids.has(data.defaultId) : data.defaultId !== null || data.enabled)) {
            throw new TypeError('Invalid companion selection');
        }
        const revision=Number.isSafeInteger(data.revision) && data.revision>0 ? data.revision : 0;
        return Object.freeze({schema, revision, profiles:Object.freeze(profiles), defaultId:data.defaultId, enabled:data.enabled});
    }

    function open(storage, expectedPilotId) {
        const key = storageKey(storage);
        if (expectedPilotId !== undefined && key !== schema+'.pilot.'+encodeURIComponent(expectedPilotId)) {
            throw new Error('companion_conflict');
        }
        let raw = storage.getItem(key);
        // Keep the first Maren as a preview until the user actually saves.
        const first = raw === null ? core.fromTemplate() : null;
        let current = validate(first ? {schema,profiles:[first],defaultId:first.id,enabled:false} : JSON.parse(raw));
        function assertCurrent() {
            if (storageKey(storage) !== key || storage.getItem(key) !== raw) throw new Error('companion_conflict');
        }
        function stomach(id) { return readStomach(storage)[id]?.value ?? core.stomachDefault; }
        function commit(candidate, stomachChanged = false) {
            // Revision belongs to the tracker selection. The full raw value
            // still protects concurrent library edits, including inactive profiles.
            const normalized=validate(candidate);
            const onboard=state=>state.enabled ? state.profiles.find(p=>p.id===state.defaultId) : null;
            const changed=stomachChanged || JSON.stringify(onboard(normalized))!==JSON.stringify(onboard(current));
            const revision=changed || (normalized.enabled && !current.revision)
                ? Math.max(Date.now(),current.revision+1) : current.revision;
            if (!Number.isSafeInteger(revision)) throw new Error('companion_conflict');
            const next=Object.freeze({...normalized,revision});
            const serialized = JSON.stringify(next);
            assertCurrent();
            storage.setItem(key,serialized);
            raw = serialized;
            current = next;
            return current;
        }
        function save(profile, {makeDefault=false, enabled=current.enabled, stomach:value} = {}) {
            const profiles = current.profiles.slice();
            const index = profiles.findIndex(p => p.id === profile.id);
            if (index < 0) profiles.push(profile);
            else profiles[index] = profile;
            const defaultId = makeDefault || !current.defaultId ? profile.id : current.defaultId;
            const next={schema,profiles,defaultId,enabled};
            if (value===undefined || value===stomach(profile.id)) return commit(next);
            if (core.stomachValue(value)===null) throw new RangeError('Invalid companion trait');
            assertCurrent();
            const before=readStomach(storage);
            writeStomach(storage,{...before,[profile.id]:{value,at:Math.max(Date.now(),(before[profile.id]?.at || 0)+1)}});
            try { return commit(next,enabled && defaultId===profile.id); }
            catch (error) { try { writeStomach(storage,before); } catch { /* keep the first error */ } throw error; }
        }
        function remove(id) {
            const profiles = current.profiles.filter(p => p.id !== id);
            if (profiles.length === current.profiles.length) throw new Error('unknown_companion');
            const removedDefault = id === current.defaultId;
            return commit({schema,profiles,defaultId:removedDefault ? profiles[0]?.id ?? null : current.defaultId,
                enabled:!removedDefault && current.enabled});
        }
        // Selection only, never the full library. No transport or background sync here.
        function selection() {
            assertCurrent();
            const profile = current.enabled ? current.profiles.find(p => p.id === current.defaultId) : null;
            const value = profile ? readStomach(storage)[profile.id]?.value : undefined;
            return Object.freeze({schema:'ga.companion-selection.v1', enabled:current.enabled, profile,
                ...(value===undefined ? {} : {stomach:value})});
        }
        return Object.freeze({get state(){return current;},guest:key===schema+'.guest',save,remove,selection,stomach});
    }
    return Object.freeze({open,storageKey,validate,readStomach,writeStomach,mergeStomach});
});
