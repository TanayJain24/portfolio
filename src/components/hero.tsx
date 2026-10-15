"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform } from "motion/react";
import { site } from "@/content/site";
import { EASE } from "./reveal";
import { LocalTime } from "./local-time";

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

export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });

  // Apple product-page move: the hero stays pinned while you scroll, receding
  // into the page (scale + fade + dim) before the next section takes over.
  const scale = useTransform(scrollYProgress, [0, 0.6], [1, 0.88]);
  const opacity = useTransform(scrollYProgress, [0.1, 0.6], [1, 0]);
  const y = useTransform(scrollYProgress, [0, 0.6], ["0%", "-6%"]);
  const [first, ...rest] = site.name.split(" ");

  return (
    <section ref={ref} className="relative h-[170svh]">
      <div className="sticky top-0 flex h-svh flex-col justify-end overflow-hidden px-5 pb-[8vh] sm:px-10">
        <motion.div style={{ scale, opacity, y }} className="mx-auto w-full max-w-[1400px] origin-bottom">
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
            <span className="label hidden md:block">
              <span className="text-faint">Now —</span> {site.now}
            </span>
            <span className="label">
              {site.location} · <LocalTime timeZone={site.timezone} />
            </span>
          </motion.div>

          <h1 className="text-[clamp(4rem,min(17vw,22svh),16rem)] font-medium leading-[0.86] tracking-[-0.055em]">
            <Letters text={first} />
            <br />
            <span className="font-serif font-normal italic tracking-[-0.03em]">
              <Letters text={rest.join(" ")} delay={0.15} />
            </span>
          </h1>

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
