import type { Platform, Rect, Caps, Pt, TextLayer } from '../shared/types';
import type { SpeciesDef } from '../species/types';
import { perim, perimPoint, wrap, remapS } from '../world/geom';
import { route, closest, type Graph, type Edge } from '../world/graph';
import { sOf, contains } from '../world/geom';

export interface PathPt extends Pt { l: number; pid: number; s: number }
export interface Food { x: number; y: number; vy: number; landed: { p: Platform; s: number } | null; left: number; born: number; id: number; ph?: number; rot?: number; kind?: number; gone?: boolean }
export interface Env {
  plats: Platform[]; byId: Map<number, Platform>; graph: Graph; avoid: Rect[];
  docW: number; docH: number; view: Rect;
  mouse: { x: number; y: number; speed: number } | null;
  caps: Caps; weights: Record<string, number>; claimed: Set<number>; rnd: () => number;
  textLayer: TextLayer; foods: Food[]; resizing: boolean;
  edgeOnly?: boolean;          // live only on the window's own edges (no page surfaces, no hiding, never stands still)
  texts: Platform[];           // blocks of text: never walked on, only avoided (the body must not lie over them)
  frame: Platform | null;      // the window edges, inset by the body radius (walkable from the inside)
}

export const GAP = 0.33;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (t: number) => t * t * (3 - 2 * t);
const rr = (rnd: () => number, a: number, b: number) => a + (b - a) * rnd();

export type Act = 'idle' | 'look' | 'inspect' | 'stretch' | 'curl' | 'sleep' | 'walk' | 'turn' | 'cross' | 'drop'
  | 'hide' | 'hidden' | 'peek' | 'emerge' | 'startled' | 'eat' | 'wait' | 'fade' | 'greet' | 'tumble';

export class Creature {
  readonly sp: SpeciesDef; scale: number; N: number; R: number; spacing: number; bodyLen: number;
  id: number; seed: number;
  mode: 'surface' | 'bridge' | 'drop' = 'surface';
  surf: { p: Platform; s: number } | null = null;
  dir: 1 | -1 = 1;
  bridge: { a: Pt; b: Pt; len: number; t: number; to: Platform; ts: number } | null = null;
  fall: { vy: number; ax: number; ay: number } | null = null;
  silk: { x: number; y: number; a: number } | null = null;
  head: Pt = { x: 0, y: 0, nx: 0, ny: -1 };
  path: PathPt[] = []; total = 0;
  speed = 0; phase = 0; walkAmt = 0;
  act: Act = 'wait'; actT = 0; actDur = 1; prev: Act = 'wait'; data: any = {};
  goalS: number | null = null; pendingEdge: Edge | null = null; plan: Edge[] | null = null; lastPid = -1;
  t = 0; alpha = 0; offscreen = 0; stuck = 0; lastStartled = -99;
  hop = 0; forceMove = 0;   // whole-body hop; ripple the body in place
  lastShow = -99; lastShowKind = '';
  inv = 0; rock = 0; tumbleHop = 0; lastTumble = -999; private fr = 1; freeze: { path: PathPt[]; hx: number; hy: number } | null = null;   // fallen onto its back: 0 upright..1 upside down; sway; hop while flipping; where the body hung before it let go
  turnPsi = 0; justRested = false;   // spot-turning species: the heading angle about the vertical axis; and "the last thing was a rest"
  turnK = 0; turnM = 0;   // turning round: body gathers up (K), its ends swap places over the top (M), then it unfolds
  curl = 0; curlT = 0; stretch = 0; stretchT = 0; headLift = 0; headLiftT = 0;
  eye = 1; eyeT = 1; blinkIn = 3; blinkT = 0; eyeOpen = 1; breath = 0; squash = 0; eating = 0; wow = 0; private wowAt = -2;
  u = 0; uMode: 'in' | 'out' = 'out'; occluder: Platform | null = null;
  look = { x: 0, y: 0 }; lookT = { x: 0, y: 0 }; lookIn = 0;
  ant = [{ a: 0, v: 0 }, { a: 0, v: 0 }];
  // test/diagnostic counters
  stat = { jumps: 0, respawns: 0, blockedTurns: 0, nan: 0, why: '', turns: 0 };
  visited = new Set<number>(); afterWalk: 'lower' | null = null; gaitF = 1; gaitA = 1; sm = { x: 0, y: 0 };
  textCover = 0; coverLong = 0; edgeGrace = 0; frameT = 0; preferDescend = false;   // seconds left in which a text-only page lets it stay at the window edge a while   // seconds the body has been lying over text while not walking

  constructor(sp: SpeciesDef, scale: number, id: number, rnd: () => number) {
    this.sp = sp; this.id = id; this.seed = Math.floor(rnd() * 1e9);
    this.N = sp.radii.length; this.scale = scale; this.R = 0; this.spacing = 0; this.bodyLen = 0;
    this.setScale(scale);
  }
  setScale(scale: number) {
    this.scale = scale; this.R = this.sp.radii[0] * scale; this.spacing = this.sp.spacing * scale; this.bodyLen = (this.N - 1) * this.spacing;
    if (this.mode === 'surface' && this.surf) this.retrail();
  }
  get visible() { return this.alpha > 0.01; }
  get layerBack() { return false; }

  // ---------- path ----------
  sample(d: number): PathPt {
    const P = this.freeze ? this.freeze.path : this.path;
    if (!P.length) return { ...this.head, l: 0, pid: -1, s: 0 };
    let i = 0;
    while (i < P.length - 1 && d > P[i].l) { d -= P[i].l; i++; }
    const a = P[i], b = P[Math.min(i + 1, P.length - 1)];
    const f = a.l > 0 ? clamp(d / a.l, 0, 1) : 0;
    const nx = a.nx + (b.nx - a.nx) * f, ny = a.ny + (b.ny - a.ny) * f, nl = Math.hypot(nx, ny) || 1;
    let s = f < 0.5 ? a.s : b.s, pid = f < 0.5 ? a.pid : b.pid;
    if (a.pid === b.pid && a.pid >= 0 && Math.abs(a.s - b.s) < 30) s = a.s + (b.s - a.s) * f;
    const fx = this.freeze ? this.head.x - this.freeze.hx : 0, fy = this.freeze ? this.head.y - this.freeze.hy : 0;   // falling: the body keeps the shape it hung in
    return { x: a.x + (b.x - a.x) * f + fx, y: a.y + (b.y - a.y) * f + fy, nx: nx / nl, ny: ny / nl, l: 0, pid, s };
  }
  private push(sAt?: number) {
    const h = this.head, P = this.path;
    const pid = this.mode === 'surface' && this.surf ? this.surf.p.id : -1, s = sAt ?? this.surf?.s ?? 0;
    const pt: PathPt = { x: h.x, y: h.y, nx: h.nx, ny: h.ny, l: 0, pid, s };
    if (!P.length) { P.unshift(pt); return; }
    const d = Math.hypot(h.x - P[0].x, h.y - P[0].y);
    if (d > 3 * this.scale + 40 && this.act !== 'drop') { this.stat.jumps++; this.stat.why = `${this.prev}>${this.act}/${this.mode} d=${d | 0} h=${h.x | 0},${h.y | 0} p0=${P[0].x | 0},${P[0].y | 0} pid=${pid}/${P[0].pid} s=${s | 0}/${P[0].s | 0} rb=${this.lastRebind}`; }
    // the newest point follows the head; a new point is only laid down once the head is 2px past the previous one (slow walking used to leave a sparse trail that cut corners)
    const d1 = P[1] ? Math.hypot(h.x - P[1].x, h.y - P[1].y) : d;
    if (d1 >= 2 || (!P[1] && d >= 1.2)) { pt.l = d; this.total += d; P.unshift(pt); }
    else { const nd = P[1] ? Math.hypot(h.x - P[1].x, h.y - P[1].y) : 0; this.total += nd - P[0].l; Object.assign(P[0], pt, { l: nd }); }
    const max = this.bodyLen + 60;
    while (this.total > max && P.length > 3) { P.pop(); this.total -= P[P.length - 1].l; P[P.length - 1].l = 0; }
  }
  /** Rebuild the trail behind the head along the current surface (after placement, resize or zoom). */
  retrail() {
    if (!this.surf) return;
    const { p } = this.surf; const Pm = perim(p);
    this.path = []; this.total = 0;
    const steps = Math.ceil((this.bodyLen + 40) / 2);
    for (let i = steps; i >= 0; i--) {
      const si = wrap(this.surf.s - this.dir * Math.min(i * 2, Pm * 0.9), Pm);
      const q = perimPoint(p, si, this.R);
      this.head = { x: q.x, y: q.y, nx: q.nx, ny: q.ny }; this.push(si);
    }
    const q = perimPoint(p, this.surf.s, this.R); this.head = { x: q.x, y: q.y, nx: q.nx, ny: q.ny }; this.push();
  }

