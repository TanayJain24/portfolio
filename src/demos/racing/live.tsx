"use client";

// RacingGenerations, live (2D): 100 neural-network drivers learn to race with a genetic
// algorithm. The simulation (a TypeScript port of the Python project) runs in a Web
// Worker; this component only renders frames and forwards controls.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { CAR_LENGTH, CAR_WIDTH, EVOLUTION, RAY_ANGLES, SENSORS } from "./sim/config";
import type { GenSummary, Pretrained, TrainedStats } from "./sim/engine";
import type { FrameMsg, FromSim, Mode, Speed, ToSim, TrackMsg } from "./sim/host";

const ACCENT = "#ff6a2e";
const INK = "246, 243, 236";
const RACING = 0;
const FINISHED = 4;

type TrackView = {
  msg: TrackMsg;
  road: Path2D;
  edges: Path2D;
  center: Path2D;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

type Hud = { alive: number; total: number; time: number };
type Stats = {
  generation: number;
  history: GenSummary[];
  bestEver: number | null;
  bestLapEver: number | null;
  trained: TrainedStats | null;
};
type PretrainedInfo = { generation?: number; sizes: number[]; heldOut?: Pretrained["heldOut"] };

function buildTrack(msg: TrackMsg): TrackView {
  const loop = (pts: Float32Array) => {
    const p = new Path2D();
    for (let i = 0; i < pts.length; i += 2) {
      if (i === 0) p.moveTo(pts[0], pts[1]);
      else p.lineTo(pts[i], pts[i + 1]);
    }
    p.closePath();
    return p;
  };
  const road = new Path2D();
  road.addPath(loop(msg.left));
  road.addPath(loop(msg.right));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pts of [msg.left, msg.right]) {
    for (let i = 0; i < pts.length; i += 2) {
      minX = Math.min(minX, pts[i]);
      maxX = Math.max(maxX, pts[i]);
      minY = Math.min(minY, pts[i + 1]);
      maxY = Math.max(maxY, pts[i + 1]);
    }
  }
  return { msg, road, edges: road, center: loop(msg.center), minX, minY, maxX, maxY };
}

function lerpAngle(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * t;
}

const fmtInt = (v: number | null | undefined) => (v == null ? "-" : Math.round(v).toLocaleString("en-US"));
const fmtSec = (v: number | null | undefined) => (v == null ? "-" : `${v.toFixed(1)}s`);

