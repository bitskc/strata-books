import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { books, episodes, userProgress, users } from "../../../../shared/schema";
import { eq } from "drizzle-orm";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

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

  const episodeRows = await db
    .select({
      id: episodes.id,
      bookId: episodes.bookId,
      title: episodes.title,
      episodeNumber: episodes.episodeNumber,
      status: episodes.status,
      durationSeconds: episodes.durationSeconds,
      audioUrlFull: episodes.audioUrlFull,
      publishedAt: episodes.publishedAt,
    })
    .from(episodes);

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

  const episodesByBook = new Map<number, typeof episodeRows>();
  for (const episode of episodeRows) {
    const current = episodesByBook.get(episode.bookId) ?? [];
    current.push(episode);
    episodesByBook.set(episode.bookId, current);
  }

  const progressByBook = new Map<number, typeof progressRows[number]>();
  for (const row of progressRows) {
    const current = progressByBook.get(row.bookId);
    if (!current || current.updatedAt < row.updatedAt) {
      progressByBook.set(row.bookId, row);
    }
  }

  const library = bookRows.map((book) => {
    const bookEpisodes = (episodesByBook.get(book.id) ?? []).sort(
      (left, right) => left.episodeNumber - right.episodeNumber
    );
    const readyEpisodes = bookEpisodes.filter((episode) => episode.audioUrlFull);
    const latestProgress = progressByBook.get(book.id) ?? null;

    return {
      ...book,
      totalEpisodes: bookEpisodes.length,
      readyEpisodes: readyEpisodes.length,
      freePreviewEpisodes: Math.min(3, readyEpisodes.length),
      firstEpisodeTitle: bookEpisodes[0]?.title ?? null,
      newestEpisodeTitle: readyEpisodes.at(-1)?.title ?? null,
      estimatedHours: Math.round(
        bookEpisodes.reduce(
          (sum, episode) => sum + (episode.durationSeconds ?? 0),
          0
        ) / 3600
      ),
      progress: latestProgress,
    };
  });

  return NextResponse.json({ library });
}