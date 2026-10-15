"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion, useMotionValue, useSpring } from "motion/react";
import type { Project } from "@/content/projects";
import { ProjectVisual } from "../project-visual";
import { EASE } from "../reveal";

// Big typographic rows instead of cards. The project's image trails the cursor
// on desktop; the title slides over on hover.
export function WorkList({ projects, start = 1 }: { projects: Project[]; start?: number }) {
  const [hovered, setHovered] = useState<Project | null>(null);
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
      onPointerLeave={() => setHovered(null)}
    >
      <ul className="border-t border-line">
        {projects.map((p, i) => (
          <li key={p.slug} className="border-b border-line">
            <Link
              href={`/projects/${p.slug}`}
              onPointerEnter={() => setHovered(p)}
              className="group grid grid-cols-[2.5rem_1fr_auto] items-baseline gap-x-4 py-6 sm:grid-cols-[4rem_1fr_auto] sm:py-8"
            >
              <span className="font-mono text-sm text-faint">{String(start + i).padStart(2, "0")}</span>
              <span>
                <span className="block text-[clamp(2rem,5.5vw,4.75rem)] font-medium leading-[0.95] tracking-[-0.045em] transition-[transform,color] duration-500 ease-[var(--ease-out)] group-hover:translate-x-3 group-hover:text-accent">
                  {p.title}
                </span>
                <span className="mt-3 block max-w-xl text-muted">{p.summary}</span>
              </span>
              <span className="label hidden text-right sm:block">
                {p.kind}
                <br />
                {p.year}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <motion.div
        aria-hidden
        className="pointer-events-none fixed left-0 top-0 z-40 hidden [@media(hover:hover)_and_(min-width:1024px)]:block"
        style={{ x: sx, y: sy }}
      >
        <AnimatePresence>
          {hovered && (
            <motion.div
              key={hovered.slug}
              initial={{ opacity: 0, scale: 0.85, rotate: -2 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.35, ease: EASE }}
              className="absolute left-8 top-[-6rem] aspect-[4/3] w-[22rem] overflow-hidden rounded-2xl text-white shadow-2xl shadow-black/25"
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
