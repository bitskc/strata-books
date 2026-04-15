import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { books, episodes, userProgress, users } from "../../../../../shared/schema";
import { parseMostQuotedPassages } from "@/lib/quotes";

export async function GET(
  _req: NextRequest,
  { params }: { params: { bookId: string } }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const bookId = Number(params.bookId);
  if (Number.isNaN(bookId)) {
    return NextResponse.json({ error: "Invalid bookId" }, { status: 400 });
  }

  const [profile] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.authId, session.userId))
    .limit(1);

  if (!profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const [book] = await db
    .select({
      id: books.id,
      title: books.title,
      author: books.author,
      description: books.description,
      status: books.status,
      processingStage: books.processingStage,
      totalEpisodes: books.totalEpisodes,
      isSleepRated: books.isSleepRated,
    })
    .from(books)
    .where(eq(books.id, bookId))
    .limit(1);

  if (!book) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }

  const episodeRows = await db
    .select({
      id: episodes.id,
      title: episodes.title,
      episodeNumber: episodes.episodeNumber,
      chapterRef: episodes.chapterRef,
      durationSeconds: episodes.durationSeconds,
      status: episodes.status,
      mustRead: episodes.mustRead,
      mostQuotedPassages: episodes.mostQuotedPassages,
      sceneMood: episodes.sceneMood,
      audioUrlFull: episodes.audioUrlFull,
      publishedAt: episodes.publishedAt,
    })
    .from(episodes)
    .where(eq(episodes.bookId, bookId))
    .orderBy(asc(episodes.episodeNumber));

  const progressRows = await db
    .select({
      episodeId: userProgress.episodeId,
      positionSeconds: userProgress.positionSeconds,
      completed: userProgress.completed,
      updatedAt: userProgress.updatedAt,
    })
    .from(userProgress)
    .where(eq(userProgress.userId, profile.id));

  const progressByEpisode = new Map(
    progressRows.map((row) => [row.episodeId, row])
  );

  const detail = episodeRows.map((episode, index) => ({
    ...episode,
    mostQuotedPassages: parseMostQuotedPassages(episode.mostQuotedPassages),
    progress: progressByEpisode.get(episode.id) ?? null,
    canAccess: session.tier === "pro" || index < 3,
  }));

  return NextResponse.json({ book, episodes: detail, tier: session.tier });
}