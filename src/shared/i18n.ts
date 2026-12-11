/** chrome.i18n wrapper. Falls back to the given text outside an extension page (tests, demo harness). */
export const t = (key: string, fallback = ''): string => {
  try { return (globalThis as any).chrome?.i18n?.getMessage?.(key) || fallback; } catch { return fallback; }
};
