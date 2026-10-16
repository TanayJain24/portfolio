// Pack the hero point cloud for the web.
//
//   node scripts/pack-portrait-cloud.mjs [raw.bin]
//
// Input: the raw cloud from make-portrait-cloud.py (default
// scripts/portrait-cloud/portrait-points.raw.bin + .json next to it):
//   [N * 3 * int16 xyz][N * 3 * uint8 rgb], position = int16 / 32767 * scale
//
// Output: public/hero/cloud-<hash>.bin.gz + public/hero/portrait-points.json.
// The 378 KB raw file becomes ~145 KB:
//   - colour -> one luminance byte (the shader only ever uses luminance),
//   - positions -> 12 bits per axis across the bust's bounding box
//     (step ~0.0004 units, points are ~0.0115 wide),
//   - points sorted top-to-bottom / left-to-right and delta coded, so
//     neighbours are tiny numbers that compress well, then gzipped.
// The client decompresses with DecompressionStream and reshuffles the points
// (the draw order should have no structure), see src/components/hero-cloud.tsx.
// The file name carries a content hash, so it can be cached forever.
//
// Packed layout (little endian, N points, all planes length N):
//   for each axis y, x, z: uint8 lo[N], uint8 hi[N]
//       = int16 deltas of the 12-bit grid coordinate, split into byte planes
//   uint8 dl[N]   deltas of luminance (mod 256)

import { createHash } from "node:crypto";
import { readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const rawPath = resolve(process.argv[2] ?? join(ROOT, "scripts/portrait-cloud/portrait-points.raw.bin"));
const rawMeta = JSON.parse(readFileSync(rawPath.replace(/\.bin$/, ".json"), "utf8"));
const outDir = join(ROOT, "public/hero");

const BITS = 12;
const L = (1 << BITS) - 1;

const buf = readFileSync(rawPath);
const n = buf.length / 9;
if (n !== rawMeta.count) throw new Error(`expected ${rawMeta.count} points, file has ${n}`);
const q = new Int16Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + n * 6));
const rgb = buf.subarray(n * 6);
const s = rawMeta.scale / 32767;

// Scene-unit bounds per axis.
const min = [Infinity, Infinity, Infinity];
const max = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < n; i++)
  for (let a = 0; a < 3; a++) {
    const v = q[i * 3 + a] * s;
    if (v < min[a]) min[a] = v;
    if (v > max[a]) max[a] = v;
  }

const pts = [];
for (let i = 0; i < n; i++) {
  const g = [0, 1, 2].map((a) => Math.round(((q[i * 3 + a] * s - min[a]) / (max[a] - min[a])) * L));
  // Same weights as the shader used on the rgb colour.
  const lum = Math.round(0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2]);
  pts.push({ x: g[0], y: g[1], z: g[2], l: lum });
}
// Rows of 8 grid steps, snaking left/right, so consecutive points are close.
pts.sort((a, b) => (a.y >> 3) - (b.y >> 3) || ((a.y >> 3) & 1 ? b.x - a.x : a.x - b.x) || a.y - b.y);

const out = Buffer.alloc(n * 7);
["y", "x", "z"].forEach((k, axis) => {
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const d = (pts[i][k] - prev) & 0xffff;
    out[axis * n * 2 + i] = d & 255; // low bytes, then high bytes: the high
    out[axis * n * 2 + n + i] = d >> 8; // plane is nearly all 0x00 / 0xff
    prev = pts[i][k];
  }
});
let prevL = 0;
for (let i = 0; i < n; i++) {
  out[n * 6 + i] = (pts[i].l - prevL) & 255;
  prevL = pts[i].l;
}

const gz = gzipSync(out, { level: 9 });
const hash = createHash("sha256").update(gz).digest("hex").slice(0, 10);
const file = `cloud-${hash}.bin.gz`;
for (const f of readdirSync(outDir)) if (/^cloud-.*\.bin\.gz$/.test(f) && f !== file) unlinkSync(join(outDir, f));
writeFileSync(join(outDir, file), gz);

const r = (v) => Math.round(v * 1e6) / 1e6;
const meta = {
  count: n,
  file: `/hero/${file}`,
  bits: BITS,
  min: min.map(r),
  max: max.map(r),
  layout: "gzip( per axis y,x,z: int16 deltas as lo[count] + hi[count] byte planes; uint8 dlum[count] ), see scripts/pack-portrait-cloud.mjs",
  bounds: rawMeta.bounds,
  source: rawMeta.source,
};
writeFileSync(join(outDir, "portrait-points.json"), JSON.stringify(meta, null, 2) + "\n");
console.log(`${n} points: ${buf.length} B raw -> ${gz.length} B (${file})`);
