import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const rd = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const langs = readdirSync('extension/_locales');
test('5 locales, same keys as English, no empty text', () => {
  assert.deepEqual([...langs].sort(), ['en', 'es', 'ja', 'ko', 'zh_CN']);
  const base = Object.keys(rd('extension/_locales/en/messages.json')).sort();
  for (const l of langs) {
    const m = rd(`extension/_locales/${l}/messages.json`);
    assert.deepEqual(Object.keys(m).sort(), base, l);
    for (const k of base) assert.ok(m[k].message.trim(), `${l}.${k}`);
  }
});
test('manifest and popup only use keys that exist; default locale is English', () => {
  const mf = JSON.parse(readFileSync('extension/manifest.json', 'utf8')); const keys = new Set(Object.keys(rd('extension/_locales/en/messages.json')));
  assert.equal(mf.default_locale, 'en');
  for (const [, k] of JSON.stringify(mf).matchAll(/__MSG_(\w+)__/g)) assert.ok(keys.has(k), k);
  const html = readFileSync('src/popup/popup.html', 'utf8');
  for (const [, k] of html.matchAll(/data-i18n="(\w+)"/g)) assert.ok(keys.has(k), k);
  assert.ok(!/表示する場所|このサイト/.test(html));
});
test('extName is 45 chars or fewer, description 132 or fewer (store limits)', () => {
  for (const l of langs) { const m = rd(`extension/_locales/${l}/messages.json`); assert.ok(m.extName.message.length <= 45, l); assert.ok(m.extDesc.message.length <= 132, l); }
});
test('admin plan label: used by the popup only through the build flag, and shown with the paid label in every locale', () => {
  const ts = readFileSync('src/popup/popup.ts', 'utf8');
  assert.match(ts, /__OWNER__ \? 'planOwner' : 'planPaid'/);
  assert.ok(!/__OWNER_KEY__/.test(ts), 'the popup must never reference the key');
  for (const l of langs) { const m = rd(`extension/_locales/${l}/messages.json`); assert.notEqual(m.planOwner.message, m.planPaid.message, l); }
  assert.ok(!/\(owner\)/.test(readFileSync('scripts/build.mjs', 'utf8')));
});
