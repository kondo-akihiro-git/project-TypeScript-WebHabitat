// Large-scale real-browser check. Usage: node scripts/e2e500.mjs <chromium|chrome|brave> [concurrency] [limit] [offset]
// Loads the TEST build (same code + stats hooks) and checks, on every site:
//  - the overlay exists, is fixed, never intercepts the pointer; page still scrolls
//  - the creature appears and sits on a real element (elementsFromPoint), never NaN, never in input zones
//  - 120 s fast-forward against the real terrain: no NaN / escapes / teleports / input-zone crawling / exceptions
//  - scroll away -> it comes back into view; resize and 150% zoom -> no teleport, still on a real element
//  - text layer front/behind and feeding run without errors; frame time
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium, webkit } = require('playwright-core');

const [, , which = 'chromium', concA = '6', limA = '9999', offA = '0'] = process.argv;
const EXT = path.resolve(process.env.EXT || 'build-test/ext');
const sites = readFileSync(process.env.SITES || 'tests/sites.txt', 'utf8').split(/\s+/).filter(Boolean).slice(+offA, +offA + +limA);
mkdirSync('tests/results', { recursive: true }); mkdirSync(`tests/shots/${which}`, { recursive: true });
const out = process.env.OUT || `tests/results/${which}.jsonl`; if (+offA === 0) writeFileSync(out, '');
const tmp = mkdtempSync(path.join(os.tmpdir(), 'wh500-'));
const IOS = which === 'webkit-iphone';
const MOBILE = which === 'mobile' || IOS;
const VIEW = MOBILE ? { width: 390, height: 844 } : { width: 1280, height: 800 };

