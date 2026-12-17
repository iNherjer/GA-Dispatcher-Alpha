'use strict';
const cloud=require('../cloud-sync-client');
const {requestJson}=require('./tracker-navcom-preferences');

function createClient({pilotId,pin}) {
    return cloud.create({pilotId,pin,request:requestJson,baseUrl:'https://ga-proxy.einherjer.workers.dev/api/sync-v2/'});
}
// Ein Head-Abruf für Auswahl und spätere Ausflüge (Etappe 7); der Ausflugsteil kommt nur bei Änderung neu.
function start({pilotId,pin,companion,trips,client=createClient({pilotId,pin})}) {
    let busy=false;
    async function refresh() {
        if (busy) return;
        busy=true;
        try {
            const result=await client.read(trips ? ['field:companionSelection','field:companionTrips'] : ['field:companionSelection']);
            const command=result.profile?.companionSelection;
            if (command) companion.configureCloud(pilotId,command);
            if (trips && result.migrated) trips.accept(result.profile?.companionTrips);
        } catch { /* Offline or incomplete response. Keep the last validated selection. */ }
        finally { busy=false; }
    }
    void refresh();
    const timer=setInterval(refresh,90000);
    timer.unref();
    return {refresh,stop:()=>clearInterval(timer)};
}
module.exports={start,createClient};
