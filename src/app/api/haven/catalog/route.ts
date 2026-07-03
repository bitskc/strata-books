import { NextRequest, NextResponse } from "next/server";
import { asc } from "drizzle-orm";
import { db } from "@/lib/db";
import { books, episodes } from "../../../../../shared/schema";
import {
  HAVEN_CATALOG_VERSION,
  HAVEN_CORS_HEADERS,
  shapeEpisodes,
  shapeSummary,
  type CatalogBookSummary,
} from "@/lib/haven-catalog";

export const dynamic = "force-dynamic";

/**
 * GET /api/haven/catalog
 * Public list of books that have at least one published episode.
 */
export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const now = new Date();

  const bookRows = await db
    .select({
      id: books.id,
      slug: books.slug,
      title: books.title,
      author: books.author,
      description: books.description,
      coverImageUrl: books.coverImageUrl,
    })
    .from(books)
    .orderBy(asc(books.title));

  const epRows = await db
    .select({
      id: episodes.id,
      bookId: episodes.bookId,
      slug: episodes.slug,
      episodeNumber: episodes.episodeNumber,
      title: episodes.title,
      durationSeconds: episodes.durationSeconds,
      imageUrl: episodes.imageUrl,
      publishedAt: episodes.publishedAt,
      status: episodes.status,
      audioUrlFull: episodes.audioUrlFull,
      audioUrlNarration: episodes.audioUrlNarration,
    })
    .from(episodes)
    .orderBy(asc(episodes.bookId), asc(episodes.episodeNumber));

  const byBook = new Map<number, typeof epRows>();
  for (const ep of epRows) {
    const list = byBook.get(ep.bookId) ?? [];
    list.push(ep);
    byBook.set(ep.bookId, list);
  }

  const catalog: CatalogBookSummary[] = [];
  for (const book of bookRows) {
    const shaped = shapeEpisodes(byBook.get(book.id) ?? [], origin, now);
    if (shaped.length === 0) continue; // hide books with nothing published
    catalog.push(shapeSummary(book, shaped));
  }

  return NextResponse.json(
    { version: HAVEN_CATALOG_VERSION, books: catalog },
    { headers: HAVEN_CORS_HEADERS }
  );
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: HAVEN_CORS_HEADERS });
}
