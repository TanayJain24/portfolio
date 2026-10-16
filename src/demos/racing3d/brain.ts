/**
 * The followed car's network, from the same TORCS race as the replay.
 *
 * Every 20 ms tick the recorder logged what each car's 25 → 16 → 16 → 4 tanh network saw and
 * did: the raw SCR rangefinder readings, the encoded inputs (Evo Racing Sim's encode_obs), both
 * hidden layers and the four raw outputs (NetworkLayout.trace on the genome that drove the car).
 * brain.json keeps every 5th tick, so frames line up with replay.json's poses, quantised to a
 * byte per value, plus each driver's weights so every edge can be drawn as weight × input.
 * Data: /public/demos/racing3d/brain.json.
 */

export const N_RAYS = 19;
const ACCENT: RGB = [255, 106, 46];
const PAPER: RGB = [246, 243, 236];
type RGB = readonly [number, number, number];

type RawBrainCar = { gen: number; frames: number; end: number; layers: { w: number[]; b: number[] }[]; data: string };
export type RawBrain = { sizes: number[]; rayRange: number; inScale: number[]; stride: number; cars: RawBrainCar[] };

export type BrainCar = {
  gen: number;
  frames: number;
  end: number; // (fractional) frame of the last tick the network drove
  w: Float32Array[]; // per layer, fan_in × fan_out, row-major (as in NetworkLayout)
  v: Float32Array; // frames × width: [rays (m, -1 = no reading) | inputs | hidden 1 | hidden 2 | outputs]
  scale: Float32Array; // per layer: a large |weight × input|, so edge strength reads 0…1
};

export type Brain = {
  sizes: number[];
  width: number;
  start: number[]; // where each column of nodes starts in a state vector (inputs, hidden…, outputs)
  cars: BrainCar[];
};

