# Web Habitat(ウェブ ハビタット)

## アプリ概要

いつも見ている Web ページの上を、**小さないもむしがのんびり歩く**ブラウザ拡張です。  
見出しやカード、画像のふちを足場にして這い、すき間は糸で降り、ウィンドウの端に隠れたり顔を出したりします。  
文字の上に長く居座らず、クリックや入力のじゃまもしません(いもむしは操作を素通しします)。  
基本機能は無料。有料版(480円・買い切り)で、大きさ・色・文字の手前/奥の切り替えができます。

対応: Chrome / Edge / Brave / Opera ほか Chromium 系ブラウザ、Safari(iPhone)  
※ 現在はストア公開前です([公開までの手順](docs/RELEASE.md))。

</br>

主な機能
- ページの要素(見出し・カード・画像・ボタン)を足場にして這う。体は離れず、波打つように進む
- すき間は糸で降りる。ウィンドウの上下左右の端を歩き、端に隠れて顔を出す
- 文字の上にはなるべく乗らない(少し横切るのはOK、居座らない)
- えさをあげると寄ってきて食べる(ボタン・右クリック・Alt+Shift+F)
- スマホ幅・拡大縮小・ウィンドウの大きさの変更に合わせて動く
- 入力欄やパスワードの近くには行かない。ページの文字や入力内容を外部に送らない
- 動きを減らす設定(OS の「視差効果を減らす」)に従い、見ていないタブでは止まる

---

## 主な画面

- `パソコン` : 商品一覧のカードの上を這うところ

<kbd><img width="830" alt="パソコンの画面" src="docs/images/desktop-shop.png" /></kbd>
</br></br>

- `拡大` : 体の節が波打ちながら進みます

<kbd><img width="360" alt="いもむしの拡大" src="docs/images/desktop-shop-zoom.png" /></kbd>
</br></br>

- `記事ページ` : 文字の段落ではなく、見出しや余白を選んで歩きます

<kbd><img width="830" alt="記事ページ" src="docs/images/desktop-article.png" /></kbd>
</br></br>

- `iPhone` : スマホでは画面に合った大きさで歩きます

<kbd><img width="300" alt="iPhoneの画面" src="docs/images/iphone-article.png" /></kbd>
</br></br>

- `iPhone の Safari(実機相当)` : iOS シミュレーターの Safari で Wikipedia を表示したところ

<kbd><img width="300" alt="iPhone Safari" src="docs/images/verify/ios-safari-wikipedia.png" /></kbd>
</br></br>

- `設定画面` : 表示する場所・生き物・大きさ・色・文字との前後、えさ、有料版の購入

<kbd><img width="300" alt="設定画面" src="docs/images/popup.png" /></kbd>
</br></br>

---

## 使用技術
TypeScript / Chrome 拡張(Manifest V3)/ Safari Web Extension / Canvas / esbuild / Cloudflare Workers・D1 / Stripe / Playwright / GitHub Actions

## 開発者向け
動かし方・検証・資料の一覧は [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)、引き継ぎは [docs/HANDOFF.md](docs/HANDOFF.md) を見てください。
