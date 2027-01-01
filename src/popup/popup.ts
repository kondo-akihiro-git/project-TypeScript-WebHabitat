import { DEFAULT_SETTINGS, type Settings } from '../shared/types';
import { activate, API_BASE } from '../licensing/license';
import { t, loadLang, resolveLang, LANGS, LANG_NAMES, LANG_AUTO, type Lang } from '../shared/i18n';
import { normalizeSettings } from '../shared/normalize';
import { SPECIES, speciesById } from '../species';
declare const __OWNER__: boolean; // true only in the local owner build; the key itself is never in the popup bundle
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const SITE = 'https://web-habitat.pages.dev';

// always consistent: no species / colour / size that the lists do not contain (that left the selects empty)
const get = async (): Promise<Settings> => normalizeSettings((await chrome.storage.local.get('settings')).settings);
const save = (s: Settings) => chrome.storage.local.set({ settings: s });

(async () => {
  let s = await get();
  await loadLang(s.lang);   // the chosen language must be loaded before anything is drawn (drawing first left blank labels)
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let url: URL | null = null; try { url = new URL(tab.url!); } catch {}
  const web = !!url && /^https?:$/.test(url.protocol);
  const sp = $<HTMLSelectElement>('species'), lg = $<HTMLSelectElement>('lang');
  const texts = () => {
    document.documentElement.lang = resolveLang(s.lang, chrome.i18n.getUILanguage()).replace('_', '-');
    document.querySelectorAll<HTMLElement>('[data-i18n]').forEach(e => { e.dataset.t0 ??= e.textContent || ''; e.textContent = t(e.dataset.i18n!, e.dataset.t0); });
    // the language picker is the same in every language (a reader of one language must be able to find the others): own-language names + Auto
    lg.innerHTML = `<option value="auto">${LANG_AUTO}</option>` + LANGS.map(c => `<option value="${c}">${LANG_NAMES[c]}</option>`).join('');
  };
  // the words the creature shows on the page follow the chosen language too (the page script cannot read the language files)
  const shareUi = () => chrome.storage.local.set({ ui: { foodWarn: t('foodWarn') } });
  let seq = 0;
  const render = async () => {
    const my = ++seq; const cur = await get(); const ent = (await chrome.storage.local.get('entitlement')).entitlement; const on = await chrome.permissions.contains({ origins: ['<all_urls>'] });
    if (my !== seq) return;   // a newer render started while waiting: draw only the latest, never a stale half
    s = cur; texts();
    const paid = !!ent?.valid;
    // on = the switch is on AND the all-sites permission is granted (old per-site settings from earlier versions are simply ignored)
    ($('enabled') as HTMLInputElement).checked = s.enabled && on;
    $('showLabel').textContent = t('show_' + s.species) || t('show');   // only the creature's word changes (snail / ladybug); the app name stays
    sp.innerHTML = SPECIES.map(x => `<option value="${x.id}">${t('sp_' + x.id, x.name)}</option>`).join(''); sp.value = s.species;
    lg.value = s.lang;
    const pals = speciesById(s.species).palettes;
    $<HTMLSelectElement>('palette').innerHTML = pals.map(p => `<option value="${p.id}">${t('pal_' + p.id, p.name)}</option>`).join('');
    ($('palette') as HTMLSelectElement).value = s.palette; ($('size') as HTMLSelectElement).value = s.size;
    document.querySelectorAll<HTMLElement>('[data-paid]').forEach(e => e.style.display = paid ? 'none' : '');
    document.querySelectorAll<HTMLSelectElement>('[data-paid-input]').forEach(e => e.disabled = !paid);
    $('plan').textContent = paid ? t(__OWNER__ ? 'planOwner' : 'planPaid') : t('planFree'); $('plan').className = 'badge' + (paid ? '' : ' free');
    $('buyBox').style.display = $('buyCard').style.display = paid ? 'none' : 'block'; $('paidNow').style.display = paid ? 'block' : 'none';
  };
  await render(); shareUi();
  // every change is saved normalised (a new species resets the colour to one it has), then drawn again from the saved value
  const bind = (id: keyof Settings) => { $(id as string).onchange = async e => { await save(normalizeSettings({ ...s, [id]: (e.target as HTMLSelectElement).value })); await render(); }; };
  bind('size'); bind('palette'); bind('species');
  lg.onchange = async () => { const lang = lg.value as Lang; await save(normalizeSettings({ ...s, lang })); await loadLang(lang); await render(); shareUi(); chrome.runtime.sendMessage({ type: 'wh-lang' }).catch(() => {}); };
  $('enabled').onchange = async e => {
    // turning it on asks for the all-sites permission here, inside the user's click
    const on = (e.target as HTMLInputElement).checked;
    s.enabled = on ? await chrome.permissions.request({ origins: ['<all_urls>'] }) : false;
    $('msg').textContent = on && !s.enabled ? t('permDenied') : '';
    await save(s); await render();
  };
  $('try').onclick = async () => {
    // on pages the extension cannot run in (new tab, settings, store…) open the built-in practice page instead
    if (!web) { await chrome.tabs.create({ url: chrome.runtime.getURL('dist/demo.html') }); window.close(); return; }
    await chrome.scripting.executeScript({ target: { tabId: tab.id! }, files: ['dist/content.js'] }); window.close();
  };
  $('feed').onclick = async () => { await chrome.runtime.sendMessage({ type: 'wh-feed-active' }); window.close(); };
  $('buy').onclick = async () => {
    const r = await fetch(`${API_BASE}/checkout/create`, { method: 'POST' }).then(r => r.json()).catch(() => null);
    if (r?.url) chrome.tabs.create({ url: r.url }); else $('buymsg').textContent = t('buyFail');
  };
  document.querySelectorAll<HTMLElement>('[data-paid]').forEach(e => { e.onclick = () => $('buy').click(); });
  $('act').onclick = async () => {
    $('licmsg').textContent = t('checking');
    const r = await activate(($('key') as HTMLInputElement).value);
    const E: Record<string, string> = { format: 'errFormat', network: 'errNetwork', invalid: 'errInvalid', limit: 'errLimit', signature: 'errSignature' };
    $('licmsg').textContent = r.ok ? t('licOk') : t(E[r.error!] || 'errGeneric');
    await render();
  };
  $('opts').onclick = e => { e.preventDefault(); chrome.tabs.create({ url: SITE + '/support.html' }); };
})();
