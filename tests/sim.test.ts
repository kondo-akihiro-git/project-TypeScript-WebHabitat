import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Creature, type Env } from '../src/creature/creature';
import { buildGraph } from '../src/world/graph';
import { perimPoint, perim, remapS, wrap, sOf } from '../src/world/geom';
import { CATERPILLAR } from '../src/species/caterpillar';
import { SNAIL } from '../src/species/snail';
import { LADYBUG } from '../src/species/ladybug';
import { PAID_CAPS, FREE_CAPS, type Platform } from '../src/shared/types';

const P = (id: number, x: number, y: number, w: number, h: number, kind: any = 'box', solid = true): Platform => ({ id, x, y, w, h, kind, solid, backOK: kind === 'text', el: null });
function world(caps = PAID_CAPS): Env {
  const plats = [P(1, 40, 60, 500, 140), P(2, 40, 212, 500, 140), P(3, 40, 364, 500, 140), P(5, 600, 120, 200, 300, 'media'), P(6, 70, 600, 380, 120)];
  const texts = [P(4, 70, 90, 300, 40, 'text', false)];
  const avoid = [{ x: 90, y: 250, w: 200, h: 40 }];
  return { plats, texts, byId: new Map(plats.map(p => [p.id, p])), graph: buildGraph(plats, avoid, 33), avoid, docW: 900, docH: 900, view: { x: 0, y: 0, w: 900, h: 900 }, mouse: null, caps, weights: { hide: 1, sleep: 1, inspect: 1, walk: 1 }, claimed: new Set(), rnd: seeded(7), textLayer: 'behind', foods: [], resizing: false };
}

test('perimeter geometry: points lie on the boundary with outward normals; remap keeps relative place', () => {
  const p = P(1, 10, 20, 100, 50);
  for (let s = 0; s < perim(p); s += 3) {
    const q = perimPoint(p, s, 0.001);
    const onX = Math.abs(q.x - p.x) < 1e-6 || Math.abs(q.x - p.x - p.w) < 1e-6, onY = Math.abs(q.y - p.y) < 1e-6 || Math.abs(q.y - p.y - p.h) < 1e-6;
    assert.ok(onX || onY, `s=${s}`);
    assert.ok(Math.abs(Math.hypot(q.nx, q.ny) - 1) < 1e-6);
  }
  assert.equal(Math.round(remapS(p, P(1, 0, 0, 200, 100), 50)), 100);          // halfway along the top stays halfway
  assert.equal(Math.round(remapS(p, P(1, 0, 0, 200, 100), 125)), 250);         // halfway down the right side
});

test('graph: stacked cards are bridged, the floating card is reachable by a drop', () => {
  const e = world();
  assert.ok(e.graph.get(1)!.some(x => x.type === 'bridge' && x.to.id === 2));
  assert.ok(e.graph.get(2)!.some(x => x.type === 'bridge' && x.to.id === 1));
  assert.ok([...e.graph.values()].flat().some(x => x.type === 'drop' && x.to.id === 6));
});

function seeded(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
for (const sp of [CATERPILLAR, SNAIL, LADYBUG]) for (const caps of [PAID_CAPS, FREE_CAPS]) test(`30 simulated minutes: always on real surfaces, never in avoid zones (${sp.id}, ${caps.paid ? 'paid' : 'free'})`, () => {
  const e = world(caps); const c = new Creature(sp, 1, 1, seeded(7));   // fixed seed: the check must not depend on luck
  assert.ok(c.descend(e));
  const acts = new Set<string>(); let crossed = 0;
  for (let i = 0; i < 30 * 60 * 30; i++) {
    c.update(1 / 30, e); acts.add(c.act); if (c.act === 'cross' || c.act === 'tumble') crossed++;   // a drop from a ceiling onto a lower element counts as moving between them
    const h = c.head;
    assert.ok(Number.isFinite(h.x) && Number.isFinite(h.y), 'NaN in ' + c.act);
    assert.ok(h.x > -5 && h.x < e.docW + 5 && h.y < e.docH + 50, `escaped ${h.x},${h.y} in ${c.act}`);
    if (c.mode === 'surface') {
      const q = perimPoint(c.surf!.p, c.surf!.s, c.R);
      assert.ok(Math.hypot(q.x - h.x, q.y - h.y) < 0.01, 'head detached from its surface');
      const cx = h.x + h.nx * c.R, cy = h.y + h.ny * c.R;
      assert.ok(!e.avoid.some(a => cx > a.x && cx < a.x + a.w && cy > a.y && cy < a.y + a.h), 'crawled into an input');
    }
    if (c.act === 'wait' && c.actT > 2) c.descend(e);
  }
  assert.equal(c.stat.nan, 0);
  assert.ok(crossed > 0, 'never moved between elements');
  for (const a of ['walk', 'idle', 'curl', 'sleep']) assert.ok(acts.has(a), 'never ' + a);
  // hiding is a rare, chance-driven act: only required of the caterpillar in a fixed 30 minutes (what else happens first changes with every new behaviour)
  if (caps.paid) { if (sp === CATERPILLAR) assert.ok(acts.has('hide') && acts.has('peek'), 'never hid'); } else assert.ok(!acts.has('hide') && !acts.has('inspect'));
});

test('food: the creature finds a way to the food and eats it', () => {
  const e = world(); const c = new Creature(CATERPILLAR, 1, 1, seeded(7)); c.descend(e);
  for (let i = 0; i < 30 * 5; i++) c.update(1 / 30, e);
  e.foods = [{ x: 300, y: 364, vy: 0, landed: { p: e.byId.get(3)!, s: 260 }, left: 1, born: 0, id: 1 }];
  let ate = false;
  for (let i = 0; i < 30 * 240 && !ate; i++) { c.update(1 / 30, e); if (c.act === 'eat') ate = true; }
  assert.ok(ate, 'did not reach the food in 4 minutes');
});

test('eating sometimes shows the delighted burst (wow) and always ends clean', () => {
  let shown = 0, meals = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const e = world(); e.rnd = seeded(seed * 13 + 1); const c = new Creature(CATERPILLAR, 1, 1, seeded(seed)); c.descend(e);
    for (let i = 0; i < 30 * 5; i++) c.update(1 / 30, e);
    e.foods = [{ x: 300, y: 364, vy: 0, landed: { p: e.byId.get(3)!, s: 260 }, left: 1, born: 0, id: 1 }];
    let ate = false, wow = false;
    for (let i = 0; i < 30 * 240; i++) { c.update(1 / 30, e); if (c.act === 'eat') { ate = true; if (c.wow > 0.3) wow = true; } else if (ate) break; }
    if (ate) { meals++; if (wow) shown++; assert.equal(c.wow, 0, 'burst must be cleared after the meal'); }
  }
  assert.ok(meals >= 8, 'meals ' + meals);
  assert.ok(shown >= 2 && shown < meals, 'burst should show on some meals but not all: ' + shown + '/' + meals);
});

