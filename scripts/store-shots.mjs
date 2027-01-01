// Store images from the REAL extension (test build) in headless Chromium: node scripts/build.mjs && node scripts/store-shots.mjs
// Captures the moving creatures on store/demo/page.html, then composes 5 screenshots (1280x800) per language + en promo (440x280) and marquee (1400x560).
import { createRequire } from 'node:module'; import { cpSync, rmSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
const require = createRequire(import.meta.url); const { chromium } = require('playwright-core');
const tmp = path.join(os.tmpdir(), 'wh-shots'); rmSync(tmp, { recursive: true, force: true }); mkdirSync(path.join(tmp, 'raw'), { recursive: true });
const ext = path.join(tmp, 'ext'); cpSync('build-test/ext', ext, { recursive: true });
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(readFileSync('store/demo/page.html')); }).listen(0);
const url = `http://localhost:${srv.address().port}/`;
const ctx = await chromium.launchPersistentContext(path.join(tmp, 'p'), { channel: 'chromium', headless: true, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 4, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker'); const extId = new URL(sw.url()).host;
const wait = ms => new Promise(r => setTimeout(r, ms));
const set = (st, paid = true) => sw.evaluate(async ([st, paid]) => { await chrome.storage.local.set({ entitlement: { valid: paid }, settings: { enabled: true, species: 'caterpillar', palette: 'matcha', size: 'l', textLayer: 'front', seenIntro: true, lang: 'en', ...st } }); }, [st, paid]);
const stats = pg => pg.evaluate(() => { const h = document.querySelector('wh-habitat'); return h && h.dataset.whStats ? JSON.parse(h.dataset.whStats) : null; });
const body = async pg => { await pg.evaluate(() => postMessage({ whTest: 'body' }, '*')); await wait(80); return pg.evaluate(() => { const h = document.querySelector('wh-habitat'); return h.dataset.whBody ? JSON.parse(h.dataset.whBody) : null; }); };
async function open(st, q = '', vp = [520, 270]) {
  await set(st); const pg = await ctx.newPage(); await pg.setViewportSize({ width: vp[0], height: vp[1] }); await pg.goto(url + q);
  for (let i = 0; i < 60; i++) { await wait(250); const s = await stats(pg).catch(() => null); if (s && s.cs && s.cs[0] && s.cs[0].mode === 'surface') break; }
  return pg;
}
const R = f => path.join(tmp, 'raw', f);
// the creature lives on the window frame: wait until it is on the floor, away from the corners, so nothing is cut
const floor = async (pg, vw, margin) => { let b; for (let i = 0; i < 160; i++) { b = await body(pg); if (b && b.ny < -0.7 && b.mid[0] > margin && b.mid[0] < vw - margin) return b; await wait(250); } return null; };
async function near(pg, file, vw, vh, w, h, onFloor = true) {
  const b = onFloor ? await floor(pg, vw, w / 2) : await body(pg); if (!b) return false; await wait(100); const c = await body(pg) || b;
  const x = Math.max(0, Math.min(vw - w, c.mid[0] - w / 2)), y = onFloor ? vh - h : Math.max(0, Math.min(vh - h, c.mid[1] - h / 2));
  await pg.screenshot({ path: R(file), clip: { x, y, width: w, height: h } });
  return true;
}
// one creature on a blank page; reopen if it never reaches the floor
async function one(st, file, w, h) {
  for (let i = 0; i < 5; i++) { const pg = await open(st, '?blank', [420, 260]); await wait(2000); const ok = await near(pg, file, 420, 260, w, h); await pg.close(); if (ok) return; }
  throw new Error('no floor: ' + file);
}
// wait for a long, stretched pose (mid-crawl it bunches up into a blob)
const stretched = async (pg, margin) => {
  const len = b => b ? Math.abs(b.x - b.mid[0]) : 0;
  let max = 0; for (let i = 0; i < 40; i++) { max = Math.max(max, len(await body(pg))); await wait(100); }
  for (let i = 0; i < 100; i++) { const b = await floor(pg, 520, margin); if (len(b) >= max * 0.95) return; await wait(50); }
};
const LANGS = ['en', 'ja', 'ko', 'zh_CN', 'es'];
// open a page and wait until the creature is on the floor; reopen if it never gets there
async function onPage(L, margin) {
  for (let i = 0; i < 5; i++) { const pg = await open({ lang: L }, `?lang=${L}`); await wait(2000); const b = await floor(pg, 520, margin); if (b) return { pg, b }; await pg.close(); }
  throw new Error('no floor: ' + L);
}
// 1) walking on a page, 2) eating
for (const L of LANGS) {
  let { pg } = await onPage(L, 130); await stretched(pg, 130); await pg.screenshot({ path: R(`walk-${L}.png`) }); await pg.close();
  const f = await onPage(L, 160); pg = f.pg;
  for (const dx of [-90, 70, 130]) await pg.evaluate(([x]) => postMessage({ whTest: 'feed', x, y: 170 }, '*'), [f.b.mid[0] + dx]);
  await wait(1300); await pg.screenshot({ path: R(`feed-${L}.png`) }); await pg.close();
}
for (const sp of ['caterpillar', 'snail', 'ladybug']) await one({ species: sp }, `sp-${sp}.png`, 130, 130);
for (const pal of ['matcha', 'lemon', 'sakura', 'sora', 'fuji']) await one({ species: 'caterpillar', palette: pal }, `pal-${pal}.png`, 150, 109);
for (const sz of ['s', 'm', 'l']) await one({ species: 'snail', size: sz }, `sz-${sz}.png`, 130, 94);
// 4) fall: walking on the ceiling, let go, struggle on its back, upright again
{ const pg = await open({ species: 'ladybug' }, '?blank', [260, 360]); const frames = {}; const W = 180, H = 230;
  await pg.evaluate(() => postMessage({ whTest: 'ceiling' }, '*')); await wait(1500); await near(pg, 'fall-1.png', 260, 360, W, H, false);
  let drop = false; for (let k = 0; k < 20 && !drop; k++) { await pg.evaluate(() => postMessage({ whTest: 'ceiling' }, '*')); await wait(400); const b = await body(pg); await pg.mouse.click(b.mid[0], b.mid[1]); for (let t = 0; t < 12 && !drop; t++) { await wait(60); const s = await stats(pg); if (s.cs[0].act === 'drop') drop = true; } }
  await wait(100); await near(pg, 'fall-2.png', 260, 360, W, H, false);
  for (let t = 0; t < 500; t++) { await wait(60); const s = await stats(pg); const a = s.cs[0].act; if (a === 'tumble') { const bb = await body(pg); if (bb && bb.inv === 1 && !frames.a) { frames.a = 1; await wait(300); await near(pg, 'fall-3.png', 260, 360, W, H, false); } }
    if (frames.a && a !== 'tumble' && a !== 'drop') { await wait(2000); await floor(pg, 260, 60); await near(pg, 'fall-4.png', 260, 360, W, H, false); frames.b = 1; break; } }
  console.log('fall frames', JSON.stringify(frames)); await pg.close(); }
await ctx.close(); srv.close();
// ---- compose
const b64 = f => 'data:image/png;base64,' + readFileSync(f).toString('base64');
const raw = f => b64(R(f)); const icon = b64('extension/icons/128.png');
// h: headline, s: sub line for shots 1-5
const T = {
  en: { h: ['A cute bug walks on your web page', 'Give it food. Watch it eat.', 'Click it. It falls, and gets up again.', 'Pick your pet', '5 colors, 3 sizes'], s: ['Just add it to Chrome. That is all.', 'A small, happy break while you work.', 'You will want to watch it again.', 'Caterpillar, snail, or ladybug.', 'Paid plan: 480 yen. You pay only one time.'] },
  ja: { h: ['かわいい虫が ページを歩く', 'えさをあげて、食べる姿をながめる', 'クリックすると落ちて、また起き上がる', '好きな虫をえらぼう', '色は5色、大きさは3つ'], s: ['Chromeに追加するだけ。', '作業のあいまに、ほっとするひととき。', 'つい、もう一度見たくなる。', 'いもむし・かたつむり・てんとうむし', '有料版は480円。支払いは1回だけ。'] },
  ko: { h: ['귀여운 벌레가 웹페이지를 걸어요', '먹이를 주고, 먹는 모습을 보세요', '클릭하면 떨어졌다가 다시 일어나요', '마음에 드는 벌레를 고르세요', '색 5가지, 크기 3가지'], s: ['Chrome에 추가하기만 하면 끝.', '일하다가 잠깐, 마음이 편해져요.', '자꾸 다시 보고 싶어져요.', '애벌레, 달팽이, 무당벌레', '유료 버전 480엔. 한 번만 결제해요.'] },
  zh_CN: { h: ['可爱的虫子在网页上散步', '喂它食物,看它吃', '点一下,它掉下来又爬起来', '选一个你喜欢的小虫', '5种颜色,3种大小'], s: ['添加到Chrome就可以了。', '工作间隙,放松一下。', '让人忍不住想再看一次。', '毛毛虫、蜗牛、瓢虫', '付费版480日元,只需支付一次。'] },
  es: { h: ['Un bichito camina por tu página web', 'Dale comida y mira cómo come', 'Haz clic: se cae y se levanta', 'Elige tu mascota', '5 colores, 3 tamaños'], s: ['Solo añádelo a Chrome. Nada más.', 'Un pequeño descanso mientras trabajas.', 'Querrás verlo otra vez.', 'Oruga, caracol o mariquita.', 'Versión de pago: 480 yenes, un solo pago.'] },
};
const css = `*{box-sizing:border-box}body{margin:0;width:1280px;height:800px;background:#eef4e9;font-family:system-ui,'Hiragino Sans','Apple SD Gothic Neo','PingFang SC',sans-serif;color:#2f4a2a;position:relative;overflow:hidden}
.t{position:absolute;left:0;right:0;top:40px;text-align:center}.t b{display:block;font-size:48px;line-height:1.2;font-weight:800}.t span{display:block;font-size:24px;color:#5a7153;margin-top:10px}
.win,.card{position:absolute;background:#fff;border-radius:18px;box-shadow:0 10px 34px #2f4a2a22;overflow:hidden}.win{left:120px;top:184px;width:1040px;height:586px;border-bottom:10px solid #a9bf98}
.bar{height:36px;background:#e1e7dc;display:flex;gap:8px;padding:12px 16px}.bar i{width:12px;height:12px;border-radius:6px;background:#b9c3b2}
.win img{display:block;width:1040px;height:540px}
.floor{position:absolute;left:0;right:0;bottom:0;border-bottom:10px solid #a9bf98}.floor img,.card img{display:block}`;
const win = src => `<div class=win><div class=bar><i></i><i></i><i></i></div><img src="${src}"></div>`;
const card = (x, y, w, h, img, iw, ih) => `<div class=card style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"><div class=floor style="height:${ih + 10}px"><img src="${img}" style="width:${iw}px;height:${ih}px;margin:0 auto"></div></div>`;
const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 1280, height: 800 } });
for (const L of LANGS) {
  const t = T[L]; const out = `store/images/${L}`; rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
  const shot = async (i, html) => { await pg.setContent(`<meta charset=utf-8><style>${css}</style><body lang="${L.replace('_', '-')}"><div class=t><b>${t.h[i]}</b><span>${t.s[i]}</span></div>${html}</body>`); await pg.waitForTimeout(200); await pg.screenshot({ path: `${out}/shot${i + 1}.png` }); };
  await shot(0, win(raw(`walk-${L}.png`)));
  await shot(1, win(raw(`feed-${L}.png`)));
  await shot(2, [1, 3, 4].map((n, i) => `<div class=card style="left:${80 + i * 386}px;top:210px;width:348px;height:520px">${n === 1 ? '<div style="height:10px;background:#a9bf98"></div>' : ''}<img src="${raw(`fall-${n}.png`)}" style="width:348px;height:510px;object-fit:cover;object-position:${n === 1 ? 'top' : 'bottom'}">${n === 1 ? '' : '<div style="position:absolute;left:0;right:0;bottom:0;height:10px;background:#a9bf98"></div>'}</div>`).join(''));
  await shot(3, ['caterpillar', 'snail', 'ladybug'].map((s, i) => card(60 + i * 400, 250, 360, 420, raw(`sp-${s}.png`), 360, 360)).join(''));
  await shot(4, ['matcha', 'lemon', 'sakura', 'sora', 'fuji'].map((p, i) => card(40 + i * 244, 220, 224, 250, raw(`pal-${p}.png`), 224, 163)).join('') + ['s', 'm', 'l'].map((s, i) => card(180 + i * 314, 500, 292, 250, raw(`sz-${s}.png`), 292, 212)).join(''));
}
const hero = (w, h, name, sub, fs, sfs, iw) => `<meta charset=utf-8><style>*{box-sizing:border-box}body{margin:0;width:${w}px;height:${h}px;background:#eef4e9;font-family:system-ui,sans-serif;color:#2f4a2a;position:relative;overflow:hidden;text-align:center}</style><body><div style="font-size:${fs}px;font-weight:800;line-height:1;padding-top:${h * 0.1}px">${name}</div><div style="font-size:${sfs}px;margin-top:${h * 0.04}px;color:#5a7153">${sub}</div><div style="position:absolute;left:0;right:0;bottom:0;height:${h * 0.07}px;background:#a9bf98"></div><img src="${raw('sp-caterpillar.png')}" style="position:absolute;bottom:${h * 0.07}px;left:${(w - iw) / 2}px;width:${iw}px;height:${iw}px;mix-blend-mode:multiply"></body>`;
for (const [file, w, h, ...a] of [['promo-440x280', 440, 280, 52, 19, 260], ['marquee-1400x560', 1400, 560, 108, 36, 540]]) {
  await pg.setViewportSize({ width: w, height: h }); await pg.setContent(hero(w, h, 'Page Pets', 'A cute bug walks on your web page', ...a)); await pg.waitForTimeout(200); await pg.screenshot({ path: `store/images/en/${file}.png` });
}
await br.close(); console.log('done');
