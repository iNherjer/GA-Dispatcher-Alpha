'use strict';

const fs=require('node:fs');
const path=require('node:path');
const {randomUUID,createHash}=require('node:crypto');
const profiles=require('../pax-companion-profile-core');
const schema='ga.companion-tracker.v1';

// Persist only the validated selection, never the incoming relay envelope.
function normalizeCommand(command) {
  const {revision,selection,helpRevision}=command;
  if (!Number.isSafeInteger(revision) || revision<=0 ||
      selection?.schema!=='ga.companion-selection.v1' || typeof selection.enabled!=='boolean') {
    throw Error('invalid_selection');
  }
  const profile=selection.enabled ? profiles.restore(selection.profile) : null;
  const outing=profile && command.outing && require('../pax-companion-outing-core')(command.outing.categories,command.outing.gs);
  // Eigenes Feld neben dem Profil; fehlt es (älterer Web-Stand), bleibt es unbekannt.
  const stomach=profile ? profiles.stomachValue(selection.stomach) : null;
  return {revision,...(outing?{outing}:{}),selection:{schema:selection.schema,enabled:selection.enabled,profile,...(stomach===null?{}:{stomach})},
    helpRevision:typeof helpRevision==='string' && helpRevision.length<=80 ? helpRevision : undefined};
}

function createSelectionStore({directory,pilotId}) {
  if (typeof pilotId!=='string' || !pilotId.trim()) throw Error('missing_pilot');
  const owner=createHash('sha256').update(pilotId).digest('hex');
  const file=path.join(directory,'companion-selection-'+owner+'.json');
  function load() {
    let stat;
    try { stat=fs.lstatSync(file); }
    catch (error) { if (error.code==='ENOENT') return null; throw error; }
    if (!stat.isFile() || stat.size>128*1024) throw Error('invalid_file');
    const data=JSON.parse(fs.readFileSync(file,'utf8'));
    if (data?.schema!==schema || data.owner!==owner || !['on','quiet','off'].includes(data.mode)
        || !Number.isSafeInteger(data.quietUntil) || data.quietUntil<0
        || (data.mode==='quiet')!==(data.quietUntil>0)) throw Error('invalid_state');
    return {command:normalizeCommand(data.command),mode:data.mode,quietUntil:data.quietUntil};
  }
  function save(command,mode,quietUntil) {
    const data=JSON.stringify({schema,owner,command:normalizeCommand(command),mode,quietUntil});
    const tmp=file+'.'+randomUUID()+'.tmp';
    fs.mkdirSync(directory,{recursive:true});
    try {
      fs.writeFileSync(tmp,data,{flag:'wx',mode:0o600});
      fs.renameSync(tmp,file);
    } finally { try { fs.unlinkSync(tmp); } catch {} }
  }
  return {load,save};
}
module.exports={createSelectionStore,normalizeCommand};
