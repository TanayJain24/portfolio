"use client";

import Link from "next/link";
import { useRef } from "react";
import { motion, useMotionTemplate, useScroll, useTransform } from "motion/react";
import type { Project } from "@/content/projects";
import { Reveal } from "../reveal";
import { Playable } from "./playable";
import { WorkList } from "./work-list";

// Variant C — "Chapters". No boxes: each featured project is a full-bleed
// chapter. Huge title, then the media opens up from an inset frame to the full
// width of the screen as you scroll into it. Demos play in place.
export function WorkChapters({ featured, rest }: { featured: Project[]; rest: Project[] }) {
  return (
    <section id="work" className="scroll-mt-16">
      <div className="mx-auto max-w-[1400px] px-5 sm:px-10">
        <Reveal>
          <span className="label">02 — Selected work</span>
          <h2 className="mt-4 text-5xl font-medium tracking-[-0.045em] sm:text-7xl">
            Things I&apos;ve <span className="font-serif font-normal italic">shipped</span>
          </h2>
        </Reveal>
      </div>

      {featured.map((p, i) => (
        <Chapter key={p.slug} project={p} index={i} />
      ))}

      <div className="mx-auto max-w-[1400px] px-5 pb-[12vh] pt-[10vh] sm:px-10">
        <Reveal>
          <h3 className="label mb-6">Also</h3>
        </Reveal>
        <WorkList projects={rest} start={featured.length + 1} />
      </div>
    </section>
  );
}

function Chapter({ project: p, index }: { project: Project; index: number }) {
  const media = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: media, offset: ["start end", "center center"] });
  const inset = useTransform(scrollYProgress, [0, 1], [9, 0]);
  const radius = useTransform(scrollYProgress, [0, 1], [32, 0]);
  const clipPath = useMotionTemplate`inset(${inset}% ${inset}% ${inset}% ${inset}% round ${radius}px)`;
  const scale = useTransform(scrollYProgress, [0, 1], [1.12, 1]);

  return (
    <article className="pt-[16vh]">
      <div className="mx-auto max-w-[1400px] px-5 sm:px-10">
        <Reveal>
          <div className="flex items-center justify-between border-t border-line pt-4">
            <span className="label">{String(index + 1).padStart(2, "0")} — {p.kind}</span>
            <span className="label">{p.year}</span>
          </div>
          <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
            <h3 className="text-[clamp(3.25rem,10vw,9rem)] font-medium leading-[0.88] tracking-[-0.055em]">{p.title}</h3>
            {p.demo && (
              <span className="mb-3 inline-flex items-center gap-2 rounded-full bg-accent/10 px-3.5 py-1.5 font-mono text-xs uppercase tracking-[0.08em] text-accent">
                <span className="size-1.5 animate-pulse rounded-full bg-accent" />
                Playable below
              </span>
            )}
          </div>
          <div className="mt-6 grid gap-6 md:grid-cols-[1.2fr_1fr] md:items-end">
            <p className="max-w-xl text-xl leading-snug text-muted">{p.summary}</p>
            {p.stats && (
              <dl className="flex flex-wrap gap-x-10 gap-y-4 md:justify-end">
                {p.stats.map((s) => (
                  <div key={s.label}>
                    <dd className="text-3xl font-medium tracking-[-0.04em]">{s.value}</dd>
                    <dt className="label mt-1">{s.label}</dt>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </Reveal>
      </div>

      <motion.div ref={media} style={{ clipPath }} className="mt-10 h-[80svh] min-h-[460px] w-full overflow-hidden">
        <motion.div style={{ scale }} className="size-full">
          <Playable project={p} priority={index === 0} />
        </motion.div>
      </motion.div>

      <div className="mx-auto flex max-w-[1400px] justify-end px-5 pt-5 sm:px-10">
        <Link href={`/projects/${p.slug}`} className="group inline-flex items-center gap-2 text-[15px] hover:text-accent">
          {p.demo ? "How it works" : "Read more"}
          <span className="transition-transform duration-500 group-hover:translate-x-1">→</span>
        </Link>
      </div>
    </article>
  );
}
