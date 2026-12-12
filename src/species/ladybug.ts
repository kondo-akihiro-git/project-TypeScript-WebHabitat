import type { SpeciesDef, Seg, DrawState, Palette } from './types';
import { drawFood } from './caterpillar';

// Same colour ids as every other species (the popup's colour list and the chosen colour never change with the species). Flat palettes: body = shell, line = shell outline / seam, dark = head, spots, legs. No black/white, no shading.
const PALETTES: Palette[] = [
  { id: 'matcha', name: 'まっちゃ', body: '#c9e0a6', line: '#9fc274', dark: '#52703a', premium: false },
  { id: 'lemon', name: 'レモン', body: '#f6e8a6', line: '#e2c960', dark: '#8a7423', premium: true },
  { id: 'sakura', name: 'さくら', body: '#f8d3dd', line: '#ec9fb6', dark: '#9c5166', premium: true },
  { id: 'sora', name: 'そら', body: '#cde5f5', line: '#8fc0e3', dark: '#3f6c8f', premium: true },
  { id: 'fuji', name: 'ふじ', body: '#e1d6f3', line: '#b9a3df', dark: '#6a538f', premium: true },
];

// ---- rigid body -------------------------------------------------------------------------------------------------
// A ladybug's body is hard wing-cases: it moves, tilts and steps, but never ripples or stretches. So the shell is drawn
// from ONE frame (the middle segment: where it sits and which way it faces) with a fixed shape, and ignores every other
// segment's radius / lift / wave. Local coords: u = forward, v = up off the surface, in units of `scale`.
const A = 12, H = 11.6;                  // half length and height of the side-view dome (the round bulge: bigger than the first version, so it holds its own against the face)
const BW = 0.72 * A;                    // half width of the body: while it turns on the spot it is seen end-on at this width, never paper-thin
const HEAD_U = 12.7;                    // head centre along the body: just past the shell's front edge, so the head tucks under the shell but its face (eye, mouth) shows in a side view, as on a real ladybug
const LEG_V = 3.4;                      // the body rides on its legs: the dome's base is this high
const BELLY = 1.7;                      // the underside is a shallow curve (never a flat straight line): it dips this far below the base line
/** Seven spots on a half-sphere shell seen from the side. Each is a point on the near face, given as (across, up) on the unit disc of the view
 *  (0,0 = the middle of the base, 1 = the rim): three along the lower rim (feet side), two in the middle, two near the top, evenly spread.
 *  A spot is a small circle on the sphere, so seen from the side it is an ellipse that gets thinner (along the way to the rim) the nearer the rim it sits. */
export const SPOTS: ReadonlyArray<readonly [number, number]> = [
  [-0.64, 0.17], [0.0, 0.13], [0.64, 0.17],      // lower row: down by the lower edge, front / middle / rear
  [-0.37, 0.52], [0.37, 0.52],                    // middle row
  [-0.26, 0.82], [0.26, 0.82],                    // upper row, over the ridge
];
const SPOT_R = 1.25;                    // spot radius (before the foreshortening below), small
export interface Frame { x: number; y: number; tx: number; ty: number; nx: number; ny: number; k: number; psi: number }
/** The body frame from a drawn segment list: only the middle segment is read, so nothing the other segments do can reach the shell.
 *  psi = turning on the spot (0 = side view .. PI/2 = head-on): a rotation of the whole rigid body about its vertical axis. */
