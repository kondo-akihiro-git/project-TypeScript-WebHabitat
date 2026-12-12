// Store images from the REAL extension (test build) in headless Chromium: node scripts/build.mjs && node scripts/store-shots.mjs
// Captures frames of the creatures on store/demo/page.html, then composes 5 screenshots (1280x800) + promo (440x280, 1400x560) in ja and en.
import { createRequire } from 'node:module'; import { cpSync, rmSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
const require = createRequire(import.meta.url); const { chromium } = require('playwright-core');
const tmp = path.join(os.tmpdir(), 'wh-shots'); rmSync(tmp, { recursive: true, force: true }); mkdirSync(path.join(tmp, 'raw'), { recursive: true });
const ext = path.join(tmp, 'ext'); cpSync('build-test/ext', ext, { recursive: true });
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(readFileSync('store/demo/page.html')); }).listen(0);
const url = `http://localhost:${srv.address().port}/`;
const ctx = await chromium.launchPersistentContext(path.join(tmp, 'p'), { channel: 'chromium', headless: true, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker'); const extId = new URL(sw.url()).host;
const wait = ms => new Promise(r => setTimeout(r, ms));
const set = (st, paid = true) => sw.evaluate(async ([st, paid]) => { await chrome.storage.local.set({ entitlement: { valid: paid }, settings: { enabled: true, species: 'caterpillar', palette: 'matcha', size: 'm', textLayer: 'front', seenIntro: true, lang: 'ja', ...st } }); }, [st, paid]);
const stats = pg => pg.evaluate(() => { const h = document.querySelector('wh-habitat'); return h && h.dataset.whStats ? JSON.parse(h.dataset.whStats) : null; });
const body = async pg => { await pg.evaluate(() => postMessage({ whTest: 'body' }, '*')); await wait(80); return pg.evaluate(() => { const h = document.querySelector('wh-habitat'); return h.dataset.whBody ? JSON.parse(h.dataset.whBody) : null; }); };
async function open(st, paid = true, vp = [1280, 800]) {
  await set(st, paid); const pg = await ctx.newPage(); await pg.setViewportSize({ width: vp[0], height: vp[1] }); await pg.goto(url);
  for (let i = 0; i < 60; i++) { await wait(250); const s = await stats(pg).catch(() => null); if (s && s.cs && s.cs[0] && s.cs[0].mode === 'surface') break; }
  return pg;
}
const R = f => path.join(tmp, 'raw', f);
async function clipAround(pg, file, w = 280, h = 200, dx = 0, dy = 0) {
  const b = await body(pg); const x = Math.max(0, Math.min(1280 - w, b.mid[0] - w / 2 + dx)), y = Math.max(0, Math.min(800 - h, b.mid[1] - h / 2 + dy));
  await pg.screenshot({ path: R(file), clip: { x, y, width: w, height: h } });
}
// 1) hero: full window with the creature and food
{ const pg = await open({ species: 'caterpillar', size: 'l' }, true, [800, 500]); await wait(3000);
  const b = await body(pg); for (const dx of [-120, 90, 190]) await pg.evaluate(([x, y]) => postMessage({ whTest: 'feed', x, y }, '*'), [Math.max(20, Math.min(780, b.mid[0] + dx)), 30]);
  await wait(900); await pg.screenshot({ path: R('hero.png') }); await pg.close(); }
// 2) three species
for (const sp of ['caterpillar', 'snail', 'ladybug']) { const pg = await open({ species: sp, size: 'l' }, true, [440, 300]); await wait(2500); await pg.screenshot({ path: R(`sp-${sp}.png`) }); await pg.close(); }
// 3) colors and sizes (paid)
for (const pal of ['matcha', 'lemon', 'sakura', 'sora', 'fuji']) { const pg = await open({ species: 'ladybug', palette: pal, size: 'l' }, true, [300, 220]); await wait(2200); await pg.screenshot({ path: R(`pal-${pal}.png`) }); await pg.close(); }
for (const sz of ['s', 'm', 'l']) { const pg = await open({ species: 'snail', size: sz, palette: 'sakura' }, true, [380, 260]); await wait(2200); await pg.screenshot({ path: R(`sz-${sz}.png`) }); await pg.close(); }
// 4) fall: walking on the ceiling, let go, struggle on its back, upright again
{ const pg = await open({ species: 'ladybug', size: 'l' }, true, [300, 400]); const frames = {}; let n = 0;
  await pg.evaluate(() => postMessage({ whTest: 'ceiling' }, '*')); await wait(1500); await pg.screenshot({ path: R('fall-1.png') });
  let drop = false; for (let k = 0; k < 20 && !drop; k++) { await pg.evaluate(() => postMessage({ whTest: 'ceiling' }, '*')); await wait(400); const b = await body(pg); await pg.mouse.click(b.mid[0], b.mid[1]); for (let t = 0; t < 12 && !drop; t++) { await wait(60); const s = await stats(pg); if (s.cs[0].act === 'drop') drop = true; } }
  await wait(120); await pg.screenshot({ path: R('fall-2.png') });
  for (let t = 0; t < 500; t++) { await wait(60); const s = await stats(pg); const a = s.cs[0].act; if (a === 'tumble') { const bb = await body(pg); if (bb && bb.inv === 1 && !frames.a) { frames.a = 1; await wait(350); await pg.screenshot({ path: R('fall-3.png') }); } }
    if (frames.a && a !== 'tumble' && a !== 'drop') { await wait(600); await pg.screenshot({ path: R('fall-4.png') }); frames.b = 1; break; } }
  console.log('fall frames', JSON.stringify(frames)); await pg.close(); }
// 5) popup (settings)
const popup = async (lang, st) => { await set({ species: 'ladybug', palette: 'sakura', size: 'l', lang, ...st }); const pg = await ctx.newPage(); await pg.setViewportSize({ width: 380, height: 760 }); await pg.goto(`chrome-extension://${extId}/dist/popup.html`); await wait(1200); const h = await pg.evaluate(() => document.body.scrollHeight); await pg.screenshot({ path: R(`popup-${lang}.png`), clip: { x: 0, y: 0, width: 380, height: Math.min(760, h + 4) } }); await pg.close(); };
await popup('ja'); await popup('en');
await ctx.close(); srv.close();
// ---- compose
const b64 = f => 'data:image/png;base64,' + readFileSync(f).toString('base64');
const raw = f => b64(R(f)); const icon = b64('extension/icons/128.png');
const T = {
  ja: { name: 'いもむし', tag: 'ページの上で暮らす、ちいさな生き物', s1: 'ウェブページが、ちいさな生き物のすみかに', s1b: '文字や枠のふちをのんびり歩き、えさを食べます', s2: '3種類の生き物から選べます', s2b: 'いもむし ・ かたつむり ・ てんとうむし', sp: ['いもむし', 'かたつむり', 'てんとうむし'], s3: '設定はかんたん', s3b: '生き物・色・大きさ・言語を選ぶだけ', s4: '天井から落ちて、もがいて、起き上がる', s4b: 'ときどき見られる、ちいさなハプニング', s5: '色は5色、大きさは小・中・大', s5b: '有料版(480円・買い切り)で選べます', col: ['まっちゃ', 'レモン', 'さくら', 'そら', 'ふじ'], szl: ['小', '中', '大'], promo: 'ページに住む ちいさな生き物', big: 'ウェブページに、ちいさな生き物が住み始める' },
  en: { name: 'Little Caterpillar', tag: 'Tiny creatures living on your pages', s1: 'Your web page becomes a tiny creature’s home', s1b: 'It strolls along text and edges, and eats the food you give', s2: 'Choose from 3 creatures', s2b: 'Caterpillar · Snail · Ladybug', sp: ['Caterpillar', 'Snail', 'Ladybug'], s3: 'Settings made simple', s3b: 'Pick the creature, color, size and language', s4: 'It falls from the ceiling, struggles, gets up', s4b: 'A little surprise you’ll see now and then', s5: '5 colors, 3 sizes', s5b: 'Paid version (480 JPY, one-time purchase)', col: ['Matcha', 'Lemon', 'Sakura', 'Sky', 'Wisteria'], szl: ['S', 'M', 'L'], promo: 'Tiny creatures on your pages', big: 'Tiny creatures start living on your web pages' },
};
const css = `*{box-sizing:border-box}body{margin:0;width:1280px;height:800px;background:#eef3ea;font-family:'Hiragino Sans',system-ui,sans-serif;color:#2f4a2a;position:relative;overflow:hidden}
.t{position:absolute;left:0;right:0;top:34px;text-align:center}.t b{display:block;font-size:44px;font-weight:800}.t span{display:block;font-size:24px;color:#4a6144;margin-top:8px}
.card{background:#fff;border-radius:18px;box-shadow:0 8px 30px #0002;overflow:hidden}.lab{font-size:22px;font-weight:700;text-align:center;padding:10px 0 14px;color:#3f6b34}`;
const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 1280, height: 800 } });
for (const L of ['ja', 'en']) {
  const t = T[L]; const out = `store/images/${L}`; mkdirSync(out, { recursive: true });
  const shot = async (n, html) => { await pg.setContent(`<style>${css}</style><body>${html}</body>`); await pg.waitForTimeout(150); await pg.screenshot({ path: `${out}/${n}.png` }); };
  await shot('shot1-hero', `<div class=t><b>${t.s1}</b><span>${t.s1b}</span></div><div class=card style="position:absolute;left:140px;top:150px;width:1000px;height:625px"><img src="${raw('hero.png')}" style="width:1000px;display:block"></div>`);
  await shot('shot2-species', `<div class=t><b>${t.s2}</b><span>${t.s2b}</span></div><div style="position:absolute;top:210px;left:40px;right:40px;display:flex;gap:28px">${['caterpillar', 'snail', 'ladybug'].map((s, i) => `<div class=card style="flex:1"><img src="${raw(`sp-${s}.png`)}" style="width:100%;display:block"><div class=lab>${t.sp[i]}</div></div>`).join('')}</div>`);
  await shot('shot3-settings', `<div class=t style="left:0;right:auto;text-align:left;top:260px;left:90px;width:560px"><b style="font-size:54px">${t.s3}</b><span style="font-size:28px;line-height:1.6">${t.s3b}</span></div><img src="${b64(R(`popup-${L}.png`))}" style="position:absolute;right:130px;top:50px;height:700px;border-radius:16px;box-shadow:0 10px 36px #0003">`);
  await shot('shot4-fall', `<div class=t><b>${t.s4}</b><span>${t.s4b}</span></div><div style="position:absolute;top:190px;left:30px;right:30px;display:grid;grid-template-columns:repeat(4,1fr);gap:20px">${[1, 2, 3, 4].map(i => `<div class=card><img src="${raw(`fall-${i}.png`)}" style="width:100%;display:block"></div>`).join('')}</div>`);
  await shot('shot5-paid', `<div class=t><b>${t.s5}</b><span>${t.s5b}</span></div><div style="position:absolute;top:175px;left:40px;right:40px;display:flex;gap:16px">${['matcha', 'lemon', 'sakura', 'sora', 'fuji'].map((p, i) => `<div class=card style="flex:1"><img src="${raw(`pal-${p}.png`)}" style="width:100%;display:block"><div class=lab style="font-size:19px">${t.col[i]}</div></div>`).join('')}</div><div style="position:absolute;top:455px;left:150px;right:150px;display:flex;gap:28px">${['s', 'm', 'l'].map((s, i) => `<div class=card style="flex:1"><img src="${raw(`sz-${s}.png`)}" style="width:100%;display:block"><div class=lab>${t.szl[i]}</div></div>`).join('')}</div>`);
  await pg.setViewportSize({ width: 440, height: 280 }); await pg.setContent(`<style>*{box-sizing:border-box}body{margin:0;width:440px;height:280px;background:#6f9a5b;display:flex;align-items:center;gap:16px;padding:0 24px;font-family:'Hiragino Sans',sans-serif;color:#fff;overflow:hidden}</style><body><img src="${icon}" style="width:104px;height:104px"><div><div style="font-size:${L === 'ja' ? 40 : 29}px;font-weight:800;line-height:1.15">${t.name}</div><div style="font-size:${L === 'ja' ? 18 : 17}px;margin-top:8px;color:#f1f7ec">${t.promo}</div></div></body>`); await pg.screenshot({ path: `${out}/promo-440x280.png` });
  await pg.setViewportSize({ width: 1400, height: 560 }); await pg.setContent(`<style>*{box-sizing:border-box}body{margin:0;width:1400px;height:560px;background:#6f9a5b;display:flex;align-items:center;padding:0 80px;gap:50px;font-family:'Hiragino Sans',sans-serif;color:#fff;overflow:hidden}</style><body><img src="${icon}" style="width:190px;height:190px"><div style="flex:1"><div style="font-size:${L === 'ja' ? 96 : 72}px;font-weight:800">${t.name}</div><div style="font-size:36px;margin-top:16px;max-width:760px;color:#f1f7ec">${t.big}</div></div></body>`); await pg.screenshot({ path: `${out}/promo-1400x560.png` });
  await pg.setViewportSize({ width: 1280, height: 800 });
}
await br.close(); console.log('done');
