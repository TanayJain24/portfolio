"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion, useInView } from "motion/react";
import type { Project } from "@/content/projects";
import { DemoEmbed } from "@/demos/demo-embed";
import { ProjectVisual } from "../project-visual";
import { EASE } from "../reveal";

// A project's media with its live demo one click away. Shows the cover with a
// big play control; pressing it (or scrolling it into view, with autoStart)
// swaps in the real, running demo. Non-demo projects just show their media.
export function Playable({
  project,
  autoStart = false,
  playing: controlled,
  onPlay,
  priority,
}: {
  project: Project;
  autoStart?: boolean;
  playing?: boolean;
  onPlay?: () => void;
  priority?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, margin: "0px 0px -20% 0px" });
  const [local, setLocal] = useState(false);
  const playing = !!project.demo && (controlled ?? (local || (autoStart && seen)));

  const start = () => (onPlay ? onPlay() : setLocal(true));

  return (
    <div ref={ref} className="relative size-full overflow-hidden text-white" style={{ backgroundColor: project.tint }}>
      <AnimatePresence initial={false}>
        {playing && project.demo ? (
          <motion.div
            key="demo"
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, ease: EASE }}
          >
            <DemoEmbed id={project.demo} />
          </motion.div>
        ) : (
          <motion.div key="poster" className="absolute inset-0" exit={{ opacity: 0, scale: 1.02 }} transition={{ duration: 0.5, ease: EASE }}>
            <ProjectVisual project={project} priority={priority} />
            {project.demo && <PlayOverlay onPlay={start} />}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function PlayOverlay({ onPlay }: { onPlay: () => void }) {
  return (
    <button
      onClick={onPlay}
      className="group absolute inset-0 z-10 flex flex-col items-center justify-center gap-5 bg-gradient-to-t from-black/60 via-black/25 to-black/10 transition-colors hover:from-black/50"
      aria-label="Play the live demo"
    >
      <span className="relative grid size-20 place-items-center sm:size-24">
        <span className="absolute inset-0 animate-ping rounded-full bg-[#ff6a2e]/40 [animation-duration:2.4s]" />
        <span className="relative grid size-full place-items-center rounded-full bg-[#ff6a2e] shadow-[0_10px_40px_-6px_rgba(255,106,46,0.7)] transition-transform duration-500 ease-[var(--ease-out)] group-hover:scale-110">
          <svg viewBox="0 0 24 24" className="ml-1 size-7 fill-white sm:size-8" aria-hidden>
            <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z" />
          </svg>
        </span>
      </span>
      <span className="font-mono text-xs uppercase tracking-[0.12em] text-white/90">Play — runs in your browser</span>
    </button>
  );
}
