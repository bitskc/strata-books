import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { books, pipelineJobs, episodes } from "../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { eq, desc } from "drizzle-orm";

const MAX_LIMIT = 200;
const DEFAULT_LIMIT = 50;

export async function GET(req: NextRequest) {
  const { session, response } = await requireAdmin();
  if (response) return response;

  const url = new URL(req.url);
  const limit = Math.min(MAX_LIMIT, Number(url.searchParams.get("limit") ?? DEFAULT_LIMIT));
  const offset = Math.max(0, Number(url.searchParams.get("offset") ?? 0));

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
      llmProvider: pipelineJobs.llmProvider,
      llmModel: pipelineJobs.llmModel,
      customInstructions: pipelineJobs.customInstructions,
      commentaryPrompt: pipelineJobs.commentaryPrompt,
      startedAt: pipelineJobs.startedAt,
      completedAt: pipelineJobs.completedAt,
      updatedAt: pipelineJobs.updatedAt,
      createdAt: pipelineJobs.createdAt,
    })
    .from(pipelineJobs)
    .innerJoin(books, eq(pipelineJobs.bookId, books.id))
    .orderBy(desc(pipelineJobs.createdAt))
    .limit(limit)
    .offset(offset);

  return NextResponse.json({ jobs, limit, offset });
}
