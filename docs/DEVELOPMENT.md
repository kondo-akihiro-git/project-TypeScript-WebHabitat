# 開発ガイド

## 動かし方(macOS / Ubuntu 共通、Node 20 以上)
```bash
npm install
npm run build      # extension/ に拡張を作る(build-test/ は検証用)
npm test           # 単体テスト
npm run zip        # release/web-habitat.zip(ストア提出用)
```
Chrome で試す: `chrome://extensions` → デベロッパーモード → 「パッケージ化されていない拡張機能を読み込む」→ `extension/` を選ぶ。

## 画面検証(本物のブラウザ)
```bash
npx playwright-core install chromium webkit
SITES=tests/sites-fixtures.txt node scripts/e2e500.mjs chromium 2       # パソコン
SITES=tests/sites-fixtures.txt node scripts/e2e500.mjs mobile 2         # スマホ(Android相当)
SITES=tests/sites-fixtures.txt node scripts/e2e500.mjs webkit-iphone 2  # iPhone(Safariと同じエンジン)
node scripts/report.mjs tests/results/*.jsonl
```
- 固定ページ(`tests/fixtures/`)は CI の必須検証と同じ。実在サイトは `tests/sites-ci.txt`(8件)・`tests/sites.txt`(約600件)。
- 他のブラウザ: `node scripts/e2e500.mjs edge` など(`brave` `opera` `operagx` `vivaldi` `arc` `yandex` `whale` `comet` `dia` `ecosia` ほか。macOS の /Applications にあるもの)。
- Safari(iPhone): `sh scripts/safari.sh` で Xcode プロジェクトを作り、シミュレーターで実行。
- README の画像: `node scripts/shots.mjs`(`docs/images/` を撮り直す)。

## CI/CD(GitHub Actions)
- `ci.yml`: PR と main への push。`unit`(テスト・zip)と `e2e`(固定ページ×3環境)が必須。`live-sites`(実在サイト)は参考情報で、失敗しても CI は失敗にならない。毎週月曜3時(日本時間)にも実行。
- `release.yml`: `v*` タグの push で zip を作り GitHub Release に添付。API(Cloudflare Worker)は `CLOUDFLARE_API_TOKEN` が登録されたときだけデプロイ。

## ブランチ運用
イシュー → `種類/番号-内容` ブランチ → PR(`Closes #番号`)→ AIレビュー → CI 成功 → main へマージ。

## 構成
| 場所 | 内容 |
|---|---|
| `src/content/` | ページに入る本体(2枚の透明キャンバス・クリックは素通し) |
| `src/world/` | ページの要素を「足場」にする地形づくり・経路 |
| `src/creature/` | 動き(這う・糸で降りる・端に隠れる・文字を避ける) |
| `src/species/` | 生き物の種類(今はいもむし。追加できる) |
| `src/renderer/` | 描画 |
| `src/popup/` | 設定画面 |
| `src/licensing/` `backend/` | 有料版のライセンス(Cloudflare Worker + D1 + Stripe) |
| `site/` | 紹介・プライバシー・規約・サポートのページ |
| `store/` | ストア掲載文 |

## 資料
- 引き継ぎ: [HANDOFF.md](HANDOFF.md) / 公開までの手順(持ち主の作業): [RELEASE.md](RELEASE.md) / 他プロジェクトを壊さない約束: [SAFETY.md](SAFETY.md)
