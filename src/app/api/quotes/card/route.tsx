import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";

export const runtime = "edge";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const text = searchParams.get("text") ?? "";
  const book = searchParams.get("book") ?? "";
  const author = searchParams.get("author") ?? "";
  const episode = searchParams.get("episode") ?? "";

  if (!text) {
    return new Response("Missing text parameter", { status: 400 });
  }

  // Truncate long quotes for the card
  const displayText =
    text.length > 280 ? text.slice(0, 277) + "…" : text;

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          width: "100%",
          height: "100%",
          backgroundColor: "#111010",
          padding: "60px 80px",
          fontFamily: "serif",
        }}
      >
        {/* Decorative top bar */}
        <div
          style={{
            display: "flex",
            width: "60px",
            height: "4px",
            backgroundColor: "#D4933A",
            marginBottom: "40px",
          }}
        />

        {/* Quote text */}
        <div
          style={{
            display: "flex",
            fontSize: displayText.length > 160 ? 28 : 36,
            color: "#EDE8E0",
            lineHeight: 1.6,
            marginBottom: "40px",
          }}
        >
          &ldquo;{displayText}&rdquo;
        </div>

        {/* Attribution */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          {book && (
            <div
              style={{
                display: "flex",
                fontSize: 20,
                color: "#D4933A",
              }}
            >
              {book}
              {author ? ` — ${author}` : ""}
            </div>
          )}
          {episode && (
            <div
              style={{
                display: "flex",
                fontSize: 16,
                color: "#9E968C",
              }}
            >
              {episode}
            </div>
          )}
        </div>

        {/* Brand footer */}
        <div
          style={{
            display: "flex",
            position: "absolute",
            bottom: "40px",
            right: "60px",
            fontSize: 14,
            color: "#9E968C",
            letterSpacing: "4px",
            textTransform: "uppercase",
          }}
        >
          STRATA
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    }
  );
}