export function prepareBrain(raw: RawBrain): Brain {
  const sizes = raw.sizes;
  const width = N_RAYS + sizes.reduce((a, b) => a + b, 0);
  const start: number[] = [];
  let at = N_RAYS;
  for (const s of sizes) {
    start.push(at);
    at += s;
  }
  const nIn = sizes[0];
  const cars = raw.cars.map((c) => {
    const bin = atob(c.data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const q = new Int8Array(bytes.buffer);
    const v = new Float32Array(c.frames * width);
    for (let f = 0; f < c.frames; f++) {
      const src = f * raw.stride;
      const dst = f * width;
      for (let k = 0; k < N_RAYS; k++) {
        const b = bytes[src + k];
        const m = b === 255 ? -1 : (b / 254) * raw.rayRange;
        v[dst + k] = m;
        v[dst + N_RAYS + k] = m < 0 ? 0 : m / raw.rayRange; // the network's ray input
      }
      for (let j = 0; j < nIn - N_RAYS; j++) v[dst + N_RAYS + N_RAYS + j] = q[src + N_RAYS + j] * raw.inScale[j];
      for (let j = N_RAYS + nIn, s = src + nIn; j < width; j++, s++) v[dst + j] = q[s] / 127;
    }
    const w = c.layers.map((l) => Float32Array.from(l.w));
    // 98th percentile of |w × input| over the race, per layer
    const scale = new Float32Array(w.length);
    w.forEach((wl, l) => {
      const fi = sizes[l];
      const fo = sizes[l + 1];
      const all: number[] = [];
      for (let f = 0; f < c.frames; f += 4) {
        for (let i = 0; i < fi; i++) {
          const a = v[f * width + start[l] + i];
          for (let o = 0; o < fo; o++) all.push(Math.abs(wl[i * fo + o] * a));
        }
      }
      all.sort((x, y) => x - y);
      scale[l] = Math.max(all[Math.floor(all.length * 0.98)] ?? 1, 1e-3);
    });
    return { gen: c.gen, frames: c.frames, end: c.end, w, v, scale };
  });
  return { sizes, width, start, cars };
}

/** The car's network state at fractional frame f (linear between the logged 10 Hz frames). */
export function brainState(B: Brain, car: BrainCar, f: number, out: Float32Array) {
  const W = B.width;
  const fc = Math.min(Math.max(f, 0), car.frames - 1);
  const i = Math.min(Math.floor(fc), car.frames - 2);
  const k = fc - i;
  const a = i * W;
  const b = a + W;
  const v = car.v;
  for (let j = 0; j < W; j++) {
    // a ray with no reading on either side of the interval isn't blended
    if (j < N_RAYS && (v[a + j] < 0 || v[b + j] < 0)) out[j] = k < 0.5 ? v[a + j] : v[b + j];
    else out[j] = v[a + j] + (v[b + j] - v[a + j]) * k;
  }
  return out;
}

/* ----------------------------------------------------------------------------
 * Drawing (canvas 2D, called every rendered frame)
 * ------------------------------------------------------------------------- */

export type BrainView = "wide" | "compact";
export type BrainCanvas = { w: number; h: number; dpr: number };

const SCALARS = ["Speed", "Slip", "Angle", "Track pos", "RPM", "Gear"];
const FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";
const BUCKETS = 6;

/** Canvas size (CSS px) for a view; compact fills the width it is given. */
export function brainSize(view: BrainView, width: number) {
  return view === "wide" ? { w: 272, h: 334 } : { w: Math.max(width, 260), h: 136 };
}

type Geo = { x: number[]; y: number[][]; r: number[] };

function geometry(B: Brain, view: BrainView, w: number): Geo {
  const sizes = B.sizes;
  const wide = view === "wide";
  const rayPitch = wide ? 8.5 : 4.3;
  const scalarPitch = wide ? 13 : 8;
  const top = wide ? 6 : 5;
  const ys0: number[] = [];
  for (let k = 0; k < N_RAYS; k++) ys0.push(top + k * rayPitch);
  const s0 = top + (N_RAYS - 1) * rayPitch + (wide ? 13 : 9);
  for (let j = 0; j < sizes[0] - N_RAYS; j++) ys0.push(s0 + j * scalarPitch);
  const y0 = ys0[0];
  const y1 = ys0[ys0.length - 1];
  const spread = (n: number, pad: number) =>
    Array.from({ length: n }, (_, i) => y0 + pad + ((y1 - y0 - 2 * pad) * (n === 1 ? 0.5 : i / (n - 1))));
  const xIn = wide ? 70 : 24;
  const xOut = wide ? 246 : w - 132;
  const cols = sizes.length;
  const x = Array.from({ length: cols }, (_, c) => xIn + ((xOut - xIn) * c) / (cols - 1));
  const y = sizes.map((n, c) => (c === 0 ? ys0 : c === cols - 1 ? spread(n, (y1 - y0) * 0.22) : spread(n, 2)));
  const r = sizes.map((_, c) => (wide ? [2.6, 3.4, 3.4, 4.4][c] ?? 3.4 : [1.8, 2.4, 2.4, 3.2][c] ?? 2.4));
  return { x, y, r };
}

const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;
const geoCache = new WeakMap<Brain, Map<string, Geo>>();
let mags = new Float32Array(0);

export function drawBrain(
  ctx: CanvasRenderingContext2D,
  cv: BrainCanvas,
  view: BrainView,
  B: Brain,
  car: BrainCar,
  st: Float32Array,
  gear: number,
  dim: boolean,
) {
  const { w, h, dpr } = cv;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.globalAlpha = dim ? 0.45 : 1;
  let byView = geoCache.get(B);
  if (!byView) geoCache.set(B, (byView = new Map()));
  const key = `${view}${w}`;
  let G = byView.get(key);
  if (!G) byView.set(key, (G = geometry(B, view, w)));
  const wide = view === "wide";
  const sizes = B.sizes;

  // edges: weight × source activation; orange pushes the next neuron up, paper pushes it down
  let total = 0;
  for (let l = 0; l < sizes.length - 1; l++) total += sizes[l] * sizes[l + 1];
  if (mags.length < total) mags = new Float32Array(total);
  let e = 0;
  for (let l = 0; l < sizes.length - 1; l++) {
    const fi = sizes[l];
    const fo = sizes[l + 1];
    const wl = car.w[l];
    const sc = car.scale[l];
    for (let i = 0; i < fi; i++) {
      const a = st[B.start[l] + i];
      for (let o = 0; o < fo; o++) mags[e++] = Math.max(-1, Math.min(1, (wl[i * fo + o] * a) / sc));
    }
  }
  ctx.lineCap = "round";
  for (let sign = 0; sign < 2; sign++) {
    for (let bk = 0; bk < BUCKETS; bk++) {
      const lo = (bk + 0.35) / (BUCKETS + 0.35);
      const hi = bk === BUCKETS - 1 ? 2 : (bk + 1.35) / (BUCKETS + 0.35);
      const m = (lo + Math.min(hi, 1)) / 2;
      ctx.beginPath();
      let any = false;
      e = 0;
      for (let l = 0; l < sizes.length - 1; l++) {
        const fi = sizes[l];
        const fo = sizes[l + 1];
        const x0 = G.x[l];
        const x1 = G.x[l + 1];
        for (let i = 0; i < fi; i++) {
          const ya = G.y[l][i];
          for (let o = 0; o < fo; o++, e++) {
            const c = mags[e];
            const v = sign ? -c : c;
            if (v < lo || v >= hi) continue;
            ctx.moveTo(x0, ya);
            ctx.lineTo(x1, G.y[l + 1][o]);
            any = true;
          }
        }
      }
      if (!any) continue;
      ctx.strokeStyle = rgba(sign ? PAPER : ACCENT, (0.05 + 0.6 * m * m) * (sign ? 0.7 : 1));
      ctx.lineWidth = (wide ? 0.4 : 0.3) + (wide ? 1.5 : 1) * m;
      ctx.stroke();
    }
  }

  // nodes: fill = activation (orange +, paper −)
  for (let c = 0; c < sizes.length; c++) {
    const r = G.r[c];
    for (let n = 0; n < sizes[c]; n++) {
      const v = Math.max(-1, Math.min(1, st[B.start[c] + n]));
      const x = G.x[c];
      const y = G.y[c][n];
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = "#1a1e1b";
      ctx.fill();
      ctx.fillStyle = rgba(v >= 0 ? ACCENT : PAPER, Math.abs(v) * 0.95);
      ctx.fill();
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.stroke();
    }
  }

  // input labels: the 19 rays as a bar strip, left (top) to right (bottom), then the six scalars
  const xs = G.x[0] - G.r[0] - 3;
  const strip = wide ? 30 : 14;
  ctx.fillStyle = rgba(PAPER, 0.16);
  for (let k = 0; k < N_RAYS; k++) ctx.fillRect(xs - strip, G.y[0][k] - (wide ? 1.5 : 1), strip, wide ? 3 : 2);
  for (let k = 0; k < N_RAYS; k++) {
    const m = st[k];
    const y = G.y[0][k] - (wide ? 1.5 : 1);
    if (m < 0) continue;
    const len = strip * Math.sqrt(Math.min(m / 200, 1)); // square root, so the short, close readings stay legible
    ctx.fillStyle = m < 25 ? rgba(ACCENT, 0.95) : rgba(PAPER, 0.75);
    ctx.fillRect(xs - len, y, len, wide ? 3 : 2);
  }
  ctx.textBaseline = "middle";
  if (wide) {
    ctx.font = `9px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.textAlign = "left";
    ctx.fillText("L", 2, G.y[0][0]);
    ctx.fillText("R", 2, G.y[0][N_RAYS - 1]);
    ctx.fillText("RAYS", 2, G.y[0][9]);
    ctx.textAlign = "right";
    for (let j = 0; j < SCALARS.length; j++) ctx.fillText(SCALARS[j].toUpperCase(), xs + 1, G.y[0][N_RAYS + j]);
  } else {
    ctx.font = `7px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.textAlign = "right";
    const short = ["SPD", "SLP", "ANG", "POS", "RPM", "GR"];
    for (let j = 0; j < short.length; j++) ctx.fillText(short[j], xs + 1, G.y[0][N_RAYS + j]);
  }

  // outputs
  const o = B.start[sizes.length - 1];
  const steer = st[o];
  const throttle = (st[o + 1] + 1) * 0.5;
  const brake = Math.max(st[o + 2], 0);
  const shift = st[o + 3];
  if (wide) gaugesWide(ctx, 0, 262, w, steer, throttle, brake, shift, gear);
  else gaugesCompact(ctx, w - 112, 6, 112, h - 12, steer, throttle, brake, shift, gear);
  ctx.globalAlpha = 1;
}

const SHIFT = 0.5; // Evo Racing Sim's SHIFT_THRESHOLD

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, align: CanvasTextAlign, a = 0.45) {
  ctx.textAlign = align;
  ctx.fillStyle = `rgba(255,255,255,${a})`;
  ctx.fillText(text, x, y);
}