  // ---------- placement ----------
  placeOn(p: Platform, s: number, dir: 1 | -1) {
    this.mode = 'surface'; this.surf = { p, s: wrap(s, perim(p)) }; this.dir = dir; this.bridge = null; this.fall = null; this.retrail();
  }
  /** Would landing on the top of p at x leave the body lying over text? */
  private underText(p: Platform, x: number, env: Env) {
    const y = p.y - this.R;
    return env.texts.some(t => x > t.x && x < t.x + t.w && y > t.y && y < t.y + t.h);
  }
  /** Is there somewhere fit to land straight below (x, y), within the window? */
  /** Is the head within (or just next to) the window? Off-screen it must not start a long fall from where it is. */
  private inView(env: Env) { return this.head.y > env.view.y - 60 && this.head.y < env.view.y + env.view.h + 60; }
  private landingBelow(x: number, y: number, env: Env) {
    return env.plats.some(p => p.y > y + 10 && p.y < env.view.y + env.view.h && x > p.x + 2 && x < p.x + p.w - 2 && p.y > env.view.y + this.R * 2 && !this.underText(p, x, env));
  }
  /** Enter from above the viewport on a silk thread, landing on a visible surface. */
  descend(env: Env, x?: number): boolean {
    const v = env.view;
    const ok = (p: Platform) => p.y > v.y + 30 && p.y < v.y + v.h - 20 && p.w >= this.bodyLen * 0.7 && !env.claimed.has(p.id)
      && p.x + 8 < v.x + v.w && p.x + p.w - 8 > v.x && !blockedAt(env, p.x + p.w / 2, p.y - this.R);
    let cands = env.plats.filter(ok);
    if (x !== undefined) cands = cands.filter(p => x >= p.x + 4 && x <= p.x + p.w - 4);
    if (!cands.length) return false;
    // every line is somewhere it may live: favour the ones it has not been on yet, so none stays out of reach
    const score = (p: Platform) => env.rnd() / (1 + Math.abs(p.y - (v.y + v.h * 0.45)) / v.h) * (this.visited.has(p.id) ? 0.3 : 1.8) * (env.graph.get(p.id)?.length ? 1 : 1.4);
    cands.sort((a, b) => score(b) - score(a));
    const p = cands[0];
    let lx = x ?? clamp(p.x + p.w * rr(env.rnd, 0.2, 0.8), Math.max(v.x, p.x) + 10, Math.min(v.x + v.w, p.x + p.w) - 10);
    if (this.underText(p, lx, env)) {   // look for a free spot along it; give up if the whole top is under text
      let found = false;
      for (let k = 0; k < 12 && !found; k++) { const t = clamp(p.x + p.w * (k + 0.5) / 12, v.x + 10, v.x + v.w - 10); if (!this.underText(p, t, env)) { lx = t; found = true; } }
      if (!found || x !== undefined) return false;
    }
    const y0 = Math.max(v.y - 20, p.y - 420);
    this.mode = 'drop'; this.surf = null; this.bridge = null;
    this.fall = { vy: 20, ax: lx, ay: y0 }; this.silk = { x: lx, y: y0, a: 1 };
    this.head = { x: lx, y: y0, nx: env.rnd() < 0.5 ? 1 : -1, ny: 0 };
    this.path = []; this.total = 0;
    for (let i = 0; i < 40; i++) { this.head.y = y0 - (40 - i) * 2; this.push(); }
    this.head.y = y0; this.push();
    this.alpha = 1; this.u = 0; this.occluder = null; this.curl = 0; this.stat.respawns++;
    this.start('drop', 99);
    return true;
  }

  /** Come in from the edge of the window (bottom or a side), peeking first. */
  enterFromEdge(env: Env, anywhere = false): boolean {
    const fr = env.frame; if (!fr || !env.caps) return false;
    const Pm = perim(fr);
    for (let k = 0; k < 8; k++) {
      // bottom edge (s in [w+h, 2w+h]) or the sides
      const side = env.rnd();
      const s = side < 0.5 ? fr.w + fr.h + rr(env.rnd, 0.1, 0.9) * fr.w : side < 0.75 ? fr.w + rr(env.rnd, 0.3, 0.9) * fr.h : 2 * fr.w + fr.h + rr(env.rnd, 0.1, 0.7) * fr.h;
      let ok = true; for (let d = 0; d <= this.bodyLen + 10 && ok; d += 6) ok = this.allowed(fr, s - d, env) && this.allowed(fr, s + d, env);
      for (let d = -this.bodyLen; d <= this.bodyLen && ok && !anywhere; d += 8) { const q = perimPoint(fr, s + d, this.R); const cx = q.x + q.nx * this.R, cy = q.y + q.ny * this.R; if (env.texts.some(t => cx > t.x && cx < t.x + t.w && cy > t.y && cy < t.y + t.h)) ok = false; }
      if (!ok) continue;
      this.placeOn(fr, wrap(s, Pm), env.rnd() < 0.5 ? 1 : -1);
      this.alpha = 1; this.occluder = fr; this.u = 1; this.uMode = 'out'; this.stat.respawns++;
      this.start('peek', rr(env.rnd, 5, 9), { phase: 0, goal: 1 });
      if (anywhere) this.edgeGrace = 12;
      return true;
    }
    return false;
  }

  lastRebind = '';
  rebind(env: Env, prevRects: Map<number, Rect>) {
    const byId = env.byId;
    if (this.mode === 'surface' && this.surf) {
      const np = byId.get(this.surf.p.id);
      if (!np) { this.lostFooting(env); return; }
      const old = prevRects.get(np.id) ?? this.surf.p;
      const moved = Math.abs(old.x - np.x) > 0.5 || Math.abs(old.y - np.y) > 0.5;
      const resized = Math.abs(old.w - np.w) > 0.5 || Math.abs(old.h - np.h) > 0.5;
      this.lastRebind = `${this.act} ${resized ? 'R' : moved ? 'M' : '-'}`;
      if (resized) { const ox = this.head.x, oy = this.head.y; this.surf = { p: np, s: remapS(old, np, this.surf.s) }; this.retrail(); this.glide(ox - this.head.x, oy - this.head.y); }
      else if (moved) { const dx = np.x - old.x, dy = np.y - old.y; for (const q of this.path) { q.x += dx; q.y += dy; } this.surf.p = np; const q = perimPoint(np, this.surf.s, this.R); this.head = { x: q.x, y: q.y, nx: q.nx, ny: q.ny }; this.glide(-dx, -dy); }
      else this.surf.p = np;
    } else if (this.mode === 'bridge' && this.bridge) {
      const np = byId.get(this.bridge.to.id); if (!np) { this.lostFooting(env); return; }
      // re-aim from where the head is now to the (possibly moved) landing point: no jump on arrival
      const b = this.bridge, nb = perimPoint(np, b.ts, this.R);
      b.to = np; b.a = { ...this.head }; b.b = nb; b.len = Math.max(1, Math.hypot(nb.x - this.head.x, nb.y - this.head.y)); b.t = 0;
    }
    if (this.occluder) this.occluder = byId.get(this.occluder.id) ?? null;
    if (this.occluder === null && this.u > 0) { this.u = 0; }
    this.plan = null; this.pendingEdge = null; this.goalS = null;
  }
  /** Layout shifted under it: draw it where it was and let it slide to the new place, instead of jumping. */
  private glide(dx: number, dy: number) { if (Math.hypot(dx, dy) < 600) { this.sm.x += dx; this.sm.y += dy; } }
  /** The surface it stood on is gone. In view it lets go; out of view it must not fall from where it is (a long fall far above the window), but re-enter from the top of the window. */
  private lostFooting(env: Env) { if (this.inView(env) || !this.descend(env)) this.letGo(); }
  private letGo() {
    this.mode = 'drop'; this.surf = null; this.bridge = null; this.freeze = null;
    this.fall = { vy: 0, ax: this.head.x, ay: this.head.y }; this.silk = { x: this.head.x, y: this.head.y, a: 1 };
    this.u = 0; this.occluder = null; this.start('drop', 99);
  }

