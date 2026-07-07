import { NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/api-auth";
import { books, episodes, userProgress } from "../../../../shared/schema";
import { getProfileIdFromSession } from "@/lib/user-profile";

export async function GET() {
  const { session, response } = await requireAuth();
  if (response) return response;

  const profileId = await getProfileIdFromSession(session);
  if (profileId === null) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const bookRows = await db
    .select({
      id: books.id,
      slug: books.slug,
      title: books.title,
      author: books.author,
      description: books.description,
      coverImageUrl: books.coverImageUrl,
      status: books.status,
      processingStage: books.processingStage,
      isSleepRated: books.isSleepRated,
      createdAt: books.createdAt,
    })
    .from(books)
    .orderBy(desc(books.createdAt));

  // Aggregate episode stats per book — avoids loading every episode row into memory
  const aggRows = await db
    .select({
      bookId: episodes.bookId,
      totalEpisodes: sql<number>`count(${episodes.id})::int`,
      readyEpisodes: sql<number>`count(${episodes.audioUrlFull})::int`,
      totalDurationSeconds: sql<number>`coalesce(sum(${episodes.durationSeconds}), 0)::int`,
      firstEpisodeTitle: sql<string | null>`min(case when ${episodes.episodeNumber} = 1 then ${episodes.title} end)`,
      newestEpisodeTitle: sql<string | null>`max(case when ${episodes.audioUrlFull} is not null then ${episodes.title} end)`,
    })
    .from(episodes)
    .groupBy(episodes.bookId);

  const aggByBook = new Map(aggRows.map((r) => [r.bookId, r]));

  const progressRows = await db
    .select({
      bookId: userProgress.bookId,
      episodeId: userProgress.episodeId,
      positionSeconds: userProgress.positionSeconds,
      completed: userProgress.completed,
      updatedAt: userProgress.updatedAt,
    })
    .from(userProgress)
    .where(eq(userProgress.userId, profileId));

  const progressByBook = new Map<number, typeof progressRows[number]>();
  for (const row of progressRows) {
    const current = progressByBook.get(row.bookId);
    if (!current || current.updatedAt < row.updatedAt) {
      progressByBook.set(row.bookId, row);
    }
  }

  const library = bookRows.map((book) => {
    const agg = aggByBook.get(book.id);
    const readyEpisodes = agg?.readyEpisodes ?? 0;

    return {
      ...book,
      totalEpisodes: agg?.totalEpisodes ?? 0,
      readyEpisodes,
      freePreviewEpisodes: Math.min(3, readyEpisodes),
      firstEpisodeTitle: agg?.firstEpisodeTitle ?? null,
      newestEpisodeTitle: agg?.newestEpisodeTitle ?? null,
      estimatedHours: Math.round((agg?.totalDurationSeconds ?? 0) / 3600),
      totalDurationSeconds: agg?.totalDurationSeconds ?? 0,
      progress: progressByBook.get(book.id) ?? null,
    };
  });

  // ── "Continue listening" hero — most-recent in-progress episode ──────
  const inProgress = progressRows
    .filter((r) => !r.completed && r.positionSeconds > 0)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

  let continueListening: {
    bookId: number;
    bookTitle: string;
    bookCoverImageUrl: string | null;
    episodeId: number;
    episodeNumber: number;
    episodeTitle: string;
    episodeImageUrl: string | null;
    positionSeconds: number;
    durationSeconds: number | null;
  } | null = null;

  if (inProgress.length > 0) {
    const latest = inProgress[0];
    const [ep] = await db
      .select({
        episodeNumber: episodes.episodeNumber,
        title: episodes.title,
        durationSeconds: episodes.durationSeconds,
        imageUrl: episodes.imageUrl,
        bookTitle: books.title,
        bookCoverImageUrl: books.coverImageUrl,
      })
      .from(episodes)
      .innerJoin(books, eq(episodes.bookId, books.id))
      .where(eq(episodes.id, latest.episodeId))
      .limit(1);

    if (ep) {
      continueListening = {
        bookId: latest.bookId,
        bookTitle: ep.bookTitle,
        bookCoverImageUrl: ep.bookCoverImageUrl,
        episodeId: latest.episodeId,
        episodeNumber: ep.episodeNumber,
        episodeTitle: ep.title,
        episodeImageUrl: ep.imageUrl,
        positionSeconds: latest.positionSeconds,
        durationSeconds: ep.durationSeconds,
      };
    }
  }

  return NextResponse.json({ library, continueListening });
}