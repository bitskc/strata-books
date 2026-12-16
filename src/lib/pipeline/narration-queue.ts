/**
 * Paced, resumable narration rendering.
 *
 * An episode's transcript and commentary are split into chunks stored as
 * `tts_chunks` rows. Each chunk is rendered in its own (Inngest) step and
 * checkpointed, so:
 *  - a done chunk is never rendered again (retries, restarts and quota pauses
 *    only pay for what is missing);
 *  - a provider quota (HTTP 429) PAUSES the render and resumes later instead
 *    of failing or silently switching providers;
 *  - one step is one provider call, far inside the platform's step timeout.
 *
 * Everything that touches the DB / storage / provider is injected so the
 * orchestration is testable without any of them.
 */

import crypto from "crypto";
import { chunkText } from "@/lib/pipeline/chunk";
import { GeminiQuotaError } from "@/lib/pipeline/tts-gemini";
import type { TTSProvider } from "@/lib/pipeline/tts";

export type ChunkKind = "narration" | "commentary";
export type ChunkStatus = "pending" | "done" | "failed";

/** Max provider attempts per chunk (counting each call) before it is failed. */
export const MAX_CHUNK_ATTEMPTS = 3;
/** Give up pausing after this many quota sleeps for one chunk (~ days). */
export const MAX_QUOTA_PAUSES = 14;

/**
 * Text size per chunk step. Inngest caps a run at ~1000 steps, and a long book
 * costs one step per chunk, so chunks are sized at Gemini's 6.5k regardless of
 * provider (the Kokoro/Edge drivers split again internally). ElevenLabs stays
 * just under its per-request cap.
 */
export function chunkCharsFor(provider: TTSProvider): number {
  return provider === "elevenlabs" ? 9000 : 6500;
}

/** Output bytes per second of audio, by provider (CBR bitrate). */
export function bytesPerSecond(provider: string): number {
  return provider === "edge" ? 12_000 : 16_000; // edge 96 kbps; others 128 kbps
}

/** Estimated spend in cents for `secs` of audio (an estimate, not a bill). */
export function chunkCostCents(provider: string, secs: number): number {
  const perMinute: Record<string, number> = { gemini: 1, elevenlabs: 18, edge: 0, kokoro: 0 };
  return ((perMinute[provider] ?? 0) * secs) / 60;
}

export function hashChunk(voice: string, text: string): string {
  return crypto.createHash("sha256").update(`${voice}\n${text}`).digest("hex");
}

export interface PlannedChunk {
  kind: ChunkKind;
  idx: number;
  text: string;
  /** Per-chunk voice (multi-voice casting); omitted = the episode's default voice. */
  voice?: string;
}

/** Split an episode's text into the chunks to render, in playback order. */
export function planChunks(transcript: string, commentary: string, maxChars: number): PlannedChunk[] {
  const out: PlannedChunk[] = [];
  const add = (kind: ChunkKind, text: string) => {
    if (!text.trim()) return;
    chunkText(text.trim(), maxChars)
      .filter((t) => t.trim().length > 0)
      .forEach((t, idx) => out.push({ kind, idx, text: t }));
  };
  add("narration", transcript);
  add("commentary", commentary);
  return out;
}

/**
 * Milliseconds from `now` until the next midnight in America/Los_Angeles
 * (when Gemini's daily quota resets). DST-transition days can be off by an hour.
 */
export function msUntilPacificMidnight(now: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hour12: false,
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const hour = get("hour") % 24; // some runtimes print midnight as "24"
  const secsIntoDay = hour * 3600 + get("minute") * 60 + get("second");
  return (86_400 - secsIntoDay) * 1000;
}

/**
 * How long to pause after the Nth consecutive quota response for a chunk:
 * a short, explicit Retry-After → wait that; the first hint-less 429 is
 * treated as a per-minute limit (~65 s); anything repeated is the daily quota
 * → wait until the next Pacific midnight (+5 min margin).
 */
export function quotaWaitMs(consecutive: number, retryAfterSecs: number | null, now: Date): number {
  if (consecutive <= 1 && retryAfterSecs !== null && retryAfterSecs <= 300) {
    return (retryAfterSecs + 5) * 1000;
  }
  if (consecutive <= 1 && retryAfterSecs === null) return 65_000;
  return msUntilPacificMidnight(now) + 5 * 60_000;
}

// ── Injected collaborators ──────────────────────────────────────────────────

export interface ChunkRecord {
  id: number;
  episodeId: number;
  kind: ChunkKind;
  idx: number;
  text: string;
  voice: string;
  status: ChunkStatus;
  provider: string | null;
  storageKey: string | null;
  durationSecs: number | null;
  attempts: number;
}

