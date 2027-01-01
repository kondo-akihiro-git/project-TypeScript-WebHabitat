# Page Pets

## アプリ概要

いつも見ている Web ページの上で、**ちいさな生き物がのんびり暮らす**ブラウザ拡張です。  
**いもむし・かたつむり・てんとうむし**の3種類から選べます。見出しやカード、画像のふちを足場にして歩き、えさを食べ、ときどき天井から落ちてもがき、起き上がります。  
生き物をクリックすると反応します。周りのクリックや入力のじゃまはしません(生き物は操作を素通しします)。  
基本機能は無料。有料版(480円・買い切り)で、色(5色)・大きさ(小・中・大)・隠れる/のぞくなどの動きが増えます。設定画面の言語は、日本語・English・한국어・简体中文・Español から選べます。

対応: Chrome / Edge / Brave / Opera ほか Chromium 系ブラウザ、Safari(iPhone)  
Chrome ウェブストアで公開中です(最新版は審査中。[公開までの手順](docs/RELEASE.md))。

</br>

主な機能
- 生き物を3種類から選べる(いもむし・かたつむり・てんとうむし。てんとうむしは窓の縁を歩き、天井にも上る)
- ページの要素(見出し・カード・画像・ボタン)や窓の縁を足場にして歩く。段差は糸で降りる
- ときどき天井から落ちて、背中でもがいてから起き上がる
- 生き物の体をクリックすると反応する(周りのクリックには反応しない)
- えさをあげると寄ってきて食べる(ボタン・右クリック・Alt+Shift+F)
- 設定画面の言語を選べる(日本語・English・한국어・简体中文・Español。標準は自動)
- 入力欄やパスワードの近くには行かない。ページの文字や入力内容を外部に送らない
- スマホ幅・拡大縮小・ウィンドウの大きさの変更に合わせて動く。動きを減らす設定に従い、見ていないタブでは止まる

---

## 主な画面

- `ページで暮らす` : ページの上で歩き、えさを食べます

<kbd><img width="830" alt="ページで暮らす" src="store/images/ja/shot1-hero.png" /></kbd>
</br></br>

- `3種類の生き物` : いもむし・かたつむり・てんとうむしから選べます

<kbd><img width="830" alt="3種類の生き物" src="store/images/ja/shot2-species.png" /></kbd>
</br></br>

- `設定画面` : 生き物・色・大きさ・言語を選びます。えさ、有料版の購入もここから

<kbd><img width="830" alt="設定画面" src="store/images/ja/shot3-settings.png" /></kbd>
</br></br>

- `天井から落ちる` : 落ちて、背中でもがき、起き上がります

<kbd><img width="830" alt="天井から落ちる" src="store/images/ja/shot4-fall.png" /></kbd>
</br></br>

- `有料版` : 色は5色、大きさは小・中・大

<kbd><img width="830" alt="有料版の色と大きさ" src="store/images/ja/shot5-paid.png" /></kbd>
</br></br>

- `iPhone(Safari と同じ WebKit)` : スマホでは画面に合った大きさで歩きます(左から いもむし・かたつむり・てんとうむし)

<kbd><img width="200" alt="iPhone いもむし" src="docs/images/iphone-caterpillar.png" /></kbd> <kbd><img width="200" alt="iPhone かたつむり" src="docs/images/iphone-snail.png" /></kbd> <kbd><img width="200" alt="iPhone てんとうむし" src="docs/images/iphone-ladybug.png" /></kbd>
</br></br>

画像は `node scripts/build.mjs` のあと `node scripts/store-shots.mjs`(パソコン)と `node scripts/shots.mjs`(iPhone)で、実際の拡張から撮り直せます。

---

## 使用技術
TypeScript / Chrome 拡張(Manifest V3)/ Safari Web Extension / Canvas / esbuild / Cloudflare Workers・D1 / Stripe / Playwright / GitHub Actions

## 開発者向け
動かし方・検証・資料の一覧は [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)、引き継ぎは [docs/HANDOFF.md](docs/HANDOFF.md) を見てください。
