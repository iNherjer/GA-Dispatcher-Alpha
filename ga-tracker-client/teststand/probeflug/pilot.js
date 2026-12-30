'use strict';
// Bedient die Mission wie die App: Befehle über das Relay, erst wenn der Tracker sie anbietet.
const uhr = require('./uhr');
// Startwert, Suchzustand und nicht freigegebene Planerfakten der freien Suche.
const GEHEIMES = /geheimer-startwert|sarSearchV3|sarScenario|"hidden"|noTarget/;
const ABLAUF = {einsteigen: ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission'], aussteigen: ['sign_manifest', 'confirm_unload'],
    // Training: Die Kamera ist die einzige Ladung, die Übung beginnt mit dem Knopf „Bereit“.
    einsteigenTraining: ['prepare_mission', 'start_boarding', ['set_manifest_item', {itemId: 'camera', action: 'load'}], 'sign_manifest', 'confirm_load', 'start_mission'], uebung: ['training_ready'],
    // Freie Suche: die Knöpfe aus EFB und Web.
    sichtungVorn: [['sar_action', {action: 'report_sighting', side: 'ahead'}]], drueber: [['sar_action', {action: 'mark_position'}]], wohin: ['poi_orientation'], wasFehlt: ['poi_status'],
    beenden: [['sar_action', {action: 'end_search'}], ['sar_action', {action: 'answer_end', value: true}]],
    aussteigenTraining: [['set_manifest_item', {itemId: 'camera', action: 'unload'}], 'sign_manifest', 'confirm_unload']};

function createPilot({relay, flug, melde}) {
    let lauf = null, geschlossen = false, nummer = 0;
    const quittungen = new Map();
    relay.on('gesendet', n => {
        // Startwert und Suchzustand der freien Suche dürfen den Tracker nie verlassen.
        if (GEHEIMES.test(JSON.stringify(n))) melde('geheimnis', {art: n.trackerAck?.type || Object.keys(n).join(',').slice(0, 120)});
        if (n.trackerMissionAuthority) { if (lauf && !n.trackerMissionAuthority.activeRun) geschlossen = true; lauf = n.trackerMissionAuthority.activeRun || null; }
        const q = n.trackerAck;
        if (q?.type === 'mission_execution_intent_ack') { if (q.activeRun) lauf = q.activeRun; quittungen.get(q.commandId)?.(q); quittungen.delete(q.commandId); }
    });
    async function befehl(intent, payload = {}) {
        let fehler = '';
        for (let i = 0; i < 120; i++) {
            if (lauf) {
                const commandId = `probeflug-${++nummer}`;
                const q = await new Promise(resolve => {
                    quittungen.set(commandId, resolve); setTimeout(() => resolve({ok: false, error: 'keine_quittung'}), 10000);
                    relay.sende({target: 'tracker', syncId: 'PROBEFLUG', pin: '1234', trackerCommand: {type: 'mission_execution_intent', missionId: lauf.missionId, runId: lauf.runId, expectedRevision: lauf.revision, commandId, clientId: 'web', intent, payload, pin: '1234'}});
                });
                if (q.ok) { melde('mission', {befehl: intent, versuche: i + 1}); return true; }
                fehler = q.error;
            }
            await uhr.schlafe(1000);
        }
        melde('mission', {befehl: intent, fehler: fehler || 'keine_mission'});
        return false;
    }
    return {async tu({schritt}) {
        for (const intent of ABLAUF[schritt]) if (!await befehl(...[intent].flat())) return;
        for (let i = 0; schritt.startsWith('aussteigen') && !geschlossen && i < 180; i++) await uhr.schlafe(1000);
        flug.signale.add(schritt);
        melde('mission', {fertig: schritt, geschlossen});
    }};
}
module.exports = {createPilot, GEHEIMES};
