"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { site } from "@/content/site";
import { EASE } from "./reveal";

export function CopyEmail() {
  const [copied, setCopied] = useState(false);

  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(site.email);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }}
      className="group inline-flex items-center gap-3 rounded-full bg-fg py-3 pl-6 pr-3 text-bg transition-transform duration-500 ease-[var(--ease-out)] active:scale-[0.97]"
    >
      <span className="relative inline-grid overflow-hidden text-[15px]">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={copied ? "copied" : "email"}
            initial={{ y: "100%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "-100%", opacity: 0 }}
            transition={{ duration: 0.45, ease: EASE }}
          >
            {copied ? "Copied to clipboard" : site.email}
          </motion.span>
        </AnimatePresence>
      </span>
      <span className="grid size-8 place-items-center rounded-full bg-accent text-accent-fg">{copied ? "✓" : "⧉"}</span>
    </button>
  );
}
