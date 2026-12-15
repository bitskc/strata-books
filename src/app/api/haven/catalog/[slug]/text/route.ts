import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { books, episodes } from "../../../../../../../shared/schema";
import {
  HAVEN_CATALOG_VERSION,
  HAVEN_CORS_HEADERS,
  isPublished,
  type CatalogTextChapter,
} from "@/lib/haven-catalog";

export const dynamic = "force-dynamic";

/**
 * GET /api/haven/catalog/[slug]/text
 *
 * The chaptered text edition for read-along. Chapter ids match the audio
 * episode ids, so Haven can line up "read + listen" at chapter granularity
 * (paragraph-level sync is a future addition). Only the transcript (public-
 * domain book text) is exposed here — never commentary.
 */
export async function GET(_req: NextRequest, props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const now = new Date();

  const [book] = await db
    .select({ id: books.id, slug: books.slug, title: books.title, author: books.author })
    .from(books)
    .where(eq(books.slug, params.slug))
    .limit(1);

  if (!book) {
    return NextResponse.json(
      { error: "Book not found" },
      { status: 404, headers: HAVEN_CORS_HEADERS }
    );
  }

  const rows = await db
    .select({
      id: episodes.id,
      episodeNumber: episodes.episodeNumber,
      title: episodes.title,
      transcript: episodes.transcript,
      status: episodes.status,
      publishedAt: episodes.publishedAt,
    })
    .from(episodes)
    .where(eq(episodes.bookId, book.id))
    .orderBy(asc(episodes.episodeNumber));

  const chapters: CatalogTextChapter[] = rows
    .filter((ep) => isPublished(ep, now) && !!ep.transcript)
    .map((ep) => ({
      chapterId: ep.id,
      episodeNumber: ep.episodeNumber,
      title: ep.title,
      text: ep.transcript ?? "",
    }));

  return NextResponse.json(
    {
      version: HAVEN_CATALOG_VERSION,
      slug: book.slug,
      title: book.title,
      author: book.author,
      chapters,
    },
    { headers: HAVEN_CORS_HEADERS }
  );
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: HAVEN_CORS_HEADERS });
}
