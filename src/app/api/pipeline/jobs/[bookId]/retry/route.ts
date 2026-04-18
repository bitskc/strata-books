import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { books, episodes, pipelineJobs } from "../../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { inngest } from "@/lib/inngest/client";
import { eq, and, ne, desc } from "drizzle-orm";

export async function POST(
  _req: NextRequest,
  { params }: { params: { bookId: string } }
) {
  const { response } = await requireAdmin();
  if (response) return response;

  const bookId = parseInt(params.bookId, 10);
  if (isNaN(bookId)) {
    return NextResponse.json({ error: "Invalid bookId" }, { status: 400 });
  }

  const [book] = await db
    .select({ id: books.id, status: books.status, gutenbergUrl: books.gutenbergUrl })
    .from(books)
    .where(eq(books.id, bookId))
    .limit(1);

  if (!book) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }

  if (book.status !== "error" && book.status !== "ready" && book.status !== "text_ready") {
    return NextResponse.json(
      { error: "Only books in error, ready, or text_ready state can be reprocessed" },
      { status: 409 }
    );
  }

  // Reset book status to processing
  await db
    .update(books)
    .set({ status: "processing", processingStage: "queued", updatedAt: new Date() })
    .where(eq(books.id, bookId));

  // Delete all non-ready episodes so the pipeline can re-insert them without hitting the unique
  // (bookId, episodeNumber) constraint on insert-episodes
  await db
    .delete(episodes)
    .where(and(eq(episodes.bookId, bookId), ne(episodes.status, "ready")));

  // Look up all config from the most recent job for this book so retries use the same settings
  const [prevJob] = await db
    .select({
      maxChars: pipelineJobs.maxChars,
      llmProvider: pipelineJobs.llmProvider,
      llmModel: pipelineJobs.llmModel,
      commentaryPrompt: pipelineJobs.commentaryPrompt,
      customInstructions: pipelineJobs.customInstructions,
    })
    .from(pipelineJobs)
    .where(eq(pipelineJobs.bookId, bookId))
    .orderBy(desc(pipelineJobs.createdAt))
    .limit(1);

  const maxChars = prevJob?.maxChars ?? null;
  const llmProvider = prevJob?.llmProvider ?? "anthropic";
  const llmModel = prevJob?.llmModel ?? null;
  const commentaryPrompt = prevJob?.commentaryPrompt ?? null;
  const customInstructions = prevJob?.customInstructions ?? null;

  // Create a new job record for this retry
  const [job] = await db
    .insert(pipelineJobs)
    .values({
      bookId,
      status: "pending",
      currentStep: "queued",
      stepsLog: [],
      maxChars,
      llmProvider,
      llmModel,
      commentaryPrompt,
      customInstructions,
    })
    .returning({ id: pipelineJobs.id });

  try {
    await inngest.send({
      name: "pipeline/run",
      data: {
        bookId,
        jobId: job.id,
        ...(maxChars ? { maxChars } : {}),
        llmProvider,
        ...(llmModel ? { llmModel } : {}),
        ...(commentaryPrompt ? { commentaryPrompt } : {}),
        ...(customInstructions ? { customInstructions } : {}),
      },
    });
  } catch {
    await db
      .update(pipelineJobs)
      .set({ status: "error", currentStep: "enqueue_failed" })
      .where(eq(pipelineJobs.id, job.id));
    await db
      .update(books)
      .set({ status: "error", processingStage: "enqueue_failed" })
      .where(eq(books.id, bookId));

    return NextResponse.json({ error: "Failed to enqueue retry job" }, { status: 502 });
  }

  return NextResponse.json({ success: true, jobId: job.id });
}
