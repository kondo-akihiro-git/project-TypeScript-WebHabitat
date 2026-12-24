# 他プロジェクト(kanji-warikan 割り勘)を壊さないための運用ルール
- 本リポジトリは割り勘とは別のGitHubリポジトリ・別のCloudflareリソースで運用する（Worker名 web-habitat-api / D1 web-habitat / Pages不使用または別プロジェクト名）。
- kanji-warikan の wrangler.toml・workflow・シークレット・D1には一切触れない。`wrangler` 実行時は必ず本ディレクトリで、`--name`/DB名を確認する。
- Cloudflare無料枠(Workers 10万req/日・D1)は同一アカウントで共有される。割り勘のサービス停止を避けるため、本APIは軽量(ライセンス確認は起動時と30日毎)に保ち、本番投入前に使用量を確認する。別Cloudflareアカウントの利用が最も安全。
- GitHub Actionsは本リポジトリ専用。割り勘のシークレットを流用しない。
- 例外(持ち主の依頼、2026-12-24): 毎週金曜9時の週次メールのため、割り勘側が D1 `web-habitat` を**読むだけ**で参照する(割り勘側の `functions/_lib/habitat.ts`、接続名 HABITAT_DB)。使う列は `licenses` の session_id・license_key・status・created_at(ミリ秒)と `activations` の license_key・created_at。列名や単位を変えるとき・DBを作り直すときは、割り勘側も直す。直し忘れても割り勘の本体は止まらない。列名の変更ならメールの欄が「取得できませんでした」になるが、時刻の単位や値(`cs_live_`・`revoked`)の変更は、誤った件数のまま届くので特に注意する。
