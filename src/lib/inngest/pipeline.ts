import { inngest } from "@/lib/inngest/client";
import { db } from "@/lib/db";
import { books, episodes, pipelineJobs, characterVoices, hosts } from "../../../shared/schema";
import { eq, ne, and, max, desc } from "drizzle-orm";
import { ingestGutenbergBook } from "@/lib/pipeline/gutenberg";
import { segmentBook, generateCommentary, generateAbridgments, annotateTranscriptSpeakers, generateEpisodeIntro, cleanGutenbergText, splitIntoChapters, snapToNaturalBoundary, type LLMConfig, type EpisodeLength, type EpisodeSegment } from "@/lib/pipeline/claude";
import { generateEpisodeYouTubeVideo, generateBookYouTubeVideo } from "@/lib/pipeline/video";
import {
  generateEpisodeNarration,
  generateEpisodeAtmosphere,
  type HostVoiceSettings,
  type HostRecord,
} from "@/lib/pipeline/elevenlabs";
import { mixEpisodeAudio, getAudioDuration } from "@/lib/pipeline/audio";
import { getSetting } from "@/lib/settings";
import { buildImagePrompt, generateEpisodeImage } from "@/lib/pipeline/imagen";
import type { StepLog } from "@/lib/pipeline/types";

// ---------------------------------------------------------------------------
// Helpers (mirrors runner.ts helpers)
// ---------------------------------------------------------------------------

