import { NextRequest, NextResponse } from "next/server";
import { getStorage } from "@/lib/storage/index";

/**
 * GET /api/images/[...key]
 *
 * Serves images from the storage driver (local, Supabase, R2). Public —
 * images are not paywalled. Supports content-type detection from the key
 * extension and long-lived Cache-Control headers.
 */
export async function GET(_req: NextRequest, props: { params: Promise<{ key: string[] }> }) {
  const params = await props.params;
  const key = params.key.join("/");

  // Only the images/ namespace is public. Without this check, any storage key
  // — including tier-checked audio/ objects — could be fetched through this
  // route, bypassing the paywall.
  if (!key || key.includes("..") || !key.startsWith("images/")) {
    return NextResponse.json({ error: "Invalid key" }, { status: 400 });
  }

  const result = await getStorage().getObject(key);
  if (!result) {
    return NextResponse.json({ error: "Image not found" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(result.body), {
    status: 200,
    headers: {
      "Content-Type": result.contentType,
      "Content-Length": String(result.contentLength),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
