import { NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/api-auth";
import { books, episodes, userProgress, users } from "../../../../shared/schema";

export async function GET() {
  const { session, response } = await requireAuth();
  if (response) return response;

  const [profile] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.authId, session.userId))
    .limit(1);

  if (!profile) {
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
    .where(eq(userProgress.userId, profile.id));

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

  return NextResponse.json({ library });
}