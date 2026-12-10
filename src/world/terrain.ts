import type { Platform, Rect, Kind } from '../shared/types';
import type { Profile } from './profiles';

let nextId = 1;
const ids = new WeakMap<Element, number>();
const idOf = (el: Element) => { let i = ids.get(el); if (!i) { i = nextId++; ids.set(el, i); } return i; };

const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'HEAD', 'META', 'LINK', 'BR', 'WBR', 'OPTION', 'MAP', 'AREA', 'SOURCE', 'TRACK', 'DIALOG']);
const MEDIA = new Set(['IMG', 'PICTURE', 'svg', 'SVG', 'CANVAS']);
const AVOID_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'VIDEO', 'IFRAME', 'EMBED', 'OBJECT', 'AUDIO']);
const INLINE = new Set(['A', 'SPAN', 'B', 'STRONG', 'EM', 'I', 'SMALL', 'CODE', 'LABEL', 'TIME', 'ABBR', 'MARK', 'SUB', 'SUP', 'U', 'S', 'FONT', 'Q', 'CITE', 'BDI', 'BDO', 'KBD', 'VAR', 'DFN', 'RUBY', 'RT', 'DEL', 'INS']);

export function alpha(c: string): number {
  if (!c || c === 'transparent') return 0;
  const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return 1;
  const p = m[1].split(/[ ,\/]+/).filter(Boolean);
  if (p.length < 4) return 1;
  return p[3].endsWith('%') ? parseFloat(p[3]) / 100 : parseFloat(p[3]);
}

/** Has visible text of its own (directly or through inline children). Only checks that text exists — never reads or keeps it. */
function hasInlineText(el: Element, depth = 0): boolean {
  for (let n = el.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === 3) { if (/\S/.test(n.nodeValue || '')) return true; }
    else if (n.nodeType === 1 && depth < 2 && INLINE.has((n as Element).tagName) && hasInlineText(n as Element, depth + 1)) return true;
  }
  return false;
}

export interface ScanResult { plats: Platform[]; avoid: Rect[]; visited: number; ms: number }

/**
 * Reads only geometry and paint facts (backgrounds, borders, images, whether text exists) to build gripable surfaces.
 * Empty space never becomes a surface. Rects are in document coordinates, clipped by scrolling/overflow containers.
 */
