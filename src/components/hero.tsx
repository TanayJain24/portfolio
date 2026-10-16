"use client";

import { useCallback, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { motion, useScroll, useTransform } from "motion/react";
import { site } from "@/content/site";
import { EASE } from "./reveal";
import { LocalTime } from "./local-time";
import type { CloudStats } from "./hero-cloud";
import meta from "../../public/hero/portrait-points.json";

// WebGL + three.js load after the headline has painted.
const HeroCloud = dynamic(() => import("./hero-cloud"), { ssr: false });

function Letters({ text, delay = 0 }: { text: string; delay?: number }) {
  return (
    <span className="inline-block overflow-hidden pb-[0.08em] align-bottom" aria-label={text}>
      {text.split("").map((ch, i) => (
        <motion.span
          key={i}
          aria-hidden
          className="inline-block"
          initial={{ y: "105%" }}
          animate={{ y: 0 }}
          transition={{ duration: 1.1, delay: delay + i * 0.035, ease: EASE }}
        >
          {ch === " " ? " " : ch}
        </motion.span>
      ))}
    </span>
  );
}

// Boundary RSS ··· R&D Venture Studio ··· Apple SWE ··· next?
function Journey({ className = "" }: { className?: string }) {
  const stops = site.journey;
  return (
    <ol className={`label flex flex-wrap items-center gap-x-2 gap-y-1 ${className}`} aria-label="Where I've worked so far">
      {stops.map((stop, i) => (
        <li key={stop} className="flex items-center gap-2">
          <span className={i === stops.length - 1 ? "text-fg" : "text-faint"}>{stop}</span>
          <span aria-hidden className="w-5 border-t border-dotted border-faint sm:w-8" />
        </li>
      ))}
      <li className="flex items-center gap-1.5 text-accent">
        next?
        <span className="inline-block size-1.5 animate-pulse rounded-full bg-accent" aria-hidden />
      </li>
    </ol>
  );
}

export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });

  // Apple product-page move: the hero stays pinned while you scroll, receding
  // into the page (scale + fade + dim) before the next section takes over.
  const scale = useTransform(scrollYProgress, [0, 0.6], [1, 0.88]);
  const opacity = useTransform(scrollYProgress, [0.1, 0.6], [1, 0]);
  const y = useTransform(scrollYProgress, [0, 0.6], ["0%", "-6%"]);
  const capOpacity = useTransform(scrollYProgress, [0, 0.25], [1, 0]);
  const count = meta.count.toLocaleString("en-US");
  const mobileFrame = useRef<HTMLDivElement>(null);
  const desktopFrame = useRef<HTMLDivElement>(null);
  const [frames] = useState(() => [mobileFrame, desktopFrame]);
  const [first, ...rest] = site.name.split(" ");

  // Live telemetry, written straight to the DOM (no re-render per frame).
  const telemetry = useRef<HTMLSpanElement>(null);
  const onStats = useCallback(({ fps, yaw }: CloudStats) => {
    if (!telemetry.current) return;
    const deg = Math.round(yaw);
    telemetry.current.textContent = `${fps} fps · yaw ${deg >= 0 ? "+" : "−"}${String(Math.abs(deg)).padStart(2, "0")}°`;
  }, []);

  return (
    <section ref={ref} className="relative h-[170svh]">
      <div className="sticky top-0 flex h-svh flex-col justify-end overflow-hidden px-5 pb-[8vh] sm:px-10">
        {/* fig. 1 — point-cloud portrait. The canvas is full-bleed behind the
            type; the two empty boxes below decide where the bust sits (top band
            on phones, beside the headline on desktop). */}
        <HeroCloud progress={scrollYProgress} frames={frames} onStats={onStats} />

        <div className="mt-20 mb-5 flex min-h-0 flex-1 flex-col md:hidden">
          <div ref={mobileFrame} className="min-h-0 flex-1" />
          <motion.p
            style={{ opacity: capOpacity }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1, delay: 1.6 }}
            className="label mt-2 text-center text-[0.62rem]"
          >
            <span className="text-fg">fig. 1</span> — me, from one photo · {count} pts
          </motion.p>
        </div>

        <motion.div style={{ scale, opacity, y }} className="relative mx-auto w-full max-w-[1400px] origin-bottom">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1, delay: 0.6 }}
            className="mb-6 flex flex-wrap items-center justify-between gap-3 sm:mb-10"
          >
            <span className="label flex items-center gap-2">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-accent" />
              </span>
              {site.status}
            </span>
            <Journey className="order-last w-full md:order-none md:w-auto" />
            <span className="label">
              {site.location} · <LocalTime timeZone={site.timezone} />
            </span>
          </motion.div>

          <div className="relative">
            <h1 className="text-[clamp(4rem,min(17vw,22svh),16rem)] font-medium leading-[0.86] tracking-[-0.055em]">
              <Letters text={first} />
              <br />
              <span className="font-serif font-normal italic tracking-[-0.03em]">
                <Letters text={rest.join(" ")} delay={0.15} />
              </span>
            </h1>
            <div
              ref={desktopFrame}
              className="absolute -top-[11%] -bottom-[15%] right-0 hidden w-[50%] cursor-grab select-none md:block"
            >
              <motion.p
                style={{ opacity: capOpacity }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 1, delay: 1.6 }}
                className="label pointer-events-none absolute bottom-[16%] right-full mr-4 whitespace-nowrap text-[0.62rem] leading-relaxed"
              >
                <span className="text-fg">fig. 1</span> — me, from one photo
                <br />
                MiDaS depth → {count} pts
                <br />
                drag to orbit
                <br />
                <span ref={telemetry} className="text-faint">
                  &nbsp;
                </span>
              </motion.p>
            </div>
          </div>

          <div className="mt-8 grid gap-6 border-t border-line pt-6 sm:mt-12 sm:grid-cols-[1fr_auto] sm:items-end">
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1, delay: 0.8, ease: EASE }}
              className="max-w-xl text-lg leading-snug text-muted sm:text-xl"
            >
              {site.tagline}
            </motion.p>
            <motion.a
              href="#network"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 1, delay: 1.1 }}
              className="label group flex items-center gap-2 hover:text-fg"
            >
              Initialize network
              <span className="inline-block transition-transform duration-500 ease-out group-hover:translate-y-1">↓</span>
            </motion.a>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
