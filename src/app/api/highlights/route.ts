import { NextRequest, NextResponse } from "next/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { requirePro } from "@/lib/api-auth";
import { books, episodes, highlights, users } from "../../../../shared/schema";

const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 50;

async function getProfileId(authUserId: string): Promise<number | null> {
  const [profile] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.authId, authUserId))
    .limit(1);

  return profile?.id ?? null;
}

export async function GET(req: NextRequest) {
  const { session, response } = await requirePro("Highlights require Pro");
  if (response) return response;

  const profileId = await getProfileId(session.userId);
  if (!profileId) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const url = new URL(req.url);
  const episodeId = url.searchParams.get("episodeId");
  const bookId = url.searchParams.get("bookId");
  const limit = Math.min(MAX_LIMIT, Number(url.searchParams.get("limit") ?? DEFAULT_LIMIT));
  const offset = Math.max(0, Number(url.searchParams.get("offset") ?? 0));

  const filters = [eq(highlights.userId, profileId)];
  if (episodeId && !Number.isNaN(Number(episodeId))) {
    filters.push(eq(highlights.episodeId, Number(episodeId)));
  } else if (bookId && !Number.isNaN(Number(bookId))) {
    filters.push(eq(highlights.bookId, Number(bookId)));
  }

  const isBookQuery = bookId && !Number.isNaN(Number(bookId));

  const rows = await db
    .select({
      id: highlights.id,
      bookId: highlights.bookId,
      episodeId: highlights.episodeId,
      positionSeconds: highlights.positionSeconds,
      textSnippet: highlights.textSnippet,
      annotation: highlights.annotation,
      createdAt: highlights.createdAt,
      updatedAt: highlights.updatedAt,
      bookTitle: books.title,
      episodeTitle: episodes.title,
      episodeNumber: episodes.episodeNumber,
    })
    .from(highlights)
    .innerJoin(books, eq(highlights.bookId, books.id))
    .innerJoin(episodes, eq(highlights.episodeId, episodes.id))
    .where(filters.length > 1 ? and(...filters) : filters[0])
    .orderBy(
      isBookQuery
        ? asc(episodes.episodeNumber)
        : desc(highlights.updatedAt),
      isBookQuery
        ? asc(highlights.positionSeconds)
        : desc(highlights.updatedAt)
    )
    .limit(limit)
    .offset(offset);

  return NextResponse.json({ highlights: rows, limit, offset });
}

export async function POST(req: NextRequest) {
  const { session, response } = await requirePro("Highlights require Pro");
  if (response) return response;

  const profileId = await getProfileId(session.userId);
  if (!profileId) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const body = await req.json();
  const {
    bookId,
    episodeId,
    positionSeconds,
    textSnippet,
    annotation = null,
  } = body;

  if (
    typeof bookId !== "number" ||
    typeof episodeId !== "number" ||
    typeof positionSeconds !== "number" ||
    typeof textSnippet !== "string"
  ) {
    return NextResponse.json(
      {
        error:
          "bookId, episodeId, positionSeconds, and textSnippet are required",
      },
      { status: 400 }
    );
  }

  const trimmedSnippet = textSnippet.trim();
  if (!trimmedSnippet) {
    return NextResponse.json(
      { error: "Highlight text cannot be empty" },
      { status: 400 }
    );
  }

  // Verify episode belongs to the specified book
  const [episode] = await db
    .select({ id: episodes.id })
    .from(episodes)
    .where(and(eq(episodes.id, episodeId), eq(episodes.bookId, bookId)))
    .limit(1);

  if (!episode) {
    return NextResponse.json({ error: "Episode not found in this book" }, { status: 404 });
  }

  const [highlight] = await db
    .insert(highlights)
    .values({
      userId: profileId,
      bookId,
      episodeId,
      positionSeconds,
      textSnippet: trimmedSnippet,
      annotation: typeof annotation === "string" ? annotation.trim() || null : null,
      updatedAt: new Date(),
    })
    .returning({ id: highlights.id });

  return NextResponse.json({ success: true, highlightId: highlight.id });
}
