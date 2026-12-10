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
  const granted: string[] = [];
  for (const m of matches) if (await chrome.permissions.contains({ origins: [m] })) granted.push(m);
  if (granted.length) await chrome.scripting.registerContentScripts([{ id: SCRIPT_ID, js: ['dist/content.js'], matches: granted, runAt: 'document_idle', persistAcrossSessions: true }]);
}

async function feed(tabId: number | undefined, atCursor: boolean) {
  if (tabId === undefined) return;
  // make sure the creature lives in this tab (activeTab grants access after the user's gesture)
  await chrome.tabs.sendMessage(tabId, { type: 'wh-feed', atCursor }).catch(async () => {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['dist/content.js'] }).catch(() => {});
    setTimeout(() => chrome.tabs.sendMessage(tabId, { type: 'wh-feed', atCursor }).catch(() => {}), 1500);
  });
}

chrome.runtime.onInstalled.addListener(async d => {
  if (d.reason === 'install') { await chrome.storage.local.set({ settings: DEFAULT_SETTINGS }); chrome.tabs.create({ url: chrome.runtime.getURL('dist/popup.html?welcome=1') }); }
  chrome.contextMenus.create({ id: 'wh-feed', title: 'ここにえさを置く（いもむし）', contexts: ['page', 'image', 'link', 'selection'] });
  chrome.alarms.create('license', { periodInMinutes: 12 * 60 });
  sync();
});
chrome.contextMenus.onClicked.addListener((info, tab) => { if (info.menuItemId === 'wh-feed') feed(tab?.id, true); });
chrome.commands.onCommand.addListener(async (cmd, tab) => { if (cmd === 'feed') feed(tab?.id, false); });
chrome.runtime.onMessage.addListener((m, _s, reply) => { if (m?.type === 'wh-feed-active') chrome.tabs.query({ active: true, currentWindow: true }).then(([t]) => feed(t?.id, false)); reply?.(true); });
chrome.runtime.onStartup.addListener(() => { sync(); refresh(); });
chrome.storage.onChanged.addListener((c, a) => { if (a === 'local' && c.settings) sync(); });
chrome.permissions.onAdded.addListener(sync); chrome.permissions.onRemoved.addListener(sync);
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'license') refresh(); });