  /** Walking along a ceiling: now and then, rarely, it loses its grip and drops (always onto something below it). */
  private maybeFall(dt: number, env: Env) {
    if (this.act !== 'walk' || this.t - this.lastTumble < 60) return;
    this.fr = (Math.imul(this.fr || this.seed | 1, 1664525) + 1013904223) >>> 0;   // its own dice, so the rest of its life is not disturbed
    if (this.fr / 4294967296 > dt / 100) return;   // about once in 100 s of walking on a ceiling
    this.startFall(env);
  }
  /** Let go of the ceiling and drop (onto its back). False when it cannot: not on a ceiling, nothing below to land on, or busy. */
  startFall(env: Env): boolean {
    if (this.mode !== 'surface' || !this.surf || this.alpha < 1 || this.head.ny < 0.7 || !this.sp.tumble) return false;
    if (['hide', 'hidden', 'peek', 'emerge', 'eat', 'drop', 'tumble', 'wait', 'fade', 'cross', 'turn'].includes(this.act)) return false;
    const h = this.head, fr = env.frame, Hs = (this.sp.height ?? 2 * Math.max(...this.sp.radii)) * this.scale;
    const floorOk = !!fr && h.x > fr.x + 8 && h.x < fr.x + fr.w - 8 && this.allowed(fr, fr.w + fr.h + (fr.x + fr.w - h.x), env);
    if (!(this.landingBelow(h.x, h.y + Hs, env) || floorOk) || !this.inView(env)) return false;
    this.lastTumble = this.t; this.goalS = null; this.pendingEdge = null; this.plan = null; this.speed = 0;
    const sf = this.surf, a = perimPoint(sf.p, sf.s, this.R), b = perimPoint(sf.p, sf.s + 2, this.R);
    // the head now stands for the lowest point of the body (it hangs belly-up from the ceiling, dome down): that point is what lands
    this.freeze = { path: this.path.map(q => ({ ...q })), hx: h.x, hy: h.y + Hs }; h.y += Hs;
    const hx = Math.sign((b.x - a.x) * this.dir) || 1;
    this.mode = 'drop'; this.surf = null; this.bridge = null; this.fall = { vy: 0, ax: h.x, ay: h.y }; this.u = 0; this.occluder = null;
    this.start('drop', 99, { tumble: true, hx });
    return true;
  }
  /** Landed on its back: struggle (the way this animal does), then flip over. */
  private startTumble(env: Env, hx: number) {
    const tu = this.sp.tumble!, rnd = env.rnd;
    this.freeze = null; this.retrail(); this.inv = 1; this.rock = 0; this.squash = 1;
    if (this.surf) { const q = perimPoint(this.surf.p, this.surf.s, this.R), q2 = perimPoint(this.surf.p, this.surf.s + 2, this.R); this.dir = (q2.x - q.x) * hx >= 0 ? 1 : -1; this.retrail(); }
    this.start('tumble', rr(rnd, tu.time[0], tu.time[1]) + 0.6, { flipAt: 0 });
    this.data.T = this.actDur - 0.6;
  }
  private stepTumble(dt: number, env: Env) {
    const tu = this.sp.tumble!, d = this.data, T = d.T as number, a = this.actT;
    this.speed = 0;
    if (a < T) {
      // tries: the sway grows, peaks and falls back again, each time a little higher; legs / body move all the while
      const u = a / T, env_ = Math.abs(Math.sin(Math.PI * u * tu.tries)) ** 0.8, grow = 0.45 + 0.55 * u;
      this.rock = tu.rock * grow * env_ * Math.sin(a * 5.2); this.forceMove = 1;
      this.curlT = this.sp.id === 'caterpillar' ? 0.55 * env_ : 0; this.headLiftT = 0.8 * env_;
      this.inv = 1; this.tumbleHop = 0;
    } else {
      // the flip: a hop, the body turns over (never thinner than a round body), and lands on its feet with a squash
      const f = clamp((a - T) / 0.6, 0, 1), e = ease(f);
      this.inv = 1 - e; this.tumbleHop = tu.hop * 0.5 * Math.sin(Math.PI * f); this.rock = tu.rock * 0.6 * Math.sin(Math.PI * f) * (1 - f); this.forceMove = 1; this.curlT = 0; this.headLiftT = 0.3;
      if (f >= 1) { this.inv = 0; this.rock = 0; this.tumbleHop = 0; this.squash = 0.8; this.start('idle', rr(env.rnd, 1.5, 3)); }
    }
  }

  // ---------- action machine ----------
  start(a: Act, dur: number, data: any = {}) {
    this.prev = this.act; this.act = a; this.actT = 0; this.actDur = dur; this.data = data;
    this.curlT = 0; this.stretchT = 0; this.headLiftT = 0; this.eyeT = 1; this.turnK = 0; this.turnM = 0; this.turnPsi = 0;
    if (a === 'curl') { this.curlT = 0.75; this.eyeT = 0.3; }
    if (a === 'sleep') { this.curlT = 0.9; this.eyeT = 0; }
    if (a === 'inspect') this.headLiftT = 0.9;
    if (a === 'look') this.headLiftT = 0.25;
    if (a === 'stretch') { this.stretchT = 0.18; this.headLiftT = 0.4; }
    if (a === 'startled') { this.squash = 1; this.headLiftT = 0.6; }
    if (a === 'hide') this.uMode = 'in';
    if (a === 'peek' || a === 'emerge') this.uMode = 'out';
  }
  private dur(k: 'short' | 'normal' | 'long' | 'sleep', rnd: () => number) {
    return k === 'short' ? rr(rnd, 2, 5) : k === 'normal' ? rr(rnd, 5, 15) : k === 'long' ? rr(rnd, 15, 40) : rr(rnd, 30, 140);
  }
  private canHideOn(p: Platform, env: Env) {
    if (!env.caps.hide || perim(p) < this.bodyLen * 2) return false;
    if (p.kind === 'frame') return true;                          // slip out of the window edge
    return p.solid;
  }

