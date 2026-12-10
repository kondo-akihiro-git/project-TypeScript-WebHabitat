import { Creature, N, RAD, SCALE, GAP, K } from '../creature/creature';
import type { Rect } from '../shared/types';

interface Seg { x: number; y: number; nx: number; ny: number; tx: number; ty: number; r: number; lift: number; pen: number; gx: number; gy: number }
const L = { x: -0.55, y: -0.83 }; // light from upper-left

function hsl(h: number, s: number, l: number, a = 1) { return `hsla(${h},${s}%,${l}%,${a})`; }
function rnd(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

let speckle: CanvasPattern | null = null;
function getSpeckle(ctx: CanvasRenderingContext2D) {
  if (speckle) return speckle;
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const g = c.getContext('2d')!; const r = rnd(7);
  for (let i = 0; i < 520; i++) {
    const light = r() > 0.5; g.fillStyle = light ? `rgba(255,255,220,${0.05 + r() * 0.1})` : `rgba(10,30,0,${0.06 + r() * 0.12})`;
    g.beginPath(); g.arc(r() * 96, r() * 96, 0.5 + r() * 1.3, 0, 7); g.fill();
  }
  speckle = ctx.createPattern(c, 'repeat'); return speckle;
}

export function layout(c: Creature): Seg[] {
  const segs: Seg[] = [];
  const sp = c.spacing * (1 - 0.55 * c.curl) * (1 + c.stretch);
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const p = c.sample(c.off + i * sp);
    const breath = 1 + c.breath * 0.022 * (1 - t * 0.4);
    const sq = 1 + c.squash * 0.12 * Math.sin(Math.PI * t) - c.squash * 0.0;
    const r = RAD[i] * SCALE * breath * (1 + c.curl * 0.08) * sq;
    const wave = c.walkAmt * Math.max(0, Math.sin(c.phase * 6.28 - i * 0.75)) ** 1.4 * r * 0.5;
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

function seg(ctx: CanvasRenderingContext2D, s: Seg, hue: number, head: boolean) {
  const rx = s.r * 1.13, ry = s.r;
  const ang = Math.atan2(s.ty, s.tx);
  const g = ctx.createRadialGradient(s.x + L.x * s.r * 0.45, s.y + L.y * s.r * 0.5, s.r * 0.08, s.x, s.y, s.r * 1.15);
  if (head) { g.addColorStop(0, hsl(32 + hue, 62, 62)); g.addColorStop(0.45, hsl(26 + hue, 55, 38)); g.addColorStop(1, hsl(20 + hue, 55, 16)); }
  else { g.addColorStop(0, hsl(84 + hue, 62, 68)); g.addColorStop(0.4, hsl(92 + hue, 54, 47)); g.addColorStop(0.8, hsl(104 + hue, 50, 27)); g.addColorStop(1, hsl(112 + hue, 48, 15)); }
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(s.x, s.y, rx, ry, ang, 0, 6.2832); ctx.fill();
  // subsurface-ish rim on the shadow side
  ctx.strokeStyle = head ? 'rgba(255,190,110,0.22)' : 'rgba(190,255,120,0.16)'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.ellipse(s.x - L.x * 0.5, s.y - L.y * 0.5, rx * 0.93, ry * 0.93, ang, 0.4, 2.2); ctx.stroke();
  // crease between segments
  if (!head) { ctx.strokeStyle = 'rgba(15,35,5,0.45)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(s.x, s.y, rx, ry, ang, 0, 6.2832); ctx.stroke(); }
}

function leg(ctx: CanvasRenderingContext2D, s: Seg, c: Creature, i: number, claw: boolean) {
  const bx = s.x - s.nx * s.r * 0.72, by = s.y - s.ny * s.r * 0.72;
  const lifted = Math.min(1, s.lift / (s.r * 0.6));
  const stepPh = Math.sin(c.phase * 6.28 * 1 - i * 0.75) * c.walkAmt;
  const ex = s.gx + s.tx * stepPh * 3.2 - s.nx * 0.5 + s.nx * lifted * s.r * 0.3, ey = s.gy + s.ty * stepPh * 3.2 - s.ny * 0.5 + s.ny * lifted * s.r * 0.3;
  const w0 = (claw ? 2.3 : 3.6) * SCALE * 1.25, w1 = (claw ? 0.7 : 2.7) * SCALE * 1.25;
  const px = -s.ny, py = s.nx;
  const g = ctx.createLinearGradient(bx, by, ex, ey);
  g.addColorStop(0, claw ? '#3a2a1a' : '#5c7a2e'); g.addColorStop(1, claw ? '#150d06' : '#2c3d14');
  ctx.fillStyle = g; ctx.beginPath();
  ctx.moveTo(bx + px * w0, by + py * w0); ctx.lineTo(ex + px * w1, ey + py * w1);
  ctx.quadraticCurveTo(ex + s.nx * -1.1, ey + s.ny * -1.1, ex - px * w1, ey - py * w1);
  ctx.lineTo(bx - px * w0, by - py * w0); ctx.closePath(); ctx.fill();
  if (!claw) { ctx.strokeStyle = 'rgba(210,190,130,0.55)'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(ex + px * w1, ey + py * w1); ctx.lineTo(ex - px * w1, ey - py * w1); ctx.stroke(); }
}

function hairs(ctx: CanvasRenderingContext2D, s: Seg, i: number, c: Creature) {
  const r = rnd(c.seed + i * 977);
  ctx.strokeStyle = 'rgba(240,248,200,0.62)'; ctx.lineWidth = 0.7; ctx.beginPath();
  const sway = Math.sin(c.t * 1.6 + i) * 0.1;
  for (let k = 0; k < 5; k++) {
    const a = (r() - 0.5) * 2.5 + sway;
    const dx = s.nx * Math.cos(a) - s.ny * Math.sin(a), dy = s.ny * Math.cos(a) + s.nx * Math.sin(a);
    if (dx * s.nx + dy * s.ny < 0.1) continue;
    const l = (3.5 + r() * 4.5) * SCALE * 1.2;
    ctx.moveTo(s.x + dx * s.r * 0.98, s.y + dy * s.r * 0.98);
    ctx.quadraticCurveTo(s.x + dx * (s.r + l * 0.5) + s.tx * 1.4, s.y + dy * (s.r + l * 0.5) + s.ty * 1.4, s.x + dx * (s.r + l) + s.tx * 2, s.y + dy * (s.r + l) + s.ty * 2);
  }
  ctx.stroke();
}

function markings(ctx: CanvasRenderingContext2D, s: Seg, i: number) {
  // dorsal pale stripe
  const bx = s.x + s.nx * s.r * 0.6, by = s.y + s.ny * s.r * 0.6;
  const g = ctx.createRadialGradient(bx, by, 0, bx, by, s.r * 0.6);
  g.addColorStop(0, 'rgba(238,232,130,0.55)'); g.addColorStop(1, 'rgba(238,232,130,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(bx, by, s.r * 0.75, s.r * 0.38, Math.atan2(s.ty, s.tx), 0, 6.3); ctx.fill();
  if (i >= 1) { // spiracle with a faint ring
    const sx = s.x - s.nx * s.r * 0.05 + s.tx * s.r * 0.1, sy = s.y - s.ny * s.r * 0.05 + s.ty * s.r * 0.1;
    ctx.fillStyle = 'rgba(255,214,120,0.5)'; ctx.beginPath(); ctx.ellipse(sx, sy, s.r * 0.2, s.r * 0.14, Math.atan2(s.ty, s.tx), 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(30,22,10,0.9)'; ctx.beginPath(); ctx.ellipse(sx, sy, s.r * 0.13, s.r * 0.085, Math.atan2(s.ty, s.tx), 0, 6.3); ctx.fill();
  }
}

function headDetails(ctx: CanvasRenderingContext2D, s: Seg, c: Creature) {
  const t = { x: s.tx, y: s.ty }, n = { x: s.nx, y: s.ny };
  const lk = c.look;
  // mandible
  ctx.strokeStyle = 'rgba(20,10,5,0.85)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(s.x + t.x * s.r * 0.95 - n.x * s.r * 0.15, s.y + t.y * s.r * 0.95 - n.y * s.r * 0.15);
  ctx.lineTo(s.x + t.x * s.r * 0.9 - n.x * s.r * 0.5, s.y + t.y * s.r * 0.9 - n.y * s.r * 0.5); ctx.stroke();
  // eye
  const ex = s.x + t.x * s.r * (0.38 + lk.x * 0.12) + n.x * s.r * (0.22 - lk.y * 0.12);
  const ey = s.y + t.y * s.r * (0.38 + lk.x * 0.12) + n.y * s.r * (0.22 - lk.y * 0.12);
  const er = s.r * 0.36;
  ctx.save(); ctx.beginPath(); ctx.arc(ex, ey, er, 0, 6.3); ctx.clip();
  const g = ctx.createRadialGradient(ex, ey, er * 0.1, ex, ey, er);
  g.addColorStop(0, '#050403'); g.addColorStop(0.55, '#150c05'); g.addColorStop(0.82, 'rgba(176,112,28,0.95)'); g.addColorStop(1, 'rgba(70,40,10,1)');
  ctx.fillStyle = g; ctx.fillRect(ex - er, ey - er, er * 2, er * 2);
  // pupil follows gaze
  ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(ex + (t.x * lk.x + n.x * lk.y) * er * 0.18, ey + (t.y * lk.x + n.y * lk.y) * er * 0.18, er * 0.5, 0, 6.3); ctx.fill();
  // eyelid
  const closed = 1 - c.eyeOpenFinal;
  if (closed > 0.01) {
    const lid = ctx.createLinearGradient(ex + n.x * er, ey + n.y * er, ex - n.x * er, ey - n.y * er);
    lid.addColorStop(0, hsl(28, 50, 38)); lid.addColorStop(1, hsl(24, 52, 28));
    ctx.fillStyle = lid; ctx.beginPath();
    const cut = -er + closed * 2 * er; // along -n from top
    const ang = Math.atan2(s.ty, s.tx);
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(Math.atan2(n.y, n.x) + Math.PI / 2 - 0); // y axis along -n? align
    ctx.fillStyle = lid; ctx.fillRect(-er * 1.2, -er * 1.2, er * 2.4, er * 1.2 + cut + er * 0.0 + er * 0);
    ctx.restore(); void ang;
  }
  ctx.restore();
  // glossy specular highlights (cornea)
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(ex + L.x * er * 0.45, ey + L.y * er * 0.45, er * 0.2 * (c.eyeOpenFinal * 0.8 + 0.2), 0, 6.3); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.arc(ex - L.x * er * 0.35, ey - L.y * er * 0.35, er * 0.1, 0, 6.3); ctx.fill();
  // antennae: two-joint, independent springs
  for (let k = 0; k < 2; k++) {
    const a = c.ant[k]; const base = { x: s.x + t.x * s.r * (0.55 - k * 0.28) + n.x * s.r * (0.78 - k * 0.04), y: s.y + t.y * s.r * (0.55 - k * 0.28) + n.y * s.r * (0.78 - k * 0.04) };
    const A = 0.55 + a.a + k * 0.25, len = s.r * (1.05 - k * 0.12);
    const d1 = { x: n.x * Math.cos(A) + t.x * Math.sin(A), y: n.y * Math.cos(A) + t.y * Math.sin(A) };
    const A2 = A + a.a * 0.7 + 0.35; const d2 = { x: n.x * Math.cos(A2) + t.x * Math.sin(A2), y: n.y * Math.cos(A2) + t.y * Math.sin(A2) };
    const m = { x: base.x + d1.x * len, y: base.y + d1.y * len }, tip = { x: m.x + d2.x * len * 0.8, y: m.y + d2.y * len * 0.8 };
    ctx.strokeStyle = k ? 'rgba(60,40,18,0.8)' : '#3a2812'; ctx.lineWidth = 1.5 * SCALE * 1.2 - 0.0 + (k ? -0.2 : 0.2);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(m.x, m.y); ctx.lineWidth -= 0.4; ctx.lineTo(tip.x, tip.y); ctx.stroke();
    ctx.fillStyle = '#2a1c0c'; ctx.beginPath(); ctx.arc(tip.x, tip.y, 1.2, 0, 6.3); ctx.fill();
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

  const hue = c.hue;
  for (let i = N - 1; i >= 0; i--) {
    const s = segs[i];
    if (i >= 1 && i <= 3) leg(lc, s, c, i, true);
    if (i >= 5 && i <= 8) leg(lc, s, c, i, false);
    if (i === N - 1) leg(lc, s, c, i, false);
    seg(lc, s, hue, i === 0);
    if (i > 0) { markings(lc, s, i); hairs(lc, s, i, c); } else hairs(lc, s, 0, c);
  }
  headDetails(lc, segs[0], c);
  // skin speckle texture, only where the creature has been painted
  lc.save(); lc.globalCompositeOperation = 'source-atop'; const pat = getSpeckle(lc);
  if (pat) { lc.fillStyle = pat; lc.fillRect(bx, by, lw, lh); }
  // ambient occlusion towards the surface
  lc.restore();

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
