"use client";

/**
 * Everything inside the <Canvas>: the scan, the adaptive grid, the clipping
 * box, measurement / calibration overlays and the camera rig. Ported from the
 * original app's ModelScene, AdaptiveGrid, ClippingPlanes and MeasurementTool,
 * with sizes derived from the loaded model's bounds instead of the original's
 * fixed 50-unit lecture-hall scale, so the same rig frames both the lecture
 * hall scan and the much smaller PVC frame.
 */

import { type ComponentRef, type Dispatch, Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { type ThreeEvent, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  type Action,
  type Axis,
  type Clip,
  type Measurement,
  type ModelId,
  type Vec3,
  type ViewerState,
  distance,
  formatLength,
  METERS_PER,
  modelInfo,
} from "./state";

const DRACO_PATH = "/demos/rov/draco/";
export const ACCENT = "#ff6a2e";
const AXES: Axis[] = ["x", "y", "z"];
const noRaycast = () => null;

type ControlsRef = ComponentRef<typeof OrbitControls>;

/* ----------------------------------------------------------------------------
 * Clipping — six planes forming a box, like the original ClippingPlanes.tsx,
 * but normalised to the scan's bounds and applied to the scan only (so the
 * grid and the measurement overlays stay put while you cut).
 * ------------------------------------------------------------------------- */

export function makePlanes() {
  return AXES.flatMap((a) => {
    const n = new THREE.Vector3();
    n[a] = 1;
    return [new THREE.Plane(n.clone(), 0), new THREE.Plane(n.clone().negate(), 0)];
  });
}

export function clipBounds(box: THREE.Box3, clip: Clip) {
  const c = box.getCenter(new THREE.Vector3());
  const h = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const min = new THREE.Vector3();
  const max = new THREE.Vector3();
  for (const a of AXES) {
    const [lo, hi] = clip[a];
    min[a] = c[a] + Math.min(lo, hi) * h[a];
    max[a] = c[a] + Math.max(lo, hi) * h[a];
  }
  return new THREE.Box3(min, max);
}

function updatePlanes(planes: THREE.Plane[], box: THREE.Box3, clip: Clip) {
  const b = clipBounds(box, clip);
  const eps = box.getSize(new THREE.Vector3()).length() * 1e-4;
  AXES.forEach((a, i) => {
    planes[i * 2].constant = -b.min[a] + eps; // keeps a >= min
    planes[i * 2 + 1].constant = b.max[a] + eps; // keeps a <= max
  });
}

/* ----------------------------------------------------------------------------
 * The scan
 * ------------------------------------------------------------------------- */

// The demo unmounts when scrolled away, and switching scans unmounts the old
// one; free its GPU copy and the loader cache then. Deferred a tick so
// StrictMode's simulated unmount doesn't drop a model that's about to be used
// again. Counted per URL, since each scan loads independently.
const mounted = new Map<string, number>();

// One shared Draco decoder (a web worker pool) for every scan.
let draco: DRACOLoader | null = null;
const withDraco = (loader: GLTFLoader) => {
  if (!draco) draco = new DRACOLoader().setDecoderPath(DRACO_PATH);
  loader.setDRACOLoader(draco);
};

/** Byte-level download progress for the scan being fetched, for the loader UI. */
export type LoadProgress = { url: string; loaded: number; total: number };
const progressListeners = new Set<(p: LoadProgress) => void>();
export function onLoadProgress(fn: (p: LoadProgress) => void) {
  progressListeners.add(fn);
  return () => {
    progressListeners.delete(fn);
  };
}

function disposeObject(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
  });
}

interface ModelProps {
  id: ModelId;
  wireframe: boolean;
  planes: THREE.Plane[];
  clipping: boolean;
  picking: boolean;
  onPick: (p: Vec3) => void;
  onHover: (p: THREE.Vector3 | null) => void;
  onBounds: (id: ModelId, box: THREE.Box3) => void;
}

