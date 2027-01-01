import { loadLang, t } from '../shared/i18n';
import { refresh } from '../licensing/license';
import { DEFAULT_SETTINGS, type Settings } from '../shared/types';

declare const __OWNER_KEY__: string;
import { activate } from '../licensing/license';
const SCRIPT_ID = 'wh-content';

// personal build only (built locally with OWNER_KEY, never published): unlock the paid features on first run, no key to paste
async function ownerUnlock() {
  if (!__OWNER_KEY__) return;
  const { entitlement } = await chrome.storage.local.get('entitlement');
  if (!entitlement?.valid) await activate(__OWNER_KEY__);
}

// One switch: on = the content script runs on every site (needs the <all_urls> host permission, granted from the popup).
// Settings saved by earlier versions (all / sites / disabledHosts) are ignored; the stored object is rewritten without them.
async function sync() {
  const { settings } = await chrome.storage.local.get('settings');
  const s: Settings = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  const have = await chrome.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID] }).catch(() => []);
  if (have.length) await chrome.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
  if (!s.enabled || !(await chrome.permissions.contains({ origins: ['<all_urls>'] }))) return;
  await chrome.scripting.registerContentScripts([{ id: SCRIPT_ID, js: ['dist/content.js'], matches: ['<all_urls>'], runAt: 'document_idle', persistAcrossSessions: true }]);
}
async function migrate() {
  const { settings } = await chrome.storage.local.get('settings');
  if (settings && ('all' in settings || 'sites' in settings || 'disabledHosts' in settings)) {
    const { all, sites, disabledHosts, ...rest } = settings; await chrome.storage.local.set({ settings: rest });
  }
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
  if (d.reason === 'install') { await chrome.storage.local.set({ settings: DEFAULT_SETTINGS }); if (chrome.i18n.getUILanguage().startsWith('ja')) chrome.tabs.create({ url: chrome.runtime.getURL('dist/demo.html') }).catch(() => {}); }   // first run: show the creature at once (the practice page is Japanese only)
  await migrate();
  chrome.contextMenus.create({ id: 'wh-feed', title: chrome.i18n.getMessage('menuFeed'), contexts: ['page', 'image', 'link', 'selection'] });
  chrome.alarms.create('license', { periodInMinutes: 12 * 60 });
  sync(); ownerUnlock(); menuTitle();
});
chrome.contextMenus.onClicked.addListener((info, tab) => { if (info.menuItemId === 'wh-feed') feed(tab?.id, true); });
chrome.commands.onCommand.addListener(async (cmd, tab) => { if (cmd === 'feed') feed(tab?.id, false); });
// the right-click menu text follows the popup's language setting too
async function menuTitle() { const { settings } = await chrome.storage.local.get('settings'); await loadLang(settings?.lang || 'auto'); chrome.contextMenus.update('wh-feed', { title: t('menuFeed') }).catch(() => {}); }
chrome.runtime.onMessage.addListener((m, _s, reply) => { if (m?.type === 'wh-lang') menuTitle(); if (m?.type === 'wh-feed-active') chrome.tabs.query({ active: true, currentWindow: true }).then(([t]) => feed(t?.id, false)); reply?.(true); });
chrome.runtime.onStartup.addListener(async () => { await migrate(); sync(); refresh(); ownerUnlock(); });
chrome.storage.onChanged.addListener((c, a) => { if (a === 'local' && c.settings) sync(); });
chrome.permissions.onAdded.addListener(sync); chrome.permissions.onRemoved.addListener(sync);
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'license') refresh(); });
