import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { requirePro } from "@/lib/api-auth";
import { books, chatThreads, episodes, users } from "../../../../../shared/schema";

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
  const { session, response } = await requirePro("Chat requires Pro");
  if (response) return response;

  const profileId = await getProfileId(session.userId);
  if (!profileId) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const url = new URL(req.url);
  const limit = Math.min(MAX_LIMIT, Number(url.searchParams.get("limit") ?? DEFAULT_LIMIT));
  const offset = Math.max(0, Number(url.searchParams.get("offset") ?? 0));

  const rows = await db
    .select({
      id: chatThreads.id,
      title: chatThreads.title,
      bookId: chatThreads.bookId,
      episodeId: chatThreads.episodeId,
      updatedAt: chatThreads.updatedAt,
      bookTitle: books.title,
      episodeTitle: episodes.title,
      episodeNumber: episodes.episodeNumber,
    })
    .from(chatThreads)
    .leftJoin(books, eq(chatThreads.bookId, books.id))
    .leftJoin(episodes, eq(chatThreads.episodeId, episodes.id))
    .where(eq(chatThreads.userId, profileId))
    .orderBy(desc(chatThreads.updatedAt))
    .limit(limit)
    .offset(offset);

  return NextResponse.json({ threads: rows, limit, offset });
}

export async function POST(req: NextRequest) {
  const { session, response } = await requirePro("Chat requires Pro");
  if (response) return response;

  const profileId = await getProfileId(session.userId);
  if (!profileId) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const body = await req.json();
  const { title, bookId = null, episodeId = null } = body;

  if (typeof title !== "string" || !title.trim()) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }

  const [thread] = await db
    .insert(chatThreads)
    .values({
      userId: profileId,
      title: title.trim(),
      bookId: typeof bookId === "number" ? bookId : null,
      episodeId: typeof episodeId === "number" ? episodeId : null,
      updatedAt: new Date(),
    })
    .returning({ id: chatThreads.id });

  return NextResponse.json({ success: true, threadId: thread.id });
}
