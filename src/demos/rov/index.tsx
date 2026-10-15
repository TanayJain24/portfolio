"use client";

/**
 * Reality Capture viewer — a port of Tanay's RealityCaptureViewer (Vite + R3F)
 * for the portfolio. Loads a photogrammetry reconstruction of the team's PVC
 * ROV frame and lets you orbit it, measure between points on the surface,
 * calibrate the scale against a known length, section it with a clipping plane
 * and flip to wireframe.
 */

import {
  type ComponentRef,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Canvas, type ThreeEvent, useThree } from "@react-three/fiber";
import { Grid, Html, Line, OrbitControls, useGLTF, useProgress } from "@react-three/drei";
import * as THREE from "three";

const MODEL_URL = "/demos/rov/pvc-frame.glb";
const DRACO_PATH = "/demos/rov/draco/";
const ACCENT = "#ff6a2e";

// The reconstruction is exported in metres (Object Capture / Reality Capture
// metric output), so 1 scene unit ≈ 100 cm until the user calibrates.
const DEFAULT_CM_PER_UNIT = 100;
const MAX_MEASUREMENTS = 4;

type Axis = "y" | "x" | "z";
const AXES: Axis[] = ["y", "x", "z"];
const AXIS_VEC: Record<Axis, THREE.Vector3> = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
};

type Vec3 = [number, number, number];

interface ViewerState {
  points: Vec3[];
  cmPerUnit: number;
  calibrated: boolean;
  wireframe: boolean;
  clip: number; // 0..1, 1 = nothing clipped
  axis: Axis;
}

const INITIAL_CAMERA: Vec3 = [0.46, 0.32, 0.52];

/* ----------------------------------------------------------------------------
 * Scene pieces
 * ------------------------------------------------------------------------- */

interface ModelProps {
  wireframe: boolean;
  clip: number;
  axis: Axis;
  onPick: (p: Vec3) => void;
  onBounds: (box: THREE.Box3) => void;
}

function Model({ wireframe, clip, axis, onPick, onBounds }: ModelProps) {
  const { scene } = useGLTF(MODEL_URL, DRACO_PATH);
  const invalidate = useThree((s) => s.invalidate);

  // Offset that centres the mesh on the origin, resting on y = 0, plus the
  // resulting world-space bounds.
  const { offset, box } = useMemo(() => {
    const raw = new THREE.Box3().setFromObject(scene);
    const centre = raw.getCenter(new THREE.Vector3());
    const off = new THREE.Vector3(-centre.x, -raw.min.y, -centre.z);
    return { offset: off.toArray() as Vec3, box: raw.clone().translate(off) };
  }, [scene]);

  useEffect(() => onBounds(box), [box, onBounds]);

  // Section plane: keeps everything below `clip` along the chosen axis.
  const plane = useMemo(() => {
    const min = box.min[axis];
    const max = box.max[axis];
    const at = min + (max - min) * clip + 1e-4;
    return new THREE.Plane(AXIS_VEC[axis].clone().negate(), at);
  }, [axis, box, clip]);

  useEffect(() => {
    applyMaterialState(scene, clip < 0.999 ? [plane] : null, wireframe);
    invalidate();
  }, [clip, invalidate, plane, scene, wireframe]);

  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      // Ignore the click that ends an orbit drag.
      if (e.delta > 4) return;
      e.stopPropagation();
      // Raycasts don't know about clipping, so skip hits in the cut-away part.
      const hit = e.intersections.find(
        (i) => clip >= 0.999 || plane.distanceToPoint(i.point) >= 0,
      );
      if (hit) onPick([hit.point.x, hit.point.y, hit.point.z]);
    },
    [clip, onPick, plane],
  );

  return (
    <group position={offset}>
      <primitive object={scene} onClick={handleClick} />
    </group>
  );
}

// Wireframe view swaps in a flat translucent line material so the mesh
// topology reads clearly instead of disappearing under the texture.
const WIRE_MATERIAL = new THREE.MeshBasicMaterial({
  color: "#dfe7ee",
  wireframe: true,
  transparent: true,
  opacity: 0.28,
  depthWrite: false,
});
const ORIGINAL_MATERIAL = new WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>();