function Model({ id, wireframe, planes, clipping, picking, onPick, onHover, onBounds }: ModelProps) {
  const url = modelInfo(id).url;
  const { scene } = useLoader(GLTFLoader, url, withDraco, (e) => {
    for (const fn of progressListeners) fn({ url, loaded: e.loaded, total: e.total });
  });
  const invalidate = useThree((s) => s.invalidate);
  const originals = useRef(new Map<THREE.Mesh, THREE.Material | THREE.Material[]>());

  // Centre on the origin, resting on y = 0.
  const { offset, box } = useMemo(() => {
    const raw = new THREE.Box3().setFromObject(scene);
    const centre = raw.getCenter(new THREE.Vector3());
    const off = new THREE.Vector3(-centre.x, -raw.min.y, -centre.z);
    return { offset: off.toArray() as Vec3, box: raw.clone().translate(off) };
  }, [scene]);

  useEffect(() => onBounds(id, box), [box, id, onBounds]);

  // Wireframe swaps in a flat translucent line material so the topology reads
  // clearly instead of disappearing under the texture.
  const wireMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#dfe7ee",
        wireframe: true,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      }),
    [],
  );
  useEffect(() => () => wireMaterial.dispose(), [wireMaterial]);

  useEffect(() => {
    mounted.set(url, (mounted.get(url) ?? 0) + 1);
    return () => {
      mounted.set(url, (mounted.get(url) ?? 1) - 1);
      setTimeout(() => {
        if ((mounted.get(url) ?? 0) > 0) return;
        disposeObject(scene);
        useLoader.clear(GLTFLoader, url);
      });
    };
  }, [scene, url]);

  useEffect(() => {
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (!originals.current.has(mesh)) originals.current.set(mesh, mesh.material);
      const original = originals.current.get(mesh)!;
      const list = Array.isArray(original) ? original : [original];
      for (const m of [...list, wireMaterial]) {
        const next = clipping ? planes : null;
        if (m.clippingPlanes !== next) {
          m.clippingPlanes = next;
          m.needsUpdate = true;
        }
        m.side = THREE.DoubleSide;
      }
      mesh.material = wireframe ? wireMaterial : original;
    });
    invalidate();
  }, [clipping, invalidate, planes, scene, wireMaterial, wireframe]);

  // Raycasts don't know about clipping, so skip hits in the cut-away part.
  const visibleHit = (e: ThreeEvent<PointerEvent | MouseEvent>) =>
    e.intersections.find((i) => !clipping || planes.every((p) => p.distanceToPoint(i.point) >= -1e-6));

  return (
    <group position={offset}>
      <primitive
        object={scene}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          if (!picking || e.delta > 4) return; // ignore the click that ends an orbit drag
          e.stopPropagation();
          const hit = visibleHit(e);
          if (hit) onPick([hit.point.x, hit.point.y, hit.point.z]);
        }}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => {
          if (!picking || e.pointerType === "touch") return;
          onHover(visibleHit(e)?.point ?? null);
        }}
        onPointerOut={() => onHover(null)}
      />
    </group>
  );
}

/* ----------------------------------------------------------------------------
 * Adaptive grid — the original's 3D lattice, sized to the scan. Lines fade with
 * zoom; a fine floor grid fades in as you get close. After calibration the
 * cells snap to round real-world sizes.
 * ------------------------------------------------------------------------- */

/** 1, 2 or 5 × 10^k, the largest not above `v`. */
export function niceStep(v: number) {
  const p = 10 ** Math.floor(Math.log10(v));
  const f = v / p;
  return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p;
}

function lerpClamp(v: number, inA: number, inB: number, outA: number, outB: number) {
  const t = Math.min(1, Math.max(0, (v - inA) / (inB - inA)));
  return outA + (outB - outA) * t;
}

