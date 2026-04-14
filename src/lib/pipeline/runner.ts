/**
 * Pipeline runner — orchestrates the full content pipeline:
 * 1. Gutenberg ingest
 * 2. Claude segmentation + tagging
 * 3. Claude commentary
 * 4. Claude abridgments
 * 5. ElevenLabs narration
 * 6. ElevenLabs atmosphere SFX
 * 7. FFmpeg audio mix assembly
 * 8. DB updates
 */

import { db } from "@/lib/db";
import { books, episodes, pipelineJobs } from "../../../shared/schema";
import { eq } from "drizzle-orm";
import { ingestGutenbergBook } from "./gutenberg";
import { segmentBook, generateCommentary, generateAbridgments } from "./claude";
import {
  generateEpisodeNarration,
  generateEpisodeAtmosphere,
} from "./elevenlabs";
import { mixEpisodeAudio, getAudioDuration } from "./audio";

export interface StepLog {
  step: string;
  status: "ok" | "error" | "skip";
  message?: string;
  ts: string;
}

async function updateJob(
  jobId: number,
  patch: Partial<{
    status: "pending" | "running" | "done" | "error";
    currentStep: string;
    stepsLog: StepLog[];
    totalEpisodes: number;
    episodesDone: number;
    errorMessage: string;
    startedAt: Date;
    completedAt: Date;
  }>
) {
  await db
    .update(pipelineJobs)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(pipelineJobs.id, jobId));
}

async function updateBook(
  bookId: number,
  patch: Partial<typeof books.$inferInsert>
) {
  await db
    .update(books)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(books.id, bookId));
}

function log(logs: StepLog[], step: string, status: StepLog["status"], message?: string): StepLog[] {
  const entry: StepLog = { step, status, message, ts: new Date().toISOString() };
  console.log(`[Pipeline] ${step}: ${status}${message ? " — " + message : ""}`);
  return [...logs, entry];
}

export interface PipelineOptions {
  /** Max characters of book text to process. Defaults to full book. */
  maxChars?: number;
}

/**
 * Run the full pipeline for a book.
 * This is meant to be called fire-and-forget (not awaited by the HTTP handler).
 */
