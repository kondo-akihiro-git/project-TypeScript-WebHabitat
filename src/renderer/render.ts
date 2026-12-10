import { Creature, N, RAD, SCALE, GAP, K } from '../creature/creature';
import type { Rect } from '../shared/types';

interface Seg { x: number; y: number; nx: number; ny: number; tx: number; ty: number; r: number; lift: number; pen: number; gx: number; gy: number }
const L = { x: -0.55, y: -0.83 }; // light from upper-left

function hsl(h: number, s: number, l: number, a = 1) { return `hsla(${h},${s}%,${l}%,${a})`; }
function rnd(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }


const PAL = [
  { body: [150, 62, 74], belly: [150, 70, 88], head: [340, 80, 82], accent: '#ff7eb6' },   // mint + pink
  { body: [340, 78, 82], belly: [345, 85, 92], head: [48, 95, 80], accent: '#ff5f9e' },     // pink + butter
  { body: [265, 70, 82], belly: [270, 80, 92], head: [330, 80, 84], accent: '#b58cff' },    // lavender
  { body: [28, 95, 80], belly: [32, 100, 91], head: [150, 60, 76], accent: '#ff9a5c' },     // peach + mint
];
const pal = (c: Creature) => PAL[c.seed % PAL.length];
export function layout(c: Creature): Seg[] {
  const segs: Seg[] = []; let cum = 0;
  const sp = c.spacing * (1 - 0.55 * c.curl) * (1 + c.stretch);
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    cum += i === 0 ? 0 : sp * (1 + c.walkAmt * 0.3 * Math.sin(c.phase * 6.28 - i * 0.75));
    const p = c.sample(c.off + cum);
    const breath = 1 + c.breath * 0.022 * (1 - t * 0.4);
    const sq = 1 + c.squash * 0.12 * Math.sin(Math.PI * t) - c.squash * 0.0;
    const r = RAD[i] * SCALE * breath * (1 + c.curl * 0.08) * sq;
    const wave = c.walkAmt * Math.max(0, Math.sin(c.phase * 6.28 - i * 0.75)) ** 1.2 * r * 0.85;
    const arch = Math.sin(Math.PI * t) * c.curl * r * 1.7;
    const head = c.headLift * r * 1.7 * Math.max(0, 1 - i / 3.2) ** 1.5;
    const lift = wave + arch + head;
    // hide / peek penetration
    const pen = c.u >= 0.999 && false ? 1 : Math.max(0, Math.min(1, c.uMode === 'in' ? c.u * K - i * GAP : c.u * K - (N - 1 - i) * GAP));
    const sink = pen * (r * 2.9);
    segs.push({
      x: p.x + p.nx * (r + lift - sink), y: p.y + p.ny * (r + lift - sink), nx: p.nx, ny: p.ny, tx: 0, ty: 0, r, lift, pen,
      gx: p.x, gy: p.y,
    });
  }
  for (let i = 0; i < N; i++) {
    const a = segs[Math.max(0, i - 1)], b = segs[Math.min(N - 1, i + 1)];
    let tx = a.x - b.x, ty = a.y - b.y; const l = Math.hypot(tx, ty) || 1; segs[i].tx = tx / l; segs[i].ty = ty / l;
  }
  return segs;
}


