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

  if (book.status !== "error" && book.status !== "ready" && book.status !== "text_ready" && book.status !== "processing") {
    return NextResponse.json(
      { error: "Only books in error, ready, text_ready, or stale processing state can be reprocessed" },
      { status: 409 }
    );
  }

  // For processing books, check the latest job isn't actively running/pending/paused.
  // Restarting an active pipeline would create a second concurrent job and delete live episodes.
  if (book.status === "processing") {
    const [latestJob] = await db
      .select({ id: pipelineJobs.id, status: pipelineJobs.status })
      .from(pipelineJobs)
      .where(eq(pipelineJobs.bookId, bookId))
      .orderBy(desc(pipelineJobs.createdAt))
      .limit(1);

    if (latestJob && ["running", "pending", "paused"].includes(latestJob.status)) {
      return NextResponse.json(
        { error: "Pipeline is actively running. Cancel or pause it before restarting." },
        { status: 409 }
      );
    }
  }

  // Strategy: fully-done books (ready/text_ready) delete all episodes for a clean slate;
  // error/stale-processing books delete only non-ready episodes to preserve finished audio.
  const isFullyDone = book.status === "ready" || book.status === "text_ready";

  // Reset book status
  await db
    .update(books)
    .set({ status: "processing", processingStage: "queued", updatedAt: new Date() })
    .where(eq(books.id, bookId));

  // Delete episodes based on strategy (see isFullyDone comment above)
  if (isFullyDone) {
    await db.delete(episodes).where(eq(episodes.bookId, bookId));
  } else {
    await db
      .delete(episodes)
      .where(and(eq(episodes.bookId, bookId), ne(episodes.status, "ready")));
  }

  // Look up all config from the most recent job for this book so retries use the same settings
  const [prevJob] = await db
    .select({
      maxChars: pipelineJobs.maxChars,
      textOnly: pipelineJobs.textOnly,
      skipCommentary: pipelineJobs.skipCommentary,
      multiVoice: pipelineJobs.multiVoice,
      episodeLength: pipelineJobs.episodeLength,
      llmProvider: pipelineJobs.llmProvider,
      llmModel: pipelineJobs.llmModel,
      commentaryPrompt: pipelineJobs.commentaryPrompt,
      customInstructions: pipelineJobs.customInstructions,
      skipAtmosphere: pipelineJobs.skipAtmosphere,
      atmosphereStyle: pipelineJobs.atmosphereStyle,
      commentaryVoiceId: pipelineJobs.commentaryVoiceId,
      hostId: pipelineJobs.hostId,
    })
    .from(pipelineJobs)
    .where(eq(pipelineJobs.bookId, bookId))
    .orderBy(desc(pipelineJobs.createdAt))
    .limit(1);

  const maxChars = prevJob?.maxChars ?? null;
  const textOnly = prevJob?.textOnly ?? false;
  const skipCommentary = prevJob?.skipCommentary ?? false;
  const multiVoice = prevJob?.multiVoice ?? false;
  const episodeLength = prevJob?.episodeLength ?? "long";
  const llmProvider = prevJob?.llmProvider ?? "anthropic";
  const llmModel = prevJob?.llmModel ?? null;
  const commentaryPrompt = prevJob?.commentaryPrompt ?? null;
  const customInstructions = prevJob?.customInstructions ?? null;
  const skipAtmosphere = prevJob?.skipAtmosphere ?? false;
  const atmosphereStyle = prevJob?.atmosphereStyle ?? null;
  const commentaryVoiceId = prevJob?.commentaryVoiceId ?? null;
  const hostId = prevJob?.hostId ?? null;

  // Create a new job record for this retry
  const [job] = await db
    .insert(pipelineJobs)
    .values({
      bookId,
      status: "pending",
      currentStep: "queued",
      stepsLog: [],
      maxChars,
      textOnly,
      skipCommentary,
      multiVoice,
      episodeLength,
      llmProvider,
      llmModel,
      commentaryPrompt,
      customInstructions,
      skipAtmosphere,
      atmosphereStyle,
      commentaryVoiceId,
      hostId,
    })
    .returning({ id: pipelineJobs.id });

  try {
    await inngest.send({
      name: "pipeline/run",
      data: {
        bookId,
        jobId: job.id,
        ...(maxChars ? { maxChars } : {}),
        textOnly,
        skipCommentary,
        multiVoice,
        episodeLength,
        llmProvider,
        ...(llmModel ? { llmModel } : {}),
        ...(commentaryPrompt ? { commentaryPrompt } : {}),
        ...(customInstructions ? { customInstructions } : {}),
        ...(skipAtmosphere ? { skipAtmosphere: true } : {}),
        ...(atmosphereStyle ? { atmosphereStyle } : {}),
        ...(commentaryVoiceId ? { commentaryVoiceId } : {}),
        ...(hostId ? { hostId } : {}),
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