test('resize: the creature stays at the same relative place on its element', () => {
  const e = world(); const c = new Creature(CATERPILLAR, 1, 1, seeded(7));
  c.placeOn(e.byId.get(1)!, 250, 1); c.start('idle', 99);
  const prev = new Map([[1, { x: 40, y: 60, w: 500, h: 140 }]]);
  e.plats[0] = { ...e.plats[0], x: 20, y: 80, w: 250, h: 200 }; e.byId.set(1, e.plats[0]);
  c.rebind(e, prev);
  assert.equal(Math.round(c.surf!.s), 125);
  assert.ok(Math.abs(c.head.x - (20 + 125)) < 0.01 && Math.abs(c.head.y - 80) < 0.01);
  const pts = c.path.slice(0, 20);
  for (let i = 1; i < pts.length; i++) assert.ok(Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) < 5, 'trail not rebuilt smoothly');
});

test('turning right after a resize does not jump (trail keeps per-point positions)', () => {
  const e = world(); const c = new Creature(CATERPILLAR, 1, 1, seeded(7));
  c.placeOn(e.byId.get(1)!, 250, 1); c.start('idle', 0.01);
  const prev = new Map([[1, { x: 40, y: 60, w: 500, h: 140 }]]);
  e.plats[0] = { ...e.plats[0], w: 420 }; e.byId.set(1, e.plats[0]); c.rebind(e, prev);
  c.start('turn', 1.6); c.goalS = null;
  for (let i = 0; i < 60; i++) c.update(1 / 30, e);
  assert.equal(c.stat.jumps, 0, c.stat.why);
});

import { layout, hitCreature } from '../src/renderer/render';
test('behaviour quality: mostly crawling, few turn-backs, body never breaks apart, does not sit on text, uses window edges', () => {
  const e = world(); const R = CATERPILLAR.radii[0];
  e.frame = { id: -7, kind: 'frame', solid: false, backOK: false, el: null, x: R, y: R, w: 900 - 2 * R, h: 900 - 2 * R };
  e.byId.set(-7, e.frame);
  // a text-heavy page: a column of paragraphs
  for (let k = 0; k < 6; k++) { const t = P(20 + k, 600, 450 + k * 70, 260, 50, 'text', false); e.texts.push(t); }
  e.graph = buildGraph(e.plats, e.avoid, 33);
  const c = new Creature(CATERPILLAR, 1, 1, seeded(7)); c.descend(e);
  let frames = 0, vis = 0, moving = 0, cover = 0, run = 0, runMax = 0, gaps = 0, onFrame = 0;
  for (let i = 0; i < 30 * 60 * 30; i++) {
    c.update(1 / 30, e); frames++;
    if (c.act === 'wait' && c.actT > 2) c.descend(e);
    if (c.alpha < 0.5) continue; vis++;
    if (c.act === 'walk' || c.act === 'cross') moving++;
    if (c.surf?.p.kind === 'frame') onFrame++;
    const sg = layout(c);
    for (let k = 1; k < sg.length; k++) if (Math.hypot(sg[k].x - sg[k - 1].x, sg[k].y - sg[k - 1].y) > 0.9 * (sg[k].r + sg[k - 1].r)) { gaps++; break; }
    if (c.coversText(e)) { cover++; run++; runMax = Math.max(runMax, run); } else run = 0;
  }
  const mins = 30, info = JSON.stringify({ moving: moving / vis, cover: cover / vis, runMax: runMax / 30, turnsPerMin: c.stat.turns / mins, onFrame: onFrame / vis, gaps });
  assert.equal(gaps, 0, 'body broke apart ' + info);
  assert.ok(moving / vis > 0.4, 'not crawling enough ' + info);
  assert.ok(c.stat.turns / mins < 4, 'turns back too often ' + info);
  assert.ok(cover / vis < 0.15 && runMax / 30 < 8, 'sits on text too much ' + info);
  assert.ok(onFrame > 0, 'never used the window edges ' + info);
  console.log('quality', info);
});

test('text is never a surface; a page with no lines at all is lived on along the window walls', () => {
  const R = CATERPILLAR.radii[0];
  const e = world(); e.plats.length = 0; e.byId.clear(); e.graph = new Map(); e.avoid = [];
  e.texts = []; for (let k = 0; k < 8; k++) e.texts.push(P(30 + k, 60, 80 + k * 80, 700, 60, 'text', false));
  e.frame = { id: -7, kind: 'frame', solid: false, backOK: false, el: null, x: R, y: R, w: 900 - 2 * R, h: 900 - 2 * R }; e.byId.set(-7, e.frame);
  const c = new Creature(CATERPILLAR, 1, 1, seeded(11)); c.start('wait', 0.3);
  let vis = 0, wall = 0, back = 0, hid = 0, ph: { x: number; y: number } | null = null;
  for (let i = 0; i < 30 * 60 * 20; i++) {
    c.update(1 / 30, e); if (c.act === 'wait' && c.actT > 2) c.descend(e) || c.enterFromEdge(e, true);
    if (c.alpha < 0.5) continue; vis++;
    assert.notEqual(c.surf?.p.kind, 'text');
    if (c.surf?.p.kind === 'frame') wall++;
    if (c.u > 0.3) hid++;
    if (ph && (c.act === 'walk' || c.act === 'cross')) { const mx = c.head.x - ph.x, my = c.head.y - ph.y; if (Math.hypot(mx, my) > 0.25) { const nk = c.sample(c.spacing * 1.2); if (mx * (c.head.x - nk.x) + my * (c.head.y - nk.y) < 0) back++; } }
    ph = { x: c.head.x, y: c.head.y };
  }
  assert.ok(vis > 30 * 60 * 15, 'was out of sight too often: ' + vis);
  assert.ok(wall / vis > 0.9, 'did not stay on the walls ' + wall / vis);
  assert.equal(back, 0, 'moved backwards');
  assert.ok(hid / vis < 0.15, 'hides too much ' + hid / vis);
});

