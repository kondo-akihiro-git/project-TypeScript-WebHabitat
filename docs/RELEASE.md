# 公開までの手順

## 自動でできること(AI・CI が行う)
- main に入った変更の `package.json` の version が新しい(同名のタグがまだない)と、自動でテスト→GitHub Release(zip)→Chrome ウェブストアへアップロード(審査への送信は持ち主がダッシュボードで行う)→Worker デプロイを行う(`.github/workflows/release.yml`)。リリースしたいときは version を上げる。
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

## ストア更新(v0.5.0)の手順(持ち主が行う)
画像と貼り付け文は、`release/提出/`(git管理外の手元フォルダ)に順番どおり入っている。無い場合は `store/listing.md` と `store/images/` を使う。zipのアップロード後、掲載情報を差し替えて送信する。

1. Chrome(公開用アカウント)で https://chrome.google.com/webstore/devconsole を開き、一覧の拡張(旧名 Little Caterpillar / Web Habitat)をクリックする。
2. 左「パッケージ」→「新しいパッケージをアップロード」で `1_拡張.zip` を選ぶ。版が 0.5.0 と表示されれば成功。
3. 左「ストアの掲載情報」→ 言語を選び、「説明」を `2_説明/` の同じ言語の文で置き換える。スクリーンショットは古いものを全部消し、`3_画像/言語/` の shot1〜5 を順に入れる。5言語くり返す。
4. 同じ画面の「小さいプロモ画像」「マーキー プロモ画像」に `3_画像/プロモ/` の2枚を入れる。
5. 左「プライバシー」→「単一の目的」を `4_単一の目的.txt` の文に置き換える。
6. 右上「下書きを保存」→「審査のために送信」。「審査中」と出れば成功。