export interface ChunkStore {
  /** Upsert the plan: keep done chunks whose hash+voice match, reset changed ones, drop stale. */
  plan(
    episodeId: number,
    voice: string,
    chunks: PlannedChunk[]
  ): Promise<(Pick<ChunkRecord, "id" | "kind" | "idx" | "status"> & { chars: number })[]>;
  get(id: number): Promise<ChunkRecord | null>;
  /** attempts += 1, returns the new count. Called BEFORE the provider call. */
  recordAttempt(id: number): Promise<number>;
  markDone(id: number, d: { provider: string; storageKey: string; durationSecs: number; costCents: number }): Promise<void>;
  markFailed(id: number, error: string): Promise<void>;
  markError(id: number, error: string): Promise<void>;
}

export interface Synthesizer {
  (req: { text: string; voice: string }, opts: { fallbackOnQuota: boolean }): Promise<{ buffer: Buffer; provider: TTSProvider }>;
}

export interface ChunkBlobs {
  put(bookId: number, episodeId: number, filename: string, data: Buffer): Promise<string>;
}

export type RenderOutcome =
  | { status: "done" }
  | { status: "quota"; retryAfterSecs: number | null; detail: string }
  | { status: "retry"; error: string }
  | { status: "failed"; error: string };

/**
 * Render one chunk. Idempotent: a done chunk returns immediately without a
 * provider call. Expected failures are RETURNED (not thrown) so the step
 * framework doesn't retry — and re-pay for — a call we already handle.
 */
export async function renderChunk(
  deps: { store: ChunkStore; synth: Synthesizer; blobs: ChunkBlobs },
  ctx: { id: number; bookId: number; fallbackOnQuota: boolean }
): Promise<RenderOutcome> {
  const row = await deps.store.get(ctx.id);
  if (!row) return { status: "failed", error: `chunk ${ctx.id} not found` };
  if (row.status === "done") return { status: "done" };

  const attempts = await deps.store.recordAttempt(ctx.id);
  try {
    const { buffer, provider } = await deps.synth(
      { text: row.text, voice: row.voice },
      { fallbackOnQuota: ctx.fallbackOnQuota }
    );
    const durationSecs = buffer.length / bytesPerSecond(provider);
    const filename = `chunk-${row.kind}-${String(row.idx).padStart(4, "0")}-${hashChunk(row.voice, row.text).slice(0, 8)}.mp3`;
    const storageKey = await deps.blobs.put(ctx.bookId, row.episodeId, filename, buffer);
    await deps.store.markDone(ctx.id, {
      provider,
      storageKey,
      durationSecs,
      costCents: chunkCostCents(provider, durationSecs),
    });
    return { status: "done" };
  } catch (err) {
    if (err instanceof GeminiQuotaError) {
      return { status: "quota", retryAfterSecs: err.retryAfterSecs, detail: err.message };
    }
    const error = err instanceof Error ? err.message : String(err);
    if (attempts >= MAX_CHUNK_ATTEMPTS) {
      await deps.store.markFailed(ctx.id, error);
      return { status: "failed", error };
    }
    await deps.store.markError(ctx.id, error);
    return { status: "retry", error };
  }
}

// ── Orchestration ───────────────────────────────────────────────────────────

/** Step-framework adapter: `run` memoizes by id, `sleepUntil` pauses durably. */
export interface QueueIO {
  run<T>(id: string, fn: () => Promise<T>): Promise<T>;
  sleepUntil(id: string, until: Date): Promise<void>;
  /** Human-readable progress ("chunk 4/12", "paused until …"). */
  progress(message: string): Promise<void>;
  /** Throw to stop (job cancelled). */
  checkCancelled(): Promise<void>;
  /** True when the spend cap is reached; the render pauses without spending. */
  overBudget(): Promise<boolean>;
}

export class BudgetExceededError extends Error {
  constructor() {
    super("TTS cost cap reached (PIPELINE_MAX_COST_CENTS). Raise the cap and retry the episode to resume; completed chunks are kept.");
    this.name = "BudgetExceededError";
  }
}

export class ChunkFailedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ChunkFailedError";
  }
}

/**
 * Render several consecutive chunks inside ONE step, stopping at the first that
 * isn't done. Dialogue-heavy cast episodes have many short turns; one step per
 * turn would blow the platform's step cap, so turns are batched up to ~maxChars
 * per step (each turn is still its own provider call and its own checkpoint).
 */
export async function renderGroup(
  deps: { store: ChunkStore; synth: Synthesizer; blobs: ChunkBlobs },
  ctx: { ids: number[]; bookId: number; fallbackOnQuota: boolean }
): Promise<RenderOutcome> {
  for (const id of ctx.ids) {
    const out = await renderChunk(deps, { id, bookId: ctx.bookId, fallbackOnQuota: ctx.fallbackOnQuota });
    if (out.status !== "done") return out;
  }
  return { status: "done" };
}

