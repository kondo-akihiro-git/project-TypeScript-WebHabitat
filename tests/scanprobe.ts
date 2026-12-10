import { scan } from '../src/world/terrain';
import { pickProfile } from '../src/world/profiles';
const prof = pickProfile(location, document);
const t0 = performance.now();
const r = scan(prof, document, null);
const ms = performance.now() - t0;
const wide = r.plats.filter(p => p.w >= 130);
const c = document.createElement('canvas'); c.width = innerWidth; c.height = innerHeight;
c.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none';
const x = c.getContext('2d')!; x.lineWidth = 2;
for (const p of r.plats) { x.strokeStyle = p.solid ? 'rgba(0,160,60,.9)' : 'rgba(230,120,0,.8)'; x.strokeRect(p.x - scrollX, p.y - scrollY, p.w, p.h); }
x.strokeStyle = 'rgba(220,0,0,.8)'; for (const a of r.avoid) x.strokeRect(a.x - scrollX, a.y - scrollY, a.w, a.h);
document.documentElement.appendChild(c);
(window as any).__probe = { profile: prof.id, plats: r.plats.length, wide: wide.length, solid: r.plats.filter(p => p.solid).length, avoid: r.avoid.length, candidates: r.count, ms: Math.round(ms), docH: document.documentElement.scrollHeight };
