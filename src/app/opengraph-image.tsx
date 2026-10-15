import { ImageResponse } from "next/og";
import { site } from "@/content/site";

export const alt = site.name;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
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
          background: "#f3f0e8",
          color: "#16140f",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 26, color: "#6d685b" }}>
          <div style={{ width: 14, height: 14, borderRadius: 99, background: "#e2531b" }} />
          {site.status}
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 170, letterSpacing: -9, lineHeight: 0.9 }}>{site.name}</div>
          <div style={{ fontSize: 36, color: "#6d685b", marginTop: 28 }}>
            {`${site.role} · ${site.location}`}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
