import { ImageResponse } from "next/og";

export const runtime = "edge";
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#111010",
          borderRadius: "36px",
          fontFamily: "Georgia, serif",
          fontSize: "120px",
          fontWeight: 700,
          color: "#D4933A",
        }}
      >
        S
      </div>
    ),
    { ...size },
  );
}
