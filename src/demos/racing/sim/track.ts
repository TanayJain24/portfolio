// Port of RacingGenerations/simulation/tracks.py: procedural circuit generator and the
// uniformly sampled closed centre line every sensor runs on.
//
// The Python version builds a highway-env RoadNetwork of two PolyLaneFixedWidth lanes and
// then walks it, averaging the lanes; that geometry is reproduced here without highway-env.

import { Rng } from "./rng";

export const SAMPLE_SPACING = 1.0; // metres between centre-line samples

type Pts = { x: Float64Array; y: Float64Array };

export type Track = {
  n: number;
  spacing: number;
  length: number;
  halfWidth: number;
  startIndex: number;
  cx: Float64Array; // centre line
  cy: Float64Array;
  tx: Float64Array; // unit tangent
  ty: Float64Array;
  nx: Float64Array; // unit normal, pointing left of the driving direction
  ny: Float64Array;
  heading: Float64Array;
  lx: Float64Array; // left edge
  ly: Float64Array;
  rx: Float64Array; // right edge
  ry: Float64Array;
  seed: number;
};

const TAU = Math.PI * 2;

function pts(n: number): Pts {
  return { x: new Float64Array(n), y: new Float64Array(n) };
}

/** np.interp-style resampling of a closed polyline to (about) `spacing` metres. */
export function resampleClosed(p: Pts, spacing: number): Pts {
  const m = p.x.length;
  const s = new Float64Array(m + 1);
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m;
    s[i + 1] = s[i] + Math.hypot(p.x[j] - p.x[i], p.y[j] - p.y[i]);
  }
  const total = s[m];
  const n = Math.max(Math.round(total / spacing), 8);
  const out = pts(n);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const target = (i * total) / n;
    while (k < m - 1 && s[k + 1] < target) k++;
    const seg = s[k + 1] - s[k];
    const f = seg > 0 ? (target - s[k]) / seg : 0;
    const j = (k + 1) % m;
    out.x[i] = p.x[k] + (p.x[j] - p.x[k]) * f;
    out.y[i] = p.y[k] + (p.y[j] - p.y[k]) * f;
  }
  return out;
}

/** Centred moving average over a closed curve (np.convolve "same" on a wrapped copy). */
function smoothClosed(p: Pts, window: number): Pts {
  if (window <= 1) return p;
  const n = p.x.length;
  const out = pts(n);
  const lo = Math.floor((window - 1) / 2);
  for (let i = 0; i < n; i++) {
    let sx = 0;
    let sy = 0;
    for (let w = 0; w < window; w++) {
      const j = (((i - lo + w) % n) + n) % n;
      sx += p.x[j];
      sy += p.y[j];
    }
    out.x[i] = sx / window;
    out.y[i] = sy / window;
  }
  return out;
}

function tangents(p: Pts): { tx: Float64Array; ty: Float64Array } {
  const n = p.x.length;
  const tx = new Float64Array(n);
  const ty = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i + n - 1) % n;
    const b = (i + 1) % n;
    const dx = p.x[b] - p.x[a];
    const dy = p.y[b] - p.y[a];
    const len = Math.hypot(dx, dy) || 1;
    tx[i] = dx / len;
    ty[i] = dy / len;
  }
  return { tx, ty };
}

/** Build a Track from final, already-sampled centre-line points. */
export function trackFromSamples(p: Pts, halfWidth: number, seed = 0): Track {
  const n = p.x.length;
  const { tx, ty } = tangents(p);
  const nx = new Float64Array(n);
  const ny = new Float64Array(n);
  const heading = new Float64Array(n);
  const lx = new Float64Array(n);
  const ly = new Float64Array(n);
  const rx = new Float64Array(n);
  const ry = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    nx[i] = -ty[i];
    ny[i] = tx[i];
    heading[i] = Math.atan2(ty[i], tx[i]);
    lx[i] = p.x[i] + nx[i] * halfWidth;
    ly[i] = p.y[i] + ny[i] * halfWidth;
    rx[i] = p.x[i] - nx[i] * halfWidth;
    ry[i] = p.y[i] - ny[i] * halfWidth;
  }
  return {
    n,
    spacing: SAMPLE_SPACING,
    length: n * SAMPLE_SPACING,
    halfWidth,
    startIndex: 5,
    cx: p.x,
    cy: p.y,
    tx,
    ty,
    nx,
    ny,
    heading,
    lx,
    ly,
    rx,
    ry,
    seed,
  };
}

