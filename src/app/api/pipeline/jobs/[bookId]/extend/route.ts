import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { books, episodes, pipelineJobs } from "../../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { inngest } from "@/lib/inngest/client";
import { eq, desc } from "drizzle-orm";

export async function POST(
  req: NextRequest,
  { params }: { params: { bookId: string } }
) {
  const { response } = await requireAdmin();
  if (response) return response;

  const bookId = parseInt(params.bookId, 10);
  if (isNaN(bookId)) {
    return NextResponse.json({ error: "Invalid bookId" }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  const { newMaxChars } = body as { newMaxChars?: number };

  if (typeof newMaxChars !== "number" || newMaxChars <= 0) {
    return NextResponse.json({ error: "newMaxChars must be a positive number" }, { status: 400 });
  }

  const [book] = await db
    .select({ id: books.id, rawText: books.rawText, status: books.status })
    .from(books)
    .where(eq(books.id, bookId))
    .limit(1);

  if (!book) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }
  if (!book.rawText) {
    return NextResponse.json({ error: "Book has no raw text — run the initial pipeline first" }, { status: 409 });
  }

  // Derive the current end offset from the most recent job's maxChars (or full text)
  const [prevJob] = await db
    .select({
      maxChars: pipelineJobs.maxChars,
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

  // Where to start the new slice
  const startOffset = prevJob?.maxChars ?? book.rawText.length;

  if (newMaxChars <= startOffset) {
    return NextResponse.json(
      { error: `newMaxChars (${newMaxChars}) must be greater than current processed length (${startOffset})` },
      { status: 400 }
    );
  }

  // Create a new pipeline job record for tracking
  const [job] = await db
    .insert(pipelineJobs)
    .values({
      bookId,
      status: "pending",
      currentStep: "extend_queued",
      stepsLog: [],
      maxChars: newMaxChars,
      llmProvider: prevJob?.llmProvider ?? "anthropic",
      llmModel: prevJob?.llmModel ?? null,
      commentaryPrompt: prevJob?.commentaryPrompt ?? null,
      customInstructions: prevJob?.customInstructions ?? null,
      skipAtmosphere: prevJob?.skipAtmosphere ?? false,
      atmosphereStyle: prevJob?.atmosphereStyle ?? null,
      commentaryVoiceId: prevJob?.commentaryVoiceId ?? null,
      hostId: prevJob?.hostId ?? null,
    })
    .returning({ id: pipelineJobs.id });

  await db
    .update(books)
    .set({ status: "processing", processingStage: "extend_queued", updatedAt: new Date() })
    .where(eq(books.id, bookId));

  try {
    await inngest.send({
      name: "pipeline/extend",
      data: { bookId, jobId: job.id, startOffset, newMaxChars },
    });
  } catch {
    await db.update(pipelineJobs).set({ status: "error", currentStep: "enqueue_failed" }).where(eq(pipelineJobs.id, job.id));
    await db.update(books).set({ status: "error", processingStage: "enqueue_failed" }).where(eq(books.id, bookId));
    return NextResponse.json({ error: "Failed to enqueue extend job" }, { status: 502 });
  }

  return NextResponse.json({ success: true, jobId: job.id, startOffset, newMaxChars }, { status: 202 });
}
