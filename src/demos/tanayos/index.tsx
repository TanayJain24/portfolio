"use client";

import { useState } from "react";

// TanayOS demo: a static export of the real Next.js UI (mock mode forced on, no backend) served from
// public/demos/tanayos and framed in a minimal browser window. Static hosts don't resolve directory indexes
// for files in public/, so the iframe points at index.html explicitly; in-app navigation is client-side.
const SRC = "/demos/tanayos/index.html?mock=1";

export default function Demo() {
  const [loaded, setLoaded] = useState(false);

  return (
    <div className="flex size-full flex-col overflow-hidden rounded-[inherit] border border-white/10 bg-[#07080b]">
      <div className="flex h-9 shrink-0 items-center gap-3 border-b border-white/10 px-3">
        <div className="flex gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="size-2.5 rounded-full bg-white/15" />
        </div>
        <div className="mx-auto truncate rounded-md bg-white/[0.06] px-3 py-0.5 font-mono text-[11px] text-white/50">
          localhost:4100
        </div>
        <a
          href={SRC}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 text-[11px] text-white/50 transition-colors hover:text-white/90"
        >
          Open full screen ↗
        </a>
      </div>
      <div className="relative min-h-0 flex-1">
        {!loaded && (
          <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-white/[0.06] via-white/[0.02] to-white/[0.06]" aria-hidden />
        )}
        <iframe
          src={SRC}
          title="TanayOS interactive demo (simulated data)"
          loading="lazy"
          onLoad={() => setLoaded(true)}
          className={`size-full border-0 transition-opacity duration-500 ${loaded ? "opacity-100" : "opacity-0"}`}
        />
      </div>
    </div>
  );
}
