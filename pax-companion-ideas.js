(function () {
    'use strict';
    const panel=document.getElementById('companionIdeas');
    if (!panel) return;
    const t=(key,vars)=>window.GAI18n.t('ideas.'+key,vars);
    let active, nextPoll=0, busy=false, generation=0, stamp='', planning=false;
    function context() {
        try {
            const link=window.gaCompanionConnection?.();
            if (!link || !window.liveTrackerCapabilities.includes('companion.ideas.v1') ||
                window.gaActiveMissionId?.() || window.lastTrackerMissionAuthority?.activeRun || window.simModeActive) return;
            const state=window.GAPaxCompanionStore.open(localStorage,link.pilotId).state;
            if (!state.enabled || !state.revision) return;
            const profile=state.profiles.find(p=>p.id===state.defaultId);
            const key=JSON.stringify([link.pilotId,link.token,state.revision,profile.id]);
            return {key,pilotId:link.pilotId,profileId:profile.id,name:profile.name,revision:state.revision};
        } catch { return; }
    }
    function clear(retryOwner) {
        generation++;
        busy=false;
        stamp='';
        planning=false;
        active=retryOwner?.key;
        nextPoll=0;
        panel.hidden=true;
        panel.replaceChildren();
    }
    let journey;
    function routeMatches(value) {
        return typeof currentMissionData!=='undefined' && currentMissionData===value.route &&
            currentMissionData?.freeflightOnly && currentMissionData.start===value.from &&
            currentMissionData.dest===value.to && typeof routeWaypoints!=='undefined' &&
            routeWaypoints[0]?.icao===value.from && routeWaypoints.at(-1)?.icao===value.to;
    }
    function checkJourney() {
        const value=journey;
        if (!value) return;
        const owner=context();
        // A socket reconnect changes the link token, not the owner of the route.
        if (!owner) return;
        const same=owner.pilotId===value.owner.pilotId && owner.profileId===value.owner.profileId &&
            owner.revision===value.owner.revision;
        if (!same) { journey=undefined; return; }
        if (value.stopping || !routeMatches(value)) {
            if (value.stopping && Date.now()<value.retry) return;
            value.stopping=true;
            value.retry=Date.now()+15000;
            // Keep the token across transport failures. The tracker rejects
            // delayed stops against a newer outing, even on the same route.
            request(owner,'stop',undefined,{token:value.token}).then(()=>{
                if (journey===value) journey=undefined;
            }).catch(()=>{});
        } else if (Date.now()>=value.renew) {
            value.renew=Date.now()+30000;
            request(owner,'renew',undefined,{token:value.token}).then(result=>{
                if (result.bound) value.renew=Infinity;
                value.until=Date.now()+120000;
            }).catch(()=>{
                if (journey===value && Date.now()>=value.until) journey=undefined;
            });
        }
    }
    async function request(owner,operation='list',ideaId,extra={}) {
        const response=await window.gaTrackerAudioRelayRequest({
            action:'companion_ideas',clientId:window.gaTrackerAudioRelayClientId(),operation,ideaId,...extra,
            profileId:owner.profileId,revision:owner.revision,stamp:operation==='list'?stamp:''
        });
        if (operation==='stop' && response?.ok===false) return response;
        if (!response?.ok || response.profileId!==owner.profileId || response.revision!==owner.revision ||
            context()?.key!==owner.key) throw Error('changed');
        return response;
    }
    async function refresh() {
        const owner=context();
        checkJourney();
        if (owner?.key!==active) clear();
        if (!owner || busy || Date.now()<nextPoll || document.hidden) return;
        active=owner.key;
        const id=generation;
        busy=true;
        nextPoll=Date.now()+(planning?4000:30000);
        try {
            const response=await request(owner);
            if (id!==generation) return;
            if (response.items) render(owner,response);
        } catch {
            if (id===generation) { clear(owner); nextPoll=Date.now()+15000; }
        } finally { if (id===generation) busy=false; }
    }
    function element(parent,tag,text) {
        const el=document.createElement(tag);
        if (text!==undefined) el.textContent=text;
        parent.append(el);
        return el;
    }
    function button(parent,key,action) {
        const btn=element(parent,'button',t(key));
        btn.type='button';
        btn.onclick=action;
        return btn;
    }
    // Never use the general geocoder fallback to turn an unknown code into a runway.
    function criteria() {
        return window.GACompanionOuting(window.gaAirportTypes.getSelected());
    }
    async function resolve(query,filter) {
        const all=await searchAirportCatalogCandidates(query,'',16,{allTypes:true,exact:true});
        const rows=all.filter(r=>filter.categories.includes(window.gaAirportTypes.classify(r.apt)));
        const normalized=normalizeAirportSearchText(query);
        const exact=rows.filter(r=>!r.fuzzy && r.code===query.toUpperCase());
        const options=exact.length ? exact : rows.filter(r=>!r.fuzzy && normalized &&
            [r.name,r.city].some(v=>normalizeAirportSearchText(v)===normalized));
        if (options.length!==1) return null;
        const {code,apt,name}=options[0];
        const lat=apt?.lat, lon=apt?.lon??apt?.lng;
        if (!/^[A-Z0-9-]{2,12}$/.test(code) || !Number.isFinite(lat) || Math.abs(lat)>90 ||
            !Number.isFinite(lon) || Math.abs(lon)>180 || !(lat || lon)) return null;
        return {icao:code,lat,lon,name:String(name || code)};
    }
    function render(owner,response) {
        const id=++generation;
        busy=false;
        stamp=response.stamp;
        const editing=new Map([...panel.querySelectorAll('details[open]')].map(card=>[
            card.dataset.idea,[...card.querySelectorAll('input')].map(field=>field.value)
        ]));
        panel.replaceChildren();
        const items=response.items.slice(0,12);
        planning=items.some(row=>['queued','planning'].includes(row.plan?.status));
        if (planning) nextPoll=Math.min(nextPoll,Date.now()+4000);
        panel.hidden=!items.length;
        if (!items.length) return;
        element(panel,'h3',t('title',{name:owner.name}));
        for (const item of items) {
            const card=element(panel,'details');
            card.dataset.idea=item.id;
            const saved=editing.get(item.id);
            card.open=!!saved;
            const plan=item.plan;
            const estimate=['ready','partial'].includes(plan?.status);
            const pending=['queued','planning'].includes(plan?.status);
            const summary=element(card,'summary',item.from+' → '+item.to);
            if (estimate) summary.textContent+=' · '+t('estimate',{nm:plan.dist,minutes:plan.minutes});
            else if (pending) summary.textContent+=' · '+t('planning');
            else if (plan?.status==='failed') element(card,'p',t('unplanned'));
            const story=typeof item.story==='string' && item.story.length<=300 ? item.story.trim() : '';
            const personal=story ? element(card,'blockquote') : null;
            if (personal) {
                element(personal,'p',story);
                element(personal,'footer',owner.name);
            }
            const extra=item.extra && t('extra',{place:item.extra});
            const visit=extra && element(card,'p',extra);
            const reason=item.reason && element(card,'p',item.reason);
            function showPlan(matches) {
                if (personal) personal.hidden=!matches;
                if (reason) reason.hidden=!matches;
                if (visit) visit.hidden=!matches;
            }
            const fields=element(card,'div');
            let route,turn=0;
            function field(label,value) {
                const input=element(element(fields,'label',t(label)),'input');
                input.value=value;
                input.maxLength=60;
                input.oninput=()=>{
                    turn++; route=null; adopt.disabled=true; status.textContent='';
                    if (input===to) showPlan(to.value.trim().toUpperCase()===item.to);
                };
                return input;
            }
            const from=field('from',saved?.[0] ?? item.from),to=field('to',saved?.[1] ?? item.to),
                speed=field('speed',saved?.[2] ?? String(plan?.gs || 100));
            showPlan(to.value.trim().toUpperCase()===item.to);
            speed.type='number'; speed.min=1; speed.max=999;
            const status=element(card,'p');
            status.setAttribute('role','status');
            const actions=element(card,'div');
            const current=()=>id===generation && context()?.key===owner.key;
            button(actions,'preview',async()=>{
                if (!current()) return;
                const ticket=++turn;
                route=null;
                adopt.disabled=true;
                const gs=Number(speed.value);
                if (!from.value.trim() || !to.value.trim() || !Number.isFinite(gs) || gs<1 || gs>999) {
                    status.textContent=t('invalid'); return;
                }
                status.textContent=t('loading');
                try {
                    const filter=criteria();
                    const [a,b]=await Promise.all([resolve(from.value.trim(),filter),resolve(to.value.trim(),filter)]);
                    if (!current() || ticket!==turn) return;
                    if (!a || !b || a.icao===b.icao) throw Error();
                    // The tracker already calculated the saved itinerary while the app was closed.
                    // An edited route or a legacy entry still gets a local preview.
                    const original=estimate && item.from===a.icao && item.to===b.icao;
                    const {dist}=original ? plan : calcNav(a.lat,a.lon,b.lat,b.lon);
                    if (!(dist>0 && Number.isFinite(dist))) throw Error();
                    const sameTarget=item.to===b.icao;
                    showPlan(sameTarget);
                    const facts=t('brief',{name:owner.name,from:a.name+' ('+a.icao+')',to:b.name+' ('+b.icao+')',
                        nm:dist,minutes:original && gs===plan.gs ? plan.minutes : Math.max(1,Math.round(dist*60/gs)),gs});
                    const briefing=[facts,sameTarget && item.reason && t('reason',{reason:item.reason}),
                        sameTarget && story && owner.name+'\n'+story,sameTarget && extra].filter(Boolean).join('\n\n');
                    status.textContent=facts;
                    route={from:a,to:b,briefing,filter};
                    adopt.disabled=false;
                } catch { if (current() && ticket===turn) status.textContent=t('unknown'); }
            });
            const adopt=button(actions,'adopt',async()=>{
                if (!current() || !route || !window.confirm(t('confirm'))) return;
                const draft=route;
                adopt.disabled=true;
                try {
                    const check=await request(owner);
                    if (!current() || draft!==route || check.stamp!==response.stamp) throw Error();
                    if (JSON.stringify(criteria())!==JSON.stringify(draft.filter)) {
                        route=null;
                        status.textContent=t('changed');
                        return;
                    }
                    const ok=await window.gaAdoptCompanionIdea(draft);
                    if (!ok || !current()) {
                        if (current()) status.textContent=t('blocked');
                        return;
                    }
                    const value={owner,route:currentMissionData,from:draft.from.icao,to:draft.to.icao};
                    checkJourney();
                    status.textContent=t('partial');
                    if (!routeMatches(value)) return;
                    try {
                        const result=await request(owner,'start',item.id,{from:value.from,to:value.to});
                        if (!result.token) return;
                        journey={...value,ideaId:item.id,token:result.token,renew:result.bound?Infinity:Date.now()+30000,until:Date.now()+120000};
                        checkJourney();
                        if (journey && !journey.stopping && current()) status.textContent=t('adopted');
                    } catch { /* The route is already open even if the tracker missed the context. */ }
                } catch { if (current()) status.textContent=t('blocked'); }
                finally { if (current() && route===draft) adopt.disabled=false; }
            });
            adopt.disabled=true;
            button(actions,'later',()=>{card.open=false;});
            button(actions,'remove',async()=>{
                if (!current() || !window.confirm(t('delete'))) return;
                try {
                    const updated=await request(owner,'remove',item.id);
                    if (current()) {
                        if (journey?.ideaId===item.id) journey=undefined;
                        render(owner,updated);
                    }
                } catch { if (current()) status.textContent=t('blocked'); }
            });
        }
    }
    for (const event of ['gatrackercapabilitieschange','gacompanionsaved','storage','pageshow'])
        window.addEventListener(event,refresh);
    window.addEventListener('pagehide',()=>clear());
    document.addEventListener('visibilitychange',refresh);
    setInterval(refresh,5000);
})();
