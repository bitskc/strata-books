import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { books, hosts, pipelineJobs } from "../../../../../shared/schema";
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
  const { gutenbergUrl, maxChars, voiceId, llmProvider, llmModel, textOnly, skipCommentary, customInstructions, episodeLength, multiVoice, commentaryPrompt, skipAtmosphere, atmosphereStyle, commentaryVoiceId, hostId } = body;

  if (!gutenbergUrl) {
    return NextResponse.json(
      { error: "gutenbergUrl is required" },
      { status: 400 }
    );
  }

  if (typeof maxChars === "number" && (!Number.isFinite(maxChars) || maxChars < 0)) {
    return NextResponse.json(
      { error: "maxChars must be a non-negative number" },
      { status: 400 }
    );
  }

  // maxChars=0 means "full book"; omitted maxChars keeps the default 50K.
  const charLimit: number | null =
    typeof maxChars === "number"
      ? (maxChars > 0 ? Math.floor(maxChars) : null)
      : DEFAULT_MAX_CHARS;

  const skipAtmosphereFlag = skipAtmosphere === true;
  const normalizedAtmosphereStyle =
    skipAtmosphereFlag
      ? null
      : (typeof atmosphereStyle === "string" && atmosphereStyle.trim() ? atmosphereStyle.trim() : null);

  const parsedHostId =
    typeof hostId === "number" && Number.isInteger(hostId) && hostId > 0
      ? hostId
      : null;

  if (hostId !== undefined && hostId !== null && parsedHostId === null) {
    return NextResponse.json(
      { error: "hostId must be a positive integer" },
      { status: 400 }
    );
  }

  if (parsedHostId !== null) {
    const [host] = await db
      .select({ id: hosts.id })
      .from(hosts)
      .where(eq(hosts.id, parsedHostId))
      .limit(1);
    if (!host) {
      return NextResponse.json(
        { error: "Selected host was not found" },
        { status: 404 }
      );
    }
  }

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

  // Fetch metadata from Gutendex API to get real title/author before creating record
  let bookTitle = `Gutenberg #${gutenbergId}`;
  let bookAuthor = "Unknown";
  try {
    const metaRes = await fetch(`https://gutendex.com/books/${gutenbergId}/`, {
      signal: AbortSignal.timeout(8000),
    });
    if (metaRes.ok) {
      const meta = await metaRes.json();
      if (meta.title) bookTitle = meta.title;
      if (meta.authors?.length > 0) {
        bookAuthor = meta.authors.map((a: { name: string }) => a.name).join(", ");
      }
    }
  } catch {
    // Non-critical — fall back to placeholder; pipeline will update later
  }

  // Create book record
  const [book] = await db
    .insert(books)
    .values({
      slug: `gutenberg-${gutenbergId}`,
      title: bookTitle,
      author: bookAuthor,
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
      maxChars: charLimit,
      textOnly: textOnly === true,
      skipCommentary: skipCommentary === true,
      customInstructions: typeof customInstructions === "string" && customInstructions.trim() ? customInstructions.trim() : null,
      episodeLength: ["short", "medium", "long"].includes(episodeLength) ? episodeLength : "long",
      llmProvider: typeof llmProvider === "string" && llmProvider.trim() ? llmProvider.trim() : "anthropic",
      llmModel: typeof llmModel === "string" && llmModel.trim() ? llmModel.trim() : null,
      commentaryPrompt: typeof commentaryPrompt === "string" && commentaryPrompt.trim() ? commentaryPrompt.trim() : null,
      multiVoice: multiVoice === true,
      skipAtmosphere: skipAtmosphereFlag,
      atmosphereStyle: normalizedAtmosphereStyle,
      commentaryVoiceId: typeof commentaryVoiceId === "string" && commentaryVoiceId.trim() ? commentaryVoiceId.trim() : null,
      hostId: parsedHostId,
    })
    .returning({ id: pipelineJobs.id });

  // Enqueue pipeline job via Inngest (survives server restarts, auto-retries)
  try {
    await inngest.send({
      name: "pipeline/run",
      data: { bookId: book.id, jobId: job.id, ...(charLimit !== null ? { maxChars: charLimit } : {}), llmProvider: typeof llmProvider === "string" && llmProvider.trim() ? llmProvider.trim() : "anthropic", llmModel: typeof llmModel === "string" && llmModel.trim() ? llmModel.trim() : undefined, textOnly: textOnly === true, skipCommentary: skipCommentary === true, customInstructions: typeof customInstructions === "string" && customInstructions.trim() ? customInstructions.trim() : undefined, commentaryPrompt: typeof commentaryPrompt === "string" && commentaryPrompt.trim() ? commentaryPrompt.trim() : undefined, episodeLength: ["short", "medium", "long"].includes(episodeLength) ? episodeLength : "long", multiVoice: multiVoice === true, skipAtmosphere: skipAtmosphereFlag, atmosphereStyle: normalizedAtmosphereStyle ?? undefined, commentaryVoiceId: typeof commentaryVoiceId === "string" && commentaryVoiceId.trim() ? commentaryVoiceId.trim() : undefined, hostId: parsedHostId ?? undefined },
    });
  } catch (err) {
    const errorDetail = err instanceof Error ? err.message : String(err);
    console.error("[Pipeline] Failed to enqueue:", errorDetail);

    await db
      .update(pipelineJobs)
      .set({ status: "error", currentStep: "enqueue_failed", errorMessage: `Failed to enqueue: ${errorDetail}` })
      .where(eq(pipelineJobs.id, job.id));

    await db
      .update(books)
      .set({ status: "error", processingStage: "enqueue_failed" })
      .where(eq(books.id, book.id));

    return NextResponse.json(
      { error: `Failed to enqueue pipeline job: ${errorDetail}` },
      { status: 502 }
    );
  }

  return NextResponse.json({
    success: true,
    bookId: book.id,
    jobId: job.id,
    maxChars: charLimit,
    message: charLimit !== null
      ? `Pipeline started (first ${(charLimit / 1000).toFixed(0)}K chars). Poll /api/pipeline/jobs for status.`
      : "Pipeline started (full book). Poll /api/pipeline/jobs for status.",
  });
}
