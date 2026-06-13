/**
 * GET /api/admin/books/[bookId]/export/text
 *
 * Returns all generated text content for a book's episodes as structured JSON.
 * Includes transcript, commentary, abridgments, quotes, and episode metadata.
 *
 * Useful for:
 *  - Feeding into ElevenLabs Audiobook Generator manually
 *  - PKM exports (Notion, Obsidian)
 *  - Review before committing to audio generation
 *  - Publishing text-only versions (ebook, newsletter)
 *
 * Admin-only.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { books, episodes } from "@shared/schema";
import { eq, asc } from "drizzle-orm";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ bookId: string }> }
) {
  const { response } = await requireAdmin();
  if (response) return response;

  const { bookId } = await params;
  const id = parseInt(bookId, 10);
  if (isNaN(id)) {
    return NextResponse.json({ error: "Invalid book ID" }, { status: 400 });
  }

  const [book] = await db
    .select()
    .from(books)
    .where(eq(books.id, id))
    .limit(1);

  if (!book) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }

  const eps = await db
    .select()
    .from(episodes)
    .where(eq(episodes.bookId, id))
    .orderBy(asc(episodes.episodeNumber));

  const episodeExports = eps.map((ep) => ({
    episodeNumber: ep.episodeNumber,
    title: ep.title,
    chapterRef: ep.chapterRef,
    status: ep.status,
    segmentType: ep.segmentType,
    sceneMood: ep.sceneMood,
    mustRead: ep.mustRead,
    characters: ep.characters,
    // Text content
    transcript: ep.transcript,
    transcriptStandard: ep.transcriptStandard,
    transcriptEssentials: ep.transcriptEssentials,
    transcriptHighlights: ep.transcriptHighlights,
    commentary: ep.commentary,
    mostQuotedPassages: ep.mostQuotedPassages,
    atmospherePrompt: ep.atmospherePrompt,
    // Audio status
    hasAudio: !!ep.audioUrlFull,
    durationSeconds: ep.durationSeconds,
  }));

  const totalChars = episodeExports.reduce((sum, ep) => {
    return sum + (ep.transcript?.length ?? 0) + (ep.commentary?.length ?? 0);
  }, 0);

  return NextResponse.json({
    bookId: book.id,
    title: book.title,
    author: book.author,
    status: book.status,
    totalEpisodes: eps.length,
    totalChars,
    exportedAt: new Date().toISOString(),
    episodes: episodeExports,
  });
}
