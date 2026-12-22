'use strict';
// Run the real settings entry, application styles and companion scripts in a fresh browser context.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium,webkit} = require(process.env.GA_PLAYWRIGHT_MODULE ||
    require('node:os').homedir()+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = path.resolve(__dirname,'..');
const html = fs.readFileSync(path.join(root,'index.html'),'utf8');
const start = html.indexOf('<div class="api-settings settings-section" id="companionSettingsEntry">');
assert.ok(start>0);
const section = html.slice(start,html.indexOf('<div class="api-settings settings-section"',start+1));
const styles = html.match(/<link rel="stylesheet" href="[^":]+">/g);
styles.unshift('<link rel="stylesheet" href="styles.css">');
const scripts = html.match(/<script defer src="pax-companion[^"]+"><\/script>/g);
const fixture = '<!doctype html><html><head><meta charset="UTF-8">'+
    html.match(/<meta name="viewport"[^>]+>/)[0]+styles.join('')+
    '<script src="i18n-core.js"></script><script src="i18n/de.js"></script><script src="i18n/en.js"></script>'+scripts.join('')+'</head><body class="theme-ops1940">'+
    '<div class="settings-shell settings-toolroll is-open">'+section+'</div></body></html>';

async function test(browser, mobile=false) {
    const context=await browser.newContext({viewport:{width:1024,height:900},serviceWorkers:'block',
        hasTouch:mobile,isMobile:mobile});
    await context.route('**/*',route=>{
        const url=new URL(route.request().url());
        if (url.origin!=='http://localhost:8662') return route.abort();
        const file=url.pathname.slice(1);
        if (!file) return route.fulfill({contentType:'text/html',body:fixture});
        if (!/^(?:i18n\/)?[a-z0-9.-]+\.(js|css)$/.test(file) || !fixture.includes('"'+file)) return route.abort();
        return route.fulfill({path:path.join(root,file)});
    });
    const page=await context.newPage();
    page.setDefaultTimeout(4000);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('dialog',dialog=>dialog.accept());
    const control=selector=>page.locator('#companionDialog '+selector);
    const field=name=>control('[name="'+name+'"]');
    const press=name=>page.getByRole('button',{name,exact:true}).click();
    const open=()=>page.click('#openCompanions');
    const status=()=>control('[role=status]').innerText();
    await page.goto('http://localhost:8662/');
    if (mobile) {
        await scrollChecks(page);
        await mobileChecks(page);
        assert.deepEqual(errors,[]);
        return;
    }
    await page.evaluate(()=>{
        localStorage.setItem('ga_saved_id','pilot');
        window.sentSelections=[];
        window.gaCompanionConnection=()=>({pilotId:'pilot',token:1,send:packet=>window.sentSelections.push(packet)});
    });
    await open();
    assert.equal(await field('name').inputValue(),'Maren');
    const pace=control('#fc-initiative-hint');
    assert.equal(await field('initiative').inputValue(),'9');
    assert.match(await pace.innerText(),/^Fragt zu Flugbeginn nach dem Ziel/);
    await field('initiative').press('Home');
    assert.match(await pace.innerText(),/^0: Meldet sich nur bei Erinnerungen/);
    await field('initiative').press('End');
    assert.match(await pace.innerText(),/^Fragt zu Flugbeginn/);
    // Ohne Wirkung im neuen Kern (Umbauplan §23.2): ausgeblendet, Werte bleiben im Profil.
    for (const key of ['placeMemory','contextualRecall','knowsMultitool']) assert.equal(await field(key).isVisible(),false,key);
    for (const key of ['flightPreferences','personalPreferences','sharedFlights','fileMemory']) assert.equal(await field(key).isVisible(),true,key);
    assert.equal(await field('talkativeness').inputValue(),'9');
    // „Empfindlicher Magen“ steht neben dem Profil (§23.13): Vorgabe 5, bleibt über das Neuladen erhalten.
    assert.equal(await field('stomach').isVisible(),true);
    assert.equal(await field('stomach').inputValue(),'5');
    // Flugangst (§23.13): sagt, was sie bewirkt, und verweist für Übelkeit auf den eigenen Regler.
    const fearHint=control('#fc-anxiety-hint');
    assert.match(await fearHint.innerText(),/Spaß.*mulmig.*Empfindlicher Magen/s);
    assert.equal(await field('anxiety').getAttribute('aria-describedby'),'fc-anxiety-hint');
    // Abenteuerlust: Zielvorschläge und, ohne Flugangst, der Spaß an einem wilden Flug.
    assert.match(await control('#fc-adventure-hint').innerText(),/Ziele.*Flugangst/s);
    assert.equal(await field('adventure').getAttribute('aria-describedby'),'fc-adventure-hint');
    await field('stomach').press('Home');
    await field('name').fill('Mari');
    await field('flightPreferences').check();
    await press('Speichern');
    assert.equal(await status(),'Lokal gespeichert');
    await press('Schließen');
    await page.reload();
    await page.evaluate(()=>{
        window.sentSelections=[];
        window.gaCompanionConnection=()=>({pilotId:'pilot',token:1,send:packet=>window.sentSelections.push(packet)});
    });
    await open();
    assert.equal(await field('name').inputValue(),'Mari');
    assert.equal(await field('stomach').inputValue(),'0');
    assert.equal(await field('initiative').inputValue(),'10');
    assert.equal(await field('knowsMultitool').isChecked(),true,'hidden value kept');
    assert.equal(await field('flightPreferences').isChecked(),true);
    await control('aside select').selectOption('thomas');
    await press('Anlegen');
    await field('preferred').check();
    await field('sharedFlights').check();
    assert.equal(await field('placeMemory').isChecked(),false);
    await field('fileMemory').check();
    await field('enabled').check();
    assert.equal(await field('stomach').inputValue(),'5');
    await field('stomach').press('End');
    await press('Speichern');
    const sent=await page.evaluate(()=>window.sentSelections);
    assert.equal(sent.length,1);
    assert.equal(sent[0].selection.profile.name,'Thomas');
    assert.equal(sent[0].selection.profile.sharedFlights,true);
    assert.equal(sent[0].selection.stomach,10);
    assert.equal(sent[0].selection.profile.traits.stomach,undefined);
    assert.equal(sent[0].selection.profile.placeMemory,false);
    assert.doesNotMatch(JSON.stringify(sent),/Mari/);
    const id=sent[0].selection.profile.id;
    assert.equal(sent[0].selection.profile.fileMemory,true);
    const owner=require('node:crypto').createHash('sha256').update(JSON.stringify(['ga.companion-longterm.v1','pilot',id])).digest('hex');
    await control('.fc-editor small').filter({hasText:id+'-'+owner.slice(0,32)+'.longterm.json'}).waitFor();
    await press('Duplizieren');
    assert.equal(await field('fileMemory').isChecked(),false);
    assert.equal(await field('sharedFlights').isChecked(),false);
    assert.match(await field('name').inputValue(),/Kopie/);
    assert.equal(await field('stomach').inputValue(),'10');
    await field('name').fill('Tom');
    await press('Speichern');
    assert.equal(await control('.fc-list button').count(),3);
    await press('Löschen');
    assert.equal(await field('name').inputValue(),'Thomas');
    const downloading=page.waitForEvent('download');
    await press('Exportieren');
    const file=await downloading;
    const profile=JSON.parse(fs.readFileSync(await file.path(),'utf8'));
    assert.equal(profile.name,'Thomas');
    assert.equal(profile.stomach,undefined,'older versions reject unknown fields on import');
    assert.equal(profile.knowsMultitool,false,'Thomas template value survives the hidden field');
    const upload=buffer=>control('input[type=file]').setInputFiles({name:'profile.json',mimeType:'application/json',buffer});
    await upload(Buffer.from('{}'));
    await control('.fc-error').waitFor();
    assert.equal(await control('.fc-list button').count(),2);
    profile.name='<i>Test</i>';
    await upload(Buffer.from(JSON.stringify(profile)));
    await control('.fc-error').waitFor({state:'detached'});
    assert.equal(await field('name').inputValue(),profile.name);
    assert.equal(await field('fileMemory').isChecked(),false);
    assert.equal(await field('sharedFlights').isChecked(),false);
    await press('Speichern');
    assert.equal(await control('.fc-list button').count(),3);
    assert.equal(await control('.fc-list i').count(),0);
    for (const width of [320,375,660,680,960]) {
        await page.setViewportSize({width,height:700});
        for (const selector of ['.fc-scroll','aside','.fc-editor']) {
            assert.ok(await control(selector).evaluate(e=>e.scrollWidth<=e.clientWidth),selector+' overflow at '+width);
        }
    }
    await page.evaluate(()=>document.body.className='theme-win95');
    await press('Schließen');
    await page.evaluate(()=>GAI18n.setLanguage('en'));
    await open();
    assert.equal(await control('h2').innerText(),'My flight companions');
    assert.match(await pace.innerText(),/^Asks where to go at the start of the flight/);
    assert.equal(await field('name').inputValue(),'Thomas');
    for (let i=0;i<3;i++) await press('Delete');
    assert.equal(await control('.fc-list button').count(),0);
    await press('Create');
    await field('name').fill('Mira');
    await field('humor').press('Home');
    await field('gemini').selectOption('Aoede');
    await press('Save');
    await press('Close');
    await open();
    assert.equal(await field('name').inputValue(),'Mira');
    assert.equal(await field('humor').inputValue(),'0');
    assert.equal(await field('gemini').inputValue(),'Aoede');
    assert.equal(await field('enabled').isChecked(),false);
    await press('Close');
    await page.evaluate(()=>{
        window.gaAutoSyncSetting=()=>true;
        window.getSyncId=()=>'pilot';
        window.getSyncPin=()=>'test';
        let remote={}, revision=1;
        const client={
            read:async()=>({migrated:true,profile:remote,revision}),
            knownRevision:()=>null,
            write:async(value,opt)=>{
                if (!opt.fieldPatch || opt.expectedRevision!==revision) throw Error('unexpected write');
                remote=window.remote=structuredClone(value);
                return {revision:++revision};
            }
        };
        window._syncProfileClient=()=>client;
    });
    await page.check('#companionEnabled');
    await page.waitForFunction(()=>window.remote?.companionSelection?.selection.enabled);
    assert.equal(await page.locator('#companionChoice option:checked').innerText(),'Mira');
    await page.uncheck('#companionEnabled');
    await page.waitForFunction(()=>window.remote?.companionSelection?.selection.enabled===false);
    assert.equal(await page.locator('#companionChoice option:checked').innerText(),'Mira');
    await open();
    assert.equal(await control('[name]').count(),31);
    await field('name').fill('Change');
    await page.evaluate(()=>localStorage.setItem('ga_saved_id','new'));
    await press('Save');
    assert.match(await status(),/changed/);
    assert.deepEqual(errors,[]);
    console.log('Companion settings browser checks passed');
}