  private choose(env: Env) {
    const c = env.caps, w = env.weights, rnd = env.rnd;
    this.afterWalk = null;
    if (this.mode !== 'surface' || !this.surf) return;
    if (env.edgeOnly && env.frame && this.surf.p.kind === 'frame') { this.chooseEdge(env); return; }
    const p = this.surf.p;
    const edges = this.edgesFrom(p, env);
    // crawling is what a caterpillar mostly does; resting is the exception, and never for long on top of text
    const overText = this.coversText(env);
    const rest = overText ? 0 : 1;
    const onFrame = p.kind === 'frame';
    const cand: [string, number][] = [
      ['idle', 1.1 * rest], ['look', 0.9 * rest], ['walk', (onFrame ? 2.5 : overText ? 1.5 : 6) * (w.walk || 1)], ['curl', 0.5 * rest], ['sleep', 0.35 * (w.sleep || 1) * rest],
      ['travel', edges.length ? (onFrame ? 8 : overText ? 9 : 5) : 0],
    ];
    if (c.extraAnims) cand.push(['inspect', 0.8 * (w.inspect || 1) * rest], ['stretch', 0.4 * rest]);
    if (this.canHideOn(p, env)) cand.push(['hide', (onFrame ? 0.12 : 0.1) * (w.hide || 1) * rest]);
    // along the top of the window with page content below: let itself down on a thread, back into the page
    const atTop = onFrame && this.head.y < env.view.y + this.R * 3;
    if (atTop && this.landingBelow(this.head.x, this.head.y, env)) cand.push(['lower', edges.length ? 3 : 9]);
    // the window edge is a wall it may live on for good (a page without lines still has walls)
    if (!onFrame && env.frame) cand.push(['toEdge', overText ? 2 : 0.3]);
    let tot = 0; const ws = cand.map(([a, wt]) => { const x = a === this.act ? wt * 0.2 : wt; tot += x; return x; });
    let r = rnd() * tot, pick = 'idle';
    for (let i = 0; i < cand.length; i++) { r -= ws[i]; if (r <= 0) { pick = cand[i][0]; break; } }
    switch (pick) {
      case 'idle': this.start('idle', this.dur(rnd() < 0.7 ? 'short' : 'normal', rnd)); break;
      case 'look': this.start('look', this.dur('short', rnd)); break;
      case 'inspect': this.start('inspect', rr(rnd, 4, 9)); break;
      case 'stretch': this.start('stretch', rr(rnd, 3.5, 5)); break;
      case 'curl': this.start('curl', this.dur('normal', rnd)); break;
      case 'sleep': this.start('sleep', this.dur('sleep', rnd)); break;
      case 'hide': this.start('hide', 3.8); break;
      case 'lower': {
        // let itself down on a thread above a line it has not been on yet (walking along the top first if need be)
        const fr = env.frame;
        const unv = env.plats.filter(q => q.kind !== 'frame' && !this.visited.has(q.id) && q.y > env.view.y + 30 && q.y < env.view.y + env.view.h - 20 && q.w >= this.bodyLen * 0.7);
        if (fr && unv.length) {
          const q = unv[Math.floor(rnd() * unv.length)];
          const x = clamp(q.x + q.w * rr(rnd, 0.25, 0.75), fr.x + 4, fr.x + fr.w - 4);
          if (Math.abs(x - this.head.x) > 14 && this.goTo(x - fr.x, env)) { this.afterWalk = 'lower'; break; }
        }
        this.goalS = null; this.pendingEdge = null; this.plan = null; this.letGo(); break;
      }
      case 'toEdge': {
        // a longer trip: make its way to somewhere it can let itself down to the bottom of the window
        const fr = env.frame!;
        const ok = (id: number) => { const q = env.byId.get(id); return !!q && q.kind !== 'frame' && this.edgesFrom(q, env).some(e => e.to.kind === 'frame'); };
        const r = route(env.graph, p.id, ok);
        if (r) {
          const last = r.length ? r[r.length - 1].to : p;
          const fin = this.edgesFrom(last, env).find(e => e.to.kind === 'frame');
          if (fin) { const all = [...r, fin]; this.plan = all.slice(1); if (this.goTo(all[0].fs, env, all[0])) break; }
        }
        this.plan = null; this.startLocalWalk(env); void fr;
        break;
      }
      case 'travel': {
        const v = env.view;
        const Pm = perim(p);
        // prefer ways that lie ahead (keeps it travelling instead of turning back and forth)
        const wts = edges.map(e => (e.to.y > v.y && e.to.y < v.y + v.h ? 3 : 0.4) * (e.to.id === this.lastPid ? 0.25 : 1) * (e.type === 'drop' ? 0.6 : 1)
          * (wrap((e.fs - this.surf!.s) * this.dir, Pm) < Pm / 2 ? 2.5 : 1) * (e.to.kind === 'text' ? 0.7 : 1));
        let s = 0; const tt = wts.reduce((a, b) => a + b, 0); let rp = rnd() * tt; let e = edges[0];
        for (let i = 0; i < edges.length; i++) { s += wts[i]; if (rp <= s) { e = edges[i]; break; } }
        this.goTo(e.fs, env, e) || this.startLocalWalk(env);
        break;
      }
      default: this.startLocalWalk(env);
    }
  }
  /** Edge-only life: keep going the way it is heading, round the corners, up the walls and along the ceiling; only now and then turn round (the way a caterpillar does). */
  private chooseEdge(env: Env) {
    const fr = env.frame!, rnd = env.rnd, P = perim(fr), s = wrap(this.surf!.s, P);
    const mo = this.sp.motion;
    // walk, stop, walk, stop: a stop (short or long) after every walk, then a walk of its own length and pace
    if (mo && !this.justRested) { this.justRested = true; this.goalS = null; this.pendingEdge = null; this.plan = null; this.start('idle', rnd() < mo.longRestP ? rr(rnd, mo.longRest[0], mo.longRest[1]) : rr(rnd, mo.rest[0], mo.rest[1])); return; }
    if (mo) this.justRested = false;
    // every so often it does something you can read at a glance instead of just walking (never the same one twice running)
    if (this.t - this.lastShow > 3 && rnd() < (mo ? 0.1 : 0.85)) {
      const kinds = ['rear', 'lookaround', 'ball', 'sway', 'inch', 'sniff', 'bounce', 'stretch', 'wiggle', 'nod'].filter(x => x !== this.lastShowKind);
      const kind = kinds[Math.floor(rnd() * kinds.length)];
      this.lastShow = this.t; this.lastShowKind = kind; this.goalS = null; this.pendingEdge = null; this.plan = null;
      this.start('greet', rr(rnd, 1.8, 2.8), { kind }); return;
    }
    // a stop-and-go walker covers little ground: off the ceiling it leans toward climbing (up the walls, then along the top), so it is up there as often as the others
    const climb = !!mo && this.head.ny < 0.7;
    const upWay = (() => { const a = perimPoint(fr, s + 60, this.R), b = perimPoint(fr, s - 60, this.R); return (a.y < b.y ? 1 : -1) as 1 | -1; })();
    const lean = mo && climb && rnd() < 0.7;
    for (let k = 0; k < 6; k++) {
      const way: 1 | -1 = lean && k === 0 ? upWay : (k === 0 && rnd() > (mo ? 0.25 : 0.07)) || (k > 0 && k % 2 === 0) ? this.dir : (-this.dir as 1 | -1);
      const target = s + way * (mo ? rr(rnd, mo.step[0], mo.step[1]) * this.scale * (lean && Math.abs(this.head.ny) < 0.5 ? 1.8 : 1) : rr(rnd, 0.15, 0.6) * Math.max(fr.w, fr.h));
      if (this.goTo(target, env, null, way)) return;
    }
    this.start('idle', 0.4);
  }
  /** Appear on a window edge, fully in view (fading in), instead of peeking in or hanging from a thread. */
  private placeOnEdge(env: Env): boolean {
    const fr = env.frame; if (!fr) return false;
    const W = fr.w, H = fr.h;
    for (let k = 0; k < 14; k++) {
      const s = k < 10 ? W + H + rr(env.rnd, 0.1, 0.9) * W : rr(env.rnd, 0.1, 0.9) * W;
      let ok = true; for (let d = -this.bodyLen - 10; d <= this.bodyLen + 10 && ok; d += 8) ok = this.allowed(fr, s + d, env);
      if (!ok) continue;
      this.placeOn(fr, s, env.rnd() < 0.5 ? 1 : -1); this.alpha = 0.02; this.u = 0; this.occluder = null; this.stat.respawns++;
      this.start('idle', 0.2); return true;
    }
    return false;
  }
  private startLocalWalk(env: Env) {
    const p = this.surf!.p, rnd = env.rnd;
    // mostly stroll along the top edge (sitting on things), sometimes around the sides/underside
    const Pm = perim(p);
    const dist = Math.min(Pm * 0.8, rr(rnd, 1.5, 5) * this.bodyLen);
    const way: 1 | -1 = rnd() < 0.85 ? this.dir : (-this.dir as 1 | -1);
    if (!this.goTo(this.surf!.s + way * dist, env, null, way) && !this.goTo(this.surf!.s - way * dist, env, null, (-way) as 1 | -1)) this.start('idle', this.dur('short', rnd));
  }

  /** Walk along the current perimeter to s (shorter clear way), then optionally take an edge. */
  goTo(target: number, env: Env, edge: Edge | null = null, force?: 1 | -1): boolean {
    const sf = this.surf; if (!sf) return false;
    const P = perim(sf.p); target = wrap(target, P);
    const fwd = wrap(target - sf.s, P), back = P - fwd;
    // a way is clear if nothing blocks it and it never runs over text for longer than about a body length
    const texts = env.texts;
    const clear = (d: 1 | -1, len: number) => {
      let run = 0; const wall = sf.p.kind === 'frame';
      for (let k = 6; k < len; k += 6) {
        if (!this.allowed(sf.p, sf.s + d * k, env)) return false;
        run = !wall && this.overTextAt(sf.p, sf.s + d * k, texts) ? run + 6 : 0;
        if (run > this.bodyLen * 0.5) return false;
      }
      return edge || wall || !this.overTextAt(sf.p, sf.s + d * len, texts);   // do not stop on top of text
    };
    // keep the current heading unless the other way is much shorter (less back-and-forth on the spot)
    const keep = this.dir === 1 ? fwd : back, other = this.dir === 1 ? back : fwd;
    let order: [1 | -1, number][] = keep <= other * 2.5 || other > P * 0.45 ? [[this.dir, keep], [-this.dir as 1 | -1, other]] : [[-this.dir as 1 | -1, other], [this.dir, keep]];
    if (force) order = order.filter(o => o[0] === force);
    for (const [d, len] of order) {
      if (!clear(d, len)) continue;
      this.goalS = target; this.pendingEdge = edge;
      const hurry = env.foods.some(f => f.landed) ? 1.5 : 1;
      if (d !== this.dir && len > 3) { this.stat.turns++; this.start('turn', this.sp.motion ? this.sp.motion.turnTime : env.edgeOnly ? 2.4 : 1.8, { then: 'walk' }); this.data.flipped = false; }
      else { this.newGait(env.rnd); this.start('walk', 120, { top: rr(env.rnd, this.sp.speed[0], this.sp.speed[1]) * this.scale * hurry * this.gaitF }); }
      return true;
    }
    return false;
  }

  /** Each walk has its own pace and wriggle: some are brisk and shallow, some slow and deep. */
  /** now and then an exaggerated, easy-to-read inching gait */
  private newGait(rnd: () => number) { this.gaitF = rnd() < 0.8 ? rr(rnd, 0.5, 0.85) : rr(rnd, 1.2, 1.6);   // mostly slow; brisk only now and then
     this.gaitA = rnd() < 0.25 ? rr(rnd, 1.8, 2.4) : rr(rnd, 0.6, 1.5); }

  allowed(p: Platform, s: number, env: Env) {
    const q = perimPoint(p, s, this.R);
    const cx = q.x + q.nx * this.R, cy = q.y + q.ny * this.R;
    if (cx < this.R || cx > env.docW - this.R || cy > env.docH - 2 || cy < this.R) return false;
    return !blockedAt(env, cx, cy);
  }

