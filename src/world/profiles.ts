import type { Platform } from '../shared/types';

export interface Profile {
  id: string;
  selector: string;           // candidate platform elements
  avoidSelector: string;      // user-interaction zones the creature keeps away from
  minW: number;
  weights: Record<string, number>;
  maxCreatures(plats: Platform[], elCount: number): number;
  premium: boolean;           // requires the paid version
}

const COMMON_AVOID = 'input, textarea, select, [contenteditable="true"], video, iframe, [role="textbox"], [role="combobox"]';

export const GENERIC: Profile = {
  id: 'generic',
  selector: 'h1,h2,h3,h4,img,picture,button,[role="button"],article,section,aside,nav,header,footer,form,li,p,figure,[class*="card" i],[class*="item" i],[class*="product" i]',
  avoidSelector: COMMON_AVOID, minW: 90, premium: false,
  weights: { hide: 1, sleep: 1, inspect: 1, walk: 1 },
  maxCreatures: () => 1,
};

const NEWS: Profile = { ...GENERIC, id: 'news', premium: true,
  selector: 'h1,h2,h3,img,picture,figure,article,[class*="card" i],[class*="story" i],[class*="article" i],p',
  weights: { hide: 1.3, sleep: 1.8, inspect: 1, walk: 1 } };

const SHOP: Profile = { ...GENERIC, id: 'shopping', premium: true,
  selector: '[class*="product" i],[class*="item" i],[class*="card" i],[data-component-type],li,img,h1,h2,h3',
  avoidSelector: COMMON_AVOID + ', [class*="price" i], [class*="cart" i], [class*="buy" i]',
  weights: { hide: 1, sleep: 0.5, inspect: 2.2, walk: 1.3 } };

const VIDEO: Profile = { ...GENERIC, id: 'video', premium: false,
  selector: 'h1,h2,h3,#meta,[class*="card" i],[class*="comment" i],aside,section',
  avoidSelector: COMMON_AVOID + ', [class*="player" i], .html5-video-player',
  weights: { hide: 0.6, sleep: 1, inspect: 1, walk: 1 } };

// Google Forms: roles are far more stable than the obfuscated class names.
const GFORMS: Profile = { ...GENERIC, id: 'google-forms', premium: true,
  selector: '[role="listitem"],[role="heading"],form > div > div,[role="button"]',
  avoidSelector: COMMON_AVOID + ', [role="radio"], [role="checkbox"], [role="radiogroup"] input',
  minW: 120,
  weights: { hide: 2.2, sleep: 1.2, inspect: 1.4, walk: 1 },
  maxCreatures: (_p, n) => (n <= 8 ? 1 : n <= 20 ? 2 : 3) };

export function pickProfile(loc: Location, doc: Document): Profile {
  const h = loc.hostname, p = loc.pathname;
  if (h === 'docs.google.com' && p.startsWith('/forms/')) return GFORMS;
  if (/(^|\.)youtube\.com$|nicovideo\.jp$|netflix\.com$|twitch\.tv$|vimeo\.com$/.test(h)) return VIDEO;
  const og = doc.querySelector('meta[property="og:type"]')?.getAttribute('content') || '';
  if (og === 'article' || doc.querySelector('article time, article [itemprop="datePublished"]')) return NEWS;
  if (og.startsWith('product') || /(amazon|rakuten|mercari|yahoo)\./.test(h) && /shop|item|dp|product/.test(p) || doc.querySelector('[itemtype*="schema.org/Product"]')) return SHOP;
  return GENERIC;
}
