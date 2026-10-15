"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Project } from "@/content/projects";
import { ProjectVisual } from "./project-visual";
import { EASE } from "./reveal";

export function ProjectGrid({ projects, tags }: { projects: Project[]; tags: string[] }) {
  const [active, setActive] = useState<string | null>(null);
  const shown = active ? projects.filter((p) => p.tags.includes(active)) : projects;

  return (
    <>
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

      <motion.ul layout className="mt-10 grid gap-x-6 gap-y-14 md:grid-cols-2">
        <AnimatePresence mode="popLayout">
          {shown.map((p) => (
            <motion.li
              key={p.slug}
              layout
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.5, ease: EASE }}
            >
              <Link href={`/projects/${p.slug}`} className="group block">
                <div
                  className="aspect-[4/3] overflow-hidden rounded-3xl"
                  style={{ backgroundColor: p.tint }}
                >
                  <div className="size-full transition-transform duration-[1.2s] ease-[var(--ease-out)] group-hover:scale-[1.04]">
                    <ProjectVisual project={p} />
                  </div>
                </div>
                <div className="mt-5 flex items-baseline justify-between gap-4">
                  <h2 className="text-2xl font-medium tracking-tight">{p.title}</h2>
                  <span className="font-mono text-xs text-muted">{p.year}</span>
                </div>
                <p className="mt-1 text-muted">{p.summary}</p>
              </Link>
            </motion.li>
          ))}
        </AnimatePresence>
      </motion.ul>
    </>
  );
}
