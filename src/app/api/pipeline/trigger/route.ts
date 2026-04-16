import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { books, pipelineJobs } from "../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { inngest } from "@/lib/inngest/client";
import { extractGutenbergId } from "@/lib/pipeline/gutenberg";
import { eq } from "drizzle-orm";

// Default: process first ~50K chars ≈ 2–3 chapters, ~5–8 episodes
const DEFAULT_MAX_CHARS = 50000;

export async function POST(req: NextRequest) {
  const { session, response } = await requireAdmin();
  if (response) return response;

  const body = await req.json();
  const { gutenbergUrl, maxChars, voiceId, llmProvider, textOnly, skipCommentary, customInstructions, episodeLength, multiVoice } = body;

  if (!gutenbergUrl) {
    return NextResponse.json(
      { error: "gutenbergUrl is required" },
      { status: 400 }
    );
  }

  const charLimit: number =
    typeof maxChars === "number" && maxChars > 0
      ? maxChars
      : DEFAULT_MAX_CHARS;

  let gutenbergId: string;
  try {
    gutenbergId = extractGutenbergId(gutenbergUrl);
  } catch {
    return NextResponse.json(
      { error: "Invalid Gutenberg URL or ID" },
      { status: 400 }
    );
  }

  // Check if this book is already being processed
  const existing = await db
    .select({ id: books.id, status: books.status })
    .from(books)
    .where(eq(books.gutenbergId, gutenbergId))
    .limit(1);

  if (existing.length > 0) {
    return NextResponse.json(
      {
        error: `Book with Gutenberg ID ${gutenbergId} already exists (status: ${existing[0].status})`,
        bookId: existing[0].id,
      },
      { status: 409 }
    );
  }

  // Create book record (metadata will be filled in by pipeline)
  const [book] = await db
    .insert(books)
    .values({
      slug: `gutenberg-${gutenbergId}`,
      title: `Loading… (Gutenberg #${gutenbergId})`,
      author: "Processing…",
      gutenbergUrl,
      gutenbergId,
      voiceId: typeof voiceId === "string" && voiceId.trim() ? voiceId.trim() : null,
      status: "processing",
      processingStage: "queued",
    })
    .returning({ id: books.id });

  // Create pipeline job record
  const [job] = await db
    .insert(pipelineJobs)
    .values({
      bookId: book.id,
      status: "pending",
      currentStep: "queued",
      stepsLog: [],
      maxChars: charLimit || null,
      textOnly: textOnly === true,
      skipCommentary: skipCommentary === true,
      customInstructions: typeof customInstructions === "string" && customInstructions.trim() ? customInstructions.trim() : null,
      episodeLength: ["short", "medium", "long"].includes(episodeLength) ? episodeLength : "long",
      llmProvider: typeof llmProvider === "string" && llmProvider.trim() ? llmProvider.trim() : "anthropic",
      multiVoice: multiVoice === true,
    })
    .returning({ id: pipelineJobs.id });

  // Enqueue pipeline job via Inngest (survives server restarts, auto-retries)
  try {
    await inngest.send({
      name: "pipeline/run",
      data: { bookId: book.id, jobId: job.id, maxChars: charLimit, llmProvider: typeof llmProvider === "string" && llmProvider.trim() ? llmProvider.trim() : "anthropic", textOnly: textOnly === true, skipCommentary: skipCommentary === true, customInstructions: typeof customInstructions === "string" && customInstructions.trim() ? customInstructions.trim() : undefined, episodeLength: ["short", "medium", "long"].includes(episodeLength) ? episodeLength : "long", multiVoice: multiVoice === true },
    });
  } catch {
    await db
      .update(pipelineJobs)
      .set({ status: "error", currentStep: "enqueue_failed" })
      .where(eq(pipelineJobs.id, job.id));

    await db
      .update(books)
      .set({ status: "error", processingStage: "enqueue_failed" })
      .where(eq(books.id, book.id));

    return NextResponse.json(
      { error: "Failed to enqueue pipeline job" },
      { status: 502 }
    );
  }

  return NextResponse.json({
    success: true,
    bookId: book.id,
    jobId: job.id,
    maxChars: charLimit,
    message: `Pipeline started (first ${(charLimit / 1000).toFixed(0)}K chars). Poll /api/pipeline/jobs for status.`,
  });
}