let browser, ctx, proc;
if (IOS) {
  // Safari's engine with iPhone metrics; Safari Web Extensions cannot be side-loaded here, so the same content script is injected directly
  browser = await webkit.launch({ headless: true });
  ctx = await browser.newContext({ viewport: VIEW, isMobile: true, hasTouch: true, deviceScaleFactor: 3, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  const cs = readFileSync(path.join(EXT, 'dist/content.js'), 'utf8');
  await ctx.addInitScript(`if (window === top) { const run = () => { ${cs}\n }; document.readyState === 'loading' ? addEventListener('DOMContentLoaded', run, { once: true }) : run(); }`);
} else if (which === 'chromium' || MOBILE) {
  ctx = await chromium.launchPersistentContext(path.join(tmp, 'prof'), { channel: 'chromium', headless: true, viewport: VIEW, ...(MOBILE ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36' } : {}), args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
} else {
  const APPS = {
    chrome: 'Google Chrome.app/Contents/MacOS/Google Chrome', brave: 'Brave Browser.app/Contents/MacOS/Brave Browser', edge: 'Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    opera: 'Opera.app/Contents/MacOS/Opera', operagx: 'Opera GX.app/Contents/MacOS/Opera', vivaldi: 'Vivaldi.app/Contents/MacOS/Vivaldi', arc: 'Arc.app/Contents/MacOS/Arc',
    yandex: 'Yandex.app/Contents/MacOS/Yandex', whale: 'Whale.app/Contents/MacOS/Whale', comet: 'Comet.app/Contents/MacOS/Comet', ungoogled: 'Chromium.app/Contents/MacOS/Chromium',
    helium: 'Helium.app/Contents/MacOS/Helium', dia: 'Dia.app/Contents/MacOS/Dia', ecosia: 'Ecosia.app/Contents/MacOS/Ecosia',
  };
  const exe = '/Applications/' + APPS[which];
  const port = 9300 + Object.keys(APPS).indexOf(which);
  const headless = process.env.HEADFUL ? [] : ['--headless=new'];
  const launch = async (extra) => {
    proc = spawn(exe, [`--user-data-dir=${tmp}/prof`, `--remote-debugging-port=${port}`, '--enable-unsafe-extension-debugging', ...headless, '--no-first-run', '--no-default-browser-check', `--window-size=${VIEW.width},${VIEW.height}`, '--window-position=40,40', ...extra, 'about:blank'], { stdio: 'ignore' });
    for (let i = 0; i < 40 && !browser; i++) { await new Promise(r => setTimeout(r, 500)); browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => null); }
  };
  await launch([]);
  if (!browser) { console.log('NO-CDP: browser did not open a debugging port'); process.exit(3); }
  const s = await browser.newBrowserCDPSession();
  const lu = await s.send('Extensions.loadUnpacked', { path: EXT }).catch(e => ({ error: String(e).split('\n')[0] }));
  console.log('loadUnpacked', JSON.stringify(lu));
  if (lu.error) {
    // older engines: the command-line switch still works there
    await browser.close().catch(() => {}); proc.kill(); browser = null; await new Promise(r => setTimeout(r, 1500));
    await launch([`--load-extension=${EXT}`, `--disable-extensions-except=${EXT}`]);
    console.log('fallback --load-extension', !!browser);
  }
  ctx = browser.contexts()[0];
}
const ver = browser ? browser.version() : ctx.browser()?.version?.() ?? 'chromium';
console.log(which, ver, sites.length, 'sites');

const sleep = ms => new Promise(r => setTimeout(r, ms));
const stats = pg => pg.evaluate(() => { const h = document.querySelector('wh-habitat'); return h && h.dataset.whStats ? JSON.parse(h.dataset.whStats) : null; }).catch(() => null);
const post = (pg, m) => pg.evaluate(m => postMessage(m, '*'), m).catch(() => {});

async function check(url) {
  const r = { url, ok: false, problems: [], notes: [] };
  const pg = await ctx.newPage(); await pg.setViewportSize(VIEW).catch(() => {}); if (process.env.HEADFUL) await pg.bringToFront().catch(() => {});
  const extErrs = [];
  pg.on('console', m => { if (m.type() === 'error' && /^chrome-extension:/.test(m.location()?.url || '') ) extErrs.push(m.text().slice(0, 200)); });
  pg.on('pageerror', e => { if (/chrome-extension:/.test(e.stack || '')) extErrs.push(String(e).slice(0, 200)); });
  const P = (cond, msg) => { if (!cond) r.problems.push(msg); };
  try {
    try { await pg.goto(/^https?:/.test(url) ? url : 'https://' + url, { waitUntil: 'domcontentloaded', timeout: 30000 }); }
    catch (e) { r.unreachable = String(e).split('\n')[0].slice(0, 120); return r; }
    await sleep(2500);
    let st = null;
    for (let i = 0; i < 16; i++) { st = await stats(pg); if (st && st.cs[0] && st.cs[0].alpha > 0.5 && st.cs[0].mode === 'surface') break; await sleep(500); }
    const info = await pg.evaluate(() => ({ ct: document.contentType, vis: document.visibilityState, title: document.title.slice(0, 60), final: location.href.slice(0, 100), h: document.documentElement.scrollHeight })).catch(() => null);
    r.final = info?.final; r.title = info?.title;
    if (process.env.CPU_SLOW && !IOS) { const cd = await ctx.newCDPSession(pg); await cd.send('Emulation.setCPUThrottlingRate', { rate: +process.env.CPU_SLOW }); }
    if (!info || info.ct !== 'text/html') { r.unreachable = 'not html: ' + info?.ct; return r; }
    if (!st) {
      // top-level navigated during load (redirect/challenge page) – give it one more chance
      await sleep(4000); st = await stats(pg);
    }
    P(st, 'no overlay');
    if (!st) return r;
    r.plats = st.plats; r.edges = st.edges; r.profile = st.profile; r.scanMs = st.scanMs;
    const c = st.cs[0];
    const blank = st.plats === 0;
    if (blank) r.notes.push('no surfaces on screen (creature waits)');
    else {
      if (!(c && c.alpha > 0.5)) {
        // is there anything on screen it could stand on at all? (bot walls / splash screens have nothing)
        await post(pg, { whTest: 'dump' }); await sleep(300);
        const cand = await pg.evaluate(() => { const d = JSON.parse(document.querySelector('wh-habitat').dataset.whDump); const v = d.view; return d.plats.filter(p => p.y > v.y + 30 && p.y < v.y + v.h - 20 && p.w >= 45 && p.x < v.x + v.w && p.x + p.w > v.x && !d.avoid.some(a => p.x + p.w / 2 > a.x && p.x + p.w / 2 < a.x + a.w && p.y - 6 > a.y && p.y - 6 < a.y + a.h)).length; }).catch(() => -1);
        if (cand === 0) r.notes.push('nothing to stand on in view (creature waits)'); else P(false, `creature not visible (act=${c?.act} mode=${c?.mode} cand=${cand})`);
      }
      P(c && (c.mode !== 'surface' || c.onReal !== false), 'surface point is not on its element');
    }
    // overlay must never take pointer/scroll
    const ov = await pg.evaluate(() => {
      const hs = [...document.querySelectorAll('wh-habitat')];
      const cs = hs.map(h => getComputedStyle(h));
      const pts = [[0.5, 0.5], [0.2, 0.3], [0.8, 0.7], [0.5, 0.05]].map(([a, b]) => document.elementFromPoint(innerWidth * a, innerHeight * b)?.tagName);
      return { n: hs.length, fixed: cs.every(s => s.position === 'fixed'), pe: cs.every(s => s.pointerEvents === 'none'), hit: pts.includes('WH-HABITAT') };
    });
    P(ov.n === 2 && ov.fixed && ov.pe && !ov.hit, 'overlay could block the page: ' + JSON.stringify(ov));
    // fast-forward simulation on the real terrain
    await post(pg, { whTest: 'sim', seconds: 120 });
    let sim = null; for (let i = 0; i < 20 && !sim; i++) { sim = await pg.evaluate(() => { const h = document.querySelector('wh-habitat'); const v = h?.dataset.whSim; if (h) delete h.dataset.whSim; return v ? JSON.parse(v) : null; }).catch(() => null); if (!sim) await sleep(500); }
    r.sim = sim;
    if (sim) {
      P(sim.nan === 0, 'NaN in sim'); P(sim.errors === 0, 'exception in sim'); P(sim.outDoc === 0, 'left the document in sim');
      P(sim.inAvoid === 0, `crawled over input zone in sim (${sim.inAvoid} frames)`); P(sim.jumps === 0, `teleport in sim (${sim.jumps})`);
      P(sim.stuckMax < 30 * 20, 'stuck in a moving state for >20s');
      P(sim.back === 0, `moved backwards in sim (${sim.back} frames)`);
      P(sim.gaps === 0, `body broke apart (${sim.gaps} frames)`);
      if (sim.visible > 300) {
        P(sim.coverMax < 30 * 10, `lay over text for ${Math.round(sim.coverMax / 30)}s in a row`);
        P(sim.textCover / sim.visible < 0.2, `over text ${Math.round(100 * sim.textCover / sim.visible)}% of the time`);
        P(sim.turns <= 8, `turned back ${sim.turns} times in 2 min`);
      }
    } else if (!blank) P(false, 'sim did not run');
    // live: scroll away and come back into view
    if (!blank && info.h > VIEW.height * 2.2) {
      await pg.evaluate(() => scrollTo(0, Math.min(document.documentElement.scrollHeight - innerHeight, innerHeight * 1.6)));
      let back = false; for (let i = 0; i < 50 && !back; i++) { await sleep(500); const s2 = await stats(pg); const c2 = s2?.cs[0]; back = !!c2 && c2.alpha > 0.5 && c2.y > -40 && c2.y < VIEW.height + 40 && (c2.mode !== 'surface' || c2.onReal !== false); if (s2 && s2.plats === 0) { back = true; r.notes.push('no surfaces after scroll'); } }
      if (!back) {
        // same rule as on load: if nothing in view is fit to stand on, waiting off-screen is the right thing to do
        await post(pg, { whTest: 'dump' }); await sleep(300);
        const cand = await pg.evaluate(() => { const d = JSON.parse(document.querySelector('wh-habitat').dataset.whDump); const v = d.view; return d.plats.filter(p => p.kind !== 'frame' && p.y > v.y + 30 && p.y < v.y + v.h - 20 && p.w >= 45 && p.x < v.x + v.w && p.x + p.w > v.x).length; }).catch(() => -1);
        const cs2 = (await stats(pg))?.cs[0];
        if (cand === 0) r.notes.push('nothing to stand on after scroll (creature waits)'); else P(false, `did not come back into view after scrolling (cand=${cand} act=${cs2?.act} mode=${cs2?.mode} y=${cs2?.y} alpha=${cs2?.alpha} off=${cs2?.off} vis=${await pg.evaluate(() => document.visibilityState).catch(() => '?')})`);
      }
      r.scrolled = true;
    }
    // resize + zoom: no teleport, still on a real element afterwards
    if (!blank) {
      const j0 = (await stats(pg))?.cs[0]?.stat.jumps ?? 0;
      await pg.setViewportSize(MOBILE ? { width: 844, height: 390 } : { width: 900, height: 700 }); await sleep(1200);
      if (!IOS) { const cdp = await ctx.newCDPSession(pg);
      await cdp.send('Emulation.setDeviceMetricsOverride', MOBILE ? { width: 390, height: 844, deviceScaleFactor: 3, mobile: true, scale: 1.6 } : { width: Math.round(1280 / 1.5), height: Math.round(800 / 1.5), deviceScaleFactor: 1.5, mobile: false }); await sleep(1500);
      await cdp.send('Emulation.clearDeviceMetricsOverride'); }
      await pg.setViewportSize(VIEW); await sleep(1500);
      const s3 = await stats(pg); const c3 = s3?.cs[0];
      // a click/tap right on the creature must still reach the page underneath
      if (c3 && c3.alpha > 0.5 && c3.x > 2 && c3.y > 2 && c3.x < VIEW.width - 2 && c3.y < VIEW.height - 2) {
        const hit = await pg.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [c3.x, c3.y]);
        P(hit !== 'WH-HABITAT', 'the creature catches clicks/taps');
      }
      P(c3 && c3.stat.jumps === j0, `teleport during resize/zoom (${j0}->${c3?.stat.jumps} ${c3?.stat.why})`);
      P(!c3 || c3.mode !== 'surface' || c3.onReal !== false, 'not on its element after resize/zoom');
      P(s3 && s3.errors === 0, 'errors after resize/zoom');
      // text layer + feeding
      await post(pg, { whTest: 'layer', value: 'behind' }); await post(pg, { whTest: 'hideOn', kind: 'text' });
      let sh = null; for (let i = 0; i < 16; i++) { await sleep(400); sh = await stats(pg); if (sh?.cs[0]?.canvas === 'back') break; } const hon = await pg.evaluate(() => document.querySelector('wh-habitat')?.dataset.whHideOn);
      r.behind = hon && hon !== 'none' ? sh?.cs[0]?.canvas : 'no text block';
      if (hon && hon !== 'none') P(sh?.cs[0]?.canvas === 'back', 'behind-text did not use the back layer: ' + sh?.cs[0]?.act + '/' + sh?.cs[0]?.canvas);
      await post(pg, { whTest: 'layer', value: 'front' }); await post(pg, { whTest: 'hideOn', kind: 'text' });
      let sf = null; for (let i = 0; i < 16; i++) { await sleep(400); sf = await stats(pg); if (sf?.cs[0]?.canvas === 'front') break; } if (hon && hon !== 'none') P(sf?.cs[0]?.canvas === 'front', 'front-of-text did not use the front layer');
      await post(pg, { whTest: 'feed', x: VIEW.width / 2, y: 5 }); await sleep(1500);
      const s4 = await stats(pg);
      r.fp95 = s4?.fp95; r.food = s4?.food;
      P(s4 && s4.errors === 0, 'errors with text layer/feeding: ' + JSON.stringify(s4?.errs?.slice(0, 2)));
      r.lp95 = s4?.lp95;
      // our own per-frame work (movement + body layout); drawing time depends on the machine/GPU and window state, so it is only recorded
      P(!s4 || s4.lp95 < 4, `slow frame logic (p95 ${s4?.lp95?.toFixed(2)}ms)`);
    }
    const sc = await pg.evaluate(async () => { const y = scrollY; scrollBy({ top: 300, behavior: 'instant' }); await new Promise(r => setTimeout(r, 800)); return scrollY !== y || document.documentElement.scrollHeight <= innerHeight + 5; }).catch(() => true);
    if (!sc) {
      // is it us? take the overlay out and try again: if the page still does not scroll, it is the site itself
      const sc2 = await pg.evaluate(async () => { document.querySelectorAll('wh-habitat').forEach(h => h.style.display = 'none'); const y = scrollY; scrollBy({ top: 300, behavior: 'instant' }); await new Promise(r => setTimeout(r, 800)); document.querySelectorAll('wh-habitat').forEach(h => h.style.display = 'block'); return scrollY !== y; }).catch(() => false);
      if (sc2) P(false, 'page did not scroll'); else r.notes.push('page does not scroll by window (site design)');
    }
    P(extErrs.length === 0, 'extension console errors: ' + extErrs.slice(0, 2).join(' | '));
    await pg.evaluate(() => scrollTo(0, 0)).catch(() => {}); await sleep(700);
    await pg.screenshot({ path: `tests/shots/${which}/${url.replace(/\W+/g, '_').slice(0, 60)}.jpg`, type: 'jpeg', quality: 45 }).catch(() => {});
    r.ok = r.problems.length === 0;
  } catch (e) { r.problems.push('harness: ' + String(e).split('\n')[0].slice(0, 150)); }
  finally { await pg.close().catch(() => {}); }
  return r;
}

// local fixture pages (tests/fixtures) for the required CI check: same page every time, no network
if (sites.some(u => u.startsWith('http://127.0.0.1:8790/'))) {
  const http = await import('node:http'); const dir = path.resolve('tests/fixtures');
  const srv = http.createServer((q, res) => { try { const b = readFileSync(path.join(dir, path.basename(q.url.split('?')[0]))); res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(b); } catch { res.writeHead(404); res.end(); } });
  await new Promise((ok, ng) => { srv.once('error', ng); srv.listen(8790, '127.0.0.1', ok); }); srv.unref();
}
// live sites change from run to run: a site that fails is tried once more before it counts
const RETRY = process.env.RETRY !== '0';
let i = 0, done = 0;
const t0 = Date.now();
async function worker() {
  while (i < sites.length) {
    const url = sites[i++];
    const run = () => Promise.race([check(url), sleep(120000).then(() => ({ url, ok: false, problems: [], unreachable: 'site timed out (120s)' }))]);
    let r = await run();
    if (RETRY && !r.ok && !r.unreachable) {
      const first = r, again = await run();
      if (again.ok) { r = again; r.notes = [...(r.notes || []), 'passed on retry: ' + first.problems.join('; ').slice(0, 120)]; }
      else if (!again.unreachable) { r = again; r.firstTry = first.problems; }   // a retry that could not even load the page keeps the first result
    }
    appendFileSync(out, JSON.stringify(r) + '\n'); done++;
    const tag = r.unreachable ? 'UNREACH' : r.ok ? 'ok' : 'FAIL';
    console.log(`[${done}/${sites.length}] ${tag.padEnd(7)} ${url.slice(0, 40).padEnd(40)} ${r.problems.join('; ').slice(0, 160)}${r.unreachable ? r.unreachable.slice(0, 60) : ''}`);
  }
}
await Promise.all(Array.from({ length: +concA }, worker));
console.log('done in', Math.round((Date.now() - t0) / 1000), 's');
await (browser ?? ctx).close().catch(() => {}); proc?.kill(); await sleep(1500); try { rmSync(tmp, { recursive: true, force: true }); } catch {}
