"use client";

import { useCallback, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { getImageProps } from "next/image";
import { motion, useScroll, useTransform } from "motion/react";
import { site } from "@/content/site";
import { LocalTime } from "./local-time";
import type { CloudStats } from "./hero-cloud";
import meta from "../../public/hero/portrait-points.json";
import stillLight from "../../public/hero/placeholder-light.png";
import stillDark from "../../public/hero/placeholder-dark.png";

// The live cloud (WebGL) loads after the headline has painted.
const HeroCloud = dynamic(() => import("./hero-cloud"), { ssr: false });

// Until it is ready, a small still of the same bust (scripts/
// render-hero-placeholder.mjs) holds its place, then fades out as the points
// converge over it. A CSS background, so only the current theme's image loads.
const still = (src: typeof stillLight) => `url("${getImageProps({ src, alt: "" }).props.src}")`;
const stillVars = { "--still-light": still(stillLight), "--still-dark": still(stillDark) } as React.CSSProperties;

function Still() {
  return <div aria-hidden className="hero-still pointer-events-none absolute inset-0" style={stillVars} />;
}

function Letters({ text, delay = 0 }: { text: string; delay?: number }) {
  return (
    // The clip hides each letter until it rises in. With the headline's tight
    // leading it would also cut ascenders, descenders and the italic J's swash,
    // so it gets room on every side, cancelled by negative margins.
    <span className="-mx-[0.12em] -mb-[0.32em] -mt-[0.14em] inline-block overflow-hidden px-[0.12em] pb-[0.32em] pt-[0.14em] align-bottom" aria-label={text}>
      {text.split("").map((ch, i) => (
        <span key={i} aria-hidden className="hero-rise inline-block" style={{ animationDelay: `${delay + i * 0.035}s` }}>
          {ch === " " ? "\u00a0" : ch}
        </span>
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
          <div ref={mobileFrame} className="relative min-h-0 flex-1">
            <Still />
          </div>
          <motion.p
            style={{ opacity: capOpacity }}
            className="label mt-2 text-center text-[0.62rem]"
          >
            {/* The entrance fade sits on an inner element: motion drives the
                outer one's opacity from scroll (as a WAAPI animation, which
                would override a CSS animation on the same element). */}
            <span className="hero-fade block" style={{ animationDelay: "1.6s" }}>
              <span className="text-fg">fig. 1</span>: me, from one photo · {count} pts
            </span>
          </motion.p>
        </div>

        <motion.div style={{ scale, opacity, y }} className="relative mx-auto w-full max-w-[1400px] origin-bottom">
          <div
            style={{ animationDelay: "0.6s" }}
            className="hero-fade mb-6 flex flex-wrap items-center justify-between gap-3 sm:mb-10"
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
          </div>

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
              <Still />
              <motion.p
                style={{ opacity: capOpacity }}
                className="label pointer-events-none absolute bottom-[16%] right-full mr-4 whitespace-nowrap text-[0.62rem] leading-relaxed"
              >
                <span className="hero-fade block" style={{ animationDelay: "1.6s" }}>
                  <span className="text-fg">fig. 1</span>: me, from one photo
                  <br />
                  MiDaS depth → {count} pts
                  <br />
                  drag to orbit
                  <br />
                  <span ref={telemetry} className="text-faint">
                    &nbsp;
                  </span>
                </span>
              </motion.p>
            </div>
          </div>

          <div className="mt-8 grid gap-6 border-t border-line pt-6 sm:mt-12 sm:grid-cols-[1fr_auto] sm:items-end">
            <p
              style={{ animationDelay: "0.8s" }}
              className="hero-fade-up hero-tagline max-w-xl text-lg leading-snug text-muted sm:text-xl"
            >
              {site.tagline}
            </p>
            <a
              href="#network"
              style={{ animationDelay: "1.1s" }}
              className="hero-fade label group flex items-center gap-2 hover:text-fg"
            >
              Initialize network
              <span className="inline-block transition-transform duration-500 ease-out group-hover:translate-y-1">↓</span>
            </a>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
