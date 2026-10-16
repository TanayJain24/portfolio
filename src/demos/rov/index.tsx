"use client";

/**
 * Reality Capture viewer — Tanay's RealityCaptureViewer (Vite + R3F + zustand)
 * ported to the portfolio. Switches between two photogrammetry reconstructions
 * (the lecture hall rig the original app was built around, and the team's PVC
 * ROV frame), fetching each only when it's picked, and keeps the original's
 * four modes: orbit, slice (a min/max
 * clipping box per axis), measure (two-point distances) and calibrate (click a
 * length you know, type it in, every measurement converts to real units).
 *
 * The page keeps scrolling over the viewer until you click into it; then the
 * wheel zooms, and moving the pointer out hands scrolling back to the page.
 */

import { Component, type ReactNode, useCallback, useEffect, useReducer, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { ControlPanel, ModeBar } from "./panel";
import { gridCellLabel, type LoadProgress, onLoadProgress, Scene } from "./scene";
import { type Action, type ModelId, type ViewerState, initialState, METERS_PER, modelInfo, reducer } from "./state";

const LABEL = "font-mono text-[11px] uppercase tracking-[0.08em]";

/* ----------------------------------------------------------------------------
 * Bits
 * ------------------------------------------------------------------------- */

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="grid size-full place-items-center p-6 text-center">
        <div>
          <div className={`${LABEL} text-white/70`}>The 3D viewer couldn&apos;t start</div>
          <p className="mt-2 text-sm text-white/45">Your browser may have WebGL turned off.</p>
        </div>
      </div>
    );
  }
}

/** Download progress for the scan being fetched: a bar when the size is known. */
function Loader({ model }: { model: ModelId }) {
  const { url, label, bytes } = modelInfo(model);
  const [p, setP] = useState<LoadProgress | null>(null);
  useEffect(() => onLoadProgress(setP), []);
  const mine = p?.url === url ? p : null;
  // Without a Content-Length (e.g. a compressed response), fall back to the
  // known file size.
  const total = mine?.total || bytes;
  const pct = mine ? Math.min(100, (mine.loaded / total) * 100) : null;
  const detail = pct !== null ? `${Math.round(pct)}%` : "";
  return (
    <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center" role="status">
      <div className={`${LABEL} w-56 text-center text-white/60`}>
        Loading {label.toLowerCase()}
        {detail && <span className="tabular-nums"> · {detail}</span>}
        <div className="mt-2.5 h-px w-full overflow-hidden bg-white/15">
          {pct !== null ? (
            <div className="h-px bg-[#ff6a2e] transition-[width] duration-200" style={{ width: `${pct}%` }} />
          ) : (
            <div className="h-px w-1/3 animate-pulse bg-[#ff6a2e]" />
          )}
        </div>
      </div>
    </div>
  );
}

function sizeReadout(box: THREE.Box3, s: ViewerState) {
  const v = box.getSize(new THREE.Vector3());
  const c = s.calibration;
  const f = (raw: number) =>
    c ? String(Number(((raw * c.metersPerUnit) / METERS_PER[s.unit]).toPrecision(3))) : raw.toFixed(3);
  return `${f(v.x)} × ${f(v.z)} × ${f(v.y)} ${c ? s.unit : "u"}`;
}

function hintFor(s: ViewerState, engaged: boolean, coarse: boolean) {
  if (!engaged) return coarse ? "Tap to interact" : "Click to interact · scroll to zoom";
  const n = s.active.length;
  switch (s.mode) {
    case "measure":
      return n === 0 ? `${coarse ? "Tap" : "Click"} two points to measure` : "Now the second point";
    case "calibrate":
      return n === 0
        ? `${coarse ? "Tap" : "Click"} one end of a known length`
        : n === 1
          ? "Now the other end"
          : "Type the real length in the panel";
    case "slice":
      return "Drag the handles to cut the scan";
    default:
      return coarse ? "Drag to orbit · pinch to zoom" : "Drag to orbit · right-drag to pan · scroll to zoom";
  }
}

/* ----------------------------------------------------------------------------
 * Root
 * ------------------------------------------------------------------------- */

export default function RealityCaptureDemo() {
  return (
    <ErrorBoundary>
      <Viewer />
    </ErrorBoundary>
  );
}

