# AIエージェント共通ルール
どの PC(macOS / Ubuntu)・どの AI エージェントでも、ここから続きを始められるようにするためのルールです。

1. 最初に [docs/HANDOFF.md](docs/HANDOFF.md)(現状・日付ごとの記録・次にやること)を読み、次に [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) を読む。
2. 進捗は GitHub のイシューで管理する。`gh issue list -R kondo-akihiro-git/project-TypeScript-WebHabitat` で未完了を確認し、作業はイシュー単位で行う。
3. 流れ: イシュー → ブランチ(`種類/番号-内容` 例: `fix/2-stable-ci`)→ PR(本文に `Closes #番号`)→ レビュー担当エージェントのレビューを PR にコメント → CI 成功 → main へマージ。main へ直接 push しない。
4. 変更後は `npm test` と固定ページの画面検証(docs/DEVELOPMENT.md)を実行し、結果を PR に書く。
5. 秘密情報(APIキー・トークン・Stripe キー)をコミット・出力しない。持ち主のアカウントが必要な作業(支払い・ログイン・ストア提出)は AI が行わず、[docs/RELEASE.md](docs/RELEASE.md) に手順として残す。
6. 別プロジェクト(project-Astro-KanjiWarikan)のリポジトリ・Cloudflare 資源・シークレットには触れない([docs/SAFETY.md](docs/SAFETY.md))。
7. ページの入力内容・本文を外部へ送らない。遠隔コードを読み込まない。クリックや入力を邪魔しない。
8. 説明・報告は日本語で書く(コード・コマンド・固有名詞は除く)。不明な情報を捏造しない。
9. 実装を変えたら関連 docs と README を更新し、作業の最後に docs/HANDOFF.md の「日付ごとの記録」「次にやること」を更新する。
10. GitHub Actions の無料枠(月2000分・アカウント全体で共有・超過は停止)を節約する: push する前にローカルで `node scripts/build.mjs`・`node scripts/test.mjs`・固定ページ e2e を通し、push は1つの PR につき原則1回(直しは溜めてまとめて)。文書だけの変更ではCIは回らない。CI の作りを変えるときは、1実行あたりの分数を増やさない。
11. 作業の前に、未完了Issue・プロジェクトを `gh issue list`・`gh project list` で確認する(`gh project list` は `read:project` 権限が要る)。新しい課題は必ずIssueとして起票して溜め、PR本文に `Closes #N` を書いて紐づける。コミットには `Co-Authored-By` を付ける。こうして通常フローで取れるGitHubのAchievements(実績バッジ)を意識して開発する。ただしバッジ目的の水増し(無意味なPRやIssueの量産、レビューなしの強行マージ)はしない。
