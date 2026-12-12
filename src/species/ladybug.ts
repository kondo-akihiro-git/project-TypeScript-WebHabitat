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

// ---- rigid body -------------------------------------------------------------------------------------------------
// A ladybug's body is hard wing-cases: it moves, tilts and steps, but never ripples or stretches. So the shell is drawn
// from ONE frame (the middle segment: where it sits and which way it faces) with a fixed shape, and ignores every other
// segment's radius / lift / wave. Local coords: u = forward, v = up off the surface, in units of `scale`.
const A = 7.4, H = 6.4;                 // half length and height of the side-view dome
const HEAD_U = 8.6;                     // head centre along the body
const LEG_V = 1.5;                      // the body rides on its legs: the dome's base is this high
/** Seven spots (the common Japanese 七星 pattern), fixed positions on the dome seen from the side:
 *  [angle along the dome from the rear 0..180, fraction of the way up the dome surface, size]. Ends are smaller. */
export const SPOTS: ReadonlyArray<readonly [number, number, number]> = [
  [30, 0.80, 1], [58, 0.82, 1], [86, 0.80, 1], [114, 0.82, 1], [142, 0.78, 1],   // along the ridge
  [72, 0.40, 1], [120, 0.40, 1],                                                    // lower row
];
const SPOT_R = 0.95;                    // spot radius (before the foreshortening below), small
export interface Frame { x: number; y: number; tx: number; ty: number; nx: number; ny: number; k: number }
/** The body frame from a drawn segment list: only the middle segment is read, so nothing the other segments do can reach the shell. */
export function frameOf(segs: Seg[], scale: number): Frame {
  const m = segs[Math.min(2, segs.length - 1)];
  return { x: m.x - m.nx * m.r, y: m.y - m.ny * m.r, tx: m.tx, ty: m.ty, nx: m.nx, ny: m.ny, k: scale };
}
const at = (f: Frame, u: number, v: number) => ({ x: f.x + f.tx * u * f.k + f.nx * v * f.k, y: f.y + f.ty * u * f.k + f.ny * v * f.k });
/** Dome outline (rear base -> over the top -> front base), in world coords. Depends on the frame and scale only. */
export function shellOutline(f: Frame): { x: number; y: number }[] {
  const pts = [];
  for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; pts.push(at(f, -Math.cos(a) * A, LEG_V + Math.sin(a) * H)); }
  return pts;
}
/** Spot centres and (along, across) radii in world coords: they follow the dome's curve and are squeezed toward the ends. */
export function spotShapes(f: Frame) {
  return SPOTS.map(([deg, rho, size]) => {
    const a = deg * Math.PI / 180, sn = Math.sin(a);
    const c = at(f, -Math.cos(a) * A * rho, LEG_V + sn * H * rho);
    const r = SPOT_R * size * f.k;
    return { x: c.x, y: c.y, rx: r * (0.35 + 0.65 * sn), ry: r * (0.7 + 0.3 * sn), rot: Math.atan2(f.ty, f.tx) };
  });
}

