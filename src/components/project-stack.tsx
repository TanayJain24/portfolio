"use client";

import Link from "next/link";
import { useRef } from "react";
import { motion, useScroll, useTransform, type MotionValue } from "motion/react";
import type { Project } from "@/content/projects";
import { ProjectVisual } from "./project-visual";

// Cards pin on top of each other as you scroll; the ones underneath shrink
// back slightly, like a deck of product panels.
export function ProjectStack({ projects }: { projects: Project[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });

  return (
    <div ref={ref} className="relative">
      {projects.map((p, i) => (
        <Card
          key={p.slug}
          project={p}
          index={i}
          progress={scrollYProgress}
          range={[i / projects.length, 1]}
          targetScale={1 - (projects.length - i - 1) * 0.04}
        />
      ))}
    </div>
  );
}

function Card({
  project,
  index,
  progress,
  range,
  targetScale,
}: {
  project: Project;
  index: number;
  progress: MotionValue<number>;
  range: [number, number];
  targetScale: number;
}) {
  const scale = useTransform(progress, range, [1, targetScale]);

  return (
    <div className="sticky top-0 flex h-svh items-center justify-center px-3 sm:px-6">
      <motion.article
        style={{ scale, backgroundColor: project.tint, top: `calc(${index} * 22px)` }}
        className="group relative flex h-[78svh] w-full max-w-[1300px] origin-top flex-col overflow-hidden rounded-[28px] text-white shadow-[0_-12px_60px_-20px_rgba(0,0,0,0.35)] sm:rounded-[36px] lg:flex-row"
      >
        <Link href={`/projects/${project.slug}`} className="absolute inset-0 z-10" aria-label={`Read about ${project.title}`} />

        <div className="flex flex-col justify-between p-7 sm:p-10 lg:w-[42%]">
          <div>
            <div className="flex items-center justify-between font-mono text-xs uppercase tracking-[0.08em] text-white/60">
              <span>{String(index + 1).padStart(2, "0")} — {project.year}</span>
              <span>{project.kind}</span>
            </div>
            <h3 className="mt-6 text-5xl sm:mt-8 font-medium tracking-[-0.04em] sm:text-6xl xl:text-7xl">{project.title}</h3>
            {project.demo && (
              <span className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.08em] text-white/80">
                <span className="size-1.5 rounded-full bg-[#ff6a2e]" />
                Runs in your browser
              </span>
            )}
            <p className="mt-4 max-w-sm text-base leading-snug text-white/75 sm:text-lg">{project.summary}</p>
          </div>

          <div className="mt-6 space-y-6 sm:mt-8">
            {project.stats && (
              <dl className="hidden gap-10 sm:flex">
                {project.stats.map((s) => (
                  <div key={s.label}>
                    <dd className="text-3xl font-medium tracking-tight">{s.value}</dd>
                    <dt className="mt-1 font-mono text-[11px] uppercase tracking-[0.08em] text-white/55">{s.label}</dt>
                  </div>
                ))}
              </dl>
            )}
            <div className="flex items-center justify-between gap-4 max-sm:justify-end">
              <ul className="hidden flex-wrap gap-1.5 sm:flex">
                {project.stack.map((t) => (
                  <li key={t} className="rounded-full border border-white/20 px-2.5 py-1 text-xs text-white/80">
                    {t}
                  </li>
                ))}
              </ul>
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-black transition-transform duration-500 ease-[var(--ease-out)] group-hover:-rotate-45">
                →
              </span>
            </div>
          </div>
        </div>

        <div className="relative min-h-[30%] flex-1 overflow-hidden max-lg:mx-3 max-lg:mb-3 max-lg:rounded-[20px] lg:m-3 lg:ml-0 lg:rounded-[26px]">
          <div className="size-full transition-transform duration-[1.2s] ease-[var(--ease-out)] group-hover:scale-[1.03]">
            <ProjectVisual project={project} priority={index === 0} />
          </div>
        </div>
      </motion.article>
    </div>
  );
}
