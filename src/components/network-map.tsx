"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { LAYERS, edgeCount, network, type Layer, type NetNode } from "@/content/network";
import { projects } from "@/content/projects";
import { experience } from "@/content/site";
import { EASE } from "./reveal";

// Fixed drawing space; the SVG scales to fit. Layers read left → right like
// inference, and every few seconds a forward + backward pass sweeps through.
const W = 1000;
const H = 620;
const PAD_Y = 64;
const LAYER_X: Record<Layer, number> = { input: 70, experience: 300, project: 530, capability: 770, output: 935 };
const LAYER_INDEX: Record<Layer, number> = { input: 0, experience: 1, project: 2, capability: 3, output: 4 };
const STEP_MS = 420;
const REST_MS = 5200;

type Pos = { x: number; y: number; r: number };
type Phase = { dir: "fwd" | "bwd"; layer: number } | null;

const byId = new Map(network.map((n) => [n.id, n]));
const parents = new Map<string, string[]>();
for (const n of network) for (const t of n.to) parents.set(t, [...(parents.get(t) ?? []), n.id]);

function layout(): Map<string, Pos> {
  const pos = new Map<string, Pos>();
  for (const { id: layer } of LAYERS) {
    const nodes = network.filter((n) => n.layer === layer);
    nodes.forEach((n, i) => {
      const y = nodes.length === 1 ? H / 2 : PAD_Y + (i / (nodes.length - 1)) * (H - PAD_Y * 2 - 14);
      pos.set(n.id, { x: LAYER_X[layer], y, r: 10 * (n.weight ?? 1) });
    });
  }
  return pos;
}

const pos = layout();

// Everything upstream and downstream of a node: the paths that "fire" with it.
function lineage(id: string) {
  const up = new Set<string>();
  const down = new Set<string>();
  const walk = (start: string, next: (id: string) => string[], into: Set<string>) => {
    const stack = [start];
    while (stack.length) {
      for (const n of next(stack.pop()!)) {
        if (into.has(n)) continue;
        into.add(n);
        stack.push(n);
      }
    }
  };
  walk(id, (n) => parents.get(n) ?? [], up);
  walk(id, (n) => byId.get(n)?.to ?? [], down);
  return { up, down };
}

function usePass(enabled: boolean, onEpoch: () => void) {
  const [phase, setPhase] = useState<Phase>(null);
  const epochRef = useRef(onEpoch);
  useEffect(() => {
    epochRef.current = onEpoch;
  });

  useEffect(() => {
    if (!enabled) return;
    const steps: Phase[] = [
      ...[0, 1, 2, 3, 4].map((layer) => ({ dir: "fwd" as const, layer })),
      ...[4, 3, 2, 1, 0].map((layer) => ({ dir: "bwd" as const, layer })),
    ];
    let i = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      if (i < steps.length) {
        setPhase(steps[i++]);
        timer = setTimeout(tick, STEP_MS);
      } else {
        setPhase(null);
        epochRef.current();
        i = 0;
        timer = setTimeout(tick, REST_MS);
      }
    };
    timer = setTimeout(tick, 700);
    return () => {
      clearTimeout(timer);
      setPhase(null);
    };
  }, [enabled]);

  return phase;
}

// Between passes, single sparks wander along random edges so the network never
// looks switched off.
type Spark = { id: number; edge: number };
function useSparks(enabled: boolean, edgeTotal: number) {
  const [sparks, setSparks] = useState<Spark[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let n = 0;
    const timer = setInterval(() => {
      setSparks((s) => [...s.slice(-5), { id: n++, edge: Math.floor(Math.random() * edgeTotal) }]);
    }, 450);
    return () => {
      clearInterval(timer);
      setSparks([]);
    };
  }, [enabled, edgeTotal]);
  const done = (id: number) => setSparks((s) => s.filter((x) => x.id !== id));
  return [sparks, done] as const;
}

