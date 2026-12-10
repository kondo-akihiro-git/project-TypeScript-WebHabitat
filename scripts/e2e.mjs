// Real-Chromium end-to-end: loads the built extension (test manifest adds <all_urls> content script) and visits many sites.
import { createRequire } from 'node:module'; import { cpSync, rmSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const require = createRequire('/Users/aki/開発中/kanji-warikan/package.json'); // reuse an already-installed playwright-core (read-only)
const { chromium } = require('playwright-core');
const tmp = path.join(os.tmpdir(), 'wh-e2e'); rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
const ext = path.join(tmp, 'ext'); cpSync('extension', ext, { recursive: true });
const m = JSON.parse(readFileSync(ext + '/manifest.json', 'utf8')); m.host_permissions = ['<all_urls>']; m.content_scripts = [{ matches: ['<all_urls>'], js: ['dist/content.js'], run_at: 'document_idle' }];
writeFileSync(ext + '/manifest.json', JSON.stringify(m));
const sites = process.argv.slice(2).length ? process.argv.slice(2) : ['https://ja.wikipedia.org/wiki/%E3%82%A4%E3%83%A2%E3%83%A0%E3%82%B7', 'https://news.ycombinator.com/', 'https://github.com/', 'https://developer.mozilla.org/ja/docs/Web/CSS/position', 'https://example.com/'];
const ctx = await chromium.launchPersistentContext(path.join(tmp, 'profile'), { headless: false, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`], viewport: { width: 1100, height: 800 } });
let sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 15000 });
console.log('extension loaded:', sw.url());
await sw.evaluate(() => chrome.storage.local.set({ entitlement: { valid: true } }));
mkdirSync('tests/shots', { recursive: true });
for (const url of sites) {
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 }); await page.waitForTimeout(4000);
    const hostExists = await page.evaluate(() => !!document.getElementById('wh-host'));
    const name = new URL(url).hostname.replace(/\W/g, '_');
    await page.screenshot({ path: `tests/shots/${name}.png` });
    // heap/frame sanity: page still scrolls & responds
    const scrolled = await page.evaluate(async () => { scrollTo(0, 400); await new Promise(r => setTimeout(r, 300)); return scrollY; });
    console.log(url.slice(0, 60).padEnd(60), 'overlay:', hostExists, 'scrollY:', scrolled, 'errors:', errs.length ? errs : 0);
  } catch (e) { console.log(url.slice(0, 60).padEnd(60), 'FAIL', String(e).slice(0, 100)); }
  await page.close();
}
await ctx.close();
