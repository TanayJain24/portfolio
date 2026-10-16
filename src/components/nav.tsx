"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { motion, useMotionValueEvent, useScroll } from "motion/react";
import { site } from "@/content/site";
import { EASE } from "./reveal";
import { ThemeToggle } from "./theme-toggle";
import { SoundToggle } from "./sound-toggle";
import { openCommandMenu } from "./command-menu";

const links = [
  { href: "/#work", label: "Work" },
  { href: "/projects", label: "Index" },
  { href: "/#about", label: "About" },
  { href: site.resume, label: "Resume" },
];

const subscribe = () => () => {};
// Unknown during SSR, so the Mac glyph is the default until hydrated.
const getIsMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

export function Nav() {
  const { scrollY } = useScroll();
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const mac = useSyncExternalStore(subscribe, getIsMac, () => true);

  // Hide on scroll down, reveal on scroll up — keeps the content in focus.
  useMotionValueEvent(scrollY, "change", (y) => {
    const prev = scrollY.getPrevious() ?? 0;
    setHidden(y > prev && y > 200);
    setScrolled(y > 24);
  });

  return (
    <motion.header
      className="fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-4"
      animate={{ y: hidden ? -100 : 0 }}
      transition={{ duration: 0.5, ease: EASE }}
    >
      <nav
        className={`flex w-full max-w-5xl items-center justify-between rounded-full border px-2 py-2 pl-5 transition-[background-color,border-color,backdrop-filter] duration-500 ${
          scrolled ? "border-line bg-surface/70 backdrop-blur-xl backdrop-saturate-150" : "border-transparent"
        }`}
      >
        <Link href="/" className="text-[15px] font-medium tracking-tight" data-sound="hover">
          {site.name}
        </Link>
        <div className="flex items-center gap-1">
          <ul className="hidden items-center sm:flex">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  data-sound="hover"
                  className="rounded-full px-3 py-1.5 text-sm text-muted transition-colors hover:text-fg"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          {/* Keyboard hint where there's a keyboard; a search button on touch. */}
          <button
            onClick={openCommandMenu}
            data-sound="hover"
            className="ml-1 hidden h-7 items-center gap-1 rounded-md border border-line px-2 font-mono text-[11px] text-muted transition-colors hover:border-fg/20 hover:text-fg pointer-fine:flex"
            aria-label="Open command menu"
            aria-keyshortcuts={mac ? "Meta+K" : "Control+K"}
            title="Search and jump anywhere"
          >
            {mac ? "⌘K" : "Ctrl K"}
          </button>
          <button
            onClick={openCommandMenu}
            className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-fg/5 hover:text-fg pointer-fine:hidden"
            aria-label="Search and navigate"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
              <circle cx="7" cy="7" r="5.25" stroke="currentColor" strokeWidth="1.5" />
              <path d="m11 11 3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
          <SoundToggle />
          <ThemeToggle />
        </div>
      </nav>
    </motion.header>
  );
}
