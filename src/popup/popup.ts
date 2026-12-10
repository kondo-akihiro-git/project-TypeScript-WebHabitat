import { DEFAULT_SETTINGS, type Settings } from '../shared/types';
import { activate } from '../licensing/license';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const SITE = 'https://web-habitat.example'; // TODO: product site
const API = 'https://api.web-habitat.example';

async function activeTab() { const [t] = await chrome.tabs.query({ active: true, currentWindow: true }); return t; }
const get = async (): Promise<Settings> => ({ ...DEFAULT_SETTINGS, ...((await chrome.storage.local.get('settings')).settings || {}) });
const save = (s: Settings) => chrome.storage.local.set({ settings: s });

(async () => {
  if (new URLSearchParams(location.search).has('welcome')) $('welcome').style.display = 'block';
  const tab = await activeTab(); let url: URL | null = null;
  try { url = new URL(tab.url!); } catch {}
  const web = !!url && /^https?:$/.test(url.protocol);
  $('host').textContent = web ? url!.hostname : '';
  let s = await get();
  const render = async () => {
    s = await get();
    ($('enabled') as HTMLInputElement).checked = s.enabled;
    ($('scope') as HTMLSelectElement).value = s.all ? 'all' : 'site';
    ($('hideHere') as HTMLInputElement).checked = !!url && s.disabledHosts.includes(url.hostname);
    const ent = (await chrome.storage.local.get('entitlement')).entitlement;
    $('plan').textContent = ent?.valid ? '有料版' : '無料版'; $('plan').className = 'badge' + (ent?.valid ? '' : ' free');
    $('buyBox').style.display = ent?.valid ? 'none' : 'block';
  };
  await render();
  $('enabled').onchange = async e => { s.enabled = (e.target as HTMLInputElement).checked; await save(s); };
  $('hideHere').onchange = async e => {
    if (!url) return; const on = (e.target as HTMLInputElement).checked;
    s.disabledHosts = on ? [...new Set([...s.disabledHosts, url.hostname])] : s.disabledHosts.filter(h => h !== url!.hostname); await save(s);
  };
  $('scope').onchange = async e => {
    const v = (e.target as HTMLSelectElement).value;
    if (v === 'all') { const ok = await chrome.permissions.request({ origins: ['<all_urls>'] }); s.all = ok; }
    else { s.all = false; if (url && web) { const pat = `${url.origin}/*`; if (await chrome.permissions.request({ origins: [pat] })) s.sites = [...new Set([...s.sites, pat])]; } }
    await save(s); await render();
  };
  $('try').onclick = async () => {
    if (!web) { $('msg').textContent = 'このページでは使用できません。'; return; }
    await chrome.scripting.executeScript({ target: { tabId: tab.id! }, files: ['dist/content.js'] }); window.close();
  };
  $('buy').onclick = async () => {
    const r = await fetch(`${API}/checkout/create`, { method: 'POST' }).then(r => r.json()).catch(() => null);
    if (r?.url) chrome.tabs.create({ url: r.url }); else $('msg').textContent = '購入ページを開けませんでした。後でもう一度お試しください。';
  };
  $('act').onclick = async () => {
    $('msg').textContent = '確認中…';
    const r = await activate(($('key') as HTMLInputElement).value);
    $('msg').textContent = r.ok ? '認証しました。有料機能が使えます。' : ({ format: 'キーの形式が正しくありません。', network: '通信できませんでした。', invalid: 'このキーは無効です。', limit: '認証できる端末数の上限です。', signature: '応答を検証できませんでした。' } as any)[r.error!] || '認証に失敗しました。';
    await render();
  };
  $('opts').onclick = e => { e.preventDefault(); chrome.tabs.create({ url: SITE + '/support.html' }); };
})();
