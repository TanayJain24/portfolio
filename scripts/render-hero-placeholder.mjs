// Render the hero point cloud's resting pose to a still image, one per theme:
//
//   node scripts/render-hero-placeholder.mjs
//
// -> public/hero/placeholder-light.png, public/hero/placeholder-dark.png
//
// The still paints with the HTML (it is the page's LCP) and fades out while
// the live WebGL cloud converges on top of it, so the bust is there from the
// first frame instead of after JavaScript, data and shaders have all landed.
// It is a CPU re-implementation of the shader in src/components/hero-cloud.tsx
// at rest (no scatter, t = 0, the resting three-quarter turn), framed exactly
// like the live cloud: the image's box is the bust's bounding box, so
// `object-fit: contain` in the frame lands it where the cloud draws it.
// next/image serves it as WebP/AVIF. Keep PALETTE in sync with hero-cloud.tsx.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const raw = join(ROOT, "scripts/portrait-cloud/portrait-points.raw.bin");
const rawMeta = JSON.parse(readFileSync(raw.replace(/\.bin$/, ".json"), "utf8"));

const PALETTE = {
  light: { lo: "#16140f", mid: "#74503a", hi: "#d8cdb9" },
  dark: { lo: "#3d3830", mid: "#9a7c66", hi: "#f3ede2" },
};

// Pixels per scene unit in the image (optional CLI arg). Deliberately small
// (~240x260, ~20 KB as WebP): it is upscaled and only on screen for the first
// second or so, and a full-resolution still of 42k noisy dots is ~100 KB.
const R = Number(process.argv[2] ?? 160);
const FOV = 26;
const TAN = Math.tan(((FOV / 2) * Math.PI) / 180);
// The live camera distance is fullH / (2 tan pxPerUnit); fullH / pxPerUnit is
// about 4.5 on both the phone and desktop layouts.
const CAM_Z = 4.5 / (2 * TAN);
const DOT = 0.0115 * R; // sprite diameter at the origin, px
const ROT = { x: 0.04, y: -0.16 };

const b = rawMeta.bounds;
const BUST = { w: b.x[1] - b.x[0] + 0.2, h: b.y[1] - b.y[0] + 0.08, cy: (b.y[0] + b.y[1]) / 2 };
const W = Math.round(BUST.w * R);
const H = Math.round(BUST.h * R);

const buf = readFileSync(raw);
const n = buf.length / 9;
const q = new Int16Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + n * 6));
const rgb = buf.subarray(n * 6);
const s = rawMeta.scale / 32767;

const linear = (hex) =>
  [16, 8, 0].map((sh) => {
    const c = ((parseInt(hex.slice(1), 16) >> sh) & 255) / 255;
    return c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4);
  });
const smoothstep = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const mix = (a, c, t) => a.map((v, i) => v + (c[i] - v) * t);

function render(theme) {
  const p = PALETTE[theme];
  const [lo, mid, hi] = [linear(p.lo), linear(p.mid), linear(p.hi)];
  const img = new Float32Array(W * H * 4); // premultiplied rgba
  const ca = Math.cos(ROT.x), sa = Math.sin(ROT.x), cb = Math.cos(ROT.y), sb = Math.sin(ROT.y);
  const fog0 = CAM_Z - 0.15, fog1 = CAM_Z + 0.75;
  for (let i = 0; i < n; i++) {
    const x = q[i * 3] * s, y = q[i * 3 + 1] * s - BUST.cy, z = q[i * 3 + 2] * s;
    // rotX · rotY, then the camera
    const x1 = cb * x + sb * z;
    const z1 = -sb * x + cb * z;
    const y2 = ca * y - sa * z1;
    const z2 = sa * y + ca * z1 - CAM_Z;
    const depth = -z2;
    const f = (CAM_Z / depth) * R; // px per unit at this depth
    const px = W / 2 + x1 * f;
    const py = H / 2 - y2 * f;
    const size = (DOT * CAM_Z) / depth;
    const l = smoothstep(0.03, 0.9, (0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2]) / 255);
    const col = l < 0.5 ? mix(lo, mid, l * 2) : mix(mid, hi, l * 2 - 1);
    const alpha = 1 - smoothstep(fog0, fog1, depth) * 0.75;
    const r = size / 2;
    for (let yy = Math.floor(py - r); yy <= Math.ceil(py + r); yy++) {
      if (yy < 0 || yy >= H) continue;
      for (let xx = Math.floor(px - r); xx <= Math.ceil(px + r); xx++) {
        if (xx < 0 || xx >= W) continue;
        const d = Math.hypot(xx + 0.5 - px, yy + 0.5 - py) / size;
        const a = smoothstep(0.5, 0.22, d) * alpha;
        if (a < 0.01) continue;
        const o = (yy * W + xx) * 4;
        for (let c = 0; c < 3; c++) img[o + c] = col[c] * a + img[o + c] * (1 - a);
        img[o + 3] = a + img[o + 3] * (1 - a);
      }
    }
  }
  // un-premultiply to 8-bit RGBA scanlines (filter byte 0 per row)
  const rows = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      const a = img[o + 3];
      const d = y * (W * 4 + 1) + 1 + x * 4;
      for (let c = 0; c < 3; c++) rows[d + c] = a > 0 ? Math.round(Math.min(1, img[o + c] / a) * 255) : 0;
      rows[d + 3] = Math.round(a * 255);
    }
  }
  return png(W, H, rows);
}

function png(w, h, rows) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

for (const theme of ["light", "dark"]) {
  const out = join(ROOT, `public/hero/placeholder-${theme}.png`);
  const data = render(theme);
  writeFileSync(out, data);
  console.log(`${out}: ${W}x${H}, ${(data.length / 1024).toFixed(0)} KB`);
}