function applyMaterialState(root: THREE.Object3D, planes: THREE.Plane[] | null, wireframe: boolean) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!ORIGINAL_MATERIAL.has(mesh)) ORIGINAL_MATERIAL.set(mesh, mesh.material);
    const original = ORIGINAL_MATERIAL.get(mesh)!;
    const list = Array.isArray(original) ? original : [original];
    for (const m of [...list, WIRE_MATERIAL]) {
      m.clippingPlanes = planes;
      m.side = THREE.DoubleSide;
      m.needsUpdate = true;
    }
    mesh.material = wireframe ? WIRE_MATERIAL : original;
  });
}

function Marker({ position }: { position: Vec3 }) {
  return (
    <mesh position={position} renderOrder={10}>
      <sphereGeometry args={[0.0045, 16, 16]} />
      <meshBasicMaterial color={ACCENT} depthTest={false} transparent />
    </mesh>
  );
}

function Measurement({ a, b, cmPerUnit }: { a: Vec3; b: Vec3; cmPerUnit: number }) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const mid = va.clone().add(vb).multiplyScalar(0.5);
  const cm = va.distanceTo(vb) * cmPerUnit;
  return (
    <group>
      <Line points={[a, b]} color={ACCENT} lineWidth={2} depthTest={false} renderOrder={9} transparent />
      <Marker position={a} />
      <Marker position={b} />
      <Html position={mid} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
        <div className="whitespace-nowrap rounded-sm bg-black/75 px-1.5 py-0.5 font-mono text-[11px] text-white tabular-nums">
          {cm.toFixed(1)} cm
        </div>
      </Html>
    </group>
  );
}

function CameraRig({ resetKey, controls }: { resetKey: number; controls: React.RefObject<ControlsRef | null> }) {
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    camera.position.set(...INITIAL_CAMERA);
    const c = controls.current;
    if (c) {
      c.target.set(0, 0.1, 0);
      c.update();
    }
    invalidate();
  }, [camera, controls, invalidate, resetKey]);
  return null;
}

type ControlsRef = ComponentRef<typeof OrbitControls>;

/* ----------------------------------------------------------------------------
 * Overlay UI
 * ------------------------------------------------------------------------- */

