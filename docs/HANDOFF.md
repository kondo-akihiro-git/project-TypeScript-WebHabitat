# 引き継ぎ(AI エージェントは最初に読む)

## 現状(2026-12-10)
- 拡張本体は動作する(Chrome 系・Safari(iPhone))。無料版/有料版(480円買い切り)の切り替え、ライセンス API(Cloudflare Worker)、紹介・規約ページまで実装済み。
- **未公開**。ストア登録・決済・API 公開は持ち主のアカウントが必要([RELEASE.md](RELEASE.md))。
- 進捗は GitHub のイシューで管理: `gh issue list -R kondo-akihiro-git/project-TypeScript-WebHabitat --state all`

## イシュー一覧(作成時)
| 番号 | 内容 | ラベル |
|---|---|---|
| #1 | スマホ(iPhone Safari)で動作確認・設定画面をスマホ幅に | mobile |
| #2 | CI を安定して通す(必須は固定ページ、実在サイトは参考) | ci |
| #3 | AI エージェント共通の指示書と引き継ぎ資料(この文書) | docs |
| #4 | README を画面画像つきで書く | docs |
| #5 | v0.1.0 リリース(GitHub Release に zip) | release |
| #8 | ウィンドウの端に居続けてページに戻らない | behavior |

## ブラウザ別の確認結果(macOS 実機、2026-12-10)
| ブラウザ | 結果 |
|---|---|
| Chrome / Chromium / Edge / Brave / Opera / Opera GX / Whale / Comet / Ungoogled Chromium | 動作 OK |
| Safari(iPhone 17 シミュレーター) | 動作 OK(`docs/images/verify/ios-safari-wikipedia.png`) |
| Helium | 動作するが読み込みが遅い |
| Yandex / Vivaldi | 検証用の自動操作でページ読み込みがタイムアウト(手動確認が必要) |
| Arc | 初回の設定画面が出るため自動検証不可(手動確認が必要) |
| Dia | インストール済み・未検証 |
| Ecosia | インストーラーで利用規約への同意が必要(持ち主の操作) |
| Samsung Internet | macOS 版がない |
| Android の Chrome | 拡張機能そのものに非対応(Google の仕様) |

## 日付ごとの記録
- 2026-12-10: 文字の上に居座らない・端を歩いて隠れる・体が離れない・這う動きを既定に。約600サイト検証の仕組み。iPhone Safari で動作確認。リポジトリ名を `project-TypeScript-WebHabitat` に変更。イシュー→ブランチ→PR→AIレビュー→CI→マージの運用を開始。CI の必須検証を固定ページに変更(実在サイトは毎回表示が変わり失敗通知が続いたため)。

## 次にやること
1. 持ち主の作業([RELEASE.md](RELEASE.md)): Chrome ウェブストア登録・Stripe・Cloudflare(別アカウント推奨)・Apple Developer(iPhone 版)
2. Yandex / Vivaldi / Arc / Dia の手動確認
3. 約600サイトの一括検証を最新版でやり直す(`node scripts/e2e500.mjs chromium 4`)
