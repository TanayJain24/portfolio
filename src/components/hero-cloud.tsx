"use client";

/**
 * fig. 1 — the hero portrait as a live point cloud.
 *
 * public/me.jpg -> MiDaS depth -> segmented + sampled by
 * scripts/make-portrait-cloud.py, then packed by scripts/pack-portrait-cloud.mjs
 * (12-bit positions + luminance, delta coded, gzipped: ~145 KB). Drawn with
 * plain WebGL — one shader, one draw call — so the home page never has to
 * download three.js (~180 KB gzipped) just for the hero. hero.tsx loads this
 * with next/dynamic so the headline paints first.
 *
 * The canvas is full-bleed (so scattered points never hit a canvas edge); the
 * bust is framed into whichever `frames` element is currently displayed, so the
 * layout lives in CSS and this file only does the projection maths.
 *
 * Motion: eased cursor parallax (±20°), drag to orbit (springs home), a slow
 * breathing wobble, a 1.6 s converge on load, and a scatter driven by scroll
 * progress (scroll back up and it reassembles). Reduced motion: static.
 */

import { type RefObject, useEffect, useRef } from "react";
import type { MotionValue } from "motion/react";
import meta from "../../public/hero/portrait-points.json";

// Bust bounds in scene units (from the generator): fit this box into the frame.
const BUST = {
  w: meta.bounds.x[1] - meta.bounds.x[0] + 0.2,
  h: meta.bounds.y[1] - meta.bounds.y[0] + 0.08,
  cy: (meta.bounds.y[0] + meta.bounds.y[1]) / 2,
};

// Shadows -> midtones -> highlights, per theme.
const PALETTE = {
  light: { lo: "#16140f", mid: "#74503a", hi: "#d8cdb9" },
  dark: { lo: "#3d3830", mid: "#9a7c66", hi: "#f3ede2" },
} as const;

const FOV = 26;
const NEAR = 0.1;
const FAR = 60;
const MAX_DPR = 1.75;

const vert = /* glsl */ `
  uniform mat4 modelViewMatrix;
  uniform mat4 projectionMatrix;
  attribute vec3 position;
  attribute float lum;
  attribute vec4 seed;
  uniform float uTime;
  uniform float uScatter;
  uniform float uBreath;
  uniform float uSize;
  uniform vec2 uFog;
  uniform vec3 uLo, uMid, uHi;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 p = position;

    // breathing: a slow travelling wave of a few thousandths of a unit
    p += uBreath * 0.008 * vec3(
      sin(uTime * 0.9 + p.y * 3.0 + seed.x * 2.0),
      sin(uTime * 0.7 + p.x * 3.0 + seed.y * 2.0),
      sin(uTime * 1.1 + p.y * 2.0 + seed.z * 2.0)
    );

    // staggered scatter: each point leaves at its own threshold, then drifts
    float s = clamp(uScatter * 1.6 - seed.w * 0.6, 0.0, 1.0);
    float e = s * s * (3.0 - 2.0 * s);
    // mostly radial (the bust expands into a cloud) with a random spread
    vec3 dir = normalize(position * 1.4 + (seed.xyz - 0.5) * 1.6 + vec3(0.0, 0.1, 0.25));
    p += dir * e * (0.4 + seed.w * 1.6);
    p += e * 0.25 * vec3(
      sin(p.y * 2.1 + uTime * 0.5 + seed.x * 6.28),
      sin(p.z * 2.7 + uTime * 0.4 + seed.y * 6.28),
      sin(p.x * 1.9 + uTime * 0.6 + seed.z * 6.28)
    );

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (1.0 - 0.4 * e) / -mv.z;

    float l = smoothstep(0.03, 0.9, lum);
    vColor = l < 0.5 ? mix(uLo, uMid, l * 2.0) : mix(uMid, uHi, l * 2.0 - 1.0);

    // depth fog: the back of the head and the shoulders fall away
    float fog = smoothstep(uFog.x, uFog.y, -mv.z);
    vAlpha = (1.0 - fog * 0.75) * (1.0 - e) * (1.0 - e);
  }
`;

const frag = /* glsl */ `
  precision highp float;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.22, d) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor, a);
  }
`;

// Palette hex (sRGB) -> linear, the space the ramp has always been mixed in.
function linear(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [16, 8, 0].map((sh) => {
    const c = ((n >> sh) & 255) / 255;
    return c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4);
  }) as [number, number, number];
}