function Btn({
  children,
  active,
  disabled,
  onClick,
  title,
}: {
  children: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  title?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`rounded-md border px-2.5 py-1.5 font-mono text-xs uppercase tracking-wider backdrop-blur-sm transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
        active
          ? "border-white/70 bg-white text-[#1f2a33]"
          : "border-white/15 bg-black/30 text-white/85 hover:border-white/40 hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}

function Loader() {
  const { progress, active } = useProgress();
  if (!active && progress >= 100) return null;
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center">
      <div className="w-40 text-center font-mono text-xs uppercase tracking-wider text-white/70">
        Loading mesh · {Math.round(progress)}%
        <div className="mt-2 h-px w-full bg-white/15">
          <div className="h-px bg-white/80 transition-[width]" style={{ width: `${progress}%` }} />
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------------
 * Root
 * ------------------------------------------------------------------------- */

export default function RealityCaptureDemo() {
  const container = useRef<HTMLDivElement>(null);
  const controls = useRef<ControlsRef>(null);
  const [visible, setVisible] = useState(true);
  // Gentle idle spin until the first interaction (off for reduced-motion users).
  const [autoRotate, setAutoRotate] = useState(
    () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [resetKey, setResetKey] = useState(0);
  const [bounds, setBounds] = useState<THREE.Box3 | null>(null);
  const [calibrating, setCalibrating] = useState(false);
  const [knownCm, setKnownCm] = useState("");
  const [state, setState] = useState<ViewerState>({
    points: [],
    cmPerUnit: DEFAULT_CM_PER_UNIT,
    calibrated: false,
    wireframe: false,
    clip: 1,
    axis: "y",
  });

  // The viewer only captures wheel/touch after you engage with it, so the page
  // never gets stuck scrolling over a 3D canvas. Mouse: click in, leave to release.
  // Touch: an explicit "Interact" tap.
  const [engaged, setEngaged] = useState(false);
  const [coarse] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);

  // Pause rendering entirely while the demo is scrolled out of view.
  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      rootMargin: "100px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const onPick = useCallback((p: Vec3) => {
    setAutoRotate(false);
    setState((s) => {
      let points = [...s.points, p];
      // Keep the last few complete pairs plus any pending point.
      const maxPoints = MAX_MEASUREMENTS * 2 + (points.length % 2);
      if (points.length > maxPoints) points = points.slice(points.length - maxPoints);
      return { ...s, points };
    });
    setCalibrating(false);
  }, []);

  const pairs = useMemo(() => {
    const out: [Vec3, Vec3][] = [];
    for (let i = 0; i + 1 < state.points.length; i += 2) out.push([state.points[i], state.points[i + 1]]);
    return out;
  }, [state.points]);
  const pending = state.points.length % 2 === 1 ? state.points[state.points.length - 1] : null;
  const last = pairs.at(-1);
  const lastRaw = last ? new THREE.Vector3(...last[0]).distanceTo(new THREE.Vector3(...last[1])) : 0;

  const startCalibrate = () => {
    if (!last) return;
    setKnownCm((lastRaw * state.cmPerUnit).toFixed(1));
    setCalibrating(true);
  };
  const applyCalibrate = () => {
    const known = parseFloat(knownCm);
    if (!Number.isFinite(known) || known <= 0 || lastRaw <= 0) return;
    setState((s) => ({ ...s, cmPerUnit: known / lastRaw, calibrated: true }));
    setCalibrating(false);
  };

  const resetView = () => {
    setResetKey((k) => k + 1);
    setState((s) => ({ ...s, points: [], clip: 1, wireframe: false }));
    setCalibrating(false);
  };

  const frameloop = !visible ? "never" : autoRotate ? "always" : "demand";
  const size = bounds ? bounds.getSize(new THREE.Vector3()) : null;

  return (
    <div
      ref={container}
      className="relative size-full select-none overflow-hidden text-white"
      data-lenis-prevent={engaged ? "" : undefined}
      onPointerDown={() => !coarse && setEngaged(true)}
      onPointerLeave={() => !coarse && setEngaged(false)}
    >
      <Canvas
        frameloop={frameloop}
        dpr={[1, 2]}
        camera={{ fov: 40, near: 0.01, far: 50, position: INITIAL_CAMERA }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        className={coarse && !engaged ? "pointer-events-none" : "touch-none"}
        onCreated={({ gl }) => {
          gl.localClippingEnabled = true;
        }}
        onPointerMissed={() => setCalibrating(false)}
      >
        <hemisphereLight args={["#ffffff", "#4a5560", 1.6]} />
        <directionalLight position={[1, 2, 1.5]} intensity={1.4} />
        <directionalLight position={[-1.5, 1, -1]} intensity={0.5} />
        <Suspense fallback={null}>
          <Model
            wireframe={state.wireframe}
            clip={state.clip}
            axis={state.axis}
            onPick={onPick}
            onBounds={setBounds}
          />
        </Suspense>
        {/* Adaptive grid: 1 cm cells, 10 cm sections, fading with distance. */}
        <Grid
          position={[0, -0.0005, 0]}
          infiniteGrid
          cellSize={0.01}
          sectionSize={0.1}
          cellThickness={0.6}
          sectionThickness={1}
          cellColor="#5d6b77"
          sectionColor="#8a99a6"
          fadeDistance={3}
          fadeStrength={1.5}
        />
        {pairs.map(([a, b], i) => (
          <Measurement key={i} a={a} b={b} cmPerUnit={state.cmPerUnit} />
        ))}
        {pending && <Marker position={pending} />}
        <OrbitControls
          ref={controls}
          makeDefault
          enableDamping
          enableZoom={engaged}
          dampingFactor={0.08}
          autoRotate={autoRotate}
          autoRotateSpeed={0.8}
          minDistance={0.15}
          maxDistance={3}
          target={[0, 0.1, 0]}
          onStart={() => setAutoRotate(false)}
        />
        <CameraRig resetKey={resetKey} controls={controls} />
      </Canvas>

      <Loader />

      {/* Top-left: title + readout */}
      <div className="pointer-events-none absolute left-3 top-3 space-y-1 font-mono text-xs uppercase tracking-wider sm:left-4 sm:top-4">
        <div className="text-white/90">PVC ROV frame · photogrammetry</div>
        {size && (
          <div className="text-white/50">
            {(size.x * state.cmPerUnit).toFixed(0)} × {(size.z * state.cmPerUnit).toFixed(0)} ×{" "}
            {(size.y * state.cmPerUnit).toFixed(0)} cm
          </div>
        )}
        <div className="text-white/45">
          {pending
            ? "Pick a second point"
            : coarse
              ? "Drag to orbit · Tap two points to measure"
              : `Drag to orbit · Click two points to measure${engaged ? " · Scroll to zoom" : ""}`}
        </div>
        <div className="text-white/50">
          Scale 1u = {state.cmPerUnit.toFixed(1)} cm{" "}
          <span className={state.calibrated ? "text-[#ff6a2e]" : ""}>
            · {state.calibrated ? "calibrated" : "default"}
          </span>
        </div>
      </div>

      {/* Top-right: measurement list */}
      {pairs.length > 0 && (
        <div className="absolute right-3 top-3 hidden w-36 space-y-1 rounded-md border border-white/10 bg-black/35 p-2 font-mono text-xs backdrop-blur-sm sm:right-4 sm:top-4 sm:block">
          {pairs.map(([a, b], i) => (
            <div key={i} className="flex justify-between tabular-nums">
              <span className="text-white/45">M{i + 1}</span>
              <span>
                {(new THREE.Vector3(...a).distanceTo(new THREE.Vector3(...b)) * state.cmPerUnit).toFixed(1)} cm
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Calibrate popover */}
      {calibrating && (
        <div className="absolute bottom-24 left-1/2 w-64 -translate-x-1/2 rounded-md border border-white/15 bg-[#1f2a33]/95 p-3 font-mono text-xs shadow-xl backdrop-blur-sm sm:bottom-16">
          <div className="mb-2 uppercase tracking-wider text-white/60">Known length of last measurement</div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              applyCalibrate();
            }}
          >
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0.1"
              value={knownCm}
              onChange={(e) => setKnownCm(e.target.value)}
              className="w-full rounded border border-white/20 bg-black/30 px-2 py-1 text-white outline-none focus:border-white/60"
              aria-label="Known length in centimetres"
              autoFocus
            />
            <span className="self-center text-white/50">cm</span>
            <button
              type="submit"
              className="rounded bg-[#ff6a2e] px-2 py-1 uppercase tracking-wider text-black hover:bg-[#ff8452]"
            >
              Set
            </button>
          </form>
        </div>
      )}

      {/* Bottom: controls */}
      <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center gap-1.5 sm:inset-x-4 sm:bottom-4">
        <Btn
          active={state.wireframe}
          onClick={() => setState((s) => ({ ...s, wireframe: !s.wireframe }))}
          title="Toggle wireframe / texture"
        >
          {state.wireframe ? "Wireframe" : "Texture"}
        </Btn>
        <div className="flex items-center gap-2 rounded-md border border-white/15 bg-black/30 px-2.5 py-1 backdrop-blur-sm">
          <button
            type="button"
            title="Change section axis"
            onClick={() => setState((s) => ({ ...s, axis: AXES[(AXES.indexOf(s.axis) + 1) % AXES.length] }))}
            className="font-mono text-xs uppercase tracking-wider text-white/85 hover:text-white"
          >
            Clip {state.axis}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.005}
            value={state.clip}
            onChange={(e) => setState((s) => ({ ...s, clip: parseFloat(e.target.value) }))}
            aria-label="Clipping plane position"
            className="h-1 w-20 cursor-pointer accent-white sm:w-28"
          />
        </div>
        <Btn disabled={!last} onClick={startCalibrate} active={calibrating} title="Set the real length of the last measurement">
          Calibrate
        </Btn>
        {state.calibrated && (
          <Btn
            onClick={() => setState((s) => ({ ...s, cmPerUnit: DEFAULT_CM_PER_UNIT, calibrated: false }))}
            title="Back to the default metric scale"
          >
            Uncalibrate
          </Btn>
        )}
        <Btn disabled={state.points.length === 0} onClick={() => setState((s) => ({ ...s, points: [] }))}>
          Clear
        </Btn>
        <Btn onClick={resetView}>Reset</Btn>
        {coarse && engaged && <Btn onClick={() => setEngaged(false)}>Done</Btn>}
      </div>

      {coarse && !engaged && (
        <button
          type="button"
          onClick={() => setEngaged(true)}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white px-5 py-2.5 font-mono text-xs uppercase tracking-wider text-black shadow-lg"
        >
          Tap to interact
        </button>
      )}

    </div>
  );
}
