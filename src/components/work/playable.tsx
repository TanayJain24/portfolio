"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion, useInView } from "motion/react";
import type { Project } from "@/content/projects";
import { DemoEmbed } from "@/demos/demo-embed";
import { ProjectVisual } from "../project-visual";
import { EASE } from "../reveal";

// A project's media that becomes its live demo by itself. The cover shows
// first; once the frame is on screen the real demo mounts over it, and it
// unmounts again when scrolled away so only one runs at a time.
// `priority` is accepted but not forwarded: on the home page this frame is far
// below the fold, and preloading its cover competed with the hero.
export function Playable({ project }: { project: Project; priority?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const near = useInView(ref, { margin: "10% 0px" });
  const live = !!project.demo && near;

  // An iframe swallows wheel events, which would trap the page scroll while
  // the cursor passes over it. TanayOS runs underneath a click-to-use shield
  // that comes back when the pointer leaves.
  const [engaged, setEngaged] = useState(false);
  const shielded = project.demo === "tanayos" && !engaged;

  return (
    <div
      ref={ref}
      className="relative size-full overflow-hidden text-white"
      style={{ backgroundColor: project.tint }}
      onPointerLeave={() => setEngaged(false)}
    >
      <ProjectVisual project={project} />
      <AnimatePresence>
        {live && project.demo && (
          <motion.div
            key="demo"
            className="absolute inset-0"
            style={{ backgroundColor: project.tint }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6, ease: EASE }}
          >
            <DemoEmbed id={project.demo} />
            {shielded && (
              <button
                onClick={() => setEngaged(true)}
                className="group absolute inset-0 z-10 flex items-end justify-center pb-6"
                aria-label={`Use the ${project.title} demo`}
              >
                <span className="flex items-center gap-2 rounded-full bg-black/60 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.1em] text-white/90 backdrop-blur-md transition-transform duration-500 ease-[var(--ease-out)] group-hover:scale-105">
                  <span className="size-1.5 animate-pulse rounded-full bg-[#ff6a2e]" />
                  Live · click to use it
                </span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