function draw(ctx: CanvasRenderingContext2D, segs: Seg[], st: DrawState, pal: Palette, scale: number) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const f = frameOf(segs, scale), pt = (u: number, v: number) => at(f, u, v);
  // legs: three on the near side, stepping (only the feet move; the body does not)
  ctx.strokeStyle = pal.dark; ctx.lineWidth = 1.5 * scale;
  for (let k = 0; k < 3; k++) {
    const u = -3.6 + k * 3.6, sw = Math.sin(st.phase * 1.0 + k * 2.1) * st.walk;
    const top = pt(u, LEG_V), foot = pt(u + sw * 1.4, Math.max(0, sw > 0 ? sw * 0.5 : 0));
    ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(foot.x, foot.y); ctx.stroke();
  }
  // shell: the fixed dome
  const o = shellOutline(f);
  ctx.fillStyle = pal.body; ctx.strokeStyle = pal.line; ctx.lineWidth = 1.3 * scale;
  ctx.beginPath(); ctx.moveTo(o[0].x, o[0].y); for (let i = 1; i < o.length; i++) ctx.lineTo(o[i].x, o[i].y); ctx.closePath(); ctx.fill(); ctx.stroke();
  // wing seam (the line between the two wing-cases, seen at the dome's front edge) and the spots
  ctx.fillStyle = pal.dark;
  for (const s of spotShapes(f)) { ctx.beginPath(); ctx.ellipse(s.x, s.y, s.rx, s.ry, s.rot, 0, 6.2832); ctx.fill(); }
  // head: a small dark round head in front, two antennae, one eye (the near one)
  const wowK = st.wow ?? 0, dip = st.eating * 1.2;
  const hc = pt(HEAD_U, LEG_V + 1.7 - dip);
  for (let k = 0; k < 2; k++) {
    const b = pt(HEAD_U + 1.3, LEG_V + 3.0 - dip), a = 0.55 + k * 0.5 + st.ant[k] * 0.35;
    const e = pt(HEAD_U + 1.3 + Math.cos(a) * 3.4, LEG_V + 3.0 - dip + Math.sin(a) * 3.4);
    ctx.strokeStyle = pal.dark; ctx.lineWidth = 1.1 * scale; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(e.x, e.y); ctx.stroke();
    ctx.fillStyle = pal.dark; ctx.beginPath(); ctx.arc(e.x, e.y, 0.8 * scale, 0, 6.3); ctx.fill();
  }
  ctx.fillStyle = pal.dark; ctx.beginPath(); ctx.ellipse(hc.x, hc.y, 2.6 * scale, 2.3 * scale, Math.atan2(f.ty, f.tx), 0, 6.3); ctx.fill();
  const ey = pt(HEAD_U + 0.8 + st.look.x * 0.2, LEG_V + 2.2 - dip);
  ctx.fillStyle = pal.body; ctx.beginPath(); ctx.ellipse(ey.x, ey.y, (0.8 + wowK * 0.4) * scale, (0.8 + wowK * 0.4) * scale * (0.3 + st.eye * 0.7), Math.atan2(f.ty, f.tx), 0, 6.3); ctx.fill();
  if (st.eating > 0.05) { const m = pt(HEAD_U + 2.4, LEG_V + 1.1 - dip); ctx.beginPath(); ctx.ellipse(m.x, m.y, (0.5 + st.eating * 1.0) * scale, (0.5 + st.eating * 1.2) * scale, 0, 0, 6.3); ctx.fill(); }
  // burst lines when delighted: up and forward of the head, none below
  if (wowK > 0.05) {
    ctx.strokeStyle = pal.dark; ctx.lineWidth = 1.9 * scale; const ga = ctx.globalAlpha; ctx.globalAlpha = ga * Math.min(1, wowK * 1.6);
    for (let k = 0; k < 3; k++) {
      const an = 0.55 + k * 0.5, ca = Math.cos(an), sa = Math.sin(an), r0 = 5.2 + wowK * 0.5, r1 = r0 + 2.4 + 0.8 * wowK;
      const p0 = pt(HEAD_U + ca * r0, LEG_V + 1.7 + sa * r0), p1 = pt(HEAD_U + ca * r1, LEG_V + 1.7 + sa * r1);
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
    }
    ctx.globalAlpha = ga;
  }
}

export const LADYBUG: SpeciesDef = {
  id: 'ladybug', name: 'てんとうむし', premium: false,
  radii: [3.2, 5.0, 5.8, 5.4, 4.0],
  spacing: 3.2,
  speed: [14, 24],
  gait: { wave: 0, lift: 0, pulse: 0, freq: 1.6 },   // hard wing-cases: no wave, no body lift, no speed pulsing
  palettes: PALETTES,
  draw, drawFood,
};
