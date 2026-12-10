(() => {
  // src/creature/creature.ts
  var N = 10;
  var GAP = 0.33;
  var K = 1 + (N - 1) * GAP;
  var U_PEEK = ((N - 1) * GAP + 0.03) / K;
  var SCALE = 0.8;
  var RAD = [11.5, 10.2, 9.8, 10.4, 10.9, 11.1, 10.7, 9.9, 8.7, 7.2];
  var G = 1e3;
  var rr = (rnd2, a, b) => a + (b - a) * rnd2();
  var clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  var ease = (t) => t * t * (3 - 2 * t);
  var Creature = class _Creature {
    id;
    seed;
    hue;
    surf = null;
    air = null;
    head = { x: 0, y: 0, nx: 0, ny: -1 };
    dir = 1;
    sp = 0;
    path = [];
    total = 0;
    act = "idle";
    actT = 0;
    actDur = 3;
    prev = "idle";
    data = {};
    t = 0;
    alpha = 0;
    lastStartled = -99;
    // animation params (smoothed)
    curl = 0;
    curlT = 0;
    stretch = 0;
    stretchT = 0;
    headLift = 0;
    headLiftT = 0;
    eye = 1;
    eyeT = 1;
    blinkIn = 3;
    blinkT = 0;
    breath = 0;
    phase = 0;
    walkAmt = 0;
    u = 1;
    uMode = "out";
    uT = 1;
    off = 0;
    // hide/peek penetration; retreat offset
    look = { x: 0, y: 0 };
    lookT = { x: 0, y: 0 };
    lookIn = 0;
    squash = 0;
    ant = [{ a: 0, v: 0 }, { a: 0, v: 0 }];
    bodyLen = 0;
    hidden = false;
    occluder = null;
    constructor(id, rnd2) {
      this.id = id;
      this.seed = Math.floor(rnd2() * 1e9);
      this.hue = rr(rnd2, -6, 8);
      this.bodyLen = (N - 1) * 13.2 * SCALE;
    }
    get spacing() {
      return 13.2 * SCALE;
    }
    // ---------- geometry helpers ----------
    static point(sf) {
      const { p, edge, s } = sf;
      if (edge === 0) return { x: p.x + s, y: p.y, nx: 0, ny: -1 };
      if (edge === 1) return { x: p.x + p.w, y: p.y + s, nx: 1, ny: 0 };
      return { x: p.x, y: p.y + s, nx: -1, ny: 0 };
    }
    maxS(sf) {
      return sf.edge === 0 ? sf.p.w : Math.min(sf.p.h, 420);
    }
    sample(d) {
      const P = this.path;
      if (!P.length) return { x: this.head.x, y: this.head.y, nx: 0, ny: -1, l: 0, sf: null };
      let i = 0;
      while (i < P.length - 1 && d > P[i].l) {
        d -= P[i].l;
        i++;
      }
      const a = P[i], b = P[Math.min(i + 1, P.length - 1)];
      const f = a.l > 0 ? clamp(d / a.l, 0, 1) : 0;
      const nx = a.nx + (b.nx - a.nx) * f, ny = a.ny + (b.ny - a.ny) * f, nl = Math.hypot(nx, ny) || 1;
      const sf = a.sf && b.sf && a.sf.p === b.sf.p && a.sf.edge === b.sf.edge ? { p: a.sf.p, edge: a.sf.edge, s: a.sf.s + (b.sf.s - a.sf.s) * f } : f < 0.5 ? a.sf : b.sf;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, nx: nx / nl, ny: ny / nl, l: 0, sf };
    }
    push() {
      const h = this.head, P = this.path;
      const sf = this.surf ? { p: this.surf.p, edge: this.surf.edge, s: this.surf.s } : null;
      const pt = { x: h.x, y: h.y, nx: h.nx, ny: h.ny, l: 0, sf };
      if (!P.length) {
        P.unshift(pt);
        return;
      }
      const d = Math.hypot(h.x - P[0].x, h.y - P[0].y);
      if (d >= 1.5 || !P[0].sf !== !sf) {
        pt.l = d;
        this.total += d;
        P.unshift(pt);
      } else {
        const old = P[0];
        const nd = P[1] ? Math.hypot(h.x - P[1].x, h.y - P[1].y) : 0;
        this.total += nd - old.l;
        Object.assign(old, pt, { l: nd });
      }
      const max = this.bodyLen + 90;
      while (this.total > max && P.length > 3) {
        const last = P.pop();
        this.total -= P[P.length - 1].l;
      }
    }
    // ---------- placement ----------
    placeOn(p, s, edge = 0, dir = 1) {
      this.surf = { p, edge, s };
      this.air = null;
      this.dir = dir;
      this.sp = 0;
      const pt = _Creature.point(this.surf);
      Object.assign(this.head, pt);
      this.path = [];
      this.total = 0;
      const steps = Math.ceil((this.bodyLen + 60) / 2);
      for (let i = steps; i >= 0; i--) {
        const ss = clamp(s - dir * i * 2, 0, this.maxS(this.surf));
        const q = _Creature.point({ p, edge, s: ss });
        this.head.x = q.x;
        this.head.y = q.y;
        this.head.nx = q.nx;
        this.head.ny = q.ny;
        this.push();
      }
      Object.assign(this.head, pt);
      this.push();
    }
    rebind(plats) {
      const byId = new Map(plats.map((p) => [p.id, p]));
      for (const pt of this.path) if (pt.sf) {
        const np = byId.get(pt.sf.p.id);
        if (np) pt.sf.p = np;
      }
      if (this.surf) {
        const np = byId.get(this.surf.p.id);
        if (np) {
          this.surf.p = np;
          Object.assign(this.head, _Creature.point(this.surf));
        } else if (this.act !== "hidden") this.fall(0);
      }
      if (this.occluder) this.occluder = byId.get(this.occluder.id) || null;
    }
    // ---------- action machine ----------
    start(a, dur, data = {}) {
      this.prev = this.act;
      this.act = a;
      this.actT = 0;
      this.actDur = dur;
      this.data = data;
      this.curlT = 0;
      this.stretchT = 0;
      this.headLiftT = 0;
      this.eyeT = 1;
      switch (a) {
        case "curl":
          this.curlT = 0.78;
          this.eyeT = 0.35;
          break;
        case "sleep":
          this.curlT = 0.9;
          this.eyeT = 0;
          break;
        case "inspect":
          this.headLiftT = 0.95;
          break;
        case "look":
          this.headLiftT = 0.2;
          break;
        case "stretch":
          this.stretchT = 0.2;
          this.headLiftT = 0.35;
          break;
        case "startled":
          this.squash = 1;
          this.headLiftT = 0.7;
          break;
        case "peek":
          this.uMode = "out";
          break;
        case "emerge":
          this.uMode = "out";
          break;
        case "hide":
          this.uMode = "in";
          break;
      }
    }
    dur(kind, rnd2) {
      return kind === "short" ? rr(rnd2, 2, 5) : kind === "normal" ? rr(rnd2, 5, 15) : kind === "long" ? rr(rnd2, 15, 40) : rr(rnd2, 30, 140);
    }
    choose(env) {
      const c = env.caps, w = env.weights, rnd2 = env.rnd;
      const s = this.surf;
      const cand = [
        ["idle", 3],
        ["look", 2.2],
        ["walk", 5 * (w.walk || 1)],
        ["curl", 0.9],
        ["sleep", 0.55 * (w.sleep || 1)]
      ];
      if (c.extraAnims) cand.push(["inspect", 2.2 * (w.inspect || 1)], ["stretch", 1.1]);
      if (c.hide && s && s.p.solid && s.p.w > 90) cand.push(["hide", 1.3 * (w.hide || 1)]);
      let tot = 0;
      const ws = cand.map(([a, wt]) => {
        const x = a === this.act ? wt * 0.15 : a === this.prev ? wt * 0.5 : wt;
        tot += x;
        return x;
      });
      let r = rnd2() * tot, pick = "idle";
      for (let i = 0; i < cand.length; i++) {
        r -= ws[i];
        if (r <= 0) {
          pick = cand[i][0];
          break;
        }
      }
      switch (pick) {
        case "idle":
          this.start("idle", this.dur(rnd2() < 0.7 ? "short" : "normal", rnd2));
          break;
        case "look":
          this.start("look", this.dur("short", rnd2));
          break;
        case "inspect":
          this.start("inspect", rr(rnd2, 4, 9));
          break;
        case "stretch":
          this.start("stretch", rr(rnd2, 3.5, 5));
          break;
        case "curl":
          this.start("curl", this.dur("normal", rnd2));
          break;
        case "sleep":
          this.start("sleep", this.dur("sleep", rnd2));
          break;
        case "hide":
          this.start("hide", 3.8);
          break;
        case "walk":
          this.startWalk(env);
          break;
      }
    }
    startWalk(env) {
      if (this.surf && this.surf.edge === 0 && this.surf.p.w < 40) {
        this.start("idle", 3);
        return;
      }
      this.start("walk", 40, { dist: rr(env.rnd, 50, 320), top: rr(env.rnd, 24, 38) });
    }
    flip() {
      const pts = [];
      for (let d = this.bodyLen + 4; d >= 0; d -= 2) pts.push(this.sample(d));
      const nh = pts[0];
      if (!nh.sf) return false;
      const nb = pts[Math.min(14, pts.length - 1)];
      this.path = pts.map((p) => ({ ...p, l: 2 }));
      this.total = (pts.length - 1) * 2;
      this.path[this.path.length - 1].l = 0;
      this.surf = { p: nh.sf.p, edge: nh.sf.edge, s: nh.sf.s };
      let dir = 1;
      if (nb.sf && nb.sf.p.id === nh.sf.p.id && nb.sf.edge === nh.sf.edge && Math.abs(nh.sf.s - nb.sf.s) > 0.5) dir = nh.sf.s > nb.sf.s ? 1 : -1;
      else if (nh.sf.edge === 0) dir = nb.sf?.edge === 1 ? -1 : 1;
      else dir = 1;
      this.dir = dir;
      Object.assign(this.head, _Creature.point(this.surf));
      return true;
    }
    fall(vx) {
      this.surf = null;
      this.air = { vx, vy: 20 };
      this.start("air", 99);
    }
    lunge(env) {
      const h = this.head;
      let best = null;
      for (const p of env.plats) {
        if (this.surf && p.id === this.surf.p.id) continue;
        if (env.claimed.has(p.id) || p.w < 60 || env.avoid.some((a) => ov(p, a))) continue;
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
      this.start("air", 99, { lunge: true });
      return true;
    }
    endOfEdge(side, env) {
      const sf = this.surf;
      const c = env.caps;
      const roll = env.rnd();
      if (sf.edge === 0) {
        const canClimb = c.extraAnims && sf.p.h > 36 && sf.p.h < 2e3;
        if (canClimb && roll < 0.45) {
          sf.edge = side === 1 ? 1 : 2;
          sf.s = 0;
          this.dir = 1;
          Object.assign(this.head, _Creature.point(sf));
          return;
        }
        if (roll < 0.8 && this.lunge(env)) return;
        sf.s = clamp(sf.s, 0, sf.p.w);
        this.beginTurn();
      } else {
        if (roll < 0.55 && this.lunge(env)) return;
        if (roll < 0.8) {
          this.fall(this.head.nx * 30);
          return;
        }
        sf.s = this.maxS(sf);
        this.beginTurn();
      }
    }
    beginTurn() {
      this.start("turn", 1.5, { flipped: false });
    }
    advance(ds, env) {
      const sf = this.surf;
      if (!sf) return;
      sf.s += ds;
      const max = this.maxS(sf);
      if (sf.edge === 0) {
        if (sf.s > max) this.endOfEdge(1, env);
        else if (sf.s < 0) this.endOfEdge(-1, env);
      } else {
        if (sf.s > max) this.endOfEdge(1, env);
        else if (sf.s < 0) {
          const e = sf.edge;
          sf.edge = 0;
          sf.s = e === 1 ? sf.p.w : 0;
          this.dir = e === 1 ? -1 : 1;
        }
      }
      if (this.surf) Object.assign(this.head, _Creature.point(this.surf));
    }
    land(p, x) {
      this.surf = { p, edge: 0, s: clamp(x - p.x, 0, p.w) };
      this.air = null;
      Object.assign(this.head, _Creature.point(this.surf));
      this.dir = this.air?.vx < 0 ? -1 : this.dir;
      this.squash = 1.2;
      this.sp = 0;
      this.start("idle", rr(Math.random, 1.5, 3.5));
    }
    // ---------- main update ----------
    update(dt, env) {
      dt = Math.min(dt, 0.08);
      this.t += dt;
      this.actT += dt;
      this.alpha = Math.min(1, this.alpha + dt * 0.9);
      const rnd2 = env.rnd;
      this.reactToMouse(env);
      switch (this.act) {
        case "walk": {
          const d = this.data;
          const target = d.dist > 0 ? d.top : 0;
          this.sp += (target - this.sp) * Math.min(1, dt * (target ? 1.6 : 3));
          const step = this.sp * dt;
          this.advance(this.dir * step, env);
          if (this.act === "walk") {
            d.dist -= step;
            if (d.dist <= 0 && this.sp < 1.5) {
              this.sp = 0;
              this.start("idle", this.dur("short", rnd2));
            }
          }
          break;
        }
        case "turn": {
          this.sp *= 0.9;
          const f = this.actT / this.actDur;
          this.curlT = f < 0.5 ? 0.8 : 0;
          this.headLiftT = 0.4;
          if (f >= 0.5 && !this.data.flipped) {
            this.data.flipped = true;
            if (!this.flip()) {
              this.dir = -this.dir;
            }
            this.curl = Math.max(this.curl, 0.8);
          }
          if (f >= 1) {
            this.startWalk(env);
            const wd = this.data;
            wd.dist = rr(rnd2, 80, 260);
          }
          break;
        }
        case "air":
          this.stepAir(dt, env);
          break;
        case "hide": {
          this.u = this.uT = clamp(this.actT / this.actDur, 0, 1);
          this.u = ease(this.u);
          this.sp *= 0.9;
          if (this.actT >= this.actDur) {
            this.u = 1;
            this.hidden = true;
            this.start("hidden", rr(rnd2, 6, 18));
          }
          break;
        }
        case "hidden": {
          this.u = 1;
          if (this.actT >= this.actDur) {
            this.uMode = "out";
            this.start("peek", rr(rnd2, 8, 16), { phase: 0 });
            this.data.goal = 1;
          }
          break;
        }
        case "peek":
          this.stepPeek(dt, env);
          break;
        case "emerge": {
          const f = clamp(this.actT / this.actDur, 0, 1);
          this.u = U_PEEK * (1 - ease(f));
          this.headLiftT = 0.15;
          if (f >= 1) {
            this.u = 0;
            this.hidden = false;
            this.startWalk(env);
          }
          break;
        }
        case "startled": {
          this.sp = 0;
          this.squash = Math.max(0, 1 - this.actT / 0.7);
          if (this.actT > 0.9) {
            if (env.caps.extraAnims) this.start("retreat", 1.8);
            else this.start("curl", rr(rnd2, 4, 9));
          }
          break;
        }
        case "retreat": {
          const f = this.actT / this.actDur;
          this.off = f < 0.4 ? 24 * ease(f / 0.4) : f < 0.7 ? 24 : 24 * (1 - ease((f - 0.7) / 0.3));
          this.headLiftT = 0.5;
          if (f >= 1) {
            this.off = 0;
            if (env.caps.hide && this.surf?.p.solid && this.surf.p.w > 90) this.start("hide", 3);
            else this.start("curl", rr(rnd2, 5, 10));
          }
          break;
        }
        case "look":
        case "inspect":
          this.sp *= 0.9;
          if (this.actT >= this.actDur) this.choose(env);
          break;
        case "stretch": {
          this.sp *= 0.9;
          const f = this.actT / this.actDur;
          this.stretchT = f < 0.55 ? 0.2 : -0.04;
          this.headLiftT = f < 0.55 ? 0.5 : 0;
          if (f >= 1) this.choose(env);
          break;
        }
        default:
          this.sp *= 0.9;
          if (this.actT >= this.actDur) this.choose(env);
      }
      if (this.act !== "walk" && this.act !== "air") this.walkAmt += (0 - this.walkAmt) * Math.min(1, dt * 3);
      else this.walkAmt += ((this.act === "walk" ? Math.min(1, this.sp / 18) : 0) - this.walkAmt) * Math.min(1, dt * 4);
      if (this.act === "peek" || this.act === "emerge" || this.act === "hide" || this.act === "hidden") this.occluder = this.surf?.p ?? this.occluder;
      else if (this.act !== "retreat") {
        if (this.u < 1e-3) this.occluder = this.act === "air" ? null : this.occluder;
      }
      if (this.act === "walk" || this.act === "idle" || this.act === "look") this.u += (0 - this.u) * Math.min(1, dt * 4);
      this.updateParams(dt, env);
      if (this.act !== "retreat") this.push();
    }
    stepPeek(dt, env) {
      const d = this.data, rnd2 = env.rnd;
      d.phase += dt;
      const goal = d.goal;
      const target = goal ? U_PEEK : 1;
      const rate = goal ? 0.16 : 0.5;
      const pause = goal && Math.sin(d.phase * 1.7) > 0.55;
      if (!pause) this.u += Math.sign(target - this.u) * Math.min(Math.abs(target - this.u), rate * dt);
      this.headLiftT = this.u < U_PEEK + 0.08 ? 0.35 : 0;
      if (this.u <= U_PEEK + 0.01 && goal) {
        this.lookIn -= dt;
        if (this.lookIn <= 0) {
          this.lookIn = rr(rnd2, 0.9, 2.2);
          this.lookT = { x: rr(rnd2, -1, 1), y: rr(rnd2, -0.5, 0.5) };
        }
      }
      if (this.actT > this.actDur) {
        if (goal) {
          if (rnd2() < 0.55) {
            this.data.goal = 0;
            this.actDur = this.actT + 3;
          } else this.start("emerge", 4.5);
        } else if (this.u >= 0.99) {
          this.u = 1;
          this.hidden = true;
          this.start("hidden", rr(rnd2, 5, 14));
        }
      }
    }
    stepAir(dt, env) {
      const a = this.air, h = this.head;
      const py = h.y;
      a.vy += G * dt;
      h.x += a.vx * dt;
      h.y += a.vy * dt;
      const sp = Math.hypot(a.vx, a.vy) || 1;
      const dirx = a.vx >= 0 ? 1 : -1;
      h.nx = dirx > 0 ? a.vy / sp : -a.vy / sp;
      h.ny = dirx > 0 ? -a.vx / sp : a.vx / sp;
      if (h.ny > 0) {
        h.nx = -h.nx;
        h.ny = -h.ny;
      }
      if (a.vy > 0) {
        for (const p of env.plats) {
          if (env.claimed.has(p.id) || py > p.y + 1 || h.y < p.y || h.x < p.x + 3 || h.x > p.x + p.w - 3) continue;
          if (env.avoid.some((ar) => ov(p, ar))) continue;
          h.y = p.y;
          const vx = a.vx;
          this.surf = { p, edge: 0, s: h.x - p.x };
          this.air = null;
          Object.assign(h, _Creature.point(this.surf));
          this.dir = vx < 0 ? -1 : 1;
          this.squash = 1.3;
          this.sp = 0;
          this.start("idle", rr(env.rnd, 1.6, 3.5));
          this.push();
          return;
        }
      }
      if (h.y > env.docH + 120) this.alpha = 0;
      this.push();
    }
    reactToMouse(env) {
      const m = env.mouse;
      if (!m || !env.caps.extraAnims) return;
      const h = this.head;
      const d = Math.hypot(m.x - h.x, m.y - h.y);
      if (this.act === "air" || this.act === "startled" || this.act === "retreat" || this.act === "hidden" || this.act === "hide") {
        return;
      }
      if (d < 70 && m.speed > 700 && this.t - this.lastStartled > 12) {
        this.lastStartled = this.t;
        this.start("startled", 1);
      } else if (d < 220 && this.act === "sleep" && m.speed > 300) this.start("look", 3);
      else if (d < 260 && (this.act === "idle" || this.act === "look")) {
        this.lookT = { x: clamp((m.x - h.x) / 200, -1, 1), y: clamp((m.y - h.y) / 200, -1, 1) };
      }
    }
    updateParams(dt, env) {
      const k = (v, t, r) => v + (t - v) * Math.min(1, dt * r);
      this.curl = k(this.curl, this.curlT, 2.4);
      this.stretch = k(this.stretch, this.stretchT, 2.2);
      this.headLift = k(this.headLift, this.headLiftT, 2.6);
      this.breath = Math.sin(this.t * (this.act === "sleep" ? 1.1 : this.act === "curl" ? 1.6 : 2.3));
      this.phase += this.sp * dt * 0.16;
      this.blinkIn -= dt;
      if (this.blinkIn <= 0 && this.act !== "sleep") {
        this.blinkT = 0.18;
        this.blinkIn = rr(env.rnd, 2, 7);
      }
      if (this.blinkT > 0) this.blinkT -= dt;
      const closing = this.blinkT > 0 ? Math.sin((1 - this.blinkT / 0.18) * Math.PI) : 0;
      this.eye = k(this.eye, this.eyeT, 3);
      this.eyeOpenFinal = Math.max(0, this.eye * (1 - closing));
      if (this.act === "look" || this.act === "inspect") {
        this.lookIn -= dt;
        if (this.lookIn <= 0) {
          this.lookIn = rr(env.rnd, 1.1, 2.6);
          this.lookT = { x: rr(env.rnd, -1, 1), y: rr(env.rnd, -0.6, 0.6) };
        }
      } else if (this.act === "idle" && env.rnd() < dt * 0.4) this.lookT = { x: rr(env.rnd, -0.5, 0.5), y: rr(env.rnd, -0.3, 0.3) };
      else if (this.act === "walk") this.lookT = { x: 0.5, y: 0 };
      this.look.x = k(this.look.x, this.lookT.x, 3);
      this.look.y = k(this.look.y, this.lookT.y, 3);
      this.squash = Math.max(0, this.squash - dt * 1.6);
      for (let i = 0; i < 2; i++) {
        const a = this.ant[i];
        const nz = Math.sin(this.t * (1.7 + i * 0.9) + i * 2) * 0.25 + Math.sin(this.t * (4.3 + i) + i) * 0.1;
        const excite = (this.act === "inspect" ? 0.9 : this.act === "startled" ? -0.9 : 0.15) * Math.sin(this.t * (6 + i * 1.7));
        const target = (this.act === "sleep" || this.act === "curl" ? -0.5 : 0.1) + this.look.x * 0.5 + nz + excite;
        a.v += ((target - a.a) * 60 - a.v * 7) * dt;
        a.a += a.v * dt;
      }
    }
    eyeOpenFinal = 1;
    respawn(env, view) {
      const cands = env.plats.filter((p2) => p2.w >= this.bodyLen + 60 && !env.claimed.has(p2.id) && p2.y > view.y + 60 && p2.y < view.y + view.h - 40 && !env.avoid.some((a) => ov(p2, a)));
      if (!cands.length) return false;
      const p = cands[Math.floor(env.rnd() * cands.length)];
      const dir = env.rnd() < 0.5 ? 1 : -1;
      const s = dir === 1 ? rr(env.rnd, this.bodyLen + 10, p.w - 10) : rr(env.rnd, 10, p.w - this.bodyLen - 10);
      this.placeOn(p, Math.max(this.bodyLen + 4, s), 0, 1);
      if (dir === -1) {
        this.placeOn(p, Math.min(p.w - this.bodyLen - 4, s), 0, -1);
      }
      this.alpha = 0;
      this.u = 0;
      this.hidden = false;
      this.curl = 0;
      if (env.caps.hide && p.solid && env.rnd() < 0.6) {
        this.u = 1;
        this.hidden = true;
        this.start("hidden", 2);
      } else this.start("idle", rr(env.rnd, 2, 5));
      return true;
    }
  };
  function ov(p, a) {
    return !(p.x + p.w < a.x || a.x + a.w < p.x || p.y + 2 < a.y || a.y + a.h < p.y - 2) && p.y > a.y - 1 && p.y < a.y + a.h;
  }

  // src/renderer/render.ts
  var L = { x: -0.55, y: -0.83 };
  function hsl(h, s, l, a = 1) {
    return `hsla(${h},${s}%,${l}%,${a})`;
  }
  function rnd(seed) {
    let s = seed >>> 0;
    return () => {
      s = s * 1664525 + 1013904223 >>> 0;
      return s / 4294967296;
    };
  }
  var speckle = null;
  function getSpeckle(ctx) {
    if (speckle) return speckle;
    const c = document.createElement("canvas");
    c.width = c.height = 96;
    const g = c.getContext("2d");
    const r = rnd(7);
    for (let i = 0; i < 520; i++) {
      const light = r() > 0.5;
      g.fillStyle = light ? `rgba(255,255,220,${0.05 + r() * 0.1})` : `rgba(10,30,0,${0.06 + r() * 0.12})`;
      g.beginPath();
      g.arc(r() * 96, r() * 96, 0.5 + r() * 1.3, 0, 7);
      g.fill();
    }
    speckle = ctx.createPattern(c, "repeat");
    return speckle;
  }
  function layout(c) {
    const segs = [];
    const sp = c.spacing * (1 - 0.55 * c.curl) * (1 + c.stretch);
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const p = c.sample(c.off + i * sp);
      const breath = 1 + c.breath * 0.022 * (1 - t * 0.4);
      const sq = 1 + c.squash * 0.12 * Math.sin(Math.PI * t) - c.squash * 0;
      const r = RAD[i] * SCALE * breath * (1 + c.curl * 0.08) * sq;
      const wave = c.walkAmt * Math.max(0, Math.sin(c.phase * 6.28 - i * 0.75)) ** 1.4 * r * 0.5;
      const arch = Math.sin(Math.PI * t) * c.curl * r * 1.7;
      const head = c.headLift * r * 1.7 * Math.max(0, 1 - i / 3.2) ** 1.5;
      const lift = wave + arch + head;
      const pen = c.u >= 0.999 && false ? 1 : Math.max(0, Math.min(1, c.uMode === "in" ? c.u * K - i * GAP : c.u * K - (N - 1 - i) * GAP));
      const sink = pen * (r * 2.9);
      segs.push({
        x: p.x + p.nx * (r + lift - sink),
        y: p.y + p.ny * (r + lift - sink),
        nx: p.nx,
        ny: p.ny,
        tx: 0,
        ty: 0,
        r,
        lift,
        pen,
        gx: p.x,
        gy: p.y
      });
    }
    for (let i = 0; i < N; i++) {
      const a = segs[Math.max(0, i - 1)], b = segs[Math.min(N - 1, i + 1)];
      let tx = a.x - b.x, ty = a.y - b.y;
      const l = Math.hypot(tx, ty) || 1;
      segs[i].tx = tx / l;
      segs[i].ty = ty / l;
    }
    return segs;
  }
  function seg(ctx, s, hue, head) {
    const rx = s.r * 1.13, ry = s.r;
    const ang = Math.atan2(s.ty, s.tx);
    const g = ctx.createRadialGradient(s.x + L.x * s.r * 0.45, s.y + L.y * s.r * 0.5, s.r * 0.08, s.x, s.y, s.r * 1.15);
    if (head) {
      g.addColorStop(0, hsl(32 + hue, 62, 62));
      g.addColorStop(0.45, hsl(26 + hue, 55, 38));
      g.addColorStop(1, hsl(20 + hue, 55, 16));
    } else {
      g.addColorStop(0, hsl(84 + hue, 62, 68));
      g.addColorStop(0.4, hsl(92 + hue, 54, 47));
      g.addColorStop(0.8, hsl(104 + hue, 50, 27));
      g.addColorStop(1, hsl(112 + hue, 48, 15));
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, rx, ry, ang, 0, 6.2832);
    ctx.fill();
    ctx.strokeStyle = head ? "rgba(255,190,110,0.22)" : "rgba(190,255,120,0.16)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(s.x - L.x * 0.5, s.y - L.y * 0.5, rx * 0.93, ry * 0.93, ang, 0.4, 2.2);
    ctx.stroke();
    if (!head) {
      ctx.strokeStyle = "rgba(15,35,5,0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, rx, ry, ang, 0, 6.2832);
      ctx.stroke();
    }
  }
  function leg(ctx, s, c, i, claw) {
    const bx = s.x - s.nx * s.r * 0.72, by = s.y - s.ny * s.r * 0.72;
    const lifted = Math.min(1, s.lift / (s.r * 0.6));
    const stepPh = Math.sin(c.phase * 6.28 * 1 - i * 0.75) * c.walkAmt;
    const ex = s.gx + s.tx * stepPh * 3.2 - s.nx * 0.5 + s.nx * lifted * s.r * 0.3, ey = s.gy + s.ty * stepPh * 3.2 - s.ny * 0.5 + s.ny * lifted * s.r * 0.3;
    const w0 = (claw ? 2.3 : 3.6) * SCALE * 1.25, w1 = (claw ? 0.7 : 2.7) * SCALE * 1.25;
    const px = -s.ny, py = s.nx;
    const g = ctx.createLinearGradient(bx, by, ex, ey);
    g.addColorStop(0, claw ? "#3a2a1a" : "#5c7a2e");
    g.addColorStop(1, claw ? "#150d06" : "#2c3d14");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(bx + px * w0, by + py * w0);
    ctx.lineTo(ex + px * w1, ey + py * w1);
    ctx.quadraticCurveTo(ex + s.nx * -1.1, ey + s.ny * -1.1, ex - px * w1, ey - py * w1);
    ctx.lineTo(bx - px * w0, by - py * w0);
    ctx.closePath();
    ctx.fill();
    if (!claw) {
      ctx.strokeStyle = "rgba(210,190,130,0.55)";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(ex + px * w1, ey + py * w1);
      ctx.lineTo(ex - px * w1, ey - py * w1);
      ctx.stroke();
    }
  }
  function hairs(ctx, s, i, c) {
    const r = rnd(c.seed + i * 977);
    ctx.strokeStyle = "rgba(240,248,200,0.62)";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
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
  function markings(ctx, s, i) {
    const bx = s.x + s.nx * s.r * 0.6, by = s.y + s.ny * s.r * 0.6;
    const g = ctx.createRadialGradient(bx, by, 0, bx, by, s.r * 0.6);
    g.addColorStop(0, "rgba(238,232,130,0.55)");
    g.addColorStop(1, "rgba(238,232,130,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(bx, by, s.r * 0.75, s.r * 0.38, Math.atan2(s.ty, s.tx), 0, 6.3);
    ctx.fill();
    if (i >= 1) {
      const sx = s.x - s.nx * s.r * 0.05 + s.tx * s.r * 0.1, sy = s.y - s.ny * s.r * 0.05 + s.ty * s.r * 0.1;
      ctx.fillStyle = "rgba(255,214,120,0.5)";
      ctx.beginPath();
      ctx.ellipse(sx, sy, s.r * 0.2, s.r * 0.14, Math.atan2(s.ty, s.tx), 0, 6.3);
      ctx.fill();
      ctx.fillStyle = "rgba(30,22,10,0.9)";
      ctx.beginPath();
      ctx.ellipse(sx, sy, s.r * 0.13, s.r * 0.085, Math.atan2(s.ty, s.tx), 0, 6.3);
      ctx.fill();
    }
  }
  function headDetails(ctx, s, c) {
    const t = { x: s.tx, y: s.ty }, n = { x: s.nx, y: s.ny };
    const lk = c.look;
    ctx.strokeStyle = "rgba(20,10,5,0.85)";
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(s.x + t.x * s.r * 0.95 - n.x * s.r * 0.15, s.y + t.y * s.r * 0.95 - n.y * s.r * 0.15);
    ctx.lineTo(s.x + t.x * s.r * 0.9 - n.x * s.r * 0.5, s.y + t.y * s.r * 0.9 - n.y * s.r * 0.5);
    ctx.stroke();
    const ex = s.x + t.x * s.r * (0.38 + lk.x * 0.12) + n.x * s.r * (0.22 - lk.y * 0.12);
    const ey = s.y + t.y * s.r * (0.38 + lk.x * 0.12) + n.y * s.r * (0.22 - lk.y * 0.12);
    const er = s.r * 0.36;
    ctx.save();
    ctx.beginPath();
    ctx.arc(ex, ey, er, 0, 6.3);
    ctx.clip();
    const g = ctx.createRadialGradient(ex, ey, er * 0.1, ex, ey, er);
    g.addColorStop(0, "#050403");
    g.addColorStop(0.55, "#150c05");
    g.addColorStop(0.82, "rgba(176,112,28,0.95)");
    g.addColorStop(1, "rgba(70,40,10,1)");
    ctx.fillStyle = g;
    ctx.fillRect(ex - er, ey - er, er * 2, er * 2);
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.arc(ex + (t.x * lk.x + n.x * lk.y) * er * 0.18, ey + (t.y * lk.x + n.y * lk.y) * er * 0.18, er * 0.5, 0, 6.3);
    ctx.fill();
    const closed = 1 - c.eyeOpenFinal;
    if (closed > 0.01) {
      const lid = ctx.createLinearGradient(ex + n.x * er, ey + n.y * er, ex - n.x * er, ey - n.y * er);
      lid.addColorStop(0, hsl(28, 50, 38));
      lid.addColorStop(1, hsl(24, 52, 28));
      ctx.fillStyle = lid;
      ctx.beginPath();
      const cut = -er + closed * 2 * er;
      const ang = Math.atan2(s.ty, s.tx);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(Math.atan2(n.y, n.x) + Math.PI / 2 - 0);
      ctx.fillStyle = lid;
      ctx.fillRect(-er * 1.2, -er * 1.2, er * 2.4, er * 1.2 + cut + er * 0 + er * 0);
      ctx.restore();
    }
    ctx.restore();
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.beginPath();
    ctx.arc(ex + L.x * er * 0.45, ey + L.y * er * 0.45, er * 0.2 * (c.eyeOpenFinal * 0.8 + 0.2), 0, 6.3);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.beginPath();
    ctx.arc(ex - L.x * er * 0.35, ey - L.y * er * 0.35, er * 0.1, 0, 6.3);
    ctx.fill();
    for (let k = 0; k < 2; k++) {
      const a = c.ant[k];
      const base = { x: s.x + t.x * s.r * (0.55 - k * 0.28) + n.x * s.r * (0.78 - k * 0.04), y: s.y + t.y * s.r * (0.55 - k * 0.28) + n.y * s.r * (0.78 - k * 0.04) };
      const A = 0.55 + a.a + k * 0.25, len = s.r * (1.05 - k * 0.12);
      const d1 = { x: n.x * Math.cos(A) + t.x * Math.sin(A), y: n.y * Math.cos(A) + t.y * Math.sin(A) };
      const A2 = A + a.a * 0.7 + 0.35;
      const d2 = { x: n.x * Math.cos(A2) + t.x * Math.sin(A2), y: n.y * Math.cos(A2) + t.y * Math.sin(A2) };
      const m = { x: base.x + d1.x * len, y: base.y + d1.y * len }, tip = { x: m.x + d2.x * len * 0.8, y: m.y + d2.y * len * 0.8 };
      ctx.strokeStyle = k ? "rgba(60,40,18,0.8)" : "#3a2812";
      ctx.lineWidth = 1.5 * SCALE * 1.2 - 0 + (k ? -0.2 : 0.2);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(m.x, m.y);
      ctx.lineWidth -= 0.4;
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
      ctx.fillStyle = "#2a1c0c";
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 1.2, 0, 6.3);
      ctx.fill();
    }
  }
  function bounds(segs, pad = 40) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const s of segs) {
      x0 = Math.min(x0, s.x - s.r);
      y0 = Math.min(y0, s.y - s.r);
      x1 = Math.max(x1, s.x + s.r);
      y1 = Math.max(y1, s.y + s.r);
    }
    return { x: x0 - pad, y: y0 - pad - 20, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 + 20 };
  }
  function drawCreature(ctx, layer, c, ox, oy, dpr, view) {
    const segs = layout(c);
    const b = bounds(segs);
    const bx = Math.floor(b.x), by = Math.floor(b.y);
    const lw = Math.ceil(b.w), lh = Math.ceil(b.h);
    if (layer.width < lw * dpr || layer.height < lh * dpr) {
      layer.width = Math.ceil(lw * dpr * 1.3);
      layer.height = Math.ceil(lh * dpr * 1.3);
    }
    const lc = layer.getContext("2d");
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.clearRect(0, 0, layer.width, layer.height);
    lc.setTransform(dpr, 0, 0, dpr, -bx * dpr, -by * dpr);
    lc.lineCap = "round";
    lc.lineJoin = "round";
    const hue = c.hue;
    for (let i = N - 1; i >= 0; i--) {
      const s = segs[i];
      if (i >= 1 && i <= 3) leg(lc, s, c, i, true);
      if (i >= 5 && i <= 8) leg(lc, s, c, i, false);
      if (i === N - 1) leg(lc, s, c, i, false);
      seg(lc, s, hue, i === 0);
      if (i > 0) {
        markings(lc, s, i);
        hairs(lc, s, i, c);
      } else hairs(lc, s, 0, c);
    }
    headDetails(lc, segs[0], c);
    lc.save();
    lc.globalCompositeOperation = "source-atop";
    const pat = getSpeckle(lc);
    if (pat) {
      lc.fillStyle = pat;
      lc.fillRect(bx, by, lw, lh);
    }
    lc.restore();
    ctx.save();
    const occ = c.occluder;
    const anyPen = segs.some((s) => s.pen > 0.02);
    if (occ && anyPen) {
      ctx.beginPath();
      ctx.rect(-1e4, -1e4, 2e4, 2e4);
      ctx.rect(occ.x - ox, occ.y - oy, occ.w, occ.h);
      ctx.clip("evenodd");
    }
    for (let i = 0; i < N; i++) {
      const s = segs[i];
      if (s.pen > 0.5) continue;
      const gx = s.gx - ox, gy = s.gy - oy;
      const h = Math.min(1, s.lift / (s.r * 1.3));
      const a = 0.3 * (1 - h * 0.6) * c.alpha * (1 - s.pen);
      const ang = Math.atan2(s.ny, s.nx) + Math.PI / 2;
      ctx.save();
      ctx.translate(gx - s.nx * -0, gy);
      ctx.rotate(ang);
      ctx.scale(1, 0.26);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s.r * 1.5);
      g.addColorStop(0, `rgba(0,0,0,${a})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, s.r * 1.5, 0, 6.3);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = c.alpha;
    ctx.drawImage(layer, 0, 0, lw * dpr, lh * dpr, bx - ox, by - oy, lw, lh);
    ctx.restore();
  }

  // src/world/terrain.ts
  var nextId = 1;
  var ids = /* @__PURE__ */ new WeakMap();
  var idOf = (el) => {
    let i = ids.get(el);
    if (!i) {
      i = nextId++;
      ids.set(el, i);
    }
    return i;
  };
  function alpha(c) {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return c === "transparent" ? 0 : 1;
    const p = m[1].split(/[ ,\/]+/).filter(Boolean);
    return p.length >= 4 ? parseFloat(p[3]) : 1;
  }
  function kindOf(el) {
    const t = el.tagName;
    if (/^H[1-6]$/.test(t) || el.getAttribute("role") === "heading") return "heading";
    if (t === "IMG" || t === "PICTURE" || t === "FIGURE") return "image";
    if (t === "BUTTON" || el.getAttribute("role") === "button") return "button";
    if (t === "P") return "text";
    if (["SECTION", "ARTICLE", "ASIDE", "NAV", "HEADER", "FOOTER", "FORM"].includes(t)) return "section";
    return "card";
  }
  function scan(profile, doc = document, host) {
    const win = doc.defaultView;
    const sx = win.scrollX, sy = win.scrollY;
    const plats = [];
    const fixedCache = /* @__PURE__ */ new Map();
    const isFixed = (el, depth = 0) => {
      if (!el || depth > 7 || el === doc.body) return false;
      const c = fixedCache.get(el);
      if (c !== void 0) return c;
      const pos = getComputedStyle(el).position;
      const v = pos === "fixed" || pos === "sticky" || isFixed(el.parentElement, depth + 1);
      fixedCache.set(el, v);
      return v;
    };
    const els = doc.querySelectorAll(profile.selector);
    let n = 0, count = 0;
    for (const el of els) {
      if (++count > 1500) break;
      if (host && host.contains(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < profile.minW || r.height < 14 || r.width > 1800) continue;
      if (r.bottom < -4e3 && r.top < -4e3) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity < 0.1) continue;
      if (isFixed(el)) continue;
      const kind = kindOf(el);
      const solid = el.tagName === "IMG" || alpha(cs.backgroundColor) > 0.9 || el.tagName === "BUTTON" && alpha(cs.backgroundColor) > 0.5;
      const hasBox = solid || cs.borderTopWidth !== "0px" || cs.boxShadow !== "none" || kind === "heading" || kind === "image" || kind === "button";
      if (!hasBox && kind !== "text" && kind !== "section") continue;
      const x = r.left + sx, y = r.top + sy;
      if (plats.some((p) => Math.abs(p.y - y) < 3 && Math.abs(p.x - x) < 12 && Math.abs(p.w - r.width) < 24)) continue;
      plats.push({ id: idOf(el), x, y, w: r.width, h: r.height, kind, solid });
      if (++n >= 260) break;
    }
    const avoid = [];
    doc.querySelectorAll(profile.avoidSelector).forEach((el) => {
      if (host && host.contains(el)) return;
      const r = el.getBoundingClientRect();
      if (r.width > 4 && r.height > 4) avoid.push({ x: r.left + sx - 6, y: r.top + sy - 6, w: r.width + 12, h: r.height + 12 });
    });
    return { plats: plats.filter((p) => !avoid.some((a) => overlap(p, a) > 0.5 && p.kind !== "heading" && p.kind !== "section" && p.kind !== "card")), avoid, count: els.length };
  }
  function overlap(a, b) {
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (w <= 0 || h <= 0) return 0;
    return w * h / (a.w * a.h);
  }

  // src/world/profiles.ts
  var COMMON_AVOID = 'input, textarea, select, [contenteditable="true"], video, iframe, [role="textbox"], [role="combobox"]';
  var GENERIC = {
    id: "generic",
    selector: 'h1,h2,h3,h4,img,picture,button,[role="button"],article,section,aside,nav,header,footer,form,li,p,figure,[class*="card" i],[class*="item" i],[class*="product" i]',
    avoidSelector: COMMON_AVOID,
    minW: 90,
    premium: false,
    weights: { hide: 1, sleep: 1, inspect: 1, walk: 1 },
    maxCreatures: () => 1
  };
  var NEWS = {
    ...GENERIC,
    id: "news",
    premium: true,
    selector: 'h1,h2,h3,img,picture,figure,article,[class*="card" i],[class*="story" i],[class*="article" i],p',
    weights: { hide: 1.3, sleep: 1.8, inspect: 1, walk: 1 }
  };
  var SHOP = {
    ...GENERIC,
    id: "shopping",
    premium: true,
    selector: '[class*="product" i],[class*="item" i],[class*="card" i],[data-component-type],li,img,h1,h2,h3',
    avoidSelector: COMMON_AVOID + ', [class*="price" i], [class*="cart" i], [class*="buy" i]',
    weights: { hide: 1, sleep: 0.5, inspect: 2.2, walk: 1.3 }
  };
  var VIDEO = {
    ...GENERIC,
    id: "video",
    premium: false,
    selector: 'h1,h2,h3,#meta,[class*="card" i],[class*="comment" i],aside,section',
    avoidSelector: COMMON_AVOID + ', [class*="player" i], .html5-video-player',
    weights: { hide: 0.6, sleep: 1, inspect: 1, walk: 1 }
  };
  var GFORMS = {
    ...GENERIC,
    id: "google-forms",
    premium: true,
    selector: '[role="listitem"],[role="heading"],form > div > div,[role="button"]',
    avoidSelector: COMMON_AVOID + ', [role="radio"], [role="checkbox"], [role="radiogroup"] input',
    minW: 120,
    weights: { hide: 2.2, sleep: 1.2, inspect: 1.4, walk: 1 },
    maxCreatures: (_p, n) => n <= 8 ? 1 : n <= 20 ? 2 : 3
  };
  function pickProfile(loc, doc) {
    const h = loc.hostname, p = loc.pathname;
    if (h === "docs.google.com" && p.startsWith("/forms/")) return GFORMS;
    if (/(^|\.)youtube\.com$|nicovideo\.jp$|netflix\.com$|twitch\.tv$|vimeo\.com$/.test(h)) return VIDEO;
    const og = doc.querySelector('meta[property="og:type"]')?.getAttribute("content") || "";
    if (og === "article" || doc.querySelector('article time, article [itemprop="datePublished"]')) return NEWS;
    if (og.startsWith("product") || /(amazon|rakuten|mercari|yahoo)\./.test(h) && /shop|item|dp|product/.test(p) || doc.querySelector('[itemtype*="schema.org/Product"]')) return SHOP;
    return GENERIC;
  }

  // src/shared/types.ts
  var DEFAULT_SETTINGS = {
    enabled: true,
    all: false,
    sites: [],
    disabledHosts: [],
    character: "caterpillar",
    seenIntro: false
  };
  var FREE_CAPS = { paid: false, hide: false, extraAnims: false, profiles: false, multi: false };
  var PAID_CAPS = { paid: true, hide: true, extraAnims: true, profiles: true, multi: true };

  // src/content/index.ts
  var hasChrome = typeof chrome !== "undefined" && !!chrome.storage;
  (async function main() {
    if (window.__webHabitat || window !== window.top) return;
    let settings = { ...DEFAULT_SETTINGS };
    let caps = FREE_CAPS;
    const forced = window.__WH_FORCE;
    if (hasChrome) {
      const st = await chrome.storage.local.get(["settings", "entitlement"]);
      settings = { ...DEFAULT_SETTINGS, ...st.settings || {} };
      caps = st.entitlement?.valid ? PAID_CAPS : FREE_CAPS;
    } else if (forced) caps = forced.paid ? PAID_CAPS : FREE_CAPS;
    const host = document.createElement("div");
    host.id = "wh-host";
    host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483646;pointer-events:none;contain:strict;";
    const root = host.attachShadow({ mode: "closed" });
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;";
    root.appendChild(canvas);
    const layer = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    let running = false, raf = 0, last = 0, acc = 0, dpr = 1, W = 0, H = 0;
    let profile = pickProfile(location, document);
    if (profile.premium && !caps.profiles) profile = { ...profile, id: "generic", premium: false, selector: pickProfile({ hostname: "", pathname: "" }, document).selector, weights: { hide: 1, sleep: 1, inspect: 1, walk: 1 }, maxCreatures: () => 1 };
    let plats = [], avoid = [], elCount = 0;
    const creatures = [];
    const claimed = /* @__PURE__ */ new Set();
    let mouse = { x: -999, y: -999, speed: 0, t: 0, px: -999, py: -999 };
    let seed = Math.random() * 1e9 | 0;
    const rnd2 = () => {
      seed = seed * 1664525 + 1013904223 >>> 0;
      return seed / 4294967296;
    };
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let offscreenFor = 0;
    const docSize = () => ({ w: Math.max(document.documentElement.scrollWidth, innerWidth), h: Math.max(document.documentElement.scrollHeight, innerHeight) });
    function rescan() {
      const r = scan(profile, document, host);
      plats = r.plats;
      avoid = r.avoid;
      elCount = r.count;
      for (const c of creatures) c.rebind(plats);
      desired();
    }
    function desired() {
      const want = caps.multi ? profile.maxCreatures(plats, elCount) : 1;
      const env = makeEnv();
      while (creatures.length < want) {
        const c = new Creature(creatures.length + 1, rnd2);
        if (!c.respawn(env, view())) break;
        creatures.push(c);
      }
      while (creatures.length > want) creatures.pop();
    }
    const view = () => ({ x: scrollX, y: scrollY, w: innerWidth, h: innerHeight });
    function makeEnv() {
      claimed.clear();
      for (const c of creatures) if (c.surf) claimed.add(c.surf.p.id);
      const d = docSize();
      return { plats, avoid, docW: d.w, docH: d.h, view: view(), mouse: mouse.t > performance.now() - 600 ? { x: mouse.x + scrollX, y: mouse.y + scrollY, speed: mouse.speed } : null, caps, weights: profile.weights, claimed, rnd: rnd2 };
    }
    function resize() {
      dpr = Math.min(2, devicePixelRatio || 1);
      W = innerWidth;
      H = innerHeight;
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
    }
    function frame(now) {
      raf = requestAnimationFrame(frame);
      const dt = (now - last) / 1e3;
      last = now;
      acc += dt;
      const sleeping = creatures.every((c) => c.act === "sleep" || c.act === "hidden");
      const interval = sleeping ? 1 / 12 : 1 / 30;
      if (acc < interval) return;
      const step = acc;
      acc = 0;
      if (document.fullscreenElement) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }
      const env = makeEnv();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      mouse.speed *= 0.9;
      for (const c of creatures) {
        c.update(reduced ? step * 0.4 : step, env);
        const h = c.head;
        const v = env.view;
        const on = h.x > v.x - 60 && h.x < v.x + v.w + 60 && h.y > v.y - 80 && h.y < v.y + v.h + 80;
        if (!on) {
          offscreenFor += step;
          if (offscreenFor > 14 && c.respawn(env, v)) offscreenFor = 0;
        } else offscreenFor = 0;
        if (c.alpha <= 0 && c.act === "air") c.respawn(env, v);
        if (on) drawCreature(ctx, layer, c, scrollX, scrollY, dpr, v);
      }
    }
    function startLoop() {
      if (running || reduced && false) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function stopLoop() {
      running = false;
      cancelAnimationFrame(raf);
    }
    let timer = 0;
    let lastScan = 0;
    const schedule = (delay = 350) => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        lastScan = performance.now();
        rescan();
      }, delay);
    };
    const mo = new MutationObserver((muts) => {
      if (muts.every((m) => host.contains(m.target) || m.target === host)) return;
      schedule(500);
    });
    const ro = new ResizeObserver(() => schedule(300));
    const onMouse = (e) => {
      const now = performance.now(), dt = Math.max(8, now - mouse.t);
      mouse.speed = Math.max(mouse.speed, Math.hypot(e.clientX - mouse.x, e.clientY - mouse.y) / dt * 1e3);
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.t = now;
    };
    const onVis = () => {
      if (document.hidden) stopLoop();
      else startLoop();
    };
    const onResize = () => {
      resize();
      schedule(250);
    };
    const onScroll = () => {
      if (performance.now() - lastScan > 2500) schedule(600);
    };
    function allowed() {
      return settings.enabled && !settings.disabledHosts.includes(location.hostname);
    }
    function start() {
      document.documentElement.appendChild(host);
      resize();
      rescan();
      mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden"] });
      ro.observe(document.documentElement);
      ro.observe(document.body);
      addEventListener("mousemove", onMouse, { passive: true, capture: true });
      addEventListener("resize", onResize);
      addEventListener("scroll", onScroll, { passive: true });
      document.addEventListener("visibilitychange", onVis);
      if (!document.hidden) startLoop();
    }
    function stop() {
      stopLoop();
      mo.disconnect();
      ro.disconnect();
      clearTimeout(timer);
      removeEventListener("mousemove", onMouse, true);
      removeEventListener("resize", onResize);
      removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVis);
      host.remove();
      creatures.length = 0;
      delete window.__webHabitat;
    }
    window.__webHabitat = { stop, debug: { creatures, get plats() {
      return plats;
    }, get profile() {
      return profile;
    } } };
    if (hasChrome) {
      chrome.storage.onChanged.addListener((ch, area) => {
        if (area !== "local") return;
        if (ch.settings) {
          settings = { ...DEFAULT_SETTINGS, ...ch.settings.newValue };
          if (!allowed()) stop();
        }
        if (ch.entitlement) {
          caps = ch.entitlement.newValue?.valid ? PAID_CAPS : FREE_CAPS;
          creatures.length = 0;
          rescan();
        }
      });
    }
    if (allowed() || !hasChrome) start();
    else delete window.__webHabitat;
  })();
})();
