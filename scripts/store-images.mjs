import { chromium } from 'playwright-core';
import fs from 'node:fs';
const root = process.argv[2];
const b64 = p => 'data:image/png;base64,' + fs.readFileSync(root + '/' + p).toString('base64');
const br = await chromium.launch();
const pg = await br.newPage({ viewport: { width: 1280, height: 800 } });
await pg.setContent(`<body style="margin:0;width:1280px;height:800px;background:#eef3ea;display:flex;align-items:center;justify-content:center;gap:70px;font-family:'Hiragino Sans',sans-serif">
<div style="max-width:520px"><div style="font-size:52px;font-weight:700;color:#2f4a2a">設定はかんたん</div><div style="font-size:28px;color:#4a6144;margin-top:24px;line-height:1.6">ボタンを押したページに<br>いもむしが現れます。<br>有料版(480円・買い切り)なら<br>大きさ・色・文字の手前/奥を<br>選べます。</div></div>
<img src="${b64('docs/images/popup.png')}" style="height:640px;border-radius:14px;box-shadow:0 8px 30px #0003"></body>`);
await pg.screenshot({ path: root + '/store/images/shot3-popup.png' });
await pg.setViewportSize({ width: 440, height: 280 });
await pg.setContent(`<body style="margin:0;width:440px;height:280px;background:#6f9a5b;display:flex;align-items:center;gap:18px;padding:0 28px;box-sizing:border-box;font-family:'Hiragino Sans',sans-serif">
<img src="${b64('extension/icons/128.png')}" style="width:110px;height:110px">
<div><div style="font-size:38px;font-weight:800;color:#fff">Web Habitat</div><div style="font-size:19px;color:#f1f7ec;margin-top:8px">ページに住む いもむし</div></div></body>`);
await pg.screenshot({ path: root + '/store/images/promo-440x280.png' });
await br.close();
