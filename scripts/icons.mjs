// Flat icon of the walking caterpillar (free palette): scalloped segments, stubby legs, two antennae, dot eye and mouth.
// Small sizes use fewer segments and no legs so the silhouette stays readable.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
function crc(buf) { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let r = 0xffffffff; for (const b of buf) r = t[(r ^ b) & 255] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const b = Buffer.alloc(8 + data.length + 4); b.writeUInt32BE(data.length, 0); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; }
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const BG = hex('#e3efd8'), BODY = hex('#a9d18e'), LINE = hex('#86b46a'), DARK = hex('#4f7a3a');
function png(size) {
  const SS = 4, px = Buffer.alloc(size * size * 4);
  const small = size < 48;
  const lw = Math.max(0.022, 1.1 / size);
  // tail -> head (head drawn last, on top); a gentle hump like a walking step
  const balls = small
    ? [[0.22, 0.66, 0.14], [0.39, 0.62, 0.15], [0.55, 0.62, 0.155], [0.74, 0.54, 0.19]]
    : [[0.14, 0.7, 0.095], [0.25, 0.66, 0.11], [0.37, 0.6, 0.118], [0.49, 0.59, 0.122], [0.61, 0.62, 0.125], [0.76, 0.54, 0.165]];
  const head = balls[balls.length - 1];
  const legs = small ? [] : balls.slice(0, -1).filter((_, i) => i !== 2).map(([x, y, r]) => [x, y + r - 0.01, x + 0.012, 0.795, 0.027]);
  const ant = [[head[0] - 0.05, head[1] - head[2] + 0.03, head[0] - 0.1, 0.22], [head[0] + 0.06, head[1] - head[2] + 0.03, head[0] + 0.12, 0.22]];
  const seg = (u, v, [x1, y1, x2, y2]) => { const dx = x2 - x1, dy = y2 - y1, k = Math.max(0, Math.min(1, ((u - x1) * dx + (v - y1) * dy) / (dx * dx + dy * dy))); return Math.hypot(u - x1 - k * dx, v - y1 - k * dy); };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let acc = [0, 0, 0, 0];
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const u = (x + (sx + .5) / SS) / size, v = (y + (sy + .5) / SS) / size;
      const rr = 0.22, dx = Math.max(Math.abs(u - .5) - (.5 - rr), 0), dy = Math.max(Math.abs(v - .5) - (.5 - rr), 0);
      if (Math.hypot(dx, dy) > rr) continue;
      let c = BG;
      if (!small && v > 0.805 && v < 0.835 && u > 0.08 && u < 0.92) c = LINE; // the floor it walks on
      for (const l of legs) if (seg(u, v, l) < l[4]) c = LINE;
      for (const a of ant) if (seg(u, v, a) < Math.max(0.016, 0.55 / size) || Math.hypot(u - a[2], v - a[3]) < Math.max(0.032, 0.9 / size)) c = DARK;
      for (const [bx, by, br] of balls) { const d = Math.hypot(u - bx, v - by); if (d <= br) c = d > br - lw ? LINE : BODY; }
      const [hx, hy] = head;
      if (Math.hypot(u - hx - 0.055, v - hy + 0.025) < Math.max(0.038, 1.1 / size)) c = DARK;
      if (!small && Math.hypot(u - hx - 0.085, v - hy - 0.06) < 0.017) c = DARK;
      acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; acc[3] += 255;
    }
    const n = SS * SS, o = (y * size + x) * 4;
    const a = acc[3] / n; px[o + 3] = a; if (a) { px[o] = acc[0] / (acc[3] / 255); px[o + 1] = acc[1] / (acc[3] / 255); px[o + 2] = acc[2] / (acc[3] / 255); }
  }
  const raw = Buffer.alloc(size * (size * 4 + 1)); for (let y = 0; y < size; y++) px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
mkdirSync('extension/icons', { recursive: true });
for (const s of [16, 32, 48, 128]) writeFileSync(`extension/icons/${s}.png`, png(s));