async function scrollChecks(page) {
    const dialog=page.locator('#companionDialog');
    const scroll=dialog.locator('.fc-scroll');
    const chrome=page.context().browser().browserType().name()==='chromium';
    const cdp=chrome && await page.context().newCDPSession(page);
    async function swipe(y,dy) {
        if (cdp) {
            const touch=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,
                touchPoints:type==='touchEnd'?[]:[{x:170,y}]});
            await touch('touchStart',y);
            for(let i=1;i<=10;i++) {
                await touch('touchMove',y+dy*i/10);
                await page.waitForTimeout(20);
            }
            await touch('touchEnd',0);
        } else {
            // Playwright mobile WebKit has no swipe or wheel API. Verify hit
            // testing and scroll range here; Chromium exercises native panning.
            await page.evaluate(({y,dy})=>{
                const target=document.elementFromPoint(170,y);
                const dialog=document.querySelector('#companionDialog[open]');
                if (dialog && !dialog.contains(target)) throw Error('profile covered');
                const pane=dialog ? target.closest('.fc-scroll') : document.scrollingElement;
                if (pane && ['scroll','auto'].includes(getComputedStyle(pane).overflowY)) pane.scrollBy(0,-dy);
            },{y,dy});
        }
        await page.waitForTimeout(350);
    }
    await page.setViewportSize({width:375,height:720});
    await page.evaluate(()=>{
        document.body.insertAdjacentHTML('afterbegin','<div style="height:1450px;flex:none"></div>');
        document.body.insertAdjacentHTML('beforeend','<div style="height:1450px;flex:none"></div>');
        document.getElementById('openCompanions').scrollIntoView({block:'center'});
    });
    const top=()=>page.evaluate(()=>scrollY);
    const before=await top();
    assert.ok(before>500);
    await page.tap('#openCompanions');
    await swipe(515,-255);
    assert.ok(await scroll.evaluate(el=>el.scrollTop)>50,'profile must scroll');
    assert.equal(await top(),before,'page moved behind profile');
    await scroll.evaluate(el=>el.scrollTop=el.scrollHeight);
    await swipe(480,-210);
    assert.equal(await top(),before,'bottom edge');
    await swipe(45,-38);
    assert.equal(await top(),before,'header');
    assert.equal(await page.evaluate(()=>getComputedStyle(document.scrollingElement).overflowY),'hidden');
    await dialog.locator('header button').tap();
    assert.equal(await top(),before,'restore menu position');
    await swipe(510,-210);
    assert.ok(await top()>before,'menu unlock');
    await page.reload();
    await page.evaluate(()=>{
        document.documentElement.classList.add('theme-win95-root');
        document.body.className='theme-win95 win95-settings-window-open';
        const shell=document.querySelector('.settings-shell');
        shell.classList.remove('settings-toolroll');
        const panel=document.createElement('div');
        panel.className='settings-panel';
        panel.style.cssText='display:block;height:450px;width:340px';
        panel.innerHTML='<div style="height:940px"></div>';
        panel.append(document.querySelector('#companionSettingsEntry'));
        panel.insertAdjacentHTML('beforeend','<div style="height:940px"></div>');
        shell.append(panel);
        document.getElementById('openCompanions').scrollIntoView({block:'center'});
    });
    const panel=page.locator('.settings-panel');
    const panelTop=await panel.evaluate(el=>el.scrollTop);
    assert.ok(panelTop>100);
    await page.tap('#openCompanions');
    assert.equal(await panel.evaluate(el=>getComputedStyle(el).overflowY),'hidden');
    await swipe(515,-255);
    assert.ok(await scroll.evaluate(el=>el.scrollTop)>50,'Win95 profile must scroll');
    await swipe(45,-38);
    assert.equal(await panel.evaluate(el=>el.scrollTop),panelTop);
    await dialog.locator('header button').tap();
    assert.equal(await panel.evaluate(el=>getComputedStyle(el).overflowY),'auto');
    assert.equal(await panel.evaluate(el=>el.scrollTop),panelTop);
    await page.reload();
}

