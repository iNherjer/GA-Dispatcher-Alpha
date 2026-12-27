const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.GA_PLAYWRIGHT_MODULE || require('node:os').homedir()+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = path.resolve(__dirname, '..');

test('missing-key dialog: cancel, session, persistent provider key and local dispatch', async () => {
    const browser = await chromium.launch({ headless: true, ...(process.env.GA_BROWSER_CHANNEL ? { channel: process.env.GA_BROWSER_CHANNEL } : {}) });
    try {
        const page = await browser.newPage({ viewport: { width: 440, height: 894 } });
        const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
        const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
        const notice = html.match(/<div id="aiRetiredNotice"[\s\S]*?\n        <\/div>/)[0];
        const dialog = html.match(/<dialog id="dispatchApiKeyDialog"[\s\S]*?<\/dialog>/)[0];
        const part = (from, to) => app.slice(app.indexOf(from), app.indexOf(to, app.indexOf(from)));
        const helper = part('function isRetiredOpenAiSelected()', '\nfunction getSelectedAiModelProfile') + part('function _storedGeminiApiKey()', '\nfunction getAiCostEstimateText')
            + part('function updateRetiredAiNotice()', '\nfunction saveAiModelProfile');
        await page.setContent(`<style>${fs.readFileSync(path.join(root, 'styles.css'), 'utf8')}</style><button id="before">Dispatch</button><input id="apiKeyInput">${notice}${dialog}`);
        await page.evaluate(() => {
            window.testStorage = {};
            Object.defineProperty(window, 'localStorage', { value: { getItem: k => window.testStorage[k] || null, setItem: (k,v) => { window.testStorage[k] = v; }, removeItem: k => { delete window.testStorage[k]; } } });
            window.AI_PROVIDER_STORAGE_KEY = 'ga_ai_provider';
            window.GEMINI_API_KEY_STORAGE_KEY = 'ga_gemini_key';
            window._clearApiKeyValidationCache = () => {};
            window.updateAiCostEstimate = () => {};
            window._appUiPhrase = text => text;
        });
        await page.addScriptTag({ content: helper });
        const open = () => page.evaluate(() => { window.testResult = null; requestDispatchApiKey().then(r => { window.testResult = r; }); });
        await open();
        assert.equal(await page.locator('#dispatchApiKeyPassword').getAttribute('type'), 'password');
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(() => window.testResult), 'cancel');
        assert.deepEqual(await page.evaluate(() => window.testStorage), {});
        await open();
        await page.locator('#dispatchApiKeyPassword').fill('fixture-session');
        await page.locator('#dispatchApiKeyRemember').uncheck();
        await page.locator('#dispatchApiKeyShow').check();
        assert.equal(await page.locator('#dispatchApiKeyPassword').getAttribute('type'), 'text');
        await page.getByRole('button', { name: 'Mit KI fortfahren', exact: true }).click();
        assert.equal(await page.evaluate(() => window.testResult), 'ai');
        assert.deepEqual(await page.evaluate(() => window.testStorage), { ga_ai_provider: 'gemini' });
        assert.equal(await page.locator('#apiKeyInput').inputValue(), 'fixture-session');
        assert.equal(await page.locator('#dispatchApiKeyPassword').inputValue(), '');
        // Delete button: only shown while an old key exists; removes that key and its check status, nothing else.
        const setStorage = data => page.evaluate(value => { window.testStorage = value; document.getElementById('apiKeyInput').value = ''; updateRetiredAiNotice(); }, data);
        const deleteIn = id => page.locator(`#${id}`).getByRole('button', { name: 'OpenAI-Schlüssel löschen', exact: true });
        const doneIn = id => page.locator(`#${id} [data-retired-openai-deleted]`);
        await setStorage({ ga_ai_provider: 'openai', ga_gemini_key: 'fixture-gemini' });
        assert.equal(await page.locator('#aiRetiredNotice').isVisible(), true);
        assert.equal(await deleteIn('aiRetiredNotice').isVisible(), false);
        await setStorage({ ga_gemini_key: 'fixture-gemini' });
        assert.equal(await page.locator('#aiRetiredNotice').isVisible(), false);
        const old = { ga_ai_provider: 'openai', ga_openai_key: 'fixture-openai', ga_openai_key_validation: '{}', ga_gemini_key: 'fixture-gemini', ga_gemini_key_validation: '{}' };
        const kept = { ga_ai_provider: 'openai', ga_gemini_key: 'fixture-gemini', ga_gemini_key_validation: '{}' };
        await setStorage(old);
        // Storage refuses: no false confirmation.
        await page.evaluate(() => { window.realRemove = localStorage.removeItem; localStorage.removeItem = () => { throw new Error('blocked'); }; });
        await deleteIn('aiRetiredNotice').click();
        assert.equal(await deleteIn('aiRetiredNotice').isVisible(), true);
        assert.equal(await doneIn('aiRetiredNotice').isVisible(), false);
        await page.evaluate(() => { localStorage.removeItem = window.realRemove; });
        await deleteIn('aiRetiredNotice').click();
        assert.deepEqual(await page.evaluate(() => window.testStorage), kept);
        assert.equal(await deleteIn('aiRetiredNotice').isVisible(), false);
        assert.equal(await doneIn('aiRetiredNotice').isVisible(), true);
        assert.doesNotMatch(await page.locator('#aiRetiredNotice').innerText(), /noch in diesem Browser gespeichert/);
        assert.equal(await page.evaluate(() => getSelectedAiApiKey()), '');
        await setStorage({ ...old });
        await open();
        await deleteIn('dispatchApiKeyRetired').click();
        assert.deepEqual(await page.evaluate(() => window.testStorage), kept);
        assert.equal(await page.evaluate(() => window.testResult), null);
        assert.equal(await page.locator('#dispatchApiKeyPassword').inputValue(), 'fixture-gemini');
        assert.equal(await deleteIn('dispatchApiKeyRetired').isVisible(), false);
        assert.equal(await doneIn('dispatchApiKeyRetired').isVisible(), true);
        assert.doesNotMatch(await page.locator('#dispatchApiKeyRetired').innerText(), /noch in diesem Browser gespeichert/);
        await page.getByRole('button', { name: 'Abbrechen', exact: true }).click();
        // After the switch to Gemini the old key can still be deleted in the settings.
        await setStorage({ ...old, ga_ai_provider: 'gemini' });
        assert.equal(await page.locator('#aiRetiredText').isVisible(), false);
        await deleteIn('aiRetiredNotice').click();
        assert.deepEqual(await page.evaluate(() => window.testStorage), { ...kept, ga_ai_provider: 'gemini' });
        // Earlier OpenAI setting: no key is used until the pilot enters or confirms a Gemini key; the OpenAI key stays untouched.
        await page.evaluate(() => { window.testStorage = { ga_ai_provider: 'openai', ga_openai_key: 'fixture-openai', ga_gemini_key: 'fixture-gemini' }; document.getElementById('apiKeyInput').value = ''; });
        assert.equal(await page.evaluate(() => getSelectedAiApiKey()), '');
        await open();
        assert.equal(await page.locator('#dispatchApiKeyRetired').isVisible(), true);
        assert.equal(await page.locator('#dispatchApiKeyPassword').inputValue(), 'fixture-gemini');
        await page.getByRole('button', { name: 'Abbrechen', exact: true }).click();
        assert.equal(await page.evaluate(() => getSelectedAiApiKey()), '');
        await open();
        await page.getByRole('button', { name: 'Mit KI fortfahren', exact: true }).click();
        assert.deepEqual(await page.evaluate(() => window.testStorage), { ga_ai_provider: 'gemini', ga_openai_key: 'fixture-openai', ga_gemini_key: 'fixture-gemini' });
        assert.equal(await page.evaluate(() => getSelectedAiApiKey()), 'fixture-gemini');
        await open();
        assert.equal(await page.locator('#dispatchApiKeyRetired').isVisible(), false);
        await page.getByRole('button', { name: 'Abbrechen', exact: true }).click();
        await open();
        await page.getByRole('button', { name: 'Ohne KI fortfahren', exact: true }).click();
        assert.equal(await page.evaluate(() => window.testResult), 'local');
        await open();
        await page.waitForTimeout(350);
        assert.equal(await page.locator('.dispatch-api-key-option').first().evaluate(el => getComputedStyle(el).display), 'flex');
        await page.screenshot({ path: '/tmp/dispatch-api-key-dialog-mobile.png' });
        assert.equal(await page.locator('#dispatchApiKeyDialog').evaluate(el => el.scrollWidth <= el.clientWidth), true);
        await page.getByRole('button', { name: 'Abbrechen', exact: true }).click();
        await page.setViewportSize({ width: 838, height: 890 });
        await page.evaluate(() => {
            window.PasswordCredential = class { constructor(data) { this.id = data.id; this.password = data.password; } };
            Object.defineProperty(navigator, 'credentials', { configurable: true, value: {
                store: credential => { window.managerProvider = credential.id; return Promise.reject(new Error('dismissed')); }
            } });
        });
        await open();
        await page.locator('#dispatchApiKeyPassword').fill('fixture-manager');
        await page.locator('#dispatchApiKeyManager').check();
        await page.getByRole('button', { name: 'Mit KI fortfahren', exact: true }).click();
        assert.equal(await page.evaluate(() => window.testResult), 'ai');
        assert.equal(await page.evaluate(() => window.managerProvider), 'GA Dispatcher Gemini API-Key');
        await page.evaluate(() => { localStorage.setItem = () => { throw new Error('quota'); }; });
        await open();
        await page.locator('#dispatchApiKeyPassword').fill('fixture-no-storage');
        await page.getByRole('button', { name: 'Mit KI fortfahren', exact: true }).click();
        assert.equal(await page.evaluate(() => window.testResult), null);
        assert.match(await page.locator('#dispatchApiKeyError').textContent(), /Lokales Speichern/);
        await page.locator('#dispatchApiKeyRemember').uncheck();
        await page.getByRole('button', { name: 'Mit KI fortfahren', exact: true }).click();
        assert.equal(await page.evaluate(() => window.testResult), 'ai');

    } finally { await browser.close(); }
});
