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
    ctx.strokeStyle = pal.dark; ctx.lineWidth = 1.9 * scale; ctx.lineCap = 'round'; ctx.globalAlpha *= Math.min(1, wow * 1.6);
    for (let k = 0; k < 3; k++) {
      const a = 0.55 + k * 0.5, ca = Math.cos(a), sa = Math.sin(a);   // three lines fanned up and forward, none below
      const dx = h.tx * ca + h.nx * sa, dy = h.ty * ca + h.ny * sa, r0 = h.r * (1.3 + wow * 0.2), r1 = r0 + h.r * (0.75 + 0.3 * wow);
      ctx.beginPath(); ctx.moveTo(h.x + dx * r0, h.y + dy * r0); ctx.lineTo(h.x + dx * r1, h.y + dy * r1); ctx.stroke();
    }
    ctx.globalAlpha /= Math.min(1, wow * 1.6);
  }
  if (st.eye > 0.35) { ctx.beginPath(); ctx.ellipse(e.x, e.y, (1.35 + wow * 0.7) * scale, (1.35 + wow * 0.7) * scale * (0.5 + st.eye * 0.5), 0, 0, 6.3); ctx.fill(); }
  else { ctx.lineWidth = 1.2 * scale; ctx.beginPath(); ctx.moveTo(e.x - h.tx * 1.4 * scale, e.y - h.ty * 1.4 * scale); ctx.lineTo(e.x + h.tx * 1.4 * scale, e.y + h.ty * 1.4 * scale); ctx.stroke(); }
  // mouth: tiny dot that moves while eating
  const m = at(0.86, -0.32 - st.eating * 0.12);
  // chewing: the mouth opens wide, then shuts
  ctx.beginPath(); ctx.ellipse(m.x, m.y, (0.9 + st.eating * 1.5) * scale, (0.9 + st.eating * 2.1) * scale, Math.atan2(h.ty, h.tx), 0, 6.3); ctx.fill();
}

