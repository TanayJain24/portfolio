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
  // Files in public/ get `max-age=0, must-revalidate` by default, so every
  // repeat visit re-checks each one. Content-hashed files are cached forever;
  // images and demo data, whose names get reused, for a while with background
  // revalidation. (The TanayOS export manages its own files.)
  async headers() {
    const cache = (value: string) => [{ key: "Cache-Control", value }];
    const day = "public, max-age=86400, stale-while-revalidate=604800";
    return [
      { source: "/hero/:file(cloud-.*)", headers: cache("public, max-age=31536000, immutable") },
      { source: "/me.jpg", headers: cache(day) },
      { source: "/projects/:path*\\.:ext(jpg|jpeg|png|webp|avif|gif|svg)", headers: cache(day) },
      { source: "/demos/rov/draco/:path*", headers: cache(day) },
      {
        source: "/demos/:demo(racing|racing3d|rov)/:file*\\.:ext(json|glb|bin)",
        headers: cache("public, max-age=600, stale-while-revalidate=86400"),
      },
    ];
  },
  // The TanayOS demo is a static export with folder-style routes
  // (agents/index.html). Map extension-less URLs onto those files so reloads
  // and deep links inside the demo work.
  async rewrites() {
    // Private Ironman app (separate Vercel project, basePath /ironman). Only active when IRONMAN_ORIGIN is set,
    // e.g. https://ironman-xyz.vercel.app. The portfolio never links to it.
    const ironman = process.env.IRONMAN_ORIGIN?.replace(/\/$/, "");
    const ironmanRoutes = ironman
      ? [
          { source: "/ironman", destination: `${ironman}/ironman` },
          { source: "/ironman/:path*", destination: `${ironman}/ironman/:path*` },
          { source: "/api/ironman/v1/:path*", destination: `${ironman}/ironman/api/v1/:path*` },
        ]
      : [];
    return [
      ...ironmanRoutes,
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
