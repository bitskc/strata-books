import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { books, pipelineJobs, episodes } from "../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { eq, desc, asc, sql } from "drizzle-orm";

export async function GET(
  _req: NextRequest,
  { params }: { params: { bookId: string } }
) {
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
      voiceId: books.voiceId,
      commentaryVoiceId: books.commentaryVoiceId,
      hostId: books.hostId,
      audiobookMode: books.audiobookMode,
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

  // Return all jobs for this book (most recent first) so caller can see history
  const allJobs = await db
    .select()
    .from(pipelineJobs)
    .where(eq(pipelineJobs.bookId, bookId))
    .orderBy(desc(pipelineJobs.createdAt));

  const job = allJobs[0] ?? null;

  const epList = await db
    .select({
      id: episodes.id,
      episodeNumber: episodes.episodeNumber,
      title: episodes.title,
      status: episodes.status,
      durationSeconds: episodes.durationSeconds,
      durationNarrationSecs: episodes.durationNarrationSecs,
      durationCommentarySecs: episodes.durationCommentarySecs,
      durationIntroSecs: episodes.durationIntroSecs,
      mustRead: episodes.mustRead,
      sceneMood: episodes.sceneMood,
      segmentType: episodes.segmentType,
      characters: episodes.characters,
      audioUrlFull: episodes.audioUrlFull,
      audioUrlNarration: episodes.audioUrlNarration,
      imageUrl: episodes.imageUrl,
      imagePrompt: episodes.imagePrompt,
      videoShortUrl: episodes.videoShortUrl,
      introText: episodes.introText,
      commentary: episodes.commentary,
      transcript: episodes.transcript,
      mostQuotedPassages: episodes.mostQuotedPassages,
      publishedAt: episodes.publishedAt,
      updatedAt: episodes.updatedAt,
      errorMessage: episodes.errorMessage,
    })
    .from(episodes)
    .where(eq(episodes.bookId, bookId))
    .orderBy(asc(episodes.episodeNumber));

  const failedAudioCount = epList.filter(
    (ep) => ep.status === "audio_error" || ep.status === "commentary_done" || ep.status === "text_ready"
  ).length;

  return NextResponse.json({ book, job, allJobs, episodes: epList, failedAudioCount });
}