/** tracks.track_from_centerline */
function trackFromCenterline(points: Pts, halfWidth: number, seed: number, smooth = 7): Track {
  let p = resampleClosed(points, SAMPLE_SPACING);
  p = smoothClosed(p, smooth);
  p = resampleClosed(p, SAMPLE_SPACING);
  return trackFromSamples(p, halfWidth, seed);
}

/** Sample an open polyline at arc length `s` (linear spline, like highway-env PolyLane). */
function polylineAt(xs: number[], ys: number[], cum: number[], s: number): [number, number] {
  let k = 0;
  while (k < cum.length - 2 && cum[k + 1] < s) k++;
  const seg = cum[k + 1] - cum[k];
  const f = seg > 0 ? Math.min(Math.max((s - cum[k]) / seg, 0), 1) : 0;
  return [xs[k] + (xs[k + 1] - xs[k]) * f, ys[k] + (ys[k + 1] - ys[k]) * f];
}

/**
 * tracks.network_from_centerline + tracks.track_from_network: split the loop into 12
 * chunks, offset two lanes of width `laneWidth` either side of the centre, then walk the
 * chunks sampling both lanes every ~0.5 m and averaging them.
 */
function laneAveragedCenterline(points: Pts, laneWidth: number, chunks = 12): Pts {
  const p = resampleClosed(points, 1.0);
  const n = p.x.length;
  const { tx, ty } = tangents(p);
  const outX: number[] = [];
  const outY: number[] = [];
  for (let c = 0; c < chunks; c++) {
    const a = Math.floor((c * n) / chunks);
    const b = Math.floor(((c + 1) * n) / chunks);
    const lanes: { xs: number[]; ys: number[]; cum: number[] }[] = [];
    for (let lane = 0; lane < 2; lane++) {
      const offset = (lane - 0.5) * laneWidth;
      const xs: number[] = [];
      const ys: number[] = [];
      const cum: number[] = [0];
      for (let i = a; i <= b; i++) {
        const k = i % n;
        xs.push(p.x[k] - ty[k] * offset);
        ys.push(p.y[k] + tx[k] * offset);
        if (xs.length > 1) {
          const m = xs.length - 1;
          cum.push(cum[m - 1] + Math.hypot(xs[m] - xs[m - 1], ys[m] - ys[m - 1]));
        }
      }
      lanes.push({ xs, ys, cum });
    }
    const longest = Math.max(...lanes.map((l) => l.cum[l.cum.length - 1]));
    const samples = Math.ceil(longest / 0.5);
    for (let k = 0; k < samples; k++) {
      const f = k / samples;
      let sx = 0;
      let sy = 0;
      for (const l of lanes) {
        const [x, y] = polylineAt(l.xs, l.ys, l.cum, f * l.cum[l.cum.length - 1]);
        sx += x;
        sy += y;
      }
      outX.push(sx / lanes.length);
      outY.push(sy / lanes.length);
    }
  }
  return { x: Float64Array.from(outX), y: Float64Array.from(outY) };
}