async function mobileChecks(page) {
    const dialog=page.locator('#companionDialog');
    const name=dialog.locator('[name=name]');
    const save=dialog.locator('.fc-primary');
    const close=dialog.locator('header button');
    await page.setViewportSize({width:375,height:720});
    await page.tap('#openCompanions');
    const sizes=[[320,568],[393,852],[412,720],[767,440],[768,1024],[844,390],[1024,768]];
    for (const [width,height] of sizes) {
        await page.setViewportSize({width,height});
        for (const scale of [0.3,1,1.5]) {
            await page.evaluate(scale=>{
                document.body.style.zoom=scale;
                document.documentElement.style.setProperty('--ga-ui-scale',scale);
                document.body.classList.toggle('app-ui-scaled',scale!==1);
            },scale);
            await page.waitForFunction(()=>Math.abs(document.querySelector('dialog').getBoundingClientRect().height-visualViewport.height)<2);
            const issues=await dialog.evaluate(d=>{
                const bad=[];
                for (const el of d.querySelectorAll('header,footer,.fc-scroll,.fc-editor,aside,.fc-list')) {
                    if (el.scrollWidth>el.clientWidth+1) bad.push(el.className+' overflow');
                }
                for (const el of d.querySelectorAll('button,select,input:not([hidden],[type=checkbox]),textarea,.fc-check:not([hidden])')) {
                    if (el.getBoundingClientRect().height<43) bad.push(el.name+' touch size');
                    if (el.matches('input,textarea,select') && parseFloat(getComputedStyle(el).fontSize)<16) bad.push(el.name+' font');
                }
                for (const el of d.querySelectorAll('header button,footer button')) {
                    const r=el.getBoundingClientRect();
                    if (r.x< -1 || r.right>innerWidth+1 || r.top< -1 || r.bottom>innerHeight+1) bad.push('clipped '+el.textContent);
                }
                return bad;
            });
            assert.deepEqual(issues,[],width+'x'+height+' @ '+scale+' '+issues.join(','));
        }
    }
    await page.setViewportSize({width:375,height:720});
    await name.tap();
    await name.fill('Maren mobil');
    await page.setViewportSize({width:375,height:290});
    await page.waitForFunction(()=>document.querySelector('dialog').classList.contains('fc-short'));
    await save.tap();
    assert.equal(await dialog.locator('[role=status]').innerText(),'Lokal gespeichert');
    await page.setViewportSize({width:844,height:390});
    await close.tap();
    await page.tap('#openCompanions');
    assert.equal(await name.inputValue(),'Maren mobil');
    await close.tap();
    console.log(page.context().browser().browserType().name()+' mobile checks passed');
}

(async()=>{
    const browser=await chromium.launch({channel:'chrome',headless:true});
    try { await test(browser); await test(browser,true); } finally { await browser.close(); }
    const safari=await webkit.launch({headless:true});
    try { await test(safari,true); } finally { await safari.close(); }
})().catch(err=>{console.error(err);process.exitCode=1});
