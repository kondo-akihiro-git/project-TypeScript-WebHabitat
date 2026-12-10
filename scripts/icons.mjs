import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
function crc(buf) { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let r = 0xffffffff; for (const b of buf) r = t[(r ^ b) & 255] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const b = Buffer.alloc(8 + data.length + 4); b.writeUInt32BE(data.length, 0); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; }
function png(size) {
  const SS = 3, S = size * SS, px = Buffer.alloc(size * size * 4);
  // three shaded spheres (a tiny caterpillar) on a soft rounded-square background
  const balls = [[0.28, 0.62, 0.17, 0], [0.5, 0.56, 0.2, 0], [0.72, 0.5, 0.17, 1]];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let R = 0, G = 0, B = 0, A = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const u = (x + (sx + .5) / SS) / size, v = (y + (sy + .5) / SS) / size;
      const rr = 0.22, dx = Math.max(Math.abs(u - .5) - (.5 - rr), 0), dy = Math.max(Math.abs(v - .5) - (.5 - rr), 0);
      if (Math.hypot(dx, dy) > rr) continue;
      let c = [236, 244, 222];
      for (const [bx, by, br, head] of balls) {
        const d = Math.hypot(u - bx, v - by) / br; if (d > 1) continue;
        const lx = (u - bx) / br + 0.35, ly = (v - by) / br + 0.45, l = Math.max(0, 1 - Math.hypot(lx, ly) / 1.5);
        const base = head ? [150, 92, 52] : [88, 138, 42];
        c = base.map((k, i) => Math.min(255, k * (0.45 + 0.9 * l) + (i === 2 ? 0 : 20 * l * l)));
      }
      R += c[0]; G += c[1]; B += c[2]; A += 1;
    }
    const n = SS * SS, o = (y * size + x) * 4; px[o] = A ? R / A : 0; px[o + 1] = A ? G / A : 0; px[o + 2] = A ? B / A : 0; px[o + 3] = Math.round(255 * A / n);
  }
  const raw = Buffer.alloc((size * 4 + 1) * size); for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
mkdirSync('extension/icons', { recursive: true });
for (const s of [16, 48, 128]) writeFileSync(`extension/icons/${s}.png`, png(s));