export function frameOf(segs: Seg[], scale: number, psi = 0): Frame {
  const m = segs[Math.min(2, segs.length - 1)];
  return { x: m.gx, y: m.gy, tx: m.tx, ty: m.ty, nx: m.nx, ny: m.ny, k: scale, psi };   // the base rides on the surface itself (gx, gy): nothing can lift it off
}
/** a point at (u forward, v up) on the body; while turning, forward distances shrink by cos(psi) (a point on the body's axis swings round with it) */
const at = (f: Frame, u: number, v: number) => { const uu = u * Math.cos(f.psi); return { x: f.x + f.tx * uu * f.k + f.nx * v * f.k, y: f.y + f.ty * uu * f.k + f.ny * v * f.k }; };
/** how long the shell looks along the heading: A when seen from the side, never less than the body's width (BW) when seen head-on */
const shellK = (f: Frame) => Math.sqrt((A * Math.cos(f.psi)) ** 2 + (BW * Math.sin(f.psi)) ** 2) / A;
/** Dome outline (rear base -> over the top -> front base), in world coords. Depends on the frame and scale only. */
export function shellOutline(f: Frame): { x: number; y: number }[] {
  const pts = [], K = shellK(f);
  for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; pts.push({ x: f.x + f.tx * (-Math.cos(a) * A * K) * f.k + f.nx * (LEG_V + Math.sin(a) * H) * f.k, y: f.y + f.ty * (-Math.cos(a) * A * K) * f.k + f.ny * (LEG_V + Math.sin(a) * H) * f.k }); }
  for (let i = 1; i < 24; i++) { const a = Math.PI * (1 - i / 24); pts.push({ x: f.x + f.tx * (-Math.cos(a) * A * K) * f.k + f.nx * (LEG_V - Math.sin(a) * BELLY) * f.k, y: f.y + f.ty * (-Math.cos(a) * A * K) * f.k + f.ny * (LEG_V - Math.sin(a) * BELLY) * f.k }); }   // belly curve, front -> rear
  return pts;
}
/** Six legs (three pairs): u along the body, far-side flag, tripod (0/1). Tripods step in turn: near-front, far-middle, near-rear | far-front, near-middle, far-rear. */
export const LEGS: ReadonlyArray<{ u: number; far: boolean; tri: 0 | 1 }> = [
  { u: -5.6, far: false, tri: 0 }, { u: 0, far: false, tri: 1 }, { u: 5.6, far: false, tri: 0 },
  { u: -4.4, far: true, tri: 1 }, { u: 1.2, far: true, tri: 0 }, { u: 6.8, far: true, tri: 1 },
];
/** foot swing (-1..1) of a leg: the two tripods are half a stride apart */
export const legSwing = (phase: number, walk: number, tri: 0 | 1) => Math.sin(phase + tri * Math.PI) * walk;
/** Spot centres and ellipse radii in world coords. A spot at (across, up) on the unit disc sits on the near face of the half-sphere:
 *  its depth is dz = sqrt(1 - across^2 - up^2); the small circle on the surface is seen as an ellipse as long as it is wide (along the rim)
 *  and dz as thin (toward the middle of the view). So spots near the rim / base are thin ellipses lying along the rim; spots near the middle are almost round. */
export function spotShapes(f: Frame) {
  const K = shellK(f);
  return SPOTS.map(([a, b]) => {
    const dz = Math.sqrt(Math.max(0.04, 1 - a * a - b * b)), u = a * A * K, v = LEG_V + b * H;
    const sx = A * K * a, sy = H * b, sl = Math.hypot(sx, sy) || 1;   // the way to the rim, on screen
    const ang = Math.atan2(f.ty * sx / sl + f.ny * sy / sl, f.tx * sx / sl + f.nx * sy / sl);   // world angle of that direction
    const r = SPOT_R * f.k;
    return { x: f.x + f.tx * u * f.k + f.nx * v * f.k, y: f.y + f.ty * u * f.k + f.ny * v * f.k, rx: r * (0.3 + 0.7 * dz), ry: r, rot: ang };
  });
}
/** Is the world point inside the drawn ladybug (shell or head)? */
export function hit(segs: Seg[], x: number, y: number, scale: number, turn = 0): boolean {
  const f = frameOf(segs, scale, turn), o = shellOutline(f);
  let inside = false;
  for (let i = 0, j = o.length - 1; i < o.length; j = i++) if ((o[i].y > y) !== (o[j].y > y) && x < (o[j].x - o[i].x) * (y - o[i].y) / (o[j].y - o[i].y) + o[i].x) inside = !inside;
  if (inside) return true;
  const hc = at(f, HEAD_U, LEG_V + 1.6), rot = Math.atan2(f.ty, f.tx), dx = x - hc.x, dy = y - hc.y;
  const lu = dx * Math.cos(rot) + dy * Math.sin(rot), lv = -dx * Math.sin(rot) + dy * Math.cos(rot);
  return (lu / (3.4 * scale)) ** 2 + (lv / (3.0 * scale)) ** 2 <= 1;
}

