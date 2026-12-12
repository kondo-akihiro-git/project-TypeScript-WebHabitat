# 公開までの手順

## 自動でできること(AI・CI が行う)
- main に入った変更の `package.json` の version が新しい(同名のタグがまだない)と、自動でテスト→GitHub Release(zip)→Chrome ウェブストアへ提出→Worker デプロイを行う(`.github/workflows/release.yml`)。リリースしたいときは version を上げる。
- ストア提出には Secrets の `CWS_CLIENT_ID` / `CWS_CLIENT_SECRET` / `CWS_REFRESH_TOKEN` が必要(未登録ならスキップ)。審査は Google が行い、通過後に公開される。
- `CLOUDFLARE_API_TOKEN` が GitHub の Secrets に登録されていれば、ライセンス API(Worker `web-habitat-api`)も自動でデプロイされる。未登録の間はスキップ。

## 完了済み(2026-12-11)
- Chrome ウェブストア: v0.3.1 を審査提出済み(審査待ち)
- Cloudflare(Worker・D1・Pages)・ライセンス鍵・Stripe 本番(制限付きキー・Webhook)・URL の差し替え

## 残りの作業(アカウント・支払い・規約への同意が必要なため持ち主が行う)
- 下の 2(Edge / Opera)と 7(Safari)。1・3〜6 は完了済み(手順は再構築の参考)
1. **Chrome ウェブストア**: デベロッパー登録(登録料あり・金額は登録画面で確認)→ GitHub Release の zip を提出。掲載文は `store/listing.md`。有料機能は外部決済である旨を説明欄に書く。
2. **Edge アドオン / Opera アドオン**: 各ストアに同じ zip を提出(Edge は Chrome 版がそのまま使える)。
3. **Cloudflare**(割り勘と別アカウント推奨): `wrangler login` → `cd backend` → `wrangler d1 create web-habitat` → 出てきた database_id を `backend/wrangler.toml` に書く → `wrangler d1 execute web-habitat --remote --file=schema.sql` → API トークンを作り GitHub の Secrets に `CLOUDFLARE_API_TOKEN` として登録。
4. **ライセンス鍵**: `node scripts/gen-keys.mjs` → 公開鍵を `src/licensing/license.ts`、秘密鍵を `cd backend && wrangler secret put ED25519_PRIVATE_PKCS8_B64`。
5. **Stripe**: 本番キーを `cd backend && wrangler secret put STRIPE_SECRET_KEY`。Webhook(checkout.session.completed / checkout.session.async_payment_succeeded / charge.refunded)を `<API の URL>/stripe/webhook` に登録し、署名シークレットを `cd backend && wrangler secret put STRIPE_WEBHOOK_SECRET`。
6. **URL の差し替え**: `API_BASE` / `SITE` のダミー URL(`*.example`)を実際の URL に置き換えて PR → マージ → タグで再リリース。
7. **iPhone / Mac の Safari**: Apple Developer Program(年額)に登録 → `sh scripts/safari.sh` → Xcode で署名して App Store Connect に提出。

## 価格
480円買い切り。Stripe 日本の手数料は約3.6%(要・最新料金確認)で、手取りは約460円。

## 自動リリースの Secrets(2026-12-11 登録済み)
- `CWS_CLIENT_ID` / `CWS_CLIENT_SECRET` / `CWS_REFRESH_TOKEN`: Chrome ウェブストア API(Google Cloud プロジェクト web-habitat-release、OAuth は本番公開済み)
- `CLOUDFLARE_API_TOKEN`: Workers Scripts 編集のみ(名前 web-habitat-github-deploy)
- 注意: ストアが審査中の間にバージョンを上げると、アップロードが拒否される。審査結果が出てから上げる。

## ストア更新(v0.4.0)のチェックリスト
状態: 「変更」=v0.4.0で貼り替える/差し替える、「不要」=そのまま。反映は審査後(審査中は掲載情報を編集できない)。貼る文面は `store/listing.md`。

