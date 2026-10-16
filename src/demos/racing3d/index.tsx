"use client";

/**
 * Evo Racing Sim, replayed in 3D.
 *
 * TORCS can't run in a browser, so this plays back a real race recorded from it: the best
 * driver of generations 1, 10, 50, 157 and 912 of an Evo Racing Sim run, raced together as
 * ghost cars (no contact, same grid spot) in TORCS 1.3.7 on g-track-1 and logged every 20 ms
 * of race time. TORCS's SCR interface reports where a car is along and across the track
 * (distFromStart, trackPos) and its angle to the track axis, never x/y/z, so poses are put
 * back on the track's centre line, elevation and banking rebuilt from the TORCS track file —
 * the same mapping Evo Racing Sim's own dashboard uses (simulation/track_geometry.py).
 * Data: /public/demos/racing3d/replay.json (10 Hz, interpolated here).
 */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Grid, Line } from "@react-three/drei";
import type { LineSegments2 } from "three-stdlib";
import { cubicBezier } from "motion/react";
import * as THREE from "three";
import { EASE } from "@/components/reveal";

const DATA_URL = "/demos/racing3d/replay.json";
const ACCENT = "#ff6a2e";
const BG = "#24362b"; // the project's tint, same as the 2D demo
const PAPER = ["#f6f3ec", "#d2ccc0", "#a7a296", "#7c786f"]; // other cars, newest generation first
const ease = cubicBezier(...EASE);

/* ----------------------------------------------------------------------------
 * Data
 * ------------------------------------------------------------------------- */

type RawCar = {
  gen: number;
  status: string;
  lap: number | null;
  end: number;
  dist: number;
  s: number[];
  p: number[];
  a: number[];
  v: number[];
  g: number[];
};

type Raw = {
  track: {
    name: string;
    length: number;
    width: number;
    x: number[];
    y: number[];
    z: number[];
    bank: number[];
  };
  hz: number;
  generations: number;
  population: number;
  cars: RawCar[];
};

type Track = {
  name: string;
  n: number;
  length: number;
  ds: number;
  halfWidth: number;
  x: Float32Array; // maths coordinates (y up on the map); three.js uses X = x, Z = -y
  y: Float32Array;
  z: Float32Array; // elevation
  bank: Float32Array; // radians, + = left side higher
  heading: Float32Array; // radians, counter-clockwise from +x
  center: THREE.Vector3;
  radius: number;
  ground: number;
};

type Car = {
  gen: number;
  crashed: boolean;
  lap: number | null;
  end: number; // race time the run ended (finish or crash)
  dist: number; // metres raced when it ended
  color: string;
  s: Float32Array; // unwrapped distance along the track (m)
  p: Float32Array; // trackPos: -1 right edge … +1 left edge
  a: Float32Array; // angle to the track axis (rad)
  v: Float32Array; // speed (km/h)
  g: Int8Array;
};

type Replay = {
  track: Track;
  cars: Car[];
  hz: number;
  duration: number;
  generations: number;
  population: number;
};

function prepare(raw: Raw): Replay {
  const t = raw.track;
  const n = t.x.length;
  const heading = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n;
    const b = (i + 1) % n;
    heading[i] = Math.atan2(t.y[b] - t.y[a], t.x[b] - t.x[a]);
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    minX = Math.min(minX, t.x[i]);
    maxX = Math.max(maxX, t.x[i]);
    minY = Math.min(minY, t.y[i]);
    maxY = Math.max(maxY, t.y[i]);
  }
  const minZ = Math.min(...t.z);
  const maxZ = Math.max(...t.z);
  const track: Track = {
    name: t.name,
    n,
    length: t.length,
    ds: t.length / n,
    halfWidth: t.width / 2,
    x: Float32Array.from(t.x),
    y: Float32Array.from(t.y),
    z: Float32Array.from(t.z),
    bank: Float32Array.from(t.bank),
    heading,
    center: new THREE.Vector3((minX + maxX) / 2, (minZ + maxZ) / 2, -(minY + maxY) / 2),
    radius: Math.hypot(maxX - minX, maxY - minY) / 2,
    ground: minZ - 1.5,
  };
  const best = Math.max(...raw.cars.map((c) => c.gen));
  const byGen = [...raw.cars].sort((a, b) => b.gen - a.gen);
  const cars = raw.cars.map((c) => ({
    gen: c.gen,
    crashed: c.status !== "finished",
    lap: c.lap,
    end: c.end,
    dist: c.dist,
    color: c.gen === best ? ACCENT : PAPER[Math.min(byGen.indexOf(c) - 1, PAPER.length - 1)],
    s: Float32Array.from(c.s),
    p: Float32Array.from(c.p),
    a: Float32Array.from(c.a),
    v: Float32Array.from(c.v),
    g: Int8Array.from(c.g),
  }));
  const frames = Math.min(...cars.map((c) => c.s.length));
  return {
    track,
    cars,
    hz: raw.hz,
    duration: (frames - 1) / raw.hz,
    generations: raw.generations,
    population: raw.population,
  };
}

