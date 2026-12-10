// Cloudflare Worker + D1. Secrets (wrangler secret put): STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, ED25519_PRIVATE_PKCS8_B64
export interface Env {
  DB: { prepare(sql: string): { bind(...v: unknown[]): any } };
  STRIPE_SECRET_KEY: string; STRIPE_WEBHOOK_SECRET: string; ED25519_PRIVATE_PKCS8_B64: string;
  SITE_URL: string; PRICE_JPY: string; MAX_ACTIVATIONS: string;
}
const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map(x => x.toString(16).padStart(2, '0')).join('');
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export async function sha256Hex(s: string) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(s))); }

export function genKey(): string {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 symbols → 5 bits each, no bias
  const r = crypto.getRandomValues(new Uint8Array(20));
  const s = [...r].map(x => A[x & 31]).join('');
  return 'WH-' + s.match(/.{5}/g)!.join('-');
}

export async function verifyStripeSignature(body: string, header: string | null, secret: string, now = Date.now(), tolerance = 300): Promise<boolean> {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(',').map(p => p.split('=') as [string, string]));
  const t = parts['t']; const sigs = header.split(',').filter(p => p.startsWith('v1=')).map(p => p.slice(3));
  if (!t || !sigs.length || Math.abs(now / 1000 - Number(t)) > tolerance) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = hex(await crypto.subtle.sign('HMAC', key, enc.encode(`${t}.${body}`)));
  return sigs.some(s => s.length === mac.length && [...s].reduce((a, c, i) => a | (c.charCodeAt(0) ^ mac.charCodeAt(i)), 0) === 0);
}

export async function signEntitlement(privB64: string, keyHash: string, installId: string, exp: number) {
  const k = await crypto.subtle.importKey('pkcs8', unb64(privB64), { name: 'Ed25519' }, false, ['sign']);
  return b64(new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, k, enc.encode(`${keyHash}.${installId}.${exp}`))));
}

const json = (o: unknown, status = 200, extra: HeadersInit = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...extra } });

async function stripe(env: Env, path: string, body?: URLSearchParams) {
  const r = await fetch('https://api.stripe.com/v1' + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) }, body });
  return r.json() as Promise<any>;
}

async function issue(env: Env, sessionId: string, paymentIntent: string | null): Promise<string> {
  const existing = await env.DB.prepare('SELECT license_key FROM licenses WHERE session_id = ?').bind(sessionId).first();
  if (existing) return existing.license_key;
  const key = genKey();
  await env.DB.prepare('INSERT OR IGNORE INTO licenses (session_id, license_key, payment_intent, status, created_at) VALUES (?, ?, ?, \'active\', ?)').bind(sessionId, key, paymentIntent, Date.now()).run();
  const row = await env.DB.prepare('SELECT license_key FROM licenses WHERE session_id = ?').bind(sessionId).first();
  return row.license_key;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (req.method !== 'POST') return json({ error: 'not_found' }, 404, cors);

    if (url.pathname === '/checkout/create') {
      const p = new URLSearchParams({
        mode: 'payment', 'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'jpy',
        'line_items[0][price_data][unit_amount]': env.PRICE_JPY || '780', 'line_items[0][price_data][product_data][name]': 'Web Habitat 有料版（買い切り）',
        success_url: `${env.SITE_URL}/success.html?session_id={CHECKOUT_SESSION_ID}`, cancel_url: `${env.SITE_URL}/`,
      });
      const s = await stripe(env, '/checkout/sessions', p);
      return s.url ? json({ url: s.url }, 200, cors) : json({ error: 'stripe' }, 502, cors);
    }

    if (url.pathname === '/stripe/webhook') {
      const body = await req.text();
      if (!(await verifyStripeSignature(body, req.headers.get('stripe-signature'), env.STRIPE_WEBHOOK_SECRET))) return json({ error: 'signature' }, 400);
      const ev = JSON.parse(body); const o = ev.data?.object;
      if ((ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded') && o.payment_status === 'paid') await issue(env, o.id, o.payment_intent ?? null);
      if (ev.type === 'charge.refunded' && o.payment_intent) await env.DB.prepare('UPDATE licenses SET status = \'revoked\' WHERE payment_intent = ?').bind(o.payment_intent).run();
      return json({ received: true });
    }

    if (url.pathname === '/license/claim') {
      const { session_id } = await req.json().catch(() => ({})) as any;
      if (typeof session_id !== 'string' || !/^cs_[A-Za-z0-9_]+$/.test(session_id)) return json({ error: 'bad_request' }, 400, cors);
      const s = await stripe(env, `/checkout/sessions/${session_id}`);          // verified server-side, never trusted from the browser
      if (s.payment_status !== 'paid') return json({ error: 'unpaid' }, 402, cors);
      return json({ key: await issue(env, s.id, s.payment_intent ?? null) }, 200, cors);
    }

    if (url.pathname === '/license/verify') {
      const { key, installId } = await req.json().catch(() => ({})) as any;
      if (typeof key !== 'string' || typeof installId !== 'string' || installId.length > 64 || !/^WH-[A-Z2-9]{5}(-[A-Z2-9]{5}){3}$/.test(key)) return json({ valid: false, error: 'invalid' }, 400, cors);
      const lic = await env.DB.prepare('SELECT status FROM licenses WHERE license_key = ?').bind(key).first();
      if (!lic || lic.status !== 'active') return json({ valid: false, error: 'invalid' }, 200, cors);
      const max = Number(env.MAX_ACTIVATIONS || 5);
      const has = await env.DB.prepare('SELECT 1 AS x FROM activations WHERE license_key = ? AND install_id = ?').bind(key, installId).first();
      if (!has) {
        const cnt = await env.DB.prepare('SELECT COUNT(*) AS n FROM activations WHERE license_key = ?').bind(key).first();
        if (cnt.n >= max) return json({ valid: false, error: 'limit' }, 200, cors);
        await env.DB.prepare('INSERT INTO activations (license_key, install_id, created_at) VALUES (?, ?, ?)').bind(key, installId, Date.now()).run();
      }
      const exp = Date.now() + 30 * 24 * 3600 * 1000;
      return json({ valid: true, exp, sig: await signEntitlement(env.ED25519_PRIVATE_PKCS8_B64, await sha256Hex(key), installId, exp) }, 200, cors);
    }
    return json({ error: 'not_found' }, 404, cors);
  },
};
