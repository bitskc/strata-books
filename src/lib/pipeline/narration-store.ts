/**
 * DB / storage / provider bindings for the narration render queue
 * (see narration-queue.ts for the orchestration).
 */

import * as fs from "fs";
import { eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { episodes, ttsChunks } from "../../../shared/schema";
import { getSetting } from "@/lib/settings";
import { uploadAudioBuffer } from "@/lib/storage";
import { materializeToTempFile } from "@/lib/storage/materialize";
import { generateSilenceMp3 } from "@/lib/pipeline/audio";
import { normalizeLoudness } from "@/lib/pipeline/ffmpeg-encode";
import { synthesizeWithFallback } from "@/lib/pipeline/tts";
import {
  buildCues,
  hashChunk,
  summarizeProviders,
  type ChunkBlobs,
  type ChunkKind,
  type ChunkRecord,
  type ChunkStore,
  type Synthesizer,
} from "@/lib/pipeline/narration-queue";

const KIND_RANK: Record<string, number> = { narration: 0, commentary: 1 };
const byPlayOrder = <T extends { kind: string; idx: number }>(a: T, b: T) =>
  (KIND_RANK[a.kind] ?? 9) - (KIND_RANK[b.kind] ?? 9) || a.idx - b.idx;

export const drizzleChunkStore: ChunkStore = {
  async plan(episodeId, voice, chunks) {
    return db.transaction(async (tx) => {
      const existing = await tx.select().from(ttsChunks).where(eq(ttsChunks.episodeId, episodeId));
      const byKey = new Map(existing.map((r) => [`${r.kind}:${r.idx}`, r]));
      const wanted = new Set<string>();

      for (const c of chunks) {
        const key = `${c.kind}:${c.idx}`;
        wanted.add(key);
        const chunkVoice = c.voice ?? voice;
        const textHash = hashChunk(chunkVoice, c.text);
        const row = byKey.get(key);
        if (!row) {
          await tx.insert(ttsChunks).values({ episodeId, kind: c.kind, idx: c.idx, text: c.text, textHash, voice: chunkVoice });
        } else if (row.textHash !== textHash || row.voice !== chunkVoice) {
          // Text or voice changed: the old audio is wrong, re-render this chunk only.
          await tx
            .update(ttsChunks)
            .set({
              text: c.text, textHash, voice: chunkVoice, status: "pending", provider: null, storageKey: null,
              durationSecs: null, costCents: null, attempts: 0, error: null, updatedAt: new Date(),
            })
            .where(eq(ttsChunks.id, row.id));
        } else if (row.status !== "done") {
          // A new run gets a fresh attempt budget for chunks still outstanding.
          await tx
            .update(ttsChunks)
            .set({ status: "pending", attempts: 0, error: null, updatedAt: new Date() })
            .where(eq(ttsChunks.id, row.id));
        }
      }

      const stale = existing.filter((r) => !wanted.has(`${r.kind}:${r.idx}`)).map((r) => r.id);
      if (stale.length) await tx.delete(ttsChunks).where(inArray(ttsChunks.id, stale));

      const rows = await tx
        .select({ id: ttsChunks.id, kind: ttsChunks.kind, idx: ttsChunks.idx, status: ttsChunks.status, chars: sql<number>`length(${ttsChunks.text})` })
        .from(ttsChunks)
        .where(eq(ttsChunks.episodeId, episodeId));
      return rows.sort(byPlayOrder).map((r) => ({ ...r, chars: Number(r.chars), kind: r.kind as ChunkKind, status: r.status as ChunkRecord["status"] }));
    });
  },

  async get(id) {
    const [r] = await db.select().from(ttsChunks).where(eq(ttsChunks.id, id)).limit(1);
    if (!r) return null;
    return { ...r, kind: r.kind as ChunkKind, status: r.status as ChunkRecord["status"] };
  },

  async recordAttempt(id) {
    const [r] = await db
      .update(ttsChunks)
      .set({ attempts: sql`${ttsChunks.attempts} + 1`, updatedAt: new Date() })
      .where(eq(ttsChunks.id, id))
      .returning({ attempts: ttsChunks.attempts });
    return r?.attempts ?? 1;
  },

  async markDone(id, d) {
    await db
      .update(ttsChunks)
      .set({
        status: "done", provider: d.provider, storageKey: d.storageKey,
        durationSecs: d.durationSecs, costCents: d.costCents, error: null, updatedAt: new Date(),
      })
      .where(eq(ttsChunks.id, id));
  },

  async markFailed(id, error) {
    await db.update(ttsChunks).set({ status: "failed", error, updatedAt: new Date() }).where(eq(ttsChunks.id, id));
  },

  async markError(id, error) {
    await db.update(ttsChunks).set({ error, updatedAt: new Date() }).where(eq(ttsChunks.id, id));
  },
};

export const storageChunkBlobs: ChunkBlobs = {
  put: (bookId, episodeId, filename, data) => uploadAudioBuffer(data, bookId, episodeId, filename),
};

/** Quota policy: "wait" (default) pauses on a provider quota; "fallback" lets the chain take over. */
export async function fallbackOnQuota(): Promise<boolean> {
  return ((await getSetting("TTS_ON_QUOTA")) || "wait").trim() === "fallback";
}

export const chainSynth: Synthesizer = (req, opts) => synthesizeWithFallback(req, undefined, opts);

/** Estimated TTS spend (cents) across every chunk of a book. */
export async function ttsSpendCentsForBook(bookId: number): Promise<number> {
  const [r] = await db
    .select({ total: sql<number>`coalesce(sum(${ttsChunks.costCents}), 0)` })
    .from(ttsChunks)
    .innerJoin(episodes, eq(episodes.id, ttsChunks.episodeId))
    .where(eq(episodes.bookId, bookId));
  return Number(r?.total ?? 0);
}

/** True when PIPELINE_MAX_COST_CENTS is set and this book's TTS spend has reached it. */
export async function isTtsOverCap(bookId: number): Promise<boolean> {
  const raw = await getSetting("PIPELINE_MAX_COST_CENTS");
  const limit = raw ? parseInt(raw, 10) : 0;
  if (!limit || limit <= 0) return false;
  return (await ttsSpendCentsForBook(bookId)) >= limit;
}

export interface AssembledNarration {
  narrationUrl: string;
  durationNarrationSecs: number;
  durationCommentarySecs: number;
  ttsProvider: string | null;
  transcriptCues: { startSec: number; text: string }[];
}

/**
 * Concatenate an episode's rendered chunks (narration, 1.5 s silence,
 * commentary) into narration.mp3 and return the metadata the pipeline persists.
 * Throws if any chunk is not done.
 */
export async function assembleNarration(episodeId: number, bookId: number): Promise<AssembledNarration> {
  const rows = (await db.select().from(ttsChunks).where(eq(ttsChunks.episodeId, episodeId))).sort(byPlayOrder);
  const notDone = rows.filter((r) => r.status !== "done" || !r.storageKey);
  if (rows.length === 0 || notDone.length) {
    throw new Error(`Cannot assemble episode ${episodeId}: ${rows.length === 0 ? "no chunks" : `${notDone.length} chunk(s) not rendered`}`);
  }

  // Several voices in one episode: match their levels (single-voice episodes are left untouched).
  const multiVoice = new Set(rows.map((r) => r.voice)).size > 1;
  const read = async (key: string): Promise<Buffer> => {
    const f = await materializeToTempFile(key);
    try {
      const bytes = fs.readFileSync(f.path);
      return multiVoice ? await normalizeLoudness(bytes) : bytes;
    } finally {
      f.cleanup();
    }
  };

  const narration = rows.filter((r) => r.kind === "narration");
  const commentary = rows.filter((r) => r.kind === "commentary");
  const parts: Buffer[] = [];
  for (const r of narration) parts.push(await read(r.storageKey as string));
  if (commentary.length) {
    parts.push(await generateSilenceMp3(1.5));
    for (const r of commentary) parts.push(await read(r.storageKey as string));
  }

  const narrationUrl = await uploadAudioBuffer(Buffer.concat(parts), bookId, episodeId, "narration.mp3");
  const sum = (rs: typeof rows) => rs.reduce((n, r) => n + (r.durationSecs ?? 0), 0);
  return {
    narrationUrl,
    durationNarrationSecs: Math.round(sum(narration)),
    durationCommentarySecs: Math.round(sum(commentary)),
    ttsProvider: summarizeProviders(rows.map((r) => r.provider)),
    transcriptCues: buildCues(narration.map((r) => ({ text: r.text, durationSecs: r.durationSecs ?? 0 }))),
  };
}
