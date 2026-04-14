import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { books, episodes } from "../../../../../shared/schema";
import { eq, and, asc } from "drizzle-orm";

export async function GET(
  _req: NextRequest,
  { params }: { params: { slug: string } }
) {
  const [book] = await db
    .select()
    .from(books)
    .where(eq(books.slug, params.slug))
    .limit(1);

  if (!book) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }

  const eps = await db
    .select({
      id: episodes.id,
      slug: episodes.slug,
      title: episodes.title,
      episodeNumber: episodes.episodeNumber,
      chapterRef: episodes.chapterRef,
      durationSeconds: episodes.durationSeconds,
      sceneMood: episodes.sceneMood,
      mustRead: episodes.mustRead,
      segmentType: episodes.segmentType,
      characters: episodes.characters,
      audioUrlFull: episodes.audioUrlFull,
      audioUrlNarration: episodes.audioUrlNarration,
      audioUrlAtmosphere: episodes.audioUrlAtmosphere,
      audioUrlStandard: episodes.audioUrlStandard,
      audioUrlEssentials: episodes.audioUrlEssentials,
      audioUrlHighlights: episodes.audioUrlHighlights,
      commentary: episodes.commentary,
      status: episodes.status,
    })
    .from(episodes)
    .where(eq(episodes.bookId, book.id))
    .orderBy(asc(episodes.episodeNumber));

  return NextResponse.json({ book, episodes: eps });
}
