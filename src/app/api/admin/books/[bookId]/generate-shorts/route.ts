/**
 * POST /api/admin/books/[bookId]/generate-shorts
 *
 * Generate video shorts for episodes that have both an image and audio.
 * Creates ~30–60s vertical videos (9:16) for TikTok / Reels / YouTube Shorts.
 *
 * Query params:
 *  - episodes: comma-separated episode IDs (optional; defaults to mustRead episodes)
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { books, episodes } from "@shared/schema";
import { eq, and, isNotNull } from "drizzle-orm";
import { generateVideoShort } from "@/lib/pipeline/video";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ bookId: string }> }
) {
  const { response } = await requireAdmin();
  if (response) return response;

  const { bookId } = await params;
  const id = parseInt(bookId, 10);
  if (isNaN(id)) {
    return NextResponse.json({ error: "Invalid book ID" }, { status: 400 });
  }

  const [book] = await db.select().from(books).where(eq(books.id, id)).limit(1);
  if (!book) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }

  // Find episodes eligible for video shorts: must have image + audio + a quote
  const eligible = await db
    .select()
    .from(episodes)
    .where(
      and(
        eq(episodes.bookId, id),
        isNotNull(episodes.imageUrl),
        isNotNull(episodes.audioUrlNarration)
      )
    );

  // Optionally filter to specific episode IDs
  const { searchParams } = new URL(req.url);
  const episodeFilter = searchParams.get("episodes");
  const targetIds = episodeFilter
    ? new Set(episodeFilter.split(",").map((s) => parseInt(s, 10)))
    : null;

  const targets = targetIds
    ? eligible.filter((e) => targetIds.has(e.id))
    : eligible.filter((e) => e.mustRead); // Default to must-read episodes

  if (targets.length === 0) {
    return NextResponse.json({
      error: "No eligible episodes found. Episodes need both an image and audio.",
      eligibleCount: eligible.length,
    }, { status: 400 });
  }

  const results: Array<{
    episodeId: number;
    episodeNumber: number;
    title: string;
    videoUrl: string | null;
    error?: string;
  }> = [];

  for (const ep of targets) {
    const passage = ep.mostQuotedPassages
      ? ep.mostQuotedPassages.split("\n---\n")[0]
      : ep.transcript?.slice(0, 200) ?? "";

    try {
      const videoUrl = await generateVideoShort({
        backgroundImageUrl: ep.imageUrl!,
        audioUrl: ep.audioUrlNarration!,
        overlayText: passage,
        bookTitle: book.title,
        author: book.author,
        episodeNumber: ep.episodeNumber,
        bookId: id,
        episodeId: ep.id,
      });

      await db.update(episodes).set({
        videoShortUrl: videoUrl,
        updatedAt: new Date(),
      }).where(eq(episodes.id, ep.id));

      results.push({
        episodeId: ep.id,
        episodeNumber: ep.episodeNumber,
        title: ep.title,
        videoUrl,
      });
    } catch (err) {
      results.push({
        episodeId: ep.id,
        episodeNumber: ep.episodeNumber,
        title: ep.title,
        videoUrl: null,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return NextResponse.json({
    bookTitle: book.title,
    generated: results.filter((r) => r.videoUrl).length,
    failed: results.filter((r) => !r.videoUrl).length,
    results,
  });
}
