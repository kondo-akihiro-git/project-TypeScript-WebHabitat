import { Creature, GAP, type Food } from '../creature/creature';
import type { Seg, Palette } from '../species/types';
import type { TextLayer } from '../shared/types';

/** Lay the body out along the trail: peristaltic wave (tail → head), curl, hide/peek penetration. */
export function layout(c: Creature): Seg[] {
  const N = c.N, g = c.sp.gait, K = 1 + (N - 1) * GAP;
  const segs: Seg[] = [];
  const bump = (i: number) => Math.max(0, Math.sin(c.phase + i * 0.62)) ** 2;
  let cum = 0;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    if (i > 0) cum += c.spacing * (1 - 0.55 * c.curl) * (1 + c.stretch) * (1 - g.wave * c.gaitA * c.walkAmt * bump(i - 0.5));
    const p = c.sample(cum);
    const r = c.sp.radii[i] * c.scale * (1 + c.breath * 0.02) * (1 + c.squash * 0.1 * Math.sin(Math.PI * t));
    // the underside never leaves the surface: no whole-body hop on any surface; a hard-bodied animal (ladybug) is not lifted at all
    const lift0 = c.sp.rigid ? 0 : g.lift * c.gaitA * r * c.walkAmt * bump(i) + Math.sin(Math.PI * t) * c.curl * r * 1.4 + c.headLift * r * 1.4 * Math.max(0, 1 - i / 3) ** 1.5;
    const lift = lift0 * (c.inv > 0.5 ? -1 : 1);   // on its back every lift is mirrored with the body, so it still rises away from the ground after the flip
    const pen = Math.max(0, Math.min(1, c.uMode === 'in' ? c.u * K - i * GAP : c.u * K - (N - 1 - i) * GAP));
    const off = r + lift - pen * r * 2.7;
    segs.push({ x: p.x + p.nx * off + c.sm.x, y: p.y + p.ny * off + c.sm.y, nx: p.nx, ny: p.ny, tx: 0, ty: 0, r, lift, pen, gx: p.x + c.sm.x, gy: p.y + c.sm.y });
  }
  // turning round: gather up toward the middle while the two ends swap places over the top (continuous, no jump)
  if (c.turnK > 0) {
    let mx = 0, my = 0; for (const g of segs) { mx += g.x; my += g.y; } mx /= N; my /= N;
    const src = segs.map(g => ({ x: g.x, y: g.y })), m = c.turnM, k = c.turnK, arch = Math.sin(Math.PI * m);
    for (let i = 0; i < N; i++) {
      const a = src[i], b = src[N - 1 - i], g = segs[i];
      const x = mx + (1 - k) * ((1 - m) * (a.x - mx) + m * (b.x - mx)), y = my + (1 - k) * ((1 - m) * (a.y - my) + m * (b.y - my));
      const rise = arch * g.r * 2.2 * Math.sin(Math.PI * (i + 0.5) / N);
      g.x = x + g.nx * rise; g.y = y + g.ny * rise;
    }
  }
  // a caterpillar is one connected body: neighbouring rings always overlap, whatever the path did (sharp corners, re-aimed bridges, resizes)
  for (let i = 1; i < N; i++) {
    const a = segs[i - 1], b = segs[i], d = Math.hypot(b.x - a.x, b.y - a.y), max = 0.85 * (a.r + b.r);
    if (d > max) { const k = max / d; b.x = a.x + (b.x - a.x) * k; b.y = a.y + (b.y - a.y) * k; }
  }
  for (let i = 0; i < N; i++) {
    const a = segs[Math.max(0, i - 1)], b = segs[Math.min(N - 1, i + 1)];
    const tx = a.x - b.x, ty = a.y - b.y, l = Math.hypot(tx, ty) || 1;
    segs[i].tx = tx / l; segs[i].ty = ty / l;
  }
  // when lying flat on a surface the face should look "up" off the surface: keep normals consistent with the bend
  return segs;
}

/** Which canvas the creature belongs on right now: the back one only while it is tucked behind text that can be shown exactly. */
export function wantsBack(c: Creature, segs: Seg[], textLayer: TextLayer) {
  const o = c.occluder;
  return !!o && o.kind === 'text' && o.backOK && textLayer === 'behind' && segs.some(s => s.pen > 0.02);
}

