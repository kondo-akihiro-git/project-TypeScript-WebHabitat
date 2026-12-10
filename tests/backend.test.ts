import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import worker, { genKey, verifyStripeSignature, signEntitlement, sha256Hex } from '../backend/worker';
import { verifyToken, payloadOf } from '../src/licensing/license';

const b = (u: ArrayBuffer) => Buffer.from(u).toString('base64');
async function hmac(secret: string, msg: string) {
  const k = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Buffer.from(await webcrypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg))).toString('hex');
}
// tiny in-memory D1 stand-in
function fakeDB() {
  const lic: any[] = [], act: any[] = [];
  return { lic, act, prepare(sql: string) { return { bind: (...v: any[]) => ({
    first: async () => {
      if (sql.includes('FROM licenses WHERE session_id')) return lic.find(l => l.session_id === v[0]) ?? null;
      if (sql.includes('FROM licenses WHERE license_key')) return lic.find(l => l.license_key === v[0]) ?? null;
      if (sql.includes('FROM activations WHERE license_key = ? AND')) return act.find(a => a.k === v[0] && a.i === v[1]) ? { x: 1 } : null;
      if (sql.includes('COUNT')) return { n: act.filter(a => a.k === v[0]).length };
    },
    run: async () => {
      if (sql.startsWith('INSERT OR IGNORE INTO licenses') && !lic.find(l => l.session_id === v[0])) lic.push({ session_id: v[0], license_key: v[1], payment_intent: v[2], status: 'active' });
      if (sql.startsWith('INSERT INTO activations')) act.push({ k: v[0], i: v[1] });
      if (sql.startsWith('UPDATE licenses')) lic.filter(l => l.payment_intent === v[0]).forEach(l => l.status = 'revoked');
    } }) }; } };
}

test('license keys are well-formed and unique', () => {
  const s = new Set(Array.from({ length: 500 }, genKey));
  assert.equal(s.size, 500);
  for (const k of s) assert.match(k, /^WH-[A-Z2-9]{5}(-[A-Z2-9]{5}){3}$/);
});

test('stripe signature: valid, tampered, stale', async () => {
  const body = '{"a":1}', t = Math.floor(Date.now() / 1000);
  const v1 = await hmac('whsec_x', `${t}.${body}`);
  assert.equal(await verifyStripeSignature(body, `t=${t},v1=${v1}`, 'whsec_x'), true);
  assert.equal(await verifyStripeSignature(body + ' ', `t=${t},v1=${v1}`, 'whsec_x'), false);
  assert.equal(await verifyStripeSignature(body, `t=${t - 4000},v1=${await hmac('whsec_x', `${t - 4000}.${body}`)}`, 'whsec_x'), false);
  assert.equal(await verifyStripeSignature(body, null, 'whsec_x'), false);
});

test('webhook issues exactly one license per session; verify signs; refund revokes; activation limit', async () => {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']) as CryptoKeyPair;
  const priv = b(await webcrypto.subtle.exportKey('pkcs8', kp.privateKey)), pub = b(await webcrypto.subtle.exportKey('raw', kp.publicKey));
  const DB = fakeDB();
  const env: any = { DB, STRIPE_WEBHOOK_SECRET: 'whsec_x', STRIPE_SECRET_KEY: 'sk', ED25519_PRIVATE_PKCS8_B64: priv, MAX_ACTIVATIONS: '2', SITE_URL: 'https://x', PRICE_JPY: '780' };
  const hook = async (ev: any, good = true) => {
    const body = JSON.stringify(ev), t = Math.floor(Date.now() / 1000);
    return worker.fetch(new Request('https://api/stripe/webhook', { method: 'POST', body, headers: { 'stripe-signature': `t=${t},v1=${await hmac(good ? 'whsec_x' : 'bad', `${t}.${body}`)}` } }), env);
  };
  const paid = { type: 'checkout.session.completed', data: { object: { id: 'cs_1', payment_status: 'paid', payment_intent: 'pi_1' } } };
  assert.equal((await hook(paid, false)).status, 400);
  assert.equal(DB.lic.length, 0);
  assert.equal((await hook({ ...paid, data: { object: { ...paid.data.object, payment_status: 'unpaid' } } })).status, 200);
  assert.equal(DB.lic.length, 0);
  await hook(paid); await hook(paid);
  assert.equal(DB.lic.length, 1);
  const key = DB.lic[0].license_key;
  const verify = (installId: string, k = key) => worker.fetch(new Request('https://api/license/verify', { method: 'POST', body: JSON.stringify({ key: k, installId }) }), env).then(r => r.json()) as Promise<any>;
  const r1 = await verify('inst-a');
  assert.equal(r1.valid, true);
  assert.equal(await verifyToken(pub, payloadOf(await sha256Hex(key), 'inst-a', r1.exp), r1.sig), true);
  assert.equal(await verifyToken(pub, payloadOf(await sha256Hex(key), 'inst-b', r1.exp), r1.sig), false, 'token is bound to the install');
  assert.equal((await verify('inst-b')).valid, true);
  assert.equal((await verify('inst-c')).error, 'limit');
  assert.equal((await verify('inst-a')).valid, true, 'existing install still re-verifies at the limit');
  assert.equal((await verify('inst-a', 'WH-AAAAA-AAAAA-AAAAA-AAAAA')).valid, false);
  await hook({ type: 'charge.refunded', data: { object: { payment_intent: 'pi_1' } } });
  assert.equal((await verify('inst-a')).valid, false);
});
