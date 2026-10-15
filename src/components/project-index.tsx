"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion, useMotionValue, useSpring } from "motion/react";
import type { Project } from "@/content/projects";
import { ProjectVisual } from "./project-visual";
import { EASE } from "./reveal";

// A dense, scannable index (year · title · kind · stack) instead of yet another
// card grid. On desktop a preview follows the cursor over each row.
export function ProjectIndex({ projects, tags }: { projects: Project[]; tags: string[] }) {
  const [active, setActive] = useState<string | null>(null);
  const [hovered, setHovered] = useState<Project | null>(null);
  const shown = active ? projects.filter((p) => p.tags.includes(active)) : projects;

  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 260, damping: 30, mass: 0.6 });
  const sy = useSpring(y, { stiffness: 260, damping: 30, mass: 0.6 });

  return (
    <div
      onPointerMove={(e) => {
        x.set(e.clientX);
        y.set(e.clientY);
      }}
    >
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter by tag">
        {[null, ...tags].map((t) => {
          const selected = active === t;
          return (
            <button
              key={t ?? "all"}
              role="tab"
              aria-selected={selected}
              onClick={() => setActive(t)}
              className={`relative rounded-full px-4 py-2 text-sm transition-colors ${selected ? "text-bg" : "text-muted hover:text-fg"}`}
            >
              {selected && (
                <motion.span
                  layoutId="tag-pill"
                  className="absolute inset-0 rounded-full bg-fg"
                  transition={{ type: "spring", bounce: 0.18, duration: 0.5 }}
                />
              )}
              <span className="relative">{t ?? "All"}</span>
            </button>
          );
        })}
      </div>

      <div className="label mt-12 hidden grid-cols-[90px_1.4fr_1fr_1.2fr_24px] gap-6 border-b border-line pb-3 md:grid">
        <span>Year</span>
        <span>Project</span>
        <span>Kind</span>
        <span>Stack</span>
        <span />
      </div>

      <motion.ul layout className="mt-4 md:mt-0" onPointerLeave={() => setHovered(null)}>
        <AnimatePresence mode="popLayout" initial={false}>
          {shown.map((p) => (
            <motion.li
              key={p.slug}
              layout
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4, ease: EASE }}
              className="border-b border-line"
            >
              <Link
                href={`/projects/${p.slug}`}
                onPointerEnter={() => setHovered(p)}
                className="group grid gap-1 py-6 md:grid-cols-[90px_1.4fr_1fr_1.2fr_24px] md:items-baseline md:gap-6"
              >
                <span className="font-mono text-sm text-muted">{p.year.split(" ")[0]}</span>
                <span>
                  <span className="text-2xl font-medium tracking-tight transition-colors group-hover:text-accent sm:text-3xl">
                    {p.title}
                  </span>
                  {p.demo && <span className="label ml-3 align-middle text-accent">Live demo</span>}
                  <span className="mt-1 block text-muted md:hidden">{p.summary}</span>
                </span>
                <span className="hidden text-muted md:block">{p.kind}</span>
                <span className="hidden text-sm text-muted md:block">{p.stack.slice(0, 4).join(", ")}</span>
                <span className="hidden text-muted transition-transform duration-500 group-hover:translate-x-1 group-hover:text-fg md:block">
                  →
                </span>
              </Link>
            </motion.li>
          ))}
        </AnimatePresence>
      </motion.ul>

      {/* Cursor-following preview, desktop + fine pointer only */}
      <motion.div
        aria-hidden
        className="pointer-events-none fixed left-0 top-0 z-40 hidden [@media(hover:hover)_and_(min-width:1024px)]:block"
        style={{ x: sx, y: sy }}
      >
        <AnimatePresence>
          {hovered && (
            <motion.div
              key={hovered.slug}
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.35, ease: EASE }}
              className="absolute left-6 top-6 aspect-[4/3] w-80 overflow-hidden rounded-2xl text-white shadow-2xl shadow-black/25"
              style={{ backgroundColor: hovered.tint }}
            >
              <ProjectVisual project={hovered} />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
