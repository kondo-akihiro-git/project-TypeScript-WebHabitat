import { Creature } from '../creature/creature';
import { drawCreature } from '../renderer/render';
import { scan } from '../world/terrain';
import { pickProfile } from '../world/profiles';
import { DEFAULT_SETTINGS, FREE_CAPS, PAID_CAPS, type Caps, type Platform, type Rect, type Settings } from '../shared/types';

declare global { interface Window { __webHabitat?: { stop(): void; debug: any } } }
const hasChrome = typeof chrome !== 'undefined' && !!chrome.storage;

(async function main() {
  if (window.__webHabitat || window !== window.top) return;
  let settings: Settings = { ...DEFAULT_SETTINGS };
  let caps: Caps = FREE_CAPS;
  const forced = (window as any).__WH_FORCE as { paid?: boolean } | undefined; // dev/test hook (not set in production pages)
  if (hasChrome) {
    const st = await chrome.storage.local.get(['settings', 'entitlement']);
    settings = { ...DEFAULT_SETTINGS, ...(st.settings || {}) };
    caps = st.entitlement?.valid ? PAID_CAPS : FREE_CAPS;
  } else if (forced) caps = forced.paid ? PAID_CAPS : FREE_CAPS;

  const host = document.createElement('div'); host.id = 'wh-host';
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483646;pointer-events:none;contain:strict;';
  const root = host.attachShadow({ mode: 'closed' });
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
  root.appendChild(canvas);
  const layer = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;

  let running = false, raf = 0, last = 0, acc = 0, dpr = 1, W = 0, H = 0;
  let profile = pickProfile(location, document);
  if (profile.premium && !caps.profiles) profile = { ...profile, id: 'generic', premium: false, selector: pickProfile({ hostname: '', pathname: '' } as Location, document).selector, weights: { hide: 1, sleep: 1, inspect: 1, walk: 1 }, maxCreatures: () => 1 };
  let plats: Platform[] = [], avoid: Rect[] = [], elCount = 0;
  const creatures: Creature[] = [];
  const claimed = new Set<number>();
  let mouse = { x: -999, y: -999, speed: 0, t: 0, px: -999, py: -999 };
  let seed = (Math.random() * 1e9) | 0;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let offscreenFor = 0;

  const docSize = () => ({ w: Math.max(document.documentElement.scrollWidth, innerWidth), h: Math.max(document.documentElement.scrollHeight, innerHeight) });

  function rescan() {
    const r = scan(profile, document, host); plats = r.plats; avoid = r.avoid; elCount = r.count;
    for (const c of creatures) c.rebind(plats);
    desired();
  }
  function desired() {
    const want = caps.multi ? profile.maxCreatures(plats, elCount) : 1;
    const env = makeEnv();
    while (creatures.length < want) {
      const c = new Creature(creatures.length + 1, rnd);
      if (!c.respawn(env, view())) break;
      creatures.push(c);
    }
    while (creatures.length > want) creatures.pop();
  }
  const view = (): Rect => ({ x: scrollX, y: scrollY, w: innerWidth, h: innerHeight });
  function makeEnv() {
    claimed.clear(); for (const c of creatures) if (c.surf) claimed.add(c.surf.p.id);
    const d = docSize();
    return { plats, avoid, docW: d.w, docH: d.h, view: view(), mouse: mouse.t > performance.now() - 600 ? { x: mouse.x + scrollX, y: mouse.y + scrollY, speed: mouse.speed } : null, caps, weights: profile.weights, claimed, rnd };
  }

  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    canvas.width = Math.floor(W * dpr); canvas.height = Math.floor(H * dpr);
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const dt = (now - last) / 1000; last = now; acc += dt;
    const sleeping = creatures.every(c => c.act === 'sleep' || c.act === 'hidden');
    const interval = sleeping ? 1 / 12 : 1 / 30;
    if (acc < interval) return;
    const step = acc; acc = 0;
    if (document.fullscreenElement) { ctx.clearRect(0, 0, canvas.width, canvas.height); return; }
    const env = makeEnv();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    mouse.speed *= 0.9;
    for (const c of creatures) {
      c.update(reduced ? step * 0.4 : step, env);
      const h = c.head; const v = env.view;
      const on = h.x > v.x - 60 && h.x < v.x + v.w + 60 && h.y > v.y - 80 && h.y < v.y + v.h + 80;
      if (!on) { offscreenFor += step; if (offscreenFor > 14 && c.respawn(env, v)) offscreenFor = 0; } else offscreenFor = 0;
      if (c.alpha <= 0 && c.act === 'air') c.respawn(env, v);
      if (on) drawCreature(ctx, layer, c, scrollX, scrollY, dpr, v);
    }
  }
  function startLoop() { if (running || reduced && false) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
  function stopLoop() { running = false; cancelAnimationFrame(raf); }

  let timer = 0; let lastScan = 0;
  const schedule = (delay = 350) => { clearTimeout(timer); timer = window.setTimeout(() => { lastScan = performance.now(); rescan(); }, delay); };
  const mo = new MutationObserver(muts => { if (muts.every(m => host.contains(m.target) || m.target === host)) return; schedule(500); });
  const ro = new ResizeObserver(() => schedule(300));
  const onMouse = (e: MouseEvent) => {
    const now = performance.now(), dt = Math.max(8, now - mouse.t);
    mouse.speed = Math.max(mouse.speed, Math.hypot(e.clientX - mouse.x, e.clientY - mouse.y) / dt * 1000);
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.t = now;
  };
  const onVis = () => { if (document.hidden) stopLoop(); else startLoop(); };
  const onResize = () => { resize(); schedule(250); };
  const onScroll = () => { if (performance.now() - lastScan > 2500) schedule(600); };

  function allowed() { return settings.enabled && !settings.disabledHosts.includes(location.hostname); }
  function start() {
    document.documentElement.appendChild(host); resize();
    rescan();
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    ro.observe(document.documentElement); ro.observe(document.body);
    addEventListener('mousemove', onMouse, { passive: true, capture: true });
    addEventListener('resize', onResize); addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVis);
    if (!document.hidden) startLoop();
  }
  function stop() {
    stopLoop(); mo.disconnect(); ro.disconnect(); clearTimeout(timer);
    removeEventListener('mousemove', onMouse, true); removeEventListener('resize', onResize); removeEventListener('scroll', onScroll);
    document.removeEventListener('visibilitychange', onVis); host.remove(); creatures.length = 0; delete window.__webHabitat;
  }
  window.__webHabitat = { stop, debug: { creatures, get plats() { return plats; }, get profile() { return profile; } } };
  if (hasChrome) {
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area !== 'local') return;
      if (ch.settings) { settings = { ...DEFAULT_SETTINGS, ...ch.settings.newValue }; if (!allowed()) stop(); }
      if (ch.entitlement) { caps = ch.entitlement.newValue?.valid ? PAID_CAPS : FREE_CAPS; creatures.length = 0; rescan(); }
    });
  }
  if (allowed() || !hasChrome) start(); else delete window.__webHabitat;
})();
