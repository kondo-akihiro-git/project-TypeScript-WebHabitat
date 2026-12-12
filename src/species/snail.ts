import type { SpeciesDef, Seg, DrawState, Palette } from './types';
import { drawFood } from './caterpillar';

// Flat, single-hue palettes (same ids as the caterpillar, so the popup's colour names are shared):
// foot = body, shell = line, spiral / eyes / mouth = dark. No black/white, no shading.
const PALETTES: Palette[] = [
  { id: 'matcha', name: 'まっちゃ', body: '#cfe3a8', line: '#a6c47a', dark: '#5d7a35', premium: false },
  { id: 'lemon', name: 'レモン', body: '#f6e8a6', line: '#e2c960', dark: '#8a7423', premium: true },
  { id: 'sakura', name: 'さくら', body: '#f8d3dd', line: '#ec9fb6', dark: '#9c5166', premium: true },
  { id: 'sora', name: 'そら', body: '#cde5f5', line: '#8fc0e3', dark: '#3f6c8f', premium: true },
  { id: 'fuji', name: 'ふじ', body: '#e1d6f3', line: '#b9a3df', dark: '#6a538f', premium: true },
];

const SHELL = 4;   // the shell sits on this segment (head = 0, tail = last)

function draw(ctx: CanvasRenderingContext2D, segs: Seg[], st: DrawState, pal: Palette, scale: number) {
  const n = segs.length;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // foot: one soft silhouette, outline first, then the fill on top so the joins disappear
  ctx.lineWidth = 1.3 * scale; ctx.strokeStyle = pal.line; ctx.fillStyle = pal.body;
  for (let i = n - 1; i >= 0; i--) { const s = segs[i]; ctx.beginPath(); ctx.arc(s.x, s.y, s.r + 0.65 * scale, 0, 6.2832); ctx.stroke(); }
  for (let i = n - 1; i >= 0; i--) { const s = segs[i]; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.2832); ctx.fill(); }
  const h = segs[0];
  const at = (a: number, b: number) => ({ x: h.x + h.tx * h.r * a + h.nx * h.r * b, y: h.y + h.ty * h.r * a + h.ny * h.r * b });
  // eye stalks: two soft stems that sway, an eye dot on each tip (drooping and shorter while the eye is shut)
  const open = st.eye > 0.35;
  for (let k = 0; k < 2; k++) {
    const base = at(-0.35 + k * 1.05, 0.78);
    const a = -0.3 + k * 0.75 + st.ant[k] * 0.45;
    const dx = h.nx * Math.cos(a) + h.tx * Math.sin(a), dy = h.ny * Math.cos(a) + h.ty * Math.sin(a);
    const len = h.r * (open ? 1.9 : 1.2);
    const tx = base.x + dx * len + h.tx * st.look.x * 0.6 * scale, ty = base.y + dy * len - st.look.y * 0.5 * scale;
    ctx.strokeStyle = pal.line; ctx.lineWidth = 2.8 * scale; ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.strokeStyle = pal.body; ctx.lineWidth = 1.5 * scale; ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(tx, ty); ctx.stroke();
    const wowK = st.wow ?? 0;
    ctx.fillStyle = pal.dark; ctx.beginPath(); ctx.ellipse(tx, ty, (1.5 + wowK * 0.6) * scale, (1.5 + wowK * 0.6) * scale * (0.45 + st.eye * 0.55), Math.atan2(h.ty, h.tx), 0, 6.3); ctx.fill();
  }
  // shell: a round shell with a spiral, standing on the back
  const b = segs[Math.min(SHELL, n - 1)], Rs = b.r * 2.0;
  const cx = b.x + b.nx * (b.r * 0.2 + Rs * 0.78), cy = b.y + b.ny * (b.r * 0.2 + Rs * 0.78);
  ctx.fillStyle = pal.line; ctx.strokeStyle = pal.dark; ctx.lineWidth = 1.3 * scale;
  ctx.beginPath(); ctx.arc(cx, cy, Rs, 0, 6.2832); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 1.5 * scale; ctx.beginPath();
  const turns = 2.1 * 6.2832;
  for (let a = 0; a <= turns; a += 0.18) {
    const rad = Rs * (0.1 + 0.72 * a / turns), u = Math.cos(a) * rad, v = Math.sin(a) * rad;
    const x = cx + b.tx * u + b.nx * v, y = cy + b.ty * u + b.ny * v;
    if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // mouth: tiny dot at the front that opens while eating; burst lines when delighted
  ctx.fillStyle = pal.dark; ctx.strokeStyle = pal.dark;
  const wow = st.wow ?? 0;
  if (wow > 0.05) {
    ctx.lineWidth = 1.9 * scale; ctx.globalAlpha *= Math.min(1, wow * 1.6);
    for (let k = 0; k < 3; k++) {
      const a = 0.55 + k * 0.5, ca = Math.cos(a), sa = Math.sin(a);
      const dx = h.tx * ca + h.nx * sa, dy = h.ty * ca + h.ny * sa, r0 = h.r * (2.7 + wow * 0.2), r1 = r0 + h.r * (0.85 + 0.3 * wow);
      ctx.beginPath(); ctx.moveTo(h.x + dx * r0, h.y + dy * r0); ctx.lineTo(h.x + dx * r1, h.y + dy * r1); ctx.stroke();
    }
    ctx.globalAlpha /= Math.min(1, wow * 1.6);
  }
  const m = at(0.82, -0.2 - st.eating * 0.1);
  ctx.beginPath(); ctx.ellipse(m.x, m.y, (0.8 + st.eating * 1.4) * scale, (0.8 + st.eating * 1.9) * scale, Math.atan2(h.ty, h.tx), 0, 6.3); ctx.fill();
}

/** The foot rings and the round shell standing on its back: exactly the drawn shape. */
function hit(segs: Seg[], x: number, y: number, scale: number): boolean {
  if (segs.some(s => Math.hypot(s.x - x, s.y - y) <= s.r + 0.65 * scale)) return true;
  const b = segs[Math.min(SHELL, segs.length - 1)], Rs = b.r * 2.0;
  return Math.hypot(b.x + b.nx * (b.r * 0.2 + Rs * 0.78) - x, b.y + b.ny * (b.r * 0.2 + Rs * 0.78) - y) <= Rs + 0.65 * scale;
}

export const SNAIL: SpeciesDef = {
  id: 'snail', name: 'かたつむり', premium: false,
  radii: [4.3, 4.6, 4.8, 4.9, 4.7, 4.2, 3.4, 2.4],
  spacing: 3.7,
  tumble: { time: [7, 11], tries: 2, rock: 0.2, hop: 0.3 },   // heavy shell: slow, big tries, a small heave at the end
  height: 14,
  speed: [8, 13],
  gait: { wave: 0.1, lift: 0.04, pulse: 0.3, freq: 0.7 },
  palettes: PALETTES,
  draw, drawFood, hit,
};