test('click: it looks toward the click and greets with different greetings; layout shifts glide instead of jumping', () => {
  const e = world(); const c = new Creature(CATERPILLAR, 1, 1, seeded(5)); c.descend(e);
  for (let i = 0; i < 400; i++) c.update(1 / 30, e);
  while (c.mode !== 'surface') c.update(1 / 30, e);
  const kinds = new Set<string>(); let greeted = 0;
  for (let k = 0; k < 40; k++) {
    for (let i = 0; i < 90 || ['walk', 'turn', 'cross', 'greet', 'drop'].includes(c.act); i++) c.update(1 / 30, e);
    if (c.mode !== 'surface') continue;
    c.greet(c.head.x + 30, c.head.y - 20, true, seeded(100 + k));
    if (c.act === 'greet') { greeted++; kinds.add(c.data.kind); assert.ok(c.lookT.x > 0 || c.lookT.y !== 0, 'did not look at the click'); }
  }
  assert.ok(greeted > 10 && kinds.size >= 3, 'greetings too uniform ' + greeted + ' ' + [...kinds]);
});

test('edge-only life: always moving, mostly sideways, never hidden, never off the window edges', () => {
  const R = CATERPILLAR.radii[0];
  const e = world(); e.plats.length = 0; e.byId.clear(); e.graph = new Map(); e.texts = []; e.edgeOnly = true;
  e.frame = { id: -7, kind: 'frame', solid: false, backOK: false, el: null, x: R, y: R, w: 900 - 2 * R, h: 900 - 2 * R }; e.byId.set(-7, e.frame);
  e.avoid = [{ x: 300, y: 860, w: 120, h: 40 }];   // something to keep clear of on the floor
  const c = new Creature(CATERPILLAR, 1, 1, seeded(21)); c.start('wait', 0.3);
   let prevActJ = ''; let vis = 0, still = 0, stillMax = 0, dx = 0, dy = 0, hid = 0, off = 0, back = 0, ph: { x: number; y: number } | null = null, minAlpha = 1, maxJump = 0; const turns0 = c.stat.turns; let turns = 0; let walkF = 0, slowF = 0; let pb: { x: number; y: number }[] | null = null; const seq: string[] = []; let lastSig = '';
  for (let i = 0; i < 30 * 60 * 20; i++) {
    c.update(1 / 30, e);
    { const sig = c.act === 'greet' ? 'greet:' + c.data.kind : c.act === 'walk' ? 'walk' : ''; if (sig && sig !== lastSig) { seq.push(sig); lastSig = sig; } else if (!sig && c.act !== 'turn') lastSig = ''; }
    if (c.alpha < 0.5) { pb = null; ph = null; continue; } vis++;
    if (i > 30 * 3) minAlpha = Math.min(minAlpha, c.alpha);
    if (c.surf?.p.kind !== 'frame' && c.act !== 'drop' && c.act !== 'tumble') off++;
    if (c.act === 'walk') { walkF++; if (c.gaitF < 0.9) slowF++; }
    if (c.u > 0.01) hid++;
    if (ph) {
      const mx = c.head.x - ph.x, my = c.head.y - ph.y, d = Math.hypot(mx, my);
      dx += Math.abs(mx); dy += Math.abs(my);
      if (c.act === 'drop' || c.act === 'tumble') still = 0;   // lying on its back trying to get up is not 'standing still'
      else if (d < 0.05) { still++; stillMax = Math.max(stillMax, still); } else still = 0;
      if (c.act === 'walk' && d > 0.25) { const nk = c.sample(c.spacing * 1.2); if (mx * (c.head.x - nk.x) + my * (c.head.y - nk.y) < 0) back++; }
    }
    { const sg = layout(c); if (c.act === 'drop' || prevActJ === 'drop') pb = null;   // a fall is fast (and is checked on its own)
      prevActJ = c.act;
      if (pb) for (let k = 0; k < sg.length; k++) maxJump = Math.max(maxJump, Math.hypot(sg[k].x - pb[k].x, sg[k].y - pb[k].y)); pb = sg.map(q => ({ x: q.x, y: q.y })); }
    ph = { x: c.head.x, y: c.head.y };
  }
  turns = c.stat.turns - turns0;
  assert.ok(vis > 30 * 60 * 19.5, 'was out of sight ' + vis);
  assert.equal(off, 0, 'left the window edges');
  assert.equal(hid, 0, 'hid');
  assert.equal(back, 0, 'moved backwards');
  assert.ok(stillMax / 30 < 8, 'stood still for ' + stillMax / 30 + 's');   // two shows (about 2.8 s each) and a turn can follow each other; lying on its back after a fall is not counted
  assert.ok(dx / (dx + dy) > 0.3 && dy / (dx + dy) > 0.15, 'should climb the walls too ' + dx / (dx + dy));
  assert.ok(turns / 20 < 1.2, 'turns too often ' + turns);
  assert.ok(maxJump < 12, 'jumped ' + maxJump);
  assert.ok(minAlpha > 0.99, 'faded');
  assert.ok(slowF / walkF > 0.7 && slowF / walkF < 0.92, 'about 8 in 10 walks should be slow: ' + slowF / walkF);
  // variety: many different shows, never the same one twice in a row, not one move dominating
  const shows = seq.filter(x => x.startsWith('greet:')), counts = new Map<string, number>(); for (const x of shows) counts.set(x, (counts.get(x) ?? 0) + 1);
  assert.ok(counts.size >= 7, 'too few kinds of moves: ' + [...counts.keys()]);
  for (let k = 1; k < shows.length; k++) assert.notEqual(shows[k], shows[k - 1], 'same show twice in a row');
  console.log('variety', JSON.stringify([...counts]), 'moves', seq.length);
  assert.ok(Math.max(...counts.values()) / shows.length < 0.3, 'one move dominates ' + JSON.stringify([...counts]));
  let run = 1, runMax = 1; for (let k = 1; k < seq.length; k++) { run = seq[k] === seq[k - 1] ? run + 1 : 1; runMax = Math.max(runMax, run); }
  assert.ok(runMax <= 2, 'the same move too many times in a row: ' + runMax);
});

