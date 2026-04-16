import { ImageResponse } from "next/og";

export const runtime = "edge";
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
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#0F0B08",
          borderRadius: "6px",
          fontFamily: "Georgia, serif",
          fontSize: "22px",
          fontWeight: 700,
          color: "#C9A84C",
        }}
      >
        S
      </div>
    ),
    { ...size },
  );
}
