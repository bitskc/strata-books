/**
 * GET /api/haven/catalog
 *
 * Public, unauthenticated, CORS-enabled catalog of the early-church collection
 * for consumption by the Haven app. Returns work summaries (no episodes); call
 * /api/haven/catalog/[slug] for a single work with playable episodes.
 *
 * Contract: see src/lib/haven-catalog.ts (versioned, additive, public fields).
 */

import { NextResponse } from "next/server";
import {
  buildCatalogSummary,
  havenCatalogHeaders,
  HAVEN_CATALOG_VERSION,
} from "@/lib/haven-catalog";
import { EARLY_CHURCH_COLLECTION } from "@/lib/seed/early-church";

export async function GET() {
  const works = await buildCatalogSummary();

  return NextResponse.json(
    {
      version: HAVEN_CATALOG_VERSION,
      collection: EARLY_CHURCH_COLLECTION,
      generatedAt: new Date().toISOString(),
      works,
    },
    { headers: havenCatalogHeaders() }
  );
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
