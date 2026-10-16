import type { MetadataRoute } from "next";
import { projects } from "@/content/projects";
import { site } from "@/content/site";

// Content ships with the build, so the build date is when everything last changed.
const built = process.env.NEXT_PUBLIC_BUILD_DATE;
const lastModified = built ? new Date(built) : undefined;

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: site.url, lastModified, priority: 1 },
    { url: `${site.url}/projects`, lastModified, priority: 0.8 },
    ...projects.map((p) => ({ url: `${site.url}/projects/${p.slug}`, lastModified, priority: p.featured ? 0.7 : 0.5 })),
  ];
}
