/**
 * GET /api/admin/books/[bookId]/export/youtube
 *
 * Returns YouTube chapter markers for the book:
 *  - perEpisode: array of { episodeId, episodeNumber, title, chapters (formatted string) }
 *  - fullBook: single formatted chapter-marker string for a concatenated full-book upload
 *
 * Admin-only.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { books, episodes } from "@shared/schema";
import { eq, asc } from "drizzle-orm";
import {
  generateEpisodeYouTubeChapters,
  generateBookYouTubeChapters,
} from "@/lib/pipeline/youtube";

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
    .select({ id: books.id, title: books.title, author: books.author })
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

  const perEpisode = eps.map((ep) => ({
    episodeId: ep.id,
    episodeNumber: ep.episodeNumber,
    title: ep.title,
    // URL for the Podcast 2.0 chapters JSON (for RSS feed reference)
    podcastChaptersUrl: `/api/podcast/chapters/${ep.id}`,
    // URL for the Podcast 2.0 transcript (for RSS feed reference)
    podcastTranscriptUrl: `/api/podcast/transcript/${ep.id}`,
    youtubeChapters: generateEpisodeYouTubeChapters({
      title: ep.title,
      durationNarrationSecs: ep.durationNarrationSecs ?? null,
      durationCommentarySecs: ep.durationCommentarySecs ?? null,
      durationIntroSecs: ep.durationIntroSecs ?? null,
      durationOutroSecs: ep.durationOutroSecs ?? null,
      durationSeconds: ep.durationSeconds ?? null,
    }),
  }));

  const fullBookChapters = generateBookYouTubeChapters(
    book.title,
    eps.map((ep) => ({
      episodeNumber: ep.episodeNumber,
      title: ep.title,
      durationSeconds: ep.durationSeconds ?? null,
    }))
  );

  return NextResponse.json({
    bookId: book.id,
    title: book.title,
    author: book.author,
    perEpisode,
    fullBook: {
      youtubeChapters: fullBookChapters,
      note: "Paste into the description of a single video containing all episodes concatenated.",
    },
  });
}
