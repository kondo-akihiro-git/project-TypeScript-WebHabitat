# Web Habitat — 公開までの残作業
1. `node scripts/gen-keys.mjs` → 公開鍵を src/licensing/license.ts、秘密鍵を `wrangler secret put ED25519_PRIVATE_PKCS8_B64`
2. Cloudflare: `wrangler d1 create web-habitat` → wrangler.toml の database_id 更新 → `wrangler d1 execute web-habitat --file=backend/schema.sql` → `wrangler deploy`
3. Stripe: 本番キーを `wrangler secret put STRIPE_SECRET_KEY`、Webhook(checkout.session.completed / async_payment_succeeded / charge.refunded)を <API>/stripe/webhook に登録し署名シークレットを STRIPE_WEBHOOK_SECRET へ
4. API_BASE / SITE のダミーURL(*.example)を実URLへ置換し `npm run zip`
5. Chrome ウェブストア開発者登録(有料機能は外部決済の旨を説明欄に記載)→ release/web-habitat.zip を提出
注: 手数料目安 Stripe 日本 3.6% → 780円で約28円、手取り約752円（要・最新料金確認）。
