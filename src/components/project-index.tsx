"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { demoLabel, type Project } from "@/content/projects";
import { EASE } from "./reveal";
import { SharedTitle } from "./shared-element";

// A dense, scannable index (year · title · kind · stack) instead of yet another
// card grid.
export function ProjectIndex({ projects, tags }: { projects: Project[]; tags: string[] }) {
  const [active, setActive] = useState<string | null>(null);
  const shown = active ? projects.filter((p) => p.tags.includes(active)) : projects;

  return (
    <div>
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

      <motion.ul layout className="mt-4 md:mt-0">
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
                prefetch
                className="group grid gap-1 py-6 md:grid-cols-[90px_1.4fr_1fr_1.2fr_24px] md:items-baseline md:gap-6"
              >
                <span className="font-mono text-sm text-muted">{p.year.split(" ")[0]}</span>
                <span>
                  <SharedTitle slug={p.slug}>
                    <span className="inline-block text-2xl font-medium tracking-tight transition-colors group-hover:text-accent sm:text-3xl">
                      {p.title}
                    </span>
                  </SharedTitle>
                  {p.demo && <span className="label ml-3 align-middle text-accent">{demoLabel(p)}</span>}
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

    </div>
  );
}