function shiftState(shift: number) {
  return shift > SHIFT ? 1 : shift < -SHIFT ? -1 : 0;
}

function triangle(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, up: boolean) {
  ctx.beginPath();
  ctx.moveTo(x - s, up ? y + s * 0.6 : y - s * 0.6);
  ctx.lineTo(x + s, up ? y + s * 0.6 : y - s * 0.6);
  ctx.lineTo(x, up ? y - s * 0.6 : y + s * 0.6);
  ctx.closePath();
  ctx.fill();
}

function gaugesWide(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  steer: number,
  throttle: number,
  brake: number,
  shift: number,
  gear: number,
) {
  const cw = w / 4;
  ctx.font = `9px ${FONT}`;
  ctx.textBaseline = "middle";
  ctx.lineCap = "round";
  ctx.fillStyle = "rgba(255,255,255,0.1)";
  ctx.fillRect(x, y - 6, w, 1);

  // steer: needle on a half dial, + = left
  const cx = x + cw / 2;
  const cy = y + 38;
  const R = 21;
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.beginPath();
  ctx.arc(cx, cy, R, Math.PI, 2 * Math.PI);
  ctx.stroke();
  const ang = -Math.PI / 2 - steer * (Math.PI / 2);
  ctx.strokeStyle = rgba(ACCENT, 0.95);
  ctx.beginPath();
  ctx.arc(cx, cy, R, Math.min(-Math.PI / 2, ang), Math.max(-Math.PI / 2, ang));
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = rgba(PAPER, 1);
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(ang) * (R + 3), cy + Math.sin(ang) * (R + 3));
  ctx.stroke();
  label(ctx, "L", cx - R - 6, cy, "center", 0.35);
  label(ctx, "R", cx + R + 6, cy, "center", 0.35);
  label(ctx, "STEER", cx, y + 52, "center");
  label(ctx, `${steer >= 0 ? "L" : "R"} ${Math.abs(steer).toFixed(2)}`, cx, y + 64, "center", 0.9);

  // throttle / brake: vertical bars
  const bar = (bx: number, v: number, color: RGB, name: string) => {
    const bh = 36;
    const top = y + 2;
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(bx - 4, top, 8, bh);
    ctx.fillStyle = rgba(color, 0.95);
    const fh = bh * Math.min(Math.max(v, 0), 1);
    ctx.fillRect(bx - 4, top + bh - fh, 8, fh);
    label(ctx, name, bx, y + 52, "center");
    label(ctx, `${Math.round(v * 100)}%`, bx, y + 64, "center", 0.9);
  };
  bar(x + cw * 1.5, throttle, ACCENT, "THROTTLE");
  bar(x + cw * 2.5, brake, PAPER, "BRAKE");

  // gear shift: up / hold / down, with the gear the car is in
  const gx = x + cw * 3.5;
  const s = shiftState(shift);
  ctx.fillStyle = s === 1 ? rgba(ACCENT, 1) : "rgba(255,255,255,0.2)";
  triangle(ctx, gx - 12, y + 7, 5, true);
  ctx.fillStyle = s === -1 ? rgba(ACCENT, 1) : "rgba(255,255,255,0.2)";
  triangle(ctx, gx - 12, y + 35, 5, false);
  ctx.fillStyle = s === 0 ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.2)";
  ctx.fillRect(gx - 16, y + 20, 8, 1.5);
  ctx.font = `20px ${FONT}`;
  label(ctx, gear > 0 ? String(gear) : "N", gx + 8, y + 22, "center", 0.95);
  ctx.font = `9px ${FONT}`;
  label(ctx, "GEAR", gx, y + 52, "center");
  label(ctx, s === 1 ? "UP" : s === -1 ? "DOWN" : "HOLD", gx, y + 64, "center", 0.9);
}