export function drawCreature(ctx: CanvasRenderingContext2D, c: Creature, segs: Seg[], pal: Palette, ox: number, oy: number) {
  if (c.alpha <= 0.01) return;
  ctx.save();
  ctx.translate(-ox, -oy);
  const o = c.occluder;
  if (o && o.kind !== 'text' && segs.some(s => s.pen > 0.02)) {
    // hidden behind an opaque box: everything inside the box is clipped away
    ctx.beginPath(); ctx.rect(-1e6, -1e6, 3e6, 3e6); ctx.rect(o.x, o.y, o.w, o.h); ctx.clip('evenodd');
  }
  if (c.silk) {
    const tail = segs[segs.length - 1];
    ctx.globalAlpha = c.silk.a * 0.55 * c.alpha; ctx.strokeStyle = pal.line; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(c.silk.x, c.silk.y); ctx.lineTo(tail.x, tail.y); ctx.stroke();
  }
  ctx.globalAlpha = c.alpha;
  // lying on its back / rocking / flipping over: the whole drawn body is mirrored about its mid-height (feet stay on the ground) and rocked about the ground point under it
  const tumbling = c.act === 'tumble' || c.inv > 0;
  if (tumbling) {
    const mid = segs[Math.floor(segs.length / 2)], H = (c.sp.height ?? 2 * Math.max(...c.sp.radii)) * c.scale, gy = mid.gy, gx = mid.gx;
    ctx.translate(0, -c.tumbleHop * H); ctx.translate(gx, gy); ctx.rotate(c.rock); ctx.translate(-gx, -gy);
    const sy = 1 - 2 * c.inv, k = Math.sign(sy || 1) * Math.max(0.42, Math.abs(sy)), ax = gy - H / 2;   // never thinner than 0.42 while it turns over (round, not paper)
    ctx.translate(0, ax); ctx.scale(1, k); ctx.translate(0, -ax);
  }
  c.sp.draw(ctx, segs, { t: c.t, eye: c.eyeOpen, look: c.look, ant: c.ant.map(a => a.a), walk: c.walkAmt, phase: c.phase, eating: c.eating, wow: c.wow, turn: c.turnPsi, inv: c.inv }, pal, c.scale);
  ctx.restore();
}

export function drawFood(ctx: CanvasRenderingContext2D, c: Creature, f: Food, ox: number, oy: number) {
  if (!c.sp.drawFood) return;
  ctx.save(); ctx.translate(-ox, -oy); c.sp.drawFood(ctx, f, 14 * c.scale, f.left); ctx.restore();
}

export function bounds(segs: Seg[]) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const s of segs) { x0 = Math.min(x0, s.x - s.r); y0 = Math.min(y0, s.y - s.r); x1 = Math.max(x1, s.x + s.r); y1 = Math.max(y1, s.y + s.r); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Where a point lands in the creature's own (unflipped, unrocked) drawing: undo the on-its-back transform used by drawCreature. */
function unTumble(c: Creature, segs: Seg[], x: number, y: number) {
  if (!(c.act === 'tumble' || c.inv > 0)) return { x, y };
  const mid = segs[Math.floor(segs.length / 2)], H = (c.sp.height ?? 2 * Math.max(...c.sp.radii)) * c.scale, gx = mid.gx, gy = mid.gy;
  const sy = 1 - 2 * c.inv, k = Math.sign(sy || 1) * Math.max(0.42, Math.abs(sy)), ax = gy - H / 2;
  let px = x, py = y + c.tumbleHop * H;
  const dx = px - gx, dy = py - gy, co = Math.cos(-c.rock), si = Math.sin(-c.rock);
  px = gx + dx * co - dy * si; py = gy + dx * si + dy * co;
  return { x: px, y: ax + (py - ax) / k };
}
/** Does a click / tap at the world point (x, y) touch the creature's body as drawn? Only the body itself counts, not the space around it. */
export function hitCreature(c: Creature, segs: Seg[], x: number, y: number): boolean {
  if (c.alpha < 0.3) return false;
  const p = unTumble(c, segs, x, y);
  if (c.sp.hit) return c.sp.hit(segs, p.x, p.y, c.scale, c.turnPsi);
  return segs.some(g => Math.hypot(g.x - p.x, g.y - p.y) <= g.r + 1.2 * c.scale);
}
