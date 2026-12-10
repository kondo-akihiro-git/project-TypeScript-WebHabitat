// README の画面画像を撮り直す: node scripts/shots.mjs  (先に npx playwright-core install chromium webkit)
// 固定ページ(tests/fixtures)に検証用ビルド(build-test/ext)を入れ、いもむしが見えている瞬間を撮る。
import { createRequire } from 'node:module'; import { readFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
const require = createRequire(import.meta.url); const { chromium, webkit } = require('playwright-core');
const EXT = path.resolve('build-test/ext'), OUT = 'docs/images', dir = path.resolve('tests/fixtures');
mkdirSync(OUT, { recursive: true });
const srv = http.createServer((q, r) => { try { const b = readFileSync(path.join(dir, path.basename(q.url))); r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(b); } catch { r.writeHead(404); r.end(); } });
await new Promise(ok => srv.listen(8791, '127.0.0.1', ok));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const stats = pg => pg.evaluate(() => { const h = document.querySelector('wh-habitat'); return h?.dataset.whStats ? JSON.parse(h.dataset.whStats).cs[0] : null; }).catch(() => null);
// いもむしが画面内で歩いている瞬間を待つ
async function waitWalking(pg, ms = 90000) {
  const t = Date.now(); let c, run = 0;
  while (Date.now() - t < ms) { c = await stats(pg); const good = c && (c && c.alpha > 0.9 && c.mode === 'surface' && c.u < 0.05 && c.x > 60 && c.y > 90 && c.x < pg.viewportSize().width - 60 && c.y < pg.viewportSize().height - 60 && c.act === 'walk' && c.kind && c.kind !== 'frame' && c.kind !== 'text'); run = good ? run + 1 : 0; if (run >= 8) return c; await sleep(300); }
  return c;
}
async function shoot(pg, name, zoom) {
  const c = await waitWalking(pg); await pg.screenshot({ path: `${OUT}/${name}.png` });
  if (zoom && c) { const v = pg.viewportSize(), w = 360, h = 220; const x = Math.max(0, Math.min(v.width - w, c.x - w / 2)), y = Math.max(0, Math.min(v.height - h, c.y - h / 2)); await pg.screenshot({ path: `${OUT}/${name}-zoom.png`, clip: { x, y, width: w, height: h } }); }
  console.log('撮影', name, c ? `${c.act} (${c.x},${c.y})` : '見つからず');
}
const tmp = mkdtempSync(path.join(os.tmpdir(), 'whshots-'));
// パソコン(Chrome 相当)
const ctx = await chromium.launchPersistentContext(path.join(tmp, 'p'), { channel: 'chromium', headless: true, viewport: { width: 1280, height: 800 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let pg = await ctx.newPage(); await pg.goto('http://127.0.0.1:8791/shop.html'); await sleep(2500); await shoot(pg, 'desktop-shop', true);
await pg.goto('http://127.0.0.1:8791/article.html'); await sleep(2500); await shoot(pg, 'desktop-article', false);
// 設定画面
const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker'); const id = new URL(sw.url()).host;
const pp = await ctx.newPage(); await pp.setViewportSize({ width: 330, height: 560 }); await pp.goto(`chrome-extension://${id}/dist/popup.html`); await sleep(800); await pp.screenshot({ path: `${OUT}/popup.png`, fullPage: true }); console.log('撮影 popup');
await ctx.close();
// iPhone(Safari と同じ WebKit)
const b = await webkit.launch(); const ic = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const cs = readFileSync(path.join(EXT, 'dist/content.js'), 'utf8');
await ic.addInitScript(`if (window === top) { const run = () => { ${cs}\n }; document.readyState === 'loading' ? addEventListener('DOMContentLoaded', run, { once: true }) : run(); }`);
pg = await ic.newPage(); await pg.goto('http://127.0.0.1:8791/article.html'); await sleep(2500); await shoot(pg, 'iphone-article', false);
await b.close(); srv.close(); rmSync(tmp, { recursive: true, force: true });
