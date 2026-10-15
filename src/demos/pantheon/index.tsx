"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

// pantheonprep.com refuses to be framed (X-Frame-Options: SAMEORIGIN), and the
// product itself is private. So this is a guided tour of the public site:
// screenshots of its real pages, in a browser window that pages through them.
const SLIDES = [
  { src: "home-1", path: "/" },
  { src: "home-2", path: "/" },
  { src: "home-3", path: "/" },
  { src: "home-4", path: "/" },
  { src: "home-5", path: "/" },
  { src: "home-6", path: "/" },
  { src: "home-7", path: "/" },
  { src: "debate-1", path: "/programs/debate" },
  { src: "debate-2", path: "/programs/debate" },
  { src: "faq-1", path: "/faq" },
];
const PAGES = [
  { label: "Home", path: "/" },
  { label: "Debate", path: "/programs/debate" },
  { label: "FAQ", path: "/faq" },
];
const HOLD_MS = 3400;

export default function Demo() {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const slide = SLIDES[i];

  useEffect(() => {
    if (paused) return;
    const t = setTimeout(
      () => setI((n) => (n + 1) % SLIDES.length),
      reduce ? HOLD_MS * 1.6 : HOLD_MS,
    );
    return () => clearTimeout(t);
  }, [i, paused, reduce]);

  return (
    <div
      className="flex size-full flex-col overflow-hidden rounded-[inherit] border border-white/10 bg-[#0b0d14]"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
    >
      <div className="flex h-9 shrink-0 items-center gap-3 border-b border-white/10 px-3">
        <div className="flex gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="size-2.5 rounded-full bg-white/15" />
        </div>
        <div className="mx-auto flex min-w-0 items-center gap-1.5 truncate rounded-md bg-white/[0.06] px-3 py-0.5 font-mono text-[11px] text-white/50">
          <span className="text-white/80">pantheonprep.com</span>
          <span>{slide.path === "/" ? "" : slide.path}</span>
        </div>
        <a
          href={`https://pantheonprep.com${slide.path}`}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 text-[11px] text-white/50 transition-colors hover:text-white/90"
        >
          Visit ↗
        </a>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden bg-[#0b0d14]">
        <AnimatePresence initial={false}>
          <motion.div
            key={slide.src}
            className="absolute inset-0"
            initial={{ opacity: 0, y: reduce ? 0 : 28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduce ? 0 : -28 }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          >
            <Image
              src={`/projects/pantheon/site/tour-${slide.src}.jpg`}
              alt={`pantheonprep.com${slide.path}`}
              fill
              sizes="(min-width: 1024px) 60vw, 100vw"
              className="object-contain object-top sm:object-cover"
            />
          </motion.div>
        </AnimatePresence>
        {/* Preload the next page so the transition never shows a blank frame. */}
        <Image
          src={`/projects/pantheon/site/tour-${SLIDES[(i + 1) % SLIDES.length].src}.jpg`}
          alt=""
          aria-hidden
          fill
          sizes="(min-width: 1024px) 60vw, 100vw"
          className="pointer-events-none opacity-0"
        />
      </div>

      <div className="shrink-0 border-t border-white/10 px-4 pb-3 pt-2">
        <div
          className="flex gap-1"
          role="tablist"
          aria-label="Pages of the public site"
        >
          {SLIDES.map((s, n) => (
            <button
              key={s.src}
              role="tab"
              aria-selected={n === i}
              aria-label={`Show ${s.path === "/" ? "home page" : s.path}, part ${n + 1}`}
              onClick={() => setI(n)}
              className="relative h-4 flex-1"
            >
              <span className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 overflow-hidden rounded-full bg-white/20">
                {n < i && <span className="absolute inset-0 bg-white/80" />}
                {n === i && (
                  <motion.span
                    key={`${i}-${paused}`}
                    className="absolute inset-y-0 left-0 bg-white"
                    initial={{ width: paused ? "100%" : "0%" }}
                    animate={{ width: "100%" }}
                    transition={{
                      duration: paused
                        ? 0
                        : (reduce ? HOLD_MS * 1.6 : HOLD_MS) / 1000,
                      ease: "linear",
                    }}
                  />
                )}
              </span>
            </button>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.08em] text-white/70">
          <div className="flex gap-3">
            {PAGES.map((p) => (
              <button
                key={p.path}
                onClick={() => setI(SLIDES.findIndex((s) => s.path === p.path))}
                className={`transition-colors hover:text-white ${slide.path === p.path ? "text-white" : "text-white/45"}`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <span className="text-white/45">
            {paused ? "Paused" : "Public site tour"}
          </span>
        </div>
      </div>
    </div>
  );
}
