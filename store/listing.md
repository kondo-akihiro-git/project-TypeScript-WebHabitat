# Chrome ウェブストア 掲載情報(v0.4.0)
ストアの既定言語は英語。下の「英語」を既定の掲載、「日本語」を日本語の掲載に貼る。審査待ち中は編集できないため、反映は審査後。

## 日本語

### 名前
いもむし

### 概要(132字以内)
ページの上で暮らす、ちいさないもむし・かたつむり・てんとうむし。文字や枠のふちをのんびり歩き、えさを食べ、ときどき天井から落ちてもがきます。ページ内容は収集しません。

### 説明
開いているページの見出し・文章・カード・画像のふちを足場にして、小さな生き物が暮らします。

- 生き物を3種類から選べます:いもむし・かたつむり・てんとうむし
- 要素のふちや文字の上を歩きます(何もない空白の上はうろつきません)。段差は糸でおりてきます
- ときどき天井から落ちて、背中でもがいてから起き上がります
- 生き物をクリックすると反応します(周りのクリックには反応せず、ページ操作のじゃまをしません)
- 右クリックで、ここにえさを置けます。生き物が近い方から食べに来ます
- 設定画面の言語を、日本語・English・한국어・简体中文・Español から選べます(標準は自動)
- 入力欄・動画・フォーム操作の上には乗りません。動きを減らす設定(prefers-reduced-motion)に従い、見ていないタブでは止まります

有料版(480円・買い切り・外部決済)
- 大きさ(小・中・大)と色(5色)を選べます
- 隠れる・のぞく・調べる などの動きが増えます
- ニュース・ショッピング・Googleフォームのページ向けのふるまい

### プライバシー(データ利用の申告)
- 収集するデータ: なし(ページの文字・入力・閲覧履歴を収集・送信しません)
- 通信先: ライセンス確認APIのみ(ライセンスキーのハッシュと端末ごとのランダムID)
- 権限の理由: storage=設定保存 / activeTab・scripting=押したタブで生き物を表示 / optional host permissions=スイッチをオンにしたとき、すべてのサイトで生き物を表示 / contextMenus=えさの右クリックメニュー / alarms=ライセンスの定期確認

## English

### Name
Little Caterpillar

### Summary (up to 132 characters)
A tiny caterpillar, snail or ladybug lives on your pages: it strolls, eats and sometimes falls from the ceiling. No data collected.

### Description
A small creature lives on the pages you open, using the edges of headings, text, cards and images as its ground.

- Pick from 3 creatures: caterpillar, snail or ladybug
- It walks along element edges and text (never wandering over empty space) and lowers itself on a thread at drops
- Now and then it falls from the ceiling, struggles on its back, then gets up again
- Click the creature and it reacts. Clicks around it are ignored, so it never gets in your way
- Right-click to place food here; the creature comes to eat the nearest piece
- Choose the settings language: 日本語, English, 한국어, 简体中文 or Español (default: automatic)
- It stays off inputs, videos and forms, follows prefers-reduced-motion, and stops in tabs you are not viewing

Paid version (480 JPY, one-time purchase, paid outside the store)
- Choose the size (small, medium, large) and color (5 colors)
- More moves: hiding, peeking, looking around
- Behaviors for news, shopping and Google Forms pages

### Privacy (data usage disclosure)
- Data collected: none (page text, input and browsing history are never collected or sent)
- Network: the license-check API only (a hash of the license key and a random per-device ID)
- Permission reasons: storage = save settings / activeTab, scripting = show the creature in the tab you pressed / optional host permissions = show it on all sites when you turn the switch on / contextMenus = the right-click food menu / alarms = periodic license check

## 画像と キャプション案
撮影: `node scripts/build.mjs && node scripts/store-shots.mjs`(実拡張・Playwright。`store/demo/page.html` のデモページで撮る)。出力は `store/images/ja/` と `store/images/en/`。スクリーンショットは1280x800の5枚、小プロモ440x280、大プロモ1400x560。ストアの既定は英語なので、英語の掲載には `en/`、日本語の掲載には `ja/` を使う。

| 画像 | 見せたいこと | 日本語キャプション | English caption |
|---|---|---|---|
| shot1-hero | ページの上で暮らし、えさを食べる | ウェブページが、ちいさな生き物のすみかに | Your web page becomes a tiny creature’s home |
| shot2-species | 3種類から選べる | 3種類の生き物から選べます | Choose from 3 creatures |
| shot3-settings | 設定(生き物・色・大きさ・言語) | 設定はかんたん | Settings made simple |
| shot4-fall | 天井から落ちて起き上がる | 天井から落ちて、もがいて、起き上がる | It falls from the ceiling, struggles, gets up |
| shot5-paid | 有料版の色5色・大きさ3段階 | 色は5色、大きさは小・中・大 | 5 colors, 3 sizes |

## 素材
- スクリーンショット 1280x800: `store/images/{ja,en}/shot1-hero.png` 〜 `shot5-paid.png`
- 小さいプロモ画像 440x280: `store/images/{ja,en}/promo-440x280.png`
- 大プロモ画像 1400x560: `store/images/{ja,en}/promo-1400x560.png`
- アイコン 128x128: `extension/icons/128.png`(zipに同梱)
