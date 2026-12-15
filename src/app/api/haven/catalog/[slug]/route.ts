import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { books, episodes } from "../../../../../../shared/schema";
import {
  HAVEN_CATALOG_VERSION,
  HAVEN_CORS_HEADERS,
  shapeEpisodes,
  shapeSummary,
  type CatalogBookDetail,
} from "@/lib/haven-catalog";

export const dynamic = "force-dynamic";

/**
 * GET /api/haven/catalog/[slug]
 * One book with its published episodes (audio URLs + chapter ids).
 */
export async function GET(req: NextRequest, props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const origin = req.nextUrl.origin;
  const now = new Date();

  const [book] = await db
    .select({
      id: books.id,
      slug: books.slug,
      title: books.title,
      author: books.author,
      description: books.description,
      coverImageUrl: books.coverImageUrl,
    })
    .from(books)
    .where(eq(books.slug, params.slug))
    .limit(1);

  if (!book) {
    return NextResponse.json(
      { error: "Book not found" },
      { status: 404, headers: HAVEN_CORS_HEADERS }
    );
  }

  const allEpisodes = await db
    .select({
      id: episodes.id,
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
    .where(eq(episodes.bookId, book.id))
    .orderBy(asc(episodes.episodeNumber));

  const shaped = shapeEpisodes(allEpisodes, origin, now);

  const detail: CatalogBookDetail = {
    ...shapeSummary(book, shaped),
    version: HAVEN_CATALOG_VERSION,
    hasText: shaped.length > 0,
    textUrl: `${origin}/api/haven/catalog/${book.slug}/text`,
    upgradeUrl: `${origin}/app/library/${book.id}?upgrade=1`,
    episodes: shaped,
  };

  return NextResponse.json(detail, { headers: HAVEN_CORS_HEADERS });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: HAVEN_CORS_HEADERS });
}