export default function RacingDemo({
  initialMode = "evolve",
  insetTop = false,
}: {
  initialMode?: Mode;
  /** leave room above the HUD for the 2D / 3D switch */
  insetTop?: boolean;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const sendRef = useRef<(m: ToSim) => void>(() => {});
  const trackRef = useRef<TrackView | null>(null);
  const framesRef = useRef<{ prev: FrameMsg | null; curr: FrameMsg | null; recv: number }>({
    prev: null,
    curr: null,
    recv: 0,
  });
  const dirtyRef = useRef(true);
  const raysRef = useRef(true);

  const [playing, setPlaying] = useState(
    () => !(typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches),
  );
  const [visible, setVisible] = useState(() => typeof document === "undefined" || document.visibilityState === "visible");
  const [speed, setSpeed] = useState<Speed>(1);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [showRays, setShowRays] = useState(true);
  const [mutation, setMutation] = useState<number>(EVOLUTION.mutationRate);
  const [freshTracks, setFreshTracks] = useState(false);
  const [hud, setHud] = useState<Hud>({ alive: 0, total: EVOLUTION.population, time: 0 });
  const [stats, setStats] = useState<Stats>({
    generation: 1,
    history: [],
    bestEver: null,
    bestLapEver: null,
    trained: null,
  });
  const [pretrained, setPretrained] = useState<PretrainedInfo | null>(null);

  const send = useCallback((m: ToSim) => sendRef.current(m), []);

  // ------------------------------------------------------------- simulation host
  useEffect(() => {
    let disposed = false;
    const queue: ToSim[] = [];
    sendRef.current = (m) => queue.push(m);

    const onMessage = (msg: FromSim) => {
      if (disposed) return;
      if (msg.type === "track") {
        trackRef.current = buildTrack(msg);
        dirtyRef.current = true;
      } else if (msg.type === "frame") {
        const f = framesRef.current;
        f.prev = f.curr;
        f.curr = msg;
        f.recv = performance.now();
        dirtyRef.current = true;
      } else {
        setStats({
          generation: msg.generation,
          history: msg.history,
          bestEver: msg.bestEver,
          bestLapEver: msg.bestLapEver,
          trained: msg.trained,
        });
      }
    };

    let cleanup = () => {};
    const ready = (post: (m: ToSim) => void) => {
      if (disposed) return;
      sendRef.current = post;
      for (const m of queue.splice(0)) post(m);
    };
    const fallback = () => {
      // No module-worker support: run a time-budgeted loop on the main thread instead.
      import("./sim/host").then(({ createSimHost }) => {
        if (disposed) return;
        const host = createSimHost((m) => onMessage(m));
        cleanup = host.dispose;
        ready(host.handle);
      });
    };

    try {
      const worker = new Worker(new URL("./sim.worker.ts", import.meta.url), { type: "module" });
      let alive = false;
      worker.onmessage = (e: MessageEvent<FromSim>) => {
        alive = true;
        onMessage(e.data);
      };
      worker.onerror = (e) => {
        if (alive) return;
        e.preventDefault();
        worker.terminate();
        fallback();
      };
      cleanup = () => worker.terminate();
      ready((m) => worker.postMessage(m));
    } catch {
      fallback();
    }

    fetch("/demos/racing/pretrained.json")
      .then((r) => (r.ok ? (r.json() as Promise<Pretrained>) : Promise.reject(new Error(String(r.status)))))
      .then((p) => {
        if (disposed) return;
        setPretrained({ generation: p.generation, sizes: p.sizes, heldOut: p.heldOut });
        sendRef.current({ type: "pretrained", value: p });
      })
      .catch(() => {});

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  // forward settings to the simulation
  useEffect(() => send({ type: "play", value: playing && visible }), [send, playing, visible]);
  useEffect(() => send({ type: "speed", value: speed }), [send, speed]);
  useEffect(() => send({ type: "mode", value: mode }), [send, mode]);
  useEffect(() => send({ type: "mutation", value: mutation }), [send, mutation]);
  useEffect(() => send({ type: "freshTracks", value: freshTracks }), [send, freshTracks]);
  useEffect(() => {
    raysRef.current = showRays;
    dirtyRef.current = true;
  }, [showRays]);

  // ------------------------------------------------------- visibility handling
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let inView = true;
    const update = () => setVisible(inView && document.visibilityState === "visible");
    const io = new IntersectionObserver(
      (entries) => {
        inView = entries.some((e) => e.isIntersecting);
        update();
      },
      { threshold: 0.05 },
    );
    io.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  // ------------------------------------------------------------------ rendering
  useEffect(() => {
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!canvas || !root) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const size = { w: 0, h: 0, dpr: 1 };

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      size.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      size.w = r.width;
      size.h = r.height;
      canvas.width = Math.max(1, Math.round(r.width * size.dpr));
      canvas.height = Math.max(1, Math.round(r.height * size.dpr));
      dirtyRef.current = true;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let raf = 0;
    let lastHud = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const frames = framesRef.current;
      const curr = frames.curr;
      const interpolating = curr !== null && now - frames.recv < curr.interval + 4;

      if (curr && now - lastHud > 200) {
        lastHud = now;
        setHud((h) =>
          h.alive === curr.alive && h.total === curr.total && Math.abs(h.time - curr.time) < 0.05
            ? h
            : { alive: curr.alive, total: curr.total, time: curr.time },
        );
      }
      if (!dirtyRef.current && !interpolating) return;
      dirtyRef.current = false;

      const { w, h, dpr } = size;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const track = trackRef.current;
      if (!track || !curr || w === 0) return;

      // fit the track between the HUD and the control bar
      const top = (topRef.current?.offsetHeight ?? 0) + 8;
      const bottom = (bottomRef.current?.offsetHeight ?? 0) + 8;
      const pad = 16;
      const bw = track.maxX - track.minX;
      const bh = track.maxY - track.minY;
      const availH = Math.max(40, h - top - bottom);
      const scale = Math.min((w - 2 * pad) / bw, availH / bh);
      const ox = (w - bw * scale) / 2 - track.minX * scale;
      const oy = top + (availH - bh * scale) / 2 - track.minY * scale;
      const k = dpr * scale;

      // track: faint road surface, off-white edges, dashed centre line, start line
      ctx.setTransform(k, 0, 0, k, dpr * ox, dpr * oy);
      ctx.fillStyle = `rgba(${INK}, 0.04)`;
      ctx.fill(track.road, "evenodd");
      ctx.lineJoin = "round";
      ctx.strokeStyle = `rgba(${INK}, 0.12)`;
      ctx.lineWidth = 1 / scale;
      ctx.setLineDash([2, 4]);
      ctx.stroke(track.center);
      ctx.setLineDash([]);
      ctx.strokeStyle = `rgba(${INK}, 0.8)`;
      ctx.lineWidth = 1.4 / scale;
      ctx.stroke(track.edges);
      const [sx, sy, snx, sny] = track.msg.start;
      const hw = track.msg.halfWidth;
      ctx.strokeStyle = `rgba(${INK}, 0.55)`;
      ctx.lineWidth = 2.5 / scale;
      ctx.beginPath();
      ctx.moveTo(sx + snx * hw, sy + sny * hw);
      ctx.lineTo(sx - snx * hw, sy - sny * hw);
      ctx.stroke();

      // interpolate between the last two simulation frames
      const prev = frames.prev;
      const lerp = prev && prev.raceId === curr.raceId && prev.mode === curr.mode && prev.x.length === curr.x.length;
      const t = lerp ? Math.min(1, (now - frames.recv) / Math.max(curr.interval, 1)) : 1;
      const pose = (i: number): [number, number, number] =>
        lerp && prev
          ? [
              prev.x[i] + (curr.x[i] - prev.x[i]) * t,
              prev.y[i] + (curr.y[i] - prev.y[i]) * t,
              lerpAngle(prev.heading[i], curr.heading[i], t),
            ]
          : [curr.x[i], curr.y[i], curr.heading[i]];

      const grow = Math.max(1, 9 / (CAR_LENGTH * scale)); // keep cars legible when zoomed out
      const L = CAR_LENGTH * grow;
      const W = CAR_WIDTH * grow;
      const car = (i: number, fill: string) => {
        const [x, y, a] = pose(i);
        const c = Math.cos(a) * k;
        const s = Math.sin(a) * k;
        ctx.setTransform(c, s, -s, c, dpr * (ox + x * scale), dpr * (oy + y * scale));
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.roundRect(-L / 2, -W / 2, L, W, W * 0.35);
        ctx.fill();
      };

      const leader = curr.leader;
      for (let i = 0; i < curr.x.length; i++) {
        if (i === leader) continue;
        const st = curr.status[i];
        car(i, st === RACING ? `rgba(${INK}, 0.42)` : st === FINISHED ? `rgba(${INK}, 0.6)` : `rgba(${INK}, 0.1)`);
      }

      if (raysRef.current && curr.status[leader] === RACING) {
        const [x, y, a] = pose(leader);
        ctx.setTransform(k, 0, 0, k, dpr * ox, dpr * oy);
        ctx.strokeStyle = "rgba(255, 106, 46, 0.45)";
        ctx.lineWidth = 1 / scale;
        ctx.fillStyle = ACCENT;
        ctx.beginPath();
        for (let r = 0; r < RAY_ANGLES.length; r++) {
          const d = curr.rays[r];
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(a + RAY_ANGLES[r]) * d, y + Math.sin(a + RAY_ANGLES[r]) * d);
        }
        ctx.stroke();
        for (let r = 0; r < RAY_ANGLES.length; r++) {
          const d = curr.rays[r];
          if (d >= SENSORS.rayLength - 0.01) continue;
          ctx.beginPath();
          ctx.arc(x + Math.cos(a + RAY_ANGLES[r]) * d, y + Math.sin(a + RAY_ANGLES[r]) * d, 2 / scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      car(leader, curr.status[leader] === RACING || curr.status[leader] === FINISHED ? ACCENT : "rgba(255, 106, 46, 0.4)");
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  // ------------------------------------------------------------------- controls
  const togglePlay = useCallback(() => setPlaying((p) => !p), []);
  const newTrack = useCallback(() => send({ type: "newTrack" }), [send]);
  const reset = useCallback(() => send({ type: "reset" }), [send]);
  const toggleMode = useCallback(
    () => setMode((m) => (m === "evolve" && pretrained ? "trained" : "evolve")),
    [pretrained],
  );

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target as HTMLElement).tagName;
    if ((tag === "BUTTON" || tag === "INPUT") && (e.key === " " || e.key === "Enter")) return;
    const key = e.key.toLowerCase();
    const actions: Record<string, () => void> = {
      " ": togglePlay,
      k: togglePlay,
      "1": () => setSpeed(1),
      "2": () => setSpeed(4),
      "3": () => setSpeed("max"),
      n: newTrack,
      r: reset,
      s: () => setShowRays((v) => !v),
      t: toggleMode,
    };
    const fn = actions[key];
    if (fn) {
      e.preventDefault();
      fn();
    }
  };

  const history = stats.history;
  const lastGen = history.length ? history[history.length - 1] : null;
  const trained = mode === "trained";

  return (
    <div
      ref={rootRef}
      className="relative size-full select-none overflow-hidden text-white outline-none"
      tabIndex={0}
      onKeyDown={onKeyDown}
      role="region"
      aria-label="Live demo: neural-network cars learning to race with a genetic algorithm"
      aria-keyshortcuts="Space 1 2 3 N R S T"
    >
      <canvas ref={canvasRef} className="absolute inset-0 size-full" aria-hidden="true" />

      {/* HUD */}
      <div
        ref={topRef}
        className={`pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-x-6 gap-y-2 p-3 sm:p-4 ${insetTop ? "pt-12 sm:pt-14" : ""}`}
      >
        <div className="flex flex-wrap items-end gap-x-4 gap-y-2 font-mono text-xs uppercase tracking-wider sm:gap-x-5">
          {trained ? (
            <>
              <Stat label="Driver" value={pretrained?.generation ? `Gen ${pretrained.generation}` : "Trained"} />
              <Stat label="Tracks" value={`${stats.trained?.finished ?? 0}/${stats.trained?.attempts ?? 0}`} />
              <Stat label="Last lap" value={fmtSec(stats.trained?.lastLap)} />
              <Stat label="Best lap" value={fmtSec(stats.trained?.bestLap)} />
            </>
          ) : (
            <>
              <Stat label="Gen" value={String(stats.generation)} />
              <Stat label="Alive" value={`${hud.alive}/${hud.total}`} />
              <Stat label="Best fit" value={fmtInt(stats.bestEver)} />
              <Stat label="Best lap" value={fmtSec(stats.bestLapEver)} />
              <Sparkline values={history.map((g) => g.best)} />
            </>
          )}
          <Stat label="Clock" value={`${hud.time.toFixed(1)}s`} dim className="max-sm:hidden" />
        </div>
        <div className="pointer-events-auto flex rounded-md border border-white/15 font-mono text-[10px] uppercase tracking-wider">
          <Seg active={!trained} onClick={() => setMode("evolve")} title="Evolve 100 drivers from scratch (T)">
            Evolve
          </Seg>
          <Seg
            active={trained}
            onClick={() => setMode("trained")}
            disabled={!pretrained}
            title="Watch a pretrained driver on tracks it has never seen (T)"
          >
            Trained driver
          </Seg>
        </div>
      </div>

      {/* controls */}
      <div
        ref={bottomRef}
        className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-3 font-mono text-[10px] uppercase tracking-wider sm:p-4"
      >
        <p className="pointer-events-none text-white/45 max-sm:hidden" aria-live="polite">
          {trained
            ? `Fresh procedurally generated track every lap · ${pretrained?.sizes.join("→") ?? ""} network`
            : lastGen
              ? `Gen ${lastGen.generation}: ${Math.round(lastGen.completion * 100)}% finished the lap · avg fitness ${fmtInt(lastGen.avg)}`
              : "Generation 1: 100 random 15→16→16→3 networks"}
        </p>
        <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={togglePlay} title={playing ? "Pause (Space)" : "Play (Space)"} aria-pressed={playing}>
          {playing ? (
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <rect x="1.5" y="1" width="2.5" height="8" rx="0.5" fill="currentColor" />
              <rect x="6" y="1" width="2.5" height="8" rx="0.5" fill="currentColor" />
            </svg>
          ) : (
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <path d="M2 1.2v7.6a.5.5 0 0 0 .76.43l6.1-3.8a.5.5 0 0 0 0-.86l-6.1-3.8A.5.5 0 0 0 2 1.2Z" fill="currentColor" />
            </svg>
          )}
          <span>{playing ? (visible ? "Pause" : "Paused") : "Play"}</span>
        </Btn>
        <div className="flex rounded-md border border-white/15" role="group" aria-label="Simulation speed">
          {([1, 4, "max"] as const).map((s, i) => (
            <Seg key={String(s)} active={speed === s} onClick={() => setSpeed(s)} title={`Speed ${s === "max" ? "max" : `${s}x`} (${i + 1})`}>
              {s === "max" ? "Max" : `${s}x`}
            </Seg>
          ))}
        </div>
        <Btn onClick={newTrack} title="Generate a new track (N)">
          New track
        </Btn>
        <Btn onClick={reset} title={trained ? "Reset the tally (R)" : "Start again from random drivers (R)"}>
          Reset
        </Btn>
        <Btn onClick={() => setShowRays((v) => !v)} aria-pressed={showRays} title="Show the leader's rangefinder rays (S)">
          <span className={`inline-block size-1.5 rounded-full ${showRays ? "bg-[#ff6a2e]" : "bg-white/30"}`} />
          Sensors
        </Btn>
        {!trained && (
          <>
            <Btn
              onClick={() => setFreshTracks((v) => !v)}
              aria-pressed={freshTracks}
              title="Race a brand-new track every generation, so drivers must generalise"
            >
              <span className={`inline-block size-1.5 rounded-full ${freshTracks ? "bg-[#ff6a2e]" : "bg-white/30"}`} />
              <span className="sm:hidden">Track/gen</span>
              <span className="max-sm:hidden">New track each gen</span>
            </Btn>
            <label className="flex h-7 items-center gap-2 rounded-md border border-white/15 px-2.5">
              <span className="text-white/60">Mut.<span className="max-sm:hidden">ation</span></span>
              <input
                type="range"
                min={0.01}
                max={0.5}
                step={0.01}
                value={mutation}
                onChange={(e) => setMutation(Number(e.target.value))}
                className="h-1 w-16 cursor-pointer accent-[#ff6a2e] sm:w-20"
                aria-label="Mutation rate: probability each weight is perturbed"
              />
              <span className="w-8 tabular-nums">{mutation.toFixed(2)}</span>
            </label>
          </>
        )}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, dim, className = "" }: { label: string; value: string; dim?: boolean; className?: string }) {
  return (
    <div className={`flex flex-col gap-0.5 ${className}`}>
      <span className="text-[10px] text-white/45">{label}</span>
      <span className={`tabular-nums ${dim ? "text-white/60" : "text-white"}`}>{value}</span>
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const w = 96;
  const h = 26;
  if (values.length < 2) {
    return (
      <div className="flex flex-col gap-0.5 max-sm:hidden">
        <span className="text-[10px] text-white/45">Best / gen</span>
        <svg width={w} height={h} aria-hidden="true">
          <line x1="0" x2={w} y1={h - 1} y2={h - 1} stroke="rgba(255,255,255,0.15)" strokeDasharray="2 3" />
        </svg>
      </div>
    );
  }
  const vs = values.slice(-80);
  const lo = Math.min(...vs);
  const hi = Math.max(...vs);
  const span = hi - lo || 1;
  const pts = vs.map((v, i) => [(i / (vs.length - 1)) * (w - 4) + 2, h - 3 - ((v - lo) / span) * (h - 6)]);
  const last = pts[pts.length - 1];
  return (
    <div className="flex flex-col gap-0.5 max-sm:hidden">
      <span className="text-[10px] text-white/45">Best / gen</span>
      <svg width={w} height={h} role="img" aria-label={`Best fitness per generation, latest ${Math.round(vs[vs.length - 1])}`}>
        <polyline
          points={pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ")}
          fill="none"
          stroke="rgba(255,255,255,0.75)"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
        <circle cx={last[0]} cy={last[1]} r="2" fill={ACCENT} />
      </svg>
    </div>
  );
}

const focusRing = "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-[#ff6a2e]";

function Btn({
  children,
  ...props
}: { children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={`flex h-7 items-center gap-1.5 rounded-md border border-white/15 px-2.5 uppercase tracking-wider text-white/90 transition-colors hover:bg-white/10 ${focusRing}`}
    >
      {children}
    </button>
  );
}

function Seg({
  active,
  children,
  ...props
}: { active: boolean; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={active}
      {...props}
      className={`h-7 px-2.5 uppercase tracking-wider transition-colors first:rounded-l-[5px] last:rounded-r-[5px] disabled:cursor-not-allowed disabled:opacity-40 ${
        active ? "bg-white text-[#1d2a22]" : "text-white/80 hover:bg-white/10"
      } ${focusRing}`}
    >
      {children}
    </button>
  );
}
