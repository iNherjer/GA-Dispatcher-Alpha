(function () {
    'use strict';
    const entry = document.getElementById('openCompanions');
    if (!entry) return;
    const core = window.GAPaxCompanionProfile;
    const i18n = window.GAI18n;
    const t = key => i18n.t('companions.'+key);
    // Neuer Companion-Kern ist Standard (Umbauplan §23.2): Ortsgedächtnis, passende Erinnerungen und
    // VFR-Multitool-Wissen wirken dort nicht und sind ausgeblendet; ihre Werte bleiben im Profil für den
    // alten Kern (OpenAI-Stimme, Notschalter). true zeigt sie und die alte Taktbeschreibung wieder.
    const legacyCore = false;
    const legacyOnly = ['placeMemory','contextualRecall','knowsMultitool'];
    i18n.apply(document.getElementById('companionSettingsEntry'));

    function element(tag, parent, text, cls) {
        const node = document.createElement(tag);
        if (text !== undefined) node.textContent = text;
        if (cls) node.className = cls;
        parent.append(node);
        return node;
    }
    function button(parent,key,action) {
        const b = element('button',parent,t(key));
        b.type='button';
        b.onclick=action;
        return b;
    }
    function option(select,text,value) { select.add(new Option(text,value)); }

    function followViewport(dialog) {
        const viewport=window.visualViewport;
        const refresh=()=>{
            const height=viewport?.height || window.innerHeight;
            dialog.style.setProperty('--fc-height',height+'px');
            dialog.style.setProperty('--fc-top',(viewport?.offsetTop || 0)+'px');
            dialog.classList.toggle('fc-short',height<440);
        };
        function resize() {
            refresh();
            const field=document.activeElement;
            if (dialog.contains(field) && field.matches('input, textarea, select')) {
                field.scrollIntoView({block:'nearest'});
            }
        }
        refresh();
        const target=viewport || window;
        target.addEventListener('resize',resize);
        viewport?.addEventListener('scroll',refresh);
        dialog.addEventListener('close',()=>{
            target.removeEventListener('resize',resize);
            viewport?.removeEventListener('scroll',refresh);
        },{once:true});
    }

    entry.addEventListener('click',()=>{
        let store;
        try { store=window.GAPaxCompanionStore.open(localStorage); }
        catch { alert(t('loadError')); return; }
        const dialog=element('dialog',document.body);
        dialog.id='companionDialog';
        dialog.setAttribute('aria-labelledby','companionTitle');
        let draft, dirty=false;
        const mayDiscard=()=>!dirty || confirm(t('discard'));
        const close=()=>{ if (mayDiscard()) dialog.close(); };
        dialog.oncancel=e=>{ e.preventDefault(); close(); };
        dialog.onclose=()=>dialog.remove();
        const header=element('header',dialog);
        const title=element('div',header);
        element('small',title,t(store.guest?'guest':'pilot'));
        element('h2',title,t('title')).id='companionTitle';
        button(header,'close',close);
        const form=element('form',dialog);
        form.autocomplete='off';
        const scroll=element('div',form,undefined,'fc-scroll');
        const sidebar=element('aside',scroll);
        element('h3',sidebar,t('list'));
        const list=element('div',sidebar,undefined,'fc-list');
        const templateLabel=element('label',sidebar,t('template'));
        const template=element('select',templateLabel);
        option(template,t('blank'),'');
        for (const id of core.templateIds) {
            const p=core.fromTemplate(id);
            option(template,p.name+' · '+p.personality,id);
        }
        const actions=element('div',sidebar,undefined,'fc-actions');
        button(actions,'add',()=>{
            if (!mayDiscard()) return;
            const p=template.value ? core.fromTemplate(template.value) : core.create({name:t('new')});
            show(p,true);
            if (!template.value) controls.name.value='';
            controls.name.focus();
        });
        const upload=element('input',sidebar);
        upload.type='file';
        upload.accept='.json,application/json';
        upload.hidden=true;
        button(actions,'import',()=>upload.click());
        upload.onchange=async()=>{
            const file=upload.files[0];
            upload.value='';
            if (!file) return;
            try {
                if (file.size>65536) throw Error();
                const copy=core.duplicate(JSON.parse(await file.text()));
                if (dialog.open && mayDiscard()) show(copy,true);
            } catch { if (dialog.open) report('importError',true); }
        };

        const editor=element('section',scroll,undefined,'fc-editor');
        const controls={};
        function field(key, type='text', max=120, parent=editor) {
            const label=element('label',parent,undefined,type==='checkbox'?'fc-check':'');
            const caption=element('span',label,t(key));
            const input=element(['textarea','select'].includes(type)?type:'input',label);
            if (input.tagName==='INPUT') input.type=type;
            if (type==='checkbox') label.prepend(input);
            if (type==='text' || type==='textarea') input.maxLength=max;
            if (max>120 || type==='checkbox') label.classList.add('fc-wide');
            if (type==='range') {
                input.min=0; input.max=10;
                const count=element('b',caption);
                input.oninput=()=>{count.textContent=input.value;};
            }
            input.name=key;
            controls[key]=input;
            return input;
        }
        field('enabled','checkbox').disabled=store.guest;
        field('preferred','checkbox');
        field('name').required=true;
        const age=field('age','number');
        age.min=5; age.max=95;
        for (const key of ['relationship','address','occupation','origin']) field(key);
        field('personality','text',250);
        field('description','textarea',1200);
        field('personalStoryCue','textarea',500);
        field('interests','text',1700);
        field('knowsMultitool','checkbox');
        element('h3',editor,t('memory'),'fc-wide');
        element('small',editor,t('memoryHint'),'fc-wide');
        for (const key of core.memoryKeys) field(key,'checkbox');
        if (!legacyCore) for (const key of legacyOnly) controls[key].parentElement.hidden=true;
        const fileInfo=element('small',editor,undefined,'fc-wide');
        fileInfo.style.overflowWrap='anywhere';
        async function showFile(profile) {
            // Neuer Kern: <profil>-<32 Zeichen>.longterm.json (tracker-companion-recall.js), alter Kern: <profil>-<hash>.json.
            const suffix=legacyCore ? '.json' : '.longterm.json';
            fileInfo.textContent=t('fileHint')+' '+profile.id+'-*'+suffix;
            if (store.guest || !window.crypto?.subtle) return;
            try {
                const pilot=(localStorage.getItem('ga_saved_id') || '').trim();
                const data=JSON.stringify([legacyCore ? 'ga.companion-facts.v1' : 'ga.companion-longterm.v1',pilot,profile.id]);
                const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data));
                const owner=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
                if (draft===profile) fileInfo.textContent=t('fileHint')+' '+profile.id+'-'+(legacyCore ? owner : owner.slice(0,32))+suffix;
            } catch { /* The profile prefix still identifies the file on older clients. */ }
        }
        const voiceRow=element('div',editor,undefined,'fc-voices fc-wide');
        for (const key of ['gender','gemini','openai']) field(key,'select',0,voiceRow);
        for (const key of ['female','male']) option(controls.gender,t(key),key);
        function voices(chosen={}) {
            for (const [provider,names] of Object.entries(core.voiceOptions(controls.gender.value))) {
                const select=controls[provider];
                select.replaceChildren();
                for (const name of names) option(select,name,name);
                if (chosen[provider]) select.value=chosen[provider];
            }
        }
        controls.gender.onchange=()=>voices();
        element('h3',editor,t('traits'),'fc-wide');
        const traitKeys=Object.keys(core.fromTemplate().traits);
        const initiative=field('initiative','range');
        const panel=initiative.parentElement;
        panel.classList.add('fc-wide','fc-initiative');
        const hint=element('small',panel);
        hint.id='fc-initiative-hint';
        initiative.setAttribute('aria-label',t('initiative'));
        initiative.setAttribute('aria-describedby',hint.id);
        const updateValue=initiative.oninput;
        initiative.oninput=()=>{
            updateValue();
            const level=Number(initiative.value);
            const pace=core.initiativePacing(level);
            hint.textContent=!level ? t('initiativeOff') : legacyCore ? i18n.t('companions.pacing',{
                minutes:pace.minutes,attempts:pace.attempts,percent:level*10
            }) : t('initiativeOn');
            initiative.setAttribute('aria-valuetext',level ? level+' / 10' : t('initiativeOff'));
        };
        for (const key of traitKeys) if (key!=='initiative') field(key,'range');
        for (const key of ['anxiety','adventure']) {
            const note=element('small',controls[key].parentElement,t(key+'Hint'));
            note.id='fc-'+key+'-hint';
            controls[key].parentElement.classList.add('fc-wide');
            controls[key].setAttribute('aria-label',t(key));
            controls[key].setAttribute('aria-describedby',note.id);
        }
        // „Empfindlicher Magen“ steht neben dem Profil (pax-companion-store.js, Umbauplan §23.13), nicht in traits.
        const stomach=field('stomach','range');
        const stomachHint=element('small',stomach.parentElement,t('stomachHint'));
        stomachHint.id='fc-stomach-hint';
        stomach.parentElement.classList.add('fc-wide');
        stomach.setAttribute('aria-label',t('stomach'));
        stomach.setAttribute('aria-describedby',stomachHint.id);
        const tools=element('div',editor,undefined,'fc-actions fc-wide');
        const copy=button(tools,'copy',()=>{
            if (!mayDiscard()) return;
            const name=Array.from(draft.name).slice(0,55).join('')+' · '+t('suffix');
            show(core.update(core.duplicate(draft),{name}),true,store.stomach(draft.id));
        });
        const download=button(tools,'export',()=>{
            const link=document.createElement('a');
            link.download='companion-'+draft.name.replace(/[^\p{L}\p{N}-]/gu,'_')+'.json';
            link.href=URL.createObjectURL(new Blob([JSON.stringify(draft,null,2)],{type:'application/json'}));
            link.click();
            setTimeout(()=>URL.revokeObjectURL(link.href),1000);
        });
        const remove=button(tools,'remove',()=>{
            if (!confirm(t('confirm')+'\n'+fileInfo.textContent)) return;
            try { store.remove(draft.id); }
            catch (e) { failure(e); return; }
            show(selected());
            window.dispatchEvent(new Event('gacompanionsaved'));
            report('deleted');
        });
        const footer=element('footer',form);
        const status=element('span',footer);
        status.setAttribute('role','status');
        const save=element('button',footer,t('save'),'fc-primary');
        save.type='submit';
        function report(key,error=false) {
            status.textContent=key?t(key):'';
            status.classList.toggle('fc-error',error);
        }
        function failure(error) { report(error.message==='companion_conflict'?'conflict':'writeError',true); }
        function selected() { return store.state.profiles.find(p=>p.id===store.state.defaultId); }
        function show(profile, navigate=false, stomachLevel) {
            draft=profile;
            const {profiles,defaultId,enabled}=store.state;
            const existing=profiles.some(p=>p.id===profile?.id);
            dirty=Boolean(profile && !existing);
            list.replaceChildren();
            if (!profiles.length) element('p',list,t('empty'));
            for (const p of profiles) {
                const b=button(list,'name',()=>{ if (p.id!==draft?.id && mayDiscard()) show(p,true); });
                b.textContent=p.name;
                b.setAttribute('aria-pressed',String(p.id===draft?.id));
                if (p.id===defaultId) element('small',b,t('standard'));
            }
            editor.hidden=save.hidden=!profile;
            for (const b of [copy,download,remove]) b.disabled=!existing;
            report(dirty?'new':null);
            scroll.scrollTop=0;
            editor.scrollTop=0;
            if (!profile) return;
            for (const key of ['name','age','relationship','address','occupation','origin','personality','description','personalStoryCue','gender']) {
                controls[key].value=profile[key]??'';
            }
            controls.interests.value=profile.interests.join(', ');
            controls.knowsMultitool.checked=profile.knowsMultitool;
            for (const key of core.memoryKeys) controls[key].checked=profile[key];
            showFile(profile);
            controls.enabled.checked=enabled && !store.guest && store.state.revision>0;
            controls.preferred.checked=!defaultId || defaultId===profile.id;
            controls.preferred.disabled=controls.preferred.checked;
            voices(profile.voices);
            for (const key of traitKeys) {
                controls[key].value=profile.traits[key];
                controls[key].oninput();
            }
            stomach.value=stomachLevel ?? store.stomach(profile.id);
            stomach.oninput();
            if (navigate && matchMedia('(max-width:767px)').matches) {
                scroll.scrollTop=editor.getBoundingClientRect().top-scroll.getBoundingClientRect().top;
            }
        }
        editor.oninput=()=>{dirty=true;copy.disabled=download.disabled=true;report('new');};
        form.onsubmit=e=>{
            e.preventDefault();
            if (!draft) return;
            const values=Object.fromEntries(new FormData(form));
            let next;
            try {
                next=core.update(draft,{
                    name:values.name,age:values.age===''?null:Number(values.age),gender:values.gender,
                    voices:{gemini:values.gemini,openai:values.openai},relationship:values.relationship,
                    address:values.address,occupation:values.occupation,origin:values.origin,
                    personality:values.personality,description:values.description,personalStoryCue:values.personalStoryCue,
                    interests:values.interests===draft.interests.join(', ') ? draft.interests :
                        values.interests.split(',').map(s=>s.trim()).filter(Boolean),
                    knowsMultitool:controls.knowsMultitool.checked,
                    ...Object.fromEntries(core.memoryKeys.map(key=>[key,controls[key].checked])),
                    traits:Object.fromEntries(traitKeys.map(key=>[key,Number(values[key])]))
                });
            } catch { report('invalid',true); return; }
            try { store.save(next,{makeDefault:controls.preferred.checked,enabled:controls.enabled.checked,stomach:Number(values.stomach)}); }
            catch (error) { failure(error); return; }
            show(next);
            window.dispatchEvent(new Event('gacompanionsaved'));
            report('saved');
        };
        show(selected());
        followViewport(dialog);
        dialog.showModal();
    });
})();

