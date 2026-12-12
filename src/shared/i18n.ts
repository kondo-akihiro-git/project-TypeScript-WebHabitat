/** Text lookup. "auto" (default) follows the browser language through chrome.i18n; an explicit choice reads the same
 *  _locales/<lang>/messages.json files itself (chrome.i18n cannot be switched at run time), so there is one dictionary. */
export const LANGS = ['ja', 'en', 'ko', 'zh_CN', 'es'] as const;
export type LangCode = typeof LANGS[number];
export type Lang = 'auto' | LangCode;
export const LANG_NAMES: Record<LangCode, string> = { ja: '日本語', en: 'English', ko: '한국어', zh_CN: '简体中文', es: 'Español' };
export const LANG_AUTO = 'Auto · 自動';
export type Dict = Record<string, { message: string }>;

export const isLang = (v: unknown): v is Lang => v === 'auto' || (LANGS as readonly string[]).includes(v as string);
/** The locale folder to use for a setting; "auto" maps the browser UI language (ja-JP, zh-TW, es-419 …) to one of the five, else English. */
export function resolveLang(setting: Lang, uiLang: string): LangCode {
  if (setting !== 'auto') return setting;
  const l = (uiLang || '').toLowerCase();
  if (l.startsWith('ja')) return 'ja'; if (l.startsWith('ko')) return 'ko'; if (l.startsWith('zh')) return 'zh_CN'; if (l.startsWith('es')) return 'es';
  return 'en';
}

let dict: Dict | null = null;
const chromeMsg = (key: string): string => { try { return (globalThis as any).chrome?.i18n?.getMessage?.(key) || ''; } catch { return ''; } };
/** Text for a key in the chosen language. Falls back to chrome.i18n, then to the given text (tests, demo page). */
export const t = (key: string, fallback = ''): string => dict?.[key]?.message || chromeMsg(key) || fallback;
/** Pick the language for t(). Call once before drawing; "auto" keeps the browser-language behaviour. */
export async function loadLang(setting: Lang): Promise<void> {
  dict = null; if (setting === 'auto') return;
  try { const c = (globalThis as any).chrome; dict = await (await fetch(c.runtime.getURL(`_locales/${setting}/messages.json`))).json(); } catch { dict = null; }
}
export const setDict = (d: Dict | null) => { dict = d; };   // tests