export function scan(profile: Profile, doc: Document, hosts: Element[], focus: Element | null): ScanResult {
  const t0 = performance.now();
  const win = doc.defaultView!;
  const sx = win.scrollX, sy = win.scrollY, vw = win.innerWidth, vh = win.innerHeight;
  const de = doc.documentElement, body = doc.body;
  const docW = Math.max(de.scrollWidth, vw), docH = Math.max(de.scrollHeight, vh);
  const bandTop = -vh * 1.5, bandBot = vh * 2.5;               // viewport-relative band we care about
  const plats: Platform[] = []; const avoid: Rect[] = [];
  if (!body) return { plats, avoid, visited: 0, ms: 0 };
  const htmlBg = alpha(getComputedStyle(de).backgroundColor) > 0.05;
  const avoidSel = profile.avoidSelector;
  type Item = { el: Element; clip: Rect; opaqueAbove: boolean; depth: number };
  const stack: Item[] = [{ el: body, clip: { x: -1e5, y: -1e5, w: 2e5, h: 2e5 }, opaqueAbove: false, depth: 0 }];
  let visited = 0;
  while (stack.length && visited < 6000 && (visited & 63 || performance.now() - t0 < 30)) {
    const { el, clip, opaqueAbove, depth } = stack.pop()!;
    visited++;
    if (SKIP.has(el.tagName) || hosts.includes(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.position === 'fixed' || cs.position === 'sticky' || cs.contentVisibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    const tag = el.tagName;
    // a muted, looping/autoplaying video without controls is decoration (hero backgrounds), not something being watched
    const decoVideo = tag === 'VIDEO' && (el as HTMLVideoElement).muted && !(el as HTMLVideoElement).controls;
    if (!decoVideo && (AVOID_TAGS.has(tag) || (el as HTMLElement).isContentEditable && el !== body || (avoidSel && el.matches(avoidSel)))) {
      // only the part that is actually visible inside its scroll/overflow parents
      const x0 = Math.max(r.left, clip.x), y0 = Math.max(r.top, clip.y), x1 = Math.min(r.right, clip.x + clip.w), y1 = Math.min(r.bottom, clip.y + clip.h);
      if (x1 - x0 > 2 && y1 - y0 > 2) avoid.push({ x: x0 + sx - 8, y: y0 + sy - 8, w: x1 - x0 + 16, h: y1 - y0 + 16, tag } as Rect);
      continue;
    }
    const outside = r.bottom < bandTop || r.top > bandBot;
    const visible = cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.2;
    const bgA = alpha(cs.backgroundColor), bgImg = cs.backgroundImage !== 'none';
    const isBody = el === body;
    const paintsBg = (bgA > 0.05 || bgImg) && !(isBody && !htmlBg);
    // children clip
    let cclip = clip;
    // body's overflow is propagated to the viewport (unless <html> sets its own), so it does not clip
    const bodyPropagates = isBody && getComputedStyle(de).overflowX === 'visible' && getComputedStyle(de).overflowY === 'visible';
    if (!bodyPropagates && (cs.overflowX !== 'visible' || cs.overflowY !== 'visible')) {
      const x0 = Math.max(clip.x, r.left), y0 = Math.max(clip.y, r.top), x1 = Math.min(clip.x + clip.w, r.right), y1 = Math.min(clip.y + clip.h, r.bottom);
      cclip = { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
    }
    if (!outside && visible && !isBody && r.width >= 18 && r.height >= 8) {
      const inClip = r.left >= clip.x - 1 && r.top >= clip.y - 1 && r.right <= clip.x + clip.w + 1 && r.bottom <= clip.y + clip.h + 1;
      const pageSized = r.width >= docW * 0.97 && r.height >= docH * 0.9;
      if (inClip && !pageSized) {
        const border = ['Top', 'Right', 'Bottom', 'Left'].some(sd => parseFloat((cs as any)[`border${sd}Width`]) > 0.4 && (cs as any)[`border${sd}Style`] !== 'none' && alpha((cs as any)[`border${sd}Color`]) > 0.3);
        const media = MEDIA.has(tag) || decoVideo;
        const shadow = cs.boxShadow !== 'none';
        let kind: Kind | null = null, rect: Rect | null = null, solid = false, backOK = false;
        if (media) { kind = 'media'; solid = tag !== 'svg' && tag !== 'SVG'; }
        else if (tag === 'BUTTON' || el.getAttribute('role') === 'button') { if (paintsBg || border) kind = 'button'; solid = bgA > 0.9; }
        else if ((bgA > 0.25 || bgImg) || border || shadow) { kind = 'box'; solid = bgA > 0.92; }
        if (kind) rect = { x: r.left + sx, y: r.top + sy, w: r.width, h: r.height };
        else if (!INLINE.has(tag) && !cs.display.startsWith('inline') && hasInlineText(el)) {
          const range = doc.createRange(); range.selectNodeContents(el);
          const tr = range.getBoundingClientRect();
          if (tr.width >= 18 && tr.height >= 8 && tr.right <= r.right + 2 && tr.left >= r.left - 2) {
            kind = 'text'; rect = { x: tr.left + sx, y: tr.top + sy, w: tr.width, h: tr.height }; backOK = !opaqueAbove;
          }
        }
        if (kind && rect && rect.x >= 0 && rect.x + rect.w <= docW + 1) {
          const dup = plats.find(p => Math.abs(p.x - rect!.x) < 2 && Math.abs(p.y - rect!.y) < 2 && Math.abs(p.w - rect!.w) < 2 && Math.abs(p.h - rect!.h) < 2);
          if (dup) { dup.solid = dup.solid || solid; }
          else plats.push({ id: idOf(el), ...rect, kind, solid, backOK, el });
        }
      }
    }
    if (outside && r.height > 4 && cs.display !== 'contents') continue;   // a container fully out of the band: its content is too (skip it, keeps big pages fast)
    if (depth > 60) continue;
    const kids = el.children;
    for (let i = kids.length - 1; i >= 0; i--) stack.push({ el: kids[i], clip: cclip, opaqueAbove: opaqueAbove || paintsBg, depth: depth + 1 });
  }
  // only where the user is typing: keep clear around a focused text field
  if (focus && focus !== body && (/^(INPUT|TEXTAREA|SELECT)$/.test(focus.tagName) || (focus as HTMLElement).isContentEditable || /textbox|combobox|searchbox/.test(focus.getAttribute('role') || ''))) {
    const r = focus.getBoundingClientRect();
    if (r.width > 0) avoid.push({ x: r.left + sx - 70, y: r.top + sy - 50, w: r.width + 140, h: r.height + 100, tag: "focus" } as Rect);
  }
  // keep the ones nearest to the viewport if there are a lot
  const cy = sy + vh / 2;
  plats.sort((a, b) => Math.abs(a.y - cy) - Math.abs(b.y - cy));
  if (plats.length > 450) plats.length = 450;
  return { plats, avoid, visited, ms: performance.now() - t0 };
}
