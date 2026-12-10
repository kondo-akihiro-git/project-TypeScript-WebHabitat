import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Creature } from '../src/creature/creature';
import { PAID_CAPS, FREE_CAPS } from '../src/shared/types';

const mk = (): any => ({ plats: [
  { id: 1, x: 0, y: 100, w: 400, h: 120, kind: 'card', solid: true },
  { id: 2, x: 0, y: 240, w: 400, h: 120, kind: 'card', solid: true },
  { id: 3, x: 0, y: 380, w: 300, h: 100, kind: 'card', solid: false }], avoid: [], docW: 800, docH: 900, view: { x: 0, y: 0, w: 800, h: 600 }, mouse: null, caps: PAID_CAPS, weights: { hide: 1, sleep: 1, inspect: 1, walk: 1 }, claimed: new Set(), rnd: Math.random });

for (const caps of [PAID_CAPS, FREE_CAPS]) test(`creature simulation is stable for 30 simulated minutes (${caps.paid ? 'paid' : 'free'})`, () => {
  const env = mk(); env.caps = caps; const c = new Creature(1, Math.random);
  c.respawn(env, env.view); c.alpha = 1;
  const seen = new Set<string>();
  for (let i = 0; i < 30 * 60 * 30; i++) {
    env.claimed.clear(); if (c.surf) env.claimed.add(c.surf.p.id);
    c.update(1 / 30, env); seen.add(c.act);
    assert.ok(Number.isFinite(c.head.x) && Number.isFinite(c.head.y), `NaN at ${i} in ${c.act}`);
    if (c.alpha <= 0) c.respawn(env, env.view);
    if (c.head.y > 2000 || c.head.x < -500 || c.head.x > 1500) assert.fail(`escaped: ${c.head.x},${c.head.y}`);
    assert.ok(c.path.length < 400);
  }
  for (const a of ['idle', 'walk', 'sleep', 'curl', 'turn']) assert.ok(seen.has(a), 'never entered ' + a);
  if (caps.paid) for (const a of ['hide', 'peek', 'inspect', 'stretch']) assert.ok(seen.has(a), 'never entered ' + a);
  else for (const a of ['hide', 'peek', 'inspect']) assert.ok(!seen.has(a), 'free tier entered ' + a);
});
