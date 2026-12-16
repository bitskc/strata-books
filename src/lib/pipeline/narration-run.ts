/**
 * Step-aware narration for an episode: plan → render each chunk in its own
 * step (pausing on provider quota) → assemble. Replaces the single
 * former all-in-one narration call inside the Inngest functions.
 */

import { parseVoiceRef, resolveTTSProvider } from "@/lib/pipeline/tts";
import { renderEpisodeChunks, type PlannedChunk, type QueueIO } from "@/lib/pipeline/narration-queue";
import { buildEpisodePlan } from "@/lib/pipeline/cast-store";
import {
  assembleNarration,
  chainSynth,
  drizzleChunkStore,
  fallbackOnQuota,
  isTtsOverCap,
  storageChunkBlobs,
  type AssembledNarration,
} from "@/lib/pipeline/narration-store";

/** The slice of Inngest's `step` this needs (kept structural so tests can fake it). */
export interface StepLike {
  run(id: string, fn: () => Promise<unknown>): Promise<unknown>;
  sleepUntil(id: string, until: Date): Promise<unknown>;
}

export async function runEpisodeNarration(
  step: StepLike,
  ctx: {
    /** Unique, stable step-id prefix, e.g. `audio-3` or `retry-42`. */
    prefix: string;
    episodeId: number;
    bookId: number;
    transcript: string;
    commentary: string;
    voiceId?: string;
    /** Status text base, e.g. `audio:3/20`. */
    label: string;
    progress: (message: string) => Promise<void>;
    checkCancelled: () => Promise<void>;
  }
): Promise<AssembledNarration> {
  const cfg = (await step.run(`${ctx.prefix}-tts-config`, async () => {
    // A catalogue voice ("gemini:Charon") pins its provider, which also sets the chunk size.
    const primary = parseVoiceRef(ctx.voiceId ?? "adam").provider ?? (await resolveTTSProvider());
    return {
      primary,
      fallbackOnQuota: await fallbackOnQuota(),
      // Multi-voice cast / guide voice: per-chunk voices (memoized so the plan is stable across replays).
      chunks: await buildEpisodePlan({
        bookId: ctx.bookId,
        episodeId: ctx.episodeId,
        transcript: ctx.transcript,
        commentary: ctx.commentary,
        bookVoice: ctx.voiceId ?? "adam",
        primary,
      }),
    };
  })) as { primary: Awaited<ReturnType<typeof resolveTTSProvider>>; fallbackOnQuota: boolean; chunks?: PlannedChunk[] };

  const io: QueueIO = {
    run: async <T>(id: string, fn: () => Promise<T>) => (await step.run(id, fn)) as T,
    sleepUntil: async (id, until) => {
      await step.sleepUntil(id, until);
    },
    progress: (message) => ctx.progress(`${ctx.label}:${message}`),
    checkCancelled: ctx.checkCancelled,
    overBudget: () => isTtsOverCap(ctx.bookId),
  };

  await renderEpisodeChunks(
    io,
    { store: drizzleChunkStore, synth: chainSynth, blobs: storageChunkBlobs },
    {
      prefix: ctx.prefix,
      episodeId: ctx.episodeId,
      bookId: ctx.bookId,
      voice: ctx.voiceId ?? "adam",
      transcript: ctx.transcript,
      commentary: ctx.commentary,
      chunks: cfg.chunks,
      primary: cfg.primary,
      fallbackOnQuota: cfg.fallbackOnQuota,
    }
  );

  return (await step.run(`${ctx.prefix}-assemble`, () => assembleNarration(ctx.episodeId, ctx.bookId))) as AssembledNarration;
}
