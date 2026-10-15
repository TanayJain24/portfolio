"use client";

import Link from "next/link";
import { useState } from "react";
import { motion, useMotionValueEvent, useScroll } from "motion/react";
import { site } from "@/content/site";
import { EASE } from "./reveal";
import { ThemeToggle } from "./theme-toggle";
import { openCommandMenu } from "./command-menu";

const links = [
  { href: "/#work", label: "Work" },
  { href: "/projects", label: "Index" },
  { href: "/#about", label: "About" },
  { href: site.resume, label: "Resume" },
];

export function Nav() {
  const { scrollY } = useScroll();
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);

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
        <Link href="/" className="text-[15px] font-medium tracking-tight">
          {site.name}
        </Link>
        <div className="flex items-center gap-1">
          <ul className="hidden items-center sm:flex">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="rounded-full px-3 py-1.5 text-sm text-muted transition-colors hover:text-fg"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          <button
            onClick={openCommandMenu}
            className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-muted transition-colors hover:text-fg"
            aria-label="Open command menu"
          >
            <kbd className="hidden font-mono text-xs sm:inline">⌘K</kbd>
            <span className="sm:hidden">Menu</span>
          </button>
          <ThemeToggle />
        </div>
      </nav>
    </motion.header>
  );
}