  /** Ways off this surface: the prebuilt graph plus links to/from the window frame (which moves with scrolling, so it is computed now). */
  edgesFrom(p: Platform, env: Env): Edge[] { return this.edgesAll(p, env).filter(e => !this.leavesUpward(e)); }
  /** Gravity: from a wall or a ceiling it never reaches (jumps) up across a gap; it may only go sideways or down (a thread, a drop). From a floor a short step up is fine. */
  leavesUpward(e: Edge) {
    if (e.type === 'drop' || e.len <= 6) return false;
    const a = perimPoint(e.from, e.fs, this.R), b = perimPoint(e.to, e.ts, this.R);
    return a.ny > -0.7 && b.y < a.y - 6;
  }
  /** Standing on a floor (the top of something, normal pointing up): the only place it may hop. */
  onFloor() { return this.mode === 'surface' && !!this.surf && this.head.ny < -0.7; }
  private edgesAll(p: Platform, env: Env): Edge[] {
    const reach = Math.max(18, this.bodyLen * 0.8);   // the window edge is a big, easy target: it can stretch a bit further for it
    const out = (env.graph.get(p.id) ?? []).filter(e => (!env.claimed.has(e.to.id) || e.to.id === p.id) && (e.type === 'drop' || this.allowed(e.to, e.ts, env)));
    const fr = env.frame; if (!fr) return out;
    const link = (a: Platform, b: Platform) => {
      const c = closest(a, b); if (!c || c.d > reach) return;
      const e: Edge = { type: 'bridge', from: a, fs: sOf(a, c.ax, c.ay), to: b, ts: sOf(b, c.bx, c.by), len: c.d };
      if (this.allowed(e.to, e.ts, env) && this.allowed(e.from, e.fs, env)) out.push(e);
    };
    if (p.kind === 'frame') { for (const q of env.plats) if (contains(fr, q, 0) && q.w >= this.bodyLen * 0.6) link(fr, q); }
    else if (contains(fr, p, 0)) {
      link(p, fr);
      // nothing below until the bottom of the window: let go and land on the window floor
      const x = p.x + p.w / 2, y0 = p.y + p.h;
      if (fr.y + fr.h - y0 > 30 && !env.plats.some(q => q !== p && q.y > y0 && q.y < fr.y + fr.h && x > q.x && x < q.x + q.w) && this.allowed(p, sOf(p, x, y0), env))
        out.push({ type: 'drop', from: p, fs: sOf(p, x, y0), to: fr, ts: fr.w + fr.h + (fr.x + fr.w - x), len: fr.y + fr.h - y0 });
    }
    return out;
  }

  overTextAt(p: Platform, s: number, texts: Platform[]) {
    const q = perimPoint(p, s, this.R); const cx = q.x + q.nx * this.R, cy = q.y + q.ny * this.R;
    for (const t of texts) if (cx > t.x + 1 && cx < t.x + t.w - 1 && cy > t.y + 1 && cy < t.y + t.h - 1) return true;
    return false;
  }

  /** Is the body lying over some text block right now? (it may cross text, but should not stay on it) */
  coversText(env: Env): boolean {
    if (this.alpha < 0.5) return false;
    if (this.surf?.p.kind === 'frame') return false;   // the window's own walls: text running up to them does not matter
    for (let d = 0; d <= this.bodyLen; d += this.spacing * 2) {
      const q = this.sample(d); const cx = q.x + q.nx * this.R, cy = q.y + q.ny * this.R;
      for (const t of env.texts) if (cx > t.x + 1 && cx < t.x + t.w - 1 && cy > t.y + 1 && cy < t.y + t.h - 1) return true;
    }
    return false;
  }

  /** The window frame moved (scroll) or changed size (resize/zoom): stay at the same place on the screen edge. */
  frameChanged(old: Rect, nu: Platform) {
    if (this.surf?.p.kind === 'frame') {
      if (Math.abs(old.w - nu.w) > 0.5 || Math.abs(old.h - nu.h) > 0.5) { this.surf = { p: nu, s: remapS(old, nu, this.surf.s) }; this.retrail(); }
      else { const dx = nu.x - old.x, dy = nu.y - old.y; for (const q of this.path) { q.x += dx; q.y += dy; } this.head.x += dx; this.head.y += dy; this.surf.p = nu; }
    } else if (this.bridge?.to.kind === 'frame') { const b = this.bridge, nb = perimPoint(nu, b.ts, this.R); b.to = nu; b.a = { ...this.head }; b.b = nb; b.len = Math.max(1, Math.hypot(nb.x - this.head.x, nb.y - this.head.y)); b.t = 0; }
  }

  private flip(): boolean {
    const pts: PathPt[] = [];
    for (let d = this.bodyLen + 4; d >= 0; d -= 2) pts.push(this.sample(d));
    const nh = pts[0];
    const p = this.surf?.p.kind === 'frame' ? null : nh.pid >= 0 ? this.surf && this.surf.p.id === nh.pid ? this.surf.p : null : null;   // on the window edges the exact perimeter geometry is used
    if (!p) {
      // tail is not on this surface (just arrived): turn in place while curled up, re-laying the body behind
      // (head goes to where the tail is, so turning round never moves the body)
      if (!this.surf) return false;
      const Pm = perim(this.surf.p);
      this.surf = { p: this.surf.p, s: wrap(this.surf.s - this.dir * this.bodyLen * 0.93, Pm) };
      this.dir = (-this.dir) as 1 | -1; this.retrail(); return true;
    }
    const nb = pts[Math.min(12, pts.length - 1)];
    const P = perim(p);
    this.path = pts.map(q => ({ ...q, l: 2 })); this.path[this.path.length - 1].l = 0; this.total = (pts.length - 1) * 2;
    this.surf = { p, s: nh.s };
    this.dir = nb.pid === p.id ? (wrap(nh.s - nb.s, P) < P / 2 ? 1 : -1) : (-this.dir as 1 | -1);
    const q = perimPoint(p, nh.s, this.R); this.head = { x: q.x, y: q.y, nx: q.nx, ny: q.ny };
    return true;
  }

