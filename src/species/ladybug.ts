import type { SpeciesDef, Seg, DrawState, Palette } from './types';
import { drawFood } from './caterpillar';

// Flat palettes: body = shell, line = shell outline / seam, dark = head, spots, legs. No black/white, no shading.
const PALETTES: Palette[] = [
  { id: 'aka', name: 'あか', body: '#f0a79a', line: '#d9776a', dark: '#7a3a34', premium: false },
  { id: 'lemon', name: 'レモン', body: '#f6e8a6', line: '#e2c960', dark: '#8a7423', premium: true },
  { id: 'sakura', name: 'さくら', body: '#f8d3dd', line: '#ec9fb6', dark: '#9c5166', premium: true },
  { id: 'sora', name: 'そら', body: '#cde5f5', line: '#8fc0e3', dark: '#3f6c8f', premium: true },
  { id: 'fuji', name: 'ふじ', body: '#e1d6f3', line: '#b9a3df', dark: '#6a538f', premium: true },
];

const pos = (r: number) => Math.max(0.01, r);   // a squashed / hiding segment can report a tiny or negative radius; canvas arc() throws on that

function draw(ctx: CanvasRenderingContext2D, segs: Seg[], st: DrawState, pal: Palette, scale: number) {
  const n = segs.length;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // six short legs that step (under the shell, so only the tips show)
  ctx.strokeStyle = pal.dark; ctx.lineWidth = 1.7 * scale;
  for (let i = 1; i < Math.min(n, 4); i++) {
    const s = segs[i], step = Math.sin(st.phase - i * 1.3) * st.walk;
    const bx = s.x - s.nx * s.r * 0.55, by = s.y - s.ny * s.r * 0.55;
    const ex = bx - s.nx * s.r * 0.55 + s.tx * step * 1.8 * scale, ey = by - s.ny * s.r * 0.55 + s.ty * step * 1.8 * scale;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(ex, ey); ctx.stroke();
  }
  // shell: one round silhouette (outline first, fill on top), raised a little off the ground
  const up = (s: Seg) => s.r * 0.25;
  ctx.lineWidth = 1.3 * scale; ctx.strokeStyle = pal.line; ctx.fillStyle = pal.body;
  for (let i = n - 1; i >= 1; i--) { const s = segs[i]; ctx.beginPath(); ctx.arc(s.x + s.nx * up(s), s.y + s.ny * up(s), pos(s.r + 0.65 * scale), 0, 6.2832); ctx.stroke(); }
  for (let i = n - 1; i >= 1; i--) { const s = segs[i]; ctx.beginPath(); ctx.arc(s.x + s.nx * up(s), s.y + s.ny * up(s), pos(s.r), 0, 6.2832); ctx.fill(); }
  // centre seam and spots (fixed on the shell, in the shell's own frame)
  const a = segs[1], z = segs[n - 1];
  const sx = (s: Seg, u: number, v: number) => ({ x: s.x + s.nx * (up(s) + v * s.r) + s.tx * u * s.r, y: s.y + s.ny * (up(s) + v * s.r) + s.ty * u * s.r });
  ctx.strokeStyle = pal.line; ctx.lineWidth = 1.2 * scale; ctx.beginPath();
  const p0 = sx(a, 0, 0.9), p1 = sx(z, 0, -0.1); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
  ctx.fillStyle = pal.dark;
  const spots: [number, number, number, number][] = [[1, -0.1, 0.35, 0.28], [1, 0.45, 0.4, -0.25], [2, -0.35, 0.3, 0.2], [2, 0.3, 0.35, -0.1], [3, -0.25, 0.3, 0.3]];
  for (const [i, u, v, r] of spots) {
    if (i >= n) continue;
    const s = segs[i], c = sx(s, 0.1 * u, v + 0.35), rr = s.r * r * 1.2;
    const q = { x: c.x + s.tx * u * s.r * 0.6, y: c.y + s.ty * u * s.r * 0.6 };
    ctx.beginPath(); ctx.arc(q.x, q.y, pos(rr), 0, 6.2832); ctx.fill();
  }
  // head: a small dark round head in front of the shell, two antennae, two little eyes
  const h = segs[0];
  const at = (u: number, v: number) => ({ x: h.x + h.tx * h.r * u + h.nx * h.r * v, y: h.y + h.ty * h.r * u + h.ny * h.r * v });
  for (let k = 0; k < 2; k++) {
    const base = at(0.55, 0.3 + k * 0.7), ang = 0.3 + k * 0.55 + st.ant[k] * 0.4;
    const dx = h.tx * Math.cos(ang) + h.nx * Math.sin(ang), dy = h.ty * Math.cos(ang) + h.ny * Math.sin(ang);
    const tx = base.x + dx * h.r * 1.5, ty = base.y + dy * h.r * 1.5;
    ctx.strokeStyle = pal.dark; ctx.lineWidth = 1.2 * scale; ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.fillStyle = pal.dark; ctx.beginPath(); ctx.arc(tx, ty, pos(0.9 * scale), 0, 6.3); ctx.fill();
  }
  ctx.fillStyle = pal.dark; ctx.beginPath(); ctx.arc(h.x + h.nx * h.r * 0.2, h.y + h.ny * h.r * 0.2, pos(h.r * 1.05), 0, 6.2832); ctx.fill();
  const wowK = st.wow ?? 0;
  ctx.fillStyle = pal.body;
  for (let k = 0; k < 2; k++) {
    const e = at(0.35 + st.look.x * 0.1, 0.25 + k * 0.5);
    ctx.beginPath(); ctx.ellipse(e.x, e.y, (0.9 + wowK * 0.4) * scale, (0.9 + wowK * 0.4) * scale * (0.3 + st.eye * 0.7), Math.atan2(h.ty, h.tx), 0, 6.3); ctx.fill();
  }
  // burst lines when delighted; the mouth opens while eating
  ctx.strokeStyle = pal.dark;
  if (wowK > 0.05) {
    ctx.lineWidth = 1.9 * scale; ctx.globalAlpha *= Math.min(1, wowK * 1.6);
    for (let k = 0; k < 3; k++) {
      const an = 0.55 + k * 0.5, ca = Math.cos(an), sa = Math.sin(an);
      const dx = h.tx * ca + h.nx * sa, dy = h.ty * ca + h.ny * sa, r0 = h.r * (2.7 + wowK * 0.2), r1 = r0 + h.r * (0.85 + 0.3 * wowK);
      ctx.beginPath(); ctx.moveTo(h.x + dx * r0, h.y + dy * r0); ctx.lineTo(h.x + dx * r1, h.y + dy * r1); ctx.stroke();
    }
    ctx.globalAlpha /= Math.min(1, wowK * 1.6);
  }
  if (st.eating > 0.05) {
    const m = at(0.95, 0.1); ctx.fillStyle = pal.body;
    ctx.beginPath(); ctx.ellipse(m.x, m.y, (0.5 + st.eating * 1.2) * scale, (0.5 + st.eating * 1.5) * scale, Math.atan2(h.ty, h.tx), 0, 6.3); ctx.fill();
  }
}

export const LADYBUG: SpeciesDef = {
  id: 'ladybug', name: 'てんとうむし', premium: false,
  radii: [3.2, 5.0, 5.8, 5.4, 4.0],
  spacing: 3.2,
  speed: [14, 24],
  gait: { wave: 0.03, lift: 0.1, pulse: 0.1, freq: 1.6 },
  palettes: PALETTES,
  draw, drawFood,
};