test('click while it is walking along the edge: it stops and answers, with a different greeting each time, then walks on', () => {
  const R = CATERPILLAR.radii[0];
  const e = world(); e.plats.length = 0; e.byId.clear(); e.graph = new Map(); e.texts = []; e.edgeOnly = true;
  e.frame = { id: -7, kind: 'frame', solid: false, backOK: false, el: null, x: R, y: R, w: 900 - 2 * R, h: 900 - 2 * R }; e.byId.set(-7, e.frame);
  const c = new Creature(CATERPILLAR, 1, 1, seeded(3)); c.start('wait', 0.3);
  for (let i = 0; i < 300; i++) c.update(1 / 30, e);
  const kinds: string[] = []; let answered = 0, tries = 0;
  for (let k = 0; k < 30; k++) {
    for (let i = 0; i < 100; i++) c.update(1 / 30, e);
    if (c.act === 'turn') continue;
    tries++; c.greet(450, 450, true, seeded(50 + k));
    if (c.act === 'greet') { answered++; kinds.push(c.data.kind); for (let i = 0; i < 20; i++) c.update(1 / 30, e); assert.equal(c.act, 'greet'); for (let i = 0; i < 100 && c.act === 'greet'; i++) c.update(1 / 30, e); assert.notEqual(c.act, 'greet', 'greeting never ends'); }
  }
  assert.ok(answered >= tries * 0.9, 'did not answer: ' + answered + '/' + tries);
  assert.ok(new Set(kinds).size >= 4, 'greetings too uniform ' + [...new Set(kinds)]);
  for (let i = 0; i < 90; i++) c.update(1 / 30, e);
  assert.ok(['walk', 'turn', 'idle'].includes(c.act), 'does not walk on afterwards: ' + c.act);
});

test('food: it crawls the shorter way round, even when the food is behind its heading', () => {
  let right = 0, runs = 0;
  for (const seed of [3, 5, 7, 9, 11, 13, 15, 17]) {
    const e = world(); e.rnd = seeded(seed); const R = CATERPILLAR.radii[0];
    e.plats = []; e.texts = []; e.byId = new Map(); e.avoid = []; e.edgeOnly = true;
    e.frame = { id: -7, kind: 'frame', solid: false, backOK: false, el: null, x: R, y: R, w: 900 - 2 * R, h: 900 - 2 * R }; e.byId.set(-7, e.frame); e.graph = buildGraph([], [], 33);
    const c = new Creature(CATERPILLAR, 1, 1, seeded(seed)); c.descend(e);
    for (let i = 0; i < 30 * 6; i++) c.update(1 / 30, e);
    if (c.surf?.p.kind !== 'frame') continue;
    const P = perim(e.frame), s0 = c.surf.s, dir = c.dir;
    // 36% of the way round BEHIND it: the old "keep heading" habit would have gone the long way (64%)
    const sf = wrap(s0 - dir * 0.36 * P, P), q = perimPoint(e.frame, sf, 0);
    e.foods = [{ x: q.x, y: q.y, vy: 0, landed: { p: e.frame, s: sf }, left: 1, born: 0, id: 1 }]; runs++;
    for (let i = 0; i < 30 * 14; i++) c.update(1 / 30, e);
    const sd = ((c.surf!.s - s0 + P * 1.5) % P) - P / 2;      // signed progress along +s, -P/2..P/2
    if (sd * dir < -40) right++;
  }
  assert.ok(runs >= 6, 'runs ' + runs);
  assert.equal(right, runs, 'it should head for the nearer way: ' + right + '/' + runs);
});

// ---- ladybug: hard wing-cases, never rippling ----
import { LADYBUG, SPOTS, LEGS, legSwing, frameOf, shellOutline, spotShapes } from '../src/species/ladybug';
import { layout, hitCreature } from '../src/renderer/render';
test('ladybug: the shell is rigid (nothing that ripples a caterpillar body can reach it)', () => {
  assert.deepEqual([LADYBUG.gait.wave, LADYBUG.gait.lift, LADYBUG.gait.pulse], [0, 0, 0]);   // no wave, no lift, no speed pulsing
  const mk = (extra: number) => LADYBUG.radii.map((r, i) => ({ x: 100 + i * 3.2, y: 100, nx: 0, ny: -1, tx: 1, ty: 0, r: i === 2 ? 5.8 : r * (1 + extra * Math.sin(i)), lift: extra * i, pen: 0, gx: 100, gy: 104 }));
  // two frames: only the OTHER segments differ (radii, lifts) -> the shell and spots must be identical
  const a = mk(0), b = mk(0.4);
  const fa = frameOf(a as any, 1), fb = frameOf(b as any, 1);
  assert.deepEqual(shellOutline(fa), shellOutline(fb));
  assert.deepEqual(spotShapes(fa), spotShapes(fb));
  // and a moving frame (shifted + turned) keeps every pairwise distance of the outline
  const th = 0.7, c = Math.cos(th), s = Math.sin(th);
  const fr = { ...fa, x: fa.x + 50, y: fa.y - 20, tx: c, ty: s, nx: -s, ny: c };
  const o1 = shellOutline(fa), o2 = shellOutline(fr);
  for (let i = 1; i < o1.length; i++) assert.ok(Math.abs(Math.hypot(o1[i].x - o1[0].x, o1[i].y - o1[0].y) - Math.hypot(o2[i].x - o2[0].x, o2[i].y - o2[0].y)) < 1e-9);
});
test('ladybug: seven small spots on a half-sphere: ellipses that thin out toward the rim, some down by the lower edge, spread evenly', () => {
  assert.equal(SPOTS.length, 7);
  const f = frameOf(LADYBUG.radii.map((r, i) => ({ x: i, y: 0, nx: 0, ny: -1, tx: 1, ty: 0, r, lift: 0, pen: 0, gx: 0, gy: 0 })) as any, 1);
  const sp = spotShapes(f), o = shellOutline(f);
  assert.deepEqual(sp, spotShapes(f));   // no randomness
  const inDome = (x: number, y: number) => { let ins = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) if ((o[i].y > y) !== (o[j].y > y) && x < (o[j].x - o[i].x) * (y - o[i].y) / (o[j].y - o[i].y) + o[i].x) ins = !ins; return ins; };
  for (const s of sp) { assert.ok(s.rx <= 1.3 && s.ry <= 1.3, 'small'); assert.ok(inDome(s.x, s.y), 'on the shell'); assert.ok(s.rx < s.ry, 'an ellipse, never a plain circle'); }
  // thinner (more squashed) the nearer the rim: ratio falls as the distance from the middle of the view grows
  const r = SPOTS.map((p, i) => ({ d: Math.hypot(p[0], p[1]), q: sp[i].rx / sp[i].ry })).sort((a, b) => a.d - b.d);
  for (let i = 1; i < r.length; i++) assert.ok(r[i].q <= r[i - 1].q + 1e-9, 'thinner toward the rim');
  assert.ok(r[r.length - 1].q < 0.75 * r[0].q, 'clearly squashed at the rim');
  // spread over the whole dome: down by the lower edge (feet side), middle and top
  assert.ok(SPOTS.filter(p => p[1] < 0.25).length >= 3 && SPOTS.filter(p => p[1] > 0.7).length >= 2, 'low, middle and high spots');
  for (let i = 0; i < sp.length; i++) for (let j = i + 1; j < sp.length; j++) assert.ok(Math.hypot(sp[i].x - sp[j].x, sp[i].y - sp[j].y) > 3, `spots ${i},${j} apart`);
});
test('ladybug: while walking for 10 simulated minutes the shell frame never changes size (rigid under the real layout)', () => {
  const e = world(PAID_CAPS); const c = new Creature(LADYBUG, 1, 1, seeded(11)); assert.ok(c.descend(e));
  let worst = 0;
  for (let i = 0; i < 10 * 60 * 30; i++) {
    c.update(1 / 30, e);
    if (i % 5) continue;
    const segs = layout(c); const f = frameOf(segs, 1), o = shellOutline(f);
    worst = Math.max(worst, Math.abs(Math.hypot(o[24].x - o[0].x, o[24].y - o[0].y) - 24));   // rear-to-front base distance = 2A (A = 12)
  }
  assert.ok(worst < 1e-6, `shell width changed by ${worst}`);
});