function draw(ctx: CanvasRenderingContext2D, segs: Seg[], st: DrawState, pal: Palette, scale: number) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const f = frameOf(segs, scale, st.turn ?? 0), pt = (u: number, v: number) => at(f, u, v), rot = Math.atan2(f.ty, f.tx);
  // legs: six, mostly tucked under the shell (only the feet show), stepping three at a time; only the feet move, the body does not
  ctx.strokeStyle = pal.dark; ctx.lineWidth = 1.5 * scale;
  for (const L of LEGS) {
    const sw = legSwing(st.phase, st.walk, L.tri), u = L.u + (L.far ? 0.6 : 0);
    const inv = st.inv ?? 0, flail = Math.sin(st.phase * 1.7 + L.u * 0.9 + (L.far ? 1.3 : 0));   // on its back the legs wave in the air
    const top = pt(u, LEG_V - 0.6), foot = inv > 0.5 ? pt(u + flail * 3.2, -2.2 - Math.abs(sw) * 1.4) : pt(u + sw * 1.8, Math.max(0, sw > 0 ? sw * 0.7 : 0));
    ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(foot.x, foot.y); ctx.stroke();
  }
  // head: half buried in the front of the shell (drawn first, the shell covers its back half); seen head-on it is drawn over the shell instead
  const wowK = st.wow ?? 0, dip = st.eating * 1.4, headOn = Math.cos(f.psi) < 0.35;
  const hc = pt(HEAD_U, LEG_V + 1.4 - dip);
  const drawHead = () => {
    ctx.fillStyle = pal.dark; ctx.beginPath(); ctx.ellipse(hc.x, hc.y, 3.4 * scale, 3.0 * scale, rot, 0, 6.3); ctx.fill();
    for (let k = 0; k < 2; k++) {   // short thin club-tipped antennae
      const b = pt(HEAD_U + 1.8, LEG_V + 3.3 - dip), a = 0.9 + k * 0.4 + st.ant[k] * 0.25;
      const e = pt(HEAD_U + 1.8 + Math.cos(a) * 1.6, LEG_V + 3.3 - dip + Math.sin(a) * 1.6);
      ctx.strokeStyle = pal.dark; ctx.lineWidth = 0.6 * scale; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(e.x, e.y); ctx.stroke();
      ctx.beginPath(); ctx.arc(e.x, e.y, 0.55 * scale, 0, 6.3); ctx.fillStyle = pal.dark; ctx.fill();
    }
    const ey = pt(HEAD_U + 1.2 + st.look.x * 0.3, LEG_V + 2.1 - dip);
    ctx.fillStyle = pal.body; ctx.beginPath(); ctx.ellipse(ey.x, ey.y, (0.95 + wowK * 0.5) * scale, (0.95 + wowK * 0.5) * scale * (0.3 + st.eye * 0.7), rot, 0, 6.3); ctx.fill();
    if (st.eating > 0.05) { const m = pt(HEAD_U + 2.9, LEG_V + 0.7 - dip); ctx.beginPath(); ctx.ellipse(m.x, m.y, (0.6 + st.eating * 1.2) * scale, (0.6 + st.eating * 1.5) * scale, 0, 0, 6.3); ctx.fill(); }
  };
  if (!headOn) drawHead();
  // shell: the fixed dome
  const o = shellOutline(f);
  ctx.fillStyle = pal.body; ctx.strokeStyle = pal.line; ctx.lineWidth = 1.5 * scale;
  ctx.beginPath(); ctx.moveTo(o[0].x, o[0].y); for (let i = 1; i < o.length; i++) ctx.lineTo(o[i].x, o[i].y); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = pal.dark;
  for (const s of spotShapes(f)) { ctx.beginPath(); ctx.ellipse(s.x, s.y, s.rx, s.ry, s.rot, 0, 6.2832); ctx.fill(); }
  if (headOn) drawHead();
  // burst lines when delighted: up and forward of the head, none below
  if (wowK > 0.05) {
    ctx.strokeStyle = pal.dark; ctx.lineWidth = 2.1 * scale; const ga = ctx.globalAlpha; ctx.globalAlpha = ga * Math.min(1, wowK * 1.6);
    for (let k = 0; k < 3; k++) {
      const an = 0.55 + k * 0.5, ca = Math.cos(an), sa = Math.sin(an), r0 = 7.4 + wowK * 0.7, r1 = r0 + 3.4 + 1.1 * wowK;
      const p0 = pt(HEAD_U + 2 + ca * r0, LEG_V + 3 + sa * r0), p1 = pt(HEAD_U + 2 + ca * r1, LEG_V + 3 + sa * r1);
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
    }
    ctx.globalAlpha = ga;
  }
}

export const LADYBUG: SpeciesDef = {
  id: 'ladybug', name: 'てんとうむし', premium: false,
  radii: [4.6, 6.2, 7.0, 6.6, 5.2],
  spacing: 4.4,
  tumble: { time: [3.5, 6], tries: 3, rock: 0.5, hop: 1.0 },   // legs flail in the air, then it rocks over with a pop
  height: LEG_V + H,
  speed: [8, 26],   // wide: a slow stroll one time, a brisker walk another
  gait: { wave: 0, lift: 0, pulse: 0, freq: 1.6 },   // hard wing-cases: no wave, no body lift, no speed pulsing
  motion: { rest: [3, 9], longRest: [10, 26], longRestP: 0.4, step: [14, 90], turnTime: 3.2 },   // ladybugs stand still a lot: walk a little, stop (often for long), walk again; turn on the spot, slowly
  palettes: PALETTES,
  draw, drawFood, hit, rigid: true,
};
