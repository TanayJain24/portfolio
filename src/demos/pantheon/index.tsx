"use client";

import { useEffect, useRef } from "react";

// A recorded walkthrough of the Pantheon portal. It only plays while on screen.
export default function Demo() {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) v.play().catch(() => {});
      else v.pause();
    });
    io.observe(v);
    return () => io.disconnect();
  }, []);

  return (
    <div className="relative size-full">
      <video
        ref={ref}
        src="/demos/pantheon/portal-demo.mp4"
        className="size-full bg-[#0b0d14] object-contain"
        muted
        loop
        playsInline
        controls
        preload="metadata"
        aria-label="Walkthrough of the Pantheon portal"
      />
      <a
        href="https://pantheonprep.com"
        target="_blank"
        rel="noopener noreferrer"
        className="absolute right-4 top-4 rounded-full bg-black/55 px-3.5 py-1.5 text-xs text-white/85 backdrop-blur-md transition-colors hover:bg-black/75 hover:text-white"
      >
        Visit pantheonprep.com ↗
      </a>
    </div>
  );
}