function lerpAngle(a: number, b: number, t: number) {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * t;
}

/** A point `u` metres left of the centre line at sample i, in three.js coordinates. */
function trackPoint(T: Track, i: number, u: number, lift: number, out: THREE.Vector3) {
  const h = T.heading[i];
  return out.set(
    T.x[i] - u * Math.sin(h),
    T.z[i] + u * Math.tan(T.bank[i]) + lift,
    -(T.y[i] + u * Math.cos(h)),
  );
}

type Pose = { pos: THREE.Vector3; yaw: number; bank: number; pitch: number; speed: number; gear: number; s: number };

function newPose(): Pose {
  return { pos: new THREE.Vector3(), yaw: 0, bank: 0, pitch: 0, speed: 0, gear: 0, s: 0 };
}

/** Where car `c` is at race time `t`: SCR (distFromStart, trackPos, angle) mapped onto the track. */
function carPose(R: Replay, c: Car, t: number, out: Pose): Pose {
  const T = R.track;
  const f = Math.min(Math.max(t * R.hz, 0), c.s.length - 1);
  const i = Math.min(Math.floor(f), c.s.length - 2);
  const k = f - i;
  const s = c.s[i] + (c.s[i + 1] - c.s[i]) * k;
  const p = c.p[i] + (c.p[i + 1] - c.p[i]) * k;
  const a = c.a[i] + (c.a[i + 1] - c.a[i]) * k;
  const u = ((((s % T.length) + T.length) % T.length) / T.ds) % T.n;
  const j0 = Math.floor(u) % T.n;
  const j1 = (j0 + 1) % T.n;
  const w = u - Math.floor(u);
  const h = lerpAngle(T.heading[j0], T.heading[j1], w);
  const bank = T.bank[j0] + (T.bank[j1] - T.bank[j0]) * w;
  const off = p * T.halfWidth;
  const x = T.x[j0] + (T.x[j1] - T.x[j0]) * w - off * Math.sin(h);
  const y = T.y[j0] + (T.y[j1] - T.y[j0]) * w + off * Math.cos(h);
  const z = T.z[j0] + (T.z[j1] - T.z[j0]) * w + off * Math.tan(bank);
  out.pos.set(x, z, -y);
  out.yaw = h - a; // SCR angle = track heading − car heading
  out.bank = bank;
  out.pitch = Math.atan((T.z[j1] - T.z[j0]) / T.ds);
  out.speed = c.v[i] + (c.v[i + 1] - c.v[i]) * k;
  out.gear = c.g[Math.round(f)];
  out.s = s;
  return out;
}

/* ----------------------------------------------------------------------------
 * Shared, mutable playback state (read by the scene every frame and by the HUD)
 * ------------------------------------------------------------------------- */

type View = "follow" | "overview";

type Control = {
  t: number;
  follow: number;
  pinned: number | null; // car picked by the viewer; null = follow the best car still racing
  view: View;
  theta: Record<View, number>; // orbit angle offset
  phi: Record<View, number>; // elevation angle
  dragging: boolean;
  reduced: boolean;
  rays: boolean;
};

const HOLD = 1.5; // s to keep watching a car after its run ends

function autoFollow(R: Replay, t: number) {
  let pick = -1;
  for (let i = 0; i < R.cars.length; i++) {
    const c = R.cars[i];
    if (t < c.end + HOLD && (pick < 0 || c.gen > R.cars[pick].gen)) pick = i;
  }
  if (pick >= 0) return pick;
  let last = 0;
  R.cars.forEach((c, i) => {
    if (c.end > R.cars[last].end) last = i;
  });
  return last;
}

/* ----------------------------------------------------------------------------
 * Scene
 * ------------------------------------------------------------------------- */