function seg(ctx: CanvasRenderingContext2D, s: Seg, c: Creature, i: number) {
  const P = pal(c), head = i === 0, col = head ? P.head : P.body;
  const rx = s.r * 1.1, ry = s.r, ang = Math.atan2(s.ty, s.tx);
  const g = ctx.createRadialGradient(s.x + L.x * s.r * 0.4, s.y + L.y * s.r * 0.45, s.r * 0.05, s.x, s.y, s.r * 1.1);
  g.addColorStop(0, hsl(col[0], col[1] - 8, Math.min(97, col[2] + 14)));
  g.addColorStop(0.55, hsl(col[0], col[1], col[2]));
  g.addColorStop(1, hsl(col[0], col[1] + 6, col[2] - 15));
  ctx.fillStyle = g; ctx.strokeStyle = hsl(col[0], col[1] + 10, col[2] - 30, 0.85); ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.ellipse(s.x, s.y, rx, ry, ang, 0, 6.2832); ctx.fill(); ctx.stroke();
  if (!head) {
    // creamy belly side + glossy highlight + polka dots on the back
    const bx = s.x - s.nx * s.r * 0.62, by = s.y - s.ny * s.r * 0.62;
    ctx.fillStyle = hsl(P.belly[0], P.belly[1], P.belly[2], 0.9); ctx.beginPath(); ctx.ellipse(bx, by, s.r * 0.7, s.r * 0.3, ang, 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.beginPath(); ctx.ellipse(s.x + L.x * s.r * 0.45, s.y + L.y * s.r * 0.5, s.r * 0.28, s.r * 0.16, ang - 0.6, 0, 6.3); ctx.fill();
    ctx.fillStyle = hsl(col[0] + 12, 90, 96, 0.8);
    for (const k of [-0.28, 0.28]) { const dx = s.x + s.nx * s.r * 0.5 + s.tx * s.r * k, dy = s.y + s.ny * s.r * 0.5 + s.ty * s.r * k; ctx.beginPath(); ctx.arc(dx, dy, s.r * 0.13, 0, 6.3); ctx.fill(); }
  }
}

function leg(ctx: CanvasRenderingContext2D, s: Seg, c: Creature, i: number) {
  const P = pal(c);
  const bx = s.x - s.nx * s.r * 0.7, by = s.y - s.ny * s.r * 0.7;
  const stepPh = Math.sin(c.phase * 6.28 - i * 0.75) * c.walkAmt;
  const lifted = Math.max(0, stepPh);
  const ex = s.gx + s.tx * (stepPh * 4.5) + s.nx * lifted * s.r * 0.55, ey = s.gy + s.ty * (stepPh * 4.5) + s.ny * lifted * s.r * 0.55;
  ctx.strokeStyle = hsl(P.belly[0], 60, 62, 1); ctx.lineWidth = 3.4 * SCALE * 1.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(ex, ey); ctx.stroke();
  ctx.fillStyle = P.accent; ctx.beginPath(); ctx.arc(ex, ey, 2.2 * SCALE * 1.2, 0, 6.3); ctx.fill();   // little round shoes
}

function eyeAt(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, open: number, lk: { x: number; y: number }, t: { x: number; y: number }, n: { x: number; y: number }) {
  if (open < 0.2) { // happy closed eye: ^ arc with lash
    ctx.strokeStyle = '#4a2b3a'; ctx.lineWidth = 1.7; ctx.lineCap = 'round'; ctx.beginPath();
    ctx.moveTo(x - t.x * r, y - t.y * r); ctx.quadraticCurveTo(x + n.x * r * 0.9, y + n.y * r * 0.9, x + t.x * r, y + t.y * r); ctx.stroke(); return;
  }
  const g = ctx.createRadialGradient(x + lk.x * r * 0.2, y + lk.y * r * 0.2, r * 0.1, x, y, r);
  g.addColorStop(0, '#6b3a52'); g.addColorStop(0.6, '#3a1f2d'); g.addColorStop(1, '#1d0f17');
  ctx.save(); ctx.translate(x, y); ctx.scale(1, 1 + 0.15 * open);
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.82, r * (0.9 * open + 0.1), Math.atan2(n.y, n.x) - Math.PI / 2 + Math.PI / 2 - Math.PI / 2 + Math.PI / 2, 0, 6.3); ctx.fill(); ctx.restore();
  const hx = x + lk.x * r * 0.15, hy = y + lk.y * r * 0.15;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx + L.x * r * 0.38, hy + L.y * r * 0.38, r * 0.3 * open, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.arc(hx - L.x * r * 0.3, hy - L.y * r * 0.3, r * 0.14 * open, 0, 6.3); ctx.fill();
  ctx.fillStyle = 'rgba(255,230,250,0.6)'; ctx.beginPath(); ctx.arc(hx + 0.05 * r, hy + 0.35 * r, r * 0.1, 0, 6.3); ctx.fill();
  // lashes
  ctx.strokeStyle = '#2a1520'; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.beginPath();
  const tx = x + n.x * r * 0.8, ty = y + n.y * r * 0.8;
  ctx.moveTo(tx - t.x * r * 0.3, ty - t.y * r * 0.3); ctx.lineTo(tx - t.x * r * 0.9 + n.x * r * 0.5, ty - t.y * r * 0.9 + n.y * r * 0.5);
  ctx.moveTo(tx + t.x * r * 0.3, ty + t.y * r * 0.3); ctx.lineTo(tx + t.x * r * 0.75 + n.x * r * 0.55, ty + t.y * r * 0.75 + n.y * r * 0.55); ctx.stroke();
}