/** tracks._catmull_rom_closed */
function catmullRomClosed(cx: number[], cy: number[], samplesPerSeg = 24): Pts {
  const n = cx.length;
  const out = pts(n * samplesPerSeg);
  let o = 0;
  for (let i = 0; i < n; i++) {
    const i0 = (i - 1 + n) % n;
    const i2 = (i + 1) % n;
    const i3 = (i + 2) % n;
    for (let s = 0; s < samplesPerSeg; s++) {
      const t = s / samplesPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (p0: number, p1: number, p2: number, p3: number) =>
        0.5 *
        (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
      out.x[o] = f(cx[i0], cx[i], cx[i2], cx[i3]);
      out.y[o] = f(cy[i0], cy[i], cy[i2], cy[i3]);
      o++;
    }
  }
  return out;
}

/** tracks._valid_layout: corners not tighter than the track is wide, no overlapping parts. */
function validLayout(center: Pts, halfWidth: number): boolean {
  const p = resampleClosed(center, 2.0);
  const n = p.x.length;
  const h = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i + n - 1) % n;
    const b = (i + 1) % n;
    h[i] = Math.atan2(p.y[b] - p.y[a], p.x[b] - p.x[a]);
    if (i > 0) {
      // np.unwrap
      let d = h[i] - h[i - 1];
      while (d > Math.PI) d -= TAU;
      while (d < -Math.PI) d += TAU;
      h[i] = h[i - 1] + d;
    }
  }
  let maxCurv = 0;
  for (let i = 0; i < n; i++) {
    // np.gradient: central differences inside, one-sided at the ends
    const g = i === 0 ? h[1] - h[0] : i === n - 1 ? h[n - 1] - h[n - 2] : (h[i + 1] - h[i - 1]) / 2;
    maxCurv = Math.max(maxCurv, Math.abs(g) / 2.0);
  }
  if (maxCurv * halfWidth > 0.75) return false;
  const minSep = 6 * halfWidth;
  const minDist = 2 * halfWidth + 4.0;
  const minDist2 = minDist * minDist;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const sep = Math.min(j - i, n - (j - i));
      if (sep * 2.0 <= minSep) continue;
      const dx = p.x[i] - p.x[j];
      const dy = p.y[i] - p.y[j];
      if (dx * dx + dy * dy <= minDist2) return false;
    }
  }
  return true;
}

/** tracks.generate_track_layout: difficulty 0 = wide & gentle, 1 = narrow & twisty. */
export function generateTrackLayout(seed: number, difficulty: number): { center: Pts; halfWidth: number } {
  const d = Math.min(Math.max(difficulty, 0), 1);
  const halfWidth = 6.0 - 1.5 * d;
  const rng = new Rng(seed);
  let base: number[] = [];
  for (let attempt = 0; attempt < 60; attempt++) {
    const soften = 1.0 - Math.min(attempt, 40) / 50;
    const n = 8 + Math.round(10 * d * soften);
    const jitter = (0.25 + 0.35 * d) * soften;
    base = Array.from({ length: n }, (_, i) => (i * TAU) / n);
    const lo = 1.0 - (0.15 + 0.4 * d) * soften;
    const hi = 1.0 + (0.1 + 0.15 * d) * soften;
    const cx: number[] = [];
    const cy: number[] = [];
    for (let i = 0; i < n; i++) {
      const angle = base[i] + rng.uniform(-0.5, 0.5) * (TAU / n) * jitter;
      const r = 80.0 * rng.uniform(lo, hi);
      cx.push(r * Math.cos(angle));
      cy.push(r * Math.sin(angle));
    }
    const center = catmullRomClosed(cx, cy);
    if (validLayout(center, halfWidth)) {
      // half of the circuits run clockwise, so drivers must learn to turn both ways
      if (rng.random() < 0.5) {
        center.x.reverse();
        center.y.reverse();
      }
      return { center, halfWidth };
    }
  }
  const center = catmullRomClosed(
    base.map((a) => 80 * Math.cos(a)),
    base.map((a) => 60 * Math.sin(a)),
  );
  return { center, halfWidth };
}

/** tracks.load_track_spec("random:SEED:DIFFICULTY") */
export function generateTrack(seed: number, difficulty: number): Track {
  const { center, halfWidth } = generateTrackLayout(seed, difficulty);
  const averaged = laneAveragedCenterline(center, halfWidth);
  return trackFromCenterline(averaged, halfWidth, seed);
}

/** For tests: the same pipeline on fixed control points (e.g. the "technical" circuit). */
export function trackFromControlPoints(cx: number[], cy: number[], laneWidth = 5.0): Track {
  const center = catmullRomClosed(cx, cy);
  return trackFromCenterline(laneAveragedCenterline(center, laneWidth), laneWidth, 0);
}
