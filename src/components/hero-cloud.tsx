"use client";

/**
 * fig. 1 — the hero portrait as a live point cloud.
 *
 * public/me.jpg -> MiDaS depth -> segmented + sampled by
 * scripts/make-portrait-cloud.py into a 9-byte-per-point binary. Raw three.js
 * (no R3F) keeps this chunk small; hero.tsx loads it with next/dynamic so the
 * headline paints first.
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
import * as THREE from "three";
import meta from "../../public/hero/portrait-points.json";

const URL_BIN = "/hero/portrait-points.bin";

// Bust bounds in scene units (from the generator): fit this box into the frame.
const BUST = {
  w: meta.bounds.x[1] - meta.bounds.x[0] + 0.2,
  h: meta.bounds.y[1] - meta.bounds.y[0] + 0.08,
  cy: (meta.bounds.y[0] + meta.bounds.y[1]) / 2,
};

// Shadows -> midtones -> highlights, per theme. A little of the photo's own
// colour is mixed back in so skin still reads as skin.
const PALETTE = {
  light: { lo: "#16140f", mid: "#74503a", hi: "#d8cdb9", photo: 0.0 },
  dark: { lo: "#3d3830", mid: "#9a7c66", hi: "#f3ede2", photo: 0.0 },
} as const;

const vert = /* glsl */ `
  attribute vec3 color;
  attribute vec4 seed;
  uniform float uTime;
  uniform float uScatter;
  uniform float uBreath;
  uniform float uSize;
  uniform float uPhoto;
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

    float l = dot(color, vec3(0.299, 0.587, 0.114));
    l = smoothstep(0.03, 0.9, l);
    vec3 ramp = l < 0.5 ? mix(uLo, uMid, l * 2.0) : mix(uMid, uHi, l * 2.0 - 1.0);
    vColor = mix(ramp, color, uPhoto);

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

// Intro converge. easeOutCubic rather than the site's EASE: that curve is so
// front-loaded the converge would be over before you notice it.
const easeOut = (x: number) => 1 - (1 - x) ** 3;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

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

    const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = "block";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);

    const uniforms = {
      uTime: { value: 0 },
      uScatter: { value: reduce ? 0 : 1 },
      uBreath: { value: reduce ? 0 : 1 },
      uSize: { value: 1 },
      uPhoto: { value: 0.25 },
      uFog: { value: new THREE.Vector2(4, 6) },
      uLo: { value: new THREE.Color() },
      uMid: { value: new THREE.Color() },
      uHi: { value: new THREE.Color() },
    };
    const material = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms,
      transparent: true,
      depthWrite: false,
    });
    const geometry = new THREE.BufferGeometry();
    const group = new THREE.Group();
    scene.add(group);

    // --- loop state (declared up front; callbacks below close over it) --------
    let raf = 0;
    let visible = true;
    let loaded = false;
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
      uniforms.uLo.value.set(p.lo);
      uniforms.uMid.value.set(p.mid);
      uniforms.uHi.value.set(p.hi);
      uniforms.uPhoto.value = p.photo;
      wake();
    };
    applyTheme();
    const themeObs = new MutationObserver(applyTheme);
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    // --- sizing: centre the bust in the visible frame via an off-axis view ----
    const resize = () => {
      const W = el.clientWidth || 1;
      const H = el.clientHeight || 1;
      renderer.setSize(W, H);
      const target = frames.map((f) => f.current).find((f) => f && f.getClientRects().length > 0);
      frameBox = target ? layoutRect(target, root) : { x: W * 0.5, y: 0, w: W * 0.5, h: H };
      const cx = frameBox.x + frameBox.w / 2;
      const cy = frameBox.y + frameBox.h / 2;
      // A virtual canvas centred on the frame; we render the window onto it
      // that is our real canvas. Keeps the projection on-axis for the bust.
      const fullW = 2 * Math.max(cx, W - cx);
      const fullH = 2 * Math.max(cy, H - cy);
      camera.aspect = fullW / fullH;
      camera.setViewOffset(fullW, fullH, fullW / 2 - cx, fullH / 2 - cy, W, H);
      // Distance so the bust fills the frame (px per unit at the origin).
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const pxPerUnit = Math.min(frameBox.h / BUST.h, frameBox.w / BUST.w);
      camera.position.set(0, 0, fullH / (2 * tan * pxPerUnit));
      camera.updateProjectionMatrix();
      uniforms.uFog.value.set(camera.position.z - 0.15, camera.position.z + 0.75);
      // Sprite diameter ≈ 0.011 units on screen, clamped to stay crisp.
      const px = THREE.MathUtils.clamp(pxPerUnit * 0.0115, 1.5, 3.2);
      uniforms.uSize.value = px * renderer.getPixelRatio() * camera.position.z;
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

      uniforms.uTime.value = t;
      const intro = reduce ? 0 : 1 - easeOut(Math.min(1, t / 1.6));
      const scroll = reduce ? 0 : smooth(0.0, 0.55, progress.get());
      uniforms.uScatter.value = Math.max(intro, scroll);
      // Reduced motion: no scatter, just fade out with the rest of the hero.
      if (reduce) renderer.domElement.style.opacity = String(1 - smooth(0.1, 0.6, progress.get()));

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
      group.rotation.set(rot.x, rot.y, 0);

      renderer.render(scene, camera);

      frameCount++;
      if (onStats && now - fpsT > 500) {
        onStats({ fps: Math.round((frameCount * 1000) / (now - fpsT)), yaw: THREE.MathUtils.radToDeg(rot.y) });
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
    const ctrl = new AbortController();
    fetch(URL_BIN, { signal: ctrl.signal })
      .then((r) => r.arrayBuffer())
      .then((buf) => {
        const n = meta.count;
        const q = new Int16Array(buf, 0, n * 3);
        const pos = new Float32Array(n * 3);
        const s = meta.scale / 32767;
        for (let i = 0; i < n * 3; i++) pos[i] = q[i] * s;
        // xorshift seeds: scatter direction (xyz) + departure order (w)
        const seed = new Float32Array(n * 4);
        let a = 0x9e3779b9;
        for (let i = 0; i < n * 4; i++) {
          a ^= a << 13;
          a ^= a >>> 17;
          a ^= a << 5;
          seed[i] = (a >>> 0) / 4294967296;
        }
        geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        geometry.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(buf, n * 6, n * 3), 3, true));
        geometry.setAttribute("seed", new THREE.BufferAttribute(seed, 4));
        geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10); // scatter leaves the bust
        const pts = new THREE.Points(geometry, material);
        pts.position.y = -BUST.cy;
        group.add(pts);
        loaded = true;
        el.dataset.ready = "true";
        resize();
      })
      .catch(() => {});

    return () => {
      ctrl.abort();
      cancelAnimationFrame(raf);
      unsubProgress();
      io.disconnect();
      ro.disconnect();
      themeObs.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      for (const f of frameEls) f.removeEventListener("pointerdown", onDown);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [progress, frames, onStats]);

  return <div ref={host} aria-hidden className="pointer-events-none absolute inset-0" />;
}
