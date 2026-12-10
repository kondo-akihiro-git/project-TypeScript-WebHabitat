import type { Platform, Rect } from '../shared/types';
import { sOf, contains } from './geom';

export interface Edge { type: 'bridge' | 'drop'; from: Platform; fs: number; to: Platform; ts: number; len: number }
export type Graph = Map<number, Edge[]>;

const blocked = (x: number, y: number, avoid: Rect[]) => avoid.some(a => x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h);

/**
 * Bridges: two surfaces close enough for the body to reach across (both directions).
 * Drops: letting go from an underside onto the first surface straight below (one way, on a silk thread).
 */
export function buildGraph(plats: Platform[], avoid: Rect[], reach: number): Graph {
  const g: Graph = new Map(); const add = (e: Edge) => { (g.get(e.from.id) ?? g.set(e.from.id, []).get(e.from.id)!).push(e); };
  const P = plats.filter(p => p.w >= 10 && p.h >= 6);
  for (let i = 0; i < P.length; i++) {
    const A = P[i];
    for (let j = i + 1; j < P.length; j++) {
      const B = P[j];
      const pts = closest(A, B);
      if (!pts || pts.d > reach) continue;
      if (blocked(pts.ax, pts.ay, avoid) || blocked(pts.bx, pts.by, avoid)) continue;
      const fs = sOf(A, pts.ax, pts.ay), ts = sOf(B, pts.bx, pts.by);
      add({ type: 'bridge', from: A, fs, to: B, ts, len: pts.d });
      add({ type: 'bridge', from: B, fs: ts, to: A, ts: fs, len: pts.d });
    }
    // drops from the underside
    for (const fx of [0.12, 0.5, 0.88]) {
      const x = A.x + A.w * fx, y0 = A.y + A.h;
      let best: Platform | null = null;
      for (const B of P) {
        if (B === A || B.y <= y0 + 0.5 || x < B.x + 3 || x > B.x + B.w - 3 || contains(B, A)) continue;
        if (!best || B.y < best.y) best = B;
      }
      if (best && best.y - y0 >= reach * 0.5 && best.y - y0 < 700 && !blocked(x, y0, avoid) && !blocked(x, best.y, avoid)) add({ type: 'drop', from: A, fs: sOf(A, x, y0), to: best, ts: x - best.x, len: best.y - y0 });
    }
  }
  return g;
}

/** Closest boundary points of two rects that are separate, or inner/outer boundary gap for nested ones. */
function axis(a0: number, a1: number, b0: number, b1: number, pick: number) {
  if (a1 < b0) return { o: false, a: a1, b: b0 };
  if (b1 < a0) return { o: false, a: a0, b: b1 };
  const lo = Math.max(a0, b0), hi = Math.min(a1, b1);
  // overlapping range: use one end of the overlap (near a corner, so the body goes around the side, not across a face)
  const v = hi - lo > 16 ? (pick < 0.5 ? lo + 6 : hi - 6) : (lo + hi) / 2;
  return { o: true, a: v, b: v };
}
export function closest(A: Rect, B: Rect) {
  const pick = (Math.abs(A.x * 7 + B.y * 13) % 10) / 10;
  const X = axis(A.x, A.x + A.w, B.x, B.x + B.w, pick), Y = axis(A.y, A.y + A.h, B.y, B.y + B.h, pick);
  if (X.o && Y.o) {
    // nested: from the inner rect's nearest edge to the outer rect's same edge (crossing the face of the outer box)
    const o = contains(A, B) ? A : contains(B, A) ? B : null; if (!o) return null;
    const i = o === A ? B : A;
    const gaps = [i.y - o.y, o.x + o.w - (i.x + i.w), o.y + o.h - (i.y + i.h), i.x - o.x];
    const e = gaps.indexOf(Math.min(...gaps)); const cx = i.x + i.w / 2, cy = i.y + i.h / 2;
    const ip = e === 0 ? [cx, i.y] : e === 1 ? [i.x + i.w, cy] : e === 2 ? [cx, i.y + i.h] : [i.x, cy];
    const op = e === 0 ? [cx, o.y] : e === 1 ? [o.x + o.w, cy] : e === 2 ? [cx, o.y + o.h] : [o.x, cy];
    const [a, b] = o === A ? [op, ip] : [ip, op];
    return { ax: a[0], ay: a[1], bx: b[0], by: b[1], d: gaps[e] };
  }
  return { ax: X.a, ay: Y.a, bx: X.b, by: Y.b, d: Math.hypot(X.b - X.a, Y.b - Y.a) };
}

/** Breadth-first route between surfaces (fewest transitions). */
export function route(g: Graph, from: number, to: number | ((id: number) => boolean), maxDepth = 14): Edge[] | null {
  const isGoal = typeof to === 'number' ? (id: number) => id === to : to;
  if (isGoal(from)) return [];
  const prev = new Map<number, Edge>(); const q = [from]; const seen = new Set([from]);
  for (let qi = 0; qi < q.length && qi < 3000; qi++) {
    const cur = q[qi];
    for (const e of g.get(cur) ?? []) {
      if (seen.has(e.to.id)) continue; seen.add(e.to.id); prev.set(e.to.id, e);
      if (isGoal(e.to.id)) { const out: Edge[] = []; let k = e.to.id; while (k !== from) { const pe = prev.get(k)!; out.unshift(pe); k = pe.from.id; } return out.length <= maxDepth ? out : null; }
      q.push(e.to.id);
    }
  }
  return null;
}
