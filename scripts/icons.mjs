// Flat icon in the free palette: three overlapping body circles with a same-hue outline, one dot eye. No shading.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
function crc(buf) { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let r = 0xffffffff; for (const b of buf) r = t[(r ^ b) & 255] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const b = Buffer.alloc(8 + data.length + 4); b.writeUInt32BE(data.length, 0); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; }
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const BG = hex('#e3efd8'), BODY = hex('#a9d18e'), LINE = hex('#86b46a'), DARK = hex('#4f7a3a');
function png(size) {
  const SS = 4, px = Buffer.alloc(size * size * 4);
  const lw = Math.max(0.035, 1.2 / size);
  const balls = [[0.27, 0.6, 0.17], [0.48, 0.55, 0.19], [0.7, 0.49, 0.2]]; // tail -> head (head drawn last)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let acc = [0, 0, 0, 0];
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const u = (x + (sx + .5) / SS) / size, v = (y + (sy + .5) / SS) / size;
      const rr = 0.22, dx = Math.max(Math.abs(u - .5) - (.5 - rr), 0), dy = Math.max(Math.abs(v - .5) - (.5 - rr), 0);
      if (Math.hypot(dx, dy) > rr) continue;
      let c = BG;
      for (const [bx, by, br] of balls) { const d = Math.hypot(u - bx, v - by); if (d <= br) c = d > br - lw ? LINE : BODY; }
      if (Math.hypot(u - 0.76, v - 0.45) < Math.max(0.035, 1.1 / size)) c = DARK;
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
