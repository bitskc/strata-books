import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { books, pipelineJobs, episodes } from "../../../../../../shared/schema";
import { getSession } from "@/lib/auth";
import { eq, asc } from "drizzle-orm";

export async function GET(
  _req: NextRequest,
  { params }: { params: { bookId: string } }
) {
  const session = await getSession();
  if (!session?.isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const bookId = parseInt(params.bookId, 10);
  if (isNaN(bookId)) {
    return NextResponse.json({ error: "Invalid bookId" }, { status: 400 });
  }

  const [book] = await db
    .select()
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
    .orderBy(asc(pipelineJobs.createdAt))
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
    })
    .from(episodes)
    .where(eq(episodes.bookId, bookId))
    .orderBy(asc(episodes.episodeNumber));

  return NextResponse.json({ book, job, episodes: epList });
}