/** Group consecutive pending chunks so each group totals at most `maxChars`. */
export function groupPending<T extends { status: ChunkStatus; chars: number }>(chunks: T[], maxChars: number): T[][] {
  const groups: T[][] = [];
  let current: T[] = [];
  let size = 0;
  for (const c of chunks) {
    if (c.status === "done") continue;
    if (current.length && size + c.chars > maxChars) {
      groups.push(current);
      current = [];
      size = 0;
    }
    current.push(c);
    size += c.chars;
  }
  if (current.length) groups.push(current);
  return groups;
}

/**
 * Render every pending chunk of an episode, pausing on quota and resuming
 * automatically. Returns when all chunks are done; throws ChunkFailedError /
 * BudgetExceededError otherwise. Step ids are `${prefix}-…` and stable across
 * replays.
 */
export async function renderEpisodeChunks(
  io: QueueIO,
  deps: { store: ChunkStore; synth: Synthesizer; blobs: ChunkBlobs },
  args: {
    prefix: string;
    episodeId: number;
    bookId: number;
    voice: string;
    transcript: string;
    commentary: string;
    /** Pre-cut chunks (multi-voice cast); default: split transcript + commentary. */
    chunks?: PlannedChunk[];
    primary: TTSProvider;
    fallbackOnQuota: boolean;
    now?: () => Date;
  }
): Promise<void> {
  const now = args.now ?? (() => new Date());
  const maxChars = chunkCharsFor(args.primary);
  const planned = await io.run(`${args.prefix}-plan`, () =>
    deps.store.plan(args.episodeId, args.voice, args.chunks ?? planChunks(args.transcript, args.commentary, maxChars))
  );
  if (!planned.some((c) => c.kind === "narration")) {
    throw new ChunkFailedError("Episode has no transcript text to narrate.");
  }

  const total = planned.length;
  const position = new Map(planned.map((c, i) => [c.id, i + 1]));
  for (const group of groupPending(planned, maxChars)) {
    const first = group[0];
    const label = `${position.get(first.id)}${group.length > 1 ? `-${position.get(group[group.length - 1].id)}` : ""}/${total}`;

    let round = 0;
    let quotaStreak = 0;
    for (;;) {
      await io.checkCancelled();
      if (await io.overBudget()) throw new BudgetExceededError();
      await io.progress(`chunk ${label}`);

      const ids = group.map((c) => c.id);
      const out = await io.run(`${args.prefix}-g${first.id}-r${round}`, () =>
        renderGroup(deps, { ids, bookId: args.bookId, fallbackOnQuota: args.fallbackOnQuota })
      );
      if (out.status === "done") break;
      if (out.status === "failed") throw new ChunkFailedError(`Chunk ${label} failed: ${out.error}`);

      round++;
      if (out.status === "retry") {
        quotaStreak = 0;
        const at = await io.run(`${args.prefix}-g${first.id}-r${round}-at`, async () =>
          new Date(now().getTime() + 30_000 * round).toISOString()
        );
        await io.sleepUntil(`${args.prefix}-g${first.id}-r${round}-sleep`, new Date(at));
        continue;
      }

      // quota
      quotaStreak++;
      if (round > MAX_QUOTA_PAUSES) {
        throw new ChunkFailedError(`Chunk ${label}: quota still exhausted after ${MAX_QUOTA_PAUSES} pauses (${out.detail})`);
      }
      const resumeAt = await io.run(`${args.prefix}-g${first.id}-r${round}-at`, async () =>
        new Date(now().getTime() + quotaWaitMs(quotaStreak, out.retryAfterSecs, now())).toISOString()
      );
      await io.progress(`paused: provider quota reached, resumes ${resumeAt} (chunk ${label})`);
      await io.sleepUntil(`${args.prefix}-g${first.id}-r${round}-sleep`, new Date(resumeAt));
    }
  }
}

/** Providers actually used: one name, or "mixed" (episodes.tts_provider is varchar(20)). */
export function summarizeProviders(providers: Array<string | null>): string | null {
  const set = new Set(providers.filter((p): p is string => !!p));
  if (set.size === 0) return null;
  return set.size === 1 ? [...set][0] : "mixed";
}

/** Cumulative-offset transcript cues from rendered narration chunks. */
export function buildCues(chunks: Array<{ text: string; durationSecs: number }>): { startSec: number; text: string }[] {
  let acc = 0;
  return chunks.map((c) => {
    const cue = { startSec: Math.round(acc), text: c.text };
    acc += c.durationSecs;
    return cue;
  });
}
