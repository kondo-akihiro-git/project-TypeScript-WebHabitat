// Client-side licensing. Payment data never touches the extension: it only holds a license key
// and a server-signed (Ed25519) entitlement token that is re-verified with the embedded public key.
export const API_BASE = 'https://api.web-habitat.example';          // TODO: set to the deployed Worker URL
export const PUBLIC_KEY_B64 = 'REPLACE_WITH_ED25519_PUBLIC_KEY_RAW_BASE64'; // TODO: from `scripts/gen-keys.mjs`
export const GRACE_MS = 14 * 24 * 3600 * 1000;                       // offline grace after expiry

export interface Entitlement { valid: boolean; key?: string; exp?: number; token?: string; checkedAt?: number }
const b64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

export async function verifyToken(pubB64: string, payload: string, sigB64: string): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey('raw', b64(pubB64), { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'Ed25519' }, key, b64(sigB64), new TextEncoder().encode(payload));
  } catch { return false; }
}
export const payloadOf = (keyHash: string, installId: string, exp: number) => `${keyHash}.${installId}.${exp}`;

export async function sha256Hex(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join('');
}

export async function installId(): Promise<string> {
  const st = await chrome.storage.local.get('installId');
  if (st.installId) return st.installId;
  const id = crypto.randomUUID(); await chrome.storage.local.set({ installId: id }); return id;
}

/** Ask the server to verify a key, then store a signed entitlement. */
export async function activate(key: string, pub = PUBLIC_KEY_B64): Promise<{ ok: boolean; error?: string }> {
  key = key.trim().toUpperCase();
  if (!/^WH-[A-Z2-9]{5}(-[A-Z2-9]{5}){3}$/.test(key)) return { ok: false, error: 'format' };
  const id = await installId();
  let res: Response;
  try { res = await fetch(`${API_BASE}/license/verify`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key, installId: id }) }); }
  catch { return { ok: false, error: 'network' }; }
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.valid) return { ok: false, error: j.error || 'invalid' };
  const keyHash = await sha256Hex(key);
  if (!(await verifyToken(pub, payloadOf(keyHash, id, j.exp), j.sig))) return { ok: false, error: 'signature' };
  const ent: Entitlement = { valid: true, key, exp: j.exp, token: j.sig, checkedAt: Date.now() };
  await chrome.storage.local.set({ entitlement: ent });
  return { ok: true };
}

/** Re-check the stored entitlement locally; refresh from server when near expiry. */
export async function refresh(pub = PUBLIC_KEY_B64) {
  const { entitlement } = await chrome.storage.local.get('entitlement') as { entitlement?: Entitlement };
  if (!entitlement?.key) return;
  const id = await installId();
  const sigOk = await verifyToken(pub, payloadOf(await sha256Hex(entitlement.key), id, entitlement.exp!), entitlement.token!);
  const now = Date.now();
  if (!sigOk) { await chrome.storage.local.set({ entitlement: { valid: false } }); return; }
  if (now > entitlement.exp! - 3 * 24 * 3600 * 1000) {
    const r = await activate(entitlement.key, pub);
    if (!r.ok && r.error !== 'network' && r.error !== 'signature') { await chrome.storage.local.set({ entitlement: { valid: false } }); return; }
  }
  const e2 = (await chrome.storage.local.get('entitlement')).entitlement as Entitlement;
  const valid = now < e2.exp! + GRACE_MS;
  if (valid !== e2.valid) await chrome.storage.local.set({ entitlement: { ...e2, valid } });
}