test('ladybug: turning on the spot keeps its thickness and roundness (never paper-thin, no folding)', () => {
  const segs = LADYBUG.radii.map((r, i) => ({ x: 100 + i * 4.4, y: 100, nx: 0, ny: -1, tx: 1, ty: 0, r, lift: 0, pen: 0, gx: 100, gy: 104 }));
  let minW = 1e9, h0 = -1;
  for (let k = 0; k <= 20; k++) {
    const f = frameOf(segs as any, 1, (Math.PI / 2) * k / 20), o = shellOutline(f);
    const w = Math.hypot(o[24].x - o[0].x, o[24].y - o[0].y), top = Math.min(...o.map(p => p.y));
    minW = Math.min(minW, w); if (h0 < 0) h0 = top; assert.ok(Math.abs(top - h0) < 1e-9, 'height never changes');
  }
  assert.ok(minW >= 0.72 * 24 - 1e-6, `end-on width ${minW}`);   // at least the body width
});
test('ladybug: walks a little, stops (often for long), walks again; turns on the spot without folding', () => {
  const R = LADYBUG.radii[0];
  const e = world(); e.plats.length = 0; e.byId.clear(); e.graph = new Map(); e.texts = []; e.edgeOnly = true;
  e.frame = { id: -7, kind: 'frame', solid: false, backOK: false, el: null, x: R, y: R, w: 900 - 2 * R, h: 900 - 2 * R }; e.byId.set(-7, e.frame);
  const c = new Creature(LADYBUG, 1, 1, seeded(5)); c.start('wait', 0.3);
  let still = 0, moving = 0, runMoving = 0, maxRun = 0, restRuns: number[] = [], restRun = 0, turns = 0, foldMax = 0, psiMax = 0, speeds = new Set<number>();
  let prev = c.act;
  for (let i = 0; i < 20 * 60 * 30; i++) {
    c.update(1 / 30, e);
    const mv = c.act === 'walk' && c.speed > 1;
    if (mv) { moving++; runMoving++; maxRun = Math.max(maxRun, runMoving); if (restRun > 0) { restRuns.push(restRun / 30); restRun = 0; } speeds.add(Math.round(c.speed / 4)); }
    else { still++; runMoving = 0; if (c.act === 'idle') restRun++; }
    if (c.act === 'turn' && prev !== 'turn') turns++;
    foldMax = Math.max(foldMax, c.turnK, c.turnM); psiMax = Math.max(psiMax, c.turnPsi);
    prev = c.act;
  }
  assert.ok(still > moving, `stops more than it walks (still ${still}, moving ${moving})`);
  assert.ok(maxRun / 30 < 25, `never walks for long without stopping (${maxRun / 30}s)`);
  assert.ok(restRuns.length > 8, 'many walk/stop cycles');
  assert.ok(Math.max(...restRuns) > 8 && Math.min(...restRuns) < 7, 'stop lengths vary (short and long)');
  assert.ok(speeds.size >= 3, 'walking speed varies');
  assert.ok(turns > 0, 'it turns round now and then');
  assert.equal(foldMax, 0, 'no caterpillar-style folding turn');
  assert.ok(psiMax > 1.5 && psiMax <= Math.PI / 2 + 1e-9, 'it pivots on the spot (head-on at the half-way point)');
});