export function NetworkMap() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.4 });
  const seen = useInView(ref, { amount: 0.25, once: true });
  const reduce = useReducedMotion();

  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [epoch, setEpoch] = useState(0);
  const [hoveredLayer, setHoveredLayer] = useState<Layer | null>(null);
  const active = hovered ?? selected;

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelected(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  const phase = usePass(inView && !reduce && !active, () => setEpoch((e) => e + 1));
  const loss = (0.04 + 0.86 * Math.exp(-epoch / 3)).toFixed(3);

  const path = useMemo(() => (active ? lineage(active) : null), [active]);
  const onPath = (id: string) => !path || id === active || path.up.has(id) || path.down.has(id);
  const edgeOnPath = (from: string, to: string) =>
    !!path &&
    (((from === active || path.up.has(from)) && (to === active || path.up.has(to))) ||
      ((from === active || path.down.has(from)) && (to === active || path.down.has(to))));

  const edges = network.flatMap((n) => n.to.map((t) => ({ from: n, to: byId.get(t)! })));
  const [sparks, sparkDone] = useSparks(inView && !reduce && !phase && !active, edges.length);
  const intro = seen && !reduce;
  const scanLayer = phase?.layer ?? null;

  return (
    <div ref={ref} className="grid overflow-hidden rounded-[28px] bg-[#12110e] text-[#ece8de] ring-1 ring-white/5 sm:rounded-[36px] lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="relative min-w-0">
        <div className="flex items-center justify-between px-6 pt-6 font-mono text-[11px] uppercase tracking-[0.08em] text-[#ece8de]/45 sm:px-8 sm:pt-7">
          <span>
            {network.length} nodes · {edgeCount} edges
          </span>
          <span className="tabular-nums">
            epoch{" "}
            <motion.span
              key={epoch}
              className="inline-block"
              initial={{ opacity: 0.3, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
            >
              {String(epoch).padStart(3, "0")}
            </motion.span>{" "}
            · loss <span className="text-[#ff6a2e]">{loss}</span>
          </span>
        </div>

        <div className="overflow-x-auto overscroll-x-contain [scrollbar-width:none]" data-lenis-prevent-touch>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="block h-auto w-full min-w-[720px] select-none"
            role="group"
            aria-label="My background as a neural network. Select a node for details."
            onClick={() => setSelected(null)}
          >
            <defs>
              <filter id="nm-glow" x="-100%" y="-100%" width="300%" height="300%">
                <feGaussianBlur stdDeviation="3" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <radialGradient id="nm-halo">
                <stop offset="0%" stopColor="#ff6a2e" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#ff6a2e" stopOpacity="0" />
              </radialGradient>
              <pattern id="nm-dots" width="20" height="20" patternUnits="userSpaceOnUse">
                <circle cx="1" cy="1" r="0.8" fill="rgba(236,232,222,0.07)" />
              </pattern>
            </defs>
            <rect width={W} height={H} fill="url(#nm-dots)" />

            {/* Layer columns: lit while the pass sweeps through them, or on label hover. */}
            {LAYERS.map((l) => {
              const on = hoveredLayer === l.id || (scanLayer === LAYER_INDEX[l.id] && !path);
              return (
                <motion.rect
                  key={`col-${l.id}`}
                  x={LAYER_X[l.id] - 62}
                  y={42}
                  width={124}
                  height={H - 54}
                  rx={18}
                  fill="rgba(236,232,222,0.035)"
                  stroke="rgba(236,232,222,0.07)"
                  initial={false}
                  animate={{ opacity: on ? 1 : 0 }}
                  transition={{ duration: 0.3, ease: "easeOut" }}
                  pointerEvents="none"
                />
              );
            })}

            {LAYERS.map((l) => (
              <text
                key={l.id}
                x={LAYER_X[l.id]}
                y={26}
                textAnchor="middle"
                onMouseEnter={() => setHoveredLayer(l.id)}
                onMouseLeave={() => setHoveredLayer(null)}
                className={`cursor-default font-mono text-[11px] uppercase tracking-[0.08em] transition-[fill] duration-200 ${
                  hoveredLayer === l.id ? "fill-[#ece8de]/70" : "fill-[#ece8de]/35"
                }`}
              >
                {l.label}
              </text>
            ))}

            {edges.map(({ from, to }) => {
              const a = pos.get(from.id)!;
              const b = pos.get(to.id)!;
              const fromL = LAYER_INDEX[from.layer];
              const toL = LAYER_INDEX[to.layer];
              const firing = !!phase && (phase.dir === "fwd" ? toL === phase.layer : fromL === phase.layer);
              const settled = !!phase && (phase.dir === "fwd" ? toL < phase.layer : fromL > phase.layer);
              const lit = edgeOnPath(from.id, to.id);
              const width = 0.6 + 1.7 * Math.sqrt((from.weight ?? 1) * (to.weight ?? 1));

              let stroke = "rgba(236,232,222,0.13)";
              if (path) stroke = lit ? "#ff6a2e" : "rgba(236,232,222,0.05)";
              else if (firing) stroke = "rgba(255,106,46,0.85)";
              else if (settled) stroke = "rgba(255,106,46,0.3)";

              const [sx, sy, ex, ey] = phase?.dir === "bwd" ? [b.x, b.y, a.x, a.y] : [a.x, a.y, b.x, b.y];

              return (
                <g key={`${from.id}-${to.id}`}>
                  <motion.line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={stroke}
                    strokeWidth={lit || firing ? width + 0.7 : width}
                    strokeLinecap="round"
                    className="transition-[stroke,stroke-width] duration-300"
                    filter={lit || firing ? "url(#nm-glow)" : undefined}
                    // same first frame on server and client (reduce is unknown until hydration)
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: intro || reduce ? 1 : 0 }}
                    transition={reduce ? { duration: 0 } : { duration: 0.9, delay: 0.25 + fromL * 0.22, ease: EASE }}
                  />
                  {firing && (
                    <g key={`${phase.dir}-${phase.layer}`} filter="url(#nm-glow)">
                      <motion.circle
                        r={4}
                        fill="#ff6a2e"
                        initial={{ cx: sx, cy: sy, opacity: 1 }}
                        animate={{ cx: ex, cy: ey, opacity: [1, 1, 0.15] }}
                        transition={{ duration: STEP_MS / 1000, ease: "easeInOut" }}
                      />
                      <motion.circle
                        r={2.2}
                        fill="#ffb08f"
                        initial={{ cx: sx, cy: sy, opacity: 0.8 }}
                        animate={{ cx: ex, cy: ey, opacity: [0.8, 0.6, 0] }}
                        transition={{ duration: STEP_MS / 1000, ease: "easeInOut", delay: 0.06 }}
                      />
                    </g>
                  )}
                </g>
              );
            })}

            {sparks.map((sp) => {
              const e = edges[sp.edge];
              if (!e) return null;
              const a = pos.get(e.from.id)!;
              const b = pos.get(e.to.id)!;
              return (
                <g key={sp.id} filter="url(#nm-glow)">
                  <motion.line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="#ff6a2e"
                    strokeWidth={1.4}
                    strokeLinecap="round"
                    initial={{ pathLength: 0, opacity: 0.7 }}
                    animate={{ pathLength: 1, opacity: [0.7, 0.5, 0] }}
                    transition={{ duration: 1.6, ease: "easeInOut" }}
                  />
                  <motion.circle
                    r={3.2}
                    fill="#ff6a2e"
                    initial={{ cx: a.x, cy: a.y, opacity: 0 }}
                    animate={{ cx: b.x, cy: b.y, opacity: [0, 1, 1, 0] }}
                    transition={{ duration: 1.6, ease: "easeInOut" }}
                    onAnimationComplete={() => sparkDone(sp.id)}
                  />
                </g>
              );
            })}

            {network.map((n) => {
              const p = pos.get(n.id)!;
              const isActive = n.id === active;
              const dim = !onPath(n.id);
              const layer = LAYER_INDEX[n.layer];
              const pulsing = !!phase && phase.layer === layer && !path;
              const lit = !path && !!phase && (phase.dir === "fwd" ? layer < phase.layer : layer > phase.layer);
              return (
                <g
                  key={n.id}
                  role="button"
                  tabIndex={0}
                  aria-label={n.label}
                  aria-pressed={selected === n.id}
                  className="cursor-pointer outline-none [&:focus-visible_.ring]:stroke-[#ece8de]"
                  style={{ opacity: dim ? 0.28 : 1, transition: "opacity 300ms" }}
                  onMouseEnter={() => setHovered(n.id)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(n.id)}
                  onBlur={() => setHovered(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelected((s) => (s === n.id ? null : n.id));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelected((s) => (s === n.id ? null : n.id));
                    }
                  }}
                >
                  {/* generous invisible hit area */}
                  <circle cx={p.x} cy={p.y} r={p.r + 14} fill="transparent" />
                  <motion.g
                    initial={{ opacity: 0 }}
                    animate={{ opacity: intro || reduce ? 1 : 0 }}
                    transition={reduce ? { duration: 0 } : { duration: 0.6, delay: intro ? 0.15 + layer * 0.22 : 0, ease: EASE }}
                  >
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={p.r * 2.6}
                      fill="url(#nm-halo)"
                      className="transition-opacity duration-300"
                      opacity={isActive ? 0.9 : pulsing ? 0.75 : lit || (path && !dim) ? 0.3 : 0}
                    />
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isActive ? p.r * 1.25 : pulsing ? p.r * 1.15 : p.r}
                      className="ring transition-[r,fill,stroke] duration-300 ease-[cubic-bezier(.34,1.56,.64,1)]"
                      fill={isActive || pulsing ? "rgba(255,106,46,0.26)" : "rgba(255,106,46,0.08)"}
                      stroke={isActive ? "#ff6a2e" : pulsing ? "rgba(255,106,46,0.9)" : "rgba(255,106,46,0.42)"}
                      strokeWidth={1.2}
                    />
                    {isActive && <circle cx={p.x} cy={p.y} r={p.r * 1.25 + 8} fill="none" stroke="rgba(255,106,46,0.3)" />}
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={n.layer === "output" ? 4.5 : 3}
                      fill={isActive || pulsing || lit || selected === n.id ? "#ff6a2e" : "#ece8de"}
                      filter={isActive || pulsing ? "url(#nm-glow)" : undefined}
                    />
                  </motion.g>
                  <text
                    x={p.x}
                    y={p.y + p.r + 18}
                    textAnchor="middle"
                    className={`font-mono text-[12.5px] transition-[fill] duration-300 ${
                      isActive ? "fill-[#ece8de]" : "fill-[#ece8de]/60"
                    } ${n.layer === "output" ? "fill-[#ff6a2e]" : ""}`}
                    style={{ paintOrder: "stroke", stroke: "#12110e", strokeWidth: 5, strokeLinejoin: "round" }}
                  >
                    {n.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        <div className="flex items-center justify-between gap-4 px-6 pb-5 font-mono text-[10px] uppercase tracking-[0.1em] text-[#ece8de]/30 sm:px-8 sm:pb-6">
          <span>Neural architecture v2.0 // 5-layer topology</span>
          <span className="lg:hidden">← drag · tap a node</span>
          <span className="hidden tabular-nums lg:inline">
            {phase ? `${phase.dir === "fwd" ? "forward" : "backprop"} · layer ${phase.layer}` : active ? "trace" : "idle"}
          </span>
        </div>
      </div>

      <aside className="relative min-h-[340px] border-t border-white/[0.07] lg:border-l lg:border-t-0" aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={selected ?? "overview"}
            initial={{ opacity: 0, y: 10, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -6, filter: "blur(4px)" }}
            transition={{ duration: 0.45, ease: EASE }}
            className="flex h-full flex-col p-6 sm:p-8"
          >
            {selected ? <Detail node={byId.get(selected)!} onClose={() => setSelected(null)} /> : <Overview />}
          </motion.div>
        </AnimatePresence>
      </aside>
    </div>
  );
}

const kicker = "font-mono text-[11px] uppercase tracking-[0.08em] text-[#ece8de]/45";

function Overview() {
  return (
    <>
      <p className={kicker}>model.summary()</p>
      <h3 className="mt-4 text-3xl font-medium leading-[1.05] tracking-[-0.035em]">
        Five layers, <span className="font-serif font-normal italic">one</span> engineer.
      </h3>
      <p className="mt-4 leading-relaxed text-[#ece8de]/70">
        My background, drawn as the thing I like building most. Where I started on the left, where I&apos;ve worked
        and what I built in the middle, and what it adds up to on the right.
      </p>
      <p className="mt-4 leading-relaxed text-[#ece8de]/70">
        Three of the project nodes run live in your browser. Open one.
      </p>
      <p className={`${kicker} mt-auto pt-8`}>
        <span className="text-[#ff6a2e]">●</span> Hover to trace a path · click a node to open it
      </p>
    </>
  );
}

function Detail({ node, onClose }: { node: NetNode; onClose: () => void }) {
  const project = node.project ? projects.find((p) => p.slug === node.project) : undefined;
  const job = node.org ? experience.find((e) => e.org === node.org) : undefined;

  const eyebrow = job ? `${job.period} · ${job.place}` : project ? project.kind : node.kicker;
  const title = job ? job.org : project?.title ?? node.label;
  const sub = job?.title;
  const body = job ? undefined : project ? project.summary : node.body;
  const points = job ? job.points.slice(0, 3) : node.points;

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <p className={kicker}>{eyebrow}</p>
        <button
          onClick={onClose}
          className="-mr-2 -mt-2 rounded-full px-2 py-1 font-mono text-xs text-[#ece8de]/45 transition-colors hover:text-[#ece8de]"
          aria-label="Close details"
        >
          esc ✕
        </button>
      </div>
      <h3 className="mt-4 text-3xl font-medium leading-[1.05] tracking-[-0.035em]">{title}</h3>
      {sub && <p className="mt-1 text-[#ece8de]/60">{sub}</p>}
      {project?.demo && (
        <span className="mt-4 inline-flex w-fit items-center gap-2 rounded-full bg-white/[0.07] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[#ece8de]/80">
          <span className="size-1.5 rounded-full bg-[#ff6a2e]" />
          {project.demo === "pantheon" ? "Public site tour" : "Runs in your browser"}
        </span>
      )}
      {body && <p className="mt-4 leading-relaxed text-[#ece8de]/70">{body}</p>}

      {project?.stats && (
        <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-white/[0.07]">
          {project.stats.slice(0, 4).map((s, i, all) => (
            <div key={s.label} className={`bg-[#12110e] p-3 ${all.length % 2 && i === all.length - 1 ? "col-span-2" : ""}`}>
              <dd className="text-xl font-medium tracking-tight">{s.value}</dd>
              <dt className="mt-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[#ece8de]/45">{s.label}</dt>
            </div>
          ))}
        </dl>
      )}

      {points && (
        <ul className="mt-5 space-y-2.5 text-[15px] leading-snug text-[#ece8de]/75">
          {points.map((pt) => (
            <li key={pt} className="relative pl-5 before:absolute before:left-0 before:top-[0.65em] before:h-px before:w-2.5 before:bg-[#ff6a2e]">
              {pt}
            </li>
          ))}
        </ul>
      )}

      {project && (
        <ul className="mt-5 flex flex-wrap gap-1.5">
          {project.stack.slice(0, 6).map((t) => (
            <li key={t} className="rounded-full border border-white/15 px-2.5 py-1 font-mono text-[11px] text-[#ece8de]/70">
              {t}
            </li>
          ))}
        </ul>
      )}

      {project && (
        <Link
          href={`/projects/${project.slug}`}
          className="group mt-auto inline-flex w-fit items-center gap-3 pt-8 text-[15px] font-medium"
        >
          {project.demo ? "Open the live demo" : "Read the write-up"}
          <span className="grid size-9 place-items-center rounded-full bg-[#ece8de] text-[#12110e] transition-transform duration-500 ease-[var(--ease-out)] group-hover:-rotate-45">
            →
          </span>
        </Link>
      )}
    </>
  );
}
