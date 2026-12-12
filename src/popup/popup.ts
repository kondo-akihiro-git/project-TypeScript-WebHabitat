import { DEFAULT_SETTINGS, type Settings } from '../shared/types';
import { activate, API_BASE } from '../licensing/license';
import { t } from '../shared/i18n';
import { SPECIES, speciesById } from '../species';
declare const __OWNER__: boolean; // true only in the local owner build; the key itself is never in the popup bundle
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const SITE = 'https://web-habitat.pages.dev';

const get = async (): Promise<Settings> => ({ ...DEFAULT_SETTINGS, ...((await chrome.storage.local.get('settings')).settings || {}) });
const save = (s: Settings) => chrome.storage.local.set({ settings: s });

(async () => {
  document.documentElement.lang = chrome.i18n.getUILanguage();
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach(e => { e.textContent = t(e.dataset.i18n!, e.textContent || ''); });
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let url: URL | null = null; try { url = new URL(tab.url!); } catch {}
  const web = !!url && /^https?:$/.test(url.protocol);
  let s = await get();
  const sp = $<HTMLSelectElement>('species'); sp.innerHTML = SPECIES.map(x => `<option value="${x.id}">${t('sp_' + x.id, x.name)}</option>`).join('');
  const render = async () => {
    s = await get();
    const ent = (await chrome.storage.local.get('entitlement')).entitlement; const paid = !!ent?.valid;
    // on = the switch is on AND the all-sites permission is granted (old per-site settings from earlier versions are simply ignored)
    ($('enabled') as HTMLInputElement).checked = s.enabled && await chrome.permissions.contains({ origins: ['<all_urls>'] });
    sp.value = s.species;
    const pals = speciesById(s.species).palettes;
    $<HTMLSelectElement>('palette').innerHTML = pals.map(p => `<option value="${p.id}">${t('pal_' + p.id, p.name)}</option>`).join('');
    ($('palette') as HTMLSelectElement).value = s.palette; ($('size') as HTMLSelectElement).value = s.size;
    document.querySelectorAll<HTMLElement>('[data-paid]').forEach(e => e.style.display = paid ? 'none' : '');
    document.querySelectorAll<HTMLSelectElement>('[data-paid-input]').forEach(e => e.disabled = !paid);
    $('plan').textContent = paid ? t(__OWNER__ ? 'planOwner' : 'planPaid') : t('planFree'); $('plan').className = 'badge' + (paid ? '' : ' free');
    $('buyBox').style.display = paid ? 'none' : 'block'; $('paidNow').style.display = paid ? 'block' : 'none';
  };
  await render();
  const bind = (id: keyof Settings) => { $(id as string).onchange = async e => { (s as any)[id] = (e.target as HTMLSelectElement).value; await save(s); }; };
  bind('size'); bind('palette'); bind('species');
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
    if (r?.url) chrome.tabs.create({ url: r.url }); else $('licmsg').textContent = t('buyFail');
  };
  $('act').onclick = async () => {
    $('licmsg').textContent = t('checking');
    const r = await activate(($('key') as HTMLInputElement).value);
    const E: Record<string, string> = { format: 'errFormat', network: 'errNetwork', invalid: 'errInvalid', limit: 'errLimit', signature: 'errSignature' };
    $('licmsg').textContent = r.ok ? t('licOk') : t(E[r.error!] || 'errGeneric');
    await render();
  };
  $('opts').onclick = e => { e.preventDefault(); chrome.tabs.create({ url: SITE + '/support.html' }); };
})();
