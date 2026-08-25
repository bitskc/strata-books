import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { books, pipelineJobs, hosts } from "../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { inngest } from "@/lib/inngest/client";
import { extractGutenbergId } from "@/lib/pipeline/gutenberg";
import { eq } from "drizzle-orm";

const VALID_LLM_PROVIDERS = ["anthropic", "gemini", "groq", "openrouter"] as const;
const VALID_EPISODE_LENGTHS = ["short", "medium", "long"] as const;
const MAX_TEXT_FIELD_LENGTH = 50000;

// Default: process first ~50K chars ≈ 2–3 chapters, ~5–8 episodes
const DEFAULT_MAX_CHARS = 50000;

export async function POST(req: NextRequest) {
  const { session, response } = await requireAdmin();
  if (response) return response;

  const body = await req.json();
  const { gutenbergUrl, maxChars, voiceId, llmProvider, llmModel, textOnly, skipCommentary, customInstructions, episodeLength, multiVoice, commentaryPrompt, skipAtmosphere, atmosphereStyle, commentaryVoiceId, hostId, audiobookMode, audiobookIntroText } = body;

  if (!gutenbergUrl) {
    return NextResponse.json(
      { error: "gutenbergUrl is required" },
      { status: 400 }
    );
  }

  // C3: Validate llmProvider against whitelist
  const validatedProvider = typeof llmProvider === "string" && (VALID_LLM_PROVIDERS as readonly string[]).includes(llmProvider.trim())
    ? llmProvider.trim() as typeof VALID_LLM_PROVIDERS[number]
    : "anthropic";

  // M7: Case-insensitive episodeLength validation
  const normalizedEpisodeLength = typeof episodeLength === "string"
    ? (VALID_EPISODE_LENGTHS as readonly string[]).includes(episodeLength.toLowerCase()) ? episodeLength.toLowerCase() : "long"
    : "long";

  // M8: Validate text field lengths
  if (typeof customInstructions === "string" && customInstructions.length > MAX_TEXT_FIELD_LENGTH) {
    return NextResponse.json({ error: `customInstructions exceeds ${MAX_TEXT_FIELD_LENGTH} chars` }, { status: 400 });
  }
  if (typeof commentaryPrompt === "string" && commentaryPrompt.length > MAX_TEXT_FIELD_LENGTH) {
    return NextResponse.json({ error: `commentaryPrompt exceeds ${MAX_TEXT_FIELD_LENGTH} chars` }, { status: 400 });
  }

  // H3: Verify hostId references a valid host
  if (typeof hostId === "number" && Number.isInteger(hostId)) {
    const [hostRow] = await db.select({ id: hosts.id }).from(hosts).where(eq(hosts.id, hostId)).limit(1);
    if (!hostRow) {
      return NextResponse.json({ error: `Host ID ${hostId} not found` }, { status: 400 });
    }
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

  // C2: Atomic upsert — insert only if gutenbergId doesn't already exist.
  // onConflictDoNothing avoids race conditions from concurrent requests.
  const insertResult = await db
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
    .onConflictDoNothing({ target: books.slug })
    .returning({ id: books.id });

  if (insertResult.length === 0) {
    // Book already exists — return conflict
    const [existing] = await db
      .select({ id: books.id, status: books.status })
      .from(books)
      .where(eq(books.gutenbergId, gutenbergId))
      .limit(1);
    return NextResponse.json(
      {
        error: `Book with Gutenberg ID ${gutenbergId} already exists (status: ${existing?.status ?? "unknown"})`,
        bookId: existing?.id,
      },
      { status: 409 }
    );
  }

  const [book] = insertResult;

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
      episodeLength: normalizedEpisodeLength,
      llmProvider: validatedProvider,
      llmModel: typeof llmModel === "string" && llmModel.trim() ? llmModel.trim() : null,
      commentaryPrompt: typeof commentaryPrompt === "string" && commentaryPrompt.trim() ? commentaryPrompt.trim() : null,
      multiVoice: multiVoice === true,
      skipAtmosphere: skipAtmosphere === true,
      atmosphereStyle: typeof atmosphereStyle === "string" && atmosphereStyle.trim() ? atmosphereStyle.trim() : null,
      commentaryVoiceId: typeof commentaryVoiceId === "string" && commentaryVoiceId.trim() ? commentaryVoiceId.trim() : null,
      hostId: typeof hostId === "number" && Number.isInteger(hostId) ? hostId : null,
      audiobookMode: audiobookMode === true,
      audiobookIntroText: typeof audiobookIntroText === "string" && audiobookIntroText.trim() ? audiobookIntroText.trim() : null,
    })
    .returning({ id: pipelineJobs.id });

  // Enqueue pipeline job via Inngest (survives server restarts, auto-retries)
  try {
    await inngest.send({
      name: "pipeline/run",
      data: { bookId: book.id, jobId: job.id, maxChars: charLimit, llmProvider: validatedProvider, llmModel: typeof llmModel === "string" && llmModel.trim() ? llmModel.trim() : undefined, textOnly: textOnly === true, skipCommentary: skipCommentary === true, customInstructions: typeof customInstructions === "string" && customInstructions.trim() ? customInstructions.trim() : undefined, commentaryPrompt: typeof commentaryPrompt === "string" && commentaryPrompt.trim() ? commentaryPrompt.trim() : undefined, episodeLength: normalizedEpisodeLength, multiVoice: multiVoice === true, skipAtmosphere: skipAtmosphere === true, atmosphereStyle: typeof atmosphereStyle === "string" && atmosphereStyle.trim() ? atmosphereStyle.trim() : undefined, commentaryVoiceId: typeof commentaryVoiceId === "string" && commentaryVoiceId.trim() ? commentaryVoiceId.trim() : undefined, hostId: typeof hostId === "number" && Number.isInteger(hostId) ? hostId : undefined, audiobookMode: audiobookMode === true, audiobookIntroText: typeof audiobookIntroText === "string" && audiobookIntroText.trim() ? audiobookIntroText.trim() : undefined },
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
    message: `Pipeline started (first ${(charLimit / 1000).toFixed(0)}K chars). Poll /api/pipeline/jobs for status.`,
  });
}
