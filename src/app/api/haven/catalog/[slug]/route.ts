/**
 * GET /api/haven/catalog/[slug]
 *
 * Public, unauthenticated, CORS-enabled detail for a single early-church work,
 * including its playable episodes (audioUrl = the public full-mix Supabase
 * Storage URL). Works without produced audio yet return status "coming_soon"
 * with an empty episodes array.
 *
 * Contract: see src/lib/haven-catalog.ts.
 */

import { NextRequest, NextResponse } from "next/server";
import { buildWorkDetail, havenCatalogHeaders } from "@/lib/haven-catalog";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const detail = await buildWorkDetail(slug);

  if (!detail) {
    return NextResponse.json(
      { error: "Unknown work", slug },
      { status: 404, headers: havenCatalogHeaders() }
    );
  }

  return NextResponse.json(detail, { headers: havenCatalogHeaders() });
}

export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
