// Generates the PWA icons (PNG) without dependencies: a cream yarn ball on terracotta.
// Usage: node scripts/make-icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const BG = [0xc8, 0x64, 0x3b];
const BALL = [0xf5, 0xf0, 0xe6];
const LINE = [0xc9, 0xb8, 0x9f];

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgbAt) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b] = rgbAt(x, y);
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Colour of the design at unit coords (u,v in 0..1). `scale` shrinks the ball for maskable safe zones. */
function design(u, v, scale) {
  const cx = 0.5, cy = 0.5, r = 0.3 * scale;
  const dx = u - cx, dy = v - cy;
  const d = Math.hypot(dx, dy);
  // trailing thread from the ball to the lower right
  const tx = u - (cx + r * 0.7), ty = v - (cy + r * 0.7);
  const threadCurve = Math.abs(ty - 0.6 * tx - 0.9 * tx * tx * (1 / scale));
  if (d > r && tx > 0 && tx < 0.28 * scale && threadCurve < 0.012 * scale) return BALL;
  if (d > r) return BG;
  if (d > r - 0.012 * scale) return LINE;
  // wound strands: arcs of circles offset from the ball centre
  const arcs = [[0.42, 0.3], [0.62, 0.58], [0.3, 0.68]];
  for (const [ax, ay] of arcs) {
    const ad = Math.hypot(u - ax * scale - (1 - scale) / 2, v - ay * scale - (1 - scale) / 2);
    for (const rr of [0.14, 0.2, 0.26]) {
      if (Math.abs(ad - rr * scale) < 0.008 * scale) return LINE;
    }
  }
  return BALL;
}

function render(size, scale) {
  const SS = 4;
  return png(size, (x, y) => {
    const acc = [0, 0, 0];
    for (let sy = 0; sy < SS; sy++) {
      for (let sx = 0; sx < SS; sx++) {
        const c = design((x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size, scale);
        acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2];
      }
    }
    return acc.map((a) => Math.round(a / (SS * SS)));
  });
}

mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-192.png', render(192, 1));
writeFileSync('public/icons/icon-512.png', render(512, 1));
writeFileSync('public/icons/maskable-512.png', render(512, 0.75));
writeFileSync('public/icons/apple-touch-icon.png', render(180, 0.9));
console.log('icons written');