function Viewer() {
  const container = useRef<HTMLDivElement>(null);
  const [state, rawDispatch] = useReducer(reducer, initialState);
  // Bounds of whichever scan finished loading last, ignored while a newly
  // picked scan is still on its way.
  const [loaded, setLoaded] = useState<{ id: ModelId; box: THREE.Box3 } | null>(null);
  const box = loaded?.id === state.model ? loaded.box : null;
  const onBounds = useCallback((id: ModelId, b: THREE.Box3) => setLoaded({ id, box: b }), []);
  const [visible, setVisible] = useState(true);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [panelOpen, setPanelOpen] = useState<boolean | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [coarse] = useState(() => window.matchMedia("(hover: none) and (pointer: coarse)").matches);
  const [reduceMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  // Wheel / touch only belong to the viewer after you engage with it.
  const [engaged, setEngaged] = useState(false);
  const [touched, setTouched] = useState(false); // stops the idle spin for good
  const autoRotate = !reduceMotion && !touched && !engaged;

  const compact = size ? size.w < 600 || size.h < 520 : false;
  const open = panelOpen ?? (size ? !compact : false);

  const engage = useCallback(() => {
    setEngaged(true);
    setTouched(true);
  }, []);

  const dispatch = useCallback(
    (a: Action) => {
      if (a.type === "reference" || (a.type === "mode" && a.mode === "slice")) setPanelOpen(true);
      if (a.type === "mode" && a.mode === "calibrate" && !compact) setPanelOpen(true);
      if (a.type === "pick" && state.mode === "calibrate" && state.active.length === 1) setPanelOpen(true);
      rawDispatch(a);
    },
    [compact, state.mode, state.active.length],
  );

  // Size → compact layout; visibility → pause rendering off-screen.
  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    const io = new IntersectionObserver(
      ([e]) => {
        setVisible(e.isIntersecting);
        if (!e.isIntersecting) setEngaged(false);
      },
      { rootMargin: "100px" },
    );
    ro.observe(el);
    io.observe(el);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  // Touch: a tap anywhere outside the viewer hands the page back.
  useEffect(() => {
    if (!engaged || !coarse) return;
    const onDown = (e: PointerEvent) => {
      if (!container.current?.contains(e.target as Node)) setEngaged(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [coarse, engaged]);

  // Esc drops a half-finished measurement.
  useEffect(() => {
    if (!engaged) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") rawDispatch({ type: "cancel" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [engaged]);

  const resetView = () => {
    setResetKey((k) => k + 1);
    rawDispatch({ type: "reset" });
  };

  const picking = state.mode === "measure" || state.mode === "calibrate";
  const viewShift = open && !compact ? 146 : 0;
  const frameloop = !visible ? "never" : autoRotate ? "always" : "demand";
  const hint = hintFor(state, engaged, coarse);
  const cell = gridCellLabel(box, state);

  return (
    <div
      ref={container}
      data-demo="rov"
      className="relative size-full select-none overflow-hidden text-white"
      data-lenis-prevent={engaged ? "" : undefined}
      onPointerDown={() => !engaged && !coarse && engage()}
      onPointerLeave={(e) => e.pointerType !== "touch" && setEngaged(false)}
    >
      <Canvas
        frameloop={frameloop}
        dpr={[1, 2]}
        camera={{ fov: 45, near: 0.005, far: 50, position: [0.46, 0.32, 0.52] }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        style={{ cursor: picking ? "crosshair" : "grab" }}
        onCreated={({ gl }) => {
          gl.localClippingEnabled = true;
        }}
      >
        <Scene
          state={state}
          dispatch={dispatch}
          box={box}
          onBounds={onBounds}
          engaged={engaged}
          autoRotate={autoRotate}
          onUserStart={() => setTouched(true)}
          resetKey={resetKey}
          viewShift={viewShift}
        />
      </Canvas>

      {!box && <Loader model={state.model} />}

      {/* Touch: the page keeps scrolling until you tap in. */}
      {coarse && !engaged && (
        <button
          type="button"
          aria-label="Interact with the 3D viewer"
          onClick={engage}
          className="absolute inset-0 z-10 cursor-pointer"
        />
      )}

      {/* Readout */}
      <div className="pointer-events-none absolute left-3 top-3 z-20 space-y-1 sm:left-4 sm:top-4">
        <div className={`${LABEL} text-white/85`}>
          {modelInfo(state.model).label}
          {!compact && " · photogrammetry"}
        </div>
        {box && <div className="font-mono text-[11px] tabular-nums text-white/50">{sizeReadout(box, state)}</div>}
        {box && state.grid && cell && <div className="font-mono text-[11px] tabular-nums text-white/35">grid {cell}</div>}
      </div>

      {/* Panel */}
      <div
        className={`pointer-events-none absolute right-3 top-3 z-30 flex flex-col items-end sm:right-4 sm:top-4 ${
          compact ? "bottom-[42%]" : "bottom-[96px]"
        }`}
      >
        <ControlPanel
          state={state}
          dispatch={dispatch}
          open={open}
          onOpenChange={setPanelOpen}
          onResetView={resetView}
        />
      </div>

      {/* Hint + modes */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex flex-col items-center gap-2 sm:bottom-4">
        <div
          className={`${LABEL} pointer-events-auto flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-black/50 py-1.5 pl-3 text-white/75 backdrop-blur-xl ${
            coarse && engaged ? "pr-1.5" : "pr-3"
          }`}
          aria-live="polite"
        >
          {!engaged && <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-[#ff6a2e]" />}
          <span className="truncate">{hint}</span>
          {coarse && engaged && (
            <button
              type="button"
              onClick={() => setEngaged(false)}
              className={`${LABEL} shrink-0 rounded-full bg-white/15 px-2.5 py-0.5 text-white`}
            >
              Done
            </button>
          )}
        </div>
        <div className="pointer-events-auto">
          <ModeBar state={state} dispatch={dispatch} />
        </div>
      </div>
    </div>
  );
}
