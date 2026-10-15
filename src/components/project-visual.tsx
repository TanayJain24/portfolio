"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { useInView } from "motion/react";
import type { Project } from "@/content/projects";

// Shows the project's video (plays only while visible), cover image, or —
// until you add media — a typographic placeholder in the project's tint.
export function ProjectVisual({ project, priority }: { project: Project; priority?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const inView = useInView(ref, { margin: "-20% 0px" });

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (inView) v.play().catch(() => {});
    else v.pause();
  }, [inView]);

  return (
    <div ref={ref} className="relative size-full overflow-hidden">
      {project.video ? (
        <video
          ref={videoRef}
          src={project.video}
          poster={project.cover}
          muted
          loop
          playsInline
          preload="metadata"
          className="size-full object-cover"
        />
      ) : project.cover ? (
        <Image
          src={project.cover}
          alt={`${project.title} screenshot`}
          fill
          priority={priority}
          sizes="(min-width: 1024px) 60vw, 100vw"
          className="object-cover"
        />
      ) : (
        // No media yet: a plain spec sheet, which reads as more honest than stock art.
        <div className="flex size-full flex-col justify-end bg-black/15 p-6 font-mono text-xs leading-relaxed text-white/70 sm:p-8">
          <span className="text-white/40">$ cat {project.slug}/README</span>
          <span className="mt-3 text-white">{project.title}</span>
          <span>{project.kind} · {project.year}</span>
          <span className="mt-3 text-white/40">stack</span>
          {project.stack.map((s) => (
            <span key={s} className="pl-4">{s}</span>
          ))}
        </div>
      )}
    </div>
  );
}
