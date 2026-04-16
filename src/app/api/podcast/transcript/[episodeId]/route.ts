/**
 * GET /api/podcast/transcript/[episodeId]
 *
 * Returns a plain-text transcript for an episode, suitable for the
 * Podcast 2.0 <podcast:transcript> namespace tag:
 *   <podcast:transcript url="..." type="text/plain" language="en" />
 *
 * Publicly accessible — podcast apps and search indexers fetch this without auth.
 *
 * Spec: https://github.com/Podcastindex-org/podcast-namespace/blob/main/docs/1.0.md#transcript
 */

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { episodes, books } from "@shared/schema";
import { eq } from "drizzle-orm";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ episodeId: string }> }
) {
  const { episodeId } = await params;
  const id = parseInt(episodeId, 10);
  if (isNaN(id)) {
    return new NextResponse("Invalid episode ID", { status: 400 });
  }

  const [ep] = await db
    .select()
    .from(episodes)
    .where(eq(episodes.id, id))
    .limit(1);

  if (!ep) {
    return new NextResponse("Episode not found", { status: 404 });
  }

  const [book] = await db
    .select({ title: books.title, author: books.author })
    .from(books)
    .where(eq(books.id, ep.bookId))
    .limit(1);

  // Build plain-text transcript with clearly delimited sections
  const parts: string[] = [];

  if (book) {
    parts.push(`${book.title} by ${book.author}`);
    parts.push(`Episode ${ep.episodeNumber}: ${ep.title}`);
    parts.push("=".repeat(60));
    parts.push("");
  }

  if (ep.transcript) {
    parts.push("NARRATION");
    parts.push("-".repeat(40));
    parts.push(ep.transcript.trim());
    parts.push("");
  }

  if (ep.commentary) {
    parts.push("COMMENTARY");
    parts.push("-".repeat(40));
    parts.push(ep.commentary.trim());
    parts.push("");
  }

  if (ep.mostQuotedPassages) {
    parts.push("NOTABLE PASSAGES");
    parts.push("-".repeat(40));
    parts.push(ep.mostQuotedPassages.trim());
    parts.push("");
  }

  const body = parts.join("\n");

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}