| タブ | 項目 | 状態 | 内容 |
|---|---|---|---|
| ストアの掲載情報 | 名前(言語ごと) | 変更 | 日本語「いもむし」/英語「Little Caterpillar」(manifestの `extName` と同じ。旧名 Web Habitat は残さない) |
| | 概要(132字以内) | 変更 | listing.md の日英「概要」 |
| | 説明 | 変更 | listing.md の日英「説明」 |
| | カテゴリ | 不要 | 現在の設定のまま(娯楽/仕事効率化のどちらかなら変えない) |
| | 言語 | 変更 | 英語(既定)と日本語の2言語で掲載。他言語は英語表示 |
| | アイコン | 不要 | 拡張のzipの `icons/128.png`(新アイコン)が自動で使われる |
| | スクリーンショット | 変更 | `store/images/en/shot1〜5`(日本語の掲載には `ja/`)。旧画像は全て削除して置き換え |
| | 小さいプロモ画像 | 変更 | `promo-440x280.png`(必須) |
| | 大プロモ画像 | 変更(任意) | `promo-1400x560.png` |
| | ホームページURL | 変更 | https://web-habitat.pages.dev(トップを新名に更新済み。サイトのデプロイ後に確認) |
| | サポートURL | 不要 | https://web-habitat.pages.dev/support.html |
| プライバシー | 単一の目的 | 変更 | 下の文面 |
| | 権限の理由(storage / activeTab / scripting / alarms / contextMenus / host権限) | 不要 | 権限は0.3.1と同じ。説明の語を「いもむし」→「生き物」に直すとよい(listing.md の日本語「権限の理由」) |
| | リモートコード | 不要 | 「いいえ、リモートコードは使っていません」のまま |
| | データ利用の申告 | 不要 | 通信は0.3.1と同じ(ライセンスAPIのみ)。収集データは「なし」のまま。3つの認証チェックも同じ |
| | プライバシーポリシーURL | 不要 | https://web-habitat.pages.dev/privacy.html |
| 配布 | 公開範囲・地域 | 不要 | 一般公開・全地域のまま |
| | 有料表示・テスト手順 | 不要 | 無料(拡張内の外部決済)のまま。テスト手順は「不要」のまま。有料版の確認に鍵が要る場合のみ、審査用の説明に書く |

単一の目的(日本語): ウェブページの上に、ちいさな生き物(いもむし・かたつむり・てんとうむし)を住まわせて、ブラウジングを楽しくする。
Single purpose (English): Let a tiny creature (caterpillar, snail or ladybug) live on the web pages you open, for a little fun while browsing.

### 審査後にストアへ入れる手順(ユーザーが行う)
前提: Chrome(ストア用のGoogleアカウント。iCloudメモ参照)で https://chromewebstore.google.com/devconsole を開く。画像は `store/images/` の中。
1. 一覧の「いもむし」(旧 Web Habitat)をクリックする。左メニューに「ストアの掲載情報」「プライバシー」「配布」が出る。
2. 「ストアの掲載情報」を開く。画面上部の言語セレクトで「英語」を選ぶ。
3. 「説明」欄に listing.md の英語「Description」を貼る。「概要」欄に英語「Summary」を貼る。
4. 「グラフィック アセット」の「スクリーンショット」の既存画像を全部削除し、`store/images/en/shot1-hero.png` 〜 `shot5-paid.png` の5枚を順にアップロードする。
5. 「小さいプロモ画像」に `en/promo-440x280.png`、「マーキー プロモ画像」に `en/promo-1400x560.png` をアップロードする。
6. 言語セレクトで「日本語」を選び(無ければ「言語を追加」→日本語)、名前に「いもむし」、概要・説明に listing.md の日本語を貼り、画像は `ja/` の同名ファイルを入れる。
7. 「ホームページURL」に https://web-habitat.pages.dev 、「サポートURL」に https://web-habitat.pages.dev/support.html を入力する。
8. 左メニュー「プライバシー」を開く。「単一の目的」に上の文面(日英)を貼る。権限の理由欄は変更不要。以前の文面に「いもむし」と書いてあれば「生き物」に直す(任意)。
9. 画面右上の「下書きを保存」を押し、エラー表示が出ないのを確認する。
10. 「審査のために送信」を押す。上部に「審査中」と出れば成功。(版0.4.0の審査が済んでから行う)
