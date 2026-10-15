"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Project } from "@/content/projects";
import { EASE, Reveal } from "../reveal";
import { Playable } from "./playable";
import { WorkList } from "./work-list";

// Variant A — "Playground". The demos aren't behind a click: one big stage
// that starts running as soon as you reach it, with a switcher between the
// three. Everything else follows as a typographic list.
export function WorkPlayground({ demos, rest }: { demos: Project[]; rest: Project[] }) {
  const [i, setI] = useState(0);
  const p = demos[i];

  return (
    <section id="work" className="scroll-mt-16">
      <div className="mx-auto max-w-[1400px] px-5 sm:px-10">
        <Reveal>
          <span className="label">02 — Play</span>
          <h2 className="mt-4 text-5xl font-medium tracking-[-0.045em] sm:text-7xl">
            Don&apos;t read about it. <span className="font-serif font-normal italic text-accent">Run it.</span>
          </h2>
          <p className="mt-5 max-w-xl text-lg text-muted">
            Three of my projects run live on this page — the real code, in your browser. No install, no screen recording.
          </p>
        </Reveal>

        <div className="mt-10 flex flex-wrap gap-2" role="tablist" aria-label="Choose a demo">
          {demos.map((d, j) => (
            <button
              key={d.slug}
              role="tab"
              aria-selected={i === j}
              onClick={() => setI(j)}
              className={`relative rounded-full px-5 py-2.5 text-[15px] transition-colors ${i === j ? "text-bg" : "text-muted hover:text-fg"}`}
            >
              {i === j && (
                <motion.span
                  layoutId="demo-tab"
                  className="absolute inset-0 rounded-full bg-fg"
                  transition={{ type: "spring", bounce: 0.18, duration: 0.5 }}
                />
              )}
              <span className="relative flex items-center gap-2">
                {i === j && <span className="size-1.5 animate-pulse rounded-full bg-accent" />}
                {d.title}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="mx-auto mt-6 max-w-[1500px] px-3 sm:px-6">
        <div className="relative h-[78svh] min-h-[480px] overflow-hidden rounded-[28px] sm:rounded-[36px] md:aspect-[16/9] md:h-auto md:max-h-[86svh] md:min-h-0 md:w-full">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={p.slug}
              className="absolute inset-0"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5, ease: EASE }}
            >
              <Playable project={p} autoStart />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <div className="mx-auto max-w-[1400px] px-5 sm:px-10">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={p.slug}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4, ease: EASE }}
            className="grid gap-8 py-8 lg:grid-cols-[1.3fr_1fr] lg:gap-16"
          >
            <div>
              <p className="label">{p.kind} · {p.year}</p>
              <p className="mt-3 text-lg leading-relaxed text-fg/80">{p.demoNote ?? p.summary}</p>
              <Link
                href={`/projects/${p.slug}`}
                className="group mt-5 inline-flex items-center gap-2 text-[15px] font-medium hover:text-accent"
              >
                How {p.title} works
                <span className="transition-transform duration-500 group-hover:translate-x-1">→</span>
              </Link>
            </div>
            {p.stats && (
              <dl className="grid grid-cols-3 gap-6 self-start lg:gap-10">
                {p.stats.map((s) => (
                  <div key={s.label}>
                    <dd className="text-4xl font-medium tracking-[-0.04em]">{s.value}</dd>
                    <dt className="label mt-1">{s.label}</dt>
                  </div>
                ))}
              </dl>
            )}
          </motion.div>
        </AnimatePresence>

        <div className="pb-[12vh] pt-[8vh]">
          <Reveal>
            <h3 className="label mb-6">More work</h3>
          </Reveal>
          <WorkList projects={rest} start={demos.length + 1} />
        </div>
      </div>
    </section>
  );
}