(function(){
    'use strict';
    const byId=id=>document.getElementById(id);
    const enabled=byId('companionEnabled'), choice=byId('companionChoice');
    if (!enabled || !choice) return;
    const store=window.GAPaxCompanionStore;
    const t=key=>window.GAI18n.t('companions.'+key);
    const pilot=()=>localStorage.getItem('ga_saved_id')?.trim() || '';
    const connected=()=>pilot() && window.gaAutoSyncSetting?.() && window.getSyncId?.()===pilot()
        && window.getSyncPin?.() && window._syncProfileClient;
    let library, busy=false, again=false, status='local', owner;
    function report(key) {
        status=key;
        byId('companionSyncStatus').textContent=key==='empty'?'':t(key);
        byId('companionConflict').hidden=key!=='diverged';
    }
    function render() {
        try {
            owner=pilot();
            library=store.open(localStorage);
            const state=library.state;
            choice.replaceChildren(...state.profiles.map(p=>new Option(p.name,p.id)));
            choice.value=state.defaultId || '';
            choice.disabled=!state.profiles.length;
            enabled.checked=state.enabled;
            enabled.disabled=library.guest || choice.disabled;
            report(status);
        } catch { enabled.disabled=choice.disabled=true;report('loadError'); }
    }
    enabled.onchange=choice.onchange=()=>{
        try {
            const profile=library.state.profiles.find(p=>p.id===choice.value);
            library.save(profile,{enabled:enabled.checked,makeDefault:true});
            window.dispatchEvent(new Event('gacompanionsaved'));
        } catch { render();report('conflict'); }
    };
    // Never let an unconfirmed browser overwrite the cloud selection via relay.
    window.gaCompanionCanRelay=(key,raw)=>!window.gaAutoSyncSetting?.() || localStorage.getItem('ga.companion-base.v1:'+key)===raw;
    async function sync(direction) {
        if (busy) { again=true;return; }
        busy=true;
        try {
            if (owner!==pilot()) render();
            if (!connected()) return report('local');
            if (window.gaCloudOpeningPending || window.gaCloudRestoreIncomplete) return report('pending');
            const id=pilot(), client=window._syncProfileClient();
            const current=()=>connected() && pilot()===id && window._syncProfileClient()===client;
            const result=await window.GACompanionSync.reconcile({storage:localStorage,pilot:id,client,current,
                readLegacy:async()=>{
                    const response=await fetch(SYNC_URL+encodeURIComponent(id),{
                        headers:{'X-Pilot-PIN':window.getSyncPin()},signal:AbortSignal.timeout(15000)});
                    if (!response.ok) throw Error('companion_legacy_read');
                    return response.json();
                },
                resolve:direction ? ()=>confirm(t(direction==='local'?'confirmPush':'confirmPull'))?direction:null : null});
            if (!current() || result==='retry') { again=true;return; }
            if (result==='loaded' || result==='synced') {
                report('synced');
                if (result==='loaded' || direction) render();
                window.dispatchEvent(new Event('gacompanionconfirmed'));
            } else report(result==='conflict'?'diverged':result);
        } catch { report('pending'); }
        finally {
            busy=false;
            if (again) { again=false;setTimeout(()=>sync(),300); }
        }
    }
    byId('companionPull').onclick=()=>sync('remote');
    byId('companionPush').onclick=()=>sync('local');
    window.addEventListener('ga:languagechange',render);
    window.addEventListener('gacompanionsaved',()=>{render();report('pending');sync();});
    window.addEventListener('storage',e=>{
        if (!e.key || e.key===store.storageKey(localStorage) || e.key==='ga_saved_id') {render();sync();}
    });
    window.addEventListener('gacompanionaccount',()=>{render();sync();});
    window.addEventListener('online',()=>sync());
    window.addEventListener('pageshow',()=>sync());
    document.addEventListener('visibilitychange',()=>{if(!document.hidden) sync();});

    setInterval(()=>{if(!document.hidden) sync();},60000);
    render();
})();
