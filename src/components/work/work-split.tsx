"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView } from "motion/react";
import { demoLabel, type Project } from "@/content/projects";
import { EASE, Reveal } from "../reveal";
import { SharedMedia, SharedTitle } from "../shared-element";
import { Playable } from "./playable";
import { WorkList } from "./work-list";

// Text scrolls on the left while one sticky screen on the right follows along,
// like an Apple feature walkthrough. When a project with a demo is in focus,
// that screen *is* the demo — running, no play button.
export function WorkSplit({ featured, rest }: { featured: Project[]; rest: Project[] }) {
  const [active, setActive] = useState(0);
  const p = featured[active];

  return (
    <section id="work" className="scroll-mt-16">
      <div className="mx-auto max-w-[1400px] px-5 sm:px-10">
        <div className="flex items-end justify-between gap-6">
          <Reveal>
            <span className="label">02 · Selected work</span>
            <h2 className="mt-4 text-5xl font-medium tracking-[-0.045em] sm:text-7xl">
              Things I&apos;ve <span className="font-serif font-normal italic">shipped</span>
            </h2>
          </Reveal>
          <span className="label hidden max-w-[16rem] text-right sm:block">
            Three of these run live, right here in your browser
          </span>
        </div>

        <div className="relative mt-8 lg:grid lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.3fr)] lg:gap-14">
          <div>
            {featured.map((f, i) => (
              <Chapter key={f.slug} project={f} index={i} total={featured.length} onActive={setActive} />
            ))}
          </div>

          <div className="hidden lg:block">
            <div className="sticky top-[9svh]">
              <div className="relative h-[78svh] overflow-hidden rounded-[32px]">
                <AnimatePresence initial={false}>
                  <motion.div
                    key={p.slug}
                    className="absolute inset-0"
                    initial={{ opacity: 0, scale: 1.04, filter: "blur(8px)" }}
                    animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.7, ease: EASE }}
                  >
                    <SharedMedia slug={p.slug}>
                      <Playable project={p} priority={active === 0} />
                    </SharedMedia>
                  </motion.div>
                </AnimatePresence>
              </div>
              <div className="mt-4 flex items-center justify-between px-1">
                <span className="label flex items-center gap-2">
                  {p.demo ? (
                    <>
                      <span className="size-1.5 animate-pulse rounded-full bg-accent" />
                      {p.demo === "pantheon" ? "Video" : "Live"} · {p.title}
                    </>
                  ) : (
                    p.title
                  )}
                </span>
                <span className="flex gap-1.5" aria-hidden>
                  {featured.map((f, i) => (
                    <span
                      key={f.slug}
                      className={`h-1 rounded-full transition-all duration-500 ${i === active ? "w-8 bg-fg" : "w-1 bg-faint"}`}
                    />
                  ))}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="pb-[12vh] pt-[6vh]">
          <Reveal>
            <h3 className="label mb-6">Also</h3>
          </Reveal>
          <WorkList projects={rest} start={featured.length + 1} />
        </div>
      </div>
    </section>
  );
}

function Chapter({
  project: p,
  index,
  total,
  onActive,
}: {
  project: Project;
  index: number;
  total: number;
  onActive: (i: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const centered = useInView(ref, { margin: "-45% 0px -45% 0px" });
  useEffect(() => {
    if (centered) onActive(index);
  }, [centered, onActive, index]);

  return (
    <div ref={ref} className="flex flex-col justify-center py-14 lg:min-h-[88svh] lg:py-0">
      {/* On small screens the media sits inline with each chapter. */}
      <div className={`mb-8 overflow-hidden rounded-[24px] lg:hidden ${p.demo ? "aspect-[4/5] sm:aspect-[4/3]" : "aspect-[4/3]"}`}>
        <Playable project={p} />
      </div>

      <motion.div
        animate={{ opacity: centered ? 1 : 0.35 }}
        transition={{ duration: 0.5, ease: EASE }}
        className="max-lg:!opacity-100"
      >
        <p className="label">
          {String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")} · {p.kind}
        </p>
        <h3 className="mt-4 text-5xl font-medium leading-[0.95] tracking-[-0.045em] xl:text-6xl">
          <SharedTitle slug={p.slug}>
            <span className="inline-block">{p.title}</span>
          </SharedTitle>
        </h3>
        {p.demo && (
          <span className="mt-5 inline-flex items-center gap-2 rounded-full bg-accent/10 px-3.5 py-1.5 font-mono text-xs uppercase tracking-[0.08em] text-accent">
            <span className="size-1.5 animate-pulse rounded-full bg-accent" />
            {demoLabel(p)}
            <span className="hidden lg:inline"> · {p.demo === "pantheon" ? "playing" : "it\u2019s running"} →</span>
          </span>
        )}
        <p className="mt-5 max-w-md text-lg leading-snug text-muted">{p.summary}</p>

        {p.stats && (
          <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-4">
            {p.stats.map((s) => (
              <div key={s.label}>
                <dd className="text-3xl font-medium tracking-[-0.04em]">{s.value}</dd>
                <dt className="label mt-1">{s.label}</dt>
              </div>
            ))}
          </dl>
        )}

        <Link
          href={`/projects/${p.slug}`}
          prefetch
          className="group mt-8 inline-flex items-center gap-2 rounded-full border border-line px-5 py-3 text-[15px] transition-colors hover:bg-fg hover:text-bg"
        >
          {p.demo ? "How it works" : "Read more"}
          <span className="transition-transform duration-500 group-hover:translate-x-1">→</span>
        </Link>
      </motion.div>
    </div>
  );
}