export async function runPipeline(
  bookId: number,
  jobId: number,
  options: PipelineOptions = {}
): Promise<void> {
  let stepsLog: StepLog[] = [];

  try {
    await updateJob(jobId, {
      status: "running",
      currentStep: "ingest",
      startedAt: new Date(),
    });

    // ── Step 1: Fetch book record ─────────────────────────────────────
    const [book] = await db
      .select()
      .from(books)
      .where(eq(books.id, bookId))
      .limit(1);

    if (!book || !book.gutenbergUrl) {
      throw new Error("Book or Gutenberg URL not found");
    }

    // ── Step 2: Gutenberg ingest ──────────────────────────────────────
    stepsLog = log(stepsLog, "ingest", "ok", `Fetching ${book.gutenbergUrl}`);
    await updateJob(jobId, { currentStep: "ingest", stepsLog });

    let gutenbergMeta;
    try {
      gutenbergMeta = await ingestGutenbergBook(book.gutenbergUrl);
    } catch (err: unknown) {
      throw new Error(`Gutenberg ingest failed: ${(err as Error).message}`);
    }

    await updateBook(bookId, {
      rawText: gutenbergMeta.cleanText,
      title: gutenbergMeta.title,
      author: gutenbergMeta.author,
      processingStage: "segmentation",
    });

    // Apply character limit if specified
    const { maxChars } = options;
    const textToProcess =
      maxChars && maxChars < gutenbergMeta.cleanText.length
        ? gutenbergMeta.cleanText.slice(0, maxChars)
        : gutenbergMeta.cleanText;

    const charNote = maxChars
      ? `Using first ${(textToProcess.length / 1000).toFixed(0)}K of ${(gutenbergMeta.cleanText.length / 1000).toFixed(0)}K chars`
      : `${(gutenbergMeta.cleanText.length / 1000).toFixed(0)}K chars (full book)`;

    stepsLog = log(stepsLog, "ingest", "ok", charNote);

    // ── Step 3: Claude segmentation ───────────────────────────────────
    await updateJob(jobId, { currentStep: "segmentation", stepsLog });
    await updateBook(bookId, { processingStage: "segmentation" });

    let segments;
    try {
      segments = await segmentBook(
        textToProcess,
        gutenbergMeta.title,
        gutenbergMeta.author
      );
    } catch (err: unknown) {
      throw new Error(`Segmentation failed: ${(err as Error).message}`);
    }

    stepsLog = log(
      stepsLog,
      "segmentation",
      "ok",
      `Created ${segments.length} episodes`
    );

    await updateJob(jobId, {
      totalEpisodes: segments.length,
      currentStep: "commentary",
      stepsLog,
    });
    await updateBook(bookId, {
      totalEpisodes: segments.length,
      processingStage: "commentary",
    });

    // ── Step 4: Insert episode records ────────────────────────────────
    const insertedEpisodes: Array<{ id: number; episodeNumber: number }> = [];

    for (const seg of segments) {
      const slug = `episode-${seg.episodeNumber}`;
      const [ep] = await db
        .insert(episodes)
        .values({
          bookId,
          slug,
          title: seg.title,
          episodeNumber: seg.episodeNumber,
          chapterRef: seg.chapterRef,
          transcript: seg.transcript,
          sceneMood: seg.sceneMood,
          atmospherePrompt: seg.atmospherePrompt,
          segmentType: seg.segmentType,
          mustRead: seg.mustRead,
          characters: seg.characters.join(", "),
          mostQuotedPassages: seg.mostQuotedPassages.join("\n---\n"),
          status: "pending",
        })
        .returning({ id: episodes.id, episodeNumber: episodes.episodeNumber });

      insertedEpisodes.push(ep);
    }

    // ── Step 5: Commentary + Abridgments per episode ──────────────────
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const { id: episodeId } = insertedEpisodes[i];

      await updateJob(jobId, {
        currentStep: `commentary:${i + 1}/${segments.length}`,
        stepsLog,
        episodesDone: i,
      });

      // Commentary
      let commentary = "";
      try {
        commentary = await generateCommentary(seg, book.title, book.author);
        stepsLog = log(stepsLog, `commentary:ep${i + 1}`, "ok");
      } catch (err: unknown) {
        stepsLog = log(stepsLog, `commentary:ep${i + 1}`, "error", (err as Error).message);
      }

      // Abridgments
      let abridgments = { standard: "", essentials: "", highlights: "" };
      try {
        abridgments = await generateAbridgments(seg);
        stepsLog = log(stepsLog, `abridgment:ep${i + 1}`, "ok");
      } catch (err: unknown) {
        stepsLog = log(stepsLog, `abridgment:ep${i + 1}`, "error", (err as Error).message);
      }

      await db
        .update(episodes)
        .set({
          commentary,
          transcriptStandard: abridgments.standard,
          transcriptEssentials: abridgments.essentials,
          transcriptHighlights: abridgments.highlights,
          status: "commentary_done",
          updatedAt: new Date(),
        })
        .where(eq(episodes.id, episodeId));
    }

    await updateBook(bookId, { processingStage: "audio_generation" });

    // ── Step 6 & 7: ElevenLabs narration + SFX ───────────────────────
    if (!process.env.ELEVENLABS_API_KEY) {
      stepsLog = log(
        stepsLog,
        "audio",
        "skip",
        "ELEVENLABS_API_KEY not set — skipping audio generation"
      );
    } else {
      for (let i = 0; i < insertedEpisodes.length; i++) {
        const { id: episodeId } = insertedEpisodes[i];
        const seg = segments[i];

        await updateJob(jobId, {
          currentStep: `audio:${i + 1}/${segments.length}`,
          stepsLog,
          episodesDone: i,
        });

        let narrationUrl: string | null = null;
        let atmosphereUrl: string | null = null;
        let audioUrlFull: string | null = null;

        try {
          const result = await generateEpisodeNarration(
            seg.transcript,
            (await db
              .select({ commentary: episodes.commentary })
              .from(episodes)
              .where(eq(episodes.id, episodeId))
              .limit(1))[0]?.commentary || "",
            bookId,
            episodeId
          );
          narrationUrl = result.narrationUrl;
          stepsLog = log(stepsLog, `narration:ep${i + 1}`, "ok");
        } catch (err: unknown) {
          stepsLog = log(stepsLog, `narration:ep${i + 1}`, "error", (err as Error).message);
        }

        try {
          const result = await generateEpisodeAtmosphere(
            seg.atmospherePrompt,
            bookId,
            episodeId
          );
          atmosphereUrl = result.atmosphereUrl;
          stepsLog = log(stepsLog, `atmosphere:ep${i + 1}`, "ok");
        } catch (err: unknown) {
          stepsLog = log(stepsLog, `atmosphere:ep${i + 1}`, "error", (err as Error).message);
        }

        // ── Step 8: FFmpeg audio mix ────────────────────────────────
        if (narrationUrl && atmosphereUrl) {
          try {
            audioUrlFull = await mixEpisodeAudio(
              narrationUrl,
              atmosphereUrl,
              bookId,
              episodeId
            );
            stepsLog = log(stepsLog, `mix:ep${i + 1}`, "ok");
          } catch (err: unknown) {
            stepsLog = log(stepsLog, `mix:ep${i + 1}`, "error", (err as Error).message);
          }
        }

        // Get duration from the mixed file if available
        let durationSeconds: number | null = null;
        if (audioUrlFull) {
          try {
            durationSeconds = await getAudioDuration(audioUrlFull);
          } catch {
            // Non-fatal
          }
        }

        await db
          .update(episodes)
          .set({
            audioUrlNarration: narrationUrl,
            audioUrlAtmosphere: atmosphereUrl,
            audioUrlFull: audioUrlFull,
            durationSeconds,
            status: audioUrlFull ? "ready" : "audio_error",
            publishedAt: audioUrlFull ? new Date() : null,
            updatedAt: new Date(),
          })
          .where(eq(episodes.id, episodeId));
      }
    }

    // ── Mark done ─────────────────────────────────────────────────────
    stepsLog = log(stepsLog, "pipeline", "ok", "All steps complete");
    await updateJob(jobId, {
      status: "done",
      currentStep: "complete",
      episodesDone: segments.length,
      stepsLog,
      completedAt: new Date(),
    });
    await updateBook(bookId, { status: "ready", processingStage: "complete" });

    console.log(`[Pipeline] Book ${bookId} pipeline complete.`);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    stepsLog = log(stepsLog, "pipeline", "error", message);
    await updateJob(jobId, {
      status: "error",
      errorMessage: message,
      stepsLog,
      completedAt: new Date(),
    });
    await updateBook(bookId, { status: "error" });
    console.error(`[Pipeline] Book ${bookId} pipeline failed:`, message);
  }
}
