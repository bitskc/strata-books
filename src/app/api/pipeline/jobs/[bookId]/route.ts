import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { books, pipelineJobs, episodes } from "../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { eq, desc, asc, sql } from "drizzle-orm";

export async function GET(_req: NextRequest, props: { params: Promise<{ bookId: string }> }) {
  const params = await props.params;
  const { session, response } = await requireAdmin();
  if (response) return response;

  const bookId = parseInt(params.bookId, 10);
  if (isNaN(bookId)) {
    return NextResponse.json({ error: "Invalid bookId" }, { status: 400 });
  }

  const [book] = await db
    .select({
      id: books.id,
      slug: books.slug,
      title: books.title,
      author: books.author,
      gutenbergUrl: books.gutenbergUrl,
      gutenbergId: books.gutenbergId,
      description: books.description,
      coverImageUrl: books.coverImageUrl,
      processingStage: books.processingStage,
      status: books.status,
      totalEpisodes: books.totalEpisodes,
      isSleepRated: books.isSleepRated,
      createdAt: books.createdAt,
      updatedAt: books.updatedAt,
      rawTextLength: sql<number | null>`length(${books.rawText})`,
    })
    .from(books)
    .where(eq(books.id, bookId))
    .limit(1);

  if (!book) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }

  const [job] = await db
    .select()
    .from(pipelineJobs)
    .where(eq(pipelineJobs.bookId, bookId))
    .orderBy(desc(pipelineJobs.createdAt))
    .limit(1);

  const epList = await db
    .select({
      id: episodes.id,
      episodeNumber: episodes.episodeNumber,
      title: episodes.title,
      status: episodes.status,
      durationSeconds: episodes.durationSeconds,
      mustRead: episodes.mustRead,
      sceneMood: episodes.sceneMood,
      hasAudio: episodes.audioUrlFull,
      updatedAt: episodes.updatedAt,
      errorMessage: episodes.errorMessage,
      commentary: episodes.commentary,
      transcript: episodes.transcript,
    })
    .from(episodes)
    .where(eq(episodes.bookId, bookId))
    .orderBy(asc(episodes.episodeNumber));

  // Count episodes in a failed or incomplete audio state for the job-level badge
  const failedAudioCount = epList.filter(
    (ep) => ep.status === "audio_error" || ep.status === "commentary_done" || ep.status === "text_ready"
  ).length;

  return NextResponse.json({ book, job, episodes: epList, failedAudioCount });
}