export function drawFood(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, size: number, left: number) {
  // five flat, shadeless foods (kind 0..4); "left" (0..1) shrinks it as it is eaten
  if (left <= 0.02) return;
  const f = p as { rot?: number; landed?: unknown; kind?: number };
  const k = (f.kind ?? 0) % 5, z = size * (0.4 + 0.6 * left), lw = Math.max(1, size * 0.08);
  ctx.save(); ctx.translate(p.x, p.y - z * 0.3);
  ctx.rotate(f.rot !== undefined && !f.landed ? f.rot : (k === 0 || k === 1 ? -0.3 : 0));
  ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const dot = (x: number, y: number, r: number, c: string) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.3); ctx.fill(); };
  if (k === 0) {            // a leaf: pointed, with a midrib and side veins and a short stalk
    const L = z * 1.05, W = z * 0.42;
    ctx.fillStyle = '#8fc46d'; ctx.strokeStyle = '#5f9444';
    ctx.beginPath(); ctx.moveTo(-L / 2, 0); ctx.bezierCurveTo(-L * 0.25, -W * 1.25, L * 0.2, -W * 1.1, L / 2, 0); ctx.bezierCurveTo(L * 0.2, W * 1.1, -L * 0.25, W * 1.25, -L / 2, 0); ctx.fill(); ctx.stroke();
    ctx.lineWidth = lw * 0.8; ctx.beginPath(); ctx.moveTo(-L / 2 - z * 0.14, 0); ctx.lineTo(L * 0.42, 0);
    for (const x of [-0.18, 0.05, 0.26]) { ctx.moveTo(L * x, 0); ctx.lineTo(L * (x + 0.14), -W * 0.62); ctx.moveTo(L * x, 0); ctx.lineTo(L * (x + 0.14), W * 0.62); }
    ctx.stroke();
  } else if (k === 1) {     // a round clover-like leaf: three lobes
    ctx.fillStyle = '#a3d27e'; ctx.strokeStyle = '#6a9e4c';
    for (let n = 0; n < 3; n++) { const a = -1.57 + n * 2.09; ctx.beginPath(); ctx.arc(Math.cos(a) * z * 0.27, Math.sin(a) * z * 0.27, z * 0.27, 0, 6.3); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = '#a3d27e'; ctx.beginPath(); ctx.arc(0, 0, z * 0.2, 0, 6.3); ctx.fill();
    ctx.strokeStyle = '#6a9e4c'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, z * 0.5); ctx.stroke();
  } else if (k === 2) {     // a strawberry: red heart-ish body, green cap, tiny seeds
    const w = z * 0.42;
    ctx.fillStyle = '#e8625a'; ctx.strokeStyle = '#c24a44';
    ctx.beginPath(); ctx.moveTo(0, z * 0.5); ctx.bezierCurveTo(-w * 1.5, z * 0.15, -w * 1.2, -z * 0.4, 0, -z * 0.25); ctx.bezierCurveTo(w * 1.2, -z * 0.4, w * 1.5, z * 0.15, 0, z * 0.5); ctx.fill(); ctx.stroke();
    for (const [x, y] of [[-0.18, 0], [0.18, 0], [0, 0.14], [-0.1, 0.3], [0.1, 0.3]]) dot(x * z, y * z - z * 0.05, lw * 0.6, '#ffe3a1');
    ctx.fillStyle = '#6fae4b'; ctx.beginPath(); ctx.moveTo(0, -z * 0.22); ctx.lineTo(-w * 0.9, -z * 0.38); ctx.lineTo(-w * 0.25, -z * 0.28); ctx.lineTo(0, -z * 0.5); ctx.lineTo(w * 0.25, -z * 0.28); ctx.lineTo(w * 0.9, -z * 0.38); ctx.closePath(); ctx.fill();
  } else if (k === 3) {     // a flower: five round petals around a yellow heart
    ctx.fillStyle = '#f7a8c4'; ctx.strokeStyle = '#df7fa3';
    for (let n = 0; n < 5; n++) { const a = -1.57 + n * 1.2566; ctx.beginPath(); ctx.arc(Math.cos(a) * z * 0.27, Math.sin(a) * z * 0.27, z * 0.2, 0, 6.3); ctx.fill(); ctx.stroke(); }
    dot(0, 0, z * 0.14, '#ffd45e');
  } else {                  // an apple wedge: red skin, pale flesh, one seed
    ctx.fillStyle = '#f6e7b4'; ctx.strokeStyle = '#d9574f';
    ctx.beginPath(); ctx.moveTo(-z * 0.5, -z * 0.12); ctx.quadraticCurveTo(0, z * 0.78, z * 0.5, -z * 0.12); ctx.closePath(); ctx.fill();
    ctx.lineWidth = lw * 1.6; ctx.beginPath(); ctx.moveTo(-z * 0.5, -z * 0.12); ctx.quadraticCurveTo(0, z * 0.78, z * 0.5, -z * 0.12); ctx.stroke();
    ctx.lineWidth = lw; ctx.strokeStyle = '#e9d68e'; ctx.beginPath(); ctx.moveTo(-z * 0.5, -z * 0.12); ctx.lineTo(z * 0.5, -z * 0.12); ctx.stroke();
    ctx.save(); ctx.translate(0, z * 0.12); ctx.rotate(0.3); ctx.fillStyle = '#8a5a3c'; ctx.beginPath(); ctx.ellipse(0, 0, z * 0.06, z * 0.1, 0, 0, 6.3); ctx.fill(); ctx.restore();
  }
  ctx.restore();
}

export const CATERPILLAR: SpeciesDef = {
  id: 'caterpillar', name: 'いもむし', premium: false,
  radii: [5.6, 5.2, 5.1, 5.3, 5.5, 5.6, 5.5, 5.2, 4.7, 4.0],
  spacing: 6.6,
  tumble: { time: [4, 7], tries: 3, rock: 0.3, hop: 0.6 },   // on its back it squirms and humps its body, then rolls over
  speed: [14, 22],
  gait: { wave: 0.28, lift: 0.32, pulse: 0.8, freq: 1.05 },
  palettes: PALETTES,
  draw, drawFood,
};
