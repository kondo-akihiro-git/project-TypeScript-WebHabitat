// Chrome ウェブストアへ zip をアップロードする(審査には提出しない)(Chrome Web Store API v1.1)。
// 必要な環境変数: CWS_CLIENT_ID / CWS_CLIENT_SECRET / CWS_REFRESH_TOKEN / CWS_ITEM_ID
// 使い方: node scripts/publish-store.mjs release/web-habitat.zip
import { readFileSync } from 'node:fs';

const { CWS_CLIENT_ID, CWS_CLIENT_SECRET, CWS_REFRESH_TOKEN, CWS_ITEM_ID } = process.env;
if (!CWS_CLIENT_ID || !CWS_CLIENT_SECRET || !CWS_REFRESH_TOKEN || !CWS_ITEM_ID) {
  console.log('Chrome ウェブストアの認証情報が未登録のためスキップします');
  process.exit(0);
}
const zip = readFileSync(process.argv[2] ?? 'release/web-habitat.zip');

const tok = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ client_id: CWS_CLIENT_ID, client_secret: CWS_CLIENT_SECRET, refresh_token: CWS_REFRESH_TOKEN, grant_type: 'refresh_token' }),
}).then(r => r.json());
if (!tok.access_token) { console.error('アクセストークンを取得できません:', tok.error, tok.error_description ?? ''); process.exit(1); }
const h = { authorization: `Bearer ${tok.access_token}`, 'x-goog-api-version': '2' };

const up = await fetch(`https://www.googleapis.com/upload/chromewebstore/v1.1/items/${CWS_ITEM_ID}`, { method: 'PUT', headers: h, body: zip }).then(r => r.json());
console.log('upload:', up.uploadState, JSON.stringify(up.itemError ?? []));
if (up.uploadState !== 'SUCCESS') console.log('upload response:', JSON.stringify(up).slice(0, 800));
if (up.uploadState !== 'SUCCESS') { console.error('アップロードに失敗しました'); process.exit(1); }

// 審査への提出(送信)は持ち主がダッシュボードで行う
