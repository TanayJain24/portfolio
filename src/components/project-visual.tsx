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
        <div className="grid size-full place-items-center">
          <div
            aria-hidden
            className="absolute inset-0 opacity-[0.15]"
            style={{
              backgroundImage:
                "linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)",
              backgroundSize: "48px 48px",
              maskImage: "radial-gradient(ellipse at center, black 30%, transparent 75%)",
            }}
          />
          <span className="relative font-serif text-[clamp(6rem,18vw,14rem)] italic leading-none text-white/90">
            {project.title.charAt(0)}
          </span>
        </div>
      )}
    </div>
  );
}
