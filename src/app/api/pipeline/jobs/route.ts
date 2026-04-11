import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { books, pipelineJobs, episodes } from "../../../../../shared/schema";
import { getSession } from "@/lib/auth";
import { eq, desc } from "drizzle-orm";

export async function GET() {
  const session = await getSession();
  if (!session?.isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const jobs = await db
    .select({
      jobId: pipelineJobs.id,
      bookId: books.id,
      bookTitle: books.title,
      bookAuthor: books.author,
      bookStatus: books.status,
      processingStage: books.processingStage,
      gutenbergUrl: books.gutenbergUrl,
      jobStatus: pipelineJobs.status,
      currentStep: pipelineJobs.currentStep,
      totalEpisodes: pipelineJobs.totalEpisodes,
      episodesDone: pipelineJobs.episodesDone,
      errorMessage: pipelineJobs.errorMessage,
      startedAt: pipelineJobs.startedAt,
      completedAt: pipelineJobs.completedAt,
      createdAt: pipelineJobs.createdAt,
    })
    .from(pipelineJobs)
    .innerJoin(books, eq(pipelineJobs.bookId, books.id))
    .orderBy(desc(pipelineJobs.createdAt));

  return NextResponse.json({ jobs });
}
