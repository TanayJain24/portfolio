import { ImageResponse } from "next/og";
import { getProject, projects } from "@/content/projects";
import { site } from "@/content/site";

export const alt = "Project preview";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

// Auto-generated share card, so links look intentional on LinkedIn/iMessage/Discord.
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = getProject(slug);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: p?.tint ?? "#16140f",
          color: "white",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, opacity: 0.65 }}>
          <span>{site.name}</span>
          <span>{p?.year}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 150, letterSpacing: -7, lineHeight: 1 }}>{p?.title ?? "Project"}</div>
          <div style={{ fontSize: 38, opacity: 0.8, marginTop: 24, maxWidth: 900 }}>{p?.summary}</div>
        </div>
      </div>
    ),
    size,
  );
}
