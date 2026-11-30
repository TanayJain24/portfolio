"use client";

// Racing Generations has two demos: a 3D replay of evolved drivers recorded in TORCS
// (RacingGenerations-3D) and the 2D simulator evolving live in the browser. Only the one on
// screen is mounted; each is code-split, so three.js only loads for the 3D view.

import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";

const loading = () => <div className="size-full animate-pulse bg-white/5" />;
const Replay3D = dynamic(() => import("../racing3d"), { ssr: false, loading });
const Live2D = dynamic(() => import("./live"), { ssr: false, loading });

type View = "3d" | "2d";

export default function RacingDemo() {
  const [view, setView] = useState<View>("3d");
  return (
    <div className="relative size-full">
      {view === "3d" ? <Replay3D /> : <Live2D insetTop />}
      <div
        role="group"
        aria-label="Demo version"
        className="absolute left-3 top-3 z-10 flex rounded-full border border-white/10 bg-black/45 p-0.5 font-mono text-[11px] uppercase tracking-[0.08em] backdrop-blur-md sm:left-4 sm:top-4"
      >
        <Option active={view === "3d"} onClick={() => setView("3d")} title="Evolved drivers recorded in TORCS, replayed in 3D">
          3D · TORCS
        </Option>
        <Option active={view === "2d"} onClick={() => setView("2d")} title="The 2D simulator evolving in your browser">
          2D · live evolution
        </Option>
      </div>
    </div>
  );
}

function Option({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      title={title}
      className={`h-7 whitespace-nowrap rounded-full px-3 uppercase transition-colors duration-300 focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-[#ff6a2e] ${
        active ? "bg-white/90 text-[#12110e]" : "text-white/70 hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}
