import type { Platform } from '../shared/types';

export interface Profile {
  id: string;
  avoidSelector: string;    // interaction zones the creature never crawls over
  weights: Record<string, number>;
  maxCreatures(plats: Platform[]): number;
  premium: boolean;
}

const COMMON = '[role="textbox"],[role="combobox"],[role="slider"],[role="searchbox"],[contenteditable="true"],[aria-modal="true"]';

export const GENERIC: Profile = { id: 'generic', avoidSelector: COMMON, premium: false, weights: { hide: 1, sleep: 1, inspect: 1, walk: 1 }, maxCreatures: () => 1 };
const NEWS: Profile = { ...GENERIC, id: 'news', premium: true, weights: { hide: 1.3, sleep: 1.8, inspect: 1, walk: 1 } };
const SHOP: Profile = { ...GENERIC, id: 'shopping', premium: true, avoidSelector: COMMON + ',[class*="price" i],[class*="cart" i],[class*="buy" i],[id*="price" i],[id*="cart" i]', weights: { hide: 1, sleep: 0.5, inspect: 2.2, walk: 1.3 } };
const VIDEO: Profile = { ...GENERIC, id: 'video', avoidSelector: COMMON + ',[class*="player" i],[id*="player" i],.html5-video-player,ytd-player', weights: { hide: 0.6, sleep: 1, inspect: 1, walk: 1 } };
const GFORMS: Profile = { ...GENERIC, id: 'google-forms', premium: true,
  avoidSelector: COMMON + ',[role="radio"],[role="checkbox"],[role="listbox"],[role="option"]',
  weights: { hide: 2.2, sleep: 1.2, inspect: 1.4, walk: 1 },
  maxCreatures: (p) => { const n = p.filter(x => x.kind === 'box' && x.w > 300).length; return n <= 8 ? 1 : n <= 20 ? 2 : 3; } };

export function pickProfile(loc: Location, doc: Document, paid: boolean): Profile {
  const h = loc.hostname, path = loc.pathname;
  let p = GENERIC;
  if (h === 'docs.google.com' && path.startsWith('/forms/')) p = GFORMS;
  else if (/(^|\.)(youtube\.com|nicovideo\.jp|netflix\.com|twitch\.tv|vimeo\.com|tiktok\.com|abema\.tv|tver\.jp)$/.test(h)) p = VIDEO;
  else {
    const og = doc.querySelector('meta[property="og:type"]')?.getAttribute('content') || '';
    if (og === 'article' || doc.querySelector('article time')) p = NEWS;
    else if (og.startsWith('product') || doc.querySelector('[itemtype*="schema.org/Product"]')) p = SHOP;
  }
  // free version: keep the avoid zones (they protect the user) but use the generic behaviour
  return p.premium && !paid ? { ...GENERIC, avoidSelector: p.avoidSelector } : p;
}
