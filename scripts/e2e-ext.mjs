// Store build, real user path: install -> welcome popup -> "this site" permission is simulated by granting via test manifest copy only for content script matching;
// checks popup controls (free locks, paid unlock), size/colour/text layer propagate live, feeding through the background (same path as context menu / shortcut).
import { createRequire } from 'node:module'; import { cpSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const require = createRequire('/Users/aki/開発中/kanji-warikan/package.json'); const { chromium } = require('playwright-core');
const tmp = mkdtempSync(path.join(os.tmpdir(), 'whx-')); const ext = path.join(tmp, 'ext'); cpSync('extension', ext, { recursive: true });
const m = JSON.parse(readFileSync(ext + '/manifest.json', 'utf8')); m.host_permissions = ['<all_urls>']; writeFileSync(ext + '/manifest.json', JSON.stringify(m)); // pre-grant so permissions.request needs no dialog
const ctx = await chromium.launchPersistentContext(path.join(tmp, 'p'), { channel: 'chromium', headless: true, viewport: { width: 1100, height: 800 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
const id = new URL(sw.url()).host; const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) process.exitCode = 1; };
await new Promise(r => setTimeout(r, 1500));
ok(ctx.pages().some(p => p.url().includes('popup.html?welcome=1')), 'welcome page opens on install');
// enable on all sites (what the "すべてのサイト" option does after the permission grant)
await sw.evaluate(async () => { const { settings } = await chrome.storage.local.get('settings'); await chrome.storage.local.set({ settings: { ...settings, all: true } }); });
await new Promise(r => setTimeout(r, 800));
const reg = await sw.evaluate(() => chrome.scripting.getRegisteredContentScripts());
ok(reg.length === 1 && reg[0].matches.includes('<all_urls>'), 'content script registered for all sites');
const page = await ctx.newPage(); await page.goto('https://en.wikipedia.org/wiki/Caterpillar', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(3000);
ok(await page.evaluate(() => document.querySelectorAll('wh-habitat').length === 2), 'creature layers present on a normal page');
// popup (free)
const pop = await ctx.newPage(); await pop.goto(`chrome-extension://${id}/dist/popup.html`); await pop.waitForTimeout(500);
ok(await pop.evaluate(() => ['size', 'palette', 'textLayer'].every(i => document.getElementById(i).disabled)), 'free: size/colour/text-layer locked');
ok(await pop.evaluate(() => document.getElementById('species').options.length >= 1 && document.getElementById('palette').options.length === 5), 'species from registry, 5 palettes');
// paid
await sw.evaluate(() => chrome.storage.local.set({ entitlement: { valid: true } })); await pop.reload(); await pop.waitForTimeout(300);
ok(await pop.evaluate(() => ['size', 'palette', 'textLayer'].every(i => !document.getElementById(i).disabled)), 'paid: size/colour/text-layer unlocked');
for (const [sel, v] of [['#size', 's'], ['#palette', 'sakura'], ['#textLayer', 'behind']]) await pop.selectOption(sel, v);
await pop.waitForTimeout(300);
const st = await sw.evaluate(() => chrome.storage.local.get('settings'));
ok(st.settings.size === 's' && st.settings.palette === 'sakura' && st.settings.textLayer === 'behind', 'popup saves size/colour/text layer');
await page.bringToFront();
// feeding through the background script (the context-menu and Alt+Shift+F handlers call the same function)
const tabId = await sw.evaluate(async () => (await chrome.tabs.query({ url: '*://en.wikipedia.org/*' }))[0].id);
const fed = await sw.evaluate(async t => { try { await chrome.tabs.sendMessage(t, { type: 'wh-feed', atCursor: false }); return true; } catch (e) { return String(e); } }, tabId);
ok(fed === true, 'background -> page feed message delivered');
const mf = JSON.parse(readFileSync('extension/manifest.json', 'utf8'));
ok(mf.permissions.includes('contextMenus') && mf.commands?.feed, 'context menu + shortcut declared');
const menus = await sw.evaluate(() => new Promise(r => chrome.contextMenus.update('wh-feed', {}, () => r(!chrome.runtime.lastError))));
ok(menus, 'context menu "ここにえさを置く" exists');
await ctx.close();