// ---- ladybug 3rd pass: round dome, half-buried head, six legs in tripods, whole-body turning ----
function drawLog(psi: number, walk: number, phase: number) {
  const segs = LADYBUG.radii.map((r, i) => ({ x: 100 + i * 4.4, y: 100, nx: 0, ny: -1, tx: 1, ty: 0, r, lift: 0, pen: 0, gx: 100, gy: 104 }));
  const calls: string[] = [], ell: number[][] = []; let px = 0, py = 0, lines: number[][] = [];
  const ctx: any = new Proxy({}, { get: (_, k) => k === 'ellipse' ? (...a: number[]) => { ell.push(a); calls.push('ellipse'); } : k === 'moveTo' ? (x: number, y: number) => { px = x; py = y; } : k === 'lineTo' ? (x: number, y: number) => { if (calls[calls.length - 1] !== 'poly') lines.push([px, py, x, y]); } : () => {}, set: () => true });
  LADYBUG.draw(ctx, segs as any, { phase, walk, eating: 0, eye: 1, look: { x: 0, y: 0 }, ant: [0, 0], turn: psi } as any, LADYBUG.palettes[0], 1);
  return { ell, lines };
}
test('ladybug: the shell is a round dome with a curved underside (never a flat straight base)', () => {
  const f = frameOf(LADYBUG.radii.map((r, i) => ({ x: i, y: 0, nx: 0, ny: -1, tx: 1, ty: 0, r, lift: 0, pen: 0, gx: 0, gy: 0 })) as any, 1);
  const o = shellOutline(f), baseY = o[0].y;   // y grows downward; the base line is the rear-to-front chord
  assert.ok(Math.max(...o.map(p => p.y)) > baseY + 1, 'underside dips below the base line');
  assert.ok(baseY - Math.min(...o.map(p => p.y)) >= 11, 'tall dome');
});
test('ladybug: the head tucks under the shell front but its face shows from the side', () => {
  const { ell } = drawLog(0, 0, 0);
  const head = ell.find(a => a[2] >= 3 && a[2] <= 3.6)!, eye = ell.find(a => a[2] < 1.2 && a[2] > 0.8)!;
  const f = frameOf(LADYBUG.radii.map((r, i) => ({ x: 100 + i * 4.4, y: 100, nx: 0, ny: -1, tx: 1, ty: 0, r, lift: 0, pen: 0, gx: 100, gy: 104 })) as any, 1);
  const o = shellOutline(f), front = o[24].x;   // x of the shell's front base
  assert.ok(head, 'head ellipse'); assert.ok(eye, 'eye');
  assert.ok(head[0] + head[2] - front >= 3.5, 'at least 3.5px of the head sticks out in front of the shell');
  assert.ok(head[0] > front - 1.5 && head[0] < front + 2.5, 'the centre is at the shell edge: half tucked in');
  assert.ok(eye[0] > front + 0.8, 'the eye is outside the shell: the face can be seen');
});
test('ladybug: six legs in two tripods that step in turn', () => {
  assert.equal(LEGS.length, 6);
  assert.equal(LEGS.filter(l => l.tri === 0).length, 3); assert.equal(LEGS.filter(l => l.tri === 1).length, 3);
  assert.equal(LEGS.filter(l => l.far).length, 3);
  for (const ph of [0.3, 1.1, 2.5]) assert.ok(Math.abs(legSwing(ph, 1, 0) + legSwing(ph, 1, 1)) < 1e-9, 'opposite phases');
  const a = drawLog(0, 1, 1.0).lines.filter(l => Math.hypot(l[2] - l[0], l[3] - l[1]) < 5);
  assert.ok(a.length >= 6, 'six leg strokes');
  for (const l of a.slice(0, 6)) assert.ok(l[3] - l[1] < 4.5, 'legs are short: mostly hidden under the shell');
});
test('ladybug: while turning, the head and legs follow the same frame as the shell (no face-only motion)', () => {
  for (const psi of [0, 0.5, 1.0, 1.4, Math.PI / 2]) {
    const { ell } = drawLog(psi, 0, 0);
    for (const e of ell) assert.ok(Number.isFinite(e[0]) && Number.isFinite(e[1]) && e[2] >= 0 && e[3] >= 0, `finite, non-negative radii at psi=${psi}`);
  }
  const side = drawLog(0, 0, 0).ell.find(a => a[2] >= 3 && a[2] <= 3.6)![0], head = drawLog(Math.PI / 2, 0, 0).ell.find(a => a[2] >= 3 && a[2] <= 3.6)![0];
  assert.ok(Math.abs(head - 100) < Math.abs(side - 100), 'head swings in to the body axis with the body');
});

// ---- falling off a ceiling: only while walking on one, rarely; then onto its back, struggling, righting itself ----
for (const sp of [CATERPILLAR, SNAIL, LADYBUG]) test(`ceiling: ${sp.id} walks on ceilings, sometimes drops, lies on its back, struggles and rights itself`, () => {
  assert.ok(sp.tumble, 'has a tumble style');
  let ceilWalk = 0, walkAll = 0, falls = 0, righted = 0, maxJump = 0; const lens: number[] = [];
  for (const sd of [3, 7, 11, 19]) {
    const R = sp.radii[0];
    const e = world(); e.plats.length = 0; e.byId.clear(); e.graph = new Map(); e.texts = []; e.edgeOnly = true; e.avoid = [];
    e.frame = { id: -7, kind: 'frame', solid: false, backOK: false, el: null, x: R, y: R, w: 900 - 2 * R, h: 900 - 2 * R }; e.byId.set(-7, e.frame); e.rnd = seeded(sd + 1);
    const c = new Creature(sp, 1, 1, seeded(sd)); c.start('wait', 0.3);
    let prevAct = c.act, prevNy = c.head.ny, prevAbove = c.act === 'walk', tStart = 0, pb: { x: number; y: number }[] | null = null;
    for (let i = 0; i < 40 * 60 * 30; i++) {
      c.update(1 / 30, e);
      if (c.act === 'walk' && c.mode === 'surface') { walkAll++; if (c.head.ny > 0.7) ceilWalk++; }
      if (c.act === 'drop' && prevAct !== 'drop') { falls++; assert.ok(prevAbove && prevNy > 0.7, 'it only falls while walking on a ceiling'); }
      if (c.act === 'tumble' && prevAct !== 'tumble') { tStart = i; assert.equal(c.inv, 1, 'lands on its back'); assert.ok(c.head.ny < -0.7, 'on the floor'); }
      if (prevAct === 'tumble' && c.act !== 'tumble') { righted++; lens.push((i - tStart) / 30); assert.equal(c.inv, 0, 'upright again'); assert.equal(c.rock, 0); }
      if (c.act === 'tumble') assert.ok(c.speed === 0 && c.mode === 'surface', 'stays put while struggling');
      const sg = layout(c);
      if (c.act === 'tumble' && prevAct === 'drop' && pb) for (let k = 0; k < sg.length; k++) maxJump = Math.max(maxJump, Math.hypot(sg[k].x - pb[k].x, sg[k].y - pb[k].y));
      if (c.act === 'drop') pb = sg.map(q => ({ x: q.x, y: q.y })); else if (c.act !== 'tumble') pb = null;
      prevAbove = c.act === 'walk' && c.mode === 'surface'; prevNy = c.head.ny; prevAct = c.act;
    }
  }
  console.log(`ceiling ${sp.id}: ${(100 * ceilWalk / walkAll).toFixed(1)}% of walking, ${falls} falls in 160 min, struggles ${lens.map(l => l.toFixed(1)).join(',')}`);
  assert.ok(ceilWalk / walkAll > 0.08, `walks on ceilings often enough (${(100 * ceilWalk / walkAll).toFixed(1)}% of walking)`);
  assert.ok(falls >= 1 && falls <= 40 * 4, `it falls now and then, not constantly (${falls} falls in 160 minutes)`);
  assert.equal(righted, falls, 'every fall ends with it back on its feet');
  for (const l of lens) assert.ok(l >= sp.tumble!.time[0] && l <= sp.tumble!.time[1] + 1.2, `struggle time fits the animal (${l}s)`);
  assert.ok(maxJump < 900 / 30 + 14, `landing is continuous: no more than one frame of free fall plus a little (${maxJump})`);
});
test('ladybug upside down: legs wave in the air; mirrored lifts keep the body off the ground', () => {
  const ell: number[][] = [], lines: number[][] = []; let px = 0, py = 0;
  const mk = (inv: number, phase = 1) => { lines.length = 0; const segs = LADYBUG.radii.map((r, i) => ({ x: 100 + i * 4.4, y: 100, nx: 0, ny: -1, tx: 1, ty: 0, r, lift: 0, pen: 0, gx: 100, gy: 104 }));
    const ctx: any = new Proxy({}, { get: (_, k) => k === 'moveTo' ? (x: number, y: number) => { px = x; py = y; } : k === 'lineTo' ? (x: number, y: number) => { lines.push([px, py, x, y]); } : () => {}, set: () => true });
    LADYBUG.draw(ctx, segs as any, { phase, walk: 1, eating: 0, eye: 1, look: { x: 0, y: 0 }, ant: [0, 0], inv } as any, LADYBUG.palettes[0], 1); return lines.map(l => l.slice()); };
  void ell;
  const reach = (ls: number[][]) => Math.max(...ls.slice(0, 6).map(l => Math.abs(l[2] - l[0])));   // the six legs are the first six strokes
  let ru = 0, rb = 0; for (let ph = 0; ph < 6.3; ph += 0.35) { ru = Math.max(ru, reach(mk(0, ph))); rb = Math.max(rb, reach(mk(1, ph))); }
  assert.ok(rb > ru, `wider leg swings when it is on its back (${rb} vs ${ru})`);
});