  private takeEdge(e: Edge, env: Env) {
    this.lastPid = e.from.id;
    if (e.type === 'drop') { this.letGo(); this.fall!.vy = 10; return; }
    if (this.leavesUpward(e)) { this.plan = null; this.goalS = null; this.start('idle', 1); return; }   // stale plan: never up off a wall or ceiling
    const a = perimPoint(e.from, e.fs, this.R), b = perimPoint(e.to, e.ts, this.R);
    if (Math.hypot(b.x - a.x, b.y - a.y) > Math.max(e.len, 10) * 1.6 + this.bodyLen * 0.6 || !this.allowed(e.to, e.ts, env)) { this.start('idle', 1); return; }   // stale (things moved)
    this.mode = 'bridge'; this.surf = null;
    this.bridge = { a, b, len: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), t: 0, to: e.to, ts: e.ts };
    this.start('cross', 30, { top: rr(env.rnd, this.sp.speed[0], this.sp.speed[1]) * this.scale });
  }

  private arriveOn(p: Platform, s: number, vx: number, vy: number, env: Env) {
    this.mode = 'surface'; this.surf = { p, s: wrap(s, perim(p)) }; this.bridge = null; this.fall = null;
    const q = perimPoint(p, s, this.R), q2 = perimPoint(p, s + 2, this.R);
    const tx = q2.x - q.x, ty = q2.y - q.y;
    this.dir = tx * vx + ty * vy >= 0 ? 1 : -1;
    if (Math.abs(tx * vx + ty * vy) < 0.1 * Math.hypot(vx, vy) * 2) this.dir = env.rnd() < 0.5 ? 1 : -1;
    this.head = { x: q.x, y: q.y, nx: q.nx, ny: q.ny };
  }

  // ---------- update ----------
  update(dt: number, env: Env) {
    dt = Math.min(dt, 0.07);
    this.t += dt; this.actT += dt;
    { const dk = Math.exp(-dt * 7); this.sm.x *= dk; this.sm.y *= dk; }
    if (this.mode === 'surface' && this.alpha > 0 && this.alpha < 1 && this.act !== 'fade') this.alpha = Math.min(1, this.alpha + dt * 1.2);
    if (this.surf) { this.visited.add(this.surf.p.id); if (this.visited.size > 400) this.visited.clear(); }
    if (this.silk && this.mode !== 'drop') { this.silk.a -= dt * 0.8; if (this.silk.a <= 0) this.silk = null; }
    if (env.resizing && !env.edgeOnly) { this.speed *= 0.5; this.updateParams(dt, env); return; }
    this.reactToMouse(env);
    this.seekFood(env);
    if (this.freeze && !(this.mode === 'drop' && this.data.tumble)) this.freeze = null;
    this.maybeFall(dt, env);
    const rnd = env.rnd;
    const base = (this.data.top ?? 14 * this.scale) as number;
    const g = this.sp.gait;
    const pulse = (1 - g.pulse) + g.pulse * 3.3 * Math.max(0, Math.sin(this.phase)) ** 1.5;

    // hanging on a thread always keeps falling, whatever else asked for attention
    if (this.mode === 'drop' && this.fall && !['drop', 'wait', 'fade'].includes(this.act)) { this.act = 'drop'; this.actT = 0; this.actDur = 99; }
    switch (this.act) {
      case 'walk': {
        const sf = this.surf; if (!sf || this.mode !== 'surface') { this.start('idle', 1); break; }
        const P = perim(sf.p); const rem = this.goalS === null ? 0 : wrap((this.goalS - sf.s) * this.dir, P);
        // ease in at the start, ease out over the last ~12px (no sudden starts or stops)
        const want = base * Math.min(1, 0.25 + rem / (12 * this.scale));
        this.speed += (want - this.speed) * Math.min(1, dt * 2);
        const ds = rem <= 1.5 ? rem : Math.min(rem, Math.max(0.6 * this.scale * dt * 30 * 0.1, this.speed * pulse * dt));
        if (!this.allowed(sf.p, sf.s + this.dir * Math.max(ds, 1) , env)) {
          this.stat.blockedTurns++; this.goalS = null; this.pendingEdge = null; this.plan = null; this.speed = 0; this.start('idle', rr(rnd, 1, 3)); break;
        }
        sf.s = wrap(sf.s + this.dir * ds, P);
        const q = perimPoint(sf.p, sf.s, this.R); this.head = { x: q.x, y: q.y, nx: q.nx, ny: q.ny };
        if (rem - ds <= 0.5) {
          this.goalS = null; if (!env.edgeOnly) this.speed = 0;
          const e = this.pendingEdge; this.pendingEdge = null;
          if (e) this.takeEdge(e, env);
          else if (this.afterWalk === 'lower') { this.afterWalk = null; if (this.landingBelow(this.head.x, this.head.y, env)) { this.goalS = null; this.letGo(); } else this.start('idle', 1.5); }
          else if (this.nearFood(env)) this.start('eat', 4.5);
          else if (env.edgeOnly) this.choose(env);
          else this.start('idle', this.dur('short', rnd));
        }
        break;
      }
      case 'turn': {
        // a caterpillar turns by gathering itself up, swinging the head back over its own body and unfolding the other way: nothing jumps
        this.speed *= 0.85;
        if (this.sp.motion) {
          // turning on the spot: it pivots about its vertical axis (the body keeps its thickness and roundness, nothing folds or flips over);
          // the path's heading is swapped at the half-way point, when it is seen head-on
          const f = Math.min(1, this.actT / this.actDur), sm = (x: number) => x * x * (3 - 2 * x);
          if (f < 0.5) this.turnPsi = (Math.PI / 2) * sm(f / 0.5);
          else {
            if (!this.data.flipped) { this.data.flipped = true; if (!this.flip()) { this.goalS = null; this.pendingEdge = null; this.stat.blockedTurns++; } }
            this.turnPsi = (Math.PI / 2) * (1 - sm((f - 0.5) / 0.5));
          }
          if (f >= 1) {
            this.turnPsi = 0;
            if (this.goalS !== null) { this.newGait(rnd); this.start('walk', 120, { top: rr(rnd, this.sp.speed[0], this.sp.speed[1]) * this.scale * this.gaitF }); }
            else this.start('idle', 1);
          }
          break;
        }
        const f = this.actT / this.actDur, KMAX = 0.72;
        const sm = (x: number) => x * x * (3 - 2 * x);
        this.headLiftT = 0.2; this.curlT = 0;
        if (f < 0.3) { this.turnK = KMAX * sm(f / 0.3); this.turnM = 0; }
        else if (f < 0.7) { this.turnK = KMAX; this.turnM = sm((f - 0.3) / 0.4); }
        else { this.turnK = KMAX * (1 - sm((f - 0.7) / 0.3)); this.turnM = 1; }
        if (f >= 0.7 && !this.data.flipped) {
          this.data.flipped = true; this.turnM = 0;
          if (!this.flip()) { this.goalS = null; this.pendingEdge = null; this.stat.blockedTurns++; }
        }
        if (this.data.flipped) this.turnM = 0;
        if (f >= 1) {
          this.turnK = 0; this.turnM = 0;
          if (this.goalS !== null) { this.newGait(rnd); this.start('walk', 120, { top: rr(rnd, this.sp.speed[0], this.sp.speed[1]) * this.scale * this.gaitF }); }
          else this.start('idle', 2);
        }
        break;
      }
      case 'cross': {
        const b = this.bridge; if (!b) { this.start('idle', 1); break; }
        this.speed += (base - this.speed) * Math.min(1, dt * 2);
        b.t = Math.min(1, b.t + (this.speed * pulse * dt) / b.len);
        const t = b.t, nx = b.a.nx + (b.b.nx - b.a.nx) * t, ny = b.a.ny + (b.b.ny - b.a.ny) * t, nl = Math.hypot(nx, ny) || 1;
        this.head = { x: b.a.x + (b.b.x - b.a.x) * t, y: b.a.y + (b.b.y - b.a.y) * t, nx: nx / nl, ny: ny / nl };
        if (t >= 1) { this.arriveOn(b.to, b.ts, b.b.x - b.a.x, b.b.y - b.a.y, env); this.continuePlan(env); }
        break;
      }
      case 'drop': this.stepDrop(dt, env); break;
      case 'tumble': if (!this.surf || this.mode !== 'surface') { this.inv = 0; this.rock = 0; this.start('idle', 1); } else this.stepTumble(dt, env); break;
      case 'hide': { this.u = ease(clamp(this.actT / this.actDur, 0, 1)); if (this.actT >= this.actDur) { this.u = 1; this.start('hidden', rr(rnd, 5, 16), { leave: this.data.leave }); } break; }
      case 'hidden': { this.u = 1; if (this.data.leave && this.actT > 1.5) { this.alpha = 0; this.u = 0; this.occluder = null; this.start('wait', rr(rnd, 1.5, 4)); break; } if (this.actT >= this.actDur) { this.uMode = 'out'; this.start('peek', rr(rnd, 7, 14), { phase: 0, goal: 1 }); } break; }
      case 'peek': this.stepPeek(dt, env); break;
      case 'emerge': {
        const f = clamp(this.actT / this.actDur, 0, 1); this.u = this.uPeek() * (1 - ease(f)); this.headLiftT = 0.15;
        if (f >= 1) { this.u = 0; this.occluder = null; this.choose(env); }
        break;
      }
      case 'startled': { this.speed = 0; if (this.actT > 0.8) this.start('curl', rr(rnd, 4, 9)); break; }
      case 'eat': {
        // clearly visible chewing: the head dips and rises, the mouth opens wide and shuts, five times a second or so
        const chew = Math.sin(this.actT * 11) > 0;
        this.speed = 0; this.headLiftT = chew ? 0.9 : 0.05; this.eating = chew ? 1 : 0.1;
        // now and then: a delighted "mmm!" with little burst lines by the face
        if (this.wowAt === -2) this.wowAt = rnd() < 0.6 ? rr(rnd, 0.5, 2.4) : -1;
        this.wow = this.wowAt >= 0 && this.actT >= this.wowAt && this.actT < this.wowAt + 1.1 ? Math.sin(Math.PI * (this.actT - this.wowAt) / 1.1) : 0;
        const f = this.nearFood(env); if (f) f.left = Math.max(0, f.left - dt / this.actDur);
        // the food moved away (window resized, page changed) or is gone: stop chewing at thin air
        if (this.actT >= this.actDur || !f) { this.eating = 0; this.wow = 0; this.wowAt = -2; this.start('curl', rr(rnd, 6, 12)); }
        break;
      }
      case 'fade': { this.speed = 0; this.alpha = Math.max(0, 1 - this.actT / this.actDur); if (this.actT >= this.actDur) { this.alpha = 0; this.start('wait', rr(rnd, 1, 3)); } break; }
      case 'wait': if (env.edgeOnly && env.frame) { if (this.actT >= this.actDur && !this.placeOnEdge(env)) { this.actT = 0; this.actDur = 0.8; } break; }
        if (this.actT >= this.actDur && !((env.frame && !this.preferDescend && rnd() < 0.4 && this.enterFromEdge(env)) || this.descend(env) || this.enterFromEdge(env) || this.enterFromEdge(env, true))) { this.actT = 0; this.actDur = 1.5; } break;   // a page that is text from edge to edge: just peek in at the window edge
      case 'greet': {
        this.speed *= 0.85;
        const f = this.actT / this.actDur, k = this.data.kind as string;
        this.curlT = 0; this.stretchT = 0; this.headLiftT = 0.2;
        if (k !== 'bounce') this.hop *= 0.6;   // a restarted greeting never leaves the hop behind
        if (k === 'nod') this.headLiftT = Math.sin(this.actT * 7) > 0 ? 1.3 : 0.1;
        else if (k === 'wave') { this.headLiftT = 1.5; this.lookT = { x: 1.3 * Math.sin(this.actT * 8), y: -0.3 }; this.lookIn = 1; }
        else if (k === 'stretch') { this.stretchT = f < 0.6 ? 0.35 : 0; this.headLiftT = 1.1; }
        else if (k === 'bounce') { this.squash = Math.max(this.squash, 0.9 * Math.abs(Math.sin(this.actT * 5.5)) * clamp((1 - f) / 0.12, 0, 1)); this.headLiftT = Math.sin(this.actT * 5.5) > 0 ? 0.9 : 0.1; }   // joy: pulses and bobs in place, the underside stays on the surface
        else if (k === 'curl') { this.curlT = f < 0.55 ? 0.8 : 0; this.headLiftT = 0.8; }
        else if (k === 'wiggle') { this.forceMove = 1; this.headLiftT = 0.5; this.lookT = { x: Math.sin(this.actT * 12), y: 0 }; this.lookIn = 1; }
        // self-initiated shows: big, easy to read
        else if (k === 'rear') { this.headLiftT = f < 0.2 ? 0.8 : 2.0; this.stretchT = f > 0.2 && f < 0.85 ? 0.12 : 0; this.lookT = { x: 0.5 * Math.sin(this.actT * 1.6), y: -0.5 }; this.lookIn = 1; }
        else if (k === 'lookaround') { this.headLiftT = 0.7; this.lookT = { x: Math.sin(this.actT * 1.3) * 1.3, y: -0.1 }; this.lookIn = 1; }
        else if (k === 'ball') { this.curlT = f < 0.7 ? 1.0 : 0; this.headLiftT = f < 0.7 ? 0.2 : 0.9; this.squash = Math.max(this.squash, f < 0.15 ? 0.5 : 0); }
        else if (k === 'sway') { this.headLiftT = 1.2 + 0.9 * Math.sin(this.actT * 2.2); this.lookT = { x: 0, y: -0.4 }; this.lookIn = 1; }
        else if (k === 'inch') { const ph = Math.sin(this.actT * 6); this.stretchT = ph > 0 ? 0.4 : 0; this.curlT = ph > 0 ? 0 : 0.55; this.headLiftT = ph > 0 ? 0.9 : 0.1; }
        else if (k === 'sniff') { const ph = Math.sin(this.actT * 9); this.headLiftT = ph > 0.2 ? 1.4 : 0.05; this.lookT = { x: 0.6, y: 0.4 }; this.lookIn = 1; }
        if (this.actT >= this.actDur) this.choose(env);
        break;
      }
      case 'look': case 'inspect': case 'stretch': default: {
        this.speed *= 0.85;
        if (this.act === 'stretch') { const f = this.actT / this.actDur; this.stretchT = f < 0.55 ? 0.18 : 0; this.headLiftT = f < 0.55 ? 0.4 : 0; }
        if (this.actT >= this.actDur || (env.edgeOnly && !this.sp.motion && this.actT > 0.25 && ['idle', 'look', 'inspect', 'curl', 'sleep', 'stretch'].includes(this.act))) this.choose(env);
      }
    }
    // gait: the phase runs only while actually moving
    const moving = (this.act === 'walk' || this.act === 'cross') ? Math.min(1, this.speed / (6 * this.scale)) : this.forceMove;
    this.forceMove = 0; if (this.act !== 'greet') this.hop *= 0.6;
    this.hop = 0;   // (no whole-body hop on any surface: the underside never leaves it)
    this.walkAmt += (moving - this.walkAmt) * Math.min(1, dt * 4);
    if (this.walkAmt > 0.02) this.phase += g.freq * this.gaitF * 6.283 * dt * (0.6 + 0.4 * this.walkAmt);
    if (this.act !== 'hide' && this.act !== 'hidden' && this.act !== 'peek' && this.act !== 'emerge') { this.u += (0 - this.u) * Math.min(1, dt * 4); if (this.u < 0.01) this.occluder = null; }
    else if (this.surf) this.occluder = this.surf.p;
    // resting on top of text is fine for a moment, not for long: move on
    const onFrameNow = this.surf?.p.kind === 'frame';
    // along the window edge it counts even while walking (on phones text often runs right up to the edge)
    const resting = onFrameNow ? this.act !== 'wait' && this.act !== 'drop' : !['walk', 'cross', 'drop', 'turn', 'wait', 'eat'].includes(this.act);
    const walkingOver = !onFrameNow && (this.act === 'walk' || this.act === 'turn');
    const tuckedBehind = this.u > 0.3 && this.occluder?.kind === 'text' && env.textLayer === 'behind';
    // last resort: if it keeps ending up over text, let itself down on a thread to somewhere else
    const coveringNow = !tuckedBehind && this.mode !== 'drop' && this.act !== 'wait' && this.act !== 'tumble' && this.coversText(env);
    // sitting still on text counts double: a cat may stroll across the page, but should not settle on it
    this.edgeGrace = Math.max(0, this.edgeGrace - dt);
    if (this.surf?.p.kind === 'frame' && this.mode === 'surface') this.frameT += dt; else if (this.mode === 'surface') { this.frameT = Math.max(0, this.frameT - dt); this.preferDescend = false; }
    const still = ['idle', 'look', 'sleep', 'curl', 'inspect', 'eat', 'stretch', 'turn'].includes(this.act);
    this.coverLong = coveringNow ? this.coverLong + dt * (still ? 2 : 1) : Math.max(0, this.coverLong - dt * 0.5);
    if (this.coverLong > 4.5 && this.mode === 'surface' && this.surf && !['hide', 'hidden', 'peek', 'emerge', 'fade'].includes(this.act)) { this.coverLong = 0; this.goalS = null; this.pendingEdge = null; this.plan = null; if (this.surf.p.kind === 'frame') this.start('hide', 2.5, { leave: true }); else if (!this.inView(env)) { if (!this.descend(env)) this.start('fade', 1.2); } else if (this.head.ny < -0.5 || !this.landingBelow(this.head.x, this.head.y, env)) this.start('fade', 1.2); else this.letGo(); }
    if ((resting || walkingOver) && coveringNow) this.textCover += resting ? dt : dt * 0.5; else this.textCover = Math.max(0, this.textCover - dt * 2);
    if (this.textCover > 2.5 && this.mode === 'surface' && this.surf && ['idle', 'look', 'inspect', 'stretch', 'curl', 'sleep', 'startled'].includes(this.act)) { this.textCover = 0; this.startLocalWalk(env); }
    else if (this.textCover > 3 && walkingOver) { this.textCover = 0; this.goalS = null; this.pendingEdge = null; this.plan = null; this.start('idle', 0.3); }
    else if (this.textCover > 1.5 && onFrameNow && this.edgeGrace <= 0 && !['hide', 'hidden', 'peek', 'emerge'].includes(this.act)) { this.textCover = 0; this.goalS = null; this.pendingEdge = null; this.plan = null; this.start('hide', 2.5, { leave: true }); }
    this.updateParams(dt, env);
    this.push();
    for (const k of [this.head.x, this.head.y]) if (!Number.isFinite(k)) { this.stat.nan++; this.descend(env); }
  }

  private continuePlan(env: Env) {
    if (this.plan && this.plan.length && this.surf) {
      const e = this.plan.shift()!;
      const here = env.byId.get(e.from.id);
      if (here && here.id === this.surf.p.id && this.goTo(e.fs, env, e)) return;
      this.plan = null;
    }
    const nf = this.nearestFood(env); if (nf && this.surf && nf.landed!.p.id === this.surf.p.id) { if (this.goToShortest(nf.landed!.s, env)) return; }
    this.start('idle', rr(env.rnd, 1.5, 4));
  }

  /** The food within reach of the mouth (nearest first), or null. */
  private nearFood(env: Env): Food | null {
    let best: Food | null = null, bd = 14 * this.scale + 8;
    for (const f of env.foods) { if (!f.landed || f.left <= 0) continue; const d = Math.hypot(this.head.x - f.x, this.head.y - f.y); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  /** How far to crawl to a food: along the window frame the shorter way round, else straight-line. */
  private foodDist(f: Food): number {
    const sf = this.surf!;
    if (f.landed && f.landed.p.id === sf.p.id) { const P = perim(sf.p), fwd = wrap(f.landed.s - sf.s, P); return Math.min(fwd, P - fwd); }
    return 1e4 + Math.hypot(this.head.x - f.x, this.head.y - f.y);
  }
  /** The nearest food that has landed (by the way the creature would crawl). */
  private nearestFood(env: Env): Food | null {
    if (!this.surf) return null;
    let best: Food | null = null, bd = 1e12;
    for (const f of env.foods) { if (!f.landed || f.left <= 0) continue; const d = this.foodDist(f); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  /** goTo, but the shorter way round (no habit of keeping its heading when the food is just behind). */
  private goToShortest(target: number, env: Env): boolean {
    const sf = this.surf!, P = perim(sf.p), fwd = wrap(target - sf.s, P);
    const d: 1 | -1 = fwd <= P - fwd ? 1 : -1;
    return this.goTo(target, env, null, d) || this.goTo(target, env);
  }

  private seekFood(env: Env) {
    if (this.act === 'eat' || this.mode !== 'surface' || !this.surf || this.act === 'turn' || this.act === 'cross' || this.act === 'tumble') return;
    let f = this.nearestFood(env); if (!f) return;
    // keep heading for the food it already chose unless another has become clearly nearer (no dithering)
    const cur = env.foods.find(x => x.id === this.data.foodId && x.landed && x.left > 0);
    if (cur && this.foodDist(cur) <= this.foodDist(f) * 1.3 + 20) f = cur;
    if (this.data.foodId === f.id) return;
    const here = this.surf.p.id;
    if (here === f.landed!.p.id) {
      if (this.nearFood(env)) { this.start('eat', 4.5); return; }
      this.u = 0; this.occluder = null;
      if (this.goToShortest(f.landed!.s, env)) { this.data.foodId = f.id; return; }
    }
    const r = route(env.graph, here, f.landed!.p.id);
    if (r && r.length) { this.plan = r.slice(1); this.u = 0; if (this.goTo(r[0].fs, env, r[0])) { this.data.foodId = f.id; return; } }
    // no way there by crawling: come down on a thread right above it
    if (env.view.y < f.y && f.y < env.view.y + env.view.h && env.caps) { if (this.descend(env, f.x)) this.data.foodId = f.id; }
  }

  private uPeek() { const K = 1 + (this.N - 1) * GAP; return ((this.N - 1) * GAP + 0.03) / K; }
  private stepPeek(dt: number, env: Env) {
    const d = this.data, rnd = env.rnd; d.phase += dt;
    const target = d.goal ? this.uPeek() : 1, rate = d.goal ? 0.16 : 0.5;
    const pause = d.goal && Math.sin(d.phase * 1.7) > 0.55;
    if (!pause) this.u += Math.sign(target - this.u) * Math.min(Math.abs(target - this.u), rate * dt);
    this.headLiftT = this.u < this.uPeek() + 0.08 ? 0.35 : 0;
    if (this.u <= this.uPeek() + 0.01 && d.goal) { this.lookIn -= dt; if (this.lookIn <= 0) { this.lookIn = rr(rnd, 0.9, 2.2); this.lookT = { x: rr(rnd, -1, 1), y: rr(rnd, -0.5, 0.5) }; } }
    if (this.actT > this.actDur) {
      if (d.goal) { if (rnd() < 0.5) { d.goal = 0; this.actDur = this.actT + 3; } else this.start('emerge', 4.5); }
      else if (this.u >= 0.99) { this.u = 1; this.start('hidden', rr(rnd, 5, 14)); }
    }
  }

  private stepDrop(dt: number, env: Env) {
    const f = this.fall!; const h = this.head; const py = h.y;
    const tum = !!this.data.tumble, vmax = (tum ? 900 : 240) * this.scale;
    f.vy = Math.min(vmax, f.vy + 420 * dt);
    h.y += f.vy * dt;
    if (this.silk) { this.silk.a = 1; }
    for (const p of env.plats) {
      if (py > p.y + 0.5 || h.y < p.y || h.x < p.x + 2 || h.x > p.x + p.w - 2) continue;
      if (blockedAt(env, h.x, p.y - this.R) || p.y < this.R * 3 || p.y < env.view.y + this.R * 2) continue;
      if (env.texts.some(t => h.x > t.x && h.x < t.x + t.w && p.y - this.R > t.y && p.y - this.R < t.y + t.h)) continue;   // not onto a spot that lies over text   // never land where the body would stick out of the page/view top
      this.arriveOn(p, h.x - p.x, h.nx, 0, env); this.squash = 0.6;
      if (tum && this.sp.tumble) { this.startTumble(env, this.data.hx); return; }
      this.start('idle', rr(env.rnd, 1.5, 3.5));
      if (this.plan) this.continuePlan(env);
      this.data.foodId = undefined;
      return;
    }
    const fr = env.frame;
    if (fr && py <= fr.y + fr.h && h.y >= fr.y + fr.h && h.x > fr.x + 4 && h.x < fr.x + fr.w - 4) {
      h.y = fr.y + fr.h; const hx = this.data.hx; this.arriveOn(fr, fr.w + fr.h + (fr.x + fr.w - h.x), h.nx, 0, env); this.squash = 0.6;
      if (tum && this.sp.tumble) { this.startTumble(env, hx); return; }
      this.start('idle', rr(env.rnd, 1, 2.5)); this.data.foodId = undefined; return;
    }
    if (h.y > env.docH + 40 || h.y > env.view.y + env.view.h + 400) { this.alpha = 0; this.start('wait', 1.5); }
  }

  /** A click: look toward it; close by, say hello (a different greeting each time). */
  greet(px: number, py: number, near: boolean, rnd: () => number, env?: Env) {
    if (this.mode !== 'surface' || !this.surf || this.alpha < 0.5) return;
    if (['drop', 'cross', 'hide', 'hidden', 'peek', 'emerge', 'eat', 'startled', 'wait', 'fade', 'turn', 'tumble'].includes(this.act) || (this.act === 'greet' && this.actT < 1.2)) return;
    const h = this.head;
    // hit on a ceiling: sometimes it lets go and drops (and then struggles back onto its feet)
    if (near && env && h.ny > 0.7 && rnd() < 0.5 && this.startFall(env)) return;
    this.lookT = { x: clamp((px - h.x) / 160, -1, 1), y: clamp((py - h.y) / 160, -1, 1) }; this.lookIn = 2.5;
    if (!near) return;     // far away: just a glance
    const kinds = ['nod', 'wave', 'stretch', 'bounce', 'ball', 'wiggle', 'sway', 'rear', 'inch'];
    const prevKind = this.data?.kind; let k = kinds[Math.floor(rnd() * kinds.length)]; if (k === prevKind) k = kinds[(kinds.indexOf(k) + 1) % kinds.length];
    this.goalS = null; this.pendingEdge = null; this.plan = null; this.lastShow = this.t; this.lastShowKind = k;
    this.start('greet', rr(rnd, 1.8, 2.8), { kind: k });
  }

  private reactToMouse(env: Env) {
    const m = env.mouse; if (!m) return;
    const h = this.head; const d = Math.hypot(m.x - h.x, m.y - h.y);
    if (['drop', 'cross', 'startled', 'hidden', 'hide', 'eat', 'turn', 'greet', 'tumble'].includes(this.act)) return;
    if (env.caps.extraAnims && d < 60 && m.speed > 900 && this.t - this.lastStartled > 12) { this.lastStartled = this.t; this.goalS = null; this.pendingEdge = null; this.start('startled', 1); }
    else if (d < 200 && this.act === 'sleep' && m.speed > 400) this.start('look', 3);
    else if (d < 240 && (this.act === 'idle' || this.act === 'look')) this.lookT = { x: clamp((m.x - h.x) / 200, -1, 1), y: clamp((m.y - h.y) / 200, -1, 1) };
  }

  private updateParams(dt: number, env: Env) {
    const k = (v: number, t: number, r: number) => v + (t - v) * Math.min(1, dt * r);
    this.curl = k(this.curl, this.curlT, 2.4); this.stretch = k(this.stretch, this.stretchT, 2.2); this.headLift = k(this.headLift, this.headLiftT, 2.6);
    this.breath = Math.sin(this.t * (this.act === 'sleep' ? 1.1 : 2.2));
    this.blinkIn -= dt; if (this.blinkIn <= 0 && this.act !== 'sleep') { this.blinkT = 0.16; this.blinkIn = rr(env.rnd, 2.5, 7); }
    if (this.blinkT > 0) this.blinkT -= dt;
    this.eye = k(this.eye, this.eyeT, 3); this.eyeOpen = this.blinkT > 0 ? 0 : this.eye;
    if (this.act === 'look' || this.act === 'inspect') { this.lookIn -= dt; if (this.lookIn <= 0) { this.lookIn = rr(env.rnd, 1.1, 2.6); this.lookT = { x: rr(env.rnd, -1, 1), y: rr(env.rnd, -0.6, 0.6) }; } }
    else if (this.act === 'walk' || this.act === 'cross') this.lookT = { x: 0.4, y: 0 };
    this.look.x = k(this.look.x, this.lookT.x, 3); this.look.y = k(this.look.y, this.lookT.y, 3);
    this.squash = Math.max(0, this.squash - dt * 1.6);
    for (let i = 0; i < 2; i++) {
      const a = this.ant[i];
      const nz = Math.sin(this.t * (1.3 + i * 0.7) + i * 2) * 0.2;
      const ex = (this.act === 'inspect' ? 0.7 : this.act === 'startled' ? -0.7 : this.act === 'greet' ? (this.data.kind === 'wave' || this.data.kind === 'wiggle' ? 1.2 : 0.6) : 0.1) * Math.sin(this.t * (this.act === 'greet' ? 9 : 5 + i * 1.3));
      const target = (this.act === 'sleep' || this.act === 'curl' ? -0.5 : 0) + this.look.x * 0.3 + nz + ex;
      a.v += ((target - a.a) * 55 - a.v * 7) * dt; a.a += a.v * dt;
    }
  }
}

export function blockedAt(env: Env, x: number, y: number) {
  for (const a of env.avoid) if (x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h) return true;
  return false;
}
