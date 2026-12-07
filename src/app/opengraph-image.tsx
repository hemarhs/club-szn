import { ImageResponse } from "next/og";

export const alt = "CLUB SZN — It's your SZN. Chennai social community";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Branded social-share card. Replace with a real photo later if preferred. */
export default function OgImage() {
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
          color: "#f3eef6",
          background:
            "radial-gradient(circle at 15% 10%, rgba(124,58,170,0.65), transparent 55%), radial-gradient(circle at 90% 90%, rgba(232,169,217,0.3), transparent 50%), #070609",
        }}
      >
        <div style={{ display: "flex", fontSize: 26, letterSpacing: 10, textTransform: "uppercase", opacity: 0.75 }}>
          Club SZN · Chennai
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 150, lineHeight: 0.9, letterSpacing: -4 }}>
          <span>It&apos;s your</span>
          <span style={{ color: "#d3a9f3", fontStyle: "italic" }}>SZN.</span>
        </div>
        <div style={{ display: "flex", fontSize: 28, opacity: 0.7 }}>it&apos;s social szn · @club_szn</div>
      </div>
    ),
    size,
  );
}
