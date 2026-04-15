import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { books, episodes, notes, users } from "../../../../shared/schema";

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
    return NextResponse.json({ error: "Notes require Pro" }, { status: 403 });
  }

  const profileId = await getProfileId(session.userId);
  if (!profileId) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const url = new URL(req.url);
  const episodeId = url.searchParams.get("episodeId");

  const filters = [eq(notes.userId, profileId)];
  if (episodeId && !Number.isNaN(Number(episodeId))) {
    filters.push(eq(notes.episodeId, Number(episodeId)));
  }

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
    .orderBy(desc(notes.updatedAt));

  return NextResponse.json({ notes: noteRows });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.tier !== "pro") {
    return NextResponse.json({ error: "Notes require Pro" }, { status: 403 });
  }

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