function AdaptiveGrid({ box, cell }: { box: THREE.Box3; cell: number }) {
  const controls = useThree((s) => s.controls) as ControlsRef | null;
  const maxDim = useMemo(() => {
    const s = box.getSize(new THREE.Vector3());
    return Math.max(s.x, s.y, s.z);
  }, [box]);

  const { lattice, floor, fine } = useMemo(() => {
    const snap = (v: number, f: (n: number) => number) => f(v / cell - 1e-6) * cell;
    const x0 = snap(box.min.x, Math.floor), x1 = snap(box.max.x, Math.ceil);
    const z0 = snap(box.min.z, Math.floor), z1 = snap(box.max.z, Math.ceil);
    const y0 = 0, y1 = snap(box.max.y, Math.ceil);
    const steps = (a: number, b: number, s: number) => {
      const out: number[] = [];
      for (let v = a; v <= b + s * 0.01; v += s) out.push(v);
      return out;
    };
    const xs = steps(x0, x1, cell), ys = steps(y0, y1, cell), zs = steps(z0, z1, cell);

    const lat: number[] = [];
    for (const y of ys.slice(1)) for (const z of zs) lat.push(x0, y, z, x1, y, z);
    for (const x of xs) for (const z of zs) lat.push(x, y0, z, x, y1, z);
    for (const x of xs) for (const y of ys.slice(1)) lat.push(x, y, z0, x, y, z1);

    // Floor extends two cells past the lattice.
    const fx0 = x0 - 2 * cell, fx1 = x1 + 2 * cell, fz0 = z0 - 2 * cell, fz1 = z1 + 2 * cell;
    const fl: number[] = [];
    for (const x of steps(fx0, fx1, cell)) fl.push(x, 0, fz0, x, 0, fz1);
    for (const z of steps(fz0, fz1, cell)) fl.push(fx0, 0, z, fx1, 0, z);

    const fn: number[] = [];
    const f = cell / 5;
    for (const x of steps(fx0, fx1, f)) fn.push(x, 0, fz0, x, 0, fz1);
    for (const z of steps(fz0, fz1, f)) fn.push(fx0, 0, z, fx1, 0, z);

    const make = (pts: number[], color: string) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.1, depthWrite: false });
      return new THREE.LineSegments(g, m);
    };
    const lattice = make(lat, "#b9c6d1");
    const floor = make(fl, "#c9d4dd");
    const fine = make(fn, "#9fb0bd");
    for (const l of [lattice, floor, fine]) l.raycast = noRaycast;
    return { lattice, floor, fine };
  }, [box, cell]);

  useEffect(
    () => () => {
      for (const l of [lattice, floor, fine]) {
        l.geometry.dispose();
        (l.material as THREE.Material).dispose();
      }
    },
    [lattice, floor, fine],
  );

  const refs = useRef<(THREE.LineSegments | null)[]>([]);
  useFrame(({ camera }) => {
    const [fineL, floorL, latticeL] = refs.current;
    if (!fineL || !floorL || !latticeL) return;
    const target = controls?.target ?? new THREE.Vector3();
    const r = camera.position.distanceTo(target) / maxDim; // ~1.45 at the start
    (latticeL.material as THREE.LineBasicMaterial).opacity = lerpClamp(r, 0.6, 4, 0.15, 0.04);
    (floorL.material as THREE.LineBasicMaterial).opacity = lerpClamp(r, 0.6, 5, 0.32, 0.1);
    (fineL.material as THREE.LineBasicMaterial).opacity = lerpClamp(r, 0.35, 1.3, 0.22, 0);
    fineL.visible = r < 1.3;
  });

  return (
    <group>
      {[fine, floor, lattice].map((o, i) => (
        <primitive
          key={i}
          object={o}
          ref={(el: THREE.LineSegments | null) => {
            refs.current[i] = el;
          }}
        />
      ))}
    </group>
  );
}

/* ----------------------------------------------------------------------------
 * Overlays
 * ------------------------------------------------------------------------- */

const LINE_DEPTH = { depthTest: false, transparent: true } as const;

/** A dot that stays the same size on screen however far you zoom. */
function Dot({ position, color = ACCENT, size = 0.011, opacity = 1 }: { position: THREE.Vector3 | Vec3; color?: string; size?: number; opacity?: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ camera }) => {
    const m = ref.current;
    if (m) m.scale.setScalar(camera.position.distanceTo(m.getWorldPosition(tmp)) * size);
  });
  return (
    <mesh ref={ref} position={position} renderOrder={12} raycast={noRaycast}>
      <sphereGeometry args={[0.5, 16, 12]} />
      <meshBasicMaterial color={color} {...LINE_DEPTH} opacity={opacity} />
    </mesh>
  );
}
const tmp = new THREE.Vector3();

function Chip({ position, children, tone = "accent" }: { position: THREE.Vector3 | Vec3; children: React.ReactNode; tone?: "accent" | "ref" }) {
  return (
    <Html position={position} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
      <div
        className={`whitespace-nowrap rounded-md border px-1.5 py-0.5 font-mono text-[11px] tabular-nums backdrop-blur-md ${
          tone === "accent" ? "border-[#ff6a2e]/40 bg-black/70 text-white" : "border-white/25 bg-black/60 text-white/80"
        }`}
      >
        {children}
      </div>
    </Html>
  );
}

const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

