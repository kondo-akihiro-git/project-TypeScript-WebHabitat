import type { Platform, Rect, Caps } from '../shared/types';

export const N = 10;                    // segments, head = 0
export const GAP = 0.33;                // hide/peek stagger
export const K = 1 + (N - 1) * GAP;
export const U_PEEK = ((N - 1) * GAP + 0.03) / K;
export const SCALE = 1.0;
export const RAD = [11.5, 10.2, 9.8, 10.4, 10.9, 11.1, 10.7, 9.9, 8.7, 7.2];
const G = 1000;

export interface Surf { p: Platform; edge: 0 | 1 | 2; s: number }
export interface Pt { x: number; y: number; nx: number; ny: number; l: number; sf: Surf | null }
export interface Env {
  plats: Platform[]; avoid: Rect[]; docW: number; docH: number;
  view: Rect; mouse: { x: number; y: number; speed: number } | null;
  caps: Caps; weights: Record<string, number>; claimed: Set<number>; rnd: () => number;
}

const rr = (rnd: () => number, a: number, b: number) => a + (b - a) * rnd();
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (t: number) => t * t * (3 - 2 * t);

type Act = 'idle' | 'look' | 'inspect' | 'stretch' | 'curl' | 'sleep' | 'walk' | 'turn' | 'hide' | 'hidden' | 'peek' | 'emerge' | 'air' | 'startled' | 'retreat';

export class Creature {
  id: number; seed: number; hue: number;
  surf: Surf | null = null;
  air: { vx: number; vy: number } | null = null;
  head = { x: 0, y: 0, nx: 0, ny: -1 };
  dir: 1 | -1 = 1; sp = 0;
  path: Pt[] = []; total = 0;
  act: Act = 'idle'; actT = 0; actDur = 3; prev: Act = 'idle'; data: any = {};
  t = 0; alpha = 0; lastStartled = -99;
  // animation params (smoothed)
  curl = 0; curlT = 0; stretch = 0; stretchT = 0; headLift = 0; headLiftT = 0;
  eye = 1; eyeT = 1; blinkIn = 3; blinkT = 0; breath = 0; phase = 0; walkAmt = 0;
  u = 1; uMode: 'in' | 'out' = 'out'; uT = 1; off = 0;      // hide/peek penetration; retreat offset
  look = { x: 0, y: 0 }; lookT = { x: 0, y: 0 }; lookIn = 0;
  squash = 0;
  ant = [{ a: 0, v: 0 }, { a: 0, v: 0 }];
  bodyLen = 0;
  hidden = false;
  occluder: Platform | null = null;

  constructor(id: number, rnd: () => number) {
    this.id = id; this.seed = Math.floor(rnd() * 1e9); this.hue = rr(rnd, -6, 8);
    this.bodyLen = (N - 1) * 13.2 * SCALE;
  }

  get spacing() { return 13.2 * SCALE; }

  // ---------- geometry helpers ----------
  static point(sf: Surf) {
    const { p, edge, s } = sf;
    if (edge === 0) return { x: p.x + s, y: p.y, nx: 0, ny: -1 };
    if (edge === 1) return { x: p.x + p.w, y: p.y + s, nx: 1, ny: 0 };
    return { x: p.x, y: p.y + s, nx: -1, ny: 0 };
  }
  maxS(sf: Surf) { return sf.edge === 0 ? sf.p.w : Math.min(sf.p.h, 420); }