// ---- gravity: hops only on a floor; on a wall or a ceiling nothing leaves the surface upward; a fall is straight down onto a floor ----
function edgeWorld(sp: typeof CATERPILLAR) {
  const R = sp.radii[0];
  const e = world(); e.plats.length = 0; e.byId.clear(); e.graph = new Map(); e.texts = []; e.edgeOnly = true; e.avoid = [];
  e.frame = { id: -7, kind: 'frame', solid: false, backOK: false, el: null, x: R, y: R, w: 900 - 2 * R, h: 900 - 2 * R }; e.byId.set(-7, e.frame);
  return e;
}
for (const sp of [CATERPILLAR, SNAIL, LADYBUG]) test(`gravity: ${sp.id} never lifts off a surface (no hop, any surface), 30 min page + 30 min window edge`, () => {
  let touch = 0, frames = 0;
  for (const mode of ['page', 'edge']) for (const sd of [3, 7]) {
    const e = mode === 'page' ? world(PAID_CAPS) : edgeWorld(sp); e.rnd = seeded(sd + 1);
    const c = new Creature(sp, 1, 1, seeded(sd)); if (mode === 'edge') c.start('wait', 0.3); else assert.ok(c.descend(e));
    for (let i = 0; i < 30 * 60 * 30; i++) {
      c.update(1 / 30, e); if (mode === 'page' && c.act === 'wait' && c.actT > 2) c.descend(e);
      assert.equal(c.hop, 0, `no whole-body hop (${c.act})`);
      if (c.mode !== 'surface' || c.alpha < 0.99 || c.act === 'tumble' || ['hide', 'hidden', 'peek', 'emerge'].includes(c.act) || i % 3) continue;
      frames++;
      // some part of the body is always on the surface it stands on (its underside, whatever it does)
      const sg = layout(c); let gap = 1e9; for (const s of sg) gap = Math.min(gap, (s.x - s.gx) * s.nx + (s.y - s.gy) * s.ny - s.r);
      if (gap <= 1.0 * sp.radii[0]) touch++;
      if (sp.rigid) { const f = frameOf(sg, 1); assert.ok(Math.hypot(f.x - sg[2].gx, f.y - sg[2].gy) < 1e-9, 'a hard body rides on the surface itself'); }
    }
  }
  assert.equal(touch, frames, 'the body never floats clear of the surface');
});
test('gravity: every greeting, on a floor, a wall and a ceiling, keeps the underside on the surface (joy is a pulse, not a float)', () => {
  const kinds = ['nod', 'wave', 'stretch', 'bounce', 'ball', 'wiggle', 'sway', 'rear', 'inch', 'lookaround', 'sniff'];
  for (const sp of [CATERPILLAR, SNAIL, LADYBUG]) {
    const e = edgeWorld(sp), c = new Creature(sp, 1, 1, seeded(5)); e.rnd = seeded(6); c.start('wait', 0.3);
    const seen = { floor: 0, ceil: 0, wall: 0 };
    for (let i = 0; i < 40 * 60 * 30 && (!seen.floor || !seen.ceil || !seen.wall); i++) {
      c.update(1 / 30, e);
      if (c.act !== 'walk' || c.mode !== 'surface') continue;
      const where = c.head.ny < -0.9 ? 'floor' : c.head.ny > 0.9 ? 'ceil' : Math.abs(c.head.ny) < 0.1 ? 'wall' : '';
      if (!where || (seen as any)[where]) continue; (seen as any)[where]++;
      for (const kind of kinds) {
        c.goalS = null; c.start('greet', 2.5, { kind });
        for (let k = 0; k < 75; k++) {
          c.update(1 / 30, e); assert.equal(c.hop, 0, `${sp.id} ${kind} on a ${where}: no hop`);
          const sg = layout(c); let gap = 1e9; for (const s of sg) gap = Math.min(gap, (s.x - s.gx) * s.nx + (s.y - s.gy) * s.ny - s.r);
          assert.ok(gap <= 1.0 * sp.radii[0], `${sp.id} ${kind} on a ${where}: floats (${gap.toFixed(1)})`);
          if (c.act !== 'greet') break;
        }
      }
    }
    assert.ok(seen.floor && seen.ceil && seen.wall, `${sp.id}: met a floor, a wall and a ceiling`);
  }
});
test('gravity: a fall is straight down (no sideways speed) and ends on a floor', () => {
  for (const sp of [CATERPILLAR, SNAIL, LADYBUG]) {
    const e = edgeWorld(sp); e.rnd = seeded(9); const c = new Creature(sp, 1, 1, seeded(3)); c.start('wait', 0.3);
    let falls = 0, px = 0, py = 0, was = false;
    for (let i = 0; i < 60 * 60 * 30 && falls < 3; i++) {
      c.update(1 / 30, e);
      if (c.act === 'drop') { if (was) { assert.ok(Math.abs(c.head.x - px) < 1e-9, 'no sideways motion in a fall'); assert.ok(c.head.y >= py - 1e-9, 'only downward'); } px = c.head.x; py = c.head.y; was = true; }
      else if (was) { was = false; falls++; assert.ok(c.onFloor() || c.act === 'wait', `${sp.id}: lands on a floor (${c.act}, ny=${c.head.ny})`); }
    }
    assert.ok(falls > 0, `${sp.id}: fell at least once`);
  }
});
test('gravity: no reaching up across a gap from a wall or a ceiling (a short step up from a floor is fine)', () => {
  const c = new Creature(CATERPILLAR, 1, 1, seeded(1));
  const A = P(1, 100, 100, 200, 100), B = P(2, 100, 20, 200, 60);   // B lies above A
  const at = (p: Platform, x: number, y: number) => sOf(p, x, y);
  const mk = (from: Platform, fs: number, to: Platform, ts: number, type: 'bridge' | 'drop' = 'bridge') => ({ type, from, fs, to, ts, len: 20 } as any);
  assert.equal(c.leavesUpward(mk(A, at(A, 150, 100), B, at(B, 150, 80))), false, 'from a floor: a step up is allowed');
  assert.equal(c.leavesUpward(mk(A, at(A, 150, 200), B, at(B, 150, 80))), true, 'from a ceiling: never up');
  assert.equal(c.leavesUpward(mk(A, at(A, 100, 150), B, at(B, 150, 80))), true, 'from a wall: never up');
  assert.equal(c.leavesUpward(mk(B, at(B, 150, 80), A, at(A, 150, 100))), false, 'going down is fine');
  assert.equal(c.leavesUpward(mk(A, at(A, 150, 200), B, at(B, 150, 80), 'drop')), false, 'a drop is a fall, handled on its own');
});

