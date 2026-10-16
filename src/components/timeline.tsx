"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useMotionValueEvent, useScroll } from "motion/react";
import type { TimelineEntry } from "@/content/site";
import { Reveal } from "./reveal";

// A vertical rail that draws itself as you scroll. The drawing head sits at
// 60% of the viewport; each node lights up once the head has passed it.
// Reduced motion: the motion-reduce: classes show it fully drawn and lit.
const HEAD = 0.6;

export function Timeline({ entries }: { entries: TimelineEntry[] }) {
  const ref = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: [`start ${HEAD * 100}%`, `end ${HEAD * 100}%`] });

  // Where each node sits along the list, as a fraction of its height.
  const [stops, setStops] = useState<number[]>([]);
  const [reached, setReached] = useState(0);

  useLayoutEffect(() => {
    const ol = ref.current;
    if (!ol) return;
    const measure = () => {
      const h = ol.offsetHeight;
      const nodes = [...ol.querySelectorAll<HTMLElement>("[data-node]")];
      const top = ol.getBoundingClientRect().top;
      setStops(nodes.map((n) => (n.getBoundingClientRect().top + n.offsetHeight / 2 - top) / h));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(ol);
    return () => ro.disconnect();
  }, []);

  const count = (p: number) => stops.filter((s) => s <= p + 0.001).length;
  useMotionValueEvent(scrollYProgress, "change", (p) => setReached(count(p)));
  // Re-sync after measuring (e.g. landing mid-page via #experience).
  const [synced, setSynced] = useState(stops);
  if (synced !== stops) {
    setSynced(stops);
    setReached(count(scrollYProgress.get()));
  }

  return (
    <ol ref={ref} className="relative mt-6">
      {/* the rail: a faint track, the drawn part on top, both trailing off below the last entry */}
      <div
        aria-hidden
        className="absolute bottom-0 left-[5px] top-0 w-px bg-line [mask-image:linear-gradient(to_bottom,black_80%,transparent)] sm:left-[160px]"
      >
        <motion.div
          className="h-full w-full origin-top bg-fg/45 motion-reduce:[transform:none]!"
          style={{ scaleY: scrollYProgress }}
        />
      </div>

      {entries.map((e, i) => {
        const lit = i < reached;
        return (
          <li key={e.org} className="relative grid pb-14 pl-9 last:pb-2 sm:grid-cols-[136px_1fr] sm:gap-x-12 sm:pl-0">
            {/* node — centred on the rail, level with the heading */}
            <span
              data-node
              aria-hidden
              className={`absolute left-0 top-[0.5rem] size-[11px] rounded-full border transition-[background-color,border-color,box-shadow] duration-500 sm:left-[155px] ${
                lit ? "border-accent bg-accent shadow-[0_0_0_4px_var(--bg)]" : "border-faint bg-bg shadow-[0_0_0_4px_var(--bg)] motion-reduce:border-accent motion-reduce:bg-accent"
              }`}
            />
            <Reveal className="sm:pt-[0.2rem] sm:text-right">
              <span className={`font-mono text-sm transition-colors duration-500 ${lit ? "text-fg" : "text-muted motion-reduce:text-fg"}`}>
                {e.period}
              </span>
            </Reveal>
            <Reveal className="mt-1 sm:mt-0">
              <h4 className="text-xl font-medium tracking-tight">
                {e.org} <span className="text-muted">— {e.title}</span>
              </h4>
              <p className="label mt-1 normal-case tracking-normal">
                {e.kind === "education" ? `Education · ${e.place}` : e.place}
              </p>
              <ul className="mt-4 space-y-2 text-fg/80">
                {e.points.map((pt, j) => (
                  <li key={j} className="relative pl-5 before:absolute before:left-0 before:top-[0.7em] before:h-px before:w-2.5 before:bg-faint">
                    {pt}
                  </li>
                ))}
              </ul>
              {e.project && (
                <Link
                  href={`/projects/${e.project}`}
                  className="mt-4 inline-block text-sm text-muted underline decoration-faint underline-offset-4 transition-colors hover:text-fg"
                >
                  See the project →
                </Link>
              )}
            </Reveal>
          </li>
        );
      })}
    </ol>
  );
}
