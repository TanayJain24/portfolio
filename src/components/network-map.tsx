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

export function NetworkMap() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.4 });
  const reduce = useReducedMotion();

  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [epoch, setEpoch] = useState(0);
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

  return (
    <div ref={ref} className="grid overflow-hidden rounded-[28px] bg-[#12110e] text-[#ece8de] ring-1 ring-white/5 sm:rounded-[36px] lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="relative min-w-0">
        <div className="flex items-center justify-between px-6 pt-6 font-mono text-[11px] uppercase tracking-[0.08em] text-[#ece8de]/45 sm:px-8 sm:pt-7">
          <span>
            {network.length} nodes · {edgeCount} edges
          </span>
          <span className="tabular-nums">
            epoch {String(epoch).padStart(3, "0")} · loss <span className="text-[#ff6a2e]">{loss}</span>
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
            {LAYERS.map((l) => (
              <text
                key={l.id}
                x={LAYER_X[l.id]}
                y={26}
                textAnchor="middle"
                className="fill-[#ece8de]/35 font-mono text-[11px] uppercase tracking-[0.08em]"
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
              const width = 0.6 + 0.9 * Math.sqrt((from.weight ?? 1) * (to.weight ?? 1));

              let stroke = "rgba(236,232,222,0.13)";
              if (path) stroke = lit ? "#ff6a2e" : "rgba(236,232,222,0.05)";
              else if (firing) stroke = "rgba(255,106,46,0.75)";
              else if (settled) stroke = "rgba(255,106,46,0.28)";

              return (
                <g key={`${from.id}-${to.id}`}>
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={stroke}
                    strokeWidth={lit ? width + 0.6 : width}
                    className="transition-[stroke,stroke-width] duration-300"
                  />
                  {firing && (
                    <motion.circle
                      key={`${phase.dir}-${phase.layer}`}
                      r={3}
                      fill="#ff6a2e"
                      initial={phase.dir === "fwd" ? { cx: a.x, cy: a.y, opacity: 1 } : { cx: b.x, cy: b.y, opacity: 1 }}
                      animate={phase.dir === "fwd" ? { cx: b.x, cy: b.y, opacity: 0.2 } : { cx: a.x, cy: a.y, opacity: 0.2 }}
                      transition={{ duration: STEP_MS / 1000, ease: "easeInOut" }}
                    />
                  )}
                </g>
              );
            })}

            {network.map((n) => {
              const p = pos.get(n.id)!;
              const isActive = n.id === active;
              const dim = !onPath(n.id);
              const layer = LAYER_INDEX[n.layer];
              const pulsing = !!phase && phase.layer === layer && !path;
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
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isActive ? p.r + 3 : pulsing ? p.r + 1.5 : p.r}
                    className="ring transition-[r,fill,stroke] duration-300"
                    fill={isActive || pulsing ? "rgba(255,106,46,0.22)" : "rgba(18,17,14,1)"}
                    stroke={isActive ? "#ff6a2e" : pulsing ? "rgba(255,106,46,0.8)" : "rgba(236,232,222,0.4)"}
                    strokeWidth={1.2}
                  />
                  {isActive && <circle cx={p.x} cy={p.y} r={p.r + 9} fill="none" stroke="rgba(255,106,46,0.25)" />}
                  <circle cx={p.x} cy={p.y} r={n.layer === "output" ? 4.5 : 3} fill={isActive || pulsing || selected === n.id ? "#ff6a2e" : "#ece8de"} />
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
        <p className="px-6 pb-5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#ece8de]/35 sm:px-8 lg:hidden">
          ← drag to explore · tap a node →
        </p>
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
          Runs in your browser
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
