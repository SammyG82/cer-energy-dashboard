import { ImageResponse } from "next/og";
import { NAVY, GOLD } from "@/lib/brand-colors";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#ffffff",
        }}
      >
        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
            gap: 3,
            padding: "4px 4px 2px",
          }}
        >
          {[9, 16, 23].map((h) => (
            <div key={h} style={{ width: 6, height: h, backgroundColor: GOLD }} />
          ))}
        </div>
        <div style={{ width: "100%", height: 3, backgroundColor: NAVY }} />
      </div>
    ),
    size
  );
}
