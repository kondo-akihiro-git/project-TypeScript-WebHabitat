# 他プロジェクト(kanji-warikan 割り勘)を壊さないための運用ルール
- 本リポジトリは割り勘とは別のGitHubリポジトリ・別のCloudflareリソースで運用する（Worker名 web-habitat-api / D1 web-habitat / Pages不使用または別プロジェクト名）。
- kanji-warikan の wrangler.toml・workflow・シークレット・D1には一切触れない。`wrangler` 実行時は必ず本ディレクトリで、`--name`/DB名を確認する。
- Cloudflare無料枠(Workers 10万req/日・D1)は同一アカウントで共有される。割り勘のサービス停止を避けるため、本APIは軽量(ライセンス確認は起動時と30日毎)に保ち、本番投入前に使用量を確認する。別Cloudflareアカウントの利用が最も安全。
- GitHub Actionsは本リポジトリ専用。割り勘のシークレットを流用しない。