// xorshift32, deterministic so every visit gets the same cloud.
function rng(seed: number) {
  let a = seed;
  return () => {
    a ^= a << 13;
    a ^= a >>> 17;
    a ^= a << 5;
    return (a >>> 0) / 4294967296;
  };
}

async function gunzip(buf: ArrayBuffer) {
  const b = new Uint8Array(buf);
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf; // a host already decoded it
  const stream = new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}

// See scripts/pack-portrait-cloud.mjs for the layout.
function decode(buf: ArrayBuffer) {
  const n = meta.count;
  const b = new Uint8Array(buf);
  const L = (1 << meta.bits) - 1;
  const pos = new Float32Array(n * 3);
  const lum = new Float32Array(n);
  [1, 0, 2].forEach((axis, plane) => {
    const lo = plane * n * 2;
    const k = (meta.max[axis] - meta.min[axis]) / L;
    let v = 0;
    for (let i = 0; i < n; i++) {
      v += ((b[lo + n + i] << 24) >> 16) | b[lo + i]; // sign-extended int16 delta
      pos[i * 3 + axis] = meta.min[axis] + v * k;
    }
  });
  let l = 0;
  for (let i = 0; i < n; i++) {
    l = (l + b[n * 6 + i]) & 255;
    lum[i] = l / 255;
  }
  // The file is stored spatially sorted (it compresses better); shuffle it
  // back so the blend order has no visible structure.
  const r = rng(0x2545f491);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    for (let a = 0; a < 3; a++) {
      const t = pos[i * 3 + a];
      pos[i * 3 + a] = pos[j * 3 + a];
      pos[j * 3 + a] = t;
    }
    const t = lum[i];
    lum[i] = lum[j];
    lum[j] = t;
  }
  // Per-point seeds: scatter direction (xyz) + departure order (w).
  const seed = new Float32Array(n * 4);
  const s = rng(0x9e3779b9);
  for (let i = 0; i < n * 4; i++) seed[i] = s();
  return { pos, lum, seed };
}

// Start the download as soon as this chunk evaluates, in parallel with React
// mounting it (and the WebGL setup below).
let pending: Promise<ReturnType<typeof decode>> | null = null;
function loadCloud() {
  pending ??= fetch(meta.file)
    .then((r) => {
      if (!r.ok) throw new Error(`${r.status}`);
      return r.arrayBuffer();
    })
    .then(gunzip)
    .then(decode);
  pending.catch(() => (pending = null)); // let a later mount retry
  return pending;
}
if (typeof window !== "undefined") loadCloud().catch(() => {});

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  return sh;
}

const easeOut = (x: number) => 1 - (1 - x) ** 3;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const DEG = Math.PI / 180;

