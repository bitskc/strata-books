import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { books, episodes, highlights, users } from "../../../../shared/schema";

async function getProfileId(authUserId: string): Promise<number | null> {
  const [profile] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.authId, authUserId))
    .limit(1);

  return profile?.id ?? null;
}

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.tier !== "pro") {
    return NextResponse.json(
      { error: "Highlights require Pro" },
      { status: 403 }
    );
  }

  const profileId = await getProfileId(session.userId);
  if (!profileId) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const url = new URL(req.url);
  const episodeId = url.searchParams.get("episodeId");

  const filters = [eq(highlights.userId, profileId)];
  if (episodeId && !Number.isNaN(Number(episodeId))) {
    filters.push(eq(highlights.episodeId, Number(episodeId)));
  }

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
    .orderBy(desc(highlights.updatedAt));

  return NextResponse.json({ highlights: rows });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.tier !== "pro") {
    return NextResponse.json(
      { error: "Highlights require Pro" },
      { status: 403 }
    );
  }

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
