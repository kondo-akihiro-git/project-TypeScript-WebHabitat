# 引き継ぎ(AI エージェントは最初に読む)

## 現状(2026-12-11 更新)
- 拡張本体は動作する(Chrome 系・Safari(iPhone))。無料版/有料版(480円買い切り)の切り替え、ライセンス API(Cloudflare Worker)、紹介・規約ページまで実装済み。
- **Chrome ウェブストアに v0.3.1 を審査提出済み(審査待ち)**。Cloudflare(Worker `web-habitat-api`・D1・Pages)と Stripe 本番(制限付きキー・Webhook)は稼働中。残りは Safari(Apple Developer)と Edge/Opera のストア([RELEASE.md](RELEASE.md))。
- 進捗は GitHub のイシューで管理: `gh issue list -R kondo-akihiro-git/project-TypeScript-WebHabitat --state all`

## イシュー一覧(作成時)
| 番号 | 内容 | ラベル |
|---|---|---|
| #1 | スマホ(iPhone Safari)で動作確認・設定画面をスマホ幅に | mobile |
| #2 | CI を安定して通す(必須は固定ページ、実在サイトは参考) | ci |
| #3 | AI エージェント共通の指示書と引き継ぎ資料(この文書) | docs |
| #4 | README を画面画像つきで書く | docs |
| #5 | 最初のリリース(GitHub Release に zip) | release |
| #8 | ウィンドウの端に居続けてページに戻らない | behavior |
| #11 | 画面外の時間を実時間で数える(CIで戻らない件の対策) | ci, behavior |
| #14 | 画面の遠く外から糸で降りて戻るまで長い件 | ci, behavior |

状態は `gh issue list --state all` が正。2026-12-11 時点で #1〜#4・#8・#11・#14 は完了、#5(リリース)は本PRのマージ後にタグを付けて完了。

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

- 2026-12-11: PR #6〜#15 をマージ(すべて AI レビュー承認+CI 成功)。CI が時々失敗した原因を2つ直した(画面外の時間を動きの速さで数えていた/画面の遠くから糸で降りていた)。PR #6 に書いた「裏のタブになるのが原因」は誤りだった。**v0.2.0 を GitHub Release に公開**(拡張の manifest が 0.2.0 のため。最初に付けた v0.1.0 は取り消した)。zip 内の URL は仮のままなので、購入はまだ動かない。

- 2026-12-11(続き): Chrome ウェブストアに v0.3.1 を提出(掲載情報・画像・プライバシー・連絡先メール確認まで完了)。Stripe 本番を有効化し、本人確認・2段階認証(SMS)を完了。本番用の制限付きキー(Checkout Sessions 書き込みのみ)と Webhook(`web-habitat-live`)を作り Worker に登録。`/checkout/create` が本番の決済ページを返すこと、署名なしの Webhook が 400 になることを確認。Cartes Bancaires(フランス専用カード網)の一時停止は日本向け商品に無関係なので対応しない。
- 2026-12-11(設定整理): 日本語名を一度「ページの上で暮らすいもむし」にした(のち「いもむし」に短縮)。「表示する場所」を廃止し、スイッチ1つ(オンで全サイト・<all_urls>権限はスイッチ操作で要求)。旧設定(all/sites/disabledHosts)は起動時に除去。chrome.i18n で ja/en/ko/zh_CN/es(`extension/_locales/`、既定 en)。ライセンス欄は「購入済みの方はこちら」+説明、有料版では「有料版です」のみ。ストア掲載文・公式サイトの多言語化は未対応。
- 2026-12-11(名前): 拡張名を短く(ja「いもむし」/en Little Caterpillar/ko 애벌레/zh_CN 毛毛虫/es Oruga)。「ページの上で暮らすいもむし」はサブタイトルに移動。説明の `Alt+Shift+F` 表記は削除(機能は残す)。

## 作業のコツ(AI 向け)
- Chrome ウェブストアのダッシュボードは拡張機能から操作できない。Chrome の「表示 > デベロッパー > Apple Events からの JavaScript を許可」をオンにし、AppleScript の `execute javascript` で操作する(結果はファイル経由で読む)
- Stripe の本人確認メールのリンクは、依頼したタブを開いたまま**別のタブ**で開く(同じタブで開くと「本人確認できませんでした」になる)
- どのアカウントを使うかは iCloud メモで確認する(推測しない・別プロファイルを使わない)
- 秘密鍵・署名シークレットは AI が入力せず、持ち主が `Command + V` で貼り付ける(画面に表示されない)

## 注意(つまずきやすい点)
- `extension/dist/` はビルド結果をコミットしているため、ブランチを main に合わせるとき `content.js` が衝突する。`node scripts/build.mjs` でビルドし直して解決する
- 画面検証の必須ジョブは1ページずつ(`... e2e500.mjs <環境> 1`)・再試行なし。実在サイトは参考(失敗してもCIは失敗にならない)
- GitHub の API が一時的に 502 を返すことがある。`gh pr create` が失敗しても作成されている場合があるので `gh pr list` で確認する

## 次にやること
1. Chrome ウェブストアの審査結果を待つ(通過すれば自動公開)。差し戻しならメールの指摘に対応して再提出
2. 持ち主の作業([RELEASE.md](RELEASE.md)): Apple Developer(iPhone 版)
3. Yandex / Vivaldi / Arc / Dia の手動確認
4. 約600サイトの一括検証を最新版でやり直す(`node scripts/e2e500.mjs chromium 4`)
