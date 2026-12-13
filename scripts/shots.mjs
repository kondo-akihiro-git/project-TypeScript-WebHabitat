// README の iPhone 画像を撮り直す: node scripts/build.mjs && node scripts/shots.mjs  (先に npx playwright-core install webkit)
// パソコン用の画面(いもむし・3種・設定・落下・色)は node scripts/store-shots.mjs が store/images/ に撮る。README はそれを使う。
// ここでは Safari と同じ WebKit に本物のコンテンツスクリプトを入れ、設定だけ渡して撮る。
import { createRequire } from 'node:module'; import { readFileSync, mkdirSync } from 'node:fs'; import path from 'node:path'; import http from 'node:http';
const require = createRequire(import.meta.url); const { webkit } = require('playwright-core');
const EXT = path.resolve('build-test/ext'), OUT = 'docs/images'; mkdirSync(OUT, { recursive: true });
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(readFileSync('store/demo/page.html')); });
await new Promise(ok => srv.listen(8791, '127.0.0.1', ok));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await webkit.launch(); const ic = await b.newContext({ viewport: { width: 390, height: 560 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
const cs = readFileSync(path.join(EXT, 'dist/content.js'), 'utf8');
for (const sp of ['caterpillar', 'snail', 'ladybug']) {
  const store = JSON.stringify({ settings: { enabled: true, species: sp, palette: 'matcha', size: 'l', textLayer: 'front', seenIntro: true, lang: 'ja' }, entitlement: { valid: true } });
  const pg = await ic.newPage();
  await pg.addInitScript(`if (window === top) { window.chrome = { storage: { local: { get: async () => (${store}), set: async () => {} }, onChanged: { addListener() {} } }, runtime: { onMessage: { addListener() {} }, sendMessage: async () => ({}) } }; const run = () => { ${cs}\n }; document.readyState === 'loading' ? addEventListener('DOMContentLoaded', run, { once: true }) : run(); }`);
  await pg.goto('http://127.0.0.1:8791/'); await sleep(2500);
  for (let i = 0; i < 90; i++) { await pg.evaluate(() => postMessage({ whTest: 'body' }, '*')); await sleep(80); const bd = await pg.evaluate(() => { const h = document.querySelector('wh-habitat'); return h?.dataset.whBody ? JSON.parse(h.dataset.whBody) : null; }); if (bd && bd.ny < -0.7) break; await sleep(400); }
  await sleep(300); await pg.screenshot({ path: `${OUT}/iphone-${sp}.png` }); console.log('撮影', sp); await pg.close();
}
await b.close(); srv.close();
