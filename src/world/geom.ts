import type { Rect, Pt } from '../shared/types';

/** Perimeter length; s runs clockwise from the top-left corner: top → right side → bottom (upside down) → left side. */
export const perim = (p: Rect) => 2 * (p.w + p.h);
export const wrap = (s: number, P: number) => ((s % P) + P) % P;

const N = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** Surface point + outward normal at perimeter position s. Corners are rounded with radius r so the body swings around them. */
export function perimPoint(p: Rect, s: number, r: number): Pt & { edge: number } {
  if ((p as any).kind === 'frame') {
    // the window frame is walked on from the inside: p is the window inset by r, so the body centre runs along p
    // and the normal points into the window (floor = bottom edge, ceiling = top edge)
    const q = outer(p, s, r);
    return { x: q.x + q.nx * r, y: q.y + q.ny * r, nx: -q.nx, ny: -q.ny, edge: q.edge };
  }
  return outer(p, s, r);
}
function outer(p: Rect, s: number, r: number): Pt & { edge: number } {
  const P = perim(p); s = wrap(s, P);
  const C = [0, p.w, p.w + p.h, 2 * p.w + p.h];
  const CP = [[p.x, p.y], [p.x + p.w, p.y], [p.x + p.w, p.y + p.h], [p.x, p.y + p.h]];
  const c = Math.max(0.01, Math.min(r * 0.785, p.w / 2 - 0.05, p.h / 2 - 0.05));
  for (let k = 0; k < 4; k++) {
    let d = s - C[k]; if (k === 0 && d > P / 2) d -= P;
    if (Math.abs(d) < c) {
      const t = (d + c) / (2 * c);
      const prev = N[(k + 3) % 4];
      const a = Math.atan2(prev[1], prev[0]) + t * Math.PI / 2;
      return { x: CP[k][0], y: CP[k][1], nx: Math.cos(a), ny: Math.sin(a), edge: t < 0.5 ? (k + 3) % 4 : k };
    }
  }
  if (s < C[1]) return { x: p.x + s, y: p.y, nx: 0, ny: -1, edge: 0 };
  if (s < C[2]) return { x: p.x + p.w, y: p.y + (s - C[1]), nx: 1, ny: 0, edge: 1 };
  if (s < C[3]) return { x: p.x + p.w - (s - C[2]), y: p.y + p.h, nx: 0, ny: 1, edge: 2 };
  return { x: p.x, y: p.y + p.h - (s - C[3]), nx: -1, ny: 0, edge: 3 };
}

/** Perimeter position of the boundary point nearest to (x, y). */
export function sOf(p: Rect, x: number, y: number): number {
  const cx = Math.max(p.x, Math.min(p.x + p.w, x)), cy = Math.max(p.y, Math.min(p.y + p.h, y));
  const d = [Math.abs(cy - p.y), Math.abs(cx - (p.x + p.w)), Math.abs(cy - (p.y + p.h)), Math.abs(cx - p.x)];
  const e = d.indexOf(Math.min(...d));
  if (e === 0) return cx - p.x;
  if (e === 1) return p.w + (cy - p.y);
  if (e === 2) return p.w + p.h + (p.x + p.w - cx);
  return 2 * p.w + p.h + (p.y + p.h - cy);
}

/** Map a perimeter position onto a resized rect, keeping the same edge and relative place on it. */
export function remapS(old: Rect, nu: Rect, s: number): number {
  const P = perim(old); s = wrap(s, P);
  const E = [old.w, old.h, old.w, old.h], E2 = [nu.w, nu.h, nu.w, nu.h];
  let acc = 0, acc2 = 0;
  for (let e = 0; e < 4; e++) { if (s <= acc + E[e]) return acc2 + ((s - acc) / Math.max(1e-6, E[e])) * E2[e]; acc += E[e]; acc2 += E2[e]; }
  return 0;
}

export const inside = (r: Rect, x: number, y: number, pad = 0) => x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
export const contains = (a: Rect, b: Rect, tol = 1) => b.x >= a.x - tol && b.y >= a.y - tol && b.x + b.w <= a.x + a.w + tol && b.y + b.h <= a.y + a.h + tol;