  sample(d: number): Pt {
    const P = this.path;
    if (!P.length) return { x: this.head.x, y: this.head.y, nx: 0, ny: -1, l: 0, sf: null };
    let i = 0;
    while (i < P.length - 1 && d > P[i].l) { d -= P[i].l; i++; }
    const a = P[i], b = P[Math.min(i + 1, P.length - 1)];
    const f = a.l > 0 ? clamp(d / a.l, 0, 1) : 0;
    const nx = a.nx + (b.nx - a.nx) * f, ny = a.ny + (b.ny - a.ny) * f, nl = Math.hypot(nx, ny) || 1;
    const sf = a.sf && b.sf && a.sf.p === b.sf.p && a.sf.edge === b.sf.edge ? { p: a.sf.p, edge: a.sf.edge, s: a.sf.s + (b.sf.s - a.sf.s) * f } : f < 0.5 ? a.sf : b.sf;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, nx: nx / nl, ny: ny / nl, l: 0, sf };
  }

  private push() {
    const h = this.head, P = this.path;
    const sf = this.surf ? { p: this.surf.p, edge: this.surf.edge, s: this.surf.s } : null;
    const pt: Pt = { x: h.x, y: h.y, nx: h.nx, ny: h.ny, l: 0, sf };
    if (!P.length) { P.unshift(pt); return; }
    const d = Math.hypot(h.x - P[0].x, h.y - P[0].y);
    if (d >= 1.5 || !P[0].sf !== !sf) { pt.l = d; this.total += d; P.unshift(pt); }
    else { const old = P[0]; const nd = P[1] ? Math.hypot(h.x - P[1].x, h.y - P[1].y) : 0; this.total += nd - old.l; Object.assign(old, pt, { l: nd }); }
    const max = this.bodyLen + 90;
    while (this.total > max && P.length > 3) { const last = P.pop()!; this.total -= P[P.length - 1].l; void last; }
  }

  // ---------- placement ----------
  placeOn(p: Platform, s: number, edge: 0 | 1 | 2 = 0, dir: 1 | -1 = 1) {
    this.surf = { p, edge, s }; this.air = null; this.dir = dir; this.sp = 0;
    const pt = Creature.point(this.surf); Object.assign(this.head, pt);
    this.path = []; this.total = 0;
    // pre-fill trail behind the head along the surface
    const steps = Math.ceil((this.bodyLen + 60) / 2);
    for (let i = steps; i >= 0; i--) {
      const ss = clamp(s - dir * i * 2, 0, this.maxS(this.surf));
      const q = Creature.point({ p, edge, s: ss });
      this.head.x = q.x; this.head.y = q.y; this.head.nx = q.nx; this.head.ny = q.ny;
      this.push();
    }
    Object.assign(this.head, pt);
    this.push();
  }

  rebind(plats: Platform[]) {
    const byId = new Map(plats.map(p => [p.id, p]));
    for (const pt of this.path) if (pt.sf) { const np = byId.get(pt.sf.p.id); if (np) pt.sf.p = np; }
    if (this.surf) {
      const np = byId.get(this.surf.p.id);
      if (np) { this.surf.p = np; Object.assign(this.head, Creature.point(this.surf)); }
      else if (this.act !== 'hidden') this.fall(0);
    }
    if (this.occluder) this.occluder = byId.get(this.occluder.id) || null;
  }

  // ---------- action machine ----------
  start(a: Act, dur: number, data: any = {}) {
    this.prev = this.act; this.act = a; this.actT = 0; this.actDur = dur; this.data = data;
    this.curlT = 0; this.stretchT = 0; this.headLiftT = 0; this.eyeT = 1;
    switch (a) {
      case 'curl': this.curlT = 0.78; this.eyeT = 0.35; break;
      case 'sleep': this.curlT = 0.9; this.eyeT = 0; break;
      case 'inspect': this.headLiftT = 0.95; break;
      case 'look': this.headLiftT = 0.2; break;
      case 'stretch': this.stretchT = 0.2; this.headLiftT = 0.35; break;
      case 'startled': this.squash = 1; this.headLiftT = 0.7; break;
      case 'peek': this.uMode = 'out'; break;
      case 'emerge': this.uMode = 'out'; break;
      case 'hide': this.uMode = 'in'; break;
    }
  }

  private dur(kind: 'short' | 'normal' | 'long' | 'sleep', rnd: () => number) {
    return kind === 'short' ? rr(rnd, 2, 5) : kind === 'normal' ? rr(rnd, 5, 15) : kind === 'long' ? rr(rnd, 15, 40) : rr(rnd, 30, 140);
  }

  private choose(env: Env) {
    const c = env.caps, w = env.weights, rnd = env.rnd;
    const s = this.surf;
    const cand: [Act, number][] = [
      ['idle', 3], ['look', 2.2], ['walk', 5 * (w.walk || 1)], ['curl', 0.9], ['sleep', 0.55 * (w.sleep || 1)],
    ];
    if (c.extraAnims) cand.push(['inspect', 2.2 * (w.inspect || 1)], ['stretch', 1.1]);
    if (c.hide && s && s.p.solid && s.p.w > 90) cand.push(['hide', 1.3 * (w.hide || 1)]);
    let tot = 0; const ws = cand.map(([a, wt]) => { const x = a === this.act ? wt * 0.15 : a === this.prev ? wt * 0.5 : wt; tot += x; return x; });
    let r = rnd() * tot, pick: Act = 'idle';
    for (let i = 0; i < cand.length; i++) { r -= ws[i]; if (r <= 0) { pick = cand[i][0]; break; } }
    switch (pick) {
      case 'idle': this.start('idle', this.dur(rnd() < 0.7 ? 'short' : 'normal', rnd)); break;
      case 'look': this.start('look', this.dur('short', rnd)); break;
      case 'inspect': this.start('inspect', rr(rnd, 4, 9)); break;
      case 'stretch': this.start('stretch', rr(rnd, 3.5, 5)); break;
      case 'curl': this.start('curl', this.dur('normal', rnd)); break;
      case 'sleep': this.start('sleep', this.dur('sleep', rnd)); break;
      case 'hide': this.start('hide', 3.8); break;
      case 'walk': this.startWalk(env); break;
    }
  }

  private startWalk(env: Env) {
    if (this.surf && this.surf.edge === 0 && this.surf.p.w < 40) { this.start('idle', 3); return; }
    this.start('walk', 40, { dist: rr(env.rnd, 60, 320), top: rr(env.rnd, 30, 46) });
  }

  private flip() {
    // Reverse the body: the tail becomes the head (hidden while the body is contracted).
    const pts: Pt[] = [];
    for (let d = this.bodyLen + 4; d >= 0; d -= 2) pts.push(this.sample(d));
    const nh = pts[0];
    if (!nh.sf) return false;
    const nb = pts[Math.min(14, pts.length - 1)];
    this.path = pts.map(p => ({ ...p, l: 2 })); this.total = (pts.length - 1) * 2;
    this.path[this.path.length - 1].l = 0;
    this.surf = { p: nh.sf.p, edge: nh.sf.edge, s: nh.sf.s };
    let dir: 1 | -1 = 1;
    if (nb.sf && nb.sf.p.id === nh.sf.p.id && nb.sf.edge === nh.sf.edge && Math.abs(nh.sf.s - nb.sf.s) > 0.5) dir = nh.sf.s > nb.sf.s ? 1 : -1;
    else if (nh.sf.edge === 0) dir = nb.sf?.edge === 1 ? -1 : 1;
    else dir = 1;
    this.dir = dir; Object.assign(this.head, Creature.point(this.surf));
    return true;
  }

  fall(vx: number) { this.surf = null; this.air = { vx, vy: 20 }; this.start('air', 99); }

  private lunge(env: Env): boolean {
    const h = this.head; let best: { p: Platform; tx: number; sc: number } | null = null;
    for (const p of env.plats) {
      if (this.surf && p.id === this.surf.p.id) continue;
      if (env.claimed.has(p.id) || p.w < 60 || env.avoid.some(a => ov(p, a))) continue;
      const tx = clamp(h.x, p.x + 14, p.x + p.w - 14), dx = tx - h.x, dy = p.y - h.y;
      if (dy < -110 || Math.abs(dx) > (dy > 0 ? 380 : 220)) continue;
      if (dy > 700) continue;
      const vis = p.y > env.view.y - 60 && p.y < env.view.y + env.view.h + 60 ? 1.6 : 0.6;
      const sc = vis * env.rnd() / (1 + Math.abs(dx) / 200 + Math.abs(dy) / 300);
      if (!best || sc > best.sc) best = { p, tx, sc };
    }
    if (!best) return false;
    const T = clamp(0.5 + Math.max(0, best.p.y - h.y) / 1100, 0.5, 0.95);
    this.surf = null;
    this.air = { vx: (best.tx - h.x) / T, vy: (best.p.y - h.y - 0.5 * G * T * T) / T };
    this.dir = this.air.vx >= 0 ? 1 : -1;
    this.start('air', 99, { lunge: true });
    return true;
  }

  private endOfEdge(side: 1 | -1, env: Env) {
    const sf = this.surf!; const c = env.caps;
    const roll = env.rnd();
    if (sf.edge === 0) {
      const canClimb = c.extraAnims && sf.p.h > 36 && sf.p.h < 2000;
      if (canClimb && roll < 0.45) {
        sf.edge = side === 1 ? 1 : 2; sf.s = 0; this.dir = 1; Object.assign(this.head, Creature.point(sf)); return;
      }
      if (roll < 0.8 && this.lunge(env)) return;
      sf.s = clamp(sf.s, 0, sf.p.w); this.beginTurn();
    } else {
      // bottom of a wall
      if (roll < 0.55 && this.lunge(env)) return;
      if (roll < 0.8) { this.fall(this.head.nx * 30); return; }
      sf.s = this.maxS(sf); this.beginTurn();
    }
  }
  private beginTurn() { this.start('turn', 1.5, { flipped: false }); }

  private advance(ds: number, env: Env) {
    const sf = this.surf; if (!sf) return;
    sf.s += ds;
    const max = this.maxS(sf);
    if (sf.edge === 0) {
      if (sf.s > max) this.endOfEdge(1, env); else if (sf.s < 0) this.endOfEdge(-1, env);
    } else {
      if (sf.s > max) this.endOfEdge(1, env);
      else if (sf.s < 0) { const e = sf.edge; sf.edge = 0; sf.s = e === 1 ? sf.p.w : 0; this.dir = e === 1 ? -1 : 1; }
    }
    if (this.surf) Object.assign(this.head, Creature.point(this.surf));
  }

  private land(p: Platform, x: number) {
    this.surf = { p, edge: 0, s: clamp(x - p.x, 0, p.w) }; this.air = null;
    Object.assign(this.head, Creature.point(this.surf));
    this.dir = (this.air as any)?.vx < 0 ? -1 : this.dir;
    this.squash = 1.2; this.sp = 0;
    this.start('idle', rr(Math.random, 1.5, 3.5));
  }

  // ---------- main update ----------
  update(dt: number, env: Env) {
    dt = Math.min(dt, 0.08);
    this.t += dt; this.actT += dt;
    this.alpha = Math.min(1, this.alpha + dt * 0.9);
    const rnd = env.rnd;
    this.reactToMouse(env);

    switch (this.act) {
      case 'walk': {
        const d = this.data; const target = d.dist > 0 ? d.top : 0;
        this.sp += (target - this.sp) * Math.min(1, dt * (target ? 1.6 : 3));
        const step = this.sp * dt; this.advance(this.dir * step, env);
        if (this.act === 'walk') { d.dist -= step; if (d.dist <= 0 && this.sp < 1.5) { this.sp = 0; this.start('idle', this.dur('short', rnd)); } }
        break;
      }
      case 'turn': {
        this.sp *= 0.9;
        const f = this.actT / this.actDur;
        this.curlT = f < 0.5 ? 0.8 : 0; this.headLiftT = 0.4;
        if (f >= 0.5 && !this.data.flipped) { this.data.flipped = true; if (!this.flip()) { this.dir = (-this.dir) as 1 | -1; } this.curl = Math.max(this.curl, 0.8); }
        if (f >= 1) { this.startWalk(env); const wd = this.data; wd.dist = rr(rnd, 80, 260); }
        break;
      }
      case 'air': this.stepAir(dt, env); break;
      case 'hide': { this.u = this.uT = clamp(this.actT / this.actDur, 0, 1); this.u = ease(this.u); this.sp *= 0.9; if (this.actT >= this.actDur) { this.u = 1; this.hidden = true; this.start('hidden', rr(rnd, 6, 18)); } break; }
      case 'hidden': { this.u = 1; if (this.actT >= this.actDur) { this.uMode = 'out'; this.start('peek', rr(rnd, 8, 16), { phase: 0 }); this.data.goal = 1; } break; }
      case 'peek': this.stepPeek(dt, env); break;
      case 'emerge': {
        const f = clamp(this.actT / this.actDur, 0, 1); this.u = U_PEEK * (1 - ease(f)); this.headLiftT = 0.15;
        if (f >= 1) { this.u = 0; this.hidden = false; this.startWalk(env); }
        break;
      }
      case 'startled': {
        this.sp = 0; this.squash = Math.max(0, 1 - this.actT / 0.7);
        if (this.actT > 0.9) {
          if (env.caps.extraAnims) this.start('retreat', 1.8); else this.start('curl', rr(rnd, 4, 9));
        }
        break;
      }
      case 'retreat': {
        const f = this.actT / this.actDur; this.off = f < 0.4 ? 24 * ease(f / 0.4) : f < 0.7 ? 24 : 24 * (1 - ease((f - 0.7) / 0.3));
        this.headLiftT = 0.5;
        if (f >= 1) { this.off = 0; if (env.caps.hide && this.surf?.p.solid && this.surf.p.w > 90) this.start('hide', 3); else this.start('curl', rr(rnd, 5, 10)); }
        break;
      }
      case 'look': case 'inspect': this.sp *= 0.9; if (this.actT >= this.actDur) this.choose(env); break;
      case 'stretch': {
        this.sp *= 0.9; const f = this.actT / this.actDur;
        this.stretchT = f < 0.55 ? 0.2 : -0.04; this.headLiftT = f < 0.55 ? 0.5 : 0;
        if (f >= 1) this.choose(env); break;
      }
      default: // idle / curl / sleep
        this.sp *= 0.9;
        if (this.actT >= this.actDur) this.choose(env);
    }
    if (this.act !== 'walk' && this.act !== 'air') this.walkAmt += (0 - this.walkAmt) * Math.min(1, dt * 3);
    else this.walkAmt += ((this.act === 'walk' ? Math.min(1, this.sp / 14) : 0) - this.walkAmt) * Math.min(1, dt * 4);

    if (this.act === 'peek' || this.act === 'emerge' || this.act === 'hide' || this.act === 'hidden') this.occluder = this.surf?.p ?? this.occluder;
    else if (this.act !== 'retreat') { if (this.u < 0.001) this.occluder = this.act === 'air' ? null : this.occluder; }
    if (this.act === 'walk' || this.act === 'idle' || this.act === 'look') this.u += (0 - this.u) * Math.min(1, dt * 4);

    this.updateParams(dt, env);
    if (this.act !== 'retreat') this.push();
    // off-screen for long → respawn into view
  }

  private stepPeek(dt: number, env: Env) {
    const d = this.data, rnd = env.rnd;
    d.phase += dt;
    // hesitant emergence: rise in bursts with pauses
    const goal = d.goal as number; // 1 = head out, 0 = withdraw
    const target = goal ? U_PEEK : 1;
    const rate = goal ? 0.16 : 0.5;
    const pause = goal && Math.sin(d.phase * 1.7) > 0.55;
    if (!pause) this.u += Math.sign(target - this.u) * Math.min(Math.abs(target - this.u), rate * dt);
    this.headLiftT = this.u < U_PEEK + 0.08 ? 0.35 : 0;
    if (this.u <= U_PEEK + 0.01 && goal) { this.lookIn -= dt; if (this.lookIn <= 0) { this.lookIn = rr(rnd, 0.9, 2.2); this.lookT = { x: rr(rnd, -1, 1), y: rr(rnd, -0.5, 0.5) }; } }
    if (this.actT > this.actDur) {
      if (goal) { if (rnd() < 0.55) { this.data.goal = 0; this.actDur = this.actT + 3; } else this.start('emerge', 4.5); }
      else if (this.u >= 0.99) { this.u = 1; this.hidden = true; this.start('hidden', rr(rnd, 5, 14)); }
    }
  }

  private stepAir(dt: number, env: Env) {
    const a = this.air!, h = this.head;
    const py = h.y; a.vy += G * dt; h.x += a.vx * dt; h.y += a.vy * dt;
    const sp = Math.hypot(a.vx, a.vy) || 1; const dirx = a.vx >= 0 ? 1 : -1;
    h.nx = dirx > 0 ? a.vy / sp : -a.vy / sp; h.ny = dirx > 0 ? -a.vx / sp : a.vx / sp;
    if (h.ny > 0) { h.nx = -h.nx; h.ny = -h.ny; }
    if (a.vy > 0) {
      for (const p of env.plats) {
        if (env.claimed.has(p.id) || py > p.y + 1 || h.y < p.y || h.x < p.x + 3 || h.x > p.x + p.w - 3) continue;
        if (env.avoid.some(ar => ov(p, ar)) ) continue;
        h.y = p.y; const vx = a.vx; this.surf = { p, edge: 0, s: h.x - p.x }; this.air = null;
        Object.assign(h, Creature.point(this.surf)); this.dir = vx < 0 ? -1 : 1; this.squash = 1.3; this.sp = 0;
        this.start('idle', rr(env.rnd, 1.6, 3.5)); this.push(); return;
      }
    }
    if (h.y > env.docH + 120) this.alpha = 0;
    this.push();
  }

  private reactToMouse(env: Env) {
    const m = env.mouse; if (!m || !env.caps.extraAnims) return;
    const h = this.head; const d = Math.hypot(m.x - h.x, m.y - h.y);
    if (this.act === 'air' || this.act === 'startled' || this.act === 'retreat' || this.act === 'hidden' || this.act === 'hide') {
      return;
    }
    if (d < 70 && m.speed > 700 && this.t - this.lastStartled > 12) { this.lastStartled = this.t; this.start('startled', 1); }
    else if (d < 220 && this.act === 'sleep' && m.speed > 300) this.start('look', 3);
    else if (d < 260 && (this.act === 'idle' || this.act === 'look')) { this.lookT = { x: clamp((m.x - h.x) / 200, -1, 1) , y: clamp((m.y - h.y) / 200, -1, 1) }; }
  }

  private updateParams(dt: number, env: Env) {
    const k = (v: number, t: number, r: number) => v + (t - v) * Math.min(1, dt * r);
    this.curl = k(this.curl, this.curlT, 2.4);
    this.stretch = k(this.stretch, this.stretchT, 2.2);
    this.headLift = k(this.headLift, this.headLiftT, 2.6);
    this.breath = Math.sin(this.t * (this.act === 'sleep' ? 1.1 : this.act === 'curl' ? 1.6 : 2.3));
    this.phase += (0.9 + this.sp * 0.02) * dt * (this.walkAmt > 0.05 ? 1 : 0);
    // blink
    this.blinkIn -= dt; if (this.blinkIn <= 0 && this.act !== 'sleep') { this.blinkT = 0.18; this.blinkIn = rr(env.rnd, 2, 7); }
    if (this.blinkT > 0) this.blinkT -= dt;
    const closing = this.blinkT > 0 ? Math.sin((1 - this.blinkT / 0.18) * Math.PI) : 0;
    this.eye = k(this.eye, this.eyeT, 3) ; this.eyeOpenFinal = Math.max(0, this.eye * (1 - closing));
    // look
    if (this.act === 'look' || this.act === 'inspect') { this.lookIn -= dt; if (this.lookIn <= 0) { this.lookIn = rr(env.rnd, 1.1, 2.6); this.lookT = { x: rr(env.rnd, -1, 1), y: rr(env.rnd, -0.6, 0.6) }; } }
    else if (this.act === 'idle' && env.rnd() < dt * 0.4) this.lookT = { x: rr(env.rnd, -0.5, 0.5), y: rr(env.rnd, -0.3, 0.3) };
    else if (this.act === 'walk') this.lookT = { x: 0.5, y: 0 };
    this.look.x = k(this.look.x, this.lookT.x, 3); this.look.y = k(this.look.y, this.lookT.y, 3);
    this.squash = Math.max(0, this.squash - dt * 1.6);
    // independent antenna springs
    for (let i = 0; i < 2; i++) {
      const a = this.ant[i]; const nz = Math.sin(this.t * (1.7 + i * 0.9) + i * 2) * 0.25 + Math.sin(this.t * (4.3 + i) + i) * 0.1;
      const excite = (this.act === 'inspect' ? 0.9 : this.act === 'startled' ? -0.9 : 0.15) * Math.sin(this.t * (6 + i * 1.7));
      const target = (this.act === 'sleep' || this.act === 'curl' ? -0.5 : 0.1) + this.look.x * 0.5 + nz + excite;
      a.v += ((target - a.a) * 60 - a.v * 7) * dt; a.a += a.v * dt;
    }
  }
  eyeOpenFinal = 1;

  respawn(env: Env, view: Rect) {
    const cands = env.plats.filter(p => p.w >= this.bodyLen + 60 && !env.claimed.has(p.id) && p.y > view.y + 60 && p.y < view.y + view.h - 40 && !env.avoid.some(a => ov(p, a)));
    if (!cands.length) return false;
    const p = cands[Math.floor(env.rnd() * cands.length)];
    const dir: 1 | -1 = env.rnd() < 0.5 ? 1 : -1;
    const s = dir === 1 ? rr(env.rnd, this.bodyLen + 10, p.w - 10) : rr(env.rnd, 10, p.w - this.bodyLen - 10);
    this.placeOn(p, Math.max(this.bodyLen + 4, s), 0, 1); if (dir === -1) { this.placeOn(p, Math.min(p.w - this.bodyLen - 4, s), 0, -1); }
    this.alpha = 0; this.u = 0; this.hidden = false; this.curl = 0;
    if (env.caps.hide && p.solid && env.rnd() < 0.6) { this.u = 1; this.hidden = true; this.start('hidden', 2); }
    else this.start('idle', rr(env.rnd, 2, 5));
    return true;
  }
}

function ov(p: Rect, a: Rect) { return !(p.x + p.w < a.x || a.x + a.w < p.x || p.y + 2 < a.y || a.y + a.h < p.y - 2) && p.y > a.y - 1 && p.y < a.y + a.h; }
