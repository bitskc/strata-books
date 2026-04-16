import { ImageResponse } from "next/og";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "edge";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const sizeParam = Number(url.searchParams.get("size")) || 512;
  const size = Math.min(Math.max(sizeParam, 16), 1024);

  const fontSize = Math.round(size * 0.6);
  const borderRadius = Math.round(size * 0.18);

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
          borderRadius: `${borderRadius}px`,
          fontFamily: "Georgia, serif",
          fontSize: `${fontSize}px`,
          fontWeight: 700,
          color: "#C9A84C",
        }}
      >
        S
      </div>
    ),
    { width: size, height: size },
  );
}
