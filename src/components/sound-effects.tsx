"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { playSound } from "./sound";

// Site-wide sound hooks: a soft whoosh on route changes, and a hover tick on
// anything marked `data-sound="hover"` (primary nav links and buttons).
export function SoundEffects() {
  const pathname = usePathname();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    playSound("whoosh");
  }, [pathname]);

  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    let current: Element | null = null;
    const onOver = (e: PointerEvent) => {
      if (!fine.matches) return;
      const el = (e.target as Element | null)?.closest?.('[data-sound="hover"]') ?? null;
      if (el && el !== current) playSound("hover");
      current = el;
    };
    document.addEventListener("pointerover", onOver);
    return () => document.removeEventListener("pointerover", onOver);
  }, []);

  return null;
}
