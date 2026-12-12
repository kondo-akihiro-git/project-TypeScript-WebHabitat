import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeSettings } from '../src/shared/normalize';
import { SPECIES, speciesById } from '../src/species';
import { DEFAULT_SETTINGS } from '../src/shared/types';
import { resolveLang, t, setDict, LANGS, isLang } from '../src/shared/i18n';

// Reproduction of the empty "colour" select: the default colour is "matcha", the ladybug has no "matcha" →
// <select>.value = 'matcha' matches no <option>, so the select showed nothing (same after reopening the popup).
test('repro: the default colour is not in every species list (this is what left the select empty)', () => {
  const ladybug = speciesById('ladybug').palettes.map(p => p.id);
  assert.ok(!ladybug.includes(DEFAULT_SETTINGS.palette));
});
test('normalizeSettings: species × every colour id × size → always a value the lists contain', () => {
  const allPalettes = [...new Set(SPECIES.flatMap(s => s.palettes.map(p => p.id)))];
  for (const sp of [...SPECIES.map(s => s.id), 'gone', '', undefined as any]) for (const pal of [...allPalettes, 'x', '', undefined as any]) for (const size of ['s', 'm', 'l', '', 'xl', undefined as any]) {
    const n = normalizeSettings({ species: sp, palette: pal, size });
    assert.ok(SPECIES.some(s => s.id === n.species), `species ${sp}`);
    assert.ok(speciesById(n.species).palettes.some(p => p.id === n.palette), `${sp}/${pal} → ${n.palette}`);
    assert.ok(['s', 'm', 'l'].includes(n.size), `size ${size}`);
  }
});
test('normalizeSettings: valid values are kept, empty storage gives the defaults, a species change falls to that species first colour', () => {
  assert.deepEqual(normalizeSettings(undefined), DEFAULT_SETTINGS);
  assert.deepEqual(normalizeSettings(null), DEFAULT_SETTINGS);
  const k = normalizeSettings({ species: 'caterpillar', palette: 'sakura', size: 'l' });
  assert.equal(k.palette, 'sakura'); assert.equal(k.size, 'l');
  const l = normalizeSettings({ ...k, species: 'ladybug' });
  assert.equal(l.palette, speciesById('ladybug').palettes.find(p => p.id === 'sakura') ? 'sakura' : speciesById('ladybug').palettes[0].id);
  assert.equal(normalizeSettings({ species: 'ladybug', palette: 'matcha' }).palette, speciesById('ladybug').palettes[0].id);
});
test('language: auto follows the browser (5 languages, else English); explicit choice wins', () => {
  assert.equal(resolveLang('auto', 'ja'), 'ja'); assert.equal(resolveLang('auto', 'ja-JP'), 'ja'); assert.equal(resolveLang('auto', 'ko-KR'), 'ko');
  assert.equal(resolveLang('auto', 'zh-TW'), 'zh_CN'); assert.equal(resolveLang('auto', 'es-419'), 'es'); assert.equal(resolveLang('auto', 'fr'), 'en'); assert.equal(resolveLang('auto', ''), 'en');
  for (const l of LANGS) assert.equal(resolveLang(l, 'ja'), l);
  assert.ok(isLang('auto') && isLang('es') && !isLang('fr') && !isLang(undefined));
  assert.equal(normalizeSettings({ lang: 'fr' as any }).lang, 'auto');
});
test('t(): chosen dictionary first, then the fallback; every language has the language labels', () => {
  setDict({ show: { message: 'X' } }); assert.equal(t('show'), 'X'); assert.equal(t('nope', 'fb'), 'fb'); setDict(null); assert.equal(t('show', 'fb'), 'fb');
  for (const l of LANGS) { const m = JSON.parse(readFileSync(`extension/_locales/${l}/messages.json`, 'utf8')); assert.ok(m.lang.message && m.langAuto.message, l); }
});
test('popup draws only after the language is loaded and from normalised settings; the language select exists', () => {
  const ts = readFileSync('src/popup/popup.ts', 'utf8'), html = readFileSync('src/popup/popup.html', 'utf8');
  assert.ok(ts.indexOf('await loadLang(s.lang)') > 0 && ts.indexOf('await loadLang(s.lang)') < ts.indexOf('await render(); shareUi();'));
  assert.match(ts, /normalizeSettings\(\(await chrome\.storage\.local\.get\('settings'\)\)\.settings\)/);
  assert.match(ts, /if \(my !== seq\) return/);
  assert.match(html, /id="lang"/);
});
