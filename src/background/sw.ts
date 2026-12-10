import { refresh } from '../licensing/license';
import { DEFAULT_SETTINGS, type Settings } from '../shared/types';

const SCRIPT_ID = 'wh-content';

async function sync() {
  const { settings } = await chrome.storage.local.get('settings');
  const s: Settings = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  const matches = s.all ? ['<all_urls>'] : s.sites;
  const have = await chrome.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID] }).catch(() => []);
  if (have.length) await chrome.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
  if (!s.enabled || !matches.length) return;
  // only register patterns the user has actually granted
  const granted: string[] = [];
  for (const m of matches) if (await chrome.permissions.contains({ origins: [m] })) granted.push(m);
  if (!granted.length) return;
  await chrome.scripting.registerContentScripts([{ id: SCRIPT_ID, js: ['dist/content.js'], matches: granted, runAt: 'document_idle', persistAt: undefined } as any].map(({ persistAt, ...r }) => ({ ...r, persistAcrossSessions: true })));
}

chrome.runtime.onInstalled.addListener(async d => {
  if (d.reason === 'install') {
    await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
    chrome.tabs.create({ url: chrome.runtime.getURL('dist/popup.html?welcome=1') });
  }
  chrome.alarms.create('license', { periodInMinutes: 12 * 60 });
  sync();
});
chrome.runtime.onStartup.addListener(() => { sync(); refresh(); });
chrome.storage.onChanged.addListener((c, a) => { if (a === 'local' && c.settings) sync(); });
chrome.permissions.onAdded.addListener(sync); chrome.permissions.onRemoved.addListener(sync);
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'license') refresh(); });
