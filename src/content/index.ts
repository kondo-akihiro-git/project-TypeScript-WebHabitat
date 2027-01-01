import { t } from '../shared/i18n';
import { Creature, type Env, type Food } from '../creature/creature';
import { layout, wantsBack, drawCreature, drawFood, hitCreature } from '../renderer/render';
import { scan } from '../world/terrain';
import { buildGraph, type Graph } from '../world/graph';
import { pickProfile, type Profile } from '../world/profiles';
import { perimPoint } from '../world/geom';
import { speciesById } from '../species';
import { DEFAULT_SETTINGS, FREE_CAPS, PAID_CAPS, SIZE_SCALE, effective, type Caps, type Platform, type Rect, type Settings } from '../shared/types';

declare const __TEST__: boolean;
const hasChrome = typeof chrome !== 'undefined' && !!chrome.storage?.local;

(async function main() {
  const W = window as any;
  if (W.__webHabitatLoaded || window !== window.top || !document.documentElement || document.contentType !== 'text/html') return;
  W.__webHabitatLoaded = true;

  let uiText = '';   // the "too much food" line in the language chosen in the popup (the popup stores it; empty = browser language)
  let settings: Settings = { ...DEFAULT_SETTINGS }; let caps: Caps = FREE_CAPS;
  if (hasChrome) {
    const st = await chrome.storage.local.get(['settings', 'entitlement', 'ui']); uiText = st.ui?.foodWarn || '';
    settings = { ...DEFAULT_SETTINGS, ...(st.settings || {}) }; caps = st.entitlement?.valid ? PAID_CAPS : FREE_CAPS;
  }
  if (__TEST__) caps = document.documentElement.dataset.whFree ? FREE_CAPS : PAID_CAPS;
  let eff = effective(settings, caps);

  // two layers: front (above the page) and back (below page content, above the page background) for "behind text"
  const mkHost = (z: string) => {
    const host = document.createElement('wh-habitat');
    host.style.cssText = `all:initial;position:fixed;inset:0;z-index:${z};pointer-events:none;contain:strict;display:block;`;
    const root = host.attachShadow({ mode: 'closed' });
    const st = document.createElement('style'); st.textContent = ':host{pointer-events:none}@media print{:host{display:none!important}}canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}';
    const cv = document.createElement('canvas'); root.append(st, cv);
    return { host, root, cv, ctx: cv.getContext('2d')!, dirty: [] as number[][] };
  };
  const front = mkHost('2147483646'), back = mkHost('-2147483647');

  let running = false, raf = 0, last = 0, acc = 0, dpr = 1, VW = 0, VH = 0, errors = 0;
  let profile: Profile = pickProfile(location, document, caps.profiles);
  let lastScanPlats: Platform[] = [], plats: Platform[] = [], texts: Platform[] = [], avoid: Rect[] = [], byId = new Map<number, Platform>(), graph: Graph = new Map(), scanMs = 0;
  let prevRects = new Map<number, Rect>();
  const creatures: Creature[] = [];
  const lastSegs = new Map<Creature, { x: number; y: number; r: number }[]>();
  let foods: Food[] = [], foodSeq = 0;
  const MAX_FOOD = 5;
  let mouse = { x: -999, y: -999, speed: 0, t: 0 };
  let lastCtx = { x: -1, y: -1 };
  let seed = (Math.random() * 1e9) | 0;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let resizingUntil = 0;
  const frameTimes: number[] = [], logicTimes: number[] = [];
  let logicMs = 0;

  const species = () => speciesById(eff.species);
  // phones: the page is seen whole on a small screen, so the creature is a touch bigger there
  const phone = () => matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, screen.width || innerWidth) < 700;
  const scale = () => (SIZE_SCALE[eff.size] ?? 1) * (phone() ? 1.15 : 1);
  let frameP: Platform | null = null;
  function updateFrame() {
    const R = creatures[0]?.R ?? species().radii[0] * scale();
    const M = R * 1.25;   // a little more than the body radius, so feet and shells are not cut off at the window edge
    const nu: Platform = { id: -7, kind: 'frame', solid: false, backOK: false, el: null, x: scrollX + M, y: scrollY + M, w: Math.max(10, innerWidth - 2 * M), h: Math.max(10, innerHeight - 2 * M) };
    const old = frameP;
    if (old && Math.abs(old.x - nu.x) < 0.01 && Math.abs(old.y - nu.y) < 0.01 && Math.abs(old.w - nu.w) < 0.01 && Math.abs(old.h - nu.h) < 0.01) return;
    frameP = nu; byId.set(nu.id, nu);
    if (old) for (const fd of foods) if (fd.landed?.p.id === nu.id) { fd.x += nu.x - old.x; fd.y += nu.y - old.y; fd.landed.p = nu; }
    if (old) for (const c of creatures) c.frameChanged(old, nu);
  }
  const palette = () => { const sp = species(); return sp.palettes.find(p => p.id === eff.palette && (!p.premium || caps.customize)) ?? sp.palettes[0]; };
  const view = (): Rect => ({ x: scrollX, y: scrollY, w: innerWidth, h: innerHeight });
  const docSize = () => ({ w: Math.max(document.documentElement.scrollWidth, innerWidth), h: Math.max(document.documentElement.scrollHeight, innerHeight) });

  function env(): Env {
    const claimed = new Set<number>(); for (const c of creatures) if (c.surf) claimed.add(c.surf.p.id);
    const d = docSize();
    return {
      plats, texts, byId, graph, avoid, docW: d.w, docH: d.h, view: view(),
      mouse: mouse.t > performance.now() - 500 ? { x: mouse.x + scrollX, y: mouse.y + scrollY, speed: mouse.speed } : null,
      caps, weights: profile.weights, claimed, rnd, textLayer: eff.textLayer, foods, resizing: performance.now() < resizingUntil, frame: frameP, edgeOnly: true,
    };
  }

  function rescan() {
    prevRects = new Map(plats.map(p => [p.id, { x: p.x, y: p.y, w: p.w, h: p.h }]));
    const r = scan(profile, document, [front.host, back.host], document.activeElement);
    // the creature lives on the window's edges only: page surfaces are not used (the scan is kept for the interaction zones it must keep clear of)
    lastScanPlats = r.plats; texts = []; plats = []; avoid = r.avoid; scanMs = r.ms; byId = new Map(plats.map(p => [p.id, p])); if (frameP) byId.set(frameP.id, frameP);
    const reach = Math.max(14, (creatures[0]?.bodyLen ?? 60 * scale()) * 0.9);
    graph = buildGraph(plats, avoid, reach);
    const e = env();
    for (const c of creatures) c.rebind(e, prevRects);
    for (const fd of foods) if (fd.landed) { const np = byId.get(fd.landed.p.id); if (np) { fd.x += np.x - fd.landed.p.x; fd.y += np.y - fd.landed.p.y; fd.landed.p = np; } else fd.landed = null; }
    population();
  }
  function population() {
    const want = caps.multi ? profile.maxCreatures(lastScanPlats) : 1;
    while (creatures.length < want) {
      const c = new Creature(species(), scale(), creatures.length + 1, rnd);
      c.start('wait', 0.4 + creatures.length * 2.5); creatures.push(c);
    }
    while (creatures.length > want) creatures.pop();
  }
  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1); VW = innerWidth; VH = innerHeight;
    for (const L of [front, back]) { L.cv.width = Math.max(1, Math.floor(VW * dpr)); L.cv.height = Math.max(1, Math.floor(VH * dpr)); }
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const dt = (now - last) / 1000; last = now; acc += dt;
    if (acc < 1 / 30) return;
    const real = Math.min(acc, 1), step = Math.min(acc, 0.1); acc = 0;   // real = wall-clock time since the last processed frame
    const t0 = performance.now();
    try {
      clearLayers();
      if (document.fullscreenElement) return;
      updateFrame();
      const e = env();
      mouse.speed *= 0.85;
      stepFoods(step, e);
      paintAll(e, reduced ? step * 0.5 : step, real);
    } catch (err) {
      errors++; if (__TEST__) (W.__whErrors ??= []).push(String((err as any)?.stack || err).slice(0, 300));
      if (errors > 20) stop();          // never keep failing inside someone's page
    }
    if (__TEST__) { frameTimes.push(performance.now() - t0); logicTimes.push(logicMs); logicMs = 0; if (frameTimes.length > 300) { frameTimes.shift(); logicTimes.shift(); } }
  }
  /** Clear only what was drawn last frame. */
  function clearLayers() { for (const L of [front, back]) { L.ctx.setTransform(dpr, 0, 0, dpr, 0, 0); for (const [x, y, w, h] of L.dirty) L.ctx.clearRect(x, y, w, h); L.dirty = []; } }
  /** Advance (step > 0) and draw every creature. With step 0 it only redraws, e.g. right after a resize wiped the canvas. */
  function paintAll(e: Env, step: number, real: number) {
    {
      const v = e.view;
      for (const c of creatures) {
        const tl = performance.now();
        c.update(step, e);
        const h = c.head;
        const on = h.x > v.x - 40 && h.x < v.x + v.w + 40 && h.y > v.y - 60 && h.y < v.y + v.h + 60;
        if (!on && c.act !== 'drop' && c.act !== 'wait') { c.offscreen += real; if (step > 0 && c.offscreen > 1.5) { c.offscreen = 0; c.descend(e) || c.start('wait', 1.2); } } else c.offscreen = 0;
        if (!on && c.act !== 'drop') continue;
        const segs = layout(c); lastSegs.set(c, segs);
        if (__TEST__) logicMs += performance.now() - tl;
        const L = wantsBack(c, segs, eff.textLayer) ? back : front;
        if (__TEST__) (c as any).canvas = L === back ? 'back' : 'front';
        if (c.id === 1) for (const fd of foods) { drawFood(front.ctx, c, fd, scrollX, scrollY); const m = 20 * c.scale; front.dirty.push([fd.x - scrollX - m, fd.y - scrollY - m, 2 * m, 2 * m]); }
        drawCreature(L.ctx, c, segs, palette(), scrollX, scrollY);
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (const g of segs) { x0 = Math.min(x0, g.x); y0 = Math.min(y0, g.y); x1 = Math.max(x1, g.x); y1 = Math.max(y1, g.y); }
        if (c.silk) { x0 = Math.min(x0, c.silk.x); y0 = Math.min(y0, c.silk.y); x1 = Math.max(x1, c.silk.x); y1 = Math.max(y1, c.silk.y); }
        const m = 16 * c.scale + 4;
        L.dirty.push([x0 - scrollX - m, y0 - scrollY - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m]);
      }
    }
  }

  function stepFoods(dt: number, e: Env) {
    for (const fd of foods) stepOne(fd, dt, e);
    foods = foods.filter(fd => !fd.gone);
  }
  function stepOne(food: Food, dt: number, e: Env) {
    if (!food.landed) {
      // a leaf: slow, swaying side to side and tilting with the sway, never straight down
      // light foods (leaf, clover, flower) drift; heavy ones (berry, apple) drop almost straight
      const light = (food.kind ?? 0) < 2 || food.kind === 3, R0 = creatures[0]?.R ?? 6;
      const py = food.y; food.vy = Math.min(light ? 120 : 230, food.vy + (light ? 140 : 420) * dt); food.y += food.vy * dt;
      food.ph = (food.ph ?? 0) + dt * 2.4; const vx = light ? Math.cos(food.ph) * 70 + 8 : Math.cos(food.ph) * 14; food.x += vx * dt; food.rot = Math.cos(food.ph) * (light ? 0.9 : 0.15);
      // all the way to the window edges (the frame is the body's centre line, inset by R)
      { const fr0 = e.frame; if (fr0) food.x = Math.min(fr0.x + fr0.w + R0 - 4, Math.max(fr0.x - R0 + 4, food.x)); }
      for (const p of e.plats) {
        if (py > p.y + 0.5 || food.y < p.y || food.x < p.x + 2 || food.x > p.x + p.w - 2) continue;
        food.y = p.y; food.landed = { p, s: food.x - p.x }; break;
      }
      const fr = e.frame;
      // the frame is the body's centre line; the leaf comes to rest on the ground itself, level with the feet
      const gy = fr ? fr.y + fr.h + (creatures[0]?.R ?? 6) * 0.4 : 0;
      if (!food.landed && fr && food.y >= gy && food.x > fr.x - R0 && food.x < fr.x + fr.w + R0) { food.y = gy; food.landed = { p: fr, s: fr.w + fr.h + (fr.x + fr.w - Math.min(fr.x + fr.w, Math.max(fr.x, food.x))) }; }
      if (!food.landed && (food.y > e.docH || food.y > e.view.y + e.view.h + 200)) food.gone = true;
    } else if (food.left <= 0 || performance.now() - food.born > 180000) food.gone = true;
    else if (food.landed.p.kind === 'frame' && e.frame) {
      // resting on the window floor: gravity keeps it there when the window is resized or zoomed
      const fr = e.frame, R0 = creatures[0]?.R ?? 6;
      food.x = Math.min(fr.x + fr.w + R0 - 4, Math.max(fr.x - R0 + 4, food.x)); food.y = fr.y + fr.h + R0 * 0.4;
      food.landed = { p: fr, s: fr.w + fr.h + (fr.x + fr.w - Math.min(fr.x + fr.w, Math.max(fr.x, food.x))) };
    }
  }
  function feed(clientX?: number, clientY?: number) {
    const c = creatures[0];
    if (foods.length >= MAX_FOOD) { warnTooMuch(); return; }
    const x = clientX !== undefined && clientX >= 0 ? clientX + scrollX : (c && c.alpha > 0 ? c.head.x + (rnd() < 0.5 ? -1 : 1) * (60 + rnd() * 140) : scrollX + innerWidth / 2 + (rnd() - 0.5) * 200);
    const y = clientY !== undefined && clientY >= 0 ? clientY + scrollY : scrollY + 10;
    foods.push({ x, y, vy: 0, landed: null, left: 1, born: performance.now(), id: ++foodSeq, ph: rnd() * 6.28, rot: 0, kind: Math.floor(rnd() * 5) });
  }
  /** More than five foods at once is too many: say so (a small notice at the bottom of the window) and do not add another. */
  let warnT = 0;
  function warnTooMuch() {
    if (performance.now() - warnT < 1500) return; warnT = performance.now();
    const d = document.createElement('div'); d.textContent = uiText || t('foodWarn', 'Too much food! (up to 5 at a time)');
    d.style.cssText = 'position:absolute;left:50%;bottom:24px;transform:translateX(-50%);background:#33432b;color:#fff;font:600 13px/1.4 system-ui,sans-serif;padding:8px 14px;border-radius:999px;box-shadow:0 2px 10px #0003;pointer-events:none;opacity:0;transition:opacity .25s';
    front.root.append(d); requestAnimationFrame(() => { d.style.opacity = '1'; });
    setTimeout(() => { d.style.opacity = '0'; setTimeout(() => d.remove(), 300); }, 2400);
  }

  function startLoop() { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
  function stopLoop() { running = false; cancelAnimationFrame(raf); }

  let timer = 0, lastScan = 0, lastScanY = 0;
  // throttle, not debounce: pages that change all the time must still get rescanned
  let due = 0;
  const schedule = (delay = 350) => {
    const at = performance.now() + delay;
    if (timer && due <= at) return;
    clearTimeout(timer); due = at;
    timer = window.setTimeout(() => { timer = 0; lastScan = performance.now(); lastScanY = scrollY; rescan(); }, delay);
  };
  // some sites (whole-document hydration) throw away nodes they did not render: put ours back, a limited number of times
  let reattached = 0;
  const reattach = () => {
    if (!running && !document.hidden) return;
    if (front.host.isConnected && back.host.isConnected) return;
    if (++reattached > 30) { stop(); return; }
    document.documentElement.append(front.host, back.host); schedule(200);
  };
  const mo = new MutationObserver(muts => {
    if (!front.host.isConnected || !back.host.isConnected) reattach();
    if (muts.every(m => m.target === front.host || m.target === back.host)) return; schedule(450);
  });
  const ro = new ResizeObserver(() => schedule(250));
  const onMouse = (e: MouseEvent) => {
    const now = performance.now(), dt = Math.max(8, now - mouse.t);
    mouse.speed = Math.max(mouse.speed, Math.hypot(e.clientX - mouse.x, e.clientY - mouse.y) / dt * 1000);
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.t = now;
  };
  const onCtx = (e: MouseEvent) => { lastCtx = { x: e.clientX, y: e.clientY }; };
  // on phones a tap right next to it makes it flinch (the tap itself still goes to the page)
  const bodyAt = (c: Creature, x: number, y: number) => { const sg = lastSegs.get(c); return !!sg && hitCreature(c, sg as any, x, y); };
  const onDown = (e: PointerEvent) => { if (e.pointerType !== 'mouse' && creatures.some(c => bodyAt(c, e.clientX + scrollX, e.clientY + scrollY))) { mouse = { x: e.clientX, y: e.clientY, speed: 1500, t: performance.now() }; } };   // only a tap ON the body makes it flinch
  // a click on the creature itself belongs to the creature: the page underneath does not get it
  const onCreatureHit = (e: MouseEvent | PointerEvent) => {
    const x = e.clientX + scrollX, y = e.clientY + scrollY;
    for (const c of creatures) {
      if (bodyAt(c, x, y)) { e.stopImmediatePropagation(); e.stopPropagation(); if (e.cancelable) e.preventDefault(); return; }
    }
  };
  const HIT_EVENTS = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'auxclick'] as const;
  const onClick = (e: MouseEvent) => {
    const x = e.clientX + scrollX, y = e.clientY + scrollY;
    const e0 = env();
    // only a click ON the creature's body gets an answer; the space around it and the rest of the page do not
    for (const c of creatures) if (bodyAt(c, x, y)) c.greet(x, y, true, rnd, e0);
  };
  const onVis = () => { if (document.hidden) stopLoop(); else startLoop(); };
  const onResize = () => {
    resize(); resizingUntil = performance.now() + 300; schedule(120);
    // resizing a canvas wipes it: put the creature straight back in the same task, so it never blinks out while zooming
    try { if (running && !document.fullscreenElement) { clearLayers(); updateFrame(); paintAll(env(), 0, 0); } } catch { /* next frame will redraw */ }
  };
  const onScroll = () => { if (Math.abs(scrollY - lastScanY) > innerHeight * 0.6 && performance.now() - lastScan > 400) schedule(150); };
  const onFocus = () => schedule(80);
  const onMsg = (m: any) => { if (m?.type === 'wh-feed') feed(m.atCursor ? lastCtx.x : undefined, m.atCursor ? lastCtx.y : undefined); };

  function allowed() { return settings.enabled; }
  function start() {
    document.documentElement.append(front.host, back.host); resize(); rescan();
    mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open'] });
    ro.observe(document.documentElement); if (document.body) ro.observe(document.body);
    addEventListener('mousemove', onMouse, { passive: true, capture: true });
    addEventListener('contextmenu', onCtx, { passive: true, capture: true });
    addEventListener('pointerdown', onDown, { passive: true, capture: true });
    addEventListener('click', onClick, { passive: true, capture: true });
    for (const t of HIT_EVENTS) addEventListener(t, onCreatureHit as EventListener, { capture: true });
    addEventListener('resize', onResize); addEventListener('scroll', onScroll, { passive: true });
    addEventListener('focusin', onFocus); addEventListener('focusout', onFocus);
    document.addEventListener('visibilitychange', onVis);
    if (hasChrome) chrome.runtime.onMessage.addListener(onMsg);
    if (!document.hidden) startLoop();
  }
  function stop() {
    stopLoop(); mo.disconnect(); ro.disconnect(); clearTimeout(timer);
    removeEventListener('mousemove', onMouse, true); removeEventListener('contextmenu', onCtx, true); removeEventListener('pointerdown', onDown, true); removeEventListener('click', onClick, true); for (const t of HIT_EVENTS) removeEventListener(t, onCreatureHit as EventListener, true);
    removeEventListener('resize', onResize); removeEventListener('scroll', onScroll);
    removeEventListener('focusin', onFocus); removeEventListener('focusout', onFocus);
    document.removeEventListener('visibilitychange', onVis);
    if (hasChrome) chrome.runtime.onMessage.removeListener(onMsg);
    front.host.remove(); back.host.remove(); creatures.length = 0; W.__webHabitatLoaded = false;
  }
  if (hasChrome) {
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area !== 'local') return;
      if (ch.ui) uiText = ch.ui.newValue?.foodWarn || '';
      if (ch.settings) settings = { ...DEFAULT_SETTINGS, ...ch.settings.newValue };
      if (ch.entitlement) caps = ch.entitlement.newValue?.valid ? PAID_CAPS : FREE_CAPS;
      if (ch.settings || ch.entitlement) {
        if (!allowed()) { if (running || front.host.isConnected) stop(); return; }
        const prevSize = eff.size; eff = effective(settings, caps); profile = pickProfile(location, document, caps.profiles);
        if (eff.size !== prevSize) for (const c of creatures) c.setScale(scale());
        if (!front.host.isConnected) start(); else rescan();
      }
    });
  }

  // ---- test harness (compiled out of the store build) ----
  if (__TEST__) {
    const d0 = (c: Creature) => layout(c).map(s => [Math.round(s.x - scrollX), Math.round(s.y - scrollY), +s.pen.toFixed(2)]);
    const report = () => {
      const v = view();
      const cs = creatures.map(c => {
        let onReal = null as null | boolean;
        if (c.mode === 'surface' && c.surf?.p.kind === 'frame') onReal = true;   // the window edge itself
        else if (c.mode === 'surface' && c.surf) {
          const p = c.surf.p; const q = perimPoint(p, c.surf.s, c.R);
          const ix = q.x - q.nx * 2 - scrollX, iy = q.y - q.ny * 2 - scrollY;   // a point just inside the surface
          onReal = !!p.el && p.el.isConnected && (ix < 0 || iy < 0 || ix > innerWidth || iy > innerHeight ? true :
            document.elementsFromPoint(ix, iy).some(el => el === p.el || p.el!.contains(el) || el.contains(p.el!)));
        }
        return { act: c.act, mode: c.mode, off: +c.offscreen.toFixed(1), x: Math.round(c.head.x - v.x), y: Math.round(c.head.y - v.y), alpha: +c.alpha.toFixed(2), onReal, kind: c.surf?.p.kind, stat: c.stat, u: +c.u.toFixed(2), layer: c.occluder ? c.occluder.kind : null, canvas: (c as any).canvas, segs: d0(c), blockedBy: avoid.find(a => c.head.x + c.head.nx * c.R > a.x && c.head.x + c.head.nx * c.R < a.x + a.w && c.head.y + c.head.ny * c.R > a.y && c.head.y + c.head.ny * c.R < a.y + a.h) ?? null, avoidWhy: (avoid as any).why };
      });
      const ft = [...frameTimes].sort((a, b) => a - b), lt = [...logicTimes].sort((a, b) => a - b);
      front.host.dataset.whStats = JSON.stringify({ n: creatures.length, plats: plats.length, edges: [...graph.values()].reduce((a, b) => a + b.length, 0), avoid: avoid.length, scanMs: Math.round(scanMs), fp50: ft[ft.length >> 1] ?? 0, fp95: ft[Math.floor(ft.length * 0.95)] ?? 0, lp95: lt[Math.floor(lt.length * 0.95)] ?? 0, errors, errs: W.__whErrors ?? [], cs, food: foods[0] ? { landed: !!foods[0].landed, left: foods[0].left, wow: creatures[0]?.wow ?? 0, y: Math.round(foods[0].y - scrollY) } : null, foods: foods.map(f => ({ landed: !!f.landed, x: Math.round(f.x - scrollX), y: Math.round(f.y - scrollY), left: +f.left.toFixed(2) })), profile: profile.id });
    };
    setInterval(report, 250);
    addEventListener('message', ev => {
      const d = ev.data; if (!d || typeof d !== 'object' || !d.whTest) return;
      if (d.whTest === 'feed') feed(d.x, d.y);
      if (d.whTest === 'ceiling') {   // put the creature walking along the top edge of the window
        const c = creatures[0], fr = frameP; if (c && fr) { c.alpha = 1; c.placeOn(fr, fr.w * 0.5, 1); c.start('walk', 120, { top: 14 * c.scale }); c.goalS = null; }
      }
      if (d.whTest === 'hit') { front.host.dataset.whHit = JSON.stringify(creatures.map(c => bodyAt(c, d.x + scrollX, d.y + scrollY))); }
      if (d.whTest === 'body') { const c = creatures[0], sg = c && lastSegs.get(c); front.host.dataset.whBody = JSON.stringify(sg ? { x: Math.round(c.head.x - scrollX), y: Math.round(c.head.y - scrollY), mid: [Math.round(sg[Math.floor(sg.length / 2)].x - scrollX), Math.round(sg[Math.floor(sg.length / 2)].y - scrollY)], act: c.act, ny: c.head.ny, inv: c.inv } : null); }
      if (d.whTest === 'dump') front.host.dataset.whDump = JSON.stringify({ view: view(), doc: docSize(), plats: plats.map(({ el, ...p }) => p), avoid, edges: [...graph.entries()].map(([k, v]) => [k, v.length]) });
      if (d.whTest === 'hideOn') {
        const p = plats.find(p => p.kind === d.kind && (d.kind !== 'text' || p.backOK) && p.w > 200 && p.y > scrollY + 40 && p.y < scrollY + innerHeight - 100);
        const c = creatures[0]; if (p && c) { c.alpha = 1; c.placeOn(p, p.w * 0.4, 1); c.start('hide', 3.8); }
        front.host.dataset.whHideOn = p ? JSON.stringify({ x: p.x - scrollX, y: p.y - scrollY, w: p.w, h: p.h }) : 'none';
      }
      if (d.whTest === 'layer') { settings.textLayer = d.value; eff = effective(settings, caps); }
      if (d.whTest === 'size') { settings.size = d.value; eff = effective(settings, caps); for (const c of creatures) c.setScale(scale()); }
      if (d.whTest === 'sim') {
        // fast-forward the simulation against this page's real terrain and collect invariants
        const e = env(); const res = { frames: 0, nan: 0, outDoc: 0, inAvoid: 0, offView: 0, jumps: 0, acts: {} as Record<string, number>, stuckMax: 0, respawns: 0, errors: 0, gaps: 0, textCover: 0, coverRun: 0, coverMax: 0, back: 0, turns: 0, moving: 0, onFrame: 0, visible: 0 };
        const t0 = creatures[0]?.stat.turns ?? 0;
        let still = 0, lx = 0, ly = 0;
        const fr0 = frameP;
        for (let i = 0; i < d.seconds * 30; i++) {
          try {
            for (const c of creatures) {
              c.update(1 / 30, e); const h = c.head; res.frames++;
              { const pv = (c as any).__ph; if (pv && (c.act === 'walk' || c.act === 'cross')) { const mx = h.x - pv.x, my = h.y - pv.y; if (Math.hypot(mx, my) > 0.25) { const nk = c.sample(c.spacing * 1.2); if (mx * (h.x - nk.x) + my * (h.y - nk.y) < 0) { res.back++; (res as any).backActs ??= {}; const kk = c.act + '/' + c.mode + '/' + (c.surf?.p.kind ?? '-') + '/prev=' + c.prev + (c.actT < 0.2 ? '/start' : ''); (res as any).backActs[kk] = ((res as any).backActs[kk] ?? 0) + 1; } } } (c as any).__ph = { x: h.x, y: h.y }; }
              res.acts[c.act] = (res.acts[c.act] ?? 0) + 1;
              if (!Number.isFinite(h.x) || !Number.isFinite(h.y)) res.nan++;
              if (h.x < -5 || h.x > e.docW + 5 || h.y < -500 || h.y > e.docH + 50) res.outDoc++;
              if (c.mode === 'surface' && c.surf && c.alpha > 0 && avoid.some(a => h.x + h.nx * c.R > a.x && h.x + h.nx * c.R < a.x + a.w && h.y + h.ny * c.R > a.y && h.y + h.ny * c.R < a.y + a.h)) res.inAvoid++;
              const moved = Math.hypot(h.x - lx, h.y - ly) > 0.5; lx = h.x; ly = h.y;
              still = moved || ['sleep', 'curl', 'hidden', 'idle', 'look', 'inspect', 'wait', 'peek', 'eat', 'stretch', 'startled', 'hide', 'emerge', 'turn'].includes(c.act) ? 0 : still + 1;
              res.stuckMax = Math.max(res.stuckMax, still);
              const on = h.x > e.view.x - 40 && h.x < e.view.x + e.view.w + 40 && h.y > e.view.y - 60 && h.y < e.view.y + e.view.h + 60;
              if (!on && c.act !== 'drop' && c.act !== 'wait') { res.offView++; c.offscreen += 1 / 30; if (c.offscreen > 8) { c.offscreen = 0; c.descend(e) || c.start('wait', 1.2); } } else c.offscreen = 0;
              res.jumps = c.stat.jumps; res.respawns = c.stat.respawns; res.turns = c.stat.turns - t0;
              if (c.alpha > 0.5) {
                res.visible++;
                if (c.act === 'walk' || c.act === 'cross') res.moving++;
                if (c.surf?.p.kind === 'frame') res.onFrame++;
                const sg = layout(c);
                for (let k = 1; k < sg.length; k++) if (Math.hypot(sg[k].x - sg[k - 1].x, sg[k].y - sg[k - 1].y) > 0.9 * (sg[k].r + sg[k - 1].r)) { res.gaps++; break; }
                const behind = c.u > 0.3 && c.occluder?.kind === 'text' && eff.textLayer === 'behind';
                if (!behind && c.coversText(e)) { const k = c.act + '/' + (c.surf?.p.kind ?? c.mode); (res as any).coverActs ??= {}; (res as any).coverActs[k] = ((res as any).coverActs[k] ?? 0) + 1; res.textCover++; res.coverRun++; res.coverMax = Math.max(res.coverMax, res.coverRun); } else res.coverRun = 0;
              }
            }
          } catch (err) { res.errors++; (W.__whErrors ??= []).push(String((err as any)?.stack || err).slice(0, 300)); }
        }
        front.host.dataset.whSim = JSON.stringify(res);
      }
    });
  }

  if (allowed()) start();
  else W.__webHabitatLoaded = false;
})().catch(() => { /* never surface errors into the page console */ });