function MeasurementLine({ m, index, state }: { m: Measurement; index: number; state: ViewerState }) {
  return (
    <group>
      <Line points={[m.a, m.b]} color={ACCENT} lineWidth={2} renderOrder={11} {...LINE_DEPTH} raycast={noRaycast} />
      <Dot position={m.a} />
      <Dot position={m.b} />
      <Chip position={mid(m.a, m.b)}>
        <span className="text-white/45">M{index + 1}</span> {formatLength(m.raw, state)}
      </Chip>
    </group>
  );
}

function Overlays({ state, maxDim }: { state: ViewerState; maxDim: number }) {
  const { active, calibration, mode } = state;
  const pendingColor = mode === "calibrate" ? "#ffffff" : ACCENT;
  return (
    <group>
      {state.measurements.map((m, i) => (
        <MeasurementLine key={m.id} m={m} index={i} state={state} />
      ))}

      {/* The length the scale was set from, shown while calibrating. */}
      {calibration && mode === "calibrate" && (
        <group>
          <Line points={[calibration.a, calibration.b]} color="#ffffff" lineWidth={1.5} dashed dashSize={maxDim * 0.02} gapSize={maxDim * 0.014} renderOrder={10} {...LINE_DEPTH} opacity={0.6} raycast={noRaycast} />
          <Chip position={mid(calibration.a, calibration.b)} tone="ref">
            ref {calibration.known} {calibration.unit}
          </Chip>
        </group>
      )}

      {active.map((p, i) => (
        <Dot key={i} position={p} color={pendingColor} />
      ))}
      {active.length === 2 && (
        <group>
          <Line points={[active[0], active[1]]} color={pendingColor} lineWidth={2} renderOrder={11} {...LINE_DEPTH} raycast={noRaycast} />
          <Chip position={mid(active[0], active[1])} tone="ref">
            {distance(active[0], active[1]).toFixed(4)} u
          </Chip>
        </group>
      )}
    </group>
  );
}

function ClipBox({ bounds }: { bounds: THREE.Box3 }) {
  const c = bounds.getCenter(new THREE.Vector3());
  const s = bounds.getSize(new THREE.Vector3());
  const edges = useMemo(() => {
    const cube = new THREE.BoxGeometry(1, 1, 1);
    const e = new THREE.EdgesGeometry(cube);
    cube.dispose();
    return e;
  }, []);
  useEffect(() => () => edges.dispose(), [edges]);
  return (
    <lineSegments geometry={edges} position={c} scale={s} renderOrder={9} raycast={noRaycast}>
      <lineBasicMaterial color={ACCENT} transparent opacity={0.55} depthTest={false} />
    </lineSegments>
  );
}

/* ----------------------------------------------------------------------------
 * Camera
 * ------------------------------------------------------------------------- */

const VIEW_DIR = new THREE.Vector3(0.62, 0.43, 0.7).normalize();

function CameraRig({ box, fit, resetKey, shift }: { box: THREE.Box3; fit: number; resetKey: number; shift: number }) {
  const get = useThree((s) => s.get);
  const shiftRef = useRef(shift);
  useEffect(() => {
    shiftRef.current = shift;
  }, [shift]);
  // Frame the scan so it fits the free part of the view (minus the panel).
  useEffect(() => {
    const { camera, controls, size, invalidate } = get();
    const cam = camera as THREE.PerspectiveCamera;
    const centre = box.getCenter(new THREE.Vector3());
    const radius = box.getSize(new THREE.Vector3()).length() / 2;
    const half = THREE.MathUtils.degToRad(cam.fov / 2);
    const aspect = Math.max(0.3, (size.width - shiftRef.current * 2) / size.height);
    const halfH = Math.atan(Math.tan(half) * aspect);
    const d = (radius / Math.sin(Math.min(half, halfH))) * fit;
    cam.position.copy(centre).addScaledVector(VIEW_DIR, d);
    // Depth range follows the scan: a 0.5-unit frame and a 70-unit room both
    // need the near plane close enough to measure up close without z-fighting.
    cam.near = radius / 400;
    cam.far = radius * 40;
    cam.updateProjectionMatrix();
    const c = controls as ControlsRef | null;
    if (c) {
      c.target.copy(centre);
      c.update();
    } else {
      cam.lookAt(centre);
    }
    invalidate();
  }, [box, fit, get, resetKey]);
  return null;
}

