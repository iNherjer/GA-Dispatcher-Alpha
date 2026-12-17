'use strict';
// Spätere Ausflüge in der Cloud (Freiflug-Passagier Etappe 7, Umbauplan §21/§22).
// Profilfeld companionTrips: gelesen mit dem Abgleich der Companion-Auswahl (alle 90 s, ein Head-Abruf für beide
// Felder). Schreiben über fieldPatch gegen die gelesene Revision; bei einem fremden Commit dazwischen neu lesen und wiederholen.
// Geschrieben wird nach einem Ja (Anlegen), beim Ergänzen, mit dem Briefing und beim Löschen nach der Landung.
// Einträge enthalten Worte aus dem Gespräch (Anlass): nie ins Log.

const core = require('../pax-companion-trips-core.js');
const MAX_TRIES = 3;

function createTripCloud({client, log = () => {}} = {}) {
    if (!client || typeof client.read !== 'function' || typeof client.write !== 'function') throw new TypeError('trip_client');
    let doc = core.validate(null), loaded = false, chain = Promise.resolve();

    function accept(value) { doc = core.validate(value); loaded = true; }
    // Schreibvorgänge nacheinander, damit Anlegen und Landung sich nicht überholen.
    function queue(task) {
        const run = chain.then(task, task);
        chain = run.catch(() => {});
        return run;
    }
    async function mutate(change) {
        for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
            const result = await client.read(['field:companionTrips']);
            if (!result?.migrated) return {status: 'unavailable'};
            accept(result.profile?.companionTrips);
            const outcome = change(doc);
            if (!outcome.write) return outcome;
            try {
                await client.write({companionTrips: outcome.doc}, {fieldPatch: true, expectedRevision: result.revision});
                doc = core.validate(outcome.doc);
                return outcome;
            } catch (error) {
                if (error?.status !== 409 || attempt === MAX_TRIES) throw error;
                log(`COMPANION_TRIPS conflict retry=${attempt}`);
            }
        }
        return {status: 'failed'};
    }
    function add(draft) {
        return queue(() => mutate(current => {
            const result = core.add(current, draft);
            return {...result, write: result.status === 'added'};
        })).then(result => {
            log(`COMPANION_TRIPS add status=${result.status}`);
            return result;
        });
    }
    // change(draft) ändert den Entwurf; false heißt keine Änderung. Ergebnis wie core.update.
    function update(id, change, what = 'update') {
        return queue(() => mutate(current => {
            const result = core.update(current, id, change);
            return {...result, write: result.status === 'updated'};
        })).then(result => {
            log(`COMPANION_TRIPS ${what} status=${result.status}`);
            return result;
        });
    }
    function remove(id, what = 'remove') {
        return queue(() => mutate(current => {
            const result = core.remove(current, id);
            return {...result, status: result.removed ? 'removed' : 'missing', write: result.removed};
        })).then(result => {
            log(`COMPANION_TRIPS ${what} status=${result.status}`);
            return result;
        });
    }
    return Object.freeze({
        accept, add, update, remove,
        loaded: () => loaded,
        list: profileId => core.forProfile(doc, profileId),
        get: id => core.validate(doc).items.find(row => row.id === id) || null,
        check: draft => core.check(doc, draft),
        match: (profileId, from, to) => core.matchFlight(doc, profileId, from, to),
        active: (profileId, at = Date.now()) => core.active(doc, profileId, at),
        idle: () => chain
    });
}

module.exports = {createTripCloud};