function ribbon(T: Track, u0: number, u1: number, lift: number) {
  const pos = new Float32Array((T.n + 1) * 2 * 3);
  const v = new THREE.Vector3();
  for (let r = 0; r <= T.n; r++) {
    const i = r % T.n;
    trackPoint(T, i, u0, lift, v).toArray(pos, r * 6);
    trackPoint(T, i, u1, lift, v).toArray(pos, r * 6 + 3);
  }
  const index: number[] = [];
  for (let r = 0; r < T.n; r++) {
    const a = r * 2; // u0 side (right of the driving direction when u0 < u1)
    const b = a + 1;
    index.push(a, a + 2, b, b, a + 2, b + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function skirt(T: Track, u: number) {
  const pos = new Float32Array((T.n + 1) * 2 * 3);
  const v = new THREE.Vector3();
  for (let r = 0; r <= T.n; r++) {
    const i = r % T.n;
    trackPoint(T, i, u, 0, v).toArray(pos, r * 6);
    v.y = T.ground;
    v.toArray(pos, r * 6 + 3);
  }
  const index: number[] = [];
  for (let r = 0; r < T.n; r++) {
    const a = r * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function startLine(T: Track) {
  const g = new THREE.BufferGeometry();
  const v = new THREE.Vector3();
  const pts: number[] = [];
  const w = T.halfWidth;
  // a 1.2 m band across the road at distFromStart = 0 (sample 0 and the sample before it)
  const back = T.n - 1;
  for (const [i, u] of [
    [back, -w],
    [back, w],
    [0, -w],
    [0, w],
  ] as const) {
    trackPoint(T, i, u, 0.05, v);
    pts.push(v.x, v.y, v.z);
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  g.setIndex([0, 2, 1, 1, 2, 3]);
  return g;
}

function TrackModel({ T }: { T: Track }) {
  const geo = useMemo(
    () => ({
      road: ribbon(T, -T.halfWidth, T.halfWidth, 0),
      edgeR: ribbon(T, -T.halfWidth + 0.15, -T.halfWidth + 0.55, 0.03),
      edgeL: ribbon(T, T.halfWidth - 0.55, T.halfWidth - 0.15, 0.03),
      skirtR: skirt(T, -T.halfWidth),
      skirtL: skirt(T, T.halfWidth),
      start: startLine(T),
    }),
    [T],
  );
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);

  return (
    <group>
      <mesh geometry={geo.road}>
        <meshStandardMaterial color="#34332f" roughness={0.95} metalness={0} />
      </mesh>
      <mesh geometry={geo.edgeR}>
        <meshBasicMaterial color="#f6f3ec" transparent opacity={0.75} />
      </mesh>
      <mesh geometry={geo.edgeL}>
        <meshBasicMaterial color="#f6f3ec" transparent opacity={0.75} />
      </mesh>
      <mesh geometry={geo.skirtR}>
        <meshStandardMaterial color="#1b2a21" roughness={1} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geo.skirtL}>
        <meshStandardMaterial color="#1b2a21" roughness={1} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geo.start}>
        <meshBasicMaterial color="#f6f3ec" side={THREE.DoubleSide} />
      </mesh>
      <Grid
        position={[T.center.x, T.ground + 0.01, T.center.z]}
        args={[10, 10]}
        infiniteGrid
        cellSize={10}
        sectionSize={100}
        cellThickness={0.5}
        sectionThickness={0.9}
        cellColor="#2e4337"
        sectionColor="#3d5747"
        fadeDistance={T.radius * 6}
        fadeStrength={1.6}
      />
    </group>
  );
}

function useShadowTexture() {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const g = c.getContext("2d");
    if (g) {
      const grad = g.createRadialGradient(32, 32, 4, 32, 32, 32);
      grad.addColorStop(0, "rgba(0,0,0,0.55)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
    }
    return new THREE.CanvasTexture(c);
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

const _label = new THREE.Vector3();
const WHEELS = [
  [1.45, 0.86],
  [1.45, -0.86],
  [-1.4, 0.86],
  [-1.4, -0.86],
] as const;

function Cars({
  R,
  ctlRef,
  labelsRef,
}: {
  R: Replay;
  ctlRef: RefObject<Control>;
  labelsRef: RefObject<(HTMLDivElement | null)[]>;
}) {
  const groups = useRef<(THREE.Group | null)[]>([]);
  const bodies = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  const pose = useMemo(() => newPose(), []);
  const shadow = useShadowTexture();

  // runs after the camera rig (mounted first), so labels track this frame's camera
  useFrame(({ camera, size }) => {
    const c = ctlRef.current;
    R.cars.forEach((car, i) => {
      const g = groups.current[i];
      if (!g) return;
      carPose(R, car, c.t, pose);
      g.position.copy(pose.pos);
      g.rotation.set(pose.bank, pose.yaw, pose.pitch, "YXZ");
      const out = car.crashed && c.t > car.end;
      const m = bodies.current[i];
      if (m) m.opacity = out ? 0.35 : 1;
      const l = labelsRef.current[i];
      if (l) {
        _label.copy(pose.pos).y += 3;
        _label.project(camera);
        const shown = _label.z < 1 && Math.abs(_label.x) < 1.2 && Math.abs(_label.y) < 1.2;
        l.style.visibility = shown ? "visible" : "hidden";
        l.style.transform = `translate(${((_label.x + 1) / 2) * size.width}px, ${((1 - _label.y) / 2) * size.height}px) translate(-50%, -50%)`;
        l.dataset.active = String(i === c.follow);
        l.style.opacity = out ? "0.4" : "1";
      }
    });
  });

  return (
    <>
      {R.cars.map((car, i) => (
        <group
          key={car.gen}
          ref={(g) => {
            groups.current[i] = g;
          }}
        >
          <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
            <planeGeometry args={[6.2, 3.4]} />
            <meshBasicMaterial map={shadow} transparent depthWrite={false} />
          </mesh>
          {WHEELS.map(([wx, wz]) => (
            <mesh key={`${wx}${wz}`} position={[wx, 0.34, wz]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.34, 0.34, 0.3, 14]} />
              <meshStandardMaterial color="#12110e" roughness={0.8} />
            </mesh>
          ))}
          <mesh position={[0, 0.55, 0]}>
            <boxGeometry args={[4.5, 0.42, 1.8]} />
            <meshStandardMaterial
              ref={(m) => {
                bodies.current[i] = m;
              }}
              color={car.color}
              roughness={0.55}
              metalness={0.1}
              transparent
            />
          </mesh>
          <mesh position={[-0.3, 0.94, 0]}>
            <boxGeometry args={[1.8, 0.38, 1.4]} />
            <meshStandardMaterial color="#12110e" roughness={0.4} />
          </mesh>
        </group>
      ))}
    </>
  );
}

/* ----------------------------------------------------------------------------
 * Rangefinders: what the network sees
 * ------------------------------------------------------------------------- */

// Evo Racing Sim's SensorConfig: SCR track-edge rangefinders, degrees from the car's heading,
// swept clockwise from its left (-90) to its right (+90), 200 m max. The replay doesn't log the
// readings, so they're re-measured here the same way TORCS does: distance from the car to the
// track's edges along each ray.
const RAY_DEG = [-90, -75, -60, -45, -30, -20, -15, -10, -5, 0, 5, 10, 15, 20, 30, 45, 60, 75, 90];
const RAY_RANGE = 200;
const RAY_LIFT = 0.7; // sensor height above the road
const _rayPose = newPose();
const _near = new THREE.Color(ACCENT);
const _far = new THREE.Color("#f6f3ec");
const _c = new THREE.Color();
const _m = new THREE.Matrix4();

function Rays({ R, ctlRef }: { R: Replay; ctlRef: RefObject<Control> }) {
  const T = R.track;
  const n = RAY_DEG.length;
  // both track edges as 2D polylines (maths coordinates) plus their height
  const edges = useMemo(() => {
    const e = { lx: new Float32Array(T.n), ly: new Float32Array(T.n), lz: new Float32Array(T.n), rx: new Float32Array(T.n), ry: new Float32Array(T.n), rz: new Float32Array(T.n) };
    const w = T.halfWidth;
    for (let i = 0; i < T.n; i++) {
      const nx = -Math.sin(T.heading[i]);
      const ny = Math.cos(T.heading[i]);
      const dz = w * Math.tan(T.bank[i]);
      e.lx[i] = T.x[i] + nx * w;
      e.ly[i] = T.y[i] + ny * w;
      e.lz[i] = T.z[i] + dz;
      e.rx[i] = T.x[i] - nx * w;
      e.ry[i] = T.y[i] - ny * w;
      e.rz[i] = T.z[i] - dz;
    }
    return e;
  }, [T]);
  const init = useMemo(
    () => ({
      points: Array.from({ length: n * 2 }, () => [0, 0, 0] as [number, number, number]),
      colors: Array.from({ length: n * 2 }, () => [1, 1, 1] as [number, number, number]),
    }),
    [n],
  );
  const pos = useMemo(() => new Float32Array(n * 6), [n]);
  const col = useMemo(() => new Float32Array(n * 6), [n]);
  const group = useRef<THREE.Group>(null);
  const line = useRef<LineSegments2>(null);
  const dots = useRef<THREE.InstancedMesh>(null);

  useFrame(() => {
    const c = ctlRef.current;
    const car = R.cars[c.follow];
    const g = group.current;
    if (!g) return;
    // only while the network is driving, and only when the car is on the road (TORCS reports
    // no readings off it)
    g.visible = c.rays && c.t < car.end;
    if (!g.visible) return;
    carPose(R, car, c.t, _rayPose);
    const ox = _rayPose.pos.x;
    const oy = -_rayPose.pos.z;
    const oz = _rayPose.pos.y + RAY_LIFT;
    const i0 = Math.floor((((_rayPose.s % T.length) + T.length) % T.length) / T.ds) % T.n;
    for (let k = 0; k < n; k++) {
      const ang = _rayPose.yaw - THREE.MathUtils.degToRad(RAY_DEG[k]);
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      let best = RAY_RANGE;
      let hz = NaN;
      // the stretch of road a 200 m ray can reach: just behind the car to ~210 m ahead
      for (let side = 0; side < 2; side++) {
        const ex = side ? edges.rx : edges.lx;
        const ey = side ? edges.ry : edges.ly;
        const ez = side ? edges.rz : edges.lz;
        for (let m = -5; m < 106; m++) {
          const a = (i0 + m + T.n) % T.n;
          const b = (a + 1) % T.n;
          const sx = ex[b] - ex[a];
          const sy = ey[b] - ey[a];
          const den = dx * sy - dy * sx;
          if (Math.abs(den) < 1e-9) continue;
          const qx = ex[a] - ox;
          const qy = ey[a] - oy;
          const t = (qx * sy - qy * sx) / den; // along the ray
          const u = (qx * dy - qy * dx) / den; // along the edge segment
          if (t > 0 && t < best && u >= 0 && u <= 1) {
            best = t;
            hz = ez[a] + (ez[b] - ez[a]) * u;
          }
        }
      }
      const hx = ox + dx * best;
      const hy = oy + dy * best;
      const z = Number.isNaN(hz) ? oz : hz + 0.15;
      pos.set([ox, oz, -oy, hx, z, -hy], k * 6);
      // close edges glow in the accent, open road fades to paper
      _c.copy(_near).lerp(_far, Math.min(best / 60, 1) ** 0.6);
      col.set([_c.r * 0.55, _c.g * 0.55, _c.b * 0.55, _c.r, _c.g, _c.b], k * 6);
      const d = dots.current;
      if (d) {
        _m.makeTranslation(hx, z, -hy);
        d.setMatrixAt(k, _m);
        d.setColorAt(k, _c);
      }
    }
    line.current?.geometry.setPositions(pos);
    line.current?.geometry.setColors(col);
    const d = dots.current;
    if (d) {
      d.instanceMatrix.needsUpdate = true;
      if (d.instanceColor) d.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group ref={group} visible={false}>
      <Line
        ref={line}
        points={init.points}
        vertexColors={init.colors}
        segments
        lineWidth={1.4}
        transparent
        opacity={0.8}
        depthWrite={false}
        toneMapped={false}
        frustumCulled={false}
      />
      <instancedMesh ref={dots} args={[undefined, undefined, n]} frustumCulled={false}>
        <sphereGeometry args={[0.2, 10, 8]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

const _pose = newPose();
const _desiredPos = new THREE.Vector3();
const _desiredTgt = new THREE.Vector3();
const _offset = new THREE.Vector3();

function Rig({
  R,
  ctlRef,
  fadeRef,
}: {
  R: Replay;
  ctlRef: RefObject<Control>;
  fadeRef: RefObject<HTMLDivElement | null>;
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const aspect = useThree((s) => s.size.width / Math.max(s.size.height, 1));
  const st = useRef({
    yaw: 0,
    started: false,
    clock: 0,
    blend: 1,
    view: "follow" as View,
    follow: -1,
    from: new THREE.Vector3(),
    fromTgt: new THREE.Vector3(),
    tgt: new THREE.Vector3(),
  });

  useFrame((_, delta) => {
    const c = ctlRef.current;
    const s = st.current;
    const dt = Math.min(delta, 0.25);
    const T = R.track;

    // playback: real time, looping
    c.t += dt;
    if (c.t > R.duration + 1) c.t = 0;
    if (c.pinned === null) c.follow = autoFollow(R, c.t);
    if (fadeRef.current) {
      const edge = Math.min(c.t / 0.5, (R.duration + 1 - c.t) / 0.5, 1);
      fadeRef.current.style.opacity = String(1 - Math.max(edge, 0));
    }

    // the camera moves on its own: a slow swing from one side of the chase car to the other,
    // or a slow turn around the whole track; none of it when the viewer prefers less motion
    if (!c.reduced) s.clock += dt;
    if (!c.dragging && !c.reduced && c.view === "overview") c.theta.overview += dt * 0.025;
    const swing = c.reduced ? 0 : 0.8 * Math.sin(s.clock * 0.11);

    const car = R.cars[c.follow];
    carPose(R, car, c.t, _pose);
    if (!s.started) s.yaw = _pose.yaw;
    s.yaw = lerpAngle(s.yaw, _pose.yaw, 1 - Math.exp(-dt * 2.2));

    const phi = c.phi[c.view];
    if (c.view === "follow") {
      const r = aspect < 1 ? 26 : 22;
      const az = s.yaw + Math.PI + c.theta.follow + swing;
      _offset.set(Math.cos(az) * Math.cos(phi), Math.sin(phi), -Math.sin(az) * Math.cos(phi)).multiplyScalar(r);
      _desiredTgt.copy(_pose.pos).y += 1.1;
      _desiredPos.copy(_desiredTgt).add(_offset);
    } else {
      const vfov = THREE.MathUtils.degToRad(camera.fov);
      const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
      const r = (T.radius * 0.86) / Math.sin(Math.min(vfov, hfov) / 2);
      const az = -Math.PI / 2 + 0.5 + c.theta.overview;
      _offset.set(Math.cos(az) * Math.cos(phi), Math.sin(phi), -Math.sin(az) * Math.cos(phi)).multiplyScalar(r);
      // aim a little in front of the centre so the track sits above the bottom HUD
      _desiredTgt.set(Math.cos(az), 0, -Math.sin(az)).multiplyScalar(T.radius * 0.2).add(T.center);
      _desiredPos.copy(_desiredTgt).add(_offset);
    }

    if (!s.started) {
      s.started = true;
      s.view = c.view;
      s.follow = c.follow;
      camera.position.copy(_desiredPos);
      s.tgt.copy(_desiredTgt);
    }
    if (c.view !== s.view || (c.view === "follow" && c.follow !== s.follow)) {
      s.from.copy(camera.position);
      s.fromTgt.copy(s.tgt);
      s.blend = 0;
      s.view = c.view;
      s.follow = c.follow;
    }
    if (s.blend < 1) {
      s.blend = Math.min(1, s.blend + dt / (c.reduced ? 0.6 : 1.6));
      const e = ease(s.blend);
      camera.position.lerpVectors(s.from, _desiredPos, e);
      s.tgt.lerpVectors(s.fromTgt, _desiredTgt, e);
    } else {
      camera.position.copy(_desiredPos);
      s.tgt.copy(_desiredTgt);
    }
    camera.lookAt(s.tgt);
    camera.updateMatrixWorld();
  });
  return null;
}

/* ----------------------------------------------------------------------------
 * Component
 * ------------------------------------------------------------------------- */

type Hud = {
  t: number;
  follow: number;
  pinned: boolean;
  speed: number;
  gear: number;
  view: View;
  rays: boolean;
};

const fmt = (v: number) => `${v.toFixed(2)}s`;

export default function RacingReplay3D() {
  const rootRef = useRef<HTMLDivElement>(null);
  const fadeRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<(HTMLDivElement | null)[]>([]);
  const [replay, setReplay] = useState<Replay | null>(null);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(true);
  const [reduced] = useState(
    () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
  );
  const ctlRef = useRef<Control>({
    t: 0,
    follow: 0,
    pinned: null,
    view: reduced ? "overview" : "follow",
    theta: { follow: 0, overview: 0 },
    phi: { follow: 0.36, overview: 0.95 },
    dragging: false,
    reduced,
    rays: true,
  });
  const [hud, setHud] = useState<Hud>({ t: 0, follow: 0, pinned: false, speed: 0, gear: 0, view: reduced ? "overview" : "follow", rays: true });

  useEffect(() => {
    let disposed = false;
    fetch(DATA_URL)
      .then((r) => (r.ok ? (r.json() as Promise<Raw>) : Promise.reject(new Error(String(r.status)))))
      .then((raw) => {
        if (disposed) return;
        const R = prepare(raw);
        ctlRef.current.follow = autoFollow(R, 0);
        setReplay(R);
      })
      .catch(() => !disposed && setFailed(true));
    return () => {
      disposed = true;
    };
  }, []);

  // render only while on screen and the tab is visible
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let inView = true;
    const update = () => setActive(inView && document.visibilityState === "visible");
    const io = new IntersectionObserver(
      (entries) => {
        inView = entries.some((e) => e.isIntersecting);
        update();
      },
      { threshold: 0.02 },
    );
    io.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  // the HUD reads the playback state a few times a second
  useEffect(() => {
    if (!replay || !active) return;
    const pose = newPose();
    const id = window.setInterval(() => {
      const c = ctlRef.current;
      carPose(replay, replay.cars[c.follow], c.t, pose);
      setHud({
        t: c.t,
        follow: c.follow,
        pinned: c.pinned !== null,
        speed: pose.speed,
        gear: pose.gear,
        view: c.view,
        rays: c.rays,
      });
    }, 120);
    return () => window.clearInterval(id);
  }, [replay, active]);

  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button")) return;
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    ctlRef.current.dragging = true;
    if (e.pointerType !== "touch") (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const c = ctlRef.current;
    c.theta[c.view] -= (e.clientX - d.x) * 0.006;
    if (e.pointerType !== "touch") {
      const lo = c.view === "follow" ? 0.06 : 0.25;
      c.phi[c.view] = Math.min(1.35, Math.max(lo, c.phi[c.view] + (e.clientY - d.y) * 0.004));
    }
    d.x = e.clientX;
    d.y = e.clientY;
  };
  const endDrag = () => {
    drag.current = null;
    ctlRef.current.dragging = false;
  };

  const setView = (v: View) => {
    ctlRef.current.view = v;
    setHud((h) => ({ ...h, view: v }));
  };
  const toggleRays = () => {
    const c = ctlRef.current;
    c.rays = !c.rays;
    setHud((h) => ({ ...h, rays: c.rays }));
  };
  const pick = (i: number) => {
    const c = ctlRef.current;
    c.pinned = c.pinned === i ? null : i;
    if (c.pinned !== null) c.follow = i;
    if (c.view === "overview") c.view = "follow";
    setHud((h) => ({ ...h, follow: c.follow, pinned: c.pinned !== null, view: c.view }));
  };

  const followed = replay?.cars[hud.follow];
  const lapText = !followed
    ? "—"
    : hud.t >= followed.end
      ? followed.crashed
        ? "Off track"
        : fmt(followed.lap ?? followed.end)
      : `${hud.t.toFixed(1)}s`;

  return (
    <div
      ref={rootRef}
      className="relative size-full cursor-grab select-none overflow-hidden text-white active:cursor-grabbing"
      style={{ backgroundColor: BG, touchAction: "pan-y" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      role="region"
      aria-label="3D replay of evolved neural-network drivers racing in TORCS"
    >
      {replay && (
        <Canvas
          className="absolute inset-0"
          frameloop={active ? "always" : "never"}
          dpr={[1, 1.75]}
          camera={{ fov: 38, near: 0.5, far: 6000, position: [0, 200, 400] }}
          gl={{ antialias: true, powerPreference: "high-performance" }}
          style={{ touchAction: "pan-y" }}
        >
          <color attach="background" args={[BG]} />
          <fog attach="fog" args={[BG, replay.track.radius * 3, replay.track.radius * 7]} />
          <hemisphereLight args={["#f6f3ec", "#24362b", 1.4]} />
          <directionalLight position={[300, 420, 160]} intensity={1.6} />
          <TrackModel T={replay.track} />
          <Rig R={replay} ctlRef={ctlRef} fadeRef={fadeRef} />
          <Cars R={replay} ctlRef={ctlRef} labelsRef={labelsRef} />
          <Rays R={replay} ctlRef={ctlRef} />
        </Canvas>
      )}
      {replay && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {replay.cars.map((car, i) => (
            <div
              key={car.gen}
              ref={(d) => {
                labelsRef.current[i] = d;
              }}
              data-active="false"
              className="invisible absolute left-0 top-0 whitespace-nowrap rounded-full bg-black/45 px-1.5 py-px font-mono text-[10px] uppercase tracking-[0.08em] text-white/80 backdrop-blur-sm data-[active=true]:text-[#ff6a2e]"
            >
              G{car.gen}
            </div>
          ))}
        </div>
      )}
      <div ref={fadeRef} className="pointer-events-none absolute inset-0 opacity-0" style={{ backgroundColor: BG }} />

      {!replay && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center font-mono text-[11px] uppercase tracking-[0.08em] text-white/45">
          {failed ? "Replay unavailable" : "Loading replay"}
        </div>
      )}

      {replay && followed && (
        <>
          {/* readout: under the 2D/3D switch on phones, top-right from sm up */}
          <div className="pointer-events-none absolute left-3 top-12 flex gap-x-4 font-mono text-xs uppercase tracking-wider sm:left-auto sm:right-4 sm:top-4 sm:gap-x-5">
            <Stat label="Driver" value={`Gen ${followed.gen}`} accent={followed.color === ACCENT} />
            <Stat label="Lap" value={lapText} />
            <Stat label="Speed" value={`${Math.round(hud.speed)} km/h`} />
            <Stat label="Gear" value={hud.gear > 0 ? String(hud.gear) : "N"} className="max-[380px]:hidden" />
          </div>

          {/* bottom: the five drivers, camera */}
          <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-3 sm:inset-x-4 sm:bottom-4">
            <div className="font-mono text-[10px] uppercase tracking-wider">
              <div className="mb-1.5 text-white/45 max-sm:hidden">
                Best of {replay.population} cars, from {replay.generations} generations
              </div>
              <ul className="flex flex-col gap-px" aria-label="Drivers in this replay">
                {[...replay.cars]
                  .map((c, i) => ({ c, i }))
                  .sort((a, b) => b.c.gen - a.c.gen)
                  .map(({ c, i }) => {
                    const done = hud.t >= c.end;
                    const result = done
                      ? c.crashed
                        ? `off · ${(c.dist / 1000).toFixed(2)} km`
                        : fmt(c.lap ?? c.end)
                      : `${Math.round(Math.min(Math.max((carS(replay, c, hud.t) - replay.track.length) / replay.track.length, 0), 1) * 100)}%`;
                    const on = i === hud.follow;
                    return (
                      <li key={c.gen}>
                        <button
                          type="button"
                          onClick={() => pick(i)}
                          aria-pressed={on && hud.pinned}
                          title={on && hud.pinned ? "Back to automatic camera" : `Follow generation ${c.gen}`}
                          className={`flex h-[22px] w-full items-center gap-2 rounded px-1.5 text-left transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#ff6a2e] ${
                            on ? "bg-white/10" : ""
                          }`}
                        >
                          <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
                          <span className={`w-14 ${on ? "text-white" : "text-white/70"}`}>Gen {c.gen}</span>
                          <span className={`w-[4.5rem] tabular-nums ${done && !c.crashed ? "text-white" : "text-white/50"}`}>
                            {result}
                          </span>
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </div>
            <div className="flex flex-col items-end gap-2 font-mono text-[10px] uppercase tracking-wider">
              <span className="text-right text-white/45 max-sm:hidden">
                Recorded in TORCS · {replay.track.name} · {(replay.track.length / 1000).toFixed(2)} km
                <br />
                {hud.pinned ? "Following your pick" : "Camera follows the best car still racing"} · drag to orbit
                {hud.rays && (
                  <>
                    <br />
                    Lines: the 19 rangefinders its network sees
                  </>
                )}
              </span>
              <div className="flex gap-1.5">
                <div className="flex rounded-md border border-white/15 bg-black/20 backdrop-blur-sm" role="group" aria-label="Sensors">
                  <Seg active={hud.rays} onClick={toggleRays}>
                    Rays
                  </Seg>
                </div>
                <div className="flex rounded-md border border-white/15 bg-black/20 backdrop-blur-sm" role="group" aria-label="Camera">
                  <Seg active={hud.view === "follow"} onClick={() => setView("follow")}>
                    Chase
                  </Seg>
                  <Seg active={hud.view === "overview"} onClick={() => setView("overview")}>
                    Track
                  </Seg>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function carS(R: Replay, c: Car, t: number) {
  const f = Math.min(Math.max(t * R.hz, 0), c.s.length - 1);
  const i = Math.min(Math.floor(f), c.s.length - 2);
  return c.s[i] + (c.s[i + 1] - c.s[i]) * (f - i);
}

function Stat({ label, value, accent, className = "" }: { label: string; value: string; accent?: boolean; className?: string }) {
  return (
    <div className={`flex flex-col gap-0.5 ${className}`}>
      <span className="text-[10px] text-white/45">{label}</span>
      <span className={`whitespace-nowrap tabular-nums ${accent ? "text-[#ff6a2e]" : "text-white"}`}>{value}</span>
    </div>
  );
}

function Seg({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`h-7 px-2.5 uppercase tracking-wider transition-colors first:rounded-l-[5px] last:rounded-r-[5px] focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-[#ff6a2e] ${
        active ? "bg-white text-[#1d2a22]" : "text-white/80 hover:bg-white/10"
      }`}
    >
      {children}
    </button>
  );
}
