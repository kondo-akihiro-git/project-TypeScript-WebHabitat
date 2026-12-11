import type { SpeciesDef, Seg, DrawState, Palette } from './types';

// Flat, single-hue palettes (no black/white, no shading): body, outline and face are tints of one hue.
const PALETTES: Palette[] = [
  { id: 'matcha', name: 'まっちゃ', body: '#a9d18e', line: '#86b46a', dark: '#4f7a3a', premium: false },
  { id: 'lemon', name: 'レモン', body: '#f2dc7c', line: '#d9bf55', dark: '#8a7423', premium: true },
  { id: 'sakura', name: 'さくら', body: '#f4bccb', line: '#e397ad', dark: '#9c5166', premium: true },
  { id: 'sora', name: 'そら', body: '#acd3ee', line: '#86b9de', dark: '#3f6c8f', premium: true },
  { id: 'fuji', name: 'ふじ', body: '#cfbdec', line: '#ad97d9', dark: '#6a538f', premium: true },
];

function draw(ctx: CanvasRenderingContext2D, segs: Seg[], st: DrawState, pal: Palette, scale: number) {
  const n = segs.length;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // tiny stubby legs (true legs under 1-3, prolegs under 5-8 and the tail clasper)
  ctx.strokeStyle = pal.line; ctx.lineWidth = 2.2 * scale;
  for (let i = 1; i < n; i++) {
    if (i === 4) continue;
    const s = segs[i];
    const bx = s.x - s.nx * s.r * 0.75, by = s.y - s.ny * s.r * 0.75;
    const step = Math.sin(st.phase - i * 0.55) * st.walk;
    const ex = s.gx + s.tx * step * 1.6 * scale, ey = s.gy + s.ty * step * 1.6 * scale;
    const lx = bx + (ex - bx) * Math.min(1, (s.r * 0.55) / Math.max(1, Math.hypot(ex - bx, ey - by)));
    const ly = by + (ey - by) * Math.min(1, (s.r * 0.55) / Math.max(1, Math.hypot(ex - bx, ey - by)));
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(lx, ly); ctx.stroke();
  }
  // body: tail to head, flat circles with a same-hue outline -> soft scalloped silhouette
  ctx.lineWidth = 1.3 * scale;
  for (let i = n - 1; i >= 0; i--) {
    const s = segs[i];
    ctx.fillStyle = pal.body; ctx.strokeStyle = pal.line;
    ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r * (i === 0 ? 1.02 : 1.08), s.r, Math.atan2(s.ty, s.tx), 0, 6.2832); ctx.fill(); ctx.stroke();
  }
  // face
  const h = segs[0];
  const at = (a: number, b: number) => ({ x: h.x + h.tx * h.r * a + h.nx * h.r * b, y: h.y + h.ty * h.r * a + h.ny * h.r * b });
  // short antennae: two little nubs with round tips
  for (let k = 0; k < 2; k++) {
    const base = at(0.25 - k * 0.45, 0.82);
    const a = 0.35 + st.ant[k] * 0.6 + (k ? 0.25 : 0);
    const dx = h.nx * Math.cos(a) + h.tx * Math.sin(a), dy = h.ny * Math.cos(a) + h.ty * Math.sin(a);
    const len = h.r * 0.5;
    ctx.strokeStyle = pal.dark; ctx.lineWidth = 1.4 * scale;
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(base.x + dx * len, base.y + dy * len); ctx.stroke();
    ctx.fillStyle = pal.dark; ctx.beginPath(); ctx.arc(base.x + dx * len, base.y + dy * len, 1.3 * scale, 0, 6.3); ctx.fill();
  }
  // eye: a single small dot, or a short line when closed
  const e = at(0.42 + st.look.x * 0.08, 0.12 - st.look.y * 0.06);
  ctx.fillStyle = pal.dark; ctx.strokeStyle = pal.dark;
  const wow = st.wow ?? 0;
  if (wow > 0.05) {   // burst lines, like speed lines on a runner, but around the face
    ctx.strokeStyle = pal.dark; ctx.lineWidth = 1.5 * scale; ctx.lineCap = 'round'; ctx.globalAlpha *= Math.min(1, wow * 1.6);
    for (let k = 0; k < 4; k++) {
      const a = -0.9 + k * 0.6, ca = Math.cos(a), sa = Math.sin(a);
      const dx = h.tx * ca + h.nx * sa, dy = h.ty * ca + h.ny * sa, r0 = h.r * (1.35 + wow * 0.15), r1 = r0 + h.r * (0.5 + 0.2 * wow);
      ctx.beginPath(); ctx.moveTo(h.x + dx * r0, h.y + dy * r0); ctx.lineTo(h.x + dx * r1, h.y + dy * r1); ctx.stroke();
    }
    ctx.globalAlpha /= Math.min(1, wow * 1.6);
  }
  if (st.eye > 0.35) { ctx.beginPath(); ctx.ellipse(e.x, e.y, (1.35 + wow * 0.7) * scale, (1.35 + wow * 0.7) * scale * (0.5 + st.eye * 0.5), 0, 0, 6.3); ctx.fill(); }
  else { ctx.lineWidth = 1.2 * scale; ctx.beginPath(); ctx.moveTo(e.x - h.tx * 1.4 * scale, e.y - h.ty * 1.4 * scale); ctx.lineTo(e.x + h.tx * 1.4 * scale, e.y + h.ty * 1.4 * scale); ctx.stroke(); }
  // mouth: tiny dot that moves while eating
  const m = at(0.86, -0.32 - st.eating * 0.12);
  ctx.beginPath(); ctx.arc(m.x, m.y, 0.9 * scale, 0, 6.3); ctx.fill();
}

function drawFood(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, size: number, left: number) {
  // a flat leaf; "left" (0..1) shrinks it as it is eaten (bites from the tip)
  if (left <= 0.02) return;
  const L = size * (0.35 + 0.65 * left), W = size * 0.42;
  const air = (p as { rot?: number }).rot;
  ctx.save(); ctx.translate(p.x, p.y - W * 0.5); ctx.rotate(air !== undefined && !(p as { landed?: unknown }).landed ? air : -0.35);
  ctx.fillStyle = '#8fc46d'; ctx.strokeStyle = '#6a9e4c'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(-L / 2, 0); ctx.quadraticCurveTo(0, -W, L / 2, 0); ctx.quadraticCurveTo(0, W, -L / 2, 0); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-L / 2 - 2, 0); ctx.lineTo(L / 2 * 0.8, 0); ctx.stroke();
  ctx.restore();
}

export const CATERPILLAR: SpeciesDef = {
  id: 'caterpillar', name: 'いもむし', premium: false,
  radii: [5.6, 5.2, 5.1, 5.3, 5.5, 5.6, 5.5, 5.2, 4.7, 4.0],
  spacing: 6.6,
  speed: [14, 22],
  gait: { wave: 0.28, lift: 0.32, pulse: 0.8, freq: 1.05 },
  palettes: PALETTES,
  draw, drawFood,
};