function gaugesCompact(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  steer: number,
  throttle: number,
  brake: number,
  shift: number,
  gear: number,
) {
  const row = h / 4;
  const bx = x + 38;
  const bw = w - 44;
  ctx.font = `8px ${FONT}`;
  ctx.textBaseline = "middle";
  const track = (cy: number) => {
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(bx, cy - 2.5, bw, 5);
  };
  // steer: centre-zero bar, needle at the steering value (+ = left)
  let cy = y + row * 0.5;
  label(ctx, "STEER", x, cy, "left");
  track(cy);
  const mid = bx + bw / 2;
  const at = mid - (steer * bw) / 2;
  ctx.fillStyle = rgba(ACCENT, 0.9);
  ctx.fillRect(Math.min(mid, at), cy - 2.5, Math.abs(at - mid), 5);
  ctx.fillStyle = rgba(PAPER, 1);
  ctx.fillRect(at - 0.75, cy - 5, 1.5, 10);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fillRect(mid - 0.5, cy - 4, 1, 8);
  // throttle / brake
  const fill = (v: number, color: RGB, name: string, cy2: number) => {
    label(ctx, name, x, cy2, "left");
    track(cy2);
    ctx.fillStyle = rgba(color, 0.95);
    ctx.fillRect(bx, cy2 - 2.5, bw * Math.min(Math.max(v, 0), 1), 5);
  };
  fill(throttle, ACCENT, "THR", y + row * 1.5);
  fill(brake, PAPER, "BRAKE", y + row * 2.5);
  // gear: down / hold / up cells and the current gear
  cy = y + row * 3.5;
  label(ctx, "GEAR", x, cy, "left");
  const s = shiftState(shift);
  ctx.fillStyle = s === -1 ? rgba(ACCENT, 1) : "rgba(255,255,255,0.22)";
  triangle(ctx, bx + 5, cy, 4, false);
  ctx.fillStyle = s === 0 ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.22)";
  ctx.fillRect(bx + 14, cy - 0.75, 7, 1.5);
  ctx.fillStyle = s === 1 ? rgba(ACCENT, 1) : "rgba(255,255,255,0.22)";
  triangle(ctx, bx + 30, cy, 4, true);
  ctx.font = `12px ${FONT}`;
  label(ctx, gear > 0 ? String(gear) : "N", bx + bw - 4, cy, "right", 0.95);
}