// ---- clicks: only the body itself counts ----
test('click: only a point on the drawn body hits; the space around it and far away do not (every animal)', () => {
  for (const sp of [CATERPILLAR, SNAIL, LADYBUG]) {
    const e = edgeWorld(sp), c = new Creature(sp, 1, 1, seeded(5)); e.rnd = seeded(6); c.start('wait', 0.3);
    for (let i = 0; i < 300; i++) c.update(1 / 30, e);
    c.alpha = 1; const sg = layout(c), m = sg[Math.floor(sg.length / 2)];
    assert.ok(hitCreature(c, sg, m.x, m.y), `${sp.id}: the middle of the body is a hit`);
    assert.ok(hitCreature(c, sg, sg[0].x, sg[0].y) || sp === LADYBUG, `${sp.id}: the head end is a hit`);
    for (const d of [40, 90, 300]) for (const a of [0, 1.1, 2.2, 3.3, 4.4, 5.5]) assert.ok(!hitCreature(c, sg, m.x + Math.cos(a) * d, m.y + Math.sin(a) * d), `${sp.id}: ${d}px away is not a hit`);
    // a few px outside the outline (not 10): outside the furthest body point in every direction is no hit
    let far = 0; for (const g of sg) far = Math.max(far, Math.hypot(g.x - m.x, g.y - m.y) + g.r);
    assert.ok(!hitCreature(c, sg, m.x + far + 12 * sp.radii[0] / 5, m.y), `${sp.id}: beyond the body`);
  }
  const R = LADYBUG.radii;
  const lg = R.map((r, i) => ({ x: 100 + i * 4.4, y: 100, nx: 0, ny: -1, tx: 1, ty: 0, r, lift: 0, pen: 0, gx: 100, gy: 104 })) as any;
  const c = new Creature(LADYBUG, 1, 1, seeded(1)); c.alpha = 1;
  assert.ok(hitCreature(c, lg, 100, 104 - 9), 'inside the dome');
  assert.ok(!hitCreature(c, lg, 100, 104 - 19), 'above the dome');
  assert.ok(!hitCreature(c, lg, 100 + 18, 104 - 3), 'beside the dome, past the head');
  assert.ok(!hitCreature(c, lg, 100, 104 + 3), 'below the feet line');
  assert.ok(hitCreature(c, lg, 100 + 13.5, 104 - 4.4), 'on the head peeking out in front');
});
test('click: on a ceiling the click sometimes makes it let go and drop; on a floor it never does; a miss does nothing', () => {
  for (const sp of [CATERPILLAR, SNAIL, LADYBUG]) {
    const e = edgeWorld(sp); let fell = 0, tries = 0, floorFell = 0;
    for (let sd = 1; sd <= 12; sd++) {
      const c = new Creature(sp, 1, 1, seeded(sd)); e.rnd = seeded(sd + 40); c.start('wait', 0.3);
      for (let i = 0; i < 40 * 60 * 30 && !(c.mode === 'surface' && c.act === 'walk' && c.head.ny > 0.99 && c.head.x > 100 && c.head.x < 800); i++) c.update(1 / 30, e);
      assert.ok(c.head.ny > 0.99, 'found a ceiling');
      c.greet(c.head.x, c.head.y, true, seeded(sd * 7), e); tries++; if (c.act === 'drop' && c.data.tumble) fell++;
      const c2 = new Creature(sp, 1, 1, seeded(sd)); for (let i = 0; i < 40 * 60 * 30 && !(c2.mode === 'surface' && c2.act === 'walk' && c2.head.ny < -0.9); i++) c2.update(1 / 30, e);
      for (let k = 0; k < 10; k++) { c2.greet(c2.head.x, c2.head.y, true, seeded(sd * 11 + k), e); if (c2.act === 'drop') floorFell++; c2.start('walk', 5); }
    }
    assert.ok(fell >= 2 && fell < tries, `${sp.id}: ${fell}/${tries} clicks on a ceiling dropped it (some, not all)`);
    assert.equal(floorFell, 0, 'no drop from a floor');
  }
});
