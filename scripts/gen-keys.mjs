// Generates the Ed25519 keypair. Public (raw) goes into src/licensing/license.ts, private into `wrangler secret put ED25519_PRIVATE_PKCS8_B64`.
import { webcrypto as c } from 'node:crypto';
const k = await c.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
const b = u => Buffer.from(u).toString('base64');
console.log('PUBLIC_KEY_B64 =', b(await c.subtle.exportKey('raw', k.publicKey)));
console.log('ED25519_PRIVATE_PKCS8_B64 =', b(await c.subtle.exportKey('pkcs8', k.privateKey)));