async function updateJob(
  jobId: number,
  patch: Partial<{
    status: "pending" | "running" | "paused" | "done" | "error";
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

function log(
  logs: StepLog[],
  step: string,
  status: StepLog["status"],
  message?: string
): StepLog[] {
  const entry: StepLog = { step, status, message, ts: new Date().toISOString() };
  console.log(`[Pipeline] ${step}: ${status}${message ? " — " + message : ""}`);
  return [...logs, entry];
}

class JobCancelledError extends Error {
  constructor() {
    super("Cancelled by admin");
    this.name = "JobCancelledError";
  }
}

async function assertJobNotCancelled(jobId: number) {
  const [job] = await db
    .select({ status: pipelineJobs.status, currentStep: pipelineJobs.currentStep })
    .from(pipelineJobs)
    .where(eq(pipelineJobs.id, jobId))
    .limit(1);

  if (!job) throw new Error(`Pipeline job ${jobId} not found`);
  if (job.currentStep === "cancelled") {
    throw new JobCancelledError();
  }
}

// ---------------------------------------------------------------------------
// Inngest function
// ---------------------------------------------------------------------------

export const pipelineRun = inngest.createFunction(
  {
    id: "pipeline-run",
    triggers: [{ event: "pipeline/run" }],
    retries: 2,
    // Allow up to 2 hours for a full book
    timeouts: { finish: "2h" },
    onFailure: async ({ event, error }: any) => {
      // Inngest wraps the original event inside event.data.event
      const originalData = event.data?.event?.data ?? event.data;
      const { bookId, jobId } = originalData as { bookId: number; jobId: number };
      const message =
        error instanceof Error ? error.message : String(error ?? "Unknown failure");

      console.error(`[Pipeline onFailure] bookId=${bookId} jobId=${jobId}: ${message}`);

      if (!bookId || !jobId) {
        console.error("[Pipeline onFailure] Could not extract bookId/jobId from failure event", JSON.stringify(event.data));
        return;
      }

      await Promise.all([
        db
          .update(pipelineJobs)
          .set({
            status: "error",
            errorMessage: message,
            completedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(pipelineJobs.id, jobId)),
        db
          .update(books)
          .set({ status: "error", updatedAt: new Date() })
          .where(eq(books.id, bookId)),
        // Mark any partial episodes as error so they don't appear as playable
        db
          .update(episodes)
          .set({ status: "error", updatedAt: new Date() })
          .where(and(eq(episodes.bookId, bookId), ne(episodes.status, "ready"))),
      ]);
    },
  },
  async ({ event, step }: any) => {
    const { bookId, jobId, maxChars, llmProvider, llmModel, textOnly, skipCommentary, skipAtmosphere, atmosphereStyle, customInstructions, commentaryPrompt, episodeLength, multiVoice, commentaryVoiceId, hostId, audiobookMode, audiobookIntroText } = event.data as {
      bookId: number;
      jobId: number;
      maxChars?: number;
      llmProvider?: string;
      llmModel?: string;
      textOnly?: boolean;
      skipCommentary?: boolean;
      skipAtmosphere?: boolean;
      atmosphereStyle?: string;
      customInstructions?: string;
      commentaryPrompt?: string;
      episodeLength?: EpisodeLength;
      multiVoice?: boolean;
      commentaryVoiceId?: string;
      hostId?: number;
      audiobookMode?: boolean;
      audiobookIntroText?: string;
    };

    const [jobConfig] = await db
      .select({
        llmProvider: pipelineJobs.llmProvider,
        llmModel: pipelineJobs.llmModel,
        commentaryPrompt: pipelineJobs.commentaryPrompt,
        skipAtmosphere: pipelineJobs.skipAtmosphere,
        atmosphereStyle: pipelineJobs.atmosphereStyle,
        commentaryVoiceId: pipelineJobs.commentaryVoiceId,
        hostId: pipelineJobs.hostId,
        audiobookMode: pipelineJobs.audiobookMode,
        audiobookIntroText: pipelineJobs.audiobookIntroText,
      })
      .from(pipelineJobs)
      .where(eq(pipelineJobs.id, jobId))
      .limit(1);

    const effectiveLlmProvider =
      (llmProvider as LLMConfig["provider"] | undefined) ||
      (jobConfig?.llmProvider as LLMConfig["provider"] | undefined) ||
      "anthropic";
    const effectiveLlmModel = llmModel || jobConfig?.llmModel || undefined;
    const effectiveCommentaryPrompt = commentaryPrompt || jobConfig?.commentaryPrompt || undefined;
    const effectiveSkipAtmosphere = skipAtmosphere ?? jobConfig?.skipAtmosphere ?? false;
    const effectiveAtmosphereStyle = atmosphereStyle || jobConfig?.atmosphereStyle || undefined;
    const effectiveCommentaryVoiceId = commentaryVoiceId || jobConfig?.commentaryVoiceId || undefined;
    const effectiveHostId = hostId ?? jobConfig?.hostId ?? undefined;
    const effectiveAudiobookMode = audiobookMode ?? jobConfig?.audiobookMode ?? false;
    const effectiveAudiobookIntroText = audiobookIntroText || jobConfig?.audiobookIntroText || undefined;

    // Look up host record if a hostId is set
    let effectiveHostRecord: HostRecord | null = null;
    if (effectiveHostId) {
      const [hostRow] = await db
        .select({ voiceId: hosts.voiceId, stability: hosts.stability, similarityBoost: hosts.similarityBoost, style: hosts.style, useSpeakerBoost: hosts.useSpeakerBoost })
        .from(hosts)
        .where(eq(hosts.id, effectiveHostId))
        .limit(1);
      if (hostRow) effectiveHostRecord = hostRow;
    }

    const llmConfig: LLMConfig = {
      provider: effectiveLlmProvider,
      model: effectiveLlmModel,
    };

    let stepsLog: StepLog[] = [];

    // ── Step 1: Gutenberg ingest ──────────────────────────────────────
    const { gutenbergMeta, textToProcess } = await step.run(
      "ingest",
      async () => {
        await assertJobNotCancelled(jobId);
        await updateJob(jobId, {
          status: "running",
          currentStep: "ingest",
          startedAt: new Date(),
        });

        const [book] = await db
          .select()
          .from(books)
          .where(eq(books.id, bookId))
          .limit(1);

        if (!book?.gutenbergUrl) throw new Error("Book or Gutenberg URL not found");

        const meta = await ingestGutenbergBook(book.gutenbergUrl);

        await updateBook(bookId, {
          rawText: meta.cleanText,
          title: meta.title,
          author: meta.author,
          processingStage: "segmentation",
        });

        let text = meta.cleanText;
        if (maxChars && maxChars < text.length) {
          // Snap to chapter or paragraph boundary so we never cut mid-sentence
          text = text.slice(0, snapToNaturalBoundary(text, maxChars));
        }

        return { gutenbergMeta: meta, textToProcess: text };
      }
    );

    stepsLog = log(
      stepsLog,
      "ingest",
      "ok",
      `${(textToProcess.length / 1000).toFixed(0)}K chars`
    );

    // ── Step 1.5: Gutenberg cleanup (audiobook mode only) ─────────────
    let cleanedTextToProcess = textToProcess;
    if (effectiveAudiobookMode) {
      cleanedTextToProcess = await step.run("clean-gutenberg", async () => {
        await assertJobNotCancelled(jobId);
        await updateJob(jobId, { currentStep: "clean-gutenberg", stepsLog });
        const cleaned = await cleanGutenbergText(
          textToProcess,
          gutenbergMeta.title,
          gutenbergMeta.author,
          llmConfig,
        );
        // Persist the cleaned version as the canonical rawText
        await updateBook(bookId, { rawText: cleaned });
        return cleaned;
      });
      stepsLog = log(stepsLog, "clean-gutenberg", "ok", `${(cleanedTextToProcess.length / 1000).toFixed(0)}K chars after cleanup`);
      await updateJob(jobId, { stepsLog });
    }

    // ── Step 2: Segmentation ──────────────────────────────────────────
    const segments = await step.run("segmentation", async () => {
      await assertJobNotCancelled(jobId);
      await updateJob(jobId, { currentStep: "segmentation", stepsLog });
      await updateBook(bookId, { processingStage: "segmentation" });

      if (effectiveAudiobookMode) {
        // Audiobook mode: split by chapter headings, no AI segmentation needed
        const chapters = splitIntoChapters(cleanedTextToProcess);
        return chapters.map((c): EpisodeSegment => ({
          episodeNumber: c.chapterNumber,
          title: c.title,
          chapterRef: c.title,
          startMarker: c.text.slice(0, 60),
          transcript: c.text,
          sceneMood: "reflective",
          atmospherePrompt: "",
          segmentType: "exposition",
          mustRead: false,
          characters: [],
          mostQuotedPassages: [],
        }));
      }

      const [book] = await db.select().from(books).where(eq(books.id, bookId)).limit(1);

      return segmentBook(cleanedTextToProcess, gutenbergMeta.title, gutenbergMeta.author, llmConfig, customInstructions, episodeLength, effectiveSkipAtmosphere ? undefined : effectiveAtmosphereStyle);
    });

    if (segments.length === 0) {
      throw new Error("Segmentation produced 0 episodes — the LLM may have returned invalid responses or the text was too short to segment");
    }

    stepsLog = log(stepsLog, "segmentation", "ok", `${segments.length} episodes`);

    await updateJob(jobId, {
      totalEpisodes: segments.length,
      currentStep: "commentary",
      stepsLog,
    });
    await updateBook(bookId, {
      totalEpisodes: segments.length,
      processingStage: "commentary",
    });

    // ── Pause checkpoint: before commentary ───────────────────────────
    const pausedBeforeCommentary = await step.run("pause-check-pre-commentary", async () => {
      const [j] = await db.select({ status: pipelineJobs.status }).from(pipelineJobs).where(eq(pipelineJobs.id, jobId)).limit(1);
      return j?.status === "paused";
    });
    if (pausedBeforeCommentary) {
      await step.run("mark-paused-pre-commentary", async () => {
        await updateJob(jobId, { currentStep: "paused:pre-commentary" });
      });
      await step.waitForEvent("wait-resume-pre-commentary", {
        event: "pipeline/resume",
        match: "data.jobId",
        timeout: "7d",
      });
      await step.run("post-resume-pre-commentary", async () => {
        await updateJob(jobId, { status: "running", currentStep: "commentary" });
      });
    }

    // ── Step 3: Insert episode records ────────────────────────────────
    const insertedEpisodes = await step.run("insert-episodes", async () => {
      await assertJobNotCancelled(jobId);
      const result: Array<{ id: number; episodeNumber: number }> = [];

      for (const seg of segments) {
        await assertJobNotCancelled(jobId);
        const [ep] = await db
          .insert(episodes)
          .values({
            bookId,
            slug: `episode-${seg.episodeNumber}`,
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
        result.push(ep);
      }

      return result;
    });

    // ── Step 3b: Collect unique characters → character_voices ─────────
    if (multiVoice && !effectiveAudiobookMode) {
    await step.run("collect-characters", async () => {
      await assertJobNotCancelled(jobId);
      const allChars = new Set<string>();
      for (const seg of segments) {
        for (const c of seg.characters) {
          if (c.trim()) allChars.add(c.trim());
        }
      }

      // Insert a "Narrator" row first, then each character
      const charArray = Array.from(allChars);
      const entries = [
        { bookId, characterName: "Narrator", isNarrator: true },
        ...charArray.map((name) => ({ bookId, characterName: name, isNarrator: false })),
      ];

      for (const entry of entries) {
        await db
          .insert(characterVoices)
          .values(entry)
          .onConflictDoNothing();
      }
    });
    } // end multiVoice

    // ── Step 4: Commentary + Abridgments ──────────────────────────────
    for (let i = 0; i < segments.length; i++) {
      await assertJobNotCancelled(jobId);
      const seg = segments[i];
      const { id: episodeId } = insertedEpisodes[i];

      await step.run(`commentary-${i + 1}`, async () => {
        await assertJobNotCancelled(jobId);
        await updateJob(jobId, {
          currentStep: `commentary:${i + 1}/${segments.length}`,
          episodesDone: i,
        });

        let commentary = "";
        let introText = "";
        let abridgments = { standard: "", essentials: "", highlights: "" };

        if (!skipCommentary && !effectiveAudiobookMode) {
          try {
            commentary = await generateCommentary(seg, gutenbergMeta.title, gutenbergMeta.author, llmConfig, customInstructions, effectiveCommentaryPrompt);
            console.log(`[Pipeline] commentary:ep${i + 1}: ${commentary.length} chars`);
          } catch (err) {
            console.error(`[Pipeline] commentary:ep${i + 1} error:`, err);
          }
        }

        if (effectiveAudiobookMode) {
          // Audiobook mode: episode 1 gets the brand announcement; others get nothing
          if (i === 0) {
            const template =
              effectiveAudiobookIntroText ||
              (await getSetting("AUDIOBOOK_BRAND_INTRO")) ||
              "You're listening to {title} by {author}. A Strata Audiobook.";
            introText = template
              .replace(/\{title\}/g, gutenbergMeta.title)
              .replace(/\{author\}/g, gutenbergMeta.author);
          }
        } else {
          try {
            introText = await generateEpisodeIntro(seg.episodeNumber, seg.title, gutenbergMeta.title, gutenbergMeta.author, seg.transcript, llmConfig);
          } catch (err) {
            console.error(`[Pipeline] intro:ep${i + 1} error:`, err);
          }
        }

        if (!effectiveAudiobookMode) {
          try {
            abridgments = await generateAbridgments(seg, llmConfig, customInstructions);
          } catch (err) {
            console.error(`[Pipeline] abridgment:ep${i + 1} error:`, err);
          }
        }

        await db.update(episodes).set({
          commentary,
          introText,
          transcriptStandard: abridgments.standard,
          transcriptEssentials: abridgments.essentials,
          transcriptHighlights: abridgments.highlights,
          status: textOnly ? "text_ready" : "commentary_done",
          updatedAt: new Date(),
        }).where(eq(episodes.id, episodeId));
      });
    }

    if (skipCommentary || effectiveAudiobookMode) {
      stepsLog = log(stepsLog, "commentary", "skip", effectiveAudiobookMode ? "Audiobook mode — no commentary" : "Commentary generation skipped by user");
      await updateJob(jobId, { stepsLog });
    } else {
      stepsLog = log(stepsLog, "commentary", "ok", `${segments.length} episodes processed`);
      await updateJob(jobId, { stepsLog });
    }

    await updateBook(bookId, { processingStage: "speaker_annotation" });

    // ── Step 4a: Speaker annotation (multi-voice only, not audiobook mode) ───
    if (multiVoice && !effectiveAudiobookMode) {
    for (let i = 0; i < segments.length; i++) {
      await assertJobNotCancelled(jobId);
      const seg = segments[i];
      const { id: episodeId } = insertedEpisodes[i];

      await step.run(`speakers-${i + 1}`, async () => {
        await assertJobNotCancelled(jobId);
        await updateJob(jobId, {
          currentStep: `speakers:${i + 1}/${segments.length}`,
        });

        try {
          const annotated = await annotateTranscriptSpeakers(
            seg.transcript,
            seg.characters,
            llmConfig,
          );
          await db.update(episodes).set({
            speakerTranscript: annotated,
            updatedAt: new Date(),
          }).where(eq(episodes.id, episodeId));
        } catch (err) {
          console.error(`[Pipeline] speakers:ep${i + 1} error:`, err);
        }
      });
    }

    stepsLog = log(stepsLog, "speakers", "ok", `${segments.length} episodes annotated`);
    } else {
      stepsLog = log(stepsLog, "speakers", "skip", "Single narrator mode — speaker annotation skipped");
    }
    await updateJob(jobId, { stepsLog });
    await updateBook(bookId, { processingStage: "image_generation" });

    // ── Step 4b: Episode artwork (skip in audiobook mode) ─────────────
    if (effectiveAudiobookMode) {
      stepsLog = log(stepsLog, "images", "skip", "Audiobook mode — image generation skipped");
      await updateJob(jobId, { stepsLog });
    } else {
    const hasGeminiKey = await step.run("check-gemini-key", async () => {
      return !!(await getSetting("GEMINI_API_KEY"));
    });

    if (!hasGeminiKey) {
      stepsLog = log(stepsLog, "images", "skip", "GEMINI_API_KEY not set — image generation skipped");
      await updateJob(jobId, { stepsLog });
    } else {
      for (let i = 0; i < segments.length; i++) {
        await assertJobNotCancelled(jobId);
        const seg = segments[i];
        const { id: episodeId } = insertedEpisodes[i];

        await step.run(`image-${i + 1}`, async () => {
          await assertJobNotCancelled(jobId);
          await updateJob(jobId, {
            currentStep: `image:${i + 1}/${segments.length}`,
          });

          try {
            const prompt = buildImagePrompt({
              bookTitle: gutenbergMeta.title,
              author: gutenbergMeta.author,
              episodeTitle: seg.title,
              sceneMood: seg.sceneMood,
              atmospherePrompt: seg.atmospherePrompt,
              segmentType: seg.segmentType,
              characters: seg.characters.join(", "),
              mostQuotedPassages: seg.mostQuotedPassages.join("\n---\n"),
            });

            const result = await generateEpisodeImage(prompt, bookId, episodeId);
            if (result) {
              await db.update(episodes).set({
                imageUrl: result.imageUrl,
                imagePrompt: result.prompt,
                updatedAt: new Date(),
              }).where(eq(episodes.id, episodeId));
            }
          } catch (err) {
            console.error(`[Pipeline] image:ep${i + 1} error:`, err);
          }
        });
      }
      stepsLog = log(stepsLog, "images", "ok", `${segments.length} episode images generated`);
      await updateJob(jobId, { stepsLog });
    }
    } // end: !effectiveAudiobookMode (image generation)

    await updateBook(bookId, { processingStage: "audio_generation" });

    // ── Pause checkpoint: before audio ────────────────────────────────
    const pausedBeforeAudio = await step.run("pause-check-pre-audio", async () => {
      const [j] = await db.select({ status: pipelineJobs.status }).from(pipelineJobs).where(eq(pipelineJobs.id, jobId)).limit(1);
      return j?.status === "paused";
    });
    if (pausedBeforeAudio) {
      await step.run("mark-paused-pre-audio", async () => {
        await updateJob(jobId, { currentStep: "paused:pre-audio" });
      });
      await step.waitForEvent("wait-resume-pre-audio", {
        event: "pipeline/resume",
        match: "data.jobId",
        timeout: "7d",
      });
      await step.run("post-resume-pre-audio", async () => {
        await updateJob(jobId, { status: "running" as any, currentStep: "audio_generation" });
      });
    }

    // ── Step 5: Audio generation ──────────────────────────────────────
    if (textOnly) {
      stepsLog = log(stepsLog, "audio", "skip", "Text-only mode — audio generation skipped");
      await updateJob(jobId, { stepsLog });
    } else {
      const elevenLabsKey = await step.run("check-elevenlabs-key", async () => {
        return !!(await getSetting("ELEVENLABS_API_KEY"));
      });

      if (!elevenLabsKey) {
        stepsLog = log(stepsLog, "audio", "skip", "ELEVENLABS_API_KEY not set");
        await updateJob(jobId, { stepsLog });
      } else {
      // M2: Pre-resolve book-level host record once before the loop
      const bookHostRecord = await step.run("resolve-book-host", async () => {
        if (effectiveHostRecord) return null; // Already resolved from event/job config
        const [bookRow] = await db
          .select({ hostId: books.hostId })
          .from(books)
          .where(eq(books.id, bookId))
          .limit(1);
        if (!bookRow?.hostId) return null;
        const [h] = await db
          .select({ voiceId: hosts.voiceId, stability: hosts.stability, similarityBoost: hosts.similarityBoost, style: hosts.style, useSpeakerBoost: hosts.useSpeakerBoost })
          .from(hosts)
          .where(eq(hosts.id, bookRow.hostId))
          .limit(1);
        return h ?? null;
      });
      const resolvedHostRecordFinal: HostRecord | null = effectiveHostRecord ?? bookHostRecord;

      for (let i = 0; i < insertedEpisodes.length; i++) {
        await assertJobNotCancelled(jobId);
        const { id: episodeId } = insertedEpisodes[i];
        const seg = segments[i];

        await step.run(`audio-${i + 1}`, async () => {
          await assertJobNotCancelled(jobId);
          await updateJob(jobId, {
            currentStep: `audio:${i + 1}/${segments.length}`,
            episodesDone: i,
          });

          let narrationUrl: string | null = null;
          let atmosphereUrl: string | null = null;
          let audioUrlFull: string | null = null;
          let durationSeconds: number | null = null;
          let durationNarrationSecs: number | null = null;
          let durationCommentarySecs: number | null = null;
          let durationIntroSecs: number | null = null;

          const [ep] = await db
            .select({ commentary: episodes.commentary, introText: episodes.introText })
            .from(episodes)
            .where(eq(episodes.id, episodeId))
            .limit(1);

          const [book] = await db
            .select({ voiceId: books.voiceId, commentaryVoiceId: books.commentaryVoiceId, hostId: books.hostId })
            .from(books)
            .where(eq(books.id, bookId))
            .limit(1);

          await updateJob(jobId, { currentStep: `audio:${i + 1}/${segments.length}:narration` });
          let audioErrorMessage: string | null = null;
          try {
            console.log(`[Pipeline] ep${i + 1}: starting narration (transcript=${seg.transcript.length}c, commentary=${ep?.commentary?.length ?? 0}c, intro=${ep?.introText?.length ?? 0}c)`);
            const t0 = Date.now();
            // Resolve host: use pre-resolved record from above
            const resolvedCommentaryVoiceId = resolvedHostRecordFinal?.voiceId ?? effectiveCommentaryVoiceId ?? book?.commentaryVoiceId ?? undefined;
            const hostSettings: HostVoiceSettings | undefined = resolvedHostRecordFinal ?? undefined;
            ({ narrationUrl, durationNarrationSecs, durationCommentarySecs, durationIntroSecs } = await generateEpisodeNarration(
              seg.transcript,
              ep?.commentary || "",
              bookId,
              episodeId,
              book?.voiceId ?? undefined,
              ep?.introText ?? undefined,
              resolvedCommentaryVoiceId,
              hostSettings,
            ));
            console.log(`[Pipeline] ep${i + 1}: narration done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
          } catch (err) {
            console.error(`[Pipeline] narration:ep${i + 1} error:`, err);
            audioErrorMessage = `Narration failed: ${err instanceof Error ? err.message : String(err)}`;
          }

          await updateJob(jobId, { currentStep: `audio:${i + 1}/${segments.length}:atmosphere` });
          if (!effectiveSkipAtmosphere && seg.atmospherePrompt) {
            try {
              console.log(`[Pipeline] ep${i + 1}: starting atmosphere`);
              const t0 = Date.now();
              const finalAtmospherePrompt = effectiveAtmosphereStyle
                ? `${effectiveAtmosphereStyle}. ${seg.atmospherePrompt}`
                : seg.atmospherePrompt;
              ({ atmosphereUrl } = await generateEpisodeAtmosphere(
                finalAtmospherePrompt,
                bookId,
                episodeId
              ));
              console.log(`[Pipeline] ep${i + 1}: atmosphere done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
            } catch (err) {
              console.error(`[Pipeline] atmosphere:ep${i + 1} error:`, err);
              if (!audioErrorMessage) audioErrorMessage = `Atmosphere failed: ${err instanceof Error ? err.message : String(err)}`;
            }
          } else if (effectiveSkipAtmosphere) {
            console.log(`[Pipeline] ep${i + 1}: atmosphere skipped (skipAtmosphere=true)`);
          }

          if (narrationUrl && atmosphereUrl) {
            await updateJob(jobId, { currentStep: `audio:${i + 1}/${segments.length}:mix` });
            try {
              console.log(`[Pipeline] ep${i + 1}: starting mix`);
              const t0 = Date.now();
              audioUrlFull = await mixEpisodeAudio(
                narrationUrl,
                atmosphereUrl,
                bookId,
                episodeId
              );
              console.log(`[Pipeline] ep${i + 1}: mix done in ${((Date.now() - t0) / 1000).toFixed(1)}s → ${audioUrlFull}`);
            } catch (err) {
              console.error(`[Pipeline] mix:ep${i + 1} error:`, err);
              audioErrorMessage = `Mix failed: ${err instanceof Error ? err.message : String(err)}`;
            }
          } else if (narrationUrl && (effectiveSkipAtmosphere || !seg.atmospherePrompt)) {
            // No atmosphere — narration is the full track
            audioUrlFull = narrationUrl;
          } else {
            console.warn(`[Pipeline] ep${i + 1}: skipping mix — narrationUrl=${narrationUrl} atmosphereUrl=${atmosphereUrl}`);
            if (!audioErrorMessage) audioErrorMessage = `Mix skipped — missing narration${!narrationUrl ? "" : " or atmosphere"}.`;
          }

          if (audioUrlFull) {
            try {
              durationSeconds = await getAudioDuration(audioUrlFull);
            } catch {
              // Non-fatal
            }
          }

          await db.update(episodes).set({
            audioUrlNarration: narrationUrl,
            audioUrlAtmosphere: atmosphereUrl,
            audioUrlFull,
            durationSeconds,
            durationNarrationSecs,
            durationCommentarySecs,
            durationIntroSecs: durationIntroSecs ?? undefined,
            status: audioUrlFull ? "ready" : "audio_error",
            errorMessage: audioUrlFull ? null : audioErrorMessage,
            publishedAt: audioUrlFull ? new Date() : null,
            updatedAt: new Date(),
          }).where(eq(episodes.id, episodeId));
        });
      }
      // Log audio generation completion with stats
      const audioReadyCount = await step.run("count-audio-ready", async () => {
        const rows = await db
          .select({ status: episodes.status })
          .from(episodes)
          .where(eq(episodes.bookId, bookId));
        const ready = rows.filter((r) => r.status === "ready").length;
        const failed = rows.filter((r) => r.status === "audio_error").length;
        return { ready, failed };
      });
      stepsLog = log(stepsLog, "audio", audioReadyCount.failed > 0 ? "error" : "ok",
        `${audioReadyCount.ready}/${insertedEpisodes.length} episodes ready${audioReadyCount.failed > 0 ? `, ${audioReadyCount.failed} failed` : ""}`);
      await updateJob(jobId, { stepsLog });
    } // end: elevenLabsKey
    } // end: !textOnly

    // ── Mark done ─────────────────────────────────────────────────────
    await assertJobNotCancelled(jobId);
    stepsLog = log(stepsLog, "pipeline", "ok", "All steps complete");
    await updateJob(jobId, {
      status: "done",
      currentStep: "complete",
      episodesDone: segments.length,
      stepsLog,
      completedAt: new Date(),
    });
    await updateBook(bookId, { status: "ready", processingStage: "complete" });

    return { bookId, episodesProcessed: segments.length };
  }
);

// ---------------------------------------------------------------------------
// Episode audio retry — re-runs narration + atmosphere + mix for one episode
// ---------------------------------------------------------------------------
export const episodeRetryAudio = inngest.createFunction(
  {
    id: "episode-retry-audio",
    triggers: [{ event: "episode/retry-audio" }],
    retries: 1,
    timeouts: { finish: "30m" },
  },
  async ({ event, step }) => {
    const { episodeId } = event.data as { episodeId: number };

    const ep = await step.run("fetch-episode", async () => {
      const [row] = await db
        .select({
          id: episodes.id,
          bookId: episodes.bookId,
          transcript: episodes.transcript,
          commentary: episodes.commentary,
          introText: episodes.introText,
          atmospherePrompt: episodes.atmospherePrompt,
        })
        .from(episodes)
        .where(eq(episodes.id, episodeId))
        .limit(1);
      return row ?? null;
    });

    if (!ep || !ep.transcript) {
      await step.run("mark-error-no-transcript", async () => {
        await db.update(episodes).set({ status: "audio_error", updatedAt: new Date() }).where(eq(episodes.id, episodeId));
      });
      return { episodeId, error: "no transcript" };
    }

    const book = await step.run("fetch-book", async () => {
      const [row] = await db
        .select({ voiceId: books.voiceId, commentaryVoiceId: books.commentaryVoiceId, hostId: books.hostId })
        .from(books)
        .where(eq(books.id, ep.bookId))
        .limit(1);
      return row ?? null;
    });

    const jobConfig = await step.run("fetch-job-config", async () => {
      const [row] = await db
        .select({ skipAtmosphere: pipelineJobs.skipAtmosphere, atmosphereStyle: pipelineJobs.atmosphereStyle, commentaryVoiceId: pipelineJobs.commentaryVoiceId, hostId: pipelineJobs.hostId })
        .from(pipelineJobs)
        .where(eq(pipelineJobs.bookId, ep.bookId))
        .orderBy(desc(pipelineJobs.createdAt))
        .limit(1);
      return row ?? null;
    });

    const retrySkipAtmosphere = jobConfig?.skipAtmosphere ?? false;
    const retryAtmosphereStyle = jobConfig?.atmosphereStyle ?? undefined;

    // Resolve host for retry
    const retryHostId = jobConfig?.hostId ?? book?.hostId ?? undefined;
    let retryHostRecord: HostRecord | null = null;
    if (retryHostId) {
      const [h] = await db
        .select({ voiceId: hosts.voiceId, stability: hosts.stability, similarityBoost: hosts.similarityBoost, style: hosts.style, useSpeakerBoost: hosts.useSpeakerBoost })
        .from(hosts)
        .where(eq(hosts.id, retryHostId))
        .limit(1);
      if (h) retryHostRecord = h;
    }
    const retryCommentaryVoiceId = retryHostRecord?.voiceId ?? jobConfig?.commentaryVoiceId ?? book?.commentaryVoiceId ?? undefined;

    let narrationUrl: string | null = null;
    let durationNarrationSecs: number | null = null;
    let durationCommentarySecs: number | null = null;
    let durationIntroSecs: number | null = null;
    let retryErrorMessage: string | null = null;

    try {
      ({ narrationUrl, durationNarrationSecs, durationCommentarySecs, durationIntroSecs } = await step.run("generate-narration", async () =>
        generateEpisodeNarration(
          ep.transcript!,
          ep.commentary ?? "",
          ep.bookId,
          episodeId,
          book?.voiceId ?? undefined,
          ep.introText ?? undefined,
          retryCommentaryVoiceId,
          retryHostRecord ?? undefined,
        )
      ));
    } catch (err) {
      console.error(`[EpisodeRetry] narration error ep=${episodeId}:`, err);
      retryErrorMessage = `Narration failed: ${err instanceof Error ? err.message : String(err)}`;
    }

    let atmosphereUrl: string | null = null;

    if (!retrySkipAtmosphere && ep.atmospherePrompt) {
      const finalAtmospherePrompt = retryAtmosphereStyle
        ? `${retryAtmosphereStyle}. ${ep.atmospherePrompt}`
        : ep.atmospherePrompt;
      try {
        ({ atmosphereUrl } = await step.run("generate-atmosphere", async () =>
          generateEpisodeAtmosphere(finalAtmospherePrompt, ep.bookId, episodeId)
        ));
      } catch (err) {
        console.error(`[EpisodeRetry] atmosphere error ep=${episodeId}:`, err);
        if (!retryErrorMessage) retryErrorMessage = `Atmosphere failed: ${err instanceof Error ? err.message : String(err)}`;
      }
    } else if (retrySkipAtmosphere) {
      console.log(`[EpisodeRetry] ep=${episodeId}: atmosphere skipped (skipAtmosphere=true)`);
    }

    let audioUrlFull: string | null = null;

    if (narrationUrl && atmosphereUrl) {
      try {
        audioUrlFull = await step.run("mix-audio", async () =>
          mixEpisodeAudio(narrationUrl!, atmosphereUrl!, ep.bookId, episodeId)
        );
      } catch (err) {
        console.error(`[EpisodeRetry] mix error ep=${episodeId}:`, err);
        retryErrorMessage = `Mix failed: ${err instanceof Error ? err.message : String(err)}`;
      }
    } else if (narrationUrl && (retrySkipAtmosphere || !ep.atmospherePrompt)) {
      audioUrlFull = narrationUrl;
    } else if (!retryErrorMessage) {
      retryErrorMessage = `Mix skipped — missing narration${!narrationUrl ? "" : " or atmosphere"}.`;
    }

    let durationSeconds: number | null = null;
    if (audioUrlFull) {
      try {
        durationSeconds = await step.run("get-duration", async () => getAudioDuration(audioUrlFull!));
      } catch {
        // non-fatal
      }
    }

    await step.run("persist-results", async () => {
      await db.update(episodes).set({
        audioUrlNarration: narrationUrl,
        audioUrlAtmosphere: atmosphereUrl,
        audioUrlFull,
        durationSeconds,
        durationNarrationSecs,
        durationCommentarySecs,
        durationIntroSecs: durationIntroSecs ?? undefined,
        status: audioUrlFull ? "ready" : "audio_error",
        errorMessage: audioUrlFull ? null : retryErrorMessage,
        publishedAt: audioUrlFull ? new Date() : null,
        updatedAt: new Date(),
      }).where(eq(episodes.id, episodeId));
    });

    return { episodeId, status: audioUrlFull ? "ready" : "audio_error" };
  }
);

// ---------------------------------------------------------------------------
// Episode commentary regeneration — re-runs LLM commentary + abridgments for
// a single episode without touching audio. Useful when you want to improve or
// fix the commentary text after the initial pipeline run.
// ---------------------------------------------------------------------------
export const episodeRegenerateCommentary = inngest.createFunction(
  {
    id: "episode-regenerate-commentary",
    triggers: [{ event: "episode/regenerate-commentary" }],
    retries: 1,
    timeouts: { finish: "10m" },
  },
  async ({ event, step }) => {
    const { episodeId } = event.data as { episodeId: number };

    // 1. Fetch the episode
    const ep = await step.run("fetch-episode", async () => {
      const [row] = await db
        .select({
          id: episodes.id,
          bookId: episodes.bookId,
          episodeNumber: episodes.episodeNumber,
          title: episodes.title,
          chapterRef: episodes.chapterRef,
          transcript: episodes.transcript,
          sceneMood: episodes.sceneMood,
          atmospherePrompt: episodes.atmospherePrompt,
          segmentType: episodes.segmentType,
          mustRead: episodes.mustRead,
          characters: episodes.characters,
          mostQuotedPassages: episodes.mostQuotedPassages,
          status: episodes.status,
        })
        .from(episodes)
        .where(eq(episodes.id, episodeId))
        .limit(1);
      return row ?? null;
    });

    if (!ep || !ep.transcript) {
      return { episodeId, error: "episode not found or missing transcript" };
    }

    // 2. Fetch book metadata
    const book = await step.run("fetch-book", async () => {
      const [row] = await db
        .select({ title: books.title, author: books.author })
        .from(books)
        .where(eq(books.id, ep.bookId))
        .limit(1);
      return row ?? null;
    });

    if (!book) {
      return { episodeId, error: "book not found" };
    }

    // 3. Fetch LLM config from the most recent job for this book
    const jobConfig = await step.run("fetch-job-config", async () => {
      const [row] = await db
        .select({
          llmProvider: pipelineJobs.llmProvider,
          llmModel: pipelineJobs.llmModel,
          commentaryPrompt: pipelineJobs.commentaryPrompt,
          customInstructions: pipelineJobs.customInstructions,
        })
        .from(pipelineJobs)
        .where(eq(pipelineJobs.bookId, ep.bookId))
        .orderBy(desc(pipelineJobs.createdAt))
        .limit(1);
      return row ?? null;
    });

    const llmConfig: LLMConfig = {
      provider: (jobConfig?.llmProvider as LLMConfig["provider"] | undefined) ?? "anthropic",
      model: jobConfig?.llmModel ?? undefined,
    };

    // Build a minimal EpisodeSegment from stored episode data
    const segment: EpisodeSegment = {
      episodeNumber: ep.episodeNumber ?? 1,
      title: ep.title ?? "",
      chapterRef: ep.chapterRef ?? "",
      startMarker: "",
      sceneMood: ep.sceneMood ?? "",
      atmospherePrompt: ep.atmospherePrompt ?? "",
      segmentType: ep.segmentType ?? "exposition",
      mustRead: ep.mustRead ?? false,
      characters: ep.characters ? ep.characters.split(", ").filter(Boolean) : [],
      mostQuotedPassages: ep.mostQuotedPassages ? ep.mostQuotedPassages.split("\n---\n").filter(Boolean) : [],
      transcript: ep.transcript,
    };

    // 4. Generate commentary
    const commentary = await step.run("generate-commentary", async () => {
      try {
        return await generateCommentary(
          segment,
          book.title ?? "",
          book.author ?? "",
          llmConfig,
          jobConfig?.customInstructions ?? undefined,
          jobConfig?.commentaryPrompt ?? undefined,
        );
      } catch (err) {
        console.error(`[CommentaryRegen] commentary error ep=${episodeId}:`, err);
        return "";
      }
    });

    // 5. Generate abridgments
    const abridgments = await step.run("generate-abridgments", async () => {
      try {
        return await generateAbridgments(segment, llmConfig, jobConfig?.customInstructions ?? undefined);
      } catch (err) {
        console.error(`[CommentaryRegen] abridgments error ep=${episodeId}:`, err);
        return { standard: "", essentials: "", highlights: "" };
      }
    });

    // 6. Persist results
    await step.run("persist-results", async () => {
      // Advance status: pending → commentary_done, audio_error → commentary_done,
      // text_ready stays text_ready, ready stays ready (don't regress audio-done episodes)
      const upstreamStatuses = ["pending", "audio_error", "error"];
      const newStatus = upstreamStatuses.includes(ep.status ?? "")
        ? "commentary_done"
        : ep.status;

      await db.update(episodes).set({
        commentary,
        transcriptStandard: abridgments.standard,
        transcriptEssentials: abridgments.essentials,
        transcriptHighlights: abridgments.highlights,
        status: newStatus as typeof ep.status,
        errorMessage: null,
        updatedAt: new Date(),
      }).where(eq(episodes.id, episodeId));
    });

    return { episodeId, status: "commentary_done" };
  }
);

// ---------------------------------------------------------------------------
// Pipeline extend — adds more chapters to an existing (partially) processed
// book by segmenting addional text beyond what was already processed and
// running full commentary + audio for the new episodes only.
// ---------------------------------------------------------------------------
export const pipelineExtend = inngest.createFunction(
  {
    id: "pipeline-extend",
    triggers: [{ event: "pipeline/extend" }],
    retries: 1,
    timeouts: { finish: "2h" },
    onFailure: async ({ event, error }: any) => {
      // Inngest wraps the original event inside event.data.event
      const originalData = event.data?.event?.data ?? event.data;
      const { jobId } = originalData as { jobId: number };
      const message = error instanceof Error ? error.message : String(error ?? "Unknown failure");

      console.error(`[Pipeline-extend onFailure] jobId=${jobId}: ${message}`);

      if (!jobId) {
        console.error("[Pipeline-extend onFailure] Could not extract jobId from failure event", JSON.stringify(event.data));
        return;
      }

      await db.update(pipelineJobs).set({
        status: "error",
        errorMessage: message,
        completedAt: new Date(),
        updatedAt: new Date(),
      }).where(eq(pipelineJobs.id, jobId));
    },
  },
  async ({ event, step }: any) => {
    const {
      bookId,
      jobId,
      startOffset,
      newMaxChars,
    } = event.data as {
      bookId: number;
      jobId: number;
      startOffset: number;
      newMaxChars: number;
    };

    // Fetch job config
    const [jobRow] = await db
      .select({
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
      .where(eq(pipelineJobs.id, jobId))
      .limit(1);

    const llmConfig: LLMConfig = {
      provider: (jobRow?.llmProvider as LLMConfig["provider"] | undefined) ?? "anthropic",
      model: jobRow?.llmModel ?? undefined,
    };
    const extendSkipAtmosphere = jobRow?.skipAtmosphere ?? false;
    const extendAtmosphereStyle = jobRow?.atmosphereStyle ?? undefined;

    // Resolve extend host
    let extendHostRecord: HostRecord | null = null;
    if (jobRow?.hostId) {
      const [h] = await db
        .select({ voiceId: hosts.voiceId, stability: hosts.stability, similarityBoost: hosts.similarityBoost, style: hosts.style, useSpeakerBoost: hosts.useSpeakerBoost })
        .from(hosts)
        .where(eq(hosts.id, jobRow.hostId))
        .limit(1);
      if (h) extendHostRecord = h;
    }
    const extendCommentaryVoiceId = extendHostRecord?.voiceId ?? jobRow?.commentaryVoiceId ?? undefined;

    await updateJob(jobId, { status: "running", currentStep: "extend_ingest", startedAt: new Date() });

    // ── Step 1: Fetch and slice book text ─────────────────────────────
    const { textSlice, gutenbergTitle, gutenbergAuthor } = await step.run("extend-fetch-text", async () => {
      const [book] = await db
        .select({ rawText: books.rawText, title: books.title, author: books.author })
        .from(books)
        .where(eq(books.id, bookId))
        .limit(1);

      if (!book?.rawText) throw new Error("Book raw text not found — run the initial pipeline first");

      const end = newMaxChars < book.rawText.length ? newMaxChars : book.rawText.length;
      const slice = book.rawText.slice(startOffset, end);
      if (slice.length < 100) throw new Error(`Slice too short (${slice.length} chars) — nothing new to process`);

      return {
        textSlice: slice,
        gutenbergTitle: book.title ?? "",
        gutenbergAuthor: book.author ?? "",
      };
    });

    await updateBook(bookId, { processingStage: "segmentation" });
    await updateJob(jobId, { currentStep: "extend_segmentation" });

    // ── Step 2: Segmentation ──────────────────────────────────────────
    const newSegments = await step.run("extend-segmentation", async () => {
      return segmentBook(
        textSlice,
        gutenbergTitle,
        gutenbergAuthor,
        llmConfig,
        jobRow?.customInstructions ?? undefined,
        "long",
        extendSkipAtmosphere ? undefined : extendAtmosphereStyle,
      );
    });

    // ── Step 3: Get current max episode number and offset new episodes ─
    const startEpisodeNumber = await step.run("extend-get-max-episode", async () => {
      const [row] = await db
        .select({ maxEp: max(episodes.episodeNumber) })
        .from(episodes)
        .where(eq(episodes.bookId, bookId));
      return (row?.maxEp ?? 0) + 1;
    });

    // Re-number new segments starting from the offset
    (newSegments as EpisodeSegment[]).forEach((seg: EpisodeSegment, idx: number) => {
      seg.episodeNumber = startEpisodeNumber + idx;
    });

    await updateJob(jobId, { currentStep: "extend_insert", totalEpisodes: newSegments.length });

    // ── Step 4: Insert new episode records ────────────────────────────
    const insertedNew = await step.run("extend-insert-episodes", async () => {
      const result: Array<{ id: number; episodeNumber: number }> = [];
      for (const seg of newSegments) {
        const [ep] = await db
          .insert(episodes)
          .values({
            bookId,
            slug: `episode-${seg.episodeNumber}`,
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
        result.push(ep);
      }
      return result;
    });

    await updateJob(jobId, { currentStep: "extend_commentary" });

    // ── Step 5: Commentary + abridgments for new episodes ─────────────
    for (let i = 0; i < newSegments.length; i++) {
      const seg = newSegments[i];
      const { id: episodeId } = insertedNew[i];

      await step.run(`extend-commentary-${i + 1}`, async () => {
        await updateJob(jobId, { currentStep: `extend_commentary:${i + 1}/${newSegments.length}`, episodesDone: i });

        let commentary = "";
        let introText = "";
        let abridgments = { standard: "", essentials: "", highlights: "" };

        try {
          commentary = await generateCommentary(
            seg,
            gutenbergTitle,
            gutenbergAuthor,
            llmConfig,
            jobRow?.customInstructions ?? undefined,
            jobRow?.commentaryPrompt ?? undefined,
          );
        } catch (err) {
          console.error(`[Extend] commentary:ep${i + 1} error:`, err);
        }

        try {
          introText = await generateEpisodeIntro(seg.episodeNumber, seg.title, gutenbergTitle, gutenbergAuthor, seg.transcript, llmConfig);
        } catch (err) {
          console.error(`[Extend] intro:ep${i + 1} error:`, err);
        }

        try {
          abridgments = await generateAbridgments(seg, llmConfig, jobRow?.customInstructions ?? undefined);
        } catch (err) {
          console.error(`[Extend] abridgments:ep${i + 1} error:`, err);
        }

        await db.update(episodes).set({
          commentary,
          introText,
          transcriptStandard: abridgments.standard,
          transcriptEssentials: abridgments.essentials,
          transcriptHighlights: abridgments.highlights,
          status: "commentary_done",
          updatedAt: new Date(),
        }).where(eq(episodes.id, episodeId));
      });
    }

    await updateJob(jobId, { currentStep: "extend_audio" });
    await updateBook(bookId, { processingStage: "audio_generation" });

    // ── Step 6: Audio for new episodes ────────────────────────────────
    const elevenLabsKey = await step.run("extend-check-elevenlabs-key", async () => {
      return !!(await getSetting("ELEVENLABS_API_KEY"));
    });

    if (elevenLabsKey) {
      for (let i = 0; i < insertedNew.length; i++) {
        const { id: episodeId } = insertedNew[i];
        const seg = newSegments[i];

        await step.run(`extend-audio-${i + 1}`, async () => {
          await updateJob(jobId, { currentStep: `extend_audio:${i + 1}/${newSegments.length}`, episodesDone: i });

          let narrationUrl: string | null = null;
          let atmosphereUrl: string | null = null;
          let audioUrlFull: string | null = null;
          let durationSeconds: number | null = null;
          let durationNarrationSecs: number | null = null;
          let durationCommentarySecs: number | null = null;
          let durationIntroSecs: number | null = null;

          const [ep] = await db.select({ commentary: episodes.commentary, introText: episodes.introText }).from(episodes).where(eq(episodes.id, episodeId)).limit(1);
          const [book] = await db.select({ voiceId: books.voiceId, commentaryVoiceId: books.commentaryVoiceId, hostId: books.hostId }).from(books).where(eq(books.id, bookId)).limit(1);

          let audioErrorMessage: string | null = null;
          try {
            // Resolve host: job hostId > book hostId; then fallback to commentaryVoiceId
            let resolvedExtendHostRecord: HostRecord | null = extendHostRecord;
            if (!resolvedExtendHostRecord && book?.hostId) {
              const [h] = await db.select({ voiceId: hosts.voiceId, stability: hosts.stability, similarityBoost: hosts.similarityBoost, style: hosts.style, useSpeakerBoost: hosts.useSpeakerBoost }).from(hosts).where(eq(hosts.id, book.hostId)).limit(1);
              if (h) resolvedExtendHostRecord = h;
            }
            const resolvedCommentaryVoiceId = resolvedExtendHostRecord?.voiceId ?? extendCommentaryVoiceId ?? book?.commentaryVoiceId ?? undefined;
            ({ narrationUrl, durationNarrationSecs, durationCommentarySecs, durationIntroSecs } = await generateEpisodeNarration(
              seg.transcript,
              ep?.commentary || "",
              bookId,
              episodeId,
              book?.voiceId ?? undefined,
              ep?.introText ?? undefined,
              resolvedCommentaryVoiceId,
              resolvedExtendHostRecord ?? undefined,
            ));
          } catch (err) {
            console.error(`[Extend] narration:ep${i + 1} error:`, err);
            audioErrorMessage = `Narration failed: ${err instanceof Error ? err.message : String(err)}`;
          }

          if (!extendSkipAtmosphere && seg.atmospherePrompt) {
            const finalAtmospherePrompt = extendAtmosphereStyle
              ? `${extendAtmosphereStyle}. ${seg.atmospherePrompt}`
              : seg.atmospherePrompt;
            try {
              ({ atmosphereUrl } = await generateEpisodeAtmosphere(finalAtmospherePrompt, bookId, episodeId));
            } catch (err) {
              console.error(`[Extend] atmosphere:ep${i + 1} error:`, err);
              if (!audioErrorMessage) audioErrorMessage = `Atmosphere failed: ${err instanceof Error ? err.message : String(err)}`;
            }
          } else if (extendSkipAtmosphere) {
            console.log(`[Extend] ep${i + 1}: atmosphere skipped (skipAtmosphere=true)`);
          }

          if (narrationUrl && atmosphereUrl) {
            try {
              audioUrlFull = await mixEpisodeAudio(narrationUrl, atmosphereUrl, bookId, episodeId);
            } catch (err) {
              console.error(`[Extend] mix:ep${i + 1} error:`, err);
              audioErrorMessage = `Mix failed: ${err instanceof Error ? err.message : String(err)}`;
            }
          } else if (narrationUrl && (extendSkipAtmosphere || !seg.atmospherePrompt)) {
            audioUrlFull = narrationUrl;
          } else if (!audioErrorMessage) {
            audioErrorMessage = `Mix skipped — missing narration${!narrationUrl ? "" : " or atmosphere"}.`;
          }

          if (audioUrlFull) {
            try {
              durationSeconds = await getAudioDuration(audioUrlFull);
            } catch { /* non-fatal */ }
          }

          await db.update(episodes).set({
            audioUrlNarration: narrationUrl,
            audioUrlAtmosphere: atmosphereUrl,
            audioUrlFull,
            durationSeconds,
            durationNarrationSecs,
            durationCommentarySecs,
            durationIntroSecs: durationIntroSecs ?? undefined,
            status: audioUrlFull ? "ready" : "audio_error",
            errorMessage: audioUrlFull ? null : audioErrorMessage,
            publishedAt: audioUrlFull ? new Date() : null,
            updatedAt: new Date(),
          }).where(eq(episodes.id, episodeId));
        });
      }
    }

    // ── Done ──────────────────────────────────────────────────────────
    // Update book totalEpisodes by recount
    await step.run("extend-finalize", async () => {
      const [cnt] = await db
        .select({ total: max(episodes.episodeNumber) })
        .from(episodes)
        .where(eq(episodes.bookId, bookId));

      await updateBook(bookId, {
        totalEpisodes: cnt?.total ?? newSegments.length,
        processingStage: "complete",
        status: "ready",
      });
      await updateJob(jobId, {
        status: "done",
        currentStep: "complete",
        episodesDone: newSegments.length,
        completedAt: new Date(),
      });
    });

    return { bookId, newEpisodesAdded: newSegments.length, startEpisodeNumber };
  }
);

// ---------------------------------------------------------------------------
// Episode YouTube video generation
// ---------------------------------------------------------------------------

export const episodeGenerateYouTubeVideo = inngest.createFunction(
  {
    id: "episode-generate-youtube-video",
    triggers: [{ event: "episode/generate-youtube-video" }],
    retries: 1,
    timeouts: { finish: "30m" },
  },
  async ({ event, step }: any) => {
    const { episodeId } = event.data as { episodeId: number };

    const ep = await step.run("fetch-episode", async () => {
      const [row] = await db
        .select({
          id: episodes.id,
          bookId: episodes.bookId,
          episodeNumber: episodes.episodeNumber,
          title: episodes.title,
          audioUrlFull: episodes.audioUrlFull,
          imageUrl: episodes.imageUrl,
        })
        .from(episodes)
        .where(eq(episodes.id, episodeId))
        .limit(1);
      return row ?? null;
    });

    if (!ep?.audioUrlFull) {
      throw new Error(`Episode ${episodeId} has no audio — generate audio first`);
    }

    const book = await step.run("fetch-book", async () => {
      const [row] = await db
        .select({ title: books.title, author: books.author, coverImageUrl: books.coverImageUrl })
        .from(books)
        .where(eq(books.id, ep.bookId))
        .limit(1);
      return row ?? null;
    });

    if (!book) throw new Error("Book not found");

    const videoUrl = await step.run("generate-video", async () => {
      return generateEpisodeYouTubeVideo({
        audioUrl: ep.audioUrlFull!,
        imageUrl: ep.imageUrl ?? null,
        coverImageUrl: book.coverImageUrl ?? null,
        bookTitle: book.title,
        author: book.author,
        episodeTitle: ep.title,
        episodeNumber: ep.episodeNumber,
        bookId: ep.bookId,
        episodeId: ep.id,
      });
    });

    await step.run("save-video-url", async () => {
      await db.update(episodes).set({ videoShortUrl: videoUrl, updatedAt: new Date() }).where(eq(episodes.id, episodeId));
    });

    return { episodeId, videoUrl };
  }
);

// ---------------------------------------------------------------------------
// Whole-book YouTube video generation
// ---------------------------------------------------------------------------

export const bookGenerateYouTubeVideo = inngest.createFunction(
  {
    id: "book-generate-youtube-video",
    triggers: [{ event: "book/generate-youtube-video" }],
    retries: 1,
    timeouts: { finish: "4h" },
  },
  async ({ event, step }: any) => {
    const { bookId } = event.data as { bookId: number };

    const bookAndEpisodes = await step.run("fetch-data", async () => {
      const [bookRow] = await db
        .select({ title: books.title, author: books.author, coverImageUrl: books.coverImageUrl })
        .from(books)
        .where(eq(books.id, bookId))
        .limit(1);

      const epRows = await db
        .select({ episodeNumber: episodes.episodeNumber, title: episodes.title, audioUrlFull: episodes.audioUrlFull })
        .from(episodes)
        .where(eq(episodes.bookId, bookId))
        .orderBy(episodes.episodeNumber);

      return { book: bookRow ?? null, eps: epRows };
    });

    if (!bookAndEpisodes.book) throw new Error("Book not found");

    const audioEpisodes = bookAndEpisodes.eps.filter((e: typeof bookAndEpisodes.eps[number]) => !!e.audioUrlFull);
    if (audioEpisodes.length === 0) throw new Error("No episodes with audio found");

    const videoUrl = await step.run("generate-book-video", async () => {
      return generateBookYouTubeVideo({
        episodeAudioUrls: audioEpisodes.map((e: typeof bookAndEpisodes.eps[number]) => ({
          episodeNumber: e.episodeNumber,
          title: e.title,
          audioUrl: e.audioUrlFull!,
        })),
        coverImageUrl: bookAndEpisodes.book!.coverImageUrl ?? null,
        bookTitle: bookAndEpisodes.book!.title,
        author: bookAndEpisodes.book!.author,
        bookId,
      });
    });

    // M3: Store the book-level video URL on the book description field
    await step.run("save-book-video-url", async () => {
      await db.update(books).set({
        description: `Full audiobook video: ${videoUrl}`,
        updatedAt: new Date(),
      }).where(eq(books.id, bookId));
    });

    return { bookId, videoUrl, episodeCount: audioEpisodes.length };
  }
);