/** Shifts the projection so the scan centres in the space left of the panel. */
function ViewShift({ shift }: { shift: number }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const current = useRef(shift);
  const apply = (v: number) => {
    if (Math.abs(v) < 0.5) camera.clearViewOffset();
    else camera.setViewOffset(size.width, size.height, v, 0, size.width, size.height);
  };
  useEffect(() => {
    apply(current.current);
  });
  useFrame(({ invalidate }) => {
    const diff = shift - current.current;
    if (Math.abs(diff) < 0.5) {
      if (current.current !== shift) {
        current.current = shift;
        apply(shift);
      }
      return;
    }
    current.current += diff * 0.18;
    apply(current.current);
    invalidate();
  });
  return null;
}

/* ----------------------------------------------------------------------------
 * Scene root
 * ------------------------------------------------------------------------- */

interface SceneProps {
  state: ViewerState;
  dispatch: Dispatch<Action>;
  box: THREE.Box3 | null;
  onBounds: (id: ModelId, box: THREE.Box3) => void;
  engaged: boolean;
  autoRotate: boolean;
  onUserStart: () => void;
  resetKey: number;
  viewShift: number;
}

export function Scene({ state, dispatch, box, onBounds, engaged, autoRotate, onUserStart, resetKey, viewShift }: SceneProps) {
  const invalidate = useThree((s) => s.invalidate);
  const planes = useMemo(() => makePlanes(), []);
  const clipping = !!box && state.clip.enabled;
  useLayoutEffect(() => {
    if (box) updatePlanes(planes, box, state.clip);
    invalidate();
  }, [box, invalidate, planes, state.clip]);

  const picking = state.mode === "measure" || state.mode === "calibrate";
  const hover = useRef<THREE.Mesh>(null);
  const onHover = (p: THREE.Vector3 | null) => {
    const m = hover.current;
    if (!m) return;
    m.visible = !!p;
    if (p) m.position.copy(p);
    invalidate();
  };
  useEffect(() => {
    if (!picking && hover.current) hover.current.visible = false;
  }, [picking]);

  const maxDim = box ? Math.max(...box.getSize(new THREE.Vector3()).toArray()) : 0.5;
  const cell = useMemo(() => {
    const mpu = state.calibration?.metersPerUnit;
    if (!mpu) return niceStep(maxDim / 5);
    return niceStep((maxDim * mpu) / 5) / mpu;
  }, [maxDim, state.calibration]);

  return (
    <>
      <hemisphereLight args={["#ffffff", "#4a5560", 1.6]} />
      <directionalLight position={[1, 2, 1.5]} intensity={1.4} />
      <directionalLight position={[-1.5, 1, -1]} intensity={0.5} />

      <Suspense fallback={null}>
        <Model
          key={state.model}
          id={state.model}
          wireframe={state.wireframe}
          planes={planes}
          clipping={clipping}
          picking={picking}
          onPick={(p) => dispatch({ type: "pick", point: p })}
          onHover={onHover}
          onBounds={onBounds}
        />
      </Suspense>

      {box && state.grid && <AdaptiveGrid box={box} cell={cell} />}
      {box && state.mode === "slice" && state.clip.enabled && <ClipBox bounds={clipBounds(box, state.clip)} />}
      <Overlays state={state} maxDim={maxDim} />

      <mesh ref={hover} visible={false} renderOrder={13} raycast={noRaycast}>
        <sphereGeometry args={[maxDim * 0.007, 16, 12]} />
        <meshBasicMaterial color={state.mode === "calibrate" ? "#ffffff" : ACCENT} transparent opacity={0.55} depthTest={false} />
      </mesh>

      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        enableZoom={engaged}
        enablePan
        autoRotate={autoRotate}
        autoRotateSpeed={0.6}
        minDistance={maxDim * 0.05}
        maxDistance={maxDim * 6}
        onStart={onUserStart}
      />
      {box && <CameraRig box={box} fit={modelInfo(state.model).fit} resetKey={resetKey} shift={viewShift} />}
      <ViewShift shift={viewShift} />
    </>
  );
}

/** Size of the current grid cell, for the readout. */
export function gridCellLabel(box: THREE.Box3 | null, state: ViewerState) {
  if (!box) return null;
  const maxDim = Math.max(...box.getSize(new THREE.Vector3()).toArray());
  const mpu = state.calibration?.metersPerUnit;
  if (!mpu) return `${niceStep(maxDim / 5)} u`;
  const m = niceStep((maxDim * mpu) / 5);
  const unit = state.unit;
  const v = m / METERS_PER[unit];
  return `${Number(v.toPrecision(3))} ${unit}`;
}
