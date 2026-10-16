import type { NextConfig } from "next";
import { execSync } from "node:child_process";

// Stamped into the footer at build time ("build 93a609b · Oct 15 2026").
function gitSha() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7);
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "dev";
  }
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  env: {
    NEXT_PUBLIC_BUILD_SHA: gitSha(),
    NEXT_PUBLIC_BUILD_DATE: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
  },
  // Renamed projects keep their old links: ROV Vision and the IEEE ROV club
  // became one ROV project, and Paper Trader is now QuantLab.
  async redirects() {
    return [
      { source: "/projects/rov-3d-vision", destination: "/projects/rov", permanent: true },
      { source: "/projects/paper-trader", destination: "/projects/quantlab", permanent: true },
    ];
  },
  // The TanayOS demo is a static export with folder-style routes
  // (agents/index.html). Map extension-less URLs onto those files so reloads
  // and deep links inside the demo work.
  async rewrites() {
    return [
      { source: "/demos/tanayos", destination: "/demos/tanayos/index.html" },
      { source: "/demos/tanayos/:path((?!.*\\.).*)", destination: "/demos/tanayos/:path/index.html" },
    ];
  },
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
