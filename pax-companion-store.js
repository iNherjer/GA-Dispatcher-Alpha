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
        function commit(candidate) {
            // Revision belongs to the tracker selection. The full raw value
            // still protects concurrent library edits, including inactive profiles.
            const normalized=validate(candidate);
            const onboard=state=>state.enabled ? state.profiles.find(p=>p.id===state.defaultId) : null;
            const changed=JSON.stringify(onboard(normalized))!==JSON.stringify(onboard(current));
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
        function save(profile, {makeDefault=false, enabled=current.enabled} = {}) {
            const profiles = current.profiles.slice();
            const index = profiles.findIndex(p => p.id === profile.id);
            if (index < 0) profiles.push(profile);
            else profiles[index] = profile;
            const defaultId = makeDefault || !current.defaultId ? profile.id : current.defaultId;
            return commit({schema,profiles,defaultId,enabled});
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
            return Object.freeze({schema:'ga.companion-selection.v1', enabled:current.enabled, profile});
        }
        return Object.freeze({get state(){return current;},guest:key===schema+'.guest',save,remove,selection});
    }
    return Object.freeze({open,storageKey,validate});
});
