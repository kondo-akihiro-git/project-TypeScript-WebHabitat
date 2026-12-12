// Real Chromium (headless), the real content script (test build) on a local page: a click only counts ON the body;
// clicking a creature on the window's top edge (ceiling) can make it let go, drop, struggle on its back and get up again;
// and a long fast-forwarded run on the real page falls now and then. Run after `node scripts/build.mjs`.
import { createRequire } from 'node:module'; import { cpSync, rmSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
const require = createRequire(import.meta.url); const { chromium } = require('playwright-core');
const tmp = path.join(os.tmpdir(), 'wh-e2e-fall'); rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
const ext = path.join(tmp, 'ext'); cpSync('build-test/ext', ext, { recursive: true });
const srv = http.createServer((q, r) => { try { r.writeHead(200, { 'content-type': 'text/html' }); r.end(readFileSync('tests/fixtures/article.html')); } catch { r.writeHead(404); r.end(); } }).listen(0);
const port = srv.address().port;
const ctx = await chromium.launchPersistentContext(path.join(tmp, 'p'), { channel: 'chromium', headless: true, viewport: { width: 1000, height: 700 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
let bad = 0; const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) { bad++; process.exitCode = 1; } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const stats = pg => pg.evaluate(() => { const h = document.querySelector('wh-habitat'); return h && h.dataset.whStats ? JSON.parse(h.dataset.whStats) : null; });
const body = async pg => { await pg.evaluate(() => postMessage({ whTest: 'body' }, '*')); await wait(80); return pg.evaluate(() => { const h = document.querySelector('wh-habitat'); return h.dataset.whBody ? JSON.parse(h.dataset.whBody) : null; }); };
for (const species of ['caterpillar', 'snail', 'ladybug']) {
  await sw.evaluate(async sp => { const { settings } = await chrome.storage.local.get('settings'); await chrome.storage.local.set({ entitlement: { valid: true }, settings: { ...settings, enabled: true, species: sp } }); }, species);
  const page = await ctx.newPage(); await page.goto(`http://localhost:${port}/`, { waitUntil: 'domcontentloaded' });
  let st = null; for (let i = 0; i < 40 && !(st && st.cs && st.cs[0] && st.cs[0].mode === 'surface'); i++) { await wait(250); st = await stats(page).catch(() => null); }
  ok(!!st && st.cs.length >= 1, `${species}: the creature is on the page`);
  // 1) a click far from the body does nothing; 2) a click on the body gets an answer
  await page.evaluate(() => postMessage({ whTest: 'ceiling' }, '*')); await wait(500);
  let b = await body(page);
  ok(!!b && b.ny > 0.9, `${species}: placed walking along the top edge (ny ${b && b.ny})`);
  const hitAt = async (x, y) => { await page.evaluate(([x, y]) => postMessage({ whTest: 'hit', x, y }, '*'), [x, y]); await wait(80); return page.evaluate(() => JSON.parse(document.querySelector('wh-habitat').dataset.whHit)[0]); };
  let nearHits = 0;
  for (const [dx, dy] of [[260, 160], [-200, 220], [0, 60], [150, 90], [90, 0], [-90, 0], [0, 40]]) if (await hitAt(Math.max(5, Math.min(990, b.mid[0] + dx)), Math.max(5, Math.min(690, b.mid[1] + dy)))) nearHits++;
  ok(await hitAt(b.mid[0], b.mid[1]) && nearHits === 0, `${species}: the body is a hit, the space around it and the rest of the page are not`);
  // click the body until it lets go (about half of the clicks do)
  let sawDrop = false, sawTumble = false, maxInv = 0, upright = false;
  for (let k = 0; k < 14 && !sawDrop; k++) {
    await page.evaluate(() => postMessage({ whTest: 'ceiling' }, '*')); await wait(400);
    b = await body(page); await page.mouse.click(b.mid[0], b.mid[1]);
    for (let t = 0; t < 12 && !sawDrop; t++) { await wait(60); const s = await stats(page); if (s.cs[0].act === 'drop') sawDrop = true; }
  }
  ok(sawDrop, `${species}: clicking the body on the ceiling makes it let go and drop`);
  const acts = [];
  for (let t = 0; t < 400; t++) { await wait(60); const s = await stats(page); const a = s.cs[0].act; if (acts[acts.length - 1] !== a) acts.push(a); if (a === 'tumble') { sawTumble = true; const bb = await body(page); maxInv = Math.max(maxInv, bb ? bb.inv : 0); } if (sawTumble && a !== 'tumble' && a !== 'drop') { const bb = await body(page); upright = !!bb && bb.inv === 0; break; } }
  ok(sawTumble && maxInv === 1 && upright, `${species}: lands on its back, struggles, then is upright again (${acts.join('>')})`);
  // 3) a long fast-forward on this real page: it does fall now and then and nothing throws
  await page.evaluate(() => { delete document.querySelector('wh-habitat').dataset.whSim; postMessage({ whTest: 'sim', seconds: 5000 }, '*'); });
  let sim = null; for (let t = 0; t < 400 && !sim; t++) { await wait(200); sim = await page.evaluate(() => { const h = document.querySelector('wh-habitat'); return h.dataset.whSim ? JSON.parse(h.dataset.whSim) : null; }); }   // wait for it to finish (slower on CI)
  ok(!!sim && sim.errors === 0 && (sim.acts.drop ?? 0) > 0 && (sim.acts.tumble ?? 0) > 0, `${species}: 83 simulated minutes on the real page fell and got up (drop ${sim && sim.acts.drop}, tumble ${sim && sim.acts.tumble}, errors ${sim && sim.errors})`);
  const fin = await stats(page); ok(fin.errors === 0 && fin.errs.length === 0, `${species}: no script errors (${fin.errs.slice(0, 1)})`);
  await page.close();
}
await ctx.close(); srv.close();
process.exit(bad ? 1 : 0);
