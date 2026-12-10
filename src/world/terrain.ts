import type { Platform, Rect, Kind } from '../shared/types';
import type { Profile } from './profiles';

const FALLBACK = 'tr,td,li,div,a,span,p,table,dd,dt';
let nextId = 1;
const ids = new WeakMap<Element, number>();
const idOf = (el: Element) => { let i = ids.get(el); if (!i) { i = nextId++; ids.set(el, i); } return i; };

function alpha(c: string): number {
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (!m) return c === 'transparent' ? 0 : 1;
  const p = m[1].split(/[ ,\/]+/).filter(Boolean);
  return p.length >= 4 ? parseFloat(p[3]) : 1;
}
function kindOf(el: Element): Kind {
  const t = el.tagName;
  if (/^H[1-6]$/.test(t) || el.getAttribute('role') === 'heading') return 'heading';
  if (t === 'IMG' || t === 'PICTURE' || t === 'FIGURE') return 'image';
  if (t === 'BUTTON' || el.getAttribute('role') === 'button') return 'button';
  if (t === 'P') return 'text';
  if (['SECTION', 'ARTICLE', 'ASIDE', 'NAV', 'HEADER', 'FOOTER', 'FORM'].includes(t)) return 'section';
  return 'card';
}

/** Scans the DOM for geometry only. Never reads text or input values. Rects are in document coordinates. */
export function scan(profile: Profile, doc: Document = document, host?: Element | null): { plats: Platform[]; avoid: Rect[]; count: number } {
  const win = doc.defaultView!;
  const sx = win.scrollX, sy = win.scrollY;
  const plats: Platform[] = [];
  const fixedCache = new Map<Element, boolean>();
  const isFixed = (el: Element | null, depth = 0): boolean => {
    if (!el || depth > 7 || el === doc.body) return false;
    const c = fixedCache.get(el); if (c !== undefined) return c;
    const pos = getComputedStyle(el).position;
    const v = pos === 'fixed' || pos === 'sticky' || isFixed(el.parentElement, depth + 1);
    fixedCache.set(el, v); return v;
  };
  let n = 0, count = 0, els: NodeListOf<Element> = doc.querySelectorAll(profile.selector);
  let relaxed = false;
  for (let pass = 0; pass < 2; pass++) {
  if (pass === 1) { if (plats.length >= 10) break; relaxed = true; els = doc.querySelectorAll(FALLBACK); }
  for (const el of els) {
    if (++count > 1500) break;
    if (host && host.contains(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < profile.minW || r.height < 14 || r.width > 1800) continue;
    if (r.bottom < -4000 && r.top < -4000) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.1) continue;
    if (isFixed(el)) continue;
    const kind = kindOf(el);
    const solid = el.tagName === 'IMG' || alpha(cs.backgroundColor) > 0.9 || (el.tagName === 'BUTTON' && alpha(cs.backgroundColor) > 0.5);
    const hasBox = solid || cs.borderTopWidth !== '0px' || cs.boxShadow !== 'none' || kind === 'heading' || kind === 'image' || kind === 'button';
    if (!hasBox && kind !== 'text' && kind !== 'section' && !relaxed) continue;
    if (relaxed && (r.height > 220 || r.height < 16 || r.width < 120)) continue;
    const x = r.left + sx, y = r.top + sy;
    // de-dupe near-identical rects (wrapper divs)
    if (plats.some(p => relaxed ? Math.abs(p.y - y) < 12 && Math.min(p.x + p.w, x + r.width) - Math.max(p.x, x) > 0.6 * Math.min(p.w, r.width) : Math.abs(p.y - y) < 3 && Math.abs(p.x - x) < 12 && Math.abs(p.w - r.width) < 24)) continue;
    plats.push({ id: idOf(el), x, y, w: r.width, h: r.height, kind, solid });
    if (++n >= 260) break;
  }
  }
  const avoid: Rect[] = [];
  doc.querySelectorAll(profile.avoidSelector).forEach(el => {
    if (host && host.contains(el)) return;
    const r = el.getBoundingClientRect();
    if (r.width > 4 && r.height > 4) avoid.push({ x: r.left + sx - 6, y: r.top + sy - 6, w: r.width + 12, h: r.height + 12 });
  });
  return { plats: plats.filter(p => !avoid.some(a => overlap(p, a) > 0.5 && p.kind !== 'heading' && p.kind !== 'section' && p.kind !== 'card')), avoid, count };
}

export function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / (a.w * a.h);
}
