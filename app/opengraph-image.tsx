import { ImageResponse } from "next/og";
import { NAVY, GOLD, INK, MUTED } from "@/lib/brand-colors";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "CER Energy Dashboard. EV adoption, oil dependency, and clean energy infrastructure across 50+ countries.";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          backgroundColor: "#ffffff",
          padding: "90px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 36 }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 4 }}>
            {[18, 30, 42, 54].map((h) => (
              <div key={h} style={{ width: 10, height: h, backgroundColor: GOLD }} />
            ))}
          </div>
          <div style={{ fontSize: 54, fontWeight: 800, color: NAVY, letterSpacing: "-0.02em" }}>CER</div>
        </div>
        <div style={{ fontSize: 50, fontWeight: 700, color: INK }}>Energy Dashboard</div>
        <div style={{ fontSize: 26, color: MUTED, marginTop: 18, maxWidth: 820 }}>
          EV adoption, oil dependency, and clean energy infrastructure across 50+ countries
        </div>
      </div>
    ),
    size
  );
}
