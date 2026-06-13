import { NextRequest, NextResponse } from "next/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { requirePro } from "@/lib/api-auth";
import { books, episodes, notes, users } from "../../../../shared/schema";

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
  const { session, response } = await requirePro("Notes require Pro");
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

  const filters = [eq(notes.userId, profileId)];
  if (episodeId && !Number.isNaN(Number(episodeId))) {
    filters.push(eq(notes.episodeId, Number(episodeId)));
  } else if (bookId && !Number.isNaN(Number(bookId))) {
    filters.push(eq(notes.bookId, Number(bookId)));
  }

  const isBookQuery = bookId && !Number.isNaN(Number(bookId));

  const noteRows = await db
    .select({
      id: notes.id,
      bookId: notes.bookId,
      episodeId: notes.episodeId,
      positionSeconds: notes.positionSeconds,
      textSnippet: notes.textSnippet,
      annotation: notes.annotation,
      createdAt: notes.createdAt,
      updatedAt: notes.updatedAt,
      bookTitle: books.title,
      episodeTitle: episodes.title,
      episodeNumber: episodes.episodeNumber,
    })
    .from(notes)
    .innerJoin(books, eq(notes.bookId, books.id))
    .innerJoin(episodes, eq(notes.episodeId, episodes.id))
    .where(filters.length > 1 ? and(...filters) : filters[0])
    .orderBy(
      isBookQuery
        ? asc(episodes.episodeNumber)
        : desc(notes.updatedAt),
      isBookQuery
        ? asc(notes.positionSeconds)
        : desc(notes.updatedAt)
    )
    .limit(limit)
    .offset(offset);

  return NextResponse.json({ notes: noteRows, limit, offset });
}

export async function POST(req: NextRequest) {
  const { session, response } = await requirePro("Notes require Pro");
  if (response) return response;

  const profileId = await getProfileId(session.userId);
  if (!profileId) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const body = await req.json();
  const { bookId, episodeId, positionSeconds, annotation, textSnippet = null } = body;

  if (
    typeof bookId !== "number" ||
    typeof episodeId !== "number" ||
    typeof positionSeconds !== "number" ||
    typeof annotation !== "string"
  ) {
    return NextResponse.json(
      { error: "bookId, episodeId, positionSeconds, and annotation are required" },
      { status: 400 }
    );
  }

  const trimmedAnnotation = annotation.trim();
  if (!trimmedAnnotation) {
    return NextResponse.json({ error: "Annotation cannot be empty" }, { status: 400 });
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

  const [note] = await db
    .insert(notes)
    .values({
      userId: profileId,
      bookId,
      episodeId,
      positionSeconds,
      textSnippet,
      annotation: trimmedAnnotation,
      updatedAt: new Date(),
    })
    .returning({ id: notes.id });

  return NextResponse.json({ success: true, noteId: note.id });
}