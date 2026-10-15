"use client";

import dynamic from "next/dynamic";

// Each demo is client-only and code-split, so its weight (three.js, the sim
// engine, …) only loads on the page that shows it.
const loading = () => <div className="size-full animate-pulse bg-white/5" />;

const demos = {
  racing: dynamic(() => import("./racing"), { ssr: false, loading }),
  rov: dynamic(() => import("./rov"), { ssr: false, loading }),
  tanayos: dynamic(() => import("./tanayos"), { ssr: false, loading }),
  pantheon: dynamic(() => import("./pantheon"), { ssr: false, loading }),
};

export type DemoId = keyof typeof demos;

export function DemoEmbed({ id }: { id: DemoId }) {
  const Demo = demos[id];
  return <Demo />;
}
