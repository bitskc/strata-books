import { NextResponse } from "next/server";
import { asc, eq, and, isNotNull, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { books, episodes } from "../../../../../shared/schema";

/**
 * GET /api/landing/sample
 *
 * Returns the first ready free-preview episode (episode 1 of the first ready
 * book with audio) for the landing page inline player. Public — no auth.
 */
export async function GET() {
  // Find the first ready book
  const [book] = await db
    .select({
      id: books.id,
      title: books.title,
      author: books.author,
      coverImageUrl: books.coverImageUrl,
    })
    .from(books)
    .where(eq(books.status, "ready"))
    .orderBy(asc(books.createdAt))
    .limit(1);

  if (!book) {
    return NextResponse.json({ sample: null });
  }

  // Find episode 1 with audio
  const [ep] = await db
    .select({
      id: episodes.id,
      title: episodes.title,
      episodeNumber: episodes.episodeNumber,
      durationSeconds: episodes.durationSeconds,
      imageUrl: episodes.imageUrl,
    })
    .from(episodes)
    .where(and(eq(episodes.bookId, book.id), isNotNull(episodes.audioUrlFull)))
    .orderBy(asc(episodes.episodeNumber))
    .limit(1);

  if (!ep) {
    return NextResponse.json({ sample: null });
  }

  return NextResponse.json({
    sample: {
      episodeId: ep.id,
      episodeTitle: ep.title,
      episodeNumber: ep.episodeNumber,
      durationSeconds: ep.durationSeconds,
      imageUrl: ep.imageUrl,
      bookTitle: book.title,
      bookAuthor: book.author,
      bookCoverImageUrl: book.coverImageUrl,
      audioUrl: `/api/episodes/${ep.id}/audio?variant=full`,
    },
  });
}
