import { DEFAULT_SETTINGS, type Settings } from '../shared/types';
import { activate, API_BASE } from '../licensing/license';
import { SPECIES, speciesById } from '../species';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const SITE = 'https://web-habitat.pages.dev';

const get = async (): Promise<Settings> => ({ ...DEFAULT_SETTINGS, ...((await chrome.storage.local.get('settings')).settings || {}) });
const save = (s: Settings) => chrome.storage.local.set({ settings: s });

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let url: URL | null = null; try { url = new URL(tab.url!); } catch {}
  const web = !!url && /^https?:$/.test(url.protocol);
  let s = await get();
  const sp = $<HTMLSelectElement>('species'); sp.innerHTML = SPECIES.map(x => `<option value="${x.id}">${x.name}</option>`).join('');
  const render = async () => {
    s = await get();
    const ent = (await chrome.storage.local.get('entitlement')).entitlement; const paid = !!ent?.valid;
    ($('enabled') as HTMLInputElement).checked = s.enabled;
    document.querySelectorAll<HTMLInputElement>('input[name=scope]').forEach(r => r.checked = r.value === (s.all ? 'all' : 'site'));
    ($('hideHere') as HTMLInputElement).checked = !!url && s.disabledHosts.includes(url.hostname);
    sp.value = s.species;
    const pals = speciesById(s.species).palettes;
    $<HTMLSelectElement>('palette').innerHTML = pals.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
    ($('palette') as HTMLSelectElement).value = s.palette; ($('size') as HTMLSelectElement).value = s.size; ($('textLayer') as HTMLSelectElement).value = s.textLayer;
    document.querySelectorAll<HTMLElement>('[data-paid]').forEach(e => e.style.display = paid ? 'none' : '');
    document.querySelectorAll<HTMLSelectElement>('[data-paid-input]').forEach(e => e.disabled = !paid);
    $('plan').textContent = paid ? '有料版' : '無料版'; $('plan').className = 'badge' + (paid ? '' : ' free');
    $('buyBox').style.display = paid ? 'none' : 'block';
  };
  await render();
  const bind = (id: keyof Settings) => { $(id as string).onchange = async e => { (s as any)[id] = (e.target as HTMLSelectElement).value; await save(s); }; };
  bind('size'); bind('palette'); bind('textLayer'); bind('species');
  $('enabled').onchange = async e => { s.enabled = (e.target as HTMLInputElement).checked; await save(s); };
  $('hideHere').onchange = async e => {
    if (!url) return; const on = (e.target as HTMLInputElement).checked;
    s.disabledHosts = on ? [...new Set([...s.disabledHosts, url.hostname])] : s.disabledHosts.filter(h => h !== url!.hostname); await save(s);
  };
  document.querySelectorAll<HTMLInputElement>('input[name=scope]').forEach(r => r.onchange = async () => {
    const v = r.value;
    if (v === 'all') s.all = await chrome.permissions.request({ origins: ['<all_urls>'] });
    else { s.all = false; if (url && web) { const pat = `${url.origin}/*`; if (await chrome.permissions.request({ origins: [pat] })) s.sites = [...new Set([...s.sites, pat])]; } }
    await save(s); await render();
  });
  $('try').onclick = async () => {
    // on pages the extension cannot run in (new tab, settings, store…) open the built-in practice page instead
    if (!web) { await chrome.tabs.create({ url: chrome.runtime.getURL('dist/demo.html') }); window.close(); return; }
    await chrome.scripting.executeScript({ target: { tabId: tab.id! }, files: ['dist/content.js'] }); window.close();
  };
  $('feed').onclick = async () => { await chrome.runtime.sendMessage({ type: 'wh-feed-active' }); window.close(); };
  $('buy').onclick = async () => {
    const r = await fetch(`${API_BASE}/checkout/create`, { method: 'POST' }).then(r => r.json()).catch(() => null);
    if (r?.url) chrome.tabs.create({ url: r.url }); else $('licmsg').textContent = '購入ページを開けませんでした。時間をおいてお試しください。';
  };
  $('act').onclick = async () => {
    $('licmsg').textContent = '確認中…';
    const r = await activate(($('key') as HTMLInputElement).value);
    $('licmsg').textContent = r.ok ? '認証しました。有料機能が使えます。' : ({ format: 'キーの形式が正しくありません。', network: '通信できませんでした。', invalid: 'このキーは無効です。', limit: '認証できる端末数の上限です。', signature: '応答を検証できませんでした。' } as any)[r.error!] || '認証に失敗しました。';
    await render();
  };
  $('opts').onclick = e => { e.preventDefault(); chrome.tabs.create({ url: SITE + '/support.html' }); };
})();