// Layout position of `el` relative to `root`, ignoring CSS transforms (the
// hero scales on scroll; the frame should not chase that).
function layoutRect(el: HTMLElement, root: HTMLElement) {
  let x = 0;
  let y = 0;
  let n: HTMLElement | null = el;
  while (n && n !== root) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent as HTMLElement | null;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

export type CloudStats = { fps: number; yaw: number };

export default function HeroCloud({
  progress,
  frames,
  onStats,
}: {
  progress: MotionValue<number>;
  frames: RefObject<HTMLElement | null>[];
  onStats?: (s: CloudStats) => void;
}) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    const root = el?.offsetParent as HTMLElement | null;
    if (!el || !root) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const canvas = document.createElement("canvas");
    canvas.style.display = "block";
    const attrs: WebGLContextAttributes = {
      alpha: true,
      antialias: false,
      depth: false,
      premultipliedAlpha: true,
      powerPreference: "high-performance",
    };
    const gl = (canvas.getContext("webgl2", attrs) ?? canvas.getContext("webgl", attrs)) as WebGLRenderingContext | null;
    if (!gl) return;
    el.appendChild(canvas);
    const dpr = Math.min(window.devicePixelRatio, MAX_DPR);

    const vs = compile(gl, gl.VERTEX_SHADER, vert);
    const fs = compile(gl, gl.FRAGMENT_SHADER, frag);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const u = (name: string) => gl.getUniformLocation(prog, name);
    const loc = {
      mv: u("modelViewMatrix"),
      proj: u("projectionMatrix"),
      time: u("uTime"),
      scatter: u("uScatter"),
      breath: u("uBreath"),
      size: u("uSize"),
      fog: u("uFog"),
      lo: u("uLo"),
      mid: u("uMid"),
      hi: u("uHi"),
    };
    gl.uniform1f(loc.scatter, reduce ? 0 : 1);
    gl.uniform1f(loc.breath, reduce ? 0 : 1);
    gl.uniform1f(loc.size, 1);
    gl.uniform2f(loc.fog, 4, 6);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    const buffers: WebGLBuffer[] = [];

    const proj = new Float32Array(16);
    const mv = new Float32Array(16);
    let camZ = 1;

    // --- loop state (declared up front; callbacks below close over it) --------
    let raf = 0;
    let visible = true;
    let loaded = false;
    let count = 0;
    let t0 = 0;
    let prev = performance.now();
    let frameCount = 0;
    let fpsT = prev;
    const rot = { x: 0, y: 0 };
    const pointer = { x: 0, y: 0 };
    const orbit = { yaw: 0, pitch: 0 };
    let dragging = false;
    let last = { x: 0, y: 0 };
    let frameBox = { x: 0, y: 0, w: 1, h: 1 };

    const wake = () => {
      if (!raf && visible && loaded) {
        prev = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    const applyTheme = () => {
      const p = document.documentElement.dataset.theme === "dark" ? PALETTE.dark : PALETTE.light;
      gl.uniform3fv(loc.lo, linear(p.lo));
      gl.uniform3fv(loc.mid, linear(p.mid));
      gl.uniform3fv(loc.hi, linear(p.hi));
      wake();
    };
    applyTheme();
    const themeObs = new MutationObserver(applyTheme);
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    // --- sizing: centre the bust in the visible frame via an off-axis view ----
    const resize = () => {
      const W = el.clientWidth || 1;
      const H = el.clientHeight || 1;
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      gl.viewport(0, 0, canvas.width, canvas.height);
      const target = frames.map((f) => f.current).find((f) => f && f.getClientRects().length > 0);
      frameBox = target ? layoutRect(target, root) : { x: W * 0.5, y: 0, w: W * 0.5, h: H };
      const cx = frameBox.x + frameBox.w / 2;
      const cy = frameBox.y + frameBox.h / 2;
      // A virtual canvas centred on the frame; we render the window onto it
      // that is our real canvas. Keeps the projection on-axis for the bust.
      const fullW = 2 * Math.max(cx, W - cx);
      const fullH = 2 * Math.max(cy, H - cy);
      // Off-axis perspective (three.js PerspectiveCamera.setViewOffset maths).
      const tan = Math.tan((FOV / 2) * DEG);
      let top = NEAR * tan;
      let height = 2 * top;
      let width = (fullW / fullH) * height;
      let left = -0.5 * width;
      left += ((fullW / 2 - cx) * width) / fullW;
      top -= ((fullH / 2 - cy) * height) / fullH;
      width *= W / fullW;
      height *= H / fullH;
      const right = left + width;
      const bottom = top - height;
      proj.fill(0);
      proj[0] = (2 * NEAR) / (right - left);
      proj[5] = (2 * NEAR) / (top - bottom);
      proj[8] = (right + left) / (right - left);
      proj[9] = (top + bottom) / (top - bottom);
      proj[10] = -(FAR + NEAR) / (FAR - NEAR);
      proj[11] = -1;
      proj[14] = (-2 * FAR * NEAR) / (FAR - NEAR);
      gl.uniformMatrix4fv(loc.proj, false, proj);
      // Distance so the bust fills the frame (px per unit at the origin).
      const pxPerUnit = Math.min(frameBox.h / BUST.h, frameBox.w / BUST.w);
      camZ = fullH / (2 * tan * pxPerUnit);
      gl.uniform2f(loc.fog, camZ - 0.15, camZ + 0.75);
      // Sprite diameter ≈ 0.011 units on screen, clamped to stay crisp.
      const px = clamp(pxPerUnit * 0.0115, 1.5, 3.2);
      gl.uniform1f(loc.size, px * dpr * camZ);
      wake();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    for (const f of frames) if (f.current) ro.observe(f.current);

    // --- input ------------------------------------------------------------------
    const onMove = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
      if (dragging) {
        orbit.yaw += ((e.clientX - last.x) / frameBox.w) * Math.PI * 1.2;
        orbit.pitch += ((e.clientY - last.y) / frameBox.h) * Math.PI * 0.6;
        orbit.pitch = Math.max(-0.7, Math.min(0.7, orbit.pitch));
        last = { x: e.clientX, y: e.clientY };
      }
      wake();
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "touch" || e.button !== 0) return; // touch keeps scrolling
      dragging = true;
      last = { x: e.clientX, y: e.clientY };
      document.documentElement.style.cursor = "grabbing";
      e.preventDefault();
    };
    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      document.documentElement.style.cursor = "";
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    const frameEls = frames.map((f) => f.current).filter((f): f is HTMLElement => !!f);
    for (const f of frameEls) f.addEventListener("pointerdown", onDown);

    // --- loop -------------------------------------------------------------------
    function frame(now: number) {
      raf = 0;
      if (!loaded) return;
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (!t0) t0 = now;
      const t = (now - t0) / 1000;

      gl!.uniform1f(loc.time, t);
      const intro = reduce ? 0 : 1 - easeOut(Math.min(1, t / 1.6));
      const scroll = reduce ? 0 : smooth(0.0, 0.55, progress.get());
      gl!.uniform1f(loc.scatter, Math.max(intro, scroll));
      // Reduced motion: no scatter, just fade out with the rest of the hero.
      if (reduce) canvas.style.opacity = String(1 - smooth(0.1, 0.6, progress.get()));

      if (!dragging) {
        const k = 1 - Math.exp(-dt * 1.4); // drag offset springs home
        orbit.yaw -= orbit.yaw * k;
        orbit.pitch -= orbit.pitch * k;
      }
      const follow = reduce ? 0 : 1;
      // a slight resting three-quarter turn so the depth reads before you move
      const ty = follow * (pointer.x * 0.35 - 0.16 + Math.sin(t * 0.3) * 0.05) + orbit.yaw;
      const tx = follow * (pointer.y * 0.16 + 0.04) + orbit.pitch;
      const k = 1 - Math.exp(-dt * 3);
      rot.y += (ty - rot.y) * k;
      rot.x += (tx - rot.x) * k;

      // modelView = translate(0, 0, -camZ) · rotX · rotY · translate(0, -cy, 0)
      const ca = Math.cos(rot.x);
      const sa = Math.sin(rot.x);
      const cb = Math.cos(rot.y);
      const sb = Math.sin(rot.y);
      mv[0] = cb;
      mv[1] = sa * sb;
      mv[2] = -ca * sb;
      mv[4] = 0;
      mv[5] = ca;
      mv[6] = sa;
      mv[8] = sb;
      mv[9] = -sa * cb;
      mv[10] = ca * cb;
      mv[12] = 0;
      mv[13] = -BUST.cy * ca;
      mv[14] = -BUST.cy * sa - camZ;
      mv[15] = 1;
      gl!.uniformMatrix4fv(loc.mv, false, mv);

      gl!.clear(gl!.COLOR_BUFFER_BIT);
      gl!.drawArrays(gl!.POINTS, 0, count);

      frameCount++;
      if (onStats && now - fpsT > 500) {
        onStats({ fps: Math.round((frameCount * 1000) / (now - fpsT)), yaw: rot.y / DEG });
        frameCount = 0;
        fpsT = now;
      }

      // Reduced motion: render only until the drag spring settles.
      const moving = dragging || Math.abs(ty - rot.y) > 1e-4 || Math.abs(tx - rot.x) > 1e-4;
      if (visible && (!reduce || moving)) raf = requestAnimationFrame(frame);
    }
    const unsubProgress = progress.on("change", wake);

    // Pause when the hero is off screen or the tab is hidden.
    let onScreen = true;
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      visible = onScreen && document.visibilityState === "visible";
      wake();
    });
    io.observe(el);
    const onVis = () => {
      visible = onScreen && document.visibilityState === "visible";
      wake();
    };
    document.addEventListener("visibilitychange", onVis);

    // --- data -------------------------------------------------------------------
    let disposed = false;
    const attribute = (name: string, data: Float32Array, size: number) => {
      const a = gl.getAttribLocation(prog, name);
      if (a < 0) return;
      const buf = gl.createBuffer()!;
      buffers.push(buf);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, size, gl.FLOAT, false, 0, 0);
    };
    loadCloud()
      .then(({ pos, lum, seed }) => {
        if (disposed) return;
        attribute("position", pos, 3);
        attribute("lum", lum, 1);
        attribute("seed", seed, 4);
        count = meta.count;
        loaded = true;
        el.dataset.ready = "true";
        resize();
      })
      .catch(() => {});

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      unsubProgress();
      io.disconnect();
      ro.disconnect();
      themeObs.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      for (const f of frameEls) f.removeEventListener("pointerdown", onDown);
      for (const b of buffers) gl.deleteBuffer(b);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    };
  }, [progress, frames, onStats]);

  return <div ref={host} aria-hidden className="hero-cloud pointer-events-none absolute inset-0" />;
}
