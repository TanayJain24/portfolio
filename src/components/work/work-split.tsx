"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView } from "motion/react";
import type { Project } from "@/content/projects";
import { EASE, Reveal } from "../reveal";
import { Playable } from "./playable";
import { WorkList } from "./work-list";

// Variant B — "Split". Text scrolls on the left while one sticky screen on the
// right follows along, like an Apple feature walkthrough. Demo projects get a
// Play button that turns that screen into the live demo.
export function WorkSplit({ featured, rest }: { featured: Project[]; rest: Project[] }) {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState<string | null>(null);
  const p = featured[active];

  return (
    <section id="work" className="scroll-mt-16">
      <div className="mx-auto max-w-[1400px] px-5 sm:px-10">
        <Reveal>
          <span className="label">02 — Selected work</span>
          <h2 className="mt-4 text-5xl font-medium tracking-[-0.045em] sm:text-7xl">
            Things I&apos;ve <span className="font-serif font-normal italic">shipped</span>
          </h2>
        </Reveal>

        <div className="relative mt-8 lg:grid lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.3fr)] lg:gap-14">
          <div>
            {featured.map((f, i) => (
              <Chapter
                key={f.slug}
                project={f}
                index={i}
                total={featured.length}
                onActive={() => setActive(i)}
                playing={playing === f.slug}
                onPlay={() => setPlaying(f.slug)}
              />
            ))}
          </div>

          <div className="hidden lg:block">
            <div className="sticky top-[11svh] h-[78svh] overflow-hidden rounded-[32px]">
              <AnimatePresence initial={false}>
                <motion.div
                  key={p.slug}
                  className="absolute inset-0"
                  initial={{ opacity: 0, scale: 1.04, filter: "blur(8px)" }}
                  animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.7, ease: EASE }}
                >
                  <Playable project={p} playing={playing === p.slug} onPlay={() => setPlaying(p.slug)} priority={active === 0} />
                </motion.div>
              </AnimatePresence>
              <div
                className={`pointer-events-none absolute right-5 top-5 flex gap-1.5 transition-opacity duration-500 ${playing === p.slug ? "opacity-0" : ""}`}
              >
                {featured.map((f, i) => (
                  <span
                    key={f.slug}
                    className={`h-1 rounded-full transition-all duration-500 ${i === active ? "w-8 bg-white" : "w-1 bg-white/40"}`}
                  />
                ))}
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
  playing,
  onPlay,
}: {
  project: Project;
  index: number;
  total: number;
  onActive: () => void;
  playing: boolean;
  onPlay: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const centered = useInView(ref, { margin: "-45% 0px -45% 0px" });
  useEffect(() => {
    if (centered) onActive();
  }, [centered, onActive]);

  return (
    <div ref={ref} className="flex flex-col justify-center py-14 lg:min-h-[88svh] lg:py-0">
      {/* On small screens the media sits inline with each chapter. */}
      <div className="mb-8 aspect-[4/3] overflow-hidden rounded-[24px] lg:hidden">
        <Playable project={p} playing={playing} onPlay={onPlay} />
      </div>

      <motion.div
        animate={{ opacity: centered ? 1 : 0.35 }}
        transition={{ duration: 0.5, ease: EASE }}
        className="max-lg:!opacity-100"
      >
        <p className="label">
          {String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")} — {p.kind}
        </p>
        <h3 className="mt-4 text-5xl font-medium leading-[0.95] tracking-[-0.045em] xl:text-6xl">{p.title}</h3>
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

        <div className="mt-8 flex flex-wrap items-center gap-3">
          {p.demo && (
            <button
              onClick={onPlay}
              className="group inline-flex items-center gap-2.5 rounded-full bg-accent py-3 pl-4 pr-5 text-[15px] font-medium text-accent-fg transition-transform duration-500 ease-[var(--ease-out)] hover:scale-[1.03]"
            >
              <svg viewBox="0 0 24 24" className="size-4 fill-current" aria-hidden>
                <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z" />
              </svg>
              {playing ? "Playing" : "Play it here"}
            </button>
          )}
          <Link
            href={`/projects/${p.slug}`}
            className="group inline-flex items-center gap-2 rounded-full border border-line px-5 py-3 text-[15px] transition-colors hover:bg-fg hover:text-bg"
          >
            {p.links.live ? "Case study" : "How it works"}
            <span className="transition-transform duration-500 group-hover:translate-x-1">→</span>
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
