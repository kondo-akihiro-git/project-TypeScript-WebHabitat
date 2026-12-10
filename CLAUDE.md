# Claude Code向け
共通ルールは @AGENTS.md。補足:
- 回答は簡潔に、日本語で(途中経過の一言も)。
- Node 20 以上。画面検証には `npx playwright-core install chromium webkit` が必要。
- レビューは「レビュー担当」のサブエージェントに `gh pr diff` を読ませ、日本語で PR にコメントさせる。
