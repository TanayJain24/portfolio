"use client";

/**
 * RacingGenerations-3D, replayed in 3D.
 *
 * TORCS can't run in a browser, so this plays back a real race recorded from it: the best
 * driver of generations 1, 10, 50, 157 and 912 of an RacingGenerations-3D run, raced together as
 * ghost cars (no contact, same grid spot) in TORCS 1.3.7 on g-track-1 and logged every 20 ms
 * of race time. TORCS's SCR interface reports where a car is along and across the track
 * (distFromStart, trackPos) and its angle to the track axis, never x/y/z, so poses are put
 * back on the track's centre line, elevation and banking rebuilt from the TORCS track file —
 * the same mapping RacingGenerations-3D's own dashboard uses (simulation/track_geometry.py).
 * Data: /public/demos/racing3d/replay.json (10 Hz, interpolated here). The same race also logged
 * what every car's network saw and did (brain.ts), which drives the rays and the Brain panel.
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
import {
  brainSize,
  brainState,
  drawBrain,
  N_RAYS,
  prepareBrain,
  type Brain,
  type BrainCanvas,
  type BrainView,
  type RawBrain,
} from "./brain";

const DATA_URL = "/demos/racing3d/replay.json";
const BRAIN_URL = "/demos/racing3d/brain.json";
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
  end: number; // replay time of the last tick the network drove (SCR's own clock runs ~1 s ahead)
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
  brain: boolean;
  shift: { x: number; y: number }; // px to move the picture by, so the Brain panel doesn't cover the car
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

// RacingGenerations-3D's SensorConfig: SCR track-edge rangefinders, degrees from the car's heading,
// swept clockwise from its left (-90) to its right (+90), 200 m max. Each ray's length is the
// reading TORCS gave the network on that tick, as recorded (none when the car is off the road);
// only the direction and the height of the far end are worked out here.
const RAY_DEG = [-90, -75, -60, -45, -30, -20, -15, -10, -5, 0, 5, 10, 15, 20, 30, 45, 60, 75, 90];
const RAY_LIFT = 0.7; // sensor height above the road
const _rayPose = newPose();
const _near = new THREE.Color(ACCENT);
const _far = new THREE.Color("#f6f3ec");
const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _hidden = new THREE.Matrix4().makeScale(0, 0, 0);

function Rays({ R, B, ctlRef }: { R: Replay; B: Brain; ctlRef: RefObject<Control> }) {
  const T = R.track;
  const n = RAY_DEG.length;
  const init = useMemo(
    () => ({
      points: Array.from({ length: n * 2 }, () => [0, 0, 0] as [number, number, number]),
      colors: Array.from({ length: n * 2 }, () => [1, 1, 1] as [number, number, number]),
    }),
    [n],
  );
  const pos = useMemo(() => new Float32Array(n * 6), [n]);
  const col = useMemo(() => new Float32Array(n * 6), [n]);
  const st = useMemo(() => new Float32Array(B.width), [B]);
  const group = useRef<THREE.Group>(null);
  const line = useRef<LineSegments2>(null);
  const dots = useRef<THREE.InstancedMesh>(null);

  useFrame(() => {
    const c = ctlRef.current;
    const car = R.cars[c.follow];
    const g = group.current;
    if (!g) return;
    const bc = B.cars[c.follow];
    // only while the network is driving
    g.visible = c.rays && c.t * R.hz <= bc.end;
    if (!g.visible) return;
    carPose(R, car, c.t, _rayPose);
    brainState(B, bc, c.t * R.hz, st);
    const ox = _rayPose.pos.x;
    const oy = -_rayPose.pos.z;
    const oz = _rayPose.pos.y + RAY_LIFT;
    const i0 = Math.floor((((_rayPose.s % T.length) + T.length) % T.length) / T.ds) % T.n;
    const d = dots.current;
    for (let k = 0; k < n; k++) {
      const len = st[k];
      if (len < 0 || k >= N_RAYS) {
        pos.fill(0, k * 6, k * 6 + 6);
        d?.setMatrixAt(k, _hidden);
        continue;
      }
      const ang = _rayPose.yaw - THREE.MathUtils.degToRad(RAY_DEG[k]);
      const hx = ox + Math.cos(ang) * len;
      const hy = oy + Math.sin(ang) * len;
      // the far end sits on the road edge: take its height from the nearest centre-line sample
      // (the stretch a 200 m ray can reach, just behind the car to ~210 m ahead)
      let bj = i0;
      let bd = Infinity;
      for (let m = -5; m < 106; m++) {
        const j = (i0 + m + T.n) % T.n;
        const dd = (T.x[j] - hx) ** 2 + (T.y[j] - hy) ** 2;
        if (dd < bd) {
          bd = dd;
          bj = j;
        }
      }
      const u = -(hx - T.x[bj]) * Math.sin(T.heading[bj]) + (hy - T.y[bj]) * Math.cos(T.heading[bj]);
      const z = T.z[bj] + Math.max(-T.halfWidth, Math.min(T.halfWidth, u)) * Math.tan(T.bank[bj]) + 0.15;
      pos.set([ox, oz, -oy, hx, z, -hy], k * 6);
      // close edges glow in the accent, open road fades to paper
      _c.copy(_near).lerp(_far, Math.min(len / 60, 1) ** 0.6);
      col.set([_c.r * 0.55, _c.g * 0.55, _c.b * 0.55, _c.r, _c.g, _c.b], k * 6);
      if (d) {
        _m.makeTranslation(hx, z, -hy);
        d.setMatrixAt(k, _m);
        d.setColorAt(k, _c);
      }
    }
    line.current?.geometry.setPositions(pos);
    line.current?.geometry.setColors(col);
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
  const size = useThree((s) => s.size);
  const aspect = size.width / Math.max(size.height, 1);
  const st = useRef({
    sx: 0,
    sy: 0,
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

    // with the Brain panel open, slide the picture into the space it leaves free
    const k = 1 - Math.exp(-dt * (c.reduced ? 30 : 5));
    s.sx += (c.shift.x - s.sx) * k;
    s.sy += (c.shift.y - s.sy) * k;
    if (Math.abs(s.sx) + Math.abs(s.sy) > 0.5) {
      camera.setViewOffset(size.width, size.height, s.sx, s.sy, size.width, size.height);
    } else if (camera.view?.enabled) {
      camera.clearViewOffset();
    }
  });
  return null;
}

/** Draws the followed car's network into the Brain panel's canvas, in step with the scene. */
function BrainDraw({
  R,
  B,
  ctlRef,
  canvasRef,
  sizeRef,
  view,
}: {
  R: Replay;
  B: Brain;
  ctlRef: RefObject<Control>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  sizeRef: RefObject<BrainCanvas>;
  view: BrainView;
}) {
  const st = useMemo(() => new Float32Array(B.width), [B]);
  useFrame(() => {
    const c = ctlRef.current;
    const ctx = c.brain ? canvasRef.current?.getContext("2d") : null;
    if (!ctx) return;
    const car = R.cars[c.follow];
    const bc = B.cars[c.follow];
    // once the run is over, hold its last state, dimmed
    const f = Math.min(c.t * R.hz, bc.end);
    brainState(B, bc, f, st);
    const gear = car.g[Math.min(Math.round(f), car.g.length - 1)];
    drawBrain(ctx, sizeRef.current, view, B, bc, st, gear, c.t * R.hz > bc.end);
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
  brain: boolean;
};

const fmt = (v: number) => `${v.toFixed(2)}s`;
const COMPACT_TOP = 124; // px: the top readout and the driver row on phones end about here
// The Brain column sits between the HUD (top) and the captions + buttons
// (bottom); its height is whatever is left, so it never runs into either.
const COLUMN_TOP = 64;
const COLUMN_BOTTOM = 104;
const COLUMN_CHROME = 92; // the column's padding, two-line header and footer
const COMPACT_BOTTOM = 52; // the compact Brain panel sits above the camera buttons

export default function RacingReplay3D() {
  const rootRef = useRef<HTMLDivElement>(null);
  const fadeRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<(HTMLDivElement | null)[]>([]);
  const panelRef = useRef<HTMLDivElement>(null);
  const brainCanvasRef = useRef<HTMLCanvasElement>(null);
  const brainSizeRef = useRef<BrainCanvas>({ w: 1, h: 1, dpr: 1 });
  const [replay, setReplay] = useState<Replay | null>(null);
  const [brain, setBrain] = useState<Brain | null>(null);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(true);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [reduced] = useState(
    () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
  );
  // the network panel starts open on desktop; on phones it's an overlay you open
  const [brainDefault] = useState(
    () => typeof window !== "undefined" && !!window.matchMedia?.("(min-width: 1024px)").matches,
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
    brain: brainDefault,
    shift: { x: 0, y: 0 },
  });
  const [hud, setHud] = useState<Hud>({
    t: 0,
    follow: 0,
    pinned: false,
    speed: 0,
    gear: 0,
    view: reduced ? "overview" : "follow",
    rays: true,
    brain: brainDefault,
  });

  useEffect(() => {
    let disposed = false;
    const json = <T,>(url: string) =>
      fetch(url).then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(String(r.status)))));
    json<Raw>(DATA_URL)
      .then((raw) => {
        if (disposed) return;
        const R = prepare(raw);
        ctlRef.current.follow = autoFollow(R, 0);
        setReplay(R);
      })
      .catch(() => !disposed && setFailed(true));
    // the network log is optional: without it the replay still plays, minus rays and panel
    json<RawBrain>(BRAIN_URL)
      .then((raw) => !disposed && setBrain(prepareBrain(raw)))
      .catch(() => {});
    return () => {
      disposed = true;
    };
  }, []);

  // the panel's layout follows the demo's size: a column beside the car, or a strip under it
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const r = e.contentRect;
      setBox((b) => (b.w === Math.round(r.width) && b.h === Math.round(r.height) ? b : { w: Math.round(r.width), h: Math.round(r.height) }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const columnRoom = box.h - COLUMN_TOP - COLUMN_BOTTOM - COLUMN_CHROME;
  const brainView: BrainView = box.w >= 560 && columnRoom >= 236 ? "wide" : "compact";
  const canvasSize = brainSize(brainView, box.w - 44, columnRoom);
  const brainOpen = !!brain && hud.brain;
  const compactOpen = brainOpen && brainView === "compact";

  // size the panel's canvas, and move the 3D picture out from under the panel
  useEffect(() => {
    const c = ctlRef.current;
    const cv = brainCanvasRef.current;
    const root = rootRef.current;
    const panel = panelRef.current;
    if (!brainOpen || !cv || !root || !panel) {
      c.shift = { x: 0, y: 0 };
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(canvasSize.w * dpr);
    cv.height = Math.round(canvasSize.h * dpr);
    brainSizeRef.current = { w: canvasSize.w, h: canvasSize.h, dpr };
    const r = root.getBoundingClientRect();
    const q = panel.getBoundingClientRect();
    if (brainView === "wide") {
      c.shift = { x: (r.width - (q.left - r.left)) / 2, y: 0 };
    } else {
      const free = (COMPACT_TOP + (q.top - r.top)) / 2;
      c.shift = { x: 0, y: Math.max(r.height / 2 - free, 0) };
    }
  }, [brainOpen, brainView, canvasSize.w, canvasSize.h, box, replay]);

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
        brain: c.brain,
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
  const toggleBrain = () => {
    const c = ctlRef.current;
    c.brain = !c.brain;
    setHud((h) => ({ ...h, brain: c.brain }));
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
    ? "-"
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
          {brain && <Rays R={replay} B={brain} ctlRef={ctlRef} />}
          {brain && (
            <BrainDraw
              R={replay}
              B={brain}
              ctlRef={ctlRef}
              canvasRef={brainCanvasRef}
              sizeRef={brainSizeRef}
              view={brainView}
            />
          )}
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

          {/* the followed car's network: a column on the right, or a strip above the buttons */}
          {brainOpen && (
            <div
              ref={panelRef}
              className={`pointer-events-none absolute rounded-xl border border-white/10 bg-black/35 font-mono text-[10px] uppercase tracking-wider backdrop-blur-md ${
                brainView === "wide" ? "right-4 p-2.5" : "inset-x-3 p-2.5"
              }`}
              style={brainView === "wide" ? { top: COLUMN_TOP } : { bottom: COMPACT_BOTTOM }}
              aria-label={`Neural network of generation ${followed.gen}, live`}
              role="img"
            >
              <div className={`mb-2 flex whitespace-nowrap ${brainView === "wide" ? "flex-col gap-0.5" : "items-baseline justify-between gap-3"}`}>
                <span className="text-white/45">
                  Network · <span className={followed.color === ACCENT ? "text-[#ff6a2e]" : "text-white"}>Gen {followed.gen}</span>
                </span>
                <span className="text-white/45">
                  {hud.t * replay.hz > brain.cars[hud.follow].end ? (followed.crashed ? "Off track · last state" : "Finished · last state") : "25 → 16 → 16 → 4"}
                </span>
              </div>
              <canvas ref={brainCanvasRef} className="block" style={{ width: canvasSize.w, height: canvasSize.h }} />
              {brainView === "wide" && (
                <div className="mt-2 text-white/45">
                  Edges: weight × input <span className="text-[#ff6a2e]">+</span> <span className="text-[#f6f3ec]">−</span>
                </div>
              )}
            </div>
          )}

          {/* with the Brain strip open on a phone, the drivers move up to a row of chips */}
          {compactOpen && (
            <ul
              className="absolute inset-x-3 flex flex-wrap gap-1 font-mono text-[10px] uppercase tracking-wider"
              style={{ top: 88 }}
              aria-label="Drivers in this replay"
            >
              {[...replay.cars]
                .map((c, i) => ({ c, i }))
                .sort((a, b) => b.c.gen - a.c.gen)
                .map(({ c, i }) => {
                  const on = i === hud.follow;
                  const out = hud.t >= c.end && c.crashed;
                  return (
                    <li key={c.gen}>
                      <button
                        type="button"
                        onClick={() => pick(i)}
                        aria-pressed={on && hud.pinned}
                        title={on && hud.pinned ? "Back to automatic camera" : `Follow generation ${c.gen}`}
                        className={`flex h-6 items-center gap-1.5 rounded-full border px-2 backdrop-blur-sm transition-colors ${
                          on ? "border-white/40 bg-white/15 text-white" : "border-white/10 bg-black/25 text-white/70"
                        } ${out ? "opacity-50" : ""}`}
                      >
                        <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
                        G{c.gen}
                      </button>
                    </li>
                  );
                })}
            </ul>
          )}

          {/* bottom: the five drivers, camera */}
          <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-3 sm:inset-x-4 sm:bottom-4">
            <div className={`font-mono text-[10px] uppercase tracking-wider ${compactOpen ? "hidden" : ""}`}>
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
            <div className="ml-auto flex flex-col items-end gap-2 font-mono text-[10px] uppercase tracking-wider">
              <span className={`text-right text-white/45 max-sm:hidden ${compactOpen ? "hidden" : ""}`}>
                Recorded in TORCS · {replay.track.name} · {(replay.track.length / 1000).toFixed(2)} km
                <br />
                {hud.pinned ? "Following your pick" : "Camera follows the best car still racing"} · drag to orbit
                {hud.rays && !brainOpen && (
                  <>
                    <br />
                    Lines: the 19 rangefinder readings its network got
                  </>
                )}
              </span>
              <div className={`flex gap-1.5 ${compactOpen ? "" : "max-sm:flex-col max-sm:items-end"}`}>
                <div className="flex rounded-md border border-white/15 bg-black/20 backdrop-blur-sm" role="group" aria-label="Overlays">
                  <Seg active={hud.rays} onClick={toggleRays}>
                    Rays
                  </Seg>
                  {brain && (
                    <Seg active={hud.brain} onClick={toggleBrain}>
                      Brain
                    </Seg>
                  )}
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