function headDetails(ctx: CanvasRenderingContext2D, s: Seg, c: Creature) {
  const P = pal(c); const t = { x: s.tx, y: s.ty }, n = { x: s.nx, y: s.ny }, lk = c.look;
  const at = (a: number, b: number) => ({ x: s.x + t.x * s.r * a + n.x * s.r * b, y: s.y + t.y * s.r * a + n.y * s.r * b });
  // blush + smile
  const bl = at(0.28 + lk.x * 0.1, -0.38); ctx.fillStyle = 'rgba(255,120,160,0.45)'; ctx.beginPath(); ctx.ellipse(bl.x, bl.y, s.r * 0.26, s.r * 0.17, Math.atan2(t.y, t.x), 0, 6.3); ctx.fill();
  const m0 = at(0.62, -0.28), m1 = at(0.9, -0.22), mc = at(0.78, -0.52);
  ctx.strokeStyle = '#6b2f45'; ctx.lineWidth = 1.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(m0.x, m0.y); ctx.quadraticCurveTo(mc.x, mc.y, m1.x, m1.y); ctx.stroke();
  // big sparkly eye
  const e = at(0.42 + lk.x * 0.1, 0.18 - lk.y * 0.1);
  eyeAt(ctx, e.x, e.y, s.r * 0.4, c.eyeOpenFinal, lk, t, n);
  // bow on top-back of the head
  const bw = at(-0.35, 0.92), k = s.r * 0.42; const rot = Math.atan2(n.y, n.x);
  ctx.save(); ctx.translate(bw.x, bw.y); ctx.rotate(rot + Math.PI / 2 * 0 - Math.PI / 2 * 0);
  ctx.fillStyle = P.accent; ctx.strokeStyle = 'rgba(120,20,60,0.5)'; ctx.lineWidth = 0.9;
  for (const sg of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(k * 0.4, sg * k * 1.2, k * 1.1, sg * k * 0.55); ctx.quadraticCurveTo(k * 1.2, sg * -0.05, 0, 0); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, k * 0.24, 0, 6.3); ctx.fill(); ctx.restore();
  // antennae with heart-ball tips, independent springs
  for (let q = 0; q < 2; q++) {
    const a = c.ant[q]; const base = at(0.5 - q * 0.45, 0.8);
    const A = 0.5 + a.a + q * 0.3, len = s.r * 1.0;
    const d1 = { x: n.x * Math.cos(A) + t.x * Math.sin(A), y: n.y * Math.cos(A) + t.y * Math.sin(A) };
    const A2 = A + a.a * 0.8 + 0.3; const d2 = { x: n.x * Math.cos(A2) + t.x * Math.sin(A2), y: n.y * Math.cos(A2) + t.y * Math.sin(A2) };
    const m = { x: base.x + d1.x * len, y: base.y + d1.y * len }, tip = { x: m.x + d2.x * len * 0.8, y: m.y + d2.y * len * 0.8 };
    ctx.strokeStyle = hsl(P.head[0], 60, 50); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(m.x, m.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
    ctx.fillStyle = P.accent; ctx.beginPath(); ctx.arc(tip.x, tip.y, s.r * 0.19, 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(tip.x - 0.8, tip.y - 0.8, s.r * 0.06, 0, 6.3); ctx.fill();
  }
}

export function bounds(segs: Seg[], pad = 40): Rect {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const s of segs) { x0 = Math.min(x0, s.x - s.r); y0 = Math.min(y0, s.y - s.r); x1 = Math.max(x1, s.x + s.r); y1 = Math.max(y1, s.y + s.r); }
  return { x: x0 - pad, y: y0 - pad - 20, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 + 20 };
}

/** Draws one creature to the main context. ctx is in viewport CSS px; (ox, oy) is the scroll offset. */
export function drawCreature(ctx: CanvasRenderingContext2D, layer: HTMLCanvasElement, c: Creature, ox: number, oy: number, dpr: number, view: Rect) {
  const segs = layout(c);
  const b = bounds(segs);
  const bx = Math.floor(b.x), by = Math.floor(b.y);
  const lw = Math.ceil(b.w), lh = Math.ceil(b.h);
  if (layer.width < lw * dpr || layer.height < lh * dpr) { layer.width = Math.ceil(lw * dpr * 1.3); layer.height = Math.ceil(lh * dpr * 1.3); }
  const lc = layer.getContext('2d')!;
  lc.setTransform(1, 0, 0, 1, 0, 0); lc.clearRect(0, 0, layer.width, layer.height);
  lc.setTransform(dpr, 0, 0, dpr, -bx * dpr, -by * dpr);
  lc.lineCap = 'round'; lc.lineJoin = 'round';

  for (let i = N - 1; i >= 0; i--) {
    const s = segs[i];
    if (i === 1 || i === 3 || i === 5 || i === 7) leg(lc, s, c, i);
    seg(lc, s, c, i);
  }
  headDetails(lc, segs[0], c);
  // ---- composite onto the page canvas ----
  ctx.save();
  const occ = c.occluder;
  const anyPen = segs.some(s => s.pen > 0.02);
  if (occ && anyPen) {
    ctx.beginPath(); ctx.rect(-1e4, -1e4, 2e4, 2e4); ctx.rect(occ.x - ox, occ.y - oy, occ.w, occ.h); ctx.clip('evenodd');
  }
  // soft contact shadow
  for (let i = 0; i < N; i++) {
    const s = segs[i]; if (s.pen > 0.5) continue;
    const gx = s.gx - ox, gy = s.gy - oy; const h = Math.min(1, s.lift / (s.r * 1.3));
    const a = 0.3 * (1 - h * 0.6) * c.alpha * (1 - s.pen);
    const ang = Math.atan2(s.ny, s.nx) + Math.PI / 2;
    ctx.save(); ctx.translate(gx - s.nx * -0.0, gy); ctx.rotate(ang); ctx.scale(1, 0.26);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s.r * 1.5); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, s.r * 1.5, 0, 6.3); ctx.fill(); ctx.restore();
  }
  ctx.globalAlpha = c.alpha;
  ctx.drawImage(layer, 0, 0, lw * dpr, lh * dpr, bx - ox, by - oy, lw, lh);
  ctx.restore();
  void view;
}
